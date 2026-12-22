import { existsSync, readdirSync } from 'node:fs'
import { access } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import type { ChildProcess } from 'node:child_process'
import { mainCount, mainError, mainLog, mainSpan, registerDiagnosticsSection } from './fileLog'
import { runLogged } from './runLog'
import { frameTimeAt, frameTimeIndex } from './frameTimeIndex'
import { resolveLibRoot } from './localRuntime'

function envCandidates(base: 'ffmpeg' | 'ffprobe'): string[] {
  return base === 'ffmpeg'
    ? [process.env.FFMPEG_PATH, process.env.FFMPEG_BINARY].filter((item): item is string => Boolean(item))
    : [process.env.FFPROBE_PATH].filter((item): item is string => Boolean(item))
}

function pathCandidates(base: 'ffmpeg' | 'ffprobe'): string[] {
  const exe = exeName(base)
  return [
    base,
    `C:\\ffmpeg\\bin\\${exe}`,
    `C:\\Program Files\\ffmpeg\\bin\\${exe}`,
    `${homedir()}\\ffmpeg\\bin\\${exe}`
  ]
}

const IS_WIN = process.platform === 'win32'

function exeName(base: 'ffmpeg' | 'ffprobe'): string {
  return IS_WIN ? `${base}.exe` : base
}

/**
 * 库目录里优先用哪个 FFmpeg 构建。
 *
 * ⚠️ 不要随手换成 master/nightly 构建，会把硬件编码弄坏。
 *
 * 原因：NVENC 的头文件（nv-codec-headers）和显卡驱动是死锁关系 ——
 * 头文件版本 N 要求驱动 ≥ 某个版本，低了就**运行期**拒绝打开编码器，
 * 编译期看不出来（`-encoders` 照样列出 h264_nvenc）。
 *
 * 实测（RTX 4070 SUPER，驱动 595.79，NVENC API 13.0）：
 *   - master N-126482 / N-125773 → 按 13.1 头文件编译，要求驱动 ≥ 610 → h264_nvenc、hevc_nvenc 全部打不开，
 *     报 "Driver does not support the required nvenc API version. Required: 13.1 Found: 13.0"，导出静默退软编（慢很多）
 *   - n8.1.2 → 按 13.0 头文件编译，只要驱动 ≥ 570 → 两个 nvenc 都正常
 *   - FFmpeg 9.0 同样是 13.1 头文件，也不能用
 *
 * 所以这里钉在 8.1 分支。等驱动普遍到 610+ 再往上走，换之前**必须真编一段**验证：
 *   ffmpeg -f lavfi -i testsrc=duration=1 -c:v h264_nvenc out.mp4
 * 只看 `-encoders` 有没有列出来是没用的。
 *
 * 选 lgpl 而不是 gpl 构建是许可证要求（不含 x264/x265），换的时候别选成 full/gpl 包。
 */
const PREFERRED_FFMPEG_DIRS = [
  // 当前选用：FFmpeg 8.1 分支，LGPLv3，nvenc 在 13.0 驱动上可用
  'ffmpeg-n8.1-latest-win64-lgpl-shared-8.1',
  // 下面两个是历史遗留的 master 构建，nvenc 在本机驱动上打不开，只作为「有总比没有好」的兜底
  'ffmpeg-master-latest-win64-lgpl-shared',
  'ffmpeg-master-latest-win64-lgpl'
]

function libBinCandidates(base: 'ffmpeg' | 'ffprobe'): string[] {
  const root = resolveLibRoot()
  const exe = exeName(base)
  const out: string[] = []
  if (existsSync(root)) {
    const direct = PREFERRED_FFMPEG_DIRS.map((name) => join(root, name, 'bin', exe))
    out.push(...direct)
    try {
      for (const name of readdirSync(root)) {
        if (!/^ffmpeg/i.test(name)) continue
        out.push(join(root, name, 'bin', exe))
        out.push(join(root, name, exe))
      }
    } catch (error) {
      // 库目录读不了是「找不到 FFmpeg」的常见原因之一（权限/盘没挂上），不能静默
      mainError('ffmpeg:resolve', '库目录不可读，跳过其中的 FFmpeg 候选', error, { root })
    }
  } else {
    mainLog('ffmpeg:resolve', 'warn', '库目录不存在，只能靠 PATH / 环境变量找 FFmpeg', { root })
  }
  return out
}

