import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, readdirSync, rmSync, statSync } from 'node:fs'
import { mkdir, rm } from 'node:fs/promises'
import { createServer, type Server, type Socket } from 'node:net'
import { basename, join } from 'node:path'
import { tmpdir } from 'node:os'
import {
  audioCodecInfo,
  buildAudioMixArgs,
  buildAudioArgs,
  mergeAudioMixParts,
  splitAudioMixPlan,
  buildVideoArgs,
  planAudioMix,
  planCompositeExport,
  reconcileSettings,
  videoCodecInfo,
  VIDEO_CODECS,
  type AudioMixPlan,
  type CompositePlan,
  type ExportSettings
} from '@kb/export-ffmpeg'
import type { Project } from '@kb/project-schema'
import { ffmpegEncoderList, resolveBinaries, runFfmpeg } from './ffmpeg'
import { availableCodecNames } from './export'
import { mainCount, mainError, mainLog, mainSpan } from './fileLog'
import { tempStampDir } from './paths'

/**
 * 完整合成导出（逐帧管道）。
 *
 * ## 为什么是「渲染进程渲、主进程编码」
 *
 * 预览引擎跑在渲染进程的 DOM 上：HTMLVideoElement 解码、Canvas2D/WebGL 合成、
 * 上千个效果实现全都依赖浏览器 API。主进程（Node）里没有 document，也没有 WebGL，
 * 没法复用这一套 —— 重写一份就等于维护两套渲染器，两边必然渐渐画得不一样。
 *
 * 所以画面在渲染进程逐帧画好，把 RGBA 原始像素交给主进程，主进程写进 ffmpeg 的 stdin。
 *
 * ## 帧怎么送过来：系统管道（默认），IPC 兜底
 *
 * 一帧 1080p 是 8.3 MB。走 Electron 的 `invoke` 每帧都要整块序列化、复制、再反序列化，
 * 实测光这一步就 35–39 毫秒（tmp-audit/ipc-bench.cjs），导出被卡在 25 帧/秒以下，
 * 日志里「管道」常年占八成。所以每个任务开一条系统命名管道（openFramePipe）：
 * preload 直接从导出画布读像素写进去，主进程拼成整帧转给 ffmpeg 的 stdin，不经过 IPC 的打包。
 * 同一段 1080p 600 帧 A/B 实测（tmp-audit/export-pipe-e2e.cjs）：IPC 约 14 帧/秒，管道 24–37 帧/秒，两份成品逐帧一致。
 * 背压照旧：ffmpeg 消化不过来时这边暂停读管道，管道满了渲染进程那头的写就不返回。
 * 管道开不起来 / 连不上时退回 IPC（writeCompositeFrame），慢一点但结果一样。
 *
 * ## 三段式产出
 *
 * 1. 帧管道 → 无声视频（视频编码只做一次）
 * 2. 音频混音图 → 一条音轨文件
 * 3. 合流 → 最终文件（视频 `-c copy`，不二次编码）
 *
 * 分开做的好处是出问题能一眼看出是「画面」还是「声音」还是「封装」那一步坏的，
 * 而且视频只编码一次，没有画质损失。
 */

const CAT = 'export:composite'

/** 一帧写进管道最多等多久。超时通常意味着 ffmpeg 已经死了。 */
const FRAME_WRITE_TIMEOUT_MS = 60_000

export type CompositeJobStart = {
  project: Project
  settings: ExportSettings
  timelineId?: string
  outputPath: string
  /** 导出到这一帧为止（裁掉画面结束后只剩声音的尾巴）。不给 = 导到内容结束 */
  endFrame?: number
  /** 截尾时整条混音在末尾淡出多少秒 */
  endFadeSec?: number
}

export type CompositeJobInfo = {
  jobId: string
  plan: CompositePlan
  audioNotes: string[]
  audioTracks: number
  /** 帧管道的路径（渲染进程连上它直接写帧）；开不起来时没有，渲染进程走 IPC */
  framePipe?: string
}

/** 一个任务的帧管道：只认第一个连上来的（渲染进程），收到的字节原样转给 ffmpeg */
type FramePipe = {
  path: string
  server: Server
  socket: Socket | null
  /** 从管道收到的总字节数（凑满一帧就整帧写进 ffmpeg，见 forwardFrames） */
  bytes: number
  /** 渲染进程那头断开了 */
  closed: boolean
  /** 每收到一块数据 / 断开时叫一下（收尾时等「该到的帧都到了」用） */
  onProgress: (() => void) | null
}

type Job = {
  id: string
  plan: CompositePlan
  audio: AudioMixPlan
  settings: ExportSettings
  outputPath: string
  workDir: string
  videoPath: string
  child: ChildProcessWithoutNullStreams
  /** ffmpeg 的 stderr 尾部，失败时拿它解释原因 */
  stderrTail: string[]
  framesWritten: number
  /**
   * 累计「卡在管道写入上」的毫秒数。
   *
   * 这是判断瓶颈在哪一侧的关键量：`write` 只在 ffmpeg 消化不过来（缓冲区满、等 drain）
   * 时才会明显耗时。占比高 = 编码器是瓶颈，换硬件编码有用；
   * 占比低（常见情况）= 瓶颈在渲染进程的合成与 IPC 上，换编码器没用。
   */
  writeWaitMs: number
  /** 子进程已经退出（正常或异常） */
  exited: boolean
  exitCode: number | null
  /** 取消标记：用户中途放弃时不要再接收帧 */
  canceled: boolean
  startedAt: number
  /** 响度标准化的结果（没开 / 无声 / 失败时为空） */
  loudness?: LoudnessResult
  /** 帧管道（开不起来时为空，帧走 IPC） */
  pipe: FramePipe | null
}

const jobs = new Map<string, Job>()
let jobSeq = 0

function fileSizeMB(path: string): number | undefined {
  try {
    return existsSync(path) ? Number((statSync(path).size / 1048576).toFixed(2)) : undefined
  } catch {
    return undefined
  }
}

