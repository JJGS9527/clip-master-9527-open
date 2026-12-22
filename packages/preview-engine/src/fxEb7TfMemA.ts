/**
 * 风格18「3D 科技金融卡」· 内存与存储（tf-mem）第二部分：dram-stick memory-pyramid bandwidth-pipe ssd-cells bit-grid latency-race（FEAT-005）。
 */
import { E, clamp, hash, mixColor, rgba } from './motionLib/kit'
import { B, C, R, Sel, T } from './fxWgKit'
import { c01, chain, fmtNum, headText, mApply, mRotAt, mRx, mRy, mRz, mT, numOf, slab, type TfCard, type Tx } from './fxEb7TfKit'
import { at, blk, floor, fsMin, headCard, mDown, names, prism, split2, tag, tone } from './fxEb7TfPart5'

// ── dram-stick 内存条旋转标颗粒 ─────────────────────────────────────

function dramStick(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const chips = Math.round(clamp(x.n('chips', 8), 4, 16))
  const pcb = x.s('pcbColor', '#14532D')
  const spinSec = clamp(x.n('spinSec', 1), 0.3, 3)
  const gold = x.b('goldFinger', true)
  const headH = Math.min(fh * 0.36, Math.max(fh * 0.3, fsMin(x) * 6))
  const head = { cx: 0, cy: -fh / 2 + headH / 2, w: fw, h: headH }
  headCard(x, at(root, head), head.w, head.h, x.s('title', '内存条'), { sub: x.s('sub', '每颗黑芯片都是 DRAM'), logo: true, size: Math.max(fsMin(x) * 1.3, Math.min(headH * 0.36, fw * 0.07)) })
  const fs = Math.max(fsMin(x) * 1.3, Math.min(fw * 0.05, fh * 0.08))
  const bodyTop = -fh / 2 + headH + fs * 2.4
  const sw = Math.min(fw * 0.92, (fh / 2 - bodyTop) * 4.2)
  const shh = sw * 0.24
  const cy = bodyTop + (fh / 2 - bodyTop) / 2 + fs * 0.4
  const kS = x.k(0.05, spinSec, E.outBack)
  const mS = chain(root, mT(0, cy, -shh * 0.3), mRy(70 * (1 - kS)), mRx(-12))
  const d = Math.max(2, sw * 0.012)
  sc.box(mS, 0, 0, 0, sw, shh, d, {
    fill: mixColor(pcb, '#000000', 0.3),
    layer: 2,
    front: {
      fill: pcb,
      tex: (g, w, h) => {
        g.fillStyle = pcb
        g.fillRect(0, 0, w, h)
        g.strokeStyle = rgba('#F2C14E', 0.3)
        g.lineWidth = Math.max(0.8, h * 0.008)
        g.beginPath()
        for (let i = 0; i < 30; i += 1) {
          const xx = (w * (i + 0.5)) / 30
          g.moveTo(xx, h * 0.72)
          g.lineTo(xx, h * 0.84)
        }
        g.stroke()
        if (gold) {
          g.fillStyle = '#E0B547'
          const k = 44
          for (let i = 0; i < k; i += 1) if (i !== 19) g.fillRect((w * (i + 0.15)) / k, h * 0.86, (w * 0.62) / k, h * 0.13)
        }
        // 卡口缺口
        g.clearRect(w * 0.44, h * 0.86, w * 0.012, h * 0.14)
      }
    }
  })
  const cw = (sw * 0.88) / chips
  const t0 = 0.05 + spinSec * 0.8
  for (let i = 0; i < chips; i += 1) {
    const k = x.k(t0 + i * 0.07, 0.3)
    const cxp = -sw * 0.44 + cw * (i + 0.5)
    sc.box(mS, cxp, -shh * 0.1, -d / 2 - cw * 0.06, cw * 0.78, shh * 0.5, cw * 0.12, {
      fill: '#0B0F18',
      layer: 3,
      front: { fill: mixColor('#151A24', i % 2 ? pal.acc2 : pal.acc, k * 0.35), edge: k > 0.5 ? rgba(i % 2 ? pal.acc2 : pal.acc, k) : undefined, edgeW: 1.2, glow: k > 0.6 ? pal.acc : undefined, glowA: (k - 0.6) * 1.5, glowBlur: 10 * x.U }
    })
  }
  // 引线 + 大字
  const kL = x.k(t0 + chips * 0.07 + 0.1, 0.45, E.outBack)
  if (kL > 0.01) {
    const ci = Math.floor(chips / 2)
    const px = -sw * 0.44 + cw * (ci + 0.5)
    const ly = -shh / 2 - fs * 1.3
    sc.line(mS, [[px, -shh * 0.35, -d - cw * 0.1], [px, ly + fs * 0.7, -d - cw * 0.1]], rgba(pal.acc, 0.9), Math.max(1.2, 1.6 * x.U), { layer: 4, k: kL })
    tag(x, chain(mS, mT(px, ly, -d - cw * 0.1)), x.s('label', 'DRAM'), 0, 0, 0, fs * Math.max(0.01, kL), { fam: 'num', weight: 900, bg: pal.acc, color: '#06101F', layer: 6 })
  }
}