export type BinaryPaths = {
  ffmpeg: string | null
  ffprobe: string | null
}

let cached: BinaryPaths | null = null
/** 上一次解析的详细过程，供诊断报告展示「到底找过哪些路径」。 */
let lastResolveTrace: string[] = []

async function exists(filePath: string): Promise<boolean> {
  if (filePath === 'ffmpeg' || filePath === 'ffprobe') return true
  try {
    await access(filePath)
    return true
  } catch {
    return false
  }
}

/**
 * 依次试候选路径，返回第一个能跑起来的。
 * 每个候选的结果都记进 trace —— 用户报「未找到 FFmpeg」时，
 * 光一句「没找到」没用，必须知道找过哪些路径、各自为什么被否。
 */
async function firstWorking(
  label: string,
  candidates: string[],
  versionFlag = '-version'
): Promise<string | null> {
  for (const candidate of candidates) {
    if (!(await exists(candidate))) {
      lastResolveTrace.push(`${label} 跳过（文件不存在）：${candidate}`)
      continue
    }
    const result = await runLogged(`ffmpeg:probe:${label}`, candidate, [versionFlag], {
      timeoutMs: 15_000,
      slowMs: 5000,
      // -version 探测失败是正常流程（候选就是拿来试错的），不该记成 error
      failOnNonZero: false
    })
    if (result.spawnError) {
      lastResolveTrace.push(`${label} 启不动（${result.spawnError}）：${candidate}`)
      continue
    }
    const banner = `${result.stdout}${result.stderr}`
    const looksRight =
      result.code === 0 ||
      banner.includes('ffmpeg') ||
      banner.includes('ffprobe')
    if (looksRight) {
      const version = /(?:ffmpeg|ffprobe) version (\S+)/i.exec(banner)?.[1] ?? '未知'
      lastResolveTrace.push(`${label} 采用：${candidate}（版本 ${version}）`)
      mainLog('ffmpeg:resolve', 'info', `${label} 可用`, {
        path: candidate,
        version,
        ms: result.ms
      })
      return candidate
    }
    lastResolveTrace.push(
      `${label} 退出码 ${result.code} 且输出里没有版本号，判为不可用：${candidate}`
    )
  }
  return null
}

function candidatesFor(base: 'ffmpeg' | 'ffprobe'): string[] {
  return [...envCandidates(base), ...libBinCandidates(base), ...pathCandidates(base)]
}

export async function resolveBinaries(force = false): Promise<BinaryPaths> {
  if (cached && !force) return cached
  return mainSpan(
    'ffmpeg:resolveBinaries',
    async () => {
      lastResolveTrace = [`解析时间 ${new Date().toISOString()}${force ? '（强制重解析）' : ''}`]
      const ffmpegCandidates = candidatesFor('ffmpeg')
      mainLog('ffmpeg:resolve', 'debug', '开始解析 ffmpeg', {
        候选数: ffmpegCandidates.length,
        库根: resolveLibRoot(),
        FFMPEG_PATH: process.env.FFMPEG_PATH ?? ''
      })
      const ffmpeg = await firstWorking('ffmpeg', ffmpegCandidates)
      const inferredProbe = ffmpeg
        ? ffmpeg.replace(/ffmpeg(\.exe)?$/i, (_m, ext) => `ffprobe${ext ?? ''}`)
        : null
      const probeList = candidatesFor('ffprobe')
      if (inferredProbe && inferredProbe !== ffmpeg) {
        lastResolveTrace.push(`ffprobe 优先试 ffmpeg 同目录：${inferredProbe}`)
      }
      const ffprobe = await firstWorking(
        'ffprobe',
        inferredProbe && inferredProbe !== ffmpeg ? [inferredProbe, ...probeList] : probeList
      )
      cached = { ffmpeg, ffprobe }
      if (!ffmpeg) {
        mainCount('ffmpeg.resolve.missing')
        mainError('ffmpeg:resolve', '未找到可用的 ffmpeg —— 导入与导出都会失败', undefined, {
          试过的路径数: ffmpegCandidates.length,
          过程: lastResolveTrace.slice(0, 24)
        })
      }
      if (!ffprobe) {
        mainCount('ffprobe.resolve.missing')
        mainError('ffmpeg:resolve', '未找到可用的 ffprobe —— 素材时长/分辨率读不出来', undefined, {
          过程: lastResolveTrace.slice(-16)
        })
      }
      mainLog('ffmpeg:resolve', 'info', '解析完成', { ffmpeg, ffprobe })
      return cached
    },
    { slowMs: 8000 }
  )
}

