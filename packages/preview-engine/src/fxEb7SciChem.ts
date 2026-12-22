/**
 * 三维动效 风格5「手绘科普」的化学演示：分子（球棍模型转着看）、化学反应（原子拆开重组）、原子结构（玻尔模型）、
 * 烧瓶（冒泡变色）、燃烧（火三角）、反应能量（活化能小球翻山）。画法约定见 fxEb7SciScenes.ts。
 */
import {
  arrow,
  back,
  ball,
  clamp01,
  easeIn,
  easeInOut,
  easeOut,
  ellPts,
  fitSize,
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
  smooth,
  sparkle,
  speedLines,
  spring,
  stroke,
  text,
  textBlock,
  wob,
  type Box,
  type Ink,
  type P,
  type SciPal
} from './fxEb7SciKit'
import { pb, ps, splat, tag, twinkles, u0, type Scene, type SceneDef } from './fxEb7SciScenes'

const TAU = Math.PI * 2

// ── 元素 / 分子数据 ──────────────────────────────────────────────────

const SYMS = ['H', 'He', 'Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne', 'Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar', 'K', 'Ca']
const CNS = ['氢', '氦', '锂', '铍', '硼', '碳', '氮', '氧', '氟', '氖', '钠', '镁', '铝', '硅', '磷', '硫', '氯', '氩', '钾', '钙']
const MASS = [1, 4, 7, 9, 11, 12, 14, 16, 19, 20, 23, 24, 27, 28, 31, 32, 35, 40, 39, 40]
type El = { sym: string; cn: string; z: number; mass: number; shells: number[] }
const ELEMENTS = new Map<string, El>()
SYMS.forEach((sym, i) => {
  const z = i + 1
  const shells: number[] = []
  let left = z
  for (const cap of [2, 8, 8, 2]) {
    if (left <= 0) break
    shells.push(Math.min(cap, left))
    left -= cap
  }
  ELEMENTS.set(sym, { sym, cn: CNS[i] as string, z, mass: MASS[i] as number, shells })
})
ELEMENTS.set('Fe', { sym: 'Fe', cn: '铁', z: 26, mass: 56, shells: [2, 8, 14, 2] })
ELEMENTS.set('Cu', { sym: 'Cu', cn: '铜', z: 29, mass: 64, shells: [2, 8, 18, 1] })
ELEMENTS.set('Ag', { sym: 'Ag', cn: '银', z: 47, mass: 108, shells: [2, 8, 18, 18, 1] })
ELEMENTS.set('Au', { sym: 'Au', cn: '金', z: 79, mass: 197, shells: [2, 8, 18, 32, 18, 1] })
export const elementOf = (sym: string): El | undefined => ELEMENTS.get(sym) ?? [...ELEMENTS.values()].find((e) => e.cn === sym)

/** 原子的颜色（近似 CPK 配色，换成这套画风的颜色）和半径（埃） */
function atomLook(pal: SciPal, el: string): { col: string; r: number; ink: string } {
  switch (el) {
    case 'H':
      return { col: '#fff6e0', r: 0.55, ink: pal.ink }
    case 'C':
      return { col: '#5a5068', r: 0.85, ink: '#ffffff' }
    case 'N':
      return { col: pal.b, r: 0.8, ink: '#ffffff' }
    case 'O':
      return { col: pal.r, r: 0.8, ink: '#ffffff' }
    case 'Na':
    case 'K':
      return { col: pal.p, r: 1.0, ink: '#ffffff' }
    case 'Cl':
    case 'F':
      return { col: pal.g, r: 0.95, ink: '#ffffff' }
    case 'S':
    case 'P':
      return { col: pal.y, r: 0.95, ink: pal.ink }
    case 'Fe':
    case 'Cu':
      return { col: pal.o, r: 1.0, ink: '#ffffff' }
    default:
      return { col: pal.c, r: 0.9, ink: '#ffffff' }
  }
}

type At = { el: string; x: number; y: number; z: number }
type Mol = { atoms: At[]; bonds: Array<[number, number, number]>; cn: string }
const A = (el: string, x: number, y: number, z = 0): At => ({ el, x, y, z })
const MOLS: Record<string, Mol> = {
  H2: { cn: '氢气', atoms: [A('H', -0.37, 0), A('H', 0.37, 0)], bonds: [[0, 1, 1]] },
  O2: { cn: '氧气', atoms: [A('O', -0.6, 0), A('O', 0.6, 0)], bonds: [[0, 1, 2]] },
  N2: { cn: '氮气', atoms: [A('N', -0.55, 0), A('N', 0.55, 0)], bonds: [[0, 1, 3]] },
  Cl2: { cn: '氯气', atoms: [A('Cl', -1, 0), A('Cl', 1, 0)], bonds: [[0, 1, 1]] },
  H2O: { cn: '水', atoms: [A('O', 0, -0.12), A('H', -0.78, 0.48), A('H', 0.78, 0.48)], bonds: [[0, 1, 1], [0, 2, 1]] },
  CO2: { cn: '二氧化碳', atoms: [A('O', -1.16, 0), A('C', 0, 0), A('O', 1.16, 0)], bonds: [[0, 1, 2], [1, 2, 2]] },
  CO: { cn: '一氧化碳', atoms: [A('C', -0.56, 0), A('O', 0.56, 0)], bonds: [[0, 1, 3]] },
  CH4: { cn: '甲烷', atoms: [A('C', 0, 0), A('H', 0.63, 0.63, 0.63), A('H', -0.63, -0.63, 0.63), A('H', -0.63, 0.63, -0.63), A('H', 0.63, -0.63, -0.63)], bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1]] },
  NH3: { cn: '氨', atoms: [A('N', 0, -0.12), A('H', 0.94, 0.3), A('H', -0.47, 0.3, 0.81), A('H', -0.47, 0.3, -0.81)], bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1]] },
  HCl: { cn: '氯化氢', atoms: [A('H', -0.64, 0), A('Cl', 0.64, 0)], bonds: [[0, 1, 1]] },
  NaOH: { cn: '氢氧化钠', atoms: [A('Na', -1.1, 0), A('O', 0.25, 0), A('H', 1.0, 0.45)], bonds: [[0, 1, 0], [1, 2, 1]] },
  NaCl: {
    cn: '氯化钠（晶体）',
    atoms: [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => A((x + y + z + 3) % 4 === 0 ? 'Na' : 'Cl', x * 0.75, y * 0.75, z * 0.75)))),
    bonds: []
  },
  C2H5OH: {
    cn: '乙醇（酒精）',
    atoms: [A('C', -0.75, 0.1), A('C', 0.6, -0.25), A('O', 1.5, 0.75), A('H', 2.35, 0.45), A('H', -1.15, -0.35, 0.85), A('H', -1.15, -0.35, -0.85), A('H', -0.95, 1.15), A('H', 0.75, -0.9, 0.85), A('H', 0.75, -0.9, -0.85)],
    bonds: [[0, 1, 1], [1, 2, 1], [2, 3, 1], [0, 4, 1], [0, 5, 1], [0, 6, 1], [1, 7, 1], [1, 8, 1]]
  },
  C3H8: {
    cn: '丙烷',
    atoms: [A('C', -1.25, 0.25), A('C', 0, -0.3), A('C', 1.25, 0.25), A('H', -2.1, -0.3), A('H', -1.3, 0.85, 0.85), A('H', -1.3, 0.85, -0.85), A('H', 0, -0.95, 0.85), A('H', 0, -0.95, -0.85), A('H', 2.1, -0.3), A('H', 1.3, 0.85, 0.85), A('H', 1.3, 0.85, -0.85)],
    bonds: [[0, 1, 1], [1, 2, 1], [0, 3, 1], [0, 4, 1], [0, 5, 1], [1, 6, 1], [1, 7, 1], [2, 8, 1], [2, 9, 1], [2, 10, 1]]
  }
}
const SUBS: Record<string, string> = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9' }
const normF = (f: string): string => f.replace(/[₀-₉]/g, (ch) => SUBS[ch] ?? ch).replace(/\s+/g, '')

