/**
 * 风格18「3D 科技金融卡」· 市值与股价（tf-cap）第 4–12 张（FEAT-007）：
 * price-ticker return-multiple cap-vs-gdp index-weight cap-race-line coin-stack big-number rank-podium pe-gauge。
 * 在 fxEb7TfCap.ts 里并进 CAP_CARDS。
 */
import { E, clamp, lerp, mixColor, rgba } from './motionLib/kit'
import { B, R, Sel, T } from './fxWgKit'
import { TF_LOGOS } from './fxEb7TfLogo'
import { chain, fmtDate, mRotAt, mRx, mRz, mS, mT, numOf, txt, txtW, type Mat, type TfCard, type Tx, type V3 } from './fxEb7TfKit'
import { board, coin, decParam, fmtAmt, unitHead, fmtText, isDown, moneyParams, pairs, plate, plateBg, prism, sector, seriesCol, textPlate, triArrow, udCol, udPlate } from './fxEb7TfFin'

const PI = Math.PI
const c01 = (v: number): number => clamp(v, 0, 1)
const padOf = (x: Tx): number => Math.min(x.fw, x.fh) * 0.07

/** LED 点阵：在已经写好字的贴图上盖一层格子（字变成一颗颗灯） */
function dotMask(g: CanvasRenderingContext2D, w: number, h: number, s: number, bg: string): void {
  g.save()
  g.fillStyle = bg
  const lw = s * 0.3
  for (let xx = 0; xx < w; xx += s) g.fillRect(xx, 0, lw, h)
  for (let yy = 0; yy < h; yy += s) g.fillRect(0, yy, w, lw)
  g.restore()
}

// ── price-ticker 报价牌 ──────────────────────────────────────────────

function priceTicker(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const pad = padOf(x)
  const yH = board(x, x.s('title', 'OpenAI 估值'))
  const top = yH + pad * 0.15
  const bot = fh / 2 - pad * 0.7
  const H = bot - top
  const rollSec = clamp(x.n('rollSec', 1.2), 0.2, 4)
  const dot = x.b('dotMatrix', true)
  const blink = x.b('blink', true)
  const name = x.s('name', 'OpenAI')
  const value = x.s('value', '1.25 万亿美元')
  const change = x.s('change', '+47%')
  const sub = x.s('sub', '据报道 · 2026-11')
  const down = isDown(change)
  const scr = '#05080F'
  const led = mixColor(pal.acc, '#FFFFFF', 0.15)
  const ud = mixColor(udCol(x, down), '#FFFFFF', 0.12)
  const t0 = 0.3
  const kRoll = x.k(t0 + 0.45, rollSec, E.out3)
  const tEnd = t0 + 0.45 + rollSec
  const settled = x.T > tEnd + 0.1
  const blinkA = blink && settled ? 0.45 + 0.55 * (0.5 + 0.5 * Math.cos((x.T - tEnd) * 6)) : 1
  const parts = [0.27, 0.4, 0.33]
  const w = fw - pad * 2
  let y = top
  parts.forEach((pk, i) => {
    const h = H * pk - pad * 0.14
    const y0 = y
    y += H * pk
    const kF = x.k(t0 + i * 0.15, 0.5, E.outBack)
    if (kF <= 0.001) return
    // 翻牌：每一行绕自己的上沿从平躺翻下来
    const mR: Mat = chain(root, mRotAt(0, y0, -3, (1 - kF) * 86, 0, 0))
    sc.quad(mR, -w / 2, y0, -3, w, h, {
      layer: 2,
      flat: true,
      texBg: scr,
      tex: (g, tw, th) => {
        g.fillStyle = scr
        g.fillRect(0, 0, tw, th)
        const fs = th * 0.62
        if (i === 0) {
          // logo 是字标、名字就是它的英文 / 中文名时不再重复写名字
          const lg = TF_LOGOS[x.s('logo', 'none')]
          const key = (s: string): string => s.replace(/\s+/g, '').toLowerCase()
          const dup = !!lg && (!!lg.text || (lg.vb[2] ?? 0) / Math.max(1e-6, lg.vb[3] ?? 1) >= 2.2) && !!name.trim() && (key(name) === key(lg.en) || key(name) === key(lg.cn))
          const lw = x.logo(g, th * 0.3, th / 2, th * 0.62, { align: 'left', maxW: tw * (dup ? 0.6 : 0.3), mono: '#FFFFFF' })
          if (!dup) txt(g, name, th * 0.3 + (lw > 0 ? lw + th * 0.25 : 0), th / 2, { size: fs * 0.8, weight: 800, color: '#FFFFFF', maxW: tw * 0.6, bg: scr })
        } else if (i === 1) {
          txt(g, fmtText(x, value, kRoll), th * 0.3, th / 2, { size: fs, weight: 900, fam: 'num', color: led, maxW: tw - th * 0.6, bg: scr })
        } else {
          g.save()
          g.globalAlpha *= blinkA
          triArrow(g, th * 0.55, th / 2, th * 0.5, !down, ud)
          g.restore()
          const cw = txt(g, fmtText(x, change, kRoll), th * 1.0, th / 2, { size: fs * 0.9, weight: 900, fam: 'num', color: ud, maxW: tw * 0.4, bg: scr })
          txt(g, sub, tw - th * 0.3, th / 2, { size: fs * 0.5, weight: 600, color: '#C9D6EA', align: 'right', maxW: Math.max(th, tw - th * 1.6 - cw), bg: scr })
        }
        if (dot && i === 1) dotMask(g, tw, th, Math.max(3, th * 0.06), scr)
        g.strokeStyle = rgba(i === 0 ? pal.acc2 : pal.acc, i === 0 ? 0.75 : 0.35)
        g.lineWidth = Math.max(1, th * 0.03)
        g.strokeRect(0, 0, tw, th)
      }
    })
  })
}

// ── return-multiple 涨了多少倍金币堆 ─────────────────────────────────