/** 静态图片：只有一帧，不能做输入级 seek */
const STILL_IMAGE_EXT = /\.(jpe?g|png|webp|bmp|tiff?|avif|heic|heif)$/i

export async function extractJpegFrame(
  filePath: string,
  timestampSec: number,
  outPath: string,
  width = 720
): Promise<void> {
  mainLog('ffmpeg:frame', 'debug', '抽一帧 JPEG', {
    src: basename(filePath),
    at: Number(timestampSec.toFixed(3)),
    out: basename(outPath)
  })
  const scale = `scale=${Math.max(64, Math.round(width))}:-2`
  /**
   * 静态图片不能带 `-ss`（哪怕是 0）。
   *
   * 实测随包的 FFmpeg 8.1 对 `-ss 0.000 -i 照片.jpg -frames:v 1` 退出码 0 却不产出文件
   * （"No filtered frames for output stream"）：图片解复用器只有一帧，输入级 seek 把它跳过去了。
   * 日志里一次 inspect_assets 看 18 张照片，18 张全部「抽帧没有产出文件」，0.6 秒全军覆没。
   * 视频在 0 秒处也不需要 seek，一并省掉。
   */
  const still = STILL_IMAGE_EXT.test(filePath)
  const at = Math.max(0, timestampSec)
  const seek = still || at < 0.0005 ? [] : ['-ss', at.toFixed(3)]
  await runFfmpeg(
    ['-y', ...seek, '-i', filePath, '-frames:v', '1', '-vf', scale, '-q:v', '4', outPath],
    undefined,
    { tag: 'extractJpegFrame', src: filePath, at: timestampSec }
  )
  if (!existsSync(outPath) && seek.length) {
    /**
     * 输入级 seek 偶尔会跳过头（最后一个关键帧之后、可变帧率素材的末尾）：
     * 换成输出级 seek（先解码再丢帧，慢一些但一定落在真实存在的帧上）再试一次。
     */
    mainLog('ffmpeg:frame', 'warn', '输入级 seek 没出帧，换输出级 seek 重试', { src: basename(filePath), at })
    await runFfmpeg(
      ['-y', '-i', filePath, '-ss', at.toFixed(3), '-frames:v', '1', '-vf', scale, '-q:v', '4', outPath],
      undefined,
      { tag: 'extractJpegFrame.retry', src: filePath, at: timestampSec }
    )
  }
  if (!existsSync(outPath)) {
    // ffmpeg 退出码 0 但没产出文件是真实存在的情况（滤镜把帧丢了 / 路径不可写）
    mainError('ffmpeg:frame', 'ffmpeg 报成功但输出文件不存在', undefined, {
      out: outPath,
      src: filePath,
      at: timestampSec
    })
    throw new Error(`抽帧没有产出文件：${outPath}`)
  }
}

/** 读一条视频的原生帧率。按帧号挑帧必须先知道它。 */
async function nativeFps(filePath: string): Promise<number> {
  const raw = (await runFfprobeJson(filePath)) as {
    streams?: Array<{ codec_type?: string; avg_frame_rate?: string; r_frame_rate?: string }>
  }
  const video = (raw.streams ?? []).find((item) => item.codec_type === 'video')
  for (const rate of [video?.avg_frame_rate, video?.r_frame_rate]) {
    const [num, den] = (rate ?? '').split('/').map(Number)
    const fps = num && den ? num / den : num
    if (Number.isFinite(fps) && fps > 0) return fps
  }
  // 探不出来就按 25 走：只影响挑帧的疏密，时间戳仍然是从 showinfo 读的真值
  mainLog('ffmpeg:frame', 'warn', '探不出原生帧率，按 25fps 估算挑帧间隔', { src: basename(filePath) })
  return 25
}