// ── memory-pyramid 存储层级金字塔 ───────────────────────────────────

function memoryPyramid(x: Tx): void {
  const { pal, root } = x
  const sp = split2(x, 0.2, 2.2)
  headCard(x, at(root, sp.head), sp.head.w, sp.head.h, x.s('title', '存储层级'), { size: Math.max(fsMin(x) * 1.3, Math.min(sp.head.h * 0.42, sp.head.w * 0.07)) })
  const L = names(x, 'layers', '缓存,内存,固态硬盘,机械硬盘').slice(0, 7)
  const n = Math.max(1, L.length)
  const taper = clamp(x.n('taper', 0.45), 0.2, 0.95)
  const riseSec = clamp(x.n('riseSec', 1.4), 0.3, 4)
  const b = sp.body
  const fs = Math.max(fsMin(x), Math.min(b.w * 0.04, b.h * 0.06))
  const arrowW = Math.max(fs * 3.2, b.w * 0.16)
  const bw = b.w - arrowW * 2
  const lh = (b.h * 0.9) / n
  const m = chain(at(root, b, -bw * 0.15), mDown(16))
  for (let i = 0; i < n; i += 1) {
    // i = 0 是最上层（最窄）
    const fromBottom = n - 1 - i
    const k = x.k(0.2 + (fromBottom * riseSec) / n, Math.min(0.6, (riseSec / n) * 1.6), E.outBack)
    if (k <= 0.001) continue
    const wI = bw * (taper + ((1 - taper) * i) / Math.max(1, n - 1))
    const y = -b.h * 0.45 + lh * (i + 0.5)
    const isTop = i === 0
    const kG = isTop ? x.k(0.2 + riseSec + 0.15, 0.45) : 0
    const col = mixColor(tone(x, '#1E3354', '#5B7BA6'), isTop ? pal.acc : pal.acc2, isTop ? 0.4 + 0.4 * kG : 0.15 + (0.35 * i) / n)
    blk(x, m, 0, y + (1 - k) * lh * 1.5, 0, wI, lh * 0.86, wI * 0.3, col, { text: L[i], alpha: c01(k * 1.6), glow: kG > 0.01 ? pal.acc : undefined, glowA: kG, layer: 2, sub: -i })
  }
  // 两边的箭头 + 说明
  const kA = x.k(0.2 + riseSec * 0.6, 0.5)
  if (kA > 0.01) {
    const left = x.s('left', '越往上越快')
    const right = x.s('right', '越往下越大')
    const mA = at(root, b, -bw * 0.3)
    const ax = b.w / 2 - arrowW / 2
    const ah = b.h * 0.7
    const aw = Math.max(4, fs * 0.5)
    const arrow = (cx: number, up: boolean, col: string): void => {
      const s = up ? -1 : 1
      const pts: Array<[number, number]> = [[-aw / 2, -s * ah * 0.4], [aw / 2, -s * ah * 0.4], [aw / 2, s * ah * 0.38], [aw * 1.4, s * ah * 0.38], [0, s * ah * 0.5], [-aw * 1.4, s * ah * 0.38], [-aw / 2, s * ah * 0.38]]
      prism(x, mA, pts, cx, 0, 0, aw * 0.6, col, { alpha: kA, layer: 3 })
    }
    arrow(-ax, true, pal.acc)
    arrow(ax, false, pal.acc2)
    tag(x, mA, left.split('').join('\n'), -ax, 0, -aw, fs, { alpha: kA, color: pal.accInk, layer: 5 })
    tag(x, mA, right.split('').join('\n'), ax, 0, -aw, fs, { alpha: kA, color: pal.acc2Ink, layer: 5 })
  }
}

