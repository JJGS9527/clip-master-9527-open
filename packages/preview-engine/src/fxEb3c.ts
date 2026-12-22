/**
 * 视频效果「多层版式」第三批：第六种剪辑风格「花爆海报」（fx-eb3-bloom）。
 *
 * 照一张单色玫红的毕业展海报提炼：白纸海报上一朵从中心炸开的大花，十来片花瓣每片一种肌理
 * （半调网点、方格网、斜线、像素块、波点、渐变），花瓣尖上甩出火焰一样的弯钩，四周飞着放射虚线、六角星和小圆点；
 * 整朵花冲出纸边、外面一圈白色模切边（贴纸感）；右上角一行弹跳的粗圆体大字，四角是小号的信息字。全图只有一种颜色（玫红）的深浅。
 *
 * 做成口播版式：
 * - host（主持）：海报铺满画面，花从人身后炸开、一直缓慢地转和呼吸；人抠像站在花前面（matte_layer 抠的那层上用），
 *   人可以保持原色，也可以压成玫红单色（和海报一个调子）；没抠像时人放进花心的一块模切贴纸窗里。
 * - pop（炸开转场）：讲到重点时花从脸的位置一下炸满整屏、再收回去，盖住剪切点或给重点「砸」一下。
 * 讲到 times 里的时间点花瓣跟着弹一下（卡重点 / 卡拍）。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import { previewLog } from './previewLog'
import { easeBack, easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import {
  C,
  R,
  Sel,
  T,
  clamp,
  clamp01,
  faceRect,
  frameOf,
  isMatted,
  sec,
  setFont,
  timeOf,
  type Box,
  type Ctx,
  type FxItem
} from './fxWgKit'

const TAU = Math.PI * 2

export const EB3C_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-bloom',
    name: '花爆海报（单色玫红海报 + 从人身后炸开的肌理大花）',
    category: 'eb3',
    durationFrames: 180,
    params: [
      Sel('mode', '用法', 'look', 'host', [
        ['host', '主持：海报铺满，花在人身后一直转（人要 matte_layer 抠像，没抠就放进花心贴纸窗）'],
        ['pop', '炸开转场：花从脸的位置炸满整屏再收回（盖剪切点 / 砸重点）']
      ]),
      C('color', '海报主色', '#ff1f8e'),
      C('paper', '纸色', '#ffffff'),
      T('title', '右上角大字（| 分行）', 'U!|WHO?'),
      T('sub', '大字下面的小字（| 分行）', '굳세게 피어날|우리에게'),
      T('info', '四角小字（| 分隔：左上、右上、左下、右下；每块里 / 换行）', '2026/毕业设计展|11.11 — 11.16|KYUNGSUNG/UNIVERSITY|OPENING/5PM'),
      Sel('person', '人物', 'look', 'natural', [
        ['natural', '原色'],
        ['duo', '压成海报主色的单色']
      ]),
      R('personScale', '人物大小（抠像时；人缩小站在纸的下半，花才露得出来）', 'transform', 0.3, 1.2, 0.01, 0.7),
      R('petals', '花瓣数', 'look', 6, 16, 1, 11),
      R('size', '花的大小', 'transform', 0.5, 1.6, 0.01, 1),
      R('cx', '花心左右（0 = 跟着脸）', 'transform', -0.5, 0.5, 0.005, 0),
      R('cy', '花心高低（0 = 抠像时在头后、没抠像时在胸口）', 'transform', -0.5, 0.5, 0.005, 0),
      R('spin', '转速（度 / 秒）', 'anim', -30, 30, 0.5, 5),
      R('cut', '模切白边粗细', 'look', 0, 0.05, 0.001, 0.018),
      T('times', '花瓣弹一下的秒数（逗号分隔：卡重点 / 卡拍）', ''),
      R('seed', '花样（换一个数换一种排法）', 'look', 1, 99, 1, 7),
      sec(R('inSec', '开花用时', 'anim', 0.1, 2, 0.01, 0.8)),
      sec(R('outSec', '收花用时（0 = 不收）', 'anim', 0, 2, 0.01, 0.5))
    ]
  }
]

export const EB3C_IDS: ReadonlySet<string> = new Set(EB3C_EFFECT_ASSETS.map((item) => item.id))

// ── 颜色、随机 ──────────────────────────────────────────────────────

export function rgbOf(hex: string): [number, number, number] {
  const m = hex.trim().match(/^#?([0-9a-f]{6})$/i)
  if (!m) return [255, 31, 142]
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** 主色和白之间：k = 0 白，1 主色 */
export function tint(rgb: [number, number, number], k: number, a = 1): string {
  const [r, g, b] = rgb.map((c) => Math.round(255 + (c - 255) * clamp01(k)))
  return `rgba(${r},${g},${b},${a})`
}

