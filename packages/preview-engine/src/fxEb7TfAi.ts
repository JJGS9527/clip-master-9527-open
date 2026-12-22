/**
 * 风格18「3D 科技金融卡」· AI 与模型（tf-ai）12 张（FEAT-006）。
 */
import { E, clamp, lerp, mixColor, rgba } from './motionLib/kit'
import { B, R, Sel, T } from './fxWgKit'
import { c01, chain, fmtDate, gridTex, headText, mApply, mRotAt, mRx, mRy, mS, mT, numOf, rollNum, slab, txt, type Mat, type TfCard, type Tx, type V3 } from './fxEb7TfKit'
import { acc2Bar, cnBig, dk, estW, flat, orb, ribbon, tile, tileBg, wrap } from './fxEb7TfB6'

// ── neural-net 3D 神经网络传播 ───────────────────────────────────────

function neuralNet(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const L = Math.round(clamp(x.n('layers', 5), 3, 8))
  const N = Math.round(clamp(x.n('nodes', 5), 2, 8))
  const speed = clamp(x.n('pulseSpeed', 2.5), 0.5, 8)
  const depthK = clamp(x.n('depth', 0.5), 0, 1)
  const headH = Math.min(fh * 0.22, fw * 0.16)
  slab(x, root, fw, fh, (g, w, h) => {
    acc2Bar(x, g, w, h)
    headText(x, g, w, h, x.s('title', 'AlexNet · 2012'), { sub: x.s('sub', '两块 GTX 580 训练'), size: Math.min(h * 0.1, w * 0.065) })
  })
  const counts = Array.from({ length: L }, (_, i) => (i === 0 ? N : i === L - 1 ? Math.max(2, Math.round(N / 2)) : Math.min(8, N + (i % 2))))
  const top = -fh / 2 + headH + fh * 0.04
  const bot = fh / 2 - fh * 0.08
  const x0 = -fw * 0.4
  const x1 = fw * 0.4
  const r = Math.min((bot - top) / (Math.max(...counts) * 2.6), (x1 - x0) / (L * 5))
  const pos = (i: number, j: number): V3 => {
    const c = counts[i]
    const yy = lerp(top, bot, c === 1 ? 0.5 : j / (c - 1)) * 0.92 + (top + bot) * 0.04
    return [lerp(x0, x1, i / (L - 1)), yy, -fh * 0.06 + depthK * fh * 0.35 * (i / (L - 1)) * (i % 2 ? 1 : 0.55)]
  }
  const far = (i: number): number => depthK * (i / (L - 1))
  const t0 = 0.6
  const p = (x.T - t0) * speed
  const tEnd = (L - 1) / speed
  const idle = x.T - t0 > tEnd ? ((x.T - t0 - tEnd) * speed * 0.7) % (L + 1) : -1
  for (let i = 0; i < L - 1; i += 1) {
    const kA = x.k(0.1 + i * 0.12, 0.4)
    if (kA <= 0.01) continue
    for (let a = 0; a < counts[i]; a += 1) {
      for (let b = 0; b < counts[i + 1]; b += 1) {
        const A = pos(i, a)
        const Bp = pos(i + 1, b)
        sc.line(root, [A, Bp], rgba(pal.dark ? '#9FB4D6' : '#55627A', 0.28 * kA * (1 - 0.5 * Math.min(1, x.dof(far(i + 0.5)) / (12 * x.U)))), Math.max(1, 1.2 * x.U), { layer: 1 })
        const route = (a * 3 + i) % counts[i + 1] === b || (a + b + i) % 4 === 0
        const f = p - i
        const fi = idle - i
        const fr = f >= 0 && f <= 1 ? f : fi >= 0 && fi <= 1 ? fi : -1
        if (route && fr >= 0) orb(x, root, lerp3(A, Bp, fr), r * 0.32, pal.acc, { layer: 3, glow: 1, alpha: f >= 0 && f <= 1 ? 1 : 0.6, noFit: true })
      }
    }
  }
  for (let i = 0; i < L; i += 1) {
    const kA = x.k(0.1 + i * 0.12, 0.4, E.outBack)
    if (kA <= 0.01) continue
    const lit = c01(p - i + 1) * (i === L - 1 ? 1 : 0.7)
    for (let j = 0; j < counts[i]; j += 1) {
      const out = i === L - 1 && j === 0
      const col = mixColor(dk(x, '#34507A', '#9AA9C0'), out ? pal.acc2 : pal.acc, lit)
      orb(x, root, pos(i, j), r * kA * (out ? 1 + 0.25 * c01(p - L + 1.5) : 1), col, { layer: 2, glow: lit * 0.7, blur: x.dof(far(i)), alpha: 1 - 0.45 * Math.min(1, x.dof(far(i)) / (12 * x.U)) })
    }
  }
  const kOut = x.k(t0 + tEnd + 0.05, 0.4, E.outBack)
  if (kOut > 0.01) {
    const o = pos(L - 1, 0)
    const lab = x.s('outLabel', '认出图片里是什么')
    const lh = Math.min(fh * 0.1, fw * 0.06)
    const lw = Math.min(fw * 0.5, estW(lab, lh * 0.52, 800) + lh * 1.2)
    const face = mixColor(pal.acc2, '#000000', 0.4)
    tile(x, chain(root, mT(Math.min(o[0] - lw / 2 + r, fw / 2 - lw / 2), o[1] - r - lh * 0.8, o[2] - r), mS(kOut)), 0, 0, 0, lw, lh, lh * 0.2, {
      col: pal.acc2, face, layer: 4,
      paint: (g, w, h) => txt(g, lab, w / 2, h / 2, { size: h * 0.52, weight: 800, color: '#FFFFFF', align: 'center', maxW: w * 0.92, bg: face })
    })
  }
}

const lerp3 = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]

// ── token-stream 文字切 token 流进模型 ───────────────────────────────

function tokensOf(s: string, mode: string): string[] {
  const str = String(s ?? '').trim()
  if (!str) return []
  if (mode === 'word') {
    if (/\s/.test(str)) return str.split(/\s+/).filter(Boolean)
    const out: string[] = []
    const chars = Array.from(str)
    for (let i = 0; i < chars.length; i += 2) out.push(chars.slice(i, i + 2).join(''))
    return out
  }
  return Array.from(str.replace(/\s+/g, ''))
}

