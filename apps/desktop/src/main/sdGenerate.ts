import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import { releaseLlamaGpu } from './llamaServer'
import { releaseAudioCaptionGpu } from './audioCaption'
import { basename, dirname, isAbsolute, join } from 'node:path'
import type {
  CanvasImageProgress,
  CanvasImageRequest,
  CanvasImageResult,
  SdStyleAssets
} from '../shared/canvasImage'
import { loadApiSettings } from './apiSettingsStore'
import {
  asciiFileName,
  asciiMirrorDir,
  asciiMirrorEngineDir,
  asciiMirrorFile,
  asciiOutFile,
  asciiSafeOutDir,
  buildSdEnv,
  installedSdModelIds,
  moveOutOfAsciiDir,
  resolveSdEngine,
  resolveSdModelPath,
  sdEngineInstalled
} from './localRuntime'
import { explainNativeFailure, failureText, nvidiaInfo } from './nativeFailure'
import { ALPHA_OVERLAY_MIN, CONTROLNET_PACKS, SD_HIRES_UPSCALERS, SD_SAMPLERS, SD_SCHEDULERS } from '../shared/canvasImage'
import {
  SD_COMPONENT_DIRS,
  SD_STYLE_DIRS,
  sdFamilyComponentsFor,
  sdHiresSigmas,
  sdPatternRegExp,
  sdSupportsControlNet,
  sdSupportsIpAdapter,
  sdTransparentPrompt,
  sdUnetBase,
  type SdComponentRole
} from '../shared/sdFolders'
import { mainCount, mainError, mainLog, mainSpan } from './fileLog'
import { measureAlphaCoverage } from './imageAlpha'
import { registerMediaRoot, tempWorkDir } from './paths'
import { runLogged } from './runLog'
import { SD_FLASH_ATTN_MODE_BUILD, sdEngineAtLeast, sdEngineBuildOf } from '../shared/enginePacks'

import { withModel, localInference } from './modelResources'

const imageRequests = new Set<string>()
let sdQueueDepth = 0
/** 出图队列里有没有任务（听音写描述开服务前看这个，忙就等，见 audioCaption.ts） */
export function sdQueueBusy(): boolean {
  return sdQueueDepth > 0
}

/**
 * 出图子进程的超时。
 *
 * 必须**短于** preload 那边 `canvas:generate` 的 IPC 超时，否则渲染层先报超时、
 * 引擎还在后台烧显存，用户点第二次就排起两个进程。两处的关系写在这里，改一处要想到另一处。
 */
export const SD_GENERATE_TIMEOUT_MS = 20 * 60 * 1000

/**
 * 在跑的出图子进程，按 requestId 索引。
 *
 * 出图动辄几十秒到几分钟，没有取消的话用户只能干等（或者关软件）。
 * 前端生成 requestId 一起传进来，点取消时走 cancelCanvasImage(requestId) 把进程杀掉。
 * 已经排队但还没开跑的请求也要能取消 —— 所以取消集合是独立的一份，
 * 轮到它执行时先看自己是不是已经被取消了。
 */
const running = new Map<string, import('node:child_process').ChildProcess>()
const cancelled = new Set<string>()

/** 进度回调（由 index.ts 注入，往渲染层推 canvas:generateProgress） */
type ProgressSink = (progress: CanvasImageProgress) => void
export function cancelCanvasImage(requestId: string): boolean {
  const id = requestId.trim()
  if (!id || !imageRequests.has(id)) return false
  if (localInference.cancelKey('image:' + id)) return true
  cancelled.add(id)
  const child = running.get(id)
  if (child) {
    mainLog('sd', 'info', '取消出图：结束子进程', { requestId: id, pid: child.pid })
    mainCount('sd.generate.cancelled')
    try {
      child.kill()
    } catch (error) {
      mainError('sd', '取消出图时 kill 失败', error, { requestId: id })
      return false
    }
    return true
  }
  /**
   * 服务端通道的取消走 HTTP（没有子进程可杀），所以这里也要转一手。
   * 动态 import：避免 sdGenerate 和 sdServer 互相静态引用成环。
   */
  void import('./sdServer').then(({ cancelSdServerJob }) => cancelSdServerJob(id))
  // 还在队列里没开跑：标记一下，轮到它时直接跳过
  mainLog('sd', 'info', '取消出图：请求还在排队，已标记跳过', { requestId: id })
  return true
}

export async function sdExclusive<T>(
  fn: () => Promise<T>, onQueued: (reason: string) => void, signal: AbortSignal, model?: string
): Promise<T> {
  sdQueueDepth++
  try {
    return await withModel('video', { signal, onQueued, model }, fn)
  } finally {
    sdQueueDepth--
  }
}

export async function generateCanvasImageQueued(
  request: CanvasImageRequest, progressSink?: ProgressSink
): Promise<CanvasImageResult> {
  if (request.engine === 'cloud') return generateCanvasImage(request, progressSink)
  const id = request.requestId?.trim()
  if (id && imageRequests.has(id)) return { ok: false, message: '出图任务标识重复' }
  if (id) imageRequests.add(id)
  sdQueueDepth++
  try {
    const fields = (await loadApiSettings()).providers.sd?.fields ?? {}
    if (id && cancelled.has(id)) return { ok: false, message: '已取消' }
    const model = request.modelId?.trim() || fields.defaultImageModel?.trim() || 'sd15'
    const file = resolveSdModelPath(fields.modelDir || '', model)
    return await withModel('image', {
      key: id ? 'image:' + id : undefined, model, file, offload: sdFamilyComponentsFor(model).offload,
      width: request.width, height: request.height
    }, () => generateCanvasImage({ ...request, modelId: model }, progressSink))
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) }
  } finally {
    sdQueueDepth--
    if (id) {
      imageRequests.delete(id)
      cancelled.delete(id)
    }
  }
}

function clampInt(value: number | undefined, min: number, max: number, fallback: number): number {
  const n = Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, Math.round(n)))
}

