import { qwenDashScopeRoot } from '../shared/apiSettings'
import type { TtsVoice } from '../shared/tts'
import { MINIMAX_VOICE_TTL_MS } from '../shared/tts'
import {
  QWEN_VOICE_TARGETS,
  vendorVoiceId,
  type CustomVoice,
  type VoiceCreateRequest,
  type VoiceCreateResult,
  type VoiceDeleteRequest
} from '../shared/voiceLibrary'
import { loadApiSettings } from './apiSettingsStore'
import { brief, downloadResult, prepareAudio, waitFor, writeBase64Result, writeHexResult } from './cloudMedia'
import { mainCount, mainLog } from './fileLog'
import { httpLogged } from './runLog'

/**
 * 云端音色复刻 / 设计（voice:create）。接口逐家照本地官方文档写，见 shared/voiceLibrary.ts 的说明。
 *
 * 样本音频一律先用 ffmpeg 转一遍（prepareAudio）：各家对格式、采样率、时长、大小的要求都不一样，
 * 千问要 ≥24kHz 单声道 ≤60 秒，MiniMax 要 10 秒–5 分钟 ≤20MB，豆包 ≤10MB ——
 * 在本地就按目标转好、超了就截，比把一句 `invalid audio` 甩给用户强。
 */

function nowIso(): string {
  return new Date().toISOString()
}

function minimaxBase(fields: Record<string, string>): string {
  return (fields.openaiBaseUrl || 'https://api.minimaxi.com/v1').replace(/\/+$/, '')
}

function minimaxKey(fields: Record<string, string>): string {
  return (fields.apiKey || fields.tokenPlanKey || '').trim()
}

type BaseResp = { base_resp?: { status_code?: number; status_msg?: string } }

/** MiniMax 音色相关错误码（《错误码查询》《音色快速复刻》） */
function minimaxVoiceHint(code: number): string {
  if (code === 2038) return '账号还没完成实名认证（个人或企业），复刻要先认证'
  if (code === 2037) return '样本时长要 10 秒–5 分钟'
  if (code === 2039) return '音色 ID 重复了，换个名字再试'
  if (code === 1043) return '样本和填的原文对不上（ASR 校验没过），检查原文或留空'
  if (code === 1002 || code === 1039) return '触发限流，稍等一分钟'
  if (code === 1004 || code === 2049) return 'API Key 无效'
  if (code === 1008) return '账户余额不足'
  if (code === 1026 || code === 1027) return '内容被判定涉敏'
  return ''
}

function minimaxFailure(what: string, status: number, json: BaseResp, text: string): VoiceCreateResult {
  const code = Number(json.base_resp?.status_code ?? -1)
  const hint = minimaxVoiceHint(code)
  mainCount('voice.minimax.failed')
  return {
    ok: false,
    message: `MiniMax ${what}失败 ${status}：${code} ${json.base_resp?.status_msg ?? brief(text)}${hint ? `（${hint}）` : ''}`
  }
}

