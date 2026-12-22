import { qwenDashScopeRoot, type ApiProviderId } from '../shared/apiSettings'
import type { CanvasImageProgress, CanvasImageRequest, CanvasImageResult } from '../shared/canvasImage'
import { cloudImageSpec, fitImageSize, nearestRatio, type CloudImageFamily, type CloudImageSpec } from '../shared/cloudMedia'
import { loadApiSettings } from './apiSettingsStore'
import { brief, downloadResult, imageToDataUri, waitFor, writeBase64Result } from './cloudMedia'
import { mainCount, mainError, mainLog } from './fileLog'
import { httpLogged } from './runLog'

/**
 * 云端出图（canvas:generate 的 engine = 'cloud'）。
 *
 * 三家：千问 / 万相 / Z-Image / 可灵（百炼）、豆包 Seedream、MiniMax image-01。
 * 接口和参数照官方文档（库\模型api\Qwen API、Doubao API、MiniMax API；qwen-image-3.0、Seedream 5.0 pro / flash
 * 比本地文档新，照官网在线版），每个家族各写一段：
 * 各家「尺寸」的写法、上下限、默认张数都不一样（万相 n 默认 4、按张计费），共用一个参数映射迟早出错。
 *
 * 产物下到暂存目录（cloudMediaDir），再由 index.ts 的 adoptResultPaths 搬进工程缓存，和本地出图同一条路。
 */

type Progress = (progress: Omit<CanvasImageProgress, 'requestId'>) => void

type Generated = { urls: string[]; base64s: string[]; message?: string }

function failure(message: string, hint?: string): CanvasImageResult {
  return { ok: false, message, ...(hint ? { hint } : {}) }
}

/** 想要的张数：只有能一次出多张的家族才认 batchCount（万相 / 千问 2.0 / MiniMax / 可灵） */
function batchOf(request: CanvasImageRequest, max: number): number {
  const wanted = Math.round(Number(request.batchCount) || 1)
  return Math.min(max, Math.max(1, wanted))
}

function wantedSize(request: CanvasImageRequest): { width: number; height: number } {
  const width = Number(request.width) > 0 ? Number(request.width) : 1024
  const height = Number(request.height) > 0 ? Number(request.height) : 1024
  return { width, height }
}

/** 千问 max / plus / qwen-image 只能这 5 档 */
const QWEN_FIXED_SIZES: Array<{ ratio: string; size: string }> = [
  { ratio: '16:9', size: '1664*928' },
  { ratio: '4:3', size: '1472*1104' },
  { ratio: '1:1', size: '1328*1328' },
  { ratio: '3:4', size: '1104*1472' },
  { ratio: '9:16', size: '928*1664' }
]

/** 宽、高各自夹在 [min, max]（千问编辑 max / plus 的写法），保持比例 */
function clampEachSide(width: number, height: number, min: number, max: number, align = 16): { width: number; height: number } {
  let w = width
  let h = height
  const longSide = Math.max(w, h)
  if (longSide > max) {
    w = (w * max) / longSide
    h = (h * max) / longSide
  }
  const shortSide = Math.min(w, h)
  if (shortSide < min) {
    w = (w * min) / shortSide
    h = (h * min) / shortSide
  }
  const snap = (value: number): number => Math.min(max, Math.max(min, Math.round(value / align) * align))
  return { width: snap(w), height: snap(h) }
}

/** DashScope 新版 messages 协议的结果：遍历所有 choices × content（多张图的排法各模型不一样） */
function dashscopeImages(json: unknown): string[] {
  const choices = (json as { output?: { choices?: Array<{ message?: { content?: Array<{ image?: string }> } }> } } | null)
    ?.output?.choices
  const urls: string[] = []
  for (const choice of choices ?? []) {
    for (const part of choice.message?.content ?? []) {
      if (typeof part.image === 'string' && part.image) urls.push(part.image)
    }
  }
  return urls
}

function dashscopeError(json: unknown, text: string): string {
  const record = (json ?? {}) as { code?: string; message?: string; output?: { code?: string; message?: string } }
  const code = record.code || record.output?.code || ''
  const message = record.message || record.output?.message || brief(text)
  return code ? `${code}：${message}` : message
}

