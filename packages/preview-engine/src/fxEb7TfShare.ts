/**
 * 风格18「3D 科技金融卡」· 份额与竞争（tf-share）12 张（FEAT-008）。
 * 卡片定义照 fxEb7TfKit.ts 的 TfCard（cat / family / sec / still / fit / tags / note / params / uses / sounds / draw），这个数组已经在 fxEb7Tf.ts 的 CARDS 里并进去了。
 */
import { E, clamp, lerp, mixColor, rgba } from './motionLib/kit'
import { B, C, R, Sel, T } from './fxWgKit'
import { TF_LOGOS } from './fxEb7TfLogo'
import { c01, chain, fmtNum, mRotAt, mRx, mRy, mRz, mS, mT, numOf, rollNum, slab, txt, type Mat, type TfCard, type Tx, type V3 } from './fxEb7TfKit'
import { bcx, bcy, bh, block, board, bw, decOf, logoFor, neutral, pieScene, plateCol, sliceCol, solid, sphere, splitArea, tagBox, tx, ty, type LBox } from './fxEb7TfFinX'

const pctTxt = (v: number): string => (Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1))
const parts = (s: string): string[] => String(s ?? '').split(/[,，|]/).map((p) => p.trim()).filter(Boolean)
const logoOk = (id: string): string => (id && TF_LOGOS[id] ? id : '')

// ── share-pie 市场份额立体饼 ────────────────────────────────────────

function sharePie(x: Tx): void {
  const { pal, fh } = x
  const items = x
    .list('items', '')
    .slice(0, 8)
    .map((f) => ({ name: f[0] ?? '', v: Math.max(0, numOf(f[1], 0)) }))
    .filter((it) => it.v > 0)
  if (!items.length) return
  const unit = x.s('unit', '%')
  const focus = Math.round(clamp(x.n('focus', 1), 0, 8)) - 1
  const tilt = clamp(x.n('tilt', 48), 15, 85)
  const t0 = 0.3
  const kSpin = x.k(t0, 0.9, E.out3)
  const tRise = t0 + 0.6
  const tF = tRise + items.length * 0.15 + 0.3
  const kF = focus >= 0 && focus < items.length ? x.k(tF, 0.5, E.outBack) : 0
  const total = items.reduce((s, it) => s + it.v, 0) || 1
  const fi = focus >= 0 && focus < items.length ? items[focus] : items[0]
  let info: LBox | null = null
  const top = board(x, x.s('title', 'AI 加速芯片份额'), {
    logo: true,
    paint: (g) => {
      if (!info) return
      const b = info
      const base = Math.min(bh(b) * 0.2, bw(b) * 0.2)
      const cy = ty(x, bcy(b))
      txt(g, `${pctTxt(((fi.v / total) * 100) * x.k(tF - 0.2, 0.8, E.out2))}${unit}`, tx(x, b.x0), cy - base * 0.6, { size: base * 1.9, weight: 900, fam: 'num', color: pal.accInk, maxW: bw(b) })
      txt(g, fi.name, tx(x, b.x0), cy + base * 0.75, { size: base * 0.7, weight: 800, color: pal.ink, maxW: bw(b) })
      txt(g, x.s('sub', ''), tx(x, b.x0), cy + base * 1.55, { size: base * 0.46, weight: 500, color: pal.sub, maxW: bw(b) })
    }
  })
  const A = splitArea(x, top, 0.42)
  info = A.info
  const S = A.scene
  const sn = Math.sin((tilt * Math.PI) / 180)
  const r = Math.min(bw(S) * 0.42, (bh(S) * 0.9) / (2 * sn + 0.6))
  pieScene(x, bcx(S), bcy(S) + r * 0.15, -fh * 0.1, r, items, {
    tilt: lerp(8, tilt, kSpin),
    rot: x.n('startAngle', -90),
    spin: lerp(-150, 0, kSpin),
    focus,
    kF,
    explode: clamp(x.n('explode', 0.14), 0, 0.5),
    lift: 1.2,
    drop: () => 1,
    hK: (i) => 0.08 + 0.92 * x.k(tRise + i * 0.15, 0.45, E.outBack),
    unit,
    labels: true
  })
}

// ── share-stack 份额堆叠条 ──────────────────────────────────────────

function shareStack(x: Tx): void {
  const { sc, pal, root, fw, fh } = x
  const items = x
    .list('items', '')
    .slice(0, 8)
    .map((f) => ({ name: f[0] ?? '', logo: logoOk(f[1] ?? '') || logoFor(f[0] ?? ''), v: Math.max(0, numOf(f[2], 0)) }))
    .filter((it) => it.v > 0)
  if (!items.length) return
  const unit = x.s('unit', '%')
  const pushSec = clamp(x.n('pushSec', 0.35), 0.05, 2)
  const barK = clamp(x.n('barH', 0.34), 0.12, 0.7)
  const gapK = clamp(x.n('gap', 0.012), 0, 0.06)
  const total = items.reduce((s, it) => s + it.v, 0) || 1
  const t0 = 0.3
  const pad = Math.min(fw, fh) * 0.07
  let barY = 0
  let barTop = 0
  const L = fw - pad * 2
  const x0 = -fw / 2 + pad
  const top = board(x, x.s('title', 'DRAM 营收份额'), {
    unit: `单位：${unit}`,
    paint: (g) => {
      // 刻度尺
      const yy = ty(x, barY + (barY - barTop) + fh * 0.04)
      g.strokeStyle = pal.mute
      g.lineWidth = Math.max(1, fh * 0.004)
      g.beginPath()
      g.moveTo(tx(x, x0), yy)
      g.lineTo(tx(x, x0 + L), yy)
      g.stroke()
      for (let i = 0; i <= 4; i += 1) {
        const xx = tx(x, x0 + (L * i) / 4)
        g.beginPath()
        g.moveTo(xx, yy)
        g.lineTo(xx, yy + fh * 0.03)
        g.stroke()
        txt(g, `${i * 25}`, xx, yy + fh * 0.07, { size: fh * 0.045, weight: 600, fam: 'num', color: pal.mute, align: i === 0 ? 'left' : i === 4 ? 'right' : 'center' })
      }
    }
  })
  const room = fh / 2 - pad - top
  const barH = room * barK
  barY = top + room * 0.42
  barTop = barY - barH / 2
  const d = barH * 0.7
  const z = -d / 2 - fh * 0.02
  const gap = L * gapK
  let acc0 = 0
  items.forEach((it, i) => {
    const w = (L * it.v) / total
    const k = x.k(t0 + i * pushSec, pushSec * 1.3, E.out3)
    const left = x0 + (L * acc0) / total
    acc0 += it.v
    if (k <= 0.001) return
    const ww = Math.max(1, (w - gap) * k)
    const col = sliceCol(x, i)
    const lead = i === 0
    block(x, root, left + ww / 2, barY, z, ww, barH, d, col, {
      front: (g, fw2, fh2) => {
        if (fw2 < fh2 * 0.5) return
        const pctS = `${pctTxt((it.v / total) * 100 * k)}`
        if (it.logo && fw2 > fh2 * 1.5) {
          x.logo(g, fw2 / 2, fh2 * 0.32, fh2 * 0.26, { id: it.logo, align: 'center', mono: '#FFFFFF', maxW: fw2 * 0.8 })
          txt(g, pctS, fw2 / 2, fh2 * 0.7, { size: fh2 * 0.3, weight: 900, fam: 'num', color: '#FFFFFF', align: 'center', maxW: fw2 * 0.9, bg: col })
        } else txt(g, pctS, fw2 / 2, fh2 / 2, { size: fh2 * 0.32, weight: 900, fam: 'num', color: '#FFFFFF', align: 'center', maxW: fw2 * 0.9, bg: col })
      },
      glow: lead ? 0.5 * x.k(t0 + items.length * pushSec, 0.4) : 0,
      layer: 2
    })
    // 段上面的名字
    const size = Math.max(fh * 0.045, Math.min(barH * 0.22, fw * 0.03))
    if (k > 0.6 && it.name) {
      sc.quad(root, left, barTop - size * 1.9, z - d / 2, Math.max(w - gap, size * 2), size * 1.6, {
        layer: 3,
        flat: true,
        alpha: c01((k - 0.6) / 0.4),
        tex: (g, w2, h2) => txt(g, it.name, w2 / 2, h2 / 2, { size, weight: 700, color: pal.ink, align: 'center', maxW: w2 * 0.98, bg: pal.solid })
      })
    }
  })
}

// ── moat-castle 护城河城墙层 ────────────────────────────────────────