// ── bandwidth-pipe 带宽粗细管道 ─────────────────────────────────────

function bandwidthPipe(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const its = x.list('items', 'HBM3E,1024|HBM4,2048').map((f) => ({ name: f[0] ?? '', v: Math.max(0, numOf(f[1], 0)) })).filter((it) => it.name || it.v > 0).slice(0, 4)
  if (!its.length) return
  const unit = x.s('unit', '位接口')
  const parts = Math.round(clamp(x.n('particles', 24), 4, 60))
  const flow = clamp(x.n('flowSpeed', 1), 0.2, 3)
  const maxRk = clamp(x.n('maxR', 0.7), 0.3, 1)
  const hs = Math.max(fsMin(x) * 1.25, Math.min(fh * 0.1, fw * 0.065))
  slab(x, root, fw, fh, (g, w, h) => {
    headText(x, g, w, h, x.s('title', '接口位宽'), { size: hs, unit: unit ? `单位：${unit}` : undefined })
  })
  const top = -fh / 2 + Math.min(fw, fh) * 0.07 + hs * 1.7
  const n = its.length
  const lane = (fh / 2 - top) / n
  const vmax = Math.max(1e-9, ...its.map((it) => it.v))
  const fs = Math.max(fsMin(x), Math.min(lane * 0.2, fw * 0.04))
  const nameW = Math.max(fs * 4.5, fw * 0.17)
  const valW = Math.max(fs * 4.8, fw * 0.2)
  const len = fw - nameW - valW - fw * 0.06
  const x0 = -fw / 2 + nameW + fw * 0.02
  const rMax = Math.min(lane * 0.42, len * 0.2) * maxRk
  its.forEach((it, i) => {
    const r = Math.max(rMax * 0.12, rMax * Math.sqrt(it.v / vmax))
    const cy = top + lane * (i + 0.5)
    const k = x.k(0.2 + i * 0.25, 0.7, E.out3)
    if (k <= 0.001) return
    const L = len * k
    const m = chain(root, mT(x0 + L / 2, cy, -rMax * 1.2), mRy(-8), mRz(90))
    const col = i === n - 1 ? pal.acc : pal.acc2
    sc.cyl(m, 0, 0, 0, r, L, { fill: rgba(col, 0.16), edge: rgba(col, 0.35), edgeW: 0.8, top: { fill: rgba(col, 0.5) }, bottom: { fill: rgba(col, 0.3) }, layer: 2 }, { axis: 'y', n: 22 })
    // 管子里的粒子：数量按数值，往右流
    const cnt = Math.max(2, Math.round(parts * (it.v / vmax)))
    const kF = x.k(0.2 + i * 0.25 + 0.6, 0.4)
    if (kF > 0.01) {
      for (let j = 0; j < cnt; j += 1) {
        const f = (x.T * flow * 0.45 + hash(j, i + 1)) % 1
        const ang = hash(j, i + 7) * Math.PI * 2
        const rr = r * 0.6 * Math.sqrt(hash(j, i + 11))
        const px = -L / 2 + L * f
        const pm = chain(root, mT(x0 + L / 2, cy, -rMax * 1.2), mRy(-8))
        sc.line(pm, [[px, rr * Math.sin(ang), rr * Math.cos(ang)], [px + Math.max(3, len * 0.025), rr * Math.sin(ang), rr * Math.cos(ang)]], mixColor(col, '#FFFFFF', 0.5), Math.max(1.5, r * 0.12), { layer: 3, alpha: kF, glow: 8 * x.U, noFit: true })
      }
    }
    tag(x, root, it.name, -fw / 2 + nameW / 2 + fw * 0.01, cy, -rMax * 1.2, fs, { alpha: c01(k * 2), border: rgba(col, 0.7), maxW: nameW })
    const kV = x.k(0.2 + i * 0.25 + 0.5, 0.6)
    tag(x, root, `${fmtNum(it.v * kV)} ${unit}`, fw / 2 - valW / 2 - fw * 0.01, cy, -rMax * 1.2, fs, { alpha: c01(kV * 3), fam: 'num', weight: 800, color: i === n - 1 ? pal.accInk : pal.acc2Ink, maxW: valW })
  })
}

