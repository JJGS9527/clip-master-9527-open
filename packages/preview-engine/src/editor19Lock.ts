/**
 * 人物叙事 风格13「锁头大字」（fx-e19-s13）：
 * - 锁头运镜：脸钉在画面固定位置，每个镜头缓缓拉远，头一动背景跟着反向动；
 * - 整段原话做成大字卡：引子 + 超大关键词 + 尾字。头后卡画在抠像人像下面，身前卡画在上面；
 * - 进场方向拖影、停住后慢漂、甩出 / 淡出 / 闪退；绿字扫光、引号词辉光；换镜头暖白闪。
 * 单独上轨的动效「甩入字卡」(e19-lock-card) 用同一套字卡画法，单独的效果「头部锁定运镜」用同一套取景算法。
 */
import { effectFontDef, effectFontOptions } from './effectFonts'
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { originalFrame, type Eb3EffectDef, type Eb3Painter, type Eb3Tools } from './fxEb3'
import { B, C, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, isMatted, lerp, pictOf, sec, timeOf, type Box, type Ctx } from './fxWgKit'
import { contentRect } from './hostFraming'
import { isShortVideoPortrait } from './subtitleLayout'
import { drawMaterial, ringMaterial, ringSmoothFace, type RingBox, type RingSample } from './editor19Ring'
import { dropTrackOutliers } from './trackKit'

export const E19_LOCK_ID = 'fx-e19-s13'
export const E19_LOCK_GREEN = '#1C5246'
const CREAM = '#F4F6E4'
const GLOW = '#3FD9AE'
const FLASH = '#FFF1DE'
const WHITE_STACK = '"KB Heavy SC", "Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei", sans-serif'
const SMALL_STACK = '"Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei", sans-serif'
const GREEN_STACK = '"KB Serif SC", "Noto Serif SC", "Source Han Serif SC", serif'
/** 拖影长度按多长的快门算（秒） */
const SHUTTER = 1 / 18

export type LockInk = 'green' | 'white'
export type LockPos = 'behind' | 'front'
export type LockFrom = 'up' | 'left' | 'right' | 'down'
export type LockOut = 'fling' | 'fade' | 'blink' | 'cut'
export const LOCK_FROMS: ReadonlyArray<LockFrom> = ['up', 'left', 'right', 'down']
export const LOCK_OUTS: ReadonlyArray<LockOut> = ['fling', 'fade', 'blink', 'cut']

export type LockCard = {
  pos: LockPos
  lead: string
  big: string
  tail: string
  /** 大词 / 尾字比这张卡晚几秒出（按原话量的；没给按行间隔） */
  db?: number
  dt?: number
  ink: LockInk
  from?: LockFrom
  sweep: boolean
  out?: LockOut
  /** 不和上一张凑成一组 */
  fresh?: boolean
}
export type LockWord = { t: string; d?: number }
export type LockEvent =
  | { t: number; k: 'card'; card: LockCard }
  | { t: number; k: 'cut'; near?: boolean }
  | { t: number; k: 'broll'; ids: string[]; words: LockWord[] }
  | { t: number; k: 'host' | 'clear' }

const clip = (x: unknown, n: number): string => Array.from(String(x ?? '').replace(/[^\S\n]+/g, ' ').trim()).slice(0, n).join('')

const beatCache = new Map<string, LockEvent[]>()
/** 编排工具写的时间串「秒 {json}」（| 分隔） */
export function parseLockBeats(raw: string): LockEvent[] {
  if (!raw) return []
  const hit = beatCache.get(raw)
  if (hit) return hit
  const out: LockEvent[] = []
  for (const row of raw.split('|')) {
    const m = /^\s*(\d+(?:\.\d+)?)\s+(\{.*\})\s*$/.exec(row)
    if (!m) continue
    let o: Record<string, unknown>
    try {
      o = JSON.parse(m[2]!) as Record<string, unknown>
    } catch {
      continue
    }
    const t = Number(m[1])
    if (o.k === 'card') {
      const big = clip(o.big, 24)
      if (!big) continue
      const pos: LockPos = o.pos === 'front' ? 'front' : 'behind'
      const db = Number(o.db)
      const dt = Number(o.dt)
      out.push({
        t,
        k: 'card',
        card: {
          pos,
          lead: clip(o.lead, 30),
          big,
          tail: clip(o.tail, 24),
          ink: o.ink === 'green' || o.ink === 'white' ? o.ink : pos === 'front' ? 'white' : 'green',
          sweep: o.sweep !== 0 && o.sweep !== false,
          ...(o.db !== undefined && Number.isFinite(db) ? { db: Math.max(0, db) } : {}),
          ...(o.dt !== undefined && Number.isFinite(dt) ? { dt: Math.max(0, dt) } : {}),
          ...(LOCK_FROMS.includes(o.from as LockFrom) ? { from: o.from as LockFrom } : {}),
          ...(LOCK_OUTS.includes(o.out as LockOut) ? { out: o.out as LockOut } : {}),
          ...(o.fresh ? { fresh: true } : {})
        }
      })
    } else if (o.k === 'cut') out.push({ t, k: 'cut', ...(o.near !== undefined ? { near: Boolean(o.near) } : {}) })
    else if (o.k === 'broll') {
      const words = Array.isArray(o.words)
        ? (o.words as Array<{ t?: unknown; d?: unknown }>).flatMap((w) => {
          const text = clip(w?.t, 24)
          const d = Number(w?.d)
          return text ? [{ t: text, ...(w?.d !== undefined && Number.isFinite(d) ? { d } : {}) }] : []
        })
        : []
      out.push({ t, k: 'broll', ids: Array.isArray(o.ids) ? o.ids.map(String) : [], words })
    } else if (o.k === 'host' || o.k === 'clear') out.push({ t, k: o.k })
  }
  out.sort((a, b) => a.t - b.t)
  if (beatCache.size > 24) beatCache.clear()
  beatCache.set(raw, out)
  return out
}

// ── 时间表：字卡分组、镜头、素材段 ──────────────────────────────────

export type LockPlaced = LockCard & { t: number; end: number; hold: boolean; group: number; enter: LockFrom; leave: LockOut }
export type LockShot = { t: number; end: number; near: boolean }
export type LockRoll = { t: number; end: number; ids: string[]; words: LockWord[] }
export type LockSchedule = { cards: LockPlaced[]; shots: LockShot[]; rolls: LockRoll[] }

/**
 * 头后卡开一组（收掉上一组）；身前卡挂在当前组上，只替换上一张身前卡。
 * 换镜头 / 素材 / clear 收掉全部。退场按组轮换，甩出后下一组从右侧甩进来。
 */
