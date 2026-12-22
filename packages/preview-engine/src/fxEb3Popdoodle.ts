/**
 * 视频效果「多层版式」：第二十九种剪辑风格「彩色涂鸦边」（fx-eb3-popdoodle）。
 *
 * 照两张参考图（米色底上一格格圆角细框照片，框边、框角和背景边上挤满了平涂高饱和、深棕粗描边的卡通涂鸦：
 * 草莓、柠檬片、饮料杯、椒盐卷饼、雪糕筒、甜甜圈、胶囊、闪星、炸裂星、果酱滴、波浪薯片、白云、小圆点……
 * 有的压在框线上、一半进框一半在外，有的散在背景边上，中间留给人）提炼：
 * - **主画面 / 素材都在圆角细框里**（不抠像）。平时一格整幅；讲到素材时变成两格（上下 / 左右），格子连续变形过去。
 * - **涂鸦只长在边上**：框角、框线上（压住框线，最多一小半伸进框里）、背景四周和格子之间的缝；
 *   每格中间一大块、画面正中、人脸、字幕、重点词贴纸都不许有涂鸦（会自动让开，压到字的那几个先缩回去）。
 * - 涂鸦是程序画的矢量图（不用素材）：平涂色块 + 深棕粗描边 + 错开的深色投影，一顿一顿地「沸腾」（定格动画式抖动），
 *   轻轻摇晃；隔一阵个别位置的涂鸦缩回去、换一个新的弹出来；换版式时整批弹走再弹出新的一批。
 * - 字幕是最下面一条抖音美好体的贴纸字（白字 / 彩色字 + 深棕描边 + 投影），一个字一个字弹出来；
 *   重点词是压在主画面框角上的彩色胶囊贴纸（挑不压脸的那个角）。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { trySubFx } from './fxEb3Subs'
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, pictOf, sec, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

export const EB3POP_KINDS = [
  'strawberry',
  'lemon',
  'cup',
  'pretzel',
  'cone',
  'donut',
  'capsule',
  'heart',
  'flower',
  'bolt',
  'sparkle',
  'burst',
  'blob',
  'squiggle',
  'cloud'
] as const
type Kind = (typeof EB3POP_KINDS)[number]

export const EB3POP_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-popdoodle',
    name: '彩色涂鸦边（整片：主画面 / 素材在圆角细框里，框角、框线上和背景四周长满平涂粗描边的卡通涂鸦（草莓、柠檬、饮料杯、闪星、果酱滴…），中间和脸、字都空着；讲到素材变成两格；字幕是底下的贴纸字。加在口播片段上）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('words', '重点词贴纸（「秒 文字」用 | 分隔，压在主画面框角上，停 hold 秒；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      T('tag', '常驻的小贴纸（压在框的一个角上；空 = 不要）', ''),
      T('kinds', '用哪些涂鸦（逗号分隔，空 = 全部）：strawberry lemon cup pretzel cone donut capsule heart flower bolt sparkle burst blob squiggle cloud', ''),
      Sel('theme', '底色', 'look', 'cream', [
        ['cream', '米色纸（默认）'],
        ['sky', '天蓝 + 白云'],
        ['mint', '薄荷绿'],
        ['pink', '浅粉']
      ]),
      R('density', '涂鸦多少', 'look', 0.3, 2, 0.01, 1),
      R('size', '涂鸦大小', 'look', 0.5, 1.8, 0.01, 1),
      R('inset', '最多伸进框里多少（× 涂鸦大小）', 'look', 0, 0.8, 0.01, 0.45),
      R('boil', '沸腾抖动（0 = 不抖）', 'anim', 0, 1, 0.01, 0.6),
      sec(R('every', '个别涂鸦隔多久换一个（0 = 不换）', 'anim', 0, 20, 0.1, 4)),
      B('shadow', '涂鸦的深色投影', 'look', true),
      B('dots', '背景小圆点', 'look', true),
      R('round', '框的圆角', 'look', 0, 0.08, 0.001, 0.028),
      Sel('stack', '有素材时两格怎么排（竖屏）', 'look', 'auto', [
        ['auto', '轮着来（默认）'],
        ['matTop', '素材在上'],
        ['mainTop', '主画面在上']
      ]),
      R('faceY', '框里脸的高度位置（× 框高）', 'transform', 0.2, 0.6, 0.01, 0.36),
      B('subs', '收时间线上的字幕（画成底下的贴纸字）', 'look', true),
      R('subSize', '字幕大小', 'look', 0.6, 1.5, 0.01, 1),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（进第二格，按素材起点出现）`)),
      sec(R('hold', '一张素材 / 一个重点词最多停多久', 'anim', 0.8, 12, 0.01, 3)),
      sec(R('morph', '换版式变形用时', 'anim', 0.15, 1.5, 0.01, 0.5)),
      R('seed', '换一种摆法', 'anim', 0, 99, 1, 7)
    ]
  }
]

export const EB3POP_IDS: ReadonlySet<string> = new Set(EB3POP_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }

// ── 颜色 ────────────────────────────────────────────────────────────

const LINE = '#2b1c16'
const COL = {
  lemon: '#ffd83b',
  orange: '#ff9b38',
  red: '#ff4a3a',
  pink: '#ff9fd2',
  green: '#6fd64a',
  lime: '#c9f24b',
  sky: '#8edcff',
  blue: '#3f7bff',
  white: '#ffffff',
  cream: '#fff6dc'
}
const BRIGHT = [COL.lemon, COL.orange, COL.red, COL.pink, COL.green, COL.lime, COL.sky, COL.blue]
const THEMES: Record<string, { bg: string; dot: string[] }> = {
  cream: { bg: '#e9e6d4', dot: [COL.red, COL.pink, COL.sky, COL.orange, COL.lime] },
  sky: { bg: '#a6e1ff', dot: [COL.white, COL.lemon, COL.pink, COL.orange] },
  mint: { bg: '#cfeedd', dot: [COL.red, COL.pink, COL.lemon, COL.blue] },
  pink: { bg: '#ffe1ee', dot: [COL.red, COL.sky, COL.lemon, COL.green] }
}

// ── 随机 ────────────────────────────────────────────────────────────

function rngOf(seed: number): () => number {
  let a = (Math.floor(seed * 7919) ^ 0x9e3779b9) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let x = a
    x = Math.imul(x ^ (x >>> 15), x | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}
const h01 = (a: number, b = 0): number => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return x - Math.floor(x)
}

// ── 涂鸦（单位坐标：大约在 [-1,1]² 里，画的时候按 r 缩放） ───────────────

/** fill：平涂块（先描粗边再填，块和块之间自然有一道描边）；tube：粗管子（先粗深色再细彩色）；detail：细节（不进投影） */
type Part = { p: Path2D; fill?: string; tube?: number; detail?: boolean; line?: number; noStroke?: boolean; evenodd?: boolean }

