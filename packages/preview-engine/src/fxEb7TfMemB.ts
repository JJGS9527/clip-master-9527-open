/**
 * 风格18「3D 科技金融卡」· 内存与存储（tf-mem）第三部分：kv-cache model-weights memory-wall hdd-platter capacity-scale（FEAT-005）。
 */
import { E, clamp, mixColor, rgba } from './motionLib/kit'
import { B, R, Sel, T } from './fxWgKit'
import { c01, chain, fmtNum, headText, mRy, mRz, mT, slab, txt, type TfCard, type Tx, type V3 } from './fxEb7TfKit'
import { at, blk, flatQuad, floor, fsMin, headCard, mDown, names, prism, split2, tag, tone } from './fxEb7TfPart5'

// ── kv-cache KV 缓存随上下文膨胀 ────────────────────────────────────

function kvCache(x: Tx): void {
  const { sc, pal, root } = x
  const tokens = Math.max(1, x.n('tokens', 4096))
  const value = Math.max(0, x.n('value', 2))
  const unit = x.s('unit', 'GB')
  const growSec = clamp(x.n('growSec', 2), 0.4, 5)
  const nShow = Math.round(clamp(x.n('tokenCount', 16), 4, 40))
  const sq = x.s('curve', 'linear') === 'square'
  const p = c01((x.T - 0.4) / growSec)
  const g = sq ? p * p : p
  const sp = split2(x, 0.36, 1.2)
  const dec = Number.isInteger(value) ? 1 : 2
  headCard(x, at(root, sp.head), sp.head.w, sp.head.h, x.s('title', 'KV 缓存'), {
    sub: x.s('sub', '上下文越长越大'),
    big: (value * g).toFixed(dec),
    bigUnit: unit,
    note: `上下文 ${fmtNum(Math.round(tokens * p))} 个 token`
  })
  const b = sp.body
  const fs = Math.max(fsMin(x), Math.min(b.w * 0.04, b.h * 0.06))
  const m = chain(at(root, b, -b.w * 0.1), mDown(20), mRy(-18))
  // token 链：沿底边一个个进来
  const tw = (b.w * 0.86) / nShow
  const yT = b.h * 0.36
  const inN = p * nShow
  for (let i = 0; i < nShow; i += 1) {
    const k = c01(inN - i)
    if (k <= 0.001) break
    const px = -b.w * 0.43 + tw * (i + 0.5)
    sc.box(m, px - (1 - k) * tw * 2, yT, 0, tw * 0.78, tw * 0.78, tw * 0.78, { fill: mixColor(pal.acc2, '#000000', 0.25), front: { fill: pal.acc2 }, top: { fill: mixColor(pal.acc2, '#FFFFFF', 0.3) }, alpha: k, layer: 2 }, { sub: i })
  }
  // 缓存块：跟着长高、长宽
  const cw = b.w * (0.25 + 0.5 * g)
  const ch = Math.max(2, b.h * 0.55 * (0.08 + 0.92 * g))
  const cd = b.w * 0.22
  const yb = yT - tw * 0.6
  const kG = x.k(0.4 + growSec, 0.4)
  sc.box(m, -b.w * 0.43 + cw / 2, yb - ch / 2, cd * 0.2, cw, ch, cd, {
    fill: mixColor(pal.acc, '#000000', 0.35),
    front: {
      fill: mixColor(pal.acc, '#000000', 0.15),
      tex: (gg, w, h) => {
        gg.fillStyle = mixColor(pal.acc, '#04121C', 0.45)
        gg.fillRect(0, 0, w, h)
        gg.strokeStyle = rgba('#FFFFFF', 0.25)
        gg.lineWidth = Math.max(1, Math.min(w, h) * 0.01)
        const cell = Math.max(6, Math.min(w, h) / 6)
        gg.beginPath()
        for (let xx = cell; xx < w; xx += cell) {
          gg.moveTo(xx, 0)
          gg.lineTo(xx, h)
        }
        for (let yy = cell; yy < h; yy += cell) {
          gg.moveTo(0, yy)
          gg.lineTo(w, yy)
        }
        gg.stroke()
      },
      glow: kG > 0.01 ? pal.acc : undefined,
      glowA: kG,
      glowBlur: 18 * x.U
    },
    top: { fill: mixColor(pal.acc, '#FFFFFF', 0.25) },
    alpha: 0.95,
    layer: 2
  })
  tag(x, m, 'KV', -b.w * 0.43 + cw / 2, yb - ch - fs * 1.1, cd * 0.2 - cd / 2, fs, { fam: 'num', weight: 900, color: pal.accInk, border: rgba(pal.acc, 0.7), layer: 5 })
}