/** 千问 / 万相 / Z-Image 的 parameters（各家族不一样） */
function qwenParameters(
  family: CloudImageFamily,
  modelId: string,
  request: CanvasImageRequest,
  hasRefs: boolean
): Record<string, unknown> {
  const { width, height } = wantedSize(request)
  const params: Record<string, unknown> = {}
  const negative = request.negative?.trim()
  const seed = Number.isFinite(Number(request.seed)) && Number(request.seed) >= 0 ? Math.round(Number(request.seed)) : undefined
  if (family === 'qwen-image-free') {
    const size = fitImageSize(width, height, { minPixels: 512 * 512, maxPixels: 2048 * 2048, align: 16 })
    params.size = `${size.width}*${size.height}`
    params.n = batchOf(request, 6)
    params.prompt_extend = false
    params.watermark = false
    if (negative) params.negative_prompt = negative.slice(0, 500)
  } else if (family === 'qwen-image-fixed') {
    const ratio = nearestRatio(width, height, QWEN_FIXED_SIZES.map((item) => item.ratio))
    params.size = QWEN_FIXED_SIZES.find((item) => item.ratio === ratio)?.size ?? '1328*1328'
    params.n = 1
    params.prompt_extend = false
    params.watermark = false
    if (negative) params.negative_prompt = negative.slice(0, 500)
  } else if (family === 'qwen-image-edit') {
    // 老的 qwen-image-edit 不能指定尺寸 / 张数 / 改写
    if (modelId.trim().toLowerCase() !== 'qwen-image-edit') {
      const size = clampEachSide(width, height, 512, 2048)
      params.size = `${size.width}*${size.height}`
      params.n = batchOf(request, 6)
      params.prompt_extend = false
    }
    params.watermark = false
    if (negative) params.negative_prompt = negative.slice(0, 500)
  } else if (family === 'wan26-t2i') {
    const size = fitImageSize(width, height, { minPixels: 1280 * 1280 * 0.99, maxPixels: 1440 * 1440, maxAspect: 4, align: 16 })
    params.size = `${size.width}*${size.height}`
    // 万相 n 默认是 4、按张计费：一定显式传
    params.n = batchOf(request, 4)
    params.prompt_extend = false
    params.watermark = false
    if (negative) params.negative_prompt = negative.slice(0, 500)
  } else if (family === 'wan26-image') {
    const size = fitImageSize(width, height, { minPixels: 768 * 768, maxPixels: 2048 * 2048, maxAspect: 4, align: 16 })
    params.size = `${size.width}*${size.height}`
    params.n = batchOf(request, 4)
    params.prompt_extend = false
    params.watermark = false
    if (negative) params.negative_prompt = negative.slice(0, 500)
  } else if (family === 'wan27-image') {
    const pro = /pro/.test(modelId.toLowerCase())
    // 4K 只给 pro 的纯文生图；其余场景总像素上限 2048²
    const maxPixels = pro && !hasRefs ? 4096 * 4096 : 2048 * 2048
    const size = fitImageSize(width, height, { minPixels: 768 * 768, maxPixels, maxAspect: 8, align: 16 })
    params.size = `${size.width}*${size.height}`
    params.n = batchOf(request, 4)
    params.watermark = false
  } else if (family === 'z-image') {
    const size = fitImageSize(width, height, { minPixels: 512 * 512, maxPixels: 2048 * 2048, align: 16 })
    params.size = `${size.width}*${size.height}`
    // 默认 false：true 会改写提示词而且更贵
    params.prompt_extend = false
  }
  if (seed !== undefined && family !== 'kling-bailian') params.seed = seed
  return params
}

