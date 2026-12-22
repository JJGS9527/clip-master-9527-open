import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { parentPort } from 'node:worker_threads'
import { parseFaceMeshFile, faceMeshSpanAt } from '../../../../../packages/preview-engine/src/faceMeshCodec'
import { PATCH_BYTES, ORAL_H, ORAL_W, type LipReply, type LipShot, type LipWork, type LipRequest } from '../../../../../packages/preview-engine/src/lipData'
import { audioPrompt, parseMelFilters, parsePcm, whisperFeatures, type WhisperFeats } from './lipSyncAudio'
import { S, boxesForTrack, headPose, pickReferences, type FaceBox } from './lipSyncFace'
import { createEngine, openReader, releaseEngine, type MuseTalkEngine, type Ort } from './lipSyncIo'
import { lowerCrop, readRig, renderLower } from './lowerFace'
import { loadLipGuide } from './lipGuide'
import { restoreFrames, restorePatches } from './lipTemporal'
import { readActor, personDir } from './speakerWeights'
import { nativeMouthBank, streamMotion } from './streamMouth'
import { motion } from './lipMotion'
import { meshToFrame, roiFromPoints, sampleCrop } from '../faceMesh/faceMeshCore'
import { phoneCues } from './liveLipPhones'

const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v))
const plane = S * S, image = 3 * plane, latent = 4 * 32 * 32
type Crop = { lower?:Uint8Array; shot: number; rgb: Uint8Array; points: Float32Array; box: FaceBox; masked?: Float32Array; reference?: Float32Array }
type Reel = { first: number; fps: number; faces: (Crop | null)[]; refs: Int32Array; shots: LipShot[] }
const reels = new Map<string, Reel>()
const sound = new Map<string, { start: number; features: WhisperFeats }>()
let engine: MuseTalkEngine | undefined
let engineId = ''
function remember<T>(cache: Map<string, T>, key: string, value: T, max: number): T {
  cache.delete(key)
  cache.set(key, value)
  if (cache.size > max) cache.delete(cache.keys().next().value as string)
  return value
}

function sample(pixels: Uint8Array, w: number, h: number, x: number, y: number, out: Uint8Array, offset: number): void {
  x = clamp(x, w - 1.001)
  y = clamp(y, h - 1.001)
  const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b
  const i = (b * w + a) * 3, j = i + w * 3
  for (let k = 0; k < 3; k++) out[offset + k] = Math.round(
    (pixels[i + k] * (1 - u) + pixels[i + k + 3] * u) * (1 - v) +
    (pixels[j + k] * (1 - u) + pixels[j + k + 3] * u) * v)
}

function reference(rgb: Uint8Array, w: number, h: number, p: Float32Array, time: number): LipShot {
  const dist = (i: number, j: number) => Math.hypot(p[i * 2] - p[j * 2], p[i * 2 + 1] - p[j * 2 + 1])
  const width = Math.max(1, dist(78, 308))
  const gap = dist(13, 14) / width
  const pose = headPose(p)
  const pixels = new Uint8Array(ORAL_W * ORAL_H * 4)
  // 展开内唇上下边界之间的纹理。向内缩少量，避免把唇红误当成口腔。
  const top = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308]
  const bottom = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308]
  const cs = (p[616] - p[156]) / width, sn = (p[617] - p[157]) / width
  const proj = (i: number) => (p[i * 2] - p[156]) * cs + (p[i * 2 + 1] - p[157]) * sn
  function edge(ids: number[], x: number): number {
    let i = 1
    while (i < 10 && proj(ids[i]) < x) i++
    const a = ids[i - 1], b = ids[i]
    const t = clamp((x - proj(a)) / Math.max(0.1, proj(b) - proj(a)), 1)
    return ((p[a * 2 + 1] - p[157]) * (1 - t) + (p[b * 2 + 1] - p[157]) * t) * cs -
      ((p[a * 2] - p[156]) * (1 - t) + (p[b * 2] - p[156]) * t) * sn
  }
  const contour = new Float32Array(2 * 33)
  for(let i=0;i<=32;i++){
    contour[2*i]=edge(top,i*width/32)/width
    contour[2*i+1]=edge(bottom,i*width/32)/width
  }
  for (let x = 0; x < ORAL_W; x++) {
    const u = (x + 0.5) * width / ORAL_W
    const a = edge(top, u), b = edge(bottom, u)
    for (let y = 0; y < ORAL_H; y++) {
      const v = a + (b - a) * (0.055 + 0.89 * (y + 0.5) / ORAL_H)
      const i = (y * ORAL_W + x) * 4
      sample(rgb, w, h, p[156] + u * cs - v * sn, p[157] + u * sn + v * cs, pixels, i)
      pixels[i + 3] = 255
    }
  }
  return { contour, time, gap, width: width / Math.max(1, dist(234, 454)), yaw: pose.yaw, pitch: pose.pitch, pixels }
}