export function rand(seed: number): () => number {
  let s = Math.floor(seed * 9301 + 49297) % 233280
  return () => {
    s = (s * 9301 + 49297) % 233280
    return s / 233280
  }
}

// ── 肌理（一张小图案铺满花瓣） ──────────────────────────────────────

export type Texture = 'halftone' | 'grid' | 'stripe' | 'pixel' | 'spots' | 'gradient' | 'dash'
const TEXTURES: Texture[] = ['halftone', 'grid', 'gradient', 'stripe', 'pixel', 'spots', 'dash']

const tiles = new Map<string, HTMLCanvasElement>()
export function tileOf(kind: Texture, color: string, px: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const size = Math.max(6, Math.round(px))
  const key = `${kind}|${color}|${size}`
  const hit = tiles.get(key)
  if (hit) return hit
  if (tiles.size > 48) tiles.clear()
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const g = c.getContext('2d')
  if (!g) return null
  g.fillStyle = color
  g.strokeStyle = color
  if (kind === 'halftone') {
    g.beginPath()
    g.arc(size / 2, size / 2, size * 0.28, 0, TAU)
    g.fill()
  } else if (kind === 'grid') {
    g.lineWidth = Math.max(1, size * 0.14)
    g.strokeRect(0, 0, size, size)
  } else if (kind === 'stripe') {
    g.lineWidth = Math.max(1, size * 0.2)
    g.beginPath()
    g.moveTo(-size * 0.2, size * 1.2)
    g.lineTo(size * 1.2, -size * 0.2)
    g.moveTo(-size * 0.7, size * 0.7)
    g.lineTo(size * 0.7, -size * 0.7)
    g.moveTo(size * 0.3, size * 1.7)
    g.lineTo(size * 1.7, size * 0.3)
    g.stroke()
  } else if (kind === 'pixel') {
    const r = rand(size)
    const cell = size / 4
    for (let y = 0; y < 4; y += 1) for (let x = 0; x < 4; x += 1) if (r() > 0.45) g.fillRect(x * cell + 0.5, y * cell + 0.5, cell - 1, cell - 1)
  } else if (kind === 'dash') {
    g.lineWidth = Math.max(1, size * 0.12)
    g.beginPath()
    g.moveTo(size * 0.15, size * 0.3)
    g.lineTo(size * 0.55, size * 0.3)
    g.moveTo(size * 0.45, size * 0.75)
    g.lineTo(size * 0.9, size * 0.75)
    g.stroke()
  }
  tiles.set(key, c)
  return c
}

// ── 花瓣 ────────────────────────────────────────────────────────────

type Petal = { ang: number; len: number; wid: number; tex: Texture; shade: number; hook: number; lag: number }

export function petalsOf(n: number, seed: number): Petal[] {
  const r = rand(seed)
  return Array.from({ length: n }, (_, i) => ({
    ang: (i / n) * TAU + (r() - 0.5) * 0.35,
    len: 0.72 + r() * 0.42,
    wid: 0.26 + r() * 0.16,
    tex: TEXTURES[Math.floor(r() * TEXTURES.length)] ?? 'halftone',
    shade: 0.28 + r() * 0.5,
    // 一半的花瓣尖上甩一个弯钩（正负 = 往哪边弯）
    hook: r() > 0.45 ? (r() > 0.5 ? 1 : -1) : 0,
    lag: r() * 0.25
  }))
}

