/**
 * 「Vlog综艺贴纸素材」第二批贴纸（vxVlog.ts / vxVariety.ts）共用的画笔。坐标和时间约定同 kit.ts（100 单位 = 画面短边 30%）。
 *
 * 画风：干净的扁平插画 + 手绘感 —— 马克笔笔刷底（两头毛边、带干笔丝）、水彩晕染底、手写字、细线描边图标、小撇（强调短线）。
 * 图标用 motionLib 的 tabler 线稿（icons.ts，MIT），按 24 格缩放。
 */
import { icon as tablerIcon } from '../motionLib/kit'
import { type C, type Paint, type Pt, type S, PI, TAU, c01, clamp, ease, lerp, noise, rgba, rnd, seg, shade, text, type TextOpt, trim, wobble } from './kit'

/** 随包字体（程序启动时按这些族名注册，见 shared/fontPacks.ts、effectFonts.ts），后面跟系统兜底 */
export const FT = {
  /** 抖音美好体：圆粗大字（综艺花字、标签） */
  dy: '"Douyin Sans","KB Douyin","Noto Sans SC","Microsoft YaHei",sans-serif',
  /** 霞鹜漫黑：马克笔手写 */
  mk: '"LXGW Marker Gothic","KB Marker","LXGW WenKai","KaiTi",sans-serif',
  /** 龙藏体：毛笔行书手写 */
  lc: '"Long Cang","KB LongCang","LXGW WenKai","KaiTi",serif',
  /** 站酷快乐体 */
  kl: '"ZCOOL KuaiLe","KB KuaiLe","YouYuan","Microsoft YaHei",sans-serif',
  /** 思源黑体 */
  hei: '"Noto Sans SC","Source Han Sans SC","Microsoft YaHei",sans-serif',
  /** 英文花体手写（Daily Vlog / Life） */
  script: '"Mr Dafoe","Segoe Script","Brush Script MT",cursive',
  /** 英文卡通粗 */
  toon: '"KB Luckiest","Luckiest Guy","Arial Black",sans-serif',
  /** 英文圆粗 900 */
  pop: '"KB Poppins","Poppins","Arial Black",sans-serif',
  /** 英文窄粗 */
  anton: '"KB Anton","Anton",Impact,sans-serif'
}

/** 这几个字体文件只有一个字重：要写对，不然浏览器会合成加粗糊成一团 */
export const W = { dy: 700, mk: 400, lc: 400, kl: 400, script: 400, toon: 400, pop: 900, anton: 400 }

export const INK = '#1F2128'

// ── 笔刷 ────────────────────────────────────────────────────────────

/** 笔刷带轮廓（局部坐标：x 0..L 从左往右，y 以 0 为中线，高 h）：上下边微抖、左头毛、右头分叉成几缕 */
function brushOutline(c: C, L: number, h: number, seed: number): void {
  const len = Math.max(L, h * 0.3)
  const body = Math.max(h * 0.05, len - h * 0.28)
  const n = Math.max(4, Math.round(body / (h * 0.4)))
  c.beginPath()
  c.moveTo(rnd(0, seed) * h * 0.18, -h * 0.42)
  for (let i = 1; i <= n; i += 1) {
    const x = (i / n) * body
    c.lineTo(x, -h / 2 + noise(x / h * 1.4, seed) * h * 0.07 + (i === n ? h * 0.04 : 0))
  }
  for (let j = 0; j <= 7; j += 1) {
    const y = -h / 2 + (j / 7) * h
    const deep = j % 2 === 1
    c.lineTo(len - (deep ? h * (0.22 + rnd(j, seed + 3) * 0.3) : rnd(j, seed + 4) * h * 0.1), y)
  }
  for (let i = n; i >= 0; i -= 1) {
    const x = (i / n) * body
    c.lineTo(x, h / 2 + noise(x / h * 1.4, seed + 9) * h * 0.07)
  }
  for (let j = 4; j >= 1; j -= 1) {
    const y = -h / 2 + (j / 4) * h
    c.lineTo(rnd(j, seed + 6) * h * 0.26 - (j === 2 ? h * 0.06 : 0), y * 0.92)
  }
  c.closePath()
}

/**
 * 马克笔 / 笔刷底：中心 (x, y)、长 w、高 h、角度 ang（弧度），u = 从左往右刷到哪（0..1）。
 * 带几道干笔丝和右头的几缕毛，a = 整体不透明度。
 */
