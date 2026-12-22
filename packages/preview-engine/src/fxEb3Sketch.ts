/**
 * 视频效果「多层版式」：第二十七种剪辑风格「手绘蓝笔」（fx-eb3-sketch）。
 *
 * 照参考图（米色纸上一支钴蓝圆珠笔画出来的一页速写：一块排线叶子、一块平涂蓝色块、人物出框、空白处星星和涂鸦小猫、角落签名）提炼：
 * 整条片子是一页手绘速写本。所有东西都**在手绘框里、镶嵌在纸上**：标题框、主画面框、素材 / MG 框、重点字标签、字幕框；
 * 框线是抖动的手绘线（两笔叠着、拐角出头），可选花边（扇贝、针脚、藤叶、锯齿），一秒重描几次（「沸腾」的手绘动画感）。
 * 抠像的人站在主画面框里，身后的背景换成手绘的：排线叶子 / 平涂色块 / 斜排线 / 点描，头发可以出框压在框线上；
 * 讲到素材时框整体变形让出位置，素材框沿着框线一笔画出来、画面从左往右「画」进来；
 * 框与框之间的空白自动画上星星、小花、漩涡、爱心、涂鸦小猫、手写小字（不压脸、不进框）。
 * 墨色只有一种（钴蓝 / 红 / 绿 / 铅灰 / 紫），人可以保留原色，也可以印成单色圆珠笔。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { trySubFx } from './fxEb3Subs'
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, C, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, hash, isMatted, markup, pictOf, sec, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

const LACES: Array<[string, string]> = [
  ['sketch', '手绘双线（拐角出头）'],
  ['scallop', '扇贝花边'],
  ['stitch', '针脚虚线'],
  ['vine', '藤叶花边'],
  ['zigzag', '锯齿花边'],
  ['double', '规整双线']
]

export const EB3SKETCH_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-sketch',
    name: '手绘蓝笔（整片：米色纸上一支圆珠笔画出来的一页速写；标题、主画面、素材 / MG、重点字、字幕都在抖动的手绘框里，框可带花边；抠像人身后是手绘叶子 / 色块 / 排线 / 点描背景，头发可以出框；框之间的空白画星星、小花、涂鸦小猫。加在 matte_layer 抠好的层上，没抠就是框里的原画）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '顶上标题框里的字（空 = 不要标题框）', '今日手帐'),
      T('side', '主画面框边上的竖条字（墨色竖条、纸色字，空 = 不要）', '色号日记'),
      T('words', '重点字标签（「秒 文字」用 | 分隔，停 hold 秒；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      T('doodles', '空白处涂鸦里的手写小字（| 分隔）', 'MIAU|wow'),
      T('sign', '右下角手写签名（空 = 不要）', ''),
      T('mlayouts', '素材出来时的版式轮着用（逗号分隔：corner 左上素材 / top 上素材 / side 右边素材 / pip 身前小框）', 'corner,top,pip'),
      Sel('theme', '墨色', 'look', 'cobalt', [
        ['cobalt', '钴蓝圆珠笔'],
        ['red', '红笔'],
        ['green', '绿笔'],
        ['graphite', '铅笔灰'],
        ['violet', '紫笔']
      ]),
      C('paper', '纸色', '#efe9dc'),
      Sel('bg', '抠像人身后的手绘背景', 'look', 'auto', [
        ['auto', '每换一次版式换一种'],
        ['leaves', '排线叶子'],
        ['block', '平涂色块'],
        ['hatch', '斜排线'],
        ['stipple', '点描'],
        ['none', '空白纸']
      ]),
      Sel('lace', '主画面框的花边', 'look', 'sketch', LACES),
      Sel('mlace', '素材框的花边', 'look', 'scallop', LACES),
      Sel('tone', '人的颜色', 'look', 'color', [
        ['color', '原色'],
        ['ink', '单色圆珠笔'],
        ['tint', '原色上一层淡墨色']
      ]),
      Sel('mtone', '素材的颜色', 'look', 'color', [
        ['color', '原色'],
        ['ink', '单色圆珠笔'],
        ['tint', '原色上一层淡墨色']
      ]),
      Sel('person', '主画面', 'look', 'auto', [
        ['auto', '抠了像就是人形，没抠就是框里的原画'],
        ['cutout', '抠像人形（手绘背景）'],
        ['window', '框里的原画']
      ]),
      Sel('font', '手写字体', 'look', 'marker', [
        ['marker', '霞鹜漫黑（手写感）'],
        ['kuaile', '站酷快乐体'],
        ['luckiest', '英文卡通'],
        ['heavy', '中文粗黑']
      ]),
      B('outline', '人形外面一圈手绘墨线', 'look', true),
      B('breakout', '头发可以出框', 'look', true),
      R('scale', '人物大小', 'look', 0.6, 1.5, 0.01, 1),
      R('doodle', '空白处涂鸦多少', 'look', 0, 1, 0.01, 0.6),
      R('boil', '手绘线每秒重描几次（0 = 不动）', 'anim', 0, 12, 1, 6),
      R('grain', '纸纹', 'look', 0, 1, 0.01, 0.5),
      B('subs', '字幕写进底下的手绘框（收时间线上的字幕）', 'look', true),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（进手绘素材框，按素材起点出来）`)),
      sec(R('hold', '一张素材 / 一个重点字最多停多久', 'anim', 0.8, 10, 0.01, 3)),
      sec(R('morph', '框变形用时', 'anim', 0.15, 1.5, 0.01, 0.55))
    ]
  }
]

export const EB3SKETCH_IDS: ReadonlySet<string> = new Set(EB3SKETCH_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }
type Pt = [number, number]

const THEMES: Record<string, { ink: string; tint: string }> = {
  cobalt: { ink: '#2c46c8', tint: '#9fadef' },
  red: { ink: '#c42f36', tint: '#eba5a5' },
  green: { ink: '#1f7a52', tint: '#a2cfb6' },
  graphite: { ink: '#34373e', tint: '#b8bbc3' },
  violet: { ink: '#5a3cc4', tint: '#bdb0ef' }
}

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k
const lerpBox = (a: Box, b: Box, k: number): Box => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k) })
const collapse = (b: Box): Box => ({ x: b.x + b.w / 2, y: b.y + b.h / 2, w: 0, h: 0 })
const hit = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const grow = (b: Box, d: number): Box => ({ x: b.x - d, y: b.y - d, w: b.w + d * 2, h: b.h + d * 2 })
const easeBack = (u: number): number => {
  const k = clamp01(u) - 1
  return 1 + 2.4 * k * k * k + 1.4 * k * k
}
const hex = (s: string): [number, number, number] => {
  const n = parseInt(s.replace('#', '').slice(0, 6), 16) || 0
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
function canvasOf(cv: HTMLCanvasElement | null, W: number, H: number): HTMLCanvasElement {
  const c = cv ?? document.createElement('canvas')
  if (c.width !== W) c.width = W
  if (c.height !== H) c.height = H
  return c
}

// ── 手绘线 ──────────────────────────────────────────────────────────

/** 一段抖动的直线：n 段，每个点沿法线抖 amp，整条再带一点弯 */
function wobPts(x0: number, y0: number, x1: number, y1: number, seed: number, amp: number, n: number): Pt[] {
  const dx = x1 - x0
  const dy = y1 - y0
  const L = Math.hypot(dx, dy) || 1
  const nx = -dy / L
  const ny = dx / L
  const bow = (hash(seed + 99.1) - 0.5) * amp * 2.2
  const pts: Pt[] = []
  for (let i = 0; i <= n; i += 1) {
    const u = i / n
    const o = (hash(seed + i * 7.13) - 0.5) * 2 * amp * (i === 0 || i === n ? 0.4 : 1) + Math.sin(u * Math.PI) * bow
    pts.push([x0 + dx * u + nx * o, y0 + dy * u + ny * o])
  }
  return pts
}

/** 画一串点（中点二次曲线连起来，像笔画）；k < 1 只画前面那一截 */
function strokePts(g: Ctx, pts: Pt[], k = 1): void {
  if (pts.length < 2 || k <= 0) return
  let ps = pts
  if (k < 1) {
    const f = k * (pts.length - 1)
    const i = Math.floor(f)
    const a = pts[i]
    const b = pts[Math.min(pts.length - 1, i + 1)]
    ps = [...pts.slice(0, i + 1), [lerp(a[0], b[0], f - i), lerp(a[1], b[1], f - i)]]
  }
  g.beginPath()
  g.moveTo(ps[0][0], ps[0][1])
  for (let i = 1; i < ps.length - 1; i += 1) g.quadraticCurveTo(ps[i][0], ps[i][1], (ps[i][0] + ps[i + 1][0]) / 2, (ps[i][1] + ps[i + 1][1]) / 2)
  g.lineTo(ps[ps.length - 1][0], ps[ps.length - 1][1])
  g.stroke()
}

