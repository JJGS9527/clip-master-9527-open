/**
 * AI 剪辑配乐的三个渠道（设置 → AI 剪辑 → 配乐「AI 用哪个配乐渠道」）。一条片子只用选中的一个，不混用：
 *
 * - `ai`：AI 生成 —— 钢琴卷帘编曲（add_music_bed，AI 逐音编曲 / 风格模板）和 AI 音乐模型（generate_music）算一个渠道；
 * - `external`：外部资产里的音乐（程序目录 外部资产\音乐，用户自己放的曲子）；
 * - `free`：无版权音乐（随安装包的 CC0 曲库，素材\无版权音乐，见 shared/freeMusic.ts）。
 *
 * add_music_bed 按渠道走：ai 渠道照旧编曲；另外两个渠道从本渠道的曲子里按风格挑一首，铺到配乐轨并按小节适配到要的长度。
 * 选中的渠道里没有曲子时明确报出来，不去别的渠道拿。这里只放纯函数（主进程、渲染进程、脚本都能用）。
 */
import { MG_MUSIC_STYLES, matchMusicStyle } from './mgMusicStyles'

export const MUSIC_CHANNELS = ['ai', 'external', 'free'] as const
export type MusicChannel = (typeof MUSIC_CHANNELS)[number]

/** 默认 = 无版权音乐（用户 12-04 决定）；老存档没有这一项的也按它走 */
export const DEFAULT_MUSIC_CHANNEL: MusicChannel = 'free'

export const MUSIC_CHANNEL_LABEL: Record<MusicChannel, string> = {
  ai: 'AI 生成（钢琴卷帘编曲 / AI 音乐模型）',
  external: '外部资产音乐',
  free: '无版权音乐'
}

/** 给模型看的短名 */
export const MUSIC_CHANNEL_SHORT: Record<MusicChannel, string> = {
  ai: 'AI 生成',
  external: '外部资产音乐',
  free: '无版权音乐'
}

export function isMusicChannel(value: unknown): value is MusicChannel {
  return typeof value === 'string' && (MUSIC_CHANNELS as readonly string[]).includes(value)
}

/** 风格 id → 中文名（tech → 科技） */
export function musicStyleLabel(id: string): string {
  return MG_MUSIC_STYLES.find((style) => style.id === id)?.label ?? id
}

/**
 * 文件名 / 文件夹名 / 描述里常见、但风格别名表（mgMusicStyles 的 aliases）里没有的词。
 * 外部资产的曲子没有风格标签，只能从这些文字猜。
 */
const EXTRA_STYLE_WORDS: Record<string, string[]> = {
  tech: ['科技感', '互联网', '数据', '机器', 'synth', 'techno', 'house', 'trance', 'dubstep', 'robot'],
  pop: ['快乐', '开心', '欢快', 'vlog', '日常', '旅行', 'ukulele', '尤克里里', 'cheerful', 'positive', 'summer', 'fun'],
  warm: ['钢琴', '感动', '浪漫', '爱情', '悲伤', '伤感', '回忆', 'piano', 'romantic', 'love', 'sad', 'sentimental', 'acoustic', 'guitar', 'tender'],
  lofi: ['轻松', '休闲', '咖啡馆', 'study', 'sleep', 'lofi hip hop', 'mellow'],
  cinematic: ['预告', '战斗', '英雄', '凯旋', '管弦', 'battle', 'hero', 'triumph', 'orchestra', 'dramatic', 'action', 'drama'],
  corporate: ['公司', '发布会', '产品', '广告', 'commercial', 'advertising', 'motivational', 'success'],
  playful: ['滑稽', '逗', '幽默', '萌宠', 'comedy', 'comic', 'silly', 'goofy', 'circus'],
  '8bit': ['电玩', '街机', 'bit', 'nes'],
  chinese: ['古筝', '二胡', '笛子', '琵琶', '江南', '武侠', 'erhu', 'guzheng', 'japanese', 'koto'],
  ambient: ['自然', '风景', '放空', '睡眠', 'meditation', 'relax', 'nature', 'drone', 'pad'],
  suspense: ['恐怖', '惊悚', '诡异', '侦探', '追逐', 'horror', 'creepy', 'scary', 'spooky', 'detective', 'chase', 'crime'],
  jazz: ['蓝调', '放克', '萨克斯', '酒吧', 'funk', 'blues', 'swing', 'lounge', 'sax', 'bossa'],
  news: ['新闻联播', '栏目', '片头曲', 'intro', 'theme', 'headline']
}

/** 小写，`-_./\` 统一成空格（「Lo-Fi_Chill.mp3」和别名「lo-fi」才对得上） */
const norm = (text: string): string =>
  text
    .trim()
    .toLowerCase()
    .replace(/[_\-./\\]+/g, ' ')
    .replace(/\s+/g, ' ')

/**
 * 从一段文字（文件名、文件夹名、描述）猜配乐风格，按命中次数从多到少。
 * 一个都猜不出返回空数组（这首曲子只在不限风格时才会被挑到）。
 */
