/**
 * 风格18「3D 科技金融卡」· 电脑与硬件（tf-pc）前 6 张：pc-explode motherboard cpu-pipeline binary-flip computer-timeline von-neumann（FEAT-005）。后 6 张在 fxEb7TfPc2.ts。
 * 卡片定义照 fxEb7TfKit.ts 的 TfCard（cat / family / sec / still / fit / tags / note / params / uses / sounds / draw），这个数组已经在 fxEb7Tf.ts 的 CARDS 里并进去了。
 */
import { E, clamp, hash, mixColor, rgba } from './motionLib/kit'
import { B, R, Sel, T } from './fxWgKit'
import { c01, chain, headText, mApply, mRotAt, mRy, mT, slab, txt, type TfCard, type Tx, type V3 } from './fxEb7TfKit'
import { blk, floor, fsMin, mDown, names, tag, tone } from './fxEb7TfPart5'

// ── pc-explode 主机爆炸图 ───────────────────────────────────────────

/** 零件的位置（机箱里，单位 = 机箱尺寸）、尺寸、拉开的方向 */
const PC_SLOTS: Array<{ p: V3; s: V3; dir: V3; col: 'acc' | 'acc2' | 'pcb' | 'metal' }> = [
  { p: [0.12, 0, 0.28], s: [0.62, 0.78, 0.04], dir: [0.5, 0, 1], col: 'pcb' },
  { p: [0.12, -0.18, 0.18], s: [0.16, 0.16, 0.08], dir: [0.5, -1, -0.2], col: 'acc' },
  { p: [0.3, -0.15, 0.16], s: [0.05, 0.36, 0.1], dir: [1.3, -0.3, -0.2], col: 'acc2' },
  { p: [-0.25, 0.28, 0], s: [0.26, 0.1, 0.36], dir: [-1.3, 0.5, -0.2], col: 'metal' },
  { p: [0.06, 0.12, 0.05], s: [0.56, 0.1, 0.28], dir: [0.6, 0.8, -0.6], col: 'acc2' },
  { p: [-0.2, -0.34, 0.05], s: [0.3, 0.2, 0.4], dir: [-1.2, -0.6, -0.1], col: 'metal' },
  { p: [-0.32, -0.05, 0.12], s: [0.08, 0.3, 0.2], dir: [-1, 0, 0.2], col: 'metal' },
  { p: [0.34, 0.28, 0.12], s: [0.12, 0.12, 0.2], dir: [1, 0.6, 0], col: 'acc' }
]

function pcExplode(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const parts = names(x, 'parts', '主板,处理器,内存条,硬盘,显卡,电源').slice(0, PC_SLOTS.length)
  const gapK = clamp(x.n('gap', 1), 0.3, 2)
  const exSec = clamp(x.n('explodeSec', 1.4), 0.3, 4)
  const mode = x.s('labelMode', 'seq')
  const hs = Math.max(fsMin(x) * 1.25, Math.min(fh * 0.09, fw * 0.065))
  const bdH = hs * 2.6
  slab(x, chain(root, mT(0, -fh / 2 + bdH / 2, bdH * 0.5)), fw, bdH, (g, w, h) => {
    headText(x, g, w, h, x.s('title', '拆开一台电脑'), { size: hs })
  })
  const cs = Math.min((fh - bdH) * 0.85, fw * 0.4)
  const m = chain(root, mT(0, bdH / 2 + fh * 0.1, -cs * 0.2), mRy(-30), mDown(14))
  const kOpen = x.k(0.2, 0.5, E.in2)
  const kE = x.k(0.45, exSec, E.io3)
  // 机箱：半透明外壳
  sc.box(m, 0, 0, cs * 0.25, cs * 0.8, cs, cs * 0.55, {
    fill: rgba(tone(x, '#1B2A44', '#7D8AA0'), 0.72),
    edge: rgba(pal.acc, 0.85),
    edgeW: 1.6,
    back: { fill: tone(x, '#0A1220', '#5B6678') },
    layer: 1,
    blur: x.dof(0.6)
  })
  // 侧板飞走
  if (kOpen < 0.999) sc.box(m, -cs * 0.42 - kOpen * cs * 0.8, -kOpen * cs * 0.2, cs * 0.25, cs * 0.03, cs, cs * 0.55, { fill: tone(x, '#3A4C6B', '#B3BDCB'), alpha: 1 - kOpen, layer: 2, noFit: true })
  const fs = Math.max(fsMin(x), Math.min(fw * 0.032, fh * 0.05))
  parts.forEach((name, i) => {
    const S = PC_SLOTS[i]
    const d = cs * 0.55 * gapK * kE
    const l = Math.hypot(...S.dir) || 1
    const cx = S.p[0] * cs + (S.dir[0] / l) * d
    const cy = S.p[1] * cs + (S.dir[1] / l) * d
    const cz = S.p[2] * cs + (S.dir[2] / l) * d
    const col = S.col === 'pcb' ? tone(x, '#14532D', '#2E7D5B') : S.col === 'metal' ? tone(x, '#55657E', '#9AA6B8') : S.col === 'acc' ? pal.acc : pal.acc2
    const far = c01((cz / cs + 0.3) / 0.9)
    sc.box(m, cx, cy, cz, S.s[0] * cs, S.s[1] * cs, S.s[2] * cs, { fill: mixColor(col, '#000000', 0.25), front: { fill: col }, top: { fill: mixColor(col, '#FFFFFF', 0.2) }, layer: 2, blur: x.dof(far * 0.8) }, { sub: i })
    const tL = mode === 'all' ? 0.45 + exSec * 0.8 : 0.45 + exSec * 0.6 + i * 0.12
    const kL = x.k(tL, 0.35)
    if (kL > 0.01 && name) {
      const a = mApply(chain(mRy(-30), mDown(14)), [cx, cy - S.s[1] * cs * 0.5, cz])
      const mm = chain(root, mT(0, bdH / 2 + fh * 0.1, -cs * 0.2))
      tag(x, mm, name, a[0], a[1] - fs * 0.9, a[2] - cs * 0.2, fs, { alpha: kL, border: rgba(col, 0.9), layer: 8 })
    }
  })
}

