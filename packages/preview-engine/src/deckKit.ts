/**
 * 人物聚焦 / 人像排版 整片版式底板（fx-eb1-s* / fx-eb2-s*）共用的纯函数：
 * - 版式编排时间串 beats 的解析（parseDeckBeats）和「这一刻在哪个状态、过渡到哪了」（deckStateAt）；
 * - 矩形插值和缓动表（smooth / snappy / back / twoStage / quart）；
 * - 真人窗取景：deckFocus 把「脸中心在窗口高度的哪儿」（faceAt）换算成 hostCrop 认的取景中心；
 * - deckMapSource：工具侧用同一套裁切数学，把源画面 0..1 的点（人脸框）换算到成片坐标。
 *
 * 模块顶层不碰 DOM，node 里能直接打包测（tmp-audit/editor12/planner-test.mjs）。
 */
import { hostCrop, type Focus } from './fxEb7TfLayout'
import { isShortVideoPortrait, PORTRAIT_CAPTION_BOTTOM, PORTRAIT_CAPTION_TOP } from './subtitleLayout'

/** 画面比例矩形 [x0, y0, x1, y1] */
export type Rect = [number, number, number, number]
type PxBox = { x: number; y: number; w: number; h: number }

/** 底板的版式状态（各风格的几何见 fxEb1Deck.ts / fxEb2Deck.ts） */
export type DeckState = 'talk' | 'wide' | 'close' | 'mat' | 'pair' | 'title' | 'cards' | 'cover' | 'x' | 'blank'
export const DECK_STATES: readonly DeckState[] = ['talk', 'wide', 'close', 'mat', 'pair', 'title', 'cards', 'cover', 'x', 'blank']

/**
 * wide = 正讲、这会儿没插素材 / 排版区零件：主画面占满版面，只留一圈纸边当风格的边框。
 * 以前取正讲窗和排版区的外接框、再夹宽高比并且下沿停在字幕带上沿，结果是纸面正中一个中号窗、
 * 左右和下面 20% 都是空纸（e1-s1 实测这种状态占片长 61%）。
 * 现在按短边留同样宽的纸边（横屏约 2.5% 高、竖屏约 4% 宽），下沿不再让字幕带：
 * 字幕直接压在画面上，编排器把 wide 段的字幕分到「画面白字」组。
 * host / column / band 保留在签名里，给以后按风格微调纸边用。
 */
export function wideHostRect(host: Rect, column: Rect | undefined, aspect: number, _band: number): Rect {
  if (!column) return host
  const a = aspect > 0 ? aspect : 16 / 9
  // 纸边：横屏按画面高的 2.5%，竖屏按画面宽的 4%，换成另一条边的比例后四边像素一样宽
  const gy = a >= 1.25 ? 0.025 : 0.04 * a
  const gx = gy / a
  return [gx, gy, 1 - gx, 1 - gy]
}
/** 简写「秒,秒,秒」默认的轮换顺序 */
export const DECK_DEFAULT_ORDER: readonly DeckState[] = ['talk', 'close', 'mat', 'pair']

/** 一行编排：t 秒（相对底板片段起点）进入 state；mat = 写了 @（要素材）；arg = 状态名后面的其余文字（如 title 02 的「02」） */
export type DeckBeat = { t: number; state: DeckState; mat: boolean; arg: string; hard?: boolean }

const c01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)

/**
 * 解析 beats：
 * - 完整写法「秒 状态[ 参数]|秒 状态[ 参数]|…」，秒数可省（当 0 秒）；状态名按前缀匹配（「close重点close…」读出 close）；不认识的行忽略。
 * - 简写「秒,秒,秒」：0 秒是 order[0]，之后每个时刻按 order 轮换到下一个（talk → close → mat → pair → talk…）。
 * - 空串 = 没有行（整段 talk）。结果按时间排好（同一时刻保持书写顺序）。
 */
