/**
 * 三维动效 风格5「手绘科普」的电学演示：波形（交流 / 直流 / 三相）、发电机、变压器、输电线路（特高压）、线损、电路。
 * 画法约定见 fxEb7SciScenes.ts（Scene / SceneDef）。
 */
import {
  arrow,
  back,
  ball,
  boltPts,
  clamp,
  clamp01,
  dots,
  easeInOut,
  easeOut,
  ellPts,
  fitSize,
  hatch,
  insetB,
  lerp,
  line,
  mix,
  paint,
  poly,
  popChars,
  prog,
  puff,
  rectPts,
  rgba,
  rnd,
  segPts,
  sparkle,
  spring,
  starPts,
  stroke,
  text,
  textBlock,
  wob,
  type Box,
  type Ink,
  type P
} from './fxEb7SciKit'
import { bulb, fatCurve, pn, ps, scope, tag, twinkles, type Scene, type SceneDef } from './fxEb7SciScenes'

const TAU = Math.PI * 2

/** 沿折线走到 f（0..1）的位置 */
function along(pts: P[], f: number): P {
  const lens: number[] = []
  let total = 0
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i] as P
    const b = pts[i + 1] as P
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    lens.push(l)
    total += l
  }
  let d = clamp01(f) * total
  for (let i = 0; i < lens.length; i += 1) {
    const l = lens[i] as number
    if (d <= l || i === lens.length - 1) {
      const a = pts[i] as P
      const b = pts[i + 1] as P
      const u = l > 0 ? clamp01(d / l) : 0
      return [lerp(a[0], b[0], u), lerp(a[1], b[1], u)]
    }
    d -= l
  }
  return pts[0] as P
}

/** 矩形一圈（顺时针，从左上角起）走到 f 的位置 */
function perimPt(r: Box, f: number): P {
  const per = 2 * (r.w + r.h)
  let d = (((f % 1) + 1) % 1) * per
  if (d < r.w) return [r.x + d, r.y]
  d -= r.w
  if (d < r.h) return [r.x + r.w, r.y + d]
  d -= r.h
  if (d < r.w) return [r.x + r.w - d, r.y + r.h]
  d -= r.w
  return [r.x, r.y + r.h - d]
}

/** 一段铜导线（粗墨边 + 铜色） */
function copper(k: Ink, pts: P[], w: number, seed: number, hot = 0): void {
  const path = wob(k, pts, false, seed, 0.5)
  stroke(k, path, w + k.lw * 1.3)
  stroke(k, path, w, mix(mix(k.pal.o, k.pal.y, 0.35), k.pal.r, hot))
}

// ── 波形 ─────────────────────────────────────────────────────────────

function graph(k: Ink, g: Box, kind: 'ac' | 'dc' | '3ph', a: number, seed: number, label: string, labelCol: string): void {
  const { pal } = k
  scope(k, g, seed)
  const x0 = g.x + g.w * 0.05
  const x1 = g.x + g.w * 0.96
  const midY = kind === 'dc' ? g.y + g.h * 0.8 : g.y + g.h * 0.54
  arrow(k, x0, midY, x1, midY, seed + 1, { lw: k.lw * 0.8, head: k.S * 0.014 })
  arrow(k, x0, g.y + g.h * 0.95, x0, g.y + g.h * 0.12, seed + 2, { lw: k.lw * 0.8, head: k.S * 0.014 })
  const rev = easeOut(prog(a, 0.15, 0.8))
  const xr = x0 + (x1 - x0) * rev
  const ph = a * TAU * 0.55
  const lam = g.w / 2.3
  const A = g.h * 0.3
  const fs: Array<{ col: string; f: (x: number) => number }> = []
  if (kind === 'dc') fs.push({ col: pal.r, f: () => g.y + g.h * 0.36 })
  else if (kind === 'ac') fs.push({ col: pal.m, f: (x) => midY - A * Math.sin((TAU * (x - g.x)) / lam - ph) })
  else [pal.y, pal.g, pal.r].forEach((col, j) => fs.push({ col, f: (x) => midY - A * Math.sin((TAU * (x - g.x)) / lam - ph - (j * TAU) / 3) }))
  fs.forEach((cv, j) => {
    const pts: P[] = []
    const n = 64
    for (let i = 0; i <= n; i += 1) {
      const x = lerp(x0, xr, i / n)
      pts.push([x, cv.f(x) + (kind === 'dc' ? Math.sin(x * 0.05 + a * 3) * g.h * 0.004 : 0)])
    }
    fatCurve(k, pts, cv.col, k.lw * 1.3, seed + 10 + j)
  })
  if (rev > 0.8) {
    const bx = x0 + (x1 - x0) * 0.8
    const first = fs[0]
    if (first) {
      const by = first.f(bx)
      ball(k, bx, by, g.h * 0.055, pal.y, seed + 20)
      sparkle(k, bx, by, g.h * 0.09, '#ffffff', a * 5, seed + 21)
    }
  }
  if (label) tag(k, label, g.x + g.w / 2, g.y + g.h * 0.1, Math.min(g.h * 0.08, g.w * 0.05), labelCol, { rot: -0.03, scale: back(prog(a, 0.2, 0.35)), maxW: g.w * 0.86 })
}

/** 导线里的电子：直流一路往前流，交流来回晃 */
function electrons(k: Ink, w: Box, mode: 'ac' | 'dc', a: number, seed: number, phase = 0): void {
  const { pal } = k
  const y = w.y + w.h / 2
  copper(k, segPts(w.x, y, w.x + w.w, y, 8), w.h * 0.42, seed)
  const n = 9
  const sp = w.w / n
  for (let i = 0; i < n; i += 1) {
    const x = mode === 'dc' ? w.x + ((sp * (i + 0.5) + a * w.w * 0.16) % w.w) : w.x + sp * (i + 0.5) + Math.sin(a * TAU * 0.55 + phase) * sp * 0.38
    ball(k, x, y, w.h * 0.17, pal.c, seed + i, '-', pal.ink)
  }
  const vel = mode === 'dc' ? 1 : Math.cos(a * TAU * 0.55 + phase)
  const L = w.w * 0.16 * vel
  if (Math.abs(vel) > 0.15) arrow(k, w.x + w.w / 2 - L / 2, w.y - w.h * 0.08, w.x + w.w / 2 + L / 2, w.y - w.h * 0.08, seed + 40, { color: pal.r, lw: k.lw * 1.3, head: Math.min(k.S * 0.02, Math.abs(L) * 0.4) })
}