const P = (): Path2D => new Path2D()
function circle(x: number, y: number, r: number, p = P()): Path2D {
  p.moveTo(x + r, y)
  p.arc(x, y, r, 0, Math.PI * 2)
  return p
}
function ellipse(x: number, y: number, rx: number, ry: number, rot = 0, p = P()): Path2D {
  p.moveTo(x + Math.cos(rot) * rx, y + Math.sin(rot) * rx)
  p.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2)
  return p
}
/** 一圈点连成平滑的闭合曲线 */
function smooth(pts: Array<[number, number]>, p = P()): Path2D {
  const n = pts.length
  const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const m0 = mid(pts[n - 1], pts[0])
  p.moveTo(m0[0], m0[1])
  for (let i = 0; i < n; i += 1) {
    const c = pts[i]
    const m = mid(c, pts[(i + 1) % n])
    p.quadraticCurveTo(c[0], c[1], m[0], m[1])
  }
  p.closePath()
  return p
}
function poly(pts: Array<[number, number]>, p = P()): Path2D {
  p.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i += 1) p.lineTo(pts[i][0], pts[i][1])
  p.closePath()
  return p
}
function rrect(x: number, y: number, w: number, h: number, r: number, p = P()): Path2D {
  const rr = Math.min(r, w / 2, h / 2)
  p.moveTo(x + rr, y)
  p.arcTo(x + w, y, x + w, y + h, rr)
  p.arcTo(x + w, y + h, x, y + h, rr)
  p.arcTo(x, y + h, x, y, rr)
  p.arcTo(x, y, x + w, y, rr)
  p.closePath()
  return p
}