export function parseDeckBeats(raw: string, order: readonly DeckState[] = DECK_DEFAULT_ORDER): DeckBeat[] {
  const src = String(raw ?? '').trim()
  if (!src) return []
  const seq = order.length ? order : DECK_DEFAULT_ORDER
  if (/^[\d.,\s]+$/.test(src) && /\d/.test(src)) {
    const times = src
      .split(',')
      .map((s) => parseFloat(s))
      .filter((x) => Number.isFinite(x) && x >= 0)
      .sort((a, b) => a - b)
    const out: DeckBeat[] = [{ t: 0, state: seq[0], mat: seq[0] === 'mat' || seq[0] === 'pair', arg: '' }]
    let idx = 0
    for (const t of times) {
      if (t <= 1e-3) continue
      idx += 1
      const state = seq[idx % seq.length]
      out.push({ t, state, mat: state === 'mat' || state === 'pair', arg: '' })
    }
    return out
  }
  const out: Array<DeckBeat & { i: number }> = []
  src.split('|').forEach((part, i) => {
    const m = /^\s*(\d+(?:\.\d+)?)?\s*([\s\S]*)$/.exec(part)
    if (!m) return
    const t = m[1] !== undefined ? parseFloat(m[1]) : 0
    const body = (m[2] ?? '').trim()
    const low = body.toLowerCase()
    const state = DECK_STATES.find((s) => low.startsWith(s))
    if (!state || !Number.isFinite(t)) return
    const rest = body.slice(state.length).trim()
    const clean = rest.replace(/@/g, '').trim()
    const hard = /^!(?:\s|$)/.test(clean)
    out.push({ t, state, mat: rest.includes('@'), arg: hard ? clean.slice(1).trim() : clean, ...(hard ? { hard } : {}), i })
  })
  return out.sort((a, b) => a.t - b.t || a.i - b.i).map(({ i: _i, ...b }) => b)
}

/** 这一刻的版式：from → to，k = 过渡进度（0..1，未套缓动）；beat = 当前所在的那一行（没有行时 null） */
export type DeckAt = { from: DeckState; to: DeckState; k: number; beat: DeckBeat | null; prev: DeckBeat | null; index: number; age: number; next: number }

/**
 * t 秒时在哪个状态。第一行之前是 talk。从 / 到 x、blank 不插值（直接切，k = 1）；
 * 0 秒处的第一行也直接到位（片子开头就是这个状态，由开场动画负责入场）。
 * next = 下一行的时刻（没有下一行时 Infinity）。
 */
export function deckStateAt(rows: readonly DeckBeat[], t: number, morphSec: number): DeckAt {
  let index = -1
  for (let i = 0; i < rows.length; i += 1) if (rows[i].t <= t + 1e-6) index = i
  const next = index + 1 < rows.length ? rows[index + 1].t : Infinity
  if (index < 0) return { from: 'talk', to: 'talk', k: 1, beat: null, prev: null, index: -1, age: t, next: rows.length ? rows[0].t : Infinity }
  const beat = rows[index]
  const prev = index > 0 ? rows[index - 1] : null
  const from: DeckState = prev ? prev.state : 'talk'
  const to = beat.state
  const age = Math.max(0, t - beat.t)
  const cut = beat.hard || from === 'x' || from === 'blank' || to === 'x' || to === 'blank' || (!prev && beat.t <= 1e-3)
  const k = cut || from === to ? 1 : c01(age / Math.max(0.01, morphSec))
  return { from, to, k, beat, prev, index, age, next }
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export function lerpRect(a: Rect, b: Rect, k: number): Rect {
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k), lerp(a[3], b[3], k)]
}

// ── 缓动 ──────────────────────────────────────────────────────────────

export type DeckEase = 'smooth' | 'snappy' | 'back' | 'twoStage' | 'quart'

export const easeInOutCubic = (x: number): number => {
  const t = c01(x)
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}
export const easeOutExpo = (x: number): number => {
  const t = c01(x)
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)
}
export const easeOutQuart = (x: number): number => 1 - Math.pow(1 - c01(x), 4)
export const easeInOutQuart = (x: number): number => {
  const t = c01(x)
  return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2
}

/** easeOutBack 的回弹系数 c，使最高冲过头 over（0.04 = 冲到 1.04） */
const backC = new Map<number, number>()
function backCoef(over: number): number {
  const o = Math.max(0, Math.min(0.3, over))
  const key = Math.round(o * 1e4)
  const hit = backC.get(key)
  if (hit !== undefined) return hit
  // 最大冲过头 = 4c³ / (27 (c+1)²)，单调递增：二分
  let lo = 0
  let hi = 4
  for (let i = 0; i < 40; i += 1) {
    const c = (lo + hi) / 2
    if ((4 * c * c * c) / (27 * (c + 1) * (c + 1)) < o) lo = c
    else hi = c
  }
  const c = (lo + hi) / 2
  backC.set(key, c)
  return c
}
export function easeOutBack(x: number, over = 0.04): number {
  const t = c01(x)
  const c = backCoef(over)
  const p = t - 1
  return 1 + (c + 1) * p * p * p + c * p * p
}