// ── model-weights 参数 × 精度 = 显存 ────────────────────────────────

function modelWeights(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const value = Math.max(0, x.n('value', 14))
  const unit = x.s('unit', 'GB')
  const formula = x.b('formula', true)
  const fillSec = clamp(x.n('fillSec', 1.2), 0.3, 4)
  const hs = Math.max(fsMin(x) * 1.25, Math.min(fh * 0.1, fw * 0.065))
  slab(x, root, fw, fh, (g, w, h) => {
    headText(x, g, w, h, x.s('title', '光放权重要多少显存'), { size: hs })
  })
  const top = -fh / 2 + Math.min(fw, fh) * 0.07 + hs * 1.7
  const cy = top + (fh / 2 - top) * 0.48
  const bh = Math.min((fh / 2 - top) * 0.62, fw * 0.2)
  const slot = fw / (formula ? 5.2 : 3.4)
  const bw = Math.min(slot * (formula ? 0.78 : 0.9), bh * 1.5)
  const fs = Math.max(fsMin(x), Math.min(bw * 0.15, bh * 0.2))
  const m = chain(root, mT(0, cy, -bh * 0.5))
  const xs = formula ? [-slot * 1.9, -slot * 0.95, 0, slot * 0.95, slot * 1.95] : [-slot * 1.05, 0, slot * 1.1]
  const kA = x.k(0.15, 0.55, E.outBack)
  const kB = x.k(0.35, 0.55, E.outBack)
  const aX = xs[0]
  const bX = formula ? xs[2] : xs[1]
  const rX = formula ? xs[4] : xs[2]
  blk(x, m, aX - (1 - kA) * fw * 0.4, 0, 0, bw, bh, bw * 0.5, mixColor(tone(x, '#1E3354', '#4E6E9A'), pal.acc2, 0.35), { text: x.s('params', '70 亿'), small: formula ? '参数量' : undefined, alpha: c01(kA * 1.5), layer: 2 })
  blk(x, m, bX, (1 - kB) * -fh * 0.5, 0, bw, bh, bw * 0.5, mixColor(tone(x, '#1E3354', '#4E6E9A'), pal.acc2, 0.5), { text: x.s('bytes', '2 字节（16 位）'), small: formula ? '每个参数' : undefined, alpha: c01(kB * 1.5), layer: 2 })
  if (formula) {
    const kX = x.k(0.5, 0.6, E.io3)
    const s = bh * 0.16
    const cross: Array<[number, number]> = [[-s, -s * 0.6], [-s * 0.6, -s], [0, -s * 0.4], [s * 0.6, -s], [s, -s * 0.6], [s * 0.4, 0], [s, s * 0.6], [s * 0.6, s], [0, s * 0.4], [-s * 0.6, s], [-s, s * 0.6], [-s * 0.4, 0]]
    prism(x, chain(m, mT(xs[1], 0, 0), mRy(360 * kX), mRz(0)), cross, 0, 0, -s * 0.2, s * 0.4, pal.acc, { alpha: c01(kX * 3), layer: 3 })
    const kE = x.k(0.8, 0.4)
    const eq: Array<[number, number]> = [[-s, -s * 0.55], [s, -s * 0.55], [s, -s * 0.15], [-s, -s * 0.15]]
    prism(x, m, eq, xs[3], 0, -s * 0.2, s * 0.4, pal.acc, { alpha: kE, layer: 3 })
    prism(x, m, eq.map(([a, b2]) => [a, b2 + s * 0.7] as [number, number]), xs[3], 0, -s * 0.2, s * 0.4, pal.acc, { alpha: kE, layer: 3 })
  }
  // 结果：显存条按结果长出
  const kR = x.k(1.0, fillSec, E.out3)
  const rh = bh * 1.15
  const fillH = Math.max(1, rh * kR)
  sc.box(m, rX, 0, 0, bw * 0.9, rh, bw * 0.45, { fill: rgba(pal.acc, 0.1), edge: rgba(pal.acc, 0.7), edgeW: 1.2, top: { fill: rgba(pal.acc, 0.16), edge: rgba(pal.acc, 0.8), edgeW: 1 }, layer: 2 }, { sub: 1 })
  if (kR > 0.001) sc.box(m, rX, rh / 2 - fillH / 2, 0, bw * 0.78, fillH, bw * 0.36, { fill: mixColor(pal.acc, '#000000', 0.2), front: { fill: pal.acc, glow: pal.acc, glowA: 0.6 * kR, glowBlur: 16 * x.U }, top: { fill: mixColor(pal.acc, '#FFFFFF', 0.3) }, layer: 2 })
  const dec = Number.isInteger(value) ? 0 : 1
  tag(x, m, `≈ ${(value * kR).toFixed(dec)} ${unit}`, rX, -rh / 2 - fs * 1.4, -bw * 0.3, fs * 1.3, { fam: 'num', weight: 900, color: pal.accInk, border: rgba(pal.acc, 0.8), layer: 5, glow: kR > 0.99 ? pal.acc : undefined })
  if (formula) tag(x, m, '显存', rX, rh / 2 + fs * 1.2, -bw * 0.3, fs, { color: pal.sub, layer: 5 })
}

