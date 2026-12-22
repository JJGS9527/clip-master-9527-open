/**
 * 风格18「3D 科技金融卡」· 芯片与算力（tf-chip）第三部分：cuda-stack flops-meter datacenter-rack nvlink-mesh power-bar fab-flow（FEAT-005）。
 */
import { E, clamp, hash, mixColor, rgba } from './motionLib/kit'
import { B, C, R, Sel, T } from './fxWgKit'
import { c01, chain, fmtNum, headText, mRy, mRz, mT, numOf, slab, txt, type TfCard, type Tx } from './fxEb7TfKit'
import { at, barsCard, blk, boltPts, flatQuad, floor, fsMin, headCard, mDown, names, prism, split2, tone } from './fxEb7TfPart5'

// ── cuda-stack CUDA 软件栈层叠 ──────────────────────────────────────

function cudaStack(x: Tx): void {
  const { pal, root } = x
  const sp = split2(x, 0.36, 1.15)
  headCard(x, at(root, sp.head), sp.head.w, sp.head.h, x.s('title', 'CUDA 生态'), { sub: x.s('sub', '2006 年推出') })
  const L = names(x, 'layers', 'GPU 硬件,CUDA 驱动,cuDNN / TensorRT,PyTorch 等框架,AI 应用').slice(0, 8)
  const n = Math.max(1, L.length)
  const gapK = clamp(x.n('gap', 0.5), 0, 1.5)
  const stackSec = clamp(x.n('stackSec', 1.6), 0.3, 4)
  const tilt = clamp(x.n('tilt', 32), 10, 60)
  const hl = Math.round(clamp(x.n('highlight', 0), 0, 8))
  const hi = hl <= 0 ? n - 1 : Math.min(n - 1, hl - 1)
  const b = sp.body
  const pw = b.w * 0.86
  const pd = Math.min(pw * 0.42, b.h * 0.5)
  const unit = (b.h * 0.78) / (n * (1 + gapK) + 0.6)
  const pt = Math.max(fsMin(x) * 1.9, unit)
  const step = pt * (1 + gapK)
  const m = chain(at(root, b, -pd * 0.4), mDown(tilt), mRy(-12))
  const kH = x.k(0.25 + stackSec + 0.2, 0.45)
  for (let i = 0; i < n; i += 1) {
    const k = x.k(0.25 + (i * stackSec) / n, Math.min(0.6, (stackSec / n) * 1.6), E.outBack)
    if (k <= 0.001) continue
    const yRest = ((n - 1) / 2) * step - i * step
    const y = yRest - (1 - k) * step * 2.5
    const isHi = i === hi
    const u = n > 1 ? i / (n - 1) : 0
    const col = isHi ? mixColor(tone(x, '#1E3354', '#5B7BA6'), pal.acc, kH) : mixColor(tone(x, '#1E3354', '#5B7BA6'), pal.acc2, 0.25 + u * 0.35)
    blk(x, m, 0, y, 0, pw * (1 - u * 0.08), pt, pd, col, {
      text: L[i],
      alpha: c01(k * 1.6),
      glow: isHi && kH > 0.01 ? pal.acc : undefined,
      glowA: kH,
      edge: rgba(pal.acc, 0.35),
      layer: 2,
      sub: i
    })
  }
}

// ── flops-meter 算力刻度盘 ──────────────────────────────────────────

