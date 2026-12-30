import { app, shell } from 'electron'
import { execFile, spawn } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, readdirSync } from 'node:fs'
import { join, extname, isAbsolute } from 'node:path'
import { promisify } from 'node:util'
import { ballStyles, type BallRequest, type BallAction, type BallRecipe, type BallResult } from '../shared/ballShorts'
import { runFfmpeg, ffmpegEncoderList, runFfprobeJson } from './ffmpeg'
import { generatedDir } from './paths'
import { rememberBallSource } from './ballSources'
import { findBlender } from './blenderService'
import { ballCuePlan } from '../shared/ballCuePlan'
import { prepareBallAudio } from './ballCueFiles'

function bundle():string {
  const p=app.isPackaged?join(process.resourcesPath,'podcast-balls'):join(app.getAppPath(),'out','podcast-balls')
  if(!existsSync(join(p,'bundle.json')))throw Error('本版缺少播客球资源。开发版请运行 node packaging/stage-podcast-balls.mjs，再打开实验功能。')
  return p
}
function folder():string {
  const base=join(generatedDir(),'黑框眼镜球')
  mkdirSync(base,{recursive:true})
  return mkdtempSync(join(base,'表演-'))
}
const stems=['小讲师-底鼓','小黄-踩镲','小紫-军鼓','小绿-人声贝斯','小蓝-弹舌旋律']
const tracks=['配音','拟音','配乐','提示']
const projects={cast:'podcast_balls/cast.blend',stage:'stage/五球Beatbox-动画.blend',glasses:'glasses.blend',performance:'performance.blend'}
function copyProject(p:string,dir:string,key:keyof typeof projects):string {
  const src=projects[key]
  if(key==='stage'){
    mkdirSync(join(dir,'分轨'),{recursive:true})
    for (const stem of stems) copyFileSync(join(p,'分轨',stem+'.wav'),join(dir,'分轨',stem+'.wav'))
    mkdirSync(join(dir,'stage'),{recursive:true})
    for(const name of ['口技采样来源.txt','声部拍点.json'])copyFileSync(join(p,name),join(dir,name))
  }
  const dest=join(dir,key==='stage'?src:src.split('/').pop()!)
  copyFileSync(join(p,src),dest)
  return dest
}
export async function openPodcastBalls(action:BallAction):Promise<string>{
  const p=bundle()
  if(action==='addon'){
    shell.showItemInFolder(join(p,'podcast_balls.zip'))
    return '已定位扩展包。在 Blender 偏好设置 → 插件 → 从磁盘安装中选择这个 ZIP，启用后按 N 打开「播客球」。'
  }
  if(action==='samples'){
    const dest=folder()
    mkdirSync(join(dest,'口技采样'))
    for (const f of readdirSync(join(p,'samples'),{withFileTypes:true})) {
      if (f.isFile()) copyFileSync(join(p,'samples',f.name),join(dest,'口技采样',f.name))
    }
    copyFileSync(join(p,'口技采样来源.txt'),join(dest,'口技采样来源.txt'))
    const reason=await shell.openPath(dest)
    return reason||'已复制 23 个口技采样和来源记录到 '+dest
  }
  if(!Object.hasOwn(projects,action))throw Error('未知播客球操作')
  const exe=await findBlender()
  if(!exe)throw Error('未找到 Blender 5.3+，请先在设置里指定 Blender 程序。')
  const file=copyProject(p,folder(),action)
  await new Promise<void>((resolve,reject)=>{
    const proc=spawn(exe,[file],{detached:true,stdio:'ignore'})
    proc.once('error',reject);proc.once('spawn',()=>{proc.unref();resolve()})
  })
  return '已在 Blender 打开独立副本，保存在 '+file
}
function number(v:unknown,def:number,lo:number,hi:number):number{
  if(v===undefined)return def
  if(typeof v!=='number'||!Number.isFinite(v)||v<lo||v>hi)throw Error('参数必须在 '+lo+' 至 '+hi+' 之间')
  return v
}
async function encode(input:string[],filter:string[],file:string){
  const enc=await ffmpegEncoderList()
  const codec=enc.includes('libx264')?['-c:v','libx264','-crf','16','-preset','veryfast']:['-c:v','libopenh264','-b:v','12M']
  await runFfmpeg(['-y','-filter_threads','3','-filter_complex_threads','3',...input,...filter,'-an',...codec,'-threads','4','-pix_fmt','yuv420p','-movflags','+faststart',file])
}
async function speech(p:string,dir:string,r:BallRequest,plan:BallResult):Promise<BallResult>{
  const role=r.role||'red',emotion=r.emotion||'smug'
  if(!['red','yellow','purple','green','blue'].includes(role)||!['smug','smile','happy','surprised','angry','laugh','neutral','wink','thinking'].includes(emotion)) throw Error('不支持的角色或表情')
  const exe=await findBlender()
  if(!exe)throw Error('生成新口播需要本机安装 Blender 5.3 或更高版本。')
  if(!r.audioPath||!isAbsolute(r.audioPath)||!existsSync(r.audioPath)||!extname(r.audioPath))throw Error('找不到口播录音')
  const src=await runFfprobeJson(r.audioPath) as {format?:{duration?:string}}
  const seconds=Number(src.format?.duration)
  if(!(seconds>=.1&&seconds<=60.05))throw Error('请使用 0.1 到 60 秒的口播，长稿可分段制作。')
  const wav=join(dir,'口播.wav'), file=join(dir,'表情球口播.mp4'), spec=join(dir,'表演.json')
  await runFfmpeg(['-y','-i',r.audioPath,'-vn','-ac','1','-ar','48000','-c:a','pcm_s16le',wav])
  writeFileSync(spec,JSON.stringify({role,emotion,wide:!!r.wide}))
  const frames=join(dir,'frames')
  mkdirSync(frames)
  try{
    const env={...process.env,TEMP:dir,TMP:dir,TMPDIR:dir,PYTHONDONTWRITEBYTECODE:'1'}
    const render=()=>promisify(execFile)(exe,['-b','--factory-startup','--disable-autoexec','-t','6','--python-exit-code','4','-P',join(p,'perform.py'),'--',spec],{windowsHide:true,cwd:dir,timeout:10800000,maxBuffer:12*1024*1024,env})
    try { await render() } catch(error) {
      if (!existsSync(join(dir,'表情球口播.blend')) || !readdirSync(frames).length) throw error
      // A display driver reset can interrupt EEVEE. Resume from the previous complete frame once.
      await render()
    }
    if (readdirSync(frames).length < Math.floor(seconds*30)) throw Error('Blender 帧数不足，请检查后台渲染日志。')
    await encode(['-framerate','30','-start_number','1','-i',join(frames,'host_%04d.jpg')],[],file)
  }finally{rmSync(frames,{force:true,recursive:true})}
  const project=join(dir,'表情球口播.blend')
  return {...plan,frames:Math.round(seconds*30),project,rigRef:await rememberBallSource(project),paths:[file,wav]}
}
export async function makePodcastBalls(r:BallRequest):Promise<BallResult>{
  const p=bundle()
  const style=ballStyles.find(a=>a.id===r.style)
  if(!style)throw Error('未知风格')
  const catalog=JSON.parse(readFileSync(join(p,'catalog.json'),'utf8')) as BallRecipe[]
  const choices=catalog.filter(a=>a.style===r.style)
  const name=r.variant||style.example
  const clip=choices.find(a=>a.title===name)
  if(!clip&&r.style<7)throw Error('可选题目为 '+choices.map(a=>a.title).join('、'))
  const rate=number(r.rate,1,.8,1.25)
  const bar=number(r.startBar,1,1,16)
  const bars=number(r.bars,17-bar,1,17-bar)
  if(!Number.isInteger(bar)||!Number.isInteger(bars))throw Error('按整数小节切分')
  const first=clip?0:(bar-1)*64
  const duration=clip?clip.frames:bars*64
  const length=Math.round(duration/rate)
  const sourceCuts=clip?.cuts??[0,28,58,92,128,160,188,228,253,290,317,379,412,443,485,507,537,557,575,634,668,700,732,765,793,827,864,896,960,984,1003]
  const result:BallResult={style:r.style,title:name,fps:30,frames:r.style===8?0:length,
    cuts:r.style===8?[0]:[0,...sourceCuts.filter(t=>t>first&&t<first+duration).map(t=>Math.round((t-first)/rate))],
    lines:(clip?.lines||[]).map(([a,b,s])=>[Math.round(a/rate),Math.round(b/rate),s]),
    variants:choices.map(a=>a.title),tracks:r.style===8?['口播']:clip?tracks:stems}
  if (clip && r.autoAudio!==false) result.cuePlan=ballCuePlan(name,duration,r.listeningFrames)
  if(r.dryRun)return result
  const dir=folder()
  if(r.style===8)return speech(p,dir,r,result)
  const base=clip?join(p,'shorts',clip.title):join(p,'stage')
  const picture=join(dir,name+'.mp4')
  const begin=String(first/30), end=String(length/30)
  const timing='setpts=(PTS-STARTPTS)/'+rate+',fps=30,tpad=stop_mode=clone:stop_duration=0.12,trim=end_frame='+length
  const input=['-ss',begin,'-t',String(duration/30),'-i',join(base,clip?'动画.mp4':'画面.mp4')]
  if(r.wide){
    // Left is a simultaneous detail shot. Keep the full quiz and every answer visible on the right.
    const graph='[0:v]'+timing+',split=2[a][b];[a]scale=404:720,setsar=1[story];'+
      '[b]crop=1080:750:0:585,scale=876:608,setsar=1,pad=876:720:0:112:0x101a2b[detail];'+
      '[detail][1:v]overlay=0:0:eof_action=repeat[panel];[panel][story]hstack=inputs=2:shortest=1[out]'
    await encode([...input,'-i',join(base,'标题.png')],['-filter_complex',graph,'-map','[out]','-frames:v',String(length)],picture)
  }else await encode(input,['-vf',timing],picture)
  result.paths=[picture]
  for(const stem of result.tracks){
    const audio=clip?join(base,stem+'.flac'):join(p,'分轨',stem+'.wav')
    const wav=join(dir,stem+'.wav')
    const tempo=rate===1?'':'atempo='+rate+','
    await runFfmpeg(['-y','-ss',begin,'-t',String(duration/30),'-i',audio,'-af',tempo+'apad,atrim=end_sample='+(length*1600),'-ar','48000','-c:a','pcm_s24le','-t',end,wav])
    result.paths.push(wav)
  }
  if(clip){
    if (result.cuePlan) {
      result.cueReport=await prepareBallAudio(dir,result.paths.slice(1),result.cuePlan,length,rate,r,runFfmpeg)
    }
    result.sources=join(dir,'来源.json')
    copyFileSync(join(base,'来源.json'),result.sources)
  }else{
    result.project=copyProject(p,dir,'stage')
    result.rigRef='stage'
    result.sources=join(dir,'口技采样来源.txt')
  }
  writeFileSync(join(dir,'剪辑表.json'),JSON.stringify({...result,paths:undefined,project:undefined,sources:undefined,rate,first},null,2))
  return result
}