// ── memory-wall 算力 vs 带宽剪刀差 ──────────────────────────────────

function memoryWall(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const years = Math.round(clamp(x.n('years', 20), 4, 40))
  const rA = clamp(x.n('rateA', 3), 1, 10)
  const rB = clamp(x.n('rateB', 1.6), 1, 10)
  const fillGap = x.b('fillGap', true)
  const drawSec = 1.6
  const hs = Math.max(fsMin(x) * 1.25, Math.min(fh * 0.1, fw * 0.065))
  const pad = Math.min(fw, fh) * 0.07
  const top = -fh / 2 + pad + hs * 1.7
  const fs = Math.max(fsMin(x), Math.min(fw * 0.032, fh * 0.05))
  const gx0 = -fw / 2 + pad + fs * 1.5
  const gx1 = fw / 2 - pad - fs * 6.5
  const gy1 = fh / 2 - pad - fs * 1.6
  const gy0 = top + fs * 1.2
  const steps = years / 2
  const totA = Math.pow(rA, steps)
  const totB = Math.pow(rB, steps)
  const lmax = Math.log(Math.max(totA, totB, 1.0001))
  const Y = (v: number): number => gy1 - ((gy1 - gy0) * Math.log(Math.max(1, v))) / lmax
  const X = (f: number): number => gx0 + (gx1 - gx0) * f
  const kD = x.k(0.4, drawSec, E.io2)
  slab(x, root, fw, fh, (g, w, h) => {
    headText(x, g, w, h, x.s('title', '内存墙'), { size: hs })
    const ox = w / 2
    const oy = h / 2
    g.strokeStyle = rgba(pal.acc2, 0.7)
    g.lineWidth = Math.max(1.5, h * 0.005)
    g.beginPath()
    g.moveTo(ox + gx0, oy + gy0)
    g.lineTo(ox + gx0, oy + gy1)
    g.lineTo(ox + gx1, oy + gy1)
    g.stroke()
    for (let yy = 0; yy <= years; yy += Math.max(2, Math.round(years / 5 / 2) * 2)) txt(g, `${yy} 年`, ox + X(yy / years), oy + gy1 + fs * 0.85, { size: fs * 0.85, weight: 600, fam: 'num', color: pal.mute, align: 'center' })
    // 剪刀差填充
    if (fillGap && kD > 0.01) {
      const N = 40
      g.beginPath()
      for (let i = 0; i <= N * kD; i += 1) {
        const f = i / N
        const px = ox + X(f)
        const py = oy + Y(Math.pow(rA, steps * f))
        if (i === 0) g.moveTo(px, py)
        else g.lineTo(px, py)
      }
      for (let i = Math.floor(N * kD); i >= 0; i -= 1) {
        const f = i / N
        g.lineTo(ox + X(f), oy + Y(Math.pow(rB, steps * f)))
      }
      g.closePath()
      g.fillStyle = rgba(pal.up, 0.28)
      g.fill()
    }
  })
  // 两条挤出的立体折线（带子）
  const ribbon = (rate: number, col: string, depth: number): V3 | null => {
    const N = 30
    const pts: V3[] = []
    for (let i = 0; i <= N * kD; i += 1) {
      const f = i / N
      pts.push([X(f), Y(Math.pow(rate, steps * f)), -depth])
    }
    if (pts.length < 2) return null
    for (let i = 1; i < pts.length; i += 1) {
      const a = pts[i - 1]
      const b = pts[i]
      sc.face(root, [[a[0], a[1], -depth], [b[0], b[1], -depth], [b[0], b[1], 0], [a[0], a[1], 0]], [0, -1, 0], { fill: mixColor(col, '#000000', 0.3), cull: false, layer: 2 })
    }
    sc.line(root, pts, col, Math.max(3, 4 * x.U), { layer: 3, glow: 10 * x.U })
    return pts[pts.length - 1]
  }
  const d = fs * 1.2
  const eA = ribbon(rA, pal.up, d)
  const eB = ribbon(rB, pal.down, d)
  const kT = x.k(0.4 + drawSec, 0.4)
  const big = (v: number): string => (v >= 1e4 ? `×${(v / 1e4).toFixed(1)} 万` : `×${fmtNum(v, v < 10 ? 1 : 0)}`)
  // 图例（左上）+ 两条线末端的总倍数
  const kLg = x.k(0.3, 0.4)
  tag(x, root, x.s('a', '峰值算力 · 每两年 ×3.0'), gx0 + fs * 0.6, gy0 + fs * 0.4, -d - 2, fs, { align: 'left', color: pal.upInk, border: rgba(pal.up, 0.8), layer: 5, alpha: kLg, maxW: (gx1 - gx0) * 0.75 })
  tag(x, root, x.s('b', '内存带宽 · 每两年 ×1.6'), gx0 + fs * 0.6, gy0 + fs * 2.1, -d - 2, fs, { align: 'left', color: pal.downInk, border: rgba(pal.down, 0.8), layer: 5, alpha: kLg, maxW: (gx1 - gx0) * 0.75 })
  if (kT > 0.01 && eA) tag(x, root, big(totA), eA[0] + fs * 0.4, eA[1], -d - 2, fs * 1.1, { align: 'left', fam: 'num', weight: 900, color: pal.upInk, border: rgba(pal.up, 0.8), layer: 6, alpha: kT })
  if (kT > 0.01 && eB) tag(x, root, big(totB), eB[0] + fs * 0.4, Math.max(eB[1], (eA?.[1] ?? 0) + fs * 2), -d - 2, fs * 1.1, { align: 'left', fam: 'num', weight: 900, color: pal.downInk, border: rgba(pal.down, 0.8), layer: 6, alpha: kT })
}

