/**
 * 题材动效 · 拍摄（sh-）：摄影 / 摄像教程、器材测评、拍摄花絮、调色讲解常用的专业包装。
 * 取景器 HUD、曝光三要素、光圈叶片、构图辅助、场记板、直方图、对焦追踪、灯位图、示波器……
 * 每个都是独立设计，参数名避开外层通用控制（见 kit RESERVED_PARAM_KEYS）。
 */
import type { MotionAssetDef } from '../motion'
import {
  E,
  HALO,
  P,
  TAU,
  arcText,
  bell,
  brackets,
  circle,
  clamp,
  dot,
  fillRR,
  fract,
  glass,
  glow,
  hash,
  lerp,
  lin,
  line,
  measure,
  mixColor,
  motion,
  ngon,
  noShadow,
  pill,
  polyline,
  radial,
  rgba,
  shade,
  shadow,
  shakeAt,
  strokeRR,
  text,
  zone,
  type C,
  type Pt,
  type TO
} from './kit'

const INK = '#0A0C10'
const REC = '#FF3B30'
const AFG = '#3DFF8A'
const AMBER = '#FFB547'
const PHI = 1.6180339887

const pad2 = (v: number): string => String(Math.floor(Math.max(0, v))).padStart(2, '0')

/** 「01:12:08」起跑的时码（时:分:秒:帧） */
function tcode(raw: string, t: number, fps = 25): string {
  const p = raw.split(/[:：]/).map((s) => Number(s) || 0)
  const base = (p[0] ?? 0) * 3600 + (p[1] ?? 0) * 60 + (p[2] ?? 0)
  const fr = Math.floor(t * fps)
  const sec = base + Math.floor(fr / fps)
  return `${pad2(sec / 3600)}:${pad2((sec % 3600) / 60)}:${pad2(sec % 60)}:${pad2(fr % fps)}`
}

/** 压在画面上的等宽 HUD 字 */
function mono(c: C, s: string, x: number, y: number, size: number, o: Partial<TO> = {}): number {
  return text(c, s, x, y, { size, weight: 700, fam: 'mono', color: '#FFFFFF', shadow: HALO, blur: size * 0.35, ...o })
}

/** 电池图标（x,y 左中） */
function battery(c: C, x: number, y: number, s: number, pct: number, col: string): void {
  const bw = s * 1.9
  const bh = s * 0.95
  strokeRR(c, x, y - bh / 2, bw, bh, bh * 0.2, col, Math.max(1, s * 0.12))
  fillRR(c, x + bw, y - bh * 0.22, s * 0.16, bh * 0.44, s * 0.05, col)
  const f = clamp(pct)
  fillRR(c, x + s * 0.16, y - bh / 2 + s * 0.16, (bw - s * 0.32) * f, bh - s * 0.32, bh * 0.1, f < 0.2 ? REC : col)
}

/** 带棘爪感的步进：整数位停一下再跳到下一格 */
const detent = (v: number): number => Math.floor(v) + E.io4(fract(v))

// ── A：取景器 / 曝光 / 光圈 / 构图 / 场记板 / 直方图 / 对焦 ─────────────────

const APS = ['1.4', '2', '2.8', '4', '5.6', '8', '11', '16', '22']
const SSS = ['1/2000', '1/1000', '1/500', '1/250', '1/125', '1/60', '1/30', '1/15']
const ISOS = ['100', '200', '400', '800', '1600', '3200', '6400', '12800']

function idxOf(list: string[], raw: string, fb: number): number {
  const s = raw.trim().replace(/^f\s*\/?\s*/i, '')
  const i = list.indexOf(s)
  return i >= 0 ? i : fb
}

/** 机械拨盘：滚花外圈 + 刻度数字跟着转，顶上红色指针 */
function dial(c: C, cx: number, cy: number, r: number, list: string[], sel: number, acc: string, a: number): void {
  const step = 0.52
  const rot = -sel * step
  c.save()
  c.globalAlpha *= a
  shadow(c, 'rgba(0,0,0,0.55)', r * 0.25, r * 0.06)
  dot(c, cx, cy, r, radial(c, cx - r * 0.35, cy - r * 0.4, 0, r * 1.2, ['#4A505B', '#22262D', '#0D0F13']))
  noShadow(c)
  // 滚花
  c.beginPath()
  const nk = 84
  for (let i = 0; i < nk; i++) {
    const an = rot + (i / nk) * TAU
    c.moveTo(cx + Math.cos(an) * r * 0.9, cy + Math.sin(an) * r * 0.9)
    c.lineTo(cx + Math.cos(an) * r * 0.995, cy + Math.sin(an) * r * 0.995)
  }
  c.strokeStyle = 'rgba(255,255,255,0.22)'
  c.lineWidth = Math.max(1, r * 0.018)
  c.stroke()
  c.strokeStyle = 'rgba(255,255,255,0.35)'
  c.lineWidth = Math.max(1, r * 0.012)
  circle(c, cx, cy, r * 0.88)
  c.stroke()
  dot(c, cx, cy, r * 0.86, radial(c, cx, cy - r * 0.3, 0, r, ['#1E2229', '#0B0D11']))
  // 刻度点 + 数字
  c.beginPath()
  for (let i = 0; i < list.length; i++) {
    const an = -Math.PI / 2 + (i - sel) * step
    c.moveTo(cx + Math.cos(an) * r * 0.8 + r * 0.025, cy + Math.sin(an) * r * 0.8)
    c.arc(cx + Math.cos(an) * r * 0.8, cy + Math.sin(an) * r * 0.8, r * 0.025, 0, TAU)
  }
  c.fillStyle = 'rgba(255,255,255,0.6)'
  c.fill()
  for (let i = 0; i < list.length; i++) {
    const d = i - sel
    if (Math.abs(d) > 3.6) continue
    const an = -Math.PI / 2 + d * step
    const near = clamp(1 - Math.abs(d))
    const fa = clamp(1 - Math.abs(d) / 3.8)
    text(c, list[i], cx + Math.cos(an) * r * 0.58, cy + Math.sin(an) * r * 0.58, {
      size: r * (0.15 + near * 0.05),
      weight: near > 0.5 ? 800 : 600,
      fam: 'cond',
      color: near > 0.5 ? '#FFFFFF' : 'rgba(225,230,240,0.75)',
      a: fa
    })
  }
  dot(c, cx, cy + r * 0.12, r * 0.1, radial(c, cx - r * 0.03, cy + r * 0.09, 0, r * 0.1, ['#5A606B', '#15181D']))
  // 指针
  c.beginPath()
  c.moveTo(cx, cy - r * 0.92)
  c.lineTo(cx - r * 0.07, cy - r * 1.08)
  c.lineTo(cx + r * 0.07, cy - r * 1.08)
  c.closePath()
  c.fillStyle = acc
  c.fill()
  c.restore()
}

/** 光圈叶片（n 片）：外圈暗色叶片 + 中间开口多边形 + 每条边延长成叶片缝 */
function iris(c: C, cx: number, cy: number, R: number, ro: number, rot: number, n: number): void {
  dot(c, cx, cy, R, radial(c, cx - R * 0.3, cy - R * 0.4, 0, R * 1.1, ['#3A3F48', '#1A1D23', '#0B0C0F']))
  const vs: Pt[] = []
  for (let i = 0; i < n; i++) {
    const an = rot + (i / n) * TAU
    vs.push([cx + Math.cos(an) * ro, cy + Math.sin(an) * ro])
  }
  // 开口里：镀膜玻璃的深蓝反光
  c.save()
  c.beginPath()
  vs.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.closePath()
  c.fillStyle = radial(c, cx - ro * 0.25, cy - ro * 0.3, 0, ro * 1.1, ['#9FC6FF', '#2C5A9A', '#0A1B33', '#020409'])
  c.fill()
  c.clip()
  c.globalCompositeOperation = 'lighter'
  c.lineWidth = Math.max(1, R * 0.02)
  c.strokeStyle = 'rgba(160,90,255,0.35)'
  c.beginPath()
  c.arc(cx + ro * 0.15, cy + ro * 0.1, ro * 0.62, -2.6, -1.1)
  c.stroke()
  c.strokeStyle = 'rgba(80,255,180,0.28)'
  c.beginPath()
  c.arc(cx - ro * 0.1, cy + ro * 0.05, ro * 0.38, 0.4, 1.6)
  c.stroke()
  c.restore()
  // 叶片缝
  c.beginPath()
  for (let i = 0; i < n; i++) {
    const [x0, y0] = vs[i]
    const [x1, y1] = vs[(i + 1) % n]
    const dx = x1 - x0
    const dy = y1 - y0
    const dl = Math.hypot(dx, dy) || 1
    const ux = dx / dl
    const uy = dy / dl
    // 解 |P + s·d| = R（P 相对圆心）
    const px = x1 - cx
    const py = y1 - cy
    const b = px * ux + py * uy
    const s = -b + Math.sqrt(Math.max(0, b * b - (px * px + py * py - R * R)))
    c.moveTo(x0, y0)
    c.lineTo(x1 + ux * s, y1 + uy * s)
  }
  c.strokeStyle = 'rgba(150,158,172,0.55)'
  c.lineWidth = Math.max(1, R * 0.012)
  c.stroke()
}

/** 场记板的斜条纹木条 */
function clapStick(c: C, x: number, y: number, w: number, h: number, phase: number): void {
  c.save()
  c.beginPath()
  c.rect(x, y, w, h)
  c.clip()
  c.fillStyle = '#F4F4F2'
  c.fillRect(x, y, w, h)
  c.beginPath()
  const gap = h * 1.5
  for (let gx = x - h * 2 + phase * gap; gx < x + w + h; gx += gap * 2) {
    c.moveTo(gx, y + h)
    c.lineTo(gx + h * 0.9, y)
    c.lineTo(gx + h * 0.9 + gap, y)
    c.lineTo(gx + gap, y + h)
    c.closePath()
  }
  c.fillStyle = '#111214'
  c.fill()
  c.restore()
  strokeRR(c, x, y, w, h, h * 0.08, 'rgba(0,0,0,0.6)', Math.max(1, h * 0.04))
}

/** 直方图一个通道：几团高斯叠起来 + 一点纹理 */
function histo(mode: string, ch: number, i: number, n: number, t: number): number {
  const x = i / (n - 1)
  const sh = (ch - 1) * 0.06
  const peaks: Array<[number, number, number]> =
    mode === 'low'
      ? [[0.12, 0.08, 1], [0.32, 0.1, 0.55], [0.6, 0.12, 0.18]]
      : mode === 'high'
        ? [[0.62, 0.12, 0.45], [0.84, 0.08, 1], [0.99, 0.03, 0.55]]
        : [[0.28, 0.1, 0.75], [0.55, 0.13, 1], [0.8, 0.09, 0.45]]
  let v = 0
  for (const [mu, sg, a] of peaks) v += a * Math.exp(-Math.pow((x - mu - sh) / sg, 2) / 2)
  v *= 0.82 + 0.18 * hash(i, ch + 3)
  v += 0.025 * Math.sin(t * 2.2 + i * 0.35 + ch)
  return clamp(v, 0, 1.15)
}

