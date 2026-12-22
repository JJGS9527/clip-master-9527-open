import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import type { InferenceSession } from 'onnxruntime-node'
import type { LipRequest, LipShot, LipWork, LipReply } from '../../../../../packages/preview-engine/src/lipData'
import { parsePcm } from './lipSyncAudio'
import type { Ort } from './lipSyncIo'

const sat = (x: number) => Math.max(0, Math.min(x, 1))
type Req = Extract<LipRequest, { kind: 'motion' }>
type Projection = { version: string; emotion: number[]; coeff: number[][]; tongue: number[] }
let mark: { dir: string; session: InferenceSession; basis: Projection } | undefined
const sound = new Map<string, Float32Array>()
function pcm(ff: string, file: string, start: number) {
  const key = JSON.stringify([file,start])
  let x = sound.get(key)
  if (!x) {
    x = parsePcm(execFileSync(ff,['-v','error','-nostdin','-ss',String(start),'-i',file,'-t','13','-map','0:a:0?','-ar','16000','-ac','1','-f','f32le','-'],
      { windowsHide:true,timeout:30000,maxBuffer:1500000 }))
    if (sound.size >= 8) sound.delete(sound.keys().next().value!)
    sound.set(key,x)
  }
  return x
}

// Audio2Face Mark 2.3 outputs 272 skin PCA coefficients, 10 tongue coefficients,
// five jaw vertices and eye rotation. Project into the lip rig, never replace skin.
async function predict(dir: string, samples: Float32Array, offset: number, n: number) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ort = require('onnxruntime-node') as Ort
  if (!mark || mark.dir !== dir) {
    const basis: Projection = JSON.parse(readFileSync(join(dir,'lip-projection.json'),'utf8'))
    if (basis.version !== 'mark-2.3' || basis.emotion.length !== 16 || basis.coeff.length !== 12) throw Error('Audio2Face 投影数据与模型不匹配')
    const session = await ort.InferenceSession.create(new Uint8Array(readFileSync(join(dir,'network.onnx'))), { intraOpNumThreads: 3, executionProviders: ['cpu'] })
    mark = { dir, session, basis }
  }
  const {session,basis} = mark
  const output: number[][] = []
  const batch = 12
  for (let i=0;i<n;i+=batch) {
    const data = new Float32Array(8320*batch), emotion = new Float32Array(batch*26)
    for (let j=0;j<batch;j++) {
      const start = Math.round(offset + (i+j)*16000/30)-4160
      for (let k=0;k<8320;k++) data[j*8320+k] = 1.3 * (samples[start+k] ?? 0)
      emotion.set(basis.emotion,j*26)
    }
    const out = await session.run({input:new ort.Tensor('float32', data,[batch,1,8320]), emotion:new ort.Tensor('float32',emotion,[batch,1,26])})
    const raw = out.result.data as Float32Array
    for (let j=0;j<batch && i+j<n;j++) {
      const x = raw.subarray(j*301,(j+1)*301)
      const b = basis.coeff.map(row=>row.reduce((s,v,k)=>s+v*x[k],0))
      const tongue = basis.tongue.reduce((s,v,k)=>s+v*x[k+272],0)
      const jaw = -0.5*(x[295]+x[292])
      const lower = 0.5*(b[8]+b[9])
      const aperture = sat((jaw-0.08)*0.72 + lower*0.47 + (b[6]+b[7])*0.36 - b[1]*0.74 + 0.059)
      const purse = Math.max(-1, Math.min(1, 1.65*b[2]+b[3]-0.62*(b[4]+b[5])))
      output.push([aperture,purse,sat((tongue+0.09)*10)])
    }
  }
  return output
}