function tokenStream(x: Tx): void {
  const { fw, fh, pal, root } = x
  const mode = x.s('chunk', 'char')
  const toks = tokensOf(x.s('text', '今天天气怎么样'), mode).slice(0, 16)
  const outs = tokensOf(x.s('out', '晴'), 'char').slice(0, 10)
  const fly = clamp(x.n('flySec', 0.5), 0.15, 1.5)
  const arc = clamp(x.n('arc', 0.5), 0, 1)
  const horiz = fw / fh >= 1.15
  const headH = Math.min(fh * 0.2, fw * 0.14)
  slab(x, chain(root, mT(0, -fh / 2 + headH / 2, 0)), fw, headH, (g, w, h) => {
    acc2Bar(x, g, w, h)
    headText(x, g, w, h, x.s('title', '一个字一个字生成'), { size: Math.min(h * 0.4, w * 0.065) })
  })
  const bodyTop = -fh / 2 + headH + fh * 0.05
  const mSz = horiz ? Math.min(fw * 0.22, (fh - headH) * 0.5) : Math.min(fw * 0.36, (fh - headH) * 0.26)
  const mc: V3 = horiz ? [fw * 0.12, bodyTop + (fh / 2 - bodyTop) * 0.5, 0] : [0, bodyTop + (fh / 2 - bodyTop) * 0.5, 0]
  // 输入的字块：横屏在左、竖屏在上
  const zoneW = horiz ? fw * 0.36 : fw * 0.92
  const perRow = Math.min(toks.length, horiz ? 4 : 8)
  const ts = Math.min(fh * 0.13, (zoneW / Math.max(1, perRow)) * 0.86)
  const zoneX = horiz ? -fw / 2 + fw * 0.03 + zoneW / 2 : 0
  const zoneY = horiz ? mc[1] : bodyTop + ts * 0.9
  const rows = Math.ceil(toks.length / Math.max(1, perRow))
  const kIn = x.k(0.3, 0.4, E.outBack)
  const kSplit = x.k(0.7, 0.25, E.out3)
  const stag = fly * 0.45
  const tFly = 0.95
  let absorbed = 0
  toks.forEach((tk, i) => {
    const rI = Math.floor(i / perRow)
    const cI = i % perRow
    const inRow = Math.min(perRow, toks.length - rI * perRow)
    const gap = ts * (0.02 + 0.22 * kSplit)
    const sx = zoneX + (cI - (inRow - 1) / 2) * (ts * 0.96 + gap)
    const sy = zoneY + (rI - (rows - 1) / 2) * ts * 1.2
    const ks = c01((x.T - (tFly + i * stag)) / fly)
    if (ks >= 1) {
      absorbed += 1
      return
    }
    const e = E.io2(ks)
    const px = lerp(sx, mc[0], e)
    const py = lerp(sy, mc[1], e) - Math.sin(e * Math.PI) * arc * fh * 0.3
    const pz = -Math.sin(e * Math.PI) * arc * fh * 0.15
    const s = Math.max(0.01, kIn * (1 - e * 0.85))
    const face = mixColor(tileBg(x), pal.acc, 0.12 + 0.3 * e)
    tile(x, chain(root, mT(px, py, pz), mS(s)), 0, 0, 0, ts * 0.96, ts, ts * 0.4, {
      col: mixColor(dk(x, '#22324F', '#C9D0DA'), pal.acc, e), face, layer: 3, glow: e * 0.6,
      paint: (g, w, h) => txt(g, tk, w / 2, h / 2, { size: h * 0.56, weight: 800, color: pal.ink, align: 'center', maxW: w * 0.9, bg: face })
    })
  })
  // 模型方块：吃进一个字亮一下
  const tAll = tFly + Math.max(0, toks.length - 1) * stag + fly
  const pulse = toks.length ? Math.max(0, 1 - Math.min(...toks.map((_, i) => Math.abs(x.T - (tFly + i * stag + fly)))) * 5) : 0
  const kM = x.k(0.15, 0.5, E.outBack)
  const face = mixColor(tileBg(x), pal.acc2, 0.25 + 0.25 * (absorbed / Math.max(1, toks.length)))
  tile(x, chain(root, mT(mc[0], mc[1], 0), mRy(-18), mS(Math.max(0.01, kM) * (1 + pulse * 0.06))), 0, 0, 0, mSz, mSz, mSz, {
    col: mixColor(pal.acc2, '#000000', 0.25), top: mixColor(pal.acc2, '#FFFFFF', 0.1), face, layer: 2, glow: 0.35 + pulse * 0.65, glowCol: pal.acc2,
    paint: (g, w, h) => txt(g, x.s('modelName', '大模型'), w / 2, h / 2, { size: h * 0.2, weight: 900, color: pal.ink, align: 'center', maxW: w * 0.86, bg: face })
  })
  // 吐出的答案
  const os = ts * 1.1
  const below = !horiz || mc[0] + mSz * 0.75 + os * (outs.length * 1.05 + 0.6) > fw / 2
  outs.forEach((ch, i) => {
    const k = x.k(tAll + 0.15 + i * 0.18, 0.35, E.outBack)
    if (k <= 0.01) return
    const tx = !below ? mc[0] + mSz * 0.75 + os * 0.6 + i * os * 1.05 : (i - (outs.length - 1) / 2) * os * 1.05
    const ty = !below ? mc[1] : mc[1] + mSz * 0.75 + os * 0.7
    const f2 = mixColor(pal.acc, '#000000', 0.45)
    tile(x, chain(root, mT(lerp(mc[0], tx, k), lerp(mc[1], ty, k), -os * 0.3), mS(Math.max(0.01, k))), 0, 0, 0, os, os, os * 0.4, {
      col: pal.acc, face: f2, layer: 4, glow: 0.6,
      paint: (g, w, h) => txt(g, ch, w / 2, h / 2, { size: h * 0.58, weight: 900, color: '#FFFFFF', align: 'center', maxW: w * 0.9, bg: f2 })
    })
  })
}

// ── param-count 参数量体积球 ─────────────────────────────────────────

function paramCount(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const items = x
    .list('items', 'GPT-1,117000000|GPT-2,1500000000|GPT-3,175000000000')
    .map((f) => ({ name: f[0] ?? '', v: Math.max(0, numOf(f[1], 0)) }))
    .filter((d) => d.v > 0)
    .slice(0, 6)
  if (!items.length) return
  const vol = x.s('scaleMode', 'volume') === 'volume'
  const growSec = clamp(x.n('growSec', 0.8), 0.15, 3)
  const gapK = clamp(x.n('gap', 0.3), 0, 1)
  const unit = x.s('unit', '个参数')
  const headH = Math.min(fh * 0.2, fw * 0.14)
  slab(x, chain(root, mT(0, -fh / 2 + headH / 2, 0)), fw, headH, (g, w, h) => {
    acc2Bar(x, g, w, h)
    headText(x, g, w, h, x.s('title', '参数量'), { unit, size: Math.min(h * 0.4, w * 0.065) })
  })
  const labH = Math.min(fh * 0.16, fw * 0.1)
  const floorY = fh / 2 - labH * 1.25
  const vmax = Math.max(...items.map((d) => d.v))
  const rel = items.map((d) => Math.max(0.07, vol ? Math.cbrt(d.v / vmax) : d.v / vmax))
  const n = items.length
  const rMaxH = (floorY - (-fh / 2 + headH) - fh * 0.04) / 2
  // 等距摆：每个球一格（间距越大格子越宽、球越小），最大的球不超过格宽
  const slotW = (fw * 0.94) / n
  const rMax = Math.min(rMaxH, slotW * (0.5 - gapK * 0.2) * (n > 1 ? 1 : 0.7))
  const floorD = fh * 0.22
  sc.box(root, 0, floorY + fh * 0.012, floorD / 2 - rMax * 0.3, fw * 0.98, fh * 0.024, floorD, { fill: dk(x, '#142036', '#C9D0DB'), top: { fill: dk(x, '#1A2A45', '#E7EBF1') }, layer: 1 })
  const iMax = rel.indexOf(Math.max(...rel))
  items.forEach((d, i) => {
    const r = rel[i] * rMax
    const px = -fw * 0.47 + slotW * (i + 0.5)
    const tI = 0.4 + i * growSec * 0.6
    const k = x.k(tI, growSec, E.outBack)
    const biggest = i === iMax
    const kB = biggest ? x.k(tI + growSec, 0.5, E.outBounce) : 1
    const drop = biggest ? (1 - kB) * r * 0.5 : 0
    const col = mixColor(pal.acc2, pal.acc, rel[i])
    if (k > 0.005) orb(x, root, [px, floorY - r * Math.max(0.01, k) - drop, -r * 0.3], r * Math.max(0.01, k), col, { layer: 2, glow: biggest ? 0.6 * kB : 0.25 })
    const lw = slotW * 0.92
    const face = tileBg(x)
    const kr = x.k(tI, growSec)
    tile(x, root, clamp(px, -fw / 2 + lw / 2, fw / 2 - lw / 2), floorY + labH * 0.65, -rMax * 0.32 - 4, lw, labH, labH * 0.2, {
      col: biggest ? pal.acc : dk(x, '#22324F', '#C9D0DA'), face, layer: 3,
      paint: (g, w, h) => {
        txt(g, d.name, w / 2, h * 0.3, { size: h * 0.3, weight: 700, color: pal.sub, align: 'center', maxW: w * 0.94, bg: face })
        txt(g, cnBig(d.v * kr), w / 2, h * 0.7, { size: h * 0.38, weight: 900, fam: 'num', color: biggest ? pal.accInk : pal.ink, align: 'center', maxW: w * 0.94, bg: face })
      }
    })
  })
}

// ── training-curve 训练损失曲线 ──────────────────────────────────────

function trainingCurve(x: Tx): void {
  const { fw, fh, pal, root } = x
  const drawSec = clamp(x.n('drawSec', 1.4), 0.2, 5)
  const noise = clamp(x.n('noise', 0.35), 0, 1)
  const floor = clamp(x.n('floor', 0.15), 0, 0.8)
  const runner = x.b('runner', true)
  const bandD = clamp(x.n('bandDepth', 0.5), 0, 1) * fh * 0.08 + 2
  const kUp = x.k(0, 0.6, E.outBack)
  const mC: Mat = chain(root, mRotAt(0, fh / 2, 0, 60 * (1 - kUp), 0))
  const pad = Math.min(fw, fh) * 0.07
  const headH = Math.min(fh * 0.25, fw * 0.16)
  const x0 = -fw / 2 + pad * 1.6
  const x1 = fw / 2 - pad
  const y0 = -fh / 2 + headH + pad * 0.5
  const y1 = fh / 2 - pad * 1.5
  const xl = x.s('xLabel', '算力')
  const yl = x.s('yLabel', '误差')
  const fs = Math.min(fh * 0.05, fw * 0.034)
  slab(x, mC, fw, fh, (g, w, h) => {
    acc2Bar(x, g, w, h)
    headText(x, g, w, h, x.s('title', '越大越好'), { sub: x.s('sub', '模型、数据、算力一起涨'), size: Math.min(h * 0.11, w * 0.065) })
    const ox = w / 2 + x0
    const oy = h / 2 + y1
    g.strokeStyle = pal.sub
    g.lineWidth = Math.max(1.5, h * 0.005)
    g.beginPath()
    g.moveTo(ox, h / 2 + y0)
    g.lineTo(ox, oy)
    g.lineTo(w / 2 + x1, oy)
    g.stroke()
    txt(g, `${xl} →`, w / 2 + x1, oy + fs * 0.9, { size: fs, weight: 700, color: pal.sub, align: 'right', maxW: w * 0.5 })
    txt(g, `↑ ${yl}`, ox + fs * 0.4, h / 2 + y0 + fs * 1.4, { size: fs, weight: 700, color: pal.sub, maxW: w * 0.4 })
    const fy = h / 2 + y1 - (y1 - y0) * floor
    g.setLineDash([h * 0.012, h * 0.012])
    g.strokeStyle = rgba(pal.acc2, 0.7)
    g.beginPath()
    g.moveTo(ox, fy)
    g.lineTo(w / 2 + x1, fy)
    g.stroke()
    g.setLineDash([])
  })
  const r = x.rand(29)
  const pts: Array<[number, number]> = []
  const N = 48
  for (let i = 0; i <= N; i += 1) {
    const u = i / N
    const base = floor + (1 - floor) * Math.exp(-3.4 * u)
    const jit = (r() - 0.5) * noise * 0.22 * (1 - u * 0.7)
    pts.push([lerp(x0, x1, u), y1 - (y1 - y0) * clamp(base + jit, 0, 1) * 0.95])
  }
  const kD = x.k(0.5, drawSec, E.io3)
  const tip = ribbon(x, mC, pts, -2, -2 - bandD, pal.acc, { k: kD, layer: 2, glow: 12 * x.U })
  if (kD < 1 && kD > 0) orb(x, mC, [tip[0], tip[1], -bandD / 2 - 2], fs * 0.35, '#FFFFFF', { layer: 3, glow: 1, noFit: true })
  if (runner && kD >= 1) {
    const u = ((x.T - 0.5 - drawSec) * 0.35) % 1
    const p = pts[Math.min(N, Math.floor(u * N))]
    orb(x, mC, [p[0], p[1], -bandD - 3], fs * 0.32, pal.acc2, { layer: 3, glow: 1, noFit: true })
  }
  const kE = x.k(0.5 + drawSec, 0.35, E.outBack)
  if (kE > 0.01) orb(x, mC, [pts[N][0], pts[N][1], -bandD / 2 - 2], fs * 0.4 * kE, pal.acc2, { layer: 3, glow: 0.8 })
}

