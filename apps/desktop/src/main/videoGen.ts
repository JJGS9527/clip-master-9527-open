import { qwenDashScopeRoot, type ApiProviderId } from '../shared/apiSettings'
import {
  clampVideoDuration,
  VIDEO_MODE_LABELS,
  videoModelSpec,
  videoResolutionsFor,
  type VideoModelSpec
} from '../shared/cloudMedia'
import type {
  VideoGenPhase,
  VideoGenProgress,
  VideoGenRequest,
  VideoGenResult,
  VideoGenResumeRequest
} from '../shared/videoGen'
import { loadApiSettings } from './apiSettingsStore'
import { brief, downloadResult, imageToDataUri, waitFor, type ImageLimits } from './cloudMedia'
import { mainCount, mainError, mainLog } from './fileLog'
import { httpLogged } from './runLog'
import { generateLocalVideo } from './sdVideo'

/**
 * 云端生视频：千问（万相 3.0 / 2.7、HappyHorse）、豆包 Seedance、MiniMax H3 / 海螺。
 *
 * 三家都是异步任务：创建 → 轮询 → 拿结果链接 → 下载。接口、字段、状态值照官方文档（本地 + 新型号的在线版）：
 * - 千问：POST /api/v1/services/aigc/video-generation/video-synthesis（X-DashScope-Async: enable），
 *   GET /api/v1/tasks/{task_id}，状态 PENDING / RUNNING / SUCCEEDED / FAILED / CANCELED / UNKNOWN，结果 output.video_url；
 *   万相 3.0 同一套，只是参数不同（声音开关 parameters.audio、没有反向提示词、提示词上限 20000 字）；
 * - 豆包：POST {方舟}/contents/generations/tasks，GET …/tasks/{id}，状态 queued / running / succeeded / failed / expired，
 *   结果 content.video_url；DELETE 能取消排队中的任务；Seedance 2.5 同一套；
 * - MiniMax 海螺（v1）：POST /v1/video_generation，GET /v1/query/video_generation?task_id=，状态 Preparing / Queueing /
 *   Processing / Success / Fail，成功给 file_id，再 GET /v1/files/retrieve?file_id= 拿 download_url（只有 1 小时）；
 * - MiniMax H3（v2）：POST /v2/video_generation（content 数组），GET /v2/query/video_generation/{task_id}，
 *   状态 queued / running / succeeded / failed / cancelled，结果 task.content.url；出错是 OpenAI 风格 + 真实 HTTP 状态码。
 *
 * 结果链接都很短命（24 小时，MiniMax 海螺 1 小时），所以一拿到就下到暂存目录，由 index.ts 搬进工程缓存「AI视频」。
 */

type Emit = (phase: VideoGenPhase, ratio: number, label: string, vendorTaskId?: string) => void

/** 在跑的任务：requestId → 取消信号 */
const jobs = new Map<string, AbortController>()

/** 豆包的任务能真的取消（DELETE），取消时顺手发一下；别家只停本地轮询 */
const cancelHooks = new Map<string, () => Promise<void>>()

/** 整体等多久（万相参考生视频官方示例最长 17 分钟，留足余量） */
const POLL_TIMEOUT_MS = 40 * 60_000

/** 按经验估一下要等多久，用来画进度条（厂商都不报百分比） */
const EXPECTED_SEC: Record<VideoModelSpec['family'], number> = {
  'dashscope-wan27': 360,
  // 万相 3.0 文档：「通常为 1-5 分钟」
  'dashscope-wan3': 300,
  'dashscope-happyhorse': 90,
  seedance: 150,
  hailuo: 180,
  // H3 文档示例：2K 5 秒从创建到成功约 7 分钟
  'hailuo-v2': 300,
  // 本机生视频不轮询（进度从引擎输出里读），这两个表用不上
  sdcpp: 600
}

const POLL_INTERVAL_MS: Record<VideoModelSpec['family'], number> = {
  'dashscope-wan27': 15_000,
  // 万相 3.0 文档建议查询间隔 15 秒
  'dashscope-wan3': 15_000,
  'dashscope-happyhorse': 10_000,
  seedance: 10_000,
  hailuo: 10_000,
  'hailuo-v2': 10_000,
  sdcpp: 10_000
}

export function cancelVideoGen(requestId: string): boolean {
  const id = String(requestId ?? '').trim()
  const job = jobs.get(id)
  if (!job) return false
  job.abort()
  const hook = cancelHooks.get(id)
  // 云端取消接口失败 = 远端任务可能还在跑、还在计费：必须看得见
  if (hook) {
    void hook().catch((error: unknown) => {
      mainCount('videoGen.cancelRemoteFailed')
      mainError('videoGen', '通知云端取消生视频任务失败（远端可能继续生成并计费）', error, { requestId: id })
    })
  }
  mainLog('videoGen', 'info', '已取消生视频', { requestId: id })
  return true
}

function fail(
  request: { providerId: ApiProviderId; modelId: string },
  message: string,
  extra: Partial<VideoGenResult> = {}
): VideoGenResult {
  return { ok: false, message, providerId: request.providerId, modelId: request.modelId, ...extra }
}

/** 千问 / MiniMax 的错误：顶层 code+message，或 base_resp */
function vendorError(json: unknown, text: string): string {
  const record = (json ?? {}) as {
    code?: string
    message?: string
    output?: { code?: string; message?: string }
    error?: { code?: string; message?: string }
    base_resp?: { status_code?: number; status_msg?: string }
  }
  if (record.error && (record.error.code || record.error.message)) {
    return `${record.error.code ?? ''} ${record.error.message ?? ''}`.trim()
  }
  if (record.base_resp && Number(record.base_resp.status_code) !== 0) {
    return `${record.base_resp.status_code} ${record.base_resp.status_msg ?? ''}`.trim()
  }
  const code = record.code || record.output?.code || ''
  const message = record.message || record.output?.message || brief(text)
  return code ? `${code}：${message}` : message
}

/** MiniMax 的 task_id / file_id 可能是超过 JS 安全整数的 int64：从原文里按字符串抠，不经 JSON.parse 的数字 */
function rawId(text: string, key: string): string {
  const match = new RegExp(`"${key}"\\s*:\\s*"?(\\d+|[A-Za-z0-9_-]+)"?`).exec(text)
  return match?.[1] ?? ''
}

