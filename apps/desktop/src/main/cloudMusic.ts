import { qwenDashScopeRoot, type ApiProviderId } from '../shared/apiSettings'
import {
  cloudMusicProblem,
  cloudMusicRetired,
  cloudMusicSpec,
  MINIMAX_MUSIC_PAID_ONLY,
  type CloudLyricsRequest,
  type CloudLyricsResult,
  type CloudMusicRequest,
  type CloudMusicResult
} from '../shared/cloudMusic'
import { loadApiSettings } from './apiSettingsStore'
import { brief, downloadResult, prepareAudio, writeHexResult } from './cloudMedia'
import { mainCount, mainLog } from './fileLog'
import { httpLogged } from './runLog'

/**
 * 云端配乐：MiniMax music-3.0 / 2.6 / 翻唱（2026-08-20 起只对历史付费用户开放）、千问 Fun-Music。
 *
 * 两家都是**同步**接口（一次请求等整首歌出来），文档没给耗时，Fun-Music 示例里一首就有 200 秒，
 * 所以单次超时给 10 分钟（IPC 层 15 分钟兜底，见 ipcLog 的 cloudMusic:generate）。
 * 产物下到暂存目录，再由 index.ts 的 adoptResultPaths 搬进工程缓存「AI音乐」，和本地 YuE 同一条路。
 */

const GENERATE_TIMEOUT_MS = 600_000

function minimaxBase(fields: Record<string, string>): string {
  return (fields.openaiBaseUrl || 'https://api.minimaxi.com/v1').replace(/\/+$/, '')
}

function minimaxKey(fields: Record<string, string>): string {
  return (fields.apiKey || fields.tokenPlanKey || '').trim()
}

type MinimaxBaseResp = { base_resp?: { status_code?: number; status_msg?: string } }

/** MiniMax 的错误码 → 一句能照着做的话（《错误码查询》） */
function minimaxHint(code: number): string {
  if (code === 1002) return '触发限流，稍等一分钟再试'
  if (code === 1004 || code === 2049) return 'API Key 无效，去「API 配置 → MiniMax」检查'
  if (code === 1008) return '账户余额不足'
  if (code === 1026) return '歌词或描述被判定涉敏，换个说法'
  if (code === 2013) return '参数不合法（检查歌词长度、风格描述长度）'
  if (code === 2056) return 'Token Plan 额度用完了'
  /**
   * 别的错：最常见的是新账户 —— 官方 2026-08-20 起音乐 / 歌词接口只对历史付费用户开放（限免版已停），
   * 文档没写这种情况回什么错误码，所以兜底把这条说出来，免得用户对着一个陌生错误码去查 Key。
   */
  return `如果是新账户：MiniMax 音乐 / 歌词接口${MINIMAX_MUSIC_PAID_ONLY}，可以换千问 Fun-Music 或本地 YuE2`
}

