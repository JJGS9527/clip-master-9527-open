/**
 * 手绘讲解台的编排解析：时间串（秒 + JSON，按 | 分隔）→ 场景段落。
 * beats：一行一个场景 { lay, look, main, side, extra, more, low, sec }，每格内容 { id, title, items, note, value, tag, mood, anim, out, media }；
 *   只有一格时可以把内容字段直接写在场景上（{ lay, id, title… } = main）。
 * heads：栏目条换字 { title, tag }（title 空 = 收起栏目条）；looks：换纸面 / 强调色 { paper, accent }。
 */
import { strParam, type MotionValues } from './motionParams'
import type { HdItem } from './fxHdWords'
export const SLOTS = ['main', 'side', 'extra', 'more', 'low'] as const
export type Slot = (typeof SLOTS)[number]
export type Scene = { t: number; lay: string; look: string; sec?: number; items: Partial<Record<Slot, HdItem>> }
export type Seg = { t: number; end: number; scene: Scene | null; idx: number }
export type Plan = { scenes: Scene[]; heads: Array<{ t: number; title: string; tag: string }>; looks: Array<{ t: number; set: Record<string, string> }> }
const txt = (x: unknown): string => (typeof x === 'string' ? x : typeof x === 'number' ? String(x) : '')
const rec = (v: unknown): Record<string, unknown> => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
export function itemOf(raw: unknown): HdItem | null {
  const o = rec(raw)
  const id = txt(o.id).toUpperCase()
  if (!/^[DKX]\d\d$/.test(id)) return null
  const items = Array.isArray(o.items) ? o.items.map(txt).filter(Boolean) : txt(o.items).split(/[；;]/).map((s) => s.trim()).filter(Boolean)
  return {
    id, title: txt(o.title ?? o.text), items, note: txt(o.note), value: txt(o.value), tag: txt(o.tag), mood: txt(o.mood),
    media: typeof o.media === 'number' ? o.media : undefined, anim: txt(o.anim).toUpperCase(), out: txt(o.out), sec: typeof o.sec === 'number' ? o.sec : undefined
  }
}
function timed<T extends { t: number }>(raw: string, fn: (t: number, v: Record<string, unknown>) => T | null): T[] {
  return raw
    .split('|')
    .flatMap((part) => {
      const m = /^\s*(\d+(?:\.\d+)?)\s+(\{.*\})\s*$/.exec(part.replace(/\\u007c/g, '|'))
      if (!m) return []
      try {
        const row = fn(Number(m[1]), rec(JSON.parse(m[2] ?? '')))
        return row ? [row] : []
      } catch {
        return []
      }
    })
    .sort((a, b) => a.t - b.t)
}
/** 与效果面板的双版式演示共享时间点。画面和取景的分段都经过 hdSegments。 */
export function hdDemoRows(v: MotionValues, dur: number): Scene[] {
  const first = { t: Math.min(.25, dur*.05), lay: strParam(v, 'demoLay', 'F01'), look: '', items: {} }
  const second = strParam(v, 'demoLay2', 'P01')
  return second === 'none' ? [first] : [first, { ...first, t: dur*.5, lay: second }]
}

export function handHostCuts(v: MotionValues, dur: number): number[] {
  const rows = hdPlan(v).scenes
  const segs = hdSegments(rows.length ? rows : hdDemoRows(v, dur), dur, typeof v.hold === 'number' ? v.hold : 6, !!v.mg)
  return segs.filter((s,i) => i > 0 && segs[i-1]?.scene?.lay !== s.scene?.lay).map(s => s.t)
}
const cache = new Map<string, Plan>()
export function hdPlan(v: MotionValues): Plan {
  const keys = ['beats', 'heads', 'looks'].map((k) => strParam(v, k, ''))
  const key = keys.join('\u0001')
  const hit = cache.get(key)
  if (hit) return hit
  const [beats = '', heads = '', looks = ''] = keys
  const plan: Plan = {
    scenes: timed<Scene>(beats, (t, d) => {
      const items: Partial<Record<Slot, HdItem>> = {}
      for (const s of SLOTS) {
        const it = itemOf(d[s])
        if (it) items[s] = it
      }
      if (!items.main) {
        const top = itemOf(d)
        if (top) items.main = top
      }
      return { t, lay: txt(d.lay).toUpperCase() || 'P01', look: txt(d.look), sec: typeof d.sec === 'number' ? d.sec : undefined, items }
    }),
    heads: timed(heads, (t, d) => ({ t, title: txt(d.title), tag: txt(d.tag) })),
    looks: timed(looks, (t, d) => ({ t, set: Object.fromEntries(Object.entries(d).filter((p): p is [string, string] => typeof p[1] === 'string')) }))
  }
  if (cache.size >= 24) cache.delete(cache.keys().next().value as string)
  cache.set(key, plan)
  return plan
}
/** 场景段落：没写 sec 的停 hold 秒；离下一个不到 1.2 秒就直接接上；空档是「正讲」（主画面大框）。mg = 没有真人：每个场景一直停到下一个 */
export function hdSegments(scenes: Scene[], dur: number, hold: number, mg: boolean): Seg[] {
  const out: Seg[] = []
  let cursor = 0
  scenes.forEach((s, i) => {
    if (s.t > cursor + 0.05) out.push({ t: cursor, end: s.t, scene: null, idx: -1 })
    const next = scenes[i + 1]?.t ?? dur
    let end = mg ? next : Math.min(next, s.t + (s.sec ?? hold))
    if (next - end < 1.2) end = next
    end = Math.max(s.t + 0.3, Math.min(end, Math.max(dur, s.t + 0.3)))
    out.push({ t: s.t, end, scene: s, idx: i })
    cursor = end
  })
  if (!out.length || cursor < dur - 0.05) out.push({ t: cursor, end: Math.max(dur, cursor + 1), scene: null, idx: -1 })
  return out
}
