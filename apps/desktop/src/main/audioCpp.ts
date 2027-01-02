import { QWEN_CUSTOM, RYAN_SEED } from '../shared/qwenCustomVoice'
import { ryanOptions } from './ryanNarration'
import { voicesResourceDir } from './builtinVoices'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { unlink } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import { runFfmpeg } from './ffmpeg'
import type { AudioCppRequest, AudioCppResult, AudioCppTask, AudioCppWord } from '../shared/audioCpp'
import { loadApiSettings } from './apiSettingsStore'
import {
  asciiMirrorDir,
  customVoiceDir,
  asciiMirrorFile,
  asciiSafeOutDir,
  buildYueEnv,
  resolveYueEngine
} from './localRuntime'
import { mainCount, mainError, mainLog, mainSpan } from './fileLog'
import { audioGenDir } from './paths'
import { runLogged, type RunLoggedResult } from './runLog'
import { explainNativeFailure, failureText } from './nativeFailure'

import { withModel } from './modelResources'

let queueDepth = 0

export async function audioCppRunQueued(request: AudioCppRequest): Promise<AudioCppResult> {
  queueDepth++
  try {
    return await withModel(request.task === 'tts' ? 'speech' : 'audio', {
      model: request.modelId, detail: request.modelId || request.task
    }, () => audioCppRun(request))
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) }
  } finally {
    queueDepth--
  }
}

export async function runInAudioQueue<T>(label: string, fn: () => Promise<T>): Promise<T> {
  queueDepth++
  try {
    return await withModel('caption', { detail: label }, fn)
  } finally {
    queueDepth--
  }
}

export function audioQueueDepth(): number {
  return queueDepth
}

/**
 * YuE2 的显存预留收紧版。
 *
 * 引擎自带的默认值（model_weight_context 6144 + ar_prefill 4096 + nar 6144 +
 * ar_decode 1536 + vae_weight 1536 + vae_graph 1536 = 20992 MiB 的上限）
 * 是按大显存卡定的。12 GB 卡单独跑能过，但这是个**剪辑软件** ——
 * Chromium、视频预览、画布出图都在占同一块显存，于是引擎在某个
 * 几百 MiB 的小分配上就 cudaMalloc failed，用户看到的是一大段英文报错。
 *
 * 这套值实测过：同样 750 token / 32 步，输出时长完全一致（29998.7ms），
 * 耗时 8177ms vs 默认的 8154ms —— 慢 0.3%，但预留少了 11 GB。
 * 调用方可以用 sessionOptions 覆盖（大显存卡想调回去就调）。
 */
const YUE_LEAN_ARENAS: Record<string, string> = {
  'yue2.model_weight_context_mb': '3584',
  'yue2.vae_weight_context_mb': '768',
  'yue2.ar_prefill_graph_arena_mb': '1536',
  'yue2.ar_decode_graph_arena_mb': '768',
  'yue2.nar_graph_arena_mb': '2048',
  'yue2.vae_graph_arena_mb': '1024'
}

/*
 * 关于「内存不够」崩溃（GGML_ASSERT(ctx->mem_buffer != NULL) / bad allocation，退出码 0xC0000409）：
 * audio.cpp 的每个模型都给 ggml 上下文预留 0.25–4 GB（一个进程合计 7–40 GB），Windows 上 malloc 这一大块
 * 会立刻记进提交内存，哪怕只用到几 MB 的张量头；软件、浏览器开着时就拿不到内存。
 * 这个在引擎里统一修了（库\audio.cpp-dev 的 external/ggml/src/ggml.c：大于 16 MB 的上下文只保留地址、用到多少提交多少），
 * 所有家族一起生效，不用在这里逐个家族调 session-option。引擎侧的开关：环境变量 GGML_KB_LAZY_MIN_MB（0 = 关）。
 */

/**
 * 从引擎输出里认出「显存不够」并给一句能照着做的建议。
 *
 * 不做这一步的话，界面上就是 400 个字符的引擎英文日志尾部，
 * 里面混着设备名、CUDA graph 提示和真正的原因，没人读得出该干什么。
 */
function audioCppFailureHint(tail: string): string {
  if (/max_source_positions/i.test(tail)) {
    // 这条要排在显存之前：它的报错里也会带 CUDA 设备信息，容易被误判成显存不足
    return '音频超过了编码器能吃下的长度（约 13 token/秒，上限 1500）。需要切成更短的窗口再对齐。'
  }
  // 内存（不是显存）不够：ggml_init 拿不到内存块 / C++ 分配失败。要排在显存之前（尾部也带 CUDA 设备信息）
  if (/mem_buffer != NULL|bad allocation|bad_alloc|failed to commit context memory/i.test(tail)) {
    return '电脑内存（含虚拟内存）不够了。关掉一些占内存的程序再试；经常这样的话把 Windows 虚拟内存（页面文件）调大到 32 GB 以上。'
  }
  if (/out of memory|cudamalloc failed|failed to allocate/i.test(tail)) {
    return '显存不足。先关掉节目预览（或先别同时出图），再试；还不行就换 q4_0 量化、把时长调短、或把细化步数调小。'
  }
  if (/requires non-empty style/i.test(tail)) {
    return '这个模型必须填「乐器 / 风格」。'
  }
  if (/model path does not exist/i.test(tail)) {
    return '引擎读不到模型文件。多半是路径里有中文没镜像成功，检查磁盘剩余空间。'
  }
  if (/no cuda devices|cuda driver|cuda error/i.test(tail)) {
    return 'CUDA 不可用。检查显卡驱动，或在「API 配置 → audio.cpp」把后端改成 cpu。'
  }
  return ''
}