/** 每种涂鸦的部件；c = 这一个的主色（随机挑的），rnd = 这一个自己的随机数 */
function partsOf(kind: Kind, c: string, rnd: () => number): Part[] {
  switch (kind) {
    case 'strawberry': {
      const body = P()
      body.moveTo(-0.78, -0.3)
      body.bezierCurveTo(-0.95, 0.35, -0.3, 0.95, 0, 1)
      body.bezierCurveTo(0.3, 0.95, 0.95, 0.35, 0.78, -0.3)
      body.bezierCurveTo(0.55, -0.72, -0.55, -0.72, -0.78, -0.3)
      body.closePath()
      const leaf = P()
      for (let i = 0; i < 5; i += 1) {
        const a = -Math.PI / 2 + (i - 2) * 0.62
        ellipse(Math.cos(a) * 0.32, -0.55 + Math.sin(a) * 0.18, 0.34, 0.12, a, leaf)
      }
      const seeds = P()
      for (const [x, y] of [[-0.42, -0.1], [0, -0.18], [0.42, -0.1], [-0.25, 0.25], [0.22, 0.25], [0, 0.6], [-0.5, 0.25], [0.5, 0.25]]) ellipse(x, y, 0.05, 0.08, 0, seeds)
      return [{ p: body, fill: COL.red }, { p: leaf, fill: COL.green }, { p: seeds, fill: COL.lemon, detail: true, noStroke: true }]
    }
    case 'lemon': {
      const rind = P()
      rind.moveTo(-1, 0.25)
      rind.arc(0, 0.25, 1, Math.PI, 0)
      rind.closePath()
      const flesh = P()
      flesh.moveTo(-0.8, 0.25)
      flesh.arc(0, 0.25, 0.8, Math.PI, 0)
      flesh.closePath()
      const seg = P()
      for (let i = 1; i < 4; i += 1) {
        const a = Math.PI + (i * Math.PI) / 4
        seg.moveTo(0, 0.25)
        seg.lineTo(Math.cos(a) * 0.8, 0.25 + Math.sin(a) * 0.8)
      }
      const seeds = P()
      for (const [x, y] of [[-0.4, -0.05], [0.05, -0.3], [0.45, -0.02]]) ellipse(x, y, 0.06, 0.1, 0.4, seeds)
      return [{ p: rind, fill: COL.orange === c ? COL.orange : COL.lemon }, { p: flesh, fill: '#ffeb7a' }, { p: seg, line: 0.6, detail: true }, { p: seeds, fill: COL.white, detail: true, noStroke: true }]
    }
    case 'cup': {
      const body = poly([[-0.55, -0.55], [0.55, -0.55], [0.42, 0.98], [-0.42, 0.98]])
      const juice = poly([[-0.5, -0.05], [0.5, -0.05], [0.42, 0.98], [-0.42, 0.98]])
      const lid = rrect(-0.68, -0.78, 1.36, 0.26, 0.1)
      const straw = P()
      straw.moveTo(0.05, -0.75)
      straw.lineTo(0.38, -1.25)
      const logo = ellipse(0, 0.35, 0.22, 0.18)
      return [
        { p: straw, tube: 0.16, fill: COL.green },
        { p: body, fill: '#f5f7f2' },
        { p: juice, fill: c === COL.lemon ? COL.lemon : COL.pink },
        { p: lid, fill: COL.white },
        { p: logo, line: 0.6, detail: true }
      ]
    }
    case 'pretzel': {
      const p = P()
      p.moveTo(-0.62, 0.6)
      p.bezierCurveTo(-1.25, -0.15, -0.55, -0.98, 0, -0.32)
      p.bezierCurveTo(0.55, -0.98, 1.25, -0.15, 0.62, 0.6)
      p.moveTo(-0.62, 0.6)
      p.lineTo(0.42, -0.18)
      p.moveTo(0.62, 0.6)
      p.lineTo(-0.42, -0.18)
      return [{ p, tube: 0.3, fill: c === COL.lemon ? COL.lemon : COL.orange }]
    }
    case 'cone': {
      const body = poly([[-0.16, -1], [0.16, -1], [0.62, 0.72], [-0.62, 0.72]])
      const band = P()
      const at = (y: number): number => 0.16 + ((y + 1) / 1.72) * 0.46
      for (const [y0, y1] of [[-0.55, -0.3], [0.05, 0.3]]) poly([[-at(y0), y0], [at(y0), y0], [at(y1), y1], [-at(y1), y1]], band)
      const base = rrect(-0.88, 0.68, 1.76, 0.3, 0.08)
      return [{ p: base, fill: COL.orange }, { p: body, fill: COL.orange }, { p: band, fill: COL.white, detail: true }]
    }
    case 'donut': {
      const dough = P()
      circle(0, 0, 1, dough)
      circle(0, 0, 0.32, dough)
      const pts: Array<[number, number]> = []
      for (let i = 0; i < 14; i += 1) {
        const a = (i / 14) * Math.PI * 2
        const r = 0.84 - (i % 2 ? 0.08 : 0) - rnd() * 0.05
        pts.push([Math.cos(a) * r, Math.sin(a) * r])
      }
      const icing = smooth(pts)
      circle(0, 0, 0.4, icing)
      const spr = P()
      for (let i = 0; i < 9; i += 1) {
        const a = rnd() * Math.PI * 2
        const r = 0.5 + rnd() * 0.22
        const x = Math.cos(a) * r
        const y = Math.sin(a) * r
        const b = rnd() * Math.PI
        spr.moveTo(x - Math.cos(b) * 0.08, y - Math.sin(b) * 0.08)
        spr.lineTo(x + Math.cos(b) * 0.08, y + Math.sin(b) * 0.08)
      }
      return [{ p: dough, fill: '#f2b567', evenodd: true }, { p: icing, fill: c === COL.pink ? COL.pink : c === COL.sky ? COL.sky : COL.pink }, { p: spr, line: 1.1, detail: true }]
    }
    case 'capsule': {
      const a = rrect(-1, -0.42, 1, 0.84, 0.42)
      const b = rrect(0, -0.42, 1, 0.84, 0.42)
      const shine = ellipse(-0.55, -0.15, 0.22, 0.08)
      return [{ p: a, fill: c }, { p: b, fill: COL.white }, { p: shine, fill: COL.white, detail: true, noStroke: true }]
    }
    case 'heart': {
      const p = P()
      p.moveTo(0, 0.95)
      p.bezierCurveTo(-1.2, 0.1, -0.85, -0.95, 0, -0.42)
      p.bezierCurveTo(0.85, -0.95, 1.2, 0.1, 0, 0.95)
      p.closePath()
      return [{ p, fill: c === COL.lemon ? COL.red : c }, { p: ellipse(-0.42, -0.35, 0.16, 0.08, -0.6), fill: COL.white, detail: true, noStroke: true }]
    }
    case 'flower': {
      const petals = P()
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2
        circle(Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0.45, petals)
      }
      return [{ p: petals, fill: c === COL.lemon ? COL.white : c }, { p: circle(0, 0, 0.36), fill: COL.lemon }]
    }
    case 'bolt':
      return [{ p: poly([[0.15, -1], [-0.6, 0.12], [-0.05, 0.12], [-0.25, 1], [0.62, -0.18], [0.08, -0.18], [0.35, -1]]), fill: COL.lemon }]
    case 'sparkle': {
      const p = P()
      const k = 0.14
      p.moveTo(0, -1)
      p.quadraticCurveTo(k, -k, 1, 0)
      p.quadraticCurveTo(k, k, 0, 1)
      p.quadraticCurveTo(-k, k, -1, 0)
      p.quadraticCurveTo(-k, -k, 0, -1)
      p.closePath()
      return [{ p, fill: c === COL.blue ? COL.lime : c }]
    }
    case 'burst': {
      const n = 7 + Math.floor(rnd() * 4)
      const pts: Array<[number, number]> = []
      for (let i = 0; i < n * 2; i += 1) {
        const a = (i / (n * 2)) * Math.PI * 2 + rnd() * 0.12
        const r = i % 2 ? 0.42 + rnd() * 0.1 : 0.8 + rnd() * 0.22
        pts.push([Math.cos(a) * r, Math.sin(a) * r])
      }
      return [{ p: poly(pts), fill: c }]
    }
    case 'blob': {
      // 果酱滴：一团不规则的圆，底下拖两道滴下来的尾巴，左上一点高光
      const pts: Array<[number, number]> = []
      const n = 12
      const d1 = 3 + Math.floor(rnd() * 2)
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2
        let r = 0.68 + rnd() * 0.18
        if (i === d1 || i === d1 + 3) r = 1.15 + rnd() * 0.2
        pts.push([Math.cos(a) * r, Math.sin(a) * r * 0.82])
      }
      return [{ p: smooth(pts), fill: c }, { p: ellipse(-0.3, -0.3, 0.22, 0.1, -0.5), fill: COL.white, detail: true, noStroke: true }]
    }
    case 'squiggle': {
      const p = P()
      const steps = 5
      p.moveTo(-1, 0)
      for (let i = 0; i < steps; i += 1) {
        const x0 = -1 + (i * 2) / steps
        const x1 = -1 + ((i + 1) * 2) / steps
        p.quadraticCurveTo((x0 + x1) / 2, i % 2 ? 0.42 : -0.42, x1, 0)
      }
      return [{ p, tube: 0.34, fill: c === COL.blue ? COL.orange : c }]
    }
    case 'cloud': {
      const p = P()
      for (const [x, y, r] of [[-0.55, 0.12, 0.42], [-0.1, -0.12, 0.55], [0.45, 0.05, 0.45], [0.1, 0.3, 0.38], [-0.4, 0.35, 0.3]]) circle(x, y, r, p)
      return [{ p, fill: COL.white }]
    }
  }
}

/** 画一个涂鸦：center (x,y)，半径 r，转 rot；lw 屏幕像素描边 */
function drawDoodle(g: Ctx, parts: Part[], x: number, y: number, r: number, rot: number, lw: number, shadow: boolean): void {
  if (r < 1) return
  const l = lw / r
  g.save()
  g.translate(x, y)
  g.rotate(rot)
  g.scale(r, r)
  g.lineJoin = 'round'
  g.lineCap = 'round'
  if (shadow) {
    // 投影：整个剪影往右下错开，填深色
    g.save()
    g.translate(l * 1.6, l * 1.9)
    g.fillStyle = LINE
    g.strokeStyle = LINE
    for (const pt of parts) {
      if (pt.detail) continue
      if (pt.tube) {
        g.lineWidth = pt.tube + l * 2
        g.stroke(pt.p)
      } else {
        g.lineWidth = l * 2
        g.stroke(pt.p)
        g.fill(pt.p, pt.evenodd ? 'evenodd' : 'nonzero')
      }
    }
    g.restore()
  }
  for (const pt of parts) {
    if (pt.tube) {
      g.strokeStyle = LINE
      g.lineWidth = pt.tube + l * 2
      g.stroke(pt.p)
      g.strokeStyle = pt.fill ?? COL.orange
      g.lineWidth = pt.tube
      g.stroke(pt.p)
      continue
    }
    if (pt.line) {
      g.strokeStyle = LINE
      g.lineWidth = l * pt.line
      g.stroke(pt.p)
      continue
    }
    if (!pt.noStroke) {
      g.strokeStyle = LINE
      g.lineWidth = l * 2
      g.stroke(pt.p)
    }
    g.fillStyle = pt.fill ?? COL.white
    g.fill(pt.p, pt.evenodd ? 'evenodd' : 'nonzero')
  }
  g.restore()
}

