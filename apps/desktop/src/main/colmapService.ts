/**
 * 摄像机跟踪（COLMAP）在主进程这一侧：一段素材 → 每帧摄像机 + 场景点云。
 *
 * 流程照 polyfjord 的 AutoTracker（GLOMAP 版）：
 *   1. ffmpeg 逐帧抽图（帧号 = round(素材时间 × fps)，和预览取帧同一个口径：-copyts 保留原始时间戳，
 *      showinfo 记下每张图的时间戳，按它对帧，不按输出顺序猜）；
 *   2. feature_extractor：SIFT 特征（N 卡加速版换成显卡上的 ALIKED；精确模式加 DSP + 仿射形状），所有帧共用一个相机
 *      （SIMPLE_RADIAL：焦距 + 一个径向畸变；镜头在变焦时每帧一个 SIMPLE_PINHOLE，焦距各解各的）；
 *      要遮人物 / 智能抠像主体时先写遮罩（colmap/colmapMasks.ts），遮住的地方不取点；
 *   3. sequential_matcher：每帧和后面若干帧匹配（视频是连续的，不用两两全配；N 卡加速版在显卡上暴力匹配）；
 *   4. global_mapper（GLOMAP 并进 COLMAP 4 以后的名字）：转角平均 → 全局定位 → 整体平差；失败时退回增量式 mapper
 *      （变焦时反过来先增量式：每帧焦距都在变，全局重建拿同一个起步焦距估相对位姿，起步就歪了，见 reconstruct）。
 *      只认有足够三维点撑着的帧（MIN_FRAME_POINTS）。镜头没有平移（固定机位 / 三脚架摇镜头）时 global_mapper 要么一个点都
 *      三角化不出来，要么把每帧都「解出来」、却只有零星几个点、少数几帧有点撑着（位姿是乱的）—— 都直接报失败（不再试增量式），
 *      渲染进程改用内置跟踪器；
 *   5. 针孔精修：3D合成的渲染是针孔摄像机、不带畸变，把相机换成 SIMPLE_PINHOLE 再整体平差一次
 *      （焦距、位姿、点一起调），点按针孔投回画面时误差最小 —— 实测路面推进镜头的误差中位数从 1.0 px 降到 0.4 px（1280 长边）；
 *   6. 读二进制模型（colmap/colmapModel.ts）→ 和内置求解器同一个格式的结果，渲染进程交给 bakeCameraSolve。
 *
 * COLMAP 是引擎包（shared/enginePacks.ts 的 colmap-cpu，第一次用时在节点面板里下载）；这里只认那个目录里的 colmap.exe。
 * 有 N 卡、装了 N 卡加速版（colmap-cuda + cuDNN 9 + CUDA 12 运行库）时用加速版（pickEngine），显卡那条路跑不起来就当场改回 CPU。
 * 中间文件放在系统临时目录的 kb-camtrack 下，跑完就删。所有路径参数都是相对路径（cwd 设成工作目录）：
 * 临时目录、库目录多半带中文，COLMAP 的命令行参数按系统代码页解析，ASCII 才稳。
 * 一次只跑一个（COLMAP 会占满 CPU）；子进程降成「低于正常」优先级，剪辑界面不卡。
 */
import type { ChildProcess } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, statfsSync, unlinkSync, writeFileSync } from 'node:fs'
import { constants as osConstants, cpus, setPriority } from 'node:os'
import { basename, delimiter, dirname, join } from 'node:path'
import { enginePack, enginePackBytes } from '../shared/enginePacks'
import {
  COLMAP_GPU_PACK_ID,
  COLMAP_PACK_ID,
  COLMAP_QUALITY,
  type ColmapEngineStatus,
  type ColmapMaskStats,
  type ColmapQuality,
  type ColmapTrackProgress,
  type ColmapTrackRequest,
  type ColmapTrackResult,
  type ColmapTrackStage
} from '../shared/colmapTrack'
import { cudaRuntimeDir, engineDownloadRunning, installedPackDir, nvidiaOnce } from './engineDownload'
import { writeColmapMasks } from './colmap/colmapMasks'
import { MODEL_SIMPLE_RADIAL, buildSolve, readCameras, readImages, readPoints3D, toSimplePinhole, writeCameras } from './colmap/colmapModel'
import { resolveBinaries, runFfprobeJson } from './ffmpeg'
import { mainCount, mainError, mainLog } from './fileLog'
import { resolveLibRoot } from './localRuntime'
import { tempWorkDir } from './paths'
import { killTree, runLogged, type RunLoggedResult } from './runLog'

/** 一次最多跟多少个分析帧（30fps 素材 40 秒；COLMAP 的时间大致按帧数线性涨，再长要十几二十分钟） */
const MAX_FRAMES = 1200
/** 存进工程的点数上限 */
const MAX_POINTS = 12000
/** 点的平均重投影误差（抽帧像素）超过这个就不要 */
const MAX_POINT_ERROR = 2.5
/** 针孔精修的迭代上限：实测 15 次和 46 次（收敛）的误差只差 0.00002 px，时间是三分之一 */
const REFINE_ITERATIONS = 15
/**
 * 一帧至少有这么多个三维点撑着才算真解出。实测正常的重建每帧最少一百多个（路面推进镜头各档：116～393，中位 400～700）；
 * 固定机位的夜景街拍（有人走过）global_mapper 也把 144 帧全「解出来」了，但整个场景只三角化出 7 个点、每帧中位 1 个，位姿全是乱的
 */
const MIN_FRAME_POINTS = 20
/** 各阶段在总进度里的区间 */
const STAGE_SPAN: Record<ColmapTrackStage, [number, number]> = {
  extract: [0, 0.04],
  features: [0.04, 0.14],
  match: [0.14, 0.5],
  map: [0.5, 0.9],
  refine: [0.9, 0.98],
  read: [0.98, 1]
}

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error))

class Cancelled extends Error {
  constructor() {
    super('已取消')
  }
}

class StepError extends Error { }

// ── 引擎在不在、能不能起 ──────────────────────────────────────────────

export function colmapExe(): string | null {
  const pack = enginePack(COLMAP_PACK_ID)
  if (!pack) return null
  const dir = join(resolveLibRoot(), ...pack.target.split('/'))
  const exe = join(dir, 'colmap.exe')
  return pack.marker.every((name) => existsSync(join(dir, name))) ? exe : null
}

/** 用显卡跑特征 / 匹配要的东西：两个 ONNX 模型（ALIKED 特征、暴力匹配）、要放进子进程 PATH 的运行库目录（cuDNN 9、CUDA 12） */
type GpuKit = { aliked: string; matcher: string; path: string[] }