export function lockSchedule(events: LockEvent[], dur: number, o: { autoCut: boolean; shotLen: number; reframe: boolean }): LockSchedule {
  type Open = LockCard & { t: number; end: number; hold: boolean; group: number; replaced?: boolean }
  const open: Open[] = []
  let behind: Open | null = null
  let front: Open | null = null
  let group = -1
  const close = (card: Open | null, at: number): void => {
    if (!card) return
    card.end = at
    card.hold = false
  }
  for (const ev of events) {
    if (ev.k === 'card') {
      const starts = ev.card.pos === 'behind' || ev.card.fresh || (!behind && !front)
      if (starts) {
        close(behind, ev.t)
        close(front, ev.t)
        behind = front = null
        group += 1
      } else if (front) {
        close(front, ev.t)
        front.replaced = true
        front = null
      }
      const card: Open = { ...ev.card, t: ev.t, end: dur, hold: true, group: Math.max(0, group) }
      open.push(card)
      if (card.pos === 'behind') behind = card
      else front = card
    } else if (ev.k === 'cut' || ev.k === 'broll' || ev.k === 'clear') {
      close(behind, ev.t)
      close(front, ev.t)
      behind = front = null
    }
  }
  const cycle: LockOut[] = ['fling', 'fade', 'fling', 'blink']
  const groupOut = new Map<number, LockOut>()
  const groupIn = new Map<number, LockFrom>()
  for (const card of open) if (!groupOut.has(card.group)) groupOut.set(card.group, card.out ?? cycle[card.group % cycle.length]!)
  const cards: LockPlaced[] = open.map((card) => {
    let enter = card.from
    if (!enter) {
      const first = groupIn.get(card.group)
      if (first) enter = first === 'up' ? 'left' : 'up'
      else enter = card.group > 0 && groupOut.get(card.group - 1) === 'fling' ? 'right' : card.group % 2 ? 'left' : 'up'
    }
    if (!groupIn.has(card.group)) groupIn.set(card.group, enter)
    const leave = card.out ?? (card.replaced ? 'fling' : groupOut.get(card.group)!)
    const { replaced: _replaced, ...rest } = card
    return { ...rest, enter, leave }
  })

  const rolls: LockRoll[] = []
  events.forEach((ev, i) => {
    if (ev.k !== 'broll') return
    const next = events.slice(i + 1).find((e) => e.k === 'host' || e.k === 'card' || e.k === 'cut' || e.k === 'broll')
    rolls.push({ t: ev.t, end: next?.t ?? dur, ids: ev.ids, words: ev.words })
  })
  const marks: Array<{ t: number; near?: boolean }> = [{ t: 0 }]
  const cuts = events.filter((e): e is Extract<LockEvent, { k: 'cut' }> => e.k === 'cut')
  if (cuts.length) for (const c of cuts) marks.push({ t: c.t, near: c.near })
  else if (o.autoCut) {
    let last = 0
    for (const card of cards) {
      if ((card.pos === 'behind' || card.fresh) && card.t - last >= o.shotLen) {
        marks.push({ t: card.t })
        last = card.t
      }
    }
  }
  // 从素材回到口播算一个新镜头
  for (const r of rolls) if (r.end < dur - 0.2) marks.push({ t: r.end })
  marks.sort((a, b) => a.t - b.t)
  const merged: Array<{ t: number; near?: boolean }> = []
  for (const m of marks) {
    const prev = merged[merged.length - 1]
    if (prev && m.t - prev.t < 0.3) {
      if (m.near !== undefined) prev.near = m.near
      continue
    }
    merged.push({ ...m })
  }
  const shots = merged.map((m, i) => ({ t: m.t, end: merged[i + 1]?.t ?? Math.max(dur, m.t + 0.5), near: m.near ?? (o.reframe && i % 2 === 1) }))
  return { cards, shots, rolls }
}

// ── 头的轨迹 ────────────────────────────────────────────────────────

/** 编排工具写的「整段秒,x,y,w,h;…」（源画面 0–1）；原片跳切的那一帧末尾多一个 1（从这一帧起是换过的画面） */
export type LockSample = RingSample & { jump?: boolean }
const trackCache = new Map<string, LockSample[]>()
export function parseLockTrack(raw: string): LockSample[] {
  if (!raw) return []
  let hit = trackCache.get(raw)
  if (!hit) {
    hit = raw.split(';').map((p) => p.split(',').map(Number))
      .filter((a) => (a.length === 5 || a.length === 6) && a.every(Number.isFinite) && a[3]! > 0.005)
      .map(([t, x, y, w, h, j]) => ({ t: t!, x: x!, y: y!, w: w!, h: h!, ...(j ? { jump: true } : {}) }))
      .sort((a, b) => a.t - b.t)
    // 隔帧认脸（约 0.4 秒一个点）偶尔认错，去掉离群点；逐帧跟踪的数据不去，免得把跳切两边的点当离群点
    if (hit.length > 4 && (hit[hit.length - 1]!.t - hit[0]!.t) / (hit.length - 1) > 0.25) hit = dropTrackOutliers(hit)
    if (trackCache.size > 30) trackCache.clear()
    trackCache.set(raw, hit)
  }
  return hit
}
/** t 所在的那一段原画面（两个跳切之间） */
export function lockSegment(samples: LockSample[], t: number): { from: number; to: number } {
  let from = -Infinity
  for (const s of samples) {
    if (!s.jump) continue
    if (s.t <= t + 1e-6) from = s.t
    else return { from, to: s.t }
  }
  return { from, to: Infinity }
}
const inSegment = (s: LockSample, seg: { from: number; to: number }): boolean => s.t >= seg.from - 1e-6 && s.t < seg.to - 1e-6
/** 只在同一段里平滑：跳切那一下头瞬间换位置，不能慢慢滑过去 */
export function lockSmoothFace(samples: LockSample[], at: number, sigma: number): RingBox | null {
  const seg = lockSegment(samples, at)
  const part = samples.filter((s) => inSegment(s, seg))
  return ringSmoothFace(part.length ? part : samples, at, sigma)
}

// ── 锁头取景 ────────────────────────────────────────────────────────

export type LockSource = { W: number; H: number; box: Box; src: Box; cover: number; bw: number; bh: number }
/** 本层有画的那块源画面，以及它铺满画布要放大多少 */
export function lockSource(box: Box, W: number, H: number): LockSource {
  const src = contentRect(box, W, H)
  const cover = Math.max(W / Math.max(1, src.w), H / Math.max(1, src.h))
  return { W, H, box, src, cover, bw: src.w * cover, bh: src.h * cover }
}
/** 源画面归一化脸框 → 铺满画布后的像素坐标（还没放大、没挪） */
const faceIn = (g: LockSource, f: Box): Box => ({
  x: (g.box.x + f.x * g.box.w - g.src.x) * g.cover,
  y: (g.box.y + f.y * g.box.h - g.src.y) * g.cover,
  w: f.w * g.box.w * g.cover,
  h: f.h * g.box.h * g.cover
})
export type LockCam = {
  lock: number
  place: 'auto' | 'fixed'
  x: number
  y: number
  zoomBase: number
  zoomMax: number
  nearZoom: number
  pull: number
}
export type LockShotPlan = { Ax: number; Ay: number; start: number; end: number; mid: Box; need: number }
const mid = (a: number[]): number => {
  const s = [...a].sort((x, y) => x - y)
  return s[Math.floor(s.length / 2)] ?? 0
}
/**
 * 一个镜头：脸钉在哪、结束和开始的放大倍数（按这段头的移动范围自动够到，封顶 zoomMax）。
 * anchor：同一镜头里原片跳切时，各段共用整镜头的固定点，只按本段的移动范围算放大。
 */
