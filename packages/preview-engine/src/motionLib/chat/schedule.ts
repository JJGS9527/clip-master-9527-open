/**
 * 微信聊天剪辑（chat-wechat）：消息表的格式、每条消息几秒出现、镜头什么时候移过去 / 推近（只在左右换边时）/ 退回，以及选项表。
 *
 * 动效画的时候用它，AI 工具 make_wechat_chat 写消息表、给每条消息配提示音也用同一份 ——
 * 声音和画面一刀不差。纯函数、不碰画布。
 */

export const CHAT_ID = 'chat-wechat'

/** 一条消息（消息表里存的是短键 JSON，见 parseChatMsgs） */
export type ChatMsg = {
  /** 'l' = 左边（对方：口播字幕），'r' = 右边（我：插进来的图片 / 视频） */
  side: 'l' | 'r'
  /** 出现的时刻（秒，相对片段起点） */
  at: number
  /** 文字消息 */
  text?: string
  /** 图片 / 视频消息：工程素材 id */
  asset?: string
  media?: 'video' | 'image'
  /** 素材宽高（定消息框比例；缺了按 16:9） */
  w?: number
  h?: number
  /** 视频：片段第几秒开始播（比镜头到得早一点点） */
  play?: number
  /** 视频：开播那一刻素材里的秒 */
  from?: number
  /** 视频：播多久（秒），之后停在最后一帧 */
  dur?: number
}

/** 时间相关的默认值（动效参数表和工具共用这一份） */
export const CHAT_DEFAULTS = {
  /** 左右换边时推近到多少倍（1 = 不推） */
  zoom: 1.32,
  /** 移到新消息用多久（秒） */
  move: 0.34,
  /** 推近 / 退回各用多久（秒，挤在片尾时按比例缩短） */
  rise: 0.42,
  fall: 0.36,
  /** 视频消息比镜头到得早多少秒开始出现、开播 */
  lead: 0.3,
  /** 气泡弹出用多久（秒） */
  pop: 0.26
} as const

export const CHAT_THEMES: Array<[string, string]> = [
  ['light', '浅色（微信默认）'],
  ['dark', '深色模式']
]

export const CHAT_LAYOUTS: Array<[string, string]> = [
  ['auto', '按画幅（竖屏手机 / 横屏电脑版）'],
  ['phone', '手机'],
  ['desktop', '电脑版窗口']
]

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined)
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v)

/**
 * 消息表：JSON 数组，短键 { s:'l'|'r', t:出现秒, x:字, a:素材id, k:'v'|'i', w, h, p:开播秒, i:开播时素材秒, d:播多久 }。
 * 解析失败 / 缺字段的条目丢掉，按出现时刻排序（同一时刻保持原顺序）。
 */
export function parseChatMsgs(raw: unknown): ChatMsg[] {
  if (typeof raw !== 'string' || !raw.trim()) return []
  let list: unknown
  try {
    list = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(list)) return []
  const out: Array<ChatMsg & { order: number }> = []
  list.forEach((item, order) => {
    if (!item || typeof item !== 'object') return
    const o = item as Record<string, unknown>
    const at = num(o.t)
    if (at === undefined) return
    const side = o.s === 'r' ? 'r' : 'l'
    const asset = str(o.a)
    const text = str(o.x)?.trim()
    if (asset) {
      const media = o.k === 'v' ? 'video' : 'image'
      out.push({
        side,
        at: Math.max(0, at),
        asset,
        media,
        w: num(o.w),
        h: num(o.h),
        play: media === 'video' ? num(o.p) ?? at : undefined,
        from: media === 'video' ? Math.max(0, num(o.i) ?? 0) : undefined,
        dur: media === 'video' ? Math.max(0.05, num(o.d) ?? 3) : undefined,
        order
      })
      return
    }
    if (!text) return
    out.push({ side, at: Math.max(0, at), text: Array.from(text).slice(0, 400).join(''), order })
  })
  out.sort((a, b) => a.at - b.at || a.order - b.order)
  return out.map(({ order: _order, ...m }) => m)
}

/** 写回消息表（工具用）：只写有用的键，数字留三位小数 */
export function stringifyChatMsgs(msgs: ChatMsg[]): string {
  const r3 = (v: number): number => Math.round(v * 1000) / 1000
  return JSON.stringify(
    msgs.map((m) => {
      const o: Record<string, string | number> = { s: m.side, t: r3(m.at) }
      if (m.asset) {
        o.a = m.asset
        o.k = m.media === 'video' ? 'v' : 'i'
        if (m.w) o.w = Math.round(m.w)
        if (m.h) o.h = Math.round(m.h)
        if (m.media === 'video') {
          o.p = r3(m.play ?? m.at)
          o.i = r3(m.from ?? 0)
          o.d = r3(m.dur ?? 3)
        }
      } else if (m.text) o.x = m.text
      return o
    })
  )
}

/** 第 t 秒最新的一条消息（-1 = 一条都还没出现） */
export function chatLatestAt(msgs: ChatMsg[], t: number): number {
  let lo = 0
  let hi = msgs.length - 1
  let hit = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (msgs[mid].at <= t) {
      hit = mid
      lo = mid + 1
    } else hi = mid - 1
  }
  return hit
}

export type ChatBeat = {
  /** 最新的一条消息（-1 = 还没有） */
  idx: number
  /** 移到这一条的进度 0..1（列表往上滚、镜头跟过去） */
  move: number
  /** 推近程度 0..1（乘上「推近幅度」；只有左右换边的那几段不是 0） */
  push: number
}

type BeatOpt = { move?: number; rise?: number; fall?: number }

/** 镜头推着的一段（秒，相对片段起点）：s 开始推近，e 退回到正常 */
export type ChatPushWindow = { s: number; e: number }