/** 框的四条边（上 → 右 → 下 → 左），拐角出头 over */
function rectEdges(b: Box, seed: number, amp: number, over: number, seg: number): Pt[][] {
  const { x, y, w, h } = b
  const o = (i: number): number => over * (0.3 + hash(seed + i * 3.1) * 1.0)
  const nw = clamp(Math.round(w / seg), 3, 28)
  const nh = clamp(Math.round(h / seg), 3, 28)
  return [
    wobPts(x - o(1), y, x + w + o(2), y, seed + 1, amp, nw),
    wobPts(x + w, y - o(3), x + w, y + h + o(4), seed + 2, amp, nh),
    wobPts(x + w + o(5), y + h, x - o(6), y + h, seed + 3, amp, nw),
    wobPts(x, y + h + o(7), x, y - o(8), seed + 4, amp, nh)
  ]
}

/**
 * 手绘框线 + 花边。k = 画到哪（0..1，四条边依次画出来）；only = 只画某一条边（人压住下边后补画下边用）。
 */
function frameLine(g: Ctx, b: Box, S: number, seed: number, ink: string, style: string, k = 1, only = -1): void {
  if (b.w < 3 || b.h < 3 || k <= 0) return
  const lw = Math.max(1.2, S * 0.0042)
  const amp = S * 0.0028
  const seg = S * 0.06
  g.save()
  g.strokeStyle = ink
  g.fillStyle = ink
  g.lineCap = 'round'
  g.lineJoin = 'round'
  const ek = (i: number): number => (only >= 0 ? (i === only ? 1 : 0) : clamp01(k * 4 - i))
  const pass = (bb: Box, sd: number, w: number, a: number, ov: number): void => {
    g.lineWidth = w
    g.globalAlpha = a
    rectEdges(bb, sd, amp, ov, seg).forEach((e, i) => strokePts(g, e, ek(i)))
  }
  // 沿四条边走：每条边的起点、方向、外法线
  const sides = (bb: Box): Array<{ x: number; y: number; dx: number; dy: number; len: number; nx: number; ny: number }> => [
    { x: bb.x, y: bb.y, dx: 1, dy: 0, len: bb.w, nx: 0, ny: -1 },
    { x: bb.x + bb.w, y: bb.y, dx: 0, dy: 1, len: bb.h, nx: 1, ny: 0 },
    { x: bb.x + bb.w, y: bb.y + bb.h, dx: -1, dy: 0, len: bb.w, nx: 0, ny: 1 },
    { x: bb.x, y: bb.y + bb.h, dx: 0, dy: -1, len: bb.h, nx: -1, ny: 0 }
  ]
  if (style === 'double') {
    pass(b, seed, lw, 1, S * 0.004)
    const d = S * 0.009
    pass({ x: b.x + d, y: b.y + d, w: b.w - d * 2, h: b.h - d * 2 }, seed + 30, lw * 0.6, 0.85, 0)
  } else if (style === 'scallop') {
    pass(b, seed, lw * 0.8, 1, S * 0.003)
    const r = S * 0.011
    g.lineWidth = lw * 0.8
    g.globalAlpha = 1
    sides(b).forEach((s, i) => {
      const n = Math.max(1, Math.round(s.len / (r * 2)))
      const step = s.len / n
      const m = Math.floor(n * ek(i))
      const ang = Math.atan2(s.dy, s.dx)
      for (let j = 0; j < m; j += 1) {
        const cx = s.x + s.dx * step * (j + 0.5) + s.nx * S * 0.002
        const cy = s.y + s.dy * step * (j + 0.5) + s.ny * S * 0.002
        const jr = step / 2 + (hash(seed + i * 31 + j * 1.7) - 0.5) * S * 0.002
        g.beginPath()
        // 半圆鼓向框外
        g.arc(cx, cy, jr, ang + Math.PI, ang + Math.PI * 2, false)
        g.stroke()
      }
    })
  } else if (style === 'stitch') {
    pass(b, seed, lw, 1, S * 0.004)
    const d = S * 0.012
    g.setLineDash([S * 0.012, S * 0.008])
    pass({ x: b.x + d, y: b.y + d, w: b.w - d * 2, h: b.h - d * 2 }, seed + 40, lw * 0.7, 0.9, 0)
    g.setLineDash([])
  } else if (style === 'vine') {
    pass(b, seed, lw, 1, S * 0.006)
    g.globalAlpha = 1
    sides(b).forEach((s, i) => {
      const step = S * 0.045
      const n = Math.floor(s.len / step)
      const m = Math.floor(n * ek(i))
      for (let j = 0; j < m; j += 1) {
        const px = s.x + s.dx * step * (j + 0.5)
        const py = s.y + s.dy * step * (j + 0.5)
        const side = j % 2 ? 1 : -1
        const L = S * (0.011 + hash(seed + j * 2.3 + i) * 0.005)
        g.save()
        g.translate(px, py)
        g.rotate(Math.atan2(s.dy, s.dx) + side * 0.75)
        g.translate(L * 0.9, 0)
        g.beginPath()
        g.moveTo(-L, 0)
        g.quadraticCurveTo(0, -L * 0.55, L, 0)
        g.quadraticCurveTo(0, L * 0.55, -L, 0)
        if (j % 3 === 0) g.fill()
        else {
          g.lineWidth = lw * 0.7
          g.stroke()
        }
        g.restore()
      }
    })
  } else if (style === 'zigzag') {
    pass(b, seed, lw * 0.8, 1, S * 0.003)
    const a = S * 0.008
    g.lineWidth = lw * 0.7
    g.globalAlpha = 1
    sides(b).forEach((s, i) => {
      const step = S * 0.013
      const n = Math.floor(s.len / step)
      const m = Math.floor(n * ek(i))
      if (m < 1) return
      g.beginPath()
      for (let j = 0; j <= m; j += 1) {
        const off = (j % 2 ? a : 0) + S * 0.005
        const px = s.x + s.dx * step * j + s.nx * off
        const py = s.y + s.dy * step * j + s.ny * off
        if (j === 0) g.moveTo(px, py)
        else g.lineTo(px, py)
      }
      g.stroke()
    })
  } else {
    // sketch：两笔叠着，第二笔细一点、偏一点
    pass(b, seed, lw, 1, S * 0.012)
    pass(b, seed + 50, lw * 0.55, 0.75, S * 0.008)
  }
  g.restore()
}

// ── 涂鸦 ────────────────────────────────────────────────────────────

type DKind = 'spark' | 'star' | 'swirl' | 'heart' | 'flower' | 'dots' | 'cross' | 'squig' | 'cat' | 'word'
type Doodle = { kind: DKind; x: number; y: number; r: number; seed: number; word: string }