/** 分子：内置的那些，或者单个元素（一个原子） */
export function molOf(f: string): Mol | null {
  const key = normF(f)
  const hit = MOLS[key]
  if (hit) return hit
  const el = ELEMENTS.get(key)
  if (el) return { cn: el.cn, atoms: [A(key, 0, 0)], bonds: [] }
  return null
}
export const MOL_NAMES = Object.keys(MOLS)

type Proj = { x: number; y: number; z: number; el: string }
function project(m: Mol, ry: number, rx: number): Proj[] {
  const cy = Math.cos(ry)
  const sy = Math.sin(ry)
  const cx = Math.cos(rx)
  const sx = Math.sin(rx)
  return m.atoms.map((a) => {
    const x1 = a.x * cy + a.z * sy
    const z1 = -a.x * sy + a.z * cy
    const y1 = a.y * cx - z1 * sx
    const z2 = a.y * sx + z1 * cx
    const per = 5 / (5 + z2)
    return { x: x1 * per, y: y1 * per, z: z2, el: a.el }
  })
}
const molRadius = (m: Mol, pal: SciPal): number => Math.max(0.5, ...m.atoms.map((a) => Math.hypot(a.x, a.y, a.z) + atomLook(pal, a.el).r * 0.55))

/** 画一个分子（球棍）：u = 每埃多少像素 */
function drawMol(k: Ink, m: Mol, cx: number, cy: number, u: number, ry: number, rx: number, seed: number, o: { pop?: (i: number) => number; bonds?: number; labels?: boolean } = {}): void {
  const { pal } = k
  const pr = project(m, ry, rx)
  const bA = o.bonds ?? 1
  if (bA > 0.01) {
    for (const [i, j, ord] of m.bonds) {
      const p = pr[i] as Proj
      const q = pr[j] as Proj
      const x0 = cx + p.x * u
      const y0 = cy + p.y * u
      const x1 = cx + q.x * u
      const y1 = cy + q.y * u
      const len = Math.hypot(x1 - x0, y1 - y0) || 1
      const nx = -(y1 - y0) / len
      const ny = (x1 - x0) / len
      const xe = lerp(x0, x1, bA)
      const ye = lerp(y0, y1, bA)
      if (ord === 0) {
        k.c.save()
        k.c.setLineDash([u * 0.08, u * 0.08])
        line(k, x0, y0, xe, ye, seed + i * 7 + j, Math.max(1, u * 0.04), rgba(pal.ink, 0.6))
        k.c.restore()
        continue
      }
      const offs = ord === 1 ? [0] : ord === 2 ? [-0.11, 0.11] : [-0.16, 0, 0.16]
      for (const of of offs) {
        const ox = nx * of * u
        const oy = ny * of * u
        line(k, x0 + ox, y0 + oy, xe + ox, ye + oy, seed + i * 7 + j, Math.max(2, u * (ord === 1 ? 0.17 : 0.1)) + k.lw * 0.9, pal.ink)
        line(k, x0 + ox, y0 + oy, xe + ox, ye + oy, seed + i * 7 + j, Math.max(1, u * (ord === 1 ? 0.09 : 0.045)), '#fffdf6')
      }
    }
  }
  const order = pr.map((p, i) => ({ p, i })).sort((a, b) => b.p.z - a.p.z)
  for (const { p, i } of order) {
    const lk = atomLook(pal, p.el)
    const s = o.pop ? o.pop(i) : 1
    if (s <= 0.01) continue
    const per = 5 / (5 + p.z)
    ball(k, cx + p.x * u, cy + p.y * u, lk.r * 0.55 * u * per * s, lk.col, seed + i, o.labels === false ? undefined : p.el, lk.ink)
  }
}

// ── 分子 ─────────────────────────────────────────────────────────────

function sMolecule(s: Scene): void {
  const { k, b, a, p } = s
  const { pal } = k
  const f = ps(p, 'formula', 'H2O')
  const m = molOf(f)
  const name = ps(p, 'name', m ? `${m.cn} ${f}` : f)
  const note = ps(p, 'note')
  const bottom = b.h * (note ? 0.3 : 0.2)
  const area: Box = { x: b.x, y: b.y, w: b.w, h: b.h - bottom }
  const cx = area.x + area.w / 2
  const cy = area.y + area.h / 2
  // 背后一圈转着的轨道环 + 网点圆
  const R = Math.min(area.w, area.h) * 0.46 * spring(a, 1)
  if (R > 3) {
    const bg = wob(k, ellPts(cx, cy, R, R, 30), true, s.seed, 0.8)
    paint(k, bg, mix(s.col, pal.paper, 0.45), { off: 0.01 })
    k.c.save()
    k.c.setLineDash([k.S * 0.01, k.S * 0.012])
    k.c.lineDashOffset = -a * k.S * 0.04
    stroke(k, wob(k, ellPts(cx, cy, R * 0.92, R * 0.36, 30, 0.4 + a * 0.2), true, s.seed + 1, 0.4), k.lw * 0.7, rgba(pal.ink, 0.45))
    k.c.restore()
  }
  if (m) {
    const rad = molRadius(m, pal)
    const u = (Math.min(area.w, area.h) * 0.38) / rad
    const ry = 0.5 + a * 0.9
    const rx = 0.35 + Math.sin(a * 0.6) * 0.25
    const bob = Math.sin(k.t * 2) * area.h * 0.01
    const n = m.atoms.length
    drawMol(k, m, cx, cy + bob, u, ry, rx, s.seed + 10, { pop: (i) => back(prog(a, 0.15 + i * 0.07, 0.35), 2.2), bonds: easeOut(prog(a, 0.2 + n * 0.07, 0.45)) })
  } else {
    text(k, f, cx, cy, Math.min(area.h * 0.3, fitSize(k, f, area.h * 0.3, area.w * 0.8, { chem: true })), { fill: '#fffdf5', chem: true, font: 'luckiest', shade: pal.ink })
  }
  const nz = Math.min(bottom * 0.5, b.h * 0.1)
  textBlock(k, name, { x: b.x + b.w * 0.05, y: b.y + b.h - bottom, w: b.w * 0.9, h: note ? bottom * 0.55 : bottom }, nz, { fill: '#fffdf5', chem: true, shade: mix(s.col, pal.ink, 0.6), maxLines: 1, fx: popChars(a - 0.4, 0.05) })
  if (note) textBlock(k, note, { x: b.x + b.w * 0.05, y: b.y + b.h - bottom * 0.45, w: b.w * 0.9, h: bottom * 0.45 }, nz * 0.6, { fill: pal.ink, lw: 0, shade: null, maxLines: 2, fx: popChars(a - 0.8, 0.03) })
  // 图例：这个分子里有哪几种原子
  if (m) {
    const els = [...new Set(m.atoms.map((x) => x.el))]
    els.forEach((el, i) => {
      const e = back(prog(a, 0.9 + i * 0.2, 0.35))
      if (e <= 0.01) return
      const lk = atomLook(pal, el)
      const r = Math.min(area.w, area.h) * 0.045
      const lx = area.x + area.w * 0.06 + r
      const ly = area.y + area.h * 0.12 + i * r * 2.8
      ball(k, lx, ly, r * e, lk.col, s.seed + 40 + i, el, lk.ink)
      text(k, elementOf(el)?.cn ?? el, lx + r * 1.4, ly, r * 1.1 * e, { fill: pal.ink, lw: 0, shade: null, align: 'left' })
    })
  }
}