/**
 * 按固定间隔连续抽帧，**一次 ffmpeg 调用出整个序列**。
 *
 * ## 为什么不逐帧起进程
 *
 * `extractJpegFrame` 一次起一个 ffmpeg 进程，每次重新打开文件、重建解码器、seek。
 * 给一个片段抽三帧没问题，但长镜头按 1 秒 1 帧算，10 分钟就是 600 个进程。
 * 实测同样 10 张：一次调用 82ms，逐帧起进程 681ms —— 8 倍，而且进程开销是线性的。
 *
 * ## 为什么用 select 按帧号挑，而不是 fps 滤镜
 *
 * 一开始用的是 `-ss 0.5 -vf fps=1`，实测错在两处（造了一段每帧烧进当前时间戳的
 * 测试片，抽完拼联络图肉眼核对）：
 *
 * 1. `-ss` 放在 `-i` 前是输入级 seek，**按关键帧跳**。测试片关键帧间隔 0.48 秒，
 *    传 0.5 实际跳到了 0.96，而且偏移量随素材的关键帧间隔变，不可预测。
 * 2. 更要紧的是 **`fps` 滤镜会重写输出 PTS**（改成 n/fps），于是「这一帧到底来自
 *    源的哪个时刻」这个信息在输出里就丢了。而我们报给模型和用户的切点时间戳
 *    必须是源的真实时刻 —— 差半秒，用户照着切就切错了。
 *
 * 现在的做法：先 ffprobe 拿原生帧率，把「每隔几秒」换算成「每隔几帧」，
 * 用 `select` 按帧号周期挑（`select` 不改 PTS），再用 `showinfo` 把每张的真实
 * `pts_time` 打到 stderr 里读回来。时间戳因此是**测出来的，不是算出来的**。
 *
 * `startSec` 用来取「每秒的中间帧」：传 0.5 配合 `everySec=1`，挑的就是
 * 0.48 / 1.48 / 2.48…（25fps 下最接近半秒的那一帧）。镜头切换点常常压在整秒
 * 附近，取中间帧更能代表这一秒的内容。
 *
 * @returns 产出的文件路径与**真实**时间戳，按时间顺序
 */
