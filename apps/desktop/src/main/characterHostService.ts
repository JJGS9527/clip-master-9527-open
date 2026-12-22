/**
 * 角色主播的编码：渲染进程逐帧画好的 rgba 像素 → ffmpeg → 成片（配音混在里面）。
 *
 * 和合成导出（exportComposite.ts）同一个思路：主进程开一条命名管道，preload 连上来直接写像素（不走 IPC 复制），
 * 这边把收到的数据拼回整帧、一帧一次写进 ffmpeg 的 stdin（一次写 64 KB 的小块 ffmpeg 那头反而成瓶颈）；
 * stdin 里压着超过两帧就停读管道，渲染那头的写自然就等着（背压），内存里最多压两帧。
 *
 * - 透明版：VP9 + yuva420p 的 WebM（和抠像产物同一种，导入时 ffprobe 认得出带透明），声音 Opus；
 * - 带背景版：H.264 MP4（有 NVENC 用 NVENC），声音 AAC。
 * 一条角色口播一般开两个任务（带背景的当主画面、透明的挂在它的 matte 上），两个 ffmpeg 同时跑。
 */
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { createServer, type Server, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { HostEncodeInfo, HostEncodeResult, HostEncodeStart, HostMatteCut } from '../shared/characterHost'
import { ffmpegEncoderList, resolveBinaries, runFfmpeg } from './ffmpeg'
import { mainCount, mainError, mainLog } from './fileLog'
import { tempStampDir } from './paths'
import { adoptResultPaths } from './storage'

const CAT = 'characterHost'

type Job = {
  id: string
  child: ChildProcessWithoutNullStreams
  server: Server | null
  socket: Socket | null
  pipePath: string
  frameBytes: number
  /** 收齐写进 ffmpeg 的帧数 */
  frames: number
  /** 管道里收到的字节数 */
  bytes: number
  pipeClosed: boolean
  stderr: string[]
  exited: boolean
  exitCode: number | null
  cancelled: boolean
  out: string
  work: string
  started: number
  onProgress: (() => void) | null
}

const jobs = new Map<string, Job>()
let seq = 0

const safeName = (name: string): string => (name || '角色口播').replace(/[\\/:*?"<>|\r\n]+/g, '_').slice(0, 60)

function pipePath(): string {
  const token = randomBytes(16).toString('hex')
  return process.platform === 'win32' ? `\\\\.\\pipe\\kb-host-${process.pid}-${token}` : join(tmpdir(), `kb-host-${token}.sock`)
}

/** fps = 关键帧间隔按两秒一个（时间线上拖动、从中间开始播都快；VP9 透明从非关键帧开始解会丢透明） */
async function videoArgs(alpha: boolean, fps = 30): Promise<string[]> {
  const gop = ['-g', String(Math.max(1, Math.round(fps * 2)))]
  if (alpha) {
    // realtime + cpu-used 7 + crf 22：12 秒 1080p 编 3 秒多，跟得上渲染；透明边的杂点比 crf 30 少
    // （good 档干净一点点，但慢八倍，不值）。大片透明区几乎不占码率
    return ['-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-auto-alt-ref', '0', '-b:v', '0', '-crf', '22', '-row-mt', '1', '-deadline', 'realtime', '-cpu-used', '7', ...gop]
  }
  const encoders = await ffmpegEncoderList().catch(() => '')
  if (/h264_nvenc/.test(encoders)) return ['-c:v', 'h264_nvenc', '-preset', 'p4', '-rc', 'vbr', '-cq', '19', '-b:v', '0', '-pix_fmt', 'yuv420p', ...gop]
  if (/libx264/.test(encoders)) return ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', ...gop]
  return ['-c:v', 'libopenh264', '-b:v', '10M', '-pix_fmt', 'yuv420p', ...gop]
}

export async function beginHostEncode(req: HostEncodeStart): Promise<HostEncodeInfo> {
  const width = Math.round(Number(req?.width))
  const height = Math.round(Number(req?.height))
  const fps = Number(req?.fps)
  if (!(width >= 16 && height >= 16 && width <= 8192 && height <= 8192) || width % 2 || height % 2) return { ok: false, message: `画面尺寸不对：${width}×${height}（要偶数、16 以上）` }
  if (!(fps > 0 && fps <= 120)) return { ok: false, message: `帧率不对：${fps}` }
  const audio = typeof req.audioPath === 'string' && req.audioPath && existsSync(req.audioPath) ? req.audioPath : ''
  const { ffmpeg } = await resolveBinaries()
  if (!ffmpeg) return { ok: false, message: '未找到 FFmpeg（库\\ffmpeg-*\\bin）' }
  const work = tempStampDir('kb-host', `${Date.now()}-${++seq}`)
  mkdirSync(work, { recursive: true })
  const alpha = req.alpha === true
  const out = join(work, `${safeName(req.name)}.${alpha ? 'webm' : 'mp4'}`)
  const args = [
    '-y',
    '-hide_banner',
    '-loglevel',
    'error',
    '-f',
    'rawvideo',
    '-pixel_format',
    'rgba',
    '-video_size',
    `${width}x${height}`,
    '-framerate',
    String(fps),
    '-i',
    'pipe:0',
    ...(audio ? ['-i', audio] : []),
    '-map',
    '0:v',
    ...(audio ? ['-map', '1:a'] : []),
    ...(await videoArgs(alpha, fps)),
    ...(audio ? (alpha ? ['-c:a', 'libopus', '-b:a', '160k', '-ar', '48000'] : ['-c:a', 'aac', '-b:a', '192k']) : []),
    ...(alpha ? [] : ['-movflags', '+faststart']),
    out
  ]
  const child = spawn(ffmpeg, args, { windowsHide: true })
  const job: Job = {
    id: `host-${seq}-${Date.now()}`,
    child,
    server: null,
    socket: null,
    pipePath: '',
    frameBytes: width * height * 4,
    frames: 0,
    bytes: 0,
    pipeClosed: false,
    stderr: [],
    exited: false,
    exitCode: null,
    cancelled: false,
    out,
    work,
    started: Date.now(),
    onProgress: null
  }
  child.stderr.setEncoding('utf8')
  child.stderr.on('data', (chunk: string) => {
    job.stderr.push(chunk)
    if (job.stderr.length > 60) job.stderr.splice(0, job.stderr.length - 60)
  })
  child.on('exit', (code) => {
    job.exited = true
    job.exitCode = code
    closePipe(job)
    job.onProgress?.()
    if (code !== 0 && !job.cancelled) {
      mainCount('characterHost.encoderDied')
      mainError(CAT, `角色主播编码进程提前退出（退出码 ${code}）`, undefined, { 已写入帧: job.frames, stderr: job.stderr.join('').slice(-1500) })
    }
  })
  child.on('error', (error) => {
    job.exited = true
    closePipe(job)
    mainError(CAT, '角色主播编码进程启动失败', error, { ffmpeg })
  })
  // ffmpeg 死掉后继续写 stdin 会抛 EPIPE：自己接住，别让主进程崩
  child.stdin.on('error', (error) => mainLog(CAT, 'warn', '编码管道写入出错（通常是编码器已退出）', { detail: error.message, 已写入帧: job.frames }))
  jobs.set(job.id, job)
  await openPipe(job)
  mainLog(CAT, 'info', '角色主播编码开始', { 任务: job.id, 尺寸: `${width}x${height}`, fps, 透明: alpha, 有声音: Boolean(audio), 管道: Boolean(job.server), 命令: args.join(' ') })
  return { ok: true, jobId: job.id, frameBytes: job.frameBytes, ...(job.server ? { framePipe: job.pipePath } : {}) }
}

async function openPipe(job: Job): Promise<void> {
  const path = pipePath()
  const server = createServer()
  server.maxConnections = 1
  server.on('connection', (socket) => {
    if (job.socket || job.cancelled || job.exited) {
      socket.destroy()
      return
    }
    job.socket = socket
    server.close()
    forward(job, socket)
  })
  try {
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(path, () => {
        server.off('error', reject)
        resolve()
      })
    })
    server.on('error', (error) => mainLog(CAT, 'warn', '帧管道出错', { detail: error.message }))
    job.server = server
    job.pipePath = path
  } catch (error) {
    mainLog(CAT, 'warn', '帧管道开不起来，这一条走 IPC 传帧', { detail: error instanceof Error ? error.message : String(error) })
    server.close()
  }
}

/** 管道 → 拼回整帧 → ffmpeg 的 stdin（压着两帧以上就停读，等它写空） */
function forward(job: Job, socket: Socket): void {
  const stdin = job.child.stdin
  let frame: Buffer | null = null
  let filled = 0
  let paused = false
  const onDrain = (): void => {
    paused = false
    if (!socket.destroyed) socket.resume()
  }
  socket.on('data', (chunk: Buffer) => {
    if (job.cancelled || job.exited) return
    job.bytes += chunk.length
    let offset = 0
    while (offset < chunk.length) {
      if (!frame) frame = Buffer.allocUnsafe(job.frameBytes)
      const n = Math.min(job.frameBytes - filled, chunk.length - offset)
      chunk.copy(frame, filled, offset, offset + n)
      filled += n
      offset += n
      if (filled < job.frameBytes) continue
      stdin.write(frame)
      frame = null
      filled = 0
      job.frames += 1
    }
    if (!paused && stdin.writableLength >= job.frameBytes * 2) {
      paused = true
      socket.pause()
      stdin.once('drain', onDrain)
    }
    job.onProgress?.()
  })
  socket.on('error', (error) => mainLog(CAT, 'warn', '帧管道读出错（通常是渲染进程那头断了）', { detail: error.message, 已收帧: job.frames }))
  socket.on('close', () => {
    job.pipeClosed = true
    stdin.removeListener('drain', onDrain)
    job.onProgress?.()
  })
}

function closePipe(job: Job): void {
  job.socket?.destroy()
  job.socket = null
  job.server?.close()
  job.server = null
}

/** 管道开不起来时的退路：一帧走一次 IPC（慢一些，结果一样） */
export async function writeHostFrame(jobId: string, frame: Uint8Array): Promise<boolean> {
  const job = jobs.get(jobId)
  if (!job || job.exited || job.cancelled) return false
  if (!(frame instanceof Uint8Array) || frame.byteLength !== job.frameBytes) throw new Error(`帧数据长度不对：${frame?.byteLength} ≠ ${job.frameBytes}`)
  const stdin = job.child.stdin
  const ok = stdin.write(Buffer.from(frame.buffer, frame.byteOffset, frame.byteLength))
  job.frames += 1
  if (!ok) await new Promise<void>((resolve) => stdin.once('drain', () => resolve()))
  return true
}

function cleanup(job: Job): void {
  jobs.delete(job.id)
  try {
    rmSync(job.work, { recursive: true, force: true, maxRetries: 3 })
  } catch {
    // 临时目录删不掉不要紧（下次启动统一清）
  }
}

/** 收尾：等送出的帧都到齐，关 stdin，等 ffmpeg 写完；成片搬进工程缓存（AI 视频） */
export async function finishHostEncode(jobId: string, framesSent: number): Promise<HostEncodeResult> {
  const job = jobs.get(jobId)
  if (!job) return { ok: false, message: '编码任务不在了' }
  const want = Math.max(0, Math.floor(Number(framesSent) || 0))
  if (job.socket && want > job.frames) {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        job.onProgress = null
        resolve()
      }, 120_000)
      job.onProgress = (): void => {
        if (job.frames < want && !job.pipeClosed && !job.exited) return
        clearTimeout(timer)
        job.onProgress = null
        resolve()
      }
      job.onProgress()
    })
  }
  closePipe(job)
  if (!job.exited) job.child.stdin.end()
  await new Promise<void>((resolve) => {
    if (job.exited) return resolve()
    const timer = setTimeout(() => {
      job.child.kill()
      resolve()
    }, 15 * 60_000)
    job.child.once('exit', () => {
      clearTimeout(timer)
      resolve()
    })
  })
  try {
    if (job.cancelled) return { ok: false, cancelled: true, message: '已取消' }
    if (job.exitCode !== 0 || !existsSync(job.out)) {
      return { ok: false, message: `编码失败（退出码 ${job.exitCode}）：${job.stderr.join('').trim().split(/\r?\n/).slice(-2).join(' · ').slice(0, 300) || '没有输出'}` }
    }
    const adopted = await adoptResultPaths({ ok: true, path: job.out }, 'aiVideo')
    mainCount('characterHost.ok')
    mainLog(CAT, 'info', '角色主播编码完成', { 任务: job.id, 帧数: job.frames, 送出: want, 毫秒: Date.now() - job.started, 成片: adopted.path })
    return { ok: true, message: `${job.frames} 帧`, path: adopted.path, frames: job.frames, ms: Date.now() - job.started }
  } finally {
    cleanup(job)
  }
}