const SHOOT_A: MotionAssetDef[] = [
  motion({
    id: 'sh-viewfinder',
    name: '取景器 HUD',
    cat: 'shoot',
    sec: 7,
    build: 1.6,
    note: '专业摄影机取景器界面：四角取景框收进来、淡淡的三分格，左上红点 REC 闪烁、正中时码逐帧滚动、右上电池和存储卡剩余时间；左下两路音频电平跳动，底部一条深色参数条依次亮起快门 / 光圈 / ISO / 白平衡；画面中心对焦框从白变绿合焦，水平仪从歪着慢慢回正到 0.0°。开拍提示、vlog 开场、器材教程用',
    params: [
      P.text('cam', '机位', 'A CAM'),
      P.text('tc', '起始时码', '01:12:08'),
      P.text('fmt', '规格', '4K 25P · S-LOG3'),
      P.text('ss', '快门', '1/50'),
      P.text('fs', '光圈', 'F2.8'),
      P.text('iso', 'ISO', '800'),
      P.text('wb', '白平衡', '5600K'),
      P.accent(REC)
    ],
    draw(m) {
      const { c, u, h } = m
      const z = zone(m)
      const acc = m.col('accent', REC)
      const k = m.k(0, 0.6, E.out3)
      if (k <= 0) return
      const top = m.P ? h * 0.125 : h * 0.07
      const bot = m.P ? h * 0.79 : h * 0.93
      const L = z.L
      const R = z.R
      // 三分格
      c.save()
      c.globalAlpha = m.A * 0.25 * k
      c.beginPath()
      for (const f of [1 / 3, 2 / 3]) {
        const gx = L + (R - L) * f
        c.moveTo(gx, top)
        c.lineTo(gx, bot)
        const gy = top + (bot - top) * f
        c.moveTo(L, gy)
        c.lineTo(R, gy)
      }
      c.strokeStyle = '#FFFFFF'
      c.lineWidth = Math.max(1, u * 0.12)
      c.stroke()
      c.restore()
      const pad = (1 - k) * u * 6
      shadow(c, HALO, u * 1.2)
      brackets(c, L - pad, top - pad, R - L + pad * 2, bot - top + pad * 2, u * 7, '#FFFFFF', Math.max(1.5, u * 0.42), k)
      noShadow(c)
      const fs = m.P ? u * 3.5 : u * 2.8
      const ty = top + fs * 1.7
      const on = fract(m.t * 1.1) < 0.6
      if (on) glow(c, L + fs * 1.3, ty, fs * 1.5, acc, 0.45)
      dot(c, L + fs * 1.3, ty, fs * 0.42, on ? acc : rgba(acc, 0.25))
      mono(c, 'REC', L + fs * 2.1, ty, fs, { align: 'left', a: k, weight: 800 })
      mono(c, tcode(m.s('tc', '01:12:08'), m.t), (L + R) / 2, ty, fs * 1.1, { a: k })
      const pct = 0.82 - m.t * 0.004
      const bx = R - fs * 5.6
      c.save()
      c.globalAlpha = m.A * k
      shadow(c, HALO, u)
      battery(c, bx, ty, fs * 0.8, pct, '#FFFFFF')
      noShadow(c)
      c.restore()
      mono(c, `${Math.round(pct * 100)}%`, R - fs * 0.6, ty, fs * 0.82, { align: 'right', a: k })
      // 第二行：机位 / 规格 / 卡
      const ty2 = ty + fs * 2
      const kc = m.k(0.3, 0.5)
      pill(c, m.s('cam'), L + fs * 0.6, ty2, { size: fs * 0.72, bg: rgba(acc, 0.9), color: '#FFFFFF', weight: 800, fam: 'mono', a: kc, r: fs * 0.25 })
      mono(c, m.s('fmt'), (L + R) / 2, ty2, fs * 0.72, { a: kc, color: 'rgba(255,255,255,0.85)' })
      const left = Math.max(0, 5050 - m.t)
      mono(c, `SD ${Math.floor(left / 3600)}:${pad2((left % 3600) / 60)}:${pad2(left % 60)}`, R - fs * 0.6, ty2, fs * 0.72, { align: 'right', a: kc, color: 'rgba(255,255,255,0.85)' })
      // 中心：对焦框 + 水平仪
      const cx = (L + R) / 2
      const cy = (top + bot) / 2
      const locked = m.T > 1.3
      const ka = m.k(0.5, 0.8, E.out3)
      const bs = u * (locked ? 9 : 9 + (1 - ka) * 6)
      shadow(c, HALO, u)
      brackets(c, cx - bs, cy - bs * 0.75, bs * 2, bs * 1.5, bs * 0.35, locked ? AFG : '#FFFFFF', Math.max(1.5, u * 0.35), ka)
      noShadow(c)
      if (locked) {
        const kb = m.k(1.3, 0.4)
        if (kb < 1) {
          c.strokeStyle = rgba(AFG, 1 - kb)
          c.lineWidth = Math.max(1, u * 0.3)
          c.strokeRect(cx - bs * (1 + kb * 0.4), cy - bs * 0.75 * (1 + kb * 0.4), bs * 2 * (1 + kb * 0.4), bs * 1.5 * (1 + kb * 0.4))
        }
      }
      const tilt = 0.06 * (1 - m.k(0.6, 1.6, E.outBack)) + Math.sin(m.t * 3) * 0.002 * (1 - m.k(0.6, 1.6))
      const lv = Math.abs(tilt) < 0.004
      const lc = lv ? AFG : '#FFFFFF'
      c.save()
      c.translate(cx, cy)
      c.rotate(tilt)
      shadow(c, HALO, u)
      const lx = m.P ? u * 26 : u * 30
      line(c, -lx, 0, -bs * 1.35, 0, lc, Math.max(1.5, u * 0.3))
      line(c, bs * 1.35, 0, lx, 0, lc, Math.max(1.5, u * 0.3))
      noShadow(c)
      c.restore()
      mono(c, `${(tilt * 57.3).toFixed(1)}°`, cx + lx + fs * 0.4, cy, fs * 0.7, { align: 'left', a: ka, color: lc })
      // 音频电平
      const ab = bot - fs * 4.6
      const segs = 18
      const aw = (R - L) * (m.P ? 0.5 : 0.3)
      const sw = aw / segs
      for (let ch = 0; ch < 2; ch++) {
        const y = ab - fs * (1.15 - ch * 0.75)
        mono(c, `CH${ch + 1}`, L + fs * 0.4, y, fs * 0.5, { align: 'left', a: k, weight: 800 })
        const lvl = clamp(0.5 + 0.22 * Math.sin(m.t * 6.1 + ch * 1.7) + 0.3 * (hash(Math.floor(m.t * 14) + ch * 31, 3) - 0.5)) * k
        for (let i = 0; i < segs; i++) {
          const f = i / segs
          const col = f > 0.86 ? '#FF453A' : f > 0.7 ? '#FFD60A' : '#30D158'
          fillRR(c, L + fs * 2.3 + i * sw, y - fs * 0.22, sw * 0.72, fs * 0.44, fs * 0.08, f < lvl ? col : 'rgba(255,255,255,0.16)')
        }
      }
      // 参数条
      const items: Array<[string, string]> = [
        ['SHUTTER', m.s('ss')],
        ['IRIS', m.s('fs')],
        ['ISO', m.s('iso')],
        ['WB', m.s('wb')]
      ]
      const sh = fs * 2.7
      const sy = bot - sh - fs * 0.7
      const kb = m.k(0.4, 0.5)
      if (kb > 0) {
        c.save()
        c.globalAlpha = m.A * kb
        glass(c, L + fs * 0.4, sy, R - L - fs * 0.8, sh, fs * 0.4, { a: 0.72, tint: INK })
        c.restore()
        const cw = (R - L - fs * 0.8) / items.length
        items.forEach(([lab, val], i) => {
          const ki = m.k(0.55 + i * 0.12, 0.45)
          const ix = L + fs * 0.4 + cw * (i + 0.5)
          text(c, lab, ix, sy + sh * 0.3, { size: fs * 0.48, weight: 700, fam: 'mono', color: rgba(AMBER, 0.9), a: ki, ls: fs * 0.05 })
          text(c, val, ix, sy + sh * 0.66, { size: fs * 0.95, weight: 800, fam: 'mono', color: '#FFFFFF', a: ki, maxW: cw * 0.9 })
          if (i) line(c, L + fs * 0.4 + cw * i, sy + sh * 0.2, L + fs * 0.4 + cw * i, sy + sh * 0.8, 'rgba(255,255,255,0.14)', 1)
        })
      }
    }
  }),

  motion({
    id: 'sh-exposure-dials',
    name: '曝光三要素拨盘',
    cat: 'shoot',
    sec: 7,
    build: 2.6,
    note: '三只金属质感的相机拨盘（滚花外圈、刻度数字跟着转、顶上红色指针），光圈 / 快门 / ISO 一格一格「咔哒」拨到设定值，每格停顿一下再跳；下面一条测光表刻度 -3 ~ +3，指针滑到曝光补偿值。摄影入门、曝光讲解、参数分享用',
    params: [
      P.text('title', '标题', '曝光三要素'),
      P.text('fs', '光圈', '2.8'),
      P.text('ss', '快门', '1/125'),
      P.text('iso', 'ISO', '400'),
      P.num('ev', '曝光补偿', 0, -3, 3, 0.3, 'EV'),
      P.accent(REC)
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', REC)
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      // 竖屏三只拨盘竖着排（拨盘在左、读数在右），横屏一字排开
      const r = m.P ? Math.min(z.W * 0.17, h * 0.058) : Math.min(z.W / 8.5, h * 0.16)
      const cy = h * 0.47
      const gap = m.P ? r * 2.4 : r * 2.75
      const cx = w / 2
      const pw = m.P ? z.W : gap * 2 + r * 2.6
      const ph = m.P ? r * 8.75 : r * 4.6
      const py = m.P ? h * 0.2 : cy - r * 1.75
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, cx - pw / 2, py, pw, ph, r * 0.25, { a: 0.78, tint: '#0F1218' })
      c.restore()
      const ts = m.P ? r * 0.42 : r * 0.3
      text(c, m.s('title'), cx, py - ts * 1.1, { size: ts, weight: 900, color: '#FFFFFF', a: kIn, shadow: HALO, blur: u, ls: ts * 0.1, maxW: z.W })
      const sets: Array<[string, string, string[], number, string]> = [
        ['光圈', 'APERTURE', APS, idxOf(APS, m.s('fs'), 2), 'f/'],
        ['快门', 'SHUTTER', SSS, idxOf(SSS, m.s('ss'), 4), ''],
        ['感光度', 'ISO', ISOS, idxOf(ISOS, m.s('iso'), 2), 'ISO ']
      ]
      sets.forEach(([zh, en, list, tgt, pre], i) => {
        const x = m.P ? z.L + r * 1.55 : cx + (i - 1) * gap
        const y = m.P ? py + r * 1.35 + i * gap : cy
        const kd = m.k(0.2 + i * 0.15, 0.5, E.out3)
        if (kd <= 0) return
        const from = Math.max(0, Math.min(list.length - 1, tgt + (i % 2 ? 3 : -3)))
        // 一格一格拨：每格 0.36 秒，格内先停后跳
        const steps = Math.abs(tgt - from)
        const done = steps ? Math.min(steps, detent(Math.max(0, (m.T - 0.6 - i * 0.3) / 0.36))) / steps : 1
        const sel = lerp(from, tgt, done)
        dial(c, x, y, r * (0.9 + 0.1 * kd), list, sel, acc, kd)
        const cur = list[Math.round(clamp(sel, 0, list.length - 1))]
        if (m.P) {
          const vx = x + r * 1.45
          text(c, `${zh} ${en}`, vx, y - r * 0.42, { size: r * 0.2, weight: 700, color: rgba(acc, 0.95), a: kd, ls: r * 0.02, align: 'left' })
          text(c, `${pre}${cur}`, vx, y + r * 0.12, { size: r * 0.58, weight: 800, fam: 'num', color: '#FFFFFF', a: kd, align: 'left', maxW: z.R - vx - r * 0.3 })
        } else {
          text(c, `${pre}${cur}`, x, y + r * 1.38, { size: r * 0.26, weight: 800, fam: 'num', color: '#FFFFFF', a: kd, maxW: gap * 0.9 })
          text(c, `${zh} ${en}`, x, y + r * 1.72, { size: r * 0.14, weight: 700, color: 'rgba(255,255,255,0.6)', a: kd, ls: r * 0.02 })
        }
      })
      // 测光表
      const ky = m.P ? py + r * 8.1 : cy + r * 2.25
      const sw = pw * 0.78
      const sx = cx - sw / 2
      const km = m.k(1.2, 0.6)
      if (km > 0) {
        // 竖屏拨盘小一些，测光表的字按 1.35 倍放大
        const q = m.P ? r * 1.35 : r
        c.save()
        c.globalAlpha = m.A * km
        c.beginPath()
        for (let i = -9; i <= 9; i++) {
          const x = sx + ((i + 9) / 18) * sw
          const big = i % 3 === 0
          c.moveTo(x, ky)
          c.lineTo(x, ky - q * (big ? 0.16 : 0.08))
        }
        c.strokeStyle = 'rgba(255,255,255,0.75)'
        c.lineWidth = Math.max(1, u * 0.18)
        c.stroke()
        for (let i = -3; i <= 3; i++) text(c, i > 0 ? `+${i}` : String(i), sx + ((i + 3) / 6) * sw, ky + q * 0.17, { size: q * 0.12, weight: 700, fam: 'num', color: i === 0 ? '#FFFFFF' : 'rgba(255,255,255,0.6)' })
        const ev = clamp(m.n('ev', 0), -3, 3)
        const ke = m.k(1.4, 1.2, E.outBack)
        const evNow = lerp(-2.6, ev, ke)
        const nx = sx + ((evNow + 3) / 6) * sw
        c.beginPath()
        c.moveTo(nx, ky - q * 0.2)
        c.lineTo(nx - q * 0.07, ky - q * 0.34)
        c.lineTo(nx + q * 0.07, ky - q * 0.34)
        c.closePath()
        c.fillStyle = acc
        c.fill()
        fillRR(c, sx + sw / 2 - q * 0.012, ky - q * 0.2, q * 0.024, q * 0.2, 0, '#FFFFFF')
        text(c, `EV ${evNow >= 0 ? '+' : ''}${evNow.toFixed(1)}`, nx, ky - q * 0.48, { size: q * 0.14, weight: 800, fam: 'num', color: acc })
        c.restore()
      }
    }
  }),

  motion({
    id: 'sh-aperture-iris',
    name: '光圈叶片',
    cat: 'shoot',
    sec: 7,
    build: 3.6,
    note: '镜头正视图：金属镜筒上一圈弧形刻字，里面八片光圈叶片从 f/1.4 一档一档收小（叶片边缘会转着收拢，开口里是镀膜玻璃的蓝紫反光）；旁边大号 f 值跟着跳档，一条景深条从「浅 · 背景虚化」走向「深 · 全清晰」，下面三颗背景光斑跟着变小、变成多边形。光圈原理、景深讲解、镜头评测用',
    params: [
      P.pick('stop', '收到', '8', APS.slice(1).map((s) => [s, `f/${s}`] as [string, string])),
      P.text('lens', '镜头刻字', '50mm 1:1.4 · ASPH'),
      P.num('blades', '叶片数', 8, 5, 11, 1, '片'),
      P.accent(AMBER)
    ],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', AMBER)
      const kIn = m.k(0, 0.7, E.out3)
      if (kIn <= 0) return
      const R = m.P ? w * 0.3 : h * 0.3
      const cx = m.P ? w / 2 : w * 0.37
      const cy = m.P ? h * 0.35 : h * 0.5
      const n = Math.round(clamp(m.n('blades', 8), 5, 11))
      const tgt = Math.max(1, idxOf(APS, m.s('stop', '8'), 5))
      const fi = Math.min(tgt, detent(Math.max(0, (m.T - 0.8) / 0.4)))
      const f = 1.4 * Math.pow(Math.SQRT2, fi)
      const ro = R * 0.84 * Math.pow(1.4 / f, 0.62)
      const rot = (1 - ro / (R * 0.84)) * 0.9 - Math.PI / 2
      c.save()
      c.globalAlpha = m.A * kIn
      c.translate(cx, cy)
      c.scale(0.85 + 0.15 * kIn, 0.85 + 0.15 * kIn)
      c.translate(-cx, -cy)
      // 镜筒
      shadow(c, 'rgba(0,0,0,0.6)', R * 0.2, R * 0.05)
      dot(c, cx, cy, R * 1.3, lin(c, cx - R, cy - R, cx + R, cy + R, ['#2C3038', '#121418', '#24272E']))
      noShadow(c)
      c.strokeStyle = 'rgba(255,255,255,0.18)'
      c.lineWidth = Math.max(1, R * 0.01)
      circle(c, cx, cy, R * 1.27)
      c.stroke()
      circle(c, cx, cy, R * 1.04)
      c.stroke()
      arcText(c, m.s('lens'), cx, cy, R * 1.15, -Math.PI * 0.86, -Math.PI * 0.14, { size: R * 0.085, weight: 700, fam: 'en', color: 'rgba(235,238,245,0.85)', ls: R * 0.012 })
      c.beginPath()
      for (let i = 0; i < 60; i++) {
        const an = Math.PI * 0.12 + (i / 59) * Math.PI * 0.76
        const r0 = R * (i % 5 ? 1.08 : 1.06)
        c.moveTo(cx + Math.cos(an) * r0, cy + Math.sin(an) * r0)
        c.lineTo(cx + Math.cos(an) * R * 1.12, cy + Math.sin(an) * R * 1.12)
      }
      c.strokeStyle = 'rgba(255,255,255,0.32)'
      c.stroke()
      dot(c, cx, cy - R * 1.19, R * 0.025, acc)
      iris(c, cx, cy, R, ro, rot, n)
      c.restore()
      // 信息
      const lab = APS[Math.round(fi)]
      const ix = m.P ? w / 2 : w * 0.785
      const iy = m.P ? cy + R * 1.62 : h * 0.34
      const ki = m.k(0.4, 0.6)
      const big = m.P ? u * 13 : u * 12
      const bw = m.P ? w * 0.7 : w * 0.27
      const by = iy + big * 1.05
      const bx = ix - bw / 2
      const kd = fi / 7
      c.save()
      c.globalAlpha = m.A * ki
      glass(c, bx - u * 2.5, iy - big * 0.72, bw + u * 5, by + u * 12.4 - (iy - big * 0.72), u * 1.8, { a: 0.72, tint: INK })
      c.restore()
      text(c, `f/${lab}`, ix, iy, { size: big, weight: 800, fam: 'num', color: '#FFFFFF', a: ki, shadow: HALO, blur: u * 1.5 })
      text(c, 'APERTURE · 光圈值', ix, iy + big * 0.62, { size: big * 0.17, weight: 700, color: rgba(acc, 0.95), a: ki, ls: big * 0.02 })
      c.save()
      c.globalAlpha = m.A * ki
      fillRR(c, bx, by, bw, u * 1, u * 0.5, 'rgba(255,255,255,0.15)')
      fillRR(c, bx, by, bw * clamp(0.08 + kd * 0.92), u * 1, u * 0.5, lin(c, bx, 0, bx + bw, 0, [shade(acc, 0.2), acc]))
      dot(c, bx + bw * clamp(0.08 + kd * 0.92), by + u * 0.5, u * 1, '#FFFFFF')
      c.restore()
      text(c, '浅 · 背景虚化', bx, by + u * 2.6, { size: u * 1.9, weight: 700, color: 'rgba(255,255,255,0.75)', align: 'left', a: ki })
      text(c, '深 · 全清晰', bx + bw, by + u * 2.6, { size: u * 1.9, weight: 700, color: 'rgba(255,255,255,0.75)', align: 'right', a: ki })
      // 背景光斑
      const bk = u * (0.9 + 3.6 * Math.pow(1.4 / f, 0.55))
      const sides = f > 2.2 ? n : 48
      c.save()
      c.globalAlpha = m.A * ki
      c.globalCompositeOperation = 'lighter'
        ;[0.2, 0.5, 0.8].forEach((fx, i) => {
          const px = bx + bw * fx
          const py = by + u * 8
          const col = ['#FFB547', '#FF7A59', '#FFE08A'][i]
          ngon(c, px, py, bk, sides, rot)
          c.fillStyle = radial(c, px, py, 0, bk, [rgba(col, 0.25), rgba(col, 0.45), rgba(col, 0.8)])
          c.fill()
        })
      c.restore()
    }
  }),

  motion({
    id: 'sh-thirds-grid',
    name: '三分法构图',
    cat: 'shoot',
    sec: 6,
    build: 2.6,
    note: '构图辅助：四条三分线从中心向两边划开，四个交点亮起脉冲小圈；一个瞄准标从画面正中沿虚线滑到指定的三分交点「吸附」上去，交点放大变成强调色并弹出说明卡；可选把下三分线标成「地平线」。构图教学、拍摄技巧、照片点评用',
    params: [
      P.text('title', '标题', '三分法构图'),
      P.text('text', '说明', '主体放在交点上，画面更有呼吸感'),
      P.pick('spot', '吸附交点', 'tr', [['tl', '左上'], ['tr', '右上'], ['bl', '左下'], ['br', '右下']]),
      P.flag('horizon', '标出地平线', true),
      P.accent(AMBER)
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', AMBER)
      const top = m.P ? h * 0.13 : 0
      const bot = m.P ? h * 0.79 : h
      const L = 0
      const R = w
      const gx = [L + (R - L) / 3, L + ((R - L) * 2) / 3]
      const gy = [top + (bot - top) / 3, top + ((bot - top) * 2) / 3]
      const kl = m.k(0, 0.9, E.io3)
      if (kl <= 0) return
      const lw = Math.max(1.5, u * 0.3)
      shadow(c, 'rgba(0,0,0,0.5)', u * 0.8)
      const midY = (top + bot) / 2
      for (const x of gx) line(c, x, midY - ((bot - top) / 2) * kl, x, midY + ((bot - top) / 2) * kl, 'rgba(255,255,255,0.8)', lw)
      for (const y of gy) line(c, w / 2 - (w / 2) * kl, y, w / 2 + (w / 2) * kl, y, 'rgba(255,255,255,0.8)', lw)
      noShadow(c)
      const spot = m.s('spot', 'tr')
      const si = spot === 'tl' ? 0 : spot === 'tr' ? 1 : spot === 'bl' ? 2 : 3
      const pts: Pt[] = [
        [gx[0], gy[0]],
        [gx[1], gy[0]],
        [gx[0], gy[1]],
        [gx[1], gy[1]]
      ]
      const kp = m.k(0.7, 0.5, E.outBack)
      pts.forEach(([x, y], i) => {
        if (kp <= 0) return
        const hit = i === si && m.T > 2.1
        const pr = u * (hit ? 1.4 : 1) * kp
        const ph = fract(m.t * 0.8 + i * 0.25)
        c.strokeStyle = rgba(hit ? acc : '#FFFFFF', (1 - ph) * 0.7)
        c.lineWidth = Math.max(1, u * 0.22)
        circle(c, x, y, pr + ph * u * 3)
        c.stroke()
        dot(c, x, y, pr, hit ? acc : '#FFFFFF')
      })
      // 瞄准标滑过去
      const [tx, ty] = pts[si]
      const km = m.k(1.2, 0.9, E.io3)
      const mx = lerp(w / 2, tx, km)
      const my = lerp(midY, ty, km)
      if (m.T > 1.0) {
        if (km > 0 && km < 1) {
          c.save()
          c.setLineDash([u * 0.8, u * 0.8])
          line(c, w / 2, midY, mx, my, rgba(acc, 0.8), Math.max(1, u * 0.2))
          c.restore()
        }
        const snap = m.k(2.1, 0.35, E.outBack)
        const rr2 = u * (4.2 - snap * 1.2)
        shadow(c, 'rgba(0,0,0,0.5)', u)
        c.strokeStyle = m.T > 2.1 ? acc : '#FFFFFF'
        c.lineWidth = Math.max(1.5, u * 0.35)
        circle(c, mx, my, rr2)
        c.stroke()
        for (let i = 0; i < 4; i++) {
          const an = (i * Math.PI) / 2
          line(c, mx + Math.cos(an) * rr2 * 0.55, my + Math.sin(an) * rr2 * 0.55, mx + Math.cos(an) * rr2 * 1.35, my + Math.sin(an) * rr2 * 1.35, m.T > 2.1 ? acc : '#FFFFFF', Math.max(1.5, u * 0.35))
        }
        noShadow(c)
      }
      // 说明卡
      const kc = m.k(2.3, 0.5, E.out3)
      if (kc > 0) {
        const fs = m.P ? u * 3.2 : u * 2.6
        const s = m.s('text')
        const cw = Math.min(z.W * 0.62, measure(c, s, { size: fs, weight: 700 }) + fs * 2)
        const right = tx < w / 2
        const cx0 = right ? tx + u * 6 : tx - u * 6 - cw
        const cy0 = ty + (ty < midY ? u * 4 : -u * 4 - fs * 2.4)
        c.save()
        c.globalAlpha = m.A * kc
        glass(c, cx0, cy0, cw, fs * 2.4, fs * 0.5, { a: 0.82, tint: INK, edge: rgba(acc, 0.6) })
        fillRR(c, right ? cx0 : cx0 + cw - fs * 0.25, cy0 + fs * 0.5, fs * 0.25, fs * 1.4, fs * 0.12, acc)
        c.restore()
        text(c, s, cx0 + cw / 2, cy0 + fs * 1.22, { size: fs, weight: 700, color: '#FFFFFF', a: kc, maxW: cw - fs * 1.4 })
      }
      if (m.b('horizon', true)) {
        const kh = m.k(1.6, 0.6)
        if (kh > 0) {
          line(c, 0, gy[1], w * kh, gy[1], acc, Math.max(2, u * 0.45))
          pill(c, '地平线', z.L, gy[1] + u * 3, { size: u * 2.1, bg: rgba(INK, 0.75), color: acc, weight: 800, a: kh })
        }
      }
      const tsz = m.P ? u * 4.6 : u * 3.6
      const kt = m.k(0.2, 0.6)
      text(c, m.s('title'), w / 2, m.P ? h * 0.17 : h * 0.1, { size: tsz, weight: 900, color: '#FFFFFF', a: kt, shadow: HALO, blur: u * 1.5, ls: tsz * 0.12 })
      text(c, 'RULE OF THIRDS', w / 2, (m.P ? h * 0.17 : h * 0.1) + tsz * 0.95, { size: tsz * 0.36, weight: 700, fam: 'en', color: rgba(acc, 0.95), a: kt, ls: tsz * 0.12, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'sh-golden-spiral',
    name: '黄金螺旋',
    cat: 'shoot',
    sec: 7,
    build: 3.4,
    note: '黄金比例构图：一个 1:1.618 的金色细框里，斐波那契方格一块一块切出来（每块标上比例数字），然后一条金色螺旋从最大的方格一路卷进去，收在焦点上一颗脉冲亮点；角标「φ 1.618」数字滚动出来。竖屏自动转 90°。构图讲解、摄影作品拆解、设计美学用',
    params: [P.text('title', '标题', '黄金螺旋构图'), P.pick('flip', '螺旋方向', 'normal', [['normal', '收在右下'], ['mirror', '收在左下']]), P.accent('#E9C27A')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#E9C27A')
      const kIn = m.k(0, 0.6)
      if (kIn <= 0) return
      // 横屏坐标系里的尺寸（竖屏时旋转 90°）
      const RW = m.P ? Math.min(h * 0.58, z.W * PHI) : Math.min(z.W, h * 0.7 * PHI)
      const RH = RW / PHI
      const cx = w / 2
      const cy = m.P ? h * 0.48 : h * 0.55
      const mir = m.s('flip', 'normal') === 'mirror'
      const gold = lin(c, -RW / 2, -RH / 2, RW / 2, RH / 2, ['#FFF1C9', acc, shade(acc, -0.25), acc])
      c.save()
      c.translate(cx, cy)
      if (m.P) c.rotate(Math.PI / 2)
      if (mir) c.scale(-1, 1)
      shadow(c, 'rgba(0,0,0,0.55)', u * 1.2)
      c.globalAlpha = m.A * kIn
      c.strokeStyle = gold
      c.lineWidth = Math.max(1.5, u * 0.3)
      c.strokeRect(-RW / 2, -RH / 2, RW, RH)
      // 斐波那契方格
      let x = -RW / 2
      let y = -RH / 2
      let rw = RW
      let rh = RH
      const arcs: Pt[] = []
      const squares: Array<[number, number, number]> = []
      for (let i = 0; i < 9; i++) {
        const d = i % 4
        let sx = x
        let sy = y
        let s = 0
        let ax = 0
        let ay = 0
        let a0 = 0
        if (d === 0) {
          s = rh
          ax = x + s
          ay = y + s
          a0 = Math.PI
          x += s
          rw -= s
        } else if (d === 1) {
          s = rw
          ax = x
          ay = y + s
          a0 = Math.PI * 1.5
          y += s
          rh -= s
        } else if (d === 2) {
          s = rh
          sx = x + rw - s
          ax = sx
          ay = y
          a0 = 0
          rw -= s
        } else {
          s = rw
          sy = y + rh - s
          ax = x + s
          ay = sy
          a0 = Math.PI * 0.5
          rh -= s
        }
        squares.push([sx, sy, s])
        for (let j = 0; j <= 16; j++) {
          const an = a0 + (j / 16) * (Math.PI / 2)
          if (i && j === 0) continue
          arcs.push([ax + Math.cos(an) * s, ay + Math.sin(an) * s])
        }
      }
      c.lineWidth = Math.max(1, u * 0.16)
      squares.forEach(([sx, sy, s], i) => {
        const kq = m.k(0.4 + i * 0.16, 0.35)
        if (kq <= 0) return
        c.globalAlpha = m.A * kq * 0.75
        c.strokeStyle = rgba(acc, 0.85)
        c.strokeRect(sx, sy, s, s)
      })
      noShadow(c)
      c.globalAlpha = m.A
      const ks = m.k(1.6, 1.5, E.io2)
      shadow(c, 'rgba(0,0,0,0.6)', u * 1.2)
      const tip = polyline(c, arcs, ks, gold, Math.max(2, u * 0.55))
      noShadow(c)
      if (ks > 0) glow(c, tip[0], tip[1], u * 4, acc, 0.6)
      c.restore()
      // 方格里的比例数字（屏幕坐标里画，字不跟着转）
      const fib = [34, 21, 13, 8, 5, 3]
      const toScreen = (px: number, py: number): Pt => {
        const qx = mir ? -px : px
        return m.P ? [cx - py, cy + qx] : [cx + qx, cy + py]
      }
      squares.slice(0, 6).forEach(([sx, sy, s], i) => {
        const kq = m.k(0.55 + i * 0.16, 0.35)
        if (kq <= 0) return
        const [px, py] = toScreen(sx + s / 2, sy + s / 2)
        text(c, String(fib[i]), px, py, { size: Math.max(u * 1.6, s * 0.16), weight: 300, fam: 'num', color: rgba(acc, 0.7), a: kq, shadow: HALO, blur: u })
      })
      if (ks >= 1) {
        const [px, py] = toScreen(arcs[arcs.length - 1][0], arcs[arcs.length - 1][1])
        const ph = fract(m.t * 0.7)
        c.strokeStyle = rgba('#FFFFFF', 1 - ph)
        c.lineWidth = Math.max(1, u * 0.25)
        circle(c, px, py, u * (1 + ph * 4))
        c.stroke()
        dot(c, px, py, u * 0.9, '#FFFFFF')
      }
      const kt = m.k(0.3, 0.6)
      const ts = m.P ? u * 4.4 : u * 3.4
      const ty = m.P ? h * 0.15 : h * 0.08
      text(c, m.s('title'), w / 2, ty, { size: ts, weight: 900, color: '#FFFFFF', a: kt, shadow: HALO, blur: u * 1.5, ls: ts * 0.1 })
      const kphi = m.k(1.2, 1.4, E.out3)
      pill(c, `φ ${(1 + 0.618 * kphi).toFixed(3)}`, w / 2, ty + ts * 1.2, { size: ts * 0.45, bg: rgba(INK, 0.7), color: acc, fam: 'num', weight: 700, align: 'center', a: kt, stroke: rgba(acc, 0.5) })
    }
  }),

  motion({
    id: 'sh-clapper',
    name: '场记板',
    cat: 'shoot',
    sec: 6,
    build: 2,
    note: '电影场记板：黑板身带粉笔格子，从下面斜着滑进来摆正；上面黑白斜纹的拍板抬起、停一拍再「啪」地砸下（画面一震，接缝闪一道白光），板身上粉笔手写片名、卷号、场次、镜次、导演、摄影、日期。开机、拍摄花絮、片场 vlog、分镜开头用',
    params: [
      P.text('title', '片名', '城市漫游'),
      P.text('roll', '卷号', 'A007'),
      P.text('scene', '场次', '12A'),
      P.text('take', '镜次', '3'),
      P.text('director', '导演', '陈默'),
      P.text('dop', '摄影', '林夏'),
      P.text('date', '日期', '2026.10.01'),
      P.accent('#F4F4F2')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const chalk = m.col('accent', '#F4F4F2')
      const W = m.P ? z.W * 0.92 : Math.min(z.W * 0.6, h * 0.95)
      const sh = W * 0.11
      const bh = W * 0.6
      const ki = m.k(0, 0.7, E.outBack)
      if (ki <= 0) return
      const [sx, sy] = shakeAt(m.T, 1.42, u * 1.4, 0.4)
      const bx = w / 2 - W / 2 + sx
      const top = (m.P ? h * 0.3 : h * 0.5 - (bh + sh * 2) / 2 + sh) + (1 - ki) * h * 0.5 + sy
      c.save()
      c.translate(w / 2, top + bh / 2)
      c.rotate((1 - ki) * 0.25)
      c.translate(-w / 2, -(top + bh / 2))
      // 板身
      const by = top + sh
      shadow(c, 'rgba(0,0,0,0.55)', u * 3, u * 1)
      fillRR(c, bx, by, W, bh, [0, 0, W * 0.025, W * 0.025], lin(c, bx, by, bx + W, by + bh, ['#24272C', '#141619', '#1C1F23']))
      noShadow(c)
      // 粉笔格子
      const col = rgba(chalk, 0.75)
      const lw = Math.max(1.2, W * 0.004)
      const r1 = by + bh * 0.3
      const r2 = by + bh * 0.58
      const r3 = by + bh * 0.8
      c.beginPath()
      c.moveTo(bx + W * 0.03, r1)
      c.lineTo(bx + W * 0.97, r1)
      c.moveTo(bx + W * 0.03, r2)
      c.lineTo(bx + W * 0.97, r2)
      c.moveTo(bx + W * 0.03, r3)
      c.lineTo(bx + W * 0.97, r3)
      c.moveTo(bx + W / 3, r1)
      c.lineTo(bx + W / 3, r2)
      c.moveTo(bx + (W * 2) / 3, r1)
      c.lineTo(bx + (W * 2) / 3, r2)
      c.moveTo(bx + W / 2, r2)
      c.lineTo(bx + W / 2, r3)
      c.strokeStyle = col
      c.lineWidth = lw
      c.stroke()
      const lab = (s: string, x: number, y: number): void => {
        text(c, s, x, y, { size: W * 0.026, weight: 800, fam: 'en', color: rgba(chalk, 0.6), align: 'left', ls: W * 0.003 })
      }
      const val = (s: string, x: number, y: number, size: number, mw: number, ki2: number): void => {
        text(c, s, x, y, { size, weight: 400, fam: 'hand', color: chalk, a: ki2, maxW: mw })
      }
      const kv = (i: number): number => m.k(0.5 + i * 0.08, 0.4)
      lab('PROD.', bx + W * 0.04, by + bh * 0.06)
      val(m.s('title'), bx + W / 2, by + bh * 0.17, W * 0.085, W * 0.85, kv(0))
      lab('ROLL', bx + W * 0.04, r1 + bh * 0.05)
      lab('SCENE', bx + W / 3 + W * 0.02, r1 + bh * 0.05)
      lab('TAKE', bx + (W * 2) / 3 + W * 0.02, r1 + bh * 0.05)
      val(m.s('roll'), bx + W / 6, r1 + bh * 0.17, W * 0.075, W * 0.28, kv(1))
      val(m.s('scene'), bx + W / 2, r1 + bh * 0.17, W * 0.075, W * 0.28, kv(2))
      val(m.s('take'), bx + (W * 5) / 6, r1 + bh * 0.17, W * 0.075, W * 0.28, kv(3))
      lab('DIRECTOR', bx + W * 0.04, r2 + bh * 0.045)
      lab('CAMERA', bx + W / 2 + W * 0.02, r2 + bh * 0.045)
      val(m.s('director'), bx + W / 4, r2 + bh * 0.14, W * 0.055, W * 0.42, kv(4))
      val(m.s('dop'), bx + (W * 3) / 4, r2 + bh * 0.14, W * 0.055, W * 0.42, kv(5))
      lab('DATE', bx + W * 0.04, r3 + bh * 0.1)
      val(m.s('date'), bx + W * 0.36, r3 + bh * 0.1, W * 0.05, W * 0.4, kv(6))
      text(c, 'INT · DAY', bx + W * 0.8, r3 + bh * 0.1, { size: W * 0.035, weight: 800, fam: 'en', color: rgba(chalk, 0.7), ls: W * 0.004 })
      // 底条（固定）
      const hy = top
      clapStick(c, bx, hy, W, sh, 0)
      // 上拍板：抬起 → 停 → 砸下
      const open = m.k(0.55, 0.35, E.out3)
      const slam = m.T < 1.3 ? 0 : clamp((m.T - 1.3) / 0.12)
      const bounce = m.T > 1.42 ? Math.max(0, Math.sin((m.T - 1.42) * 22)) * Math.exp(-(m.T - 1.42) * 9) * 0.06 : 0
      const ang = -0.42 * open * (1 - E.in3(slam)) - bounce
      c.save()
      c.translate(bx, hy)
      c.rotate(ang)
      clapStick(c, 0, -sh * 1.02, W, sh, 0.5)
      c.restore()
      dot(c, bx + sh * 0.35, hy, sh * 0.22, '#9AA0A8')
      dot(c, bx + sh * 0.35, hy, sh * 0.1, '#3A3E44')
      c.restore()
      const kf = m.T > 1.42 ? 1 - clamp((m.T - 1.42) / 0.3) : 0
      if (kf > 0) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        glow(c, w / 2 + sx, top, W * 0.5, '#FFFFFF', 0.5 * kf)
        c.restore()
        line(c, bx, top, bx + W, top, rgba('#FFFFFF', kf), Math.max(2, u * 0.4))
      }
    }
  }),

  motion({
    id: 'sh-histogram',
    name: 'RGB 直方图',
    cat: 'shoot',
    sec: 6,
    build: 1.8,
    note: '相机 / 调色软件里的 RGB 直方图面板：红绿蓝三个通道的分布从底部长出来（叠在一起的地方用滤色混出白），上面一条亮度描边，左右两角是溢出警示三角（高调模式下右上角会亮红）；横轴分阴影 / 中间调 / 高光三段，底部一行曝光判断。曝光讲解、调色教程、参数复盘用',
    params: [
      P.pick('mode', '影调', 'normal', [['normal', '正常'], ['low', '低调'], ['high', '高调']]),
      P.text('title', '标题', 'HISTOGRAM'),
      P.text('note', '曝光判断', ''),
      P.accent(AMBER)
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', AMBER)
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const mode = m.s('mode', 'normal')
      const W = m.P ? z.W : Math.min(z.W * 0.6, u * 96)
      const H = W * 0.56
      const x0 = w / 2 - W / 2
      const y0 = (m.P ? h * 0.42 : h * 0.5) - H / 2 + (1 - kIn) * u * 4
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, x0, y0, W, H, W * 0.025, { a: 0.86, tint: '#0E1015' })
      c.restore()
      const fs = W * 0.034
      text(c, m.s('title'), x0 + W * 0.05, y0 + H * 0.09, { size: fs, weight: 800, fam: 'mono', color: '#FFFFFF', align: 'left', a: kIn, ls: fs * 0.1 })
        ;['R', 'G', 'B'].forEach((s, i) => {
          const tx = x0 + W * (0.78 + i * 0.065)
          fillRR(c, tx - fs * 0.8, y0 + H * 0.09 - fs * 0.7, fs * 1.6, fs * 1.4, fs * 0.3, rgba(['#FF4D4D', '#4DFF88', '#4D8DFF'][i], 0.22))
          text(c, s, tx, y0 + H * 0.09, { size: fs * 0.8, weight: 800, fam: 'mono', color: ['#FF7A7A', '#7AFFA5', '#7AA8FF'][i], a: kIn })
        })
      const gx = x0 + W * 0.05
      const gw = W * 0.9
      const gy = y0 + H * 0.18
      const gh = H * 0.6
      c.beginPath()
      for (let i = 1; i < 4; i++) {
        c.moveTo(gx + (gw * i) / 4, gy)
        c.lineTo(gx + (gw * i) / 4, gy + gh)
      }
      c.moveTo(gx, gy + gh)
      c.lineTo(gx + gw, gy + gh)
      c.strokeStyle = 'rgba(255,255,255,0.12)'
      c.lineWidth = 1
      c.stroke()
      const n = 72
      const kg = m.k(0.3, 1.1, E.out3)
      const cols = ['#FF4D4D', '#4DFF88', '#4D8DFF']
      const lum: number[] = new Array(n).fill(0)
      c.save()
      c.beginPath()
      c.rect(gx, gy, gw, gh)
      c.clip()
      c.globalCompositeOperation = 'screen'
      for (let ch = 0; ch < 3; ch++) {
        c.beginPath()
        c.moveTo(gx, gy + gh)
        for (let i = 0; i < n; i++) {
          const v = histo(mode, ch, i, n, m.t) * kg
          lum[i] += v / 3
          c.lineTo(gx + (gw * i) / (n - 1), gy + gh - v * gh * 0.86)
        }
        c.lineTo(gx + gw, gy + gh)
        c.closePath()
        c.fillStyle = rgba(cols[ch], 0.55)
        c.fill()
      }
      c.restore()
      const lp: Pt[] = lum.map((v, i) => [gx + (gw * i) / (n - 1), gy + gh - v * gh * 0.86])
      polyline(c, lp, 1, 'rgba(255,255,255,0.85)', Math.max(1, u * 0.18), true)
      // 溢出警示
      const clipL = lum[0] > 0.5
      const clipR = lum[n - 1] > 0.5
      const tri = (x: number, on: boolean, dir: number): void => {
        c.beginPath()
        c.moveTo(x, gy - fs * 0.15)
        c.lineTo(x + dir * fs * 0.9, gy - fs * 0.15)
        c.lineTo(x, gy + fs * 0.75)
        c.closePath()
        c.fillStyle = on && fract(m.t * 1.5) < 0.6 ? '#FF3B30' : 'rgba(255,255,255,0.18)'
        c.fill()
      }
      if (kg > 0.6) {
        tri(gx, clipL, 1)
        tri(gx + gw, clipR, -1)
      }
      const ly = gy + gh + H * 0.055
        ;['阴影', '中间调', '高光'].forEach((s, i) => text(c, s, gx + gw * (i === 0 ? 0.12 : i === 1 ? 0.5 : 0.88), ly, { size: fs * 0.8, weight: 700, color: 'rgba(255,255,255,0.6)', a: kIn }))
      const nt = m.s('note') || (mode === 'low' ? '低调 · 暗部堆积，注意死黑' : mode === 'high' ? '高调 · 高光即将溢出，减 0.7EV' : '曝光正常 · 阶调完整无溢出')
      const kn = m.k(1.2, 0.5)
      dot(c, gx + fs * 0.5, y0 + H * 0.93, fs * 0.3, mode === 'normal' ? AFG : acc)
      text(c, nt, gx + fs * 1.2, y0 + H * 0.93, { size: fs * 0.9, weight: 700, color: '#FFFFFF', align: 'left', a: kn, maxW: gw - fs * 1.4 })
    }
  }),

  motion({
    id: 'sh-af-track',
    name: '人眼对焦追踪',
    cat: 'shoot',
    sec: 7,
    build: 1.8,
    note: '相机 AF 追踪画面：先是几颗灰色候选框在画面里闪烁找主体，然后一个白色大框收紧锁定（「嘀」一圈绿色波纹），变成绿色追踪框跟着主体轻轻漂移、里面一个小眼部框；顶上「AF-C · 人眼识别」标签，底部一条对焦距离刻度尺跟着滑动显示实时距离。对焦讲解、相机评测、拍人像技巧用',
    params: [P.text('mode', '模式标签', 'AF-C · 人眼识别'), P.num('fx', '主体横向位置', 50, 20, 80, 1, '%'), P.num('fy', '主体纵向位置', 34, 15, 70, 1, '%'), P.accent(AFG)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', AFG)
      const kIn = m.k(0, 0.4)
      if (kIn <= 0) return
      const bxp = (w * m.n('fx', 50)) / 100
      const byp = (h * m.n('fy', 34)) / 100
      const subj = (t: number): Pt => [bxp + Math.sin(t * 0.7) * u * 3.5, byp + Math.sin(t * 1.1 + 0.6) * u * 1.8]
      const lockT = 1.1
      const bs = u * (m.P ? 15 : 13)
      // 搜索期候选框
      if (m.T < lockT + 0.2) {
        const fa = 1 - clamp((m.T - lockT) / 0.2)
        c.save()
        c.globalAlpha = m.A * fa * kIn
        shadow(c, HALO, u * 0.6)
        for (let i = 0; i < 6; i++) {
          const on = hash(Math.floor(m.T * 7) + i * 13, 2) > 0.45
          if (!on) continue
          const px = z.L + hash(i, 5) * z.W * 0.9
          const py = h * (m.P ? 0.2 : 0.15) + hash(i, 9) * h * 0.55
          const s = u * (3 + hash(i, 4) * 4)
          c.strokeStyle = 'rgba(255,255,255,0.55)'
          c.lineWidth = Math.max(1, u * 0.18)
          c.strokeRect(px - s, py - s, s * 2, s * 2)
        }
        noShadow(c)
        c.restore()
      }
      const [sx, sy] = subj(m.t - 0.12)
      const kl = m.k(0.4, lockT - 0.4, E.out3)
      const size = lerp(bs * 2.2, bs, kl)
      const locked = m.T >= lockT
      const col = locked ? acc : '#FFFFFF'
      const ax = lerp(w / 2, sx, kl)
      const ay = lerp(h * 0.45, sy, kl)
      shadow(c, 'rgba(0,0,0,0.6)', u)
      brackets(c, ax - size, ay - size * 1.15, size * 2, size * 2.3, size * 0.4, col, Math.max(2, u * 0.45), kIn)
      noShadow(c)
      if (locked) {
        const kr = clamp((m.T - lockT) / 0.5)
        if (kr < 1) {
          c.strokeStyle = rgba(acc, 1 - kr)
          c.lineWidth = Math.max(1.5, u * 0.35)
          c.strokeRect(ax - size * (1 + kr * 0.5), ay - size * 1.15 * (1 + kr * 0.5), size * 2 * (1 + kr * 0.5), size * 2.3 * (1 + kr * 0.5))
        }
        const ke = m.k(lockT + 0.15, 0.4, E.outBack)
        const es = size * 0.22 * ke
        const ex = ax - size * 0.32
        const ey = ay - size * 0.28
        shadow(c, 'rgba(0,0,0,0.6)', u * 0.6)
        c.strokeStyle = acc
        c.lineWidth = Math.max(1.5, u * 0.3)
        c.strokeRect(ex - es, ey - es * 0.75, es * 2, es * 1.5)
        noShadow(c)
        dot(c, ex, ey, es * 0.18, acc)
      }
      // 顶部标签
      const fs = m.P ? u * 3 : u * 2.4
      const ty = m.P ? h * 0.14 : h * 0.08
      pill(c, m.s('mode'), w / 2, ty, { size: fs, bg: rgba(INK, 0.78), color: locked ? acc : '#FFFFFF', weight: 800, align: 'center', stroke: rgba(locked ? acc : '#FFFFFF', 0.6), a: kIn })
      // 对焦距离尺
      const rw = m.P ? z.W : z.W * 0.56
      const ry = m.P ? h * 0.74 : h * 0.88
      const rx = w / 2 - rw / 2
      const dist = locked ? 1.8 + Math.sin(m.t * 0.7) * 0.15 : lerp(6, 1.8, kl)
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, rx, ry - fs * 1.3, rw, fs * 2.8, fs * 0.5, { a: 0.75, tint: INK })
      c.beginPath()
      c.rect(rx + fs * 0.5, ry - fs * 1.3, rw - fs, fs * 2.8)
      c.clip()
      // 对数刻度：0.5m–∞
      const pos = (d: number): number => Math.log(d) * rw * 0.42
      const off = w / 2 - pos(dist)
      c.beginPath()
      for (let i = 0; i < 60; i++) {
        const d = 0.4 * Math.pow(1.08, i)
        const x = off + pos(d)
        const big = i % 5 === 0
        c.moveTo(x, ry + fs * 0.9)
        c.lineTo(x, ry + fs * (big ? 0.2 : 0.55))
      }
      c.strokeStyle = 'rgba(255,255,255,0.6)'
      c.lineWidth = 1
      c.stroke()
      for (const d of [0.5, 0.7, 1, 1.5, 2, 3, 5, 10]) text(c, d >= 1 ? `${d}m` : `${d}`, off + pos(d), ry - fs * 0.35, { size: fs * 0.72, weight: 700, fam: 'num', color: 'rgba(255,255,255,0.75)' })
      c.restore()
      fillRR(c, w / 2 - u * 0.2, ry - fs * 1.1, u * 0.4, fs * 2.2, u * 0.2, col)
      pill(c, `${dist.toFixed(2)} m`, w / 2, ry - fs * 2.4, { size: fs * 0.8, bg: col, color: INK, fam: 'num', weight: 800, align: 'center', a: kIn })
    }
  })
]