function doodle(g: Ctx, d: Doodle, S: number, ink: string, paper: string, font: string, bs: number): void {
  const { x, y, r } = d
  const sd = d.seed + bs
  const j = (i: number, a = 0.08): number => (hash(sd + i * 5.7) - 0.5) * r * a * 2
  g.save()
  g.strokeStyle = ink
  g.fillStyle = ink
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.lineWidth = Math.max(1.1, S * 0.0038)
  if (d.kind === 'spark') {
    // 四角星（参考图左边那种空心的），旁边常跟一个小的
    const one = (cx: number, cy: number, rr: number, i0: number): void => {
      const q = rr * 0.16
      g.beginPath()
      g.moveTo(cx + j(i0), cy - rr)
      g.quadraticCurveTo(cx + q, cy - q, cx + rr, cy + j(i0 + 1))
      g.quadraticCurveTo(cx + q, cy + q, cx + j(i0 + 2), cy + rr)
      g.quadraticCurveTo(cx - q, cy + q, cx - rr, cy + j(i0 + 3))
      g.quadraticCurveTo(cx - q, cy - q, cx + j(i0), cy - rr)
      g.stroke()
    }
    one(x, y, r * 0.75, 1)
    if (hash(d.seed + 3) > 0.35) one(x + r * 0.62, y - r * 0.55, r * 0.32, 9)
  } else if (d.kind === 'star') {
    g.beginPath()
    for (let i = 0; i <= 10; i += 1) {
      const a = -Math.PI / 2 + (i / 10) * Math.PI * 2
      const rr = (i % 2 ? r * 0.38 : r * 0.82) + j(i)
      const px = x + Math.cos(a) * rr
      const py = y + Math.sin(a) * rr
      if (i === 0) g.moveTo(px, py)
      else g.lineTo(px, py)
    }
    g.stroke()
  } else if (d.kind === 'swirl') {
    g.beginPath()
    for (let i = 0; i <= 40; i += 1) {
      const u = i / 40
      const a = u * Math.PI * 4.2 + d.seed
      const rr = r * 0.85 * u
      const px = x + Math.cos(a) * rr + j(i, 0.03)
      const py = y + Math.sin(a) * rr + j(i + 50, 0.03)
      if (i === 0) g.moveTo(px, py)
      else g.lineTo(px, py)
    }
    g.stroke()
  } else if (d.kind === 'heart') {
    const s = r * 0.8
    g.beginPath()
    g.moveTo(x, y + s * 0.75)
    g.bezierCurveTo(x - s * 1.3 + j(1), y + s * 0.05, x - s * 0.55, y - s * 0.95 + j(2), x, y - s * 0.3)
    g.bezierCurveTo(x + s * 0.55, y - s * 0.95 + j(3), x + s * 1.3 + j(4), y + s * 0.05, x, y + s * 0.75)
    if (hash(d.seed + 5) > 0.6) g.fill()
    else g.stroke()
  } else if (d.kind === 'flower') {
    const n = 5 + Math.floor(hash(d.seed + 2) * 3)
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2 + d.seed
      g.save()
      g.translate(x + Math.cos(a) * r * 0.42, y + Math.sin(a) * r * 0.42)
      g.rotate(a)
      g.beginPath()
      g.ellipse(0, 0, r * 0.38 + j(i, 0.04), r * 0.2, 0, 0, Math.PI * 2)
      g.stroke()
      g.restore()
    }
    g.beginPath()
    g.arc(x, y, r * 0.16, 0, Math.PI * 2)
    g.fill()
  } else if (d.kind === 'dots') {
    const n = 3 + Math.floor(hash(d.seed + 4) * 3)
    for (let i = 0; i < n; i += 1) {
      g.beginPath()
      g.arc(x + (hash(d.seed + i * 3.3) - 0.5) * r * 1.4, y + (hash(d.seed + i * 4.1) - 0.5) * r * 1.4, r * (0.07 + hash(d.seed + i) * 0.08), 0, Math.PI * 2)
      g.fill()
    }
  } else if (d.kind === 'cross') {
    const s = r * 0.55
    strokePts(g, wobPts(x - s, y - s, x + s, y + s, sd, r * 0.05, 3))
    strokePts(g, wobPts(x + s, y - s, x - s, y + s, sd + 9, r * 0.05, 3))
  } else if (d.kind === 'squig') {
    g.beginPath()
    for (let i = 0; i <= 24; i += 1) {
      const u = i / 24
      const px = x - r + u * r * 2
      const py = y + Math.sin(u * Math.PI * 4 + d.seed) * r * 0.22 + j(i, 0.03)
      if (i === 0) g.moveTo(px, py)
      else g.lineTo(px, py)
    }
    g.stroke()
  } else if (d.kind === 'cat') {
    // 涂鸦小猫（大圆眼镜那种）：圆角脑袋 + 两只尖耳朵 + 大圆眼睛 + 胡子
    const w = r * 1.05
    const h = r * 0.78
    g.fillStyle = paper
    g.beginPath()
    g.moveTo(x - w * 0.9, y - h * 0.5)
    g.lineTo(x - w * 0.72, y - h * 1.25 + j(1))
    g.lineTo(x - w * 0.3, y - h * 0.72)
    g.lineTo(x + w * 0.3, y - h * 0.72)
    g.lineTo(x + w * 0.72, y - h * 1.25 + j(2))
    g.lineTo(x + w * 0.9, y - h * 0.5)
    g.quadraticCurveTo(x + w * 1.05, y + h * 0.75, x, y + h * 0.82 + j(3))
    g.quadraticCurveTo(x - w * 1.05, y + h * 0.75, x - w * 0.9, y - h * 0.5)
    g.fill()
    g.stroke()
    g.fillStyle = ink
    for (const sx of [-1, 1]) {
      g.beginPath()
      g.arc(x + sx * w * 0.4, y - h * 0.05, r * 0.27, 0, Math.PI * 2)
      g.stroke()
      g.beginPath()
      g.arc(x + sx * w * 0.4 + j(4 + sx, 0.04), y - h * 0.02, r * 0.13, 0, Math.PI * 2)
      g.fill()
      for (let k = -1; k <= 1; k += 1) strokePts(g, wobPts(x + sx * w * 0.75, y + h * 0.35 + k * r * 0.1, x + sx * w * 1.25, y + h * 0.3 + k * r * 0.18, sd + k * 3 + sx, r * 0.02, 2))
    }
    g.beginPath()
    g.moveTo(x - r * 0.12, y + h * 0.42)
    g.quadraticCurveTo(x - r * 0.06, y + h * 0.55, x, y + h * 0.42)
    g.quadraticCurveTo(x + r * 0.06, y + h * 0.55, x + r * 0.12, y + h * 0.42)
    g.stroke()
    if (d.word) {
      g.font = effectFont(font, r * 0.42)
      g.textAlign = 'center'
      g.textBaseline = 'alphabetic'
      g.fillText(d.word, x - w * 0.15, y - h * 1.35)
    }
  } else if (d.kind === 'word') {
    const fs = r * 0.62
    g.font = effectFont(font, fs)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.save()
    g.translate(x, y)
    g.rotate((hash(d.seed + 8) - 0.5) * 0.35)
    g.fillText(d.word, 0, 0)
    const tw = Math.min(r * 1.9, g.measureText(d.word).width)
    g.lineWidth = Math.max(1, S * 0.003)
    strokePts(g, wobPts(-tw / 2, fs * 0.62, tw / 2, fs * 0.58, sd, fs * 0.08, 5))
    g.restore()
  }
  g.restore()
}

// ── 手绘背景（整页大小，按区域缓存） ────────────────────────────────────