/**
 * 编码器选型诊断。
 *
 * 「硬件加速好像压根没生效」这个反馈之前查不了：`reconcileSettings` 会静默地把
 * 本机没有的编码器换成别的（比如没装 NVIDIA 驱动时 h264_nvenc → libopenh264），
 * 日志里只留下换完之后的结果，看不出「用户明明选了 NVENC」。
 *
 * 这里把请求、实际、降级原因、本机清单一起摊开。附带说明一件事：
 * 硬件加速只作用于**编码**那一步。合成导出的画面是在渲染进程逐帧画的，
 * 换成 NVENC 只能让编码这一段变快，渲染和 IPC 的耗时一分不少 ——
 * 所以「换了硬件编码还是十几帧每秒」是正常的，瓶颈不在编码器上。
 */
function describeEncoderChoice(
  requested: ExportSettings,
  resolved: ExportSettings,
  available: string[]
): Record<string, unknown> {
  const info = videoCodecInfo(resolved.videoCodec)
  const requestedInfo = videoCodecInfo(requested.videoCodec)
  const downgraded = requested.videoCodec !== resolved.videoCodec
  const reasons: string[] = []
  if (downgraded) {
    if (!requestedInfo.containers.includes(resolved.container)) {
      reasons.push(`${requestedInfo.label} 不能装进 ${resolved.container.toUpperCase()} 容器`)
    }
    if (available.length > 0 && !available.includes(requested.videoCodec)) {
      reasons.push(`这台机器的 FFmpeg 里没有 ${requested.videoCodec}（ffmpeg -encoders 清单里查不到）`)
    }
    if (!reasons.length) reasons.push('原因未知，见上面的可用清单')
  }
  const usableVideo = VIDEO_CODECS.filter(
    (item) => available.length === 0 || available.includes(item.id)
  )
  return {
    请求编码器: `${requested.videoCodec}（${requestedInfo.label}）`,
    实际编码器: `${resolved.videoCodec}（${info.label}）`,
    是否硬件编码: info.hardware ? '是 · GPU' : '否 · CPU 软编',
    是否被降级: downgraded ? '是' : '否',
    降级原因: downgraded ? reasons : undefined,
    本机可用视频编码器: usableVideo.map((item) => `${item.id}${item.hardware ? '(硬)' : '(软)'}`),
    本机可用硬件编码器: usableVideo.filter((item) => item.hardware).map((item) => item.id),
    提示: info.hardware
      ? '硬件编码只影响「编码」这一步；合成导出的画面在渲染进程逐帧画，渲染 + 读像素 + 传帧才是主要耗时'
      : '当前是 CPU 软编。想用 GPU 需要 FFmpeg 构建里带 nvenc 且机器上有 NVIDIA 显卡与驱动'
  }
}

/**
 * 启动帧管道。
 *
 * `-f rawvideo -pix_fmt rgba` 是刻意的选择：canvas 的 `getImageData` 给的就是
 * 非预乘的 RGBA，直接喂过去零转换、零损失。换成先在渲染进程编码成 PNG/JPEG
 * 会引入一次有损/慢速压缩，而省下的 IPC 带宽并不是瓶颈。
 */
/**
 * 动效 / 贴纸自带的声音（clip.sound）文件已经不在了的那几路，去掉并记一条提醒。
 *
 * 它们是缓存目录里合成的 wav，不在素材表里，清了缓存就没了 —— 不去掉的话 ffmpeg 的 -i 打不开，整个导出失败。
 * **只管这一类**：配音、配乐这些素材缺文件时照旧让导出失败，悄悄少一路旁白比失败更糟。
 */
function dropMissingAudioInputs(plan: AudioMixPlan): AudioMixPlan {
  const missing = plan.clips.filter((clip) => clip.origin === 'clipSound' && !existsSync(clip.inputPath))
  if (!missing.length) return plan
  const gone = new Set(missing)
  mainCount('export.composite.clipSoundMissing')
  mainLog(CAT, 'warn', '动效自带声音的缓存文件不在了，跳过这几路', { 文件: missing.map((clip) => `${clip.label}：${clip.inputPath}`).slice(0, 12) })
  return {
    ...plan,
    clips: plan.clips.filter((clip) => !gone.has(clip)),
    notes: [...plan.notes, ...missing.slice(0, 6).map((clip) => `「${clip.label}」的缓存文件不在了（缓存被清理？），成品里没有它；重新打开工程会自动重新合成`)]
  }
}