function flopsMeter(x: Tx): void {
  const { sc, pal, root } = x
  const sp = split2(x, 0.42, 1.15)
  const value = Math.max(0, x.n('value', 50))
  const max = Math.max(1e-6, x.n('max', 60))
  const ticks = Math.round(clamp(x.n('ticks', 12), 4, 24))
  const sweepSec = clamp(x.n('sweepSec', 1.4), 0.3, 3)
  const over = clamp(x.n('overshoot', 0.08), 0, 0.3)
  const u = c01((x.T - 0.45) / sweepSec)
  const val = value * (E.out3(u) + over * Math.sin(Math.PI * u) * u)
  const dec = Number.isInteger(value) ? 0 : 1
  headCard(x, at(root, sp.head), sp.head.w, sp.head.h, x.s('title', 'Rubin 推理算力'), { big: fmtNum(value, dec), kBig: E.out3(u), bigUnit: x.s('unit', 'PFLOPS（FP4）') })
  const b = sp.body
  const r = Math.min(b.w, b.h) * 0.46
  const mD = chain(at(root, b, -r * 0.15), mRy(sp.horiz ? -16 : 0))
  const a0 = 135
  const sweep = 270
  const frac = clamp(val / max, 0, 1.08)
  sc.cyl(mD, 0, 0, r * 0.07, r, r * 0.14, { fill: tone(x, '#24344F', '#B9C4D2'), front: { fill: tone(x, '#0D1A2E', '#F4F6FA') }, layer: 1 }, { axis: 'z', n: 40 })
  const fsT = Math.max(fsMin(x) * 0.9, r * 0.09)
  sc.quad(mD, -r, -r, -0.8, r * 2, r * 2, {
    layer: 2,
    flat: true,
    texBg: tone(x, '#0D1A2E', '#F4F6FA'),
    tex: (g, w) => {
      const R0 = w / 2
      g.save()
      g.translate(R0, R0)
      const rad = (d: number): number => (d * Math.PI) / 180
      g.lineCap = 'round'
      g.strokeStyle = pal.line
      g.lineWidth = R0 * 0.07
      g.beginPath()
      g.arc(0, 0, R0 * 0.8, rad(a0), rad(a0 + sweep))
      g.stroke()
      const gr = g.createLinearGradient(-R0, 0, R0, 0)
      gr.addColorStop(0, pal.acc2)
      gr.addColorStop(1, pal.acc)
      g.strokeStyle = gr
      if (frac > 0.002) {
        g.beginPath()
        g.arc(0, 0, R0 * 0.8, rad(a0), rad(a0 + sweep * Math.min(1, frac)))
        g.stroke()
      }
      for (let i = 0; i <= ticks; i += 1) {
        const a = rad(a0 + (sweep * i) / ticks)
        const major = i % Math.max(1, Math.round(ticks / 6)) === 0 || i === ticks
        g.strokeStyle = major ? pal.ink : pal.mute
        g.lineWidth = R0 * (major ? 0.022 : 0.012)
        g.beginPath()
        g.moveTo(Math.cos(a) * R0 * 0.9, Math.sin(a) * R0 * 0.9)
        g.lineTo(Math.cos(a) * R0 * (major ? 0.99 : 0.95), Math.sin(a) * R0 * (major ? 0.99 : 0.95))
        g.stroke()
        if (major) {
          const vv = (max * i) / ticks
          txt(g, fmtNum(vv, vv % 1 ? 1 : 0), Math.cos(a) * R0 * 0.6, Math.sin(a) * R0 * 0.6, { size: fsT * (R0 / r), weight: 700, fam: 'num', color: pal.sub, align: 'center' })
        }
      }
      g.restore()
    }
  })
  const ang = a0 + sweep * Math.min(1.06, frac)
  const mN = chain(mD, mT(0, 0, -r * 0.06), mRz(ang))
  sc.box(mN, r * 0.3, 0, 0, r * 0.82, r * 0.045, r * 0.04, { fill: pal.acc, front: { fill: mixColor(pal.acc, '#FFFFFF', 0.2), glow: pal.acc, glowA: 0.7, glowBlur: 14 * x.U }, layer: 3 })
  sc.cyl(mD, 0, 0, -r * 0.08, r * 0.1, r * 0.08, { fill: tone(x, '#3A4C6B', '#8794A8'), front: { fill: tone(x, '#55698C', '#C5CEDA') }, layer: 4 }, { axis: 'z', n: 20 })
}

// ── datacenter-rack 机柜推进 ─────────────────────────────────────────

function rackShell(x: Tx, m: number[], rw: number, rh: number, rd: number, blur: number): void {
  x.sc.box(m, 0, 0, rd / 2, rw, rh, rd, { fill: tone(x, '#18233A', '#8C98AB'), front: { fill: tone(x, '#0A111F', '#4A5568') }, top: { fill: tone(x, '#253552', '#B3BDCB') }, layer: 1, blur })
}

