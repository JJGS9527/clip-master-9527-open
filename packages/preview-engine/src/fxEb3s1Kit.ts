/**
 * 「多层版式」第一种剪辑风格（方格纸上下分屏）的元件车间 —— 共用画法。
 *
 * 风格 1 的所有元件（fxEb3s1.ts 版式 / 片头 / 片尾 / 章节卡 / 整屏重点，fxEb3s1Zone.ts 素材区里的各种内容）
 * 都用这里的同一套「笔」画，换哪个元件都还是同一个风格：
 * - 纸面：方格纸（五种颜色）、点阵纸、横线本、蓝图纸、牛皮纸，可慢慢漂移、角上可加淡淡的手绘涂鸦；
 * - 强调色：蓝（默认）/ 橙 / 绿 / 粉 / 紫，一条片子只用一种，3D 字、编号、勾、进度线、高亮都跟着它；
 * - 标题：黑色粗体 + **词** 强调（3D 立体字 / 荧光笔 / 手绘下划线 / 色块 / 贴纸标签五种写法，六种入场）；
 * - 卡片：深灰便签 / 白卡 / 玻璃卡 / 黄色便利贴 / 描边卡；
 * - 手绘小件：抖动线、圈、箭头、星星、闪光、勾、叉、胶带；
 * - 人物窗：底部圆角窗 / 内缩窗 / 拱门 / 圆窗 / 拍立得 / 手机框，窗里是原画（带原背景），抠像的人头探出窗沿。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import { previewLog } from './previewLog'
import { clamp, clamp01, hash, lerp, matteHead, pictOf, setFont, type Box, type Ctx, type Pict } from './fxWgKit'

export const TAU = Math.PI * 2

// ── 缓动 ──────────────────────────────────────────────────────────────

export const eOut = (t: number): number => 1 - (1 - clamp01(t)) ** 3
export const eInOut = (t: number): number => {
  const x = clamp01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
}
/** 回弹：over 越大冲得越过 */
export const eBack = (t: number, over = 1.2): number => {
  const x = clamp01(t)
  return 1 + (over + 1) * Math.pow(x - 1, 3) + over * Math.pow(x - 1, 2)
}
export const eIn = (t: number): number => clamp01(t) ** 3
/** 弹簧：落地后衰减振荡（用于盖章、落卡） */
export const eSpring = (t: number, k = 7): number => {
  const x = clamp01(t)
  return 1 - Math.exp(-k * x) * Math.cos(x * k * 1.6)
}

// ── 纸面 ──────────────────────────────────────────────────────────────

export const S1_PAPERS: Array<[string, string]> = [
  ['lavender', '浅紫方格纸（默认）'],
  ['blue', '淡蓝方格纸'],
  ['cream', '米白方格纸'],
  ['mint', '浅绿方格纸'],
  ['gray', '灰白方格纸'],
  ['dots', '点阵纸（浅紫底白点）'],
  ['notebook', '横线笔记本（左边一条红线）'],
  ['blueprint', '蓝图纸（深蓝底白格，字变白）'],
  ['kraft', '牛皮纸（暖棕底淡格）']
]

type PaperSpec = { kind: 'grid' | 'dots' | 'lines' | 'blueprint' | 'kraft'; tint: string; base: string; line: string; alpha: number; ink: string; sub: string; dark: boolean }

const PAPERS: Record<string, PaperSpec> = {
  lavender: { kind: 'grid', tint: '#c9c8ea', base: '#f7f6fb', line: '#ffffff', alpha: 0.7, ink: '#12131a', sub: '#4a4c63', dark: false },
  blue: { kind: 'grid', tint: '#b9cdea', base: '#f2f7fc', line: '#ffffff', alpha: 0.7, ink: '#12131a', sub: '#43526a', dark: false },
  cream: { kind: 'grid', tint: '#e8ddc4', base: '#fbf8f0', line: '#ffffff', alpha: 0.75, ink: '#1a160e', sub: '#6a5c44', dark: false },
  mint: { kind: 'grid', tint: '#bfe0cf', base: '#f1faf4', line: '#ffffff', alpha: 0.7, ink: '#0f1a14', sub: '#3f6052', dark: false },
  gray: { kind: 'grid', tint: '#c9cbd2', base: '#f4f5f7', line: '#ffffff', alpha: 0.7, ink: '#12131a', sub: '#4d5260', dark: false },
  dots: { kind: 'dots', tint: '#d4d2f0', base: '#f8f7fd', line: '#ffffff', alpha: 0.95, ink: '#12131a', sub: '#4a4c63', dark: false },
  notebook: { kind: 'lines', tint: '#fbfaf5', base: '#fbfaf5', line: '#9fc2e8', alpha: 0.55, ink: '#12131a', sub: '#4d5260', dark: false },
  blueprint: { kind: 'blueprint', tint: '#1d4f9a', base: '#123a78', line: '#ffffff', alpha: 0.2, ink: '#ffffff', sub: '#c7dcff', dark: true },
  kraft: { kind: 'kraft', tint: '#c9a67a', base: '#e2c9a2', line: '#fff6e6', alpha: 0.32, ink: '#20160c', sub: '#5c4630', dark: false }
}

export function paperOf(v: MotionValues): PaperSpec {
  return PAPERS[wstr(v, 'paper', 'lavender')] ?? PAPERS.lavender
}

/**
 * 画纸面。drift（0–1）= 格子慢慢往右下漂（每秒约 drift × 0.6 格）；doodle = 四角淡淡的手绘涂鸦（星星、波浪、圈）。
 */
