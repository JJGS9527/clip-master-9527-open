/**
 * 律动图文 风格9–13「推入小窗」系列：五种风格各自的笔（外观）和组件表。
 * 机制在 pushKit.ts；这里每种风格自己定：背景、小窗外框、文字容器、MG 面板、线条、字幕的字，
 * 以及小窗版式 16 种、关键词摆法 16 种、并列词 15 种、重点句 15 种、字幕 15 种、推入 15 种、缩放 15 种、MG 演示 22 种。
 *
 * - 风格9  玻璃数据台：磨砂玻璃卡、渐变强调、十二栏对齐；推入带运动模糊，缓动 expo；参考 SaaS 仪表盘概念板。
 * - 风格10 线稿分镜：黑白线稿、分镜格编号和时间码、衬线字；字是带引线的批注；推入像纸面平移。
 * - 风格11 柔光插画：淡蓝柔光、圆窗为主、圆体字和气泡；字绕圆窗排；推入带回弹。
 * - 风格12 软木便签：软木板、标签打印条、便利贴和图钉；推入像纸片落下再摆正。
 * - 风格13 紫线速写：米白纸、紫色马克笔、手抖线条、圈画和箭头；推入快甩。
 */
import {
  alpha, c01, clamp, cx, cy, E, hash, inset, lerp, plainOf, rr, setFont, shapePath, tw, txt, txtMark,
  type Box, type BoxOpt, type ChipOpt, type Ctx, type DemoKind, type DemoSpec, type Ent, type KwKind, type KwSpec, type LineOpt,
  type ListKind, type ListSpec, type Pen, type PushSpec, type QuoteKind, type QuoteSpec, type StyleDef, type SubKind, type SubSpec, type WinSpec, type ZoomKind, type ZoomSpec
} from './pushKit'

// ── 共用小工具（画法细节在各风格里） ────────────────────────────────
function glyph(c: Ctx, name: string, x: number, y: number, s: number, color: string, lw: number, rough = 0): void {
  c.save()
  c.translate(x, y)
  c.strokeStyle = color
  c.fillStyle = color
  c.lineWidth = lw
  c.lineCap = 'round'
  c.lineJoin = 'round'
  const j = (n: number): number => (rough ? (hash(n * 3.1 + x) - 0.5) * rough * s * 0.08 : 0)
  const h = s / 2
  c.beginPath()
  switch (name) {
    case 'check': c.moveTo(-h * 0.6 + j(1), j(2)); c.lineTo(-h * 0.15, h * 0.45 + j(3)); c.lineTo(h * 0.65 + j(4), -h * 0.5); c.stroke(); break
    case 'cross': c.moveTo(-h * 0.5, -h * 0.5); c.lineTo(h * 0.5, h * 0.5); c.moveTo(h * 0.5, -h * 0.5); c.lineTo(-h * 0.5, h * 0.5); c.stroke(); break
    case 'flag': c.moveTo(-h * 0.4, h * 0.7); c.lineTo(-h * 0.4, -h * 0.7); c.lineTo(h * 0.6, -h * 0.4); c.lineTo(-h * 0.4, -h * 0.05); c.stroke(); break
    case 'star': for (let i = 0; i < 10; i++) { const r = i % 2 ? h * 0.42 : h; const a = -Math.PI / 2 + (i * Math.PI) / 5; if (i) c.lineTo(Math.cos(a) * r, Math.sin(a) * r); else c.moveTo(Math.cos(a) * r, Math.sin(a) * r) } c.closePath(); c.fill(); break
    case 'loop': c.arc(0, 0, h * 0.7, 0.3, Math.PI * 1.8); c.stroke(); c.beginPath(); c.moveTo(h * 0.7, -h * 0.05); c.lineTo(h * 0.95, h * 0.3); c.lineTo(h * 0.42, h * 0.3); c.stroke(); break
    case 'person': c.arc(0, -h * 0.35, h * 0.3, 0, Math.PI * 2); c.fill(); c.beginPath(); c.arc(0, h * 0.55, h * 0.55, Math.PI, 0); c.fill(); break
    default: c.arc(0, 0, h * 0.5, 0, Math.PI * 2); c.stroke()
  }
  c.restore()
}
/** 手抖线：按 seed 固定 */
function wobble(c: Ctx, pts: Array<[number, number]>, amp: number, seed: number): void {
  c.beginPath()
  pts.forEach(([x, y], i) => {
    if (i === 0) { c.moveTo(x + (hash(seed + i) - 0.5) * amp, y + (hash(seed + i + 9) - 0.5) * amp); return }
    const [px, py] = pts[i - 1]!
    const steps = Math.max(1, Math.round(Math.hypot(x - px, y - py) / (amp * 12 + 1)))
    for (let k = 1; k <= steps; k++) {
      const t = k / steps
      c.lineTo(lerp(px, x, t) + (hash(seed + i * 17 + k) - 0.5) * amp, lerp(py, y, t) + (hash(seed + i * 31 + k) - 0.5) * amp)
    }
  })
}
function roughRect(c: Ctx, b: Box, amp: number, seed: number): void {
  wobble(c, [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h], [b.x, b.y]], amp, seed)
}
function arrowHead(c: Ctx, pts: Array<[number, number]>, s: number): void {
  const [x1, y1] = pts[pts.length - 1]!
  const [x0, y0] = pts[pts.length - 2] ?? [x1 - 1, y1]
  const a = Math.atan2(y1 - y0, x1 - x0)
  c.beginPath()
  c.moveTo(x1 - Math.cos(a - 0.45) * s, y1 - Math.sin(a - 0.45) * s)
  c.lineTo(x1, y1)
  c.lineTo(x1 - Math.cos(a + 0.45) * s, y1 - Math.sin(a + 0.45) * s)
  c.stroke()
}
function chipBox(c: Ctx, s: string, x: number, y: number, size: number, o: ChipOpt, family: string, weight: number, padX: number, padY: number): Box {
  const w = tw(c, plainOf(s), size, { family, weight })
  const bx = o.align === 'right' ? x - w : o.align === 'left' ? x : x - w / 2
  return { x: bx - padX * size, y: y - size * (0.5 + padY), w: w + padX * size * 2, h: size * (1 + padY * 2) }
}
const withRot = (c: Ctx, o: ChipOpt, x: number, y: number, f: () => void): void => {
  c.save()
  if (o.alpha !== undefined) c.globalAlpha *= o.alpha
  if (o.rot) { c.translate(x, y); c.rotate(o.rot); c.translate(-x, -y) }
  f()
  c.restore()
}

