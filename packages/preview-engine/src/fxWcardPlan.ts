/**
 * 白卡讲解整片效果的编排解析和版式几何：时间串（秒 + JSON，按 | 分隔）→ 卡片段落；15 种版式的人物窗、卡片区、配图区、字幕、标签位置。
 */
import { WCARD_BY_ID, WCARD_LAYOUTS, type WcardCardId } from '@kb/project-schema'
import { strParam, type MotionValues } from './motionParams'
import { clamp, type Box } from './fxCleanKit'
import { wcardItems, type WcardItem, type WcardMark } from './fxWcardKit'

export type Scene = {
  t: number
  id: WcardCardId
  title: string
  kicker: string
  note: string
  source: string
  target: string
  items: WcardItem[]
  layout: string
  mark: WcardMark
  hold?: number
  media?: number
}
export type Chip = { t: number; text: string; mark: WcardMark; sec: number }
export type Name = { t: number; style: string; name: string; role: string; note: string; sec: number }
export type Move = { t: number; kind: 'push' | 'shake'; sec: number }
export type Legal = { t: number; text: string }
export type Look = { t: number; set: Record<string, string> }
export type Seg = { t: number; end: number; lay: string; scene?: Scene }
export type Plan = { scenes: Scene[]; chips: Chip[]; names: Name[]; moves: Move[]; legals: Legal[]; looks: Look[] }

const txt = (x: unknown): string => (typeof x === 'string' ? x : typeof x === 'number' ? String(x) : '')
const rec = (v: unknown): Record<string, unknown> => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const markOf = (v: unknown): WcardMark => (v === 'ok' || v === 'no' ? v : '')
const secOf = (v: unknown, def: number, lo: number, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : def)
export const LAYOUT_IDS = new Set<string>(WCARD_LAYOUTS.map(([id]) => id))
export const MEDIA_LAYOUTS = new Set<string>(WCARD_LAYOUTS.filter((l) => l[2] === 'media').map(([id]) => id))
const GROWS = new Set<string>(['list', 'steps', 'points', 'checklist', 'rank', 'avoid', 'grid', 'tags', 'compare', 'before', 'versus', 'proscons', 'choice', 'triple', 'agenda', 'timeline', 'bars', 'progress', 'chat', 'comment', 'search', 'cred', 'get'])

function timed<T extends { t: number }>(raw: string, convert: (t: number, value: Record<string, unknown>) => T | null): T[] {
  return raw
    .split('|')
    .flatMap((part) => {
      const m = /^\s*(\d+(?:\.\d+)?)\s+(\{.*\})\s*$/.exec(part)
      if (!m) return []
      try {
        const row = convert(Number(m[1]), rec(JSON.parse(m[2] ?? '')))
        return row ? [row] : []
      } catch {
        return []
      }
    })
    .sort((a, b) => a.t - b.t)
}

const cache = new Map<string, Plan>()
export function wcardPlan(v: MotionValues): Plan {
  const keys = ['beats', 'ticks', 'chips', 'names', 'moves', 'legals', 'looks'].map((k) => strParam(v, k, ''))
  const key = JSON.stringify(keys)
  const hit = cache.get(key)
  if (hit) return hit
  const [beats = '', ticks = '', chips = '', names = '', moves = '', legals = '', looks = ''] = keys
  const scenes = timed<Scene>(beats, (t, d) => {
    const card = WCARD_BY_ID.get(txt(d.id))
    if (!card) return null
    const lay = txt(d.layout)
    return {
      t,
      id: card[0],
      title: txt(d.title),
      kicker: txt(d.kicker),
      note: txt(d.note),
      source: txt(d.source),
      target: txt(d.target),
      items: Array.isArray(d.items) ? wcardItems(d.items.map(txt)) : wcardItems(txt(d.items)),
      layout: LAYOUT_IDS.has(lay) ? lay : card[3],
      mark: markOf(d.mark),
      hold: typeof d.hold === 'number' ? clamp(d.hold, 0.8, 30) : undefined,
      media: typeof d.media === 'number' ? d.media : undefined
    }
  })
  // 逐条出现的条目：挂到它之前最近的一张清单 / 对比 / 数据卡上（at = 相对卡片出现的秒数）
  for (const row of timed(ticks, (t, d) => (txt(d.text).trim() ? { t, text: txt(d.text), mark: markOf(d.mark) } : null))) {
    const host = scenes.filter((s) => s.t <= row.t + 1e-3).at(-1)
    if (host && GROWS.has(host.id) && host.items.length < 8) host.items.push({ text: row.text, mark: row.mark, at: row.t - host.t })
  }
  const plan: Plan = {
    scenes,
    chips: timed(chips, (t, d) => (txt(d.text).trim() ? { t, text: txt(d.text), mark: markOf(d.mark), sec: secOf(d.sec, 2.8, 0.8, 10) } : null)),
    names: timed(names, (t, d) =>
      txt(d.name).trim() ? { t, style: txt(d.style) || 'bar', name: txt(d.name), role: txt(d.role), note: txt(d.note), sec: secOf(d.sec, 4.5, 1.5, 12) } : null
    ),
    moves: timed(moves, (t, d) => (d.kind === 'push' || d.kind === 'shake' ? { t, kind: d.kind, sec: secOf(d.sec, 1, 0.3, 4) } : null)),
    legals: timed(legals, (t, d) => ({ t, text: txt(d.text) })),
    looks: timed(looks, (t, d) => ({ t, set: Object.fromEntries(Object.entries(d).filter((p): p is [string, string] => typeof p[1] === 'string')) }))
  }
  if (cache.size >= 20) cache.delete(cache.keys().next().value!)
  cache.set(key, plan)
  return plan
}