// ── motherboard 主板逐件高亮 ────────────────────────────────────────

const MB_SLOTS: Array<{ u: number; v: number; w: number; d: number; h: number; kind: 'sock' | 'ram' | 'pcie' | 'vrm' | 'chip' }> = [
  { u: 0.36, v: 0.32, w: 0.22, d: 0.22, h: 0.035, kind: 'sock' },
  { u: 0.66, v: 0.3, w: 0.05, d: 0.42, h: 0.05, kind: 'ram' },
  { u: 0.42, v: 0.72, w: 0.6, d: 0.05, h: 0.05, kind: 'pcie' },
  { u: 0.14, v: 0.3, w: 0.08, d: 0.34, h: 0.06, kind: 'vrm' },
  { u: 0.72, v: 0.78, w: 0.14, d: 0.14, h: 0.03, kind: 'chip' },
  { u: 0.86, v: 0.45, w: 0.06, d: 0.3, h: 0.04, kind: 'chip' }
]

function motherboard(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const parts = names(x, 'parts', 'CPU 插座,内存插槽,PCIe 插槽,供电').slice(0, MB_SLOTS.length)
  const traces = Math.round(clamp(x.n('traces', 16), 4, 40))
  const flow = clamp(x.n('flowSpeed', 1), 0.2, 3)
  const order = x.s('liftOrder', 'list')
  const bdTop = -fh / 2
  const floorY = -fh * 0.18
  const bdH = floorY - bdTop
  const hs = Math.max(fsMin(x) * 1.25, Math.min(bdH * 0.32, fw * 0.065))
  slab(x, chain(root, mT(0, bdTop + bdH / 2, 0)), fw, bdH, (g, w, h) => {
    headText(x, g, w, h, x.s('title', '主板 = 城市道路网'), { size: hs })
  })
  const bw = fw * 0.86
  const bd = Math.min(fh * 0.7, bw * 0.66)
  const kIn = x.k(0.05, 0.7, E.out3)
  const ang = 70 - 30 * kIn
  const m = chain(root, mT(0, floorY + fh * 0.33, -bd * 0.35), mDown(ang))
  const ph = bw * 0.02
  const T0 = x.T
  sc.box(m, 0, 0, 0, bw, ph, bd, {
    fill: tone(x, '#0B2E22', '#256B4D'),
    layer: 1,
    top: {
      fill: tone(x, '#0F3D2E', '#2E7D5B'),
      tex: (g, w, h) => {
        g.fillStyle = tone(x, '#0F3A2B', '#2E7D5B')
        g.fillRect(0, 0, w, h)
        // 走线：横竖折线，像城市道路
        g.lineCap = 'round'
        for (let i = 0; i < traces; i += 1) {
          const y0 = h * (0.06 + 0.88 * hash(i, 3))
          const xA = w * 0.04
          const xB = w * (0.3 + 0.66 * hash(i, 5))
          const y1 = h * (0.06 + 0.88 * hash(i, 7))
          g.strokeStyle = rgba('#F2C14E', 0.35)
          g.lineWidth = Math.max(1, w * 0.003)
          g.beginPath()
          g.moveTo(xA, y0)
          g.lineTo(xB, y0)
          g.lineTo(xB, y1)
          g.lineTo(w * 0.96, y1)
          g.stroke()
          // 流光：沿这条线跑的一小段
          const L = xB - xA + Math.abs(y1 - y0) + (w * 0.96 - xB)
          const f = (T0 * flow * 0.35 + hash(i, 9)) % 1
          const s = f * L
          let px = xA
          let py = y0
          if (s < xB - xA) px = xA + s
          else if (s < xB - xA + Math.abs(y1 - y0)) {
            px = xB
            py = y0 + Math.sign(y1 - y0) * (s - (xB - xA))
          } else {
            px = xB + (s - (xB - xA) - Math.abs(y1 - y0))
            py = y1
          }
          g.fillStyle = mixColor(pal.acc, '#FFFFFF', 0.4)
          g.beginPath()
          g.arc(px, py, Math.max(1.5, w * 0.005), 0, Math.PI * 2)
          g.fill()
        }
      }
    }
  })
  const n = parts.length
  const fs = Math.max(fsMin(x), Math.min(fw * 0.03, fh * 0.05))
  const t0 = 0.8
  MB_SLOTS.slice(0, Math.max(n, 4)).forEach((S, i) => {
    const rank = order === 'reverse' ? n - 1 - i : order === 'random' ? Math.floor(hash(i, 21) * 97) % Math.max(1, n) : i
    const k = i < n ? x.k(t0 + rank * 0.3, 0.4, E.outBack) : 0
    const cx = (S.u - 0.5) * bw
    const cz = (0.5 - S.v) * bd
    const w = S.w * bw
    const d = S.d * bd
    const h = S.h * bw
    const lift = k * bw * 0.05
    const col = mixColor(tone(x, '#1B2638', '#4A5568'), i % 2 ? pal.acc2 : pal.acc, k * 0.8)
    const y = -ph / 2 - h / 2 - lift
    sc.box(m, cx, y, cz, w, h, d, { fill: mixColor(col, '#000000', 0.25), top: { fill: col, glow: k > 0.5 ? col : undefined, glowA: (k - 0.5) * 1.6, glowBlur: 14 * x.U }, layer: 2 }, { sub: i })
    if (i < n && k > 0.05) {
      const a = mApply(mDown(ang), [cx, y - h, cz])
      const mm = chain(root, mT(0, floorY + fh * 0.33, -bd * 0.35))
      tag(x, mm, parts[i], a[0], a[1] - fs * 1.1, a[2] - 4, fs, { alpha: c01(k * 2), border: rgba(col, 0.9), layer: 6 })
    }
  })
}