export async function extractJpegSequence(
  filePath: string,
  outDir: string,
  options: { everySec: number; startSec?: number; width?: number; maxFrames?: number }
): Promise<Array<{ path: string; timestampSec: number }>> {
  const everySec = Math.max(0.05, options.everySec)
  const startSec = Math.max(0, options.startSec ?? 0)
  const width = Math.max(64, Math.round(options.width ?? 720))
  const fps = await nativeFps(filePath)
  const step = Math.max(1, Math.round(everySec * fps))
  // 起始秒数可以超过一个采样间隔。仅按原生帧率取整，避免回到素材开头。
  const offset = Math.max(0, Math.round(startSec * fps))
  const pattern = join(outDir, 'seq-%05d.jpg')
  mainLog('ffmpeg:frame', 'info', '批量抽帧序列', {
    src: basename(filePath),
    每隔秒: everySec,
    起始秒: startSec,
    原生fps: Number(fps.toFixed(3)),
    每隔帧: step,
    起始帧: offset,
    宽: width,
    上限: options.maxFrames ?? '(不限)'
  })
  const args = ['-y', '-i', filePath]
  if (options.maxFrames && options.maxFrames > 0) args.push('-frames:v', String(Math.round(options.maxFrames)))
  args.push(
    '-vf',
    // showinfo 必须在 select 之后：它打的是经过它那一点的帧，也就是被选中的那些
    `select='eq(0\\,mod(n-${offset}\\,${step}))*gte(n\\,${offset})',showinfo,scale=${width}:-2`,
    // select 会丢帧，必须让输出重新编号，否则 image2 的序号会跟着源帧号跳
    '-vsync',
    '0',
    '-q:v',
    '5',
    pattern
  )
  const timing = frameTimeIndex()
  await runFfmpeg(args, timing.push, { tag: 'extractJpegSequence', src: filePath, everySec })
  const stamps = timing.finish()
  let missing = 0

  // ffmpeg 不会告诉我们实际产出了几张，只能按序号往下数到缺号为止
  const out: Array<{ path: string; timestampSec: number }> = []
  for (let index = 1; ; index += 1) {
    const path = join(outDir, `seq-${String(index).padStart(5, '0')}.jpg`)
    if (!existsSync(path)) break
    /**
     * 时间戳优先用 showinfo 读到的真值；读不到才退回按间隔推算。
     *
     * 退回的情况（showinfo 输出被日志截断、滤镜链被改）会在下面记一条 warn ——
     * 静默退回是最坏的：时间戳看起来正常但偏半秒，下游谁都发现不了。
     */
    if (!stamps.has(index - 1)) missing++
    const measured = frameTimeAt(stamps, index-1, fps, step, offset)
    out.push({
      path,
      timestampSec: Number(measured.toFixed(3))
    })
    if (out.length > 20000) {
      mainLog('ffmpeg:frame', 'warn', '抽帧序列超过 2 万张，停止枚举', { src: basename(filePath) })
      break
    }
  }
  if (!out.length) {
    mainError('ffmpeg:frame', 'ffmpeg 报成功但一张都没产出', undefined, {
      src: filePath,
      outDir,
      每隔秒: everySec
    })
    throw new Error('批量抽帧没有产出任何文件')
  }
  if (missing > 0) {
    mainCount('ffmpeg.frameSeq.stampFallback')
    mainLog('ffmpeg:frame', 'warn', 'showinfo 给的时间戳比产出的图少，缺的那些用推算值', {
      src: basename(filePath),
      图: out.length,
      时间戳: out.length - missing
    })
  }
  mainLog('ffmpeg:frame', 'info', '批量抽帧完成', {
    src: basename(filePath),
    张数: out.length,
    首帧秒: out[0]?.timestampSec,
    末帧秒: out[out.length - 1]?.timestampSec
  })
  return out
}

/** runFfmpeg 的取消控制（可选）。不传就是原来的行为：跑完为止。 */
export type FfmpegRunControl = {
  /** 子进程创建后交出句柄：调用方存着，要停时 kill 它 */
  onChild?: (child: ChildProcess) => void
  /** 调用方是不是已经叫停了这次调用（kill 之前先置标记）。为 true 时失败不记错误，抛 FfmpegCancelledError */
  cancelled?: () => boolean
}

/** 调用方主动叫停的 ffmpeg（用 instanceof 区分「真失败」和「用户点了停止」）。 */
export class FfmpegCancelledError extends Error {
  constructor() {
    super('已停止')
    this.name = 'FfmpegCancelledError'
  }
}

/**
 * 跑一次 ffmpeg。
 *
 * 原来失败只抛 `FFmpeg 退出码 N` —— 真正的原因（编码器不存在、文件被占用、
 * 参数被拒、磁盘满）全在 stderr 里，而 stderr 被丢掉了。现在完整命令行 +
 * stderr 尾部都会进日志，抛出的错误消息里也带上关键那一行。
 */