export async function beginCompositeJob(request: CompositeJobStart): Promise<CompositeJobInfo> {
  const available = await ffmpegEncoderList()
  const availableNames = availableCodecNames(available)
  const settings = reconcileSettings(request.settings, availableNames)
  if (request.settings.pixelFormat === 'yuv444p' && settings.pixelFormat !== 'yuv444p') {
    throw new Error('可用编码器不支持所选的 4:4:4 色度，未导出。请改用 4:2:0 或切换编码器。')
  }
  if (request.settings.rateMode === 'constqp' && settings.rateMode !== 'constqp') {
    throw new Error('当前编码器已不可用，不能按固定量化模式导出。请重新选择编码器或码率模式。')
  }
  const encoderChoice = describeEncoderChoice(request.settings, settings, availableNames)
  mainLog(CAT, 'info', '导出编码器选型', encoderChoice)
  if (request.settings.videoCodec !== settings.videoCodec) {
    // 这条要 warn：用户选了 NVENC 却拿到软编，是「导出慢」反馈的常见真因
    mainCount('export.composite.codecDowngraded')
    mainLog(CAT, 'warn', '请求的视频编码器不可用，已自动降级', encoderChoice)
  }
  const plan = planCompositeExport(request.project, settings, request.timelineId, { endFrame: request.endFrame })
  const mixed = dropMissingAudioInputs(planAudioMix(request.project, settings, request.timelineId, plan.totalFrames))
  // 截尾时整条声音在末尾淡出（默认 1 秒，最多占成品的一半）
  const endFadeSec = Math.min(plan.totalSec / 2, Math.max(0, request.endFadeSec ?? 1))
  const audio: AudioMixPlan = plan.trimmedFrames > 0
    ? {
      ...mixed,
      endFadeSec,
      notes: [
        ...mixed.notes,
        `画面在 ${plan.totalSec.toFixed(1)} 秒结束，后面 ${(plan.trimmedFrames / plan.renderFps).toFixed(1)} 秒只有声音，已裁掉（声音在末尾 ${endFadeSec.toFixed(1)} 秒淡出）`
      ]
    }
    : mixed
  if (plan.trimmedFrames > 0) {
    mainCount('export.composite.tailTrimmed')
    mainLog(CAT, 'info', '导出截在画面结束处（裁掉只剩声音的尾巴）', {
      内容结束帧: plan.contentEndFrame,
      导出帧数: plan.totalFrames,
      裁掉秒: Number((plan.trimmedFrames / plan.renderFps).toFixed(2)),
      末尾淡出秒: audio.endFadeSec
    })
  }

  const { ffmpeg } = await resolveBinaries()
  if (!ffmpeg) {
    mainCount('export.composite.noFfmpeg')
    throw new Error('未找到 FFmpeg。已查找 库\\ffmpeg-*\\bin；请把 FFmpeg 放进 库，或设置 FFMPEG_PATH。')
  }

  const workDir = tempStampDir('kb-composite')
  await mkdir(workDir, { recursive: true })
  // Matroska rounds PTS to milliseconds. Copying that intermediate into
  // MP4/MOV bakes a 33/34 ms pattern into 30 fps output, even though the
  // raw input is CFR. Keep the ISO media time base through the final mux.
  const isoMedia = settings.container === 'mp4' || settings.container === 'mov'
  const videoPath = join(workDir, isoMedia ? 'video.mp4' : 'video.mkv')

  const videoArgs = buildVideoArgs(settings, {
    width: plan.outputWidth,
    height: plan.outputHeight,
    fps: plan.outputFps
  })
  const args = [
    '-y',
    '-f',
    'rawvideo',
    '-pixel_format',
    'rgba',
    '-video_size',
    `${plan.renderWidth}x${plan.renderHeight}`,
    '-framerate',
    String(plan.renderFps),
    '-i',
    'pipe:0',
    ...(plan.scaleFilter ? ['-vf', plan.scaleFilter] : []),
    // 渲染帧率和成品帧率不同时，ffmpeg 在这里做丢帧/补帧
    ...(plan.outputFps !== plan.renderFps ? ['-r', String(plan.outputFps)] : []),
    ...videoArgs,
    '-an',
    videoPath
  ]

  mainLog(CAT, 'info', '合成导出开始', {
    时间线: plan.timelineName,
    渲染尺寸: `${plan.renderWidth}x${plan.renderHeight}`,
    输出尺寸: `${plan.outputWidth}x${plan.outputHeight}`,
    渲染帧率: plan.renderFps,
    输出帧率: plan.outputFps,
    总帧数: plan.totalFrames,
    总时长秒: plan.totalSec,
    单帧字节: plan.frameBytes,
    预计管道字节: plan.frameBytes * plan.totalFrames,
    视频编码: settings.videoCodec,
    是否硬件编码: videoCodecInfo(settings.videoCodec).hardware ? '是 · GPU' : '否 · CPU 软编',
    缩放滤镜: plan.scaleFilter || '(不缩放)',
    声轨数: audio.clips.length,
    音频编码: settings.audioCodec,
    输出: request.outputPath,
    命令: args.join(' ')
  })

  const child = spawn(ffmpeg, args, { windowsHide: true })
  const job: Job = {
    id: `composite-${++jobSeq}`,
    plan,
    audio,
    settings,
    outputPath: request.outputPath,
    workDir,
    videoPath,
    child,
    stderrTail: [],
    framesWritten: 0,
    writeWaitMs: 0,
    exited: false,
    exitCode: null,
    canceled: false,
    startedAt: Date.now(),
    pipe: null
  }

  child.stderr.setEncoding('utf8')
  child.stderr.on('data', (chunk: string) => {
    job.stderrTail.push(chunk)
    // 只留尾部：ffmpeg 的进度行会无限增长，失败时我们只需要最后那几十行
    if (job.stderrTail.length > 80) job.stderrTail.splice(0, job.stderrTail.length - 80)
  })
  child.on('exit', (code) => {
    job.exited = true
    job.exitCode = code
    // 编码器没了：把帧管道断掉，渲染进程那头的写马上失败、停下来（不然它会一直等管道腾出地方）
    closeFramePipe(job)
    if (code !== 0 && !job.canceled) {
      // 管道中途死掉是最难查的一类：渲染侧只会看到 write 失败，原因全在 stderr 里
      mainCount('export.composite.encoderDied')
      mainError(CAT, `帧编码进程提前退出（退出码 ${code}）`, undefined, {
        已写入帧: job.framesWritten,
        总帧数: job.plan.totalFrames,
        stderr尾部: job.stderrTail.join('').slice(-2000)
      })
    }
  })
  child.on('error', (error) => {
    job.exited = true
    closeFramePipe(job)
    mainError(CAT, '帧编码进程启动失败', error, { ffmpeg })
  })
  // stdin 的 EPIPE 必须自己接住：ffmpeg 死掉后继续 write 会让主进程整个崩掉
  child.stdin.on('error', (error) => {
    mainLog(CAT, 'warn', '帧管道写入出错（通常是编码器已退出）', {
      detail: error instanceof Error ? error.message : String(error),
      已写入帧: job.framesWritten
    })
  })

  jobs.set(job.id, job)
  job.pipe = await openFramePipe(job)
  return {
    jobId: job.id,
    plan,
    audioNotes: audio.notes,
    audioTracks: audio.clips.length,
    ...(job.pipe ? { framePipe: job.pipe.path } : {})
  }
}

// ── 帧管道 ───────────────────────────────────────────────────────────

/** 管道名带 16 字节随机串：别的程序猜不到，连不上来往成品里塞帧 */
function framePipePath(): string {
  const token = randomBytes(16).toString('hex')
  return process.platform === 'win32' ? `\\\\.\\pipe\\kb-composite-${process.pid}-${token}` : join(tmpdir(), `kb-composite-${token}.sock`)
}

/**
 * 开一条帧管道。开不起来返回 null（渲染进程退回 IPC 传帧）。
 * 环境变量 KB_EXPORT_FRAME_PIPE=0 = 不开（排查「是不是管道的问题」、对比速度用）。
 */
