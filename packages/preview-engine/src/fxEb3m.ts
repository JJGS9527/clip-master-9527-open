/**
 * 视频效果「多层版式」第十三批：第十六种剪辑风格「涂鸦房间」（fx-eb3-doodle）。
 *
 * 照一张参考图提炼：真实房间的背景被画成一幅手绘水粉涂鸦 —— 粉色平涂的墙、蓝沙发、黄抱枕、绿植物，
 * 每个东西都是平涂的高饱和色块，外面一圈粗的、歪歪扭扭的红 / 蓝笔刷描边；人是真人，坐在画里讲话。
 * 头顶上方的墙上出现粗粗的蓝色涂鸦大字（带一层粉色错位阴影），像画在墙上的。
 *
 * 做法（不是滤镜，是每隔几帧把背景重新「画」一张）：
 * - 加在「matte_layer」抠好的人像层上；引擎把下面那层原画交给效果（__orig），原画不再单独画；
 * - 背景每 every 帧画一张（定格动画：中间几帧停在同一张上，下一张色块边和笔触都换一点 = 涂鸦在「沸腾」）：
 *   原画缩小 → 人那块按四周补色 → 颜色聚类 → 换成调色板里的鲜艳颜色、去碎块 → 平涂 + 抖动的粗笔刷描边 + 颜料纹理（见 fxEb3mPaint.ts）；
 * - 重点词、素材在人身后、头顶往上那块墙上出现，人压在它们前面；
 *   入场有多种（从头后面升起 / 弹出 / 掉下来 / 从旁边滑进 / 一笔一笔写出来 / 转进来 / 涂抹刷出来），
 *   排列有多种（正中 / 一排 / 头顶弧形 / 台阶 / 头两边 / 散落）；字和素材框也跟着背景一起「沸腾」。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { drawInfoCard, infoCardAspect, isInfoCard } from './fxEb3Cards'
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { previewLog } from './previewLog'
import { easeBack, easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { doodleBackground } from './fxEb3mPaint'
import { B, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, hash, isMatted, matteHead, pictOf, sec, setFont, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

const PALETTE = '#f4b9b4,#2f62d6,#f5c623,#e8443a,#3c9f6e,#f07c2c,#8fd0ee,#b0643c'

export const DOODLE_ENTERS: Array<[string, string]> = [
  ['auto', '自动（一张一种，轮着换）'],
  ['rise', '从头后面升起来'],
  ['pop', '回弹弹出'],
  ['drop', '从上面掉下来（落地弹一下）'],
  ['slide', '从旁边滑进来（左右交替）'],
  ['write', '一笔一笔写出来（素材：边框先画一圈再出画面）'],
  ['spin', '转着进来'],
  ['wipe', '涂抹刷出来（一道笔刷从左往右刷开）']
]

export const DOODLE_LAYOUTS: Array<[string, string]> = [
  ['auto', '自动（一组一种，轮着换）'],
  ['center', '正中一块（一组里新的替掉旧的）'],
  ['row', '一排（并排）'],
  ['arc', '头顶一道弧（中间高、两边低，歪着）'],
  ['stair', '台阶（从左上往右下一阶阶）'],
  ['sides', '头两边（左右分开往下排）'],
  ['scatter', '散落（随手贴在墙上，各歪一点）']
]

export const EB3M_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-doodle',
    name: '涂鸦房间（整片：背景每隔几帧重画成手绘水粉涂鸦，人是真人；重点词 / 素材在人身后、头顶上方出现，入场和排列有多种。加在抠好的人像层上）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      B('sink', '东西从头后面冒出来时人往下沉一截腾地方（头顶上方空间不够时）', 'anim', true),
      R('every', '背景隔几帧重画一张（定格动画的节奏，越大越「一顿一顿」）', 'anim', 1, 8, 1, 3),
      R('detail', '画得多细（低分辨率长边，越大色块越碎）', 'look', 120, 400, 1, 220),
      T('palette', '调色板（逗号分隔；背景有颜色的地方换成里面最近的一个）', PALETTE),
      T('wall', '墙色：背景里亮的灰白处（墙、天花板）都涂成它', '#f4b9b4'),
      T('mid', '中间灰处涂成的颜色', '#9fd3f0'),
      T('dark', '暗处涂成的颜色', '#26305c'),
      R('light', '多亮算墙（灰白处亮度高于它涂墙色）', 'look', 0.3, 0.9, 0.01, 0.58),
      R('shadow', '多暗算暗处（亮度低于它涂暗色）', 'look', 0.05, 0.5, 0.01, 0.26),
      T('ink', '描边颜色', '#e0302a'),
      T('ink2', '描边第二色（红色块上用它）', '#2c5fd6'),
      R('line', '描边粗细（× 短边）', 'look', 0, 0.02, 0.0005, 0.0065),
      R('lineArt', '墙上的线稿（亮处的镜框 / 墙板 / 灯画成细线，0 = 不画）', 'look', 0, 2, 0.01, 1),
      R('wobble', '手抖 / 沸腾幅度', 'look', 0, 1.5, 0.01, 0.9),
      R('texture', '颜料纹理', 'look', 0, 0.4, 0.01, 0.12),
      T('words', '重点词（「秒[@入场][#排列] 文字」用 | 分隔，/ 换行；字前面加 % = 大数字卡、> = 清单卡、" = 金句卡、= = 对比卡，画在手绘白纸上）', ''),
      Sel('enter', '入场方式（单张没写 @入场 时用）', 'anim', 'auto', DOODLE_ENTERS),
      Sel('layout', '排列（一组没写 #排列 时用）', 'anim', 'auto', DOODLE_LAYOUTS),
      T('enters', '素材各自的入场（逗号分隔，按素材出现的先后）', ''),
      T('layouts', '各组的排列（逗号分隔，按组的先后；空着的跟上面）', ''),
      T('wordColor', '涂鸦字颜色', '#2f5fd0'),
      T('shade', '涂鸦字的错位阴影色', '#f08f9c'),
      R('wordSize', '涂鸦字大小', 'look', 0.5, 1.6, 0.01, 1),
      R('top', '头顶上方那块的上沿（占画面高）', 'transform', 0.02, 0.3, 0.005, 0.07),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（在人身后、头顶上方出现，按素材起点）`)),
      sec(R('gap', '间隔多近的几张算一组（一起排）', 'anim', 0.2, 4, 0.01, 1.2)),
      sec(R('hold', '一组最后一张出来后停多久', 'anim', 0.6, 8, 0.01, 2.6)),
      sec(R('inSec', '入场用时', 'anim', 0.15, 1.5, 0.01, 0.55))
    ]
  }
]

export const EB3M_IDS: ReadonlySet<string> = new Set(EB3M_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }

const ENTER_KEYS = DOODLE_ENTERS.map(([k]) => k).filter((k) => k !== 'auto')
const LAYOUT_KEYS = DOODLE_LAYOUTS.map(([k]) => k).filter((k) => k !== 'auto')
const ENTER_CYCLE = ['rise', 'write', 'pop', 'wipe', 'drop', 'spin', 'slide']
const LAYOUT_CYCLE = ['center', 'arc', 'stair', 'row', 'sides', 'scatter']

const warned = new Set<string>()
function warnOnce(key: string, msg: string): void {
  if (warned.has(key)) return
  warned.add(key)
  previewLog.warnOnce(key, 'effects', msg)
}

// ── 出场表 ──────────────────────────────────────────────────────────

type Show = { t: number; text: string; pict: Pict | null; enter: string; layout: string; group: number; slot: number; side: number }
type Group = { start: number; end: number; layout: string; items: Show[] }

function groupsOf(v: MotionValues, tools: Tools): Group[] {
  type Raw = { t: number; text: string; pict: Pict | null; enter: string; layout: string; mat: boolean }
  const raw: Raw[] = []
  const at = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const pictK = (k: number): Pict | null => pictOf(tools.image(wstr(v, k ? `img${k + 1}` : 'img', '')) ?? null)
  at.forEach((x, k) => {
    const p = pictK(k)
    if (Number.isFinite(x) && p) raw.push({ t: x, text: '', pict: p, enter: '', layout: '', mat: true })
  })
  if (!at.some((x) => Number.isFinite(x))) {
    const p = pictK(0)
    if (p) raw.push({ t: 0, text: '', pict: p, enter: '', layout: '', mat: true })
  }
  for (const part of wstr(v, 'words', '').split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)((?:[@#][a-z]+)*)\s+(.+)$/i)
    if (!m) continue
    const e = m[2].match(/@([a-z]+)/i)
    const l = m[2].match(/#([a-z]+)/i)
    raw.push({ t: parseFloat(m[1]), text: m[3].trim(), pict: null, enter: (e?.[1] ?? '').toLowerCase(), layout: (l?.[1] ?? '').toLowerCase(), mat: false })
  }
  raw.sort((a, b) => a.t - b.t)
  const enters = wstr(v, 'enters', '').split(',').map((s) => s.trim().toLowerCase())
  let mi = 0
  for (const r of raw) if (r.mat) r.enter = enters[mi++] ?? ''
  const baseEnter = wstr(v, 'enter', 'auto').toLowerCase()
  const baseLayout = wstr(v, 'layout', 'auto').toLowerCase()
  const layouts = wstr(v, 'layouts', '').split(',').map((s) => s.trim().toLowerCase())
  const gap = clamp(wnum(v, 'gap', 1.2), 0.1, 6)
  const hold = clamp(wnum(v, 'hold', 2.6), 0.3, 12)
  const groups: Group[] = []
  raw.forEach((r, i) => {
    const prev = raw[i - 1]
    if (!prev || r.t - prev.t > gap || groups[groups.length - 1].items.length >= 4) groups.push({ start: r.t, end: 0, layout: '', items: [] })
    const g = groups[groups.length - 1]
    const enter = ENTER_KEYS.includes(r.enter) ? r.enter : ENTER_KEYS.includes(baseEnter) ? baseEnter : ENTER_CYCLE[i % ENTER_CYCLE.length]
    if (!g.layout && LAYOUT_KEYS.includes(r.layout)) g.layout = r.layout
    g.items.push({ t: r.t, text: r.text, pict: r.pict, enter, layout: '', group: groups.length - 1, slot: g.items.length, side: i % 2 ? 1 : -1 })
  })
  groups.forEach((g, gi) => {
    const own = layouts[gi]
    if (!g.layout) g.layout = LAYOUT_KEYS.includes(own) ? own : LAYOUT_KEYS.includes(baseLayout) ? baseLayout : LAYOUT_CYCLE[gi % LAYOUT_CYCLE.length]
    // 一张的组排「正中」以外的版式没意义：一排 / 弧 / 两边只有一张就是正中
    if (g.items.length === 1 && g.layout !== 'scatter' && g.layout !== 'stair') g.layout = 'center'
    const last = g.items[g.items.length - 1].t
    const next = groups[gi + 1]
    g.end = next ? Math.min(last + hold, next.start) : last + hold
    for (const s of g.items) s.layout = g.layout
  })
  return groups
}

// ── 排列：头顶上方那块里的位置 ───────────────────────────────────────

type Slot = { cx: number; cy: number; w: number; h: number; rot: number }

function slotsOf(layout: string, n: number, zone: Box, head: { cx: number; top: number; hw: number }, S: number, seed: number): Slot[] {
  const out: Slot[] = []
  const { x, y, w, h } = zone
  if (layout === 'center' || n <= 0) {
    for (let i = 0; i < Math.max(1, n); i += 1) out.push({ cx: clamp(head.cx, x + w * 0.35, x + w * 0.65), cy: y + h * 0.5, w: w * 0.86, h: h * 0.9, rot: 0 })
    return out
  }
  if (layout === 'row') {
    const cw = w / n
    for (let i = 0; i < n; i += 1) out.push({ cx: x + cw * (i + 0.5), cy: y + h * 0.5, w: cw * 0.92, h: h * 0.88, rot: 0 })
    return out
  }
  if (layout === 'arc') {
    // 圆心在头上，弧从左到右：中间那张最高、两边往下歪
    const R0 = Math.max(w * 0.42, h * 0.9)
    const cy0 = y + h * 0.35 + R0
    const span = n === 2 ? 0.5 : n === 3 ? 0.85 : 1.1
    const cw = Math.min((w / n) * 1.05, h * 1.3)
    for (let i = 0; i < n; i += 1) {
      const a = (n === 1 ? 0 : i / (n - 1) - 0.5) * span
      out.push({ cx: clamp(head.cx, x + w * 0.4, x + w * 0.6) + Math.sin(a) * R0, cy: cy0 - Math.cos(a) * R0, w: cw * 0.92, h: h * 0.55, rot: a * 0.6 })
    }
    return out
  }
  if (layout === 'stair') {
    const cw = w * (n === 1 ? 0.6 : 0.62)
    const ch = h / Math.max(1, n) * 1.15
    for (let i = 0; i < n; i += 1) {
      const k = n === 1 ? 0.5 : i / (n - 1)
      out.push({ cx: x + cw / 2 + (w - cw) * k, cy: y + ch / 2 + (h - ch) * k, w: cw, h: ch * 0.92, rot: -0.05 })
    }
    return out
  }
  if (layout === 'sides') {
    // 头两边：左一个右一个往下排，中间让出头的宽度
    const lane = Math.max(w * 0.36, Math.min(w * 0.45, (w - head.hw * 1.3) / 2))
    const rows = Math.ceil(n / 2)
    const rh = h / rows
    for (let i = 0; i < n; i += 1) {
      const left = i % 2 === 0
      const r = Math.floor(i / 2)
      out.push({ cx: left ? x + lane / 2 : x + w - lane / 2, cy: y + rh * (r + 0.5) + h * 0.08, w: lane * 0.94, h: rh * 0.86, rot: left ? -0.06 : 0.06 })
    }
    return out
  }
  // scatter：2×2 的格子里各放一张，偏一点、歪一点
  const cells = [
    [0.27, 0.32],
    [0.73, 0.4],
    [0.32, 0.78],
    [0.7, 0.82]
  ]
  const order = n === 1 ? [0] : n === 2 ? [0, 1] : [0, 1, 2, 3]
  for (let i = 0; i < n; i += 1) {
    const [u, q] = cells[order[i] ?? i]
    const jx = (hash(seed * 3.1 + i * 7.7) - 0.5) * w * 0.06
    const jy = (hash(seed * 5.3 + i * 2.9) - 0.5) * h * 0.06
    out.push({ cx: x + w * (n === 1 ? 0.5 : u) + jx, cy: y + h * (n <= 2 ? 0.5 : q) + jy, w: w * (n === 1 ? 0.7 : 0.46), h: h * (n <= 2 ? 0.8 : 0.44), rot: (hash(seed * 1.7 + i * 4.3) - 0.5) * 0.3 })
  }
  void S
  return out
}

// ── 涂鸦字 / 涂鸦相框 ────────────────────────────────────────────────

/** 抖一点的矩形（相框）：每条边分几段，按这一张的种子抖 */
function wobblyRect(x: number, y: number, w: number, h: number, amp: number, seed: number): Path2D {
  const p = new Path2D()
  const steps = 6
  const j = (i: number, e: number): number => (hash(seed * 1.9 + i * 3.7 + e * 11.3) - 0.5) * 2 * amp
  p.moveTo(x + j(0, 0), y + j(0, 1))
  for (let i = 1; i <= steps; i += 1) p.lineTo(x + (w * i) / steps + j(i, 2), y + j(i, 3))
  for (let i = 1; i <= steps; i += 1) p.lineTo(x + w + j(i, 4), y + (h * i) / steps + j(i, 5))
  for (let i = 1; i <= steps; i += 1) p.lineTo(x + w - (w * i) / steps + j(i, 6), y + h + j(i, 7))
  for (let i = 1; i < steps; i += 1) p.lineTo(x + j(i, 8), y + h - (h * i) / steps + j(i, 9))
  p.closePath()
  return p
}

