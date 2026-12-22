/**
 * 风格18「3D 科技金融卡」· 芯片与算力（tf-chip）第二部分：wafer-spin（FEAT-005）。
 */
import { E, clamp, mixColor, rgba } from './motionLib/kit'
import { B, R, Sel, T } from './fxWgKit'
import { c01, chain, fmtNum, headText, mApply, mRx, mRy, mS, mT, numOf, slab, type Mat, type TfCard, type Tx } from './fxEb7TfKit'
import { at, barsCard, blk, cnBig, flatQuad, floor, fsMin, headCard, mDown, names, split2, tag, tone } from './fxEb7TfPart5'

const RAD = Math.PI / 180

// ── wafer-spin 晶圆切芯片 ────────────────────────────────────────────

function waferSpin(x: Tx): void {
  const { sc, pal, root } = x
  const sp = split2(x, 0.4)
  const spin = clamp(x.n('spin', 0.6), 0, 2)
  const dies = Math.round(clamp(x.n('dies', 14), 6, 30))
  const pr = clamp(x.n('pickRow', 0.35), 0, 1)
  const pcl = clamp(x.n('pickCol', 0.65), 0, 1)
  const tilt = clamp(x.n('tilt', 58), 20, 85)
  const stopT = 1.4
  headCard(x, at(root, sp.head), sp.head.w, sp.head.h, x.s('title', '台积电 3 纳米'), { sub: x.s('sub', 'Rubin GPU 代工'), logo: true })
  const b = sp.body
  const r = Math.min(b.w * 0.44, b.h * 0.6)
  const mW = chain(root, mT(b.cx, b.cy + r * 0.25, -r * 0.2), mDown(tilt))
  const u = c01(x.T / stopT)
  const ang = spin * 360 * stopT * (u - (u * u) / 2)
  const L = r * 0.92
  const cell = (2 * L) / dies
  // 抬出的那一格（转之前的格子坐标），不在圆里就往圆心挪
  let gx = -L + cell * (Math.min(dies - 1, Math.floor(pcl * dies)) + 0.5)
  let gz = -L + cell * (Math.min(dies - 1, Math.floor(pr * dies)) + 0.5)
  const lim = L * 0.78
  const dd = Math.hypot(gx, gz)
  if (dd > lim) {
    const fx = (gx * lim) / dd
    const fz = (gz * lim) / dd
    gx = -L + cell * (Math.floor((fx + L) / cell) + 0.5)
    gz = -L + cell * (Math.floor((fz + L) / cell) + 0.5)
  }
  const kUp = x.k(stopT + 0.1, 0.8, E.outBack)
  const kFlip = x.k(stopT + 0.35, 0.75, E.io3)
  // 贴图坐标：u 向右 = +x，v 向下 = −z；转 ang 度之后这一格在哪
  const th = ang * RAD
  const px = gx * Math.cos(th) - -gz * Math.sin(th)
  const py = gx * Math.sin(th) + -gz * Math.cos(th)
  const X0 = px
  const Z0 = -py
  sc.cyl(mW, 0, r * 0.025, 0, r, r * 0.05, { fill: tone(x, '#5A6B86', '#9AA6B8'), top: { fill: tone(x, '#2A3A55', '#D5DCE6') }, layer: 1 }, { axis: 'y', n: 44 })
  flatQuad(x, mW, 0, -0.6, 0, r * 2, r * 2, {
    layer: 1,
    flat: true,
    tex: (g, w) => {
      const R0 = w / 2
      g.save()
      g.translate(R0, R0)
      g.beginPath()
      g.arc(0, 0, R0 * 0.995, 0, Math.PI * 2)
      const gr = g.createRadialGradient(-R0 * 0.3, -R0 * 0.35, R0 * 0.05, 0, 0, R0)
      gr.addColorStop(0, tone(x, '#41557A', '#F2F5F9'))
      gr.addColorStop(1, tone(x, '#18243A', '#B4BFCD'))
      g.fillStyle = gr
      g.fill()
      g.clip()
      const sh = g.createLinearGradient(-R0, -R0, R0, R0)
      sh.addColorStop(0, rgba(pal.acc, 0.28))
      sh.addColorStop(0.5, rgba(pal.acc2, 0.24))
      sh.addColorStop(1, rgba(pal.acc, 0.08))
      g.fillStyle = sh
      g.fillRect(-R0, -R0, R0 * 2, R0 * 2)
      g.rotate(th)
      const s = R0 / r
      const Ls = L * s
      const cs = cell * s
      g.beginPath()
      g.arc(0, 0, Ls, 0, Math.PI * 2)
      g.clip()
      for (let i = 0; i < dies; i += 1) {
        for (let j = 0; j < dies; j += 1) {
          const cx = -Ls + cs * (i + 0.5)
          const cy = -Ls + cs * (j + 0.5)
          if (Math.hypot(cx, cy) > Ls - cs * 0.5) continue
          g.fillStyle = rgba(((i + j) % 2 ? pal.acc : pal.acc2), 0.12 + 0.08 * Math.sin(i * 1.7 + j))
          g.fillRect(cx - cs * 0.44, cy - cs * 0.44, cs * 0.88, cs * 0.88)
        }
      }
      g.strokeStyle = rgba(pal.acc, pal.dark ? 0.5 : 0.65)
      g.lineWidth = Math.max(0.8, cs * 0.06)
      g.beginPath()
      for (let i = 0; i <= dies; i += 1) {
        const p = -Ls + cs * i
        g.moveTo(p, -Ls)
        g.lineTo(p, Ls)
        g.moveTo(-Ls, p)
        g.lineTo(Ls, p)
      }
      g.stroke()
      if (kUp > 0.01) {
        g.fillStyle = tone(x, '#060B16', '#5B6678')
        g.fillRect(gx * s - cs * 0.46, -gz * s - cs * 0.46, cs * 0.92, cs * 0.92)
      }
      g.restore()
    }
  })
  if (kUp <= 0.001) return
  // 芯片：从那一格升起、挪到晶圆中心上方、翻到正对镜头，越升越大
  const cs = Math.min(cell * (1 + 3.2 * kUp), r * 0.62)
  const X = X0 * (1 - 0.85 * kUp)
  const Z = Z0 * (1 - 0.85 * kUp)
  const mC = chain(mW, mT(X, -r * 0.62 * kUp - cs * 0.1, Z), mRx((tilt - 90) * kFlip))
  const kGlow = x.k(stopT + 1.0, 0.4)
  blk(x, mC, 0, 0, 0, cs, cs * 0.14, cs, mixDie(x), {
    text: x.s('chipLabel', 'Rubin'),
    on: 'top',
    fam: 'num',
    glow: kGlow > 0.01 ? pal.acc : undefined,
    glowA: kGlow,
    layer: 3
  })
}