// ── ssd-cells NAND 堆叠层数 ─────────────────────────────────────────

function ssdCells(x: Tx): void {
  const { sc, pal, root } = x
  const sp = split2(x, 0.46, 1.0)
  const value = Math.max(0, x.n('value', 321))
  const floors = Math.round(clamp(x.n('floors', 24), 8, 60))
  const buildSec = clamp(x.n('buildSec', 1.8), 0.4, 5)
  const cut = x.b('cut', true)
  const kB = x.k(0.3, buildSec, E.io2)
  headCard(x, at(root, sp.head), sp.head.w, sp.head.h, x.s('title', 'NAND 往上盖楼'), { sub: x.s('sub', 'SK 海力士量产层数'), logo: true, big: fmtNum(value), kBig: kB, bigUnit: x.s('unit', '层') })
  const b = sp.body
  const bw = Math.min(b.w * 0.7, b.h * 0.78)
  const bd = bw * 0.62
  const H = b.h * 0.86
  const lh = H / floors
  const m = chain(at(root, b, -bd * 0.2), mDown(18), mRy(-26))
  const built = kB * floors
  const yBase = H / 2
  sc.box(m, 0, yBase + lh * 0.6, 0, bw * 1.08, lh * 1.2, bd * 1.08, { fill: tone(x, '#16233A', '#C7CFDA'), top: { fill: tone(x, '#1E2E4A', '#DCE2EA') }, layer: 1 })
  for (let i = 0; i < floors; i += 1) {
    const kf = c01(built - i)
    if (kf <= 0.001) break
    const y = yBase - lh * (i + 0.5)
    const u = i / Math.max(1, floors - 1)
    const col = mixColor(tone(x, '#22344F', '#9AA8BC'), i % 2 ? pal.acc2 : pal.acc, 0.18 + 0.3 * u)
    sc.box(m, 0, y - (1 - kf) * lh * 2, 0, bw, lh * 0.78, bd, { fill: col, top: { fill: mixColor(col, '#FFFFFF', 0.15) }, alpha: c01(kf * 2), layer: 2 }, { sub: i })
  }
  // 剖面：前面一排竖通道（存储单元串）
  if (cut && built > 1) {
    const cols = 7
    const top = yBase - lh * Math.min(floors, built)
    for (let j = 0; j < cols; j += 1) {
      const px = -bw * 0.42 + (bw * 0.84 * (j + 0.5)) / cols
      sc.line(m, [[px, yBase, -bd / 2 - 1], [px, top, -bd / 2 - 1]], rgba(pal.acc, 0.85), Math.max(1.4, bw * 0.012), { layer: 3, glow: 8 * x.U, bias: 1e4 })
    }
  }
  const kTop = x.k(0.3 + buildSec, 0.4, E.outBack)
  if (kTop > 0.01) {
    const fs = Math.max(fsMin(x), Math.min(b.w * 0.06, b.h * 0.06))
    tag(x, chain(m, mT(0, yBase - H - fs * 1.2, 0)), `${fmtNum(value)} ${x.s('unit', '层')}`, 0, 0, 0, fs * Math.max(0.01, kTop), { fam: 'num', weight: 900, bg: pal.acc, color: '#06101F', layer: 6 })
  }
}

// ── bit-grid 比特格翻转 ─────────────────────────────────────────────

/** 3×5 点阵数字 */
const DIGIT: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111']
}