// ── chat-window 倾斜聊天窗口打字 ─────────────────────────────────────

function roundRect(g: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  g.beginPath()
  g.moveTo(x0 + rr, y0)
  g.arcTo(x0 + w, y0, x0 + w, y0 + h, rr)
  g.arcTo(x0 + w, y0 + h, x0, y0 + h, rr)
  g.arcTo(x0, y0 + h, x0, y0, rr)
  g.arcTo(x0, y0, x0 + w, y0, rr)
  g.closePath()
}

function chatWindow(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const speed = clamp(x.n('typeSpeed', 12), 2, 40)
  const br = clamp(x.n('bubbleR', 0.5), 0, 1)
  const more = clamp(x.n('tiltMore', 8), -30, 30)
  const q = x.s('q', '你好，你能做什么？')
  const a = x.s('a', '我可以回答问题、写文章、写代码')
  const m: Mat = chain(root, mRy(more))
  const pad = Math.min(fw, fh) * 0.06
  const barH = Math.min(fh * 0.13, fw * 0.16)
  const inH = barH * 0.8
  const ph = x.s('placeholder', '有问题，尽管问')
  slab(x, m, fw, fh, (g, w, h) => {
    acc2Bar(x, g, w, h)
    g.fillStyle = pal.chip
    g.fillRect(0, 0, w, barH)
    const lw = x.logo(g, pad, barH / 2, barH * 0.5, { align: 'left' })
    txt(g, x.s('title', 'ChatGPT'), pad + (lw > 0 ? lw + barH * 0.25 : 0), barH / 2, { size: barH * 0.36, weight: 900, color: pal.ink, maxW: w * 0.5 })
    txt(g, fmtDate(x.s('date', '2022-11-30')), w - pad, barH / 2, { size: barH * 0.26, weight: 700, fam: 'num', color: pal.mute, align: 'right', maxW: w * 0.36 })
    g.strokeStyle = pal.line
    g.lineWidth = Math.max(1, h * 0.004)
    roundRect(g, pad, h - pad - inH, w - pad * 2, inH, inH * 0.5)
    g.stroke()
    txt(g, ph, pad + inH * 0.45, h - pad - inH / 2, { size: inH * 0.34, weight: 500, color: pal.mute, maxW: w - pad * 2 - inH * 1.4 })
    g.fillStyle = pal.acc
    g.beginPath()
    g.arc(w - pad - inH / 2, h - pad - inH / 2, inH * 0.32, 0, Math.PI * 2)
    g.fill()
  })
  const fs = Math.min(fh * 0.058, fw * 0.07)
  const bw = fw * 0.74
  const g0 = x.c
  const qLines = wrap(g0, q, fs, 700, bw - fs * 1.4, 3)
  const aLines = wrap(g0, a, fs, 600, bw - fs * 1.4, 5)
  const qh = qLines.length * fs * 1.35 + fs * 1.1
  const top = -fh / 2 + barH + pad
  // 用户气泡（右）
  const kQ = x.k(0.5, 0.35, E.outBack)
  if (kQ > 0.01) {
    const qw = Math.min(bw, Math.max(...qLines.map((l) => l.length)) * fs * 1.05 + fs * 1.6)
    const qc = mixColor(pal.acc2, '#000000', 0.25)
    sc.quad(chain(m, mT(fw / 2 - pad - qw / 2, top + qh / 2, -x.thick - fs * 0.4), mS(kQ)), -qw / 2, -qh / 2, 0, qw, qh, {
      layer: 2, texBg: qc,
      tex: (g, w, h) => {
        g.fillStyle = qc
        roundRect(g, 0, 0, w, h, h * 0.5 * br)
        g.fill()
        qLines.forEach((l, i) => txt(g, l, fs * 0.7, fs * 0.55 + fs * 0.68 + i * fs * 1.35, { size: fs, weight: 700, color: '#FFFFFF', maxW: w - fs * 1.2, bg: qc }))
      }
    })
  }
  // AI 气泡（左）：逐字打出
  const tA = 1.0
  const kA = x.k(tA - 0.15, 0.3, E.outBack)
  if (kA > 0.01) {
    const total = aLines.join('').length
    let left = Math.floor(Math.max(0, x.T - tA) * speed)
    const shown = aLines.map((l) => {
      const s = l.slice(0, Math.max(0, left))
      left -= l.length
      return s
    })
    const ah = aLines.length * fs * 1.35 + fs * 1.1
    const ay = top + qh + fs * 0.9 + ah / 2
    const ac = dk(x, '#1E2E4A', '#EEF2F7')
    const done = Math.floor(Math.max(0, x.T - tA) * speed) >= total
    sc.quad(chain(m, mT(-fw / 2 + pad + bw / 2, ay, -x.thick - fs * 0.8), mS(kA)), -bw / 2, -ah / 2, 0, bw, ah, {
      layer: 3, texBg: ac,
      tex: (g, w, h) => {
        g.fillStyle = ac
        roundRect(g, 0, 0, w, h, h * 0.25 * br + fs * 0.2)
        g.fill()
        g.fillStyle = pal.acc
        g.fillRect(0, h * 0.2, fs * 0.16, h * 0.6)
        let lastW = 0
        let lastY = 0
        shown.forEach((l, i) => {
          lastY = fs * 1.23 + i * fs * 1.35
          if (l) lastW = txt(g, l, fs * 0.7, lastY, { size: fs, weight: 600, color: pal.ink, maxW: w - fs * 1.2, bg: ac })
        })
        const li = Math.max(0, shown.reduce((s, l, i) => (l ? i : s), 0))
        lastY = fs * 1.23 + li * fs * 1.35
        if (x.b('cursor', true) && (!done || Math.sin(x.t * 7) > 0)) {
          g.fillStyle = pal.acc
          g.fillRect(fs * 0.75 + lastW, lastY - fs * 0.5, fs * 0.14, fs)
        }
      }
    })
  }
}

// ── model-family 模型家族树 ──────────────────────────────────────────