export function drawPaper(ctx: Ctx, W: number, H: number, v: MotionValues, t: number): void {
  const p = paperOf(v)
  const S = Math.min(W, H)
  const g = ctx.createLinearGradient(0, 0, W * 0.12, H)
  g.addColorStop(0, p.tint)
  g.addColorStop(1, p.base)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  const step = Math.max(16, W / clamp(wnum(v, 'gridSize', 22), 8, 60))
  const drift = clamp01(wnum(v, 'drift', 0)) * step * 0.6 * t
  const off = ((drift % step) + step) % step
  // 外面淡入淡出（片头退场）时花纹跟着纸一起淡：都乘上进来时的不透明度
  const base = ctx.globalAlpha
  ctx.save()
  ctx.globalAlpha = base * p.alpha
  ctx.strokeStyle = p.line
  ctx.fillStyle = p.line
  ctx.lineWidth = Math.max(1, W * 0.0013)
  if (p.kind === 'dots') {
    const r = Math.max(1.2, S * 0.0032)
    ctx.beginPath()
    for (let y = off - step * 0.5; y < H + step; y += step)
      for (let x = off - step * 0.5; x < W + step; x += step) {
        ctx.moveTo(x + r, y)
        ctx.arc(x, y, r, 0, TAU)
      }
    ctx.fill()
  } else if (p.kind === 'lines') {
    const gap = step * 1.15
    ctx.beginPath()
    for (let y = gap * 2 + (off % gap); y < H; y += gap) {
      ctx.moveTo(0, Math.round(y) + 0.5)
      ctx.lineTo(W, Math.round(y) + 0.5)
    }
    ctx.stroke()
    ctx.globalAlpha = base * 0.55
    ctx.strokeStyle = '#ef7a7a'
    ctx.lineWidth = Math.max(1.5, W * 0.002)
    ctx.beginPath()
    ctx.moveTo(W * 0.085, 0)
    ctx.lineTo(W * 0.085, H)
    ctx.stroke()
  } else {
    ctx.beginPath()
    for (let x = off - step * 0.5; x < W + step; x += step) {
      ctx.moveTo(Math.round(x) + 0.5, 0)
      ctx.lineTo(Math.round(x) + 0.5, H)
    }
    for (let y = off - step * 0.5; y < H + step; y += step) {
      ctx.moveTo(0, Math.round(y) + 0.5)
      ctx.lineTo(W, Math.round(y) + 0.5)
    }
    ctx.stroke()
    if (p.kind === 'blueprint') {
      // 蓝图纸：每 5 格一条粗线
      ctx.globalAlpha = base * p.alpha * 1.6
      ctx.lineWidth = Math.max(1.5, W * 0.0022)
      ctx.beginPath()
      for (let x = off - step * 0.5; x < W + step; x += step * 5) {
        ctx.moveTo(Math.round(x) + 0.5, 0)
        ctx.lineTo(Math.round(x) + 0.5, H)
      }
      for (let y = off - step * 0.5; y < H + step; y += step * 5) {
        ctx.moveTo(0, Math.round(y) + 0.5)
        ctx.lineTo(W, Math.round(y) + 0.5)
      }
      ctx.stroke()
    }
  }
  ctx.restore()
  if (p.kind === 'kraft') {
    // 牛皮纸纤维
    ctx.save()
    for (let i = 0; i < 700; i += 1) {
      ctx.globalAlpha = base * (0.05 + 0.08 * hash(i * 1.3))
      ctx.fillStyle = hash(i * 2.1) > 0.5 ? '#fff4dc' : '#7a5a34'
      ctx.fillRect(hash(i * 3.7) * W, hash(i * 5.9) * H, S * (0.004 + 0.01 * hash(i)), S * 0.0018)
    }
    ctx.restore()
  }
  // 四角压暗
  const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.max(W, H) * 0.72)
  vg.addColorStop(0, 'rgba(20,20,30,0)')
  vg.addColorStop(1, p.dark ? 'rgba(0,8,30,0.28)' : 'rgba(20,20,30,0.1)')
  ctx.fillStyle = vg
  ctx.fillRect(0, 0, W, H)
  if (boolParam(v, 'doodle', false)) cornerDoodles(ctx, W, H, S, p, t)
}

/** 四角淡淡的手绘涂鸦（会轻轻呼吸） */
function cornerDoodles(ctx: Ctx, W: number, H: number, S: number, p: PaperSpec, t: number): void {
  const col = p.dark ? 'rgba(255,255,255,0.35)' : 'rgba(40,40,80,0.16)'
  const breathe = 1 + Math.sin(t * 2.2) * 0.05
  ctx.save()
  ctx.strokeStyle = col
  ctx.fillStyle = col
  ctx.lineWidth = Math.max(2, S * 0.004)
  ctx.lineCap = 'round'
  star(ctx, W * 0.09, H * 0.055, S * 0.03 * breathe, 0.3, false)
  sparkle(ctx, W * 0.92, H * 0.07, S * 0.026 * breathe)
  wave(ctx, W * 0.82, H * 0.6, S * 0.12, S * 0.012, 3, 11)
  scribbleCircle(ctx, W * 0.1, H * 0.62, S * 0.035, S * 0.025, 5, 1)
  ctx.restore()
}

// ── 强调色 ────────────────────────────────────────────────────────────

export const S1_ACCENTS: Array<[string, string]> = [
  ['blue', '蓝（默认）'],
  ['orange', '橙'],
  ['green', '绿'],
  ['pink', '粉'],
  ['purple', '紫']
]

export type Accent = { hi: string; lo: string; ext: string; solid: string; soft: string; marker: string }

const ACCENTS: Record<string, Accent> = {
  blue: { hi: '#8fc0ff', lo: '#2b3fd6', ext: '#1c2a86', solid: '#3a4bdc', soft: '#dfe6ff', marker: 'rgba(255,229,77,0.92)' },
  orange: { hi: '#ffc27a', lo: '#f0641e', ext: '#8a2c06', solid: '#f0701e', soft: '#ffe8d4', marker: 'rgba(255,229,77,0.92)' },
  green: { hi: '#9ff0b8', lo: '#17a35a', ext: '#0b5a30', solid: '#1aa55e', soft: '#d9f6e4', marker: 'rgba(255,229,77,0.92)' },
  pink: { hi: '#ffb3d6', lo: '#e8337f', ext: '#7a0f3e', solid: '#e8337f', soft: '#ffe0ee', marker: 'rgba(255,229,77,0.92)' },
  purple: { hi: '#c9b5ff', lo: '#6b3ff0', ext: '#2e1580', solid: '#6b3ff0', soft: '#ebe3ff', marker: 'rgba(255,229,77,0.92)' }
}

export function accentOf(v: MotionValues): Accent {
  return ACCENTS[wstr(v, 'accent', 'blue')] ?? ACCENTS.blue
}

/** 3D 立体字：先画一层深色偏移底，再画亮面渐变。返回字宽 */
export function text3d(ctx: Ctx, text: string, x: number, y: number, size: number, acc: Accent, align: CanvasTextAlign = 'center', family = 'sans', depth = 1): number {
  setFont(ctx, size, { family, weight: 900 })
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  const steps = Math.max(1, Math.round(4 * depth))
  ctx.fillStyle = acc.ext
  for (let i = steps; i >= 1; i -= 1) {
    const k = i / steps
    ctx.fillText(text, x + size * 0.045 * depth * k, y + size * 0.055 * depth * k)
  }
  const g = ctx.createLinearGradient(0, y - size * 0.6, 0, y + size * 0.35)
  g.addColorStop(0, acc.hi)
  g.addColorStop(1, acc.lo)
  ctx.fillStyle = g
  ctx.fillText(text, x, y)
  return ctx.measureText(text).width
}

