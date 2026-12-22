/**
 * 风格18「3D 科技金融卡」· 电脑与硬件（tf-pc）后 6 张：keyboard-key monitor-pixels os-layers moore-law laptop-open spec-sheet（FEAT-006）。前 6 张在 fxEb7TfPc.ts。
 */
import { E, clamp, lerp, mixColor, rgba } from './motionLib/kit'
import { B, R, T } from './fxWgKit'
import { c01, chain, gridTex, headText, mRotAt, mRx, mRy, mS, mT, numOf, slab, txt, type Mat, type TfCard, type Tx, type V3 } from './fxEb7TfKit'
import { acc2Bar, cnBig, dk, flat, orb, ribbon, tile, tileBg } from './fxEb7TfB6'

// ── keyboard-key 键帽按下 ────────────────────────────────────────────

function keyboardKey(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  let keys = flat(x, 'keys', 'A,P,P,L,E').slice(0, 10)
  if (!keys.length) keys = ['A']
  const n = keys.length
  const pressSec = clamp(x.n('pressSec', 0.32), 0.08, 1.5)
  const depthK = clamp(x.n('depth', 0.6), 0, 1)
  const tilt = clamp(x.n('keyTilt', 50), 10, 80)
  const t0 = 0.5
  const sep = keys.every((k) => k.length === 1) ? '' : ' '
  const pressed = keys.filter((_, i) => x.T >= t0 + i * pressSec + pressSec * 0.35).length
  const scrH = fh * 0.5
  slab(x, chain(root, mT(0, -fh / 2 + scrH / 2, 0)), fw, scrH, (g, w, h) => {
    acc2Bar(x, g, w, h)
    const y = headText(x, g, w, h, x.s('title', '电脑走进家庭'), { sub: x.s('sub', '1977 · Apple II'), logo: true, size: Math.min(h * 0.16, w * 0.075) })
    const shown = keys.slice(0, pressed).join(sep)
    const big = Math.min((h - y) * 0.62, w * 0.13)
    const bx = w * 0.07
    const by = y + (h - y) * 0.5
    g.fillStyle = pal.chip
    g.fillRect(bx - big * 0.2, by - big * 0.7, w - bx * 2 + big * 0.4, big * 1.4)
    const tw = txt(g, shown, bx, by, { size: big, weight: 900, fam: 'mono', color: pal.ink, maxW: w * 0.78, ls: big * 0.08 })
    if (x.b('cursor', true) && Math.sin(x.t * 7) > -0.2) {
      g.fillStyle = pal.acc
      g.fillRect(bx + tw + big * 0.12, by - big * 0.45, big * 0.12, big * 0.9)
    }
  })
  // 键盘：底座斜放，键帽立在上面
  const kbW = fw * 0.96
  const kbD = (fh * 0.44) / (Math.cos((tilt * Math.PI) / 180) + 0.25)
  const mKb: Mat = chain(root, mT(0, fh / 2 - fh * 0.22, 0), mRx(tilt))
  const baseD = Math.min(kbD * 0.1, fh * 0.05)
  sc.box(mKb, 0, 0, baseD / 2, kbW, kbD, baseD, { fill: dk(x, '#1A2740', '#B9C2CF'), front: { fill: dk(x, '#22324F', '#DCE2EA') }, layer: 1 })
  const slot = (kbW * 0.92) / n
  const cap = Math.min(slot * 0.84, kbD * 0.62)
  const capH = cap * 0.42
  for (let i = 0; i < n; i += 1) {
    const ts = t0 + i * pressSec
    const u = c01((x.T - ts) / pressSec)
    const last = i === n - 1
    const bump = last ? (u > 0 ? Math.min(1, u * 2) : 0) : u > 0 && u < 1 ? Math.sin(u * Math.PI) : 0
    const down = depthK * capH * 0.75 * bump
    const lit = last ? bump : bump * 0.9
    const cx = -kbW * 0.46 + slot * (i + 0.5)
    const col = mixColor(dk(x, '#2A3B5C', '#C6CED9'), pal.acc, lit * 0.6)
    tile(x, mKb, cx, 0, -capH / 2 + down, cap, cap, capH, {
      col,
      face: mixColor(tileBg(x), pal.acc, lit * 0.35),
      glow: lit * 0.9,
      layer: 2,
      paint: (g, w, h) => txt(g, keys[i], w / 2, h / 2, { size: h * 0.5, weight: 900, fam: 'mono', color: pal.ink, align: 'center', maxW: w * 0.86, bg: mixColor(tileBg(x), pal.acc, lit * 0.35) })
    })
  }
}

