import type { GlassPreset } from '@kb/project-schema'
import { coverPict, type Box } from './fxCleanKit'
import { clamp, E, hash, rgba } from './motionLib/kit'
import { glassLine, glassPlate, glassRows, glassTitle, glassType, projectBox, reveal, spark, wireFrame, type GlassStage } from './fxGlassDrawing'

type Layout = readonly [number, number, number, number]
export type GlassCopy = { title: string; note: string; kicker: string; items: string }

const CARD_LAYOUTS: Layout[] = [
  [0.10,0.12,0.80,0.26], [0.11,0.16,0.78,0.18], [0.08,0.13,0.62,0.30], [0.16,0.10,0.68,0.34],
  [0.25,0.13,0.66,0.24], [0.23,0.10,0.54,0.31], [0.12,0.18,0.76,0.27], [0.09,0.11,0.82,0.29],
  [0.10,0.14,0.70,0.25], [0.19,0.23,0.62,0.15], [0.15,0.14,0.70,0.28], [0.22,0.13,0.56,0.27],
  [0.10,0.18,0.73,0.19], [0.16,0.12,0.68,0.31], [0.05,0.10,0.90,0.17], [0.13,0.09,0.74,0.32],
  [0.18,0.12,0.64,0.25], [0.09,0.23,0.59,0.16], [0.13,0.16,0.74,0.29], [0.13,0.13,0.74,0.22]
]

const STACK_OFFSETS: Array<readonly [number, number, number, number]> = [
  [0,0.08,0,3], [0.07,0.025,0.11,3], [-0.09,-0.09,0,3], [0.09,0.09,0,3], [0.18,0.03,0,2],
  [0,0.045,0,2], [-0.08,0.045,0,3], [0.085,-0.065,0,3], [-0.06,0.09,0,4], [-0.18,0.018,-0.06,2],
  [0.015,0.13,0,2], [0.06,-0.105,0,3], [0.10,0.05,-0.1,2], [-0.10,0.09,0.05,3], [-0.13,-0.06,0.05,2],
  [0,0.15,0,3], [0.08,0.068,0.14,4], [0.16,-0.04,0.07,3], [-0.04,0.06,0,4], [0.21,0.03,0.03,2]
]

const TOOL_GRIDS: Array<{ cols: number; count: number; mode?: 'hero' | 'step' | 'stair' | 'split' }> = [
  {cols:3,count:3}, {cols:2,count:2}, {cols:2,count:4}, {cols:2,count:3,mode:'hero'}, {cols:4,count:4,mode:'step'},
  {cols:3,count:3,mode:'split'}, {cols:3,count:3,mode:'stair'}, {cols:2,count:2,mode:'split'}, {cols:3,count:6}, {cols:1,count:3,mode:'step'},
  {cols:2,count:3,mode:'hero'}, {cols:2,count:4,mode:'split'}, {cols:4,count:4,mode:'stair'}, {cols:4,count:4}, {cols:3,count:3,mode:'hero'},
  {cols:1,count:4}, {cols:2,count:4,mode:'hero'}, {cols:2,count:2,mode:'step'}, {cols:2,count:6,mode:'step'}, {cols:3,count:3,mode:'step'}
]

function stripe(s: GlassStage, b: Box, amount: number, rail = false): void {
  const { c, accent } = s
  c.fillStyle = rgba(accent, 0.21)
  c.fillRect(b.x, b.y, b.w, b.h)
  c.fillStyle = rgba(accent, 0.88)
  c.fillRect(b.x, b.y, b.w * amount, b.h)
  if (rail) {
    c.fillStyle = rgba('#ffffff', 0.35)
    for (let n = 1; n < 8; n += 1) c.fillRect(b.x + b.w * n / 8, b.y + b.h * 2.5, Math.max(0.7, b.h * 0.24), b.h * 1.4)
  }
}

function cardAccent(s: GlassStage, b: Box, i: number): void {
  const { c, accent } = s
  c.fillStyle = rgba(accent, 0.9)
  c.strokeStyle = c.fillStyle
  c.lineWidth = Math.max(0.65, Math.min(b.w, b.h) * 0.009)
  if ([5, 12, 13, 14, 18].includes(i)) {
    stripe(s, projectBox(b, [0.11, 0.89, 0.78, 0.013]), reveal(s, 0.15) * [0.36, 0.7, 0.85, 1][i % 4]!, [12, 13].includes(i))
  } else if ([3, 6, 10, 11, 15].includes(i)) {
    spark(c, b.x + b.w * 0.87, b.y + b.h * 0.19, Math.min(b.w, b.h) * (i === 10 ? 0.15 : 0.065))
    if (i === 15 || i === 3) spark(c, b.x + b.w * 0.11, b.y + b.h * 0.76, b.h * 0.044)
  } else if ([2, 4, 7, 8, 17].includes(i)) {
    const x = b.x + b.w * 0.06
    glassLine(c, [[x, b.y + b.h * 0.16], [x, b.y + b.h * 0.83]], reveal(s))
    if (i === 7) glassLine(c, [[b.x + b.w * 0.53, b.y + b.h * 0.67], [b.x + b.w * 0.89, b.y + b.h * 0.67]])
  } else if (i === 16) {
    wireFrame(s, projectBox(b, [0.04, 0.1, 0.92, 0.8]), 4)
  }
}

