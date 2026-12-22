/**
 * 律动图文 风格9–13「推入小窗」的视频效果（整片）：fx-er2-s9 玻璃数据台、s10 线稿分镜、s11 柔光插画、s12 软木便签、s13 紫线速写。
 * 一条效果条盖住整段口播，时间串 beats（「秒 {json}」，| 分隔，由 编排工具–13 写）逐段换小窗 / 文字 / 推入。
 * 画法在 pushScene.ts（paintPushFrame）、机制 pushKit.ts、每种风格的笔和组件表 pushStyles.ts。字幕效果自己画（__sub）。
 * 本层是抠像（matte_layer 抠出的人像）时，原画从 __orig 来，人后大字画在原画和人像之间；不是抠像就画在人前。
 */
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { originalFrame, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, I, R, Sel, T, faceRect, frameOf, isMatted, pictOf, sec, timeOf } from './fxWgKit'
import { PUSH_STYLES } from './pushStyles'
import { paintPushFrame, type PScene } from './pushScene'
import type { DemoData, Pict, StyleDef } from './pushKit'

const idOf = (n: number): string => `fx-er2-s${n}`
export const PUSH_EFFECT_IDS: ReadonlySet<string> = new Set(PUSH_STYLES.map((s) => idOf(s.number)))
const opts = (rows: Array<{ id: string; name: string }>, none?: string): Array<[string, string]> => [...(none ? [['', none] as [string, string]] : []), ...rows.map((r) => [r.id, `${r.id.toUpperCase()} ${r.name}`] as [string, string])]

function paramsOf(st: StyleDef): MotionParamDef[] {
  return [
    { ...T('beats', '整片编排（秒 {json}，| 分隔）', ''), hidden: true },
    B('subs', '显示时间线字幕', 'look', true),
    { ...Sel('sub', '字幕排法和动画（编排没写时）', 'look', st.subDefault, opts(st.subs)), when: [{ key: 'subs', is: [true] }] },
    { ...R('subSize', '字幕字号（倍数）', 'look', 0.6, 1.6, 0.01, 1), when: [{ key: 'subs', is: [true] }] },
    Sel('zoom', '关键词出现时的画面缩放（编排没写时）', 'anim', st.zoomDefault, opts(st.zooms)),
    R('zoomAmt', '画面缩放幅度（倍数，0 = 不缩放）', 'anim', 0, 2, 0.01, 1),
    sec(R('morph', '小窗换版式用时', 'anim', 0.15, 1.5, 0.01, st.morph)),
    R('pushSpeed', '推入推出用时（倍数）', 'anim', 0.4, 2.5, 0.01, 1),
    R('seam', '推入交界溶解带宽（倍数）', 'look', 0.2, 3, 0.01, 1),
    Sel('win', '主画面版式（没有编排时）', 'look', 'full', [['full', '整屏主画面'], ...opts(st.wins)]),
    Sel('kw', '关键词排法（没有编排时）', 'look', '', opts(st.kws, '不放关键词')),
    { ...T('words', '关键词（| 分隔，1–5 个）', '目的|越具体越好'), when: [{ key: 'kw', not: [''] }] },
    Sel('push', '推入方式（没有编排时）', 'anim', '', opts(st.pushes, '不推入')),
    { ...Sel('demo', '推进来的 MG 演示（没有编排时）', 'look', st.demos[0]!.id, opts(st.demos)), when: [{ key: 'push', not: [''] }] },
    B('mg', '纯配音（主画面位放 MG）', 'look', false),
    I('img', '素材 1（素材位）'), I('img2', '素材 2（素材位）'), I('img3', '素材 3（素材位）'), I('img4', '素材 4（素材位）')
  ]
}
export const PUSH_EFFECTS: Eb3EffectDef[] = PUSH_STYLES.map((st) => ({ id: idOf(st.number), name: `律动图文 · ${st.name}（整片）`, category: 'eb3', durationFrames: 450, params: paramsOf(st) }))