// ── 风格9 玻璃数据台 ─────────────────────────────────────────────────
const P9 = { ink: '#1E2140', sub: '#6B6F93', accent: '#6C5CE7', accent2: '#3D8BFF', soft: '#E7E6FB', paper: '#F3F2FD', card: '#FFFFFF' }
const pen9: Pen = {
  ...P9, family: 'Noto Sans SC', head: 'Noto Sans SC', mono: 'JetBrains Mono',
  bg(c, g, t) {
    const gr = c.createLinearGradient(0, 0, g.W, g.H)
    gr.addColorStop(0, '#F6F4FF'); gr.addColorStop(1, '#E6ECFF')
    c.fillStyle = gr; c.fillRect(0, 0, g.W, g.H)
      ;[[0.15, 0.2, '#C9C2FF'], [0.85, 0.75, '#BFD8FF'], [0.6, 0.1, '#E3D9FF']].forEach(([x, y, col], i) => {
        const r = g.S * (0.45 + 0.05 * Math.sin(t * 0.4 + i))
        const rg = c.createRadialGradient(g.W * (x as number), g.H * (y as number), 0, g.W * (x as number), g.H * (y as number), r)
        rg.addColorStop(0, alpha(col as string, 0.55)); rg.addColorStop(1, alpha(col as string, 0))
        c.fillStyle = rg; c.fillRect(0, 0, g.W, g.H)
      })
  },
  winBack(c, b, circle, g) { c.save(); c.shadowColor = 'rgba(60,50,140,0.28)'; c.shadowBlur = g.S * 0.05; c.shadowOffsetY = g.S * 0.015; c.fillStyle = '#fff'; shapePath(c, b, circle, g.S * 0.03); c.fill(); c.restore() },
  winFrame(c, b, circle, g) {
    c.save(); c.lineWidth = g.S * 0.006; c.strokeStyle = 'rgba(255,255,255,0.9)'; shapePath(c, b, circle, g.S * 0.03); c.stroke()
    c.lineWidth = g.S * 0.0015; c.strokeStyle = alpha(P9.accent, 0.5); shapePath(c, inset(b, -g.S * 0.006), circle, g.S * 0.036); c.stroke()
    if (!circle) { ;['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(b.x + g.S * (0.025 + i * 0.022), b.y + g.S * 0.025, g.S * 0.007, 0, Math.PI * 2); c.fill() }) }
    c.restore()
  },
  chip(c, s, x, y, size, o) {
    const kind = o.kind ?? 'chip'
    let box: Box = { x, y, w: 0, h: 0 }
    withRot(c, o, x, y, () => {
      const acc = { color: P9.accent }
      if (kind === 'big') {
        const w = tw(c, plainOf(s), size, { family: this.head, weight: 900 })
        const gx = o.align === 'right' ? x - w : o.align === 'left' ? x : x - w / 2
        const gr = c.createLinearGradient(gx, 0, gx + w, 0)
        gr.addColorStop(0, o.acc ? P9.accent : '#2B2E5A'); gr.addColorStop(1, o.acc ? P9.accent2 : '#5B5F92')
        c.save(); c.shadowColor = alpha(P9.accent, 0.35); c.shadowBlur = size * 0.2
        setFont(c, size, { family: this.head, weight: 900 }); c.textAlign = o.align ?? 'center'; c.textBaseline = 'middle'; c.fillStyle = gr; c.fillText(plainOf(s), x, y); c.restore()
        box = { x: gx, y: y - size / 2, w, h: size }
        return
      }
      if (kind === 'plain') { txtMark(c, s, x, y, size, { family: this.family, weight: o.weight ?? 700, color: o.color ?? P9.ink, align: o.align ?? 'center' }, acc); box = chipBox(c, s, x, y, size, o, this.family, 700, 0, 0); return }
      const b = chipBox(c, s, x, y, size, o, this.family, 800, kind === 'tag' ? 0.5 : 0.65, kind === 'tag' ? 0.25 : 0.35)
      box = b
      c.save()
      if (kind === 'hi' || (kind === 'tag' && o.acc)) { const gr = c.createLinearGradient(b.x, 0, b.x + b.w, 0); gr.addColorStop(0, P9.accent); gr.addColorStop(1, P9.accent2); c.fillStyle = gr }
      else c.fillStyle = 'rgba(255,255,255,0.78)'
      c.shadowColor = 'rgba(60,50,140,0.22)'; c.shadowBlur = size * 0.5; c.shadowOffsetY = size * 0.12
      rr(c, b, kind === 'note' ? size * 0.35 : b.h / 2); c.fill(); c.shadowColor = 'transparent'
      c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = Math.max(1, size * 0.04); c.stroke()
      c.restore()
      const white = kind === 'hi' || (kind === 'tag' && o.acc)
      if (kind === 'chip' && o.acc) { c.fillStyle = P9.accent; c.beginPath(); c.arc(b.x + size * 0.38, y, size * 0.13, 0, Math.PI * 2); c.fill() }
      const tx = o.align === 'right' ? x : o.align === 'left' ? x : x
      txtMark(c, s, tx + (kind === 'chip' && o.acc && o.align !== 'right' ? size * 0.18 : 0), y, size, { family: this.family, weight: 800, color: white ? '#fff' : P9.ink, align: o.align ?? 'center' }, white ? { color: '#FFF2A8' } : acc)
    })
    return box
  },
  stage(c, b, g) { c.save(); c.shadowColor = 'rgba(60,50,140,0.25)'; c.shadowBlur = g.S * 0.05; c.fillStyle = 'rgba(255,255,255,0.86)'; rr(c, b, g.S * 0.03); c.fill(); c.restore(); c.save(); c.strokeStyle = 'rgba(255,255,255,1)'; c.lineWidth = g.S * 0.004; rr(c, b, g.S * 0.03); c.stroke(); c.restore();;['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(b.x + g.S * (0.03 + i * 0.024), b.y + g.S * 0.03, g.S * 0.008, 0, Math.PI * 2); c.fill() }) },
  box(c, b, u, o: BoxOpt = {}) {
    c.save()
    const r = o.r ?? 14 * u * 2
    if (o.fill === 'accent') { const gr = c.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h); gr.addColorStop(0, P9.accent); gr.addColorStop(1, P9.accent2); c.fillStyle = gr }
    else c.fillStyle = o.fill === 'soft' ? alpha(P9.soft, 0.9) : o.fill === 'none' ? 'transparent' : 'rgba(255,255,255,0.95)'
    c.shadowColor = 'rgba(60,50,140,0.16)'; c.shadowBlur = 18 * u; c.shadowOffsetY = 5 * u
    rr(c, b, r); c.fill(); c.shadowColor = 'transparent'
    if (o.hi) { c.strokeStyle = P9.accent; c.lineWidth = 3 * u; rr(c, b, r); c.stroke() }
    c.restore()
  },
  line(c, pts, u, o: LineOpt = {}) { c.save(); c.strokeStyle = o.color ?? alpha(P9.accent, 0.7); c.lineWidth = (o.w ?? 3) * u; c.lineCap = 'round'; c.lineJoin = 'round'; if (o.dash) c.setLineDash([10 * u, 8 * u]); c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); if (o.arrow) arrowHead(c, pts, 14 * u); c.restore() },
  icon(c, name, x, y, s, u, color) { glyph(c, name, x, y, s, color ?? P9.accent, Math.max(2, 5 * u)) },
  subText(c, s, x, y, size, o) {
    const onPic = o.onPic ?? true
    c.save(); if (o.alpha !== undefined) c.globalAlpha *= o.alpha
    const w = txtMark(c, s, x, y, size, { family: this.family, weight: 800, color: onPic ? '#FFFFFF' : P9.ink, align: o.align ?? 'center', shadow: onPic ? 'rgba(20,16,60,0.75)' : undefined, blur: size * 0.35 }, { color: o.acc ? '#FFE27A' : onPic ? '#C8B8FF' : P9.accent })
    c.restore(); return w
  }
}

// ── 风格10 线稿分镜 ──────────────────────────────────────────────────
const P10 = { ink: '#151515', sub: '#6E6E6E', accent: '#151515', accent2: '#8A8A8A', soft: '#EDEBE6', paper: '#F7F5F0', card: '#FFFFFF' }
const pen10: Pen = {
  ...P10, family: 'Noto Serif SC', head: 'Noto Serif SC', mono: 'JetBrains Mono',
  bg(c, g) {
    c.fillStyle = P10.paper; c.fillRect(0, 0, g.W, g.H)
    c.save(); c.strokeStyle = 'rgba(0,0,0,0.05)'; c.lineWidth = 1
    for (let x = 0; x < g.W; x += g.S * 0.05) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, g.H); c.stroke() }
    for (let y = 0; y < g.H; y += g.S * 0.05) { c.beginPath(); c.moveTo(0, y); c.lineTo(g.W, y); c.stroke() }
    c.restore()
    // 胶片齿孔：只在左右边沿
    c.save(); c.fillStyle = 'rgba(0,0,0,0.08)'
    for (let y = g.S * 0.02; y < g.H; y += g.S * 0.06) { rr(c, { x: g.S * 0.012, y, w: g.S * 0.018, h: g.S * 0.03 }, 3); c.fill(); rr(c, { x: g.W - g.S * 0.03, y, w: g.S * 0.018, h: g.S * 0.03 }, 3); c.fill() }
    c.restore()
  },
  winBack(c, b, circle, g) { c.save(); c.fillStyle = '#fff'; shapePath(c, inset(b, -g.S * 0.008), circle, 0); c.fill(); c.restore() },
  winFrame(c, b, circle, g, t, seed) {
    c.save(); c.strokeStyle = P10.ink; c.lineWidth = g.S * 0.004; shapePath(c, b, circle, 0); c.stroke()
    c.lineWidth = g.S * 0.0015; shapePath(c, inset(b, -g.S * 0.01), circle, 0); c.stroke()
    const n = String((seed % 12) + 1).padStart(2, '0')
    if (!circle) {
      txt(c, n, b.x + g.S * 0.012, b.y - g.S * 0.028, g.S * 0.032, { family: this.mono, weight: 600, color: P10.ink })
      const tc = `00:${String(Math.floor(t) % 60).padStart(2, '0')}:${String(Math.floor((t * 24) % 24)).padStart(2, '0')}`
      txt(c, tc, b.x + b.w, b.y - g.S * 0.028, g.S * 0.024, { family: this.mono, weight: 600, color: P10.sub, align: 'right' })
    }
    c.restore()
  },
  chip(c, s, x, y, size, o) {
    const kind = o.kind ?? 'chip'
    let box: Box = { x, y, w: 0, h: 0 }
    withRot(c, o, x, y, () => {
      if (kind === 'big') { txt(c, plainOf(s), x, y, size, { family: this.head, weight: 900, color: o.acc ? P10.ink : 'rgba(21,21,21,0.0)', stroke: o.acc ? undefined : P10.ink, sw: size * 0.03, align: o.align ?? 'center' }); box = chipBox(c, s, x, y, size, o, this.head, 900, 0, 0); return }
      if (kind === 'plain') { txtMark(c, s, x, y, size, { family: this.family, weight: o.weight ?? 600, color: o.color ?? P10.ink, align: o.align ?? 'center' }, { weight: 900 }); box = chipBox(c, s, x, y, size, o, this.family, 600, 0, 0); return }
      const b = chipBox(c, s, x, y, size, o, kind === 'tag' ? this.mono : this.family, 700, 0.45, 0.28)
      box = b
      c.save()
      if (kind === 'hi') { c.fillStyle = P10.ink; c.fillRect(b.x, b.y, b.w, b.h) }
      else if (kind === 'note') { c.fillStyle = '#fff'; c.fillRect(b.x, b.y, b.w, b.h); c.strokeStyle = P10.ink; c.lineWidth = size * 0.04; c.strokeRect(b.x, b.y, b.w, b.h) }
      else if (kind === 'tag') { c.strokeStyle = P10.ink; c.lineWidth = size * 0.05; c.strokeRect(b.x, b.y, b.w, b.h) }
      else { // chip：下划线 + 四个角标
        c.strokeStyle = P10.ink; c.lineWidth = size * 0.05; c.beginPath(); c.moveTo(b.x, b.y + b.h); c.lineTo(b.x + b.w, b.y + b.h); c.stroke()
        const k = size * 0.25; c.lineWidth = size * 0.035; c.beginPath(); c.moveTo(b.x, b.y + k); c.lineTo(b.x, b.y); c.lineTo(b.x + k, b.y); c.moveTo(b.x + b.w - k, b.y); c.lineTo(b.x + b.w, b.y); c.lineTo(b.x + b.w, b.y + k); c.stroke()
      }
      c.restore()
      txtMark(c, s, x, y, size, { family: kind === 'tag' ? this.mono : this.family, weight: 700, color: kind === 'hi' ? '#fff' : P10.ink, align: o.align ?? 'center' }, { weight: 900, color: kind === 'hi' ? '#fff' : P10.ink })
    })
    return box
  },
  stage(c, b, g, t) {
    c.save(); c.fillStyle = '#fff'; c.fillRect(b.x, b.y, b.w, b.h); c.strokeStyle = P10.ink; c.lineWidth = g.S * 0.004; c.strokeRect(b.x, b.y, b.w, b.h); c.restore()
    txt(c, `SC ${String(Math.floor(t / 4) % 9 + 1).padStart(2, '0')}`, b.x + g.S * 0.02, b.y + g.S * 0.03, g.S * 0.026, { family: this.mono, weight: 600, color: P10.sub })
  },
  box(c, b, u, o: BoxOpt = {}) { c.save(); c.fillStyle = o.fill === 'accent' ? P10.ink : o.fill === 'soft' ? '#F0EEE8' : o.fill === 'none' ? 'transparent' : '#fff'; c.fillRect(b.x, b.y, b.w, b.h); c.strokeStyle = P10.ink; c.lineWidth = (o.hi ? 4 : 2) * u; if (o.dash) c.setLineDash([8 * u, 6 * u]); c.strokeRect(b.x, b.y, b.w, b.h); c.restore() },
  line(c, pts, u, o: LineOpt = {}) { c.save(); c.strokeStyle = o.color ?? P10.ink; c.lineWidth = (o.w ?? 2.4) * u; c.lineCap = 'round'; if (o.dash) c.setLineDash([9 * u, 7 * u]); c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); if (o.arrow) arrowHead(c, pts, 12 * u); c.restore() },
  icon(c, name, x, y, s, u, color) { glyph(c, name, x, y, s, color && color !== '#FFD34D' ? color : P10.ink, Math.max(1.5, 3.5 * u)) },
  subText(c, s, x, y, size, o) {
    c.save(); if (o.alpha !== undefined) c.globalAlpha *= o.alpha
    const w = tw(c, plainOf(s), size, { family: this.family, weight: 700 })
    const x0 = o.align === 'left' ? x : o.align === 'right' ? x - w : x - w / 2
    c.fillStyle = 'rgba(16,16,16,0.86)'; c.fillRect(x0 - size * 0.4, y - size * 0.68, w + size * 0.8, size * 1.36)
    txtMark(c, s, x, y, size, { family: this.family, weight: 700, color: '#F4F2EC', align: o.align ?? 'center' }, { color: o.acc ? '#FFE27A' : '#FFFFFF', weight: 900 })
    c.restore(); return w
  }
}

