import { clipAudioSettings, clipAudioSourceFrame, speedWindowsForTimeline } from '@kb/composition-graph'
import { clipEndFrame, clipVolumeAt, createId, createTrack, getTimeline, mapTimeline, syncTimelineTracks,
  type Asset, type Clip, type Project, type TranscriptWord } from '@kb/project-schema'
import { useEditor } from '../store'
import { beginHistoryGroup, endHistoryGroup } from './history'
import { encodeWav } from './sfx/engine'

const EN = /\b(?:fuck(?:ing|ed|er|ers|s)?|motherfuck(?:er|ers|ing)|shit(?:ty|head|heads)?|bullshit|bitch(?:es|ing)?|assholes?|dickheads?)\b/gi
const ZH = /(?:傻逼|傻比|狗日的|去你妈(?:的)?|他妈的|她妈的|妈了个逼|操你妈|草你妈|滚你妈(?:的)?|你妈的|肏)/gu
const PREFIX = 'review-bleep-'
type Range = { from: number; to: number }
type SecondsRange = { fromSec: number; toSec: number }
type Hit = Range & { clipId: string; trackId: string; word: string; locked: boolean }
type Mode = 'scan' | 'beep' | 'mute'

function matches(text: string): boolean {
  EN.lastIndex = 0
  ZH.lastIndex = 0
  return EN.test(text.replace(/['’]/g, '')) || ZH.test(text.replace(/\s+/g, ''))
}

const wholeChinese = new RegExp('^(?:' + ZH.source + ')$', 'u')
const cleanHanToken = (text: string): string => text.trim().replace(/^[\p{P}]+|[\p{P}]+$/gu, '')
function timedProfanity(words: TranscriptWord[]): TranscriptWord[] {
  const result: TranscriptWord[] = []
  for (let i = 0; i < words.length; i += 1) {
    const first = words[i]
    if (matches(first.word)) {
      result.push(first)
      continue
    }
    let phrase = cleanHanToken(first.word)
    if (!/^\p{Script=Han}+$/u.test(phrase)) continue
    let last = first
    for (let j = i + 1; j < words.length && j <= i + 4; j += 1) {
      const next = words[j], piece = cleanHanToken(next.word)
      if (next.startMs - last.endMs > 160 || !/^\p{Script=Han}+$/u.test(piece)) break
      phrase += piece
      last = next
      if (wholeChinese.test(phrase)) {
        result.push({ word: phrase, startMs: first.startMs, endMs: last.endMs })
        i = j
        break
      }
    }
  }
  return result
}

function redact(text: string): string {
  return text.replace(EN, '•••').replace(ZH, '•••')
}

export function combineReviewRanges<T extends Range>(rows: T[]): Range[] {
  const sorted = [...rows].sort((a,b)=>a.from-b.from)
  const result: Range[] = []
  for(const row of sorted){
    const last = result.at(-1)
    if(last && row.from <= last.to) last.to = Math.max(last.to,row.to)
    else result.push({from:row.from,to:row.to})
  }
  return result
}

export function reviewMuteEnvelope(clip: Clip, ranges: Range[]): NonNullable<Clip['volumeKeyframes']> {
  const keys = new Map((clip.volumeKeyframes ?? []).map(k=>[k.frame,k.value]))
  const end=clipEndFrame(clip)-clip.startFrame
  const marks=combineReviewRanges(ranges.map(r=>({from:Math.max(0,r.from-clip.startFrame),to:Math.min(end,r.to-clip.startFrame)})))
  for(const r of marks){
    for(const offset of keys.keys()) if(offset>=r.from && offset<r.to) keys.delete(offset)
    if(r.from>0 && !marks.some(x=>x.from<=r.from-1 && r.from-1<x.to)) keys.set(r.from-1,clipVolumeAt(clip,clip.startFrame+r.from-1))
    keys.set(r.from,0)
    keys.set(r.to-1,0)
    if(r.to<end) keys.set(r.to,clipVolumeAt(clip,clip.startFrame+r.to))
  }
  return [...keys].sort(([a],[b])=>a-b).map(([frame,value])=>({frame,value}))
}

export function scanProfanity(project: Project,timelineId: string,untilSec?: number,extra: readonly SecondsRange[] = []) {
  const timeline=getTimeline(project,timelineId)
  const fps=project.fps
  const limit=Number.isFinite(untilSec)?Math.max(1,Math.round(untilSec!*fps)):Infinity
  const assets=new Map(project.assets.map(a=>[a.id,a]))
  const tracks=new Map(timeline.tracks.map(t=>[t.id,t]))
  const solo=timeline.tracks.some(t=>t.solo && !t.muted && (t.kind==='audio'||t.kind==='video'||t.kind==='mixed'))
  const retimes=speedWindowsForTimeline(project,timeline.id)
  const hits: Hit[]=[]
  const missing = new Set<string>()
  const chosen=combineReviewRanges(extra.map(r=>({from:Math.floor(r.fromSec*fps),to:Math.ceil(r.toSec*fps)})))
  for(const clip of timeline.clips) {
    const asset=assets.get(clip.assetId), track=tracks.get(clip.trackId)
    if(!asset || !track || !clip.hasAudio || clip.hidden || track.muted || (solo&&!track.solo) || clip.startFrame>=limit ||
      !asset.hasAudio || (asset.kind!=='video'&&asset.kind!=='audio') ||
      ['music','sfx','ambience'].some(r=>r===track.role) || asset.synthesized==='music' || asset.synthesized==='sfx' ||
      (clip.volume<=0 && !clip.volumeKeyframes?.some(k=>k.value>0))) continue
    const words=asset.transcript?.words ?? []
    if(!words.length) missing.add(asset.name)
    const stop=Math.min(limit,clipEndFrame(clip))
    const speed=retimes.get(clip.id)
    for(const r of chosen){
      const start=Math.max(clip.startFrame,r.from)
      const end=Math.min(stop,r.to)
      let open=-1
      for(let f=start;f<=end;f++){
        const retimeMutes=speed?.audioMode==='mute' && speed.startFrame<=f && f<speed.startFrame+speed.frames
        if(f<end&&!retimeMutes&&clipVolumeAt(clip,f)>.001){
          if(open<0)open=f
        }else if(open>=0){
          hits.push({from:open,to:f,word:'',clipId:clip.id,trackId:track.id,locked:track.locked})
          open=-1
        }
      }
    }
    const tokens=timedProfanity(words)
    if(!tokens.length)continue
    const audio=clipAudioSettings(clip)
    for(const w of tokens){
      const from=Math.max(0,w.startMs-.027*1000)*fps/1000
      const to=Math.max(w.startMs+80,w.endMs)+41
      const until=to*fps/1000
      const start=speed?clip.startFrame:Math.max(clip.startFrame,clip.startFrame+Math.floor((from-clip.inFrame)/audio.speed))
      const end=speed?stop:Math.min(stop,clip.startFrame+Math.ceil((until-clip.inFrame)/audio.speed))
      let open=-1
      const add=(last:number)=>{
        if(open>=0 && Array.from({length:last-open},(_,i)=>open+i).some(f=>clipVolumeAt(clip,f)>.001))
          hits.push({from:open,to:last,word:w.word,clipId:clip.id,trackId:track.id,locked:track.locked})
        open=-1
      }
      for(let f=start;f<end;f++){
        const win=speed && speed.startFrame<=f && f<speed.startFrame+speed.frames ? speed : null
        const at=clipAudioSourceFrame(clip,f,win,audio.speed,asset.durationFrames)
        const after=clipAudioSourceFrame(clip,f+1,win,audio.speed,asset.durationFrames)
        if(win?.audioMode!=='mute' && at<until && Math.max(at+.01,after)>from){if(open<0)open=f}
        else add(f)
      }
      add(end)
    }
  }
  return { hits, missing:[...missing] }
}

function tone(length:number,frequency:number): Uint8Array {
  const sr=48000
  const a=new Float32Array(Math.max(1,Math.round(length*sr)))
  const ramp=Math.min(Math.round(sr*.009),Math.floor(a.length/5))
  for(let i=0;i<a.length;i++) a[i]=Math.sin(2*Math.PI*frequency*i/sr)*.18*Math.min(1,i/Math.max(1,ramp),(a.length-1-i)/Math.max(1,ramp))
  return encodeWav(a,a,sr)
}

export async function reviewProfanity(timelineId: string, mode: Mode, opts: {untilSec?:number;frequency?:number;ranges?:SecondsRange[]}={}) {
  const snapshot=useEditor.getState().project
  const timeline=getTimeline(snapshot,timelineId)
  const fps=snapshot.fps
  const result=scanProfanity(snapshot,timeline.id,opts.untilSec,opts.ranges)
  const spans=(list:Hit[])=>combineReviewRanges(list).map(r=>({fromSec:r.from/fps,toSec:r.to/fps}))
  if(mode==='scan'||!result.hits.length)
    return { mode, 命中:spans(result.hits), 未转写:result.missing, 已处理:0, ok:true }
  if(result.hits.some(x=>x.locked))
    return {mode,命中:spans(result.hits),未转写:result.missing,已处理:0,ok:false,message:'命中片段所在轨道已锁定，请先解锁后重试'}
  const groups=combineReviewRanges(result.hits)
  const frequency=Math.round(Math.min(1600,Math.max(650,opts.frequency??1000)))
  const assets=new Map<number,Asset>()
  const useClipIds=new Map<string,Hit[]>()
  for(const h of result.hits) useClipIds.set(h.clipId,[...useClipIds.get(h.clipId)??[],h])
  if(mode==='beep'){
    for(const frames of new Set(groups.map(r=>r.to-r.from))){
      const stem=PREFIX+frequency+'-'+frames+'-'+fps
      const saved=await window.desktop.writeGeneratedAudio(stem,tone(frames/fps,frequency),'sfxRender')
      if(!saved.ok || !saved.path) return {mode,ok:false,已处理:0,message:saved.message,命中:spans(result.hits)}
      const present=snapshot.assets.find(a=>a.path===saved.path)
      const imported=present??(await window.desktop.importMediaPaths([saved.path],fps)).assets[0]
      if(!imported)return {mode,ok:false,已处理:0,message:'哔声素材导入失败',命中:spans(result.hits)}
      assets.set(frames,{...imported,synthesized:'sfx'})
    }
  }
  if(useEditor.getState().project!==snapshot) return {mode,ok:false,已处理:0,message:'生成期间时间线发生变化，请重新审核',命中:spans(result.hits)}
  const audioTrack=mode==='beep' ? createTrack('audio','审核 · 短哔声','sfx') : undefined
  if(audioTrack && timeline.tracks.some(t=>t.solo&&!t.muted)) audioTrack.solo=true
  const byAsset=new Map(snapshot.assets.map(a=>[a.id,a]))
  const cleaned:Asset[]=[]
  const clips=timeline.clips.map(clip=>{
    const list=useClipIds.get(clip.id)
    if(list) return {...clip,volumeKeyframes:reviewMuteEnvelope(clip,list)}
    const asset=byAsset.get(clip.assetId)
    if(asset?.kind!=='subtitle'||timeline.tracks.some(t=>t.id===clip.trackId&&t.locked)||
      !groups.some(r=>r.from<clipEndFrame(clip)&&r.to>clip.startFrame))return clip
    const name=redact(asset.name)
    if(name===asset.name)return clip
    const next={...asset,id:createId('asset'),name}
    cleaned.push(next)
    return {...clip,assetId:next.id}
  })
  if(audioTrack)for(const r of groups){
    const asset=assets.get(r.to-r.from)!
    clips.push({id:createId('clip'),assetId:asset.id,trackId:audioTrack.id,startFrame:r.from,inFrame:0,outFrame:r.to-r.from,volume:.18,opacity:1,hasVideo:false,hasAudio:true})
  }
  const additions=[...assets.values(),...cleaned].filter(a=>!byAsset.has(a.id))
  beginHistoryGroup('审核：脏话短哔声')
  try{
    const project=mapTimeline({...snapshot,assets:[...snapshot.assets,...additions]},timeline.id,t=>
      syncTimelineTracks({...t,clips,tracks:audioTrack?[...t.tracks,audioTrack]:t.tracks}))
    useEditor.setState({project})
  }finally{endHistoryGroup()}
  return {mode,ok:true,命中:spans(result.hits),未转写:result.missing,已处理:groups.length,字幕改写:cleaned.length,hz:mode==='beep'?frequency:undefined}
}
