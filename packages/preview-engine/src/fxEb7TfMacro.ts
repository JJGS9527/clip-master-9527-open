/**
 * 风格18「3D 科技金融卡」· 时间与宏观（tf-macro）12 张（FEAT-008）。
 * 卡片定义照 fxEb7TfKit.ts 的 TfCard（cat / family / sec / still / fit / tags / note / params / uses / sounds / draw），这个数组已经在 fxEb7Tf.ts 的 CARDS 里并进去了。
 * 时间刻度类（year-ruler、calendar-flip、event-pin、then-now）的年份 / 日期 / 事件都是参数；year-ruler 的刻度在透视里滚到目标年份停住。
 */
import { E, clamp, lerp, mixColor, rgba } from './motionLib/kit'
import { B, C, R, T } from './fxWgKit'
import { c01, chain, fmtDate, fmtNum, mApply, mRotAt, mRx, mS, mT, numOf, rollNum, slab, txt, type Mat, type TfCard, type Tx, type V3 } from './fxEb7TfKit'
import { bcx, bcy, bh, block, board, bw, decOf, fmtTimes, plateCol, sliceCol, solid, sphere, splitArea, tagBox, tx, ty, type LBox } from './fxEb7TfFinX'

const pad7 = (x: Tx): number => Math.min(x.fw, x.fh) * 0.07
const areaBelow = (x: Tx, top: number): LBox => ({ x0: -x.fw / 2 + pad7(x), y0: top, x1: x.fw / 2 - pad7(x), y1: x.fh / 2 - pad7(x) })

// ── year-ruler 年份刻度尺 ───────────────────────────────────────────

function yearRuler(x: Tx): void {
  const { sc, pal, root, fw, fh } = x
  const from = Math.round(x.n('from', 1940))
  const to = Math.max(from + 1, Math.round(x.n('to', 2030)))
  const year = clamp(Math.round(x.n('year', 1984)), from, to)
  const span = clamp(x.n('span', 30), 6, 120)
  const slideSec = clamp(x.n('slideSec', 1.6), 0.3, 5)
  const tilt = clamp(x.n('rulerTilt', 62), 20, 80)
  const t0 = 0.35
  const kS = x.k(t0, slideSec, E.io3)
  const cur = lerp(from, year, kS)
  const tLand = t0 + slideSec
  const kP = x.k(tLand, 0.5, E.outBack)
  // 卡片本体：上面一条起止年进度
  slab(x, root, fw, fh, (g, w, h) => {
    const y = h * 0.1
    const x0 = w * 0.08
    const x1 = w * 0.92
    txt(g, String(from), x0, y, { size: h * 0.055, weight: 700, fam: 'num', color: pal.mute })
    txt(g, String(to), x1, y, { size: h * 0.055, weight: 700, fam: 'num', color: pal.mute, align: 'right' })
    const bx0 = x0 + w * 0.09
    const bx1 = x1 - w * 0.09
    g.fillStyle = pal.chip
    g.fillRect(bx0, y - h * 0.008, bx1 - bx0, h * 0.016)
    const u = (cur - from) / (to - from)
    g.fillStyle = pal.acc
    g.fillRect(bx0, y - h * 0.008, (bx1 - bx0) * u, h * 0.016)
    g.beginPath()
    g.arc(bx0 + (bx1 - bx0) * u, y, h * 0.022, 0, Math.PI * 2)
    g.fill()
  })
  // 平放在透视地面上的尺子：刻度贴图随 cur 滚动
  const rw = fw * 0.9
  const rd = fh * 0.42
  const rh = fh * 0.06
  const toR: Mat = chain(mT(0, fh * 0.2, -fh * 0.05), mRx(-tilt))
  const MR: Mat = chain(root, toR)
  const pxPerYear = rw / span
  sc.box(MR, 0, -rh / 2, 0, rw, rh, rd, {
    fill: plateCol(x, 1),
    top: solid(pal.dark ? '#13203A' : '#F2F4F8', (g, w, h) => {
      const step = span > 60 ? 10 : span > 24 ? 5 : span > 10 ? 2 : 1
      const lab = step * (span > 40 ? 2 : span > 12 ? 2 : 1)
      const y0 = Math.floor(cur - span / 2) - 1
      for (let yv = y0; yv <= cur + span / 2 + 1; yv += 1) {
        if (yv < from || yv > to) continue
        const xx = w / 2 + (yv - cur) * pxPerYear
        const major = yv % step === 0
        if (!major && span > 40) continue
        g.fillStyle = major ? pal.ink : pal.mute
        const th = major ? h * 0.42 : h * 0.2
        g.fillRect(xx - Math.max(1, w * 0.0015), h - th, Math.max(2, w * 0.003), th)
        if (yv % lab === 0) txt(g, String(yv), xx, h * 0.25, { size: Math.min(h * 0.2, pxPerYear * lab * 0.3), weight: 800, fam: 'num', color: pal.ink, align: 'center', bg: pal.dark ? '#13203A' : '#F2F4F8' })
      }
      // 尺子两头之外压暗（起止年以外没有刻度）
      g.fillStyle = 'rgba(0,0,0,0.25)'
      const xl = w / 2 + (from - cur) * pxPerYear
      const xr = w / 2 + (to - cur) * pxPerYear
      if (xl > 0) g.fillRect(0, 0, xl, h)
      if (xr < w) g.fillRect(xr, 0, w - xr, h)
    }),
    layer: 1
  })
  // 中间游标块
  const cw = Math.max(fw * 0.012, pxPerYear * 0.6)
  sc.box(MR, 0, -rh - rh * 0.4, 0, cw, rh * 0.8, rd * 1.05, { fill: pal.acc, top: { fill: mixColor(pal.acc, '#FFFFFF', 0.3), glow: pal.acc, glowA: 0.7, glowBlur: 14 * x.U }, layer: 2 })
  // 年份牌：停住后从游标处立起来
  if (kP > 0.001) {
    const p = mApply(toR, [0, -rh * 1.6, -rd * 0.2])
    const pw = fw * 0.52
    const ph = fh * 0.34
    const m: Mat = chain(root, mT(p[0], p[1], p[2]), mRotAt(0, 0, 0, 80 * (1 - kP), 0, 0), mT(0, -ph / 2, 0))
    const face = pal.dark ? '#0F1A2E' : '#FFFFFF'
    sc.box(m, 0, 0, 0, pw, ph, ph * 0.08, {
      fill: mixColor(pal.acc, '#000000', 0.35),
      front: solid(face, (g, w, h) => {
        g.fillStyle = pal.acc2
        g.fillRect(0, 0, w, h * 0.05)
        txt(g, x.s('title', '1984'), w / 2, h * 0.42, { size: h * 0.36, weight: 900, fam: 'num', color: pal.accInk, align: 'center', maxW: w * 0.92, bg: face })
        txt(g, x.s('event', ''), w / 2, h * 0.78, { size: h * 0.15, weight: 700, color: pal.ink, align: 'center', maxW: w * 0.92, bg: face })
      }, { glow: pal.acc, glowA: 0.4 * kP, glowBlur: 18 * x.U }),
      layer: 4
    })
  }
}

// ── compound-curve 复利曲线 ─────────────────────────────────────────

function compoundCurve(x: Tx): void {
  const { sc, pal, root, fw, fh } = x
  const rate = clamp(x.n('rate', 41.4), -90, 300) / 100
  const years = clamp(x.n('years', 50), 1, 200)
  const area = x.b('area', true)
  const growSec = clamp(x.n('growSec', 1.8), 0.3, 5)
  const unit = x.s('unit', '%')
  const t0 = 0.3
  const kG = x.k(t0, growSec, E.io2)
  const final = Math.pow(1 + rate, years)
  const col = rate >= 0 ? pal.up : pal.down
  let plot: LBox = { x0: 0, y0: 0, x1: 0, y1: 0 }
  const top = board(x, x.s('title', '每两年翻一倍，五十年'), {
    sub: `年增长 ${(rate * 100).toFixed(decOf(rate * 100) ? 1 : 0)}${unit} · ${fmtNum(years)} 年`,
    paint: (g) => {
      g.strokeStyle = pal.mute
      g.lineWidth = Math.max(1.5, fh * 0.005)
      g.beginPath()
      g.moveTo(tx(x, plot.x0), ty(x, plot.y0))
      g.lineTo(tx(x, plot.x0), ty(x, plot.y1))
      g.lineTo(tx(x, plot.x1), ty(x, plot.y1))
      g.stroke()
      for (let i = 0; i <= 4; i += 1) {
        const xx = tx(x, lerp(plot.x0, plot.x1, i / 4))
        txt(g, `${Math.round((years * i) / 4)}`, xx, ty(x, plot.y1) + fh * 0.04, { size: fh * 0.04, weight: 600, fam: 'num', color: pal.mute, align: 'center' })
      }
    }
  })
  const S = areaBelow(x, top)
  plot = { x0: S.x0 + fw * 0.02, y0: S.y0 + bh(S) * 0.05, x1: S.x1 - fw * 0.02, y1: S.y1 - fh * 0.05 }
  const n = 48
  const zF = -fh * 0.06
  const D = fh * 0.05
  const v = (u: number): number => (Math.pow(1 + rate, years * u) - 1) / Math.max(1e-9, Math.abs(final - 1))
  const pts: V3[] = []
  const show = Math.max(1, Math.round(n * kG))
  for (let i = 0; i <= show; i += 1) {
    const u = i / n
    const yy = rate >= 0 ? lerp(plot.y1, plot.y0, clamp(v(u), 0, 1)) : lerp(plot.y0, plot.y1, clamp(-v(u), 0, 1))
    pts.push([lerp(plot.x0, plot.x1, u), yy, zF])
  }
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i]
    const b = pts[i + 1]
    sc.face(root, [a, b, [b[0], b[1], b[2] + D], [a[0], a[1], a[2] + D]], [0, -1, 0], { fill: mixColor(col, '#FFFFFF', 0.2), cull: false, layer: 2 })
    if (area) sc.face(root, [a, b, [b[0], plot.y1, zF], [a[0], plot.y1, zF]], [0, 0, -1], { fill: col, alpha: 0.22, flat: true, cull: false, layer: 1 })
  }
  if (pts.length > 1) sc.line(root, pts, col, Math.max(2.5, fh * 0.01), { layer: 3, glow: 12 * x.U })
  // 终点倍数
  const kE = x.k(t0 + growSec, 0.4, E.outBack)
  if (kE > 0.01) {
    const end = pts[pts.length - 1]
    sphere(x, root, [end[0], end[1], zF], fh * 0.025, pal.acc2, { layer: 4, glow: 1 })
    const size = Math.max(fh * 0.07, fw * 0.04)
    const m: Mat = chain(root, mT(lerp(plot.x0, plot.x1, 0.38), lerp(plot.y1, plot.y0, 0.55), zF - fh * 0.05), mS(Math.max(0.01, kE)))
    tagBox(x, m, `≈ ${fmtTimes(final)}`, 0, 0, 0, size, mixColor(col, '#000000', 0.25), { fam: 'num', weight: 900, layer: 5, glow: 0.5 })
  }
}