/** 花瓣轮廓（局部坐标：花心在原点，沿 +x 伸出去，长 L 宽 w） */
export function petalPath(L: number, w: number): Path2D {
  const p = new Path2D()
  p.moveTo(L * 0.06, 0)
  p.bezierCurveTo(L * 0.22, -w * 0.62, L * 0.82, -w * 0.72, L, -w * 0.08)
  p.bezierCurveTo(L * 1.03, w * 0.1, L * 0.86, w * 0.7, L * 0.55, w * 0.6)
  p.bezierCurveTo(L * 0.3, w * 0.52, L * 0.12, w * 0.3, L * 0.06, 0)
  p.closePath()
  return p
}

/** 花瓣尖上的火焰弯钩（实色月牙） */
export function hookPath(L: number, w: number, dir: number): Path2D {
  const p = new Path2D()
  const x = L * 0.92
  const y = -w * 0.12 * dir
  p.moveTo(x - L * 0.06, y)
  p.quadraticCurveTo(x + L * 0.22, y - dir * w * 0.95, x + L * 0.02, y - dir * w * 1.25)
  p.quadraticCurveTo(x + L * 0.12, y - dir * w * 0.7, x - L * 0.06, y)
  p.closePath()
  return p
}

export function fillTexture(ctx: Ctx, path: Path2D, tex: Texture, rgb: [number, number, number], shade: number, L: number, w: number, S: number): void {
  ctx.save()
  ctx.clip(path)
  // 底：从花心的白渐到主色的浅色（每片深浅不一）
  const g = ctx.createLinearGradient(0, 0, L, 0)
  g.addColorStop(0, tint(rgb, 0.08))
  g.addColorStop(1, tint(rgb, shade))
  ctx.fillStyle = g
  ctx.fillRect(0, -w, L * 1.1, w * 2)
  if (tex === 'gradient') {
    const g2 = ctx.createLinearGradient(L * 0.3, 0, L, 0)
    g2.addColorStop(0, tint(rgb, 0, 0))
    g2.addColorStop(1, tint(rgb, 1, 0.85))
    ctx.fillStyle = g2
    ctx.fillRect(0, -w, L * 1.1, w * 2)
  } else if (tex === 'spots') {
    ctx.fillStyle = tint(rgb, 0.9)
    ctx.fillRect(L * 0.25, -w, L, w * 2)
    ctx.fillStyle = '#ffffff'
    const step = S * 0.04
    for (let x = L * 0.3; x < L; x += step) for (let y = -w; y < w; y += step) ctx.beginPath(), ctx.arc(x + ((Math.round(y / step) % 2) * step) / 2, y, step * 0.2, 0, TAU), ctx.fill()
  } else {
    const tile = tileOf(tex, tint(rgb, 1), S * (tex === 'grid' ? 0.026 : tex === 'pixel' ? 0.05 : 0.02))
    const pat = tile ? ctx.createPattern(tile, 'repeat') : null
    if (pat) {
      // 肌理越往外越浓（半调网点的感觉）
      ctx.fillStyle = pat
      const bands = 5
      for (let b = 0; b < bands; b += 1) {
        ctx.globalAlpha = 0.25 + (b / bands) * 0.75
        ctx.fillRect((L * b) / bands, -w, L / bands + 1, w * 2)
      }
      ctx.globalAlpha = 1
    }
  }
  ctx.restore()
}

/**
 * 整朵花。k = 开花进度（0..1+），bump = 弹一下的量；cut = 模切白边粗细（像素，0 = 不要）。
 * 先画所有花瓣的白色描边（模切边），再画花瓣和弯钩，最后画中心的小花。
 */
