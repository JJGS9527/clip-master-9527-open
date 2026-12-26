/**
 * 人物叙事 风格15「纵深叠字」（fx-e19-s15）：字分身后、身前两个平面，各走各的节奏。
 * - 身后层（back / head / panel）：头后大词 + 沿着人侧面往下叠的小词、常驻大标题（数字逐个落下）、头后素材卡；
 * - 身前层（card / say）：白细斜体引子 + 天蓝粗斜体大词，或胸前一词一换的白色小字；
 * - collage：白纸页细波浪线上，素材叠成一小摞再散开成错位拼贴。
 */
import { effectFontDef, effectFontOptions } from './effectFonts'
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import type { Eb3EffectDef, Eb3Painter, Eb3Tools } from './fxEb3'
import { B, C, I, R, Sel, T, clamp, clamp01, frameOf, lerp, pictOf, sec, timeOf, type Box, type Ctx, type Pict } from './fxWgKit'
import {
  cellsOf, coverage, depthFace, depthFlash, depthPerson, depthPlate, depthSprite, depthStage, depthView, easeInOut, easeOut, fitInk, inkSize,
  paintShine, placeBehind, screenRows, silAt, smearSprite, viewBox, withScale, putSprite, type DepthInk, type DepthStage, type DepthView, type ScreenRow
} from './editor19Depth'
import { ringMaterial } from './editor19Ring'

export const E19_DEEP_ID = 'fx-e19-s15'
export const E19_STACK_KINDS = ['w', 'a', 'A'] as const
export type StackKind = (typeof E19_STACK_KINDS)[number]
const ITALIC_STACK = '"KB Heavy SC", "Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei", sans-serif'
const THIN_STACK = '"KB Light SC", "Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei", sans-serif'
const SHUTTER = 1 / 20

export type StackWord = { t: string; s: StackKind; d?: number }
export type SayWord = { t: string; d?: number }
export type DeepEvent =
  | { t: number; k: 'card'; lead: string; big: string; tail: string; db?: number; dt?: number }
  | { t: number; k: 'back'; lead: string; big: string; stack: StackWord[]; db?: number }
  | { t: number; k: 'head'; top: string; big: string; unit: string; db?: number; du?: number }
  | { t: number; k: 'say'; words: SayWord[] }
  | { t: number; k: 'panel'; ids: string[] }
  | { t: number; k: 'collage'; ids: string[]; layout: '' | 'spread' | 'slide' }
  | { t: number; k: 'cut'; near?: boolean }
  | { t: number; k: 'clear' }

const clip = (x: unknown, n: number): string => Array.from(String(x ?? '').replace(/[^\S\n]+/g, ' ').trim()).slice(0, n).join('')
const num = (x: unknown): number | undefined => {
  const n = Number(x)
  return x !== undefined && x !== '' && Number.isFinite(n) ? Math.max(0, n) : undefined
}
const words = (x: unknown): SayWord[] =>
  Array.isArray(x)
    ? (x as Array<{ t?: unknown; d?: unknown }>).flatMap((w) => {
      const text = clip(w?.t, 24)
      const d = num(w?.d)
      return text ? [{ t: text, ...(d !== undefined ? { d } : {}) }] : []
    })
    : []

const beatCache = new Map<string, DeepEvent[]>()
export function parseDeepBeats(raw: string): DeepEvent[] {
  if (!raw) return []
  const hit = beatCache.get(raw)
  if (hit) return hit
  const out: DeepEvent[] = []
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
    const d = (key: string): Partial<Record<string, number>> => {
      const n = num(o[key])
      return n !== undefined ? { [key]: n } : {}
    }
    const ids = Array.isArray(o.ids) ? o.ids.map(String) : []
    if (o.k === 'card') {
      const big = clip(o.big, 24)
      if (big) out.push({ t, k: 'card', lead: clip(o.lead, 30), big, tail: clip(o.tail, 24), ...d('db'), ...d('dt') })
    } else if (o.k === 'back') {
      const big = clip(o.big, 16)
      if (!big) continue
      const stack: StackWord[] = Array.isArray(o.stack)
        ? (o.stack as Array<{ t?: unknown; s?: unknown; d?: unknown }>).flatMap((w) => {
          const text = clip(w?.t, 12)
          const wd = num(w?.d)
          const s: StackKind = E19_STACK_KINDS.includes(w?.s as StackKind) ? (w!.s as StackKind) : 'a'
          return text ? [{ t: text, s, ...(wd !== undefined ? { d: wd } : {}) }] : []
        }).slice(0, 8)
        : []
      out.push({ t, k: 'back', lead: clip(o.lead, 30), big, stack, ...d('db') })
    } else if (o.k === 'head') {
      const big = clip(o.big, 12)
      if (big) out.push({ t, k: 'head', top: clip(o.top, 24), big, unit: clip(o.unit, 16), ...d('db'), ...d('du') })
    } else if (o.k === 'say') {
      const list = words(o.words)
      if (list.length) out.push({ t, k: 'say', words: list })
    } else if (o.k === 'panel') out.push({ t, k: 'panel', ids })
    else if (o.k === 'collage') out.push({ t, k: 'collage', ids, layout: o.layout === 'slide' || o.layout === 'spread' ? o.layout : '' })
    else if (o.k === 'cut') out.push({ t, k: 'cut', ...(o.near !== undefined ? { near: Boolean(o.near) } : {}) })
    else if (o.k === 'clear') out.push({ t, k: 'clear' })
  }
  out.sort((a, b) => a.t - b.t)
  if (beatCache.size > 24) beatCache.clear()
  beatCache.set(raw, out)
  return out
}

type BackEvent = Extract<DeepEvent, { k: 'back' | 'head' | 'panel' }>
type FrontEvent = Extract<DeepEvent, { k: 'card' | 'say' }>
type PageEvent = Extract<DeepEvent, { k: 'collage' }>
export type Span<E> = { t: number; end: number; ev: E; index: number; leaves: boolean }
export type DeepShot = { t: number; end: number; near: boolean }
export type DeepSchedule = { backs: Array<Span<BackEvent>>; fronts: Array<Span<FrontEvent>>; pages: Array<Span<PageEvent>>; shots: DeepShot[]; cuts: number[] }

/**
 * 身后层留到下一个身后层 / 拼贴页 / cut / clear；身前层互相替换。
 * exitLast：最后一个身后层也在片尾退场（面板单独使用时没有下一层，不这样退场参数就没有作用）。
 */
export function deepSchedule(events: DeepEvent[], dur: number, exitLast = false): DeepSchedule {
  const out: DeepSchedule = { backs: [], fronts: [], pages: [], shots: [], cuts: [] }
  let back: Span<BackEvent> | null = null
  let front: Span<FrontEvent> | null = null
  let page: Span<PageEvent> | null = null
  const close = <E>(s: Span<E> | null, t: number): null => {
    if (s) {
      s.end = t
      s.leaves = true
    }
    return null
  }
  const marks: Array<{ t: number; near: boolean }> = [{ t: 0, near: false }]
  for (const ev of events) {
    if (ev.k === 'back' || ev.k === 'head' || ev.k === 'panel') {
      back = close(back, ev.t)
      page = close(page, ev.t)
      back = { t: ev.t, end: dur, ev, index: out.backs.length, leaves: false }
      out.backs.push(back)
    } else if (ev.k === 'card' || ev.k === 'say') {
      front = close(front, ev.t)
      front = { t: ev.t, end: dur, ev, index: out.fronts.length, leaves: false }
      out.fronts.push(front)
    } else if (ev.k === 'collage') {
      back = close(back, ev.t)
      front = close(front, ev.t)
      page = close(page, ev.t)
      page = { t: ev.t, end: dur, ev, index: out.pages.length, leaves: false }
      out.pages.push(page)
    } else {
      back = close(back, ev.t)
      front = close(front, ev.t)
      page = close(page, ev.t)
      if (ev.k === 'cut') {
        out.cuts.push(ev.t)
        marks.push({ t: ev.t, near: ev.near ?? !marks[marks.length - 1]!.near })
      }
    }
  }
  if (exitLast && back) back.leaves = true
  out.shots = marks.map((m, i) => ({ t: m.t, near: m.near, end: marks[i + 1]?.t ?? Math.max(dur, m.t + 0.5) }))
  return out
}

// ── 外观 ────────────────────────────────────────────────────────────