export async function cancelHostEncode(jobId: string): Promise<boolean> {
  const job = jobs.get(jobId)
  if (!job) return false
  job.cancelled = true
  closePipe(job)
  try {
    job.child.kill()
  } catch {
    // 已经退出了
  }
  cleanup(job)
  return true
}

/**
 * 从透明版里截一段（某一段要抠像时，抠像结果约定从这一段的开头起算）：VP9 透明解码（libvpx，原生解码器会丢透明）→ 重新编码。
 */
export async function cutHostMatte(req: HostMatteCut): Promise<HostEncodeResult> {
  if (!req?.path || !existsSync(req.path)) return { ok: false, message: '透明版文件不在了' }
  const start = Math.max(0, Number(req.startSec) || 0)
  const dur = Math.max(0.04, Number(req.durationSec) || 0)
  const work = tempStampDir('kb-host', `cut-${Date.now()}`)
  mkdirSync(work, { recursive: true })
  const out = join(work, `${safeName(req.name)}.webm`)
  const started = Date.now()
  try {
    await runFfmpeg([
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-c:v',
      'libvpx-vp9',
      '-ss',
      start.toFixed(3),
      '-i',
      req.path,
      '-t',
      dur.toFixed(3),
      '-map',
      '0:v:0',
      ...(req.hasAudio ? ['-map', '0:a:0?', '-c:a', 'libopus', '-b:a', '160k', '-ar', '48000'] : ['-an']),
      ...(await videoArgs(true)),
      out
    ])
    if (!existsSync(out)) return { ok: false, message: '截出来的透明版不在' }
    const adopted = await adoptResultPaths({ ok: true, path: out }, 'matting')
    return { ok: true, message: `截了 ${dur.toFixed(2)} 秒`, path: adopted.path, ms: Date.now() - started }
  } catch (error) {
    return { ok: false, message: `截透明版失败：${error instanceof Error ? error.message : String(error)}` }
  } finally {
    try {
      rmSync(work, { recursive: true, force: true, maxRetries: 3 })
    } catch {
      // 不要紧
    }
  }
}
