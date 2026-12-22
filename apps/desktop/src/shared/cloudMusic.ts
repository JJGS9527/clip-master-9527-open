import type { ApiProviderId } from './apiSettings'

/**
 * 云端配乐接了哪些模型、每个模型收什么。
 *
 * 依据官方文档：
 * - MiniMax《音乐生成 (Music Generation)》《歌词生成 (Lyrics Generation)》：`POST /v1/music_generation`，同步返回整首。
 *   在线版（2026-10-21 读）多了 music-3.0（官方推荐，参数和 2.6 完全一样），并写明：**2026-08-20 起音乐生成、歌词生成
 *   不再对新用户开放，只有历史付费用户能继续用；限免的 music-3.0-free / music-2.6-free / music-cover-free 停止服务**；
 * - 千问《音乐生成Fun-Music API参考》：`POST /api/v1/services/audio/music/generation`，同步，邀测、只有北京地域。
 *
 * 渲染进程拿它决定配乐窗口里显示哪些开关（纯音乐 / 自动写词 / 男女声 / 参考音频），
 * 主进程拿它校验、拼请求 —— 两边共用一份规则，界面上能点的就是能发的。
 *
 * 停止服务的限免型号不登记（见 cloudMusicRetired）：老设置里还存着它们的，发请求前就说清楚，而不是拿一句厂商报错。
 */

export type CloudMusicFamily =
  /** MiniMax music-3.0 / music-2.6：歌词 + 风格 → 整首；可纯音乐、可按描述自动写词 */
  | 'minimax-music'
  /** MiniMax music-cover：参考音频 + 目标风格 → 翻唱 */
  | 'minimax-cover'
  /** 千问 Fun-Music：歌词，或只给描述（模型自己写词） */
  | 'fun-music'

export type CloudMusicSpec = {
  providerId: ApiProviderId
  family: CloudMusicFamily
  /** 能出纯音乐（无人声） */
  instrumental: boolean
  /** 歌词留空时能按描述自动写词 */
  autoLyrics: boolean
  /** 能选演唱者性别 */
  gender: boolean
  /** 必须给一段参考音频（翻唱） */
  needsReferenceAudio: boolean
  /** 给界面看的说明 */
  note: string
}

/** 云配乐接了的厂商（顺序 = 下拉框顺序） */
export const CLOUD_MUSIC_PROVIDERS: readonly ApiProviderId[] = ['minimax', 'qwen']

/** MiniMax 官方通知（在线版《音乐生成》顶部）：付费的音乐生成 / 歌词生成 2026-08-20 起不再对新用户开放 */
export const MINIMAX_MUSIC_PAID_ONLY = '2026-08-20 起只对历史付费用户开放，新账户调不通'

/** 停止服务的限免型号 → 同代的付费版（只用来提示，不自动换：限免换成付费是花钱的事，得用户自己选） */
const RETIRED_MUSIC: Record<string, string> = {
  'music-3.0-free': 'music-3.0',
  'music-2.6-free': 'music-2.6',
  'music-cover-free': 'music-cover'
}

/** 这个云配乐型号是不是已经停止服务；是的话返回一句能照着做的话，不是返回空串 */
export function cloudMusicRetired(providerId: string, modelId: string): string {
  const id = modelId.trim().toLowerCase()
  if (providerId !== 'minimax' || !RETIRED_MUSIC[id]) return ''
  return (
    `MiniMax 的限免音乐接口（music-3.0-free / music-2.6-free / music-cover-free）2026-08-20 起停止服务，「${id}」已经调不通。` +
    `历史付费用户可以换「${RETIRED_MUSIC[id]}」；新账户用不了 MiniMax 的音乐接口，请换千问 Fun-Music 或本地 YuE2`
  )
}

export function cloudMusicSpec(providerId: string, modelId: string): CloudMusicSpec | null {
  const id = modelId.trim().toLowerCase()
  if (!id) return null
  if (providerId === 'minimax') {
    if (id === 'music-3.0' || id === 'music-2.6') {
      return {
        providerId: 'minimax',
        family: 'minimax-music',
        instrumental: true,
        autoLyrics: true,
        gender: false,
        needsReferenceAudio: false,
        note:
          (id === 'music-3.0' ? 'MiniMax music-3.0（官方推荐）：' : 'MiniMax music-2.6（上一代）：') +
          `${MINIMAX_MUSIC_PAID_ONLY}。` +
          '歌词 + 风格出整首歌；勾「纯音乐」出无人声 BGM；歌词留空勾「自动写词」按风格描述写词。没有时长参数，长度由歌词决定'
      }
    }
    if (id === 'music-cover') {
      return {
        providerId: 'minimax',
        family: 'minimax-cover',
        instrumental: false,
        autoLyrics: false,
        gender: false,
        needsReferenceAudio: true,
        note:
          `MiniMax 翻唱：${MINIMAX_MUSIC_PAID_ONLY}。` +
          '给一段参考歌曲（6 秒–6 分钟），按「风格」重新演绎；歌词留空时从参考音频里识别原词'
      }
    }
    return null
  }
  if (providerId === 'qwen') {
    if (id === 'fun-music-v1' || id === 'fun-music-preview') {
      return {
        providerId: 'qwen',
        family: 'fun-music',
        instrumental: false,
        autoLyrics: true,
        gender: true,
        needsReferenceAudio: false,
        note:
          '千问 Fun-Music（邀测，要先在百炼模型广场申请开通，只有北京地域）。填了歌词就只按歌词唱、风格描述不生效；' +
          '歌词留空则按描述自动写词。没有纯音乐开关、没有时长参数'
      }
    }
    return null
  }
  return null
}