const mixDie = (x: Tx): string => (x.pal.dark ? '#1D3A5C' : '#2C5A8A')

// ── gpu-board 加速卡爆炸图 ──────────────────────────────────────────

type LayerKind = 'fin' | 'die' | 'hbm' | 'pcb'
const kindOf = (s: string, i: number, n: number): LayerKind => {
  if (/散热|风扇|cool|fin/i.test(s)) return 'fin'
  if (/HBM|显存|内存|memory/i.test(s)) return 'hbm'
  if (/GPU|芯片|处理|die|chip/i.test(s)) return 'die'
  if (/板|PCB|基板|电路/i.test(s)) return 'pcb'
  return (['fin', 'die', 'hbm', 'pcb'] as LayerKind[])[Math.min(3, Math.round((i / Math.max(1, n - 1)) * 3))]
}

function gpuBoard(x: Tx): void {
  const { sc, pal, root } = x
  const sp = split2(x, 0.36)
  headCard(x, at(root, sp.head), sp.head.w, sp.head.h, x.s('title', 'H100'), { sub: x.s('sub', '800 亿晶体管 · 80GB HBM3'), logo: true })
  const nm = names(x, 'layers', '散热片,GPU 芯片,HBM 显存,电路板')
  const n = Math.round(clamp(x.n('layerCount', 4), 2, 6))
  const gapK = clamp(x.n('gap', 1), 0.2, 2)
  const side = x.s('labelSide', 'right') === 'left' ? -1 : 1
  const exSec = clamp(x.n('explodeSec', 1.2), 0.3, 3)
  const b = sp.body
  const labW = b.w * 0.36
  const pw = Math.min((b.w - labW) * 0.92, b.h * 1.05)
  const pd = pw * 0.62
  const mBody = chain(root, mT(b.cx - side * labW * 0.5, b.cy, -pd * 0.2))
  const R3 = chain(mDown(36), mRy(-22 * side))
  const mB = chain(mBody, R3)
  const kE = x.k(0.35, exSec, E.io3)
  const lt = pw * 0.07
  const span = b.h * 0.62 * gapK
  const fs = Math.max(fsMin(x), Math.min(b.h * 0.07, labW * 0.13))
  for (let i = 0; i < n; i += 1) {
    const name = nm[i] ?? ''
    const kind = kindOf(name, i, n)
    const yT = (i - (n - 1) / 2) * lt * 1.05
    const yE = (i - (n - 1) / 2) * (span / Math.max(1, n - 1))
    const y = yT + (yE - yT) * kE
    const blur = x.dof(n > 1 ? i / (n - 1) : 0)
    const sub = (n - i) * 10
    if (kind === 'fin') {
      sc.box(mB, 0, y, 0, pw * 0.96, lt * 1.6, pd * 0.96, {
        fill: tone(x, '#6B7A90', '#AEB8C6'), blur, layer: 1,
        top: {
          fill: tone(x, '#8A98AD', '#D5DCE6'),
          tex: (g, w, h) => {
            g.fillStyle = tone(x, '#7E8CA2', '#D2D9E3')
            g.fillRect(0, 0, w, h)
            g.fillStyle = tone(x, '#4B586C', '#97A3B4')
            const k = 18
            for (let j = 0; j < k; j += 1) g.fillRect((w * (j + 0.2)) / k, 0, (w * 0.35) / k, h)
            g.fillStyle = rgba(pal.acc, 0.5)
            g.fillRect(0, h * 0.44, w, h * 0.12)
          }
        }
      }, { sub })
    } else if (kind === 'die') {
      sc.box(mB, 0, y, 0, pw * 0.9, lt * 0.6, pd * 0.9, { fill: tone(x, '#1F3B33', '#3D7A61'), blur, layer: 1 }, { sub })
      sc.box(mB, 0, y - lt * 0.6, 0, pw * 0.38, lt * 0.6, pd * 0.48, {
        fill: tone(x, '#2C3E5E', '#4A6A96'), layer: 1, blur,
        top: { fill: pal.acc, glow: kE > 0.9 ? pal.acc : undefined, glowA: (kE - 0.9) * 10, glowBlur: 18 * x.U }
      }, { sub: sub + 1 })
    } else if (kind === 'hbm') {
      sc.box(mB, 0, y, 0, pw * 0.9, lt * 0.5, pd * 0.9, { fill: tone(x, '#22304A', '#9AA8BC'), blur, layer: 1 }, { sub })
      for (let j = 0; j < 6; j += 1) {
        const sx = (j % 3 - 1) * pw * 0.26
        const sz = (j < 3 ? -1 : 1) * pd * 0.24
        sc.box(mB, sx, y - lt * 0.75, sz, pw * 0.16, lt, pd * 0.2, { fill: mixColor(pal.acc2, '#000000', 0.2), top: { fill: pal.acc2 }, layer: 1 }, { sub: sub + 1 + j * 0.1 })
      }
    } else {
      sc.box(mB, 0, y, 0, pw, lt * 0.5, pd, {
        fill: tone(x, '#0F3D2E', '#2E7D5B'), blur, layer: 1,
        top: {
          fill: tone(x, '#125238', '#3A9A70'),
          tex: (g, w, h) => {
            g.fillStyle = tone(x, '#11482F', '#3A9A70')
            g.fillRect(0, 0, w, h)
            g.strokeStyle = rgba('#F2C14E', 0.55)
            g.lineWidth = Math.max(1, w * 0.004)
            g.beginPath()
            for (let j = 0; j < 14; j += 1) {
              const yy = (h * (j + 0.5)) / 14
              g.moveTo(w * 0.05, yy)
              g.lineTo(w * (0.3 + 0.4 * Math.abs(Math.sin(j * 2.1))), yy)
              g.lineTo(w * (0.36 + 0.4 * Math.abs(Math.sin(j * 2.1))), yy + h * 0.03)
            }
            g.stroke()
            g.fillStyle = '#E0B547'
            for (let j = 0; j < 22; j += 1) g.fillRect((w * (j + 0.2)) / 22, h * 0.93, (w * 0.55) / 22, h * 0.06)
          }
        }
      }, { sub })
    }
    // 引线 + 标签（不跟着层倾斜，好认字）
    const kL = x.k(0.35 + exSec * 0.7 + i * 0.08, 0.35)
    if (name && kL > 0.01) {
      const a = mApply(R3, [side * pw * 0.46, y, 0])
      const tx = side * (pw * 0.62 + labW * 0.12)
      sc.line(mBody, [a, [tx, a[1], a[2]]], rgba(pal.acc, 0.85), Math.max(1.2, 1.6 * x.U), { layer: 3, k: kL })
      tag(x, mBody, name, tx + side * 2, a[1], a[2], fs, { align: side > 0 ? 'left' : 'right', alpha: kL, border: rgba(pal.acc, 0.6), layer: 5 })
    }
  }
}