// ── bubble-meter 泡沫温度计 ─────────────────────────────────────────

function bubbleMeter(x: Tx): void {
  const { sc, pal, root, fh } = x
  const peak = Math.max(1e-6, x.n('peak', 100))
  const now = clamp(x.n('now', 61), 0, peak)
  const riseSec = clamp(x.n('riseSec', 1), 0.2, 4)
  const fall = x.b('fall', true)
  const bulbK = clamp(x.n('bulbR', 1), 0.5, 1.6)
  const t0 = 0.3
  const kR = x.k(t0, riseSec, E.out3)
  const tFall = t0 + riseSec + 0.25
  const kF = fall ? x.k(tFall, 0.9, E.io2) : 0
  const level = (fall ? lerp(peak, now, kF) : peak) * kR
  const maxV = peak * 1.1
  let info: LBox | null = null
  const top = board(x, x.s('title', '高预期也意味着高波动'), {
    paint: (g) => {
      if (!info) return
      const b = info
      const base = Math.min(bh(b) * 0.2, bw(b) * 0.22)
      const cy = ty(x, bcy(b))
      txt(g, fmtNum(level, decOf(now)), tx(x, b.x0), cy - base * 0.5, { size: base * 1.6, weight: 900, fam: 'num', color: kF > 0.01 ? pal.downInk : pal.upInk, maxW: bw(b) })
      if (fall && kF > 0.01) txt(g, `距高点 −${(((peak - now) / peak) * 100 * kF).toFixed(0)}%`, tx(x, b.x0), cy + base * 0.6, { size: base * 0.55, weight: 800, color: pal.downInk, maxW: bw(b) })
      txt(g, x.s('sub', ''), tx(x, b.x0), cy + base * 1.35, { size: base * 0.42, weight: 500, color: pal.sub, maxW: bw(b) })
    }
  })
  const A = splitArea(x, top, 0.55)
  info = A.info
  const S = A.scene
  const z = -fh * 0.1
  const cx = bcx(S)
  const br = Math.min(bw(S) * 0.18, bh(S) * 0.14) * bulbK
  const tubeR = br * 0.42
  const yB = S.y1 - br
  const yT = S.y0 + br * 0.3
  const tubeL = yB - yT
  const lv = (v: number): number => yB - br * 0.6 - (tubeL - br * 0.6) * (v / maxV)
  // 刻度板
  sc.quad(root, cx + br * 1.1, yT, z + tubeR, br * 2.2, tubeL, {
    layer: 1,
    flat: true,
    tex: (g, w, h) => {
      for (let i = 0; i <= 5; i += 1) {
        const v = (maxV * i) / 5
        const yy = lv(v) - yT
        g.fillStyle = pal.mute
        g.fillRect(0, yy - 1, w * 0.3, 2)
        txt(g, fmtNum(v), w * 0.38, yy, { size: Math.min(w * 0.28, h * 0.06), weight: 700, fam: 'num', color: pal.sub, bg: pal.solid })
      }
      // 高点标记
      const yp = lv(peak) - yT
      g.fillStyle = pal.acc2
      g.fillRect(0, yp - 2, w * 0.45, 4)
    }
  })
  const liq = kF > 0.01 ? mixColor(pal.up, pal.down, kF) : pal.up
  // 液柱 + 球泡
  const top2 = lv(level)
  sc.cyl(root, cx, (top2 + yB) / 2, z, tubeR * 0.62, Math.max(1, yB - top2), { fill: liq, top: { fill: mixColor(liq, '#FFFFFF', 0.3) }, layer: 2 }, { n: 16 })
  sphere(x, root, [cx, yB, z], br * 0.82, liq, { layer: 3, glow: 0.4 })
  // 玻璃管（半透明）
  sc.cyl(root, cx, (yT + yB) / 2, z, tubeR, tubeL, { fill: pal.dark ? '#BFD7FF' : '#9FB3CC', alpha: 0.22, top: { fill: '#FFFFFF', alpha: 0.4 }, layer: 4 }, { n: 18 })
  sphere(x, root, [cx, yB, z], br, '#CFE3FF', { layer: 4, alpha: 0.25 })
}

// ── rate-dial 利率表盘 ──────────────────────────────────────────────

function rateDial(x: Tx): void {
  const { sc, pal, root, fh } = x
  const vmin = x.n('min', 0)
  const vmax = Math.max(vmin + 0.1, x.n('max', 8))
  const value = x.n('value', 5.31)
  const hot = x.n('hotFrom', 5)
  const sweep = clamp(x.n('sweepSec', 1.4), 0.2, 5)
  const unit = x.s('unit', '%')
  const t0 = 0.35
  const kS = x.k(t0, sweep, E.outBack)
  const cur = lerp(vmin, value, kS)
  const A0 = Math.PI * 0.75
  const A1 = Math.PI * 2.25
  const ang = (v: number): number => A0 + (A1 - A0) * clamp((v - vmin) / (vmax - vmin), 0, 1)
  let info: LBox | null = null
  const dec = Math.max(1, decOf(value))
  const top = board(x, x.s('title', '十年期美债收益率'), {
    paint: (g) => {
      if (!info) return
      const b = info
      const base = Math.min(bh(b) * 0.22, bw(b) * 0.2)
      const cy = ty(x, bcy(b))
      txt(g, `${cur.toFixed(dec)}${unit}`, tx(x, b.x0), cy - base * 0.3, { size: base * 1.6, weight: 900, fam: 'num', color: cur >= hot ? pal.upInk : pal.accInk, maxW: bw(b) })
      txt(g, x.s('sub', ''), tx(x, b.x0), cy + base * 0.9, { size: base * 0.46, weight: 600, color: pal.sub, maxW: bw(b) })
    }
  })
  const Ar = splitArea(x, top, 0.42)
  info = Ar.info
  const S = Ar.scene
  const r = Math.min(bw(S), bh(S)) * 0.47
  const cx = bcx(S)
  const cy = bcy(S)
  const z = -fh * 0.1
  sc.cyl(root, cx, cy, z + r * 0.08, r, r * 0.16, { fill: plateCol(x, 1), front: { fill: plateCol(x, 0.3) }, layer: 1 }, { axis: 'z', n: 40 })
  const face = pal.dark ? '#0F1A2E' : '#FFFFFF'
  sc.quad(root, cx - r * 0.94, cy - r * 0.94, z - r * 0.005, r * 1.88, r * 1.88, {
    layer: 2,
    flat: true,
    texBg: face,
    tex: (g, w) => {
      const c0 = w / 2
      const R0 = w * 0.47
      g.fillStyle = face
      g.beginPath()
      g.arc(c0, c0, R0, 0, Math.PI * 2)
      g.fill()
      // 高位区
      g.strokeStyle = rgba(pal.up, 0.85)
      g.lineWidth = w * 0.05
      g.beginPath()
      g.arc(c0, c0, R0 * 0.86, ang(hot), A1)
      g.stroke()
      g.strokeStyle = rgba(pal.acc, 0.6)
      g.beginPath()
      g.arc(c0, c0, R0 * 0.86, A0, ang(hot))
      g.stroke()
      const n = 10
      for (let i = 0; i <= n; i += 1) {
        const v = lerp(vmin, vmax, i / n)
        const a = ang(v)
        g.strokeStyle = pal.ink
        g.lineWidth = Math.max(1, w * (i % 2 ? 0.006 : 0.012))
        g.beginPath()
        g.moveTo(c0 + Math.cos(a) * R0 * 0.72, c0 + Math.sin(a) * R0 * 0.72)
        g.lineTo(c0 + Math.cos(a) * R0 * (i % 2 ? 0.66 : 0.6), c0 + Math.sin(a) * R0 * (i % 2 ? 0.66 : 0.6))
        g.stroke()
        if (i % 2 === 0) txt(g, fmtNum(v, Number.isInteger(v) ? 0 : 1), c0 + Math.cos(a) * R0 * 0.47, c0 + Math.sin(a) * R0 * 0.47, { size: w * 0.07, weight: 800, fam: 'num', color: pal.ink, align: 'center', bg: face })
      }
    }
  })
  // 指针（立体细条）+ 中心轴
  const a = ang(cur)
  const deg = (a * 180) / Math.PI
  const mN: Mat = chain(root, mT(cx, cy, z - r * 0.06), mRotAt(0, 0, 0, 0, 0, deg))
  block(x, mN, r * 0.34, 0, 0, r * 0.82, r * 0.05, r * 0.05, pal.acc, { layer: 3, glow: 0.6 })
  sc.cyl(root, cx, cy, z - r * 0.07, r * 0.08, r * 0.06, { fill: pal.acc2, front: { fill: mixColor(pal.acc2, '#FFFFFF', 0.3) }, layer: 4 }, { axis: 'z', n: 18 })
}