function drawStack(s: GlassStage, b: Box, p: GlassPreset, copy: GlassCopy): void {
  const [dx, dy, tilt, depth] = STACK_OFFSETS[p.index]!
  const { c } = s
  const rows = glassRows(copy.items)
  for (let i = depth - 1; i >= 0; i -= 1) {
    const k = reveal(s, (depth - i - 1) * 0.085)
    if (k <= 0) continue
    const d = i * k * 0.68
    const q = { x: b.x + b.w * dx * d, y: b.y + b.h * dy * d, w: b.w, h: b.h }
    c.save()
    c.globalAlpha *= k
    c.translate(q.x + q.w / 2, q.y + q.h / 2)
    c.rotate(tilt * d)
    c.translate(-q.x - q.w / 2, -q.y - q.h / 2)
    glassPlate(s, q, i ? 0.63 - i * 0.07 : 1, null, p.index !== 18 || i === 0)
    if (i === 0) glassTitle(s, q, copy.title, copy.note, copy.kicker, p)
    else glassType(c, rows[i - 1] ?? '', q.x + q.w * (dx < 0 ? 0.2 : 0.81), q.y + q.h * (dy < 0 ? 0.10 : 0.9), q.h * 0.09, q.w * 0.26)
    c.restore()
  }
}

function drawTools(s: GlassStage, b: Box, p: GlassPreset, copy: GlassCopy): void {
  const items = glassRows(copy.items)
  const { c } = s
  const conf = TOOL_GRIDS[p.index]!
  const list = items.slice(0, conf.count)
  const cols = Math.min(conf.cols, Math.max(1, list.length))
  const rows = Math.max(1, Math.ceil(list.length / cols))
  const head = copy.title ? 0.21 : 0.04
  glassType(c, copy.title, b.x + b.w * 0.5, b.y + b.h * 0.085, b.h * 0.125 * s.titleScale, b.w * 0.94, { font: s.font })
  const gap = 0.027
  const cw = (1 - gap * (cols - 1)) / cols
  const ch = (1 - head - gap * (rows - 1)) / rows
  list.forEach((item, i) => {
    const k = reveal(s, i * 0.08)
    const row = Math.floor(i / cols)
    const col = i % cols
    let x = col * (cw + gap)
    let y = head + row * (ch + gap)
    let width = cw
    let height = ch
    if (conf.mode === 'hero' && list.length > 2) {
      if (p.index === 14) {
        const hero = i === 0
        x = hero ? 0.29 : i === 1 ? 0 : 0.73
        width = hero ? 0.42 : 0.27
        height *= hero ? 0.86 : 0.62
        y += hero ? 0 : 0.12
      } else {
        const hero = i === 0
        x = hero ? 0 : 0.575
        y = head + (hero ? 0 : (i - 1) * (1 - head) / (list.length - 1))
        width = hero ? 0.55 : 0.425
        height = hero ? 1 - head : (1 - head) / (list.length - 1) - gap
      }
    }
    if (conf.mode === 'stair') {
      height *= 0.76
      y += i * 0.05
    }
    if (conf.mode === 'split') {
      x += (col % 2) * 0.02
      width -= 0.022
    }
    const q = projectBox(b, [x, y + (1 - k) * 0.10, width, height])
    if (k <= 0) return
    c.save()
    c.globalAlpha *= k
    glassPlate(s, q)
    const [name, sub] = item.split(/[:：]/, 2)
    const unit = Math.min(q.w, q.h)
    const inline = q.w > q.h * 2.2
    const ix = q.x + q.w * (inline ? 0.13 : 0.5)
    const iy = q.y + q.h * (inline ? 0.5 : 0.34)
    const side = unit * 0.39
    c.fillStyle = rgba(s.accent, 0.23)
    c.beginPath()
    c.roundRect(ix - side / 2, iy - side / 2, side, side, side * 0.23)
    c.fill()
    const glyph = conf.mode === 'step' ? String(i + 1) : (name ?? '').match(/[A-Z]|[^\s]/iu)?.[0]?.toUpperCase() ?? ''
    glassType(c, glyph, ix, iy, side * 0.57, side * 0.8, { color: s.accent })
    glassType(c, name ?? '', q.x + q.w * (inline ? 0.25 : 0.5), q.y + q.h * (inline ? 0.43 : 0.72),
      unit * 0.19, q.w * (inline ? 0.65 : 0.84), { align: inline ? 'left' : 'center' })
    glassType(c, sub ?? '', q.x + q.w * (inline ? 0.25 : 0.5), q.y + q.h * (inline ? 0.72 : 0.9),
      unit * 0.10, q.w * (inline ? 0.65 : 0.84), { align: inline ? 'left' : 'center', color: s.accent })
    c.restore()
  })
}