export function brush(c: C, x: number, y: number, w: number, h: number, col: string, u = 1, o: { ang?: number; a?: number; seed?: number; dry?: number; hairs?: boolean } = {}): void {
  if (u <= 0.001 || w <= 0 || h <= 0) return
  const seed = o.seed ?? 1
  const head = w * c01(u)
  c.save()
  c.translate(x, y)
  if (o.ang) c.rotate(o.ang)
  c.translate(-w / 2, 0)
  c.globalAlpha *= o.a ?? 0.94
  brushOutline(c, head, h, seed)
  c.fillStyle = col
  c.fill()
  const dry = o.dry ?? 1
  if (dry > 0) {
    c.save()
    brushOutline(c, head, h, seed)
    c.clip()
    c.lineCap = 'round'
    for (let i = 0; i < 6; i += 1) {
      const yy = (rnd(i, seed + 11) - 0.5) * h * 0.86
      const x0 = rnd(i, seed + 12) * head * 0.45
      const x1 = Math.min(head, x0 + head * (0.25 + rnd(i, seed + 13) * 0.65))
      c.beginPath()
      c.moveTo(x0, yy)
      c.lineTo(x1, yy + (rnd(i, seed + 14) - 0.5) * h * 0.12)
      c.strokeStyle = i % 3 === 0 ? rgba(shade(col, -0.12), 0.35 * dry) : `rgba(255,255,255,${(i % 2 ? 0.3 : 0.18) * dry})`
      c.lineWidth = h * (0.025 + rnd(i, seed + 15) * 0.05)
      c.stroke()
    }
    c.restore()
  }
  if (o.hairs !== false) {
    c.lineCap = 'round'
    c.strokeStyle = col
    for (let i = 0; i < 4; i += 1) {
      const yy = (rnd(i, seed + 21) - 0.5) * h * 0.9
      const len = h * (0.12 + rnd(i, seed + 22) * 0.4)
      c.lineWidth = h * (0.035 + rnd(i, seed + 23) * 0.05)
      c.beginPath()
      c.moveTo(head - h * 0.25, yy)
      c.lineTo(head + len * (0.4 + 0.6 * c01(u)), yy + (rnd(i, seed + 24) - 0.5) * h * 0.1)
      c.stroke()
    }
  }
  c.restore()
}

/**
 * 水彩晕染底（pastel 色块，边缘透一点、颜色不匀）：中心 (x, y)、宽 w、高 h、角度 ang；u = 晕开进度。
 */
export function wash(c: C, x: number, y: number, w: number, h: number, col: string, u = 1, o: { ang?: number; a?: number; seed?: number } = {}): void {
  if (u <= 0.001) return
  const seed = o.seed ?? 3
  const k = ease.out3(c01(u))
  c.save()
  c.translate(x, y)
  if (o.ang) c.rotate(o.ang)
  c.globalAlpha *= (o.a ?? 0.85) * c01(u * 1.6)
  const ww = w * (0.55 + 0.45 * k)
  const hh = h * (0.7 + 0.3 * k)
  // 三层错开的笔刷叠出颜色不匀
  brush(c, -ww * 0.02, 0, ww, hh, rgba(col, 0.55), 1, { seed, a: 1, dry: 0.4, hairs: false })
  brush(c, ww * 0.03, -hh * 0.06, ww * 0.9, hh * 0.72, rgba(col, 0.45), 1, { seed: seed + 5, a: 1, dry: 0, hairs: false })
  brush(c, -ww * 0.06, hh * 0.1, ww * 0.7, hh * 0.5, rgba(shade(col, -0.05), 0.35), 1, { seed: seed + 9, a: 1, dry: 0, hairs: false })
  c.restore()
}

/** 圆形水彩斑（图标后面那团淡色）：中心 (x, y)、半径 r */
export function dab(c: C, x: number, y: number, r: number, col: string, u = 1, a = 0.75): void {
  if (u <= 0.001) return
  const rr0 = r * (0.4 + 0.6 * ease.out3(c01(u)))
  c.save()
  c.globalAlpha *= a * c01(u * 2)
  const g = c.createRadialGradient(x - rr0 * 0.15, y - rr0 * 0.1, 0, x, y, rr0)
  g.addColorStop(0, rgba(col, 0.95))
  g.addColorStop(0.65, rgba(col, 0.7))
  g.addColorStop(1, rgba(col, 0))
  c.fillStyle = g
  c.beginPath()
  c.ellipse(x, y, rr0 * 1.05, rr0 * 0.95, 0.3, 0, TAU)
  c.fill()
  c.restore()
}