// Short context band energies, relative spectral shape and voicing at 16 kHz.
function describe(pcm: Float32Array, at: number) {
  const a: number[] = []
  let power = 0
  for (const delta of [-600,180,910]) {
    const start = Math.round(at)+delta-240
    const bands = [0,0,0,0,0]
    let e = 0
    for (let j=0;j<480;j+=2) {
      const s = pcm[start+j] || 0
      e += s*s
      for (let k=0;k<5;k++) bands[k] += (s-(pcm[start+j-(1<<k)]||0))**2
    }
    if (delta===180) power = Math.sqrt(e/240)
    a.push(Math.log(0.0001+e)*0.23,...bands.map(b=>Math.log(0.02+b/(0.0001+e))))
  }
  return {features:a,power}
}
const quant = (x: number[], f: number) => x.slice().sort((a,b)=>a-b)[Math.floor((x.length-1)*f)]
export async function motion(work: LipWork, req: Req, shots: LipShot[]): Promise<LipReply> {
  if (!shots.length) throw Error('这一段缺少可信的口型参考')
  const start = Math.max(0,req.start-0.4), offset = (req.start-start)*16000
  const x = pcm(work.ffmpeg,req.audio,start)
  const a = Math.max(0,shots[0].time-0.2)
  let ref: Float32Array | undefined
  try { ref=pcm(work.ffmpeg,req.video,a) } catch { /* silent carrier */ }
  const bank = ref?.length ? shots.map(s=>describe(ref!, (s.time-a)*16000)) : []
  const n=121, dir=work.markDir
  const hasModel = dir && existsSync(join(dir,'network.onnx')) && existsSync(join(dir,'lip-projection.json'))
  if (req.driver==='mark' && !hasModel) throw Error('缺少 Audio2Face Mark 2.3 模型与口型投影')
  const rig = req.driver!=='voice' && hasModel ? await predict(dir!,x,offset,n) : null
  const width = quant(shots.map(s=>s.width),0.52), full = Math.max(0.24, Math.min(0.44,quant(shots.map(s=>s.gap),.95)))
  const target = Array.from({length:n},(_,i)=>{
    const {features,power} = describe(x,offset+i*16000/30)
    const distances=bank.map(({features:b},j)=>({j,d:b.reduce((s,v,k)=>s+(v-features[k])**2,0)}))
      .sort((l,r)=>l.d-r.d).slice(0,7)
    let g=0,w=0,z=0
    for (const {j,d} of distances) {
      const weight=1/(0.25+d)**2
      g+=shots[j].gap*weight;w+=shots[j].width*weight;z+=weight
    }
    const loud=sat((Math.log10(power+1e-6)+2.45)*.64)
    const near = z ? g/z : loud*full
    const b = rig?.[i]
    const gap = b ? full*sat(b[0]*1.16)*.81+near*.19 : .68*near+.32*full*loud
    return { gap:gap*sat(power/.005),width:(b ? width*(1-b[1]*.225)*.8 + (z?w/z:width)*.2 : z ? w/z : width),lift:b?.[2]??0 }
  })
  // Viterbi: favor continuing the same recording. A cut cannot count as continuation.
  let cost = shots.map(()=>0)
  const back: number[][]=[]
  for (const t of target) {
    const links: number[]=[]
    const best = cost.map((v,j)=>({v,j})).sort((l,r)=>l.v-r.v).slice(0,12)
    cost=shots.map((s,j)=>{
      const local=((s.gap-t.gap)/.062)**2+((s.width-t.width)/.045)**2
      let min=cost[j]+1.75, prev=j
      if (j && shots[j-1].shot===s.shot && s.time-shots[j-1].time<.085 && cost[j-1]<min) { min=cost[j-1];prev=j-1 }
      for(const {v,j:k} of best) {
        const q=shots[k]
        const d=v+2.75+((s.gap-q.gap)/.125)**2+((s.width-q.width)/.07)**2+((s.yaw-q.yaw)/.17)**2
        if(d<min){min=d;prev=k}
      }
      links.push(prev)
      return local+min
    })
    back.push(links)
  }
  let k=cost.indexOf(Math.min(...cost))
  const motion=target.map(t=>({...t,donor:0}))
  for(let i=n-1;i>=0;i--){motion[i].donor=shots[k].time;k=back[i][k]}
  return { motion,provider:rig?'mark':'voice' }
}