// ── 标题 / 带 **强调** 的一行字 ─────────────────────────────────────────

export type Tok = { t: string; on: boolean }

/** 「黑字**蓝字**」拆成段（奇数段是强调） */
export function toks(line: string): Tok[] {
  const out: Tok[] = []
  line.split('**').forEach((seg, i) => {
    if (seg) out.push({ t: seg, on: i % 2 === 1 })
  })
  return out
}

export const S1_TITLE_STYLES: Array<[string, string]> = [
  ['3d', '3D 立体字（强调词蓝色立体，默认）'],
  ['marker', '荧光笔（强调词底下一道黄色荧光笔刷过去）'],
  ['underline', '手绘下划线（强调词下面一道蓝色波浪线画出来）'],
  ['box', '色块（强调词放进强调色圆角块里，白字）'],
  ['sticker', '贴纸（强调词印在一张歪着的白贴纸上）']
]

export const S1_TITLE_ANIMS: Array<[string, string]> = [
  ['drop', '落下（每行从上面掉下来带回弹，默认）'],
  ['pop', '逐词弹出（一个词一个词弹出来）'],
  ['type', '打字（一个字一个字打出来，带光标）'],
  ['slide', '上滑（每行从一条缝里滑上来）'],
  ['stamp', '盖章（整块从大到小砸下来，落地一震）'],
  ['none', '直接出现']
]

export type LineStyle = {
  style: string
  anim: string
  family: string
  ink: string
  acc: Accent
  /** 动画已进行的秒数（入场开始为 0）；Infinity = 已落定 */
  t: number
  /** 第几行（错开入场） */
  row: number
  inSec: number
}

/**
 * 画一行带强调的字（居中于 cx），按 style 画强调、按 anim 入场。返回 [宽, 高]。
 * 荧光笔 / 下划线 / 贴纸在字落定后 0.15 秒再画出来（先看到字，再看到「划重点」）。
 */
export function drawMarkupLine(ctx: Ctx, raw: string, cx: number, cy: number, size: number, o: LineStyle): number {
  const ts = toks(raw)
  if (!ts.length) return 0
  setFont(ctx, size, { family: o.family, weight: 900 })
  const pad = o.style === 'box' || o.style === 'sticker' ? size * 0.22 : 0
  const ws = ts.map((tk) => ctx.measureText(tk.t).width + (tk.on ? pad * 2 : 0))
  const total = ws.reduce((a, b) => a + b, 0)
  const chars = ts.reduce((a, tk) => a + Array.from(tk.t).length, 0)
  const lineDelay = o.row * 0.12
  const lt = o.t - lineDelay
  const inSec = Math.max(0.05, o.inSec)
  // 整行入场变换
  let alpha = 1
  let dy = 0
  let sc = 1
  if (o.anim === 'drop') {
    const k = eBack(lt / inSec, 1.05)
    alpha = clamp01((lt / inSec) * 2)
    dy = (1 - k) * -size * 1.1
  } else if (o.anim === 'slide') {
    dy = (1 - eOut(lt / inSec)) * size * 1.15
  } else if (o.anim === 'stamp') {
    const k = clamp01(lt / (inSec * 0.6))
    sc = lerp(1.8, 1, eIn(k)) * (k >= 1 ? 1 + 0.04 * Math.exp(-(lt - inSec * 0.6) * 18) * Math.cos((lt - inSec * 0.6) * 60) : 1)
    alpha = clamp01(k * 3)
  }
  if (alpha <= 0.002 || lt < 0) return total
  ctx.save()
  ctx.globalAlpha *= alpha
  if (o.anim === 'slide') {
    const clip = new Path2D()
    clip.rect(cx - total, cy - size * 0.75, total * 2, size * 1.5)
    ctx.clip(clip)
  }
  ctx.translate(cx, cy + dy)
  ctx.scale(sc, sc)
  ctx.translate(-cx, -cy)
  let x = cx - total / 2
  let charIndex = 0
  const settle = o.anim === 'type' ? (chars * 0.055) + 0.05 : o.anim === 'pop' ? ts.length * 0.11 + inSec : inSec
  const deco = clamp01((lt - settle - 0.12) / 0.35)
  ts.forEach((tk, i) => {
    const w = ws[i]
    const n = Array.from(tk.t).length
    // 逐词 / 逐字的可见度
    let vis = 1
    let wordScale = 1
    if (o.anim === 'pop') {
      const k = eBack((lt - i * 0.11) / Math.max(0.12, inSec * 0.6), 1.6)
      vis = k > 0.01 ? 1 : 0
      wordScale = clamp(k, 0, 1.2)
    }
    const typed = o.anim === 'type' ? clamp((lt / 0.055) - charIndex, 0, n) : n
    if (vis > 0 && typed > 0) {
      const textX = x + (tk.on ? pad : 0)
      const shown = o.anim === 'type' ? Array.from(tk.t).slice(0, Math.floor(typed)).join('') : tk.t
      ctx.save()
      if (o.anim === 'pop') {
        ctx.translate(x + w / 2, cy)
        ctx.scale(wordScale, wordScale)
        ctx.translate(-(x + w / 2), -cy)
      }
      if (tk.on) emphasis(ctx, tk.t, shown, textX, x, cy, w, size, o, deco)
      else {
        setFont(ctx, size, { family: o.family, weight: 900 })
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = o.ink
        ctx.fillText(shown, textX, cy)
      }
      ctx.restore()
    }
    charIndex += n
    x += w
  })
  // 打字光标
  if (o.anim === 'type' && lt < settle + 0.6 && Math.floor(lt * 3) % 2 === 0) {
    const typedW = (() => {
      let acc = 0
      let left = Math.floor(lt / 0.055)
      for (let i = 0; i < ts.length; i += 1) {
        const n = Array.from(ts[i].t).length
        if (left >= n) {
          acc += ws[i]
          left -= n
        } else {
          setFont(ctx, size, { family: o.family, weight: 900 })
          acc += ctx.measureText(Array.from(ts[i].t).slice(0, left).join('')).width + (ts[i].on ? pad : 0)
          break
        }
      }
      return acc
    })()
    ctx.fillStyle = o.acc.solid
    ctx.fillRect(cx - total / 2 + typedW + size * 0.04, cy - size * 0.5, Math.max(2, size * 0.07), size)
  }
  ctx.restore()
  return total
}