// ── monitor-pixels 屏幕放大到子像素 ─────────────────────────────────

const SUB_RGB = ['#FF3B5C', '#2BE07A', '#3B8BFF']

function monitorPixels(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const horiz = fw / fh >= 1.1
  const zoomSec = clamp(x.n('zoomSec', 1.2), 0.2, 4)
  const cols = Math.round(clamp(x.n('pixelCols', 10), 4, 20))
  const subpixel = x.b('subpixel', true)
  const title = x.s('title', '图形界面')
  const sub = x.s('sub', '1984 · 麦金塔')
  // 显示器在一边，放大出来的像素板在另一边
  const mw = horiz ? fw * 0.44 : Math.min(fw * 0.8, fh * 0.42 * 1.33)
  const mh = mw * 0.75
  const mx = horiz ? -fw / 2 + mw / 2 : 0
  const my = horiz ? -fh * 0.06 : -fh / 2 + mh / 2 + fh * 0.02
  const mM: Mat = chain(root, mT(mx, my, 0))
  const scr = '#071226'
  slab(x, mM, mw, mh, (g, w, h) => {
    acc2Bar(x, g, w, h)
    const b = w * 0.05
    g.fillStyle = scr
    g.fillRect(b, b, w - b * 2, h - b * 2.6)
    gridTex(g, w, h * 0.9, pal, x.n('grid', 0.5) * 1.6)
    const gr = g.createRadialGradient(w / 2, h * 0.4, 0, w / 2, h * 0.4, w * 0.6)
    gr.addColorStop(0, rgba(pal.acc, 0.28))
    gr.addColorStop(1, rgba(pal.acc, 0))
    g.fillStyle = gr
    g.fillRect(b, b, w - b * 2, h - b * 2.6)
    txt(g, title, w / 2, h * 0.36, { size: h * 0.16, weight: 900, color: '#FFFFFF', align: 'center', maxW: w * 0.8, bg: scr })
    txt(g, sub, w / 2, h * 0.56, { size: h * 0.085, weight: 600, color: '#D6E4F5', align: 'center', maxW: w * 0.8, bg: scr })
    x.logo(g, w / 2, h - b * 1.3, b * 0.9, { align: 'center' })
    // 被放大的那一小格
    const fz = x.k(0.6, 0.3)
    g.strokeStyle = rgba(pal.acc, fz)
    g.lineWidth = Math.max(1, w * 0.006)
    g.strokeRect(w * 0.62, h * 0.66, w * 0.1, w * 0.1)
  }, { layer: 1, d: Math.max(x.thick, mw * 0.06) })
  sc.box(mM, 0, mh / 2 + mh * 0.09, mw * 0.06, mw * 0.08, mh * 0.18, mw * 0.06, { fill: dk(x, '#1A2740', '#B9C2CF'), layer: 1 })
  sc.box(mM, 0, mh / 2 + mh * 0.19, mw * 0.06, mw * 0.36, mh * 0.03, mw * 0.2, { fill: dk(x, '#22324F', '#C9D0DA'), layer: 1 })
  // 像素板
  const kZ = x.k(0.7, zoomSec, E.io3)
  if (kZ <= 0.001) return
  const pw = horiz ? fw * 0.48 : Math.min(fw * 0.86, fh * 0.4 * 1.4)
  const ph = horiz ? Math.min(fh * 0.8, pw * 0.85) : Math.min(fh * 0.4, pw * 0.72)
  const px = horiz ? fw / 2 - pw / 2 : 0
  const py = horiz ? 0 : fh / 2 - ph / 2 - fh * 0.02
  const sx = mx + mw * 0.17
  const sy = my + mh * 0.21
  const mP: Mat = chain(root, mT(lerp(sx, px, kZ), lerp(sy, py, kZ), -fh * 0.04 * kZ), mRy(horiz ? -10 * kZ : 0), mS(lerp(0.05, 1, kZ)))
  // 放大镜的锥线
  const cone: V3[] = [[sx - mw * 0.05, sy - mw * 0.05, -2], [sx + mw * 0.05, sy + mw * 0.05, -2]]
  for (const c of cone) sc.line(root, [c, [lerp(sx, px, kZ) + (c[0] < sx ? -pw / 2 : pw / 2) * kZ, lerp(sy, py, kZ) + (c[1] < sy ? -ph / 2 : ph / 2) * kZ, -fh * 0.04 * kZ]], rgba(pal.acc, 0.6 * (1 - kZ * 0.5)), Math.max(1.5, 2 * x.U), { layer: 3, dash: [6 * x.U, 5 * x.U], noFit: true })
  sc.box(mP, 0, 0, ph * 0.03, pw, ph, ph * 0.06, { fill: dk(x, '#101A2C', '#AEB7C4'), front: { fill: '#050A14', flat: true }, layer: 2 })
  const rows = Math.max(3, Math.round((cols * ph) / pw))
  const cw = (pw * 0.94) / cols
  const ch = (ph * 0.86) / rows
  const kH = x.k(0.7 + zoomSec * 0.7, 0.6)
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const wave = 0.5 + 0.5 * Math.sin(c * 0.7 + r * 0.45 + x.t * 1.6)
      const hz = ch * (0.08 + 0.5 * wave * kH)
      const cx = -pw * 0.47 + cw * (c + 0.5)
      const cy = -ph * 0.43 + ch * (r + 0.5)
      if (subpixel) {
        for (let s = 0; s < 3; s += 1) {
          const col = SUB_RGB[s]
          sc.box(mP, cx + (s - 1) * cw * 0.3, cy, -hz / 2, cw * 0.24, ch * 0.84, hz, { fill: mixColor(col, '#000000', 0.35), front: { fill: mixColor(col, '#000000', 0.15 * (1 - wave)), flat: true }, layer: 3 })
        }
      } else {
        const col = mixColor(pal.acc, pal.acc2, (c + r) / (cols + rows))
        sc.box(mP, cx, cy, -hz / 2, cw * 0.86, ch * 0.84, hz, { fill: mixColor(col, '#000000', 0.35), front: { fill: col, flat: true }, layer: 3 })
      }
    }
  }
  const tag = x.s('zoomTo', '子像素')
  if (tag) {
    const kt = x.k(0.7 + zoomSec, 0.35)
    tile(x, mP, 0, ph / 2 + ph * 0.02, -ph * 0.08, Math.min(pw * 0.7, ph * 0.8), ph * 0.16, ph * 0.05, {
      col: pal.acc, face: tileBg(x), layer: 4, alpha: kt,
      paint: (g, w, h) => txt(g, `放大到：${tag}`, w / 2, h / 2, { size: h * 0.56, weight: 800, color: pal.accInk, align: 'center', maxW: w * 0.92 })
    })
  }
}