// ── cost-basket 成本篮子 ────────────────────────────────────────────

function costBasket(x: Tx): void {
  const { sc, pal, root, fh } = x
  const items = x
    .list('items', '')
    .slice(0, 5)
    .map((f) => ({ name: f[0] ?? '', v: numOf(f[1], 0) }))
    .filter((it) => it.name)
  if (!items.length) return
  const unit = x.s('unit', '%')
  const dropSec = clamp(x.n('dropSec', 0.45), 0.1, 1.5)
  const bwK = clamp(x.n('basketW', 0.7), 0.4, 0.95)
  const t0 = 0.3
  const n = items.length
  const top = board(x, x.s('title', '服务器内存合约价'), {})
  const S = areaBelow(x, top)
  const z = -fh * 0.12
  const W0 = bw(S) * bwK
  const bh0 = bh(S) * 0.45
  const bd = W0 * 0.42
  const cx = bcx(S)
  const yb = S.y1
  // 篮子：底 + 四面网格（半透明）
  const wire = pal.dark ? '#8FA6C8' : '#5E6B80'
  sc.box(root, cx, yb - bh0 * 0.03, z, W0, bh0 * 0.06, bd, { fill: mixColor(wire, '#000000', 0.4), top: { fill: mixColor(wire, '#000000', 0.2) }, layer: 1 })
  const net = (g: CanvasRenderingContext2D, w: number, h: number): void => {
    g.strokeStyle = wire
    g.lineWidth = Math.max(1, h * 0.03)
    g.strokeRect(0, 0, w, h)
    g.lineWidth = Math.max(1, h * 0.012)
    for (let i = 1; i < 8; i += 1) {
      g.beginPath()
      g.moveTo((w * i) / 8, 0)
      g.lineTo((w * i) / 8, h)
      g.stroke()
    }
    for (let j = 1; j < 3; j += 1) {
      g.beginPath()
      g.moveTo(0, (h * j) / 3)
      g.lineTo(w, (h * j) / 3)
      g.stroke()
    }
  }
  // 后面那片网先画（在商品后面），前面那片最后画
  sc.quad(root, cx - W0 / 2, yb - bh0, z + bd / 2, W0, bh0, { layer: 1, flat: true, tex: net, alpha: 0.7 })
  const slot = W0 / n
  items.forEach((it, i) => {
    const k = x.k(t0 + dropSec * i, dropSec * 1.2, E.outBounce)
    if (k <= 0.001) return
    const s = Math.min(slot * 0.78, bh0 * 0.85)
    const bx = cx - W0 / 2 + slot * (i + 0.5)
    const by = lerp(S.y0 + s * 0.5, yb - bh0 * 0.06 - s / 2, k)
    const col = sliceCol(x, i)
    block(x, root, bx, by, z, s, s, s * 0.8, col, {
      front: (g, w, h) => txt(g, it.name, w / 2, h / 2, { size: h * 0.16, weight: 800, color: '#FFFFFF', align: 'center', maxW: w * 0.9, bg: col }),
      layer: 2
    })
    // 价签：落进去以后翻出来
    const kT = x.k(t0 + dropSec * i + dropSec * 0.9, 0.35, E.outBack)
    if (kT > 0.01) {
      const up = it.v >= 0
      const tc = mixColor(up ? pal.up : pal.down, '#000000', 0.25)
      const size = Math.max(fh * 0.06, s * 0.2)
      const m: Mat = chain(root, mT(bx, yb - bh0 - size * 1.4, z - bd * 0.6), mRotAt(0, 0, 0, 90 * (1 - kT), 0, 0))
      tagBox(x, m, `${up ? '+' : '−'}${rollNum(fmtNum(Math.abs(it.v), decOf(it.v)), kT)}${unit}`, 0, 0, 0, size, tc, { fam: 'num', weight: 900, layer: 5 })
    }
  })
  sc.quad(root, cx - W0 / 2, yb - bh0, z - bd / 2, W0, bh0, { layer: 3, flat: true, tex: net, alpha: 0.85 })
}

// ── gdp-globe 地球对比 ──────────────────────────────────────────────

/** 常见国家 / 地区的大致经纬度（度） */
const GEO: Record<string, [number, number]> = {
  美国: [39, -98], 中国: [35, 104], 日本: [36, 138], 欧洲: [50, 10], 欧盟: [50, 10], 英国: [54, -2], 德国: [51, 10], 法国: [46, 2], 印度: [21, 78],
  韩国: [36, 128], 台湾: [23.7, 121], 中国台湾: [23.7, 121], 加拿大: [56, -106], 沙特: [24, 45], 沙特阿拉伯: [24, 45], 澳大利亚: [-25, 134], 巴西: [-10, -52],
  俄罗斯: [60, 90], 荷兰: [52, 5], 瑞士: [47, 8], 香港: [22.3, 114.2], 新加坡: [1.3, 103.8], 硅谷: [37.4, -122.1], 西雅图: [47.6, -122.3], 奥斯汀: [30.3, -97.7]
}

function gdpGlobe(x: Tx): void {
  const { sc, pal, root, fh } = x
  const pins = x
    .list('pins', '')
    .slice(0, 6)
    .map((f, i) => ({ name: f[0] ?? '', val: f[1] ?? '', v: numOf(f[1], 0), geo: GEO[(f[0] ?? '').trim()] ?? ([20 - i * 15, -60 + i * 70] as [number, number]) }))
    .filter((p) => p.name)
  const spin = clamp(x.n('spin', 6), 0, 40)
  const pinH = clamp(x.n('pinH', 0.35), 0.05, 0.8)
  const showGrid = x.b('meridians', true)
  const ocean = x.s('oceanColor', '#123A6B') || '#123A6B'
  const t0 = 0.3
  const top = board(x, x.s('title', '全球市值版图'), {})
  const S = areaBelow(x, top)
  const r = Math.min(bw(S), bh(S)) * 0.36
  const cx = bcx(S)
  const cy = bcy(S) + r * 0.1
  const cz = -fh * 0.1 - r
  // 转到第一个钉的经度正对镜头，之后慢慢转
  // 几个钉的经度取圆周平均（尽量都转到正面）
  const lon0 = pins.length ? (Math.atan2(pins.reduce((s, p) => s + Math.sin((p.geo[1] * Math.PI) / 180), 0), pins.reduce((s, p) => s + Math.cos((p.geo[1] * Math.PI) / 180), 0)) * 180) / Math.PI : 0
  const kTurn = x.k(t0, 1.2, E.io3)
  const rot = lerp(lon0 + 120, lon0, kTurn) + Math.max(0, x.T - t0 - 1.2) * spin
  const P3 = (lat: number, lon: number, rr = r): V3 => {
    const la = (lat * Math.PI) / 180
    const lo = ((lon - rot) * Math.PI) / 180
    // 稍微俯视 18°
    const y0 = -Math.sin(la) * rr
    const zz = -Math.cos(la) * Math.cos(lo) * rr
    const xx = Math.cos(la) * Math.sin(lo) * rr
    const tt = (18 * Math.PI) / 180
    return [cx + xx, cy + y0 * Math.cos(tt) - zz * Math.sin(tt), cz + zz * Math.cos(tt) + y0 * Math.sin(tt)]
  }
  sphere(x, root, [cx, cy, cz], r, ocean, { layer: 1, glow: 0.25 })
  if (showGrid) {
    const lines: V3[][] = []
    for (let lo = -180; lo < 180; lo += 30) {
      const pts: V3[] = []
      for (let la = -80; la <= 80; la += 10) pts.push(P3(la, lo))
      lines.push(pts)
    }
    for (let la = -60; la <= 60; la += 30) {
      const pts: V3[] = []
      for (let lo = -180; lo <= 180; lo += 10) pts.push(P3(la, lo))
      lines.push(pts)
    }
    // 只画朝镜头那一半
    for (const pts of lines) {
      let seg: V3[] = []
      for (const p of pts) {
        if (p[2] < cz) seg.push(p)
        else {
          if (seg.length > 1) sc.line(root, seg, rgba(pal.acc, 0.55), Math.max(1, fh * 0.003), { layer: 2, noFit: true })
          seg = []
        }
      }
      if (seg.length > 1) sc.line(root, seg, rgba(pal.acc, 0.55), Math.max(1, fh * 0.003), { layer: 2, noFit: true })
    }
  }
  const vmax = Math.max(1e-6, ...pins.map((p) => Math.abs(p.v)))
  const size = Math.max(fh * 0.045, r * 0.11)
  const hgtOf = (p: (typeof pins)[number], k: number): number => r * pinH * (0.35 + 0.65 * (Math.abs(p.v) / vmax)) * k
  // 字牌互相压住时（中国 / 日本这种挨着的），按光柱升到顶的位置排一遍：后面的往上让，整段动画都用同一个让开量
  const g0 = x.c
  g0.save()
  g0.font = `800 ${size * sc.textScale}px sans-serif`
  const placed: Array<{ x0: number; x1: number; y0: number; y1: number }> = []
  const th = size * 1.7
  // 候选：原位 → 左右错开 → 往上 / 往下一格…；不压标题、不出板子
  const lift = pins.map((p): [number, number] => {
    const base = P3(p.geo[0], p.geo[1])
    if (base[2] > cz + r * 0.6) return [0, 0]
    const tip = P3(p.geo[0], p.geo[1], r + hgtOf(p, 1))
    const w = g0.measureText(`${p.name} ${p.val}`).width + size * 1.1
    const y0 = tip[1] - size * 1.2
    // 字牌比板子靠近镜头，投影出来会往外放大：板子边界按字牌的深度缩回来
    const pz = (sc.f + tip[2] - r * 0.05) / sc.f
    // 再留半个字高的边（卡片整体还会斜着转一点）
    const BB = { x0: S.x0 * pz + size * 0.5, x1: S.x1 * pz - size * 0.5, y0: top * pz, y1: S.y1 * pz }
    const free = (cx: number, cy: number): boolean =>
      cy - th / 2 >= BB.y0 &&
      cy + th / 2 <= BB.y1 &&
      cx - w / 2 >= BB.x0 &&
      cx + w / 2 <= BB.x1 &&
      !placed.some((q) => cx - w / 2 < q.x1 + size * 0.2 && cx + w / 2 > q.x0 - size * 0.2 && cy - th / 2 < q.y1 + size * 0.1 && cy + th / 2 > q.y0 - size * 0.1)
    // 先把字牌推回板子里（左右不出板）
    const in0 = clamp(tip[0], BB.x0 + w / 2, Math.max(BB.x0 + w / 2, BB.x1 - w / 2)) - tip[0]
    let best: [number, number] = [in0, 0]
    search: for (const row of [0, -1, 1, -2, 2, -3]) {
      for (const dx of [in0, in0 - w * 0.55, in0 + w * 0.55]) {
        if (free(tip[0] + dx, y0 + row * th * 1.1)) {
          best = [dx, row * th * 1.1]
          break search
        }
      }
    }
    placed.push({ x0: tip[0] + best[0] - w / 2, x1: tip[0] + best[0] + w / 2, y0: y0 + best[1] - th / 2, y1: y0 + best[1] + th / 2 })
    return best
  })
  g0.restore()
  pins.forEach((p, i) => {
    const k = x.k(t0 + 1.0 + i * 0.25, 0.5, E.outBack)
    const base = P3(p.geo[0], p.geo[1])
    if (k <= 0.001 || base[2] > cz + r * 0.6) return
    const hgt = hgtOf(p, k)
    const tip = P3(p.geo[0], p.geo[1], r + hgt)
    const col = i === 0 ? pal.acc : sliceCol(x, i + 1)
    sc.line(root, [base, tip], col, Math.max(3, fh * 0.012), { layer: 3, glow: 14 * x.U })
    sphere(x, root, tip, fh * 0.012, col, { layer: 4, glow: 1 })
    const dx = lift[i][0] * k
    const dy = lift[i][1] * k
    const ly = tip[1] - size * 1.2 + dy
    // 让开了就从光柱顶拉一根细线到字牌
    if (Math.abs(dx) + Math.abs(dy) > 1) sc.line(root, [tip, [tip[0] + dx, ly + (dy > 0 ? -th / 2 : th / 2), tip[2] - r * 0.05]], rgba(col, 0.85), Math.max(1.5, fh * 0.004), { layer: 4 })
    tagBox(x, root, `${p.name} ${p.val}`, tip[0] + dx, ly, tip[2] - r * 0.05, size, mixColor(col, '#000000', 0.45), { layer: 5, alpha: k })
  })
}