function returnMultiple(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const pad = padOf(x)
  const yH = board(x, x.s('title', '涨了多少倍'), { sub: x.s('sub', '2023 → 2025') })
  const fromRaw = x.s('from', '1')
  const toRaw = x.s('to', '5')
  const from = Math.max(0, numOf(fromRaw, 1))
  const to = Math.max(0, numOf(toRaw, 5))
  const unit = x.s('unit', '万亿美元')
  const maxC = Math.round(clamp(x.n('maxCoins', 20), 4, 40))
  const dropSec = clamp(x.n('dropSec', 1.2), 0.2, 4)
  const big = Math.max(from, to, 1e-9)
  const capH = fh * 0.1
  const baseY = fh / 2 - pad * 0.6 - capH * 1.1
  const multH = fh * 0.12
  const availH = baseY - (yH + multH * 1.3)
  const r = Math.min(fw * 0.25 * clamp(x.n('coinR', 0.62), 0.3, 1), fh * 0.2)
  const th = Math.min(availH / maxC, r * 0.42)
  const stacks = [
    { cx: -fw * 0.2, n: Math.max(1, Math.round((maxC * from) / big)), t0: 0.35, raw: fromRaw, v: from },
    { cx: fw * 0.2, n: Math.max(1, Math.round((maxC * to) / big)), t0: 0.35 + dropSec * 0.4, raw: toRaw, v: to }
  ]
  const z = -r - 4
  for (const st of stacks) {
    for (let c = 0; c < st.n; c += 1) {
      const tl = st.t0 + (dropSec * c) / st.n
      const u = c01((x.T - (tl - 0.2)) / 0.2)
      if (u <= 0) continue
      const yLand = baseY - th * (c + 0.5)
      coin(x, root, st.cx, lerp(Math.min(yLand, yH + th), yLand, E.in2(u)), z, r, th * 0.92, { noFit: u < 1, alpha: c01(u * 2), glow: st === stacks[1] && c === st.n - 1 ? x.k(st.t0 + dropSec + 0.1, 0.4) : 0 })
    }
    const kC = x.k(st.t0, 0.35)
    if (kC > 0.01) textPlate(x, root, st.cx, baseY + capH * 0.7, z, fw * 0.36, capH, fmtAmt(x, st.v * 1, unit, 1, st.raw).text, { alpha: kC, layer: 3, edge: st === stacks[0] ? pal.acc2 : pal.acc })
  }
  // 倍数牌：右边那堆落完后从堆顶升起
  const tDone = stacks[1].t0 + dropSec
  const kM = x.k(tDone, 0.55, E.outBack)
  const ratio = from > 0 ? to / from : 0
  const d = x.s('dec', 'auto')
  const rTxt = d === 'auto' ? (ratio < 10 ? ratio.toFixed(1).replace(/\.0$/, '') : ratio.toFixed(0)) : ratio.toFixed(clamp(Number(d) || 0, 0, 3))
  const mt = x.s('multText', '') || `× ${rTxt} 倍`
  const down = to < from
  if (kM > 0.001) {
    const topR = baseY - th * stacks[1].n
    const col = udPlate(x, down)
    const mB: Mat = chain(root, mT(stacks[1].cx, lerp(topR, topR - multH * 0.85, kM), z), mS(Math.max(0.01, kM)))
    textPlate(x, mB, 0, 0, 0, fw * 0.34, multH, mt, { col, ink: '#FFFFFF', glow: col, glowA: 0.6, layer: 4 })
    const topL = baseY - th * stacks[0].n
    sc.line(root, [[stacks[0].cx, topL - th, z], [stacks[1].cx - fw * 0.17, topR - multH * 0.5, z]], udCol(x, down), Math.max(2, fh * 0.006), { layer: 4, k: kM, dash: [8, 6], glow: 8 * x.U })
  }
}

// ── cap-vs-gdp 市值 vs 规模对比（天平） ──────────────────────────────

function capVsGdp(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const pad = padOf(x)
  const yH = board(x, x.s('title', '硅谷有多重'), { sub: x.s('sub', '约占一成多') })
  const side = (key: string, def: string): { name: string; raw: string; v: number } => {
    const f = x.list(key, def)[0] ?? []
    const raw = f.slice(1).join(',')
    return { name: f[0] ?? '', raw, v: Math.max(0, numOf(raw, 0)) }
  }
  const L = side('left', '湾区十家,18.2 万亿美元')
  const Rt = side('right', '全球上市公司,145.7 万亿美元')
  const vmax = Math.max(L.v, Rt.v, 1e-9)
  const mode = x.s('scaleMode', 'volume')
  const tiltMax = clamp(x.n('tiltMax', 8), 0, 25)
  const dropSec = clamp(x.n('dropSec', 0.5), 0.15, 2)
  const pivotY = yH + (fh / 2 - yH) * 0.56
  const baseY = fh / 2 - pad * 0.5
  const bl = fw * 0.8
  const beamT = fh * 0.035
  const smax = Math.min((pivotY - yH) * 0.92, fw * 0.24)
  const dims = (v: number): [number, number] => {
    const r = v / vmax
    if (mode === 'height') return [smax * 0.7, smax * Math.max(0.06, r)]
    const s = smax * Math.max(0.12, Math.cbrt(r))
    return [s, s]
  }
  const zc = -smax * 0.6
  // 支架
  prism(sc, root, [[0, pivotY], [fw * 0.07, baseY], [-fw * 0.07, baseY]], zc - fw * 0.04, zc + fw * 0.04, { fill: pal.dark ? '#2A3A58' : '#AEB8C8', layer: 1 })
  const tL = 0.35
  const tR = tL + dropSec + 0.15
  const tB = tR + dropSec
  const diff = (Rt.v - L.v) / vmax
  const ang = tiltMax * clamp(diff, -1, 1) * x.k(tB, 0.9, E.outBack)
  const mBeam: Mat = chain(root, mT(0, pivotY, zc), mRz(ang))
  sc.box(mBeam, 0, 0, 0, bl, beamT, beamT * 1.6, { fill: pal.dark ? '#3A4E74' : '#8F9BB0', top: { fill: pal.acc }, layer: 2 })
  sc.cyl(chain(root, mT(0, pivotY, zc)), 0, 0, -beamT, beamT * 0.9, beamT * 0.8, { fill: pal.acc, front: { fill: mixColor(pal.acc, '#FFFFFF', 0.3) }, layer: 3 }, { axis: 'z', n: 14 })
  const blocks = [
    { s: L, ex: -bl * 0.4, t0: tL, col: pal.acc },
    { s: Rt, ex: bl * 0.4, t0: tR, col: pal.acc2 }
  ]
  for (const b of blocks) {
    const [w, h] = dims(b.s.v)
    const u = x.k(b.t0, dropSec, E.outBounce)
    if (u > 0.001) {
      const fall = (1 - u) * fh * 0.5
      sc.box(chain(mBeam, mT(b.ex, -beamT / 2 - h / 2 - fall, 0)), 0, 0, 0, w, h, w, {
        fill: mixColor(b.col, '#000000', 0.2),
        top: { fill: mixColor(b.col, '#FFFFFF', 0.2) },
        front: { fill: b.col },
        layer: 3,
        noFit: u < 0.98,
        alpha: c01(u * 3)
      })
    }
    const kT = x.k(b.t0 + dropSec * 0.6, 0.4)
    if (kT > 0.01) {
      const tw = fw * 0.38
      const th = Math.min(fh * 0.17, fw * 0.12)
      plate(x, mBeam, b.ex, beamT / 2 + th * 0.62, -beamT, tw, th, 3, plateBg(x), (g, gw, gh) => {
        txt(g, b.s.name, gw / 2, gh * 0.3, { size: gh * 0.27, weight: 700, color: pal.sub, align: 'center', maxW: gw * 0.9 })
        txt(g, fmtText(x, b.s.raw, kT), gw / 2, gh * 0.68, { size: gh * 0.36, weight: 900, fam: 'num', color: pal.ink, align: 'center', maxW: gw * 0.92 })
      }, { layer: 4, alpha: kT, edge: rgba(b.col, 0.8) })
    }
  }
  if (x.b('showRatio', true)) {
    const kR = x.k(tB + 0.4, 0.45, E.outBack)
    if (kR > 0.01 && Rt.v > 0) {
      const pct = (L.v / Rt.v) * 100
      const d = x.s('dec', 'auto')
      const p = d === 'auto' ? pct.toFixed(pct < 10 ? 1 : 0) : pct.toFixed(clamp(Number(d) || 0, 0, 3))
      const rh = Math.min(fh * 0.11, fw * 0.07)
      textPlate(x, chain(root, mT(fw * 0.22, -fh / 2 + pad + rh * 0.55, -6), mS(Math.max(0.01, kR))), 0, 0, 0, fw * 0.48, rh, `${L.name} ÷ ${Rt.name} ≈ ${p}%`, { col: mixColor(pal.acc, '#000000', 0.45), ink: '#FFFFFF', layer: 5, fam: 'sans' })
    }
  }
}

// ── index-weight 指数权重立体饼 ──────────────────────────────────────

