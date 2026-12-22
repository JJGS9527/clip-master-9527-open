import { buildClassroom, classScores, classTitles } from './ballClassScene'
import { useEditor } from '../store'
import { useSettings } from '../store/settingsStore'
import { commitGraph, createEmptyScene3d, openScene3dForClip, setScene3dLength, showEditPage } from './scene3dActions'
import { completeAssets } from './completeAsset'
import { isExperimentalOn, experimentalOffMessage } from './experimental'
import { isPreEditSwapping } from './preEdit/preEditFlag'
import type { AgentToolResult } from './agentTools'

const json=(o:unknown):AgentToolResult=>({content:JSON.stringify(o)})
export async function runClassTool(args:Record<string,unknown>):Promise<AgentToolResult>{
  try{
    if(!['ren','addition'].includes(String(args.lesson)))throw Error('选择 addition 或 ren')
    const lesson=args.lesson==='ren'?'r':'a'
    const st=useEditor.getState
    const {fps,width,height}=st().project
    const title=String(args.title||'小球课堂 · '+classTitles[lesson])
    const names=['小讲师','小黄','小蓝','课堂拟音','木琴配乐']
    const score=classScores[lesson]
    const gains=Array.isArray(args.gains)?args.gains.map(Number):[]
    if(gains.length>5||gains.some(n=>!Number.isFinite(n)||n<0||n>2))throw Error('五轨音量分别为 0 到 2')
    const plan={ok:true,风格:'小球课堂',title,音轨:names,秒:score.frames/30,对白:score.lines.map(l=>({角色:names[l.id],台词:l.text,起:l.a/30,止:l.b/30}))}
    if(args.dryRun===true)return json(plan)
    if(!isExperimentalOn('scene3d')){
      if(args.enable3d!==true)throw Error(experimentalOffMessage('scene3d'))
      useSettings.getState().setExperimental('scene3d',true)
    }
    const scene=await buildClassroom(lesson,{fps,width,height},args.subtitles!==false)
    const paths=await window.desktop.prepareClassAudio(lesson)
    const raw=await window.desktop.importMediaPaths(paths,fps)
    const list=await completeAssets(raw.assets,fps)
    const assets=paths.map(p=>list.find(a=>a.path.replaceAll('\\','/')===p.replaceAll('\\','/')))
    if(assets.some(a=>!a))throw Error('课堂分轨导入失败 '+raw.errors.join('，'))
    if(width!==st().project.width||height!==st().project.height||fps!==st().project.fps)throw Error('请在调整画幅后重试')
    st().addAssets(list)
    const tl=st().createTimeline(title)
    const focus=async()=>{
      st().setActiveTimeline(tl.id)
      if(!isPreEditSwapping()){
        try{const {revealTimeline}=await import('../layout/flexLayout');revealTimeline({id:tl.id,name:tl.name})}catch{ /* no layout in tests */ }
      }
    }
    await focus()
    const made=createEmptyScene3d(0)
    if(!made.ok||!made.timelineId||!made.clipId)throw Error(made.message||'未创建 3D 合成')
    setScene3dLength(made.timelineId,scene.frames)
    commitGraph(made.timelineId,scene.graph,'小球课堂 · 老师和学生')
    showEditPage()
    await focus()
    assets.forEach((a,i)=>{
      const track=st().addTrack('audio',tl.id,i<3?'voice':i===3?'sfx':'music')
      st().addAssetToTrack(a!.id,track,0,tl.id,{durationFrames:scene.frames})
      const c=st().project.timelines.find(x=>x.id===tl.id)?.clips.find(x=>x.trackId===track)
      if(!c)throw Error('未放入'+names[i])
      st().setClipVolume(c.id,gains[i]??1,tl.id)
    })
    const opened=args.open===false?undefined:openScene3dForClip(made.clipId)
    return json({...plan,timelineId:tl.id,sceneId:made.timelineId,clipId:made.clipId,已打开:opened?.ok??false,
      节点:scene.graph.nodes.length,镜头数:scene.shots,老师:scene.teacher,粉笔手:scene.right,整体:scene.parent,黑板:scene.board,
      抓帧:lesson==='a'?[1,2.5,12.5,13.9,16.6,21.7,25.8]:[1,4,7.4,12,16.2,19,25.1,26.7]})
  }catch(e){return json({ok:false,message:e instanceof Error?e.message:String(e)})}
}
