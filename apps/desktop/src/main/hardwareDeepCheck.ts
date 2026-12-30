/**
 * 硬件自检的「深度检测」：每项本地 AI 实际跑一次很短的推理，和真实任务走同一个入口。
 *
 * - 串行：几个 GPU 模型同时加载会爆显存；开始前请 llama / sd 常驻服务让出显存，跑完把用过的服务全部关掉。
 * - 先配音，用这段配音做转写、对口型和听音测试；配音失败时退回合成的测试音。
 * - 出图出一张人像，抠像和对口型用它当测试画面。
 * - 所有中间文件放在系统临时目录的 kb-deep-check-<时间> 里，跑完删掉；引擎自己写进缓存目录的产物按「这一步新出现的文件」删掉。
 * - 每一步有自己的时限；超时或取消时这一项记为未完成，接着收尾。
 */
import { copyFile, readdir, readFile, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { HardwareCheckItem, HardwareCheckStatus, HardwareDeepProgress, HardwareDeepResult } from '../shared/hardwareCheck'
import { FALLBACK_MODELS, installedModels, type ApiModelKind, type ApiSettings } from '../shared/apiSettings'
import { yueSamplingOptions } from '../shared/yueMusic'
import { loadApiSettings } from './apiSettingsStore'
import { transcribeAssetQueued } from './asrService'
import { audioCppRunQueued } from './audioCpp'
import { captionSelfTest } from './audioCaption'
import { audioModelsStatus, clapSelfTest } from './audioUnderstand'
import { browserInfos } from './autoPublish/browser'
import { findBlender } from './blenderService'
import { runFfmpeg } from './ffmpeg'
import { mainError, mainLog } from './fileLog'
import { lipSyncCancel, lipSyncRun, lipSyncStatus, releaseLipSyncGpu } from './lipSyncService'
import { localInference, withModel } from './modelResources'
import { ensureLlamaServer, releaseLlamaGpu, scanLlamaFiles, stopLlamaServer } from './llamaServer'
import { asciiSafeOutDir, nvidiaSmiCandidates } from './localRuntime'
import { applyMattingQueued, cancelMatting } from './mattingService'
import { audioGenDir, registerMediaRoot, tempStampDir, tempWorkDir, ttsDir } from './paths'
import { runLogged } from './runLog'
import { cancelCanvasImage, generateCanvasImageQueued } from './sdGenerate'
import { stopSdServer } from './sdServer'
import { ttsGenerate } from './ttsService'

const TEST_TEXT = '你好，这是硬件自检的测试配音。'
const FACE_PROMPT = 'close-up portrait photo of a young woman looking straight at the camera, whole face visible, mouth visible, plain light grey background, soft natural light'
const MIN = 60_000

type Ctx = {
  dir: string
  settings: ApiSettings
  /** 配音结果（转写 / 对口型 / 听音都用它）；配音失败时是合成的测试音 */
  voice: string
  voiceIsSpeech: boolean
  /** 出图结果（抠像 / 对口型的测试画面）；出图失败时为空 */
  face: string
  stamp: string
}

function item(name: string, status: HardwareCheckStatus, detail: string, action?: string): HardwareCheckItem {
  return { name, status, detail, ...(action ? { action } : {}) }
}

const sec = (ms: number): string => (ms / 1000).toFixed(1) + ' 秒'
const oneLine = (text: string, max = 160): string => {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > max ? flat.slice(0, max) + '…' : flat
}

/** 已装的某类本地模型：默认模型装了就用它，否则按偏好顺序挑，再否则第一个 */
function pickModel(settings: ApiSettings, provider: 'yue' | 'sd', kind: ApiModelKind, defaultId: string | undefined, prefer: RegExp[]): string {
  const ids = installedModels(settings.providers[provider].models, kind).map((model) => model.id)
  const want = (defaultId || '').trim()
  if (want && ids.includes(want)) return want
  for (const pattern of prefer) {
    const hit = ids.find((id) => pattern.test(id))
    if (hit) return hit
  }
  return ids[0] ?? ''
}

async function filesIn(dir: string): Promise<Set<string>> {
  try {
    return new Set((await readdir(dir, { withFileTypes: true })).filter((entry) => entry.isFile()).map((entry) => entry.name))
  } catch {
    return new Set()
  }
}

/**
 * 记下几个缓存目录里已有的文件，这一步跑完删掉新出现的。
 * 配音的分段 / 修整中间件、音乐引擎的产物都写在这些目录（和真实任务一样），深度检测不该留下它们。
 */
async function trackNewFiles(dirs: string[]): Promise<() => Promise<number>> {
  const before = await Promise.all(dirs.map((dir) => filesIn(dir)))
  return async () => {
    let removed = 0
    for (const [index, dir] of dirs.entries()) {
      for (const name of await filesIn(dir)) {
        if (before[index].has(name)) continue
        await rm(join(dir, name), { force: true }).then(() => { removed += 1 }, () => undefined)
      }
    }
    return removed
  }
}

function wavSeconds(buffer: Buffer): number {
  if (buffer.length < 44 || buffer.subarray(0, 4).toString('ascii') !== 'RIFF') return 0
  let offset = 12
  let byteRate = 0
  while (offset + 8 <= buffer.length) {
    const id = buffer.subarray(offset, offset + 4).toString('ascii')
    const size = buffer.readUInt32LE(offset + 4)
    if (id === 'fmt ') byteRate = buffer.readUInt32LE(offset + 16)
    else if (id === 'data') return byteRate > 0 ? Math.min(size || buffer.length, buffer.length - offset - 8) / byteRate : 0
    offset += 8 + size + (size % 2)
  }
  return 0
}

// ── 各项 ────────────────────────────────────────────────────────────

async function checkTts(ctx: Ctx): Promise<HardwareCheckItem> {
  const name = '本地配音（audio.cpp）'
  const fields = ctx.settings.providers.yue.fields
  const model = pickModel(ctx.settings, 'yue', 'tts', fields.defaultTtsModel, [/^voxcpm2/i, /^kokoro/i])
  if (!model) return item(name, 'unavailable', '没有已下载的本地配音模型。', '在「API 配置 → 本地配音 / 音乐（audio.cpp）」下载一个配音模型（例如 VoxCPM2）。')
  const cleanup = await trackNewFiles([ttsDir(), join(ttsDir(), 'mastered'), asciiSafeOutDir(audioGenDir(), 'kb-audio')])
  try {
    const result = await ttsGenerate({ engine: 'local', model, text: TEST_TEXT, language: 'zh' })
    if (!result.ok || !result.path || !existsSync(result.path)) {
      return item(name, 'unavailable', `模型 ${model} 合成失败：${oneLine(result.message)}`, '按提示处理后重新深度检测；在「API 配置 → audio.cpp」点「测试」可看引擎详情。')
    }
    const target = join(ctx.dir, 'voice' + (result.path.toLowerCase().endsWith('.mp3') ? '.mp3' : '.wav'))
    await copyFile(result.path, target)
    const seconds = target.endsWith('.wav') ? wavSeconds(await readFile(target)) : 0
    if (target.endsWith('.wav') && seconds < 0.3) return item(name, 'unavailable', `模型 ${model} 返回的音频几乎是空的（${seconds.toFixed(2)} 秒）。`, '换一个本地配音模型再试，或查看应用日志。')
    ctx.voice = target
    ctx.voiceIsSpeech = true
    return item(name, 'ready', `模型 ${model} 合成「${TEST_TEXT}」${seconds ? '，' + seconds.toFixed(1) + ' 秒音频' : ''}。`)
  } finally {
    await cleanup()
  }
}

/** 配音没成功时的测试音：2 秒 440 Hz，16 kHz 单声道（引擎能跑完，但听不出字） */
async function ensureVoice(ctx: Ctx): Promise<void> {
  if (ctx.voice) return
  const target = join(ctx.dir, 'tone.wav')
  await runFfmpeg(['-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', target], undefined, { 阶段: '深度检测 测试音' })
  ctx.voice = target
  ctx.voiceIsSpeech = false
}

async function checkAsr(ctx: Ctx, engine: 'whisper' | 'sherpa'): Promise<HardwareCheckItem> {
  const name = engine === 'whisper' ? 'Whisper 本地转写' : 'Sherpa 本地转写'
  await ensureVoice(ctx)
  const result = await transcribeAssetQueued({ assetId: `deep-check-${engine}-${ctx.stamp}`, filePath: ctx.voice, providerId: engine, language: 'zh' })
  const transcript = result.transcript
  const text = (transcript?.segments?.length ? transcript.segments.map((s) => s.text).join('') : transcript?.words.map((w) => w.word).join('') ?? '').trim()
  if (result.ok && text) {
    return item(name, 'ready', `模型 ${transcript?.modelId ?? ''} 转写测试配音：「${oneLine(text, 60)}」。`)
  }
  if (!ctx.voiceIsSpeech && /空/.test(result.message)) {
    return item(name, 'ready', '引擎跑完了推理。配音没成功，用的是没有人声的测试音，所以没有文字。')
  }
  return item(name, 'unavailable', `转写失败：${oneLine(result.message)}`, engine === 'whisper'
    ? '在「API 配置 → Whisper」检查引擎和模型；没有 NVIDIA 显卡时改用 Sherpa CPU 转写。'
    : '在「API 配置 → Sherpa」检查引擎和模型目录。')
}

async function checkMusic(ctx: Ctx): Promise<HardwareCheckItem> {
  const name = '本地音乐（audio.cpp）'
  const fields = ctx.settings.providers.yue.fields
  const model = pickModel(ctx.settings, 'yue', 'music', fields.defaultMusicModel, [/^yue2-3b-q4/i, /^yue2/i])
  if (!model) return item(name, 'unavailable', '没有已下载的本地音乐模型。', '在「API 配置 → 本地配音 / 音乐（audio.cpp）」下载一个音乐模型（例如 YuE2 3B q4_0）。')
  // YuE2 最短 8 秒：引擎默认 semantic_min_tokens = 200（× 0.04 秒），max 不能小于它
  const durationSec = 8
  const lyrics = '[verse]\n你好 这是测试'
  const outDir = asciiSafeOutDir(audioGenDir(), 'kb-audio')
  const cleanup = await trackNewFiles([outDir])
  try {
    const result = await audioCppRunQueued({
      task: 'gen',
      text: lyrics,
      lyrics,
      durationSec,
      style: 'pop, piano, warm vocal',
      cot: 'off',
      seed: 7,
      steps: 8,
      modelId: model,
      requestOptions: yueSamplingOptions({ lyrics, durationSec })
    })
    if (!result.ok || !result.path || !existsSync(result.path)) {
      return item(name, 'unavailable', `模型 ${model} 生成失败：${oneLine(result.message)}`, '按提示处理后重新深度检测；在「API 配置 → audio.cpp」点「测试」可看引擎详情。')
    }
    const seconds = wavSeconds(await readFile(result.path))
    return item(name, 'ready', `模型 ${model} 生成了 ${seconds ? seconds.toFixed(1) + ' 秒' : '一段'}音乐（目标 ${durationSec} 秒、细化 8 步，正式出歌更长更慢）。`)
  } finally {
    await cleanup()
  }
}

async function checkSd(ctx: Ctx, hooks: Hooks): Promise<HardwareCheckItem> {
  const name = '本地 AI 出图'
  const model = pickModel(ctx.settings, 'sd', 'image', ctx.settings.providers.sd.fields.defaultImageModel, [/^z-image-turbo/i, /^flux2-klein-4b/i, /turbo/i])
  if (!model) return item(name, 'unavailable', '没有已下载的出图模型。', '在「API 配置 → 本地 AI 出图」下载一个出图模型（例如 Z-Image Turbo）。')
  const requestId = `deep-check-sd-${ctx.stamp}`
  hooks.cancel = () => void cancelCanvasImage(requestId)
  const result = await generateCanvasImageQueued({ prompt: FACE_PROMPT, width: 256, height: 256, seed: 7, modelId: model, requestId, previewMode: 'none' })
  const outputs = result.paths?.length ? result.paths : result.path ? [result.path] : []
  try {
    if (!result.ok || !outputs[0] || !existsSync(outputs[0])) {
      return item(name, 'unavailable', `模型 ${model} 出图失败：${oneLine(result.message)}`, result.hint || '按提示处理后重新深度检测；在「API 配置 → 本地 AI 出图」点「测试」可看引擎详情。')
    }
    const face = join(ctx.dir, 'face.png')
    await copyFile(outputs[0], face)
    ctx.face = face
    return item(name, 'ready', `模型 ${model} 出了一张 256×256（按模型推荐的最少步数）。`)
  } finally {
    for (const path of outputs) await rm(path, { force: true }).catch(() => undefined)
    await rm(join(tempWorkDir('kb-canvas-preview'), requestId), { recursive: true, force: true }).catch(() => undefined)
  }
}

/** 测试视频（1 秒 25 帧 512×512，抠像和对口型都按视频片段处理）：出图成功用那张人像，否则用彩条 */
async function testVideo(ctx: Ctx): Promise<string> {
  const target = join(ctx.dir, ctx.face ? 'face.mp4' : 'pattern.mp4')
  if (existsSync(target)) return target
  const input = ctx.face ? ['-loop', '1', '-i', ctx.face] : ['-f', 'lavfi', '-i', 'testsrc2=s=512x512:r=25']
  await runFfmpeg(['-y', '-v', 'error', ...input, '-t', '1', '-r', '25', '-vf', 'scale=512:512,format=yuv420p', '-c:v', 'mpeg4', '-q:v', '3', target], undefined, { 阶段: '深度检测 测试画面' })
  return target
}

async function checkMatting(ctx: Ctx, hooks: Hooks): Promise<HardwareCheckItem> {
  const name = 'AI 视频抠像'
  const source = await testVideo(ctx)
  let last = ''
  for (const effectId of ['fx-modnet', 'fx-birefnet'] as const) {
    const jobId = `deep-check-matting-${effectId}-${ctx.stamp}`
    hooks.cancel = () => void cancelMatting(jobId)
    const result = await applyMattingQueued({ effectId, explicitModel: true, sourcePath: source, startSec: 0, durationSec: 0.125, fps: 8, projectDir: ctx.dir, sourceName: 'deep-check', hasAudio: false, jobId })
    if (result.ok) {
      return item(name, 'ready', `${effectId === 'fx-modnet' ? 'MODNet' : 'BiRefNet'} 抠了一帧${ctx.face ? '测试人像' : '测试图'}并编码成透明视频。`)
    }
    last = result.message
    // 只有「没有这个模型」才换另一个试；别的失败就是这台电脑跑不了
    if (!/没有找到/.test(result.message)) break
  }
  return item(name, 'unavailable', `抠像失败：${oneLine(last)}`, '在「API 配置 → AI 抠像」下载 MODNet 或 BiRefNet 模型后重试。')
}

async function checkLipSync(ctx: Ctx, hooks: Hooks): Promise<HardwareCheckItem> {
  const name = 'AI 对口型'
  const state = await lipSyncStatus()
  if (!state.musetalk.installed) {
    return state.latentsync.ready || state.tbdub.ready
      ? item(name, 'limited', `MuseTalk 模型没下载；外部备用${state.latentsync.ready ? ' LatentSync' : ''}${state.tbdub.ready ? ' TBDub' : ''} 已配置，深度检测不跑外部备用（生成很慢，几十倍于片长）。`, '可在「API 配置 → AI 对口型」下载 MuseTalk 模型（约 1 GB）。')
      : item(name, 'unavailable', 'MuseTalk 模型没下载，外部备用也没配置。', '在「API 配置 → AI 对口型」下载 MuseTalk 模型（约 1 GB）。')
  }
  if (!ctx.face) return item(name, 'unverified', 'MuseTalk 模型已下载。出图没成功，没有测试人脸，这次没跑对口型。', '先让「本地 AI 出图」可用再深度检测，或在实际片段上试一次对口型。')
  await ensureVoice(ctx)
  const video = await testVideo(ctx)
  const jobId = `deep-check-lipsync-${ctx.stamp}`
  hooks.cancel = () => void lipSyncCancel(jobId)
  const result = await lipSyncRun(
    { jobId, engine: 'musetalk', videoPath: video, assetId: `deep-check-${ctx.stamp}`, startSec: 0, durationSec: 1, fps: 25, audio: [{ path: ctx.voice, startSec: 0, offsetSec: 0, durationSec: 1 }] },
    undefined,
    { outDir: ctx.dir }
  )
  if (!result.ok) {
    const faceProblem = /五官|人脸|没找到脸/.test(result.message)
    return faceProblem
      ? item(name, 'unverified', `MuseTalk 模型已下载，但测试人像里没识别到脸，这次没跑到对口型：${oneLine(result.message)}`, '在实际片段上试一次对口型确认。')
      : item(name, 'unavailable', oneLine(result.message), '更新显卡驱动后重试；仍失败时到「API 配置 → AI 对口型」重新下载模型。')
  }
  if (result.noFace >= result.frames) return item(name, 'unverified', 'MuseTalk 跑完了，但测试人像的每一帧都没识别到脸。', '在实际片段上试一次对口型确认。')
  return item(name, 'ready', `MuseTalk 对口型 ${result.frames} 帧（${result.provider === 'dml' ? '显卡 DirectML' : result.provider === 'cpu' ? 'CPU' : result.provider ?? ''}）。`)
}

async function checkSound(ctx: Ctx): Promise<HardwareCheckItem> {
  const name = '音效搜索与描述'
  const state = await audioModelsStatus()
  if (!state.clap.installed && !state.caption.installed) return item(name, 'unavailable', 'CLAP 和描述模型都没下载。', '在「API 配置 → 听音模型」下载所需模型。')
  await ensureVoice(ctx)
  const parts: string[] = []
  const failures: string[] = []
  if (state.clap.installed) {
    // 只确认音频、文字两个模型都推得动（搜索靠的就是这两个向量的相似度）；两秒测试音的分数高低不代表搜索效果
    const clap = await clapSelfTest(ctx.voice, ['a person speaking'])
    if (clap.ok && clap.scores.every(Number.isFinite)) parts.push('CLAP 推理通过（声音向量和文字向量都算出来了）')
    else failures.push('CLAP：' + oneLine(clap.ok ? '相似度不是有效数字' : clap.message, 100))
  } else parts.push('CLAP 没下载（音效搜索用不了）')
  if (state.caption.installed) {
    const caption = await captionSelfTest(ctx.voice)
    if (caption.ok) parts.push(`描述模型写出「${oneLine(caption.en, 60)}」`)
    else failures.push('描述模型：' + oneLine(caption.message, 120))
  } else parts.push('描述模型没下载（听音写描述用不了）')
  const passed = parts.filter((part) => /通过|写出/.test(part)).length
  const detail = [...parts, ...failures].join(' · ')
  if (!failures.length && state.clap.installed && state.caption.installed) return item(name, 'ready', detail)
  if (!passed) return item(name, 'unavailable', detail, '按提示处理；描述模型要约 12 GB 内存和 8–9 GB 空闲显存。')
  return item(name, 'limited', detail, failures.length ? '描述模型要约 12 GB 内存和 8–9 GB 空闲显存，关掉占显存的程序后重试。' : '可在「API 配置 → 听音模型」下载缺的模型。')
}

async function checkLlama(ctx: Ctx): Promise<HardwareCheckItem> {
  const name = '本地 AI 对话'
  const fields = ctx.settings.providers.llama.fields
  const files = scanLlamaFiles(fields)
  if (!files.length) return item(name, 'unavailable', '本机还没有对话模型（.gguf）。', '在「API 配置 → 本地对话模型（llama.cpp）」下载一个（12 GB 显卡推荐 qwen3-8b-q4_k_m）。')
  // 和「API 配置」的测试挑同一个模型：默认模型在就用它，否则按推荐顺序
  const want = (fields.defaultModel || '').trim().toLowerCase()
  const rank = (id: string): number => {
    const index = FALLBACK_MODELS.llama.findIndex((model) => model.id === id)
    return index < 0 ? 999 : index
  }
  const file = files.find((f) => f.id === want) ?? [...files].sort((a, b) => rank(a.id) - rank(b.id))[0]
  const up = await ensureLlamaServer(fields, file.id)
  if (!up.ok) return item(name, 'unavailable', oneLine(up.message, 300), '按提示处理后重新深度检测。')
  const res = await fetch(`${up.base}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: up.model, messages: [{ role: 'user', content: '只回答两个字：你好' }], max_tokens: 16, temperature: 0, chat_template_kwargs: { enable_thinking: false } }),
    signal: AbortSignal.timeout(2 * MIN)
  })
  if (!res.ok) return item(name, 'unavailable', `模型 ${up.model} 已加载，但对话请求返回 ${res.status}：${oneLine(await res.text(), 120)}`, '查看应用日志。')
  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string; reasoning_content?: string } }>
    usage?: { completion_tokens?: number }
    timings?: { predicted_per_second?: number }
  }
  const message = json.choices?.[0]?.message
  const text = (message?.content || message?.reasoning_content || '').trim()
  const tokens = json.usage?.completion_tokens ?? 0
  if (!text && !tokens) return item(name, 'unavailable', `模型 ${up.model} 已加载，但没有生成任何内容。`, '换一个对话模型再试。')
  const tps = json.timings?.predicted_per_second ? `，${Math.round(json.timings.predicted_per_second)} token/秒` : ''
  return item(name, 'ready', `模型 ${up.model} 生成 ${tokens || '若干'} 个 token${tps}：「${oneLine(text, 40)}」。`)
}

async function checkBlender(): Promise<HardwareCheckItem> {
  const name = 'Blender 插件功能'
  const path = await findBlender()
  if (!path) return item(name, 'unavailable', 'Blender 未安装或没找到。', '在「设置」选定 Blender 版本。')
  // 各功能都是后台模式跑 Python 脚本：这里照样跑一句，确认 Python 和 bpy 能用
  const result = await runLogged('hardware-check', path, ['-b', '--factory-startup', '--python-expr', "import bpy; print('KB_DEEP_OK', bpy.app.version_string)"], {
    timeoutMs: 2 * MIN,
    failOnNonZero: false
  })
  const version = /KB_DEEP_OK\s+(\S+)/.exec(result.stdout)?.[1]
  if (version) return item(name, 'ready', `Blender ${version} 在后台模式运行了 Python 脚本。插件和工程依赖在各功能页确认。`)
  return item(name, 'unavailable', `Blender 后台模式没跑通：${oneLine(result.stderr || result.stdout || (result.timedOut ? '超时' : '退出码 ' + result.code), 160)}`, '在「设置」换一个 Blender 版本，或重新安装 Blender。')
}

async function checkBrowser(ctx: Ctx): Promise<HardwareCheckItem> {
  const name = '自动发布浏览器'
  const installed = browserInfos().filter((browser) => browser.installed && browser.path)
  if (!installed.length) return item(name, 'unavailable', '没有找到 Edge 或 Chrome。', '安装 Microsoft Edge 或 Google Chrome。')
  const failures: string[] = []
  for (const browser of installed) {
    // 临时配置目录：不碰自动发布登录用的那份
    const profile = join(ctx.dir, 'browser-' + browser.kind)
    const result = await runLogged('hardware-check', browser.path as string, [
      '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions',
      `--user-data-dir=${profile}`, '--dump-dom', 'about:blank'
    ], { timeoutMs: MIN, failOnNonZero: false })
    if (/<html/i.test(result.stdout)) {
      return item(name, 'ready', `${browser.name} 在后台启动并打开了一个页面。发布账号要在自动发布窗口登录。`)
    }
    failures.push(`${browser.name}：${result.timedOut ? '超时' : '退出码 ' + result.code}`)
  }
  return item(name, 'unavailable', '浏览器没能在后台启动：' + failures.join('；'), '更新或重新安装 Microsoft Edge / Google Chrome。')
}

// ── 编排 ────────────────────────────────────────────────────────────

/** 当前这一步能怎么叫停（出图 / 抠像 / 对口型有自己的取消；配音、转写、音乐、对话只能等它跑完） */
type Hooks = { cancel: (() => void) | null }

const CANCELLED = Symbol('cancelled')
const TIMED_OUT = Symbol('timedOut')

let running: Promise<HardwareDeepResult> | null = null
let cancelRun: (() => void) | null = null

export function cancelHardwareDeepCheck(): boolean {
  if (!cancelRun) return false
  cancelRun()
  return true
}

export function runHardwareDeepCheck(onProgress?: (progress: HardwareDeepProgress) => void): Promise<HardwareDeepResult> {
  if (!running) running = deepCheck(onProgress).finally(() => { running = null; cancelRun = null })
  return running
}

async function gpuMemory(): Promise<{ used: number; total: number } | null> {
  for (const cmd of nvidiaSmiCandidates()) {
    const result = await runLogged('hardware-check', cmd, ['--query-gpu=memory.used,memory.total', '--format=csv,noheader,nounits'], { timeoutMs: 8000, failOnNonZero: false })
    const [used, total] = result.stdout.trim().split(/\r?\n/)[0]?.split(',').map((v) => Number(v.trim())) ?? []
    if (result.ok && Number.isFinite(used)) return { used, total }
  }
  return null
}

const memoryText = (memory: { used: number; total: number } | null): string => (memory ? `${memory.used} / ${memory.total} MiB` : '')

/** 关掉服务后进程要几秒才真正退出、还回显存：最多等 15 秒，回到开始时的水平（多 512 MiB 以内）就不等了 */
async function settledMemory(baseline: { used: number } | null): Promise<{ used: number; total: number } | null> {
  let memory = await gpuMemory()
  for (let waited = 0; memory && baseline && memory.used > baseline.used + 512 && waited < 15; waited += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1000))
    memory = await gpuMemory()
  }
  return memory
}

async function deepCheck(onProgress?: (progress: HardwareDeepProgress) => void): Promise<HardwareDeepResult> {
  const started = Date.now()
  const stamp = String(started)
  const dir = tempStampDir('kb-deep-check', stamp)
  // 听音描述只读「允许读取的素材目录」里的文件：临时目录登记进去（只有测试音频）
  registerMediaRoot(dir)
  const ctx: Ctx = { dir, settings: await loadApiSettings(), voice: '', voiceIsSpeech: false, face: '', stamp }
  const items: HardwareCheckItem[] = []
  const hooks: Hooks = { cancel: null }
  let cancelled = false
  let wake: () => void = () => undefined
  const cancelSignal = new Promise<typeof CANCELLED>((resolve) => {
    wake = () => resolve(CANCELLED)
  })
  cancelRun = () => {
    if (cancelled) return
    cancelled = true
    mainLog('hardware-check', 'info', '深度检测被取消', { 正在跑: hooks.cancel ? '有可取消的任务' : '等当前这项跑完' })
    hooks.cancel?.()
    wake()
  }
  const emit = (current: string | null): void => {
    try {
      onProgress?.({ running: current, items: [...items], elapsedMs: Date.now() - started })
    } catch {
      // 窗口关了
    }
  }
  const baseline = await gpuMemory()
  mainLog('hardware-check', 'info', '深度检测开始', { 临时目录: dir, 显存: memoryText(baseline) })
  // 常驻的对话 / 出图服务先让出显存（下次用到时它们会自己再起）
  if (!localInference.snapshot().running.length) {
    releaseLlamaGpu('硬件深度检测')
    stopSdServer('硬件深度检测')
  }

  const steps: Array<[string, number, () => Promise<HardwareCheckItem>]> = [
    ['本地配音（audio.cpp）', 6 * MIN, () => checkTts(ctx)],
    ['Whisper 本地转写', 4 * MIN, () => checkAsr(ctx, 'whisper')],
    ['Sherpa 本地转写', 3 * MIN, () => checkAsr(ctx, 'sherpa')],
    ['本地音乐（audio.cpp）', 10 * MIN, () => checkMusic(ctx)],
    ['本地 AI 出图', 8 * MIN, () => checkSd(ctx, hooks)],
    ['AI 视频抠像', 3 * MIN, () => checkMatting(ctx, hooks)],
    ['AI 对口型', 5 * MIN, () => checkLipSync(ctx, hooks)],
    ['音效搜索与描述', 12 * MIN, () => checkSound(ctx)],
    ['本地 AI 对话', 8 * MIN, () => withModel('llama', { detail: '硬件检测' }, () => checkLlama(ctx))],
    ['Blender 插件功能', 3 * MIN, () => checkBlender()],
    ['自动发布浏览器', 2 * MIN, () => checkBrowser(ctx)]
  ]
  try {
    for (const [name, limit, run] of steps) {
      if (cancelled) break
      emit(name)
      hooks.cancel = null
      const t0 = Date.now()
      let timer: NodeJS.Timeout | undefined
      const timeout = new Promise<typeof TIMED_OUT>((resolve) => {
        timer = setTimeout(() => resolve(TIMED_OUT), limit)
      })
      let result: HardwareCheckItem | typeof CANCELLED | typeof TIMED_OUT
      try {
        result = await Promise.race([run(), timeout, cancelSignal])
      } catch (error) {
        mainError('hardware-check', '深度检测：' + name + '出错', error)
        result = item(name, 'unavailable', '检测出错：' + oneLine(error instanceof Error ? error.message : String(error)), '详细原因见应用日志。')
      } finally {
        clearTimeout(timer)
      }
      if (result === CANCELLED) break
      if (result === TIMED_OUT) {
        // 这一步在 run() 里把自己的取消挂到 hooks 上（TS 看不到闭包里的赋值，按原类型取）
        const stop = hooks.cancel as (() => void) | null
        stop?.()
        result = item(name, 'unavailable', `超过 ${limit / MIN} 分钟没跑完。`, '关掉占显存 / 内存的程序后重新深度检测；仍超时请查看应用日志。')
      }
      result.ms = Date.now() - t0
      mainLog('hardware-check', 'info', '深度检测：' + name, { 结论: result.status, 用时: sec(result.ms), 说明: result.detail })
      items.push(result)
      emit(null)
    }
  } finally {
    hooks.cancel = null
  }

  // 收尾：关掉这次用过的推理服务，删临时目录
  if (!localInference.snapshot().running.length) {
    stopLlamaServer('硬件深度检测结束')
    stopSdServer('硬件深度检测结束')
    releaseLipSyncGpu('硬件深度检测结束')
  }
  const memory = await settledMemory(baseline)
  let removed = false
  for (let attempt = 0; attempt < 5 && !removed; attempt += 1) {
    try {
      await rm(dir, { recursive: true, force: true })
      removed = !existsSync(dir)
    } catch {
      // 浏览器 / 引擎刚退出时文件可能还被占着，等一下再删
    }
    if (!removed) await new Promise((resolve) => setTimeout(resolve, 2000))
  }
  const cleanup = [
    removed ? '临时文件已删除' : '临时目录没删干净（下次启动时自动清理）',
    '对话 / 出图 / 对口型 / 听音服务已关闭',
    memory ? `显存占用 ${memoryText(memory)}（开始前 ${memoryText(baseline)}）` : ''
  ].filter(Boolean).join('，')
  const elapsedMs = Date.now() - started
  mainLog('hardware-check', 'info', '深度检测结束', { 用时: sec(elapsedMs), 已取消: cancelled, 完成: items.length, 收尾: cleanup, 临时目录: dir })
  emit(null)
  return { items, elapsedMs, cancelled, cleanup }
}