function modelFamily(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const items = x.list('items', '2018,GPT-1|2019,GPT-2|2020,GPT-3|2023,GPT-4|2025,GPT-5|2026,GPT-6').slice(0, 8)
  const n = Math.max(1, items.length)
  const spacing = clamp(x.n('spacing', 0.9), 0.5, 1)
  const riseSec = clamp(x.n('riseSec', 0.4), 0.1, 1.5)
  const hiN = Math.round(clamp(x.n('highlight', 0), 0, 8))
  const hi = hiN <= 0 ? n - 1 : Math.min(n, hiN) - 1
  const headH = Math.min(fh * 0.22, fw * 0.14)
  slab(x, chain(root, mT(0, -fh / 2 + headH / 2, 0)), fw, headH, (g, w, h) => {
    acc2Bar(x, g, w, h)
    headText(x, g, w, h, x.s('title', 'GPT 家族'), { logo: true, size: Math.min(h * 0.4, w * 0.065) })
  })
  const beamY = fh / 2 - fh * 0.06
  const beamH = fh * 0.05
  const span = fw * 0.94 * spacing
  const kBeam = x.k(0.2, 0.5, E.out3)
  sc.box(chain(root, mT(-span / 2 - fw * 0.02, 0, 0), mS(Math.max(0.01, kBeam), 1, 1), mT(span / 2 + fw * 0.02, 0, 0)), 0, beamY, 0, span + fw * 0.04, beamH, beamH * 2, {
    fill: dk(x, '#22324F', '#C3CAD6'), top: { fill: mixColor(pal.acc, dk(x, '#22324F', '#C3CAD6'), 0.5) }, front: { fill: dk(x, '#1A2740', '#D5DCE6') }, layer: 1
  })
  const slot = span / n
  const cw = slot * 0.84
  const chh = Math.min(beamY - beamH / 2 - (-fh / 2 + headH) - fh * 0.08, cw * 1.5)
  const tops: V3[] = []
  items.forEach((f, i) => {
    const k = x.k(0.6 + i * riseSec * 0.7, riseSec, E.outBack)
    const cx = -span / 2 + slot * (i + 0.5)
    const by = beamY - beamH / 2
    const on = i === hi ? x.k(0.6 + n * riseSec * 0.7 + 0.1, 0.4) : 0
    const s = 1 + 0.12 * on
    tops.push([cx, by - chh * s, -beamH])
    if (k <= 0.005) return
    const mC: Mat = chain(root, mRotAt(cx, by, 0, -85 * (1 - k), 0), mT(cx, by, -beamH * 0.5), mS(s), mT(-cx, -by, 0))
    const face = mixColor(tileBg(x), pal.acc, on * 0.25)
    tile(x, mC, cx, by - chh / 2, 0, cw, chh, Math.max(2, cw * 0.08), {
      col: mixColor(dk(x, '#22324F', '#C9D0DA'), pal.acc, on * 0.7), face, glow: on, layer: 2 + (i === hi ? 1 : 0),
      paint: (g, w, h) => {
        g.fillStyle = i === hi ? pal.acc : pal.acc2
        g.fillRect(0, 0, w, h * 0.05)
        txt(g, f[0] ?? '', w / 2, h * 0.26, { size: Math.min(w * 0.24, h * 0.16), weight: 700, fam: 'num', color: pal.sub, align: 'center', maxW: w * 0.9, bg: face })
        txt(g, f.slice(1).join(' '), w / 2, h * 0.6, { size: Math.min(w * 0.26, h * 0.22), weight: 900, color: i === hi ? pal.accInk : pal.ink, align: 'center', maxW: w * 0.92, bg: face })
      }
    })
  })
  const kL = x.k(0.6 + n * riseSec * 0.7, 0.5)
  if (kL > 0.01 && tops.length > 1) sc.line(root, tops, pal.acc, Math.max(2, 2.5 * x.U), { layer: 4, k: kL, glow: 10 * x.U, dash: [8 * x.U, 6 * x.U] })
}

// ── gpu-cluster 训练集群方阵 ─────────────────────────────────────────

function gpuCluster(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const cols = Math.round(clamp(x.n('cols', 12), 4, 24))
  const rows = Math.round(clamp(x.n('rows', 6), 2, 12))
  const wave = clamp(x.n('waveSpeed', 1.5), 0, 6)
  const cam = clamp(x.n('camHeight', 32), 10, 70)
  const riseSec = clamp(x.n('riseSec', 1.2), 0.2, 4)
  const headH = Math.min(fh * 0.2, fw * 0.13)
  slab(x, chain(root, mT(0, -fh / 2 + headH / 2, 0)), fw, headH, (g, w, h) => {
    acc2Bar(x, g, w, h)
    headText(x, g, w, h, x.s('title', '星际之门'), { size: Math.min(h * 0.4, w * 0.065) })
  })
  const W = fw * 0.94
  const cell = W / cols
  const D = cell * rows * 1.25
  const mF: Mat = chain(root, mT(0, fh / 2 - fh * 0.1, 0), mRx(-cam), mT(0, 0, -D * 0.15))
  sc.box(mF, 0, cell * 0.06, D / 2, W + cell * 0.4, cell * 0.12, D + cell * 0.4, {
    fill: dk(x, '#0E1828', '#B9C2CF'),
    top: {
      tex: (g, w, h) => {
        g.fillStyle = dk(x, '#101C30', '#DCE2EA')
        g.fillRect(0, 0, w, h)
        g.strokeStyle = rgba(pal.acc, 0.25)
        g.lineWidth = Math.max(1, w * 0.002)
        for (let i = 0; i <= cols; i += 1) {
          g.beginPath()
          g.moveTo((w * i) / cols, 0)
          g.lineTo((w * i) / cols, h)
          g.stroke()
        }
      }
    },
    layer: 1
  })
  const rackH = cell * 1.5
  const t0 = 0.4
  const tLand = t0 + riseSec
  for (let r = rows - 1; r >= 0; r -= 1) {
    for (let c = 0; c < cols; c += 1) {
      const dx = (c - (cols - 1) / 2) / Math.max(1, cols / 2)
      const dz = (r - (rows - 1) / 2) / Math.max(1, rows / 2)
      const dist = Math.min(1, Math.hypot(dx, dz) / 1.42)
      const k = x.k(t0 + dist * riseSec * 0.7, riseSec * 0.3, E.outBack)
      if (k <= 0.005) continue
      const h = rackH * k
      const glow = x.T >= tLand ? 0.5 + 0.5 * Math.sin((x.T - tLand) * wave * 3 - dist * 6) : 0.3
      const lit = mixColor(dk(x, '#22324F', '#C9D0DA'), pal.acc, glow * 0.8)
      sc.box(mF, -W / 2 + cell * (c + 0.5), -h / 2, D * ((r + 0.5) / rows), cell * 0.78, h, (D / rows) * 0.7, {
        fill: dk(x, '#1A2740', '#AEB8C6'),
        top: { fill: lit, flat: true },
        front: {
          tex: (g, w, hh) => {
            g.fillStyle = dk(x, '#152238', '#C3CBD7')
            g.fillRect(0, 0, w, hh)
            g.fillStyle = rgba(pal.acc, 0.35 + 0.5 * glow)
            for (let j = 0; j < 4; j += 1) g.fillRect(w * 0.15, hh * (0.15 + j * 0.2), w * 0.7, hh * 0.06)
          }
        },
        layer: 2
      })
    }
  }
  const kV = x.k(tLand, 0.45, E.outBack)
  if (kV > 0.01) {
    const vw = Math.min(fw * 0.62, fh * 1.1)
    const vh = Math.min(fh * 0.26, vw * 0.36)
    const face = mixColor(tileBg(x), pal.acc, 0.12)
    const val = x.s('value', '5000 亿美元')
    tile(x, chain(root, mT(0, -fh / 2 + headH + vh * 0.75, -fh * 0.12), mS(kV)), 0, 0, 0, vw, vh, vh * 0.16, {
      col: pal.acc, face, layer: 5, glow: 0.7,
      paint: (g, w, h) => {
        txt(g, rollNum(val, x.k(tLand, 0.8)), w / 2, h * 0.4, { size: h * 0.4, weight: 900, fam: 'num', color: pal.accInk, align: 'center', maxW: w * 0.9, bg: face })
        txt(g, x.s('sub', '四年投入'), w / 2, h * 0.78, { size: h * 0.2, weight: 700, color: pal.sub, align: 'center', maxW: w * 0.9, bg: face })
      }
    })
  }
}

// ── inference-flow 推理请求流程 ──────────────────────────────────────