// ── cpu-pipeline 指令流水线 ─────────────────────────────────────────

function cpuPipeline(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const st = names(x, 'stages', '取指,解码,执行,写回').slice(0, 7)
  const n = Math.max(1, st.length)
  const tick = clamp(x.n('tickSec', 0.4), 0.15, 1)
  const cnt = Math.round(clamp(x.n('count', 4), 1, 8))
  const hs = Math.max(fsMin(x) * 1.25, Math.min(fh * 0.09, fw * 0.065))
  const bdH = hs * 2.6
  slab(x, chain(root, mT(0, -fh / 2 + bdH / 2, 0)), fw, bdH, (g, w, h) => {
    headText(x, g, w, h, x.s('title', 'CPU 怎么执行指令'), { size: hs })
  })
  const floorY = fh * 0.38
  const floorD = fh * 0.5
  const mF = chain(root, mT(0, floorY, -floorD * 0.1), mDown(24))
  floor(x, mF, 0, 0, -floorD / 2, fw, floorD)
  const sw = (fw * 0.84) / n
  const sh = Math.min((floorY + fh / 2 - bdH) * 0.55, sw * 0.9)
  const sd = floorD * 0.5
  const z = -floorD * 0.5
  const t0 = 0.5
  const clock = (x.T - t0) / tick
  const fs = Math.max(fsMin(x), Math.min(sw * 0.17, sh * 0.2))
  for (let i = 0; i < n; i += 1) {
    const kI = x.k(0.1 + i * 0.08, 0.35, E.outBack)
    if (kI <= 0.001) continue
    const sx = -fw * 0.42 + sw * (i + 0.5)
    const busy = clock >= i && clock < i + cnt
    const lit = clock >= i + 0.5
    const col = mixColor(tone(x, '#1B2A44', '#5B7BA6'), pal.acc, busy ? 0.55 : lit ? 0.3 : 0)
    // 工位 = 立着的门框：上梁 + 两根柱 + 背板，指令方块从门里穿过去
    const H = sh * kI
    sc.box(mF, sx, -H + sh * 0.06, z, sw * 0.86, sh * 0.12, sd, { fill: col, top: { fill: mixColor(col, '#FFFFFF', 0.2), glow: busy ? pal.acc : undefined, glowA: 0.7, glowBlur: 14 * x.U }, layer: 2 }, { sub: i })
    sc.box(mF, sx - sw * 0.4, -H / 2, z, sw * 0.06, H, sd, { fill: mixColor(col, '#000000', 0.2), layer: 2 }, { sub: i + 0.1 })
    sc.box(mF, sx + sw * 0.4, -H / 2, z, sw * 0.06, H, sd, { fill: mixColor(col, '#000000', 0.2), layer: 2 }, { sub: i + 0.2 })
    sc.box(mF, sx, -H / 2, z + sd * 0.45, sw * 0.8, H, sd * 0.1, { fill: tone(x, '#111B2E', '#C9D1DC'), alpha: 0.8, layer: 1 }, { sub: i })
    tag(x, mF, st[i], sx, -H - fs * 1.2, z - sd / 2, fs, { border: rgba(col, 0.9), color: busy ? pal.accInk : pal.ink, layer: 6, maxW: sw * 0.98 })
  }
  // 指令方块：第 j 条第 clock − j 拍在第 floor(clock − j) 个工位，拍末尾滑到下一个
  for (let j = 0; j < cnt; j += 1) {
    const p = clock - j
    if (p < -0.6) continue
    const q = clamp(p, -0.6, n - 0.4)
    const stage = Math.floor(q)
    const slide = E.io3(c01((q - stage - 0.55) / 0.45))
    const pos = stage + slide
    const sx = -fw * 0.42 + sw * (pos + 0.5)
    const cs = Math.min(sw * 0.34, sh * 0.4)
    const col = mixColor(pal.acc2, pal.acc, cnt > 1 ? j / (cnt - 1) : 0)
    const fin = p >= n - 0.4
    const fade = fin && p > n ? c01(1 - (p - n) * 0.8) : 1
    sc.box(mF, sx, -cs / 2 - 2, z - sd * 0.1, cs, cs, cs, { fill: mixColor(col, '#000000', 0.2), front: { fill: col, glow: fin ? col : undefined, glowA: 0.8, glowBlur: 16 * x.U }, top: { fill: mixColor(col, '#FFFFFF', 0.3) }, alpha: c01((p + 0.6) * 2) * fade, layer: 3 }, { sub: 10 + j })
  }
  const kD = x.k(t0 + n * tick, 0.4, E.outBack)
  if (kD > 0.01) tag(x, chain(mF, mT(fw * 0.28, -sh - fs * 2.8, z - sd / 2)), x.s('done', '一条指令走完'), 0, 0, 0, fs * Math.max(0.01, kD), { bg: pal.acc, color: '#06101F', weight: 900, layer: 7 })
}