// ── hdd-platter 盘片磁头 ────────────────────────────────────────────

function hddPlatter(x: Tx): void {
  const { sc, pal, root } = x
  const sp = split2(x, 0.4, 1.15)
  const value = Math.max(0, x.n('value', 8))
  const rpm = clamp(x.n('rpm', 7200), 0, 15000)
  const seekSec = clamp(x.n('seekSec', 0.9), 0.2, 3)
  const tracks = Math.round(clamp(x.n('tracks', 8), 3, 20))
  const target = clamp(x.n('target', 0.7), 0, 1)
  const t0 = 0.7
  const kSeek = x.k(t0, seekSec, E.io3)
  headCard(x, at(root, sp.head), sp.head.w, sp.head.h, x.s('title', '机械硬盘寻道'), { sub: x.s('sub', '磁头要先移到那一圈'), big: fmtNum(value, Number.isInteger(value) ? 0 : 1), kBig: kSeek, bigUnit: x.s('unit', '毫秒') })
  const b = sp.body
  const r = Math.min(b.w * 0.36, b.h * 0.56)
  const m = chain(at(root, b, -r * 0.3), mDown(52))
  sc.box(m, r * 0.15, r * 0.06, 0, r * 2.6, r * 0.12, r * 2.3, { fill: tone(x, '#2A3A55', '#9AA6B8'), top: { fill: tone(x, '#1A2638', '#C9D1DC') }, layer: 1 })
  const spin = (x.T * (rpm / 60) * 0.06) % 1
  const rr = (i: number): number => r * (0.32 + (0.62 * i) / Math.max(1, tracks - 1))
  const tI = Math.round(target * (tracks - 1))
  const hit = kSeek > 0.99
  sc.cyl(m, 0, -r * 0.03, 0, r, r * 0.04, { fill: tone(x, '#8C9BB3', '#7D8AA0'), top: { fill: tone(x, '#AEB9CA', '#DDE3EB') }, layer: 2 }, { axis: 'y', n: 44 })
  flatQuad(x, m, 0, -r * 0.055, 0, r * 2, r * 2, {
    layer: 2,
    flat: true,
    tex: (g, w) => {
      const R0 = w / 2
      const s = R0 / r
      g.save()
      g.translate(R0, R0)
      const gr = g.createRadialGradient(-R0 * 0.3, -R0 * 0.3, 0, 0, 0, R0)
      gr.addColorStop(0, tone(x, '#B7C3D4', '#F4F6FA'))
      gr.addColorStop(1, tone(x, '#5E6E88', '#AEB8C6'))
      g.fillStyle = gr
      g.beginPath()
      g.arc(0, 0, R0 * 0.995, 0, Math.PI * 2)
      g.fill()
      g.rotate(spin * Math.PI * 2)
      for (let i = 0; i < tracks; i += 1) {
        g.strokeStyle = i === tI && hit ? pal.acc : rgba(tone(x, '#1A2638', '#4A5568'), 0.35)
        g.lineWidth = i === tI && hit ? Math.max(2, R0 * 0.02) : Math.max(0.8, R0 * 0.006)
        g.beginPath()
        g.arc(0, 0, rr(i) * s, 0, Math.PI * 2)
        g.stroke()
      }
      // 扇区标记：转起来看得见
      g.fillStyle = rgba(pal.acc2, 0.5)
      for (let k = 0; k < 6; k += 1) {
        g.rotate(Math.PI / 3)
        g.fillRect(R0 * 0.3, -R0 * 0.008, R0 * 0.66, R0 * 0.016)
      }
      g.fillStyle = tone(x, '#2A3A55', '#7D8AA0')
      g.beginPath()
      g.arc(0, 0, R0 * 0.18, 0, Math.PI * 2)
      g.fill()
      g.restore()
    }
  })
  // 磁头臂：绕右下角的轴从停放位摆到目标磁道
  const px = r * 1.18
  const pz = -r * 0.85
  const armL = Math.hypot(px, pz)
  const base = Math.atan2(-pz, -px)
  const want = rr(tI)
  // 臂端到盘心的距离 = want：用余弦定理求摆角
  const cosA = clamp((armL * armL + armL * armL - want * want) / (2 * armL * armL), -1, 1)
  const swing = Math.acos(cosA)
  // 停放位：臂端在盘外（离盘心 1.1r）
  const park = 2 * Math.asin(clamp((r * 1.1) / (2 * armL), 0, 1))
  const a = base + park + (swing - park) * kSeek
  const ex = px + armL * Math.cos(a)
  const ez = pz + armL * Math.sin(a)
  sc.cyl(m, px, -r * 0.1, pz, r * 0.11, r * 0.16, { fill: tone(x, '#3A4C6B', '#8794A8'), top: { fill: tone(x, '#55698C', '#C5CEDA') }, layer: 3 }, { axis: 'y', n: 18 })
  sc.line(m, [[px, -r * 0.14, pz], [ex, -r * 0.1, ez]], tone(x, '#C9D3E2', '#4A5568'), Math.max(3, r * 0.05), { layer: 3, cap: 'round' })
  sc.box(m, ex, -r * 0.09, ez, r * 0.08, r * 0.03, r * 0.08, { fill: pal.acc, top: { fill: pal.acc, glow: hit ? pal.acc : undefined, glowA: 1, glowBlur: 16 * x.U }, layer: 4 })
}