const patCache = new Map<string, HTMLCanvasElement>()
function patternOf(kind: string, W: number, H: number, S: number, area: Box, ink: string, paper: string): HTMLCanvasElement | null {
  const key = `${kind}|${W}|${H}|${Math.round(area.x)}|${Math.round(area.y)}|${Math.round(area.w)}|${Math.round(area.h)}|${ink}|${paper}`
  const got = patCache.get(key)
  if (got) return got
  if (typeof document === 'undefined') return null
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const g = cv.getContext('2d')
  if (!g) return null
  g.strokeStyle = ink
  g.fillStyle = ink
  g.lineCap = 'round'
  const lw = Math.max(1, S * 0.0032)
  const A = area
  const seed = kind.length * 13.7
  if (kind === 'leaves') {
    // 先一层密密的竖短排线（叶子之间的草），再一片片叶子压上去（叶子先填纸色挡住排线）
    const n = Math.round(((A.w * A.h) / (S * S)) * 1400)
    g.lineWidth = lw * 0.8
    g.globalAlpha = 0.75
    for (let i = 0; i < n; i += 1) {
      const x = A.x + hash(seed + i * 1.71) * A.w
      const y = A.y + hash(seed + i * 2.93) * A.h
      const L = S * (0.012 + hash(seed + i * 0.37) * 0.03)
      const a = -Math.PI / 2 + (hash(seed + i * 5.1) - 0.5) * 0.6
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L)
      g.stroke()
    }
    g.globalAlpha = 1
    const step = S * 0.115
    let id = 0
    for (let gy = A.y - step * 0.3; gy < A.y + A.h + step * 0.3; gy += step * 0.78) {
      for (let gx = A.x - step * 0.3; gx < A.x + A.w + step * 0.3; gx += step * 0.9) {
        id += 1
        const cx = gx + (hash(seed + id * 3.3) - 0.5) * step * 0.6
        const cy = gy + (hash(seed + id * 4.7) - 0.5) * step * 0.6
        const L = step * (0.36 + hash(seed + id * 1.9) * 0.22)
        const Wd = L * (0.42 + hash(seed + id * 2.2) * 0.25)
        const ang = hash(seed + id * 6.1) * Math.PI * 2
        const mode = hash(seed + id * 7.7)
        g.save()
        g.translate(cx, cy)
        g.rotate(ang)
        const p = new Path2D()
        p.moveTo(-L, 0)
        p.bezierCurveTo(-L * 0.4, -Wd, L * 0.4, -Wd, L, 0)
        p.bezierCurveTo(L * 0.4, Wd, -L * 0.4, Wd, -L, 0)
        g.fillStyle = mode < 0.16 ? ink : paper
        g.fill(p)
        g.lineWidth = lw
        g.strokeStyle = ink
        g.stroke(p)
        if (mode >= 0.16 && mode < 0.7) {
          // 半边排线
          g.save()
          g.clip(p)
          g.beginPath()
          g.rect(-L, -Wd, L * 2, Wd)
          g.clip()
          g.lineWidth = lw * 0.7
          for (let x = -L; x < L; x += S * 0.0065) {
            g.beginPath()
            g.moveTo(x, 0)
            g.lineTo(x + Wd * 0.5, -Wd)
            g.stroke()
          }
          g.restore()
        }
        g.strokeStyle = mode < 0.16 ? paper : ink
        g.lineWidth = lw * 0.8
        g.beginPath()
        g.moveTo(-L * 0.85, 0)
        g.lineTo(L * 0.8, 0)
        g.stroke()
        g.strokeStyle = ink
        g.beginPath()
        g.moveTo(-L, 0)
        g.lineTo(-L * 1.35, Wd * 0.25)
        g.stroke()
        g.restore()
      }
    }
  } else if (kind === 'hatch') {
    // 斜排线：一条条抖动的斜线，疏密成带；下半边再叠一层反方向的
    const sp = S * 0.011
    const diag = A.w + A.h
    g.lineWidth = lw * 0.85
    for (let pass = 0; pass < 2; pass += 1) {
      for (let s = 0, i = 0; s < diag; s += sp, i += 1) {
        const band = Math.sin(s / (S * 0.09) + pass * 2) * 0.5 + 0.5
        if (hash(seed + i * 1.3 + pass * 50) > 0.35 + band * 0.6) continue
        const x0 = A.x + (pass ? A.w - s : s)
        const y0 = A.y + (pass ? A.h * 0.45 : 0)
        const len = pass ? A.h * 0.55 : A.h
        const dir = pass ? 1 : -1
        g.globalAlpha = pass ? 0.55 : 0.8
        strokePts(g, wobPts(x0, y0, x0 + dir * len * 0.8, y0 + len, seed + i * 0.7 + pass * 90, S * 0.0015, 4))
      }
    }
    g.globalAlpha = 1
  } else if (kind === 'stipple') {
    // 点描：越往下越密（像参考图里大卷发那种颗粒）
    const n = Math.round(((A.w * A.h) / (S * S)) * 16000)
    for (let i = 0; i < n; i += 1) {
      const u = hash(seed + i * 1.13)
      const v = hash(seed + i * 2.71)
      const keep = 0.12 + 0.75 * v * v
      if (hash(seed + i * 0.53) > keep) continue
      const r = S * (0.0012 + hash(seed + i * 3.9) * 0.0014)
      g.fillRect(A.x + u * A.w, A.y + v * A.h, r * 2, r * 2)
    }
  }
  if (patCache.size > 6) patCache.clear()
  patCache.set(key, cv)
  return cv
}

/** 单色圆珠笔 / 淡墨色：把一块画布的颜色换掉（alpha 保留） */
export function toneInk(g: Ctx, bx: Box, mode: string, ink: string, paper: string, seed: number): void {
  if (mode !== 'ink' && mode !== 'tint') return
  const x0 = Math.max(0, Math.floor(bx.x))
  const y0 = Math.max(0, Math.floor(bx.y))
  const w = Math.min(g.canvas.width - x0, Math.ceil(bx.w))
  const h = Math.min(g.canvas.height - y0, Math.ceil(bx.h))
  if (w < 2 || h < 2) return
  const img = g.getImageData(x0, y0, w, h)
  const d = img.data
  const [ir, ig, ib] = hex(ink)
  const [pr, pg, pb] = hex(paper)
  for (let p = 0, i = 0; p < d.length; p += 4, i += 1) {
    if (d[p + 3] === 0) continue
    const L = (0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]) / 255
    if (mode === 'ink') {
      // 亮的地方留纸，暗的地方是墨；加一点颗粒像笔压不匀
      const k = clamp01((L - 0.5) * 1.55 + 0.56 + (hash(seed + i * 0.731) - 0.5) * 0.12)
      d[p] = ir + (pr - ir) * k
      d[p + 1] = ig + (pg - ig) * k
      d[p + 2] = ib + (pb - ib) * k
    } else {
      const k = 0.22
      d[p] = d[p] * (1 - k) + ((d[p] * ir) / 255) * k
      d[p + 1] = d[p + 1] * (1 - k) + ((d[p + 1] * ig) / 255) * k
      d[p + 2] = d[p + 2] * (1 - k) + ((d[p + 2] * ib) / 255) * k
    }
  }
  g.putImageData(img, x0, y0)
}

/** 纸纹：细颗粒 + 几根短纤维（正片叠底） */
let grainCv: HTMLCanvasElement | null = null
function grainTile(): HTMLCanvasElement | null {
  if (grainCv || typeof document === 'undefined') return grainCv
  const N = 192
  const cv = document.createElement('canvas')
  cv.width = N
  cv.height = N
  const g = cv.getContext('2d')
  if (!g) return null
  const img = g.createImageData(N, N)
  for (let i = 0; i < N * N; i += 1) {
    const v = 255 - hash(i * 12.9898 + 4.1) * 26
    img.data[i * 4] = v
    img.data[i * 4 + 1] = v
    img.data[i * 4 + 2] = v - 3
    img.data[i * 4 + 3] = 255
  }
  g.putImageData(img, 0, 0)
  g.strokeStyle = 'rgba(120,110,90,0.18)'
  g.lineWidth = 1
  for (let i = 0; i < 40; i += 1) {
    const x = hash(i * 3.1) * N
    const y = hash(i * 7.3) * N
    const a = hash(i * 1.7) * Math.PI
    const L = 4 + hash(i * 9.1) * 10
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L)
    g.stroke()
  }
  grainCv = cv
  return cv
}

// ── 版式 ────────────────────────────────────────────────────────────

/** 内容区里（竖屏写法，[0,1]²；横屏 x / y 对调）的主画面框、素材框、空着画涂鸦 / 放重点字的空当 */
type Lay = { main: number[]; mat: number[] | null; free: number[] | null }
const LAYOUTS: Record<string, Lay> = {
  solo: { main: [0, 0, 1, 1], mat: null, free: null },
  top: { main: [0, 0.46, 1, 0.54], mat: [0, 0, 1, 0.42], free: null },
  corner: { main: [0, 0.44, 1, 0.56], mat: [0, 0, 0.6, 0.4], free: [0.64, 0, 0.36, 0.4] },
  side: { main: [0, 0, 0.6, 1], mat: [0.64, 0.08, 0.36, 0.44], free: [0.64, 0.58, 0.36, 0.42] },
  pip: { main: [0, 0, 1, 1], mat: null, free: null }
}
type Shot = { t: number; name: string; mat: number }

let personCv: HTMLCanvasElement | null = null
let edgeCv: HTMLCanvasElement | null = null
let matCv: HTMLCanvasElement | null = null
/** 每张素材最后一帧（「特效 id:素材序号」），素材片段结束后收框时用；只留最近 12 张 */
const lastPict = new Map<string, HTMLCanvasElement>()