function moatCastle(x: Tx): void {
  const { sc, pal, root, fh } = x
  const layers = parts(x.s('layers', '')).slice(0, 5)
  const L = Math.max(1, layers.length)
  const riseSec = clamp(x.n('riseSec', 0.5), 0.1, 2)
  const water = x.b('water', true)
  const wcol = x.s('waterColor', '#1E6FD9') || '#1E6FD9'
  const tilt = clamp(x.n('tilt', 34), 15, 75)
  const t0 = 0.35
  let info: LBox | null = null
  const top = board(x, x.s('title', '英伟达的护城河'), {
    sub: x.s('sub', ''),
    logo: true,
    paint: (g) => {
      if (!info) return
      const b = info
      const rowH = Math.min(bh(b) / Math.max(3, L), fh * 0.16)
      const y0 = ty(x, bcy(b)) - (rowH * L) / 2
      layers.forEach((s, i) => {
        const k = x.k(t0 + i * riseSec * 0.8 + riseSec * 0.5, 0.35)
        const yy = y0 + rowH * (i + 0.5)
        g.globalAlpha = 0.3 + 0.7 * k
        g.fillStyle = mixColor(sliceCol(x, i), pal.dark ? '#1A2740' : '#9AA6B6', 0.2)
        g.fillRect(tx(x, b.x0), yy - rowH * 0.3, rowH * 0.18, rowH * 0.6)
        txt(g, `${i + 1}`, tx(x, b.x0) + rowH * 0.45, yy, { size: rowH * 0.36, weight: 900, fam: 'num', color: pal.accInk })
        txt(g, s, tx(x, b.x0) + rowH * 0.85, yy, { size: rowH * 0.4, weight: 800, color: pal.ink, maxW: bw(b) - rowH })
        g.globalAlpha = 1
      })
    }
  })
  const A = splitArea(x, top, 0.42)
  info = A.info
  const S = A.scene
  const sn = Math.sin((tilt * Math.PI) / 180)
  const Rout = Math.min(bw(S) * 0.46, (bh(S) * 0.92) / (2 * sn + 0.55))
  const core = Rout * 0.26
  const gapR = (Rout - core * 1.15) / L
  const wallH = Rout * 0.2
  const cz = -(Rout * Math.cos((tilt * Math.PI) / 180) + Rout * 0.12)
  const toM: Mat = chain(mT(bcx(S), bcy(S) + Rout * 0.25, cz), mRx(-tilt))
  const M: Mat = chain(root, toM)
  // 地面圆台
  sc.cyl(M, 0, Rout * 0.03, 0, Rout * 1.08, Rout * 0.06, { fill: plateCol(x, 0.8), top: { fill: plateCol(x, 0.3) }, layer: 1 }, { n: 40 })
  if (water) {
    const sh = 0.5 + 0.5 * Math.sin(x.T * 2.4)
    sc.cyl(M, 0, -Rout * 0.005, 0, core * 1.15 + gapR * 0.55, Rout * 0.01, { fill: wcol, top: { fill: mixColor(wcol, '#FFFFFF', 0.12 + 0.18 * sh), glow: wcol, glowA: 0.3 * sh, glowBlur: 14 * x.U }, layer: 1, alpha: 0.9 }, { n: 36 })
  }
  // 城墙：每圈一段段的砖块，立在地上升起来（垛口一高一低）
  for (let i = 0; i < L; i += 1) {
    const k = x.k(t0 + i * riseSec * 0.8, riseSec, E.outBack)
    if (k <= 0.001) continue
    const r = core * 1.15 + gapR * (i + 0.8)
    const n = 10 + i * 4
    const col = mixColor(sliceCol(x, i), pal.dark ? '#1A2740' : '#9AA6B6', 0.35)
    for (let j = 0; j < n; j += 1) {
      const a = (j / n) * Math.PI * 2
      const segW = ((Math.PI * 2 * r) / n) * 0.9
      const h = wallH * (0.8 + (j % 2) * 0.25) * k
      const mSeg: Mat = chain(M, mT(Math.cos(a) * r, -h / 2, Math.sin(a) * r), mRy((a * 180) / Math.PI + 90))
      sc.box(mSeg, 0, 0, 0, segW, h, gapR * 0.22, { fill: col, top: { fill: mixColor(col, '#FFFFFF', 0.25) }, layer: 2 })
    }
  }
  // 中间城堡：主楼 + 四个角楼，正面贴 logo
  const kC = x.k(t0 - 0.1, 0.5, E.outBack)
  const ch = core * 1.1 * kC
  if (kC > 0.001) {
    sc.box(M, 0, -ch / 2, 0, core * 1.2, ch, core * 1.2, {
      fill: pal.dark ? '#22324C' : '#D5DBE4',
      top: { fill: pal.acc },
      front: solid(pal.dark ? '#16233A' : '#FFFFFF', (g, w, h) => {
        if (!x.logo(g, w / 2, h * 0.45, h * 0.32, { align: 'center', maxW: w * 0.84 })) txt(g, '♜', w / 2, h * 0.45, { size: h * 0.5, color: pal.accInk, align: 'center' })
      }),
      layer: 3
    })
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) sc.cyl(M, dx * core * 0.6, -ch * 0.62, dz * core * 0.6, core * 0.17, ch * 1.24, { fill: mixColor(pal.acc, '#000000', 0.25), top: { fill: pal.acc }, layer: 3 }, { n: 12 })
  }
}

// ── supply-chain 供应链链路 ─────────────────────────────────────────

function supplyChain(x: Tx): void {
  const { sc, pal, root, fw, fh } = x
  const nodes = x
    .list('nodes', '')
    .slice(0, 7)
    .map((f) => ({ name: f[0] ?? '', logo: logoOk(f[1] ?? '') || logoFor(f[0] ?? '') }))
    .filter((it) => it.name || it.logo)
  if (!nodes.length) return
  const N = nodes.length
  const chainSec = clamp(x.n('chainSec', 1.6), 0.3, 5)
  const style = x.s('linkStyle', 'chain')
  const depth = clamp(x.n('depthK', 0.5), 0, 1.2)
  const t0 = 0.3
  const top = board(x, x.s('title', '它也离不开别人'), {})
  const pad = Math.min(fw, fh) * 0.07
  const S: LBox = { x0: -fw / 2 + pad, y0: top, x1: fw / 2 - pad, y1: fh / 2 - pad }
  const slot = bw(S) / N
  const nw = Math.min(slot * 0.88, bh(S) * 0.62)
  const nh = nw * 0.7
  const pos = (i: number): V3 => {
    const u = N > 1 ? i / (N - 1) : 0.5
    return [S.x0 + slot * (i + 0.5), lerp(S.y0 + nh * 0.6, S.y1 - nh * 0.6, u * 0.65 + 0.15) , lerp(nw * 1.2, -nw * 1.2, u) * depth - fh * 0.08]
  }
  const per = chainSec / Math.max(1, N)
  for (let i = 0; i < N; i += 1) {
    const it = nodes[i]
    const p = pos(i)
    const kOn = x.k(t0 + per * i, 0.35, E.outBack)
    const last = i === N - 1
    const kL = last ? x.k(t0 + chainSec + 0.1, 0.5) : 0
    const face = pal.dark ? '#101C30' : '#FFFFFF'
    const m: Mat = chain(root, mT(p[0], p[1], p[2]), mS(0.6 + 0.4 * kOn + 0.12 * kL))
    sc.box(m, 0, 0, 0, nw, nh, nw * 0.5, {
      fill: mixColor(last ? pal.acc : pal.acc2, '#000000', 0.45),
      top: { fill: mixColor(last ? pal.acc : pal.acc2, '#FFFFFF', 0.1 * kOn) },
      front: solid(face, (g, w, h) => {
        g.strokeStyle = last ? pal.acc : rgba(pal.acc2, 0.4 + 0.6 * kOn)
        g.lineWidth = Math.max(1, h * 0.04)
        g.strokeRect(h * 0.04, h * 0.04, w - h * 0.08, h - h * 0.08)
        const lw = it.logo ? x.logo(g, w / 2, h * 0.38, h * 0.3, { id: it.logo, align: 'center', maxW: w * 0.8, alpha: 0.4 + 0.6 * kOn }) : 0
        txt(g, it.name, w / 2, lw > 0 ? h * 0.76 : h / 2, { size: h * (lw > 0 ? 0.24 : 0.28), weight: 800, color: pal.ink, align: 'center', maxW: w * 0.9, bg: face })
      }, { glow: last ? pal.acc : undefined, glowA: kL, glowBlur: 22 * x.U }),
      layer: 2
    })
    if (i === N - 1) continue
    // 链路：到下一个节点
    const q = pos(i + 1)
    const kc = x.k(t0 + per * (i + 0.5), per, E.io2)
    if (kc <= 0.001) continue
    const a: V3 = [p[0] + nw * 0.5, p[1], p[2]]
    const b: V3 = [q[0] - nw * 0.5, q[1], q[2]]
    if (style === 'beam') {
      sc.line(root, [a, b], pal.acc, Math.max(2, nh * 0.08), { layer: 3, k: kc, glow: 14 * x.U })
      // 光点沿着跑
      const u = (x.T * 0.8 + i * 0.3) % 1
      if (kc >= 1) sphere(x, root, [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)], nh * 0.07, pal.acc, { layer: 4, glow: 1.2, noFit: true })
    } else {
      const links = 5
      for (let j = 0; j < links; j += 1) {
        const u = (j + 0.5) / links
        if (u > kc) break
        const c3: V3 = [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)]
        const lw = (Math.hypot(b[0] - a[0], b[1] - a[1]) / links) * 1.05
        const ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI
        const mL: Mat = chain(root, mT(c3[0], c3[1], c3[2]), mRz(ang), mRx(j % 2 ? 90 : 0))
        sc.box(mL, 0, 0, 0, lw, nh * 0.16, nh * 0.16, { fill: mixColor(pal.acc, '#000000', 0.3), top: { fill: pal.acc }, edge: rgba(pal.acc, 0.6), edgeW: 1, layer: 3 })
      }
    }
  }
}