function sWave(s: Scene): void {
  const { k, b, a, p } = s
  const { pal } = k
  const mode = ps(p, 'mode', 'ac').toLowerCase()
  const hz = ps(p, 'hz', '50')
  if (mode === 'acdc') {
    const h = b.h * 0.47
    graph(k, { x: b.x, y: b.y, w: b.w, h }, 'dc', a, s.seed, ps(p, 'label', '直流 DC：一直往一个方向'), pal.b)
    graph(k, { x: b.x, y: b.y + b.h - h, w: b.w, h }, 'ac', a - 0.3, s.seed + 50, ps(p, 'label2', `交流 AC：每秒来回 ${hz} 次`), pal.m)
    return
  }
  const kind = mode === '3phase' || mode === '3ph' ? '3ph' : mode === 'dc' ? 'dc' : 'ac'
  const def = kind === 'dc' ? '直流电 DC' : kind === 'ac' ? `交流电 AC · ${hz} Hz` : '三相交流电：三根线错开 120°'
  graph(k, { x: b.x, y: b.y, w: b.w, h: b.h * 0.72 }, kind, a, s.seed, ps(p, 'label', def), kind === 'dc' ? pal.b : pal.m)
  const wa = easeOut(prog(a, 0.5, 0.4))
  if (wa <= 0) return
  k.c.save()
  k.c.globalAlpha *= wa
  if (kind === '3ph') {
    for (let j = 0; j < 3; j += 1) electrons(k, { x: b.x + b.w * 0.04, y: b.y + b.h * (0.76 + j * 0.08), w: b.w * 0.92, h: b.h * 0.07 }, 'ac', a, s.seed + 60 + j * 10, -j * (TAU / 3))
  } else electrons(k, { x: b.x + b.w * 0.04, y: b.y + b.h * 0.79, w: b.w * 0.92, h: b.h * 0.17 }, kind, a, s.seed + 60)
  k.c.restore()
}

// ── 发电机 ───────────────────────────────────────────────────────────

function sGenerator(s: Scene): void {
  const { k, b, a, p } = s
  const { pal, c } = k
  const wide = b.w >= b.h * 1.05
  const top = b.h * 0.12
  tag(k, ps(p, 'label', '磁铁转起来，线圈里就有了电'), b.x + b.w / 2, b.y + top * 0.45, Math.min(top * 0.42, b.w * 0.04), pal.b, { rot: -0.02, scale: back(prog(a, 0.1, 0.35)), maxW: b.w * 0.92 })
  const mb: Box = wide ? { x: b.x, y: b.y + top, w: b.w * 0.58, h: b.h - top } : { x: b.x, y: b.y + top, w: b.w, h: (b.h - top) * 0.55 }
  const rb: Box = wide ? { x: b.x + b.w * 0.6, y: b.y + top, w: b.w * 0.4, h: b.h - top } : { x: b.x, y: mb.y + mb.h, w: b.w, h: b.h - top - mb.h }
  const sp = 0.5
  const w0 = 3.4
  const thOf = (t: number): number => (t <= 0 ? 0 : w0 * (t - sp * (1 - Math.exp(-t / sp))))
  const emfOf = (t: number): number => (t <= 0 ? 0 : Math.sin(thOf(t)) * (1 - Math.exp(-t / sp)))
  const th = thOf(a)
  const emf = emfOf(a)
  const cx = mb.x + mb.w / 2
  const cy = mb.y + mb.h / 2
  const R = Math.min(mb.w * 0.4, mb.h * 0.44) * spring(a, 1.2)
  if (R < 4) return
  // 磁感线（跟着磁铁转）
  c.save()
  c.setLineDash([k.S * 0.01, k.S * 0.012])
  c.lineDashOffset = -a * k.S * 0.05
  for (let j = 0; j < 3; j += 1) stroke(k, wob(k, ellPts(cx, cy, R * (0.62 + j * 0.17), R * (0.22 + j * 0.12), 30, th), true, s.seed + j, 0.5), k.lw * 0.6, rgba(pal.ink, 0.4))
  c.restore()
  // 两边的线圈（定子）
  const hot = Math.abs(emf)
  for (const side of [-1, 1]) {
    const x = cx + side * R * 0.9
    const core: Box = { x: x - R * 0.09, y: cy - R * 0.62, w: R * 0.18, h: R * 1.24 }
    paint(k, wob(k, rectPts(core, R * 0.04, k.S * 0.03), true, s.seed + side * 5, 0.4), mix(pal.b, pal.paper, 0.5), { off: 0.005 })
    const loops = 7
    for (let i = 0; i < loops; i += 1) {
      const y = cy - R * 0.5 + (i * R) / (loops - 1)
      const ring = wob(k, ellPts(x, y, R * 0.19, R * 0.075, 16), true, s.seed + side * 10 + i, 0.4)
      stroke(k, ring, k.lw * 2.4)
      stroke(k, ring, k.lw * 1.2, mix(pal.o, pal.y, hot * (0.5 + 0.5 * Math.sin(i * 0.9 - a * 8))))
    }
  }
  // 磁铁
  c.save()
  c.translate(cx, cy)
  c.rotate(th)
  const ml = R * 0.64
  const mt = R * 0.2
  paint(k, wob(k, rectPts({ x: 0, y: -mt, w: ml, h: mt * 2 }, mt * 0.25, k.S * 0.02), true, s.seed + 30, 0.4), pal.r, { off: 0.006 })
  paint(k, wob(k, rectPts({ x: -ml, y: -mt, w: ml, h: mt * 2 }, mt * 0.25, k.S * 0.02), true, s.seed + 31, 0.4), pal.b, { off: 0.006 })
  text(k, 'N', ml * 0.6, 0, mt * 1.2, { fill: '#fffdf5', font: 'luckiest', lw: mt * 0.15, shade: null, tilt: 0 })
  text(k, 'S', -ml * 0.6, 0, mt * 1.2, { fill: '#fffdf5', font: 'luckiest', lw: mt * 0.15, shade: null, tilt: 0 })
  c.restore()
  ball(k, cx, cy, R * 0.08, pal.paper2, s.seed + 32)
  // 灯泡 + 导线
  const rB = Math.min(rb.w, rb.h) * (wide ? 0.15 : 0.22)
  const bx = wide ? rb.x + rb.w * 0.5 : rb.x + rb.w * 0.25
  const by = wide ? rb.y + rb.h * 0.28 : rb.y + rb.h * 0.36
  const xr = cx + R * 1.1
  const wA: P[] = [[xr, cy - R * 0.32], [bx - rB * 1.5, cy - R * 0.32], [bx - rB * 1.5, by + rB * 2.2], [bx - rB * 0.22, by + rB * 2.2], [bx - rB * 0.22, by + rB * 1.6]]
  const wB: P[] = [[xr, cy + R * 0.32], [bx + rB * 1.3, cy + R * 0.32], [bx + rB * 1.3, by + rB * 2.5], [bx + rB * 0.22, by + rB * 2.5], [bx + rB * 0.22, by + rB * 1.6]]
  if (!wide) {
    wA[1] = [xr + R * 0.15, cy - R * 0.32]
    wA[2] = [xr + R * 0.15, by + rB * 2.2]
    wB[1] = [xr + R * 0.3, cy + R * 0.32]
    wB[2] = [xr + R * 0.3, by + rB * 2.5]
  }
  for (const [i, wpts] of [wA, wB].entries()) {
    stroke(k, wob(k, wpts, false, s.seed + 40 + i, 0.4), k.lw * 1.1)
    for (let m = 0; m < 3; m += 1) {
      const f = (((a * 0.7 * Math.sign(emf || 1) * (i ? -1 : 1) + m / 3) % 1) + 1) % 1
      const q = along(wpts, f)
      sparkle(k, q[0], q[1], k.S * 0.016 * hot, pal.y, a * 8, s.seed + m)
    }
  }
  bulb(k, bx, by, rB, hot ** 0.7, s.seed + 50)
  // 示波器：电压随时间
  const g: Box = wide ? { x: rb.x + rb.w * 0.06, y: rb.y + rb.h * 0.7, w: rb.w * 0.88, h: rb.h * 0.27 } : { x: rb.x + rb.w * 0.5, y: rb.y + rb.h * 0.08, w: rb.w * 0.48, h: rb.h * 0.84 }
  scope(k, g, s.seed + 60)
  const pts: P[] = []
  for (let i = 0; i <= 48; i += 1) {
    const tt = a - (1 - i / 48) * 1.8
    pts.push([g.x + g.w * 0.05 + g.w * 0.9 * (i / 48), g.y + g.h / 2 - emfOf(tt) * g.h * 0.36])
  }
  fatCurve(k, pts, pal.m, k.lw * 1.1, s.seed + 61)
  const last = pts[pts.length - 1] as P
  ball(k, last[0], last[1], g.h * 0.06, pal.y, s.seed + 62)
}

