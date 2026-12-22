import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import type { BallRequest } from '../shared/ballShorts'
import type { BallCuePlan } from '../shared/ballCuePlan'
import { mixBallCues } from './ballCueMix'
import type { BallCueReport } from '../shared/ballCuePlan'

type RunAudio = (args:string[], log?:(chunk:string)=>void)=>Promise<void>

// A peak-safe PCM mix may overshoot in AAC. Check a real codec round trip.
// Never write through to user assets or rescale a manually mixed timeline.
export async function previewBallAAC(dir:string, tracks:Float32Array[], gains:number[], report:BallCueReport, ffmpeg:RunAudio) {
  const raw=join(dir,'混音检查.f32'), encoded=join(dir,'混音检查.m4a')
  const sum=new Float32Array(tracks[0].length)
  try{
    for(let attempt=1;attempt<=3;attempt++){
      sum.fill(0)
      tracks.forEach((t,k)=>{
        const g=gains[k]??1
        for(let j=0;j<t.length;j++)sum[j]+=t[j]*g
      })
      writeFileSync(raw,Buffer.from(sum.buffer))
      await ffmpeg(['-y','-f','f32le','-ar','48000','-ac','2','-i',raw,'-c:a','aac','-b:a','256k',encoded])
      let info=''
      await ffmpeg(['-hide_banner','-nostats','-i',encoded,'-af','ebur128=peak=true','-f','null','-'],
        line=>{info=(info+line).slice(-4096)})
      const peak=Number(/Peak:\s+([-\d.]+)\s+dBFS/.exec(info)?.[1])
      if(!Number.isFinite(peak)){
        report.warnings.push('试编码未检测到有效真峰值，请检查静音和导出音频。')
        return
      }
      report.aacPreview={peakDbTP:peak,attempts:attempt}
      if(peak<=-1.1)return
      if(gains.length || attempt===3){
        report.warnings.push('AAC 试编码真峰值偏高，请降低总音量后复查。')
        return
      }
      const change=-1.9-peak
      const scale=10**(change/20)
      report.headroomDb=Number((report.headroomDb+change).toFixed(2))
      for(const t of tracks)for(let j=0;j<t.length;j++)t[j]*=scale
    }
  }finally{
    for(const p of [raw,encoded])if(existsSync(p))unlinkSync(p)
  }
}

/** Only the generated copies in this invocation's output directory may be changed. */
export async function prepareBallAudio(
  dir:string, paths:string[], plan:BallCuePlan, frames:number, rate:number, req:BallRequest,
  ffmpeg:RunAudio
) {
  if(paths.length!==4 || frames<1 || frames>30*120)throw Error('短片分轨数量或时长不正确')
  if(req.audioPath && (!isAbsolute(req.audioPath)||!existsSync(req.audioPath)))throw Error('重配的语音文件不可用')
  const samples=frames*1600
  const gains=req.gains?.slice()??[]
  const scratch=join(dir,'听辨临时.f32')
  const buffers:Float32Array[]=[]
  try{
    for(let k=0;k<4;k++){
      // Replacement voices already live on the timeline at output speed; never
      // retime them a second time, and never write to the user's source file.
      if(!k && req.muteVoice) {
        buffers.push(new Float32Array(samples*2))
        continue
      }
      const source=(!k && req.audioPath)||paths[k]
      await ffmpeg(['-y','-i',source,'-vn','-map','0:a:0','-af','aresample=48000,apad,atrim=end_sample='+samples,
        '-ac','2','-ar','48000','-f','f32le',scratch])
      const bytes=readFileSync(scratch)
      if(bytes.length!==samples*8)throw Error('音频采样长度与动画不符，请检查第 '+(k+1)+' 条音轨')
      buffers.push(new Float32Array(bytes.buffer,bytes.byteOffset,samples*2))
    }
    if(req.audioPath && !gains.length)gains.push(1)
    const report=mixBallCues(buffers,plan,rate,gains)
    await previewBallAAC(dir,buffers,gains,report,ffmpeg)
    for(let k=0;k<4;k++){
      if(k===0 && (req.audioPath||req.muteVoice||report.headroomDb===0))continue
      if(gains[k]!==undefined)continue
      const b=buffers[k]
      writeFileSync(scratch,Buffer.from(b.buffer,b.byteOffset,b.byteLength))
      await ffmpeg(['-y','-f','f32le','-ar','48000','-ac','2','-i',scratch,'-c:a','pcm_s24le',paths[k]])
    }
    return report
  }finally{
    if(existsSync(scratch))unlinkSync(scratch)
  }
}