async function minimaxMusic(
  fields: Record<string, string>,
  modelId: string,
  request: CloudMusicRequest,
  signal?: AbortSignal
): Promise<CloudMusicResult> {
  const apiKey = minimaxKey(fields)
  if (!apiKey) return { ok: false, message: 'MiniMax 还没填 API Key，去「API 配置 → MiniMax」填' }
  const spec = cloudMusicSpec('minimax', modelId)
  if (!spec) return { ok: false, message: `「${modelId}」不是 MiniMax 的音乐模型` }
  const lyrics = (request.lyrics ?? '').trim()
  const prompt = (request.prompt ?? '').trim()
  const body: Record<string, unknown> = {
    model: modelId,
    // 要链接而不是 hex：一首 3 分钟 256kbps 的 mp3 用 hex 回传是十几 MB 的 JSON
    output_format: 'url',
    audio_setting: { sample_rate: 44100, bitrate: 256000, format: 'mp3' },
    aigc_watermark: false
  }
  if (prompt) body.prompt = prompt
  if (spec.family === 'minimax-cover') {
    const audio = await prepareAudio(request.referenceAudioPath ?? '', {
      format: 'mp3',
      sampleRate: 44100,
      bitrate: '192k',
      minSec: 6,
      rejectOverSec: 360,
      maxBytes: 50 * 1024 * 1024,
      label: '翻唱参考歌曲'
    })
    body.audio_base64 = audio.bytes.toString('base64')
    if (lyrics) body.lyrics = lyrics
  } else if (request.instrumental) {
    body.is_instrumental = true
  } else if (lyrics) {
    body.lyrics = lyrics
  } else if (request.autoLyrics) {
    // 歌词为空 + lyrics_optimizer → 官方按 prompt 自动写词
    body.lyrics_optimizer = true
  }
  mainLog('cloud:music', 'info', 'MiniMax 配乐开始', {
    model: modelId,
    家族: spec.family,
    纯音乐: Boolean(body.is_instrumental),
    自动写词: Boolean(body.lyrics_optimizer),
    歌词字数: lyrics.length,
    描述字数: prompt.length
  })
  const response = await httpLogged(
    'cloudMusic:minimax',
    `${minimaxBase(fields)}/music_generation`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      timeoutMs: GENERATE_TIMEOUT_MS,
      signal
    },
    { slowMs: 120_000, data: { model: modelId, 纯音乐: Boolean(body.is_instrumental) } }
  )
  if (response.networkError) return { ok: false, message: `MiniMax 配乐网络失败：${response.networkError}` }
  const json = (response.json ?? {}) as MinimaxBaseResp & {
    data?: { audio?: string; status?: number }
    extra_info?: { music_duration?: number | string }
  }
  const code = Number(json.base_resp?.status_code ?? (response.ok ? 0 : -1))
  if (!response.ok || code !== 0) {
    mainCount('cloudMusic.minimax.failed')
    const hint = minimaxHint(code)
    return {
      ok: false,
      message: `MiniMax 配乐失败 ${response.status}：${code} ${json.base_resp?.status_msg ?? brief(response.text)}${hint ? `（${hint}）` : ''}`
    }
  }
  const audio = (json.data?.audio ?? '').trim()
  if (!audio) return { ok: false, message: `MiniMax 没有返回音频：${brief(response.text)}` }
  /**
   * 文档只说了 hex 模式下 data.audio 是十六进制串，url 模式下没写字段 —— 示例里两种都放在 data.audio。
   * 按内容认：http 开头就下载，否则当 hex 落盘。
   */
  let path = ''
  if (/^https?:\/\//i.test(audio)) {
    const saved = await downloadResult(audio, {
      cat: 'cloudMusic:minimax-download',
      prefix: 'music',
      fallbackExt: '.mp3',
      data: { model: modelId }
    })
    if (!saved.ok) return { ok: false, message: saved.message }
    path = saved.path
  } else if (/^[0-9a-f]+$/i.test(audio.slice(0, 64))) {
    path = await writeHexResult(audio, { prefix: 'music', ext: '.mp3' })
  } else {
    return { ok: false, message: `MiniMax 返回的音频认不出来：${brief(audio, 80)}` }
  }
  // music_duration 文档没写单位，示例 25364 —— 按毫秒认（一首歌不会超过 600 秒）
  const rawDuration = Number(json.extra_info?.music_duration ?? 0)
  const durationSec = rawDuration > 600 ? rawDuration / 1000 : rawDuration
  return {
    ok: true,
    path,
    durationSec: durationSec > 0 ? durationSec : undefined,
    message: `MiniMax ${modelId} 配乐完成${durationSec > 0 ? `（${Math.round(durationSec)} 秒）` : ''}`
  }
}