// ── 变压器 ───────────────────────────────────────────────────────────

function sTransformer(s: Scene): void {
  const { k, b, a, p } = s
  const { pal, c } = k
  const up = ps(p, 'mode', 'up') !== 'down'
  const from = ps(p, 'from', up ? '20 kV' : '500 kV')
  const to = ps(p, 'to', up ? '1000 kV' : '10 kV')
  const n1 = up ? 3 : 8
  const n2 = up ? 8 : 3
  const note = ps(p, 'note')
  const nb = note ? b.h * 0.12 : 0
  const bb: Box = { ...b, h: b.h - nb }
  const wide = bb.w >= bb.h * 1.1
  const core: Box = wide ? { x: bb.x + bb.w * 0.29, y: bb.y + bb.h * 0.1, w: bb.w * 0.42, h: bb.h * 0.7 } : { x: bb.x + bb.w * 0.14, y: bb.y + bb.h * 0.04, w: bb.w * 0.72, h: bb.h * 0.5 }
  const gi: Box = wide ? { x: bb.x, y: bb.y + bb.h * 0.28, w: bb.w * 0.25, h: bb.h * 0.32 } : { x: bb.x, y: bb.y + bb.h * 0.64, w: bb.w * 0.47, h: bb.h * 0.22 }
  const go: Box = wide ? { x: bb.x + bb.w * 0.75, y: gi.y, w: gi.w, h: gi.h } : { x: bb.x + bb.w * 0.53, y: gi.y, w: gi.w, h: gi.h }
  const T = Math.min(core.w, core.h) * 0.2
  const e = spring(a, 1.1)
  c.save()
  c.translate(core.x + core.w / 2, core.y + core.h / 2)
  c.scale(e, e)
  c.translate(-(core.x + core.w / 2), -(core.y + core.h / 2))
  const legL = core.x + T / 2
  const legR = core.x + core.w - T / 2
  const yTop = core.y + T * 1.35
  const yBot = core.y + core.h - T * 1.35
  const loopsY = (n: number): number[] => Array.from({ length: n }, (_, i) => lerp(yTop, yBot, n === 1 ? 0.5 : i / (n - 1)))
  const coilHalf = (x: number, n: number, front: boolean, seed: number): void => {
    loopsY(n).forEach((y, i) => {
      const arc = wob(k, ellPts(x, y, T * 0.9, T * 0.28, 12, 0, front ? 0 : Math.PI, front ? Math.PI : TAU), false, seed + i, 0.3)
      stroke(k, arc, k.lw * 2.6)
      stroke(k, arc, k.lw * 1.3, mix(pal.o, pal.y, 0.5 + 0.5 * Math.sin(i * 0.8 - a * 7)))
    })
  }
  coilHalf(legL, n1, false, s.seed)
  coilHalf(legR, n2, false, s.seed + 20)
  // 铁芯（中间挖空）
  const ring = wob(k, rectPts(core, T * 0.3, k.S * 0.03), true, s.seed + 40, 0.5)
  ring.addPath(wob(k, rectPts(insetB(core, T), T * 0.15, k.S * 0.03).reverse(), true, s.seed + 41, 0.5))
  paint(k, ring, mix(pal.b, pal.paper, 0.5), { off: 0.008 })
  hatch(k, ring, core, pal.ink, 0.012, Math.PI / 2, 0.22, s.seed)
  // 磁通：沿铁芯一圈跑
  const mid = insetB(core, T / 2)
  c.save()
  c.setLineDash([k.S * 0.02, k.S * 0.016])
  c.lineDashOffset = -a * k.S * 0.12
  stroke(k, wob(k, rectPts(mid, T * 0.3, k.S * 0.03), true, s.seed + 42, 0.3), k.lw * 1.2, pal.c)
  c.restore()
  for (let i = 0; i < 4; i += 1) {
    const f = a * 0.18 + i / 4
    const q = perimPt(mid, f)
    const q2 = perimPt(mid, f + 0.01)
    const ang = Math.atan2(q2[1] - q[1], q2[0] - q[0])
    const h = T * 0.32
    paint(k, wob(k, [[q[0] + Math.cos(ang) * h, q[1] + Math.sin(ang) * h], [q[0] + Math.cos(ang + 2.4) * h, q[1] + Math.sin(ang + 2.4) * h], [q[0] + Math.cos(ang - 2.4) * h, q[1] + Math.sin(ang - 2.4) * h]], true, s.seed + 50 + i, 0.2), pal.c, { shade: null, lw: k.lw * 0.7 })
  }
  coilHalf(legL, n1, true, s.seed)
  coilHalf(legR, n2, true, s.seed + 20)
  // 中间：升压 / 降压
  const word = up ? '升压' : '降压'
  const wz = Math.min(core.w - T * 2.4, core.h - T * 2.4) * 0.36
  text(k, word, core.x + core.w / 2, core.y + core.h / 2 - wz * 0.25, wz, { fill: up ? pal.r : pal.b, shade: mix(up ? pal.r : pal.b, pal.ink, 0.6), fx: popChars(a - 0.4, 0.08, 0.4, 0.3, wz * 0.3) })
  const ay = core.y + core.h / 2 + wz * 0.7
  const au = easeOut(prog(a, 0.7, 0.4))
  if (au > 0) arrow(k, core.x + core.w / 2, up ? ay + wz * 0.4 : ay - wz * 0.2, core.x + core.w / 2, up ? ay + wz * 0.4 - wz * 0.6 * au : ay - wz * 0.2 + wz * 0.6 * au, s.seed + 60, { color: up ? pal.r : pal.b, lw: k.lw * 1.6 })
  c.restore()
  // 输入 / 输出波形 + 电压牌
  const ph = a * TAU * 0.55
  const wave = (g: Box, amp: number, col: string, seed: number): void => {
    scope(k, g, seed)
    const pts: P[] = []
    for (let i = 0; i <= 40; i += 1) pts.push([g.x + g.w * (0.05 + 0.9 * (i / 40)), g.y + g.h / 2 - Math.sin(i * 0.42 - ph) * g.h * amp])
    fatCurve(k, pts, col, k.lw * 1.1, seed + 1)
  }
  const ge = easeOut(prog(a, 0.3, 0.4))
  if (ge > 0) {
    c.save()
    c.globalAlpha *= ge
    wave(gi, up ? 0.12 : 0.36, pal.m, s.seed + 70)
    wave(go, up ? 0.36 : 0.12, pal.r, s.seed + 80)
    const tz = Math.min(gi.h * 0.2, gi.w * 0.11)
    tag(k, from, gi.x + gi.w / 2, gi.y + gi.h + tz * 1.4, tz, pal.b, { rot: -0.03, maxW: gi.w * 1.05, scale: back(prog(a, 0.5, 0.35)) })
    tag(k, to, go.x + go.w / 2, go.y + go.h + tz * 1.4, tz, pal.r, { rot: 0.03, maxW: go.w * 1.05, scale: back(prog(a, 0.8, 0.35)) })
    text(k, '输入', gi.x + gi.w / 2, gi.y - tz * 0.8, tz * 0.8, { fill: pal.ink, lw: 0, shade: null })
    text(k, '输出', go.x + go.w / 2, go.y - tz * 0.8, tz * 0.8, { fill: pal.ink, lw: 0, shade: null })
    c.restore()
    // 引线：线圈 → 波形
    const lw = k.lw * 0.9
    line(k, legL - T * 0.9, (yTop + yBot) / 2, gi.x + gi.w, gi.y + gi.h / 2, s.seed + 90, lw, rgba(pal.ink, 0.6))
    line(k, legR + T * 0.9, (yTop + yBot) / 2, go.x, go.y + go.h / 2, s.seed + 91, lw, rgba(pal.ink, 0.6))
  }
  if (note) textBlock(k, note, { x: b.x + b.w * 0.04, y: b.y + b.h - nb, w: b.w * 0.92, h: nb }, nb * 0.55, { fill: pal.ink, lw: 0, shade: null, maxLines: 1, fx: popChars(a - 1, 0.03) })
}