// ── calendar-flip 日历翻页 ──────────────────────────────────────────

function calendarFlip(x: Tx): void {
  const { sc, pal, root, fw, fh } = x
  const raw = x.s('title', '2023-11-17')
  const m = raw.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  const pages = Math.round(clamp(x.n('pages', 6), 1, 14))
  const flipSec = clamp(x.n('flipSec', 0.18), 0.05, 1)
  const t0 = 0.4
  const day = m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null
  const pageOf = (back: number): { y: string; md: string; d: string } => {
    if (!day) return { y: '', md: '', d: back === 0 ? raw : '' }
    const d = new Date(day.getTime() - back * 86400000)
    return { y: String(d.getUTCFullYear()), md: `${d.getUTCMonth() + 1} 月`, d: String(d.getUTCDate()) }
  }
  slab(x, root, fw, fh, null)
  const S: LBox = { x0: -fw / 2 + pad7(x), y0: -fh / 2 + pad7(x), x1: fw / 2 - pad7(x), y1: fh / 2 - pad7(x) }
  const wide = bw(S) / bh(S) > 1.25
  const calW = wide ? Math.min(bw(S) * 0.46, bh(S) * 0.95) : Math.min(bw(S) * 0.7, bh(S) * 0.55)
  const calH = calW * 0.92
  const ccx = wide ? S.x0 + calW / 2 : bcx(S)
  const ccy = wide ? bcy(S) : S.y0 + calH / 2
  const z = -fh * 0.1
  // 底座（斜面）
  sc.box(root, ccx, ccy + calH * 0.5, z + calW * 0.1, calW * 1.04, calH * 0.08, calW * 0.36, { fill: mixColor(plateCol(x, 1), pal.acc2, 0.45), top: { fill: mixColor(plateCol(x, 0.5), pal.acc2, 0.45) }, layer: 1 })
  const face = '#FFFFFF'
  const paintPage = (back: number) => (g: CanvasRenderingContext2D, w: number, h: number): void => {
    const pg = pageOf(back)
    g.fillStyle = face
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#E5484D'
    g.fillRect(0, 0, w, h * 0.22)
    txt(g, `${pg.y} ${pg.md}`.trim(), w / 2, h * 0.11, { size: h * 0.12, weight: 800, fam: 'num', color: '#FFFFFF', align: 'center', bg: '#E5484D', maxW: w * 0.9 })
    txt(g, pg.d, w / 2, h * 0.6, { size: h * (day ? 0.48 : 0.16), weight: 900, fam: 'num', color: '#0E1726', align: 'center', bg: face, maxW: w * 0.9 })
    // 两个装订环
    g.fillStyle = '#3A4659'
    g.fillRect(w * 0.25, 0, w * 0.04, h * 0.06)
    g.fillRect(w * 0.71, 0, w * 0.04, h * 0.06)
  }
  // 当前露出来的那一页 + 正在翻过去的那一页（绕上沿翻）
  const kF = c01((x.T - t0) / (flipSec * pages))
  const turned = Math.min(pages, Math.floor(kF * pages + 1e-6))
  const cur = pages - turned
  const pTop = ccy - calH / 2
  sc.quad(root, ccx - calW / 2, pTop, z, calW, calH, { layer: 2, flat: true, texBg: face, tex: paintPage(Math.max(0, cur - 1)) })
  if (cur > 0) {
    const u = kF * pages - turned
    const mP: Mat = chain(root, mRotAt(ccx, pTop, z - 1, -170 * E.in2(u), 0, 0))
    sc.quad(mP, ccx - calW / 2, pTop, z - 1, calW, calH, { layer: 3, flat: true, texBg: face, tex: paintPage(cur), alpha: 1 - u * 0.4 })
  }
  // 当天事件
  const kE = x.k(t0 + flipSec * pages + 0.1, 0.4, E.outBack)
  if (kE > 0.01) {
    const ev = x.s('event', '')
    const then = x.s('then', '')
    const ex = wide ? S.x0 + calW + (bw(S) - calW) / 2 : bcx(S)
    const ey = wide ? bcy(S) - fh * 0.08 : S.y0 + calH + (bh(S) - calH) * 0.4
    const size = Math.max(fh * 0.055, Math.min(fw * 0.04, (wide ? bw(S) - calW : bw(S)) * 0.06))
    const mE: Mat = chain(root, mT(ex, ey, z - fh * 0.02), mS(Math.max(0.01, kE)))
    if (ev) tagBox(x, mE, ev, 0, 0, 0, size, mixColor('#E5484D', '#000000', 0.2), { layer: 5, glow: 0.3 })
    if (then) tagBox(x, mE, `→ ${then}`, 0, size * 2.2, 0, size * 0.72, pal.dark ? '#0F1A2E' : '#FFFFFF', { ink: pal.ink, weight: 700, layer: 5 })
  }
}

// ── countdown 倒计时 ────────────────────────────────────────────────