/**
 * 把引擎输出尾部和建议拼成一条给用户看的失败信息。
 *
 * 认不出原因时只取 `audiocpp_cli failed:` 后面那一句：前面是几百字的 TRACE 和设备信息，
 * 原样塞给用户 / 模型只会让人看不懂（日志里 separate_vocals 的报错就是这样）。
 */
function audioCppFailMessage(
  prefix: string,
  tail: string,
  result?: Pick<RunLoggedResult, 'code' | 'signal' | 'stdout' | 'stderr' | 'timedOut' | 'spawnError'>,
  backend?: string
): string {
  const hint = audioCppFailureHint(tail)
  if (hint) return `${prefix}：${hint}`
  /**
   * 认不出的失败走通用解释（退出码 + 具体报错短语，见 nativeFailure.ts），
   * 以前这里是 400 个字符的引擎日志尾部，换台电脑崩了用户只能截图问人。
   */
  if (result) {
    const text = failureText(
      explainNativeFailure(result, {
        engineName: 'AI 音频引擎（audio.cpp）',
        accel: /cuda/i.test(backend || '') ? 'cuda' : /vulkan/i.test(backend || '') ? 'vulkan' : backend ? 'cpu' : 'cuda',
        settingsPath: 'API 配置 → 本地配音 / 音乐（audio.cpp）',
        smallerTry: '把时长调短一些',
        timeoutMinutes: 30
      })
    )
    return `${prefix}：${text.message}｜${text.hint}`
  }
  const reason = /audiocpp_cli failed:\s*(.+)$/i.exec(tail)?.[1]?.trim()
  if (reason) return `${prefix}：${reason.slice(0, 300)}`
  return `${prefix}（没有产出结果）`
}

/** 引擎能直接读的输入格式 */
const WAV_EXT = new Set(['.wav'])

/**
 * 输入不是 WAV 就转一份 PCM WAV（保留原采样率和声道），放在英文路径的产物目录里。
 * 返回 temp=true 表示是临时文件，调用方跑完要删。
 */
async function wavInputFor(
  source: string,
  outDir: string,
  stamp: number,
  /**
   * 引擎对输入格式有硬要求时传：连 WAV 也重采样。
   * 人声分离（htdemucs）只收 44.1kHz（`HTDemucs prepare() sample rate mismatch: expected 44100, got 48000`），
   * 而视频里的音轨、录音基本都是 48kHz —— 不转的话分离一律失败。
   */
  format?: { sampleRate: number; channels: number }
): Promise<{ path: string; temp: boolean } | { error: string }> {
  if (!format && WAV_EXT.has(extname(source).toLowerCase())) return { path: source, temp: false }
  // 单独一个子目录：产物目录是曲库读的地方，临时输入别混进去
  const tempDir = join(outDir, '_input')
  mkdirSync(tempDir, { recursive: true })
  const target = join(tempDir, `input-${stamp}.wav`)
  try {
    const resample = format ? ['-ar', String(format.sampleRate), '-ac', String(format.channels)] : []
    await runFfmpeg(['-y', '-v', 'error', '-i', source, '-vn', '-map', '0:a:0', ...resample, '-c:a', 'pcm_s16le', target], undefined, {
      tag: 'audioCpp.toWav',
      source: basename(source)
    })
  } catch (error) {
    mainError('audioCpp', '输入转 WAV 失败', error, { source })
    return { error: `读不出「${basename(source)}」的音轨（转 WAV 失败）：这个文件可能没有声音，或者编码损坏` }
  }
  if (!existsSync(target)) return { error: `读不出「${basename(source)}」的音轨：这个文件可能没有声音` }
  mainLog('audioCpp', 'info', '输入不是 WAV，已转成临时 WAV', { source: basename(source), target })
  return { path: target, temp: true }
}

/**
 * 解析 `--words-out` 的 JSON。
 *
 * 格式在 audio.cpp 的 app/workflow/file_sink.cpp 里是写死的：
 * `[{"start_sample":N,"end_sample":N,"word":"…","confidence":F}]`
 * 这里仍然做宽松解析（也接受 `{"words":[…]}` 包一层、以及 text/start/end 这类别名），
 * 因为一旦上游换了字段名，静默返回空列表会表现成「对齐没生效」，很难查。
 */
function parseWordsJson(path: string): AudioCppWord[] {
  let raw = ''
  try {
    raw = readFileSync(path, 'utf8')
  } catch (error) {
    mainError('audioCpp', '读不到 words JSON', error, { path })
    return []
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (error) {
    mainError('audioCpp', 'words JSON 解析失败', error, { path, 开头: raw.slice(0, 200) })
    return []
  }
  const list = Array.isArray(parsed)
    ? parsed
    : Array.isArray((parsed as { words?: unknown }).words)
      ? ((parsed as { words: unknown[] }).words)
      : []
  if (!list.length) {
    mainLog('audioCpp', 'warn', 'words JSON 里没有词条', { path, 顶层类型: typeof parsed })
    return []
  }
  const out: AudioCppWord[] = []
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const row = item as Record<string, unknown>
    const word = String(row.word ?? row.text ?? '')
    const start = Number(row.start_sample ?? row.startSample ?? row.start ?? 0)
    const end = Number(row.end_sample ?? row.endSample ?? row.end ?? 0)
    if (!word || !Number.isFinite(start) || !Number.isFinite(end)) continue
    out.push({
      word,
      startSample: start,
      endSample: end,
      confidence: Number(row.confidence ?? 0) || 0
    })
  }
  if (out.length !== list.length) {
    mainLog('audioCpp', 'warn', '部分词条字段不认识，已跳过', {
      条目: list.length,
      解析成功: out.length,
      首条: JSON.stringify(list[0]).slice(0, 200)
    })
  }
  return out
}