type Look = { word: string; shade: string; ink: string; ink2: string; size: number; boil: number; wob: number }

/** 字的尺寸：按 slot 放得下的最大字号（多行用 / 分） */
function wordMetrics(ctx: Ctx, text: string, slot: Slot, S: number, look: Look): { lines: string[]; size: number; w: number; h: number } {
  const lines = text.split('/').map((s) => s.trim()).filter(Boolean)
  let size = Math.min(S * 0.17 * look.size, (slot.h / Math.max(1, lines.length)) * 0.82)
  setFont(ctx, size, { family: 'sans', weight: 900 })
  const wide = Math.max(1, ...lines.map((l) => ctx.measureText(l).width))
  if (wide > slot.w * 0.94) size *= (slot.w * 0.94) / wide
  setFont(ctx, size, { family: 'sans', weight: 900 })
  return { lines, size, w: Math.max(1, ...lines.map((l) => ctx.measureText(l).width)), h: lines.length * size * 1.05 }
}

/** 涂鸦大字：粉色错位阴影 + 蓝色粗字，每个字随这一张的种子抖一点；reveal = 写出来的比例（0..1，按字） */
function drawWords(ctx: Ctx, text: string, slot: Slot, S: number, look: Look, reveal: number): void {
  if (isInfoCard(text)) {
    // 第二批：信息卡画在一张手绘抖边的白纸上（墨线框 + 粉色错位影子），内容用涂鸦的蓝 / 粉
    const w = Math.min(slot.w, S * 0.8)
    const h = Math.min(slot.h, w * infoCardAspect(text))
    const sc = 0.4 + 0.6 * easeBack(clamp01(reveal * 1.6), 1.6)
    ctx.save()
    ctx.scale(sc, sc)
    ctx.globalAlpha *= clamp01(reveal * 4)
    ctx.rotate((hash(look.boil * 7.1) - 0.5) * 0.06 * look.wob)
    const sheet = wobblyRect(-w / 2, -h / 2, w, h, S * 0.006 * look.wob, Math.floor(look.boil) + 3)
    ctx.save()
    ctx.translate(S * 0.012, S * 0.014)
    ctx.fillStyle = look.shade
    ctx.fill(sheet)
    ctx.restore()
    ctx.fillStyle = '#fffdf8'
    ctx.fill(sheet)
    ctx.lineWidth = Math.max(2, S * 0.005)
    ctx.strokeStyle = look.ink
    ctx.stroke(sheet)
    drawInfoCard(ctx, text, w * 0.92, h * 0.9, S, { fg: look.word, accent: look.shade, onAccent: '#ffffff', family: 'sans' }, clamp01(reveal))
    ctx.restore()
    return
  }
  const { lines, size } = wordMetrics(ctx, text, slot, S, look)
  setFont(ctx, size, { family: 'sans', weight: 900 })
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  const all = lines.reduce((s, l) => s + Array.from(l).length, 0)
  let k = 0
  const shown = reveal * all
  lines.forEach((line, li) => {
    const chars = Array.from(line)
    const lw = ctx.measureText(line).width
    let x = -lw / 2
    const y = (li - (lines.length - 1) / 2) * size * 1.05
    for (const ch of chars) {
      const cw = ctx.measureText(ch).width
      const vis = clamp01(shown - k)
      k += 1
      if (vis > 0.01) {
        const s = look.boil * 31.7 + k * 5.3
        const dx = (hash(s) - 0.5) * size * 0.04 * look.wob
        const dy = (hash(s + 1.1) - 0.5) * size * 0.05 * look.wob
        const rot = (hash(s + 2.3) - 0.5) * 0.09 * look.wob
        ctx.save()
        ctx.translate(x + cw / 2 + dx, y + dy)
        ctx.rotate(rot)
        const sc = 0.4 + 0.6 * easeBack(vis, 1.6)
        ctx.scale(sc, sc)
        ctx.globalAlpha *= clamp01(vis * 3)
        ctx.fillStyle = look.shade
        ctx.fillText(ch, -cw / 2 + size * 0.06, size * 0.07)
        ctx.fillStyle = look.word
        ctx.fillText(ch, -cw / 2, 0)
        ctx.restore()
      }
      x += cw
    }
  })
}