// ── 风格11 柔光插画 ──────────────────────────────────────────────────
const P11 = { ink: '#1F3B66', sub: '#6F86A8', accent: '#3B82F6', accent2: '#2DD4BF', soft: '#E3EEFF', paper: '#EEF5FF', card: '#FFFFFF' }
const pen11: Pen = {
  ...P11, family: 'Noto Sans SC', head: 'ZCOOL KuaiLe', mono: 'JetBrains Mono',
  bg(c, g, t) {
    const gr = c.createLinearGradient(0, 0, 0, g.H); gr.addColorStop(0, '#F2F8FF'); gr.addColorStop(1, '#DDEBFF'); c.fillStyle = gr; c.fillRect(0, 0, g.W, g.H)
    c.save(); c.fillStyle = 'rgba(255,255,255,0.7)'
      ;[[0.12, 0.88, 0.22], [0.9, 0.18, 0.18], [0.75, 0.92, 0.26]].forEach(([x, y, r], i) => { const R = g.S * r; const ox = g.W * x + Math.sin(t * 0.5 + i) * g.S * 0.01; c.beginPath(); c.arc(ox, g.H * y, R, 0, Math.PI * 2); c.arc(ox + R * 0.9, g.H * y + R * 0.2, R * 0.7, 0, Math.PI * 2); c.arc(ox - R * 0.9, g.H * y + R * 0.25, R * 0.6, 0, Math.PI * 2); c.fill() })
    c.restore()
    c.save(); c.strokeStyle = alpha(P11.accent, 0.35); c.lineWidth = g.S * 0.004; c.lineCap = 'round'
    for (let i = 0; i < 3; i++) { const x = g.W * 0.92 + i * g.S * 0.02, y = g.H * 0.06; c.beginPath(); c.moveTo(x, y + i * g.S * 0.02); c.lineTo(x + g.S * 0.02, y - g.S * 0.02 + i * g.S * 0.02); c.stroke() }
    c.restore()
  },
  winBack(c, b, circle, g) { c.save(); c.shadowColor = 'rgba(59,130,246,0.25)'; c.shadowBlur = g.S * 0.05; c.shadowOffsetY = g.S * 0.02; c.fillStyle = '#fff'; shapePath(c, inset(b, -g.S * 0.012), circle, g.S * 0.06); c.fill(); c.restore() },
  winFrame(c, b, circle, g, t) {
    c.save(); c.strokeStyle = '#fff'; c.lineWidth = g.S * 0.012; shapePath(c, b, circle, g.S * 0.05); c.stroke()
    if (circle) { c.strokeStyle = alpha(P11.accent, 0.5); c.lineWidth = g.S * 0.004; c.setLineDash([g.S * 0.012, g.S * 0.016]); c.lineDashOffset = -t * g.S * 0.02; c.beginPath(); c.arc(cx(b), cy(b), b.w / 2 + g.S * 0.025, 0, Math.PI * 2); c.stroke() }
    c.restore()
  },
  chip(c, s, x, y, size, o) {
    const kind = o.kind ?? 'chip'
    let box: Box = { x, y, w: 0, h: 0 }
    withRot(c, o, x, y, () => {
      if (kind === 'big') { txt(c, plainOf(s), x, y, size, { family: this.head, weight: 400, color: o.acc ? P11.accent : P11.ink, stroke: '#fff', sw: size * 0.14, align: o.align ?? 'center', shadow: 'rgba(59,130,246,0.35)', blur: size * 0.15 }); box = chipBox(c, s, x, y, size, o, this.head, 400, 0, 0); return }
      if (kind === 'plain') { txtMark(c, s, x, y, size, { family: this.family, weight: o.weight ?? 700, color: o.color ?? P11.ink, align: o.align ?? 'center' }, { color: P11.accent }); box = chipBox(c, s, x, y, size, o, this.family, 700, 0, 0); return }
      const b = chipBox(c, s, x, y, size, o, this.family, 800, 0.7, 0.38)
      box = b
      c.save(); c.shadowColor = 'rgba(59,130,246,0.25)'; c.shadowBlur = size * 0.5; c.shadowOffsetY = size * 0.15
      c.fillStyle = kind === 'hi' || (kind === 'tag' && o.acc) ? P11.accent : kind === 'note' ? '#fff' : o.acc ? '#DCEBFF' : '#fff'
      rr(c, b, kind === 'note' ? size * 0.5 : b.h / 2); c.fill()
      if (kind === 'note') { c.beginPath(); c.moveTo(cx(b) - size * 0.3, b.y + b.h - 1); c.lineTo(cx(b), b.y + b.h + size * 0.4); c.lineTo(cx(b) + size * 0.3, b.y + b.h - 1); c.fill() }
      c.restore()
      const white = kind === 'hi' || (kind === 'tag' && o.acc)
      txtMark(c, s, x, y, size, { family: this.family, weight: 800, color: white ? '#fff' : P11.ink, align: o.align ?? 'center' }, { color: white ? '#FFF6B0' : P11.accent })
    })
    return box
  },
  stage(c, b, g) { c.save(); c.shadowColor = 'rgba(59,130,246,0.22)'; c.shadowBlur = g.S * 0.06; c.shadowOffsetY = g.S * 0.02; const gr = c.createLinearGradient(0, b.y, 0, b.y + b.h); gr.addColorStop(0, '#FFFFFF'); gr.addColorStop(1, '#EEF5FF'); c.fillStyle = gr; rr(c, b, g.S * 0.05); c.fill(); c.restore() },
  box(c, b, u, o: BoxOpt = {}) { c.save(); c.fillStyle = o.fill === 'accent' ? P11.accent : o.fill === 'soft' ? P11.soft : o.fill === 'none' ? 'transparent' : '#fff'; c.shadowColor = 'rgba(59,130,246,0.18)'; c.shadowBlur = 16 * u; c.shadowOffsetY = 6 * u; rr(c, b, o.r ?? Math.min(b.w, b.h) * 0.28); c.fill(); c.shadowColor = 'transparent'; if (o.hi) { c.strokeStyle = P11.accent2; c.lineWidth = 4 * u; rr(c, b, o.r ?? Math.min(b.w, b.h) * 0.28); c.stroke() } c.restore() },
  line(c, pts, u, o: LineOpt = {}) { c.save(); c.strokeStyle = o.color ?? alpha(P11.accent, 0.6); c.lineWidth = (o.w ?? 5) * u; c.lineCap = 'round'; c.lineJoin = 'round'; if (o.dash) c.setLineDash([2 * u, 12 * u]); c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); if (o.arrow) arrowHead(c, pts, 14 * u); c.restore() },
  icon(c, name, x, y, s, u, color) { c.save(); c.fillStyle = alpha(color ?? P11.accent, 0.14); c.beginPath(); c.arc(x, y, s * 0.75, 0, Math.PI * 2); c.fill(); c.restore(); glyph(c, name, x, y, s * 0.8, color ?? P11.accent, Math.max(2, 6 * u)) },
  subText(c, s, x, y, size, o) {
    c.save(); if (o.alpha !== undefined) c.globalAlpha *= o.alpha
    const w = txtMark(c, s, x, y, size, { family: this.head, weight: 400, color: '#FFFFFF', stroke: P11.ink, sw: size * 0.2, align: o.align ?? 'center' }, { color: o.acc ? '#FFE066' : '#BFF6EC' })
    c.restore(); return w
  }
}

// ── 风格12 软木便签 ──────────────────────────────────────────────────
const P12 = { ink: '#2A211A', sub: '#7A6650', accent: '#E0483A', accent2: '#F2B705', soft: '#FFF1A8', paper: '#C69C6D', card: '#FFFDF4' }
const NOTE_COLORS = ['#FFF1A8', '#FFD1DC', '#CDEBFF', '#D8F5C8']
const pen12: Pen = {
  ...P12, family: 'Douyin Sans', head: 'Douyin Sans', mono: 'JetBrains Mono',
  bg(c, g) {
    c.fillStyle = '#C69C6D'; c.fillRect(0, 0, g.W, g.H)
    c.save()
    for (let i = 0; i < 1400; i++) { const x = hash(i * 1.7) * g.W, y = hash(i * 2.9 + 4) * g.H; c.fillStyle = i % 3 ? 'rgba(90,55,25,0.18)' : 'rgba(255,230,190,0.18)'; c.fillRect(x, y, g.S * 0.004 * (0.5 + hash(i)), g.S * 0.003 * (0.5 + hash(i + 7))) }
    c.restore()
    c.save(); c.strokeStyle = '#6B4423'; c.lineWidth = g.S * 0.03; c.strokeRect(0, 0, g.W, g.H); c.restore()
  },
  winBack(c, b, circle, g) { c.save(); c.shadowColor = 'rgba(40,20,0,0.45)'; c.shadowBlur = g.S * 0.025; c.shadowOffsetY = g.S * 0.012; c.fillStyle = '#FFFDF4'; shapePath(c, inset(b, -g.S * 0.014), circle, 0); c.fill(); c.restore() },
  winFrame(c, b, circle, g, _t, seed) {
    if (circle) { c.save(); c.fillStyle = P12.accent; c.beginPath(); c.arc(cx(b), b.y - g.S * 0.004, g.S * 0.016, 0, Math.PI * 2); c.fill(); c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.arc(cx(b) - g.S * 0.005, b.y - g.S * 0.009, g.S * 0.005, 0, Math.PI * 2); c.fill(); c.restore(); return }
    const tape = (x: number, y: number, a: number): void => { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = 'rgba(245,235,200,0.85)'; c.fillRect(-g.S * 0.05, -g.S * 0.014, g.S * 0.1, g.S * 0.028); c.restore() }
    tape(b.x + g.S * 0.02, b.y, -0.7 + hash(seed) * 0.2); tape(b.x + b.w - g.S * 0.02, b.y, 0.7 - hash(seed + 1) * 0.2)
  },
  chip(c, s, x, y, size, o) {
    const kind = o.kind ?? 'chip'
    let box: Box = { x, y, w: 0, h: 0 }
    withRot(c, { ...o, rot: o.rot ?? (kind === 'plain' || kind === 'big' ? 0 : (hash(s.length + x) - 0.5) * 0.06) }, x, y, () => {
      if (kind === 'big') { const b = chipBox(c, s, x, y, size, o, this.head, 700, 0.2, 0.08); c.save(); c.fillStyle = o.acc ? '#FFFDF4' : 'rgba(255,253,244,0.85)'; c.shadowColor = 'rgba(40,20,0,0.35)'; c.shadowBlur = size * 0.12; c.fillRect(b.x, b.y, b.w, b.h); c.restore(); txt(c, plainOf(s), x, y, size, { family: this.head, weight: 700, color: o.acc ? P12.accent : P12.ink, align: o.align ?? 'center' }); box = b; return }
      if (kind === 'plain') { txtMark(c, s, x, y, size, { family: this.family, weight: o.weight ?? 700, color: o.color ?? P12.ink, align: o.align ?? 'center' }, { color: P12.accent }); box = chipBox(c, s, x, y, size, o, this.family, 700, 0, 0); return }
      if (kind === 'note') {
        const b = chipBox(c, s, x, y, size, o, this.family, 700, 0.6, 0.6)
        c.save(); c.fillStyle = NOTE_COLORS[Math.floor(hash(s.length * 3) * 4)]!; c.shadowColor = 'rgba(40,20,0,0.35)'; c.shadowBlur = size * 0.3; c.shadowOffsetY = size * 0.12; c.fillRect(b.x, b.y, b.w, b.h); c.restore()
        c.save(); c.fillStyle = P12.accent; c.beginPath(); c.arc(cx(b), b.y + size * 0.15, size * 0.14, 0, Math.PI * 2); c.fill(); c.restore()
        txtMark(c, s, x, y + size * 0.08, size, { family: this.family, weight: 700, color: P12.ink, align: o.align ?? 'center' }, { color: P12.accent }); box = b; return
      }
      // 标签打印条：深色胶条 + 白字；hi = 黄色便利贴条
      const b = chipBox(c, s, x, y, size, o, this.family, 700, 0.45, 0.22)
      box = b
      c.save(); c.shadowColor = 'rgba(40,20,0,0.35)'; c.shadowBlur = size * 0.2; c.shadowOffsetY = size * 0.08
      c.fillStyle = kind === 'hi' ? P12.accent2 : kind === 'tag' ? '#FFFDF4' : o.acc ? P12.accent : '#262626'
      c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(b.x + b.w, b.y); c.lineTo(b.x + b.w - size * 0.12, cy(b)); c.lineTo(b.x + b.w, b.y + b.h); c.lineTo(b.x, b.y + b.h); c.lineTo(b.x + size * 0.12, cy(b)); c.closePath(); c.fill()
      c.restore()
      const dark = kind === 'hi' || kind === 'tag'
      txtMark(c, s, x, y, size * 0.92, { family: this.family, weight: 700, color: dark ? P12.ink : '#FFFFFF', align: o.align ?? 'center', spacing: 0.04 }, { color: dark ? P12.accent : '#FFE27A' })
    })
    return box
  },
  stage(c, b, g) { c.save(); c.shadowColor = 'rgba(40,20,0,0.4)'; c.shadowBlur = g.S * 0.03; c.shadowOffsetY = g.S * 0.012; c.fillStyle = '#FFFDF4'; c.fillRect(b.x, b.y, b.w, b.h); c.restore(); c.save(); c.strokeStyle = 'rgba(80,120,200,0.18)'; c.lineWidth = 1; for (let y = b.y + g.S * 0.07; y < b.y + b.h; y += g.S * 0.04) { c.beginPath(); c.moveTo(b.x, y); c.lineTo(b.x + b.w, y); c.stroke() } c.restore();;[b.x + g.S * 0.03, b.x + b.w - g.S * 0.03].forEach((x) => { c.save(); c.fillStyle = P12.accent; c.beginPath(); c.arc(x, b.y + g.S * 0.025, g.S * 0.012, 0, Math.PI * 2); c.fill(); c.restore() }) },
  box(c, b, u, o: BoxOpt = {}) { c.save(); c.fillStyle = o.fill === 'accent' ? P12.accent : o.fill === 'soft' ? NOTE_COLORS[Math.floor(hash(b.x) * 4)]! : o.fill === 'none' ? 'transparent' : '#FFFDF4'; c.shadowColor = 'rgba(40,20,0,0.25)'; c.shadowBlur = 8 * u; c.shadowOffsetY = 4 * u; c.fillRect(b.x, b.y, b.w, b.h); c.shadowColor = 'transparent'; if (o.hi) { c.strokeStyle = P12.ink; c.lineWidth = 3 * u; c.strokeRect(b.x, b.y, b.w, b.h) } c.restore() },
  line(c, pts, u, o: LineOpt = {}) { c.save(); c.strokeStyle = o.color ?? P12.ink; c.lineWidth = (o.w ?? 4) * u; c.lineCap = 'round'; c.lineJoin = 'round'; if (o.dash) c.setLineDash([12 * u, 8 * u]); wobble(c, pts, 1.6 * u, o.seed ?? 3); c.stroke(); if (o.arrow) arrowHead(c, pts, 14 * u); c.restore() },
  icon(c, name, x, y, s, u, color) { glyph(c, name, x, y, s, color ?? P12.accent, Math.max(2, 6 * u), 1) },
  subText(c, s, x, y, size, o) {
    c.save(); if (o.alpha !== undefined) c.globalAlpha *= o.alpha
    const w = tw(c, plainOf(s), size, { family: this.family, weight: 700 })
    const x0 = o.align === 'left' ? x : o.align === 'right' ? x - w : x - w / 2
    c.save(); c.translate(x0 + w / 2, y); c.rotate(-0.008); c.fillStyle = '#FFFDF4'; c.shadowColor = 'rgba(40,20,0,0.35)'; c.shadowBlur = size * 0.25; c.fillRect(-w / 2 - size * 0.5, -size * 0.7, w + size, size * 1.4); c.restore()
    txtMark(c, s, x, y, size, { family: this.family, weight: 700, color: P12.ink, align: o.align ?? 'center' }, { color: o.acc ? P12.accent : P12.accent })
    c.restore(); return w
  }
}