// ── 输电线路（特高压主场景） ─────────────────────────────────────────

function plant(k: Ink, kind: string, x: number, gy: number, H: number, a: number, seed: number): void {
  const { pal, c } = k
  if (kind === 'coal' || kind === 'fire') {
    const bd: Box = { x: x - H * 0.2, y: gy - H * 0.22, w: H * 0.4, h: H * 0.22 }
    paint(k, wob(k, rectPts(bd, H * 0.01, k.S * 0.03), true, seed, 0.5), mix(pal.paper2, pal.ink, 0.2))
    hatch(k, wob(k, rectPts(bd, H * 0.01, k.S * 0.03), true, seed, 0.5), bd, pal.ink, 0.02, -0.8, 0.3, seed)
    const ch: P[] = [[x + H * 0.06, gy - H * 0.22], [x + H * 0.1, gy - H * 0.55], [x + H * 0.18, gy - H * 0.55], [x + H * 0.22, gy - H * 0.22]]
    paint(k, wob(k, poly(ch, 4), true, seed + 1, 0.4), pal.paper2)
    for (let i = 0; i < 5; i += 1) {
      const u = ((a * 0.35 + i / 5) % 1 + 1) % 1
      puff(k, x + H * (0.14 + u * 0.25), gy - H * (0.6 + u * 0.35), H * (0.04 + u * 0.08), mix('#ffffff', pal.paper2, u), seed + i, 1 - u)
    }
    return
  }
  if (kind === 'wind') {
    for (const [j, dx] of [-0.12, 0.16].entries()) {
      const tx = x + H * dx
      const th = H * (0.5 - j * 0.08)
      line(k, tx, gy, tx, gy - th, seed + j, k.lw * 1.4)
      const ang = a * 2.2 + j
      for (let i = 0; i < 3; i += 1) {
        const q = ang + (i * TAU) / 3
        const bl: P[] = [[tx, gy - th], [tx + Math.cos(q + 0.12) * th * 0.18, gy - th + Math.sin(q + 0.12) * th * 0.18], [tx + Math.cos(q) * th * 0.42, gy - th + Math.sin(q) * th * 0.42], [tx + Math.cos(q - 0.1) * th * 0.18, gy - th + Math.sin(q - 0.1) * th * 0.18]]
        paint(k, wob(k, bl, true, seed + i, 0.3), '#fffdf6', { shade: null, lw: k.lw * 0.8 })
      }
      ball(k, tx, gy - th, H * 0.02, pal.paper2, seed + 9)
    }
    return
  }
  if (kind === 'solar') {
    for (let i = 0; i < 4; i += 1) {
      const px = x - H * 0.3 + i * H * 0.17
      const pnl: P[] = [[px, gy - H * 0.08], [px + H * 0.14, gy - H * 0.08], [px + H * 0.1, gy - H * 0.2], [px - H * 0.04, gy - H * 0.2]]
      const path = wob(k, pnl, true, seed + i, 0.3)
      paint(k, path, pal.b)
      dots(k, path, rgba('#ffffff', 1), 0.012, 0.2, 0.5)
      line(k, px + H * 0.07, gy - H * 0.08, px + H * 0.07, gy, seed + i, k.lw * 0.8)
      if (Math.sin(a * 3 + i) > 0.7) sparkle(k, px + H * 0.03, gy - H * 0.17, H * 0.04, '#ffffff', a, seed + i)
    }
    return
  }
  // 水电：水库 + 大坝 + 泄洪 + 厂房
  const wl = gy - H * 0.36
  const water: P[] = []
  for (let i = 0; i <= 12; i += 1) {
    const px = x - H * 1.3 + (i / 12) * H * 1.2
    water.push([px, wl + Math.sin(px * 0.02 + a * 3) * H * 0.008])
  }
  water.push([x - H * 0.1, gy], [x - H * 1.3, gy])
  const wp = wob(k, water, true, seed, 0.4)
  paint(k, wp, pal.c, { shade: null })
  for (let i = 0; i < 4; i += 1) {
    const wx = x - H * (1.1 - i * 0.24) + Math.sin(a + i) * H * 0.03
    const wy = wl + H * (0.07 + (i % 2) * 0.1)
    stroke(k, wob(k, ellPts(wx, wy, H * 0.05, H * 0.02, 8, 0, Math.PI, TAU), false, seed + i, 0.3), k.lw * 0.6, '#ffffff')
  }
  const dam: P[] = [[x - H * 0.14, gy - H * 0.42], [x + H * 0.02, gy - H * 0.42], [x + H * 0.2, gy], [x - H * 0.14, gy]]
  const dp = wob(k, poly(dam, 4), true, seed + 1, 0.4)
  paint(k, dp, mix(pal.paper2, pal.ink, 0.18))
  hatch(k, dp, { x: x - H * 0.14, y: gy - H * 0.42, w: H * 0.34, h: H * 0.42 }, pal.ink, 0.016, -0.6, 0.25, seed)
  c.save()
  c.setLineDash([H * 0.03, H * 0.025])
  c.lineDashOffset = -a * H * 0.5
  for (let j = 0; j < 3; j += 1) stroke(k, wob(k, segPts(x + H * (0.03 + j * 0.03), gy - H * 0.32, x + H * (0.17 + j * 0.03), gy - H * 0.02, 4), false, seed + j, 0.3), k.lw * 1.2, '#ffffff')
  c.restore()
  for (let i = 0; i < 3; i += 1) puff(k, x + H * (0.2 + i * 0.06), gy - H * 0.03, H * (0.035 + 0.01 * Math.sin(a * 6 + i)), '#ffffff', seed + 20 + i)
  const ph: Box = { x: x + H * 0.22, y: gy - H * 0.13, w: H * 0.18, h: H * 0.13 }
  paint(k, wob(k, rectPts(ph, H * 0.01, k.S * 0.03), true, seed + 3, 0.4), pal.paper2)
  paint(k, wob(k, boltPts(ph.x + ph.w / 2, ph.y + ph.h / 2, ph.h * 0.8, 0.2), true, seed + 4, 0.2), pal.y, { shade: null, lw: k.lw * 0.6 })
}