/** 强调词：按 style 画（deco = 荧光笔 / 下划线 / 贴纸「划上去」的进度） */
function emphasis(ctx: Ctx, full: string, shown: string, textX: number, boxX: number, cy: number, w: number, size: number, o: LineStyle, deco: number): void {
  setFont(ctx, size, { family: o.family, weight: 900 })
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  const fullW = ctx.measureText(full).width
  if (o.style === 'marker') {
    if (deco > 0) {
      ctx.save()
      ctx.fillStyle = o.acc.marker
      const mw = fullW * eOut(deco) + size * 0.16
      const path = new Path2D()
      const y0 = cy - size * 0.05
      const h = size * 0.5
      path.moveTo(textX - size * 0.08, y0 + h * 0.08)
      path.lineTo(textX - size * 0.08 + mw, y0)
      path.lineTo(textX - size * 0.08 + mw + size * 0.04, y0 + h)
      path.lineTo(textX - size * 0.1, y0 + h * 1.04)
      path.closePath()
      ctx.globalAlpha *= 0.95
      ctx.fill(path)
      ctx.restore()
    }
    ctx.fillStyle = o.ink
    ctx.fillText(shown, textX, cy)
    return
  }
  if (o.style === 'underline') {
    ctx.fillStyle = o.acc.lo
    ctx.fillText(shown, textX, cy)
    if (deco > 0) {
      ctx.save()
      ctx.strokeStyle = o.acc.solid
      ctx.lineWidth = Math.max(3, size * 0.075)
      ctx.lineCap = 'round'
      const y = cy + size * 0.56
      const len = fullW * eOut(deco)
      ctx.beginPath()
      for (let x = 0; x <= len; x += size * 0.06) {
        const yy = y + Math.sin((x / size) * 7.5) * size * 0.05
        if (x === 0) ctx.moveTo(textX + x, yy)
        else ctx.lineTo(textX + x, yy)
      }
      ctx.stroke()
      ctx.restore()
    }
    return
  }
  if (o.style === 'box') {
    const k = o.anim === 'none' ? 1 : eBack(clamp01(deco * 3), 1.4)
    ctx.save()
    ctx.translate(boxX + w / 2, cy)
    ctx.scale(clamp(k, 0.4, 1.1), clamp(k, 0.4, 1.1))
    ctx.translate(-(boxX + w / 2), -cy)
    const g = ctx.createLinearGradient(0, cy - size * 0.6, 0, cy + size * 0.6)
    g.addColorStop(0, o.acc.hi)
    g.addColorStop(1, o.acc.lo)
    ctx.fillStyle = o.acc.ext
    ctx.fill(rrPath(boxX + size * 0.05, cy - size * 0.6 + size * 0.07, w - size * 0.05, size * 1.2, size * 0.22))
    ctx.fillStyle = g
    ctx.fill(rrPath(boxX, cy - size * 0.6, w - size * 0.05, size * 1.2, size * 0.22))
    ctx.restore()
    ctx.fillStyle = '#ffffff'
    ctx.fillText(shown, textX - size * 0.02, cy + size * 0.02)
    return
  }
  if (o.style === 'sticker') {
    const k = o.anim === 'none' ? 1 : eSpring(clamp01(deco * 2.2))
    ctx.save()
    ctx.translate(boxX + w / 2, cy)
    ctx.rotate(-0.06)
    ctx.scale(clamp(k, 0.3, 1.15), clamp(k, 0.3, 1.15))
    ctx.translate(-(boxX + w / 2), -cy)
    ctx.shadowColor = 'rgba(20,20,40,0.25)'
    ctx.shadowBlur = size * 0.2
    ctx.shadowOffsetY = size * 0.08
    ctx.fillStyle = '#ffffff'
    ctx.fill(rrPath(boxX, cy - size * 0.62, w - size * 0.05, size * 1.24, size * 0.16))
    ctx.shadowColor = 'transparent'
    ctx.strokeStyle = o.acc.solid
    ctx.lineWidth = Math.max(2, size * 0.05)
    ctx.setLineDash([size * 0.12, size * 0.09])
    ctx.stroke(rrPath(boxX + size * 0.09, cy - size * 0.53, w - size * 0.23, size * 1.06, size * 0.12))
    ctx.setLineDash([])
    ctx.fillStyle = o.acc.lo
    ctx.fillText(shown, textX - size * 0.02, cy + size * 0.02)
    ctx.restore()
    return
  }
  // 3d
  setFont(ctx, size, { family: o.family, weight: 900 })
  ctx.fillStyle = o.acc.ext
  for (let i = 4; i >= 1; i -= 1) ctx.fillText(shown, textX + size * 0.045 * (i / 4), cy + size * 0.055 * (i / 4))
  const g = ctx.createLinearGradient(0, cy - size * 0.6, 0, cy + size * 0.35)
  g.addColorStop(0, o.acc.hi)
  g.addColorStop(1, o.acc.lo)
  ctx.fillStyle = g
  ctx.fillText(shown, textX, cy)
}

/**
 * 多行标题（| 分行）：自动缩字号到 maxW 放得下，返回整块的 [上沿, 下沿]。
 */
export function drawTitleBlock(ctx: Ctx, raw: string, cx: number, cy: number, size0: number, maxW: number, o: Omit<LineStyle, 'row'>): [number, number] {
  const lines = raw.split('|').map((s) => s.trim()).filter(Boolean).slice(0, 3)
  if (!lines.length) return [cy, cy]
  let size = size0
  const pad = o.style === 'box' || o.style === 'sticker' ? 0.44 : 0
  for (const line of lines) {
    setFont(ctx, size, { family: o.family, weight: 900 })
    const w = toks(line).reduce((a, tk) => a + ctx.measureText(tk.t).width + (tk.on ? size * pad : 0), 0)
    if (w > maxW) size *= maxW / w
  }
  const lh = size * 1.24
  const top = cy - (lines.length * lh) / 2
  lines.forEach((line, row) => drawMarkupLine(ctx, line, cx, top + lh * (row + 0.5), size, { ...o, row }))
  return [top, top + lines.length * lh]
}