/** 一次推近至少停这么久（秒）：换边那条后面紧跟着同一边的话，镜头推着跟过去，不刚推到就缩回 */
const PUSH_MIN_HOLD = 0.4
/** 两段推近中间回到正常不到这么久（秒）就连成一段：不然刚退回又推近，镜头一抽一抽的 */
const PUSH_MERGE_GAP = 0.6

const io2 = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2)
const out3 = (t: number): number => 1 - Math.pow(1 - t, 3)

const pushCache = new WeakMap<readonly ChatMsg[], { key: string; wins: ChatPushWindow[] }>()

/**
 * 镜头哪几段推近：只在左右换边的时候 —— 这条消息和上一条不在同一边（对方说完、我发图 / 视频；我发完、对方接着说）。
 * 同一边接着说下去只移（列表往上滚），不推；第一条消息不算换边，也不推。
 * 一段从换边那条移到位开始推；左右一直交替就一直推着、镜头在两边之间跟过去；
 * 接着同一边的下一条来之前退回正常（至少推够「推近 + 停 0.4 秒 + 退回」，不够就推着跟过去再退）。
 * 两段挨得太近连成一段；最后一段推到片段结束前再退回。消息表不变时结果缓存着（每帧都要查）。
 */
export function chatPushWindows(msgs: readonly ChatMsg[], D: number, opt: BeatOpt = {}): ChatPushWindow[] {
  const moveSec = Math.max(0.05, opt.move ?? CHAT_DEFAULTS.move)
  const R = opt.rise ?? CHAT_DEFAULTS.rise
  const F = opt.fall ?? CHAT_DEFAULTS.fall
  const key = `${D}|${moveSec}|${R}|${F}`
  const hit = pushCache.get(msgs)
  if (hit && hit.key === key) return hit.wins
  const raw: ChatPushWindow[] = []
  for (let i = 1; i < msgs.length; i += 1) {
    if (msgs[i].side === msgs[i - 1].side) continue
    // 从换边的这一条往后，左右一直交替的都算这一段
    let r = i
    while (r + 1 < msgs.length && msgs[r + 1].side !== msgs[r].side) r += 1
    const s = msgs[i].at + moveSec * 0.75
    const next = r + 1 < msgs.length ? msgs[r + 1].at : D
    const e = Math.min(D, Math.max(next, s + R + PUSH_MIN_HOLD + F))
    if (e - s >= 0.3) raw.push({ s, e })
    i = r
  }
  const wins: ChatPushWindow[] = []
  for (const w of raw) {
    const last = wins[wins.length - 1]
    if (last && w.s - last.e < PUSH_MERGE_GAP) last.e = Math.max(last.e, w.e)
    else wins.push({ ...w })
  }
  pushCache.set(msgs, { key, wins })
  return wins
}

/** 第 t 秒推近了多少（0..1）：推近 / 退回各一段缓动，中间停住；挤在片尾的那段推得浅一点、快一点 */
function pushAt(wins: ChatPushWindow[], t: number, opt: BeatOpt): number {
  const R = opt.rise ?? CHAT_DEFAULTS.rise
  const F = opt.fall ?? CHAT_DEFAULTS.fall
  for (const w of wins) {
    if (t < w.s) break
    if (t >= w.e) continue
    const room = w.e - w.s
    const rise = Math.min(R, room * 0.42)
    const fall = Math.min(F, room * 0.42)
    // 推多深：够一整套（推近 + 停 0.2 秒 + 退回）才推满，越挤越浅（最浅三成）
    const amp = clamp((room - 0.3) / (R + F + 0.2 - 0.3), 0.3, 1)
    const k = t < w.s + rise ? io2((t - w.s) / rise) : t > w.e - fall ? io2((w.e - t) / fall) : 1
    return k * amp
  }
  return 0
}

/**
 * 镜头节拍：每来一条新消息，镜头都移过去（列表往上滚到它）；只有左右换边的时候才推近一下、再退回正常（见 chatPushWindows）。
 * 推着的时候来了新消息（左右来回聊），镜头推着从上一条跟到这一条。
 */
export function chatBeat(msgs: ChatMsg[], t: number, D: number, opt: BeatOpt = {}): ChatBeat {
  const idx = chatLatestAt(msgs, t)
  if (idx < 0) return { idx, move: 0, push: 0 }
  const moveSec = Math.max(0.05, opt.move ?? CHAT_DEFAULTS.move)
  const move = out3(clamp((t - msgs[idx].at) / moveSec, 0, 1))
  return { idx, move, push: pushAt(chatPushWindows(msgs, D, opt), t, opt) }
}

/** 视频消息在第 t 秒该画素材里的哪一秒；hold = 停在同一帧（还没开播 / 播完了） */
export function chatVideoSec(m: ChatMsg, t: number): { sec: number; hold: boolean; playing: boolean } {
  const play = m.play ?? m.at
  const from = m.from ?? 0
  const dur = m.dur ?? 3
  if (t < play) return { sec: from, hold: true, playing: false }
  if (t >= play + dur) return { sec: Math.max(from, from + dur - 1 / 30), hold: true, playing: false }
  return { sec: from + (t - play), hold: false, playing: true }
}

/** 视频时长标签（WeChat 那样：0:07 / 1:32） */
export function chatDurationLabel(sec: number): string {
  const s = Math.max(1, Math.round(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** 每条消息出现的时刻（工具配提示音用）：左边 = 收到，右边 = 发出 */
export function chatCueTimes(msgs: ChatMsg[]): Array<{ at: number; side: 'l' | 'r'; media: boolean }> {
  return msgs.map((m) => ({ at: m.at, side: m.side, media: Boolean(m.asset) }))
}
