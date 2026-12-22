/**
 * 讲解板白板风的小件：便签（透明胶 / 卷角便利贴 / 按钉 / 交叉和纸胶 / 撕口 / 左下卷角 / 长尾夹 / 混搭）、手绘圈、手绘方框、
 * 波浪线、弯箭头、手写打勾打叉、圆章 / 方章、橡皮擦、出场方式。都在设计像素里画。
 */
import { clamp01, fillRR } from './fxCleanKit'
import { eBack, eInOut, jit, ramp, rnd, setFace, type C, type White } from './fxBoardTheme'

const PINS = ['#D9483B', '#2E66C9', '#2F8F5B', '#E3A21A', '#7B4FC4']
const MIX: Record<string, string[]> = {
  cork: ['pin', 'pin', 'clip', 'sticky'],
  kraft: ['masking', 'torn', 'fold', 'masking'],
  other: ['tape', 'sticky', 'fold', 'clip', 'torn', 'masking']
}
export function noteKindOf(w: White, seed: string, kind?: string): string {
  const k = kind || w.note
  if (k !== 'mix') return k
  const pool = MIX[w.surface] ?? MIX.other!
  return pool[Math.floor(rnd(w.seed + '|nk|' + seed) * pool.length)]!
}
function shade(hex: string, k: number): string {
  if (!hex.startsWith('#')) return hex
  const n = parseInt(hex.slice(1), 16)
  const f = (v: number): number => Math.max(0, Math.min(255, Math.round(v * k)))
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`
}
/** 透明胶：白色半透明的一条，两端剪成锯齿 */
export function tape(c: C, x: number, y: number, len = 110, rot = -0.07, color = 'rgba(255,255,255,0.58)'): void {
  const h = 34
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  c.shadowColor = 'rgba(0,0,0,0.08)'
  c.shadowBlur = 3
  c.shadowOffsetY = 1
  c.fillStyle = color
  c.beginPath()
  const n = 5
  c.moveTo(-len / 2, -h / 2)
  c.lineTo(len / 2, -h / 2)
  for (let i = 1; i <= n; i++) c.lineTo(len / 2 + (i % 2 ? -7 : 0), -h / 2 + (h * i) / n)
  c.lineTo(-len / 2, h / 2)
  for (let i = n - 1; i >= 0; i--) c.lineTo(-len / 2 + (i % 2 ? 7 : 0), -h / 2 + (h * i) / n)
  c.closePath()
  c.fill()
  c.shadowColor = 'transparent'
  c.strokeStyle = 'rgba(255,255,255,0.75)'
  c.lineWidth = 1.5
  c.beginPath()
  c.moveTo(-len / 2 + 8, -h / 2 + 5)
  c.lineTo(len / 2 - 8, -h / 2 + 5)
  c.stroke()
  c.restore()
}
/** 按钉：扁圆头 + 一圈边 + 偏右下的小阴影 */
function pin(c: C, x: number, y: number, seed: string): void {
  const col = PINS[Math.floor(rnd('pin' + seed) * PINS.length)]!
  c.save()
  c.fillStyle = 'rgba(30,20,10,0.22)'
  c.beginPath()
  c.ellipse(x + 6, y + 7, 15, 11, 0.4, 0, Math.PI * 2)
  c.fill()
  c.beginPath()
  c.arc(x, y, 15, 0, Math.PI * 2)
  c.fillStyle = shade(col, 0.72)
  c.fill()
  c.beginPath()
  c.arc(x, y - 1.5, 11, 0, Math.PI * 2)
  c.fillStyle = col
  c.fill()
  c.beginPath()
  c.arc(x - 4, y - 5, 3.2, 0, Math.PI * 2)
  c.fillStyle = 'rgba(255,255,255,0.7)'
  c.fill()
  c.restore()
}
/** 和纸胶带：一条带斜纹的米色胶带 */
function washi(c: C, x: number, y: number, rot: number, len = 120): void {
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  c.fillStyle = 'rgba(240,228,198,0.92)'
  c.fillRect(-len / 2, -14, len, 28)
  c.save()
  c.beginPath()
  c.rect(-len / 2, -14, len, 28)
  c.clip()
  c.strokeStyle = 'rgba(200,120,90,0.35)'
  c.lineWidth = 4
  for (let i = -len / 2 - 28; i < len / 2 + 28; i += 16) {
    c.beginPath()
    c.moveTo(i, 14)
    c.lineTo(i + 20, -14)
    c.stroke()
  }
  c.restore()
  c.restore()
}
/** 长尾夹：黑色夹身（梯形）+ 两根银色把手 */
export function binderClip(c: C, x: number, y: number, size = 90, body = '#22252B'): void {
  const w = size,
    h = size * 0.42
  c.save()
  c.translate(x, y)
  c.lineCap = 'round'
  c.strokeStyle = '#A9B0BA'
  c.lineWidth = size * 0.055
  c.beginPath()
  c.moveTo(-w * 0.3, -h * 0.35)
  c.lineTo(-w * 0.22, -h * 1.5)
  c.lineTo(w * 0.22, -h * 1.5)
  c.lineTo(w * 0.3, -h * 0.35)
  c.stroke()
  c.shadowColor = 'rgba(0,0,0,0.28)'
  c.shadowBlur = 5
  c.shadowOffsetY = 3
  c.fillStyle = body
  c.beginPath()
  c.moveTo(-w / 2, h * 0.55)
  c.lineTo(-w * 0.4, -h * 0.45)
  c.lineTo(w * 0.4, -h * 0.45)
  c.lineTo(w / 2, h * 0.55)
  c.closePath()
  c.fill()
  c.shadowColor = 'transparent'
  c.fillStyle = 'rgba(255,255,255,0.18)'
  c.fillRect(-w * 0.38, -h * 0.3, w * 0.76, h * 0.12)
  c.restore()
}
/**
 * 一张便签（左上角在 x, y，横版 4:3 最好看）。不画字。
 * 款式：tape 透明胶、sticky 右下卷角、pin 按钉、masking 交叉和纸胶、clip 长尾夹、fold 左下卷角、torn 顶边撕口。黑白配色时加一圈墨色细边。
 */
export function noteShape(c: C, w: White, x: number, y: number, ww: number, hh: number, color: string, seed: string, kind?: string, attach = true): void {
  const k = noteKindOf(w, seed, kind)
  const F = Math.min(56, hh * 0.3)
  const path = (): void => {
    c.beginPath()
    if (k === 'torn') {
      const n = Math.max(10, Math.round(ww / 12))
      c.moveTo(x, y + hh)
      c.lineTo(x, y + 8)
      for (let i = 0; i <= n; i++) c.lineTo(x + (ww * i) / n, y + (i % 2 ? 2 : 10) + rnd('torn' + seed + i) * 6)
      c.lineTo(x + ww, y + hh)
    } else if (k === 'fold') {
      c.moveTo(x, y)
      c.lineTo(x + ww, y)
      c.lineTo(x + ww, y + hh)
      c.lineTo(x + F, y + hh)
      c.quadraticCurveTo(x + F * 0.2, y + hh - F * 0.2, x, y + hh - F)
    } else if (k === 'sticky') {
      c.moveTo(x, y)
      c.lineTo(x + ww, y)
      c.lineTo(x + ww, y + hh - F)
      c.quadraticCurveTo(x + ww - F * 0.15, y + hh - F * 0.15, x + ww - F, y + hh)
      c.lineTo(x, y + hh)
    } else c.roundRect(x, y, ww, hh, 6)
    c.closePath()
  }
  c.save()
  c.shadowColor = 'rgba(50,40,25,0.22)'
  c.shadowBlur = 10
  c.shadowOffsetX = 3
  c.shadowOffsetY = 7
  c.fillStyle = color
  path()
  c.fill()
  c.restore()
  if (k === 'sticky' || k === 'fold') {
    // 卷起来的角：一块深一点的三角 + 一点阴影
    const right = k === 'sticky'
    const ax = right ? x + ww : x,
      ay = y + hh
    const dx = right ? -1 : 1
    c.save()
    c.shadowColor = 'rgba(40,30,15,0.25)'
    c.shadowBlur = 6
    c.shadowOffsetX = dx * -3
    c.shadowOffsetY = -2
    c.fillStyle = shade(color, 0.84)
    c.beginPath()
    c.moveTo(ax, ay - F)
    c.quadraticCurveTo(ax + dx * F * 0.55, ay - F * 0.55, ax + dx * F, ay)
    c.lineTo(ax + dx * F * 0.78, ay - F * 0.78)
    c.closePath()
    c.fill()
    c.restore()
  }
  if (k === 'torn') {
    // 撕口下面一道白色纤维边
    c.strokeStyle = 'rgba(255,255,255,0.6)'
    c.lineWidth = 3
    c.beginPath()
    c.moveTo(x + 4, y + 16)
    c.lineTo(x + ww - 4, y + 16)
    c.stroke()
  }
  if (w.palette === 'mono') {
    c.save()
    c.strokeStyle = w.ink
    c.lineWidth = 2
    path()
    c.stroke()
    c.restore()
  }
  if (!attach) return
  const rot = jit(w, 'note' + seed, 2.5) * (Math.PI / 180)
  if (k === 'tape') tape(c, x + ww / 2, y + 2, Math.min(150, ww * 0.42), -rot * 1.2 - 0.03)
  else if (k === 'pin') pin(c, x + ww / 2 + jit(w, 'pinx' + seed, ww * 0.08), y + 20, seed)
  else if (k === 'masking') {
    washi(c, x + ww / 2, y + 4, -0.32, Math.min(150, ww * 0.45))
    washi(c, x + ww / 2, y + 4, 0.32, Math.min(150, ww * 0.45))
  } else if (k === 'clip') binderClip(c, x + ww / 2, y + 6, Math.min(96, ww * 0.26))
}
/** 手绘方框：四条边各有一点抖，起笔略过头（p 0→1 一笔画完） */
export function handRect(c: C, x: number, y: number, ww: number, hh: number, p: number, color: string, width = 4, seed = 'r'): void {
  const j = (k: string): number => (rnd(seed + k) - 0.5) * 6
  const pts: Array<[number, number]> = [
    [x - 6 + j('a'), y + j('b')],
    [x + ww + j('c'), y + j('d')],
    [x + ww + j('e'), y + hh + j('f')],
    [x + j('g'), y + hh + j('h')],
    [x + j('i'), y - 4 + j('k')]
  ]
  inkPath(c, pts, p, color, width)
}
/**
 * 出场方式（风格包 motion）：p 是带回弹的进度，绕 (cx, cy) 变换，返回透明度。
 * pop 先压扁再弹回；slide 从下往上滑入；drop 从上方带一点旋转落下（旋转方向按 seed 定）。
 */
export function whiteEnter(c: C, w: White, p: number, key: string, cx: number, cy: number): number {
  const op = Math.min(1, Math.max(0, p) * 1.8)
  if (w.motion === 'slide') c.translate(0, (1 - p) * 180)
  else if (w.motion === 'drop') {
    const dir = rnd(w.seed + 'dir' + key) < 0.5 ? -1 : 1
    c.translate(0, (1 - p) * -220)
    c.translate(cx, cy)
    c.rotate(((1 - p) * 9 * dir * Math.PI) / 180)
    c.translate(-cx, -cy)
  } else {
    const q = Math.max(0, p)
    const sy = 0.35 + 0.65 * q,
      sx = 1.22 - 0.22 * Math.min(1, q)
    c.translate(cx, cy)
    c.scale(sx, sy)
    c.translate(-cx, -cy)
  }
  return op
}
export const spr = (t: number, at: number, d = 0.5): number => ramp(t, at, d, eBack)

/** 手绘圈：起笔略过头，椭圆不闭合得太整齐 */
export function handCircle(c: C, cx: number, cy: number, rx: number, ry: number, p: number, color: string, width = 7, seed = 'c'): void {
  const q = eInOut(p)
  if (q <= 0) return
  const a0 = -2.2 + rnd(seed + 'a') * 0.5
  const sweep = Math.PI * 2 * 1.08 * q
  c.save()
  c.beginPath()
  for (let i = 0; i <= 48; i++) {
    const a = a0 + (sweep * i) / 48
    const wob = 1 + 0.04 * Math.sin(a * 3 + rnd(seed) * 6) + 0.03 * (i / 48)
    const x = cx + Math.cos(a) * rx * wob
    const y = cy + Math.sin(a) * ry * wob
    i ? c.lineTo(x, y) : c.moveTo(x, y)
  }
  c.strokeStyle = color
  c.lineWidth = width
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.stroke()
  c.restore()
}
/** 画一段折线（按进度从头画到尾） */
export function inkPath(c: C, pts: Array<[number, number]>, p: number, color: string, width: number): void {
  const q = clamp01(p)
  if (q <= 0 || pts.length < 2) return
  let total = 0
  const seg = pts.slice(1).map((b, i) => {
    const a = pts[i]!
    const d = Math.hypot(b[0] - a[0], b[1] - a[1])
    total += d
    return d
  })
  let left = total * q
  c.save()
  c.beginPath()
  c.moveTo(pts[0]![0], pts[0]![1])
  for (let i = 0; i < seg.length && left > 0; i++) {
    const a = pts[i]!,
      b = pts[i + 1]!,
      k = Math.min(1, left / Math.max(1e-6, seg[i]!))
    c.lineTo(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k)
    left -= seg[i]!
  }
  c.strokeStyle = color
  c.lineWidth = width
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.stroke()
  c.restore()
}
export function wavy(c: C, x: number, y: number, w: number, p: number, color: string, width = 6, amp = 9, period = 46): void {
  const pts: Array<[number, number]> = []
  for (let i = 0; i <= 60; i++) pts.push([x + (w * i) / 60, y + Math.sin(((w * i) / 60 / period) * Math.PI * 2) * amp])
  inkPath(c, pts, eInOut(p), color, width)
}
export function curveArrow(c: C, x1: number, y1: number, x2: number, y2: number, bend: number, p: number, color: string, width = 6): void {
  const mx = (x1 + x2) / 2 - (y2 - y1) * bend,
    my = (y1 + y2) / 2 + (x2 - x1) * bend
  const pts: Array<[number, number]> = []
  for (let i = 0; i <= 30; i++) {
    const s = i / 30
    pts.push([(1 - s) ** 2 * x1 + 2 * (1 - s) * s * mx + s * s * x2, (1 - s) ** 2 * y1 + 2 * (1 - s) * s * my + s * s * y2])
  }
  const q = eInOut(p)
  inkPath(c, pts, Math.min(1, q / 0.85), color, width)
  if (q > 0.85) {
    const a = Math.atan2(y2 - my, x2 - mx)
    const L = width * 4
    const h = (q - 0.85) / 0.15
    inkPath(c, [[x2 - Math.cos(a - 0.5) * L, y2 - Math.sin(a - 0.5) * L], [x2, y2], [x2 - Math.cos(a + 0.5) * L, y2 - Math.sin(a + 0.5) * L]], h, color, width)
  }
}
export function handTick(c: C, x: number, y: number, size: number, p: number, color: string, width = 9): void {
  inkPath(c, [[x - size * 0.45, y], [x - size * 0.12, y + size * 0.32], [x + size * 0.5, y - size * 0.4]], eInOut(p), color, width)
}
export function handX(c: C, x: number, y: number, size: number, p: number, color: string, width = 10): void {
  const r = size * 0.4
  inkPath(c, [[x - r, y - r], [x + r, y + r]], eInOut(p * 2), color, width)
  inkPath(c, [[x + r, y - r], [x - r, y + r]], eInOut(p * 2 - 1), color, width)
}
/** 圆章（盖下去：放大落定 + 一点歪） */
export function stampRound(c: C, w: White, x: number, y: number, r: number, text: string, p: number, color: string): void {
  if (p <= 0) return
  const s = 1.6 - 0.6 * eBack(Math.min(1, p * 1.4))
  c.save()
  c.globalAlpha *= Math.min(1, p * 3) * 0.92
  c.translate(x, y)
  c.rotate(-0.2 + jit(w, 'stamp' + text, 0.1))
  c.scale(s, s)
  c.strokeStyle = color
  c.lineWidth = 5
  c.beginPath()
  c.arc(0, 0, r, 0, Math.PI * 2)
  c.stroke()
  c.lineWidth = 2
  c.beginPath()
  c.arc(0, 0, r - 8, 0, Math.PI * 2)
  c.stroke()
  setFace(c, w.titleFont, r * 0.62)
  c.fillStyle = color
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(text, 0, 2, r * 1.6)
  c.restore()
}
export function stampRect(c: C, w: White, x: number, y: number, text: string, size: number, p: number, color: string): void {
  if (p <= 0) return
  const s = 1.6 - 0.6 * eBack(Math.min(1, p * 1.4))
  setFace(c, w.titleFont, size * 0.6)
  const tw = c.measureText(text).width + size * 0.6
  c.save()
  c.globalAlpha *= Math.min(1, p * 3) * 0.92
  c.translate(x, y)
  c.rotate(-0.17 + jit(w, 'rs' + text, 0.06))
  c.scale(s, s)
  c.strokeStyle = color
  c.lineWidth = 4
  c.strokeRect(-tw / 2, -size * 0.45, tw, size * 0.9)
  c.fillStyle = color
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(text, 0, 2)
  c.restore()
}
/** 橡皮擦：把一块擦回纸色（p 0→1），橡皮从左往右走 */
export function eraseBlock(c: C, paper: string, x: number, y: number, ww: number, hh: number, p: number): void {
  const q = eInOut(p)
  if (q <= 0) return
  fillRR(c, { x: x - 6, y: y - 6, w: (ww + 12) * q, h: hh + 12 }, 6, paper)
  if (q < 1) {
    const ex = x + ww * q
    c.save()
    c.translate(ex, y + hh / 2)
    c.rotate(-0.35)
    fillRR(c, { x: -26, y: -40, w: 52, h: 80 }, 8, '#F4A7B1')
    fillRR(c, { x: -26, y: 14, w: 52, h: 26 }, 6, '#5577AA')
    c.restore()
  }
}
/** 手画的划掉线：略斜、两头细一点 */
export function strikeLineHand(c: C, x: number, y: number, ww: number, p: number, color: string, width = 8): void {
  const pts: Array<[number, number]> = []
  for (let i = 0; i <= 12; i++) pts.push([x + (ww * i) / 12, y + 6 - (12 * i) / 12 + Math.sin(i * 1.7) * 1.5])
  inkPath(c, pts, eInOut(p), color, width)
}
/** 荧光笔一道（略歪） */
export function hlBand(c: C, x: number, y: number, ww: number, hh: number, p: number, color: string, rot = -0.026): void {
  const q = eInOut(p)
  if (q <= 0) return
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  fillRR(c, { x: -4, y: -hh / 2, w: (ww + 8) * q, h: hh }, hh * 0.2, color)
  c.restore()
}