function datacenterRack(x: Tx): void {
  const { sc, pal, root } = x
  const sp = split2(x, 0.44, 1.0)
  const value = Math.max(0, x.n('value', 72))
  const kV = x.k(0.6, 1.4)
  headCard(x, at(root, sp.head), sp.head.w, sp.head.h, x.s('title', 'Vera Rubin NVL72'), { sub: x.s('sub', '一柜 72 颗 GPU'), logo: true, big: fmtNum(value), kBig: kV, bigUnit: x.s('valueUnit', '颗 GPU') })
  const units = Math.round(clamp(x.n('units', 18), 6, 24))
  const slideSec = clamp(x.n('slideSec', 1.4), 0.3, 4)
  const blink = clamp(x.n('blink', 1), 0, 4)
  const racks = Math.round(clamp(x.n('racks', 3), 1, 3))
  const b = sp.body
  const rh = b.h * 0.92
  const rw = Math.min(b.w * (racks > 1 ? 0.42 : 0.6), rh * 0.46)
  const rd = rw * 0.9
  const kIn = x.k(0.02, 0.7, E.out3)
  const mR = chain(at(root, b, (1 - kIn) * rd * 3 + rd * 0.1), mRy(-22))
  for (let j = 1; j < racks; j += 1) {
    const sgn = j % 2 ? -1 : 1
    const mO = chain(mR, mT(sgn * rw * 1.12, 0, rd * 0.8))
    rackShell(x, mO, rw, rh, rd, x.dof(0.7))
    sc.quad(mO, -rw * 0.45, -rh * 0.46, -0.6, rw * 0.9, rh * 0.92, {
      layer: 2,
      flat: true,
      blur: x.dof(0.7),
      tex: (g, w, h) => {
        for (let i = 0; i < units; i += 1) {
          const y = (h * (i + 0.5)) / units
          g.fillStyle = tone(x, '#121C30', '#5E6A7E')
          g.fillRect(w * 0.04, y - h / units * 0.38, w * 0.92, (h / units) * 0.76)
          g.fillStyle = rgba(pal.acc, 0.8)
          g.fillRect(w * 0.82, y - h * 0.006, w * 0.06, h * 0.012)
        }
      }
    })
  }
  rackShell(x, mR, rw, rh, rd, 0)
  const uh = (rh * 0.94) / units
  for (let i = 0; i < units; i += 1) {
    const k = x.k(0.6 + (i * slideSec) / units, 0.35, E.outBack)
    const d = rd * 0.16
    const y = -rh * 0.47 + uh * (i + 0.5)
    const on = k > 0.6 ? (blink <= 0 ? 1 : 0.45 + 0.55 * Math.max(0, Math.sin(x.T * blink * Math.PI * 2 + i * 1.7))) : 0
    sc.box(mR, 0, y, -d / 2 + d * 0.6 - k * d * 0.9, rw * 0.9, uh * 0.8, d, {
      fill: tone(x, '#22314C', '#7D8AA0'),
      layer: 2,
      front: {
        fill: tone(x, '#111B2E', '#3E4A5E'),
        tex: (g, w, h) => {
          g.fillStyle = tone(x, '#111B2E', '#3E4A5E')
          g.fillRect(0, 0, w, h)
          g.fillStyle = tone(x, '#1B2842', '#56637A')
          for (let s = 0; s < 8; s += 1) g.fillRect(w * (0.06 + s * 0.085), h * 0.25, w * 0.06, h * 0.5)
          g.fillStyle = mixColor(tone(x, '#24344F', '#6B778C'), pal.acc, on)
          g.fillRect(w * 0.8, h * 0.3, w * 0.05, h * 0.4)
          g.fillStyle = mixColor(tone(x, '#24344F', '#6B778C'), pal.acc2, on * 0.9)
          g.fillRect(w * 0.88, h * 0.3, w * 0.05, h * 0.4)
        },
        glow: on > 0.8 ? pal.acc : undefined,
        glowA: (on - 0.8) * 2,
        glowBlur: 8 * x.U
      }
    }, { sub: i })
  }
}

// ── nvlink-mesh 多卡互连光点 ────────────────────────────────────────