// ── binary-flip 二进制翻牌 ──────────────────────────────────────────

function binaryFlip(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const bits = x.s('bits', '01000001').replace(/[^01]/g, '').slice(0, 16) || '0'
  const n = bits.length
  const flipSec = clamp(x.n('flipSec', 0.5), 0.2, 1.5)
  const stagger = clamp(x.n('stagger', 0.12), 0, 0.4)
  const weights = x.b('weights', true)
  const hs = Math.max(fsMin(x) * 1.25, Math.min(fh * 0.11, fw * 0.065))
  slab(x, root, fw, fh, (g, w, h) => {
    headText(x, g, w, h, x.s('title', '8 位 = 1 字节'), { size: hs })
  })
  const top = -fh / 2 + Math.min(fw, fh) * 0.07 + hs * 1.7
  const tw = Math.min((fw * 0.9) / n, (fh / 2 - top) * 0.42)
  const th = tw * 1.35
  const fs = Math.max(fsMin(x), tw * 0.22)
  const cy = top + th / 2 + (fh / 2 - top - th - fs * (weights ? 5 : 3.4)) * 0.4
  const m = chain(root, mT(0, cy, -tw * 0.6))
  const t0 = 0.35
  for (let i = 0; i < n; i += 1) {
    const one = bits[i] === '1'
    const k = x.k(t0 + i * stagger, flipSec, E.io3)
    const cx = -((n - 1) / 2) * tw + i * tw
    const mc = chain(m, mRotAt(cx, 0, 0, 180 - 180 * k, 0))
    const col = one ? pal.acc : tone(x, '#1B2A44', '#C9D1DC')
    sc.box(mc, cx, 0, 0, tw * 0.86, th, tw * 0.12, {
      fill: tone(x, '#22344F', '#A9B4C4'),
      layer: 2,
      back: { fill: tone(x, '#2A3D5C', '#8E9AAE') },
      front: {
        fill: col,
        texBg: col,
        glow: one && k > 0.95 ? pal.acc : undefined,
        glowA: 0.8,
        glowBlur: 14 * x.U,
        tex: (g, w, h) => {
          g.fillStyle = col
          g.fillRect(0, 0, w, h)
          g.fillStyle = one ? rgba('#000000', 0.12) : rgba(pal.acc2, 0.55)
          g.fillRect(0, h * 0.49, w, h * 0.02)
          if (!one) g.fillRect(0, h * 0.92, w, h * 0.08)
          txt(g, one ? '1' : '0', w / 2, h / 2, { size: Math.min(w * 0.7, h * 0.55), weight: 900, fam: 'mono', color: one ? '#06101F' : pal.ink, align: 'center', bg: col })
        }
      }
    }, { sub: i })
    if (weights) tag(x, m, String(Math.pow(2, n - 1 - i)), cx, th / 2 + fs * 1.1, -tw * 0.1, fs, { fam: 'num', color: one ? pal.accInk : pal.mute, layer: 5, alpha: c01(k * 2) })
  }
  const kS = x.k(t0 + (n - 1) * stagger + flipSec + 0.1, 0.45, E.outBack)
  if (kS > 0.01) tag(x, chain(m, mT(0, th / 2 + fs * (weights ? 3.2 : 1.8), -tw * 0.3)), x.s('sub', '= 字母 A'), 0, 0, 0, Math.max(fsMin(x) * 1.2, fs * 1.4) * Math.max(0.01, kS), { weight: 900, bg: pal.acc, color: '#06101F', layer: 7 })
}