// ── 风格13 紫线速写 ──────────────────────────────────────────────────
const P13 = { ink: '#25213B', sub: '#77708F', accent: '#7C3AED', accent2: '#F59E0B', soft: '#EDE7FB', paper: '#FBFAF6', card: '#FFFFFF' }
const pen13: Pen = {
  ...P13, family: 'LXGW Marker Gothic', head: 'LXGW Marker Gothic', mono: 'JetBrains Mono',
  bg(c, g) {
    c.fillStyle = P13.paper; c.fillRect(0, 0, g.W, g.H)
    c.save(); c.fillStyle = 'rgba(37,33,59,0.08)'
    for (let x = g.S * 0.03; x < g.W; x += g.S * 0.04) for (let y = g.S * 0.03; y < g.H; y += g.S * 0.04) { c.beginPath(); c.arc(x, y, g.S * 0.0018, 0, Math.PI * 2); c.fill() }
    c.restore()
    c.save(); c.strokeStyle = alpha(P13.accent, 0.5); c.lineWidth = g.S * 0.004; c.lineCap = 'round'
    for (let i = 0; i < 4; i++) { const a = -0.4 + i * 0.3; const x = g.S * 0.06, y = g.S * 0.06; c.beginPath(); c.moveTo(x + Math.cos(a) * g.S * 0.02, y + Math.sin(a) * g.S * 0.02); c.lineTo(x + Math.cos(a) * g.S * 0.045, y + Math.sin(a) * g.S * 0.045); c.stroke() }
    c.restore()
  },
  winBack(c, b, circle, g) { c.save(); c.fillStyle = alpha(P13.accent, 0.18); shapePath(c, { x: b.x + g.S * 0.014, y: b.y + g.S * 0.014, w: b.w, h: b.h }, circle, g.S * 0.02); c.fill(); c.restore() },
  winFrame(c, b, circle, g, _t, seed) {
    c.save(); c.strokeStyle = P13.ink; c.lineWidth = g.S * 0.005; c.lineCap = 'round'; c.lineJoin = 'round'
    if (circle) { const pts: Array<[number, number]> = []; for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2.05; const r = b.w / 2 * (1 + (hash(seed + i) - 0.5) * 0.02); pts.push([cx(b) + Math.cos(a) * r, cy(b) + Math.sin(a) * r]) } wobble(c, pts, g.S * 0.002, seed); c.stroke() }
    else { roughRect(c, b, g.S * 0.004, seed); c.stroke(); roughRect(c, inset(b, -g.S * 0.004), g.S * 0.004, seed + 5); c.stroke() }
    c.strokeStyle = P13.accent; c.lineWidth = g.S * 0.004
    for (let i = 0; i < 3; i++) { const x = b.x + b.w + g.S * 0.012, y = b.y - g.S * 0.012; const a = -1.2 + i * 0.5; c.beginPath(); c.moveTo(x + Math.cos(a) * g.S * 0.012, y + Math.sin(a) * g.S * 0.012); c.lineTo(x + Math.cos(a) * g.S * 0.032, y + Math.sin(a) * g.S * 0.032); c.stroke() }
    c.restore()
  },
  chip(c, s, x, y, size, o) {
    const kind = o.kind ?? 'chip'
    let box: Box = { x, y, w: 0, h: 0 }
    withRot(c, o, x, y, () => {
      if (kind === 'big') { txt(c, plainOf(s), x + size * 0.05, y + size * 0.05, size, { family: this.head, weight: 400, color: alpha(P13.accent, 0.35), align: o.align ?? 'center' }); txt(c, plainOf(s), x, y, size, { family: this.head, weight: 400, color: o.acc ? P13.accent : P13.ink, align: o.align ?? 'center' }); box = chipBox(c, s, x, y, size, o, this.head, 400, 0, 0); return }
      const b = chipBox(c, s, x, y, size, o, this.family, 400, 0.4, 0.3)
      box = b
      if (kind === 'hi') { c.save(); c.fillStyle = alpha(P13.accent2, 0.55); c.beginPath(); c.moveTo(b.x, b.y + b.h * 0.35); c.lineTo(b.x + b.w, b.y + b.h * 0.25); c.lineTo(b.x + b.w - size * 0.1, b.y + b.h * 0.95); c.lineTo(b.x + size * 0.1, b.y + b.h); c.closePath(); c.fill(); c.restore() }
      else if (kind === 'chip' || kind === 'outline') { c.save(); c.strokeStyle = o.acc ? P13.accent : P13.ink; c.lineWidth = size * 0.06; c.beginPath(); c.ellipse(cx(b), cy(b), b.w / 2 + size * 0.1, b.h / 2 + size * 0.05, -0.04, 0.2, Math.PI * 2.1); c.stroke(); c.restore() }
      else if (kind === 'tag') { c.save(); c.strokeStyle = P13.accent; c.lineWidth = size * 0.07; c.beginPath(); c.moveTo(b.x, b.y + b.h); c.quadraticCurveTo(cx(b), b.y + b.h + size * 0.18, b.x + b.w, b.y + b.h - size * 0.05); c.stroke(); c.restore() }
      else if (kind === 'note') { c.save(); c.fillStyle = '#fff'; c.fillRect(b.x, b.y, b.w, b.h); c.strokeStyle = P13.ink; c.lineWidth = size * 0.05; roughRect(c, b, size * 0.06, s.length); c.stroke(); c.restore() }
      txtMark(c, s, x, y, size, { family: this.family, weight: 400, color: o.color ?? P13.ink, align: o.align ?? 'center' }, { color: P13.accent })
    })
    return box
  },
  stage(c, b, g) { c.save(); c.fillStyle = '#fff'; c.fillRect(b.x, b.y, b.w, b.h); c.strokeStyle = P13.ink; c.lineWidth = g.S * 0.005; roughRect(c, b, g.S * 0.004, 11); c.stroke(); c.restore(); c.save(); c.fillStyle = alpha(P13.accent, 0.08); c.fillRect(b.x + g.S * 0.01, b.y + b.h - g.S * 0.05, b.w - g.S * 0.02, g.S * 0.04); c.restore() },
  box(c, b, u, o: BoxOpt = {}) {
    c.save()
    if (o.fill === 'accent') { c.fillStyle = alpha(P13.accent, 0.85); c.fillRect(b.x, b.y, b.w, b.h) }
    else if (o.fill === 'soft') { c.fillStyle = P13.soft; c.fillRect(b.x, b.y, b.w, b.h) }
    else if (o.fill !== 'none') { c.fillStyle = '#fff'; c.fillRect(b.x, b.y, b.w, b.h) }
    c.strokeStyle = P13.ink; c.lineWidth = (o.hi ? 4 : 2.5) * u; c.lineJoin = 'round'; roughRect(c, b, 2.2 * u, Math.round(b.x + b.y)); c.stroke()
    c.restore()
  },
  line(c, pts, u, o: LineOpt = {}) { c.save(); c.strokeStyle = o.color ?? P13.ink; c.lineWidth = (o.w ?? 3) * u; c.lineCap = 'round'; c.lineJoin = 'round'; if (o.dash) c.setLineDash([10 * u, 8 * u]); wobble(c, pts, 2.4 * u, o.seed ?? 7); c.stroke(); if (o.arrow) arrowHead(c, pts, 14 * u); c.restore() },
  icon(c, name, x, y, s, u, color) { glyph(c, name, x, y, s, color ?? P13.accent, Math.max(2, 5 * u), 1.5) },
  subText(c, s, x, y, size, o) {
    c.save(); if (o.alpha !== undefined) c.globalAlpha *= o.alpha
    const w = txtMark(c, s, x, y, size, { family: this.family, weight: 400, color: '#FFFFFF', stroke: P13.ink, sw: size * 0.22, align: o.align ?? 'center' }, { color: o.acc ? '#FFD36E' : '#E3D3FF' })
    c.restore(); return w
  }
}

// ── 表的简写 ─────────────────────────────────────────────────────────
type W = [string, string, 'rect' | 'circle', number[], number[], number?]
const wins = (rows: W[]): WinSpec[] => rows.map(([id, name, shape, land, port, r]) => ({ id, name, shape, land, port, r }))
const kws = (rows: Array<[string, string, KwKind, Ent, number?, ChipOpt['kind']?]>): KwSpec[] => rows.map(([id, name, kind, ent, size, chip]) => ({ id, name, kind, ent, size, chip }))
const lists = (rows: Array<[string, string, ListKind, Ent, ChipOpt['kind']?]>): ListSpec[] => rows.map(([id, name, kind, ent, chip]) => ({ id, name, kind, ent, chip }))
const quotes = (rows: Array<[string, string, QuoteKind, Ent]>): QuoteSpec[] => rows.map(([id, name, kind, ent]) => ({ id, name, kind, ent }))
const subs = (rows: Array<[string, string, SubKind]>): SubSpec[] => rows.map(([id, name, kind]) => ({ id, name, kind }))
const pushes = (rows: Array<[string, string, PushSpec['from'], PushSpec['mode'], number, PushSpec['ease'], number, number, Partial<PushSpec>?]>): PushSpec[] =>
  rows.map(([id, name, from, mode, ratio, ease, dur, seam, more]) => ({ id, name, from, mode, ratio, ease, dur, seam, ...(more ?? {}) }))
const zooms = (rows: Array<[string, string, ZoomKind, number, number]>): ZoomSpec[] => rows.map(([id, name, kind, amt, dur]) => ({ id, name, kind, amt, dur }))
const demos = (rows: Array<[string, string, DemoKind]>): DemoSpec[] => rows.map(([id, name, kind]) => ({ id, name, kind }))
/** 圆窗：[中心 x, 中心 y, 直径（占短边）] —— 在 pushScene 里换成方框 */