// ── 化学反应：原子拆开、飞过箭头、重新组合 ───────────────────────────

type Sp = { coef: number; f: string; mol: Mol | null }
function parseSide(side: string): Sp[] {
  return side
    .split('+')
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => {
      const m = /^(\d+)\s*(.+)$/.exec(x)
      const coef = m ? Math.max(1, Math.min(6, parseInt(m[1] as string, 10))) : 1
      const f = m ? (m[2] as string).trim() : x
      return { coef, f, mol: molOf(f) }
    })
}
export function parseEq(eq: string): { left: Sp[]; right: Sp[] } {
  const parts = eq.split(/->|→|=>|⟶|⇌|=/)
  return { left: parseSide(parts[0] ?? ''), right: parseSide(parts.slice(1).join('') ?? '') }
}

type Inst = { sp: Sp; cx: number; cy: number; idx: number }
function placeSide(sps: Sp[], r: Box): Inst[] {
  const list: Array<{ sp: Sp }> = []
  for (const sp of sps) for (let i = 0; i < sp.coef; i += 1) list.push({ sp })
  const n = Math.max(1, list.length)
  const cols = Math.max(1, Math.min(n, Math.round(Math.sqrt((n * r.w) / Math.max(1, r.h)))))
  const rows = Math.ceil(n / cols)
  return list.map((x, i) => {
    const row = Math.floor(i / cols)
    const inRow = row === rows - 1 ? n - row * cols : cols
    const col = i % cols
    return { sp: x.sp, idx: i, cx: r.x + (r.w * (col + 0.5 + (cols - inRow) / 2)) / cols, cy: r.y + (r.h * (row + 0.5)) / rows }
  })
}