// ─────────────────────────────── 准备输入 ───────────────────────────────

type PreparedInputs = { first?: string; last?: string; refs: string[] }

/**
 * 输入图的尺寸要求：
 * - 豆包 Seedance《视频生成教程》「使用限制·图片要求」：宽高 (300, 6000) px、宽高比 (0.4, 2.5)（2.5 教程同）；
 * - MiniMax《图生视频任务》《主体参考视频生成任务》：短边大于 300px、宽高比 2:5 到 5:2；
 * - MiniMax H3（V2《创建视频生成任务》）：宽高 [256, 5760] px、宽高比 [0.4, 2.5]；
 * - 万相 3.0（《万相3.0 API 参考》）：单边 [240, 8000] px、长宽比不超过 8:1、不收透明通道（本来就统一转 JPEG）。
 * 短边不够在本地等比放大，比例超了直接说清楚（不替用户裁）。
 */
function inputLimits(spec: VideoModelSpec): ImageLimits | undefined {
  if (spec.family === 'seedance') return { minShortSide: 320, ratio: [0.4, 2.5], vendor: '豆包 Seedance' }
  if (spec.family === 'hailuo') return { minShortSide: 320, ratio: [0.4, 2.5], vendor: 'MiniMax 海螺' }
  if (spec.family === 'hailuo-v2') return { minShortSide: 256, ratio: [0.4, 2.5], vendor: 'MiniMax H3' }
  if (spec.family === 'dashscope-wan3') return { minShortSide: 240, ratio: [1 / 8, 8], vendor: '万相 3.0' }
  return undefined
}

async function prepareInputs(request: VideoGenRequest, spec: VideoModelSpec): Promise<PreparedInputs> {
  const out: PreparedInputs = { refs: [] }
  const limits = inputLimits(spec)
  if (request.mode === 'i2v' || request.mode === 'flf2v') {
    out.first = await imageToDataUri(request.firstFrame ?? '', { label: '首帧图', limits })
  }
  if (request.mode === 'flf2v') {
    out.last = await imageToDataUri(request.lastFrame ?? '', { label: '尾帧图', limits })
  }
  if (request.mode === 'r2v') {
    const paths = (request.referenceImages ?? []).map((item) => item.trim()).filter(Boolean).slice(0, spec.maxRefImages)
    for (const [index, path] of paths.entries()) {
      out.refs.push(await imageToDataUri(path, { label: `第 ${index + 1} 张参考图`, limits }))
    }
  }
  return out
}

function validate(request: VideoGenRequest, spec: VideoModelSpec): string | null {
  if (!spec.modes.includes(request.mode)) {
    return `「${request.modelId}」不支持${VIDEO_MODE_LABELS[request.mode]}，它能做：${spec.modes.map((mode) => VIDEO_MODE_LABELS[mode]).join('、')}`
  }
  const prompt = request.prompt.trim()
  // 图生视频的提示词在千问 / MiniMax 海螺是可选的；文生、参考生必须写；MiniMax H3 每种玩法都必须写
  if (!prompt && (request.mode === 't2v' || request.mode === 'r2v')) return '先写提示词（要生成什么画面、怎么动）'
  if (!prompt && spec.needsPrompt) return `「${request.modelId}」每种玩法都要写提示词（图生视频也要写画面怎么动）`
  if ((request.mode === 'i2v' || request.mode === 'flf2v') && !request.firstFrame?.trim()) return '图生视频要先选一张首帧图'
  if (request.mode === 'flf2v' && !request.lastFrame?.trim()) return '首尾帧要再选一张尾帧图'
  if (request.mode === 'r2v' && !(request.referenceImages ?? []).some((item) => item.trim())) return '参考图生视频至少要一张参考图'
  return null
}

/** 分辨率夹到这个模型这个模式能收的档位（大小写不敏感地认，再按规格的写法发） */
function pickResolution(spec: VideoModelSpec, request: VideoGenRequest): string {
  const options = videoResolutionsFor(spec, request.mode)
  const wanted = (request.resolution ?? '').trim().toLowerCase()
  return options.find((item) => item.toLowerCase() === wanted) ?? spec.defaultResolution
}

function pickRatio(spec: VideoModelSpec, request: VideoGenRequest): string | undefined {
  const withImage = request.mode === 'i2v' || request.mode === 'flf2v'
  if (!spec.ratios.length) return undefined
  if (withImage && !spec.ratioWithImage) return undefined
  const wanted = (request.aspectRatio ?? '').trim()
  if (wanted && spec.ratios.includes(wanted)) return wanted
  /**
   * 图生视频没指定比例就跟随原图：有 adaptive 的发 adaptive；没有的（Seedance 1.0 Pro 系）干脆不发，让厂商按首帧定 ——
   * 原来退到 16:9，竖图首帧会被居中裁成横屏（《视频生成教程》「图片裁剪规则」）。
   */
  if (withImage) return spec.ratios.includes('adaptive') ? 'adaptive' : undefined
  return spec.ratios.find((item) => item !== 'adaptive') ?? undefined
}

/**
 * 查询请求本身被拒（HTTP 4xx，429 除外）：任务查不到了（豆包只留 7 天、千问 24 小时）、Key 换了、参数错 ——
 * 再轮询也只会一直显示「生成中」直到 40 分钟总超时。立刻报出来；429 / 5xx 是临时的，接着等。
 */
function pollRejected(query: { ok: boolean; status: number }): boolean {
  return !query.ok && query.status >= 400 && query.status < 500 && query.status !== 429
}

function seedOf(request: VideoGenRequest): number | undefined {
  const value = Number(request.seed)
  return Number.isFinite(value) && value >= 0 ? Math.round(value) : undefined
}

// ─────────────────────────────── 千问（万相 / HappyHorse） ───────────────────────────────

type VendorCtx = {
  fields: Record<string, string>
  spec: VideoModelSpec
  request: VideoGenRequest | VideoGenResumeRequest
  emit: Emit
  signal: AbortSignal
}

type PollOutcome =
  | { ok: true; url: string; durationSec?: number; width?: number; height?: number; actualPrompt?: string }
  | { ok: false; message: string; hint?: string }

