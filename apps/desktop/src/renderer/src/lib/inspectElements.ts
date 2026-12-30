import { inspectMgObjects } from './mgObjectScene'
import { applyParamTracks, materialClipsFor } from '@kb/composition-graph'
import { clipDurationFrames, clipEndFrame, getTimeline, type Asset, type Clip, type Project } from '@kb/project-schema'
import { tutorialCameraElements, frenzyElements, lensElements, colorSplitElements, filterElements, orbitElements, arenaElements, bookElements, inspectPaintNodes, withEffectImageProbe, type MotionValues, openNativeScene, blitWithEffects, drawMotionAsset, drawStickerAsset, isSplitEffect,
  decodeTalkCardPlan, paintSplitLayout, type ObjectDescriptor, type SplitPaintSource, type DrawBox } from '@kb/preview-engine'

function canvas(w:number,h:number){
  const el=document.createElement('canvas')
  el.width=Math.max(1,Math.round(w))
  el.height=Math.max(1,Math.round(h))
  return el
}
export function inspectClip(clip:Clip,project:Project,expand?:string,timelineId?:string) {
  if(clip.transitionStrip)return []
  const {motion,sticker,effect}=clip
  if(!motion&&!sticker&&!effect)return []
  const scale=320/Math.max(project.width,project.height)
  const dest=canvas(project.width*scale,project.height*scale)
  const w=dest.width,h=dest.height
  const work=canvas(w,h)
  const ctx=dest.getContext('2d',{willReadFrequently:true})!
  const wctx=work.getContext('2d',{willReadFrequently:true})!
  const length=clipDurationFrames(clip)
  const total=clip.element?.totalFrames??length
  const duration=total/project.fps
  const values:MotionValues={...(motion??effect??sticker)?.params,__clipSec:duration,__elementPart:clip.element?.part??''}
  if (effect?.id === 'fx-eb5-filterbeat' || effect?.id === 'fx-eb5-paintframe') return filterElements(values, effect.id === 'fx-eb5-filterbeat', total, project.fps)
  if (effect?.id === 'fx-eb6-tutcam') return tutorialCameraElements(values,total,project.fps)
  if (effect?.id === 'fx-lab-lens') return lensElements(values,total)
  if (effect?.id === 'fx-color-split') return colorSplitElements(values, total, project.fps)
  if (effect?.id === 'fx-orbit-text') return orbitElements(values, project.fps)
  if (effect?.id === 'fx-eb7-arena') return arenaElements(values,total,project.fps,project.width,project.height)
  if (effect?.id === 'fx-book-open') {
    const timeline=getTimeline(project,timelineId)
    const source=timeline.clips.find(c=>c.hasVideo&&!c.effect&&!c.motion&&!c.sticker&&c.startFrame<clipEndFrame(clip)&&clipEndFrame(c)>clip.startFrame)
    const media=source&&project.assets.find(a=>a.id===source.assetId)
    const ratio=media?.width&&media?.height?media.width/media.height:project.width/project.height
    return bookElements(values,duration,project.width/project.height,ratio)
  }
  if (sticker?.id.startsWith('pk-art-') && expand) values.__letterMember = expand
  const paint=(c:CanvasRenderingContext2D,b:DrawBox)=>{
    c.fillStyle='#36597c'
    c.fillRect(b.x,b.y,b.w,b.h)
  }
  const sources:SplitPaintSource[]=Array.from({length:4},(_,i)=>({kind:'media',opacity:1,lane:i+1,hasAudio:i===0,
    srcW:w,srcH:h,clipId:'v'+i,label:'V'+(i+1),paint}))
  const sample=canvas(w,h)
  paint(sample.getContext('2d')!,{x:0,y:0,w,h})
  // A media cell is painted with drawImage, never fillRect. Use the real
  // clip IDs and clocks so views selected by a window plan can be discovered.
  const drawCell=(c:CanvasRenderingContext2D,b:DrawBox)=>c.drawImage(sample,b.x,b.y,b.w,b.h)
  const timed=effect && isSplitEffect(effect.id) ? getTimeline(project,timelineId) : undefined
  const cells=timed?.clips.filter(c=>c.hasVideo && !c.hidden && c.startFrame<clipEndFrame(clip) &&
    clipEndFrame(c)>clip.startFrame && !c.effect && !c.sticker && c.id!==clip.id).map(c=>{
    const a=project.assets.find(item=>item.id===c.assetId)
    return {clip:c,asset:a,lane:timed.tracks.length-timed.tracks.findIndex(track=>track.id===c.trackId)}
  }).sort((a,b)=>a.lane-b.lane)??[]
  const splitSources=(f:number):SplitPaintSource[]=>{
    if(!cells.length)return sources.map(src=>({...src,paint:drawCell}))
    const cursor=f+clip.startFrame
    return cells.filter(({clip:c})=>c.startFrame<=cursor&&clipEndFrame(c)>cursor).map(({clip:c,asset:a,lane})=>({
      kind:c.motion?'motion':'media',opacity:c.opacity??1,lane,hasAudio:c.hasAudio,
      srcW:a?.width??w,srcH:a?.height??h,clipId:c.id,label:a?.name??c.id,paint:drawCell,
      localSec:(cursor-c.startFrame)/project.fps,startSec:c.startFrame/project.fps
    }))
  }
  if(effect){
    const picks=materialClipsFor(project,clip,timelineId)
    if(picks.length){
      values.__storyIds=picks.map(p=>p.asset.id).join(',')
      values.__materialAt=picks.map(p=>((p.clip.startFrame-clip.startFrame+(clip.element?clip.inFrame:0))/project.fps).toFixed(3)).join(',')
      for(const [i,pick] of picks.entries()){
        const slot=i===0?'img':'img'+(i+1)
        values[slot]||='probe-slot:'+pick.clip.id
      }
    }
  }
  if(effect?.id==='fx-eb5-frenzy')return frenzyElements(values,total,project.fps)
  const frames=new Set([.5,.15,.85,0,1].map(k=>Math.floor((length-1)*k)))
  const page=clip.element?.part?.startsWith('matchpage-')
  if(page)for(let i=0;i<Math.min(length,32);i++)frames.add(Math.floor(i*length/Math.min(length,32)))
  const mv=effect?.id.startsWith('fx-e18-')
  if(mv)for(let i=1;i<20;i+=2)frames.add(Math.floor((length-1)*i/20))
  const card=effect?.id==='fx-split-talk-card'
  if(card){
    const plan=decodeTalkCardPlan(values.plan)
    const pick=(t:number)=>{
      const f=Math.floor(t*project.fps)-(clip.element?clip.inFrame:0)
      if(f>=0&&f<length)frames.add(f)
    }
    // Inspect every layout and subtitle, including brief crossfades between cards.
    for(const [i,state] of (plan?.s??[]).entries()){
      const end=plan?.s[i+1]?.t??duration
      pick(state.t)
      pick(state.t+(end-state.t)*.55)
      pick(end-0.5/project.fps)
    }
    for(const [a,b] of plan?.c??[]){
      pick((a+b)*.5)
      pick(a+.5/project.fps)
      pick(b-.5/project.fps)
    }
  }
  const nodes=withEffectImageProbe(sample,()=>inspectPaintNodes(()=>{
    for(const f of (card||page?[...frames].sort((a,b)=>a-b):frames)){
      const frame=f+(clip.element?clip.inFrame:0)
      const t=frame/project.fps,p=frame/total
      ctx.reset()
      wctx.reset()
      if(motion)drawMotionAsset(ctx,motion.id,p,w,h,undefined,
        page&&clip.paramTracks?applyParamTracks(values,clip.paramTracks,f) as MotionValues:values,1)
      else if(sticker)drawStickerAsset(ctx,sticker.id,p,w,h,values,1)
      else if(effect&&isSplitEffect(effect.id))paintSplitLayout(ctx,card?project.width:w,card?project.height:h,effect.id,values,splitSources(f),p,t,duration,1/project.fps)
      else if(effect)blitWithEffects(ctx,work,wctx,{x:0,y:0,w,h},1,[{id:effect.id,params:values,progress:p,time:t,
        duration,clipId:'inspect-'+clip.id,frameSec:1/project.fps}],paint)
    }
  },!!(card&&expand&&!expand.startsWith('card-'))))
  if(mv){
    // The textured plane is registered after drawing its decoration canvas.
    const rank=(key:string)=>key==='mv_base'?0:key.startsWith('mv-art-')?1:
      key.startsWith('mv-front-')?3:key.startsWith('mv-post-')?4:2
    nodes.sort((a,b)=>rank(a.key)-rank(b.key))
  }
  if(expand)return nodes.filter(n=>n.key.split('/')[0]===expand.split('/')[0])
  return batchPaintNodes(nodes)
}