function sReaction(s: Scene): void {
  const { k, b, a, p } = s
  const { pal } = k
  const eq = ps(p, 'eq', 'CH4 + 2O2 -> CO2 + 2H2O')
  const energy = ps(p, 'energy')
  const note = ps(p, 'note')
  const { left, right } = parseEq(eq)
  const eqH = b.h * 0.2
  const ar: Box = { x: b.x, y: b.y, w: b.w, h: b.h - eqH }
  const hor = ar.w >= ar.h * 0.9
  const L: Box = hor ? { x: ar.x, y: ar.y, w: ar.w * 0.41, h: ar.h } : { x: ar.x, y: ar.y, w: ar.w, h: ar.h * 0.4 }
  const R: Box = hor ? { x: ar.x + ar.w * 0.59, y: ar.y, w: ar.w * 0.41, h: ar.h } : { x: ar.x, y: ar.y + ar.h * 0.6, w: ar.w, h: ar.h * 0.4 }
  const li = placeSide(left, L)
  const ri = placeSide(right, R)
  const cellOf = (r: Box, n: number): number => {
    const cols = Math.max(1, Math.min(n, Math.round(Math.sqrt((n * r.w) / Math.max(1, r.h)))))
    return Math.min(r.w / cols, r.h / Math.ceil(n / cols))
  }
  const radOf = (xs: Inst[]): number => Math.max(0.6, ...xs.map((x) => (x.sp.mol ? molRadius(x.sp.mol, pal) : 1)))
  const u = Math.min((cellOf(L, li.length) * 0.58) / radOf(li), (cellOf(R, ri.length) * 0.58) / radOf(ri), Math.min(b.w, b.h) * 0.16)
  // 时间：入场 0–0.6；抖 0.6–1.1；挤到一起 1.1–1.5；闪光 1.5；原子飞 1.5–2.5；组好 2.5+
  const T_COL = 1.1
  const T_FLY = 1.5
  const T_DONE = 2.6
  const angL = (x: Inst, t: number): [number, number] => [0.5 + Math.sin(t * 0.9 + x.idx) * 0.5, 0.3 + Math.sin(t * 0.7 + x.idx * 2) * 0.2]
  const angR = (x: Inst, t: number): [number, number] => [0.4 + (t - T_DONE) * 0.6 + x.idx, 0.3]
  const lc: P = [L.x + L.w / 2, L.y + L.h / 2]
  const posL = (x: Inst, t: number): P => {
    const pull = easeIn(prog(t, T_COL, T_FLY - T_COL)) * 0.55
    const sh = t > 0.6 ? (t < T_FLY ? 1 : 0) * k.S * (t > T_COL ? 0.006 : 0.003) : 0
    return [lerp(x.cx, lc[0], pull) + Math.sin(t * 37 + x.idx * 3) * sh, lerp(x.cy, lc[1], pull) + Math.cos(t * 41 + x.idx) * sh]
  }
  // 原子配对（按元素）
  type Fly = { el: string; from: P; to: P; i: number; match: boolean }
  const atomsOf = (xs: Inst[], side: 'L' | 'R'): Array<{ el: string; pos: P }> => {
    const out: Array<{ el: string; pos: P }> = []
    for (const x of xs) {
      if (!x.sp.mol) continue
      const [ry, rx] = side === 'L' ? angL(x, T_FLY) : angR(x, T_DONE)
      const pr = project(x.sp.mol, ry, rx)
      const base = side === 'L' ? posL(x, T_FLY) : ([x.cx, x.cy] as P)
      for (const q of pr) out.push({ el: q.el, pos: [base[0] + q.x * u, base[1] + q.y * u] })
    }
    return out
  }
  const flyList = (): Fly[] => {
    const la = atomsOf(li, 'L')
    const ra = atomsOf(ri, 'R')
    const used = new Set<number>()
    const out: Fly[] = []
    la.forEach((x, i) => {
      const j = ra.findIndex((y, jj) => !used.has(jj) && y.el === x.el)
      if (j >= 0) {
        used.add(j)
        out.push({ el: x.el, from: x.pos, to: (ra[j] as { pos: P }).pos, i, match: true })
      } else out.push({ el: x.el, from: x.pos, to: x.pos, i, match: false })
    })
    ra.forEach((y, j) => {
      if (!used.has(j)) out.push({ el: y.el, from: y.pos, to: y.pos, i: la.length + j, match: false })
    })
    return out
  }
  // 中间的箭头
  const ae = easeOut(prog(a, 0.3, 0.4))
  if (ae > 0) {
    const ax0 = hor ? ar.x + ar.w * 0.43 : ar.x + ar.w / 2
    const ay0 = hor ? ar.y + ar.h / 2 : ar.y + ar.h * 0.42
    const ax1 = hor ? ar.x + ar.w * 0.57 : ar.x + ar.w / 2
    const ay1 = hor ? ar.y + ar.h / 2 : ar.y + ar.h * 0.58
    arrow(k, ax0, ay0, lerp(ax0, ax1, ae), lerp(ay0, ay1, ae), s.seed + 1, { lw: k.lw * 2.2, color: pal.ink, head: k.S * 0.03 })
    const cond = ps(p, 'cond')
    if (cond) text(k, cond, (ax0 + ax1) / 2 + (hor ? 0 : ar.w * 0.12), (ay0 + ay1) / 2 - (hor ? ar.h * 0.08 : 0), Math.min(ar.h * 0.07, b.w * 0.045), { fill: pal.ink, lw: 0, shade: null, alpha: ae })
  }
  const unknown = (x: Inst, alpha: number, sc: number): void => {
    tag(k, x.sp.f, x.cx, x.cy, u * 0.6, pal.p, { scale: sc, alpha })
  }
  if (a < T_FLY) {
    for (const x of li) {
      const sc = back(prog(a, 0.1 + x.idx * 0.12, 0.4), 2.2)
      if (!x.sp.mol) {
        unknown(x, 1, sc)
        continue
      }
      const [px, py] = posL(x, a)
      const [ry, rx] = angL(x, a)
      drawMol(k, x.sp.mol, px, py, u, ry, rx, s.seed + 10 + x.idx * 13, { pop: () => sc })
    }
  } else if (a < T_DONE) {
    // 闪光
    const fu = prog(a, T_FLY, 0.45)
    if (fu < 1) {
      speedLines(k, lc[0], lc[1], u * 1.2, Math.max(b.w, b.h) * 0.6, 36, s.seed + 5, pal.ink, 0.45 * (1 - fu))
      splat(k, lc[0], lc[1], Math.min(L.w, L.h) * 0.42, pal.y, s.seed + 6, back(prog(a, T_FLY, 0.18)) * (1 - easeIn(fu)))
    }
    for (const f of flyList()) {
      const t0 = T_FLY + 0.12 + (f.i % 9) * 0.035
      const uu = easeInOut(prog(a, t0, T_DONE - t0 - 0.05))
      const lift = Math.sin(Math.PI * uu) * (hor ? -ar.h * 0.22 : ar.w * 0.2)
      const x = lerp(f.from[0], f.to[0], uu) + (hor ? 0 : lift)
      const y = lerp(f.from[1], f.to[1], uu) + (hor ? lift : 0)
      const lk = atomLook(pal, f.el)
      const al = f.match ? 1 : f.i < 1000 && uu < 0.5 ? 1 - uu * 2 : 0
      if (al <= 0.01) continue
      k.c.save()
      k.c.globalAlpha *= al
      if (uu > 0.05 && uu < 0.95) line(k, x - (f.to[0] - f.from[0]) * 0.06, y - (f.to[1] - f.from[1]) * 0.06, x, y, s.seed + f.i, lk.r * u * 0.5, rgba(lk.col, 0.45))
      ball(k, x, y, lk.r * 0.55 * u, lk.col, s.seed + 200 + f.i, f.el, lk.ink)
      k.c.restore()
    }
  } else {
    for (const x of ri) {
      if (!x.sp.mol) {
        unknown(x, 1, back(prog(a, T_DONE, 0.3)))
        continue
      }
      const [ry, rx] = angR(x, a)
      const bob = Math.sin(k.t * 2.4 + x.idx) * u * 0.06
      drawMol(k, x.sp.mol, x.cx, x.cy + bob, u, ry, rx, s.seed + 300 + x.idx * 13, { bonds: easeOut(prog(a, T_DONE, 0.3)) })
    }
    twinkles(k, R.x + R.w / 2, R.y + R.h / 2, R.w * 0.5, R.h * 0.45, 6, s.seed + 9, a, [pal.y, '#ffffff', pal.c])
  }
  // 方程式（下面）：系数用红色
  const eqS = eq.replace(/->|=>|⟶/g, '→')
  const ez = fitSize(k, eqS, Math.min(eqH * 0.6, b.w * 0.07), b.w * (energy ? 0.62 : 0.9), { chem: true, font: 'luckiest' })
  const ex = energy ? b.x + b.w * 0.36 : b.x + b.w / 2
  const ey = b.y + b.h - eqH * 0.5
  const chars = Array.from(eqS)
  const coefIdx = new Set<number>()
  chars.forEach((ch, i) => {
    if (/\d/.test(ch) && (i === 0 || /[\s+→=]/.test(chars[i - 1] as string))) coefIdx.add(i)
  })
  text(k, eqS, ex, ey, ez, { fill: '#fffdf5', chem: true, font: 'luckiest', shade: mix(s.col, pal.ink, 0.6), lw: ez * 0.14, fx: (i) => ({ ...popChars(a - 0.1, 0.03, 0.35, 0.3, ez * 0.3)(i), ...(coefIdx.has(i) ? { fill: pal.y } : {}) }) })
  if (energy) {
    const ee = back(prog(a, T_DONE + 0.1, 0.35), 2.2)
    if (ee > 0.01) tag(k, energy, b.x + b.w * 0.82, ey, Math.min(eqH * 0.32, b.w * 0.035), pal.o, { scale: ee, rot: -0.05, maxW: b.w * 0.34 })
  }
  if (note) {
    const ne = back(prog(a, T_DONE + 0.5, 0.35), 2.4)
    if (ne > 0.01) tag(k, note, ar.x + ar.w / 2, ar.y + ar.h * 0.08, Math.min(b.h * 0.055, b.w * 0.04), pal.m, { scale: ne, rot: 0.04, maxW: b.w * 0.9 })
  }
}

// ── 原子结构（玻尔模型） ─────────────────────────────────────────────