// ── computer-timeline 计算机发展刻度 ────────────────────────────────

function computerTimeline(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const its = x.list('items', '1946,ENIAC|1971,4004|1981,IBM PC|2026,Rubin').map((f) => ({ y: f[0] ?? '', name: f[1] ?? '' })).filter((it) => it.y || it.name).slice(0, 8)
  if (!its.length) return
  const n = its.length
  const rollSec = clamp(x.n('rollSec', 2.2), 0.5, 5)
  const spacing = clamp(x.n('spacing', 1), 0.6, 1.6)
  const tilt = clamp(x.n('tilt', 28), 10, 60)
  const bdTop = -fh / 2
  const bdBot = -fh * 0.12
  const hs = Math.max(fsMin(x) * 1.25, Math.min((bdBot - bdTop) * 0.26, fw * 0.065))
  slab(x, chain(root, mT(0, (bdTop + bdBot) / 2, 0)), fw, bdBot - bdTop, (g, w, h) => {
    headText(x, g, w, h, x.s('title', '计算机简史'), { size: hs })
  })
  const gapX = n > 1 ? ((fw * 0.8) / (n - 1)) * spacing : 0
  const span = gapX * (n - 1)
  const cw = Math.min(fw * 0.2, n > 1 ? gapX * 0.82 : fw * 0.3)
  const ch = Math.min(fh * 0.34, cw * 0.95)
  const rd = fh * 0.12
  const mR = chain(root, mT(0, fh * 0.34, -rd), mDown(tilt))
  const p = E.io2(c01((x.T - 0.4) / rollSec))
  const cur = -span / 2 + span * p
  const scroll = p * 10
  sc.box(mR, 0, rd * 0.08, 0, span + cw * 1.1, rd * 0.16, rd, {
    fill: tone(x, '#1A2740', '#8E9AAE'),
    layer: 1,
    top: {
      fill: tone(x, '#22324F', '#C9D1DC'),
      tex: (g, w, h) => {
        g.fillStyle = tone(x, '#1C2A44', '#D5DCE6')
        g.fillRect(0, 0, w, h)
        g.strokeStyle = rgba(pal.acc, 0.6)
        g.lineWidth = Math.max(1, w * 0.002)
        const k = 60
        g.beginPath()
        for (let i = 0; i <= k; i += 1) {
          const xx = (((i - (scroll % 1)) / k) * w + w) % w
          const big = (i + Math.floor(scroll)) % 5 === 0
          g.moveTo(xx, 0)
          g.lineTo(xx, h * (big ? 0.6 : 0.3))
        }
        g.stroke()
        const xs = ((cur + (span + cw * 1.1) / 2) / (span + cw * 1.1)) * w
        const gr = g.createLinearGradient(0, 0, xs, 0)
        gr.addColorStop(0, rgba(pal.acc2, 0.15))
        gr.addColorStop(1, rgba(pal.acc, 0.6))
        g.fillStyle = gr
        g.fillRect(0, h * 0.7, xs, h * 0.18)
      }
    }
  })
  // 游标
  sc.box(mR, cur, -rd * 0.02, 0, Math.max(3, fw * 0.006), rd * 0.06, rd * 1.05, { fill: pal.acc, top: { fill: pal.acc, glow: pal.acc, glowA: 0.9, glowBlur: 16 * x.U }, layer: 2 })
  const fsY = Math.max(fsMin(x) * 1.2, Math.min(cw * 0.26, ch * 0.32))
  const fsN = Math.max(fsMin(x), Math.min(cw * 0.15, ch * 0.18))
  its.forEach((it, i) => {
    const xi = -span / 2 + gapX * i
    const u = n > 1 ? i / (n - 1) : 0
    const k = E.outBack(c01((p - u) * 5 + 1 - (i === 0 ? 0 : 0.6)))
    const passed = p >= u - 1e-3
    const last = i === n - 1
    const a = -90 + (90 + tilt) * (passed ? k : 0)
    const mc = chain(mR, mT(xi, 0, -rd * 0.1), mRotAt(0, 0, 0, a, 0))
    const col = last && passed ? pal.acc : passed ? mixColor(tone(x, '#1E3354', '#FFFFFF'), pal.acc2, 0.2) : tone(x, '#17233A', '#C9D1DC')
    const face = last && passed ? mixColor(pal.acc, '#04121C', 0.15) : tone(x, '#0F1B30', '#FFFFFF')
    sc.box(mc, 0, -ch / 2, 0, cw, ch, Math.max(2, cw * 0.05), {
      fill: col,
      layer: 3,
      front: {
        fill: face,
        texBg: face,
        glow: last && k > 0.95 ? pal.acc : undefined,
        glowA: 0.8,
        glowBlur: 18 * x.U,
        tex: (g, w, h) => {
          g.fillStyle = face
          g.fillRect(0, 0, w, h)
          g.fillStyle = col
          g.fillRect(0, 0, w, h * 0.06)
          txt(g, it.y, w / 2, h * 0.4, { size: fsY, weight: 900, fam: 'num', color: last ? '#FFFFFF' : pal.accInk, align: 'center', maxW: w * 0.9, bg: face })
          txt(g, it.name, w / 2, h * 0.75, { size: fsN, weight: 700, color: last ? '#FFFFFF' : pal.ink, align: 'center', maxW: w * 0.9, bg: face })
        }
      }
    }, { sub: i })
  })
}

