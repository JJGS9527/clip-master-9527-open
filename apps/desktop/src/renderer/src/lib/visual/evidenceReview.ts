import {clipEndFrame,clipProducesSound,type Project,type Timeline} from '@kb/project-schema'
import {brokenJoin,clauseJoinIsBroken,weakFocus} from './semanticRhythm'
import type {ReviewIssue} from '../videoReview'
const motionVerb=/擦几下|推开|洇开|渗入|翻到|往里走|带了下来|吹走|摩擦|上升|融化|滴下|升起|冷却|膨胀|落下|弯曲|碰撞|流过|转动|滑动|压出|翘起|剥离|流入|消失|卷走|显出来|划出/

// A clause boundary only counts when the matching source audio still plays
// under this exact cut. An old ASR result or unrelated voice must not excuse
// a broken phrase. Index by timeline frame, preserving the trim on each clip.
const normalize=(s:string)=>s.replace(/[\s，。！？、：；,.!?:;“”]/g,'')
type Boundary={left:string;right:string}
function transcriptCuts(p:Project,tl:Timeline){
 const media=new Map(p.assets.map(a=>[a.id,a]))
 const cuts=new Map<number,Boundary[]>()
 const tolerance=Math.max(1,Math.round(p.fps*.045))
 for(const c of tl.clips){
  if(c.hidden||!c.hasAudio)continue
  const lines=media.get(c.assetId)?.transcript?.segments
  if(!lines?.length||!clipProducesSound(tl,c))continue
  const at=(ms:number)=>Math.round(ms*p.fps/1000)+c.startFrame-c.inFrame
  const end=clipEndFrame(c)
  for(let i=1;i<lines.length;i++){
   const a=lines[i-1],b=lines[i],pos=at(b.startMs)
   if(pos<=c.startFrame||pos>=end||at(a.endMs)<=c.startFrame||b.startMs<a.startMs)continue
   const left=normalize(a.text),right=normalize(b.text)
   if(!left||!right)continue
   const row=cuts.get(pos)??[]
   row.push({left,right})
   cuts.set(pos,row)
  }
 }
 return (frame:number,before:string,after:string)=>{
  const a=normalize(before),b=normalize(after)
  if(!a||!b)return false
  for(let f=frame-tolerance;f<=frame+tolerance;f++){
   if(cuts.get(f)?.some(x=>x.left.endsWith(a)&&x.right.startsWith(b)))return true
  }
  return false
 }
}
export function evidenceReview(p:Project,tl:Timeline){
 const fps=p.fps,items=tl.clips.filter(c=>!c.hidden).sort((a,b)=>a.startFrame-b.startFrame)
 const media=new Map(p.assets.map(a=>[a.id,a])),subs=items.filter(c=>c.subtitle)
 const images=items.filter(c=>/\.(?:png|jpeg|jpg|avif|webp)$/i.test(media.get(c.assetId)?.path||''))
 const issues:ReviewIssue[]=[]
 function flag(code:string,title:string,how:string,t:number,strong=false){
  if(issues.filter(x=>x.code===code).length<2)issues.push({code,title,how,atSec:+t.toFixed(2),level:strong?'P1':'P2'})
 }
 const names=subs.map(c=>media.get(c.assetId)?.name||'')
 const marks=subs.map(c=>String(c.subtitle?.params?.keyword||'')).filter(Boolean)
 const counts=new Map<string,number>(),uses=new Map<string,number>()
 const beats:{at:number;state:string}[]=[]
 for(const c of items){
  const a=media.get(c.assetId),b=String(c.effect?.params?.beats||'')
  if(a&&c.hasAudio&&!c.hasVideo&&clipEndFrame(c)-c.startFrame<=2*fps)counts.set(a.path,(counts.get(a.path)||0)+1)
  if(b&&/^fx-eb[12]-/.test(c.effect?.id||''))for(const item of b.split('|')){
   const [sec,state]=item.trim().split(/\s+/)
   if(state&&Number.isFinite(+sec))beats.push({at:c.startFrame/fps+Number(sec),state})
  }
 }
 for(const c of images){
  const file=media.get(c.assetId)?.path||c.assetId
  uses.set(file,(uses.get(file)||0)+1)
  if(uses.get(file)===3)flag('repeat-still','同一张图片已出现三次','保留必要回扣，改用动作前后对照或更换角度',c.startFrame/fps)
  const claim=subs.findIndex((x,i)=>motionVerb.test(names[i])&&Math.min(clipEndFrame(x),clipEndFrame(c))-Math.max(x.startFrame,c.startFrame)>.65*fps)
  if(claim>=0)flag('missing-motion','动作原话配了静态图「'+names[claim]+'」','核对主体是否真的发生变化，考虑连续视频或过程演示',subs[claim].startFrame/fps,true)
 }
 let atSourceCut:ReturnType<typeof transcriptCuts>|undefined
 for(let i=1;i<subs.length;i++)if(subs[i].trackId===subs[i-1].trackId&&Math.abs(subs[i].startFrame-clipEndFrame(subs[i-1]))<fps*.19&&brokenJoin(names[i-1],names[i])){
  atSourceCut??=transcriptCuts(p,tl)
  if(atSourceCut(subs[i].startFrame,names[i-1],names[i])&&!clauseJoinIsBroken(names[i-1],names[i],true))continue
  flag('reading-break','字幕语义可能断开「'+names[i-1]+' / '+names[i]+'」','合并原文后按词时重新切句，保留完整动作和受词',subs[i].startFrame/fps)
 }
 const common=marks.filter(weakFocus).length
 if(marks.length>=4&&common>marks.length*.55)flag('ordinal-focus',common+'/'+marks.length+' 处高亮为弱词或顺序词','改为强调物体、动作、变化结果或有单位的数值',0,true)
 const repeat=Math.max(0,...counts.values()),total=Array.from(counts.values()).reduce((a,b)=>a+b,0)
 if(total>=6&&repeat/total>.55)flag('repeated-cue','同一短音效使用 '+repeat+'/'+total+' 次','删去纯换镜嗖声，只保留有意义的动作和反差',0)
 let brief=0
 for(let i=1;i+1<beats.length;i++){
  const a=beats[i],b=beats[i+1]
  if(a.state==='wide'&&b.state!=='wide'&&beats[i-1].state!=='wide'&&b.at-a.at<1.3){
   brief++;flag('short-return','全幅人物短暂回切 '+(b.at-a.at).toFixed(2)+' 秒','同一动作连续展示，合并没有新信息的回切',a.at)
  }
 }
 const seconds=images.reduce((t,c)=>t+(clipEndFrame(c)-c.startFrame)/fps,0)
 return {issues,stats:{静图段数:images.length,不同静图:uses.size,静图轨道秒数:+seconds.toFixed(1),字幕高亮:marks.length,弱词高亮:common,短回切:brief,相同短音效最多次数:repeat}}
}