function sAtom(s: Scene): void {
  const { k, b, a, p } = s
  const { pal } = k
  const el = elementOf(ps(p, 'el', 'O')) ?? (ELEMENTS.get('O') as El)
  const note = ps(p, 'note')
  const wide = b.w >= b.h * 1.15
  const ab: Box = wide ? { x: b.x, y: b.y, w: b.w * 0.62, h: b.h } : { x: b.x, y: b.y, w: b.w, h: b.h * 0.66 }
  const cb: Box = wide ? { x: b.x + b.w * 0.64, y: b.y + b.h * 0.1, w: b.w * 0.36, h: b.h * 0.8 } : { x: b.x + b.w * 0.1, y: b.y + b.h * 0.7, w: b.w * 0.8, h: b.h * 0.3 }
  const cx = ab.x + ab.w / 2
  const cy = ab.y + ab.h / 2
  const n = el.shells.length
  const Rmax = Math.min(ab.w, ab.h) * 0.47
  // 原子核：质子 + 中子挤成一团，一直在颤
  const nuc = Math.min(28, el.mass)
  const nr = Rmax * (n > 3 ? 0.07 : 0.085)
  const ne = spring(a, 1.2)
  for (let i = nuc - 1; i >= 0; i -= 1) {
    const ang = i * 2.39996
    const rr = Math.sqrt(i / nuc) * nr * Math.sqrt(nuc) * 0.55
    const jx = Math.sin(k.t * 23 + i * 1.7) * nr * 0.06
    const jy = Math.cos(k.t * 19 + i * 2.3) * nr * 0.06
    ball(k, cx + Math.cos(ang) * rr * ne + jx, cy + Math.sin(ang) * rr * ne + jy, nr * 0.62 * ne, i < Math.min(el.z, nuc / 2 + 1) && i % 2 === 0 ? pal.m : i % 2 ? '#fff6e0' : pal.m, s.seed + i)
  }
  // 电子层
  el.shells.forEach((cnt, li) => {
    const r = Rmax * ((li + 1) / n) * 0.92 + nr * 1.5 * (1 - (li + 1) / n)
    const se = spring(a - 0.25 - li * 0.25, 1)
    if (se <= 0.01) return
    k.c.save()
    k.c.setLineDash([k.S * 0.012, k.S * 0.01])
    stroke(k, wob(k, ellPts(cx, cy, r * se, r * se * 0.94, 40), true, s.seed + 50 + li, 0.6), k.lw * 0.7, rgba(pal.ink, 0.55))
    k.c.restore()
    const speed = 1.4 / (li + 1)
    for (let e = 0; e < cnt; e += 1) {
      const ang = (e / cnt) * TAU + a * speed + li * 0.7
      const ex = cx + Math.cos(ang) * r * se
      const ey = cy + Math.sin(ang) * r * se * 0.94
      ball(k, ex, ey, Math.max(3, Rmax * 0.035) * se, pal.c, s.seed + 100 + li * 20 + e)
    }
  })
  // 元素卡
  const ce = back(prog(a, 0.5, 0.45))
  if (ce > 0.01) {
    k.c.save()
    k.c.translate(cb.x + cb.w / 2, cb.y + cb.h / 2)
    k.c.rotate(0.04 + Math.sin(k.t * 0.9) * 0.015)
    k.c.scale(ce, ce)
    const card: Box = { x: -cb.w / 2, y: -cb.h / 2, w: cb.w, h: cb.h }
    const cp = wob(k, rectPts(card, u0(cb) * 0.08, k.S * 0.03), true, s.seed + 300, 0.6)
    paint(k, cp, mix(s.col, pal.paper, 0.3), { off: 0.01 })
    if (wide) {
      text(k, String(el.z), card.x + cb.w * 0.16, card.y + cb.h * 0.1, cb.h * 0.07, { fill: pal.ink, font: 'luckiest', lw: 0, shade: null })
      text(k, el.sym, 0, card.y + cb.h * 0.36, fitSize(k, el.sym, cb.h * 0.3, cb.w * 0.8, { font: 'luckiest' }), { fill: '#fffdf5', font: 'luckiest', shade: mix(s.col, pal.ink, 0.6) })
      text(k, el.cn, 0, card.y + cb.h * 0.62, cb.h * 0.12, { fill: pal.ink, lw: 0, shade: null })
      text(k, el.shells.join(' · '), 0, card.y + cb.h * 0.8, fitSize(k, el.shells.join(' · '), cb.h * 0.07, cb.w * 0.8), { fill: pal.ink, lw: 0, shade: null })
      text(k, '电子排布', 0, card.y + cb.h * 0.9, cb.h * 0.045, { fill: rgba(pal.ink, 0.7), lw: 0, shade: null })
    } else {
      const big = Math.min(cb.h * 0.6, cb.w * 0.2)
      text(k, el.sym, card.x + cb.w * 0.2, 0, big, { fill: '#fffdf5', font: 'luckiest', shade: mix(s.col, pal.ink, 0.6) })
      text(k, `${el.z} 号 ${el.cn}`, card.x + cb.w * 0.4, -cb.h * 0.16, cb.h * 0.2, { fill: pal.ink, lw: 0, shade: null, align: 'left' })
      text(k, `电子排布 ${el.shells.join(' · ')}`, card.x + cb.w * 0.4, cb.h * 0.18, fitSize(k, `电子排布 ${el.shells.join(' · ')}`, cb.h * 0.14, cb.w * 0.56), { fill: pal.ink, lw: 0, shade: null, align: 'left' })
    }
    k.c.restore()
  }
  if (note) textBlock(k, note, wide ? { x: ab.x, y: ab.y + ab.h * 0.88, w: ab.w, h: ab.h * 0.12 } : { x: b.x, y: ab.y + ab.h * 0.9, w: b.w, h: ab.h * 0.1 }, b.h * 0.05, { fill: pal.ink, lw: 0, shade: null, maxLines: 1, fx: popChars(a - 1.2, 0.03) })
}

// ── 烧瓶：滴一滴，冒泡变色 ───────────────────────────────────────────

function flaskPts(cx: number, top: number, bot: number, w: number): P[] {
  const h = bot - top
  const nw = w * 0.18
  const neckB = top + h * 0.34
  return [
    [cx - nw, top],
    [cx - nw, neckB],
    [cx - w / 2, bot - h * 0.06],
    [cx - w / 2 + w * 0.04, bot],
    [cx + w / 2 - w * 0.04, bot],
    [cx + w / 2, bot - h * 0.06],
    [cx + nw, neckB],
    [cx + nw, top]
  ]
}