/** 域名根，后面拼 `/api/v1/…`（见 qwenDashScopeRoot 的说明） */
function dashscopeBase(fields: Record<string, string>): string {
  return qwenDashScopeRoot(fields.region || 'beijing', fields.workspaceId || '').replace(/\/+$/, '')
}

async function dashscopeCreate(
  ctx: VendorCtx,
  request: VideoGenRequest,
  inputs: PreparedInputs
): Promise<{ ok: true; taskId: string } | { ok: false; message: string; hint?: string }> {
  const { fields, spec, signal } = ctx
  const apiKey = fields.apiKey?.trim()
  if (!apiKey) return { ok: false, message: '千问还没填 DashScope API Key', hint: '去「API 配置 → 通义千问」填 API Key' }
  const resolution = pickResolution(spec, request)
  const duration = clampVideoDuration(spec, resolution, request.durationSec)
  const ratio = pickRatio(spec, request)
  const media: Array<{ type: string; url: string }> = []
  if (inputs.first) media.push({ type: 'first_frame', url: inputs.first })
  if (inputs.last) media.push({ type: 'last_frame', url: inputs.last })
  for (const url of inputs.refs) media.push({ type: 'reference_image', url })
  const input: Record<string, unknown> = {}
  let prompt = request.prompt.trim()
  /**
   * 参考图在提示词里怎么指代，两家写法不同：万相是「图1、图2」，HappyHorse 是「[Image 1]」（《HappyHorse-参考生视频》）。
   * 界面和 AI 工具统一教的是「图1」，发给 HappyHorse 前换成它认的写法，否则参考图和文字对不上。
   */
  if (spec.family === 'dashscope-happyhorse' && request.mode === 'r2v') prompt = prompt.replace(/图\s*(\d+)/g, '[Image $1]')
  // 万相 3.0 的提示词上限 20000 字（超出官方自动截断），别家 5000
  if (prompt) input.prompt = prompt.slice(0, spec.family === 'dashscope-wan3' ? 20000 : 5000)
  // 反向提示词只有万相 2.7 收（万相 3.0 的参数表里没有）
  if (spec.family === 'dashscope-wan27' && request.negative?.trim()) input.negative_prompt = request.negative.trim().slice(0, 500)
  if (media.length) input.media = media
  const parameters: Record<string, unknown> = {
    resolution,
    duration,
    // HappyHorse 官方默认带「Happy Horse」水印，万相默认不带；统一显式关掉
    watermark: false
  }
  if (ratio) parameters.ratio = ratio
  // 万相 3.0 的声音官方默认是开的（开不开同价）：按界面 / AI 工具的开关显式发，默认无声
  if (spec.family === 'dashscope-wan3') parameters.audio = request.withAudio === true
  const seed = seedOf(request)
  if (seed !== undefined) parameters.seed = seed
  const response = await httpLogged(
    'videoGen:qwen-create',
    `${dashscopeBase(fields)}/api/v1/services/aigc/video-generation/video-synthesis`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'X-DashScope-Async': 'enable' },
      body: JSON.stringify({ model: request.modelId, input, parameters }),
      timeoutMs: 120_000,
      signal
    },
    { slowMs: 30_000, data: { model: request.modelId, mode: request.mode, resolution, duration, ratio, 图片: media.length } }
  )
  if (response.networkError) return { ok: false, message: `千问生视频提交网络失败：${response.networkError}` }
  if (!response.ok) return { ok: false, message: `千问生视频提交失败 ${response.status}：${vendorError(response.json, response.text)}` }
  const taskId = (response.json as { output?: { task_id?: string } } | null)?.output?.task_id ?? ''
  if (!taskId) return { ok: false, message: `千问没有返回 task_id：${brief(response.text)}` }
  return { ok: true, taskId }
}

async function dashscopePoll(ctx: VendorCtx, taskId: string, started: number): Promise<PollOutcome> {
  const { fields, spec, emit, signal } = ctx
  const apiKey = fields.apiKey?.trim() ?? ''
  const expected = EXPECTED_SEC[spec.family]
  while (Date.now() - started < POLL_TIMEOUT_MS) {
    if (!(await waitFor(POLL_INTERVAL_MS[spec.family], signal))) return { ok: false, message: '已取消' }
    const elapsed = (Date.now() - started) / 1000
    const query = await httpLogged(
      'videoGen:qwen-query',
      `${dashscopeBase(fields)}/api/v1/tasks/${encodeURIComponent(taskId)}`,
      { headers: { Authorization: `Bearer ${apiKey}` }, timeoutMs: 60_000, signal },
      { slowMs: 30_000, data: { taskId } }
    )
    if (query.networkError) continue
    if (pollRejected(query)) {
      return {
        ok: false,
        message: `查询千问生视频任务失败 ${query.status}：${vendorError(query.json, query.text)}`,
        hint: query.status === 401 || query.status === 403 ? 'API Key 不对，或换了地域 / 账号（任务只能用创建它的 Key 查）' : undefined
      }
    }
    if (!query.ok) continue
    const output = (query.json as {
      output?: { task_status?: string; video_url?: string; orig_prompt?: string; actual_prompt?: string; code?: string; message?: string }
      usage?: { output_video_duration?: number; duration?: number }
    } | null) ?? {}
    const status = output.output?.task_status ?? ''
    if (status === 'PENDING') {
      emit('queued', 0.08, `排队中…（已等 ${Math.round(elapsed)} 秒）`, taskId)
      continue
    }
    if (status === 'RUNNING' || !status) {
      emit('running', Math.min(0.9, 0.1 + (0.8 * elapsed) / expected), `生成中…（已等 ${Math.round(elapsed)} 秒）`, taskId)
      continue
    }
    if (status === 'SUCCEEDED') {
      const url = output.output?.video_url ?? ''
      if (!url) return { ok: false, message: `任务成功但没有视频链接：${brief(query.text)}` }
      return {
        ok: true,
        url,
        durationSec: Number(output.usage?.output_video_duration ?? output.usage?.duration) || undefined,
        actualPrompt: output.output?.actual_prompt
      }
    }
    if (status === 'UNKNOWN') return { ok: false, message: '任务不存在或已过期（千问只保留 24 小时）' }
    return {
      ok: false,
      message: `千问生视频 ${status}：${vendorError(query.json, query.text)}`,
      hint: /DataInspectionFailed|IPInfringementSuspect/i.test(query.text) ? '提示词或参考图没过内容审核，换个说法或换张图' : undefined
    }
  }
  return { ok: false, message: '等了 40 分钟还没出片，先停止轮询（任务在厂商那边可能还在跑，稍后用「接着取」再试）' }
}

