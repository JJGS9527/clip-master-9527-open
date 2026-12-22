/**
 * 风格18「3D 科技金融卡」· 资金与投资（tf-flow）后 6 张：dividend ipo-bell shareholder-pie burn-rate contract-card vc-map（FEAT-008）。前 6 张在 fxEb7TfFlow.ts。
 * 卡片定义照 fxEb7TfKit.ts 的 TfCard（cat / family / sec / still / fit / tags / note / params / uses / sounds / draw），这个数组已经在 fxEb7Tf.ts 的 CARDS 里并进去了。
 */
import { E, clamp, lerp, mixColor, rgba } from './motionLib/kit'
import { B, C, R, T } from './fxWgKit'
import { c01, chain, fmtDate, fmtNum, headText, mApply, mRotAt, mRx, mS, mT, numOf, rollNum, slab, txt, type Mat, type TfCard, type Tx, type V3 } from './fxEb7TfKit'
import { bcx, bcy, bh, block, board, bw, decOf, pieScene, plateCol, sliceCol, solid, sphere, splitArea, tagBox, tx, ty, type LBox } from './fxEb7TfFinX'

/** 信息栏里竖着排几行字（贴图坐标里画），行高按字号 */
function infoLines(x: Tx, g: CanvasRenderingContext2D, b: LBox, lines: Array<{ s: string; k: number; weight?: number; fam?: 'sans' | 'num'; color?: string; a?: number }>, align: 'left' | 'center' = 'left'): void {
  const W0 = bw(b)
  const H0 = bh(b)
  const base = Math.min(H0 * 0.2, W0 * 0.2)
  const items = lines.filter((l) => l.s)
  const tot = items.reduce((s, l) => s + base * l.k * 1.35, 0)
  let y = ty(x, bcy(b)) - tot / 2
  const x0 = align === 'left' ? tx(x, b.x0) : tx(x, bcx(b))
  for (const l of items) {
    const sz = base * l.k
    txt(g, l.s, x0, y + sz * 0.67, { size: sz, weight: l.weight ?? 700, fam: l.fam ?? 'sans', color: l.color ?? x.pal.ink, align, maxW: W0, a: l.a })
    y += sz * 1.35
  }
}

// ── dividend 分红 ───────────────────────────────────────────────────

function dividend(x: Tx): void {
  const { sc, pal, root, fh } = x
  const value = x.n('value', 0.25)
  const unit = x.s('unit', '美元 / 股')
  const sub = x.s('sub', '')
  const N = Math.round(clamp(x.n('holders', 4), 2, 6))
  const coins = Math.round(clamp(x.n('coins', 12), 3, 40))
  const burst = clamp(x.n('burstSec', 0.9), 0.2, 3)
  const t0 = 0.35
  const flight = 0.5
  const kNum = x.k(t0, burst + flight, E.out2)
  const dec = Math.max(decOf(value), 0)
  let info: LBox | null = null
  const top = board(x, x.s('title', '季度分红'), {
    paint: (g) => {
      if (!info) return
      infoLines(x, g, info, [
        { s: (value * kNum).toFixed(dec), k: 1.9, weight: 900, fam: 'num', color: pal.accInk },
        { s: unit, k: 0.62, weight: 700, color: pal.ink },
        { s: sub, k: 0.46, weight: 500, color: pal.sub }
      ])
    }
  })
  const A = splitArea(x, top, 0.4)
  info = A.info
  const S = A.scene
  const z = -fh * 0.1
  const cubeS = Math.min(bh(S) * 0.34, bw(S) * 0.26)
  const cubeX = bcx(S)
  const cubeY = S.y0 + cubeS * 0.55
  block(x, root, cubeX, cubeY, z, cubeS, cubeS, cubeS, pal.acc, {
    front: (g, w, h) => txt(g, '$', w / 2, h / 2, { size: h * 0.62, weight: 900, fam: 'num', color: '#0B1220', align: 'center', bg: pal.acc }),
    layer: 2,
    glow: 0.4 + 0.4 * Math.sin(x.T * 3) ** 2
  })
  const slot = bw(S) / N
  const hw = Math.min(slot * 0.62, bh(S) * 0.24)
  const hh = hw * 0.62
  const hy = S.y1 - hh / 2
  const coinR = Math.min(hw * 0.26, cubeS * 0.22)
  const coinH = coinR * 0.32
  const hxOf = (i: number): number => S.x0 + slot * (i + 0.5)
  // 地台
  sc.box(root, bcx(S), S.y1 + hh * 0.08, z, bw(S), hh * 0.16, hw * 1.6, { fill: plateCol(x, 0.5), top: { fill: plateCol(x, 0.2) }, layer: 1 })
  for (let i = 0; i < N; i += 1) {
    block(x, root, hxOf(i), hy, z, hw, hh, hw * 0.8, plateCol(x, 0.9), {
      front: (g, w, h) => {
        g.fillStyle = mixColor(pal.acc2, pal.dark ? '#AFC2DC' : '#3A4659', 0.35)
        g.beginPath()
        g.arc(w / 2, h * 0.36, h * 0.15, 0, Math.PI * 2)
        g.fill()
        g.beginPath()
        g.ellipse(w / 2, h * 0.84, h * 0.3, h * 0.24, 0, Math.PI, 0)
        g.fill()
      },
      layer: 2
    })
  }
  const landed = new Array(N).fill(0)
  for (let i = 0; i < coins; i += 1) {
    const h = i % N
    const ts = t0 + (burst * i) / Math.max(1, coins - 1)
    const f = c01((x.T - ts) / flight)
    if (f <= 0) continue
    let p: V3
    let rot = 0
    if (f < 1) {
      const sx = cubeX
      const sy = cubeY - cubeS / 2
      const ex = hxOf(h)
      const ey = hy - hh / 2 - (landed[h] + 0.5) * coinH
      p = [lerp(sx, ex, f), lerp(sy, ey, f) - Math.sin(f * Math.PI) * bh(S) * 0.32, z - Math.sin(f * Math.PI) * cubeS * 0.6]
      rot = f * 540
    } else {
      p = [hxOf(h), hy - hh / 2 - (landed[h] + 0.5) * coinH, z]
      landed[h] += 1
    }
    const m: Mat = chain(root, mT(p[0], p[1], p[2]), mRotAt(0, 0, 0, rot, 0, rot * 0.3))
    sc.cyl(m, 0, 0, 0, coinR, coinH, { fill: mixColor(pal.acc, '#7A5A10', 0.25), top: { fill: mixColor(pal.acc, '#FFFFFF', 0.25) }, layer: 3 }, { n: 16 })
  }
}