// ── os-layers 系统分层 ───────────────────────────────────────────────

function osLayers(x: Tx): void {
  const { fw, fh, pal, root } = x
  let layers = flat(x, 'layers', '硬件,操作系统,应用程序,你').slice(0, 8)
  if (!layers.length) layers = ['硬件']
  const n = layers.length
  const gapK = clamp(x.n('gap', 0.3), 0, 1)
  const flipSec = clamp(x.n('flipSec', 0.45), 0.1, 2)
  const hiN = Math.round(clamp(x.n('highlight', 0), 0, 8))
  const hi = hiN <= 0 ? n - 1 : Math.min(n, hiN) - 1
  const view = clamp(x.n('tiltView', 28), 0, 55)
  const headH = Math.min(fh * 0.2, fw * 0.3)
  slab(x, chain(root, mT(0, -fh / 2 + headH / 2, 0)), fw, headH, (g, w, h) => {
    acc2Bar(x, g, w, h)
    headText(x, g, w, h, x.s('title', '软硬件分层'), { size: Math.min(h * 0.38, w * 0.08) })
  })
  const area = fh - headH - fh * 0.05
  const lh = area / (n + (n - 1) * gapK * 0.6 + 0.8)
  const gap = lh * gapK * 0.6
  const dd = Math.min(fw * 0.5, lh * 2.4)
  const mV: Mat = chain(root, mT(0, fh / 2 - lh * 0.6, 0), mRx(-view))
  for (let i = 0; i < n; i += 1) {
    const k = x.k(0.3 + i * flipSec * 0.75, flipSec, E.outBack)
    if (k <= 0.001) continue
    const w = fw * 0.94 * (1 - (i / Math.max(1, n)) * 0.22)
    const cy = -i * (lh + gap) - lh / 2
    const on = i === hi ? x.k(0.3 + n * flipSec * 0.75 + 0.1, 0.4) : 0
    const base = mixColor(dk(x, '#1D2C47', '#C9D0DA'), pal.acc2, (i / Math.max(1, n - 1)) * 0.35)
    const col = mixColor(base, pal.acc, on * 0.7)
    // 每层绕自己的后下沿从竖着翻上来
    const m: Mat = chain(mV, mRotAt(0, cy + lh / 2, dd / 2, -80 * (1 - k), 0))
    const face = mixColor(tileBg(x), pal.acc, on * 0.25)
    tile(x, m, 0, cy, 0, w, lh, dd, {
      col,
      top: mixColor(col, '#FFFFFF', 0.12),
      face,
      glow: on,
      layer: 1 + i,
      paint: (g, tw, th) => {
        txt(g, `L${i + 1}`, th * 0.3, th / 2, { size: th * 0.32, weight: 800, fam: 'num', color: pal.mute, bg: face })
        txt(g, layers[i], tw / 2, th / 2, { size: th * 0.48, weight: 900, color: i === hi && on > 0.5 ? pal.accInk : pal.ink, align: 'center', maxW: tw * 0.7, bg: face })
      }
    })
  }
}