async function minimaxClone(fields: Record<string, string>, request: VoiceCreateRequest): Promise<VoiceCreateResult> {
  const apiKey = minimaxKey(fields)
  if (!apiKey) return { ok: false, message: 'MiniMax 还没填 API Key' }
  const base = minimaxBase(fields)
  const sample = await prepareAudio(request.samplePath ?? '', {
    format: 'mp3',
    sampleRate: 44100,
    channels: 1,
    bitrate: '192k',
    minSec: 10,
    maxSec: 300,
    maxBytes: 20 * 1024 * 1024,
    label: '复刻样本'
  })
  // 第 1 步：上传样本（purpose=voice_clone）
  const form = new FormData()
  form.append('purpose', 'voice_clone')
  form.append('file', new Blob([sample.bytes], { type: sample.mime }), `sample.${sample.format}`)
  const upload = await httpLogged(
    'voice:minimax-upload',
    `${base}/files/upload`,
    { method: 'POST', headers: { Authorization: `Bearer ${apiKey}` }, body: form, timeoutMs: 180_000 },
    { slowMs: 60_000, data: { 字节: sample.bytes.length, 时长秒: Math.round(sample.durationSec) } }
  )
  if (upload.networkError) return { ok: false, message: `上传样本网络失败：${upload.networkError}` }
  const uploadJson = (upload.json ?? {}) as BaseResp
  /**
   * file_id 是 int64，可能超过 JS 安全整数（《接口概览》专门提醒过）：
   * 从原始文本里按字符串取出来，回填请求体时也按原样拼进 JSON，不经过 Number。
   */
  const fileId = /"file_id"\s*:\s*"?(\d+)"?/.exec(upload.text)?.[1] ?? ''
  if (!upload.ok || Number(uploadJson.base_resp?.status_code ?? 0) !== 0 || !fileId) {
    return minimaxFailure('上传样本', upload.status, uploadJson, upload.text)
  }
  const voiceId = vendorVoiceId(request.name, 40)
  const model = (request.model || 'speech-2.8-hd').trim()
  const preview = (request.previewText ?? '').trim().slice(0, 1000)
  const sampleText = (request.sampleText ?? '').trim().slice(0, 200)
  const rest: Record<string, unknown> = {
    voice_id: voiceId,
    need_noise_reduction: Boolean(request.denoise),
    need_volume_normalization: true,
    aigc_watermark: false
  }
  // 试听要按字符收合成费：只有用户写了试听文本才带
  if (preview) {
    rest.text = preview
    rest.model = model
  }
  if (sampleText) rest.text_validation = sampleText
  const body = `{"file_id":${fileId},${JSON.stringify(rest).slice(1)}`
  const clone = await httpLogged(
    'voice:minimax-clone',
    `${base}/voice_clone`,
    { method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' }, body, timeoutMs: 180_000 },
    { slowMs: 60_000, data: { voiceId, 试听: Boolean(preview) } }
  )
  if (clone.networkError) return { ok: false, message: `MiniMax 复刻网络失败：${clone.networkError}` }
  const json = (clone.json ?? {}) as BaseResp & { demo_audio?: string; input_sensitive?: unknown }
  if (!clone.ok || Number(json.base_resp?.status_code ?? 0) !== 0) return minimaxFailure('复刻', clone.status, json, clone.text)
  let demoPath: string | undefined
  if (json.demo_audio && /^https?:/i.test(json.demo_audio)) {
    const saved = await downloadResult(json.demo_audio, { cat: 'voice:minimax-demo', prefix: 'voice-demo', fallbackExt: '.mp3' })
    if (saved.ok) demoPath = saved.path
  }
  const voice: CustomVoice = {
    id: voiceId,
    vendor: 'minimax',
    model,
    name: request.name.trim() || voiceId,
    mode: 'clone',
    createdAt: nowIso(),
    expiresAt: new Date(Date.now() + MINIMAX_VOICE_TTL_MS).toISOString(),
    demoPath,
    detail: `样本 ${Math.round(sample.durationSec)} 秒`
  }
  return {
    ok: true,
    voice,
    message: `已复刻「${voice.name}」（${voiceId}）。这是临时音色：7 天内用它正式合成一次才会保留（第一次正式合成时收复刻费）`
  }
}

async function minimaxDesign(fields: Record<string, string>, request: VoiceCreateRequest): Promise<VoiceCreateResult> {
  const apiKey = minimaxKey(fields)
  if (!apiKey) return { ok: false, message: 'MiniMax 还没填 API Key' }
  const prompt = (request.prompt ?? '').trim()
  const preview = (request.previewText ?? '').trim().slice(0, 500)
  if (!prompt) return { ok: false, message: '音色设计要写一段音色描述' }
  if (!preview) return { ok: false, message: 'MiniMax 音色设计必须给一段试听文本（≤500 字，按字符收试听费）' }
  const voiceId = vendorVoiceId(request.name, 40)
  const response = await httpLogged(
    'voice:minimax-design',
    `${minimaxBase(fields)}/voice_design`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, preview_text: preview, voice_id: voiceId, aigc_watermark: false }),
      timeoutMs: 180_000
    },
    { slowMs: 60_000, data: { voiceId, 描述字数: prompt.length } }
  )
  if (response.networkError) return { ok: false, message: `MiniMax 音色设计网络失败：${response.networkError}` }
  const json = (response.json ?? {}) as BaseResp & { voice_id?: string; trial_audio?: string }
  if (!response.ok || Number(json.base_resp?.status_code ?? 0) !== 0) {
    return minimaxFailure('音色设计', response.status, json, response.text)
  }
  const id = json.voice_id?.trim() || voiceId
  // 设计接口的试听是 hex（复刻的 demo_audio 才是链接）
  const demoPath = json.trial_audio ? await writeHexResult(json.trial_audio, { prefix: 'voice-demo', ext: '.mp3' }) : undefined
  const voice: CustomVoice = {
    id,
    vendor: 'minimax',
    // 官方推荐设计音色配 speech-02-hd
    model: (request.model || 'speech-02-hd').trim(),
    name: request.name.trim() || id,
    mode: 'design',
    createdAt: nowIso(),
    expiresAt: new Date(Date.now() + MINIMAX_VOICE_TTL_MS).toISOString(),
    demoPath,
    detail: prompt.slice(0, 60)
  }
  return {
    ok: true,
    voice,
    message: `已设计「${voice.name}」（${id}）。7 天内用它正式合成一次才会保留（第一次正式合成时收费）`
  }
}