// ── ipo-bell 上市敲钟 ───────────────────────────────────────────────

function ipoBell(x: Tx): void {
  const { sc, pal, root, fh } = x
  const swing = clamp(x.n('swingSec', 0.5), 0.15, 2)
  const nRing = Math.round(clamp(x.n('rings', 3), 0, 8))
  const scr = x.s('screenColor', '#0A1830') || '#0A1830'
  const tS = 0.35 + swing
  const kS = x.k(tS, 0.45)
  const top = board(x, x.s('title', 'Anthropic 上市'), {})
  const A = splitArea(x, top, 0.36)
  const Bx = A.info
  const S = A.scene
  const z = -fh * 0.08
  // 交易所大屏
  const sw = bw(S)
  const sh = bh(S)
  const date = x.s('date', '')
  const value = x.s('value', '')
  const sub = x.s('sub', '')
  sc.box(root, bcx(S), bcy(S), z * 0.5, sw, sh, sh * 0.06, {
    fill: mixColor(scr, '#000000', 0.3),
    front: solid(scr, (g, w, h) => {
      g.strokeStyle = rgba(pal.acc, 0.25 + 0.5 * kS)
      g.lineWidth = Math.max(1, h * 0.012)
      g.strokeRect(h * 0.03, h * 0.03, w - h * 0.06, h - h * 0.06)
      // 屏幕扫描线
      g.fillStyle = 'rgba(255,255,255,0.035)'
      for (let y = 0; y < h; y += Math.max(3, h * 0.025)) g.fillRect(0, y, w, Math.max(1, h * 0.008))
      if (kS <= 0.01) {
        txt(g, '• • •', w / 2, h / 2, { size: h * 0.12, weight: 800, color: '#7F93B3', align: 'center', bg: scr })
        return
      }
      const lh = h * 0.2
      const lw = x.logo(g, w / 2, h * 0.24, lh, { align: 'center', maxW: w * 0.7, alpha: kS, mono: '#FFFFFF' })
      txt(g, rollNum(value, kS), w / 2, lw > 0 ? h * 0.5 : h * 0.36, { size: h * 0.17, weight: 900, fam: 'num', color: pal.acc, align: 'center', maxW: w * 0.9, bg: scr, a: kS })
      txt(g, /^\d{4}-\d{1,2}(-\d{1,2})?$/.test(date.trim()) ? fmtDate(date) : date, w / 2, lw > 0 ? h * 0.69 : h * 0.6, { size: h * 0.09, weight: 700, fam: 'num', color: '#FFFFFF', align: 'center', maxW: w * 0.9, bg: scr, a: kS })
      txt(g, sub, w / 2, lw > 0 ? h * 0.84 : h * 0.76, { size: h * 0.075, weight: 600, color: '#C9D6EA', align: 'center', maxW: w * 0.9, bg: scr, a: kS })
    }),
    layer: 1
  })
  // 钟：几段圆柱叠出钟形
  const bH = Math.min(bh(Bx) * 0.72, bw(Bx) * 0.95)
  const bx = bcx(Bx)
  const by1 = Bx.y1
  const prof = [0.16, 0.24, 0.3, 0.34, 0.38, 0.45, 0.5]
  const segH = (bH * 0.78) / prof.length
  const hit = x.T >= tS ? Math.exp(-(x.T - tS) * 5) * Math.sin((x.T - tS) * 40) : 0
  const mBell: Mat = chain(root, mRotAt(bx, by1 - bH, z, 0, 0, hit * 6))
  sc.box(root, bx, by1 - segH * 0.15, z, bH * 0.9, segH * 0.3, bH * 0.5, { fill: plateCol(x, 0.6), top: { fill: plateCol(x, 0.2) }, layer: 1 })
  sc.cyl(mBell, bx, by1 - bH * 0.86, z, bH * 0.06, bH * 0.1, { fill: mixColor(pal.acc, '#000000', 0.25), layer: 2 }, { n: 12 })
  prof.forEach((rk, i) => {
    const cy = by1 - bH * 0.8 + segH * (i + 0.5)
    sc.cyl(mBell, bx, cy, z, bH * rk * 0.55, segH * 1.02, { fill: mixColor(pal.acc, i % 2 ? '#7A5A10' : '#A27A1C', 0.35), top: { fill: mixColor(pal.acc, '#FFFFFF', 0.2) }, glow: kS > 0.01 ? pal.acc : undefined, glowA: 0.4 * kS, layer: 2 }, { n: 20 })
  })
  // 钟锤：绕右上的支点摆过来敲一下再弹回
  const piv: V3 = [bx + bH * 0.5, by1 - bH * 0.98, z - bH * 0.1]
  const kSw = c01((x.T - 0.35) / swing)
  const ang = x.T < tS ? lerp(-55, 0, E.in2(kSw)) : -14 * Math.exp(-(x.T - tS) * 4) * Math.abs(Math.cos((x.T - tS) * 8))
  const mH: Mat = chain(root, mRotAt(piv[0], piv[1], piv[2], 0, 0, ang))
  const armL = bH * 0.62
  sc.box(mH, piv[0], piv[1] + armL / 2, piv[2], bH * 0.035, armL, bH * 0.035, { fill: plateCol(x, 1), layer: 3 })
  sc.cyl(mH, piv[0] - bH * 0.05, piv[1] + armL, piv[2], bH * 0.07, bH * 0.18, { fill: mixColor(pal.acc2, '#000000', 0.2), top: { fill: pal.acc2 }, layer: 3 }, { n: 14 })
  // 声波环
  for (let i = 0; i < nRing; i += 1) {
    const ts = tS + i * 0.16
    const kr = (x.T - ts) / 0.9
    if (kr <= 0 || kr >= 1) continue
    const rr = bH * (0.35 + 0.55 * E.out2(kr))
    const pts: V3[] = []
    for (let j = 0; j <= 36; j += 1) {
      const a = (j / 36) * Math.PI * 2
      pts.push([bx + Math.cos(a) * rr, by1 - bH * 0.45 + Math.sin(a) * rr * 0.9, z - bH * 0.2])
    }
    sc.line(root, pts, pal.acc, Math.max(1.5, bH * 0.02 * (1 - kr)), { layer: 4, alpha: 1 - kr, glow: 10 * x.U, noFit: true })
  }
}