// ── moore-law 摩尔定律对数曲线 ───────────────────────────────────────

function mooreLaw(x: Tx): void {
  const { fw, fh, pal, root } = x
  const items = x
    .list('items', '1971,2300|2022,80000000000|2026,336000000000')
    .map((f) => ({ yr: numOf(f[0], NaN), v: numOf(f[1], NaN) }))
    .filter((d) => Number.isFinite(d.yr) && Number.isFinite(d.v) && d.v > 0)
    .sort((a, b) => a.yr - b.yr)
    .slice(0, 8)
  if (items.length < 2) return
  const logY = x.b('log', true)
  const drawSec = clamp(x.n('drawSec', 1.4), 0.2, 5)
  const dots = x.b('dots', true)
  const unit = x.s('unit', '个晶体管')
  const bandD = clamp(x.n('bandDepth', 0.5), 0, 1) * fh * 0.08 + 2
  const kUp = x.k(0, 0.6, E.outBack)
  const mC: Mat = chain(root, mRotAt(0, fh / 2, 0, 60 * (1 - kUp), 0))
  const pad = Math.min(fw, fh) * 0.07
  const headH = Math.min(fh * 0.24, fw * 0.15)
  const x0 = -fw / 2 + pad * 1.9
  const x1 = fw / 2 - pad * 1.2
  const y0 = -fh / 2 + headH + pad * 0.4
  const y1 = fh / 2 - pad * 1.3
  const yr0 = items[0].yr
  const yr1 = items[items.length - 1].yr
  const lv = items.map((d) => Math.log10(d.v))
  const lo = Math.floor(Math.min(...lv))
  const hiL = Math.ceil(Math.max(...lv))
  const vmax = Math.max(...items.map((d) => d.v))
  const X = (yr: number): number => x0 + ((yr - yr0) / Math.max(1e-6, yr1 - yr0)) * (x1 - x0)
  const Y = (v: number): number => (logY ? y1 - ((Math.log10(v) - lo) / Math.max(1e-6, hiL - lo)) * (y1 - y0) : y1 - (v / vmax) * (y1 - y0))
  slab(x, mC, fw, fh, (g, w, h) => {
    acc2Bar(x, g, w, h)
    headText(x, g, w, h, x.s('title', '摩尔定律'), { sub: x.s('sub', '约每两年翻一倍'), unit, size: Math.min(h * 0.11, w * 0.065) })
    g.strokeStyle = pal.line
    g.lineWidth = Math.max(1, h * 0.003)
    const nG = 4
    for (let j = 0; j <= nG; j += 1) {
      const yy = h / 2 + y1 - ((y1 - y0) * j) / nG
      g.beginPath()
      g.moveTo(w / 2 + x0, yy)
      g.lineTo(w / 2 + x1, yy)
      g.stroke()
      const lab = logY ? cnBig(10 ** Math.round(lo + ((hiL - lo) * j) / nG)) : cnBig((vmax * j) / nG)
      txt(g, lab, w / 2 + x0 - pad * 0.2, yy, { size: Math.min(h * 0.045, w * 0.03), weight: 600, fam: 'num', color: pal.mute, align: 'right', maxW: pad * 1.7 })
    }
    for (const d of items) txt(g, String(d.yr), w / 2 + X(d.yr), h / 2 + y1 + pad * 0.6, { size: Math.min(h * 0.05, w * 0.032), weight: 700, fam: 'num', color: pal.sub, align: 'center' })
  })
  // 曲线：相邻两点之间按指数插值（对数轴上是直线，线性轴上是陡升的曲线）
  const pts: Array<[number, number]> = []
  for (let i = 1; i < items.length; i += 1) {
    const a = items[i - 1]
    const b = items[i]
    for (let s = i === 1 ? 0 : 1; s <= 16; s += 1) {
      const f = s / 16
      pts.push([X(lerp(a.yr, b.yr, f)), Y(10 ** lerp(Math.log10(a.v), Math.log10(b.v), f))])
    }
  }
  const kD = x.k(0.5, drawSec, E.io3)
  const tip = ribbon(x, mC, pts, -2, -2 - bandD, pal.acc, { k: kD, layer: 2, glow: 14 * x.U })
  const fsz = Math.min(fh * 0.085, fw * 0.055)
  items.forEach((d, i) => {
    const f = (d.yr - yr0) / Math.max(1e-6, yr1 - yr0)
    const ki = c01((kD - f * 0.95) / 0.05)
    if (ki <= 0) return
    const px = X(d.yr)
    const py = Y(d.v)
    const last = i === items.length - 1
    if (dots) orb(x, mC, [px, py, -bandD / 2 - 2], fsz * 0.34 * (0.6 + 0.4 * ki), last ? pal.acc2 : pal.acc, { layer: 3, glow: 0.8 })
    const lab = cnBig(d.v)
    const face = last ? mixColor(pal.acc2, '#000000', 0.35) : tileBg(x)
    const lw = fsz * (last ? 4.6 : 3.6)
    const ox = clamp(px - (last ? lw * 0.4 : 0), x0 + lw / 2, x1 - lw / 2) - px
    const mL: Mat = chain(mC, mT(px + ox, py - fsz * (last ? 1.4 : 1.1) + (i === 0 ? fsz * 2.2 : 0), -bandD - 4), mS(Math.max(0.01, ki)))
    tile(x, mL, 0, 0, 0, lw, fsz * (last ? 1.5 : 1.15), fsz * 0.3, {
      col: last ? pal.acc2 : dk(x, '#22324F', '#C9D0DA'),
      face,
      layer: 4,
      paint: (g, w, h) => txt(g, lab, w / 2, h / 2, { size: h * 0.56, weight: 900, fam: 'num', color: last ? '#FFFFFF' : pal.ink, align: 'center', maxW: w * 0.92, bg: face })
    })
  })
  if (kD < 1 && kD > 0) orb(x, mC, [tip[0], tip[1], -bandD / 2 - 2], fsz * 0.25, '#FFFFFF', { layer: 3, glow: 1, noFit: true })
}