export function musicStylesOfText(text: string): string[] {
  const hay = norm(text)
  if (!hay) return []
  const scores = new Map<string, number>()
  for (const style of MG_MUSIC_STYLES) {
    const words = [style.id, ...style.aliases, ...(EXTRA_STYLE_WORDS[style.id] ?? [])].map(norm).filter((w) => w.length >= 2)
    let hits = 0
    for (const word of new Set(words)) {
      // 英文词按词边界比（「pop」不算进「popcorn」），中文直接包含
      const ascii = /^[a-z0-9 ]+$/.test(word)
      if (ascii ? new RegExp(`(^|[^a-z0-9])${word}([^a-z0-9]|$)`).test(hay) : hay.includes(word)) hits += 1
    }
    if (hits) scores.set(style.id, hits)
  }
  return [...scores.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id)
}

/** 把对话里给的风格（id / 中文 / 英文）换成风格 id；认不出返回空串 */
export function musicStyleIdOf(text: string | undefined): string {
  return matchMusicStyle(text)?.id ?? ''
}

export type ChannelTrack = {
  id: string
  name: string
  styles: string[]
  /** 时长（秒）；不知道就不填 */
  durationSec?: number
}

/** Bounded channel history, oldest first. Keep the style filter and explicit requests authoritative. */
export function musicRotationKey(track: ChannelTrack): string {
  const title = track.name.normalize('NFKC').trim().toLowerCase()
    .replace(/\.(?:ogg|mp3|wav|flac|m4a)$/i, '').replace(/\s*\[[\w-]{8,}\]$/, '')
    .replace(/\s*[\[(]?(?:loop|instrumental|short|full|edit|cut|take|version|副本)\s*\d*[\])]?\s*$/i, '').trim()
  return title || track.id
}
export function recentMusic(channel:string, placed?:ChannelTrack):string[] {
  const key = 'editor2/recentMusic/1/' + channel
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key) || '[]')
    const recent:string[] = Array.isArray(raw) ? raw.filter(x => typeof x === 'string').slice(-64) : []
    if (!placed) return recent
    const name = musicRotationKey(placed)
    const next = [...recent.filter(k => k !== name), name].slice(-64)
    localStorage.setItem(key, JSON.stringify(next))
    return next
  } catch { return [] }
}

export type TrackPick<T extends ChannelTrack> = {
  track: T
  /** 这首是不是按要的风格挑中的 */
  styleMatched: boolean
  /** 本渠道里有这个风格的曲子数（没要风格时是全部） */
  styleCount: number
}

function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/**
 * 从一个渠道的曲子里挑一首：
 * 1. 要了风格就只在有这个风格的曲子里挑（风格排在第一位的优先）；本渠道一首都没有时退到全部曲子，styleMatched = false 由调用方报出来；
 * 2. 这条时间线上已经用过的曲子往后放（分段配乐时每段换一首）；
 * 3. 时长：比要的长度短太多（要循环好几遍）或长太多的往后放；
 * 4. 剩下同分的按 seed 定一首 —— 同样的请求总是挑到同一首，换个 seed（标题 / 起点）就换一首。
 */
export function pickChannelTrack<T extends ChannelTrack>(
  tracks: T[],
  options: { style?: string; durationSec: number; seed: string; avoid?: Iterable<string>; recent?: readonly string[] }
): TrackPick<T> | null {
  if (!tracks.length) return null
  const want = options.style ?? ''
  const avoid = new Set(options.avoid ?? [])
  const withStyle = want ? tracks.filter((track) => track.styles.includes(want)) : tracks
  let pool = withStyle.length ? withStyle : tracks
  if (options.recent?.length) {
    const free = pool.filter(t => !avoid.has(t.id))
    if (free.length) pool = free
    // Do not replace a full score with a sting just to get an unused name.
    const full = pool.filter(t => !t.durationSec || t.durationSec >= Math.min(45, options.durationSec * .35))
    if (full.length) pool = full
    const history = options.recent
    const rank = pool.map(t => history.lastIndexOf(musicRotationKey(t)))
    const oldest = Math.min(...rank)
    pool = pool.filter((_,i) => rank[i] === oldest)
  }
  const target = Math.max(1, options.durationSec)
  const score = (track: T): number => {
    let s = 0
    if (want && track.styles[0] === want) s += 2
    else if (want && track.styles.includes(want)) s += 1
    if (avoid.has(track.id)) s -= 4
    const d = track.durationSec
    if (d && d > 0) {
      if (d < target * 0.35) s -= 2
      else if (d < target * 0.6) s -= 1
      if (d > target * 6 && d > 240) s -= 1
    }
    return s
  }
  const ranked = pool.map((track) => ({ track, s: score(track) }))
  const best = Math.max(...ranked.map((row) => row.s))
  const top = ranked.filter((row) => row.s === best).map((row) => row.track)
  const track = top[hash(options.seed) % top.length]
  return { track, styleMatched: Boolean(want) && withStyle.length > 0, styleCount: withStyle.length }
}