// ── shareholder-pie 股权结构 ────────────────────────────────────────

function shareholderPie(x: Tx): void {
  const { pal, fh } = x
  const items = x
    .list('items', '')
    .slice(0, 8)
    .map((f) => ({ name: f[0] ?? '', v: Math.max(0, numOf(f[1], 0)) }))
    .filter((it) => it.v > 0)
  if (!items.length) return
  const unit = x.s('unit', '%')
  const focus = Math.round(clamp(x.n('focus', 1), 0, 8)) - 1
  const dropSec = clamp(x.n('dropSec', 0.3), 0.05, 1.5)
  const tilt = clamp(x.n('tilt', 50), 15, 85)
  const t0 = 0.3
  const tLand = t0 + dropSec * (items.length - 1) + 0.55
  const kF = focus >= 0 && focus < items.length ? x.k(tLand, 0.5, E.outBack) : 0
  let info: LBox | null = null
  const total = items.reduce((s, it) => s + it.v, 0) || 1
  const top = board(x, x.s('title', '重组后谁持股'), {
    logo: true,
    paint: (g) => {
      if (!info) return
      const b = info
      const rowH = Math.min(bh(b) / Math.max(3, items.length), fh * 0.14)
      const y0 = ty(x, bcy(b)) - (rowH * items.length) / 2
      items.forEach((it, i) => {
        const yy = y0 + rowH * (i + 0.5)
        const on = i === focus
        const kd = x.k(t0 + dropSec * i, 0.4)
        g.globalAlpha = 0.35 + 0.65 * kd
        g.fillStyle = sliceCol(x, i)
        g.fillRect(tx(x, b.x0), yy - rowH * 0.2, rowH * 0.4, rowH * 0.4)
        txt(g, it.name, tx(x, b.x0) + rowH * 0.6, yy, { size: rowH * 0.34, weight: on ? 900 : 600, color: on ? pal.ink : pal.sub, maxW: bw(b) - rowH * 2.4 })
        const pct = (it.v / total) * 100
        txt(g, `${Math.abs(pct - Math.round(pct)) < 0.05 ? Math.round(pct) : pct.toFixed(1)}${unit}`, tx(x, b.x1), yy, { size: rowH * 0.4, weight: 900, fam: 'num', color: on ? pal.accInk : pal.ink, align: 'right' })
        g.globalAlpha = 1
      })
    }
  })
  const A = splitArea(x, top, 0.44)
  info = A.info
  const S = A.scene
  const sn = Math.sin((tilt * Math.PI) / 180)
  const r = Math.min(bw(S) * 0.42, (bh(S) * 0.92) / (2 * sn + 0.5))
  pieScene(x, bcx(S), bcy(S) + r * 0.12, -fh * 0.12, r, items, {
    tilt,
    rot: -90,
    focus,
    kF,
    explode: clamp(x.n('explode', 0.12), 0, 0.5),
    lift: 0.8,
    drop: (i) => x.k(t0 + dropSec * i, 0.55, E.outBounce),
    hK: () => 1,
    unit,
    labels: true
  })
}