function sFlask(s: Scene): void {
  const { k, b, a, p } = s
  const { pal, c } = k
  const from = ps(p, 'from', pal.c)
  const to = ps(p, 'to', pal.m)
  const label = ps(p, 'label')
  const note = ps(p, 'note')
  const heat = pb(p, 'heat', false)
  const drop = pb(p, 'drop', true)
  const nb = note ? b.h * 0.14 : 0
  const fb: Box = { x: b.x, y: b.y + b.h * 0.12, w: b.w, h: b.h - nb - b.h * (heat ? 0.38 : 0.14) }
  const fw = Math.min(fb.w * 0.6, fb.h * 0.82)
  const cx = fb.x + fb.w / 2
  const top = fb.y
  const bot = fb.y + fb.h
  const e = spring(a, 1)
  c.save()
  c.translate(cx, bot)
  c.scale(e, e)
  c.rotate(Math.sin(k.t * 1.4) * 0.015)
  c.translate(-cx, -bot)
  const pts = poly(flaskPts(cx, top, bot, fw), 3, false)
  const outline = wob(k, pts, false, s.seed, 0.6)
  const shape = wob(k, pts, true, s.seed, 0.6)
  // 玻璃底色
  c.save()
  c.globalAlpha *= 0.55
  c.fillStyle = '#ffffff'
  c.fill(shape)
  c.restore()
  // 液体（换色）
  const tChange = drop ? 1.05 : 0.6
  const cu = easeInOut(prog(a, tChange, 1.4))
  const liq = mix(from, to, cu)
  const level = bot - (bot - top) * 0.42
  c.save()
  c.clip(shape)
  const surf: P[] = []
  for (let i = 0; i <= 14; i += 1) {
    const x = cx - fw / 2 + (fw * i) / 14
    surf.push([x, level + Math.sin(i * 0.9 + a * 4) * fw * 0.012 + (a > tChange && a < tChange + 0.6 ? Math.sin(i * 1.7 - a * 14) * fw * 0.02 * (1 - (a - tChange) / 0.6) : 0)])
  }
  surf.push([cx + fw / 2, bot + 4], [cx - fw / 2, bot + 4])
  const lp = smooth(surf, true)
  c.fillStyle = liq
  c.fill(lp)
  c.save()
  c.translate(fw * 0.02, 0)
  c.globalAlpha *= 0.35
  c.fillStyle = mix(liq, pal.ink, 0.5)
  c.fillRect(cx + fw * 0.12, level, fw, bot - level)
  c.restore()
  // 气泡
  const fizz = clamp01(0.35 + cu * 0.65 + (heat ? 0.3 : 0))
  for (let i = 0; i < 14; i += 1) {
    const u = ((a * (0.5 + rnd(s.seed, i) * 0.6) + rnd(s.seed, i, 2)) % 1 + 1) % 1
    if (rnd(s.seed, i, 3) > fizz) continue
    const bx = cx + (rnd(s.seed, i, 4) - 0.5) * fw * 0.7 + Math.sin(u * 9 + i) * fw * 0.02
    const by = lerp(bot - fw * 0.04, level, u)
    const br = fw * (0.012 + rnd(s.seed, i, 5) * 0.02)
    stroke(k, wob(k, ellPts(bx, by, br, br, 10), true, s.seed + i, 0.2), Math.max(1, k.lw * 0.5), rgba('#ffffff', 0.9))
  }
  c.restore()
  stroke(k, outline, k.lw * 1.3)
  // 瓶口一圈 + 刻度 + 高光
  line(k, cx - fw * 0.22, top, cx + fw * 0.22, top, s.seed + 3, k.lw * 1.3)
  for (let i = 0; i < 3; i += 1) line(k, cx - fw * 0.06, bot - (bot - top) * (0.15 + i * 0.12), cx + fw * 0.02, bot - (bot - top) * (0.15 + i * 0.12), s.seed + 10 + i, k.lw * 0.5, rgba(pal.ink, 0.6))
  stroke(k, wob(k, [[cx - fw * 0.3, bot - (bot - top) * 0.12], [cx - fw * 0.36, bot - (bot - top) * 0.28]], false, s.seed + 20, 0.3), k.lw * 1.2, rgba('#ffffff', 0.9))
  c.restore()
  // 滴管 + 一滴
  if (drop) {
    const dx = cx + fw * 0.02
    const dy0 = b.y + b.h * 0.01
    const dpe = easeOut(prog(a, 0.2, 0.3))
    const tube: Box = { x: dx - fw * 0.05, y: dy0 - (1 - dpe) * b.h * 0.2, w: fw * 0.1, h: b.h * 0.13 }
    if (a < tChange + 0.8) {
      const ga = 1 - prog(a, tChange + 0.3, 0.5)
      paint(k, wob(k, rectPts(tube, fw * 0.04, k.S * 0.02), true, s.seed + 30, 0.3), '#fffdf6', { shade: null, alpha: ga })
      paint(k, wob(k, ellPts(dx, tube.y, fw * 0.07, fw * 0.05, 12), true, s.seed + 31, 0.3), pal.r, { shade: null, alpha: ga })
    }
    const du = prog(a, 0.55, tChange - 0.55)
    if (du > 0 && du < 1) {
      const y = lerp(tube.y + tube.h, level, easeIn(du))
      paint(k, wob(k, [[dx, y - fw * 0.05], [dx + fw * 0.03, y + fw * 0.01], [dx, y + fw * 0.035], [dx - fw * 0.03, y + fw * 0.01]], true, s.seed + 32, 0.2), to, { shade: null })
    }
    if (a >= tChange && a < tChange + 0.5) {
      const ru = (a - tChange) / 0.5
      stroke(k, wob(k, ellPts(dx, level, fw * 0.08 * (0.3 + ru), fw * 0.02 * (0.3 + ru), 16), true, s.seed + 33, 0.2), k.lw * 0.8, rgba('#ffffff', 1 - ru))
    }
  }
  // 冒出来的烟
  const steam = clamp01(cu + (heat ? 0.5 : 0))
  for (let i = 0; i < 4; i += 1) {
    const u = ((a * 0.4 + i / 4) % 1 + 1) % 1
    if (steam < 0.05) break
    puff(k, cx + Math.sin(u * 6 + i) * fw * 0.08, top - u * b.h * 0.16, fw * (0.04 + u * 0.05) * e, mix('#ffffff', liq, 0.25), s.seed + 40 + i, (1 - u) * steam * 0.9)
  }
  // 酒精灯
  if (heat) {
    const by = bot + b.h * 0.04
    const lamp: Box = { x: cx - fw * 0.16, y: by + b.h * 0.1, w: fw * 0.32, h: b.h * 0.08 }
    paint(k, wob(k, rectPts(lamp, lamp.h * 0.3, k.S * 0.02), true, s.seed + 50, 0.4), pal.b)
    flame(k, cx, lamp.y, b.h * 0.12, s.seed + 51, 1)
  }
  if (label) tag(k, label, cx + fw * 0.52, (top + bot) / 2 + (bot - top) * 0.15, Math.min(b.h * 0.05, b.w * 0.04), pal.p, { rot: 0.08, scale: back(prog(a, 0.4, 0.35)), maxW: b.w * 0.46 })
  if (note) textBlock(k, note, { x: b.x + b.w * 0.05, y: b.y + b.h - nb, w: b.w * 0.9, h: nb }, nb * 0.5, { fill: pal.ink, lw: 0, shade: null, maxLines: 2, fx: popChars(a - tChange - 0.6, 0.03) })
}

// ── 火焰 / 火三角 ────────────────────────────────────────────────────

/** 一团火（三层，往上舔），h = 火高，k0 = 大小（灭的时候缩到 0） */
function flame(k: Ink, cx: number, base: number, h: number, seed: number, k0: number): void {
  if (k0 <= 0.02 || h < 2) return
  const { pal, t } = k
  const layers: Array<[string, number]> = [
    [pal.r, 1],
    [pal.o, 0.72],
    [pal.y, 0.45]
  ]
  layers.forEach(([col, sc], li) => {
    const hh = h * sc * k0
    const ww = hh * 0.36
    const sway = Math.sin(t * 7 + li * 1.3 + seed) * ww * 0.55
    const pts: P[] = []
    // 底下半圆（右 → 左）
    for (let i = 0; i <= 6; i += 1) {
      const th = (i / 6) * Math.PI
      pts.push([cx + Math.cos(th) * ww, base - ww + Math.sin(th) * ww * 0.9])
    }
    // 左边往上到火尖，再从右边下来
    const n = 6
    for (let i = 1; i < n; i += 1) {
      const q = i / n
      const wig = Math.sin(t * 11 + q * 7 + li * 2) * ww * 0.12 * q
      pts.push([cx - ww * (1 - q) ** 1.1 + sway * q * q + wig, base - ww - (hh - ww) * q])
    }
    pts.push([cx + sway + Math.sin(t * 13 + li) * ww * 0.15, base - hh * (1.02 + Math.sin(t * 9 + li) * 0.05)])
    for (let i = n - 1; i >= 1; i -= 1) {
      const q = i / n
      const wig = Math.sin(t * 10 + q * 6 + li * 1.7 + 1) * ww * 0.12 * q
      pts.push([cx + ww * (1 - q) ** 1.1 + sway * q * q + wig, base - ww - (hh - ww) * q])
    }
    paint(k, smooth(pts, true), col, { shade: null, lw: li === 0 ? k.lw : k.lw * 0.6, ink: li === 0 ? pal.ink : null })
  })
}