// ── laptop-open 笔记本打开 ───────────────────────────────────────────

function laptopOpen(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const openA = clamp(x.n('openAngle', 110), 60, 130)
  const openSec = clamp(x.n('openSec', 0.9), 0.2, 3)
  const glowK = clamp(x.n('screenGlow', 0.7), 0, 1)
  const turn = clamp(x.n('turn', 40), 0, 90)
  const kTurn = x.k(0, 0.7, E.out3)
  const kOpen = x.k(0.5, openSec, E.outBack)
  const a = openA * kOpen
  const bd = Math.min(fh * 0.66, fw * 0.55)
  const bw = Math.min(fw * 0.86, bd / 0.66)
  const bt = bd * 0.06
  const lt = bd * 0.035
  const mL: Mat = chain(root, mT(0, fh * 0.32, 0), mRy(turn * (1 - kTurn)), mRx(-22))
  // 底座：顶面是键盘
  slab(x, chain(mL, mT(0, -bt, 0), mRx(90)), bw, bd, (g, w, h) => {
    g.fillStyle = dk(x, '#0E1828', '#9AA5B5')
    const cols = 14
    const kw = (w * 0.86) / cols
    for (let r = 0; r < 5; r += 1) for (let c = 0; c < cols; c += 1) g.fillRect(w * 0.07 + c * kw + kw * 0.08, h * 0.12 + r * h * 0.09, kw * 0.84, h * 0.07)
    g.fillRect(w * 0.36, h * 0.62, w * 0.28, h * 0.26)
  }, { d: bt * (0.4 + 12 * clamp(x.n('thick', 0.05), 0, 0.15)), layer: 1 })
  // 屏幕盖：绕后沿铰链打开，内面是屏幕
  const mLid: Mat = chain(mL, mRotAt(0, -bt, bd / 2, a, 0))
  const scr = mixColor('#060C18', pal.acc, 0.12 * glowK * kOpen)
  const on = c01((kOpen - 0.55) / 0.4)
  sc.box(mLid, 0, -bt - lt / 2, 0, bw, lt, bd, {
    fill: dk(x, '#2A3B5C', '#C9D0DA'),
    top: {
      tex: (g, w, h) => {
        g.fillStyle = dk(x, '#32466B', '#D5DCE6')
        g.fillRect(0, 0, w, h)
        x.logo(g, w / 2, h / 2, h * 0.22, { align: 'center' })
      }
    },
    bottom: {
      texBg: scr,
      glow: glowK > 0.01 && on > 0.01 ? pal.acc : undefined,
      glowA: glowK * on * 0.8,
      glowBlur: 30 * x.U,
      tex: (g, w, h) => {
        g.fillStyle = '#05080F'
        g.fillRect(0, 0, w, h)
        const b = w * 0.03
        g.fillStyle = scr
        g.fillRect(b, b, w - b * 2, h - b * 2)
        if (on <= 0.01) return
        const gr = g.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, w * 0.55)
        gr.addColorStop(0, rgba(pal.acc, 0.35 * glowK * on))
        gr.addColorStop(1, rgba(pal.acc, 0))
        g.fillStyle = gr
        g.fillRect(b, b, w - b * 2, h - b * 2)
        x.logo(g, b * 2.2, b * 2.6, h * 0.08, { align: 'left', alpha: on })
        txt(g, x.s('title', '越来越小'), w / 2, h * 0.42, { size: h * 0.17, weight: 900, color: '#FFFFFF', align: 'center', maxW: w * 0.84, bg: scr, a: on })
        acc2Bar(x, g, w, h)
        txt(g, x.s('sub', '从一屋子到一个背包'), w / 2, h * 0.64, { size: h * 0.085, weight: 600, color: '#D6E4F5', align: 'center', maxW: w * 0.84, bg: scr, a: on })
      }
    },
    layer: 2
  })
}