// ── burn-rate 烧钱速度 ──────────────────────────────────────────────

function burnRate(x: Tx): void {
  const { sc, pal, root, fh } = x
  const nB = Math.round(clamp(x.n('bricks', 8), 3, 16))
  const burnSec = clamp(x.n('burnSec', 2.4), 0.3, 8)
  const nF = Math.round(clamp(x.n('flames', 14), 0, 60))
  const meter = x.b('meter', true)
  const bill = x.s('billColor', '#2F8F5B') || '#2F8F5B'
  const t0 = 0.4
  const kB = x.k(t0, burnSec, E.io2)
  const value = x.s('value', '')
  let info: LBox | null = null
  const top = board(x, x.s('title', '算力承诺'), {
    paint: (g) => {
      if (!info) return
      infoLines(x, g, info, [
        { s: rollNum(value, x.k(t0, burnSec * 0.8, E.out2)), k: 1.25, weight: 900, fam: 'num', color: pal.accInk },
        { s: x.s('sub', ''), k: 0.48, weight: 600, color: pal.sub }
      ])
    }
  })
  const A = splitArea(x, top, 0.44)
  info = A.info
  const S = A.scene
  const z = -fh * 0.1
  const sw = bw(S) * (meter ? 0.55 : 0.8)
  const stackX = meter ? S.x0 + sw / 2 : bcx(S)
  const brH = Math.min((bh(S) * 0.8) / nB, sw * 0.16)
  const brW = Math.min(sw * 0.92, brH * 5.2)
  const brD = brW * 0.46
  // 最后剩 35%：从上往下一块块烧掉
  const left = nB * (1 - 0.65 * kB)
  const yBase = S.y1
  let topY = yBase
  for (let i = 0; i < nB; i += 1) {
    const rest = clamp(left - i, 0, 1)
    if (rest <= 0.001) break
    const h = brH * rest
    const cy = yBase - brH * i - h / 2
    topY = cy - h / 2
    const col = rest < 1 ? mixColor(bill, '#1A0E08', 0.55) : bill
    block(x, root, stackX + (i % 2 ? brW * 0.03 : -brW * 0.03), cy, z, brW, h * 0.96, brD, col, {
      front: (g, w, hh) => {
        g.strokeStyle = 'rgba(255,255,255,0.35)'
        g.lineWidth = Math.max(1, hh * 0.08)
        g.strokeRect(w * 0.04, hh * 0.18, w * 0.92, hh * 0.64)
        // 中间一个圆形水印（钞票上的头像位）
        g.strokeStyle = 'rgba(255,255,255,0.45)'
        g.beginPath()
        g.arc(w / 2, hh / 2, hh * 0.26, 0, Math.PI * 2)
        g.stroke()
      },
      layer: 2
    })
  }
  // 火苗（在当前顶面上跳）
  if (x.T > t0) {
    const r = x.rand(97)
    for (let i = 0; i < nF; i += 1) {
      const px = stackX + (r() - 0.5) * brW * 0.9
      const pz = z - brD * 0.5 + (r() - 0.5) * brD * 0.3
      const ph = r()
      const sp = 0.6 + r() * 0.8
      const hk = 1.2 + r() * 1.6
      const wk = 0.35 + r() * 0.35
      const life = (((x.T * sp + ph) % 1) + 1) % 1
      const fl = brH * hk * (1 - life * 0.6)
      const py = topY - life * brH * 1.4
      const fw2 = brH * wk * (1 - life)
      sc.custom(root, [px, py, pz], (g, P) => {
        const p = P([px, py, pz])
        const q = P([px, py - fl, pz])
        if (!p || !q) return
        const hgt = Math.max(2, p.y - q.y)
        const wid = hgt * (fw2 / Math.max(1, fl))
        const gr = g.createLinearGradient(0, p.y, 0, q.y)
        gr.addColorStop(0, 'rgba(255,214,90,0.95)')
        gr.addColorStop(0.5, 'rgba(255,120,40,0.8)')
        gr.addColorStop(1, 'rgba(220,40,20,0)')
        g.save()
        g.globalCompositeOperation = 'lighter'
        g.fillStyle = gr
        g.beginPath()
        g.moveTo(p.x - wid, p.y)
        g.quadraticCurveTo(p.x - wid * 0.6, p.y - hgt * 0.6, q.x, q.y)
        g.quadraticCurveTo(p.x + wid * 0.6, p.y - hgt * 0.6, p.x + wid, p.y)
        g.closePath()
        g.fill()
        g.restore()
      }, { layer: 3, noFit: true })
    }
  }
  // 计时表
  if (meter) {
    const mr = Math.min(bw(S) * 0.2, bh(S) * 0.3)
    const mx = S.x1 - mr * 1.05
    const my = bcy(S)
    sc.cyl(root, mx, my, z, mr, mr * 0.2, { fill: plateCol(x, 1), front: { fill: plateCol(x, 0.4) }, layer: 2 }, { axis: 'z', n: 28 })
    const sweep = Math.min(1, kB)
    sc.quad(root, mx - mr * 0.9, my - mr * 0.9, z - mr * 0.105, mr * 1.8, mr * 1.8, {
      layer: 3,
      flat: true,
      tex: (g, w, h) => {
        g.strokeStyle = pal.dark ? '#AFC2DC' : '#3A4659'
        for (let i = 0; i < 12; i += 1) {
          const a = (i / 12) * Math.PI * 2
          g.lineWidth = Math.max(1, w * (i % 3 ? 0.012 : 0.03))
          g.beginPath()
          g.moveTo(w / 2 + Math.cos(a) * w * 0.4, h / 2 + Math.sin(a) * h * 0.4)
          g.lineTo(w / 2 + Math.cos(a) * w * 0.46, h / 2 + Math.sin(a) * h * 0.46)
          g.stroke()
        }
        if (sweep > 0.001) {
          g.fillStyle = rgba('#F04438', 0.38)
          g.beginPath()
          g.moveTo(w / 2, h / 2)
          g.arc(w / 2, h / 2, w * 0.38, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * sweep)
          g.closePath()
          g.fill()
        }
      }
    })
    const ang = -Math.PI / 2 + Math.PI * 2 * kB * 3 + (x.T > t0 + burnSec ? (x.T - t0 - burnSec) * 0.8 : 0)
    sc.line(root, [[mx, my, z - mr * 0.13], [mx + Math.cos(ang) * mr * 0.78, my + Math.sin(ang) * mr * 0.78, z - mr * 0.13]], pal.acc2, Math.max(2, mr * 0.06), { layer: 4, glow: 8 * x.U })
  }
}

