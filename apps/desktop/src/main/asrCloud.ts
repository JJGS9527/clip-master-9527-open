import { mkdir, readFile, rm, stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import type { AssetTranscript, TranscriptSegment, TranscriptWord } from '@kb/project-schema'
import { API_PROVIDERS, qwenDashScopeRoot, type ApiProviderId, type ApiSettings } from '../shared/apiSettings'
import {
  CLOUD_ASR_DEDICATED,
  CLOUD_ASR_KINDS,
  CLOUD_ASR_OPENAI_BASES,
  MIMO_ASR_BASE64_LIMIT_BYTES,
  MIMO_ASR_CHUNK_SEC,
  MIMO_ASR_MAX_OUTPUT_TOKENS,
  type AsrProgress,
  type AsrRequest,
  type AsrResult,
  type MimoAsrLanguage
} from '../shared/asr'
import { runFfmpeg, runFfprobeJson } from './ffmpeg'
import { mainCount, mainError, mainLog, mainSpan } from './fileLog'
import { asrCloudDir } from './paths'
import { httpLogged, redactUrl } from './runLog'

/**
 * 云端语音识别。五个适配器：
 * - openai    OpenAI 兼容 /audio/transcriptions（OpenAI / GLM / 混元；MiniMax / Kimi / DeepSeek 没有 ASR）
 * - doubao    火山 openspeech v3 大模型录音文件识别**极速版**（一次请求，base64 直传）
 * - dashscope 阿里百炼 Fun-ASR：录音文件识别（上传临时 OSS → 异步任务 → 轮询 → 取结果 JSON），
 *             或 Fun-ASR-Flash / Realtime（同步 SSE，base64 直传）
 * - gemini    generateContent 内联音频（只有段落级时间戳）
 * - mimo      小米 /chat/completions + input_audio（**不是** /audio/transcriptions，
 *             平台上没有那个端点）；要按输出 token 上限切片，只有段落级时间戳
 */

export function cloudAsrSupported(id: string): boolean {
  return Boolean(CLOUD_ASR_KINDS[id as ApiProviderId])
}

export function cloudAsrNote(id: string): string {
  return CLOUD_ASR_DEDICATED[id as ApiProviderId] ?? ''
}

function providerName(id: ApiProviderId): string {
  return API_PROVIDERS.find((item) => item.id === id)?.name ?? id
}

function summarize(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > 300 ? `${clean.slice(0, 300)}…` : clean
}

/**
 * 统一的失败出口。原来只是构造一个对象返回，界面显示一句话就完了 ——
 * 云转写有四条完全不同的链路（表单上传 / 轮询 / OSS 上传 / 内联），
 * 不记下「是哪条链路的哪一步失败」根本无从排查。
 */
function fail(assetId: string, message: string, data?: Record<string, unknown>): AsrResult {
  mainCount('asrCloud.failed')
  mainError('asr:cloud', message, undefined, { assetId, ...(data ?? {}) })
  return { ok: false, assetId, message }
}

function toTranscript(input: {
  provider: string
  modelId: string
  language?: string
  words: TranscriptWord[]
  segments: TranscriptSegment[]
}): AssetTranscript {
  return {
    version: 1,
    provider: input.provider,
    modelId: input.modelId,
    language: input.language,
    words: input.words,
    segments: input.segments.length > 0 ? input.segments : undefined,
    createdAt: new Date().toISOString()
  }
}

function ms(value: unknown): number {
  const num = Number(value)
  return Number.isFinite(num) ? Math.max(0, Math.round(num)) : 0
}

/** 统一先抽成 16k 单声道 mp3：体积小、各家都收 */
async function extractAsrAudio(
  sourcePath: string,
  assetId: string,
  emit: (phase: AsrProgress['phase'], percent: number, message: string) => void
): Promise<string> {
  const dir = asrCloudDir()
  await mkdir(dir, { recursive: true })
  const target = join(dir, `${assetId}-${Date.now()}.mp3`)
  emit('extract', 5, '正在抽出音频（16k 单声道）…')
  await mainSpan(
    'asrCloud:extractAudio',
    () =>
      runFfmpeg(
        ['-y', '-i', sourcePath, '-vn', '-ac', '1', '-ar', '16000', '-b:a', '64k', target],
        undefined,
        { 阶段: '云转写抽音频', assetId }
      ),
    { slowMs: 60_000, data: { assetId } }
  )
  const info = await stat(target).catch(() => null)
  mainLog('asr:cloud', 'info', '音频已抽出', {
    assetId,
    target,
    字节: info?.size ?? -1,
    // 64kbps mp3 ≈ 8KB/秒，用来判断素材是否真的有音频
    估算时长秒: info ? Number((info.size / 8000).toFixed(1)) : undefined
  })
  if ((info?.size ?? 0) < 2048) {
    mainLog('asr:cloud', 'warn', '抽出的音频过小，素材可能没有音轨，云转写会返回空结果', {
      字节: info?.size ?? 0
    })
    mainCount('asrCloud.audioTooSmall')
  }
  return target
}

/* ───────────────────────── OpenAI 兼容 ───────────────────────── */

async function openAiCompatible(input: {
  id: ApiProviderId
  request: AsrRequest
  fields: Record<string, string>
  audioPath: string
  model: string
  emit: (phase: AsrProgress['phase'], percent: number, message: string) => void
}): Promise<AsrResult> {
  const { id, request, fields, audioPath, model, emit } = input
  const name = providerName(id)
  const base = (fields.openaiBaseUrl || fields.baseUrl || CLOUD_ASR_OPENAI_BASES[id] || '').replace(/\/+$/, '')
  if (!base) return fail(request.assetId, `${name} 缺少 Base URL`)
  const buffer = await readFile(audioPath)
  const form = new FormData()
  form.append('file', new Blob([buffer], { type: 'audio/mpeg' }), 'audio.mp3')
  form.append('model', model)
  form.append('response_format', 'verbose_json')
  form.append('timestamp_granularities[]', 'word')
  form.append('timestamp_granularities[]', 'segment')
  emit('transcribe', 25, `${name} · ${model} 转写中…`)
  const result = await httpLogged(
    'asr:openai',
    `${base}/audio/transcriptions`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${fields.apiKey}` },
      body: form,
      timeoutMs: 600_000
    },
    { slowMs: 120_000, data: { provider: id, model, 音频字节: buffer.length } }
  )
  if (result.networkError) {
    return fail(request.assetId, `云转写网络失败：${result.networkError}`, { provider: id, model })
  }
  if (!result.ok) {
    return fail(request.assetId, `云转写失败 ${result.status}：${summarize(result.text)}`, {
      provider: id,
      model,
      status: result.status
    })
  }
  if (result.json === null) {
    // 200 但不是 JSON（网关返回 HTML 错误页很常见）
    return fail(request.assetId, `云转写返回不是 JSON：${summarize(result.text)}`, {
      provider: id,
      model
    })
  }
  const json = result.json as {
    language?: string
    segments?: Array<{ start?: number; end?: number; text?: string }>
    words?: Array<{ word?: string; start?: number; end?: number }>
  }
  const words: TranscriptWord[] = (json.words ?? [])
    .map((item) => ({
      word: String(item.word ?? '').trim(),
      startMs: Math.max(0, Math.round((item.start ?? 0) * 1000)),
      endMs: Math.max(0, Math.round((item.end ?? 0) * 1000))
    }))
    .filter((item) => item.word.length > 0 && item.endMs >= item.startMs)
  const segments: TranscriptSegment[] = (json.segments ?? [])
    .map((item) => ({
      text: String(item.text ?? '').trim(),
      startMs: Math.max(0, Math.round((item.start ?? 0) * 1000)),
      endMs: Math.max(0, Math.round((item.end ?? 0) * 1000))
    }))
    .filter((item) => item.text.length > 0)
  if (words.length === 0 && segments.length === 0) {
    return fail(request.assetId, `云转写没有返回时间戳，无法用于粗剪：${summarize(result.text)}`, {
      provider: id,
      model,
      原始词条数: json.words?.length ?? 0,
      原始段落数: json.segments?.length ?? 0,
      提示: '该模型可能不支持 timestamp_granularities'
    })
  }
  mainLog('asr:cloud', 'info', 'OpenAI 兼容转写完成', {
    provider: id,
    model,
    语言: json.language,
    词数: words.length,
    句数: segments.length,
    ms: result.ms
  })
  if (words.length === 0) {
    // 只有段落级时间戳 → 粗剪去气口用不了，用户会觉得「功能没生效」
    mainLog('asr:cloud', 'warn', '只拿到段落级时间戳，没有词级，粗剪去气口无法工作', {
      provider: id,
      model
    })
    mainCount('asrCloud.noWordTimestamps')
  }
  emit('done', 100, `云转写完成：${words.length} 个词`)
  return {
    ok: true,
    assetId: request.assetId,
    message: `${name} · ${model} 转写完成，${words.length} 个词`,
    transcript: toTranscript({ provider: id, modelId: model, language: json.language, words, segments })
  }
}

/* ───────────────────── 豆包 / 火山 openspeech v3 ───────────────────── */

/**
 * 大模型录音文件识别**极速版**（《大模型录音文件极速版识别API》）。
 *
 * 原来走的是标准版 submit + query，但标准版的 `audio.url` 是**必填**、只收公网可下载的链接 ——
 * 本软件手里是本地文件，往标准版里塞 `audio.data`（base64）它不认，这条链路从来没跑通过。
 * 极速版一次请求带 base64 直接回结果（≤100MB、≤2 小时），正好对上「本地素材转写」。
 * 资源 ID 固定 `volc.bigasr.auc_turbo`；业务状态码在响应头 `X-Api-Status-Code`，HTTP 200 也可能是失败。
 */
const DOUBAO_FLASH = 'https://openspeech.bytedance.com/api/v3/auc/bigmodel/recognize/flash'
const DOUBAO_FLASH_MAX_BYTES = 100 * 1024 * 1024
const DOUBAO_FLASH_MAX_SEC = 2 * 3600

function doubaoHeaders(fields: Record<string, string>, requestId: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Api-Resource-Id': 'volc.bigasr.auc_turbo',
    'X-Api-Request-Id': requestId,
    'X-Api-Sequence': '-1'
  }
  /**
   * 新版控制台只给一个 X-Api-Key；旧版是 APP ID + Access Token，
   * 录音文件识别里 APP ID 放在 `X-Api-App-Key`（同名头在播客 / 端到端里装的是官方常量，不能混用）。
   */
  // 两套只发一套（《大模型录音文件极速版识别API》：新版「只需要 X-Api-Key」，混发时服务端认哪套没写），和 TTS、音色复刻一致
  if (fields.speechApiKey) headers['X-Api-Key'] = fields.speechApiKey
  else {
    if (fields.speechAppId) headers['X-Api-App-Key'] = fields.speechAppId
    if (fields.speechAccessKey) headers['X-Api-Access-Key'] = fields.speechAccessKey
  }
  return headers
}

/** 火山极速版的业务码 → 一句能照着做的话 */
function doubaoAsrHint(code: string): string {
  if (code === '20000003') return '音频是静音（没识别出任何话）'
  if (code === '45000001') return '请求参数不合法'
  if (code === '45000002') return '音频是空的'
  if (code === '45000151') return '音频格式不对'
  if (code === '55000031') return '服务繁忙，稍后再试'
  if (code.startsWith('550')) return '服务端内部错误，稍后再试'
  return ''
}

async function doubaoOpenspeech(input: {
  request: AsrRequest
  fields: Record<string, string>
  audioPath: string
  model: string
  emit: (phase: AsrProgress['phase'], percent: number, message: string) => void
}): Promise<AsrResult> {
  const { request, fields, audioPath, model, emit } = input
  if (!fields.speechApiKey && !(fields.speechAppId && fields.speechAccessKey)) {
    return fail(request.assetId, '豆包语音要填「语音 API Key」，或旧版的 App ID + Access Token')
  }
  const buffer = await readFile(audioPath)
  if (buffer.length > DOUBAO_FLASH_MAX_BYTES) {
    return fail(request.assetId, '音频超过 100MB（火山极速版上限），先把这一段剪短再转', { 字节: buffer.length })
  }
  // 抽出来的是 64kbps mp3（≈8KB/秒），按体积估时长就够判断有没有超 2 小时
  if (buffer.length / 8000 > DOUBAO_FLASH_MAX_SEC) {
    return fail(request.assetId, '音频超过 2 小时（火山极速版上限），先拆成几段再转', { 字节: buffer.length })
  }
  const requestId = crypto.randomUUID()
  const body = {
    user: { uid: fields.speechAppId || 'kb-desktop' },
    audio: { format: 'mp3', data: buffer.toString('base64') },
    request: {
      // 极速版文档里 model_name 只有 bigmodel 一个取值；界面上选的模型 ID（资源名）不是它，别原样发
      model_name: 'bigmodel',
      enable_itn: true,
      // 标准版 / 极速版的 enable_punc 默认是 false（流式才默认 true），一定要显式开
      enable_punc: true,
      /**
       * 不开顺滑：顺滑会把「嗯」「那个」和重复的词从结果里删掉，
       * 而口播剪辑要的正是这些词的时间戳（去口癖、去气口都靠它）。
       */
      enable_ddc: false,
      show_utterances: true
    }
  }
  emit('transcribe', 25, `火山极速版（${model || 'bigmodel'}）识别中…`)
  mainLog('asr:cloud', 'info', '火山极速版识别开始', {
    requestId,
    model: model || 'bigmodel',
    音频字节: buffer.length,
    鉴权方式: fields.speechApiKey ? '新版 X-Api-Key' : '旧版 AppKey+AccessKey'
  })
  const started = Date.now()
  const response = await httpLogged(
    'asr:doubao-flash',
    DOUBAO_FLASH,
    {
      method: 'POST',
      headers: doubaoHeaders(fields, requestId),
      body: JSON.stringify(body),
      timeoutMs: 900_000
    },
    { slowMs: 120_000, data: { requestId, model: model || 'bigmodel' } }
  )
  if (response.networkError) {
    return fail(request.assetId, `火山识别网络失败：${response.networkError}`, { requestId })
  }
  const code = response.headers?.['x-api-status-code'] ?? ''
  if (!response.ok || (code && code !== '20000000')) {
    const hint = doubaoAsrHint(code)
    return fail(
      request.assetId,
      `火山识别失败 ${code || response.status}：${summarize(response.headers?.['x-api-message'] ?? response.text)}${hint ? `（${hint}）` : ''}`,
      { requestId, 业务码: code, logid: response.headers?.['x-tt-logid'] }
    )
  }
  const json = (response.json ?? {}) as {
    result?: {
      text?: string
      utterances?: Array<{
        text?: string
        start_time?: number
        end_time?: number
        words?: Array<{ text?: string; start_time?: number; end_time?: number }>
      }>
    }
  }
  const utterances = json.result?.utterances ?? []
  const words: TranscriptWord[] = []
  const segments: TranscriptSegment[] = []
  for (const item of utterances) {
    const text = String(item.text ?? '').trim()
    const startMs = ms(item.start_time)
    const endMs = ms(item.end_time)
    if (text) segments.push({ text, startMs, endMs })
    for (const word of item.words ?? []) {
      const value = String(word.text ?? '').trim()
      if (!value) continue
      words.push({ word: value, startMs: ms(word.start_time), endMs: ms(word.end_time) })
    }
  }
  if (!segments.length && json.result?.text?.trim()) {
    // 没开分句时只有整段文本：至少别把识别结果丢了
    segments.push({ text: json.result.text.trim(), startMs: 0, endMs: 0 })
  }
  mainLog('asr:cloud', 'info', '火山识别完成', {
    requestId,
    句数: utterances.length,
    词数: words.length,
    耗时秒: Math.round((Date.now() - started) / 1000)
  })
  if (!words.length) mainCount('asrCloud.noWordTimestamps')
  emit('done', 100, `火山识别完成：${utterances.length} 句`)
  return {
    ok: true,
    assetId: request.assetId,
    message: `火山极速版 · ${model || 'bigmodel'} 转写完成，${words.length} 个词 / ${utterances.length} 句`,
    transcript: toTranscript({ provider: 'doubao', modelId: model || 'bigmodel', words, segments })
  }
}

/* ───────────────────── 阿里百炼 DashScope filetrans ───────────────────── */

async function dashscopeUpload(input: {
  base: string
  apiKey: string
  model: string
  audioPath: string
}): Promise<string> {
  const policyResponse = await httpLogged(
    'asr:dashscope-policy',
    `${input.base}/api/v1/uploads?action=getPolicy&model=${encodeURIComponent(input.model)}`,
    { headers: { Authorization: `Bearer ${input.apiKey}` }, timeoutMs: 60_000 },
    { slowMs: 20_000, data: { model: input.model } }
  )
  if (policyResponse.networkError) throw new Error(`获取上传凭证网络失败：${policyResponse.networkError}`)
  if (!policyResponse.ok) {
    throw new Error(`上传凭证失败 ${policyResponse.status}：${summarize(policyResponse.text)}`)
  }
  const policy = (policyResponse.json as { data?: Record<string, string> } | null)?.data ?? {}
  const uploadHost = policy.upload_host ?? ''
  const uploadDir = policy.upload_dir ?? ''
  if (!uploadHost || !uploadDir) {
    // 凭证结构变了会让上传整条链路失败，必须点出缺了哪个字段
    mainError('asr:cloud', '百炼上传凭证缺字段', undefined, {
      有upload_host: Boolean(uploadHost),
      有upload_dir: Boolean(uploadDir),
      凭证字段: Object.keys(policy)
    })
    throw new Error(`上传凭证缺字段：${summarize(policyResponse.text)}`)
  }
  mainLog('asr:cloud', 'debug', '百炼上传凭证已获取', { uploadHost, uploadDir })
  const fileName = `kb-${Date.now()}.mp3`
  const objectKey = `${uploadDir}/${fileName}`
  const buffer = await readFile(input.audioPath)
  const form = new FormData()
  form.append('OSSAccessKeyId', policy.oss_access_key_id ?? '')
  form.append('policy', policy.policy ?? '')
  form.append('Signature', policy.signature ?? '')
  form.append('key', objectKey)
  form.append('x-oss-object-acl', policy.x_oss_object_acl ?? 'private')
  form.append('x-oss-forbid-overwrite', policy.x_oss_forbid_overwrite ?? 'true')
  form.append('success_action_status', '200')
  form.append('file', new Blob([buffer], { type: 'audio/mpeg' }), fileName)
  const upload = await httpLogged(
    'asr:dashscope-upload',
    uploadHost,
    { method: 'POST', body: form, timeoutMs: 600_000 },
    { slowMs: 120_000, data: { objectKey, 字节: buffer.length }, parseJson: false }
  )
  if (upload.networkError) throw new Error(`上传音频网络失败：${upload.networkError}`)
  if (upload.status >= 300) throw new Error(`上传失败 ${upload.status}：${summarize(upload.text)}`)
  mainLog('asr:cloud', 'info', '音频已上传到百炼 OSS', {
    objectKey,
    字节: buffer.length,
    ms: upload.ms
  })
  return `oss://${objectKey}`
}

type DashscopeSentence = {
  sentence_id?: number
  sentence_end?: boolean
  begin_time?: number
  end_time?: number
  text?: string
  words?: Array<{ text?: string; begin_time?: number; end_time?: number }>
}

/** Fun-ASR-Flash 的 base64 上限（编码后 ≤10MB）。64kbps mp3 大约能装 15 分钟 */
const FUN_ASR_FLASH_MAX_BASE64 = 10 * 1024 * 1024

/**
 * Fun-ASR-Flash（`fun-asr-flash-2026-06-15`）/ Fun-ASR-Realtime（HTTP 方式，只有北京）。
 *
 * 同步接口，音频 base64 直接放请求体，不用先传 OSS。走 SSE（`X-DashScope-SSE: enable`）：
 * 非流式只回一个 `sentence`，长音频多句时会丢句（文档示例就只有一句），
 * 流式则每句定稿（`sentence_end: true`）推一次，逐句收齐。
 * 两个模型的 content 写法不一样（文档原样）：Flash 是 `{type:'input_audio', input_audio:{data}}`，Realtime 是 `{audio}`。
 */
async function dashscopeFlash(input: {
  id: ApiProviderId
  request: AsrRequest
  fields: Record<string, string>
  audioPath: string
  model: string
  emit: (phase: AsrProgress['phase'], percent: number, message: string) => void
}): Promise<AsrResult> {
  const { id, request, fields, audioPath, model, emit } = input
  const realtime = /^fun-asr-realtime/i.test(model)
  const region = fields.region || 'beijing'
  if (realtime && region !== 'beijing') {
    return fail(request.assetId, `Fun-ASR-Realtime 的 HTTP 方式只有北京地域（现在是「${region}」）；换 fun-asr 或 fun-asr-flash`, { model })
  }
  const buffer = await readFile(audioPath)
  const dataUri = `data:audio/mpeg;base64,${buffer.toString('base64')}`
  if (!realtime && dataUri.length > FUN_ASR_FLASH_MAX_BASE64) {
    return fail(
      request.assetId,
      `音频编码后 ${(dataUri.length / 1024 / 1024).toFixed(1)}MB，超过 Fun-ASR-Flash 的 10MB（约 15 分钟）。长素材请换 fun-asr（录音文件识别，没有这个限制）`,
      { model, 字节: buffer.length }
    )
  }
  const root = qwenDashScopeRoot(region, fields.workspaceId || '').replace(/\/+$/, '')
  const body = realtime
    ? {
      model,
      input: { messages: [{ role: 'user', content: [{ audio: dataUri }] }] },
      parameters: { format: 'mp3' },
      resources: []
    }
    : {
      model,
      input: { messages: [{ role: 'user', content: [{ type: 'input_audio', input_audio: { data: dataUri } }] }] },
      // sample_rate 文档写明是字符串
      parameters: { format: 'mp3', sample_rate: '16000' }
    }
  emit('transcribe', 30, `百炼 ${model} 识别中…`)
  const started = Date.now()
  const response = await httpLogged(
    'asr:dashscope-flash',
    `${root}/api/v1/services/aigc/multimodal-generation/generation`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${fields.apiKey}`,
        'Content-Type': 'application/json',
        'X-DashScope-SSE': 'enable'
      },
      body: JSON.stringify(body),
      timeoutMs: 900_000
    },
    { slowMs: 120_000, data: { model, 字节: buffer.length }, parseJson: false }
  )
  if (response.networkError) return fail(request.assetId, `百炼识别网络失败：${response.networkError}`, { model })
  /**
   * 收句子：SSE 每个事件一行 `data:{json}`；服务端没按 SSE 回（整段 JSON）也兼容。
   * 同一句会推好几次（中间结果 sentence_end=false），按 sentence_id 只留定稿那份。
   */
  const finals = new Map<number, DashscopeSentence>()
  let errorText = ''
  const take = (payload: unknown): void => {
    const record = (payload ?? {}) as { code?: string; message?: string; output?: { sentence?: DashscopeSentence } }
    if (record.code && !record.output) errorText = `${record.code}：${record.message ?? ''}`
    const sentence = record.output?.sentence
    if (!sentence) return
    const key = Number(sentence.sentence_id ?? finals.size + 1)
    if (sentence.sentence_end || !finals.has(key)) finals.set(key, sentence)
  }
  const raw = response.text.trim()
  if (raw.startsWith('{')) {
    try {
      take(JSON.parse(raw))
    } catch {
      errorText = summarize(raw)
    }
  } else {
    for (const line of raw.split(/\r?\n/)) {
      const at = line.indexOf('data:')
      if (at !== 0) continue
      try {
        take(JSON.parse(line.slice(5).trim()))
      } catch {
        // 半截的行（连接被断）跳过，最后看收齐了多少
      }
    }
  }
  if (!response.ok || (errorText && !finals.size)) {
    return fail(request.assetId, `百炼识别失败 ${response.status}：${errorText || summarize(raw)}`, { model })
  }
  const words: TranscriptWord[] = []
  const segments: TranscriptSegment[] = []
  for (const sentence of [...finals.entries()].sort((a, b) => a[0] - b[0]).map((entry) => entry[1])) {
    const text = String(sentence.text ?? '').trim()
    if (text) segments.push({ text, startMs: ms(sentence.begin_time), endMs: ms(sentence.end_time) })
    for (const word of sentence.words ?? []) {
      const value = String(word.text ?? '').trim()
      if (!value) continue
      words.push({ word: value, startMs: ms(word.begin_time), endMs: ms(word.end_time) })
    }
  }
  mainLog('asr:cloud', 'info', '百炼同步识别完成', {
    model,
    句数: segments.length,
    词数: words.length,
    耗时秒: Math.round((Date.now() - started) / 1000)
  })
  if (!words.length) mainCount('asrCloud.noWordTimestamps')
  emit('done', 100, `百炼识别完成：${segments.length} 句`)
  return {
    ok: true,
    assetId: request.assetId,
    message: `百炼 · ${model} 转写完成，${words.length} 个词 / ${segments.length} 句`,
    transcript: toTranscript({ provider: id, modelId: model, words, segments })
  }
}

async function dashscopeFiletrans(input: {
  id: ApiProviderId
  request: AsrRequest
  fields: Record<string, string>
  audioPath: string
  model: string
  emit: (phase: AsrProgress['phase'], percent: number, message: string) => void
}): Promise<AsrResult> {
  const { id, request, fields, audioPath, model, emit } = input
  // Fun-ASR-Flash / Realtime 是同步接口（base64 直传），和录音文件识别完全两套
  if (/^fun-asr-(flash|realtime)/i.test(model)) return dashscopeFlash(input)
  /**
   * 流式（WebSocket）识别模型本软件没接；录音文件识别接口也不收它（《Fun-ASR录音文件识别HTTP API参考》模型清单里没有）。
   * 原来照样先把音频传到临时 OSS 再提交，白传一次换回一句「Model not exist」。
   */
  if (/streaming/i.test(model)) {
    return fail(request.assetId, `「${model}」是流式（WebSocket）识别模型，本软件没接：转写请换 fun-asr / fun-asr-flash`, { model })
  }
  // 域名根：后面拼 /api/v1/…（带 /api/v1 的 base 会拼出 /api/v1/api/v1，整条 404）
  const base = qwenDashScopeRoot(fields.region || 'beijing', fields.workspaceId || '').replace(/\/+$/, '')
  const apiKey = fields.apiKey
  emit('extract', 15, '上传音频到百炼…')
  const fileUrl = await dashscopeUpload({ base, apiKey, model, audioPath })
  emit('transcribe', 30, `百炼 filetrans（${model}）提交中…`)
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    'X-DashScope-Async': 'enable',
    /**
     * 文件是上面传到百炼临时 OSS 的 `oss://` 地址。HTTP 调用时**必须**带这个头，
     * 服务端才会把 oss:// 解析成可读的地址；不带的话任务能提交，但识别报
     * 「The provided URL does not appear to be valid」（《Fun-ASR录音文件识别HTTP API参考》《错误码》）。
     */
    'X-DashScope-OssResourceResolve': 'enable'
  }
  if (fields.workspaceId) headers['X-DashScope-WorkSpace'] = fields.workspaceId
  const create = await httpLogged(
    'asr:dashscope-create',
    `${base}/api/v1/services/audio/asr/transcription`,
    {
      method: 'POST',
      headers,
      /**
       * 只发《Fun-ASR录音文件识别HTTP API参考》里有的参数：
       * - 词级时间戳默认就在结果里，不用开关（原来的 word_timestamp_enabled / disfluency_removal_enabled 是 Paraformer 的）；
       * - language_hints 只读第一个值，原来传 ['zh','en'] 等于把英文素材也钉成中文 —— 不传就是自动识别；
       * - 新加坡新域名下 parameters 必须有（哪怕是空对象），否则「任务能提交、识别必失败」。
       */
      body: JSON.stringify({
        model,
        input: { file_urls: [fileUrl] },
        parameters: { channel_id: [0] }
      }),
      timeoutMs: 120_000
    },
    { slowMs: 30_000, data: { model, workspaceId: fields.workspaceId || '(无)' } }
  )
  if (create.networkError) {
    return fail(request.assetId, `百炼提交网络失败：${create.networkError}`, { model })
  }
  if (!create.ok) {
    return fail(request.assetId, `百炼提交失败 ${create.status}：${summarize(create.text)}`, {
      model,
      status: create.status
    })
  }
  const taskId = (create.json as { output?: { task_id?: string } } | null)?.output?.task_id ?? ''
  if (!taskId) {
    return fail(request.assetId, `百炼没有返回 task_id：${summarize(create.text)}`, { model })
  }
  mainLog('asr:cloud', 'info', '百炼任务已创建，开始轮询', { taskId, model })
  const started = Date.now()
  let polls = 0
  while (Date.now() - started < 600000) {
    await new Promise((resolve) => setTimeout(resolve, 3000))
    polls += 1
    emit('transcribe', 45, '百炼识别中…')
    const query = await httpLogged(
      'asr:dashscope-query',
      `${base}/api/v1/tasks/${taskId}`,
      { headers: { Authorization: `Bearer ${apiKey}` }, timeoutMs: 60_000 },
      { slowMs: 30_000, data: { taskId, 第几次轮询: polls } }
    )
    if (query.networkError) {
      mainLog('asr:cloud', 'warn', '百炼轮询网络失败，继续重试', {
        taskId,
        第几次轮询: polls,
        detail: query.networkError
      })
      continue
    }
    if (!query.ok) {
      return fail(request.assetId, `百炼查询失败 ${query.status}：${summarize(query.text)}`, {
        taskId,
        第几次轮询: polls
      })
    }
    const output = (query.json as {
      output?: {
        task_status?: string
        message?: string
        results?: Array<{ transcription_url?: string; subtask_status?: string; message?: string }>
      }
    } | null)?.output
    const status = output?.task_status ?? ''
    if (status === 'PENDING' || status === 'RUNNING') {
      if (polls % 10 === 0) {
        mainLog('asr:cloud', 'debug', '百炼仍在处理中', {
          taskId,
          状态: status,
          第几次轮询: polls,
          已等待秒: Math.round((Date.now() - started) / 1000)
        })
      }
      continue
    }
    if (status !== 'SUCCEEDED') {
      return fail(request.assetId, `百炼任务 ${status}：${summarize(output?.message ?? query.text)}`, {
        taskId,
        任务状态: status,
        子任务状态: output?.results?.[0]?.subtask_status,
        子任务消息: output?.results?.[0]?.message
      })
    }
    const result = output?.results?.[0] as
      | { transcription_url?: string; subtask_status?: string; message?: string; code?: string }
      | undefined
    /**
     * 顶层 SUCCEEDED 只说明任务跑完了，单个文件可能失败（《Fun-ASR录音文件识别HTTP API参考》示例：
     * subtask_status=FAILED，原因在 code / message，如 InvalidFile.DownloadFailed）。原来只报「没给结果地址」+ 截断的 JSON。
     */
    if (result?.subtask_status === 'FAILED') {
      return fail(request.assetId, `百炼识别这个文件失败：${[result.code, result.message].filter(Boolean).join('：') || '没给原因'}`, {
        taskId,
        子任务状态: result.subtask_status
      })
    }
    const url = result?.transcription_url ?? ''
    if (!url) {
      return fail(request.assetId, `百炼没有给结果地址：${summarize(query.text)}`, { taskId })
    }
    mainLog('asr:cloud', 'debug', '百炼任务完成，去取结果 JSON', {
      taskId,
      url: redactUrl(url).slice(0, 160),
      轮询次数: polls
    })
    const detail = await httpLogged(
      'asr:dashscope-result',
      url,
      { timeoutMs: 120_000 },
      { slowMs: 30_000, data: { taskId } }
    )
    if (detail.networkError) {
      return fail(request.assetId, `取百炼结果网络失败：${detail.networkError}`, { taskId })
    }
    if (!detail.ok) {
      return fail(request.assetId, `取百炼结果失败 ${detail.status}：${summarize(detail.text)}`, { taskId })
    }
    const json = (detail.json ?? {}) as {
      transcripts?: Array<{
        text?: string
        sentences?: Array<{
          text?: string
          begin_time?: number
          end_time?: number
          words?: Array<{ text?: string; begin_time?: number; end_time?: number }>
        }>
      }>
    }
    const words: TranscriptWord[] = []
    const segments: TranscriptSegment[] = []
    for (const transcript of json.transcripts ?? []) {
      for (const sentence of transcript.sentences ?? []) {
        const text = String(sentence.text ?? '').trim()
        if (text) {
          segments.push({ text, startMs: ms(sentence.begin_time), endMs: ms(sentence.end_time) })
        }
        for (const word of sentence.words ?? []) {
          const value = String(word.text ?? '').trim()
          if (!value) continue
          words.push({ word: value, startMs: ms(word.begin_time), endMs: ms(word.end_time) })
        }
      }
    }
    mainLog('asr:cloud', 'info', '百炼识别完成', {
      taskId,
      句数: segments.length,
      词数: words.length,
      轮询次数: polls,
      总耗时秒: Math.round((Date.now() - started) / 1000)
    })
    if (!words.length) {
      mainLog('asr:cloud', 'warn', '百炼没有返回词级时间戳，粗剪去气口用不了', { taskId, model })
      mainCount('asrCloud.noWordTimestamps')
    }
    emit('done', 100, `百炼识别完成：${segments.length} 句`)
    return {
      ok: true,
      assetId: request.assetId,
      message: `百炼 · ${model} 转写完成，${words.length} 个词 / ${segments.length} 句`,
      transcript: toTranscript({ provider: id, modelId: model, words, segments })
    }
  }
  mainCount('asrCloud.dashscope.timeout')
  return fail(request.assetId, '百炼识别超时（10 分钟）', { taskId, 轮询次数: polls })
}

/* ───────────────────── Gemini 内联音频 ───────────────────── */

async function geminiInline(input: {
  request: AsrRequest
  fields: Record<string, string>
  audioPath: string
  model: string
  emit: (phase: AsrProgress['phase'], percent: number, message: string) => void
}): Promise<AsrResult> {
  const { request, fields, audioPath, model, emit } = input
  const base = (fields.baseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '')
  const buffer = await readFile(audioPath)
  emit('transcribe', 30, `Gemini（${model}）转写中…`)
  const response = await httpLogged(
    'asr:gemini',
    `${base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(fields.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': fields.apiKey },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { mimeType: 'audio/mp3', data: buffer.toString('base64') } },
              {
                text:
                  '把这段音频逐句转成简体中文文本。只输出 JSON，格式：' +
                  '{"segments":[{"text":"这一句的文字","start":0.0,"end":1.2}]}，' +
                  'start/end 是相对音频开头的秒数（保留 2 位小数）。不要翻译，不要加解释。'
              }
            ]
          }
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          maxOutputTokens: 8192,
          temperature: 0
        }
      }),
      timeoutMs: 600_000
    },
    { slowMs: 120_000, data: { model, 音频字节: buffer.length } }
  )
  if (response.networkError) {
    return fail(request.assetId, `Gemini 转写网络失败：${response.networkError}`, { model })
  }
  if (!response.ok) {
    return fail(request.assetId, `Gemini 转写失败 ${response.status}：${summarize(response.text)}`, {
      model,
      status: response.status
    })
  }
  const candidate = (response.json as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>
  } | null)?.candidates?.[0]
  const text = candidate?.content?.parts?.map((part) => part.text ?? '').join('') ?? ''
  if (candidate?.finishReason && candidate.finishReason !== 'STOP') {
    // MAX_TOKENS / SAFETY 会让结果被截断，表现成「JSON 解析失败」，先点名
    mainLog('asr:cloud', 'warn', `Gemini 提前结束：${candidate.finishReason}`, {
      model,
      提示:
        candidate.finishReason === 'MAX_TOKENS'
          ? '输出被 8192 token 截断，音频太长，请分段转写'
          : candidate.finishReason === 'SAFETY'
            ? '被安全策略拦截'
            : undefined
    })
    mainCount(`asrCloud.gemini.finish.${candidate.finishReason}`)
  }
  let segments: TranscriptSegment[] = []
  try {
    const parsed = JSON.parse(text.replace(/```json|```/g, '').trim()) as {
      segments?: Array<{ text?: string; start?: number; end?: number }>
    }
    segments = (parsed.segments ?? [])
      .map((item) => ({
        text: String(item.text ?? '').trim(),
        startMs: Math.max(0, Math.round((item.start ?? 0) * 1000)),
        endMs: Math.max(0, Math.round((item.end ?? 0) * 1000))
      }))
      .filter((item) => item.text.length > 0)
  } catch (parseError) {
    mainError('asr:cloud', 'Gemini 返回内容不是合法 JSON', parseError, {
      model,
      finishReason: candidate?.finishReason,
      内容长度: text.length,
      内容开头: text.slice(0, 200)
    })
    return fail(request.assetId, `Gemini 没按 JSON 返回，拿不到时间戳：${summarize(text)}`, { model })
  }
  if (segments.length === 0) {
    return fail(request.assetId, `Gemini 没有返回段落：${summarize(text)}`, {
      model,
      finishReason: candidate?.finishReason
    })
  }
  mainLog('asr:cloud', 'info', 'Gemini 转写完成（仅段落级）', {
    model,
    句数: segments.length,
    ms: response.ms
  })
  emit('done', 100, `Gemini 转写完成：${segments.length} 句（段落级）`)
  return {
    ok: true,
    assetId: request.assetId,
    message: `Gemini · ${model} 转写完成，${segments.length} 句（只有段落级时间戳，没有词级，粗剪去气口用不了）`,
    // Gemini 给不了词级时间戳，words 留空，只用段落
    transcript: toTranscript({ provider: 'gemini', modelId: model, words: [], segments })
  }
}

/* ───────────────────── 小米 MiMo 语音识别 ───────────────────── */

/**
 * MiMo 的语音识别。
 *
 * ## 为什么要单独一条链路
 *
 * MiMo **没有** `/audio/transcriptions` 端点。官方《语音识别（MiMo-V2.5-ASR）》
 * 给的调用方式是 `/chat/completions` + `input_audio` content part，
 * 语种用 `asr_options.language` 指定。原来它被归进 `'openai'` 链路，
 * 打的是一个不存在的地址，必然失败。
 *
 * ## 为什么要切片
 *
 * 三条限制里**最紧的是最大输出 2K token**（不是 10MB 的 base64，也不是 8K 上下文）。
 * 中文约 1 字 1 token，2K 装不下十分钟口播的逐字稿，而超出是**静默截断** ——
 * 拿到的是半截文本，不报错。所以按 {@link MIMO_ASR_CHUNK_SEC} 切片，
 * 逐片转写再拼。
 *
 * ## 时间戳的实话
 *
 * MiMo ASR 返回的是**纯文本**，没有任何时间戳（官方文档只承诺自动加标点）。
 * 所以这里的段落时间戳来自**切片边界**，粒度就是切片长度，
 * 而且 `words` 只能留空。也就是说这条链路做不了「去气口」那类要词级时间戳的活儿 ——
 * 和 Gemini 那条链路一个处境，结果里会明确说出来，不假装能用。
 * 要词级时间戳请用本地 Whisper（免费且更细）。
 */
async function mimoAsr(input: {
  request: AsrRequest
  fields: Record<string, string>
  audioPath: string
  model: string
  emit: (phase: AsrProgress['phase'], percent: number, message: string) => void
}): Promise<AsrResult> {
  const { request, fields, audioPath, model, emit } = input
  const base = (fields.openaiBaseUrl || CLOUD_ASR_OPENAI_BASES.mimo || '').replace(/\/+$/, '')
  if (!base) return fail(request.assetId, 'MiMo 缺少 Base URL', { provider: 'mimo' })

  const totalSec = await audioDurationSec(audioPath)
  if (totalSec <= 0) {
    return fail(request.assetId, 'MiMo 转写：读不出音频时长，素材可能没有音轨', { provider: 'mimo' })
  }

  /**
   * 语种。官方建议明确语种时手工指定（比自动检测准）。
   * 这里没有让用户选的入口，所以用 `auto` —— 它支持中英双语与方言自动检测。
   */
  const language: MimoAsrLanguage = 'auto'
  const chunkCount = Math.max(1, Math.ceil(totalSec / MIMO_ASR_CHUNK_SEC))
  const segments: TranscriptSegment[] = []

  mainLog('asr:cloud', 'info', 'MiMo 转写开始', {
    model,
    总时长秒: Number(totalSec.toFixed(1)),
    片数: chunkCount,
    每片秒: MIMO_ASR_CHUNK_SEC,
    语种: language,
    说明: '切片是因为最大输出只有 2K token，长音频会被静默截断'
  })

  for (let index = 0; index < chunkCount; index += 1) {
    const startSec = index * MIMO_ASR_CHUNK_SEC
    const durSec = Math.min(MIMO_ASR_CHUNK_SEC, totalSec - startSec)
    if (durSec <= 0.05) break
    const percent = 25 + Math.round((index / chunkCount) * 65)
    emit('transcribe', percent, `MiMo · ${model} 转写第 ${index + 1}/${chunkCount} 段…`)

    const slicePath = chunkCount === 1 ? audioPath : await sliceAsrAudio(audioPath, startSec, durSec, index)
    let base64 = ''
    try {
      const buffer = await readFile(slicePath)
      base64 = buffer.toString('base64')
    } finally {
      if (slicePath !== audioPath) await rm(slicePath, { force: true }).catch(() => undefined)
    }

    if (base64.length > MIMO_ASR_BASE64_LIMIT_BYTES) {
      return fail(
        request.assetId,
        `第 ${index + 1} 段音频 Base64 后 ${(base64.length / 1024 / 1024).toFixed(1)}MB，超过 MiMo 的 10MB 上限。` +
        '请先把素材剪短，或改用本地 Whisper 转写。',
        { provider: 'mimo', model, 段: index + 1 }
      )
    }

    const response = await httpLogged(
      'asr:mimo',
      `${base}/chat/completions`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${fields.apiKey}` },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'input_audio',
                  // 抽出来的统一是 16k 单声道 mp3，所以 MIME 固定 audio/mpeg
                  input_audio: { data: `data:audio/mpeg;base64,${base64}` }
                }
              ]
            }
          ],
          // 非 OpenAI 标准参数，但 MiMo 认；直接拼 body 时放顶层（不要造 extra_body 键）
          asr_options: { language },
          max_completion_tokens: MIMO_ASR_MAX_OUTPUT_TOKENS
        }),
        timeoutMs: 600_000
      },
      { slowMs: 120_000, data: { model, 段: index + 1, base64长度: base64.length } }
    )

    if (response.networkError) {
      return fail(request.assetId, `MiMo 转写网络失败：${response.networkError}`, { model, 段: index + 1 })
    }
    if (!response.ok) {
      return fail(request.assetId, `MiMo 转写失败 ${response.status}：${summarize(response.text)}`, {
        model,
        段: index + 1,
        status: response.status
      })
    }
    const choice = (response.json as {
      choices?: Array<{ message?: { content?: string }; finish_reason?: string }>
    } | null)?.choices?.[0]
    const text = String(choice?.message?.content ?? '').trim()
    /**
     * `finish_reason: 'length'` 说明这一段的文字没输出完就撞上 2K 上限了。
     * 不报错但必须留痕：它的表现是转写莫名少了一截，事后极难定位。
     */
    if (choice?.finish_reason === 'length') {
      mainCount('asrCloud.mimo.truncated')
      mainLog('asr:cloud', 'warn', 'MiMo 转写这一段被 2K 输出上限截断', {
        model,
        段: index + 1,
        已得字数: text.length,
        提示: '这一段语速偏快或说话密度高，可以调小 MIMO_ASR_CHUNK_SEC 重转'
      })
    }
    if (text) {
      segments.push({
        text,
        startMs: Math.round(startSec * 1000),
        endMs: Math.round((startSec + durSec) * 1000)
      })
    }
  }

  if (!segments.length) {
    return fail(request.assetId, 'MiMo 转写没有返回任何文字，素材可能没有人声', { model, 片数: chunkCount })
  }

  const totalChars = segments.reduce((sum, item) => sum + item.text.length, 0)
  mainLog('asr:cloud', 'info', 'MiMo 转写完成（仅段落级时间戳）', {
    model,
    段数: segments.length,
    字数: totalChars
  })
  emit('done', 100, `MiMo 转写完成：${totalChars} 字（段落级）`)
  return {
    ok: true,
    assetId: request.assetId,
    message:
      `MiMo · ${model} 转写完成，${totalChars} 字 / ${segments.length} 段。` +
      '注意：MiMo 只返回文字，时间戳是按切片边界给的（每段约 ' +
      `${MIMO_ASR_CHUNK_SEC / 60} 分钟），没有词级时间戳 —— 去气口那类粗剪用不了，` +
      '要词级请用本地 Whisper。',
    // MiMo ASR 给不了词级时间戳，words 留空，只用段落（口径同 Gemini 那条链路）
    transcript: toTranscript({ provider: 'mimo', modelId: model, language, words: [], segments })
  }
}