function nvlinkMesh(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const n = Math.round(clamp(x.n('nodes', 8), 4, 16))
  const mode = x.s('links', 'full')
  const speed = clamp(x.n('pulseSpeed', 1), 0.2, 3)
  const ringK = clamp(x.n('ringR', 0.8), 0.5, 1)
  const hs = Math.max(fsMin(x) * 1.3, Math.min(fw * 0.055, fh * 0.075))
  const bdH = hs * 2.4
  const bdW = Math.min(fw, hs * 14)
  slab(x, chain(root, mT(0, -fh / 2 + bdH / 2, 0)), bdW, bdH, (g, w, h) => {
    headText(x, g, w, h, x.s('title', '像一台机器一样协同'), { size: hs })
  }, { layer: 6 })
  const Rr = Math.min(fw * 0.4, fh * 0.75) * ringK
  const mP = chain(root, mT(0, fh * 0.14, -Rr * 0.2), mDown(56))
  flatQuad(x, mP, 0, 0, 0, Rr * 2.5, Rr * 2.5, {
    layer: 1,
    flat: true,
    tex: (g, w) => {
      const R0 = w / 2
      const gr = g.createRadialGradient(R0, R0, 0, R0, R0, R0)
      gr.addColorStop(0, rgba(pal.acc, pal.dark ? 0.32 : 0.28))
      gr.addColorStop(0.7, rgba(pal.acc2, 0.12))
      gr.addColorStop(1, rgba(pal.acc2, 0))
      g.fillStyle = gr
      g.fillRect(0, 0, w, w)
      // 台面网格（跟卡面网格纹一起调）
      const gk = clamp(x.n('grid', 0.5), 0, 1.5)
      if (gk > 0.01) {
        g.strokeStyle = rgba(pal.acc, 0.3 * gk)
        g.lineWidth = Math.max(1, w * 0.003)
        g.beginPath()
        for (let i = 1; i < 12; i += 1) {
          g.moveTo((w * i) / 12, 0)
          g.lineTo((w * i) / 12, w)
          g.moveTo(0, (w * i) / 12)
          g.lineTo(w, (w * i) / 12)
        }
        g.stroke()
      }
      g.strokeStyle = rgba(pal.acc, 0.45)
      g.lineWidth = Math.max(1, w * 0.004)
      for (const f of [0.32, 0.56, 0.8]) {
        g.beginPath()
        g.arc(R0, R0, R0 * f, 0, Math.PI * 2)
        g.stroke()
      }
    }
  })
  const nb = Math.max(fsMin(x) * 2.2, Math.min(Rr * 0.42, (Rr * 4.4) / n))
  const label = x.s('label', 'GPU')
  const pos: Array<[number, number]> = []
  for (let i = 0; i < n; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / n
    pos.push([Rr * Math.cos(a), Rr * Math.sin(a)])
  }
  const tNodes = 0.25 + n * 0.07
  for (let i = 0; i < n; i += 1) {
    const k = x.k(0.2 + i * 0.07, 0.4, E.outBack)
    if (k <= 0.001) continue
    blk(x, mP, pos[i][0], -nb * 0.22 - (1 - k) * nb * 2.2, pos[i][1], nb, nb * 0.44, nb, mixColor(tone(x, '#1E3354', '#3E5F8C'), pal.acc, 0.25), { text: label, on: 'top', fam: 'num', alpha: c01(k * 1.5), layer: 3, sub: -pos[i][1] })
  }
  const hub = mode === 'star'
  if (hub) {
    const k = x.k(tNodes, 0.4, E.outBack)
    if (k > 0.001) blk(x, mP, 0, -nb * 0.3 - (1 - k) * nb * 2, 0, nb * 1.5, nb * 0.6, nb * 1.5, mixColor(tone(x, '#2B1E54', '#6A4FB0'), pal.acc2, 0.4), { text: x.s('hub', 'NVSwitch'), on: 'top', alpha: c01(k * 1.5), layer: 3, glow: pal.acc2, glowA: 0.6 })
  }
  const pairs: Array<[number[], number[]]> = []
  const P3 = (i: number): number[] => [pos[i][0], -nb * 0.3, pos[i][1]]
  if (hub) for (let i = 0; i < n; i += 1) pairs.push([P3(i), [0, -nb * 0.3, 0]])
  else if (mode === 'ring') for (let i = 0; i < n; i += 1) pairs.push([P3(i), P3((i + 1) % n)])
  else for (let i = 0; i < n; i += 1) for (let j = i + 1; j < n; j += 1) pairs.push([P3(i), P3(j)])
  const kL = x.k(tNodes + 0.1, 0.6)
  const lw = Math.max(1.2, 1.8 * x.U)
  pairs.forEach(([a, b], idx) => {
    sc.line(mP, [a as [number, number, number], b as [number, number, number]], rgba(pal.acc, 0.55), lw, { layer: 2, k: kL })
    if (kL < 0.95) return
    const f = (x.T * speed * 0.6 + hash(idx, 3)) % 1
    const f1 = Math.min(1, f + 0.09)
    const L = (u: number): [number, number, number] => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]
    sc.line(mP, [L(f), L(f1)], mixColor(pal.acc, '#FFFFFF', 0.55), lw * 2.4, { layer: 2, glow: 12 * x.U, noFit: true })
  })
}

