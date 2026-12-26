import {clipEndFrame,getTimeline,type Clip,type Project} from '@kb/project-schema'
import {musicClipsOf} from '../musicFit'

// Linear PCM RMS is used for relative balance, not as a substitute for a LUFS delivery check.
export function bedGain(speech:number,music:number){
  if(!Number.isFinite(speech+music)||music<1e-5||speech<1e-5)return null
  return Math.round(1000*Math.min(1.4,Math.max(.02,speech*10**(-11/20)/music)))/1000
}
// Retain numbers only, never the original audio buffers. Re-use the same measurement
// when review follows layout in the same edit session; a re-open recomputes from disk.
const measured=new Map<string,number>()
async function level(path:string,c:Clip,fps:number){
  const key=JSON.stringify([path,c.assetId,c.inFrame,c.outFrame,fps])
  const cached=measured.get(key)
  if(cached!==undefined)return cached
  // Stream the audio through the desktop waveform decoder, including large
  // 4K/portrait movies. Only the clip interval contributes to the mean square.
  try{
    const {durationSec,rms}=await window.desktop.getWaveformDetail(path,8192)
    const v=rangeRms(rms,durationSec,c.inFrame/fps,c.outFrame/fps)
    if(v!==null){
      if(measured.size>=32)measured.clear()
      measured.set(key,v)
      return v
    }
  }catch{/* Older hosts without waveform IPC can still decode short audio. */}
  const res=await fetch(window.desktop.toMediaUrl(path))
  if(!res.ok||Number(res.headers.get('Content-Length'))>256*1024**2)throw Error('需要可读的短片音源')
  const pcm=await new OfflineAudioContext(2,1,12000).decodeAudioData(await res.arrayBuffer())
  const a=Math.round(c.inFrame*pcm.sampleRate/fps)
  const b=Math.min(pcm.length,Math.round(c.outFrame*pcm.sampleRate/fps))
  let e=0
  for(let k=0;k<pcm.numberOfChannels;k++){
    const x=pcm.getChannelData(k)
    for(let j=a;j<b;j++)e+=x[j]*x[j]
  }
  const rms=Math.sqrt(e/Math.max(1,(b-a)*pcm.numberOfChannels))
  if(measured.size>=32)measured.clear()
  measured.set(key,rms)
  return rms
}
export function rangeRms(buckets:readonly number[],duration:number,from:number,to:number){
  if(!(duration>0&&buckets.length&&to>from))return null
  const start=Math.max(0,from/duration*buckets.length)
  const end=Math.min(buckets.length,to/duration*buckets.length)
  if(!(end>start))return null
  let energy=0
  for(let i=Math.floor(start);i<end;i++){
    const weight=Math.min(i+1,end)-Math.max(i,start)
    energy+=weight*buckets[i]*buckets[i]
  }
  return Number.isFinite(energy)?Math.sqrt(energy/(end-start)):null
}
export type BedCheck={bedId:string;voiceId:string;diffDb:number;gain:number}
export async function measureBed(p:Project,speaker:Clip,bed:Clip):Promise<BedCheck|null>{
  if([bed,speaker].some(c=>c.hidden||!c.hasAudio||!c.volume||c.volumeKeyframes?.length))return null
  const path=(c:Clip)=>p.assets.find(a=>a.id===c.assetId)?.path
  const song=path(bed),voice=path(speaker)
  if(!voice||!song)return null
  try{
    const m=await level(song,bed,p.fps)
    const s=await level(voice,speaker,p.fps)*speaker.volume
    const gain=bedGain(s,m)
    if(gain===null)return null
    return {bedId:bed.id,voiceId:speaker.id,diffDb:20*Math.log10(m*bed.volume/s),gain}
  }catch{return null}
}
// A proxy becoming ready changes the project object, but not the mix.
// A user changing the source, gain, trim or envelope must still win.
export function sameMix(before:Project,after:Project,tid:string,id:string,voiceId:string){
 const key=(p:Project)=>{
   const t=p.timelines.find(v=>v.id===tid)
   if(!t||p.activeTimelineId!==tid)return null
   const clips=t.clips.filter(c=>c.id===id||c.id===voiceId)
   if(clips.length!==2)return null
   return JSON.stringify([p.fps,...clips.map(c=>[c.id,c.assetId,c.trackId,c.startFrame,c.inFrame,c.outFrame,c.hasAudio,c.volume,c.volumeKeyframes,c.hidden,
      t.tracks.find(r=>r.id===c.trackId)?.muted,p.assets.find(a=>a.id===c.assetId)?.path])])
 }
 const prior=key(before)
 return prior!==null&&prior===key(after)
}
export async function balanceNarration(p:Project,tid:string,speaker:Clip,apply:(id:string,gain:number)=>boolean){
  const tl=getTimeline(p,tid)
  const beds=musicClipsOf(tl,p.assets).filter(c=>c.startFrame<clipEndFrame(speaker)&&clipEndFrame(c)>speaker.startFrame)
  if(!beds.length)return '未找到配乐，请先用 add_music_bed 添加'
  const bed=beds[0]
  if(beds.length!==1 || [bed,speaker].some(c=>!c.volume||!c.hasAudio||c.volumeKeyframes?.length||tl.tracks.find(x=>x.id===c.trackId)?.muted))return '有多条配乐、静音或手工包络，已保留'
  const check=await measureBed(p,speaker,bed)
  if(!check)return '未能测量有效音频，已保留配乐音量，请抽听确认'
  const g=check.gain
  if(!apply(bed.id,g))return '时间线已变更，已保留配乐音量'
  const delta=-check.diffDb+20*Math.log10(bed.volume/g)
  const caution=delta>19?'，增益达到上限后配乐仍过轻，请更换同类曲目再复测':delta<7?'，配乐仍偏响，请复测人声':''
  return '配乐 '+bed.volume+' → '+g+'，音乐比口播低约 '+delta.toFixed(1)+' dB RMS'+caution
}
