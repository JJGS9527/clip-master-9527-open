/**
 * 简约演示 风格11–15「像素卡片」的像素画法工具：像素格、阶梯缺角框、虚线框、抖动点、文字排版、发散短线、缓动。
 * 1 格 = 画面短边 / 270（1080 高 = 4 像素）；所有框都贴着像素格画，圆角用阶梯缺角，描边 1 格，投影向右下 1 格。
 */
export type Ctx = CanvasRenderingContext2D
export type Box = { x: number; y: number; w: number; h: number }
export type Src = CanvasImageSource

export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))
export const clamp01 = (v: number): number => clamp(v, 0, 1)
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
export const lerpBox = (a: Box, b: Box, t: number): Box => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) })
export const inset = (b: Box, dx: number, dy = dx): Box => ({ x: b.x + dx, y: b.y + dy, w: Math.max(1, b.w - dx * 2), h: Math.max(1, b.h - dy * 2) })
export const easeInOut = (t: number): number => {
  const k = clamp01(t)
  return k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2
}
export const easeOut = (t: number): number => 1 - (1 - clamp01(t)) ** 3
export function easeOutBack(t: number): number {
  const k = clamp01(t)
  const c = 1.70158
  return 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2
}
/** 像素游戏的「一格一格」进度：把 0–1 量化成 n 档 */
export const stepped = (t: number, n: number): number => (n <= 1 ? clamp01(t) : Math.round(clamp01(t) * n) / n)
/** 从 delay 开始、dur 秒走完的进度 */
export const prog = (t: number, delay: number, dur: number): number => clamp01((t - delay) / Math.max(0.01, dur))
export function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

/** 一格多大（像素）：短边 / 270，至少 2 */
export const pxUnit = (W: number, H: number, scale = 1): number => {
  const v = (Math.min(W, H) / 270) * scale
  // 正常画幅取整（像素清楚）；很小的画布（缩略图）用小数，像素格大小照样能调
  return v >= 2 ? Math.round(v) : Math.max(0.5, v)
}
export const snap = (v: number, p: number): number => Math.round(v / p) * p
export const snapBox = (b: Box, p: number): Box => {
  const x = snap(b.x, p),
    y = snap(b.y, p)
  return { x, y, w: Math.max(p, snap(b.x + b.w, p) - x), h: Math.max(p, snap(b.y + b.h, p) - y) }
}

/** 阶梯缺角多边形（n 档缺角，每档 p） */
export function stepPath(g: Ctx, b: Box, p: number, n: number): void {
  const { x, y, w, h } = b
  const k = Math.max(0, Math.min(n, Math.floor(Math.min(w, h) / (p * 2.5))))
  g.beginPath()
  if (k === 0) {
    g.rect(x, y, w, h)
    return
  }
  g.moveTo(x + k * p, y)
  g.lineTo(x + w - k * p, y)
  for (let i = 0; i < k; i += 1) {
    g.lineTo(x + w - (k - i - 1) * p, y + i * p)
    g.lineTo(x + w - (k - i - 1) * p, y + (i + 1) * p)
  }
  g.lineTo(x + w, y + h - k * p)
  for (let i = 0; i < k; i += 1) {
    g.lineTo(x + w - i * p, y + h - (k - i - 1) * p)
    g.lineTo(x + w - (i + 1) * p, y + h - (k - i - 1) * p)
  }
  g.lineTo(x + k * p, y + h)
  for (let i = 0; i < k; i += 1) {
    g.lineTo(x + (k - i - 1) * p, y + h - i * p)
    g.lineTo(x + (k - i - 1) * p, y + h - (i + 1) * p)
  }
  g.lineTo(x, y + k * p)
  for (let i = 0; i < k; i += 1) {
    g.lineTo(x + i * p, y + (k - i - 1) * p)
    g.lineTo(x + (i + 1) * p, y + (k - i - 1) * p)
  }
  g.closePath()
}