// ── B：焦段 / 灯位 / 色温 / 景别 / 波形 / 矢量 / LUT / 曲线 ─────────────────

/** 俯视小相机（朝 ang 方向） */
function camTop(c: C, x: number, y: number, s: number, ang: number, col: string): void {
  c.save()
  c.translate(x, y)
  c.rotate(ang)
  fillRR(c, -s * 0.55, -s * 0.38, s * 0.8, s * 0.76, s * 0.1, col)
  fillRR(c, s * 0.25, -s * 0.24, s * 0.42, s * 0.48, s * 0.06, shade(col, -0.25))
  fillRR(c, -s * 0.4, -s * 0.5, s * 0.3, s * 0.14, s * 0.04, shade(col, -0.15))
  c.restore()
}

/** 俯视灯头 + 光束扇形（朝 ang） */
function lampTop(c: C, x: number, y: number, s: number, ang: number, col: string, beam: number, k: number, soft: boolean): void {
  if (k <= 0) return
  c.save()
  c.translate(x, y)
  c.rotate(ang)
  if (beam > 0) {
    const L = s * 6 * beam
    const spread = soft ? 0.5 : 0.3
    c.beginPath()
    c.moveTo(s * 0.4, -s * 0.35)
    c.lineTo(L, -L * spread)
    c.lineTo(L, L * spread)
    c.lineTo(s * 0.4, s * 0.35)
    c.closePath()
    c.fillStyle = lin(c, 0, 0, L, 0, [rgba(col, 0.7 * k), rgba(col, 0.18 * k), rgba(col, 0)])
    c.fill()
  }
  if (soft) {
    fillRR(c, -s * 0.2, -s * 0.7, s * 0.5, s * 1.4, s * 0.12, '#E9ECF2')
    fillRR(c, s * 0.22, -s * 0.66, s * 0.1, s * 1.32, s * 0.05, col)
  } else {
    c.beginPath()
    c.moveTo(-s * 0.35, -s * 0.25)
    c.lineTo(s * 0.35, -s * 0.45)
    c.lineTo(s * 0.35, s * 0.45)
    c.lineTo(-s * 0.35, s * 0.25)
    c.closePath()
    c.fillStyle = '#2B2F37'
    c.fill()
    fillRR(c, s * 0.3, -s * 0.42, s * 0.12, s * 0.84, s * 0.05, col)
  }
  c.restore()
}

/** 色温（开尔文）→ 近似 RGB（Tanner Helland 拟合） */
function kelvin(K: number): string {
  const t = clamp(K, 1000, 40000) / 100
  let r: number
  let g: number
  let b: number
  if (t <= 66) {
    r = 255
    g = 99.47 * Math.log(t) - 161.12
    b = t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04
  } else {
    r = 329.7 * Math.pow(t - 60, -0.1332)
    g = 288.12 * Math.pow(t - 60, -0.0755)
    b = 255
  }
  const f = (v: number): number => Math.round(clamp(v, 0, 255))
  return `rgb(${f(r)},${f(g)},${f(b)})`
}

/** 简笔人物半身剪影（cx 中线，top 头顶，H 从头顶到画面底的高度） */
function figure(c: C, cx: number, top: number, H: number, col: string): void {
  const hr = H * 0.075
  c.beginPath()
  c.ellipse(cx, top + hr * 1.1, hr * 0.85, hr * 1.1, 0, 0, TAU)
  c.fillStyle = col
  c.fill()
  c.beginPath()
  c.moveTo(cx - hr * 0.35, top + hr * 2)
  c.lineTo(cx + hr * 0.35, top + hr * 2)
  c.lineTo(cx + hr * 0.4, top + hr * 2.6)
  c.bezierCurveTo(cx + hr * 2.4, top + hr * 2.8, cx + hr * 2.7, top + hr * 3.4, cx + hr * 2.6, top + hr * 5)
  c.lineTo(cx + hr * 2.2, top + H * 0.55)
  c.lineTo(cx + hr * 1.6, top + H * 0.56)
  c.lineTo(cx + hr * 1.5, top + H)
  c.lineTo(cx - hr * 1.5, top + H)
  c.lineTo(cx - hr * 1.6, top + H * 0.56)
  c.lineTo(cx - hr * 2.2, top + H * 0.55)
  c.lineTo(cx - hr * 2.6, top + hr * 5)
  c.bezierCurveTo(cx - hr * 2.7, top + hr * 3.4, cx - hr * 2.4, top + hr * 2.8, cx - hr * 0.4, top + hr * 2.6)
  c.closePath()
  c.fill()
}

/** 示波器面板底：深色玻璃 + 细网格 + 左侧刻度 */
function scopePanel(c: C, x: number, y: number, w: number, h: number, u: number, a: number): void {
  c.save()
  c.globalAlpha *= a
  glass(c, x, y, w, h, u * 1.2, { a: 0.88, tint: '#07090C' })
  c.restore()
}