export function lockShotPlan(g: LockSource, faces: Box[], near: boolean, cam: LockCam, anchor?: { Ax: number; Ay: number }): LockShotPlan {
  const list = faces.map((f) => faceIn(g, f))
  const m: Box = { x: mid(list.map((f) => f.x)), y: mid(list.map((f) => f.y)), w: mid(list.map((f) => f.w)), h: mid(list.map((f) => f.h)) }
  const mx = m.x + m.w / 2
  const my = m.y + m.h / 2
  // 自动时优先把脸放正中：原片里人太靠边（居中要放大超过 1.3 倍）才往边上让，最多让到 38% / 62%
  const reach = Math.max(cam.zoomBase, Math.min(cam.zoomMax, 1.3))
  const by = (g.H - g.bh) / 2
  const Ax = anchor?.Ax ?? (cam.place === 'fixed' ? cam.x * g.W : clamp(clamp(g.W / 2, g.W - reach * (g.bw - mx), reach * mx), g.W * 0.38, g.W * 0.62))
  // 人拍得近（脸占画面高很多）时把固定点稍微放低一点，头顶才放得下大字
  const room = g.H * 0.17 + m.h * 0.92 * cam.zoomBase * 1.05
  let Ay = cam.place === 'fixed' ? cam.y * g.H : clamp(Math.max(by + my, Math.min(room, g.H * 0.5)), g.H * 0.34, g.H * 0.52)
  if (near) Ay = Math.max(g.H * 0.3, Ay - g.H * 0.035)
  if (anchor) Ay = anchor.Ay
  // 近景别把头顶推出上沿：人本来就拍得近时，近景几乎不再放大
  const roomK = (Ay - g.H * 0.13) / Math.max(1, m.h * 0.92)
  const floor = near ? Math.max(cam.zoomBase, Math.min(cam.zoomBase * cam.nearZoom, roomK)) : cam.zoomBase
  // 同理，脸越大拉远幅度越小
  const pull = Math.max(0, cam.pull) * clamp((0.42 - m.h / g.H) / 0.2, 0.35, 1)
  let need = 1
  if (cam.lock > 0 && list.length) {
    const zs = list.map((f) => {
      const px = mx + (f.x + f.w / 2 - mx) * cam.lock
      const py = my + (f.y + f.h / 2 - my) * cam.lock
      return Math.max(Ax / Math.max(1, px), (g.W - Ax) / Math.max(1, g.bw - px), Ay / Math.max(1, py), (g.H - Ay) / Math.max(1, g.bh - py))
    }).sort((a, b) => a - b)
    need = zs[Math.min(zs.length - 1, Math.floor(zs.length * 0.95))] ?? 1
  }
  const end = clamp(Math.max(floor, need), 1, Math.max(floor, cam.zoomMax))
  return { Ax, Ay, end, start: end * (1 + pull), mid: m, need }
}
export type LockDraw = { ox: number; oy: number; w: number; h: number; s: number }
/** 靠近露边时平滑收住，任何时候盖满画布 */
const soft = (v: number, lo: number, hi: number): number => {
  if (hi - lo < 1) return hi
  const knee = (hi - lo) * 0.12
  if (v > hi - knee) return hi - knee + knee * Math.tanh((v - (hi - knee)) / knee)
  if (v < lo + knee) return lo + knee - knee * Math.tanh((lo + knee - v) / knee)
  return v
}
/** 这一刻源画面画在哪：face = 当前脸框（源画面归一化，null = 中位），u = 镜头走到几成 */
export function lockDraw(g: LockSource, plan: LockShotPlan, face: Box | null, u: number, lock: number): LockDraw {
  const s = lerp(plan.start, plan.end, clamp01(u))
  const mx = plan.mid.x + plan.mid.w / 2
  const my = plan.mid.y + plan.mid.h / 2
  let px = mx
  let py = my
  if (face) {
    const f = faceIn(g, face)
    px = mx + (f.x + f.w / 2 - mx) * lock
    py = my + (f.y + f.h / 2 - my) * lock
  }
  const w = g.bw * s
  const h = g.bh * s
  return { ox: soft(plan.Ax - s * px, g.W - w, 0), oy: soft(plan.Ay - s * py, g.H - h, 0), w, h, s }
}
/** 镜头走到 u 时中位脸在画面上的框（字卡按它摆，不跟着头晃） */
export function lockFaceAt(g: LockSource, plan: LockShotPlan, u: number): Box {
  const d = lockDraw(g, plan, null, u, 1)
  return { x: d.ox + d.s * plan.mid.x, y: d.oy + d.s * plan.mid.y, w: d.s * plan.mid.w, h: d.s * plan.mid.h }
}

// ── 字卡排版 ────────────────────────────────────────────────────────

export type LockFace = { family: string; weight: number }
export type LockLook = {
  ink: string
  green: string
  sweep: string
  glow: string
  white: LockFace
  small: LockFace
  serif: LockFace
  italic: boolean
  big: number
  smallK: number
  maxW: number
  overlap: number
  shadow: number
}
export type LockPlace = { behindX: number; behindY: number; frontX: number; frontY: number }
export type LockLine = { key: 'lead' | 'big' | 'tail'; text: string; size: number; font: string; fill: string; green: boolean; x: number; y: number; w: number; asc: number; desc: number }
/** under = 画在抠像人像下面（头后）；头后卡放不进头后面时改画在头发上（under = false） */
export type LockLayout = { lines: LockLine[]; top: number; bottom: number; under: boolean }
export type LockMeasure = (font: string, text: string) => { w: number; asc: number; desc: number }