export async function runFfmpeg(
  args: string[],
  onLog?: (line: string) => void,
  context?: Record<string, unknown>,
  control?: FfmpegRunControl
): Promise<void> {
  let { ffmpeg } = await resolveBinaries()
  if (!ffmpeg) {
    mainLog('ffmpeg:run', 'warn', '首次解析没拿到 ffmpeg，强制重解析一次')
      ; ({ ffmpeg } = await resolveBinaries(true))
  }
  if (!ffmpeg) {
    mainCount('ffmpeg.run.noBinary')
    mainError('ffmpeg:run', '没有 ffmpeg 可用，本次调用直接失败', undefined, {
      args: args.slice(0, 12),
      过程: lastResolveTrace.slice(0, 20)
    })
    throw new Error('未找到 FFmpeg。已查找 库\\ffmpeg-*\\bin；请把 FFmpeg 放进 库，或设置 FFMPEG_PATH。')
  }

  const result = await runLogged('ffmpeg:run', ffmpeg, args, {
    // 转码可以很久，导出一条长时间线走的就是这里；上限给足但不是无限
    timeoutMs: 6 * 60 * 60 * 1000,
    slowMs: 120_000,
    captureStdout: false,
    onStderr: (text) => onLog?.(text),
    onChild: control?.onChild,
    cancelled: control?.cancelled,
    data: context
  })

  if (result.ok) return
  if (control?.cancelled?.() === true) {
    // 调用方自己叫停的：不算失败，不记错误；抛一个认得出来的异常让调用方走「已停止」分支
    mainCount('ffmpeg.run.cancelled')
    throw new FfmpegCancelledError()
  }

  // 从 stderr 里挑出最像「根因」的那一行，放进异常消息，让界面提示也有信息量
  const reason = ffmpegFailureReason(result.stderr, result.code, result.timedOut, result.spawnError)
  mainCount('ffmpeg.run.failed')
  mainError('ffmpeg:run', `ffmpeg 执行失败：${reason}`, undefined, {
    code: result.code,
    signal: result.signal,
    ms: result.ms,
    timedOut: result.timedOut,
    spawnError: result.spawnError,
    args,
    stderr: result.stderr.slice(-2000),
    ...(context ?? {})
  })
  throw new Error(`FFmpeg 执行失败（退出码 ${result.code}）：${reason}`)
}

/** stderr 里挑出人能看懂的根因。顺序按「越具体越优先」。 */
function ffmpegFailureReason(
  stderr: string,
  code: number | null,
  timedOut: boolean,
  spawnError: string
): string {
  if (spawnError) return `无法启动 ffmpeg（${spawnError}）`
  if (timedOut) return '执行超时被强制结束'
  const lines = stderr
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  const patterns: Array<[RegExp, string]> = [
    [/No space left on device/i, '磁盘空间不足'],
    [/Permission denied/i, '没有写入权限'],
    [/Unknown encoder '([^']+)'/i, '编码器不存在（可能是没有 NVENC 却选了硬件编码）'],
    [/Unknown decoder/i, '解码器不存在，片源格式不支持'],
    [/Invalid data found when processing input/i, '输入文件损坏或格式不被识别'],
    [/No such file or directory/i, '输入文件路径不存在'],
    [/Output file #\d+ does not contain any stream/i, '输出没有任何流（时间线可能是空的）'],
    // 编码器打不开：驱动版本不匹配 / 缺运行时 / 没有硬件会话。这几条都要点名到具体原因，
    // 光说「初始化失败」用户不知道该升驱动还是换编码器。
    [
      /Driver does not support the required (nvenc|encode) API version/i,
      '显卡驱动版本低于这个 FFmpeg 构建要求的 NVENC API（升级 NVIDIA 驱动即可）'
    ],
    [/The minimum required Nvidia driver/i, 'NVIDIA 驱动过旧，NVENC 用不了'],
    [/failed to open .*amfrt64\.dll|DLL amfrt64\.dll failed to open/i, '缺少 AMD AMF 运行时，硬件编码不可用'],
    [/Error creating a MFX session/i, '没有可用的 Intel Quick Sync 会话（iGPU 被禁用或驱动缺失）'],
    [/Error while opening encoder/i, '编码器打不开（参数不被支持，或硬件/驱动不满足要求）'],
    [/Cannot load nvcuda|CUDA_ERROR/i, 'CUDA 初始化失败'],
    [/moov atom not found/i, '文件不完整（moov 缺失），可能还在写入'],
    [/Conversion failed/i, '转码失败']
  ]
  for (const [pattern, hint] of patterns) {
    const hit = lines.find((line) => pattern.test(line))
    if (hit) return `${hint} — ${hit.slice(0, 200)}`
  }
  // 没匹配到已知模式就给最后一条非进度行
  const meaningful = lines.filter((line) => !/^(frame|size|video:|Press \[q\])/i.test(line))
  const tail = meaningful[meaningful.length - 1] ?? lines[lines.length - 1] ?? ''
  return tail ? tail.slice(0, 240) : `退出码 ${code}，stderr 为空`
}