/** 涂鸦相框里的素材：黄色粗框 + 红色抖动描边；frameK = 描边画了几成（write 入场），picK = 画面出来几成 */
function drawPicture(ctx: Ctx, p: Pict, slot: Slot, S: number, look: Look, frameK: number, picK: number): void {
  const ar = clamp(p.iw / p.ih, 0.6, 1.9)
  let w = slot.w * 0.92
  let h = w / ar
  if (h > slot.h * 0.94) {
    h = slot.h * 0.94
    w = h * ar
  }
  const bw = Math.max(3, S * 0.014)
  const amp = S * 0.003 * look.wob
  const outer = wobblyRect(-w / 2 - bw, -h / 2 - bw, w + bw * 2, h + bw * 2, amp, look.boil)
  if (frameK > 0.01) {
    ctx.save()
    ctx.globalAlpha *= clamp01(frameK * 2)
    ctx.fillStyle = '#f5c623'
    ctx.fill(outer)
    ctx.restore()
  }
  if (picK > 0.01) {
    ctx.save()
    ctx.clip(wobblyRect(-w / 2, -h / 2, w, h, amp * 0.6, look.boil + 0.5))
    ctx.globalAlpha *= picK
    const sc = Math.max(w / p.iw, h / p.ih)
    ctx.drawImage(p.img, -p.iw * sc * 0.5, -p.ih * sc * 0.5, p.iw * sc, p.ih * sc)
    ctx.restore()
  }
  if (frameK > 0.01) {
    ctx.save()
    ctx.strokeStyle = look.ink
    ctx.lineWidth = Math.max(2, S * 0.006)
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    if (frameK < 1) {
      // 一笔画一圈：按周长截断
      const per = 2 * (w + h + bw * 4)
      ctx.setLineDash([per * frameK, per])
    }
    ctx.stroke(outer)
    ctx.restore()
  }
}