/** 出一首要填的东西（渲染进程 → 主进程） */
export type CloudMusicRequest = {
  providerId: string
  modelId: string
  /** 歌词，`\n` 分行，可带 [Verse] / [Chorus] 段落标签 */
  lyrics?: string
  /** 风格 / 情绪 / 场景描述（MiniMax 的 prompt；Fun-Music 歌词为空时的 prompt） */
  prompt?: string
  /** 纯音乐（只有 MiniMax music-3.0 / 2.6） */
  instrumental?: boolean
  /** 歌词为空时按描述自动写词 */
  autoLyrics?: boolean
  /** Fun-Music 的演唱者性别 */
  gender?: 'male' | 'female'
  /** 翻唱的参考音频（本地路径） */
  referenceAudioPath?: string
}

export type CloudMusicResult = {
  ok: boolean
  message: string
  path?: string
  /** 厂商回报的时长（秒） */
  durationSec?: number
  /** 厂商回的歌词（自动写词时有用：曲库里要显示真正唱的词） */
  lyrics?: string
}

/** MiniMax 歌词生成（`/v1/lyrics_generation`） */
export type CloudLyricsRequest = {
  /** 主题 / 风格；为空时官方随机写 */
  prompt: string
  /** 传了就保持这个歌名 */
  title?: string
  /** 现有歌词：给了就走「编辑 / 续写」 */
  lyrics?: string
}

export type CloudLyricsResult = {
  ok: boolean
  message: string
  title?: string
  /** 逗号分隔的风格标签，可以直接当 music_generation 的 prompt */
  styleTags?: string
  lyrics?: string
}

const CJK = /[\u3400-\u9fff\uf900-\ufaff]/

/** Fun-Music 非流式的歌词长度：中文 5–350 字符、英文 5–2000 字符 */
export function funMusicLyricsMax(lyrics: string): number {
  return CJK.test(lyrics) ? 350 : 2000
}

/**
 * 这组输入发出去会不会被拒；返回空串 = 可以发。
 *
 * 规则照文档的必填 / 长度表写，主进程发请求前、配乐窗口的按钮上各用一次 ——
 * 厂商的报错是一句英文 `invalid params`，这里能说清楚是哪一项。
 */
export function cloudMusicProblem(spec: CloudMusicSpec, input: CloudMusicRequest): string {
  const lyrics = (input.lyrics ?? '').trim()
  const prompt = (input.prompt ?? '').trim()
  if (spec.family === 'minimax-music') {
    if (prompt.length > 2000) return `风格描述最多 2000 字（现在 ${prompt.length}）`
    if (input.instrumental) return prompt ? '' : '纯音乐必须写风格描述（曲风、情绪、配器）'
    if (!lyrics) {
      if (input.autoLyrics) return prompt ? '' : '自动写词要先写一句描述（主题、曲风、情绪）'
      return '要写歌词；不想写就勾「自动写词」或「纯音乐」'
    }
    if (lyrics.length > 3500) return `歌词最多 3500 字（现在 ${lyrics.length}）`
    return ''
  }
  if (spec.family === 'minimax-cover') {
    if (!(input.referenceAudioPath ?? '').trim()) return '翻唱要先选一段参考歌曲（6 秒–6 分钟，≤50MB）'
    if (prompt.length < 10 || prompt.length > 300) return `翻唱的风格描述要 10–300 字（现在 ${prompt.length}）`
    if (lyrics && (lyrics.length < 10 || lyrics.length > 1000)) {
      return `翻唱的歌词要 10–1000 字（现在 ${lyrics.length}）；留空则从参考音频里识别原词`
    }
    return ''
  }
  // fun-music
  if (lyrics) {
    const max = funMusicLyricsMax(lyrics)
    if (lyrics.length < 5 || lyrics.length > max) {
      return `Fun-Music 的歌词要 5–${max} 字（现在 ${lyrics.length}）${max === 350 ? '：中文歌词上限 350 字，长歌请拆成两首' : ''}`
    }
    return ''
  }
  if (!prompt) return '歌词和描述至少写一样（只写描述时模型自己写词）'
  if (prompt.length > 2000) return `描述最多 2000 字（现在 ${prompt.length}）`
  return ''
}
