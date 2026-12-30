import { spawn } from 'node:child_process'

export type AlphaInput = {
  w: number
  h: number
  fps: number
  count: number
  startSec: number
  file: string
  ffmpeg: string
  audio: boolean
}

export function encodePipe(job: AlphaInput, out: string) {
  const { w, h, fps, count, startSec } = job
  const sec = (count / fps).toFixed(7)
  const proc = spawn(
    job.ffmpeg,
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-nostdin',
      '-y',
      '-f',
      'rawvideo',
      '-pixel_format',
      'rgba',
      '-video_size',
      w + 'x' + h,
      '-framerate',
      String(fps),
      '-i',
      'pipe:0',
      ...(job.audio
        ? [
            // WebM/Opus 首包可能为负时间戳。显式 -ss 0 会把首包一并跳过。
            ...(startSec > 0 ? ['-ss', startSec.toFixed(7)] : []),
            '-t',
            sec,
            '-i',
            job.file,
            '-map',
            '0:v:0',
            '-map',
            '1:a:0?',
            '-c:a',
            'libopus',
            '-b:a',
            '160k'
          ]
        : ['-an']),
      '-c:v',
      'libvpx-vp9',
      '-deadline',
      'realtime',
      '-cpu-used',
      '5',
      '-row-mt',
      '1',
      '-threads',
      '4',
      '-pix_fmt',
      'yuva420p',
      '-auto-alt-ref',
      '0',
      '-b:v',
      '0',
      '-crf',
      '17',
      '-f',
      'webm',
      out
    ],
    { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] }
  )
  let reason = ''
  proc.stderr.on('data', (d: Buffer) => {
    reason = (reason + d.toString()).slice(-640)
  })
  proc.stdin.on('error', e => {
    reason ||= e.message
  })
  // 编码器退出时目标文件已经关闭。不能让子进程 stderr 的延迟关闭阻塞下一条任务。
  const closed = new Promise<boolean>(resolve => {
    proc.once('error', e => {
      reason = e.message
      resolve(false)
    })
    proc.once('exit', code => resolve(code === 0))
    proc.once('close', code => resolve(code === 0))
  })
  return {
    write: (frame: Uint8Array) =>
      new Promise<void>((resolve, reject) => {
        proc.stdin.write(frame, e => (e ? reject(new Error(reason || e.message)) : resolve()))
      }),
    async finish() {
      proc.stdin.end()
      if (!(await closed)) throw new Error(reason || '透明视频编码失败')
    },
    async stop() {
      if (proc.exitCode === null && !proc.signalCode && proc.pid) proc.kill()
      await closed
      proc.stdin.destroy()
      proc.stderr.destroy()
    }
  }
}