// ─────────────────────────────── 豆包 Seedance ───────────────────────────────

function arkBase(fields: Record<string, string>): string {
  return (fields.baseUrl || 'https://ark.cn-beijing.volces.com/api/v3').replace(/\/+$/, '')
}

async function seedanceCreate(
  ctx: VendorCtx,
  request: VideoGenRequest,
  inputs: PreparedInputs
): Promise<{ ok: true; taskId: string } | { ok: false; message: string; hint?: string }> {
  const { fields, spec, signal } = ctx
  const apiKey = fields.apiKey?.trim()
  if (!apiKey) return { ok: false, message: '豆包还没填方舟 API Key', hint: '去「API 配置 → 豆包 / 方舟」填方舟 API Key，并在方舟控制台开通 Seedance' }
  const resolution = pickResolution(spec, request)
  const duration = clampVideoDuration(spec, resolution, request.durationSec)
  const ratio = pickRatio(spec, request)
  const content: Array<Record<string, unknown>> = []
  let prompt = request.prompt.trim()
  /**
   * Seedance 2.5 的提示词用「@图片1」指代参考图（《Seedance 2.5 教程》「提示词规则」）。
   * 界面和 AI 工具统一教的是「图1」，发给 2.5 之前换成它认的写法（「图片1」「@图1」也一起认）。
   */
  if (request.mode === 'r2v' && /^doubao-seedance-2-5-/i.test(request.modelId)) {
    prompt = prompt.replace(/@?图(?:片)?\s*(\d+)/g, '@图片$1')
  }
  if (prompt) content.push({ type: 'text', text: prompt })
  if (inputs.first) content.push({ type: 'image_url', image_url: { url: inputs.first }, role: 'first_frame' })
  if (inputs.last) content.push({ type: 'image_url', image_url: { url: inputs.last }, role: 'last_frame' })
  for (const url of inputs.refs) content.push({ type: 'image_url', image_url: { url }, role: 'reference_image' })
  const body: Record<string, unknown> = {
    model: request.modelId,
    content,
    resolution,
    duration,
    watermark: false
  }
  if (ratio) body.ratio = ratio
  if (spec.audio === 'switch') body.generate_audio = request.withAudio === true
  const seed = seedOf(request)
  if (seed !== undefined) body.seed = seed
  const response = await httpLogged(
    'videoGen:seedance-create',
    `${arkBase(fields)}/contents/generations/tasks`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      timeoutMs: 120_000,
      signal
    },
    {
      slowMs: 30_000,
      data: { model: request.modelId, mode: request.mode, resolution, duration, ratio, 有声: body.generate_audio, 图片: content.length - 1 }
    }
  )
  if (response.networkError) return { ok: false, message: `Seedance 提交网络失败：${response.networkError}` }
  const taskId = (response.json as { id?: string } | null)?.id ?? ''
  if (!response.ok || !taskId) {
    const error = vendorError(response.json, response.text)
    return {
      ok: false,
      message: `Seedance 提交失败 ${response.status}：${error}`,
      hint: /ModelNotOpen/i.test(error)
        ? `这个模型还没在方舟控制台「开通管理」里开通${/seedance-2-5/i.test(request.modelId) ? '（Seedance 2.5 开通要账户余额 ≥200 元，或先买 2.5 资源包）' : ''}`
        : /Sensitive|face|人脸|real/i.test(error) && /seedance-2/.test(request.modelId)
          ? 'Seedance 2.0 / 2.5 不收含真人人脸的参考图，换成 AI 生成的人物形象'
          : undefined
    }
  }
  /**
   * 排队中的任务可以真取消（DELETE），取消按钮按下时顺手发一下。
   * 《视频生成教程》：DELETE 对排队中的任务是「取消」，对别的状态是「删除任务记录」——
   * 生成中的任务删了记录也照跑照收费，之后连「接着取」都取不回来。所以只在最近一次查到的状态是 queued
   * （或还没来得及查，刚提交）时才发；生成中只停止本地轮询，厂商那边的结果留着能接着取。
   */
  const requestId = (request as VideoGenRequest).requestId
  if (requestId) {
    cancelHooks.set(requestId, async () => {
      const last = seedanceLastStatus.get(taskId) ?? 'queued'
      seedanceLastStatus.delete(taskId)
      if (last !== 'queued') {
        mainLog('videoGen', 'info', 'Seedance 任务已在生成，只停止本地轮询，不删厂商的任务记录', { taskId, 状态: last })
        return
      }
      await httpLogged(
        'videoGen:seedance-cancel',
        `${arkBase(fields)}/contents/generations/tasks/${encodeURIComponent(taskId)}`,
        { method: 'DELETE', headers: { Authorization: `Bearer ${apiKey}` }, timeoutMs: 30_000 },
        { data: { taskId } }
      )
    })
  }
  return { ok: true, taskId }
}

/** Seedance 每个任务最近一次查到的状态（取消时决定发不发 DELETE） */
const seedanceLastStatus = new Map<string, string>()

