import { applyParamTracks, getAudioLayers, getLayersAtFrame, type ResolvedLayer } from '@kb/composition-graph'
import { clipEndFrame, type Clip, type Project, type Timeline } from '@kb/project-schema'
import { parseFaceMeshRefs, type FaceMeshRef } from './faceMeshCodec'
import { AI_BATCH, type LipReply, type LipRequest, type LipShot, type PhoneCue } from './lipData'
import { calibratedLips, restControls } from './lipCalibration'
import { hasDentalLayers } from './oralArches'
import { faceMeshAt, warmFaceMesh, mouthProfileAt, carrierMotionAt } from './faceMeshes'
import { LIVE_LIP_PARAMS, lipPlan } from './fxLiveLips'
import { liveLipValues,lipTrack } from './liveLipAudio'
import { numParam, strParam, type MotionValues } from './motionParams'
import { streamControls } from './streamControls'
import { previewLog } from './previewLog'

type Wait = (key: string, job: Promise<boolean>) => void
type Read = (request: LipRequest) => Promise<LipReply>
type Entry = { pool:Set<string>; pending?: Promise<boolean>; result?: LipReply; retry?: number }
const cache = new Map<string, Entry>()
// A paused frame uses the full decoder. It must never evict a minute of
// much cheaper speech predictions when it trims its own 25 RGB packets.
const pools = new Map<string,Set<string>>()
function requestPool(req:LipRequest) {
  const name=req.kind!=='stream'?req.kind:req.detail?'stream-rgb':req.halo?'stream-preview':'stream'
  const cap=name==='stream-rgb'?25:name==='stream-preview'?600:name==='actor'?6:name==='portrait'?8:
    name==='lower'?80:name==='atlas'?8:name==='phones'?24:180
  let pool=pools.get(name)
  if(!pool){pool=new Set();pools.set(name,pool)}
  return {pool,cap}
}
const status = new Map<string, string>()
const listeners = new Set<() => void>()
let reader: Read | undefined