export type DeepLook = {
  accent: string
  accent2: string
  twoTone: boolean
  ink: string
  bold: { family: string; weight: number }
  thin: { family: string; weight: number }
  say: { family: string; weight: number }
  italic: number
  shadow: number
  backSize: number
  leadSize: number
  stackSize: number
  headSize: number
  unitSize: number
  cardSize: number
  sayWordSize: number
}
export function deepLookOf(v: MotionValues): DeepLook {
  const font = (key: string, stack: string, weight: number): { family: string; weight: number } => {
    if (!key) return { family: stack, weight }
    const def = effectFontDef(key)
    return { family: `"${def.family}", ${stack}`, weight: def.weight }
  }
  return {
    accent: strParam(v, 'accent', '#0C9CFF'),
    accent2: strParam(v, 'accent2', '#17DAFF'),
    twoTone: boolParam(v, 'twoTone', true),
    ink: strParam(v, 'ink', '#FFFFFF'),
    bold: font(strParam(v, 'bigFont', ''), ITALIC_STACK, 900),
    thin: font(strParam(v, 'thinFont', ''), THIN_STACK, 300),
    say: font(strParam(v, 'sayFont', ''), ITALIC_STACK, 900),
    italic: (numParam(v, 'italic', 11) * Math.PI) / 180,
    shadow: numParam(v, 'shadow', 0.55),
    backSize: numParam(v, 'backSize', 1),
    leadSize: numParam(v, 'leadSize', 1),
    stackSize: numParam(v, 'stackSize', 1),
    headSize: numParam(v, 'headSize', 1),
    unitSize: numParam(v, 'unitSize', 1),
    cardSize: numParam(v, 'cardSize', 1),
    sayWordSize: numParam(v, 'sayWordSize', 1)
  }
}
const accentInk = (l: DeepLook, shadow: number, italic = true): DepthInk => ({
  family: l.bold.family, weight: l.bold.weight, italic: italic ? l.italic : 0, fill: l.accent, ...(l.twoTone ? { fill2: l.accent2, gradient: 'h' as const } : {}), shadow
})
const thinInk = (l: DeepLook): DepthInk => ({ family: l.thin.family, weight: l.thin.weight, italic: l.italic, fill: l.ink, shadow: Math.min(1, l.shadow + 0.2) })
const boldInk = (l: DeepLook, italic: boolean): DepthInk => ({ family: l.bold.family, weight: l.bold.weight, italic: italic ? l.italic : 0, fill: l.ink, shadow: l.shadow })
const sayInk = (l: DeepLook): DepthInk => ({ family: l.say.family, weight: l.say.weight, fill: l.ink, shadow: Math.min(1, l.shadow + 0.25) })

export type DeepPiece = {
  key: string
  text: string
  size: number
  ink: DepthInk
  x: number
  y: number
  w: number
  h: number
  /** 比本段起点晚几秒出 */
  at: number
  /** 从哪进来 */
  from: 'left' | 'right' | 'up' | 'down' | 'pop'
  /** 两侧放不下时改摆在身前 */
  front?: boolean
}
const piece = (key: string, text: string, size: number, ink: DepthInk, x: number, y: number, at: number, from: DeepPiece['from']): DeepPiece => {
  const m = inkSize(text, size, ink)
  return { key, text, size, ink, x, y, w: m.w, h: m.h, at, from }
}

export type DeepPlace = { cover: number; stackHide: number; stackSide: 'auto' | 'left' | 'right'; backX: number; backY: number; headX: number; headY: number; cardX: number; cardY: number; sayY: number }

type Geo = { W: number; H: number; S: number; land: boolean; f: Box; faceCx: number; rows: ScreenRow[]; wide: ScreenRow[] }
function geoOf(st: DepthStage, view: DepthView, face: Box, at: number): Geo {
  const f = viewBox(st, view, face)
  return { W: st.W, H: st.H, S: st.S, land: st.W > st.H * 1.05, f, faceCx: f.x + f.w / 2, rows: screenRows(st, view, silAt(st.sil, st.t0 + at), face), wide: screenRows(st, view, silAt(st.sil, st.t0 + at, true), face) }
}
/** 这一段高度里人的左右边 */
function edgeAt(rows: ScreenRow[], y0: number, y1: number): { l: number; r: number } | null {
  const hit = rows.filter((r) => Math.min(y1, r.y1) - Math.max(y0, r.y0) > 0)
  if (!hit.length) return null
  const med = (a: number[]): number => a.sort((p, q) => p - q)[Math.floor(a.length / 2)]!
  return { l: med(hit.map((r) => r.l)), r: med(hit.map((r) => r.r)) }
}

/** 这一段里下巴最低到哪（画面像素）：胸前的字放在它下面，头一低也不压下巴 */
function chinLow(st: DepthStage, view: DepthView, from: number, to: number): number {
  const part = st.samples.filter((s) => s.t >= st.t0 + from - 0.2 && s.t <= st.t0 + to + 0.2)
  const list: Box[] = part.length ? part : [depthFace(st, from, to)]
  return Math.max(...list.map((n) => {
    const f = viewBox(st, view, n)
    return f.y + f.h * 1.05
  }))
}

/** 头后大词 + 引子 + 沿身叠字 */
export function layoutBack(g: Geo, ev: Extract<DeepEvent, { k: 'back' }>, look: DeepLook, place: DeepPlace, behind: boolean, stagger: number): DeepPiece[] {
  const { W, H, S, land, f, faceCx, rows, wide } = g
  const out: DeepPiece[] = []
  const bigInk = accentInk(look, look.shadow)
  const maxW = W * (land ? 0.56 : 0.9)
  const sizeAt = (k: number): number => fitInk(ev.big, S * 0.24 * look.backSize * k, bigInk, maxW)
  const leadInk = thinInk(look)
  const leadSize = ev.lead ? fitInk(ev.lead, S * 0.065 * look.leadSize, leadInk, W * 0.8) : 0
  const lm = ev.lead ? inkSize(ev.lead, leadSize, leadInk) : null
  const spot = placeBehind({
    W, H, rows, face: f, cover: behind ? place.cover : 0, cells: cellsOf(ev.big), preferY: f.y - f.h * 0.2, top: Math.max(H * 0.03, lm ? lm.h * 0.9 : 0), bottom: H,
    ks: [1, 0.9, 0.8, 0.7, 0.6], size: (k) => inkSize(ev.big, sizeAt(k), bigInk), side: -1
  })
  if (!spot) return out
  const size = sizeAt(spot.k)
  const bm = inkSize(ev.big, size, bigInk)
  const bx = spot.x + place.backX * W
  const by = spot.y + place.backY * H
  const bigAt = ev.db ?? (ev.lead ? stagger : 0)
  if (lm) out.push(piece('lead', ev.lead, leadSize, leadInk, clamp(bx + bm.w * 0.04, W * 0.02, W * 0.98 - lm.w), Math.max(H * 0.015, by - lm.h * 0.78), 0, 'left'))
  out.push(piece('big', ev.big, size, bigInk, bx, by, bigAt, 'up'))
  if (!ev.stack.length) return out
  // 叠字放在人旁边空得多的一侧
  const band = edgeAt(wide, by + bm.h, by + bm.h * 2) ?? { l: f.x - f.w * 0.3, r: f.x + f.w * 1.3 }
  let side: 1 | -1 = W - band.r >= band.l ? 1 : -1
  if (place.stackSide === 'left') side = -1
  if (place.stackSide === 'right') side = 1
  const style = (s: StackKind): { ink: DepthInk; size: number } =>
    s === 'w' ? { ink: thinInk(look), size: S * 0.062 * look.stackSize } : s === 'A' ? { ink: accentInk(look, look.shadow), size: S * 0.125 * look.stackSize } : { ink: accentInk(look, look.shadow), size: S * 0.092 * look.stackSize }
  // 人拍得近、两侧装不下叠字时，改在胸前空的一侧叠成一列（身后大词 + 身前叠字，层次还在）
  const widest = Math.max(...ev.stack.map((w) => inkSize(w.t, style(w.s).size, style(w.s).ink).w))
  const room = side > 0 ? W - band.r : band.l
  const front = behind && room < widest * 0.6
  const floor = H * (front ? (land ? 0.95 : 0.84) : land ? 0.7 : 0.62)
  const startY = front ? Math.max(f.y + f.h * 1.12, H * (land ? 0.6 : 0.58)) : by + bm.h * 0.9
  const heights = ev.stack.map((w) => inkSize(w.t, style(w.s).size, style(w.s).ink).h * 1.04)
  const total = heights.reduce((a, h) => a + h, 0)
  const shrink = total > floor - startY ? clamp((floor - startY) / total, 0.55, 1) : 1
  let y = startY
  let delay = bigAt + stagger
  ev.stack.forEach((w, i) => {
    const s = style(w.s)
    const size2 = s.size * shrink
    const m = inkSize(w.t, size2, s.ink)
    if (front) {
      const x = clamp(side > 0 ? W * 0.95 - m.w - i * W * 0.012 : W * 0.05 + i * W * 0.012, W * 0.02, W * 0.98 - m.w)
      delay = w.d ?? delay
      out.push({ ...piece('s' + i, w.t, size2, s.ink, x, y, delay, side > 0 ? 'right' : 'left'), front: true })
      delay += stagger
      y += m.h * 1.04
      return
    }
    const at = (sideSign: 1 | -1, hide: number): number => {
      const e = edgeAt(wide, y, y + m.h) ?? { l: faceCx - f.w * 0.7, r: faceCx + f.w * 0.7 }
      return clamp(sideSign > 0 ? e.r - m.w * hide : e.l - m.w * (1 - hide), W * 0.02, W * 0.98 - m.w)
    }
    // 每个词最多藏三分之一个字，三四个字的词也认得出
    const hide = Math.min(place.stackHide, 0.35 / Math.max(1, Array.from(w.t).length))
    let x = at(side, behind ? hide : -0.05)
    // 挡过头了往外挪
    if (behind && coverage(wide, x, y, x + m.w, y + m.h) > 0.4) x = at(side, 0.02)
    // 挨着身体那个字最多挡四成，不然认不出
    const cw = m.w / Math.max(1, Array.from(w.t).length)
    const inner = (): number => coverage(wide, side > 0 ? x : x + m.w - cw, y, side > 0 ? x + cw : x + m.w, y + m.h)
    for (let n = 0; behind && n < 12 && inner() > 0.4; n++) x = clamp(x + side * m.h * 0.12, W * 0.02, W * 0.98 - m.w)
    delay = w.d ?? delay
    // 贴到画面边上还是认不出的，这一个词改画在身前；不换到另一侧，叠字保持一列
    const lost = behind && (inner() > 0.4 || coverage(wide, x, y, x + m.w, y + m.h) > 0.5)
    out.push({ ...piece('s' + i, w.t, size2, s.ink, x, y, delay, side > 0 ? 'left' : 'right'), ...(lost ? { front: true } : {}) })
    delay += stagger
    y += m.h * 1.04
  })
  return out
}