async function seedancePoll(ctx: VendorCtx, taskId: string, started: number): Promise<PollOutcome> {
  const { fields, spec, emit, signal } = ctx
  const apiKey = fields.apiKey?.trim() ?? ''
  const expected = EXPECTED_SEC[spec.family]
  while (Date.now() - started < POLL_TIMEOUT_MS) {
    if (!(await waitFor(POLL_INTERVAL_MS[spec.family], signal))) return { ok: false, message: '已取消' }
    const elapsed = (Date.now() - started) / 1000
    const query = await httpLogged(
      'videoGen:seedance-query',
      `${arkBase(fields)}/contents/generations/tasks/${encodeURIComponent(taskId)}`,
      { headers: { Authorization: `Bearer ${apiKey}` }, timeoutMs: 60_000, signal },
      { slowMs: 30_000, data: { taskId } }
    )
    if (query.networkError) continue
    if (pollRejected(query)) {
      return {
        ok: false,
        message: `查询 Seedance 任务失败 ${query.status}：${vendorError(query.json, query.text)}`,
        hint:
          query.status === 404
            ? '任务不存在：方舟只保留 7 天内的任务记录，或者它已经被取消删除了'
            : query.status === 401 || query.status === 403
              ? '方舟 API Key 不对，或换了账号（任务只能用创建它的 Key 查）'
              : undefined
      }
    }
    if (!query.ok) continue
    const json = (query.json ?? {}) as {
      status?: string
      content?: { video_url?: string }
      duration?: number
      resolution?: string
      ratio?: string
      error?: { code?: string; message?: string }
    }
    const status = (json.status ?? '').toLowerCase()
    // 记下最近一次状态：取消时只有排队中（queued）才发 DELETE（见 seedanceCreate 的取消钩子）
    seedanceLastStatus.set(taskId, status)
    if (status === 'queued') {
      emit('queued', 0.08, `排队中…（已等 ${Math.round(elapsed)} 秒）`, taskId)
      continue
    }
    if (status === 'running') {
      emit('running', Math.min(0.9, 0.1 + (0.8 * elapsed) / expected), `生成中…（已等 ${Math.round(elapsed)} 秒）`, taskId)
      continue
    }
    if (!status) {
      // 200 但没有 status：不是文档里的任何一种（queued / running / succeeded / failed / expired），别当成「生成中」死等
      return { ok: false, message: `Seedance 查询结果看不懂：${brief(query.text)}` }
    }
    // 到终态了：取消钩子用不上这条状态了
    seedanceLastStatus.delete(taskId)
    if (status === 'succeeded') {
      const url = json.content?.video_url ?? ''
      if (!url) return { ok: false, message: `任务成功但没有视频链接：${brief(query.text)}` }
      return { ok: true, url, durationSec: Number(json.duration) || undefined }
    }
    if (status === 'expired') return { ok: false, message: 'Seedance 任务超时被终止（expired）' }
    if (status === 'cancelled' || status === 'canceled') return { ok: false, message: '任务已取消' }
    const error = vendorError(query.json, query.text)
    return {
      ok: false,
      message: `Seedance 生视频失败：${error}`,
      hint: /Sensitive|face|人脸/i.test(error) ? '参考图 / 提示词没过审核（Seedance 2.0 / 2.5 不收真人人脸的参考图）' : undefined
    }
  }
  return { ok: false, message: '等了 40 分钟还没出片，先停止轮询（任务在厂商那边可能还在跑，稍后用「接着取」再试）' }
}

// ─────────────────────────────── MiniMax 海螺 ───────────────────────────────

function minimaxBase(fields: Record<string, string>): string {
  return (fields.openaiBaseUrl || 'https://api.minimaxi.com/v1').replace(/\/+$/, '')
}

function minimaxKey(fields: Record<string, string>): string {
  return (fields.apiKey || fields.tokenPlanKey || '').trim()
}

async function hailuoCreate(
  ctx: VendorCtx,
  request: VideoGenRequest,
  inputs: PreparedInputs
): Promise<{ ok: true; taskId: string } | { ok: false; message: string; hint?: string }> {
  const { fields, spec, signal } = ctx
  const apiKey = minimaxKey(fields)
  if (!apiKey) return { ok: false, message: 'MiniMax 还没填 API Key', hint: '去「API 配置 → MiniMax」填 API Key' }
  const isSubject = request.modelId.toLowerCase() === 's2v-01'
  const body: Record<string, unknown> = { model: request.modelId, aigc_watermark: false }
  if (request.prompt.trim()) body.prompt = request.prompt.trim().slice(0, 2000)
  if (!isSubject) {
    const resolution = pickResolution(spec, request)
    body.resolution = resolution
    body.duration = clampVideoDuration(spec, resolution, request.durationSec)
  }
  if (inputs.first) body.first_frame_image = inputs.first
  if (inputs.last) body.last_frame_image = inputs.last
  // 主体参考：image 是字符串数组（和图生图的 image_file 不一样）
  if (isSubject && inputs.refs[0]) body.subject_reference = [{ type: 'character', image: [inputs.refs[0]] }]
  const response = await httpLogged(
    'videoGen:hailuo-create',
    `${minimaxBase(fields)}/video_generation`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      timeoutMs: 120_000,
      signal
    },
    { slowMs: 30_000, data: { model: request.modelId, mode: request.mode, resolution: body.resolution, duration: body.duration } }
  )
  if (response.networkError) return { ok: false, message: `海螺提交网络失败：${response.networkError}` }
  const code = Number((response.json as { base_resp?: { status_code?: number } } | null)?.base_resp?.status_code ?? (response.ok ? 0 : -1))
  const taskId = rawId(response.text, 'task_id')
  if (!response.ok || code !== 0 || !taskId) {
    return {
      ok: false,
      message: `海螺提交失败 ${response.status}：${vendorError(response.json, response.text)}`,
      hint: code === 1026 ? '提示词或首帧涉敏，换个说法 / 换张图' : code === 1008 ? '账户余额不足' : code === 1002 ? '触发限流（视频 RPM 很低），稍等再试' : undefined
    }
  }
  return { ok: true, taskId }
}