function countdown(x: Tx): void {
  const { sc, pal, root, fw, fh } = x
  const from = Math.round(clamp(x.n('from', 11), 1, 99))
  const tick = clamp(x.n('tickSec', 0.18), 0.05, 1)
  const shards = Math.round(clamp(x.n('shards', 18), 0, 60))
  const t0 = 0.35
  const tZero = t0 + tick * from
  const T = x.T
  const curN = T < t0 ? from : Math.max(0, from - Math.floor((T - t0) / tick))
  const u = T < t0 || curN === 0 ? 0 : ((T - t0) % tick) / tick
  slab(x, root, fw, fh, null)
  const z = -fh * 0.08
  const kB = x.k(tZero, 0.5, E.out3)
  const tw = Math.min(fw * 0.32, fh * 0.6)
  const th = tw * 1.2
  const cy = -fh * 0.06
  const face = pal.dark ? '#16243C' : '#F2F4F8'
  const digit = (n: number, half: 'top' | 'bot') => (g: CanvasRenderingContext2D, w: number, h: number): void => {
    g.fillStyle = face
    g.fillRect(0, 0, w, h)
    txt(g, String(n), w / 2, half === 'top' ? h : 0, { size: h * 1.5, weight: 900, fam: 'num', color: pal.ink, align: 'center', bg: face })
    g.fillStyle = 'rgba(0,0,0,0.25)'
    g.fillRect(0, half === 'top' ? h - 2 : 0, w, 2)
  }
  if (kB < 1) {
    const a = 1 - kB
    // 下一张数字在后面，上半片翻下来
    const next = Math.max(0, curN - 1)
    sc.quad(root, -tw / 2, cy - th / 2, z, tw, th / 2, { layer: 1, flat: true, texBg: face, tex: digit(u > 0 ? next : curN, 'top'), alpha: a })
    sc.quad(root, -tw / 2, cy, z, tw, th / 2, { layer: 1, flat: true, texBg: face, tex: digit(curN, 'bot'), alpha: a })
    if (u > 0) {
      const ang = 180 * E.in2(u)
      const mF: Mat = chain(root, mRotAt(0, cy, z - 1, -ang, 0, 0))
      if (ang < 90) sc.quad(mF, -tw / 2, cy - th / 2, z - 1, tw, th / 2, { layer: 2, flat: true, texBg: face, tex: digit(curN, 'top'), alpha: a })
      else sc.quad(chain(root, mRotAt(0, cy, z - 1, 180 - ang, 0, 0)), -tw / 2, cy, z - 1, tw, th / 2, { layer: 2, flat: true, texBg: face, tex: digit(next, 'bot'), alpha: a })
    }
    sc.box(root, 0, cy, z + 2, tw * 1.08, th * 1.06, tw * 0.12, { fill: mixColor(plateCol(x, 1), pal.acc2, 0.4), front: { fill: mixColor(plateCol(x, 0.6), pal.acc2, 0.4) }, layer: 0 })
  }
  // 到 0 炸开：碎片四散，标题落出来
  if (T >= tZero && shards > 0) {
    const r = x.rand(7)
    const k = c01((T - tZero) / 0.9)
    for (let i = 0; i < shards; i += 1) {
      const a = r() * Math.PI * 2
      const sp = (0.4 + r() * 0.6) * Math.min(fw, fh) * 0.45
      const p: V3 = [Math.cos(a) * sp * E.out3(k), cy + Math.sin(a) * sp * E.out3(k), z - r() * fh * 0.1]
      if (k < 1) sc.box(chain(root, mT(p[0], p[1], p[2]), mRotAt(0, 0, 0, k * 400 * r(), k * 300, 0)), 0, 0, 0, tw * 0.1, tw * 0.1, tw * 0.03, { fill: pal.acc, layer: 3, alpha: 1 - k, noFit: true })
    }
  }
  if (kB > 0.01) {
    const size = Math.max(fh * 0.12, tw * 0.22)
    const m: Mat = chain(root, mT(0, cy - size * 0.3, z), mS(Math.max(0.01, E.outBack(kB))))
    tagBox(x, m, x.s('title', '11 天'), 0, 0, 0, size, mixColor(pal.acc, '#000000', 0.3), { fam: 'num', weight: 900, layer: 4, glow: 0.6 })
    const sub = x.s('sub', '')
    if (sub) tagBox(x, m, sub, 0, size * 1.6, 0, size * 0.42, pal.dark ? '#0F1A2E' : '#FFFFFF', { ink: pal.ink, weight: 700, layer: 4 })
  }
}

// ── hourglass 沙漏 ──────────────────────────────────────────────────

function hourglass(x: Tx): void {
  const { sc, pal, root, fh } = x
  const flowSec = clamp(x.n('flowSec', 2.4), 0.3, 8)
  const grains = Math.round(clamp(x.n('grains', 24), 0, 80))
  const flipIn = x.b('flipIn', true)
  const sand = x.s('sandColor', '#F2C14E') || '#F2C14E'
  const unit = x.s('unit', '毫秒')
  const value = x.n('value', 64)
  const t0 = 0.3
  const tFlip = flipIn ? 0.6 : 0
  const kFlip = flipIn ? x.k(t0, tFlip, E.io3) : 1
  const tFlow = t0 + tFlip
  const kS = x.k(tFlow, flowSec, E.lin)
  let info: LBox | null = null
  const top = board(x, x.s('title', '每 64 毫秒刷新一次'), {
    paint: (g) => {
      if (!info) return
      const b = info
      const base = Math.min(bh(b) * 0.2, bw(b) * 0.22)
      const cy = ty(x, bcy(b))
      txt(g, `${rollNum(fmtNum(value, decOf(value)), x.k(tFlow, flowSec * 0.8, E.out2))}`, tx(x, b.x0), cy - base * 0.5, { size: base * 1.7, weight: 900, fam: 'num', color: pal.accInk, maxW: bw(b) })
      txt(g, unit, tx(x, b.x0), cy + base * 0.65, { size: base * 0.6, weight: 800, color: pal.ink, maxW: bw(b) })
      txt(g, x.s('sub', ''), tx(x, b.x0), cy + base * 1.4, { size: base * 0.45, weight: 500, color: pal.sub, maxW: bw(b) })
    }
  })
  const A = splitArea(x, top, 0.5)
  info = A.info
  const S = A.scene
  const H = Math.min(bh(S) * 0.96, bw(S) * 1.5)
  const Rg = H * 0.27
  const cx = bcx(S)
  const cy = bcy(S)
  const z = -fh * 0.1 - Rg
  const M: Mat = chain(root, mRotAt(cx, cy, z, 0, 0, 180 * (1 - kFlip)))
  const frame = pal.dark ? '#8C6A3A' : '#7A5A30'
  for (const sy of [-1, 1]) sc.cyl(M, cx, cy + sy * (H / 2 - H * 0.03), z, Rg * 1.18, H * 0.06, { fill: frame, top: { fill: mixColor(frame, pal.acc2, 0.5) }, layer: 1 }, { n: 24 })
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2 + 0.5
    sc.cyl(M, cx + Math.cos(a) * Rg * 1.05, cy, z + Math.sin(a) * Rg * 1.05, H * 0.018, H * 0.9, { fill: frame, layer: i === 0 ? 4 : 1 }, { n: 8 })
  }
  // 玻璃：按高度切几段圆柱拼出两个锥
  const seg = 10
  const half = H * 0.44
  const radAt = (t: number): number => Rg * (0.12 + 0.88 * Math.pow(Math.abs(t), 0.85))
  const topLevel = 1 - kS
  const botLevel = kS
  for (let i = 0; i < seg * 2; i += 1) {
    const t = -1 + (i + 0.5) / seg
    const y = cy + t * half
    const r = radAt(t)
    // 上半：沙从下往上占到 topLevel（上锥 t<0：越靠近细腰越先空）
    const isTop = t < 0
    const fillTop = isTop && -t < topLevel * 0.95 + 0.05 && kFlip > 0.99 ? true : false
    const fillBot = !isTop && t > 1 - botLevel * 0.9
    if ((isTop && (kFlip < 0.99 ? true : fillTop)) || fillBot) sc.cyl(M, cx, y, z, r * 0.9, half / seg, { fill: sand, top: { fill: mixColor(sand, '#FFFFFF', 0.3) }, layer: 2 }, { n: 16 })
  }
  for (let i = 0; i < seg * 2; i += 1) {
    const t = -1 + (i + 0.5) / seg
    sc.cyl(M, cx, cy + t * half, z, radAt(t), half / seg, { fill: pal.dark ? '#CFE3FF' : '#9FB3CC', alpha: 0.18, layer: 3 }, { n: 18 })
  }
  // 细腰那条沙流 + 沙粒
  if (kFlip > 0.99 && kS < 1) {
    sc.line(root, [[cx, cy, z - Rg * 0.05], [cx, cy + half * (1 - botLevel * 0.9), z - Rg * 0.05]], sand, Math.max(1.5, H * 0.008), { layer: 4 })
    const r = x.rand(3)
    for (let i = 0; i < grains; i += 1) {
      const ph = r()
      const life = (x.T * 1.6 + ph) % 1
      sphere(x, root, [cx + (r() - 0.5) * Rg * 0.08, cy + life * half * (1 - botLevel * 0.9), z - Rg * 0.06], H * 0.006, sand, { layer: 5, noFit: true })
    }
  }
}

// ── event-pin 事件钉 ────────────────────────────────────────────────