// ── price-surge 价格暴涨曲线 ────────────────────────────────────────

function priceSurge(x: Tx): void {
  const { sc, pal, root, fw, fh } = x
  const steep = clamp(x.n('steep', 3), 0.5, 8)
  const breakout = x.b('breakout', true)
  const shake = clamp(x.n('shake', 0.5), 0, 1.5)
  const growSec = clamp(x.n('growSec', 1.4), 0.3, 4)
  const value = x.s('value', '')
  const unit = x.s('unit', '%')
  const t0 = 0.3
  const kG = x.k(t0, growSec, E.io2)
  const tEnd = t0 + growSec
  const pad = Math.min(fw, fh) * 0.07
  let plot: LBox = { x0: 0, y0: 0, x1: 0, y1: 0 }
  const col = pal.up
  const top = board(x, x.s('title', 'DRAM 合约价'), {
    sub: x.s('sub', ''),
    paint: (g) => {
      g.strokeStyle = pal.line
      g.lineWidth = Math.max(1, fh * 0.004)
      for (let j = 0; j <= 4; j += 1) {
        const yy = ty(x, lerp(plot.y0, plot.y1, j / 4))
        g.beginPath()
        g.moveTo(tx(x, plot.x0), yy)
        g.lineTo(tx(x, plot.x1), yy)
        g.stroke()
      }
      g.strokeStyle = pal.acc2
      g.lineWidth = Math.max(1.5, fh * 0.006)
      g.beginPath()
      g.moveTo(tx(x, plot.x0), ty(x, plot.y0))
      g.lineTo(tx(x, plot.x0), ty(x, plot.y1))
      g.lineTo(tx(x, plot.x1), ty(x, plot.y1))
      g.stroke()
    }
  })
  plot = { x0: -fw / 2 + pad * 1.4, y0: top + pad * 0.5, x1: fw / 2 - pad * (breakout ? 3.2 : 1.2), y1: fh / 2 - pad }
  const n = 36
  const f = (u: number): number => (Math.exp(steep * u) - 1) / (Math.exp(steep) - 1)
  const ribD = fh * 0.06
  const zF = -fh * 0.05
  const pts: V3[] = []
  const show = Math.max(1, Math.round(n * kG))
  for (let i = 0; i <= show; i += 1) {
    const u = i / n
    const ex = breakout && u > 0.85 ? (u - 0.85) / 0.15 : 0
    pts.push([lerp(plot.x0, plot.x1, u) + ex * pad * 1.6, lerp(plot.y1, plot.y0, f(u)) - ex * pad * 1.8 * (breakout ? 1 : 0), zF])
  }
  // 立体丝带：前后两条线之间铺面，下面一层淡色面积
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i]
    const b = pts[i + 1]
    sc.face(root, [a, b, [b[0], b[1], b[2] + ribD], [a[0], a[1], a[2] + ribD]], [0, -1, 0], { fill: mixColor(col, '#FFFFFF', 0.15), cull: false, layer: 2 })
    sc.face(root, [a, b, [b[0], plot.y1, zF], [a[0], plot.y1, zF]], [0, 0, -1], { fill: col, alpha: 0.18, cull: false, flat: true, layer: 1 })
  }
  if (pts.length > 1) sc.line(root, pts, col, Math.max(2.5, fh * 0.012), { layer: 3, glow: 14 * x.U })
  // 箭头头
  const kH = x.k(tEnd - 0.1, 0.3, E.outBack)
  if (kH > 0.01 && pts.length > 2) {
    const a = pts[pts.length - 2]
    const b = pts[pts.length - 1]
    const ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI
    const s = fh * 0.07 * kH
    const mA: Mat = chain(root, mT(b[0], b[1], zF + ribD / 2), mRotAt(0, 0, 0, 0, 0, ang))
    const th = ribD * 0.9
    const tri: V3[] = [[s * 1.1, 0, -th / 2], [-s * 0.5, -s * 0.7, -th / 2], [-s * 0.5, s * 0.7, -th / 2]]
    sc.face(mA, tri, [0, 0, -1], { fill: col, layer: 4, glow: col, glowA: 0.8, glowBlur: 16 * x.U })
    sc.face(mA, tri.map((p) => [p[0], p[1], th / 2] as V3), [0, 0, 1], { fill: mixColor(col, '#000000', 0.3), layer: 4 })
  }
  // 涨幅数字：停住时震两下
  const kV = x.k(tEnd, 0.35, E.outBack)
  if (kV > 0.01 && value) {
    const dt = x.T - tEnd - 0.35
    const shk = dt > 0 && dt < 0.5 ? Math.sin(dt * 60) * (1 - dt / 0.5) * shake * fh * 0.025 : 0
    const size = Math.max(fh * 0.07, fw * 0.045)
    const bx = lerp(plot.x0, plot.x1, 0.32)
    const by = lerp(plot.y1, plot.y0, 0.62)
    const m: Mat = chain(root, mT(bx + shk, by, zF - fh * 0.06), mS(Math.max(0.01, kV)))
    tagBox(x, m, `▲ ${rollNum(value, x.k(tEnd, 0.6))}${unit}`, 0, 0, 0, size, mixColor(col, '#000000', 0.25), { fam: 'num', weight: 900, layer: 5, glow: 0.6 })
  }
}

// ── supply-demand 供需天平 ──────────────────────────────────────────

function supplyDemand(x: Tx): void {
  const { sc, pal, root, fw, fh } = x
  const tiltMax = clamp(x.n('tiltMax', 14), 0, 35)
  const settle = clamp(x.n('settleSec', 1.2), 0.2, 4)
  const heavyR = x.s('heavy', 'right') !== 'left'
  const gapText = x.s('gapText', '')
  const t0 = 0.3
  const tDrop = 0.35
  const tTilt = t0 + tDrop * 2 + 0.2
  const kT = x.k(tTilt, settle, E.outBack)
  const ang = (heavyR ? 1 : -1) * tiltMax * kT
  const top = board(x, x.s('title', '供不应求'), {})
  const pad = Math.min(fw, fh) * 0.07
  const S: LBox = { x0: -fw / 2 + pad, y0: top, x1: fw / 2 - pad, y1: fh / 2 - pad }
  const z = -fh * 0.12
  const px = bcx(S)
  const py = S.y0 + bh(S) * 0.34
  const Lh = bw(S) * 0.36
  const metal = pal.dark ? '#8C9BB3' : '#5E6B80'
  // 立柱和底座
  sc.box(root, px, S.y1 - bh(S) * 0.03, z, bw(S) * 0.26, bh(S) * 0.06, bw(S) * 0.12, { fill: metal, top: { fill: mixColor(metal, '#FFFFFF', 0.3) }, layer: 1 })
  sc.box(root, px, (py + S.y1) / 2, z, fh * 0.025, S.y1 - py, fh * 0.025, { fill: metal, layer: 1 })
  // 横梁
  const mB: Mat = chain(root, mRotAt(px, py, z, 0, 0, ang))
  sc.box(mB, px, py, z, Lh * 2.1, fh * 0.03, fh * 0.04, { fill: metal, top: { fill: mixColor(metal, '#FFFFFF', 0.3) }, layer: 2 })
  sphere(x, root, [px, py, z - fh * 0.03], fh * 0.03, pal.acc, { layer: 3 })
  const rad = (ang * Math.PI) / 180
  const sideTxt = [x.s('left', ''), x.s('right', '')]
  for (const sd of [-1, 1]) {
    const ex = px + sd * Lh * Math.cos(rad)
    const ey = py + sd * Lh * Math.sin(rad)
    const hang = bh(S) * 0.26
    const panY = ey + hang
    const panR = Math.min(Lh * 0.42, bh(S) * 0.28)
    sc.line(root, [[ex, ey, z], [ex - panR * 0.8, panY, z]], metal, Math.max(1, fh * 0.004), { layer: 2 })
    sc.line(root, [[ex, ey, z], [ex + panR * 0.8, panY, z]], metal, Math.max(1, fh * 0.004), { layer: 2 })
    sc.cyl(root, ex, panY, z, panR, fh * 0.02, { fill: mixColor(metal, '#000000', 0.2), top: { fill: mixColor(metal, '#FFFFFF', 0.2) }, layer: 2 }, { n: 24 })
    // 字块落到托盘上
    const i = sd < 0 ? 0 : 1
    const s = sideTxt[i]
    const k = x.k(t0 + tDrop * i, 0.45, E.outBounce)
    if (!s || k <= 0.001) continue
    const [h1, ...rest] = s.split(/\s*[·•]\s*/)
    const h2 = rest.join(' · ')
    const blkW = panR * 1.7
    const blkH = blkW * (h2 ? 0.62 : 0.4)
    const by = lerp(panY - bh(S) * 0.9, panY - fh * 0.01 - blkH / 2, k)
    const heavy = (sd > 0) === heavyR
    const col = heavy ? pal.acc : pal.acc2
    block(x, root, ex, by, z, blkW, blkH, blkW * 0.4, col, {
      front: (g, w, h) => {
        txt(g, h1, w / 2, h2 ? h * 0.33 : h / 2, { size: h * (h2 ? 0.3 : 0.42), weight: 900, color: '#0B1220', align: 'center', maxW: w * 0.9, bg: col })
        if (h2) txt(g, h2, w / 2, h * 0.72, { size: h * 0.18, weight: 700, color: '#0B1220', align: 'center', maxW: w * 0.92, bg: col })
      },
      layer: 3
    })
  }
  // 缺口标签
  const kG = x.k(tTilt + settle * 0.6, 0.35, E.outBack)
  if (gapText && kG > 0.01) {
    const size = Math.max(fh * 0.06, fw * 0.035)
    const m: Mat = chain(root, mT(px, py - size * 1.6, z - fh * 0.06), mS(Math.max(0.01, kG)))
    tagBox(x, m, gapText, 0, 0, 0, size, mixColor(pal.up, '#000000', 0.2), { layer: 5, glow: 0.5 })
  }
}

