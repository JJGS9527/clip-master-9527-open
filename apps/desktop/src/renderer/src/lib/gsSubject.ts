import { createId, gsSnapshot, type GsBindings, type Asset } from '@kb/project-schema'
import { applyMattingPreferPreset } from './presetMatte'
import { cvDetectFaces, cvTrack } from './cv/cvClient'
import type { planGs } from './gsPlan'

type Plan = Extract<ReturnType<typeof planGs>, {project:unknown}>
const unit = (v:number)=>Math.min(1,Math.max(0,v))
const round = (v:number)=>Math.round(v*10000)/10000

/** Work only on new assets, and publish all of them in one transaction after analysis. */
export async function resolveSubjects(plan:Plan, unchanged:()=>void) {
  const {project,stages,motionClips}=plan
  const result: {cue:number;face?:number;hand?:number;lost?:number;matte?:boolean}[]=[]
  // One crop per contiguous split sequence. A fixed window avoids a new pan at every sentence.
  if(plan.report.drawings&&(plan.report.program||project.width/project.height<.65)){
    const faceAt=(i:number)=>plan.report.program?stages[i]?.frameFace:{object:'speaker',height:2.95,center:.425}
    const windowOf=(i:number)=>stages[i]?.stage.objects.find(o=>o.id===faceAt(i)?.object)?.draw[0]
    for(let i=0;i<stages.length;){
      const speaker=windowOf(i)
      if(speaker?.op!=='media'){i++;continue}
      let end=i+1
      const frame=faceAt(i)!
      while(end<stages.length){
        const next=windowOf(end)
        if(next?.op!=='media'||next.w!==speaker.w||next.h!==speaker.h||JSON.stringify(faceAt(end))!==JSON.stringify(frame))break
        end++
      }
      const assetFor=(j:number)=>project.assets.find(a=>a.id===motionClips[j].assetId)!
      const first=gsSnapshot.parse(JSON.parse(assetFor(i).gsDesign!))
      const id=first.bindings!.slots.find(s=>s.slot===speaker.slot)?.asset
      const source=project.assets.find(a=>a.id===id)!
      const clip=motionClips[end-1]
      const duration=(clip.startFrame+clip.outFrame-motionClips[i].startFrame)/project.fps
      const faces:{x:number;y:number;w:number;h:number}[]=[]
      for(const p of [.12,.5,.88]){
        const list=await cvDetectFaces(window.desktop.toMediaUrl(source.path),(speaker.start??0)+duration*p).catch(()=>[])
        const f=list.filter(f=>f.score>=.55).sort((a,b)=>b.w*b.h-a.w*a.h)[0]
        if(f)faces.push(f)
        unchanged()
      }
      const mean=(key:keyof typeof faces[number])=>faces.reduce((v,f)=>v+f[key],0)/faces.length
      const ratio=speaker.w/speaker.h*(source.height||project.height)/(source.width||project.width)
      const h=Math.min(1,1/ratio,faces.length?Math.max(.48,mean('h')*frame.height,mean('w')*1.65/ratio):1)
      const w=h*ratio
      const x=faces.length?mean('x')+mean('w')*.5:.5
      const y=faces.length?mean('y')+mean('h')*.5:.4
      const crop:[number,number,number,number]=[unit(Math.min(1-w,x-w*.5)),unit(Math.min(1-h,y-h*frame.center)),w,h]
      for(let j=i;j<end;j++){
        const asset=assetFor(j),shot=gsSnapshot.parse(JSON.parse(asset.gsDesign!))
        const a=shot.stage!.objects.find(o=>o.id===frame.object)!.draw[0]
        if(a.op==='media')a.crop=crop
        asset.gsDesign=JSON.stringify(gsSnapshot.parse(shot))
        result.push({cue:plan.report.shots[j].cue,face:faces.length})
      }
      i=end
    }
  }
  for(const [i,spec] of stages.entries()){
    if(!spec||spec.stage.subject==='none')continue
    const asset=project.assets.find(a=>a.id===motionClips[i].assetId)!
    const shot=gsSnapshot.parse(JSON.parse(asset.gsDesign!))
    const b=shot.bindings!
    const host=project.assets.find(a=>a.id===b.source)!
    const row:typeof result[number]={cue:plan.report.shots[i].cue}
    const url=window.desktop.toMediaUrl(host.path)
    if(spec.stage.objects.some(g=>g.anchor==='face')){
      const points:GsBindings['face']=[]
      for(const t of [.02,.25,.5,.75,.98]){
        const list=await cvDetectFaces(url,b.inSec+t*b.duration)
        const f=list.filter(f=>f.score>=.6).sort((a,b)=>b.w*b.h-a.w*a.h)[0]
        if(f)points.push([t,round(f.x+f.w/2),round(f.y+f.h/2)])
        unchanged()
      }
      if(!points.length)throw Error('没有找到人脸，请改选面部清晰的镜头')
      b.face=points
      row.face=points.length
    }
    if(spec.hand){
      const {at,x,y,w,h}=spec.hand
      if(x+w>1||y+h>1)throw Error('手部跟踪框超出原画')
      const end=b.inSec+Math.max(0,b.duration-1/project.fps)
      const r=await cvTrack(url,{kind:'plane',model:'translation',startTime:b.inSec,endTime:end,
        refTime:Math.min(end,b.inSec+at*b.duration),region:[x,y,x+w,y,x+w,y+h,x,y+h]}).promise
      const points:GsBindings['hand']=[]
      for(let j=0;j<r.count;j+=Math.ceil(r.count/360)){
        if(r.lost[j])continue
        const t=round(unit(((r.first+j)/r.fps-b.inSec)/b.duration))
        if(points.length&&points.at(-1)![0]>=t)continue
        const mid=(k:number)=>round(unit((r.quads[j*8+k]+r.quads[j*8+4+k])/2))
        points.push([t,mid(0),mid(1)])
      }
      row.lost=r.lost.reduce((sum,v)=>sum+Number(!!v),0)
      if(points.length<2||row.lost>r.count*.25)throw Error('手部跟踪丢失过多，请缩短镜头或重选参考区域')
      row.hand=points.length
      b.hand=points
      unchanged()
    }
    if(spec.stage.subject==='cutout'){
      const alphaPlate=plan.report.mode==='auto'&&!host.matte
      const cut=await applyMattingPreferPreset({sourcePath:host.path,sourceName:host.name,startSec:b.inSec,alphaPlate,
        durationSec:b.duration,fps:alphaPlate?Math.min(project.fps,12):project.fps,hasAudio:false,effectId:'fx-auto-matte',refine:{feather:1}})
      unchanged()
      if(!cut.ok||!cut.asset?.alpha)throw Error('空间镜头需要透明人物。'+cut.message)
      let matte=project.assets.find(a=>a.path===cut.asset!.path&&a.alpha)
      if(!matte){
        const fresh:Asset={...cut.asset,kind:'video',id:createId('asset'),alpha:true}
        project.assets.push(fresh)
        matte=fresh
      }
      b.matte=matte.id
      row.matte=true
    }
    asset.gsDesign=JSON.stringify(gsSnapshot.parse(shot))
    if(asset.gsDesign.length>131072)throw Error('空间镜头快照过大，请减少路径或跟踪点')
    result.push(row)
  }
  return result
}