function indexWeight(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const pad = padOf(x)
  const yH = board(x, x.s('title', '前十名里'))
  const items = pairs(x, 'items')
  if (!items.length) return
  const unit = x.s('unit', '家')
  const total = items.reduce((s, it) => s + Math.max(0, it.v), 0) || 1
  const vmax = Math.max(...items.map((it) => it.v), 1e-9)
  const wide = fw / fh > 1.25
  const areaH = fh / 2 - yH - pad * 0.5
  const r = wide ? Math.min(areaH * 0.46, fw * 0.22) : Math.min(areaH * 0.3, fw * 0.3)
  const cx = wide ? -fw * 0.2 : 0
  const cy = wide ? yH + areaH * 0.52 : yH + r * 1.25
  const tilt = clamp(x.n('tilt', 32), 0, 70)
  const riseSec = clamp(x.n('riseSec', 0.9), 0.2, 3)
  const explode = clamp(x.n('explode', 0.14), 0, 0.5)
  const byV = x.b('heightByValue', true)
  const a00 = (clamp(x.n('startAngle', 0), -180, 180) * PI) / 180
  const hBase = r * 0.42
  const mPie: Mat = chain(root, mT(cx, cy, -r * 0.3), mRx(tilt))
  const lead = items.reduce((a, b) => (b.v > a.v ? b : a))
  let cum = 0
  items.forEach((it, i) => {
    const a0 = a00 + (cum / total) * PI * 2
    cum += Math.max(0, it.v)
    const a1 = a00 + (cum / total) * PI * 2
    const kR = x.k(0.3 + (i * riseSec) / Math.max(1, items.length), riseSec * 0.6, E.outBack)
    if (kR <= 0.001) return
    const h = hBase * (byV ? 0.3 + (0.7 * it.v) / vmax : 0.6) * kR
    const am = (a0 + a1) / 2
    const off = it === lead ? explode * r * x.k(0.3 + riseSec + 0.1, 0.5, E.outBack) : 0
    const col = seriesCol(x, i)
    sector(sc, chain(mPie, mT(Math.sin(am) * off, -Math.cos(am) * off, 0)), a0, a1, 0, r, -h, 0, { fill: mixColor(col, '#000000', 0.15), front: { fill: mixColor(col, '#FFFFFF', 0.12) }, layer: 2, edge: rgba('#FFFFFF', 0.25), edgeW: 0.8 })
  })
  // 图例：每项一行
  const lx = wide ? fw * 0.06 : -fw * 0.42
  const lw = wide ? fw * 0.38 : fw * 0.84
  const ly0 = wide ? yH + pad * 0.4 : cy + r * 1.05
  const rowH = Math.min(fh * 0.18, (fh / 2 - pad * 0.5 - ly0) / Math.max(1, items.length))
  items.forEach((it, i) => {
    const kL = x.k(0.45 + i * 0.15, 0.4, E.outBack)
    if (kL <= 0.01) return
    const col = seriesCol(x, i)
    const big = it === lead
    plate(x, chain(root, mT(lx + lw / 2, ly0 + rowH * (i + 0.5), -6), mRotAt(-lw / 2, 0, 0, 0, (1 - kL) * 70, 0)), 0, 0, 0, lw, rowH * 0.84, 3, plateBg(x), (g, gw, gh) => {
      g.fillStyle = col
      g.fillRect(gh * 0.2, gh * 0.25, gh * 0.5, gh * 0.5)
      txt(g, it.name, gh * 0.95, gh / 2, { size: gh * 0.4, weight: 700, color: pal.ink, maxW: gw * 0.5 })
      const vs = fmtAmt(x, it.v, unit, 1, it.raw).text
      txt(g, vs, gw - gh * 0.25, gh / 2, { size: gh * (big ? 0.5 : 0.42), weight: 900, fam: 'num', color: big ? pal.accInk : pal.ink, align: 'right', maxW: gw * 0.4 })
    }, { layer: 3, edge: big ? rgba(pal.acc, 0.9) : undefined })
  })
}

// ── cap-race-line 市值走势线比赛 ─────────────────────────────────────

function capRaceLine(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const pad = padOf(x)
  const unit = x.s('unit', '天')
  const items = x
    .list('items', '')
    .slice(0, 6)
    .map((f, i) => ({ name: f[0] ?? '', logo: f[1] ?? '', raw: f[2] ?? '', v: Math.max(0, numOf(f[2], 0)), i }))
    .filter((it) => it.v > 0)
  const labelEnd = x.b('labelEnd', true)
  const area = x.b('area', true)
  const drawSec = clamp(x.n('drawSec', 2), 0.4, 6)
  const yTop = -fh / 2 + pad + Math.min(fh * 0.105, fw * 0.062) * 1.42
  const x0 = -fw / 2 + pad * 2.2
  const x1 = fw / 2 - (labelEnd ? fw * 0.22 : pad * 1.2)
  const y0 = yTop + pad * 1.4
  const y1 = fh / 2 - pad * 1.3
  const maxV = Math.max(...items.map((it) => it.v), 1)
  const X = (d: number): number => x0 + ((x1 - x0) * d) / maxV
  const Y = (f: number): number => y1 - (y1 - y0) * f
  const axisFrom = x.s('axisFrom', '1 万亿')
  const axisTo = x.s('axisTo', '2 万亿')
  board(x, x.s('title', '一万亿到两万亿'), {
    unit: `单位：${unit}`,
    extra: (g, w, h) => {
      const ox = w / 2
      const oy = h / 2
      g.strokeStyle = pal.line
      g.lineWidth = Math.max(1, h * 0.003)
      g.beginPath()
      for (let j = 0; j <= 4; j += 1) {
        g.moveTo(ox + x0, oy + Y(j / 4))
        g.lineTo(ox + x1, oy + Y(j / 4))
      }
      g.stroke()
      const fs = Math.min(h * 0.045, w * 0.03)
      txt(g, axisTo, ox + x0 - fs * 0.4, oy + Y(1), { size: fs, weight: 700, fam: 'num', color: pal.sub, align: 'right', maxW: pad * 2.1 })
      txt(g, axisFrom, ox + x0 - fs * 0.4, oy + Y(0), { size: fs, weight: 700, fam: 'num', color: pal.sub, align: 'right', maxW: pad * 2.1 })
      txt(g, '0', ox + x0, oy + y1 + fs * 1.1, { size: fs, weight: 600, fam: 'num', color: pal.mute, align: 'center' })
      txt(g, fmtAmt(x, maxV, unit).text, ox + x1, oy + y1 + fs * 1.1, { size: fs, weight: 600, fam: 'num', color: pal.mute, align: 'right' })
    }
  })
  const cur = maxV * x.k(0.35, drawSec, E.io2)
  const curve = (t: number, i: number): number => t + (0.1 + 0.03 * i) * Math.sin(t * PI * (2 + i) + i * 2.1) * Math.sin(t * PI)
  items.forEach((it) => {
    const end = c01(cur / it.v)
    if (end <= 0.001) return
    const col = it.i === 0 ? pal.acc : seriesCol(x, it.i + 1)
    const z = -6 - it.i * fh * 0.035
    const N = Math.max(2, Math.round(40 * end))
    const pts: V3[] = []
    for (let s = 0; s <= N; s += 1) {
      const t = (end * s) / N
      pts.push([X(t * it.v), Y(curve(t, it.i)), z])
    }
    if (area) sc.face(root, [...pts, [pts[pts.length - 1][0], y1, z], [pts[0][0], y1, z]], [0, 0, -1], { fill: rgba(col, 0.16), flat: true, cull: false, layer: 1 })
    // 线带：前后两条线（后面那条压暗）当成挤出的厚度
    sc.line(root, pts.map((p) => [p[0], p[1], p[2] + fh * 0.02] as V3), mixColor(col, '#000000', 0.45), Math.max(3, fh * 0.012), { layer: 2 })
    sc.line(root, pts, col, Math.max(3, fh * 0.012), { layer: 3, glow: 10 * x.U })
    const head = pts[pts.length - 1]
    const done = end >= 1
    const tDone = 0.35 + drawSec * Math.min(1, it.v / maxV)
    const flash = done ? Math.max(0, 1 - (x.T - tDone) / 0.6) : 0
    const tagH = Math.min(fh * 0.11, fw * 0.065)
    const tagW = fw * 0.2
    const hasLogo = !!TF_LOGOS[it.logo]
    plate(x, root, head[0], head[1], z - 4, tagH * 0.9, tagH * 0.9, tagH * 0.3, plateBg(x), (g, gw, gh) => {
      if (hasLogo) x.logo(g, gw / 2, gh / 2, gh * 0.6, { id: it.logo, align: 'center', maxW: gw * 0.8 })
      else txt(g, it.name.slice(0, 2), gw / 2, gh / 2, { size: gh * 0.42, weight: 900, color: pal.ink, align: 'center', maxW: gw * 0.9 })
    }, { layer: 5, edge: col, glow: flash > 0.01 ? col : undefined, glowA: flash })
    if (labelEnd && done) {
      const kT = x.k(tDone, 0.35, E.outBack)
      // 线头标签：右边一列，按顺序往下排（同时到终点的不叠在一起）
      const ly = Math.min(y1 - tagH * 0.5, y0 + tagH * 0.5 + it.i * tagH * 1.05)
      const lx = Math.min(fw / 2 - pad * 0.4 - tagW / 2, head[0] + tagH * 0.6 + tagW / 2)
      sc.line(root, [[head[0], head[1], z - 4], [lx - tagW / 2, ly, z - 4]], col, Math.max(1.5, fh * 0.004), { layer: 4, k: kT })
      textPlate(x, chain(root, mT(lx, ly, z - 6), mS(Math.max(0.01, kT))), 0, 0, 0, tagW, tagH * 0.86, `${it.name} ${fmtAmt(x, it.v, unit, 1, it.raw).text}`, { col: mixColor(col, '#000000', 0.45), ink: '#FFFFFF', layer: 6, fam: 'sans', size: tagH * 0.4 })
    }
  })
}