async function hailuoPoll(ctx: VendorCtx, taskId: string, started: number): Promise<PollOutcome> {
  const { fields, spec, emit, signal } = ctx
  const apiKey = minimaxKey(fields)
  const base = minimaxBase(fields)
  const expected = EXPECTED_SEC[spec.family]
  while (Date.now() - started < POLL_TIMEOUT_MS) {
    if (!(await waitFor(POLL_INTERVAL_MS[spec.family], signal))) return { ok: false, message: '已取消' }
    const elapsed = (Date.now() - started) / 1000
    const query = await httpLogged(
      'videoGen:hailuo-query',
      `${base}/query/video_generation?task_id=${encodeURIComponent(taskId)}`,
      { headers: { Authorization: `Bearer ${apiKey}` }, timeoutMs: 60_000, signal },
      { slowMs: 30_000, data: { taskId } }
    )
    if (query.networkError) continue
    if (pollRejected(query)) {
      return { ok: false, message: `查询海螺任务失败 ${query.status}：${vendorError(query.json, query.text)}` }
    }
    if (!query.ok) continue
    const json = (query.json ?? {}) as {
      status?: string
      video_width?: number
      video_height?: number
      base_resp?: { status_code?: number }
    }
    const status = (json.status ?? '').toLowerCase()
    /**
     * 《查询视频生成任务状态》：业务错误在 base_resp（1002 限流、1004 鉴权、1026 / 1027 涉敏…），HTTP 照样 200。
     * 原来只看 status、没有 status 就当「生成中」，Key 失效时会一直转到 40 分钟总超时。限流接着等，别的立刻报。
     */
    const bizCode = Number(json.base_resp?.status_code ?? 0)
    if (bizCode === 1002) continue
    if (bizCode !== 0 && !status) {
      return {
        ok: false,
        message: `查询海螺任务失败：${vendorError(query.json, query.text)}`,
        hint: bizCode === 1004 ? 'MiniMax API Key 不对，或换了 Key（任务只能用创建它的 Key 查）' : undefined
      }
    }
    if (status === 'preparing' || status === 'queueing') {
      emit('queued', 0.08, `排队中…（已等 ${Math.round(elapsed)} 秒）`, taskId)
      continue
    }
    if (status === 'processing') {
      emit('running', Math.min(0.9, 0.1 + (0.8 * elapsed) / expected), `生成中…（已等 ${Math.round(elapsed)} 秒）`, taskId)
      continue
    }
    if (!status) return { ok: false, message: `海螺查询结果看不懂：${brief(query.text)}` }
    if (status === 'success') {
      const fileId = rawId(query.text, 'file_id')
      if (!fileId) return { ok: false, message: `任务成功但没有 file_id：${brief(query.text)}` }
      const retrieve = await httpLogged(
        'videoGen:hailuo-retrieve',
        `${base}/files/retrieve?file_id=${encodeURIComponent(fileId)}`,
        { headers: { Authorization: `Bearer ${apiKey}` }, timeoutMs: 60_000, signal },
        { slowMs: 30_000, data: { fileId } }
      )
      const url = (retrieve.json as { file?: { download_url?: string } } | null)?.file?.download_url ?? ''
      if (!url) return { ok: false, message: `取下载地址失败：${vendorError(retrieve.json, retrieve.text)}` }
      return { ok: true, url, width: Number(json.video_width) || undefined, height: Number(json.video_height) || undefined }
    }
    return {
      ok: false,
      message: `海螺生视频失败：${vendorError(query.json, query.text)}`,
      hint: /1027/.test(query.text) ? '生成的视频没过内容审核，换个说法再试' : undefined
    }
  }
  return { ok: false, message: '等了 40 分钟还没出片，先停止轮询（任务在厂商那边可能还在跑，稍后用「接着取」再试）' }
}

// ─────────────────────────────── MiniMax H3（V2 接口） ───────────────────────────────

/** V2 接口挂在域名根下：配置里的地址是 OpenAI 兼容那套 `…/v1`，去掉再拼 `/v2/…`（两个域名都实测能通） */
function minimaxRoot(fields: Record<string, string>): string {
  return minimaxBase(fields).replace(/\/v1$/i, '')
}

/** V2 的错误是 OpenAI 风格：`{ type:'error', error:{ type, message:'… (1004)', http_code } }`，内部错误码在 message 末尾括号里 */
function minimaxV2Code(json: unknown): number {
  const message = (json as { error?: { message?: string } } | null)?.error?.message ?? ''
  const match = /\((\d{4})\)\s*$/.exec(message)
  return match ? Number(match[1]) : 0
}

function minimaxV2Hint(status: number, code: number): string | undefined {
  if (status === 401 || code === 1004 || code === 2049) return 'MiniMax API Key 不对，去「API 配置 → MiniMax」检查（任务只能用创建它的 Key 查）'
  if (status === 402 || code === 1008) return '余额不足：H3 要在 MiniMax 开放平台按量购买'
  if (status === 422 || code === 1026 || code === 1027) return '提示词或输入图被判定涉敏，换个说法 / 换张图'
  if (status === 429 || code === 1002) return '触发限流，稍等再试'
  if (status === 400 || code === 2013) return '参数不合法：检查时长、分辨率、比例和图片尺寸（图片宽高 256–5760、宽高比 0.4–2.5）'
  return undefined
}

async function hailuoV2Create(
  ctx: VendorCtx,
  request: VideoGenRequest,
  inputs: PreparedInputs
): Promise<{ ok: true; taskId: string } | { ok: false; message: string; hint?: string }> {
  const { fields, spec, signal } = ctx
  const apiKey = minimaxKey(fields)
  if (!apiKey) return { ok: false, message: 'MiniMax 还没填 API Key', hint: '去「API 配置 → MiniMax」填 API Key' }
  const resolution = pickResolution(spec, request)
  const duration = clampVideoDuration(spec, resolution, request.durationSec)
  // 文生视频一定拿到具体比例（H3_RATIOS 里没有 adaptive）；图生由首帧决定，pickRatio 不给
  const ratio = pickRatio(spec, request)
  // text 每次都必须有一项且非空（validate 已经拦过空提示词），单个最多 7000 字
  const content: Array<Record<string, unknown>> = [{ type: 'text', text: request.prompt.trim().slice(0, 7000) }]
  if (inputs.first) content.push({ type: 'image_url', image_url: { url: inputs.first }, role: 'first_frame' })
  if (inputs.last) content.push({ type: 'image_url', image_url: { url: inputs.last }, role: 'last_frame' })
  for (const url of inputs.refs) content.push({ type: 'image_url', image_url: { url }, role: 'reference_image' })
  const body: Record<string, unknown> = {
    model: request.modelId,
    content,
    resolution,
    duration,
    aigc_watermark: false
  }
  if (ratio) body.ratio = ratio
  const response = await httpLogged(
    'videoGen:h3-create',
    `${minimaxRoot(fields)}/v2/video_generation`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      timeoutMs: 120_000,
      signal
    },
    { slowMs: 30_000, data: { model: request.modelId, mode: request.mode, resolution, duration, ratio, 图片: content.length - 1 } }
  )
  if (response.networkError) return { ok: false, message: `MiniMax H3 提交网络失败：${response.networkError}` }
  const taskId = rawId(response.text, 'task_id')
  if (!response.ok || !taskId) {
    return {
      ok: false,
      message: `MiniMax H3 提交失败 ${response.status}：${vendorError(response.json, response.text)}`,
      hint: minimaxV2Hint(response.status, minimaxV2Code(response.json))
    }
  }
  return { ok: true, taskId }
}