/** 常驻大标题：上面一行细斜体，大字逐个落下，单位词靠大字右上 */
export function layoutHead(g: Geo, ev: Extract<DeepEvent, { k: 'head' }>, look: DeepLook, place: DeepPlace, behind: boolean, stagger: number, charStagger: number): DeepPiece[] {
  const { W, H, S, land, f, rows } = g
  const out: DeepPiece[] = []
  const ink = accentInk(look, look.shadow, false)
  const chars = Array.from(ev.big)
  const short = chars.length <= 2 || /^[0-9.%+\-]+$/.test(ev.big)
  const unitInk = boldInk(look, false)
  const unitSize = S * 0.085 * look.unitSize
  const um = ev.unit ? inkSize(ev.unit, unitSize, unitInk) : null
  const maxW = W * (land ? 0.55 : 0.9) - (um ? um.w * 0.9 : 0)
  const sizeAt = (k: number): number => fitInk(ev.big, S * (short ? 0.5 : 0.27) * look.headSize * k, ink, Math.max(W * 0.2, maxW))
  const topInk = thinInk(look)
  const topSize = ev.top ? fitInk(ev.top, S * 0.065 * look.leadSize, topInk, W * 0.8) : 0
  const tm = ev.top ? inkSize(ev.top, topSize, topInk) : null
  // 整块给单位词留出右边的位置，单位词才能接在大字右边读；被人挡多少只看大字，单位词那一角要露出来
  const spot = placeBehind({
    W, H, rows, face: f, cover: behind ? place.cover : 0, cells: cellsOf(ev.big), preferY: f.y - f.h * 0.15,
    top: Math.max(H * 0.04, tm ? tm.h * 1.1 + H * 0.02 : 0), bottom: H, ks: [1, 0.9, 0.8, 0.7, 0.6], side: -1,
    size: (k) => {
      const m = inkSize(ev.big, sizeAt(k), ink)
      return um ? { w: m.w + um.w * 0.95, h: m.h, cw: m.w, free: { x: m.w * 0.96, y: m.h * 0.12, w: um.w, h: um.h } } : { w: m.w, h: m.h }
    }
  })
  if (!spot) return out
  const size = sizeAt(spot.k)
  const bm = inkSize(ev.big, size, ink)
  const x = spot.x + place.headX * W
  const y = spot.y + place.headY * H
  const at = ev.db ?? 0.08
  let cx = x
  chars.forEach((ch, i) => {
    const m = inkSize(ch, size, ink)
    const next = i + 1 < chars.length ? inkSize(chars.slice(0, i + 1).join(''), size, ink).w : bm.w
    out.push(piece('c' + i, ch, size, ink, cx, y + (bm.h - m.h), at + i * charStagger, 'up'))
    cx = x + next + size * 0.01
  })
  const topX = tm ? clamp(x + bm.w * 0.08, W * 0.02, W * 0.98 - tm.w) : 0
  const topY = tm ? Math.max(H * 0.015, y - tm.h * 1.05) : 0
  if (um) {
    // 先放大字右边（依次抬高），放不下放大字下面（读序仍是先大字后单位）
    const rightX = x + bm.w * 0.96
    const spots: Array<[number, number]> = [[rightX, y + bm.h * 0.12], [rightX, y], [rightX, y - um.h * 0.5], [x, y + bm.h + um.h * 0.15]]
    // 不能和上面一行排成一行，否则会把单位词读到大字前面去
    const usable = spots.filter(([ux, uy]) => ux >= W * 0.02 && ux + um.w <= W * 0.98 && uy >= H * 0.02 && uy + um.h <= H * 0.98 && (!tm || uy + um.h / 2 > topY + tm.h))
    const clear = usable.find(([ux, uy]) => !behind || coverage(rows, ux, uy, ux + um.w, uy + um.h) <= 0.2)
    // 放在身后哪都会被挡时，还挨着大字放，改画在人前面，只避开脸
    const offFace = ([ux, uy]: [number, number]): boolean => ux + um.w <= f.x || ux >= f.x + f.w || uy + um.h <= f.y || uy >= f.y + f.h
    const [ux, uy] = clear ?? usable.find(offFace) ?? [rightX, y + bm.h * 0.12]
    out.push({
      ...piece('unit', ev.unit, unitSize, unitInk, clamp(ux, W * 0.02, W * 0.98 - um.w), Math.max(H * 0.02, uy), ev.du ?? at + chars.length * charStagger + stagger, 'right'),
      ...(behind && !clear ? { front: true } : {})
    })
  }
  if (tm) out.push(piece('top', ev.top, topSize, topInk, topX, topY, 0, 'left'))
  return out
}

/** 身前的字和身后层叠字撞上时让开：先往下挪，挪不动再挪到另一侧 */
function dodge(x: number, y: number, w: number, h: number, avoid: DeepPiece[], W: number, H: number, lowest: number, cx: number): { x: number; y: number } {
  const hits = (px: number, py: number): DeepPiece[] => avoid.filter((p) => p.x < px + w && p.x + p.w > px && p.y < py + h && p.y + p.h > py)
  const over = hits(x, y)
  if (!over.length) return { x, y }
  const down = Math.min(lowest, Math.max(...over.map((p) => p.y + p.h)) + H * 0.01)
  if (down >= y && !hits(x, down).length) return { x, y: down }
  const onRight = over.reduce((a, p) => a + p.x + p.w / 2, 0) / over.length >= cx
  const aside = onRight ? Math.min(...over.map((p) => p.x)) - w - W * 0.02 : Math.max(...over.map((p) => p.x + p.w)) + W * 0.02
  return { x: clamp(aside, W * 0.02, W * 0.98 - w), y }
}