/** 这一次跟踪用哪个 COLMAP。N 卡加速版装好了、依赖齐、有 N 卡 → 用显卡；否则 CPU 版（只装了加速版也能按 CPU 跑 SIFT） */
async function pickEngine(): Promise<{ exe: string; gpu: GpuKit | null } | null> {
  const gpuDir = installedPackDir(COLMAP_GPU_PACK_ID)
  const cudnn = installedPackDir('cudnn9-runtime')
  const cudart = cudaRuntimeDir()
  // KB_COLMAP_CPU=1：有加速版也按 CPU 跑（对比测速用）
  if (gpuDir && cudnn && cudart && process.env.KB_COLMAP_CPU !== '1' && (await nvidiaOnce()).ok) {
    return { exe: join(gpuDir, 'colmap.exe'), gpu: { aliked: join(gpuDir, 'aliked-n16rot.onnx'), matcher: join(gpuDir, 'bruteforce-matcher.onnx'), path: [cudnn, cudart] } }
  }
  const cpu = colmapExe()
  if (cpu) return { exe: cpu, gpu: null }
  return gpuDir ? { exe: join(gpuDir, 'colmap.exe'), gpu: null } : null
}

/** 给界面看的：CPU 版 / N 卡加速版装没装、这次会不会用显卡、还要下载多少 */
export async function colmapEngineStatus(): Promise<ColmapEngineStatus> {
  const nvidia = await nvidiaOnce()
  const cpu = Boolean(colmapExe())
  const gpuPack = Boolean(installedPackDir(COLMAP_GPU_PACK_ID))
  const cudnn = Boolean(installedPackDir('cudnn9-runtime'))
  const cudart = Boolean(cudaRuntimeDir())
  const bytes = (id: string): number => {
    const pack = enginePack(id)
    return pack ? enginePackBytes(pack) : 0
  }
  const gpuDownloadBytes = (gpuPack ? 0 : bytes(COLMAP_GPU_PACK_ID)) + (cudnn ? 0 : bytes('cudnn9-runtime')) + (cudart ? 0 : bytes('cuda12-runtime'))
  return {
    nvidia,
    cpu,
    gpuPack,
    gpuReady: nvidia.ok && gpuPack && cudnn && cudart,
    ready: cpu || gpuPack,
    gpuDownloadBytes,
    cpuDownloadBytes: cpu ? 0 : bytes(COLMAP_PACK_ID),
    downloading: [COLMAP_PACK_ID, COLMAP_GPU_PACK_ID, 'cudnn9-runtime', 'cuda12-runtime'].filter((id) => engineDownloadRunning(id))
  }
}

/** Windows 加载失败的几个状态码 → 给人看的原因（COLMAP 4.2.1 要较新的 VC++ 运行库，旧电脑上最常见） */
function loaderProblem(code: number | null): string | null {
  const VC = '安装最新的「Microsoft Visual C++ 运行库（x64）」后再试：https://aka.ms/vs/17/release/vc_redist.x64.exe'
  if (code === -1073741515 || code === 0xc0000135) return `COLMAP 起不来：缺系统运行库（DLL）。${VC}`
  if (code === -1073741511 || code === 0xc0000139) return `COLMAP 起不来：系统里的 VC++ 运行库太旧。${VC}`
  if (code === -1073741701 || code === 0xc000007b) return `COLMAP 起不来：运行库位数不对（可能装的是 32 位的）。${VC}`
  return null
}

let smokeOk: string | null = null

/** 第一次用之前跑一下 `colmap version`：起不来（缺 VC++ 运行库之类）在这里就说清楚，不等到跑了几分钟再报 */
async function smokeTest(exe: string): Promise<string | null> {
  if (smokeOk === exe) return null
  const result = await runLogged('colmap:version', exe, ['version'], { spawn: { cwd: dirname(exe) }, timeoutMs: 30_000, failOnNonZero: false })
  const text = `${result.stdout}\n${result.stderr}`
  if (result.ok && result.code === 0 && /COLMAP\s+\d/.test(text)) {
    smokeOk = exe
    mainLog('colmap', 'info', 'COLMAP 可用', { 版本: /COLMAP[^\r\n]*/.exec(text)?.[0] })
    return null
  }
  mainCount('colmap.smokeFailed')
  mainError('colmap', 'COLMAP 启动自检失败', undefined, { code: result.code, spawnError: result.spawnError, tail: text.slice(-600) })
  return loaderProblem(result.code) ?? `COLMAP 起不来（${result.spawnError || `退出码 ${result.code}`}）：可以在「API 配置 → 本地引擎」所在的库目录里删掉 ${basename(dirname(exe))} 后重新下载`
}

// ── 素材 ──────────────────────────────────────────────────────────────

type Probe = { width: number; height: number }

/** 摆正后的画面尺寸（ffmpeg 抽帧默认按旋转元数据摆正，焦距换算要用同一个口径） */
async function probeVideo(path: string): Promise<Probe> {
  const raw = (await runFfprobeJson(path)) as {
    streams?: Array<{
      codec_type?: string
      width?: number
      height?: number
      tags?: Record<string, string>
      side_data_list?: Array<{ rotation?: number | string }>
    }>
  }
  const video = (raw.streams ?? []).find((item) => item.codec_type === 'video')
  if (!video?.width || !video.height) throw new StepError('素材里没有视频画面')
  let rotation = Number(video.tags?.rotate ?? 0)
  for (const side of video.side_data_list ?? []) {
    const r = Number(side.rotation)
    if (Number.isFinite(r) && r) rotation = r
  }
  const quarter = Math.round(rotation / 90) % 2 !== 0
  return quarter ? { width: video.height, height: video.width } : { width: video.width, height: video.height }
}

// ── 进度 / 日志 ───────────────────────────────────────────────────────

type Emit = (stage: ColmapTrackStage, fraction: number, text: string) => void

function makeEmit(jobId: string, onProgress?: (progress: ColmapTrackProgress) => void): Emit {
  let last = 0
  let lastStage = ''
  return (stage, fraction, text) => {
    const now = Date.now()
    if (stage === lastStage && now - last < 250) return
    last = now
    lastStage = stage
    const [a, b] = STAGE_SPAN[stage]
    try {
      onProgress?.({ jobId, stage, progress: a + (b - a) * Math.min(1, Math.max(0, fraction)), message: text })
    } catch {
      // 窗口关了
    }
  }
}

/** 一块块的输出 → 一行行 */
function lineSplitter(onLine: (line: string) => void): (chunk: string) => void {
  let rest = ''
  return (chunk) => {
    rest += chunk
    const lines = rest.split(/\r?\n/)
    rest = lines.pop() ?? ''
    for (const line of lines) onLine(line)
  }
}

// ── 任务 ──────────────────────────────────────────────────────────────

type Job = { jobId: string; child: ChildProcess | null; cancelled: boolean }

let current: Job | null = null

export function colmapCancel(jobId: string): boolean {
  if (!current || current.jobId !== jobId) return false
  current.cancelled = true
  if (current.child) killTree(current.child)
  mainLog('colmap', 'info', '取消摄像机跟踪', { jobId })
  return true
}