const cache = new Map<string, PScene[]>()
const list = (x: unknown): string[] => (Array.isArray(x) ? x.map(String) : typeof x === 'string' ? x.split(/[|；;]/) : []).map((s) => s.trim()).filter(Boolean)
/** 时间串 → 段。条目写「名称=数值」时拆出数字给图表用 */
export function parsePushBeats(raw: string): PScene[] {
  if (!raw) return []
  const hit = cache.get(raw)
  if (hit) return hit
  const out: PScene[] = []
  for (const row of raw.split('|')) {
    const m = /^\s*(\d+(?:\.\d+)?)\s+(\{.*\})\s*$/.exec(row)
    if (!m) continue
    try {
      const o = JSON.parse(m[2]!) as Record<string, unknown>
      const items0 = list(o.items)
      const nums = items0.map((s) => Number(s.split('=')[1])).filter((n) => Number.isFinite(n))
      const items = items0.map((s) => s.split('=')[0]!.trim())
      const data: DemoData = { ...(o.title ? { title: String(o.title) } : {}), ...(items.length ? { items } : {}), ...(nums.length === items.length && nums.length ? { nums } : {}), ...(o.a ? { a: String(o.a) } : {}), ...(o.b ? { b: String(o.b) } : {}), ...(o.note ? { note: String(o.note) } : {}), ...(o.unit ? { unit: String(o.unit) } : {}), ...(Number.isInteger(o.hi) ? { hi: Number(o.hi) } : {}) }
      if (o.num !== undefined && Number.isFinite(Number(o.num))) data.nums = [Number(o.num)]
      out.push({
        t: Number(m[1]),
        win: typeof o.win === 'string' ? o.win : undefined,
        kw: typeof o.kw === 'string' ? o.kw : undefined,
        words: list(o.words),
        list: typeof o.list === 'string' ? o.list : undefined,
        items: list(o.listItems),
        quote: typeof o.quote === 'string' ? o.quote : undefined,
        text: typeof o.text === 'string' ? o.text : undefined,
        push: typeof o.push === 'string' ? o.push : undefined,
        demo: typeof o.demo === 'string' ? o.demo : undefined,
        data,
        pic: o.mat ? -1 : undefined,
        zoom: typeof o.zoom === 'string' ? o.zoom : undefined,
        sub: typeof o.sub === 'string' ? o.sub : undefined
      })
    } catch {
      continue
    }
  }
  out.sort((a, b) => a.t - b.t)
  if (cache.size > 24) cache.clear()
  cache.set(raw, out)
  return out
}
/** 素材段（pic = -1）按 __materialAt 找最近的素材位，找不到就按顺序 */
function assignPics(scenes: PScene[], v: MotionValues, n: number): PScene[] {
  const at = strParam(v, '__materialAt', '').split(',').map((x) => (x.trim() ? Number(x) : NaN))
  let ord = 0
  return scenes.map((s) => {
    if (s.pic !== -1) return s
    let i = at.findIndex((a) => Number.isFinite(a) && a >= s.t - 0.6 && a < s.t + 4)
    if (i < 0) i = Math.min(ord, Math.max(0, n - 1))
    ord += 1
    return { ...s, pic: i }
  })
}
const styleCache = new Map<string, StyleDef>()
/** 面板参数改到这一种风格上（字幕 / 缩放默认、缩放幅度、换版式用时、推入用时、溶解带宽） */
function tuned(st: StyleDef, v: MotionValues): StyleDef {
  const sub = strParam(v, 'sub', st.subDefault)
  const zoom = strParam(v, 'zoom', st.zoomDefault)
  const za = numParam(v, 'zoomAmt', 1)
  const morph = numParam(v, 'morph', st.morph)
  const ps = numParam(v, 'pushSpeed', 1)
  const seam = numParam(v, 'seam', 1)
  const key = [st.number, sub, zoom, za, morph, ps, seam].join('|')
  const hit = styleCache.get(key)
  if (hit) return hit
  const out: StyleDef = {
    ...st,
    subDefault: sub,
    zoomDefault: zoom,
    morph,
    zooms: st.zooms.map((z) => ({ ...z, amt: z.amt * za })),
    pushes: st.pushes.map((p) => ({ ...p, dur: p.dur * ps, seam: p.seam * seam }))
  }
  if (styleCache.size > 40) styleCache.clear()
  styleCache.set(key, out)
  return out
}
const picsOf = (v: MotionValues, tools: Parameters<Eb3Painter>[5]): Array<Pict | null> => {
  const out: Array<Pict | null> = []
  for (let i = 1; i <= 24; i += 1) {
    const p = strParam(v, i === 1 ? 'img' : 'img' + i, '')
    if (!p && i > 4) break
    const pic = p ? pictOf(tools.image(p) ?? null) : null
    out.push(pic ? { img: pic.img, iw: pic.iw, ih: pic.ih } : null)
  }
  return out
}
function outerScene(v: MotionValues, st: StyleDef): PScene {
  const push = strParam(v, 'push', '')
  return {
    t: 0,
    win: strParam(v, 'win', 'full'),
    kw: strParam(v, 'kw', '') || undefined,
    words: list(strParam(v, 'words', '')),
    push: push || undefined,
    demo: push ? strParam(v, 'demo', st.demos[0]!.id) : undefined,
    pushAt: push ? 0.4 : undefined,
    pushEnd: push ? 1e6 : undefined,
    pic: push && strParam(v, 'img', '') ? 0 : undefined
  }
}
const paint: Eb3Painter = (work, c, box, item, v, tools) => {
  const st0 = PUSH_STYLES.find((s) => idOf(s.number) === item.id)
  if (!st0) return
  const st = tuned(st0, v)
  const { W, H } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.1, item.duration ?? 6)
  const mg = boolParam(v, 'mg', false)
  const matted = !mg && isMatted(work, c, box, item)
  const snap = mg ? null : tools.snapshot('er2-push', work)
  const orig = matted ? originalFrame(tools, v, box, W, H) : null
  const pics = picsOf(v, tools)
  let scenes = parsePushBeats(strParam(v, 'beats', ''))
  if (!scenes.length) scenes = [outerScene(v, st)]
  scenes = assignPics(scenes, v, pics.filter(Boolean).length)
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  c.filter = 'none'
  if (matted) c.clearRect(0, 0, W, H)
  const face = snap ? faceRect(item, box, snap) : { x: W * 0.42, y: H * 0.25, w: W * 0.16, h: H * 0.2 }
  const host = snap ? { snap: orig ?? snap, cut: matted ? snap : null, box, face, W, H } : null
  paintPushFrame(c, { W, H, t, style: st, scenes, host, pics, sub: boolParam(v, 'subs', true) ? strParam(v, '__sub', '') : '', subT: numParam(v, '__subT', 1), dur, mg, subScale: numParam(v, 'subSize', 1) })
  c.restore()
}
export const PUSH_PAINTERS: Record<string, Eb3Painter> = Object.fromEntries(PUSH_STYLES.map((s) => [idOf(s.number), paint]))
/** 效果窗口缩略图：没有主画面，放这一种风格的 MG 推入 + 关键词 */
export function paintPushThumb(c: CanvasRenderingContext2D, id: string, w: number, h: number): boolean {
  const st = PUSH_STYLES.find((s) => idOf(s.number) === id)
  if (!st) return false
  c.save()
  paintPushFrame(c, { W: w, H: h, t: 3, style: st, scenes: [{ t: 0, push: st.pushes[0]!.id, pushAt: 0.2, pushEnd: 99, demo: st.demos[0]!.id, data: { title: '广度优先', items: ['学基础', '最简版本', '接真实数据'] } }], host: null, pics: [], sub: '先求**广度**，再求深度', subT: 1, dur: 6, mg: true })
  c.restore()
  return true
}
