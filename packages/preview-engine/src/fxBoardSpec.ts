/**
 * 讲解板一张卡片的数据（引擎内部）：效果参数 beats 里每一行 JSON 解析成这个样子，卡片画法只读这个。
 * 所有时间都是「这张卡内」的秒数（工具已经把原话换算好）。
 */
import type { BoardCardId } from '@kb/project-schema'
import type { Pict } from './fxCleanKit'
import { parseItems, type BItem, type Studio, type White } from './fxBoardTheme'

export type BoardLayout = 'A' | 'B' | 'C'
export type BoardSpec = {
  id: BoardCardId
  title: string
  note: string
  items: BItem[]
  source: string
  /** 卡内时间、卡片总长 */
  t: number
  dur: number
  /** 卡内的具名时刻：hlAt、valueAt、strikeAt、toAt、verdictAt、scoreAt、lineAt、hotAt、saveAt… */
  times: Record<string, number>
  /** 小类：提示条 risk / info / law，便签墙 notes… */
  kind: string
  target: string
  focus: string
  image: Pict | null
  stamp: { text: string; at: number; pos: string } | null
  doodles: Array<{ kind: string; at: number; pos: string }>
  layout: BoardLayout
}
export type CardDraw<T> = {
  /** 设计像素下的大小（宽固定，高按内容） */
  size: (s: BoardSpec, th: T) => { w: number; h: number }
  draw: (c: CanvasRenderingContext2D, th: T, s: BoardSpec, w: number, h: number) => void
}
export type StudioCard = CardDraw<Studio>
export type WhiteCard = CardDraw<White>

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '')

/** beats 里一行 JSON → 卡片数据（t / dur / layout / image 由外面补） */
export function specOf(id: BoardCardId, d: Record<string, unknown>): Omit<BoardSpec, 't' | 'dur' | 'layout' | 'image'> {
  const times: Record<string, number> = {}
  for (const [k, v] of Object.entries(d)) if (/At$/.test(k) && num(v) !== undefined) times[k] = v as number
  const st = d.stamp && typeof d.stamp === 'object' ? (d.stamp as Record<string, unknown>) : null
  return {
    id,
    title: str(d.title),
    note: str(d.note),
    items: parseItems(d.items),
    source: str(d.source),
    times,
    kind: str(d.kind),
    target: str(d.target),
    focus: str(d.focus),
    stamp: st && str(st.text) ? { text: str(st.text), at: num(st.at) ?? 1, pos: str(st.pos) || 'tr' } : null,
    doodles: (Array.isArray(d.doodles) ? d.doodles : [])
      .map((x) => (x && typeof x === 'object' ? (x as Record<string, unknown>) : {}))
      .filter((x) => str(x.kind))
      .slice(0, 3)
      .map((x) => ({ kind: str(x.kind), at: num(x.at) ?? 1, pos: str(x.pos) || 'title' }))
  }
}
/** 第 i 条的出现时刻：写了 at 用 at，没写就从 first 起每 gap 秒一条 */
export const itemAt = (s: BoardSpec, i: number, first = 0.5, gap = 0.6): number => s.items[i]?.at ?? first + gap * i
export const timeOf = (s: BoardSpec, key: string, def: number): number => s.times[key] ?? def
/** 正在说的那一条（已经出现的最后一条） */
export function activeItem(s: BoardSpec, first = 0.5, gap = 0.6): number {
  let k = -1
  s.items.forEach((_, i) => {
    if (s.t >= itemAt(s, i, first, gap)) k = i
  })
  return k
}