function ringPath(path: Path2D, b: Box, p: number, n: number): void {
  const { x, y, w, h } = b
  const k = Math.max(0, Math.min(n, Math.floor(Math.min(w, h) / (p * 2.5))))
  path.moveTo(x + k * p, y)
  path.lineTo(x + w - k * p, y)
  for (let i = 0; i < k; i += 1) {
    path.lineTo(x + w - (k - i - 1) * p, y + i * p)
    path.lineTo(x + w - (k - i - 1) * p, y + (i + 1) * p)
  }
  path.lineTo(x + w, y + h - k * p)
  for (let i = 0; i < k; i += 1) {
    path.lineTo(x + w - i * p, y + h - (k - i - 1) * p)
    path.lineTo(x + w - (i + 1) * p, y + h - (k - i - 1) * p)
  }
  path.lineTo(x + k * p, y + h)
  for (let i = 0; i < k; i += 1) {
    path.lineTo(x + (k - i - 1) * p, y + h - i * p)
    path.lineTo(x + (k - i - 1) * p, y + h - (i + 1) * p)
  }
  path.lineTo(x, y + k * p)
  for (let i = 0; i < k; i += 1) {
    path.lineTo(x + i * p, y + (k - i - 1) * p)
    path.lineTo(x + (i + 1) * p, y + (k - i - 1) * p)
  }
  path.closePath()
}
export type PanelOpt = { fill?: string; line?: string; lw?: number; shadow?: string; notch?: number; dashed?: boolean; hi?: string; alpha?: number; shadowK?: number }
/** 像素框：投影（右下 1 格）→ 描边（外形）→ 内部填色 → 顶部 1 格高光；dashed = 描边画成一格一格的虚线 */
export function pxPanel(g: Ctx, b0: Box, p: number, o: PanelOpt = {}): Box {
  const b = snapBox(b0, p)
  const lw = (o.lw ?? 1) * p
  const n = o.notch ?? 2
  g.save()
  if (o.alpha !== undefined) g.globalAlpha *= o.alpha
  if (o.shadow && (o.shadowK ?? 1) > 0) {
    const s = p * (o.shadowK ?? 1)
    g.fillStyle = o.shadow
    stepPath(g, { x: b.x + s, y: b.y + s, w: b.w, h: b.h }, p, n)
    g.fill()
  }
  const inner = o.line && !o.dashed && lw > 0 ? inset(b, lw) : b
  if (o.line && lw > 0 && !o.dashed) {
    g.fillStyle = o.line
    stepPath(g, b, p, n)
    if (o.fill) g.fill()
    else {
      // 只有描边：外形减去里面那块（evenodd），不把整块涂成描边色
      const outer = new Path2D()
      ringPath(outer, b, p, n)
      ringPath(outer, inner, p, Math.max(0, n - 1))
      g.fill(outer, 'evenodd')
    }
  }
  if (o.fill) {
    g.fillStyle = o.fill
    stepPath(g, inner, p, Math.max(0, n - 1))
    g.fill()
  }
  if (o.line && o.dashed && lw > 0) dashRect(g, b, p, o.line, lw)
  if (o.hi && o.fill) {
    g.fillStyle = o.hi
    g.fillRect(inner.x + p * Math.max(1, n), inner.y, Math.max(0, inner.w - p * Math.max(1, n) * 2), p)
  }
  g.restore()
  return inner
}
/** 一格一格的虚线框 */
export function dashRect(g: Ctx, b: Box, p: number, color: string, lw = p): void {
  g.save()
  g.fillStyle = color
  const step = p * 3
  for (let x = b.x + p * 2; x < b.x + b.w - p * 2; x += step) {
    g.fillRect(x, b.y, p * 2, lw)
    g.fillRect(x, b.y + b.h - lw, p * 2, lw)
  }
  for (let y = b.y + p * 2; y < b.y + b.h - p * 2; y += step) {
    g.fillRect(b.x, y, lw, p * 2)
    g.fillRect(b.x + b.w - lw, y, lw, p * 2)
  }
  g.restore()
}
/** 像素格线：横 / 竖一格粗的线 */
export function pxLine(g: Ctx, x0: number, y0: number, x1: number, y1: number, p: number, color: string): void {
  g.save()
  g.fillStyle = color
  const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / p))
  for (let i = 0; i <= n; i += 1) g.fillRect(snap(lerp(x0, x1, i / n), p), snap(lerp(y0, y1, i / n), p), p, p)
  g.restore()
}
/** 棋盘格 */
export function checker(g: Ctx, b: Box, cell: number, c1: string, c2: string, ox = 0, oy = 0): void {
  g.save()
  g.fillStyle = c1
  g.fillRect(b.x, b.y, b.w, b.h)
  g.fillStyle = c2
  const x0 = Math.floor((b.x - ox) / cell),
    y0 = Math.floor((b.y - oy) / cell)
  for (let j = y0; j * cell + oy < b.y + b.h; j += 1)
    for (let i = x0; i * cell + ox < b.x + b.w; i += 1) if ((i + j) % 2 === 0) g.fillRect(i * cell + ox, j * cell + oy, cell, cell)
  g.restore()
}
/** 稀疏的像素点（纸面颗粒 / 草地 / 星点） */
export function dither(g: Ctx, b: Box, p: number, color: string, density: number, seed = 1): void {
  g.save()
  g.fillStyle = color
  const cols = Math.ceil(b.w / p),
    rows = Math.ceil(b.h / p)
  const n = Math.round(cols * rows * clamp01(density))
  for (let i = 0; i < n; i += 1) {
    const x = Math.floor(hash(seed * 31 + i * 1.37) * cols),
      y = Math.floor(hash(seed * 17 + i * 2.11) * rows)
    g.fillRect(b.x + x * p, b.y + y * p, p, p)
  }
  g.restore()
}