function paintSketch(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot('eb3-sketch', work)
  if (!snap || typeof document === 'undefined') return
  const th = THEMES[wstr(v, 'theme', 'cobalt')] ?? THEMES.cobalt
  const ink = th.ink
  const paper = wstr(v, 'paper', '#efe9dc')
  const font = wstr(v, 'font', 'marker')
  const hold = clamp(wnum(v, 'hold', 3), 0.5, 20)
  const morph = clamp(wnum(v, 'morph', 0.55), 0.1, 3)
  const boil = clamp(wnum(v, 'boil', 6), 0, 24)
  const bs = boil > 0 ? Math.floor(t * boil) * 17.31 : 0
  const pmode = wstr(v, 'person', 'auto')
  const cutout = pmode !== 'window' && matted
  const breakout = boolParam(v, 'breakout', true)

  // ── 页面：外边距 M；从上往下 标题框 → 内容区（主画面 / 素材 / 空当）→ 字幕框 ──
  const M = S * 0.055
  const gap = S * 0.04
  const title = wstr(v, 'title', '今日手帐').trim()
  const titleH = title ? (land ? H * 0.1 : H * 0.068) : 0
  const titleZ: Box = { x: M, y: M, w: W - M * 2, h: titleH }
  const sub = boolParam(v, 'subs', true) ? wstr(v, '__sub', '').trim() : ''
  const subT = Math.max(0, wnum(v, '__subT', 0))
  const subH = land ? H * 0.13 : H * 0.085
  const subZ: Box = { x: M + S * 0.04, y: H - M - subH, w: W - M * 2 - S * 0.08, h: subH }
  const top = title ? titleZ.y + titleZ.h + gap : M
  const content: Box = { x: M, y: top, w: W - M * 2, h: subZ.y - gap * 1.1 - top }
  const boxOf = (q: number[] | null): Box | null => {
    if (!q) return null
    const [x, y, w, h] = land ? [q[1], q[0], q[3], q[2]] : q
    return { x: content.x + x * content.w, y: content.y + y * content.h, w: w * content.w, h: h * content.h }
  }

  // ── 素材时间表：讲到素材换素材版式，停 hold 秒换回 solo ──
  const matAt = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const pictAt = (k: number): Pict | null => (k < 0 ? null : pictOf(tools.image(wstr(v, k ? `img${k + 1}` : 'img', '')) ?? null))
  const mls = wstr(v, 'mlayouts', 'corner,top,pip')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => LAYOUTS[s] && s !== 'solo')
  if (!mls.length) mls.push('corner')
  const shots: Shot[] = [{ t: 0, name: 'solo', mat: -1 }]
  const mats = matAt.map((at, k) => ({ at, k })).filter((m) => Number.isFinite(m.at) && m.at < dur).sort((a, b) => a.at - b.at)
  mats.forEach((m, i) => {
    shots.push({ t: Math.max(m.at, shots[shots.length - 1].t + 0.05), name: mls[i % mls.length], mat: m.k })
    const nx = mats[i + 1]
    const back = m.at + hold
    if (!nx || nx.at > back + 0.05) shots.push({ t: back, name: 'solo', mat: -1 })
  })
  let si = 0
  shots.forEach((s, i) => {
    if (s.t <= t + 1e-6) si = i
  })
  const cur = shots[si]
  const prev = si > 0 ? shots[si - 1] : null
  const raw = prev ? clamp01((t - cur.t) / morph) : 1
  // 素材框和主画面框错开动：进场先变主框、后长素材框；退场先收素材框、后变主框（不让素材框在变形途中扫过脸）
  const exiting = !!prev && prev.mat >= 0 && cur.mat < 0
  const p = prev ? easeInOut(exiting ? clamp01((raw - 0.35) / 0.65) : raw) : 1

  // ── 人在主画面框里怎么放（抠像：头顶贴着框上沿、脸在中间、身子被框底裁掉；原画：按脸取景铺满框） ──
  const face0 = faceRect(item, box, matted ? snap : null)
  const fcx0 = face0.x + face0.w / 2
  const headTop0 = face0.y - face0.h * 0.45
  const bottom0 = box.y + box.h
  const pscale = clamp(wnum(v, 'scale', 1), 0.5, 1.6)
  type Place = { s: number; tx: number; ty: number; face: Box }
  const placeIn = (F: Box): Place => {
    let s: number
    let tx: number
    let ty: number
    if (cutout) {
      // 扁框（横屏）：按宽算脸会放得太大、只剩头顶，宽度项降到 0.14，并封顶到「头顶到脖子」放得进框高
      const flat = F.w > F.h * 1.3
      s = clamp(Math.max((F.h * 0.95) / Math.max(1, bottom0 - headTop0), (F.w * (flat ? 0.14 : 0.3)) / Math.max(1, face0.w)), 0.25, 2)
      if (flat) s = Math.min(s, (F.h * 0.88) / Math.max(1, face0.h * 2))
      s *= pscale
      tx = F.x + F.w / 2 - fcx0 * s
      ty = F.y + F.h * (breakout ? 0.03 : 0.08) - headTop0 * s
    } else {
      s = Math.max(F.w / box.w, F.h / box.h) * 1.08 * pscale
      tx = clamp(F.x + F.w / 2 - fcx0 * s, F.x + F.w - (box.x + box.w) * s, F.x - box.x * s)
      ty = clamp(F.y + F.h * 0.4 - (face0.y + face0.h / 2) * s, F.y + F.h - (box.y + box.h) * s, F.y - box.y * s)
    }
    return { s, tx, ty, face: { x: face0.x * s + tx, y: face0.y * s + ty, w: face0.w * s, h: face0.h * s } }
  }

  /** 一种版式落到屏幕上：pip 按脸算（身前、脸的另一侧，放不下就退成 corner） */
  const layoutOf = (name: string): { main: Box; mat: Box | null; free: Box | null } => {
    const L = LAYOUTS[name] ?? LAYOUTS.solo
    const main = boxOf(L.main) as Box
    if (name === 'pip') {
      const pl = placeIn(main)
      const away = pl.face.x + pl.face.w / 2 > main.x + main.w / 2 ? -1 : 1
      const w = main.w * (land ? 0.36 : 0.48)
      const h = w * 0.72
      const chin = pl.face.y + pl.face.h * 1.15
      const y = clamp(chin + S * 0.02, main.y + S * 0.03, main.y + main.h - h - S * 0.035)
      const x = away > 0 ? main.x + main.w - w - S * 0.035 : main.x + S * 0.035
      const mat = { x, y, w, h }
      if (hit(mat, grow(pl.face, S * 0.03))) return layoutOf('corner')
      return { main, mat, free: null }
    }
    return { main, mat: boxOf(L.mat), free: boxOf(L.free) }
  }
  const lc = layoutOf(cur.name)
  const lp = prev ? layoutOf(prev.name) : lc
  let F = lerpBox(lp.main, lc.main, p)
  // ── 信息卡：和出素材一样让位。没素材时主画面框变成 top 版式（人缩到下面），卡片放进上面那块；
  //    有素材时卡片放进空当（corner / side），没空当就压在素材框上（不压人） ──
  const cardK = clamp01(wnum(v, '__cardK', 0))
  if (cardK > 0) {
    if (cur.mat < 0) {
      const cl = layoutOf('top')
      F = lerpBox(F, cl.main, easeInOut(cardK))
      if (cl.mat) v.__cardSlot = `${cl.mat.x},${cl.mat.y},${cl.mat.w},${cl.mat.h}`
    } else {
      const z = lc.free ?? lc.mat
      if (z) v.__cardSlot = `${z.x},${z.y},${z.w},${z.h}`
    }
  }
  const place = placeIn(F)
  const face = place.face
  const faceGuard: Box = { x: face.x - S * 0.02, y: face.y - face.h * 0.3, w: face.w + S * 0.04, h: face.h * 1.45 }
  const away = face.x + face.w / 2 > F.x + F.w / 2 ? -1 : 1

  // 素材框：新出来的从中心长出来、走掉的缩回中心
  let matBox: Box | null = null
  let matK = -1
  let matT0 = cur.t
  if (lc.mat && cur.mat >= 0) {
    matK = cur.mat
    if (lp.mat && prev && prev.mat >= 0) matBox = lerpBox(lp.mat, lc.mat, p)
    else {
      const q = easeOut(clamp01((raw - 0.55) / 0.45))
      matT0 = cur.t + morph * 0.55
      matBox = q > 0 ? lerpBox(collapse(lc.mat), lc.mat, q) : null
      if (!matBox) matK = -1
    }
  } else if (lp.mat && prev && prev.mat >= 0 && raw < 0.4) {
    matK = prev.mat
    matT0 = prev.t
    matBox = lerpBox(lp.mat, collapse(lp.mat), easeInOut(raw / 0.4))
  }
  const free = lc.free && p > 0.5 ? lc.free : null

  // ── 纸 ──
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, W, H)

  // ── 标题框 ──
  if (title) {
    const k = easeOut(clamp01(t / 0.55))
    frameLine(ctx, titleZ, S, 11 + bs, ink, 'double', k)
    const chars = Array.from(title)
    const n = Math.ceil(chars.length * clamp01((t - 0.15) / 0.6))
    let fs = titleZ.h * 0.62
    ctx.font = effectFont(font, fs)
    const tw = ctx.measureText(title).width
    if (tw > titleZ.w * 0.86) fs *= (titleZ.w * 0.86) / tw
    ctx.font = effectFont(font, fs)
    ctx.fillStyle = ink
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    const fw = ctx.measureText(title).width
    ctx.fillText(chars.slice(0, n).join(''), titleZ.x + (titleZ.w - fw) / 2, titleZ.y + titleZ.h * 0.53)
  }

  // ── 主画面框：手绘背景 / 原画 → 框线 → 人（可以出框）→ 补画下边 ──
  const kMain = easeOut(clamp01((t - 0.08) / 0.6))
  const lace = wstr(v, 'lace', 'sketch')
  const bgSel = wstr(v, 'bg', 'auto')
  const BGS = ['leaves', 'block', 'hatch', 'stipple']
  const bgOf = (i: number): string => (bgSel === 'auto' ? BGS[i % BGS.length] : bgSel)
  const inner = grow(F, -S * 0.004)
  const paintBg = (kind: string, a: number): void => {
    if (a <= 0.01 || kind === 'none') return
    ctx.save()
    ctx.globalAlpha = a
    ctx.beginPath()
    ctx.rect(inner.x, inner.y, inner.w, inner.h)
    ctx.clip()
    if (kind === 'block') {
      // 平涂色块：下半截一大块墨色（顶边手绘抖动），上面零星几笔排线
      const y0 = F.y + F.h * 0.5
      const edge = wobPts(F.x - S * 0.02, y0, F.x + F.w + S * 0.02, y0 + S * 0.006, 77, S * 0.004, 10)
      ctx.fillStyle = ink
      ctx.beginPath()
      ctx.moveTo(edge[0][0], edge[0][1])
      for (const q of edge) ctx.lineTo(q[0], q[1])
      ctx.lineTo(F.x + F.w + S * 0.02, F.y + F.h + 2)
      ctx.lineTo(F.x - S * 0.02, F.y + F.h + 2)
      ctx.closePath()
      ctx.fill()
      ctx.strokeStyle = ink
      ctx.lineWidth = Math.max(1, S * 0.003)
      ctx.lineCap = 'round'
      for (let i = 0; i < 9; i += 1) {
        const x = F.x + F.w * (0.06 + i * 0.11)
        strokePts(ctx, wobPts(x, F.y + F.h * 0.12, x + S * 0.03, F.y + F.h * 0.3, 140 + i, S * 0.002, 3), 1)
      }
    } else {
      const pc = patternOf(kind, W, H, S, content, ink, paper)
      if (pc) ctx.drawImage(pc, 0, 0)
    }
    ctx.restore()
  }
  if (cutout) {
    const ia = clamp01((t - 0.2) / 0.45)
    if (prev && p < 1) {
      paintBg(bgOf(si - 1), ia * (1 - p))
      paintBg(bgOf(si), ia * p)
    } else paintBg(bgOf(si), ia)
  } else {
    // 原画：抠了像但选了窗，把原画垫在下面
    ctx.save()
    ctx.beginPath()
    ctx.rect(inner.x, inner.y, inner.w, inner.h)
    ctx.clip()
    ctx.globalAlpha = clamp01((t - 0.1) / 0.35)
    ctx.setTransform(place.s, 0, 0, place.s, place.tx, place.ty)
    const op = matted ? pictOf(tools.image(wstr(v, '__orig', '')) ?? null) : null
    if (op) ctx.drawImage(op.img, box.x, box.y, box.w, box.h)
    ctx.drawImage(snap, 0, 0)
    ctx.restore()
    const tone = wstr(v, 'tone', 'color')
    if (tone !== 'color') toneInk(ctx, inner, tone, ink, paper, 3)
  }
  frameLine(ctx, F, S, 21 + bs, ink, lace, kMain)

  if (cutout) {
    personCv = canvasOf(personCv, W, H)
    const pg = personCv.getContext('2d')
    if (pg) {
      pg.setTransform(1, 0, 0, 1, 0, 0)
      pg.clearRect(0, 0, W, H)
      pg.save()
      // 头发可以出框（上面和两边多出一点），下面被框底裁掉
      const bo = breakout ? S * 0.05 : 0
      pg.beginPath()
      pg.rect(F.x - bo, F.y - bo * 1.6, F.w + bo * 2, F.h + bo * 1.6)
      pg.clip()
      pg.setTransform(place.s, 0, 0, place.s, place.tx, place.ty)
      pg.drawImage(snap, 0, 0)
      pg.restore()
      const tone = wstr(v, 'tone', 'color')
      if (tone !== 'color') toneInk(pg, grow(F, S * 0.06), tone, ink, paper, 5)
      const pa = clamp01((t - 0.12) / 0.4)
      const rise = (1 - easeOut(clamp01((t - 0.12) / 0.5))) * S * 0.06
      ctx.save()
      ctx.globalAlpha = pa
      ctx.translate(0, rise)
      if (boolParam(v, 'outline', true)) {
        // 手绘墨线：人形往八个方向挪一点叠出来（每次重描半径不一样），alpha 过阈值就是实的
        edgeCv = canvasOf(edgeCv, W, H)
        const eg = edgeCv.getContext('2d', { willReadFrequently: true })
        if (eg) {
          eg.setTransform(1, 0, 0, 1, 0, 0)
          eg.clearRect(0, 0, W, H)
          const r = Math.max(1.5, S * 0.0055)
          for (let a = 0; a < 8; a += 1) {
            const rr = r * (0.75 + hash(bs + a * 1.9) * 0.6)
            eg.drawImage(personCv, Math.cos((a / 8) * Math.PI * 2) * rr, Math.sin((a / 8) * Math.PI * 2) * rr)
          }
          const zone = grow(F, S * 0.08)
          const x0 = Math.max(0, Math.floor(zone.x))
          const y0 = Math.max(0, Math.floor(zone.y))
          const zw = Math.min(W - x0, Math.ceil(zone.w))
          const zh = Math.min(H - y0, Math.ceil(zone.h))
          if (zw > 2 && zh > 2) {
            const img = eg.getImageData(x0, y0, zw, zh)
            const d = img.data
            const [ir, ig, ib] = hex(ink)
            for (let q = 0; q < d.length; q += 4) {
              const on = d[q + 3] > 100
              d[q] = ir
              d[q + 1] = ig
              d[q + 2] = ib
              d[q + 3] = on ? 255 : 0
            }
            eg.putImageData(img, x0, y0)
          }
          ctx.drawImage(edgeCv, 0, 0)
        }
      }
      ctx.drawImage(personCv, 0, 0)
      ctx.restore()
    }
    // 人压住了框底那条线：补画一遍（身子是被框底裁断的）
    frameLine(ctx, F, S, 21 + bs, ink, lace, kMain, 2)
  }

  // ── 主画面框边上的竖条（墨色竖条、纸色字，压在框边上，碰到脸就不画） ──
  const side = wstr(v, 'side', '色号日记').trim()
  let sideBox: Box | null = null
  if (side && F.h > H * 0.3) {
    const chars = Array.from(side).slice(0, 8)
    const fs = S * 0.05
    const sw = fs * 1.55
    const sh = Math.min(F.h * 0.7, chars.length * fs * 1.08 + fs * 0.9)
    const sx = away > 0 ? F.x + F.w - sw * 0.55 : F.x - sw * 0.45
    const sb: Box = { x: sx, y: F.y + F.h * 0.06, w: sw, h: sh }
    if (!hit(sb, faceGuard) && !(matBox && hit(sb, matBox))) {
      sideBox = sb
      const k = easeOut(clamp01((t - 0.5) / 0.45))
      const hh = sb.h * k
      ctx.fillStyle = ink
      const edge = wobPts(sb.x, sb.y, sb.x + sb.w, sb.y + S * 0.003, 31 + bs, S * 0.002, 3)
      ctx.beginPath()
      ctx.moveTo(edge[0][0], edge[0][1])
      for (const q of edge) ctx.lineTo(q[0], q[1])
      ctx.lineTo(sb.x + sb.w, sb.y + hh)
      ctx.lineTo(sb.x, sb.y + hh)
      ctx.closePath()
      ctx.fill()
      ctx.save()
      ctx.beginPath()
      ctx.rect(sb.x, sb.y, sb.w, hh)
      ctx.clip()
      ctx.fillStyle = paper
      ctx.font = effectFont(font, fs)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const cjk = /[\u3400-\u9fff\u3040-\u30ff]/.test(side)
      if (cjk) chars.forEach((ch, i) => ctx.fillText(ch, sb.x + sb.w / 2, sb.y + fs * 0.95 + i * fs * 1.08))
      else {
        ctx.translate(sb.x + sb.w / 2, sb.y + sb.h / 2)
        ctx.rotate(Math.PI / 2)
        ctx.fillText(side, 0, 0)
      }
      ctx.restore()
    }
  }

  // ── 素材框：框线一笔画出来，画面从左往右「画」进来 ──
  if (matBox && matBox.w > 4 && matBox.h > 4) {
    const mb = matBox
    // 素材片段一结束引擎就不给画面了：留一张最后的画面，收框那一下还是这张素材
    const mkey = `${item.id}:${matK}`
    let pict = pictAt(matK)
    if (pict) {
      const sc = Math.min(1, 640 / Math.max(pict.iw, pict.ih))
      const cw = Math.max(2, Math.round(pict.iw * sc))
      const ch = Math.max(2, Math.round(pict.ih * sc))
      const keep = canvasOf(lastPict.get(mkey) ?? null, cw, ch)
      const kg = keep.getContext('2d')
      if (kg) {
        kg.setTransform(1, 0, 0, 1, 0, 0)
        kg.clearRect(0, 0, cw, ch)
        kg.drawImage(pict.img, 0, 0, cw, ch)
        lastPict.delete(mkey)
        lastPict.set(mkey, keep)
        if (lastPict.size > 12) lastPict.delete(lastPict.keys().next().value as string)
      }
    } else {
      const keep = lastPict.get(mkey)
      if (keep) pict = { img: keep, iw: keep.width, ih: keep.height }
    }
    const since = t - matT0
    const kf = easeOut(clamp01(since / 0.45))
    const reveal = easeInOut(clamp01((since - 0.2) / 0.5))
    ctx.fillStyle = paper
    ctx.fillRect(mb.x, mb.y, mb.w, mb.h)
    const mi = grow(mb, -S * 0.004)
    if (pict && reveal > 0) {
      matCv = canvasOf(matCv, W, H)
      const mg = matCv.getContext('2d', { willReadFrequently: true })
      if (mg) {
        mg.setTransform(1, 0, 0, 1, 0, 0)
        mg.clearRect(0, 0, W, H)
        const s = Math.max(mi.w / pict.iw, mi.h / pict.ih)
        mg.save()
        mg.beginPath()
        mg.rect(mi.x, mi.y, mi.w, mi.h)
        mg.clip()
        mg.drawImage(pict.img, mi.x + mi.w / 2 - (pict.iw * s) / 2, mi.y + mi.h / 2 - (pict.ih * s) / 2, pict.iw * s, pict.ih * s)
        mg.restore()
        toneInk(mg, mi, wstr(v, 'mtone', 'color'), ink, paper, 7)
        const rw = mi.w * reveal
        ctx.drawImage(matCv, mi.x, mi.y, rw, mi.h, mi.x, mi.y, rw, mi.h)
        if (reveal < 1) {
          // 画的那一头：几笔斜排线
          ctx.save()
          ctx.beginPath()
          ctx.rect(mi.x, mi.y, mi.w, mi.h)
          ctx.clip()
          ctx.strokeStyle = ink
          ctx.lineWidth = Math.max(1, S * 0.003)
          ctx.lineCap = 'round'
          const fx = mi.x + rw
          for (let i = 0; i < 14; i += 1) {
            const y = mi.y + (i / 14) * mi.h
            strokePts(ctx, wobPts(fx - S * 0.03, y + S * 0.03, fx + S * 0.01, y - S * 0.01, 300 + i + bs, S * 0.002, 2))
          }
          ctx.restore()
        }
      }
    } else if (!pict) {
      // 素材片段已经结束（引擎不再给画面）：框里画一片斜排线，不留空
      const pc = patternOf('hatch', W, H, S, content, ink, paper)
      if (pc) {
        ctx.save()
        ctx.beginPath()
        ctx.rect(mi.x, mi.y, mi.w, mi.h)
        ctx.clip()
        ctx.globalAlpha = 0.6
        ctx.drawImage(pc, 0, 0)
        ctx.restore()
      }
    }
    frameLine(ctx, mb, S, 61 + matK * 7 + bs, ink, wstr(v, 'mlace', 'scallop'), kf)
  }

  // ── 重点字标签：墨色框、纸色字，歪一点贴着；先放空当里，没空当就贴主画面框的角（不压脸、不压素材框） ──
  const words: Array<{ t: number; text: string }> = []
  for (const part of wstr(v, 'words', '').split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+(.+)$/)
    if (m) words.push({ t: parseFloat(m[1]), text: m[2].trim() })
  }
  words.sort((a, b) => a.t - b.t)
  let wordBox: Box | null = null
  const wi = words.findIndex((w2, i) => t >= w2.t && t < Math.min(w2.t + hold, words[i + 1]?.t ?? Infinity))
  if (wi >= 0) {
    const w2 = words[wi]
    const len = Array.from(w2.text).length
    let fs = S * (len <= 3 ? 0.085 : len <= 6 ? 0.065 : 0.05)
    ctx.font = effectFont(font, fs)
    let tw = ctx.measureText(w2.text).width
    const maxW = (free ? free.w : W * 0.6) * 0.9
    if (tw + fs > maxW) {
      fs *= maxW / (tw + fs)
      ctx.font = effectFont(font, fs)
      tw = ctx.measureText(w2.text).width
    }
    const bw = tw + fs * 1.1
    const bh = fs * 1.6
    const cands: Box[] = []
    if (free) cands.push({ x: free.x + (free.w - bw) / 2, y: free.y + (free.h - bh) / 2, w: bw, h: bh })
    const fx0 = away > 0 ? F.x + F.w - bw + S * 0.03 : F.x - S * 0.03
    const fx1 = away > 0 ? F.x - S * 0.03 : F.x + F.w - bw + S * 0.03
    cands.push(
      { x: fx0, y: F.y + F.h * 0.62, w: bw, h: bh },
      { x: fx0, y: F.y + F.h * 0.4, w: bw, h: bh },
      { x: fx1, y: F.y + F.h * 0.8, w: bw, h: bh },
      { x: fx0, y: F.y - bh * 0.4, w: bw, h: bh },
      { x: fx1, y: F.y - bh * 0.4, w: bw, h: bh }
    )
    const wb = cands.find((c2) => !hit(c2, faceGuard) && !(matBox && hit(c2, matBox)) && !(sideBox && hit(c2, sideBox)) && c2.y + c2.h < subZ.y)
    if (wb) {
      wordBox = wb
      const e = clamp01((t - w2.t) / 0.4)
      const k = easeBack(e)
      const rot = (hash(wi * 3.7 + 1) - 0.5) * 0.12
      ctx.save()
      ctx.translate(wb.x + wb.w / 2, wb.y + wb.h / 2)
      ctx.rotate(rot)
      ctx.scale(k, k)
      // 底下错开一块淡墨色排线影子
      ctx.fillStyle = th.tint
      ctx.fillRect(-wb.w / 2 + S * 0.012, -wb.h / 2 + S * 0.012, wb.w, wb.h)
      ctx.fillStyle = ink
      ctx.fillRect(-wb.w / 2, -wb.h / 2, wb.w, wb.h)
      frameLine(ctx, { x: -wb.w / 2 + S * 0.007, y: -wb.h / 2 + S * 0.007, w: wb.w - S * 0.014, h: wb.h - S * 0.014 }, S, 81 + wi + bs, paper, 'sketch', 1)
      ctx.fillStyle = paper
      ctx.font = effectFont(font, fs)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(w2.text, 0, fs * 0.04)
      ctx.restore()
    }
  }

  // ── 字幕框：手绘框 + 一个小尾巴指向人；**词** 垫一块墨色 ──
  const kSub = easeOut(clamp01((t - 0.25) / 0.5))
  frameLine(ctx, subZ, S, 41 + bs, ink, 'sketch', kSub)
  if (kSub > 0.6) {
    // 小尾巴（像对话框）
    const tx = clamp(face.x + face.w / 2, subZ.x + S * 0.08, subZ.x + subZ.w - S * 0.08)
    ctx.save()
    ctx.strokeStyle = ink
    ctx.lineWidth = Math.max(1.2, S * 0.0042)
    ctx.lineCap = 'round'
    ctx.fillStyle = paper
    ctx.beginPath()
    ctx.moveTo(tx - S * 0.025, subZ.y + 1)
    ctx.lineTo(tx + S * 0.004, subZ.y - S * 0.032)
    ctx.lineTo(tx + S * 0.018, subZ.y + 1)
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(tx - S * 0.025, subZ.y)
    ctx.lineTo(tx + S * 0.004, subZ.y - S * 0.032)
    ctx.lineTo(tx + S * 0.018, subZ.y)
    ctx.stroke()
    ctx.restore()
  }
  // 选了别的字幕动画就照它画在字幕框里（手绘框和小尾巴照常画）
  const fxDone = trySubFx(ctx, v, subZ, { fg: ink, hl: '#1a1a1a', family: font, size: S * (land ? 0.046 : 0.052) })
  if (sub && !fxDone) {
    const chars = markup(sub)
    const n = Math.ceil(chars.length * clamp01((subT - 0.03) / 0.28))
    let fs = S * (land ? 0.046 : 0.052)
    const maxW = subZ.w - S * 0.06
    ctx.font = effectFont(font, fs)
    const text = chars.map((c2) => c2.ch).join('')
    const tw = ctx.measureText(text).width
    let lines = [chars]
    if (tw > maxW) {
      if (tw * 0.8 > maxW && chars.length > 6) {
        const mid = Math.ceil(chars.length / 2)
        lines = [chars.slice(0, mid), chars.slice(mid)]
        const w1 = Math.max(...lines.map((ln) => ctx.measureText(ln.map((c2) => c2.ch).join('')).width))
        fs *= Math.min(1, maxW / w1, (subZ.h * 0.42) / fs)
      } else fs *= maxW / tw
    }
    ctx.font = effectFont(font, fs)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    let shown = n
    lines.forEach((ln, li) => {
      const lw2 = ctx.measureText(ln.map((c2) => c2.ch).join('')).width
      let x = subZ.x + (subZ.w - lw2) / 2
      const y = subZ.y + subZ.h / 2 + (li - (lines.length - 1) / 2) * fs * 1.22
      for (const c2 of ln) {
        const cw = ctx.measureText(c2.ch).width
        if (shown > 0) {
          if (c2.accent) {
            ctx.fillStyle = ink
            ctx.fillRect(x - 1, y - fs * 0.6, cw + 2, fs * 1.2)
            ctx.fillStyle = paper
          } else ctx.fillStyle = ink
          ctx.fillText(c2.ch, x, y + fs * 0.04)
        }
        shown -= 1
        x += cw
      }
    })
  }

  // ── 空白处的涂鸦：在所有框外面找空地（不压脸），按目标版式算好再淡入，换版式时旧的淡出 ──
  const dens = clamp01(wnum(v, 'doodle', 0.6))
  const dwords = wstr(v, 'doodles', 'MIAU|wow')
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean)
  const doodlesOf = (L: { main: Box; mat: Box | null; free: Box | null }, keepFree: boolean): Doodle[] => {
    if (dens <= 0) return []
    const pl = placeIn(L.main)
    const fg: Box = { x: pl.face.x - S * 0.03, y: pl.face.y - pl.face.h * 0.4, w: pl.face.w + S * 0.06, h: pl.face.h * 1.6 }
    const occ: Box[] = [grow(L.main, breakout && cutout ? S * 0.03 : S * 0.012), grow(subZ, S * 0.035), fg]
    if (title) occ.push(grow(titleZ, S * 0.01))
    if (L.mat) occ.push(grow(L.mat, S * 0.02))
    if (keepFree && L.free) occ.push(L.free)
    const step = S * 0.04
    const pts: Array<{ x: number; y: number; c: number; h: number }> = []
    let id = 0
    for (let y = S * 0.025; y < H - S * 0.02; y += step) {
      for (let x = S * 0.025; x < W - S * 0.02; x += step) {
        id += 1
        const jx = x + (hash(id * 1.37) - 0.5) * step * 0.6
        const jy = y + (hash(id * 2.11) - 0.5) * step * 0.6
        let c = Math.min(jx, jy, W - jx, H - jy)
        for (const o of occ) {
          const dx = Math.max(o.x - jx, 0, jx - (o.x + o.w))
          const dy = Math.max(o.y - jy, 0, jy - (o.y + o.h))
          c = Math.min(c, Math.hypot(dx, dy))
        }
        if (c > S * 0.016) pts.push({ x: jx, y: jy, c, h: hash(id * 3.71 + 0.5) })
      }
    }
    pts.sort((a, b) => a.h - b.h)
    const out: Doodle[] = []
    const maxN = Math.round(3 + dens * 16)
    const KINDS: DKind[] = ['spark', 'spark', 'star', 'swirl', 'heart', 'flower', 'dots', 'cross', 'squig']
    let big = 0
    for (const q of pts) {
      if (out.length >= maxN) break
      const r = Math.min(q.c * 0.85, S * 0.07)
      if (out.some((o) => Math.hypot(o.x - q.x, o.y - q.y) < o.r + r + S * 0.02)) continue
      let kind = KINDS[Math.floor(q.h * 977) % KINDS.length]
      let word = ''
      if (r > S * 0.05 && big < 2) {
        kind = big === 0 ? 'cat' : dwords.length ? 'word' : 'flower'
        word = dwords.length ? dwords[(big + Math.floor(q.h * 10)) % dwords.length] : ''
        big += 1
      }
      out.push({ kind, x: q.x, y: q.y, r: kind === 'cat' ? r * 0.9 : r, seed: Math.floor(q.h * 1000), word })
    }
    return out
  }
  const drawDoodles = (ds: Doodle[], a: number): void => {
    ds.forEach((d, i) => {
      const e = clamp01((t - 0.55 - i * 0.06) / 0.3)
      if (e <= 0 || a <= 0.01) return
      const k = easeBack(e)
      ctx.save()
      ctx.globalAlpha = a * clamp01(e * 2)
      ctx.translate(d.x, d.y)
      ctx.scale(k, k)
      ctx.translate(-d.x, -d.y)
      doodle(ctx, d, S, ink, paper, font, bs)
      ctx.restore()
    })
  }
  // 空当里有重点字 / 信息卡时空当不画涂鸦
  const curDs = doodlesOf(lc, (!!wordBox || cardK > 0) && !!free)
  if (prev && p < 1) {
    drawDoodles(doodlesOf(lp, false), 1 - clamp01(p * 2))
    drawDoodles(curDs, clamp01(p * 2 - 1))
  } else drawDoodles(curDs, 1)

  // ── 右下角签名 ──
  const sign = wstr(v, 'sign', '').trim()
  if (sign) {
    ctx.save()
    ctx.fillStyle = ink
    ctx.font = effectFont(font, S * 0.028)
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.globalAlpha = clamp01((t - 0.8) / 0.4)
    ctx.translate(W - M, H - M * 0.48)
    ctx.rotate(-0.04)
    ctx.fillText(sign, 0, 0)
    ctx.restore()
  }

  // ── 纸纹 ──
  const gr = clamp01(wnum(v, 'grain', 0.5))
  const tile = gr > 0.01 ? grainTile() : null
  if (tile) {
    const pat = ctx.createPattern(tile, 'repeat')
    if (pat) {
      ctx.globalCompositeOperation = 'multiply'
      ctx.globalAlpha = gr
      ctx.fillStyle = pat
      ctx.fillRect(0, 0, W, H)
    }
  }
  ctx.restore()
}