/** 模型 id → audio.cpp family 名 */
const FAMILY_MAP: Array<[RegExp, string]> = [
  [/^yue2/, 'yue2'],
  [/^vibevoice-asr-streaming/, 'vibevoice_asr_streaming'],
  [/^vibevoice/, 'vibevoice'],
  // 对齐器要排在 qwen3-asr 前面之外的位置都行（前缀不重叠），但放一起便于对照
  [/^qwen3-forced-aligner/, 'qwen3_forced_aligner'],
  [/^qwen3-asr/, 'qwen3_asr'],
  [/^parakeet/, 'parakeet_tdt'],
  [/^nemotron-asr/, 'nemotron_asr'],
  [/^kokoro/, 'kokoro_tts'],
  [/^qwen3-tts/, 'qwen3_tts'],
  // 比 chatterbox / moss-tts / voxcpm 更具体的要放前面
  [/^chatterbox-turbo/, 'chatterbox_turbo'],
  [/^chatterbox/, 'chatterbox'],
  [/^omnivoice/, 'omnivoice'],
  [/^moss-tts-nano/, 'moss_tts_nano'],
  [/^moss-tts-local/, 'moss_tts_local'],
  [/^moss-tts/, 'moss_tts'],
  [/^moss-voicegen/, 'moss_voicegen'],
  [/^voxcpm2/, 'voxcpm2'],
  [/^voxcpm1/, 'voxcpm1'],
  // 其它已支持的 TTS 家族（model_specs 里都有）
  [/^cosyvoice/, 'cosyvoice3'],
  [/^glm-tts/, 'glm_tts'],
  [/^fish-audio/, 'fish_audio'],
  [/^outetts/, 'outetts'],
  [/^magpie-tts/, 'magpie_tts'],
  [/^dots-tts/, 'dots_tts'],
  [/^soprano/, 'soprano_tts'],
  [/^confucius4-tts/, 'confucius4_tts'],
  [/^fireredtts3/, 'fireredtts3'],
  [/^breeze-tts/, 'breeze_tts'],
  [/^neutts/, 'neutts'],
  [/^pocket-tts/, 'pocket_tts'],
  [/^irodori-tts/, 'irodori_tts'],
  [/^sanotts/, 'sanotts'],
  [/^echo-tts/, 'echo_tts'],
  [/^audio8-tts/, 'audio8_tts'],
  [/^sopro-/, 'sopro_tts'],
  [/^miotts/, 'miotts'],
  [/^index-tts/, 'index_tts2'],
  [/^supertonic/, 'supertonic'],
  [/^higgs-audio-v3-tts/, 'higgs_audio_tts'],
  [/^higgs-audio-v3-stt/, 'higgs_audio_stt'],
  [/^ace-step/, 'ace_step'],
  [/^heartmula/, 'heartmula'],
  [/^stable-audio/, 'stable_audio'],
  [/^controlfoley/, 'controlfoley'],
  [/^midashenglm/, 'midashenglm_gen'],
  [/^audiosr/, 'audiosr'],
  [/^htdemucs/, 'htdemucs'],
  [/^bs-roformer/, 'bs_roformer'],
  [/^mel-band-roformer/, 'mel_band_roformer'],
  [/^seed-vc/, 'seed_vc'],
  [/^rvc/, 'rvc'],
  [/^vevo2/, 'vevo2'],
  [/^minimax-h3/, 'minimax_h3'],
  [/^minimax-music/, 'minimax_music3']
]

export function audioCppFamilyOf(id: string): string {
  const lower = id.toLowerCase()
  for (const [pattern, family] of FAMILY_MAP) if (pattern.test(lower)) return family
  return lower.replace(/[^a-z0-9]+/g, '_')
}

function clampInt(value: number | undefined, min: number, max: number, fallback: number): number {
  const n = Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, Math.round(n)))
}

function listFiles(dir: string): string[] {
  try {
    return readdirSync(dir)
  } catch (error) {
    // 目录读不了会让「找模型 / 找产出」全部落空，表现成「模型不存在」
    mainLog('audioCpp', 'debug', '目录读取失败', {
      dir,
      detail: error instanceof Error ? error.message : String(error)
    })
    return []
  }
}

function findFile(dir: string, pattern: RegExp): string {
  const hit = listFiles(dir).find((name) => pattern.test(name))
  return hit ? join(dir, hit) : ''
}

/** Yue2：把 components/ 里的 VAE 与 sidecars 补齐到 audio.cpp 期望的布局 */
function ensureYueLayout(modelDir: string): void {
  const components = join(modelDir, 'components')
  if (!findFile(modelDir, /^yue2-vae-.*\.gguf$/i)) {
    const compVae = findFile(components, /^yue2-vae-.*\.gguf$/i)
    if (compVae) {
      try {
        copyFileSync(compVae, join(modelDir, basename(compVae)))
        mainLog('audioCpp', 'info', '已把 VAE 从 components 补齐到模型目录', { vae: basename(compVae) })
      } catch (error) {
        // 补不齐 VAE → 引擎会报「缺少 VAE」，但原来这里完全静默
        mainError('audioCpp', 'VAE 补齐失败，YuE2 生成会缺 VAE', error, { source: compVae, modelDir })
      }
    } else {
      mainLog('audioCpp', 'warn', '模型目录和 components 里都没有 yue2-vae-*.gguf', { modelDir })
      mainCount('audioCpp.yue.vaeMissing')
    }
  }
  const names = ['yue2-model-config.json', 'yue2-generation-config.json', 'yue2-vae-config.json', 'yue2-qwen.tiktoken']
  if (!names.some((name) => existsSync(join(modelDir, 'sidecars', name)))) {
    const sidecarDir = join(modelDir, 'sidecars')
    let copied = 0
    const missing: string[] = []
    for (const name of names) {
      const source = join(components, name)
      if (!existsSync(source)) {
        missing.push(name)
        continue
      }
      try {
        mkdirSync(sidecarDir, { recursive: true })
        copyFileSync(source, join(sidecarDir, name))
        copied += 1
      } catch (error) {
        mainError('audioCpp', 'sidecar 补齐失败', error, { file: name, sidecarDir })
      }
    }
    mainLog('audioCpp', missing.length ? 'warn' : 'info', 'sidecars 补齐结果', {
      已复制: copied,
      缺失: missing,
      提示: missing.length ? 'components 目录里没有这些配置文件，生成可能失败' : undefined
    })
  }
}