async function hailuoV2Poll(ctx: VendorCtx, taskId: string, started: number): Promise<PollOutcome> {
  const { fields, spec, emit, signal } = ctx
  const apiKey = minimaxKey(fields)
  const root = minimaxRoot(fields)
  const expected = EXPECTED_SEC[spec.family]
  while (Date.now() - started < POLL_TIMEOUT_MS) {
    if (!(await waitFor(POLL_INTERVAL_MS[spec.family], signal))) return { ok: false, message: '已取消' }
    const elapsed = (Date.now() - started) / 1000
    const query = await httpLogged(
      'videoGen:h3-query',
      `${root}/v2/query/video_generation/${encodeURIComponent(taskId)}`,
      { headers: { Authorization: `Bearer ${apiKey}` }, timeoutMs: 60_000, signal },
      { slowMs: 30_000, data: { taskId } }
    )
    if (query.networkError) continue
    if (pollRejected(query)) {
      const error = vendorError(query.json, query.text)
      return {
        ok: false,
        message: `查询 MiniMax H3 任务失败 ${query.status}：${error}`,
        hint: /invalid task_id/i.test(error)
          ? 'MiniMax 只能查最近 7 天的任务，或者这个任务不是用现在这个 Key 创建的'
          : minimaxV2Hint(query.status, minimaxV2Code(query.json))
      }
    }
    if (!query.ok) continue
    const task = ((query.json ?? {}) as {
      task?: {
        status?: string
        content?: { url?: string }
        duration?: number
        error?: { code?: string; message?: string }
      }
    }).task
    const status = (task?.status ?? '').toLowerCase()
    if (status === 'queued') {
      emit('queued', 0.08, `排队中…（已等 ${Math.round(elapsed)} 秒）`, taskId)
      continue
    }
    if (status === 'running') {
      emit('running', Math.min(0.9, 0.1 + (0.8 * elapsed) / expected), `生成中…（已等 ${Math.round(elapsed)} 秒）`, taskId)
      continue
    }
    // 200 但没有 status：不是文档里的任何一种，别当成「生成中」死等到总超时
    if (!status) return { ok: false, message: `MiniMax H3 查询结果看不懂：${brief(query.text)}` }
    if (status === 'succeeded') {
      // 下载链接有时效，过期了重新查询会给新的（所以「接着取」在 7 天内都能用）
      const url = task?.content?.url ?? ''
      if (!url) return { ok: false, message: `任务成功但没有视频链接：${brief(query.text)}` }
      return { ok: true, url, durationSec: Number(task?.duration) || undefined }
    }
    if (status === 'cancelled' || status === 'canceled') return { ok: false, message: '任务已取消' }
    const error = task?.error ? `${task.error.code ?? ''} ${task.error.message ?? ''}`.trim() : ''
    return {
      ok: false,
      message: `MiniMax H3 生视频失败：${error || vendorError(query.json, query.text)}`,
      hint: /1026|1027|sensitive/i.test(error) ? '提示词或输入图没过内容审核，换个说法 / 换张图' : undefined
    }
  }
  return { ok: false, message: '等了 40 分钟还没出片，先停止轮询（任务在厂商那边可能还在跑，稍后用「接着取」再试）' }
}

// ─────────────────────────────── 入口 ───────────────────────────────

/** 按接口形状分派：提交 */
function createFor(
  ctx: VendorCtx,
  request: VideoGenRequest,
  inputs: PreparedInputs
): Promise<{ ok: true; taskId: string } | { ok: false; message: string; hint?: string }> {
  switch (ctx.spec.family) {
    case 'seedance':
      return seedanceCreate(ctx, request, inputs)
    case 'hailuo':
      return hailuoCreate(ctx, request, inputs)
    case 'hailuo-v2':
      return hailuoV2Create(ctx, request, inputs)
    default:
      // dashscope-wan27 / dashscope-wan3 / dashscope-happyhorse
      return dashscopeCreate(ctx, request, inputs)
  }
}

/** 按接口形状分派：轮询 */
function pollFor(ctx: VendorCtx, taskId: string, started: number): Promise<PollOutcome> {
  switch (ctx.spec.family) {
    case 'seedance':
      return seedancePoll(ctx, taskId, started)
    case 'hailuo':
      return hailuoPoll(ctx, taskId, started)
    case 'hailuo-v2':
      return hailuoV2Poll(ctx, taskId, started)
    default:
      return dashscopePoll(ctx, taskId, started)
  }
}

function emitter(requestId: string, started: number, onProgress?: (progress: VideoGenProgress) => void): Emit {
  return (phase, ratio, label, vendorTaskId) => {
    onProgress?.({
      requestId,
      phase,
      ratio: Math.max(0, Math.min(1, ratio)),
      label,
      vendorTaskId,
      elapsedSec: Math.round((Date.now() - started) / 1000)
    })
  }
}

async function pollAndDownload(
  ctx: VendorCtx,
  taskId: string,
  started: number
): Promise<VideoGenResult> {
  const { request, emit, signal } = ctx
  const outcome = await pollFor(ctx, taskId, started)
  if (!outcome.ok) {
    return fail(request, outcome.message, { hint: outcome.hint, vendorTaskId: taskId, cancelled: signal.aborted || undefined })
  }
  emit('download', 0.93, '下载视频…', taskId)
  const saved = await downloadResult(outcome.url, {
    cat: `videoGen:${request.providerId}-download`,
    prefix: `video-${request.providerId}`,
    fallbackExt: '.mp4',
    timeoutMs: 900_000,
    data: { model: request.modelId, taskId }
  })
  if (!saved.ok) {
    return fail(request, `视频生成好了，但下载失败：${saved.message}`, {
      hint: '结果链接很快就过期（MiniMax 海螺只有 1 小时，别家 24 小时），尽快用「接着取」重下',
      vendorTaskId: taskId
    })
  }
  emit('done', 1, '完成', taskId)
  mainCount(`videoGen.${request.providerId}.ok`)
  mainLog('videoGen', 'info', '生视频完成', {
    provider: request.providerId,
    model: request.modelId,
    taskId,
    字节: saved.bytes,
    耗时秒: Math.round((Date.now() - started) / 1000)
  })
  return {
    ok: true,
    path: saved.path,
    message: `已用 ${request.modelId} 生成视频`,
    providerId: request.providerId,
    modelId: request.modelId,
    vendorTaskId: taskId,
    durationSec: outcome.durationSec,
    width: outcome.width,
    height: outcome.height,
    actualPrompt: outcome.actualPrompt
  }
}