export const EB3SKETCH_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-sketch': withCards(paintSketch, { paper: '#fbfaf5', edge: '#1d4ed8', fg: '#1d4ed8', accent: '#1d4ed8', tilt: -0.02 }, 'words')
}

/** 效果面板缩略图：米色纸 + 蓝色手绘框 + 一块排线 + 两颗星 */
export function paintEb3SketchThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3SKETCH_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const ink = THEMES.cobalt.ink
  ctx.save()
  ctx.fillStyle = '#efe9dc'
  ctx.fillRect(0, 0, W, H)
  const m = S * 0.1
  const a: Box = { x: m, y: m, w: W * 0.5 - m, h: H * 0.42 }
  const b: Box = { x: m, y: m + H * 0.42 + S * 0.06, w: W - m * 2, h: H - m * 2 - H * 0.42 - S * 0.06 }
  ctx.strokeStyle = ink
  ctx.lineWidth = Math.max(1, S * 0.012)
  ctx.lineCap = 'round'
  for (let x = a.x; x < a.x + a.w; x += S * 0.05) {
    ctx.beginPath()
    ctx.moveTo(x, a.y + a.h)
    ctx.lineTo(Math.min(a.x + a.w, x + a.h * 0.5), a.y)
    ctx.stroke()
  }
  frameLine(ctx, a, S * 3, 1, ink, 'sketch')
  ctx.fillStyle = ink
  ctx.fillRect(b.x, b.y + b.h * 0.5, b.w, b.h * 0.5)
  frameLine(ctx, b, S * 3, 2, ink, 'sketch')
  doodle(ctx, { kind: 'spark', x: W * 0.75, y: H * 0.22, r: S * 0.14, seed: 3, word: '' }, S * 3, ink, '#efe9dc', 'marker', 0)
  ctx.restore()
  return true
}