// ── 五种风格的组件表 ─────────────────────────────────────────────────
export const PUSH_STYLES: StyleDef[] = [
  {
    number: 9, name: '玻璃数据台', oneLine: '磨砂玻璃窗和数据卡，字贴着十二栏网格排；素材和仪表盘从上下推进来，交界是一条柔和的溶解带', pen: pen9,
    morph: 0.55, subDefault: 's04', zoomDefault: 'z02', lowerKw: 'k15',
    wins: wins([
      ['w01', '右三分之一竖窗', 'rect', [0.62, 0.08, 0.33, 0.74], [0.08, 0.05, 0.84, 0.52]],
      ['w02', '左三分之一竖窗', 'rect', [0.05, 0.08, 0.33, 0.74], [0.12, 0.08, 0.76, 0.48]],
      ['w03', '居中大窗', 'rect', [0.2, 0.07, 0.6, 0.76], [0.05, 0.1, 0.9, 0.47]],
      ['w04', '右上仪表窗', 'rect', [0.6, 0.07, 0.36, 0.46], [0.44, 0.04, 0.5, 0.3]],
      ['w05', '左下仪表窗', 'rect', [0.04, 0.4, 0.36, 0.44], [0.06, 0.32, 0.5, 0.27]],
      ['w06', '右侧圆窗', 'circle', [0.76, 0.42, 0.62], [0.5, 0.3, 0.74]],
      ['w07', '左侧圆窗', 'circle', [0.24, 0.42, 0.62], [0.5, 0.28, 0.66]],
      ['w08', '居中小圆窗', 'circle', [0.5, 0.36, 0.42], [0.5, 0.22, 0.48]],
      ['w09', '底部宽条窗', 'rect', [0.06, 0.44, 0.88, 0.4], [0.05, 0.36, 0.9, 0.23]],
      ['w10', '顶部宽条窗', 'rect', [0.06, 0.06, 0.88, 0.42], [0.05, 0.04, 0.9, 0.26]],
      ['w11', '右下角小窗', 'rect', [0.7, 0.5, 0.26, 0.34], [0.58, 0.42, 0.36, 0.17]],
      ['w12', '左上角小窗', 'rect', [0.04, 0.07, 0.26, 0.34], [0.06, 0.04, 0.36, 0.17]],
      ['w13', '十二栏 7/12 窗', 'rect', [0.04, 0.08, 0.56, 0.76], [0.04, 0.05, 0.6, 0.53]],
      ['w14', '右下小圆窗', 'circle', [0.84, 0.66, 0.3], [0.78, 0.5, 0.3]],
      ['w15', '方窗居中偏左', 'rect', [0.2, 0.12, 0.38, 0.68], [0.15, 0.08, 0.7, 0.4]],
      ['w16', '手机竖窗', 'rect', [0.68, 0.06, 0.22, 0.78], [0.25, 0.04, 0.5, 0.55]]
    ]),
    kws: kws([
      ['k01', '头两侧玻璃胶囊', 'sides', 'pop'], ['k02', '人后渐变大字', 'behind', 'zoom'], ['k03', '人后两行大字', 'behind2', 'rise'],
      ['k04', '头顶数据标签', 'overHead', 'drop', 1, 'tag'], ['k05', '头侧一列指标', 'sideStack', 'left'], ['k06', '窗四角标签', 'corners', 'pop', 0.9, 'tag'],
      ['k07', '窗下说明胶囊', 'underWin', 'rise'], ['k08', '窗上下两行', 'frameTB', 'blur'], ['k09', '环绕圆窗', 'orbit', 'pop'],
      ['k10', '引线指向头部', 'leader', 'fade'], ['k11', '空区大字 + 小注', 'beside', 'zoom'], ['k12', '对角错落', 'diag', 'rise'],
      ['k13', '弧形绕窗（上）', 'arcTop', 'fade'], ['k14', '滚动数据条', 'ticker', 'fade'], ['k15', '9:16 下方大数字', 'lowerBig', 'stamp'], ['k16', '下巴下方标签', 'chin', 'pop', 0.9, 'hi']
    ]),
    lists: lists([
      ['l01', '一行胶囊', 'row', 'pop'], ['l02', '一列指标', 'col', 'left'], ['l03', '田字格', 'grid', 'pop', 'note'], ['l04', '编号列表', 'numbered', 'left', 'plain'], ['l05', '阶梯上升', 'stairs', 'rise'],
      ['l06', '绕窗分布', 'around', 'pop'], ['l07', '头两侧分列', 'split', 'blur'], ['l08', '时间轴圆点', 'dots', 'rise'], ['l09', '放射', 'radial', 'pop'], ['l10', '等式', 'equation', 'zoom'],
      ['l11', '对比 VS', 'vs', 'pop', 'hi'], ['l12', '标签云', 'cloud', 'blur'], ['l13', '金字塔', 'pyramid', 'drop'], ['l14', '错落梯', 'ladder', 'left'], ['l15', '大括号归纳', 'brace', 'left', 'plain']
    ]),
    quotes: quotes([
      ['q01', '居中玻璃大字', 'center', 'blur'], ['q02', '下三分之一', 'lower3', 'left'], ['q03', '人后关键词 + 小字', 'behindKey', 'zoom'], ['q04', '小字 + 大关键词', 'twoSize', 'rise'],
      ['q05', '头两侧拆开', 'splitSides', 'pop'], ['q06', '逐词弹出', 'wordPop', 'pop'], ['q07', '高亮扫过', 'sweep', 'fade'], ['q08', '玻璃卡', 'boxed', 'pop'], ['q09', '引号', 'marks', 'rise'],
      ['q10', '窗下句子', 'underWin', 'rise'], ['q11', '窗旁句子', 'besideWin', 'left'], ['q12', '打字机', 'type', 'fade'], ['q13', '字号递进', 'sizes', 'left'], ['q14', '强调色横幅', 'band', 'fade'], ['q15', '左右交替滑入', 'kinetic', 'left']
    ]),
    subs: subs([
      ['s01', '白字柔影', 'plain'], ['s02', '逐字点亮', 'karaoke'], ['s03', '弹出', 'pop'], ['s04', '重点词放大', 'accentBig'], ['s05', '逐词胶囊', 'chips'], ['s06', '上滑', 'slide'],
      ['s07', '两段错开', 'stack'], ['s08', '下划线拉出', 'underline'], ['s09', '左侧色条', 'bar'], ['s10', '逐字跳动', 'bounce'], ['s11', '逐词淡入', 'fadeWords'], ['s12', '斜两行', 'twoLine'],
      ['s13', '擦出', 'wipe'], ['s14', '玻璃底卡', 'box'], ['s15', '靠左对齐', 'side']
    ]),
    pushes: pushes([
      ['p01', '上推入 · 四成', 'top', 'split', 0.42, 'expo', 0.55, 0.14, { blur: 18 }], ['p02', '下推入 · 四成', 'bottom', 'split', 0.4, 'expo', 0.55, 0.14, { blur: 18 }],
      ['p03', '上推入 · 半屏', 'top', 'split', 0.5, 'quint', 0.6, 0.18], ['p04', '下推入 · 半屏', 'bottom', 'split', 0.5, 'quint', 0.6, 0.18],
      ['p05', '左推入（竖屏整屏）', 'left', 'split', 0.5, 'expo', 0.6, 0.16, { blur: 24 }], ['p06', '右推入（竖屏整屏）', 'right', 'split', 0.55, 'expo', 0.6, 0.16, { blur: 24 }],
      ['p07', '左整屏切换', 'left', 'full', 1, 'expo', 0.65, 0.2, { blur: 30 }], ['p08', '右整屏切换', 'right', 'full', 1, 'expo', 0.65, 0.2, { blur: 30 }],
      ['p09', '上整屏切换', 'top', 'full', 1, 'quint', 0.7, 0.22], ['p10', '下整屏切换', 'bottom', 'full', 1, 'quint', 0.7, 0.22],
      ['p11', '上盖入玻璃卡', 'top', 'inset', 0.46, 'expo', 0.5, 0.06, { margin: 0.04 }], ['p12', '下盖入玻璃卡', 'bottom', 'inset', 0.44, 'expo', 0.5, 0.06, { margin: 0.04 }],
      ['p13', '上推入 · 三成五', 'top', 'split', 0.35, 'out', 0.45, 0.1], ['p14', '下推入 · 六成', 'bottom', 'split', 0.6, 'inOut', 0.7, 0.2], ['p15', '右盖入玻璃卡', 'right', 'inset', 0.5, 'expo', 0.55, 0.06, { margin: 0.04 }]
    ]),
    zooms: zooms([
      ['z01', '轻推近', 'push', 0.08, 1.6], ['z02', '冲击放大', 'punch', 0.14, 1.2], ['z03', '两段推', 'bump2', 0.12, 1.0], ['z04', '呼吸', 'pulse', 0.06, 1.4], ['z05', '一下切近', 'snap', 0.12, 1.0],
      ['z06', '慢爬', 'creep', 0.1, 3.0], ['z07', '甩近', 'whip', 0.12, 0.8], ['z08', '三级台阶', 'steps', 0.15, 1.5], ['z09', '拉远', 'pull', 0.12, 1.2], ['z10', '弹簧', 'spring', 0.1, 1.2],
      ['z11', '心跳', 'heart', 0.08, 1.6], ['z12', '摇晃推近', 'sway', 0.08, 2.0], ['z13', '聚焦', 'focus', 0.16, 1.2], ['z14', '弹一下停住', 'hold', 0.1, 1.0], ['z15', '过冲回落', 'rack', 0.12, 1.4]
    ]),
    demos: demos([
      ['d01', '步骤卡片', 'steps'], ['d02', '任务清单', 'check'], ['d03', '学习时间轴', 'timeline'], ['d04', '每周日程', 'calendar'], ['d05', '进度条', 'progress'], ['d06', 'KPI 大数字', 'bigNum'],
      ['d07', '两栏对比', 'compare'], ['d08', '目标金字塔', 'pyramid'], ['d09', '优先级矩阵', 'matrix'], ['d10', '学习循环', 'cycle'], ['d11', '遗忘曲线', 'curve'], ['d12', '柱状增长', 'bars'],
      ['d13', '时间块计时', 'timer'], ['d14', '流程节点', 'flow'], ['d15', '引言卡', 'quote'], ['d16', '代码窗', 'code'], ['d17', 'K 线支撑阻力', 'candle'], ['d18', '资料书架', 'books'],
      ['d19', '概念导图', 'mindmap'], ['d20', '打卡格', 'habit'], ['d21', '提问卡', 'question'], ['d22', '直播学习间', 'stream']
    ])
  },
  {
    number: 10, name: '线稿分镜', oneLine: '黑白线稿分镜格，窗上有镜号和时间码；字是带引线的批注和衬线标题，素材像翻分镜一样平移进来', pen: pen10,
    morph: 0.4, subDefault: 's02', zoomDefault: 'z05', lowerKw: 'k10',
    wins: wins([
      ['w01', '宽银幕横条', 'rect', [0.05, 0.16, 0.9, 0.38], [0.04, 0.1, 0.92, 0.2]],
      ['w02', '分镜格 · 左上', 'rect', [0.05, 0.08, 0.44, 0.44], [0.06, 0.05, 0.88, 0.3]],
      ['w03', '分镜格 · 右上', 'rect', [0.51, 0.08, 0.44, 0.44], [0.06, 0.28, 0.88, 0.3]],
      ['w04', '分镜格 · 左下', 'rect', [0.05, 0.4, 0.44, 0.44], [0.06, 0.07, 0.6, 0.32]],
      ['w05', '分镜格 · 右下', 'rect', [0.51, 0.4, 0.44, 0.44], [0.34, 0.26, 0.6, 0.32]],
      ['w06', '4:3 居中格', 'rect', [0.25, 0.08, 0.5, 0.74], [0.06, 0.12, 0.88, 0.42]],
      ['w07', '方格居右', 'rect', [0.56, 0.1, 0.38, 0.68], [0.12, 0.05, 0.76, 0.43]],
      ['w08', '方格居左', 'rect', [0.06, 0.1, 0.38, 0.68], [0.12, 0.14, 0.76, 0.43]],
      ['w09', '三格中间一格', 'rect', [0.35, 0.12, 0.3, 0.6], [0.2, 0.16, 0.6, 0.34]],
      ['w10', '取景器圆框', 'circle', [0.5, 0.42, 0.66], [0.5, 0.3, 0.8]],
      ['w11', '镜头圆 · 左', 'circle', [0.28, 0.44, 0.56], [0.36, 0.22, 0.56]],
      ['w12', '小样格 · 右下', 'rect', [0.72, 0.52, 0.24, 0.3], [0.56, 0.42, 0.38, 0.17]],
      ['w13', '小样格 · 左上', 'rect', [0.04, 0.07, 0.24, 0.3], [0.06, 0.04, 0.38, 0.17]],
      ['w14', '竖长格', 'rect', [0.66, 0.06, 0.26, 0.78], [0.22, 0.04, 0.56, 0.55]],
      ['w15', '顶部长格', 'rect', [0.05, 0.06, 0.9, 0.5], [0.04, 0.04, 0.92, 0.3]],
      ['w16', '镜头圆 · 右上', 'circle', [0.78, 0.3, 0.42], [0.7, 0.18, 0.44]]
    ]),
    kws: kws([
      ['k01', '引线批注', 'leader', 'fade'], ['k02', '头两侧批注', 'sides', 'type'], ['k03', '人后衬线大字', 'behind', 'fade'], ['k04', '人后竖排大字', 'behindV', 'type'],
      ['k05', '格子上下标题', 'frameTB', 'type', 0.8, 'tag'], ['k06', '格子四角镜头词', 'corners', 'fade', 0.8, 'tag'], ['k07', '格子边竖排', 'edgeV', 'type'], ['k08', '格下说明', 'underWin', 'type', 0.8, 'plain'],
      ['k09', '头侧台词条', 'sideStack', 'left', 0.9, 'note'], ['k10', '9:16 下方场景字', 'lowerBig', 'type'], ['k11', '空区大标题', 'beside', 'wipe'], ['k12', '头顶镜号', 'overHead', 'fade', 0.9, 'tag'],
      ['k13', '圆框弧线（下）', 'arcBot', 'fade'], ['k14', '胶片字条', 'ticker', 'fade'], ['k15', '下方盖章', 'stampLow', 'stamp'], ['k16', '人后两行', 'behind2', 'wipe']
    ]),
    lists: lists([
      ['l01', '镜头序号列', 'numbered', 'type', 'plain'], ['l02', '分镜行', 'row', 'wipe', 'tag'], ['l03', '格子田字', 'grid', 'fade', 'note'], ['l04', '一列批注', 'col', 'type'], ['l05', '时间码轴', 'dots', 'wipe'],
      ['l06', '大括号', 'brace', 'type', 'plain'], ['l07', '头两侧台词', 'split', 'fade', 'note'], ['l08', '对比两栏', 'vs', 'wipe', 'tag'], ['l09', '等式', 'equation', 'fade'], ['l10', '阶梯', 'stairs', 'type'],
      ['l11', '错落梯', 'ladder', 'type', 'note'], ['l12', '叠放便条', 'stack', 'drop', 'note'], ['l13', '放射线', 'radial', 'fade'], ['l14', '绕格分布', 'around', 'fade', 'tag'], ['l15', '金字塔', 'pyramid', 'wipe']
    ]),
    quotes: quotes([
      ['q01', '打字机字幕卡', 'type', 'fade'], ['q02', '下三分之一', 'lower3', 'wipe'], ['q03', '人后关键词', 'behindKey', 'fade'], ['q04', '竖排台词', 'vertical', 'type'], ['q05', '黑底横幅', 'band', 'wipe'],
      ['q06', '引号台词', 'marks', 'fade'], ['q07', '格下句子', 'underWin', 'type'], ['q08', '格旁句子', 'besideWin', 'wipe'], ['q09', '线框台词卡', 'boxed', 'fade'], ['q10', '居中衬线', 'center', 'fade'],
      ['q11', '小字 + 大关键词', 'twoSize', 'wipe'], ['q12', '字号递进', 'sizes', 'left'], ['q13', '头两侧拆开', 'splitSides', 'type'], ['q14', '头顶标题', 'overHead', 'wipe'], ['q15', '划线强调', 'sweep', 'fade']
    ]),
    subs: subs([
      ['s01', '黑条白字', 'plain'], ['s02', '打字机', 'type'], ['s03', '擦出', 'wipe'], ['s04', '逐词淡入', 'fadeWords'], ['s05', '重点词放大', 'accentBig'], ['s06', '下划线', 'underline'],
      ['s07', '左侧竖条', 'bar'], ['s08', '靠左', 'side'], ['s09', '上滑', 'slide'], ['s10', '两段错开', 'stack'], ['s11', '斜两行', 'twoLine'], ['s12', '逐字点亮', 'karaoke'],
      ['s13', '线框卡', 'box'], ['s14', '逐词卡', 'chips'], ['s15', '弹出', 'pop']
    ]),
    pushes: pushes([
      ['p01', '分镜上翻', 'top', 'split', 0.45, 'inOut', 0.5, 0.06], ['p02', '分镜下翻', 'bottom', 'split', 0.45, 'inOut', 0.5, 0.06],
      ['p03', '左平移（竖屏整屏）', 'left', 'split', 0.5, 'inOut', 0.55, 0.06], ['p04', '右平移（竖屏整屏）', 'right', 'split', 0.5, 'inOut', 0.55, 0.06],
      ['p05', '换镜 · 左整屏', 'left', 'full', 1, 'inOut', 0.6, 0.08], ['p06', '换镜 · 右整屏', 'right', 'full', 1, 'inOut', 0.6, 0.08],
      ['p07', '换镜 · 上整屏', 'top', 'full', 1, 'inOut', 0.6, 0.08], ['p08', '换镜 · 下整屏', 'bottom', 'full', 1, 'inOut', 0.6, 0.08],
      ['p09', '慢推上半', 'top', 'split', 0.5, 'out', 0.9, 0.12, { lag: 0.4 }], ['p10', '慢推下半', 'bottom', 'split', 0.5, 'out', 0.9, 0.12, { lag: 0.4 }],
      ['p11', '上盖入分镜格', 'top', 'inset', 0.48, 'inOut', 0.5, 0.04, { margin: 0.05 }], ['p12', '下盖入分镜格', 'bottom', 'inset', 0.46, 'inOut', 0.5, 0.04, { margin: 0.05 }],
      ['p13', '上推入 · 三成', 'top', 'split', 0.32, 'lin', 0.4, 0.05], ['p14', '下推入 · 六成', 'bottom', 'split', 0.6, 'inOut', 0.6, 0.08], ['p15', '左盖入分镜格', 'left', 'inset', 0.5, 'inOut', 0.5, 0.04, { margin: 0.05 }]
    ]),
    zooms: zooms([
      ['z01', '推镜', 'push', 0.1, 2.0], ['z02', '跳切近景', 'snap', 0.18, 1.0], ['z03', '三级跳近', 'steps', 0.2, 1.5], ['z04', '慢爬', 'creep', 0.08, 3.5], ['z05', '切近停住', 'hold', 0.15, 1.0],
      ['z06', '拉远', 'pull', 0.14, 1.4], ['z07', '两段推', 'bump2', 0.14, 1.2], ['z08', '冲击', 'punch', 0.12, 1.1], ['z09', '聚焦', 'focus', 0.18, 1.4], ['z10', '甩近', 'whip', 0.12, 0.8],
      ['z11', '过冲', 'rack', 0.12, 1.2], ['z12', '呼吸', 'pulse', 0.05, 1.6], ['z13', '手持晃', 'sway', 0.06, 2.4], ['z14', '弹簧', 'spring', 0.08, 1.2], ['z15', '心跳', 'heart', 0.06, 1.8]
    ]),
    demos: demos([
      ['d01', '分镜步骤', 'steps'], ['d02', '镜头清单', 'check'], ['d03', '时间码轴', 'timeline'], ['d04', '拍摄日程', 'calendar'], ['d05', '进度刻度', 'progress'], ['d06', '大号数字', 'bigNum'],
      ['d07', '左右对照', 'compare'], ['d08', '层级金字塔', 'pyramid'], ['d09', '四象限', 'matrix'], ['d10', '循环', 'cycle'], ['d11', '曲线', 'curve'], ['d12', '线框柱状', 'bars'],
      ['d13', '秒表', 'timer'], ['d14', '流程', 'flow'], ['d15', '台词卡', 'quote'], ['d16', '代码稿', 'code'], ['d17', 'K 线稿', 'candle'], ['d18', '书脊', 'books'],
      ['d19', '思路图', 'mindmap'], ['d20', '打卡表', 'habit'], ['d21', '问题格', 'question'], ['d22', '直播间草图', 'stream']
    ])
  },
  {
    number: 11, name: '柔光插画', oneLine: '淡蓝柔光底、白边圆窗，圆体字和气泡绕着圆窗排；素材和插画卡带回弹推进来', pen: pen11,
    morph: 0.7, subDefault: 's01', zoomDefault: 'z01', lowerKw: 'k11',
    wins: wins([
      ['w01', '右侧大圆窗', 'circle', [0.72, 0.44, 0.7], [0.5, 0.3, 0.78]],
      ['w02', '左侧大圆窗', 'circle', [0.28, 0.44, 0.7], [0.5, 0.26, 0.7]],
      ['w03', '居中圆窗', 'circle', [0.5, 0.42, 0.62], [0.5, 0.28, 0.62]],
      ['w04', '右上小圆', 'circle', [0.82, 0.26, 0.36], [0.74, 0.14, 0.38]],
      ['w05', '左下小圆', 'circle', [0.18, 0.62, 0.36], [0.26, 0.48, 0.38]],
      ['w06', '偏左中圆', 'circle', [0.36, 0.46, 0.5], [0.38, 0.32, 0.56]],
      ['w07', '偏右中圆', 'circle', [0.64, 0.46, 0.5], [0.62, 0.32, 0.56]],
      ['w08', '右下圆', 'circle', [0.8, 0.58, 0.42], [0.7, 0.46, 0.42]],
      ['w09', '大圆角竖窗 · 右', 'rect', [0.6, 0.08, 0.34, 0.74], [0.1, 0.05, 0.8, 0.5], 0.08],
      ['w10', '大圆角竖窗 · 左', 'rect', [0.06, 0.08, 0.34, 0.74], [0.1, 0.1, 0.8, 0.47], 0.08],
      ['w11', '胶囊横窗', 'rect', [0.12, 0.12, 0.76, 0.52], [0.05, 0.12, 0.9, 0.3], 0.2],
      ['w12', '胶囊竖窗', 'rect', [0.38, 0.06, 0.24, 0.78], [0.25, 0.04, 0.5, 0.55], 0.2],
      ['w13', '圆角方窗 · 中', 'rect', [0.3, 0.1, 0.4, 0.7], [0.12, 0.1, 0.76, 0.43], 0.1],
      ['w14', '上方中圆', 'circle', [0.5, 0.3, 0.46], [0.5, 0.18, 0.5]],
      ['w15', '左上小圆', 'circle', [0.16, 0.24, 0.32], [0.24, 0.12, 0.34]],
      ['w16', '巨圆出画', 'circle', [0.74, 0.5, 0.95], [0.5, 0.34, 0.96]]
    ]),
    kws: kws([
      ['k01', '弧形绕圆（上）', 'arcTop', 'pop'], ['k02', '弧形绕圆（下）', 'arcBot', 'pop'], ['k03', '气泡环绕', 'orbit', 'pop', 0.9, 'note'], ['k04', '头两侧圆体字', 'sides', 'pop'],
      ['k05', '人后圆体大字', 'behind', 'punch'], ['k06', '人后两行', 'behind2', 'pop'], ['k07', '头顶气泡', 'overHead', 'drop', 1, 'note'], ['k08', '窗下胶囊', 'underWin', 'pop'],
      ['k09', '窗四角气泡', 'corners', 'pop', 0.85, 'note'], ['k10', '头侧一列', 'sideStack', 'rise'], ['k11', '9:16 下方圆体大字', 'lowerBig', 'punch'], ['k12', '空区大字', 'beside', 'pop'],
      ['k13', '对角气泡', 'diag', 'pop', 0.9, 'note'], ['k14', '窗边竖排', 'edgeV', 'rise'], ['k15', '下巴下胶囊', 'chin', 'pop', 0.9, 'hi'], ['k16', '下方盖章', 'stampLow', 'punch']
    ]),
    lists: lists([
      ['l01', '绕圆分布', 'around', 'pop'], ['l02', '气泡云', 'cloud', 'pop', 'note'], ['l03', '放射', 'radial', 'pop'], ['l04', '扇形', 'fan', 'pop'], ['l05', '一行胶囊', 'row', 'pop'],
      ['l06', '波浪排', 'zigzag', 'rise'], ['l07', '头两侧分列', 'split', 'pop'], ['l08', '田字', 'grid', 'pop', 'note'], ['l09', '金字塔', 'pyramid', 'drop'], ['l10', '等式', 'equation', 'pop'],
      ['l11', '对比', 'vs', 'pop', 'hi'], ['l12', '圆点轴', 'dots', 'rise'], ['l13', '叠放卡', 'stack', 'drop', 'note'], ['l14', '阶梯', 'stairs', 'pop'], ['l15', '一列', 'col', 'rise']
    ]),
    quotes: quotes([
      ['q01', '气泡句', 'boxed', 'pop'], ['q02', '逐词弹出', 'wordPop', 'pop'], ['q03', '人后关键词', 'behindKey', 'punch'], ['q04', '小字 + 大字', 'twoSize', 'pop'], ['q05', '头两侧拆开', 'splitSides', 'pop'],
      ['q06', '居中圆体', 'center', 'pop'], ['q07', '窗下句子', 'underWin', 'rise'], ['q08', '窗旁句子', 'besideWin', 'rise'], ['q09', '引号', 'marks', 'pop'], ['q10', '高亮扫过', 'sweep', 'fade'],
      ['q11', '左右交替', 'kinetic', 'rise'], ['q12', '字号递进', 'sizes', 'rise'], ['q13', '强调色横幅', 'band', 'pop'], ['q14', '头顶句子', 'overHead', 'drop'], ['q15', '竖排', 'vertical', 'pop']
    ]),
    subs: subs([
      ['s01', '圆体描边弹出', 'pop'], ['s02', '逐字跳动', 'bounce'], ['s03', '逐词气泡', 'chips'], ['s04', '重点词放大', 'accentBig'], ['s05', '白字蓝边', 'plain'], ['s06', '上滑', 'slide'],
      ['s07', '逐字点亮', 'karaoke'], ['s08', '两段错开', 'stack'], ['s09', '下划线', 'underline'], ['s10', '逐词淡入', 'fadeWords'], ['s11', '斜两行', 'twoLine'], ['s12', '擦出', 'wipe'],
      ['s13', '白底卡', 'box'], ['s14', '靠左', 'side'], ['s15', '打字机', 'type']
    ]),
    pushes: pushes([
      ['p01', '上推入 · 回弹', 'top', 'split', 0.45, 'back', 0.65, 0.16], ['p02', '下推入 · 回弹', 'bottom', 'split', 0.42, 'back', 0.65, 0.16],
      ['p03', '上推入 · 弹簧', 'top', 'split', 0.5, 'spring', 0.9, 0.2], ['p04', '下推入 · 弹簧', 'bottom', 'split', 0.5, 'spring', 0.9, 0.2],
      ['p05', '左推入（竖屏整屏）', 'left', 'split', 0.5, 'back', 0.7, 0.18], ['p06', '右推入（竖屏整屏）', 'right', 'split', 0.5, 'back', 0.7, 0.18],
      ['p07', '左整屏 · 回弹', 'left', 'full', 1, 'back', 0.75, 0.24], ['p08', '右整屏 · 回弹', 'right', 'full', 1, 'back', 0.75, 0.24],
      ['p09', '上整屏 · 柔', 'top', 'full', 1, 'out', 0.8, 0.26], ['p10', '下整屏 · 柔', 'bottom', 'full', 1, 'out', 0.8, 0.26],
      ['p11', '上浮入圆角卡', 'top', 'inset', 0.48, 'back', 0.6, 0.08, { margin: 0.05 }], ['p12', '下浮入圆角卡', 'bottom', 'inset', 0.46, 'back', 0.6, 0.08, { margin: 0.05 }],
      ['p13', '右浮入圆角卡', 'right', 'inset', 0.5, 'back', 0.6, 0.08, { margin: 0.05 }], ['p14', '上推入 · 三成五', 'top', 'split', 0.36, 'spring', 0.8, 0.14], ['p15', '下推入 · 六成', 'bottom', 'split', 0.6, 'back', 0.7, 0.2]
    ]),
    zooms: zooms([
      ['z01', '弹簧推近', 'spring', 0.1, 1.2], ['z02', '呼吸', 'pulse', 0.06, 1.6], ['z03', '心跳', 'heart', 0.08, 1.8], ['z04', '轻推', 'push', 0.07, 2.0], ['z05', '冲击', 'punch', 0.12, 1.2],
      ['z06', '弹一下停住', 'hold', 0.1, 1.0], ['z07', '过冲', 'rack', 0.1, 1.4], ['z08', '摇晃推近', 'sway', 0.08, 2.2], ['z09', '两段推', 'bump2', 0.1, 1.2], ['z10', '慢爬', 'creep', 0.08, 3.0],
      ['z11', '拉远', 'pull', 0.1, 1.4], ['z12', '聚焦', 'focus', 0.12, 1.4], ['z13', '甩近', 'whip', 0.1, 0.9], ['z14', '三级台阶', 'steps', 0.12, 1.5], ['z15', '一下切近', 'snap', 0.1, 1.0]
    ]),
    demos: demos([
      ['d01', '圆角步骤', 'steps'], ['d02', '打勾清单', 'check'], ['d03', '成长时间轴', 'timeline'], ['d04', '小日历', 'calendar'], ['d05', '胶囊进度', 'progress'], ['d06', '圆体大数字', 'bigNum'],
      ['d07', '左右气泡对比', 'compare'], ['d08', '云朵金字塔', 'pyramid'], ['d09', '四色矩阵', 'matrix'], ['d10', '循环圈', 'cycle'], ['d11', '柔线曲线', 'curve'], ['d12', '圆柱图', 'bars'],
      ['d13', '番茄钟', 'timer'], ['d14', '泡泡流程', 'flow'], ['d15', '对话引言', 'quote'], ['d16', '圆角代码窗', 'code'], ['d17', '柔色 K 线', 'candle'], ['d18', '彩色书本', 'books'],
      ['d19', '泡泡导图', 'mindmap'], ['d20', '打卡圆点', 'habit'], ['d21', '问号卡', 'question'], ['d22', '一起学直播', 'stream']
    ])
  },
  {
    number: 12, name: '软木便签', oneLine: '软木板上钉着的照片窗，字是标签打印条和便利贴；素材像纸片落下再摆正，交界柔和溶解', pen: pen12,
    morph: 0.5, subDefault: 's05', zoomDefault: 'z03', lowerKw: 'k14',
    wins: wins([
      ['w01', '照片窗 · 右', 'rect', [0.6, 0.1, 0.34, 0.66], [0.1, 0.06, 0.8, 0.46]],
      ['w02', '照片窗 · 左', 'rect', [0.06, 0.1, 0.34, 0.66], [0.1, 0.12, 0.8, 0.44]],
      ['w03', '大照片 · 中', 'rect', [0.22, 0.09, 0.56, 0.72], [0.06, 0.08, 0.88, 0.46]],
      ['w04', '拍立得方窗 · 右上', 'rect', [0.66, 0.08, 0.27, 0.48], [0.46, 0.05, 0.48, 0.27]],
      ['w05', '拍立得方窗 · 左下', 'rect', [0.07, 0.4, 0.27, 0.42], [0.06, 0.32, 0.48, 0.27]],
      ['w06', '图钉圆窗 · 右', 'circle', [0.74, 0.46, 0.6], [0.5, 0.32, 0.72]],
      ['w07', '图钉圆窗 · 左', 'circle', [0.26, 0.46, 0.6], [0.5, 0.28, 0.66]],
      ['w08', '小圆窗 · 右下', 'circle', [0.84, 0.64, 0.32], [0.76, 0.5, 0.32]],
      ['w09', '剪报横条', 'rect', [0.08, 0.16, 0.84, 0.4], [0.05, 0.1, 0.9, 0.24]],
      ['w10', '剪报竖条', 'rect', [0.7, 0.06, 0.24, 0.78], [0.25, 0.04, 0.5, 0.55]],
      ['w11', '小照片 · 左上', 'rect', [0.05, 0.08, 0.24, 0.34], [0.06, 0.05, 0.38, 0.18]],
      ['w12', '小照片 · 右下', 'rect', [0.71, 0.5, 0.24, 0.32], [0.56, 0.4, 0.38, 0.19]],
      ['w13', '方照片 · 中偏右', 'rect', [0.46, 0.1, 0.38, 0.68], [0.15, 0.1, 0.7, 0.4]],
      ['w14', '圆窗 · 中', 'circle', [0.5, 0.42, 0.5], [0.5, 0.24, 0.56]],
      ['w15', '宽照片 · 下', 'rect', [0.1, 0.42, 0.8, 0.4], [0.05, 0.3, 0.9, 0.28]],
      ['w16', '圆窗 · 左上', 'circle', [0.2, 0.3, 0.38], [0.3, 0.16, 0.42]]
    ]),
    kws: kws([
      ['k01', '头两侧标签条', 'sides', 'drop'], ['k02', '头侧一列标签', 'sideStack', 'left'], ['k03', '人后大字贴纸', 'behind', 'stamp'], ['k04', '人后两行', 'behind2', 'drop'],
      ['k05', '窗四角便利贴', 'corners', 'drop', 0.85, 'note'], ['k06', '照片下标签', 'underWin', 'drop', 0.9, 'tag'], ['k07', '照片上下标签', 'frameTB', 'drop'], ['k08', '头顶便利贴', 'overHead', 'drop', 1, 'note'],
      ['k09', '红线指向', 'leader', 'fade'], ['k10', '对角便利贴', 'diag', 'drop', 0.9, 'note'], ['k11', '空区大字贴纸', 'beside', 'stamp'], ['k12', '下方盖章', 'stampLow', 'stamp'],
      ['k13', '照片边竖条', 'edgeV', 'drop', 0.9, 'tag'], ['k14', '9:16 下方大便签', 'lowerBig', 'drop'], ['k15', '下巴下标签', 'chin', 'drop', 0.9, 'hi'], ['k16', '绕窗标签', 'orbit', 'drop']
    ]),
    lists: lists([
      ['l01', '便利贴墙', 'grid', 'drop', 'note'], ['l02', '标签条一列', 'col', 'left'], ['l03', '叠放便签', 'stack', 'drop', 'note'], ['l04', '编号标签', 'numbered', 'left', 'chip'], ['l05', '一行标签', 'row', 'drop'],
      ['l06', '散落便签', 'cloud', 'drop', 'note'], ['l07', '头两侧标签', 'split', 'drop'], ['l08', '红线连点', 'dots', 'drop'], ['l09', '扇形', 'fan', 'drop', 'note'], ['l10', '对比', 'vs', 'drop', 'hi'],
      ['l11', '等式', 'equation', 'drop'], ['l12', '错落梯', 'ladder', 'drop', 'note'], ['l13', '金字塔', 'pyramid', 'drop', 'note'], ['l14', '大括号', 'brace', 'left'], ['l15', '绕窗', 'around', 'drop', 'tag']
    ]),
    quotes: quotes([
      ['q01', '大便利贴', 'boxed', 'drop'], ['q02', '标签条句子', 'lower3', 'left'], ['q03', '人后关键词', 'behindKey', 'stamp'], ['q04', '小字 + 大字', 'twoSize', 'drop'], ['q05', '逐词贴上', 'wordPop', 'drop'],
      ['q06', '居中', 'center', 'drop'], ['q07', '照片下句子', 'underWin', 'drop'], ['q08', '照片旁句子', 'besideWin', 'left'], ['q09', '引号', 'marks', 'drop'], ['q10', '荧光笔划过', 'sweep', 'fade'],
      ['q11', '红色横幅', 'band', 'left'], ['q12', '字号递进', 'sizes', 'drop'], ['q13', '头两侧拆开', 'splitSides', 'drop'], ['q14', '左右交替', 'kinetic', 'left'], ['q15', '打字机', 'type', 'fade']
    ]),
    subs: subs([
      ['s01', '纸条白底', 'plain'], ['s02', '逐词标签', 'chips'], ['s03', '打字机', 'type'], ['s04', '重点词放大', 'accentBig'], ['s05', '纸卡', 'box'], ['s06', '上滑', 'slide'],
      ['s07', '两段错开', 'stack'], ['s08', '红下划线', 'underline'], ['s09', '左侧红条', 'bar'], ['s10', '逐字跳', 'bounce'], ['s11', '逐词淡入', 'fadeWords'], ['s12', '斜两行', 'twoLine'],
      ['s13', '擦出', 'wipe'], ['s14', '靠左', 'side'], ['s15', '弹出', 'pop']
    ]),
    pushes: pushes([
      ['p01', '纸片上落', 'top', 'split', 0.45, 'back', 0.6, 0.12, { tilt: 6 }], ['p02', '纸片下顶', 'bottom', 'split', 0.42, 'back', 0.6, 0.12, { tilt: -6 }],
      ['p03', '上推入 · 半屏', 'top', 'split', 0.5, 'out', 0.55, 0.14, { tilt: 3 }], ['p04', '下推入 · 半屏', 'bottom', 'split', 0.5, 'out', 0.55, 0.14, { tilt: -3 }],
      ['p05', '左推入（竖屏整屏）', 'left', 'split', 0.5, 'back', 0.65, 0.14, { tilt: 4 }], ['p06', '右推入（竖屏整屏）', 'right', 'split', 0.5, 'back', 0.65, 0.14, { tilt: -4 }],
      ['p07', '左整屏换页', 'left', 'full', 1, 'out', 0.7, 0.18, { tilt: 5 }], ['p08', '右整屏换页', 'right', 'full', 1, 'out', 0.7, 0.18, { tilt: -5 }],
      ['p09', '上整屏落下', 'top', 'full', 1, 'back', 0.75, 0.2, { tilt: 4 }], ['p10', '下整屏顶上', 'bottom', 'full', 1, 'back', 0.75, 0.2, { tilt: -4 }],
      ['p11', '上钉入纸卡', 'top', 'inset', 0.48, 'back', 0.6, 0.06, { margin: 0.05, tilt: 8 }], ['p12', '下钉入纸卡', 'bottom', 'inset', 0.46, 'back', 0.6, 0.06, { margin: 0.05, tilt: -8 }],
      ['p13', '左钉入纸卡', 'left', 'inset', 0.5, 'back', 0.6, 0.06, { margin: 0.05, tilt: 6 }], ['p14', '上推入 · 三成', 'top', 'split', 0.32, 'back', 0.55, 0.1, { tilt: 5 }], ['p15', '下推入 · 六成', 'bottom', 'split', 0.6, 'out', 0.65, 0.16]
    ]),
    zooms: zooms([
      ['z01', '轻推', 'push', 0.08, 1.8], ['z02', '冲击', 'punch', 0.12, 1.2], ['z03', '弹一下停住', 'hold', 0.1, 1.0], ['z04', '两段推', 'bump2', 0.12, 1.2], ['z05', '三级台阶', 'steps', 0.14, 1.5],
      ['z06', '呼吸', 'pulse', 0.05, 1.6], ['z07', '摇晃推近', 'sway', 0.08, 2.0], ['z08', '弹簧', 'spring', 0.08, 1.2], ['z09', '拉远', 'pull', 0.12, 1.4], ['z10', '一下切近', 'snap', 0.12, 1.0],
      ['z11', '慢爬', 'creep', 0.08, 3.0], ['z12', '过冲', 'rack', 0.1, 1.4], ['z13', '聚焦', 'focus', 0.14, 1.4], ['z14', '心跳', 'heart', 0.07, 1.8], ['z15', '甩近', 'whip', 0.1, 0.9]
    ]),
    demos: demos([
      ['d01', '便签步骤', 'steps'], ['d02', '待办清单', 'check'], ['d03', '红线时间轴', 'timeline'], ['d04', '台历', 'calendar'], ['d05', '手绘进度', 'progress'], ['d06', '大字便签', 'bigNum'],
      ['d07', '两张便签对比', 'compare'], ['d08', '便签金字塔', 'pyramid'], ['d09', '四色便签矩阵', 'matrix'], ['d10', '循环便签', 'cycle'], ['d11', '手绘曲线', 'curve'], ['d12', '彩色柱状', 'bars'],
      ['d13', '厨房计时器', 'timer'], ['d14', '便签流程', 'flow'], ['d15', '剪报引言', 'quote'], ['d16', '打印代码', 'code'], ['d17', '图钉 K 线', 'candle'], ['d18', '书脊标签', 'books'],
      ['d19', '红线导图', 'mindmap'], ['d20', '打卡贴纸', 'habit'], ['d21', '问号便签', 'question'], ['d22', '直播便签', 'stream']
    ])
  },
  {
    number: 13, name: '紫线速写', oneLine: '米白纸上的紫色马克笔速写：手抖线框、圈画和箭头，字被圈出来、划重点；素材快甩进来', pen: pen13,
    morph: 0.45, subDefault: 's08', zoomDefault: 'z07', lowerKw: 'k12',
    wins: wins([
      ['w01', '手绘框 · 右', 'rect', [0.58, 0.1, 0.36, 0.7], [0.08, 0.06, 0.84, 0.48]],
      ['w02', '手绘框 · 左', 'rect', [0.06, 0.1, 0.36, 0.7], [0.1, 0.12, 0.8, 0.44]],
      ['w03', '手绘大框', 'rect', [0.18, 0.08, 0.64, 0.74], [0.05, 0.08, 0.9, 0.47]],
      ['w04', '手绘圆 · 右', 'circle', [0.74, 0.44, 0.64], [0.5, 0.3, 0.76]],
      ['w05', '手绘圆 · 左', 'circle', [0.26, 0.44, 0.64], [0.5, 0.27, 0.68]],
      ['w06', '小圆 · 右上', 'circle', [0.82, 0.24, 0.34], [0.74, 0.14, 0.36]],
      ['w07', '小圆 · 左下', 'circle', [0.18, 0.64, 0.34], [0.26, 0.48, 0.36]],
      ['w08', '便条框 · 右上', 'rect', [0.64, 0.07, 0.3, 0.42], [0.44, 0.04, 0.5, 0.26]],
      ['w09', '便条框 · 左下', 'rect', [0.06, 0.42, 0.3, 0.4], [0.06, 0.33, 0.5, 0.26]],
      ['w10', '横幅框', 'rect', [0.08, 0.1, 0.84, 0.44], [0.05, 0.06, 0.9, 0.26]],
      ['w11', '竖条框', 'rect', [0.66, 0.06, 0.26, 0.78], [0.24, 0.04, 0.52, 0.55]],
      ['w12', '圆 · 中', 'circle', [0.5, 0.42, 0.56], [0.5, 0.24, 0.58]],
      ['w13', '小框 · 右下', 'rect', [0.7, 0.5, 0.26, 0.33], [0.56, 0.41, 0.38, 0.18]],
      ['w14', '小框 · 左上', 'rect', [0.04, 0.08, 0.26, 0.33], [0.06, 0.04, 0.38, 0.18]],
      ['w15', '偏右方框', 'rect', [0.5, 0.12, 0.36, 0.66], [0.2, 0.1, 0.66, 0.4]],
      ['w16', '大圆出画', 'circle', [0.78, 0.5, 0.96], [0.5, 0.36, 0.98]]
    ]),
    kws: kws([
      ['k01', '圈出头两侧', 'sides', 'swing'], ['k02', '人后马克大字', 'behind', 'stamp'], ['k03', '人后竖排', 'behindV', 'drop'], ['k04', '人后两行', 'behind2', 'swing'],
      ['k05', '箭头指向头', 'leader', 'fade'], ['k06', '头顶圈词', 'overHead', 'swing'], ['k07', '框四角圈词', 'corners', 'swing'], ['k08', '框下划线词', 'underWin', 'wipe', 0.9, 'tag'],
      ['k09', '圆框弧字（上）', 'arcTop', 'type'], ['k10', '圆框弧字（下）', 'arcBot', 'type'], ['k11', '头侧一列', 'sideStack', 'swing', 0.9, 'tag'], ['k12', '9:16 下方马克大字', 'lowerBig', 'stamp'],
      ['k13', '空区大字', 'beside', 'stamp'], ['k14', '对角圈词', 'diag', 'swing'], ['k15', '框上下两行', 'frameTB', 'wipe', 0.9, 'tag'], ['k16', '下方盖章', 'stampLow', 'stamp']
    ]),
    lists: lists([
      ['l01', '圈词一行', 'row', 'swing'], ['l02', '划线一列', 'col', 'wipe', 'tag'], ['l03', '箭头放射', 'radial', 'swing'], ['l04', '大括号', 'brace', 'wipe', 'plain'], ['l05', '阶梯', 'stairs', 'swing'],
      ['l06', '波浪排', 'zigzag', 'swing'], ['l07', '头两侧圈词', 'split', 'swing'], ['l08', '编号', 'numbered', 'wipe', 'plain'], ['l09', '等式', 'equation', 'stamp'], ['l10', '对比', 'vs', 'stamp', 'hi'],
      ['l11', '散落圈词', 'cloud', 'swing'], ['l12', '绕框', 'around', 'swing'], ['l13', '金字塔', 'pyramid', 'drop', 'note'], ['l14', '圆点轴', 'dots', 'wipe'], ['l15', '扇形', 'fan', 'swing']
    ]),
    quotes: quotes([
      ['q01', '马克笔划重点', 'sweep', 'fade'], ['q02', '人后关键词', 'behindKey', 'stamp'], ['q03', '小字 + 大字', 'twoSize', 'stamp'], ['q04', '逐词圈出', 'wordPop', 'swing'], ['q05', '头两侧拆开', 'splitSides', 'swing'],
      ['q06', '居中', 'center', 'drop'], ['q07', '速写框句子', 'boxed', 'swing'], ['q08', '引号', 'marks', 'drop'], ['q09', '框下句子', 'underWin', 'wipe'], ['q10', '框旁句子', 'besideWin', 'wipe'],
      ['q11', '字号递进', 'sizes', 'wipe'], ['q12', '紫色横幅', 'band', 'wipe'], ['q13', '竖排', 'vertical', 'drop'], ['q14', '左右交替', 'kinetic', 'swing'], ['q15', '头顶句子', 'overHead', 'drop']
    ]),
    subs: subs([
      ['s01', '马克描边', 'plain'], ['s02', '逐字点亮', 'karaoke'], ['s03', '弹出', 'pop'], ['s04', '重点词放大', 'accentBig'], ['s05', '逐词圈', 'chips'], ['s06', '上滑', 'slide'],
      ['s07', '两段错开', 'stack'], ['s08', '紫色下划线', 'underline'], ['s09', '左侧紫条', 'bar'], ['s10', '逐字跳', 'bounce'], ['s11', '逐词淡入', 'fadeWords'], ['s12', '斜两行', 'twoLine'],
      ['s13', '擦出', 'wipe'], ['s14', '速写框', 'box'], ['s15', '打字机', 'type']
    ]),
    pushes: pushes([
      ['p01', '上甩入', 'top', 'split', 0.45, 'expo', 0.4, 0.12, { blur: 30 }], ['p02', '下甩入', 'bottom', 'split', 0.42, 'expo', 0.4, 0.12, { blur: 30 }],
      ['p03', '上推入 · 半屏', 'top', 'split', 0.5, 'out', 0.5, 0.16], ['p04', '下推入 · 半屏', 'bottom', 'split', 0.5, 'out', 0.5, 0.16],
      ['p05', '左甩入（竖屏整屏）', 'left', 'split', 0.5, 'expo', 0.45, 0.14, { blur: 36 }], ['p06', '右甩入（竖屏整屏）', 'right', 'split', 0.5, 'expo', 0.45, 0.14, { blur: 36 }],
      ['p07', '左整屏甩', 'left', 'full', 1, 'expo', 0.5, 0.18, { blur: 40 }], ['p08', '右整屏甩', 'right', 'full', 1, 'expo', 0.5, 0.18, { blur: 40 }],
      ['p09', '上整屏甩', 'top', 'full', 1, 'expo', 0.5, 0.2, { blur: 40 }], ['p10', '下整屏甩', 'bottom', 'full', 1, 'expo', 0.5, 0.2, { blur: 40 }],
      ['p11', '上贴入速写卡', 'top', 'inset', 0.48, 'back', 0.5, 0.06, { margin: 0.05, tilt: 5 }], ['p12', '下贴入速写卡', 'bottom', 'inset', 0.46, 'back', 0.5, 0.06, { margin: 0.05, tilt: -5 }],
      ['p13', '右贴入速写卡', 'right', 'inset', 0.5, 'back', 0.5, 0.06, { margin: 0.05, tilt: -5 }], ['p14', '上推入 · 三成五', 'top', 'split', 0.36, 'expo', 0.4, 0.1, { blur: 24 }], ['p15', '下推入 · 六成', 'bottom', 'split', 0.6, 'expo', 0.5, 0.18, { blur: 24 }]
    ]),
    zooms: zooms([
      ['z01', '甩近', 'whip', 0.14, 0.8], ['z02', '冲击', 'punch', 0.16, 1.0], ['z03', '两段推', 'bump2', 0.14, 1.0], ['z04', '一下切近', 'snap', 0.14, 1.0], ['z05', '三级台阶', 'steps', 0.18, 1.4],
      ['z06', '弹簧', 'spring', 0.1, 1.1], ['z07', '过冲回落', 'rack', 0.14, 1.2], ['z08', '弹一下停住', 'hold', 0.12, 1.0], ['z09', '心跳', 'heart', 0.08, 1.6], ['z10', '摇晃推近', 'sway', 0.1, 2.0],
      ['z11', '轻推', 'push', 0.08, 1.8], ['z12', '呼吸', 'pulse', 0.06, 1.4], ['z13', '拉远', 'pull', 0.14, 1.2], ['z14', '慢爬', 'creep', 0.1, 3.0], ['z15', '聚焦', 'focus', 0.16, 1.2]
    ]),
    demos: demos([
      ['d01', '速写步骤', 'steps'], ['d02', '打勾清单', 'check'], ['d03', '手绘时间轴', 'timeline'], ['d04', '手绘周历', 'calendar'], ['d05', '马克进度', 'progress'], ['d06', '圈出大数字', 'bigNum'],
      ['d07', '左右对比', 'compare'], ['d08', '速写金字塔', 'pyramid'], ['d09', '四象限', 'matrix'], ['d10', '循环箭头', 'cycle'], ['d11', '遗忘曲线', 'curve'], ['d12', '手绘柱状', 'bars'],
      ['d13', '闹钟', 'timer'], ['d14', '流程箭头', 'flow'], ['d15', '引言', 'quote'], ['d16', '代码速写', 'code'], ['d17', '手绘 K 线', 'candle'], ['d18', '书堆', 'books'],
      ['d19', '思维导图', 'mindmap'], ['d20', '打卡格', 'habit'], ['d21', '大问号', 'question'], ['d22', '直播速写', 'stream']
    ])
  }
]
export const PUSH_STYLE_BY_NUMBER: Record<number, StyleDef> = Object.fromEntries(PUSH_STYLES.map((s) => [s.number, s]))
void c01; void clamp; void cy; void E