export function drawBloom(ctx: Ctx, cx: number, cy: number, R0: number, rot: number, petals: Petal[], rgb: [number, number, number], k: number, bump: number, cut: number, S: number, t: number, rosette: boolean): void {
  const items = petals.map((p, i) => {
    const kk = clamp(easeBack((k - p.lag) / (1 - p.lag * 0.5), 1.4), 0, 1.25)
    const breathe = 1 + 0.035 * Math.sin(t * 1.6 + i * 1.3) + bump * (0.6 + 0.4 * Math.sin(i * 2.1))
    const L = R0 * p.len * kk * breathe
    const w = R0 * p.wid * Math.min(1, kk * 1.3)
    return { p, L, w, a: rot + p.ang + 0.04 * Math.sin(t * 0.9 + i) }
  })
  if (cut > 0.5) {
    ctx.save()
    ctx.strokeStyle = '#ffffff'
    ctx.lineJoin = 'round'
    ctx.lineWidth = cut * 2
    ctx.shadowColor = 'rgba(60,20,40,0.18)'
    ctx.shadowBlur = S * 0.03
    for (const it of items) {
      if (it.L < 2) continue
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(it.a)
      ctx.stroke(petalPath(it.L, it.w))
      if (it.p.hook) ctx.stroke(hookPath(it.L, it.w, it.p.hook))
      ctx.restore()
    }
    ctx.restore()
  }
  for (const it of items) {
    if (it.L < 2) continue
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(it.a)
    fillTexture(ctx, petalPath(it.L, it.w), it.p.tex, rgb, it.p.shade, it.L, it.w, S)
    if (it.p.hook) {
      ctx.fillStyle = tint(rgb, 1)
      ctx.fill(hookPath(it.L, it.w, it.p.hook))
    }
    ctx.restore()
  }
  if (rosette) {
    // 花心：一朵实色小花 + 白芯
    const r = R0 * 0.2 * clamp(easeBack(k * 1.2, 1.6), 0, 1.2)
    if (r > 1) {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(-rot * 1.5)
      ctx.fillStyle = tint(rgb, 1)
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * TAU
        ctx.beginPath()
        ctx.ellipse(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7, r * 0.55, r * 0.32, a, 0, TAU)
        ctx.fill()
      }
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(0, 0, r * 0.42, 0, TAU)
      ctx.fill()
      ctx.restore()
    }
  }
}

/** 放射虚线 + 六角星 + 小圆点（围着花心，往外流动） */
export function sparks(ctx: Ctx, cx: number, cy: number, R0: number, rgb: [number, number, number], k: number, t: number, S: number, seed: number, W: number, H: number): void {
  const r = rand(seed * 3 + 1)
  ctx.save()
  ctx.globalAlpha *= clamp01(k * 1.5)
  ctx.strokeStyle = tint(rgb, 1)
  ctx.fillStyle = tint(rgb, 1)
  ctx.lineCap = 'round'
  ctx.lineWidth = Math.max(1.5, S * 0.006)
  for (let i = 0; i < 18; i += 1) {
    const a = r() * TAU
    const r0 = R0 * (0.9 + r() * 0.5)
    const len = S * (0.03 + r() * 0.05)
    const flow = ((t * 0.12 + r()) % 1) * R0 * 0.35
    const d = r0 + flow
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d)
    ctx.lineTo(cx + Math.cos(a) * (d + len), cy + Math.sin(a) * (d + len))
    ctx.stroke()
  }
  for (let i = 0; i < 12; i += 1) {
    const x = r() * W
    const y = r() * H
    const tw = 0.6 + 0.4 * Math.sin(t * 3 + i * 1.7)
    if (r() > 0.5) {
      // 六角星（三根交叉的短线）
      const s = S * (0.012 + r() * 0.01) * tw
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(t * 0.8 + i)
      ctx.lineWidth = Math.max(1, S * 0.004)
      for (let j = 0; j < 3; j += 1) {
        const a = (j / 3) * Math.PI
        ctx.beginPath()
        ctx.moveTo(Math.cos(a) * s, Math.sin(a) * s)
        ctx.lineTo(-Math.cos(a) * s, -Math.sin(a) * s)
        ctx.stroke()
      }
      ctx.restore()
    } else {
      ctx.beginPath()
      ctx.arc(x, y, S * (0.005 + r() * 0.008) * tw, 0, TAU)
      ctx.fill()
    }
  }
  ctx.restore()
}

