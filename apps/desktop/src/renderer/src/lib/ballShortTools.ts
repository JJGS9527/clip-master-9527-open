import { ballStyles, type BallRequest, type BallStyle } from '../../../shared/ballShorts'
import type { AgentToolResult } from './agentTools'
import { completeAssets } from './completeAsset'
import { useEditor } from '../store'
import { experimentalOffMessage, isExperimentalOn } from './experimental'
import { isPreEditSwapping } from './preEdit/preEditFlag'

const str = (a:unknown) => typeof a==='string'?a.trim():''
const num = (a:unknown) => a==null?undefined:Number(a)
const json = (a:unknown):AgentToolResult => ({content:JSON.stringify(a)})
export async function runBallShort(style:BallStyle, args:Record<string,unknown>, run:(name:string,value:string)=>Promise<AgentToolResult>):Promise<AgentToolResult>{
  try{
    if(style>=7&&!isExperimentalOn('podcastBalls'))throw Error(experimentalOffMessage('podcastBalls'))
    const st=useEditor.getState
    const {fps,width,height}=st().project
    const meta=ballStyles.find(x=>x.id===style)!
    const req:BallRequest={style,wide:width>height,variant:style<7?str(args.variant):undefined,
      role:str(args.role),emotion:str(args.emotion),rate:num(args.rate),bars:num(args.bars),startBar:num(args.startBar)}
    const gains=Array.isArray(args.gains)?args.gains.map(Number):[]
    if(args.listeningFrames!==undefined && (!Array.isArray(args.listeningFrames)||style>=7||args.autoAudio===false))
      throw Error('听辨帧号只适用于开启声音检查的风格 3 至 6')
    if(style<7)Object.assign(req,{gains,autoAudio:args.autoAudio!==false,listeningFrames:args.listeningFrames,muteVoice:args.muteVoice===true})
    const plan=await window.desktop.podcastBallsMake({...req,dryRun:true})
    if(gains.length>plan.tracks.length||gains.some(v=>!Number.isFinite(v)||v<0||v>2))throw Error('音量按分轨顺序填写，每项 0 到 2')
    const lines=Array.isArray(args.lines)?args.lines.map(str):undefined
    if(lines&&(!plan.lines.length||lines.length!==plan.lines.length))throw Error('需要 '+plan.lines.length+' 句。传 dryRun:true 查看每句时间。')
    if(lines&&lines.some(x=>/[\n\r\[\]]/.test(x)))throw Error('台词每项只能写一句，时间由工具安排。')
    if(style===7&&(lines||args.voice||args.audioAssetId||args.text))throw Error('五球口技按声部编排。新口播请用风格 8。')
    if(style<7&&str(args.text))throw Error('旧动画改配音请传 lines，先用 dryRun 查看原句。')
    if(args.audioAssetId&&(lines||args.text||args.voice)||args.muteVoice&&(lines||args.voice||args.audioAssetId))throw Error('请只选一种配音来源。')
    const script=plan.lines.map(([a,b,s],i)=>'['+(a/1000).toFixed(3)+'-'+(b/1000).toFixed(3)+'] '+(lines?.[i]??s)).join('\n')
    if(args.dryRun===true)return json({ok:true,...plan,风格:meta.name,画幅:req.wide?'横屏':'竖屏',台词:script,说明:meta.recipe,音轨:plan.tracks})
    let voiceId=str(args.audioAssetId)
    if(!voiceId&&(style===8||lines||args.voice)){
      const text=style===8?str(args.text):script
      if(style===8&&!text)throw Error('需要 text 或 audioAssetId')
      if(lines&&!lines.some(Boolean))throw Error('全部静音请用 muteVoice:true')
      const vo=JSON.parse((await run('generate_voiceover',JSON.stringify({
        text,timed:style!==8,align:false,subtitles:false,voice:str(args.voice)||undefined
      }))).content)
      voiceId=str(vo.assetId)
      if(vo.ok===false||!voiceId)throw Error('配音失败，'+(vo.message||'没有音频素材'))
    }
    const voice=st().project.assets.find(a=>a.id===voiceId)
    if(voiceId&&(!voice||voice.kind!=='audio'))throw Error('请指定素材库中的音频文件。')
    if(voice&&style<7&&voice.durationFrames>Math.ceil(fps*plan.frames/30)+1)throw Error('新录音长于动画，请按 dryRun 的时间窗配音。')
    const result=await window.desktop.podcastBallsMake({...req,audioPath:style!==7?voice?.path:undefined})
    const paths=result.paths
    if(!paths)throw Error('没有生成轨道媒体。')
    const replace=style<7&&(!!voice||args.muteVoice===true)
    const media=paths.filter((_,i)=>i!==1||!replace)
    const raw=await window.desktop.importMediaPaths(media,fps)
    const assets=await completeAssets(raw.assets,fps)
    const norm=(v:string)=>v.replaceAll('\\','/').toLowerCase()
    const resolved=paths.map((path,k)=>k===1&&replace?voice:assets.find(a=>norm(a.path)===norm(path)))
    if(resolved.some((a,i)=>!a&&!(i===1&&replace&&!voice)))throw Error('素材导入失败 '+raw.errors.join('，'))
    if(width!==st().project.width||height!==st().project.height||fps!==st().project.fps)throw Error('画幅或帧率已变化，请重新执行。')
    if(style<7)resolved[0]!.ballTemplate={title:result.title,rate:req.rate??1,wide:!!req.wide}
    if(result.rigRef)resolved[0]!.ballRig={ref:result.rigRef,rate:req.rate??1,wide:!!req.wide,first:style===7?((req.startBar??1)-1)*64:0}
    st().addAssets(assets)
    const tl=st().createTimeline(str(args.title)||result.title)
    const video=tl.tracks.find(t=>t.kind==='video')?.id||st().addTrack('video',tl.id)
    const length=Math.max(1,Math.round(result.frames*fps/30))
    const cuts=[...new Set(result.cuts.map(f=>Math.round(f*fps/30)).filter(f=>f<length))].sort((a,b)=>a-b)
    for(let i=0;i<cuts.length;i++){
      const start=cuts[i]!
      st().addAssetToTrack(resolved[0]!.id,video,start,tl.id,{inFrame:start,durationFrames:(cuts[i+1]??length)-start})
    }
    for(let i=1;i<resolved.length;i++){
      const a=resolved[i]
      if(!a)continue
      const role=style===7?'music':i===1?'voice':i===3?'music':'sfx'
      const track=st().addTrack('audio',tl.id,role)
      st().addAssetToTrack(a.id,track,0,tl.id,{durationFrames:length})
      const c=st().project.timelines.find(t=>t.id===tl.id)?.clips.find(x=>x.trackId===track)
      if(!c)throw Error('没有放上 '+result.tracks[i-1])
      st().setClipVolume(c.id,gains[i-1]??1,tl.id)
    }
    if(!isPreEditSwapping()){
      try{const {revealTimeline}=await import('../layout/flexLayout');revealTimeline({id:tl.id,name:tl.name})}catch{ /* headless */ }
    }
    const warnings=result.cueReport?.warnings??[]
    st().setStatus('黑框眼镜球 · '+meta.name+' 已生成'+(warnings.length?'，需复听：'+warnings[0]:''))
    return json({ok:true,timelineId:tl.id,风格:meta.name,题目:result.title,镜头数:cuts.length,
      秒:length/fps,音轨:result.tracks.filter((_,i)=>resolved[i+1]),配音素材:voiceId||undefined,Blender原工程:result.project,
      采样记录:result.sources,听辨计划:result.cuePlan,声音检查:result.cueReport,抓帧:[.12,.49,.86].map(r=>Math.floor(length*r)/fps)})
  }catch(e){return json({ok:false,message:e instanceof Error?e.message:String(e)})}
}