// ── capacity-scale KB → PB 容量台阶 ─────────────────────────────────

function capacityScale(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const all = names(x, 'steps', 'KB,MB,GB,TB,PB').slice(0, 8)
  const cnt = Math.round(clamp(x.n('count', 0), 0, 8))
  const S = cnt > 0 ? all.slice(0, cnt) : all
  const n = Math.max(1, S.length)
  const stepH = clamp(x.n('stepH', 1), 0.5, 1.5)
  const jumpSec = clamp(x.n('jumpSec', 0.35), 0.15, 1)
  const bdTop = -fh / 2
  const floorY = fh * 0.38
  const hs = Math.max(fsMin(x) * 1.25, Math.min(fh * 0.1, fw * 0.065))
  slab(x, chain(root, mT(0, (bdTop + floorY) / 2, 0)), fw, floorY - bdTop, (g, w, h) => {
    headText(x, g, w, h, x.s('title', '容量单位'), { size: hs, sub: x.s('sub', '每级 1024 倍') })
  })
  const floorD = fh * 0.24
  const mF = chain(root, mT(0, floorY, 0))
  floor(x, mF, 0, 0, -floorD / 2, fw, floorD)
  const sw = (fw * 0.9) / n
  const headB = bdTop + Math.min(fw, fh) * 0.07 + hs * 2.6
  const maxH = (floorY - headB) * 0.8 * stepH
  const unitH = maxH / n
  const z = -floorD * 0.5
  const t0 = 0.3
  const fs = Math.max(fsMin(x), Math.min(sw * 0.24, unitH * 0.4))
  for (let i = 0; i < n; i += 1) {
    const k = x.k(t0 + i * 0.12, 0.4, E.outBack)
    if (k <= 0.001) continue
    const h = Math.max(1, unitH * (i + 1) * k)
    const sx = -fw * 0.45 + sw * (i + 0.5)
    const lit = x.T > t0 + 0.12 * n + jumpSec * (i + 0.6)
    const col = mixColor(tone(x, '#1E3354', '#4E6E9A'), i === n - 1 ? pal.acc : pal.acc2, 0.2 + (0.5 * i) / n)
    blk(x, mF, sx, -h / 2, z, sw * 0.96, h, floorD * 0.6, col, { text: S[i], fam: 'num', fs, glow: lit && i === n - 1 ? pal.acc : undefined, glowA: 0.9, layer: 2, sub: i, topCol: lit ? mixColor(col, pal.acc, 0.6) : undefined })
  }
  // 光点一级级跳上去
  const tJ = t0 + 0.12 * n
  const pj = (x.T - tJ) / jumpSec
  if (pj > 0) {
    const i = Math.min(n - 1, Math.floor(pj))
    const f = pj >= n ? 1 : pj - Math.floor(pj)
    const hA = i > 0 ? unitH * i : 0
    const hB = unitH * (i + 1)
    const xA = -fw * 0.45 + sw * (i - 0.5)
    const xB = -fw * 0.45 + sw * (i + 0.5)
    const ball = Math.max(fsMin(x) * 0.5, sw * 0.12)
    const bx = i === 0 && hA === 0 ? xB : xA + (xB - xA) * f
    const by = -(hA + (hB - hA) * f) - ball / 2 - Math.sin(Math.PI * f) * unitH * 0.8
    sc.cyl(mF, bx, by, z, ball / 2, ball, { fill: pal.acc, top: { fill: mixColor(pal.acc, '#FFFFFF', 0.5), glow: pal.acc, glowA: 0.9, glowBlur: 16 * x.U }, side: { fill: pal.acc, glow: pal.acc, glowA: 0.6 }, layer: 4 }, { axis: 'y', n: 14 })
  }
}