// ── cycle-wave 行业周期波浪 ─────────────────────────────────────────

function cycleWave(x: Tx): void {
  const { sc, pal, root, fw, fh } = x
  const waves = clamp(x.n('waves', 2), 0.5, 5)
  const amp = clamp(x.n('amplitude', 0.3), 0.05, 0.5)
  const ballPos = clamp(x.n('ballPos', 0.625), 0, 1)
  const rollSec = clamp(x.n('rollSec', 1.4), 0.2, 4)
  const t0 = 0.3
  const kW = x.k(t0, 0.8, E.io2)
  const tBall = t0 + 0.7
  const kB = x.k(tBall, rollSec, E.io2)
  const top = board(x, x.s('title', '存储是强周期行业'), { sub: x.s('sub', '') })
  const pad = Math.min(fw, fh) * 0.07
  const S: LBox = { x0: -fw / 2 + pad, y0: top + pad * 0.3, x1: fw / 2 - pad, y1: fh / 2 - pad }
  const cy = bcy(S) + bh(S) * 0.12
  const A = bh(S) * amp * 1.2
  const n = 64
  const D = fh * 0.16
  const zF = -fh * 0.08
  const yOf = (u: number): number => cy - Math.sin(Math.PI * 2 * waves * u) * A
  const slope = (u: number): number => Math.cos(Math.PI * 2 * waves * u)
  const show = Math.max(1, Math.round(n * kW))
  const front: V3[] = []
  for (let i = 0; i <= show; i += 1) {
    const u = i / n
    front.push([lerp(S.x0, S.x1, u), yOf(u), zF])
  }
  for (let i = 0; i < front.length - 1; i += 1) {
    const a = front[i]
    const b = front[i + 1]
    const up = slope((i + 0.5) / n) >= 0
    const col = up ? pal.up : pal.down
    sc.face(root, [[a[0], a[1], a[2] + D], [b[0], b[1], b[2] + D], b, a], [0, -1, 0], { fill: mixColor(col, pal.dark ? '#0B1220' : '#FFFFFF', 0.35), cull: false, layer: 1 })
    sc.face(root, [a, b, [b[0], b[1] + fh * 0.03, b[2]], [a[0], a[1] + fh * 0.03, a[2]]], [0, 0, -1], { fill: mixColor(col, '#000000', 0.25), cull: false, layer: 2 })
  }
  if (front.length > 1) sc.line(root, front, pal.acc, Math.max(2, fh * 0.006), { layer: 3, glow: 8 * x.U })
  // 小球沿波浪滚到当前位置
  if (x.T >= tBall) {
    const u = ballPos * kB
    const br = fh * 0.045
    const bxp = lerp(S.x0, S.x1, u)
    sphere(x, root, [bxp, yOf(u) - br, zF + D * 0.4], br, pal.acc2, { layer: 4, glow: 0.6 })
    const kL = x.k(tBall + rollSec, 0.35, E.outBack)
    const now = x.s('now', '')
    if (now && kL > 0.01) {
      const size = Math.max(fh * 0.055, fw * 0.03)
      const up = slope(ballPos) >= 0.05
      const flat = Math.abs(slope(ballPos)) < 0.05
      const col = flat ? mixColor(pal.acc, '#000000', 0.35) : mixColor(up ? pal.up : pal.down, '#000000', 0.2)
      const m: Mat = chain(root, mT(bxp, yOf(ballPos) - br * 2 - size * 1.4, zF), mS(Math.max(0.01, kL)))
      tagBox(x, m, now, 0, 0, 0, size, col, { layer: 5 })
      sc.line(root, [[bxp, yOf(ballPos) - br * 2 - size * 0.5, zF], [bxp, yOf(ballPos) - br * 2, zF]], col, Math.max(1.5, fh * 0.005), { layer: 5, k: kL })
    }
  }
}

// ── competitor-grid 竞品立体表格 ────────────────────────────────────

function competitorGrid(x: Tx): void {
  const { pal, root, fw, fh } = x
  const cols = parts(x.s('cols', '')).slice(0, 4)
  const rows = x.list('rows', '').slice(0, 6)
  if (!rows.length) return
  const nc = Math.max(2, cols.length, ...rows.map((r) => r.length))
  const rowSec = clamp(x.n('rowSec', 0.25), 0.05, 1.2)
  const hi = Math.round(clamp(x.n('highlightCol', 2), 0, 4)) - 1
  const showLogo = x.b('showLogo', true)
  const verdict = x.s('verdict', '')
  const t0 = 0.3
  const top = board(x, x.s('title', '内存玩家'), {})
  const pad = Math.min(fw, fh) * 0.07
  const S: LBox = { x0: -fw / 2 + pad, y0: top, x1: fw / 2 - pad, y1: fh / 2 - pad }
  const nr = rows.length + 1 + (verdict ? 1 : 0)
  const rowH = bh(S) / nr
  const colW = [0.42, ...new Array(nc - 1).fill(0.58 / (nc - 1))].map((k) => k * bw(S))
  const colX = (c: number): number => S.x0 + colW.slice(0, c).reduce((s, w) => s + w, 0)
  // 数值列的最大值（画迷你条用）
  const maxOf = (c: number): number => Math.max(1e-6, ...rows.map((r) => numOf(r[c], 0)))
  const z = -rowH * 0.3
  const cell = (r: number, c: number, txtS: string, col: string, ink: string, o: { num?: boolean; logo?: string; frac?: number; k: number; bold?: boolean }): void => {
    const y = S.y0 + rowH * (r + 0.5)
    const w = colW[c] * 0.96
    const cx = colX(c) + colW[c] / 2
    const m: Mat = chain(root, mRotAt(cx, y + rowH * 0.43, z, -90 * (1 - o.k), 0, 0))
    block(x, m, cx, y, z, w, rowH * 0.86, rowH * 0.36, col, {
      front: (g, ww, hh) => {
        if (o.frac !== undefined) {
          g.fillStyle = rgba(pal.acc, 0.25)
          g.fillRect(0, hh * 0.8, ww * o.frac, hh * 0.2)
        }
        let lx = hh * 0.25
        if (o.logo) lx += x.logo(g, lx, hh / 2, hh * 0.42, { id: o.logo, maxW: ww * 0.36 }) + hh * 0.2
        txt(g, txtS, o.num ? ww - hh * 0.25 : lx, hh / 2, { size: hh * 0.42, weight: o.bold ? 900 : 700, fam: o.num ? 'num' : 'sans', color: ink, align: o.num ? 'right' : 'left', maxW: ww - lx - hh * 0.2, bg: col })
      },
      layer: 2
    })
  }
  const head = pal.dark ? '#22324C' : '#DDE3EB'
  const kH = x.k(t0, 0.35, E.outBack)
  for (let c = 0; c < nc; c += 1) if (kH > 0.001) cell(0, c, cols[c] ?? '', c === hi ? pal.acc2 : head, c === hi ? '#0B1220' : pal.ink, { k: kH, bold: true })
  rows.forEach((r, i) => {
    const k = x.k(t0 + rowSec * (i + 1), 0.4, E.outBack)
    if (k <= 0.001) return
    for (let c = 0; c < nc; c += 1) {
      const s = r[c] ?? ''
      const isNum = c > 0 && /\d/.test(s)
      const on = c === hi
      const kOn = on ? x.k(t0 + rowSec * (rows.length + 1), 0.4) : 0
      const col = on ? mixColor(plateCol(x, 0.6), pal.acc, 0.35 * kOn) : plateCol(x, i % 2 ? 0.75 : 0.55)
      cell(i + 1, c, isNum ? fmtNum(numOf(s, 0), decOf(numOf(s, 0))) : s, col, on ? pal.ink : pal.sub, { k, num: isNum, logo: c === 0 && showLogo ? logoFor(s) : '', frac: isNum ? (numOf(s, 0) / maxOf(c)) * kOn : undefined, bold: on })
    }
  })
  if (verdict) {
    const k = x.k(t0 + rowSec * (rows.length + 2) + 0.2, 0.4, E.outBack)
    if (k > 0.001) {
      const y = S.y0 + rowH * (nr - 0.5)
      const m: Mat = chain(root, mRotAt(bcx(S), y + rowH * 0.43, z, -90 * (1 - k), 0, 0))
      block(x, m, bcx(S), y, z - rowH * 0.1, bw(S), rowH * 0.86, rowH * 0.4, pal.acc, {
        front: (g, w, h) => txt(g, verdict, w / 2, h / 2, { size: h * 0.44, weight: 900, color: '#0B1220', align: 'center', maxW: w * 0.94, bg: pal.acc }),
        glow: 0.5 * k,
        layer: 3
      })
    }
  }
}