/** 一维缓动（开场、淡入淡出用）。twoStage 在一维里按 easeOutQuart */
export function deckEase(name: string, x: number, over = 0.04): number {
  switch (name) {
    case 'snappy':
      return easeOutExpo(x)
    case 'back':
      return easeOutBack(x, over)
    case 'twoStage':
      return easeOutQuart(x)
    case 'quart':
      return easeInOutQuart(x)
    default:
      return easeInOutCubic(x)
  }
}

/** 矩形按缓动插值。twoStage：先横向（前 55%）再纵向（后 45%），各段 easeOutQuart */
export function easeRect(a: Rect, b: Rect, k: number, name: string, over = 0.04): Rect {
  if (k >= 1) return b
  if (k <= 0) return a
  if (name === 'twoStage') {
    const kx = easeOutQuart(k / 0.55)
    const ky = easeOutQuart((k - 0.55) / 0.45)
    return [lerp(a[0], b[0], kx), lerp(a[1], b[1], ky), lerp(a[2], b[2], kx), lerp(a[3], b[3], ky)]
  }
  return lerpRect(a, b, deckEase(name, k, over))
}

/** 矩形的下沿夹在 band 以内（回弹冲过头时不进字幕带），上沿不出画 */
export function clampRect(r: Rect, band: number): Rect {
  const y1 = Math.min(r[3], band)
  const y0 = Math.max(0, Math.min(r[1], y1 - 0.001))
  return [Math.max(0, r[0]), y0, Math.min(1, r[2]), y1]
}

export function mirrorRect(r: Rect): Rect {
  return [1 - r[2], r[1], 1 - r[0], r[3]]
}

// ── 竖屏字幕位（离底部约 1/3 高） ────────────────────────────────────

/**
 * 竖屏短视频（9:16、3:4）字幕放在离底部约 1/3 高的位置（subtitleLayout 的 PORTRAIT_CAPTION_*，中心 0.632），
 * 底部留给平台的按钮和文案。以前人物聚焦 / 2 的纸面底板竖屏表都按「字幕在 0.79–0.90」画，
 * 工具再把字幕抬到 0.632 并垫一块深色底，于是字幕压在排版区、素材小窗和图注上。
 * 这里把竖屏版面整体改排成三层：上层（主画面 / 素材，0.045–0.56）、字幕位、下层（排版区、图注、小窗，0.707–0.925）。
 * 规则：
 * - 按纵向重叠把区域分成上下两组，面积最大的主窗（host / mat / 卡片）所在那组放上层，另一组放下层（顺序可能对调）；
 *   每组纵向按比例放进自己那一层（最多拉高 1.25 倍，不硬撑满），横向位置不变。
 * - 主画面很高（> 0.62）或调用方说 full（近景）：主画面铺满（上下各留 3.5%），字幕压在画面上；
 *   别的区域碰到字幕位的挪到字幕位上面或下面。
 * - block / tag 跟着 host 走同一个变换；chrome（页眉、日期等装饰）按离得最近的那组变换。
 */
export const SLOT_UPPER: readonly [number, number] = [0.045, PORTRAIT_CAPTION_TOP - 0.022]
export const SLOT_LOWER: readonly [number, number] = [PORTRAIT_CAPTION_BOTTOM + 0.025, 0.925]
/** 字幕位（含上下各 0.012 的留白）：别的区域都不进 */
export const SLOT_BAND: Rect = [0, PORTRAIT_CAPTION_TOP - 0.012, 1, PORTRAIT_CAPTION_BOTTOM + 0.012]
export const verticalSlot = (aspect: number): boolean => isShortVideoPortrait(aspect)
const isRect = (v: unknown): v is Rect => Array.isArray(v) && v.length === 4 && v.every((x) => typeof x === 'number' && Number.isFinite(x))
const FOLLOW_HOST = new Set(['block', 'tag'])
const PRIMARY = ['host', 'hostFrame', 'mat', 'matFrame', 'card', 'cards', 'slab']
type YMap = (y: number) => number
const mapY = (r: Rect, f: YMap): Rect => [r[0], f(r[1]), r[2], f(r[3])]
function tierMap(from: [number, number], to: readonly [number, number]): YMap {
  const h0 = Math.max(1e-3, from[1] - from[0])
  const k = Math.min(1.25, (to[1] - to[0]) / h0)
  return (y) => to[0] + (y - from[0]) * k
}
/** 区域碰到字幕位时挪开：中心在字幕位上面的往上推，在下面的往下推（不出画） */
function outOfSlot(r: Rect): Rect {
  if (r[3] <= SLOT_BAND[1] || r[1] >= SLOT_BAND[3]) return r
  const h = r[3] - r[1]
  const c = (r[1] + r[3]) / 2
  if (c < (SLOT_BAND[1] + SLOT_BAND[3]) / 2) {
    const y1 = SLOT_BAND[1] - 0.006
    return [r[0], Math.max(0.02, y1 - h), r[2], y1]
  }
  const y0 = SLOT_BAND[3] + 0.006
  return [r[0], y0, r[2], Math.min(0.975, y0 + h)]
}