export const MEM_B_CARDS: TfCard[] = [
  {
    id: 'kv-cache',
    cn: 'KV 缓存随上下文膨胀',
    cat: 'tf-mem',
    family: 'tech',
    sec: 6,
    still: 2.6,
    aspect: [0.7, 2.4],
    alpha: true,
    fit: 'wide',
    tags: ['KV 缓存', '上下文', '显存', 'token', '对话', '记住', '越长越大', '推理内存'],
    note: '口播说到 KV 缓存、上下文越长占的显存越多时用：token 一个个进来，后面的缓存块跟着长高长宽，大小数字跟着滚。',
    defaults: { yaw: 10, pitch: 6, appear: 'scan' },
    layout: 'hologram',
    params: [
      T('title', '标题', 'KV 缓存'),
      T('sub', '副标题', '上下文越长越大'),
      R('tokens', '上下文长度（token 数）', 'text', 1, 2000000, 1, 4096),
      R('value', '缓存大小（大数字）', 'text', 0, 10000, 0.1, 2),
      T('unit', '大小单位', 'GB'),
      R('tokenCount', '画出来的 token 方块数', 'look', 4, 40, 1, 16),
      R('growSec', '增长用时', 'anim', 0.4, 5, 0.05, 2, '秒'),
      Sel('curve', '缓存长大的方式', 'anim', 'linear', [
        ['linear', '跟着 token 线性长'],
        ['square', '先慢后快（平方）']
      ])
    ],
    sounds: [
      { at: 0.4, sfx: 'data', gain: -16 },
      { at: 1.4, sfx: 'riser', gain: -18 },
      { at: 2.4, sfx: 'thud', gain: -16 }
    ],
    draw: kvCache
  },
  {
    id: 'model-weights',
    cn: '参数 × 精度 = 显存',
    cat: 'tf-mem',
    family: 'tech',
    sec: 6,
    still: 2.3,
    aspect: [0.9, 2.6],
    alpha: true,
    fit: 'wide',
    tags: ['参数', '精度', '显存', '权重', '模型大小', 'GB', '16 位', '要多少内存', '算式'],
    note: '口播算「多少参数 × 每个几字节 = 多少显存」时用：两块算式块飞入，乘号转一圈，等号后面的显存条按结果长出，结果数字停住。',
    defaults: { yaw: 8, pitch: 6, appear: 'flip' },
    layout: 'spotlight',
    params: [
      T('title', '标题', '光放权重要多少显存'),
      T('params', '参数量', '70 亿'),
      T('bytes', '每个参数的大小', '2 字节（16 位）'),
      R('value', '结果（大数字）', 'text', 0, 100000, 0.1, 14),
      T('unit', '结果单位', 'GB'),
      B('formula', '显示乘号、等号和说明小字', 'look', true),
      R('fillSec', '结果长出用时', 'anim', 0.3, 4, 0.05, 1.2, '秒')
    ],
    sounds: [
      { at: 0.15, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.5, sfx: 'tick', gain: -16 },
      { at: 2.2, sfx: 'ding', gain: -16 }
    ],
    draw: modelWeights
  },
  {
    id: 'memory-wall',
    cn: '算力 vs 带宽剪刀差',
    cat: 'tf-mem',
    family: 'tech',
    sec: 6,
    still: 2.4,
    aspect: [0.9, 2.4],
    alpha: true,
    fit: 'wide',
    tags: ['内存墙', '剪刀差', '算力', '带宽', '增长', '跟不上', '差距', '瓶颈'],
    note: '口播说到算力涨得快、内存带宽涨得慢，差距越拉越大（内存墙）时用：两条立体折线一起往右画，中间的口子填色，末端标出总倍数。',
    uses: ['updown'],
    defaults: { yaw: 10, pitch: 6, appear: 'unfold' },
    layout: 'host-door',
    params: [
      T('title', '标题', '内存墙'),
      T('a', '上面那条线（涨得快）', '峰值算力 · 每两年 ×3.0'),
      T('b', '下面那条线（涨得慢）', '内存带宽 · 每两年 ×1.6'),
      R('years', '一共几年', 'look', 4, 40, 1, 20, '年'),
      R('rateA', '上面那条每两年涨几倍', 'look', 1, 10, 0.1, 3),
      R('rateB', '下面那条每两年涨几倍', 'look', 1, 10, 0.1, 1.6),
      B('fillGap', '填充两条线之间的口子', 'look', true)
    ],
    sounds: [
      { at: 0.4, sfx: 'riser', gain: -18 },
      { at: 2.0, sfx: 'thud', gain: -14 }
    ],
    draw: memoryWall
  },
  {
    id: 'hdd-platter',
    cn: '盘片磁头',
    cat: 'tf-mem',
    family: 'tech',
    sec: 6,
    still: 1.9,
    aspect: [0.6, 2.4],
    alpha: true,
    fit: 'any',
    tags: ['机械硬盘', '磁头', '盘片', '寻道', '转速', '毫秒', 'HDD', '固态 vs 机械'],
    note: '口播说到机械硬盘靠磁头在盘片上读写、寻道要几毫秒时用：盘片转着，磁头臂摆到目标那一圈，命中处亮起，寻道时间定格。',
    defaults: { yaw: 10, pitch: 6, appear: 'tip' },
    layout: 'pip-phone',
    params: [
      T('title', '标题', '机械硬盘寻道'),
      T('sub', '副标题', '磁头要先移到那一圈'),
      R('value', '寻道时间（大数字）', 'text', 0, 1000, 0.1, 8),
      T('unit', '单位', '毫秒'),
      R('rpm', '盘片转速', 'anim', 0, 15000, 100, 7200, '转/分'),
      R('seekSec', '磁头摆过去的用时', 'anim', 0.2, 3, 0.05, 0.9, '秒'),
      R('tracks', '磁道圈数', 'look', 3, 20, 1, 8),
      R('target', '目标磁道（0 = 最里圈）', 'look', 0, 1, 0.05, 0.7)
    ],
    sounds: [
      { at: 0.1, sfx: 'scroll', gain: -18 },
      { at: 0.7, sfx: 'whoosh-soft', gain: -16 },
      { at: 1.65, sfx: 'tick', gain: -14 }
    ],
    draw: hddPlatter
  },
  {
    id: 'capacity-scale',
    cn: 'KB → PB 容量台阶',
    cat: 'tf-mem',
    family: 'tech',
    sec: 6,
    still: 1.9,
    aspect: [0.9, 2.6],
    alpha: true,
    fit: 'wide',
    tags: ['容量', '单位', 'KB', 'GB', 'TB', 'PB', '台阶', '一级一级', '涨了多少', '参数涨'],
    note: '口播说到容量单位一级比一级大，或者一个数一级级往上涨（参数量从几亿到几千亿）时用：台阶依次升起，光点一级级跳上去，最高一级亮。',
    defaults: { yaw: 12, pitch: 6, appear: 'swing' },
    layout: 'overlay-corner',
    params: [
      T('title', '标题', '容量单位'),
      T('steps', '各级（从低到高，逗号分开）', 'KB,MB,GB,TB,PB'),
      T('sub', '副标题', '每级 1024 倍'),
      R('count', '显示几级（0 = 全部）', 'look', 0, 8, 1, 0),
      R('stepH', '台阶高度', 'look', 0.5, 1.5, 0.05, 1),
      R('jumpSec', '光点每跳一级的用时', 'anim', 0.15, 1, 0.05, 0.35, '秒')
    ],
    sounds: [
      { at: 0.3, sfx: 'tick', gain: -16 },
      { at: 0.9, sfx: 'data', gain: -16 },
      { at: 1.8, sfx: 'ding', gain: -16 }
    ],
    draw: capacityScale
  }
]