/** 右上角弹跳大字：每个字各自歪一点、上下错一点，一个个弹出来；旁边甩两道小弧线 */
function bounceTitle(ctx: Ctx, raw: string, sub: string, x1: number, y0: number, maxW: number, S: number, rgb: [number, number, number], t: number, inSec: number): void {
  const lines = raw.split('|').map((s) => s.trim()).filter(Boolean)
  if (!lines.length) return
  let size = S * 0.17
  setFont(ctx, size, { family: 'douyin', weight: 900 })
  for (const line of lines) {
    const w = ctx.measureText(line).width * 1.08
    if (w > maxW) size *= maxW / w
  }
  let idx = 0
  let y = y0 + size * 0.5
  const color = tint(rgb, 1)
  for (const line of lines) {
    setFont(ctx, size, { family: 'douyin', weight: 900 })
    const chars = Array.from(line)
    const ws = chars.map((ch) => ctx.measureText(ch).width * 1.04)
    let x = x1 - ws.reduce((a, b) => a + b, 0)
    chars.forEach((ch, i) => {
      const k = easeBack((t - inSec * 0.4 - idx * 0.06) / 0.45, 1.8)
      if (k > 0.001) {
        const wob = Math.sin(idx * 2.7) * 0.14 + Math.sin(t * 2 + idx) * 0.03
        ctx.save()
        ctx.translate(x + ws[i] / 2, y + Math.sin(idx * 1.9) * size * 0.06)
        ctx.rotate(wob)
        ctx.scale(clamp(k, 0.2, 1.2), clamp(k, 0.2, 1.2))
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.lineJoin = 'round'
        ctx.lineWidth = size * 0.12
        ctx.strokeStyle = '#ffffff'
        ctx.strokeText(ch, 0, 0)
        ctx.fillStyle = color
        ctx.fillText(ch, 0, 0)
        ctx.restore()
      }
      x += ws[i]
      idx += 1
    })
    y += size * 0.92
  }
  // 两道甩出去的小弧线
  const ks = clamp01((t - inSec * 0.4 - idx * 0.06) / 0.3)
  if (ks > 0) {
    ctx.save()
    ctx.strokeStyle = color
    ctx.lineWidth = Math.max(2, size * 0.06)
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.arc(x1 + size * 0.1, y0 + size * 0.6, size * 0.45, -0.9, -0.9 + 1.2 * ks)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(x1 + size * 0.1, y0 + size * 0.6, size * 0.62, -0.7, -0.7 + 0.9 * ks)
    ctx.stroke()
    ctx.restore()
  }
  const subs = sub.split('|').map((s) => s.trim()).filter(Boolean)
  if (subs.length) {
    const ss = size * 0.2
    ctx.save()
    ctx.globalAlpha *= clamp01((t - inSec) / 0.4)
    setFont(ctx, ss, { family: 'sans', weight: 800 })
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = color
    subs.forEach((s, i) => ctx.fillText(s, x1, y + ss * 0.4 + i * ss * 1.3))
    ctx.restore()
  }
}