// ── transistor-scale 晶体管数量对数塔 ───────────────────────────────

function transistorScale(x: Tx): void {
  const items = x.list('items', 'Intel 4004,2300|H100,80000000000|B200,208000000000|Rubin,336000000000').map((f) => ({ name: f[0] ?? '', v: Math.max(0, numOf(f[1], 0)) }))
  const unit = x.s('unit', '个')
  barsCard(x, {
    title: x.s('title', '晶体管数量'),
    unit,
    items,
    log: x.b('log', true),
    barK: clamp(x.n('barW', 0.55), 0.15, 0.9),
    growSec: clamp(x.n('growSec', 1.6), 0.3, 4),
    grid: x.b('showGrid', true),
    style: 'solid',
    seq: true,
    fmt: (v) => cnBig(v)
  })
}

// ── node-shrink 制程缩小对比 ────────────────────────────────────────

/** 立着的芯片方片：正面是核心格子 */
function chipPlate(x: Tx, m: Mat, cx: number, cy: number, cz: number, s: number, col: string, glow: number): void {
  const { pal } = x
  x.sc.box(m, cx, cy, cz, s, s, Math.max(2, s * 0.1), {
    fill: mixColor(col, '#000000', 0.3),
    layer: 2,
    front: {
      fill: col,
      glow: glow > 0.01 ? col : undefined,
      glowA: glow,
      glowBlur: 18 * x.U,
      tex: (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, w, h)
        gr.addColorStop(0, mixColor(col, '#FFFFFF', 0.18))
        gr.addColorStop(1, mixColor(col, '#000000', 0.3))
        g.fillStyle = gr
        g.fillRect(0, 0, w, h)
        g.strokeStyle = rgba('#FFFFFF', 0.4)
        g.lineWidth = Math.max(0.6, w * 0.012)
        const k = 6
        g.beginPath()
        for (let i = 1; i < k; i += 1) {
          g.moveTo((w * i) / k, h * 0.12)
          g.lineTo((w * i) / k, h * 0.88)
          g.moveTo(w * 0.12, (h * i) / k)
          g.lineTo(w * 0.88, (h * i) / k)
        }
        g.stroke()
        g.strokeStyle = rgba(pal.dark ? '#FFFFFF' : '#0E1726', 0.55)
        g.strokeRect(w * 0.08, h * 0.08, w * 0.84, h * 0.84)
      }
    }
  })
}