/** 退出前收掉正在跑的 COLMAP */
export function disposeColmap(): void {
  if (!current) return
  current.cancelled = true
  if (current.child) killTree(current.child)
}

function lowerPriority(child: ChildProcess): void {
  try {
    if (child.pid) setPriority(child.pid, osConstants.priority.PRIORITY_BELOW_NORMAL)
  } catch {
    // 改不了优先级不影响跑
  }
}

/** COLMAP 输出里最后几行报错（E / F 开头的日志行、Check failed） */
function colmapErrorTail(result: RunLoggedResult): string {
  const lines = `${result.stdout}\n${result.stderr}`.split(/\r?\n/).filter((line) => /^[EF]\d{8}|Check failed|ERROR|error:/i.test(line.trim()))
  return lines
    .slice(-3)
    .map((line) => line.replace(/^[EFWI]\d{8} [\d:.]+\s+\d+\s+\S+\]\s*/, '').trim())
    .join('；')
    .slice(0, 300)
}

type Ctx = {
  job: Job
  exe: string
  work: string
  threads: number
  emit: Emit
  ms: Record<string, number>
  /** 用显卡跑特征 / 匹配（两个模型已拷进工作目录的 models/）；null = CPU（SIFT） */
  gpu: GpuKit | null
  /** 子进程环境：用显卡时 PATH 前面加上 cuDNN / CUDA 运行库目录 */
  env: NodeJS.ProcessEnv | undefined
  /** 想用显卡但没跑起来、改回 CPU 的原因 */
  gpuFallback?: string
  /** 遮罩目录（相对工作目录，见 colmap/colmapMasks.ts）；null = 不遮 */
  maskDir: string | null
  /** 精确模式：CPU SIFT 加 DSP（多尺度汇聚）和仿射形状，匹配加引导匹配 */
  accurate: boolean
  /** 变焦：每张图一个相机（各自的焦距） */
  zoom: boolean
}

/** 子进程环境：PATH 前面加几个目录（Windows 上环境变量名不分大小写，原来叫 Path 就改 Path，不另起一个 PATH） */
function envWithPath(dirs: string[]): NodeJS.ProcessEnv {
  const env = { ...process.env }
  const key = Object.keys(env).find((name) => name.toUpperCase() === 'PATH') ?? 'PATH'
  env[key] = [...dirs, env[key] ?? ''].filter(Boolean).join(delimiter)
  return env
}

async function runStep(
  ctx: Ctx,
  stage: string,
  command: string,
  args: string[],
  opts: { onLine?: (line: string) => void; onErrLine?: (line: string) => void; timeoutMs?: number }
): Promise<RunLoggedResult> {
  if (ctx.job.cancelled) throw new Cancelled()
  const t0 = Date.now()
  const out = opts.onLine ? lineSplitter(opts.onLine) : null
  const err = opts.onErrLine ? lineSplitter(opts.onErrLine) : null
  const result = await runLogged(`colmap:${stage}`, command, args, {
    spawn: ctx.env ? { cwd: ctx.work, env: ctx.env } : { cwd: ctx.work },
    timeoutMs: opts.timeoutMs ?? 90 * 60 * 1000,
    slowMs: 30 * 60 * 1000,
    captureStdout: true,
    onStdout: out ? (chunk) => out(String(chunk)) : undefined,
    onStderr: err ?? undefined,
    onChild: (child) => {
      ctx.job.child = child
      lowerPriority(child)
    },
    cancelled: () => ctx.job.cancelled,
    data: { stage }
  })
  ctx.job.child = null
  ctx.ms[stage] = Date.now() - t0
  if (ctx.job.cancelled) throw new Cancelled()
  return result
}

/** COLMAP 子命令：日志打到 stdout（进度从这里解析），不带颜色控制符 */
function colmapArgs(command: string, args: string[]): string[] {
  return [command, ...args, '--log_target', 'stdout', '--log_color', '0']
}

/** 1. 抽帧：返回 图片名 → 第几个分析帧 */
async function extractFrames(
  ctx: Ctx,
  ffmpeg: string,
  req: { path: string; fps: number; first: number; last: number; step: number; count: number; maxSide: number }
): Promise<Map<string, number>> {
  const images = join(ctx.work, 'images')
  mkdirSync(images, { recursive: true })
  const { fps, first, last, step, count, maxSide } = req
  const idx = `round(t*${fps})`
  const select = `select='between(${idx},${first},${last})*not(mod(${idx}-${first},${step}))'`
  const scale = `scale='if(gte(iw,ih),min(${maxSide},iw),-2)':'if(gte(iw,ih),-2,min(${maxSide},ih))':flags=bicubic`
  // 往前多留 2 秒找关键帧；-noaccurate_seek：不让 ffmpeg 自己按 -ss 裁，帧完全由上面的 select 按时间戳挑
  const seek = Math.max(0, first / fps - 2)
  const times: number[] = []
  const lost = { n: 0 }
  const result = await runStep(
    ctx,
    'extract',
    ffmpeg,
    [
      '-hide_banner',
      '-nostats',
      '-loglevel',
      'info',
      '-noaccurate_seek',
      '-ss',
      seek.toFixed(3),
      '-copyts',
      '-i',
      req.path,
      '-map',
      '0:v:0',
      '-vf',
      `${select},showinfo,${scale}`,
      '-fps_mode',
      'passthrough',
      '-an',
      '-sn',
      '-dn',
      '-q:v',
      '2',
      '-start_number',
      '0',
      join('images', 'f%06d.jpg')
    ],
    {
      onErrLine: (line) => {
        const m = /Parsed_showinfo.*?\bpts_time:\s*(-?[0-9.]+(?:e[-+]?\d+)?)/.exec(line)
        if (!m) return
        times.push(Number(m[1]))
        ctx.emit('extract', times.length / count, `正在抽帧 ${times.length} / ${count}`)
      },
      timeoutMs: 30 * 60 * 1000
    }
  )
  if (!result.ok) throw new StepError(`抽帧失败（${result.stderr.trim().split(/\r?\n/).pop() || `退出码 ${result.code}`}）`)
  const files = readdirSync(images).filter((name) => /^f\d{6}\.jpg$/.test(name)).sort()
  if (files.length !== times.length) {
    throw new StepError(`抽帧对不上：出了 ${files.length} 张图，时间戳 ${times.length} 个`)
  }
  const frameOf = new Map<string, number>()
  const taken = new Set<number>()
  files.forEach((name, k) => {
    const source = Math.round((times[k] as number) * fps)
    const i = Math.round((source - first) / step)
    if (i < 0 || i >= count || taken.has(i)) {
      // 可变帧率两帧取整到同一个帧号：只要第一个，多的那张删掉不给 COLMAP
      lost.n += 1
      try {
        unlinkSync(join(images, name))
      } catch {
        // 删不掉就让 COLMAP 也用它（frameOf 里没有，读结果时会跳过）
      }
      return
    }
    taken.add(i)
    frameOf.set(name, i)
  })
  if (frameOf.size < Math.min(count, 8)) throw new StepError(`只抽出 ${frameOf.size} 帧：素材这一段可能读不出来`)
  mainLog('colmap', 'info', '抽帧完成', { 帧: frameOf.size, 应有: count, 丢: lost.n, 毫秒: ctx.ms.extract })
  return frameOf
}

