import {gsStage,gsProgramFrame as frame,checkGsCamera,type GsLoaded} from '@kb/project-schema'
import {z} from 'zod/v4'
import {askDirector,type Direction} from './gsDirector'
import {illustrate} from './gsPrint'
import {cleanGsText} from './gsDecoration'
import type {gsInput} from './gsPlan'
import {openGsProgram} from './gsSandbox'

const text=z.string().trim().min(1).max(48).regex(/^[^{}<>|\u0000-\u001f]+$/)
const request=z.strictObject({name:text,description:z.string().trim().max(260)})
type Cut={start:number;end:number;cue:number;text:string}
export type ProgramFrame={
  shot:Cut&{rule:string;scene:string;focus:string;label:string;action:string;art:string;secondary:string}
  stage:z.infer<typeof gsStage>
  caption:z.infer<typeof frame>['caption']
  frameFace?:z.infer<typeof frame>['frameFace']
}
let last:{key:string;value:Direction}|undefined

/** Only expose caption text, timing, aspect, use mode and the package's own data.
 * No local paths, private model settings, asset handles or full project. */
export async function programDirection(loaded:GsLoaded,input:ReturnType<typeof gsInput>,progress?:(s:string)=>void):Promise<Direction>{
  const {cues,end,fps,ratio,o,host,movie}=input
  const {rules,scenes}=loaded.data
  const d=rules.director!
  const start=host?.startFrame??cues[0].start
  const mode=movie?o.mode:'animation'
  const common={start,end,ratio,fps,mode,hostRatio:movie?(movie.width&&movie.height?movie.width/movie.height:ratio):0,progress:o.includeProgress}
  const key=JSON.stringify([loaded.digest,common,cues])
  if(last?.key===key)return structuredClone(last.value)
  const guest=await openGsProgram(loaded.program!,loaded.data)
  try{
    const edges=z.array(z.number().int()).min(2).max(rules.maxShots+1).parse(guest.call('divide',{...common,cues}))
    if(edges[0]!==start||edges.at(-1)!==end)throw Error('分镜须完整覆盖片段')
    const cuts=edges.slice(1).map((b,i)=>{
      const a=edges[i]
      if(b<=a||b-a>fps*12)throw Error('分镜时长须为正且不超过 12 秒')
      const rows=cues.filter(c=>c.start>=a&&c.start<b)
      const first=rows[0]??cues.filter(c=>c.start<=a).at(-1)??cues[0]
      return {start:a,end:b,cue:cues.indexOf(first)+1,text:rows.map(c=>c.text).join(' ')||first.text}
    })
    const {model,decisions}=await askDirector(cuts.map(s=>s.text),d,loaded.digest,progress,true)
    if(decisions.length!==cuts.length)throw Error('编导镜头数量异常')
    guest.feed('cuts',cuts)
    guest.feed('decisions',d.analysis?decisions.map(d=>d.record):decisions)
    const requests=z.array(request).max(512).parse(guest.call('prepare',common))
    const {art,warning}=await illustrate([],d,progress,requests)
    guest.feed('art',Object.fromEntries(art))
    const sequence=cuts.map((cut,index):ProgramFrame=>{
      const parse=frame.safeParse(guest.call('compose',{...common,index}))
      if(!parse.success)throw Error('包内第 '+(index+1)+' 镜 '+parse.error.issues.slice(0,3).map(e=>e.path.join('.')+' '+e.message).join(' / ').slice(0,420))
      const {scene,focus,label,action,stage,caption,frameFace}=parse.data
      const rule=rules.rules.find(r=>r.scene===scene)
      if(!rule||!scenes.some(s=>s.id===scene))throw Error('程序引用了未知场景 '+scene)
      const media=stage.objects.flatMap(g=>g.draw.filter(a=>a.op==='media'))
      if(media.some(a=>a.slot!=='presenter'))throw Error('自动编排不能依赖外部素材槽')
      if(mode==='animation'&&(stage.subject!=='none'||media.length))throw Error('全演示不能引用人物素材')
      if(frameFace){
        const op=stage.objects.find(g=>g.id===frameFace.object)?.draw[0]
        if(op?.op!=='media'||op.slot!=='presenter')throw Error('人脸取景需要人物窗')
      }
      checkGsCamera(stage,(cut.end-cut.start)/fps)
      const subject=decisions[index].concept
      return {stage,caption,frameFace,shot:{...cut,rule:rule.id,scene,focus:cleanGsText(focus),label:cleanGsText(label),action,
        art:parse.data.art??subject?.subject??'',secondary:parse.data.secondary??subject?.prop??''}}
    })
    const value={sequence,model,decisions,art,warning}
    last={key,value}
    return structuredClone(value)
  }finally{guest.dispose()}
}