/**
 * 视频效果「多层版式」第五批：第七种剪辑风格「绿野光带」（fx-eb3-g*）。
 *
 * 照一张清新绿色的毕业展海报提炼：阳光下的草地肌理（亮黄绿到深绿、左上角一团柔光），一条发光的白色光带
 * 在人物之间绕来绕去，地上用草色写着巨大的字（像草地上的影子），底边一排蓬松的白云，两侧几圈细细的同心弧线，
 * 排版很规整：左下角一块方方正正的字标（字母两两叠成方块）+ 日期 + 小号信息，顶上一行细小的白字。
 *
 * 一个人像海报设计师会这样把它用进整条口播：
 * - fx-eb3-gframe  常驻：主画面放进规整的圆角窗（白色双线框），四周是草地，底边一排云压住窗沿，两侧同心弧线，顶上一行小字
 * - fx-eb3-gribbon 光带：一条发光的白色光带绕着人转（抠像时从身后绕到身前），或者从画面一角 S 形划到另一角，把下一个元素「牵」出来
 * - fx-eb3-gtitle  背后大字 + 规整字标：草色巨字垫在人身后（要抠像），左下角方块字标 + 两行信息（章节 / 标题）
 * - fx-eb3-gcards  卡片式布局：素材 / MG 演示放进规整的圆角卡（白边 + 细绿内线 + 柔投影），沿弧线飞进来落正；单张 / 两张 / 四宫格 / 叠放
 * - fx-eb3-gword   花字：圆体粗字，浅绿到深绿的渐变 + 白色粗描边 + 柔光，旁边几颗星光、底下一笔光带下划线
 * - fx-eb3-gcloud  云朵转场：一排排白云从下面涌上来盖满整屏再散开，盖住剪切点
 *
 * 框都规整：圆角矩形、等宽白边、对齐网格；有机的东西只有光带、云和草地。
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { drawHostFramed } from './hostFraming'
import { boolParam, numParam as wnum, strParam as wstr, type MotionParamDef, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import { previewLog } from './previewLog'
import { cueIndex, cueTimes, easeBack, easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { rand } from './fxEb3c'
import { B, C, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, isMatted, listOf, matteHead, pictOf, sec, setFont, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

const TAU = Math.PI * 2
const GREEN = (): MotionParamDef => C('color', '主绿色', '#38a84a')
const IN = (def: number): MotionParamDef => sec(R('inSec', '入场用时', 'anim', 0.1, 3, 0.01, def))
const OUT = (def: number): MotionParamDef => sec(R('outSec', '结尾收走（0 = 直接消失）', 'anim', 0, 1.5, 0.01, def))
const IMGS = (n: number): MotionParamDef[] => Array.from({ length: n }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（素材位：图片 / 视频 / MG 渲染视频）`))
const POS = (def: string): MotionParamDef =>
  Sel('pos', '放哪', 'transform', def, [
    ['auto', '自动（避开人脸：竖屏在胸前，横屏在人旁边空的那边）'],
    ['top', '上方'],
    ['middle', '中间'],
    ['bottom', '下方'],
    ['left', '左边'],
    ['right', '右边']
  ])

export const EB3E_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-gframe',
    name: '绿野光带·草地窗框（常驻：规整圆角窗 + 草地 + 底边白云 + 同心弧线）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      GREEN(),
      R('margin', '草地边宽', 'look', 0.02, 0.12, 0.001, 0.05),
      R('round', '窗口圆角', 'look', 0, 0.1, 0.001, 0.04),
      B('clouds', '底边一排白云', 'look', true),
      B('rings', '两侧同心弧线', 'look', true),
      T('top', '顶上一行小字（| 分左右两段）', ''),
      T('logo', '左下角方块字标（2–4 个字母 / 字，空 = 不要）', ''),
      T('info', '字标旁边的信息（| 分行）', ''),
      R('sparkle', '光点多少', 'look', 0, 1, 0.01, 0.6),
      IN(0.6)
    ]
  },
  {
    id: 'fx-eb3-gribbon',
    name: '绿野光带·发光光带（绕着人转 / 斜着划过画面）',
    category: 'eb3',
    durationFrames: 90,
    params: [
      Sel('path', '怎么走', 'look', 'around', [
        ['around', '绕着人转（抠像时从身后绕到身前）'],
        ['sweep', '从左上 S 形划到右下'],
        ['under', '在人胸前划一道弧（像下划线）']
      ]),
      R('turns', '绕几圈', 'look', 0.5, 3, 0.05, 1.5),
      R('width', '光带粗细', 'look', 0.004, 0.03, 0.0005, 0.011),
      C('glow', '光的颜色', '#f4ffe6'),
      Sel('mode', '画法', 'anim', 'draw', [
        ['draw', '一笔画出来，留着'],
        ['comet', '像流星一样划过（尾巴渐隐）']
      ]),
      IN(1.2),
      OUT(0.4)
    ]
  },
  {
    id: 'fx-eb3-gtitle',
    name: '绿野光带·背后大字 + 规整字标（章节 / 标题）',
    category: 'eb3',
    durationFrames: 120,
    params: [
      GREEN(),
      T('big', '人身后的大字（2–5 个字母 / 字）', 'MONO'),
      R('bigAlpha', '大字浓度', 'look', 0.1, 1, 0.01, 0.55),
      T('logo', '左下角方块字标（2–4 个字母 / 字，空 = 跟大字一样）', ''),
      T('title', '字标下面的标题（| 分行）', '2026.|11.16 ~ 11.20'),
      T('info', '最下面一行小字', ''),
      Sel('corner', '字标在哪', 'look', 'bl', [
        ['bl', '左下'],
        ['br', '右下'],
        ['tl', '左上']
      ]),
      IN(0.8),
      OUT(0.4)
    ]
  },
  {
    id: 'fx-eb3-gcards',
    name: '绿野光带·卡片式布局（素材 / MG 放进规整圆角卡，沿弧线飞进来落正）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      GREEN(),
      ...IMGS(4),
      T('items', '每张卡的小标题（| 分隔，可空）', ''),
      T('times', '讲到第几个的秒数（逗号分隔；空 = 按素材在轨道上的起点）', ''),
      Sel('layout', '排法', 'look', 'single', [
        ['single', '单张（讲到下一个换下一张）'],
        ['pair', '两张并排'],
        ['grid', '四宫格'],
        ['stack', '叠放（新的一张压在上面）']
      ]),
      POS('auto'),
      R('size', '卡片区宽度（占画面）', 'transform', 0.4, 1, 0.01, 0.8),
      B('ribbon', '卡片飞进来时带一笔光带', 'look', true),
      IN(0.55),
      OUT(0.3)
    ]
  },
  {
    id: 'fx-eb3-gword',
    name: '绿野光带·花字（圆体渐变粗字 + 白描边 + 光点）',
    category: 'eb3',
    durationFrames: 90,
    params: [
      GREEN(),
      T('text', '花字（| 分行，**词** 用深绿）', '先看**肤色**'),
      T('sub', '下面一行小字（可空）', ''),
      POS('auto'),
      R('size', '字号（占画面短边）', 'transform', 0.05, 0.3, 0.005, 0.13),
      B('underline', '底下一笔光带', 'look', true),
      IN(0.5),
      OUT(0.25)
    ]
  },
  {
    id: 'fx-eb3-gcloud',
    name: '绿野光带·云朵转场（白云涌上来盖满再散开）',
    category: 'eb3',
    durationFrames: 24,
    params: [GREEN(), R('density', '云的厚度', 'look', 0.5, 1.5, 0.01, 1), B('rays', '云缝里透出光', 'look', true)]
  }
]

export const EB3E_IDS: ReadonlySet<string> = new Set(EB3E_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }
export type RGB = [number, number, number]

// ── 颜色 ────────────────────────────────────────────────────────────

export function rgbOf(hex: string): RGB {
  const m = hex.trim().match(/^#?([0-9a-f]{6})$/i)
  if (!m) return [56, 168, 74]
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
/** k < 0 往白走，k > 0 往深走（0 = 原色） */
export function shade(rgb: RGB, k: number, a = 1): string {
  const c = rgb.map((v) => (k < 0 ? v + (255 - v) * -k : v * (1 - k * 0.65))).map((v) => Math.round(clamp(v, 0, 255)))
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`
}
/** 偏黄的亮绿（草尖被太阳照到的颜色） */
export function sunGreen(rgb: RGB, a = 1): string {
  return `rgba(${Math.round(clamp(rgb[0] + 120, 0, 255))},${Math.round(clamp(rgb[1] + 70, 0, 255))},${Math.round(clamp(rgb[2] * 0.6, 0, 255))},${a})`
}

// ── 草地、云、弧线、光点 ─────────────────────────────────────────────

const grassCache = new Map<string, HTMLCanvasElement>()
/** 草地肌理：渐变底 + 几千根短草叶 + 左上一团阳光；按尺寸和颜色缓存（每帧只贴图） */
export function grass(W: number, H: number, rgb: RGB): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const key = `${W}x${H}|${rgb.join(',')}`
  const hit = grassCache.get(key)
  if (hit) return hit
  if (grassCache.size > 6) grassCache.clear()
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')
  if (!g) return null
  const S = Math.min(W, H)
  const base = g.createLinearGradient(0, 0, W * 0.6, H)
  base.addColorStop(0, sunGreen(rgb))
  base.addColorStop(0.55, shade(rgb, 0))
  base.addColorStop(1, shade(rgb, 0.35))
  g.fillStyle = base
  g.fillRect(0, 0, W, H)
  const r = rand(11)
  const n = Math.round((W * H) / (S * S * 0.0016))
  g.lineCap = 'round'
  for (let i = 0; i < n; i += 1) {
    const x = r() * W
    const y = r() * H
    const len = S * (0.006 + r() * 0.012)
    const a = -Math.PI / 2 + (r() - 0.5) * 0.9
    const light = (1 - y / H) * 0.6 + r() * 0.4
    g.strokeStyle = light > 0.6 ? sunGreen(rgb, 0.35 + r() * 0.3) : shade(rgb, 0.2 + r() * 0.4, 0.3 + r() * 0.3)
    g.lineWidth = Math.max(1, S * (0.0015 + r() * 0.002))
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len)
    g.stroke()
  }
  // 树影斑驳：几团深一点的影子 + 几团亮一点的光斑（草地才有层次，不是一块平涂的绿）
  for (let i = 0; i < 14; i += 1) {
    const x = r() * W
    const y = r() * H
    const rr = S * (0.12 + r() * 0.25)
    const dark = r() > 0.45
    const gg = g.createRadialGradient(x, y, 0, x, y, rr)
    gg.addColorStop(0, dark ? shade(rgb, 0.55, 0.32) : sunGreen(rgb, 0.4))
    gg.addColorStop(1, dark ? shade(rgb, 0.55, 0) : sunGreen(rgb, 0))
    g.fillStyle = gg
    g.fillRect(x - rr, y - rr, rr * 2, rr * 2)
  }
  // 第二层更亮的草尖（压在光斑上）
  for (let i = 0; i < n * 0.6; i += 1) {
    const x = r() * W
    const y = r() * H
    const len = S * (0.008 + r() * 0.014)
    const a = -Math.PI / 2 + (r() - 0.5) * 1.1
    g.strokeStyle = r() > 0.5 ? sunGreen(rgb, 0.55) : shade(rgb, 0.5, 0.45)
    g.lineWidth = Math.max(1, S * 0.002)
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x + Math.cos(a) * len * 0.5 + len * 0.15, y + Math.sin(a) * len * 0.5, x + Math.cos(a) * len, y + Math.sin(a) * len)
    g.stroke()
  }
  const sun = g.createRadialGradient(W * 0.15, H * 0.08, 0, W * 0.15, H * 0.08, Math.max(W, H) * 0.7)
  sun.addColorStop(0, 'rgba(255,255,230,0.55)')
  sun.addColorStop(0.4, 'rgba(240,255,200,0.18)')
  sun.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = sun
  g.fillRect(0, 0, W, H)
  grassCache.set(key, c)
  return c
}

/** 一朵蓬松的云：几个圆叠起来，底下一层淡淡的绿灰阴影 */
export function cloud(ctx: Ctx, cx: number, cy: number, w: number, seed: number, rgb: RGB): void {
  const r = rand(seed)
  const puffs: Array<[number, number, number]> = []
  const n = 6
  for (let i = 0; i < n; i += 1) {
    const u = i / (n - 1) - 0.5
    const rr = w * (0.16 + r() * 0.12) * (1 - Math.abs(u) * 0.6)
    puffs.push([cx + u * w * 0.8, cy - rr * (0.5 + r() * 0.5), rr])
  }
  ctx.save()
  ctx.fillStyle = shade(rgb, -0.75, 0.55)
  for (const [x, y, rr] of puffs) {
    ctx.beginPath()
    ctx.arc(x, y + rr * 0.18, rr, 0, TAU)
    ctx.fill()
  }
  ctx.fillStyle = '#ffffff'
  for (const [x, y, rr] of puffs) {
    ctx.beginPath()
    ctx.arc(x, y, rr, 0, TAU)
    ctx.fill()
  }
  // 云的边：细细一圈浅绿线（参考图里云是描过边的）
  ctx.strokeStyle = shade(rgb, -0.45, 0.45)
  ctx.lineWidth = Math.max(1, w * 0.006)
  for (const [x, y, rr] of puffs) {
    ctx.beginPath()
    ctx.arc(x, y, rr, Math.PI * 1.05, Math.PI * 1.95)
    ctx.stroke()
  }
  ctx.restore()
}

/** 一排云（底边）：drift = 慢慢往一边飘 */
export function cloudBand(ctx: Ctx, W: number, y: number, S: number, rgb: RGB, t: number, k: number, seed = 3): void {
  if (k <= 0.001) return
  const w = S * 0.42
  const off = (t * S * 0.01) % (w * 0.7)
  ctx.save()
  ctx.globalAlpha *= clamp01(k)
  for (let i = -1; i < W / (w * 0.7) + 2; i += 1) {
    const x = i * w * 0.7 - off
    cloud(ctx, x, y + Math.sin(i * 1.7) * S * 0.02 + (1 - k) * S * 0.15, w, seed + i * 7, rgb)
  }
  ctx.restore()
}

/** 同心细弧线（像光晕的刻度），cx / cy 是圆心 */
export function rings(ctx: Ctx, cx: number, cy: number, r0: number, S: number, k: number, t: number, a0: number, a1: number): void {
  ctx.save()
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'
  ctx.lineWidth = Math.max(1, S * 0.0022)
  for (let i = 0; i < 5; i += 1) {
    const r = r0 * (1 + i * 0.08)
    const span = (a1 - a0) * clamp01(k * 1.4 - i * 0.12)
    if (span <= 0) continue
    ctx.beginPath()
    ctx.arc(cx, cy, r, a0 + Math.sin(t * 0.2 + i) * 0.03, a0 + span)
    ctx.stroke()
  }
  // 外圈一排短刻度
  ctx.lineWidth = Math.max(1, S * 0.0018)
  const n = 36
  for (let i = 0; i < n * clamp01(k); i += 1) {
    const a = a0 + ((a1 - a0) * i) / n
    const r = r0 * 1.42
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
    ctx.lineTo(cx + Math.cos(a) * (r + S * 0.012), cy + Math.sin(a) * (r + S * 0.012))
    ctx.stroke()
  }
  ctx.restore()
}

export function sparkles(ctx: Ctx, W: number, H: number, S: number, t: number, n: number, seed: number, avoid: Box | null): void {
  const r = rand(seed)
  ctx.save()
  for (let i = 0; i < n; i += 1) {
    const x = r() * W
    const y = r() * H * 0.9
    if (avoid && x > avoid.x && x < avoid.x + avoid.w && y > avoid.y && y < avoid.y + avoid.h) {
      r()
      continue
    }
    const tw = 0.5 + 0.5 * Math.sin(t * (1.5 + r() * 2) + i)
    const s = S * (0.004 + r() * 0.006) * (0.6 + tw * 0.6)
    const g = ctx.createRadialGradient(x, y, 0, x, y, s * 3)
    g.addColorStop(0, `rgba(255,255,240,${0.9 * tw})`)
    g.addColorStop(1, 'rgba(255,255,240,0)')
    ctx.fillStyle = g
    ctx.fillRect(x - s * 3, y - s * 3, s * 6, s * 6)
  }
  ctx.restore()
}

/** 发光线：外面一层宽的柔光 + 里面一条亮白芯 */
export function glowStroke(ctx: Ctx, path: Path2D, w: number, glow: string, alpha = 1): void {
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.shadowColor = glow
  ctx.shadowBlur = w * 3.5
  ctx.strokeStyle = glow
  ctx.lineWidth = w * 1.8
  ctx.globalAlpha *= 0.55
  ctx.stroke(path)
  ctx.globalAlpha /= 0.55
  ctx.shadowBlur = w * 1.2
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = w
  ctx.stroke(path)
  ctx.restore()
}

/** 圆体粗字一行（白色粗描边 + 渐变填充），返回宽度 */
export function roundLine(ctx: Ctx, rgb: RGB, raw: string, cx: number, cy: number, size: number, k: number, align: CanvasTextAlign = 'center'): number {
  const parts: Array<{ s: string; on: boolean }> = []
  raw.split('**').forEach((seg, i) => {
    if (seg) parts.push({ s: seg, on: i % 2 === 1 })
  })
  setFont(ctx, size, { family: 'round', weight: 900 })
  const ws = parts.map((p) => ctx.measureText(p.s).width)
  const total = ws.reduce((a, b) => a + b, 0)
  let x = align === 'center' ? cx - total / 2 : align === 'right' ? cx - total : cx
  const e = easeBack(k, 1.4)
  ctx.save()
  ctx.globalAlpha *= clamp01(k * 2)
  ctx.translate(0, (1 - clamp01(e)) * size * 0.4)
  parts.forEach((p, i) => {
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.shadowColor = 'rgba(30,80,20,0.35)'
    ctx.shadowBlur = size * 0.25
    ctx.lineWidth = size * 0.2
    ctx.strokeStyle = '#ffffff'
    ctx.strokeText(p.s, x, cy)
    ctx.shadowBlur = 0
    const g = ctx.createLinearGradient(0, cy - size * 0.5, 0, cy + size * 0.5)
    if (p.on) {
      g.addColorStop(0, shade(rgb, 0.2))
      g.addColorStop(1, shade(rgb, 0.6))
    } else {
      g.addColorStop(0, sunGreen(rgb))
      g.addColorStop(1, shade(rgb, 0.05))
    }
    ctx.fillStyle = g
    ctx.fillText(p.s, x, cy)
    x += ws[i]
  })
  ctx.restore()
  return total
}

/** 方块字标：2–4 个字两两叠成一个方块（参考图左下角的 MO / NO） */
export function logoBlock(ctx: Ctx, rgb: RGB, text: string, x: number, y: number, size: number, k: number): number {
  const chars = Array.from(text.trim()).slice(0, 4)
  if (!chars.length) return 0
  const cols = chars.length > 1 ? 2 : 1
  const cell = size * 0.82
  chars.forEach((ch, i) => {
    const kk = easeBack(k * 1.5 - i * 0.15, 1.6)
    if (kk <= 0.001) return
    const cx = x + (i % cols) * cell + cell / 2
    const cy = y + Math.floor(i / cols) * cell + cell / 2
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(clamp(kk, 0.2, 1.15), clamp(kk, 0.2, 1.15))
    setFont(ctx, size, { family: 'round', weight: 900 })
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineWidth = size * 0.14
    ctx.strokeStyle = '#ffffff'
    ctx.strokeText(ch, 0, 0)
    ctx.fillStyle = i % 2 === 0 ? shade(rgb, 0.1) : sunGreen(rgb)
    ctx.fillText(ch, 0, 0)
    ctx.restore()
  })
  return cell * Math.ceil(chars.length / cols)
}

/** 避开人脸的一块区域（竖屏胸前，横屏人旁边） */
export function zoneOf(pos: string, W: number, H: number, face: Box, land: boolean, hFrac: number): Box {
  const fcx = face.x + face.w / 2
  const chin = face.y + face.h
  if (land || pos === 'left' || pos === 'right') {
    const right = pos === 'right' || (pos !== 'left' && fcx < W / 2)
    const w = land ? W * 0.42 : W * 0.46
    const x = right ? Math.max(W * 0.5, face.x + face.w * 1.25) : Math.min(W * 0.5 - w, face.x - face.w * 0.25 - w)
    return { x: clamp(x, W * 0.04, W * 0.96 - w), y: H * 0.16, w, h: H * 0.66 }
  }
  const h = H * hFrac
  if (pos === 'top') return { x: W * 0.07, y: H * 0.08, w: W * 0.86, h: Math.max(H * 0.1, Math.min(h, face.y - H * 0.1)) }
  if (pos === 'middle') return { x: W * 0.07, y: H * 0.5 - h / 2, w: W * 0.86, h }
  if (pos === 'bottom') return { x: W * 0.07, y: H * 0.82 - h, w: W * 0.86, h }
  // auto：脸下面（胸前）和脸上面（头顶）哪边空得多放哪边，两边都不压脸；字幕（0.80）和底边云留出来
  const bottom = H * 0.76
  const belowY = Math.max(chin + face.h * 0.25, H * 0.42)
  const belowH = bottom - belowY
  const aboveY = H * 0.09
  const aboveH = face.y - face.h * 0.12 - aboveY
  const minH = H * 0.13
  if (belowH >= minH && (belowH >= Math.min(h, H * 0.2) || belowH >= aboveH)) return { x: W * 0.07, y: belowY + Math.max(0, (belowH - h) * 0.25), w: W * 0.86, h: Math.min(h, belowH) }
  if (aboveH >= minH) {
    const hh = Math.min(h, aboveH)
    return { x: W * 0.07, y: aboveY + Math.max(0, aboveH - hh) * 0.6, w: W * 0.86, h: hh }
  }
  return { x: W * 0.07, y: bottom - minH, w: W * 0.86, h: minH }
}

export function lifeOf(
  v: MotionValues,
  item: FxItem,
  inDef: number,
  outDef: number
): { t: number; tin: number; dur: number; k: number; kOut: number } {
  const t = timeOf(item)
  const dur = Math.max(0.2, item.duration ?? 4)
  const inSec = clamp(wnum(v, 'inSec', inDef), 0.05, 4)
  const outSec = clamp(wnum(v, 'outSec', outDef), 0, 3)
  /**
   * 按「入场用时」伸缩过的时钟：入场那段 [0, inSec] 映射到画法里写死的 [0, inDef]，入场之后照常走（循环动作速度不变）。
   * 很多元件的入场动画是按 t 写死时长的（光带 0.55 秒拉出来…），只拿了 kOut，「入场用时」拖了没反应
   * （2026-11-28 参数体检）。这些元件改用 tin；默认值时 tin === t，画面不变。
   */
  const tin = Math.abs(inSec - inDef) < 1e-9 ? t : t < inSec ? (t * inDef) / inSec : inDef + (t - inSec)
  return { t, tin, dur, k: clamp01(t / inSec), kOut: outSec > 0.01 ? easeInOut((dur - t) / outSec) : 1 }
}

// ── fx-eb3-gframe 草地窗框（常驻） ───────────────────────────────────

function paintFrame(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const { t, k } = lifeOf(v, item, 0.6, 0)
  const ke = easeOut(k)
  const snap = tools.snapshot('eb3-gframe', work)
  if (!snap) return
  const rgb = rgbOf(wstr(v, 'color', '#38a84a'))
  const face = faceRect(item, box, null)
  const m = clamp(wnum(v, 'margin', 0.05), 0, 0.15) * S * ke
  const showClouds = boolParam(v, 'clouds', true)
  // 窗：上、左、右留草地边；底下多留一点给云和字
  const win: Box = { x: m, y: m * 1.3, w: W - m * 2, h: H - m * (showClouds ? 3.2 : 2.4) }
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const g = grass(W, H, rgb)
  if (g) {
    const s = 1.03 + 0.01 * Math.sin(t * 0.3)
    ctx.drawImage(g, (W - W * s) / 2 + Math.sin(t * 0.21) * S * 0.004, (H - H * s) / 2, W * s, H * s)
  } else {
    ctx.fillStyle = shade(rgb, 0)
    ctx.fillRect(0, 0, W, H)
  }
  if (boolParam(v, 'rings', true)) {
    rings(ctx, -S * 0.12, H * 0.48, S * 0.38, S, ke, t, -1.2, 1.2)
    rings(ctx, W + S * 0.12, H * 0.78, S * 0.32, S, ke, t, Math.PI - 1.1, Math.PI + 1.1)
  }
  // 规整的圆角窗：投影 → 白色外框 → 画面 → 一条细绿内线
  const r = clamp(wnum(v, 'round', 0.04), 0, 0.12) * S
  const outer = rrPath(win.x - S * 0.008, win.y - S * 0.008, win.w + S * 0.016, win.h + S * 0.016, r + S * 0.008)
  ctx.save()
  ctx.shadowColor = 'rgba(20,60,10,0.35)'
  ctx.shadowBlur = S * 0.04
  ctx.shadowOffsetY = S * 0.012
  ctx.fillStyle = '#ffffff'
  ctx.fill(outer)
  ctx.restore()
  const p = rrPath(win.x, win.y, win.w, win.h, r)
  ctx.save()
  ctx.clip(p)
  // 主画面按人脸取景铺满窗口（窗比画面小，脸放在窗口上 40%）
  drawHostFramed(ctx, snap, box, W, H, face, win, .53, .14, 1)
  ctx.restore()
  ctx.save()
  ctx.strokeStyle = shade(rgb, -0.3, 0.9)
  ctx.lineWidth = Math.max(1, S * 0.0025)
  ctx.stroke(rrPath(win.x + S * 0.012, win.y + S * 0.012, win.w - S * 0.024, win.h - S * 0.024, Math.max(0, r - S * 0.012)))
  ctx.restore()
  sparkles(ctx, W, H, S, t, Math.round(26 * clamp01(wnum(v, 'sparkle', 0.6))), 5, { x: face.x - face.w * 0.4, y: face.y - face.h * 0.4, w: face.w * 1.8, h: face.h * 1.8 })
  if (showClouds) cloudBand(ctx, W, H - m * 0.4, S, rgb, t, ke)
  // 顶上一行小字（左右两段），左下角字标 + 信息
  const top = wstr(v, 'top', '').split('|').map((s) => s.trim())
  if (top.some(Boolean)) {
    const ts = S * 0.022
    ctx.save()
    ctx.globalAlpha = ke
    setFont(ctx, ts, { family: 'sans', weight: 600 })
    ctx.fillStyle = '#ffffff'
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    if (top[0]) ctx.fillText(top[0], m, m * 0.65)
    ctx.textAlign = 'right'
    if (top[1]) ctx.fillText(top[1], W - m, m * 0.65)
    ctx.restore()
  }
  const logo = wstr(v, 'logo', '').trim()
  if (logo) {
    const ls = S * (land ? 0.08 : 0.1)
    const x = win.x + S * 0.04
    const y = win.y + win.h - ls * 2 - S * 0.08
    const h = logoBlock(ctx, rgb, logo, x, y, ls, clamp01((t - 0.3) / 0.8))
    const info = wstr(v, 'info', '').split('|').map((s) => s.trim()).filter(Boolean)
    info.forEach((line, i) => {
      roundLine(ctx, rgb, line, x + ls * 1.8, y + h * 0.3 + i * ls * 0.42, ls * 0.34, clamp01((t - 0.6 - i * 0.12) / 0.5), 'left')
    })
  }
  ctx.restore()
}

// ── fx-eb3-gribbon 光带 ─────────────────────────────────────────────

type RibbonPt = { x: number; y: number; front: boolean }

function ribbonPoints(kind: string, W: number, H: number, face: Box, turns: number, land: boolean): RibbonPt[] {
  const pts: RibbonPt[] = []
  const fcx = face.x + face.w / 2
  if (kind === 'sweep') {
    for (let i = 0; i <= 120; i += 1) {
      const u = i / 120
      const x = W * (-0.05 + u * 1.1) + Math.sin(u * TAU * 1.5) * W * 0.18
      const y = H * (0.05 + u * 0.85) + Math.sin(u * TAU * 2.2) * H * 0.03
      pts.push({ x, y, front: true })
    }
    return pts
  }
  if (kind === 'under') {
    const cy = face.y + face.h * 1.55
    for (let i = 0; i <= 80; i += 1) {
      const u = i / 80
      pts.push({ x: fcx + (u - 0.5) * W * 0.85, y: cy + Math.sin(u * Math.PI) * face.h * 0.35 - u * face.h * 0.2, front: true })
    }
    return pts
  }
  // around：绕着人往下螺旋（椭圆下半圈在身前、上半圈在身后）
  const rx = land ? face.w * 1.8 : Math.min(W * 0.46, face.w * 1.9)
  const ry = face.h * 0.32
  const y0 = face.y + face.h * 0.2
  const y1 = Math.min(H * 0.92, face.y + face.h * 3.2)
  const n = Math.round(160 * turns)
  for (let i = 0; i <= n; i += 1) {
    const u = i / n
    const a = -Math.PI * 0.5 + u * turns * TAU
    pts.push({ x: fcx + Math.cos(a) * rx, y: y0 + (y1 - y0) * u + Math.sin(a) * ry, front: Math.sin(a) > 0 })
  }
  return pts
}

/** 把一串点里 [from, to] 那段、并且 front 等于 want 的部分连成路径 */
function ribbonPath(pts: RibbonPt[], from: number, to: number, want: boolean | null): Path2D {
  const p = new Path2D()
  let open = false
  const i0 = Math.max(0, Math.floor(from * (pts.length - 1)))
  const i1 = Math.min(pts.length - 1, Math.ceil(to * (pts.length - 1)))
  for (let i = i0; i <= i1; i += 1) {
    const q = pts[i]
    const ok = want === null || q.front === want || (i > i0 && pts[i - 1].front === want)
    if (!ok) {
      open = false
      continue
    }
    if (!open) {
      p.moveTo(q.x, q.y)
      open = true
    } else p.lineTo(q.x, q.y)
  }
  return p
}

function paintRibbon(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const { k, kOut } = lifeOf(v, item, 1.2, 0.4)
  if (kOut <= 0.001) return
  const matted = isMatted(work, ctx, box, item)
  const snap = matted ? tools.snapshot('eb3-gribbon', work) : null
  const face = faceRect(item, box, snap)
  const kind = wstr(v, 'path', 'around')
  const pts = ribbonPoints(kind, W, H, face, clamp(wnum(v, 'turns', 1.5), 0.3, 4), land)
  const w = clamp(wnum(v, 'width', 0.011), 0.002, 0.05) * S
  const glow = wstr(v, 'glow', '#f4ffe6')
  const comet = wstr(v, 'mode', 'draw') === 'comet'
  const head = easeInOut(k)
  const tail = comet ? Math.max(0, head - 0.35) : 0
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kOut
  const draw = (want: boolean | null): void => {
    if (comet) {
      // 尾巴分几段越来越淡
      for (let s0 = 0; s0 < 6; s0 += 1) {
        const a = tail + ((head - tail) * s0) / 6
        const b = tail + ((head - tail) * (s0 + 1)) / 6
        glowStroke(ctx, ribbonPath(pts, a, b, want), w * (0.4 + 0.6 * ((s0 + 1) / 6)), glow, (s0 + 1) / 6)
      }
    } else glowStroke(ctx, ribbonPath(pts, 0, head, want), w, glow)
  }
  if (matted && snap && kind === 'around') {
    ctx.clearRect(0, 0, W, H)
    draw(false)
    ctx.drawImage(snap, 0, 0)
    draw(true)
  } else draw(null)
  // 光带头上一颗亮点
  if (head < 0.999 || comet) {
    const q = pts[Math.min(pts.length - 1, Math.round(head * (pts.length - 1)))]
    if (q && (!matted || q.front || kind !== 'around')) {
      const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, w * 5)
      g.addColorStop(0, 'rgba(255,255,255,1)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = g
      ctx.fillRect(q.x - w * 5, q.y - w * 5, w * 10, w * 10)
    }
  }
  ctx.restore()
}

// ── fx-eb3-gtitle 背后大字 + 规整字标 ─────────────────────────────────

let warnedTitle = false

function paintTitle(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const { t, k, kOut } = lifeOf(v, item, 0.8, 0.4)
  if (kOut <= 0.001) return
  const rgb = rgbOf(wstr(v, 'color', '#38a84a'))
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot('eb3-gtitle', work)
  if (!snap) return
  const face = faceRect(item, box, matted ? snap : null)
  const head = matted ? matteHead(snap, box) : null
  const big = wstr(v, 'big', 'MONO').trim()
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kOut
  if (matted) ctx.clearRect(0, 0, W, H)
  else if (big && !warnedTitle) {
    warnedTitle = true
    previewLog.warnOnce('eb3-gtitle-nomatte', 'effects', '绿野光带·背后大字要人站在字前面：先用 matte_layer 抠出一层，效果加在抠好的那层上。没抠像时大字只能淡淡地叠在画面上')
  }
  // 大字：沿一条斜线排开、每个字歪一点（像草地上被踩出来的字），草绿半透明 + 亮边
  if (big) {
    const chars = Array.from(big).slice(0, 6)
    const top = head ? head.top : face.y - face.h * 0.3
    const size = Math.min((W * 1.0) / Math.max(2, chars.length * 0.62), H * 0.3)
    const alpha = clamp(wnum(v, 'bigAlpha', 0.55), 0.05, 1) * (matted ? 1 : 0.4)
    chars.forEach((ch, i) => {
      const kk = easeBack(k * 1.6 - i * 0.18, 1.3)
      if (kk <= 0.001) return
      const u = chars.length > 1 ? i / (chars.length - 1) : 0.5
      const x = W * (0.16 + u * 0.68)
      const y = Math.max(size * 0.55, top + face.h * 0.3) + (u - 0.5) * size * 0.35 * (i % 2 === 0 ? 1 : -1)
      ctx.save()
      ctx.translate(x, y + (1 - clamp01(kk)) * size * 0.3)
      ctx.rotate((i % 2 === 0 ? -1 : 1) * 0.12)
      ctx.scale(clamp(kk, 0.2, 1.1), clamp(kk, 0.2, 1.1))
      setFont(ctx, size, { family: 'round', weight: 900 })
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.globalAlpha *= alpha * clamp01(kk * 2)
      ctx.fillStyle = shade(rgb, 0.45)
      ctx.fillText(ch, 0, size * 0.04)
      ctx.lineWidth = Math.max(1.5, size * 0.02)
      ctx.strokeStyle = sunGreen(rgb, 0.9)
      ctx.strokeText(ch, 0, 0)
      ctx.restore()
    })
  }
  if (matted) ctx.drawImage(snap, 0, 0)
  // 规整字标：方块字 + 两行标题 + 一行小字
  const corner = wstr(v, 'corner', 'bl')
  const logo = (wstr(v, 'logo', '').trim() || big).slice(0, 4)
  const ls = S * (land ? 0.09 : 0.1)
  const x = corner === 'br' ? W - S * 0.07 - ls * 1.7 : S * 0.07
  // 竖屏放在胸口左侧（字幕在 0.8 左右，信息块整段要在它上面结束）
  const y = corner === 'tl' ? H * 0.08 : H * (land ? 0.52 : 0.5)
  const lh = logoBlock(ctx, rgb, logo, x, y, ls, clamp01((t - 0.2) / 0.9))
  const lines = wstr(v, 'title', '').split('|').map((s) => s.trim()).filter(Boolean)
  lines.forEach((line, i) => roundLine(ctx, rgb, line, x, y + lh + ls * 0.4 + i * ls * 0.55, ls * 0.42, clamp01((t - 0.5 - i * 0.15) / 0.5), 'left'))
  const info = wstr(v, 'info', '').trim()
  if (info) {
    ctx.save()
    ctx.globalAlpha *= clamp01((t - 0.9) / 0.5)
    setFont(ctx, ls * 0.2, { family: 'sans', weight: 700 })
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.lineWidth = ls * 0.06
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'
    ctx.strokeText(info, x, y + lh + ls * 0.4 + lines.length * ls * 0.55)
    ctx.fillStyle = shade(rgb, 0.3)
    ctx.fillText(info, x, y + lh + ls * 0.4 + lines.length * ls * 0.55)
    ctx.restore()
  }
  ctx.restore()
}

// ── fx-eb3-gcards 卡片式布局 ─────────────────────────────────────────

/** 一张规整卡片：投影 → 白边 → 画面 → 细绿内线 → 下面一条小标题 */
export function card(ctx: Ctx, rgb: RGB, pict: Pict | null, x: number, y: number, w: number, h: number, S: number, label: string): void {
  const r = Math.min(w, h) * 0.07
  const bw = Math.max(3, S * 0.01)
  ctx.save()
  ctx.shadowColor = 'rgba(20,60,10,0.35)'
  ctx.shadowBlur = S * 0.035
  ctx.shadowOffsetY = S * 0.012
  ctx.fillStyle = '#ffffff'
  ctx.fill(rrPath(x - bw, y - bw, w + bw * 2, h + bw * 2, r + bw))
  ctx.restore()
  ctx.save()
  ctx.clip(rrPath(x, y, w, h, r))
  if (pict) {
    const s = Math.max(w / pict.iw, h / pict.ih)
    ctx.drawImage(pict.img, x + (w - pict.iw * s) / 2, y + (h - pict.ih * s) / 2, pict.iw * s, pict.ih * s)
  } else {
    const g = ctx.createLinearGradient(x, y, x + w, y + h)
    g.addColorStop(0, sunGreen(rgb))
    g.addColorStop(1, shade(rgb, 0.2))
    ctx.fillStyle = g
    ctx.fillRect(x, y, w, h)
  }
  ctx.restore()
  ctx.save()
  ctx.strokeStyle = shade(rgb, -0.3, 0.9)
  ctx.lineWidth = Math.max(1, S * 0.0025)
  ctx.stroke(rrPath(x + bw * 0.9, y + bw * 0.9, w - bw * 1.8, h - bw * 1.8, Math.max(0, r - bw * 0.9)))
  ctx.restore()
  if (label) {
    const ts = Math.min(S * 0.038, h * 0.12)
    setFont(ctx, ts, { family: 'round', weight: 900 })
    const tw = ctx.measureText(label).width + ts * 1.4
    const th = ts * 1.7
    const lx = x + w / 2 - tw / 2
    const ly = y + h - th / 2
    ctx.save()
    ctx.fillStyle = shade(rgb, 0.15)
    ctx.fill(rrPath(lx, ly, tw, th, th / 2))
    ctx.lineWidth = Math.max(2, S * 0.005)
    ctx.strokeStyle = '#ffffff'
    ctx.stroke(rrPath(lx, ly, tw, th, th / 2))
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, lx + tw / 2, ly + th * 0.53)
    ctx.restore()
  }
}

function paintCards(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const { t, dur, kOut } = lifeOf(v, item, 0.55, 0.3)
  if (kOut <= 0.001) return
  const rgb = rgbOf(wstr(v, 'color', '#38a84a'))
  const face = faceRect(item, box, null)
  const list = Array.from({ length: 4 }, (_, i) => pictOf(tools.image(wstr(v, i ? `img${i + 1}` : 'img', '')) ?? null))
  const labels = listOf(wstr(v, 'items', ''))
  let last = -1
  list.forEach((p, i) => {
    if (p) last = i
  })
  const layout = wstr(v, 'layout', 'single')
  const n = clamp(Math.max(last + 1, labels.length, layout === 'grid' ? 4 : layout === 'pair' ? 2 : 1), 1, 4)
  const cues = cueTimes(v, n, dur, layout !== 'single' && layout !== 'stack')
  const c = cueIndex(cues, t)
  const inSec = clamp(wnum(v, 'inSec', 0.55), 0.1, 2)
  const zone0 = zoneOf(wstr(v, 'pos', 'auto'), W, H, face, land, 0.36)
  const zw = Math.min(zone0.w, W * clamp(wnum(v, 'size', 0.8), 0.3, 1))
  const zone: Box = { x: zone0.x + (zone0.w - zw) / 2, y: zone0.y, w: zw, h: zone0.h }
  const slots: Box[] = []
  const gap = S * 0.03
  if (layout === 'pair') {
    const w = (zone.w - gap) / 2
    const h = Math.min(zone.h, w * 0.8)
    for (let i = 0; i < 2; i += 1) slots.push({ x: zone.x + i * (w + gap), y: zone.y + (zone.h - h) / 2, w, h })
  } else if (layout === 'grid') {
    const w = (zone.w - gap) / 2
    const h = Math.min((zone.h - gap) / 2, w * 0.66)
    for (let i = 0; i < 4; i += 1) slots.push({ x: zone.x + (i % 2) * (w + gap), y: zone.y + (zone.h - h * 2 - gap) / 2 + Math.floor(i / 2) * (h + gap), w, h })
  } else {
    const p = list[c] ?? list[0] ?? null
    const aspect = p ? clamp(p.iw / Math.max(1, p.ih), 0.6, 2) : 1.4
    let w = zone.w
    let h = w / aspect
    if (h > zone.h) {
      h = zone.h
      w = h * aspect
    }
    for (let i = 0; i < n; i += 1) slots.push({ x: zone.x + (zone.w - w) / 2, y: zone.y + (zone.h - h) / 2, w, h })
  }
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kOut
  /** 沿一条弧线飞进来：从画面外（左下 / 右下轮流）划到位，带一点转，落正 */
  const fly = (i: number, k: number, slot: Box, alpha = 1): void => {
    if (k <= 0.001) return
    const e = easeOut(clamp01(k))
    const fromLeft = i % 2 === 0
    const sx = fromLeft ? -slot.w : W + slot.w
    const sy = H + slot.h * 0.2
    const tx = slot.x + slot.w / 2
    const ty = slot.y + slot.h / 2
    const mx = (sx + tx) / 2
    const my = Math.min(sy, ty) - S * 0.25
    const q = 1 - e
    const x = q * q * sx + 2 * q * e * mx + e * e * tx
    const y = q * q * sy + 2 * q * e * my + e * e * ty
    const settle = easeBack(clamp01(k), 1.3)
    ctx.save()
    ctx.globalAlpha *= alpha * clamp01(k * 3)
    ctx.translate(x, y)
    ctx.rotate((fromLeft ? -1 : 1) * 0.35 * (1 - clamp01(settle)))
    ctx.scale(0.7 + 0.3 * clamp(settle, 0, 1.08), 0.7 + 0.3 * clamp(settle, 0, 1.08))
    card(ctx, rgb, list[i] ?? null, -slot.w / 2, -slot.h / 2, slot.w, slot.h, S, labels[i] ?? '')
    ctx.restore()
    // 飞行的那一段带一笔光带（在卡片后面拖着）
    if (boolParam(v, 'ribbon', true) && k < 1) {
      const path = new Path2D()
      for (let j = 0; j <= 24; j += 1) {
        const u = (j / 24) * e
        const qq = 1 - u
        const px = qq * qq * sx + 2 * qq * u * mx + u * u * tx
        const py = qq * qq * sy + 2 * qq * u * my + u * u * ty
        if (j === 0) path.moveTo(px, py)
        else path.lineTo(px, py)
      }
      glowStroke(ctx, path, S * 0.008, '#f4ffe6', (1 - clamp01(k)) * 0.9)
    }
  }
  if (layout === 'single') {
    const since = t - cues[c]
    if (c > 0 && since < 0.35) fly(c - 1, 1, slots[c - 1], 1 - since / 0.35)
    fly(c, since / inSec, slots[c])
  } else if (layout === 'stack') {
    for (let i = 0; i <= c; i += 1) {
      const slot = slots[i]
      const off = (c - i) * S * 0.02
      ctx.save()
      ctx.translate((i % 2 === 0 ? -1 : 1) * off, -off)
      fly(i, (t - cues[i]) / inSec, slot, i === c ? 1 : 0.95)
      ctx.restore()
    }
  } else {
    for (let i = 0; i < slots.length; i += 1) fly(i, (t - cues[i]) / inSec, slots[i])
  }
  ctx.restore()
}

// ── fx-eb3-gword 花字 ───────────────────────────────────────────────

function paintWord(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues): void {
  const { W, H, S, land } = frameOf(work)
  const { t, kOut } = lifeOf(v, item, 0.5, 0.25)
  if (kOut <= 0.001) return
  const rgb = rgbOf(wstr(v, 'color', '#38a84a'))
  const face = faceRect(item, box, null)
  const lines = wstr(v, 'text', '').split('|').map((s) => s.trim()).filter(Boolean)
  if (!lines.length) return
  const zone = zoneOf(wstr(v, 'pos', 'auto'), W, H, face, land, 0.24)
  let size = clamp(wnum(v, 'size', 0.13), 0.03, 0.4) * S
  for (const line of lines) {
    setFont(ctx, size, { family: 'round', weight: 900 })
    const w = ctx.measureText(line.replace(/\*\*/g, '')).width * 1.08
    if (w > zone.w) size *= zone.w / w
  }
  const sub = wstr(v, 'sub', '').trim()
  const lh = size * 1.18
  const total = lh * lines.length + (sub ? size * 0.6 : 0)
  if (total > zone.h) size *= zone.h / total
  const cx = zone.x + zone.w / 2
  let y = zone.y + zone.h / 2 - (lh * (lines.length - 1)) / 2 - (sub ? size * 0.3 : 0)
  const inSec = clamp(wnum(v, 'inSec', 0.5), 0.1, 2)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kOut
  let widest = 0
  lines.forEach((line, i) => {
    widest = Math.max(widest, roundLine(ctx, rgb, line, cx, y, size, clamp01((t - i * 0.12) / inSec)))
    y += lh
  })
  // 底下一笔光带下划线（从左往右画出来）
  if (boolParam(v, 'underline', true)) {
    const k = clamp01((t - inSec * 0.6) / 0.5)
    if (k > 0) {
      const ux = cx - widest / 2
      const uy = y - lh + size * 0.62
      const path = new Path2D()
      for (let j = 0; j <= 30 * k; j += 1) {
        const u = j / 30
        const px = ux - size * 0.2 + u * (widest + size * 0.4)
        const py = uy + Math.sin(u * Math.PI) * size * 0.12 - u * size * 0.05
        if (j === 0) path.moveTo(px, py)
        else path.lineTo(px, py)
      }
      glowStroke(ctx, path, Math.max(2, size * 0.06), '#f4ffe6')
    }
  }
  // 两三颗星光
  const r = rand(17)
  for (let i = 0; i < 3; i += 1) {
    const a = r() * TAU
    const d = widest * (0.5 + r() * 0.15)
    const x = cx + Math.cos(a) * d
    const yy = zone.y + zone.h / 2 + Math.sin(a) * lh * lines.length * 0.6
    const tw = clamp01((t - 0.3 - i * 0.1) / 0.3) * (0.6 + 0.4 * Math.sin(t * 4 + i))
    const s = size * 0.16 * tw
    if (s < 0.5) continue
    ctx.save()
    ctx.translate(x, yy)
    ctx.fillStyle = '#ffffff'
    ctx.shadowColor = 'rgba(255,255,220,0.9)'
    ctx.shadowBlur = s * 2
    ctx.beginPath()
    for (let j = 0; j < 8; j += 1) {
      const rr = j % 2 === 0 ? s : s * 0.28
      const b = (j / 8) * TAU
      if (j === 0) ctx.moveTo(Math.cos(b) * rr, Math.sin(b) * rr)
      else ctx.lineTo(Math.cos(b) * rr, Math.sin(b) * rr)
    }
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }
  if (sub) {
    const ss = size * 0.34
    ctx.save()
    ctx.globalAlpha *= clamp01((t - inSec * 0.8) / 0.4)
    setFont(ctx, ss, { family: 'round', weight: 800 })
    const tw = ctx.measureText(sub).width + ss * 1.4
    const sy = y - lh + size * 0.95
    ctx.fillStyle = shade(rgb, 0.15)
    ctx.fill(rrPath(cx - tw / 2, sy, tw, ss * 1.7, ss * 0.85))
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(sub, cx, sy + ss * 0.88)
    ctx.restore()
  }
  ctx.restore()
}

// ── fx-eb3-gcloud 云朵转场 ──────────────────────────────────────────

function paintCloud(work: HTMLCanvasElement, ctx: Ctx, _box: Box, item: FxItem, v: MotionValues): void {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.2, item.duration ?? 0.8)
  const p = clamp01(t / dur)
  const rgb = rgbOf(wstr(v, 'color', '#38a84a'))
  const dens = clamp(wnum(v, 'density', 1), 0.3, 2)
  // 云墙从下往上推过整屏：p = 0.5 时盖满，之后继续往上走、露出下一段
  const rise = easeInOut(p) * (H * 2.3)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const rows = Math.round(7 * dens)
  for (let i = 0; i < rows; i += 1) {
    const y = H * 1.25 + i * H * 0.16 - rise
    if (y < -H * 0.4 || y > H * 1.5) continue
    ctx.save()
    ctx.translate((i % 2) * S * 0.12, 0)
    cloudBand(ctx, W + S * 0.3, y, S * (1.1 + (i % 3) * 0.15), rgb, t * 3 + i, 1, 5 + i * 3)
    ctx.restore()
    // 云墙里面填满白（云和云之间不露缝）
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, y, W, H * 0.17)
  }
  if (boolParam(v, 'rays', true) && p > 0.2 && p < 0.8) {
    const a = 1 - Math.abs(p - 0.5) / 0.3
    const g = ctx.createRadialGradient(W * 0.5, H * 0.45, 0, W * 0.5, H * 0.45, Math.max(W, H) * 0.7)
    g.addColorStop(0, `rgba(255,255,230,${0.6 * a})`)
    g.addColorStop(1, 'rgba(255,255,230,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  }
  ctx.restore()
}

export const EB3E_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-gframe': paintFrame,
  'fx-eb3-gribbon': paintRibbon,
  'fx-eb3-gtitle': paintTitle,
  'fx-eb3-gcards': paintCards,
  'fx-eb3-gword': (work, ctx, box, item, v) => paintWord(work, ctx, box, item, v),
  'fx-eb3-gcloud': (work, ctx, box, item, v) => paintCloud(work, ctx, box, item, v)
}

export function paintEb3eThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3E_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const rgb = rgbOf('#38a84a')
  const g = grass(W, H, rgb)
  if (g) ctx.drawImage(g, 0, 0)
  if (id === 'fx-eb3-gframe' || id === 'fx-eb3-gcards') {
    ctx.fillStyle = '#ffffff'
    ctx.fill(rrPath(W * 0.08, H * 0.08, W * 0.84, H * 0.7, S * 0.05))
    ctx.fillStyle = '#5b6274'
    ctx.fill(rrPath(W * 0.1, H * 0.1, W * 0.8, H * 0.66, S * 0.04))
    if (id === 'fx-eb3-gcards') card(ctx, rgb, null, W * 0.25, H * 0.42, W * 0.5, H * 0.28, S, 'CARD')
    cloudBand(ctx, W, H * 0.95, S, rgb, 0, 1)
  } else if (id === 'fx-eb3-gribbon') {
    const p = new Path2D()
    p.moveTo(W * 0.05, H * 0.2)
    p.bezierCurveTo(W * 0.6, H * 0.0, W * 0.2, H * 0.9, W * 0.95, H * 0.75)
    glowStroke(ctx, p, S * 0.02, '#f4ffe6')
  } else if (id === 'fx-eb3-gtitle') logoBlock(ctx, rgb, 'MONO', W * 0.1, H * 0.3, S * 0.25, 1)
  else if (id === 'fx-eb3-gword') roundLine(ctx, rgb, '先看**肤色**', W / 2, H / 2, S * 0.2, 1)
  else cloudBand(ctx, W, H * 0.6, S * 1.2, rgb, 0, 1)
  return true
}