// ── 卡片 ──────────────────────────────────────────────────────────────

export const S1_CARDS: Array<[string, string]> = [
  ['dark', '深灰便签卡（默认）'],
  ['light', '白卡'],
  ['glass', '半透明玻璃卡'],
  ['sticky', '黄色便利贴（顶上一条胶带）'],
  ['outline', '白底描边卡（强调色粗描边）']
]

export function cardFill(ctx: Ctx, x: number, y: number, w: number, h: number, look: string, acc: Accent, round = 0.08, shadow = true): void {
  const r = Math.min(w, h) * round
  const path = rrPath(x, y, w, h, r)
  ctx.save()
  if (shadow) {
    ctx.shadowColor = 'rgba(28,28,48,0.2)'
    ctx.shadowBlur = Math.min(w, h) * 0.07
    ctx.shadowOffsetY = Math.min(w, h) * 0.03
  }
  if (look === 'dark') {
    const g = ctx.createLinearGradient(x, y, x, y + h)
    g.addColorStop(0, '#2b2e38')
    g.addColorStop(1, '#1b1e26')
    ctx.fillStyle = g
  } else if (look === 'glass') ctx.fillStyle = 'rgba(255,255,255,0.55)'
  else if (look === 'sticky') ctx.fillStyle = '#ffe873'
  else ctx.fillStyle = '#fbfbfe'
  ctx.fill(path)
  ctx.restore()
  if (look === 'glass') {
    ctx.save()
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'
    ctx.lineWidth = Math.max(1.5, Math.min(w, h) * 0.012)
    ctx.stroke(path)
    ctx.restore()
  } else if (look === 'outline') {
    ctx.save()
    ctx.strokeStyle = acc.solid
    ctx.lineWidth = Math.max(3, Math.min(w, h) * 0.022)
    ctx.stroke(path)
    ctx.restore()
  } else if (look === 'sticky') {
    tape(ctx, x + w / 2, y + Math.min(w, h) * 0.02, Math.min(w * 0.36, h * 0.5), Math.min(w, h) * 0.09, -0.05)
  }
}

/** 卡片上的文字颜色 */
export const cardInk = (look: string): string => (look === 'dark' ? '#ffffff' : '#12131a')

/** 素材 cover 进圆角框（没素材画深色占位 + 标题） */
export function pictInto(ctx: Ctx, pict: Pict | null, x: number, y: number, w: number, h: number, r: number, label = '', look = 'dark'): void {
  if (w < 2 || h < 2) return
  ctx.save()
  ctx.clip(rrPath(x, y, w, h, r))
  if (pict) {
    const s = Math.max(w / pict.iw, h / pict.ih)
    const dw = pict.iw * s
    const dh = pict.ih * s
    ctx.drawImage(pict.img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
  } else {
    const g = ctx.createLinearGradient(x, y, x + w, y + h)
    if (look === 'dark' || look === 'glass') {
      g.addColorStop(0, '#4b5262')
      g.addColorStop(1, '#2b2f3a')
    } else if (look === 'sticky') {
      g.addColorStop(0, '#fff3a6')
      g.addColorStop(1, '#ffe46b')
    } else {
      g.addColorStop(0, '#f1f1f8')
      g.addColorStop(1, '#e2e3ee')
    }
    ctx.fillStyle = g
    ctx.fillRect(x, y, w, h)
    if (label) {
      const size = Math.min(h * 0.24, (w / Math.max(3, Array.from(label).length)) * 1.6)
      setFont(ctx, size, { family: 'sans', weight: 900 })
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = look === 'dark' || look === 'glass' ? 'rgba(255,255,255,0.94)' : '#12131a'
      ctx.fillText(label, x + w / 2, y + h / 2, w * 0.86)
    }
  }
  ctx.restore()
}

/** 素材位 img…img6 → 图 */
export function picts(v: MotionValues, image: (path: string) => CanvasImageSource | null, n = 6): Array<Pict | null> {
  const keys = ['img', 'img2', 'img3', 'img4', 'img5', 'img6'].slice(0, n)
  return keys.map((key) => {
    const p = wstr(v, key, '')
    return p ? pictOf(image(p) ?? null) : null
  })
}

/** 编号圆章（强调色渐变 + 白字） */
export function badge(ctx: Ctx, x: number, y: number, r: number, text: string, acc: Accent): void {
  ctx.save()
  ctx.fillStyle = acc.ext
  ctx.beginPath()
  ctx.arc(x + r * 0.08, y + r * 0.12, r, 0, TAU)
  ctx.fill()
  const g = ctx.createLinearGradient(x, y - r, x, y + r)
  g.addColorStop(0, acc.hi)
  g.addColorStop(1, acc.lo)
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  setFont(ctx, r * (text.length > 1 ? 1.05 : 1.25), { family: 'sans', weight: 900 })
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x, y + r * 0.05)
  ctx.restore()
}

// ── 手绘小件 ──────────────────────────────────────────────────────────

/** 一段抖动的手绘线（pts 折线，按 progress 画到哪） */
export function wobbly(ctx: Ctx, pts: Array<[number, number]>, seed: number, amp: number, progress = 1): void {
  if (pts.length < 2) return
  const segs: Array<[number, number]> = []
  for (let i = 0; i < pts.length - 1; i += 1) {
    const [x0, y0] = pts[i]
    const [x1, y1] = pts[i + 1]
    const len = Math.hypot(x1 - x0, y1 - y0)
    const n = Math.max(2, Math.round(len / Math.max(4, amp * 3)))
    for (let k = 0; k < n; k += 1) {
      const u = k / n
      const j = (hash(seed + i * 13.1 + k * 1.7) - 0.5) * 2 * amp
      const nx = -(y1 - y0) / Math.max(1, len)
      const ny = (x1 - x0) / Math.max(1, len)
      segs.push([lerp(x0, x1, u) + nx * j, lerp(y0, y1, u) + ny * j])
    }
  }
  segs.push(pts[pts.length - 1])
  const upto = Math.max(1, Math.floor((segs.length - 1) * clamp01(progress)))
  ctx.beginPath()
  ctx.moveTo(segs[0][0], segs[0][1])
  for (let i = 1; i <= upto; i += 1) ctx.lineTo(segs[i][0], segs[i][1])
  ctx.stroke()
}