function sFire(s: Scene): void {
  const { k, b, a, p } = s
  const { pal, c } = k
  const labels = [ps(p, 'fuel', '可燃物'), ps(p, 'oxygen', '氧气'), ps(p, 'heat', '温度（着火点）')]
  const out = ps(p, 'out')
  const outIdx = out === 'fuel' ? 0 : out === 'oxygen' ? 1 : out === 'heat' ? 2 : -1
  const note = ps(p, 'note')
  const nb = note ? b.h * 0.12 : 0
  const ab: Box = { ...b, h: b.h - nb }
  const cx = ab.x + ab.w / 2
  const R = Math.min(ab.w * 0.42, ab.h * 0.5)
  const cy = ab.y + ab.h * 0.56
  const tOut = Math.max(1.8, s.d * 0.55)
  const ou = outIdx >= 0 ? prog(a, tOut, 0.6) : 0
  const e = spring(a, 1)
  const rot = Math.sin(k.t * 0.7) * 0.03
  // 三角形三个顶点：上、右下、左下；边 0 = 左下→上（可燃物），1 = 上→右下（氧气），2 = 右下→左下（温度）
  const V: P[] = [0, 1, 2].map((i) => {
    const ang = -Math.PI / 2 + (i * TAU) / 3 + rot
    return [cx + Math.cos(ang) * R * e, cy + Math.sin(ang) * R * e]
  })
  const sides: Array<[P, P]> = [
    [V[2] as P, V[0] as P],
    [V[0] as P, V[1] as P],
    [V[1] as P, V[2] as P]
  ]
  const cols = [pal.g, pal.c, pal.r]
  sides.forEach(([p0, p1], i) => {
    const se = easeOut(prog(a, 0.2 + i * 0.2, 0.4))
    if (se <= 0) return
    let dx = 0
    let dy = 0
    let rr = 0
    if (i === outIdx && ou > 0) {
      const mx = (p0[0] + p1[0]) / 2 - cx
      const my = (p0[1] + p1[1]) / 2 - cy
      const ml = Math.hypot(mx, my) || 1
      dx = (mx / ml) * R * 0.8 * easeOut(ou)
      dy = (my / ml) * R * 0.8 * easeOut(ou) + R * 0.4 * ou * ou
      rr = ou * 0.6
    }
    c.save()
    const mx = (p0[0] + p1[0]) / 2
    const my = (p0[1] + p1[1]) / 2
    c.translate(mx + dx, my + dy)
    c.rotate(rr)
    c.translate(-mx, -my)
    const x1 = lerp(p0[0], p1[0], se)
    const y1 = lerp(p0[1], p1[1], se)
    const path = wob(k, [p0, [lerp(p0[0], x1, 0.33), lerp(p0[1], y1, 0.33)], [lerp(p0[0], x1, 0.66), lerp(p0[1], y1, 0.66)], [x1, y1]], false, s.seed + i, 0.6)
    stroke(k, path, R * 0.1 + k.lw * 1.6)
    stroke(k, path, R * 0.1, cols[i] as string)
    // 边上的字（朝外放）
    const ox = mx - cx
    const oy = my - cy
    const ol = Math.hypot(ox, oy) || 1
    const lz = Math.min(R * 0.14, b.w * 0.05)
    tag(k, labels[i] as string, mx + (ox / ol) * R * 0.32, my + (oy / ol) * R * 0.3, lz, cols[i] as string, { scale: back(prog(a, 0.4 + i * 0.2, 0.35)), rot: (i - 1) * 0.06, maxW: ab.w * 0.46 })
    c.restore()
  })
  // 中间的火
  const fk = (1 - easeIn(ou)) * easeOut(prog(a, 0.7, 0.5))
  flame(k, cx, cy + R * 0.42, R * 1.15, s.seed + 20, fk)
  for (let i = 0; i < 8; i += 1) {
    const u = ((a * 0.9 + rnd(s.seed, i)) % 1 + 1) % 1
    if (fk < 0.2) break
    sparkle(k, cx + (rnd(s.seed, i, 2) - 0.5) * R * 0.5 + Math.sin(u * 8) * R * 0.05, cy + R * 0.2 - u * R * 1.1, R * 0.03 * (1 - u) * fk, i % 2 ? pal.y : pal.o, u * 5, s.seed + i)
  }
  if (ou > 0) {
    for (let i = 0; i < 4; i += 1) {
      const u = (((a - tOut) * 0.45 + i / 4) % 1 + 1) % 1
      puff(k, cx + Math.sin(u * 5 + i) * R * 0.12, cy + R * 0.1 - u * R * 1.2, R * (0.06 + u * 0.12), mix(pal.paper2, pal.ink, 0.25), s.seed + 40 + i, (1 - u) * ou)
    }
    const st = back(prog(a, tOut + 0.4, 0.3), 2.4)
    if (st > 0.01) tag(k, ps(p, 'outText', '火灭了！'), cx, ab.y + ab.h * 0.1, Math.min(b.h * 0.07, b.w * 0.06), pal.ink, { scale: st, rot: -0.06, fill: pal.y })
  }
  if (note) textBlock(k, note, { x: b.x + b.w * 0.05, y: b.y + b.h - nb, w: b.w * 0.9, h: nb }, nb * 0.5, { fill: pal.ink, lw: 0, shade: null, maxLines: 2, fx: popChars(a - 1, 0.03) })
}

// ── 反应能量：小球翻过活化能的山 ─────────────────────────────────────