// ── coin-stack 金币堆增长 ────────────────────────────────────────────

function coinStack(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const pad = padOf(x)
  const unit = x.s('unit', '十亿美元 / 年')
  const yH = board(x, x.s('title', '收入在涨'), { unit: unitHead(x, unit, Math.max(1e-9, ...pairs(x, 'items').map((it) => Math.abs(it.v)))) })
  const items = pairs(x, 'items')
  if (!items.length) return
  const n = items.length
  const maxC = Math.round(clamp(x.n('maxCoins', 16), 4, 40))
  const dropSec = clamp(x.n('dropSec', 1.2), 0.2, 4)
  const gap = clamp(x.n('stackGap', 0.3), 0, 0.8)
  const vmax = Math.max(...items.map((it) => it.v), 1e-9)
  const capH = fh * 0.085
  const valH = fh * 0.09
  const baseY = fh / 2 - pad * 0.5 - capH * 1.1
  const availH = baseY - (yH + valH * 1.6)
  const slot = (fw * 0.84) / n
  const r = Math.min((slot / 2) * (1 - gap * 0.6) * clamp(x.n('coinR', 0.75), 0.3, 1), fh * 0.2)
  const th = Math.min(availH / maxC, r * 0.42)
  const z = -r - 4
  const lead = items.reduce((a, b) => (b.v > a.v ? b : a))
  const shine = x.b('shine', true)
  const tops: Array<[number, number]> = []
  items.forEach((it, i) => {
    const cx = -fw * 0.42 + slot * (i + 0.5)
    const nC = Math.max(1, Math.round((maxC * it.v) / vmax))
    const t0 = 0.35 + (i * dropSec * 0.5) / n
    for (let c = 0; c < nC; c += 1) {
      const tl = t0 + (dropSec * 0.6 * c) / nC
      const u = c01((x.T - (tl - 0.18)) / 0.18)
      if (u <= 0) continue
      const top = c === nC - 1
      const gl = shine && it === lead && top ? 0.4 + 0.6 * Math.abs(Math.sin((x.T - t0) * 3)) * x.k(t0 + dropSec * 0.6, 0.3) : 0
      coin(x, root, cx, lerp(Math.min(baseY - th * (c + 0.5), yH + th), baseY - th * (c + 0.5), E.in2(u)), z, r, th * 0.92, { noFit: u < 1, alpha: c01(u * 2), glow: gl })
    }
    const topY = baseY - th * nC
    tops.push([cx, topY])
    textPlate(x, root, cx, baseY + capH * 0.7, z, slot * 0.92, capH, it.name, { layer: 3, fam: 'sans', alpha: x.k(t0, 0.3), edge: pal.acc2 })
    if (shine && it === lead) {
      const kS = x.k(t0 + dropSec * 0.6, 0.3)
      if (kS > 0.01) {
        const sy = baseY - th * nC - th * 1.2
        sc.custom(root, [cx + r * 0.5, sy, z - r], (c, P) => {
          const p = P([cx + r * 0.5, sy, z - r])
          if (!p) return
          const a = kS * (0.55 + 0.45 * Math.sin(x.T * 6))
          const L = r * 0.55 * sc.kk() * (0.8 + 0.2 * Math.sin(x.T * 6))
          c.save()
          c.globalAlpha *= a
          c.strokeStyle = '#FFF6D6'
          c.lineWidth = Math.max(1.5, 2.4 * x.U)
          c.shadowColor = '#FFE9A0'
          c.shadowBlur = 12 * x.U
          c.beginPath()
          c.moveTo(p.x - L, p.y)
          c.lineTo(p.x + L, p.y)
          c.moveTo(p.x, p.y - L)
          c.lineTo(p.x, p.y + L)
          c.stroke()
          c.restore()
        }, { layer: 6 })
      }
    }
    const kV = x.k(t0 + dropSec * 0.6, 0.4, E.outBack)
    if (kV > 0.01) textPlate(x, chain(root, mT(cx, topY - valH * 0.75, z), mS(Math.max(0.01, kV))), 0, 0, 0, slot * 0.86, valH, fmtAmt(x, it.v, unit, kV, it.raw, vmax).num, { layer: 4, ink: it === lead ? pal.accInk : pal.ink, edge: it === lead ? pal.acc : undefined })
  })
  if (x.b('trend', true) && n >= 2) {
    const kA = x.k(0.35 + dropSec * 1.2, 0.5)
    const f = items[0].v
    const l = items[n - 1].v
    if (kA > 0.01 && f > 0) {
      const down = l < f
      const col = udCol(x, down)
      const pct = (l / f - 1) * 100
      const s = `${pct >= 0 ? '+' : ''}${fmtAmt(x, Math.abs(pct), '%', 1, pct < 10 ? '0.0' : '0').text.replace(/^/, pct < 0 ? '-' : '')}`
      sc.line(root, [[tops[0][0], tops[0][1] - valH * 1.4, z - 6], [tops[n - 1][0], tops[n - 1][1] - valH * 1.4, z - 6]], col, Math.max(2, fh * 0.007), { layer: 5, k: kA, dash: [10, 7], glow: 8 * x.U })
      const mid: [number, number] = [(tops[0][0] + tops[n - 1][0]) / 2, Math.min(tops[0][1], tops[n - 1][1]) - valH * 1.6]
      textPlate(x, chain(root, mT(mid[0], Math.max(yH + valH * 0.6, mid[1]), z - 8), mS(Math.max(0.01, kA))), 0, 0, 0, fw * 0.24, valH, s, { col: udPlate(x, down), ink: '#FFFFFF', layer: 6 })
    }
  }
}