async function decode(ffmpeg: string, video: string, mesh: string, detail=false): Promise<Reel> {
  const key = JSON.stringify([video, mesh])
  const hit = reels.get(key)
  if (hit && (!detail || hit.faces.some(f=>f?.lower))) return remember(reels, key, hit, 3)
  const file = parseFaceMeshFile(readFileSync(mesh))
  if (!file) throw new Error('定位数据损坏，请重新识别五官')
  const { header: h, coords, weights } = file
  const first = h.times[0], duration = h.times[h.count - 1] - first
  if (h.points !== 478 || !(duration >= 0 && duration <= 12) || !(h.w > 0 && h.h > 0)) throw new Error('请重新分段定位嘴唇')
  const scale = Math.min(1, 1280 / Math.max(h.w, h.h))
  const w = Math.max(2, Math.round(h.w * scale)), height = Math.max(2, Math.round(h.h * scale))
  const fps = Math.max(1, Math.min(30, h.fps))
  const n = Math.min(360, Math.floor(duration * fps + 0.5) + 1)
  const points = Array.from({ length: n }, (_, i) => {
    const span = faceMeshSpanAt(h, first + i / fps)
    if (!span || weights[span.i0] < 128) return null
    const p = new Float32Array(956)
    for (let k = 0; k < p.length; k++) {
      p[k] = (coords[956 * span.i0 + k] * (1 - span.f) + coords[956 * span.i1 + k] * span.f) * (k % 2 ? height : w) / h.scale
    }
    return p
  })
  const boxes = boxesForTrack(points, 0.04, 1)
  const reader = openReader(ffmpeg, video, first, (n + 1) / fps, fps, w, height)
  const shots: LipShot[] = [], faces: (Crop | null)[] = []
  try {
    for (let i = 0; i < n; i++) {
      const rgb = await reader.next()
      if (!rgb) break
      const p = points[i], box = boxes[i]
      if (!box || !p) { faces.push(null); continue }
      const shot=(Array.isArray(h.cuts) ? h.cuts : []).filter(c=>c<=i).length
      shots.push({...reference(rgb, w, height, p, first + i / fps),shot})
      // 一次解码只留低分辨率脸部，后续换配音不再读取原视频。
      const crop = new Uint8Array(image)
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        sample(rgb, w, height, box.x1 + (x + 0.5) * (box.x2 - box.x1) / S - 0.5,
          box.y1 + (y + 0.5) * (box.y2 - box.y1) / S - 0.5, crop, (y * S + x) * 3)
      }
      faces.push({ shot, rgb: crop, points: p, box, lower:detail?lowerCrop(rgb,w,height,p):undefined })
    }
  } finally { reader.close() }
  const refs = pickReferences(faces.map(f => f?.points ?? null)).refOf
  return remember(reels, key, { first, fps, faces, shots, refs }, 3)
}