// ── 手绘线 ──────────────────────────────────────────────────────────

/** 手绘线：pts 先轻轻抖一下，按 u 画出前一段（圆头） */
export function pen(c: C, pts: Pt[], col: Paint, w: number, u = 1, jitter = 0.4, seed = 2): Pt | null {
  if (u <= 0.001 || pts.length < 2) return null
  const p = jitter > 0 ? wobble(pts, jitter, seed) : pts
  const tip = trim(c, p, u)
  c.strokeStyle = col
  c.lineWidth = w
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.stroke()
  return tip
}

/** 二次曲线采样 */
export function qpts(a: Pt, ctl: Pt, b: Pt, n = 20): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i <= n; i += 1) {
    const t = i / n
    const m = 1 - t
    out.push([m * m * a[0] + 2 * m * t * ctl[0] + t * t * b[0], m * m * a[1] + 2 * m * t * ctl[1] + t * t * b[1]])
  }
  return out
}

/** 箭头头（两笔），尖在 tip，方向 ang */
export function arrowHead(c: C, tip: Pt, ang: number, len: number, col: Paint, w: number, spread = 0.55, u = 1): void {
  if (u <= 0.001) return
  c.strokeStyle = col
  c.lineWidth = w
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.beginPath()
  const l = len * c01(u)
  c.moveTo(tip[0] - Math.cos(ang - spread) * l, tip[1] - Math.sin(ang - spread) * l)
  c.lineTo(tip[0], tip[1])
  c.lineTo(tip[0] - Math.cos(ang + spread) * l, tip[1] - Math.sin(ang + spread) * l)
  c.stroke()
}

/** 手绘箭头：沿 pts 画出来，画完冒出箭头 */
export function arrow(c: C, pts: Pt[], col: Paint, w: number, u = 1, head = 12, seed = 4): void {
  const k = c01(u / 0.8)
  pen(c, pts, col, w, k, 0.3, seed)
  if (u > 0.78) {
    const n = pts.length
    const a = Math.atan2(pts[n - 1][1] - pts[n - 3][1], pts[n - 1][0] - pts[n - 3][0])
    arrowHead(c, pts[n - 1], a, head, col, w, 0.55, seg(u, 0.78, 1))
  }
}

/** 小撇（强调短线）：圆心 (x, y)，朝 rot 方向张开 n 道，从 r0 到 r1；u = 冒出来的进度 */
export function ticks(c: C, x: number, y: number, r0: number, r1: number, rot: number, col: Paint, w: number, u = 1, n = 3, spread = 0.5): void {
  if (u <= 0.001) return
  c.strokeStyle = col
  c.lineWidth = w
  c.lineCap = 'round'
  for (let i = 0; i < n; i += 1) {
    const a = rot + (i - (n - 1) / 2) * spread
    const k = c01(u * 1.4 - i * 0.15)
    if (k <= 0) continue
    const len = (r1 - r0) * (i === Math.floor(n / 2) ? 1 : 0.8)
    c.beginPath()
    c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0)
    c.lineTo(x + Math.cos(a) * (r0 + len * k), y + Math.sin(a) * (r0 + len * k))
    c.stroke()
  }
}

/** 线稿笑脸 */
export function smiley(c: C, x: number, y: number, r: number, col: Paint, w: number, u = 1, wink = 0): void {
  if (u <= 0.001) return
  c.save()
  c.strokeStyle = col
  c.fillStyle = col
  c.lineWidth = w
  c.lineCap = 'round'
  c.beginPath()
  c.arc(x, y, r, -PI * 0.55, -PI * 0.55 + TAU * c01(u / 0.6))
  c.stroke()
  const e = c01((u - 0.55) / 0.25)
  if (e > 0) {
    const ey = y - r * 0.18
    const blink = 1 - 0.85 * c01(wink)
    c.beginPath()
    c.ellipse(x - r * 0.36, ey, r * 0.1, r * 0.13 * blink, 0, 0, TAU)
    c.ellipse(x + r * 0.36, ey, r * 0.1, r * 0.13 * blink, 0, 0, TAU)
    c.globalAlpha *= e
    c.fill()
  }
  const m = c01((u - 0.7) / 0.3)
  if (m > 0) {
    c.beginPath()
    c.arc(x, y + r * 0.08, r * 0.5, PI * 0.18, PI * 0.18 + PI * 0.64 * m)
    c.stroke()
  }
  c.restore()
}