export function slotGeom<T extends { host: Rect | null; chrome?: Rect[]; subBand?: Rect }>(geom: T, aspect: number, opts: { full?: boolean } = {}): T {
  if (!verticalSlot(aspect)) return geom
  const g = geom as unknown as Record<string, unknown>
  const out: Record<string, unknown> = { ...g, subBand: [...SLOT_BAND] }
  const keys = Object.keys(g).filter((k) => k !== 'chrome' && k !== 'subBand' && !FOLLOW_HOST.has(k) && isRect(g[k]))
  const host = isRect(g.host) ? g.host : null
  const chrome = Array.isArray(g.chrome) ? (g.chrome as unknown[]).filter(isRect) : []
  // 主画面铺满：近景，或者本来就是整版人像
  if (host && (opts.full || host[3] - host[1] > 0.62)) {
    const top = Math.min(host[1], 0.035)
    const bottom = Math.max(host[3], 0.965)
    out.host = [host[0], top, host[2], bottom]
    for (const k of keys) if (k !== 'host' && k !== 'hostFrame') out[k] = outOfSlot(g[k] as Rect)
    for (const k of [...FOLLOW_HOST, 'hostFrame']) {
      const r = g[k]
      if (!isRect(r)) continue
      // 拍立得外框跟着照片区一起拉长，白边宽度不变
      out[k] = k === 'hostFrame' ? [r[0], Math.max(0, top - (host[1] - r[1])), r[2], Math.min(1, bottom + (r[3] - host[3]))] : outOfSlot(r)
    }
    out.chrome = chrome.map(outOfSlot)
    return out as unknown as T
  }
  if (!keys.length) {
    out.chrome = chrome.map(outOfSlot)
    return out as unknown as T
  }
  // 按纵向重叠分组
  type Tier = { y0: number; y1: number; keys: string[] }
  const sorted = keys.map((k) => ({ k, r: g[k] as Rect })).sort((a, b) => a.r[1] - b.r[1])
  let tiers: Tier[] = []
  for (const { k, r } of sorted) {
    const last = tiers[tiers.length - 1]
    if (last && r[1] < last.y1 - 0.006) {
      last.y1 = Math.max(last.y1, r[3])
      last.keys.push(k)
    } else tiers.push({ y0: r[1], y1: r[3], keys: [k] })
  }
  while (tiers.length > 2) {
    let at = 0
    let gap = -Infinity
    for (let i = 0; i + 1 < tiers.length; i += 1) {
      const d = (tiers[i + 1] as Tier).y0 - (tiers[i] as Tier).y1
      if (d > gap) { gap = d; at = i }
    }
    // 保留最大的那道空档，把其余空档里最小的那两组并起来
    let mi = 0
    let md = Infinity
    for (let i = 0; i + 1 < tiers.length; i += 1) {
      if (i === at) continue
      const d = (tiers[i + 1] as Tier).y0 - (tiers[i] as Tier).y1
      if (d < md) { md = d; mi = i }
    }
    const x = tiers[mi] as Tier
    const y = tiers[mi + 1] as Tier
    tiers = [...tiers.slice(0, mi), { y0: x.y0, y1: Math.max(x.y1, y.y1), keys: [...x.keys, ...y.keys] }, ...tiers.slice(mi + 2)]
  }
  const areaOf = (k: string): number => {
    const r = g[k] as Rect
    return (r[2] - r[0]) * (r[3] - r[1])
  }
  const bigOf = (t: Tier): number => Math.max(0, ...t.keys.filter((k) => PRIMARY.includes(k)).map(areaOf))
  const maps = new Map<Tier, YMap>()
  const pairLike = tiers.length === 2 && Math.min(bigOf(tiers[0] as Tier), bigOf(tiers[1] as Tier)) > 0.6 * Math.max(bigOf(tiers[0] as Tier), bigOf(tiers[1] as Tier))
  if (tiers.length === 1) maps.set(tiers[0] as Tier, tierMap([(tiers[0] as Tier).y0, (tiers[0] as Tier).y1], SLOT_UPPER))
  else if (pairLike) {
    // 两扇差不多大的窗（并置）：一起收进字幕位上面那块，不把其中一扇压成下层的扁条
    const [t0, t1] = tiers as [Tier, Tier]
    const m = tierMap([t0.y0, t1.y1], SLOT_UPPER)
    maps.set(t0, m)
    maps.set(t1, m)
  } else {
    const [t0, t1] = tiers as [Tier, Tier]
    const up = bigOf(t1) > bigOf(t0) ? t1 : t0
    const down = up === t0 ? t1 : t0
    maps.set(up, tierMap([up.y0, up.y1], SLOT_UPPER))
    maps.set(down, tierMap([down.y0, down.y1], SLOT_LOWER))
  }
  const tierOfKey = new Map<string, Tier>()
  for (const t of tiers) for (const k of t.keys) tierOfKey.set(k, t)
  for (const k of keys) out[k] = mapY(g[k] as Rect, maps.get(tierOfKey.get(k) as Tier) as YMap)
  // 压扁了的视频窗（宽高比超过 2.2）收窄居中，人不会被裁成一条
  for (const k of ['host', 'mat'] as const) {
    const r = out[k]
    if (!isRect(r)) continue
    const w = r[2] - r[0]
    const h = r[3] - r[1]
    if ((w * aspect) / h <= 2.2) continue
    const s = (h * 2.2) / aspect / w
    const frame = k === 'host' && isRect(out.hostFrame) ? (out.hostFrame as Rect) : null
    const cx = frame ? (frame[0] + frame[2]) / 2 : (r[0] + r[2]) / 2
    const squeeze = (x: Rect): Rect => [cx + (x[0] - cx) * s, x[1], cx + (x[2] - cx) * s, x[3]]
    out[k] = squeeze(r)
    if (frame) out.hostFrame = squeeze(frame)
  }
  const hostTier = tierOfKey.get('host')
  for (const k of FOLLOW_HOST) if (isRect(g[k])) out[k] = hostTier ? mapY(g[k] as Rect, maps.get(hostTier) as YMap) : outOfSlot(g[k] as Rect)
  // 装饰：顶边的页眉不动；中间的按离得最近的一组变换
  out.chrome = chrome.map((r) => {
    if (r[3] <= SLOT_UPPER[0] + 0.012) return r
    const c = (r[1] + r[3]) / 2
    let best: Tier | undefined
    let bd = Infinity
    for (const t of tiers) {
      const d = c < t.y0 ? t.y0 - c : c > t.y1 ? c - t.y1 : 0
      if (d < bd) { bd = d; best = t }
    }
    return outOfSlot(best ? mapY(r, maps.get(best) as YMap) : r)
  })
  return out as unknown as T
}