async function openFramePipe(job: Job): Promise<FramePipe | null> {
  if (process.env.KB_EXPORT_FRAME_PIPE === '0') {
    mainLog(CAT, 'info', 'KB_EXPORT_FRAME_PIPE=0：这次不开帧管道，帧走 IPC')
    return null
  }
  const path = framePipePath()
  const server = createServer()
  const pipe: FramePipe = { path, server, socket: null, bytes: 0, closed: false, onProgress: null }
  server.maxConnections = 1
  server.on('connection', (socket) => {
    // 只认第一个连上来的；任务已经结束 / 取消了也不收
    if (pipe.socket || job.canceled || job.exited) {
      socket.destroy()
      return
    }
    pipe.socket = socket
    server.close()
    forwardFrames(job, pipe, socket)
    mainLog(CAT, 'info', '帧管道已连上（帧不走 IPC）', { 管道: path })
  })
  try {
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(path, () => {
        server.off('error', reject)
        resolve()
      })
    })
  } catch (error) {
    mainCount('export.composite.pipeOpenFailed')
    mainLog(CAT, 'warn', '帧管道开不起来，这一条退回 IPC 传帧（慢一些，结果一样）', {
      管道: path,
      detail: error instanceof Error ? error.message : String(error)
    })
    server.close()
    return null
  }
  server.on('error', (error) => mainLog(CAT, 'warn', '帧管道出错', { detail: error.message }))
  return pipe
}

/**
 * 管道 → ffmpeg 的 stdin。
 *
 * 管道一次只读出 64 KB：原样一块块转给 stdin 的话，一帧 1080p 要 127 次小写，实测 ffmpeg 那头反而成了瓶颈
 * （写入等待占六成）。所以在这里拼回整帧，一帧一次写进去（和 IPC 那条路一样）。
 *
 * 背压：stdin 里压着的超过两帧就先停读管道，等它写空（drain）再接着读。停读期间管道满了，
 * 渲染进程那头的写就不返回，内存里最多压两帧（16 MB）。
 */
function forwardFrames(job: Job, pipe: FramePipe, socket: Socket): void {
  const stdin = job.child.stdin
  const frameBytes = Math.max(1, job.plan.frameBytes)
  let frame: Buffer | null = null
  let filled = 0
  let pausedAt = 0
  const onDrain = (): void => {
    if (pausedAt) job.writeWaitMs += Date.now() - pausedAt
    pausedAt = 0
    if (!socket.destroyed) socket.resume()
  }
  socket.on('data', (chunk: Buffer) => {
    if (job.canceled || job.exited) return
    pipe.bytes += chunk.length
    let offset = 0
    while (offset < chunk.length) {
      if (!frame) frame = Buffer.allocUnsafe(frameBytes)
      const n = Math.min(frameBytes - filled, chunk.length - offset)
      chunk.copy(frame, filled, offset, offset + n)
      filled += n
      offset += n
      if (filled < frameBytes) continue
      const full = frame
      frame = null
      filled = 0
      job.framesWritten += 1
      stdin.write(full)
      logFrameProgress(job, job.framesWritten - 1)
    }
    if (!pausedAt && stdin.writableLength >= frameBytes * 2) {
      socket.pause()
      pausedAt = Date.now()
      stdin.once('drain', onDrain)
    }
    pipe.onProgress?.()
  })
  socket.on('error', (error) => {
    mainLog(CAT, 'warn', '帧管道读出错（通常是渲染进程那头断了）', { detail: error.message, 已收帧: job.framesWritten })
  })
  socket.on('close', () => {
    pipe.closed = true
    stdin.removeListener('drain', onDrain)
    pipe.onProgress?.()
  })
}

/**
 * 收尾前等帧都到齐：渲染进程报来它一共送了几帧（每帧都等到写进系统管道才算送出），
 * 主进程这边可能还有最后几帧在管道里没读完。等收到的字节数够了再关 ffmpeg 的 stdin，不然成品会少最后几帧。
 */
async function settleFramePipe(job: Job, framesSent: number | undefined): Promise<void> {
  const pipe = job.pipe
  if (!pipe) return
  const want = typeof framesSent === 'number' && framesSent > 0 ? framesSent * job.plan.frameBytes : 0
  if (pipe.socket && want > 0) {
    const ready = (): boolean => pipe.bytes >= want || pipe.closed || job.exited || job.canceled
    if (!ready()) {
      const ok = await new Promise<boolean>((resolve) => {
        const timer = setTimeout(() => {
          pipe.onProgress = null
          resolve(false)
        }, 120_000)
        pipe.onProgress = (): void => {
          if (!ready()) return
          clearTimeout(timer)
          pipe.onProgress = null
          resolve(true)
        }
      })
      if (!ok) {
        mainCount('export.composite.pipeSettleTimeout')
        mainLog(CAT, 'warn', '等最后几帧从管道过来超时，按已收到的收尾', {
          渲染进程送出: framesSent,
          主进程收到: job.framesWritten
        })
      }
    }
    const extra = pipe.bytes % job.plan.frameBytes
    if (extra) {
      // 只有渲染进程中途断开才会有半帧：没凑满的那一帧不写给 ffmpeg，直接丢掉
      mainLog(CAT, 'warn', '帧管道最后有半帧数据（渲染进程中途断开），这半帧丢掉了', { 多出字节: extra })
    }
  }
  closeFramePipe(job)
}

function closeFramePipe(job: Job): void {
  const pipe = job.pipe
  if (!pipe) return
  try {
    pipe.server.close()
  } catch {
    // 已经关了
  }
  pipe.socket?.destroy()
}

/** 帧管道进度：每 60 帧一条（两条送帧的路共用） */
function logFrameProgress(job: Job, before: number): void {
  const after = job.framesWritten
  if (Math.floor(after / 60) === Math.floor(before / 60) && after !== job.plan.totalFrames) return
  const elapsed = (Date.now() - job.startedAt) / 1000
  const waitSec = job.writeWaitMs / 1000
  const waitRatio = waitSec / Math.max(0.001, elapsed)
  mainLog(CAT, 'debug', '帧管道进度', {
    已写入: after,
    总帧数: job.plan.totalFrames,
    帧传输: job.pipe?.socket ? '系统管道' : 'IPC',
    每秒帧: Number((after / Math.max(0.001, elapsed)).toFixed(2)),
    已用秒: Number(elapsed.toFixed(1)),
    // 下面三项一起看就能定位瓶颈在哪一侧，不必再猜
    管道写入累计秒: Number(waitSec.toFixed(1)),
    管道写入占比: `${Math.round(waitRatio * 100)}%`,
    瓶颈判断:
      waitRatio > 0.5
        ? '编码器消化不过来（换硬件编码/降低画质档位会有效）'
        : '编码器不是瓶颈，时间花在渲染进程的合成与传帧上（换编码器无效）'
  })
}