// ── von-neumann 冯·诺依曼结构总线 ───────────────────────────────────

function vonNeumann(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const U5 = names(x, 'units', '运算器,控制器,存储器,输入,输出')
  const lab = (i: number): string => U5[i] ?? ''
  const speed = clamp(x.n('busSpeed', 1), 0.2, 3)
  const ring = x.s('layoutMode', 'row') === 'ring'
  const hs = Math.max(fsMin(x) * 1.25, Math.min(fh * 0.1, fw * 0.065))
  slab(x, root, fw, fh, (g, w, h) => {
    headText(x, g, w, h, x.s('title', '冯·诺依曼结构'), { size: hs, sub: x.s('sub', '1945 · 程序和数据存在一起') })
  })
  const top = -fh / 2 + Math.min(fw, fh) * 0.07 + hs * 2.5
  const ah = fh / 2 - top
  const cy = top + ah * 0.52
  const horiz = fw / fh >= 1.1
  const bw = Math.min(fw * (horiz ? 0.17 : 0.28), ah * 0.5)
  const bh = Math.min(ah * 0.24, bw * 0.55)
  const bd = bw * 0.4
  // 0 运算器 1 控制器 2 存储器 3 输入 4 输出
  let P: Array<[number, number]>
  if (ring) {
    const rx = Math.min(fw * 0.36, (fw - bw) / 2)
    const ry = ah * 0.34
    P = [-90, -18, 54, 126, 198].map((d) => [rx * Math.cos((d * Math.PI) / 180), cy + ry * Math.sin((d * Math.PI) / 180)] as [number, number])
    P = [P[1], P[0], P[2], P[4], P[3]]
  } else if (horiz) {
    P = [[-fw * 0.08, cy + bh * 0.85], [-fw * 0.08, cy - bh * 0.85], [fw * 0.2, cy], [-fw * 0.36, cy], [fw * 0.4, cy + bh * 1.2]]
  } else {
    P = [[-fw * 0.2, cy + bh * 0.2], [-fw * 0.2, cy - bh * 1.3], [fw * 0.22, cy - bh * 0.55], [-fw * 0.2, cy + bh * 1.7], [fw * 0.22, cy + bh * 1.3]]
  }
  const m = chain(root, mT(0, 0, -bd * 1.2))
  const fs = Math.max(fsMin(x), Math.min(bw * 0.18, bh * 0.38))
  const cols = [pal.acc, pal.acc, pal.acc2, tone(x, '#3E5F8C', '#5B7BA6'), tone(x, '#3E5F8C', '#5B7BA6')]
  for (let i = 0; i < 5; i += 1) {
    const k = x.k(0.2 + i * 0.15, 0.4, E.outBack)
    if (k <= 0.001) continue
    const col = mixColor(tone(x, '#1E3354', '#4E6E9A'), cols[i], 0.45)
    blk(x, m, P[i][0], P[i][1] - (1 - k) * fh * 0.3, 0, bw, bh, bd, col, { text: lab(i), fs, alpha: c01(k * 1.6), layer: 2, sub: i, edge: rgba(cols[i], 0.6) })
  }
  // 总线
  const links: Array<[number, number]> = [[3, 1], [1, 0], [0, 2], [1, 2], [0, 4]]
  const kB = x.k(1.0, 0.6)
  const lw = Math.max(2, 3 * x.U)
  links.forEach(([a, b], i) => {
    sc.line(m, [[P[a][0], P[a][1], -bd * 0.1], [P[b][0], P[b][1], -bd * 0.1]], rgba(pal.acc, 0.75), lw, { layer: 1, k: c01(kB * 1.4 - i * 0.1), glow: 8 * x.U })
  })
  // 数据光点：在存储器和运算器之间来回
  if (kB > 0.99) {
    const f = (x.T * speed * 0.5) % 2
    const u = f < 1 ? f : 2 - f
    const ax = P[2][0] + (P[0][0] - P[2][0]) * u
    const ay = P[2][1] + (P[0][1] - P[2][1]) * u
    const s = Math.max(4, bw * 0.08)
    sc.box(m, ax, ay, -bd * 0.6, s, s, s, { fill: '#FFFFFF', front: { fill: mixColor(pal.acc, '#FFFFFF', 0.6), glow: pal.acc, glowA: 1, glowBlur: 16 * x.U }, layer: 4, noFit: true })
    const f2 = (x.T * speed * 0.5 + 0.5) % 2
    const u2 = f2 < 1 ? f2 : 2 - f2
    sc.box(m, P[1][0] + (P[2][0] - P[1][0]) * u2, P[1][1] + (P[2][1] - P[1][1]) * u2, -bd * 0.6, s * 0.8, s * 0.8, s * 0.8, { fill: '#FFFFFF', front: { fill: mixColor(pal.acc2, '#FFFFFF', 0.5), glow: pal.acc2, glowA: 1, glowBlur: 14 * x.U }, layer: 4, noFit: true })
  }
}

