import {createHash} from 'node:crypto'
import {readFileSync,statSync,existsSync} from 'node:fs'
import {ACTOR_FLOATS} from '../../../../../packages/preview-engine/src/speakerLips'

import {join,basename} from 'node:path'

import builtins from './builtinSpeakers.json'

// Resolve approved IDs independently of the local training directory.
export const builtinSpeakers = new Map(builtins.map(speaker => [speaker.id, speaker]))
export const peopleRoot=(lib:string)=>process.env.KB_LIP_PEOPLE || join(lib,'lipsync-models','people')
export function personDir(lib:string,id:string):string {
  if(typeof id!=='string'||!/^[a-f0-9]{32}$/.test(id))throw Error('个人模型编号无效')
  if(builtinSpeakers.has(id))return join(lib,'lipsync-models','builtin',id)
  return join(peopleRoot(lib),id)
}
export const checksum=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex')
export function profileFile(folder:string,name:'speaker.kbactor'|'oral-unet.onnx'|'lower-rgb.onnx',expected=basename(folder)):Buffer {
  const file=join(folder,name), manifest=join(folder,'profile.json')
  if(!existsSync(manifest)||!existsSync(file))throw Error('本机找不到该个人模型，请重新选择或训练')
  if(statSync(manifest).size>4096||statSync(file).size>(name==='lower-rgb.onnx'?3145728:2097152))throw Error('个人模型长度异常')
  const meta=JSON.parse(readFileSync(manifest,'utf8'))
  const bytes=readFileSync(file)
  if(meta.id!==expected||meta.version!==1||checksum(bytes)!==(name==='speaker.kbactor'?meta.actorHash:name==='lower-rgb.onnx'?meta.sequenceHash:meta.netHash))
    throw Error('个人模型校验失败，请重新训练')
  return bytes
}

export function readActor(mesh:string,folder?:string,expected?:string):Float32Array {
  if(!mesh.endsWith('.kbface'))throw Error('请先完成本人五官定位')
  const file=folder?join(folder,'speaker.kbactor'):mesh.replace(/\.kbface$/,'.kbactor')
  if(!existsSync(file))throw Error('缺少本人模型 .kbactor，请先训练或将本人动作和时序口腔调到 0')
  if(statSync(file).size!==36+4*ACTOR_FLOATS)throw Error('本人模型长度无效')
  const bytes=folder?profileFile(folder,'speaker.kbactor',expected):readFileSync(file)
  if(bytes.toString('ascii',0,4)!=='KBA1'||bytes.length!==36+4*ACTOR_FLOATS ||
     !folder && !createHash('sha256').update(readFileSync(mesh)).digest().equals(bytes.subarray(4,36)))
    throw Error('本人的模型与五官定位不匹配，请重新训练')
  const values=new Float32Array(ACTOR_FLOATS)
  for(let i=0;i<values.length;i++){
    const v=bytes.readFloatLE(36+i*4)
    if(!Number.isFinite(v)||Math.abs(v)>64||(i>=36 && i<78 && v<.001))throw Error('本人模型权重无效')
    values[i]=v
  }
  return values
}