/** 卡片段落：卡片之间的空档补一段 talk（真人）；清单的逐条项会把这张卡撑到最后一条之后 2.5 秒；离下一张不到 1.5 秒就直接接上 */
export function wcardSegments(scenes: Scene[], dur: number, holdDef: number, mg: boolean): Seg[] {
  const out: Seg[] = []
  let cursor = 0
  scenes.forEach((s, i) => {
    if (s.t > cursor + 0.05) out.push({ t: cursor, end: s.t, lay: 'talk' })
    const next = scenes[i + 1]?.t ?? dur
    const media = MEDIA_LAYOUTS.has(s.layout)
    const hold = s.hold ?? (s.layout.startsWith('overlay') ? 3.8 : media ? 5 : holdDef)
    const lastTick = Math.max(0, ...s.items.map((it) => (it.at ?? 0) + 2.5))
    let end = Math.max(s.t + 0.3, Math.min(next, s.t + Math.max(hold, lastTick), dur))
    if (next - end < 1.5) end = Math.min(next, dur)
    out.push({ t: s.t, end, lay: mg && !media ? 'full' : s.layout, scene: s })
    cursor = end
  })
  if (!out.length || cursor < dur - 0.05) out.push({ t: cursor, end: Math.max(dur, cursor + 1), lay: 'talk' })
  return out
}

export type Spec = {
  /** 人物窗（a = 0 不画人） */
  person: Box
  r: number
  a: number
  card: Box | null
  valign: 'top' | 'center' | 'bottom'
  media: Box[]
  /** 卡片压在真人画面上 */
  onFootage: boolean
  cap: { x: number; y: number; w: number }
  chip: { x: number; y: number; align: 'left' | 'right' }
  /** 人名条能不能出来（分屏 / 纯卡片时那块是卡片的栏目字） */
  name: boolean
}