/** 一张的大小（按 slot 实际要画多大）：给入场算位移用 */
function sizeOf(ctx: Ctx, s: Show, slot: Slot, S: number, look: Look): { w: number; h: number } {
  if (s.pict) {
    const ar = clamp(s.pict.iw / s.pict.ih, 0.6, 1.9)
    let w = slot.w * 0.92
    let h = w / ar
    if (h > slot.h * 0.94) {
      h = slot.h * 0.94
      w = h * ar
    }
    return { w, h }
  }
  const m = wordMetrics(ctx, s.text, slot, S, look)
  return { w: m.w, h: m.h }
}

// ── fx-eb3-doodle ───────────────────────────────────────────────────

let origCanvas: HTMLCanvasElement | null = null

function paintDoodle(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const frameSec = Math.max(1 / 120, item.frameSec ?? 1 / 30)
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot('eb3-doodle', work)
  if (!snap) return
  // 原画：抠像层下面那层（引擎给的 __orig），画成和抠像层同一套坐标
  let orig: HTMLCanvasElement | null = null
  const origPict = pictOf(tools.image(wstr(v, '__orig', '')) ?? null)
  if (matted && origPict && typeof document !== 'undefined') {
    origCanvas ??= document.createElement('canvas')
    if (origCanvas.width !== W) origCanvas.width = W
    if (origCanvas.height !== H) origCanvas.height = H
    const g = origCanvas.getContext('2d')
    if (g) {
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, W, H)
      g.drawImage(origPict.img, box.x, box.y, box.w, box.h)
      orig = origCanvas
    }
  }
  if (!matted) warnOnce(`eb3-doodle-nomatte:${item.clipId ?? ''}`, '涂鸦房间要先「matte_layer」抠出人像层（原画面留在下面），效果加在抠好的那层上；现在没抠像，整个画面（连人）都画成了涂鸦')
  else if (!orig) warnOnce(`eb3-doodle-noorig:${item.clipId ?? ''}`, '涂鸦房间没找到抠像层下面的原画：背景只能铺墙色')

  // 第几张（定格）：帧号按 every 分桶
  const every = clamp(Math.round(wnum(v, 'every', 3)), 1, 12)
  const frame = Math.floor(t / frameSec + 1e-6)
  const boil = Math.floor(frame / every)
  const opt = {
    detail: wnum(v, 'detail', 220),
    palette: wstr(v, 'palette', PALETTE).split(',').map((s) => s.trim()).filter(Boolean),
    wall: wstr(v, 'wall', '#f4b9b4'),
    mid: wstr(v, 'mid', '#9fd3f0'),
    dark: wstr(v, 'dark', '#26305c'),
    levels: [wnum(v, 'light', 0.58), wnum(v, 'shadow', 0.26)] as [number, number],
    ink: wstr(v, 'ink', '#e0302a'),
    ink2: wstr(v, 'ink2', '#2c5fd6'),
    line: clamp(wnum(v, 'line', 0.0065), 0, 0.03),
    wobble: clamp(wnum(v, 'wobble', 0.9), 0, 2),
    lineArt: clamp(wnum(v, 'lineArt', 1), 0, 2),
    texture: clamp(wnum(v, 'texture', 0.12), 0, 0.5),
    seed: boil
  }
  const key = [item.clipId ?? '?', boil, W, H, matted ? 1 : 0, orig ? 1 : 0, opt.detail, opt.palette.join(''), opt.wall, opt.mid, opt.dark, opt.levels.join(','), opt.ink, opt.ink2, opt.line, opt.wobble, opt.texture, opt.lineArt].join('|')
  const bg = doodleBackground(matted ? (orig ?? snap) : snap, matted ? snap : null, W, H, S, opt, key)

  const face = faceRect(item, box, matted ? snap : null)
  const mh = matted ? matteHead(snap, box) : null
  const head0 = mh ?? { top: face.y - face.h * 0.3, cx: face.x + face.w / 2, hw: face.w * 1.3 }

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.clearRect(0, 0, W, H)
  if (bg) ctx.drawImage(bg, 0, 0)
  else {
    ctx.fillStyle = opt.wall || '#f4b9b4'
    ctx.fillRect(0, 0, W, H)
  }

  // 头顶上方那块：上沿 top，下沿压到头顶往下一点（人头盖住下沿）
  const y0 = clamp(wnum(v, 'top', 0.07), 0, 0.5) * H
  // 东西从头后面冒出来时，人往下沉一截给它们腾地方（头离画面顶太近时，头顶那块小得放不下字卡 / 素材）：
  // 要沉多少 = 让头顶上方至少空出 0.34 屏高；人沉下去的进度跟着这一组出来 / 收走（背景里人那块已经补好色，挪开不会露洞）
  const groups = groupsOf(v, tools)
  let gi = -1
  for (let i = 0; i < groups.length; i += 1) if (groups[i].start <= t + 1e-6) gi = i
  const g = gi >= 0 ? groups[gi] : null
  // 横屏：头两边空地很宽，东西放到更宽的那一边（不压头、人也不用沉）；两边都窄才走头顶那块
  const land = W > H * 1.2
  const sideL = head0.cx - head0.hw * 0.8 - W * 0.04
  const sideR = W * 0.96 - (head0.cx + head0.hw * 0.8)
  const sideZ: Box | null = land && Math.max(sideL, sideR) >= W * 0.28
    ? sideL >= sideR
      ? { x: W * 0.04, y: H * 0.1, w: sideL, h: H * 0.62 }
      : { x: W * 0.96 - sideR, y: H * 0.1, w: sideR, h: H * 0.62 }
    : null
  const lift = matted && !sideZ && boolParam(v, 'sink', true) ? clamp(y0 + H * 0.36 - head0.top, 0, H * 0.3) : 0
  const sinkK = g ? easeInOut(clamp01((t - g.start + 0.2) / 0.4)) * (1 - easeInOut(clamp01((t - g.end - 0.05) / 0.4))) : 0
  const sink = lift * sinkK
  // 字卡 / 素材按人沉到底时的头顶排（排好的位置不跟着沉的动画晃）
  const head = { ...head0, top: head0.top + (g && t < g.end + 0.4 ? lift : 0) }
  // 下沿压到头顶往下一截（人头盖住下沿，东西像是从头后面露出来）；头很高时至少留 0.2 屏高
  // 人沉下去让位时只压一点点下沿（东西整张露出来）
  const yb = Math.max(y0 + H * 0.2, head.top + face.h * (lift > 0 && g ? 0.12 : 0.45))
  const zone: Box = sideZ ?? { x: W * 0.05, y: y0, w: W * 0.9, h: yb - y0 }
  const look: Look = {
    word: wstr(v, 'wordColor', '#2f5fd0'),
    shade: wstr(v, 'shade', '#f08f9c'),
    ink: opt.ink,
    ink2: opt.ink2,
    size: clamp(wnum(v, 'wordSize', 1), 0.3, 2),
    boil,
    wob: opt.wobble
  }
  const inSec = clamp(wnum(v, 'inSec', 0.55), 0.1, 2)
  if (g && t < g.end + 0.4) {
    const outK = easeInOut(clamp01((t - g.end) / 0.4))
    const slots = slotsOf(g.layout, g.items.length, zone, head, S, gi + 1)
    // 正中：一组里只画最新的一张，旧的往头后面沉下去
    const visible = g.layout === 'center' ? g.items.filter((s, i) => s.t <= t && (i === g.items.length - 1 || g.items[i + 1].t > t - 0.35)) : g.items.filter((s) => s.t <= t)
    for (const s of visible) {
      const slot = slots[g.layout === 'center' ? 0 : s.slot]
      const u = t - s.t
      const k = clamp01(u / inSec)
      const sz = sizeOf(ctx, s, slot, S, look)
      // 正中被下一张替掉：往头后面沉
      const nextT = g.layout === 'center' ? g.items[s.slot + 1]?.t : undefined
      const replaced = nextT !== undefined && t >= nextT ? easeInOut(clamp01((t - nextT) / 0.35)) : 0
      const leave = Math.max(outK, replaced)
      let dx = 0
      let dy = 0
      let sc = 1
      let rot = slot.rot
      let alpha = 1
      let reveal = 1
      let frameK = 1
      let picK = 1
      let wipe = 1
      switch (s.enter) {
        case 'rise': {
          // 从头后面升起：起点在头顶中间往下（被头挡着），放大着升上来
          const e = easeBack(k, 1.4)
          dx = (head.cx - slot.cx) * (1 - e)
          dy = (head.top + face.h * 0.5 - slot.cy) * (1 - e)
          sc = 0.25 + 0.75 * clamp(e, 0, 1.1)
          alpha = clamp01(k * 3)
          break
        }
        case 'pop':
          sc = clamp(easeBack(k, 2.4), 0, 1.15)
          break
        case 'drop': {
          const e = easeBack(k, 1.8)
          dy = -(slot.cy + sz.h) * (1 - e)
          rot = slot.rot + (1 - clamp(e, 0, 1)) * 0.25
          break
        }
        case 'slide': {
          const e = easeBack(k, 1.2)
          dx = s.side * (W * 0.5 + sz.w) * (1 - e)
          rot = slot.rot - s.side * (1 - clamp(e, 0, 1)) * 0.2
          break
        }
        case 'write':
          if (s.pict) {
            frameK = clamp01(k / 0.7)
            picK = clamp01((k - 0.55) / 0.45)
          } else reveal = clamp01(u / Math.max(inSec, Array.from(s.text).length * 0.09))
          break
        case 'spin': {
          const e = easeBack(k, 1.3)
          sc = clamp(e, 0, 1.12)
          rot = slot.rot + (1 - clamp(e, 0, 1)) * -Math.PI * 1.2
          alpha = clamp01(k * 2.5)
          break
        }
        case 'wipe':
          wipe = easeOut(k)
          break
      }
      if (leave > 0) {
        // 收走：往头后面沉下去（缩小、落到头顶后面）
        dx += (head.cx - slot.cx) * leave
        dy += (head.top + face.h * 0.6 - slot.cy) * leave
        sc *= 1 - 0.75 * leave
        alpha *= 1 - leave * 0.6
      }
      if (alpha <= 0.01 || sc <= 0.01) continue
      ctx.save()
      ctx.globalAlpha = alpha
      ctx.translate(slot.cx + dx, slot.cy + dy)
      ctx.rotate(rot)
      ctx.scale(sc, sc)
      if (wipe < 1) {
        // 涂抹刷出来：一道歪歪的笔刷带从左往右刷开（笔刷带下面先垫一层描边色，像刷子带出来的颜料）
        const bw = sz.w * 1.15
        const bh = sz.h * 1.4
        const edge = -bw / 2 + bw * wipe
        const clip = new Path2D()
        clip.moveTo(-bw / 2, -bh / 2)
        for (let i = 0; i <= 8; i += 1) clip.lineTo(edge + (hash(boil * 2.3 + i * 4.1) - 0.5) * sz.h * 0.25, -bh / 2 + (bh * i) / 8)
        clip.lineTo(-bw / 2, bh / 2)
        clip.closePath()
        ctx.clip(clip)
        ctx.save()
        ctx.globalAlpha *= 0.85 * (1 - wipe)
        ctx.fillStyle = look.shade
        ctx.fillRect(edge - sz.h * 0.5, -bh / 2, sz.h * 0.5, bh)
        ctx.restore()
      }
      if (s.pict) drawPicture(ctx, s.pict, slot, S, look, frameK, picK)
      else drawWords(ctx, s.text, slot, S, look, reveal)
      ctx.restore()
    }
  }

  // 人：抠像层原样画回去（压在字和素材前面）
  if (matted) ctx.drawImage(snap, 0, sink)
  ctx.restore()
}