// ── power-bar 功耗柱 + 闪电 ─────────────────────────────────────────

function powerBar(x: Tx): void {
  const unit = x.s('unit', '瓦')
  const bolt = x.b('bolt', true)
  const boltColor = x.s('boltColor', '#FFD23F')
  const flicker = clamp(x.n('flicker', 2), 0, 8)
  const growSec = clamp(x.n('growSec', 1.8), 0.3, 4)
  const items = x.list('items', '桌面 CPU,125|H100,700|NVL72 整柜,120000').map((f) => ({ name: f[0] ?? '', v: Math.max(0, numOf(f[1], 0)) }))
  const n = Math.max(1, items.filter((it) => it.name || it.v > 0).slice(0, 8).length)
  barsCard(x, {
    title: x.s('title', '耗电和散热'),
    unit,
    items,
    log: x.b('log', true),
    barK: clamp(x.n('barW', 0.5), 0.15, 0.9),
    growSec,
    grid: false,
    style: 'energy',
    seq: true,
    fmt: (v) => `${fmtNum(v)} ${unit}`,
    onTop: (mF, i, sx, top, z, bw, kG, isMax) => {
      if (!bolt) return
      const tEnd = 0.3 + ((i + 1) * growSec) / n
      const flash = c01(1 - Math.abs(x.T - tEnd) / 0.25)
      const fl = flicker > 0 ? 0.55 + 0.45 * Math.max(0, Math.sin(x.T * flicker * Math.PI * 2 + i)) : 1
      const a = isMax && kG > 0.99 ? Math.max(flash, fl) : flash
      if (a <= 0.01) return
      const h = bw * 0.62
      prism(x, mF, boltPts(h), sx, top + h * 0.62, z - bw * 0.5, h * 0.12, boltColor, { alpha: a, glow: 18 * x.U * a, layer: 6 })
    }
  })
}

// ── fab-flow 芯片制造流水线 ─────────────────────────────────────────