// ── heatmap 涨跌热力方块 ────────────────────────────────────────────

function heatmap(x: Tx): void {
  const { sc, pal, root, fw, fh } = x
  const items = x
    .list('items', '')
    .slice(0, 16)
    .map((f) => ({ name: f[0] ?? '', v: numOf(f[1], 0) }))
    .filter((it) => it.name)
  if (!items.length) return
  const n = items.length
  const colsN = Math.round(clamp(x.n('cols', 0), 0, 8)) || Math.min(n, Math.max(2, Math.ceil(Math.sqrt(n * 1.6))))
  const rowsN = Math.ceil(n / colsN)
  const byV = x.b('heightByValue', true)
  const mode = x.s('colorMode', 'updown')
  const tilt = clamp(x.n('tilt', 52), 20, 80)
  const t0 = 0.3
  const top = board(x, x.s('title', '巨头市值（万亿美元）'), {})
  const pad = Math.min(fw, fh) * 0.07
  const S: LBox = { x0: -fw / 2 + pad, y0: top, x1: fw / 2 - pad, y1: fh / 2 - pad }
  const vmax = Math.max(1e-6, ...items.map((it) => Math.abs(it.v)))
  const lead = items.reduce((b, it, i) => (Math.abs(it.v) > Math.abs(items[b].v) ? i : b), 0)
  const sn = Math.sin((tilt * Math.PI) / 180)
  const cs = Math.min((bw(S) * 0.92) / colsN, (bh(S) * 0.75) / (rowsN * sn + 0.5))
  const hMax = cs * 0.55
  const gridD = cs * rowsN
  const cz = -(gridD / 2) * Math.cos((tilt * Math.PI) / 180) - cs * 0.2
  const toM: Mat = chain(mT(bcx(S), bcy(S) + cs * 0.35, cz), mRx(-tilt))
  const M: Mat = chain(root, toM)
  items.forEach((it, i) => {
    const c = i % colsN
    const r = Math.floor(i / colsN)
    const k = x.k(t0 + i * 0.07, 0.5, E.outBack)
    const mag = Math.abs(it.v) / vmax
    const h = Math.max(cs * 0.05, (byV ? hMax * mag : hMax * 0.45) * Math.max(0.02, k))
    const tint = x.k(t0 + i * 0.07 + 0.3, 0.5)
    const hot = mode === 'updown' ? (it.v >= 0 ? pal.up : pal.down) : pal.acc
    const col = mixColor(neutral(x), hot, (0.35 + 0.65 * mag) * tint)
    const bx = (c - (colsN - 1) / 2) * cs
    const bz = (r - (rowsN - 1) / 2) * cs
    sc.box(M, bx, -h / 2, bz, cs * 0.92, h, cs * 0.92, {
      fill: mixColor(col, '#000000', 0.25),
      edge: rgba(pal.acc2, 0.8),
      edgeW: Math.max(1, 1.5 * x.U),
      top: solid(mixColor(col, '#FFFFFF', 0.08), (g, w, hh) => {
        txt(g, it.name, w / 2, hh * 0.36, { size: hh * 0.17, weight: 800, color: '#FFFFFF', align: 'center', maxW: w * 0.9, bg: mixColor(col, '#FFFFFF', 0.08) })
        txt(g, fmtNum(it.v * k, decOf(it.v)), w / 2, hh * 0.66, { size: hh * 0.22, weight: 900, fam: 'num', color: '#FFFFFF', align: 'center', maxW: w * 0.9, bg: mixColor(col, '#FFFFFF', 0.08) })
      }, { glow: i === lead ? col : undefined, glowA: i === lead ? x.k(t0 + n * 0.07 + 0.5, 0.4) : 0, glowBlur: 18 * x.U }),
      layer: 2
    })
  })
}

// ── rank-table 排行表 ───────────────────────────────────────────────

function rankTable(x: Tx): void {
  const { pal, root, fw, fh } = x
  const all = x.list('items', '').map((f) => f[0] ?? '').filter(Boolean)
  const n = Math.min(all.length, Math.round(clamp(x.n('showRows', 10), 1, 12)))
  if (!n) return
  const names = all.slice(0, n)
  const slideSec = clamp(x.n('slideSec', 0.12), 0.03, 0.8)
  const showLogo = x.b('showLogo', true)
  const t0 = 0.3
  const top = board(x, x.s('title', '全球市值前十'), {})
  const pad = Math.min(fw, fh) * 0.07
  const S: LBox = { x0: -fw / 2 + pad, y0: top, x1: fw / 2 - pad, y1: fh / 2 - pad }
  const rowH = bh(S) / n
  const tEnd = t0 + slideSec * n + 0.3
  const kTop = x.k(tEnd, 0.45, E.outBack)
  for (let i = n - 1; i >= 0; i -= 1) {
    // 从最后一名开始往上依次滑进来
    const order = n - 1 - i
    const k = x.k(t0 + slideSec * order, 0.4, E.out3)
    if (k <= 0.001) continue
    const y = S.y0 + rowH * (i + 0.5)
    const first = i === 0
    const s = first ? 1 + 0.06 * kTop : 1
    const off = (1 - k) * bw(S) * 0.6
    const m: Mat = chain(root, mT(off, 0, 0), mT(bcx(S), y, 0), mS(s), mT(-bcx(S), -y, 0))
    const h = rowH * 0.86
    const z = -h * 0.4
    const cube = h
    const nameCol = first ? mixColor(pal.acc, pal.dark ? '#0B1220' : '#FFFFFF', 0.15 * (1 - kTop)) : plateCol(x, i % 2 ? 0.7 : 0.5)
    block(x, m, S.x0 + cube / 2, y, z, cube, h, h * 0.7, first ? pal.acc2 : neutral(x), {
      front: (g, w, hh) => txt(g, String(i + 1), w / 2, hh / 2, { size: hh * 0.55, weight: 900, fam: 'num', color: '#FFFFFF', align: 'center', bg: first ? pal.acc2 : neutral(x) }),
      layer: 2
    })
    const nm = names[i]
    const logo = showLogo ? logoFor(nm) : ''
    block(x, m, (S.x0 + cube * 1.15 + S.x1) / 2, y, z, bw(S) - cube * 1.15, h, h * 0.5, nameCol, {
      front: (g, w, hh) => {
        let lx = hh * 0.35
        if (logo) lx += x.logo(g, lx, hh / 2, hh * 0.5, { id: logo, maxW: w * 0.3, mono: first ? '#0B1220' : undefined }) + hh * 0.3
        txt(g, nm, lx, hh / 2, { size: hh * 0.6, weight: first ? 900 : 700, color: first ? '#0B1220' : pal.ink, maxW: w - lx - hh * 0.3, bg: nameCol })
      },
      glow: first ? 0.6 * kTop : 0,
      layer: 2
    })
  }
}

// ── share-shift 份额此消彼长 ────────────────────────────────────────

