/**
 * 视频扒谱的 ffmpeg 取数：单帧整图（标定用）、整条音轨的单声道 PCM（对齐 / 力度 / 八度用）。
 * 逐帧读下落区走 sam/samFrames.ts 的 openFrames（带 crop）。
 *
 * 只用 Node 内置模块：跑在 worker 线程里，碰不到 Electron（mainLog、runLogged 都不能用）。
 */
import { spawn } from 'node:child_process'

/** 音轨分析的采样率：起音包络、谐波能量都用不着更高 */
export const PV_SAMPLE_RATE = 22050

/**
 * 取一帧整图（rgb24，摆正后的 width × height）。
 * `-ss` 放在 `-i` 前面走关键帧快速 seek 再精确解到目标时刻，几十到几百毫秒一帧。
 */
export function grabFrame(ffmpeg: string, file: string, sec: number, width: number, height: number, timeoutMs = 30_000): Promise<Uint8Array> {
  const frameBytes = width * height * 3
  const args = [
    '-hide_banner',
    '-nostdin',
    '-v',
    'error',
    ...(sec > 0 ? ['-ss', sec.toFixed(3)] : []),
    '-i',
    file,
    '-map',
    '0:v:0',
    '-an',
    '-sn',
    '-dn',
    '-frames:v',
    '1',
    // 宽高不对时（极少数素材的显示尺寸和编码尺寸不一致）强制缩到探出来的尺寸，保证字节数对得上
    '-vf',
    `scale=${width}:${height}`,
    '-f',
    'rawvideo',
    '-pix_fmt',
    'rgb24',
    'pipe:1'
  ]
  return new Promise((resolve, reject) => {
    const proc = spawn(ffmpeg, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    const out = new Uint8Array(frameBytes)
    let filled = 0
    let stderr = ''
    const timer = setTimeout(() => {
      try {
        proc.kill()
      } catch {
        // 已经退了
      }
      reject(new Error(`取帧超时（${sec.toFixed(2)}s）`))
    }, timeoutMs)
    proc.stdout.on('data', (chunk: Buffer) => {
      const take = Math.min(chunk.length, frameBytes - filled)
      if (take > 0) {
        out.set(chunk.subarray(0, take), filled)
        filled += take
      }
    })
    proc.stderr.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString('utf8')).slice(-600)
    })
    proc.on('error', (error) => {
      clearTimeout(timer)
      reject(new Error(`ffmpeg 启动失败：${error.message}`))
    })
    proc.on('close', (code) => {
      clearTimeout(timer)
      if (filled === frameBytes) resolve(out)
      else reject(new Error(`取帧失败（${sec.toFixed(2)}s，退出码 ${code}）：${stderr.trim().split('\n').slice(-2).join(' | ')}`))
    })
  })
}

/**
 * 整条音轨解成 22050 Hz 单声道 f32le。
 * 这里只做起音 / 谐波分析，ffmpeg 下混的 -3 dB 不影响结果，直接用 `-ac 1`。
 * 返回 null = 没有音轨或解不出来（原因写在 reason 里）。
 */
export function decodeAudioMono(
  ffmpeg: string,
  file: string,
  isCancelled: () => boolean
): Promise<{ pcm: Float32Array } | { pcm: null; reason: string }> {
  const args = ['-hide_banner', '-nostdin', '-v', 'error', '-i', file, '-vn', '-map', '0:a:0', '-ac', '1', '-ar', String(PV_SAMPLE_RATE), '-f', 'f32le', 'pipe:1']
  return new Promise((resolve) => {
    const proc = spawn(ffmpeg, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    let pcm = new Float32Array(PV_SAMPLE_RATE * 300)
    let count = 0
    let rest: Buffer | null = null
    let stderr = ''
    let killed = false
    proc.stdout.on('data', (chunk: Buffer) => {
      if (isCancelled()) {
        if (!killed) {
          killed = true
          try {
            proc.kill()
          } catch {
            // 已经退了
          }
        }
        return
      }
      const buf = rest ? Buffer.concat([rest, chunk]) : chunk
      const usable = buf.length - (buf.length % 4)
      rest = usable < buf.length ? Buffer.from(buf.subarray(usable)) : null
      const n = usable / 4
      if (!n) return
      if (count + n > pcm.length) {
        const grown = new Float32Array(Math.max(pcm.length * 2, count + n))
        grown.set(pcm.subarray(0, count))
        pcm = grown
      }
      // 拷进 4 字节对齐的缓冲区再按 Float32Array 读（流里来的 Buffer 偏移不一定对齐）
      const aligned = new Float32Array(n)
      new Uint8Array(aligned.buffer).set(buf.subarray(0, usable))
      pcm.set(aligned, count)
      count += n
    })
    proc.stderr.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString('utf8')).slice(-600)
    })
    proc.on('error', (error) => resolve({ pcm: null, reason: `ffmpeg 启动失败：${error.message}` }))
    proc.on('close', (code) => {
      if (killed) resolve({ pcm: null, reason: '已取消' })
      else if (count > PV_SAMPLE_RATE) resolve({ pcm: pcm.slice(0, count) })
      else resolve({ pcm: null, reason: code === 0 ? '音轨是空的' : `解码音轨失败（退出码 ${code}）：${stderr.trim().split('\n').slice(-2).join(' | ')}` })
    })
  })
}