const SHOOT_B: MotionAssetDef[] = [
  motion({
    id: 'sh-focal-compare',
    name: '焦段视角对比',
    cat: 'shoot',
    sec: 8,
    build: 4,
    note: '同一机位不同焦段的视角对比：从 16mm 的最大取景框开始，24 / 35 / 50 / 85 / 135 / 200mm 的取景框一层层往里收（按真实视角比例），当前焦段的框是强调色并压暗框外画面，右侧一只变焦环刻度跟着转，大字显示焦段和对角视角度数，再标出「广角 · 标准 · 长焦」区间。镜头选择、焦段讲解、器材评测用',
    params: [P.text('list', '焦段（mm）', '16,24,35,50,85,135,200'), P.text('title', '标题', '焦段视角对比'), P.accent(AMBER)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', AMBER)
      const fl = m
        .s('list')
        .split(/[,，、\s/]+/)
        .map(Number)
        .filter((v) => v > 0)
        .slice(0, 8)
      const list = fl.length >= 2 ? fl : [16, 24, 35, 50, 85, 135, 200]
      const kIn = m.k(0, 0.5)
      if (kIn <= 0) return
      const fw = m.P ? z.W : Math.min(z.W * 0.7, h * 0.8 * 1.5)
      const fh = m.P ? fw / 1.5 : fw / 1.5
      const cx = m.P ? w / 2 : z.L + fw / 2
      const cy = m.P ? h * 0.4 : h * 0.53
      const per = 0.62
      const idx = clamp((m.T - 0.6) / per, 0, list.length - 1)
      const cur = Math.min(list.length - 1, Math.floor(detent(idx) + 1e-6))
      const curF = lerp(list[Math.floor(idx)], list[Math.min(list.length - 1, Math.floor(idx) + 1)], E.io4(fract(idx)))
      const sc = (f: number): number => list[0] / f
      // 压暗当前框外
      const s0 = sc(curF)
      c.save()
      c.globalAlpha = m.A * kIn * 0.55
      c.beginPath()
      c.rect(cx - fw / 2, cy - fh / 2, fw, fh)
      c.rect(cx - (fw * s0) / 2, cy - (fh * s0) / 2, fw * s0, fh * s0)
      c.fillStyle = '#000000'
      c.fill('evenodd')
      c.restore()
      list.forEach((f, i) => {
        const ki = m.k(0.2 + i * 0.12, 0.4)
        if (ki <= 0) return
        const s = sc(f)
        const bw = fw * s
        const bh = fh * s
        const on = i === cur
        const col = on ? acc : 'rgba(255,255,255,0.7)'
        shadow(c, 'rgba(0,0,0,0.5)', u * 0.6)
        strokeRR(c, cx - bw / 2, cy - bh / 2, bw, bh, 0, col, Math.max(1, u * (on ? 0.4 : 0.16)))
        noShadow(c)
        const ls = Math.max(u * 1.5, Math.min(u * 2.4, bh * 0.12))
        if (bw > u * 6) text(c, `${f}`, cx - bw / 2 + ls * 0.4, cy - bh / 2 + ls * 0.75, { size: ls, weight: on ? 800 : 600, fam: 'num', color: col, align: 'left', a: ki, shadow: HALO, blur: u * 0.6 })
      })
      // 读数
      const diag = (2 * Math.atan(43.27 / (2 * curF)) * 180) / Math.PI
      const ix = m.P ? w / 2 : z.L + fw + (z.R - z.L - fw) / 2
      const iy = m.P ? cy + fh / 2 + u * 13 : h * 0.4
      const big = m.P ? u * 12 : u * 9
      const panelW = m.P ? z.W : z.R - z.L - fw - u * 3
      const panelH = big * 3.1
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, ix - panelW / 2, iy - big * 0.95, panelW, panelH, u * 1.6, { a: 0.75, tint: INK })
      c.restore()
      text(c, `${Math.round(curF)}mm`, ix, iy, { size: big, weight: 800, fam: 'num', color: '#FFFFFF', a: kIn, maxW: panelW * 0.9 })
      text(c, `对角视角 ${diag.toFixed(1)}°`, ix, iy + big * 0.78, { size: big * 0.24, weight: 700, color: rgba(acc, 0.95), a: kIn })
      // 区间条
      const bx = ix - panelW * 0.4
      const bw2 = panelW * 0.8
      const by = iy + big * 1.4
      const lf = (f: number): number => clamp(Math.log(f / list[0]) / Math.log(list[list.length - 1] / list[0]))
      const zones: Array<[number, number, string, string]> = [
        [list[0], 35, '广角', '#4DA3FF'],
        [35, 70, '标准', AFG],
        [70, list[list.length - 1], '长焦', acc]
      ]
      zones.forEach(([a0, a1, s, col]) => {
        const x0 = bx + bw2 * lf(a0)
        const x1 = bx + bw2 * lf(a1)
        if (x1 - x0 < 2) return
        fillRR(c, x0 + 1, by, x1 - x0 - 2, u * 0.8, u * 0.4, rgba(col, 0.85))
        text(c, s, (x0 + x1) / 2, by + u * 2.2, { size: big * 0.2, weight: 700, color: 'rgba(255,255,255,0.75)', a: kIn })
      })
      dot(c, bx + bw2 * lf(curF), by + u * 0.4, u * 1.1, '#FFFFFF')
      const ts = m.P ? u * 4.4 : u * 3.4
      text(c, m.s('title'), w / 2, m.P ? h * 0.16 : h * 0.09, { size: ts, weight: 900, color: '#FFFFFF', a: kIn, shadow: HALO, blur: u * 1.5, ls: ts * 0.1 })
    }
  }),

  motion({
    id: 'sh-light-plot',
    name: '三点布光图',
    cat: 'shoot',
    sec: 8,
    build: 3.2,
    note: '俯视布光图：深色网格地面中间一个人物（俯视头肩），机位在正前方；主光（柔光箱，45°）、辅光（反光板 / 小柔光，另一侧）、轮廓光（背后硬光）依次点亮，每盏灯打出一道扇形光束照向人物，旁边标签写灯名、功率百分比和色温，最后一条虚线标出相机视线。人像布光、访谈布光、灯光教程用',
    params: [
      P.text('title', '标题', '三点布光'),
      P.text('key', '主光', '主光 · 柔光箱 80%'),
      P.text('fill', '辅光', '辅光 · 反光板 40%'),
      P.text('back', '轮廓光', '轮廓光 · 硬光 60%'),
      P.text('cct', '色温', '5600K'),
      P.accent(AMBER)
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', AMBER)
      const kIn = m.k(0, 0.6)
      if (kIn <= 0) return
      const S = m.P ? z.W : Math.min(z.W * 0.62, h * 0.8)
      const cx = w / 2
      const cy = m.P ? h * 0.46 : h * 0.53
      const x0 = cx - S / 2
      const y0 = cy - S / 2
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, x0, y0, S, S, S * 0.03, { a: 0.86, tint: '#0C0F14' })
      c.beginPath()
      for (let i = 1; i < 10; i++) {
        c.moveTo(x0 + (S * i) / 10, y0 + S * 0.02)
        c.lineTo(x0 + (S * i) / 10, y0 + S * 0.98)
        c.moveTo(x0 + S * 0.02, y0 + (S * i) / 10)
        c.lineTo(x0 + S * 0.98, y0 + (S * i) / 10)
      }
      c.strokeStyle = 'rgba(255,255,255,0.05)'
      c.lineWidth = 1
      c.stroke()
      c.restore()
      const R = S * 0.33
      const s = S * 0.072
      // 光位：角度从人物指向灯（0 = 朝镜头方向，即下方）
      const lights: Array<[string, number, number, string, boolean, number]> = [
        [m.s('key'), -Math.PI / 4, 1, '#FFE3B0', true, 0.8],
        [m.s('fill'), Math.PI / 3.2, 0.85, '#CFE3FF', true, 0.4],
        [m.s('back'), Math.PI * 0.82, 0.92, '#FFFFFF', false, 0.6]
      ]
      const camY = cy + R * 1.05
      // 视线
      const kv = m.k(2.6, 0.6)
      if (kv > 0) {
        c.save()
        c.setLineDash([u * 0.8, u * 0.7])
        line(c, cx, camY - s * 0.6, cx, camY - (camY - cy - s * 1.2) * kv - s * 0.6, rgba('#FFFFFF', 0.6), Math.max(1, u * 0.18))
        c.restore()
      }
      lights.forEach(([, ang, rr2, col, soft, pw], i) => {
        const kl = m.k(0.6 + i * 0.6, 0.5, E.outBack)
        if (kl <= 0) return
        const lx = cx + Math.sin(ang) * R * rr2
        const ly = cy + Math.cos(ang) * R * rr2
        const face = Math.atan2(cy - ly, cx - lx)
        const kb = m.k(0.85 + i * 0.6, 0.5)
        c.save()
        c.globalCompositeOperation = 'lighter'
        lampTop(c, lx, ly, s * kl, face, col, kb * (0.35 + pw * 0.15), 1, soft)
        c.restore()
        lampTop(c, lx, ly, s * kl, face, col, 0, 1, soft)
      })
      // 人物（俯视：肩 + 头）
      c.beginPath()
      c.ellipse(cx, cy, s * 1.3, s * 0.6, 0, 0, TAU)
      c.fillStyle = '#4A5160'
      c.fill()
      dot(c, cx, cy, s * 0.55, radial(c, cx - s * 0.15, cy - s * 0.15, 0, s * 0.6, ['#9AA3B5', '#596173']))
      // 灯光亮起时人物对应侧被照亮
      lights.forEach(([, ang, , col], i) => {
        const kb = m.k(0.85 + i * 0.6, 0.5)
        if (kb <= 0) return
        c.save()
        c.globalCompositeOperation = 'lighter'
        dot(c, cx + Math.sin(ang) * s * 0.5, cy + Math.cos(ang) * s * 0.3, s * 0.7, radial(c, cx + Math.sin(ang) * s * 0.5, cy + Math.cos(ang) * s * 0.3, 0, s * 0.7, [rgba(col, 0.35 * kb), rgba(col, 0)]))
        c.restore()
      })
      camTop(c, cx, camY, s * 1.1, -Math.PI / 2, '#C9CED8')
      text(c, 'CAMERA', cx, camY + s * 1.1, { size: s * 0.36, weight: 800, fam: 'mono', color: 'rgba(255,255,255,0.7)', a: kIn })
      // 标签
      lights.forEach(([lab, ang, rr2, col], i) => {
        const kt = m.k(0.9 + i * 0.6, 0.45)
        if (kt <= 0) return
        const lx = cx + Math.sin(ang) * R * rr2
        const ly = cy + Math.cos(ang) * R * rr2
        const right = Math.sin(ang) >= 0
        const fs = m.P ? u * 2.6 : u * 2
        const tx = clamp(lx + (right ? -1 : 1) * s * 0.2, x0 + fs * 6, x0 + S - fs * 6)
        const ty = ly + (Math.cos(ang) > 0 ? s * 1.4 : -s * 1.35)
        const tw = Math.min(S * 0.46, measure(c, lab, { size: fs, weight: 700 }) + fs * 1.6)
        const tx0 = clamp(tx - tw / 2, x0 + S * 0.02, x0 + S * 0.98 - tw)
        fillRR(c, tx0, ty - fs * 0.85, tw, fs * 1.7, fs * 0.4, rgba('#000000', 0.55 * kt))
        dot(c, tx0 + fs * 0.6, ty, fs * 0.25, col)
        text(c, lab, tx0 + fs * 1.05, ty, { size: fs, weight: 700, color: '#FFFFFF', align: 'left', a: kt, maxW: tw - fs * 1.4 })
      })
      const ts = m.P ? u * 4.4 : u * 3.4
      const ty = y0 - ts * 0.9
      text(c, m.s('title'), x0, ty, { size: ts, weight: 900, color: '#FFFFFF', align: 'left', a: kIn, shadow: HALO, blur: u * 1.5, ls: ts * 0.08 })
      pill(c, m.s('cct'), x0 + S, ty, { size: ts * 0.42, bg: rgba(acc, 0.9), color: INK, weight: 800, fam: 'num', align: 'right', a: kIn })
    }
  }),

  motion({
    id: 'sh-color-temp',
    name: '色温刻度',
    cat: 'shoot',
    sec: 7,
    build: 2.6,
    note: '白平衡色温尺：一条从 2000K 暖橙到 10000K 冷蓝的真实色温渐变条，上面依次标出烛光 / 钨丝灯 / 日出 / 日光 / 阴天 / 阴影几个参考点；指针从暖端滑到设定的色温停下，上方一大块色板实时显示该色温的光色，读数 K 值滚动，画面边缘泛起一点对应的冷暖光。白平衡讲解、灯光色温、调色前期用',
    params: [P.num('kv', '色温', 5600, 2000, 10000, 100, 'K'), P.text('title', '标题', '白平衡 · 色温'), P.flag('wash', '画面泛色', true)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const kIn = m.k(0, 0.5)
      if (kIn <= 0) return
      const tgt = clamp(m.n('kv', 5600), 2000, 10000)
      const ks = m.k(0.6, 1.8, E.io3)
      const K = lerp(2000, tgt, ks)
      const kc = kelvin(K)
      if (m.b('wash', true)) {
        c.save()
        c.globalAlpha = m.A * kIn * 0.22
        c.globalCompositeOperation = 'soft-light'
        c.fillStyle = kc
        c.fillRect(0, 0, w, h)
        c.restore()
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.fillStyle = radial(c, w / 2, h / 2, Math.min(w, h) * 0.3, Math.max(w, h) * 0.75, ['rgba(0,0,0,0)', rgba(kc, 0.18 * kIn)])
        c.fillRect(0, 0, w, h)
        c.restore()
      }
      const W = m.P ? z.W : Math.min(z.W * 0.8, u * 140)
      const x0 = w / 2 - W / 2
      const by = m.P ? h * 0.52 : h * 0.62
      const bh = u * 2.6
      const PH = m.P ? u * 50 : u * 44
      const py = by - PH * 0.78
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, x0 - u * 3, py, W + u * 6, PH, u * 2, { a: 0.85, tint: '#0D1016' })
      c.restore()
      const g = c.createLinearGradient(x0, 0, x0 + W, 0)
      for (let i = 0; i <= 16; i++) g.addColorStop(i / 16, kelvin(2000 + (8000 * i) / 16))
      fillRR(c, x0, by - bh / 2, W, bh, bh / 2, g)
      const pos = (k: number): number => x0 + ((k - 2000) / 8000) * W
      const refs: Array<[number, string]> = [
        [2000, '烛光'],
        [3200, '钨丝灯'],
        [4000, '日出'],
        [5600, '日光'],
        [6500, '阴天'],
        [8000, '阴影']
      ]
      const fs = m.P ? u * 2.4 : u * 1.9
      refs.forEach(([k, s], i) => {
        const kr = m.k(0.3 + i * 0.08, 0.4)
        const x = pos(k)
        line(c, x, by + bh * 0.7, x, by + bh * 1.4, rgba('#FFFFFF', 0.6 * kr), 1)
        text(c, `${k}K`, x, by + bh * 2, { size: fs * 0.8, weight: 700, fam: 'num', color: 'rgba(255,255,255,0.7)', a: kr })
        text(c, s, x, by + bh * 2 + fs * 1.1, { size: fs * 0.85, weight: 700, color: '#FFFFFF', a: kr })
      })
      // 指针
      const nx = pos(K)
      c.beginPath()
      c.moveTo(nx, by - bh * 0.7)
      c.lineTo(nx - u * 1.2, by - bh * 1.6)
      c.lineTo(nx + u * 1.2, by - bh * 1.6)
      c.closePath()
      c.fillStyle = '#FFFFFF'
      c.fill()
      dot(c, nx, by, bh * 0.75, kc)
      c.strokeStyle = '#FFFFFF'
      c.lineWidth = Math.max(1.5, u * 0.3)
      circle(c, nx, by, bh * 0.75)
      c.stroke()
      // 色板 + 读数
      const sw = PH * 0.36
      const sx = x0 + u * 1
      const sy = py + u * 3
      shadow(c, rgba(kc, 0.6), u * 3)
      fillRR(c, sx, sy, sw, sw, u * 1.4, radial(c, sx + sw * 0.35, sy + sw * 0.35, 0, sw, ['#FFFFFF', kc]))
      noShadow(c)
      const big = PH * 0.24
      text(c, `${Math.round(K / 10) * 10}K`, sx + sw + u * 3, sy + sw * 0.42, { size: big, weight: 800, fam: 'num', color: '#FFFFFF', align: 'left', a: kIn })
      text(c, m.s('title'), sx + sw + u * 3, sy + sw * 0.86, { size: big * 0.28, weight: 700, color: rgba(kc, 1), align: 'left', a: kIn, maxW: W - sw - u * 6 })
      text(c, K < 4500 ? '偏暖' : K > 6500 ? '偏冷' : '中性', x0 + W - u * 1, sy + sw * 0.42, { size: big * 0.34, weight: 800, color: kc, align: 'right', a: kIn })
    }
  }),

  motion({
    id: 'sh-shot-sizes',
    name: '景别示意',
    cat: 'shoot',
    sec: 8,
    build: 4,
    note: '景别教学卡：深色卡片里一个简笔人物剪影，大远景 / 全景 / 中景 / 近景 / 特写五个取景框从外往里一层层收，当前景别的框亮起强调色、框外压暗，左侧竖排一列景别名和英文缩写（ELS / FS / MS / CU / ECU）同步高亮，底部一行用途说明跟着换。分镜教学、短视频拍摄技巧、镜头语言讲解用',
    params: [P.text('title', '标题', '镜头景别'), P.pick('hold', '最后停在', 'CU', [['ELS', '大远景'], ['FS', '全景'], ['MS', '中景'], ['CU', '近景'], ['ECU', '特写']]), P.accent(AMBER)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', AMBER)
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const sizes: Array<[string, string, string, number, number]> = [
        ['大远景', 'ELS', '交代环境 · 人很小', 1, 0.5],
        ['全景', 'FS', '人物全身 · 动作完整', 0.62, 0.45],
        ['中景', 'MS', '腰部以上 · 对话最常用', 0.4, 0.33],
        ['近景', 'CU', '胸部以上 · 看清表情', 0.27, 0.27],
        ['特写', 'ECU', '面部局部 · 情绪最强', 0.15, 0.17]
      ]
      const hold = Math.max(0, sizes.findIndex((s) => s[1] === m.s('hold', 'CU')))
      const W = m.P ? z.W : Math.min(z.W * 0.8, h * 0.78 * 1.9)
      const H = m.P ? W * 1.05 : W / 1.9
      const x0 = w / 2 - W / 2
      const y0 = (m.P ? h * 0.44 : h * 0.53) - H / 2
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, x0, y0, W, H, u * 2, { a: 0.9, tint: '#11141B' })
      c.restore()
      const listW = m.P ? 0 : W * 0.24
      const ax = x0 + listW + W * 0.03
      const aw = W - listW - W * 0.06
      const ah = m.P ? H * 0.68 : H * 0.84
      const ay = y0 + H * 0.08
      // 地面 + 人物（脸在画框上部 1/3）
      const fcx = ax + aw * 0.5
      const fTop = ay + ah * 0.34
      const fH = ah * 0.6
      c.save()
      c.beginPath()
      c.rect(ax, ay, aw, ah)
      c.clip()
      c.fillStyle = lin(c, 0, ay, 0, ay + ah, ['#1D2430', '#273142'])
      c.fillRect(ax, ay, aw, ah)
      c.fillStyle = 'rgba(255,255,255,0.05)'
      c.fillRect(ax, fTop + fH * 0.98, aw, ah)
      // 远山
      c.beginPath()
      c.moveTo(ax, ay + ah * 0.62)
      for (let i = 0; i <= 12; i++) c.lineTo(ax + (aw * i) / 12, ay + ah * (0.5 + 0.1 * Math.sin(i * 1.7) + 0.04 * hash(i, 3)))
      c.lineTo(ax + aw, ay + ah)
      c.lineTo(ax, ay + ah)
      c.closePath()
      c.fillStyle = 'rgba(80,100,130,0.35)'
      c.fill()
      figure(c, fcx, fTop, fH, '#D9DEE8')
      c.restore()
      const per = 0.7
      const idxF = Math.min(hold, Math.max(0, (m.T - 0.7) / per))
      const cur = Math.floor(detent(idxF) + 1e-6)
      // 每个景别的框（宽高比和画面一致，中心对齐人物脸附近）
      const frameOf = (i: number): [number, number, number, number] => {
        const s = sizes[i][3]
        const fw = aw * s
        const fh = ah * s
        const fy = sizes[i][4]
        const cy2 = fTop + fH * fy * 0.6
        const fx = clamp(fcx - fw / 2, ax, ax + aw - fw)
        const fy2 = clamp(cy2 - fh / 2, ay, ay + ah - fh)
        return [fx, fy2, fw, fh]
      }
      const t0 = frameOf(Math.floor(idxF))
      const t1 = frameOf(Math.min(sizes.length - 1, Math.floor(idxF) + 1))
      const e = E.io4(fract(idxF))
      const fr = idxF >= hold ? frameOf(hold) : (t0.map((v, j) => lerp(v, t1[j], e)) as [number, number, number, number])
      c.save()
      c.globalAlpha = m.A * 0.6
      c.beginPath()
      c.rect(ax, ay, aw, ah)
      c.rect(fr[0], fr[1], fr[2], fr[3])
      c.fillStyle = '#05070A'
      c.fill('evenodd')
      c.restore()
      sizes.forEach((_, i) => {
        if (i === cur || i > hold) return
        const [fx, fy, fw, fh] = frameOf(i)
        strokeRR(c, fx, fy, fw, fh, 0, 'rgba(255,255,255,0.28)', 1)
      })
      shadow(c, rgba(acc, 0.6), u)
      brackets(c, fr[0], fr[1], fr[2], fr[3], Math.min(fr[2], fr[3]) * 0.18, acc, Math.max(2, u * 0.4))
      noShadow(c)
      // 景别列表
      const fs = m.P ? u * 3 : u * 2.6
      sizes.forEach(([zh, en], i) => {
        const on = i === cur
        const ki = m.k(0.3 + i * 0.08, 0.4)
        if (m.P) {
          const cw = W / 5
          const lx = x0 + cw * (i + 0.5)
          const ly = ay + ah + H * 0.07
          if (on) fillRR(c, lx - cw * 0.45, ly - fs * 1.1, cw * 0.9, fs * 2.7, fs * 0.4, rgba(acc, 0.18))
          text(c, zh, lx, ly, { size: fs * 0.95, weight: on ? 900 : 600, color: on ? acc : 'rgba(255,255,255,0.65)', a: ki })
          text(c, en, lx, ly + fs * 1.05, { size: fs * 0.6, weight: 700, fam: 'en', color: on ? acc : 'rgba(255,255,255,0.4)', a: ki })
        } else {
          const lx = x0 + W * 0.04
          const ly = ay + ah * (0.1 + i * 0.19)
          if (on) fillRR(c, lx - fs * 0.4, ly - fs * 0.95, listW - fs * 0.2, fs * 1.9, fs * 0.4, rgba(acc, 0.18))
          if (on) fillRR(c, lx - fs * 0.4, ly - fs * 0.95, fs * 0.22, fs * 1.9, fs * 0.1, acc)
          text(c, zh, lx + fs * 0.4, ly, { size: fs, weight: on ? 900 : 600, color: on ? acc : 'rgba(255,255,255,0.65)', align: 'left', a: ki })
          text(c, en, lx + listW - fs * 1.2, ly, { size: fs * 0.62, weight: 700, fam: 'en', color: on ? acc : 'rgba(255,255,255,0.4)', align: 'right', a: ki })
        }
      })
      const ny = m.P ? y0 + H - fs * 1.4 : y0 + H - fs * 1.1
      text(c, sizes[cur][2], m.P ? w / 2 : ax + aw / 2, ny, { size: fs * 0.9, weight: 700, color: '#FFFFFF', a: kIn, maxW: m.P ? W * 0.9 : aw })
      const ts = m.P ? u * 4.4 : u * 3.4
      text(c, m.s('title'), x0, y0 - ts * 0.9, { size: ts, weight: 900, color: '#FFFFFF', align: 'left', a: kIn, shadow: HALO, blur: u * 1.5, ls: ts * 0.08 })
    }
  }),

  motion({
    id: 'sh-waveform',
    name: '亮度波形监视器',
    cat: 'shoot',
    sec: 6,
    build: 1.8,
    note: '调色台的亮度波形示波器：黑底绿色荧光波形（几千个采样点按亮度分布，层次靠叠加发光），左侧 0–100 IRE 刻度，70 IRE 处一条「肤色」参考线，100 和 0 两条溢出警戒线；波形从左往右扫描出来，之后随画面轻微呼吸；角标标出当前峰值和暗部值。调色教学、曝光检查、拍摄监看用',
    params: [P.text('title', '标题', 'WAVEFORM · LUMA'), P.num('peak', '高光峰值', 92, 50, 110, 1, 'IRE'), P.num('floor', '暗部', 6, -5, 40, 1, 'IRE'), P.accent('#5CFF8E')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#5CFF8E')
      const kIn = m.k(0, 0.5)
      if (kIn <= 0) return
      const W = m.P ? z.W : Math.min(z.W * 0.62, u * 100)
      const H = W * 0.56
      const x0 = w / 2 - W / 2
      const y0 = (m.P ? h * 0.42 : h * 0.5) - H / 2
      scopePanel(c, x0, y0, W, H, u, kIn)
      const gx = x0 + W * 0.09
      const gw = W * 0.86
      const gy = y0 + H * 0.12
      const gh = H * 0.74
      const ire = (v: number): number => gy + gh - ((v + 5) / 115) * gh
      const fs = W * 0.026
      c.beginPath()
      for (let v = 0; v <= 100; v += 10) {
        c.moveTo(gx, ire(v))
        c.lineTo(gx + gw, ire(v))
      }
      c.strokeStyle = 'rgba(255,255,255,0.08)'
      c.lineWidth = 1
      c.stroke()
      for (let v = 0; v <= 100; v += 20) text(c, String(v), gx - fs * 0.6, ire(v), { size: fs, weight: 700, fam: 'num', color: 'rgba(255,255,255,0.55)', align: 'right', a: kIn })
      line(c, gx, ire(100), gx + gw, ire(100), 'rgba(255,80,80,0.55)', 1)
      line(c, gx, ire(0), gx + gw, ire(0), 'rgba(255,80,80,0.55)', 1)
      c.save()
      c.setLineDash([u * 0.6, u * 0.5])
      line(c, gx, ire(70), gx + gw, ire(70), rgba(AMBER, 0.75), Math.max(1, u * 0.14))
      c.restore()
      text(c, '肤色 70', gx + gw - fs * 0.3, ire(70) - fs * 0.8, { size: fs * 0.85, weight: 700, color: AMBER, align: 'right', a: kIn })
      const peak = m.n('peak', 92)
      const floor = m.n('floor', 6)
      const ks = m.k(0.3, 1.2, E.io2)
      const cols = 180
      const per = 34
      // 模拟一帧画面的亮度分布：上方天空（亮、随横向起伏）、中间人物肤色、下方地面暗部
      const traces: Array<(fx: number) => [number, number]> = [
        (fx) => [peak * (0.8 + 0.16 * Math.sin(fx * 3.1 + 0.6)) - 4, 5],
        (fx) => [Math.abs(fx - 0.5) < 0.16 ? 66 + 6 * Math.cos((fx - 0.5) * 18) : 40 + 12 * Math.sin(fx * 7.3), 4],
        (fx) => [floor + 14 + 9 * Math.sin(fx * 5.2 + 1.3) + 5 * Math.sin(fx * 17), 6]
      ]
      const ds = Math.max(1, u * 0.22)
      c.save()
      c.beginPath()
      c.rect(gx, gy, gw * ks, gh)
      c.clip()
      c.globalCompositeOperation = 'lighter'
      for (let pass = 0; pass < 2; pass++) {
        c.beginPath()
        for (let i = 0; i < cols; i++) {
          const fx = i / (cols - 1)
          const breath = Math.sin(m.t * 1.3 + fx * 6) * 1.5
          for (let j = pass; j < per; j += 2) {
            const tr = traces[j % 3]
            const [mu, sp] = tr(fx)
            // 两个均匀数相加近似正态，点集中在迹线附近
            const g = hash(i * 31 + j, 7) + hash(j * 17 + i, 3) - 1
            const v = j % 3 === 2 ? Math.max(floor, mu + g * sp * 2) : mu + g * sp * 2 + breath
            c.rect(gx + fx * gw + (hash(j, i) - 0.5) * (gw / cols), ire(v), ds, ds)
          }
        }
        c.fillStyle = rgba(pass ? '#FFFFFF' : acc, pass ? 0.12 : 0.4)
        c.fill()
      }
      c.restore()
      if (ks > 0 && ks < 1) line(c, gx + gw * ks, gy, gx + gw * ks, gy + gh, rgba(acc, 0.8), Math.max(1, u * 0.2))
      text(c, m.s('title'), x0 + W * 0.04, y0 + H * 0.06, { size: fs * 1.1, weight: 800, fam: 'mono', color: '#FFFFFF', align: 'left', a: kIn, ls: fs * 0.1 })
      const kr = m.k(1.4, 0.5)
      text(c, `PEAK ${Math.round(peak)} · FLOOR ${Math.round(floor)}`, x0 + W * 0.96, y0 + H * 0.06, { size: fs * 0.95, weight: 700, fam: 'mono', color: peak > 100 || floor < 0 ? '#FF5A5A' : acc, align: 'right', a: kr })
      text(c, peak > 100 ? '高光溢出' : floor < 0 ? '暗部死黑' : '动态范围安全', x0 + W * 0.5, y0 + H * 0.94, { size: fs * 1.05, weight: 700, color: '#FFFFFF', a: kr })
    }
  }),

  motion({
    id: 'sh-vectorscope',
    name: '矢量示波器',
    cat: 'shoot',
    sec: 6,
    build: 2,
    note: '调色用的矢量示波器：圆形刻度盘上 R / MG / B / CY / G / YL 六个色彩靶框，一条斜向的「肤色线」；中心一团色度点云从中心长出来、沿肤色线方向拉长（饱和度参数控制点云大小），角落标饱和度百分比；点云带一点橙青的颜色，叠加发光。调色教学、肤色校正、饱和度检查用',
    params: [P.text('title', '标题', 'VECTORSCOPE'), P.num('sat', '饱和度', 45, 10, 100, 1, '%'), P.accent('#FFFFFF')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const kIn = m.k(0, 0.5)
      if (kIn <= 0) return
      const R = m.P ? z.W * 0.42 : h * 0.34
      const cx = w / 2
      const cy = m.P ? h * 0.43 : h * 0.52
      scopePanel(c, cx - R * 1.18, cy - R * 1.24, R * 2.36, R * 2.5, u, kIn)
      c.save()
      c.globalAlpha = m.A * kIn
      c.strokeStyle = 'rgba(255,255,255,0.22)'
      c.lineWidth = 1
      for (const f of [0.25, 0.5, 0.75, 1]) {
        circle(c, cx, cy, R * f)
        c.stroke()
      }
      c.beginPath()
      for (let i = 0; i < 72; i++) {
        const an = (i / 72) * TAU
        const l = i % 6 === 0 ? 0.05 : 0.025
        c.moveTo(cx + Math.cos(an) * R, cy + Math.sin(an) * R)
        c.lineTo(cx + Math.cos(an) * R * (1 - l), cy + Math.sin(an) * R * (1 - l))
      }
      c.moveTo(cx - R, cy)
      c.lineTo(cx + R, cy)
      c.moveTo(cx, cy - R)
      c.lineTo(cx, cy + R)
      c.stroke()
      c.restore()
      // 六个靶（屏幕角度：R 在左上偏上）
      const targets: Array<[string, number, string]> = [
        ['R', -103, '#FF4D4D'],
        ['MG', -61, '#FF4DFF'],
        ['B', 13, '#4D7BFF'],
        ['CY', 77, '#4DFFFF'],
        ['G', 119, '#4DFF6A'],
        ['YL', 193, '#FFE14D']
      ]
      const fs = R * 0.07
      targets.forEach(([s, deg, col], i) => {
        const kt = m.k(0.2 + i * 0.07, 0.35)
        if (kt <= 0) return
        const an = (deg * Math.PI) / 180
        const tx = cx + Math.cos(an) * R * 0.75
        const ty = cy + Math.sin(an) * R * 0.75
        c.save()
        c.translate(tx, ty)
        c.rotate(an)
        c.strokeStyle = rgba(col, 0.8 * kt)
        c.lineWidth = Math.max(1, u * 0.14)
        c.strokeRect(-R * 0.06, -R * 0.06, R * 0.12, R * 0.12)
        c.restore()
        text(c, s, cx + Math.cos(an) * R * 0.9, cy + Math.sin(an) * R * 0.9, { size: fs, weight: 800, fam: 'mono', color: col, a: kt })
      })
      // 肤色线（约 123°，即 R 与 YL 之间偏 R）
      const skin = (-123 * Math.PI) / 180 + Math.PI * 0.03
      const kl = m.k(0.7, 0.6)
      line(c, cx, cy, cx + Math.cos(skin) * R * kl, cy + Math.sin(skin) * R * kl, rgba(AMBER, 0.85), Math.max(1, u * 0.2))
      if (kl > 0.9) text(c, 'SKIN', cx + Math.cos(skin) * R * 1.07, cy + Math.sin(skin) * R * 1.07, { size: fs * 0.85, weight: 800, fam: 'mono', color: AMBER })
      // 点云
      const sat = clamp(m.n('sat', 45) / 100, 0.05, 1)
      const kc = m.k(0.9, 1, E.out3)
      c.save()
      c.globalCompositeOperation = 'lighter'
      const groups: Array<[number, number, string, number]> = [
        [skin, 0.55, '#FFB27A', 0.5],
        [skin + Math.PI, 0.35, '#7AD8FF', 0.3],
        [skin + 0.6, 0.25, '#FFFFFF', 0.2]
      ]
      for (const [ga, gl, col, share] of groups) {
        c.beginPath()
        const n = Math.round(900 * share)
        for (let i = 0; i < n; i++) {
          const r1 = hash(i, 11 + share * 10)
          const r2 = hash(i, 23 + share * 10)
          const along = Math.pow(r1, 1.15) * R * gl * sat * 1.9 * kc
          const across = (r2 + hash(i, 41) - 1) * R * 0.32 * sat * kc * (1 - r1 * 0.55)
          const wob = Math.sin(m.t * 1.5 + i) * R * 0.004
          const px = cx + Math.cos(ga) * along - Math.sin(ga) * across + wob
          const py = cy + Math.sin(ga) * along + Math.cos(ga) * across
          c.rect(px, py, Math.max(1, u * 0.2), Math.max(1, u * 0.2))
        }
        c.fillStyle = rgba(col, 0.45)
        c.fill()
      }
      c.restore()
      text(c, m.s('title'), cx - R * 1.1, cy - R * 1.16, { size: fs, weight: 800, fam: 'mono', color: m.col('accent', '#FFFFFF'), align: 'left', a: kIn, ls: fs * 0.1 })
      text(c, `SAT ${Math.round(sat * 100 * kc)}%`, cx + R * 1.1, cy - R * 1.16, { size: fs, weight: 800, fam: 'mono', color: AMBER, align: 'right', a: kIn })
    }
  }),

  motion({
    id: 'sh-lut-split',
    name: 'LOG / LUT 对比',
    cat: 'shoot',
    sec: 7,
    build: 2.4,
    note: '调色前后对比：画面左半边被压成灰蒙蒙的 LOG 原片（降饱和、低对比、发灰），右半边是套了 LUT 的成片（青橙色调、对比拉开、暗角），中间一条白色分割线带圆形拖柄从左滑到右再回到中间；上方两个角标「LOG 原片」「REC.709 + LUT」，底部一枚 LUT 名称标签。调色教程、LUT 分享、前后对比用',
    params: [P.text('before', '左侧标签', 'S-LOG3 原片'), P.text('after', '右侧标签', 'REC.709 + LUT'), P.text('lut', 'LUT 名', 'TEAL & ORANGE · 01'), P.accent('#FFFFFF')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFFFFF')
      const kIn = m.k(0, 0.4)
      if (kIn <= 0) return
      // 分割线关键帧：左边缘滑进中间 → 推到右边 → 拉到左边 → 回到中间
      const keys: Array<[number, number]> = [
        [0, 0],
        [0.6, 0.5],
        [1.5, 0.85],
        [2.5, 0.15],
        [3.2, 0.5]
      ]
      let fx = 0.5
      for (let i = 0; i < keys.length - 1; i++) {
        const [t0, v0] = keys[i]
        const [t1, v1] = keys[i + 1]
        if (m.T >= t0 && m.T < t1) fx = lerp(v0, v1, E.io3((m.T - t0) / (t1 - t0)))
      }
      const sx = w * fx
      // 左：LOG（降饱和 + 灰雾）
      c.save()
      c.beginPath()
      c.rect(0, 0, sx, h)
      c.clip()
      c.globalAlpha = m.A * kIn
      c.globalCompositeOperation = 'saturation'
      c.fillStyle = 'rgb(128,128,128)'
      c.globalAlpha = m.A * kIn * 0.75
      c.fillRect(0, 0, w, h)
      c.globalCompositeOperation = 'source-over'
      c.globalAlpha = m.A * kIn * 0.32
      c.fillStyle = '#8A8F96'
      c.fillRect(0, 0, w, h)
      c.restore()
      // 右：LUT（青橙 + 对比 + 暗角）
      c.save()
      c.beginPath()
      c.rect(sx, 0, w - sx, h)
      c.clip()
      // 暗部压青、亮部推橙（color 混合只换色相饱和度不动亮度），再用 overlay 拉开对比
      c.globalAlpha = m.A * kIn * 0.3
      c.globalCompositeOperation = 'color'
      c.fillStyle = lin(c, 0, 0, 0, h, ['#2A7FA8', '#E8924A', '#D07A3A', '#0F5A66'])
      c.fillRect(0, 0, w, h)
      c.globalAlpha = m.A * kIn * 0.5
      c.globalCompositeOperation = 'soft-light'
      c.fillStyle = lin(c, 0, 0, 0, h, ['#0E6E7A', '#E08A3C', '#2A1606'])
      c.fillRect(0, 0, w, h)
      c.globalAlpha = m.A * kIn * 0.4
      c.globalCompositeOperation = 'overlay'
      c.fillStyle = 'rgb(118,118,118)'
      c.fillRect(0, 0, w, h)
      c.globalAlpha = m.A * kIn * 0.25
      c.globalCompositeOperation = 'saturation'
      c.fillStyle = 'rgb(255,60,0)'
      c.fillRect(0, 0, w, h)
      c.globalAlpha = m.A * kIn
      c.globalCompositeOperation = 'source-over'
      c.fillStyle = radial(c, w / 2, h / 2, Math.min(w, h) * 0.35, Math.max(w, h) * 0.75, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.45)'])
      c.fillRect(0, 0, w, h)
      c.restore()
      // 分割线 + 拖柄
      shadow(c, 'rgba(0,0,0,0.5)', u * 1.2)
      line(c, sx, 0, sx, h, acc, Math.max(2, u * 0.35))
      const hy = h * 0.5
      dot(c, sx, hy, u * 3.2, acc)
      noShadow(c)
      c.beginPath()
      c.moveTo(sx - u * 0.6, hy - u * 1.1)
      c.lineTo(sx - u * 1.7, hy)
      c.lineTo(sx - u * 0.6, hy + u * 1.1)
      c.moveTo(sx + u * 0.6, hy - u * 1.1)
      c.lineTo(sx + u * 1.7, hy)
      c.lineTo(sx + u * 0.6, hy + u * 1.1)
      c.strokeStyle = INK
      c.lineWidth = Math.max(1.5, u * 0.35)
      c.lineJoin = 'round'
      c.stroke()
      const fs = m.P ? u * 3 : u * 2.4
      const ty = m.P ? h * 0.15 : h * 0.08
      const kl = m.k(0.5, 0.4)
      pill(c, m.s('before'), z.L, ty, { size: fs, bg: rgba('#000000', 0.6), color: '#D8DCE2', weight: 800, a: kl * clamp((sx - z.L) / (u * 30)) })
      pill(c, m.s('after'), z.R, ty, { size: fs, bg: rgba('#000000', 0.6), color: '#FFD9A8', weight: 800, align: 'right', a: kl * clamp((z.R - sx) / (u * 30)) })
      const kb = m.k(1.2, 0.5, E.outBack)
      if (kb > 0) {
        const by = m.P ? h * 0.74 : h * 0.88
        pill(c, `LUT · ${m.s('lut')}`, w / 2, by + (1 - kb) * u * 4, { size: fs * 0.9, bg: rgba(INK, 0.8), color: '#FFFFFF', weight: 800, fam: 'mono', align: 'center', stroke: 'rgba(255,255,255,0.3)', a: clamp(kb) })
      }
    }
  }),

  motion({
    id: 'sh-curves',
    name: 'S 曲线调色',
    cat: 'shoot',
    sec: 7,
    build: 2.8,
    note: '调色软件的曲线面板：4×4 网格底下一层灰色亮度直方图，一条对角直线上出现两个控制点，一个往下拉（压暗部）、一个往上推（提高光），直线弯成平滑的 S 曲线，红绿蓝三条通道细线跟着微调；曲线面板旁边一块「对比 +」的前后色阶条实时变化，底部写调整说明。调色教学、修图讲解、Lightroom / 达芬奇教程用',
    params: [P.text('title', '标题', 'S 曲线 · 增加对比'), P.num('amt', '强度', 60, 10, 100, 1, '%'), P.text('note', '说明', '压暗部 · 提高光 · 中间调不动'), P.accent('#FFFFFF')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFFFFF')
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const S = m.P ? z.W * 0.86 : Math.min(h * 0.62, z.W * 0.42)
      const x0 = m.P ? w / 2 - S / 2 : w / 2 - S * 0.95
      const y0 = m.P ? h * 0.24 : h * 0.5 - S / 2 + u * 3
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, x0 - u * 2, y0 - u * 2, S + u * 4, S + u * 4, u * 1.5, { a: 0.88, tint: '#101217' })
      c.restore()
      // 直方图底
      c.beginPath()
      c.moveTo(x0, y0 + S)
      for (let i = 0; i <= 60; i++) {
        const fx = i / 60
        const v = 0.55 * Math.exp(-Math.pow((fx - 0.42) / 0.18, 2)) + 0.3 * Math.exp(-Math.pow((fx - 0.78) / 0.08, 2)) + 0.04 * hash(i, 5)
        c.lineTo(x0 + fx * S, y0 + S - v * S * 0.7 * kIn)
      }
      c.lineTo(x0 + S, y0 + S)
      c.closePath()
      c.fillStyle = 'rgba(255,255,255,0.1)'
      c.fill()
      c.beginPath()
      for (let i = 1; i < 4; i++) {
        c.moveTo(x0 + (S * i) / 4, y0)
        c.lineTo(x0 + (S * i) / 4, y0 + S)
        c.moveTo(x0, y0 + (S * i) / 4)
        c.lineTo(x0 + S, y0 + (S * i) / 4)
      }
      c.strokeStyle = 'rgba(255,255,255,0.12)'
      c.lineWidth = 1
      c.stroke()
      strokeRR(c, x0, y0, S, S, 0, 'rgba(255,255,255,0.25)', 1)
      const amt = clamp(m.n('amt', 60) / 100)
      const kb = m.k(1, 1.2, E.io3) * amt
      // S 曲线：y = x + a·sin(2πx)·(-1)… 用三次 Hermite 近似：控制点 (0.25, 0.25-d) (0.75, 0.75+d)
      const d = 0.12 * kb
      const curve = (x: number, dd: number): number => clamp(x - dd * Math.sin(TAU * x) * 1.15, 0, 1)
      const pts = (dd: number, off = 0): Pt[] => {
        const out: Pt[] = []
        for (let i = 0; i <= 48; i++) {
          const fx = i / 48
          out.push([x0 + fx * S, y0 + S - clamp(curve(fx, dd) + off * Math.sin(Math.PI * fx)) * S])
        }
        return out
      }
      const kc = m.k(0.4, 0.5)
        ;[
          ['#FF5A5A', 0.012],
          ['#5AFF8A', -0.006],
          ['#5A9BFF', -0.014]
        ].forEach(([col, off]) => polyline(c, pts(d, (off as number) * kb * 3), kc, rgba(col as string, 0.55), Math.max(1, u * 0.15), true))
      polyline(c, pts(d), kc, acc, Math.max(2, u * 0.4), true)
      // 控制点
      const cps: Pt[] = [
        [0.25, curve(0.25, d)],
        [0.75, curve(0.75, d)]
      ]
      const kp = m.k(0.8, 0.3, E.outBack)
      cps.forEach(([fx, fy], i) => {
        if (kp <= 0) return
        const px = x0 + fx * S
        const py = y0 + S - fy * S
        const drag = m.T > 1 && m.T < 2.2
        if (drag) {
          c.strokeStyle = rgba(acc, 0.35)
          c.lineWidth = Math.max(1, u * 0.2)
          circle(c, px, py, u * 2.6)
          c.stroke()
        }
        dot(c, px, py, u * 1.2 * kp, acc)
        dot(c, px, py, u * 0.55 * kp, '#101217')
        const lab = i ? '高光 ↑' : '暗部 ↓'
        text(c, lab, px + (i ? -u * 2.5 : u * 2.5), py + (i ? -u * 3 : u * 3), { size: u * (m.P ? 2.6 : 2), weight: 700, color: 'rgba(255,255,255,0.85)', align: i ? 'right' : 'left', a: m.k(1.2, 0.4) })
      })
      // 色阶条：前 / 后
      const bx = m.P ? x0 : x0 + S + u * 6
      const bw = m.P ? S : S * 0.75
      const by = m.P ? y0 + S + u * 7 : y0 + S * 0.22
      const bh = m.P ? u * 4 : S * 0.1
      const fs = m.P ? u * 2.6 : u * 2.1
        ;[0, 1].forEach((j) => {
          const yy = by + j * (bh + fs * 2.6)
          const g = c.createLinearGradient(bx, 0, bx + bw, 0)
          for (let i = 0; i <= 10; i++) {
            const v = Math.round(255 * (j ? curve(i / 10, d) : i / 10))
            g.addColorStop(i / 10, `rgb(${v},${v},${v})`)
          }
          text(c, j ? '调整后' : '调整前', bx, yy - fs * 0.8, { size: fs, weight: 700, color: 'rgba(255,255,255,0.75)', align: 'left', a: kIn })
          fillRR(c, bx, yy, bw, bh, u * 0.5, g)
        })
      const ts = m.P ? u * 4 : u * 3.2
      text(c, m.s('title'), m.P ? w / 2 : bx, m.P ? y0 - ts * 1.4 : y0 + S * 0.03, { size: ts, weight: 900, color: '#FFFFFF', align: m.P ? 'center' : 'left', a: kIn, shadow: HALO, blur: u * 1.5, maxW: m.P ? z.W : bw * 1.2 })
      const kn = m.k(2, 0.5)
      const ny = m.P ? by + (bh + fs * 2.6) * 2 + fs * 0.4 : y0 + S * 0.92
      text(c, m.s('note'), m.P ? w / 2 : bx, ny, { size: fs, weight: 700, color: '#FFFFFF', align: m.P ? 'center' : 'left', a: kn, maxW: m.P ? z.W : bw * 1.2 })
    }
  })
]