/** 豆包语音 V3 的鉴权头：新版 X-Api-Key，或旧版 APP ID（X-Api-App-Key）+ Access Token */
function doubaoSpeechHeaders(fields: Record<string, string>): Record<string, string> | null {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Api-Request-Id': crypto.randomUUID()
  }
  if (fields.speechApiKey) headers['X-Api-Key'] = fields.speechApiKey
  else if (fields.speechAppId && fields.speechAccessKey) {
    headers['X-Api-App-Key'] = fields.speechAppId
    headers['X-Api-Access-Key'] = fields.speechAccessKey
  } else return null
  return headers
}

type DoubaoVoiceStatus = {
  code?: number | string
  message?: string
  status?: number
  speaker_id?: string
  demo_audio?: string
  speaker_status?: Array<{ model_type?: number; demo_audio?: string }>
}

/** status：0 NotFound、1 Training、2 Success、3 Failed、4 Active（2 或 4 都能合成） */
async function doubaoWaitReady(
  fields: Record<string, string>,
  speakerId: string,
  first: DoubaoVoiceStatus
): Promise<{ ok: true; status: DoubaoVoiceStatus } | { ok: false; message: string }> {
  let current = first
  const started = Date.now()
  while (Number(current.status) === 1 && Date.now() - started < 5 * 60_000) {
    await waitFor(3000)
    const headers = doubaoSpeechHeaders(fields)
    if (!headers) return { ok: false, message: '豆包语音密钥没配' }
    const query = await httpLogged(
      'voice:doubao-get',
      'https://openspeech.bytedance.com/api/v3/tts/get_voice',
      { method: 'POST', headers, body: JSON.stringify({ speaker_id: speakerId }), timeoutMs: 60_000 },
      { slowMs: 30_000, data: { speakerId } }
    )
    if (query.networkError || !query.ok) continue
    current = (query.json ?? {}) as DoubaoVoiceStatus
  }
  const status = Number(current.status)
  if (status === 2 || status === 4) return { ok: true, status: current }
  if (status === 1) return { ok: false, message: '豆包还在训练这个音色（超过 5 分钟），稍后在 TTS 页直接用 S_ 开头的 ID 试试' }
  return { ok: false, message: `豆包音色训练失败（status=${status}）：${current.message ?? ''}` }
}

function doubaoLanguage(language: string | undefined): number {
  const map: Record<string, number> = { zh: 0, en: 1, ja: 2, es: 3, id: 4, pt: 5, ko: 8 }
  return map[(language ?? 'zh').toLowerCase()] ?? 0
}