// ── contract-card 采购合同 ──────────────────────────────────────────

function contractCard(x: Tx): void {
  const { pal, root, fw, fh } = x
  const items = x
    .list('items', '')
    .slice(0, 5)
    .map((f) => ({ name: f[0] ?? '', v: Math.max(0, numOf(f[1], 0)) }))
    .filter((it) => it.name || it.v > 0)
  const unit = x.s('unit', '亿美元')
  const rowSec = clamp(x.n('rowSec', 0.35), 0.1, 1.5)
  const sign = x.b('signature', true)
  const n = Math.max(1, items.length)
  const cH = fh * (items.length ? 0.6 : 0.96)
  const cy = -fh / 2 + cH / 2
  const kTot = x.k(0.3, 0.9, E.out2)
  const tRows = 0.3 + 0.9
  const tSig = tRows + rowSec * n
  const kSig = sign ? x.k(tSig, 0.6, E.io2) : 0
  const total = x.s('total', '')
  slab(x, chain(root, mT(0, cy, 0)), fw, cH, (g, w, h) => {
    const yb = headText(x, g, w, h, x.s('title', '多年期采购承诺'), { logo: true, size: Math.min(h * 0.15, w * 0.075) })
    const room = h - yb
    txt(g, rollNum(total, kTot), w * 0.07, yb + room * 0.36, { size: Math.min(room * 0.36, w * 0.13), weight: 900, fam: 'num', color: pal.accInk, maxW: w * 0.86 })
    // 签名线
    const ly = yb + room * 0.78
    g.strokeStyle = pal.line
    g.lineWidth = Math.max(1, h * 0.006)
    g.beginPath()
    g.moveTo(w * 0.5, ly)
    g.lineTo(w * 0.93, ly)
    g.stroke()
    txt(g, '签署', w * 0.48, ly - room * 0.06, { size: Math.min(room * 0.11, w * 0.04), weight: 600, color: pal.mute, align: 'right' })
    if (kSig > 0.001) {
      g.save()
      g.strokeStyle = pal.acc2Ink
      g.lineWidth = Math.max(1.5, h * 0.012)
      g.lineCap = 'round'
      const L = w * 1.4
      g.setLineDash([L * kSig, L])
      g.beginPath()
      const sx = w * 0.52
      const sw = w * 0.38
      for (let i = 0; i <= 60; i += 1) {
        const u = i / 60
        const yy = ly - room * 0.1 - Math.sin(u * Math.PI * 5) * room * 0.08 * (1 - u * 0.5) - u * room * 0.04
        if (i === 0) g.moveTo(sx + sw * u, yy)
        else g.lineTo(sx + sw * u, yy)
      }
      g.stroke()
      g.restore()
    }
  })
  if (!items.length) return
  const vmax = Math.max(1e-6, ...items.map((it) => it.v))
  const lead = items.findIndex((it) => it.v === vmax)
  const room = fh - cH
  const rowH = Math.min((room * 0.86) / n, fh * 0.12)
  const rW = fw * 0.9
  for (let i = 0; i < n; i += 1) {
    const it = items[i]
    const k = x.k(tRows + rowSec * i, rowSec * 1.4, E.outBack)
    if (k <= 0.001) continue
    const yEnd = -fh / 2 + cH + rowH * (i + 0.55) + room * 0.04
    const yStart = -fh / 2 + cH - rowH * 0.6
    const yy = lerp(yStart, yEnd, k)
    const on = i === lead
    const kOn = on ? x.k(tSig, 0.4) : 0
    const col = on ? mixColor(pal.acc, pal.dark ? '#0B1220' : '#FFFFFF', 0.1 * (1 - kOn)) : plateCol(x, 0.7)
    // 分项条从合同背后往下抽出来：正面在合同面之后，没抽出来的部分被合同挡住
    block(x, root, 0, yy, rowH * 0.25 + x.thick * 0.5 + 1, rW, rowH * 0.86, rowH * 0.5, col, {
      front: (g, w, h) => {
        const frac = it.v / vmax
        g.fillStyle = rgba(on ? '#000000' : pal.acc, on ? 0.16 : 0.22)
        g.fillRect(0, h * 0.82, w * frac * Math.min(1, k), h * 0.18)
        txt(g, it.name, h * 0.3, h * 0.45, { size: h * 0.42, weight: 800, color: on ? '#0B1220' : pal.ink, maxW: w * 0.55, bg: col })
        txt(g, `${fmtNum(it.v)} ${unit}`, w - h * 0.3, h * 0.45, { size: h * 0.44, weight: 900, fam: 'num', color: on ? '#0B1220' : pal.accInk, align: 'right', maxW: w * 0.42, bg: col })
      },
      glow: kOn * 0.7,
      layer: 1
    })
  }
}