function shareShift(x: Tx): void {
  const { sc, pal, root, fw, fh } = x
  const lf = x.list('left', '')[0] ?? []
  const rf = x.list('right', '')[0] ?? []
  const L = { name: lf[0] ?? '', a: numOf(lf[1], 0), b: numOf(lf[2], numOf(lf[1], 0)) }
  const Rr = { name: rf[0] ?? '', a: numOf(rf[1], 0), b: numOf(rf[2], numOf(rf[1], 0)) }
  const unit = x.s('unit', '%')
  const slideSec = clamp(x.n('slideSec', 1.2), 0.2, 4)
  const showDelta = x.b('showDelta', true)
  const t0 = 0.6
  const kS = x.k(t0, slideSec, E.io3)
  const kIn = x.k(0.25, 0.4, E.out3)
  const top = board(x, x.s('title', 'HBM 份额变化'), { sub: x.s('sub', '') })
  const pad = Math.min(fw, fh) * 0.07
  const S: LBox = { x0: -fw / 2 + pad, y0: top, x1: fw / 2 - pad, y1: fh / 2 - pad }
  const base = Math.max(100, L.a + Rr.a, L.b + Rr.b)
  const lv = lerp(L.a, L.b, kS)
  const rv = lerp(Rr.a, Rr.b, kS)
  const W0 = bw(S)
  const barH = bh(S) * 0.36
  const y = S.y0 + bh(S) * 0.4
  const d = barH * 0.7
  const z = -d / 2 - fh * 0.03
  const lw = (W0 * lv) / base
  const rw = (W0 * rv) / base
  const dec = Math.max(decOf(L.a), decOf(L.b), decOf(Rr.a), decOf(Rr.b))
  const seg = (x0: number, w: number, col: string, name: string, v: number): void => {
    if (w <= 1) return
    block(x, root, x0 + w / 2, y, z, w * kIn, barH, d, col, {
      front: (g, ww, hh) => {
        const logo = logoFor(name)
        let yy = hh * 0.5
        if (ww > hh * 1.2) {
          if (logo) x.logo(g, ww / 2, hh * 0.26, hh * 0.22, { id: logo, align: 'center', mono: '#FFFFFF', maxW: ww * 0.8 })
          else txt(g, name, ww / 2, hh * 0.26, { size: hh * 0.18, weight: 800, color: '#FFFFFF', align: 'center', maxW: ww * 0.9, bg: col })
          yy = hh * 0.64
        }
        txt(g, `${v.toFixed(dec)}${unit}`, ww / 2, yy, { size: hh * 0.3, weight: 900, fam: 'num', color: '#FFFFFF', align: 'center', maxW: ww * 0.92, bg: col })
      },
      layer: 2
    })
  }
  // 中间「其他」那段
  const mid = W0 - lw - rw
  if (mid > 1) sc.box(root, S.x0 + lw + mid / 2, y, z, mid * kIn, barH * 0.7, d * 0.7, { fill: neutral(x), top: { fill: mixColor(neutral(x), '#FFFFFF', 0.2) }, layer: 1 })
  seg(S.x0, lw, mixColor(pal.acc, '#000000', 0.15), L.name, lv)
  seg(S.x1 - rw, rw, mixColor(pal.acc2, '#000000', 0.2), Rr.name, rv)
  // 两条分界线（发光）
  for (const bx of [S.x0 + lw, S.x1 - rw]) sc.box(root, bx, y, z - d * 0.1, fh * 0.012, barH * 1.3, d * 1.2, { fill: '#FFFFFF', glow: pal.acc, glowA: 0.8, glowBlur: 14 * x.U, layer: 3 })
  // 名字（条下面）和变化值
  const size = Math.max(fh * 0.05, Math.min(barH * 0.2, fw * 0.03))
  const kD = x.k(t0 + slideSec, 0.4, E.outBack)
  const items: Array<[number, string, number]> = [[S.x0 + Math.max(lw, size * 4) / 2, L.name, L.b - L.a], [S.x1 - Math.max(rw, size * 4) / 2, Rr.name, Rr.b - Rr.a]]
  items.forEach(([cx, name, dl]) => {
    if (name) tagBox(x, root, name, cx, y + barH / 2 + size * 1.3, z - d / 2, size * 0.8, pal.dark ? '#0F1A2E' : '#FFFFFF', { ink: pal.ink, weight: 700, layer: 4, alpha: kIn })
    if (showDelta && kD > 0.01 && Math.abs(dl) > 1e-6) {
      const up = dl > 0
      const col = mixColor(up ? pal.up : pal.down, '#000000', 0.25)
      const m: Mat = chain(root, mT(cx, y - barH / 2 - size * 1.4, z - d / 2), mS(Math.max(0.01, kD)))
      tagBox(x, m, `${up ? '▲ +' : '▼ −'}${Math.abs(dl).toFixed(dec)}`, 0, 0, 0, size, col, { fam: 'num', layer: 5 })
    }
  })
}

// ── export-wall 出口管制墙 ──────────────────────────────────────────

function exportWall(x: Tx): void {
  const { sc, pal, root, fw, fh } = x
  const rows = Math.round(clamp(x.n('wallH', 5), 2, 9))
  const per = Math.round(clamp(x.n('bricks', 6), 2, 12))
  const crashSec = clamp(x.n('crashSec', 0.9), 0.2, 3)
  const wallCol = x.s('wallColor', '#9A3A2E') || '#9A3A2E'
  const label = x.s('arrowLabel', '')
  const t0 = 0.3
  const pad = Math.min(fw, fh) * 0.07
  slab(x, root, fw, fh, null)
  const S: LBox = { x0: -fw / 2 + pad, y0: -fh / 2 + pad, x1: fw / 2 - pad, y1: fh / 2 - pad }
  const wallW = bw(S) * 0.5
  const wx0 = S.x1 - wallW
  const brW = wallW / per
  const brH = bh(S) / rows
  const z = -fh * 0.1
  const tWall = t0
  // 墙一层层从下往上升起
  for (let r = 0; r < rows; r += 1) {
    const k = x.k(tWall + r * 0.1, 0.35, E.outBack)
    if (k <= 0.001) continue
    const yRow = S.y1 - brH * (r + 0.5)
    for (let c = 0; c < per + 1; c += 1) {
      const off = r % 2 ? brW / 2 : 0
      let bx0 = wx0 + c * brW - off
      let bx1 = bx0 + brW
      bx0 = Math.max(bx0, wx0)
      bx1 = Math.min(bx1, S.x1)
      if (bx1 - bx0 < 2) continue
      const tone = ((r * 7 + c * 3) % 5) * 0.04
      const col = mixColor(wallCol, '#000000', tone)
      sc.box(root, (bx0 + bx1) / 2, yRow + (1 - k) * brH * 1.5, z, (bx1 - bx0) * 0.94, brH * 0.9, brW * 0.5, { fill: mixColor(col, '#000000', 0.25), top: { fill: mixColor(col, '#FFFFFF', 0.15) }, front: { fill: col, flat: true }, layer: 1, alpha: k })
    }
  }
  // 箭头飞过来撞墙
  const tFly = tWall + rows * 0.1 + 0.15
  const kA = c01((x.T - tFly) / crashSec)
  const ay = bcy(S) + bh(S) * 0.1
  const aw = bw(S) * 0.36
  const ah = bh(S) * 0.16
  const hit = x.T - tFly - crashSec
  const recoil = hit > 0 ? Math.sin(Math.min(hit, 0.5) * 18) * Math.exp(-hit * 6) * aw * 0.06 : 0
  const tipX = lerp(S.x0 - aw * 0.4, wx0 - fh * 0.01, E.in2(kA)) - (hit > 0 ? aw * 0.04 + recoil : 0)
  if (x.T >= tFly) {
    const arrowCol = pal.acc
    const shaftL = aw - ah
    block(x, root, tipX - ah - shaftL / 2, ay, z - fh * 0.02, shaftL, ah * 0.5, ah * 0.5, arrowCol, {
      front: (g, w, h) => {
        if (label) txt(g, label, w / 2, h / 2, { size: h * 0.62, weight: 900, color: '#0B1220', align: 'center', maxW: w * 0.9, bg: arrowCol })
      },
      layer: 3
    })
    const tri: V3[] = [[tipX, ay, z - fh * 0.02 - ah * 0.25], [tipX - ah, ay - ah * 0.55, z - fh * 0.02 - ah * 0.25], [tipX - ah, ay + ah * 0.55, z - fh * 0.02 - ah * 0.25]]
    sc.face(root, tri, [0, 0, -1], { fill: arrowCol, layer: 3, glow: hit > 0 ? arrowCol : undefined, glowA: 0.7, glowBlur: 14 * x.U })
    sc.face(root, tri.map((p) => [p[0], p[1], p[2] + ah * 0.5] as V3), [0, 0, 1], { fill: mixColor(arrowCol, '#000000', 0.3), layer: 3 })
  }
  // 撞上以后墙上亮出字
  const kT = x.k(tFly + crashSec + 0.1, 0.4, E.outBack)
  if (kT > 0.01) {
    const size = Math.max(fh * 0.08, wallW * 0.09)
    const m: Mat = chain(root, mT(wx0 + wallW / 2, S.y0 + bh(S) * 0.3, z - brW * 0.3), mS(Math.max(0.01, kT)))
    tagBox(x, m, x.s('title', '出口管制'), 0, 0, 0, size, mixColor('#B42318', '#000000', 0.15), { layer: 5, glow: 0.4 })
    const sub = x.s('sub', '')
    if (sub) {
      x.sc.quad(m, -wallW * 0.48, size * 1.3, 0, wallW * 0.96, size * 1.6, {
        layer: 5,
        flat: true,
        tex: (g, w, h) => {
          g.fillStyle = 'rgba(10,14,24,0.86)'
          g.fillRect(0, 0, w, h)
          g.strokeStyle = pal.acc2
          g.lineWidth = Math.max(2, h * 0.06)
          g.strokeRect(0, 0, w, h)
          txt(g, sub, w / 2, h / 2, { size: h * 0.36, weight: 700, color: '#FFFFFF', align: 'center', maxW: w * 0.94, bg: '#0E121A' })
        }
      })
    }
  }
}