/** 身前卡：引子、大词、尾字 */
export function layoutCard(g: Geo, ev: Extract<DeepEvent, { k: 'card' }>, look: DeepLook, place: DeepPlace, stagger: number, avoid: DeepPiece[] = []): DeepPiece[] {
  const { W, H, S, land, f, faceCx } = g
  const out: DeepPiece[] = []
  const bigInk = accentInk(look, look.shadow)
  const size = fitInk(ev.big, S * 0.13 * look.cardSize, bigInk, W * (land ? 0.56 : 0.92))
  const bm = inkSize(ev.big, size, bigInk)
  const leadInk = thinInk(look)
  const leadSize = ev.lead ? fitInk(ev.lead, S * 0.06 * look.leadSize, leadInk, W * 0.86) : 0
  const lm = ev.lead ? inkSize(ev.lead, leadSize, leadInk) : null
  const tailInk = boldInk(look, true)
  const tailSize = ev.tail ? fitInk(ev.tail, S * 0.055 * look.cardSize, tailInk, W * 0.8) : 0
  const tm = ev.tail ? inkSize(ev.tail, tailSize, tailInk) : null
  const cx = faceCx + place.cardX * W
  const height = (lm ? lm.h * 0.75 : 0) + bm.h + (tm ? tm.h * 0.7 : 0)
  const center = H * (land ? 0.74 : 0.66) + place.cardY * H
  const chin = f.y + f.h * 1.05
  const lowest = H * (land ? 0.96 : 0.86) - height
  const wide = Math.max(bm.w, lm ? lm.w + bm.w * 0.02 : 0)
  const spot = dodge(clamp(cx - bm.w / 2, W * 0.02, W * 0.98 - bm.w), Math.min(Math.max(chin, center - height / 2), lowest), wide, height, avoid, W, H, lowest, faceCx)
  const x = Math.min(spot.x, W * 0.98 - bm.w)
  const top = spot.y
  const y = top + (lm ? lm.h * 0.75 : 0)
  const bigAt = ev.db ?? (ev.lead ? stagger : 0)
  if (lm) out.push(piece('lead', ev.lead, leadSize, leadInk, clamp(x + bm.w * 0.02, W * 0.02, W * 0.98 - lm.w), top, 0, 'left'))
  out.push(piece('big', ev.big, size, bigInk, x, y, bigAt, 'down'))
  if (tm) out.push(piece('tail', ev.tail, tailSize, tailInk, clamp(x + bm.w - tm.w, W * 0.02, W * 0.98 - tm.w), y + bm.h * 0.82, ev.dt ?? bigAt + stagger, 'right'))
  return out
}

// ── 动画 ────────────────────────────────────────────────────────────

export type DeepMotion = { enterSec: number; travel: number; smear: number; exit: 'burst' | 'fade' | 'cut'; exitSec: number }
/** 按进场方向算这一刻的位移、拖影和透明度 */
export function deepPose(p: DeepPiece, t: number, m: DeepMotion): { x: number; y: number; tx: number; ty: number; alpha: number; sx: number; sy: number } | null {
  if (t < p.at - 1e-6) return null
  const q = clamp01((t - p.at) / Math.max(0.01, m.enterSec))
  const rest = (1 - q) ** 3
  const trail = q < 1 ? (m.smear * m.travel * 3 * (1 - q) ** 2 * SHUTTER) / Math.max(0.01, m.enterSec) : 0
  let x = p.x
  let y = p.y
  let tx = 0
  let ty = 0
  let sx = 1
  let sy = 1
  if (p.from === 'left' || p.from === 'right') {
    const dir = p.from === 'left' ? 1 : -1
    x -= dir * m.travel * p.h * 2.4 * rest
    tx = -dir * trail * p.h * 2
  } else if (p.from === 'up') {
    y -= m.travel * p.h * 0.9 * rest
    ty = -trail * p.h
    sy = 1 + 0.28 * m.smear * rest
  } else if (p.from === 'down') {
    y += m.travel * p.h * 0.9 * rest
    ty = trail * p.h
    sy = 1 + 0.28 * m.smear * rest
  } else {
    sx = sy = 1 + 0.08 * rest
  }
  return { x, y, tx, ty, alpha: q < 1 ? 0.55 + 0.45 * q : 1, sx, sy }
}
function paintPieces(c: Ctx, pieces: DeepPiece[], t: number, m: DeepMotion, shine?: { key: (k: string) => boolean; color: string; delay: number; sec: number }): void {
  for (const p of pieces) {
    const pose = deepPose(p, t, m)
    if (!pose) continue
    const sp = depthSprite(p.text, p.size, p.ink)
    if (!sp) continue
    const flat = Math.hypot(pose.tx, pose.ty) > sp.h * 0.06 ? depthSprite(p.text, p.size, { ...p.ink, shadow: 0 }) : null
    smearSprite(c, sp, flat, pose.x, pose.y, pose.tx, pose.ty, { alpha: pose.alpha, sx: pose.sx, sy: pose.sy })
    if (shine && shine.key(p.key)) paintShine(c, sp, pose.x, pose.y, shine.color, (t - p.at - shine.delay) / Math.max(0.05, shine.sec), pose.alpha, { sx: pose.sx, sy: pose.sy })
  }
}
/** 退场：整组绕中心放大几份、淡掉（径向爆开） */
function burstOut(c: Ctx, cx: number, cy: number, q: number, mode: DeepMotion['exit'], paint: () => void): void {
  if (q <= 0 || mode === 'cut') return paint()
  c.save()
  if (mode === 'fade') {
    c.globalAlpha *= 1 - q
    paint()
  } else {
    const base = c.globalAlpha
    for (let i = 6; i >= 1; i--) {
      c.save()
      const k = 1 + q * (0.12 + i * 0.1)
      c.translate(cx, cy)
      c.scale(k, k)
      c.translate(-cx, -cy)
      c.globalAlpha = base * (1 - q) * 0.2
      paint()
      c.restore()
    }
    c.globalAlpha = base * (1 - q) ** 2
    paint()
  }
  c.restore()
}

// ── 素材卡和白纸页 ──────────────────────────────────────────────────

let mosaicCanvas: HTMLCanvasElement | null = null
/** 素材按 cover 铺进框；u < 1 时先画成马赛克块，块越来越细 */
function paintPicture(c: Ctx, pic: Pict, x: number, y: number, w: number, h: number, u: number): void {
  const k = Math.max(w / pic.iw, h / pic.ih)
  const sw = w / k
  const sh = h / k
  const sx = (pic.iw - sw) / 2
  const sy = (pic.ih - sh) / 2
  if (u >= 1 || typeof document === 'undefined') {
    c.drawImage(pic.img, sx, sy, sw, sh, x, y, w, h)
    return
  }
  const cols = Math.round(lerp(6, 90, easeInOut(u)))
  const rows = Math.max(1, Math.round((cols * h) / w))
  mosaicCanvas ??= document.createElement('canvas')
  mosaicCanvas.width = cols
  mosaicCanvas.height = rows
  const g = mosaicCanvas.getContext('2d')
  if (!g) return
  g.drawImage(pic.img, sx, sy, sw, sh, 0, 0, cols, rows)
  c.save()
  c.imageSmoothingEnabled = false
  c.drawImage(mosaicCanvas, x, y, w, h)
  c.restore()
}
export type CardStyle = { border: number; borderColor: string; shadow: number; radius: number; shade: number }
/** 一张带边框和投影的卡（中心 + 大小 + 角度） */
function paintCard(c: Ctx, pic: Pict, cx: number, cy: number, w: number, h: number, rot: number, st: CardStyle, alpha: number, reveal = 1): void {
  if (alpha <= 0.004 || w < 2 || h < 2) return
  const b = st.border
  c.save()
  c.globalAlpha *= clamp01(alpha)
  c.translate(cx, cy)
  if (rot) c.rotate(rot)
  const x = -w / 2
  const y = -h / 2
  const r = Math.min(st.radius, w / 4, h / 4)
  const frame = new Path2D()
  if (r > 0.5) frame.roundRect(x - b, y - b, w + b * 2, h + b * 2, r + b)
  else frame.rect(x - b, y - b, w + b * 2, h + b * 2)
  if (st.shadow > 0) {
    c.save()
    c.shadowColor = `rgba(0,0,0,${(0.15 + 0.35 * st.shadow).toFixed(3)})`
    c.shadowBlur = Math.max(w, h) * 0.06 * st.shadow
    c.shadowOffsetY = Math.max(w, h) * 0.025 * st.shadow
    c.fillStyle = b > 0 ? st.borderColor : '#000000'
    c.fill(frame)
    c.restore()
  } else if (b > 0) {
    c.fillStyle = st.borderColor
    c.fill(frame)
  }
  const inner = new Path2D()
  if (r > 0.5) inner.roundRect(x, y, w, h, r)
  else inner.rect(x, y, w, h)
  c.save()
  c.clip(inner)
  paintPicture(c, pic, x, y, w, h, reveal)
  if (st.shade > 0) {
    c.fillStyle = `rgba(0,0,0,${clamp01(st.shade).toFixed(3)})`
    c.fillRect(x, y, w, h)
  }
  c.restore()
  c.restore()
}