/**
 * 竖屏字幕位版面的插值：一个窗口从上层换到下层（或反过来）时不从字幕位中间滑过去，
 * 前半段在原位缩小到 82%，后半段在新位置从 82% 放大到位（一次「缩出 - 弹入」的换位）。
 */
export function slotEaseRect(a: Rect, b: Rect, k: number, name: string, over = 0.04): Rect {
  const crosses = (a[3] <= SLOT_BAND[1] + 1e-3 && b[1] >= SLOT_BAND[3] - 1e-3) || (b[3] <= SLOT_BAND[1] + 1e-3 && a[1] >= SLOT_BAND[3] - 1e-3)
  if (!crosses) {
    const r = easeRect(a, b, k, name, over)
    // 两头都在字幕位上面 / 下面：回弹冲过头也不进字幕位
    if (a[3] <= SLOT_BAND[1] + 1e-3 && b[3] <= SLOT_BAND[1] + 1e-3) return [r[0], Math.min(r[1], SLOT_BAND[1] - 0.002), r[2], Math.min(r[3], SLOT_BAND[1])]
    if (a[1] >= SLOT_BAND[3] - 1e-3 && b[1] >= SLOT_BAND[3] - 1e-3) return [r[0], Math.max(r[1], SLOT_BAND[3]), r[2], Math.max(r[3], SLOT_BAND[3] + 0.002)]
    return r
  }
  const shrink = (r: Rect, s: number): Rect => {
    const cx = (r[0] + r[2]) / 2
    const cy = (r[1] + r[3]) / 2
    const w = ((r[2] - r[0]) * s) / 2
    const h = ((r[3] - r[1]) * s) / 2
    return [cx - w, cy - h, cx + w, cy + h]
  }
  if (k < 0.5) return shrink(a, 1 - 0.18 * easeInOutCubic(k / 0.5))
  return shrink(b, 0.82 + 0.18 * deckEase(name === 'twoStage' ? 'snappy' : name, (k - 0.5) / 0.5, over))
}

