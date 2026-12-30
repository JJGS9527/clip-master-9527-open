import { existsSync, readdirSync, rmSync, statSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { nearestRatio } from '../shared/cloudMedia'
import {
  LOCAL_VIDEO_RATIOS,
  localVideoFrames,
  localVideoProfile,
  localVideoSize,
  type LocalVideoProfile
} from '../shared/localVideo'
import { SD_COMPONENT_DIRS, SD_STYLE_DIRS, sdPatternRegExp } from '../shared/sdFolders'
import { SD_FLASH_ATTN_MODE_BUILD, sdEngineAtLeast } from '../shared/enginePacks'
import type { VideoGenPhase, VideoGenRequest, VideoGenResult } from '../shared/videoGen'
import { loadApiSettings } from './apiSettingsStore'
import { releaseAudioCaptionGpu } from './audioCaption'
import { ffmpegEncoderList, runFfmpeg, runFfprobeJson } from './ffmpeg'
import { mainCount, mainError, mainLog } from './fileLog'
import { releaseLlamaGpu } from './llamaServer'
import {
  asciiMirrorEngineDir,
  asciiMirrorFile,
  asciiSafeOutDir,
  buildSdEnv,
  resolveSdEngine,
  resolveSdModelPath,
  sdEngineInstalled
} from './localRuntime'
import { explainNativeFailure, failureText, nvidiaInfo } from './nativeFailure'
import { cloudMediaDir, tempStampDir } from './paths'
import { runLogged } from './runLog'
import { sdExclusive } from './sdGenerate'
import { stopSdServer } from './sdServer'

/**
 * 本机显卡生视频：stable-diffusion.cpp 的 `sd-cli -M vid_gen`（Wan2.1 / Wan2.2 / HunyuanVideo 1.5）。
 *
 * 和云端生视频走同一个入口（main/videoGen.ts 的 generateVideo 按 providerId === 'sd' 分过来），
 * 结果形状也一样：一个 mp4 放在 cloud-media 暂存，由 index.ts 的 adoptResultPaths 搬进工程缓存「AI视频」。
 *
 * 流程：挑组件（规格表 shared/localVideo.ts）→ 首帧 / 尾帧 / 参考图裁成目标尺寸的 PNG →
 * sd-cli 写 PNG 序列帧 → ffmpeg 编成 H.264 mp4。不让引擎直接写 .avi / .webm：
 * avi 是 MJPEG、webm 在时间线上拖动卡（教程那批 WebM 素材踩过），都得再转一次。
 *
 * 显存：8GB / 12GB 卡靠「权重放内存 + VAE 分块解码」才跑得动（设置里的「生视频显存策略」，默认按显存自动选）。
 * 和出图排同一条队（sdExclusive），开跑前把常驻的出图服务、本机对话模型、听音模型都关掉，让出显存。
 */

/** 子进程超时：要短于 preload 里 videoGen:generate 的 IPC 超时（90 分钟），引擎先停、界面才收得到原因 */
export const SD_VIDEO_TIMEOUT_MS = 85 * 60_000

type Emit = (phase: VideoGenPhase, ratio: number, label: string) => void

/** Wan 官方的反向提示词（docs/wan.md 示例里那句）；cfg 1 的蒸馏版用不上 */
const WAN_NEGATIVE =
  '色调艳丽，过曝，静态，细节模糊不清，字幕，风格，作品，画作，画面，静止，整体发灰，最差质量，低质量，JPEG压缩残留，丑陋的，残缺的，多余的手指，' +
  '画得不好的手部，画得不好的脸部，畸形的，毁容的，形态畸形的肢体，手指融合，静止不动的画面，杂乱的背景，三条腿，背景人很多，倒着走'

const UNFINISHED_DOWNLOAD = /\.(part|tmp|download|crdownload)$/i

function fail(request: VideoGenRequest, message: string, extra: Partial<VideoGenResult> = {}): VideoGenResult {
  return { ok: false, message, providerId: request.providerId, modelId: request.modelId, ...extra }
}

function findIn(roots: string[], patterns: string[]): string {
  const regs = patterns.map((pattern) => sdPatternRegExp(pattern))
  for (const root of roots) {
    if (!root || !existsSync(root)) continue
    let names: string[] = []
    try {
      names = readdirSync(root).filter((name) => !UNFINISHED_DOWNLOAD.test(name))
    } catch {
      continue
    }
    for (const reg of regs) {
      const hit = names.find((name) => reg.test(name))
      if (hit) return join(root, hit)
    }
  }
  return ''
}

type Components = { vae: string; t5xxl: string; llm: string; clipVision: string; highNoise: string }

/** 按规格表挑配套文件；缺了哪个就返回哪个的中文说明 */
function pickComponents(
  profile: LocalVideoProfile,
  modelDir: string,
  styleDir: string,
  clipVisionPath: string
): { found: Components; missing: string[] } {
  const roots = SD_COMPONENT_DIRS.map((name) => join(modelDir, name))
  const missing: string[] = []
  const vae = findIn(roots, profile.vae)
  if (!vae) missing.push(`视频 VAE（${profile.vae[0]}*）`)
  const t5xxl = findIn(roots, profile.t5xxl)
  if (!t5xxl) missing.push(`文本编码器（${profile.t5xxl[0]}*）`)
  const llm = profile.llm ? findIn(roots, profile.llm) : ''
  if (profile.llm && !llm) missing.push(`多模态文本编码器（${profile.llm[0]}*）`)
  let clipVision = ''
  if (profile.clipVision) {
    const manual = clipVisionPath.trim()
    // 设置里填的 CLIP Vision 是给 IP-Adapter 用的（ViT-H 那个也是 clip_vision_h），文件名对得上才拿来用
    clipVision =
      (manual && existsSync(manual) && /clip_vision_h/i.test(basename(manual)) ? manual : '') ||
      findIn(
        [...roots, styleDir, ...SD_STYLE_DIRS.map((name) => join(modelDir, name)), ...SD_STYLE_DIRS.map((name) => join(styleDir, name))],
        ['clip_vision_h']
      )
    if (!clipVision) missing.push('图像编码器 CLIP Vision H（clip_vision_h*）')
  }
  let highNoise = ''
  if (profile.highNoiseFile) {
    const file = profile.highNoiseFile
    highNoise = [join(modelDir, 'components', file), join(modelDir, file), ...roots.map((root) => join(root, file))].find((path) => existsSync(path)) ?? ''
    if (!highNoise) missing.push(`高噪专家（${file}）`)
  }
  return { found: { vae, t5xxl, llm, clipVision, highNoise }, missing }
}

/** 图片宽高（ffprobe）；读不到返回 null */
async function imageSize(path: string): Promise<{ width: number; height: number } | null> {
  try {
    const info = (await runFfprobeJson(path)) as { streams?: Array<{ width?: number; height?: number }> }
    const stream = (info.streams ?? []).find((item) => Number(item.width) > 0 && Number(item.height) > 0)
    return stream ? { width: Number(stream.width), height: Number(stream.height) } : null
  } catch {
    return null
  }
}

/** 输入图裁成正好 width×height 的 PNG（等比铺满再居中裁），sd-cli 不用再猜怎么缩放 */
async function fitImage(src: string, dest: string, width: number, height: number): Promise<void> {
  await runFfmpeg(
    ['-y', '-i', src, '-frames:v', '1', '-vf', `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`, dest],
    undefined,
    { 用途: '本机生视频输入图', 尺寸: `${width}x${height}` }
  )
}

/** 帧序列 → mp4（H.264 yuv420p，时间线上拖动流畅） */
async function encodeFrames(framesDir: string, fps: number, out: string): Promise<void> {
  const encoders = await ffmpegEncoderList().catch(() => '')
  const codec = /libx264/.test(encoders)
    ? ['-c:v', 'libx264', '-preset', 'medium', '-crf', '16']
    : /h264_nvenc/.test(encoders)
      ? ['-c:v', 'h264_nvenc', '-preset', 'p5', '-rc', 'vbr', '-cq', '18', '-b:v', '0']
      : ['-c:v', 'libopenh264', '-b:v', '12M']
  await runFfmpeg(
    ['-y', '-framerate', String(fps), '-start_number', '0', '-i', join(framesDir, 'frame_%04d.png'), ...codec, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out],
    undefined,
    { 用途: '本机生视频编码', fps }
  )
}

/**
 * 本机生一条视频。`signal` 断了就杀子进程（排队中的直接不跑）。
 * 不抛异常：失败一律回 ok:false + 给用户看的原因和办法。
 */
export function generateLocalVideo(request: VideoGenRequest, emit: Emit, signal: AbortSignal): Promise<VideoGenResult> {
  return sdExclusive(
    () => (signal.aborted ? Promise.resolve(fail(request, '已取消', { cancelled: true })) : runLocalVideo(request, emit, signal)),
    (reason) => emit('queued', 0.02, reason), signal, request.modelId
  ).catch((error: unknown) => fail(request, signal.aborted ? '已取消' : error instanceof Error ? error.message : String(error),
    { cancelled: signal.aborted || (error instanceof Error && error.name === 'AbortError') }))
}

async function runLocalVideo(request: VideoGenRequest, emit: Emit, signal: AbortSignal): Promise<VideoGenResult> {
  const started = Date.now()
  const profile = localVideoProfile(request.modelId)
  if (!profile) return fail(request, `「${request.modelId}」不是本机能生视频的模型`)
  if (!profile.modes.includes(request.mode)) return fail(request, `「${request.modelId}」不支持这种玩法（它能做：${profile.modes.join(' / ')}）`)
  const settings = await loadApiSettings()
  const fields = settings.providers.sd?.fields ?? {}
  emit('prepare', 0.02, '检查引擎和模型…')
  const engine = await resolveSdEngine(fields)
  if (!engine.binary) {
    mainCount('sdVideo.noBinary')
    return fail(request, '没有找到 sd-cli，本机生不了视频', {
      hint: '去「API 配置 → Stable Diffusion.cpp → 引擎配置 → 下载引擎」装 CUDA 版（N 卡）或 Vulkan 版'
    })
  }
  const modelDir = fields.modelDir?.trim() || ''
  const modelFile = resolveSdModelPath(modelDir, profile.id)
  if (!modelFile) {
    mainCount('sdVideo.modelNotFound')
    return fail(request, `这台电脑还没有下载视频模型「${profile.id}」`, {
      hint: `去「API 配置 → Stable Diffusion.cpp」的模型列表里点「${profile.id}」旁边的「下载」（配套的 VAE / 文本编码器会一起下）。模型目录：${modelDir || '未设置'}`
    })
  }
  const styleDir = fields.styleDir?.trim() || ''
  const { found, missing } = pickComponents(profile, modelDir, styleDir, fields.clipVisionPath ?? '')
  if (missing.length) {
    mainCount('sdVideo.componentsMissing')
    mainError('sdVideo', '缺配套文件，没有开始生视频', undefined, { modelId: profile.id, 缺: missing, modelDir })
    return fail(request, `缺少配套文件，没有开始生成：${missing.join('、')}`, {
      hint: `去「API 配置 → Stable Diffusion.cpp」再点一次「${profile.id}」的「下载」，会只补缺的那几个文件（已经下好的不重下）。`
    })
  }

  // ---- 尺寸、帧数 ----
  const resolution = profile.resolutions.includes(request.resolution as never) ? (request.resolution as string) : profile.defaultResolution
  const usesImage = request.mode === 'i2v' || request.mode === 'flf2v'
  const firstSrc = usesImage ? request.firstFrame : request.mode === 'r2v' ? request.referenceImages?.[0] : undefined
  if (usesImage && !firstSrc) return fail(request, '图生视频 / 首尾帧要先接一张首帧图')
  if (request.mode === 'flf2v' && !request.lastFrame) return fail(request, '首尾帧要再接一张尾帧图')
  if (request.mode === 'r2v' && !firstSrc) return fail(request, '参考图生视频要接一张参考图')
  let ratio = LOCAL_VIDEO_RATIOS.includes(request.aspectRatio ?? '') ? (request.aspectRatio as string) : '16:9'
  if (usesImage && firstSrc) {
    // 图生视频：比例跟随首帧（挑最近的一档），和云端那几家的规矩一致
    const size = await imageSize(firstSrc)
    if (size) ratio = nearestRatio(size.width, size.height, LOCAL_VIDEO_RATIOS)
  }
  const { width, height } = localVideoSize(resolution, ratio)
  const seconds = request.durationSec && request.durationSec > 0 ? request.durationSec : profile.duration.default
  const frames = localVideoFrames(profile, seconds)

  // ---- 显存策略 ----
  const gpu = await nvidiaInfo().catch(() => null)
  const memoryMode = (fields.videoMemory ?? 'auto').trim()
  const lowMemory = memoryMode === 'low' || (memoryMode !== 'high' && (!gpu || gpu.vramMB < 20_000))
  const engineDirName = basename(dirname(engine.binary))
  const newEngine = sdEngineAtLeast(engineDirName, SD_FLASH_ATTN_MODE_BUILD) === true

  // ---- 工作目录（纯英文：中文路径会让 sd-cli 把参数读成乱码）----
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  const stampDir = tempStampDir('kb-video-gen', stamp)
  // 临时目录带中文时引擎写进同盘的纯英文目录；两个都要删（中文那个是空的）
  const workDir = asciiSafeOutDir(stampDir, `kb-video-gen-${stamp}`)
  const framesDir = join(workDir, 'frames')
  const cleanup = (): void => {
    for (const dir of new Set([workDir, stampDir])) {
      try {
        rmSync(dir, { recursive: true, force: true })
      } catch (error) {
        mainLog('sdVideo', 'debug', '清理生视频工作目录失败（不影响结果）', { dir, detail: error instanceof Error ? error.message : String(error) })
      }
    }
  }
  try {
    emit('prepare', 0.04, '准备输入图…')
    const inputs: string[] = []
    if (firstSrc) {
      const first = join(workDir, 'first.png')
      await fitImage(firstSrc, first, width, height)
      inputs.push('-i', first)
    }
    if (request.mode === 'flf2v' && request.lastFrame) {
      const last = join(workDir, 'last.png')
      await fitImage(request.lastFrame, last, width, height)
      inputs.push('--end-img', last)
    }
    if (signal.aborted) return fail(request, '已取消', { cancelled: true })

    const runDir = asciiMirrorEngineDir(engine.dir)
    const runRuntimeDir = engine.runtimeDir ? asciiMirrorEngineDir(engine.runtimeDir) : ''
    const runEngine = {
      ...engine,
      dir: runDir,
      runtimeDir: runRuntimeDir,
      binary: runDir !== engine.dir ? join(runDir, basename(engine.binary)) : engine.binary
    }
    const prompt = (request.prompt ?? '').trim()
    const negative = (request.negative ?? '').trim() || (profile.cfg > 1 && profile.family !== 'hunyuan15' ? WAN_NEGATIVE : '')
    const seed = request.seed && request.seed > 0 ? Math.round(request.seed) : -1
    const args = [
      '-M',
      'vid_gen',
      '--mmap',
      '--diffusion-model',
      asciiMirrorFile(modelFile),
      ...(found.highNoise ? ['--high-noise-diffusion-model', asciiMirrorFile(found.highNoise)] : []),
      '--vae',
      asciiMirrorFile(found.vae),
      '--t5xxl',
      asciiMirrorFile(found.t5xxl),
      ...(found.llm ? ['--llm', asciiMirrorFile(found.llm)] : []),
      ...(found.clipVision ? ['--clip_vision', asciiMirrorFile(found.clipVision)] : []),
      '-p',
      prompt || 'natural motion, cinematic, high quality',
      ...(negative ? ['-n', negative] : []),
      '-W',
      String(width),
      '-H',
      String(height),
      '--video-frames',
      String(frames),
      '--fps',
      String(profile.fps),
      '--steps',
      String(profile.steps),
      '--cfg-scale',
      String(profile.cfg),
      '--sampling-method',
      profile.sampler ?? 'euler',
      ...(profile.highNoiseSteps
        ? [
          '--high-noise-steps',
          String(profile.highNoiseSteps),
          '--high-noise-cfg-scale',
          String(profile.cfg),
          '--high-noise-sampling-method',
          profile.sampler ?? 'euler'
        ]
        : []),
      ...(profile.flowShift ? ['--flow-shift', String(profile.flowShift)] : []),
      '-s',
      String(seed),
      ...(newEngine ? ['--flash-attn', 'auto,diffusion=on'] : ['--diffusion-fa']),
      // 小显存：权重放内存、用到哪个搬哪个；VAE 分块（空间 + 时间）解码。720P 不管显存多大都分块，整段解码 24GB 也会爆
      ...(lowMemory ? ['--offload-to-cpu'] : []),
      ...(lowMemory || resolution === '720P' ? ['--vae-tiling', '--temporal-tiling'] : []),
      ...inputs,
      '-o',
      join(framesDir, 'frame_%04d.png')
    ]
    const totalSteps = profile.steps + (profile.highNoiseSteps ?? 0)
    mainLog('sdVideo', 'info', '开始本机生视频', {
      modelId: profile.id,
      玩法: request.mode,
      尺寸: `${width}x${height}`,
      帧数: frames,
      fps: profile.fps,
      总步数: totalSteps,
      显卡: gpu ? `${gpu.name} ${gpu.vramMB}MB` : '(没读到 N 卡信息)',
      显存策略: lowMemory ? '省显存' : '全放显存',
      引擎: engine.binary,
      组件: Object.fromEntries(Object.entries(found).map(([key, value]) => [key, value ? basename(value) : ''])),
      反向提示词: negative ? '有' : '无'
    })
    releaseLlamaGpu('生视频')
    releaseAudioCaptionGpu('生视频')
    stopSdServer('生视频要整张显卡')

    // ---- 进度：采样占 8%–88%（MoE 两个专家各打一条进度条，步数接着算），解码 88%–95%，编码 95%–100% ----
    let pending = ''
    let doneBefore = 0
    let lastStep = 0
    let lastTotal = 0
    let decoding = false
    const onText = (text: string): void => {
      const parts = (pending + text).split(/\r|\n/)
      pending = parts.pop() ?? ''
      if (pending.length > 4096) pending = pending.slice(-512)
      for (const raw of [...parts, pending]) {
        const line = raw.trim()
        if (!line) continue
        if (/decod(e|ing)/i.test(line) && /latent|vae|video/i.test(line)) {
          if (!decoding) emit('running', 0.88, 'VAE 解码…')
          decoding = true
          continue
        }
        const match = /(?:^|[|\s])(\d{1,4})\s*\/\s*(\d{1,4})(?=\s|$|\s*-)/.exec(line)
        if (!match || decoding || !/(?:it\/s|s\/it)/.test(line) || line.includes('#')) continue
        const step = Number(match[1])
        const total = Number(match[2])
        if (step < 1 || total < 1 || step > total || (step === lastStep && total === lastTotal)) continue
        // 步号回退 = 换了一个专家（高噪跑完换低噪）
        if (step < lastStep) doneBefore += lastTotal
        lastStep = step
        lastTotal = total
        const done = Math.min(totalSteps, doneBefore + step)
        emit('running', 0.08 + 0.8 * (done / Math.max(1, totalSteps)), `采样 ${done}/${totalSteps}`)
      }
    }
    emit('running', 0.06, `加载模型（${profile.id}，第一次要读十几 GB，几分钟）…`)
    let cancelled = false
    let child: import('node:child_process').ChildProcess | null = null
    const onAbort = (): void => {
      cancelled = true
      try {
        child?.kill()
      } catch {
        /* 已经退出 */
      }
    }
    signal.addEventListener('abort', onAbort)
    const result = await runLogged('sdVideo', runEngine.binary, args, {
      spawn: { cwd: runEngine.dir || undefined, env: buildSdEnv(runEngine) },
      timeoutMs: SD_VIDEO_TIMEOUT_MS,
      slowMs: 10 * 60_000,
      failOnNonZero: false,
      onStderr: onText,
      onStdout: (chunk) => onText(String(chunk)),
      onChild: (spawned) => {
        child = spawned
        if (signal.aborted) onAbort()
      },
      cancelled: () => cancelled,
      data: { model: profile.id, 尺寸: `${width}x${height}`, 帧数: frames }
    }).finally(() => signal.removeEventListener('abort', onAbort))
    if (cancelled || signal.aborted) return fail(request, '已取消', { cancelled: true })

    const frameFiles = existsSync(framesDir) ? readdirSync(framesDir).filter((name) => /^frame_\d+\.png$/i.test(name)) : []
    if (!frameFiles.length) {
      mainCount('sdVideo.failed')
      const otherAccelInstalled = await sdEngineInstalled(engine.engine === 'cuda12' ? 'vulkan' : 'cuda12').catch(() => false)
      const failure = explainNativeFailure(result, {
        engineName: `生视频引擎（sd.cpp ${engine.label}）`,
        accel: engine.engine === 'cuda12' ? 'cuda' : 'vulkan',
        gpu,
        settingsPath: 'API 配置 → Stable Diffusion.cpp → 引擎',
        otherAccelInstalled,
        smallerTry:
          resolution === '720P' || frames > 49
            ? `分辨率降到 480P、时长降到 3 秒${lowMemory ? '' : '，或把「生视频显存策略」改成「省显存」'}再试`
            : lowMemory
              ? undefined
              : '把「API 配置 → Stable Diffusion.cpp → 生视频显存策略」改成「省显存」再试',
        timeoutMinutes: Math.round(SD_VIDEO_TIMEOUT_MS / 60_000)
      })
      const text = failureText(failure)
      mainError('sdVideo', '本机生视频失败：没有产出帧', undefined, {
        modelId: profile.id,
        code: result.code,
        timedOut: result.timedOut,
        归类: failure.kind,
        原始报错行: failure.evidence || undefined,
        输出尾部: `${result.stdout}${result.stderr}`.replace(/\s+/g, ' ').slice(-800)
      })
      return fail(request, text.message, { hint: text.hint })
    }
    if (frameFiles.length < frames) {
      mainLog('sdVideo', 'warn', '产出的帧比请求的少', { 请求: frames, 实际: frameFiles.length })
    }
    emit('download', 0.95, `编码 mp4（${frameFiles.length} 帧）…`)
    const out = join(cloudMediaDir(), `video-sd-${profile.id}-${stamp}.mp4`)
    await encodeFrames(framesDir, profile.fps, out)
    if (!existsSync(out) || statSync(out).size < 1024) return fail(request, '帧都生成好了，但编码 mp4 失败', { hint: '看一下日志里 ffmpeg 那条的报错' })
    const elapsed = Math.round((Date.now() - started) / 1000)
    mainCount(`sdVideo.${profile.family}.ok`)
    mainLog('sdVideo', 'info', '本机生视频完成', { modelId: profile.id, 帧数: frameFiles.length, 尺寸: `${width}x${height}`, 耗时秒: elapsed, out })
    emit('done', 1, '完成')
    return {
      ok: true,
      path: out,
      message: `已用本机显卡（${profile.id}）生成视频，用时 ${Math.floor(elapsed / 60)} 分 ${elapsed % 60} 秒`,
      providerId: request.providerId,
      modelId: request.modelId,
      durationSec: Math.round((frameFiles.length / profile.fps) * 100) / 100,
      width,
      height
    }
  } catch (error) {
    if (signal.aborted) return fail(request, '已取消', { cancelled: true })
    mainCount('sdVideo.threw')
    mainError('sdVideo', '本机生视频异常', error, { modelId: profile.id })
    return fail(request, error instanceof Error ? error.message : '本机生视频失败')
  } finally {
    cleanup()
  }
}