/** 读音频时长（秒）。读不出返回 0，调用方据此报「可能没有音轨」。 */
async function audioDurationSec(path: string): Promise<number> {
  try {
    const probed = (await runFfprobeJson(path)) as { format?: { duration?: string | number } } | null
    const raw = Number(probed?.format?.duration)
    return Number.isFinite(raw) && raw > 0 ? raw : 0
  } catch (error) {
    mainLog('asr:cloud', 'warn', '读音频时长失败', {
      path: basename(path),
      detail: error instanceof Error ? error.message : String(error)
    })
    return 0
  }
}

/**
 * 切出一段音频。
 *
 * `-ss` 放在 `-i` **之后**是输出级 seek，按精确时间点切。这里不能用输入级 seek
 * （放 `-i` 前），那个按关键帧跳，误差会让段落时间戳和文字对不上 ——
 * 而段落时间戳是这条链路唯一的时间信息，不能再引入偏移。
 */
async function sliceAsrAudio(sourcePath: string, startSec: number, durSec: number, index: number): Promise<string> {
  const target = join(asrCloudDir(), `${basename(sourcePath, '.mp3')}-p${index}.mp3`)
  await runFfmpeg(
    [
      '-y',
      '-i',
      sourcePath,
      '-ss',
      startSec.toFixed(3),
      '-t',
      durSec.toFixed(3),
      /**
       * 重编码而不是 `-c:a copy`。
       *
       * 流拷贝只能在 mp3 帧边界上切（一帧约 26ms），而段落时间戳是这条链路
       * 唯一的时间信息，不该再叠一层偏移。源已经是 16k 单声道 64k 的规整 mp3，
       * 重编一遍几乎不花时间，换来的是切点和标称时间对得上。
       */
      '-ac',
      '1',
      '-ar',
      '16000',
      '-b:a',
      '64k',
      target
    ],
    undefined,
    { 阶段: 'MiMo 转写切片', 段: index + 1 }
  )
  return target
}