function bitGrid(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const cols = Math.round(clamp(x.n('cols', 18), 4, 24))
  const rows = Math.round(clamp(x.n('rows', 7), 2, 12))
  const flipSec = clamp(x.n('flipSec', 1.4), 0.3, 4)
  const rnd = clamp(x.n('randomness', 0.4), 0, 1)
  const pattern = x.s('pattern', '1011').replace(/[^01]/g, '').slice(0, 6)
  const hs = Math.max(fsMin(x) * 1.25, Math.min(fh * 0.09, fw * 0.06))
  slab(x, root, fw, fh, (g, w, h) => {
    headText(x, g, w, h, x.s('title', '1 个晶体管 + 1 个电容 = 1 位'), { size: hs, sub: x.s('sub', '有电是 1，没电是 0') })
  })
  const top = -fh / 2 + Math.min(fw, fh) * 0.07 + hs * 2.5
  const avW = fw * 0.9
  const avH = fh / 2 - top - fh * 0.05
  const cell = Math.min(avW / cols, avH / rows)
  const gw = cell * cols
  const gh = cell * rows
  const cy0 = top + (fh / 2 - top) / 2
  // 图案：数字点阵居中
  const on = new Set<string>()
  const pw = pattern.length * 4 - 1
  if (pattern && pw <= cols && rows >= 5) {
    const c0 = Math.floor((cols - pw) / 2)
    const r0 = Math.floor((rows - 5) / 2)
    pattern.split('').forEach((d, k) => {
      DIGIT[d].forEach((row, r) => row.split('').forEach((ch, c) => {
        if (ch === '1') on.add(`${c0 + k * 4 + c},${r0 + r}`)
      }))
    })
  } else {
    // 格子放不下点阵：按位从左往右排成一行
    pattern.split('').forEach((d, k) => {
      if (d === '1') on.add(`${Math.floor(((k + 0.5) * cols) / Math.max(1, pattern.length))},${Math.floor(rows / 2)}`)
    })
  }
  const m = chain(root, mT(0, cy0, -cell * 0.8))
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const lit = on.has(`${c},${r}`)
      const order = (c / cols) * (1 - rnd) + hash(c * 31 + r, 9) * rnd
      const k = x.k(0.4 + order * flipSec, 0.35, E.io3)
      const ang = lit ? 180 * k : 180 * Math.sin(Math.PI * k) * 0.5
      const cx = -gw / 2 + cell * (c + 0.5)
      const cyy = -gh / 2 + cell * (r + 0.5)
      const mc = chain(m, mRotAt(cx, cyy, 0, ang, 0))
      const off = tone(x, '#17243C', '#C9D1DC')
      sc.box(mc, cx, cyy, 0, cell * 0.86, cell * 0.86, cell * 0.2, {
        fill: tone(x, '#22344F', '#A9B4C4'),
        front: { fill: off, edge: rgba(pal.acc, 0.25), edgeW: 1 },
        back: { fill: mixColor(pal.acc, pal.acc2, cols > 1 ? c / (cols - 1) : 0), glow: k > 0.9 ? pal.acc : undefined, glowA: (k - 0.9) * 8, glowBlur: 10 * x.U, cull: true },
        layer: 2
      })
      const showOne = lit && k > 0.5
      const P = [cx, cyy, showOne ? cell * 0.11 : -cell * 0.11] as [number, number, number]
      sc.custom(mc, P, (g, proj) => {
        const q = proj(mApply(mc, P))
        if (!q) return
        g.font = `800 ${Math.max(6, cell * 0.5 * x.sc.kk()).toFixed(1)}px "JetBrains Mono", monospace`
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.fillStyle = showOne ? '#06101F' : rgba(pal.dark ? '#FFFFFF' : '#0E1726', 0.35)
        g.fillText(showOne ? '1' : '0', q.x, q.y)
      }, { layer: 3 })
    }
  }
}

// ── latency-race 访问延迟刻度赛跑 ───────────────────────────────────

function cnTime(v: number, unit: string): string {
  if (unit !== '纳秒') return `${fmtNum(v, v < 10 && v % 1 ? 1 : 0)} ${unit}`
  if (v >= 1e6) return `${fmtNum(v / 1e6, v % 1e6 ? 1 : 0)} 毫秒`
  if (v >= 1e3) return `${fmtNum(v / 1e3, v % 1e3 ? 1 : 0)} 微秒`
  return `${fmtNum(v, v % 1 ? 1 : 0)} 纳秒`
}