function inferenceFlow(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  let steps = flat(x, 'steps', '提问,读权重,读缓存,生成').slice(0, 6)
  if (!steps.length) steps = ['提问']
  const n = steps.length
  const hop = clamp(x.n('hopSec', 0.45), 0.1, 2)
  const loop = x.b('loop', true)
  const horiz = fw / fh >= 1.1
  const headH = Math.min(fh * 0.2, fw * 0.14)
  slab(x, chain(root, mT(0, -fh / 2 + headH / 2, 0)), fw, headH, (g, w, h) => {
    acc2Bar(x, g, w, h)
    headText(x, g, w, h, x.s('title', '一次回答要经过哪些'), { size: Math.min(h * 0.4, w * 0.065) })
  })
  const top = -fh / 2 + headH + fh * 0.06
  const availH = fh / 2 - top - fh * 0.03
  const bw = horiz ? Math.min((fw * 0.94) / n * 0.72, availH * 0.9) : Math.min(fw * 0.7, availH / n * 1.6)
  const bh = horiz ? Math.min(availH * 0.7, bw * 0.9) : Math.min((availH / n) * 0.66, bw * 0.4)
  const P = (i: number): V3 => (horiz ? [-fw * 0.47 + ((fw * 0.94) / n) * (i + 0.5), top + availH / 2, 0] : [0, top + (availH / n) * (i + 0.5), 0])
  const t0 = 0.6
  const tEnd = t0 + (n - 1) * hop
  const pr = x.T < t0 ? -1 : x.T <= tEnd ? (x.T - t0) / hop : loop ? ((x.T - tEnd) / hop) % (n + 0.6) : n - 1
  const reached = x.T <= tEnd ? pr : n - 1
  for (let i = 0; i < n - 1; i += 1) {
    const a = P(i)
    const b = P(i + 1)
    const off = horiz ? [bw / 2 + bw * 0.06, 0] : [0, bh / 2 + bh * 0.08]
    const A: V3 = [a[0] + off[0], a[1] + off[1], -bh * 0.3]
    const Bp: V3 = [b[0] - off[0], b[1] - off[1], -bh * 0.3]
    const kL = x.k(0.2 + i * 0.12, 0.4)
    sc.line(root, [A, Bp], rgba(pal.acc, 0.7), Math.max(2, 2.5 * x.U), { layer: 2, k: kL })
    const ah = Math.min(bw, bh) * 0.12
    if (kL >= 1) sc.line(root, horiz ? [[Bp[0] - ah, Bp[1] - ah, Bp[2]], Bp, [Bp[0] - ah, Bp[1] + ah, Bp[2]]] : [[Bp[0] - ah, Bp[1] - ah, Bp[2]], Bp, [Bp[0] + ah, Bp[1] - ah, Bp[2]]], pal.acc, Math.max(2, 2.5 * x.U), { layer: 2 })
    const f = pr - i
    if (f >= 0 && f <= 1) orb(x, root, [lerp(A[0], Bp[0], f), lerp(A[1], Bp[1], f), A[2] - 2], Math.min(bw, bh) * 0.09, '#FFFFFF', { layer: 4, glow: 1, noFit: true })
  }
  steps.forEach((s, i) => {
    const kIn = x.k(0.1 + i * 0.1, 0.4, E.outBack)
    if (kIn <= 0.005) return
    const lit = c01(reached - i + 1) * (reached >= i ? 1 : 0)
    const last = i === n - 1
    const pop = last ? x.k(tEnd, 0.4, E.outBack) : 0
    const flash = c01(1 - Math.abs(pr - i) * 3)
    const face = mixColor(tileBg(x), last ? pal.acc2 : pal.acc, 0.1 + lit * 0.2 + flash * 0.15)
    const p = P(i)
    tile(x, chain(root, mT(p[0], p[1], -pop * bh * 0.4), mS(Math.max(0.01, kIn) * (1 + 0.15 * pop))), 0, 0, 0, bw, bh, Math.min(bw, bh) * 0.35, {
      col: mixColor(dk(x, '#22324F', '#C9D0DA'), last ? pal.acc2 : pal.acc, lit * 0.7), face, layer: 3, glow: Math.max(flash, pop) * 0.9, glowCol: last ? pal.acc2 : pal.acc,
      paint: (g, w, h) => {
        txt(g, String(i + 1), horiz ? w / 2 : h * 0.4, h * (horiz ? 0.3 : 0.5), { size: Math.min(h, w) * (horiz ? 0.24 : 0.36), weight: 800, fam: 'num', color: pal.mute, align: horiz ? 'center' : 'left', bg: face })
        txt(g, s, horiz ? w / 2 : w * 0.56, h * (horiz ? 0.64 : 0.5), { size: Math.min(h * (horiz ? 0.24 : 0.44), w * 0.24), weight: 900, color: last ? pal.acc2Ink : pal.ink, align: 'center', maxW: w * (horiz ? 0.9 : 0.7), bg: face })
      }
    })
  })
}

// ── context-window 上下文长度刻度 ────────────────────────────────────

function contextWindow(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const max = Math.max(1, x.n('max', 8192))
  const value = Math.max(0, x.n('value', 4096))
  const unit = x.s('unit', 'token')
  const growSec = clamp(x.n('growSec', 1.2), 0.2, 4)
  const ticks = Math.round(clamp(x.n('ticks', 8), 2, 16))
  const headH = Math.min(fh * 0.3, fw * 0.14)
  slab(x, chain(root, mT(0, -fh / 2 + headH / 2, 0)), fw, headH, (g, w, h) => {
    acc2Bar(x, g, w, h)
    headText(x, g, w, h, x.s('title', '上下文长度'), { unit: `上限 ${cnBig(max)} ${unit}`, size: Math.min(h * 0.36, w * 0.065) })
  })
  const rw = fw * 0.96
  const rh = Math.min(fh * 0.22, fw * 0.1)
  const ry = fh / 2 - rh / 2 - fh * 0.04
  const kR = x.k(0.15, 0.5, E.out3)
  const mR: Mat = chain(root, mT(-rw / 2, ry, 0), mS(Math.max(0.01, kR), 1, 1), mT(rw / 2, 0, 0))
  const face = dk(x, '#13203A', '#F1F4F8')
  tile(x, mR, 0, 0, 0, rw, rh, rh * 0.5, {
    col: dk(x, '#22324F', '#C3CAD6'), top: dk(x, '#2A3B5C', '#DCE2EA'), face, layer: 1,
    paint: (g, w, h) => {
      g.strokeStyle = pal.sub
      g.lineWidth = Math.max(1, w * 0.0015)
      const sub = ticks * 4
      for (let i = 0; i <= sub; i += 1) {
        const tx = w * 0.02 + (w * 0.96 * i) / sub
        const major = i % 4 === 0
        g.beginPath()
        g.moveTo(tx, h)
        g.lineTo(tx, h * (major ? 0.55 : 0.78))
        g.stroke()
        if (major) txt(g, cnBig((max * i) / sub), Math.min(w - h * 0.4, Math.max(h * 0.4, tx)), h * 0.3, { size: h * 0.24, weight: 700, fam: 'num', color: pal.mute, align: 'center', bg: face })
      }
    }
  })
  const f = Math.min(1, value / max)
  const kS = x.k(0.6, growSec, E.io3)
  const sw = Math.max(2, rw * 0.96 * f * kS)
  const sx0 = -rw / 2 + rw * 0.02
  if (kS > 0.001) {
    sc.box(root, sx0 + sw / 2, ry + rh * 0.18, -rh * 0.3, sw, rh * 0.5, rh * 0.25, {
      fill: mixColor(pal.acc, '#000000', 0.3), top: { fill: mixColor(pal.acc, '#FFFFFF', 0.2), flat: true }, front: { fill: rgba(pal.acc, 0.85), flat: true, glow: pal.acc, glowA: 0.8, glowBlur: 20 * x.U }, layer: 2
    })
  }
  const lw = Math.min(fw * 0.4, fh * 0.9)
  const lh = Math.min(fh * 0.24, lw * 0.36)
  const face2 = mixColor(pal.acc, '#000000', 0.5)
  const lx = clamp(sx0 + sw, -fw / 2 + lw / 2, fw / 2 - lw / 2)
  tile(x, chain(root, mT(lx, ry - rh / 2 - lh * 0.75, -rh * 0.4), mS(Math.max(0.01, x.k(0.6, 0.4, E.outBack)))), 0, 0, 0, lw, lh, lh * 0.2, {
    col: pal.acc, face: face2, layer: 3, glow: 0.5 * kS,
    paint: (g, w, h) => txt(g, `${cnBig(Math.round(value * kS))} ${unit}`, w / 2, h / 2, { size: h * 0.48, weight: 900, fam: 'num', color: '#FFFFFF', align: 'center', maxW: w * 0.92, bg: face2 })
  })
}

// ── users-growth 用户增长曲线 ────────────────────────────────────────

function dateX(s: string, i: number): number {
  const m = String(s).trim().match(/^(\d{4})(?:[-./](\d{1,2}))?/)
  return m ? Number(m[1]) + (m[2] ? (Number(m[2]) - 1) / 12 : 0) : i
}