export const PC_CARDS: TfCard[] = [
  {
    id: 'pc-explode',
    cn: '主机爆炸图',
    cat: 'tf-pc',
    family: 'tech',
    sec: 6,
    still: 2.4,
    aspect: [0.8, 2.4],
    alpha: true,
    fit: 'wide',
    tags: ['电脑', '主机', '拆开', '零件', '主板', '处理器', '内存条', '硬盘', '显卡', '电源', '组成'],
    note: '口播说到一台电脑由哪些零件组成、拆开来看时用：半透明机箱斜放，侧板飞走，零件沿各自方向拉开，每个零件标出名字。',
    uses: ['dof'],
    defaults: { yaw: 6, pitch: 4, appear: 'fly' },
    layout: 'host-push',
    params: [
      T('title', '标题', '拆开一台电脑'),
      T('parts', '零件名字（逗号分开，最多 8 个）', '主板,处理器,内存条,硬盘,显卡,电源'),
      R('gap', '拉开的距离', 'look', 0.3, 2, 0.05, 1),
      R('explodeSec', '拆开用时', 'anim', 0.3, 4, 0.05, 1.4, '秒'),
      Sel('labelMode', '名字怎么出来', 'anim', 'seq', [
        ['seq', '一个接一个'],
        ['all', '一起出来']
      ])
    ],
    sounds: [
      { at: 0.2, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.5, sfx: 'data-transfer', gain: -16 },
      { at: 1.6, sfx: 'tick', gain: -16 },
      { at: 2.2, sfx: 'reveal', gain: -16 }
    ],
    draw: pcExplode
  },
  {
    id: 'motherboard',
    cn: '主板逐件高亮',
    cat: 'tf-pc',
    family: 'tech',
    sec: 6,
    still: 2.3,
    aspect: [0.8, 2.4],
    alpha: true,
    fit: 'wide',
    tags: ['主板', '插槽', '线路', '道路网', '连接', 'PCIe', '内存插槽', 'CPU 插座', '供电'],
    note: '口播说到主板、各个部件插在上面、数据沿线路跑时用：主板从俯视倾斜进来，走线上光点流动，部件按顺序抬起高亮并标出名字。',
    defaults: { yaw: 8, pitch: 4, appear: 'tip' },
    layout: 'split-half',
    params: [
      T('title', '标题', '主板 = 城市道路网'),
      T('parts', '部件名字（逗号分开，最多 6 个）', 'CPU 插座,内存插槽,PCIe 插槽,供电'),
      R('traces', '走线条数', 'look', 4, 40, 1, 16),
      R('flowSpeed', '流光速度', 'anim', 0.2, 3, 0.05, 1),
      Sel('liftOrder', '抬起顺序', 'anim', 'list', [
        ['list', '按名字顺序'],
        ['reverse', '倒过来'],
        ['random', '打乱']
      ])
    ],
    sounds: [
      { at: 0.1, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.8, sfx: 'tick', gain: -16 },
      { at: 1.7, sfx: 'data', gain: -16 }
    ],
    draw: motherboard
  },
  {
    id: 'cpu-pipeline',
    cn: '指令流水线',
    cat: 'tf-pc',
    family: 'tech',
    sec: 6,
    still: 2.3,
    aspect: [0.8, 2.6],
    alpha: true,
    fit: 'wide',
    tags: ['CPU', '指令', '流水线', '取指', '解码', '执行', '写回', '大脑', '按顺序'],
    note: '口播说到 CPU 按步骤执行指令（取指、解码、执行、写回）时用：几个门框工位排开，指令方块一拍一拍错开穿过去，第一条走完时标出来。',
    defaults: { yaw: 10, pitch: 6, appear: 'swing' },
    layout: 'pip-tilt',
    params: [
      T('title', '标题', 'CPU 怎么执行指令'),
      T('stages', '各阶段（逗号分开）', '取指,解码,执行,写回'),
      T('done', '走完时弹出的字', '一条指令走完'),
      R('tickSec', '每一拍的时长', 'anim', 0.15, 1, 0.05, 0.4, '秒'),
      R('count', '指令方块数', 'look', 1, 8, 1, 4)
    ],
    sounds: [
      { at: 0.5, sfx: 'tick', gain: -16 },
      { at: 1.3, sfx: 'computer', gain: -18 },
      { at: 2.1, sfx: 'ding', gain: -16 }
    ],
    draw: cpuPipeline
  },
  {
    id: 'binary-flip',
    cn: '二进制翻牌',
    cat: 'tf-pc',
    family: 'tech',
    sec: 6,
    still: 2.3,
    aspect: [0.9, 2.6],
    alpha: true,
    fit: 'wide',
    tags: ['二进制', '0 和 1', '字节', '位', '编码', '数字', '翻牌', '存储方式'],
    note: '口播说到电脑里一切都是 0 和 1、8 位一个字节时用：一排翻牌依次翻到 0 / 1，下面标出每一位的权重，最后弹出它代表的字。',
    defaults: { yaw: 8, pitch: 6, appear: 'flip' },
    layout: 'overlay-side',
    params: [
      T('title', '标题', '8 位 = 1 字节'),
      T('bits', '各位（0 / 1，最多 16 位）', '01000001'),
      T('sub', '最后弹出的字', '= 字母 A'),
      B('weights', '牌子下面标权重', 'look', true),
      R('flipSec', '每块翻牌用时', 'anim', 0.2, 1.5, 0.05, 0.5, '秒'),
      R('stagger', '相邻两块错开', 'anim', 0, 0.4, 0.01, 0.12, '秒')
    ],
    sounds: [
      { at: 0.35, sfx: 'tick', gain: -16 },
      { at: 1.0, sfx: 'data', gain: -18 },
      { at: 2.1, sfx: 'ding', gain: -16 }
    ],
    draw: binaryFlip
  },
  {
    id: 'computer-timeline',
    cn: '计算机发展刻度',
    cat: 'tf-pc',
    family: 'tech',
    sec: 6,
    still: 2.9,
    aspect: [0.9, 2.6],
    alpha: true,
    fit: 'wide',
    tags: ['历史', '发展', '年代', 'ENIAC', '时间线', '计算机简史', '八十年', '走过'],
    note: '口播说到计算机发展的几个年份、从哪一年走到哪一年时用：倒放的年代牌沿 3D 刻度尺排开，游标滚过去，到点的牌子立起翻正，最后一年亮。',
    defaults: { yaw: 8, pitch: 4, appear: 'swing' },
    layout: 'overlay-lower',
    params: [
      T('title', '标题', '计算机简史'),
      T('items', '各项（年份,名字｜…，最多 8 项）', '1946,ENIAC|1971,4004|1981,IBM PC|2026,Rubin'),
      R('rollSec', '游标滚完用时', 'anim', 0.5, 5, 0.1, 2.2, '秒'),
      R('spacing', '牌子间距', 'look', 0.6, 1.6, 0.05, 1),
      R('tilt', '刻度尺俯视角', 'look', 10, 60, 1, 28, '°')
    ],
    sounds: [
      { at: 0.4, sfx: 'scroll', gain: -18 },
      { at: 1.2, sfx: 'tick', gain: -16 },
      { at: 2.7, sfx: 'reveal', gain: -14 }
    ],
    draw: computerTimeline
  },
  {
    id: 'von-neumann',
    cn: '冯·诺依曼结构总线',
    cat: 'tf-pc',
    family: 'tech',
    sec: 6,
    still: 2.0,
    aspect: [0.7, 2.4],
    alpha: true,
    fit: 'any',
    tags: ['冯诺依曼', '结构', '运算器', '控制器', '存储器', '输入输出', '总线', '原理', '没变'],
    note: '口播说到冯·诺依曼结构、电脑由运算、控制、存储、输入输出组成、程序和数据存在一起时用：五个模块依次落位，总线点亮，数据光点在存储器和运算器之间来回跑。',
    defaults: { yaw: 8, pitch: 6, appear: 'unfold' },
    layout: 'full-dof',
    params: [
      T('title', '标题', '冯·诺依曼结构'),
      T('sub', '副标题', '1945 · 程序和数据存在一起'),
      T('units', '五个模块（运算器,控制器,存储器,输入,输出 的顺序）', '运算器,控制器,存储器,输入,输出'),
      R('busSpeed', '数据光点速度', 'anim', 0.2, 3, 0.05, 1),
      Sel('layoutMode', '排法', 'look', 'row', [
        ['row', '经典结构图'],
        ['ring', '围成一圈']
      ])
    ],
    sounds: [
      { at: 0.2, sfx: 'thud', gain: -18 },
      { at: 1.0, sfx: 'electric-charge', gain: -16 },
      { at: 1.8, sfx: 'data-transfer', gain: -16 }
    ],
    draw: vonNeumann
  }
]