export const EB3M_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-doodle': paintDoodle
}

/** 效果面板缩略图：粉墙 + 蓝沙发 + 黄抱枕（红描边）+ 蓝色涂鸦字 */
export function paintEb3mThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3M_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  ctx.fillStyle = '#f4b9b4'
  ctx.fillRect(0, 0, W, H)
  ctx.lineJoin = 'round'
  ctx.lineWidth = Math.max(1.5, S * 0.03)
  ctx.strokeStyle = '#e0302a'
  ctx.fillStyle = '#2f62d6'
  const sofa = wobblyRect(W * 0.05, H * 0.62, W * 0.9, H * 0.34, S * 0.01, 3)
  ctx.fill(sofa)
  ctx.stroke(sofa)
  ctx.fillStyle = '#f5c623'
  for (const x of [0.1, 0.66]) {
    const p = wobblyRect(W * x, H * 0.7, W * 0.24, H * 0.2, S * 0.01, x * 10)
    ctx.fill(p)
    ctx.stroke(p)
  }
  setFont(ctx, H * 0.28, { family: 'sans', weight: 900 })
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#f08f9c'
  ctx.fillText('THIS', W * 0.5 + S * 0.02, H * 0.3 + S * 0.02)
  ctx.fillStyle = '#2f5fd0'
  ctx.fillText('THIS', W * 0.5, H * 0.3)
  ctx.restore()
  return true
}
