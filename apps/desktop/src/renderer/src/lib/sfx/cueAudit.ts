import {clipDurationFrames, clipProducesSound, type Clip, type Timeline} from '@kb/project-schema'

type Declaration = {at:number;sfx:string}
export type SoundPoint = {clipId:string; frame:number; origin:'track'|'overlay'; key:string}
type Pair = [SoundPoint,SoundPoint]

/** The motion watcher renders relative cue offsets (negative ones from the
 * end) into one clip-local file. Count the cues, not just the file or the
 * initial frame. Opaque baked audio is not a list of recoverable events. */
export function auditSoundPoints(timeline:Timeline, fps:number, tracks:Clip[],
  declarations:(clip:Clip)=>readonly Declaration[]|undefined, fileKey:(clip:Clip)=>string) {
  const events:SoundPoint[]=[]
  let suppressed=0, resolved=0, opaque=0
  for(const clip of tracks){
    if(!clipProducesSound(timeline,clip)) continue
    events.push({origin:'track',key:fileKey(clip),frame:clip.startFrame,clipId:clip.id})
  }
  for(const c of timeline.clips){
    if(!c.motion&&!c.sticker)continue
    const cues=declarations(c)
    if(!c.sound?.path){
      if(cues?.length&&c.sound&&!c.sound.key) suppressed++
      continue
    }
    if(!clipProducesSound(timeline,c))continue
    if(!cues?.length||!/^ms\d+-/.test(c.sound.key||'')){opaque++;continue}
    resolved++
    const length=clipDurationFrames(c)
    for(const cue of cues){
      if(!Number.isFinite(cue.at))continue
      const relative=Math.round((cue.at<0?Math.max(0,length/fps+cue.at):cue.at)*1000)/1000
      if(relative>=length/fps)continue
      const offset=Math.min(length-1,Math.round(relative*fps))
      events.push({origin:'overlay',key:cue.sfx,clipId:c.id,frame:c.startFrame+offset})
    }
  }
  events.sort((a,b)=>a.frame-b.frame)
  const near:Pair[]=[],last=new Map<string,SoundPoint>()
  const repeats=new Map<string,SoundPoint[]>()
  let dense:SoundPoint[]=[]
  for(let i=0;i<events.length;i++){
    const point=events[i]!
    const opposite=last.get(point.origin==='track'?'overlay':'track')
    if(opposite&&point.frame-opposite.frame<=Math.round(fps*.18)) near.push([opposite,point])
    last.set(point.origin,point)
    if(!dense.length&&i>=4&&point.frame-events[i-4]!.frame<fps)dense=events.slice(i-4,i+1)
    const key=point.origin+'-'+point.key
    const group=repeats.get(key)??[]
    group.push(point)
    repeats.set(key,group)
  }
  // One intentionally repeated motif on one card should not raise an alarm.
  const recurring=[...repeats.values()].filter(group=>group.length>=6&&new Set(group.map(e=>e.clipId)).size>=3)
    .sort((a,b)=>b.length-a.length)[0]??[]
  const track=events.filter(e=>e.origin==='track')
  return {near,dense,recurring,stats:{
    独立音效段:track.length,不同独立来源:new Set(track.map(e=>e.key)).size,
    自带声音片段:resolved,动效声明点:events.length-track.length,停用自带声音片段:suppressed,
    其他已合成声音片段:opaque,两路邻近次数:near.length,可定位总点数:events.length
  }}
}