// ── spec-sheet 配置单逐项翻出 ────────────────────────────────────────

function specSheet(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const items = x.list('items', '真空管,约 18000 个|重量,约 27 吨|公开,1946 年 2 月').slice(0, 7)
  const n = Math.max(1, items.length)
  const pullSec = clamp(x.n('pullSec', 0.45), 0.1, 2)
  const drawer = x.b('drawer', true)
  const lastHi = x.b('lastHi', true)
  const headH = Math.min(fh * 0.2, fw * 0.3)
  slab(x, chain(root, mT(0, -fh / 2 + headH / 2, 0)), fw, headH, (g, w, h) => {
    acc2Bar(x, g, w, h)
    headText(x, g, w, h, x.s('title', 'ENIAC 档案'), { size: Math.min(h * 0.38, w * 0.08) })
  })
  const drH = drawer ? fh * 0.14 : 0
  const top = -fh / 2 + headH + fh * 0.04
  const bottom = fh / 2 - drH - fh * 0.02
  const rowH = Math.min((bottom - top) / n, fh * 0.2)
  const gap = rowH * 0.12
  const rw = fw * 0.92
  const dZ = fh * 0.2
  if (drawer) {
    sc.box(root, 0, fh / 2 - drH / 2, dZ * 0.2, fw, drH, dZ, {
      fill: dk(x, '#1D2C47', '#C3CAD6'),
      top: { fill: dk(x, '#0A1222', '#8E98A8') },
      front: {
        tex: (g, w, h) => {
          g.fillStyle = dk(x, '#22324F', '#D5DCE6')
          g.fillRect(0, 0, w, h)
          g.fillStyle = pal.acc
          g.fillRect(w * 0.42, h * 0.42, w * 0.16, h * 0.16)
        }
      },
      layer: 1
    })
  }
  items.forEach((f, i) => {
    const k = x.k(0.4 + i * pullSec, pullSec, E.out3)
    if (k <= 0.001) return
    const yEnd = top + rowH * i + rowH / 2
    const yStart = fh / 2 - drH / 2
    const y = lerp(yStart, yEnd, E.io2(k))
    const m: Mat = chain(root, mT(0, y, lerp(dZ * 0.3, 0, k)), mRx(lerp(80, 0, k)))
    const hot = lastHi && i === items.length - 1
    const face = hot ? mixColor(tileBg(x), pal.acc, 0.22) : tileBg(x)
    tile(x, m, 0, 0, 0, rw, rowH - gap, Math.max(2, rowH * 0.1), {
      col: hot ? pal.acc : dk(x, '#22324F', '#C9D0DA'),
      face,
      glow: hot ? x.k(0.4 + n * pullSec, 0.4) * 0.8 : 0,
      layer: 2 + i,
      paint: (g, w, h) => {
        g.fillStyle = hot ? pal.acc : pal.acc2
        g.fillRect(0, 0, h * 0.08, h)
        txt(g, f[0] ?? '', h * 0.35, h / 2, { size: h * 0.36, weight: 700, color: pal.sub, maxW: w * 0.42, bg: face })
        txt(g, f.slice(1).join('，'), w - h * 0.3, h / 2, { size: h * 0.46, weight: 900, fam: 'num', color: hot ? pal.accInk : pal.ink, align: 'right', maxW: w * 0.52, bg: face })
      }
    })
  })
}