/**
 * 往管道里写一帧（IPC 那条路：帧管道开不起来 / 连不上时用）。返回 false 表示编码器已经没了，调用方应当停止渲染。
 */
export async function writeCompositeFrame(jobId: string, frame: Uint8Array): Promise<boolean> {
  const job = jobs.get(jobId)
  if (!job) throw new Error(`导出任务不存在：${jobId}`)
  if (job.canceled) return false
  if (job.exited) return false
  if (frame.byteLength !== job.plan.frameBytes) {
    // 尺寸不符会让 ffmpeg 从此错行，整个后半段画面都是斜的 —— 必须当场拒绝
    mainCount('export.composite.badFrameSize')
    mainError(CAT, '帧数据长度与画布尺寸不符，已拒绝', undefined, {
      收到字节: frame.byteLength,
      期望字节: job.plan.frameBytes,
      尺寸: `${job.plan.renderWidth}x${job.plan.renderHeight}`
    })
    throw new Error(
      `帧数据长度不对：收到 ${frame.byteLength} 字节，期望 ${job.plan.frameBytes} 字节（${job.plan.renderWidth}×${job.plan.renderHeight} RGBA）`
    )
  }

  const writeStartedAt = Date.now()
  await new Promise<void>((resolve, reject) => {
    let settled = false
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      mainCount('export.composite.writeTimeout')
      reject(new Error('写入帧管道超时，编码器可能已经卡死'))
    }, FRAME_WRITE_TIMEOUT_MS)
    const done = (error?: Error | null): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (error) reject(error)
      else resolve()
    }
    const onDrain = (): void => done(null)
    // write 的回调在数据被内核接收后触发，天然形成背压：
    // ffmpeg 消化不过来时这里就不 resolve，渲染进程自然慢下来
    const ok = job.child.stdin.write(frame, (error) => {
      job.child.stdin.removeListener('drain', onDrain)
      done(error)
    })
    if (!ok) {
      // 缓冲区满了，等 drain 再算写完，避免把几 GB 帧数据堆在 Node 的缓冲里。
      // 两条路谁先到算谁的，另一条要摘掉 —— 不摘的话 ffmpeg 卡死时会永久留一个监听
      job.child.stdin.once('drain', onDrain)
    }
  })

  job.framesWritten += 1
  job.writeWaitMs += Date.now() - writeStartedAt
  logFrameProgress(job, job.framesWritten - 1)
  return true
}

/** 关掉 stdin 并等编码器收尾。 */
async function closeVideoStream(job: Job): Promise<void> {
  await new Promise<void>((resolve) => {
    if (job.exited) {
      resolve()
      return
    }
    // 编码器可能还在写文件尾（moov 原子、索引），给足时间
    const timer = setTimeout(() => {
      mainCount('export.composite.finishTimeout')
      mainLog(CAT, 'warn', '等待编码器收尾超时，强制结束', { 已写入帧: job.framesWritten })
      job.child.kill('SIGKILL')
      resolve()
    }, 10 * 60 * 1000)
    job.child.once('exit', () => {
      clearTimeout(timer)
      resolve()
    })
    job.child.stdin.end()
  })
}

/**
 * 混出一条音轨。
 *
 * 没有任何声音时返回 null —— 调用方会走「纯视频」的封装路径，
 * 而不是塞一条空音轨（那会让某些播放器显示一条 0 通道的音频流）。
 */
async function renderAudioTrack(job: Job, onLog?: (line: string) => void): Promise<string | null> {
  let mix = buildAudioMixArgs(job.audio)
  if (mix && job.settings.audioCodec !== 'none') {
    /**
     * 几百路声音一条命令放不下（Windows 命令行上限 32767 字符，超了 spawn ENAMETOOLONG）：
     * 按时间先后分组，每组先混成一条 32 位浮点 WAV（不限幅），再把这几条当普通片段混一次（见 splitAudioMixPlan）。
     */
    const groups = splitAudioMixPlan(job.audio)
    if (groups) {
      mainLog(CAT, 'info', '声音太多，分组混音', { 声轨数: job.audio.clips.length, 组数: groups.length })
      mainCount('export.composite.audioMixSplit')
      const parts: Array<{ path: string; startSec: number; durationSec: number }> = []
      for (let i = 0; i < groups.length; i++) {
        const g = groups[i]
        const part = buildAudioMixArgs(g.plan, { master: false })
        if (!part) continue
        const out = join(job.workDir, `mix-part-${i + 1}.wav`)
        await mainSpan(
          'export:audioMixPart',
          () => runFfmpeg(['-y', ...part.inputs, '-filter_complex', part.filterComplex, '-map', part.outLabel, '-c:a', 'pcm_f32le', '-rf64', 'auto', out], onLog, { 阶段: `分组混音 ${i + 1}/${groups.length}`, 输出: out }),
          { slowMs: 600_000, data: { 组: i + 1, 声轨数: g.plan.clips.length } }
        )
        if (!existsSync(out)) throw new Error(`分组混音第 ${i + 1}/${groups.length} 组没有产出文件`)
        parts.push({ path: out, startSec: g.startSec, durationSec: g.plan.totalSec })
      }
      mix = buildAudioMixArgs(mergeAudioMixParts(job.audio, parts))
    }
  }
  if (!mix) {
    mainLog(CAT, 'info', '这条时间线没有音频，成品将是无声的', {})
    return null
  }
  if (job.settings.audioCodec === 'none') {
    mainLog(CAT, 'info', '导出设置选了「不含音频」，跳过混音', {})
    return null
  }
  // AAC has a priming packet and an often partial final packet. Preserve
  // both and their sample-rate time base through the stream-copy mux.
  const audioPath = join(job.workDir, job.settings.audioCodec === 'aac' ? 'audio.m4a' : 'audio.mka')
  const target = job.settings.loudnessTarget ?? null
  /**
   * 要做响度标准化时，混音先落成一条 32 位浮点 WAV（不压缩、不削波），
   * 测完整条的积分响度再统一调增益 —— 响度是整条节目的统计量，边混边调做不准。
   * 98 秒的片子约 37MB，在临时目录里，收尾一起删。
   */
  const mixPath = target !== null ? join(job.workDir, 'mix.wav') : audioPath
  const args = [
    '-y',
    ...mix.inputs,
    '-filter_complex',
    mix.filterComplex,
    '-map',
    mix.outLabel,
    // rf64 auto：超过 4GB（约 3 小时立体声浮点）时自动换 RF64 头，普通长度还是标准 WAV
    ...(target !== null ? ['-c:a', 'pcm_f32le', '-rf64', 'auto'] : buildAudioArgs(job.settings)),
    mixPath
  ]
  mainLog(CAT, 'info', '开始混音', {
    声轨数: job.audio.clips.length,
    总长秒: job.audio.totalSec,
    输入数: mix.inputs.filter((item) => item === '-i').length,
    响度目标: target === null ? '不标准化' : `${target} LUFS / ${job.settings.truePeakDb} dBTP`,
    // filter_complex 可以很长，截断记录；完整命令在失败时由 runFfmpeg 记
    滤镜图长度: mix.filterComplex.length,
    滤镜图开头: mix.filterComplex.slice(0, 600)
  })
  await mainSpan('export:audioMix', () => runFfmpeg(args, onLog, { 阶段: '混音', 输出: mixPath }), {
    slowMs: 600_000,
    data: { 声轨数: job.audio.clips.length }
  })
  if (!existsSync(mixPath)) {
    mainCount('export.composite.audioMissing')
    mainError(CAT, '混音没有产出文件，成品会是无声的', undefined, { audioPath: mixPath })
    return null
  }
  if (target !== null) {
    try {
      job.loudness = await normalizeLoudness(job, mixPath, audioPath, target)
    } catch (error) {
      /**
       * 标准化失败不能让整次导出失败（画面已经编码了几分钟）：退回不标准化的混音，
       * 并且写进 notes —— 不写的话用户拿到的是一条比预期小声的成品却不知道为什么。
       */
      mainCount('export.composite.loudnessFailed')
      mainError(CAT, '响度标准化失败，退回原始混音', error, { mixPath })
      job.audio.notes.push('响度标准化失败，成品用的是未标准化的混音（音量可能偏小），详情见日志')
      await runFfmpeg(['-y', '-i', mixPath, ...buildAudioArgs(job.settings), audioPath], onLog, { 阶段: '混音编码（未标准化）', 输出: audioPath })
    }
    if (!existsSync(audioPath)) {
      mainCount('export.composite.audioMissing')
      mainError(CAT, '响度处理后没有音频文件，成品会是无声的', undefined, { audioPath })
      return null
    }
  }
  mainLog(CAT, 'info', '混音完成', { audioPath, 大小MB: fileSizeMB(audioPath), 响度: job.loudness?.summary })
  return audioPath
}