export function batchPaintNodes(nodes:ObjectDescriptor[]){
  if(nodes.length<=64)return nodes
  const groups=new Map<string,ObjectDescriptor[]>()
  for(const node of nodes){
    const kind=node.key.split('/')[0]
    const list=groups.get(kind)??[]
    list.push(node)
    groups.set(kind,list)
  }
  const result:ObjectDescriptor[]=[]
  for(const [kind,list] of groups){
    if(list.length<=24)result.push(...list)
    else result.push({key:kind+'/*',kind:'batch',name:list[0].name+' 等 '+list.length+' 项',children:list.map(n=>n.key),
      startFrame:list.every(n=>n.startFrame===list[0].startFrame)?list[0].startFrame:undefined,
      endFrame:list.every(n=>n.endFrame===list[0].endFrame)?list[0].endFrame:undefined})
  }
  return result.length===1?nodes:result
}

export async function readNativeSpec(project:Project,asset:Asset){
  const ref=asset.mgScene
  if(!ref)return
  const result=await window.desktop.mgSceneRead(ref.id)
  if(!result.ok)throw Error(result.message)
  if(result.meta.version!==ref.version)throw Error('场景版本已变化，保留原片')
  const ids=result.meta.params.__assetIds as Record<string,string>|undefined
  const paramsOf=result.meta.params
  const family=['kinetic','memoir','reel'].find(key=>paramsOf[key]&&typeof paramsOf[key]==='object')
  const data=family?{family,kit:paramsOf[family],duration:result.meta.duration,media:Object.keys(ids??{}).map(key=>({key,from:0}))}
    :paramsOf.intro as {media?:{key:string;from?:number}[]}|undefined
  if(!data||!Array.isArray(data.media))return inspectMgObjects(asset)
  if(data.media.length>16)throw Error('场景超过 16 路输入，保留原片')
  const inputs=data.media.map(({key,from})=>({id:ids?.[key]??'',from:Math.max(0,Number(from)||0)}))
  if(family && inputs.some(input=>project.assets.find(a=>a.id===input.id)?.kind==='video'))return inspectMgObjects(asset)
  const pics=await Promise.all(inputs.map(async({id,from})=>{
    const src=project.assets.find(a=>a.id===id)
    if(!src||!['video','image'].includes(src.kind))throw Error('缺少场景源素材 '+id)
    if(family&&src.kind==='video')throw Error('图文场景素材状态已改变')
    const image=canvas(320,320*(src.height||9)/(src.width||16))
    const ctx=image.getContext('2d')!
    // Geometry around a cutout depends on its alpha contour, including a fully opaque plate.
    ctx.fillRect(0,0,image.width,image.height)
    if(family||(data as {family?:string}).family==='glass'){
      const url=window.desktop.toMediaUrl(src.path)
      if(src.kind==='image'){
        const img=new Image()
        img.src=url
        await img.decode()
        ctx.globalCompositeOperation='copy'
        ctx.drawImage(img,0,0,image.width,image.height)
      }else if(src.alpha){
        const video=document.createElement('video')
        video.muted=true
        try{
          await new Promise<void>((resolve,reject)=>{
            const timeout=setTimeout(()=>reject(Error('三维场景取景超时')),10000)
            video.onerror=()=>{clearTimeout(timeout);reject(Error('无法解码场景素材'))}
            video.onloadeddata=()=>{if(from>0)video.currentTime=from;else{clearTimeout(timeout);resolve()}}
            video.onseeked=()=>{clearTimeout(timeout);resolve()}
            video.src=url
          })
          ctx.clearRect(0,0,image.width,image.height)
          ctx.drawImage(video,0,0,image.width,image.height)
        }finally{video.removeAttribute('src');video.load()}
      }
    }
    return image
  }))
  const params=JSON.stringify(data)
  if(params.length>524288)throw Error('三维场景数据过大')
  const scale=320/Math.max(project.width,project.height)
  const rt=await openNativeScene(params,{width:Math.round(project.width*scale),height:Math.round(project.height*scale),fps:project.fps,inputs:pics})
  try{
    if(!rt.objects.length)throw Error('场景未能识别出可编辑对象')
    if(rt.objects.length>20000)throw Error('三维对象过多')
    return {params:rt.bands?JSON.stringify({...data,timelineBands:rt.bands}):params,inputs,nodes:rt.objects}
  }finally{rt.dispose()}
}