function eventPin(x: Tx): void {
  const { sc, pal, root, fw, fh } = x
  const pins = x.list('pins', '').map((f) => f.join('，')).filter(Boolean).slice(0, 4)
  const dropSec = clamp(x.n('dropSec', 0.4), 0.1, 1.5)
  const tilt = clamp(x.n('mapTilt', 55), 25, 78)
  const pinCol = x.s('pinColor', '#F04438') || '#F04438'
  const t0 = 0.3
  const top = board(x, x.s('title', '搬走了'), { logo: true })
  const S = areaBelow(x, top)
  const toG: Mat = chain(mT(bcx(S), bcy(S) + bh(S) * 0.18, -fh * 0.06), mRx(tilt))
  const MG: Mat = chain(root, toG)
  const gw = bw(S)
  const gd = bh(S) * 1.4
  const ground = pal.dark ? '#14243C' : '#E3E8EF'
  sc.quad(MG, -gw / 2, -gd / 2, 0, gw, gd, {
    layer: 1,
    flat: true,
    texBg: ground,
    tex: (g, w, h) => {
      g.fillStyle = ground
      g.fillRect(0, 0, w, h)
      g.strokeStyle = rgba(pal.acc, 0.25)
      g.lineWidth = Math.max(1, w * 0.002)
      for (let i = 1; i < 12; i += 1) {
        g.beginPath()
        g.moveTo((w * i) / 12, 0)
        g.lineTo((w * i) / 12, h)
        g.stroke()
      }
      for (let j = 1; j < 8; j += 1) {
        g.beginPath()
        g.moveTo(0, (h * j) / 8)
        g.lineTo(w, (h * j) / 8)
        g.stroke()
      }
      // 两条「路」
      g.strokeStyle = rgba(pal.acc2, 0.5)
      g.lineWidth = Math.max(2, w * 0.008)
      g.beginPath()
      g.moveTo(0, h * 0.65)
      g.bezierCurveTo(w * 0.3, h * 0.5, w * 0.6, h * 0.8, w, h * 0.45)
      g.stroke()
    }
  })
  const n = Math.max(1, pins.length)
  pins.forEach((s, i) => {
    const u = n > 1 ? i / (n - 1) : 0.5
    const gp: V3 = [lerp(-gw * 0.3, gw * 0.3, u), lerp(gd * 0.12, -gd * 0.05, u) + (i % 2 ? -gd * 0.08 : 0), 0]
    const base = mApply(toG, gp)
    const k = x.k(t0 + dropSec * i * 1.3, dropSec, E.in2)
    if (k <= 0.001) return
    const land = x.T - (t0 + dropSec * i * 1.3 + dropSec)
    const shake = land > 0 && land < 0.3 ? Math.sin(land * 60) * (1 - land / 0.3) * fh * 0.006 : 0
    const L = fh * 0.2
    const drop = (1 - k) * fh * 0.35
    const tip: V3 = [base[0], base[1] - drop, base[2]]
    const head: V3 = [base[0] + shake, base[1] - L - drop, base[2]]
    sc.line(root, [tip, head], pal.dark ? '#C9D6EA' : '#5E6B80', Math.max(2, fh * 0.006), { layer: 3 })
    sphere(x, root, head, fh * 0.03, pinCol, { layer: 4 })
    // 落地的那一圈
    if (land > 0) {
      const kr = c01(land / 0.5)
      const pts: V3[] = []
      for (let j = 0; j <= 24; j += 1) {
        const a = (j / 24) * Math.PI * 2
        pts.push(mApply(toG, [gp[0] + Math.cos(a) * fh * 0.06 * (0.4 + kr), gp[1] + Math.sin(a) * fh * 0.06 * (0.4 + kr), 0]))
      }
      sc.line(root, pts, pinCol, Math.max(1.5, fh * 0.004), { layer: 2, alpha: 1 - kr * 0.7 })
    }
    // 便签
    const kN = x.k(t0 + dropSec * i * 1.3 + dropSec + 0.1, 0.35, E.outBack)
    if (kN > 0.01) {
      const [main, ...rest] = s.split(/\s*[·•]\s*/)
      const size = Math.max(fh * 0.05, fw * 0.028)
      const m: Mat = chain(root, mT(head[0], head[1] - size * 1.6, head[2] - fh * 0.02), mRotAt(0, 0, 0, 0, 80 * (1 - kN), 0))
      tagBox(x, m, main, 0, 0, 0, size, pal.dark ? '#FFE9A8' : '#FFF3C4', { ink: '#1A1208', layer: 5 })
      if (rest.length) tagBox(x, m, rest.join(' · '), 0, size * 1.75, 0, size * 0.7, mixColor(pinCol, '#000000', 0.2), { fam: 'num', layer: 5 })
    }
  })
}

// ── then-now 当年 vs 现在 ───────────────────────────────────────────

const MAG: Array<[string, number]> = [['万亿', 1e12], ['千亿', 1e11], ['百亿', 1e10], ['亿', 1e8], ['千万', 1e7], ['百万', 1e6], ['万', 1e4], ['千', 1e3], ['k', 1e3], ['K', 1e3], ['M', 1e6], ['G', 1e9], ['T', 1e12], ['P', 1e15]]

/** 「740 kHz」「6 GHz」「8 亿」→ [换算后的数, 单位]（数后面第一段字去掉量级前缀）；解析不了 = null */
function valUnit(s: string | undefined): [number, string] | null {
  const raw = String(s ?? '').replace(/,/g, '')
  const m = raw.match(/[-+−]?\d+(\.\d+)?/)
  if (!m || m.index === undefined) return null
  const v = Number(m[0].replace('−', '-'))
  let rest = raw.slice(m.index + m[0].length).trim().split(/\s+/)[0] ?? ''
  let mul = 1
  for (const [p, f] of MAG) {
    // 单字母前缀后面要跟着单位（GHz、GB），单独一个 T / M 也算量级
    if (rest.startsWith(p) && (p.length > 1 || /^[\u4e00-\u9fff]/.test(p) || rest.length === 1 || /^[A-Za-z]/.test(rest.slice(1)))) {
      mul = f
      rest = rest.slice(p.length)
      break
    }
  }
  return [v * mul, rest]
}

function thenNow(x: Tx): void {
  const { sc, pal, root, fw, fh } = x
  const lf = x.list('left', '')[0] ?? []
  const rf = x.list('right', '')[0] ?? []
  const arrowSec = clamp(x.n('arrowSec', 0.5), 0.1, 2)
  const sepia = clamp(x.n('sepia', 0.6), 0, 1)
  const showDelta = x.b('showDelta', true)
  const unit = x.s('unit', '')
  const t0 = 0.3
  const kL = x.k(t0, 0.45, E.outBack)
  const kA = x.k(t0 + 0.4, arrowSec, E.io2)
  const kR = x.k(t0 + 0.4 + arrowSec, 0.45, E.outBack)
  const top = board(x, x.s('title', '一年多了一半'), { sub: unit || undefined })
  const S = areaBelow(x, top)
  const wide = bw(S) / bh(S) > 1.1
  const cw = wide ? bw(S) * 0.38 : bw(S) * 0.9
  const ch = wide ? bh(S) * 0.92 : bh(S) * 0.4
  const z = -fh * 0.08
  const pos = (i: number): [number, number] => (wide ? [i ? S.x1 - cw / 2 : S.x0 + cw / 2, bcy(S)] : [bcx(S), i ? S.y1 - ch / 2 : S.y0 + ch / 2])
  const old = mixColor('#8A6B45', pal.dark ? '#1A1410' : '#F1E6D2', 0.4)
  const cards: Array<{ f: string[]; k: number; col: string; i: number }> = [
    { f: lf, k: kL, col: mixColor(plateCol(x, 0.8), old, sepia), i: 0 },
    { f: rf, k: kR, col: mixColor(pal.acc, '#000000', 0.15), i: 1 }
  ]
  for (const c of cards) {
    if (c.k <= 0.001) continue
    const [px, py] = pos(c.i)
    const m: Mat = chain(root, mT(px, py, z), mRotAt(0, 0, 0, 0, (c.i ? -1 : 1) * 80 * (1 - c.k), 0))
    const col = c.col
    block(x, m, 0, 0, 0, cw, ch, Math.min(cw, ch) * 0.08, col, {
      front: (g, w, h) => {
        const label = c.f[0] ?? ''
        const val = c.f.slice(1).join('，')
        const ink = c.i ? '#0B1220' : pal.dark ? '#F2E8D8' : '#3A2A16'
        txt(g, /^\d{4}-\d{1,2}$/.test(label) ? fmtDate(label) : label, w / 2, h * 0.24, { size: Math.min(h * 0.14, w * 0.1), weight: 800, color: ink, align: 'center', maxW: w * 0.9, bg: col })
        txt(g, c.i ? rollNum(val, c.k) : val, w / 2, h * 0.62, { size: Math.min(h * 0.26, w * 0.17), weight: 900, fam: 'num', color: ink, align: 'center', maxW: w * 0.9, bg: col })
      },
      glow: c.i ? 0.5 * kR : 0,
      layer: 2
    })
  }
  // 中间箭头推过去
  if (kA > 0.001) {
    const [ax0, ay0] = pos(0)
    const [ax1, ay1] = pos(1)
    const a: V3 = wide ? [ax0 + cw / 2 + fw * 0.01, ay0, z - fh * 0.03] : [ax0, ay0 + ch / 2 + fh * 0.01, z - fh * 0.03]
    const b: V3 = wide ? [ax1 - cw / 2 - fw * 0.01, ay1, z - fh * 0.03] : [ax1, ay1 - ch / 2 - fh * 0.01, z - fh * 0.03]
    const e: V3 = [lerp(a[0], b[0], kA), lerp(a[1], b[1], kA), a[2]]
    sc.line(root, [a, e], pal.acc2, Math.max(4, fh * 0.02), { layer: 3, glow: 10 * x.U })
    const ang = wide ? 0 : 90
    const s = fh * 0.05
    const mH: Mat = chain(root, mT(e[0], e[1], e[2]), mRotAt(0, 0, 0, 0, 0, ang))
    sc.face(mH, [[s, 0, 0], [-s * 0.6, -s * 0.8, 0], [-s * 0.6, s * 0.8, 0]], [0, 0, -1], { fill: pal.acc2, cull: false, layer: 3 })
  }
  // 变化值
  // 两边单位换算到同一量级（740 kHz → 6 GHz 算 ×8108）；单位不一样（GB 对 元）不算
  const ua = valUnit(lf[1])
  const ub = valUnit(rf[1])
  const same = !!ua && !!ub && ua[1] === ub[1]
  const va = same && ua ? ua[0] : NaN
  const vb = same && ub ? ub[0] : NaN
  const kD = x.k(t0 + 0.4 + arrowSec + 0.4, 0.35, E.outBack)
  if (showDelta && kD > 0.01 && Number.isFinite(va) && Number.isFinite(vb) && va !== 0) {
    const ch2 = vb / va - 1
    const up = ch2 >= 0
    const r = vb / va
    const s = r >= 10 ? `×${fmtNum(r, 0)}` : `${up ? '+' : '−'}${Math.abs(ch2 * 100).toFixed(0)}%`
    const size = Math.max(fh * 0.06, fw * 0.035)
    const [px, py] = pos(1)
    const m: Mat = chain(root, mT(wide ? px : px + cw * 0.32, wide ? py - ch / 2 - size * 0.2 : py - ch / 2, z - fh * 0.06), mS(Math.max(0.01, kD)))
    tagBox(x, m, s, 0, 0, 0, size, mixColor(up ? pal.up : pal.down, '#000000', 0.25), { fam: 'num', weight: 900, layer: 5 })
  }
}