function substation(k: Ink, x: number, gy: number, h: number, a: number, seed: number): void {
  const { pal } = k
  const bx: Box = { x: x - h * 0.45, y: gy - h * 0.5, w: h * 0.9, h: h * 0.5 }
  paint(k, wob(k, rectPts(bx, h * 0.04, k.S * 0.03), true, seed, 0.4), pal.paper2)
  for (const dx of [-0.2, 0.2]) {
    const cy = gy - h * 0.62
    const cyl: Box = { x: x + h * dx - h * 0.12, y: cy - h * 0.2, w: h * 0.24, h: h * 0.34 }
    paint(k, wob(k, rectPts(cyl, h * 0.06, k.S * 0.02), true, seed + dx * 10, 0.3), mix(pal.b, pal.paper, 0.45))
    for (let i = 0; i < 3; i += 1) line(k, cyl.x, cyl.y + cyl.h * (0.3 + i * 0.2), cyl.x + cyl.w, cyl.y + cyl.h * (0.3 + i * 0.2), seed + i, k.lw * 0.5)
  }
  const fl = 0.6 + 0.4 * Math.sin(a * 9 + seed)
  paint(k, wob(k, boltPts(x, gy - h * 0.25, h * 0.36 * (0.9 + fl * 0.1), 0.15), true, seed + 7, 0.3), mix(pal.y, '#ffffff', fl * 0.3), { shade: null, lw: k.lw * 0.7 })
}

/** 一座铁塔（格构式） */
function tower(k: Ink, x: number, gy: number, th: number, seed: number): void {
  const { pal } = k
  const tb = th * 0.3
  const tt = th * 0.06
  const topY = gy - th * 0.9
  const hw = (y: number): number => lerp(tb / 2, tt / 2, (gy - y) / (th * 0.9))
  const lw = k.lw
  const sil: P[] = [[x - tb / 2, gy], [x - tt / 2, topY], [x, gy - th], [x + tt / 2, topY], [x + tb / 2, gy]]
  k.c.save()
  k.c.globalAlpha *= 0.18
  k.c.fillStyle = pal.ink
  k.c.fill(wob(k, sil, true, seed, 0.3))
  k.c.restore()
  line(k, x - tb / 2, gy, x - tt / 2, topY, seed, lw * 1.1)
  line(k, x + tb / 2, gy, x + tt / 2, topY, seed + 1, lw * 1.1)
  line(k, x - tt / 2, topY, x, gy - th, seed + 2, lw)
  line(k, x + tt / 2, topY, x, gy - th, seed + 3, lw)
  const lv = 6
  for (let i = 0; i < lv; i += 1) {
    const y0 = lerp(gy, topY, i / lv)
    const y1 = lerp(gy, topY, (i + 1) / lv)
    line(k, x - hw(y0), y0, x + hw(y1), y1, seed + 10 + i, lw * 0.45)
    line(k, x + hw(y0), y0, x - hw(y1), y1, seed + 20 + i, lw * 0.45)
    line(k, x - hw(y1), y1, x + hw(y1), y1, seed + 30 + i, lw * 0.45)
  }
  for (const [ay, span] of [[0.92, 0.17], [0.76, 0.26]] as Array<[number, number]>) {
    const y = gy - th * ay
    line(k, x - th * span, y, x + th * span, y, seed + 40 + ay, lw * 0.9)
    line(k, x - th * span, y, x - hw(y + th * 0.06), y + th * 0.06, seed + 41 + ay, lw * 0.5)
    line(k, x + th * span, y, x + hw(y + th * 0.06), y + th * 0.06, seed + 42 + ay, lw * 0.5)
    for (const sx of [-1, 1]) {
      const ix = x + sx * th * span
      line(k, ix, y, ix, y + th * 0.05, seed + sx, lw * 0.5)
      for (let j = 0; j < 2; j += 1) stroke(k, wob(k, ellPts(ix, y + th * (0.018 + j * 0.018), th * 0.012, th * 0.006, 8), true, seed + j, 0.2), lw * 0.4, pal.ink)
    }
  }
}