/** 手绘圈（不闭合、首尾错开一点，像笔圈出来的） */
export function scribbleCircle(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, seed: number, progress = 1): void {
  const n = 48
  const end = 1.12 * clamp01(progress)
  ctx.beginPath()
  for (let i = 0; i <= n * end; i += 1) {
    const a = -Math.PI * 0.6 + (i / n) * TAU
    const wob = 1 + (hash(seed + i * 0.37) - 0.5) * 0.06 + (i / n) * 0.05
    const x = cx + Math.cos(a) * rx * wob
    const y = cy + Math.sin(a) * ry * wob
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
}

/** 手绘箭头：从 (x0,y0) 弯到 (x1,y1)，bend = 弯曲（正 = 往左手边鼓） */
export function arrow(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, bend: number, head: number, progress = 1): void {
  const mx = (x0 + x1) / 2 - (y1 - y0) * bend
  const my = (y0 + y1) / 2 + (x1 - x0) * bend
  const p = clamp01(progress)
  const n = 30
  const at = (u: number): [number, number] => [(1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * mx + u * u * x1, (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * my + u * u * y1]
  ctx.beginPath()
  for (let i = 0; i <= n * p; i += 1) {
    const [x, y] = at(i / n)
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
  if (p >= 0.98) {
    const [ax, ay] = at(0.94)
    const ang = Math.atan2(y1 - ay, x1 - ax)
    ctx.beginPath()
    ctx.moveTo(x1 - Math.cos(ang - 0.5) * head, y1 - Math.sin(ang - 0.5) * head)
    ctx.lineTo(x1, y1)
    ctx.lineTo(x1 - Math.cos(ang + 0.5) * head, y1 - Math.sin(ang + 0.5) * head)
    ctx.stroke()
  }
}

/** 五角星（fill = 实心） */
export function star(ctx: Ctx, cx: number, cy: number, r: number, rot: number, fill = true): void {
  ctx.beginPath()
  for (let i = 0; i < 10; i += 1) {
    const a = rot - Math.PI / 2 + (i * Math.PI) / 5
    const rr = i % 2 ? r * 0.45 : r
    const x = cx + Math.cos(a) * rr
    const y = cy + Math.sin(a) * rr
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  if (fill) ctx.fill()
  else ctx.stroke()
}

/** 四角闪光（✦） */
export function sparkle(ctx: Ctx, cx: number, cy: number, r: number): void {
  ctx.beginPath()
  ctx.moveTo(cx, cy - r)
  ctx.quadraticCurveTo(cx + r * 0.12, cy - r * 0.12, cx + r, cy)
  ctx.quadraticCurveTo(cx + r * 0.12, cy + r * 0.12, cx, cy + r)
  ctx.quadraticCurveTo(cx - r * 0.12, cy + r * 0.12, cx - r, cy)
  ctx.quadraticCurveTo(cx - r * 0.12, cy - r * 0.12, cx, cy - r)
  ctx.fill()
}

/** 波浪线 */
export function wave(ctx: Ctx, x: number, y: number, len: number, amp: number, waves: number, seed: number): void {
  ctx.beginPath()
  const n = 40
  for (let i = 0; i <= n; i += 1) {
    const u = i / n
    const yy = y + Math.sin(u * waves * TAU + seed) * amp
    if (i === 0) ctx.moveTo(x + u * len, yy)
    else ctx.lineTo(x + u * len, yy)
  }
  ctx.stroke()
}

/** 勾（progress 画到哪） */
export function check(ctx: Ctx, cx: number, cy: number, r: number, progress = 1): void {
  const p = clamp01(progress)
  const a: [number, number] = [cx - r * 0.55, cy + r * 0.02]
  const b: [number, number] = [cx - r * 0.12, cy + r * 0.45]
  const c: [number, number] = [cx + r * 0.62, cy - r * 0.48]
  ctx.beginPath()
  ctx.moveTo(a[0], a[1])
  if (p < 0.4) ctx.lineTo(lerp(a[0], b[0], p / 0.4), lerp(a[1], b[1], p / 0.4))
  else {
    ctx.lineTo(b[0], b[1])
    const q = (p - 0.4) / 0.6
    ctx.lineTo(lerp(b[0], c[0], q), lerp(b[1], c[1], q))
  }
  ctx.stroke()
}

/** 叉 */
export function cross(ctx: Ctx, cx: number, cy: number, r: number, progress = 1): void {
  const p = clamp01(progress)
  ctx.beginPath()
  const p1 = clamp01(p * 2)
  ctx.moveTo(cx - r, cy - r)
  ctx.lineTo(cx - r + 2 * r * p1, cy - r + 2 * r * p1)
  if (p > 0.5) {
    const p2 = clamp01((p - 0.5) * 2)
    ctx.moveTo(cx + r, cy - r)
    ctx.lineTo(cx + r - 2 * r * p2, cy - r + 2 * r * p2)
  }
  ctx.stroke()
}

/** 半透明胶带（中心 cx,cy） */
export function tape(ctx: Ctx, cx: number, cy: number, w: number, h: number, rot: number): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(rot)
  ctx.fillStyle = 'rgba(236,230,214,0.82)'
  const p = new Path2D()
  const zig = h * 0.18
  p.moveTo(-w / 2, -h / 2)
  p.lineTo(w / 2, -h / 2)
  for (let i = 0; i <= 4; i += 1) p.lineTo(w / 2 + (i % 2 ? -zig : 0), -h / 2 + (h * i) / 4)
  p.lineTo(-w / 2, h / 2)
  for (let i = 4; i >= 0; i -= 1) p.lineTo(-w / 2 + (i % 2 ? zig : 0), -h / 2 + (h * i) / 4)
  p.closePath()
  ctx.shadowColor = 'rgba(0,0,0,0.12)'
  ctx.shadowBlur = h * 0.3
  ctx.fill(p)
  ctx.restore()
}

// ── 人物窗：原画（带原背景）在窗里，抠像人整身叠在上面，人头探出窗沿 ───────

export const S1_WINDOWS: Array<[string, string]> = [
  ['full', '底部宽圆角窗（默认，几乎通宽，人头探出窗沿）'],
  ['inset', '底部内缩窗（窄一些，四周留纸面）'],
  ['arch', '拱门窗（顶边是半圆，人头从拱顶探出）'],
  ['circle', '圆窗（底部居中一个大圆，人头探出圆顶）'],
  ['polaroid', '拍立得（白边相纸、歪一点、顶上贴胶带）'],
  ['phone', '手机框（竖着的手机，人在屏幕里）'],
  ['none', '不要人物窗（整屏只有纸面和内容）']
]

let origCanvas: HTMLCanvasElement | null = null

/** 抠像层下面那段原画（引擎交给参数 __orig），画成和本层快照一样的坐标 */
export function originalFrame(image: (path: string) => CanvasImageSource | null, v: MotionValues, box: Box, W: number, H: number): HTMLCanvasElement | null {
  const token = wstr(v, '__orig', '')
  if (!token) return null
  const pict = pictOf(image(token) ?? null)
  if (!pict || typeof document === 'undefined') return null
  origCanvas ??= document.createElement('canvas')
  if (origCanvas.width !== W || origCanvas.height !== H) {
    origCanvas.width = W
    origCanvas.height = H
  }
  const g = origCanvas.getContext('2d')
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, W, H)
  g.drawImage(pict.img, box.x, box.y, box.w, box.h)
  return origCanvas
}

export type WinGeom = { x: number; y: number; w: number; h: number; shape: string; rot: number }

/** 人物窗的位置和大小（窗顶边 = y） */
export function windowGeom(W: number, H: number, S: number, v: MotionValues, land: boolean): WinGeom {
  const shape = wstr(v, 'win', 'full')
  const winH = clamp(wnum(v, 'winH', 0.3), 0.15, 0.7) * H
  if (land) {
    const w = W * 0.36
    return { x: W * 0.6, y: H * 0.16, w, h: H * 0.9, shape: shape === 'none' ? 'none' : shape === 'circle' ? 'circle' : 'full', rot: 0 }
  }
  if (shape === 'inset') return { x: W * 0.17, y: H - winH, w: W * 0.66, h: winH + S * 0.08, shape, rot: 0 }
  if (shape === 'arch') return { x: W * 0.14, y: H - winH * 1.05, w: W * 0.72, h: winH * 1.05 + S * 0.08, shape, rot: 0 }
  if (shape === 'circle') {
    const d = Math.min(W * 0.78, winH * 1.25)
    return { x: W / 2 - d / 2, y: H - winH, w: d, h: d, shape, rot: 0 }
  }
  if (shape === 'polaroid') {
    // 竖着的相纸（照片区接近方形，下边留写字的白边）
    const w = Math.min(W * 0.6, winH * 0.92)
    return { x: W / 2 - w / 2, y: H - winH * 1.12, w, h: w * 1.12, shape, rot: -0.035 }
  }
  if (shape === 'phone') {
    const w = Math.min(W * 0.52, winH * 0.62)
    return { x: W / 2 - w / 2, y: H - winH * 1.06, w, h: winH * 1.06 + S * 0.08, shape, rot: 0 }
  }
  if (shape === 'none') return { x: 0, y: H, w: W, h: 0, shape, rot: 0 }
  return { x: W * 0.055, y: H - winH, w: W * 0.89, h: winH + S * 0.08, shape: 'full', rot: 0 }
}

function windowPath(g: WinGeom, S: number, round: number): Path2D {
  const p = new Path2D()
  if (g.shape === 'circle') {
    p.arc(g.x + g.w / 2, g.y + g.w / 2, g.w / 2, 0, TAU)
    return p
  }
  if (g.shape === 'arch') {
    const r = g.w / 2
    p.moveTo(g.x, g.y + r)
    p.arc(g.x + r, g.y + r, r, Math.PI, 0)
    p.lineTo(g.x + g.w, g.y + g.h)
    p.lineTo(g.x, g.y + g.h)
    p.closePath()
    return p
  }
  if (g.shape === 'phone') return rrPath(g.x, g.y, g.w, g.h, g.w * 0.13, p)
  if (g.shape === 'polaroid') return rrPath(g.x, g.y, g.w, g.h, S * 0.006, p)
  return rrPath(g.x, g.y, g.w, g.h, Math.min(g.w, g.h) * round, p)
}

/**
 * 画人物窗。matted = 本层是抠像（人头探出窗沿）；orig = 原画（窗里画它，没有就画本层快照）。
 * 摆人：抠像时窗顶边落在脸上 earCut 那条线（默认 0.45 ≈ 耳朵），没抠像时窗顶边在头顶上方。
 */
export function drawPersonWindow(
  ctx: Ctx,
  W: number,
  H: number,
  S: number,
  v: MotionValues,
  acc: Accent,
  snap: HTMLCanvasElement,
  orig: HTMLCanvasElement | null,
  box: Box,
  face: Box,
  matted: boolean,
  g: WinGeom,
  clipId: string
): void {
  if (g.shape === 'none') return
  const round = clamp01(wnum(v, 'winRound', 0.035)) * 1.6
  const glow = clamp01(wnum(v, 'glow', 0.5))
  // 拍立得：外面一圈白边相纸，窗是里面的照片区
  let inner: WinGeom = { ...g }
  if (g.shape === 'polaroid') {
    const b = g.w * 0.045
    inner = { ...g, x: g.x + b, y: g.y + b, w: g.w - b * 2, h: g.h - b * 4.2 }
  } else if (g.shape === 'phone') {
    const b = g.w * 0.045
    inner = { ...g, x: g.x + b, y: g.y + b * 2.2, w: g.w - b * 2, h: g.h - b * 2.2, shape: 'full' }
  }
  // 拍立得 / 手机是「照片 / 屏幕」：人整个在框里，不探出来；其余的窗抠像时人头探出窗沿
  const popOut = matted && g.shape !== 'polaroid' && g.shape !== 'phone'
  const head = matted ? matteHead(snap, box) : null
  const earCut = clamp01(wnum(v, 'earCut', 0.45))
  const cut = popOut ? face.y + face.h * earCut : face.y - face.h * 0.42
  const bottom = box.y + box.h
  const pScale = clamp(wnum(v, 'personScale', 1), 0.4, 1.8)
  const top0 = head ? head.top : face.y - face.h * 0.3
  // 大小按「脸宽占窗宽多少」定：宽窗里是半身（脸约占 1/4 窗宽），圆窗 / 拍立得 / 手机里是近景（脸约占 4 成）。
  // 近景素材（脸本来就很大）也会缩到这个比例，窗里能看到原背景，头不会顶到标题
  const small = g.shape === 'circle' || g.shape === 'polaroid' || g.shape === 'phone'
  let s = (inner.w * (small ? 0.42 : 0.26) * pScale) / Math.max(1, face.w)
  // 探出窗沿的那截头约占画面高 10%：缩小以后窗顶边往脸下面挪（最多到下巴），探出来的不会只剩一个头顶
  let cutEff = cut
  const visH = Math.min(H, inner.y + inner.h) - inner.y
  for (let i = 0; i < 3; i += 1) {
    if (popOut) cutEff = clamp(top0 + (H * 0.1 * pScale) / s, cut, face.y + face.h * 0.9)
    // 原画要铺到窗底（画面底边以下看不见，不用管）
    s = Math.max(s, visH / Math.max(1, bottom - Math.max(box.y, cutEff)))
  }
  if (box.w * s < inner.w) {
    // 原画比窗窄：圆 / 拍立得 / 手机放大到铺满；宽窗收窄到原画的宽度（居中），不露底
    if (small) s = inner.w / Math.max(1, box.w)
    else inner = { ...inner, x: inner.x + (inner.w - box.w * s) / 2, w: box.w * s }
  }
  const top = Math.max(box.y, cutEff)
  const dy = inner.y - top * s
  const fcx = face.x + face.w / 2
  const icx = inner.x + inner.w / 2
  const dx = clamp(icx - fcx * s, inner.x + inner.w - (box.x + box.w) * s, inner.x - box.x * s)
  const dw = W * s
  const dh = H * s
  const pivotX = g.x + g.w / 2
  const pivotY = g.y + g.h / 2
  ctx.save()
  if (g.rot) {
    ctx.translate(pivotX, pivotY)
    ctx.rotate(g.rot)
    ctx.translate(-pivotX, -pivotY)
  }
  // 相纸 / 手机外壳
  if (g.shape === 'polaroid') {
    ctx.save()
    ctx.shadowColor = 'rgba(30,28,60,0.3)'
    ctx.shadowBlur = S * 0.04
    ctx.shadowOffsetY = S * 0.012
    ctx.fillStyle = '#fdfdfb'
    ctx.fill(rrPath(g.x, g.y, g.w, g.h, S * 0.006))
    ctx.restore()
  } else if (g.shape === 'phone') {
    ctx.save()
    ctx.shadowColor = 'rgba(30,28,60,0.35)'
    ctx.shadowBlur = S * 0.05
    ctx.shadowOffsetY = S * 0.015
    ctx.fillStyle = '#16171c'
    ctx.fill(rrPath(g.x, g.y, g.w, g.h, g.w * 0.16))
    ctx.restore()
  }
  const path = windowPath(inner, S, round)
  if (g.shape !== 'polaroid' && g.shape !== 'phone') {
    ctx.save()
    ctx.shadowColor = 'rgba(30,28,60,0.4)'
    ctx.shadowBlur = S * 0.045
    ctx.shadowOffsetY = S * 0.012
    ctx.fillStyle = '#2a2d36'
    ctx.fill(path)
    ctx.restore()
  }
  ctx.save()
  ctx.clip(path)
  if (matted) {
    if (orig) ctx.drawImage(orig, dx, dy, dw, dh)
    else {
      const gg = ctx.createLinearGradient(0, inner.y, 0, inner.y + inner.h)
      gg.addColorStop(0, '#4a4f5e')
      gg.addColorStop(1, '#262a33')
      ctx.fillStyle = gg
      ctx.fillRect(inner.x, inner.y, inner.w, inner.h)
      previewLog.warnOnce(`eb3s1-no-orig:${clipId}`, 'effects', '多层版式 风格 1 的人物窗里没有原画：要窗里是原背景，用 matte_layer 抠出一层（原画面留在下面），版式效果加在抠好的那层上', { clipId })
    }
  } else ctx.drawImage(snap, dx, dy, dw, dh)
  ctx.restore()
  // 窗沿
  ctx.save()
  if (g.shape === 'phone') {
    ctx.fillStyle = '#16171c'
    ctx.fill(rrPath(g.x + g.w * 0.36, g.y + g.w * 0.035, g.w * 0.28, g.w * 0.05, g.w * 0.025))
  } else if (g.shape === 'polaroid') {
    tape(ctx, g.x + g.w / 2, g.y + S * 0.004, g.w * 0.3, S * 0.035, 0.04)
  } else {
    ctx.strokeStyle = wstr(v, 'winBorder', 'soft') === 'accent' ? acc.solid : 'rgba(255,255,255,0.4)'
    ctx.lineWidth = wstr(v, 'winBorder', 'soft') === 'accent' ? Math.max(3, S * 0.006) : Math.max(1, S * 0.002)
    ctx.stroke(path)
  }
  ctx.restore()
  // 拍立得下边写一行手写字
  if (g.shape === 'polaroid') {
    const cap = wstr(v, 'winCaption', '')
    if (cap) {
      setFont(ctx, g.w * 0.07, { family: 'marker', weight: 400 })
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = '#2b2b33'
      ctx.fillText(cap, g.x + g.w / 2, g.y + g.h - g.w * 0.08, g.w * 0.86)
    }
  }
  ctx.restore()
  if (!popOut) return
  // 抠像人：窗里 + 窗沿以上整条（头发比窗宽时也不会被竖着切掉），窗沿以上就是探出来的头
  const strip = windowPath(inner, S, round)
  // 拱门：拱顶半圆的圆心那条线以上都算「窗沿以上」
  strip.rect(0, -H, W, inner.y + H + 1 + (g.shape === 'arch' ? inner.w / 2 : 0))
  if (glow > 0.01) {
    ctx.save()
    const above = new Path2D()
    above.rect(inner.x - S * 0.2, -H, inner.w + S * 0.4, inner.y + H + S * 0.01)
    ctx.clip(above)
    ctx.shadowColor = `rgba(236,232,255,${0.9 * glow})`
    ctx.shadowBlur = S * 0.045 * glow
    ctx.drawImage(snap, dx, dy, dw, dh)
    ctx.restore()
  }
  ctx.save()
  if (g.rot) {
    ctx.translate(pivotX, pivotY)
    ctx.rotate(g.rot)
    ctx.translate(-pivotX, -pivotY)
  }
  if (g.shape === 'circle') {
    // 圆窗：圆里 + 圆心以上整条（头从圆顶探出来）
    const c = new Path2D()
    c.arc(inner.x + inner.w / 2, inner.y + inner.w / 2, inner.w / 2, 0, TAU)
    c.rect(0, -H, W, H + inner.y + inner.w * 0.5)
    ctx.clip(c)
  } else ctx.clip(strip)
  ctx.drawImage(snap, dx, dy, dw, dh)
  ctx.restore()
}