async function funMusic(
  fields: Record<string, string>,
  modelId: string,
  request: CloudMusicRequest,
  signal?: AbortSignal
): Promise<CloudMusicResult> {
  const apiKey = fields.apiKey?.trim()
  if (!apiKey) return { ok: false, message: '千问还没填 DashScope API Key，去「API 配置 → 通义千问」填' }
  const region = fields.region || 'beijing'
  if (region !== 'beijing') {
    return {
      ok: false,
      message: `Fun-Music 只有北京地域，而千问配置的地域是「${region}」。要用的话换成北京地域的 Key`
    }
  }
  const lyrics = (request.lyrics ?? '').trim()
  const prompt = (request.prompt ?? '').trim()
  // 同时传 lyrics 和 prompt 时只有 lyrics 生效（文档原话），所以有歌词就只发歌词
  const input: Record<string, unknown> = lyrics ? { lyrics } : { prompt }
  input.gender = request.gender === 'male' ? 'male' : 'female'
  input.format = 'mp3'
  input.enable_aigc_watermark = false
  mainLog('cloud:music', 'info', 'Fun-Music 配乐开始', {
    model: modelId,
    有歌词: Boolean(lyrics),
    字数: (lyrics || prompt).length,
    性别: input.gender
  })
  const root = qwenDashScopeRoot(region, fields.workspaceId || '').replace(/\/+$/, '')
  const response = await httpLogged(
    'cloudMusic:fun-music',
    `${root}/api/v1/services/audio/music/generation`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: modelId, input }),
      timeoutMs: GENERATE_TIMEOUT_MS,
      signal
    },
    { slowMs: 120_000, data: { model: modelId } }
  )
  if (response.networkError) return { ok: false, message: `Fun-Music 网络失败：${response.networkError}` }
  const json = (response.json ?? {}) as {
    code?: string
    message?: string
    output?: { audio?: { url?: string }; extra_info?: { lyrics?: string } }
    usage?: { duration?: number | string }
  }
  if (!response.ok) {
    mainCount('cloudMusic.funMusic.failed')
    const text = `${json.code ?? ''} ${json.message ?? brief(response.text)}`.trim()
    const hint = /AccessDenied|not.*(authorized|activated)|Model.AccessDenied/i.test(text)
      ? '（Fun-Music 是邀测模型，要先在百炼模型广场申请开通）'
      : /illegal/i.test(text)
        ? '（歌词没过审核或疑似侵权，换一版歌词）'
        : ''
    return { ok: false, message: `Fun-Music 失败 ${response.status}：${text}${hint}` }
  }
  const url = json.output?.audio?.url ?? ''
  if (!url) return { ok: false, message: `Fun-Music 没有返回音频地址：${brief(response.text)}` }
  const saved = await downloadResult(url, {
    cat: 'cloudMusic:fun-music-download',
    prefix: 'music',
    fallbackExt: '.mp3',
    data: { model: modelId }
  })
  if (!saved.ok) return { ok: false, message: saved.message }
  const durationSec = Number(json.usage?.duration ?? 0)
  return {
    ok: true,
    path: saved.path,
    durationSec: durationSec > 0 ? durationSec : undefined,
    lyrics: json.output?.extra_info?.lyrics?.trim() || undefined,
    message: `Fun-Music ${modelId} 配乐完成${durationSec > 0 ? `（${Math.round(durationSec)} 秒）` : ''}`
  }
}