/** 按张数排错位拼贴（中心点，画面比例）；每一种都有一张垫在正中，页上的字压在图上才读得清 */
type Spots = Array<[number, number]>
const PAGE_PORTRAIT: Spots[] = [
  [[0.5, 0.5]],
  [[0.45, 0.41], [0.56, 0.57]],
  [[0.38, 0.25], [0.55, 0.5], [0.44, 0.75]],
  [[0.38, 0.2], [0.63, 0.37], [0.45, 0.54], [0.6, 0.78]],
  [[0.38, 0.16], [0.63, 0.32], [0.46, 0.5], [0.62, 0.68], [0.39, 0.83]],
  [[0.37, 0.13], [0.64, 0.27], [0.38, 0.42], [0.59, 0.54], [0.36, 0.71], [0.64, 0.85]]
]
const PAGE_WIDE: Spots[] = [
  [[0.5, 0.5]],
  [[0.37, 0.45], [0.62, 0.56]],
  [[0.22, 0.4], [0.5, 0.53], [0.78, 0.42]],
  [[0.22, 0.31], [0.77, 0.33], [0.49, 0.5], [0.66, 0.77]],
  [[0.2, 0.3], [0.8, 0.29], [0.5, 0.51], [0.24, 0.74], [0.76, 0.73]],
  [[0.19, 0.29], [0.5, 0.24], [0.81, 0.31], [0.22, 0.74], [0.5, 0.56], [0.79, 0.73]]
]

export type PageLook = { page: string; line: string; lineW: number; layout: 'spread' | 'slide'; card: CardStyle; tilt: number; spreadSec: number; size: number }
export function paintPage(c: Ctx, W: number, H: number, pics: Pict[], at: number, left: number, look: PageLook): void {
  const S = Math.min(W, H)
  const fade = Math.min(clamp01(at / 0.3), clamp01(left / 0.25))
  if (fade <= 0) return
  c.save()
  c.globalAlpha = fade
  c.fillStyle = look.page
  c.fillRect(0, 0, W, H)
  if (look.lineW > 0) {
    c.strokeStyle = look.line
    c.lineWidth = S * 0.002 * look.lineW
    for (let i = 0; i < 3; i++) {
      c.beginPath()
      const y0 = H * (0.13 + i * 0.36)
      for (let x = -W * 0.05; x <= W * 1.05; x += W / 60) {
        const y = y0 + Math.sin((x / W) * Math.PI * (1.6 + i * 0.35) + i * 2.1 + at * 0.25) * H * 0.045
        if (x <= -W * 0.05) c.moveTo(x, y)
        else c.lineTo(x, y)
      }
      c.stroke()
    }
  }
  const land = W > H * 1.05
  const n = Math.min(6, pics.length)
  const spots = (land ? PAGE_WIDE : PAGE_PORTRAIT)[n - 1] ?? []
  const baseW = W * (land ? (n <= 2 ? 0.36 : 0.3) : 0.56) * look.size
  spots.forEach(([sx0, sy0], i) => {
    const pic = pics[i]!
    const ar = clamp(pic.iw / pic.ih, 0.6, 1.8)
    const w = ar >= 1 ? baseW : baseW * 0.72
    const h = w / ar
    const tx = sx0 * W
    const ty = sy0 * H
    const rot = (((i * 37) % 7) - 3) * (look.tilt * Math.PI) / 180 / 3
    if (look.layout === 'slide') {
      const start = 0.15 + i * 0.3
      const q = easeOut((at - start) / 0.28)
      if (at < start) return
      const from = i % 2 ? W * 1.2 : -W * 0.2
      const x = lerp(from, tx, q)
      const streak = (1 - q) * w * 0.5
      if (streak > 4) for (let k = 4; k >= 1; k--) paintCard(c, pic, x + (i % 2 ? 1 : -1) * (streak * k) / 4, ty, w, h, rot, { ...look.card, shadow: 0 }, 0.12)
      paintCard(c, pic, x, ty, w, h, rot, look.card, 1)
    } else {
      // 先叠成一小摞从中间长出来，再散到各自的位置
      const grow = easeOut(at / 0.45)
      const q = easeInOut((at - look.spreadSec) / 0.55)
      const sx = W / 2 + (i - (n - 1) / 2) * S * 0.01
      const sy = H / 2 + (i - (n - 1) / 2) * S * 0.014
      const k = lerp(0.22 + 0.16 * grow, 1, q)
      paintCard(c, pic, lerp(sx, tx, q), lerp(sy, ty, q) - at * S * 0.006, w * k, h * k, rot * q + (1 - q) * ((i % 2 ? 1 : -1) * 0.04), look.card, 1)
    }
  })
  c.restore()
}

// ── 参数 ────────────────────────────────────────────────────────────