function cornerInfo(ctx: Ctx, info: string, paper: Box, S: number, rgb: [number, number, number], k: number): void {
  const blocks = info.split('|')
  if (!blocks.some((b) => b.trim())) return
  const size = S * 0.024
  const pad = S * 0.035
  ctx.save()
  ctx.globalAlpha *= clamp01(k)
  ctx.fillStyle = tint(rgb, 1)
  setFont(ctx, size, { family: 'sans', weight: 800 })
  const spots: Array<[number, number, CanvasTextAlign, boolean]> = [
    [paper.x + pad, paper.y + pad, 'left', false],
    [paper.x + paper.w * 0.42, paper.y + pad, 'left', false],
    [paper.x + pad, paper.y + paper.h - pad, 'left', true],
    [paper.x + paper.w - pad, paper.y + paper.h - pad, 'right', true]
  ]
  blocks.slice(0, 4).forEach((block, i) => {
    const lines = block.split('/').map((s) => s.trim()).filter(Boolean)
    const [x, y, align, up] = spots[i] ?? spots[0]
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    lines.forEach((line, j) => {
      const yy = up ? y - (lines.length - 1 - j) * size * 1.3 : y + j * size * 1.3
      ctx.fillText(line, x, yy)
    })
  })
  ctx.restore()
}

/** 人压成海报主色的单色（暗处 = 主色，亮处 = 白），保留抠像的透明 */
const duoCanvas: { c: HTMLCanvasElement | null } = { c: null }
export function duotone(src: HTMLCanvasElement, rgb: [number, number, number]): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  duoCanvas.c ??= document.createElement('canvas')
  const c = duoCanvas.c
  if (c.width !== src.width || c.height !== src.height) {
    c.width = src.width
    c.height = src.height
  }
  const g = c.getContext('2d')
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalCompositeOperation = 'source-over'
  g.clearRect(0, 0, c.width, c.height)
  g.filter = 'grayscale(1) contrast(1.25) brightness(1.08)'
  g.drawImage(src, 0, 0)
  g.filter = 'none'
  g.globalCompositeOperation = 'screen'
  g.fillStyle = tint(rgb, 1)
  g.fillRect(0, 0, c.width, c.height)
  g.globalCompositeOperation = 'destination-in'
  g.drawImage(src, 0, 0)
  g.globalCompositeOperation = 'source-over'
  return c
}

let placedC: HTMLCanvasElement | null = null
function placedCanvas(W: number, H: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  placedC ??= document.createElement('canvas')
  if (placedC.width !== W || placedC.height !== H) {
    placedC.width = W
    placedC.height = H
  }
  return placedC
}

function bumpAt(v: MotionValues, t: number): number {
  const times = wstr(v, 'times', '')
    .split(',')
    .map((s) => parseFloat(s.trim()))
    .filter((n) => Number.isFinite(n))
  let b = 0
  for (const at of times) {
    const d = t - at
    if (d >= 0 && d < 0.6) b = Math.max(b, Math.sin(Math.min(1, d / 0.12) * Math.PI * 0.5) * Math.exp(-d * 6) * 0.22)
  }
  return b
}

// ── 绘制 ────────────────────────────────────────────────────────────

let warnedNoMatte = false