/** 画面比例矩形 → 像素框 */
export function rectPx(r: Rect, W: number, H: number): PxBox {
  return { x: r[0] * W, y: r[1] * H, w: (r[2] - r[0]) * W, h: (r[3] - r[1]) * H }
}

// ── 真人窗取景 ────────────────────────────────────────────────────────

/**
 * 让脸中心落在窗口高度 faceAt（0..1，0.40 = 偏上）处：hostCrop 的 faceFrac 是「脸高占窗口高」，含义不同，
 * 这里先按 faceFrac 0 算出裁切高，再把取景中心往下挪 (0.5 − faceAt) 个裁切高。画的时候 drawHost 不传 faceFrac。
 */
export function deckFocus(content: PxBox, dst: PxBox, focus: Focus, zoom: number, faceAt: number): Focus {
  const crop = hostCrop(content, dst, focus, zoom, 0)
  return { ...focus, faceAt, fy: focus.fy + ((0.5 - faceAt) * crop.h) / Math.max(1, content.h) }
}

export type DeckMapOpts = {
  /** 成片宽高比 W / H */
  aspect: number
  /** 源画面宽高比 */
  srcAspect: number
  /** 源画面里的人脸框（0..1）；不给按口播常见构图猜（脸在正中、44% 高） */
  face?: { x: number; y: number; w: number; h: number }
  /** 源画面里有画面的那块（0..1，去黑边后）；不给按整幅源画面 */
  content?: { x: number; y: number; w: number; h: number }
  /** 窗里真人的放大（底板参数 hostZoom） */
  zoom?: number
  /** 脸中心在窗口高度的位置（底板参数 faceFrac） */
  faceAt?: number
}

/**
 * 源画面 0..1 的点 → 成片 0..1 坐标（真人窗 win 里那一帧的取景，和底板画法同一套裁切数学）。
 * 工具用它把贴纸放到窗里人头的旁边。
 */
export function deckMapSource(win: Rect, pt: [number, number], o: DeckMapOpts): [number, number] {
  const sa = Math.max(0.05, o.srcAspect)
  const c = o.content ?? { x: 0, y: 0, w: 1, h: 1 }
  const content: PxBox = { x: c.x * sa, y: c.y, w: Math.max(1e-3, c.w * sa), h: Math.max(1e-3, c.h) }
  const f = o.face
  const focus: Focus =
    f && f.w >= 0.01 && f.h >= 0.01
      ? {
        fx: Math.min(0.95, Math.max(0.05, ((f.x + f.w / 2) * sa - content.x) / content.w)),
        fy: Math.min(0.95, Math.max(0.05, (f.y + f.h / 2 - content.y) / content.h)),
        fh: Math.min(0.8, Math.max(0.04, f.h / content.h)),
        measured: { x: f.x * sa, y: f.y, w: f.w * sa, h: f.h },
        known: true
      }
      : { fx: 0.5, fy: 0.44, fh: 0.2, known: false }
  // 窗口按成片像素比例：宽 = (x1 − x0) × aspect，高 = y1 − y0（单位任意，只看比例）
  const dst: PxBox = { x: 0, y: 0, w: Math.max(1e-4, (win[2] - win[0]) * o.aspect), h: Math.max(1e-4, win[3] - win[1]) }
  const zoom = o.zoom ?? 1
  const f2 = deckFocus(content, dst, focus, zoom, o.faceAt ?? 0.4)
  const crop = hostCrop(content, dst, f2, zoom, 0)
  const px = pt[0] * sa
  const py = pt[1]
  return [win[0] + ((px - crop.x) / crop.w) * (win[2] - win[0]), win[1] + ((py - crop.y) / crop.h) * (win[3] - win[1])]
}
