/**
 * 干净零件库 · 素材插入：单张素材 m01–m32、多张素材 g01–g32。
 * 每种是一整屏的版式 + 进出方式：口播画面放哪（全屏 / 缩进框 / 藏起来）、素材放哪、背景露不露。
 * 框都**不描边**：圆角 + 留白 + 柔和投影；横平竖直，不歪。
 * 进场 k：0→1（版式从「口播全屏」变过去），出场 o：0→1（变回去）；中间停着时素材慢慢推近（energy 大推得多）。
 */
import {
  bar,
  blurredPict,
  circle,
  clamp,
  clamp01,
  coverPict,
  drawLine,
  easeInOut,
  easeOut,
  fillRR,
  hash,
  lerp,
  lerpBox,
  prog,
  rgba,
  rrPath,
  soft,
  type Box,
  type Env,
  type Pict
} from './fxCleanKit'

/** 一屏的上下文：画口播（按脸取景进框）、画背景、脸在哪 */
export type Scene = {
  e: Env
  host: (b: Box, o?: { r?: number; zoom?: number; faceFrac?: number; fy?: number; alpha?: number; circle?: boolean }) => void
  bg: () => void
  face: Box
  /** 口播平时待的框（简约演示是整屏，律动图文是背景上的一块圆角画框）和它的圆角：版式从这里变过去、变回这里 */
  rest: Box
  restR: number
}
/** pict 单张，picts 多张（单张版式也会给 picts = [pict]）；k 进场进度、o 出场进度（都是 0..1 线性），age / life 秒，label 小字 */
export type MatIn = { pict: Pict | null; picts: Pict[]; k: number; o: number; age: number; life: number; label: string }
export type MatDesign = { id: string; name: string; draw: (sc: Scene, m: MatIn) => void }

const S1: MatDesign[] = []
const SM: MatDesign[] = []
const one = (id: string, name: string, draw: MatDesign['draw']): void => {
  S1.push({ id, name, draw })
}
const many = (id: string, name: string, draw: MatDesign['draw']): void => {
  SM.push({ id, name, draw })
}

// ── 小工具 ───────────────────────────────────────────────────────────

const FULL = (e: Env): Box => ({ x: 0, y: 0, w: e.W, h: e.H })
/** 版式权重：进场 0→1、出场 1→0（缓动过的） */
const wOf = (m: MatIn): number => easeInOut(m.k) * (1 - easeInOut(m.o))
/** 留白 / 间距 / 圆角 */
const M = (e: Env): number => e.S * 0.045
const G = (e: Env): number => e.S * 0.022
const R = (e: Env): number => e.S * 0.022
/** 素材停着时慢慢推近 */
const kb = (e: Env, m: MatIn, extra = 0): number => 1 + (0.035 + e.energy * 0.07 + extra) * clamp01(m.age / Math.max(1, m.life))
/** 每张图各自的推近 + 一点点平移（energy 大才明显） */
const drift = (e: Env, m: MatIn, i: number): { zoom: number; fx: number; fy: number } => ({
  zoom: kb(e, m) + (e.energy > 0.01 ? 0.03 : 0),
  fx: 0.5 + Math.sin(m.age * 0.35 + i * 1.7) * 0.18 * e.energy,
  fy: 0.5 + Math.cos(m.age * 0.3 + i * 1.3) * 0.12 * e.energy
})
/** 每张素材图一个编号（磨砂缓存按它分开，不会几张素材共用一张磨砂图） */
const blurIds = new WeakMap<object, number>()
let blurN = 0
function keyOf(p: Pict | null): string {
  if (!p) return 'none'
  const o = p.img as unknown as object
  let k = blurIds.get(o)
  if (k === undefined) {
    blurN += 1
    k = blurN
    blurIds.set(o, k)
  }
  return String(k)
}
/** 圆角卡片：柔和投影 + 圆角铺满 */
function card(e: Env, p: Pict | null, b: Box, o: { r?: number; zoom?: number; fx?: number; fy?: number; alpha?: number; shadow?: number } = {}): void {
  if (b.w < 2 || b.h < 2) return
  const r = o.r ?? R(e)
  const a = clamp01(o.alpha ?? 1)
  if (a <= 0.01) return
  e.mark?.(b, a)
  e.ctx.save()
  e.ctx.globalAlpha *= a
  soft(e.ctx, e.S * 0.04, o.shadow ?? 0.2, e.S * 0.01, () => fillRR(e.ctx, b, r, e.pal.bg2))
  if (p) coverPict(e.ctx, p, b, { r, zoom: o.zoom, fx: o.fx, fy: o.fy })
  e.ctx.restore()
}
const pick = (m: MatIn, i: number): Pict | null => m.picts.length ? (m.picts[((i % m.picts.length) + m.picts.length) % m.picts.length] as Pict) : m.pict
/** 素材图本身的宽高比（没有图按 16:9） */
const arOf = (p: Pict | null): number => (p ? clamp(p.iw / Math.max(1, p.ih), 0.5, 2.4) : 16 / 9)
/** 在 area 里放一个 ar 比例的框（居中，不超出） */
function fitIn(area: Box, ar: number): Box {
  let w = area.w
  let h = w / ar
  if (h > area.h) {
    h = area.h
    w = h * ar
  }
  return { x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 2, w, h }
}
/** 把区域分成 n 等份（dir：row 横排 / col 竖排） */
function splitN(area: Box, n: number, gap: number, dir: 'row' | 'col'): Box[] {
  const out: Box[] = []
  if (dir === 'row') {
    const w = (area.w - gap * (n - 1)) / n
    for (let i = 0; i < n; i += 1) out.push({ x: area.x + i * (w + gap), y: area.y, w, h: area.h })
  } else {
    const h = (area.h - gap * (n - 1)) / n
    for (let i = 0; i < n; i += 1) out.push({ x: area.x, y: area.y + i * (h + gap), w: area.w, h })
  }
  return out
}
/** 网格 cols × rows */
function grid(area: Box, cols: number, rows: number, gap: number): Box[] {
  const out: Box[] = []
  const w = (area.w - gap * (cols - 1)) / cols
  const h = (area.h - gap * (rows - 1)) / rows
  for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) out.push({ x: area.x + c * (w + gap), y: area.y + r * (h + gap), w, h })
  return out
}
/** 内容区（四周留白） */
const area = (e: Env, top = 0, bottom = 0): Box => {
  const m = M(e)
  return { x: m, y: m + top, w: e.W - m * 2, h: e.H - m * 2 - top - bottom }
}
/** 竖屏下面要给字幕留的高度 */
const subRoom = (e: Env): number => (e.land ? e.H * 0.21 : e.H * 0.26)
/** 一张图从「口播全屏」变到目标框：画背景 + 口播在 hostTo + 素材在 matTo（权重 w） */
function morph(sc: Scene, m: MatIn, hostTo: Box | null, matTo: Box, o: { hostR?: number; matR?: number; matFrom?: Box; hostCircle?: boolean } = {}): void {
  const { e } = sc
  const w = wOf(m)
  sc.bg()
  const full = sc.rest
  if (hostTo) sc.host(lerpBox(full, hostTo, w), { r: lerp(sc.restR, o.hostR ?? R(e), w), circle: o.hostCircle && w > 0.98 })
  else if (w < 0.999) sc.host(scaleAround(full, lerp(1, 0.94, w)), { r: lerp(sc.restR, R(e), w), alpha: 1 - w })
  const from = o.matFrom ?? { x: matTo.x + matTo.w / 2, y: matTo.y + matTo.h / 2, w: 1, h: 1 }
  const b = lerpBox(from, matTo, w)
  const d = drift(e, m, 0)
  card(e, m.pict, b, { r: (o.matR ?? R(e)) * Math.min(1, w * 3), zoom: d.zoom, fx: d.fx, fy: d.fy, alpha: Math.min(1, w * 2.5) })
}
const scaleAround = (b: Box, s: number): Box => ({ x: b.x + (b.w * (1 - s)) / 2, y: b.y + (b.h * (1 - s)) / 2, w: b.w * s, h: b.h * s })
/** 素材底下的说明小字条 */
function caption(e: Env, text: string, x: number, y: number, maxW: number, a: number, align: CanvasTextAlign = 'left'): void {
  if (!text || a <= 0.01) return
  const size = Math.min(e.S * 0.034, maxW / Math.max(4, Array.from(text).length) * 1.1)
  e.ctx.save()
  e.ctx.globalAlpha *= a
  drawLine(e.ctx, text, x, y, align, { size, weight: 600, color: e.pal.ink })
  e.ctx.restore()
}