/** loudnorm 第一遍（print_format=json）报的整条统计量 */
type LoudnessStats = { i: number; tp: number; lra: number }

export type LoudnessResult = {
  targetLufs: number
  /** 原始混音的积分响度 / 真峰值 */
  inputLufs: number
  inputTruePeak: number
  /** 成品（编码后）实测 */
  outputLufs: number
  outputTruePeak: number
  gainDb: number
  limited: boolean
  /** 给人看的一行 */
  summary: string
}

/** 从 loudnorm 的 stderr 里取 JSON。整条静音时 input_i 是 "-inf"，返回 null */
export function parseLoudnormJson(stderr: string): LoudnessStats | null {
  const start = stderr.lastIndexOf('{')
  const end = stderr.lastIndexOf('}')
  if (start < 0 || end < start) return null
  try {
    const raw = JSON.parse(stderr.slice(start, end + 1)) as Record<string, string>
    const stats = { i: Number(raw.input_i), tp: Number(raw.input_tp), lra: Number(raw.input_lra) }
    return Number.isFinite(stats.i) && Number.isFinite(stats.tp) ? stats : null
  } catch {
    return null
  }
}

/** 测一条音频的积分响度和真峰值（ITU-R BS.1770，loudnorm 内部 4 倍过采样测峰） */
async function measureLoudness(path: string, stage: string): Promise<LoudnessStats | null> {
  let stderr = ''
  await runFfmpeg(
    ['-hide_banner', '-nostats', '-i', path, '-map', '0:a:0', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'],
    (text) => {
      // 只留尾巴：JSON 在最后，长片子前面的日志没用
      stderr = (stderr + text).slice(-8000)
    },
    { 阶段: stage, 输入: basename(path) }
  )
  return parseLoudnormJson(stderr)
}

const fmt = (value: number): string => `${value > 0 ? '+' : ''}${value.toFixed(1)}`

/**
 * 两遍式响度标准化：测 → 整体增益 + 过采样限幅 → 编码 → 复测（偏差大再修一次）。
 *
 * 不用 loudnorm 的「动态模式」：口播素材的峰值余量通常不够让它走线性模式
 * （-23 LUFS 拉到 -14 要 +9 dB，峰值早就过 0 了），一退回动态模式它就变成一台 AGC，
 * 句与句之间、配乐的间隙会被「泵」起来。这里改成：
 * - **整体增益**一次到位（动态范围、人声和配乐的比例都不变）；
 * - 增益后超过峰值上限的那些瞬态，交给 4 倍过采样的 `alimiter` 压住（过采样 = 按真峰值算，
 *   不只看采样点）；限幅只削极少数峰，听感透明；
 * - 有损编码（AAC）会让峰值再冒出 0.3–1 dB，所以内部上限比设置再低 0.5 dB，编码后复测确认。
 */
async function normalizeLoudness(job: Job, mixPath: string, audioPath: string, target: number): Promise<LoudnessResult | undefined> {
  const settings = job.settings
  const input = await measureLoudness(mixPath, '响度测量')
  const encodePlain = (): Promise<void> =>
    runFfmpeg(['-y', '-i', mixPath, ...buildAudioArgs(settings), audioPath], undefined, { 阶段: '混音编码', 输出: audioPath })
  if (!input || input.i < -60) {
    mainLog(CAT, 'info', '混音几乎无声，跳过响度标准化', { 积分响度: input?.i ?? '-inf' })
    await encodePlain()
    return undefined
  }
  const sampleRate = audioCodecInfo(settings.audioCodec).fixedSampleRate ?? settings.audioSampleRate
  const lossy = audioCodecInfo(settings.audioCodec).hasBitrate
  const ceiling = settings.truePeakDb
  // 增益上限 +24 dB：再往上抬的多半是底噪 / 环境声，不是该被拉到 -14 的节目
  let gainDb = Math.max(-30, Math.min(24, target - input.i))
  let limitDb = ceiling - (lossy ? 0.5 : 0.1)
  let limited = false
  let output: LoudnessStats | null = null
  for (let attempt = 0; attempt < 2; attempt += 1) {
    limited = input.tp + gainDb > limitDb
    const chain = [`volume=${gainDb.toFixed(2)}dB`]
    if (limited) {
      // alimiter 的 limit 是线性幅度；latency=1 补偿前瞻延迟，不然整条声音晚 5ms
      const linear = Math.max(0.0625, Math.min(1, 10 ** (limitDb / 20)))
      chain.push(`aresample=${sampleRate * 4}`, `alimiter=limit=${linear.toFixed(5)}:level=0:attack=5:release=100:latency=1`, `aresample=${sampleRate}`)
    }
    await runFfmpeg(['-y', '-i', mixPath, '-af', chain.join(','), ...buildAudioArgs(settings), audioPath], undefined, {
      阶段: attempt ? '响度标准化（修正）' : '响度标准化',
      输出: audioPath
    })
    output = await measureLoudness(audioPath, '响度复测')
    if (!output) break
    const loudnessOff = target - output.i
    const peakOver = output.tp - ceiling
    // 限幅会吃掉一点响度（实测 +9 dB 时约 0.4 LU）、编码会让峰值冒头：偏差在 ±0.25 LU、峰值不超 0.2 dB 就算达标
    if (Math.abs(loudnessOff) <= 0.25 && peakOver <= 0.2) break
    if (attempt === 0) {
      gainDb = Math.max(-30, Math.min(24, gainDb + loudnessOff))
      if (peakOver > 0.2) limitDb -= peakOver + 0.1
    }
  }
  const summary = output
    ? `成品响度 ${output.i.toFixed(1)} LUFS、真峰值 ${output.tp.toFixed(1)} dBTP（目标 ${target} LUFS / ${ceiling} dBTP；原混音 ${input.i.toFixed(1)} LUFS，整体 ${fmt(gainDb)} dB${limited ? '，峰值经限幅' : ''}）`
    : `已按 ${fmt(gainDb)} dB 调到约 ${target} LUFS（复测失败，没拿到成品读数）`
  mainLog(CAT, 'info', '响度标准化完成', {
    目标: target,
    原响度: input.i,
    原真峰值: input.tp,
    原响度范围: input.lra,
    增益dB: Number(gainDb.toFixed(2)),
    限幅: limited,
    成品响度: output?.i,
    成品真峰值: output?.tp
  })
  if (output && (Math.abs(target - output.i) > 1 || output.tp > ceiling + 0.5)) {
    job.audio.notes.push(`响度没完全达标：${summary}`)
  }
  return {
    targetLufs: target,
    inputLufs: input.i,
    inputTruePeak: input.tp,
    outputLufs: output?.i ?? Number.NaN,
    outputTruePeak: output?.tp ?? Number.NaN,
    gainDb,
    limited,
    summary
  }
}

/** 视频 + 音频合流成最终文件。视频走 `-c copy`，不二次编码。 */
async function muxFinal(job: Job, audioPath: string | null, onLog?: (line: string) => void): Promise<void> {
  const args = [
    '-y',
    '-i',
    job.videoPath,
    // 画面已按 totalFrames 完整送入编码器。仅限制音轨的输入时长，不能用 -shortest
    // 再裁已编码的画面。B 帧按解码顺序写入，14.4 秒样片最后一个包实际是 F429。
    ...(audioPath ? ['-t', String(job.plan.totalFrames / job.plan.renderFps), '-i', audioPath] : []),
    '-map',
    '0:v:0',
    ...(audioPath ? ['-map', '1:a:0'] : []),
    '-c:v',
    'copy',
    ...(audioPath ? ['-c:a', 'copy'] : ['-an']),
    ...(job.settings.container === 'mp4' || job.settings.container === 'mov'
      ? ['-movflags', '+faststart']
      : []),
    job.outputPath
  ]
  mainLog(CAT, 'info', '开始合流', { 视频: basename(job.videoPath), 音频: audioPath ? basename(audioPath) : '(无)' })
  await mainSpan('export:mux', () => runFfmpeg(args, onLog, { 阶段: '合流', 输出: job.outputPath }), {
    slowMs: 300_000
  })
}

export type CompositeFinishResult = {
  outputPath: string
  framesWritten: number
  sizeMB?: number
  audioTracks: number
  notes: string[]
  /** 响度标准化结果的一行说明（没做标准化时没有这一项） */
  loudness?: string
}

/**
 * 收尾：等帧都到齐 → 关管道 → 混音 → 合流 → 清理临时目录。
 * framesSent = 渲染进程从帧管道一共送出了几帧（走 IPC 时不给：IPC 每帧都是写完才返回的，不用等）。
 */
export async function finishCompositeJob(
  jobId: string,
  onLog?: (line: string) => void,
  framesSent?: number
): Promise<CompositeFinishResult> {
  const job = jobs.get(jobId)
  if (!job) throw new Error(`导出任务不存在：${jobId}`)
  try {
    return await mainSpan(
      'export:composite-finish',
      async () => {
        await settleFramePipe(job, framesSent)
        await closeVideoStream(job)
        if (job.exitCode !== 0) {
          const tail = job.stderrTail.join('').slice(-1200)
          throw new Error(
            `画面编码失败（退出码 ${job.exitCode}）。已写入 ${job.framesWritten}/${job.plan.totalFrames} 帧。${tail ? `原因：${tail.split('\n').filter(Boolean).slice(-3).join(' / ')}` : ''}`
          )
        }
        if (!existsSync(job.videoPath)) {
          throw new Error('画面编码没有产出文件，详情见日志')
        }
        const videoSec = (Date.now() - job.startedAt) / 1000
        mainLog(CAT, 'info', '画面编码完成', {
          帧数: job.framesWritten,
          大小MB: fileSizeMB(job.videoPath),
          耗时秒: Number(videoSec.toFixed(1)),
          平均每秒帧: Number((job.framesWritten / Math.max(0.001, videoSec)).toFixed(2)),
          视频编码: job.settings.videoCodec,
          是否硬件编码: videoCodecInfo(job.settings.videoCodec).hardware ? '是 · GPU' : '否 · CPU 软编',
          管道写入累计秒: Number((job.writeWaitMs / 1000).toFixed(1)),
          管道写入占比: `${Math.round((job.writeWaitMs / 1000 / Math.max(0.001, videoSec)) * 100)}%`,
          帧传输: job.pipe?.socket ? '系统管道' : 'IPC'
        })
        if (job.framesWritten < job.plan.totalFrames) {
          // An encoder may return zero after its input stream breaks. Never mux,
          // replace a previous good file, or report successful completion for a short job.
          mainCount('export.composite.shortRender')
          const missing = job.plan.totalFrames - job.framesWritten
          const secs = (missing / Math.max(1, job.plan.renderFps)).toFixed(1)
          mainLog(CAT, 'warn', '渲染的帧数少于计划，成品会短一截', {
            已写入: job.framesWritten,
            计划: job.plan.totalFrames,
            缺少秒: secs
          })
          throw new Error(`画面写入中断，仅收到 ${job.framesWritten}/${job.plan.totalFrames} 帧，缺少约 ${secs} 秒。已停止合成，请重试导出。`)
        }
        const audioPath = await renderAudioTrack(job, onLog)
        await muxFinal(job, audioPath, onLog)
        const sizeMB = fileSizeMB(job.outputPath)
        mainLog(CAT, 'info', '合成导出完成', {
          输出: job.outputPath,
          大小MB: sizeMB,
          帧数: job.framesWritten,
          声轨数: job.audio.clips.length,
          总耗时秒: Number(((Date.now() - job.startedAt) / 1000).toFixed(1))
        })
        return {
          outputPath: job.outputPath,
          framesWritten: job.framesWritten,
          sizeMB,
          audioTracks: job.audio.clips.length,
          notes: job.audio.notes,
          loudness: job.loudness?.summary
        }
      },
      { slowMs: 1_800_000, data: { 输出: basename(job.outputPath) } }
    )
  } finally {
    jobs.delete(jobId)
    closeFramePipe(job)
    try {
      await rm(job.workDir, { recursive: true, force: true })
      mainLog(CAT, 'debug', '临时目录已清理', { workDir: job.workDir })
    } catch (error) {
      // 清理失败会一直占磁盘（中间视频可能有几 GB），不能静默
      mainCount('export.composite.tmpCleanupFailed')
      mainError(CAT, '临时目录清理失败，磁盘上会残留中间文件', error, { workDir: job.workDir })
    }
  }
}

/** 等子进程真正退出（最多等 wait 毫秒）。Windows 上不等就删目录会撞 EBUSY。 */
function waitForExit(job: Job, waitMs: number): Promise<void> {
  if (job.exited) return Promise.resolve()
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, waitMs)
    job.child.once('exit', () => {
      clearTimeout(timer)
      resolve()
    })
  })
}