// ── 版式 ────────────────────────────────────────────────────────────

type Role = 'main' | 'mat'
type Frame = Box & { role: Role }
type Lay = { name: string; frames: Frame[] }

/** 一个涂鸦的位置：挂在第几格的框线上（frame ≥ 0，u = 沿周长 0..1，n = 往框外偏多少 × r）或背景里（frame = -1，x / y 是画面 0..1） */
type Slot = { frame: number; u: number; n: number; x: number; y: number; r: number; rot: number; seed: number; delay: number; dot?: string }

const intersects = (a: Box, b: Box): boolean => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
const shrink = (b: Box, k: number): Box => ({ x: b.x + b.w * k, y: b.y + b.h * k, w: b.w * (1 - 2 * k), h: b.h * (1 - 2 * k) })
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k
const lerpBox = (a: Box, b: Box, k: number): Box => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k) })

/** 框线上沿周长 u 的点（从左上角顺时针）和朝外的法线 */
function perim(b: Box, u: number): { x: number; y: number; nx: number; ny: number } {
  const L = (b.w + b.h) * 2
  let d = (((u % 1) + 1) % 1) * L
  if (d < b.w) return { x: b.x + d, y: b.y, nx: 0, ny: -1 }
  d -= b.w
  if (d < b.h) return { x: b.x + b.w, y: b.y + d, nx: 1, ny: 0 }
  d -= b.h
  if (d < b.w) return { x: b.x + b.w - d, y: b.y + b.h, nx: 0, ny: 1 }
  d -= b.w
  return { x: b.x, y: b.y + b.h - d, nx: -1, ny: 0 }
}

function slotXY(s: Slot, frames: Box[], W: number, H: number): { x: number; y: number } {
  if (s.frame < 0 || !frames[s.frame]) return { x: s.x * W, y: s.y * H }
  const p = perim(frames[s.frame], s.u)
  return { x: p.x + p.nx * s.n * s.r, y: p.y + p.ny * s.n * s.r }
}

const slotCache = new Map<string, Slot[]>()

/**
 * 摆涂鸦（按最终版式算一次、缓存）：框角先放大的，再沿框线放中小的，最后背景四周和格子缝；
 * 圆不许进格子中间那一块（四周各缩 22%）、不许进画面正中、不许碰脸和字幕条；互相不挤（圆心距 ≥ 两个半径和的 0.85）。
 */
function placeSlots(key: string, frames: Frame[], faces: Box[], subBox: Box | null, W: number, H: number, S: number, o: { density: number; size: number; inset: number; seed: number; dots: boolean; dotCols: string[] }): Slot[] {
  const hit = slotCache.get(key)
  if (hit) return hit
  const rnd = rngOf(o.seed * 31 + key.length * 7 + key.charCodeAt(0))
  const out: Array<Slot & { cx: number; cy: number }> = []
  const centerZ: Box = { x: W * 0.3, y: H * 0.32, w: W * 0.4, h: H * 0.36 }
  const keepOut = [...frames.map((f) => shrink(f, 0.22)), centerZ, ...faces.map((f) => ({ x: f.x - f.w * 0.08, y: f.y - f.h * 0.15, w: f.w * 1.16, h: f.h * 1.25 }))]
  if (subBox) keepOut.push(subBox)
  const ok = (cx: number, cy: number, r: number, bg: boolean): boolean => {
    // 允许伸出画面边一点（像参考图那样被画面边裁掉一截），圆心不能出画
    if (cx < r * 0.15 || cy < r * 0.15 || cx > W - r * 0.15 || cy > H - r * 0.15) return false
    const c: Box = { x: cx - r * 0.8, y: cy - r * 0.8, w: r * 1.6, h: r * 1.6 }
    if (keepOut.some((k) => intersects(c, k))) return false
    // 背景里的不许钻进格子（只许挂在框线上的伸进去一点）
    if (bg && frames.some((f) => intersects({ x: cx - r * 0.5, y: cy - r * 0.5, w: r, h: r }, f))) return false
    return !out.some((s) => Math.hypot(s.cx - cx, s.cy - cy) < (s.r + r) * 0.85)
  }
  const sz = (a: number, b: number): number => S * (a + rnd() * (b - a)) * o.size
  const push = (s: Slot, cx: number, cy: number): void => {
    out.push({ ...s, cx, cy })
  }
  // 框角和框线
  frames.forEach((f, fi) => {
    const L = (f.w + f.h) * 2
    const corners = [0, f.w / L, (f.w + f.h) / L, (f.w * 2 + f.h) / L]
    const tries: Array<{ u: number; big: boolean }> = corners.map((u) => ({ u: u + (rnd() - 0.5) * 0.02, big: true }))
    const nEdge = Math.round(16 * o.density)
    for (let i = 0; i < nEdge; i += 1) tries.push({ u: rnd(), big: false })
    for (const tr of tries) {
      if (!tr.big && rnd() > 0.85) continue
      const r = tr.big ? sz(0.085, 0.13) : sz(0.05, 0.085)
      const n = -o.inset + rnd() * (o.inset + 0.55)
      const p = perim(f, tr.u)
      const cx = p.x + p.nx * n * r
      const cy = p.y + p.ny * n * r
      if (!ok(cx, cy, r, false)) continue
      push({ frame: fi, u: tr.u, n, x: 0, y: 0, r, rot: (rnd() - 0.5) * 1.2, seed: Math.floor(rnd() * 1e6), delay: rnd() * 0.35 }, cx, cy)
    }
  })
  // 背景四周
  const nBg = Math.round(22 * o.density)
  for (let i = 0; i < nBg * 8 && out.filter((s) => s.frame < 0 && !s.dot).length < nBg; i += 1) {
    const side = Math.floor(rnd() * 4)
    const band = S * 0.13
    const cx = side === 0 ? rnd() * band : side === 1 ? W - rnd() * band : rnd() * W
    const cy = side === 2 ? rnd() * band : side === 3 ? H - rnd() * band : rnd() * H
    const r = sz(0.04, 0.085)
    if (!ok(cx, cy, r, true)) continue
    push({ frame: -1, u: 0, n: 0, x: cx / W, y: cy / H, r, rot: (rnd() - 0.5) * 1.4, seed: Math.floor(rnd() * 1e6), delay: 0.1 + rnd() * 0.4 }, cx, cy)
  }
  // 小圆点（填缝，不进投影）
  if (o.dots) {
    for (let i = 0; i < 60 * o.density; i += 1) {
      const cx = rnd() * W
      const cy = rnd() * H
      const r = S * (0.006 + rnd() * 0.008)
      if (!ok(cx, cy, r * 2.2, true)) continue
      push({ frame: -1, u: 0, n: 0, x: cx / W, y: cy / H, r, rot: 0, seed: 0, delay: 0.2 + rnd() * 0.4, dot: o.dotCols[Math.floor(rnd() * o.dotCols.length)] }, cx, cy)
    }
  }
  if (slotCache.size > 40) slotCache.clear()
  const res = out.map(({ cx: _x, cy: _y, ...s }) => s)
  slotCache.set(key, res)
  return res
}