// ── vc-map 沙丘路风投 ───────────────────────────────────────────────

function vcMap(x: Tx): void {
  const { sc, pal, root, fw, fh } = x
  const N = Math.round(clamp(x.n('buildings', 8), 3, 16))
  const flySec = clamp(x.n('flySec', 1.2), 0.2, 4)
  const tilt = clamp(x.n('streetTilt', 58), 20, 80)
  const pw = fw * 0.96
  const pd = fh * 1.25
  const toG: Mat = chain(mT(0, fh * 0.1, 0), mRx(tilt))
  const mG: Mat = chain(root, toG)
  const roadW = pw * 0.2
  const ground = pal.dark ? '#0E1A2E' : '#E3E8EF'
  const road = pal.dark ? '#24324A' : '#AEB8C6'
  slab(x, mG, pw, pd, (g, w, h) => {
    g.strokeStyle = rgba(pal.acc, pal.dark ? 0.16 : 0.22)
    g.lineWidth = Math.max(1, w * 0.002)
    for (let i = 1; i < 10; i += 1) {
      g.beginPath()
      g.moveTo(0, (h * i) / 10)
      g.lineTo(w, (h * i) / 10)
      g.stroke()
    }
    g.fillStyle = road
    g.fillRect(w / 2 - roadW / 2, 0, roadW, h)
    g.fillStyle = pal.dark ? '#F2C14E' : '#FFFFFF'
    for (let y = h * 0.02; y < h; y += h * 0.08) g.fillRect(w / 2 - roadW * 0.02, y, roadW * 0.04, h * 0.045)
  }, { face0: ground, face1: ground })
  const tRise = 0.3
  const half = Math.ceil(N / 2)
  const r = x.rand(41)
  const bwid = Math.min(pw * 0.16, (pd * 0.5) / half)
  const target: V3 = [0, -pd * 0.4, -bwid * 0.75]
  const tBag = tRise + N * 0.08 + 0.45
  let arrived = 0
  for (let i = 0; i < N; i += 1) {
    const sideK = i % 2 ? 1 : -1
    const j = Math.floor(i / 2)
    const by = lerp(-pd * 0.3, pd * 0.12, half > 1 ? j / (half - 1) : 0.5)
    const bx = sideK * (roadW / 2 + bwid * 0.75 + r() * bwid * 0.3)
    const H = bwid * (1.1 + r() * 1.5)
    const k = x.k(tRise + i * 0.08, 0.45, E.out3)
    const bh2 = Math.max(1, H * k)
    const col = mixColor(pal.dark ? '#2A3E62' : '#C3CCD8', pal.acc2, (i % 3) * 0.12)
    sc.box(mG, bx, by, -bh2 / 2, bwid, bwid * 0.9, bh2, {
      fill: col,
      front: { fill: mixColor(col, '#FFFFFF', 0.2) },
      bottom: solid(col, (g, w, h) => {
        g.fillStyle = rgba('#FFE08A', pal.dark ? 0.75 : 0.55)
        const cols = 3
        const rows = Math.max(1, Math.floor(h / (w / 3)))
        for (let a = 0; a < cols; a += 1) for (let b2 = 0; b2 < rows; b2 += 1) if ((a + b2 + i) % 3) g.fillRect(w * (0.12 + a * 0.29), h * (0.1 + b2 / rows), w * 0.16, (h / rows) * 0.42)
      }),
      layer: 1
    })
    // 钱袋：先在楼顶，到点飞向远处那家创业公司
    const ts = tBag + i * 0.12
    const f = c01((x.T - ts) / flySec)
    if (k < 0.9) continue
    const roof: V3 = [bx, by, -bh2 - bwid * 0.18]
    sc.cyl(mG, bx, by, -bh2 - bwid * 0.17, bwid * 0.17, bwid * 0.05, { fill: mixColor(pal.acc, '#7A5A10', 0.3), front: { fill: pal.acc }, layer: 2 }, { axis: 'z', n: 14 })
    sc.cyl(mG, bx, by, -bh2 - bwid * 0.17, bwid * 0.17, bwid * 0.05, { fill: mixColor(pal.acc, '#7A5A10', 0.3), front: { fill: pal.acc }, layer: 2 }, { axis: 'z', n: 14 })
    const p: V3 = f <= 0 ? roof : [lerp(roof[0], target[0], E.io2(f)), lerp(roof[1], target[1], E.io2(f)), lerp(roof[2], target[2], f)]
    if (f >= 1) arrived += 1
    else sphere(x, mG, p, bwid * 0.16, pal.acc, { layer: 3 })
  }
  // 远处那家创业公司：钱袋到一个亮一下
  const glowK = arrived / N
  // 外发光会伸出卡片区域：改成顶面越来越亮
  block(x, mG, target[0], target[1], -bwid * 0.35, bwid * 1.1, bwid * 0.9, bwid * 0.7, mixColor(pal.acc2, '#FFFFFF', 0.35 * glowK), { layer: 2, topCol: mixColor(pal.acc2, '#FFFFFF', 0.2 + 0.6 * glowK) })
  // 路名牌：立在近处路边
  const base = mApply(toG, [-roadW / 2 - bwid * 0.2, pd * 0.47, 0])
  const size = Math.max(fh * 0.075, fw * 0.035)
  const postH = size * 2.6
  const kSign = x.k(0.2, 0.5, E.out3)
  sc.box(root, base[0], base[1] - postH / 2, base[2], size * 0.18, postH, size * 0.18, { fill: plateCol(x, 1), layer: 4 })
  const m2: Mat = chain(root, mT(base[0], base[1] - postH, base[2]), mS(Math.max(0.01, kSign)))
  tagBox(x, m2, x.s('title', '沙丘路'), 0, 0, -size * 0.2, size, mixColor('#1E7A4A', '#000000', 0.1), { layer: 5, glow: 0.3 })
  const sub = x.s('sub', '')
  if (sub) tagBox(x, m2, sub, 0, size * 1.75, -size * 0.2, size * 0.5, pal.dark ? '#0F1A2E' : '#FFFFFF', { ink: pal.ink, weight: 600, layer: 5 })
}