/**
 * 2. 特征。CPU：SIFT（COLMAP 自己的 CPU 实现，BSD）；显卡：ALIKED（ONNX Runtime CUDA）。
 * 不用 COLMAP 的 GPU SIFT：那是 SiftGPU，许可证只许非营利用途。
 */
async function extractFeatures(ctx: Ctx, quality: ColmapQuality, focalPx: number | null, size: Probe): Promise<void> {
  const q = COLMAP_QUALITY[quality]
  const args = [
    '--database_path', 'database.db',
    '--image_path', 'images',
    // 变焦：每张图一个相机，焦距各解各的；畸变不要（每帧各自一个畸变系数会和焦距、远近搅在一起，实测解出 k1 = 242 这种值），
    // 反正最后按针孔精修、渲染也不带畸变
    '--ImageReader.single_camera', ctx.zoom ? '0' : '1',
    '--ImageReader.camera_model', ctx.zoom ? 'SIMPLE_PINHOLE' : 'SIMPLE_RADIAL',
    ...(ctx.gpu
      ? [
        '--FeatureExtraction.type', 'ALIKED_N16ROT',
        '--FeatureExtraction.use_gpu', '1',
        '--AlikedExtraction.max_num_features', String(q.maxFeatures),
        '--AlikedExtraction.n16rot_model_path', 'models/aliked-n16rot.onnx'
      ]
      : [
        '--FeatureExtraction.type', 'SIFT',
        '--FeatureExtraction.use_gpu', '0',
        '--FeatureExtraction.num_threads', String(ctx.threads),
        '--SiftExtraction.max_num_features', String(q.maxFeatures),
        // 精确：DSP-SIFT（描述子在几个尺度上汇聚）+ 仿射形状（斜着看的面也认得出），慢几倍
        ...(ctx.accurate ? ['--SiftExtraction.domain_size_pooling', '1', '--SiftExtraction.estimate_affine_shape', '1'] : [])
      ]),
    // 遮住的地方（人物 / 智能抠像的主体）不取特征点：masks/<图名>.png，和图一样大，黑 = 不要
    ...(ctx.maskDir ? ['--ImageReader.mask_path', ctx.maskDir] : [])
  ]
  // 已知焦距：当先验交给 COLMAP（主点放画面中心，畸变从 0 起）
  if (focalPx) args.push('--ImageReader.camera_params', `${focalPx.toFixed(3)},${(size.width / 2).toFixed(3)},${(size.height / 2).toFixed(3)},0`)
  const result = await runStep(ctx, 'features', ctx.exe, colmapArgs('feature_extractor', args), {
    onLine: (line) => {
      const m = /Processed file \[(\d+)\/(\d+)\]/.exec(line)
      if (m) ctx.emit('features', Number(m[1]) / Number(m[2]), `正在找特征点 ${m[1]} / ${m[2]} 帧`)
    }
  })
  if (!result.ok) throw new StepError(loaderProblem(result.code) ?? `找特征点失败：${colmapErrorTail(result) || `退出码 ${result.code}`}`)
}

/**
 * 3. 顺序匹配。CPU：SIFT 暴力匹配；显卡：ALIKED 暴力匹配（余弦相似度 ≥ 0.85、互为最近，ONNX Runtime CUDA）。
 * 显卡上不用 LightGlue：视频前后帧离得近，用不着它对付大视角变化；路面推进镜头实测暴力匹配快约 4 倍、摄像机路线离参考更近
 */
async function matchFeatures(ctx: Ctx, quality: ColmapQuality): Promise<void> {
  const q = COLMAP_QUALITY[quality]
  const args = [
    '--database_path', 'database.db',
    '--SequentialMatching.overlap', String(q.overlap),
    '--SequentialMatching.quadratic_overlap', '1',
    ...(ctx.gpu
      ? ['--FeatureMatching.type', 'ALIKED_BRUTEFORCE', '--FeatureMatching.use_gpu', '1', '--AlikedMatching.bruteforce_model_path', 'models/bruteforce-matcher.onnx']
      : ['--FeatureMatching.type', 'SIFT_BRUTEFORCE', '--FeatureMatching.use_gpu', '0']),
    // 精确：几何校验之后按对极几何再配一遍（多配出一些点，慢一点）
    ...(ctx.accurate ? ['--FeatureMatching.guided_matching', '1'] : []),
    '--FeatureMatching.num_threads', String(ctx.threads)
  ]
  const result = await runStep(ctx, 'match', ctx.exe, colmapArgs('sequential_matcher', args), {
    onLine: (line) => {
      const m = /Processing image \[(\d+)\/(\d+)\]/.exec(line)
      if (m) ctx.emit('match', Number(m[1]) / Number(m[2]), `正在匹配前后帧 ${m[1]} / ${m[2]}`)
    }
  })
  if (!result.ok) throw new StepError(loaderProblem(result.code) ?? `匹配失败：${colmapErrorTail(result) || `退出码 ${result.code}`}`)
}

/**
 * 2 + 3：特征和匹配。显卡那条路跑不起来（cuDNN / CUDA 运行库加载失败、驱动太旧、显存不够）→ 删掉数据库，
 * 按 CPU（SIFT）从头再来一遍；装着 CPU 版就换 CPU 版的 colmap.exe（加速版的 exe 自己也能按 CPU 跑 SIFT）。
 */
async function featuresAndMatches(ctx: Ctx, quality: ColmapQuality, focalPx: number | null, size: Probe): Promise<void> {
  if (ctx.gpu) {
    try {
      ctx.emit('features', 0, '正在找特征点（显卡）…')
      await extractFeatures(ctx, quality, focalPx, size)
      ctx.emit('match', 0, '正在匹配前后帧（显卡）…')
      await matchFeatures(ctx, quality)
      return
    } catch (error) {
      if (error instanceof Cancelled || ctx.job.cancelled) throw error
      const why = message(error)
      mainLog('colmap', 'warn', '显卡加速没跑起来，改用 CPU（SIFT）重来', { 原因: why })
      mainCount('colmap.gpuFallback')
      ctx.gpuFallback = why
      ctx.gpu = null
      ctx.env = undefined
      ctx.exe = colmapExe() ?? ctx.exe
      for (const name of ['database.db', 'database.db-shm', 'database.db-wal']) rmSync(join(ctx.work, name), { force: true })
    }
  }
  ctx.emit('features', 0, ctx.gpuFallback ? '显卡加速没跑起来，改用 CPU 找特征点…' : '正在找特征点…')
  await extractFeatures(ctx, quality, focalPx, size)
  ctx.emit('match', 0, '正在匹配前后帧…')
  await matchFeatures(ctx, quality)
}