const isShortLead = (text: string): boolean => {
  const cjk = (text.match(/[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/g) ?? []).length
  return cjk ? Array.from(text).length <= 3 : text.length <= 6
}
/**
 * 头后卡：大词下部最多 hidden 比例被头挡住（0 = 没抠像）。大词比头宽得越多挡得越深，窄词几乎不挡；
 * 头顶上面放不下（近景口播）时缩字，缩到六成还放不下就改画在头发上（眉毛以上），不挡脸。
 * 身前卡：中心在 frontY 高度，不压下巴、不进底部。
 */
export function layoutLockCard(measure: LockMeasure, card: Pick<LockCard, 'pos' | 'lead' | 'big' | 'tail' | 'ink'>, g: { W: number; H: number; face: Box; hidden: number; hair?: number }, look: LockLook, place: LockPlace): LockLayout {
  const { W, H, face, hidden } = g
  const S = Math.min(W, H)
  const tall = isShortVideoPortrait(W / H)
  const m = S * 0.04
  const maxW = Math.min(W - 2 * m, W * look.maxW)
  const green = card.ink === 'green'
  const bigFace = green ? look.serif : look.white
  const bigFont = (px: number): string => `${green && look.italic ? 'italic ' : ''}${bigFace.weight} ${px.toFixed(1)}px ${bigFace.family}`
  const smallFont = (px: number): string => `${look.small.weight} ${px.toFixed(1)}px ${look.small.family}`
  const fit = (size: number, font: (px: number) => string, text: string, limit: number): number => {
    const w = measure(font(size), text).w
    return w > limit ? size * (limit / w) : size
  }
  const build = (k: number) => {
    const big = fit(S * (green ? 0.27 : 0.25) * look.big * k, bigFont, card.big, maxW)
    const lead = fit(S * 0.085 * look.smallK * k, smallFont, card.lead || 'A', maxW * 1.1)
    const tail = fit(S * 0.07 * look.smallK * k, smallFont, card.tail || 'A', maxW)
    const mb = measure(bigFont(big), card.big)
    const ml = card.lead ? measure(smallFont(lead), card.lead) : null
    const mt = card.tail ? measure(smallFont(tail), card.tail) : null
    // 引子底边伸进大词顶边 overlap × 引子字号
    const leadBase = ml ? -mb.asc + lead * look.overlap - ml.desc : 0
    const tailBase = mt ? mb.desc + tail * 0.72 : 0
    return {
      big, lead, tail, mb, ml, mt, leadBase, tailBase,
      top: Math.min(-mb.asc, ml ? leadBase - ml.asc : -mb.asc),
      bottom: Math.max(mb.desc, mt ? tailBase + mt.desc : mb.desc)
    }
  }
  let b = build(1)
  let base: number
  let under = false
  if (card.pos === 'behind') {
    // 脸框上沿到头顶（含头发）：实测直发约 0.17、卷发约 0.33 个脸高
    const headTop = face.y - face.h * (g.hair ?? 0.3)
    const safe = H * (tall ? 0.05 : 0.045)
    // 大词比头（含头发）宽得越多挡得越深：窄词挡下去就认不出了
    const depth = (k: typeof b): number => (hidden > 0 ? hidden * clamp((k.mb.w / Math.max(1, face.w * 1.4) - 0.8) / 1.2, 0, 1) : 0)
    // 放在头后面时，卡的底边（大词底下 deep 比例被挡）和缩放系数
    const lift = (k: typeof b, deep: number): number => (deep > 0 ? headTop + (k.mb.asc + k.mb.desc) * deep : headTop - S * 0.015) - k.mb.desc + place.behindY * H
    let deep = depth(b)
    base = lift(b, deep)
    let over = safe - (base + b.top)
    if (over > 0 && deep > 0) {
      const shift = Math.min(over, (b.mb.asc + b.mb.desc) * (Math.min(0.6, deep + 0.15) - deep))
      base += shift
      over -= shift
    }
    under = hidden > 0
    if (over > 0.5) {
      const bottom = base + b.bottom
      const k = (bottom - safe) / Math.max(1, b.bottom - b.top)
      // 宽词缩到六成还能露出两头；窄词缩多了就整个藏在头后面了，缩得不多才放人后
      if (k >= (b.mb.w >= face.w * 1.4 * 1.6 ? 0.6 : 0.85)) {
        b = build(k)
        base = Math.max(safe - b.top, bottom - b.bottom)
      } else {
        // 头顶没地方了：画在头发上、眉毛以上
        under = false
        deep = 0
        b = build(1)
        const floor = face.y + face.h * 0.08 + place.behindY * H
        const height = b.bottom - b.top
        if (floor - height < safe) b = build(clamp((floor - safe) / Math.max(1, height), 0.55, 1))
        base = Math.max(safe - b.top, floor - b.bottom)
      }
    }
  } else {
    base = H * place.frontY - (b.top + b.bottom) / 2
    // 最高到下巴尖（不盖嘴），最低到画面 88%（竖屏底部留给平台文案）
    const chin = face.y + face.h * 0.98
    const floor = H * (tall ? 0.88 : 0.96)
    if (base + b.top < chin) base = chin - b.top
    if (base + b.bottom > floor) {
      if (floor - b.bottom + b.top < chin) b = build(clamp((floor - chin) / Math.max(1, b.bottom - b.top), 0.65, 1))
      base = floor - b.bottom
    }
  }
  const want = face.x + face.w / 2 + (card.pos === 'behind' ? place.behindX : place.frontX) * W
  const half = b.mb.w / 2
  const cx = b.mb.w + 2 * m >= W ? W / 2 : clamp(want, m + half, W - m - half)
  const left = cx - half
  const fitX = (x: number, w: number): number => (w + 2 * m >= W ? (W - w) / 2 : clamp(x, m, W - m - w))
  const ink = green ? look.green : look.ink
  const lines: LockLine[] = []
  if (b.ml) lines.push({ key: 'lead', text: card.lead, size: b.lead, font: smallFont(b.lead), fill: look.ink, green: false, x: fitX(isShortLead(card.lead) ? left + b.mb.w - b.ml.w : cx - b.ml.w / 2, b.ml.w), y: base + b.leadBase, ...b.ml })
  lines.push({ key: 'big', text: card.big, size: b.big, font: bigFont(b.big), fill: ink, green, x: left, y: base, ...b.mb })
  if (b.mt) lines.push({ key: 'tail', text: card.tail, size: b.tail, font: smallFont(b.tail), fill: look.ink, green: false, x: fitX(card.pos === 'behind' ? left + b.mb.w - b.mt.w : cx - b.mt.w / 2, b.mt.w), y: base + b.tailBase, ...b.mt })
  return { lines, top: base + b.top, bottom: base + b.bottom, under }
}

// ── 字卡动画 ────────────────────────────────────────────────────────

export type LockMotion = { enterSec: number; stagger: number; travel: number; blur: number; drift: number; driftSec: number; exitSec: number; W: number }
export type LockPose = { dx: number; dy: number; alpha: number; streak: number; sx: number; sy: number }
const DIR: Record<LockFrom, [number, number]> = { up: [0, -1], down: [0, 1], left: [1, 0], right: [-1, 0] }
/** 一行字这一刻的位移、透明度和拖影（拖影拖在运动方向后面） */
export function lockPose(t: number, appear: number, card: { end: number; hold: boolean; enter: LockFrom; leave: LockOut }, m: LockMotion): LockPose | null {
  if (t < appear - 1e-6) return null
  const [ux, uy] = DIR[card.enter]
  const p = clamp01((t - appear) / Math.max(0.01, m.enterSec))
  const left = (1 - p) ** 3
  const drift = m.drift * (1 - Math.exp(-Math.max(0, t - appear - m.enterSec * 0.6) / Math.max(0.01, m.driftSec)))
  let dx = -ux * m.travel * left + ux * drift
  let dy = -uy * m.travel * left + uy * drift
  let alpha = p < 1 ? 0.55 + 0.45 * p : 1
  let streak = p < 1 ? (m.blur * m.travel * 3 * (1 - p) ** 2 * SHUTTER) / Math.max(0.01, m.enterSec) : 0
  let sx = -ux
  let sy = -uy
  if (!card.hold && card.leave !== 'cut') {
    if (card.leave === 'fling') {
      const q = clamp01((t - (card.end - m.exitSec)) / Math.max(0.01, m.exitSec))
      if (q > 0) {
        dx += m.W * 0.9 * q * q
        const out = m.blur * m.W * 0.5 * q
        if (out > streak) {
          streak = out
          sx = -1
          sy = 0
        }
        alpha *= 1 - 0.5 * q
      }
    } else if (card.leave === 'fade') {
      const span = Math.max(0.01, m.exitSec * 2.5)
      alpha *= 1 - clamp01((t - (card.end - span)) / span)
    } else {
      const r = card.end - t
      if (r < 1 / 30 - 1e-6 || (r >= 2 / 30 - 1e-6 && r < 3 / 30 - 1e-6)) alpha = 0
    }
  }
  return { dx, dy, alpha, streak, sx, sy }
}
/** 这一行在卡开始后几秒出现 */
export function lockLineDelay(card: { lead: string; db?: number; dt?: number }, key: LockLine['key'], stagger: number): number {
  const big = card.lead ? Math.max(stagger * 0.6, card.db ?? stagger) : 0
  if (key === 'lead') return 0
  if (key === 'big') return big
  return Math.max(big + stagger * 0.6, card.dt ?? big + stagger)
}

type Sprite = { canvas: HTMLCanvasElement; pad: number; asc: number }
const spriteCache = new Map<string, Sprite>()
/** 一行字预先画好（带投影 / 辉光），拖影时直接贴多份 */
function sprite(line: LockLine, fill: string, shadow: number, glow = '', halo = 0): Sprite | null {
  const key = `${line.font}|${line.text}|${fill}|${shadow.toFixed(2)}|${glow}|${halo.toFixed(2)}`
  const hit = spriteCache.get(key)
  if (hit) return hit
  if (typeof document === 'undefined') return null
  const pad = Math.ceil(line.size * 0.45)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.ceil(line.w + pad * 2))
  canvas.height = Math.max(1, Math.ceil(line.asc + line.desc + pad * 2))
  const g = canvas.getContext('2d')
  if (!g) return null
  g.font = line.font
  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
  g.fillStyle = fill
  if (glow) {
    g.shadowColor = glow
    g.shadowBlur = line.size * 0.24
    g.fillText(line.text, pad, pad + line.asc)
    g.fillText(line.text, pad, pad + line.asc)
  } else if (halo > 0) {
    // 墨绿字在深色 / 灰色背景上垫一层淡米色柔光（不是描边）
    g.shadowColor = `rgba(248,244,228,${Math.min(1, halo).toFixed(3)})`
    g.shadowBlur = line.size * 0.12
    g.fillText(line.text, pad, pad + line.asc)
    g.fillText(line.text, pad, pad + line.asc)
  } else if (shadow > 0) {
    g.shadowColor = `rgba(0,0,0,${(0.22 + 0.4 * shadow).toFixed(3)})`
    g.shadowBlur = line.size * (0.07 + 0.13 * shadow)
    g.shadowOffsetY = line.size * 0.025
    g.fillText(line.text, pad, pad + line.asc)
  } else g.fillText(line.text, pad, pad + line.asc)
  const made = { canvas, pad, asc: line.asc }
  if (spriteCache.size > 120) spriteCache.clear()
  spriteCache.set(key, made)
  return made
}
const put = (c: Ctx, sp: Sprite, x: number, y: number, alpha: number): void => {
  if (alpha <= 0.003) return
  c.globalAlpha = Math.min(1, alpha)
  c.drawImage(sp.canvas, x - sp.pad, y - sp.asc - sp.pad)
}
let sweepCanvas: HTMLCanvasElement | null = null
/** 一道奶白发光从左扫到右 */
function paintSweep(c: Ctx, line: LockLine, x: number, y: number, color: string, u: number, alpha: number): void {
  const cream = sprite(line, color, 0, color)
  if (!cream || typeof document === 'undefined') return
  sweepCanvas ??= document.createElement('canvas')
  if (sweepCanvas.width !== cream.canvas.width || sweepCanvas.height !== cream.canvas.height) {
    sweepCanvas.width = cream.canvas.width
    sweepCanvas.height = cream.canvas.height
  }
  const g = sweepCanvas.getContext('2d')
  if (!g) return
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalCompositeOperation = 'source-over'
  g.clearRect(0, 0, sweepCanvas.width, sweepCanvas.height)
  g.drawImage(cream.canvas, 0, 0)
  const center = cream.pad + (-0.35 + 1.7 * u) * line.w
  const half = Math.max(8, line.w * 0.3)
  const grad = g.createLinearGradient(center - half, 0, center + half, line.size * 0.35)
  grad.addColorStop(0, 'rgba(0,0,0,0)')
  grad.addColorStop(0.5, 'rgba(0,0,0,1)')
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  g.globalCompositeOperation = 'destination-in'
  g.fillStyle = grad
  g.fillRect(0, 0, sweepCanvas.width, sweepCanvas.height)
  c.globalAlpha = Math.min(1, alpha)
  c.drawImage(sweepCanvas, x - cream.pad, y - cream.asc - cream.pad)
}
export type LockFx = { sweep: boolean; sweepDelay: number; sweepSec: number; glowSec: number; halo: number }
const QUOTED = /[“”"「」『』]/
export function paintLockCard(c: Ctx, card: LockPlaced, layout: LockLayout, t: number, m: LockMotion, look: LockLook, fx: LockFx): void {
  c.save()
  for (const line of layout.lines) {
    const appear = card.t + lockLineDelay(card, line.key, m.stagger)
    const pose = lockPose(t, appear, card, m)
    if (!pose || pose.alpha <= 0) continue
    const x = line.x + pose.dx
    const y = line.y + pose.dy
    const solid = sprite(line, line.fill, line.green ? 0 : look.shadow, '', line.green ? fx.halo : 0)
    if (!solid) continue
    if (pose.streak > line.size * 0.05) {
      const flat = sprite(line, line.fill, 0)
      const n = Math.round(clamp(pose.streak / (line.size * 0.06), 6, 26))
      if (flat) for (let i = n; i >= 1; i--) {
        const d = (pose.streak * i) / n
        put(c, flat, x + pose.sx * d, y + pose.sy * d, pose.alpha * Math.min(0.45, 1.7 / n))
      }
    }
    put(c, solid, x, y, pose.alpha * (1 - clamp(pose.streak / (line.size * 2.2), 0, 0.7)))
    if (line.key !== 'big') continue
    if (QUOTED.test(line.text)) {
      const k = 1 - clamp01((t - appear) / Math.max(0.05, fx.glowSec))
      const bright = k > 0 ? sprite(line, look.glow, 0, look.glow) : null
      if (bright) put(c, bright, x, y, pose.alpha * Math.min(1, k * 1.4))
    }
    if (fx.sweep && card.sweep && line.green) {
      const u = (t - appear - fx.sweepDelay) / Math.max(0.05, fx.sweepSec)
      if (u > 0 && u < 1) paintSweep(c, line, x, y, look.sweep, u, pose.alpha)
    }
  }
  c.restore()
}

// ── 参数 ────────────────────────────────────────────────────────────

const fonts = effectFontOptions().map(([v, l]) => [v, l] as [string, string])
const hidden = (p: MotionParamDef): MotionParamDef => ({ ...p, hidden: true })
const solo = [{ key: 'planned', not: [true] }]
const locked = [{ key: 'lockOn', is: [true] }]
const fixed = [{ key: 'lockPlace', is: ['fixed'] }]
const roll = [{ key: 'hasBroll', is: [true] }]
const flashOn = [{ key: 'flash', not: [0] }]
const sweepOn = [{ key: 'sweep', is: [true] }]
// 辉光只给带引号的大词：编排时总显示，单独使用时看大词里有没有引号
const glowOn = [{ key: 'planned', is: [true] }, ...['big', 'big2'].flatMap((key) => ['“', '"', '「', '『'].map((q) => ({ key, has: q })))]
export const E19_LOCK_PARAMS: MotionParamDef[] = [
  hidden(T('beats', '分段参数（秒和 JSON，以 | 分隔）', '')),
  hidden(T('track', '头的位置（编排工具逐帧量好写进来：「秒,x,y,w,h;…」源画面 0–1）', '')),
  hidden(R('trackBase', '头位置的时间偏移', 'anim', 0, 36000, 0.01, 0, '秒')),
  hidden(B('planned', '由编排工具生成', 'look', false)),
  hidden(B('hasBroll', '编排里有素材', 'look', false)),
  hidden(B('hasCut', '编排里写了换镜头', 'look', false)),
  { ...T('lead', '头后卡 · 引子', '差一点'), when: solo },
  { ...T('big', '头后卡 · 大词', '不敢发'), when: solo },
  { ...T('tail', '头后卡 · 尾字', ''), when: solo },
  { ...T('lead2', '身前卡 · 引子', '最怕的是'), when: solo },
  { ...T('big2', '身前卡 · 大词', '尴尬'), when: solo },
  { ...T('tail2', '身前卡 · 尾字', ''), when: solo },

  B('lockOn', '锁住头部（脸钉在画面固定位置）', 'transform', true),
  { ...R('lockStrength', '锁头力度', 'transform', 0, 1, 0.01, 1), when: locked },
  { ...R('lockSmooth', '跟头平滑（越小钉得越紧）', 'anim', 0.01, 0.8, 0.01, 0.1, '秒'), when: locked },
  Sel('lockPlace', '脸钉在哪', 'transform', 'auto', [['auto', '按原片取景'], ['fixed', '自己定位置']]),
  { ...R('lockX', '固定点 · 横向（画面比例）', 'transform', 0.25, 0.75, 0.005, 0.5), when: fixed },
  { ...R('lockY', '固定点 · 纵向（画面比例）', 'transform', 0.25, 0.65, 0.005, 0.44), when: fixed },
  R('zoomBase', '拉远后的放大倍数', 'transform', 1, 1.6, 0.01, 1.06),
  { ...R('zoomMax', '为锁头最多放大到（倍数）', 'transform', 1, 2, 0.01, 1.45), when: locked },
  R('pull', '每个镜头拉远幅度', 'transform', 0, 0.5, 0.01, 0.16),
  B('reframe', '换镜头时远近交替', 'transform', true),
  { ...R('nearZoom', '近景放大（倍数）', 'transform', 1, 1.5, 0.01, 1.2), whenAny: [{ key: 'reframe', is: [true] }, { key: 'hasCut', is: [true] }] },
  { ...B('autoCut', '自动换镜头', 'anim', true), when: [{ key: 'hasCut', not: [true] }] },
  { ...sec(R('shotLen', '一个镜头最短多长', 'anim', 2, 10, 0.1, 4.5)), when: [{ key: 'autoCut', is: [true] }, { key: 'hasCut', not: [true] }] },
  R('flash', '换镜头暖白闪强度（0 = 纯硬切）', 'anim', 0, 1.5, 0.05, 1),
  { ...sec(R('flashSec', '白闪衰减时长', 'anim', 0.1, 0.8, 0.01, 0.4)), when: flashOn },
  { ...C('flashColor', '白闪颜色', FLASH), when: flashOn },

  C('ink', '白字颜色', '#FFFFFF'),
  C('green', '绿字颜色', E19_LOCK_GREEN),
  Sel('whiteFont', '白字字体', 'look', '', [['', '风格默认（思源黑体）'], ...fonts]),
  Sel('greenFont', '绿字字体', 'look', '', [['', '风格默认（思源宋体）'], ...fonts]),
  B('italic', '绿字斜体', 'look', true),
  R('bigSize', '大词字号（倍数）', 'look', 0.6, 1.5, 0.01, 1),
  R('smallSize', '引子和尾字字号（倍数）', 'look', 0.6, 1.8, 0.01, 1),
  R('maxWidth', '大词最宽（画面宽比例）', 'look', 0.2, 0.95, 0.01, 0.74),
  R('overlap', '引子压进大词（字号比例）', 'look', -0.3, 0.8, 0.01, 0.2),
  R('shadow', '白字的柔和暗投影', 'look', 0, 1, 0.01, 0.6),
  R('halo', '绿字背后的淡光（0 = 不加）', 'look', 0, 1, 0.01, 0.55),
  B('behindOn', '头后卡放到人身后（要抠像）', 'look', true),
  { ...R('cover', '头最多挡住大词的高度比例', 'look', 0, 0.65, 0.01, 0.42), when: [{ key: 'behindOn', is: [true] }] },
  R('hair', '头顶比脸框高出（脸高比例）', 'transform', 0, 0.8, 0.01, 0.3),
  R('behindX', '头后卡左右微调', 'transform', -0.3, 0.3, 0.005, 0),
  R('behindY', '头后卡上下微调', 'transform', -0.2, 0.2, 0.005, 0),
  R('frontX', '身前卡左右微调', 'transform', -0.3, 0.3, 0.005, 0),
  R('frontY', '身前卡高度（中心）', 'transform', 0.5, 0.9, 0.005, 0.66),

  Sel('enter', '入场方向', 'anim', 'auto', [['auto', '按编排自动'], ['up', '从下往上'], ['left', '从左'], ['right', '从右'], ['down', '从上往下']]),
  sec(R('enterSec', '每行入场用时', 'anim', 0.05, 0.5, 0.01, 0.17)),
  sec(R('stagger', '行间隔（没对上原话时）', 'anim', 0, 0.5, 0.01, 0.1)),
  R('travel', '入场位移（短边比例）', 'anim', 0, 0.8, 0.01, 0.3),
  R('blur', '拖影长度（倍数，0 = 不拖影）', 'anim', 0, 2, 0.05, 1),
  R('drift', '停住后继续漂（画面高比例）', 'anim', 0, 0.1, 0.002, 0.03),
  { ...sec(R('driftSec', '漂移缓停时间', 'anim', 0.1, 1.5, 0.01, 0.35)), when: [{ key: 'drift', not: [0] }] },
  Sel('exit', '退场方式', 'anim', 'auto', [['auto', '按编排轮换'], ['fling', '横向甩出'], ['fade', '淡出'], ['blink', '闪一下'], ['cut', '直接切掉']]),
  { ...sec(R('exitSec', '退场用时', 'anim', 0.05, 0.5, 0.01, 0.13)), when: [{ key: 'exit', is: ['auto', 'fling', 'fade'] }] },

  B('sweep', '绿字扫光', 'look', true),
  { ...C('sweepColor', '扫光颜色', CREAM), when: sweepOn },
  { ...sec(R('sweepDelay', '大词出现后几秒扫光', 'anim', 0, 2, 0.05, 0.45)), when: sweepOn },
  { ...sec(R('sweepSec', '扫光用时', 'anim', 0.08, 0.8, 0.01, 0.25)), when: sweepOn },
  { ...C('glowColor', '引号词辉光颜色', GLOW), whenAny: glowOn },
  { ...sec(R('glowSec', '辉光收敛时间', 'anim', 0.1, 1.5, 0.05, 0.6)), whenAny: glowOn },

  { ...Sel('brollFit', 'B-roll 适配', 'image', 'auto', [['auto', '自动'], ['cover', '铺满'], ['contain', '完整显示']]), when: roll },
  { ...R('brollPush', 'B-roll 慢推幅度', 'anim', 0, 0.2, 0.005, 0.04), when: roll },
  { ...R('wordSize', '素材上小斜体字大小（倍数）', 'text', 0.6, 2, 0.01, 1), when: roll },
  { ...R('wordY', '素材上小字高度（画面比例）', 'text', 0.2, 0.85, 0.005, 0.55), when: roll },
  I('img', 'B-roll 素材 1'), I('img2', 'B-roll 素材 2'), I('img3', 'B-roll 素材 3'), I('img4', 'B-roll 素材 4'),

  B('subs', '用字卡代替字幕（收走字幕轨）', 'text', true),
  { ...B('subShow', '底部另加一行小字幕', 'text', false), when: [{ key: 'subs', is: [true] }] },
  { ...R('subSize', '小字幕字号（倍数）', 'text', 0.5, 1.6, 0.01, 0.85), when: [{ key: 'subs', is: [true] }, { key: 'subShow', is: [true] }] },
  { ...R('subY', '小字幕高度（画面比例）', 'text', 0.6, 0.96, 0.005, 0.8), when: [{ key: 'subs', is: [true] }, { key: 'subShow', is: [true] }] }
]
export const E19_LOCK_EFFECT: Eb3EffectDef = {
  id: E19_LOCK_ID,
  name: '人物叙事 · 锁头大字（整片：脸钉住缓缓拉远、头后和身前大字卡、拖影甩入）',
  category: 'eb3',
  durationFrames: 600,
  params: E19_LOCK_PARAMS
}

// ── 画整片 ──────────────────────────────────────────────────────────

export function lockLookOf(v: MotionValues): LockLook {
  const pick = (key: string, fallback: string, weight: number): LockFace => {
    if (!key) return { family: fallback, weight }
    const def = effectFontDef(key)
    return { family: `"${def.family}", ${fallback}`, weight: def.weight }
  }
  const whiteKey = strParam(v, 'whiteFont', '')
  return {
    ink: strParam(v, 'ink', '#FFFFFF'),
    green: strParam(v, 'green', E19_LOCK_GREEN),
    sweep: strParam(v, 'sweepColor', CREAM),
    glow: strParam(v, 'glowColor', GLOW),
    white: pick(whiteKey, WHITE_STACK, 900),
    small: pick(whiteKey, SMALL_STACK, 700),
    serif: pick(strParam(v, 'greenFont', ''), GREEN_STACK, 900),
    italic: boolParam(v, 'italic', true),
    big: numParam(v, 'bigSize', 1),
    smallK: numParam(v, 'smallSize', 1),
    maxW: numParam(v, 'maxWidth', 0.74),
    overlap: numParam(v, 'overlap', 0.2),
    shadow: numParam(v, 'shadow', 0.6)
  }
}
export function lockCamOf(v: MotionValues): LockCam {
  return {
    lock: boolParam(v, 'lockOn', true) ? clamp01(numParam(v, 'lockStrength', 1)) : 0,
    place: strParam(v, 'lockPlace', 'auto') === 'fixed' ? 'fixed' : 'auto',
    x: numParam(v, 'lockX', 0.5),
    y: numParam(v, 'lockY', 0.44),
    zoomBase: numParam(v, 'zoomBase', 1.06),
    zoomMax: numParam(v, 'zoomMax', 1.45),
    nearZoom: numParam(v, 'nearZoom', 1.2),
    pull: numParam(v, 'pull', 0.16)
  }
}
export function lockMotionOf(v: MotionValues, W: number, H: number): LockMotion {
  return {
    enterSec: numParam(v, 'enterSec', 0.17),
    stagger: numParam(v, 'stagger', 0.1),
    travel: numParam(v, 'travel', 0.3) * Math.min(W, H),
    blur: numParam(v, 'blur', 1),
    drift: numParam(v, 'drift', 0.03) * H,
    driftSec: numParam(v, 'driftSec', 0.35),
    exitSec: numParam(v, 'exitSec', 0.13),
    W
  }
}
/** 面板单独使用（没有编排）：按文字参数出一张头后卡、一张身前卡 */
function soloEvents(v: MotionValues): LockEvent[] {
  const out: LockEvent[] = []
  const big = strParam(v, 'big', '不敢发')
  if (big) out.push({ t: 0.1, k: 'card', card: { pos: 'behind', lead: strParam(v, 'lead', '差一点'), big, tail: strParam(v, 'tail', ''), ink: 'green', sweep: true } })
  const big2 = strParam(v, 'big2', '尴尬')
  if (big2) out.push({ t: 1, k: 'card', card: { pos: 'front', lead: strParam(v, 'lead2', '最怕的是'), big: big2, tail: strParam(v, 'tail2', ''), ink: 'white', sweep: true } })
  return out
}
let personCanvas: HTMLCanvasElement | null = null
/**
 * 人像画到和原画一样的坐标。抠像视频最长边只有 960，直接盖上去头后有字时人会变软：
 * 只拿它当遮罩（mask），颜色取原画（colour）。mask 是抠像素材记号或已经画好的抠像层。
 */
export function personFrame(tools: Eb3Tools, mask: string | HTMLCanvasElement, colour: HTMLCanvasElement | null, box: Box, W: number, H: number): HTMLCanvasElement | null {
  if (!mask || typeof document === 'undefined') return null
  const pict = typeof mask === 'string' ? pictOf(tools.image(mask) ?? null) : null
  if (typeof mask === 'string' && !pict) return null
  personCanvas ??= document.createElement('canvas')
  if (personCanvas.width !== W || personCanvas.height !== H) {
    personCanvas.width = W
    personCanvas.height = H
  }
  const g = personCanvas.getContext('2d')
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalCompositeOperation = 'source-over'
  g.clearRect(0, 0, W, H)
  if (pict) g.drawImage(pict.img, box.x, box.y, box.w, box.h)
  else g.drawImage(mask as HTMLCanvasElement, 0, 0)
  if (colour) {
    g.globalCompositeOperation = 'source-in'
    g.drawImage(colour, 0, 0)
    g.globalCompositeOperation = 'source-over'
  }
  return personCanvas
}
function softLine(c: Ctx, text: string, x: number, y: number, size: number, font: string, color: string): void {
  c.save()
  c.font = font
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = color
  c.shadowColor = 'rgba(0,0,0,0.6)'
  c.shadowBlur = size * 0.28
  c.shadowOffsetY = size * 0.05
  c.fillText(text, x, y)
  c.restore()
}

export const E19_LOCK_PAINTER: Eb3Painter = (work, c, box, item, v, tools) => {
  const { W, H } = frameOf(work)
  const S = Math.min(W, H)
  const t = timeOf(item)
  const dur = Math.max(0.1, item.duration ?? 6)
  const matted = isMatted(work, c, box, item)
  const snap = tools.snapshot('e19lock', work)
  if (!snap) return
  const orig = matted ? originalFrame(tools, v, box, W, H) : null
  const person = matted ? (orig ? personFrame(tools, snap, orig, box, W, H) : snap) : personFrame(tools, strParam(v, '__person', ''), snap, box, W, H)
  const base = orig ?? (matted ? null : snap)

  const planned = parseLockBeats(strParam(v, 'beats', ''))
  const schedule = lockSchedule(planned.length ? planned : soloEvents(v), dur, {
    autoCut: boolParam(v, 'autoCut', true),
    shotLen: numParam(v, 'shotLen', 4.5),
    reframe: boolParam(v, 'reframe', true)
  })
  const geo = lockSource(box, W, H)
  const samples = parseLockTrack(strParam(v, 'track', ''))
  const t0 = numParam(v, 'trackBase', 0)
  const still = faceRect(item, box, snap)
  const stillFace: Box = { x: (still.x - box.x) / Math.max(1, box.w), y: (still.y - box.y) / Math.max(1, box.h), w: still.w / Math.max(1, box.w), h: still.h / Math.max(1, box.h) }
  const cam = lockCamOf(v)
  const plans = new Map<string, LockShotPlan>()
  const shotSamples = (k: number): LockSample[] => {
    const shot = schedule.shots[k]!
    return samples.filter((s) => s.t >= t0 + shot.t - 0.05 && s.t <= t0 + shot.end + 0.05)
  }
  const facesOr = (faces: Box[], at: number): Box[] => (faces.length ? faces : [lockSmoothFace(samples, t0 + at, 1) ?? stillFace])
  // 一个镜头里原片有跳切时：固定点整镜头共用（脸不换位置），放大倍数按跳切之间的每一段分别算
  const planOf = (k: number, at: number): LockShotPlan => {
    const seg = lockSegment(samples, t0 + at)
    const key = `${k}:${seg.from}`
    let p = plans.get(key)
    if (!p) {
      const shot = schedule.shots[k]!
      let whole = plans.get(`${k}:all`)
      if (!whole) {
        whole = lockShotPlan(geo, facesOr(shotSamples(k), at), shot.near, cam)
        plans.set(`${k}:all`, whole)
      }
      p = lockShotPlan(geo, facesOr(shotSamples(k).filter((s) => inSegment(s, seg)), at), shot.near, cam, whole)
      plans.set(key, p)
    }
    return p
  }
  const shotAt = (at: number): number => {
    let k = 0
    for (let j = 0; j < schedule.shots.length; j++) if (schedule.shots[j]!.t <= at + 1e-6) k = j
    return k
  }
  const k = shotAt(t)
  const shot = schedule.shots[k]!
  const uOf = (at: number, s: LockShot): number => (at - s.t) / Math.max(0.1, s.end - s.t)
  const now = samples.length ? lockSmoothFace(samples, t0 + t, numParam(v, 'lockSmooth', 0.1)) : null
  const draw = lockDraw(geo, planOf(k, t), now, uOf(t, shot), cam.lock)

  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  c.filter = 'none'
  const layer = (img: HTMLCanvasElement): void => {
    const s = geo.src
    c.drawImage(img, s.x, s.y, s.w, s.h, draw.ox, draw.oy, draw.w, draw.h)
  }
  const roll = schedule.rolls.find((r) => t >= r.t - 1e-6 && t < r.end)
  const pic = roll ? ringMaterial(v, tools, { t: roll.t, k: 'broll', ids: roll.ids }) : null
  if (roll && pic) {
    drawMaterial(c, W, H, pic, strParam(v, 'brollFit', 'auto'), numParam(v, 'brollPush', 0.04) * clamp01((t - roll.t) / Math.max(1, roll.end - roll.t)))
    // 素材上只放逐词小斜体字，硬替换
    const step = (roll.end - roll.t) / Math.max(1, roll.words.length)
    let word = ''
    roll.words.forEach((w, j) => {
      if (t - roll.t >= (w.d ?? j * step) - 1e-6) word = w.t
    })
    if (word) {
      const size = S * 0.052 * numParam(v, 'wordSize', 1)
      softLine(c, word, W / 2, H * numParam(v, 'wordY', 0.55), size, `italic 700 ${size.toFixed(1)}px ${GREEN_STACK}`, strParam(v, 'ink', '#FFFFFF'))
    }
  } else {
    c.clearRect(0, 0, W, H)
    if (base) layer(base)
    const occluded = boolParam(v, 'behindOn', true) && (matted || Boolean(strParam(v, '__depthMattes', '')) || Boolean(strParam(v, '__person', '')))
    const active = schedule.cards.filter((card) => t >= card.t - 1e-6 && (card.hold || t < card.end - 1e-6))
    if (active.length) {
      const look = lockLookOf(v)
      const motion = lockMotionOf(v, W, H)
      const enter = strParam(v, 'enter', 'auto')
      const exit = strParam(v, 'exit', 'auto')
      const fx: LockFx = { sweep: boolParam(v, 'sweep', true), sweepDelay: numParam(v, 'sweepDelay', 0.45), sweepSec: numParam(v, 'sweepSec', 0.25), glowSec: numParam(v, 'glowSec', 0.6), halo: numParam(v, 'halo', 0.55) }
      const place: LockPlace = { behindX: numParam(v, 'behindX', 0), behindY: numParam(v, 'behindY', 0), frontX: numParam(v, 'frontX', 0), frontY: numParam(v, 'frontY', 0.66) }
      const cover = numParam(v, 'cover', 0.42)
      const measure: LockMeasure = (font, text) => {
        c.font = font
        const r = c.measureText(text)
        const size = parseFloat(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? '40')
        return { w: r.width, asc: r.actualBoundingBoxAscent || size * 0.82, desc: Math.max(r.actualBoundingBoxDescent || 0, size * 0.06) }
      }
      const built = active.map((card) => {
        const cardShot = shotAt(card.t)
        const face = lockFaceAt(geo, planOf(cardShot, card.t + 0.4), uOf(card.t + 0.4, schedule.shots[cardShot]!))
        const placed: LockPlaced = { ...card, enter: enter === 'auto' ? card.enter : (enter as LockFrom), leave: exit === 'auto' ? card.leave : (exit as LockOut) }
        const layout = layoutLockCard(measure, placed, { W, H, face, hidden: placed.pos === 'behind' && occluded ? Math.max(0.01, cover) : 0, hair: numParam(v, 'hair', 0.3) }, look, place)
        // 头后卡改画在头发上时，从下往上 / 从上往下进场会扫过脸：改从左侧进
        if (placed.pos === 'behind' && !layout.under && (placed.enter === 'up' || placed.enter === 'down')) placed.enter = 'left'
        return { placed, layout }
      })
      const under = built.filter((x) => x.layout.under)
      under.forEach((x) => paintLockCard(c, x.placed, x.layout, t, motion, look, fx))
      c.globalAlpha = 1
      if (person && (matted || under.length)) layer(person)
      built.filter((x) => !x.layout.under).forEach((x) => paintLockCard(c, x.placed, x.layout, t, motion, look, fx))
    } else if (person && matted) layer(person)
  }
  // 换镜头的暖白过曝，快速衰减
  const flash = numParam(v, 'flash', 1)
  const flashSec = numParam(v, 'flashSec', 0.4)
  if (flash > 0 && shot.t > 0.05 && t - shot.t < flashSec) {
    const q = clamp01((t - shot.t) / Math.max(0.01, flashSec))
    c.globalCompositeOperation = 'screen'
    c.globalAlpha = clamp01(0.55 * flash * (1 - q) ** 1.5)
    c.fillStyle = strParam(v, 'flashColor', FLASH)
    c.fillRect(0, 0, W, H)
    c.globalCompositeOperation = 'source-over'
    c.globalAlpha = 1
  }
  if (boolParam(v, 'subs', true) && boolParam(v, 'subShow', false)) {
    const text = strParam(v, '__sub', '').replace(/\*\*/g, '').replace(/[。，、,.；;：:\s]+$/u, '')
    if (text) {
      let size = S * 0.042 * numParam(v, 'subSize', 0.85)
      const font = (px: number): string => `700 ${px.toFixed(1)}px ${SMALL_STACK}`
      c.font = font(size)
      const wide = c.measureText(text).width
      if (wide > W * 0.9) size *= (W * 0.9) / wide
      softLine(c, text, W / 2, H * numParam(v, 'subY', 0.8), size, font(size), strParam(v, 'ink', '#FFFFFF'))
    }
  }
  c.restore()
}

/** 效果窗口缩略图：灰色人像 + 头后绿色大字 + 身前白色大字 */
export function paintLockThumb(c: CanvasRenderingContext2D, id: string, w: number, h: number): boolean {
  if (id !== E19_LOCK_ID) return false
  const S = Math.min(w, h)
  c.save()
  c.fillStyle = '#6b5a50'
  c.fillRect(0, 0, w, h)
  const face: Box = { x: w / 2 - S * 0.1, y: h * 0.42, w: S * 0.2, h: S * 0.26 }
  const look: LockLook = { ink: '#FFFFFF', green: E19_LOCK_GREEN, sweep: CREAM, glow: GLOW, white: { family: WHITE_STACK, weight: 900 }, small: { family: SMALL_STACK, weight: 700 }, serif: { family: GREEN_STACK, weight: 900 }, italic: true, big: 1.05, smallK: 1.2, maxW: 0.86, overlap: 0.2, shadow: 0.6 }
  const measure: LockMeasure = (font, text) => {
    c.font = font
    const r = c.measureText(text)
    const size = parseFloat(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? '20')
    return { w: r.width, asc: r.actualBoundingBoxAscent || size * 0.82, desc: size * 0.1 }
  }
  const place: LockPlace = { behindX: 0, behindY: 0, frontX: 0, frontY: 0.8 }
  const flat = (layout: LockLayout): void => {
    for (const line of layout.lines) {
      c.font = line.font
      c.fillStyle = line.fill
      c.textBaseline = 'alphabetic'
      c.fillText(line.text, line.x, line.y)
    }
  }
  flat(layoutLockCard(measure, { pos: 'behind', lead: '差一点', big: '不敢发', tail: '', ink: 'green' }, { W: w, H: h, face, hidden: 0.42 }, look, place))
  c.fillStyle = '#d8c3ae'
  c.beginPath()
  c.ellipse(w / 2, face.y + face.h * 0.5, face.w * 0.6, face.h * 0.62, 0, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = '#1d1c1e'
  c.beginPath()
  c.ellipse(w / 2, h * 1.06, S * 0.36, S * 0.36, 0, Math.PI, 0)
  c.fill()
  flat(layoutLockCard(measure, { pos: 'front', lead: '最怕的是', big: '尴尬', tail: '', ink: 'white' }, { W: w, H: h, face, hidden: 0 }, look, place))
  c.restore()
  return true
}
