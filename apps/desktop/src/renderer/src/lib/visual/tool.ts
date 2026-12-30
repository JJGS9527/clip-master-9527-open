import { COMPATIBLE, type VisualInput } from '../../../../shared/visualScene'
import {toolEditor as useEditor} from '../../store'
import {type Raw,fail,json,str} from '../windowBeatKit'
import {parse} from '../editContext'
import type {AgentToolResult} from '../agentTools'
import {createScene,renderScene} from './scene'

export async function visualTool(args:Raw,run:(name:string,body:string)=>Promise<AgentToolResult>):Promise<AgentToolResult>{
 try{
  if(args.mode==='catalog'){
   const native=await window.desktop.visualDraw({action:'probe',job:'visual'})
   return json({ok:true,visualEdit:false,类型:COMPATIBLE,本地运行库:native.engines,WebGPU接口:!!navigator.gpu,
     用法:'根据原文语义选图。图表需填 labels 和 values，流程需 labels，通用几何填 items，Rive 需本地 .riv。preview 按 frame 预览，render 绘制并导入，place 为 true 时按 startSec 落轨。items 可加 begin / end 区间和 path 平移路径。strict 为 true 时禁止替代。',
     示例:[{model:'waves',engine:'manim',title:'波峰与波谷',count:2},{engine:'d3',values:[2,8],labels:['甲','乙']},{engine:'svg',items:[{type:'disc',points:[[.15,.5]],to:[[.85,.5]],size:.09}]}]})
  }
  if(args.mode && args.mode!=='preview'&&args.mode!=='render')return fail('绘图模式无效')
  const project=useEditor.getState().project
  const input:VisualInput={width:project.width,height:project.height,fps:project.fps,...args as VisualInput}
  if(args.mode==='preview'){
   const scene=await createScene(input)
   try{
    const {s}=scene,canvas=document.createElement('canvas')
    canvas.width=s.width;canvas.height=s.height
    const ctx=canvas.getContext('2d',{willReadFrequently:true})!
    const f=typeof args.frame==='number'?Math.floor(args.frame):Math.floor(s.frames/2)
    await scene.paint(ctx,f)
    const uri=canvas.toDataURL('image/png')
    return {...json({ok:true,visualEdit:false,frame:f,actual:scene.engine,model:s.model,notes:scene.notes}),images:[{mime:'image/png',data:uri.slice(uri.indexOf(',')+1)}]}
   }finally{scene.dispose()}
  }
  const job=await renderScene(input)
  if(project.activeTimelineId!==useEditor.getState().project.activeTimelineId)return fail('时间线已切换，绘图结果已保留，未导入',job)
  const imp=parse(await run('import_media',JSON.stringify({paths:[job.path]})))
  const assetId=str((imp.素材 as Raw[])?.[0]?.assetId)
  if(!assetId)return fail('生成成功，导入失败 '+str(imp.message),job)
  if(args.place===true){
   const result=parse(await run('place_asset',JSON.stringify({assetId,mode:'at',startSec:args.startSec??0})))
   if(!result.ok)return fail('已导入，落轨失败 '+str(result.message),{assetId,...job})
   return json({ok:true,...job,assetId,落轨:result})
  }
  return json({ok:true,visualEdit:false,...job,assetId})
 }catch(e){return fail('绘图失败 '+(e instanceof Error?e.message:String(e)))}
}