/** global_mapper 日志里的几个阶段 → 重建这一步里的进度 */
const GLOBAL_MARKS: Array<[RegExp, number, string]> = [
  [/Running rotation averaging/, 0.04, '正在求每帧的朝向'],
  [/Running track establishment/, 0.08, '正在串联跟踪点'],
  [/Running global positioning/, 0.12, '正在求每帧的位置'],
  [/Running iterative bundle adjustment/, 0.4, '正在整体平差'],
  [/Global bundle adjustment iteration 1 \/ \d+ finished/, 0.55, '正在整体平差（1）'],
  [/Global bundle adjustment iteration 2 \/ \d+ finished/, 0.65, '正在整体平差（2）'],
  [/Global bundle adjustment iteration 3 \/ \d+ finished/, 0.72, '正在整体平差（3）'],
  [/Running iterative retriangulation/, 0.74, '正在补点'],
  [/Reconstruction done/, 1, '重建完成']
]

type Mapped = { dir: string; mapper: 'global' | 'incremental'; registered: number }

/** 重建结果里有位姿的帧（registered）、其中有足够三维点撑着的帧（supported，见 MIN_FRAME_POINTS） */
function modelStats(dir: string): { registered: number; supported: number } {
  try {
    const images = readImages(readFileSync(join(dir, 'images.bin')))
    return { registered: images.length, supported: images.filter((image) => image.support >= MIN_FRAME_POINTS).length }
  } catch {
    return { registered: 0, supported: 0 }
  }
}

type IncrementalRun = { dir: string; code: number | null; registered: number; supported: number }

/** 增量式重建（mapper），输出到 sparse-inc/0；只跑和统计，收不收由调用的人定 */
async function runIncremental(ctx: Ctx, count: number, focalKnown: boolean, stage: string): Promise<IncrementalRun> {
  const out = join(ctx.work, 'sparse-inc')
  rmSync(out, { recursive: true, force: true })
  mkdirSync(out, { recursive: true })
  const incArgs = [
    '--database_path', 'database.db',
    '--image_path', 'images',
    '--output_path', 'sparse-inc',
    '--Mapper.multiple_models', '0',
    '--Mapper.num_threads', String(ctx.threads)
  ]
  if (focalKnown) incArgs.push('--Mapper.ba_refine_focal_length', '0')
  ctx.emit('map', 0, stage)
  const inc = await runStep(ctx, 'mapIncremental', ctx.exe, colmapArgs('mapper', incArgs), {
    onLine: (line) => {
      const m = /num_reg_(?:frames|images)\s*=\s*(\d+)/.exec(line) ?? /Registering image #\d+ \((\d+)\)/.exec(line)
      if (m) ctx.emit('map', Number(m[1]) / count, `增量式重建：已解出 ${m[1]} / ${count} 帧`)
    }
  })
  const dir = join(out, '0')
  const stats = inc.ok ? modelStats(dir) : { registered: 0, supported: 0 }
  return { dir, code: inc.code, ...stats }
}

/**
 * 4. 重建：先全局（GLOMAP），解出的帧太少再用增量式。lean：只平差一轮、不补点（「快」档，重建快 3 倍，最后的针孔精修照做）。
 * 变焦（每帧一个相机）先用增量式：全局重建按同一个起步焦距估每对帧的相对位姿（转角平均、全局定位都靠它），每帧焦距都在变时
 * 起步就歪了 —— 实测航拍绕拍 + 变焦 1.5 倍那段，CPU 版全局重建两次解出 1946–14993 px、4112 → 1425 px（反着变）；增量式一帧一帧接、
 * 接的时候这一帧的焦距跟着解，同一份匹配解出 2599 → 3896 px（1.50 倍）。往前推的镜头增量式常常起不了头（推近和变焦分不开），再用全局的
 */
async function reconstruct(ctx: Ctx, count: number, focalKnown: boolean, lean: boolean): Promise<Mapped> {
  let zoomInc: IncrementalRun | null = null
  if (ctx.zoom) {
    zoomInc = await runIncremental(ctx, count, focalKnown, '变焦：每帧焦距各解各的，先用增量式重建…')
    if (zoomInc.supported >= count * 0.9) return { dir: zoomInc.dir, mapper: 'incremental', registered: zoomInc.supported }
    mainLog('colmap', 'warn', '变焦：增量式重建没解全，再试全局重建', { 解出: zoomInc.registered, 有点撑着的帧: zoomInc.supported, 帧: count, 退出码: zoomInc.code })
  }
  const sparse = join(ctx.work, 'sparse')
  mkdirSync(sparse, { recursive: true })
  const globalArgs = [
    '--database_path', 'database.db',
    '--image_path', 'images',
    '--output_path', 'sparse',
    '--GlobalMapper.multiple_models', '0',
    '--GlobalMapper.num_threads', String(ctx.threads),
    // 官方两个 Windows 包里的 Ceres 都没编进 CUDA：明说不用显卡，省得日志里一串「回退到 CPU」
    '--GlobalMapper.gp_use_gpu', '0',
    '--GlobalMapper.ba_ceres_use_gpu', '0'
  ]
  if (focalKnown) globalArgs.push('--GlobalMapper.ba_refine_focal_length', '0')
  if (lean) globalArgs.push('--GlobalMapper.ba_num_iterations', '1', '--GlobalMapper.skip_retriangulation', '1')
  let reached = 0
  const result = await runStep(ctx, 'map', ctx.exe, colmapArgs('global_mapper', globalArgs), {
    onLine: (line) => {
      for (const [re, at, text] of GLOBAL_MARKS) {
        if (at > reached && re.test(line)) {
          reached = at
          ctx.emit('map', at, `${text}…`)
        }
      }
    }
  })
  const globalDir = join(sparse, '0')
  const g = result.ok ? modelStats(globalDir) : { registered: 0, supported: 0 }
  if (g.supported >= Math.max(8, count * 0.6)) return { dir: globalDir, mapper: 'global', registered: g.supported }
  if (!result.ok && loaderProblem(result.code)) throw new StepError(loaderProblem(result.code) as string)
  // 镜头没有平移（没有视差）的几种样子，同一段固定机位素材（CPU 版）跑了四次三种都碰到过：
  //   全局定位后按三角化角度一筛，一个点都不剩，平差报 no 3D points to optimize（两次）；
  //   帧几乎全对上了，却只剩零星几个点（一次：144 帧、7 个点）；
  //   帧全对上了，有点撑着的只有两成（一次：136 帧里 27 帧，多半是画面里走动的人凑出来的点）。
  // 增量式在这种素材上也起不了头（实测放宽 4 次条件、找了 5 轮初始帧对，最后退出码 1），还可能拿画面里走动的人凑出一个错的重建：
  // 直接退，渲染进程改用内置跟踪器（它能解只转不移 / 固定机位）。帧对上了六成以上、有点撑着的却不到三成就算这种
  // （三成 = 下面增量式结果收下的门槛：正常的重建每帧都有一百多个点撑着，见 MIN_FRAME_POINTS）
  const noPoints = !result.ok && /no 3D points to optimize/i.test(`${result.stdout}\n${result.stderr}`)
  if (noPoints || (g.registered >= count * 0.6 && g.supported < count * 0.3)) {
    mainLog('colmap', 'warn', '没有视差，三角化不出三维点', { 解出: g.registered, 有点撑着的帧: g.supported, 帧: count, 退出码: result.code })
    throw new StepError(
      noPoints
        ? '镜头几乎没有平移，像是固定机位或三脚架摇镜头：画面里没有视差，COLMAP 三角化不出三维点'
        : `镜头几乎没有平移，像是固定机位或三脚架摇镜头：COLMAP 对上了 ${g.registered} / ${count} 帧，但没有视差，` +
        `只有 ${g.supported} 帧三角化出了够用的三维点`
    )
  }
  mainLog('colmap', 'warn', zoomInc ? '变焦：全局重建也没解全' : '全局重建解出的帧太少，改用增量式重建', {
    解出: g.registered,
    有点撑着的帧: g.supported,
    帧: count,
    退出码: result.code,
    报错: colmapErrorTail(result)
  })
  // 变焦时增量式上面已经跑过一遍，不再跑
  const ic = zoomInc ?? (await runIncremental(ctx, count, focalKnown, '全局重建没解好，改用增量式重建（慢一些）…'))
  if (ic.supported >= Math.max(8, count * 0.3) && ic.supported >= g.supported) return { dir: ic.dir, mapper: 'incremental', registered: ic.supported }
  mainLog('colmap', 'warn', '增量式重建也没解好', { 解出: ic.registered, 有点撑着的帧: ic.supported, 帧: count, 退出码: ic.code })
  throw new StepError(
    `COLMAP 没能从这段素材里重建出场景（解出 ${Math.max(g.supported, ic.supported)} / ${count} 帧）：` +
    '镜头只转不移（三脚架摇镜头）、画面里大片是天空 / 水面 / 纯色墙、或者主体在动而背景很少时都会这样'
  )
}