function fabFlow(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const steps = names(x, 'steps', '设计,光刻,刻蚀,封装,测试').slice(0, 7)
  const n = Math.max(1, steps.length)
  const moveSec = clamp(x.n('moveSec', 2.6), 0.6, 6)
  const beltAng = clamp(x.n('beltAngle', 14), -30, 30)
  const hs = Math.max(fsMin(x) * 1.25, Math.min(fh * 0.09, fw * 0.065))
  const bdH = hs * 2.6
  slab(x, chain(root, mT(0, -fh / 2 + bdH / 2, 0)), fw, bdH, (g, w, h) => {
    headText(x, g, w, h, x.s('title', '芯片怎么做出来'), { size: hs })
  })
  const floorD = fh * 0.62
  const floorY = fh * 0.3
  const mF = chain(root, mT(0, floorY, -floorD * 0.05), mDown(30))
  floor(x, mF, 0, 0, -floorD / 2, fw, floorD)
  const Lb = fw * 0.84
  const wb = floorD * 0.26
  const mB = chain(mF, mT(0, 0, -floorD * 0.45), mRy(beltAng))
  const hb = wb * 0.12
  const kIn = x.k(0.1, 0.5)
  const scroll = (x.T * 0.6) % 1
  sc.box(mB, 0, -hb / 2, 0, Lb * Math.max(0.01, kIn), hb, wb, {
    fill: tone(x, '#1A2740', '#8E9AAE'),
    layer: 2,
    top: {
      fill: tone(x, '#22324F', '#B5BFCD'),
      tex: (g, w, h) => {
        g.fillStyle = tone(x, '#1C2A44', '#A9B4C4')
        g.fillRect(0, 0, w, h)
        g.fillStyle = rgba(pal.acc, 0.35)
        const k = 24
        for (let i = -1; i < k; i += 1) g.fillRect(((i + scroll) * w) / k, 0, (w * 0.3) / k, h)
      }
    }
  })
  const sp = Lb / n
  const p = E.io2(c01((x.T - 0.6) / moveSec))
  const xs = (i: number): number => -Lb / 2 + sp * (i + 0.5)
  const wx = xs(0) + (xs(n - 1) - xs(0)) * p
  const fs = Math.max(fsMin(x), Math.min(sp * 0.2, fh * 0.075))
  const sh = Math.max(fs * 3, fh * 0.26)
  for (let i = 0; i < n; i += 1) {
    const k = x.k(0.2 + i * 0.1, 0.4, E.outBack)
    if (k <= 0.001) continue
    const lit = x.T > 0.6 && wx >= xs(i) - sp * 0.3 ? 1 : 0
    const col = lit ? mixColor(tone(x, '#1E3354', '#4E6E9A'), pal.acc, 0.55) : tone(x, '#1E3354', '#4E6E9A')
    blk(x, mB, xs(i), -hb - (sh * k) / 2, wb * 0.9, sp * 0.7, sh * k, wb * 0.6, col, {
      text: steps[i],
      small: `0${i + 1}`,
      glow: lit ? pal.acc : undefined,
      glowA: lit * 0.7,
      layer: 2,
      sub: i
    })
  }
  const kEnd = x.k(0.6 + moveSec, 0.45, E.outBack)
  const wr = wb * 0.3
  if (kEnd < 0.5 && x.T > 0.4) sc.cyl(mB, wx, -hb - wr * 0.06, 0, wr, wr * 0.12, { fill: tone(x, '#8C9BB3', '#7D8AA0'), top: { fill: mixColor('#C9D3E2', pal.acc2, 0.4), glow: pal.acc, glowA: 0.5, glowBlur: 12 * x.U }, layer: 3 }, { axis: 'y', n: 26 })
  if (kEnd >= 0.01) {
    const cs = wr * 1.5 * Math.max(0.01, kEnd)
    blk(x, mB, wx, -hb - cs * 0.15, 0, cs, cs * 0.3, cs, mixColor('#1D3A5C', pal.acc, 0.3), { glow: pal.acc, glowA: kEnd, layer: 3, topCol: pal.acc })
  }
}