function sGrid(s: Scene): void {
  const { k, b, a, p } = s
  const { pal, c } = k
  const Lw = b.w * clamp(pn(p, 'len', 3.4), 2, 6)
  const travel = clamp(s.d * 0.72, 2.5, 16)
  const cu = easeInOut(prog(a, 0.5, travel))
  const cam = cu * (Lw - b.w)
  const X = (wx: number): number => b.x + wx - cam
  const gy = b.y + b.h * 0.84
  c.save()
  c.beginPath()
  c.rect(b.x, b.y, b.w, b.h)
  c.clip()
  // 太阳
  const sx = b.x + b.w * 0.6 - cam * 0.03
  const sy = b.y + b.h * 0.2
  const sr = b.h * 0.07
  paint(k, wob(k, starPts(sx, sy, sr * 1.7, sr * 1.2, 12, k.t * 0.3), true, s.seed, 0.5), pal.y, { shade: null })
  paint(k, wob(k, ellPts(sx, sy, sr, sr, 16), true, s.seed + 1, 0.5), pal.o, { shade: null })
  // 云（视差 0.25）
  const span = b.w * 2.2
  for (let i = 0; i < 5; i += 1) {
    const wx = i * b.w * 0.5 + rnd(s.seed, i) * b.w * 0.2
    const x = b.x + ((((wx - cam * 0.25) % span) + span) % span) - b.w * 0.3
    puff(k, x, b.y + b.h * (0.1 + rnd(s.seed, i, 2) * 0.16), b.h * 0.045 * (1 + rnd(s.seed, i, 3)), '#fffdf6', s.seed + i)
  }
  // 远山（视差 0.5）
  const hills: P[] = []
  for (let i = 0; i <= 16; i += 1) {
    const x = b.x - 10 + ((b.w + 20) * i) / 16
    const wx = (x - b.x + cam * 0.5) / b.w
    hills.push([x, gy - b.h * (0.12 + 0.07 * Math.sin(wx * 6.1) + 0.04 * Math.sin(wx * 13.7 + 1))])
  }
  hills.push([b.x + b.w + 10, gy + 4], [b.x - 10, gy + 4])
  paint(k, wob(k, hills, true, s.seed + 2, 0.6), mix(pal.g, pal.paper, 0.45), { shade: null })
  // 地面
  const ground: P[] = []
  for (let i = 0; i <= 12; i += 1) ground.push([b.x - 10 + ((b.w + 20) * i) / 12, gy + Math.sin(i * 1.7 + cam * 0.01) * b.h * 0.006])
  ground.push([b.x + b.w + 10, b.y + b.h + 10], [b.x - 10, b.y + b.h + 10])
  const gp = wob(k, ground, true, s.seed + 3, 0.5)
  paint(k, gp, pal.g, { shade: null })
  dots(k, gp, rgba(pal.ink, 1), 0.016, 0.22, 0.18)

  // 世界里的东西
  const plantX = b.w * 0.18
  const subA = b.w * 0.5
  const subB = Lw - b.w * 0.62
  const cityX = Lw - b.w * 0.36
  const th = b.h * 0.6
  const towers: number[] = []
  for (let x = b.w * 0.78; x <= subB - b.w * 0.3; x += b.w * 0.48) towers.push(x)
  const vis = (wx: number, r: number): boolean => X(wx) > b.x - r && X(wx) < b.x + b.w + r
  if (vis(plantX, b.h * 1.5)) plant(k, ps(p, 'src', 'hydro'), X(plantX), gy, b.h, a, s.seed + 10)
  const subH = b.h * 0.26
  if (vis(subA, subH)) substation(k, X(subA), gy, subH, a, s.seed + 20)
  if (vis(subB, subH)) substation(k, X(subB), gy, subH, a, s.seed + 21)
  for (const [i, tx] of towers.entries()) if (vis(tx, th * 0.4)) tower(k, X(tx), gy, th, s.seed + 30 + i)
  // 导线：变电站 → 每座塔的四个挂点 → 变电站（悬链线）
  const arms: P[] = [[-0.17, 0.92], [0.17, 0.92], [-0.26, 0.76], [0.26, 0.76]]
  const phases = arms.map(([dx, dy]) => {
    const pts: P[] = [[subA + dx * subH * 1.2, gy - subH * 0.8]]
    for (const tx of towers) pts.push([tx + dx * th, gy - th * dy + th * 0.05])
    pts.push([subB + dx * subH * 1.2, gy - subH * 0.8])
    return pts
  })
  const sagOf = (p0: P, p1: P): number => Math.abs(p1[0] - p0[0]) * 0.07
  const yOn = (pts: P[], wx: number): number | null => {
    for (let i = 0; i < pts.length - 1; i += 1) {
      const p0 = pts[i] as P
      const p1 = pts[i + 1] as P
      if (wx < p0[0] || wx > p1[0]) continue
      const t = (wx - p0[0]) / Math.max(1, p1[0] - p0[0])
      const ym = (p0[1] + p1[1]) / 2 + sagOf(p0, p1) * 2
      return (1 - t) * (1 - t) * p0[1] + 2 * t * (1 - t) * ym + t * t * p1[1]
    }
    return null
  }
  for (const [j, pts] of phases.entries()) {
    for (let i = 0; i < pts.length - 1; i += 1) {
      const p0 = pts[i] as P
      const p1 = pts[i + 1] as P
      if (X(p1[0]) < b.x - 10 || X(p0[0]) > b.x + b.w + 10) continue
      const path = new Path2D()
      path.moveTo(X(p0[0]), p0[1])
      path.quadraticCurveTo(X((p0[0] + p1[0]) / 2), (p0[1] + p1[1]) / 2 + sagOf(p0, p1) * 2, X(p1[0]), p1[1])
      stroke(k, path, k.lw * 0.55, pal.ink)
    }
    // 能量脉冲沿线跑
    const x0 = (pts[0] as P)[0]
    const x1 = (pts[pts.length - 1] as P)[0]
    const len = x1 - x0
    const v = b.w * 0.9
    const gap = b.w * 0.36
    const ea = easeOut(prog(a, 0.3, 0.5))
    if (ea <= 0) continue
    for (let m = 0; m * gap < len + gap; m += 1) {
      const wx = x0 + ((((a * v + j * gap * 0.25 + m * gap) % len) + len) % len)
      const sxp = X(wx)
      if (sxp < b.x - 20 || sxp > b.x + b.w + 20) continue
      const y = yOn(pts, wx)
      if (y === null) continue
      line(k, sxp - b.h * 0.07, y - b.h * 0.004, sxp, y, s.seed + m, b.h * 0.012, rgba(pal.y, 0.7), ea)
      ball(k, sxp, y, b.h * 0.019 * ea, pal.y, s.seed + 70 + m)
    }
  }
  // 城市
  const lit = prog(cu, 0.82, 0.18)
  if (vis(cityX, b.w * 0.5)) {
    const cx = X(cityX)
    if (lit > 0) {
      k.c.save()
      k.c.globalAlpha *= lit * 0.5
      paint(k, wob(k, starPts(cx, gy - b.h * 0.3, b.h * 0.55, b.h * 0.4, 16, k.t * 0.2), true, s.seed + 90, 0.6), pal.y, { shade: null, ink: null })
      k.c.restore()
    }
    let wi = 0
    for (let i = 0; i < 8; i += 1) {
      const bw = b.w * (0.045 + rnd(s.seed, i, 5) * 0.04)
      const bh = b.h * (0.18 + rnd(s.seed, i, 6) * 0.34)
      const bx = cx - b.w * 0.24 + i * b.w * 0.062
      const bb: Box = { x: bx, y: gy - bh, w: bw, h: bh }
      paint(k, wob(k, rectPts(bb, bw * 0.06, k.S * 0.03), true, s.seed + 100 + i, 0.4), pal.cycle[(i + 2) % pal.cycle.length] as string, { off: 0.005 })
      const cols = 2
      const rows = Math.max(2, Math.floor(bh / (b.h * 0.06)))
      for (let r = 0; r < rows; r += 1) {
        for (let q = 0; q < cols; q += 1) {
          wi += 1
          const on = rnd(s.seed, wi, 7) < lit * 1.15
          const wb: Box = { x: bx + bw * (0.18 + q * 0.4), y: bb.y + bh * 0.08 + r * (bh * 0.86) / rows, w: bw * 0.24, h: ((bh * 0.86) / rows) * 0.5 }
          k.c.fillStyle = on ? (Math.sin(a * 4 + wi) > 0.9 ? '#ffffff' : pal.y) : rgba(pal.ink, 0.55)
          k.c.fillRect(wb.x, wb.y, wb.w, wb.h)
        }
      }
    }
  }
  // 起点 / 终点牌
  const tz = Math.min(b.h * 0.055, b.w * 0.035)
  const from = ps(p, 'from', '西部电源')
  const to = ps(p, 'to', '东部城市')
  if (vis(plantX, b.w * 0.3)) tag(k, from, X(plantX), gy + b.h * 0.075, tz, pal.b, { rot: -0.05, scale: back(prog(a, 0.2, 0.4)) })
  if (vis(cityX, b.w * 0.4)) tag(k, to, X(cityX), gy + b.h * 0.075, tz, pal.r, { rot: 0.05, scale: back(prog(cu, 0.75, 0.15)) })
  c.restore()
  // HUD：电压章 + 里程表
  const kv = ps(p, 'kv')
  if (kv) {
    const ke = back(prog(a, 0.35, 0.3), 2.4)
    const kr = Math.min(b.w, b.h) * 0.13
    const kx = b.x + kr * 1.25
    const ky = b.y + kr * 1.05
    if (ke > 0.01) {
      paint(k, wob(k, starPts(kx, ky, kr * 1.15 * ke, kr * 0.9 * ke, 14, k.t * 0.25), true, s.seed + 120, 0.6), pal.y, { off: 0.008 })
      text(k, kv, kx, ky, fitSize(k, kv, kr * 0.5, kr * 1.7, { font: 'luckiest' }) * ke, { fill: pal.r, font: 'luckiest', lw: kr * 0.06, shade: null })
    }
  }
  const km = pn(p, 'km', 0)
  if (km > 0) {
    const ks = `${Math.round(km * cu)} km`
    tag(k, ks, b.x + b.w - Math.min(b.w * 0.16, tz * 5), b.y + tz * 1.6, tz * 1.1, pal.m, { rot: 0.03, scale: back(prog(a, 0.5, 0.35)) })
  }
}