async function doubaoCreate(fields: Record<string, string>, request: VoiceCreateRequest): Promise<VoiceCreateResult> {
  const headers = doubaoSpeechHeaders(fields)
  if (!headers) return { ok: false, message: '豆包语音要填「语音 API Key」，或旧版的 App ID + Access Token' }
  const speakerId = (request.speakerId ?? '').trim()
  if (!/^S_/i.test(speakerId)) {
    return {
      ok: false,
      message: '豆包复刻 / 设计要先在火山控制台购买「声音复刻」槽位，把 S_ 开头的音色 ID 填进来（结果会存进这个槽位，覆盖原来的）'
    }
  }
  const preview = (request.previewText ?? '').trim()
  let url = ''
  let body: Record<string, unknown>
  let detail = ''
  if (request.mode === 'clone') {
    const sample = await prepareAudio(request.samplePath ?? '', {
      format: 'mp3',
      sampleRate: 24000,
      channels: 1,
      bitrate: '160k',
      minSec: 3,
      maxSec: 120,
      maxBytes: 10 * 1024 * 1024,
      label: '复刻样本'
    })
    url = 'https://openspeech.bytedance.com/api/v3/tts/voice_clone'
    body = {
      speaker_id: speakerId,
      audio: { data: sample.bytes.toString('base64'), format: 'mp3' },
      language: doubaoLanguage(request.language),
      extra_params: {
        enable_audio_denoise: Boolean(request.denoise),
        // 试听文本 4–300 字；不填就不生成试听（注册更快）
        ...(preview.length >= 4 ? { demo_text: preview.slice(0, 300) } : {})
      }
    }
    if (request.sampleText?.trim()) body.text = request.sampleText.trim()
    detail = `样本 ${Math.round(sample.durationSec)} 秒`
  } else {
    const prompt = (request.prompt ?? '').trim()
    if (!prompt) return { ok: false, message: '音色设计要写一段音色描述（≤200 字）' }
    if (!preview) return { ok: false, message: '豆包音色设计必须给试听文本（≤300 字）' }
    url = 'https://openspeech.bytedance.com/api/v3/tts/voice_design'
    body = {
      speaker_id: speakerId,
      text: preview.slice(0, 300),
      prompt: { text_prompt: prompt.slice(0, 200) },
      language: doubaoLanguage(request.language) === 1 ? 1 : 0
    }
    detail = prompt.slice(0, 60)
  }
  const response = await httpLogged(
    `voice:doubao-${request.mode}`,
    url,
    { method: 'POST', headers, body: JSON.stringify(body), timeoutMs: 300_000 },
    { slowMs: 60_000, data: { speakerId, mode: request.mode } }
  )
  if (response.networkError) return { ok: false, message: `豆包${request.mode === 'clone' ? '复刻' : '设计'}网络失败：${response.networkError}` }
  const json = (response.json ?? {}) as DoubaoVoiceStatus
  if (!response.ok) {
    mainCount('voice.doubao.failed')
    const code = String(json.code ?? response.status)
    const hint =
      code === '45001109'
        ? '（样本和填的原文差异太大，检查原文或留空）'
        : code === '45001123'
          ? '（这个槽位的设计次数用完了，换一个槽位）'
          : ''
    return { ok: false, message: `豆包${request.mode === 'clone' ? '复刻' : '设计'}失败 ${code}：${json.message ?? brief(response.text)}${hint}` }
  }
  const ready = await doubaoWaitReady(fields, speakerId, json)
  if (!ready.ok) return { ok: false, message: ready.message }
  const demoUrl = ready.status.demo_audio || ready.status.speaker_status?.find((item) => item.demo_audio)?.demo_audio || ''
  let demoPath: string | undefined
  if (demoUrl) {
    const saved = await downloadResult(demoUrl, { cat: 'voice:doubao-demo', prefix: 'voice-demo', fallbackExt: '.mp3' })
    if (saved.ok) demoPath = saved.path
  }
  const voice: CustomVoice = {
    id: speakerId,
    vendor: 'doubao',
    model: 'seed-tts-2.0-standard',
    name: request.name.trim() || speakerId,
    mode: request.mode,
    createdAt: nowIso(),
    demoPath,
    detail
  }
  return {
    ok: true,
    voice,
    message: `「${voice.name}」已存进槽位 ${speakerId}。第一次正式合成时火山会收槽位费，先听听试听满不满意`
  }
}