/* ───────────────────────── 入口 ───────────────────────── */

export async function transcribeWithCloud(input: {
  request: AsrRequest
  settings: ApiSettings
  onProgress?: (progress: AsrProgress) => void
}): Promise<AsrResult> {
  const { request, settings, onProgress } = input
  const id = (request.providerId ?? 'openai') as ApiProviderId
  const config = settings.providers[id]
  const fields = config?.fields ?? {}
  const name = providerName(id)
  const emit = (phase: AsrProgress['phase'], percent: number, message: string): void => {
    onProgress?.({ assetId: request.assetId, phase, percent, message })
  }

  const kind = CLOUD_ASR_KINDS[id]
  if (!kind) {
    const note = cloudAsrNote(id)
    return fail(request.assetId, `${name} 的云转写还没接${note ? `：${note}` : ''}`, { provider: id })
  }
  if (!fields.apiKey && kind !== 'doubao') {
    return fail(request.assetId, `${name} 还没填 API Key，去 API 设置里补上`, { provider: id, kind })
  }
  const model = String(request.modelId || fields.defaultAsrModel || '').trim()
  if (!model && kind !== 'doubao') {
    return fail(request.assetId, `${name} 没有可用的识别模型`, {
      provider: id,
      kind,
      请求模型: request.modelId,
      默认模型: fields.defaultAsrModel
    })
  }
  mainLog('asr:cloud', 'info', '开始云端转写', {
    assetId: request.assetId,
    provider: id,
    厂商: name,
    链路: kind,
    model: model || '(豆包默认)',
    file: request.filePath
  })

  let audioPath = ''
  const startedAt = Date.now()
  try {
    return await mainSpan(
      `asrCloud:${kind}`,
      async (): Promise<AsrResult> => {
        audioPath = await extractAsrAudio(request.filePath, request.assetId, emit)
        const info = await stat(audioPath)
        if (info.size > 24 * 1024 * 1024 && kind === 'openai') {
          return fail(
            request.assetId,
            '抽出来的音频超过 24MB（OpenAI 系一般限 25MB），先把这一段剪短再转',
            { 字节: info.size, provider: id }
          )
        }
        emit('transcribe', 22, `${name} 上传中…`)
        if (kind === 'openai') {
          return await openAiCompatible({ id, request, fields, audioPath, model, emit })
        }
        if (kind === 'doubao') {
          return await doubaoOpenspeech({ request, fields, audioPath, model, emit })
        }
        if (kind === 'dashscope') {
          return await dashscopeFiletrans({ id, request, fields, audioPath, model, emit })
        }
        if (kind === 'mimo') {
          return await mimoAsr({ request, fields, audioPath, model, emit })
        }
        return await geminiInline({ request, fields, audioPath, model, emit })
      },
      { slowMs: 300_000, data: { provider: id, kind } }
    )
  } catch (error) {
    // 这里兜的是「适配器里没预料到的异常」（读文件失败、JSON 结构崩了）
    mainCount(`asrCloud.${kind}.threw`)
    mainError('asr:cloud', '云转写抛出未预期异常', error, {
      assetId: request.assetId,
      provider: id,
      链路: kind,
      model,
      耗时ms: Date.now() - startedAt
    })
    return { ok: false, assetId: request.assetId, message: error instanceof Error ? error.message : '云转写失败' }
  } finally {
    if (audioPath) {
      await rm(audioPath, { force: true }).catch((error: unknown) => {
        mainLog('asr:cloud', 'debug', '云转写临时音频清理失败', {
          audioPath,
          detail: error instanceof Error ? error.message : String(error)
        })
      })
    }
  }
}