// ── C：片头倒数 / 胶片框 / 快门对比 / 航拍 HUD / 相机水印 / 运镜 / 分镜 ─────────────

/** 胶片颗粒：按帧换种子的一把小点（批量一条 path） */
function grain(c: C, w: number, h: number, frame: number, n: number, size: number, col: string): void {
  c.beginPath()
  for (let i = 0; i < n; i++) {
    const x = hash(i, frame) * w
    const y = hash(i + 977, frame) * h
    c.rect(x, y, size, size)
  }
  c.fillStyle = col
  c.fill()
}

/** 风扇叶片（快门对比用）：n 片叶片的路径 */
function fanPath(c: C, cx: number, cy: number, r: number, rot: number): void {
  c.beginPath()
  for (let i = 0; i < 3; i++) {
    const a = rot + (i * TAU) / 3
    c.moveTo(cx, cy)
    c.bezierCurveTo(cx + Math.cos(a - 0.5) * r * 0.5, cy + Math.sin(a - 0.5) * r * 0.5, cx + Math.cos(a - 0.35) * r, cy + Math.sin(a - 0.35) * r, cx + Math.cos(a) * r, cy + Math.sin(a) * r)
    c.bezierCurveTo(cx + Math.cos(a + 0.3) * r * 0.9, cy + Math.sin(a + 0.3) * r * 0.9, cx + Math.cos(a + 0.4) * r * 0.35, cy + Math.sin(a + 0.4) * r * 0.35, cx, cy)
  }
}

/** 竖直刻度带（航拍 HUD 高度 / 速度） */
function tape(c: C, x: number, y: number, hh: number, val: number, step: number, px: number, right: boolean, u: number, col: string): void {
  c.save()
  c.beginPath()
  c.rect(x - u * 6, y - hh / 2, u * 12, hh)
  c.clip()
  c.beginPath()
  const base = Math.floor(val / step) * step
  for (let i = -12; i <= 12; i++) {
    const v = base + i * step
    const yy = y - (v - val) * px
    const big = Math.round(v / step) % 5 === 0
    c.moveTo(x, yy)
    c.lineTo(x + (right ? 1 : -1) * u * (big ? 1.6 : 0.8), yy)
    if (big) text(c, String(Math.round(v)), x + (right ? 1 : -1) * u * 2.2, yy, { size: u * 1.5, weight: 700, fam: 'num', color: rgba(col, 0.8), align: right ? 'left' : 'right' })
  }
  c.strokeStyle = rgba(col, 0.75)
  c.lineWidth = Math.max(1, u * 0.15)
  c.stroke()
  c.restore()
}

