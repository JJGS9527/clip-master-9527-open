import { createHash } from 'node:crypto'
import { QWEN_CUSTOM, QWEN_CUSTOM_FILES } from '../shared/qwenCustomVoice'
import { copyFileSync, existsSync, linkSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { readdir } from 'node:fs/promises'
import { basename, dirname, extname, isAbsolute, join, parse, resolve } from 'node:path'
import { app } from 'electron'
import {
  mainCount,
  mainError,
  mainLog,
  mainSpan,
  registerDiagnosticsSection
} from './fileLog'
import { seedLib } from './libSeed'
import { llamaModelsInfo, testLlama } from './llamaServer'
import { runLogged } from './runLog'
import {
  FALLBACK_MODELS,
  inferModelKind,
  mergeLiveAndCatalog,
  normalizeModel,
  type ApiModelInfo,
  type ApiModelListResult,
  type ApiProviderId,
  type ApiTestResult
} from '../shared/apiSettings'
import { audioCppKindOf, getLocalModelPack, type LocalModelProviderId } from '../shared/localModelPacks'
import {
  looksLikeSdComponentFile,
  SD_COMPONENT_DIRS,
  SD_MAIN_DIRS,
  sdFamilyComponentsFor,
  sdPatternRegExp
} from '../shared/sdFolders'
import { SD_ENGINE_BUILDS, sdEngineBuildOf } from '../shared/enginePacks'

const WHISPER_BIN_NAMES = ['whisper-cli.exe', 'whisper-cli', 'whisper.exe', 'main.exe']
const SHERPA_BIN_NAMES = ['sherpa-onnx-offline.exe', 'sherpa-onnx-offline', 'sherpa-onnx.exe']
const SD_BIN_NAMES = ['sd-cli.exe', 'sd-cli', 'sd.exe']
const YUE_BIN_NAMES = ['audiocpp_cli.exe', 'audiocpp_cli', 'audiocpp.exe', 'audio-cli.exe']
const SD_ACCEL_DLL = { cuda12: 'ggml-cuda.dll', vulkan: 'ggml-vulkan.dll' } as const

const CUDA_HINTS = [
  'ggml-cuda',
  'cublas',
  'cudart',
  'onnxruntime_providers_cuda',
  'cudnn'
]

function libRootLooksRight(root: string, trace?: string[]): boolean {
  if (!existsSync(root)) {
    trace?.push(`不存在：${root}`)
    return false
  }
  if (
    existsSync(join(root, 'whisper.cpp-master')) ||
    existsSync(join(root, 'sherpa-onnx-master')) ||
    existsSync(join(root, 'matting-models')) ||
    existsSync(join(root, 'visual-clip', 'vision_model_quantized.onnx'))
  ) {
    trace?.push(`命中（有 whisper/sherpa/matting/visual-clip 子目录）：${root}`)
    return true
  }
  try {
    const hit = readdirSync(root).some((name) =>
      /^sd-.*bin-win-|^cudart-sd-bin|^audio\.?cpp|^yue-models/i.test(name) ||
      (/^ffmpeg/i.test(name) && ['ffmpeg.exe', 'ffmpeg'].some(exe =>
        existsSync(join(root, name, 'bin', exe)) || existsSync(join(root, name, exe))
      ))
    )
    trace?.push(`${hit ? '命中（有 ffmpeg/sd/cudart/audio.cpp/yue 子目录）' : '目录在但没有任何引擎子目录'}：${root}`)
    return hit
  } catch (error) {
    // 目录存在但读不了（权限/网络盘掉线）是「所有本地模型突然都找不到」的隐蔽原因
    trace?.push(`不可读（${error instanceof Error ? error.message : String(error)}）：${root}`)
    return false
  }
}

/** 库根目录解析结果缓存 + 解析过程，供诊断报告展示。 */
let libRootCache = ''
let libRootTrace: string[] = []
/** 解析出来的库是不是安装版自己的常驻库（{@link packagedUserLib}） */
let libRootIsUserLib = false

/** 从指定目录往上最多 8 层查找包含引擎的「库」。 */
function walkUpForLib(from: string, trace: string[]): string {
  let dir = from
  for (let i = 0; i < 8; i += 1) {
    const candidate = join(dir, '库')
    if (libRootLooksRight(candidate, trace)) return candidate
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return ''
}

/** 把安装包自带的引擎铺进常驻库目录（做法见 {@link seedLib}），并把结果记进日志。 */
function seedLibFrom(seed: string, lib: string): void {
  const result = seedLib(seed, lib)
  if (result.error) mainError('lib:root', '把安装包自带的引擎铺进库目录时出错', result.error, { seed, lib })
  const changed = result.linked + result.copied
  mainLog('lib:root', result.failed ? 'warn' : changed ? 'info' : 'debug', '安装包自带的引擎已铺进库目录', {
    seed,
    lib,
    硬链接: result.linked,
    复制: result.copied,
    已是最新: result.kept,
    失败: result.failed,
    ...(result.failures.length ? { 失败示例: result.failures } : {}),
    ms: result.ms
  })
}

// 常驻库与其他版本及其他用户配置相互独立，下载与升级均仅作用于此目录。
function packagedUserLibDir(): string {
  return join(app.getPath('userData'), 'lib')
}

function packagedUserLib(seed: string, trace: string[]): string {
  const lib = packagedUserLibDir()
  try {
    mkdirSync(lib, { recursive: true })
  } catch (error) {
    trace.push(`常驻库目录建不了（${error instanceof Error ? error.message : String(error)}）：${lib}`)
    return ''
  }
  if (existsSync(seed)) seedLibFrom(seed, lib)
  else trace.push(`安装包里没有引擎种子：${seed}`)
  return lib
}

/** 安装版使用常驻库并铺入随包引擎。开发版从 appPath 和工作目录向上找。 */
export function resolveLibRoot(): string {
  if (libRootCache) return libRootCache
  const trace: string[] = []

  const fromEnv = process.env.KB_OPEN_LIB_ROOT?.trim()
  // 源码工作区可以只装 FFmpeg，也可以先打开空库再下载模型。显式目录不能跌回父工程的库。
  if (fromEnv && (!app.isPackaged || libRootLooksRight(fromEnv, trace))) {
    libRootCache = resolve(fromEnv)
    libRootTrace = trace
    mainLog('lib:root', 'info', '库根目录已确定', { root: libRootCache, 来源: 'KB_OPEN_LIB_ROOT 环境变量' })
    return libRootCache
  }

  if (app.isPackaged) {
    const seed = join(process.resourcesPath, '库')
    const lib = packagedUserLib(seed, trace)
    if (lib) {
      libRootCache = lib
      libRootTrace = trace
      libRootIsUserLib = true
      mainLog('lib:root', libRootLooksRight(lib, trace) ? 'info' : 'warn', '库根目录已确定', {
        root: lib,
        来源: '安装版常驻库目录'
      })
      return lib
    }
  } else {
    for (const from of [app.getAppPath()]) {
      const hit = walkUpForLib(from, trace)
      if (hit) {
        libRootCache = hit
        libRootTrace = trace
        mainLog('lib:root', 'info', '库根目录已确定', { root: hit, 来源: from })
        return hit
      }
    }
  }

  libRootCache = app.isPackaged ? packagedUserLibDir() : join(app.getAppPath(), '库')
  libRootIsUserLib = app.isPackaged
  libRootTrace = trace
  // 走到这里意味着后面所有引擎/模型解析都会失败，必须是 error 级
  mainCount('lib.root.notFound')
  mainError('lib:root', '没有找到有效的库根目录，本地引擎与模型全部不可用', undefined, {
    兜底使用: libRootCache,
    KB_OPEN_LIB_ROOT: process.env.KB_OPEN_LIB_ROOT ?? '(未设置)',
    打包态: app.isPackaged,
    appPath: app.getAppPath(),
    cwd: process.cwd(),
    怎么修: '设置 KB_OPEN_LIB_ROOT 环境变量指向「库」目录',
    过程: trace
  })
  return libRootCache
}

/**
 * 库根目录是不是安装版自己的常驻库（`userData/lib`）。
 *
 * 资产目录默认放在库的同级，但这个常驻库在隐藏目录里，资产要换个用户找得到的地方（见 storage.ts）。
 */
export function libRootIsPackagedUserLib(): boolean {
  resolveLibRoot()
  return libRootIsUserLib
}

export function nvidiaSmiCandidates(): string[] {
  return [
    'nvidia-smi',
    join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'nvidia-smi.exe'),
    join(process.env.ProgramFiles || 'C:\\Program Files', 'NVIDIA Corporation', 'NVSMI', 'nvidia-smi.exe'),
    ...(process.env.CUDA_PATH ? [join(process.env.CUDA_PATH, 'bin', 'nvidia-smi.exe')] : [])
  ]
}

export async function detectNvidia(): Promise<{ ok: boolean; name: string }> {
  for (const cmd of nvidiaSmiCandidates()) {
    const result = await runLogged('nvidia-smi', cmd, ['--query-gpu=name', '--format=csv,noheader'], {
      timeoutMs: 15_000,
      slowMs: 5000,
      // 候选就是拿来试错的，失败是正常流程
      failOnNonZero: false
    })
    if (result.spawnError || !result.ok) continue
    const name = result.stdout.trim().split(/\r?\n/)[0] ?? ''
    if (name) {
      mainLog('local:nvidia', 'info', 'nvidia-smi 检测到显卡', { name, 来源: cmd })
      return { ok: true, name }
    }
  }
  // nvidia-smi 全失败时退到 WMI 查显卡名 —— 这条路径慢得多，值得单独留痕
  mainLog('local:nvidia', 'debug', 'nvidia-smi 全部不可用，退回 PowerShell 查询显卡')
  const wmi = await runLogged(
    'nvidia-wmi',
    'powershell',
    ['-NoProfile', '-Command', '(Get-CimInstance Win32_VideoController).Name'],
    { timeoutMs: 30_000, slowMs: 8000, failOnNonZero: false }
  )
  if (wmi.ok) {
    const all = wmi.stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
    const name = all.find((line) => /nvidia|geforce|rtx|quadro|tesla/i.test(line)) ?? ''
    if (name) {
      mainLog('local:nvidia', 'info', 'WMI 检测到 NVIDIA 显卡', { name, 全部显卡: all })
      return { ok: true, name }
    }
    mainLog('local:nvidia', 'info', '本机没有 NVIDIA 显卡，本地 GPU 引擎不可用', { 全部显卡: all })
  }
  mainCount('local.nvidia.notFound')
  return { ok: false, name: '' }
}

/** @param quiet 判成 CPU 版时不记 warn（sherpa 的 CPU 版是正经用法，每次转写都记一条就成了噪音） */
export function looksLikeCudaBuild(binaryPath: string, quiet = false): boolean {
  const folder = dirname(binaryPath)
  const nearby = [
    folder,
    join(folder, '..'),
    join(folder, 'lib'),
    join(folder, '..', 'lib')
  ]
  for (const dir of nearby) {
    if (!existsSync(dir)) continue
    try {
      // 只认文件：引擎跑在 ASCII 镜像里时，上一层是 clipmaster-open-runtime，里面全是别的引擎的镜像目录，
      // 名字里带 cudart 的目录（CUDA 运行库的镜像）会把 CPU 版误判成 CUDA 版
      const names = readdirSync(dir, { withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => entry.name)
      const hit = names.find((name) => CUDA_HINTS.some((hint) => name.toLowerCase().includes(hint)))
      if (hit) {
        mainLog('local:binary', 'debug', '判定为 CUDA 版（找到 CUDA 相关库）', {
          binary: basename(binaryPath),
          证据: hit,
          目录: dir
        })
        return true
      }
    } catch {
      continue
    }
  }
  // 「像 CPU 版」会导致引擎被拒用，用户只看到一句「暂不接入」，这里说清检查过哪些目录
  mainLog('local:binary', quiet ? 'debug' : 'warn', '没找到 CUDA 相关库，判定为 CPU 版', {
    binary: binaryPath,
    检查过的目录: nearby,
    期望关键字: CUDA_HINTS
  })
  return false
}

export async function findBinary(preferred: string, sourceDir: string, names: string[]): Promise<string> {
  if (preferred) {
    if (existsSync(preferred)) {
      mainLog('local:binary', 'debug', '使用手填的可执行文件路径', { preferred })
      return preferred
    }
    // 用户在设置里填了路径但文件不在，之前会静默退回自动搜索，用户以为自己填的生效了
    mainLog('local:binary', 'warn', '手填的可执行文件路径不存在，退回自动搜索', { preferred })
  }
  /**
   * 常见的 CMake 产物布局都要覆盖 —— 少一个目录，用户就会看到「没找到 xxx.exe，请先构建」
   * 而他明明已经构建好了。带 cuda 的放在前面：这些项目的 CUDA 版和 CPU 版会同时存在，
   * 而配置里选了 cuda 后端就该优先用 CUDA 产物。
   */
  const roots = [
    sourceDir,
    join(sourceDir, 'build-cuda'),
    join(sourceDir, 'build-cuda', 'bin'),
    join(sourceDir, 'build-cuda', 'bin', 'Release'),
    join(sourceDir, 'build', 'cuda', 'bin'),
    join(sourceDir, 'build', 'cuda', 'bin', 'Release'),
    join(sourceDir, 'build', 'cuda'),
    join(sourceDir, 'build', 'windows-cuda-release', 'bin'),
    join(sourceDir, 'build', 'windows-cuda-release'),
    join(sourceDir, 'build'),
    join(sourceDir, 'build', 'bin'),
    join(sourceDir, 'build', 'bin', 'Release'),
    join(sourceDir, 'build', 'Release')
  ]
  for (const root of roots) {
    for (const name of names) {
      const full = join(root, name)
      if (existsSync(full)) {
        mainLog('local:binary', 'info', '找到可执行文件', { binary: full })
        return full
      }
    }
  }
  mainCount('local.binary.notFound')
  mainLog('local:binary', 'warn', '没有找到可执行文件', {
    sourceDir,
    期望文件名: names,
    找过的目录: roots
  })
  return ''
}

async function listDir(dir: string): Promise<{ name: string; isDir: boolean }[]> {
  if (!dir) return []
  if (!existsSync(dir)) return []
  try {
    const entries = await readdir(dir, { withFileTypes: true })
    // 没下完的文件（.part / .tmp / .download）不算：半截模型被当成配件拿去用，引擎只会报张量不匹配
    return entries.filter((item) => !/\.(part|tmp|download|crdownload)$/i.test(item.name)).map((item) => ({ name: item.name, isDir: item.isDirectory() }))
  } catch (error) {
    // 原来这里会抛出去，上层扫描函数没有 try/catch，一个不可读目录能让整次「列出模型」失败
    mainError('local:scan', '目录读取失败，本次扫描会漏掉这个目录', error, { dir })
    mainCount('local.listDir.failed')
    return []
  }
}

function whisperIdFromFile(name: string): string {
  return name.replace(/^ggml-/i, '').replace(/\.bin$/i, '')
}

async function scanWhisperModels(modelDir: string): Promise<ApiModelInfo[]> {
  const dirs = [modelDir, join(modelDir, 'models')]
  const seen = new Set<string>()
  const models: ApiModelInfo[] = []
  for (const dir of dirs) {
    for (const entry of await listDir(dir)) {
      if (entry.isDir || !/^ggml-.+\.bin$/i.test(entry.name)) continue
      const id = whisperIdFromFile(entry.name)
      if (!id || seen.has(id)) continue
      seen.add(id)
      models.push(normalizeModel({ id, name: `Whisper ${id}`, kind: 'asr', ownedBy: 'installed' }))
    }
  }
  return models
}

async function scanMattingModels(modelDir: string): Promise<ApiModelInfo[]> {
  const dirs = [modelDir, join(modelDir, 'models')]
  const seen = new Set<string>()
  const models: ApiModelInfo[] = []
  for (const dir of dirs) {
    for (const entry of await listDir(dir)) {
      if (entry.isDir || !/\.onnx$/i.test(entry.name)) continue
      const id = entry.name.replace(/\.onnx$/i, '')
      if (!id || seen.has(id)) continue
      seen.add(id)
      models.push(normalizeModel({ id, name: id, kind: 'matting', ownedBy: 'installed' }))
    }
  }
  return models
}

const SD_MODEL_EXT = /\.(safetensors|gguf|ckpt|sft)$/i

/**
 * 图片/视频生成模型的依赖规则（和 sdGenerate 实际拼参数时一致）：
 * - Z-Image / Ovis-Image → 需要 Qwen3-4B 或 Ovis 文本编码器 + VAE(ae_z_image)
 * - Qwen-Image → Qwen2.5-VL + mmproj + qwen_image_vae
 * - Flux2 / Flux / Chroma / SD3.5 → 文本编码器（clip_l/clip_g/t5xxl 或 mistral/flux2_ae）
 * - Wan / Hunyuan / MiniMax 视频 → VAE + umt5（I2V/FLF2V 还要 clip_vision）
 * - SD1.5 / SDXL / 普通 checkpoint → 单文件即可
 */
const SD_ROLE_LABELS: Record<string, string> = {
  vae: 'VAE',
  llm: '文本编码器',
  llmVision: '视觉投影',
  clipL: '文本编码器 CLIP-L',
  clipG: '文本编码器 CLIP-G',
  t5xxl: '文本编码器 T5-XXL',
  clipVision: '图像编码器'
}

/**
 * 模型需要哪些配套（**和生成时挑组件的规则同源** shared/sdFolders.ts）：
 * 家族里声明了哪些角色就报哪些，再按各角色的文件名模式判断本机有没有。
 */
function sdRequirementsFor(modelId: string): Array<{ role: string; roleKey: string; example: string }> {
  const family = sdFamilyComponentsFor(modelId)
  return Object.entries(family.roles).map(([roleKey, patterns]) => ({
    role: SD_ROLE_LABELS[roleKey] ?? roleKey,
    roleKey,
    example: patterns?.[0] ?? ''
  }))
}

async function scanSdModels(modelDir: string): Promise<ApiModelInfo[]> {
  // 目录规范对齐 ComfyUI（含别名：text_encoders=clip、unet=diffusion_models 等）
  const dirs = SD_MAIN_DIRS.map((name) => join(modelDir, name)).filter((item) => item !== '')
  const seen = new Set<string>()
  const models: ApiModelInfo[] = []
  const present = new Set<string>()
  const componentFiles: Array<{ name: string; dir: string }> = []
  const componentNames: string[] = []
  for (const name of SD_COMPONENT_DIRS) {
    for (const entry of await listDir(join(modelDir, name))) {
      if (entry.isDir) continue
      present.add(entry.name.toLowerCase())
      componentNames.push(entry.name.toLowerCase())
      componentFiles.push({ name: entry.name, dir: name })
    }
  }
  /** 按家族模式判断某个角色是否已有文件（例如 flux2 的 VAE 要是 flux2_ae*） */
  const hasRole = (modelId: string, role: string): boolean => {
    const patterns = sdFamilyComponentsFor(modelId).roles[role as never] as string[] | undefined
    if (!patterns?.length) return false
    return componentNames.some((name) => patterns.some((pattern) => sdPatternRegExp(pattern).test(name)))
  }
  /**
   * 先把主模型目录里混着的配套文件挑出来。
   *
   * 根目录既是「主模型」扫描目录、又是大家拷文件时最顺手的地方，
   * 所以 VAE / 文本编码器经常就躺在那儿。不挑出来的话它们会进「主模型」下拉，
   * 选中必定失败而且报错看不出原因。挑出来的归到配套文件列表（手动指定组件时能选）。
   * 但**不算进依赖检查**（hasRole 只看 componentNames）：出图自动挑组件只在子目录里找（SD_COMPONENT_DIRS），
   * 算进来的话界面打 ✓、一出图又报缺件。在 API 窗口点那个组件的「下载」会把它挪进 components/，不重下。
   */
  const mainEntries: Array<{ dir: string; name: string }> = []
  for (const dir of dirs) {
    for (const entry of await listDir(dir)) {
      if (entry.isDir || !SD_MODEL_EXT.test(entry.name)) continue
      if (looksLikeSdComponentFile(entry.name)) {
        const relDir = relative(modelDir, dir)
        present.add(entry.name.toLowerCase())
        componentFiles.push({ name: entry.name, dir: relDir })
        mainLog('local:models', 'info', '主模型目录里的文件按文件名判定为配套组件，不列进主模型', {
          文件: entry.name,
          目录: relDir || '模型目录根'
        })
        continue
      }
      mainEntries.push({ dir, name: entry.name })
    }
  }
  for (const { dir, name: fileName } of mainEntries) {
    const id = fileName.replace(SD_MODEL_EXT, '')
    if (!id || seen.has(id)) continue
    seen.add(id)
    const requires = sdRequirementsFor(id).map((item) => ({
      role: item.role,
      fileName: item.example ? `${item.example}*` : '',
      present: hasRole(id, item.roleKey)
    }))
    models.push(
      normalizeModel({
        id,
        name: id,
        /**
         * 家族表标了 video 的（LTX）按视频列：和官方目录里同 id 的条目归到同一组，
         * 也不会混进出图的模型下拉里（拿它出图只会被 resolveSdRun 拦下）。
         * 其余照旧按图像列 —— 文件名猜不准用途时，宁可多列进图像组。
         */
        kind: sdFamilyComponentsFor(id).video ? 'video' : 'image',
        ownedBy: 'installed',
        requires: requires.length ? requires : undefined,
        folder: relative(modelDir, dir) || '模型目录根'
      })
    )
  }
  // 配套文件（VAE / 文本编码器 / LoRA…）也列出来，按 ComfyUI 类目归类，方便对照放文件
  for (const file of componentFiles) {
    // dir 为空 = 文件就在模型目录根，id 里不能多一道斜杠（主进程要用它 join 出绝对路径）
    const id = file.dir ? `component:${file.dir}/${file.name}` : `component:${file.name}`
    if (seen.has(id)) continue
    seen.add(id)
    models.push(
      normalizeModel({
        id,
        name: file.name,
        kind: 'image',
        ownedBy: 'component',
        folder: file.dir || '模型目录根',
        note: '配套文件（供模型加载用，不能当主模型选）'
      })
    )
  }
  return models
}

/** 取相对路径做「目录名」展示；同路径返回空串 */
function relative(root: string, target: string): string {
  if (!root || root === target) return ''
  return target.startsWith(root) ? target.slice(root.length).replace(/^[\\/]+/, '') : target
}

// 完整目录才可选用，尤其不能把下载到一半的主权重当成可配音的模型。
export function customVoiceDir(modelDir: string): string | undefined {
  for (const dir of [join(modelDir, QWEN_CUSTOM), join(modelDir, 'models', QWEN_CUSTOM)]) {
    if (!existsSync(dir)) continue
    if (QWEN_CUSTOM_FILES.every((name) => {
      const f = statSync(join(dir, name), { throwIfNoEntry: false })
      return f?.isFile() && f.size > 0
    })) return dir
  }
  return undefined
}

async function scanYueModels(modelDir: string): Promise<ApiModelInfo[]> {
  const dirs = [modelDir, join(modelDir, 'models')]
  const seen = new Set<string>()
  const models: ApiModelInfo[] = []
  // audio.cpp 系（TTS/音乐）除主模型外，通常还要 VAE / 编解码 / 条件编码器 / sidecars
  const componentNames: string[] = []
  for (const dir of [modelDir, join(modelDir, 'components'), join(modelDir, 'sidecars')]) {
    for (const entry of await listDir(dir)) {
      if (!entry.isDir) componentNames.push(entry.name.toLowerCase())
    }
  }
  const has = (pattern: RegExp): boolean => componentNames.some((name) => pattern.test(name))
  const requirementsFor = (id: string): Array<{ role: string; fileName: string; present: boolean }> => {
    const s = id.toLowerCase()
    const list: Array<{ role: string; fileName: string; present: boolean }> = []
    if (/yue|music|song/.test(s)) {
      list.push({ role: 'VAE', fileName: 'yue2-vae-*.gguf', present: has(/yue2?-vae/) })
      list.push({ role: '编解码 / sidecar', fileName: 'sidecars/*', present: has(/codec|connector|tokenizer|condition_encoder/) })
    }
    if (/tts|voice|speech|kokoro|supertonic|magpie|neutts/.test(s)) {
      list.push({ role: '音色 / 说话人文件', fileName: '（随模型包提供）', present: true })
    }
    return list
  }
  for (const dir of dirs) {
    for (const entry of await listDir(dir)) {
      if (entry.isDir || !/\.gguf$/i.test(entry.name)) continue
      if (/vae|codec|connector|tokenizer|condition_encoder|mmproj/i.test(entry.name)) continue
      const id = entry.name.replace(/\.gguf$/i, '')
      if (!id || id === QWEN_CUSTOM || seen.has(id)) continue
      seen.add(id)
      const requires = requirementsFor(id)
      models.push(
        normalizeModel({
          id,
          name: id,
          kind: audioCppKindOf(id),
          ownedBy: 'installed',
          requires: requires.length ? requires : undefined,
          folder: dir === modelDir ? '模型目录根' : 'models'
        })
      )
    }
  }
  if (customVoiceDir(modelDir)) {
    models.push(normalizeModel({ id: QWEN_CUSTOM, name: 'Qwen3-TTS 0.6B CustomVoice（Ryan）', kind: 'tts', ownedBy: 'installed', folder: QWEN_CUSTOM }))
  }
  return models
}

function sherpaLooksLikeModel(name: string): boolean {
  return /^(sherpa-onnx|vits-|kokoro|matcha|moonshine|zipvoice|funasr|sense-voice|paraformer)/i.test(name)
}

async function scanSherpaModels(modelDir: string): Promise<ApiModelInfo[]> {
  const dirs = [modelDir, join(modelDir, 'models'), join(modelDir, 'pretrained_models')]
  const seen = new Set<string>()
  const models: ApiModelInfo[] = []
  for (const dir of dirs) {
    for (const entry of await listDir(dir)) {
      if (!entry.isDir || !sherpaLooksLikeModel(entry.name)) continue
      if (seen.has(entry.name)) continue
      seen.add(entry.name)
      // sherpa 是「一个模型 = 一个目录」：里面必须有 tokens.txt，TTS 还要 espeak-ng-data
      const files = (await listDir(join(dir, entry.name))).map((item) => item.name.toLowerCase())
      const kind = inferModelKind(entry.name)
      const hasOnnx = files.some((name) => name.endsWith('.onnx'))
      const hasTokens = files.some((name) => name === 'tokens.txt')
      const needsEspeak = kind === 'tts' || /vits|kokoro|matcha|piper|espeak/i.test(entry.name)
      const hasEspeak = files.some((name) => name.includes('espeak-ng-data'))
      models.push(
        normalizeModel({
          id: entry.name,
          name: entry.name,
          kind,
          ownedBy: 'installed',
          folder: dir === modelDir ? '模型目录根' : relative(modelDir, dir) || 'models',
          requires: [
            { role: 'ONNX 模型', fileName: '*.onnx', present: hasOnnx },
            { role: '词表 tokens.txt', fileName: 'tokens.txt', present: hasTokens },
            ...(needsEspeak
              ? [{ role: '音素数据 espeak-ng-data', fileName: 'espeak-ng-data/', present: hasEspeak }]
              : [])
          ]
        })
      )
    }
  }
  return models
}

export function resolveMattingModelPath(modelDir: string, modelId: string): string {
  const pack = getLocalModelPack('matting', modelId)
  const names = pack ? [pack.fileName, `${modelId}.onnx`] : [`${modelId}.onnx`]
  const roots = [modelDir, join(modelDir, 'models')]
  for (const root of roots) {
    for (const name of names) {
      const full = join(root, name)
      if (existsSync(full)) return full
    }
  }
  mainLog('matting:resolve', 'debug', '抠像模型未命中', {
    modelId,
    期望文件名: names,
    找过的目录: roots
  })
  return ''
}

export function resolveMattingModelWithFallback(modelDir: string, preferred: string[]): string {
  for (const id of preferred) {
    const found = resolveMattingModelPath(modelDir, id)
    if (found) {
      if (id !== preferred[0]) {
        // 用了备选模型 → 抠像质量和用户预期不一样，必须能看出来
        mainLog('matting:resolve', 'warn', '首选抠像模型不存在，已退到备选', {
          首选: preferred[0],
          实际: id
        })
        mainCount('matting.model.fallback')
      }
      return found
    }
  }
  mainCount('matting.model.notFound')
  mainLog('matting:resolve', 'warn', '所有候选抠像模型都不存在', {
    modelDir: modelDir || '(未设置)',
    候选: preferred
  })
  return ''
}

export function resolveWhisperModelPath(modelDir: string, modelId: string): string {
  const id = modelId.replace(/^ggml-/i, '').replace(/\.bin$/i, '')
  const names = id
    ? [`ggml-${id}.bin`, `${id}.bin`, `ggml-${modelId}.bin`, modelId]
    : [modelId]
  const roots = [modelDir, join(modelDir, 'models')]
  for (const root of roots) {
    for (const name of names) {
      if (!name) continue
      const full = join(root, name)
      if (existsSync(full)) return full
    }
  }
  return ''
}

/** 路径里有没有非 ASCII 字符（中文目录会让 whisper-cli / cmake 这类原生程序崩溃 0xC0000409） */
export function hasNonAscii(value: string): boolean {
  for (const char of value) {
    if (char.charCodeAt(0) > 127) return true
  }
  return false
}

/**
 * 把 whisper 的 exe + 所有 DLL 镜像到**纯英文目录**再用：
 * 中文路径会让 whisper-cli 在读模型时直接崩（0xC0000409），实测把模型/exe 放到
 * 英文路径就正常。优先硬链接（同盘瞬间完成），失败再复制。
 */
function asciiRuntimeName(sourceExeDir: string): string {
  const sub = basename(sourceExeDir)
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/[^A-Za-z0-9._-]/g, '') || 'engine'
  let hash = 0
  for (let index = 0; index < sourceExeDir.length; index += 1) {
    hash = (hash * 31 + sourceExeDir.charCodeAt(index)) >>> 0
  }
  return `${sub.slice(0, 28)}-${hash.toString(16)}`
}

function asciiRuntimeDir(sourceExeDir: string): string {
  /**
   * 必须放在**盘根**（路径里还有中文的话 whisper-cli / sd-cli 都会崩；盘根还能同盘硬链接，秒完成），
   * 但**每个来源目录各占一个子目录** —— 否则 whisper 与 sd 的 ggml*.dll 会互相覆盖，
   * 引擎启动就报 0xC0000139（入口点找不到）。
   */
  const driveRoot = parse(sourceExeDir).root || 'C:\\'
  const name = asciiRuntimeName(sourceExeDir)
  /**
   * 候选顺序：盘根 → userData → `%PUBLIC%` → `%ProgramData%`。
   * userData 只在路径是英文时才放进来：中文用户名的电脑上它在用户目录下，镜像过去引擎照样读不了；
   * 这时盘根又建不了目录（有的电脑不让普通用户在盘根建文件夹），就退到公用目录（只认纯英文的值）。
   * 和来源同盘时硬链接，不同盘时下面会改成复制。
   */
  const userDataDir = join(app.getPath('userData'), 'ascii-runtime', name)
  const candidates = [join(driveRoot, 'clipmaster-open-runtime', name)]
  if (!hasNonAscii(userDataDir)) candidates.unshift(userDataDir)
  for (const envDir of [process.env.PUBLIC, process.env.ProgramData]) {
    if (envDir && isAbsolute(envDir) && !hasNonAscii(envDir)) candidates.push(join(envDir, 'clipmaster-open-runtime', name))
  }
  for (const dir of candidates) {
    try {
      mkdirSync(dir, { recursive: true })
      // 目录已存在时 mkdir 不报错，但可能是别的账户建的、写不进去：真写一个文件试试（模型目录没有 exe/dll，下面不会写任何东西）
      const probe = join(dir, `.kb-write-${process.pid}-${Date.now()}`)
      writeFileSync(probe, '')
      rmSync(probe, { force: true })
      let linked = 0
      let copied = 0
      let skipped = 0
      for (const name of readdirSync(sourceExeDir)) {
        if (!/\.(exe|dll)$/i.test(name)) continue
        const from = join(sourceExeDir, name)
        const to = join(dir, name)
        if (existsSync(to)) {
          skipped += 1
          continue
        }
        try {
          linkSync(from, to)
          linked += 1
        } catch {
          copyFileSync(from, to)
          copied += 1
        }
      }
      mainLog('local:ascii', 'info', '引擎目录已镜像到纯英文路径', {
        源: sourceExeDir,
        镜像: dir,
        硬链接: linked,
        复制: copied,
        已存在: skipped
      })
      return dir
    } catch (error) {
      mainLog('local:ascii', 'warn', '镜像目录候选失败，换下一个', {
        候选: dir,
        detail: error instanceof Error ? error.message : String(error)
      })
    }
  }
  // 镜像全失败 → 原生程序会拿到中文路径，whisper-cli / sd-cli 会直接崩 0xC0000409。
  // 这是「引擎莫名闪退」的头号原因，必须是 error 级并说清后果。
  mainCount('local.ascii.mirrorFailed')
  mainError(
    'local:ascii',
    '无法镜像到纯英文目录，引擎将使用中文路径运行，很可能直接崩溃（0xC0000409）',
    undefined,
    { 源: sourceExeDir, 试过的候选: candidates }
  )
  return sourceExeDir
}

/**
 * 目录 + 路径哈希 → 同盘纯英文镜像目录。
 * 不同来源目录里的同名文件（例如两个都叫 ae.safetensors）会各自落在自己的子目录，不会互相覆盖。
 */
function asciiMirrorDirFor(sourceDir: string): string {
  // 和 asciiRuntimeDir 用同一套「每个来源目录一个子目录」规则，避免不同引擎的同名 dll 互相覆盖
  return asciiRuntimeDir(sourceDir)
}

/**
 * 镜像文件用的文件名：本来就是英文就原样；带中文（用户素材「参考图 人像.png」「我的音色.wav」）时
 * 只留英文部分再加原名的哈希，扩展名不变（引擎按扩展名认格式），同一个原名每次得到同一个镜像名。
 */
export function asciiFileName(name: string): string {
  if (!hasNonAscii(name)) return name
  const ext = extname(name)
  const stem = name.slice(0, name.length - ext.length).replace(/[^A-Za-z0-9._-]/g, '').slice(0, 40)
  let hash = 0
  for (let index = 0; index < name.length; index += 1) hash = (hash * 31 + name.charCodeAt(index)) >>> 0
  const safeExt = hasNonAscii(ext) ? '' : ext
  return `${stem ? `${stem}-` : ''}u${hash.toString(16)}${safeExt}`
}

/**
 * 把单个文件镜像到纯英文目录（硬链接优先）。
 * sd-cli / whisper 这类原生程序**读不了中文路径**：实测中文路径会被读成乱码，报 "not found"。
 */
export function asciiMirrorFile(filePath: string): string {
  if (!filePath || !existsSync(filePath) || !hasNonAscii(filePath)) return filePath
  try {
    // An already-linked model needs no writes, DLL enumeration or probe.
    const cached = join(parse(filePath).root, 'clipmaster-open-runtime', asciiRuntimeName(dirname(filePath)), asciiFileName(basename(filePath)))
    if (existsSync(cached)) {
      const original = statSync(filePath, { bigint:true })
      const mirror = statSync(cached, { bigint:true })
      if (original.ino && original.dev === mirror.dev && original.ino === mirror.ino) return cached
    }
    const dir = asciiMirrorDirFor(dirname(filePath))
    mkdirSync(dir, { recursive: true })
    const target = join(dir, asciiFileName(basename(filePath)))
    if (!existsSync(target)) {
      try {
        linkSync(filePath, target)
      } catch {
        copyFileSync(filePath, target)
      }
    }
    if (existsSync(target)) {
      mainLog('local:ascii', 'debug', '文件已镜像到纯英文路径', {
        源: filePath,
        镜像: target
      })
      return target
    }
    mainError('local:ascii', '文件镜像后目标不存在，仍用中文路径（引擎可能读不到）', undefined, {
      源: filePath,
      目标: target
    })
    return filePath
  } catch (error) {
    mainCount('local.ascii.fileMirrorFailed')
    mainError('local:ascii', '文件镜像失败，引擎将拿到中文路径，可能报 not found 或崩溃', error, {
      源: filePath
    })
    return filePath
  }
}

/** 把一个目录里的文件硬链接（失败则复制）到目标目录，`rename` 给出镜像里的文件名。返回成功数与失败数 */
function linkFilesInto(fromDir: string, toDir: string, rename: (name: string) => string = (name) => name): { linked: number; failed: number } {
  let linked = 0
  let failed = 0
  mkdirSync(toDir, { recursive: true })
  for (const entry of readdirSync(fromDir, { withFileTypes: true })) {
    if (!entry.isFile()) continue
    const from = join(fromDir, entry.name)
    const to = join(toDir, rename(entry.name))
    if (existsSync(to)) {
      linked += 1
      continue
    }
    try {
      linkSync(from, to)
      linked += 1
    } catch {
      try {
        copyFileSync(from, to)
        linked += 1
      } catch (error) {
        // 单个文件失败不影响其它，但要能看出漏了哪些（LoRA 少一个就是「效果没生效」）
        failed += 1
        mainLog('local:ascii', 'warn', '目录镜像里单个文件失败', {
          file: entry.name,
          detail: error instanceof Error ? error.message : String(error)
        })
      }
    }
  }
  return { linked, failed }
}

/**
 * 把整个目录（一层）里的文件镜像到纯英文目录，返回镜像目录；给 --lora-model-dir 这类目录参数用。
 *
 * `subDirs` 是要一起带过去的子目录名（只带一层）。YuE2 就需要这个：
 * 引擎除了主模型还会读模型目录下的 `sidecars/`（tokenizer 与几个 config.json），
 * 只镜像顶层文件的话引擎能找到 gguf 但找不到 sidecars，报的又是另一个错。
 *
 * `asciiNames`：镜像里的文件名也换成英文（{@link asciiFileName}），目录本身是英文、只有文件名带中文时也镜像。
 * LoRA 目录要这个：sd-cli 按提示词 `<lora:名:权重>` 里的名字拼路径找文件，名字带中文就报 `can not found lora`、
 * 静默不生效（2026-12-03 实测）。调用方要用 {@link asciiFileName} 把引用的文件名换成同一个英文名。
 */
export function asciiMirrorDir(dirPath: string, subDirs: string[] = [], opts: { asciiNames?: boolean } = {}): string {
  if (!dirPath || !existsSync(dirPath)) return dirPath
  const namesNeedMirror = (): boolean => {
    try {
      return readdirSync(dirPath).some((name) => hasNonAscii(name))
    } catch {
      return false
    }
  }
  if (!hasNonAscii(dirPath) && !(opts.asciiNames && namesNeedMirror())) return dirPath
  try {
    const dir = asciiMirrorDirFor(dirPath)
    const top = linkFilesInto(dirPath, dir, opts.asciiNames ? asciiFileName : undefined)
    let subLinked = 0
    const subMissing: string[] = []
    for (const name of subDirs) {
      const source = join(dirPath, name)
      if (!existsSync(source)) {
        subMissing.push(name)
        continue
      }
      subLinked += linkFilesInto(source, join(dir, name)).linked
    }
    if (top.linked > 0) {
      mainLog('local:ascii', 'info', '目录已镜像到纯英文路径', {
        源: dirPath,
        镜像: dir,
        成功: top.linked,
        失败: top.failed,
        子目录文件: subLinked,
        子目录缺失: subMissing
      })
      return dir
    }
    mainError('local:ascii', '目录镜像一个文件都没成功，仍用中文路径', undefined, {
      源: dirPath,
      失败: top.failed
    })
    return dirPath
  } catch (error) {
    mainCount('local.ascii.dirMirrorFailed')
    mainError('local:ascii', '目录镜像失败，引擎将拿到中文路径', error, { 源: dirPath })
    return dirPath
  }
}

/**
 * 给原生引擎当**输出目录**用的纯英文路径。
 *
 * 和上面几个镜像函数是相反的方向：那些是「把已有文件搬到英文路径」，
 * 这个是「挑一个引擎写得进去的英文目录」。`--out` 落在中文路径上时
 * audiocpp_cli 这类程序会静默写不出文件，上层只能报「没有产出」，
 * 查起来完全看不出是路径问题。
 */
export function asciiSafeOutDir(preferred: string, fallbackName: string): string {
  if (!hasNonAscii(preferred)) {
    mkdirSync(preferred, { recursive: true })
    return preferred
  }
  const driveRoot = parse(preferred).root || parse(app.getPath('userData')).root
  /**
   * 候选顺序：
   * 1. 同盘盘根 `clipmaster-open-out`（原来就用这个，同盘搬回原位是一次 rename）；
   * 2. 公用目录 `%PUBLIC%`、`%ProgramData%`（盘根不让普通用户建目录的电脑上兜底；只认纯英文的值）。
   * 中文用户名的电脑上 `%TEMP%`、userData 都带中文，不能拿它们兜底。
   * 不用 8.3 短路径：中文系统上短名照样带中文（实测 `kb测试短名` → `KB测试~1`），有的卷还关了短名。
   */
  const candidates: string[] = [join(driveRoot, 'clipmaster-open-out', fallbackName), join(driveRoot, 'clipmaster-open-out')]
  for (const envDir of [process.env.PUBLIC, process.env.ProgramData]) {
    if (envDir && isAbsolute(envDir) && !hasNonAscii(envDir)) candidates.push(join(envDir, 'clipmaster-open-out', fallbackName))
  }
  for (const dir of candidates) {
    try {
      mkdirSync(dir, { recursive: true })
      // 目录已存在时 mkdir 不报错，但可能是别的账户建的、写不进去：真写一个文件试试
      const probe = join(dir, `.kb-write-${process.pid}-${Date.now()}`)
      writeFileSync(probe, '')
      rmSync(probe, { force: true })
      mainLog('local:ascii', 'info', '产物目录含中文，改用纯英文目录', { 原目录: preferred, 实际: dir })
      return dir
    } catch (error) {
      mainLog('local:ascii', 'warn', '英文产物目录候选失败，换下一个', {
        候选: dir,
        detail: error instanceof Error ? error.message : String(error)
      })
    }
  }
  mainCount('local.ascii.outDirFailed')
  mainError('local:ascii', '找不到可用的纯英文产物目录，引擎可能写不出文件', undefined, {
    原目录: preferred,
    试过的候选: candidates
  })
  mkdirSync(preferred, { recursive: true })
  return preferred
}

/**
 * 原生引擎要**写**的单个文件：目标路径含中文时，换成纯英文目录（{@link asciiSafeOutDir}）里的文件，
 * 引擎写完后用 {@link moveOutOfAsciiDir} 搬回目标位置。目标是纯英文时原样返回。
 */
export function asciiOutFile(target: string, fallbackName: string): string {
  if (!hasNonAscii(target)) return target
  const dir = asciiSafeOutDir(dirname(target), fallbackName)
  const name = basename(target)
  return join(dir, hasNonAscii(name) ? `out-${Date.now()}-${Math.random().toString(36).slice(2, 7)}${extname(name)}` : name)
}

/**
 * 把引擎写在纯英文目录里的产物搬回原本要放的位置（{@link asciiSafeOutDir} 的反方向）。
 * 同盘 rename，跨盘复制后删源；搬不动就留在原处，返回它现在的位置。源文件不存在时返回空串。
 */
export function moveOutOfAsciiDir(from: string, to: string): string {
  if (!existsSync(from)) return ''
  if (resolve(from).toLowerCase() === resolve(to).toLowerCase()) return from
  try {
    mkdirSync(dirname(to), { recursive: true })
    try {
      renameSync(from, to)
    } catch {
      copyFileSync(from, to)
      rmSync(from, { force: true })
    }
    return to
  } catch (error) {
    mainCount('local.ascii.moveBackFailed')
    mainLog('local:ascii', 'warn', '引擎产物没能搬回原目录，留在纯英文目录里用', {
      源: from,
      目标: to,
      detail: error instanceof Error ? error.message : String(error)
    })
    return from
  }
}

/** 引擎目录（exe + 所有 dll）镜像：复用盘根那套目录，sd-cli 需要 dll 与 exe 同级 */
export function asciiMirrorEngineDir(dirPath: string): string {
  if (!dirPath || !existsSync(dirPath) || !hasNonAscii(dirPath)) return dirPath
  return asciiRuntimeDir(dirPath)
}

/** 模型文件也镜像到英文目录 */
function asciiFilePath(filePath: string): string {
  if (!hasNonAscii(filePath)) return filePath
  const dir = asciiRuntimeDir(dirname(filePath))
  const target = join(dir, basename(filePath))
  try {
    if (!existsSync(target)) {
      try {
        linkSync(filePath, target)
      } catch {
        // 模型文件常有几 GB，走复制会很慢，这一条能解释「第一次转写特别久」
        mainLog('local:ascii', 'warn', '硬链接失败，改为复制模型文件（可能耗时较久）', {
          源: filePath,
          目标: target
        })
        copyFileSync(filePath, target)
      }
    }
    if (existsSync(target)) return target
    mainError('local:ascii', '模型文件镜像后不存在，仍用中文路径', undefined, { 源: filePath, target })
    return filePath
  } catch (error) {
    mainCount('local.ascii.modelMirrorFailed')
    mainError('local:ascii', '模型文件镜像失败，引擎读中文路径可能崩溃', error, { 源: filePath })
    return filePath
  }
}

export async function resolveWhisperRuntime(fields: Record<string, string>): Promise<{
  binary: string
  modelPath: string
  modelId: string
  message: string
}> {
  const libRoot = resolveLibRoot()
  const sourceDir = fields.sourceDir || join(libRoot, 'whisper.cpp-master')
  let binary = await findBinary(fields.binaryPath || '', sourceDir, WHISPER_BIN_NAMES)
  const modelId = fields.defaultAsrModel || 'large-v3-turbo'
  let modelPath = resolveWhisperModelPath(fields.modelDir || '', modelId)
  mainLog('whisper:resolve', 'debug', '解析 whisper 运行时', {
    sourceDir,
    binary,
    modelId,
    modelPath,
    modelDir: fields.modelDir || '(未设置)'
  })
  if (!binary) {
    mainCount('whisper.resolve.noBinary')
    mainLog('whisper:resolve', 'warn', '没有找到 whisper-cli，本地转写不可用', {
      sourceDir,
      期望文件名: WHISPER_BIN_NAMES
    })
    return { binary: '', modelPath: '', modelId, message: '没有找到 GPU 版 whisper-cli' }
  }
  if (!modelPath) {
    mainCount('whisper.resolve.noModel')
    mainLog('whisper:resolve', 'warn', '没有找到 whisper 模型文件', {
      modelId,
      modelDir: fields.modelDir || '(未设置)',
      期望文件: `ggml-${modelId}.bin`
    })
    return { binary, modelPath: '', modelId, message: `没有找到模型 ggml-${modelId}.bin，请先在 API 设置里下载` }
  }
  // 中文路径会让 whisper-cli 崩溃：镜像到纯英文目录
  if (hasNonAscii(binary) || hasNonAscii(modelPath)) {
    mainLog('whisper:resolve', 'info', '路径含非 ASCII 字符，执行英文目录镜像', {
      binary含中文: hasNonAscii(binary),
      模型含中文: hasNonAscii(modelPath)
    })
    const mirrorDir = asciiRuntimeDir(dirname(binary))
    const exeName = basename(binary)
    if (existsSync(join(mirrorDir, exeName))) binary = join(mirrorDir, exeName)
    else {
      mainError('whisper:resolve', '镜像目录里没有 whisper-cli，仍用原中文路径（大概率崩溃）', undefined, {
        mirrorDir,
        exeName
      })
    }
    modelPath = asciiFilePath(modelPath)
  }
  mainLog('whisper:resolve', 'info', 'whisper 运行时就绪', { binary, modelPath, modelId })
  return { binary, modelPath, modelId, message: 'ok' }
}

/**
 * 找出某个 sherpa 模型所在的目录。
 *
 * sherpa 和 whisper 的模型形态不一样：whisper 是**单个 ggml-xxx.bin 文件**，
 * sherpa 是**一整个目录**（若干 .onnx + tokens.txt，有的还带 espeak-ng-data）。
 * 所以这里返回目录而不是文件路径，具体用哪个 .onnx 由 asrSherpa 按模型族判定。
 *
 * 查找顺序和 scanSherpaModels 保持一致，否则会出现「设置页列得出、转写时找不到」。
 */
function resolveSherpaModelDir(modelDir: string, modelId: string): string {
  if (!modelDir) return ''
  const candidates = [
    join(modelDir, modelId),
    join(modelDir, 'models', modelId),
    join(modelDir, 'pretrained_models', modelId)
  ]
  for (const dir of candidates) {
    if (existsSync(join(dir, 'tokens.txt'))) return dir
  }
  // modelDir 本身就是模型目录（用户直接把路径填到具体模型上）
  if (existsSync(join(modelDir, 'tokens.txt'))) return modelDir
  // 有 目录但没有 tokens.txt：也返回，让上层报「缺 tokens.txt」而不是笼统的「找不到模型」
  for (const dir of candidates) {
    if (existsSync(dir)) return dir
  }
  return ''
}

export async function resolveSherpaRuntime(fields: Record<string, string>): Promise<{
  binary: string
  modelDir: string
  modelId: string
  message: string
}> {
  const libRoot = resolveLibRoot()
  const sourceDir = fields.sourceDir || join(libRoot, 'sherpa-onnx-master')
  let binary = await findBinary(fields.binaryPath || '', sourceDir, SHERPA_BIN_NAMES)
  const modelId = fields.defaultAsrModel || 'sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17'
  let modelDir = resolveSherpaModelDir(fields.modelDir || '', modelId)
  mainLog('sherpa:resolve', 'debug', '解析 sherpa 运行时', {
    sourceDir,
    binary,
    modelId,
    modelDir,
    配置的模型根: fields.modelDir || '(未设置)'
  })
  if (!binary) {
    mainCount('sherpa.resolve.noBinary')
    mainLog('sherpa:resolve', 'warn', '没有找到 sherpa-onnx-offline，本地 sherpa 转写不可用', {
      sourceDir,
      期望文件名: SHERPA_BIN_NAMES
    })
    return {
      binary: '',
      modelDir: '',
      modelId,
      message: `没有找到 sherpa-onnx-offline（在 ${sourceDir} 下找过 build-cuda/bin、build/bin 等目录）：在「API 配置 → Sherpa-ONNX → 引擎配置 → 下载引擎」里装官方 CPU 版`
    }
  }
  if (!modelDir) {
    mainCount('sherpa.resolve.noModel')
    mainLog('sherpa:resolve', 'warn', '没有找到 sherpa 模型目录', {
      modelId,
      配置的模型根: fields.modelDir || '(未设置)'
    })
    return {
      binary,
      modelDir: '',
      modelId,
      message: `模型目录里没有「${modelId}」。sherpa 的模型是一整个目录（含 tokens.txt 与 .onnx），请在 API 配置里点该模型的「下载」`
    }
  }
  if (!existsSync(join(modelDir, 'tokens.txt'))) {
    mainCount('sherpa.resolve.noTokens')
    return {
      binary,
      modelDir: '',
      modelId,
      message: `「${modelId}」目录里没有 tokens.txt（${modelDir}），模型包可能没解压完整`
    }
  }
  // 中文路径对 sherpa 同样致命（onnxruntime 读不了非 ASCII 路径）。
  // exe 要连同 dll 一起镜像，模型目录里那几个 onnx 走硬链接，不会真的复制。
  if (hasNonAscii(binary) || hasNonAscii(modelDir)) {
    mainLog('sherpa:resolve', 'info', '路径含非 ASCII 字符，执行英文目录镜像', {
      binary含中文: hasNonAscii(binary),
      模型目录含中文: hasNonAscii(modelDir)
    })
    if (hasNonAscii(binary)) {
      const mirrorDir = asciiMirrorEngineDir(dirname(binary))
      const exeName = basename(binary)
      if (existsSync(join(mirrorDir, exeName))) binary = join(mirrorDir, exeName)
      else {
        mainError('sherpa:resolve', '镜像目录里没有 sherpa-onnx-offline，仍用原中文路径（大概率失败）', undefined, {
          mirrorDir,
          exeName
        })
      }
    }
    // Whisper 族的模型目录下还有 test_wavs 之类子目录，用不到，只镜像顶层文件
    if (hasNonAscii(modelDir)) modelDir = asciiMirrorDir(modelDir)
  }
  mainLog('sherpa:resolve', 'info', 'sherpa 运行时就绪', { binary, modelDir, modelId })
  return { binary, modelDir, modelId, message: 'ok' }
}

export type SdEngineInfo = {
  engine: 'cuda12' | 'vulkan'
  dir: string
  binary: string
  runtimeDir: string
  accel: boolean
  label: string
}

export async function resolveSdEngine(fields: Record<string, string>): Promise<SdEngineInfo> {
  const libRoot = resolveLibRoot()
  let engine: SdEngineInfo['engine'] = fields.engine === 'vulkan' ? 'vulkan' : 'cuda12'
  let dir = fields.engineDir?.trim() || ''
  if (dir && !existsSync(dir)) dir = ''
  let binaryPath = fields.binaryPath?.trim() || ''
  const hasCli = (folder: string): boolean => SD_BIN_NAMES.some((bin) => existsSync(join(folder, bin)))
  const scan = async (cuda: boolean): Promise<string> => {
    /**
     * 同类型（CUDA / Vulkan）装了好几版时挑**认得的最新版**，而不是目录列举顺序里的第一个。
     * 按名字排序碰巧是对的（1d0a58a < 7f410a3 只是巧合），下一版提交号换个开头就反了。
     */
    const found: Array<{ dir: string; rank: number; order: number }> = []
    for (const entry of await listDir(libRoot)) {
      if (!entry.isDir) continue
      const name = entry.name.toLowerCase()
      if (!/^sd-.*bin-win-/.test(name)) continue
      if (cuda !== name.includes('cuda')) continue
      // 目录在、sd-cli 不在（解压到一半、被删了一部分）：不算装了，免得挑中它就再也找不到能用的那个
      if (!hasCli(join(libRoot, entry.name))) continue
      found.push({ dir: join(libRoot, entry.name), rank: sdEngineBuildOf(entry.name)?.rank ?? -1, order: found.length })
    }
    found.sort((left, right) => right.rank - left.rank || left.order - right.order)
    return found[0]?.dir ?? ''
  }
  /**
   * 设置里钉着的是**认得的旧版**，而旁边（库里 / 同一个上级目录）装了同类型的新版 → 用新版。
   *
   * 默认设置就把 engineDir / binaryPath 写死成 7f410a3 的目录，「下载引擎」装好新版也不改设置；
   * 不换的话新版永远用不上，Qwen-Image 2.1 这类新模型一跑就是引擎不认识的模型。
   * 不认得的目录（自己编译的、别处拷来的）照设置用，不替人做主 —— 见 SD_ENGINE_BUILDS。
   */
  if (dir) {
    const pinned = sdEngineBuildOf(basename(dir))
    if (pinned && pinned.rank >= 0) {
      const roots = Array.from(new Set([dirname(dir), libRoot].filter(Boolean)))
      let newer = ''
      for (let rank = SD_ENGINE_BUILDS.length - 1; rank > pinned.rank && !newer; rank -= 1) {
        const name = `sd-master-${SD_ENGINE_BUILDS[rank]}-bin-win-${pinned.variant}`
        newer = roots.map((root) => join(root, name)).find((candidate) => hasCli(candidate)) ?? ''
      }
      if (newer) {
        mainLog('sd:resolve', 'info', '设置里的出图引擎是旧版，库里装了新版，改用新版', {
          设置: dir,
          实际: newer,
          说明: '不用改设置；想固定用旧版就把它挪出库目录，或在设置里指向不在版本表里的目录'
        })
        dir = newer
      }
    }
  }
  if (!dir) {
    dir = await scan(engine === 'cuda12')
    const explicit = binaryPath
    if (!dir && !(explicit && existsSync(explicit))) {
      // 设置里选的那种引擎没装、另一种装了，就先用装了的：安装包只带 Vulkan 版（CUDA 版连运行时
      // 要 1 GB 多），而默认设置是 CUDA —— 不换的话装好就出不了图，界面只说「找不到 sd-cli」
      const other = await scan(engine !== 'cuda12')
      if (other) {
        const wanted = engine
        engine = engine === 'cuda12' ? 'vulkan' : 'cuda12'
        dir = other
        mainLog('sd:resolve', 'warn', '设置里选的出图引擎没装，改用已装的另一种', { 设置: wanted, 实际: engine, dir })
      }
    }
  }
  /**
   * sd-cli 路径钉在**同类型旧版**目录里、而上面定下来的是新版目录：路径作废，用新版目录里的 exe。
   * 不然 dir 是新版、exe 是旧版 —— 日志里看着用的新引擎，实际跑的还是旧的，最难查。
   */
  if (binaryPath && dir) {
    const pinnedBin = sdEngineBuildOf(basename(dirname(binaryPath)))
    const chosen = sdEngineBuildOf(basename(dir))
    if (pinnedBin && chosen && pinnedBin.rank >= 0 && chosen.rank > pinnedBin.rank && pinnedBin.variant === chosen.variant) {
      mainLog('sd:resolve', 'info', '设置里的 sd-cli 路径指着旧版目录，改用新版目录里的', { 设置: binaryPath, 目录: dir })
      binaryPath = ''
    }
  }
  const binary = await findBinary(binaryPath, dir, SD_BIN_NAMES)
  /**
   * 设置里手填的 sd-cli 可以不在引擎目录里。真正跑的是那个 exe，ggml 也是从 exe 旁边加载 CUDA / Vulkan 后端，
   * 所以引擎目录以 exe 所在目录为准。以前加速库在 engineDir 里查：exe 那边明明有 ggml-cuda.dll、出图时也加载了 CUDA，
   * 「测试连接」却报「旁边没有 ggml-cuda.dll，像是 CPU 版，暂不接入」；中文路径要镜像时还会镜像错目录、跑错 exe。
   */
  const binDir = binary ? dirname(binary) : ''
  if (binDir && dir && resolve(binDir).toLowerCase() !== resolve(dir).toLowerCase()) {
    mainLog('sd:resolve', 'info', '设置里的 sd-cli 不在引擎目录里，按 sd-cli 所在目录算', { 引擎目录: dir, sdCli: binary })
    dir = binDir
  }
  if (!dir && binary) dir = binDir
  // 引擎类型跟着 exe 旁边实际的加速库走（设置里选 CUDA、sd-cli 却指着 Vulkan 版，或者反过来）
  if (dir && !existsSync(join(dir, SD_ACCEL_DLL[engine]))) {
    const other: SdEngineInfo['engine'] = engine === 'cuda12' ? 'vulkan' : 'cuda12'
    if (existsSync(join(dir, SD_ACCEL_DLL[other]))) {
      mainLog('sd:resolve', 'warn', 'sd-cli 旁边是另一种加速库，按实际的引擎类型算', { 设置: engine, 实际: other, dir })
      engine = other
    }
  }
  const wantCuda = engine === 'cuda12'
  let runtimeDir = fields.runtimeDir?.trim() || ''
  if (runtimeDir && !existsSync(runtimeDir)) runtimeDir = ''
  if (runtimeDir && !existsSync(join(runtimeDir, 'cudart64_12.dll'))) {
    const beside = join(dirname(runtimeDir), 'cudart-sd-bin-win-cu12-x64')
    if (existsSync(beside) && existsSync(join(beside, 'cudart64_12.dll'))) runtimeDir = beside
  }
  if (!runtimeDir && wantCuda) {
    if (dir && existsSync(join(dir, 'cudart64_12.dll'))) {
      runtimeDir = dir
    } else {
      // sd.cpp 自己的 cudart 包，或者「下载引擎」装的 NVIDIA 官方 CUDA 12 运行库（cudart-cu12-win-x64）
      runtimeDir = await findCudaRuntimeDir(libRoot, SD_CUDA_RUNTIME)
    }
  }
  const accel = Boolean(dir && existsSync(join(dir, SD_ACCEL_DLL[engine])))
  const info: SdEngineInfo = { engine, dir, binary, runtimeDir, accel, label: wantCuda ? 'CUDA 12' : 'Vulkan' }
  // 出图失败几乎都能从这一行看出来：目录/可执行文件/加速库/CUDA运行时 缺哪一样
  mainLog('sd:resolve', binary && accel ? 'info' : 'warn', 'sd 引擎解析结果', {
    engine,
    dir: dir || '(未找到)',
    binary: binary || '(未找到)',
    runtimeDir: runtimeDir || '(未找到)',
    加速库: `${SD_ACCEL_DLL[engine]} ${accel ? '存在' : '缺失'}`,
    libRoot
  })
  if (wantCuda && binary && !runtimeDir) {
    mainCount('sd.resolve.noCudaRuntime')
    mainLog('sd:resolve', 'warn', '缺少 CUDA 运行时目录（cudart64_12.dll），引擎启动会失败', {
      提示: '在「API 配置 → Stable Diffusion.cpp → 引擎配置 → 下载引擎」里装「CUDA 12 运行库」'
    })
  }
  return info
}

/** 库里装没装某一种 sd 引擎（CUDA 版 / Vulkan 版，带加速库的才算）：崩溃提示里决定说不说「换 Vulkan 试试」 */
export async function sdEngineInstalled(kind: SdEngineInfo['engine']): Promise<boolean> {
  const libRoot = resolveLibRoot()
  for (const entry of await listDir(libRoot)) {
    const name = entry.name.toLowerCase()
    if (!entry.isDir || !/^sd-.*bin-win-/.test(name) || (kind === 'cuda12') !== name.includes('cuda')) continue
    const dir = join(libRoot, entry.name)
    if (SD_BIN_NAMES.some((bin) => existsSync(join(dir, bin))) && existsSync(join(dir, SD_ACCEL_DLL[kind]))) return true
  }
  return false
}

/** 模型目录里真正装好了的出图主模型 id（不含配套文件）：报「没找到模型」时告诉用户手上有哪些 */
export async function installedSdModelIds(modelDir: string): Promise<string[]> {
  if (!modelDir) return []
  return (await scanSdModels(modelDir)).filter((model) => model.ownedBy === 'installed').map((model) => model.id)
}

/** sd.cpp CUDA 版要的运行库 */
const SD_CUDA_RUNTIME = ['cudart64_12.dll', 'cublas64_12.dll', 'cublasLt64_12.dll']
/** audio.cpp 要的运行库（它的 exe 直接导入这几个，少一个就 0xC0000135 起不来） */
const YUE_CUDA_RUNTIME = ['cudart64_12.dll', 'cublas64_12.dll', 'cublasLt64_12.dll', 'cufft64_11.dll']

/**
 * 库里第一个装齐了 `needs` 的 CUDA 12 运行库目录（名字像 cudart-*cu12*）。
 *
 * 只看名字不够：sd.cpp 自己的 cudart 包没有 cuFFT，audio.cpp 拿它照样起不来；
 * 解压到一半的目录也不能用。都不齐就返回空串，调用方再退到 CUDA Toolkit。
 */
async function findCudaRuntimeDir(libRoot: string, needs: string[]): Promise<string> {
  for (const entry of await listDir(libRoot)) {
    if (!entry.isDir || !/^cudart-.*cu12/i.test(entry.name)) continue
    const dir = join(libRoot, entry.name)
    if (needs.every((name) => existsSync(join(dir, name)))) return dir
  }
  return ''
}

/** 装了的 CUDA Toolkit 12.x 里，版本最高、而且有 `needs` 这几个 DLL 的 bin 目录 */
async function findCudaToolkitBin(needs: string[]): Promise<string> {
  const roots = [
    process.env.CUDA_PATH?.trim() ? join(process.env.CUDA_PATH.trim(), '..') : '',
    join(process.env.ProgramFiles || 'C:\\Program Files', 'NVIDIA GPU Computing Toolkit', 'CUDA')
  ].filter(Boolean)
  const found: { version: number[]; bin: string }[] = []
  for (const root of [...new Set(roots)]) {
    for (const entry of await listDir(root)) {
      const match = /^v12\.(\d+)$/i.exec(entry.name)
      if (!entry.isDir || !match) continue
      const bin = join(root, entry.name, 'bin')
      if (needs.every((name) => existsSync(join(bin, name)))) found.push({ version: [12, Number(match[1])], bin })
    }
  }
  found.sort((a, b) => b.version[1] - a.version[1])
  return found[0]?.bin ?? ''
}

export function buildSdEnv(engine: SdEngineInfo): NodeJS.ProcessEnv {
  const dirs = [engine.dir, engine.runtimeDir].filter((item): item is string => Boolean(item))
  const env: NodeJS.ProcessEnv = { ...process.env }
  if (!dirs.length) return env
  const current = env.PATH ?? env.Path ?? ''
  const merged = [...dirs, current].filter(Boolean).join(';')
  env.PATH = merged
  env.Path = merged
  return env
}

async function probeSdBinary(engine: SdEngineInfo): Promise<{ ok: boolean; output: string }> {
  const result = await runLogged('sd:probe', engine.binary, ['--help'], {
    spawn: { cwd: engine.dir || undefined, env: buildSdEnv(engine) },
    timeoutMs: 15_000,
    slowMs: 6000,
    failOnNonZero: false,
    data: { engine: engine.engine, runtimeDir: engine.runtimeDir }
  })
  const output = `${result.stdout}${result.stderr}` || result.spawnError
  const ok = !result.spawnError && (result.code === 0 || output.length > 0)
  mainLog('sd:probe', ok ? 'info' : 'warn', ok ? '引擎可启动' : '引擎无法启动', {
    binary: engine.binary,
    code: result.code,
    timedOut: result.timedOut,
    spawnError: result.spawnError,
    输出字节: output.length,
    // 0xC0000135/0xC0000139 = 缺 DLL，是这里最常见的失败，给出可直接行动的提示
    提示:
      result.code === 3221225781
        ? '缺少依赖 DLL（0xC0000135），检查 cudart / ggml 加速库是否在 PATH'
        : result.code === 3221225785
          ? 'DLL 入口点找不到（0xC0000139），可能是不同引擎的同名 DLL 互相覆盖'
          : undefined
  })
  return { ok, output }
}

export function resolveSdModelPath(modelDir: string, modelId: string): string {
  if (!modelId) {
    mainLog('sd:resolve', 'warn', '没有指定模型 id，出图会失败')
    return ''
  }
  const id = modelId.replace(SD_MODEL_EXT, '')
  const names = [`${id}.safetensors`, `${id}.gguf`, `${id}.ckpt`, `${id}.sft`, id, modelId]
  const roots = [modelDir, join(modelDir, 'models'), join(modelDir, 'checkpoints'), join(modelDir, 'unet')]
  for (const root of roots) {
    for (const name of names) {
      if (!name) continue
      const full = join(root, name)
      if (existsSync(full)) {
        mainLog('sd:resolve', 'debug', '找到主模型文件', { modelId, path: full })
        return full
      }
    }
  }
  mainCount('sd.model.notFound')
  mainLog('sd:resolve', 'warn', '找不到主模型文件，出图会失败', {
    modelId,
    期望文件名: names.filter(Boolean),
    找过的目录: roots
  })
  return ''
}

export type YueEngineInfo = {
  dir: string
  binary: string
  runtimeDir: string
  label: string
}

// 部分 Windows 构建只在可执行文件旁找 CUDA DLL。不给用户安装目录写文件，
// 仅为随库引擎建立按文件版本隔离的运行目录，升级引擎后不会沿用旧 DLL。
function yueRuntimeBinary(binary: string, runtimeDir: string): string {
  if (process.platform !== 'win32' || !binary || !runtimeDir) return binary
  const source = dirname(binary)
  if (YUE_CUDA_RUNTIME.every((n) => existsSync(join(source, n))) ||
      !YUE_CUDA_RUNTIME.every((n) => existsSync(join(runtimeDir, n)))) return binary
  try {
    const dlls = readdirSync(source).filter((n) => /[.]dll$/i.test(n) && !YUE_CUDA_RUNTIME.includes(n.toLowerCase()))
    const files = [binary, ...dlls.map((n) => join(source, n)), ...YUE_CUDA_RUNTIME.map((n) => join(runtimeDir, n))]
    const key = createHash('sha256')
    for (const file of files) {
      const st = statSync(file)
      key.update(`${file}|${st.size}|${st.mtimeMs}\n`)
    }
    const dest = join(app.getPath('userData'), 'yue-runtime', key.digest('hex').slice(0, 20))
    mkdirSync(dest, { recursive: true })
    for (const file of files) {
      const target = join(dest, basename(file))
      if (existsSync(target) && statSync(target).size === statSync(file).size) continue
      try { linkSync(file, target) } catch { copyFileSync(file, target) }
    }
    return join(dest, basename(binary))
  } catch (error) {
    mainError('yue:resolve', '无法准备配音运行库，沿用原引擎目录', error)
    return binary
  }
}

export async function resolveYueEngine(fields: Record<string, string>): Promise<YueEngineInfo> {
  const libRoot = resolveLibRoot()
  let dir = fields.engineDir?.trim() || ''
  if (dir && !existsSync(dir)) dir = ''
  if (!dir) {
    for (const entry of await listDir(libRoot)) {
      if (entry.isDir && /^audio\.?cpp/i.test(entry.name)) {
        dir = join(libRoot, entry.name)
        break
      }
    }
  }
  const preferred = fields.binaryPath?.trim() || ''
  let binary = preferred && existsSync(preferred) ? preferred : ''
  if (!binary) {
    const roots = [
      dir,
      join(dir, 'bin'),
      join(dir, 'build', 'bin'),
      join(dir, 'build', 'bin', 'Release'),
      join(dir, 'build', 'Release'),
      join(dir, 'build', 'cuda', 'bin'),
      join(dir, 'build', 'vulkan', 'bin'),
      join(dir, 'build', 'cpu', 'bin'),
      join(dir, 'build', 'debug', 'bin')
    ].filter(Boolean)
    const buildDir = join(dir, 'build')
    for (const entry of await listDir(buildDir)) {
      if (entry.isDir) roots.push(join(buildDir, entry.name, 'bin'))
    }
    outer: for (const root of roots) {
      for (const name of YUE_BIN_NAMES) {
        const full = join(root, name)
        if (existsSync(full)) {
          binary = full
          break outer
        }
      }
    }
  }
  /**
   * CUDA 运行时：audio.cpp 的 exe 直接导入 cudart / cuBLAS / cuFFT，缺一个就起不来（0xC0000135）。
   * 1. 库里装齐了这几个的 cudart-*cu12* 目录（「下载引擎」装的 NVIDIA 官方运行库就是）；
   * 2. 装了的 CUDA Toolkit 12.x（版本高的优先）；
   * 3. 都没有：退到库里有 cudart 的那个（sd.cpp 的 cudart 包，缺 cuFFT —— 系统 PATH 里有 cuFFT 时也能跑）。
   */
  let runtimeDir = await findCudaRuntimeDir(libRoot, YUE_CUDA_RUNTIME)
  if (!runtimeDir) {
    runtimeDir = await findCudaToolkitBin(YUE_CUDA_RUNTIME)
    if (runtimeDir) mainLog('yue:resolve', 'debug', '库里没有装齐的 CUDA 运行库，用 CUDA Toolkit', { runtimeDir })
  }
  if (!runtimeDir) runtimeDir = await findCudaRuntimeDir(libRoot, ['cudart64_12.dll'])
  if (binary && !fields.binaryPath?.trim() && /^audio[.]?cpp/i.test(basename(dir))) {
    binary = yueRuntimeBinary(binary, runtimeDir)
  }
  // TTS / AI 音乐失败时先看这一行：引擎目录、可执行文件、CUDA 运行时 三者缺哪个
  mainLog('yue:resolve', binary ? 'info' : 'warn', 'audio.cpp 引擎解析结果', {
    dir: dir || '(未找到)',
    binary: binary || '(未找到)',
    runtimeDir: runtimeDir || '(未找到)',
    手填路径: fields.binaryPath?.trim() || '(未设置)',
    libRoot
  })
  if (binary && !runtimeDir) {
    mainCount('yue.resolve.noCudaRuntime')
    mainLog('yue:resolve', 'warn', '没有 CUDA 运行时（cudart/cublas/cufft），audio.cpp 起不来', {
      提示: '在「API 配置 → audio.cpp → 引擎配置 → 下载引擎」里装「CUDA 12 运行库」'
    })
  }
  return { dir, binary, runtimeDir, label: 'audio.cpp' }
}

export function buildYueEnv(engine: YueEngineInfo): NodeJS.ProcessEnv {
  const dirs = [engine.dir, engine.runtimeDir].filter((item): item is string => Boolean(item))
  const env: NodeJS.ProcessEnv = { ...process.env }
  if (!dirs.length) return env
  const current = env.PATH ?? env.Path ?? ''
  const merged = [...dirs, current].filter(Boolean).join(';')
  env.PATH = merged
  env.Path = merged
  return env
}

/**
 * audio.cpp 起不起得来。只看是不是一启动就因为缺 DLL 退出（0xC0000135 / 0xC0000139）——
 * 它是 CUDA 版，exe 直接导入 cudart / cuBLAS / cuFFT，没装 CUDA 运行库的电脑上任务一跑就失败，
 * 而失败信息只有一个退出码。--help 的退出码各版本不一样，不当回事。
 */
async function probeYueBinary(engine: YueEngineInfo): Promise<{ ok: boolean; missingDll: boolean; code: number | null }> {
  const result = await runLogged('yue:probe', engine.binary, ['--help'], {
    spawn: { cwd: dirname(engine.binary), env: buildYueEnv(engine) },
    timeoutMs: 15_000,
    slowMs: 6000,
    failOnNonZero: false,
    data: { runtimeDir: engine.runtimeDir }
  })
  const missingDll = result.code === 3221225781 || result.code === 3221225785
  return { ok: !result.spawnError && !missingDll, missingDll, code: result.code }
}

export async function testLocalProvider(
  id: LocalModelProviderId,
  fields: Record<string, string>
): Promise<ApiTestResult> {
  // 「测试」按钮是用户排查本地引擎的主入口，结论必须完整落盘（用户往往只截图弹窗）
  mainLog('local:test', 'info', '开始测试本地引擎', {
    provider: id,
    modelDir: fields.modelDir?.trim() || '(未设置)',
    engineDir: fields.engineDir?.trim() || '(未设置)',
    binaryPath: fields.binaryPath?.trim() || '(未设置)',
    backend: fields.backend || '(默认 cuda)'
  })
  const result = await mainSpan(
    `local:test:${id}`,
    () => testLocalProviderInner(id, fields),
    { slowMs: 20_000, data: { provider: id } }
  )
  mainLog('local:test', result.ok ? 'info' : 'warn', result.ok ? '测试通过' : '测试未通过', {
    provider: id,
    message: result.message
  })
  if (!result.ok) mainCount(`local.test.${id}.failed`)
  return result
}

/**
 * sherpa 实际用哪个推理后端。
 *
 * 「推理后端」选了 CUDA、但装的是 CPU 版（「下载引擎」装的官方预编译包就是）时按 CPU 跑 ——
 * 硬按 CUDA 跑只会在加载执行提供器时失败，报一句看不懂的 onnxruntime 错误。
 */
export function sherpaProvider(binary: string, backend: string | undefined): 'cuda' | 'cpu' {
  return (backend || 'cuda') === 'cuda' && looksLikeCudaBuild(binary, true) ? 'cuda' : 'cpu'
}

/** sherpa 的「测试连接」：CUDA 版要 N 卡；CPU 版（官方预编译包）任何电脑都能跑 */
async function testSherpa(fields: Record<string, string>): Promise<ApiTestResult> {
  const libRoot = resolveLibRoot()
  const sourceDir = fields.sourceDir || join(libRoot, 'sherpa-onnx-master')
  const binary = await findBinary(fields.binaryPath || '', sourceDir, SHERPA_BIN_NAMES)
  if (!binary) {
    return {
      ok: false,
      message: `没有找到 sherpa-onnx-offline.exe。在下面「下载引擎」里装官方 CPU 版；N 卡想用 GPU 的话，用 CUDA 版 ONNX Runtime 编译 ${sourceDir}`
    }
  }
  const installed = await scanSherpaModels(fields.modelDir || '')
  const extra = installed.length ? `，本机已有 ${installed.length} 个模型` : '，模型目录还是空的，请先下载官方模型'
  if (sherpaProvider(binary, fields.backend) === 'cuda') {
    const nvidia = await detectNvidia()
    if (!nvidia.ok) return { ok: false, message: `找到 CUDA 版 ${binary}，但没检测到 N 卡：把「推理后端」改成 CPU` }
    return { ok: true, message: `${nvidia.name} · CUDA · ${binary}${extra}` }
  }
  const threads = Math.max(1, Number(fields.numThreads) || 4)
  const note = (fields.backend || 'cuda') === 'cuda' ? '（这是 CPU 版，推理后端自动按 CPU 跑）' : ''
  return { ok: true, message: `CPU · ${threads} 线程${note} · ${binary}${extra}` }
}

async function testLocalProviderInner(
  id: LocalModelProviderId,
  fields: Record<string, string>
): Promise<ApiTestResult> {
  if (id === 'llama') return testLlama(fields)
  if (id === 'lipsync') {
    // 动态引入：lipSyncService 引了 faceMeshService / storage，放在顶上会和这里成环
    const { lipSyncStatus } = await import('./lipSyncService')
    const st = await lipSyncStatus()
    const parts = [
      st.musetalk.installed ? 'MuseTalk 模型已就绪' : `MuseTalk 模型还没下载（缺 ${st.musetalk.missing.length} 个文件）`,
      st.latentsync.ready ? 'LatentSync 外部备用可用' : `LatentSync：${st.latentsync.message}`,
      st.tbdub.ready ? 'TBDub 外部备用可用' : `TBDub：${st.tbdub.message}`
    ]
    return {
      ok: st.musetalk.installed || st.latentsync.ready || st.tbdub.ready,
      message: `${parts.join('；')}。内置引擎走 ONNX Runtime（DirectML），不依赖 Python`
    }
  }
  if (id === 'audiounderstand') {
    // 动态引入：audioUnderstand 引了 llamaServer / apiSettingsStore，放在顶上会和这里成环
    const { audioModelsStatus } = await import('./audioUnderstand')
    const st = await audioModelsStatus()
    const parts = [
      st.clap.installed ? 'CLAP 已就绪（音效搜索 / 归类）' : `CLAP 还没下载（缺 ${st.clap.missing.length} 个文件）`,
      st.caption.installed ? `描述模型已就绪${st.caption.message ? `（${st.caption.message}）` : ''}` : `描述模型还没下载（缺 ${st.caption.missing.length} 个文件）`
    ]
    return { ok: st.clap.installed || st.caption.installed, message: `${parts.join('；')}。CLAP 走 ONNX Runtime（CPU），不依赖 Python` }
  }
  if (id === 'matting') {
    const modelDir = fields.modelDir?.trim() || ''
    if (!modelDir) return { ok: false, message: '请先填写抠像模型目录' }
    const installed = await scanMattingModels(modelDir)
    const extra = installed.length
      ? `本机已有 ${installed.length} 个 ONNX`
      : '目录还是空的，请先下载 BiRefNet / IS-Net'
    return {
      ok: true,
      message: `AI 抠像配置就绪 · ${extra}。推理走 ONNX Runtime，不依赖 Python`
    }
  }
  if (id === 'sd') {
    const libRoot = resolveLibRoot()
    const engine = await resolveSdEngine(fields)
    if (!engine.binary) {
      return {
        ok: false,
        message: `没有找到 sd-cli.exe。在下面「下载引擎」里装 CUDA 12 版；或者把引擎包解压到 ${libRoot}\\sd-master-*-bin-win-cuda12-x64（或 vulkan）、手填引擎目录`
      }
    }
    if (!engine.accel) {
      return {
        ok: false,
        message: `找到 ${engine.binary}，但旁边没有 ${SD_ACCEL_DLL[engine.engine]}，像是 CPU 版，暂不接入`
      }
    }
    const probe = await probeSdBinary(engine)
    if (!probe.ok) {
      const detail = probe.output.replace(/\s+/g, ' ').trim().slice(0, 200)
      const hint =
        engine.engine === 'cuda12' && !engine.runtimeDir
          ? '。没有找到 CUDA 12 运行库：在下面「下载引擎」里装「CUDA 12 运行库」'
          : ''
      return {
        ok: false,
        message: `sd.cpp ${engine.label} 引擎无法启动${hint}${detail ? `：${detail}` : ''}`
      }
    }
    const runtimeNote =
      engine.engine === 'cuda12'
        ? engine.runtimeDir
          ? `，运行时 ${engine.runtimeDir} 已自动加入 PATH`
          : '，没找到 CUDA 12 运行库（缺 cudart64_12 / cublas64_12 时出不了图，可在下面「下载引擎」里装）'
        : ''
    const modelDir = fields.modelDir?.trim() || ''
    const installed = modelDir ? await scanSdModels(modelDir) : []
    const extra = installed.length
      ? `，本机已有 ${installed.length} 个模型`
      : modelDir
        ? '，模型目录还是空的，请先下载官方模型'
        : '，请先填写模型目录'
    return {
      ok: true,
      message: `sd.cpp ${engine.label} 引擎可用 · ${engine.binary}${runtimeNote}${extra}`
    }
  }
  if (id === 'yue') {
    const libRoot = resolveLibRoot()
    const engine = await resolveYueEngine(fields)
    if (!engine.binary) {
      return {
        ok: false,
        message: `没有找到 audiocpp_cli.exe。请构建 audio.cpp（dev 分支）并把产物放到 ${libRoot}\\audio.cpp-dev，或手填引擎目录`
      }
    }
    const probe = await probeYueBinary(engine)
    if (probe.missingDll) {
      return {
        ok: false,
        message:
          `找到 ${engine.binary}，但它起不来（缺 DLL，退出码 0x${((probe.code ?? 0) >>> 0).toString(16)}）：` +
          'audio.cpp 是 CUDA 版，要 N 卡和 CUDA 12 运行库（cudart / cuBLAS / cuFFT）。在下面「下载引擎」里装「CUDA 12 运行库」；没有 N 卡的话本地配音 / AI 音乐用不了，可以用云端'
      }
    }
    const modelDir = fields.modelDir?.trim() || ''
    const installed = modelDir ? await scanYueModels(modelDir) : []
    const extra = installed.length
      ? `，本机已有 ${installed.length} 个 YuE2 模型`
      : '，模型目录还是空的，请先下载 YuE2 模型'
    const runtimeNote = engine.runtimeDir
      ? `，运行时 ${engine.runtimeDir} 已自动加入 PATH`
      : '，没找到 CUDA 12 运行库（cudart / cuBLAS / cuFFT），可在下面「下载引擎」里装'
    return {
      ok: true,
      message: `YuE2（audio.cpp）配置就绪 · ${engine.binary}${runtimeNote}${extra}。权重为 CC-BY-NC，仅限非商用`
    }
  }
  if (id === 'sherpa') return testSherpa(fields)
  const nvidia = await detectNvidia()
  if (!nvidia.ok) {
    return { ok: false, message: '未检测到 NVIDIA GPU。本地模型目前只接入 GPU 版，CPU 版暂不接入' }
  }
  if ((fields.backend || 'cuda') !== 'cuda') {
    return { ok: false, message: '当前只开放 CUDA 后端' }
  }

  const libRoot = resolveLibRoot()
  const sourceDir =
    fields.sourceDir ||
    join(libRoot, id === 'whisper' ? 'whisper.cpp-master' : 'sherpa-onnx-master')
  const names = id === 'whisper' ? WHISPER_BIN_NAMES : SHERPA_BIN_NAMES
  const binary = await findBinary(fields.binaryPath || '', sourceDir, names)
  if (!binary) {
    return {
      ok: false,
      message:
        id === 'whisper'
          ? `已检测到 ${nvidia.name}，但没有 GPU 版 whisper-cli。请用 GGML_CUDA=ON 编译 ${sourceDir}`
          : `已检测到 ${nvidia.name}，但没有 GPU 版 sherpa-onnx-offline。请用 CUDA 版 ONNX Runtime 编译 ${sourceDir}`
    }
  }
  if (!looksLikeCudaBuild(binary)) {
    return {
      ok: false,
      message: `找到 ${binary}，但旁边没有 CUDA / cuBLAS / onnxruntime_providers_cuda，像是 CPU 版，暂不接入`
    }
  }
  const modelDir = fields.modelDir || ''
  const installed =
    id === 'whisper' ? await scanWhisperModels(modelDir) : await scanSherpaModels(modelDir)
  const extra = installed.length ? `，本机已有 ${installed.length} 个模型` : '，模型目录还是空的，请先下载官方模型'
  return {
    ok: true,
    message: `${nvidia.name} · CUDA · ${binary}${extra}`
  }
}

/**
 * 「模型目录有问题」这类告警的去重集合，键是 `provider|dir`。
 *
 * 为什么必须去重：listLocalModels 会被**每次**打开设置面板、每个 provider 各调一遍，
 * 一个会话里轻松攒出上百条一模一样的 warn。实测一次会话里同一条刷了 171 遍，
 * 把真正的异常（换 FFmpeg 后 nvenc 的真实报错）整个淹掉了，
 * 直接导致排查时误判成「转写引擎坏了」。
 *
 * 状态是进程内的：重启后会再报一次，这是想要的 —— 用户改完配置重启，
 * 该看到的还得看到。
 */
const modelDirWarned = new Set<string>()

export async function listLocalModels(
  id: LocalModelProviderId,
  fields: Record<string, string>
): Promise<ApiModelListResult> {
  const modelDir = fields.modelDir || ''
  const warnKey = `${id}|${modelDir}`
  if (!modelDirWarned.has(warnKey)) {
    if (!modelDir) {
      modelDirWarned.add(warnKey)
      mainLog('local:models', 'warn', '模型目录未配置，只能返回官方目录', { provider: id })
    } else if (!existsSync(modelDir)) {
      modelDirWarned.add(warnKey)
      // 目录填了但不存在（盘符变了/被删）是「模型突然全没了」的常见原因
      mainCount('local.models.dirMissing')
      mainLog('local:models', 'warn', '配置的模型目录不存在，该引擎只能列官方目录', {
        provider: id,
        modelDir,
        影响:
          id === 'sherpa'
            ? 'sherpa 已接入转写（字幕面板可选），但模型目录不在就只能列官方目录、无法真正转写'
            : '这个引擎的本机模型会列不出来',
        怎么消除: '在「API 配置」里把该引擎的模型目录改成真实存在的路径，或清空它'
      })
    }
  }
  const live = await mainSpan(
    `local:scan:${id}`,
    async () =>
      id === 'whisper'
        ? scanWhisperModels(modelDir)
        : id === 'sherpa'
          ? scanSherpaModels(modelDir)
          : id === 'sd'
            ? scanSdModels(modelDir)
            : id === 'yue'
              ? scanYueModels(modelDir)
              : id === 'llama'
                ? llamaModelsInfo(fields)
                : id === 'lipsync' || id === 'audiounderstand'
                  ? Promise.resolve([])
                  : scanMattingModels(modelDir),
    { slowMs: 3000, data: { provider: id, modelDir } }
  )
  const models = mergeLiveAndCatalog(live, FALLBACK_MODELS[id as ApiProviderId])
  const extra = models.length - live.length
  mainLog('local:models', 'info', '本地模型扫描完成', {
    provider: id,
    modelDir: modelDir || '(未设置)',
    本机已装: live.length,
    官方目录补齐: extra,
    合计: models.length,
    // 列出实际扫到的 id，用户报「明明放了模型却选不到」时直接对照
    已装模型: live.slice(0, 20).map((item) => item.id)
  })
  return {
    ok: true,
    message:
      live.length > 0
        ? `本机扫到 ${live.length} 个已下载模型，并补齐官方 GPU 目录 ${extra} 个，共 ${models.length} 个`
        : `模型目录为空，已载入官方 GPU 目录 ${models.length} 个。点模型旁的「下载」从官网拉取`,
    source: live.length > 0 ? 'live' : 'catalog',
    fetchedAt: new Date().toISOString(),
    models
  }
}

registerDiagnosticsSection('本地引擎 / 库目录', () => {
  const lines: string[] = []
  lines.push(`库根目录 ${libRootCache || '（还没解析）'}`)
  lines.push('解析顺序 KB_OPEN_LIB_ROOT → 安装版常驻库，或开发版从 appPath / cwd 向上查找')
  if (libRootIsUserLib) lines.push('当前用的是安装版常驻库（安装包自带的引擎每次启动铺进去）')
  lines.push(`KB_OPEN_LIB_ROOT=${process.env.KB_OPEN_LIB_ROOT ?? '(未设置)'}`)
  lines.push(`打包态=${app.isPackaged}  appPath=${app.getAppPath()}  cwd=${process.cwd()}`)
  if (libRootTrace.length) {
    lines.push('解析过程：')
    for (const item of libRootTrace) lines.push(`  ${item}`)
  }
  // 直接列出库里有哪些引擎目录：比让用户自己去翻文件夹快得多
  if (libRootCache && existsSync(libRootCache)) {
    try {
      const names = readdirSync(libRootCache)
      const engines = names.filter((name) =>
        /whisper|sherpa|^sd-|cudart|audio\.?cpp|yue|matting|ffmpeg/i.test(name)
      )
      lines.push(`库内引擎目录（${engines.length}/${names.length}）：`)
      for (const name of engines.slice(0, 30)) lines.push(`  ${name}`)
    } catch (error) {
      lines.push(`库目录不可读：${error instanceof Error ? error.message : String(error)}`)
    }
  }
  return lines.join('\n')
})