/** 版式几何（talk = 真人整屏，talk-inset = 纸面上的大圆角人像框）；mg = 没有真人 */
export function layoutSpec(lay: string, W: number, H: number, S: number, land: boolean, mg: boolean): Spec {
  const R = (x: number, y: number, w: number, h: number): Box => ({ x: W * x, y: H * y, w: W * w, h: H * h })
  const whole = R(0, 0, 1, 1)
  const inWin = (b: Box): Spec['cap'] => ({ x: b.x + b.w / 2, y: b.y + b.h - S * 0.075, w: b.w - S * 0.06 })
  const chipIn = (b: Box): Spec['chip'] => ({ x: b.x + S * 0.03, y: b.y + S * 0.11, align: 'left' })
  const talkCap = land ? { x: W / 2, y: H * 0.88, w: W * 0.7 } : { x: W / 2, y: H * 0.75, w: W * 0.86 }
  const talkChip: Spec['chip'] = land ? { x: W * 0.05, y: H * 0.74, align: 'left' } : { x: W * 0.06, y: H * 0.66, align: 'left' }
  const base: Spec = { person: whole, r: 0, a: mg ? 0 : 1, card: null, valign: 'top', media: [], onFootage: !mg, cap: talkCap, chip: talkChip, name: true }
  const split = (card: Box, person: Box, valign: Spec['valign'] = 'top'): Spec => ({ ...base, person, r: S * 0.045, card, valign, onFootage: false, cap: inWin(person), chip: chipIn(person), name: false })
  const pick = lay === 'split' ? (land ? 'split-left' : 'split-top') : lay
  switch (pick) {
    case 'talk-inset': {
      const p = land ? R(0.1, 0.07, 0.8, 0.86) : R(0.06, 0.05, 0.88, 0.78)
      return { ...base, person: p, r: S * 0.05, onFootage: false, cap: inWin(p), chip: chipIn(p) }
    }
    case 'overlay':
      return { ...base, card: land ? R(0.05, 0.08, 0.46, 0.5) : R(0.06, 0.06, 0.88, 0.3) }
    case 'overlay-low':
      return { ...base, card: land ? R(0.05, 0.5, 0.5, 0.43) : R(0.06, 0.6, 0.88, 0.33), valign: 'bottom', cap: land ? { x: W * 0.76, y: H * 0.88, w: W * 0.4 } : { x: W / 2, y: H * 0.53, w: W * 0.86 } }
    case 'split-top':
      return land ? split(R(0.15, 0.06, 0.7, 0.42), R(0.32, 0.52, 0.36, 0.44)) : split(R(0.065, 0.05, 0.87, 0.43), R(0.055, 0.52, 0.89, 0.43))
    case 'split-bottom':
      return land ? split(R(0.15, 0.52, 0.7, 0.42), R(0.32, 0.04, 0.36, 0.44)) : split(R(0.065, 0.51, 0.87, 0.44), R(0.055, 0.04, 0.89, 0.43))
    case 'split-left':
      return land ? split(R(0.05, 0.1, 0.49, 0.78), R(0.585, 0.09, 0.37, 0.82)) : split(R(0.04, 0.1, 0.52, 0.78), R(0.59, 0.22, 0.37, 0.52), 'center')
    case 'split-right':
      return land ? split(R(0.46, 0.1, 0.49, 0.78), R(0.04, 0.09, 0.37, 0.82)) : split(R(0.44, 0.1, 0.52, 0.78), R(0.04, 0.22, 0.37, 0.52), 'center')
    case 'inset':
      return land ? split(R(0.63, 0.1, 0.33, 0.8), R(0.04, 0.08, 0.56, 0.84), 'center') : split(R(0.06, 0.68, 0.88, 0.28), R(0.06, 0.04, 0.88, 0.6))
    case 'full':
    case 'full-pip': {
      const card = pick === 'full' ? (land ? R(0.12, 0.1, 0.76, 0.78) : R(0.075, 0.1, 0.85, 0.72)) : land ? R(0.06, 0.1, 0.6, 0.8) : R(0.075, 0.07, 0.85, 0.6)
      const d = land ? H * 0.46 : W * 0.34
      const p = pick === 'full' ? { x: W - d, y: H - d, w: d, h: d } : land ? { x: W * 0.71, y: H * 0.27, w: d, h: d } : { x: (W - d) / 2, y: H * 0.72, w: d, h: d }
      return {
        ...base,
        person: p,
        r: d / 2,
        a: pick === 'full' || mg ? 0 : 1,
        card,
        valign: 'center',
        onFootage: false,
        cap: pick === 'full' || mg ? { x: W / 2, y: H * 0.9, w: W * (land ? 0.7 : 0.84) } : { x: p.x + d / 2, y: p.y + d + S * 0.055, w: land ? W * 0.3 : W * 0.84 },
        chip: { x: W * 0.06, y: H * 0.86, align: 'left' },
        name: false
      }
    }
    case 'pip-bl':
    case 'pip-br':
    case 'pip-round': {
      const round = pick === 'pip-round'
      const h = round ? (land ? H * 0.42 : W * 0.38) : land ? H * 0.44 : W * 0.43 * 1.3
      const w = round ? h : land ? h * 0.92 : W * 0.43
      const mx = land ? W * 0.035 : W * 0.05
      const right = pick === 'pip-br'
      const p = { x: right ? W - w - mx : mx, y: H * (land ? 0.94 : 0.955) - h, w, h }
      const side = right ? { x: (S * 0.03 + p.x) / 2, w: p.x - S * 0.06 } : { x: (p.x + w + S * 0.03 + W - S * 0.03) / 2, w: W - p.x - w - S * 0.06 }
      return {
        ...base,
        person: p,
        r: round ? w / 2 : S * 0.04,
        media: [whole],
        onFootage: false,
        cap: { x: side.x, y: p.y + p.h - S * 0.06, w: side.w },
        chip: right ? { x: p.x + p.w, y: p.y - S * 0.018, align: 'right' } : { x: p.x, y: p.y - S * 0.018, align: 'left' }
      }
    }
    case 'media-split': {
      const m = land ? R(0.04, 0.09, 0.55, 0.82) : R(0.055, 0.04, 0.89, 0.44)
      const p = land ? R(0.62, 0.09, 0.34, 0.82) : R(0.055, 0.52, 0.89, 0.43)
      return { ...base, person: p, r: S * 0.045, media: [m], onFootage: false, cap: inWin(p), chip: { x: m.x + S * 0.03, y: m.y + m.h - S * 0.03, align: 'left' }, name: false }
    }
    case 'duo': {
      const media = land ? [R(0.04, 0.07, 0.45, 0.6), R(0.51, 0.07, 0.45, 0.6)] : [R(0.05, 0.06, 0.435, 0.52), R(0.515, 0.06, 0.435, 0.52)]
      const p = land ? R(0.4, 0.7, 0.2, 0.26) : R(0.27, 0.62, 0.46, 0.33)
      return { ...base, person: p, r: S * 0.04, media, onFootage: false, cap: inWin(p), chip: { x: p.x, y: p.y - S * 0.018, align: 'left' }, name: false }
    }
    default:
      return base
  }
}
