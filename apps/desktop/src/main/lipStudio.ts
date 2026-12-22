import {prepareTraining,trainingEnvironment,trainingArgs} from './lipSync/trainingEnvironment'
import {lipResources,sizeOf,sourceKey} from './lipSync/lipResources'
import {app,dialog} from 'electron'
import {randomUUID} from 'node:crypto'
import {spawn,type ChildProcess} from 'node:child_process'
import {existsSync,statSync} from 'node:fs'
import {mkdir,readFile,readdir,rename,rm,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {faceMeshModelPath} from './faceMeshService'
import {resolveBinaries} from './ffmpeg'
import {resolveLibRoot} from './localRuntime'
import {builtinSpeakers,peopleRoot,personDir,checksum,readActor,profileFile} from './lipSync/speakerWeights'
import type {SpeakerInfo,StudioRequest,StudioResult} from '../shared/speakerStudio'

let status:Omit<StudioResult,'models'>={busy:false,progress:0,message:''}
let active:ChildProcess|undefined
let cancelled=false
let setup:AbortController|undefined
export function cancelLipTraining():void {
  if(!status.busy)return
  cancelled=true
  setup?.abort()
  active?.kill()
}

async function profiles(lib:string,source?:string){
  const match=sourceKey(source)
  const models:SpeakerInfo[]=[]
  const root=peopleRoot(lib)
  const local=existsSync(root)?await readdir(root):[]
  for(const id of new Set([...builtinSpeakers.keys(),...local])){
    if(!/^[a-f0-9]{32}$/.test(id))continue
    const builtin=builtinSpeakers.get(id)
    const folder=personDir(lib,id)
    try{
      const {name,trained,seconds,visualOnly,surfaceModel,hd,sequence,parts,referenceHash,referenceModelHash,sourceKeys,version,id:key}=JSON.parse(await readFile(join(folder,'profile.json'),'utf8'))
      const bytes=['speaker.kbactor','oral-unet.onnx','lower-rgb.onnx','mouth-reference.bin','mouth-depth.bin','reference.onnx'].reduce((sum,file)=>sum+sizeOf(join(folder,file)),0)
      const referenceBytes=sizeOf(join(folder,'mouth-reference.bin'))
      const bankBytes=referenceBytes+sizeOf(join(folder,'mouth-depth.bin'))
      const personalized=!!referenceModelHash&&!!sizeOf(join(folder,'reference.onnx'))
      const reference=!!parts&&!!sequence&&typeof referenceHash==='string'&&referenceBytes===8+24*(6*4+15*48*96)&&(!referenceModelHash||personalized)
      if(id===key && version===1 && typeof name==='string' && typeof trained==='string' &&
        Number.isFinite(seconds)&&existsSync(join(folder,'speaker.kbactor'))&&existsSync(join(folder,'oral-unet.onnx')))
        models.push({id,name,trained,seconds,bytes,bankBytes,personalized,reference,builtin:!!builtin,pairedVoice:builtin?.pairedVoice,timing:builtin?.timing,
          matchesSource:!builtin&&!!match&&Array.isArray(sourceKeys)&&sourceKeys.includes(match),hd:!!hd,sequence:!!sequence,parts:!!parts,visualOnly:!!visualOnly,surfaceModel:!!surfaceModel})
    }catch{ /* Skip incomplete local profiles. */ }
  }
  return models.sort((a,b)=>Number(!!b.builtin)-Number(!!a.builtin)||b.trained.localeCompare(a.trained))
}

const dependencies='训练环境启动失败。请重试，软件会重新检查依赖。'
const sharedModel=(lib:string)=>process.env.KB_LIP_HD_BASE || join(lib,'lipsync-models','oral-hd','oral-hd-v1.npz')
const faceModel=(lib:string)=>process.env.KB_LIP_FACE_BASE || join(lib,'lipsync-models','face-sequence','face-v1.npz')
const partsModel=(lib:string)=>process.env.KB_LIP_PARTS_BASE || join(lib,'lipsync-models','face-sequence','parts-v1.npz')
async function train(lib:string,video:string,name:string,visualOnly:boolean,quick:boolean,sequence:boolean,parts:boolean){
  const id=randomUUID().replaceAll('-','')
  const folder=personDir(lib,id), stage=folder+'.training'
  const temp=join(process.env.KB_LIP_TRAIN_TEMP || join(peopleRoot(lib),'.work'),id)
  try{
    const scripts=process.env.KB_LIP_TRAIN_SCRIPTS || (app.isPackaged?join(process.resourcesPath,'lip-training'):resolve(app.getAppPath(),'../../scripts'))
    const entry=join(scripts,'enroll-speaker.py')
    const base=sharedModel(lib),face=faceModel(lib),surfaces=partsModel(lib)
    if(parts&&!existsSync(surfaces))throw Error('缺少分区动作模型，请检查本机模型库')
    if(sequence&&!existsSync(face))throw Error('缺少连续下半脸模型，请检查本机模型库')
    if(quick&&!existsSync(base))throw Error('未找到高清基础模型，可以切换到独立训练')
    const mesh=faceMeshModelPath()
    const audio=process.env.KB_LIP_STREAM_NET || join(lib,'lipsync-models','stream-mouth','stream-mouth.onnx')
    if(!mesh || !existsSync(audio) || !existsSync(entry))throw Error('缺少五官模型、中文声音模型或训练脚本，请检查安装目录')
    const {ffmpeg}=await resolveBinaries()
    if(!ffmpeg)throw Error('未找到 FFmpeg，无法读取视频')
    await mkdir(stage,{recursive:true})
    await mkdir(temp,{recursive:true})
    if(cancelled)return
    setup=new AbortController()
    const python=await prepareTraining(lib,temp,setup.signal,(progress,message)=>{
      status.progress=progress
      status.message=message
    })
    setup=undefined
    if(cancelled)return
    status={busy:true,progress:1,message:'启动个人模型训练'}
    await new Promise<void>((ok,fail)=>{
      const child=spawn(python,[...trainingArgs(entry),video,mesh,audio,ffmpeg,temp,stage,...(quick?['--shared-base',base]:[]),...(sequence?['--face-base',face]:[]),...(parts?['--parts-base',surfaces]:[]),...(visualOnly?['--visual-only']:[])],{
        shell:false,windowsHide:true,cwd:temp,
        env:{...process.env,
          KB_LIP_OCCLUSION:process.env.KB_LIP_OCCLUSION||join(lib,'lipsync-models','face-sequence','occlusion-v1.onnx'),
          KB_LIP_ARTICULATION:process.env.KB_LIP_ARTICULATION||join(lib,'lipsync-models','face-sequence','articulation-v1.onnx'),
          TMP:temp,TEMP:temp,TMPDIR:temp,PYTHONIOENCODING:'utf-8',PYTHONDONTWRITEBYTECODE:'1',
          TORCH_HOME:join(temp,'torch'),CUDA_CACHE_PATH:join(temp,'cuda'),XDG_CACHE_HOME:join(temp,'cache')}
      })
      active=child
      let pending='',error='',diagnostic=''
      child.stdout.setEncoding('utf8')
      child.stderr.setEncoding('utf8')
      child.stderr.on('data',s=>{diagnostic=(diagnostic+s).slice(-1800)})
      child.stdout.on('data',s=>{
        const lines=(pending+s).split(/\r?\n/)
        pending=lines.pop()||''
        for(const line of lines){
          const m=/^KB_PROGRESS (\d+) (.+)$/.exec(line)
          if(m){
            status.progress=Number(m[1])
            status.message=status.progress>=97?'核对模型并保存到本机':m[2].slice(0,76)
          }
          if(line.startsWith('KB_ERROR '))error=line.slice(9,290)
        }
      })
      child.once('error',()=>fail(Error(dependencies)))
      child.once('close',code=>{
        active=undefined
        if(code===0 && !cancelled)ok()
        else fail(Error(/ModuleNotFoundError|No module named|ImportError|Python was not found/.test(diagnostic+error)||code===9009 ?
          dependencies : error||'训练中断，请确认素材清晰且运行环境完整'))
      })
    })
    const {seconds}=JSON.parse(await readFile(join(stage,'capture.json'),'utf8'))
    const model=await readFile(join(stage,'oral-unet.onnx'))
    const metrics=JSON.parse(await readFile(join(stage,'detail-training.json'),'utf8'))
    if(checksum(model)!==metrics.sha256 || !(metrics.onnxMaxError<.001) || !(seconds>=10))throw Error('口腔模型验证失败')
    if(quick&&(metrics.channels!==14||metrics.baseSHA256!==checksum(await readFile(base))))throw Error('高清基础模型校验失败')
    let sequenceHash:string|undefined
    if(sequence){
      const rgb=JSON.parse(await readFile(join(stage,'lower-rgb.json'),'utf8'))
      sequenceHash=checksum(await readFile(join(stage,'lower-rgb.onnx')))
      if(parts&&(rgb.parts?.baseSHA256!==checksum(await readFile(surfaces))||
        rgb.parts?.validation?.closedLeak!==0||rgb.parts?.validation?.disabledMax!==0))throw Error('分区动作与纹理校验失败')
      if(sequenceHash!==rgb.sha256 || rgb.baseSHA256!==checksum(await readFile(face)) ||
        !(rgb.onnxMaxError<.0001 && rgb.seamMaxError<.0001))throw Error('下半脸连续输出校验失败')
    }
    const bank=join(stage,'mouth-reference.bin')
    const referenceHash=parts&&existsSync(bank)?checksum(await readFile(bank)):undefined
    const meta={name,id,sourceKeys:[sourceKey(video)].filter(Boolean),referenceHash,trained:new Date().toISOString(),seconds,version:1,visualOnly,sequence,parts,sequenceHash,hd:quick,surfaceModel:metrics.channels===10||metrics.channels===14,
      actorHash:checksum(await readFile(join(stage,'speaker.kbactor'))),netHash:metrics.sha256}
    await writeFile(join(stage,'profile.json'),JSON.stringify(meta,null,2),'utf8')
    // Check both model formats before the atomic rename.
    readActor(join(temp,'speaker.kbface'),stage,id)
    profileFile(stage,'oral-unet.onnx',id)
    if(sequence)profileFile(stage,'lower-rgb.onnx',id)
    if(cancelled)return
    await rename(stage,folder)
    status={busy:true,progress:100,message:name+' 训练完成，选择后即可应用',ready:id}
  }catch(e){
    status.problem=e instanceof Error?e.message:'训练失败'
    status.message=''
  }finally{
    setup=undefined
    const preparing=status.preparing
    status.preparing=false
    for(const dir of [stage,temp])await rm(dir,{recursive:true,force:true,maxRetries:4,retryDelay:350}).catch(()=>{})
    if(cancelled&&!status.ready)status={busy:false,message:preparing?'已取消准备，再次开始可继续下载':'训练已取消',progress:0}
    status.busy=false
  }
}

export async function lipStudio(req:StudioRequest):Promise<StudioResult>{
  const lib=resolveLibRoot()
  let picked:string|undefined
  if(req.action==='pick'){
    const answer=await dialog.showOpenDialog({title:'选择本人的单人同期口播',properties:['openFile'],
      filters:[{name:'视频',extensions:['mp4','mov','mkv','webm','avi','m4v']}]})
    if(!answer.canceled)picked=answer.filePaths[0]
  }
  if(req.action==='cancel')cancelLipTraining()
  if(req.action==='train'&&!status.busy){
    const name=req.name.trim().slice(0,40)
    if(!name || !/\.(mp4|mov|mkv|webm|avi|m4v)$/i.test(req.video) || !existsSync(req.video)||!statSync(req.video).isFile())
      return {models:await profiles(lib),busy:false,progress:0,message:'',problem:'请起一个名称并选择本机视频'}
    status={busy:true,preparing:true,progress:1,message:'检查本机训练环境'}
    cancelled=false
    void train(lib,resolve(req.video),name,req.visualOnly===true,req.quick===true,req.quick===true&&req.sequence===true,req.quick===true&&req.sequence===true&&req.parts===true)
  }
  const resources=lipResources(lib)
  const b=resources.bytes
  const snapshot={...status}
  const models=await profiles(lib,req.action==='status'?req.source:undefined)
  return {...snapshot,models,picked,resources,environment:trainingEnvironment(lib),
    sharedAvailable:!!b.hd,sequenceAvailable:!!b.sequence,partsAvailable:!!b.parts,
    referenceAvailable:!!b.reference,pixelsAvailable:!!b.pixels,occlusionAvailable:!!b.occlusion,articulationAvailable:!!b.articulation}
}