// ── 线损：低压大电流 vs 高压小电流 ───────────────────────────────────

function sLoss(s: Scene): void {
  const { k, b, a, p } = s
  const { pal, c } = k
  const rows = [
    { label: ps(p, 'top', '低压输电：电流大'), pct: pn(p, 'topPct', 35), hot: 1, gap: 0.075, r: 0.1, shrink: 0.8, col: pal.r },
    { label: ps(p, 'bottom', '高压输电：电流小'), pct: pn(p, 'bottomPct', 99), hot: 0, gap: 0.2, r: 0.07, shrink: 0.04, col: pal.g }
  ]
  const formula = ps(p, 'formula', '损耗 = I²R')
  const note = ps(p, 'note')
  rows.forEach((row, i) => {
    const rb: Box = { x: b.x, y: b.y + b.h * (0.01 + i * 0.42), w: b.w, h: b.h * 0.39 }
    const e = spring(a - i * 0.15, 1.1)
    if (e <= 0.01) return
    c.save()
    c.translate((1 - e) * (i ? 1 : -1) * b.w * 0.5, 0)
    const wy = rb.y + rb.h * 0.62
    const xs = rb.x + rb.h * 0.55
    const xe = rb.x + rb.w - rb.h * 0.62
    // 电源
    const src: Box = { x: rb.x + rb.h * 0.1, y: wy - rb.h * 0.32, w: rb.h * 0.5, h: rb.h * 0.52 }
    paint(k, wob(k, rectPts(src, rb.h * 0.05, k.S * 0.03), true, s.seed + i, 0.5), pal.paper2)
    paint(k, wob(k, boltPts(src.x + src.w / 2, src.y + src.h / 2, src.h * 0.8, 0.15), true, s.seed + i + 2, 0.3), pal.y, { shade: null, lw: k.lw * 0.7 })
    // 导线（发烫的那根发红、往上冒热浪）
    const hot = row.hot * (0.6 + 0.4 * Math.sin(a * 6))
    copper(k, segPts(xs, wy, xe, wy, 8), rb.h * (row.hot ? 0.1 : 0.06), s.seed + 10 + i, row.hot ? 0.5 + hot * 0.4 : 0)
    if (row.hot) {
      for (let j = 0; j < 7; j += 1) {
        const u = ((a * 0.8 + j / 7) % 1 + 1) % 1
        const hx = lerp(xs, xe, (j + 0.5) / 7)
        const pts: P[] = []
        for (let q = 0; q <= 5; q += 1) pts.push([hx + Math.sin(q * 1.4 + a * 5 + j) * rb.h * 0.03, wy - rb.h * 0.08 - u * rb.h * 0.4 - q * rb.h * 0.04])
        stroke(k, wob(k, pts, false, s.seed + j, 0.3), k.lw * 0.8, pal.o, (1 - u) * 0.8)
      }
    }
    // 能量球：从左往右跑，低压的一路缩小、往下掉火星
    const gap = rb.w * row.gap
    const len = xe - xs
    const v = rb.w * 0.32
    const ea = easeOut(prog(a, 0.45, 0.4))
    for (let m = 0; m * gap < len + gap; m += 1) {
      const d = ((((a - 0.45) * v + m * gap) % len) + len) % len
      const f = d / len
      const r = rb.h * row.r * (1 - row.shrink * f) * ea
      if (r < 1) continue
      const x = xs + d
      ball(k, x, wy, r, pal.y, s.seed + 30 + m)
      if (row.hot && rnd(s.seed, m, Math.floor(a * 8)) < 0.5) {
        const fu = (a * 8) % 1
        sparkle(k, x + rb.h * 0.05, wy + rb.h * (0.08 + fu * 0.25), rb.h * 0.04 * (1 - fu), pal.o, a * 7, s.seed + m)
      }
    }
    // 用电的房子
    const hx = xe + rb.h * 0.32
    const hb: Box = { x: hx - rb.h * 0.3, y: wy - rb.h * 0.28, w: rb.h * 0.6, h: rb.h * 0.48 }
    const glow = row.hot ? 0.25 + 0.15 * Math.sin(a * 11) : 1
    paint(k, wob(k, [[hb.x, hb.y], [hx, hb.y - rb.h * 0.3], [hb.x + hb.w, hb.y]], true, s.seed + 50 + i, 0.4), pal.r)
    paint(k, wob(k, rectPts(hb, 2, k.S * 0.03), true, s.seed + 52 + i, 0.4), pal.paper2)
    const win: Box = { x: hx - rb.h * 0.12, y: hb.y + hb.h * 0.25, w: rb.h * 0.24, h: rb.h * 0.2 }
    paint(k, wob(k, rectPts(win, 2, k.S * 0.02), true, s.seed + 54 + i, 0.3), mix(pal.paper2, pal.y, glow), { shade: null })
    if (!row.hot) twinkles(k, hx, hb.y + hb.h * 0.35, rb.h * 0.45, rb.h * 0.4, 4, s.seed + i, a, [pal.y, '#ffffff'])
    // 标签 + 到达百分比
    tag(k, row.label, rb.x + Math.min(rb.w * 0.3, rb.h * 1.6), rb.y + rb.h * 0.08, Math.min(rb.h * 0.13, rb.w * 0.035), row.col, { rot: i ? 0.02 : -0.02, maxW: rb.w * 0.62 })
    const pct = Math.round(lerp(100, row.pct, easeOut(prog(a, 0.8, 1.6))))
    text(k, `到达 ${pct}%`, xe - rb.h * 0.08, wy - rb.h * 0.3, Math.min(rb.h * 0.15, rb.w * 0.04), { fill: row.col, align: 'right', lw: rb.h * 0.02, shade: null })
    c.restore()
  })
  // 底下：先是公式牌，后半段换成结论章
  const nt = Math.max(2, s.d * 0.55)
  const ne = note ? back(prog(a, nt, 0.35), 2.4) : 0
  const fe = back(prog(a, 1.1, 0.4)) * (1 - clamp01(prog(a, nt - 0.15, 0.15)) * (note ? 1 : 0))
  if (fe > 0.01) tag(k, formula, b.x + b.w / 2, b.y + b.h * 0.91, Math.min(b.h * 0.065, b.w * 0.05), pal.p, { scale: fe, rot: -0.03 })
  if (ne > 0.01) tag(k, note, b.x + b.w / 2, b.y + b.h * 0.91, Math.min(b.h * 0.065, b.w * 0.045), pal.m, { scale: ne, rot: 0.03, maxW: b.w * 0.94 })
}

// ── 电路：开关一合，电子流起来，灯亮 ─────────────────────────────────