function resolveModelPath(modelDir: string, modelId: string): string {
  const id = modelId.replace(/\.gguf$/i, '')
  const exact = join(modelDir, `${id}.gguf`)
  if (existsSync(exact)) return exact
  const guess = findFile(modelDir, new RegExp(`^${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}.*\\.gguf$`, 'i'))
  if (guess) {
    // 前缀匹配到的不是精确同名文件，用户选的和实际跑的可能不是一个
    mainLog('audioCpp', 'info', '模型按前缀匹配命中（不是精确同名）', {
      请求: modelId,
      实际: basename(guess)
    })
  } else {
    mainLog('audioCpp', 'warn', '模型目录里找不到该模型', {
      modelId,
      modelDir,
      目录内gguf: listFiles(modelDir).filter((name) => /\.gguf$/i.test(name)).slice(0, 20)
    })
  }
  return guess
}

async function audioCppRun(request: AudioCppRequest): Promise<AudioCppResult> {
  const startedAt = Date.now()
  // 请求全貌先落一条：任务类型、模型、文本长度。之后所有失败都要回来对这一行。
  mainLog('audioCpp', 'info', '收到 audio.cpp 任务', {
    task: request.task,
    modelId: request.modelId,
    family: request.family,
    文本长度: request.text?.length ?? 0,
    音频: request.audioPath,
    voiceId: request.voiceId,
    speaker: request.speaker,
    seed: request.seed,
    steps: request.steps
  })
  const settings = await loadApiSettings()
  const fields = settings.providers.yue?.fields ?? {}
  const engine = await resolveYueEngine(fields)
  if (!engine.binary) {
    mainCount('audioCpp.noBinary')
    mainLog('audioCpp', 'warn', '没有找到 audiocpp_cli.exe，任务无法执行', { engineDir: engine.dir })
    return {
      ok: false,
      message: `没有找到 audiocpp_cli.exe。已在「${engine.dir || '库\\audio.cpp-dev'}」及其 build / build-cuda / build\\cuda\\bin 等子目录里找过 —— 如果你已经编译好了，直接在「API 配置 → audio.cpp」里把「可执行文件」填成绝对路径。`
    }
  }
  // audio.cpp resolves the model with weakly_canonical before GGUF opens it.
  // A Latin-only directory junction can still point at a non-ASCII location.
  let modelDir = fields.modelDir?.trim() || ''
  if (modelDir && process.platform === 'win32') {
    try { modelDir = realpathSync.native(modelDir) } catch { /* diagnosed below */ }
  }
  if (!modelDir || !existsSync(modelDir)) {
    mainCount('audioCpp.noModelDir')
    mainLog('audioCpp', 'warn', '模型目录未设置或不存在', {
      modelDir: modelDir || '(未设置)',
      存在: modelDir ? existsSync(modelDir) : false
    })
    /**
     * 「目录没填」和「目录填了但不存在」是两回事，报同一句话会让用户去改一个本来就对的设置。
     * 后者最常见的原因是模型压根没下载 —— 目录是默认值，但里面什么都没有、连目录本身都没建。
     */
    return {
      ok: false,
      message: modelDir
        ? `模型目录不存在：${modelDir}。多半是模型还没下载 —— 去「API 配置 → audio.cpp」里下一个音乐/语音模型，或把目录改到已有模型的位置。`
        : '请在「API配置 → audio.cpp」里设置模型目录（并下载至少一个模型）'
    }
  }
  /**
   * 兜底模型要**按任务分**。
   *
   * 原来这一行是 `request.modelId || fields.defaultMusicModel || 'yue2-3b-q4_0'` ——
   * 不管什么任务都拿**音乐**的默认值兜底。后果在日志里看得很清楚：
   * 一次不带 model 的配音请求被派成了 `--task tts --family yue2 --model yue2-3b-q4_0.gguf`，
   * 也就是拿音乐模型去跑 TTS。family 都对不上，不可能成。
   *
   * 现在每个任务读自己那个默认字段，读不到就留空 —— 留空比乱猜好：
   * 下面 `resolveModelPath` 会报「模型目录里没有找到」，而调用方（渲染进程的
   * 能力解析）本来就应该先把模型定下来再进来，真走到兜底说明上游漏了。
   */
  const taskDefaultKey: Partial<Record<AudioCppTask, string>> = {
    gen: 'defaultMusicModel',
    tts: 'defaultTtsModel',
    sep: 'defaultSepModel',
    align: 'defaultAlignModel',
    asr: 'defaultAsrModel',
    // 变声 / 语音转语音走的也是 TTS 那套音色模型
    vc: 'defaultTtsModel',
    s2s: 'defaultTtsModel'
  }
  const keyForTask = taskDefaultKey[request.task]
  const fallbackModel = (keyForTask ? fields[keyForTask] : '')?.trim() || ''
  const modelId = request.modelId?.trim() || fallbackModel
  if (!modelId) {
    mainCount('audioCpp.noModelId')
    mainLog('audioCpp', 'warn', '没有指定模型，也没有该任务的默认模型', {
      task: request.task,
      读的字段: keyForTask ?? '(这个任务没有默认模型字段)',
      提示: '调用方应当先解析好模型再进来（渲染进程走 shared/capabilities 的 resolveCapability）'
    })
    return {
      ok: false,
      message: `没有指定「${request.task}」要用哪个模型，audio.cpp 也没有配这项任务的默认模型。去「API 配置 → audio.cpp」下一个对应模型，或在「设置 → 模型与工具」里指定。`
    }
  }
  const family = request.family?.trim() || audioCppFamilyOf(modelId)
  if (!request.family?.trim()) {
    // family 推断错会导致引擎报「不支持的家族」，把推断结果记下来便于核对
    mainLog('audioCpp', 'debug', 'family 由模型 id 推断得出', { modelId, family })
  }
  const custom = modelId === QWEN_CUSTOM
  const rawModelPath = custom ? customVoiceDir(modelDir) : resolveModelPath(modelDir, modelId)
  if (!rawModelPath) {
    mainCount('audioCpp.modelNotFound')
    return { ok: false, message: `模型目录里没有找到「${modelId}」，请先在 API 配置里下载` }
  }
  // 补齐布局要在**镜像之前**做，否则补出来的 VAE / sidecars 落在原目录，镜像里没有
  if (family === 'yue2') ensureYueLayout(modelDir)

  /**
   * 模型路径必须是纯英文的。
   *
   * audiocpp_cli 读文件走的是窄字符 API，拿到 `含中文的模型路径`
   * 会直接报 `model path does not exist` —— 文件明明在，就是读不到。
   * sd-cli / whisper-cli 是同一个毛病，所以 sdGenerate 早就在用这套镜像（硬链接，同盘秒完成）。
   *
   * YuE2 除了主模型还会读模型目录旁边的 `sidecars/` 和 VAE，所以整个目录一起镜像，
   * 只镜像单个 gguf 的话换来的是「缺少 sidecars」这种更难查的错。
   */
  const runModelDir = family === 'yue2' ? asciiMirrorDir(modelDir, ['sidecars']) : modelDir
  const modelPath = custom
    ? asciiMirrorDir(rawModelPath, ['speech_tokenizer'])
    : runModelDir === modelDir ? asciiMirrorFile(rawModelPath) : join(runModelDir, basename(rawModelPath))
  if (!existsSync(modelPath)) {
    mainCount('audioCpp.modelMirrorMissing')
    mainError('audioCpp', '模型镜像后找不到文件，无法继续', undefined, {
      原路径: rawModelPath,
      镜像路径: modelPath,
      镜像目录: runModelDir
    })
    return {
      ok: false,
      message: `模型镜像到纯英文目录后找不到文件（${modelPath}）。引擎读不了中文路径，请检查磁盘空间或把模型目录改到纯英文路径。`
    }
  }

  const backend = fields.backend?.trim() || 'cuda'
  const threads = String(clampInt(Number(fields.threads), 1, 64, 8))
  /**
   * 产物目录也不能带中文 —— 引擎写不出来时只会静默失败，上层只能报「没有产出」。
   *
   * 放 userData 而不是 temp：音乐面板现在维护一份跨重启的曲库（歌词、封面、
   * 播放列表都记着这个路径），而 Windows 的磁盘清理会把 %TEMP% 整个端掉，
   * 用户会看到一整列歌全变死链却不知道为什么。
   */
  const outDir = asciiSafeOutDir(audioGenDir(), 'kb-audio')
  const stamp = Date.now()
  const args = [
    '--task',
    request.task,
    '--family',
    family,
    '--model',
    modelPath,
    '--backend',
    backend,
    '--threads',
    threads,
    '--log'
  ]

  let outFile = ''
  let textOut = ''
  let sepDir = ''
  let wordsOut = ''
  /** 非 WAV 输入转出来的临时 WAV（跑完删） */
  let tempInput = ''
  /** yue2 专属的 session-option，最后和 request.sessionOptions 合并后统一发出 */
  const yueSession: Record<string, string> = {}
  /**
   * 权重文件名要**对所有 yue2 任务**下发，不能只在 `gen` 下发。
   *
   * 引擎不是照 `--model` 去读权重的：它用 `--model` 定位「模型所在目录」，
   * 然后按自己发现到的那份 family config 里的 basename 解析
   * （日志里那句 `runtime.model.discovered_config_count 4` 就是这个发现过程）。
   * 而 yue2 那份 config 的默认 `yue2.model_gguf` 指向 `yue2-3b-q8_0.gguf`。
   *
   * 所以改造前一次 tts 任务会这样失败：命令行上 `--model …\yue2-3b-q4_0.gguf`，
   * 引擎却报 `yue2.model_gguf file does not exist: …\yue2-3b-q8_0.gguf` ——
   * 文件名来自引擎 config，不是来自我们。唯一能覆盖它的手段就是这个 session-option，
   * 而它原来被关在 `if (request.task === 'gen')` 里面。
   *
   * 提到分支之前做，这样 gen / tts / vc / s2s 都能覆盖到。
   */
  if (family === 'yue2') {
    // 在**镜像目录**里找 VAE：引擎是按 --model 所在目录去解析这两个 basename 的，
    // 在原目录里找到、镜像里却没有，引擎照样报缺 VAE
    const vae = findFile(runModelDir, /^yue2-vae-.*\.gguf$/i)
    yueSession['yue2.model_gguf'] = basename(modelPath)
    if (vae) {
      yueSession['yue2.vae_gguf'] = basename(vae)
    } else {
      mainCount('audioCpp.yue.vaeNotFound')
      mainError('audioCpp', 'YuE2 缺少 VAE，生成大概率失败', undefined, {
        查找目录: runModelDir,
        目录内gguf: listFiles(runModelDir).filter((name) => /\.gguf$/i.test(name)).slice(0, 20)
      })
    }
    Object.assign(yueSession, YUE_LEAN_ARENAS)
  }
  if (request.task === 'gen') {
    const text = (request.text ?? '').trim()
    if (!text) return { ok: false, message: '提示词 / 歌词为空' }
    const style = (request.style ?? '').trim()
    /**
     * YuE2 把 style 当**必填**：留空时引擎直接退出并只说一句
     * `Yue2 requires non-empty style`，用户看到的是「生成失败」加一句英文，
     * 完全不知道要去填哪个框。在这里就拦住，并说清楚填什么。
     */
    if (family === 'yue2' && !style) {
      mainCount('audioCpp.yue.emptyStyle')
      mainLog('audioCpp', 'warn', 'YuE2 的风格为空，拒绝提交给引擎')
      return {
        ok: false,
        message: 'YuE2 必须填「乐器 / 风格」，例如：English, indie pop, acoustic guitar, warm vocal'
      }
    }
    outFile = join(outDir, `${family}-${stamp}.wav`)
    /**
     * 「歌词 → 歌」的另外两家和 YuE2 的参数不一样（docs/music_generation.md）：
     * - heartmula：--text 是一句曲风描述、--lyrics 是歌词、tags=逗号分隔的标签（必填）、duration_sec 是最长秒数；
     * - ace_step：--text 是曲风提示、--lyrics 歌词、--duration-seconds 时长。
     * 调用方（yue:generate）沿用 YuE 的约定：text = 歌词、style = 风格，这里换过来。
     * YuE 专属的 request-option（semantic_* / cfg_scale）发给它们会被引擎拒，统一在下面过滤掉。
     */
    if (family === 'heartmula' || family === 'ace_step') {
      const lyrics = (request.lyrics ?? text).trim()
      const prompt = style || 'pop song with clear vocal'
      args.push('--text', prompt, '--lyrics', lyrics, '--out', outFile)
      const sec = Number(request.durationSec)
      if (family === 'heartmula') {
        args.push('--request-option', `tags=${prompt.toLowerCase().replace(/\s*,\s*/g, ',')}`)
        if (Number.isFinite(sec) && sec > 0) args.push('--request-option', `duration_sec=${Math.round(Math.min(360, sec))}`)
        // 原生精度 120 秒要 25GB 显存，Q8_0 + 省显存才塞得进 12GB 卡（调用方传了就听调用方的）
        if (!request.sessionOptions?.['heartmula.mem_saver']) yueSession['heartmula.mem_saver'] = 'true'
        if (request.seed != null) args.push('--seed', String(Math.floor(Number(request.seed))))
      } else {
        args.push('--task-route', 'text2music')
        if (Number.isFinite(sec) && sec > 0) args.push('--duration-seconds', String(Math.round(Math.min(600, sec))))
        if (!request.sessionOptions?.['ace_step.mem_saver']) yueSession['ace_step.mem_saver'] = 'true'
        if (request.seed != null) args.push('--seed', String(Math.floor(Number(request.seed))))
        if (request.steps != null) args.push('--num-inference-steps', String(clampInt(request.steps, 1, 80, 8)))
      }
    } else {
      args.push('--text', text, '--out', outFile)
      if (style) args.push('--request-option', `style=${style}`)
    }
    if (family !== 'yue2' && request.requestOptions) {
      // yue:generate 统一附带的 YuE 采样参数（semantic_* / cfg_scale）只有 yue2 认
      request.requestOptions = Object.fromEntries(Object.entries(request.requestOptions).filter(([key]) => !/^(semantic_|cfg_scale$)/.test(key)))
    }
    /**
     * `cot`（规划档位）是**YuE2 专有**的，必须只发给它。
     *
     * 引擎是按模型契约（`request_option_keys`）**拒绝**未知 request-option 的，不是忽略 ——
     * 原来这里无条件下发 `cot=off`，于是任何非 yue2 的 gen 任务（Stable Audio 音效、
     * ControlFoley 拟音、ACE-Step 音乐）一提交就被引擎打回，界面上只看到一句英文。
     * 音效生成压根跑不起来的根因就是这一行。
     */
    if (family === 'yue2') args.push('--request-option', `cot=${request.cot ?? 'off'}`)
    // heartmula / ace_step 的种子、步数上面已经用 CLI 参数发了
    const songFamily = family === 'heartmula' || family === 'ace_step'
    if (request.seed != null && !songFamily) args.push('--request-option', `seed=${Math.floor(Number(request.seed))}`)
    /**
     * 步数同理要看家族。`midashenglm_gen` 没有 `num_inference_steps`
     * （它是自回归 + 停止判据，靠 stop_threshold / min_stop_step 收尾），
     * 发过去会被拒。调用方不传就不发 —— 音效那条路走 sfxRequestOptions 自己按 spec 决定。
     */
    if (request.steps != null && family !== 'midashenglm_gen' && !songFamily) {
      args.push('--request-option', `num_inference_steps=${clampInt(request.steps, 1, 80, 8)}`)
    }
  } else if (request.task === 'tts') {
    const text = (request.text ?? '').trim()
    if (!text) return { ok: false, message: '文本为空' }
    outFile = join(outDir, `${family}-${stamp}.wav`)
    args.push('--text', text, '--out', outFile)
    if (custom) {
      const dir = voicesResourceDir()
      const spec = dir && join(dir, 'qwen3_tts.json')
      if (!spec || !existsSync(spec)) return { ok: false, message: '缺少本地 Qwen3-TTS CustomVoice 的模型说明文件 qwen3_tts.json' }
      args.push('--model-spec-override', asciiMirrorFile(spec), '--seed', String(request.seed ?? RYAN_SEED))
      const defaults = /^(zh(?:-cn)?|chinese)$/i.test(request.language ?? '') ? ryanOptions(text) : { max_tokens: '470' }
      for (const [key, value] of Object.entries(defaults)) {
        if (request.requestOptions?.[key] == null) args.push('--request-option', `${key}=${value}`)
      }
    }
    if (!custom && family === 'qwen3_tts' && request.seed != null && Number.isFinite(request.seed)) {
      args.push('--seed', String(Math.floor(request.seed)))
    }
    if (request.voiceId) args.push('--voice-id', request.voiceId)
    if (request.speaker) args.push('--speaker', request.speaker)
    if (request.instruct) args.push('--instruct', request.instruct)
    if (request.speakingRate != null) args.push('--speaking-rate', String(request.speakingRate))
    if (request.language) args.push('--language', request.language)
    if (request.pitchShift != null) args.push('--pitch-shift', String(request.pitchShift))
    if (request.energyScale != null) args.push('--energy-scale', String(request.energyScale))
    for (const tag of request.styleTags ?? []) if (tag.trim()) args.push('--style-tag', tag.trim())
    if (request.emotion) args.push('--emotion', request.emotion)
    // 音色参考音频也在中文目录里，同样要镜像
    if (request.voiceRef) args.push('--voice-ref', asciiMirrorFile(request.voiceRef))
    if (request.referenceText) args.push('--reference-text', request.referenceText)
    /**
     * VoxCPM2 默认整篇一块生成（text_chunk_size 2048 字），显存随文本长度涨：
     * 330 字的口播稿单独跑峰值 11 GB（12 GB 卡上加上软件自己的预览就显存不足）。
     * 按 120 字切块、块与块之间用上一块的结尾续写（chunk_strategy continuation，音色和语气接得上），峰值降到 7.5 GB，耗时一样。
     */
    if (family === 'voxcpm2' && [...text].length > 140 && !Object.keys(request.requestOptions ?? {}).some((k) => /chunk_size$/.test(k))) {
      args.push('--request-option', 'text_chunk_size=120')
    }
  } else if (
    request.task === 'asr' ||
    request.task === 'sep' ||
    request.task === 'vc' ||
    request.task === 's2s' ||
    request.task === 'vad' ||
    request.task === 'align'
  ) {
    const labels: Record<string, string> = {
      asr: '请提供要转写的音频文件',
      sep: '请提供要分离的音频文件',
      vc: '请提供源音频',
      s2s: '请提供源音频',
      vad: '请提供音频文件',
      align: '请提供要对齐的音频文件'
    }
    if (!request.audioPath || !existsSync(request.audioPath)) {
      return { ok: false, message: labels[request.task] }
    }
    /**
     * 引擎只读 WAV：mp4 / m4a / mp3 先转成一份临时 WAV。
     *
     * 日志里 separate_vocals 拿一条音乐视频（.mp4）去分离，三次都失败在
     * `audiocpp_cli failed: could not open WAV input: …mp4`，界面上看到的是一大串 TRACE。
     * 临时 WAV 写在产物目录（已经是英文路径），跑完删掉。
     */
    const wav = await wavInputFor(
      request.audioPath,
      outDir,
      stamp,
      request.task === 'sep' && family === 'htdemucs' ? { sampleRate: 44100, channels: 2 } : undefined
    )
    if ('error' in wav) return { ok: false, message: wav.error }
    if (wav.temp) tempInput = wav.path
    // 输入音频同样要走英文路径：工程素材基本都在中文目录下，不镜像的话引擎一律报读不到
    const audio = wav.temp ? wav.path : asciiMirrorFile(wav.path)
    if (request.task === 'align') {
      /**
       * 强制对齐：文本是**必填输入**，不是识别出来的。
       * 引擎把逐词时间戳写进 --words-out 的 JSON（单位是采样点）。
       */
      const text = (request.text ?? '').trim()
      if (!text) return { ok: false, message: '对齐需要提供歌词文本' }
      const language = (request.language ?? '').trim()
      if (!language) return { ok: false, message: '对齐需要指定语言' }
      wordsOut = join(outDir, `${family}-${stamp}.words.json`)
      args.push('--audio', audio, '--text', text, '--language', language, '--words-out', wordsOut)
    } else if (request.task === 'asr') {
      textOut = join(outDir, `${family}-${stamp}.txt`)
      args.push('--audio', audio, '--text-out', textOut)
      args.push('--segments-out', join(outDir, `${family}-${stamp}.json`))
    } else if (request.task === 'sep') {
      sepDir = join(outDir, `${family}-${stamp}`)
      mkdirSync(sepDir, { recursive: true })
      args.push('--audio', audio, '--out-dir', sepDir)
    } else if (request.task === 'vad') {
      const seg = join(outDir, `${family}-${stamp}.json`)
      args.push('--audio', audio, '--segments-out', seg)
      request.sessionOptions = { ...(request.sessionOptions ?? {}) }
      textOut = seg
    } else {
      outFile = join(outDir, `${family}-${stamp}.wav`)
      args.push('--audio', audio, '--out', outFile)
      if (request.voiceRef) args.push('--voice-ref', asciiMirrorFile(request.voiceRef))
    }
  }

  for (const [key, value] of Object.entries(request.requestOptions ?? {})) {
    args.push('--request-option', `${key}=${value}`)
  }
  /**
   * session-option 先合成一张表再发，而不是边走边 push。
   *
   * 否则同一个键会在命令行上出现两次（一次是我们的默认值，一次是调用方传的），
   * 到底哪个生效取决于引擎的解析顺序 —— 不该靠猜。
   * 调用方显式传的优先级最高。
   */
  const session = { ...yueSession, ...(request.sessionOptions ?? {}) }
  for (const [key, value] of Object.entries(session)) {
    args.push('--session-option', `${key}=${value}`)
  }

  const runOnce = (argv: string[]): Promise<RunLoggedResult> =>
    mainSpan(
      `audioCpp:${request.task}`,
      () =>
        runLogged('audioCpp', engine.binary, argv, {
          spawn: { cwd: engine.dir || modelDir, env: buildYueEnv(engine) },
          timeoutMs: 30 * 60 * 1000,
          slowMs: 5 * 60 * 1000,
          // 引擎会把进度打到 stdout，全存下来只为失败时看尾部
          captureStdout: true,
          failOnNonZero: false,
          data: {
            task: request.task,
            family,
            model: basename(modelPath),
            backend,
            threads
          }
        }),
      { slowMs: 10 * 60 * 1000, data: { task: request.task, family } }
    )
  const result = await runOnce(args)
  if (tempInput) void unlink(tempInput).catch(() => undefined)
  // runLogged 已经把 stderr 尾部记进日志了，这里把两路输出合起来做上层判定
  const tail = `${result.stdout}${result.stderr}`.replace(/\s+/g, ' ').trim()
  const totalMs = Date.now() - startedAt

  if (request.task === 'align') {
    if (!wordsOut || !existsSync(wordsOut)) {
      mainCount('audioCpp.align.failed')
      mainError('audioCpp', '对齐没有产出 words JSON', undefined, {
        code: result.code,
        timedOut: result.timedOut,
        wordsOut,
        ms: totalMs,
        诊断: audioCppFailureHint(tail) || '(没有匹配到已知原因)',
        输出尾部: tail.slice(-600)
      })
      return { ok: false, message: audioCppFailMessage('对齐失败', tail, result, backend) }
    }
    const words = parseWordsJson(wordsOut)
    if (!words.length) {
      mainCount('audioCpp.align.emptyWords')
      return { ok: false, message: '对齐没有返回任何逐词时间戳（歌词和音频可能完全对不上）' }
    }
    mainLog('audioCpp', 'info', '对齐完成', {
      词数: words.length,
      首词: words[0].word,
      末词结束采样: words[words.length - 1].endSample,
      ms: totalMs
    })
    return { ok: true, words, path: wordsOut, message: `对齐完成，${words.length} 个时间戳` }
  }
  if (request.task === 'asr') {
    if (!existsSync(textOut)) {
      mainCount('audioCpp.asr.failed')
      mainError('audioCpp', '转写没有产出文本文件', undefined, {
        code: result.code,
        timedOut: result.timedOut,
        textOut,
        ms: totalMs,
        输出尾部: tail.slice(-600)
      })
      return { ok: false, message: audioCppFailMessage('转写失败', tail, result, backend) }
    }
    const text = readFileSync(textOut, 'utf8').trim()
    mainLog('audioCpp', 'info', '转写完成', { 字数: text.length, ms: totalMs, path: textOut })
    if (!text.length) {
      mainLog('audioCpp', 'warn', '转写产出了空文本，音频可能没有人声')
      mainCount('audioCpp.asr.emptyText')
    }
    return { ok: true, text, path: textOut, message: '转写完成' }
  }
  if (request.task === 'sep') {
    const outputs = listFiles(sepDir)
      .filter((name) => /\.(wav|flac)$/i.test(name))
      .map((name) => join(sepDir, name))
    if (!outputs.length) {
      mainCount('audioCpp.sep.failed')
      mainError('audioCpp', '分离没有产出任何音轨', undefined, {
        code: result.code,
        timedOut: result.timedOut,
        sepDir,
        ms: totalMs,
        输出尾部: tail.slice(-600)
      })
      return { ok: false, message: audioCppFailMessage('分离失败', tail, result, backend) }
    }
    mainLog('audioCpp', 'info', '分离完成', {
      轨数: outputs.length,
      文件: outputs.map((item) => basename(item)),
      ms: totalMs
    })
    return { ok: true, outputs, path: outputs[0], message: `分离完成（${outputs.length} 轨）` }
  }
  if (request.task === 'vad') {
    if (existsSync(textOut)) {
      mainLog('audioCpp', 'info', 'VAD 完成', { path: textOut, ms: totalMs })
      return { ok: true, path: textOut, message: 'VAD 完成' }
    }
    mainCount('audioCpp.vad.failed')
    mainError('audioCpp', 'VAD 没有产出分段文件', undefined, {
      code: result.code,
      timedOut: result.timedOut,
      ms: totalMs,
      输出尾部: tail.slice(-600)
    })
    return { ok: false, message: audioCppFailMessage('VAD 失败', tail, result, backend) }
  }
  if (outFile && existsSync(outFile)) {
    const bytes = statSync(outFile).size
    if (bytes > 1024) {
      mainLog('audioCpp', 'info', `${request.task} 生成完成`, {
        path: outFile,
        字节: bytes,
        KB: Math.round(bytes / 1024),
        ms: totalMs
      })
      return { ok: true, path: outFile, message: '生成完成' }
    }
    // 产出了但小于 1KB：引擎「成功」了却没真正合成，这种最难查
    mainCount('audioCpp.gen.tinyOutput')
    mainError('audioCpp', '产出文件过小（<1KB），判为无效结果', undefined, {
      path: outFile,
      字节: bytes,
      code: result.code,
      输出尾部: tail.slice(-600)
    })
    return { ok: false, message: audioCppFailMessage('执行失败', tail, result, backend) }
  }
  mainCount(`audioCpp.${request.task}.failed`)
  mainError('audioCpp', `${request.task} 执行失败，没有产出结果`, undefined, {
    code: result.code,
    signal: result.signal,
    timedOut: result.timedOut,
    spawnError: result.spawnError,
    outFile,
    ms: totalMs,
    诊断: audioCppFailureHint(tail) || '(没有匹配到已知原因)',
    输出尾部: tail.slice(-800)
  })
  return { ok: false, message: audioCppFailMessage('执行失败', tail, result, backend) }
}