// ── summary-stack 三点结论卡堆 ──────────────────────────────────────

function summaryStack(x: Tx): void {
  const { pal, root, fw, fh } = x
  const items = x.s('items', '').split('|').map((s) => s.trim()).filter(Boolean).slice(0, 5)
  if (!items.length) return
  const n = items.length
  const fan = clamp(x.n('fan', 10), 0, 30)
  const deal = clamp(x.n('dealSec', 0.35), 0.1, 1.5)
  const numbered = x.b('numbered', true)
  const t0 = 0.45
  const size = Math.max(fh * 0.075, fw * 0.035)
  // 标题牌在上面
  const kT = x.k(0.2, 0.4, E.outBack)
  if (kT > 0.01) tagBox(x, chain(root, mT(0, -fh * 0.42, 0), mS(Math.max(0.01, kT))), x.s('title', '总结'), 0, 0, -fh * 0.05, size, mixColor(pal.acc, '#000000', 0.25), { layer: 6, glow: 0.4 })
  const cwid = Math.min((fw * 0.9) / n, fh * 0.62)
  const chh = Math.min(fh * 0.7, cwid * 1.35)
  const yC = fh * 0.06
  for (let i = n - 1; i >= 0; i -= 1) {
    const k = x.k(t0 + deal * i, deal * 1.4, E.outBack)
    const off = (i - (n - 1) / 2)
    const tx0 = off * cwid * 1.04
    const px = lerp(0, tx0, k)
    const rz = lerp(0, off * fan * 0.5, k)
    const lift = Math.sin(c01(k) * Math.PI) * fh * 0.06
    const m: Mat = chain(root, mT(px, yC - lift, -fh * 0.04 - (n - i) * 2 - k * fh * 0.03), mRotAt(0, chh * 0.6, 0, 0, -off * 6 * k, rz))
    const col = i % 2 ? (pal.dark ? '#16243C' : '#FFFFFF') : pal.dark ? '#1C2D4A' : '#F2F4F8'
    slab(x, m, cwid * 0.94, chh, (g, w, h) => {
      g.fillStyle = sliceCol(x, i)
      g.fillRect(0, 0, w, h * 0.04)
      const yy = numbered ? h * 0.62 : h * 0.5
      if (numbered) txt(g, String(i + 1).padStart(2, '0'), w / 2, h * 0.25, { size: h * 0.2, weight: 900, fam: 'num', color: sliceCol(x, i), align: 'center', bg: col })
      const s = items[i]
      // 长的拆两行
      const lines = s.length > 7 && /[，,]/.test(s) ? s.split(/[，,]\s*/).slice(0, 2).join('\n') : s.length > 9 ? `${s.slice(0, Math.ceil(s.length / 2))}\n${s.slice(Math.ceil(s.length / 2))}` : s
      txt(g, lines, w / 2, yy, { size: Math.min(h * 0.12, w * 0.15), weight: 800, color: pal.ink, align: 'center', maxW: w * 0.9, bg: col, lh: 1.25 })
    }, { layer: 2 + (n - i) * 0.01, face0: col, face1: col, texBg: col, rim: sliceCol(x, i) })
  }
}