const SHOOT_C: MotionAssetDef[] = [
  motion({
    id: 'sh-leader-countdown',
    name: '胶片片头倒数',
    cat: 'shoot',
    sec: 7,
    build: 6,
    exit: 0.15,
    note: '经典电影胶片片头（Academy Leader）：暖灰色画面上两道同心圆和十字准线，一根扫针每秒转一圈、扫过的扇形压暗，中间大数字 8、7、6……倒数到 2，胶片颗粒、竖向划痕、片框轻微跳动和明暗闪烁全都有，数到 2 时「嘀」一下整帧闪白后切走。复古片头、短片开场、胶片风 vlog 用',
    params: [P.num('from', '从几开始', 8, 3, 9, 1), P.pick('tone', '色调', 'warm', [['warm', '暖褐'], ['gray', '中灰'], ['blue', '冷蓝']])],
    draw(m) {
      const { c, u, w, h } = m
      const from = Math.round(clamp(m.n('from', 8), 3, 9))
      const total = from - 1
      const t = m.T
      if (t > total + 0.12) return
      const tone = m.s('tone', 'warm')
      const base = tone === 'gray' ? ['#BEBEBE', '#8C8C8C'] : tone === 'blue' ? ['#A9B8C4', '#6F8291'] : ['#CDBB9C', '#8F7A5C']
      const fr = Math.floor(t * 24)
      const flick = 0.92 + 0.08 * hash(fr, 2)
      const [jx, jy] = [(hash(fr, 5) - 0.5) * u * 0.4, (hash(fr, 6) - 0.5) * u * 0.6]
      c.fillStyle = radial(c, w / 2, h / 2, 0, Math.max(w, h) * 0.7, [shade(base[0], flick - 1), base[1], shade(base[1], -0.45)])
      c.fillRect(0, 0, w, h)
      const n = Math.min(from, from - Math.floor(t))
      const sub = fract(t)
      const cx = w / 2 + jx
      const cy = h / 2 + jy
      const R = Math.min(w, h) * 0.36
      const ink = shade(base[1], -0.75)
      if (t < total) {
        // 扫过的扇形
        c.beginPath()
        c.moveTo(cx, cy)
        c.arc(cx, cy, Math.max(w, h), -Math.PI / 2, -Math.PI / 2 + sub * TAU)
        c.closePath()
        c.fillStyle = rgba(ink, 0.5)
        c.fill()
        line(c, cx, cy, cx + Math.cos(-Math.PI / 2 + sub * TAU) * Math.max(w, h), cy + Math.sin(-Math.PI / 2 + sub * TAU) * Math.max(w, h), rgba(ink, 0.8), Math.max(2, u * 0.4))
      }
      c.strokeStyle = rgba('#FFFFFF', 0.85)
      c.lineWidth = Math.max(2, u * 0.55)
      circle(c, cx, cy, R)
      c.stroke()
      c.lineWidth = Math.max(2, u * 0.4)
      circle(c, cx, cy, R * 0.82)
      c.stroke()
      line(c, 0, cy, w, cy, rgba(ink, 0.75), Math.max(1.5, u * 0.3))
      line(c, cx, 0, cx, h, rgba(ink, 0.75), Math.max(1.5, u * 0.3))
      if (t < total) text(c, String(n), cx, cy + R * 0.04, { size: R * 1.25, weight: 700, fam: 'serif', color: ink, a: 0.92 })
      // 颗粒 + 划痕 + 灰尘
      grain(c, w, h, fr, 420, Math.max(1, u * 0.25), 'rgba(0,0,0,0.3)')
      grain(c, w, h, fr + 500, 160, Math.max(1, u * 0.2), 'rgba(255,255,255,0.35)')
      for (let i = 0; i < 3; i++) {
        if (hash(fr, i + 10) < 0.45) continue
        const sx = hash(Math.floor(fr / 3), i + 20) * w
        line(c, sx, 0, sx + (hash(fr, i) - 0.5) * u, h, rgba(i % 2 ? '#FFFFFF' : '#000000', 0.25), Math.max(1, u * 0.12))
      }
      if (hash(fr, 33) > 0.7) {
        const dx = hash(fr, 34) * w
        const dy = hash(fr, 35) * h
        c.beginPath()
        c.ellipse(dx, dy, u * (0.6 + hash(fr, 36) * 1.5), u * 0.4, hash(fr, 37) * 3, 0, TAU)
        c.fillStyle = 'rgba(20,14,8,0.55)'
        c.fill()
      }
      // 暗角
      c.fillStyle = radial(c, w / 2, h / 2, Math.min(w, h) * 0.4, Math.max(w, h) * 0.75, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.55)'])
      c.fillRect(0, 0, w, h)
      // 数到 2：闪白一帧
      if (t >= total) {
        c.fillStyle = `rgba(255,255,255,${1 - clamp((t - total) / 0.12)})`
        c.fillRect(0, 0, w, h)
      }
    }
  }),

  motion({
    id: 'sh-film-frame',
    name: '胶片边框',
    cat: 'shoot',
    sec: 8,
    build: 1.2,
    note: '35mm 胶片边框：画面两侧（竖屏左右、横屏上下）是深棕色片基，一排圆角齿孔缓缓走片，片边印着橙黄色的胶片型号、片号和帧号小字（像 KODAK PORTRA 400 那种边码），一侧偶尔泛起一团暖橙漏光，画面上有细细的颗粒，右下角一枚橙色数码日期戳。胶片风 vlog、复古旅行片、照片集用',
    params: [P.text('stock', '片边型号', 'PORTRA 400'), P.text('date', '日期戳', "'26 10 01"), P.flag('leak', '漏光', true), P.flag('grain', '颗粒', true), P.accent('#FFA24A')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#FFA24A')
      const k = m.k(0, 0.8, E.out3)
      if (k <= 0) return
      const vert = m.P
      const band = (vert ? w : h) * 0.085 * k
      const len = vert ? h : w
      const hole = band * 0.42
      const pitch = band * 0.82
      const off = fract(m.t * 0.12) * pitch
      const base = '#2A1A10'
      const drawBand = (side: number): void => {
        c.save()
        if (vert) {
          c.translate(side ? w - band : 0, 0)
        } else {
          c.translate(0, side ? h - band : 0)
        }
        const bw = vert ? band : w
        const bh = vert ? h : band
        c.fillStyle = lin(c, 0, 0, vert ? bw : 0, vert ? 0 : bh, side ? [shade(base, 0.08), base] : [base, shade(base, 0.08)])
        c.fillRect(0, 0, bw, bh)
        // 齿孔（一条 path，evenodd 不需要：孔用画面暗色填）
        c.beginPath()
        for (let p = -pitch + off; p < len + pitch; p += pitch) {
          const hx = vert ? (side ? band * 0.52 : band * 0.18) : p
          const hy = vert ? p : side ? band * 0.52 : band * 0.18
          const hw = vert ? hole * 0.72 : hole * 0.62
          const hh = vert ? hole * 0.62 : hole * 0.72
          const r = hole * 0.12
          c.moveTo(hx + r, hy)
          c.arcTo(hx + hw, hy, hx + hw, hy + hh, r)
          c.arcTo(hx + hw, hy + hh, hx, hy + hh, r)
          c.arcTo(hx, hy + hh, hx, hy, r)
          c.arcTo(hx, hy, hx + hw, hy, r)
          c.closePath()
        }
        c.fillStyle = '#0B0806'
        c.fill()
        c.strokeStyle = 'rgba(255,220,180,0.12)'
        c.lineWidth = 1
        c.stroke()
        // 边码
        const fs = band * 0.17
        const codes = [`KODAK ${m.s('stock')}`, '▸ 24', '24A', `${m.s('stock').split(/\s+/)[0]} 5`, '▸ 25', '25A']
        const gap = pitch * 4.5
        for (let i = -1; i < len / gap + 1; i++) {
          const p = i * gap + off * 1 + gap * 0.3
          const s = codes[(i + 60) % codes.length]
          c.save()
          if (vert) {
            c.translate(side ? band * 0.16 : band * 0.86, p)
            c.rotate(Math.PI / 2)
          } else {
            c.translate(p, side ? band * 0.2 : band * 0.84)
          }
          text(c, s, 0, 0, { size: fs, weight: 800, fam: 'mono', color: rgba(acc, 0.85), align: 'left', ls: fs * 0.08 })
          c.restore()
        }
        c.restore()
      }
      c.save()
      c.globalAlpha = m.A
      drawBand(0)
      drawBand(1)
      c.restore()
      // 漏光
      if (m.b('leak', true)) {
        const lk = bell(fract(m.t / 5.5 + 0.15)) * k
        if (lk > 0.02) {
          c.save()
          c.globalCompositeOperation = 'screen'
          const lx = vert ? w * 0.92 : w * 0.12
          const ly = vert ? h * (0.3 + 0.2 * Math.sin(m.t * 0.3)) : h * 0.1
          c.fillStyle = radial(c, lx, ly, 0, Math.max(w, h) * 0.45, [rgba('#FF7A2A', 0.55 * lk), rgba('#FF3A1A', 0.25 * lk), 'rgba(0,0,0,0)'])
          c.fillRect(0, 0, w, h)
          c.restore()
        }
      }
      if (m.b('grain', true)) {
        const fr = Math.floor(m.t * 24)
        c.save()
        c.globalAlpha = m.A * k
        grain(c, w, h, fr, 700, Math.max(1, u * 0.18), 'rgba(255,255,255,0.12)')
        grain(c, w, h, fr + 300, 700, Math.max(1, u * 0.18), 'rgba(0,0,0,0.16)')
        c.restore()
      }
      // 日期戳
      const ds = m.P ? u * 4 : u * 3.4
      const dx = vert ? w - band - u * 3 : w - u * 5
      const dy = vert ? h * 0.76 : h - band - u * 3.5
      text(c, m.s('date'), dx, dy, { size: ds, weight: 700, fam: 'num', color: acc, align: 'right', a: m.k(0.5, 0.5), shadow: rgba(acc, 0.8), blur: ds * 0.4, ls: ds * 0.08 })
    }
  }),

  motion({
    id: 'sh-shutter-compare',
    name: '快门速度对比',
    cat: 'shoot',
    sec: 7,
    build: 2.2,
    note: '快门速度效果对比：三块并排的小监视画面里都是同一台高速旋转的风扇，1/1000 秒叶片清清楚楚定格、1/125 秒叶片拖出一点残影、1/15 秒糊成一整片圆盘；每块下面一根「快门开启时长」的条按比例伸出来，标出冻结 / 轻微拖影 / 动态模糊。快门原理、运动摄影、慢门教程用',
    params: [P.text('title', '标题', '快门速度 = 运动的样子'), P.text('list', '三档快门', '1/1000,1/125,1/15'), P.accent(AMBER)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', AMBER)
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const raw = m.s('list').split(/[,，、\s]+/).filter(Boolean)
      const ss = [raw[0] ?? '1/1000', raw[1] ?? '1/125', raw[2] ?? '1/15']
      const secOf = (s: string): number => {
        const mm = s.match(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/)
        return mm ? Number(mm[1]) / Number(mm[2]) : Number(s) || 0.01
      }
      const labels = ['冻结瞬间', '轻微拖影', '动态模糊']
      const n = 3
      const vert = m.P
      const tw = vert ? z.W : (z.W - u * 6) / 3
      const th = vert ? h * 0.15 : tw * 0.72
      const gapY = vert ? th + u * 9 : 0
      const y0 = vert ? h * 0.22 : h * 0.5 - th / 2 - u * 2
      const spin = m.t * 14
      for (let i = 0; i < n; i++) {
        const ki = m.k(0.2 + i * 0.18, 0.5, E.out3)
        if (ki <= 0) continue
        const x = vert ? z.L : z.L + i * (tw + u * 3)
        const y = y0 + i * gapY + (1 - ki) * u * 4
        c.save()
        c.globalAlpha = m.A * ki
        glass(c, x, y, tw, th, u * 1.4, { a: 0.9, tint: '#0E1117' })
        c.beginPath()
        c.rect(x + u, y + u, tw - u * 2, th - u * 2)
        c.clip()
        const fx = x + (vert ? tw * 0.24 : tw / 2)
        const fy = y + th / 2
        const r = Math.min(vert ? th * 0.42 : th * 0.36, tw * 0.3)
        // 风扇罩
        c.strokeStyle = 'rgba(255,255,255,0.12)'
        c.lineWidth = Math.max(1, u * 0.12)
        for (let j = 1; j <= 4; j++) {
          circle(c, fx, fy, (r * 1.12 * j) / 4)
          c.stroke()
        }
        // 曝光期间叶片转过的角度 → 多次叠影
        const sec = secOf(ss[i])
        const sweep = Math.min(TAU, sec * 14 * 6)
        const copies = Math.max(1, Math.min(40, Math.round(sweep / 0.06)))
        c.globalAlpha = m.A * ki * Math.min(1, 1.8 / copies + 0.04)
        for (let j = 0; j < copies; j++) {
          fanPath(c, fx, fy, r, spin - (sweep * j) / copies)
          c.fillStyle = '#D9DEE8'
          c.fill()
        }
        c.globalAlpha = m.A * ki
        dot(c, fx, fy, r * 0.14, '#5B6270')
        c.restore()
        const fs = vert ? u * 3.2 : u * 2.5
        const lx = vert ? x + tw * 0.5 : x + tw / 2
        const ly = vert ? y + th * 0.36 : y + th + fs * 1.4
        text(c, `${ss[i]} s`, lx, ly, { size: fs * 1.25, weight: 800, fam: 'num', color: '#FFFFFF', align: vert ? 'left' : 'center', a: ki, shadow: HALO, blur: u })
        text(c, labels[i], lx, ly + fs * 1.4, { size: fs * 0.85, weight: 700, color: rgba(acc, 0.95), align: vert ? 'left' : 'center', a: ki, shadow: HALO, blur: u })
        // 开启时长条（对数）
        const kb = m.k(0.8 + i * 0.2, 0.7, E.out3)
        const bw = (vert ? tw * 0.42 : tw * 0.8) * clamp((Math.log10(sec) + 3.3) / 2.6) * kb
        const bx = vert ? lx : x + tw * 0.1
        const by = vert ? ly + fs * 2.8 : ly + fs * 2.9
        fillRR(c, bx, by, vert ? tw * 0.42 : tw * 0.8, u * 0.8, u * 0.4, 'rgba(255,255,255,0.15)')
        fillRR(c, bx, by, Math.max(u * 0.8, bw), u * 0.8, u * 0.4, acc)
      }
      const ts = m.P ? u * 4.4 : u * 3.4
      text(c, m.s('title'), w / 2, m.P ? h * 0.16 : y0 - ts * 1.3, { size: ts, weight: 900, color: '#FFFFFF', a: kIn, shadow: HALO, blur: u * 1.5, maxW: z.W })
    }
  }),

  motion({
    id: 'sh-drone-hud',
    name: '航拍飞行 HUD',
    cat: 'shoot',
    sec: 8,
    build: 1.6,
    note: '无人机图传界面：顶栏显示飞行模式、GPS 卫星数、图传信号格和电池；左边一条高度刻度带、右边一条速度刻度带都在滚动，正中十字准星和水平参考线，底部一条航向罗盘带随转向滑动（N / NE / E…），左下角一块小地图画出起飞点 H 到当前位置的航线，再加一行 D / H / H.S / V.S 遥测数字。航拍 vlog、城市风光、无人机测评用',
    params: [P.text('mode', '飞行模式', 'N 普通'), P.num('alt', '高度', 120, 10, 500, 1, 'm'), P.num('dist', '距离', 860, 0, 8000, 10, 'm'), P.num('spd', '水平速度', 12, 0, 25, 0.1, 'm/s'), P.accent('#FFFFFF')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFFFFF')
      const k = m.k(0, 0.6, E.out3)
      if (k <= 0) return
      const top = m.P ? h * 0.125 : h * 0.06
      const bot = m.P ? h * 0.78 : h * 0.94
      const ramp = m.k(0, 3, E.io2)
      const alt = m.n('alt', 120) * (0.7 + 0.3 * ramp) + Math.sin(m.t * 0.6) * 0.8
      const spd = m.n('spd', 12) * ramp + Math.sin(m.t * 1.3) * 0.2
      const dist = m.n('dist', 860) * (0.85 + 0.15 * ramp) + m.t * spd * 0.3
      const head = 38 + Math.sin(m.t * 0.25) * 22
      const fs = m.P ? u * 2.8 : u * 2.2
      c.save()
      c.globalAlpha = m.A * k
      // 顶栏
      c.fillStyle = lin(c, 0, top - fs * 2, 0, top + fs * 2.4, ['rgba(0,0,0,0.6)', 'rgba(0,0,0,0)'])
      c.fillRect(0, top - fs * 2, w, fs * 4.4)
      c.restore()
      const ty = top + fs * 0.4
      pill(c, m.s('mode'), z.L, ty, { size: fs * 0.85, bg: 'rgba(30,200,120,0.9)', color: '#FFFFFF', weight: 800, a: k })
      const sats = 18
      mono(c, `GPS ${sats}`, w / 2 - fs * 4, ty, fs * 0.85, { a: k })
      for (let i = 0; i < 5; i++) fillRR(c, w / 2 + fs * 1 + i * fs * 0.45, ty + fs * 0.4 - fs * (0.25 + i * 0.15), fs * 0.3, fs * (0.25 + i * 0.15), fs * 0.06, i < 4 ? acc : 'rgba(255,255,255,0.3)')
      mono(c, 'HD', w / 2 + fs * 3.6, ty, fs * 0.7, { a: k, align: 'left' })
      c.save()
      c.globalAlpha = m.A * k
      battery(c, z.R - fs * 4.6, ty, fs * 0.75, 0.76, '#FFFFFF')
      c.restore()
      mono(c, '76%', z.R, ty, fs * 0.8, { align: 'right', a: k })
      // 准星
      const cx = w / 2
      const cy = (top + bot) / 2
      shadow(c, HALO, u)
      c.strokeStyle = rgba(acc, 0.9)
      c.lineWidth = Math.max(1.5, u * 0.25)
      circle(c, cx, cy, u * 1.4)
      c.stroke()
      line(c, cx - u * 9, cy, cx - u * 3, cy, rgba(acc, 0.9), Math.max(1.5, u * 0.25))
      line(c, cx + u * 3, cy, cx + u * 9, cy, rgba(acc, 0.9), Math.max(1.5, u * 0.25))
      noShadow(c)
      // 高度 / 速度带
      const tapeH = (bot - top) * (m.P ? 0.3 : 0.42)
      const lx = z.L + u * 6
      const rx = z.R - u * 6
      c.save()
      c.globalAlpha = m.A * k
      shadow(c, HALO, u * 0.6)
      tape(c, lx, cy, tapeH, alt, 2, u * 1.2, false, u, '#FFFFFF')
      tape(c, rx, cy, tapeH, spd * 3.6, 1, u * 1.6, true, u, '#FFFFFF')
      noShadow(c)
      c.restore()
      const box = (x: number, s: string, lab: string, right: boolean): void => {
        const bw = fs * 4.6
        const bx = right ? x - u * 0.5 : x - bw + u * 0.5
        fillRR(c, bx, cy - fs * 0.9, bw, fs * 1.8, fs * 0.3, rgba(INK, 0.85))
        strokeRR(c, bx, cy - fs * 0.9, bw, fs * 1.8, fs * 0.3, rgba(acc, 0.7), 1)
        text(c, s, bx + bw / 2, cy, { size: fs * 0.95, weight: 800, fam: 'num', color: '#FFFFFF', a: k })
        text(c, lab, bx + bw / 2, cy - tapeH / 2 - fs * 0.8, { size: fs * 0.7, weight: 800, fam: 'mono', color: rgba(acc, 0.8), a: k })
      }
      box(lx, alt.toFixed(1), 'ALT m', false)
      box(rx, (spd * 3.6).toFixed(1), 'km/h', true)
      // 航向带
      const cw = m.P ? z.W * 0.8 : z.W * 0.42
      const cy2 = bot - fs * 1.2
      c.save()
      c.globalAlpha = m.A * k
      c.beginPath()
      c.rect(cx - cw / 2, cy2 - fs * 2, cw, fs * 3)
      c.clip()
      const pxDeg = cw / 120
      c.beginPath()
      for (let d = Math.floor((head - 70) / 5) * 5; d <= head + 70; d += 5) {
        const x = cx + (d - head) * pxDeg
        const big = d % 45 === 0
        c.moveTo(x, cy2)
        c.lineTo(x, cy2 - fs * (big ? 0.8 : d % 15 === 0 ? 0.5 : 0.25))
        if (big) {
          const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
          text(c, names[(((d / 45) % 8) + 8) % 8], x, cy2 - fs * 1.4, { size: fs * 0.85, weight: 800, fam: 'mono', color: d % 90 === 0 ? '#FFD34D' : '#FFFFFF', shadow: HALO, blur: u * 0.5 })
        }
      }
      c.strokeStyle = 'rgba(255,255,255,0.75)'
      c.lineWidth = Math.max(1, u * 0.15)
      c.stroke()
      c.restore()
      c.beginPath()
      c.moveTo(cx, cy2 + fs * 0.15)
      c.lineTo(cx - fs * 0.4, cy2 + fs * 0.75)
      c.lineTo(cx + fs * 0.4, cy2 + fs * 0.75)
      c.closePath()
      c.fillStyle = '#FFD34D'
      c.fill()
      mono(c, `${Math.round((head + 360) % 360)}°`, cx, cy2 + fs * 1.4, fs * 0.8, { a: k })
      // 小地图
      const mw = m.P ? z.W * 0.34 : z.W * 0.17
      const mx = z.L
      const my = bot - mw - fs * (m.P ? 3.4 : 4.2)
      c.save()
      c.globalAlpha = m.A * k
      glass(c, mx, my, mw, mw, mw * 0.5, { a: 0.75, tint: '#0D1A14' })
      c.beginPath()
      c.arc(mx + mw / 2, my + mw / 2, mw / 2 - 1, 0, TAU)
      c.clip()
      c.beginPath()
      for (let i = 1; i < 6; i++) {
        c.moveTo(mx + (mw * i) / 6, my)
        c.lineTo(mx + (mw * i) / 6, my + mw)
        c.moveTo(mx, my + (mw * i) / 6)
        c.lineTo(mx + mw, my + (mw * i) / 6)
      }
      c.strokeStyle = 'rgba(120,255,190,0.12)'
      c.lineWidth = 1
      c.stroke()
      const hx = mx + mw * 0.3
      const hy = my + mw * 0.72
      const path: Pt[] = []
      for (let i = 0; i <= 30; i++) {
        const f = i / 30
        path.push([hx + f * mw * 0.4 + Math.sin(f * 5) * mw * 0.05, hy - f * mw * 0.45 + Math.sin(f * 3) * mw * 0.04])
      }
      const tip = polyline(c, path, m.k(0.3, 2.5, E.io2), '#5CFFB0', Math.max(1.5, u * 0.3), true)
      c.restore()
      text(c, 'H', hx, hy, { size: fs * 0.8, weight: 900, fam: 'mono', color: '#FFD34D', a: k })
      c.save()
      c.translate(tip[0], tip[1])
      c.rotate(((head - 90) * Math.PI) / 180 + Math.PI / 2)
      c.beginPath()
      c.moveTo(0, -fs * 0.6)
      c.lineTo(fs * 0.4, fs * 0.4)
      c.lineTo(0, fs * 0.15)
      c.lineTo(-fs * 0.4, fs * 0.4)
      c.closePath()
      c.fillStyle = '#FF5A3C'
      c.fill()
      c.restore()
      // 遥测
      const tel = `D ${Math.round(dist)}m   H ${alt.toFixed(0)}m   H.S ${spd.toFixed(1)}m/s   V.S 0.0m/s`
      mono(c, tel, mx + mw + u * 3, my + mw * (m.P ? 0.5 : 0.85), fs * 0.8, { align: 'left', a: k, maxW: z.R - mx - mw - u * 3 })
    }
  }),

  motion({
    id: 'sh-camera-mark',
    name: '相机水印边框',
    cat: 'shoot',
    sec: 6,
    build: 1.6,
    note: '照片「相机水印」边框：画面四周收进一圈白色相纸边，底部白条从下面推上来，左边粗体相机型号 + 细字镜头名，中间一道细竖线，右边一行拍摄参数（焦距 · 光圈 · 快门 · ISO）和日期地点，右下角一个品牌圆标。摄影作品展示、街拍合集、器材分享用',
    params: [
      P.text('model', '机型', 'ALPHA 7C II'),
      P.text('lens', '镜头', 'FE 35mm F1.8'),
      P.text('exif', '参数', '35mm  f/1.8  1/250s  ISO100'),
      P.text('meta', '日期地点', '2026.10.01  ·  杭州 西湖'),
      P.pick('paper', '边框色', 'white', [['white', '白色'], ['black', '黑色']]),
      P.accent('#E3242B')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#E3242B')
      const k = m.k(0, 0.7, E.out4)
      if (k <= 0) return
      const dark = m.s('paper', 'white') === 'black'
      const paper = dark ? '#0E0E10' : '#FBFAF7'
      const inkC = dark ? '#F4F4F4' : '#141414'
      const sub = dark ? 'rgba(255,255,255,0.55)' : 'rgba(20,20,20,0.55)'
      const bd = u * 2.2 * k
      const barH = (m.P ? h * 0.1 : h * 0.15) * E.out3(m.k(0.2, 0.7))
      c.save()
      c.beginPath()
      c.rect(0, 0, w, h)
      c.rect(bd, bd, w - bd * 2, h - bd - Math.max(bd, barH))
      c.fillStyle = paper
      c.fill('evenodd')
      c.restore()
      // 照片和白边之间一道极淡的阴影线
      strokeRR(c, bd, bd, w - bd * 2, h - bd - Math.max(bd, barH), 0, dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)', 1)
      const kt = m.k(0.7, 0.6)
      if (barH < u) return
      const by = h - barH / 2
      const fs = m.P ? u * 3.4 : u * 3
      const L = bd + u * 3
      const R = w - bd - u * 3
      text(c, m.s('model'), L, by - fs * 0.45, { size: fs * 1.05, weight: 900, fam: 'en', color: inkC, align: 'left', a: kt, maxW: w * 0.4 })
      text(c, m.s('lens'), L, by + fs * 0.75, { size: fs * 0.62, weight: 600, fam: 'en', color: sub, align: 'left', a: kt, maxW: w * 0.4 })
      const ex = m.s('exif')
      const ew = Math.min(w * 0.42, measure(c, ex, { size: fs * 0.78, weight: 800, fam: 'num' }))
      const rx = R - fs * 2.6
      text(c, ex, rx, by - fs * 0.45, { size: fs * 0.78, weight: 800, fam: 'num', color: inkC, align: 'right', a: kt, maxW: w * 0.42 })
      text(c, m.s('meta'), rx, by + fs * 0.75, { size: fs * 0.58, weight: 600, color: sub, align: 'right', a: kt, maxW: w * 0.42 })
      line(c, rx - ew - fs * 0.9, by - fs * 1, rx - ew - fs * 0.9, by + fs * 1.1, dark ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.25)', Math.max(1, u * 0.15))
      // 品牌圆标
      const lr = fs * 0.95
      const kl = m.k(0.9, 0.5, E.outBack)
      dot(c, R - lr, by, lr * kl, acc)
      text(c, m.s('model').trim().charAt(0) || 'A', R - lr, by + lr * 0.05, { size: lr * 1.05 * kl, weight: 900, fam: 'en', color: '#FFFFFF', a: kt })
    }
  }),

  motion({
    id: 'sh-camera-move',
    name: '运镜示意',
    cat: 'shoot',
    sec: 6,
    build: 1.4,
    note: '运镜方式示意图：俯视网格上一个拍摄主体，一台小相机按选定的运镜方式反复演示——推（靠近）、拉（后退）、摇（原地转向）、移（横向平移）、环绕（绕主体转圈）、升降（侧视上下），相机后面拖一条淡淡的轨迹、视野锥跟着转，旁边大字写运镜名、英文和一句效果说明。分镜讲解、运镜教程、拍摄脚本用',
    params: [
      P.pick('mv', '运镜', 'orbit', [['push', '推 Push In'], ['pull', '拉 Pull Out'], ['pan', '摇 Pan'], ['track', '移 Truck'], ['orbit', '环绕 Orbit'], ['crane', '升降 Crane']]),
      P.text('note', '说明（留空用默认）', ''),
      P.accent(AMBER)
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', AMBER)
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const mv = m.s('mv', 'orbit')
      const info: Record<string, [string, string, string]> = {
        push: ['推', 'PUSH IN', '镜头靠近主体，情绪逐渐聚焦'],
        pull: ['拉', 'PULL OUT', '镜头远离主体，交代环境与孤独感'],
        pan: ['摇', 'PAN', '机位不动左右转，跟随视线扫过场景'],
        track: ['移', 'TRUCK', '镜头横向平移，空间有流动的纵深'],
        orbit: ['环绕', 'ORBIT', '绕主体转圈，突出人物、制造高级感'],
        crane: ['升降', 'CRANE', '镜头垂直升起，从细节过渡到全景']
      }
      const [zh, en, d0] = info[mv] ?? info.orbit
      const S = m.P ? z.W : Math.min(h * 0.7, z.W * 0.5)
      const x0 = m.P ? z.L : z.L + u * 2
      const y0 = m.P ? h * 0.2 : h * 0.5 - S / 2
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, x0, y0, S, S, u * 2, { a: 0.86, tint: '#0D1016' })
      c.beginPath()
      for (let i = 1; i < 8; i++) {
        c.moveTo(x0 + (S * i) / 8, y0 + u)
        c.lineTo(x0 + (S * i) / 8, y0 + S - u)
        c.moveTo(x0 + u, y0 + (S * i) / 8)
        c.lineTo(x0 + S - u, y0 + (S * i) / 8)
      }
      c.strokeStyle = 'rgba(255,255,255,0.05)'
      c.lineWidth = 1
      c.stroke()
      c.restore()
      const cx = x0 + S / 2
      const cy = y0 + S * (mv === 'crane' ? 0.62 : 0.42)
      const cs = S * 0.06
      // 相机位置 & 朝向（ph 0..1 循环，来回）
      const ph = E.ioSine(Math.abs(fract(m.t / 3.2) * 2 - 1))
      const pose = (p: number): [number, number, number] => {
        switch (mv) {
          case 'push':
            return [cx, cy + S * lerp(0.42, 0.16, p), -Math.PI / 2]
          case 'pull':
            return [cx, cy + S * lerp(0.16, 0.44, p), -Math.PI / 2]
          case 'pan':
            return [cx, cy + S * 0.36, -Math.PI / 2 + lerp(-0.6, 0.6, p)]
          case 'track':
            return [cx + S * lerp(-0.32, 0.32, p), cy + S * 0.34, -Math.PI / 2]
          case 'crane':
            return [cx - S * 0.32, cy - S * lerp(0, 0.42, p), lerp(0, 0.75, p)]
          default: {
            const a = Math.PI / 2 + p * Math.PI * 1.3
            return [cx + Math.cos(a) * S * 0.3, cy + Math.sin(a) * S * 0.3, a + Math.PI]
          }
        }
      }
      // 轨迹
      const trail: Pt[] = []
      for (let i = 0; i <= 40; i++) {
        const [px, py] = pose(i / 40)
        trail.push([px, py])
      }
      c.save()
      c.setLineDash([u * 0.8, u * 0.8])
      polyline(c, trail, kIn, rgba(acc, 0.55), Math.max(1, u * 0.22), true)
      c.restore()
      // 主体
      if (mv === 'crane') {
        // 侧视：地面 + 人
        line(c, x0 + u * 2, cy + S * 0.12, x0 + S - u * 2, cy + S * 0.12, 'rgba(255,255,255,0.35)', Math.max(1, u * 0.2))
        figure(c, cx + S * 0.12, cy - S * 0.1, S * 0.22, '#C9D0DC')
      } else {
        c.beginPath()
        c.ellipse(cx, cy, cs * 1.2, cs * 0.55, 0, 0, TAU)
        c.fillStyle = '#4A5160'
        c.fill()
        dot(c, cx, cy, cs * 0.5, '#AEB6C6')
      }
      const [px, py, pa] = pose(ph)
      // 视野锥
      c.save()
      c.translate(px, py)
      c.rotate(pa)
      c.beginPath()
      c.moveTo(cs * 0.5, 0)
      c.lineTo(S * 0.5, -S * 0.2)
      c.lineTo(S * 0.5, S * 0.2)
      c.closePath()
      c.fillStyle = lin(c, 0, 0, S * 0.5, 0, [rgba(acc, 0.35), rgba(acc, 0)])
      c.fill()
      c.restore()
      camTop(c, px, py, cs * 1.3, pa, acc)
      // 文案
      const ix = m.P ? w / 2 : x0 + S + (z.R - x0 - S) / 2
      const iy = m.P ? y0 + S + u * 12 : h * 0.44
      const big = m.P ? u * 12 : u * 11
      const kt = m.k(0.3, 0.6, E.out3)
      if (!m.P) {
        const pw = z.R - x0 - S - u * 3
        c.save()
        c.globalAlpha = m.A * kt
        glass(c, ix - pw / 2, iy - big * 0.8, pw, big * 2.5, u * 1.8, { a: 0.72, tint: INK })
        c.restore()
      }
      text(c, zh, ix, iy + (1 - kt) * u * 3, { size: big, weight: 900, color: '#FFFFFF', a: kt, shadow: HALO, blur: u * 1.5 })
      text(c, en, ix, iy + big * 0.78, { size: big * 0.22, weight: 800, fam: 'en', color: acc, a: kt, ls: big * 0.06, shadow: HALO, blur: u })
      const note = m.s('note') || d0
      const ns = m.P ? u * 3.2 : u * 2.6
      text(c, note, ix, iy + big * 1.25, { size: ns, weight: 700, color: 'rgba(255,255,255,0.88)', a: m.k(0.6, 0.6), shadow: HALO, blur: u, maxW: m.P ? z.W : z.R - x0 - S - u * 4 })
    }
  }),

  motion({
    id: 'sh-storyboard',
    name: '分镜脚本',
    cat: 'shoot',
    sec: 8,
    build: 3,
    note: '手绘分镜脚本：三张米白色分镜纸卡依次摊开，每格里是铅笔速写（远景地平线 + 小人、中景半身、特写眼睛），画面上画着运镜箭头；格子上方镜号 01 / 02 / 03，下方手写景别、时长和画面说明，铅笔线是一笔一笔画出来的。拍摄前期、分镜讲解、脚本展示用',
    params: [
      P.text('s1', '镜头 1', '远景 · 3s · 主角走进画面'),
      P.text('s2', '镜头 2', '中景 · 2s · 回头看镜头'),
      P.text('s3', '镜头 3', '特写 · 2s · 眼神里有光'),
      P.text('title', '标题', 'STORYBOARD'),
      P.accent('#E4572E')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#E4572E')
      const kIn = m.k(0, 0.4)
      if (kIn <= 0) return
      // 竖屏：三张横向卡片上下排（左画面右文字）；横屏：三张竖卡并排（上画面下文字）
      const vert = m.P
      const cw = vert ? z.W : (z.W - u * 6) / 3
      const fw = vert ? cw * 0.5 : cw * 0.88
      const fh = fw * (9 / 16)
      const ch = vert ? fh + cw * 0.11 : cw * 0.86
      const pencil = '#3B3A36'
      const shots = [m.s('s1'), m.s('s2'), m.s('s3')]
      for (let i = 0; i < 3; i++) {
        const ki = m.k(0.2 + i * 0.35, 0.5, E.out3)
        if (ki <= 0) continue
        const x = vert ? z.L : z.L + i * (cw + u * 3)
        const y = vert ? h * 0.19 + i * (ch + u * 3) : h * 0.5 - ch / 2 + u * 2
        const rot = (i - 1) * 0.015 * (1 - ki * 0.3)
        c.save()
        c.translate(x + cw / 2, y + ch / 2 + (1 - ki) * u * 6)
        c.rotate(rot + (1 - ki) * 0.2)
        c.globalAlpha = m.A * ki
        const px = -cw / 2
        const py = -ch / 2
        shadow(c, 'rgba(0,0,0,0.4)', u * 2, u * 0.8)
        fillRR(c, px, py, cw, ch, u * 0.6, '#F5F0E4')
        noShadow(c)
        // 镜号
        const ns = vert ? cw * 0.042 : cw * 0.06
        const fx = vert ? px + cw * 0.04 : -fw / 2
        const fy = vert ? py + cw * 0.075 : py + ch * 0.13
        text(c, String(i + 1).padStart(2, '0'), fx, py + (fy - py) * 0.5, { size: ns, weight: 900, fam: 'num', color: acc, align: 'left' })
        text(c, 'SHOT', fx + ns * 1.5, py + (fy - py) * 0.5, { size: ns * 0.58, weight: 800, fam: 'en', color: 'rgba(60,58,54,0.6)', align: 'left' })
        strokeRR(c, fx, fy, fw, fh, 0, pencil, Math.max(1, u * 0.2))
        c.save()
        c.beginPath()
        c.rect(fx, fy, fw, fh)
        c.clip()
        const kd = m.k(0.45 + i * 0.35, 1, E.io2)
        const lw = Math.max(1, u * 0.18)
        const col = rgba(pencil, 0.85)
        if (i === 0) {
          polyline(c, [[fx, fy + fh * 0.62], [fx + fw * 0.3, fy + fh * 0.55], [fx + fw * 0.55, fy + fh * 0.6], [fx + fw, fy + fh * 0.5]], kd, col, lw, true)
          polyline(c, [[fx + fw * 0.08, fy + fh * 0.62], [fx + fw * 0.22, fy + fh * 0.35], [fx + fw * 0.34, fy + fh * 0.56]], kd, col, lw)
          figure(c, fx + fw * 0.66, fy + fh * 0.42, fh * 0.28, rgba(pencil, 0.75 * kd))
          if (kd > 0.6) {
            c.save()
            c.globalAlpha *= (kd - 0.6) / 0.4
            line(c, fx + fw * 0.25, fy + fh * 0.84, fx + fw * 0.55, fy + fh * 0.84, acc, Math.max(1.5, u * 0.3))
            c.beginPath()
            c.moveTo(fx + fw * 0.58, fy + fh * 0.84)
            c.lineTo(fx + fw * 0.54, fy + fh * 0.8)
            c.lineTo(fx + fw * 0.54, fy + fh * 0.88)
            c.closePath()
            c.fillStyle = acc
            c.fill()
            c.restore()
          }
        } else if (i === 1) {
          figure(c, fx + fw * 0.5, fy + fh * 0.18, fh * 1.6, rgba(pencil, 0.12 + 0.12 * kd))
          c.strokeStyle = col
          c.lineWidth = lw
          const pts: Pt[] = []
          for (let j = 0; j <= 24; j++) {
            const a = (j / 24) * TAU
            pts.push([fx + fw * 0.5 + Math.cos(a) * fh * 0.1, fy + fh * 0.36 + Math.sin(a) * fh * 0.13])
          }
          polyline(c, pts, kd, col, lw, true)
          polyline(c, [[fx + fw * 0.3, fy + fh], [fx + fw * 0.33, fy + fh * 0.66], [fx + fw * 0.5, fy + fh * 0.58], [fx + fw * 0.67, fy + fh * 0.66], [fx + fw * 0.7, fy + fh]], kd, col, lw, true)
          // 斜线排线阴影
          c.beginPath()
          for (let j = 0; j < 7 * kd; j++) {
            c.moveTo(fx + fw * (0.75 + j * 0.03), fy + fh * 0.2)
            c.lineTo(fx + fw * (0.68 + j * 0.03), fy + fh * 0.5)
          }
          c.strokeStyle = rgba(pencil, 0.35)
          c.stroke()
        } else {
          // 特写：眼睛
          const ex = fx + fw * 0.5
          const ey = fy + fh * 0.5
          const eye: Pt[] = []
          for (let j = 0; j <= 30; j++) {
            const t = j / 30
            eye.push([ex - fw * 0.32 + t * fw * 0.64, ey - Math.sin(t * Math.PI) * fh * 0.22])
          }
          for (let j = 30; j >= 0; j--) {
            const t = j / 30
            eye.push([ex - fw * 0.32 + t * fw * 0.64, ey + Math.sin(t * Math.PI) * fh * 0.16])
          }
          polyline(c, eye, kd, col, lw * 1.2, true)
          if (kd > 0.5) {
            const ka = (kd - 0.5) / 0.5
            c.save()
            c.globalAlpha *= ka
            dot(c, ex, ey - fh * 0.02, fh * 0.15, rgba(pencil, 0.75))
            dot(c, ex + fh * 0.05, ey - fh * 0.07, fh * 0.035, '#F5F0E4')
            polyline(c, [[ex - fw * 0.34, ey - fh * 0.3], [ex, ey - fh * 0.38], [ex + fw * 0.32, ey - fh * 0.3]], 1, rgba(pencil, 0.6), lw, true)
            c.restore()
          }
        }
        c.restore()
        // 说明
        const fs = vert ? cw * 0.04 : cw * 0.052
        const parts = shots[i].split(/\s*[·|｜]\s*/)
        const tx = vert ? fx + fw + cw * 0.04 : fx
        const tw = vert ? px + cw - cw * 0.04 - tx : fw
        const ty = vert ? fy + fs * 0.9 : fy + fh + ch * 0.08
        pill(c, parts[0] ?? '', tx, ty, { size: fs * 0.85, bg: rgba(acc, 0.14), color: acc, weight: 800, r: fs * 0.3 })
        if (parts[1]) text(c, parts[1], tx + tw, ty, { size: fs * 0.85, weight: 800, fam: 'num', color: pencil, align: 'right' })
        text(c, parts.slice(2).join(' · ') || shots[i], tx, ty + fs * 1.8, { size: fs, weight: 400, fam: 'hand', color: pencil, align: 'left', maxW: tw, a: m.k(0.7 + i * 0.35, 0.4) })
        c.beginPath()
        for (let j = 0; j < (vert ? 3 : 2); j++) {
          c.moveTo(tx, ty + fs * (2.8 + j * 1.3))
          c.lineTo(tx + tw, ty + fs * (2.8 + j * 1.3))
        }
        c.strokeStyle = 'rgba(60,58,54,0.15)'
        c.lineWidth = 1
        c.stroke()
        c.restore()
      }
      const ts = m.P ? u * 4.2 : u * 3.2
      text(c, m.s('title'), m.P ? w / 2 : z.L, m.P ? h * 0.155 : h * 0.5 - ch / 2 - ts * 0.9, { size: ts, weight: 900, fam: 'en', color: '#FFFFFF', align: m.P ? 'center' : 'left', a: kIn, shadow: HALO, blur: u * 1.5, ls: ts * 0.15 })
    }
  })
]