function latencyRace(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const its = x.list('items', '一级缓存,0.5|内存,100|机械硬盘,8000000').map((f) => ({ name: f[0] ?? '', v: Math.max(0, numOf(f[1], 0)) })).filter((it) => it.name || it.v > 0).slice(0, 6)
  if (!its.length) return
  const unit = x.s('unit', '纳秒')
  const log = x.b('log', true)
  const raceSec = clamp(x.n('raceSec', 2), 0.5, 5)
  const style = x.s('lanes', 'track')
  const hs = Math.max(fsMin(x) * 1.25, Math.min(fh * 0.09, fw * 0.065))
  const bdH = hs * 2.6
  slab(x, chain(root, mT(0, -fh / 2 + bdH / 2, 0)), fw, bdH, (g, w, h) => {
    headText(x, g, w, h, x.s('title', '取一次数据要多久'), { size: hs })
  })
  // 地台紧接在标题牌下面：往下看 42°，远边在标题牌下沿，近边到卡片底
  const floorY = -fh / 2 + bdH + fh * 0.04
  const floorD = ((fh / 2 - floorY) * 0.92) / Math.sin((42 * Math.PI) / 180)
  const mF = chain(root, mT(0, floorY, 0), mDown(42))
  const shA = clamp(x.n('shadow', 0.6), 0, 1.2) * 0.45
  sc.shadow(mF, [[-fw / 2, 0, 0], [fw / 2, 0, 0], [fw / 2, 0, -floorD], [-fw / 2, 0, -floorD]], shA, fw * 0.03, fh * 0.05)
  floor(x, mF, 0, 0, -floorD / 2, fw, floorD)
  const n = its.length
  const laneD = (floorD * 0.9) / n
  const fs = Math.max(fsMin(x), Math.min(laneD * 0.32, fw * 0.036))
  const nameW = Math.max(fs * 4.2, fw * 0.16)
  const x0 = -fw / 2 + nameW + fw * 0.02
  const x1 = fw / 2 - fw * 0.04
  const vmin = Math.max(1e-6, Math.min(...its.map((it) => it.v || 1e-6)))
  const vmax = Math.max(vmin * 1.0001, ...its.map((it) => it.v))
  // 用时：对数 = 按数量级比例，线性 = 按数值比例；最慢那个用满 raceSec
  const dur = (v: number): number => (log ? 0.25 + 0.75 * (Math.log10(Math.max(vmin, v) / vmin) / Math.log10(vmax / vmin)) : Math.max(0.04, v / vmax)) * raceSec
  const t0 = 0.5
  its.forEach((it, i) => {
    const z = -floorD * 0.05 - laneD * (i + 0.5)
    const col = mixColor(pal.acc, pal.acc2, n > 1 ? i / (n - 1) : 0)
    const laneCol = style === 'neon' ? rgba(col, 0.25) : style === 'glass' ? rgba('#FFFFFF', pal.dark ? 0.08 : 0.35) : tone(x, '#1C2B45', '#D0D7E1')
    sc.box(mF, (x0 + x1) / 2, -1, z, x1 - x0, 2, laneD * 0.7, { fill: laneCol, edge: style === 'neon' ? rgba(col, 0.9) : undefined, edgeW: 1.2, layer: 2, top: { fill: laneCol, edge: style === 'neon' ? rgba(col, 0.9) : rgba(pal.acc, 0.2), edgeW: 1 } }, { sub: -i })
    const p = E.io2(c01((x.T - t0) / dur(it.v)))
    const rs = laneD * 0.42
    const rx = x0 + rs / 2 + (x1 - x0 - rs) * p
    const done = p >= 0.999
    sc.box(mF, rx, -rs / 2 - 2, z, rs, rs, rs, { fill: mixColor(col, '#000000', 0.2), front: { fill: col, glow: done ? col : undefined, glowA: 0.8, glowBlur: 16 * x.U }, top: { fill: mixColor(col, '#FFFFFF', 0.3) }, layer: 3 }, { sub: -i })
    if (p < 0.999 && p > 0.02) sc.line(mF, [[x0, -rs / 2 - 2, z], [rx - rs / 2, -rs / 2 - 2, z]], rgba(col, 0.6), Math.max(2, rs * 0.25), { layer: 2, noFit: true })
    tag(x, mF, it.name, -fw / 2 + nameW / 2 + fw * 0.01, -fs * 0.9, z, fs, { border: rgba(col, 0.7), maxW: nameW, layer: 5 })
    if (done) tag(x, mF, cnTime(it.v, unit), Math.min(rx, x1 - fs * 3.5), -rs - fs * 1.1, z, fs, { fam: 'num', weight: 800, color: pal.ink, border: rgba(col, 0.9), layer: 6 })
  })
  // 终点线
  sc.line(mF, [[x1, -1, -floorD * 0.02], [x1, -1, -floorD * 0.95]], pal.accInk, Math.max(2, 3 * x.U), { layer: 3, dash: [6, 5] })
}