function paintBloom(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: { snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null }): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.3, item.duration ?? 6)
  const mode = wstr(v, 'mode', 'host')
  const rgb = rgbOf(wstr(v, 'color', '#ff1f8e'))
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot('eb3-bloom', work)
  if (!snap) return
  const face = faceRect(item, box, matted ? snap : null)
  const petals = petalsOf(Math.round(clamp(wnum(v, 'petals', 11), 4, 20)), Math.round(wnum(v, 'seed', 7)))
  const seed = Math.round(wnum(v, 'seed', 7))
  const inSec = clamp(wnum(v, 'inSec', 0.8), 0.1, 2)
  const outSec = clamp(wnum(v, 'outSec', 0.5), 0, 2)
  const spin = (wnum(v, 'spin', 5) * Math.PI) / 180
  const cutW = clamp(wnum(v, 'cut', 0.018), 0, 0.08) * S
  const bump = bumpAt(v, t)

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)

  if (mode === 'pop') {
    // 炸开：0 → 一半时间花从脸上炸到盖满整屏，后一半收回去；画面在下面照常
    const p = clamp01(t / dur)
    const k = p < 0.5 ? easeOut(p / 0.5) : 1 - easeInOut((p - 0.5) / 0.5)
    const cx = face.x + face.w / 2
    const cy = face.y + face.h / 2
    const R0 = Math.hypot(W, H) * 0.75 * k
    ctx.drawImage(snap, 0, 0)
    if (R0 > 2) {
      // 花瓣铺满时先垫一层纸色，正中间露不出画面里的杂色
      ctx.save()
      ctx.globalAlpha = clamp01((k - 0.55) / 0.3)
      ctx.fillStyle = wstr(v, 'paper', '#ffffff')
      ctx.fillRect(0, 0, W, H)
      ctx.restore()
      drawBloom(ctx, cx, cy, R0, t * spin * 4, petals, rgb, 1, 0, cutW, S, t, true)
      sparks(ctx, cx, cy, R0 * 0.6, rgb, k, t, S, seed, W, H)
    }
    ctx.restore()
    return
  }

  // host：海报铺满
  const kIn = clamp01(t / inSec)
  const kOut = outSec > 0.01 ? clamp01((dur - t) / outSec) : 1
  const k = Math.min(kIn, 1) * (kOut < 1 ? easeInOut(kOut) : 1)
  ctx.clearRect(0, 0, W, H)
  // 纸外面一圈浅灰（花冲出纸边、模切白边才看得出来）
  ctx.fillStyle = '#ecebef'
  ctx.fillRect(0, 0, W, H)
  const m = S * 0.06
  const paper: Box = land ? { x: W * 0.08, y: m, w: W * 0.84, h: H - m * 2 } : { x: m, y: H * 0.05, w: W - m * 2, h: H * 0.9 }
  ctx.save()
  ctx.shadowColor = 'rgba(40,20,30,0.12)'
  ctx.shadowBlur = S * 0.03
  ctx.fillStyle = wstr(v, 'paper', '#ffffff')
  ctx.fillRect(paper.x, paper.y, paper.w, paper.h)
  ctx.restore()
  // 抠像时人缩小放到纸的下半（身子一直伸出画面下沿），花才露得出来；没抠像时人在花心的贴纸窗里
  const fcx0 = face.x + face.w / 2
  const fcy0 = face.y + face.h / 2
  const ps = matted ? clamp(wnum(v, 'personScale', 0.7), 0.3, 1.2) : 1
  const tfx = land ? W * 0.5 : W / 2 + (fcx0 - W / 2) * 0.3
  const tfy = matted ? Math.max(H * 0.5, H + S * 0.02 - (box.y + box.h - fcy0) * ps) : fcy0
  const mapX = (x: number): number => (matted ? tfx + (x - fcx0) * ps : x)
  const mapY = (y: number): number => (matted ? tfy + (y - fcy0) * ps : y)
  // 花心：跟着脸（在胸口偏上），参数可挪
  const fcx = mapX(fcx0)
  const cx = wnum(v, 'cx', 0) !== 0 ? W * (0.5 + wnum(v, 'cx', 0)) : fcx
  const cy = mapY(matted ? face.y + face.h * 0.4 : face.y + face.h * 1.15) + wnum(v, 'cy', 0) * H
  const R0 = (land ? H * 0.66 : W * 0.78) * clamp(wnum(v, 'size', 1), 0.3, 2)
  const rot = t * spin
  sparks(ctx, cx, cy, R0, rgb, k, t, S, seed, W, H)
  drawBloom(ctx, cx, cy, R0, rot, petals, rgb, k, bump, cutW, S, t, !matted)
  // 字：大字在右上，四角小字
  const tx = paper.x + paper.w - S * 0.05
  bounceTitle(ctx, wstr(v, 'title', ''), wstr(v, 'sub', ''), tx, paper.y + S * 0.05, paper.w * (land ? 0.36 : 0.5), S, rgb, t, inSec)
  cornerInfo(ctx, wstr(v, 'info', ''), paper, S, rgb, clamp01((t - inSec * 0.6) / 0.4) * (kOut < 1 ? kOut : 1))
  // 人
  if (matted) {
    const src = wstr(v, 'person', 'natural') === 'duo' ? duotone(snap, rgb) ?? snap : snap
    // 先把人按缩放 / 位置画进离屏（单位变换），白边投影的偏移才是真像素
    const placed = placedCanvas(W, H)
    const person = placed ?? src
    if (placed) {
      const g = placed.getContext('2d')
      if (g) {
        g.setTransform(1, 0, 0, 1, 0, 0)
        g.clearRect(0, 0, W, H)
        g.setTransform(ps, 0, 0, ps, tfx - fcx0 * ps, tfy - fcy0 * ps)
        g.drawImage(src, 0, 0)
        g.setTransform(1, 0, 0, 1, 0, 0)
      }
    }
    // 人身后一圈白色模切边（贴纸感）：本体画在画面外，只留挪回画面里的白色投影，往八个方向各挪一点拼成一圈
    if (cutW > 0.5) {
      ctx.save()
      ctx.globalAlpha = clamp01(k * 1.5)
      ctx.shadowColor = '#ffffff'
      ctx.shadowBlur = 0
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * TAU
        ctx.shadowOffsetX = W * 4 + Math.cos(a) * cutW * 0.8
        ctx.shadowOffsetY = Math.sin(a) * cutW * 0.8
        ctx.drawImage(person, -W * 4, 0)
      }
      ctx.restore()
    }
    ctx.drawImage(person, 0, 0)
  } else {
    // 没抠像：人放进花心的一块圆角贴纸窗里
    if (!warnedNoMatte) {
      warnedNoMatte = true
      previewLog.warnOnce('eb3-bloom-nomatte', 'effects', '花爆海报：没抠像，人放进了花心的贴纸窗里。要人站在花前面，先用 matte_layer 抠出一层，效果加在抠好的那层上')
    }
    const ww = (land ? H * 0.5 : W * 0.56) * (0.6 + 0.4 * easeBack(k, 1.2))
    const wh = ww * 1.2
    const x = fcx - ww / 2
    const y = cy - wh * 0.62
    const path = rrPath(x, y, ww, wh, ww * 0.18)
    ctx.save()
    ctx.globalAlpha = clamp01(k * 1.5)
    ctx.lineWidth = cutW * 2
    ctx.strokeStyle = '#ffffff'
    ctx.shadowColor = 'rgba(60,20,40,0.2)'
    ctx.shadowBlur = S * 0.03
    ctx.stroke(path)
    ctx.shadowColor = 'rgba(0,0,0,0)'
    ctx.clip(path)
    const s = Math.max(ww / box.w, wh / box.h, (wh * 0.42) / Math.max(1, face.h))
    const dx = clamp(x + ww / 2 - fcx * s, x + ww - (box.x + box.w) * s, x - box.x * s)
    const dy = clamp(y + wh * 0.42 - (face.y + face.h / 2) * s, y + wh - (box.y + box.h) * s, y - box.y * s)
    const person = wstr(v, 'person', 'natural') === 'duo' ? duotone(snap, rgb) : snap
    ctx.drawImage(person ?? snap, dx, dy, W * s, H * s)
    ctx.restore()
  }
  ctx.restore()
}

export const EB3C_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-bloom': paintBloom
}

export function paintEb3cThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3C_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const rgb = rgbOf('#ff1f8e')
  ctx.fillStyle = '#ecebef'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(W * 0.06, H * 0.06, W * 0.88, H * 0.88)
  drawBloom(ctx, W * 0.45, H * 0.58, S * 0.62, 0.3, petalsOf(11, 7), rgb, 1, 0, S * 0.015, S, 0, true)
  setFont(ctx, S * 0.2, { family: 'douyin', weight: 900 })
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = tint(rgb, 1)
  ctx.fillText('U!', W * 0.9, H * 0.2)
  return true
}