/** 5. 针孔精修：相机换成 SIMPLE_PINHOLE（畸变丢掉），焦距、位姿、点一起再平差一次 */
async function refinePinhole(ctx: Ctx, mapped: Mapped, focalKnown: boolean): Promise<{ dir: string; refined: boolean; focalBefore: number; k1: number }> {
  const cams = readCameras(readFileSync(join(mapped.dir, 'cameras.bin')))
  const cam = cams[0]
  if (!cam) throw new StepError('COLMAP 的结果里没有相机')
  const focalBefore = cam.params[0] as number
  const k1 = cam.model === MODEL_SIMPLE_RADIAL ? (cam.params[3] as number) : 0
  const input = join(ctx.work, 'pinhole-in')
  const output = join(ctx.work, 'pinhole')
  mkdirSync(input, { recursive: true })
  mkdirSync(output, { recursive: true })
  writeFileSync(join(input, 'cameras.bin'), writeCameras(cams.map(toSimplePinhole)))
  for (const name of ['images.bin', 'points3D.bin', 'rigs.bin', 'frames.bin']) {
    if (existsSync(join(mapped.dir, name))) copyFileSync(join(mapped.dir, name), join(input, name))
  }
  const started = Date.now()
  const timer = setInterval(() => {
    // bundle_adjuster 不按迭代打进度：按经验（几百帧二三十秒）估一个，最多到 95%
    const guess = 1 - Math.exp(-(Date.now() - started) / 20_000)
    ctx.emit('refine', Math.min(0.95, guess), '正在按针孔摄像机精修（3D合成的渲染不带镜头畸变）…')
  }, 500)
  let result: RunLoggedResult
  try {
    result = await runStep(
      ctx,
      'refine',
      ctx.exe,
      colmapArgs('bundle_adjuster', [
        '--input_path', 'pinhole-in',
        '--output_path', 'pinhole',
        '--BundleAdjustment.refine_focal_length', focalKnown ? '0' : '1',
        '--BundleAdjustment.refine_principal_point', '0',
        '--BundleAdjustment.refine_extra_params', '0',
        '--BundleAdjustmentCeres.max_num_iterations', String(REFINE_ITERATIONS)
      ]),
      { timeoutMs: 30 * 60 * 1000 }
    )
  } finally {
    clearInterval(timer)
  }
  if (result.ok && existsSync(join(output, 'images.bin'))) return { dir: output, refined: true, focalBefore, k1 }
  // 精修失败：用没精修的（畸变直接丢掉，误差大一点，但能用）
  mainLog('colmap', 'warn', '针孔精修失败，用重建出来的结果（忽略畸变）', { 退出码: result.code, 报错: colmapErrorTail(result) })
  return { dir: input, refined: false, focalBefore, k1 }
}

/** 结果说明里遮罩那一句：遮住了什么、多少帧；要遮却一帧都没遮上时说为什么 */
function maskNote(req: { people: boolean; roto: string[]; rotoOnly: boolean }, stats: ColmapMaskStats | undefined): string {
  if (!stats) return ''
  const parts: string[] = []
  if (stats.people) parts.push(`画面里的人（${stats.people} 帧）`)
  if (stats.roto && !req.rotoOnly) parts.push(`抠像主体（${stats.roto} 帧）`)
  const missed: string[] = []
  if (req.people && !stats.people) missed.push('没认出人脸')
  if (req.roto.length && !stats.roto) missed.push('抠像遮罩没对上这段')
  const notes = stats.notes.slice(0, 2).join('；')
  const only = req.rotoOnly && stats.roto ? `；只在抠像主体上取点（${stats.roto} 帧有主体）` : ''
  return (
    only +
    (parts.length ? `；跟踪时遮住了${parts.join('和')}，平均遮住画面的 ${Math.round(stats.coverage * 100)}%` : '') +
    (missed.length && !parts.length && !only ? `；${missed.join('、')}，没有遮` : '') +
    (notes ? `；${notes}` : '')
  )
}