export const SHARE_CARDS: TfCard[] = [
  {
    id: 'share-pie',
    cn: '市场份额立体饼',
    cat: 'tf-share',
    family: 'fin',
    sec: 6,
    still: 2.2,
    aspect: [0.8, 2.3],
    alpha: true,
    fit: 'any',
    tags: ['份额', '市场份额', '占比', '八成', '九成', '垄断', '一家独大'],
    note: '口播说到某家公司占了市场的几成时用：立体饼从侧面转正，各块升起，主角那块更高、外移，左边大字写它的百分比。每项写「名字,比例」。',
    uses: ['logo'],
    defaults: { yaw: 12, pitch: 8, appear: 'swing', logo: 'nvidia' },
    layout: 'host-cube',
    params: [
      T('title', '标题', 'AI 加速芯片份额'),
      T('items', '各块（名字,比例 | 分隔）', '英伟达,85|其他,15'),
      T('unit', '单位', '%'),
      T('sub', '补充一行（空 = 不写）', '分析机构估计 80%–90%'),
      R('focus', '主角是第几块（0 = 不突出）', 'look', 0, 8, 1, 1),
      { ...R('explode', '主角外移', 'look', 0, 0.5, 0.01, 0.14), when: [{ key: 'focus', not: [0] }] },
      R('tilt', '俯视角', 'look', 15, 85, 1, 48, '°'),
      R('startAngle', '起始角', 'look', -180, 180, 5, -90, '°')
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.9, sfx: 'data', gain: -18 },
      { at: 2.0, sfx: 'ding', gain: -12 }
    ],
    draw: sharePie
  },
  {
    id: 'share-stack',
    cn: '份额堆叠条',
    cat: 'tf-share',
    family: 'fin',
    sec: 6,
    still: 2.1,
    aspect: [1.2, 3],
    alpha: true,
    fit: 'wide',
    tags: ['份额', '三家', '营收份额', '格局', '瓜分', '占比', '排名'],
    note: '口播在列几家公司各占多少份额时用：一根立体长条从左往右一段段推满，每段写 logo 和百分比，上面标公司名，下面是 0–100 刻度。每项写「名字,logo,比例」（logo 可空，按名字找）。',
    defaults: { yaw: 10, pitch: 12, appear: 'swing' },
    layout: 'split-third',
    params: [
      T('title', '标题', 'DRAM 营收份额 · 2026 Q2'),
      T('items', '各段（名字,logo,比例 | 分隔）', '三星,samsung,39.4|SK 海力士,skhynix,24.9|美光,micron,23.3|其他,,12.4'),
      T('unit', '单位', '%'),
      R('pushSec', '每段推入用时', 'anim', 0.05, 2, 0.05, 0.35, '秒'),
      R('barH', '条的粗细', 'look', 0.12, 0.7, 0.01, 0.34),
      R('gap', '段间缝', 'look', 0, 0.06, 0.002, 0.012)
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.3, sfx: 'tick', gain: -14 },
      { at: 1.9, sfx: 'ding', gain: -12 }
    ],
    draw: shareStack
  },
  {
    id: 'moat-castle',
    cn: '护城河城墙层',
    cat: 'tf-share',
    family: 'fin',
    sec: 6.5,
    still: 2.6,
    aspect: [0.8, 2.2],
    alpha: true,
    fit: 'any',
    tags: ['护城河', '壁垒', '生态', '搬不走', '竞争优势', '开发者', '护住'],
    note: '口播说到护城河、生态壁垒时用：中间城堡（贴 logo），外面一圈圈城墙从地下升起，护城河水面泛光，每圈墙前立一块字牌（由内到外）。',
    uses: ['logo'],
    defaults: { yaw: 10, pitch: 6, appear: 'tip', logo: 'nvidia' },
    layout: 'full-dof',
    params: [
      T('title', '标题', '英伟达的护城河'),
      T('layers', '每圈城墙（由内到外，逗号分隔）', 'GPU 硬件,CUDA 软件,400 万开发者'),
      T('sub', '补充一行（空 = 不写）', '代码和工具最难搬走'),
      R('riseSec', '每圈升起用时', 'anim', 0.1, 2, 0.05, 0.5, '秒'),
      R('tilt', '俯视角', 'look', 15, 75, 1, 34, '°'),
      B('water', '护城河水面', 'look', true),
      { ...C('waterColor', '水面颜色', '#1E6FD9'), when: [{ key: 'water', is: [true] }] }
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.35, sfx: 'thud', gain: -14 },
      { at: 2.4, sfx: 'reveal', gain: -12 }
    ],
    draw: moatCastle
  },
  {
    id: 'supply-chain',
    cn: '供应链链路',
    cat: 'tf-share',
    family: 'fin',
    sec: 6,
    still: 2.3,
    aspect: [1.3, 3],
    alpha: true,
    fit: 'wide',
    tags: ['供应链', '代工', '上游', '下游', '离不开', '供货', '采购'],
    note: '口播说到上下游、谁给谁供货时用：几个带 logo 的节点盒沿斜线排开依次亮起，链条（或光带）把它们串起来，最后一个（终点产品）发光放大。每项写「名字,logo」（logo 可空，按名字找）。',
    defaults: { yaw: 8, pitch: 12, appear: 'fly' },
    layout: 'card-desk',
    params: [
      T('title', '标题', '它也离不开别人'),
      T('nodes', '节点（名字,logo | 分隔，最后一个是终点）', '台积电,tsmc|三星,samsung|SK 海力士,skhynix|美光,micron|英伟达,nvidia'),
      Sel('linkStyle', '连接样式', 'look', 'chain', [
        ['chain', '立体链条'],
        ['beam', '光带 + 跑动光点']
      ]),
      R('chainSec', '串起来用时', 'anim', 0.3, 5, 0.1, 1.6, '秒'),
      R('depthK', '斜线纵深', 'look', 0, 1.2, 0.05, 0.5)
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.4, sfx: 'data-transfer', gain: -18 },
      { at: 2.0, sfx: 'ding', gain: -12 }
    ],
    draw: supplyChain
  },
  {
    id: 'price-surge',
    cn: '价格暴涨曲线',
    cat: 'tf-share',
    family: 'fin',
    sec: 6,
    still: 2.4,
    aspect: [1.1, 2.8],
    alpha: true,
    fit: 'wide',
    tags: ['涨价', '暴涨', '飙升', '价格', '合约价', '翻倍', '破万亿', '飞了'],
    note: '口播说到价格 / 市值猛涨时用：透视坐标板上立体曲线先平后陡、箭头冲出板外，涨幅数字弹出来震两下。',
    uses: ['updown'],
    defaults: { yaw: 14, pitch: 10, appear: 'fly' },
    layout: 'host-push',
    params: [
      T('title', '标题', 'DRAM 合约价'),
      T('value', '涨幅数字', '90–95'),
      T('unit', '单位', '%'),
      T('sub', '补充一行（空 = 不写）', '2026 Q1 单季涨幅（预估）'),
      R('steep', '曲线陡峭度', 'look', 0.5, 8, 0.1, 3),
      R('growSec', '曲线画完用时', 'anim', 0.3, 4, 0.05, 1.4, '秒'),
      B('breakout', '箭头冲出坐标板', 'look', true),
      R('shake', '数字震动幅度', 'anim', 0, 1.5, 0.05, 0.5)
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.3, sfx: 'riser', gain: -16 },
      { at: 1.9, sfx: 'thud', gain: -10 }
    ],
    draw: priceSurge
  },
  {
    id: 'supply-demand',
    cn: '供需天平',
    cat: 'tf-share',
    family: 'fin',
    sec: 6,
    still: 2.6,
    aspect: [1.1, 2.6],
    alpha: true,
    fit: 'wide',
    tags: ['供需', '供不应求', '缺货', '紧张', '产能', '需求', '天平'],
    note: '口播说到供不应求 / 供过于求时用：立体天平两边托盘各落下一个字块，天平向重的一边倾斜，最后弹出缺口标签。左右各写「标题 · 说明」。',
    defaults: { yaw: 10, pitch: 8, appear: 'tip' },
    layout: 'split-swap',
    params: [
      T('title', '标题', '供不应求'),
      T('left', '左托盘（标题 · 说明）', '供给 · 产能优先给 HBM'),
      T('right', '右托盘（标题 · 说明）', '需求 · AI 服务器'),
      Sel('heavy', '哪边沉', 'look', 'right', [
        ['right', '右边'],
        ['left', '左边']
      ]),
      T('gapText', '缺口标签（空 = 不弹）', '需求 > 供给'),
      R('tiltMax', '倾斜角度', 'look', 0, 35, 1, 14, '°'),
      R('settleSec', '倾斜停稳用时', 'anim', 0.2, 4, 0.05, 1.2, '秒')
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.55, sfx: 'thud', gain: -14 },
      { at: 1.2, sfx: 'thud', gain: -12 },
      { at: 2.4, sfx: 'ding', gain: -12 }
    ],
    draw: supplyDemand
  },
  {
    id: 'cycle-wave',
    cn: '行业周期波浪',
    cat: 'tf-share',
    family: 'fin',
    sec: 6,
    still: 2.6,
    aspect: [1.3, 3],
    alpha: true,
    fit: 'wide',
    tags: ['周期', '强周期', '波峰', '波谷', '涨跌', '循环', '景气'],
    note: '口播说到行业周期、涨完会跌时用：立体波浪带从左往右铺开（上坡涨色、下坡跌色），小球滚到当前位置，头顶弹出「波峰」这类标签。',
    uses: ['updown'],
    defaults: { yaw: 12, pitch: 14, appear: 'fly' },
    layout: 'ticker-band',
    params: [
      T('title', '标题', '存储是强周期行业'),
      T('now', '小球头顶的标签（空 = 不弹）', '波峰'),
      T('sub', '补充一行（空 = 不写）', '4Q26 涨幅收窄到 10%–15%'),
      R('waves', '波数', 'look', 0.5, 5, 0.25, 2),
      R('amplitude', '振幅', 'look', 0.05, 0.5, 0.01, 0.3),
      R('ballPos', '小球停在哪（0 = 最左，1 = 最右）', 'look', 0, 1, 0.005, 0.625),
      R('rollSec', '小球滚动用时', 'anim', 0.2, 4, 0.05, 1.4, '秒')
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 1.0, sfx: 'scroll', gain: -16 },
      { at: 2.4, sfx: 'ding', gain: -12 }
    ],
    draw: cycleWave
  },
  {
    id: 'competitor-grid',
    cn: '竞品立体表格',
    cat: 'tf-share',
    family: 'fin',
    sec: 6,
    still: 2.0,
    aspect: [1.1, 2.6],
    alpha: true,
    fit: 'wide',
    tags: ['对比', '竞品', '玩家', '表格', '几家公司', '市值', '排名'],
    note: '口播在列几家公司的同一项数据时用：透视表格逐行从桌面翻起，第一列带 logo，高亮列变亮并画出迷你条，可加一行结论。每行写「名字,数值」。',
    defaults: { yaw: 12, pitch: 10, appear: 'swing' },
    layout: 'host-fold',
    params: [
      T('title', '标题', '内存玩家'),
      T('cols', '表头（逗号分隔）', '公司,市值（亿美元）'),
      T('rows', '各行（名字,数值 | 分隔）', '三星,8747|美光,7342|SK 海力士,5870|长鑫存储,3936'),
      R('highlightCol', '高亮第几列（0 = 不高亮）', 'look', 0, 4, 1, 2),
      R('rowSec', '每行翻起间隔', 'anim', 0.05, 1.2, 0.05, 0.25, '秒'),
      B('showLogo', '第一列带 logo', 'look', true),
      T('verdict', '结论行（空 = 不加）', '')
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.3, sfx: 'tick', gain: -14 },
      { at: 1.8, sfx: 'ding', gain: -12 }
    ],
    draw: competitorGrid
  },
  {
    id: 'heatmap',
    cn: '涨跌热力方块',
    cat: 'tf-share',
    family: 'fin',
    sec: 6,
    still: 1.6,
    aspect: [0.9, 2.4],
    alpha: true,
    fit: 'wide',
    tags: ['热力图', '涨幅', '一片', '几家', '市值', '涨跌', '方块'],
    note: '口播一口气报好几个数（几家市值、几样东西涨幅）时用：一片立体方块从地面弹起，高度和颜色按数值，最大的那块发光。每项写「名字,数值」。',
    uses: ['updown'],
    defaults: { yaw: 10, pitch: 6, appear: 'tiles' },
    layout: 'overlay-corner',
    params: [
      T('title', '标题', '巨头市值（万亿美元）'),
      T('items', '方块（名字,数值 | 分隔）', 'Alphabet,3.35|亚马逊,2.75|Meta,1.61|特斯拉,1.58'),
      R('cols', '每行几块（0 = 自动）', 'look', 0, 8, 1, 0),
      B('heightByValue', '高度随数值', 'look', true),
      Sel('colorMode', '颜色', 'look', 'updown', [
        ['updown', '按涨跌（正涨色、负跌色，越大越浓）'],
        ['size', '按大小（主色，越大越浓）']
      ]),
      R('tilt', '俯视角', 'look', 20, 80, 1, 52, '°')
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.3, sfx: 'data', gain: -16 },
      { at: 1.4, sfx: 'ding', gain: -12 }
    ],
    draw: heatmap
  },
  {
    id: 'rank-table',
    cn: '排行表',
    cat: 'tf-share',
    family: 'fin',
    sec: 6,
    still: 2.0,
    aspect: [0.55, 1.4],
    alpha: true,
    fit: 'tall',
    tags: ['排行', '前十', '第一名', '名次', '榜单', '全球', '排名'],
    note: '口播说到前几名、排行榜时用：一摞立体横条从最后一名开始往上依次滑入，左边是名次方块、右边带 logo 的名字，第一名放大发光。按名次写，「|」分隔。',
    defaults: { yaw: 12, pitch: 6, appear: 'unfold' },
    layout: 'pip-strip',
    params: [
      T('title', '标题', '全球市值前十'),
      T('items', '名次（第一名在前，| 分隔）', '苹果|微软|英伟达|Alphabet|亚马逊|台积电|SpaceX|沙特阿美|Meta|特斯拉'),
      R('showRows', '显示前几名', 'look', 1, 12, 1, 10),
      R('slideSec', '每行滑入间隔', 'anim', 0.03, 0.8, 0.01, 0.12, '秒'),
      B('showLogo', '名字前带 logo', 'look', true)
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.3, sfx: 'scroll', gain: -16 },
      { at: 1.8, sfx: 'ding', gain: -12 }
    ],
    draw: rankTable
  },
  {
    id: 'share-shift',
    cn: '份额此消彼长',
    cat: 'tf-share',
    family: 'fin',
    sec: 6,
    still: 2.2,
    aspect: [1.2, 3],
    alpha: true,
    fit: 'wide',
    tags: ['份额变化', '此消彼长', '追上来', '下降', '抢份额', '追赶', '预测'],
    note: '口播说到两家份额一涨一跌时用：两根相对的立体条，分界线从旧位置滑到新位置，数字跟着变，最后弹出变化值。左右各写「名字,旧值,新值」。',
    uses: ['updown'],
    defaults: { yaw: 10, pitch: 12, appear: 'unfold' },
    layout: 'host-flip',
    params: [
      T('title', '标题', 'HBM 份额变化'),
      T('left', '左边（名字,旧值,新值）', 'SK 海力士,59,50'),
      T('right', '右边（名字,旧值,新值）', '三星,20,28'),
      T('unit', '单位', '%'),
      T('sub', '补充一行（空 = 不写）', '2025 → 2026（预测）'),
      R('slideSec', '分界线滑动用时', 'anim', 0.2, 4, 0.05, 1.2, '秒'),
      B('showDelta', '弹出变化值', 'look', true)
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.6, sfx: 'scroll', gain: -16 },
      { at: 2.0, sfx: 'ding', gain: -12 }
    ],
    draw: shareShift
  },
  {
    id: 'export-wall',
    cn: '出口管制墙',
    cat: 'tf-share',
    family: 'fin',
    sec: 6,
    still: 2.6,
    aspect: [1.2, 3],
    alpha: true,
    fit: 'wide',
    tags: ['出口管制', '禁令', '限制', '中国', '挡住', '制裁', '卖不了'],
    note: '口播说到出口管制、禁令、卖不进去时用：一面立体砖墙一层层升起，写着货品名的箭头飞过来撞墙停住，墙上亮出标题和说明。',
    defaults: { yaw: 12, pitch: 8, appear: 'swing' },
    layout: 'host-flip',
    params: [
      T('title', '墙上的大字', '出口管制'),
      T('sub', '墙上的说明（空 = 不写）', '中国数据中心收入按 0 估计'),
      T('arrowLabel', '箭头上的字（空 = 不写）', '芯片'),
      R('wallH', '墙有几层砖', 'look', 2, 9, 1, 5),
      R('bricks', '每层几块砖', 'look', 2, 12, 1, 6),
      R('crashSec', '箭头飞过去用时', 'anim', 0.2, 3, 0.05, 0.9, '秒'),
      C('wallColor', '砖墙颜色', '#9A3A2E')
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.3, sfx: 'thud', gain: -16 },
      { at: 1.95, sfx: 'thud', gain: -8 },
      { at: 2.3, sfx: 'stamp', gain: -12 }
    ],
    draw: exportWall
  }
]