// ── big-number 翻牌大数字 ────────────────────────────────────────────

function bigNumber(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const pad = padOf(x)
  const yH = board(x, x.s('title', '历史高点'), {
    extra: (g, w, h) => {
      // 背后的光栅
      g.save()
      const n = 16
      for (let i = 0; i < n; i += 1) {
        g.fillStyle = rgba(i % 2 ? pal.acc2 : pal.acc, (pal.dark ? 0.05 : 0.07) + 0.04 * Math.sin(i * 1.3) ** 2)
        g.fillRect((w * i) / n, h * 0.2, (w / n) * 0.45, h * 0.62)
      }
      g.restore()
    }
  })
  const raw = x.s('value', '5.78')
  const unit = x.s('unit', '万亿美元')
  const sub = x.s('sub', '2026-10-06')
  const rollSec = clamp(x.n('rollSec', 1.4), 0.2, 4)
  const ext = clamp(x.n('extrude', 0.5), 0, 1)
  const trend = x.s('trend', 'up')
  const fin = fmtAmt(x, numOf(raw, 0), unit, 1, raw.replace(/[^\d.,]/g, '') || raw)
  const digits = [...fin.num]
  const nd = Math.max(1, digits.filter((ch) => /\d/.test(ch)).length)
  const t0 = 0.35
  let di = 0
  const shown = digits
    .map((ch) => {
      if (!/\d/.test(ch)) return ch
      const j = di++
      const stop = t0 + rollSec * (0.3 + (0.7 * (j + 1)) / nd)
      return x.T >= stop ? ch : String(Math.floor(x.T * 23 + j * 7) % 10)
    })
    .join('')
  const areaTop = yH + pad * 0.2
  const unitH = fh * 0.21
  const numH = Math.min(fh / 2 - pad * 0.6 - unitH - areaTop, fw * 0.36)
  const size = numH * 0.86
  const nw = txtW(x.c, fin.num, { size, weight: 900, fam: 'num' }) * 1.06 + size * 0.1
  const arrowW = trend === 'none' ? 0 : numH * 0.55
  const tw = Math.min(fw * 0.9 - arrowW, nw)
  const total = tw + arrowW
  const ncx = -total / 2 + tw / 2
  const ny = areaTop + numH / 2
  const kIn = x.k(t0, 0.5, E.outBack)
  const layers = Math.round(2 + ext * 8)
  const step = (fh * 0.012 * ext) / Math.max(1, layers / 4)
  const front = mixColor(pal.acc, '#FFFFFF', pal.dark ? 0.2 : 0)
  for (let l = layers; l >= 0; l -= 1) {
    const isF = l === 0
    const col = isF ? front : mixColor(pal.acc, '#000000', 0.35 + (0.4 * l) / layers)
    sc.quad(chain(root, mT(ncx, ny, 0), mS(Math.max(0.01, kIn))), -tw / 2, -numH / 2, -10 + l * step, tw, numH, {
      layer: 2,
      flat: true,
      texBg: isF ? pal.solid : undefined,
      tex: (g, w, h) => {
        const fs = Math.min(size, size * (w / Math.max(1, nw)))
        if (isF) {
          g.save()
          g.shadowColor = rgba(pal.acc, 0.6)
          g.shadowBlur = fs * 0.15
          txt(g, shown, w / 2, h / 2, { size: fs, weight: 900, fam: 'num', color: col, align: 'center', maxW: w, floor: false })
          g.restore()
        } else txt(g, shown, w / 2, h / 2, { size: fs, weight: 900, fam: 'num', color: col, align: 'center', maxW: w, floor: false, bg: col })
      }
    })
  }
  if (trend !== 'none') {
    const kA = x.k(t0 + rollSec, 0.4, E.outBack)
    if (kA > 0.01) {
      const down = trend === 'down'
      const s = numH * 0.42 * kA
      const ax = ncx + tw / 2 + arrowW / 2
      const poly: Array<[number, number]> = down ? [[ax + s * 0.5, ny - s * 0.4], [ax, ny + s * 0.5], [ax - s * 0.5, ny - s * 0.4]] : [[ax, ny - s * 0.5], [ax + s * 0.5, ny + s * 0.4], [ax - s * 0.5, ny + s * 0.4]]
      prism(sc, root, poly, -14 - s * 0.3, -14, { fill: mixColor(udCol(x, down), '#000000', 0.3), front: { fill: udCol(x, down), glow: udCol(x, down), glowA: 0.6, glowBlur: 14 * x.U }, layer: 3 })
    }
  }
  const kU = x.k(t0 + rollSec * 0.8, 0.45, E.outBack)
  if (kU > 0.01) {
    const uw = Math.min(fw * 0.8, fw * 0.6)
    plate(x, chain(root, mT(0, ny + numH / 2 + unitH * 0.6, -8), mRotAt(0, -unitH / 2, 0, (1 - kU) * 80, 0, 0)), 0, 0, 0, uw, unitH * 0.9, 3, plateBg(x), (g, gw, gh) => {
      txt(g, fin.unit, gw / 2, gh * (sub ? 0.32 : 0.5), { size: gh * 0.4, weight: 900, color: pal.accInk, align: 'center', maxW: gw * 0.92 })
      if (sub) txt(g, fmtDate(sub), gw / 2, gh * 0.75, { size: gh * 0.28, weight: 600, color: pal.sub, align: 'center', maxW: gw * 0.92 })
    }, { layer: 3, edge: rgba(pal.acc, 0.7) })
  }
}

// ── rank-podium 领奖台 ───────────────────────────────────────────────