export function setLiveLipReader(read: Read): void {
  reader = read
  cache.clear()
  pools.clear()
}
export function onLipStatus(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
export function lipStatus(id: string): string { return status.get(id) ?? '' }
function report(id: string, message: string): void {
  if (status.get(id) === message) return
  status.set(id, message)
  if (status.size > 128) status.delete(status.keys().next().value as string)
  queueMicrotask(() => listeners.forEach(fn => fn()))
}
export function lipAsset(key: string): LipReply | undefined { return cache.get(key)?.result }

function request(clip: string, req: LipRequest, wait: Wait, strict: boolean,
  group?:{key:string;compute:()=>Promise<LipReply>}): string {
  const key = group?.key ?? JSON.stringify(req)
  let entry = cache.get(key)
  if (entry?.retry && entry.retry < Date.now()) entry = undefined
  if (!entry) {
    const read = reader
    if (!read) return ''
    const {pool,cap}=requestPool(req)
    const created: Entry = {pool}
    pool.delete(key)
    entry = created
    const pending = (group?group.compute():read(req)).then(result => {
      if (result.error) throw new Error(result.error)
      created.result = result
      return true
    }).catch(err => {
      created.result = { error: String(err) }
      created.retry = Date.now() + 15000
      report(clip, '⚠ ' + String(err) + (['stream','portrait','actor'].includes(req.kind)?'。保留原画面。':'。预览暂用极速模式。'))
      previewLog.warnOnce('lip-' + req.kind + String(err), 'face', '口型处理失败', { detail: String(err) })
      return false
    }).finally(() => {
      delete created.pending
      // Only completed entries participate. Ignore obsolete callbacks if
      // the audio reader was reset while an IPC request was in flight.
      if(cache.get(key)!==created)return
      pool.add(key)
      if(pool.size>cap){
        const oldest=pool.values().next().value!
        pool.delete(oldest)
        cache.delete(oldest)
      }
    })
    created.pending = pending
  }
  if(!entry.pending){
    entry.pool.delete(key)
    entry.pool.add(key)
  }
  cache.set(key, entry)
  const item = entry
  if (item.pending) wait(key, item.pending.then(ok => {
    if (!ok && strict) throw new Error(item.result?.error)
    return ok
  }))
  if (item.result?.error) {
    if (strict) throw new Error(item.result.error)
    report(clip, '⚠ ' + item.result.error + (['stream','portrait','actor'].includes(req.kind)?'。保留原画面。':'。预览暂用极速模式。'))
  }
  return key
}

// IPA → 张口、收圆、舌尖抬起。双唇音强制收口，过渡期内与相邻音素共发音。
function viseme(p: string): number[] {
  if (/^[bmp]$/.test(p)) return [0, 0, 0]
  if (/^[fv]$/.test(p)) return [0.18, -0.3, 0]
  if (/[uwʊyoɔɥø]/.test(p)) return [/[oɔ]/.test(p) ? 0.69 : 0.38, 0.96, 0]
  if (/[iɪjeɛæ]/.test(p)) return [p === 'æ' ? 0.78 : 0.42, -0.9, 0.08]
  if (/[aɑɐʌ]/.test(p)) return [0.94, -0.12, 0]
  if (/[lntdθð]/.test(p)) return [0.39, -0.16, 0.95]
  if (/[szʂɕʃʨʈ]/.test(p)) return [0.16, /[ʂʃ]/.test(p) ? 0.56 : -0.34, 0.37]
  return [0.49, 0.08, 0.16]
}
function articulation(cues: PhoneCue[], sec: number, flow: number): MotionValues {
  // Predict the lip contact before the release of a stop. The same envelope
  // is evaluated on seeks and on sequential playback, with no frame history.
  function envelope(t:number) {
    let value=1
    for (const cue of cues) {
      if (Math.abs(cue.from-t)>.17 || !/^[pbm]$/.test(cue.phone)) continue
      const contact=cue.from-.021
      const end=contact+(cue.phone==='m' ? Math.min(.021,(cue.to-cue.from)*.53) : .008)
      const distance=Math.max(contact-t,t-end,0)
      // Overlapping stops multiply. A hard minimum gives a triangular one-frame
      // spike between tightly spaced consonants.
      const u=Math.max(0,Math.min(1,(distance-.007)/(t<contact?.091:.088)))
      value*=u*u*(3-2*u)
    }
    return value
  }
  const ease=flow ? .5*envelope(sec)+.25*(envelope(sec-.018)+envelope(sec+.018)) : 1
  let open = 0, round = 0, tongue = 0, total = 0
  for (const cue of cues) {
    const d = Math.max(cue.from - sec, sec - cue.to, 0)
    if (d >= 0.038) continue
    const weight = (1 - d / 0.038) ** 2
    const shape = viseme(cue.phone)
    if (shape[0] === 0 && d <= .012 && !flow) return { __phoneOpen: 0, __phoneRound: 0, __tongue: 0 }
    open += weight * shape[0]
    round += weight * shape[1]
    tongue += weight * shape[2]
    total += weight
  }
  const result: MotionValues = total ? { __phoneOpen: open / total, __phoneRound: round / total, __tongue: tongue / total } : {}
  if (flow > 0) {
    result.__contact = ease
    if (ease < .06) result.__phoneOpen = 0
  }
  return result
}
function bestRef(refs: FaceMeshRef[], id: string, time: number) {
  return refs.find(r => r.a === id && time >= r.t0 && time <= r.t1)
}
export function nearestShot(key: string, time: number): LipShot | undefined {
  return lipAsset(key)?.shots?.reduce<LipShot | undefined>((best, s) =>
    !best || Math.abs(s.time - time) < Math.abs(best.time - time) ? s : best, undefined)
}
const fixed = (value: number) => Math.round(value * 10000) / 10000

// Each eight-frame group owns its two neighbours at both ends. Compute the
// lip plans from the actual timeline, including speed, volume and keyframes.
// Only the neutral source crop stays in the worker. No history of playback
// or results from a different edit are used.
function lowerGroup(project:Project,timeline:Timeline,clip:Clip,target:ResolvedLayer,ref:FaceMeshRef,
  refs:FaceMeshRef[],frame:number,wait:Wait,strict:boolean,extra:MotionValues) {
  const read=reader
  if(!read)return
  const first=Math.max(clip.startFrame,target.clip.startFrame)
  const last=Math.min(clipEndFrame(clip),clipEndFrame(target.clip))-1
  const start=first+Math.floor((frame-first)/8)*8
  const count=Math.min(8,last-start+1)
  if(count<1)return
  const video=target.asset.path,mesh=ref.f
  // The inspector may remove a default-valued key, or append it in a
  // different order after A/B testing. Both must reuse the same warm group.
  const values=clip.effect?.params??{}
  const params=LIVE_LIP_PARAMS.map(p=>p.key==='lowerRender'?0:(values[p.key]??p.default))
  params.push(values.lipReference??'',values.lowerModel??'')
  const id=JSON.stringify({kind:'lower',start,first,last,mesh,video,params,track:clip.paramTracks,
    fps:project.fps,clip:clip.id,source:target.clip,tracks:timeline.tracks,
    audio:timeline.clips.filter(c=>c.hasAudio),assets:project.assets.filter(a=>a.hasAudio).map(a=>[a.id,a.path,a.transcript?.words])})
  const compute=async():Promise<LipReply>=>{
    const build=async(at:number)=>{
      const src=getLayersAtFrame(project,at,timeline.id).find(l=>l.clip.id===target.clip.id)
      if(!src || src.sourceTimeSec<ref.t0-.001 || src.sourceTimeSec>ref.t1+.001)
        return {time:0,plan:null}
      const v=applyParamTracks(clip.effect?.params??{},clip.paramTracks,at-clip.startFrame) as MotionValues
      const audio=['ai','hybrid','personal','transfer'].includes(String(v.lipMode))?{...v,drive:'audio'}:v
      const time=src.sourceTimeSec
      const pending=warmFaceMesh(mesh)
      if(pending)await pending
      const face=faceMeshAt(mesh,time)
      if(!face || face==='pending' || face.unsafeLipFrame)return {time,plan:null}
      for(let pass=0;pass<3;pass++){
        const jobs:Promise<boolean>[]=[]
        const collect:Wait=(_,job)=>jobs.push(job)
        const drive=liveLipValues(project,timeline,clip,at,audio,collect)
        const more=advancedLips(project,timeline,clip,at,v,src,ref,refs,collect,true,true,true)
        if(jobs.length){await Promise.all(jobs);continue}
        const plan=lipPlan(face,{...v,...drive,...more},target.asset.width||1920,target.asset.height||1080)
        if(plan?.texture){
          delete plan.texture.measured
          delete plan.texture.surface
        }
        return {time,plan}
      }
      throw Error('下半脸窗口的发音数据未能就绪')
    }
    const frames=await Promise.all(Array.from({length:count+4},async (_,i)=>{
      // On an uncached seek, keep all twelve triangle rasterizations off
      // the current paint task. Explicit preparation and export can batch.
      if(!strict)await new Promise(resolve=>setTimeout(resolve,i*7))
      return build(Math.min(last,Math.max(first,start+i-2)))
    }))
    return read({kind:'lower',mesh,video,frames})
  }
  const key=request(clip.id,{kind:'lower',mesh,video,frames:[]},wait,strict,{key:id,compute})
  // Keep the (potentially long) cache key out of the saved effect parameters.
  extra.__lower=key
  extra.__lowerIndex=Math.floor(frame)-start
}

export function advancedLips(project: Project, timeline: Timeline, clip: Clip, frame: number, v: MotionValues,
  target: ResolvedLayer, ref: FaceMeshRef, refs: FaceMeshRef[], wait: Wait, strict = false, background = false, insideGroup=false): MotionValues {
  // The editor omits a default-valued mode when reopening a project.
  const mode = v.lipMode ?? 'fast'
  const flow = numParam(v,'lipFlow',0)
  const neural = numParam(v,'temporalMouth',0)>0
  const enhancement = neural ? {neural:true} : {}
  const profile=numParam(v,'portrait3D',0)>0 || (numParam(v,'dentition3D',0)>0 && numParam(v,'occlusion',0)>0)
  const render=numParam(v,'lowerRender',0)>0
  const status = (neural ? ' · 五帧口腔' : '')+(profile?' · 本人三维':'')+(render?' · 下半脸时序':'')
  const adaptive = mode === 'personal' || mode === 'hybrid' || mode === 'transfer'
  if (!reader || (!adaptive && mode !== 'stream' && mode !== 'fast' && mode !== 'real' && mode !== 'ai') || target.asset.kind !== 'video') return {}
  const id = clip.id
  const manual = (mode === 'real' || mode === 'fast') && v.drive === 'manual'
  const track = manual ? null : lipTrack(timeline, clip, strParam(v, 'audioTrackId', ''))
  if (!manual && !track) return {}
  const delay = numParam(v, 'delayMs', 0) * project.fps / 1000
  const layerAt = (f: number) => !track || f < delay ? undefined : getAudioLayers(project, f - delay, timeline.id).find(l => l.clip.trackId === track.id)
  const now = layerAt(frame)
  const video = target.asset.path
  const extra: MotionValues = {}
  const sec = now?.audioTimeSec ?? 0
  if (mode === 'stream') {
    // No transcript, reference animation, full-reel decode or neural video cache.
    const natural=numParam(v,'naturalMotion',0)>0
    if (!now || now.volume<=0) {
      const profile=natural?mouthProfileAt(ref.f,target.sourceTimeSec):undefined
      return {__lipOpen:0,__lipRound:0,...(profile?{...restControls(profile),__spokenGap:0,__spokenWidth:.055,__spokenContact:1}: {})}
    }
    const block=Math.max(0,Math.floor(sec*10+1e-7))
    const person=strParam(v,'speakerId','')||undefined
    const sequence=v.speakerSequence===true&&numParam(v,'facePixels',0)>0
    const parts=sequence&&v.speakerParts===true
      ? ["toothTravel","tongueTravel","lipTravel","cheekTravel","toothSurface","tongueSurface","lipSurface","cheekSurface"]
        .map(key=>Math.max(0,Math.min(1,numParam(v,key,0)))):undefined
    const pixels=!!parts&&v.speakerOcclusion===true&&v.speakerPixels===true&&numParam(v,'oralPixels',0)>0
    const reference=pixels&&v.speakerReference===true&&v.useReference===true
    const depth=natural&&reference&&numParam(v,'archMotion',0)>0&&numParam(v,'nativeDetail',0)>0
    const temporal=pixels||!!parts&&v.speakerOcclusion===true&&['rowMotion','rowEdge','surfaceGuard'].some(key=>numParam(v,key,0)>0)
    const articulation=!!parts&&v.speakerCues===true&&['soundTeeth','soundTongue','soundLift','soundCheek'].some(key=>numParam(v,key,0)>0)
    const detail=person && (sequence||['detailTeeth','detailTongue','lipRidges','lipVelocity','tongueTip','oralHigh'].some(k=>numParam(v,k,0)>0))
      ? {person,...(depth?{depth:true}:{}),...(sequence?{sequence:true,parts,...(temporal?{temporal:true}:{}),...(pixels?{pixels:true}:{}),...(reference?{reference:true}:{}),...(articulation?{articulation:true}:{})}:{}),gateDb:numParam(v,'gateDb',-44),response:numParam(v,'response',54),
        closure:numParam(v,'closure',.46),maxGap:Math.max(.05,Math.min(.48,numParam(v,'maxGap',.32)))} : undefined
    const halo=natural?{halo:true,...(person&&sequence&&numParam(v,'muscleLink',0)>0?{coarticulation:true}:{})}:{}
    const learned=!!detail || numParam(v,'actorMotion',0)>0 || numParam(v,'actorTexture',0)>0
    const native=person&&reference&&numParam(v,'nativeDetail',0)>0
    const weights=learned ? request(id,{kind:'actor',mesh:ref.f,video,person,...(native?{native:true}:{}),...(depth?{depth:true}:{})},wait,strict) : ''
    const model=lipAsset(weights)
    // Playback and full quality share the acoustic motion. A missing bank
    // always falls back to the regular model. Never use a draft on export.
    const fast=!!native && v.nativePlayback===true && !strict && !background && (!model||!!model.nativeMouth)
    let draft=fast && !!v.__streamPlaying
    const audio=now.asset.path
    // The tiny audio head also drives the cheeks and tooth exposure.
    // Skipping it would shift the corners and change the smile on pause.
    const quickCues=fast&&(articulation||reference)?{quickCues:true}:{}
    const light={kind:'stream' as const,audio,block,...halo,...quickCues}
    let key=request(id,draft?light:{kind:'stream',audio,block,detail,...halo},wait,strict)
    if(fast&&!draft&&!lipAsset(key)?.speech){
      // Keep the last in-sync pose on screen while a paused frame refines.
      const quickKey=JSON.stringify(light)
      if(lipAsset(quickKey)?.speech){key=quickKey;draft=true}
    }
    if (!background && !strict && (v.__streamPlaying || frame===clip.startFrame)) {
      // Small, bounded lead while playing a file. Follow each layer through
      // edits and speed changes. No look-ahead jobs on random scrubs or export.
      // The three-frame head needs one neighbouring packet as well.
      // Keep a 600 ms lead across the initial video decoder warm-up.
      const lead=fast?8:temporal?6:3
      if(fast&&!draft)request(id,light,()=>{},false)
      for(let i=1;i<=lead;i++){
        const f=frame+project.fps*i/10
        if(f>=clipEndFrame(clip))break
        const next=layerAt(f)
        if(next && next.volume>0) {
          const j=Math.max(0,Math.floor(next.audioTimeSec*10+1e-7))
          request(id,{kind:'stream',audio:next.asset.path,block:j,detail:fast?undefined:detail,...halo,...quickCues},()=>{},false)
        }
      }
    }
    const result=lipAsset(key)
    const portrait=profile ? request(id,{kind:'portrait',video,mesh:ref.f,
      rigFile:strParam(v,'lowerModel','')||ref.f.replace(/\.kbface$/i,'.kb3d')},wait,strict) : ''
    const rig=lipAsset(portrait)
    if(result?.error || rig?.error || model?.error)return {}
    if(!result?.speech || (profile&&!rig?.rig) || (learned && !model?.actor)){
      if(!background) report(id,'正在读取中文小模型与当前音频…')
      return {}
    }
    const pos=Math.max(0,Math.min(5,sec*50-block*5))
    if(!background) report(id,'中文小模型 · 实时推理'+(profile?' · 本人三维':'')+(learned?' · 本人网络':'')+(draft?' · 本人参考快速预览':detail?' · 时序 U-Net':'')+(result.faceRGB?' · 连续下半脸':'')+(parts&&!draft?' · 分区动作与纹理':'')+(result.articulation?' · 发音显隐':'')+(result.oralLayers?' · 时序遮挡':'')+(result.cavityRGB?' · 高清口腔生成':'')+(result.referenceUsed?' · 本人参考':'')+(natural?' · 自然发音':'')+(model?.nativeMouth?' · 原齿列':'')+(depth&&model?.nativeMouth?(hasDentalLayers(model.nativeMouth)?' · 齿舌分层':' · 双排牙参考不足'):'')+(result.depthUsed?' · 时序高清二代':''))
    // Align the envelope to the file clock separately from the speech
    // model's 80 ms look-ahead. Never borrow voice across an edit.
    let level: MotionValues = {}
    const shot=natural?mouthProfileAt(ref.f,target.sourceTimeSec):undefined
    if (numParam(v,'speechBalance',0)>0) {
      const at=frame-project.fps*.08
      if (layerAt(at)?.clip.id===now.clip.id) {
        const amplitude=liveLipValues(project,timeline,clip,at,{...v,drive:'audio',__restPart:shot?.parted??0},wait)
        level={__voiceLevel:amplitude.__voiceLevel,...(natural?{__voiceSpan:amplitude.__voiceSpan}:{})}
      }
    }
    const adapted=natural?calibratedLips(result.speech,pos,shot,result.speechHalo,v):{}
    const muscles=natural&&shot&&numParam(v,'muscleLink',0)>0?
      carrierMotionAt(ref.f,target.sourceTimeSec,shot.width):{}
    return {...streamControls(result.speech,pos,v),...adapted,...muscles,...level,...(draft?{__nativePlay:true}:{}),__carrierTime:target.sourceTimeSec,__atlas:portrait,
      ...(learned?{__actor:weights,__speech:key,__speechPos:pos}:{})}
  }
  const words = now?.asset.transcript?.words
  let count = 0
  if (now && now.volume > 0 && words?.length) {
    const start = Math.floor(sec / 12) * 12000
    const part = words.filter(w => w.endMs >= start - 120 && w.startMs < start + 12120)
      .map(({ word, startMs, endMs }) => ({ word, startMs, endMs }))
    const phones = lipAsset(request(id, { kind: 'phones', words: part }, wait, strict))?.phones
    if (phones?.length) {
      count = phones.length
      Object.assign(extra, articulation(phones, sec, flow))
    }
  }
  if (mode === 'fast') return extra
  if (mode === 'real' || adaptive || mode === 'ai') {
    const reference = manual && mode==='real' && flow>0 ? strParam(v,'lipReference','') : ''
    const load = (mesh: string) => request(id, { kind: 'atlas', video, mesh, ...enhancement,
      ...(profile && mesh===ref.f ? {rigFile:strParam(v,'lowerModel','') || mesh.replace(/\.kbface$/i,'.kb3d')}:{}), ...(reference ? {reference} : {}) }, wait, strict)
    if (reference) extra.__guideTime = target.sourceTimeSec
    const atlas = load(ref.f)
    extra.__atlas = atlas
    if(render && !insideGroup)lowerGroup(project,timeline,clip,target,ref,refs,frame,wait,strict,extra)
    if(profile || flow>0 || numParam(v,'sourceEnamel',0)>0 || numParam(v,'occlusion',0)>0) extra.__carrierTime = target.sourceTimeSec
    let provider = ''
    if (now && now.volume > 0) {
      if (adaptive) {
        const start = Math.max(0,Math.floor(sec/4)*4)
        const key = request(id, {kind:'motion',video,mesh:ref.f,audio:now.asset.path,start,driver:strParam(v,'motionDriver','auto')},wait,strict)
        const prediction = lipAsset(key)
        const idx = Math.min(120,Math.round(30*(sec-start)))
        const m = prediction?.motion?.[idx]
        if (m) {
          extra.__motionGap=m.gap
          extra.__motionWidth=m.width
          if (flow > 0 && prediction?.motion) {
            const curve=prediction.motion
            const at=(i:number)=>curve[Math.max(0,Math.min(curve.length-1,idx+i))]
            for (const key of ['gap','width'] as const) {
              const smoothed = (at(-2)[key]+4*at(-1)[key]+6*m[key]+4*at(1)[key]+at(2)[key])/16
              extra[key==='gap'?'__motionGap':'__motionWidth']=m[key]+(smoothed-m[key])*flow
            }
          }
          // Resample continuous geometry at the actual project timestamp.
          // Texture indices stay discrete to avoid blending different donors.
          const weight=Math.max(0,Math.min(1,numParam(v,'speechBalance',0)))
          if(weight && prediction?.motion){
            const phase=30*(sec-start)-idx
            const curve=prediction.motion
            const at=(i:number)=>curve[Math.max(0,Math.min(curve.length-1,idx+i))]
            const step=phase<0?-1:1
            for(const key of ['gap','width'] as const){
              const next=at(step)[key]
              const avg=(at(step-2)[key]+4*at(step-1)[key]+6*next+4*at(step+1)[key]+at(step+2)[key])/16
              const field=key==='gap'?'__motionGap':'__motionWidth'
              const current=Number(extra[field])
              extra[field]=current+weight*Math.abs(phase)*(next+(avg-next)*flow-current)
            }
          }
          extra.__motionTime=m.donor
          extra.__tongue = m.lift
          provider = prediction?.provider==='mark' ? 'NVIDIA Audio2Face · Mark' : '本人声音与嘴形匹配'
        }
      }
      if (video === now.asset.path) {
        const match = bestRef(refs, target.asset.id, sec)
        if (match) {
          const bank = match.f === ref.f ? atlas : load(match.f)
          const shot = nearestShot(bank, sec)
          if (shot && Math.abs(shot.time - sec) < 0.065) {
            extra.__originalBank = bank
            extra.__originalTime = sec
          }
        }
      }
    }
    const bank = lipAsset(atlas)
    if (!background && mode==='real' && !bank?.error) report(id, !bank ? '正在提取本人嘴形，先用原图和 3D 口腔…' :
      '本段 ' + (bank.shots?.length ?? 0) + ' 帧参考 · ' +
        (manual ? (bank.guide ? '手动控制 · 连续参考曲线' : '手动控制') : !now ? '配音空档' : count ? '按转录估算音素时序' : '无匹配音素，按音量和频谱驱动') +
        (extra.__originalBank ? ' · 同源嘴形' : ' · 3D 口腔')+status)
    if (!background && adaptive && bank && provider && mode!=='hybrid') report(id,provider+(extra.__originalBank && mode==='transfer'?' · 原声连续迁移':' · 连续选段')+status)
    if (!background && adaptive && mode!=='hybrid' && (!provider || !bank) && !bank?.error) report(id, !now ? '配音空档，收拢嘴唇。' : '正在分析本人发音和动作…')
    if (mode!=='hybrid' && mode!=='ai') return extra
  }
  if (!now || now.volume <= 0) {
    if (!background) report(id, '配音空档，收拢嘴唇。')
    return extra
  }
  // 一批只跨同一音视频剪辑。降采样按工程帧号锚定，相邻批共用端点，随机跳转不依赖播放历史。
  const step = v.aiSampling === 'full' ? 1 : Math.max(1, Math.round(project.fps / 10))
  const stride = step === 1 ? AI_BATCH : (AI_BATCH - 1) * step
  const first = Math.max(clip.startFrame, target.clip.startFrame, Math.ceil(now.clip.startFrame + delay))
  const last = Math.min(clipEndFrame(clip), clipEndFrame(target.clip), Math.ceil(clipEndFrame(now.clip) + delay)) - 1
  const start = first + Math.floor((frame - first) / stride) * stride
  const index = (frame - start) / step
  // Supply two real neighbours at each batch boundary, including random seeks.
  const pad=neural?2:0
  const times = Array.from({ length: 2*pad+Math.min(AI_BATCH, Math.ceil((last - start) / step) + 1) }, (_, i) => {
    const at = Math.max(first, Math.min(last, start + (i-pad) * step))
    const layers = getLayersAtFrame(project, at, timeline.id)
    const src = layers.find(l => l.clip.id === target.clip.id)
    const audio = delay ? layerAt(at) : layers.find(l => l.clip.id === now.clip.id)
    return { videoSec: fixed(src?.sourceTimeSec ?? target.sourceTimeSec),
      audio: audio && audio.volume > 0 ? audio.asset.path : '', audioSec: fixed(audio?.audioTimeSec ?? 0) }
  })
  extra.__videoTime = target.sourceTimeSec
  const key = request(id, { kind: 'ai', mesh: ref.f, video, times, ...enhancement }, wait, strict)
  const reply = lipAsset(key)
  if (!background && !reply?.error) report(id, reply ? 'MuseTalk · ' + (reply.cached ? '工程缓存' : reply.provider === 'dml' ? '显卡' : 'CPU') + ' · 当前帧已缓存'+status :
    'MuseTalk 正在生成，未完成的画面先用极速模式…')
  const left = Math.floor(index)
  const frac = (frame - (start + left * step)) / Math.max(1, Math.min(step, last - (start + left * step)))
  return { ...extra, __ai: key, __aiLeft: left+pad, __aiFrac: frac, __aiOffset: neural?times.length:0 }
}

/** 给面板的主动预热。每次只保留有限的口周小图，变更音轨、剪切、偏移或定位会自动换键。 */
export async function prepareLipPreview(project: Project, timeline: Timeline, clip: Clip, from: number,
  update: (done: number, total: number) => void, stop: () => boolean): Promise<void> {
  const v = (clip.effect?.params ?? {}) as MotionValues
  const refs = parseFaceMeshRefs(v.mesh)
  const start = from >= clip.startFrame && from < clipEndFrame(clip) ? Math.floor(from) : clip.startFrame
  const end = Math.min(clipEndFrame(clip), start + Math.round(project.fps * 20))
  let found = false
  for (let f = start; f < end && !stop(); f++) {
    const layers = getLayersAtFrame(project, f, timeline.id)
    const index = layers.findIndex(l => l.clip.id === clip.id)
    const target = layers.slice(0, index).reverse().find(l => l.clip.hasVideo && l.asset.kind === 'video')
    if (!target) continue
    const ref = bestRef(refs, target.asset.id, target.sourceTimeSec)
    if (!ref) continue
    found = true
    const jobs: Promise<boolean>[] = []
    advancedLips(project, timeline, clip, f, applyParamTracks(v, clip.paramTracks, f - clip.startFrame) as MotionValues, target, ref, refs, (_, job) => jobs.push(job), true, true)
    if (jobs.length) await Promise.all(jobs)
    if (f % 12 === 0 || f === end - 1) {
      update(f + 1 - start, end - start)
      await new Promise<void>(resolve => setTimeout(resolve, 0))
    }
  }
  if (!found) throw new Error('请先完成视频嘴唇定位')
}

/** 播放时只向前多读约一批，不让快速拖动把推理队列塞满。 */
export function prefetchLips(project: Project, timeline: Timeline, clip: Clip, target: ResolvedLayer, refs: FaceMeshRef[], f: number, v: MotionValues): void {
  if (v.lipMode==='stream' || f % 4 !== 0) return
  let pending = 0
  for (const e of cache.values()) if (e.pending && ++pending >= 2) return
  const ahead = v.lipMode === 'ai' && v.aiSampling === 'full' ? 8 : Math.round(project.fps * 0.75)
  const frame = f + ahead
  if (frame >= clipEndFrame(clip)) return
  const layer = getLayersAtFrame(project, frame, timeline.id).find(l => l.clip.id === target.clip.id)
  if (!layer) return
  const ref = bestRef(refs, layer.asset.id, layer.sourceTimeSec)
  if (!ref) return
  const values = applyParamTracks(clip.effect?.params ?? {}, clip.paramTracks, frame - clip.startFrame) as MotionValues
  advancedLips(project, timeline, clip, frame, values, layer, ref, refs, () => {}, false, true)
}