/** 云端配乐入口（cloudMusic:generate） */
export async function generateCloudMusic(request: CloudMusicRequest, signal?: AbortSignal): Promise<CloudMusicResult> {
  const startedAt = Date.now()
  const providerId = (request.providerId ?? '').trim() as ApiProviderId
  const settings = await loadApiSettings()
  const config = settings.providers[providerId]
  if (!config) return { ok: false, message: `未知厂商 ${providerId || '(空)'}` }
  const fields = config.fields ?? {}
  const modelId = (request.modelId || fields.defaultMusicModel || '').trim()
  // 老设置 / 老曲库记录里还存着已停服的限免型号：发出去只会拿回一句厂商报错，这里先说清楚换什么
  const retired = cloudMusicRetired(providerId, modelId)
  if (retired) {
    mainCount('cloudMusic.retiredModel')
    mainLog('cloud:music', 'warn', '选的云配乐型号已停止服务', { provider: providerId, model: modelId })
    return { ok: false, message: retired }
  }
  const spec = cloudMusicSpec(providerId, modelId)
  if (!spec) {
    mainCount('cloudMusic.unsupportedModel')
    return {
      ok: false,
      message:
        `「${modelId || '(没选模型)'}」还不能云端配乐。接了的有：MiniMax music-3.0 / music-2.6 / music-cover` +
        `（${MINIMAX_MUSIC_PAID_ONLY}）、千问 fun-music-v1 / fun-music-preview`
    }
  }
  const problem = cloudMusicProblem(spec, request)
  if (problem) return { ok: false, message: problem }
  try {
    const result =
      spec.family === 'fun-music'
        ? await funMusic(fields, modelId, request, signal)
        : await minimaxMusic(fields, modelId, request, signal)
    mainLog('cloud:music', result.ok ? 'info' : 'warn', result.ok ? '云端配乐完成' : '云端配乐失败', {
      provider: providerId,
      model: modelId,
      耗时秒: Math.round((Date.now() - startedAt) / 1000),
      时长秒: result.durationSec,
      原因: result.ok ? undefined : result.message
    })
    return result
  } catch (error) {
    mainCount('cloudMusic.exception')
    const message = error instanceof Error ? error.message : String(error)
    mainLog('cloud:music', 'warn', '云端配乐异常', { provider: providerId, model: modelId, 原因: message })
    return { ok: false, message }
  }
}

/**
 * MiniMax 歌词生成（cloudMusic:lyrics）。没有 model 字段；给了现有歌词就走「编辑 / 续写」。
 * 返回的 style_tags 可以直接当配乐的风格描述。
 */
export async function generateCloudLyrics(request: CloudLyricsRequest): Promise<CloudLyricsResult> {
  const settings = await loadApiSettings()
  const fields = settings.providers.minimax?.fields ?? {}
  const apiKey = minimaxKey(fields)
  if (!apiKey) return { ok: false, message: 'AI 写词用的是 MiniMax 歌词生成，先去「API 配置 → MiniMax」填 API Key' }
  const prompt = (request.prompt ?? '').trim().slice(0, 2000)
  const lyrics = (request.lyrics ?? '').trim().slice(0, 3500)
  const body: Record<string, unknown> = { mode: lyrics ? 'edit' : 'write_full_song' }
  if (prompt) body.prompt = prompt
  if (lyrics) body.lyrics = lyrics
  if (request.title?.trim()) body.title = request.title.trim()
  const response = await httpLogged(
    'cloudMusic:lyrics',
    `${minimaxBase(fields)}/lyrics_generation`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      timeoutMs: 180_000
    },
    { slowMs: 30_000, data: { mode: body.mode, 描述字数: prompt.length } }
  )
  if (response.networkError) return { ok: false, message: `MiniMax 写词网络失败：${response.networkError}` }
  const json = (response.json ?? {}) as MinimaxBaseResp & { song_title?: string; style_tags?: string; lyrics?: string }
  const code = Number(json.base_resp?.status_code ?? (response.ok ? 0 : -1))
  if (!response.ok || code !== 0) {
    const hint = minimaxHint(code)
    return {
      ok: false,
      message: `MiniMax 写词失败 ${response.status}：${code} ${json.base_resp?.status_msg ?? brief(response.text)}${hint ? `（${hint}）` : ''}`
    }
  }
  const text = (json.lyrics ?? '').trim()
  if (!text) return { ok: false, message: `MiniMax 没有返回歌词：${brief(response.text)}` }
  return {
    ok: true,
    message: `已写好《${json.song_title || '无题'}》`,
    title: json.song_title?.trim() || undefined,
    styleTags: json.style_tags?.trim() || undefined,
    lyrics: text
  }
}