/** 爱心线稿点（心形折线，给 pen 描） */
export function heartPts(x: number, y: number, r: number, n = 44): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i <= n; i += 1) {
    const a = (i / n) * TAU
    const hx = 16 * Math.pow(Math.sin(a), 3)
    const hy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))
    out.push([x + (hx / 17) * r, y + (hy / 17) * r])
  }
  return out
}

/** 星形折线（圆滑一点的手绘星） */
export function starPts(x: number, y: number, R: number, r: number, rot = -PI / 2): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i <= 10; i += 1) {
    const a = rot + (i * PI) / 5
    const rad0 = i % 2 === 0 ? R : r
    out.push([x + Math.cos(a) * rad0, y + Math.sin(a) * rad0])
  }
  return out
}

/** 皇冠（黄填充 + 深色描边），底边中点 (x, y)，宽 w */
export function crown(c: C, x: number, y: number, w: number, fill: string, ink: Paint, lw: number, rot = 0): void {
  const h = w * 0.62
  c.save()
  c.translate(x, y)
  if (rot) c.rotate(rot)
  c.beginPath()
  c.moveTo(-w / 2, 0)
  c.lineTo(-w / 2 - w * 0.04, -h * 0.82)
  c.lineTo(-w * 0.22, -h * 0.42)
  c.lineTo(0, -h)
  c.lineTo(w * 0.22, -h * 0.42)
  c.lineTo(w / 2 + w * 0.04, -h * 0.82)
  c.lineTo(w / 2, 0)
  c.closePath()
  c.fillStyle = fill
  c.fill()
  c.strokeStyle = ink
  c.lineWidth = lw
  c.lineJoin = 'round'
  c.stroke()
  c.fillStyle = ink
  for (const [px, py] of [[-w / 2 - w * 0.04, -h * 0.82], [0, -h], [w / 2 + w * 0.04, -h * 0.82]] as Pt[]) {
    c.beginPath()
    c.arc(px, py - lw * 0.6, lw * 0.9, 0, TAU)
    c.fill()
  }
  c.restore()
}

// ── 纸 / 胶带 ───────────────────────────────────────────────────────

/** 纸胶带：中心 (x, y)、长 w、宽 h、角度 ang；两头锯齿。pattern：plain 半透明素色 / gingham 格子 */
export function washi(c: C, x: number, y: number, w: number, h: number, ang: number, col: string, pattern: 'plain' | 'gingham' = 'plain', a = 0.86): void {
  c.save()
  c.translate(x, y)
  c.rotate(ang)
  const path = (): void => {
    c.beginPath()
    const teeth = Math.max(4, Math.round(h / 3.2))
    c.moveTo(-w / 2, -h / 2)
    c.lineTo(w / 2, -h / 2)
    for (let i = 0; i < teeth; i += 1) c.lineTo(w / 2 + (i % 2 ? 0 : -2.2), -h / 2 + ((i + 1) * h) / teeth)
    c.lineTo(-w / 2, h / 2)
    for (let i = teeth - 1; i >= 0; i -= 1) c.lineTo(-w / 2 + (i % 2 ? 0 : 2.2), -h / 2 + (i * h) / teeth)
    c.closePath()
  }
  c.globalAlpha *= a
  path()
  c.fillStyle = pattern === 'gingham' ? '#FFFFFF' : col
  c.fill()
  c.save()
  path()
  c.clip()
  if (pattern === 'gingham') {
    const g = h / 4.2
    c.fillStyle = rgba(col, 0.55)
    for (let i = -w; i < w; i += g * 2) c.fillRect(i, -h, g, h * 2)
    for (let j = -h; j < h; j += g * 2) c.fillRect(-w, j, w * 2, g)
  } else {
    c.fillStyle = 'rgba(255,255,255,0.22)'
    c.fillRect(-w / 2, -h / 2, w, h * 0.3)
    c.fillStyle = 'rgba(0,0,0,0.04)'
    for (let i = 0; i < 18; i += 1) c.fillRect(-w / 2 + rnd(i, 5) * w, -h / 2, 0.6, h)
  }
  c.restore()
  c.restore()
}