function consoleChrome(s: GlassStage, b: Box, copy: GlassCopy, variant: number): void {
  const { c } = s
  const pad = 0.035
  const k = reveal(s, 0.12)
  const rows = glassRows(copy.items)
  c.save()
  c.globalAlpha *= k
  glassType(c, copy.kicker, b.x + b.w * pad, b.y + b.h * 0.09, b.h * 0.067, b.w * 0.6, {align:'left', color: s.accent})
  const viewer = projectBox(b, [variant === 15 ? 0.03 : 0.25, 0.20, 0.53, 0.51])
  glassPlate({ ...s, backdrop: null, opacity: 0.24 }, viewer, 0.78)
  if (s.backdrop) {
    coverPict(c, s.backdrop, projectBox(viewer, [0.015, 0.018, 0.97, 0.964]), { r: s.corner * 0.4, alpha: 0.34 })
  }
  glassType(c, copy.title, viewer.x + viewer.w / 2, viewer.y + viewer.h * 0.43, viewer.h * 0.29 * s.titleScale, viewer.w * 0.87, { font: s.font })
  glassType(c, copy.note, viewer.x + viewer.w / 2, viewer.y + viewer.h * 0.75, viewer.h * 0.14, viewer.w * 0.87)
  const panel = variant === 15 ? 0.62 : 0.035
  rows.slice(0, 4).forEach((row, n) => {
    glassType(c, row, b.x + b.w * panel, b.y + b.h * (0.27 + n * 0.13), b.h * 0.06, b.w * 0.19, {align:'left'})
  })
  for (let i = 0; i < 42; i += 1) {
    const a = b.h * (0.024 + hash(i, variant) * 0.075) * reveal(s, i * 0.006)
    c.fillStyle = rgba(s.accent, 0.6)
    c.fillRect(b.x + b.w * (0.04 + i * 0.0218), b.y + b.h * 0.89 - a / 2, b.w * 0.009, a)
  }
  c.restore()
}

export function drawGlassCard(s: GlassStage, p: GlassPreset, copy: GlassCopy): void {
  const { c } = s
  const index = p.index
  const k = reveal(s)
  if (k <= 0) return
  let b = projectBox(s.box, CARD_LAYOUTS[index]!)
  if (p.group === 'stack') b = projectBox(s.box, [0.17, 0.15, 0.66, 0.26])
  if (p.group === 'tools') b = projectBox(s.box, [0.09, 0.12, 0.82, 0.34])
  if (p.group === 'frost' && [0, 5, 14, 15, 17, 19].includes(index)) {
    b = projectBox(s.box, [index === 17 ? 0.36 : 0.08, 0.09, index === 17 ? 0.57 : 0.84, 0.37])
  }
  c.save()
  c.globalAlpha *= clamp(k * 1.4)
  c.translate(0, p.group === 'wire' || s.backdrop ? 0 : (1 - k) * s.box.h * 0.027)
  switch (p.group) {
    case 'stack':
      drawStack(s, b, p, copy)
      break
    case 'tools':
      drawTools(s, b, p, copy)
      break
    case 'wire':
      wireFrame(s, b, index)
      glassTitle(s, b, copy.title, copy.note, copy.kicker, p)
      break
    case 'frost':
      if ([0, 5, 14, 15, 17, 19].includes(index)) {
        glassPlate(s, b)
        consoleChrome(s, b, copy, index)
        break
      }
      if ([1, 3, 13].includes(index)) b = projectBox(s.box, [index === 3 ? 0.55 : 0.08, 0.08, 0.38, 0.45])
      if (index === 8) glassPlate(s, projectBox(b, [0.45, 0.12, 0.59, 1]), 0.64)
      if (index === 16) b = projectBox(s.box, [0.12, 0.56, 0.76, 0.18])
      glassPlate(s, b)
      cardAccent(s, b, index)
      glassTitle(s, b, copy.title, copy.note, copy.kicker, p)
      break
    default:
      glassPlate(s, b)
      cardAccent(s, b, index)
      glassTitle(s, b, copy.title, copy.note, copy.kicker, p)
  }
  c.restore()
}