function nodeShrink(x: Tx): void {
  const { fw, fh, pal, root } = x
  const shrinkSec = clamp(x.n('shrinkSec', 1.2), 0.3, 3)
  const gapK = clamp(x.n('gap', 1), 0.3, 1.6)
  const ticks = Math.round(clamp(x.n('rulerTicks', 10), 3, 20))
  const showRatio = x.b('showRatio', true)
  const bdTop = -fh / 2
  const floorY = fh * 0.3
  const bdH = floorY - bdTop
  const hs = Math.max(fsMin(x) * 1.25, Math.min(bdH * 0.12, fw * 0.065))
  slab(x, chain(root, mT(0, bdTop + bdH / 2, 0)), fw, bdH, (g, w, h) => {
    headText(x, g, w, h, x.s('title', '制程缩小'), { size: hs })
  })
  const floorD = fh * 0.3
  const mF = chain(root, mT(0, floorY, 0))
  floor(x, mF, 0, 0, -floorD / 2, fw, floorD)
  const fs = Math.max(fsMin(x), Math.min(fw * 0.04, fh * 0.055))
  const S = Math.min(fh * 0.4, fw * 0.24, floorY - (bdTop + hs * 2.2) - fs * 2.2)
  const s = S * 0.26
  const z = -floorD * 0.5
  const bx = -fw * 0.24
  const sxF = Math.min(fw * 0.42 - s, bx + S * 0.5 + fw * 0.3 * gapK)
  const kUp = x.k(0.1, 0.6, E.outBack)
  const kS = x.k(0.75, shrinkSec, E.io3)
  const kR = x.k(0.75 + shrinkSec * 0.7, 0.6)
  const bigS = S * Math.max(0.01, kUp)
  chipPlate(x, mF, bx, -bigS / 2, z, bigS, mixColor(pal.acc2, '#000000', 0.1), 0)
  if (kS > 0.001) {
    const cs = S + (s - S) * kS
    const cxs = bx + (sxF - bx) * kS
    chipPlate(x, mF, cxs, -cs / 2, z - S * 0.12 * Math.sin(Math.PI * kS), cs, pal.acc, x.k(0.75 + shrinkSec, 0.4))
  }
  // 比例尺：从大片左沿伸到小片右沿
  if (kR > 0.001) {
    const x0 = bx - S / 2
    const x1 = x0 + (sxF + s / 2 - x0) * kR
    const zr = z - S * 0.2
    x.sc.box(mF, (x0 + x1) / 2, -fs * 0.25, zr, Math.max(1, x1 - x0), fs * 0.3, fs * 0.5, { fill: pal.acc, top: { fill: mixColor(pal.acc, '#FFFFFF', 0.3) }, layer: 3 })
    for (let i = 0; i <= ticks; i += 1) {
      const tx = x0 + ((sxF + s / 2 - x0) * i) / ticks
      if (tx > x1 + 0.5) break
      const tl = i % 5 === 0 || i === ticks ? fs * 0.9 : fs * 0.5
      x.sc.line(mF, [[tx, -fs * 0.4, zr - fs * 0.26], [tx, -fs * 0.4 - tl, zr - fs * 0.26]], pal.accInk, Math.max(1, 1.5 * x.U), { layer: 4 })
    }
  }
  const kL = x.k(0.75 + shrinkSec * 0.8, 0.4)
  const ty = -S - fs * 1.2
  tag(x, mF, x.s('left', '4004 · 10 微米'), bx, ty, z - S * 0.1, fs, { alpha: Math.max(kUp, 0) > 0.5 ? 1 : kUp * 2, border: rgba(pal.acc2, 0.7) })
  if (kL > 0.01) {
    tag(x, mF, x.s('right', 'Rubin · 3 纳米'), Math.min(sxF, fw * 0.5 - fs * 4), ty, z - S * 0.1, fs, { alpha: kL, border: rgba(pal.acc, 0.8), color: pal.accInk })
    x.sc.line(mF, [[sxF, ty + fs * 0.8, z - S * 0.1], [sxF, -s - 2, z]], rgba(pal.acc, 0.8), Math.max(1, 1.4 * x.U), { layer: 3, k: kL, dash: [4, 4] })
  }
  if (showRatio && kR > 0.5) {
    const raw = x.s('ratio', '3333').trim()
    const s2 = /^[\d.,]+$/.test(raw) ? `缩小约 ${raw} 倍` : raw
    const kq = x.k(0.75 + shrinkSec * 0.7 + 0.5, 0.4, E.outBack)
    tag(x, chain(mF, mT((bx + sxF) / 2, -S * 0.55, z - S * 0.3), mS(Math.max(0.01, kq))), s2, 0, 0, 0, fs * 1.15, { weight: 900, bg: pal.acc, color: '#06101F', layer: 6 })
  }
}