/** 撕边纸条（白卡标签）：左上 (x, y)、宽 w、高 h；四条边都微微不齐 */
export function tornRect(c: C, x: number, y: number, w: number, h: number, seed = 3, amp = 2.2): void {
  c.beginPath()
  const nx = Math.max(5, Math.round(w / 7))
  const ny = Math.max(3, Math.round(h / 7))
  c.moveTo(x, y)
  for (let i = 1; i <= nx; i += 1) c.lineTo(x + (i / nx) * w, y + (rnd(i, seed) - 0.5) * amp)
  for (let j = 1; j <= ny; j += 1) c.lineTo(x + w + (rnd(j, seed + 1) - 0.5) * amp, y + (j / ny) * h)
  for (let i = nx - 1; i >= 0; i -= 1) c.lineTo(x + (i / nx) * w, y + h + (rnd(i, seed + 2) - 0.5) * amp)
  for (let j = ny - 1; j >= 1; j -= 1) c.lineTo(x + (rnd(j, seed + 3) - 0.5) * amp, y + (j / ny) * h)
  c.closePath()
}

// ── 图标 / 字 ───────────────────────────────────────────────────────

/** tabler 图标：中心 (x, y)、边长 size；lw 是 24 格里的线宽（默认 2）；k < 1 时线条按进度画出来；fill = 用实心版 */
export function icn(c: C, name: string, x: number, y: number, size: number, col: string, lw = 2, k?: number, fill = false, rot = 0): void {
  tablerIcon(c, name, x, y, size, col, { lw, k, fill, rot })
}

/** 从左往右揭开（手写一笔一笔写出来的感觉）：x0..x0+w 这段按 u 露出来，fn 里正常画 */
export function reveal(c: C, x0: number, w: number, u: number, fn: () => void, top = -400, h = 800): void {
  if (u <= 0.001) return
  if (u >= 0.999) {
    fn()
    return
  }
  c.save()
  c.beginPath()
  c.rect(x0 - 20, top, 20 + w * u, h)
  c.clip()
  fn()
  c.restore()
}

/** 手写字（同色细描边加粗一点），可选白色外描边（压在视频上读得清） */
export function hand(s: S, str: string, x: number, y: number, size: number, col: string, o: Partial<TextOpt> & { family?: string; halo?: string } = {}): number {
  const family = o.family ?? FT.mk
  const weight = family === FT.lc ? W.lc : family === FT.script ? W.script : family === FT.dy ? W.dy : W.mk
  const st: Array<[Paint, number]> = []
  if (o.halo) st.push([o.halo, size * 0.22])
  st.push([col, size * 0.045])
  return text(s, str, x, y, { size, font: family, weight, fill: col, st, ...o })
}

/** 字宽（单位），用于居中布局 */
export function widthOf(s: S, str: string, size: number, family: string, weight: number): number {
  s.c.save()
  s.c.font = `${weight} ${size}px ${family}`
  const w = s.c.measureText(str).width
  s.c.restore()
  return w
}

/** 弹入缩放（0 → 过冲 → 1），静态贴纸恒为 1 */
export function popIn(s: S, dur: number, delay = 0, over = 2): number {
  if (s.still) return 1
  const u = c01((s.t - delay) / Math.max(0.001, dur))
  if (u <= 0) return 0
  return ease.back(u, over)
}

/** 进度（静态恒为 1） */
export function at(s: S, delay: number, dur: number, fn: (u: number) => number = ease.out3): number {
  if (s.still) return 1
  return fn(seg(s.t, delay, delay + dur))
}

/** 以 (x, y) 为中心缩放 + 旋转后画 */
export function around(c: C, x: number, y: number, sc: number, rot: number, fn: () => void): void {
  if (sc <= 0.001) return
  c.save()
  c.translate(x, y)
  if (rot) c.rotate(rot)
  if (sc !== 1) c.scale(sc, sc)
  c.translate(-x, -y)
  fn()
  c.restore()
}

export { clamp, lerp }