// ── D：画幅 / ISO 噪点 / 收音 / 延时 / 花絮 / 测光表 / 器材清单 ─────────────────

const SHOOT_D: MotionAssetDef[] = [
  motion({
    id: 'sh-aspect-ratio',
    name: '画幅比例切换',
    cat: 'shoot',
    sec: 8,
    build: 4.5,
    note: '画幅比例演示：画面上的取景遮幅在 2.39:1 宽银幕、16:9、4:3、1:1、9:16 之间一档一档平滑切换（遮幅是半透明黑，边缘一道细白线），正中大字显示当前比例，下方一排比例小图标同步高亮，并写出每种画幅的典型用途。画幅讲解、电影感教程、多平台出片用',
    params: [P.text('title', '标题', '画幅比例'), P.pick('hold', '最后停在', '2.39', [['2.39', '2.39:1'], ['1.78', '16:9'], ['1.33', '4:3'], ['1', '1:1'], ['0.5625', '9:16']]), P.accent(AMBER)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', AMBER)
      const kIn = m.k(0, 0.5)
      if (kIn <= 0) return
      const list: Array<[number, string, string]> = [
        [2.39, '2.39:1', '电影宽银幕'],
        [16 / 9, '16:9', '横屏视频 · 电视'],
        [4 / 3, '4:3', '复古 · 早期电视'],
        [1, '1:1', '社交方图'],
        [9 / 16, '9:16', '竖屏短视频']
      ]
      const hold = Math.max(0, list.findIndex((r) => Math.abs(r[0] - Number(m.s('hold', '2.39'))) < 0.02))
      const steps = list.length - 1 + hold
      const pos = Math.min(steps, Math.max(0, (m.T - 0.6) / 0.75))
      const seq = (i: number): number => (i <= list.length - 1 ? i : 2 * (list.length - 1) - i)
      const a = seq(Math.floor(pos))
      const b = seq(Math.min(steps, Math.floor(pos) + 1))
      const e = pos >= steps ? 0 : E.io4(fract(pos))
      const ratio = Math.exp(lerp(Math.log(list[a][0]), Math.log(list[b][0]), e))
      const cur = e < 0.5 ? a : b
      // 在可用区域里放下这个比例的最大框
      const aw = w
      const ah = m.P ? h * 0.8 : h
      const ay = m.P ? h * 0.06 : 0
      let fw = aw
      let fh = aw / ratio
      if (fh > ah) {
        fh = ah
        fw = ah * ratio
      }
      const fx = (w - fw) / 2
      const fy = ay + (ah - fh) / 2
      c.save()
      c.globalAlpha = m.A * kIn * 0.82
      c.beginPath()
      c.rect(0, 0, w, h)
      c.rect(fx, fy, fw, fh)
      c.fillStyle = '#050608'
      c.fill('evenodd')
      c.restore()
      strokeRR(c, fx, fy, fw, fh, 0, rgba('#FFFFFF', 0.7 * kIn), Math.max(1, u * 0.18))
      const big = m.P ? u * 11 : u * 10
      text(c, list[cur][1], w / 2, fy + fh / 2 - big * 0.1, { size: big, weight: 800, fam: 'num', color: '#FFFFFF', a: kIn, shadow: HALO, blur: u * 2 })
      text(c, list[cur][2], w / 2, fy + fh / 2 + big * 0.62, { size: big * 0.26, weight: 700, color: acc, a: kIn, shadow: HALO, blur: u })
      // 底部比例图标
      const iy = m.P ? h * 0.9 : fy + fh - u * 7
      const ih = m.P ? u * 5 : u * 4
      const iws = list.map(([r]) => ih * Math.min(r, 2.39) * 0.8)
      const tot = iws.reduce((s, v) => s + v, 0) + u * 3 * (list.length - 1)
      let ix = w / 2 - tot / 2
      list.forEach(([, s], i) => {
        const on = i === cur
        const iw = iws[i]
        const ihh = ih * 0.8
        strokeRR(c, ix, iy - ihh / 2, iw, ihh, u * 0.3, on ? acc : 'rgba(255,255,255,0.5)', Math.max(1, u * (on ? 0.3 : 0.15)))
        if (on) fillRR(c, ix, iy - ihh / 2, iw, ihh, u * 0.3, rgba(acc, 0.2))
        text(c, s, ix + iw / 2, iy + ihh / 2 + u * 1.8, { size: u * 1.6, weight: 700, fam: 'num', color: on ? acc : 'rgba(255,255,255,0.6)', a: kIn })
        ix += iw + u * 3
      })
      const ts = m.P ? u * 4.2 : u * 3.2
      text(c, m.s('title'), z.L, m.P ? h * 0.15 : h * 0.07, { size: ts, weight: 900, color: '#FFFFFF', align: 'left', a: kIn, shadow: HALO, blur: u * 1.5, ls: ts * 0.08 })
    }
  }),

  motion({
    id: 'sh-iso-noise',
    name: 'ISO 噪点对比',
    cat: 'shoot',
    sec: 7,
    build: 2.4,
    note: '感光度画质对比：四块放大到 200% 的局部样张（同一片渐变暗部 + 一个灰色色卡）并排出现，ISO 100 干净、800 有细颗粒、3200 颗粒变粗带彩噪、12800 满屏彩色噪点，噪点每帧都在跳动；每块上方写 ISO，下方一条「画质」评分条递减。高感测试、夜拍讲解、相机评测用',
    params: [P.text('title', '标题', 'ISO 与噪点'), P.text('list', '四档 ISO', '100,800,3200,12800'), P.accent(AMBER)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', AMBER)
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const raw = m.s('list').split(/[,，、\s]+/).filter(Boolean)
      const isos = [0, 1, 2, 3].map((i) => Number(raw[i]) || [100, 800, 3200, 12800][i])
      const cols = m.P ? 2 : 4
      const gap = u * 2.5
      const tw = (z.W - gap * (cols - 1)) / cols
      const th = tw * (m.P ? 0.95 : 0.8)
      const y0 = m.P ? h * 0.22 : h * 0.5 - th / 2
      const fr = Math.floor(m.t * 20)
      isos.forEach((iso, i) => {
        const ki = m.k(0.2 + i * 0.18, 0.45, E.out3)
        if (ki <= 0) return
        const col = i % cols
        const row = Math.floor(i / cols)
        const x = z.L + col * (tw + gap)
        const y = y0 + row * (th + u * 9) + (1 - ki) * u * 3
        const lv = clamp(Math.log2(iso / 100) / 7)
        c.save()
        c.globalAlpha = m.A * ki
        shadow(c, 'rgba(0,0,0,0.5)', u * 1.5)
        fillRR(c, x, y, tw, th, u * 1, '#000')
        noShadow(c)
        c.beginPath()
        c.rect(x, y, tw, th)
        c.clip()
        // 样张：暗部渐变 + 色卡
        c.fillStyle = lin(c, x, y, x + tw, y + th, ['#3C4658', '#1A1E27', '#07080B'])
        c.fillRect(x, y, tw, th)
        fillRR(c, x + tw * 0.12, y + th * 0.18, tw * 0.34, th * 0.34, u * 0.4, '#7A7F88')
        fillRR(c, x + tw * 0.52, y + th * 0.18, tw * 0.34, th * 0.34, u * 0.4, '#A23B3B')
        fillRR(c, x + tw * 0.12, y + th * 0.58, tw * 0.74, th * 0.12, u * 0.3, lin(c, x, 0, x + tw, 0, ['#0B0C0F', '#C9CED8']))
        // 噪点：亮度颗粒 + 彩噪
        const n = Math.round(80 + lv * 900)
        const ps = Math.max(1, u * (0.15 + lv * 0.35))
        c.translate(x, y)
        grain(c, tw, th, fr + i * 31, n, ps, `rgba(255,255,255,${0.08 + lv * 0.22})`)
        grain(c, tw, th, fr + i * 57, n, ps, `rgba(0,0,0,${0.15 + lv * 0.3})`)
        if (lv > 0.3) {
          grain(c, tw, th, fr + i * 71, Math.round(n * lv * 0.6), ps, `rgba(255,60,90,${0.12 + lv * 0.25})`)
          grain(c, tw, th, fr + i * 83, Math.round(n * lv * 0.6), ps, `rgba(60,140,255,${0.12 + lv * 0.25})`)
          grain(c, tw, th, fr + i * 89, Math.round(n * lv * 0.4), ps, `rgba(80,255,120,${0.08 + lv * 0.2})`)
        }
        c.restore()
        const fs = m.P ? u * 3.2 : u * 2.4
        pill(c, `ISO ${iso}`, x + u * 1.5, y + fs * 1.3, { size: fs * 0.8, bg: rgba(INK, 0.8), color: '#FFFFFF', weight: 800, fam: 'num', a: ki })
        text(c, '200%', x + tw - u * 1.5, y + fs * 1.3, { size: fs * 0.6, weight: 700, fam: 'mono', color: 'rgba(255,255,255,0.6)', align: 'right', a: ki })
        const q = 1 - lv * 0.82
        const by = y + th + u * 2.6
        fillRR(c, x, by, tw, u * 0.8, u * 0.4, 'rgba(255,255,255,0.15)')
        fillRR(c, x, by, tw * q * m.k(0.6 + i * 0.18, 0.6), u * 0.8, u * 0.4, q > 0.6 ? AFG : q > 0.35 ? acc : REC)
        text(c, `画质 ${Math.round(q * 100)}`, x, by + u * 3, { size: fs * 0.7, weight: 700, color: 'rgba(255,255,255,0.8)', align: 'left', a: ki, shadow: HALO, blur: u })
      })
      const ts = m.P ? u * 4.4 : u * 3.4
      text(c, m.s('title'), w / 2, m.P ? h * 0.16 : y0 - ts * 1.2, { size: ts, weight: 900, color: '#FFFFFF', a: kIn, shadow: HALO, blur: u * 1.5, ls: ts * 0.08 })
    }
  }),

  motion({
    id: 'sh-audio-monitor',
    name: '收音监听面板',
    cat: 'shoot',
    sec: 7,
    build: 1.4,
    note: '现场收音监听：深色录音机面板，上面一条滚动的音频波形（过 -12dB 目标线的部分变黄、贴近 0dB 变红并亮起 CLIP 灯），右侧两根竖向 L / R 峰值电平表带峰值保持小横线，下方麦克风型号、采样率 48kHz / 24bit、增益旋钮读数和一颗闪烁的录音红点。采访收音、vlog 录音、器材测评用',
    params: [P.text('mic', '麦克风', 'RØDE Wireless PRO'), P.text('fmt', '格式', '48kHz · 24bit · WAV'), P.num('gain', '增益', 18, 0, 60, 1, 'dB'), P.accent('#3CE07A')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#3CE07A')
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const W = m.P ? z.W : Math.min(z.W * 0.66, u * 110)
      const H = W * (m.P ? 0.62 : 0.42)
      const x0 = w / 2 - W / 2
      const y0 = (m.P ? h * 0.44 : h * 0.52) - H / 2 + (1 - kIn) * u * 4
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, x0, y0, W, H, u * 2, { a: 0.9, tint: '#0D1013' })
      c.restore()
      const fs = W * 0.03
      // 语音包络：音节式起伏（真实时间驱动，向左滚动）
      const env = (t: number): number => {
        const syl = Math.pow(Math.max(0, Math.sin(t * 7.3) * Math.sin(t * 2.1 + 0.7)), 0.7)
        const pause = fract(t / 3.1) > 0.82 ? 0.08 : 1
        return clamp((0.12 + 0.8 * syl * (0.75 + 0.25 * hash(Math.floor(t * 9), 4))) * pause)
      }
      const gx = x0 + W * 0.05
      const gw = W * 0.72
      const gy = y0 + H * 0.12
      const gh = H * 0.5
      const mid = gy + gh / 2
      const dbY = (f: number): number => (gh / 2) * f
      const tgt = 0.5
      c.beginPath()
      c.moveTo(gx, mid - dbY(tgt))
      c.lineTo(gx + gw, mid - dbY(tgt))
      c.moveTo(gx, mid + dbY(tgt))
      c.lineTo(gx + gw, mid + dbY(tgt))
      c.strokeStyle = rgba(AMBER, 0.5)
      c.setLineDash([u * 0.6, u * 0.5])
      c.lineWidth = 1
      c.stroke()
      c.setLineDash([])
      text(c, '-12dB', gx + gw, mid - dbY(tgt) - fs * 0.6, { size: fs * 0.7, weight: 700, fam: 'mono', color: rgba(AMBER, 0.8), align: 'right' })
      const nb = 120
      const bw = gw / nb
      const ks = m.k(0.2, 0.8)
      const paths = [new Path2D(), new Path2D(), new Path2D()]
      for (let i = 0; i < nb * ks; i++) {
        const t = m.t - (nb - i) * 0.035
        const v = env(t) * (0.85 + 0.15 * hash(i + Math.floor(m.t * 28), 2))
        const hh = Math.max(1, dbY(v))
        const p = paths[v > 0.92 ? 2 : v > tgt ? 1 : 0]
        p.rect(gx + i * bw, mid - hh, Math.max(1, bw * 0.6), hh * 2)
      }
      c.fillStyle = acc
      c.fill(paths[0])
      c.fillStyle = '#FFD34D'
      c.fill(paths[1])
      c.fillStyle = '#FF4D4D'
      c.fill(paths[2])
      // L / R 电平表
      const mx = x0 + W * 0.82
      const mw = W * 0.045
      const lvNow = env(m.t)
      const clip = lvNow > 0.92
        ;['L', 'R'].forEach((s, j) => {
          const x = mx + j * mw * 1.6
          const lv = clamp(lvNow * (j ? 0.94 : 1) * ks)
          let peak = 0
          for (let q = 0; q < 12; q++) peak = Math.max(peak, env(m.t - q * 0.08) * (j ? 0.94 : 1))
          const segs = 20
          const sh2 = gh / segs
          for (let q = 0; q < segs; q++) {
            const f = (q + 1) / segs
            const yy = gy + gh - (q + 1) * sh2
            const colq = f > 0.9 ? '#FF4D4D' : f > 0.7 ? '#FFD34D' : acc
            fillRR(c, x, yy + sh2 * 0.15, mw, sh2 * 0.7, sh2 * 0.15, f <= lv ? colq : 'rgba(255,255,255,0.08)')
          }
          fillRR(c, x, gy + gh - gh * peak - u * 0.2, mw, u * 0.4, 0, '#FFFFFF')
          text(c, s, x + mw / 2, gy + gh + fs * 0.9, { size: fs * 0.8, weight: 800, fam: 'mono', color: 'rgba(255,255,255,0.7)' })
        })
      pill(c, 'CLIP', mx + mw * 1.3, gy - fs * 0.2, { size: fs * 0.6, bg: clip ? '#FF3B30' : 'rgba(255,255,255,0.08)', color: clip ? '#FFFFFF' : 'rgba(255,255,255,0.35)', weight: 900, fam: 'mono', align: 'center' })
      // 底部信息
      const iy = y0 + H * 0.8
      const on = fract(m.t * 0.9) < 0.6
      dot(c, gx + fs * 0.5, iy, fs * 0.42, on ? REC : rgba(REC, 0.25))
      text(c, 'REC', gx + fs * 1.3, iy, { size: fs * 0.85, weight: 900, fam: 'mono', color: '#FFFFFF', align: 'left' })
      text(c, m.s('mic'), gx + fs * 4.4, iy - fs * 0.45, { size: fs * 1.05, weight: 800, fam: 'en', color: '#FFFFFF', align: 'left', maxW: gw * 0.62 })
      text(c, m.s('fmt'), gx + fs * 4.4, iy + fs * 0.85, { size: fs * 0.75, weight: 700, fam: 'mono', color: 'rgba(255,255,255,0.55)', align: 'left', maxW: gw * 0.62 })
      // 增益旋钮
      const gain = m.n('gain', 18)
      const kr = x0 + W * 0.72
      const krr = H * 0.09
      const ga = -Math.PI * 1.25 + (gain / 60) * Math.PI * 1.5 * m.k(0.4, 0.8, E.outBack)
      dot(c, kr, iy, krr, radial(c, kr - krr * 0.3, iy - krr * 0.3, 0, krr * 1.2, ['#4A505B', '#16181D']))
      c.strokeStyle = rgba(acc, 0.9)
      c.lineWidth = Math.max(1.5, krr * 0.12)
      c.beginPath()
      c.arc(kr, iy, krr * 1.25, -Math.PI * 1.25, ga)
      c.stroke()
      line(c, kr, iy, kr + Math.cos(ga) * krr * 0.8, iy + Math.sin(ga) * krr * 0.8, '#FFFFFF', Math.max(1.5, krr * 0.12))
      text(c, `GAIN +${Math.round(gain)}dB`, kr + krr * 1.6, iy, { size: fs * 0.75, weight: 800, fam: 'mono', color: '#FFFFFF', align: 'left' })
    }
  }),

  motion({
    id: 'sh-timelapse',
    name: '延时摄影计时',
    cat: 'shoot',
    sec: 8,
    build: 1.5,
    note: '延时摄影指示：画面上方一道虚线弧形「太阳轨迹」，一颗太阳沿弧线从左往右快速划过（经过的弧变亮），右上角一只时钟指针飞快地转、时间数字一小时一小时往前跳，底部面板写拍摄间隔、已拍张数（计数滚动）、合成后时长和一条进度条，左上角 TIMELAPSE 标签带一圈旋转的进度环。日出日落、城市车流、云海延时用',
    params: [P.text('from', '开始时间', '17:20'), P.num('hours', '跨越小时', 3, 1, 12, 1, 'h'), P.num('interval', '间隔', 5, 1, 60, 1, 's'), P.accent(AMBER)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', AMBER)
      const kIn = m.k(0, 0.6)
      if (kIn <= 0) return
      const p = clamp((m.T - 0.4) / Math.max(1, m.D - 1.2))
      const hours = m.n('hours', 3)
      const iv = Math.max(1, m.n('interval', 5))
      const [hh0, mm0] = m.s('from', '17:20').split(/[:：]/).map((s) => Number(s) || 0)
      const mins = hh0 * 60 + mm0 + p * hours * 60
      const clock = `${pad2((mins / 60) % 24)}:${pad2(mins % 60)}`
      const shots = Math.floor((p * hours * 3600) / iv)
      const outSec = shots / 25
      // 太阳轨迹
      const ax = w / 2
      const R = m.P ? w * 0.42 : w * 0.36
      const ay = (m.P ? h * 0.42 : h * 0.62) + R * 0.35
      const a0 = Math.PI * 1.12
      const a1 = Math.PI * 1.88
      const an = lerp(a0, a1, p)
      c.save()
      c.globalAlpha = m.A * kIn
      c.setLineDash([u * 0.8, u * 0.9])
      c.strokeStyle = 'rgba(255,255,255,0.45)'
      c.lineWidth = Math.max(1, u * 0.2)
      c.beginPath()
      c.arc(ax, ay, R, a0, a1)
      c.stroke()
      c.setLineDash([])
      c.strokeStyle = rgba(acc, 0.95)
      c.lineWidth = Math.max(2, u * 0.4)
      c.beginPath()
      c.arc(ax, ay, R, a0, an)
      c.stroke()
      c.restore()
      const sx = ax + Math.cos(an) * R
      const sy = ay + Math.sin(an) * R
      c.save()
      c.globalCompositeOperation = 'lighter'
      glow(c, sx, sy, u * 9, acc, 0.6 * kIn)
      c.restore()
      dot(c, sx, sy, u * 2, '#FFF4D6')
      // 拖尾残影（延时感）
      for (let i = 1; i <= 5; i++) {
        const ai = an - i * 0.035
        if (ai < a0) break
        dot(c, ax + Math.cos(ai) * R, ay + Math.sin(ai) * R, u * (2 - i * 0.3), rgba('#FFF4D6', 0.5 - i * 0.09))
      }
      // 时钟
      const cr = m.P ? u * 7 : u * 6
      const ccx = z.R - cr
      const ccy = m.P ? h * 0.17 + cr : h * 0.1 + cr
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, ccx - cr, ccy - cr, cr * 2, cr * 2, cr, { a: 0.8, tint: INK })
      c.restore()
      c.beginPath()
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU
        c.moveTo(ccx + Math.cos(a) * cr * 0.78, ccy + Math.sin(a) * cr * 0.78)
        c.lineTo(ccx + Math.cos(a) * cr * 0.9, ccy + Math.sin(a) * cr * 0.9)
      }
      c.strokeStyle = 'rgba(255,255,255,0.6)'
      c.lineWidth = Math.max(1, u * 0.15)
      c.stroke()
      const ha = (mins / 720) * TAU - Math.PI / 2
      const ma = ((mins % 60) / 60) * TAU - Math.PI / 2
      line(c, ccx, ccy, ccx + Math.cos(ha) * cr * 0.45, ccy + Math.sin(ha) * cr * 0.45, '#FFFFFF', Math.max(2, u * 0.4))
      line(c, ccx, ccy, ccx + Math.cos(ma) * cr * 0.7, ccy + Math.sin(ma) * cr * 0.7, acc, Math.max(1.5, u * 0.25))
      dot(c, ccx, ccy, u * 0.5, '#FFFFFF')
      const fs = m.P ? u * 3.2 : u * 2.6
      text(c, clock, ccx - cr - fs * 0.6, ccy, { size: fs * 1.5, weight: 800, fam: 'num', color: '#FFFFFF', align: 'right', a: kIn, shadow: HALO, blur: u })
      // 左上标签
      const lx = z.L + fs * 1.1
      const ly = ccy
      c.strokeStyle = 'rgba(255,255,255,0.2)'
      c.lineWidth = Math.max(1.5, u * 0.3)
      circle(c, lx, ly, fs * 0.8)
      c.stroke()
      c.strokeStyle = acc
      c.beginPath()
      c.arc(lx, ly, fs * 0.8, m.t * 3, m.t * 3 + 1.6)
      c.stroke()
      mono(c, 'TIMELAPSE', lx + fs * 1.4, ly, fs * 0.85, { align: 'left', a: kIn, weight: 800 })
      // 底部面板
      const pw = m.P ? z.W : Math.min(z.W * 0.6, u * 100)
      const ph = fs * 5
      const px = w / 2 - pw / 2
      const py = m.P ? h * 0.62 : h * 0.86 - ph
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, px, py, pw, ph, fs * 0.6, { a: 0.82, tint: INK })
      c.restore()
      const cells: Array<[string, string]> = [
        ['间隔', `${iv}s`],
        ['已拍', `${shots} 张`],
        ['成片', `${outSec.toFixed(1)}s @25p`]
      ]
      const cw = pw / 3
      cells.forEach(([lab, val], i) => {
        const cx = px + cw * (i + 0.5)
        text(c, lab, cx, py + ph * 0.25, { size: fs * 0.7, weight: 700, color: rgba(acc, 0.9), a: kIn })
        text(c, val, cx, py + ph * 0.52, { size: fs * 1.1, weight: 800, fam: 'num', color: '#FFFFFF', a: kIn, maxW: cw * 0.9 })
      })
      fillRR(c, px + fs, py + ph * 0.8, pw - fs * 2, fs * 0.28, fs * 0.14, 'rgba(255,255,255,0.15)')
      fillRR(c, px + fs, py + ph * 0.8, (pw - fs * 2) * p, fs * 0.28, fs * 0.14, acc)
    }
  }),

  motion({
    id: 'sh-bts-tag',
    name: '幕后花絮标签',
    cat: 'shoot',
    sec: 6,
    build: 1.6,
    note: '「幕后花絮」角标条：左下角一盘电影胶片盘（金属轮辐、片卷厚度）滚进来并持续转动，从盘里拉出一截带齿孔的胶片带向右展开成标签底条，上面白色大字「幕后花絮」、强调色英文 BEHIND THE SCENES，末尾一枚 Day 几 / 第几场的小牌子，整个条带有一点胶片颗粒。拍摄花絮、片场 vlog、NG 合集用',
    params: [P.text('text', '主标题', '幕后花絮'), P.text('en', '英文', 'BEHIND THE SCENES'), P.text('tag', '小牌', 'DAY 03'), P.accent('#FFB547')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFB547')
      const R = m.P ? u * 10 : u * 8.5
      const cy = z.low - (m.P ? 0 : R * 0.3)
      const kr = m.k(0, 0.7, E.out3)
      if (kr <= 0) return
      const rx = z.L + R + (1 - kr) * -R * 3
      const rot = m.t * 1.6 + (1 - kr) * -5
      // 胶片带
      const kb = m.k(0.45, 0.8, E.out3)
      const s = m.s('text')
      const ts = R * 0.62
      const tw = Math.max(measure(c, s, { size: ts, weight: 900 }), measure(c, m.s('en'), { size: ts * 0.34, weight: 800, fam: 'en', ls: ts * 0.06 })) + R * 2.6
      const bw = Math.min(z.R - rx, tw) * kb
      const bh = R * 1.35
      const by = cy - bh / 2
      if (bw > 1) {
        shadow(c, 'rgba(0,0,0,0.45)', u * 1.5, u * 0.5)
        fillRR(c, rx, by, bw, bh, [0, u * 0.6, u * 0.6, 0], '#16120E')
        noShadow(c)
        c.beginPath()
        const hs = bh * 0.09
        for (let x = rx + R * 0.4 - fract(m.t * 0.6) * hs * 2.4; x < rx + bw - hs; x += hs * 2.4) {
          if (x < rx + R * 0.2) continue
          c.rect(x, by + hs * 0.6, hs * 1.2, hs)
          c.rect(x, by + bh - hs * 1.6, hs * 1.2, hs)
        }
        c.fillStyle = 'rgba(255,240,220,0.75)'
        c.fill()
        c.save()
        c.beginPath()
        c.rect(rx, by, bw, bh)
        c.clip()
        grain(c, w, h, Math.floor(m.t * 18), 160, Math.max(1, u * 0.15), 'rgba(255,255,255,0.1)')
        const kt = m.k(0.8, 0.5)
        const tx = rx + R * 1.35
        text(c, s, tx, cy - bh * 0.08, { size: ts, weight: 900, color: '#FFFFFF', align: 'left', a: kt })
        text(c, m.s('en'), tx, cy + bh * 0.25, { size: ts * 0.34, weight: 800, fam: 'en', color: acc, align: 'left', a: kt, ls: ts * 0.06 })
        c.restore()
      }
      // 小牌
      const kg = m.k(1.1, 0.5, E.outBack)
      if (kg > 0 && m.s('tag')) {
        const gx = rx + bw + u * 1.2
        if (gx < z.R - u * 4) pill(c, m.s('tag'), gx, cy, { size: ts * 0.36 * clamp(kg), bg: acc, color: INK, weight: 900, fam: 'mono', r: u * 0.5 })
      }
      // 片盘
      c.save()
      c.translate(rx, cy)
      c.rotate(rot)
      shadow(c, 'rgba(0,0,0,0.5)', u * 1.8, u * 0.6)
      dot(c, 0, 0, R, lin(c, -R, -R, R, R, ['#E9ECF0', '#9AA1AC', '#D2D6DC', '#7D848F']))
      noShadow(c)
      dot(c, 0, 0, R * 0.82, '#2A211A')
      dot(c, 0, 0, R * 0.78, radial(c, 0, 0, R * 0.2, R * 0.78, ['#3A2E24', '#1B140F']))
      // 轮辐窗
      c.beginPath()
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU
        c.moveTo(Math.cos(a - 0.38) * R * 0.32, Math.sin(a - 0.38) * R * 0.32)
        c.arc(0, 0, R * 0.68, a - 0.42, a + 0.42)
        c.arc(0, 0, R * 0.32, a + 0.38, a - 0.38, true)
        c.closePath()
      }
      c.fillStyle = 'rgba(10,8,6,0.85)'
      c.fill()
      dot(c, 0, 0, R * 0.22, lin(c, -R * 0.2, -R * 0.2, R * 0.2, R * 0.2, ['#F2F4F7', '#8A919C']))
      dot(c, 0, 0, R * 0.08, '#1B140F')
      c.restore()
    }
  }),

  motion({
    id: 'sh-light-meter',
    name: '测光表读数',
    cat: 'shoot',
    sec: 6,
    build: 2,
    note: '手持入射式测光表：一台竖着的灰黑色测光表从下面升上来（顶上半球形乳白测光罩、侧边按钮），绿色背光 LCD 屏亮起，按下测光键后数字乱跳几下定格成 T 快门 / F 光圈 / ISO / EV 读数，屏上还有一条模拟指针刻度。外拍布光、胶片拍摄、测光讲解用',
    params: [P.text('ss', '快门', '1/125'), P.text('fs', '光圈', '5.6'), P.text('iso', 'ISO', '400'), P.num('ev', 'EV', 12, 0, 20, 0.1)],
    draw(m) {
      const { c, u, w, h } = m
      const kIn = m.k(0, 0.8, E.outBack)
      if (kIn <= 0) return
      const H = m.P ? h * 0.46 : h * 0.72
      const W = H * 0.46
      const cx = m.P ? w / 2 : w * 0.5
      const y0 = (m.P ? h * 0.24 : h * 0.16) + (1 - kIn) * h * 0.5
      const x0 = cx - W / 2
      // 测光罩
      const dr = W * 0.32
      const dy = y0 + dr * 0.9
      c.save()
      c.globalAlpha = m.A * clamp(kIn)
      fillRR(c, cx - dr * 1.15, dy - dr * 0.05, dr * 2.3, dr * 0.5, dr * 0.1, '#20242A')
      c.beginPath()
      c.arc(cx, dy, dr, Math.PI, 0)
      c.closePath()
      c.fillStyle = radial(c, cx - dr * 0.35, dy - dr * 0.5, 0, dr * 1.2, ['#FFFFFF', '#E9E6DE', '#B9B4A8'])
      c.fill()
      // 机身
      const by = dy + dr * 0.4
      const bh = H - (by - y0)
      shadow(c, 'rgba(0,0,0,0.55)', W * 0.12, W * 0.04)
      fillRR(c, x0, by, W, bh, W * 0.14, lin(c, x0, 0, x0 + W, 0, ['#3A3F47', '#24282E', '#1A1D22', '#2C3037']))
      noShadow(c)
      strokeRR(c, x0 + 1, by + 1, W - 2, bh - 2, W * 0.14, 'rgba(255,255,255,0.12)', 1)
      // 侧键
      fillRR(c, x0 - W * 0.04, by + bh * 0.22, W * 0.05, bh * 0.12, W * 0.02, '#15181C')
      // 屏幕
      const sx = x0 + W * 0.1
      const sy = by + bh * 0.08
      const sw = W * 0.8
      const sh2 = bh * 0.5
      const lit = m.k(0.6, 0.3)
      fillRR(c, sx - W * 0.03, sy - W * 0.03, sw + W * 0.06, sh2 + W * 0.06, W * 0.05, '#0B0D10')
      fillRR(c, sx, sy, sw, sh2, W * 0.03, lin(c, sx, sy, sx, sy + sh2, [mixColor('#2B3A2F', '#B9E8A6', lit), mixColor('#25322A', '#8FCB7C', lit)]))
      c.restore()
      const ink = rgba('#0E2414', 0.9 * lit)
      const settle = m.T < 1.3 ? -1 : 1
      const jitter = (s: string, seed: number): string => (settle < 0 ? s.replace(/\d/g, (_d, i: number) => String(Math.floor(hash(Math.floor(m.T * 18) + i, seed) * 10))) : s)
      const fs = sw * 0.12
      text(c, 'T', sx + sw * 0.07, sy + sh2 * 0.17, { size: fs * 0.55, weight: 800, fam: 'mono', color: ink, align: 'left' })
      text(c, jitter(m.s('ss'), 1), sx + sw * 0.93, sy + sh2 * 0.17, { size: fs, weight: 700, fam: 'num', color: ink, align: 'right', maxW: sw * 0.75 })
      text(c, 'F', sx + sw * 0.07, sy + sh2 * 0.42, { size: fs * 0.55, weight: 800, fam: 'mono', color: ink, align: 'left' })
      text(c, jitter(m.s('fs'), 2), sx + sw * 0.93, sy + sh2 * 0.42, { size: fs * 1.6, weight: 700, fam: 'num', color: ink, align: 'right', maxW: sw * 0.75 })
      text(c, `ISO ${m.s('iso')}`, sx + sw * 0.07, sy + sh2 * 0.66, { size: fs * 0.55, weight: 800, fam: 'mono', color: ink, align: 'left' })
      const ev = m.n('ev', 12)
      text(c, `EV ${settle < 0 ? (hash(Math.floor(m.T * 18), 3) * 20).toFixed(1) : ev.toFixed(1)}`, sx + sw * 0.93, sy + sh2 * 0.66, { size: fs * 0.62, weight: 800, fam: 'mono', color: ink, align: 'right' })
      // 模拟刻度
      const ky = sy + sh2 * 0.86
      c.beginPath()
      for (let i = 0; i <= 20; i++) {
        const x = sx + sw * (0.08 + (i / 20) * 0.84)
        c.moveTo(x, ky)
        c.lineTo(x, ky - sh2 * (i % 5 ? 0.03 : 0.06))
      }
      c.strokeStyle = ink
      c.lineWidth = 1
      c.stroke()
      const np = settle < 0 ? hash(Math.floor(m.T * 18), 8) : clamp(ev / 20)
      fillRR(c, sx + sw * (0.08 + np * 0.84) - u * 0.2, ky - sh2 * 0.09, u * 0.4, sh2 * 0.1, 0, ink)
      // 测光键
      const bky = by + bh * 0.76
      const press = m.T > 1 && m.T < 1.3 ? 0.85 : 1
      c.save()
      c.globalAlpha = m.A * clamp(kIn)
      dot(c, cx, bky, W * 0.16 * press, radial(c, cx - W * 0.04, bky - W * 0.04, 0, W * 0.18, ['#5A606B', '#1B1E23']))
      c.restore()
      text(c, 'MEASURE', cx, bky + W * 0.25, { size: W * 0.06, weight: 800, fam: 'en', color: 'rgba(255,255,255,0.45)', a: clamp(kIn) })
    }
  }),

  motion({
    id: 'sh-gear-check',
    name: '器材清单打勾',
    cat: 'shoot',
    sec: 8,
    build: 3.2,
    note: '出门拍摄前的器材清单：一块深色剪贴板卡片，每行左边一个线条图标（机身、镜头、麦克风、三脚架、电池、存储卡等按名称自动匹配），中间器材名、右边数量；每一行依次被一笔画出的绿色对勾勾掉（文字划线变灰），顶部「已准备 x / n」计数和进度环跟着走，全部勾完时进度环满格闪一下。器材分享、出片前准备、开箱 vlog 用',
    params: [P.text('title', '标题', '拍摄器材清单'), P.text('list', '清单（逗号分隔，可写 ×2）', '相机机身,35mm 定焦镜头,无线麦克风,碳纤维三脚架,备用电池 ×3,SD 存储卡 ×2'), P.accent('#3CE07A')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#3CE07A')
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const items = m
        .s('list')
        .split(/[,，、\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 8)
      const n = Math.max(1, items.length)
      const W = m.P ? z.W : Math.min(z.W * 0.5, u * 80)
      const rowH = m.P ? u * 9 : u * 7.5
      const H = rowH * n + rowH * 2.2
      const x0 = w / 2 - W / 2
      const y0 = (m.P ? h * 0.44 : h * 0.5) - H / 2 + (1 - kIn) * u * 5
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, x0, y0, W, H, u * 2, { a: 0.9, tint: '#0F1216' })
      c.restore()
      const fs = rowH * 0.34
      const per = 0.38
      const doneN = clamp(Math.floor((m.T - 0.9) / per) + 1, 0, n)
      // 头部
      const hy = y0 + rowH * 0.95
      text(c, m.s('title'), x0 + W * 0.06, hy, { size: fs * 1.25, weight: 900, color: '#FFFFFF', align: 'left', a: kIn, maxW: W * 0.62 })
      const rr2 = rowH * 0.36
      const rcx = x0 + W - W * 0.06 - rr2
      const kp = clamp((m.T - 0.9) / (per * n))
      const full = doneN >= n
      const flash = full ? 1 - clamp((m.T - 0.9 - per * n) / 0.5) : 0
      c.lineWidth = Math.max(2, u * 0.4)
      c.strokeStyle = 'rgba(255,255,255,0.12)'
      circle(c, rcx, hy, rr2)
      c.stroke()
      c.strokeStyle = acc
      c.lineCap = 'round'
      c.beginPath()
      c.arc(rcx, hy, rr2, -Math.PI / 2, -Math.PI / 2 + TAU * kp)
      c.stroke()
      c.lineCap = 'butt'
      if (flash > 0) glow(c, rcx, hy, rr2 * 2.4, acc, flash * 0.6)
      text(c, `${doneN}/${n}`, rcx, hy, { size: fs * 0.72, weight: 800, fam: 'num', color: '#FFFFFF' })
      text(c, '已准备', rcx - rr2 - fs * 0.5, hy, { size: fs * 0.7, weight: 700, color: 'rgba(255,255,255,0.6)', align: 'right', a: kIn })
      line(c, x0 + W * 0.06, y0 + rowH * 1.7, x0 + W * 0.94, y0 + rowH * 1.7, 'rgba(255,255,255,0.1)', 1)
      const glyph = (s: string): string =>
        /镜头|lens/i.test(s) ? 'lens' : /麦|mic/i.test(s) ? 'mic' : /三脚|脚架|tripod|稳定/i.test(s) ? 'tripod' : /电池|battery/i.test(s) ? 'battery' : /卡|sd|存储/i.test(s) ? 'card' : /灯|light/i.test(s) ? 'light' : 'body'
      items.forEach((raw, i) => {
        const ki = m.k(0.3 + i * 0.08, 0.4)
        if (ki <= 0) return
        const mm = raw.match(/^(.*?)\s*[×xX*]\s*(\d+)$/)
        const name = mm ? mm[1] : raw
        const qty = mm ? mm[2] : '1'
        const y = y0 + rowH * (2.2 + i) + rowH * 0.5 - rowH * 0.15
        const ix = x0 + W * 0.06 + rowH * 0.32
        const is = rowH * 0.32
        const done = i < doneN
        const col = done ? 'rgba(255,255,255,0.4)' : '#FFFFFF'
        c.save()
        c.globalAlpha = m.A * ki
        c.strokeStyle = done ? rgba(acc, 0.8) : 'rgba(255,255,255,0.85)'
        c.lineWidth = Math.max(1.2, is * 0.12)
        c.lineJoin = 'round'
        c.beginPath()
        switch (glyph(name)) {
          case 'lens':
            c.rect(ix - is * 0.7, y - is * 0.6, is * 1.2, is * 1.2)
            c.moveTo(ix + is * 0.5 + is * 0.35, y)
            c.arc(ix + is * 0.5, y, is * 0.35, 0, TAU)
            break
          case 'mic':
            c.moveTo(ix - is * 0.3, y - is * 0.2)
            c.arc(ix, y - is * 0.2, is * 0.3, Math.PI, 0)
            c.lineTo(ix + is * 0.3, y + is * 0.15)
            c.arc(ix, y + is * 0.15, is * 0.3, 0, Math.PI)
            c.closePath()
            c.moveTo(ix, y + is * 0.45)
            c.lineTo(ix, y + is * 0.85)
            break
          case 'tripod':
            c.rect(ix - is * 0.45, y - is * 0.85, is * 0.9, is * 0.4)
            c.moveTo(ix, y - is * 0.45)
            c.lineTo(ix - is * 0.65, y + is * 0.85)
            c.moveTo(ix, y - is * 0.45)
            c.lineTo(ix + is * 0.65, y + is * 0.85)
            c.moveTo(ix, y - is * 0.45)
            c.lineTo(ix, y + is * 0.85)
            break
          case 'battery':
            c.rect(ix - is * 0.75, y - is * 0.4, is * 1.4, is * 0.8)
            c.moveTo(ix + is * 0.65, y - is * 0.18)
            c.lineTo(ix + is * 0.8, y - is * 0.18)
            c.lineTo(ix + is * 0.8, y + is * 0.18)
            c.lineTo(ix + is * 0.65, y + is * 0.18)
            break
          case 'card':
            c.moveTo(ix - is * 0.55, y - is * 0.8)
            c.lineTo(ix + is * 0.25, y - is * 0.8)
            c.lineTo(ix + is * 0.55, y - is * 0.5)
            c.lineTo(ix + is * 0.55, y + is * 0.8)
            c.lineTo(ix - is * 0.55, y + is * 0.8)
            c.closePath()
            break
          case 'light':
            c.rect(ix - is * 0.75, y - is * 0.55, is * 1.5, is * 1.1)
            c.moveTo(ix - is * 0.45, y - is * 0.25)
            c.lineTo(ix + is * 0.45, y + is * 0.25)
            break
          default:
            c.rect(ix - is * 0.85, y - is * 0.45, is * 1.7, is * 1.1)
            c.moveTo(ix + is * 0.35, y + is * 0.1)
            c.arc(ix, y + is * 0.1, is * 0.35, 0, TAU)
            c.moveTo(ix - is * 0.5, y - is * 0.45)
            c.lineTo(ix - is * 0.35, y - is * 0.7)
            c.lineTo(ix + is * 0.05, y - is * 0.7)
            c.lineTo(ix + is * 0.2, y - is * 0.45)
        }
        c.stroke()
        c.restore()
        const tx = ix + rowH * 0.6
        const tw = text(c, name, tx, y, { size: fs, weight: 700, color: col, align: 'left', a: ki, maxW: W * 0.58 })
        text(c, `×${qty}`, x0 + W * 0.94 - rowH * 0.7, y, { size: fs * 0.85, weight: 800, fam: 'num', color: done ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.7)', align: 'right', a: ki })
        // 勾选框 + 一笔对勾 + 划线
        const bx = x0 + W * 0.94 - rowH * 0.3
        strokeRR(c, bx - rowH * 0.2, y - rowH * 0.2, rowH * 0.4, rowH * 0.4, rowH * 0.08, done ? acc : 'rgba(255,255,255,0.35)', Math.max(1, u * 0.18))
        const kc = clamp((m.T - 0.9 - i * per) / (per * 0.8))
        if (kc > 0) {
          if (done) fillRR(c, bx - rowH * 0.2, y - rowH * 0.2, rowH * 0.4, rowH * 0.4, rowH * 0.08, rgba(acc, 0.2))
          polyline(c, [[bx - rowH * 0.13, y], [bx - rowH * 0.03, y + rowH * 0.11], [bx + rowH * 0.17, y - rowH * 0.15]], E.out3(kc), acc, Math.max(1.5, u * 0.35))
          line(c, tx, y, tx + tw * E.io2(clamp(kc * 1.3 - 0.3)), y, 'rgba(255,255,255,0.45)', Math.max(1, u * 0.18))
        }
      })
    }
  })
]

export const SHOOT: MotionAssetDef[] = [...SHOOT_A, ...SHOOT_B, ...SHOOT_C, ...SHOOT_D]