function sEnergy(s: Scene): void {
  const { k, b, a, p } = s
  const { pal } = k
  const exo = ps(p, 'mode', 'exo') !== 'endo'
  const cat = pb(p, 'cat', false)
  const g: Box = { x: b.x + b.w * 0.08, y: b.y + b.h * 0.08, w: b.w * 0.86, h: b.h * 0.78 }
  const base = g.y + g.h
  arrow(k, g.x, base, g.x, g.y, s.seed + 1, { lw: k.lw })
  arrow(k, g.x, base, g.x + g.w, base, s.seed + 2, { lw: k.lw })
  const az = Math.min(b.h * 0.06, b.w * 0.05)
  text(k, '能量', g.x + az * 0.4, g.y - az * 0.2, az, { fill: pal.ink, lw: 0, shade: null, align: 'left' })
  text(k, '反应进程', g.x + g.w, base + az * 1.3, az, { fill: pal.ink, lw: 0, shade: null, align: 'right' })
  const yR = exo ? g.y + g.h * 0.5 : g.y + g.h * 0.72
  const yP = exo ? g.y + g.h * 0.8 : g.y + g.h * 0.42
  const yPk = g.y + g.h * 0.12
  const yCat = g.y + g.h * 0.36
  const curve = (f: number, peak: number): number => {
    if (f < 0.22) return yR
    if (f > 0.78) return yP
    const q = (f - 0.22) / 0.56
    const hill = Math.sin(Math.PI * q) ** 1.6
    return lerp(yR, yP, easeInOut(q)) - hill * (lerp(yR, yP, 0.5) - peak)
  }
  const X = (f: number): number => g.x + g.w * (0.04 + 0.92 * f)
  const dr = easeOut(prog(a, 0.1, 0.8))
  const pts: P[] = []
  for (let i = 0; i <= 60 * dr; i += 1) pts.push([X(i / 60), curve(i / 60, yPk)])
  if (pts.length > 1) {
    const path = wob(k, pts, false, s.seed + 3, 0.5)
    stroke(k, path, k.lw * 3.2)
    stroke(k, path, k.lw * 1.8, pal.m)
  }
  // 催化剂：一条低一点的虚线山
  if (cat) {
    const cu = easeOut(prog(a, Math.max(2.8, s.d * 0.6), 0.8))
    if (cu > 0) {
      const cp: P[] = []
      for (let i = 0; i <= 60 * cu; i += 1) cp.push([X(i / 60), curve(i / 60, yCat)])
      k.c.save()
      k.c.setLineDash([k.S * 0.014, k.S * 0.01])
      if (cp.length > 1) stroke(k, wob(k, cp, false, s.seed + 4, 0.4), k.lw * 1.6, pal.g)
      k.c.restore()
      if (cu > 0.6) tag(k, ps(p, 'catText', '加催化剂：山变矮了'), X(0.5), yCat + g.h * 0.12, az, pal.g, { scale: back(prog(cu, 0.6, 0.4)), maxW: g.w * 0.6 })
    }
  }
  // 活化能 / 反应热箭头
  const eaU = easeOut(prog(a, 0.9, 0.4))
  if (eaU > 0) {
    const x = X(0.5)
    arrow(k, x - g.w * 0.16, yR, x - g.w * 0.16, lerp(yR, yPk + g.h * 0.02, eaU), s.seed + 5, { color: pal.b, lw: k.lw * 1.3 })
    line(k, X(0.16), yR, x - g.w * 0.12, yR, s.seed + 6, k.lw * 0.6, rgba(pal.ink, 0.5))
    text(k, ps(p, 'ea', '活化能 Ea'), x - g.w * 0.18, lerp(yR, yPk, 0.5), az * 1.05, { fill: pal.b, lw: az * 0.1, shade: null, align: 'right', alpha: eaU })
  }
  const T_KICK = 1.5
  const T_TOP = 2.3
  const T_END = 2.9
  const dhU = easeOut(prog(a, T_END, 0.4))
  if (dhU > 0) {
    const x = X(0.9)
    line(k, X(0.2), yR, x + g.w * 0.04, yR, s.seed + 7, k.lw * 0.6, rgba(pal.ink, 0.5))
    arrow(k, x, yR, x, lerp(yR, yP, dhU), s.seed + 8, { color: exo ? pal.r : pal.b, lw: k.lw * 1.3 })
    text(k, ps(p, 'dh', exo ? '放出热量' : '吸收热量'), x - g.w * 0.02, lerp(yR, yP, 0.5), az * 1.05, { fill: exo ? pal.r : pal.b, lw: az * 0.1, shade: null, align: 'right', alpha: dhU })
    if (exo) {
      for (let i = 0; i < 3; i += 1) {
        const u = ((a * 0.7 + i / 3) % 1 + 1) % 1
        const wx = X(0.86) + i * g.w * 0.035
        const wp: P[] = []
        for (let q = 0; q <= 5; q += 1) wp.push([wx + Math.sin(q * 1.5 + a * 5) * g.w * 0.008, yP - g.h * 0.04 - u * g.h * 0.2 - q * g.h * 0.03])
        stroke(k, wob(k, wp, false, s.seed + 20 + i, 0.3), k.lw * 0.8, pal.o, (1 - u) * dhU)
      }
    }
  }
  // 小球
  const br = Math.min(g.w, g.h) * 0.045
  let f: number
  if (a < T_KICK) f = 0.12 + Math.sin(a * 18) * 0.012 * prog(a, 0.6, 0.3)
  else if (a < T_TOP) f = lerp(0.12, 0.5, easeInOut(prog(a, T_KICK, T_TOP - T_KICK)))
  else if (a < T_END) f = lerp(0.5, 0.88, easeIn(prog(a, T_TOP, T_END - T_TOP)))
  else f = 0.88 + Math.sin((a - T_END) * 12) * 0.01 * Math.exp(-(a - T_END) * 3)
  const bx = X(f)
  const by = curve(f, yPk) - br * 0.95
  if (dr > 0.3) {
    ball(k, bx, by, br, pal.y, s.seed + 30)
    if (a > T_KICK - 0.1 && a < T_KICK + 0.25) sparkle(k, bx - br * 1.2, by + br * 0.4, br * 1.6 * Math.sin(((a - T_KICK + 0.1) / 0.35) * Math.PI), pal.o, a * 9, s.seed + 31)
    if (a > T_TOP && a < T_END) for (let i = 1; i <= 3; i += 1) line(k, bx - br * (1.3 + i * 0.5), by - br * 0.2 * i + br * 0.4, bx - br * (2.2 + i * 0.5), by - br * 0.2 * i + br * 0.4, s.seed + 32 + i, k.lw * 0.6, rgba(pal.ink, 0.5))
    if (a > T_TOP - 0.15 && a < T_TOP + 0.3) twinkles(k, bx, by, br * 2.4, br * 2.4, 4, s.seed + 40, a, [pal.y, '#ffffff'])
  }
  const lz = Math.min(b.h * 0.06, b.w * 0.05)
  text(k, ps(p, 'left', '反应物'), X(0.1), yR + lz * 1.2, lz, { fill: pal.ink, lw: 0, shade: null, alpha: dr })
  text(k, ps(p, 'right', '生成物'), X(0.9), yP + lz * 1.2, lz, { fill: pal.ink, lw: 0, shade: null, alpha: dhU })
}

export const CHEM_SCENES: Record<string, SceneDef> = {
  molecule: { fn: sMolecule, cn: '分子', note: '球棍模型一颗颗原子弹出来、键连上，整个分子转着给你看；左边是原子图例', props: [['formula', `分子式（内置：${MOL_NAMES.join(' / ')}，或者单个元素符号）`], ['name', '下面的名字（默认 中文名 + 分子式）'], ['note', '再下面一行']], subject: 'chem', big: true },
  reaction: { fn: sReaction, cn: '化学反应', note: '左边的分子抖起来挤到一起，砰一下闪光，原子一个个飞过箭头，在右边重新组成新分子（原子个数不变）；下面是方程式', props: [['eq', '方程式（如 CH4 + 2O2 -> CO2 + 2H2O；分子要是内置的那些）'], ['energy', '右下角的能量牌（如 放热 890 kJ/mol）'], ['cond', '箭头上的条件（如 点燃）'], ['note', '最后盖的结论章（如 原子个数一个没少）']], subject: 'chem', big: true },
  atom: { fn: sAtom, cn: '原子结构', note: '玻尔模型：原子核一直在颤，电子一层层出现、各层不同速度绕着转；旁边一张元素卡', props: [['el', '元素符号或中文名（1–20 号 + Fe Cu Ag Au）'], ['note', '底下一行']], subject: 'chem' },
  flask: { fn: sFlask, cn: '烧瓶', note: '滴管滴一滴，液面荡开，颜色慢慢变，气泡往上冒、瓶口冒烟（heat 下面加酒精灯）', props: [['from', '开始的颜色（#rrggbb）'], ['to', '变成的颜色'], ['label', '瓶边上的标签'], ['drop', '要不要滴管（默认 true）'], ['heat', '要不要酒精灯加热（默认 false）'], ['note', '底下一行']], subject: 'chem' },
  fire: { fn: sFire, cn: '燃烧三角', note: '三条边（可燃物 / 氧气 / 温度）画成三角形，中间一团火一直在舔、火星往上飞；out 指定的那条边后半段被抽走，火灭冒烟', props: [['fuel', '可燃物那条边的字'], ['oxygen', '氧气那条边的字'], ['heat', '温度那条边的字'], ['out', '抽走哪条边让火灭：fuel / oxygen / heat（空 = 一直烧）'], ['outText', '灭火时盖的章'], ['note', '底下一行']], subject: 'chem' },
  energy: { fn: sEnergy, cn: '反应能量', note: '能量曲线画出来，小球在反应物那边抖，被点一下翻过活化能的山、滚到生成物，标出活化能和放热 / 吸热', props: [['mode', 'exo 放热 / endo 吸热'], ['ea', '活化能标注'], ['dh', '反应热标注'], ['left', '反应物标签'], ['right', '生成物标签'], ['cat', '后半段加一条催化剂的矮山（true / false）'], ['catText', '催化剂说明']], subject: 'chem' }
}