export function drawGlassFocus(s: GlassStage, p: GlassPreset, copy: GlassCopy, dim: number): void {
  const { c, w, h, accent, backdrop } = s
  const i = p.index
  const k = E.io2(clamp(s.entry))
  const short = Math.min(w, h)
  const cx = w * (i === 12 ? 0.25 : 0.5)
  const cy = h * (i === 19 ? 0.36 : 0.41)
  const size = short * ([1, 5, 11, 14].includes(i) ? 0.22 : i === 15 ? 0.105 : 0.16) * s.titleScale
  const font = s.font === 'preset' ? ([2, 6, 19].includes(i) ? 'serif' : 'sans') : s.font
  if (backdrop && s.frost > 0) {
    c.save()
    c.globalAlpha *= k
    c.filter = `blur(${s.frost * (i === 14 ? 1.65 : 1)}px)`
    const pad = s.frost * 3
    c.drawImage(backdrop.img, -pad, -pad, w + pad * 2, h + pad * 2)
    c.restore()
  }
  const shade = c.createRadialGradient(cx, cy, short * 0.09, cx, cy, Math.hypot(w, h) * 0.69)
  shade.addColorStop(0, rgba([5, 6, 10, 18].includes(i) ? accent : '#0b1525', k * dim * 0.48))
  shade.addColorStop(0.52, rgba('#141d2b', k * dim * 0.8))
  shade.addColorStop(1, rgba('#050913', k * dim))
  c.fillStyle = shade
  c.fillRect(0, 0, w, h)
  c.save()
  c.globalAlpha *= reveal(s, 0.24)
  c.strokeStyle = rgba(accent, 0.85)
  c.fillStyle = accent
  if ([4, 9, 15, 17].includes(i)) {
    c.lineWidth = Math.max(0.7, short * 0.0018)
    glassLine(c, [[cx - short * 0.32, cy + size * 0.54], [cx + short * 0.32, cy + size * 0.54]], k)
    if (i === 17) glassLine(c, [[cx + short * 0.32, cy - size * 0.7], [cx - short * 0.32, cy - size * 0.7]], k)
  }
  if ([3, 10, 18].includes(i)) {
    const beat = 1 + 0.18 * Math.sin(s.time * 3)
    spark(c, cx + short * 0.35, cy - size * 0.46, short * 0.027 * beat)
    spark(c, cx - short * 0.35, cy + size * 0.29, short * 0.016 * beat)
  }
  const y = cy + (1 - k) * ([2, 4, 6, 16].includes(i) ? size * 0.55 : size * 0.15)
  if (i === 13) {
    c.beginPath()
    c.rect(cx - w * k / 2, 0, w * k, h)
    c.clip()
  }
  if (i === 11) {
    c.save()
    c.strokeStyle = rgba(accent, 0.28)
    c.lineWidth = Math.max(1, short * 0.0019)
    c.beginPath()
    c.arc(cx, cy, size * 0.83, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k)
    c.stroke()
    c.restore()
  }
  if (i === 14) glassType(c, copy.title, cx + size * 0.08, y - size * 0.09, size * 1.16, w * 0.94, { color: rgba(accent, 0.28) })
  if (i === 8) {
    const chars = Array.from(copy.title.replace(/\s/g, '')).slice(0, 12)
    const fs = Math.min(size * 0.66, h * 0.36 / Math.max(1, chars.length))
    chars.forEach((ch, n) => glassType(c, ch, cx, y + (n - (chars.length - 1) / 2) * fs * 1.04, fs, fs * 1.06, { font }))
  } else if (i === 16 && copy.note) {
    glassType(c, copy.title, cx, y - size * 0.32, size * 0.91, w * 0.87, { weight: 850, font })
    glassType(c, copy.note, cx, y + size * 0.39, size * 0.78, w * 0.87, { color: accent, weight: 760, font })
  } else {
    glassType(c, copy.title, cx, y, size * (i === 18 ? 1 + Math.sin(s.time * 2) * 0.021 : 1), w * (i === 12 ? 0.35 : 0.90), {
      weight: 850, font, tracking: i === 7 ? (1 - k) * size * 0.57 : 0
    })
  }
  const spread = i === 8 ? size * 1.45 : size * 0.73
  glassType(c, copy.kicker, cx, cy - spread, short * 0.034, w * 0.76, {color: accent, tracking: short * 0.005})
  if (i !== 16) glassType(c, copy.note, cx, cy + spread, short * 0.033, w * 0.79, {color: '#d5e1ed', tracking: short * 0.004})
  c.restore()
}