// ══ 单张素材 m01–m32 ═════════════════════════════════════════════════

one('m01', '全屏硬切（直接切成素材全屏，停着慢慢推近）', (sc, m) => {
  const { e } = sc
  if (m.k <= 0 || m.o >= 1) return sc.host(sc.rest)
  const d = drift(e, m, 0)
  coverPict(e.ctx, m.pict, FULL(e), { zoom: d.zoom, fx: d.fx, fy: d.fy })
})
one('m02', '全屏叠化（口播和素材交叉淡化成全屏）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  sc.host(sc.rest)
  const d = drift(e, m, 0)
  coverPict(e.ctx, m.pict, FULL(e), { zoom: d.zoom, fx: d.fx, fy: d.fy, alpha: w })
})
one('m03', '居中卡片（背景上一张居中圆角卡，口播淡出）', (sc, m) => {
  const { e } = sc
  const a = area(e, 0, subRoom(e))
  morph(sc, m, null, fitIn(scaleAround(a, 0.92), arOf(m.pict)))
})
one('m04', '素材在上、人在下（竖屏上下分，横屏左右分）', (sc, m) => {
  const { e } = sc
  const a = area(e, 0, subRoom(e))
  const [b1, b2] = splitN(a, 2, G(e), e.land ? 'row' : 'col') as [Box, Box]
  morph(sc, m, b2, b1, { matFrom: { ...b1, y: b1.y - b1.h } })
})
one('m05', '人在上、素材在下（竖屏上下分，横屏左右分）', (sc, m) => {
  const { e } = sc
  const a = area(e, 0, subRoom(e))
  const [b1, b2] = splitN(a, 2, G(e), e.land ? 'row' : 'col') as [Box, Box]
  morph(sc, m, b1, b2, { matFrom: e.land ? { ...b2, x: e.W } : { ...b2, y: e.H } })
})
one('m06', '素材左、人右（左右并排两栏）', (sc, m) => {
  const { e } = sc
  const a = area(e, 0, subRoom(e))
  const [b1, b2] = splitN(a, 2, G(e), 'row') as [Box, Box]
  morph(sc, m, b2, b1, { matFrom: { ...b1, x: -b1.w } })
})
one('m07', '人左、素材右（左右并排两栏）', (sc, m) => {
  const { e } = sc
  const a = area(e, 0, subRoom(e))
  const [b1, b2] = splitN(a, 2, G(e), 'row') as [Box, Box]
  morph(sc, m, b1, b2, { matFrom: { ...b2, x: e.W } })
})
one('m08', '画中画·素材小窗（口播全屏，右上角一张素材小卡）', (sc, m) => {
  const { e } = sc
  sc.host(sc.rest)
  const w = wOf(m)
  const cw = e.W * (e.land ? 0.34 : 0.5)
  const b = fitIn({ x: e.W - M(e) - cw, y: M(e) + (e.land ? 0 : e.H * 0.06), w: cw, h: cw }, arOf(m.pict))
  const d = drift(e, m, 0)
  card(e, m.pict, { ...b, y: b.y - (1 - w) * e.S * 0.04 }, { zoom: d.zoom, fx: d.fx, fy: d.fy, alpha: w, shadow: 0.3 })
})
one('m09', '画中画·人小窗（素材全屏，人缩到右下角圆角小窗）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  const d = drift(e, m, 0)
  sc.host(sc.rest)
  coverPict(e.ctx, m.pict, FULL(e), { zoom: d.zoom, fx: d.fx, fy: d.fy, alpha: Math.min(1, w * 2) })
  const hw = e.W * (e.land ? 0.24 : 0.36)
  const hb = { x: e.W - M(e) - hw, y: e.H - M(e) - hw * 1.25 - subRoom(e), w: hw, h: hw * 1.25 }
  soft(e.ctx, e.S * 0.04, 0.3 * w, e.S * 0.01, () => fillRR(e.ctx, lerpBox(sc.rest, hb, w), R(e) * w, '#000'))
  sc.host(lerpBox(sc.rest, hb, w), { r: R(e) * w })
})
one('m10', '素材全屏 + 人在圆窗（人缩成左下角一个圆窗）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  const d = drift(e, m, 0)
  sc.host(sc.rest)
  coverPict(e.ctx, m.pict, FULL(e), { zoom: d.zoom, fx: d.fx, fy: d.fy, alpha: Math.min(1, w * 2) })
  const r = e.S * 0.15
  const cx = M(e) + r
  const cy = e.H - M(e) - r - subRoom(e)
  const b = lerpBox(sc.rest, { x: cx - r, y: cy - r, w: r * 2, h: r * 2 }, w)
  soft(e.ctx, e.S * 0.04, 0.3 * w, e.S * 0.01, () => circle(e.ctx, b.x + b.w / 2, b.y + b.h / 2, Math.min(b.w, b.h) / 2, '#000'))
  sc.host(b, { r: Math.min(b.w, b.h) / 2, faceFrac: 0.55 })
})
one('m11', '右侧滑入（素材卡从右边滑进来，人往左让）', (sc, m) => {
  const { e } = sc
  const a = area(e, 0, subRoom(e))
  // 横屏人在左、素材从右边滑进右半；竖屏人缩到上半，素材从右边滑进下半
  const hb = e.land ? { x: a.x, y: a.y, w: a.w * 0.48, h: a.h } : { x: a.x, y: a.y, w: a.w, h: a.h * 0.5 }
  const mb = e.land
    ? fitIn({ x: a.x + a.w * 0.48 + G(e), y: a.y, w: a.w * 0.52 - G(e), h: a.h }, arOf(m.pict))
    : fitIn({ x: a.x, y: a.y + a.h * 0.5 + G(e), w: a.w, h: a.h * 0.5 - G(e) }, arOf(m.pict))
  morph(sc, m, hb, mb, { matFrom: { ...mb, x: e.W + mb.w * 0.2 } })
})
one('m12', '往上推（素材从下面把口播整屏推上去）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  const y = -e.H * w
  sc.host({ ...sc.rest, y: sc.rest.y + y })
  const d = drift(e, m, 0)
  coverPict(e.ctx, m.pict, { x: 0, y: y + e.H, w: e.W, h: e.H }, { zoom: d.zoom, fx: d.fx, fy: d.fy })
})
one('m13', '中心放大（素材从中间一点放大成大卡）', (sc, m) => {
  const { e } = sc
  const a = area(e, 0, subRoom(e))
  const to = fitIn(scaleAround(a, 0.96), arOf(m.pict))
  morph(sc, m, null, to, { matFrom: { x: e.W / 2, y: to.y + to.h / 2, w: 2, h: 2 } })
})
one('m14', '圆形扩开（一个圆从中间扩开露出全屏素材）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  sc.host(sc.rest)
  if (w <= 0.001) return
  const r = Math.hypot(e.W, e.H) * 0.55 * w
  e.ctx.save()
  e.ctx.beginPath()
  e.ctx.arc(e.W / 2, e.H / 2, r, 0, Math.PI * 2)
  e.ctx.clip()
  const d = drift(e, m, 0)
  coverPict(e.ctx, m.pict, FULL(e), { zoom: d.zoom, fx: d.fx, fy: d.fy })
  e.ctx.restore()
})
one('m15', '横向擦过（一道竖边从左擦到右换成素材）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  sc.host(sc.rest)
  e.ctx.save()
  e.ctx.beginPath()
  e.ctx.rect(0, 0, e.W * w, e.H)
  e.ctx.clip()
  const d = drift(e, m, 0)
  coverPict(e.ctx, m.pict, FULL(e), { zoom: d.zoom, fx: d.fx, fy: d.fy })
  e.ctx.restore()
  if (w > 0.01 && w < 0.99) bar(e.ctx, e.W * w - e.S * 0.003, 0, e.S * 0.006, e.H, rgba(e.pal.light, 0.9), false)
})
one('m16', '百叶窗（一条条横向窗叶打开换成素材）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  sc.host(sc.rest)
  const n = 8
  const h = e.H / n
  e.ctx.save()
  e.ctx.beginPath()
  for (let i = 0; i < n; i += 1) {
    const kk = clamp01(w * 1.6 - (i / n) * 0.6)
    e.ctx.rect(0, i * h + (h * (1 - kk)) / 2, e.W, h * kk)
  }
  e.ctx.clip()
  const d = drift(e, m, 0)
  coverPict(e.ctx, m.pict, FULL(e), { zoom: d.zoom, fx: d.fx, fy: d.fy })
  e.ctx.restore()
})
one('m17', '方块拼出（一格一格方块依次翻出素材）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  sc.host(sc.rest)
  const cols = e.land ? 8 : 5
  const g = e.W / cols
  const rows = Math.ceil(e.H / g)
  e.ctx.save()
  e.ctx.beginPath()
  for (let r = 0; r < rows; r += 1)
    for (let c = 0; c < cols; c += 1) {
      const kk = clamp01(w * 2 - hash(r * 31 + c * 7) * 1)
      if (kk <= 0) continue
      const s = g * kk
      e.ctx.rect(c * g + (g - s) / 2, r * g + (g - s) / 2, s, s)
    }
  e.ctx.clip()
  const d = drift(e, m, 0)
  coverPict(e.ctx, m.pict, FULL(e), { zoom: d.zoom, fx: d.fx, fy: d.fy })
  e.ctx.restore()
})
one('m18', '竖卡居中（一张竖版 4:5 卡片居中，背景露出）', (sc, m) => {
  const { e } = sc
  const a = area(e, 0, subRoom(e))
  morph(sc, m, null, fitIn(a, 0.8), { matFrom: { ...fitIn(a, 0.8), y: e.H } })
})
one('m19', '宽银幕（上下两条底色宽边，素材 2.35:1 居中）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  sc.bg()
  if (w < 0.999) sc.host(sc.rest, { alpha: 1 - w })
  const h = Math.min(e.H * 0.62, e.W / 2.35)
  const b = { x: 0, y: e.H * 0.45 - h / 2, w: e.W, h: h * lerp(0.2, 1, easeOut(w)) }
  b.y = e.H * 0.45 - b.h / 2
  const d = drift(e, m, 0)
  coverPict(e.ctx, m.pict, b, { zoom: d.zoom, fx: d.fx, fy: d.fy, alpha: Math.min(1, w * 2) })
})
one('m20', '卡片 + 标题条（圆角卡下面接一条浅色标题条，写素材说明）', (sc, m) => {
  const { e } = sc
  const a = area(e, 0, subRoom(e))
  const cb = fitIn({ ...a, h: a.h * 0.86 }, arOf(m.pict))
  morph(sc, m, null, cb)
  const w = wOf(m)
  // 说明文字写在 plan 的 text 里（「m20 @ 说明」）；没写就只有卡片
  if (!m.label) return
  const tb = { x: cb.x, y: cb.y + cb.h + G(e) * 0.6, w: cb.w * easeOut(prog(w, 0.5, 0.5)), h: e.S * 0.075 }
  fillRR(e.ctx, tb, e.S * 0.01, rgba(e.pal.light, 0.96 * w))
  caption(e, m.label, tb.x + e.S * 0.03, tb.y + tb.h / 2, cb.w - e.S * 0.06, w)
})
one('m21', '图注卡（素材卡 + 旁边一段说明，横屏左右、竖屏上下）', (sc, m) => {
  const { e } = sc
  const a = area(e, 0, subRoom(e))
  const cb = e.land ? fitIn({ ...a, w: a.w * 0.62 }, arOf(m.pict)) : fitIn({ ...a, h: a.h * 0.72 }, arOf(m.pict))
  morph(sc, m, null, cb)
  const w = wOf(m)
  const tx = e.land ? cb.x + cb.w + G(e) * 1.5 : cb.x
  const ty = e.land ? cb.y + cb.h * 0.2 : cb.y + cb.h + G(e) * 2
  if (!m.label) return
  caption(e, m.label, tx, ty + e.S * 0.04, e.land ? a.w - cb.w - G(e) * 2 : cb.w, w)
})
one('m22', '推近全屏（素材全屏，从远推近得明显一点）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  sc.host(sc.rest)
  coverPict(e.ctx, m.pict, FULL(e), { zoom: 1 + 0.18 * clamp01(m.age / Math.max(1, m.life)), alpha: Math.min(1, w * 2) })
})
one('m23', '磨砂垫底（素材自己磨砂铺满，清晰的完整素材放中间）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  sc.host(sc.rest)
  const bp = blurredPict(m.pict, `m23:${keyOf(m.pict)}`, Math.floor(m.age * 4))
  e.ctx.save()
  e.ctx.globalAlpha = w
  coverPict(e.ctx, bp, FULL(e), { zoom: 1.1 })
  e.ctx.fillStyle = rgba(e.pal.bg, 0.25)
  e.ctx.fillRect(0, 0, e.W, e.H)
  e.ctx.restore()
  const to = fitIn(area(e, 0, subRoom(e)), arOf(m.pict))
  const d = drift(e, m, 0)
  card(e, m.pict, scaleAround(to, lerp(0.9, 1, w)), { zoom: d.zoom, fx: d.fx, fy: d.fy, alpha: w, shadow: 0.3 })
})
one('m24', '底部大卡（下面一张大卡，人缩到上面一截）', (sc, m) => {
  const { e } = sc
  const a = area(e, 0, subRoom(e))
  const mh = a.h * (e.land ? 0.6 : 0.55)
  const mb = { x: a.x, y: a.y + a.h - mh, w: a.w, h: mh }
  const hb = { x: a.x, y: a.y, w: a.w, h: a.h - mh - G(e) }
  morph(sc, m, hb, mb, { matFrom: { ...mb, y: e.H } })
})
one('m25', '窗口卡（浅色顶栏 + 三个小圆点的窗口里放素材）', (sc, m) => {
  const { e } = sc
  const a = area(e, 0, subRoom(e))
  const top = e.S * 0.05
  const cb = fitIn({ x: a.x, y: a.y + top, w: a.w, h: a.h - top }, arOf(m.pict))
  const w = wOf(m)
  sc.bg()
  if (w < 0.999) sc.host(sc.rest, { alpha: 1 - w })
  const wb = scaleAround({ x: cb.x, y: cb.y - top, w: cb.w, h: cb.h + top }, lerp(0.92, 1, w))
  e.ctx.save()
  e.ctx.globalAlpha = Math.min(1, w * 2)
  soft(e.ctx, e.S * 0.04, 0.2, e.S * 0.01, () => fillRR(e.ctx, wb, R(e), e.pal.light))
  for (let i = 0; i < 3; i += 1) circle(e.ctx, wb.x + top * (0.55 + i * 0.45), wb.y + top / 2, top * 0.13, i ? rgba(e.pal.soft, 0.6) : e.pal.accent)
  const inner = { x: wb.x + e.S * 0.008, y: wb.y + top, w: wb.w - e.S * 0.016, h: wb.h - top - e.S * 0.008 }
  const d = drift(e, m, 0)
  coverPict(e.ctx, m.pict, inner, { r: R(e) * 0.6, zoom: d.zoom, fx: d.fx, fy: d.fy })
  e.ctx.restore()
})
one('m26', '手机屏（一台深色圆角手机里放素材，人在旁边）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  sc.bg()
  const ph = e.land ? e.H * 0.82 : e.H * 0.56
  const pw = ph * 0.5
  const pb = { x: e.land ? e.W * 0.62 - pw / 2 : e.W / 2 - pw / 2, y: e.land ? (e.H - ph) / 2 : e.H * 0.06, w: pw, h: ph }
  const hb = e.land ? { x: M(e), y: M(e), w: e.W * 0.42, h: e.H - M(e) * 2 } : { x: M(e), y: pb.y + ph + G(e), w: e.W - M(e) * 2, h: e.H - (pb.y + ph + G(e)) - subRoom(e) }
  sc.host(lerpBox(sc.rest, hb, w), { r: R(e) * w })
  const b = { ...pb, y: pb.y + (1 - w) * e.H * 0.6 }
  e.mark?.(b, Math.min(1, w * 2))
  e.ctx.save()
  e.ctx.globalAlpha = Math.min(1, w * 2)
  soft(e.ctx, e.S * 0.05, 0.3, e.S * 0.012, () => fillRR(e.ctx, b, pw * 0.13, '#2a2c30'))
  const scr = { x: b.x + pw * 0.05, y: b.y + pw * 0.05, w: pw * 0.9, h: ph - pw * 0.1 }
  const d = drift(e, m, 0)
  coverPict(e.ctx, m.pict, scr, { r: pw * 0.1, zoom: d.zoom, fx: d.fx, fy: d.fy })
  fillRR(e.ctx, { x: b.x + pw * 0.38, y: b.y + pw * 0.08, w: pw * 0.24, h: pw * 0.05 }, pw * 0.025, '#2a2c30')
  e.ctx.restore()
})
one('m27', '三分之二 + 侧栏（素材占三分之二，旁边一栏底色里放人）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  sc.bg()
  // 竖屏：上面一大块素材，下面一栏底色里左边放人、右边空着给字幕之外的留白（字幕在最下面那一截）
  const mb = e.land ? { x: 0, y: 0, w: e.W * 0.66, h: e.H } : { x: 0, y: 0, w: e.W, h: e.H * 0.48 }
  const side = e.land ? { x: e.W * 0.66, y: 0, w: e.W * 0.34, h: e.H } : { x: 0, y: e.H * 0.48, w: e.W, h: e.H * 0.52 }
  e.ctx.fillStyle = rgba(e.pal.bg2, w)
  e.ctx.fillRect(side.x, side.y, side.w, side.h)
  const hb = e.land
    ? { x: side.x + M(e), y: side.y + M(e), w: side.w - M(e) * 2, h: e.H - subRoom(e) - M(e) * 2 }
    : { x: side.x + M(e), y: side.y + G(e), w: side.w - M(e) * 2, h: e.H - subRoom(e) - side.y - G(e) * 2 }
  sc.host(lerpBox(sc.rest, hb, w), { r: R(e) * w })
  const d = drift(e, m, 0)
  e.ctx.save()
  e.ctx.beginPath()
  e.ctx.rect(mb.x, mb.y, mb.w * (e.land ? w : 1), mb.h * (e.land ? 1 : w))
  e.ctx.clip()
  coverPict(e.ctx, m.pict, mb, { zoom: d.zoom, fx: d.fx, fy: d.fy })
  e.ctx.restore()
})
one('m28', '人缩角落（素材全屏，人缩到左上角圆角小窗）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  const d = drift(e, m, 0)
  coverPict(e.ctx, m.pict, FULL(e), { zoom: d.zoom, fx: d.fx, fy: d.fy })
  const hw = e.W * (e.land ? 0.22 : 0.32)
  const hb = { x: M(e), y: M(e) + (e.land ? 0 : e.H * 0.05), w: hw, h: hw * 1.2 }
  const b = lerpBox(sc.rest, hb, w)
  soft(e.ctx, e.S * 0.04, 0.3 * w, e.S * 0.01, () => fillRR(e.ctx, b, R(e) * w, '#000'))
  sc.host(b, { r: R(e) * w })
})
one('m29', '双层叠放（素材磨砂铺底 + 素材大卡 + 人在右下小卡）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  sc.host(sc.rest)
  e.ctx.save()
  e.ctx.globalAlpha = w
  coverPict(e.ctx, blurredPict(m.pict, `m29:${keyOf(m.pict)}`, Math.floor(m.age * 4)), FULL(e), { zoom: 1.1 })
  e.ctx.fillStyle = rgba(e.pal.bg, 0.3)
  e.ctx.fillRect(0, 0, e.W, e.H)
  e.ctx.restore()
  const a = area(e, 0, subRoom(e))
  const cb = fitIn({ ...a, w: a.w * 0.9, h: a.h * 0.8 }, arOf(m.pict))
  const d = drift(e, m, 0)
  card(e, m.pict, { ...cb, y: cb.y + (1 - w) * e.S * 0.05 }, { zoom: d.zoom, fx: d.fx, fy: d.fy, alpha: w, shadow: 0.3 })
  const hw = e.W * (e.land ? 0.2 : 0.3)
  const hb = { x: e.W - M(e) - hw, y: cb.y + cb.h - hw * 0.7, w: hw, h: hw * 1.2 }
  if (w > 0.02) {
    soft(e.ctx, e.S * 0.04, 0.3 * w, e.S * 0.01, () => fillRR(e.ctx, hb, R(e), '#000'))
    sc.host(hb, { r: R(e), alpha: w })
  }
})
one('m30', '上下展开（从中间一条横缝上下拉开露出素材）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  sc.host(sc.rest)
  const h = e.H * w
  e.ctx.save()
  e.ctx.beginPath()
  e.ctx.rect(0, e.H / 2 - h / 2, e.W, h)
  e.ctx.clip()
  const d = drift(e, m, 0)
  coverPict(e.ctx, m.pict, FULL(e), { zoom: d.zoom, fx: d.fx, fy: d.fy })
  e.ctx.restore()
})
one('m31', '小卡变全屏（先出一张小卡，停一会儿放大到全屏）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  sc.host(sc.rest)
  const small = fitIn(scaleAround(area(e, 0, subRoom(e)), 0.6), arOf(m.pict))
  const grow = easeInOut(prog(m.age, 1.0, 0.7)) * (1 - easeInOut(m.o))
  const b = lerpBox(lerpBox({ x: e.W / 2, y: e.H / 2, w: 2, h: 2 }, small, w), FULL(e), grow)
  const d = drift(e, m, 0)
  card(e, m.pict, b, { r: R(e) * (1 - grow), zoom: d.zoom, fx: d.fx, fy: d.fy, alpha: Math.min(1, w * 2), shadow: 0.3 * (1 - grow) })
})
one('m32', '画廊留白（素材装在一块宽宽的浅色衬纸里居中，像画廊）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  sc.bg()
  if (w < 0.999) sc.host(sc.rest, { alpha: 1 - w })
  const a = area(e, 0, subRoom(e))
  const pb = fitIn(scaleAround(a, 0.94), arOf(m.pict) * 0.86)
  const mat = scaleAround(pb, lerp(0.94, 1, easeOut(w)))
  e.ctx.save()
  e.ctx.globalAlpha = Math.min(1, w * 2)
  soft(e.ctx, e.S * 0.05, 0.18, e.S * 0.012, () => fillRR(e.ctx, mat, e.S * 0.004, e.pal.light))
  const pad = Math.min(mat.w, mat.h) * 0.09
  const inner = fitIn({ x: mat.x + pad, y: mat.y + pad, w: mat.w - pad * 2, h: mat.h - pad * 2 }, arOf(m.pict))
  const d = drift(e, m, 0)
  coverPict(e.ctx, m.pict, inner, { zoom: d.zoom, fx: d.fx, fy: d.fy })
  e.ctx.restore()
})