// ── 贴纸字 ──────────────────────────────────────────────────────────

/** 一个字一个字弹出来的贴纸字：彩色填充 + 深棕粗描边 + 投影；返回实际画的宽 */
function stickerText(ctx: Ctx, text: string, cx: number, cy: number, size: number, fill: string, t: number, font: string, maxW: number): Box {
  ctx.save()
  let fs = size
  ctx.font = effectFont(font, fs)
  let w = ctx.measureText(text).width
  if (w > maxW) {
    fs *= maxW / w
    ctx.font = effectFont(font, fs)
    w = ctx.measureText(text).width
  }
  const chars = Array.from(text)
  const ws = chars.map((ch) => ctx.measureText(ch).width)
  let x = cx - w / 2
  const lw = Math.max(2, fs * 0.13)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  chars.forEach((ch, i) => {
    const u = clamp01((t - i * 0.035) / 0.22)
    const k = u <= 0 ? 0 : u < 1 ? 1 + 0.35 * Math.sin(u * Math.PI) * (1 - u) + (u - 1) * 0 : 1
    const sc = u <= 0 ? 0 : easeOut(u) * k
    if (sc > 0.01) {
      const mx = x + ws[i] / 2
      ctx.save()
      ctx.translate(mx, cy)
      ctx.rotate(Math.sin(i * 1.7) * 0.06)
      ctx.scale(sc, sc)
      ctx.lineWidth = lw * 2
      ctx.strokeStyle = LINE
      ctx.fillStyle = LINE
      ctx.strokeText(ch, -ws[i] / 2 + lw * 0.7, lw * 0.8)
      ctx.fillText(ch, -ws[i] / 2 + lw * 0.7, lw * 0.8)
      ctx.strokeText(ch, -ws[i] / 2, 0)
      ctx.fillStyle = fill
      ctx.fillText(ch, -ws[i] / 2, 0)
      ctx.restore()
    }
    x += ws[i]
  })
  ctx.restore()
  return { x: cx - w / 2 - lw, y: cy - fs * 0.7, w: w + lw * 2, h: fs * 1.4 }
}

/** 胶囊贴纸（重点词 / 常驻小贴纸）：彩色胶囊 + 深棕描边 + 投影 + 白字描边 */
function pillSticker(ctx: Ctx, text: string, x: number, y: number, fs: number, fill: string, rot: number, scale: number): Box {
  ctx.save()
  const font = /[\u3400-\u9fff]/.test(text) ? 'douyin' : 'luckiest'
  ctx.font = effectFont(font, fs)
  const tw = ctx.measureText(text).width
  const w = tw + fs * 1.1
  const h = fs * 1.55
  const lw = Math.max(2, fs * 0.09)
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.scale(scale, scale)
  const body = rrect(-w / 2, -h / 2, w, h, h / 2)
  ctx.lineJoin = 'round'
  ctx.save()
  ctx.translate(lw * 1.6, lw * 1.9)
  ctx.fillStyle = LINE
  ctx.fill(body)
  ctx.restore()
  ctx.lineWidth = lw * 2
  ctx.strokeStyle = LINE
  ctx.stroke(body)
  ctx.fillStyle = fill
  ctx.fill(body)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineWidth = lw * 2.2
  ctx.strokeText(text, 0, fs * 0.06)
  ctx.fillStyle = COL.white
  ctx.fillText(text, 0, fs * 0.06)
  ctx.restore()
  const R2 = Math.max(w, h) * scale * 0.6
  return { x: x - w * scale * 0.55, y: y - R2 * 0.6, w: w * scale * 1.1, h: R2 * 1.2 }
}

// ── fx-eb3-popdoodle ────────────────────────────────────────────────

type Seg = { t: number; k: number }