/** 编码器清单。缓存一份，同时把 NVENC 相关的探测结果写进日志。 */
let encoderListCache = ''

export async function ffmpegEncoderList(): Promise<string> {
  if (encoderListCache) return encoderListCache
  const { ffmpeg } = await resolveBinaries()
  if (!ffmpeg) {
    mainLog('ffmpeg:encoders', 'warn', '没有 ffmpeg，编码器清单为空（导出会退化到软编或直接失败）')
    return ''
  }
  const result = await runLogged('ffmpeg:encoders', ffmpeg, ['-hide_banner', '-encoders'], {
    timeoutMs: 30_000,
    slowMs: 8000,
    failOnNonZero: false
  })
  const out = `${result.stdout}${result.stderr}`
  if (!out) {
    mainError('ffmpeg:encoders', '编码器清单为空，无法判断能否硬编', undefined, {
      code: result.code,
      spawnError: result.spawnError
    })
    return ''
  }
  encoderListCache = out
  mainLog('ffmpeg:encoders', 'info', '编码器清单已读取', {
    bytes: out.length,
    h264_nvenc: out.includes('h264_nvenc'),
    hevc_nvenc: out.includes('hevc_nvenc'),
    libx264: out.includes('libx264'),
    h264_qsv: out.includes('h264_qsv'),
    h264_amf: out.includes('h264_amf')
  })
  return out
}

export async function runFfprobeJson(filePath: string): Promise<unknown> {
  const { ffprobe } = await resolveBinaries()
  if (!ffprobe) {
    mainCount('ffprobe.run.noBinary')
    mainError('ffprobe:run', '没有 ffprobe 可用', undefined, { file: filePath })
    throw new Error('未找到 FFprobe。请安装 FFmpeg 完整包。')
  }
  if (!existsSync(filePath)) {
    // 先把「文件根本不在」和「文件在但读不了」分开 —— 两者的处理完全不同
    mainError('ffprobe:run', '目标文件不存在', undefined, { file: filePath })
    throw new Error(`文件不存在：${filePath}`)
  }
  const result = await runLogged('ffprobe:run', ffprobe, [
    '-v',
    'quiet',
    '-print_format',
    'json',
    '-show_format',
    '-show_streams',
    filePath
  ], {
    timeoutMs: 60_000,
    slowMs: 5000,
    data: { file: basename(filePath) }
  })
  if (!result.ok) {
    mainCount('ffprobe.run.failed')
    mainError('ffprobe:run', 'ffprobe 无法读取文件', undefined, {
      file: filePath,
      code: result.code,
      timedOut: result.timedOut,
      spawnError: result.spawnError,
      stderr: result.stderr.slice(-800)
    })
    throw new Error(`FFprobe 无法读取：${filePath}`)
  }
  try {
    const parsed = JSON.parse(result.stdout) as unknown
    mainLog('ffprobe:run', 'debug', '解析成功', {
      file: basename(filePath),
      bytes: result.stdoutBytes,
      ms: result.ms
    })
    return parsed
  } catch (error) {
    // 退出码 0 但输出不是 JSON：非常隐蔽，之前会变成上层一句莫名的 SyntaxError
    mainCount('ffprobe.run.badJson')
    mainError('ffprobe:run', 'ffprobe 输出不是合法 JSON', error, {
      file: filePath,
      bytes: result.stdoutBytes,
      stdoutHead: result.stdout.slice(0, 300)
    })
    throw new Error(`FFprobe 输出无法解析：${basename(filePath)}`)
  }
}

registerDiagnosticsSection('FFmpeg 解析过程', () => {
  const lines: string[] = []
  lines.push(`当前缓存 ffmpeg=${cached?.ffmpeg ?? '（未解析/未找到）'}`)
  lines.push(`当前缓存 ffprobe=${cached?.ffprobe ?? '（未解析/未找到）'}`)
  lines.push(`库根目录 ${resolveLibRoot()}`)
  if (!lastResolveTrace.length) lines.push('（本次会话还没解析过）')
  else lines.push(...lastResolveTrace)
  return lines.join('\n')
})