// ══ 多张素材 g01–g32 ═════════════════════════════════════════════════

/** 多张：背景 + 口播淡出 + 一组框（每个框进场错开一点） */
function cells(sc: Scene, m: MatIn, boxes: Box[], o: { stagger?: number; from?: (b: Box, i: number) => Box; r?: number } = {}): void {
  const { e } = sc
  const w = wOf(m)
  sc.bg()
  if (w < 0.999) sc.host(sc.rest, { alpha: 1 - w })
  boxes.forEach((b, i) => {
    const kk = easeInOut(clamp01(m.k * (1 + (o.stagger ?? 0.15) * boxes.length) - i * (o.stagger ?? 0.15))) * (1 - easeInOut(m.o))
    const from = o.from ? o.from(b, i) : scaleAround(b, 0.86)
    const d = drift(e, m, i)
    card(e, pick(m, i), lerpBox(from, b, kk), { r: o.r ?? R(e), zoom: d.zoom, fx: d.fx, fy: d.fy, alpha: Math.min(1, kk * 2) })
  })
}
const mArea = (e: Env): Box => area(e, e.land ? 0 : e.H * 0.04, subRoom(e))

many('g01', '左右两张（并排两张，左右飞进来）', (sc, m) => {
  const a = mArea(sc.e)
  // 竖屏也左右并排：两张 3:4 竖卡，放在内容区中间
  const row = sc.e.land ? a : { ...a, y: a.y + (a.h - Math.min(a.h, (a.w / 2) * 1.4)) / 2, h: Math.min(a.h, (a.w / 2) * 1.4) }
  cells(sc, m, splitN(row, 2, G(sc.e), 'row'), { from: (b, i) => ({ ...b, x: i ? sc.e.W : -b.w }) })
})
many('g02', '上下两张（竖着叠两张，横屏变左右）', (sc, m) => {
  const a = mArea(sc.e)
  cells(sc, m, splitN(a, 2, G(sc.e), sc.e.land ? 'row' : 'col'), { stagger: 0.3 })
})
many('g03', '三联竖条（三张竖条并排）', (sc, m) => {
  const a = mArea(sc.e)
  cells(sc, m, splitN(sc.e.land ? a : { ...a, h: a.h * 0.7, y: a.y + a.h * 0.15 }, 3, G(sc.e), 'row'), { from: (b) => ({ ...b, y: b.y + b.h * 0.3, h: b.h * 0.4 }) })
})
many('g04', '三联横条（三张横条上下叠）', (sc, m) => {
  const a = mArea(sc.e)
  cells(sc, m, splitN(sc.e.land ? { ...a, x: a.x + a.w * 0.15, w: a.w * 0.7 } : a, 3, G(sc.e), 'col'), { from: (b, i) => ({ ...b, x: i % 2 ? sc.e.W : -b.w }) })
})
many('g05', '田字四宫格（2×2 四张）', (sc, m) => {
  const a = mArea(sc.e)
  const sq = sc.e.land ? { ...a, x: a.x + (a.w - a.h * 1.5) / 2, w: a.h * 1.5 } : a
  cells(sc, m, grid(sq, 2, 2, G(sc.e)), { stagger: 0.12 })
})
many('g06', '一大两小（左边一张大，右边两张小）', (sc, m) => {
  const { e } = sc
  const a = mArea(e)
  const g = G(e)
  const boxes = e.land
    ? [{ x: a.x, y: a.y, w: a.w * 0.62, h: a.h }, ...splitN({ x: a.x + a.w * 0.62 + g, y: a.y, w: a.w * 0.38 - g, h: a.h }, 2, g, 'col')]
    : [{ x: a.x, y: a.y, w: a.w, h: a.h * 0.58 }, ...splitN({ x: a.x, y: a.y + a.h * 0.58 + g, w: a.w, h: a.h * 0.42 - g }, 2, g, 'row')]
  cells(sc, m, boxes)
})
many('g07', '一大三小（上面一张大，下面三张小）', (sc, m) => {
  const { e } = sc
  const a = mArea(e)
  const g = G(e)
  const big = e.land ? { x: a.x, y: a.y, w: a.w * 0.7, h: a.h } : { x: a.x, y: a.y, w: a.w, h: a.h * 0.64 }
  const rest = e.land ? splitN({ x: a.x + a.w * 0.7 + g, y: a.y, w: a.w * 0.3 - g, h: a.h }, 3, g, 'col') : splitN({ x: a.x, y: a.y + a.h * 0.64 + g, w: a.w, h: a.h * 0.36 - g }, 3, g, 'row')
  cells(sc, m, [big, ...rest])
})
many('g08', '胶片横滚（一排卡片一直往左滚动）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  sc.bg()
  if (w < 0.999) sc.host(sc.rest, { alpha: 1 - w })
  const h = e.land ? e.H * 0.5 : e.H * 0.3
  const cw = h * 1.3
  const g = G(e)
  const y = e.H * (e.land ? 0.42 : 0.4) - h / 2
  const span = (cw + g) * Math.max(3, m.picts.length)
  const off = (m.age * e.S * (0.08 + e.energy * 0.08)) % span
  for (let i = -1; i < Math.ceil(e.W / (cw + g)) + 2; i += 1) {
    const x = i * (cw + g) - off + (1 - w) * e.W
    card(e, pick(m, i), { x, y, w: cw, h }, { alpha: w, zoom: 1.04 })
  }
})
many('g09', '轮播叠化（一次一张全屏，按时间轮流叠化）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  sc.host(sc.rest)
  const n = Math.max(1, m.picts.length)
  const per = Math.max(0.8, m.life / n)
  const i = Math.min(n - 1, Math.floor(m.age / per))
  const f = prog(m.age - i * per, per - 0.4, 0.4)
  e.ctx.save()
  e.ctx.globalAlpha = w
  coverPict(e.ctx, pick(m, i), FULL(e), { zoom: 1.03 + 0.06 * ((m.age - i * per) / per) })
  if (f > 0 && i < n - 1) coverPict(e.ctx, pick(m, i + 1), FULL(e), { zoom: 1.03, alpha: f })
  e.ctx.restore()
})
many('g10', '纵深叠卡（几张卡前后叠着，最前面那张定时退到最后）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  sc.bg()
  if (w < 0.999) sc.host(sc.rest, { alpha: 1 - w })
  const n = Math.max(2, m.picts.length)
  const per = Math.max(1, m.life / n)
  const step = m.age / per
  const a = mArea(e)
  const base = fitIn(scaleAround(a, 0.82), arOf(pick(m, 0)))
  for (let j = n - 1; j >= 0; j -= 1) {
    const pos = (((j - step) % n) + n) % n
    const s = 1 - pos * 0.08
    const b = scaleAround(base, s)
    card(e, pick(m, j), { ...b, y: b.y - pos * e.S * 0.035 + (1 - w) * e.S * 0.1 }, { alpha: w * (1 - pos * 0.18), zoom: 1.02 })
  }
})
many('g11', '网格点亮（一组网格都压暗，轮流点亮其中一张）', (sc, m) => {
  const { e } = sc
  const a = mArea(e)
  const n = Math.max(4, m.picts.length)
  const cols = e.land ? 3 : 2
  const rows = Math.ceil(n / cols)
  const boxes = grid(a, cols, rows, G(e))
  cells(sc, m, boxes)
  const lit = Math.floor(m.age / 0.9) % boxes.length
  boxes.forEach((b, i) => {
    if (i === lit) return
    fillRR(e.ctx, b, R(e), rgba(e.pal.dark ? '#000000' : e.pal.bg, 0.55 * wOf(m)))
  })
})
many('g12', '九宫格（3×3，一格一格出现）', (sc, m) => {
  const { e } = sc
  const a = mArea(e)
  const sq = { x: a.x + (a.w - Math.min(a.w, a.h)) / 2, y: a.y + (a.h - Math.min(a.w, a.h)) / 2, w: Math.min(a.w, a.h), h: Math.min(a.w, a.h) }
  cells(sc, m, grid(sq, 3, 3, G(e) * 0.6), { stagger: 0.08, r: R(e) * 0.6 })
})
many('g13', '左右交替（一张张从左右交替滑进来，竖着排）', (sc, m) => {
  const { e } = sc
  const a = mArea(e)
  const n = clamp(m.picts.length, 2, 4)
  cells(sc, m, splitN(a, n, G(e), e.land ? 'row' : 'col'), { stagger: 0.25, from: (b, i) => (e.land ? { ...b, y: i % 2 ? e.H : -b.h } : { ...b, x: i % 2 ? e.W : -b.w }) })
})
many('g14', '中间大两边小（中间一张大、两边小，定时整体换位）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  sc.bg()
  if (w < 0.999) sc.host(sc.rest, { alpha: 1 - w })
  const n = Math.max(3, m.picts.length)
  const per = Math.max(1, m.life / n)
  const step = m.age / per
  const fr = easeInOut(clamp01((step % 1) * 3 - 2))
  const c = Math.floor(step)
  const a = mArea(e)
  const bw = a.w * (e.land ? 0.5 : 0.7)
  const bh = Math.min(a.h * 0.8, bw / 1.2)
  for (let d = -2; d <= 2; d += 1) {
    const pos = d - fr
    const s = Math.max(0.4, 1 - Math.abs(pos) * 0.32)
    const x = e.W / 2 + pos * bw * 0.72 - (bw * s) / 2
    const y = a.y + a.h * 0.45 - (bh * s) / 2
    card(e, pick(m, c + d), { x, y, w: bw * s, h: bh * s }, { alpha: w * (1 - Math.min(1, Math.abs(pos) * 0.38)), zoom: 1.03 })
  }
})
many('g15', '瀑布流（两三列高低不一的卡片慢慢往上流）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  sc.bg()
  if (w < 0.999) sc.host(sc.rest, { alpha: 1 - w })
  const cols = e.land ? 4 : 2
  const g = G(e)
  const cw = (e.W - M(e) * 2 - g * (cols - 1)) / cols
  let k = 0
  for (let c = 0; c < cols; c += 1) {
    const speed = e.S * (0.04 + e.energy * 0.05) * (c % 2 ? 1.2 : 1)
    let y = -((m.age * speed) % (e.H * 0.8)) + (c % 2 ? -cw * 0.4 : 0) + (1 - w) * e.H * 0.3
    while (y < e.H) {
      const h = cw * (0.8 + hash(k * 3.3) * 0.7)
      card(e, pick(m, k), { x: M(e) + c * (cw + g), y, w: cw, h }, { alpha: w, zoom: 1.03 })
      y += h + g
      k += 1
    }
  }
})
many('g16', '横排聚焦（一排卡片，轮到的那张放大）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  sc.bg()
  if (w < 0.999) sc.host(sc.rest, { alpha: 1 - w })
  const n = clamp(m.picts.length, 2, 5)
  const a = mArea(e)
  const lit = Math.floor(m.age / Math.max(0.8, m.life / n)) % n
  const ws = Array.from({ length: n }, (_, i) => (i === lit ? 2.2 : 1))
  const total = ws.reduce((x, y) => x + y, 0)
  const g = G(e)
  let x = a.x
  const h = e.land ? a.h * 0.7 : a.h * 0.45
  for (let i = 0; i < n; i += 1) {
    const bw = ((a.w - g * (n - 1)) * (ws[i] as number)) / total
    card(e, pick(m, i), { x, y: a.y + (a.h - h) / 2, w: bw, h }, { alpha: w, zoom: 1.03 })
    x += bw + g
    if (i === lit) bar(e.ctx, x - bw - g, a.y + (a.h + h) / 2 + g, bw, e.S * 0.006, e.pal.accent, false)
  }
})
many('g17', '竖向滚动（一列卡片一直往上滚，像刷信息流）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  sc.bg()
  if (w < 0.999) sc.host(sc.rest, { alpha: 1 - w })
  const cw = e.land ? e.W * 0.36 : e.W - M(e) * 2
  const ch = cw / 1.5
  const g = G(e)
  const span = (ch + g) * Math.max(3, m.picts.length)
  const off = (m.age * e.S * (0.06 + e.energy * 0.06)) % span
  for (let i = -1; i < Math.ceil(e.H / (ch + g)) + 2; i += 1) card(e, pick(m, i), { x: (e.W - cw) / 2, y: i * (ch + g) - off + (1 - w) * e.H, w: cw, h: ch }, { alpha: w, zoom: 1.03 })
})
many('g18', '对比滑块（两张叠在一起，中间一道分界左右来回扫）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  sc.bg()
  if (w < 0.999) sc.host(sc.rest, { alpha: 1 - w })
  const b = fitIn(mArea(e), arOf(pick(m, 0)))
  const split = 0.5 + Math.sin(m.age * 1.1) * 0.32
  e.ctx.save()
  e.ctx.globalAlpha = w
  soft(e.ctx, e.S * 0.04, 0.2, e.S * 0.01, () => fillRR(e.ctx, b, R(e), e.pal.bg2))
  coverPict(e.ctx, pick(m, 0), b, { r: R(e) })
  e.ctx.save()
  rrPath(e.ctx, b.x, b.y, b.w, b.h, R(e))
  e.ctx.clip()
  e.ctx.beginPath()
  e.ctx.rect(b.x + b.w * split, b.y, b.w * (1 - split), b.h)
  e.ctx.clip()
  coverPict(e.ctx, pick(m, 1), b)
  e.ctx.restore()
  bar(e.ctx, b.x + b.w * split - e.S * 0.003, b.y, e.S * 0.006, b.h, e.pal.light, false)
  circle(e.ctx, b.x + b.w * split, b.y + b.h / 2, e.S * 0.025, e.pal.light)
  e.ctx.restore()
})
many('g19', '中心环绕（中间一张大，四周几张小的围着）', (sc, m) => {
  const { e } = sc
  const a = mArea(e)
  const g = G(e)
  const c = scaleAround(a, 0.52)
  const sw = (a.w - c.w) / 2 - g
  const sh = (a.h - c.h) / 2 - g
  const boxes = [
    c,
    { x: a.x, y: a.y, w: sw + c.w * 0.3, h: sh },
    { x: c.x + c.w * 0.7 + g, y: a.y, w: a.x + a.w - (c.x + c.w * 0.7 + g), h: sh },
    { x: a.x, y: c.y + c.h + g, w: sw + c.w * 0.3, h: sh },
    { x: c.x + c.w * 0.7 + g, y: c.y + c.h + g, w: a.x + a.w - (c.x + c.w * 0.7 + g), h: sh }
  ]
  cells(sc, m, boxes, { stagger: 0.1 })
})
many('g20', '翻页（一张卡定时横向翻过去换下一张）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  sc.bg()
  if (w < 0.999) sc.host(sc.rest, { alpha: 1 - w })
  const n = Math.max(2, m.picts.length)
  const per = Math.max(1, m.life / n)
  const i = Math.floor(m.age / per)
  const f = clamp01(((m.age % per) - (per - 0.5)) / 0.5)
  const b = fitIn(scaleAround(mArea(e), 0.9), arOf(pick(m, i)))
  const sx = Math.abs(Math.cos(f * Math.PI))
  const showNext = f > 0.5
  e.ctx.save()
  e.ctx.translate(b.x + b.w / 2, 0)
  e.ctx.scale(Math.max(0.02, sx), 1)
  e.ctx.translate(-(b.x + b.w / 2), 0)
  card(e, pick(m, showNext ? i + 1 : i), { ...b, y: b.y + (1 - w) * e.S * 0.06 }, { alpha: w, zoom: 1.03 })
  e.ctx.restore()
})
many('g21', 'L 形（一张大占左上，其余沿右边和下边排）', (sc, m) => {
  const { e } = sc
  const a = mArea(e)
  const g = G(e)
  const bw = a.w * 0.64
  const bh = a.h * 0.64
  const boxes = [
    { x: a.x, y: a.y, w: bw, h: bh },
    { x: a.x + bw + g, y: a.y, w: a.w - bw - g, h: bh / 2 - g / 2 },
    { x: a.x + bw + g, y: a.y + bh / 2 + g / 2, w: a.w - bw - g, h: bh / 2 - g / 2 },
    { x: a.x, y: a.y + bh + g, w: bw / 2 - g / 2, h: a.h - bh - g },
    { x: a.x + bw / 2 + g / 2, y: a.y + bh + g, w: bw / 2 - g / 2, h: a.h - bh - g },
    { x: a.x + bw + g, y: a.y + bh + g, w: a.w - bw - g, h: a.h - bh - g }
  ]
  cells(sc, m, boxes, { stagger: 0.1 })
})
many('g22', '连续叠化（几张在同一张卡里慢慢互相溶过去）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  sc.bg()
  if (w < 0.999) sc.host(sc.rest, { alpha: 1 - w })
  const b = fitIn(scaleAround(mArea(e), 0.94), arOf(pick(m, 0)))
  const n = Math.max(2, m.picts.length)
  const per = 1.4
  const i = Math.floor(m.age / per)
  const f = easeInOut((m.age % per) / per)
  card(e, pick(m, i), b, { alpha: w, zoom: 1.04 })
  e.ctx.save()
  e.ctx.globalAlpha = w * f
  coverPict(e.ctx, pick(m, (i + 1) % n), b, { r: R(e), zoom: 1.04 })
  e.ctx.restore()
})
many('g23', '不等分拼贴（五格大小不一的拼贴版）', (sc, m) => {
  const { e } = sc
  const a = mArea(e)
  const g = G(e)
  const boxes = e.land
    ? [
      { x: a.x, y: a.y, w: a.w * 0.4, h: a.h },
      { x: a.x + a.w * 0.4 + g, y: a.y, w: a.w * 0.35 - g, h: a.h * 0.55 },
      { x: a.x + a.w * 0.75 + g, y: a.y, w: a.w * 0.25 - g, h: a.h * 0.55 },
      { x: a.x + a.w * 0.4 + g, y: a.y + a.h * 0.55 + g, w: a.w * 0.25 - g, h: a.h * 0.45 - g },
      { x: a.x + a.w * 0.65 + g, y: a.y + a.h * 0.55 + g, w: a.w * 0.35 - g, h: a.h * 0.45 - g }
    ]
    : [
      { x: a.x, y: a.y, w: a.w, h: a.h * 0.38 },
      { x: a.x, y: a.y + a.h * 0.38 + g, w: a.w * 0.55 - g / 2, h: a.h * 0.32 - g },
      { x: a.x + a.w * 0.55 + g / 2, y: a.y + a.h * 0.38 + g, w: a.w * 0.45 - g / 2, h: a.h * 0.32 - g },
      { x: a.x, y: a.y + a.h * 0.7 + g, w: a.w * 0.4 - g / 2, h: a.h * 0.3 - g },
      { x: a.x + a.w * 0.4 + g / 2, y: a.y + a.h * 0.7 + g, w: a.w * 0.6 - g / 2, h: a.h * 0.3 - g }
    ]
  cells(sc, m, boxes, { stagger: 0.1 })
})
many('g24', '主图 + 缩略条（上面一张大图，下面一排缩略图，轮到的亮）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  const a = mArea(e)
  const g = G(e)
  const n = clamp(m.picts.length, 2, 6)
  const per = Math.max(0.8, m.life / n)
  const lit = Math.min(n - 1, Math.floor(m.age / per))
  const th = e.land ? a.h * 0.2 : a.h * 0.16
  const big = { x: a.x, y: a.y, w: a.w, h: a.h - th - g }
  cells(sc, m, [], {})
  card(e, pick(m, lit), big, { alpha: w, zoom: 1.03 + 0.05 * ((m.age % per) / per) })
  splitN({ x: a.x, y: a.y + a.h - th, w: a.w, h: th }, n, g * 0.6, 'row').forEach((b, i) => {
    card(e, pick(m, i), b, { alpha: w * (i === lit ? 1 : 0.5), r: R(e) * 0.6, shadow: 0.1 })
    if (i === lit) bar(e.ctx, b.x, b.y + b.h + g * 0.35, b.w, e.S * 0.005, e.pal.accent, false)
  })
})
many('g25', '阶梯错位（几张卡沿对角线一级级错开排，都是正的）', (sc, m) => {
  const { e } = sc
  const a = mArea(e)
  const n = clamp(m.picts.length, 2, 4)
  const bw = a.w * (e.land ? 0.42 : 0.7)
  const bh = Math.min(a.h * 0.42, bw / 1.4)
  const dx = (a.w - bw) / Math.max(1, n - 1)
  const dy = (a.h - bh) / Math.max(1, n - 1)
  cells(sc, m, Array.from({ length: n }, (_, i) => ({ x: a.x + i * dx, y: a.y + i * dy, w: bw, h: bh })), { stagger: 0.22, from: (b) => ({ ...b, x: b.x - e.S * 0.08, y: b.y - e.S * 0.08 }) })
})
many('g26', '依次弹出（网格里一张一张弹出来）', (sc, m) => {
  const { e } = sc
  const a = mArea(e)
  const n = clamp(m.picts.length, 2, 6)
  const cols = n <= 2 ? (e.land ? 2 : 1) : n <= 4 ? 2 : e.land ? 3 : 2
  const rows = Math.ceil(n / cols)
  cells(sc, m, grid(a, cols, rows, G(e)).slice(0, n), { stagger: 0.32, from: (b) => scaleAround(b, 0.2) })
})
many('g27', '竖条依次换（整屏分成几条竖条，每条依次露出一张）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  sc.host(sc.rest)
  const n = clamp(m.picts.length, 2, 5)
  const sw = e.W / n
  for (let i = 0; i < n; i += 1) {
    const kk = easeInOut(clamp01(w * (1 + n * 0.25) - i * 0.25))
    e.ctx.save()
    e.ctx.beginPath()
    e.ctx.rect(i * sw, 0, sw, e.H * kk)
    e.ctx.clip()
    coverPict(e.ctx, pick(m, i), { x: i * sw, y: 0, w: sw, h: e.H }, { zoom: 1.03 + 0.05 * clamp01(m.age / m.life) })
    e.ctx.restore()
    if (i) bar(e.ctx, i * sw - e.S * 0.003, 0, e.S * 0.006, e.H * kk, e.pal.light, false)
  }
})
many('g28', '三条横幅（三张等宽横幅上下排，错开滑进）', (sc, m) => {
  const { e } = sc
  const a = mArea(e)
  const bh = Math.min(a.h / 3 - G(e), a.w / 2.4)
  const top = a.y + (a.h - (bh * 3 + G(e) * 2)) / 2
  cells(sc, m, [0, 1, 2].map((i) => ({ x: a.x, y: top + i * (bh + G(e)), w: a.w, h: bh })), { stagger: 0.2, from: (b, i) => ({ ...b, x: i % 2 ? b.x + e.W : b.x - e.W }) })
})
many('g29', '主图 + 右列（左边一张主图，右边一列小图）', (sc, m) => {
  const { e } = sc
  const a = mArea(e)
  const g = G(e)
  const n = clamp(m.picts.length - 1, 2, 4)
  const boxes = e.land
    ? [{ x: a.x, y: a.y, w: a.w * 0.72, h: a.h }, ...splitN({ x: a.x + a.w * 0.72 + g, y: a.y, w: a.w * 0.28 - g, h: a.h }, n, g, 'col')]
    : [{ x: a.x, y: a.y, w: a.w * 0.66, h: a.h }, ...splitN({ x: a.x + a.w * 0.66 + g, y: a.y, w: a.w * 0.34 - g, h: a.h }, n, g, 'col')]
  cells(sc, m, boxes)
})
many('g30', '三个圆窗（三张图装进一排圆窗）', (sc, m) => {
  const { e } = sc
  const a = mArea(e)
  const n = 3
  // 横屏一排三个；竖屏竖着一列三个（圆才够大）
  const r = e.land ? Math.min(a.w / n / 2 - G(e), a.h * 0.32) : Math.min(a.w * 0.3, a.h / n / 2 - G(e))
  const w = wOf(m)
  sc.bg()
  if (w < 0.999) sc.host(sc.rest, { alpha: 1 - w })
  for (let i = 0; i < n; i += 1) {
    const kk = easeOut(clamp01(m.k * 1.8 - i * 0.3)) * (1 - easeInOut(m.o))
    const x = e.land ? a.x + (a.w / n) * (i + 0.5) : a.x + a.w / 2
    const y = e.land ? a.y + a.h * 0.45 : a.y + (a.h / n) * (i + 0.5)
    const rr = r * kk
    soft(e.ctx, e.S * 0.04, 0.2 * kk, e.S * 0.01, () => circle(e.ctx, x, y, rr, e.pal.bg2))
    coverPict(e.ctx, pick(m, i), { x: x - rr, y: y - rr, w: rr * 2, h: rr * 2 }, { r: rr, zoom: 1.04 })
  }
})
many('g31', '人也是一格（网格里口播占一格，其他格放素材）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  const a = mArea(e)
  const cols = 2
  const rows = e.land ? 2 : 3
  const boxes = grid(a, cols, rows, G(e))
  sc.bg()
  const hostCell = boxes[0] as Box
  sc.host(lerpBox(sc.rest, hostCell, w), { r: R(e) * w })
  boxes.slice(1).forEach((b, i) => {
    const kk = easeInOut(clamp01(m.k * 1.6 - i * 0.12)) * (1 - easeInOut(m.o))
    card(e, pick(m, i), lerpBox(scaleAround(b, 0.85), b, kk), { alpha: Math.min(1, kk * 2), zoom: 1.03 })
  })
})
many('g32', '两图 + 人（上面两张素材并排，下面口播）', (sc, m) => {
  const { e } = sc
  const w = wOf(m)
  const a = area(e, 0, subRoom(e))
  const g = G(e)
  const topH = e.land ? a.h : a.h * 0.42
  const tb = e.land ? { x: a.x, y: a.y, w: a.w * 0.58, h: a.h } : { x: a.x, y: a.y, w: a.w, h: topH }
  const hb = e.land ? { x: a.x + a.w * 0.58 + g, y: a.y, w: a.w * 0.42 - g, h: a.h } : { x: a.x, y: a.y + topH + g, w: a.w, h: a.h - topH - g }
  sc.bg()
  sc.host(lerpBox(sc.rest, hb, w), { r: R(e) * w })
  splitN(tb, 2, g, e.land ? 'col' : 'row').forEach((b, i) => {
    const kk = easeInOut(clamp01(m.k * 1.4 - i * 0.2)) * (1 - easeInOut(m.o))
    card(e, pick(m, i), lerpBox({ ...b, y: b.y - b.h }, b, kk), { alpha: Math.min(1, kk * 2), zoom: 1.03 })
  })
})

export const MAT_DESIGNS: readonly MatDesign[] = S1
export const MULTI_DESIGNS: readonly MatDesign[] = SM
const BY_ID = new Map([...S1, ...SM].map((d) => [d.id, d]))
export const matDesign = (id: string): MatDesign | undefined => BY_ID.get(id)