export const CHIP_B_CARDS: TfCard[] = [
  {
    id: 'cuda-stack',
    cn: 'CUDA 软件栈层叠',
    cat: 'tf-chip',
    family: 'tech',
    sec: 6,
    still: 2.4,
    aspect: [0.55, 2.2],
    alpha: true,
    fit: 'tall',
    tags: ['CUDA', '软件栈', '生态', '框架', 'PyTorch', '驱动', '护城河', '分层', '通用计算', '编程'],
    note: '口播说到 CUDA、软件生态、从硬件到应用一层层搭起来时用：底层 GPU 先落下，上面驱动、库、框架、应用一层层叠上去，最上面那层亮起。',
    defaults: { yaw: 14, pitch: 6, appear: 'tip' },
    layout: 'host-panel',
    params: [
      T('title', '标题', 'CUDA 生态'),
      T('sub', '副标题', '2006 年推出'),
      T('layers', '各层（从下到上，逗号分开）', 'GPU 硬件,CUDA 驱动,cuDNN / TensorRT,PyTorch 等框架,AI 应用'),
      R('gap', '层间距（层厚的倍数）', 'look', 0, 1.5, 0.05, 0.5),
      R('stackSec', '全部叠起用时', 'anim', 0.3, 4, 0.05, 1.6, '秒'),
      R('tilt', '俯视角', 'look', 10, 60, 1, 32, '°'),
      R('highlight', '高亮第几层（从下数，0 = 最上层）', 'look', 0, 8, 1, 0)
    ],
    sounds: [
      { at: 0.25, sfx: 'thud', gain: -16 },
      { at: 0.9, sfx: 'tick', gain: -16 },
      { at: 2.05, sfx: 'reveal', gain: -14 }
    ],
    draw: cudaStack
  },
  {
    id: 'flops-meter',
    cn: '算力刻度盘',
    cat: 'tf-chip',
    family: 'tech',
    sec: 6,
    still: 2.1,
    aspect: [0.6, 2.4],
    alpha: true,
    fit: 'any',
    tags: ['算力', 'FLOPS', '每秒', '浮点运算', '推理', '性能', '表盘', 'PFLOPS', '多快'],
    note: '口播说到算力有多少、每秒能算多少次时用：立体表盘侧翻进来，指针从 0 扫到读数（略冲过再回来），读数和单位定住。',
    defaults: { yaw: 14, pitch: 6, appear: 'swing' },
    layout: 'ticker-band',
    params: [
      T('title', '标题', 'Rubin 推理算力'),
      R('value', '读数', 'text', 0, 1000, 0.1, 50),
      T('unit', '单位', 'PFLOPS（FP4）'),
      R('max', '满刻度', 'look', 1, 1000, 1, 60),
      R('ticks', '刻度数', 'look', 4, 24, 1, 12),
      R('sweepSec', '指针扫过去的用时', 'anim', 0.3, 3, 0.05, 1.4, '秒'),
      R('overshoot', '指针冲过头多少', 'anim', 0, 0.3, 0.01, 0.08)
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.45, sfx: 'riser', gain: -18 },
      { at: 1.9, sfx: 'ding', gain: -16 }
    ],
    draw: flopsMeter
  },
  {
    id: 'datacenter-rack',
    cn: '机柜推进',
    cat: 'tf-chip',
    family: 'tech',
    sec: 6,
    still: 2.3,
    aspect: [0.55, 2.2],
    alpha: true,
    fit: 'tall',
    tags: ['机柜', '数据中心', '服务器', 'NVL72', '整柜', '集群', '机房', '一柜', '计算单元'],
    note: '口播说到一整柜服务器、数据中心、一柜装多少颗 GPU 时用：机柜由远推近，一层层服务器抽屉滑出亮灯，旁边数字滚到。',
    uses: ['logo', 'dof'],
    defaults: { yaw: 10, pitch: 4, appear: 'fly', logo: 'nvidia' },
    layout: 'card-wall',
    params: [
      T('title', '标题', 'Vera Rubin NVL72'),
      T('sub', '副标题', '一柜 72 颗 GPU'),
      R('value', '大数字', 'text', 0, 100000, 1, 72),
      T('valueUnit', '大数字后面的字', '颗 GPU'),
      R('units', '机柜层数', 'look', 6, 24, 1, 18),
      R('racks', '并排机柜数', 'look', 1, 3, 1, 3),
      R('slideSec', '抽屉全部滑出用时', 'anim', 0.3, 4, 0.05, 1.4, '秒'),
      R('blink', '指示灯闪烁（0 = 常亮）', 'anim', 0, 4, 0.1, 1, '次/秒')
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -12 },
      { at: 0.6, sfx: 'data-transfer', gain: -16 },
      { at: 1.9, sfx: 'computer', gain: -16 }
    ],
    draw: datacenterRack
  },
  {
    id: 'nvlink-mesh',
    cn: '多卡互连光点',
    cat: 'tf-chip',
    family: 'tech',
    sec: 6,
    still: 1.9,
    aspect: [0.7, 2.2],
    alpha: true,
    fit: 'any',
    tags: ['互连', 'NVLink', '网络', '协同', '多卡', '集群', '连接', '交换', '一台机器'],
    note: '口播说到很多 GPU 连成一台机器、高速互连、网络时用：一圈 GPU 方块落到透视圆台上，连线画出，光点沿线来回跑。',
    defaults: { yaw: 0, pitch: 4, appear: 'scan' },
    layout: 'hologram',
    params: [
      T('title', '标题', '像一台机器一样协同'),
      T('label', '每个方块上的字', 'GPU'),
      R('nodes', '方块数', 'look', 4, 16, 1, 8),
      Sel('links', '连法', 'look', 'full', [
        ['full', '两两全连'],
        ['ring', '连成环'],
        ['star', '都连到中间']
      ]),
      { ...T('hub', '中间交换芯片上的字', 'NVSwitch'), when: [{ key: 'links', is: ['star'] }] },
      R('pulseSpeed', '光点速度', 'anim', 0.2, 3, 0.05, 1),
      R('ringR', '环的大小', 'look', 0.5, 1, 0.02, 0.8)
    ],
    sounds: [
      { at: 0.2, sfx: 'tick', gain: -16 },
      { at: 0.95, sfx: 'electric-charge', gain: -16 },
      { at: 1.7, sfx: 'data', gain: -14 }
    ],
    draw: nvlinkMesh
  },
  {
    id: 'power-bar',
    cn: '功耗柱 + 闪电',
    cat: 'tf-chip',
    family: 'tech',
    sec: 6,
    still: 2.3,
    aspect: [0.8, 2.4],
    alpha: true,
    fit: 'wide',
    tags: ['功耗', '耗电', '电力', '瓦', '千瓦', '散热', '能耗', '电费', '发热'],
    note: '口播说到芯片 / 机柜有多耗电、功耗差多少时用：几根玻璃能量柱一根接一根充能上涨，柱顶闪电闪一下，最高那根的闪电定住。',
    defaults: { yaw: 12, pitch: 6, appear: 'swing' },
    layout: 'split-diagonal',
    params: [
      T('title', '标题', '耗电和散热'),
      T('items', '各项（名字,功耗｜…）', '桌面 CPU,125|H100,700|NVL72 整柜,120000'),
      T('unit', '单位', '瓦'),
      B('log', '高度按对数刻度', 'look', true),
      R('barW', '柱宽', 'look', 0.15, 0.9, 0.05, 0.5),
      R('growSec', '全部充满用时', 'anim', 0.3, 4, 0.05, 1.8, '秒'),
      B('bolt', '柱顶闪电', 'look', true),
      { ...C('boltColor', '闪电颜色', '#FFD23F'), when: [{ key: 'bolt', is: [true] }] },
      { ...R('flicker', '最高那根闪电的闪烁（0 = 常亮）', 'anim', 0, 8, 0.1, 2, '次/秒'), when: [{ key: 'bolt', is: [true] }] }
    ],
    sounds: [
      { at: 0.3, sfx: 'electric-charge', gain: -16 },
      { at: 1.5, sfx: 'sci-powerup', gain: -16 },
      { at: 2.1, sfx: 'thud', gain: -16 }
    ],
    draw: powerBar
  },
  {
    id: 'fab-flow',
    cn: '芯片制造流水线',
    cat: 'tf-chip',
    family: 'tech',
    sec: 6,
    still: 3.3,
    aspect: [0.8, 2.4],
    alpha: true,
    fit: 'wide',
    tags: ['制造', '流程', '光刻', '刻蚀', '封装', '测试', '生产', '工艺', '批量', '流水线'],
    note: '口播说到芯片怎么造出来、制造的几个步骤、批量生产时用：几个工位沿传送带排开，晶圆一路走过去，工位依次亮，到终点变成一颗芯片。',
    defaults: { yaw: 10, pitch: 6, appear: 'swing' },
    layout: 'spotlight',
    params: [
      T('title', '标题', '芯片怎么做出来'),
      T('steps', '工位（逗号分开）', '设计,光刻,刻蚀,封装,测试'),
      R('moveSec', '晶圆走完用时', 'anim', 0.6, 6, 0.1, 2.6, '秒'),
      R('beltAngle', '传送带角度', 'look', -30, 30, 1, 14, '°')
    ],
    sounds: [
      { at: 0.2, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.6, sfx: 'scroll', gain: -18 },
      { at: 3.2, sfx: 'ding', gain: -14 }
    ],
    draw: fabFlow
  }
]