async function qwenCreate(fields: Record<string, string>, request: VoiceCreateRequest): Promise<VoiceCreateResult> {
  const apiKey = fields.apiKey?.trim()
  if (!apiKey) return { ok: false, message: '千问还没填 DashScope API Key' }
  const target = QWEN_VOICE_TARGETS[request.mode]
  const preferredName = vendorVoiceId(request.name, 16)
  const language = (request.language || 'zh').trim()
  let body: Record<string, unknown>
  let detail = ''
  if (request.mode === 'clone') {
    // ≥24kHz、单声道、≤60 秒、编码后 <10MB（《声音复刻API参考》样本要求）
    const sample = await prepareAudio(request.samplePath ?? '', {
      format: 'mp3',
      sampleRate: 24000,
      channels: 1,
      bitrate: '128k',
      minSec: 3,
      maxSec: 60,
      maxBytes: 7 * 1024 * 1024,
      label: '复刻样本'
    })
    body = {
      model: 'qwen-voice-enrollment',
      input: {
        action: 'create',
        target_model: target,
        preferred_name: preferredName,
        audio: { data: `data:audio/mpeg;base64,${sample.bytes.toString('base64')}` },
        language,
        ...(request.sampleText?.trim() ? { text: request.sampleText.trim() } : {})
      }
    }
    detail = `样本 ${Math.round(sample.durationSec)} 秒`
  } else {
    const prompt = (request.prompt ?? '').trim()
    const preview = (request.previewText ?? '').trim()
    if (!prompt) return { ok: false, message: '音色设计要写一段音色描述（仅中英文）' }
    if (!preview) return { ok: false, message: '千问音色设计必须给试听文本' }
    body = {
      model: 'qwen-voice-design',
      input: {
        action: 'create',
        target_model: target,
        preferred_name: preferredName,
        voice_prompt: prompt.slice(0, 2048),
        preview_text: preview.slice(0, 1024),
        language
      },
      parameters: { sample_rate: 24000, response_format: 'mp3' }
    }
    detail = prompt.slice(0, 60)
  }
  const root = qwenDashScopeRoot(fields.region || 'beijing', fields.workspaceId || '').replace(/\/+$/, '')
  const response = await httpLogged(
    `voice:qwen-${request.mode}`,
    `${root}/api/v1/services/audio/tts/customization`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      timeoutMs: 180_000
    },
    { slowMs: 60_000, data: { target, mode: request.mode } }
  )
  if (response.networkError) return { ok: false, message: `千问${request.mode === 'clone' ? '复刻' : '设计'}网络失败：${response.networkError}` }
  const json = (response.json ?? {}) as {
    code?: string
    message?: string
    output?: {
      voice?: string
      target_model?: string
      fallback_mode?: boolean
      fallback_reason?: string
      preview_audio?: { data?: string }
    }
  }
  const id = json.output?.voice?.trim() ?? ''
  if (!response.ok || !id) {
    mainCount('voice.qwen.failed')
    return {
      ok: false,
      message: `千问${request.mode === 'clone' ? '复刻' : '设计'}失败 ${response.status}：${json.code ?? ''} ${json.message ?? brief(response.text)}`.trim()
    }
  }
  const demoPath = json.output?.preview_audio?.data
    ? await writeBase64Result(json.output.preview_audio.data, { prefix: 'voice-demo', ext: '.mp3' })
    : undefined
  const voice: CustomVoice = {
    id,
    vendor: 'qwen',
    // 合成模型必须等于 target_model（不一致报 voice not supported）
    model: json.output?.target_model?.trim() || target,
    name: request.name.trim() || id,
    mode: request.mode,
    createdAt: nowIso(),
    demoPath,
    detail
  }
  const warn = json.output?.fallback_mode
    ? `（千问提示样本质量一般：${json.output.fallback_reason ?? '未知原因'}，效果可能不理想，建议换一段更干净的录音）`
    : ''
  return { ok: true, voice, message: `已创建千问音色「${voice.name}」，合成时用 ${voice.model}${warn}` }
}

/** voice:create 入口 */
export async function createCloudVoice(request: VoiceCreateRequest): Promise<VoiceCreateResult> {
  const settings = await loadApiSettings()
  const fields = settings.providers[request.vendor]?.fields ?? {}
  if (!request.name?.trim()) return { ok: false, message: '给音色起个名字' }
  if (request.mode === 'clone' && !request.samplePath?.trim()) return { ok: false, message: '复刻要先选一段样本音频' }
  mainLog('voice', 'info', '创建云端音色', { vendor: request.vendor, mode: request.mode, name: request.name })
  try {
    if (request.vendor === 'minimax') {
      return request.mode === 'clone' ? await minimaxClone(fields, request) : await minimaxDesign(fields, request)
    }
    if (request.vendor === 'doubao') return await doubaoCreate(fields, request)
    return await qwenCreate(fields, request)
  } catch (error) {
    mainCount('voice.create.exception')
    return { ok: false, message: error instanceof Error ? error.message : String(error) }
  }
}