function usersGrowth(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const items = x
    .list('items', '2022-11,0|2023-01,1|2025-10,8|2026-09,12')
    .map((f, i) => ({ lab: f[0] ?? '', t: dateX(f[0] ?? '', i), v: numOf(f[1], NaN) }))
    .filter((d) => Number.isFinite(d.v))
    .slice(0, 10)
  if (items.length < 2) return
  const unit = x.s('unit', '亿')
  const drawSec = clamp(x.n('drawSec', 1.2), 0.2, 5)
  const area = x.b('area', true)
  const dots = x.b('dots', true)
  const kUp = x.k(0, 0.6, E.outBack)
  const mC: Mat = chain(root, mRotAt(0, fh / 2, 0, 60 * (1 - kUp), 0))
  const pad = Math.min(fw, fh) * 0.07
  const headH = Math.min(fh * 0.22, fw * 0.14)
  const x0 = -fw / 2 + pad
  const x1 = fw / 2 - pad - fw * 0.16
  const y0 = -fh / 2 + headH + pad * 1.4
  const y1 = fh / 2 - pad * 1.3
  const t0 = items[0].t
  const t1 = items[items.length - 1].t
  const vmax = Math.max(1e-6, ...items.map((d) => d.v))
  const X = (t: number): number => x0 + ((t - t0) / Math.max(1e-6, t1 - t0)) * (x1 - x0)
  const Y = (v: number): number => y1 - (Math.max(0, v) / vmax) * (y1 - y0)
  const fs = Math.min(fh * 0.05, fw * 0.034)
  slab(x, mC, fw, fh, (g, w, h) => {
    acc2Bar(x, g, w, h)
    headText(x, g, w, h, x.s('title', 'ChatGPT 用户'), { unit: `单位：${unit}`, size: Math.min(h * 0.11, w * 0.065) })
    g.strokeStyle = pal.line
    g.lineWidth = Math.max(1, h * 0.003)
    g.beginPath()
    g.moveTo(w / 2 + x0, h / 2 + y1)
    g.lineTo(w / 2 + x1, h / 2 + y1)
    g.stroke()
    let lastX = -1e9
    items.forEach((d, i) => {
      const px = X(d.t)
      const room = i === items.length - 1 || (i + 1 < items.length && X(items[i + 1].t) - px > fs * 4.2)
      if (px - lastX < fs * 4.2 || !room) return
      lastX = px
      txt(g, fmtDate(d.lab), w / 2 + X(d.t), h / 2 + y1 + fs * 0.9, { size: fs, weight: 700, fam: 'num', color: pal.sub, align: 'center' })
    })
  })
  const pts: Array<[number, number]> = []
  for (let i = 1; i < items.length; i += 1) {
    const a = items[i - 1]
    const b = items[i]
    for (let s = i === 1 ? 0 : 1; s <= 14; s += 1) {
      const u = s / 14
      pts.push([X(lerp(a.t, b.t, u)), Y(lerp(a.v, b.v, Math.pow(u, 1.8)))])
    }
  }
  const kD = x.k(0.5, drawSec, E.io3)
  const tip = ribbon(x, mC, pts, -2, -2 - fh * 0.04, pal.up, { k: kD, layer: 2, glow: 12 * x.U })
  if (area && kD > 0) {
    const lim = tip[0]
    for (let i = 1; i < pts.length; i += 1) {
      const a = pts[i - 1]
      const b = pts[i]
      if (a[0] >= lim) break
      const bx = Math.min(b[0], lim)
      const by = b[0] > lim ? lerp(a[1], b[1], (lim - a[0]) / Math.max(1e-6, b[0] - a[0])) : b[1]
      sc.face(mC, [[a[0], a[1], -1], [bx, by, -1], [bx, y1, -1], [a[0], y1, -1]], [0, 0, -1], { fill: rgba(pal.up, 0.22), flat: true, cull: false, layer: 1 })
    }
  }
  if (dots) {
    items.forEach((d) => {
      const ki = c01((kD - ((d.t - t0) / Math.max(1e-6, t1 - t0)) * 0.95) / 0.05)
      if (ki > 0) orb(x, mC, [X(d.t), Y(d.v), -fh * 0.02 - 2], fs * 0.3 * ki, pal.up, { layer: 3, glow: 0.6 })
    })
  }
  // 终点立起来的大数字牌
  const kN = x.k(0.5 + drawSec, 0.5, E.outBack)
  if (kN > 0.01) {
    const last = items[items.length - 1]
    const nw = fw * 0.24
    const nh = Math.min(fh * 0.2, nw * 0.6)
    const px = Math.min(X(last.t) + nw * 0.3, fw / 2 - nw / 2 - pad * 0.3)
    const py = Math.max(Y(last.v) - nh * 0.2, -fh / 2 + headH + nh / 2)
    const face = mixColor(pal.up, '#000000', 0.4)
    const mN: Mat = chain(mC, mRotAt(px, py + nh / 2, -fh * 0.05, -80 * (1 - kN), 0))
    tile(x, mN, px, py, -fh * 0.05, nw, nh, nh * 0.2, {
      col: pal.up, face, layer: 4, glow: 0.6, glowCol: pal.up,
      paint: (g, w, h) => {
        txt(g, rollNum(String(last.v), x.k(0.5 + drawSec, 0.7)), w / 2, h * 0.42, { size: h * 0.46, weight: 900, fam: 'num', color: '#FFFFFF', align: 'center', maxW: w * 0.9, bg: face })
        txt(g, unit, w / 2, h * 0.8, { size: h * 0.2, weight: 700, color: '#FFFFFF', align: 'center', maxW: w * 0.9, bg: face })
      }
    })
  }
}

// ── agent-loop 智能体循环 ────────────────────────────────────────────