function rankPodium(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const pad = padOf(x)
  const unit = x.s('unit', '万亿美元')
  const yH = board(x, x.s('title', '全球市值前三'), { unit: unitHead(x, unit, Math.max(1e-9, ...pairs(x, 'items').map((it) => Math.abs(it.v)))) })
  const items = x
    .list('items', '')
    .slice(0, 3)
    .map((f) => ({ name: f[0] ?? '', logo: f[1] ?? '', raw: f[2] ?? '', v: numOf(f[2], 0) }))
  if (!items.length) return
  const riseSec = clamp(x.n('riseSec', 0.7), 0.2, 3)
  const ph = clamp(x.n('podiumH', 1), 0.4, 1.6)
  const beam = x.b('beam', true)
  const baseY = fh / 2 - pad * 0.4
  const room = baseY - yH
  const h1 = room * 0.5 * ph
  const hs = [h1, h1 * 0.72, h1 * 0.5]
  const slot = fw * 0.29
  const pos = [0, -slot, slot]
  const d = Math.min(slot * 0.8, fh * 0.3)
  const z = -d / 2 - 4
  const kR = x.k(0.3, riseSec, E.outBack)
  const order = [2, 1, 0]
  items.forEach((it, rank) => {
    const h = hs[rank] * Math.max(0.02, kR)
    const cx = pos[rank]
    const col = rank === 0 ? pal.acc : rank === 1 ? mixColor(pal.acc2, '#C0C8D4', 0.4) : mixColor(pal.acc2, '#A97142', 0.5)
    sc.box(root, cx, baseY - h / 2, z, slot * 0.98, h, d, {
      fill: pal.dark ? '#1A2842' : '#C8D0DB',
      top: { fill: col },
      front: {
        texBg: pal.dark ? '#13203A' : '#F2F4F8',
        tex: (g, w, hh) => {
          g.fillStyle = pal.dark ? '#13203A' : '#F2F4F8'
          g.fillRect(0, 0, w, hh)
          g.fillStyle = col
          g.fillRect(0, 0, w, Math.max(2, hh * 0.05))
          const fs = Math.min(w * 0.34, hs[2] * 0.42)
          txt(g, String(rank + 1), w / 2, Math.min(hh * 0.4, fs * 0.9), { size: fs, weight: 900, fam: 'num', color: rank === 0 ? pal.accInk : pal.ink, align: 'center' })
          if (hh > fs * 1.9) txt(g, fmtAmt(x, it.v, unit, 1, it.raw, Math.max(...items.map((q) => q.v))).num, w / 2, Math.min(hh * 0.4, fs * 0.9) + fs * 0.85, { size: fs * 0.42, weight: 800, fam: 'num', color: pal.sub, align: 'center', maxW: w * 0.92 })
        }
      },
      layer: 1
    })
    // logo 立牌从上面落到台上（第三、第二、第一依次）
    const tD = 0.3 + riseSec + order.indexOf(rank) * 0.35
    const u = x.k(tD, 0.45, E.outBounce)
    if (u > 0.001) {
      const lw = slot * 0.74
      const lh = lw * 0.5
      const top = baseY - hs[rank]
      plate(x, root, cx, lerp(Math.min(-fh / 2 + lh / 2, top - lh / 2 - 2), top - lh / 2 - 2, u), z - d * 0.15, lw, lh, lh * 0.22, plateBg(x), (g, gw, gh) => {
        if (TF_LOGOS[it.logo]) x.logo(g, gw / 2, gh * 0.4, gh * 0.46, { id: it.logo, align: 'center', maxW: gw * 0.84 })
        else txt(g, it.name, gw / 2, gh * 0.4, { size: gh * 0.36, weight: 900, color: pal.ink, align: 'center', maxW: gw * 0.9 })
        txt(g, it.name, gw / 2, gh * 0.82, { size: gh * 0.25, weight: 700, color: pal.sub, align: 'center', maxW: gw * 0.9 })
      }, { layer: 3, edge: rank === 0 ? pal.acc : pal.line, noFit: u < 0.98, glow: rank === 0 && u >= 1 ? pal.acc : undefined, glowA: rank === 0 ? x.k(tD + 0.45, 0.4) : 0 })
    }
  })
  if (beam) {
    const kB = x.k(0.3 + riseSec + 0.7 + 0.45, 0.5)
    if (kB > 0.01) {
      const bw = slot * 0.8
      const top = yH
      const bot = baseY - hs[0]
      sc.quad(root, -bw / 2, top, z - d * 0.2, bw, bot - top, {
        layer: 2,
        flat: true,
        blend: 'lighter',
        noFit: true,
        alpha: kB * (0.75 + 0.25 * Math.sin(x.T * 3)),
        tex: (g, w, h) => {
          const gr = g.createLinearGradient(0, 0, 0, h)
          gr.addColorStop(0, rgba(pal.acc, 0))
          gr.addColorStop(1, rgba(pal.acc, 0.45))
          g.fillStyle = gr
          g.fillRect(w * 0.1, 0, w * 0.8, h)
        }
      })
    }
  }
}

// ── pe-gauge 估值表盘 ────────────────────────────────────────────────

function peGauge(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const pad = padOf(x)
  const yH = board(x, x.s('title', '估值热度'))
  const vmin = numOf(x.s('min', '0'), 0)
  const vmaxRaw = numOf(x.s('max', '100'), 100)
  const vmax = vmaxRaw > vmin ? vmaxRaw : vmin + 1
  const raw = x.s('value', '72')
  const val = numOf(raw, 0)
  const unit = x.s('unit', '')
  const zones = x.s('zones', '冷静,正常,过热').split(/[,，|]/).map((s) => s.trim()).filter(Boolean)
  const nZ = Math.max(1, zones.length)
  const sweepSec = clamp(x.n('sweepSec', 1.4), 0.2, 4)
  const over = clamp(x.n('overshoot', 0.35), 0, 1)
  const readH = fh * 0.2
  const r = Math.min(fw * 0.4, (fh / 2 - pad * 0.6 - readH - yH) * 0.95)
  const cy = fh / 2 - pad * 0.6 - readH
  const z0 = -r * 0.16
  const kUp = x.k(0.3, 0.6, E.outBack)
  const zoneCol = (i: number): string => (nZ === 1 ? pal.acc : i === (nZ - 1) / 2 ? pal.acc : mixColor(pal.down, pal.up, i / (nZ - 1)))
  const mG: Mat = chain(root, mT(0, cy, -4))
  for (let i = 0; i < nZ; i += 1) {
    const a0 = -PI / 2 + (PI * i) / nZ
    const a1 = -PI / 2 + (PI * (i + 1)) / nZ
    const col = zoneCol(i)
    sector(sc, mG, a0 + 0.006, a1 - 0.006, r * 0.7, r, z0 * Math.max(0.05, kUp), 0, { fill: mixColor(col, '#000000', 0.25), front: { fill: col }, layer: 2 })
    const am = (a0 + a1) / 2
    const kz = x.k(0.5 + i * 0.12, 0.35)
    if (kz > 0.01) textPlate(x, mG, Math.sin(am) * r * 0.54, -Math.cos(am) * r * 0.54, z0 - 2, r * 0.36, r * 0.13, zones[i] ?? '', { alpha: kz, layer: 3, fam: 'sans', ink: pal.ink })
  }
  // 刻度
  for (let j = 0; j <= 10; j += 1) {
    const a = -PI / 2 + (PI * j) / 10
    const l0 = r * 1.02
    const l1 = r * (j % 5 === 0 ? 1.1 : 1.06)
    sc.line(mG, [[Math.sin(a) * l0, -Math.cos(a) * l0, z0], [Math.sin(a) * l1, -Math.cos(a) * l1, z0]], pal.sub, Math.max(1.5, r * 0.012), { layer: 2, alpha: kUp })
  }
  textPlate(x, mG, -r * 0.86, r * 0.1, z0, r * 0.3, r * 0.12, String(vmin), { layer: 3, alpha: kUp })
  textPlate(x, mG, r * 0.86, r * 0.1, z0, r * 0.3, r * 0.12, String(vmaxRaw), { layer: 3, alpha: kUp })
  // 指针：扫到读数（过冲多少按 overshoot）
  const u = c01((x.T - 0.6) / sweepSec)
  const kN = u <= 0 ? 0 : lerp(E.out3(u), E.outBack2(u), over)
  const frac = c01((val - vmin) / (vmax - vmin))
  const ang = (-90 + 180 * frac * kN) * 1
  const mN: Mat = chain(mG, mT(0, 0, z0 - 6), mRz(ang))
  prism(sc, mN, [[0, -r * 0.92], [r * 0.045, 0], [0, r * 0.08], [-r * 0.045, 0]], -r * 0.03, 0, { fill: mixColor(pal.ink, '#000000', 0.3), front: { fill: pal.dark ? '#FFFFFF' : '#0E1726' }, layer: 4 })
  sc.cyl(mG, 0, 0, z0 - 8, r * 0.09, r * 0.06, { fill: pal.acc2, front: { fill: mixColor(pal.acc2, '#FFFFFF', 0.3) }, layer: 5 }, { axis: 'z', n: 16 })
  const zi = Math.min(nZ - 1, Math.floor(frac * nZ - 1e-6))
  const kV = x.k(0.6 + sweepSec * 0.7, 0.4, E.outBack)
  if (kV > 0.01) {
    const col = mixColor(zoneCol(zi), '#000000', 0.3)
    plate(x, chain(root, mT(0, cy + readH * 0.6, -6), mS(Math.max(0.01, kV))), 0, 0, 0, fw * 0.5, readH * 0.86, 3, col, (g, gw, gh) => {
      txt(g, fmtAmt(x, val * kN, unit, 1, raw).text, gw * 0.06, gh / 2, { size: gh * 0.5, weight: 900, fam: 'num', color: '#FFFFFF', maxW: gw * 0.5, bg: col })
      txt(g, zones[zi] ?? '', gw * 0.94, gh / 2, { size: gh * 0.4, weight: 800, color: '#FFFFFF', align: 'right', maxW: gw * 0.4, bg: col })
    }, { layer: 5 })
  }
}