// ── core-compare CPU 大核 vs GPU 小核 ───────────────────────────────

function coreCompare(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const nBig = Math.round(clamp(x.n('bigCores', 8), 2, 32))
  const nSmall = Math.round(clamp(x.n('smallCores', 1024), 64, 4096))
  const wave = clamp(x.n('wave', 1), 0.2, 3)
  const hs = Math.max(fsMin(x) * 1.25, Math.min(fh * 0.09, fw * 0.06))
  slab(x, root, fw, fh, (g, w, h) => {
    headText(x, g, w, h, x.s('title', 'CPU vs GPU'), { size: hs })
  })
  const top = -fh / 2 + Math.min(fw, fh) * 0.07 + hs * 1.6
  const horiz = fw / fh >= 1.1
  const fs = Math.max(fsMin(x), Math.min(fw * 0.034, fh * 0.05))
  const avH = fh / 2 - top
  const pw = horiz ? fw * 0.4 : Math.min(fw * 0.7, avH * 0.62)
  const pd = pw * 0.66
  const kUp = x.k(0.15, 0.8, E.outBack)
  const ang = 8 + 46 * kUp
  const projH = pd * Math.sin((ang * Math.PI) / 180)
  const spots: Array<{ cx: number; cy: number }> = horiz
    ? [{ cx: -fw * 0.23, cy: top + avH * 0.42 }, { cx: fw * 0.23, cy: top + avH * 0.42 }]
    : [{ cx: 0, cy: top + avH * 0.22 }, { cx: 0, cy: top + avH * 0.7 }]
  const t0 = 0.8
  spots.forEach((p, side) => {
    const m = chain(root, mT(p.cx, p.cy, -pd * 0.6), mDown(ang))
    const ph = pw * 0.05
    if (side === 0) {
      sc.box(m, 0, 0, 0, pw, ph, pd, { fill: tone(x, '#1B2A44', '#B9C4D2'), top: { fill: tone(x, '#22344F', '#E1E6EE'), edge: rgba(pal.acc2, 0.6), edgeW: 1 }, layer: 2 })
      const cols = Math.max(1, Math.ceil(Math.sqrt((nBig * pw) / pd)))
      const rows = Math.ceil(nBig / cols)
      const cw = (pw * 0.84) / cols
      const cd = (pd * 0.8) / rows
      for (let i = 0; i < nBig; i += 1) {
        const c = i % cols
        const r = Math.floor(i / cols)
        const k = x.k(t0 + i * (1.2 / nBig) / wave, 0.3)
        const hc = ph * (0.6 + 1.4 * k)
        sc.box(m, -pw * 0.42 + cw * (c + 0.5), -ph / 2 - hc / 2, -pd * 0.4 + cd * (r + 0.5), cw * 0.84, hc, cd * 0.84, {
          fill: mixColor(tone(x, '#2A3D5C', '#9AA8BC'), pal.acc2, k * 0.6),
          top: { fill: mixColor(tone(x, '#33496B', '#C7D0DC'), pal.acc2, k), glow: k > 0.6 ? pal.acc2 : undefined, glowA: k - 0.6, glowBlur: 12 * x.U },
          layer: 3
        })
      }
    } else {
      const cols = Math.max(1, Math.ceil(Math.sqrt((nSmall * pw) / pd)))
      const rows = Math.ceil(nSmall / cols)
      const front = (x.T - t0) * wave * 0.9
      sc.box(m, 0, 0, 0, pw, ph, pd, {
        fill: tone(x, '#1B2A44', '#B9C4D2'),
        layer: 2,
        top: {
          fill: tone(x, '#22344F', '#E1E6EE'),
          edge: rgba(pal.acc, 0.6),
          edgeW: 1,
          tex: (g, w, h) => {
            g.fillStyle = tone(x, '#14223A', '#D9DFE8')
            g.fillRect(0, 0, w, h)
            const cw = (w * 0.9) / cols
            const ch = (h * 0.86) / rows
            const off = tone(x, '#2A3D5C', '#A9B5C5')
            for (let i = 0; i < nSmall; i += 1) {
              const c = i % cols
              const r = Math.floor(i / cols)
              const u = (c / cols + r / rows) / 2
              const lit = c01((front - u) * 5)
              const pulse = lit >= 1 ? 0.85 + 0.15 * Math.sin(x.T * 5 - u * 12) : lit
              g.fillStyle = lit > 0 ? mixColor(off, pal.acc, pulse) : off
              g.fillRect(w * 0.05 + cw * c + cw * 0.12, h * 0.07 + ch * r + ch * 0.12, cw * 0.76, ch * 0.76)
            }
          }
        }
      })
    }
    const label = side === 0 ? x.s('left', 'CPU · 少量强核心') : x.s('right', 'GPU · 成千上万小核心')
    const num = side === 0 ? `${nBig} 个核心` : `${fmtNum(nSmall)} 个核心`
    const kL = x.k(t0 + 1.0, 0.4)
    if (kL > 0.01) {
      const mt = chain(root, mT(p.cx, p.cy + projH / 2 + fs * 1.3, -pd * 0.8))
      tag(x, mt, `${label}\n${num}`, 0, 0, 0, fs, { alpha: kL, color: side === 0 ? pal.acc2Ink : pal.accInk, border: rgba(side === 0 ? pal.acc2 : pal.acc, 0.7), maxW: pw * 1.05 })
    }
  })
}