export const MACRO_CARDS: TfCard[] = [
  {
    id: 'year-ruler',
    cn: '年份刻度尺',
    cat: 'tf-macro',
    family: 'fin',
    sec: 6,
    still: 2.5,
    aspect: [1.1, 2.6],
    alpha: true,
    fit: 'wide',
    tags: ['那一年', '年份', '年代', '时间', '历史', '发布', '回到'],
    note: '口播说到「某某年发生了什么」时用：平放在透视地面上的年份尺从起始年滚到目标年份停住，游标亮起，年份牌从尺上立起来写着事件。上面一条起止年进度。',
    defaults: { yaw: 8, pitch: 6, appear: 'tip' },
    layout: 'split-swap',
    params: [
      T('title', '年份牌大字', '1984'),
      T('event', '年份牌下面的事件', '麦金塔发布'),
      R('year', '停在哪一年', 'text', 1800, 2100, 1, 1984),
      R('from', '尺子起始年', 'text', 1800, 2100, 1, 1940),
      R('to', '尺子结束年', 'text', 1800, 2100, 1, 2030),
      R('span', '一屏显示几年', 'look', 6, 120, 1, 30),
      R('slideSec', '滚到目标年用时', 'anim', 0.3, 5, 0.05, 1.6, '秒'),
      R('rulerTilt', '尺子平放的俯视角', 'look', 20, 80, 1, 62, '°')
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.35, sfx: 'scroll', gain: -14 },
      { at: 1.95, sfx: 'tick', gain: -8 },
      { at: 2.1, sfx: 'reveal', gain: -12 }
    ],
    draw: yearRuler
  },
  {
    id: 'compound-curve',
    cn: '复利曲线',
    cat: 'tf-macro',
    family: 'fin',
    sec: 6,
    still: 2.5,
    aspect: [1.1, 2.6],
    alpha: true,
    fit: 'wide',
    tags: ['复利', '翻倍', '指数', '年化', '增长', '多少倍', '摩尔定律'],
    note: '口播说到每年涨多少、几年翻倍、复利时用：透视坐标板上立体指数曲线前段平缓后段上翘（下面带面积），终点亮出「≈ 多少倍」。倍数按增长率和年数自动算。',
    uses: ['updown'],
    defaults: { yaw: 12, pitch: 10, appear: 'fly' },
    layout: 'overlay-lower',
    params: [
      T('title', '标题', '每两年翻一倍，五十年'),
      R('rate', '每年增长率', 'text', -90, 300, 0.1, 41.4, '%'),
      R('years', '年数', 'text', 1, 200, 1, 50, '年'),
      T('unit', '增长率单位', '%'),
      B('area', '曲线下面填充', 'look', true),
      R('growSec', '曲线画完用时', 'anim', 0.3, 5, 0.05, 1.8, '秒')
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.3, sfx: 'riser', gain: -16 },
      { at: 2.1, sfx: 'ding', gain: -12 }
    ],
    draw: compoundCurve
  },
  {
    id: 'bubble-meter',
    cn: '泡沫温度计',
    cat: 'tf-macro',
    family: 'fin',
    sec: 6.5,
    still: 2.6,
    aspect: [0.6, 1.8],
    alpha: true,
    fit: 'tall',
    tags: ['泡沫', '估值过高', '回落', '下跌', '波动', '过热', '高点'],
    note: '口播说到估值过热、从高点回落时用：立体玻璃温度计液柱先冲到高点，再回落到当前读数（颜色从涨色变跌色），旁边写读数和「距高点 −多少%」。',
    uses: ['updown'],
    defaults: { yaw: 14, pitch: 8, appear: 'tip' },
    layout: 'pip-orbit',
    params: [
      T('title', '标题', '高预期也意味着高波动'),
      R('peak', '高点读数', 'text', 1, 1000, 1, 100),
      { ...R('now', '现在读数', 'text', 0, 1000, 1, 61), when: [{ key: 'fall', is: [true] }] },
      T('sub', '补充一行（空 = 不写）', '10 月 6 日到 11 月 19 日跌了约 39%'),
      B('fall', '冲高后回落', 'anim', true),
      R('riseSec', '液柱上升用时', 'anim', 0.2, 4, 0.05, 1, '秒'),
      R('bulbR', '球泡大小', 'look', 0.5, 1.6, 0.05, 1)
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.3, sfx: 'riser', gain: -16 },
      { at: 1.6, sfx: 'thud', gain: -12 }
    ],
    draw: bubbleMeter
  },
  {
    id: 'rate-dial',
    cn: '利率表盘',
    cat: 'tf-macro',
    family: 'fin',
    sec: 6,
    still: 2.0,
    aspect: [0.9, 2.3],
    alpha: true,
    fit: 'any',
    tags: ['利率', '收益率', '美债', '加息', '降息', '表盘', '最高'],
    note: '口播说到利率、收益率、某个指标的读数时用：厚表盘转入，立体指针扫到读数（高位区标成涨色），左边数字跟着滚。',
    defaults: { yaw: 14, pitch: 10, appear: 'spin' },
    layout: 'pip-strip',
    params: [
      T('title', '标题', '十年期美债收益率'),
      R('value', '读数', 'text', -10, 100, 0.01, 5.31),
      T('unit', '单位', '%'),
      T('sub', '补充一行（空 = 不写）', '2026-10-05 · 2002 年来最高'),
      R('min', '量程下限', 'look', -10, 100, 0.5, 0),
      R('max', '量程上限', 'look', 1, 200, 0.5, 8),
      R('hotFrom', '高位区从多少开始', 'look', -10, 200, 0.1, 5),
      R('sweepSec', '指针扫过去用时', 'anim', 0.2, 5, 0.05, 1.4, '秒')
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.35, sfx: 'scroll', gain: -16 },
      { at: 1.7, sfx: 'tick', gain: -8 }
    ],
    draw: rateDial
  },
  {
    id: 'cost-basket',
    cn: '成本篮子',
    cat: 'tf-macro',
    family: 'fin',
    sec: 6,
    still: 1.9,
    aspect: [0.8, 2.2],
    alpha: true,
    fit: 'any',
    tags: ['成本', '涨价', '合约价', '物价', '采购价', '贵了', '价签'],
    note: '口播说到几样东西各涨了多少时用：商品方块依次掉进立体网篮，价签翻出来写涨幅（涨色 / 跌色）。每项写「名字,涨幅」。',
    uses: ['updown'],
    defaults: { yaw: 12, pitch: 10, appear: 'tiles' },
    layout: 'pip-orbit',
    params: [
      T('title', '标题', '服务器内存合约价'),
      T('items', '商品（名字,涨幅 | 分隔，负数 = 跌）', '2025 下半年,64|2026（预计）,270'),
      T('unit', '单位', '%'),
      R('dropSec', '每件掉进去的间隔', 'anim', 0.1, 1.5, 0.05, 0.45, '秒'),
      R('basketW', '篮子宽度', 'look', 0.4, 0.95, 0.01, 0.7)
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.6, sfx: 'thud', gain: -14 },
      { at: 1.2, sfx: 'cash', gain: -12 }
    ],
    draw: costBasket
  },
  {
    id: 'gdp-globe',
    cn: '地球对比',
    cat: 'tf-macro',
    family: 'fin',
    sec: 6.5,
    still: 2.3,
    aspect: [0.8, 2],
    alpha: true,
    fit: 'any',
    tags: ['全球', '国家', '美国', '中国', 'GDP', '总市值', '世界', '版图'],
    note: '口播说到几个国家 / 地区的数字对比时用：立体地球转到第一个地方正对镜头，经纬线跟着转，几根光柱按数值升起、顶上写名字和数字。每项写「地名,数值」（美国、中国、日本、欧洲、印度这些有坐标）。',
    defaults: { yaw: 8, pitch: 4, appear: 'fly' },
    layout: 'hologram',
    params: [
      T('title', '标题', '全球市值版图'),
      T('pins', '光柱（地名,数值 | 分隔）', '美国,77.6 万亿|中国,10.6 万亿|日本,7.4 万亿'),
      R('spin', '停稳后自转速度', 'anim', 0, 40, 1, 6, '°/秒'),
      R('pinH', '光柱高度', 'look', 0.05, 0.8, 0.01, 0.35),
      B('meridians', '经纬线', 'look', true),
      C('oceanColor', '地球颜色', '#123A6B')
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.3, sfx: 'sci-powerup', gain: -16 },
      { at: 1.3, sfx: 'data', gain: -14 }
    ],
    draw: gdpGlobe
  },
  {
    id: 'calendar-flip',
    cn: '日历翻页',
    cat: 'tf-macro',
    family: 'fin',
    sec: 6,
    still: 1.9,
    aspect: [0.8, 2.4],
    alpha: true,
    fit: 'any',
    tags: ['那一天', '日期', '某月某日', '突然', '当天', '日历', '事件'],
    note: '口播说到具体某一天发生了什么时用：台历一页页绕上沿翻过，停在目标日期，旁边弹出当天的事件和后续。日期写 2023-11-17（写别的字就直接显示在页上）。',
    defaults: { yaw: 14, pitch: 8, appear: 'swing' },
    layout: 'spotlight',
    params: [
      T('title', '日期（2023-11-17）', '2023-11-17'),
      T('event', '当天事件', '董事会罢免奥尔特曼'),
      T('then', '后续一行（空 = 不写）', '11-22 宣布回归'),
      R('pages', '翻几页', 'look', 1, 14, 1, 6),
      R('flipSec', '每页用时', 'anim', 0.05, 1, 0.01, 0.18, '秒')
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.4, sfx: 'scroll', gain: -12 },
      { at: 1.6, sfx: 'stamp', gain: -12 }
    ],
    draw: calendarFlip
  },
  {
    id: 'countdown',
    cn: '倒计时',
    cat: 'tf-macro',
    family: 'fin',
    sec: 6,
    still: 2.9,
    aspect: [0.8, 2.2],
    alpha: true,
    fit: 'any',
    tags: ['几天', '倒计时', '短短', '接下来', '天内', '五天', '时间'],
    note: '口播说到「短短几天」「接下来 N 天」时用：大号立体翻牌数字从 N 一格格倒数到 0，0 炸成碎片，标题弹出来。',
    defaults: { yaw: 12, pitch: 8, appear: 'flip' },
    layout: 'full-dof',
    params: [
      T('title', '炸开后的标题', '11 天'),
      R('from', '从几开始倒数', 'text', 1, 99, 1, 11),
      T('sub', '标题下面一行（空 = 不写）', '从辞任到复职'),
      R('tickSec', '每格用时', 'anim', 0.05, 1, 0.01, 0.18, '秒'),
      R('shards', '炸开的碎片数', 'look', 0, 60, 1, 18)
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.35, sfx: 'tick', gain: -12 },
      { at: 2.33, sfx: 'thud', gain: -8 }
    ],
    draw: countdown
  },
  {
    id: 'hourglass',
    cn: '沙漏',
    cat: 'tf-macro',
    family: 'fin',
    sec: 6.5,
    still: 2.8,
    aspect: [0.6, 1.8],
    alpha: true,
    fit: 'tall',
    tags: ['每隔', '刷新', '毫秒', '时间', '流逝', '周期', '一直'],
    note: '口播说到「每隔多久就要……」、时间在流逝时用：立体沙漏翻过来，沙子从上锥流进下锥（沙粒一直在落），旁边数字和单位。',
    defaults: { yaw: 14, pitch: 6, appear: 'tip' },
    layout: 'glass-panel',
    params: [
      T('title', '标题', '每 64 毫秒刷新一次'),
      R('value', '数字', 'text', 0, 100000, 1, 64),
      T('unit', '单位', '毫秒'),
      T('sub', '补充一行（空 = 不写）', '电容会漏电'),
      R('flowSec', '沙子流完用时', 'anim', 0.3, 8, 0.1, 2.4, '秒'),
      R('grains', '下落沙粒数', 'look', 0, 80, 1, 24),
      B('flipIn', '入场先翻转', 'anim', true),
      C('sandColor', '沙子颜色', '#F2C14E')
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.4, sfx: 'reveal', gain: -16 },
      { at: 0.9, sfx: 'data', gain: -18 }
    ],
    draw: hourglass
  },
  {
    id: 'event-pin',
    cn: '事件钉',
    cat: 'tf-macro',
    family: 'fin',
    sec: 6,
    still: 1.9,
    aspect: [1.1, 2.6],
    alpha: true,
    fit: 'wide',
    tags: ['地方', '搬到', '总部', '车库', '发源地', '迁往', '地址'],
    note: '口播说到某个地点、搬到哪里时用：斜视的地图面上，立体图钉一根根从空中扎下（震一下、地上一圈波纹），便签翻开写着地点和年份。每项写「地点说明 · 年份」，「|」分隔，最多 4 个。',
    uses: ['logo'],
    defaults: { yaw: 10, pitch: 6, appear: 'tip' },
    layout: 'overlay-lower',
    params: [
      T('title', '标题', '搬走了'),
      T('pins', '图钉（说明 · 年份 | 分隔）', '甲骨文 → 奥斯汀 · 2020|特斯拉 → 奥斯汀 · 2021'),
      R('dropSec', '每根扎下用时', 'anim', 0.1, 1.5, 0.05, 0.4, '秒'),
      R('mapTilt', '地图倾角', 'look', 25, 78, 1, 55, '°'),
      C('pinColor', '图钉颜色', '#F04438')
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.7, sfx: 'thud', gain: -12 },
      { at: 1.2, sfx: 'thud', gain: -12 }
    ],
    draw: eventPin
  },
  {
    id: 'then-now',
    cn: '当年 vs 现在',
    cat: 'tf-macro',
    family: 'fin',
    sec: 6,
    still: 1.9,
    aspect: [0.8, 2.6],
    alpha: true,
    fit: 'wide',
    tags: ['当年', '现在', '以前', '一年前', '对比', '变化', '快了'],
    note: '口播在比「以前 vs 现在」两个数时用：左边旧色调的厚卡先翻出，箭头推过去，右边新卡翻出、数字滚到，两边都是数字时自动弹出变化（+50% / ×8000）。左右各写「标签,数值」。',
    uses: ['updown'],
    defaults: { yaw: 10, pitch: 8, appear: 'unfold' },
    layout: 'split-diagonal',
    params: [
      T('title', '标题', '一年多了一半'),
      T('left', '左卡（标签,数值）', '2025-10,8 亿'),
      T('right', '右卡（标签,数值）', '2026-09,12 亿'),
      T('unit', '口径（写在标题下面，空 = 不写）', '每周用户'),
      R('arrowSec', '箭头推过去用时', 'anim', 0.1, 2, 0.05, 0.5, '秒'),
      R('sepia', '左卡旧色调', 'look', 0, 1, 0.05, 0.6),
      B('showDelta', '自动算变化值', 'look', true)
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.7, sfx: 'whoosh-soft', gain: -16 },
      { at: 1.5, sfx: 'ding', gain: -12 }
    ],
    draw: thenNow
  },
  {
    id: 'summary-stack',
    cn: '三点结论卡堆',
    cat: 'tf-macro',
    family: 'fin',
    sec: 6.5,
    still: 1.9,
    aspect: [1, 2.6],
    alpha: true,
    fit: 'any',
    tags: ['总结', '三步', '三点', '回头看', '结论', '秘密', '循环'],
    note: '口播在做总结、列三点结论时用：一叠厚卡落下，依次抽出扇形排开，每张一个编号和一句结论，上面标题牌。各点用「|」分隔（2–5 点）。',
    defaults: { yaw: 8, pitch: 6, appear: 'tip' },
    layout: 'host-stack',
    params: [
      T('title', '标题牌', '总结'),
      T('items', '结论（| 分隔）', '先有 GPU|再有 CUDA 生态|赶上 AI 爆发'),
      R('fan', '扇形展开角', 'look', 0, 30, 1, 10, '°'),
      R('dealSec', '每张抽出间隔', 'anim', 0.1, 1.5, 0.05, 0.35, '秒'),
      B('numbered', '卡上写编号', 'look', true)
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.45, sfx: 'scroll', gain: -14 },
      { at: 1.6, sfx: 'ding', gain: -12 }
    ],
    draw: summaryStack
  }
]