async function qwenImage(
  spec: CloudImageSpec,
  fields: Record<string, string>,
  modelId: string,
  request: CanvasImageRequest,
  refs: string[],
  emit: Progress,
  signal: AbortSignal
): Promise<Generated | { error: string; hint?: string }> {
  const apiKey = fields.apiKey?.trim()
  if (!apiKey) return { error: '千问还没填 DashScope API Key', hint: '去「API 配置 → 通义千问」填 API Key（地域要和 Key 一致）' }
  const base = qwenDashScopeRoot(fields.region || 'beijing', fields.workspaceId || '').replace(/\/+$/, '')
  const prompt = request.prompt.trim()
  const content: Array<Record<string, string>> = [...refs.map((image) => ({ image })), { text: prompt }]
  const body: Record<string, unknown> = {
    model: modelId,
    input: { messages: [{ role: 'user', content }] }
  }
  if (spec.family === 'kling-bailian') {
    const { width, height } = wantedSize(request)
    body.parameters = {
      n: batchOf(request, 9),
      aspect_ratio: nearestRatio(width, height, ['16:9', '9:16', '1:1']),
      resolution: Math.max(width, height) > 1400 ? '2k' : '1k',
      watermark: false
    }
  } else {
    body.parameters = qwenParameters(spec.family, modelId, request, refs.length > 0)
  }
  const headers: Record<string, string> = { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' }
  if (spec.family !== 'kling-bailian') {
    emit({ step: 0, totalSteps: 0, ratio: 0.15, label: `${modelId} 出图中…` })
    const response = await httpLogged(
      'cloudImage:qwen',
      `${base}/api/v1/services/aigc/multimodal-generation/generation`,
      { method: 'POST', headers, body: JSON.stringify(body), timeoutMs: 300_000, signal },
      { slowMs: 60_000, data: { model: modelId, 参考图: refs.length, 参数: body.parameters } }
    )
    if (response.networkError) return { error: `千问出图网络失败：${response.networkError}` }
    if (!response.ok) return { error: `千问出图失败 ${response.status}：${dashscopeError(response.json, response.text)}` }
    const urls = dashscopeImages(response.json)
    if (!urls.length) return { error: `千问没有返回图片：${dashscopeError(response.json, response.text)}` }
    return { urls, base64s: [] }
  }
  // 可灵（百炼）只有异步：创建 → 每 5 秒查一次
  emit({ step: 0, totalSteps: 0, ratio: 0.05, label: '可灵出图：提交任务…' })
  const create = await httpLogged(
    'cloudImage:kling-create',
    `${base}/api/v1/services/aigc/image-generation/generation`,
    { method: 'POST', headers: { ...headers, 'X-DashScope-Async': 'enable' }, body: JSON.stringify(body), timeoutMs: 60_000, signal },
    { slowMs: 30_000, data: { model: modelId } }
  )
  if (create.networkError) return { error: `可灵提交网络失败：${create.networkError}` }
  if (!create.ok) return { error: `可灵提交失败 ${create.status}：${dashscopeError(create.json, create.text)}` }
  const taskId = (create.json as { output?: { task_id?: string } } | null)?.output?.task_id ?? ''
  if (!taskId) return { error: `可灵没有返回 task_id：${brief(create.text)}` }
  const started = Date.now()
  while (Date.now() - started < 15 * 60_000) {
    if (!(await waitFor(5000, signal))) return { error: '已取消' }
    const elapsed = Math.round((Date.now() - started) / 1000)
    emit({ step: 0, totalSteps: 0, ratio: Math.min(0.9, 0.1 + elapsed / 180), label: `可灵出图中…（${elapsed} 秒）` })
    const query = await httpLogged(
      'cloudImage:kling-query',
      `${base}/api/v1/tasks/${encodeURIComponent(taskId)}`,
      { headers: { Authorization: `Bearer ${apiKey}` }, timeoutMs: 60_000, signal },
      { slowMs: 30_000, data: { taskId } }
    )
    if (query.networkError) continue
    const status = (query.json as { output?: { task_status?: string } } | null)?.output?.task_status ?? ''
    if (status === 'PENDING' || status === 'RUNNING' || !status) continue
    if (status !== 'SUCCEEDED') return { error: `可灵出图 ${status}：${dashscopeError(query.json, query.text)}` }
    const urls = dashscopeImages(query.json)
    if (!urls.length) return { error: `可灵任务成功但没有图片：${brief(query.text)}` }
    return { urls, base64s: [] }
  }
  return { error: '可灵出图超时（15 分钟）' }
}

/** Seedream 5.0 pro / flash（《Seedream 5.0 pro / flash 教程》在线版）：尺寸规则和别的 Seedream 不一样、没有组图 */
const SEEDREAM_PRO_FLASH = /seedream-5-0-(pro|flash)-/

/**
 * Seedream 的像素写法（宽x高）：
 * - 5.0 lite / 4.5：总像素至少 2560×1440，4.0 至少 1280×720，上限 4096²（《Seedream 4.0-5.0 教程》）；
 * - 5.0 pro / flash：总像素 [1280×720, 2048×2048×1.1025] = [921600, 4624220]、宽高比 [1/16, 16]。
 */
function seedreamSize(modelId: string, request: CanvasImageRequest): string {
  const { width, height } = wantedSize(request)
  const id = modelId.toLowerCase()
  const proFlash = SEEDREAM_PRO_FLASH.test(id)
  const old = /seedream-4-0/.test(id)
  const size = fitImageSize(width, height, {
    minPixels: proFlash ? 921_600 : old ? 1280 * 720 : 2560 * 1440,
    maxPixels: proFlash ? 4_624_220 : 4096 * 4096,
    maxAspect: 16,
    align: 16
  })
  return `${size.width}x${size.height}`
}

async function seedreamImage(
  fields: Record<string, string>,
  modelId: string,
  request: CanvasImageRequest,
  refs: string[],
  emit: Progress,
  signal: AbortSignal
): Promise<Generated | { error: string; hint?: string }> {
  const apiKey = fields.apiKey?.trim()
  if (!apiKey) return { error: '豆包还没填方舟 API Key', hint: '去「API 配置 → 豆包 / 方舟」填方舟 API Key，并在方舟控制台开通 Seedream' }
  const base = (fields.baseUrl || 'https://ark.cn-beijing.volces.com/api/v3').replace(/\/+$/, '')
  const body: Record<string, unknown> = {
    model: modelId,
    prompt: request.prompt.trim(),
    size: seedreamSize(modelId, request),
    response_format: 'url',
    watermark: false
  }
  /**
   * 单图输出；组图要模型自己判断张数，按实际张数计费，这里不开。
   * 5.0 pro / flash 只有「单图 / 图层拆分」，没有组图和流式：这两个字段不发（发了也只是默认值，不给它报参数错的机会）。
   */
  if (!SEEDREAM_PRO_FLASH.test(modelId.toLowerCase())) {
    body.sequential_image_generation = 'disabled'
    body.stream = false
  }
  if (refs.length === 1) body.image = refs[0]
  else if (refs.length > 1) body.image = refs
  /**
   * 要几张就请求几次：Seedream 没有 n 参数，「组图」（sequential_image_generation=auto）出的是一组连续画面、
   * 张数还由模型自己定，和画布 / 故事板「抽卡挑一张」是两回事。原来固定只出 1 张，要 4 张也只给 1 张、不吭声。
   */
  const count = Math.max(1, Math.min(4, Math.round(request.batchCount ?? 1)))
  const urls: string[] = []
  const base64s: string[] = []
  let firstError: { error: string; hint?: string } | null = null
  for (let index = 0; index < count; index += 1) {
    if (signal.aborted) break
    emit({
      step: index,
      totalSteps: count,
      ratio: 0.15 + (0.7 * index) / count,
      label: count > 1 ? `${modelId} 出图中…（第 ${index + 1} / ${count} 张）` : `${modelId} 出图中…`
    })
    const response = await httpLogged(
      'cloudImage:seedream',
      `${base}/images/generations`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        timeoutMs: 300_000,
        signal
      },
      { slowMs: 60_000, data: { model: modelId, size: body.size, 参考图: refs.length, 第几张: index + 1, 共几张: count } }
    )
    if (response.networkError) {
      firstError ??= { error: `Seedream 网络失败：${response.networkError}` }
      break
    }
    const json = (response.json ?? {}) as {
      data?: Array<{ url?: string; b64_json?: string; error?: { code?: string; message?: string } }>
      error?: { code?: string; message?: string }
    }
    if (!response.ok || json.error) {
      const error = json.error ? `${json.error.code ?? ''} ${json.error.message ?? ''}`.trim() : brief(response.text)
      firstError ??= {
        error: `Seedream 出图失败 ${response.status}：${error}`,
        hint: /ModelNotOpen/i.test(error) ? '这个模型还没在方舟控制台「开通管理」里开通' : undefined
      }
      // 参数 / 鉴权这类错，再请求几次也一样；已经拿到的照样交出去
      break
    }
    const gotUrls = (json.data ?? []).map((item) => item.url ?? '').filter(Boolean)
    const gotBase64 = (json.data ?? []).map((item) => item.b64_json ?? '').filter(Boolean)
    if (!gotUrls.length && !gotBase64.length) {
      const itemError = (json.data ?? []).find((item) => item.error)?.error
      firstError ??= { error: `Seedream 没有返回图片${itemError ? `：${itemError.code ?? ''} ${itemError.message ?? ''}` : ''}` }
      continue
    }
    urls.push(...gotUrls)
    base64s.push(...gotBase64)
  }
  if (!urls.length && !base64s.length) return firstError ?? { error: 'Seedream 没有返回图片' }
  if (firstError) mainLog('cloud:image', 'warn', 'Seedream 抽卡没出齐，先交已经出来的', { 要: count, 实得: urls.length + base64s.length, 原因: firstError.error })
  return { urls, base64s }
}