export const CHIP_A_CARDS: TfCard[] = [
  {
    id: 'wafer-spin',
    cn: '晶圆切芯片',
    cat: 'tf-chip',
    family: 'tech',
    sec: 6,
    still: 2.5,
    aspect: [0.6, 2.4],
    alpha: true,
    fit: 'wide',
    tags: ['晶圆', '代工', '制程', '台积电', '纳米', '芯片制造', '产能', '切割', 'HBM 晶圆'],
    note: '口播说到晶圆、代工、一片晶圆切出很多芯片、产能吃晶圆时用：晶圆平放旋转停住，一格芯片升起翻到正面，亮出芯片名。',
    uses: ['logo'],
    defaults: { yaw: 14, pitch: 6, appear: 'tip', logo: 'tsmc' },
    layout: 'host-stack',
    params: [
      T('title', '标题', '台积电 3 纳米'),
      T('sub', '副标题', 'Rubin GPU 代工'),
      T('chipLabel', '升起那颗芯片上的字', 'Rubin'),
      R('spin', '晶圆开始时的转速', 'anim', 0, 2, 0.05, 0.6, '圈/秒'),
      R('dies', '每排芯片格数', 'look', 6, 30, 1, 14),
      R('pickRow', '抬出的格子（前后位置，0 = 最远）', 'look', 0, 1, 0.05, 0.35),
      R('pickCol', '抬出的格子（左右位置，0 = 最左）', 'look', 0, 1, 0.05, 0.65),
      R('tilt', '晶圆倾角（90 = 正对镜头）', 'look', 20, 85, 1, 58, '°')
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.2, sfx: 'scroll', gain: -18 },
      { at: 1.5, sfx: 'reveal', gain: -14 },
      { at: 2.4, sfx: 'ding', gain: -16 }
    ],
    draw: waferSpin
  },
  {
    id: 'gpu-board',
    cn: '加速卡爆炸图',
    cat: 'tf-chip',
    family: 'tech',
    sec: 6,
    still: 2.3,
    aspect: [0.6, 2.4],
    alpha: true,
    fit: 'wide',
    tags: ['加速卡', 'GPU', '显卡', 'H100', 'Rubin', 'Blackwell', '爆炸图', '散热', 'HBM', '数据中心芯片', '拆开'],
    note: '口播说到某一款数据中心 GPU / 加速卡由哪几部分组成（芯片、HBM 显存、散热、电路板）时用：整卡斜放，各层沿竖直方向拉开，每层引出名字。',
    uses: ['logo', 'dof'],
    defaults: { yaw: 10, pitch: 6, appear: 'fly', logo: 'nvidia' },
    layout: 'host-floor',
    params: [
      T('title', '标题（卡名）', 'H100'),
      T('sub', '副标题（规格）', '800 亿晶体管 · 80GB HBM3'),
      T('layers', '各层名字（从上到下，逗号分开）', '散热片,GPU 芯片,HBM 显存,电路板'),
      R('layerCount', '显示几层', 'look', 2, 6, 1, 4),
      R('gap', '拉开的间距', 'look', 0.2, 2, 0.05, 1),
      Sel('labelSide', '名字标在哪边', 'look', 'right', [
        ['right', '右边'],
        ['left', '左边']
      ]),
      R('explodeSec', '拆开用时', 'anim', 0.3, 3, 0.05, 1.2, '秒')
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.4, sfx: 'data-transfer', gain: -16 },
      { at: 1.4, sfx: 'tick', gain: -14 },
      { at: 2.0, sfx: 'reveal', gain: -16 }
    ],
    draw: gpuBoard
  },
  {
    id: 'transistor-scale',
    cn: '晶体管数量对数塔',
    cat: 'tf-chip',
    family: 'tech',
    sec: 6,
    still: 2.3,
    aspect: [0.8, 2.4],
    alpha: true,
    fit: 'wide',
    tags: ['晶体管', '数量', '对数', '摩尔', '亿个', '芯片规模', '4004', 'B200', 'Rubin', '翻了多少倍'],
    note: '口播说到几款芯片的晶体管数量、差了几个数量级时用：一排立体柱按对数刻度依次长高，柱顶数字滚到，最高那根冲顶发光。',
    defaults: { yaw: 12, pitch: 6, appear: 'swing' },
    layout: 'split-push',
    params: [
      T('title', '标题', '晶体管数量'),
      T('items', '各项（名字,数量｜…）', 'Intel 4004,2300|H100,80000000000|B200,208000000000|Rubin,336000000000'),
      T('unit', '单位', '个'),
      B('log', '高度按对数刻度', 'look', true),
      R('barW', '柱宽', 'look', 0.15, 0.9, 0.05, 0.55),
      R('growSec', '全部长高用时', 'anim', 0.3, 4, 0.05, 1.6, '秒'),
      B('showGrid', '显示刻度线', 'look', true)
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.35, sfx: 'riser', gain: -18 },
      { at: 1.95, sfx: 'sci-powerup', gain: -14 }
    ],
    draw: transistorScale
  },
  {
    id: 'node-shrink',
    cn: '制程缩小对比',
    cat: 'tf-chip',
    family: 'tech',
    sec: 6,
    still: 2.6,
    aspect: [0.8, 2.4],
    alpha: true,
    fit: 'wide',
    tags: ['制程', '纳米', '微米', '工艺', '缩小', '先进制程', '3 纳米', '尺寸'],
    note: '口播说到制程从几微米缩到几纳米、芯片越做越小时用：大芯片先立起，小芯片从里面缩出来挪到旁边，比例尺伸开，标出缩小倍数。',
    defaults: { yaw: 12, pitch: 6, appear: 'tip' },
    layout: 'hologram',
    params: [
      T('title', '标题', '制程缩小'),
      T('left', '大芯片的字（左）', '4004 · 10 微米'),
      T('right', '小芯片的字（右）', 'Rubin · 3 纳米'),
      { ...T('ratio', '缩小倍数（只写数字自动加「缩小约…倍」）', '3333'), when: [{ key: 'showRatio', is: [true] }] },
      B('showRatio', '显示缩小倍数', 'look', true),
      R('shrinkSec', '缩小用时', 'anim', 0.3, 3, 0.05, 1.2, '秒'),
      R('gap', '两块芯片的间距', 'look', 0.3, 1.6, 0.05, 1),
      R('rulerTicks', '比例尺刻度数', 'look', 3, 20, 1, 10)
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.8, sfx: 'data', gain: -16 },
      { at: 2.0, sfx: 'scroll', gain: -18 },
      { at: 2.5, sfx: 'ding', gain: -16 }
    ],
    draw: nodeShrink
  },
  {
    id: 'core-compare',
    cn: 'CPU 大核 vs GPU 小核',
    cat: 'tf-chip',
    family: 'tech',
    sec: 6,
    still: 2.3,
    aspect: [0.6, 2.4],
    alpha: true,
    fit: 'wide',
    tags: ['CPU', 'GPU', '核心', '大核', '小核', '并行', '区别', '不同', '同时算'],
    note: '口播对比 CPU 和 GPU、几个大核心 vs 成千上万小核心时用：两块芯片一起翻上来，左边大核一个个亮，右边小核像波浪一样成片亮起。',
    defaults: { yaw: 10, pitch: 6, appear: 'swing' },
    layout: 'split-diagonal',
    params: [
      T('title', '标题', 'CPU vs GPU'),
      T('left', '左边芯片的说明', 'CPU · 少量强核心'),
      T('right', '右边芯片的说明', 'GPU · 成千上万小核心'),
      R('bigCores', '大核数', 'look', 2, 32, 1, 8),
      R('smallCores', '小核数', 'look', 64, 4096, 16, 1024),
      R('wave', '亮起的速度', 'anim', 0.2, 3, 0.05, 1)
    ],
    sounds: [
      { at: 0.1, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.8, sfx: 'computer', gain: -16 },
      { at: 1.8, sfx: 'electric-charge', gain: -16 }
    ],
    draw: coreCompare
  }
]