/** 像素溶解遮罩：按 k（0–1）显示一部分格子（按格子的随机序），cell 是格子大小 */
export function ditherClip(g: Ctx, b: Box, cell: number, k: number, seed = 3): void {
  g.beginPath()
  const cols = Math.ceil(b.w / cell),
    rows = Math.ceil(b.h / cell)
  for (let j = 0; j < rows; j += 1)
    for (let i = 0; i < cols; i += 1) if (hash(seed + i * 13.1 + j * 7.7) < k) g.rect(b.x + i * cell, b.y + j * cell, cell + 0.5, cell + 0.5)
  g.clip()
}

// ── 文字 ────────────────────────────────────────────────────────────────
export const PX_FONT = '"Fusion Pixel 12px Proportional SC", "Noto Sans SC", sans-serif'
export const PX_SANS = '"Noto Sans SC", "Fusion Pixel 12px Proportional SC", sans-serif'
export function setFont(g: Ctx, size: number, weight: number | string, family: string): void {
  g.font = `${weight} ${Math.max(6, size)}px ${family}`
}
/** 像素字在 12 的整数倍字号最清楚：按格子取整 */
export const pxSize = (size: number, family: string): number => (family.includes('Fusion Pixel') ? Math.max(12, Math.round(size / 12) * 12) : size)
export type TextOpt = { family?: string; weight?: number | string; align?: CanvasTextAlign; color?: string; alpha?: number; maxW?: number; min?: number; base?: CanvasTextBaseline; shadow?: string; p?: number }
/** 画一行字（放不下按 maxW 缩，最小缩到 min 倍），返回实际宽度 */
export function pxText(g: Ctx, text: string, x: number, y: number, size: number, o: TextOpt = {}): number {
  const fam = o.family ?? PX_SANS
  let fs = size
  setFont(g, fs, o.weight ?? 700, fam)
  if (o.maxW && o.maxW > 0) {
    const w = g.measureText(text).width
    if (w > o.maxW) fs = Math.max(size * (o.min ?? 0.4), (size * o.maxW) / w)
  }
  fs = o.maxW ? fs : pxSize(fs, fam)
  setFont(g, fs, o.weight ?? 700, fam)
  g.save()
  if (o.alpha !== undefined) g.globalAlpha *= clamp01(o.alpha)
  g.textAlign = o.align ?? 'left'
  g.textBaseline = o.base ?? 'middle'
  if (o.shadow && o.p) {
    g.fillStyle = o.shadow
    g.fillText(text, x + o.p, y + o.p)
  }
  g.fillStyle = o.color ?? '#222'
  g.fillText(text, x, y)
  const w = g.measureText(text).width
  g.restore()
  return w
}
export function measure(g: Ctx, text: string, size: number, weight: number | string, family: string): number {
  setFont(g, size, weight, family)
  return g.measureText(text).width
}
/** 让一行字刚好放进 maxW × maxH（返回字号） */
export function fitSize(g: Ctx, text: string, maxW: number, maxH: number, weight: number | string, family: string, minK = 0.25): number {
  let fs = maxH
  setFont(g, fs, weight, family)
  const w = g.measureText(text).width
  if (w > maxW) fs = Math.max(maxH * minK, (fs * maxW) / Math.max(1, w))
  return fs
}
/** 中文按字断行（英文按词），最多 maxLines 行；超出的最后一行省略 */
export function wrapText(g: Ctx, text: string, maxW: number, maxLines: number): string[] {
  const tokens = text.match(/[A-Za-z0-9%.,+\-#@'’]+|\s+|./gu) ?? []
  const lines: string[] = []
  let cur = ''
  for (const tk of tokens) {
    const next = cur + tk
    if (g.measureText(next).width > maxW && cur.trim()) {
      lines.push(cur.trim())
      cur = tk.trimStart()
      if (lines.length >= maxLines) break
    } else cur = next
  }
  if (lines.length < maxLines && cur.trim()) lines.push(cur.trim())
  if (lines.length === maxLines && tokens.join('').replace(/\s/g, '').length > lines.join('').replace(/\s/g, '').length) {
    const last = lines[maxLines - 1] ?? ''
    lines[maxLines - 1] = last.slice(0, Math.max(1, last.length - 1)) + '…'
  }
  return lines
}
/** 把多行字放进一个框：自动找字号和行数，返回行和字号 */
export function fitBlock(g: Ctx, text: string, b: Box, maxSize: number, weight: number | string, family: string, maxLines = 4): { lines: string[]; size: number } {
  let fs = Math.min(maxSize, b.h)
  for (let i = 0; i < 14; i += 1) {
    setFont(g, fs, weight, family)
    const room = Math.max(1, Math.min(maxLines, Math.floor(b.h / (fs * 1.28))))
    const lines = wrapText(g, text, b.w, room)
    const fits = lines.length * fs * 1.28 <= b.h + fs * 0.1 && !lines.some((l) => g.measureText(l).width > b.w * 1.01) && !lines[lines.length - 1]?.endsWith('…')
    if (fits || fs < 10) return { lines, size: fs }
    fs *= 0.88
  }
  setFont(g, fs, weight, family)
  return { lines: wrapText(g, text, b.w, maxLines), size: fs }
}
/** 去掉 **重点** 标记 */
export const plain = (s: string): string => s.replace(/\*\*/g, '')

// ── 装饰小件 ────────────────────────────────────────────────────────────
/** 重点词两侧的发散短线（参考图里金色横幅两边那几道） */
export function burst(g: Ctx, b: Box, p: number, color: string, t: number, n = 3): void {
  g.save()
  g.fillStyle = color
  const pulse = 0.5 + 0.5 * Math.sin(t * 4)
  const L = p * (2 + Math.round(pulse * 2))
  for (const side of [-1, 1]) {
    const cx = side < 0 ? b.x - p * 3 : b.x + b.w + p * 3
    for (let i = 0; i < n; i += 1) {
      const a = (-0.6 + (i / Math.max(1, n - 1)) * 1.2) * (side < 0 ? -1 : 1)
      const dy = Math.sin(a) * b.h * 0.6
      const y = b.y + b.h / 2 + (i - (n - 1) / 2) * b.h * 0.34
      for (let k = 0; k < L / p; k += 1) g.fillRect(snap(cx + side * k * p, p), snap(y + (dy / L) * k * p * 0.4, p), p, p)
    }
  }
  g.restore()
}
/** 四角星（闪光） */
export function sparkle(g: Ctx, x: number, y: number, p: number, color: string, size = 2): void {
  g.save()
  g.fillStyle = color
  for (let i = -size; i <= size; i += 1) {
    g.fillRect(snap(x + i * p, p), snap(y, p), p, p)
    g.fillRect(snap(x, p), snap(y + i * p, p), p, p)
  }
  g.restore()
}
/** 像素小箭头（向右），w 格宽 */
export function pxArrow(g: Ctx, x: number, y: number, p: number, color: string, len = 4): void {
  g.save()
  g.fillStyle = color
  g.fillRect(snap(x, p), snap(y - p / 2, p), len * p, p)
  for (let i = 1; i <= 2; i += 1) {
    g.fillRect(snap(x + (len - i) * p, p), snap(y - p / 2 - i * p, p), p, p)
    g.fillRect(snap(x + (len - i) * p, p), snap(y - p / 2 + i * p, p), p, p)
  }
  g.restore()
}

/** 颜色混合 / 加深 */
export function mix(a: string, b: string, k: number): string {
  const pa = parse(a),
    pb = parse(b)
  const c = pa.map((v, i) => Math.round(lerp(v, pb[i] ?? v, clamp01(k))))
  return `rgb(${c[0]},${c[1]},${c[2]})`
}
export const shade = (c: string, k: number): string => (k < 0 ? mix(c, '#000000', -k) : mix(c, '#FFFFFF', k))
function parse(c: string): number[] {
  const m = /^#?([0-9a-f]{6})$/i.exec(c.trim())
  if (m) {
    const n = parseInt(m[1]!, 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  }
  const r = /rgba?\(([^)]+)\)/.exec(c)
  if (r) return r[1]!.split(',').map((x) => Number(x.trim())).slice(0, 3)
  return [128, 128, 128]
}
export function alpha(c: string, a: number): string {
  const v = parse(c)
  return `rgba(${v[0]},${v[1]},${v[2]},${clamp01(a)})`
}