function sCircuit(s: Scene): void {
  const { k, b, a, p } = s
  const { pal, c } = k
  const ac = ps(p, 'mode', 'dc').toLowerCase() === 'ac'
  const label = ps(p, 'label')
  const top = label ? b.h * 0.12 : 0
  if (label) tag(k, label, b.x + b.w / 2, b.y + top * 0.45, Math.min(top * 0.42, b.w * 0.04), ac ? pal.m : pal.b, { rot: -0.02, scale: back(prog(a, 0.1, 0.35)), maxW: b.w * 0.92 })
  const lb = insetB({ x: b.x, y: b.y + top, w: b.w, h: b.h - top }, Math.min(b.w, b.h - top) * 0.12)
  const tClose = 0.7
  const closed = prog(a, tClose - 0.25, 0.25)
  // 导线一圈
  copper(k, [...rectPts(lb, Math.min(lb.w, lb.h) * 0.08, k.S * 0.04), (rectPts(lb, Math.min(lb.w, lb.h) * 0.08, k.S * 0.04)[0] as P)], k.lw * 1.6, s.seed)
  const u = Math.min(lb.w, lb.h)
  // 电源（左边中间）
  const sx = lb.x
  const sy = lb.y + lb.h / 2
  c.save()
  c.fillStyle = pal.paper
  c.fillRect(sx - u * 0.1, sy - u * 0.16, u * 0.2, u * 0.32)
  c.restore()
  if (ac) {
    paint(k, wob(k, ellPts(sx, sy, u * 0.12, u * 0.12, 20), true, s.seed + 1, 0.4), '#fffdf6')
    const sw: P[] = []
    for (let i = 0; i <= 12; i += 1) sw.push([sx - u * 0.07 + (i / 12) * u * 0.14, sy - Math.sin((i / 12) * TAU) * u * 0.04])
    stroke(k, wob(k, sw, false, s.seed + 2, 0.2), k.lw * 1.1, pal.m)
  } else {
    line(k, sx - u * 0.12, sy - u * 0.035, sx + u * 0.12, sy - u * 0.035, s.seed + 3, k.lw * 1.6)
    line(k, sx - u * 0.07, sy + u * 0.035, sx + u * 0.07, sy + u * 0.035, s.seed + 4, k.lw * 2.6)
    text(k, '+', sx + u * 0.17, sy - u * 0.07, u * 0.07, { fill: pal.r, font: 'luckiest', lw: 0, shade: null })
  }
  // 开关（上边中间）
  const kx = lb.x + lb.w / 2
  const ky = lb.y
  c.save()
  c.fillStyle = pal.paper
  c.fillRect(kx - u * 0.13, ky - u * 0.08, u * 0.26, u * 0.16)
  c.restore()
  ball(k, kx - u * 0.1, ky, u * 0.025, pal.paper2, s.seed + 5)
  ball(k, kx + u * 0.1, ky, u * 0.025, pal.paper2, s.seed + 6)
  const ang = lerp(-0.6, 0, easeOut(closed))
  line(k, kx - u * 0.1, ky, kx - u * 0.1 + Math.cos(ang) * u * 0.2, ky + Math.sin(ang) * u * 0.2, s.seed + 7, k.lw * 1.6)
  if (a > tClose && a < tClose + 0.3) sparkle(k, kx + u * 0.1, ky, u * 0.09 * Math.sin(((a - tClose) / 0.3) * Math.PI), pal.y, a * 9, s.seed + 8)
  // 灯泡（右边中间）
  const on = a < tClose ? 0 : ac ? 0.55 + 0.45 * Math.abs(Math.sin((a - tClose) * TAU * 0.55)) : clamp01((a - tClose) / 0.3)
  const bx = lb.x + lb.w
  const by = lb.y + lb.h / 2
  c.save()
  c.fillStyle = pal.paper
  c.fillRect(bx - u * 0.1, by - u * 0.14, u * 0.2, u * 0.28)
  c.restore()
  bulb(k, bx, by - u * 0.04, u * 0.1, on, s.seed + 9)
  // 电子
  const n = 16
  const t1 = Math.max(0, a - tClose)
  const flow = ac ? Math.sin(t1 * TAU * 0.55) * 0.03 : t1 * 0.08
  for (let i = 0; i < n; i += 1) {
    const q = perimPt(lb, i / n + flow + 0.013)
    const nearComp = Math.hypot(q[0] - sx, q[1] - sy) < u * 0.15 || Math.hypot(q[0] - kx, q[1] - ky) < u * 0.15 || Math.hypot(q[0] - bx, q[1] - by) < u * 0.16
    if (nearComp) continue
    ball(k, q[0], q[1], u * 0.03, pal.c, s.seed + 20 + i, '-', pal.ink)
  }
  // 电流方向
  if (a > tClose) {
    const vel = ac ? Math.cos(t1 * TAU * 0.55) : 1
    const L = lb.w * 0.2 * vel
    const yA = lb.y + lb.h + u * 0.09
    if (Math.abs(vel) > 0.15) arrow(k, lb.x + lb.w / 2 + L / 2, yA, lb.x + lb.w / 2 - L / 2, yA, s.seed + 40, { color: pal.r, lw: k.lw * 1.3 })
    text(k, ac ? '方向来回变' : '方向不变', lb.x + lb.w / 2, lb.y + lb.h - u * 0.1, u * 0.07, { fill: pal.ink, lw: 0, shade: null, alpha: clamp01(t1 * 3) })
  }
}

export const ELEC_SCENES: Record<string, SceneDef> = {
  wave: { fn: sWave, cn: '波形', note: '示波器上画出波形并一直滚动，底下导线里的电子跟着流（直流一路往前、交流来回晃）', props: [['mode', 'ac 交流 / dc 直流 / 3phase 三相 / acdc 上下对比'], ['hz', '频率（默认 50）'], ['label', '左上角标签'], ['label2', 'acdc 时下面那张的标签']], subject: 'elec' },
  generator: { fn: sGenerator, cn: '发电机', note: '磁铁在两组线圈中间转起来，磁感线跟着转，导线上火花跑、灯泡跟着电压一明一暗，示波器画出正弦', props: [['label', '上面的标签（如 1831 法拉第：磁生电）']], subject: 'elec', big: true },
  transformer: { fn: sTransformer, cn: '变压器', note: '铁芯里磁通一圈圈跑，左右线圈匝数不同，输入小波形变成输出大波形（或反过来）', props: [['mode', 'up 升压 / down 降压'], ['from', '输入电压（如 20 kV）'], ['to', '输出电压（如 1000 kV）'], ['note', '底下一行']], subject: 'elec', big: true },
  grid: { fn: sGrid, cn: '输电线路', note: '镜头横移：电站 → 升压站 → 一座座铁塔（能量球沿导线飞）→ 降压站 → 城市一扇扇窗亮起来；角上电压章 + 里程表', props: [['src', '电源：hydro 水电 / coal 火电 / wind 风电 / solar 光伏'], ['from', '起点牌'], ['to', '终点牌'], ['kv', '电压章（如 ±1100 kV）'], ['km', '里程（数字，镜头走完时数到）'], ['len', '线路有几屏长（2–6，默认 3.4）']], subject: 'elec', big: true },
  loss: { fn: sLoss, cn: '线损', note: '上下两条线对比：低压大电流那条发红冒热浪、能量球越跑越小掉火星，房子灯昏暗；高压那条几乎不损耗，灯很亮', props: [['top', '上面一条的标签'], ['bottom', '下面一条的标签'], ['topPct', '上面到达百分比（默认 35）'], ['bottomPct', '下面到达百分比（默认 99）'], ['formula', '中间的公式牌'], ['note', '后半段盖上的结论章（如 电压×10 → 损耗÷100）']], subject: 'elec', big: true },
  circuit: { fn: sCircuit, cn: '电路', note: '开关一合冒火花，电子沿导线流起来（交流来回晃），灯亮', props: [['mode', 'dc 直流 / ac 交流'], ['label', '上面的标签']], subject: 'elec' }
}