function cleanRequest(req: ColmapTrackRequest): { error: string } | {
  jobId: string
  path: string
  fps: number
  first: number
  last: number
  step: number
  count: number
  quality: ColmapQuality
  focal35: number | null
  people: boolean
  roto: string[]
  rotoOnly: boolean
  accurate: boolean
  zoom: boolean
} {
  if (!req || typeof req !== 'object') return { error: '请求为空' }
  const path = typeof req.path === 'string' ? req.path : ''
  if (!path) return { error: '素材路径为空' }
  try {
    if (!statSync(path).isFile()) return { error: `不是文件：${path}` }
  } catch {
    return { error: `找不到素材：${path}` }
  }
  const fps = Number(req.fps)
  if (!Number.isFinite(fps) || fps <= 1 || fps > 1000) return { error: `素材帧率不对（${req.fps}）` }
  const first = Math.max(0, Math.round(Number(req.first)))
  const last = Math.round(Number(req.last))
  if (!Number.isFinite(first) || !Number.isFinite(last) || last < first) return { error: '跟踪范围不对' }
  // 高帧率素材隔帧分析（和内置求解器同一个规则），帧号仍按素材帧算
  const step = fps > 45 ? Math.max(1, Math.round(fps / 30)) : 1
  const count = Math.floor((last - first) / step) + 1
  if (count < 8) return { error: '这段太短（不到 8 帧），跟踪不了' }
  if (count > MAX_FRAMES) {
    return { error: `这段太长（约 ${Math.round((last - first + 1) / fps)} 秒）：一次最多跟 ${Math.round((MAX_FRAMES * step) / fps)} 秒左右，先在内部时间线里把这段素材裁短` }
  }
  const quality: ColmapQuality = req.quality && req.quality in COLMAP_QUALITY ? req.quality : 'standard'
  const f35 = Number(req.focal35)
  const focal35 = Number.isFinite(f35) && f35 >= 5 && f35 <= 600 ? f35 : null
  const jobId = typeof req.jobId === 'string' && req.jobId ? req.jobId.slice(0, 80) : `colmap-${Date.now()}`
  const masks = req.masks && typeof req.masks === 'object' ? req.masks : {}
  const people = masks.people === true
  // 抠像遮罩只认工程缓存里的 .kbroto（colmapMasks 读之前再核对一遍是不是这段素材的）
  const roto = Array.isArray(masks.roto)
    ? [...new Set(masks.roto.filter((p): p is string => typeof p === 'string' && p.toLowerCase().endsWith('.kbroto')))].slice(0, 8)
    : []
  const zoom = req.zoom === true
  return {
    jobId,
    path,
    fps,
    first,
    last,
    step,
    count,
    quality,
    // 变焦时每帧焦距都要解：已知焦距不用
    focal35: zoom ? null : focal35,
    people,
    roto,
    rotoOnly: roto.length > 0 && masks.rotoOnly === true,
    accurate: req.accurate === true,
    zoom
  }
}