export const MEM_A_CARDS: TfCard[] = [
  {
    id: 'dram-stick',
    cn: '内存条旋转标颗粒',
    cat: 'tf-mem',
    family: 'tech',
    sec: 6,
    still: 2.2,
    aspect: [0.8, 2.6],
    alpha: true,
    fit: 'wide',
    tags: ['内存条', 'DRAM', '内存', '颗粒', '芯片', 'DDR', '主机', '机箱'],
    note: '口播说到内存条、上面的黑色小芯片就是 DRAM 时用：内存条从侧面转到正面，颗粒一个个亮，引出一条线标出「DRAM」。',
    uses: ['logo'],
    defaults: { yaw: 8, pitch: 6, appear: 'swing' },
    layout: 'pip-tilt',
    params: [
      T('title', '标题', '内存条'),
      T('sub', '副标题', '每颗黑芯片都是 DRAM'),
      T('label', '引出来的大字', 'DRAM'),
      R('chips', '颗粒数', 'look', 4, 16, 1, 8),
      C('pcbColor', '电路板颜色', '#14532D'),
      B('goldFinger', '金手指', 'look', true),
      R('spinSec', '转到正面用时', 'anim', 0.3, 3, 0.05, 1, '秒')
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.9, sfx: 'tick', gain: -16 },
      { at: 1.8, sfx: 'reveal', gain: -16 }
    ],
    draw: dramStick
  },
  {
    id: 'memory-pyramid',
    cn: '存储层级金字塔',
    cat: 'tf-mem',
    family: 'tech',
    sec: 6,
    still: 2.0,
    aspect: [0.6, 2.2],
    alpha: true,
    fit: 'tall',
    tags: ['存储层级', '缓存', '内存', '硬盘', '固态', '金字塔', '速度', '容量', '工作台', '仓库'],
    note: '口播说到缓存、内存、硬盘的分工，越往上越快、越往下越大时用：金字塔从底层一层层升起，两边箭头标出快慢和大小，顶层发光。',
    defaults: { yaw: 10, pitch: 6, appear: 'tip' },
    layout: 'host-push',
    params: [
      T('title', '标题', '存储层级'),
      T('layers', '各层（从上到下，逗号分开）', '缓存,内存,固态硬盘,机械硬盘'),
      T('left', '左边箭头的字（往上）', '越往上越快'),
      T('right', '右边箭头的字（往下）', '越往下越大'),
      R('taper', '顶层宽度（底层的几倍）', 'look', 0.2, 0.95, 0.05, 0.45),
      R('riseSec', '全部升起用时', 'anim', 0.3, 4, 0.05, 1.4, '秒')
    ],
    sounds: [
      { at: 0.2, sfx: 'thud', gain: -16 },
      { at: 1.0, sfx: 'tick', gain: -16 },
      { at: 1.8, sfx: 'reveal', gain: -14 }
    ],
    draw: memoryPyramid
  },
  {
    id: 'bandwidth-pipe',
    cn: '带宽粗细管道',
    cat: 'tf-mem',
    family: 'tech',
    sec: 6,
    still: 1.9,
    aspect: [0.9, 2.6],
    alpha: true,
    fit: 'wide',
    tags: ['带宽', '位宽', '接口', '管道', '传输', '速度', '吞吐', 'HBM4', '两倍'],
    note: '口播说到带宽 / 接口位宽谁大、大了几倍时用：几根透明管道依次伸出，粗细按数值，里面的光点按带宽流动，右边数字滚到。',
    defaults: { yaw: 10, pitch: 6, appear: 'swing' },
    layout: 'pip-monitor',
    params: [
      T('title', '标题', '接口位宽'),
      T('items', '各项（名字,数值｜…）', 'HBM3E,1024|HBM4,2048'),
      T('unit', '单位', '位接口'),
      R('particles', '最粗那根的光点数', 'look', 4, 60, 1, 24),
      R('flowSpeed', '流速', 'anim', 0.2, 3, 0.05, 1),
      R('maxR', '最粗那根的粗细', 'look', 0.3, 1, 0.05, 0.7)
    ],
    sounds: [
      { at: 0.2, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.8, sfx: 'data-transfer', gain: -16 },
      { at: 1.6, sfx: 'tick', gain: -16 }
    ],
    draw: bandwidthPipe
  },
  {
    id: 'ssd-cells',
    cn: 'NAND 堆叠层数',
    cat: 'tf-mem',
    family: 'tech',
    sec: 6,
    still: 2.5,
    aspect: [0.55, 2.2],
    alpha: true,
    fit: 'tall',
    tags: ['NAND', '闪存', '固态硬盘', 'SSD', '层数', '堆叠', '盖楼', '3D NAND', '存储'],
    note: '口播说到 NAND 闪存一层层往上叠、量产了多少层时用：楼层从下往上盖起来，前面竖通道亮着，层数计数器滚到。',
    uses: ['logo'],
    defaults: { yaw: 10, pitch: 6, appear: 'tip', logo: 'skhynix' },
    layout: 'host-floor',
    params: [
      T('title', '标题', 'NAND 往上盖楼'),
      T('sub', '副标题', 'SK 海力士量产层数'),
      R('value', '层数（大数字）', 'text', 1, 2000, 1, 321),
      T('unit', '单位', '层'),
      R('floors', '画出来的楼层数（示意）', 'look', 8, 60, 1, 24),
      R('buildSec', '盖楼用时', 'anim', 0.4, 5, 0.05, 1.8, '秒'),
      B('cut', '显示竖通道剖面', 'look', true)
    ],
    sounds: [
      { at: 0.3, sfx: 'scroll', gain: -18 },
      { at: 1.2, sfx: 'tick', gain: -16 },
      { at: 2.2, sfx: 'ding', gain: -16 }
    ],
    draw: ssdCells
  },
  {
    id: 'bit-grid',
    cn: '比特格翻转',
    cat: 'tf-mem',
    family: 'tech',
    sec: 6,
    still: 2.3,
    aspect: [0.8, 2.4],
    alpha: true,
    fit: 'any',
    tags: ['比特', '位', '0 和 1', '二进制', '电容', '晶体管', '存储单元', 'DRAM 原理'],
    note: '口播说到一位数据、有电是 1 没电是 0、存储单元原理时用：一片小方块成片翻转，亮的那面拼出 0 / 1 字样停住。',
    defaults: { yaw: 10, pitch: 6, appear: 'tiles' },
    layout: 'overlay-side',
    params: [
      T('title', '标题', '1 个晶体管 + 1 个电容 = 1 位'),
      T('sub', '副标题', '有电是 1，没电是 0'),
      T('pattern', '拼出来的 0 / 1（最多 6 位）', '1011'),
      R('cols', '列数', 'look', 4, 24, 1, 18),
      R('rows', '行数', 'look', 2, 12, 1, 7),
      R('flipSec', '全部翻完用时', 'anim', 0.3, 4, 0.05, 1.4, '秒'),
      R('randomness', '翻转顺序的随机程度', 'anim', 0, 1, 0.05, 0.4)
    ],
    sounds: [
      { at: 0.4, sfx: 'data', gain: -16 },
      { at: 1.2, sfx: 'tick', gain: -16 },
      { at: 2.0, sfx: 'reveal', gain: -16 }
    ],
    draw: bitGrid
  },
  {
    id: 'latency-race',
    cn: '访问延迟刻度赛跑',
    cat: 'tf-mem',
    family: 'tech',
    sec: 6,
    still: 2.7,
    aspect: [0.9, 2.6],
    alpha: true,
    fit: 'wide',
    tags: ['延迟', '多快', '纳秒', '毫秒', '速度差', '读取', '寻道', '慢多少', '赛跑'],
    note: '口播说到缓存 / 内存 / 硬盘取一次数据各要多久、差了多少倍时用：几条赛道上的方块同时出发，按延迟比例跑到终点，跑到的标出时间。',
    defaults: { yaw: 8, pitch: 6, appear: 'tip' },
    layout: 'split-half',
    params: [
      T('title', '标题', '取一次数据要多久'),
      T('items', '各项（名字,延迟｜…）', '一级缓存,0.5|内存,100|机械硬盘,8000000'),
      T('unit', '单位（纳秒会自动换算成微秒 / 毫秒）', '纳秒'),
      B('log', '跑的时间按对数（差几个数量级时）', 'look', true),
      R('raceSec', '最慢那个跑完的用时', 'anim', 0.5, 5, 0.1, 2, '秒'),
      Sel('lanes', '赛道样式', 'look', 'track', [
        ['track', '实心跑道'],
        ['glass', '玻璃'],
        ['neon', '霓虹描边']
      ])
    ],
    sounds: [
      { at: 0.5, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.8, sfx: 'tick', gain: -16 },
      { at: 2.5, sfx: 'thud', gain: -16 }
    ],
    draw: latencyRace
  }
]