async function contextFor(
  request: { providerId: ApiProviderId; modelId: string; requestId: string },
  onProgress?: (progress: VideoGenProgress) => void
): Promise<{ ok: true; ctx: Omit<VendorCtx, 'request'>; started: number; controller: AbortController } | { ok: false; result: VideoGenResult }> {
  const spec = videoModelSpec(request.providerId, request.modelId)
  if (!spec) {
    mainCount('videoGen.unsupportedModel')
    return {
      ok: false,
      result: fail(request, `「${request.modelId || '(没选模型)'}」还不能生视频`, {
        hint:
          '能用的：千问万相 3.0 / 3.0 Prime、万相 2.7（文生 / 图生 / 参考生）与 HappyHorse，豆包 Seedance 2.5 / 2.0 / 1.5 / 1.0，' +
          'MiniMax H3 / H3 Max、海螺 2.3 / 02 与 S2V-01；本机显卡：Wan2.2 5B（含 Turbo）、Wan2.2 A14B、Wan2.1 1.3B / VACE 1.3B / 14B、HunyuanVideo 1.5 480P'
      })
    }
  }
  const settings = await loadApiSettings()
  const fields = settings.providers[request.providerId]?.fields ?? {}
  const started = Date.now()
  const controller = new AbortController()
  if (request.requestId) jobs.set(request.requestId, controller)
  return {
    ok: true,
    ctx: { fields, spec, emit: emitter(request.requestId, started, onProgress), signal: controller.signal },
    started,
    controller
  }
}

export async function generateVideo(
  request: VideoGenRequest,
  onProgress?: (progress: VideoGenProgress) => void
): Promise<VideoGenResult> {
  const requestId = String(request.requestId ?? '').trim()
  mainLog('videoGen', 'info', '收到生视频请求', {
    requestId,
    provider: request.providerId,
    model: request.modelId,
    mode: request.mode,
    时长: request.durationSec,
    分辨率: request.resolution,
    比例: request.aspectRatio,
    有首帧: Boolean(request.firstFrame),
    有尾帧: Boolean(request.lastFrame),
    参考图: request.referenceImages?.length ?? 0,
    提示词长度: request.prompt?.length ?? 0
  })
  const prepared = await contextFor({ ...request, requestId }, onProgress)
  if (!prepared.ok) return prepared.result
  const ctx: VendorCtx = { ...prepared.ctx, request }
  try {
    const invalid = validate({ ...request, prompt: request.prompt ?? '' }, ctx.spec)
    if (invalid) return fail(request, invalid)
    // 本机显卡（sd.cpp）：一次跑完，没有厂商任务可轮询
    if (ctx.spec.family === 'sdcpp') return await generateLocalVideo(request, (phase, ratio, label) => ctx.emit(phase, ratio, label), ctx.signal)
    ctx.emit('prepare', 0.02, '准备素材…')
    const inputs = await prepareInputs(request, ctx.spec)
    if (ctx.signal.aborted) return fail(request, '已取消', { cancelled: true })
    ctx.emit('submit', 0.05, '提交任务…')
    const created = await createFor(ctx, request, inputs)
    if (!created.ok) {
      mainCount(`videoGen.${request.providerId}.createFailed`)
      return fail(request, created.message, { hint: created.hint, cancelled: ctx.signal.aborted || undefined })
    }
    mainLog('videoGen', 'info', '生视频任务已创建，开始轮询', { requestId, taskId: created.taskId, model: request.modelId })
    ctx.emit('queued', 0.07, '已提交，排队中…', created.taskId)
    return await pollAndDownload(ctx, created.taskId, prepared.started)
  } catch (error) {
    if (ctx.signal.aborted) return fail(request, '已取消', { cancelled: true })
    mainCount('videoGen.threw')
    mainError('videoGen', '生视频异常', error, { provider: request.providerId, model: request.modelId })
    return fail(request, error instanceof Error ? error.message : '生视频失败')
  } finally {
    if (requestId) {
      jobs.delete(requestId)
      cancelHooks.delete(requestId)
    }
  }
}

/** 接着取一个已经创建过的任务（只轮询 + 下载，不重新提交、不重复收费） */
export async function resumeVideoGen(
  request: VideoGenResumeRequest,
  onProgress?: (progress: VideoGenProgress) => void
): Promise<VideoGenResult> {
  const requestId = String(request.requestId ?? '').trim()
  const taskId = String(request.vendorTaskId ?? '').trim()
  if (request.providerId === 'sd') return fail(request, '本机生成的视频没有厂商任务可以接着取，重新生成一次就行')
  if (!taskId) return fail(request, '没有厂商任务 id，接不上')
  mainLog('videoGen', 'info', '接着取生视频任务', { requestId, provider: request.providerId, model: request.modelId, taskId })
  const prepared = await contextFor({ ...request, requestId }, onProgress)
  if (!prepared.ok) return prepared.result
  const ctx: VendorCtx = { ...prepared.ctx, request }
  try {
    ctx.emit('queued', 0.07, '查询任务状态…', taskId)
    return await pollAndDownload(ctx, taskId, prepared.started)
  } catch (error) {
    if (ctx.signal.aborted) return fail(request, '已取消', { cancelled: true, vendorTaskId: taskId })
    mainError('videoGen', '接着取生视频异常', error, { provider: request.providerId, taskId })
    return fail(request, error instanceof Error ? error.message : '接着取失败', { vendorTaskId: taskId })
  } finally {
    if (requestId) jobs.delete(requestId)
  }
}