function clampFloat(value: number | undefined, min: number, max: number, fallback: number): number {
  const n = Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

/** 没下完的下载文件：挑配套文件时一律跳过（半截文件被挑中会报张量不匹配，看不出是下载没完） */
const UNFINISHED_DOWNLOAD = /\.(part|tmp|download|crdownload)$/i

function listDirsFiles(dir: string): string[] {
  try {
    return readdirSync(dir).filter((name) => !UNFINISHED_DOWNLOAD.test(name))
  } catch {
    return []
  }
}

function findInDirs(dirs: string[], pattern: RegExp): string {
  for (const dir of dirs) {
    if (!dir || !existsSync(dir)) continue
    const hit = listDirsFiles(dir).find((name) => pattern.test(name))
    if (hit) return join(dir, hit)
  }
  return ''
}

function findComponent(roots: string[], patterns: RegExp[]): string | null {
  for (const root of roots) {
    if (!existsSync(root)) continue
    let entries: string[] = []
    try {
      entries = readdirSync(root).filter((name) => !UNFINISHED_DOWNLOAD.test(name))
    } catch {
      continue
    }
    for (const pattern of patterns) {
      const hit = entries.find((name) => pattern.test(name))
      if (hit) return join(root, hit)
    }
  }
  return null
}

/**
 * 一次出图要用到的「引擎 + 模型 + 组件 + 上下文参数」，**sd-cli 和 sd-server 共用**。
 *
 * 为什么要抽出来：sd-server 的模型是**启动时加载**的，它的启动参数就是这里的
 * contextArgs。如果服务端自己再解析一遍，家族判定和组件挑选就会有两份实现 ——
 * 以后加一个新模型家族，只改一处就会出现「CLI 能跑、服务端跑不了」这种最难查的问题。
 */
export type SdRunContext = {
  fields: Record<string, string>
  /**
   * 已镜像到纯英文目录的引擎（中文路径会让 sd-cli 把参数读成乱码）。
   * 类型跟着 resolveSdEngine 走 —— buildSdEnv 要的是完整的 SdEngineInfo，
   * 这里自己写一个窄结构会对不上。
   */
  runEngine: Awaited<ReturnType<typeof resolveSdEngine>>
  /** 镜像前的引擎目录，只用于日志里对账 */
  originalEngineDir: string
  modelDir: string
  modelId: string
  modelPath: string
  family: ReturnType<typeof sdFamilyComponentsFor>
  resolvedRoles: { vae: string; llm: string; mmproj: string; clipL: string; clipG: string; t5xxl: string }
  /** 用了非家族官配的角色（能跑，但画面不对时这是第一嫌疑） */
  fallbackRoles: string[]
  /** 用户手动指定的角色 */
  manualRoles: string[]
  /** 风格资产搜索目录（IP-Adapter / clip_vision / ControlNet / LoRA） */
  styleRoots: string[]
  loraDir: string
  /** 要追加到提示词末尾的 `<lora:名:权重>`（sd-cli 走这条；服务端不支持提示词里的 lora 标签） */
  loraTag: string
  /** LoRA 文件名（服务端要的是结构化的 lora 数组，不是提示词标签） */
  loraFile: string
  loraWeight: number
  flags: {
    isOvis: boolean
    isZImage: boolean
    isQwenImage: boolean
    /** Qwen-Image 2.1 / Turbo（按家族表认；isQwenImage 不含它） */
    isQwenImage21: boolean
    isFlux2: boolean
    isFlux: boolean
    isChroma: boolean
    isSd35: boolean
    isSdxl: boolean
    needsDiffusion: boolean
  }
  /**
   * 上下文参数：`--mmap` + 主模型 + VAE + 各编码器 + LoRA 目录。
   * sd-cli 直接拿去当前缀，sd-server 拿去当启动参数。
   */
  contextArgs: string[]
}

export async function resolveSdRun(
  request: CanvasImageRequest
): Promise<{ ok: true; ctx: SdRunContext } | { ok: false; result: CanvasImageResult }> {
  const settings = await loadApiSettings()
  const fields = settings.providers.sd?.fields ?? {}
  const engine = await resolveSdEngine(fields)
  if (!engine.binary) {
    mainCount('sd.noBinary')
    return {
      ok: false,
      result: { ok: false, message: '没有找到 sd-cli，请先在「API配置 → Stable Diffusion.cpp」里设置引擎（「引擎配置 → 下载引擎」能直接装 CUDA 版）' }
    }
  }
  const modelDir = fields.modelDir?.trim() || ''
  const modelId = request.modelId?.trim() || fields.defaultImageModel?.trim() || 'sd15'
  /**
   * 视频模型（LTX 这类）拿来出图：直接说清楚，别让引擎去加载 20GB 再吐一屏看不懂的错。
   * 本机扫到的 LTX 文件现在按「视频」列（scanSdModels 看家族表的 video），出图下拉里选不到；
   * 但设置里的「默认文生图模型」是手填的文本框，填进视频模型的 id 照样会走到这里。
   */
  const family = sdFamilyComponentsFor(modelId)
  if (family.video) {
    mainCount('sd.videoModelForImage')
    return {
      ok: false,
      result: {
        ok: false,
        message: `「${modelId}」是视频模型（${family.label}），不能用来出图`,
        hint:
          '视频模型在 AI 画布的「视频」节点里用（AI 对话里是 generate_video）。出图请换成图像模型（例如 qwen-image-2.1-turbo、flux2-klein-4b、z-image-turbo）。'
      }
    }
  }
  /**
   * 引擎版本：按**实际要跑的那个 sd-cli** 所在目录认（设置里的 sd-cli 路径可以指到 engineDir 以外）。
   * 家族要求的最低版本（Qwen-Image 2.1 要 1d0a58a 起）认得出不够就别开跑 —— 旧引擎不认这个架构，
   * 报出来的像「组件不对 / 张量对不上」，用户会去换组件。认不出版本的目录不拦（见 sdEngineAtLeast）。
   */
  const engineDirName = basename(engine.binary ? dirname(engine.binary) : engine.dir)
  if (family.minBuild && sdEngineAtLeast(engineDirName, family.minBuild) === false) {
    mainCount('sd.engineTooOld')
    const current = sdEngineBuildOf(engineDirName)
    mainError('sd', '引擎版本太旧，拒绝出图', undefined, { modelId, 家族: family.key, 要求: family.minBuild, 当前: current?.build, 引擎: engine.binary })
    return {
      ok: false,
      result: {
        ok: false,
        message: `「${modelId}」（${family.label}）要 sd.cpp ${family.minBuild} 或更新的出图引擎，现在用的是 ${current?.build ?? '旧版'}（${current?.variant ?? engine.engine}）`,
        hint:
          '去「API 配置 → Stable Diffusion.cpp → 引擎配置 → 下载引擎」装新版（CUDA 版和 Vulkan 版都有），装好后会自动改用新版，不用改设置。' +
          '模型和组件不用重下。',
        used: { modelId, family: family.key, components: [], mode: 'text2img' }
      }
    }
  }
  /**
   * flash attention 的开法跟着引擎版本走。
   *
   * DiT 家族一律要在**扩散模型**上开 FA（为什么见下面 contextArgs 那段：1088×1920 不开必挂）。
   * 老引擎（7f410a3）只有 `--diffusion-fa`；1d0a58a 起有 `--flash-attn`（默认 auto：CUDA 上扩散模型、文本编码器、VAE 都开），
   * 而 `--diffusion-fa` 成了「--flash-attn off,diffusion=on」的别名 —— 照旧传它会把文本编码器和 VAE 的 FA 关掉。
   * 所以新引擎传 `auto,diffusion=on`：其余模块交给 auto，扩散模型照旧强制开（Vulkan 上 auto 不一定开）。
   * 认不出版本的目录按老参数走：新引擎也认 `--diffusion-fa`（只是多一条弃用提示），老引擎不认 `--flash-attn`。
   */
  const flashAttnArgs =
    sdEngineAtLeast(engineDirName, SD_FLASH_ATTN_MODE_BUILD) === true ? ['--flash-attn', 'auto,diffusion=on'] : ['--diffusion-fa']
  const resolvedModel = resolveSdModelPath(modelDir, modelId)
  if (!resolvedModel) {
    mainCount('sd.modelNotFound')
    /**
     * 告诉用户手上有哪些：2026-11-25 用户装的是 flux2-klein-base-4b，画布里选的是 flux2-klein-4b，
     * 名字只差一个 base，只看「请先下载模型」根本想不到是选错了。
     */
    const installed = (await installedSdModelIds(modelDir)).filter((id) => !sdFamilyComponentsFor(id).video)
    const near = installed.find((id) => id.replace(/-base\b|-turbo\b|-distill\w*/g, '') === modelId.replace(/-base\b|-turbo\b|-distill\w*/g, ''))
    return {
      ok: false,
      result: {
        ok: false,
        message: `这台电脑还没有下载出图模型「${modelId}」`,
        hint: [
          near ? `你装的是「${near}」，和「${modelId}」不是同一个模型：在出图面板的模型下拉里改选「${near}」就能出图。` : '',
          installed.length && !near ? `已经装好的出图模型：${installed.join('、')}，可以在模型下拉里改选其中一个。` : '',
          `要用「${modelId}」的话，到「API 配置 → Stable Diffusion.cpp」的模型列表里点它旁边的「下载」。`,
          !installed.length ? `模型目录（${modelDir || '未设置'}）里现在一个出图模型都没有。` : ''
        ]
          .filter(Boolean)
          .join('')
      }
    }
  }
  /**
   * 中文路径会让 sd-cli 把参数读成乱码（实测报 file ... not found），
   * 所以 exe/dll、模型、组件、参考图统统先镜像到同盘纯英文目录（硬链接，秒完成）。
   */
  const runDir = asciiMirrorEngineDir(engine.dir)
  const runRuntimeDir = engine.runtimeDir ? asciiMirrorEngineDir(engine.runtimeDir) : ''
  const runEngine = {
    ...engine,
    dir: runDir,
    runtimeDir: runRuntimeDir,
    binary: runDir !== engine.dir && engine.binary ? join(runDir, basename(engine.binary)) : engine.binary
  }
  const modelPath = asciiMirrorFile(resolvedModel)

  // 组件搜索目录对齐 ComfyUI 的分类表（含别名目录）
  const roots = SD_COMPONENT_DIRS.map((name) => join(modelDir, name)).filter(Boolean)
  const lower = modelId.toLowerCase()
  const isOvis = lower.includes('ovis')
  const isZImage = /z[_-]?image/.test(lower)
  /**
   * Qwen-Image 2.1 按**家族表**认（名字里也含 qwen-image，下面老 Qwen-Image 的判断要把它排除掉）：
   * 两代的文本编码器（Qwen3-VL-8B / Qwen2.5-VL）和 mmproj 规矩都不一样，混成一个判断迟早下发错的组件。
   */
  const isQwenImage21 = family.key.startsWith('qwenimage21')
  const isQwenImage = !isQwenImage21 && (lower.includes('qwen-image') || lower.includes('qwen_image'))
  const isFlux2 = lower.includes('flux2')
  const isFlux = lower.includes('flux') && !isFlux2
  const isChroma = lower.includes('chroma')
  const isSd35 = lower.includes('sd35') || lower.includes('sd3.5')
  const isSdxl = /sdxl|juggernaut|pony|illustrious/.test(lower)
  const needsDiffusion =
    isOvis || isZImage || isQwenImage || isQwenImage21 || isFlux || isFlux2 || isChroma || isSd35 || family.diffusion === true

  const mirror = (value: string | null): string => (value ? asciiMirrorFile(value) : '')
  /**
   * **按家族挑组件**（家族表在 shared/sdFolders.ts）：家族自己的文件名排在最前，
   * 家族里一个都没命中时**退回通用模式**，而不是判定「缺件」。
   *
   * 这条兑底是必须的，教训很具体：flux2 家族声明的文本编码器是 mistral*flux2，
   * 但实测 flux2-klein-4b 配 qwen3-4b-instruct 出图完全正常、提示词跟得很准。
   * 只认家族文件的话，这套能用的组合会被判成「缺 llm」——
   * 更早的版本还更糟：挑不到就干脆不下发 --llm，引擎拿不到文本条件，出的图跟提示词无关。
   *
   * 所以家族表的定位是「首选」而不是「白名单」。真拿了非家族的文件，
   * 在结果里如实标注（fallbackRoles），让用户知道这不是官配 —— 但不拦路。
   */
  const fallbackRoles: string[] = []
  const manualRoles: string[] = []
  const pickComponent = (role: SdComponentRole, generic: RegExp[]): string | null => {
    /**
     * 用户显式指定的优先级最高 —— 连家族官配都不再看。
     *
     * 自动挑选终究是按文件名猜的：同一个角色在目录里有多个候选（两版 VAE、
     * 三个量化档的编码器）时，猜中的不一定是你要的。所以只要指定了就无条件用，
     * 指定了但文件不在才退回自动挑，并且记一条 —— 不能默默换成别的文件。
     */
    const manual = (request.components?.[role as keyof NonNullable<typeof request.components>] ?? '').trim()
    if (manual) {
      const full = join(modelDir, manual)
      if (existsSync(full)) {
        manualRoles.push(`${role}=${basename(full)}`)
        return full
      }
      mainLog('sd', 'warn', `手动指定的 ${role} 文件不存在，退回自动挑选`, { 指定: manual, 找的位置: full })
    }
    const wanted = (family.roles[role] ?? []).map((pattern) => sdPatternRegExp(pattern))
    if (wanted.length) {
      const exact = findComponent(roots, wanted)
      if (exact) return exact
      // 组件和主模型绑死的家族（Qwen-Image 2.1 等）：挑不到官配就是缺件，兜底挑来的只会出噪点图或张量不匹配
      if (family.strict?.includes(role)) return null
      if (!generic.length) return null
      const loose = findComponent(roots, generic)
      if (loose) {
        // 非官配但能用：记下来，最后进日志和返回值
        fallbackRoles.push(`${role}=${basename(loose)}`)
        mainLog('sd', 'info', `${role} 没有匹配到家族官配文件，退回通用匹配`, {
          modelId,
          家族: family.key,
          家族期望: family.roles[role],
          实际使用: basename(loose)
        })
      }
      return loose
    }
    return findComponent(roots, generic)
  }
  // 不要 VAE 的家族（像素空间 / 单文件自带）：别按通用规则塞一个 ae 进去
  const vae = family.noVae
    ? ''
    : mirror(pickComponent('vae', [/^ae_.*\.safetensors$/i, /^ae\.safetensors$/i, /vae.*\.safetensors$/i]))
  /**
   * 文本编码器的兑底顺序**是有讲究的**，从「通用文本 LLM」排到「某个模型专用的 VLM」：
   *
   * mistral / qwen3-4b / gemma-3 是通用文本 LLM，被多个出图模型共用，拿来顶别的家族大概率能跑
   * （实测 flux2-klein-4b + qwen3-4b-instruct 出图完全正常）。
   * 而 ovis_2.5、qwen2.5-vl 这些是特定模型自带的多模态编码器，隐藏维度和主模型绑死，
   * 拿去顶别的家族基本就是张量不匹配。所以它们排在最后 —— 只有实在没别的可选时才用。
   *
   * 顺序写错的代价很具体：把 ovis 排第一，flux2 就会挑到 5GB 的 ovis_2.5，
   * 加载慢一分钟然后报错，而旁边就躺着能用的 qwen3-4b。
   */
  const llm = mirror(
    pickComponent('llm', [
      /mistral.*\.(safetensors|gguf)$/i,
      /qwen3-4b.*\.(gguf|safetensors)$/i,
      /gemma-3.*\.gguf$/i,
      /(text_encoder|^llm).*\.(safetensors|gguf)$/i,
      /qwen2\.5-vl.*\.gguf$/i,
      /qwen3-vl.*\.gguf$/i,
      /^ovis.*\.safetensors$/i
    ])
  )
  /**
   * 视觉投影（mmproj）。
   *
   * 家族把它列为**可选**（Qwen-Image 2.1：只有拿参考图编辑才要）时，只在这次真要编辑时去找，
   * 而且只认家族给的文件名 —— 通用的 /mmproj/ 会挑中 Qwen2.5-VL 的那个，配 Qwen3-VL 直接加载失败。
   * 服务端通道不走 -r（参考图走 init_image，是 img2img），用不上它。
   */
  const optionalVision = family.optional?.llmVision ?? []
  const wantsRefEdit =
    family.refEdit === true &&
    request.engine !== 'server' &&
    Boolean((request.refImage || request.initImage || '').trim()) &&
    !(request.maskImage ?? '').trim()
  const pickOptional = (role: SdComponentRole, patterns: string[]): string | null => {
    const manual = (request.components?.[role as keyof NonNullable<typeof request.components>] ?? '').trim()
    if (manual && existsSync(join(modelDir, manual))) {
      manualRoles.push(`${role}=${basename(manual)}`)
      return join(modelDir, manual)
    }
    return findComponent(roots, patterns.map((pattern) => sdPatternRegExp(pattern)))
  }
  const mmproj = optionalVision.length
    ? wantsRefEdit
      ? mirror(pickOptional('llmVision', optionalVision))
      : ''
    : mirror(pickComponent('llmVision', [/mmproj.*\.gguf$/i]))
  const clipL = mirror(pickComponent('clipL', [/clip_l.*\.safetensors$/i]))
  const clipG = mirror(pickComponent('clipG', [/clip_g.*\.safetensors$/i]))
  const t5xxl = mirror(pickComponent('t5xxl', [/t5xxl.*\.(safetensors|gguf)$/i, /umt5.*\.(safetensors|gguf)$/i]))

  // 组件挑错/缺失是「引擎报张量不匹配」「出图全黑」的头号原因，
  // 家族判定 + 每个角色实际挑到了哪个文件 必须完整落一条。
  const declaredRoles = Object.keys(family.roles)
  const resolvedRoles = { vae, llm, mmproj, clipL, clipG, t5xxl }
  const missingRoles = declaredRoles.filter((role) => !resolvedRoles[role as keyof typeof resolvedRoles])
  mainLog('sd', missingRoles.length ? 'warn' : 'info', '组件解析结果', {
    modelId,
    家族: family.key,
    家族声明的角色: declaredRoles,
    缺失的角色: missingRoles,
    手动指定的: manualRoles,
    非官配但已启用: fallbackRoles,
    搜索目录数: roots.length,
    挑到的文件: {
      vae: vae ? basename(vae) : '',
      llm: llm ? basename(llm) : '',
      mmproj: mmproj ? basename(mmproj) : '',
      clipL: clipL ? basename(clipL) : '',
      clipG: clipG ? basename(clipG) : '',
      t5xxl: t5xxl ? basename(t5xxl) : ''
    },
    判定: { isOvis, isZImage, isQwenImage, isQwenImage21, isFlux2, isFlux, isChroma, isSd35, needsDiffusion }
  })
  /**
   * 组件**一个都找不到**才拦路。
   *
   * 分寸很重要，两个方向都踩过：
   * - 只 warn 然后照样跑 → 引擎报「张量形状不匹配」，用户看到一截 stderr，
   *   跟「你少放了 t5xxl」对不上号；更糟的是 llm 挑不到就不下发 --llm，
   *   引擎没有文本条件，出的图和提示词无关，但退出码是 0。
   * - 家族文件名不匹配就拦 → 把 flux2-klein-4b + qwen3-4b 这种**实测能用**的组合也拦了。
   *
   * 现在的规则：只要这个角色**找到了任何可用文件**（官配或通用兑底）就放行，
   * 真的空手才拦。拦的时候把家族期望的文件名一起说出来，用户才知道该去下什么。
   */
  if (missingRoles.length) {
    mainCount('sd.componentsMissing')
    const roleNames: Record<string, string> = {
      vae: 'VAE',
      llm: '文本/多模态编码器（LLM）',
      llmVision: '视觉投影（mmproj）',
      clipL: 'CLIP-L',
      clipG: 'CLIP-G',
      t5xxl: 'T5-XXL'
    }
    const wanted = missingRoles
      .map((role) => {
        const patterns = family.roles[role as SdComponentRole] ?? []
        return `${roleNames[role] ?? role}${patterns.length ? `（文件名形如 ${patterns.slice(0, 2).join(' / ')}）` : ''}`
      })
      .join('；')
    const strictMissing = missingRoles.filter((role) => family.strict?.includes(role as SdComponentRole))
    const hint =
      `模型「${modelId}」属于 ${family.key} 家族（${family.need}），还缺 ${missingRoles.length} 个必需组件：${wanted}。` +
      (strictMissing.length
        ? `这个家族的${strictMissing.map((role) => roleNames[role] ?? role).join('、')}和主模型绑死，别的家族的同类文件顶不了（不会自动拿来凑）。`
        : '模型目录里这几个角色一个候选文件都没有。') +
      ' 去「API 配置 → Stable Diffusion.cpp」点这个模型的「下载」（会把配套一起补齐），或手动放进模型目录的 vae / text_encoders / components 子目录。'
    mainError('sd', '组件一个都没找到，拒绝出图', undefined, {
      modelId,
      家族: family.key,
      缺失: missingRoles,
      搜索过的目录: roots
    })
    return {
      ok: false,
      result: {
        ok: false,
        message: `缺少必需组件，没有开始生成：${missingRoles.join('、')}`,
        hint,
        used: { modelId, family: family.key, components: [], mode: 'text2img' }
      }
    }
  }
  /**
   * 要拿参考图编辑、而家族的视觉投影（可选件）不在：拦下来说清楚。
   * 官方文档原话是编辑「Vision weights are required」—— 不拦的话引擎要么报错要么无视参考图，
   * 出一张和原图无关的新图，用户会以为是提示词没写好。
   */
  if (wantsRefEdit && optionalVision.length && !mmproj) {
    mainCount('sd.refEditNoVision')
    return {
      ok: false,
      result: {
        ok: false,
        message: `「${modelId}」拿参考图编辑需要视觉投影（mmproj），模型目录里没有`,
        hint: `去「API 配置 → Stable Diffusion.cpp」下载「组件·Qwen3-VL 8B mmproj」（1.2GB），或把文件名形如 ${optionalVision[0]} 的 mmproj 放进 components 目录。只文生图（不传参考图）不需要它。`,
        used: { modelId, family: family.key, components: [], mode: 'ref-edit' }
      }
    }
  }

  // 风格资产目录（IP-Adapter / clip_vision / ControlNet / LoRA）—— 同样兼容 ComfyUI 布局
  const styleDir = fields.styleDir?.trim() || ''
  const styleRoots = [
    styleDir,
    join(styleDir, 'lora'),
    join(styleDir, 'ip-adapter'),
    modelDir,
    ...SD_STYLE_DIRS.map((name) => join(modelDir, name)),
    ...SD_STYLE_DIRS.map((name) => join(styleDir, name))
  ].filter(Boolean)

  // LoRA：目录 + 提示词注入 <lora:名:权重>
  // 故事板里「选文件」挑的是 LoRA 的完整路径：按它所在的目录加载（原来只认 LoRA 目录里的，别处的文件静默不生效）
  const loraAbs = request.loraModel?.trim() && isAbsolute(request.loraModel.trim()) && existsSync(request.loraModel.trim()) ? request.loraModel.trim() : ''
  const loraDirRaw = request.loraDir?.trim() || (loraAbs ? dirname(loraAbs) : '') || fields.loraDir?.trim() || join(styleDir, 'lora')
  // 文件名带中文的 LoRA 引擎找不到（sd-cli 报 can not found lora、静默不生效）：镜像时文件名一起换成英文，
  // 提示词标签和服务端的文件名跟着换成镜像里的名字
  const loraDir = asciiMirrorDir(loraDirRaw, [], { asciiNames: true })
  const loraWeight = clampFloat(request.loraWeight, 0, 2, 0.8)
  let loraTag = ''
  let loraFile = request.loraModel?.trim() || ''
  if (loraFile) {
    if (loraDir !== loraDirRaw) {
      const name = basename(loraFile)
      const hit = listDirsFiles(loraDirRaw).find((n) => n === name || n.replace(/\.(safetensors|ckpt|pt|gguf)$/i, '') === name)
      if (hit) loraFile = asciiFileName(hit)
    }
    const loraName = basename(loraFile).replace(/\.(safetensors|ckpt|pt)$/i, '')
    /**
     * LoRA 文件不在：直接报错。引擎找不到 LoRA 只打一行 `can not found lora` 照样出图（2026-12-03 实测），
     * 画布上的 LoRA 节点就成了一张普通文生图、还显示「生成完成」，用户以为 LoRA 生效了。
     */
    const stripExt = (name: string): string => name.replace(/\.(safetensors|ckpt|pt|gguf)$/i, '').toLowerCase()
    const present = listDirsFiles(loraDir).some((name) => stripExt(name) === loraName.toLowerCase())
    if (!present) {
      mainCount('sd.loraMissing')
      mainError('sd', 'LoRA 文件不在，拒绝出图', undefined, { lora: request.loraModel, loraDir: loraDirRaw })
      return {
        ok: false,
        result: {
          ok: false,
          message: `找不到 LoRA 文件「${basename(request.loraModel ?? loraFile)}」，没有开始生成`,
          hint: `把 LoRA 文件放进 ${loraDirRaw || '「API 配置 → Stable Diffusion.cpp → 风格资产目录」下的 lora 子目录'}，再在节点卡片里重新选一次。LoRA 要和主模型同一个家族（SD1.5 的 LoRA 不能挂在 FLUX / Z-Image 上）。`
        }
      }
    }
    loraTag = ` <lora:${loraName}:${loraWeight}>`
  }

  const contextArgs: string[] = []
  /**
   * 内存映射加载权重。
   *
   * 每次出图都是新起一个 sd-cli 进程，模型要重新读一遍 —— 这是固定开销里最大的一块。
   * 实测（256²/1 步，同一台机器，重复多次）：
   *   不开 mmap：张量加载 2.13s，引擎内总耗时 2.62s
   *   开 mmap：  张量加载 1.25s，引擎内总耗时 1.72s（省 34%）
   * 而且**同 seed 出图位级完全一致**（产物 hash 相同），也就是纯加载优化、不影响画面。
   * 剩下那 1.25s 主要是往显存搬，只有常驻进程（sd-server）才能省掉。
   */
  contextArgs.push('--mmap')
  if (needsDiffusion) contextArgs.push('--diffusion-model', modelPath)
  else contextArgs.push('-m', modelPath)
  if (vae) contextArgs.push('--vae', vae)
  if ((isOvis || isZImage || isQwenImage || isQwenImage21 || isFlux2 || Boolean(family.roles.llm)) && llm) contextArgs.push('--llm', llm)
  // Qwen-Image 2.1 的 mmproj 只在这次要编辑时才挑（见上面 wantsRefEdit），不编辑就是空的
  if ((isQwenImage || isQwenImage21 || Boolean(family.roles.llmVision)) && mmproj) contextArgs.push('--llm_vision', mmproj)
  if (isFlux || isChroma || isSd35 || family.roles.t5xxl) {
    // 只给家族声明了的编码器（Chroma1-Radiance 只要 T5，塞 clip_l 进去引擎会报不认识的张量）
    if (clipL && (family.roles.clipL || !family.roles.t5xxl)) contextArgs.push('--clip_l', clipL)
    if (clipG && (family.roles.clipG || !family.roles.t5xxl)) contextArgs.push('--clip_g', clipG)
    if (t5xxl) contextArgs.push('--t5xxl', t5xxl)
  }
  /**
   * Ovis 的 cfg 固定 5.0 一起放在上下文参数里（对 sd-server 就是启动默认值）。
   * 下面生成参数那边有 `!isOvis` 的判断跳过重复下发 —— 两处必须成对，别只改一边。
   */
  if (isOvis) contextArgs.push('--cfg-scale', '5.0', '--offload-to-cpu', ...flashAttnArgs)
  /**
   * DiT 家族一律在扩散模型上开 flash attention（Ovis 上面已经带了，不重复下发；参数写法按引擎版本，见 flashAttnArgs）。
   *
   * 不开的代价很具体：DiT 的注意力是「图像 token × 图像 token」，显存按尺寸的平方涨。
   * 实测（RTX 4070 SUPER 12GB，flux2-klein-4b，开跑前显存空闲 11GB，同一条命令行）：
   *   不开：1088×1920 必挂 `flux segment 5/27 (flux.double_blocks.3) failed during weight preparation`
   *         —— 这就是 agent 出 9:16 竖图一直失败的原因，跟别的程序占不占显存无关
   *   开了：1088×1920 13.6s 出图；1024² 采样 6.57s → 4.15s，同 seed 画面肉眼看不出差别
   * stable-diffusion.cpp 各 DiT 家族的官方示例命令行也都带它。UNet 家族（SD1.5 / SDXL）不动。
   * 放在上下文参数里，sd-server 启动时也就带上了。
   */
  if (needsDiffusion && !isOvis) contextArgs.push(...flashAttnArgs)
  /**
   * 权重放内存、用到哪个才搬进显存（家族表的 offload）。
   * Qwen-Image 2.1：Qwen3-VL-8B（Q4 约 5GB）+ 主模型（Q4 约 4.2GB）+ VAE，12GB 卡同时放下就贴着上限了，
   * 官方 docs 的示例命令行也都带 --offload-to-cpu。Ovis 上面已经带了，不重复下发。
   */
  if (family.offload && !isOvis) contextArgs.push('--offload-to-cpu')
  if (loraDir && existsSync(loraDir) && listDirsFiles(loraDir).some((n) => /\.(safetensors|ckpt|pt)$/i.test(n))) {
    contextArgs.push('--lora-model-dir', loraDir)
  }

  return {
    ok: true,
    ctx: {
      fields,
      runEngine,
      originalEngineDir: engine.dir,
      modelDir,
      modelId,
      modelPath,
      family,
      resolvedRoles,
      fallbackRoles,
      manualRoles,
      styleRoots,
      loraDir,
      loraTag,
      loraFile,
      loraWeight,
      flags: { isOvis, isZImage, isQwenImage, isQwenImage21, isFlux2, isFlux, isChroma, isSd35, isSdxl, needsDiffusion },
      contextArgs
    }
  }
}

/**
 * 「透明背景」请求的提示词：家族能出 RGBA 就按官方格式包好；不能就**直接报错**。
 *
 * 不能悄悄降级成普通图：调用方（generate_asset）会把它当透明素材标成叠加层放上去，
 * 结果是一张满底的方图盖住口播画面。sd-cli 和 sd-server 两条通道共用这一份。
 */
export function sdPromptForRequest(
  request: CanvasImageRequest,
  ctx: Pick<SdRunContext, 'modelId' | 'family' | 'loraTag'>
): { ok: true; prompt: string } | { ok: false; result: CanvasImageResult } {
  const base = (request.prompt ?? '').trim()
  if (!request.transparent) return { ok: true, prompt: `${base}${ctx.loraTag}`.trim() }
  if (!ctx.family.alpha) {
    mainCount('sd.transparentUnsupported')
    return {
      ok: false,
      result: {
        ok: false,
        message: `「${ctx.modelId}」出不了透明背景`,
        hint: '能直接出透明 PNG 的是 Qwen-Image 2.1 / 2.1 Turbo（API 配置 → Stable Diffusion.cpp 里下载，要 1d0a58a 版引擎）。别的模型只能先出普通图，再用 AI 抠像（apply_matting）去背景。'
      }
    }
  }
  return { ok: true, prompt: `${sdTransparentPrompt(base)}${ctx.loraTag}`.trim() }
}

/** 尺寸对齐到家族要求的倍数（默认 16，Qwen-Image 2.1 是 32），上限 2048 */
export function sdAlignedSize(value: number | undefined, align: number | undefined, fallback = 1024): number {
  const multiple = align && align > 0 ? align : 16
  const raw = clampInt(value, 256, 2048, fallback)
  return Math.min(2048 - (2048 % multiple), Math.ceil(raw / multiple) * multiple)
}


async function generateCanvasImage(request: CanvasImageRequest, progressSink?: ProgressSink): Promise<CanvasImageResult> {
  const startedAt = Date.now()
  const requestId = (request.requestId ?? '').trim()
  const basePrompt = (request.prompt ?? '').trim()
  // 出图请求全貌：提示词只记长度（可能很长且含用户内容），参数全记
  mainLog('sd', 'info', '收到出图请求', {
    modelId: request.modelId,
    提示词长度: basePrompt.length,
    负向长度: request.negative?.length ?? 0,
    尺寸: `${request.width}x${request.height}`,
    steps: request.steps,
    seed: request.seed,
    cfgScale: request.cfgScale,
    lora: request.loraModel,
    loraWeight: request.loraWeight,
    有参考图: Boolean(request.referenceImage),
    有控制图: Boolean(request.controlImage),
    有编辑参考图: Boolean(request.refImage),
    透明背景: request.transparent || undefined
  })
  if (!basePrompt) {
    mainLog('sd', 'warn', '提示词为空，拒绝出图')
    return { ok: false, message: '提示词为空' }
  }
  /**
   * 云端通道（见 main/cloudImage.ts）。一般走不到这里 —— index.ts 在进 sd 串行队列之前就把云端请求分流了
   * （云端不占显卡，没必要排在本地出图后面）；这里兜一下直接调 generateCanvasImage 的老路径。
   */
  if (request.engine === 'cloud') {
    const { generateCloudImage } = await import('./cloudImage')
    return generateCloudImage(request, (progress) => {
      if (requestId && progressSink) progressSink({ requestId, ...progress })
    })
  }
  /**
   * 常驻服务端通道。
   *
   * 分流放在这里（而不是更外层）是因为取消、队列、进度推送这些都在这一层统一，
   * 服务端通道也要复用同一套 requestId → progressSink 的约定。
   */
  if (request.engine === 'server') {
    const { generateViaSdServer } = await import('./sdServer')
    return generateViaSdServer(request, (progress) => {
      if (requestId && progressSink) progressSink({ requestId, ...progress })
    })
  }
  const resolved = await resolveSdRun(request)
  if (!resolved.ok) return resolved.result
  const {
    fields,
    runEngine,
    originalEngineDir,
    modelId,
    modelPath,
    family,
    resolvedRoles,
    fallbackRoles,
    styleRoots,
    flags: { isOvis, isFlux, isFlux2, needsDiffusion },
    contextArgs
  } = resolved.ctx
  /**
   * LoRA 以提示词标签的形式追加（sd-cli 的用法；服务端不支持标签，走结构化数组）。
   * 透明背景按官方 RGBA 格式包提示词；家族出不了透明就在这里拦下（见 sdPromptForRequest）。
   */
  const prompted = sdPromptForRequest(request, resolved.ctx)
  if (!prompted.ok) return prompted.result
  const finalPrompt = prompted.prompt
  const args: string[] = [...contextArgs]

  /**
   * 风格参考 / 构图控制：给了图就**必须**真的用上，用不上就报错（不再悄悄少传参数出一张普通图）。
   * 2026-12-03 实测：缺 IP-Adapter / ControlNet 文件、或主模型是 Z-Image 这类 DiT 时，原来照样出图并报「生成完成」。
   * 这两个的配套下载后落在模型目录的 components/，所以搜索目录要带上它（原来只搜风格资产目录，一键下载的 IP-Adapter 也找不到）。
   */
  const assetRoots = [...styleRoots, join(resolved.ctx.modelDir, 'components')]
  const styleUnusable = (message: string, hint: string): CanvasImageResult => {
    mainCount('sd.styleAssetUnusable')
    mainError('sd', message, undefined, { modelId, 家族: family.key })
    return { ok: false, message, hint, used: { modelId, family: family.key, components: [], mode: 'text2img' } }
  }

  // IP-Adapter：参考图驱动风格/主体一致（零训练）
  const rawRefImage = request.referenceImage?.trim()
  const refImage = rawRefImage ? asciiMirrorFile(rawRefImage) : ''
  /**
   * 调用方自动带的参考图（故事板的定妆图）用不了时不拦：跳过，照常出图，hint 里写明。
   * 用户点名要的（画布风格参考节点）用不了就报错。
   */
  let refNote = ''
  const ipAdapterReady = (): string => {
    if (!refImage || !existsSync(refImage)) return '参考图文件读不到'
    if (!sdSupportsIpAdapter(modelId)) return `主模型「${modelId}」不支持 IP-Adapter（只支持 SD1.5 / SDXL 系）`
    const sdxl = sdUnetBase(modelId) === 'sdxl'
    const ip = fields.ipAdapterPath?.trim() || findInDirs(assetRoots, sdxl ? /^ip-adapter.*sdxl.*\.safetensors$/i : /^ip-adapter.*sd15.*\.safetensors$/i)
    const cv = fields.clipVisionPath?.trim() || findInDirs(assetRoots, /^clip_vision.*\.safetensors$/i)
    return ip && cv ? '' : '缺 IP-Adapter / CLIP Vision 配套文件'
  }
  if (rawRefImage && request.referenceOptional) {
    const why = ipAdapterReady()
    if (why) {
      refNote = `这次没用上参考图（${why}），按提示词照常出图；人物前后一致靠固定种子和角色描述。`
      mainLog('sd', 'info', '自动参考图用不上，跳过 IP-Adapter', { modelId, 原因: why })
    }
  }
  if (rawRefImage && !refNote) {
    if (!refImage || !existsSync(refImage)) return styleUnusable('风格参考图读不到，没有开始生成', `文件不在：${rawRefImage}。把上游节点重新跑一次。`)
    if (!sdSupportsIpAdapter(modelId)) {
      return styleUnusable(
        `「${modelId}」用不了风格参考（IP-Adapter）`,
        '出图引擎的 IP-Adapter 只支持 SD1.5 / SDXL 系主模型（例如 sd15、realistic-vision-51、juggernaut-xl-v9）。在画布底部把主模型换成其中一个；' +
        '或者不用风格参考节点，改用 Qwen-Image Edit / FLUX.2 这类编辑模型：把参考图接到图像节点上当输入图，提示词写「照这张图的风格画…」。'
      )
    }
    const sdxl = sdUnetBase(modelId) === 'sdxl'
    const ipAdapterRaw =
      fields.ipAdapterPath?.trim() ||
      findInDirs(assetRoots, sdxl ? /^ip-adapter.*sdxl.*\.safetensors$/i : /^ip-adapter.*sd15.*\.safetensors$/i)
    const clipVisionRaw = fields.clipVisionPath?.trim() || findInDirs(assetRoots, /^clip_vision.*\.safetensors$/i)
    if (!ipAdapterRaw || !clipVisionRaw) {
      const missing = [
        ipAdapterRaw ? '' : sdxl ? '「组件·IP-Adapter Plus SDXL」' : '「组件·IP-Adapter SD1.5」',
        clipVisionRaw ? '' : '「组件·CLIP Vision（IP-Adapter 用）」'
      ].filter(Boolean)
      return styleUnusable(
        `风格参考缺配套文件，没有开始生成：${missing.join('、')}`,
        `去「API 配置 → Stable Diffusion.cpp」的模型列表里下载${missing.join('和')}（下好自动认，不用改设置）。`
      )
    }
    args.push('--clip_vision', asciiMirrorFile(clipVisionRaw))
    args.push('--ip-adapter', asciiMirrorFile(ipAdapterRaw))
    args.push('--ip-adapter-image', refImage)
    args.push('--ip-adapter-strength', String(clampFloat(request.ipAdapterStrength, 0, 1.5, 0.8)))
  }

  // ControlNet：构图控制
  const rawControlImage = request.controlImage?.trim()
  const controlImage = rawControlImage ? asciiMirrorFile(rawControlImage) : ''
  let controlNote = ''
  if (rawControlImage) {
    if (!controlImage || !existsSync(controlImage)) return styleUnusable('控制图读不到，没有开始生成', `文件不在：${rawControlImage}。把上游「线稿 / 边缘」节点重新提取一次。`)
    if (!sdSupportsControlNet(modelId)) {
      return styleUnusable(
        `「${modelId}」用不了构图控制（ControlNet）`,
        '出图引擎的 ControlNet 只支持 SD1.5 系主模型（例如 sd15、realistic-vision-51）。在画布底部把主模型换成其中一个；' +
        '或者把控制图当输入图接到图像节点上，开「以图重绘」、重绘强度 0.6–0.8，也能大致保住构图。'
      )
    }
    const type = request.controlType
    const typed = type ? findInDirs(assetRoots, new RegExp(`^control.*sd15.*${type === 'softedge' ? '(softedge|hed|pidi)' : type}.*\\.(safetensors|pth)$`, 'i')) : ''
    const any = findInDirs(assetRoots, /^control.*\.(safetensors|pth)$/i)
    const controlNetRaw = request.controlNetPath?.trim() || typed || fields.controlNetPath?.trim() || any
    if (!controlNetRaw) {
      const pack = CONTROLNET_PACKS[type ?? 'canny']
      return styleUnusable(
        '构图控制缺 ControlNet 模型，没有开始生成',
        `去「API 配置 → Stable Diffusion.cpp」的模型列表里下载「${pack.label}」（0.7GB，下好自动认）。四种控制图各有对应的 ControlNet：线稿配 canny、软边缘配 softedge、线框配 lineart、深度配 depth。`
      )
    }
    if (type && !typed && !request.controlNetPath?.trim()) {
      controlNote = `这次用的 ControlNet 是 ${basename(controlNetRaw)}，和控制图类型（${type}）不是一套，构图可能跟得不准；下载「${CONTROLNET_PACKS[type].label}」更准。`
    }
    args.push('--control-net', asciiMirrorFile(controlNetRaw))
    args.push('--control-image', controlImage)
    args.push('--control-strength', String(clampFloat(request.controlStrength, 0, 1.5, 0.9)))
  }

  /**
   * 「拿一张图当输入」有两条互斥的路，按模型家族选：
   *
   * - **编辑模型**（Flux Kontext / Flux2 / MiniMax-H3 Ref2VA）：走 `-r`，
   *   图片进的是模型自己的图像条件通道，提示词描述「怎么改」，不需要 strength。
   * - **其它模型**：走经典 img2img `-i` + `--strength`，即「加噪到 strength 再去噪」。
   *
   * 调用方（画布）两个字段传同一张图就行，选哪条在这里决定 —— 家族知识只有这里有。
   * 两条同时下发会让引擎行为不可预期，所以是 if/else 而不是各自独立。
   */
  // Qwen-Image 2.1 也是编辑模型（家族表 refEdit），mmproj 在 resolveSdRun 里已经按「这次要编辑」挑好了
  const editCapable = isFlux2 || isFlux || family.refEdit === true
  const refCandidate = (request.refImage || request.initImage || '').trim()
  const initCandidate = (request.initImage || request.refImage || '').trim()
  const maskCandidate = (request.maskImage ?? '').trim()
  let genMode: 'text2img' | 'img2img' | 'ref-edit' | 'inpaint' = 'text2img'
  /**
   * 有蒙版就是局部重绘，**优先级最高**，会盖掉家族默认的 `-r` 走法。
   *
   * 原因：`-r` 是「参考这张图重新画一张」，模型可以完全重构画面；
   * 而局部重绘要的是「这张图只改白色区域，其余一个像素都别动」，
   * 只有 `-i` + `--mask` 是这个语义。实测 flux2 走这条路没问题（日志打 IMG2IMG）。
   */
  if (maskCandidate && initCandidate) {
    const initImage = asciiMirrorFile(initCandidate)
    const maskImage = asciiMirrorFile(maskCandidate)
    if (existsSync(initImage) && existsSync(maskImage)) {
      args.push('-i', initImage)
      args.push('--mask', maskImage)
      // 局部重绘的 strength 默认给高一些：低了白色区域会「改不动」，看着像没生效
      args.push('--strength', String(clampFloat(request.strength, 0, 1, 0.9)))
      genMode = 'inpaint'
    } else {
      mainLog('sd', 'warn', '蒙版或底图文件不存在，退回普通生成', {
        底图存在: existsSync(initImage),
        蒙版存在: existsSync(maskImage)
      })
    }
  }
  if (genMode === 'text2img' && editCapable && refCandidate) {
    const refEditImage = asciiMirrorFile(refCandidate)
    if (existsSync(refEditImage)) {
      args.push('-r', refEditImage)
      genMode = 'ref-edit'
    }
  } else if (genMode === 'text2img' && initCandidate) {
    const initImage = asciiMirrorFile(initCandidate)
    if (existsSync(initImage)) {
      args.push('-i', initImage)
      args.push('--strength', String(clampFloat(request.strength, 0, 1, 0.75)))
      genMode = 'img2img'
    }
  }

  const batch = clampInt(request.batchCount, 1, 8, 1)
  /**
   * 尺寸**自己先对齐到 16 的倍数**，而不是让引擎悄悄改。
   *
   * 引擎遇到不合规尺寸会打一条 warn 然后自己抬上去：
   *   `align generation request up 1080x1920 to 1088x1920 (multiple=16)`
   * 只看结果的话完全察觉不到 —— 你要 1080×1920，拿到的是 1088×1920，
   * 素材和 1080p 工程对不上。这里主动对齐并记一条，效果一样但过程可见；
   * 顺便让产物尺寸可预测（上层要按它裁或缩都有依据）。
   */
  // 倍数按家族来：多数是 16，Qwen-Image 2.1 官方要求 32（1080×1920 → 1088×1920，两种倍数结果一样）
  const alignTo = family.align ?? 16
  const rawWidth = clampInt(request.width, 256, 2048, 1024)
  const rawHeight = clampInt(request.height, 256, 2048, 1024)
  const outWidth = sdAlignedSize(rawWidth, alignTo)
  const outHeight = sdAlignedSize(rawHeight, alignTo)
  if (outWidth !== rawWidth || outHeight !== rawHeight) {
    mainCount('sd.sizeAligned')
    mainLog('sd', 'warn', `请求尺寸不是 ${alignTo} 的倍数，已对齐（引擎本来也会这么做，只是不出声）`, {
      请求: `${rawWidth}x${rawHeight}`,
      实际: `${outWidth}x${outHeight}`
    })
  }
  const { template: out, expected: expectedOuts, finals: finalOuts } = outputPaths(batch)
  /**
   * 采样参数：用户给了就用用户的，没给就用**家族官方推荐值**，最后才是通用兜底。
   *
   * 这一层不能省。蒸馏类模型（FLUX.2 klein、Z-Image Turbo、SDXL Turbo）官方就是
   * cfg 1.0 + 4~8 步；拿通用默认的 cfg 7 + 20 步去跑，出来的图过饱和、糊、还慢五倍。
   * 反过来 Z-Image base / Ovis 官方是 cfg 5.0，给 1.0 又会欠引导、不跟提示词。
   * 具体数值来自 stable-diffusion.cpp 各模型的 docs 示例命令行。
   */
  const famSteps = family.defaults?.steps
  const famCfg = family.defaults?.cfg
  /**
   * 固定 sigma 表的家族（Qwen-Image 2.1 Turbo）：引擎按 sigma 个数走，`--steps` 不起作用，
   * 步数就钉成「表长 - 1」—— 不钉的话用户传 20，进度条按 20 算，实际 8 步就跑完了。
   */
  const sigmas = family.sigmas?.length ? family.sigmas : undefined
  const steps = sigmas ? sigmas.length - 1 : clampInt(request.steps, 1, 80, famSteps ?? 20)
  if (sigmas && request.steps != null && Number(request.steps) !== steps) {
    mainLog('sd', 'info', '这个模型用固定 sigma 表，步数按表来，传入的步数不生效', {
      modelId,
      传入: request.steps,
      实际: steps
    })
  }
  if (sigmas) args.push('--sigmas', sigmas.join(','))
  args.push(
    '-p',
    finalPrompt,
    '-o',
    out,
    '-W',
    String(outWidth),
    '-H',
    String(outHeight),
    '--steps',
    String(steps)
  )
  if (request.negative) args.push('-n', request.negative)
  if (request.seed != null && Number.isFinite(Number(request.seed))) {
    args.push('-s', String(Math.max(0, Math.floor(Number(request.seed)))))
  }
  const cfg = request.cfgScale != null ? clampFloat(request.cfgScale, 0, 20, 7) : famCfg
  // Ovis 下面那段已经自己推了 --cfg-scale 5.0，不要重复下发（后一个会覆盖前一个，但参数表里出现两次很难查）
  if (cfg != null && !isOvis) args.push('--cfg-scale', String(cfg))
  if (batch > 1) args.push('-b', String(batch))
  /**
   * 采样器 / 调度器。
   *
   * 不填就**什么都不下发**，让引擎按模型家族自己选（它的默认是 Flux/SD3/Wan 用 euler、
   * 其余用 euler_a；调度器也是按模型定）。写死一个通用值只会把某一半模型坑了。
   * 只做白名单校验，不做映射 —— 值就是引擎认的那些字符串。
   * 例外：家族表写了官方采样器的（Qwen-Image 2.1 的 docs 命令行都是 euler）没填时用它。
   */
  const sampler = request.sampler?.trim() || family.defaults?.sampler || ''
  if (sampler && (SD_SAMPLERS as readonly string[]).includes(sampler)) {
    args.push('--sampling-method', sampler)
  } else if (sampler) {
    mainLog('sd', 'warn', '采样器不在引擎支持列表里，已忽略', { 传入: sampler })
  }
  const scheduler = request.scheduler?.trim()
  if (scheduler && (SD_SCHEDULERS as readonly string[]).includes(scheduler)) {
    args.push('--scheduler', scheduler)
  } else if (scheduler) {
    mainLog('sd', 'warn', '调度器不在引擎支持列表里，已忽略', { 传入: scheduler })
  }

  /**
   * 采样预览：让界面能看到画面在成形，而不是只有一根进度条。
   *
   * 默认 proj（latent 线性投影）：实测几乎不花时间，也**不需要额外模型**。
   * vae 画面准但每个预览步都要付一次完整 VAE 解码 —— 256² 约 0.06s，
   * 1024² 按面积推约 1s，20 步就是十几秒，所以不做默认。
   * tae 需要 TAESD 模型，没有时引擎会退回 vae（实测两者首帧字节完全相同）。
   */
  /**
   * 高清修复：出图后放大再采样第二遍。
   *
   * `--hires-upscaler` 的取值里有带空格的（`Latent (bicubic)`），
   * 靠 runLogged 按数组传参，不拼命令行字符串，所以不用自己加引号。
   */
  const hiresSteps = request.hires ? clampInt(request.hiresSteps, 0, 80, 0) : 0
  const hiresScale = request.hires ? clampFloat(request.hiresScale, 1.05, 4, 2) : 1
  if (request.hires) {
    const hiresDenoise = clampFloat(request.hiresDenoise, 0, 1, 0.7)
    args.push('--hires')
    args.push('--hires-scale', String(hiresScale))
    if (sigmas) {
      /**
       * 固定 sigma 表的家族：第二遍也用这张表，按重绘幅度截表尾（见 sdHiresSigmas）。
       * 步数由截出来的表长决定，传入的 hiresSteps 不生效。
       */
      const hiresSigmas = sdHiresSigmas(sigmas, hiresDenoise)
      args.push('--hires-sigmas', hiresSigmas.join(','))
      if (hiresSteps > 0) mainLog('sd', 'info', '高清修复第二遍按 sigma 表走，传入的 hiresSteps 不生效', { 传入: hiresSteps, 实际: hiresSigmas.length - 1 })
    } else if (hiresSteps > 0) args.push('--hires-steps', String(hiresSteps))
    args.push('--hires-denoising-strength', String(hiresDenoise))
    const upscaler = request.hiresUpscaler?.trim()
    if (upscaler && (SD_HIRES_UPSCALERS as readonly string[]).includes(upscaler)) {
      args.push('--hires-upscaler', upscaler)
    } else if (upscaler) {
      mainLog('sd', 'warn', '高清修复的放大方式不在内置列表里，已忽略（用引擎默认 Latent）', { 传入: upscaler })
    }
  }

  /**
   * 大图直接分块解 VAE。
   *
   * 实测 flux2 的 VAE 整张解码：768×1344 要 6.6GB、1088×1920 要 13.4GB 显存，12GB 卡必失败。
   * 引擎失败后会自己改分块重来，图照样能出，但白跑一遍，还在输出里留一条
   * `vae segment 1/1 (graph) failed during weight preparation` —— 和真正的显存失败长得一样，
   * 排查时很误导。所以最终尺寸超过约 1MP 就一开始就分块（实测看不出接缝，耗时反而略短）；
   * 小图照旧整张解。只对 DiT 家族这么做 —— 上面的数是在它们身上量的，UNet 家族维持原样。
   */
  const finalPixels = outWidth * outHeight * hiresScale * hiresScale
  const vaeTiled = needsDiffusion && finalPixels > 1_000_000
  if (vaeTiled) args.push('--vae-tiling')

  const previewMode = request.previewMode ?? 'proj'
  let previewTemplate = ''
  let previewRoot = ''
  if (previewMode !== 'none' && requestId) {
    previewRoot = canvasPreviewDir(requestId)
    previewTemplate = join(previewRoot, 'p_%04d.png')
    args.push('--preview', previewMode)
    args.push('--preview-path', previewTemplate)
    args.push('--preview-interval', String(clampInt(request.previewInterval, 1, 20, 1)))
  }

  const usedComponents = Object.entries(resolvedRoles)
    .filter(([, file]) => Boolean(file))
    .map(([role, file]) => `${role}=${basename(file as string)}`)
  const used = { modelId, family: family.key, components: usedComponents, mode: genMode } as const
  // 用了非家族官配的组件：出图能成，但万一画面不对，这就是第一嫌疑
  const fallbackNote = fallbackRoles.length
    ? `注意：${fallbackRoles.join('、')} 不是 ${family.key} 家族的官配组件（官配 ${family.need}），能跑但画面可能有偏差。`
    : ''

  mainLog('sd', 'info', '准备调用 sd-cli', {
    model: basename(modelPath),
    模式: genMode,
    风格: refImage ? 'ip-adapter' : '-',
    lora: request.loraModel ?? '-',
    runDir: runEngine.dir || '-',
    已镜像到英文目录: runEngine.dir !== originalEngineDir,
    参数个数: args.length
  })

  // 排队期间被取消的，轮到自己时直接跳过，别再烧一遍显存
  if (requestId && cancelled.has(requestId)) {
    cancelled.delete(requestId)
    mainLog('sd', 'info', '出图在排队期间已被取消，跳过执行', { requestId })
    return { ok: false, message: '已取消', used }
  }

  /**
   * 进度解析要按**实际下发的步数**过滤，不能再算一遍默认值。
   *
   * 引擎输出里除了采样进度 `3/4`，还有加载张量的 `140/140`，
   * 所以靠「总数 == 请求步数」区分。这里要是和上面的 steps 不一致
   * （比如 klein 实际跑 4 步、这里算成 20），进度就永远匹配不上，界面一直停在 0%。
   */
  const totalSteps = steps
  /** batch>1 时正在出第几张（从 1 开始）。进度要算总进度，不能每张都从 0 重来 */
  let imageIndex = 1
  /** 当前这一遍是主采样还是高清修复 */
  let phase: 'base' | 'hires' = 'base'
  /**
   * 已经开始过的「遍」数，按主采样 / 高清修复分开数。
   *
   * 为什么不按「每张图 base→hires」建模：实测 batch 2 + 高清修复时，
   * 引擎的真实顺序是 **base1, base2, hires1, hires2** ——
   * 先把所有 latent 采完，再逐张做高清修复。按遍数记就与顺序无关了。
   */
  let baseDone = 0
  let hiresDone = 0
  /** 一次请求总共要跑几遍 = 张数 × (开了高清修复就 2 遍，否则 1 遍) */
  const totalPasses = batch * (request.hires ? 2 : 1)

  /**
   * 找出目前最新的一帧预览。
   *
   * 引擎按 `p_0000.png`、`p_0001.png` 顺序写，所以取名字最大的那个就是最新的。
   * 每步 readdir 一次目录（里面最多几十个文件），代价可以忽略；
   * 好处是不用监听文件系统事件 —— fs.watch 在 Windows 上对新建文件不够可靠。
   */
  const latestPreview = (): string | undefined => {
    if (!previewRoot) return undefined
    try {
      const names = readdirSync(previewRoot).filter((name) => name.endsWith('.png'))
      if (!names.length) return undefined
      names.sort()
      return join(previewRoot, names[names.length - 1])
    } catch {
      return undefined
    }
  }

  /**
   * 采样占进度条的前 95%，最后 5% 留给 VAE 解码。
   * 不留的话采样跑完就是 100%，分块解码（大图要好几秒）只能停在满格或者往回跳。
   */
  const SAMPLING_SHARE = 0.95
  const emit = (step: number, total: number, label: string, forceRatio?: number): void => {
    if (!requestId || !progressSink) return
    /**
     * 总进度 = （已跑完的遍数 + 当前这遍的进度）/ 总遍数。
     *
     * 按「遍」算而不是按「张」算：开了高清修复一张要跑两遍，
     * 而第二遍的步数事先不知道（引擎自己按重绘强度推，实测传 6 实跑 7），
     * 所以把每一遍等权重看待 —— 实测两遍耗时 1.71s / 1.89s，基本一半一半。
     * 估得不精确，但保证单调不回退；进度条最怕往回跳。
     */
    const passIndex = Math.max(0, baseDone + hiresDone - 1)
    const inPass = total > 0 ? step / total : 0
    const ratio =
      forceRatio != null
        ? Math.min(1, Math.max(0, forceRatio))
        : Math.min(1, Math.max(0, (SAMPLING_SHARE * (passIndex + inPass)) / Math.max(1, totalPasses)))
    progressSink({
      requestId,
      step,
      // 报当前这一遍的总步数（高清修复那遍和主步数不一样）
      totalSteps: total,
      ratio,
      label,
      previewPath: latestPreview(),
      imageIndex,
      batchCount: batch
    })
  }
  emit(0, totalSteps, '加载模型…')

  /**
   * 进度：sd-cli 输出形如 `|=====>| 3/4 - 1.88it/s`。
   * 这里用宽松匹配抓 `当前/总数`，抓不到就不推 —— 宁可没有进度，也不要推个错的。
   * 原始行只在 debug 级别留一条样本，方便以后引擎换了输出格式时对照。
   *
   * **两条流都要挂**：这个 build 的 sd-cli 几乎把所有日志打在 stdout
   * （实测一次出图 stdout 5405 字节 / stderr 387 字节）。只挂 stderr 的话
   * 一个采样步都抓不到，界面上会从「加载模型…」直接跳到 100%，中间完全没有反馈。
   */
  let sawProgress = false
  let lastStep = -1
  /**
   * 正在 VAE 解码（从引擎打出 `decoding N latents` 那行开始）。
   *
   * 分块解码也打 `=` + `it/s` 的进度条（1088×1920 是 `1/18 … 18/18`，一块一格），
   * 长得和采样一模一样。不单独认出来，它就会被当成「又一张图的采样」：
   * 进度条在解码一开始就跳满，标签显示「采样 18/18」。大图现在默认分块解码，每次都会碰到。
   */
  let decoding = false
  let decodeIndex = 0
  let lastDecodeStep = -1
  /** 跨 chunk 的残行缓冲：进度条靠 \r 原地刷新，一行很容易被切成两块 */
  let pending = ''
  const onEngineText = (text: string): void => {
    const parts = (pending + text).split(/\r|\n/)
    // 末段可能是半行，留到下次拼；但它也可能已经含完整的 `3/4`（进度条不换行），所以一起看
    pending = parts.pop() ?? ''
    if (pending.length > 4096) pending = pending.slice(-512)
    for (const raw of [...parts, pending]) {
      const line = raw.trim()
      if (!line) continue
      if (/decoding \d+ latents?/i.test(line)) {
        decoding = true
        lastDecodeStep = -1
        continue
      }
      // 高清修复的两行标记之后都是新一遍采样（模型放大器可能先解码一次），解码阶段到此为止
      if (/hires fix:/i.test(line)) decoding = false
      /**
       * 高清修复开始的标记。
       *
       * 这一行之后是**第二遍采样**，步数和请求的 `--hires-steps` 不一样 ——
       * 实测传 6 实际跑 7（引擎按 scheduler_steps 和 denoising_strength 自己推）。
       * 所以第二遍的总步数只能从输出里读，不能预测。
       * 同时把 lastStep 清掉：第二遍从 1 开始，不清的话会被误判成「下一张图」。
       */
      /**
       * 只认 `hires fix: upscaling` 这一句。
       *
       * 每个高清修复遍会打**两行** `hires fix:`（upscaling… 和 scheduler_steps=…），
       * 匹配得太宽就会把一遍数成两遍。也**不能**加 `phase === 'base'` 的前置条件 ——
       * batch 时顺序是 base1,base2,hires1,hires2，第二个 hires 标记来的时候
       * phase 已经是 hires 了，加了条件就会被漏掉、当成主采样。
       */
      if (/hires fix: upscaling/i.test(line)) {
        phase = 'hires'
        hiresDone += 1
        imageIndex = Math.min(batch, hiresDone)
        lastStep = -1
        mainLog('sd', 'debug', '进入高清修复', { 第几遍: hiresDone, 样本行: line.slice(0, 120) })
        continue
      }
      const match = /(?:^|[|\s])(\d{1,4})\s*\/\s*(\d{1,4})(?=\s|$|\s*-)/.exec(line)
      if (!match) continue
      const step = Number(match[1])
      const total = Number(match[2])
      /**
       * 怎么区分「采样进度」和「张量加载进度」—— 这两种都长得像 `52/149`。
       *
       * 实测的区别很稳定：
       * - 采样：进度条用 `=`，速率单位是 `it/s` 或 `s/it`
       * - 加载：进度条用 `#`，速率单位是 `GB/s` / `MB/s`
       * 原来是靠「总数 == 请求步数」过滤，那招在高清修复第二遍就失效了
       * （第二遍的总数预测不出来），所以换成看单位，更可靠也更通用。
       */
      /**
       * 注意**不能加 \b**：速率长这样 `1.35s/it` / `8.55it/s`，
       * `s` 前面是数字、`it` 前面也是数字，两边都是单词字符，加了 \b 就永远不匹配
       * —— 这个坑踩过一次，进度会整条静默失效（只剩「加载模型」和「完成」）。
       */
      const isSampling = /(?:it\/s|s\/it)/.test(line) && !line.includes('#')
      if (!isSampling || total <= 0 || step < 1 || step > total) continue
      if (decoding) {
        if (step === lastDecodeStep) continue
        // 块号回退 = 下一张图开始解码（batch 时引擎逐张解）
        if (decodeIndex === 0 || step < lastDecodeStep) decodeIndex += 1
        lastDecodeStep = step
        imageIndex = Math.min(batch, decodeIndex)
        const decoded = (imageIndex - 1 + step / total) / batch
        emit(
          step,
          total,
          batch > 1 ? `第 ${imageIndex}/${batch} 张 · 解码 ${step}/${total}` : `解码 ${step}/${total}`,
          SAMPLING_SHARE + (1 - SAMPLING_SHARE) * decoded
        )
        continue
      }
      /**
       * 同一步会被刷多次（进度条靠 \r 原地重画，一步可能出现两三行），必须去重。
       * 这条**不能省**：少了它，重复的同一步会被下面当成「步号回退」，
       * 于是每一步都误判成换了一张图 / 退回第一遍。
       */
      if (step === lastStep) continue
      /**
       * 一遍的开始有两种识别方式：
       * - 高清修复遍：靠上面的 `hires fix: upscaling` 标记（已经计过数了）
       * - 主采样遍：step 从头开始。第一遍是 sawProgress 还没置起来，
       *   之后的主采样遍是「步号严格变小」（同一步的重复刷新已经在上面去重了）
       */
      if (!sawProgress || (phase === 'base' && step < lastStep)) {
        phase = 'base'
        baseDone += 1
        imageIndex = Math.min(batch, baseDone)
      } else if (phase === 'hires' && step < lastStep) {
        /**
         * 已经进入高清修复阶段后，步号回退是**下一张的修复遍**，不是退回主采样。
         *
         * 依据是引擎的实际结构：它先把所有 latent 采完（base×N），
         * 再逐张做高清修复（hires×N），而 `hires fix: upscaling` 这个标记
         * 对整批只打一次 —— 所以后续几张的修复遍只能靠步号回退认出来。
         */
        hiresDone += 1
        imageIndex = Math.min(batch, hiresDone)
      }
      lastStep = step
      if (!sawProgress) {
        sawProgress = true
        mainLog('sd', 'debug', '识别到采样进度输出', { 样本行: line.slice(0, 160), totalSteps, batch, totalPasses })
      }
      const phaseText = phase === 'hires' ? `高清修复 ${step}/${total}` : `采样 ${step}/${total}`
      emit(step, total, batch > 1 ? `第 ${imageIndex}/${batch} 张 · ${phaseText}` : phaseText)
    }
  }

  // 本机 llama.cpp 对话模型占着 8–10GB 显存：出图前先关掉（下次对话自动重新加载）
  releaseLlamaGpu('出图')
  releaseAudioCaptionGpu('出图')
  const result = await mainSpan(
    'sd:generate',
    () =>
      runLogged('sd', runEngine.binary, args, {
        spawn: { cwd: runEngine.dir || undefined, env: buildSdEnv(runEngine) },
        // 和 preload 的 IPC 超时保持「引擎先超时」的关系，否则渲染层先报错、进程还在跑
        timeoutMs: SD_GENERATE_TIMEOUT_MS,
        slowMs: 5 * 60 * 1000,
        failOnNonZero: false,
        onStderr: onEngineText,
        onStdout: (chunk) => onEngineText(String(chunk)),
        onChild: (child) => {
          if (!requestId) return
          running.set(requestId, child)
          // 排队检查和 spawn 之间还有一个空窗，这里再确认一次
          if (cancelled.has(requestId)) {
            try {
              child.kill()
            } catch {
              /* 已经退出就无所谓了 */
            }
          }
        },
        data: { model: basename(modelPath), 家族: family.key, 模式: genMode }
      }),
    { slowMs: 10 * 60 * 1000, data: { modelId } }
  )
  if (requestId) running.delete(requestId)
  const wasCancelled = requestId ? cancelled.delete(requestId) : false
  if (wasCancelled) {
    mainLog('sd', 'info', '出图已取消', { requestId, 耗时ms: Date.now() - startedAt })
    return { ok: false, message: '已取消', used }
  }
  // 采样都跑完了，剩下的是写文件；直接按 1 报，别再去猜阶段
  emit(totalSteps, totalSteps, '写出图片…', 1)
  const tail = `${result.stdout}${result.stderr}`.replace(/\s+/g, ' ').trim()
  /**
   * 引擎输出的诊断嗅探。
   *
   * 关键改动：结论要**跟着返回值回到界面**。以前只写日志，用户在 UI 上只能看到
   * 一截 stderr（往往是 "ggml_new_object: not enough space in the context's memory pool"
   * 这种毫无指向性的话），根本不知道该改什么。
   */
  /**
   * 没出图时给界面的那两句话（见 nativeFailure.ts）。
   * 以前这里自己嗅探，`/tensor|shape/` 会命中正常的「loading tensors completed」，
   * 把一次显卡崩溃说成「组件挑错了」（2026-11-25 用户日志）；界面主信息还是一截原始日志。
   */
  const explainFailure = async (): Promise<{ message: string; hint: string; kind: string; evidence: string }> => {
    const accel = runEngine.engine === 'cuda12' ? 'cuda' : 'vulkan'
    const [gpu, otherAccelInstalled] = await Promise.all([
      nvidiaInfo().catch(() => null),
      sdEngineInstalled(runEngine.engine === 'cuda12' ? 'vulkan' : 'cuda12').catch(() => false)
    ])
    const big = outWidth * outHeight > 640 * 640
    const failure = explainNativeFailure(result, {
      engineName: `出图引擎（sd.cpp ${runEngine.label}）`,
      accel,
      gpu,
      settingsPath: 'API 配置 → Stable Diffusion.cpp → 引擎',
      otherAccelInstalled,
      smallerTry: big
        ? `把尺寸先降到 ${family.key === 'plain' ? '512×512' : '768×768'} 试一张`
        : batch > 1
          ? '一次只出 1 张试试'
          : undefined,
      timeoutMinutes: Math.round(SD_GENERATE_TIMEOUT_MS / 60000)
    })
    // 组件对不上时把这次挑到的组件写出来，用户才知道换哪个
    if (failure.kind === 'model-mismatch' && usedComponents.length) failure.cause += `这次用的配套文件：${usedComponents.join('、')}。`
    const text = failureText(failure)
    return { ...text, kind: failure.kind, evidence: failure.evidence }
  }

  /**
   * 收产物。
   *
   * batch>1 时按预期文件名逐个看，只收真的落盘了的 ——
   * 引擎可能中途 OOM，出了 2 张就退出；这时应该把这 2 张交出去，
   * 而不是因为第 3 张缺失就整批算失败。
   */
  // 引擎写在纯英文目录里的（临时目录含中文时）先搬回 kb-canvas；没写出来的返回空串，滤掉
  const produced = expectedOuts.map((file, index) => moveOutOfAsciiDir(file, finalOuts[index])).filter(Boolean)
  // 预览帧用完就删：一次 20 步 × 4 张就是 80 个文件，留着纯占地方
  const sweepPreview = (): void => {
    if (!previewRoot) return
    try {
      rmSync(previewRoot, { recursive: true, force: true })
    } catch (error) {
      mainLog('sd', 'debug', '清理预览帧失败（不影响结果）', {
        previewRoot,
        detail: error instanceof Error ? error.message : String(error)
      })
    }
  }

  if (!produced.length) {
    mainCount('sd.generate.failed')
    const explained = await explainFailure()
    mainCount(`sd.generate.failed.${explained.kind}`)
    mainError('sd', '出图失败：没有产出图片', undefined, {
      code: result.code,
      signal: result.signal,
      timedOut: result.timedOut,
      spawnError: result.spawnError,
      out,
      期望产物: expectedOuts,
      耗时ms: Date.now() - startedAt,
      归类: explained.kind,
      给用户的话: explained.message,
      原因和办法: explained.hint,
      原始报错行: explained.evidence || undefined,
      输出尾部: tail.slice(-800)
    })
    sweepPreview()
    return { ok: false, message: explained.message, hint: explained.hint, used }
  }
  const bytes = statSync(produced[0]).size
  /**
   * 空图算失败，不再当成功返回。
   *
   * 几百字节的 PNG 只能是纯色/全黑 —— 引擎退出码是 0，但结果不可用。
   * 以前 return ok:true，这张废图会一路进画布甚至进素材库，用户以为「生成了但很难看」，
   * 实际是根本没生成成功。宁可报错，也不要交付一张假货。
   */
  if (bytes < 2048) {
    mainCount('sd.generate.tinyImage')
    mainError('sd', '产出图片过小（<2KB），判为空图', undefined, {
      out: produced[0],
      字节: bytes,
      输出尾部: tail.slice(-500)
    })
    // 退出码是 0，只有输出里有具体报错（显存、组件对不上…）才用诊断结论，否则就是参数 / 配套问题
    const explained = await explainFailure()
    const specific = !['exit', 'crash', 'killed'].includes(explained.kind)
    const hint = specific
      ? explained.hint
      : '常见原因：配套文件（VAE / 文本编码器）和主模型不是一套，或者 cfg、步数设得太极端。怎么办：① 参数恢复默认再出一次  ② 在「API 配置 → Stable Diffusion.cpp」里点这个模型旁边的「下载」，把配套文件补成官方那一份'
    sweepPreview()
    return { ok: false, message: specific ? explained.message : '出图引擎跑完了，但出来的是一张纯色空图', hint, used }
  }
  mainLog('sd', 'info', '出图完成', {
    产物数: produced.length,
    期望数: batch,
    首张: produced[0],
    模式: genMode,
    首张KB: Math.round(bytes / 1024),
    采样器: sampler || '(家族默认)',
    调度器: scheduler || '(家族默认)',
    预览: previewMode,
    分块VAE: vaeTiled || undefined,
    耗时ms: Date.now() - startedAt
  })
  imageIndex = batch
  emit(totalSteps, totalSteps, '完成', 1)
  sweepPreview()
  // 少于要求的张数（引擎中途退了）要如实说，别让人以为 batch 设了没用
  const shortfall = produced.length < batch ? `（只出了 ${produced.length}/${batch} 张，引擎可能中途退出）` : ''
  const alpha = request.transparent ? await sdAlphaReport(produced[0], modelId) : undefined
  return {
    ok: true,
    path: produced[0],
    paths: produced,
    message: batch > 1 ? `生成完成，共 ${produced.length} 张${shortfall}` : '生成完成',
    hint: [fallbackNote, refNote, controlNote, alpha?.hint].filter(Boolean).join(' ') || undefined,
    used,
    alphaCoverage: alpha?.coverage
  }
}

/**
 * 透明背景请求出完图之后量一下到底透明了多少（sd-cli / sd-server 共用）。
 *
 * 低于 0.2% 基本就是一张满底图：模型这次没听提示词。不当失败（图本身是好的，用户也许要），
 * 但要在 hint 里说清楚，上层据此不把它标成透明叠加层。
 */
export async function sdAlphaReport(
  path: string,
  modelId: string
): Promise<{ coverage: number | undefined; hint?: string }> {
  const coverage = await measureAlphaCoverage(path)
  mainLog('sd', coverage != null && coverage < ALPHA_OVERLAY_MIN ? 'warn' : 'info', '透明背景出图：透明像素占比', {
    modelId,
    占比: coverage == null ? '(量不出来)' : Number(coverage.toFixed(4))
  })
  if (coverage == null) return { coverage }
  if (coverage < ALPHA_OVERLAY_MIN) {
    mainCount('sd.transparentButOpaque')
    return {
      coverage,
      hint: '这次出来的图几乎没有透明区域（模型没按透明背景出）。把描述写成「单个主体、无背景、不要地面和阴影」再出一次，或者对它跑一次 AI 抠像。'
    }
  }
  return { coverage }
}

/**
 * 出图产物的落盘路径。
 *
 * batch>1 时必须给引擎一个带 `%d` 的模板 —— 不带占位符的话多张图会互相覆盖，
 * 最后只剩一张。引擎按 `--output-begin-idx`（未指定 %d 时默认 1，指定了默认 0）
 * 依次编号，所以这里返回模板 + 预期的实际文件名列表。
 */
function outputPaths(batch: number): { template: string; expected: string[]; finals: string[] } {
  const finalDir = tempWorkDir('kb-canvas')
  mkdirSync(finalDir, { recursive: true })
  /**
   * sd-cli 写不了中文路径：报「saved (success)」但文件不在（中文用户名的电脑上 %TEMP% 就是中文）。
   * 这时让引擎写进纯英文目录，跑完由调用方按 finals 搬回 kb-canvas。临时目录是英文时两者相同。
   */
  const outDir = asciiSafeOutDir(finalDir, 'kb-canvas')
  const stem = `gen-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  if (batch <= 1) {
    const single = join(outDir, `${stem}.png`)
    return { template: single, expected: [single], finals: [join(finalDir, `${stem}.png`)] }
  }
  const template = join(outDir, `${stem}_%02d.png`)
  const expected: string[] = []
  // 路径里有 %d 时引擎从 0 开始编号
  for (let i = 0; i < batch; i += 1) {
    expected.push(join(outDir, `${stem}_${String(i).padStart(2, '0')}.png`))
  }
  return { template, expected, finals: expected.map((file) => join(finalDir, basename(file))) }
}

/**
 * 采样预览帧的落盘目录（每次请求一个独立子目录，跑完就能整体清掉）。
 * 临时目录含中文时落在纯英文目录里（同 outputPaths），并登记成可读目录，界面才能显示预览帧。
 */
export function canvasPreviewDir(requestId: string): string {
  const base = tempWorkDir('kb-canvas-preview')
  const root = asciiSafeOutDir(base, 'kb-canvas-preview')
  const dir = join(root, requestId.replace(/[^\w-]/g, '_'))
  mkdirSync(dir, { recursive: true })
  if (root !== base) registerMediaRoot(dir)
  return dir
}

/**
 * ESRGAN 真超分（`-M upscale`）。
 *
 * 之前「放大」一直是 ffmpeg 的 lanczos 插值 —— 那是把像素拉大，不会补细节，
 * 叫「AI 放大」是名不副实。sd-cli 本身支持 `--upscale-model`，模型目录规范里
 * 也早就留了 `upscale_models` 这一档，只是没人接。这里接上：
 * 有模型就走真超分，没有就返回 null 让调用方退回插值，并**如实告诉用户用的是哪种**。
 *
 * 注意 ESRGAN 是固定倍率的（一般 4×），倍率由模型本身决定，不接受任意 scale；
 * `--upscale-repeats` 可以叠跑，但会成倍放大，所以这里只跑一遍。
 */
export async function upscaleWithEsrgan(
  sourcePath: string,
  outPath: string
): Promise<{ ok: boolean; message: string } | null> {
  const settings = await loadApiSettings()
  const fields = settings.providers.sd?.fields ?? {}
  const modelDir = fields.modelDir?.trim() || ''
  if (!modelDir) return null
  const dirs = [join(modelDir, 'upscale_models'), join(modelDir, 'esrgan'), modelDir]
  const model = findInDirs(dirs, /(esrgan|realesr|4x|2x).*\.(pth|safetensors|bin)$/i)
  if (!model) {
    mainLog('sd', 'debug', '没有找到 ESRGAN 超分模型，放大将退回 lanczos 插值', { 找过的目录: dirs })
    return null
  }
  const engine = await resolveSdEngine(fields)
  if (!engine.binary) {
    mainLog('sd', 'debug', '有超分模型但没有 sd-cli，放大退回 lanczos 插值')
    return null
  }
  const runDir = asciiMirrorEngineDir(engine.dir)
  const runEngine = {
    ...engine,
    dir: runDir,
    runtimeDir: engine.runtimeDir ? asciiMirrorEngineDir(engine.runtimeDir) : '',
    binary: runDir !== engine.dir && engine.binary ? join(runDir, basename(engine.binary)) : engine.binary
  }
  const engineOut = asciiOutFile(outPath, 'kb-canvas-edit')
  const args = [
    '-M',
    'upscale',
    '--upscale-model',
    asciiMirrorFile(model),
    '-i',
    asciiMirrorFile(sourcePath),
    '-o',
    // 目标在中文路径（临时目录含中文）时 sd-cli 写不进去：先写纯英文目录，跑完搬回 outPath
    engineOut
  ]
  mainLog('sd', 'info', '走 ESRGAN 真超分', { model: basename(model), 源: basename(sourcePath) })
  return withModel('upscale', { file: model, detail: basename(sourcePath) }, runUpscale)
  async function runUpscale(): Promise<{ ok: boolean; message: string }> {
  releaseLlamaGpu('超分')
  releaseAudioCaptionGpu('超分')
  const result = await runLogged('sd', runEngine.binary, args, {
    spawn: { cwd: runEngine.dir || undefined, env: buildSdEnv(runEngine) },
    timeoutMs: 10 * 60 * 1000,
    slowMs: 60 * 1000,
    failOnNonZero: false,
    data: { model: basename(model) }
  })
  if (engineOut !== outPath) moveOutOfAsciiDir(engineOut, outPath)
  if (!existsSync(outPath) || statSync(outPath).size < 2048) {
    const tail = `${result.stdout}${result.stderr}`.replace(/\s+/g, ' ').trim().slice(-300)
    const text = failureText(
      explainNativeFailure(result, {
        engineName: `超分引擎（sd.cpp ${runEngine.label}）`,
        accel: runEngine.engine === 'cuda12' ? 'cuda' : 'vulkan',
        settingsPath: 'API 配置 → Stable Diffusion.cpp → 引擎',
        timeoutMinutes: 10
      })
    )
    mainError('sd', 'ESRGAN 超分失败，调用方会退回插值', undefined, { 给用户的话: text.message, 输出尾部: tail })
    return { ok: false, message: `${text.message}（已改用普通放大）｜${text.hint}` }
  }
  return { ok: true, message: `已用 ${basename(model)} 超分` }
  }
}

/**
 * 扫一遍风格资产目录，把 LoRA / IP-Adapter / CLIP Vision / ControlNet 的实际情况报给渲染层。
 *
 * 为什么不复用 listApiModels：那个只扫**模型目录**（modelDir），
 * 而这些文件在**风格资产目录**（styleDir）下 —— 渲染层原来完全看不到它们，
 * LoRA 只能让人手填文件名，填错了也只会得到一句「没生效」。
 *
 * 搜索的目录和 generateCanvasImage 里那套 styleRoots **必须一致**，
 * 否则界面上说「找到了」、真生成时又找不到，那种不一致最难查。
 */
export async function listSdStyleAssets(): Promise<SdStyleAssets> {
  const settings = await loadApiSettings()
  const fields = settings.providers.sd?.fields ?? {}
  const modelDir = fields.modelDir?.trim() || ''
  const styleDir = fields.styleDir?.trim() || ''
  const loraDir = fields.loraDir?.trim() || (styleDir ? join(styleDir, 'lora') : '')
  const roots = [
    styleDir,
    join(styleDir, 'lora'),
    join(styleDir, 'ip-adapter'),
    modelDir,
    ...SD_STYLE_DIRS.map((name) => join(modelDir, name)),
    ...SD_STYLE_DIRS.map((name) => join(styleDir, name)),
    // 一键下载的 IP-Adapter / CLIP Vision / ControlNet 落在模型目录的 components/（和 generateCanvasImage 的 assetRoots 一致）
    modelDir ? join(modelDir, 'components') : ''
  ].filter(Boolean)

  // LoRA 只看 loraDir：引擎那边下发的是 `--lora-model-dir`，只有这个目录里的文件才会被加载
  const loras = loraDir
    ? listDirsFiles(loraDir).filter((name) => /\.(safetensors|ckpt|pt)$/i.test(name)).sort()
    : []
  const ipAdapterSd15 = findInDirs(roots, /^ip-adapter.*sd15.*\.safetensors$/i)
  const ipAdapterSdxl = findInDirs(roots, /^ip-adapter.*sdxl.*\.safetensors$/i)
  const ipAdapter = fields.ipAdapterPath?.trim() || ipAdapterSd15 || ipAdapterSdxl || findInDirs(roots, /^ip-adapter.*\.safetensors$/i) || ''
  const clipVision = fields.clipVisionPath?.trim() || findInDirs(roots, /^clip_vision.*\.safetensors$/i) || ''
  const controlNet = fields.controlNetPath?.trim() || findInDirs(roots, /^control.*\.(safetensors|pth)$/i) || ''
  const controlNets: SdStyleAssets['controlNets'] = {}
  for (const type of ['canny', 'softedge', 'lineart', 'depth'] as const) {
    const hit = findInDirs(roots, new RegExp(`^control.*sd15.*${type === 'softedge' ? '(softedge|hed|pidi)' : type}.*\\.(safetensors|pth)$`, 'i'))
    if (hit) controlNets[type] = hit
  }

  mainLog('sd', 'info', '风格资产扫描完成', {
    loraDir: loraDir || '(未设置)',
    lora数: loras.length,
    有IPAdapter: Boolean(ipAdapter),
    有ClipVision: Boolean(clipVision),
    有ControlNet: Boolean(controlNet),
    目录存在情况: roots.map((dir) => `${dir}${existsSync(dir) ? '' : '(不存在)'}`)
  })
  return {
    loras,
    ipAdapter,
    ipAdapterSd15,
    ipAdapterSdxl,
    clipVision,
    controlNet,
    controlNets,
    roots,
    loraDir,
    defaultImageModel: fields.defaultImageModel?.trim() || ''
  }
}