export const CAP_MORE: TfCard[] = [
  {
    id: 'price-ticker',
    cn: '报价牌',
    cat: 'tf-cap',
    family: 'fin',
    sec: 5.5,
    still: 2.2,
    aspect: [1.1, 2.4],
    alpha: true,
    fit: 'any',
    tags: ['估值', '报价', '股价', '价格', '多少钱', '涨', '跌', '万亿', '据报道'],
    note: '口播报一个最新的价格 / 估值 / 股价和涨跌幅时用：交易所报价屏一行行翻下来，数字滚动停住，涨跌箭头按涨跌配色闪。',
    uses: ['logo', 'updown'],
    defaults: { yaw: 14, pitch: 10, appear: 'flip', logo: 'openai' },
    layout: 'overlay-side',
    params: [
      T('title', '标题', 'OpenAI 估值'),
      T('name', '名字（第一行）', 'OpenAI'),
      T('value', '价格 / 估值', '1.25 万亿美元'),
      T('change', '涨跌幅（- 开头 = 跌）', '+47%'),
      T('sub', '右下角小字', '据报道 · 2026-11'),
      R('rollSec', '数字滚动用时', 'anim', 0.3, 3, 0.05, 1.2, '秒'),
      B('dotMatrix', 'LED 点阵字', 'look', true),
      B('blink', '停住后箭头闪', 'anim', true),
      ...moneyParams()
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.35, sfx: 'scroll', gain: -16 },
      { at: 0.8, sfx: 'data', gain: -18 },
      { at: 1.95, sfx: 'ding', gain: -12 }
    ],
    draw: priceTicker
  },
  {
    id: 'return-multiple',
    cn: '涨了多少倍金币堆',
    cat: 'tf-cap',
    family: 'fin',
    sec: 6,
    still: 2.6,
    aspect: [0.9, 2.0],
    alpha: true,
    fit: 'any',
    tags: ['涨了', '倍', '翻倍', '回报', '投资', '赚了', '从', '到'],
    note: '口播说「从多少涨到多少、翻了几倍」时用：左右两摞金币一枚枚落下叠高，右边那摞顶上升起倍数牌。from / to 写数，单位写在 unit。',
    uses: ['updown'],
    defaults: { yaw: 14, pitch: 12, appear: 'swing' },
    layout: 'split-swap',
    params: [
      T('title', '标题', '涨了多少倍'),
      T('from', '起点数值', '1'),
      T('to', '终点数值', '5'),
      T('unit', '单位', '万亿美元'),
      T('sub', '副标题', '2023 → 2025'),
      T('multText', '倍数牌文字（空 = 自动算「× N 倍」）', ''),
      R('coinR', '金币大小', 'look', 0.3, 1, 0.01, 0.62),
      R('dropSec', '落币用时', 'anim', 0.3, 3, 0.05, 1.2, '秒'),
      R('maxCoins', '高的那摞金币数', 'look', 6, 40, 1, 20),
      ...moneyParams()
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.4, sfx: 'coin-rain', gain: -14 },
      { at: 2.1, sfx: 'cash', gain: -10 }
    ],
    draw: returnMultiple
  },
  {
    id: 'cap-vs-gdp',
    cn: '市值 vs 规模对比',
    cat: 'tf-cap',
    family: 'fin',
    sec: 6,
    still: 2.7,
    aspect: [1.15, 2.6],
    alpha: true,
    fit: 'wide',
    tags: ['占', '比例', '有多重', '相当于', '对比', '全球', '一成', 'GDP', '天平'],
    note: '口播拿两个总量比一比（湾区十家 vs 全球上市公司、市值 vs GDP）时用：两块立体体积块先后落到天平两头，天平往重的那边倒，最后出比值。left / right 写「名字,数值和单位」。',
    defaults: { yaw: 12, pitch: 12, appear: 'tip' },
    layout: 'full-dof',
    params: [
      T('title', '标题', '硅谷有多重'),
      T('left', '左边（名字,数值）', '湾区十家,18.2 万亿美元'),
      T('right', '右边（名字,数值）', '全球上市公司,145.7 万亿美元'),
      T('sub', '副标题', '约占一成多'),
      Sel('scaleMode', '块大小按', 'look', 'volume', [
        ['volume', '体积（边长按立方根）'],
        ['height', '高度']
      ]),
      R('tiltMax', '天平最大倾角', 'look', 0, 25, 0.5, 8, '°'),
      R('dropSec', '每块落下用时', 'anim', 0.2, 1.5, 0.05, 0.5, '秒'),
      B('showRatio', '显示比值', 'look', true),
      ...moneyParams()
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.7, sfx: 'thud', gain: -12 },
      { at: 1.35, sfx: 'thud', gain: -10 },
      { at: 2.3, sfx: 'reveal', gain: -14 }
    ],
    draw: capVsGdp
  },
  {
    id: 'index-weight',
    cn: '指数权重立体饼',
    cat: 'tf-cap',
    family: 'fin',
    sec: 6,
    still: 2.2,
    aspect: [0.9, 2.2],
    alpha: true,
    fit: 'any',
    tags: ['占比', '权重', '比例', '几家', '多少', '构成', '饼图', '份额'],
    note: '口播说「前十名里有八家是……」「占了百分之几」时用：一张厚饼图的几块依次升到各自高度，最大的一块往外移，旁边是图例。每项写「名字,数值」。',
    defaults: { yaw: 12, pitch: 14, appear: 'unfold' },
    layout: 'card-desk',
    params: [
      T('title', '标题', '前十名里'),
      T('items', '饼块（名字,数值 | 分隔）', '美国科技,8|其他,2'),
      T('unit', '单位', '家'),
      R('explode', '最大一块外移', 'look', 0, 0.5, 0.01, 0.14),
      B('heightByValue', '高度随数值', 'look', true),
      R('startAngle', '起始角（0 = 正上方）', 'look', -180, 180, 1, 0, '°'),
      R('tilt', '饼面俯视角', 'look', 0, 70, 1, 32, '°'),
      R('riseSec', '升起用时', 'anim', 0.3, 3, 0.05, 0.9, '秒'),
      decParam()
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.35, sfx: 'data', gain: -18 },
      { at: 1.3, sfx: 'reveal', gain: -14 }
    ],
    draw: indexWeight
  },
  {
    id: 'cap-race-line',
    cn: '市值走势线比赛',
    cat: 'tf-cap',
    family: 'fin',
    sec: 6.5,
    still: 2.6,
    aspect: [1.2, 2.6],
    alpha: true,
    fit: 'wide',
    tags: ['用了多久', '多少天', '速度', '赛跑', '走势', '比赛', '最快', '一万亿', '两万亿'],
    note: '口播比几家公司谁更快（从一万亿到两万亿用了多少天）时用：透视坐标墙上几条立体线同时往右跑，跑到终点的线头 logo 闪一下、标出天数。每项写「名字,logo,数值」。',
    uses: [],
    defaults: { yaw: 16, pitch: 8, appear: 'fly' },
    layout: 'overlay-side',
    params: [
      T('title', '标题', '一万亿到两万亿'),
      T('items', '线（名字,logo,数值 | 分隔）', '英伟达,nvidia,180|苹果,apple,500|微软,microsoft,500'),
      T('unit', '单位', '天'),
      T('axisFrom', '纵轴起点文字', '1 万亿'),
      T('axisTo', '纵轴终点文字', '2 万亿'),
      R('drawSec', '画线用时', 'anim', 0.5, 5, 0.05, 2, '秒'),
      B('labelEnd', '线头标数值', 'look', true),
      B('area', '线下填充', 'look', true),
      decParam()
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.4, sfx: 'data-transfer', gain: -16 },
      { at: 1.1, sfx: 'ding', gain: -12 },
      { at: 2.35, sfx: 'ding', gain: -14 }
    ],
    draw: capRaceLine
  },
  {
    id: 'coin-stack',
    cn: '金币堆增长',
    cat: 'tf-cap',
    family: 'fin',
    sec: 6,
    still: 2.4,
    aspect: [1.0, 2.4],
    alpha: true,
    fit: 'wide',
    tags: ['收入', '营收', '增长', '一年', '每年', '涨到', '赚钱', '金币'],
    note: '口播说收入 / 利润一年比一年多时用：几摞金币一字排开依次落下堆高，最高那摞闪光，头尾之间拉一条涨跌幅虚线。每项写「名字,数值」。',
    uses: ['updown'],
    defaults: { yaw: 14, pitch: 12, appear: 'swing' },
    layout: 'overlay-corner',
    params: [
      T('title', '标题', '收入在涨'),
      T('items', '金币堆（名字,数值 | 分隔）', '上线第一年,1|2024 年底,4'),
      T('unit', '单位', '十亿美元 / 年'),
      R('coinR', '金币大小', 'look', 0.3, 1, 0.01, 0.75),
      R('stackGap', '堆与堆的间距', 'look', 0, 0.8, 0.01, 0.3),
      R('maxCoins', '最高一摞金币数', 'look', 4, 40, 1, 16),
      R('dropSec', '落币用时', 'anim', 0.3, 3, 0.05, 1.2, '秒'),
      B('shine', '最高一摞闪光', 'look', true),
      B('trend', '显示头尾涨跌幅', 'look', true),
      ...moneyParams()
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.4, sfx: 'coin-rain', gain: -14 },
      { at: 1.8, sfx: 'cash', gain: -12 }
    ],
    draw: coinStack
  },
  {
    id: 'big-number',
    cn: '翻牌大数字',
    cat: 'tf-cap',
    family: 'fin',
    sec: 5.5,
    still: 2.1,
    aspect: [0.9, 2.4],
    alpha: true,
    fit: 'any',
    tags: ['历史高点', '最高', '一个数', '多少', '万亿', '亿', '用户', '市值'],
    note: '口播只强调一个大数字（历史高点、周活用户、市值）时用：巨大的立体挤出数字从 0 高速滚动、一位位停住，下面翻出单位和说明。value 写数，unit 写单位。',
    uses: ['updown'],
    defaults: { yaw: 12, pitch: 8, appear: 'fly' },
    layout: 'full-stage',
    params: [
      T('title', '标题', '历史高点'),
      T('value', '数值', '5.78'),
      T('unit', '单位', '万亿美元'),
      T('sub', '说明（日期会写成 2026.10.06）', '2026-10-06'),
      Sel('trend', '旁边的涨跌箭头', 'look', 'up', [
        ['up', '涨'],
        ['down', '跌'],
        ['none', '不要']
      ]),
      R('rollSec', '滚动用时', 'anim', 0.3, 3, 0.05, 1.4, '秒'),
      R('extrude', '数字挤出厚度', 'look', 0, 1, 0.05, 0.5),
      ...moneyParams()
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.35, sfx: 'scroll', gain: -14 },
      { at: 1.75, sfx: 'thud', gain: -10 }
    ],
    draw: bigNumber
  },
  {
    id: 'rank-podium',
    cn: '领奖台',
    cat: 'tf-cap',
    family: 'fin',
    sec: 6,
    still: 2.6,
    aspect: [1.1, 2.4],
    alpha: true,
    fit: 'wide',
    tags: ['前三', '第一', '第二', '第三', '排名', '全球', '最大', '冠军'],
    note: '口播说前三名是谁时用：三级领奖台升起，logo 立牌按第三、第二、第一依次落位，第一名头顶一道光柱。每项写「名字,logo,数值」，按名次填。',
    uses: [],
    defaults: { yaw: 14, pitch: 12, appear: 'tip' },
    layout: 'card-carousel',
    params: [
      T('title', '标题', '全球市值前三'),
      T('items', '前三名（名字,logo,数值 | 分隔，按名次）', '苹果,apple,5.21|微软,microsoft,3.66|英伟达,nvidia,3.63'),
      T('unit', '单位', '万亿美元'),
      R('riseSec', '领奖台升起用时', 'anim', 0.2, 2, 0.05, 0.7, '秒'),
      R('podiumH', '领奖台高度', 'look', 0.5, 1.5, 0.05, 1),
      B('beam', '第一名光柱', 'look', true),
      ...moneyParams()
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 1.0, sfx: 'thud', gain: -14 },
      { at: 1.35, sfx: 'thud', gain: -12 },
      { at: 1.7, sfx: 'sci-powerup', gain: -12 }
    ],
    draw: rankPodium
  },
  {
    id: 'pe-gauge',
    cn: '估值表盘',
    cat: 'tf-cap',
    family: 'fin',
    sec: 6,
    still: 2.4,
    aspect: [1.0, 2.0],
    alpha: true,
    fit: 'any',
    tags: ['估值', '贵不贵', '泡沫', '热度', '市盈率', '过热', '冷静', '仪表'],
    note: '口播说估值贵不贵、热度高不高时用：半圆仪表分冷 / 热色区（冷 = 跌色、热 = 涨色），指针扫到读数，下面出读数和所在区间。',
    uses: ['updown'],
    defaults: { yaw: 12, pitch: 14, appear: 'tip' },
    layout: 'spotlight',
    params: [
      T('title', '标题', '估值热度'),
      T('value', '读数', '72'),
      T('min', '最小刻度', '0'),
      T('max', '最大刻度', '100'),
      T('unit', '读数单位', ''),
      T('zones', '色区名字（「,」分隔，从冷到热）', '冷静,正常,过热'),
      R('sweepSec', '扫针用时', 'anim', 0.3, 3, 0.05, 1.4, '秒'),
      R('overshoot', '指针过冲', 'anim', 0, 1, 0.05, 0.35),
      decParam()
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.6, sfx: 'electric-charge', gain: -16 },
      { at: 1.9, sfx: 'ding', gain: -12 }
    ],
    draw: peGauge
  }
]
