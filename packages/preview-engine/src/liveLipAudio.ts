import { getAudioLayers } from '@kb/composition-graph'
import { audioSoloActive, clipEndFrame, trackPlaysAudio, type Clip, type Project, type Timeline, type Track } from '@kb/project-schema'
import { numParam, strParam, type MotionValues } from './motionParams'
import { previewLog } from './previewLog'

/** 固定选整条效果的驱动轨，气口里不能突然切回视频原声。 */
export function lipTracks(timeline: Timeline, effect: Clip): Track[] {
  const ids = new Set(timeline.clips.filter(c =>
    c.hasAudio && !c.hidden && c.startFrame < clipEndFrame(effect) && clipEndFrame(c) > effect.startFrame
  ).map(c => c.trackId))
  return timeline.tracks.filter(t => ids.has(t.id))
}

export function lipTrack(timeline: Timeline, effect: Clip, id: string): Track | undefined {
  const solo = audioSoloActive(timeline.tracks, timeline.clips)
  const choices = lipTracks(timeline, effect).filter(t => trackPlaysAudio(t, solo))
  if (id) return choices.find(t => t.id === id)
  const speech = choices.filter(t => !t.role || t.role === 'voice')
  return speech.find(t => t.role === 'voice') ?? speech.find(t => t.kind === 'audio') ?? speech[0]
}

// 每 20 ms 一对数值（响度 dB、低频相对占比推算的收圆程度）。两头各留 200 ms 平滑余量。
type ReadBand = (path: string, block: number) => Promise<number[]>
type Entry = { pending?: Promise<boolean>; bands?: number[]; retryAt?: number }
const blocks = new Map<string, Entry>()
let reader: ReadBand | undefined
export function setLipAudioReader(read: ReadBand): void {
  reader = read
  blocks.clear()
}

function load(path: string, block: number, read: ReadBand): Entry {
  const key = JSON.stringify([path, block])
  const hit = blocks.get(key)
  if (hit && (!hit.retryAt || Date.now() < hit.retryAt)) {
    blocks.delete(key)
    blocks.set(key, hit)
    return hit
  }
  const entry: Entry = {}
  blocks.set(key, entry)
  entry.pending = read(path, block).then(bands => {
    if (!bands.length) throw new Error('读不到音轨')
    entry.bands = bands
    return true
  }).catch(error => {
    entry.retryAt = Date.now() + 10000
    previewLog.warnOnce('lips:' + key, 'face', '实时口型读音频失败，这一段保留原画面', { path, block, detail: String(error) })
    return false
  }).finally(() => {
    delete entry.pending
    for (const [k, e] of blocks) {
      if (blocks.size <= 96) break
      if (!e.pending && k !== key) blocks.delete(k)
    }
  })
  return entry
}

/** 只按源时间采样，不依赖上一帧。拖动、暂停重绘和乱序导出都取同一窗口。 */
export function sampleLipAudio(bands: number[], sec: number, volume: number, rate: number, v: MotionValues): MotionValues {
  const center = sec * 50 - 0.5
  const radius = Math.min(9, Math.max(1, numParam(v, 'response', 54) * 0.05 * rate + 1))
  const gate = numParam(v, 'gateDb', -44)
  const gain = numParam(v, 'gainDb', 0) + 20 * Math.log10(Math.max(1e-6, volume))
  let open = 0, round = 0, weight = 0
  for (let i = Math.ceil(center - radius); i <= center + radius; i++) {
    // The floating-point endpoint can lie a few ulps outside the window.
    // Negative energy would turn a silent pause into NaN and the default aperture.
    const w = Math.max(0, 1 - Math.abs(i - center) / radius)
    const db = (bands[2 * i] ?? -120) + gain
    const level = Math.max(0, Math.min(1, (db - gate) / Math.max(6, -13 - gate)))
    open += w * level * level
    round += w * level * (bands[2 * i + 1] ?? 0)
    weight += w
  }
  return { __lipOpen: Math.sqrt(open / Math.max(1e-12,weight)), __lipRound: round / Math.max(1e-12,weight) }
}