/** 一段素材 → 每帧摄像机 + 点云（见文件头） */
export async function colmapTrack(raw: ColmapTrackRequest, onProgress?: (progress: ColmapTrackProgress) => void): Promise<ColmapTrackResult> {
  const req = cleanRequest(raw)
  if ('error' in req) return { ok: false, message: req.error }
  if (current) return { ok: false, message: '已经有一段在用 COLMAP 跟踪了（它会占满 CPU，一次只跑一段），等它跑完或者先取消' }
  let engine = await pickEngine()
  if (!engine) return { ok: false, message: 'COLMAP 摄像机跟踪引擎还没下载', missingEngine: true }
  // 精确模式只有 CPU SIFT 有（DSP、仿射形状）：有 N 卡加速版也按 CPU 跑；装着 CPU 版就用 CPU 版的 exe
  if (req.accurate && engine.gpu) engine = { exe: colmapExe() ?? engine.exe, gpu: null }
  if (current) return { ok: false, message: '已经有一段在用 COLMAP 跟踪了（它会占满 CPU，一次只跑一段），等它跑完或者先取消' }
  const job: Job = { jobId: req.jobId, child: null, cancelled: false }
  current = job
  const emit = makeEmit(req.jobId, onProgress)
  const began = Date.now()
  const work = tempWorkDir('kb-camtrack', `job-${Date.now().toString(36)}`)
  const ms: Record<string, number> = {}
  const ctx: Ctx = {
    job,
    exe: engine.exe,
    work,
    threads: Math.max(1, cpus().length - 1),
    emit,
    ms,
    gpu: engine.gpu,
    env: engine.gpu ? envWithPath(engine.gpu.path) : undefined,
    maskDir: null,
    accurate: req.accurate,
    zoom: req.zoom
  }
  mainLog('colmap', 'info', '开始摄像机跟踪', {
    素材: req.path,
    帧: `${req.first}–${req.last}`,
    隔帧: req.step,
    分析帧: req.count,
    fps: Number(req.fps.toFixed(4)),
    质量: req.quality,
    焦距35: req.focal35,
    线程: ctx.threads,
    显卡: Boolean(ctx.gpu),
    精确: req.accurate,
    变焦: req.zoom,
    遮人物: req.people,
    抠像遮罩: req.roto.length,
    只跟抠像主体: req.rotoOnly,
    exe: ctx.exe,
    work
  })
  try {
    emit('extract', 0, '正在检查 COLMAP…')
    let broken = await smokeTest(ctx.exe)
    if (broken && ctx.gpu) {
      // 加速版起不来、CPU 版好好的：这次用 CPU 版
      const cpu = colmapExe()
      if (cpu && !(await smokeTest(cpu))) {
        mainLog('colmap', 'warn', 'N 卡加速版起不来，改用 CPU 版', { 原因: broken })
        Object.assign(ctx, { exe: cpu, gpu: null, env: undefined, gpuFallback: broken })
        broken = null
      }
    }
    if (broken) return { ok: false, message: broken }
    if (ctx.gpu) {
      // 模型拷进工作目录、参数传相对路径（库目录多半带中文，COLMAP 的命令行按系统代码页解析）
      const models = join(work, 'models')
      mkdirSync(models, { recursive: true })
      copyFileSync(ctx.gpu.aliked, join(models, 'aliked-n16rot.onnx'))
      copyFileSync(ctx.gpu.matcher, join(models, 'bruteforce-matcher.onnx'))
    }
    const { ffmpeg } = await resolveBinaries()
    if (!ffmpeg) return { ok: false, message: '没有找到 ffmpeg，抽不了帧' }
    const q = COLMAP_QUALITY[req.quality]
    // 磁盘：图（长边 1280 的 JPEG 约 150 KB）+ 数据库（每个特征约 200 字节）+ 余量
    const need = req.count * ((q.maxSide * q.maxSide) / 8 + q.maxFeatures * 200) * 2
    try {
      const disk = statfsSync(work)
      const free = Number(disk.bavail) * Number(disk.bsize)
      if (free < need) return { ok: false, message: `临时目录所在的盘只剩 ${(free / 1048576).toFixed(0)} MB，跟踪这段大约要 ${(need / 1048576).toFixed(0)} MB（${work}）` }
    } catch {
      // 查不了就照常跑
    }
    const video = await probeVideo(req.path)
    emit('extract', 0, '正在抽帧…')
    const frameOf = await extractFrames(ctx, ffmpeg, { path: req.path, fps: req.fps, first: req.first, last: req.last, step: req.step, count: req.count, maxSide: q.maxSide })
    // 抽帧尺寸：从第一张图的长边推（scale 只缩不放，长边 = min(maxSide, 原长边)；短边按比例取偶数）
    const long = Math.min(q.maxSide, Math.max(video.width, video.height))
    const size: Probe =
      video.width >= video.height
        ? { width: long, height: 2 * Math.round((long * video.height) / video.width / 2) }
        : { width: 2 * Math.round((long * video.width) / video.height / 2), height: long }
    // 已知焦距：35mm 等效（按画面对角线）→ 抽帧像素
    const focalPx = req.focal35 ? (req.focal35 / 43.267) * Math.hypot(size.width, size.height) : null
    // 遮罩：人物（按人脸）/ 智能抠像的主体，遮住的地方不取特征点（显卡退回 CPU 重来时遮罩目录还在，照样用）
    let maskStats: ColmapMaskStats | undefined
    if (req.people || req.roto.length) {
      const t0 = Date.now()
      emit('extract', 0.9, req.people ? '正在找画面里的人…' : '正在写抠像遮罩…')
      const masks = await writeColmapMasks({
        work,
        ffmpeg,
        file: req.path,
        fps: req.fps,
        first: req.first,
        step: req.step,
        count: req.count,
        frameOf,
        people: req.people,
        roto: req.roto,
        rotoOnly: req.rotoOnly,
        cancelled: () => job.cancelled,
        progress: (fraction, text) => emit('extract', 0.9 + 0.1 * fraction, text)
      })
      if (job.cancelled) throw new Cancelled()
      ctx.maskDir = masks.dir
      maskStats = masks.stats
      ms.masks = Date.now() - t0
    }
    await featuresAndMatches(ctx, req.quality, focalPx, size)
    emit('map', 0, '正在重建场景…')
    const mapped = await reconstruct(ctx, req.count, Boolean(focalPx), q.lean)
    emit('refine', 0, '正在按针孔摄像机精修…')
    const refined = await refinePinhole(ctx, mapped, Boolean(focalPx))
    emit('read', 0, '正在读取结果…')
    const cameras = readCameras(readFileSync(join(refined.dir, 'cameras.bin')))
    const camera = cameras[0]
    if (!camera) throw new StepError('COLMAP 的结果里没有相机')
    const images = readImages(readFileSync(join(refined.dir, 'images.bin')))
    const points = readPoints3D(readFileSync(join(refined.dir, 'points3D.bin')))
    const built = buildSolve({
      camera: camera.model === MODEL_SIMPLE_RADIAL ? toSimplePinhole(camera) : camera,
      // 变焦：每张图一个相机，每帧焦距按各自的相机取
      ...(req.zoom ? { cameras: new Map(cameras.map((cam) => [cam.id, cam])) } : {}),
      images,
      points,
      frameOf,
      count: req.count,
      first: req.first,
      step: req.step,
      fps: req.fps,
      videoWidth: video.width,
      videoHeight: video.height,
      maxPoints: MAX_POINTS,
      maxPointError: MAX_POINT_ERROR,
      minSupport: MIN_FRAME_POINTS
    })
    const secs = ((Date.now() - began) / 1000).toFixed(0)
    let zoomRange: { min: number; max: number } | undefined
    if (built.solve.focalsPx) {
      const good = Array.from(built.solve.focalsPx).filter((v) => Number.isFinite(v))
      if (good.length) zoomRange = { min: Math.min(...good), max: Math.max(...good) }
    }
    built.solve.message =
      `COLMAP ${mapped.mapper === 'global' ? '全局' : '增量式'}重建${ctx.gpu ? '（N 卡加速）' : ctx.accurate ? '（精确模式）' : ''}：${built.registered} / ${req.count} 帧解出` +
      `${built.weak ? `（另有 ${built.weak} 帧点太少，按前后帧补）` : ''}，` +
      `${built.solve.points.length / 3} 个点，平均误差 ${built.meanError.toFixed(2)} px（抽帧 ${camera.width}×${camera.height}）` +
      `${refined.refined ? '' : '；针孔精修没成功，用的是忽略畸变的结果'}；用时 ${secs} 秒` +
      (zoomRange ? `；变焦：每帧单独解焦距（${zoomRange.min.toFixed(0)}–${zoomRange.max.toFixed(0)} px）` : '') +
      maskNote(req, maskStats) +
      `${ctx.gpuFallback ? `；显卡加速没跑起来（${ctx.gpuFallback.slice(0, 120)}），这次按 CPU 跑的` : ''}`
    emit('read', 1, '完成')
    mainLog('colmap', 'info', '摄像机跟踪完成', {
      重建: mapped.mapper,
      显卡: Boolean(ctx.gpu),
      显卡没跑起来: ctx.gpuFallback,
      解出: built.registered,
      点太少: built.weak,
      帧: req.count,
      点: built.solve.points.length / 3,
      误差px: Number(built.meanError.toFixed(3)),
      焦距px: Number(built.solve.focalPx.toFixed(2)),
      精修前焦距px: Number(refined.focalBefore.toFixed(2)),
      k1: Number(refined.k1.toFixed(4)),
      毫秒: ms
    })
    return {
      ok: true,
      solve: built.solve,
      stats: {
        frames: frameOf.size,
        registered: built.registered,
        points: built.solve.points.length / 3,
        mapper: mapped.mapper,
        engine: ctx.gpu ? 'gpu' : 'cpu',
        gpuFallback: ctx.gpuFallback,
        focalBefore: refined.focalBefore,
        k1: refined.k1,
        ...(maskStats ? { masks: maskStats } : {}),
        ...(ctx.accurate ? { accurate: true } : {}),
        ...(zoomRange ? { zoom: zoomRange } : {}),
        ms
      }
    }
  } catch (error) {
    if (error instanceof Cancelled || job.cancelled) return { ok: false, message: '已取消跟踪', cancelled: true }
    if (!(error instanceof StepError)) mainError('colmap', '摄像机跟踪出错', error, { 毫秒: ms })
    else mainLog('colmap', 'warn', '摄像机跟踪失败', { 原因: error.message, 毫秒: ms })
    mainCount('colmap.trackFailed')
    return { ok: false, message: message(error) }
  } finally {
    current = null
    if (process.env.KB_KEEP_CAMTRACK !== '1') {
      try {
        rmSync(work, { recursive: true, force: true })
      } catch (error) {
        mainLog('colmap', 'debug', '临时目录删不掉（下次启动时清）', { work, detail: message(error) })
      }
    }
  }
}