async function features(e: MuseTalkEngine, ffmpeg: string, dir: string, file: string, sec: number) {
  const start = Math.max(0, Math.floor(sec / 16) * 16 - 0.4)
  const key = JSON.stringify([file, start])
  const hit = sound.get(key)
  if (hit) return remember(sound, key, hit, 4)
  const pcm = parsePcm(execFileSync(ffmpeg, ['-v', 'error', '-nostdin', '-ss', String(start), '-i', file, '-t', '16.8',
    '-map', '0:a:0', '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], { windowsHide: true, timeout: 20000, maxBuffer: 2000000 }))
  if (!pcm.length) throw new Error('没有可用的驱动音频')
  const filters = parseMelFilters(readFileSync(join(dir, 'mel_filters_201x80.f32')))
  const features = await whisperFeatures(e.ort, e.whisper, pcm, filters, () => {})
  return remember(sound, key, { start, features }, 4)
}

async function encode(e: MuseTalkEngine, faces: Crop[], kind: 'masked' | 'reference'): Promise<void> {
  const todo = [...new Set(faces.filter(f => !f[kind]))]
  if (!todo.length) return
  const input = new Float32Array(todo.length * image)
  todo.forEach((face, j) => {
    for (let q = 0; q < plane; q++) for (let c = 0; c < 3; c++)
      input[j * image + q + c * plane] = kind === 'masked' && q >= plane / 2 ? -1 : face.rgb[3 * q + c] / 127.5 - 1
  })
  const out = await e.venc.run({ [e.venc.inputNames[0]]: new e.ort.Tensor('float32', input, [todo.length, 3, S, S]) })
  const data = out[e.venc.outputNames[0]].data as Float32Array
  todo.forEach((face, j) => { face[kind] = data.slice(j * latent, (j + 1) * latent) })
}

// Re-measure the generated mouth. Pack only the rectified interior and geometry.
// There are no cheek or chin pixels in the renderer cache.
let mesh: import('onnxruntime-node').InferenceSession | undefined
async function patch(work: LipWork, ort: Ort, face: Crop, gen: Float32Array, base: number, shot: number) {
  if (!work.meshModel) throw Error('缺少口腔定位模型')
  mesh ??= await ort.InferenceSession.create(new Uint8Array(readFileSync(work.meshModel)), {intraOpNumThreads:2})
  const p = face.points, b = face.box
  const sx = S/(b.x2-b.x1), sy = S/(b.y2-b.y1)
  const local = p.map((v,i)=> i%2 ? (v-b.y1)*sy : (v-b.x1)*sx)
  const rgb = face.rgb.slice()
  for(let i=plane/2;i<plane;i++) for(let c=0;c<3;c++) rgb[i*3+c]=clamp(Math.round((gen[base+c*plane+i]+1)*127.5),255)
  const input = new Float32Array(image)
  const roi = roiFromPoints(local)
  sampleCrop(rgb,S,S,roi,input)
  const out = await mesh.run({[mesh.inputNames[0]]:new ort.Tensor('float32',input,[1,S,S,3])})
  const raw = Object.values(out).find(x=>x.data.length===1434)?.data as Float32Array | undefined
  const fallback = new Uint8Array(0)
  if (!raw || Number(out.Identity_1?.data[0]??0)<0) return fallback
  const measured=new Float32Array(956)
  meshToFrame(raw,roi,measured)
  const move = Math.hypot(measured[26]-local[26],measured[27]-local[27])
  if(move>Math.abs(local[616]-local[156])*.48) return fallback
  const result=reference(rgb,S,S,measured,0)
  if (!(result.gap>=0 && result.gap<.8 && result.width>.09 && result.width<.66)) return fallback
  const bytes=new Uint8Array(PATCH_BYTES)
  bytes.set(result.pixels)
  const info=new Float32Array(bytes.buffer,ORAL_W*ORAL_H*4)
  info.set([result.gap*sx/sy,result.width,shot])
  return bytes
}

async function infer(work: LipWork, req: Extract<LipRequest, { kind: 'ai' }>, reel: Reel): Promise<LipReply> {
  const id = JSON.stringify([work.dir, work.deviceId])
  if (!engine || engineId !== id) {
    if (engine) await releaseEngine(engine)
    engine = undefined
    sound.clear()
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    engine = await createEngine(require('onnxruntime-node') as Ort, work.dir, !process.argv.includes('--kb-musetalk-cpu'), work.deviceId, () => {})
    engineId = id
  }
  const e = engine
  const frames: Crop[] = [], refs: Crop[] = [], indices: number[] = []
  const patches: Uint8Array[] = req.times.map(() => new Uint8Array(0))
  const audio = new Float32Array(req.times.length * 50 * 384)
  for (const [k, time] of req.times.entries()) {
    const i = clamp(Math.round((time.videoSec - reel.first) * reel.fps), reel.faces.length - 1)
    const face = reel.faces[i]
    if (!face || !time.audio) continue
    const f = await features(e, work.ffmpeg, work.dir, time.audio, time.audioSec)
    audioPrompt(f.features, time.audioSec - f.start, 1, audio, indices.length * 50 * 384)
    frames.push(face)
    refs.push(reel.faces[reel.refs[i]] ?? face)
    indices.push(k)
  }
  // 固定 4 帧一组，避免 DirectML 给每一种尾批大小都建立一份计算图、挤掉预览显存。
  const n = 4
  for (let start = 0; start < frames.length; start += n) {
    const chunk = frames.slice(start, start + n), reference = refs.slice(start, start + n)
    await encode(e, reference, 'reference')
    await encode(e, chunk, 'masked')
    const samples = new Float32Array(n * 2 * latent)
    const prompts = new Float32Array(n * 50 * 384)
    chunk.forEach((face, j) => {
      samples.set(face.masked!, 2 * j * latent)
      samples.set(reference[j].reference!, (2 * j + 1) * latent)
    })
    prompts.set(audio.subarray(start * 50 * 384, (start + n) * 50 * 384))
    const out = await e.unet.run({
      sample: new e.ort.Tensor('float32', samples, [n, 8, 32, 32]),
      audio: new e.ort.Tensor('float32', prompts, [n, 50, 384])
    })
    const dec = await e.vdec.run({ [e.vdec.inputNames[0]]: new e.ort.Tensor('float32', out[e.unet.outputNames[0]].data as Float32Array, [n, 4, 32, 32]) })
    const gen = dec[e.vdec.outputNames[0]].data as Float32Array
    for (const [j,face] of chunk.entries()) patches[indices[start+j]]=await patch(work,e.ort,face,gen,j*image,face.shot)
  }
  const net=work.oralNet
  // Store both layers. Changing the blend then needs no new diffusion pass.
  if(net) patches.push(...await restorePatches(patches,req.times,net.path,net.id))
  return { patches, provider: e.provider }
}

async function run(work: LipWork): Promise<LipReply> {
  const req = work.request
  if (req.kind === 'phones') return { phones: phoneCues(work.lib, req.words) }
  if (req.kind === 'actor') {
    const actor=readActor(req.mesh,req.person?personDir(work.lib,req.person):undefined)
    const nativeMouth=req.native && req.person ? nativeMouthBank(work.lib,req.person,req.depth) : undefined
    return nativeMouth ? {actor,nativeMouth} : {actor}
  }
  if (req.kind === 'stream') return streamMotion(work,req)
  if (req.kind === 'portrait') {
    const rig=readRig(req.rigFile,req.mesh)
    const s=rig.innerMouth
    if (!s) return {rig}
    const pixels=Uint8Array.from(Buffer.from(s.rgba,'base64'))
    if (pixels.length!==ORAL_W*ORAL_H*4 || !Number.isFinite(s.time+s.gap) || s.gap<=0 || s.gap>1)
      throw Error('本人内唇材质无效')
    delete rig.innerMouth
    return {rig,shots:[{time:s.time,gap:s.gap,yaw:.5,pitch:.25,width:.32,pixels}]}
  }
  const reel = await decode(work.ffmpeg, req.video, req.mesh,req.kind==='lower'||(req.kind==='atlas' && !!req.rigFile))
  if(req.kind==='lower')return renderLower(req,work.lib,reel)
  if(req.kind==='motion') return motion(work,req,reel.shots)
  if (req.kind === 'atlas') {
    const rig=req.rigFile?readRig(req.rigFile,req.mesh):undefined
    const guide = req.reference ? loadLipGuide(req.reference, req.mesh) : undefined
    const net=work.oralNet
    if (!net) return { shots: reel.shots, guide, rig }
    const shots=await restoreFrames(reel.shots,net.path,net.id,1.45/reel.fps)
    const tagged=guide?.map(s=>({...s,shot:reel.faces[Math.round((s.time-reel.first)*reel.fps)]?.shot}))
    return {rig,shots,guide:tagged && await restoreFrames(tagged,net.path,net.id,1.45/reel.fps)}
  }
  return infer(work, req, reel)
}

let queue = Promise.resolve()
function accept(work: LipWork) {
  const port = parentPort ?? process.parentPort
  queue = queue.then(async () => {
    try { port.postMessage({ id: work.id, reply: await run(work) }) }
    catch (error) { port.postMessage({ id: work.id, reply: { error: String(error) } }) }
  })
}
if (parentPort) parentPort.on('message', accept)
else process.parentPort.on('message', event => accept(event.data))