const fonts = effectFontOptions().map(([v, l]) => [v, l] as [string, string])
const hidden = (p: MotionParamDef): MotionParamDef => ({ ...p, hidden: true })
const solo = [{ key: 'planned', not: [true] }]
const behindOn = [{ key: 'behindOn', is: [true] }]
// 素材卡 / 拼贴页：编排里有它，或面板单独使用时选了这种画面
const panelShow = [{ key: 'hasPanel', is: [true] }, { key: 'soloMode', is: ['panel'] }]
const pageShow = [{ key: 'hasPage', is: [true] }, { key: 'soloMode', is: ['collage'] }]
const stackSolo = [...solo, { key: 'soloMode', is: ['stack'] }]
const headSolo = [...solo, { key: 'soloMode', is: ['head'] }]
const saySolo = [...solo, { key: 'soloMode', is: ['head', 'panel', 'collage'] }]
const sweepOn = [{ key: 'sweep', is: [true] }]
const exitOn = [{ key: 'exit', not: ['cut'] }]
const plannedOn = [{ key: 'planned', is: [true] }]
// 单独使用时按「画什么」收起用不上的项；整片编排什么画面都有，全部显示
const inModes = (...modes: string[]) => [...plannedOn, { key: 'soloMode', is: modes }]
const bigShow = inModes('stack', 'head')
const stackShow = inModes('stack')
const headShow = inModes('head')
const sayShow = inModes('head', 'panel', 'collage')
/** 只在看得见口播画面时有用（白纸拼贴页把画面整个盖住） */
const personShow = [{ key: 'soloMode', not: ['collage'] }]
export const E19_DEEP_PARAMS: MotionParamDef[] = [
  hidden(T('beats', '分段参数（秒和 JSON，以 | 分隔）', '')),
  hidden(T('track', '头的位置（编排工具量好写进来：「秒,x,y,w,h;…」源画面 0–1）', '')),
  hidden(T('sil', '人物轮廓（编排工具按抠像层逐张量好写进来）', '')),
  hidden(R('trackBase', '头位置的时间偏移', 'anim', 0, 36000, 0.01, 0, '秒')),
  hidden(B('planned', '由编排工具生成', 'look', false)),
  hidden(B('hasPanel', '编排里有素材卡', 'look', false)),
  hidden(B('hasPage', '编排里有拼贴页', 'look', false)),
  hidden(T('mend', '素材卡 / 拼贴页的结束时间（编排工具写，让素材留到这一层结束）', '')),
  { ...Sel('soloMode', '单独使用时画什么', 'look', 'stack', [['stack', '头后大词 + 沿身叠字 + 身前卡'], ['head', '常驻大标题 + 胸前逐词'], ['panel', '头后素材卡'], ['collage', '白纸拼贴页']]), when: solo },
  { ...T('lead', '头后引子', '找三四个'), when: stackSolo },
  { ...T('big', '头后大词', '真朋友'), when: stackSolo },
  { ...T('stack', '沿身叠字（空格分开）', '敢 当面 吐槽 你的 那种'), when: stackSolo },
  { ...T('cardLead', '身前引子', '拿给他们看'), when: stackSolo },
  { ...T('cardBig', '身前大词', '问一句'), when: stackSolo },
  { ...T('cardTail', '身前尾字', ''), when: stackSolo },
  { ...T('headTop', '大标题上面一行', '比如'), when: headSolo },
  { ...T('headBig', '大标题（数字或 1–4 个字）', '3'), when: headSolo },
  { ...T('headUnit', '大标题旁的单位词', '种方向'), when: headSolo },
  { ...T('sayWords', '胸前逐词（空格分开）', '运动服 街头潮服 宗教服饰'), when: saySolo },

  { ...C('accent', '大词颜色', '#0C9CFF'), whenAny: bigShow },
  { ...B('twoTone', '大词左右双色渐变', 'look', true), whenAny: bigShow },
  { ...C('accent2', '渐变另一头的颜色', '#17DAFF'), when: [{ key: 'twoTone', is: [true] }], whenAny: bigShow },
  C('ink', '白字颜色', '#FFFFFF'),
  { ...Sel('bigFont', '大词字体', 'look', '', [['', '风格默认（思源黑体 Heavy）'], ...fonts]), whenAny: bigShow },
  { ...Sel('thinFont', '引子字体', 'look', '', [['', '风格默认（思源黑体 Light）'], ...fonts]), whenAny: bigShow },
  // 底部小字幕也用这款字体
  { ...Sel('sayFont', '胸前逐词字体', 'look', '', [['', '风格默认（思源黑体 Heavy）'], ...fonts]), whenAny: [...sayShow, { key: 'subShow', is: [true] }] },
  { ...R('italic', '大词和引子的斜度', 'look', 0, 20, 0.5, 11, '°'), whenAny: bigShow },
  R('shadow', '字的柔和投影', 'look', 0, 1, 0.01, 0.55),
  { ...R('backSize', '头后大词字号（倍数）', 'look', 0.5, 1.6, 0.01, 1), whenAny: stackShow },
  { ...R('leadSize', '引子和标题上行字号（倍数）', 'look', 0.5, 1.8, 0.01, 1), whenAny: bigShow },
  { ...R('stackSize', '沿身叠字字号（倍数）', 'look', 0.5, 1.6, 0.01, 1), whenAny: stackShow },
  { ...R('headSize', '常驻大标题字号（倍数）', 'look', 0.5, 1.5, 0.01, 1), whenAny: headShow },
  { ...R('unitSize', '单位词字号（倍数）', 'look', 0.5, 1.8, 0.01, 1), whenAny: headShow },
  { ...R('cardSize', '身前卡字号（倍数）', 'look', 0.5, 1.8, 0.01, 1), whenAny: stackShow },
  { ...R('sayWordSize', '胸前逐词字号（倍数）', 'look', 0.5, 1.8, 0.01, 1), whenAny: sayShow },
  { ...sec(R('sayHold', '对上原话的逐词字最多停多久', 'anim', 0.3, 6, 0.1, 1.4)), when: plannedOn },

  { ...B('behindOn', '身后层放到人身后（要抠像）', 'look', true), when: personShow },
  { ...B('keepMain', '只留人物（去掉抠进来的沙发、家具）', 'look', true), when: [...behindOn, ...personShow] },
  { ...R('cover', '头后大字让人挡住的比例', 'look', 0.05, 0.5, 0.01, 0.2), when: behindOn, whenAny: bigShow },
  { ...R('stackHide', '沿身叠字藏进人后面的比例（每个词最多藏三分之一个字）', 'look', 0, 0.5, 0.01, 0.18), when: behindOn, whenAny: stackShow },
  { ...Sel('stackSide', '沿身叠字放哪一侧', 'transform', 'auto', [['auto', '空得多的一侧'], ['left', '左侧'], ['right', '右侧']]), whenAny: stackShow },
  { ...R('backX', '头后大词左右微调', 'transform', -0.3, 0.3, 0.005, 0), whenAny: stackShow },
  { ...R('backY', '头后大词上下微调', 'transform', -0.3, 0.3, 0.005, 0), whenAny: stackShow },
  { ...R('headX', '常驻标题左右微调', 'transform', -0.3, 0.3, 0.005, 0), whenAny: headShow },
  { ...R('headY', '常驻标题上下微调', 'transform', -0.3, 0.3, 0.005, 0), whenAny: headShow },
  { ...R('cardX', '身前卡左右微调', 'transform', -0.3, 0.3, 0.005, 0), whenAny: stackShow },
  { ...R('cardY', '身前卡上下微调', 'transform', -0.25, 0.2, 0.005, 0), whenAny: stackShow },
  { ...R('sayY', '胸前逐词上下微调', 'transform', -0.25, 0.2, 0.005, 0), whenAny: inModes('head', 'panel') },
  { ...R('push', '每个镜头缓缓推近（放大量）', 'transform', 0, 0.2, 0.005, 0.04), when: personShow },
  { ...R('nearZoom', '近景放大（cut 时远近交替）', 'transform', 1, 1.4, 0.01, 1.1), when: plannedOn },
  { ...R('parallax', '身后层跟随推近的比例（越小层次越开）', 'transform', 0, 1, 0.01, 0.35), when: personShow, whenAny: [{ key: 'push', not: [0] }, { key: 'nearZoom', not: [1] }] },

  { ...sec(R('enterSec', '入场用时', 'anim', 0.05, 0.6, 0.01, 0.18)), whenAny: bigShow },
  { ...R('travel', '入场位移（倍数）', 'anim', 0, 2.5, 0.05, 1), whenAny: bigShow },
  { ...R('smear', '拖影（0 = 不拖影）', 'anim', 0, 2, 0.05, 1), whenAny: bigShow },
  { ...sec(R('stagger', '没对上原话时各部分间隔', 'anim', 0.02, 0.5, 0.01, 0.14)), whenAny: bigShow },
  { ...sec(R('charStagger', '常驻标题逐字落下的间隔', 'anim', 0, 0.4, 0.01, 0.1)), whenAny: headShow },
  { ...Sel('exit', '身后层退场', 'anim', 'burst', [['burst', '径向爆开'], ['fade', '淡出'], ['cut', '直接切掉']]), when: personShow },
  { ...sec(R('exitSec', '退场用时', 'anim', 0.05, 0.6, 0.01, 0.16)), when: [...exitOn, ...personShow] },
  { ...B('sweep', '常驻标题和头后大词扫一道光', 'look', true), whenAny: bigShow },
  { ...C('sweepColor', '扫光颜色', '#FFFFFF'), when: sweepOn, whenAny: bigShow },
  { ...sec(R('sweepDelay', '出现后几秒扫光', 'anim', 0, 2, 0.05, 0.6)), when: sweepOn, whenAny: bigShow },
  { ...sec(R('sweepSec', '扫光用时', 'anim', 0.1, 1, 0.01, 0.45)), when: sweepOn, whenAny: bigShow },
  { ...R('flash', 'cut 处白色过曝强度（0 = 纯硬切）', 'anim', 0, 1, 0.01, 0.8), when: plannedOn },
  { ...sec(R('flashSec', '过曝衰减时长', 'anim', 0.1, 0.8, 0.01, 0.3)), when: [...plannedOn, { key: 'flash', not: [0] }] },
  { ...C('flashColor', '过曝颜色', '#FFFFFF'), when: [...plannedOn, { key: 'flash', not: [0] }] },

  { ...R('panelSize', '素材卡大小（倍数）', 'image', 0.5, 1.4, 0.01, 1), whenAny: panelShow },
  { ...R('panelX', '素材卡左右微调', 'image', -0.3, 0.3, 0.005, 0), whenAny: panelShow },
  { ...R('panelY', '素材卡上下微调', 'image', -0.2, 0.3, 0.005, 0), whenAny: panelShow },
  { ...R('panelDeck', '素材卡后面叠几张', 'image', 0, 2, 1, 2), whenAny: panelShow },
  { ...Sel('panelReveal', '素材卡出现方式', 'anim', 'mosaic', [['mosaic', '马赛克块显出'], ['fade', '淡入'], ['cut', '直接出现']]), whenAny: panelShow },
  { ...sec(R('panelSec', '素材卡显出用时', 'anim', 0.05, 1.2, 0.01, 0.4)), whenAny: panelShow, when: [{ key: 'panelReveal', not: ['cut'] }] },
  { ...R('panelShade', '素材卡压暗', 'image', 0, 0.6, 0.01, 0.06), whenAny: panelShow },

  { ...Sel('pageLayout', '拼贴页排法', 'image', 'auto', [['auto', '按编排（默认先叠后散）'], ['spread', '先叠成一摞再散开'], ['slide', '左右交替滑进来']]), whenAny: pageShow },
  { ...C('pageColor', '拼贴页底色', '#FDFDFD'), whenAny: pageShow },
  { ...C('lineColor', '拼贴页波浪线颜色', '#C9CFD4'), whenAny: pageShow },
  { ...R('lineWidth', '波浪线粗细（0 = 不要线）', 'image', 0, 4, 0.1, 1), whenAny: pageShow },
  { ...R('cardBorder', '卡片白边粗细', 'image', 0, 3, 0.05, 1), whenAny: pageShow },
  { ...R('cardShadow', '卡片投影', 'image', 0, 1, 0.01, 0.6), whenAny: [...pageShow, ...panelShow] },
  { ...R('cardTilt', '卡片歪斜角度', 'image', 0, 12, 0.1, 3, '°'), whenAny: pageShow },
  { ...R('cardSizePage', '拼贴卡大小（倍数）', 'image', 0.5, 1.5, 0.01, 1), whenAny: pageShow },
  { ...R('cardRadius', '卡片圆角（短边比例）', 'image', 0, 0.06, 0.002, 0), whenAny: [...pageShow, ...panelShow] },
  { ...sec(R('spreadSec', '叠几秒后散开', 'anim', 0.2, 2, 0.05, 0.7)), whenAny: pageShow },

  I('img', '素材 1'), I('img2', '素材 2'), I('img3', '素材 3'), I('img4', '素材 4'), I('img5', '素材 5'), I('img6', '素材 6'),

  // 由编排工具写：收没收字幕轨。面板上单独拨它画面不变，只用来决定小字幕那几项显不显示
  hidden(B('subs', '用字代替字幕（收走字幕轨）', 'text', true)),
  { ...B('subShow', '底部另加一行小字幕', 'text', false), when: [{ key: 'subs', is: [true] }] },
  { ...R('subSize', '小字幕字号（倍数）', 'text', 0.5, 1.6, 0.01, 0.85), when: [{ key: 'subs', is: [true] }, { key: 'subShow', is: [true] }] },
  { ...R('subY', '小字幕高度（画面比例）', 'text', 0.6, 0.97, 0.005, 0.92), when: [{ key: 'subs', is: [true] }, { key: 'subShow', is: [true] }] }
]
export const E19_DEEP_EFFECT: Eb3EffectDef = {
  id: E19_DEEP_ID,
  name: '人物叙事 · 纵深叠字（整片：大标题和叠字垫在人身后、胸前逐词小字、头后素材卡、白纸拼贴页）',
  category: 'eb3',
  durationFrames: 600,
  params: E19_DEEP_PARAMS
}