const MINIMAX_RATIOS = ['1:1', '16:9', '4:3', '3:2', '2:3', '3:4', '9:16', '21:9']

async function minimaxImage(
  fields: Record<string, string>,
  modelId: string,
  request: CanvasImageRequest,
  refs: string[],
  emit: Progress,
  signal: AbortSignal
): Promise<Generated | { error: string; hint?: string }> {
  const apiKey = (fields.apiKey || fields.tokenPlanKey || '').trim()
  if (!apiKey) return { error: 'MiniMax 还没填 API Key', hint: '去「API 配置 → MiniMax」填 API Key' }
  const base = (fields.openaiBaseUrl || 'https://api.minimaxi.com/v1').replace(/\/+$/, '')
  const live = modelId.toLowerCase() === 'image-01-live'
  const { width, height } = wantedSize(request)
  const body: Record<string, unknown> = {
    model: modelId,
    prompt: request.prompt.trim().slice(0, 1500),
    response_format: 'url',
    n: batchOf(request, 9),
    // 图片默认 false（视频默认 true）；提示词由对话 / 用户写好，不让模型再改
    prompt_optimizer: false,
    aigc_watermark: false
  }
  if (live) {
    // live 不能自定义宽高、不支持 21:9
    body.aspect_ratio = nearestRatio(width, height, MINIMAX_RATIOS.filter((item) => item !== '21:9'))
  } else {
    // 自定义宽高：[512, 2048]、8 的倍数；和 aspect_ratio 同时给时官方优先用 aspect_ratio，所以只给宽高
    const size = clampEachSide(width, height, 512, 2048, 8)
    body.width = size.width
    body.height = size.height
  }
  if (Number.isFinite(Number(request.seed)) && Number(request.seed) >= 0) body.seed = Math.round(Number(request.seed))
  if (refs.length) body.subject_reference = [{ type: 'character', image_file: refs[0] }]
  emit({ step: 0, totalSteps: 0, ratio: 0.15, label: `${modelId} 出图中…` })
  const response = await httpLogged(
    'cloudImage:minimax',
    `${base}/image_generation`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      timeoutMs: 300_000,
      signal
    },
    { slowMs: 60_000, data: { model: modelId, 参考图: refs.length } }
  )
  if (response.networkError) return { error: `MiniMax 出图网络失败：${response.networkError}` }
  const json = (response.json ?? {}) as {
    data?: { image_urls?: string[]; image_base64?: string[] }
    metadata?: { failed_count?: number | string }
    base_resp?: { status_code?: number; status_msg?: string }
  }
  const code = Number(json.base_resp?.status_code ?? (response.ok ? 0 : -1))
  if (!response.ok || code !== 0) {
    return {
      error: `MiniMax 出图失败 ${response.status}：${code} ${json.base_resp?.status_msg ?? brief(response.text)}`,
      hint: code === 1026 ? '提示词被判定涉敏，换个说法' : code === 1008 ? '账户余额不足' : undefined
    }
  }
  const urls = json.data?.image_urls ?? []
  const base64s = json.data?.image_base64 ?? []
  if (!urls.length && !base64s.length) {
    const failed = Number(json.metadata?.failed_count ?? 0)
    return { error: failed ? `MiniMax 出的 ${failed} 张都被内容安全拦下了` : 'MiniMax 没有返回图片' }
  }
  return { urls, base64s }
}