/** voice:delete：MiniMax / 千问删云端；豆包的槽位在控制台管，这里只能移除本地记录 */
export async function deleteCloudVoice(request: VoiceDeleteRequest): Promise<{ ok: boolean; message: string }> {
  const settings = await loadApiSettings()
  const fields = settings.providers[request.vendor]?.fields ?? {}
  if (request.vendor === 'doubao') {
    return { ok: true, message: '豆包音色存在控制台的复刻槽位里（这里删不掉），已从本地列表移除' }
  }
  if (request.vendor === 'minimax') {
    const apiKey = minimaxKey(fields)
    if (!apiKey) return { ok: false, message: 'MiniMax 还没填 API Key' }
    const response = await httpLogged(
      'voice:minimax-delete',
      `${minimaxBase(fields)}/delete_voice`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ voice_type: request.mode === 'clone' ? 'voice_cloning' : 'voice_generation', voice_id: request.id }),
        timeoutMs: 60_000
      },
      { slowMs: 20_000, data: { voiceId: request.id } }
    )
    if (response.networkError) return { ok: false, message: `删除网络失败：${response.networkError}` }
    const code = Number((response.json as BaseResp | null)?.base_resp?.status_code ?? (response.ok ? 0 : -1))
    /**
     * 《删除音色》：只有 base_resp.status_code=0 是删成功；业务错误（1004 鉴权、1002 限流…）HTTP 照样 200。
     * 原来只看 HTTP 状态，Key 失效时也报「已删除」、本地记录删了，云端音色其实还在。
     * 临时音色过期后云端已经没了，删除报 2013（参数错）当成功（本地记录照样移除）。
     */
    if (code === 2013) return { ok: true, message: '云端已经没有这个音色了（临时音色过期会自动删除），本地记录一并移除' }
    if (!response.ok || code !== 0) {
      const hint = code === 1004 ? '：API Key 不对' : code === 1002 ? '：触发限流，稍后再删' : ''
      return { ok: false, message: `删除失败 ${code > 0 ? code : response.status}${hint}：${brief(response.text)}` }
    }
    return { ok: true, message: '已删除' }
  }
  const apiKey = fields.apiKey?.trim()
  if (!apiKey) return { ok: false, message: '千问还没填 DashScope API Key' }
  const root = qwenDashScopeRoot(fields.region || 'beijing', fields.workspaceId || '').replace(/\/+$/, '')
  const response = await httpLogged(
    'voice:qwen-delete',
    `${root}/api/v1/services/audio/tts/customization`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: request.mode === 'clone' ? 'qwen-voice-enrollment' : 'qwen-voice-design',
        input: { action: 'delete', voice: request.id }
      }),
      timeoutMs: 60_000
    },
    { slowMs: 20_000, data: { voice: request.id } }
  )
  if (response.networkError) return { ok: false, message: `删除网络失败：${response.networkError}` }
  if (!response.ok && !/not found/i.test(response.text)) return { ok: false, message: `删除失败 ${response.status}：${brief(response.text)}` }
  return { ok: true, message: '已删除' }
}

/** MiniMax 全部可用音色（POST /v1/get_voice，voice_type=all）。刚复刻 / 设计、还没正式用过的查不到 */
export async function listMinimaxVoices(): Promise<{ ok: boolean; message: string; voices: TtsVoice[] }> {
  const settings = await loadApiSettings()
  const fields = settings.providers.minimax?.fields ?? {}
  const apiKey = minimaxKey(fields)
  if (!apiKey) return { ok: false, message: 'MiniMax 还没填 API Key', voices: [] }
  const response = await httpLogged(
    'voice:minimax-list',
    `${minimaxBase(fields)}/get_voice`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ voice_type: 'all' }),
      timeoutMs: 60_000
    },
    { slowMs: 20_000 }
  )
  if (response.networkError) return { ok: false, message: `拉音色列表网络失败：${response.networkError}`, voices: [] }
  type Entry = { voice_id?: string; voice_name?: string; description?: string[] }
  const json = (response.json ?? {}) as BaseResp & {
    system_voice?: Entry[]
    voice_cloning?: Entry[]
    voice_generation?: Entry[]
  }
  if (!response.ok || Number(json.base_resp?.status_code ?? 0) !== 0) {
    return { ok: false, message: `拉音色列表失败 ${response.status}：${brief(response.text)}`, voices: [] }
  }
  const voices: TtsVoice[] = []
  const push = (list: Entry[] | undefined, tag: string): void => {
    for (const item of list ?? []) {
      const id = item.voice_id?.trim()
      if (!id) continue
      voices.push({ id, name: item.voice_name?.trim() || id, tags: [tag, ...(item.description ?? []).slice(0, 2)] })
    }
  }
  push(json.voice_cloning, '复刻')
  push(json.voice_generation, '设计')
  push(json.system_voice, '系统')
  return { ok: true, message: `拉到 ${voices.length} 个音色`, voices }
}