export const PC2_CARDS: TfCard[] = [
  {
    id: 'keyboard-key',
    cn: '键帽按下',
    cat: 'tf-pc',
    family: 'tech',
    sec: 6,
    still: 2.4,
    aspect: [0.8, 2.2],
    alpha: true,
    fit: 'wide',
    tags: ['键盘', '打字', '输入', '个人电脑', 'Apple II', '家用电脑', '按键', '键帽'],
    note: '口播说到「打字 / 键盘输入 / 个人电脑进家」时用：立体键帽一颗颗按下弹起，上面屏幕跟着打出字，最后一键按住定格。',
    uses: ['logo'],
    defaults: { yaw: 14, pitch: 8, appear: 'tip', logo: 'apple' },
    layout: 'split-book',
    params: [
      T('title', '标题', '电脑走进家庭'),
      T('sub', '副标题', '1977 · Apple II'),
      T('keys', '依次按下的键（逗号隔开）', 'A,P,P,L,E'),
      R('pressSec', '每个键用时', 'anim', 0.1, 1.2, 0.02, 0.32, '秒'),
      R('depth', '按下深度', 'look', 0, 1, 0.05, 0.6),
      R('keyTilt', '键盘倾角', 'look', 15, 75, 1, 50, '°'),
      B('cursor', '屏幕上闪烁的光标', 'look', true)
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.55, sfx: 'tick', gain: -10 },
      { at: 0.87, sfx: 'tick', gain: -10 },
      { at: 1.19, sfx: 'tick', gain: -10 },
      { at: 1.51, sfx: 'tick', gain: -10 },
      { at: 1.83, sfx: 'tick', gain: -8 },
      { at: 2.3, sfx: 'ding', gain: -14 }
    ],
    draw: keyboardKey
  },
  {
    id: 'monitor-pixels',
    cn: '屏幕放大到子像素',
    cat: 'tf-pc',
    family: 'tech',
    sec: 6,
    still: 2.3,
    aspect: [0.7, 2.2],
    alpha: true,
    fit: 'any',
    tags: ['屏幕', '显示器', '像素', '子像素', '图形界面', '麦金塔', 'GUI', '分辨率'],
    note: '口播说到「屏幕 / 图形界面 / 像素」时用：显示器亮出标题，屏幕上一小格被拉出来放大成立体的红绿蓝子像素小柱。',
    uses: ['logo'],
    defaults: { yaw: 14, pitch: 8, logo: 'apple' },
    layout: 'host-door',
    params: [
      T('title', '屏幕上的标题', '图形界面'),
      T('sub', '屏幕上的副标题', '1984 · 麦金塔'),
      T('zoomTo', '放大牌上的字（空 = 不显示）', '子像素'),
      R('zoomSec', '放大用时', 'anim', 0.3, 3, 0.05, 1.2, '秒'),
      R('pixelCols', '像素列数', 'look', 4, 20, 1, 10),
      B('subpixel', '拆成红绿蓝子像素', 'look', true)
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.7, sfx: 'riser', gain: -16 },
      { at: 2.0, sfx: 'reveal', gain: -12 }
    ],
    draw: monitorPixels
  },
  {
    id: 'os-layers',
    cn: '系统分层',
    cat: 'tf-pc',
    family: 'tech',
    sec: 6,
    still: 2.3,
    aspect: [0.6, 1.6],
    alpha: true,
    fit: 'tall',
    tags: ['分层', '操作系统', '软件', '硬件', '应用', '架构', '层次', '系统'],
    note: '口播说到「一层叠一层 / 硬件—系统—应用」这种分层结构时用：几块厚板从下往上翻上来叠好，最上面（或指定的）一层亮起。',
    defaults: { yaw: 14, pitch: 6, appear: 'tip' },
    layout: 'host-panel',
    params: [
      T('title', '标题', '软硬件分层'),
      T('layers', '每一层（从下往上，逗号隔开）', '硬件,操作系统,应用程序,你'),
      R('gap', '层距', 'look', 0, 1, 0.05, 0.3),
      R('flipSec', '每层翻上来用时', 'anim', 0.15, 1.5, 0.05, 0.45, '秒'),
      R('highlight', '高亮第几层（0 = 最上面）', 'look', 0, 8, 1, 0),
      R('tiltView', '俯视角', 'look', 0, 55, 1, 28, '°')
    ],
    sounds: [
      { at: 0.3, sfx: 'thud', gain: -16 },
      { at: 0.64, sfx: 'thud', gain: -16 },
      { at: 0.98, sfx: 'thud', gain: -16 },
      { at: 1.32, sfx: 'thud', gain: -16 },
      { at: 2.2, sfx: 'ding', gain: -14 }
    ],
    draw: osLayers
  },
  {
    id: 'moore-law',
    cn: '摩尔定律对数曲线',
    cat: 'tf-pc',
    family: 'tech',
    sec: 6,
    still: 2.3,
    aspect: [0.9, 2.2],
    alpha: true,
    fit: 'wide',
    tags: ['摩尔定律', '晶体管', '翻倍', '指数', '增长', '对数', '每两年', '芯片'],
    note: '口播说到「晶体管数量每两年翻倍 / 指数增长」时用：坐标板翻起，立体曲线从左下长到右上，数据点依次亮起，末端大数字定格。',
    defaults: { yaw: 12, pitch: 8 },
    layout: 'card-wall',
    params: [
      T('title', '标题', '摩尔定律'),
      T('sub', '副标题', '约每两年翻一倍'),
      T('items', '数据点（年份,数量｜…）', '1971,2300|2022,80000000000|2026,336000000000'),
      T('unit', '单位（右上角）', '个晶体管'),
      B('log', '纵轴用对数刻度', 'look', true),
      R('drawSec', '画线用时', 'anim', 0.3, 4, 0.05, 1.4, '秒'),
      B('dots', '数据点小球', 'look', true),
      R('bandDepth', '曲线带厚度', 'look', 0, 1, 0.05, 0.5)
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.5, sfx: 'riser', gain: -16 },
      { at: 1.95, sfx: 'sci-powerup', gain: -12 }
    ],
    draw: mooreLaw
  },
  {
    id: 'laptop-open',
    cn: '笔记本打开',
    cat: 'tf-pc',
    family: 'tech',
    sec: 6,
    still: 1.6,
    aspect: [0.8, 1.9],
    alpha: true,
    fit: 'any',
    tags: ['笔记本', '电脑', '便携', '越来越小', '屏幕', '打开', '轻薄', '个人电脑'],
    note: '口播说到「电脑越来越小 / 笔记本 / 随身带」时用：合着的笔记本转过来，屏幕盖绕铰链打开，屏幕亮起标题。',
    uses: ['logo'],
    defaults: { yaw: 10, pitch: 4, appear: 'fly' },
    layout: 'pip-strip',
    params: [
      T('title', '屏幕上的标题', '越来越小'),
      T('sub', '屏幕上的副标题', '从一屋子到一个背包'),
      R('openAngle', '打开角度', 'look', 60, 130, 1, 110, '°'),
      R('openSec', '打开用时', 'anim', 0.3, 3, 0.05, 0.9, '秒'),
      R('screenGlow', '屏幕亮度', 'look', 0, 1, 0.05, 0.7),
      R('turn', '转进来的角度', 'anim', 0, 90, 1, 40, '°')
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.55, sfx: 'scroll', gain: -14 },
      { at: 1.4, sfx: 'sci-powerup', gain: -14 }
    ],
    draw: laptopOpen
  },
  {
    id: 'spec-sheet',
    cn: '配置单逐项翻出',
    cat: 'tf-pc',
    family: 'tech',
    sec: 6,
    still: 2.1,
    aspect: [0.6, 1.7],
    alpha: true,
    fit: 'tall',
    tags: ['配置', '规格', '参数', '档案', '数据', '重量', '个数', '清单'],
    note: '口播一口气说出几项规格 / 数据（重多少、有多少个、哪年）时用：卡片一张张从抽屉里抽出翻正，最后一项数字高亮。',
    defaults: { yaw: 14, pitch: 6 },
    layout: 'split-third',
    params: [
      T('title', '标题', 'ENIAC 档案'),
      T('items', '每一行（名称,数值｜…）', '真空管,约 18000 个|重量,约 27 吨|公开,1946 年 2 月'),
      R('pullSec', '每张抽出用时', 'anim', 0.15, 1.5, 0.05, 0.45, '秒'),
      B('drawer', '显示抽屉', 'look', true),
      B('lastHi', '最后一行用主色高亮', 'look', true)
    ],
    sounds: [
      { at: 0.4, sfx: 'scroll', gain: -14 },
      { at: 0.85, sfx: 'scroll', gain: -14 },
      { at: 1.3, sfx: 'scroll', gain: -14 },
      { at: 1.9, sfx: 'ding', gain: -14 }
    ],
    draw: specSheet
  }
]