/**
 * 云端出图入口。
 *
 * `request.engine` 必须是 'cloud'，`request.providerId` / `request.modelId` 指定哪家哪个模型
 * （modelId 不填用这家的默认出图模型）。参考图来自 `referenceImages`，没有就用 `refImage` / `initImage`
 * （画布节点和故事板传的是这两个）。
 */
export async function generateCloudImage(
  request: CanvasImageRequest,
  onProgress?: Progress,
  signal: AbortSignal = new AbortController().signal
): Promise<CanvasImageResult> {
  const startedAt = Date.now()
  const providerId = (request.providerId ?? '').trim() as ApiProviderId
  const prompt = (request.prompt ?? '').trim()
  if (!prompt) return failure('提示词为空')
  if (!providerId) return failure('云端出图没有指定厂商', '在出图设置里选一个云端模型（千问 / 豆包 / MiniMax）')
  const settings = await loadApiSettings()
  const config = settings.providers[providerId]
  if (!config) return failure(`未知厂商 ${providerId}`)
  const fields = config.fields ?? {}
  const modelId = (request.modelId || fields.defaultImageModel || '').trim()
  const spec = cloudImageSpec(providerId, modelId)
  if (!spec) {
    mainCount('cloudImage.unsupportedModel')
    return failure(
      `「${modelId || '(没选模型)'}」还不能云端出图`,
      '出图窗口只列接了接口的模型：千问 qwen-image 3.0 / 2.0 / max / plus / 编辑、万相 2.6 / 2.7、Z-Image、可灵（百炼），' +
      '豆包 Seedream 5.0 Pro / Flash / 5.0 / 4.5 / 4.0，MiniMax image-01'
    )
  }
  const refPaths = [...(request.referenceImages ?? []), request.refImage ?? '', request.initImage ?? '']
    .map((item) => item.trim())
    .filter((item, index, list) => item && list.indexOf(item) === index)
    .slice(0, Math.max(0, spec.maxRefs))
  if (spec.needsRef && !refPaths.length) {
    return failure(`「${modelId}」是编辑模型，要先给一张参考图`, spec.note)
  }
  if (request.maskImage) {
    mainLog('cloud:image', 'warn', '云端出图不支持蒙版局部重绘，按整图编辑发', { modelId })
  }
  if (request.transparent) {
    return failure('云端模型出不了透明背景', '透明贴纸请用本地 Qwen-Image 2.1，或先出普通图再 AI 抠像')
  }
  const emit: Progress = (progress) => onProgress?.(progress)
  mainLog('cloud:image', 'info', '云端出图开始', {
    provider: providerId,
    model: modelId,
    家族: spec.family,
    尺寸: `${request.width}x${request.height}`,
    参考图: refPaths.length,
    张数: request.batchCount ?? 1,
    提示词长度: prompt.length
  })
  try {
    emit({ step: 0, totalSteps: 0, ratio: 0.03, label: refPaths.length ? '准备参考图…' : '提交出图请求…' })
    const refs: string[] = []
    for (const [index, path] of refPaths.entries()) {
      refs.push(await imageToDataUri(path, { label: `第 ${index + 1} 张参考图`, maxBase64Bytes: 10 * 1024 * 1024 }))
    }
    const generated =
      providerId === 'qwen'
        ? await qwenImage(spec, fields, modelId, request, refs, emit, signal)
        : providerId === 'doubao'
          ? await seedreamImage(fields, modelId, request, refs, emit, signal)
          : await minimaxImage(fields, modelId, request, refs, emit, signal)
    if ('error' in generated) {
      mainCount(`cloudImage.${providerId}.failed`)
      mainLog('cloud:image', 'warn', '云端出图失败', { provider: providerId, model: modelId, 原因: generated.error })
      return failure(generated.error, generated.hint)
    }
    emit({ step: 0, totalSteps: 0, ratio: 0.92, label: '下载图片…' })
    const paths: string[] = []
    for (const [index, url] of generated.urls.entries()) {
      const saved = await downloadResult(url, {
        cat: `cloudImage:${providerId}-download`,
        prefix: `img-${providerId}`,
        fallbackExt: '.png',
        timeoutMs: 120_000,
        data: { model: modelId, 第几张: index + 1 }
      })
      if (saved.ok) paths.push(saved.path)
      else mainLog('cloud:image', 'warn', '下载出图结果失败', { provider: providerId, 第几张: index + 1, 原因: saved.message })
    }
    for (const data of generated.base64s) {
      paths.push(await writeBase64Result(data, { prefix: `img-${providerId}`, ext: providerId === 'doubao' ? '.jpg' : '.png' }))
    }
    if (!paths.length) return failure('出图成功但结果下载失败（链接可能已过期或网络中断）', '再出一次；结果链接只保留 24 小时')
    emit({ step: 1, totalSteps: 1, ratio: 1, label: '完成' })
    mainCount(`cloudImage.${providerId}.ok`)
    mainLog('cloud:image', 'info', '云端出图完成', {
      provider: providerId,
      model: modelId,
      张数: paths.length,
      ms: Date.now() - startedAt
    })
    return {
      ok: true,
      path: paths[0],
      paths,
      message: `已用 ${modelId} 云端出图 ${paths.length} 张`,
      used: { modelId, family: spec.family, components: [], mode: refs.length ? 'ref-edit' : 'text2img' }
    }
  } catch (error) {
    if (signal.aborted) return failure('已取消')
    mainCount('cloudImage.threw')
    mainError('cloud:image', '云端出图异常', error, { provider: providerId, model: modelId })
    return failure(error instanceof Error ? error.message : '云端出图失败')
  }
}