// ── 画整片 ──────────────────────────────────────────────────────────

/** 面板单独使用（没有编排）：按「单独使用时画什么」出一组；素材卡和拼贴页用素材位里的画面 */
function soloEvents(v: MotionValues): DeepEvent[] {
  const out: DeepEvent[] = []
  const mode = strParam(v, 'soloMode', 'stack')
  if (mode !== 'stack') {
    const words = strParam(v, 'sayWords', '运动服 街头潮服 宗教服饰').split(/\s+/).filter(Boolean).slice(0, 14).map((t) => ({ t }))
    if (mode === 'head') out.push({ t: 0.05, k: 'head', top: strParam(v, 'headTop', '比如'), big: strParam(v, 'headBig', '3'), unit: strParam(v, 'headUnit', '种方向') })
    else if (mode === 'panel') out.push({ t: 0.05, k: 'panel', ids: [] })
    else out.push({ t: 0.05, k: 'collage', ids: [], layout: '' })
    if (words.length) out.push({ t: 0.4, k: 'say', words })
    return out
  }
  const big = strParam(v, 'big', '真朋友')
  if (big) {
    const stack = strParam(v, 'stack', '敢 当面 吐槽 你的 那种').split(/\s+/).filter(Boolean).slice(0, 8)
      .map((t, i): StackWord => ({ t, s: (['w', 'a', 'A', 'w', 'a'] as StackKind[])[i % 5]! }))
    out.push({ t: 0.05, k: 'back', lead: strParam(v, 'lead', '找三四个'), big, stack })
  }
  const cardBig = strParam(v, 'cardBig', '问一句')
  if (cardBig) out.push({ t: 1.2, k: 'card', lead: strParam(v, 'cardLead', '拿给他们看'), big: cardBig, tail: strParam(v, 'cardTail', '') })
  return out
}
/** 一段用到的素材：按 id 找；面板单独使用时按素材位顺序 */
function picturesFor(v: MotionValues, tools: Eb3Tools, ids: string[], t: number, max: number): Pict[] {
  const out: Pict[] = []
  if (ids.length) {
    for (const id of ids.slice(0, max)) {
      const p = ringMaterial(v, tools, { t, k: 'broll', ids: [id] })
      if (p) out.push(p)
    }
  }
  if (!out.length) {
    for (const key of ['img', 'img2', 'img3', 'img4', 'img5', 'img6'].slice(0, max)) {
      const token = strParam(v, key, '')
      const p = token ? pictOf(tools.image(token) ?? null) : null
      if (p) out.push(p)
    }
  }
  return out
}