/** 取消：杀掉编码器、删临时文件。已经写出的成品不动（可能还没生成）。 */
export async function cancelCompositeJob(jobId: string): Promise<void> {
  const job = jobs.get(jobId)
  if (!job) return
  job.canceled = true
  mainLog(CAT, 'info', '用户取消了合成导出', {
    已写入帧: job.framesWritten,
    总帧数: job.plan.totalFrames
  })
  closeFramePipe(job)
  try {
    job.child.stdin.destroy()
  } catch {
    // 已经关了就算了
  }
  if (!job.exited) job.child.kill('SIGKILL')
  jobs.delete(jobId)
  /**
   * 必须等进程真的退出再删目录。
   *
   * Windows 不允许删除还被进程持有句柄的文件 —— kill 之后立刻 rm 会撞 EBUSY，
   * 于是几 GB 的中间视频留在临时目录里，而错误还被我们自己 catch 掉了，
   * 表现为「取消导出后磁盘莫名少了几个 G」。
   */
  await waitForExit(job, 5000)
  try {
    await rm(job.workDir, { recursive: true, force: true })
    mainLog(CAT, 'debug', '取消后已清理临时目录', { workDir: job.workDir })
  } catch (error) {
    mainCount('export.composite.cancelCleanupFailed')
    mainError(CAT, '取消后清理临时目录失败，磁盘上会残留中间文件', error, { workDir: job.workDir })
  }
}