function agentLoop(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  let steps = flat(x, 'steps', '理解问题,思考,检查,回答').slice(0, 6)
  if (!steps.length) steps = ['思考']
  const n = steps.length
  const loops = Math.round(clamp(x.n('loops', 1), 1, 4))
  const lap = clamp(x.n('lapSec', 1.2), 0.3, 4)
  const tilt = clamp(x.n('ringTilt', 45), 0, 80)
  const R0 = Math.min(fw * 0.4, fh * 0.62)
  const Rz = R0
  const mRing: Mat = chain(mT(0, fh * 0.06, 0), mRx(tilt))
  const ang = (i: number): number => -Math.PI / 2 + (i / n) * Math.PI * 2
  const at = (a: number): V3 => mApply(mRing, [Math.cos(a) * R0, Math.sin(a) * Rz, 0])
  const kRing = x.k(0.2, 0.6, E.out3)
  const ring: V3[] = []
  for (let i = 0; i <= 64; i += 1) ring.push(at(-Math.PI / 2 + (i / 64) * Math.PI * 2))
  sc.line(root, ring, rgba(pal.acc, 0.75), Math.max(2, 3 * x.U), { layer: 1, k: kRing, glow: 8 * x.U })
  // 环里铺一块圆形网格地台（网格纹、投影跟公共参数）
  const mDisc: Mat = chain(root, mRing)
  const disc: V3[] = []
  for (let i = 0; i < 24; i += 1) disc.push([Math.cos((i / 24) * Math.PI * 2) * R0, Math.sin((i / 24) * Math.PI * 2) * Rz, 0])
  sc.shadow(mDisc, disc, clamp(x.n('shadow', 0.6), 0, 1.2) * 0.45 * kRing, R0 * 0.12, R0 * 0.1)
  sc.quad(mDisc, -R0, -Rz, 1, R0 * 2, Rz * 2, {
    layer: 0, flat: true, alpha: kRing, noFit: true,
    tex: (g, w, h) => {
      g.save()
      g.beginPath()
      g.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2)
      g.clip()
      g.fillStyle = rgba(dk(x, '#0E1A2E', '#E3E8EF'), 0.75)
      g.fillRect(0, 0, w, h)
      gridTex(g, w, h, pal, clamp(x.n('grid', 0.5), 0, 1) * 1.6, Math.min(w, h) / 8)
      g.restore()
    }
  })
  const t0 = 0.8
  const tLand = t0 + loops * lap
  const pr = Math.max(0, x.T - t0) / lap
  const a = -Math.PI / 2 + pr * Math.PI * 2
  const bw = Math.min(fw * 0.3, R0 * 0.9)
  const bh = Math.min(fh * 0.14, bw * 0.42)
  steps.forEach((s, i) => {
    const k = x.k(0.3 + i * 0.12, 0.4, E.outBack)
    if (k <= 0.005) return
    const p = at(ang(i))
    const da = Math.abs((((a - ang(i)) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI)
    const lit = x.T > t0 ? c01(1 - da / 0.8) : 0
    // 节点是小厚卡（厚度、网格纹、投影都跟公共参数），经过时主色亮
    slab(x, chain(root, mT(p[0], p[1] - bh * 0.55, p[2]), mS(Math.max(0.01, k))), bw, bh, (g, w, h) => {
      if (lit > 0.01) {
        g.fillStyle = rgba(pal.acc, 0.3 * lit)
        g.fillRect(0, 0, w, h)
      }
      txt(g, String(i + 1), h * 0.4, h / 2, { size: h * 0.34, weight: 800, fam: 'num', color: pal.mute })
      txt(g, s, w * 0.56, h / 2, { size: h * 0.42, weight: 900, color: pal.ink, align: 'center', maxW: w * 0.72 })
    }, { layer: 3, d: x.thick + bh * 0.1, glow: x.n('glow', 0.7) + lit * 0.8 })
  })
  if (x.T > t0) orb(x, root, at(a), Math.min(fw, fh) * 0.025, '#FFFFFF', { layer: 2, glow: 1, noFit: true })
  const kC = x.k(tLand, 0.45, E.outBack)
  if (kC > 0.01) {
    const c = mApply(mRing, [0, 0, 0])
    const cw = Math.min(fw * 0.5, R0 * 1.2)
    const ch = Math.min(fh * 0.15, cw * 0.3)
    slab(x, chain(root, mT(c[0], c[1] - ch * 0.3, c[2] - fh * 0.05), mS(kC)), cw, ch, (g, w, h) => {
      acc2Bar(x, g, w, h)
      txt(g, x.s('title', '先想再答'), w / 2, h / 2, { size: h * 0.5, weight: 900, color: pal.ink, align: 'center', maxW: w * 0.9 })
    }, { layer: 4, rim: pal.acc2 })
  }
}

// ── prompt-card 提示词卡 ─────────────────────────────────────────────

function promptCard(x: Tx): void {
  const { fw, fh, pal, root } = x
  const speed = clamp(x.n('typeSpeed', 8), 2, 30)
  const text = x.s('text', '实时语音对话')
  const t0 = 0.7
  const nShown = Math.floor(Math.max(0, x.T - t0) * speed)
  const chars = Array.from(text)
  const tDone = t0 + chars.length / speed
  const kEnter = x.k(tDone + 0.15, 0.25)
  const press = kEnter > 0 && kEnter < 1 ? Math.sin(kEnter * Math.PI) : 0
  const bounce = x.k(tDone + 0.3, 0.5, E.outElastic)
  const s = 1 + 0.03 * Math.sin(bounce * Math.PI)
  const m: Mat = chain(root, mS(s))
  const pad = Math.min(fw, fh) * 0.08
  const inH = Math.min(fh * 0.24, fw * 0.14)
  const inY = fh * 0.08
  const enterW = inH * 1.6
  slab(x, m, fw, fh, (g, w, h) => {
    acc2Bar(x, g, w, h)
    headText(x, g, w, h, x.s('title', 'GPT-4o'), { sub: x.s('sub', '2024 年 5 月'), logo: true, size: Math.min(h * 0.13, w * 0.075) })
    const iy = h / 2 + inY - inH / 2
    g.fillStyle = pal.chip
    g.fillRect(pad, iy, w - pad * 2 - enterW - pad * 0.3, inH)
    g.strokeStyle = rgba(pal.acc, 0.7)
    g.lineWidth = Math.max(1.5, h * 0.005)
    g.strokeRect(pad, iy, w - pad * 2 - enterW - pad * 0.3, inH)
    txt(g, '>', pad + inH * 0.3, iy + inH / 2, { size: inH * 0.42, weight: 800, fam: 'mono', color: pal.accInk })
    const tw = txt(g, chars.slice(0, nShown).join(''), pad + inH * 0.75, iy + inH / 2, { size: inH * 0.42, weight: 800, color: pal.ink, maxW: w - pad * 2 - enterW - inH * 1.2 })
    if (x.b('cursor', true) && (x.T < tDone || Math.sin(x.t * 7) > 0)) {
      g.fillStyle = pal.acc
      g.fillRect(pad + inH * 0.8 + tw, iy + inH * 0.25, inH * 0.08, inH * 0.5)
    }
  })
  const face = mixColor(pal.acc, '#000000', 0.45)
  tile(x, m, fw / 2 - pad - enterW / 2, inY, -x.thick * 0.5 - inH * 0.25 + press * inH * 0.2, enterW, inH, inH * 0.5, {
    col: pal.acc, face, layer: 2, glow: Math.max(press, kEnter >= 1 ? 0.5 : 0),
    paint: (g, w, h) => txt(g, x.s('enterLabel', '发送'), w / 2, h / 2, { size: h * 0.4, weight: 900, color: '#FFFFFF', align: 'center', maxW: w * 0.86, bg: face })
  })
}

const AI_CHAT_SFX = [{ at: 0.05, sfx: 'whoosh-soft', gain: -14 }]

export const AI_CARDS: TfCard[] = [
  {
    id: 'neural-net', cn: '3D 神经网络传播', cat: 'tf-ai', family: 'tech', sec: 6, still: 2.6, aspect: [0.8, 2.2], alpha: true, fit: 'any',
    tags: ['神经网络', '深度学习', 'AlexNet', '训练', '识别', '层', '节点', '信号'],
    note: '口播说到「神经网络 / 深度学习 / 一层层传下去」时用：几层发光节点排在透视空间里，信号光点从输入层一层层传到输出层，输出节点亮起出标签。',
    uses: ['dof'], defaults: { yaw: 18, pitch: 8 }, layout: 'pip-circle',
    params: [
      T('title', '标题', 'AlexNet · 2012'),
      T('sub', '副标题', '两块 GTX 580 训练'),
      T('outLabel', '输出标签', '认出图片里是什么'),
      R('layers', '层数', 'look', 3, 8, 1, 5),
      R('nodes', '每层节点数', 'look', 2, 8, 1, 5),
      R('pulseSpeed', '信号传播速度（层 / 秒）', 'anim', 0.5, 8, 0.1, 2.5),
      R('depth', '层间纵深', 'look', 0, 1, 0.05, 0.5)
    ],
    sounds: [...AI_CHAT_SFX, { at: 0.6, sfx: 'data', gain: -16 }, { at: 2.25, sfx: 'sci-powerup', gain: -12 }],
    draw: neuralNet
  },
  {
    id: 'token-stream', cn: '文字切 token 流进模型', cat: 'tf-ai', family: 'tech', sec: 6, still: 3.2, aspect: [0.7, 2.4], alpha: true, fit: 'wide',
    tags: ['token', '分词', '生成', '一个字一个字', '大模型', '输入', '输出', '预测'],
    note: '口播说到「模型一个字一个字生成 / 文字切成 token」时用：一句话的字块切开，一个个沿弧线飞进模型方块，模型亮一下，再吐出答案的字。',
    defaults: { yaw: 12, pitch: 8 }, layout: 'split-book',
    params: [
      T('title', '标题', '一个字一个字生成'),
      T('text', '输入的话', '今天天气怎么样'),
      T('out', '吐出的答案', '晴'),
      T('modelName', '模型方块上的字', '大模型'),
      R('flySec', '每个 token 飞行用时', 'anim', 0.15, 1.5, 0.05, 0.5, '秒'),
      R('arc', '飞行弧线高度', 'look', 0, 1, 0.05, 0.5),
      Sel('chunk', '怎么切', 'look', 'char', [['char', '按字'], ['word', '按词（空格或两字一组）']])
    ],
    sounds: [...AI_CHAT_SFX, { at: 0.7, sfx: 'tick', gain: -12 }, { at: 1.2, sfx: 'data-transfer', gain: -16 }, { at: 2.9, sfx: 'ding', gain: -12 }],
    draw: tokenStream
  },
  {
    id: 'param-count', cn: '参数量体积球', cat: 'tf-ai', family: 'tech', sec: 6, still: 2.6, aspect: [0.9, 2.4], alpha: true, fit: 'wide',
    tags: ['参数量', '参数', '模型大小', '亿', '万亿', '规模', '变大', 'GPT-3'],
    note: '口播比较几个模型的参数量（几亿 → 几千亿）时用：体积按参数量缩放的发光球依次胀大，下面数字滚动，最大的那颗落地回弹。',
    defaults: { yaw: 10, pitch: 8 }, layout: 'split-third',
    params: [
      T('title', '标题', '参数量'),
      T('items', '每个球（名字,参数量｜…）', 'GPT-1,117000000|GPT-2,1500000000|GPT-3,175000000000'),
      T('unit', '单位（右上角）', '个参数'),
      Sel('scaleMode', '球大小按', 'look', 'volume', [['volume', '体积（差距看着小）'], ['diameter', '直径（差距看着大）']]),
      R('growSec', '每个球胀大用时', 'anim', 0.2, 2.5, 0.05, 0.8, '秒'),
      R('gap', '球之间的间距', 'look', 0, 1, 0.05, 0.3)
    ],
    sounds: [...AI_CHAT_SFX, { at: 0.45, sfx: 'electric-charge', gain: -16 }, { at: 1.7, sfx: 'electric-charge', gain: -14 }, { at: 2.45, sfx: 'thud', gain: -10 }],
    draw: paramCount
  },
  {
    id: 'training-curve', cn: '训练损失曲线', cat: 'tf-ai', family: 'tech', sec: 6, still: 2.2, aspect: [0.9, 2.2], alpha: true, fit: 'wide',
    tags: ['训练', '误差', '损失', '曲线', '越来越准', '规模定律', '预训练', '收敛'],
    note: '口播说到「训练得越多错得越少 / 规模越大越好」时用：坐标板翻起，误差曲线从高往低画下来，光点沿线跑，末端停在下限附近。',
    defaults: { yaw: 12, pitch: 8 }, layout: 'overlay-side',
    params: [
      T('title', '标题', '越大越好'),
      T('sub', '副标题', '模型、数据、算力一起涨'),
      T('xLabel', '横轴名', '算力'),
      T('yLabel', '纵轴名', '误差'),
      R('drawSec', '画线用时', 'anim', 0.3, 4, 0.05, 1.4, '秒'),
      R('noise', '曲线抖动', 'look', 0, 1, 0.05, 0.35),
      R('floor', '收敛值（虚线高度）', 'look', 0, 0.6, 0.02, 0.15),
      R('bandDepth', '曲线带厚度', 'look', 0, 1, 0.05, 0.5),
      B('runner', '画完后沿线跑的光点', 'anim', true)
    ],
    sounds: [...AI_CHAT_SFX, { at: 0.5, sfx: 'scroll', gain: -16 }, { at: 1.95, sfx: 'reveal', gain: -12 }],
    draw: trainingCurve
  },
  {
    id: 'chat-window', cn: '倾斜聊天窗口打字', cat: 'tf-ai', family: 'tech', sec: 6, still: 2.6, aspect: [0.55, 1.3], alpha: true, fit: 'tall',
    tags: ['聊天', 'ChatGPT', '对话', '提问', '回答', '聊天机器人', '打字', '发布'],
    note: '口播说到「和 AI 聊天 / ChatGPT 上线」时用：倾斜的聊天窗口里，用户气泡弹出，AI 的回答逐字打出来，光标闪。',
    uses: ['logo'], defaults: { yaw: 18, pitch: 6, logo: 'openai' }, layout: 'pip-phone',
    params: [
      T('title', '窗口标题', 'ChatGPT'),
      T('date', '日期（右上角）', '2022-11-30'),
      T('q', '用户的问题', '你好，你能做什么？'),
      T('a', 'AI 的回答', '我可以回答问题、写文章、写代码'),
      T('placeholder', '输入框里的提示字', '有问题，尽管问'),
      R('typeSpeed', '打字速度（字 / 秒）', 'anim', 2, 40, 1, 12),
      R('bubbleR', '气泡圆角', 'look', 0, 1, 0.05, 0.5),
      R('tiltMore', '窗口额外倾角', 'look', -30, 30, 1, 8, '°'),
      B('cursor', '打字光标', 'look', true)
    ],
    sounds: [...AI_CHAT_SFX, { at: 0.5, sfx: 'reveal', gain: -14 }, { at: 1.0, sfx: 'data', gain: -18 }],
    draw: chatWindow
  },
  {
    id: 'model-family', cn: '模型家族树', cat: 'tf-ai', family: 'tech', sec: 6, still: 3.1, aspect: [1, 2.6], alpha: true, fit: 'wide',
    tags: ['模型', '家族', '版本', '一代', '迭代', 'GPT', '发布', '系列'],
    note: '口播按年份列一串模型 / 产品版本时用：横梁伸出，模型牌按年份一块块立起来，连线串起，最新一代（或指定的一块）放大发光。',
    uses: ['logo'], defaults: { yaw: 12, pitch: 8, logo: 'openai' }, layout: 'overlay-side',
    params: [
      T('title', '标题', 'GPT 家族'),
      T('items', '每一块牌（年份,名字｜…）', '2018,GPT-1|2019,GPT-2|2020,GPT-3|2023,GPT-4|2025,GPT-5|2026,GPT-6'),
      R('spacing', '占多宽', 'look', 0.5, 1, 0.02, 0.9),
      R('riseSec', '每块牌立起用时', 'anim', 0.1, 1.5, 0.05, 0.4, '秒'),
      R('highlight', '高亮第几块（0 = 最后一块）', 'look', 0, 8, 1, 0)
    ],
    sounds: [...AI_CHAT_SFX, { at: 0.6, sfx: 'tick', gain: -14 }, { at: 1.4, sfx: 'tick', gain: -14 }, { at: 2.95, sfx: 'sci-powerup', gain: -12 }],
    draw: modelFamily
  },
  {
    id: 'gpu-cluster', cn: '训练集群方阵', cat: 'tf-ai', family: 'tech', sec: 6, still: 2.2, aspect: [0.8, 2.4], alpha: true, fit: 'wide',
    tags: ['集群', '数据中心', '超级计算机', 'GPU', '星际之门', '算力', '机房', '投资'],
    note: '口播说到「成千上万颗 GPU 连成一台机器 / 建数据中心」时用：透视地面上一片机柜方阵从中间往外升起，顶灯波浪亮，上方立起大数字。',
    defaults: { yaw: 8, pitch: 6 }, layout: 'host-cube',
    params: [
      T('title', '标题', '星际之门'),
      T('value', '大数字', '5000 亿美元'),
      T('sub', '大数字下的字', '四年投入'),
      R('cols', '机柜列数', 'look', 4, 24, 1, 12),
      R('rows', '机柜排数', 'look', 2, 12, 1, 6),
      R('waveSpeed', '顶灯波浪速度', 'anim', 0, 6, 0.1, 1.5),
      R('camHeight', '俯视高度', 'look', 10, 70, 1, 32, '°'),
      R('riseSec', '方阵升起用时', 'anim', 0.3, 4, 0.05, 1.2, '秒')
    ],
    sounds: [...AI_CHAT_SFX, { at: 0.4, sfx: 'riser', gain: -16 }, { at: 1.6, sfx: 'cash', gain: -12 }],
    draw: gpuCluster
  },
  {
    id: 'inference-flow', cn: '推理请求流程', cat: 'tf-ai', family: 'tech', sec: 6, still: 2.3, aspect: [0.6, 2.6], alpha: true, fit: 'wide',
    tags: ['推理', '流程', '步骤', '请求', '读权重', '缓存', '回答', '经过'],
    note: '口播讲「一次请求要经过哪几步」时用：几个节点盒排成一列，请求光点从第一个跑到最后一个，经过的盒子依次亮，最后一个弹出。',
    defaults: { yaw: 12, pitch: 8 }, layout: 'pip-strip',
    params: [
      T('title', '标题', '一次回答要经过哪些'),
      T('steps', '每一步（逗号隔开）', '提问,读权重,读缓存,生成'),
      R('hopSec', '光点走一段用时', 'anim', 0.1, 2, 0.05, 0.45, '秒'),
      B('loop', '落点后光点继续循环', 'anim', true)
    ],
    sounds: [...AI_CHAT_SFX, { at: 0.6, sfx: 'data-transfer', gain: -16 }, { at: 1.95, sfx: 'ding', gain: -12 }],
    draw: inferenceFlow
  },
  {
    id: 'context-window', cn: '上下文长度刻度', cat: 'tf-ai', family: 'tech', sec: 6, still: 2.1, aspect: [1.2, 3], alpha: true, fit: 'wide',
    tags: ['上下文', '长度', 'token', '记住', '窗口', '容量', '多长', '刻度'],
    note: '口播说到「模型一次能记住多长 / 上下文长度」时用：长刻度尺伸出，发光区间从左往右扩到那个长度，数字牌跟着滚动定格。',
    defaults: { yaw: 10, pitch: 10 }, layout: 'overlay-top',
    params: [
      T('title', '标题', '上下文长度'),
      R('value', '选中的长度', 'text', 0, 2000000, 1, 4096),
      R('max', '刻度上限', 'text', 1, 2000000, 1, 8192),
      T('unit', '单位', 'token'),
      R('growSec', '区间扩大用时', 'anim', 0.2, 4, 0.05, 1.2, '秒'),
      R('ticks', '大刻度数', 'look', 2, 16, 1, 8)
    ],
    sounds: [...AI_CHAT_SFX, { at: 0.6, sfx: 'scroll', gain: -14 }, { at: 1.8, sfx: 'ding', gain: -12 }],
    draw: contextWindow
  },
  {
    id: 'users-growth', cn: '用户增长曲线', cat: 'tf-ai', family: 'tech', sec: 6, still: 2.4, aspect: [0.9, 2.2], alpha: true, fit: 'wide',
    tags: ['用户', '增长', '月活', '周活', '亿', '暴涨', '最快', '曲线'],
    note: '口播说到「用户数涨得多快」时用：坐标板上一条陡峭上冲的曲线，终点立起大数字牌，数字滚到最新值。涨的颜色跟「涨跌配色」走。',
    uses: ['updown'], defaults: { yaw: 12, pitch: 8 }, layout: 'host-floor',
    params: [
      T('title', '标题', 'ChatGPT 用户'),
      T('items', '数据点（年-月,数值｜…）', '2022-11,0|2023-01,1|2025-10,8|2026-09,12'),
      T('unit', '单位', '亿'),
      R('drawSec', '画线用时', 'anim', 0.3, 4, 0.05, 1.2, '秒'),
      B('area', '曲线下填色', 'look', true),
      B('dots', '数据点小球', 'look', true)
    ],
    sounds: [...AI_CHAT_SFX, { at: 0.5, sfx: 'riser', gain: -16 }, { at: 1.75, sfx: 'cash', gain: -12 }],
    draw: usersGrowth
  },
  {
    id: 'agent-loop', cn: '智能体循环', cat: 'tf-ai', family: 'tech', sec: 6, still: 2.3, aspect: [0.8, 1.8], alpha: true, fit: 'any',
    tags: ['智能体', '循环', '推理', '思考', '检查', '先想再答', 'Agent', '步骤'],
    note: '口播说到「先想再答 / 智能体一圈圈地想、做、检查」时用：几个节点排成一个倾斜的环，光点绕环跑，跑完中间亮出标题。',
    defaults: { yaw: 8, pitch: 6 }, layout: 'overlay-top',
    params: [
      T('title', '中间的标题', '先想再答'),
      T('steps', '环上的步骤（逗号隔开）', '理解问题,思考,检查,回答'),
      R('loops', '跑几圈后出标题', 'anim', 1, 4, 1, 1),
      R('lapSec', '跑一圈用时', 'anim', 0.3, 4, 0.05, 1.2, '秒'),
      R('ringTilt', '环的倾角', 'look', 0, 80, 1, 45, '°')
    ],
    sounds: [...AI_CHAT_SFX, { at: 0.8, sfx: 'data', gain: -16 }, { at: 2.0, sfx: 'reveal', gain: -12 }],
    draw: agentLoop
  },
  {
    id: 'prompt-card', cn: '提示词卡', cat: 'tf-ai', family: 'tech', sec: 6, still: 2.3, aspect: [1, 2.4], alpha: true, fit: 'any',
    tags: ['提示词', 'prompt', '输入', '指令', '发布', '新功能', '语音', '多模态'],
    note: '口播说到「新模型 / 新功能能做什么」或「给 AI 下一句指令」时用：卡片翻正，输入框里逐字打出提示词，发送键按下，卡片轻轻一弹。',
    uses: ['logo'], defaults: { yaw: 14, pitch: 8, appear: 'flip', logo: 'openai' }, layout: 'hologram',
    params: [
      T('title', '标题', 'GPT-4o'),
      T('sub', '副标题', '2024 年 5 月'),
      T('text', '输入框里的提示词', '实时语音对话'),
      T('enterLabel', '发送键上的字', '发送'),
      R('typeSpeed', '打字速度（字 / 秒）', 'anim', 2, 30, 1, 8),
      B('cursor', '打字光标', 'look', true)
    ],
    sounds: [...AI_CHAT_SFX, { at: 0.7, sfx: 'data', gain: -18 }, { at: 1.6, sfx: 'tick', gain: -10 }, { at: 1.85, sfx: 'ding', gain: -12 }],
    draw: promptCard
  }
]