// Acoustically quiet consonants and small breaths sit between two voiced
// sounds. Use bounded support on each side of the cursor for anticipation
// and release. A real pause still reaches zero. Never look across a trim.
export function speechSupport(bands:number[],sec:number,volume:number,rate:number,v:MotionValues,
  before:number,after:number,prior?:number[],following?:number[]):number {
  const center=sec*50-.5
  const gain=numParam(v,'gainDb',0)+20*Math.log10(Math.max(1e-6,volume))-numParam(v,'gateDb',-44)
  const dur=.096+.001*Math.min(110,Math.max(0,numParam(v,'response',54)))
  const speed=Math.max(.1,Math.abs(rate)||1)
  const radius=Math.min(9.65,dur*50*speed)
  let prev=0,next=0
  for(let i=Math.ceil(center-radius);i<=center+radius;i++){
    const offset=i-center
    if(offset< -before*50*speed||offset>after*50*speed)continue
    const energy=Math.min(1,Math.max(0,((bands[2*i]??-120)+gain)/13))
    const t=Math.min(1,Math.max(0,(1-Math.abs(offset)/radius)*2.08))
    const voice=t*t*(3-2*t)*energy
    if(offset<=0)prev=Math.max(prev,voice)
    if(offset>=0)next=Math.max(next,voice)
  }
  const immediate=Math.min(1,Math.max(.89*Math.max(prev,next),1.6*Math.min(prev,next)))
  const rest=Math.min(1,Math.max(0,(numParam(v,'__restPart',0)-.045)/.06))
  if(!rest||immediate>=.99||before<=0||after<=0)return immediate
  // A naturally parted smile should not snap shut between two adjacent
  // phrases. Require speech on both sides within this same untrimmed clip.
  // Test pairs with a soft energy threshold rather than extending the last
  // frame; the result must survive seeking and reverse / tiled rendering.
  const span=Math.min(37,(.32+.0026*Math.min(110,Math.max(0,numParam(v,'response',54))))*50*speed)
  const length=800 // decoded core frames, excluding the ten guard bands
  const energy=(i:number)=>{
    const db=i<0?prior?.[2*(i+length)]:i>=length+20?following?.[2*(i-length)]:bands[2*i]
    return Math.min(1,Math.max(0,((db??-120)+gain-5)/14))
  }
  // Treat weak evidence as a more distant boundary. Both distances must
  // be finite. A single sound beside a long silence never creates a bridge.
  let left=span,right=span
  for(let i=Math.ceil(center-Math.min(span,before*50*speed));i<center;i++)
    left=Math.min(left,center-i+(1-energy(i))*span)
  for(let i=Math.floor(center+Math.min(span,after*50*speed));i>center;i--)
    right=Math.min(right,i-center+(1-energy(i))*span)
  const part=Math.min(1,Math.max(0,(1-(left+right)/span)/.32))
  return Math.max(immediate,.98*rest*part*part*(3-2*part))
}

const silence = { __lipOpen: 0, __lipRound: 0 }
export function liveLipValues(
  project: Project, timeline: Timeline, effect: Clip, frame: number, v: MotionValues,
  wait: (key: string, job: Promise<boolean>) => void
): MotionValues {
  if (v.drive === 'manual' || !reader) return {}
  const track = lipTrack(timeline, effect, strParam(v, 'audioTrackId', ''))
  if (!track) return {}
  // 正值让嘴晚动。用合成图的音频时间，跟随剪切、速度曲线、淡入淡出和音量关键帧。
  const at = frame - numParam(v, 'delayMs', 0) * project.fps / 1000
  if (at < 0) return { ...silence }
  const layer = getAudioLayers(project, at, timeline.id).find(l => l.clip.trackId === track.id)
  if (!layer || layer.volume <= 0) return { ...silence }
  if (layer.asset.kind !== 'audio' && layer.asset.kind !== 'video') return {}
  const path = layer.asset.path
  const time = Math.max(0, layer.audioTimeSec)
  const block = Math.floor(time / 16)
  const local = time - block * 16
  const entry = load(path, block, reader)
  if (entry.pending) wait('lip:' + block + ':' + path, entry.pending)
  if (!entry.bands) return {}
  if (local > 15 && (layer.asset.durationSec ?? 0) > (block + 1) * 16) load(path, block + 1, reader)
  const sample = sampleLipAudio(entry.bands, local + 0.2, layer.volume, layer.audio.rate, v)
  if (numParam(v,'speechBalance',0)>0) {
    // 20 ms bands, with a short symmetric window that does not inherit the
    // long jaw response. No dependence on seek direction or previous frames.
    if(v.lipMode==='stream'&&numParam(v,'naturalMotion',0)>0){
      const before=(at-layer.clip.startFrame)/project.fps,after=(clipEndFrame(layer.clip)-at)/project.fps
      // Only an unusually long bridge near a 16 s boundary needs another
      // cached block. Retain the original +/- 200 ms file/IPC contract.
      const adjacent=(index:number)=>{
        const e=load(path,index,reader!)
        if(e.pending)wait('lip:'+index+':'+path,e.pending)
        return e.bands
      }
      const parted=numParam(v,'__restPart',0)>.045
      const rate=Math.abs(layer.audio.rate)
      const left=parted&&block>0&&local<.58&&before*rate>local+.2?adjacent(block-1):undefined
      const right=parted&&local>15.42&&after*rate>16.2-local?adjacent(block+1):undefined
      sample.__voiceSpan=speechSupport(entry.bands,local+.2,layer.volume,layer.audio.rate,v,before,after,left,right)
    }
    sample.__voiceLevel=sampleLipAudio(entry.bands,local+.2,layer.volume,layer.audio.rate,
      {...v,response:v.lipMode==='stream'?22+numParam(v,'naturalMotion',0)*Math.min(46,numParam(v,'response',54)*.46):22}).__lipOpen
  }
  const flow = numParam(v,'lipFlow',0)
  if (flow > 0) {
    const a = sampleLipAudio(entry.bands, local + 0.164, layer.volume, layer.audio.rate, v)
    const b = sampleLipAudio(entry.bands, local + 0.236, layer.volume, layer.audio.rate, v)
    for (const k of ['__lipOpen','__lipRound']) {
      const value=Number(sample[k])
      sample[k]=value+flow*.27*(Number(a[k])+Number(b[k])-2*value)
    }
  }
  return sample
}