/**
 * 进程退出前把还开着的任务都收干净。
 *
 * 两件事都要做：ffmpeg 是独立进程，不 kill 它会变成孤儿继续烧 CPU 和磁盘；
 * 而临时目录里躺着的中间视频可能有好几 GB，退出时不删就永远留在 %TEMP% 里
 * （这也恰恰是最该清的时刻 —— 之后没人会再记得这个目录）。
 *
 * 这里只能用同步 API：`before-quit` / `window-all-closed` 不等异步回调。
 */
export function disposeCompositeJobs(): void {
  if (!jobs.size) return
  mainLog(CAT, 'warn', '退出时仍有未完成的合成导出，已强制结束', { 数量: jobs.size })
  for (const job of jobs.values()) {
    job.canceled = true
    closeFramePipe(job)
    try {
      job.child.kill('SIGKILL')
    } catch {
      // 尽力而为
    }
    try {
      rmSync(job.workDir, { recursive: true, force: true })
    } catch (error) {
      // 句柄可能还没释放（刚 kill），删不掉就留给下次启动的清扫
      mainLog(CAT, 'warn', '退出时清理临时目录失败，留给下次启动清扫', {
        workDir: job.workDir,
        detail: error instanceof Error ? error.message : String(error)
      })
    }
  }
  jobs.clear()
}

/**
 * 启动时清扫上次留下的合成导出临时目录。
 *
 * 强杀（任务管理器结束进程、断电）不会走 before-quit，所以一定会有漏网的。
 * 这些目录里是中间视频，单个可以有好几 GB，攒几次就很显眼了。
 */
export function sweepCompositeTemp(): void {
  const root = tmpdir()
  let names: string[]
  try {
    names = readdirSync(root)
  } catch {
    return
  }
  let removed = 0
  for (const name of names) {
    if (!name.startsWith('kb-composite-')) continue
    const dir = join(root, name)
    try {
      rmSync(dir, { recursive: true, force: true })
      removed += 1
    } catch {
      // 可能是另一个实例正在用，跳过
    }
  }
  if (removed) {
    mainLog(CAT, 'info', '已清扫上次残留的合成导出临时目录', { 数量: removed })
  }
}
