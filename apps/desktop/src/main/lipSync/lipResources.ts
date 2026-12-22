import {statSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {createHash} from 'node:crypto'

export function sizeOf(file:string):number {
  try {
    const stat=statSync(file)
    return stat.isFile()?stat.size:0
  } catch {return 0}
}

// A filename alone must never pick another person's teeth. Match only a
// previously enrolled local file, and invalidate the match if it was edited.
export function sourceKey(file?:string):string|undefined {
  if(!file||typeof file!=='string')return
  try {
    const s=statSync(file)
    if(!s.isFile())return
    const path=process.platform==='win32'?resolve(file).toLowerCase():resolve(file)
    return createHash('sha256').update(JSON.stringify([path,s.size,s.mtimeMs])).digest('hex')
  } catch {return}
}

export function lipResources(lib:string){
  const base=join(lib,'lipsync-models'),face=join(base,'face-sequence')
  const files={
    stream:process.env.KB_LIP_STREAM_NET||join(base,'stream-mouth','stream-mouth.onnx'),
    articulation:process.env.KB_LIP_ARTICULATION||join(face,'articulation-v1.onnx'),
    occlusion:process.env.KB_LIP_OCCLUSION||join(face,'occlusion-v1.onnx'),
    pixels:process.env.KB_LIP_PIXELS||join(face,'pixels-v1.onnx'),
    reference:process.env.KB_LIP_REFS||join(face,'reference-v1.onnx'),
    depth:join(face,'reference-v2.onnx'),
    hd:process.env.KB_LIP_HD_BASE||join(base,'oral-hd','oral-hd-v1.npz'),
    sequence:process.env.KB_LIP_FACE_BASE||join(face,'face-v1.npz'),
    parts:process.env.KB_LIP_PARTS_BASE||join(face,'parts-v1.npz')
  }
  const bytes=Object.fromEntries(Object.entries(files).map(([k,v])=>[k,sizeOf(v)])) as Record<keyof typeof files,number>
  const runtimeBytes=bytes.stream+bytes.articulation+bytes.occlusion+bytes.pixels+bytes.reference+bytes.depth
  const trainingBytes=bytes.hd+bytes.sequence+bytes.parts
  return {bytes,runtimeBytes,trainingBytes,modelBytes:runtimeBytes+trainingBytes}
}