function paintPop(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb3-popdoodle', work)
  if (!snap || typeof document === 'undefined') return
  const th = THEMES[wstr(v, 'theme', 'cream')] ?? THEMES.cream
  const hold = clamp(wnum(v, 'hold', 3), 0.5, 30)
  const morph = clamp(wnum(v, 'morph', 0.5), 0.1, 3)
  const seed = Math.round(wnum(v, 'seed', 7))
  const every = Math.max(0, wnum(v, 'every', 4))
  const boil = clamp01(wnum(v, 'boil', 0.6))
  const shadow = boolParam(v, 'shadow', true)
  const roundK = clamp(wnum(v, 'round', 0.028), 0, 0.1)
  const kindsP = wstr(v, 'kinds', '')
    .split(/[,，\s]+/)
    .map((s) => s.trim())
    .filter((s): s is Kind => (EB3POP_KINDS as readonly string[]).includes(s))
  const kinds: readonly Kind[] = kindsP.length ? kindsP : EB3POP_KINDS

  // ── 版面：上面格子区，下面字幕条 ──
  const M = S * 0.1
  const subOn = boolParam(v, 'subs', true)
  const subH = subOn ? (land ? H * 0.15 : H * 0.11) : 0
  const area: Box = { x: M, y: M, w: W - M * 2, h: H - M * 2 - (subH ? subH + S * 0.02 : 0) }
  const subBand: Box | null = subH ? { x: M, y: area.y + area.h + S * 0.02, w: W - M * 2, h: subH } : null
  const gap = S * 0.05

  // 素材时间表：起点换两格，停 hold 秒换回一格
  const matAt = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const pictAt = (k: number): Pict | null => (k < 0 ? null : pictOf(tools.image(wstr(v, k ? `img${k + 1}` : 'img', '')) ?? null))
  const mats = matAt.map((at, k) => ({ at, k })).filter((m) => Number.isFinite(m.at)).sort((a, b) => a.at - b.at)
  const segs: Seg[] = [{ t: 0, k: -1 }]
  mats.forEach((m, i) => {
    const start = Math.max(m.at, segs[segs.length - 1].t)
    if (segs[segs.length - 1].t >= start - 1e-6) segs.pop()
    segs.push({ t: start, k: m.k })
    const next = mats[i + 1]
    if (!next || next.at > m.at + hold + 0.05) segs.push({ t: m.at + hold, k: -1 })
  })
  if (!segs.length) segs.push({ t: 0, k: -1 })
  let si = 0
  segs.forEach((s, i) => {
    if (s.t <= t + 1e-6) si = i
  })
  const stackMode = wstr(v, 'stack', 'auto')
  const layOf = (seg: Seg, idx: number): Lay => {
    if (seg.k < 0) return { name: 'solo', frames: [{ ...area, role: 'main' }] }
    if (land) {
      const w1 = (area.w - gap) * 0.52
      const matLeft = idx % 2 === 1
      const a: Frame = { x: area.x, y: area.y, w: w1, h: area.h, role: matLeft ? 'mat' : 'main' }
      const b: Frame = { x: area.x + w1 + gap, y: area.y + area.h * 0.08, w: area.w - w1 - gap, h: area.h * 0.84, role: matLeft ? 'main' : 'mat' }
      return { name: `duo${matLeft ? 'L' : 'R'}`, frames: [a, b] }
    }
    const matTop = stackMode === 'matTop' ? true : stackMode === 'mainTop' ? false : idx % 2 === 1
    const h1 = (area.h - gap) * 0.45
    const top: Frame = { x: area.x + (matTop ? 0 : area.w * 0.08), y: area.y, w: area.w * 0.92, h: h1, role: matTop ? 'mat' : 'main' }
    const bot: Frame = { x: area.x + (matTop ? area.w * 0.08 : 0), y: area.y + h1 + gap, w: area.w * 0.92, h: area.h - h1 - gap, role: matTop ? 'main' : 'mat' }
    return { name: `duo${matTop ? 'T' : 'B'}`, frames: [top, bot] }
  }
  const cur = segs[si]
  const prevSeg = si > 0 ? segs[si - 1] : null
  // 素材这一帧没画面（视频片段没在播）：当作一格
  const curPict = pictAt(cur.k)
  const curEff: Seg = curPict ? cur : { t: cur.t, k: -1 }
  const prevEff: Seg | null = prevSeg ? (pictAt(prevSeg.k) || prevSeg.k < 0 ? prevSeg : { t: prevSeg.t, k: -1 }) : null
  const lay = layOf(curEff, si)
  const prevLay = prevEff ? layOf(prevEff, si - 1) : null
  const p = prevLay && prevLay.name !== lay.name ? easeInOut(clamp01((t - cur.t) / morph)) : 1
  const frames: Frame[] = lay.frames.map((f) => {
    const old = prevLay?.frames.find((o) => o.role === f.role)
    const from = old ?? { x: f.x + f.w / 2, y: f.y + f.h / 2, w: 0, h: 0 }
    return { ...lerpBox(from, f, p), role: f.role }
  })
  // 信息卡（withCards）：和出素材一样分两格。一格的时候主画面框跟着 __cardK 变成两格版式里的主画面（竖屏缩到下面、横屏缩到右边），
  // 卡片放进素材那一格的位置（那一格不画框）；已经是两格就放进素材格
  const cardK = clamp01(wnum(v, '__cardK', 0))
  let cardZone: Box | null = null
  if (cardK > 0) {
    const cl = curEff.k < 0 ? layOf({ t: cur.t, k: 0 }, 1) : lay
    const cm = cl.frames.find((f) => f.role === 'mat')
    const cmain = cl.frames.find((f) => f.role === 'main')
    if (curEff.k < 0 && cmain) {
      const ck = easeInOut(cardK)
      frames.forEach((f, i) => {
        if (f.role === 'main') frames[i] = { ...lerpBox(f, cmain, ck), role: 'main' }
      })
    }
    if (cm) {
      cardZone = { x: cm.x, y: cm.y, w: cm.w, h: cm.h }
      v.__cardSlot = `${cm.x},${cm.y},${cm.w},${cm.h}`
    }
  }
  // 缩回去的旧格子（变形前半段还看得到）
  const leaving = prevLay && p < 1 ? prevLay.frames.filter((o) => !lay.frames.some((f) => f.role === o.role)) : []

  const face = faceRect(item, box, null)
  const faceY = clamp(wnum(v, 'faceY', 0.36), 0.1, 0.8)
  /** 主画面在格子里：cover，按脸横向居中，脸放在 faceY 高度；返回脸在屏幕上的框 */
  const mainView = (r: Box): { s: number; dx: number; dy: number; face: Box } => {
    const s = Math.max(r.w / box.w, r.h / box.h, (r.h * 0.26) / Math.max(1, face.h))
    let dx = r.x + r.w / 2 - (face.x + face.w / 2) * s
    let dy = r.y + r.h * faceY - (face.y + face.h / 2) * s
    dx = clamp(dx, r.x + r.w - (box.x + box.w) * s, r.x - box.x * s)
    dy = clamp(dy, r.y + r.h - (box.y + box.h) * s, r.y - box.y * s)
    return { s, dx, dy, face: { x: face.x * s + dx, y: face.y * s + dy, w: face.w * s, h: face.h * s } }
  }

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = th.bg
  ctx.fillRect(0, 0, W, H)
  if (wstr(v, 'theme', 'cream') === 'sky') {
    // 天蓝底：四周几朵大白云（不描边，压在最底下）
    const cr = rngOf(seed + 3)
    ctx.fillStyle = COL.white
    for (let i = 0; i < 6; i += 1) {
      const side = i % 3
      const cx = side === 0 ? cr() * W * 0.2 : side === 1 ? W - cr() * W * 0.2 : cr() * W
      const cy = side === 2 ? H - cr() * H * 0.06 : cr() * H
      const r = S * (0.06 + cr() * 0.05)
      for (let j = 0; j < 4; j += 1) {
        ctx.beginPath()
        ctx.arc(cx + (j - 1.5) * r * 0.7, cy + Math.sin(j * 2.1) * r * 0.25, r * (0.6 + 0.3 * Math.sin(j * 1.3 + i)), 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }

  const appear = easeOut(clamp01((t - 0.02) / 0.45))
  const lwFrame = Math.max(1.5, S * 0.0035)
  const drawFrame = (r: Box, role: Role, pict: Pict | null, fade = 1): Box | null => {
    if (r.w < 3 || r.h < 3) return null
    const rad = Math.min(r.w, r.h) * 0.5 > 0 ? Math.min(S * roundK, r.w / 2, r.h / 2) : 0
    const path = rrect(r.x, r.y, r.w, r.h, rad)
    let fbox: Box | null = null
    ctx.save()
    ctx.globalAlpha = fade
    ctx.clip(path)
    ctx.fillStyle = COL.white
    ctx.fillRect(r.x, r.y, r.w, r.h)
    if (role === 'mat' && pict) {
      const s = Math.max(r.w / pict.iw, r.h / pict.ih) * (1.04 - 0.04 * easeOut(clamp01((t - cur.t) / 1.2)))
      ctx.drawImage(pict.img, r.x + (r.w - pict.iw * s) / 2, r.y + (r.h - pict.ih * s) / 2, pict.iw * s, pict.ih * s)
    } else {
      const mv = mainView(r)
      ctx.setTransform(mv.s, 0, 0, mv.s, mv.dx, mv.dy)
      ctx.drawImage(snap, 0, 0)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      fbox = mv.face
    }
    ctx.restore()
    ctx.save()
    ctx.globalAlpha = fade
    ctx.lineWidth = lwFrame
    ctx.strokeStyle = LINE
    ctx.stroke(path)
    ctx.restore()
    return fbox
  }

  // ── 格子 ──
  for (const r of leaving) drawFrame(lerpBox(r, { x: r.x + r.w / 2, y: r.y + r.h / 2, w: 0, h: 0 }, p), r.role, prevEff ? pictAt(prevEff.k) : null)
  let mainFace: Box | null = null
  let mainBox: Box | null = null
  frames.forEach((f) => {
    const vis = appear < 1 ? lerpBox({ x: f.x + f.w / 2, y: f.y + f.h / 2, w: f.w * 0.6, h: f.h * 0.6 }, f, appear) : f
    const fb = drawFrame(vis, f.role, f.role === 'mat' ? curPict : null, appear)
    if (f.role === 'main') {
      mainFace = fb
      mainBox = vis
    }
  })

  // ── 字幕（底下的贴纸字）和重点词 / 常驻贴纸：先算出它们的框，压到的涂鸦缩回去 ──
  const occluders: Box[] = []
  // 信息卡那一块：涂鸦、贴纸不往里伸
  if (cardZone) occluders.push(cardZone)
  const sub = subOn ? wstr(v, '__sub', '').replace(/\*\*/g, '').trim() : ''
  const subT = Math.max(0, wnum(v, '__subT', 0))
  const subColors = [COL.white, COL.lemon, COL.pink, COL.lime, COL.sky]
  let subDraw: (() => void) | null = null
  if (sub && subBand) {
    const fs = Math.min(subBand.h * 0.62, S * 0.085) * clamp(wnum(v, 'subSize', 1), 0.4, 2)
    let hsh = 0
    for (const ch of sub) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0
    const fill = subColors[hsh % subColors.length]
    ctx.font = effectFont('douyin', fs)
    const estW = Math.min(subBand.w, ctx.measureText(sub).width) + fs * 0.3
    occluders.push({ x: W / 2 - estW / 2, y: subBand.y + subBand.h / 2 - fs * 0.75, w: estW, h: fs * 1.5 })
    // 选了共享字幕动画（subFx）就画在字幕带里（高度撑到放得下两行；占位框照原来算），贴纸字不画
    const band = subBand
    const fxH = Math.max(band.h, fs * 3)
    const fxZone: Box = { x: band.x, y: band.y + band.h / 2 - fxH / 2, w: band.w, h: fxH }
    const fxLook = { fg: fill, hl: fill === COL.pink ? COL.lemon : COL.pink, stroke: LINE, family: 'douyin', size: fs }
    subDraw = () => {
      if (!trySubFx(ctx, v, fxZone, fxLook)) stickerText(ctx, sub, W / 2, band.y + band.h / 2, fs, fill, subT, 'douyin', band.w)
    }
  }
  const words: Array<{ t: number; text: string }> = []
  for (const part of wstr(v, 'words', '').split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+(.+)$/)
    if (m) words.push({ t: parseFloat(m[1]), text: m[2].trim() })
  }
  words.sort((a, b) => a.t - b.t)
  let word: { t: number; text: string; end: number } | null = null
  words.forEach((w2, i) => {
    const end = Math.min(w2.t + hold, words[i + 1]?.t ?? Infinity)
    if (t >= w2.t && t < end) word = { ...w2, end }
  })
  const stickers: Array<() => void> = []
  const mb = mainBox as Box | null
  const mf = mainFace as Box | null
  /** 贴纸挂在主画面框的哪个角：挑不压脸的那个（左上 → 右上 → 左下 → 右下） */
  const cornerFor = (fs: number, text: string, skip: number): { x: number; y: number; rot: number } | null => {
    if (!mb) return null
    ctx.font = effectFont(/[\u3400-\u9fff]/.test(text) ? 'douyin' : 'luckiest', fs)
    const w = ctx.measureText(text).width + fs * 1.1
    const h = fs * 1.55
    const cs = [
      { x: mb.x + w * 0.35, y: mb.y, rot: -0.12 },
      { x: mb.x + mb.w - w * 0.35, y: mb.y, rot: 0.1 },
      { x: mb.x + w * 0.35, y: mb.y + mb.h, rot: 0.08 },
      { x: mb.x + mb.w - w * 0.35, y: mb.y + mb.h, rot: -0.1 }
    ]
    const okc = cs.filter((c) => {
      const b = { x: c.x - w / 2, y: c.y - h / 2, w, h }
      return !(mf && intersects(b, mf)) && !occluders.some((o) => intersects(b, o)) && b.x >= 0 && b.x + b.w <= W && b.y >= 0 && b.y + b.h <= H
    })
    return okc[skip % Math.max(1, okc.length)] ?? null
  }
  const tag = wstr(v, 'tag', '').trim()
  if (tag) {
    const fs = S * 0.042
    const c = cornerFor(fs, tag, 1)
    if (c) {
      const sc = easeOut(clamp01((t - 0.5) / 0.3)) * (1 + 0.04 * Math.sin(t * 3))
      ctx.font = effectFont(/[\u3400-\u9fff]/.test(tag) ? 'douyin' : 'luckiest', fs)
      const w = ctx.measureText(tag).width + fs * 1.1
      occluders.push({ x: c.x - w / 2, y: c.y - fs, w, h: fs * 2 })
      stickers.push(() => pillSticker(ctx, tag, c.x, c.y, fs, COL.blue, c.rot, sc))
    }
  }
  const wd = word as { t: number; text: string; end: number } | null
  if (wd) {
    const fs = S * 0.058
    const c = cornerFor(fs, wd.text, 0)
    if (c) {
      const u = clamp01((t - wd.t) / 0.32)
      const back = 1.70158 * 1.3
      const pop = u <= 0 ? 0 : 1 + (back + 1) * (u - 1) ** 3 + back * (u - 1) ** 2
      const out = easeInOut(clamp01((wd.end - t) / 0.22))
      const sc = Math.max(0, pop * out) * (1 + 0.03 * Math.sin(t * 4.2))
      ctx.font = effectFont(/[\u3400-\u9fff]/.test(wd.text) ? 'douyin' : 'luckiest', fs)
      const w = ctx.measureText(wd.text).width + fs * 1.1
      occluders.push({ x: c.x - w / 2, y: c.y - fs, w, h: fs * 2 })
      const fills = [COL.green, COL.red, COL.blue, COL.orange]
      stickers.push(() => pillSticker(ctx, wd.text, c.x, c.y, fs, fills[Math.floor(wd.t * 7) % fills.length], c.rot, sc))
    }
  }

  // ── 涂鸦 ──
  const placeOpt = {
    density: clamp(wnum(v, 'density', 1), 0.1, 3),
    size: clamp(wnum(v, 'size', 1), 0.3, 3),
    inset: clamp(wnum(v, 'inset', 0.45), 0, 1),
    seed,
    dots: boolParam(v, 'dots', true),
    dotCols: th.dot
  }
  /** 一个版式的涂鸦位置（按最终格子和格子里脸的位置算，缓存） */
  const slotsFor = (l: Lay): Slot[] => {
    const faces = l.frames.filter((f) => f.role === 'main').map((f) => mainView(f).face)
    const key = `${l.name}|${W}x${H}|${JSON.stringify(placeOpt)}|${subH > 0}|${faces.map((f) => `${Math.round(f.x)},${Math.round(f.y)},${Math.round(f.w)}`).join(';')}|${wstr(v, 'theme', 'cream')}`
    return placeSlots(key, l.frames, faces, subBand ? shrink(subBand, 0.05) : null, W, H, S, placeOpt)
  }
  const slots = slotsFor(lay)
  // 换版式：旧的一批先弹走（前 0.25 秒），新的一批跟着格子变形弹出来
  const layStart = prevLay && prevLay.name !== lay.name ? cur.t : 0
  const sinceLay = t - layStart
  const fpsStep = Math.floor(t * 8)
  const lw = Math.max(1.6, S * 0.0042)
  const drawSlots = (list: Slot[], fr: Box[], scaleOf: (s: Slot, i: number) => number): void => {
    list.forEach((s, i) => {
      let k = scaleOf(s, i)
      if (k <= 0.01) return
      const pos = slotXY(s, fr, W, H)
      const r = s.r
      // 压到字幕 / 贴纸的先缩回去
      if (occluders.some((o) => intersects({ x: pos.x - r * 0.8, y: pos.y - r * 0.8, w: r * 1.6, h: r * 1.6 }, o))) return
      const ph = (s.seed % 1000) / 159
      const jit = boil * (h01(s.seed % 997, fpsStep) - 0.5)
      const rot = s.rot + Math.sin(t * 1.9 + ph) * 0.07 + jit * 0.14
      const bob = Math.sin(t * 2.3 + ph * 1.7) * r * 0.06 + jit * r * 0.06
      if (s.dot) {
        ctx.fillStyle = s.dot
        ctx.beginPath()
        ctx.arc(pos.x, pos.y + bob, r * k, 0, Math.PI * 2)
        ctx.fill()
        return
      }
      // 隔一阵换一个：每个位置自己的周期，换的时候缩回去再弹出来
      let gen = 0
      if (every > 0) {
        const period = every * (0.7 + 1.1 * h01(s.seed % 613, 3))
        const x = Math.max(0, sinceLay - 1.2) / period + h01(s.seed % 419, 9)
        gen = Math.floor(x)
        const f = x - gen
        if (sinceLay > 1.2) {
          if (f > 0.93) k *= easeInOut((1 - f) / 0.07)
          else if (f < 0.08 && gen > 0) k *= popBack(f / 0.08)
        }
      }
      const rr = rngOf(s.seed + gen * 7717)
      const kind = kinds[Math.floor(rr() * kinds.length)]
      const color = BRIGHT[Math.floor(rr() * BRIGHT.length)]
      drawDoodle(ctx, partsOf(kind, color, rr), pos.x, pos.y + bob, r * k, rot, lw, shadow)
    })
  }
  if (prevLay && prevLay.name !== lay.name && sinceLay < 0.3) {
    drawSlots(slotsFor(prevLay), prevLay.frames, () => 1 - easeInOut(clamp01(sinceLay / 0.25)))
  }
  drawSlots(slots, frames, (s) => popBack((sinceLay - (layStart > 0 ? morph * 0.5 : 0.25) - s.delay) / 0.32))

  for (const st of stickers) st()
  if (subDraw) subDraw()
  ctx.restore()
}

/** 带回弹的弹出 0 → 1 */
function popBack(u: number): number {
  if (u <= 0) return 0
  if (u >= 1) return 1
  const c = 2.2
  return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2
}

export const EB3POP_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-popdoodle': withCards(paintPop, { paper: '#ffffff', edge: '#111111', fg: '#111111', accent: '#ff2fa0', tilt: 0.03 }, 'words')
}

/** 效果面板缩略图：米色底一格圆角框，框角几个彩色涂鸦 */
export function paintEb3PopThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3POP_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  ctx.fillStyle = THEMES.cream.bg
  ctx.fillRect(0, 0, W, H)
  const m = S * 0.16
  const fr = rrect(m, m, W - m * 2, H - m * 2, S * 0.05)
  ctx.fillStyle = '#9fb7c9'
  ctx.fill(fr)
  ctx.lineWidth = Math.max(1, S * 0.015)
  ctx.strokeStyle = LINE
  ctx.stroke(fr)
  const lw = Math.max(1, S * 0.012)
  drawDoodle(ctx, partsOf('strawberry', COL.red, rngOf(1)), m, m, S * 0.12, -0.3, lw, true)
  drawDoodle(ctx, partsOf('sparkle', COL.lime, rngOf(2)), W - m, m * 1.2, S * 0.1, 0.2, lw, true)
  drawDoodle(ctx, partsOf('blob', COL.pink, rngOf(3)), W - m, H - m, S * 0.12, 0, lw, true)
  drawDoodle(ctx, partsOf('lemon', COL.lemon, rngOf(4)), m * 1.1, H - m, S * 0.11, 0.4, lw, true)
  ctx.restore()
  return true
}