export const FLOW2_CARDS: TfCard[] = [
  {
    id: 'dividend',
    cn: '分红',
    cat: 'tf-flow',
    family: 'fin',
    sec: 6,
    still: 1.9,
    aspect: [0.8, 2.3],
    alpha: true,
    fit: 'any',
    tags: ['分红', '股息', '每股', '派息', '回报股东', '季度', '发放'],
    note: '口播说到分红、每股派多少钱时用：中间的金色公司方块一波波弹出金币，落到几个股东小方块上堆起来，左边数字从 0 滚到每股分红。',
    defaults: { yaw: 14, pitch: 12, appear: 'tip' },
    layout: 'host-door',
    params: [
      T('title', '标题', '季度分红'),
      R('value', '每股分红', 'text', 0, 100, 0.01, 0.25),
      T('unit', '单位', '美元 / 股'),
      T('sub', '补充一行（空 = 不写）', '下一次 2026-12-23 发放'),
      R('coins', '金币数', 'look', 3, 40, 1, 12),
      R('burstSec', '金币弹完用时', 'anim', 0.2, 3, 0.05, 0.9, '秒'),
      R('holders', '股东方块数', 'look', 2, 6, 1, 4)
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.4, sfx: 'coin-rain', gain: -14 },
      { at: 1.7, sfx: 'cash', gain: -12 }
    ],
    draw: dividend
  },
  {
    id: 'ipo-bell',
    cn: '上市敲钟',
    cat: 'tf-flow',
    family: 'fin',
    sec: 6,
    still: 1.5,
    aspect: [0.8, 2.3],
    alpha: true,
    fit: 'any',
    tags: ['上市', 'IPO', '敲钟', '纳斯达克', '募资', '挂牌', '交易所'],
    note: '口播说到公司上市、IPO 募资时用：钟锤摆过来敲响金钟、声波一圈圈扩开，旁边交易所大屏亮出 logo、募资额和上市日期。',
    uses: ['logo'],
    defaults: { yaw: 14, pitch: 10, appear: 'fly', logo: 'anthropic' },
    layout: 'pip-monitor',
    params: [
      T('title', '标题', 'Anthropic 上市'),
      T('date', '上市日期（2026-11-19 这种写法会排成日期）', '2026-11-19'),
      T('value', '大屏上的数字', '813 亿美元'),
      T('sub', '大屏最下面一行', '史上最大 IPO'),
      R('rings', '声波环数', 'look', 0, 8, 1, 3),
      R('swingSec', '钟锤摆过来用时', 'anim', 0.15, 2, 0.05, 0.5, '秒'),
      C('screenColor', '大屏底色', '#0A1830')
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.85, sfx: 'ding', gain: -8 },
      { at: 1.0, sfx: 'reveal', gain: -14 }
    ],
    draw: ipoBell
  },
  {
    id: 'shareholder-pie',
    cn: '股权结构',
    cat: 'tf-flow',
    family: 'fin',
    sec: 6,
    still: 1.9,
    aspect: [0.8, 2.3],
    alpha: true,
    fit: 'any',
    tags: ['股权', '持股', '股东', '控股', '重组', '占股', '比例'],
    note: '口播说到谁持股多少、股权结构时用：厚饼块一块块落下拼成立体饼，要突出的那块外移抬高；左边列出每家和比例。每项写「名字,比例」。',
    uses: ['logo'],
    defaults: { yaw: 12, pitch: 8, appear: 'swing', logo: 'openai' },
    layout: 'pip-monitor',
    params: [
      T('title', '标题', '重组后谁持股'),
      T('items', '各块（名字,比例 | 分隔）', 'OpenAI 基金会,26|微软,27|员工和投资人,47'),
      T('unit', '单位', '%'),
      R('focus', '突出第几块（0 = 不突出）', 'look', 0, 8, 1, 1),
      { ...R('explode', '突出那块外移', 'look', 0, 0.5, 0.01, 0.12), when: [{ key: 'focus', not: [0] }] },
      R('tilt', '俯视角', 'look', 15, 85, 1, 50, '°'),
      R('dropSec', '每块落下间隔', 'anim', 0.05, 1.5, 0.05, 0.3, '秒')
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.5, sfx: 'thud', gain: -14 },
      { at: 1.7, sfx: 'ding', gain: -12 }
    ],
    draw: shareholderPie
  },
  {
    id: 'burn-rate',
    cn: '烧钱速度',
    cat: 'tf-flow',
    family: 'fin',
    sec: 6.5,
    still: 2.9,
    aspect: [0.8, 2.3],
    alpha: true,
    fit: 'any',
    tags: ['烧钱', '亏损', '花钱', '算力承诺', '开支', '成本', '投入'],
    note: '口播说到花钱太快、烧钱、巨额承诺时用：一叠立体钞票砖从上往下烧掉（火苗一直在跳），旁边计时表转，左边金额滚出来。',
    defaults: { yaw: 14, pitch: 10, appear: 'tip' },
    layout: 'host-panel',
    params: [
      T('title', '标题', '算力承诺'),
      T('value', '金额', '1.4 万亿美元'),
      T('sub', '补充一行（空 = 不写）', '未来 8 年 · 年化收入约 200 亿'),
      R('bricks', '钞票砖块数', 'look', 3, 16, 1, 8),
      R('burnSec', '烧掉用时', 'anim', 0.3, 8, 0.1, 2.4, '秒'),
      R('flames', '火苗数', 'look', 0, 60, 1, 14),
      B('meter', '旁边的计时表', 'look', true),
      C('billColor', '钞票颜色', '#2F8F5B')
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.4, sfx: 'electric-charge', gain: -18 },
      { at: 2.6, sfx: 'cash', gain: -12 }
    ],
    draw: burnRate
  },
  {
    id: 'contract-card',
    cn: '采购合同',
    cat: 'tf-flow',
    family: 'fin',
    sec: 6.5,
    still: 2.6,
    aspect: [0.6, 1.7],
    alpha: true,
    fit: 'tall',
    tags: ['合同', '采购', '承诺', '订单', '锁货', '入股', '投资', '协议'],
    note: '口播说到采购承诺、大合同、入股金额时用：厚合同卡翻正、总额滚出来，分项条从合同底下一条条抽出，最大的那条亮起，最后签名。每项写「名字,数值」。',
    uses: ['logo'],
    defaults: { yaw: 12, pitch: 10, appear: 'flip', logo: 'nvidia' },
    layout: 'split-half',
    params: [
      T('title', '标题', '多年期采购承诺'),
      T('total', '总额', '3660 亿美元'),
      T('items', '分项（名字,数值 | 分隔，空 = 不拉分项）', '内存采购,2790|其他,870'),
      T('unit', '分项单位', '亿美元'),
      R('rowSec', '每条分项抽出用时', 'anim', 0.1, 1.5, 0.05, 0.35, '秒'),
      B('signature', '签名动画', 'anim', true)
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.3, sfx: 'data', gain: -18 },
      { at: 1.2, sfx: 'scroll', gain: -16 },
      { at: 2.3, sfx: 'stamp', gain: -14 }
    ],
    draw: contractCard
  },
  {
    id: 'vc-map',
    cn: '沙丘路风投',
    cat: 'tf-flow',
    family: 'fin',
    sec: 7,
    still: 3.5,
    aspect: [1.1, 2.6],
    alpha: true,
    fit: 'wide',
    tags: ['风投', '沙丘路', '投资机构', '创业', '硅谷', '天使', '融资'],
    note: '口播说到风投、沙丘路、创业公司拿钱时用：斜视的一条街铺开，两边小楼依次升起，楼顶的钱袋一个个飞向远处的创业公司，路边立着路名牌。',
    defaults: { yaw: 8, pitch: 4, appear: 'tip' },
    layout: 'card-wall',
    params: [
      T('title', '路名牌', '沙丘路'),
      T('sub', '路名牌下面一行（空 = 不写）', '风投机构扎堆的一条街'),
      R('buildings', '楼数', 'look', 3, 16, 1, 8),
      R('flySec', '钱袋飞过去用时', 'anim', 0.2, 4, 0.05, 1.2, '秒'),
      R('streetTilt', '街道倾角', 'look', 20, 80, 1, 58, '°')
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.3, sfx: 'riser', gain: -18 },
      { at: 1.4, sfx: 'coin-rain', gain: -16 },
      { at: 3.3, sfx: 'cash', gain: -12 }
    ],
    draw: vcMap
  }
]