export const E19_DEEP_PAINTER: Eb3Painter = (work, c, box, item, v, tools) => {
  const { W, H } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.1, item.duration ?? 6)
  const st = depthStage('e19deep', work, c, box, item, v, tools)
  if (!st) return
  const planned = parseDeepBeats(strParam(v, 'beats', ''))
  const schedule = deepSchedule(planned.length ? planned : soloEvents(v), dur, !planned.length)
  const at = <E>(list: Array<Span<E>>): Span<E> | undefined => list.find((s) => t >= s.t - 1e-6 && t < s.end - 1e-6) ?? (planned.length ? undefined : list[0])
  const back = at(schedule.backs)
  const front = at(schedule.fronts)
  const page = at(schedule.pages)
  let shot = schedule.shots[0]!
  for (const s of schedule.shots) if (s.t <= t + 1e-6) shot = s
  const look = deepLookOf(v)
  const near = shot.near ? numParam(v, 'nearZoom', 1.1) : 1
  const u = clamp01((t - shot.t) / Math.max(3, shot.end - shot.t))
  const zoom = near * (1 + numParam(v, 'push', 0.04) * u)
  const view = depthView(st, zoom)
  const ref = depthView(st, near)
  const behind = boolParam(v, 'behindOn', true) && st.behind
  const parallax = numParam(v, 'parallax', 0.35)
  const place: DeepPlace = {
    cover: numParam(v, 'cover', 0.2), stackHide: numParam(v, 'stackHide', 0.18), stackSide: strParam(v, 'stackSide', 'auto') as DeepPlace['stackSide'],
    backX: numParam(v, 'backX', 0), backY: numParam(v, 'backY', 0), headX: numParam(v, 'headX', 0), headY: numParam(v, 'headY', 0),
    cardX: numParam(v, 'cardX', 0), cardY: numParam(v, 'cardY', 0), sayY: numParam(v, 'sayY', 0)
  }
  const stagger = numParam(v, 'stagger', 0.14)
  const motion: DeepMotion = {
    enterSec: numParam(v, 'enterSec', 0.18), travel: numParam(v, 'travel', 1), smear: numParam(v, 'smear', 1),
    exit: strParam(v, 'exit', 'burst') as DeepMotion['exit'], exitSec: numParam(v, 'exitSec', 0.16)
  }
  const shineOn = boolParam(v, 'sweep', true)
    ? { key: (k: string) => k === 'big' || k.startsWith('c'), color: strParam(v, 'sweepColor', '#FFFFFF'), delay: numParam(v, 'sweepDelay', 0.6), sec: numParam(v, 'sweepSec', 0.45) }
    : undefined

  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  c.filter = 'none'
  depthPlate(c, st, view, 'none', 0)
  if (st.loose && !(behind && back)) depthPerson(c, st, view)

  // ── 身后层 ──
  const later: Array<() => void> = []
  if (back) {
    const face = depthFace(st, back.t, back.end)
    const g = geoOf(st, ref, face, back.t + 0.4)
    const nowBox = viewBox(st, view, face)
    const refBox = g.f
    const dx = (nowBox.x + nowBox.w / 2 - (refBox.x + refBox.w / 2)) * parallax
    const dy = (nowBox.y + nowBox.h / 2 - (refBox.y + refBox.h / 2)) * parallax
    const k = 1 + (zoom / near - 1) * parallax
    const q = back.leaves && motion.exit !== 'cut' ? clamp01(1 - (back.end - t) / Math.max(0.01, motion.exitSec)) : 0
    const local = t - back.t
    c.save()
    c.translate(dx, dy)
    withScale(c, g.faceCx, g.f.y + g.f.h / 2, k, () => {
      if (back.ev.k === 'panel') {
        const pics = picturesFor(v, tools, back.ev.ids, back.t, 3)
        if (!pics.length) return
        const main = pics[0]!
        const ar = clamp(main.iw / main.ih, 0.56, 1.9)
        let w = W * (g.land ? 0.44 : 0.8)
        let h = w / ar
        const maxH = H * (g.land ? 0.6 : 0.42)
        if (h > maxH) {
          h = maxH
          w = h * ar
        }
        // 有人像层时卡在人身后，底边压进头发一点，大部分露在头顶上方和两侧。
        // 没有时卡会画在人上面，默认要让开脸和头发：头顶上方和脸侧空的一边，哪里放得大放哪里
        const f = g.f
        const bottom = f.y - f.h * (behind ? 0.05 : 0.25)
        const fitTop = behind ? 1 : Math.min(1, Math.max(bottom - H * 0.035, H * 0.14) / h)
        const sideRoom = behind ? 0 : Math.max(f.x - f.w * 0.4, W - f.x - f.w * 1.4) - W * 0.04
        const beside = Math.min(1, sideRoom / w) > fitTop
        const k = (beside ? Math.min(1, sideRoom / w) : fitTop) * numParam(v, 'panelSize', 1)
        w *= k
        h *= k
        const sideX = f.x - f.w * 0.4 > W - f.x - f.w * 1.4 ? W * 0.02 + w / 2 : W * 0.98 - w / 2
        const top = Math.max(H * 0.035, beside ? f.y + f.h / 2 - h / 2 : bottom - h) + numParam(v, 'panelY', 0) * H
        const cx = clamp((beside ? sideX : g.faceCx) + numParam(v, 'panelX', 0) * W, w / 2 + W * 0.02, W * 0.98 - w / 2)
        const cy = top + h / 2 - local * st.S * 0.008
        const reveal = strParam(v, 'panelReveal', 'mosaic')
        const p = reveal === 'cut' ? 1 : clamp01(local / Math.max(0.01, numParam(v, 'panelSec', 0.4)))
        const leave = back.leaves && motion.exit !== 'cut' ? clamp01((back.end - t) / Math.max(0.01, motion.exitSec)) : 1
        const style: CardStyle = { border: 0, borderColor: '#ffffff', shadow: numParam(v, 'cardShadow', 0.6), radius: st.S * numParam(v, 'cardRadius', 0), shade: numParam(v, 'panelShade', 0.06) }
        const alpha = (reveal === 'fade' ? p : Math.min(1, p * 2.5)) * leave
        const deck = Math.round(numParam(v, 'panelDeck', 2))
        for (let j = deck; j >= 1; j--) {
          const q2 = easeOut((local - 0.12 * j) / 0.3)
          if (q2 <= 0) continue
          paintCard(c, pics[j % pics.length]!, cx, cy - h * 0.075 * j * q2, w * (1 - 0.06 * j), h * (1 - 0.06 * j), 0, { ...style, shade: style.shade + 0.18 * j }, alpha * q2)
        }
        paintCard(c, main, cx, cy, w, h, 0, style, alpha, reveal === 'mosaic' ? p : 1)
        return
      }
      const pieces = back.ev.k === 'back'
        ? layoutBack(g, back.ev, look, place, behind, stagger)
        : layoutHead(g, back.ev, look, place, behind, stagger, numParam(v, 'charStagger', 0.1))
      const main = pieces.find((p) => p.key === 'big' || p.key === 'c0')
      const cx = main ? main.x + main.w / 2 : g.faceCx
      const cy = main ? main.y + main.h / 2 : g.f.y
      burstOut(c, cx, cy, q, motion.exit, () => paintPieces(c, pieces.filter((p) => !p.front), local, motion, shineOn))
      const over = pieces.filter((p) => p.front)
      if (over.length) later.push(() => burstOut(c, cx, cy, q, motion.exit, () => paintPieces(c, over, local, motion)))
    })
    c.restore()
  }
  if (behind && back) depthPerson(c, st, view)
  for (const paintFront of later) paintFront()

  // ── 拼贴页 ──
  if (page) {
    const pics = picturesFor(v, tools, page.ev.ids, page.t, 6)
    const layout = strParam(v, 'pageLayout', 'auto')
    paintPage(c, W, H, pics, t - page.t, page.leaves ? page.end - t : 1, {
      page: strParam(v, 'pageColor', '#FDFDFD'),
      line: strParam(v, 'lineColor', '#C9CFD4'),
      lineW: numParam(v, 'lineWidth', 1),
      layout: layout === 'spread' || layout === 'slide' ? layout : page.ev.layout === 'slide' ? 'slide' : 'spread',
      card: { border: st.S * 0.008 * numParam(v, 'cardBorder', 1), borderColor: '#ffffff', shadow: numParam(v, 'cardShadow', 0.6), radius: st.S * numParam(v, 'cardRadius', 0), shade: 0 },
      tilt: numParam(v, 'cardTilt', 3),
      spreadSec: numParam(v, 'spreadSec', 0.7),
      size: numParam(v, 'cardSizePage', 1)
    })
  }

  // ── 身前层 ──
  // 身后层叠字占的位置（身前的字要让开）
  const stackOf = (s: Span<BackEvent>): DeepPiece[] =>
    s.ev.k === 'back' && s.ev.stack.length
      ? layoutBack(geoOf(st, ref, depthFace(st, s.t, s.end), s.t + 0.4), s.ev, look, place, behind, stagger).filter((p) => p.key.startsWith('s'))
      : []
  if (front) {
    const face = depthFace(st, front.t, front.end)
    const g = geoOf(st, ref, face, front.t + 0.3)
    const local = t - front.t
    if (front.ev.k === 'card') {
      const under = schedule.backs.filter((s) => Math.min(s.end, front.end) - Math.max(s.t, front.t) > 0.5).flatMap(stackOf)
      const pieces = layoutCard(g, front.ev, look, place, stagger, under)
      const q = front.leaves ? clamp01(1 - (front.end - t) / 0.1) : 0
      c.save()
      if (q > 0 && motion.exit !== 'cut') {
        c.translate(q * q * W * 0.3 * (front.index % 2 ? -1 : 1), 0)
        c.globalAlpha = 1 - q
      }
      paintPieces(c, pieces, local, motion)
      c.restore()
    } else {
      let word = ''
      let from = 0
      let spoken = false
      const step = (front.end - front.t) / Math.max(1, front.ev.words.length)
      front.ev.words.forEach((w, i) => {
        const d = w.d ?? i * step
        if (local >= d - 1e-6) {
          word = w.t
          from = d
          spoken = w.d !== undefined
        }
      })
      // 对上原话的词停够了就收，上一句的字不一直挂着
      if (word && !(spoken && local - from >= numParam(v, 'sayHold', 1.4))) {
        const ink = sayInk(look)
        const size = fitInk(word, g.S * 0.062 * look.sayWordSize, ink, W * 0.9)
        const m = inkSize(word, size, ink)
        const cx = page ? W / 2 : g.faceCx
        // 默认高度和下巴线取靠下的那个，再加手动微调；按本镜头推到最近时算，推近过程中字不跟着挪
        const chin = chinLow(st, depthView(st, near * (1 + numParam(v, 'push', 0.04))), front.t, front.end)
        const rest = Math.min(Math.max(H * (g.land ? 0.74 : 0.66) - m.h / 2, chin), H * (g.land ? 0.96 : 0.86) - m.h)
        const y0 = page ? H / 2 - m.h / 2 : clamp(rest + place.sayY * H, H * 0.02, H * 0.98 - m.h)
        const x0 = clamp(cx - m.w / 2, W * 0.02, W * 0.98 - m.w)
        const pos = page || !back ? { x: x0, y: y0 } : dodge(x0, y0, m.w, m.h, stackOf(back), W, H, H * (g.land ? 0.95 : 0.85) - m.h, g.faceCx)
        const pop = 1 + 0.06 * (1 - clamp01((local - from) / 0.08))
        const sp = depthSprite(word, size, ink)
        if (sp) {
          c.save()
          // 白纸页上垫一圈大片柔影，白字压在浅色素材上也读得出
          if (page) {
            c.shadowColor = 'rgba(0,0,0,0.55)'
            c.shadowBlur = size * 0.45
          }
          putSprite(c, sp, pos.x, pos.y, { sx: pop, sy: pop })
          c.restore()
        }
      }
    }
  }
  const flashSec = numParam(v, 'flashSec', 0.3)
  for (const cut of schedule.cuts) {
    if (t >= cut && t - cut < flashSec) depthFlash(c, W, H, (t - cut) / Math.max(0.01, flashSec), numParam(v, 'flash', 0.8), strParam(v, 'flashColor', '#FFFFFF'))
  }
  if (boolParam(v, 'subs', true) && boolParam(v, 'subShow', false)) {
    const text = strParam(v, '__sub', '').replace(/\*\*/g, '').replace(/[。，、,.；;：:\s]+$/u, '')
    if (text) {
      const ink = sayInk(look)
      const size = fitInk(text, st.S * 0.04 * numParam(v, 'subSize', 0.85), ink, W * 0.9)
      const sp = depthSprite(text, size, ink)
      if (sp) putSprite(c, sp, (W - sp.w) / 2, H * numParam(v, 'subY', 0.92) - sp.h / 2)
    }
  }
  c.restore()
}

/** 效果窗口缩略图：身后大数字、人像、胸前小字 */
export function paintDeepThumb(c: CanvasRenderingContext2D, id: string, w: number, h: number): boolean {
  if (id !== E19_DEEP_ID) return false
  const S = Math.min(w, h)
  const look = deepLookOf({})
  c.save()
  c.fillStyle = '#c9cfcb'
  c.fillRect(0, 0, w, h)
  const big = depthSprite('910', S * 0.44, accentInk(look, 0.4, false))
  if (big) putSprite(c, big, w * 0.42 - big.w / 2, h * 0.12)
  c.fillStyle = '#d8b69a'
  c.beginPath()
  c.ellipse(w * 0.56, h * 0.47, S * 0.12, S * 0.16, 0, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = '#17161a'
  c.beginPath()
  c.ellipse(w * 0.56, h * 1.1, S * 0.36, S * 0.45, 0, Math.PI, 0)
  c.fill()
  const say = depthSprite('逐词小字', S * 0.1, sayInk(look))
  if (say) putSprite(c, say, w * 0.56 - say.w / 2, h * 0.74)
  c.restore()
  return true
}
