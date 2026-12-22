/**
 * 题材动效 · 科普（sci-）：知识区 / 科普视频的 30 个专业图解——原子结构、DNA 双螺旋、元素周期表、显微镜视野、
 * 细胞分裂、太阳系、光的色散、波形参数、抛体运动、电路通电、分子球棍模型、物态变化、化学方程式配平、地球圈层、
 * 数量级标尺、酸碱指示剂、磁感线、能量金字塔、人体器官、板块俯冲、进化树、冷知识翻卡、凸透镜成像、黑洞、单摆频闪、
 * 光速旅行、病毒与抗体、光合作用、月相、地球历史一天。
 * 元素、行星、地球圈层这些数据按教材 / 公认数值写；示意图里没按真实比例画的地方会在画面上注明。
 */
import type { MotionAssetDef } from '../motion'
import {
  E,
  HALO,
  P,
  TAU,
  arrowHead,
  balanceW,
  brackets,
  card,
  check,
  circle,
  clamp,
  clipRect,
  countUp,
  cross,
  dot,
  fillRR,
  fmtNum,
  fract,
  glass,
  glow,
  hash,
  icon,
  layer,
  lerp,
  lin,
  line,
  lineCount,
  measure,
  mixColor,
  motion,
  noShadow,
  para,
  pathLength,
  photoCircle,
  pill,
  polyline,
  radial,
  rays,
  rgba,
  ring,
  ripples,
  rr,
  seg,
  shade,
  shadow,
  smoothPts,
  sparkle,
  spring,
  strokeRR,
  text,
  zone,
  type C,
  type Pt,
  type TO
} from './kit'

const NAVY = '#0B1424'
const CYAN = '#38BDF8'
const MINT = '#5EEAD4'
const VIOLET = '#A78BFA'
const AMBER = '#FBBF24'
const CORAL = '#FB7185'
const MUTED = 'rgba(226,232,240,0.68)'

// ── 公式排版 ─────────────────────────────────────────────────────────

type Run = { t: string; k: 0 | 1 | -1 }

/**
 * 把公式 / 化学式拆成「正文 / 下标 / 上标」几段：字母或右括号后面紧跟的数字是下标（H2O、v0、Ca(OH)2），
 * ^ 后面的数字（可带正负号）、一个字母或 ^{…} 是上标（mc^2、10^-9），_ 后面的一个词是下标（v_max）。
 */
function runs(s: string): Run[] {
  const out: Run[] = []
  const push = (t: string, k: 0 | 1 | -1): void => {
    if (!t) return
    const last = out[out.length - 1]
    if (last && last.k === k) last.t += t
    else out.push({ t, k })
  }
  const a = Array.from(s)
  let i = 0
  while (i < a.length) {
    const ch = a[i]
    if ((ch === '^' || ch === '_') && i + 1 < a.length) {
      let j = i + 1
      let t = ''
      if (a[j] === '{') {
        j++
        while (j < a.length && a[j] !== '}') t += a[j++]
        j++
      } else if (ch === '^') {
        if (/[+\-−]/.test(a[j])) t += a[j++]
        while (j < a.length && /[0-9]/.test(a[j])) t += a[j++]
        if (!t && /[A-Za-z]/.test(a[j])) t += a[j++]
      } else {
        while (j < a.length && /[A-Za-z0-9]/.test(a[j])) t += a[j++]
      }
      push(t.replace(/-/g, '−'), ch === '^' ? -1 : 1)
      i = j
      continue
    }
    if (/[0-9]/.test(ch) && i > 0 && /[A-Za-z)\]]/.test(a[i - 1]) && (out.length === 0 || out[out.length - 1].k === 0)) {
      let t = ''
      let j = i
      while (j < a.length && /[0-9]/.test(a[j])) t += a[j++]
      push(t, 1)
      i = j
      continue
    }
    push(ch, 0)
    i++
  }
  return out
}

/** 公式总宽（不画） */
function fxW(c: C, s: string, o: TO): number {
  return runs(s).reduce((sum, r) => sum + measure(c, r.t, { ...o, size: r.k ? o.size * 0.6 : o.size }), 0)
}

/** 排一行公式（下标 / 上标缩小错位），返回总宽；超出 maxW 整体等比缩 */
function fx(c: C, s: string, x: number, y: number, o: TO): number {
  const rs = runs(s)
  const ws = rs.map((r) => measure(c, r.t, { ...o, size: r.k ? o.size * 0.6 : o.size }))
  let total = ws.reduce((p, q) => p + q, 0)
  let f = 1
  if (o.maxW && total > o.maxW) {
    f = o.maxW / total
    total = o.maxW
  }
  const align = o.align ?? 'center'
  let px = align === 'center' ? x - total / 2 : align === 'right' || align === 'end' ? x - total : x
  rs.forEach((r, i) => {
    const sz = (r.k ? o.size * 0.6 : o.size) * f
    const dy = r.k === 1 ? o.size * f * 0.28 : r.k === -1 ? -o.size * f * 0.34 : 0
    text(c, r.t, px, y + dy, { ...o, size: sz, align: 'left', maxW: undefined })
    px += ws[i] * f
  })
  return total
}

// ── 通用部件 ─────────────────────────────────────────────────────────

type CallO = { color: string; size: number; sub?: string; side?: 1 | -1; ink?: string }

/**
 * 引线标注：锚点（实心点 + 外圈）→ 斜线到拐点 → 横线垫在文字下面（标题在线上、说明在线下）。
 * k 0..1 依次画点、线、字；返回横线末端的 x。
 */
function callout(c: C, ax: number, ay: number, kx: number, ky: number, title: string, k: number, o: CallO): number {
  const side = o.side ?? (kx >= ax ? 1 : -1)
  const ts = o.size
  const tw = Math.max(measure(c, title, { size: ts, weight: 800 }), o.sub ? measure(c, o.sub, { size: ts * 0.72, weight: 600 }) : 0)
  const ex = kx + side * (tw + ts * 0.8)
  if (k <= 0) return ex
  const k1 = clamp(k * 3)
  const k2 = clamp(k * 2.2 - 0.5)
  const k3 = clamp(k * 2.5 - 1.5)
  const lw = Math.max(1, ts * 0.08)
  c.strokeStyle = rgba(o.color, 0.5 * k1)
  c.lineWidth = lw
  circle(c, ax, ay, ts * 0.45 * E.out3(k1))
  c.stroke()
  dot(c, ax, ay, ts * 0.2 * E.outBack(k1), o.color)
  if (k2 > 0) polyline(c, [[ax, ay], [kx, ky], [ex, ky]], E.io2(k2), rgba(o.color, 0.92), lw)
  if (k3 > 0) {
    const tx = kx + side * ts * 0.4
    const al = side > 0 ? 'left' : 'right'
    text(c, title, tx, ky - ts * 0.66, { size: ts, weight: 800, color: o.ink ?? '#FFFFFF', align: al, a: k3, shadow: HALO, blur: ts * 0.35 })
    if (o.sub) text(c, o.sub, tx, ky + ts * 0.64, { size: ts * 0.72, weight: 600, color: MUTED, align: al, a: k3, shadow: HALO, blur: ts * 0.35 })
  }
  return ex
}

/** 带高光的小球（原子 / 行星 / 分子），光从左上来 */
function ball(c: C, x: number, y: number, r: number, color: string): void {
  if (r <= 0.2) return
  const g = c.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.06, x, y, r * 1.02)
  g.addColorStop(0, shade(color, 0.6))
  g.addColorStop(0.35, color)
  g.addColorStop(1, shade(color, -0.5))
  c.fillStyle = g
  circle(c, x, y, r)
  c.fill()
}

/** 科普信息面板：深色玻璃 + 顶部强调线（ticks 再加四角取景刻度） */
function panel(c: C, x: number, y: number, w: number, h: number, acc: string, u: number, ticks = false): void {
  glass(c, x, y, w, h, u * 1.6, { tint: NAVY, a: 0.84 })
  fillRR(c, x + u * 1.6, y, w - u * 3.2, Math.max(1.5, u * 0.35), u * 0.2, acc)
  if (ticks) brackets(c, x + u, y + u, w - u * 2, h - u * 2, u * 1.6, rgba(acc, 0.55), Math.max(1, u * 0.18))
}

type V3 = [number, number, number]

/** 先绕 Y 轴转 ay、再绕 X 轴转 ax（z 朝向观众为正） */
function rot3(p: V3, ay: number, ax: number): V3 {
  const cy = Math.cos(ay)
  const sy = Math.sin(ay)
  const x1 = p[0] * cy + p[2] * sy
  const z1 = -p[0] * sy + p[2] * cy
  const cx = Math.cos(ax)
  const sx = Math.sin(ax)
  return [x1, p[1] * cx - z1 * sx, p[1] * sx + z1 * cx]
}

// ── 元素数据 ─────────────────────────────────────────────────────────

const SYM =
  'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og'.split(
    ' '
  )
const CNAME = Array.from('氢氦锂铍硼碳氮氧氟氖钠镁铝硅磷硫氯氩钾钙钪钛钒铬锰铁钴镍铜锌镓锗砷硒溴氪铷锶钇锆铌钼锝钌铑钯银镉铟锡锑碲碘氙铯钡镧铈镨钕钷钐铕钆铽镝钬铒铥镱镥铪钽钨铼锇铱铂金汞铊铅铋钋砹氡钫镭锕钍镤铀镎钚镅锔锫锎锿镄钔锘铹')
/** 标准相对原子质量（IUPAC，4–5 位有效数字；没有稳定同位素的给最稳定同位素的质量数） */
const MASS = [
  1.008, 4.0026, 6.94, 9.0122, 10.81, 12.011, 14.007, 15.999, 18.998, 20.18, 22.99, 24.305, 26.982, 28.085, 30.974, 32.06, 35.45, 39.948, 39.098, 40.078, 44.956, 47.867, 50.942, 51.996,
  54.938, 55.845, 58.933, 58.693, 63.546, 65.38, 69.723, 72.63, 74.922, 78.971, 79.904, 83.798, 85.468, 87.62, 88.906, 91.224, 92.906, 95.95, 98, 101.07, 102.91, 106.42, 107.87, 112.41,
  114.82, 118.71, 121.76, 127.6, 126.9, 131.29, 132.91, 137.33, 138.91, 140.12, 140.91, 144.24, 145, 150.36, 151.96, 157.25, 158.93, 162.5, 164.93, 167.26, 168.93, 173.05, 174.97, 178.49,
  180.95, 183.84, 186.21, 190.23, 192.22, 195.08, 196.97, 200.59, 204.38, 207.2, 208.98, 209, 210, 222, 223, 226, 227, 232.04, 231.04, 238.03, 237, 244, 243, 247, 247, 251, 252, 257, 258,
  259, 266
]
/** 没有稳定同位素、质量写成 [质量数] 的元素 */
const UNSTABLE = (z: number): boolean => z === 43 || z === 61 || (z >= 84 && z <= 89) || z >= 93

type ECat = 'alkali' | 'alkaline' | 'transition' | 'post' | 'metalloid' | 'nonmetal' | 'halogen' | 'noble' | 'lanthanide' | 'actinide'
const ECAT: Record<ECat, [string, string]> = {
  alkali: ['碱金属', '#F87171'],
  alkaline: ['碱土金属', '#FB923C'],
  transition: ['过渡金属', '#FBBF24'],
  post: ['后过渡金属', '#A3E635'],
  metalloid: ['类金属', '#34D399'],
  nonmetal: ['非金属', '#38BDF8'],
  halogen: ['卤素', '#22D3EE'],
  noble: ['稀有气体', '#A78BFA'],
  lanthanide: ['镧系元素', '#F472B6'],
  actinide: ['锕系元素', '#E879F9']
}

function ecat(z: number): ECat {
  if ([2, 10, 18, 36, 54, 86, 118].includes(z)) return 'noble'
  if ([3, 11, 19, 37, 55, 87].includes(z)) return 'alkali'
  if ([4, 12, 20, 38, 56, 88].includes(z)) return 'alkaline'
  if (z >= 57 && z <= 71) return 'lanthanide'
  if (z >= 89 && z <= 103) return 'actinide'
  if ([9, 17, 35, 53, 85, 117].includes(z)) return 'halogen'
  if ([5, 14, 32, 33, 51, 52].includes(z)) return 'metalloid'
  if ([1, 6, 7, 8, 15, 16, 34].includes(z)) return 'nonmetal'
  if ([13, 31, 49, 50, 81, 82, 83, 84, 113, 114, 115, 116].includes(z)) return 'post'
  return 'transition'
}

/** 周期表位置 [族列 1..18, 行]：1–7 行是主表，镧系 / 锕系放在下方第 9 / 10 行（列 3..17） */
function ptPos(z: number): [number, number] {
  if (z === 1) return [1, 1]
  if (z === 2) return [18, 1]
  const starts = [3, 11, 19, 37, 55, 87]
  let per = 2
  for (let i = 0; i < starts.length; i++) if (z >= starts[i]) per = i + 2
  const off = z - starts[per - 2]
  if (per <= 3) return [off < 2 ? off + 1 : off + 11, per]
  if (per <= 5) return [off + 1, per]
  if (off < 2) return [off + 1, per]
  if (off <= 16) return [off + 1, per + 3]
  return [off - 13, per]
}

const MADELUNG = ['1s', '2s', '2p', '3s', '3p', '4s', '3d', '4p', '5s', '4d', '5p', '6s', '4f', '5d', '6p', '7s', '5f', '6d', '7p']
const ORB_CAP: Record<string, number> = { s: 2, p: 6, d: 10, f: 14 }
/** 不按构造原理排的元素（实测基态），只写稀有气体芯之后的部分 */
const CONF_FIX: Record<number, string> = {
  24: '3d5 4s1',
  29: '3d10 4s1',
  41: '4d4 5s1',
  42: '4d5 5s1',
  44: '4d7 5s1',
  45: '4d8 5s1',
  46: '4d10',
  47: '4d10 5s1',
  57: '5d1 6s2',
  58: '4f1 5d1 6s2',
  64: '4f7 5d1 6s2',
  78: '4f14 5d9 6s1',
  79: '4f14 5d10 6s1',
  89: '6d1 7s2',
  90: '6d2 7s2',
  91: '5f2 6d1 7s2',
  92: '5f3 6d1 7s2',
  93: '5f4 6d1 7s2',
  96: '5f7 6d1 7s2',
  103: '5f14 7s2 7p1'
}

function fillOrbs(n: number): Array<[string, number]> {
  const out: Array<[string, number]> = []
  let left = n
  for (const o of MADELUNG) {
    if (left <= 0) break
    const take = Math.min(ORB_CAP[o[1]], left)
    out.push([o, take])
    left -= take
  }
  return out
}

type Elem = { z: number; sym: string; name: string; mass: number; massStr: string; cat: ECat; shells: number[]; conf: string; period: number; group: number }

/** 元素信息：电子排布按构造原理 + 例外表，conf 用 ^ 记上标（交给 fx 排版） */
function elem(z: number): Elem {
  const noble = [2, 10, 18, 36, 54, 86]
  let ci = -1
  for (let i = 0; i < noble.length; i++) if (noble[i] < z) ci = i
  const coreZ = ci >= 0 ? noble[ci] : 0
  const core = fillOrbs(coreZ)
  const fix = CONF_FIX[z]
  const val = (fix ? fix.split(' ').map((t): [string, number] => [t.slice(0, 2), Number(t.slice(2))]) : fillOrbs(z).slice(core.length)).sort(
    (a, b) => Number(a[0][0]) - Number(b[0][0]) || 'spdf'.indexOf(a[0][1]) - 'spdf'.indexOf(b[0][1])
  )
  const shells: number[] = []
  for (const [o, k] of [...core, ...val]) {
    const n = Number(o[0])
    while (shells.length < n) shells.push(0)
    shells[n - 1] += k
  }
  const mass = MASS[z - 1] ?? 0
  const [col, row] = ptPos(z)
  const period = row >= 9 ? row - 3 : row
  return {
    z,
    sym: SYM[z - 1] ?? '?',
    name: CNAME[z - 1] ?? SYM[z - 1] ?? '?',
    mass,
    massStr: UNSTABLE(z) ? `[${mass}]` : String(mass),
    cat: ecat(z),
    shells,
    conf: `${ci >= 0 ? `[${SYM[coreZ - 1]}] ` : ''}${val.map(([o, k]) => `${o}^${k}`).join(' ')}`,
    period,
    group: row >= 9 ? 3 : col
  }
}

/** 元素方块：左上原子序数、右上相对原子质量、中间符号、下面中文名 */
function elemTile(c: C, el: Elem, x: number, y: number, s: number, massStr = el.massStr): void {
  const col = ECAT[el.cat][1]
  card(c, x, y, s, s, s * 0.1, lin(c, x, y, x + s, y + s, [shade(col, -0.52), shade(col, -0.74)]), { shadow: 'rgba(0,0,0,0.45)', blur: s * 0.14, oy: s * 0.03, stroke: rgba(col, 0.95), lw: Math.max(1, s * 0.022) })
  fillRR(c, x + s * 0.06, y + s * 0.06, s * 0.88, s * 0.16, s * 0.05, 'rgba(255,255,255,0.05)')
  text(c, String(el.z), x + s * 0.1, y + s * 0.15, { size: s * 0.15, weight: 800, fam: 'num', color: col, align: 'left' })
  text(c, massStr, x + s * 0.9, y + s * 0.15, { size: s * 0.105, weight: 600, fam: 'num', color: 'rgba(255,255,255,0.72)', align: 'right' })
  text(c, el.sym, x + s / 2, y + s * 0.52, { size: s * 0.42, weight: 800, color: '#FFFFFF', shadow: rgba(col, 0.6), blur: s * 0.08 })
  text(c, el.name, x + s / 2, y + s * 0.84, { size: s * 0.15, weight: 700, color: 'rgba(255,255,255,0.9)' })
}

const SCIENCE_A: MotionAssetDef[] = [
  motion({
    id: 'sci-atom',
    name: '原子结构',
    cat: 'science',
    sec: 7,
    build: 2.6,
    note: '玻尔原子模型：原子核里的质子（红）和中子（灰）挤成一团，K、L、M… 电子层一圈圈画出来，电子按真实排布（构造原理，铬、铜这些例外也处理了）逐个落位、拖着光尾绕核转；旁边的元素卡写符号、名称、质子 / 中子 / 电子数和电子排布式。改原子序数整张图自动换成那个元素',
    params: [P.num('z', '原子序数', 6, 1, 86, 1), P.text('text', '一句说明', '最外层 4 个电子，不容易得失，爱和别的原子「共用」'), P.accent(CYAN)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', CYAN)
      const el = elem(clamp(Math.round(m.n('z', 6)), 1, 86))
      const sh = el.shells
      const nS = sh.length
      const R = m.P ? u * 31 : Math.min(m.h * 0.37, u * 37)
      const cx = m.P ? z.cx : m.w * 0.33
      const cy = m.P ? m.h * 0.37 : m.h * 0.5
      const rN = R * (0.12 + Math.min(0.05, el.z * 0.0009))
      const ringR = (i: number): number => lerp(rN + R * 0.18, R, nS === 1 ? 0.4 : i / (nS - 1))
      const ka = m.k(0, 0.4)
      if (ka <= 0) return
      m.alpha(ka)
      // 压暗底 + 冷光晕：亮画面上轨道也看得清
      c.fillStyle = radial(c, cx, cy, 0, R * 1.3, ['rgba(6,12,26,0.55)', 'rgba(6,12,26,0.38)', 'rgba(6,12,26,0)'])
      c.fillRect(cx - R * 1.3, cy - R * 1.3, R * 2.6, R * 2.6)
      glow(c, cx, cy, R * 1.3, acc, 0.1)
      // 电子层轨道
      const lw = Math.max(1, u * 0.22)
      for (let i = 0; i < nS; i++) ring(c, cx, cy, ringR(i), m.k(0.25 + i * 0.12, 0.7, E.io3), lw, rgba(acc, 0.55), undefined, -Math.PI / 2 - i * 0.6)
      // 原子核：黄金角螺旋堆球，外圈先画、中心最后画（看起来中间离观众最近）
      const kn = E.outBack(m.k(0.1, 0.55))
      const nN = Math.max(0, Math.round(el.mass) - el.z)
      const tot = Math.min(44, el.z + nN)
      const nP = Math.max(1, Math.round((tot * el.z) / (el.z + nN)))
      glow(c, cx, cy, rN * 2.8, CORAL, 0.28 * clamp(kn))
      const br = tot === 1 ? rN * 0.75 : (rN / Math.sqrt(tot)) * 1.15
      const nuc = Array.from({ length: tot }, (_, i) => {
        const r0 = tot === 1 ? 0 : Math.sqrt((i + 0.5) / tot) * Math.max(0, rN - br * 0.7)
        return { x: Math.cos(i * 2.39996) * r0, y: Math.sin(i * 2.39996) * r0, p: false }
      })
      nuc
        .map((_, i) => i)
        .sort((a, b) => hash(a, el.z) - hash(b, el.z))
        .slice(0, nP)
        .forEach((i) => (nuc[i].p = true))
      for (let i = tot - 1; i >= 0; i--) {
        const o = nuc[i]
        const j = Math.sin(m.t * 4 + i * 1.7) * br * 0.05
        ball(c, cx + (o.x + j) * kn, cy + (o.y - j) * kn, br * kn, o.p ? '#F87171' : '#94A3B8')
      }
      if (kn > 0.6) pill(c, `+${el.z}`, cx + rN * 0.9, cy + rN * 1.05, { size: u * 1.7, bg: 'rgba(15,23,42,0.86)', color: '#FECACA', weight: 800, fam: 'num', align: 'left', a: clamp((kn - 0.6) * 2.5) })
      // 电子
      const re = Math.max(u * 0.5, R * 0.022)
      let ei = 0
      for (let i = 0; i < nS; i++) {
        const r = ringR(i)
        const n = sh[i]
        const dir = i % 2 ? -1 : 1
        const w = (0.8 / (1 + i * 0.4)) * dir
        for (let j = 0; j < n; j++) {
          const ke = m.k(0.9 + (ei++ / el.z) * 1.5, 0.35, E.outBack)
          if (ke <= 0) continue
          const kk = clamp(ke)
          const a = -Math.PI / 2 + (j / n) * TAU + m.t * w + i * 0.7
          for (let q = 0; q < 5; q++) {
            const a0 = a - dir * q * 0.08
            const a1 = a - dir * (q + 1) * 0.08
            c.strokeStyle = rgba(acc, 0.55 * (1 - q / 5) * kk)
            c.lineWidth = re * (1.4 - q * 0.22)
            c.beginPath()
            c.arc(cx, cy, r, Math.min(a0, a1), Math.max(a0, a1))
            c.stroke()
          }
          const ex = cx + Math.cos(a) * r
          const ey = cy + Math.sin(a) * r
          glow(c, ex, ey, re * 3.4, acc, 0.5 * kk)
          dot(c, ex, ey, re * ke, '#F0F9FF')
        }
      }
      // 电子层字母 + 每层电子数（沿左上斜线排）
      const LET = 'KLMNOPQ'
      for (let i = 0; i < nS; i++) {
        const kl = m.k(0.5 + i * 0.12, 0.4)
        if (kl <= 0) continue
        const r = ringR(i)
        pill(c, `${LET[i]} ${sh[i]}`, cx + Math.cos(-2.35) * r, cy + Math.sin(-2.35) * r, { size: u * 1.45, bg: 'rgba(8,15,30,0.9)', color: acc, weight: 800, fam: 'num', align: 'center', stroke: rgba(acc, 0.5), a: kl })
      }
      // 元素卡
      const kc = m.k(1.3, 0.6)
      if (kc <= 0) return
      m.alpha(ka * kc)
      const dy = (1 - E.out3(kc)) * u * 5
      const [catName, catCol] = ECAT[el.cat]
      const stat = (x: number, y: number, label: string, v: number, col: string, s: number): void => {
        dot(c, x + s * 0.3, y, s * 0.28, col)
        const lw0 = text(c, label, x + s * 0.85, y, { size: s * 0.82, weight: 600, color: MUTED, align: 'left' })
        text(c, String(v), x + s * 1.2 + lw0, y, { size: s * 1.15, weight: 800, fam: 'num', color: '#FFFFFF', align: 'left' })
      }
      const nE = el.z
      if (m.P) {
        const cw = z.W
        const ch = u * 26
        const x = z.L
        const y = cy + R + u * 4 + dy
        panel(c, x, y, cw, ch, acc, u)
        const ts = ch - u * 6
        elemTile(c, el, x + u * 3, y + u * 3, ts)
        const rx = x + ts + u * 6
        const rw = cw - ts - u * 9
        const nw = text(c, el.name, rx, y + u * 6.2, { size: u * 4, weight: 900, color: '#FFFFFF', align: 'left' })
        pill(c, catName, rx + nw + u * 2, y + u * 6.2, { size: u * 1.6, bg: rgba(catCol, 0.18), color: catCol, weight: 800, align: 'left', stroke: rgba(catCol, 0.5) })
        const sw = rw / 3
        stat(rx, y + u * 12, '质子', el.z, '#F87171', u * 2.1)
        stat(rx + sw, y + u * 12, '中子', nN, '#94A3B8', u * 2.1)
        stat(rx + sw * 2, y + u * 12, '电子', nE, acc, u * 2.1)
        fx(c, el.conf, rx, y + u * 17, { size: u * 2.2, weight: 700, fam: 'num', color: rgba(acc, 0.95), align: 'left', maxW: rw })
        text(c, m.s('text'), rx, y + u * 21.6, { size: u * 2.05, weight: 600, color: MUTED, align: 'left', maxW: rw })
      } else {
        const cw = Math.min(m.w * 0.36, u * 64)
        const ch = u * 44
        const x = m.w * 0.6
        const y = cy - ch / 2 + dy
        panel(c, x, y, cw, ch, acc, u)
        const ts = u * 17
        elemTile(c, el, x + u * 3, y + u * 3.5, ts)
        const rx = x + ts + u * 6
        const rw = cw - ts - u * 9
        text(c, el.name, rx, y + u * 7.6, { size: u * 4.4, weight: 900, color: '#FFFFFF', align: 'left' })
        pill(c, catName, rx, y + u * 13, { size: u * 1.6, bg: rgba(catCol, 0.18), color: catCol, weight: 800, align: 'left', stroke: rgba(catCol, 0.5) })
        fx(c, el.conf, rx, y + u * 17.6, { size: u * 2.2, weight: 700, fam: 'num', color: rgba(acc, 0.95), align: 'left', maxW: rw })
        const sw = (cw - u * 6) / 3
        stat(x + u * 3, y + u * 26, '质子', el.z, '#F87171', u * 2.2)
        stat(x + u * 3 + sw, y + u * 26, '中子', nN, '#94A3B8', u * 2.2)
        stat(x + u * 3 + sw * 2, y + u * 26, '电子', nE, acc, u * 2.2)
        line(c, x + u * 3, y + u * 30, x + cw - u * 3, y + u * 30, 'rgba(255,255,255,0.12)', 1)
        para(c, m.s('text'), x + u * 3, y + u * 34, { size: u * 2.2, weight: 600, color: MUTED, align: 'left', maxW: cw - u * 6, lines: 2, lh: 1.5 })
      }
    }
  }),

  motion({
    id: 'sci-dna',
    name: 'DNA 双螺旋',
    cat: 'science',
    sec: 7,
    build: 2.4,
    note: '会转的 DNA 双螺旋：两条磷酸–脱氧核糖骨架按真实的大沟 / 小沟错开，碱基对按你给的序列配对上色，A–T 之间画两个氢键、G–C 之间画三个；螺旋从左往右像拉链一样合上，下面是 5′→3′ 的碱基序列条，读码框扫到哪个碱基对、螺旋上那一档就亮一下',
    params: [P.text('seq', '碱基序列（A/T/G/C）', 'ATGCGTACCTGAGCTTAACGGATC'), P.text('text', '标题', 'DNA 双螺旋'), P.text('sub', '副标题', '1953 · 沃森与克里克'), P.accent(CYAN)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', CYAN)
      const raw = m.s('seq').toUpperCase().replace(/[^ATGC]/g, '') || 'ATGC'
      const N = m.P ? 16 : 24
      const seq = Array.from({ length: N }, (_, i) => raw[i % raw.length])
      const PAIR: Record<string, string> = { A: 'T', T: 'A', G: 'C', C: 'G' }
      const BC: Record<string, string> = { A: '#FBBF24', T: '#FB7185', G: '#34D399', C: '#60A5FA' }
      const len = m.P ? z.W * 0.92 : Math.min(m.w * 0.8, u * 150)
      const x0 = z.cx - len / 2
      const cy = m.P ? m.h * 0.4 : m.h * 0.46
      const A = m.P ? u * 10 : u * 12
      const ka = m.k(0, 0.4)
      if (ka <= 0) return
      m.alpha(ka)
      const ty = m.P ? z.title - u * 2 : z.top + u * 1.5
      text(c, m.s('text'), z.cx, ty, { size: m.P ? u * 5.2 : u * 5, weight: 900, color: '#FFFFFF', shadow: HALO, blur: u * 1.2, maxW: z.W, a: m.k(0.1, 0.5) })
      text(c, m.s('sub'), z.cx, ty + u * 5, { size: u * 2.2, weight: 600, color: MUTED, ls: u * 0.3, shadow: HALO, blur: u, maxW: z.W, a: m.k(0.3, 0.5) })
      const kb = m.k(0.3, 1.8, E.io2)
      const phase = m.t * 1.2
      const off = Math.PI * 0.72
      const th = (s: number): number => (s / len) * (N / 10) * TAU + phase
      const reach = kb * len
      // 骨架：切成小段按前后分两组，后面的先画、细一点暗一点
      type Seg = { x0: number; y0: number; x1: number; y1: number; d: number; col: string }
      const back: Seg[] = []
      const front: Seg[] = []
      const S = N * 8
      for (let strand = 0; strand < 2; strand++) {
        const col = strand ? VIOLET : acc
        let px = 0
        let py = 0
        let pd = 0
        for (let i = 0; i <= S; i++) {
          const s = (i / S) * len
          if (s > reach) break
          const a = th(s) + strand * off
          const x = x0 + s
          const y = cy + Math.sin(a) * A
          const d = Math.cos(a)
          if (i > 0) (d + pd > 0 ? front : back).push({ x0: px, y0: py, x1: x, y1: y, d: (d + pd) / 2, col })
          px = x
          py = y
          pd = d
        }
      }
      const drawSeg = (sg: Seg): void => {
        const f = (sg.d + 1) / 2
        line(c, sg.x0, sg.y0, sg.x1, sg.y1, rgba(sg.col, 0.3 + 0.7 * f), Math.max(1, u * (0.45 + 0.8 * f)))
      }
      const cursor = Math.floor(m.t * 2.2) % N
      const rungs = seq
        .map((b, i) => {
          const s = ((i + 0.5) / N) * len
          const a1 = th(s)
          return { i, b, s, x: x0 + s, y1: cy + Math.sin(a1) * A, y2: cy + Math.sin(a1 + off) * A, d1: Math.cos(a1), d2: Math.cos(a1 + off) }
        })
        .filter((r) => r.s <= reach)
      const node = (x: number, y: number, d: number, col: string): void => ball(c, x, y, Math.max(1, u * (0.55 + 0.45 * (d + 1) * 0.5)), shade(col, -0.1 * (1 - d)))
      c.lineCap = 'round'
      back.forEach(drawSeg)
      for (const r of rungs) {
        if (r.d1 < 0) node(r.x, r.y1, r.d1, acc)
        if (r.d2 < 0) node(r.x, r.y2, r.d2, VIOLET)
      }
      rungs.sort((p, q) => p.d1 + p.d2 - (q.d1 + q.d2))
      for (const r of rungs) {
        const pb = PAIR[r.b]
        const f = ((r.d1 + r.d2) / 2 + 1) / 2
        const lwR = Math.max(1, u * (0.55 + 0.5 * f))
        const al = 0.35 + 0.65 * f
        const mid = (r.y1 + r.y2) / 2
        const gap = (r.y2 - r.y1) * 0.12
        if (r.i === cursor) glow(c, r.x, mid, Math.abs(r.y2 - r.y1) * 0.6 + u * 3, '#FFFFFF', 0.22)
        line(c, r.x, r.y1, r.x, mid - gap, rgba(BC[r.b], al), lwR)
        line(c, r.x, r.y2, r.x, mid + gap, rgba(BC[pb], al), lwR)
        const nh = r.b === 'G' || r.b === 'C' ? 3 : 2
        for (let h = 0; h < nh; h++) dot(c, r.x, mid - gap + ((h + 1) / (nh + 1)) * gap * 2, Math.max(0.6, u * 0.17), rgba('#FFFFFF', al * 0.85))
      }
      front.forEach(drawSeg)
      for (const r of rungs) {
        if (r.d1 >= 0) node(r.x, r.y1, r.d1, acc)
        if (r.d2 >= 0) node(r.x, r.y2, r.d2, VIOLET)
      }
      c.lineCap = 'butt'
      // 序列条
      const ks = m.k(1.1, 1)
      if (ks <= 0) return
      const sw = len / N
      const fs = Math.min(sw * 0.6, u * 2.8)
      const sy = cy + A + u * 8.5
      fillRR(c, x0 - u * 4.5, sy - fs * 1.15, len + u * 9, fs * 4, u * 1.2, `rgba(8,14,28,${0.55 * ks})`)
      const lab = { size: fs * 0.75, weight: 700, fam: 'num' as const, color: MUTED, a: ks }
      text(c, '5′', x0 - u * 1.2, sy, { ...lab, align: 'right' })
      text(c, '3′', x0 + len + u * 1.2, sy, { ...lab, align: 'left' })
      text(c, '3′', x0 - u * 1.2, sy + fs * 1.7, { ...lab, align: 'right' })
      text(c, '5′', x0 + len + u * 1.2, sy + fs * 1.7, { ...lab, align: 'left' })
      for (let i = 0; i < N; i++) {
        const a = clamp(ks * N * 1.3 - i)
        if (a <= 0) continue
        const x = x0 + (i + 0.5) * sw
        text(c, seq[i], x, sy, { size: fs, weight: 800, fam: 'mono', color: BC[seq[i]], a })
        text(c, PAIR[seq[i]], x, sy + fs * 1.7, { size: fs, weight: 800, fam: 'mono', color: BC[PAIR[seq[i]]], a })
        line(c, x, sy + fs * 0.62, x, sy + fs * 1.08, rgba('#FFFFFF', 0.3 * a), 1)
      }
      strokeRR(c, x0 + cursor * sw + sw * 0.08, sy - fs * 0.85, sw * 0.84, fs * 3.4, u * 0.6, rgba(acc, 0.9 * ks), Math.max(1, u * 0.25))
      // 图例
      const ly = sy + fs * 1.7 + u * 5
      const kl = m.k(1.6, 0.5)
      if (kl <= 0) return
      const legend = (x: number, b1: string, b2: string, bond: string): void => {
        fillRR(c, x, ly - u * 1.1, u * 2.2, u * 2.2, u * 0.4, BC[b1])
        fillRR(c, x + u * 2.6, ly - u * 1.1, u * 2.2, u * 2.2, u * 0.4, BC[b2])
        text(c, `${b1}–${b2}  ${bond}`, x + u * 5.8, ly, { size: u * 2, weight: 700, color: '#FFFFFF', align: 'left', a: kl, shadow: HALO, blur: u })
      }
      const half = m.P ? z.W * 0.25 : u * 22
      legend(z.cx - half - u * 9, 'A', 'T', '2 个氢键')
      legend(z.cx + half - u * 9, 'G', 'C', '3 个氢键')
    }
  }),

  motion({
    id: 'sci-element',
    name: '元素周期表',
    cat: 'science',
    sec: 6.5,
    build: 2.6,
    note: '完整的 118 格元素周期表按元素类别上色，从你选的元素那一格向外波纹式铺开；那一格亮起、所在周期和族的行列打上光带，然后放大成一张大号元素卡飞出来（原子序数、相对原子质量滚动、符号、名称、类别、第几周期第几族、电子排布式），旁边一句介绍',
    params: [P.num('z', '原子序数', 79, 1, 103, 1), P.text('text', '一句介绍', '延展性最好的金属：1 克金能拉成约 3 公里长的细丝'), P.accent(AMBER)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', AMBER)
      const el = elem(clamp(Math.round(m.n('z', 79)), 1, 103))
      const [catName, catCol] = ECAT[el.cat]
      const ka = m.k(0, 0.3)
      if (ka <= 0) return
      m.alpha(ka)
      const TW = m.P ? z.W : m.w * 0.5
      const cell = TW / 18
      const TH = cell * 9.6
      const tx = m.P ? z.L : m.w * 0.44
      const ty = m.P ? m.h * 0.375 : (m.h - TH) / 2
      const cellXY = (col: number, row: number): [number, number] => [tx + (col - 1) * cell, ty + (row >= 9 ? row - 2 + 0.6 : row - 1) * cell]
      const [gc, gr] = ptPos(el.z)
      const [tcx, tcy] = cellXY(gc, gr)
      // 表格底板（亮画面上格子也看得清）
      const kp = m.k(0.05, 0.4)
      m.alpha(ka * kp)
      glass(c, tx - u * 1.6, ty - u * 1.6, TW + u * 3.2, TH + u * 3.2, u * 1.4, { tint: NAVY, a: 0.7 })
      m.alpha(ka)
      // 行列光带
      const kg = m.k(1.0, 0.5)
      if (kg > 0) {
        if (gr <= 7) {
          fillRR(c, tx, tcy, TW, cell, cell * 0.2, rgba(acc, 0.1 * kg))
          // 这一族从哪一行开始有元素：1、18 族从第 1 行，2、13–17 族从第 2 行，过渡金属从第 4 行
          const topRow = gc === 1 || gc === 18 ? 1 : gc === 2 || gc >= 13 ? 2 : 4
          const [, yTop] = cellXY(gc, topRow)
          fillRR(c, tcx, yTop, cell, (8 - topRow) * cell, cell * 0.2, rgba(acc, 0.1 * kg))
        } else fillRR(c, tx + cell * 2, tcy, cell * 15, cell, cell * 0.2, rgba(acc, 0.12 * kg))
      }
      // 118 格
      for (let zz = 1; zz <= 118; zz++) {
        if (zz === el.z) continue
        const [col, row] = ptPos(zz)
        const [x, y] = cellXY(col, row)
        const d = Math.hypot(x - tcx, y - tcy) / (cell * 18)
        const kc = m.k(0.15 + d * 0.9, 0.35, E.outBack)
        if (kc <= 0) continue
        const cc = ECAT[ecat(zz)][1]
        const s = cell * 0.88 * Math.min(1.1, kc)
        fillRR(c, x + (cell - s) / 2, y + (cell - s) / 2, s, s, s * 0.16, rgba(cc, 0.2))
        strokeRR(c, x + (cell - s) / 2, y + (cell - s) / 2, s, s, s * 0.16, rgba(cc, 0.42), 1)
        if (cell > u * 2.2) text(c, SYM[zz - 1], x + cell / 2, y + cell * 0.53, { size: cell * 0.36, weight: 700, color: 'rgba(255,255,255,0.72)', a: clamp(kc) })
      }
      // 镧系 / 锕系占位格
      for (const row of [6, 7]) {
        const [x, y] = cellXY(3, row)
        const kc = m.k(0.15 + (Math.hypot(x - tcx, y - tcy) / (cell * 18)) * 0.9, 0.35)
        if (kc <= 0) continue
        const s = cell * 0.88
        strokeRR(c, x + (cell - s) / 2, y + (cell - s) / 2, s, s, s * 0.16, rgba(row === 6 ? ECAT.lanthanide[1] : ECAT.actinide[1], 0.6 * kc), 1)
        text(c, row === 6 ? '*' : '**', x + cell / 2, y + cell * 0.56, { size: cell * 0.42, weight: 800, color: 'rgba(255,255,255,0.6)', a: kc })
      }
      // 目标格
      const kt = m.k(0.9, 0.4, E.outBack)
      if (kt > 0) {
        const s = cell * 0.96 * (1 + 0.25 * kt)
        const x = tcx + cell / 2
        const y = tcy + cell / 2
        glow(c, x, y, cell * 2.2, catCol, 0.45 * clamp(kt))
        fillRR(c, x - s / 2, y - s / 2, s, s, s * 0.16, catCol)
        strokeRR(c, x - s / 2, y - s / 2, s, s, s * 0.16, '#FFFFFF', Math.max(1, u * 0.25))
        text(c, el.sym, x, y + s * 0.04, { size: s * 0.42, weight: 900, color: '#111827' })
        ripples(c, x, y, m.t, 1.6, cell * 1.6, catCol, Math.max(1, u * 0.2), 2)
      }
      // 大元素卡：从目标格放大飞出来
      const ts = m.P ? u * 26 : Math.min(u * 26, m.h * 0.3)
      const bx = m.P ? z.L : z.L
      const blockH = ts + u * 10
      const by = m.P ? z.top : (m.h - blockH) / 2
      const kf = m.k(1.1, 0.7, E.io3)
      if (kf <= 0) return
      // 信息卡底板先铺，飞过来的元素卡压在上面
      const ki = m.k(1.5, 0.5)
      const capW = m.P ? z.W : tx - bx - u * 6
      if (ki > 0) {
        m.alpha(ka * ki)
        panel(c, bx - u * 2, by - u * 2, capW + u * 4, ts + u * 13.5, acc, u)
        m.alpha(ka)
      }
      const fx0 = lerp(tcx, bx, kf)
      const fy0 = lerp(tcy, by, kf)
      const fs0 = lerp(cell, ts, kf)
      const km = m.k(1.6, 0.9)
      elemTile(c, el, fx0, fy0, fs0, kf < 1 ? el.massStr : countUp(el.massStr, E.out3(km)))
      // 信息
      if (ki <= 0) return
      m.alpha(ka * ki)
      const ix = bx + ts + u * 3.5
      const iw = m.P ? z.R - ix : tx - ix - u * 6
      text(c, el.name, ix, by + u * 4.2, { size: u * 5.4, weight: 900, color: '#FFFFFF', align: 'left', shadow: HALO, blur: u })
      pill(c, catName, ix, by + u * 10.4, { size: u * 1.8, bg: rgba(catCol, 0.2), color: catCol, weight: 800, align: 'left', stroke: rgba(catCol, 0.6) })
      const grp = el.cat === 'lanthanide' ? '镧系' : el.cat === 'actinide' ? '锕系' : `第 ${el.group} 族`
      text(c, `第 ${el.period} 周期 · ${grp}`, ix, by + u * 15.2, { size: u * 2.3, weight: 700, color: '#FFFFFF', align: 'left', shadow: HALO, blur: u, maxW: iw })
      fx(c, el.conf, ix, by + u * 19.6, { size: u * 2.3, weight: 700, fam: 'num', color: acc, align: 'left', maxW: iw, shadow: HALO, blur: u })
      para(c, m.s('text'), bx, by + ts + u * 4.2, { size: u * 2.3, weight: 600, color: 'rgba(226,232,240,0.85)', align: 'left', maxW: capW, lines: 2, lh: 1.45 })
    }
  }),

  motion({
    id: 'sci-microscope',
    name: '显微镜视野',
    cat: 'science',
    sec: 7,
    build: 2.2,
    note: '目镜里看到的圆形视野：一开始一片糊，像拧调焦旋钮一样慢慢清晰；视野里有指针、十字分划，比例尺按物镜倍数（视场数 18 mm）算出来，载玻片还在微微漂移。可以放自己的显微照片；不放就画标本：洋葱鳞片叶表皮（细胞壁、细胞核、核仁）或者血涂片（红细胞、白细胞、血小板），换物镜倍数细胞大小跟着变',
    params: [
      P.image('img', '显微照片（不选就画标本）'),
      P.pick('spec', '标本', 'onion', [
        ['onion', '洋葱表皮细胞'],
        ['blood', '血涂片']
      ]),
      P.pick('obj', '物镜', 'auto', [
        ['auto', '自动'],
        ['4', '4×'],
        ['10', '10×'],
        ['40', '40×'],
        ['100', '100× 油镜']
      ]),
      P.text('text', '标本名（留空自动）', ''),
      P.accent(MINT)
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', MINT)
      const blood = m.s('spec') === 'blood'
      const objS = Number(m.s('obj'))
      const obj = Math.max(blood ? 40 : 4, objS > 0 ? objS : blood ? 100 : 40)
      const img = m.s('img').trim()
      const R = m.P ? z.W * 0.44 : Math.min(m.h * 0.38, u * 38)
      const cx = m.P ? z.cx : m.w * 0.4
      const cy = m.P ? m.h * 0.38 : m.h * 0.5
      const fov = 18000 / obj
      const ppu = (2 * R) / fov
      const ka = m.k(0, 0.4)
      if (ka <= 0) return
      m.alpha(ka)
      // 载玻片漂移（μm）
      const vx = Math.sin(m.t * 0.23) * fov * 0.05 + m.t * fov * 0.012
      const vy = Math.cos(m.t * 0.19) * fov * 0.035
      const scene = (g: C, ox: number, oy: number, sc: number): void => {
        const k = ppu * sc
        const rr0 = R * sc
        g.fillStyle = radial(g, ox, oy, 0, rr0, blood ? ['#FBEFEF', '#F4DADA', '#E8C4C4'] : ['#F7F0D2', '#EDE0B0', '#DCC88E'])
        g.fillRect(ox - rr0, oy - rr0, rr0 * 2, rr0 * 2)
        if (img) {
          photoCircle(g, img, ox, oy, rr0)
          return
        }
        const half = fov / 2 + 20
        if (!blood) {
          // 洋葱表皮：一排排长条细胞错缝排列，端壁是斜的、和邻居共用同一道壁
          const Lc = 250
          const Wc = 72
          const r0 = Math.floor((vy - half) / Wc) - 1
          const r1 = Math.ceil((vy + half) / Wc) + 1
          const slant = (q: number, r: number): number => (hash(q * 7 + r * 131, 5) - 0.5) * Wc * 0.55
          g.lineJoin = 'round'
          const cells: Array<{ pts: number[]; h1: number; h2: number }> = []
          for (let r = r0; r <= r1; r++) {
            const shift = r * Lc * 0.47 + (hash(r, 3) - 0.5) * Lc * 0.3
            const c0 = Math.floor((vx - half - shift) / Lc) - 1
            const c1 = Math.ceil((vx + half - shift) / Lc) + 1
            const y = oy + (r * Wc - vy) * k
            const hh = Wc * k
            for (let q = c0; q <= c1; q++) {
              const xl = ox + (q * Lc + shift - vx) * k
              const xr = xl + Lc * k
              if (Math.hypot((xl + xr) / 2 - ox, y + hh / 2 - oy) > rr0 + Lc * k) continue
              const sL = slant(q, r) * k
              const sR = slant(q + 1, r) * k
              cells.push({ pts: [xl + sL, y, xr + sR, y, xr - sR, y + hh, xl - sL, y + hh], h1: hash(q * 31 + r * 7, 11), h2: hash(q * 17 + r * 13, 12) })
            }
          }
          const path = (p: number[]): void => {
            g.beginPath()
            g.moveTo(p[0], p[1])
            g.lineTo(p[2], p[3])
            g.lineTo(p[4], p[5])
            g.lineTo(p[6], p[7])
            g.closePath()
          }
          for (const cl of cells) {
            path(cl.pts)
            g.fillStyle = `rgba(${226 + Math.round(cl.h2 * 14)},${200 + Math.round(cl.h1 * 18)},${130 + Math.round(cl.h2 * 30)},0.5)`
            g.fill()
            // 细胞质里的小颗粒
            const [x0, y0, x1] = cl.pts
            const hh = cl.pts[5] - y0
            for (let q = 0; q < 4; q++) dot(g, lerp(x0, x1, hash(q, cl.h1 * 97)), y0 + hh * (0.2 + 0.6 * hash(q, cl.h2 * 89)), Math.max(0.5, 1.6 * k), 'rgba(150,110,60,0.22)')
          }
          for (const cl of cells) {
            path(cl.pts)
            g.strokeStyle = 'rgba(108,74,34,0.62)'
            g.lineWidth = Math.max(1, 2.4 * k)
            g.stroke()
            g.strokeStyle = 'rgba(255,248,222,0.32)'
            g.lineWidth = Math.max(0.6, 0.8 * k)
            g.stroke()
          }
          for (const cl of cells) {
            if (cl.h2 > 0.86) continue
            // 细胞核 + 核仁（少数细胞的核不在焦平面上，看不到）
            const [x0, y0, x1] = cl.pts
            const hh = cl.pts[5] - y0
            const nx = lerp(x0, x1, 0.18 + cl.h1 * 0.64)
            const ny = y0 + hh * (0.32 + cl.h2 * 0.4)
            const nr = 10.5 * k
            g.fillStyle = 'rgba(122,82,38,0.78)'
            g.beginPath()
            g.ellipse(nx, ny, nr * 1.25, nr, cl.h1 * 0.6, 0, TAU)
            g.fill()
            dot(g, nx + nr * 0.3, ny - nr * 0.2, nr * 0.32, 'rgba(70,44,18,0.85)')
            dot(g, nx - nr * 0.45, ny - nr * 0.35, nr * 0.22, 'rgba(255,240,200,0.35)')
          }
        } else {
          const gsz = 10.5
          const i0 = Math.floor((vx - half) / gsz) - 1
          const i1 = Math.ceil((vx + half) / gsz) + 1
          const j0 = Math.floor((vy - half) / gsz) - 1
          const j1 = Math.ceil((vy + half) / gsz) + 1
          for (let j = j0; j <= j1; j++) {
            for (let i = i0; i <= i1; i++) {
              const h = hash(i * 57 + j * 131, 21)
              const x = ox + (i * gsz + hash(i, j + 3) * gsz * 0.7 - vx) * k
              const y = oy + (j * gsz + hash(j, i + 5) * gsz * 0.7 - vy) * k
              if (Math.hypot(x - ox, y - oy) > rr0 + 8 * k) continue
              if (h < 0.018) {
                // 白细胞：淡胞质 + 分叶核
                const wr = 6.5 * k
                dot(g, x, y, wr, 'rgba(236,224,240,0.95)')
                g.strokeStyle = 'rgba(150,110,170,0.5)'
                g.lineWidth = Math.max(1, 0.6 * k)
                circle(g, x, y, wr)
                g.stroke()
                for (let q = 0; q < 3; q++) dot(g, x + Math.cos(q * 2.1 + h * 40) * wr * 0.38, y + Math.sin(q * 2.1 + h * 40) * wr * 0.38, wr * 0.36, 'rgba(98,52,140,0.85)')
              } else if (h < 0.1) {
                dot(g, x, y, 1.1 * k, 'rgba(120,70,160,0.75)')
              } else if (h < 0.82) {
                const rr = 3.8 * k * (0.92 + hash(i, j) * 0.16)
                dot(g, x, y, rr, 'rgba(206,92,98,0.88)')
                dot(g, x, y, rr * 0.48, 'rgba(240,170,170,0.75)')
              }
            }
          }
        }
      }
      // 先糊后清：低分辨率离屏版放大当「没对焦」，再叠清晰版
      const kf = m.k(0.4, 1.5, E.io2)
      c.save()
      circle(c, cx, cy, R)
      c.clip()
      if (kf < 1) {
        const f = 1 / 9
        const L = layer('sci-microscope', R * 2 * f + 2, R * 2 * f + 2)
        if (L) {
          scene(L, R * f + 1, R * f + 1, f)
          c.imageSmoothingEnabled = true
          c.drawImage(L.canvas, cx - R - 1 / f, cy - R - 1 / f, R * 2 + 2 / f, R * 2 + 2 / f)
        }
      }
      if (kf > 0) {
        const prev = c.globalAlpha
        c.globalAlpha = prev * kf * kf
        scene(c, cx, cy, 1)
        c.globalAlpha = prev
      }
      // 视野边缘暗角
      c.fillStyle = radial(c, cx, cy, R * 0.62, R, ['rgba(0,0,0,0)', 'rgba(20,14,8,0.18)', 'rgba(10,6,4,0.62)'])
      c.fillRect(cx - R, cy - R, R * 2, R * 2)
      // 十字分划 + 指针
      const kr = m.k(1.4, 0.6)
      if (kr > 0) {
        const lc = `rgba(20,24,30,${0.5 * kr})`
        line(c, cx - R, cy, cx + R, cy, lc, 1)
        line(c, cx, cy - R, cx, cy + R, lc, 1)
        for (let i = -10; i <= 10; i++) {
          const x = cx + (i / 10) * R * 0.5
          line(c, x, cy - (i % 5 ? u * 0.5 : u * 1.1), x, cy + (i % 5 ? u * 0.5 : u * 1.1), lc, 1)
        }
        c.fillStyle = `rgba(16,16,18,${0.9 * kr})`
        c.beginPath()
        c.moveTo(cx + R * 1.02, cy - R * 0.02)
        c.lineTo(cx + R * 0.12, cy - R * 0.005)
        c.lineTo(cx + R * 1.02, cy + R * 0.02)
        c.closePath()
        c.fill()
      }
      // 比例尺
      const nice = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000]
      const target = fov * 0.22
      const bar = nice.reduce((p, q) => (Math.abs(q - target) < Math.abs(p - target) ? q : p), 1)
      const bw = bar * ppu
      const kb = m.k(1.6, 0.5)
      if (kb > 0) {
        const bx = cx + R * 0.32 - bw / 2
        const byy = cy + R * 0.68
        fillRR(c, bx - u * 1.2, byy - u * 3.4, bw + u * 2.4, u * 5, u * 0.6, `rgba(10,14,20,${0.55 * kb})`)
        fillRR(c, bx, byy, bw * E.out3(kb), Math.max(2, u * 0.5), 1, '#FFFFFF')
        text(c, bar >= 1000 ? `${bar / 1000} mm` : `${bar} μm`, bx + bw / 2, byy - u * 1.5, { size: u * 1.9, weight: 800, fam: 'num', color: '#FFFFFF', a: kb })
      }
      c.restore()
      // 目镜筒
      c.strokeStyle = lin(c, cx - R, cy - R, cx + R, cy + R, ['#3F4652', '#11151C', '#2A303A'])
      c.lineWidth = u * 2.6
      circle(c, cx, cy, R + u * 1.3)
      c.stroke()
      c.strokeStyle = rgba(acc, 0.5)
      c.lineWidth = Math.max(1, u * 0.2)
      circle(c, cx, cy, R + u * 2.8)
      c.stroke()
      // 读数
      const kt = m.k(1.2, 0.6)
      if (kt <= 0) return
      m.alpha(ka * kt)
      const name = m.s('text').trim() || (blood ? '人血涂片（瑞氏染色）' : '洋葱鳞片叶内表皮（碘液染色）')
      const mag = `${10 * obj}×`
      const detail = `目镜 10× · 物镜 ${obj}×${obj === 100 ? ' 油镜' : ''}`
      if (m.P) {
        const pw = z.W * 0.84
        const py = cy + R + u * 4.5
        panel(c, z.cx - pw / 2, py, pw, u * 15.5, acc, u)
        const y = py + u * 5
        const w0 = text(c, mag, z.cx, y, { size: u * 5.6, weight: 800, fam: 'num', color: '#FFFFFF' })
        line(c, z.cx - w0 / 2 - u * 6, y, z.cx - w0 / 2 - u * 2, y, rgba(acc, 0.7), Math.max(1, u * 0.25))
        line(c, z.cx + w0 / 2 + u * 2, y, z.cx + w0 / 2 + u * 6, y, rgba(acc, 0.7), Math.max(1, u * 0.25))
        text(c, detail, z.cx, y + u * 4.6, { size: u * 2.1, weight: 700, color: acc })
        text(c, name, z.cx, y + u * 8.4, { size: u * 2.3, weight: 700, color: '#FFFFFF', maxW: pw - u * 4 })
      } else {
        const x = cx + R + u * 7
        const pw = z.R - x
        const py = cy - u * 17
        panel(c, x, py, pw, u * 34, acc, u, true)
        const tx = x + u * 4
        const mw = pw - u * 8
        text(c, '放大倍数', tx, py + u * 6, { size: u * 2, weight: 700, color: acc, align: 'left', ls: u * 0.3 })
        text(c, mag, tx, py + u * 12.5, { size: u * 7.6, weight: 800, fam: 'num', color: '#FFFFFF', align: 'left', maxW: mw })
        text(c, detail, tx, py + u * 18.6, { size: u * 2.2, weight: 700, color: MUTED, align: 'left', maxW: mw })
        line(c, tx, py + u * 21.8, tx + mw, py + u * 21.8, rgba(acc, 0.45), Math.max(1, u * 0.2))
        para(c, name, tx, py + u * 25.6, { size: u * 2.5, weight: 800, color: '#FFFFFF', align: 'left', maxW: mw, lines: 2, lh: 1.4 })
      }
    }
  }),

  motion({
    id: 'sci-mitosis',
    name: '细胞分裂',
    cat: 'science',
    sec: 9,
    build: 7,
    note: '动物细胞有丝分裂全过程：间期细胞核里是松散的染色质 → 前期凝缩成 X 形染色体、核膜消失、中心体移向两极拉出纺锤体 → 中期着丝粒排在赤道板上 → 后期姐妹染色单体被拉向两极 → 末期核膜重现、细胞膜从中间缢裂成两个子细胞。下方阶段条同步走，每个阶段配教材里的表述',
    params: [P.text('text', '标题', '有丝分裂'), P.accent(MINT)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', MINT)
      const ka = m.k(0, 0.4)
      if (ka <= 0) return
      m.alpha(ka)
      const T = m.T
      const ST = [0, 1.2, 2.6, 3.9, 5.2, 6.6]
      const kPro = E.io2(seg(T, ST[1], ST[2]))
      const kMeta = E.io2(seg(T, ST[2] - 0.3, ST[2] + 0.7))
      const kAna = E.io2(seg(T, ST[3], ST[4] - 0.1))
      const kTelo = E.io2(seg(T, ST[4], ST[5]))
      const Rc = m.P ? z.W / 2.95 : Math.min(m.h * 0.3, (m.w * 0.58) / 2.9)
      const cx = m.P ? z.cx : m.w * 0.34
      const cy = m.P ? m.h * 0.39 : m.h * 0.45
      const kc = E.outBack(m.k(0, 0.6))
      // 细胞膜：两个圆的并集（先描边再用同一个渐变填充，内侧那段弧被盖住，缢裂处自然收口）
      const d = Rc * 0.55 * kTelo
      const rr = lerp(Rc, Rc * 0.78, kTelo) * kc
      const cells = d > 0.5 ? [cx - d, cx + d] : [cx]
      c.lineWidth = u * 2.8
      c.strokeStyle = rgba(acc, 0.12)
      for (const x of cells) {
        circle(c, x, cy, rr)
        c.stroke()
      }
      c.lineWidth = u * 1.2
      c.strokeStyle = rgba(acc, 0.9)
      for (const x of cells) {
        circle(c, x, cy, rr)
        c.stroke()
      }
      c.fillStyle = radial(c, cx, cy, Rc * 0.1, Rc * 1.7, ['#1C4558', '#12293A', '#0B1B28'])
      for (const x of cells) {
        circle(c, x, cy, rr)
        c.fill()
      }
      // 细胞器（线粒体）跟着分到两个子细胞里
      for (let i = 0; i < 16; i++) {
        const side = hash(i, 4) > 0.5 ? 1 : -1
        const a = hash(i, 5) * TAU + Math.sin(m.t * 0.4 + i) * 0.12
        const r = (0.5 + hash(i, 6) * 0.38) * rr
        const ox = cells.length > 1 ? cx + side * d : cx
        c.fillStyle = rgba(AMBER, 0.32)
        c.beginPath()
        c.ellipse(ox + Math.cos(a) * r, cy + Math.sin(a) * r, u * 1.3, u * 0.55, a + 1, 0, TAU)
        c.fill()
      }
      // 间期细胞核：核膜（前期断成虚线后消失）+ 核仁 + 染色质
      const Rn = Rc * 0.42
      const kNuc = 1 - kPro
      if (kNuc > 0.01) {
        c.fillStyle = rgba('#7C6FD8', 0.16 * kNuc)
        circle(c, cx, cy, Rn * kc)
        c.fill()
        c.save()
        if (kPro > 0.02) c.setLineDash([u * 2.2 * (1 - kPro) + 1, u * 2.6 * kPro + 1])
        c.strokeStyle = rgba('#C4B5FD', 0.85 * kNuc)
        c.lineWidth = Math.max(1, u * 0.5)
        circle(c, cx, cy, Rn * kc)
        c.stroke()
        c.restore()
        dot(c, cx + Rn * 0.32, cy - Rn * 0.28, Rn * 0.15 * kNuc, rgba('#C4B5FD', 0.8 * kNuc))
      }
      const kChr = clamp(1 - kPro * 1.6)
      if (kChr > 0) {
        for (let i = 0; i < 9; i++) {
          let x = cx + (hash(i, 8) - 0.5) * Rn * 1.1
          let y = cy + (hash(i, 9) - 0.5) * Rn * 1.1
          let a = hash(i, 10) * TAU
          const pts: Pt[] = [[x, y]]
          for (let q = 0; q < 7; q++) {
            a += (hash(i * 9 + q, 11) - 0.5) * 2.2 + Math.sin(m.t * 0.8 + i + q) * 0.15
            x += Math.cos(a) * Rn * 0.17
            y += Math.sin(a) * Rn * 0.17
            const dd = Math.hypot(x - cx, y - cy)
            if (dd > Rn * 0.85) {
              x = cx + ((x - cx) * Rn * 0.85) / dd
              y = cy + ((y - cy) * Rn * 0.85) / dd
            }
            pts.push([x, y])
          }
          polyline(c, smoothPts(pts, 4), 1, rgba(i % 2 ? CORAL : CYAN, 0.5 * kChr * kc), Math.max(1, u * 0.3), true)
        }
      }
      // 纺锤体：两极（中心体）+ 星射线 + 极丝 + 着丝粒上的纺锤丝
      const poleX = Rc * 0.8 + d * 0.35
      const c0: Pt = [cx - Rn * 0.3, cy - Rn - u * 2]
      const poles: Pt[] = [
        [lerp(c0[0] - u, cx - poleX, kPro), lerp(c0[1], cy, kPro)],
        [lerp(c0[0] + u, cx + poleX, kPro), lerp(c0[1], cy, kPro)]
      ]
      const kS = kPro * (1 - kTelo)
      if (kS > 0.01) {
        for (const b of [-0.55, -0.3, 0.3, 0.55]) {
          c.beginPath()
          c.moveTo(poles[0][0], poles[0][1])
          c.quadraticCurveTo(cx, cy + b * Rc * 1.15, poles[1][0], poles[1][1])
          c.strokeStyle = rgba('#E2E8F0', 0.2 * kS)
          c.lineWidth = 1
          c.stroke()
        }
      }
      // 染色体：2n = 4（两对同源染色体，一条来自父方、一条来自母方，用两种颜色）
      const Lc = Rc * 0.34
      const LEN = [1, 1, 0.62, 0.62]
      const COL = [CORAL, CYAN, CORAL, CYAN]
      const START: Array<[number, number, number]> = [
        [-0.36, -0.3, 0.6],
        [0.32, -0.14, -0.9],
        [-0.16, 0.36, 1.9],
        [0.34, 0.34, 0.3]
      ]
      const span = LEN.reduce((p, q) => p + q, 0) * Lc + Lc * 0.3 * 3
      let acc0 = cy - span / 2
      const META = LEN.map((l) => {
        const y = acc0 + (l * Lc) / 2
        acc0 += l * Lc + Lc * 0.3
        return y
      })
      const w = lerp(u * 0.4, u * 1.25, kPro) * (1 - kTelo * 0.5)
      const kVis = clamp(kPro * 3) * (1 - kTelo * 0.92)
      const chromatid = (x: number, y: number, len: number, bend: number, ang: number, col: string, wig: number): void => {
        const pts: Pt[] = []
        for (let q = 0; q <= 10; q++) {
          const t = q / 10 - 0.5
          const along = t * len
          const off = Math.abs(t) * 2 * bend + Math.sin(t * 18 + m.t * 2) * wig
          pts.push([x + Math.cos(ang) * off - Math.sin(ang) * along, y + Math.sin(ang) * off + Math.cos(ang) * along])
        }
        polyline(c, pts, 1, col, w, true)
        dot(c, x, y, w * 0.55, shade(col, -0.35))
      }
      if (kVis > 0.01) {
        const prev = c.globalAlpha
        c.globalAlpha = prev * kVis
        for (let i = 0; i < 4; i++) {
          const len = LEN[i] * Lc * lerp(1.7, 1, kPro)
          const wig = (1 - kPro) * Lc * 0.12
          const bend = lerp(0, len * 0.22, kPro)
          const [sx, sy, sa] = START[i]
          const X = lerp(cx + sx * Rn, cx, kMeta)
          const Y = lerp(cy + sy * Rn, META[i], kMeta)
          const ang = lerp(sa, 0, kMeta)
          for (const side of [-1, 1]) {
            // 后期：着丝粒领跑、两条臂拖在后面（V 形开口背对两极，整体朝极点收拢成扇形）
            const pl = poles[side < 0 ? 0 : 1]
            const tx = lerp(X + side * w * 0.38, cx + side * (poleX - Rc * 0.17), kAna)
            const ty = lerp(Y, cy + (Y - cy) * 0.78, kAna)
            const angAna = Math.atan2(ty - pl[1], tx - pl[0]) + (side > 0 ? -Math.PI : 0)
            const bnd = lerp(side * bend, -side * len * 0.48, kAna)
            if (kS > 0.01 && kMeta > 0.3) {
              c.beginPath()
              c.moveTo(pl[0], pl[1])
              c.quadraticCurveTo((pl[0] + tx) / 2, (pl[1] + ty) / 2 + (ty - cy) * 0.25, tx, ty)
              c.strokeStyle = rgba('#E2E8F0', 0.42 * kS * clamp((kMeta - 0.3) * 2))
              c.lineWidth = 1
              c.stroke()
            }
            chromatid(tx, ty, len * lerp(1, 0.8, kAna), bnd, lerp(ang, angAna, kAna), COL[i], wig)
          }
        }
        c.globalAlpha = prev
      }
      // 末期：两个新细胞核
      if (kTelo > 0.05) {
        const kn = E.outBack(seg(kTelo, 0.2, 1))
        for (const side of [-1, 1]) {
          const nx = cx + side * Rc * 0.6
          const nr = Rc * 0.27 * kn
          c.fillStyle = rgba('#7C6FD8', 0.2)
          circle(c, nx, cy, nr)
          c.fill()
          c.strokeStyle = rgba('#C4B5FD', 0.85)
          c.lineWidth = Math.max(1, u * 0.45)
          circle(c, nx, cy, nr)
          c.stroke()
          dot(c, nx + nr * 0.3, cy - nr * 0.25, nr * 0.18, 'rgba(196,181,253,0.85)')
        }
      }
      // 中心体（星射线）
      for (const [px, py] of poles) {
        const kp = (1 - kTelo) * clamp(kc)
        if (kp <= 0.01) continue
        for (let q = 0; q < 10; q++) {
          const a = (q / 10) * TAU + m.t * 0.3
          line(c, px + Math.cos(a) * u * 0.9, py + Math.sin(a) * u * 0.9, px + Math.cos(a) * u * 2.6, py + Math.sin(a) * u * 2.6, rgba('#FDE68A', 0.55 * kp), 1)
        }
        dot(c, px, py, u * 0.7, rgba('#FDE68A', kp))
      }
      // 阶段条 + 说明
      const STAGES: Array<[string, string]> = [
        ['间期', 'DNA 复制、有关蛋白质合成，为分裂做准备'],
        ['前期', '染色质缩成染色体，核膜、核仁消失，出现纺锤体'],
        ['中期', '着丝粒排列在赤道板上，染色体形态最清晰'],
        ['后期', '着丝粒分裂，姐妹染色单体分开、移向两极'],
        ['末期', '核膜、核仁重现，细胞膜内陷缢裂成两个子细胞']
      ]
      let cur = 0
      for (let i = 0; i < 5; i++) if (T >= ST[i]) cur = i
      const kt = m.k(0.3, 0.6)
      if (kt <= 0) return
      m.alpha(ka * kt)
      const tlx0 = m.P ? z.L + u * 3 : m.w * 0.08
      const tlx1 = m.P ? z.R - u * 3 : m.w * 0.6
      const tly = m.P ? cy + Rc + u * 8 : m.h * 0.88
      const prog = clamp(seg(T, 0, ST[5]))
      line(c, tlx0, tly, tlx1, tly, 'rgba(255,255,255,0.22)', Math.max(2, u * 0.45))
      line(c, tlx0, tly, lerp(tlx0, tlx1, prog), tly, acc, Math.max(2, u * 0.45))
      for (let i = 0; i < 5; i++) {
        const x = lerp(tlx0, tlx1, ST[i] / ST[5])
        const on = i <= cur
        dot(c, x, tly, u * (i === cur ? 1.5 : 1), on ? acc : '#334155')
        if (i === cur) ripples(c, x, tly, m.t, 1.4, u * 3.6, acc, Math.max(1, u * 0.2), 2)
        text(c, STAGES[i][0], x, tly + u * 3.8, { size: u * 2.1, weight: i === cur ? 900 : 600, color: i === cur ? '#FFFFFF' : MUTED, shadow: HALO, blur: u })
      }
      const ks = clamp((T - ST[cur]) / 0.35)
      if (m.P) {
        text(c, m.s('text'), z.cx, z.top + u * 1.5, { size: u * 5, weight: 900, color: '#FFFFFF', shadow: HALO, blur: u * 1.2, maxW: z.W })
        const y = tly + u * 10
        text(c, `${STAGES[cur][0]}`, z.cx, y, { size: u * 3.2, weight: 900, color: acc, shadow: HALO, blur: u, a: ks })
        text(c, STAGES[cur][1], z.cx, y + u * 4.4, { size: u * 2.3, weight: 600, color: '#FFFFFF', shadow: HALO, blur: u, maxW: z.W, a: ks })
      } else {
        const x = m.w * 0.67
        const pw = z.R - x
        panel(c, x - u * 3, m.h * 0.24, pw + u * 3, m.h * 0.42, acc, u)
        text(c, m.s('text'), x, m.h * 0.24 + u * 6, { size: u * 3.6, weight: 900, color: '#FFFFFF', align: 'left', maxW: pw - u * 3 })
        text(c, `0${cur + 1} / 05`, x, m.h * 0.24 + u * 12, { size: u * 2, weight: 800, fam: 'num', color: MUTED, align: 'left' })
        text(c, STAGES[cur][0], x, m.h * 0.24 + u * 18, { size: u * 5, weight: 900, color: acc, align: 'left', a: ks })
        para(c, STAGES[cur][1], x, m.h * 0.24 + u * 25, { size: u * 2.4, weight: 600, color: '#FFFFFF', align: 'left', maxW: pw - u * 4, lines: 3, lh: 1.45, a: ks })
      }
    }
  }),

  motion({
    id: 'sci-solar',
    name: '太阳系',
    cat: 'science',
    sec: 8,
    build: 2.4,
    note: '斜俯视的太阳系：太阳带日冕光芒，八大行星沿椭圆轨道按开普勒第三定律的快慢（周期越长转得越慢）绕行，转到太阳背后会被挡住；木星有条纹、土星有光环、地球带蓝色大气。选一颗行星，它的轨道亮起来、旁边弹出资料卡（距日距离、公转周期、自转、直径）。距离和大小为了看得清没按真实比例，画面上有注明',
    params: [
      P.pick('focus', '重点行星', 'earth', [
        ['mercury', '水星'],
        ['venus', '金星'],
        ['earth', '地球'],
        ['mars', '火星'],
        ['jupiter', '木星'],
        ['saturn', '土星'],
        ['uranus', '天王星'],
        ['neptune', '海王星']
      ]),
      P.text('text', '一句说明（留空用默认）', ''),
      P.accent(CYAN)
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', CYAN)
      const PL = [
        { id: 'mercury', n: '水星', a: 0.39, p: 88, rot: '58.6 天', d: 4879, col: '#A8A29E', r: 0.38, note: '离太阳最近，昼夜温差超过 600 °C' },
        { id: 'venus', n: '金星', a: 0.72, p: 225, rot: '243 天（逆向）', d: 12104, col: '#E7C27A', r: 0.95, note: '浓厚的二氧化碳大气，是最热的行星' },
        { id: 'earth', n: '地球', a: 1, p: 365, rot: '23 时 56 分', d: 12742, col: '#3B82F6', r: 1, note: '目前已知唯一存在生命的星球' },
        { id: 'mars', n: '火星', a: 1.52, p: 687, rot: '24 时 37 分', d: 6779, col: '#E0703C', r: 0.53, note: '表面的氧化铁让它看起来是红色的' },
        { id: 'jupiter', n: '木星', a: 5.2, p: 4333, rot: '9 时 56 分', d: 139820, col: '#D9A877', r: 11.2, note: '太阳系最大的行星，大红斑是一场巨型风暴' },
        { id: 'saturn', n: '土星', a: 9.58, p: 10759, rot: '10 时 33 分', d: 116460, col: '#E8CF8F', r: 9.45, note: '平均密度比水还小，光环主要由冰块组成' },
        { id: 'uranus', n: '天王星', a: 19.2, p: 30687, rot: '17 时 14 分（逆向）', d: 50724, col: '#8FD8E6', r: 4, note: '自转轴几乎「躺」在轨道面上' },
        { id: 'neptune', n: '海王星', a: 30.05, p: 60190, rot: '16 时 6 分', d: 49244, col: '#5B7CF0', r: 3.88, note: '离太阳最远的行星，风速可达 2000 km/h' }
      ]
      const fi = Math.max(0, PL.findIndex((p) => p.id === m.s('focus')))
      const ka = m.k(0, 0.4)
      if (ka <= 0) return
      m.alpha(ka)
      const cx = m.P ? z.cx : m.w * 0.37
      const cy = m.P ? m.h * 0.35 : m.h * 0.5
      const Rmax = m.P ? z.W * 0.48 : Math.min(m.w * 0.31, u * 62)
      const sq = 0.36
      const sunR = u * 4.6
      const orbR = (i: number): number => lerp(sunR + u * 4, Rmax, i / 7)
      const ang = (i: number): number => hash(i, 77) * TAU + m.t * (TAU / 16) * Math.sqrt(365 / PL[i].p)
      const pos = (i: number): Pt => [cx + Math.cos(ang(i)) * orbR(i), cy + Math.sin(ang(i)) * orbR(i) * sq]
      const prad = (i: number): number => u * 1.35 * (0.45 + Math.sqrt(PL[i].r / 11.2) * 1.1)
      // 压暗的椭圆底（亮画面上轨道看得清）
      c.save()
      c.translate(cx, cy)
      c.scale(1, sq * 1.5)
      c.fillStyle = radial(c, 0, 0, 0, Rmax * 1.15, ['rgba(6,12,26,0.55)', 'rgba(6,12,26,0.35)', 'rgba(6,12,26,0)'])
      c.fillRect(-Rmax * 1.2, -Rmax * 1.2, Rmax * 2.4, Rmax * 2.4)
      c.restore()
      // 轨道
      for (let i = 0; i < 8; i++) {
        const k = m.k(0.2 + i * 0.07, 0.7, E.io2)
        if (k <= 0) continue
        c.save()
        c.translate(cx, cy)
        c.scale(1, sq)
        c.beginPath()
        c.arc(0, 0, orbR(i), -Math.PI / 2, -Math.PI / 2 + TAU * k)
        c.restore()
        c.strokeStyle = i === fi ? rgba(acc, 0.9) : 'rgba(226,232,240,0.26)'
        c.lineWidth = i === fi ? Math.max(1.5, u * 0.3) : 1
        c.stroke()
      }
      const planet = (i: number): void => {
        const kp = m.k(0.5 + i * 0.08, 0.5, E.outBack)
        if (kp <= 0) return
        const [x, y] = pos(i)
        const r = prad(i) * kp
        const p = PL[i]
        if (p.id === 'saturn') {
          c.save()
          c.translate(x, y)
          c.rotate(-0.35)
          c.scale(1, 0.32)
          c.strokeStyle = 'rgba(232,207,143,0.75)'
          c.lineWidth = r * 0.9
          c.beginPath()
          c.arc(0, 0, r * 1.75, Math.PI, TAU)
          c.restore()
          c.stroke()
        }
        if (p.id === 'earth') glow(c, x, y, r * 2.2, '#60A5FA', 0.45)
        ball(c, x, y, r, p.col)
        if (p.id === 'jupiter') {
          c.save()
          circle(c, x, y, r)
          c.clip()
          for (const [yy, a] of [[-0.35, 0.3], [0.05, 0.4], [0.42, 0.25]]) fillRR(c, x - r, y + yy * r, r * 2, r * 0.2, 0, `rgba(140,86,48,${a})`)
          dot(c, x + r * 0.3, y + r * 0.22, r * 0.16, 'rgba(178,68,40,0.75)')
          c.restore()
        }
        if (p.id === 'saturn') {
          c.save()
          c.translate(x, y)
          c.rotate(-0.35)
          c.scale(1, 0.32)
          c.strokeStyle = 'rgba(232,207,143,0.85)'
          c.lineWidth = r * 0.9
          c.beginPath()
          c.arc(0, 0, r * 1.75, 0, Math.PI)
          c.restore()
          c.stroke()
        }
        if (i === fi) {
          ring(c, x, y, r + u * 1.6, 1, Math.max(1, u * 0.25), rgba(acc, 0.9))
          ripples(c, x, y, m.t, 1.6, r + u * 5, acc, Math.max(1, u * 0.2), 2)
        } else text(c, p.n, x, y - r - u * 1.8, { size: u * 1.6, weight: 700, color: 'rgba(226,232,240,0.7)', shadow: HALO, blur: u * 0.6, a: clamp(kp) })
      }
      // 远侧（太阳背后）先画，近侧后画
      const order = PL.map((_, i) => i).sort((a, b) => pos(a)[1] - pos(b)[1])
      order.filter((i) => pos(i)[1] < cy).forEach(planet)
      const ks = E.outBack(m.k(0, 0.6))
      glow(c, cx, cy, sunR * 6 * ks, '#FDBA74', 0.3)
      glow(c, cx, cy, sunR * 2.4 * ks, '#FDE68A', 0.5)
      // 日冕流光：细长的渐隐光束，慢慢转
      c.save()
      c.globalCompositeOperation = 'lighter'
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU + m.t * 0.04 + hash(i, 3) * 0.3
        const L = sunR * (1.7 + hash(i, 4) * 1.3 + Math.sin(m.t * 1.3 + i) * 0.15) * ks
        const wa = 0.07 + hash(i, 5) * 0.06
        c.fillStyle = lin(c, cx, cy, cx + Math.cos(a) * L, cy + Math.sin(a) * L, ['rgba(253,230,138,0.4)', 'rgba(253,230,138,0)'])
        c.beginPath()
        c.moveTo(cx + Math.cos(a - wa) * sunR * 0.9, cy + Math.sin(a - wa) * sunR * 0.9)
        c.lineTo(cx + Math.cos(a) * L, cy + Math.sin(a) * L)
        c.lineTo(cx + Math.cos(a + wa) * sunR * 0.9, cy + Math.sin(a + wa) * sunR * 0.9)
        c.closePath()
        c.fill()
      }
      c.restore()
      c.fillStyle = radial(c, cx - sunR * 0.25, cy - sunR * 0.25, 0, sunR * 1.1 * ks, ['#FFFBEB', '#FDE047', '#FB923C', '#EA580C'])
      circle(c, cx, cy, sunR * ks)
      c.fill()
      order.filter((i) => pos(i)[1] >= cy).forEach(planet)
      // 资料卡
      const kc = m.k(1.4, 0.6)
      if (kc <= 0) return
      const p = PL[fi]
      const per = p.p < 1000 ? `${p.p} 天` : `${(p.p / 365.25).toFixed(1)} 年`
      const rows: Array<[string, string]> = [
        ['距日距离', `${p.a.toFixed(2)} AU（${(p.a * 1.496).toFixed(2)} 亿 km）`],
        ['公转周期', per],
        ['自转周期', p.rot],
        ['直径', `${fmtNum(p.d, { sep: true })} km`]
      ]
      const note = m.s('text').trim() || p.note
      const cw = m.P ? z.W : z.R - m.w * 0.69
      const chh = m.P ? u * 27 : u * 40
      const x = m.P ? z.L : m.w * 0.69
      const y = m.P ? cy + Rmax * sq + u * 9 : (m.h - chh) / 2
      m.alpha(ka * kc)
      panel(c, x, y + (1 - E.out3(kc)) * u * 4, cw, chh, acc, u, true)
      const yy = y + (1 - E.out3(kc)) * u * 4
      ball(c, x + u * 6.5, yy + u * 6.5, u * 3, p.col)
      text(c, p.n, x + u * 11.5, yy + u * 6.5, { size: u * 4, weight: 900, color: '#FFFFFF', align: 'left' })
      if (m.P) {
        rows.forEach(([k, v], i) => {
          const rx = x + u * 4 + (i % 2) * (cw / 2)
          const ry = yy + u * 13.5 + Math.floor(i / 2) * u * 5.4
          text(c, k, rx, ry - u * 1.3, { size: u * 1.7, weight: 600, color: MUTED, align: 'left' })
          text(c, v, rx, ry + u * 1.4, { size: u * 2.2, weight: 800, fam: 'num', color: '#FFFFFF', align: 'left', maxW: cw / 2 - u * 5 })
        })
        text(c, note, x + u * 4, yy + chh - u * 3, { size: u * 1.9, weight: 600, color: rgba(acc, 0.95), align: 'left', maxW: cw - u * 8 })
      } else {
        rows.forEach(([k, v], i) => {
          const ry = yy + u * 13.5 + i * u * 5.2
          text(c, k, x + u * 4, ry, { size: u * 1.9, weight: 600, color: MUTED, align: 'left' })
          text(c, v, x + cw - u * 4, ry, { size: u * 2.1, weight: 800, fam: 'num', color: '#FFFFFF', align: 'right', maxW: cw - u * 16 })
          if (i < 3) line(c, x + u * 4, ry + u * 2.6, x + cw - u * 4, ry + u * 2.6, 'rgba(255,255,255,0.08)', 1)
        })
        para(c, note, x + u * 4, yy + u * 35, { size: u * 1.9, weight: 600, color: rgba(acc, 0.95), align: 'left', maxW: cw - u * 8, lines: 2, lh: 1.4 })
      }
      text(c, '* 距离与大小未按真实比例', m.P ? z.cx : cx, m.P ? cy - Rmax * sq - u * 5 : m.h * 0.9, { size: u * 1.6, weight: 600, color: 'rgba(226,232,240,0.55)', shadow: HALO, blur: u * 0.6 })
    }
  }),

  motion({
    id: 'sci-prism',
    name: '光的色散',
    cat: 'science',
    sec: 7,
    build: 2.6,
    note: '牛顿的三棱镜实验：一束白光射进玻璃三棱镜，按斯涅尔定律折射两次（入射角、偏折都是算出来的，色散程度放大了方便看），在棱镜里就开始分开，出来扇形展开成红橙黄绿蓝靛紫，打在右边的光屏上形成光谱，旁边逐条标出颜色和波长',
    params: [P.text('text', '标题', '光的色散'), P.text('sub', '副标题', '白光是由七种色光混合而成的 · 牛顿 1666'), P.accent('#E0F2FE')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#E0F2FE')
      const ka = m.k(0, 0.4)
      if (ka <= 0) return
      m.alpha(ka)
      const s = m.P ? u * 30 : u * 38
      const h = (s * Math.sqrt(3)) / 2
      const pcx = m.P ? m.w * 0.36 : m.w * 0.4
      const pcy = m.P ? m.h * 0.4 : m.h * 0.5
      const A: Pt = [pcx, pcy - (h * 2) / 3]
      const B: Pt = [pcx - s / 2, pcy + h / 3]
      const Cc: Pt = [pcx + s / 2, pcy + h / 3]
      const P1: Pt = [lerp(A[0], B[0], 0.52), lerp(A[1], B[1], 0.52)]
      const din: Pt = [Math.cos(-0.314), Math.sin(-0.314)]
      const refract = (d: Pt, n: Pt, eta: number): Pt | null => {
        const ci = -(d[0] * n[0] + d[1] * n[1])
        const k = 1 - eta * eta * (1 - ci * ci)
        if (k < 0) return null
        const f = eta * ci - Math.sqrt(k)
        return [eta * d[0] + f * n[0], eta * d[1] + f * n[1]]
      }
      const nAB: Pt = [-Math.sqrt(3) / 2, -0.5]
      const nACin: Pt = [-Math.sqrt(3) / 2, 0.5]
      const hitAC = (p: Pt, d: Pt): Pt => {
        // p + d·t = A + (C − A)·s
        const ex = Cc[0] - A[0]
        const ey = Cc[1] - A[1]
        const det = d[0] * -ey - d[1] * -ex
        const t = ((A[0] - p[0]) * -ey - (A[1] - p[1]) * -ex) / det
        return [p[0] + d[0] * t, p[1] + d[1] * t]
      }
      const COLORS: Array<[string, string, number]> = [
        ['红', '#FF3B30', 700],
        ['橙', '#FF9500', 620],
        ['黄', '#FFD60A', 580],
        ['绿', '#34C759', 530],
        ['蓝', '#0A84FF', 470],
        ['靛', '#5E5CE6', 445],
        ['紫', '#BF5AF2', 400]
      ]
      const screenX = m.P ? z.R - u * 18 : m.w * 0.8
      const rays7 = COLORS.map(([name, col, nm], i) => {
        const n = lerp(1.44, 1.62, i / 6)
        const t1 = refract(din, nAB, 1 / n) ?? din
        const P2 = hitAC(P1, t1)
        const out = refract(t1, nACin, n) ?? t1
        const tt = (screenX - P2[0]) / out[0]
        return { name, col, nm, P2, end: [screenX, P2[1] + out[1] * tt] as Pt }
      })
      const startX = m.P ? 0 : z.L - u * 4
      const P0: Pt = [startX, P1[1] - (din[1] / din[0]) * (P1[0] - startX)]
      // 压暗的椭圆底：亮画面上光路和色带才看得清
      {
        const bcx = (pcx + screenX) / 2
        const brx = (screenX - pcx) / 2 + s
        c.save()
        c.translate(bcx, pcy)
        c.scale(1, 0.62)
        c.fillStyle = radial(c, 0, 0, 0, brx, [[0, 'rgba(6,12,26,0.64)'], [0.62, 'rgba(6,12,26,0.5)'], [1, 'rgba(6,12,26,0)']])
        c.fillRect(-brx, -brx, brx * 2, brx * 2)
        c.restore()
      }
      // 光屏
      const top = rays7[0].end[1]
      const bot = rays7[6].end[1]
      const kS = m.k(0.2, 0.5)
      if (kS > 0) {
        const sh = (bot - top) * 1.9
        const sy = (top + bot) / 2 - sh / 2
        card(c, screenX, sy, u * 2.2, sh, u * 0.5, lin(c, screenX, 0, screenX + u * 2.2, 0, ['#F8FAFC', '#CBD5E1']), { shadow: 'rgba(0,0,0,0.4)', blur: u * 2 })
        text(c, '光屏', screenX + u * 1.1, sy - u * 2.4, { size: u * 1.8, weight: 700, color: MUTED, a: kS, shadow: HALO, blur: u })
      }
      // 入射白光
      const k1 = m.k(0.3, 0.6, E.in2)
      c.save()
      c.globalCompositeOperation = 'lighter'
      if (k1 > 0) {
        const ex = lerp(P0[0], P1[0], k1)
        const ey = lerp(P0[1], P1[1], k1)
        // 光束从画外淡进来
        const beam = (a: number, lw: number): void => {
          c.strokeStyle = lin(c, P0[0], P0[1], P1[0], P1[1], [rgba('#FFFFFF', 0), [0.25, rgba('#FFFFFF', a)], rgba('#FFFFFF', a)])
          c.lineWidth = lw
          c.beginPath()
          c.moveTo(P0[0], P0[1])
          c.lineTo(ex, ey)
          c.stroke()
        }
        beam(0.12, u * 1.8)
        beam(0.92, Math.max(1.5, u * 0.6))
      }
      // 棱镜里分开 + 出射扇形
      const k2 = m.k(0.9, 0.35)
      const k3 = m.k(1.2, 0.8, E.out2)
      for (const r of rays7) {
        if (k2 > 0) line(c, P1[0], P1[1], lerp(P1[0], r.P2[0], k2), lerp(P1[1], r.P2[1], k2), rgba(r.col, 0.75), Math.max(1, u * 0.35))
        if (k3 > 0) {
          const ex = lerp(r.P2[0], r.end[0], k3)
          const ey = lerp(r.P2[1], r.end[1], k3)
          line(c, r.P2[0], r.P2[1], ex, ey, rgba(r.col, 0.22), u * 1.6)
          line(c, r.P2[0], r.P2[1], ex, ey, rgba(r.col, 0.9), Math.max(1, u * 0.45))
        }
      }
      c.restore()
      // 棱镜（玻璃）
      c.beginPath()
      c.moveTo(A[0], A[1])
      c.lineTo(B[0], B[1])
      c.lineTo(Cc[0], Cc[1])
      c.closePath()
      c.fillStyle = lin(c, B[0], A[1], Cc[0], B[1], ['rgba(224,242,254,0.28)', 'rgba(125,211,252,0.12)', 'rgba(224,242,254,0.22)'])
      c.fill()
      c.strokeStyle = 'rgba(240,249,255,0.85)'
      c.lineWidth = Math.max(1, u * 0.3)
      c.lineJoin = 'round'
      c.stroke()
      line(c, lerp(A[0], B[0], 0.08), lerp(A[1], B[1], 0.08), lerp(A[0], B[0], 0.45), lerp(A[1], B[1], 0.45), 'rgba(255,255,255,0.9)', Math.max(1.5, u * 0.5))
      // 光谱落点 + 标注
      if (k3 >= 1) {
        const kl = m.k(2.0, 0.6)
        c.save()
        c.globalCompositeOperation = 'lighter'
        for (let i = 0; i < 6; i++) {
          const a = rays7[i].end
          const b = rays7[i + 1].end
          fillRR(c, screenX - u * 0.2, a[1], u * 2.6, b[1] - a[1] + 1, 0, lin(c, 0, a[1], 0, b[1], [rays7[i].col, rays7[i + 1].col]))
        }
        c.restore()
        rays7.forEach((r, i) => {
          const kk = clamp(kl * 7 - i * 0.6)
          if (kk <= 0) return
          const ly = lerp(top, bot, i / 6) + (i - 3) * u * 1.15
          const lx = screenX + u * 4
          line(c, screenX + u * 2.4, r.end[1], lx - u * 0.6, ly, rgba(r.col, 0.7 * kk), 1)
          text(c, r.name, lx, ly, { size: u * 2.1, weight: 900, color: r.col, align: 'left', a: kk, shadow: HALO, blur: u * 0.6 })
          text(c, `${r.nm} nm`, lx + u * 3, ly, { size: u * 1.7, weight: 700, fam: 'num', color: '#FFFFFF', align: 'left', a: kk, shadow: HALO, blur: u * 0.6 })
        })
      }
      const ty = m.P ? z.top + u * 2 : z.top
      text(c, m.s('text'), z.cx, ty, { size: u * 5, weight: 900, color: '#FFFFFF', shadow: HALO, blur: u * 1.2, maxW: z.W, a: m.k(0.1, 0.5) })
      text(c, m.s('sub'), z.cx, ty + u * 5, { size: u * 2.1, weight: 600, color: rgba(acc, 0.9), shadow: HALO, blur: u, maxW: z.W, a: m.k(0.3, 0.5) })
    }
  }),

  motion({
    id: 'sci-wave',
    name: '波形参数',
    cat: 'science',
    sec: 7,
    build: 2.4,
    note: '示波器风格的横波图解：网格上一列正弦波从左往右传过来，标出波峰、波谷、振幅 A、波长 λ（标注跟着波峰一起走），右边一个质点只上下振动；底部读数按你填的频率、波长、振幅自动算出周期 T = 1/f 和波速 v = λf',
    params: [
      P.num('f', '频率 f（Hz）', 2, 0.1, 100, 0.1),
      P.num('lam', '波长 λ（m）', 1.5, 0.01, 100, 0.01),
      P.num('amp', '振幅 A（m）', 0.2, 0.01, 10, 0.01),
      P.text('text', '标题', '机械波的描述'),
      P.accent(CYAN)
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', CYAN)
      const f = Math.max(0.01, m.n('f', 2))
      const lam = Math.max(0.001, m.n('lam', 1.5))
      const amp = Math.max(0.001, m.n('amp', 0.2))
      const sig = (v: number): string => String(Number(v.toPrecision(3)))
      const ka = m.k(0, 0.4)
      if (ka <= 0) return
      m.alpha(ka)
      const pw = m.P ? z.W : Math.min(m.w * 0.72, u * 130)
      const ph = m.P ? m.h * 0.4 : m.h * 0.62
      const px = z.cx - pw / 2
      const py = m.P ? m.h * 0.2 : (m.h - ph) / 2
      panel(c, px, py, pw, ph, acc, u)
      text(c, m.s('text'), px + u * 3.5, py + u * 4.2, { size: u * 2.8, weight: 900, color: '#FFFFFF', align: 'left', maxW: pw * 0.6 })
      pill(c, 'TRANSVERSE WAVE', px + pw - u * 3.5, py + u * 4.2, { size: u * 1.4, bg: rgba(acc, 0.14), color: acc, weight: 800, align: 'right', fam: 'num', ls: u * 0.2 })
      // 绘图区 + 示波器网格
      const gx = px + u * 3.5
      const gw = pw - u * 7
      const gy = py + u * 8.5
      const gh = ph - u * 8.5 - (m.P ? u * 16 : u * 10)
      const y0 = gy + gh / 2
      const kg = m.k(0.15, 0.6)
      for (let i = 0; i <= 10; i++) line(c, gx + (gw * i) / 10, gy, gx + (gw * i) / 10, gy + gh, `rgba(148,163,184,${(i === 5 ? 0.3 : 0.12) * kg})`, 1)
      for (let j = 0; j <= 6; j++) line(c, gx, gy + (gh * j) / 6, gx + gw, gy + (gh * j) / 6, `rgba(148,163,184,${(j === 3 ? 0.35 : 0.12) * kg})`, 1)
      for (let i = 0; i <= 50; i++) line(c, gx + (gw * i) / 50, y0 - u * 0.4, gx + (gw * i) / 50, y0 + u * 0.4, `rgba(148,163,184,${0.3 * kg})`, 1)
      const Lp = gw / 2.6
      const Ap = gh * 0.3
      const phi = m.t * 0.22
      const yAt = (x: number): number => y0 - Math.sin(TAU * ((x - gx) / Lp - phi)) * Ap
      const kw = m.k(0.3, 1.3, E.io2)
      const pts: Pt[] = []
      for (let i = 0; i <= 160; i++) {
        const x = gx + (gw * i) / 160
        if (x > gx + gw * kw) break
        pts.push([x, yAt(x)])
      }
      if (pts.length > 1) {
        polyline(c, pts, 1, rgba(acc, 0.22), u * 1.8)
        polyline(c, pts, 1, acc, Math.max(1.5, u * 0.5))
      }
      // 传播方向
      const kd = m.k(0.9, 0.5)
      if (kd > 0) {
        const dx = gx + u * 2
        const dy = gy + u * 2.6
        const dl = u * 7 * E.out3(kd)
        line(c, dx, dy, dx + dl, dy, rgba(acc, 0.9 * kd), Math.max(1, u * 0.25))
        arrowHead(c, dx + dl, dy, 0, u * 1.3, rgba(acc, 0.9 * kd))
        text(c, '传播方向', dx + u * 9, dy, { size: u * 1.6, weight: 700, color: acc, align: 'left', a: kd })
      }
      // 标注：跟着同一个波峰走，绕回来时淡出淡入（波是周期的，绕一个波长看不出跳变）
      const kn = m.k(1.5, 0.6)
      if (kn > 0) {
        const fr = fract(phi)
        const fade = Math.min(1, fr / 0.08, (1 - fr) / 0.08)
        const xc = gx + Lp * (fr + 0.25)
        const xc2 = xc + Lp
        const top = y0 - Ap
        const prevA = c.globalAlpha
        c.globalAlpha = prevA * kn * fade
        const ink = (a: number): string => `rgba(255,255,255,${a})`
        line(c, xc, top - u * 1.2, xc, top - u * 6, ink(0.5), 1, [u * 0.6, u * 0.6])
        line(c, xc2, top - u * 1.2, xc2, top - u * 6, ink(0.5), 1, [u * 0.6, u * 0.6])
        const ay = top - u * 4.6
        line(c, xc + u, ay, xc2 - u, ay, ink(0.9), Math.max(1, u * 0.25))
        arrowHead(c, xc + u * 0.6, ay, Math.PI, u * 1.5, '#FFFFFF')
        arrowHead(c, xc2 - u * 0.6, ay, 0, u * 1.5, '#FFFFFF')
        fx(c, `λ = ${sig(lam)} m`, (xc + xc2) / 2, ay - u * 2.1, { size: u * 2.1, weight: 800, fam: 'num', color: '#FFFFFF' })
        // 振幅（画在波谷那边）
        const xt = xc + Lp / 2
        line(c, xt, y0, xt, y0 + Ap - u * 0.8, rgba(AMBER, 0.95), Math.max(1, u * 0.25))
        arrowHead(c, xt, y0 + Ap - u * 0.4, Math.PI / 2, u * 1.4, AMBER)
        arrowHead(c, xt, y0 + u * 0.4, -Math.PI / 2, u * 1.4, AMBER)
        text(c, `A = ${sig(amp)} m`, xt + u * 1.6, y0 + Ap * 0.5, { size: u * 2, weight: 800, fam: 'num', color: AMBER, align: 'left' })
        pill(c, '波峰', xc2, top - u * 8.4, { size: u * 1.5, bg: 'rgba(56,189,248,0.2)', color: acc, weight: 800, align: 'center' })
        pill(c, '波谷', xt, y0 + Ap + u * 2.8, { size: u * 1.5, bg: 'rgba(251,191,36,0.18)', color: AMBER, weight: 800, align: 'center' })
        c.globalAlpha = prevA
      }
      // 只上下振动的质点
      const kb = m.k(1.9, 0.5)
      if (kb > 0) {
        const bx = gx + gw * 0.9
        const by = yAt(bx)
        line(c, bx, y0 - Ap - u, bx, y0 + Ap + u, `rgba(251,113,133,${0.45 * kb})`, 1, [u * 0.5, u * 0.5])
        glow(c, bx, by, u * 3, CORAL, 0.6 * kb)
        dot(c, bx, by, u * 1.1 * kb, CORAL)
        text(c, '质点只上下振动', bx, y0 + Ap + u * 3, { size: u * 1.6, weight: 700, color: CORAL, a: kb })
      }
      // 读数
      const kr = m.k(2.0, 0.6)
      if (kr <= 0) return
      const items: Array<[string, string]> = [
        ['频率', `f = ${sig(f)} Hz`],
        ['周期', `T = 1/f = ${sig(1 / f)} s`],
        ['波长', `λ = ${sig(lam)} m`],
        ['波速', `v = λf = ${sig(lam * f)} m/s`]
      ]
      const ry = gy + gh + (m.P ? u * 3 : u * 2.5)
      const cols = m.P ? 2 : 4
      const cw = gw / cols
      items.forEach(([k, v], i) => {
        const kk = clamp(kr * 4 - i * 0.7)
        if (kk <= 0) return
        const x = gx + (i % cols) * cw
        const y = ry + Math.floor(i / cols) * u * 6
        fillRR(c, x, y, cw - u * 1.2, u * 5.2, u * 0.8, `rgba(255,255,255,${0.05 * kk})`)
        text(c, k, x + u * 1.5, y + u * 1.6, { size: u * 1.5, weight: 600, color: MUTED, align: 'left', a: kk })
        fx(c, v, x + u * 1.5, y + u * 3.6, { size: u * 2, weight: 800, fam: 'num', color: i === 3 ? acc : '#FFFFFF', align: 'left', maxW: cw - u * 4, a: kk })
      })
    }
  })
]

// ── 第二组用的小工具 ─────────────────────────────────────────────────

/** 坐标轴的「整」刻度步长：1 / 2 / 5 × 10ⁿ */
function niceStep(range: number, n: number): number {
  const raw = Math.max(1e-9, range / Math.max(1, n))
  const p = Math.pow(10, Math.floor(Math.log10(raw)))
  const f = raw / p
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p
}

/** 刻度 / 读数去掉浮点尾巴（最多 4 位有效数字） */
const num4 = (v: number): string => String(Number(v.toPrecision(4)))

/** 折线上弧长 s 处的点 */
function ptAt(pts: Pt[], s: number): Pt {
  let acc = 0
  for (let i = 1; i < pts.length; i++) {
    const L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    if (L > 0 && acc + L >= s) {
      const t = clamp((s - acc) / L)
      return [lerp(pts[i - 1][0], pts[i][0], t), lerp(pts[i - 1][1], pts[i][1], t)]
    }
    acc += L
  }
  return pts[pts.length - 1]
}

/** 折线上弧长 s0..s1 那一段的点列 */
function subPath(pts: Pt[], s0: number, s1: number): Pt[] {
  const out: Pt[] = []
  let acc = 0
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1]
    const [bx, by] = pts[i]
    const L = Math.hypot(bx - ax, by - ay)
    if (L > 0 && acc + L >= s0 && acc <= s1) {
      const t0 = clamp((s0 - acc) / L)
      const t1 = clamp((s1 - acc) / L)
      if (!out.length) out.push([lerp(ax, bx, t0), lerp(ay, by, t0)])
      out.push([lerp(ax, bx, t1), lerp(ay, by, t1)])
    }
    acc += L
  }
  return out
}

/** 带箭头的向量（太短就不画） */
function vec(c: C, x0: number, y0: number, x1: number, y1: number, color: string, lw: number, head: number): void {
  const L = Math.hypot(x1 - x0, y1 - y0)
  if (L < head * 0.6) return
  const a = Math.atan2(y1 - y0, x1 - x0)
  line(c, x0, y0, x1 - Math.cos(a) * head * 0.45, y1 - Math.sin(a) * head * 0.45, color, lw)
  arrowHead(c, x1, y1, a, head, color)
}

/** 0..1 之间来回弹（三角波）：气体分子撞墙反弹用 */
const bounce = (v: number): number => 1 - Math.abs(1 - 2 * fract(v / 2))

// ── 分子数据 ─────────────────────────────────────────────────────────

/** 球棍模型的原子：CPK 颜色、显示半径（Å）、中文名 */
const ATOM: Record<string, [string, number, string]> = {
  H: ['#F1F5F9', 0.3, '氢'],
  C: ['#4B5563', 0.42, '碳'],
  N: ['#3B82F6', 0.41, '氮'],
  O: ['#EF4444', 0.4, '氧']
}

type A3 = [string, number, number, number]
type MolDef = { n: string; f: string; spin: 'full' | 'rock' | 'plate'; atoms: A3[]; bonds: Array<[number, number, number]>; rows: Array<[string, string]>; note: string }

const hexRing = (sym: string, r: number): A3[] => Array.from({ length: 6 }, (_, i): A3 => [sym, r * Math.cos((i * Math.PI) / 3), 0, r * Math.sin((i * Math.PI) / 3)])

/** 分子坐标（Å，y 朝下），按实测键长 / 键角搭；乙醇是交叉式构象，苯放在水平面上 */
const MOLS: Record<string, MolDef> = {
  h2o: {
    n: '水',
    f: 'H2O',
    spin: 'rock',
    atoms: [['O', 0, 0, 0], ['H', 0.759, 0.588, 0], ['H', -0.759, 0.588, 0]],
    bonds: [[0, 1, 1], [0, 2, 1]],
    rows: [['空间构型', 'V 形（角形）'], ['键角', '104.5°'], ['分子极性', '极性分子']],
    note: '氧原子上还有两对孤电子对，把两个氢原子「挤」成了 V 形'
  },
  co2: {
    n: '二氧化碳',
    f: 'CO2',
    spin: 'rock',
    atoms: [['C', 0, 0, 0], ['O', 1.16, 0, 0], ['O', -1.16, 0, 0]],
    bonds: [[0, 1, 2], [0, 2, 2]],
    rows: [['空间构型', '直线形'], ['键角', '180°'], ['分子极性', '非极性分子']],
    note: '两个碳氧双键在一条直线上，正负电荷中心重合'
  },
  ch4: {
    n: '甲烷',
    f: 'CH4',
    spin: 'full',
    atoms: [['C', 0, 0, 0], ['H', 0.629, 0.629, 0.629], ['H', 0.629, -0.629, -0.629], ['H', -0.629, 0.629, -0.629], ['H', -0.629, -0.629, 0.629]],
    bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1]],
    rows: [['空间构型', '正四面体'], ['键角', '109°28′'], ['分子极性', '非极性分子']],
    note: '四个氢原子位于正四面体的顶点，彼此离得最远、最稳定'
  },
  nh3: {
    n: '氨',
    f: 'NH3',
    spin: 'full',
    atoms: [['N', 0, -0.28, 0], ['H', 0, 0.096, 0.9375], ['H', -0.8119, 0.096, -0.4688], ['H', 0.8119, 0.096, -0.4688]],
    bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1]],
    rows: [['空间构型', '三角锥形'], ['键角', '107°'], ['分子极性', '极性分子']],
    note: '氮原子顶上的一对孤电子对，把三个氢原子往下压成三角锥'
  },
  c2h4: {
    n: '乙烯',
    f: 'C2H4',
    spin: 'rock',
    atoms: [['C', 0.67, 0, 0], ['C', -0.67, 0, 0], ['H', 1.24, 0.929, 0], ['H', 1.24, -0.929, 0], ['H', -1.24, 0.929, 0], ['H', -1.24, -0.929, 0]],
    bonds: [[0, 1, 2], [0, 2, 1], [0, 3, 1], [1, 4, 1], [1, 5, 1]],
    rows: [['结构简式', 'CH2=CH2'], ['空间构型', '平面形 · 键角约 120°'], ['官能团', '碳碳双键']],
    note: '碳碳双键不能自由旋转，六个原子始终在同一个平面上'
  },
  c2h5oh: {
    n: '乙醇',
    f: 'C2H5OH',
    spin: 'full',
    atoms: [
      ['C', -1.2492, 0.8834, 0],
      ['C', 0, 0, 0],
      ['O', 1.1676, 0.8257, 0],
      ['H', 1.9514, 0.2714, 0],
      ['H', 0, -0.6293, 0.89],
      ['H', 0, -0.6293, -0.89],
      ['H', -2.1392, 0.2541, 0],
      ['H', -1.2492, 1.5127, -0.89],
      ['H', -1.2492, 1.5127, 0.89]
    ],
    bonds: [[0, 1, 1], [1, 2, 1], [2, 3, 1], [1, 4, 1], [1, 5, 1], [0, 6, 1], [0, 7, 1], [0, 8, 1]],
    rows: [['结构简式', 'CH3CH2OH'], ['官能团', '羟基 –OH'], ['俗称', '酒精']],
    note: '羟基能和水分子形成氢键，所以乙醇能与水以任意比互溶'
  },
  c6h6: {
    n: '苯',
    f: 'C6H6',
    spin: 'plate',
    atoms: [...hexRing('C', 1.39), ...hexRing('H', 2.48)],
    bonds: [...Array.from({ length: 6 }, (_, i): [number, number, number] => [i, (i + 1) % 6, 1.5]), ...Array.from({ length: 6 }, (_, i): [number, number, number] => [i, i + 6, 1])],
    rows: [['空间构型', '平面正六边形'], ['键角', '120°'], ['碳碳键', '介于单键和双键之间']],
    note: '六个碳碳键完全相同，电子在整个环上「共享」（大 π 键）'
  }
}

// ── 方程式配平 ───────────────────────────────────────────────────────

/** 化学式 → 各元素原子数（支持 () / [] 嵌套，忽略 ↑ ↓） */
function atomsOf(f: string): Record<string, number> {
  const stack: Array<Record<string, number>> = [{}]
  const s = f.replace(/[↑↓\s]/g, '')
  let i = 0
  const num = (): number => {
    let t = ''
    while (i < s.length && /[0-9]/.test(s[i])) t += s[i++]
    return t ? Number(t) : 1
  }
  while (i < s.length) {
    const ch = s[i]
    if (ch === '(' || ch === '[') {
      stack.push({})
      i++
    } else if ((ch === ')' || ch === ']') && stack.length > 1) {
      i++
      const k = num()
      const top = stack.pop() ?? {}
      const cur = stack[stack.length - 1]
      for (const e of Object.keys(top)) cur[e] = (cur[e] ?? 0) + top[e] * k
    } else if (/[A-Z]/.test(ch)) {
      let e = ch
      i++
      while (i < s.length && /[a-z]/.test(s[i])) e += s[i++]
      const k = num()
      const cur = stack[stack.length - 1]
      cur[e] = (cur[e] ?? 0) + k
    } else i++
  }
  while (stack.length > 1) {
    const top = stack.pop() ?? {}
    const cur = stack[stack.length - 1]
    for (const e of Object.keys(top)) cur[e] = (cur[e] ?? 0) + top[e]
  }
  return stack[0]
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a))

/** 原子守恒列齐次方程组、高斯消元求最小正整数系数；解不唯一或没有正解返回 null */
function balanceEq(L: Array<Record<string, number>>, R: Array<Record<string, number>>): number[] | null {
  const sp = [...L, ...R]
  const n = sp.length
  if (!L.length || !R.length) return null
  const els = Array.from(new Set(sp.flatMap((s) => Object.keys(s))))
  const A = els.map((e) => sp.map((s, j) => (s[e] ?? 0) * (j < L.length ? 1 : -1)))
  const piv: number[] = []
  let r = 0
  for (let col = 0; col < n && r < A.length; col++) {
    let best = r
    for (let i = r + 1; i < A.length; i++) if (Math.abs(A[i][col]) > Math.abs(A[best][col])) best = i
    if (Math.abs(A[best][col]) < 1e-9) continue
    const tmp = A[r]
    A[r] = A[best]
    A[best] = tmp
    const pv = A[r][col]
    for (let j = 0; j < n; j++) A[r][j] /= pv
    for (let i = 0; i < A.length; i++) {
      const f = A[i][col]
      if (i === r || Math.abs(f) < 1e-12) continue
      for (let j = 0; j < n; j++) A[i][j] -= f * A[r][j]
    }
    piv.push(col)
    r++
  }
  const free = Array.from({ length: n }, (_, j) => j).filter((j) => !piv.includes(j))
  if (free.length !== 1) return null
  const x = new Array<number>(n).fill(0)
  x[free[0]] = 1
  piv.forEach((col, i) => (x[col] = -A[i][free[0]]))
  if (x.some((v) => v <= 1e-9)) return null
  for (let k = 1; k <= 2000; k++) {
    if (x.every((v) => Math.abs(v * k - Math.round(v * k)) < 1e-6)) {
      const ints = x.map((v) => Math.round(v * k))
      const g = ints.reduce((p, q) => gcd(p, q))
      return ints.map((v) => v / g)
    }
  }
  return null
}

// ── 酸碱度 ───────────────────────────────────────────────────────────

/** 广泛 pH 试纸标准比色卡（下标 = pH 0..14） */
const PH_CHART = ['#D7261E', '#E8412A', '#F26B2B', '#F7942C', '#F9BD2A', '#F3D52C', '#D5DA34', '#8DC63F', '#4CB04A', '#1E9C6E', '#1F8FB3', '#2F6DB5', '#3D4EA0', '#4B3B8F', '#5B2A82']

const phCol = (p: number): string => {
  const q = clamp(p, 0, 14)
  const i = Math.min(13, Math.floor(q))
  return mixColor(PH_CHART[i], PH_CHART[i + 1], q - i)
}

/** 常见物质的大致 pH（id、名称、pH、液体本身的颜色） */
const PH_LIST: Array<[string, string, number, string]> = [
  ['gastric', '胃液', 1.5, '#F5F5DC'],
  ['lemon', '柠檬汁', 2.4, '#FDE68A'],
  ['cola', '可乐', 2.5, '#5B2A12'],
  ['vinegar', '食醋', 2.9, '#7C4A1E'],
  ['coffee', '黑咖啡', 5, '#3B2416'],
  ['water', '纯水', 7, '#E0F2FE'],
  ['blood', '血液', 7.4, '#991B1B'],
  ['soda', '小苏打溶液', 8.3, '#F1F5F9'],
  ['soap', '肥皂水', 10, '#F8FAFC'],
  ['ammonia', '氨水', 11.6, '#E0F2FE'],
  ['bleach', '漂白水', 12.5, '#FEF9C3'],
  ['drain', '管道疏通剂', 14, '#E2E8F0']
]

/** 配平表里的原子配色（常见元素按 CPK，其余按周期表类别色） */
function atomCol(sym: string): string {
  const fixed: Record<string, string> = { H: '#F1F5F9', C: '#A1A1AA', N: '#60A5FA', O: '#F87171', S: '#FACC15', P: '#FB923C', Cl: '#4ADE80', Fe: '#F97316', Cu: '#F59E0B', Na: '#C084FC', K: '#E879F9', Ca: '#FDBA74', Mg: '#A3E635', Al: '#CBD5E1' }
  const z = SYM.indexOf(sym) + 1
  return fixed[sym] ?? (z > 0 ? ECAT[ecat(z)][1] : '#E2E8F0')
}

const SCIENCE_B: MotionAssetDef[] = [
  motion({
    id: 'sci-projectile',
    name: '抛体运动',
    cat: 'science',
    sec: 8,
    build: 4.4,
    note: '斜抛运动的频闪照片式图解：小球以 v₀、θ 抛出，每隔相同时间留下一个频闪点——水平方向间距相等（匀速直线运动），竖直方向先密后疏（竖直上抛）；小球身上实时分解出 vx、vy 和合速度，到最高点 vy = 0。坐标轴等比例、刻度自动取整，飞行时间、最大高度、射程按 g = 9.8 m/s² 算出来（动画是慢放）',
    params: [P.num('v0', '初速度 v₀（m/s）', 20, 1, 100, 1), P.num('ang', '抛射角 θ（°）', 50, 5, 85, 1), P.text('text', '标题', '斜抛运动'), P.accent(CYAN)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', CYAN)
      const g = 9.8
      const v0 = Math.max(0.5, m.n('v0', 20))
      const deg = clamp(m.n('ang', 50), 1, 89)
      const th = (deg * Math.PI) / 180
      const vx = v0 * Math.cos(th)
      const vy0 = v0 * Math.sin(th)
      const Tf = (2 * vy0) / g
      const H = (vy0 * vy0) / (2 * g)
      const Rg = vx * Tf
      const ka = m.k(0, 0.4)
      if (ka <= 0) return
      m.alpha(ka)
      // 面板高度跟着轨迹的宽高比走（两轴等比例，抛物线的形状是真的）
      const pw = m.P ? z.W : Math.min(m.w * 0.86, u * 165)
      const side = m.P ? 0 : pw * 0.31
      const gw = pw - side - u * 12
      const head = u * 11
      const foot = m.P ? u * 21 : u * 8
      const ghMax = (m.P ? m.h * 0.5 : m.h * 0.72) - head - foot
      const sc0 = gw / (Rg * 1.16)
      const gh = clamp(H * 1.36 * sc0, ghMax * 0.55, ghMax)
      const sc = Math.min(sc0, gh / (H * 1.32))
      const ph = head + gh + foot
      const px = z.cx - pw / 2
      const py = m.P ? m.h * 0.42 - ph / 2 : (m.h - ph) / 2
      const gx = px + u * 8
      const gy = py + head
      panel(c, px, py, pw, ph, acc, u)
      text(c, m.s('text'), px + u * 3.5, py + u * 4.4, { size: u * 2.8, weight: 900, color: '#FFFFFF', align: 'left', maxW: pw * 0.45 })
      fx(c, `v0 = ${num4(v0)} m/s   θ = ${num4(deg)}°`, px + pw - u * 3.5, py + u * 4.4, { size: u * 1.9, weight: 800, fam: 'num', color: acc, align: 'right', maxW: pw * 0.45 })
      const X = (wx: number): number => gx + wx * sc
      const Y = (wy: number): number => gy + gh - wy * sc
      const at = (t: number): Pt => [X(vx * t), Y(vy0 * t - (g * t * t) / 2)]
      // 网格 + 坐标轴
      const st = niceStep(gw / sc, 6)
      const kg = m.k(0.2, 0.6)
      if (kg > 0) {
        const grid = `rgba(148,163,184,${0.12 * kg})`
        for (let v = st; v * sc <= gw + 0.5; v += st) line(c, X(v), gy, X(v), gy + gh, grid, 1)
        for (let v = st; v * sc <= gh + 0.5; v += st) line(c, gx, Y(v), gx + gw, Y(v), grid, 1)
        const ke = E.out3(kg)
        const axc = 'rgba(226,232,240,0.85)'
        const alw = Math.max(1, u * 0.22)
        line(c, gx, gy + gh, gx + gw * ke, gy + gh, axc, alw)
        line(c, gx, gy + gh, gx, gy + gh * (1 - ke), axc, alw)
        arrowHead(c, gx + gw * ke + u * 0.5, gy + gh, 0, u * 1.4, axc)
        arrowHead(c, gx, gy + gh * (1 - ke) - u * 0.5, -Math.PI / 2, u * 1.4, axc)
        const lab: TO = { size: u * 1.5, weight: 700, fam: 'num', color: MUTED, a: kg }
        for (let v = st; v * sc <= gw - u * 3; v += st) text(c, num4(v), X(v), gy + gh + u * 2, lab)
        for (let v = st; v * sc <= gh - u * 2; v += st) text(c, num4(v), gx - u * 1.2, Y(v), { ...lab, align: 'right' })
        text(c, 'O', gx - u * 1.2, gy + gh + u * 1.8, { ...lab, align: 'right' })
        text(c, 'x / m', gx + gw, gy + gh - u * 2.2, { ...lab, align: 'right' })
        text(c, 'y / m', gx + u * 1.6, gy + u * 0.4, { ...lab, align: 'left' })
      }
      // 预测轨迹（虚线）
      const kp = m.k(1.0, 0.8, E.io2)
      if (kp > 0) {
        const pts = Array.from({ length: 65 }, (_, i) => at((i / 64) * Tf))
        c.save()
        c.setLineDash([u * 0.7, u * 0.9])
        polyline(c, pts, kp, rgba(acc, 0.4), Math.max(1, u * 0.22))
        c.restore()
      }
      const T0 = 1.5
      const dur = 2.6
      const kf = clamp((m.T - T0) / dur)
      const tt = kf * Tf
      if (kf > 0) {
        const n = Math.max(2, Math.ceil(kf * 64))
        const tr = Array.from({ length: n + 1 }, (_, i) => at((i / n) * tt))
        polyline(c, tr, 1, rgba(acc, 0.22), u * 1.5)
        polyline(c, tr, 1, acc, Math.max(1.5, u * 0.42))
      }
      // 频闪点 + 投到两条轴上的刻度（水平等距、竖直先密后疏）
      const N = 10
      for (let i = 0; i <= N && kf > 0; i++) {
        const ti = (i / N) * Tf
        if (ti > tt + 1e-9) break
        const [sx, sy] = at(ti)
        line(c, sx, sy, sx, gy + gh, 'rgba(226,232,240,0.14)', 1, [u * 0.3, u * 0.5])
        line(c, sx, gy + gh - u * 1.1, sx, gy + gh, acc, Math.max(1, u * 0.3))
        line(c, gx, sy, gx + u * 1.1, sy, AMBER, Math.max(1, u * 0.3))
        dot(c, sx, sy, u * 0.85, 'rgba(248,250,252,0.9)')
        c.strokeStyle = rgba(acc, 0.85)
        c.lineWidth = 1
        circle(c, sx, sy, u * 1.25)
        c.stroke()
      }
      // 抛出：v₀ 箭头 + 抛射角
      const kl = m.k(0.8, 0.5)
      const ox = X(0)
      const oy = Y(0)
      if (kl > 0) {
        const L0 = u * 11 * E.out3(kl)
        const fade = kf > 0 ? 0.4 : 1
        vec(c, ox, oy, ox + Math.cos(-th) * L0, oy + Math.sin(-th) * L0, rgba('#FFFFFF', fade), Math.max(1.5, u * 0.35), u * 1.5)
        c.strokeStyle = rgba(AMBER, 0.95 * kl)
        c.lineWidth = Math.max(1, u * 0.22)
        c.beginPath()
        c.arc(ox, oy, u * 5, -th * E.out3(kl), 0)
        c.stroke()
        text(c, 'θ', ox + Math.cos(-th / 2) * u * 7, oy + Math.sin(-th / 2) * u * 7, { size: u * 1.9, weight: 800, color: AMBER, a: kl })
        fx(c, 'v0', ox + Math.cos(-th) * (L0 + u * 2.4), oy + Math.sin(-th) * (L0 + u * 2.4), { size: u * 2, weight: 800, fam: 'num', color: '#FFFFFF', a: kl * fade })
      }
      // 最高点
      const kA = clamp((m.T - (T0 + dur / 2)) / 0.45)
      if (kA > 0) {
        const [hx, hy] = at(Tf / 2)
        line(c, gx, hy, hx, hy, rgba(AMBER, 0.7 * kA), 1, [u * 0.6, u * 0.6])
        text(c, `H = ${H.toFixed(1)} m`, hx, hy - u * 5.6, { size: u * 1.8, weight: 800, fam: 'num', color: AMBER, a: kA, shadow: HALO, blur: u * 0.6 })
        fx(c, '最高点  v_y = 0', hx, hy - u * 3, { size: u * 1.6, weight: 700, color: '#FFFFFF', a: kA })
      }
      // 落地：射程
      if (kf >= 1) {
        const kL = m.k(T0 + dur, 0.5)
        const lx = X(Rg)
        ripples(c, lx, gy + gh, m.t, 1.6, u * 4, acc, Math.max(1, u * 0.2), 2)
        const dy = gy + gh + u * 4.8
        vec(c, (gx + lx) / 2, dy, gx, dy, rgba('#FFFFFF', 0.75 * kL), 1, u * 1.2)
        vec(c, (gx + lx) / 2, dy, lx, dy, rgba('#FFFFFF', 0.75 * kL), 1, u * 1.2)
        pill(c, `R = ${Rg.toFixed(1)} m`, (gx + lx) / 2, dy, { size: u * 1.5, bg: 'rgba(8,14,28,0.95)', color: '#FFFFFF', weight: 800, fam: 'num', a: kL, align: 'center', stroke: rgba(acc, 0.6) })
      }
      // 小球 + 速度分解
      if (m.T > 0.8) {
        const kb = m.k(0.8, 0.4, E.outBack)
        const [bx, by] = at(tt)
        // 落地后速度分解淡出（落点在坐标轴上，箭头会戳出图外）
        const kv = (1 - m.k(T0 + dur, 0.35)) * clamp(kf * 12)
        if (kv > 0) {
          const la = (u * 8) / v0
          const vyt = vy0 - g * tt
          const ex = bx + vx * la
          const ey = by - vyt * la
          const lw = Math.max(1.5, u * 0.32)
          const prev = c.globalAlpha
          c.globalAlpha = prev * kv
          line(c, ex, by, ex, ey, 'rgba(255,255,255,0.32)', 1, [u * 0.4, u * 0.4])
          line(c, bx, ey, ex, ey, 'rgba(255,255,255,0.32)', 1, [u * 0.4, u * 0.4])
          vec(c, bx, by, ex, by, acc, lw, u * 1.4)
          vec(c, bx, by, bx, ey, AMBER, lw, u * 1.4)
          vec(c, bx, by, ex, ey, '#FFFFFF', lw, u * 1.4)
          const vl: TO = { size: u * 1.7, weight: 800, fam: 'num', color: acc, align: 'left' }
          fx(c, 'v_x', ex + u * 1.4, by + u * 0.2, vl)
          if (Math.abs(vyt * la) > u * 2) fx(c, 'v_y', bx - u * 1.4, ey, { ...vl, color: AMBER, align: 'right' })
          fx(c, 'v', ex + u * 1.2, ey + (vyt > 0 ? -u * 1.2 : u * 1.2), { ...vl, color: '#FFFFFF' })
          c.globalAlpha = prev
        }
        if (kf > 0) {
          text(c, `t = ${tt.toFixed(2)} s`, gx + gw - u, gy + u * 1.4, { size: u * 1.8, weight: 800, fam: 'num', color: '#FFFFFF', align: 'right' })
          text(c, `频闪间隔 Δt = ${(Tf / N).toFixed(2)} s`, gx + gw - u, gy + u * 4, { size: u * 1.4, weight: 600, color: MUTED, align: 'right' })
        }
        glow(c, bx, by, u * 4, CORAL, 0.5)
        ball(c, bx, by, u * 1.35 * kb, CORAL)
      }
      // 公式读数
      const kr = m.k(1.6, 0.6)
      if (kr <= 0) return
      const items: Array<[string, string, string]> = [
        ['飞行时间', 't = 2v0 sinθ / g', `${Tf.toFixed(2)} s`],
        ['最大高度', 'H = v0^2 sin^2θ / 2g', `${H.toFixed(1)} m`],
        ['水平射程', 'R = v0^2 sin 2θ / g', `${Rg.toFixed(1)} m`],
        ['水平分速度', 'v_x = v0 cosθ', `${vx.toFixed(1)} m/s`]
      ]
      if (!m.P) {
        const sx = px + pw - side + u
        const sw = side - u * 4.5
        line(c, sx - u * 2, gy, sx - u * 2, gy + gh, 'rgba(255,255,255,0.08)', 1)
        const bh = Math.min(u * 10, (gh + u * 2) / 4)
        items.forEach(([k, f, v], i) => {
          const kk = clamp(kr * 4 - i * 0.7)
          if (kk <= 0) return
          const y = gy + i * bh + u
          text(c, k, sx, y + u, { size: u * 1.5, weight: 600, color: MUTED, align: 'left', a: kk })
          text(c, v, sx + sw, y + u * 1.6, { size: u * 2.8, weight: 800, fam: 'num', color: i === 2 ? acc : '#FFFFFF', align: 'right', a: kk })
          fx(c, f, sx, y + u * 4.9, { size: u * 1.75, weight: 700, fam: 'num', color: rgba(acc, 0.9), align: 'left', maxW: sw, a: kk })
          if (i < 3) line(c, sx, y + bh - u * 1.4, sx + sw, y + bh - u * 1.4, 'rgba(255,255,255,0.08)', 1)
        })
      } else {
        const cw = (pw - u * 7) / 2
        items.forEach(([k, f, v], i) => {
          const kk = clamp(kr * 4 - i * 0.7)
          if (kk <= 0) return
          const x = px + u * 3 + (i % 2) * (cw + u)
          const y = gy + gh + u * 8 + Math.floor(i / 2) * u * 6.6
          fillRR(c, x, y, cw, u * 6, u * 0.8, `rgba(255,255,255,${0.05 * kk})`)
          text(c, k, x + u * 1.4, y + u * 1.7, { size: u * 1.4, weight: 600, color: MUTED, align: 'left', a: kk })
          text(c, v, x + cw - u * 1.4, y + u * 1.9, { size: u * 2.1, weight: 800, fam: 'num', color: i === 2 ? acc : '#FFFFFF', align: 'right', a: kk })
          fx(c, f, x + u * 1.4, y + u * 4.3, { size: u * 1.6, weight: 700, fam: 'num', color: rgba(acc, 0.9), align: 'left', maxW: cw - u * 2.8, a: kk })
        })
      }
    }
  }),

  motion({
    id: 'sci-circuit',
    name: '电路通电',
    cat: 'science',
    sec: 8,
    build: 3.4,
    note: '初中物理的串联电路图：电源、开关 S、定值电阻 R、小灯泡 L、电流表串在一起，电压表并在灯泡两端。导线一笔笔描出来，开关合上后自由电子从负极出发沿导线定向移动（和电流方向相反），灯泡闪一下亮起；两块指针式电表按欧姆定律算出读数，量程自动选 0–0.6 A / 0–3 A、0–3 V / 0–15 V，指针带阻尼摆到位',
    params: [
      P.num('volt', '电源电压 U（V）', 6, 1, 36, 0.5),
      P.num('res', '定值电阻 R（Ω）', 10, 1, 200, 1),
      P.num('lamp', '灯泡电阻 RL（Ω）', 20, 1, 200, 1),
      P.text('text', '标题', '串联电路'),
      P.accent(AMBER)
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', AMBER)
      const U = Math.max(0.1, m.n('volt', 6))
      const R0 = Math.max(0.1, m.n('res', 10))
      const RL = Math.max(0.1, m.n('lamp', 20))
      const I = U / (R0 + RL)
      const UL = I * RL
      const PL = I * I * RL
      const ka = m.k(0, 0.4)
      if (ka <= 0) return
      m.alpha(ka)
      // 电路图区域（右侧给电压表支路留位置）
      const cw = m.P ? z.W - u * 23 : Math.min(m.w * 0.36, u * 70)
      const chh = m.P ? u * 36 : u * 42
      const ccx = z.L + u * 7 + cw / 2
      const ccy = m.P ? m.h * 0.31 : m.h * 0.5
      const x0 = ccx - cw / 2
      const x1 = ccx + cw / 2
      const y0 = ccy - chh / 2
      const y1 = ccy + chh / 2
      panel(c, x0 - u * 7, y0 - u * 8, cw + u * 23, chh + u * 16, acc, u)
      text(c, m.s('text'), x0 - u * 3.5, y0 - u * 4.6, { size: u * 2.6, weight: 900, color: '#FFFFFF', align: 'left', maxW: cw * 0.4 })
      const gp = u * 1.2
      const yB = ccy
      const xS = lerp(x0, x1, 0.42)
      const sHalf = u * 3.4
      const yL = ccy
      const rL = u * 3.1
      const xR = lerp(x0, x1, 0.3)
      const rHalf = u * 3.8
      const xA = lerp(x0, x1, 0.72)
      const rM = u * 2.7
      const xV = x1 + u * 10
      const vOff = u * 8.5
      // 主回路：从电源正极出发顺时针一圈回到负极
      const loop: Pt[] = [[x0, yB - gp], [x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, yB + gp]]
      const L1 = yB - gp - y0
      const Ltot = pathLength(loop)
      const sS = L1 + (xS - x0)
      const sL = L1 + cw + (yL - y0)
      const sR = L1 + cw + chh + (x1 - xR)
      const sA = L1 + cw + chh + (x1 - xA)
      const gaps: Array<[number, number]> = [
        [sS - sHalf, sS + sHalf],
        [sL - rL, sL + rL],
        [sA - rM, sA + rM],
        [sR - rHalf, sR + rHalf]
      ]
      const ink = '#E2E8F0'
      const wlw = Math.max(1.2, u * 0.36)
      const reach = m.k(0.2, 1.2, E.io2) * Ltot
      let s = 0
      for (const [g0, g1] of [...gaps, [Ltot, Ltot] as [number, number]]) {
        if (s < reach) {
          const pts = subPath(loop, s, Math.min(g0, reach))
          if (pts.length > 1) polyline(c, pts, 1, ink, wlw)
        }
        s = g1
      }
      // 电压表支路
      const kv = m.k(0.9, 0.6, E.io2)
      if (kv > 0) {
        const br: Pt[] = [[x1, yL - vOff], [xV, yL - vOff], [xV, yL + vOff], [x1, yL + vOff]]
        const bl = pathLength(br)
        const p1 = subPath(br, 0, Math.min(kv * bl, bl / 2 - rM))
        const p2 = kv * bl > bl / 2 + rM ? subPath(br, bl / 2 + rM, kv * bl) : []
        if (p1.length > 1) polyline(c, p1, 1, ink, wlw)
        if (p2.length > 1) polyline(c, p2, 1, ink, wlw)
        dot(c, x1, yL - vOff, u * 0.7, ink)
        dot(c, x1, yL + vOff, u * 0.7 * clamp(kv * 3 - 2), ink)
      }
      // 开关闭合 → 通电
      const Tc = 1.9
      const kS = E.io3(m.k(Tc, 0.25, E.lin))
      const on = m.T >= Tc + 0.25
      const tOn = m.T - (Tc + 0.25)
      const flow = on ? clamp(tOn / 0.6) : 0
      if (flow > 0) {
        // 自由电子：从负极出发逆着电流方向走
        const Ne = Math.round(Ltot / (u * 4.2))
        const drift = 0.085 * Math.max(0, tOn)
        for (let j = 0; j < Ne; j++) {
          const sj = Ltot * (1 - fract(j / Ne + drift))
          if (sj < u * 0.8 || sj > Ltot - u * 0.8) continue
          if (gaps.some(([g0, g1]) => sj > g0 - u * 0.6 && sj < g1 + u * 0.6)) continue
          const [ex, ey] = ptAt(loop, sj)
          glow(c, ex, ey, u * 1.3, '#60A5FA', 0.5 * flow)
          dot(c, ex, ey, u * 0.5, rgba('#BFDBFE', flow))
        }
        // 电流方向（正极 → 外电路 → 负极）
        for (const sa of [L1 * 0.5, (sS + sHalf + L1 + cw) / 2, (sL + rL + L1 + cw + chh) / 2, (sA + rM + sR - rHalf) / 2]) {
          const [ax, ay] = ptAt(loop, sa)
          const [bx, by] = ptAt(loop, sa + u)
          arrowHead(c, ax, ay, Math.atan2(by - ay, bx - ax), u * 1.9, rgba(acc, flow))
        }
        text(c, 'I', x0 - u * 2.6, yB - gp - L1 * 0.5, { size: u * 2, weight: 800, fam: 'num', color: acc, a: flow, italic: true })
      }
      const kc = (i: number): number => m.k(0.5 + i * 0.12, 0.45, E.outBack)
      // 电源：长线正极、短粗线负极
      const kb = kc(0)
      if (kb > 0) {
        line(c, x0 - u * 3.4 * kb, yB - gp, x0 + u * 3.4 * kb, yB - gp, ink, Math.max(1.2, u * 0.36))
        line(c, x0 - u * 1.8 * kb, yB + gp, x0 + u * 1.8 * kb, yB + gp, ink, Math.max(2, u * 1))
        const lab: TO = { size: u * 1.7, weight: 800, fam: 'num', color: MUTED, a: clamp(kb) }
        text(c, '+', x0 - u * 4.6, yB - gp - u * 1.4, lab)
        text(c, '−', x0 - u * 4.6, yB + gp + u * 1.4, lab)
        text(c, `U = ${num4(U)} V`, x0 + u * 4.6, yB, { size: u * 1.8, weight: 800, fam: 'num', color: '#FFFFFF', align: 'left', a: clamp(kb) })
      }
      // 开关
      const ks = kc(1)
      if (ks > 0) {
        const xa = xS - sHalf
        const xb = xS + sHalf
        const open = lerp(0.55, 0, kS)
        const bl = sHalf * 2 * Math.min(1, ks)
        line(c, xa, y0, xa + Math.cos(-open) * bl, y0 + Math.sin(-open) * bl, ink, Math.max(1.4, u * 0.42))
        for (const x of [xa, xb]) {
          dot(c, x, y0, u * 0.75, '#0F172A')
          c.strokeStyle = ink
          c.lineWidth = Math.max(1, u * 0.25)
          circle(c, x, y0, u * 0.75)
          c.stroke()
        }
        text(c, 'S', xS, y0 - u * 3.6, { size: u * 1.9, weight: 800, fam: 'num', color: MUTED, a: clamp(ks) })
        const kSp = m.k(Tc + 0.22, 0.32)
        if (kSp > 0 && kSp < 1) sparkle(c, xb, y0, u * 2.6 * (1 - kSp * 0.6), '#FDE68A', 1 - kSp)
      }
      // 定值电阻（国标矩形）
      const kr0 = kc(2)
      if (kr0 > 0) {
        const ww = rHalf * 2 * Math.min(1, kr0)
        strokeRR(c, xR - ww / 2, y1 - u * 1.3, ww, u * 2.6, u * 0.2, ink, Math.max(1.2, u * 0.36))
        text(c, `R = ${num4(R0)} Ω`, xR, y1 - u * 3.8, { size: u * 1.7, weight: 800, fam: 'num', color: '#FFFFFF', a: clamp(kr0) })
      }
      // 小灯泡：先闪一下再稳定亮，亮度跟实际功率走
      const kL = kc(3)
      if (kL > 0) {
        const flick = on ? (tOn < 0.18 ? (Math.floor(tOn * 40) % 2 ? 0.3 : 1) : 1) : 0
        const lit = flow * flick * clamp(0.35 + PL / 2, 0.35, 1)
        if (lit > 0) {
          glow(c, x1, yL, rL * 5, '#FDE68A', 0.55 * lit)
          c.save()
          c.globalCompositeOperation = 'lighter'
          rays(c, x1, yL, rL * 1.5, rL * (2.6 + lit * 0.8), 12, m.t * 0.15, rgba('#FDE68A', 0.28 * lit), 0.32)
          c.restore()
          dot(c, x1, yL, rL, radial(c, x1, yL, 0, rL, ['#FFFBEB', rgba('#FDE047', 0.9), rgba('#F59E0B', 0.6)]))
        }
        const rr = rL * Math.min(1, kL)
        c.strokeStyle = ink
        c.lineWidth = Math.max(1.2, u * 0.36)
        circle(c, x1, yL, rr)
        c.stroke()
        const d = rr * 0.7
        const xc = lit > 0.3 ? '#92400E' : ink
        line(c, x1 - d, yL - d, x1 + d, yL + d, xc, Math.max(1, u * 0.3))
        line(c, x1 - d, yL + d, x1 + d, yL - d, xc, Math.max(1, u * 0.3))
        text(c, `L  ${num4(RL)} Ω`, x1 - rL - u * 1.6, yL, { size: u * 1.7, weight: 800, fam: 'num', color: '#FFFFFF', align: 'right', a: clamp(kL) })
      }
      // 电表符号
      const sym = (x: number, y: number, ch: string, k: number): void => {
        if (k <= 0) return
        const r = rM * Math.min(1, k)
        dot(c, x, y, r, 'rgba(15,23,42,0.92)')
        c.strokeStyle = ink
        c.lineWidth = Math.max(1.2, u * 0.36)
        circle(c, x, y, r)
        c.stroke()
        text(c, ch, x, y + u * 0.1, { size: rM * 1.1, weight: 900, fam: 'num', color: '#FFFFFF', a: clamp(k) })
      }
      sym(xA, y1, 'A', kc(4))
      if (kv > 0.5) sym(xV, yL, 'V', kc(5))
      // 图例
      const kl = m.k(Tc + 0.6, 0.5)
      if (kl > 0) {
        const ly = y1 + u * 4.6
        const lx = x0 - u * 3.5
        arrowHead(c, lx + u * 1.2, ly, 0, u * 1.6, rgba(acc, kl))
        const w1 = text(c, '电流方向', lx + u * 2.8, ly, { size: u * 1.5, weight: 700, color: MUTED, align: 'left', a: kl })
        const ex = lx + u * 2.8 + w1 + u * 3
        glow(c, ex, ly, u * 1.3, '#60A5FA', 0.5 * kl)
        dot(c, ex, ly, u * 0.5, rgba('#BFDBFE', kl))
        text(c, '自由电子（定向移动方向与电流方向相反）', ex + u * 1.6, ly, { size: u * 1.5, weight: 700, color: MUTED, align: 'left', a: kl, maxW: x1 + u * 14 - ex })
      }
      // 电表读数面板
      const kp = m.k(0.9, 0.5)
      if (kp <= 0) return
      m.alpha(ka * kp)
      const mpX = m.P ? z.L : x1 + u * 19
      const mpW = m.P ? z.W : z.R - mpX
      const mpY = m.P ? y1 + u * 11 : y0 - u * 8
      const mpH = m.P ? m.h * 0.67 - mpY : chh + u * 16
      panel(c, mpX, mpY, mpW, mpH, acc, u)
      const mw = Math.min((mpW - u * 9) / 2, m.P ? u * 26 : u * 30)
      const mh = mw * 0.7
      const mgap = (mpW - mw * 2) / 3
      const kn = on ? spring(tOn, 7, 0.32) : 0
      const my = mpY + u * 4
      const meter = (mx: number, letter: string, val: number, ranges: number[], unit: string): void => {
        const range = ranges.find((r) => val <= r + 1e-9) ?? ranges[ranges.length - 1]
        card(c, mx, my, mw, mh, u * 1.2, lin(c, mx, my, mx, my + mh, ['#F8FAFC', '#DCE3EC']), { shadow: 'rgba(0,0,0,0.35)', blur: u * 1.6, oy: u * 0.4 })
        const pcx = mx + mw / 2
        const pcy = my + mh * 0.88
        const r = mw * 0.4
        const a0 = -Math.PI / 2 - 0.82
        const a1 = -Math.PI / 2 + 0.82
        c.strokeStyle = '#1E293B'
        c.lineWidth = Math.max(1, u * 0.16)
        c.beginPath()
        c.arc(pcx, pcy, r, a0, a1)
        c.stroke()
        for (let i = 0; i <= 30; i++) {
          const a = lerp(a0, a1, i / 30)
          const big = i % 10 === 0
          const l = big ? u * 1.5 : i % 5 === 0 ? u * 1.05 : u * 0.6
          const ca = Math.cos(a)
          const sa = Math.sin(a)
          line(c, pcx + ca * r, pcy + sa * r, pcx + ca * (r - l), pcy + sa * (r - l), '#1E293B', big ? Math.max(1, u * 0.22) : 1)
          if (big) text(c, num4((range * i) / 30), pcx + ca * (r - u * 3), pcy + sa * (r - u * 3), { size: u * 1.35, weight: 700, fam: 'num', color: '#0F172A' })
        }
        text(c, letter, pcx, pcy - r * 0.42, { size: u * 2.8, weight: 900, fam: 'num', color: '#0F172A' })
        text(c, `0–${num4(range)} ${unit}`, mx + mw - u * 1.1, my + u * 1.6, { size: u * 1.15, weight: 700, fam: 'num', color: '#64748B', align: 'right' })
        if (val > range + 1e-9) text(c, '超量程', pcx, my + mh * 0.3, { size: u * 1.3, weight: 800, color: '#DC2626' })
        const an = lerp(a0, a1, clamp(val / range, 0, 1.04) * kn)
        line(c, pcx, pcy, pcx + Math.cos(an) * r * 0.96, pcy + Math.sin(an) * r * 0.96, '#DC2626', Math.max(1.2, u * 0.28))
        dot(c, pcx, pcy, u * 0.8, '#0F172A')
      }
      meter(mpX + mgap, 'A', I, [0.6, 3], 'A')
      meter(mpX + mgap * 2 + mw, 'V', UL, [3, 15], 'V')
      const kr = m.k(Tc + 0.5, 0.5)
      if (kr <= 0) return
      const ry = my + mh + u * 2.6
      text(c, `I = ${I.toFixed(2)} A`, mpX + mgap + mw / 2, ry, { size: u * 2.1, weight: 800, fam: 'num', color: acc, a: kr })
      fx(c, `U_L = ${UL.toFixed(1)} V`, mpX + mgap * 2 + mw * 1.5, ry, { size: u * 2.1, weight: 800, fam: 'num', color: acc, a: kr })
      const fy = ry + u * 4.8
      const fo: TO = { size: u * 1.8, weight: 700, fam: 'num', color: '#FFFFFF', align: 'left', maxW: mpW - u * 7, a: kr }
      fx(c, `I = U / (R + R_L) = ${num4(U)} V / ${num4(R0 + RL)} Ω = ${I.toFixed(2)} A`, mpX + u * 3.5, fy, fo)
      if (!m.P) {
        fx(c, `U_L = I R_L = ${UL.toFixed(2)} V`, mpX + u * 3.5, fy + u * 4.4, fo)
        fx(c, `P_L = I^2 R_L = ${PL.toFixed(2)} W`, mpX + u * 3.5, fy + u * 8.8, fo)
        text(c, '串联电路中电流处处相等，总电压等于各部分电压之和', mpX + u * 3.5, fy + u * 13.6, { size: u * 1.55, weight: 600, color: MUTED, align: 'left', maxW: mpW - u * 7, a: kr })
      }
    }
  }),

  motion({
    id: 'sci-molecule',
    name: '分子球棍模型',
    cat: 'science',
    sec: 7,
    build: 2.4,
    note: '会转的 3D 球棍模型：按实测键长、键角搭出分子（水、二氧化碳、甲烷、氨、乙烯、乙醇、苯），原子按 CPK 配色（碳灰、氢白、氧红、氮蓝），单键 / 双键 / 苯环的大 π 键分开画，透视投影 + 前后遮挡排序；平面分子轻轻摆、立体分子整圈转。旁边是化学式、按原子量算出来的相对分子质量、空间构型和键角',
    params: [
      P.pick('mol', '分子', 'c2h5oh', [
        ['h2o', '水 H₂O'],
        ['co2', '二氧化碳 CO₂'],
        ['ch4', '甲烷 CH₄'],
        ['nh3', '氨 NH₃'],
        ['c2h4', '乙烯 C₂H₄'],
        ['c2h5oh', '乙醇 C₂H₅OH'],
        ['c6h6', '苯 C₆H₆']
      ]),
      P.text('text', '一句说明（留空用默认）', ''),
      P.accent(CYAN)
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', CYAN)
      const mol = MOLS[m.s('mol')] ?? MOLS.c2h5oh
      const ka = m.k(0, 0.4)
      if (ka <= 0) return
      m.alpha(ka)
      const R = m.P ? z.W * 0.33 : Math.min(m.h * 0.37, u * 37)
      const cx = m.P ? z.cx : m.w * 0.33
      const cy = m.P ? m.h * 0.31 : m.h * 0.5
      const n = mol.atoms.length
      let ox = 0
      let oy = 0
      let oz = 0
      for (const a of mol.atoms) {
        ox += a[1] / n
        oy += a[2] / n
        oz += a[3] / n
      }
      const base = mol.atoms.map((a): V3 => [a[1] - ox, a[2] - oy, a[3] - oz])
      const ext = Math.max(...base.map((p, i) => Math.hypot(p[0], p[1], p[2]) + ATOM[mol.atoms[i][0]][1]))
      const sc = (R * 0.76) / ext
      const D = ext * 4.2
      const t = m.t
      const ay = mol.spin === 'full' ? t * 0.55 + 0.5 : mol.spin === 'plate' ? t * 0.4 : Math.sin(t * 0.75) * 0.8
      const ax = mol.spin === 'full' ? -0.32 : mol.spin === 'plate' ? -0.95 : -0.18 + Math.sin(t * 0.5) * 0.1
      const pj = base.map((p) => {
        const q = rot3(p, ay, ax)
        const f = D / (D - q[2])
        return { x: cx + q[0] * sc * f, y: cy + q[1] * sc * f, z: q[2], f }
      })
      // 压暗底 + 转台
      c.fillStyle = radial(c, cx, cy, 0, R * 1.3, ['rgba(6,12,26,0.58)', 'rgba(6,12,26,0.4)', 'rgba(6,12,26,0)'])
      c.fillRect(cx - R * 1.3, cy - R * 1.3, R * 2.6, R * 2.6)
      glow(c, cx, cy, R, acc, 0.12)
      const kt = m.k(0.1, 0.6)
      if (kt > 0) {
        const ty = cy + R * 0.86
        c.save()
        c.translate(cx, ty)
        c.scale(1, 0.18)
        c.beginPath()
        c.arc(0, 0, R * 0.9, 0, TAU * E.io2(kt))
        c.restore()
        c.strokeStyle = rgba(acc, 0.4)
        c.lineWidth = Math.max(1, u * 0.2)
        c.stroke()
        for (let i = 0; i < 36; i++) {
          const a = (i / 36) * TAU + ay
          const front = Math.sin(a)
          dot(c, cx + Math.cos(a) * R * 0.9, ty + front * R * 0.9 * 0.18, Math.max(0.8, u * (i % 3 ? 0.18 : 0.32)), rgba(acc, (0.25 + 0.55 * (front + 1) * 0.5) * kt))
        }
      }
      // 画家算法：原子按深度排；半根键挂在自己那端的原子前面一点点画，原子球盖住键根
      const kAt = (i: number): number => m.k(0.25 + (i / n) * 0.9, 0.45, E.outBack)
      const stick = 0.09 * sc
      const items: Array<{ z: number; draw: () => void }> = []
      for (const [i, j, order] of mol.bonds) {
        for (const [a, b] of [
          [i, j],
          [j, i]
        ]) {
          items.push({
            z: pj[a].z - 1e-3,
            draw: () => {
              const kb = clamp(Math.min(kAt(a), kAt(b)) * 1.6 - 0.6)
              if (kb <= 0) return
              const A = pj[a]
              const B = pj[b]
              const mx = lerp(A.x, (A.x + B.x) / 2, kb)
              const my = lerp(A.y, (A.y + B.y) / 2, kb)
              const L = Math.hypot(B.x - A.x, B.y - A.y) || 1
              const nx = -(B.y - A.y) / L
              const ny = (B.x - A.x) / L
              const w = stick * (A.f + B.f)
              const col = ATOM[mol.atoms[a][0]][0]
              const one = (o: number, ww: number, dash: boolean): void => {
                if (dash) c.setLineDash([ww * 1.1, ww * 1.4])
                line(c, A.x + nx * o, A.y + ny * o, mx + nx * o, my + ny * o, shade(col, -0.32), ww)
                line(c, A.x + nx * (o - ww * 0.2), A.y + ny * (o - ww * 0.2), mx + nx * (o - ww * 0.2), my + ny * (o - ww * 0.2), rgba(shade(col, 0.45), 0.7), ww * 0.32)
                if (dash) c.setLineDash([])
              }
              c.lineCap = 'round'
              if (order === 2) {
                one(w * 0.72, w * 0.62, false)
                one(-w * 0.72, w * 0.62, false)
              } else if (order === 1.5) {
                // 苯环：实线 + 朝环心那侧的虚线（大 π 键）
                const side = (cx - (A.x + B.x) / 2) * nx + (cy - (A.y + B.y) / 2) * ny > 0 ? 1 : -1
                one(0, w, false)
                one(side * w * 1.2, w * 0.45, true)
              } else one(0, w, false)
              c.lineCap = 'butt'
            }
          })
        }
      }
      mol.atoms.forEach((a, i) => {
        items.push({
          z: pj[i].z,
          draw: () => {
            const k = kAt(i)
            if (k <= 0) return
            const q = pj[i]
            const [col, rad] = ATOM[a[0]]
            const depth = clamp((q.z / ext + 1) / 2)
            const r = rad * sc * q.f * k
            ball(c, q.x, q.y, r, shade(col, -0.28 * (1 - depth)))
            if (a[0] !== 'H' && r > u * 1.6) text(c, a[0], q.x, q.y + r * 0.04, { size: r * 0.72, weight: 800, fam: 'num', color: 'rgba(255,255,255,0.85)', a: clamp(k) })
          }
        })
      })
      items.sort((p, q) => p.z - q.z).forEach((it) => it.draw())
      // 信息面板
      const kc = m.k(1.2, 0.6)
      if (kc <= 0) return
      m.alpha(ka * kc)
      const mr = mol.atoms.reduce((s, a) => s + (MASS[SYM.indexOf(a[0])] ?? 0), 0)
      const els = Array.from(new Set(mol.atoms.map((a) => a[0])))
      const note = m.s('text').trim() || mol.note
      const rows: Array<[string, string]> = [['相对分子质量', mr.toFixed(2)], ...mol.rows]
      const dy = (1 - E.out3(kc)) * u * 4
      const legend = (x: number, y: number): void => {
        let lx = x
        for (const e of els) {
          ball(c, lx + u * 1.1, y, u * 1.1, ATOM[e][0])
          lx += u * 3 + text(c, `${e} ${ATOM[e][2]}`, lx + u * 3, y, { size: u * 1.55, weight: 700, color: MUTED, align: 'left' }) + u * 2.6
        }
      }
      if (m.P) {
        const x = z.L
        const y = cy + R + u * 4 + dy
        const pw = z.W
        const ph = m.h * 0.67 - y
        panel(c, x, y, pw, ph, acc, u)
        const nw = text(c, mol.n, x + u * 3.5, y + u * 5, { size: u * 3.8, weight: 900, color: '#FFFFFF', align: 'left' })
        fx(c, mol.f, x + u * 5.5 + nw, y + u * 5.2, { size: u * 3, weight: 800, fam: 'num', color: acc, align: 'left' })
        legend(x + pw * 0.56, y + u * 5)
        line(c, x + u * 3.5, y + u * 9, x + pw - u * 3.5, y + u * 9, 'rgba(255,255,255,0.1)', 1)
        const cw = (pw - u * 7) / 2
        rows.forEach(([k, v], i) => {
          const rx = x + u * 3.5 + (i % 2) * cw
          const ry = y + u * 12.4 + Math.floor(i / 2) * u * 6
          text(c, k, rx, ry, { size: u * 1.5, weight: 600, color: MUTED, align: 'left' })
          fx(c, v, rx, ry + u * 2.8, { size: u * 2.1, weight: 800, color: '#FFFFFF', align: 'left', maxW: cw - u * 2 })
        })
        text(c, note, x + u * 3.5, y + ph - u * 3, { size: u * 1.65, weight: 600, color: rgba(acc, 0.95), align: 'left', maxW: pw - u * 7 })
      } else {
        const x = m.w * 0.6
        const pw = z.R - x
        const ph = u * 50
        const y = cy - ph / 2 + dy
        panel(c, x, y, pw, ph, acc, u, true)
        text(c, mol.n, x + u * 4, y + u * 7, { size: u * 5, weight: 900, color: '#FFFFFF', align: 'left' })
        fx(c, mol.f, x + pw - u * 4, y + u * 7.2, { size: u * 4, weight: 800, fam: 'num', color: acc, align: 'right' })
        line(c, x + u * 4, y + u * 12, x + pw - u * 4, y + u * 12, rgba(acc, 0.4), Math.max(1, u * 0.2))
        rows.forEach(([k, v], i) => {
          const ry = y + u * 16.5 + i * u * 5.4
          text(c, k, x + u * 4, ry, { size: u * 1.8, weight: 600, color: MUTED, align: 'left' })
          fx(c, v, x + pw - u * 4, ry, { size: u * 2.2, weight: 800, color: '#FFFFFF', align: 'right', maxW: pw - u * 20 })
          if (i < rows.length - 1) line(c, x + u * 4, ry + u * 2.7, x + pw - u * 4, ry + u * 2.7, 'rgba(255,255,255,0.07)', 1)
        })
        para(c, note, x + u * 4, y + u * 39, { size: u * 1.85, weight: 600, color: rgba(acc, 0.95), align: 'left', maxW: pw - u * 8, lines: 2, lh: 1.45 })
        legend(x + u * 4, y + ph - u * 3.6)
      }
    }
  }),

  motion({
    id: 'sci-phase',
    name: '物态变化',
    cat: 'science',
    sec: 9.5,
    build: 7.6,
    note: '冰 → 水 → 水蒸气的加热曲线：横轴按吸收的热量画（冰的比热容是水的一半，所以冰升温快一倍；熔化平台按 334 kJ/kg 的熔化热算长度，沸腾段 2260 kJ/kg 太长做了截断），光标沿曲线走；旁边的密闭容器里水分子同步变化——整齐振动的冰晶格从外向里瓦解成挤在一起流动的液体，再变成四处乱撞的气体，温度计和状态说明实时跟着变',
    params: [P.text('text', '标题', '水的三态变化'), P.accent(CYAN)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', CYAN)
      const ka = m.k(0, 0.4)
      if (ka <= 0) return
      m.alpha(ka)
      // 横轴（吸收的热量）分段：冰 −40→0 °C、熔化、水 0→100 °C、沸腾（截断）、水蒸气 100→140 °C
      const SEGW = [0.55, 2.19, 2.75, 2.2, 0.52]
      const SEGT: Array<[number, number]> = [[-40, 0], [0, 0], [0, 100], [100, 100], [100, 140]]
      const xs = [0]
      for (const w of SEGW) xs.push(xs[xs.length - 1] + w)
      const tot = xs[5]
      const segOf = (x: number): number => {
        let i = 0
        while (i < 4 && x > xs[i + 1]) i++
        return i
      }
      const tempAt = (x: number): number => {
        const i = segOf(x)
        return lerp(SEGT[i][0], SEGT[i][1], clamp((x - xs[i]) / SEGW[i]))
      }
      const tau = clamp((m.T - 1.1) / 6.2) * tot
      const si = segOf(tau)
      const temp = tempAt(tau)
      const fm = clamp((tau - xs[1]) / SEGW[1])
      const fb = clamp((tau - xs[3]) / SEGW[3])
      // 面板 + 曲线区
      const px = z.L
      const pw = z.W
      const py = m.P ? m.h * 0.165 : m.h * 0.14
      const ph = m.P ? m.h * 0.505 : m.h * 0.72
      panel(c, px, py, pw, ph, acc, u)
      text(c, m.s('text'), px + u * 3.5, py + u * 4.4, { size: u * 2.8, weight: 900, color: '#FFFFFF', align: 'left', maxW: pw * 0.5 })
      text(c, '1 个标准大气压 · 1 kg 冰', px + pw - u * 3.5, py + u * 4.4, { size: u * 1.6, weight: 700, color: MUTED, align: 'right' })
      const gx = px + u * 9
      const gy = py + u * 11
      const gw = m.P ? pw - u * 13 : pw * 0.55
      const gh = m.P ? ph * 0.42 : ph - u * 20
      const X = (q: number): number => gx + (q / tot) * gw
      const Y = (T: number): number => gy + gh - ((T + 40) / 180) * gh
      const kg = m.k(0.2, 0.6)
      for (const i of [1, 3]) fillRR(c, X(xs[i]), gy, X(xs[i + 1]) - X(xs[i]), gh, 0, rgba(acc, (si === i && tau > 0 ? 0.11 : 0.05) * kg))
      for (let T = -40; T <= 140; T += 20) {
        const key = T === 0 || T === 100
        line(c, gx, Y(T), gx + gw, Y(T), `rgba(148,163,184,${(key ? 0.3 : 0.1) * kg})`, 1, key ? [u * 0.5, u * 0.5] : undefined)
        text(c, T < 0 ? `−${-T}` : String(T), gx - u * 1.2, Y(T), { size: u * 1.35, weight: 700, fam: 'num', color: key ? '#FFFFFF' : MUTED, align: 'right', a: kg })
      }
      const axc = rgba('#E2E8F0', 0.85 * kg)
      line(c, gx, gy + gh, gx + gw + u * 2, gy + gh, axc, Math.max(1, u * 0.22))
      line(c, gx, gy + gh, gx, gy - u * 2, axc, Math.max(1, u * 0.22))
      arrowHead(c, gx + gw + u * 2.4, gy + gh, 0, u * 1.3, axc)
      arrowHead(c, gx, gy - u * 2.4, -Math.PI / 2, u * 1.3, axc)
      text(c, '温度 / °C', gx + u * 1.5, gy - u * 2.2, { size: u * 1.4, weight: 700, color: MUTED, align: 'left', a: kg })
      text(c, '吸收的热量（加热时间）→', m.P ? gx : gx + gw, gy + gh + u * 4.8, { size: u * 1.4, weight: 700, color: MUTED, align: m.P ? 'left' : 'right', a: kg })
      const STATE = ['固态', '固液共存', '液态', '液气共存', '气态']
      for (let i = 0; i < 5; i++) {
        const narrow = X(xs[i + 1]) - X(xs[i]) < u * 7
        text(c, narrow ? STATE[i][0] : STATE[i], (X(xs[i]) + X(xs[i + 1])) / 2, gy + gh + u * 2.1, { size: u * 1.3, weight: 700, color: si === i && tau > 0 ? acc : MUTED, a: kg })
      }
      // 曲线：沸腾段中间截断
      const V = [-40, 0, 0, 100, 100, 140]
      const brk = xs[3] + SEGW[3] / 2
      const bgap = (tot * u * 1.2) / gw
      const pts = (a: number, b: number): Pt[] => {
        if (b <= a) return []
        const out: Pt[] = [[X(a), Y(tempAt(a))]]
        for (let i = 1; i < 5; i++) if (xs[i] > a && xs[i] < b) out.push([X(xs[i]), Y(V[i])])
        out.push([X(b), Y(tempAt(b))])
        return out
      }
      const kc0 = m.k(0.5, 0.6)
      if (kc0 > 0) {
        c.save()
        c.setLineDash([u * 0.6, u * 0.8])
        polyline(c, pts(0, brk - bgap), kc0, rgba(acc, 0.3), Math.max(1, u * 0.25))
        polyline(c, pts(brk + bgap, tot), kc0, rgba(acc, 0.3), Math.max(1, u * 0.25))
        c.restore()
      }
      for (const p of [pts(0, Math.min(tau, brk - bgap)), tau > brk + bgap ? pts(brk + bgap, tau) : []]) {
        if (p.length < 2) continue
        polyline(c, p, 1, rgba(acc, 0.25), u * 1.4)
        polyline(c, p, 1, acc, Math.max(1.5, u * 0.45))
      }
      for (const yy of [Y(100), gy + gh]) for (const s of [-1, 1]) line(c, X(brk) + s * u * 0.9 - u * 0.5, yy + u * 1.1, X(brk) + s * u * 0.9 + u * 0.5, yy - u * 1.1, rgba('#FFFFFF', 0.8 * kg), Math.max(1, u * 0.22))
      const kl = m.k(0.9, 0.5)
      if (kl > 0) {
        for (const [i, title, T] of [[1, '熔化 · 0 °C', 0], [3, '沸腾 · 100 °C', 100]] as Array<[number, string, number]>) {
          const x = (X(xs[i]) + X(xs[i + 1])) / 2
          text(c, title, x, Y(T) - u * 2.4, { size: u * 1.7, weight: 800, color: si === i && tau > 0 ? '#FFFFFF' : 'rgba(255,255,255,0.75)', a: kl })
          text(c, '吸热 · 温度不变', x, gy + u * 2, { size: u * 1.3, weight: 700, color: rgba(acc, 0.85), a: kl })
        }
        if (m.P) text(c, '* 沸腾段已截断', gx + measure(c, '吸收的热量（加热时间）→', { size: u * 1.4, weight: 700 }) + u * 2.5, gy + gh + u * 4.8, { size: u * 1.25, weight: 600, color: 'rgba(226,232,240,0.5)', align: 'left', a: kl })
        else text(c, '* 沸腾段（2260 kJ/kg）横轴已截断', gx, py + ph - u * 2.6, { size: u * 1.25, weight: 600, color: 'rgba(226,232,240,0.5)', align: 'left', a: kl })
      }
      if (tau > 0) {
        const xq = X(tau)
        const yq = Y(temp)
        line(c, xq, yq, xq, gy + gh, rgba('#FFFFFF', 0.35), 1, [u * 0.4, u * 0.5])
        glow(c, xq, yq, u * 3.4, acc, 0.6)
        dot(c, xq, yq, u * 0.9, '#FFFFFF')
      }
      // 密闭容器里的水分子
      const kb = m.k(0.6, 0.6)
      if (kb <= 0) return
      m.alpha(ka * kb)
      const bx = m.P ? px + u * 4 : gx + gw + u * 9
      const bw = m.P ? pw * 0.6 : (px + pw - u * 4 - bx) * 0.68
      const by = m.P ? gy + gh + u * 9 : gy
      const bh = m.P ? py + ph - u * 8.5 - by : Math.min(bw * 1.15, gh - u * 12)
      const pr = Math.min(bw / 26, bh / 13)
      const sp = pr * 2.6
      const t = m.t
      const spd = Math.sqrt((temp + 273) / 373)
      const vib = pr * (0.05 + 0.15 * clamp((temp + 40) / 40))
      fillRR(c, bx, by, bw, bh, u * 1.2, 'rgba(148,163,184,0.08)')
      const N = 30
      const mols: Array<[number, number, number, number]> = []
      let liq = 0
      for (let i = 0; i < N; i++) {
        const col = i % 6
        const row = Math.floor(i / 6)
        const sx = bx + bw / 2 + (col - 2.5 + (row % 2 ? 0.25 : -0.25)) * sp + Math.sin(t * 9 + i * 1.7) * vib
        const sy = by + bh - pr * 1.8 - row * sp * 0.87 + Math.cos(t * 11 + i * 2.3) * vib
        // 晶格从外向里瓦解；沸腾时随机位置汽化
        const oL = (1 - clamp(Math.hypot(col - 2.5, row - 2) / 3.2)) * 0.55 + hash(i, 41) * 0.27
        const wl = clamp((fm - oL) / 0.18)
        const lc = i % 10
        const lr = Math.floor(i / 10)
        const wig = 0.6 + clamp((temp + 40) / 180)
        const lx = bx + pr * 1.8 + (lc + (lr % 2 ? 0.5 : 0)) * ((bw - pr * 3.6) / 10.5) + Math.sin(t * 0.9 * wig + hash(i, 5) * 20) * pr * 0.9
        const ly = by + bh - pr * 1.6 - lr * pr * 2.25 + Math.cos(t * 1.1 * wig + hash(i, 6) * 30) * pr * 0.45
        const wg = clamp((fb - hash(i, 43) * 0.82) / 0.18)
        const gxp = bx + pr + bounce(hash(i, 7) * 2 + t * (0.35 + 0.45 * hash(i, 8)) * spd) * (bw - 2 * pr)
        const gyp = by + pr + bounce(hash(i, 9) * 2 + t * (0.3 + 0.4 * hash(i, 10)) * spd) * (bh - 2 * pr)
        const phi = lerp(lerp((i % 2 ? 0.5 : -0.5) + Math.sin(t * 7 + i) * 0.1, hash(i, 11) * TAU + t * (0.6 + hash(i, 12)), wl), hash(i, 13) * TAU + t * (2.5 + 2 * hash(i, 14)), wg)
        liq += wl * (1 - wg)
        mols.push([lerp(lerp(sx, lx, wl), gxp, wg), lerp(lerp(sy, ly, wl), gyp, wg), phi, (1 - wl) * (1 - wg)])
      }
      c.save()
      c.beginPath()
      c.rect(bx, by, bw, bh)
      c.clip()
      // 水面（液体越多越明显）
      const lf = liq / N
      if (lf > 0.02) {
        const top = by + bh - pr * 1.6 - pr * 2.25 * 2 - pr * 1.6
        const wave: Pt[] = []
        for (let i = 0; i <= 24; i++) wave.push([bx + (bw * i) / 24, top + Math.sin(i * 0.8 + t * 2.4) * pr * 0.25])
        c.beginPath()
        wave.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
        c.lineTo(bx + bw, by + bh)
        c.lineTo(bx, by + bh)
        c.closePath()
        c.fillStyle = lin(c, 0, top, 0, by + bh, [rgba('#38BDF8', 0.22 * lf), rgba('#0EA5E9', 0.32 * lf)])
        c.fill()
        polyline(c, wave, 1, rgba('#BAE6FD', 0.6 * lf), Math.max(1, u * 0.2))
      }
      // 冰晶格里相邻分子之间的连线（氢键示意）
      for (let i = 0; i < N; i++) {
        for (const j of [i + 1, i + 6]) {
          if (j >= N || (j === i + 1 && j % 6 === 0)) continue
          const a = Math.min(mols[i][3], mols[j][3])
          if (a > 0.05) line(c, mols[i][0], mols[i][1], mols[j][0], mols[j][1], rgba('#BAE6FD', 0.32 * a), Math.max(1, u * 0.12), [u * 0.3, u * 0.3])
        }
      }
      for (const [x, y, phi] of mols) {
        for (const s of [-1, 1]) {
          const a = phi + Math.PI / 2 + s * 0.91
          ball(c, x + Math.cos(a) * pr, y + Math.sin(a) * pr, pr * 0.56, '#F1F5F9')
        }
        ball(c, x, y, pr, '#F87171')
      }
      c.restore()
      strokeRR(c, bx, by, bw, bh, u * 1.2, 'rgba(226,232,240,0.55)', Math.max(1, u * 0.25))
      // 加热板
      const heat = 0.45 + 0.35 * Math.sin(t * 5) * Math.sin(t * 3.1)
      glow(c, bx + bw / 2, by + bh + u * 1.2, bw * 0.45, '#F97316', 0.35 * heat)
      fillRR(c, bx + bw * 0.08, by + bh + u * 0.7, bw * 0.84, u * 1, u * 0.5, lin(c, bx, 0, bx + bw, 0, ['#9A3412', '#F97316', '#FDBA74', '#F97316', '#9A3412']))
      // 温度计
      const tx = bx + bw + (m.P ? u * 10 : u * 8)
      const ty0 = by + u * 1.5
      const ty1 = by + bh - u * 2.5
      fillRR(c, tx - u * 0.9, ty0, u * 1.8, ty1 - ty0 + u, u * 0.9, 'rgba(226,232,240,0.12)')
      strokeRR(c, tx - u * 0.9, ty0, u * 1.8, ty1 - ty0 + u, u * 0.9, 'rgba(226,232,240,0.5)', 1)
      const lvl = (T: number): number => lerp(ty1, ty0 + u * 0.8, clamp((T + 40) / 180))
      fillRR(c, tx - u * 0.45, lvl(temp), u * 0.9, ty1 - lvl(temp) + u * 1.2, u * 0.45, '#EF4444')
      dot(c, tx, ty1 + u * 1.6, u * 1.5, '#EF4444')
      c.strokeStyle = 'rgba(226,232,240,0.5)'
      c.lineWidth = 1
      circle(c, tx, ty1 + u * 1.6, u * 1.5)
      c.stroke()
      for (const T of [-40, 0, 100, 140]) {
        line(c, tx + u * 1.1, lvl(T), tx + u * 1.9, lvl(T), MUTED, 1)
        text(c, T < 0 ? `−${-T}` : String(T), tx + u * 2.3, lvl(T), { size: u * 1.15, weight: 700, fam: 'num', color: MUTED, align: 'left' })
      }
      text(c, `${temp < -0.05 ? '−' : ''}${Math.abs(temp).toFixed(1)} °C`, tx, by - u * 2.4, { size: u * 2.2, weight: 800, fam: 'num', color: '#FFFFFF' })
      // 状态说明
      const NAME = ['固态（冰）', '固液共存', '液态（水）', '液气共存', '气态（水蒸气）']
      const DESC = ['分子排列整齐，只在平衡位置附近振动', '晶格从外向里逐渐瓦解', '分子挨得很近，但能相互滑动', '液体内部和表面同时剧烈汽化', '分子间距很大，向各个方向高速运动']
      const ly = by + bh + u * 3.6
      const pwid = pill(c, NAME[si], bx, ly, { size: u * 1.7, bg: rgba(acc, 0.18), color: acc, weight: 800, align: 'left', stroke: rgba(acc, 0.5) })
      if (m.P) text(c, DESC[si], bx + pwid + u * 2, ly, { size: u * 1.45, weight: 700, color: '#FFFFFF', align: 'left', maxW: px + pw - u * 4 - (bx + pwid + u * 2) })
      else para(c, DESC[si], bx, ly + u * 4.2, { size: u * 1.6, weight: 700, color: '#FFFFFF', align: 'left', maxW: px + pw - u * 4 - bx, lines: 2, lh: 1.45 })
    }
  }),

  motion({
    id: 'sci-equation',
    name: '化学方程式配平',
    cat: 'science',
    sec: 8,
    build: 5,
    note: '输入一个没配平的化学方程式（比如 C2H5OH + O2 = CO2 + H2O），程序按原子守恒列方程组自动解出最小整数系数；画面上先写成教材里未配平时的「—」，系数按「先配复杂分子」的顺序一个个弹进去，下面的原子个数表跟着滚动、各元素逐个变成 ✓，最后短线变成等号、写上反应条件，盖上「已配平」。支持括号（Ca(OH)2、Fe2(SO4)3）和气体 / 沉淀符号',
    params: [P.text('eq', '化学方程式（不用写系数）', 'C2H5OH + O2 = CO2 + H2O'), P.text('cond', '反应条件', '点燃'), P.text('text', '标题', '化学方程式配平'), P.accent(MINT)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', MINT)
      const ka = m.k(0, 0.4)
      if (ka <= 0) return
      m.alpha(ka)
      const sides = m
        .s('eq')
        .split(/=|→|->|⟶|＝|—/)
        .map((s) => s.trim())
        .filter(Boolean)
      const side = (s: string): string[] =>
        s
          .split(/\+|＋/)
          .map((x) => x.trim().replace(/^\d+\s*/, ''))
          .filter(Boolean)
      const Ls = sides.length >= 2 ? side(sides[0]) : []
      const Rs = sides.length >= 2 ? side(sides[sides.length - 1]) : []
      const sp = [...Ls, ...Rs]
      const nL = Ls.length
      const SA = sp.map(atomsOf)
      const sol = balanceEq(SA.slice(0, nL), SA.slice(nL))
      const coef = sol ?? sp.map(() => 1)
      const size = (j: number): number => Object.values(SA[j]).reduce((p, q) => p + q, 0)
      // 先配原子多的分子（观察法的顺序）
      const order = sp
        .map((_, j) => j)
        .filter((j) => coef[j] > 1)
        .sort((a, b) => size(b) - size(a))
      const T1 = 1.9
      const step = 0.8
      const kc = (j: number): number => {
        const r = order.indexOf(j)
        return r < 0 ? 0 : m.k(T1 + r * step, 0.45, E.outBack)
      }
      const kd = sol ? m.k(T1 + order.length * step - 0.2, 0.6) : 0
      const els = Array.from(new Set(SA.flatMap((s) => Object.keys(s))))
      // 面板
      const pw = m.P ? z.W : Math.min(u * 140, z.W)
      const rh = m.P ? u * 6.4 : u * 6
      const eqY = m.P ? u * 16 : u * 17.5
      const tabY = eqY + u * 11
      const ph = tabY + u * 4 + els.length * rh + u * 8
      const px = z.cx - pw / 2
      const py = m.P ? m.h * 0.42 - ph / 2 : (m.h - ph) / 2
      panel(c, px, py, pw, ph, acc, u)
      text(c, m.s('text'), px + u * 3.5, py + u * 4.4, { size: u * 2.8, weight: 900, color: '#FFFFFF', align: 'left', maxW: pw * 0.6 })
      if (!sol && sp.length) pill(c, '没法自动配平，检查一下化学式', px + pw - u * 3.5, py + u * 4.4, { size: u * 1.5, bg: rgba(CORAL, 0.18), color: CORAL, weight: 800, align: 'right' })
      // 方程式：系数弹进来时把后面的化学式往后推
      const s0 = m.P ? u * 4.6 : u * 5.6
      const fo = (s: number): TO => ({ size: s, weight: 800, fam: 'num' })
      const widthAt = (s: number, kk: (j: number) => number): number => {
        let w = 0
        sp.forEach((f, j) => {
          if (j === nL) w += s * 2.8
          else if (j > 0) w += measure(c, ' + ', fo(s))
          if (coef[j] > 1) w += measure(c, String(coef[j]), fo(s)) * kk(j)
          w += fxW(c, f, fo(s))
        })
        return w
      }
      const full = widthAt(s0, () => 1)
      const s = full > pw - u * 8 ? (s0 * (pw - u * 8)) / full : s0
      let x = z.cx - widthAt(s, (j) => clamp(kc(j))) / 2
      const ey = py + eqY
      const kin = m.k(0.3, 0.8)
      sp.forEach((f, j) => {
        const ki = clamp(kin * (sp.length + 1) - j)
        if (j === nL) {
          // 未配平写「—」，配平后变成「=」并写上条件
          const aw = s * 2.8
          const x0 = x + s * 0.35
          const x1 = x + aw - s * 0.35
          const gap = s * 0.13 * kd
          const lw = Math.max(1.5, s * 0.07)
          line(c, x0, ey - gap, x1, ey - gap, rgba('#FFFFFF', 0.9 * ki), lw)
          if (kd > 0) line(c, x0, ey + gap, lerp(x0, x1, kd), ey + gap, '#FFFFFF', lw)
          const cond = m.s('cond').trim()
          if (cond) text(c, cond, (x0 + x1) / 2, ey - s * 0.64, { size: s * 0.36, weight: 800, color: acc, a: kd, maxW: aw })
          x += aw
        } else if (j > 0) {
          text(c, ' + ', x, ey, { ...fo(s), color: MUTED, align: 'left', a: ki })
          x += measure(c, ' + ', fo(s))
        }
        if (coef[j] > 1) {
          const k = kc(j)
          const cw = measure(c, String(coef[j]), fo(s)) * clamp(k)
          if (k > 0) {
            const flash = 1 - m.k(T1 + order.indexOf(j) * step + 0.15, 0.6)
            if (flash > 0) glow(c, x + cw / 2, ey, s * 1.1, acc, 0.45 * flash)
            c.save()
            c.translate(x + cw / 2, ey)
            c.scale(Math.max(0.01, k), Math.max(0.01, k))
            text(c, String(coef[j]), 0, 0, { ...fo(s), color: acc })
            c.restore()
          }
          x += cw
        }
        x += fx(c, f, x, ey, { ...fo(s), color: '#FFFFFF', align: 'left', a: ki })
      })
      // 原子个数表
      const tx = px + u * 3.5
      const tw = pw - u * 7
      const ty = py + tabY
      const colX = [tx + u, tx + tw * 0.34, tx + tw * 0.64, tx + tw - u * 3]
      const kt = m.k(1.1, 0.5)
      if (kt <= 0) return
      const hd: TO = { size: u * 1.5, weight: 700, color: MUTED, a: kt }
      text(c, '元素', colX[0], ty, { ...hd, align: 'left' })
      text(c, '反应物中的原子', colX[1], ty, { ...hd, align: 'left' })
      text(c, '生成物中的原子', colX[2], ty, { ...hd, align: 'left' })
      text(c, '守恒', colX[3], ty, hd)
      line(c, tx, ty + u * 2.2, tx + tw, ty + u * 2.2, rgba('#FFFFFF', 0.12 * kt), 1)
      const eff = (j: number): number => lerp(1, coef[j], clamp(kc(j)))
      const dotW = u * 1.5
      const maxDots = Math.max(0, Math.floor((tw * 0.3 - u * 5) / dotW))
      els.forEach((e, r) => {
        const kr = clamp(kt * (els.length + 2) - r)
        if (kr <= 0) return
        const y = ty + u * 4 + r * rh + rh / 2 - u
        let lc = 0
        let rc = 0
        sp.forEach((_, j) => {
          if (j < nL) lc += eff(j) * (SA[j][e] ?? 0)
          else rc += eff(j) * (SA[j][e] ?? 0)
        })
        lc = Math.round(lc)
        rc = Math.round(rc)
        const ac = atomCol(e)
        ball(c, colX[0] + u * 1.2, y, u * 1.2 * kr, ac)
        const ew = text(c, e, colX[0] + u * 3.4, y, { size: u * 2.1, weight: 800, fam: 'num', color: '#FFFFFF', align: 'left', a: kr })
        const zi = SYM.indexOf(e)
        if (zi >= 0) text(c, CNAME[zi], colX[0] + u * 4.2 + ew, y, { size: u * 1.5, weight: 600, color: MUTED, align: 'left', a: kr })
        const cell = (cx0: number, v: number, other: number): void => {
          text(c, String(v), cx0, y, { size: u * 2.3, weight: 800, fam: 'num', color: v === other ? '#FFFFFF' : '#FCA5A5', align: 'left', a: kr })
          if (v <= maxDots) for (let q = 0; q < v; q++) dot(c, cx0 + u * 4.4 + q * dotW, y, u * 0.55, rgba(ac, 0.9 * kr))
        }
        cell(colX[1], lc, rc)
        cell(colX[2], rc, lc)
        if (lc === rc) check(c, colX[3], y, u * 2.4, kr, '#34D399', u * 0.42)
        else cross(c, colX[3], y, u * 2, kr, '#F87171', u * 0.4)
        if (r < els.length - 1) line(c, tx, y + rh / 2, tx + tw, y + rh / 2, rgba('#FFFFFF', 0.06 * kr), 1)
      })
      text(c, '质量守恒定律：化学反应前后，原子的种类、数目和质量都不变', z.cx, py + ph - u * 3.2, { size: u * 1.55, weight: 600, color: MUTED, maxW: pw - u * 8, a: kt })
      // 「已配平」章
      if (kd > 0) {
        c.save()
        c.translate(px + pw - u * 11, py + u * 4.6)
        c.rotate(-0.08)
        const sk = E.outBack(kd)
        c.scale(sk, sk)
        fillRR(c, -u * 7, -u * 2.1, u * 14, u * 4.2, u * 0.8, rgba(acc, 0.12))
        strokeRR(c, -u * 7, -u * 2.1, u * 14, u * 4.2, u * 0.8, acc, Math.max(1, u * 0.3))
        check(c, -u * 4.2, 0, u * 2.2, 1, acc, u * 0.38)
        text(c, '已配平', u * 1.3, 0, { size: u * 1.9, weight: 900, color: acc })
        c.restore()
      }
    }
  }),

  motion({
    id: 'sci-earth',
    name: '地球圈层',
    cat: 'science',
    sec: 9,
    build: 4.4,
    note: '剖开的地球：带经纬网的地球慢慢转，一块扇形剖面像切蛋糕一样打开，露出地壳、地幔、外核、内核（半径按真实深度比例画，地壳太薄按示意加厚），外核里的铁镍熔体在流动；引线逐层标出深度和物质状态，剖面边上标莫霍界面 / 古登堡界面。旁边是教材那张「地震波波速与地球内部圈层」图：纵波 P 进地核时速度骤降，横波 S 到古登堡界面就消失——外核是液态的证据',
    params: [P.text('text', '标题', '地球的内部圈层'), P.accent(AMBER)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', AMBER)
      const ka = m.k(0, 0.4)
      if (ka <= 0) return
      m.alpha(ka)
      const R = m.P ? u * 23 : Math.min(m.h * 0.34, u * 34)
      const cx = m.P ? z.L + R + u * 1.5 : m.w * 0.24
      const cy = m.P ? m.h * 0.32 : m.h * 0.53
      text(c, m.s('text'), m.P ? z.cx : z.L, m.P ? m.h * 0.135 : m.h * 0.11, { size: u * 4, weight: 900, color: '#FFFFFF', align: m.P ? 'center' : 'left', shadow: HALO, blur: u * 1.2, maxW: z.W, a: m.k(0.1, 0.5) })
      const rr = R * E.outBack(m.k(0, 0.7))
      if (rr <= 1) return
      // 地球：海洋 + 经纬网（慢慢转）+ 大气辉光
      glow(c, cx, cy, rr * 1.32, '#38BDF8', 0.22)
      c.fillStyle = radial(c, cx - rr * 0.35, cy - rr * 0.38, rr * 0.05, rr * 1.05, ['#2B7FD0', '#0E3F78', '#061A35'])
      circle(c, cx, cy, rr)
      c.fill()
      const spin = m.t * 0.12
      const grid = (pts: V3[]): void => {
        let run: Pt[] = []
        const flush = (): void => {
          if (run.length > 1) polyline(c, run, 1, 'rgba(147,197,253,0.3)', 1)
          run = []
        }
        for (const p of pts) {
          const q = rot3(p, spin, -0.32)
          if (q[2] > 0) run.push([cx + q[0] * rr, cy + q[1] * rr])
          else flush()
        }
        flush()
      }
      const sph = (phi: number, lam: number): V3 => [Math.cos(phi) * Math.sin(lam), -Math.sin(phi), Math.cos(phi) * Math.cos(lam)]
      for (let k = 0; k < 12; k++) grid(Array.from({ length: 33 }, (_, i) => sph(-Math.PI / 2 + (i / 32) * Math.PI, (k / 12) * TAU)))
      for (const d of [-60, -30, 0, 30, 60]) grid(Array.from({ length: 49 }, (_, i) => sph((d * Math.PI) / 180, (i / 48) * TAU)))
      c.strokeStyle = 'rgba(125,211,252,0.55)'
      c.lineWidth = Math.max(1, u * 0.3)
      circle(c, cx, cy, rr)
      c.stroke()
      // 剖面：扇形从顶上顺时针切开
      const kO = m.k(0.8, 1.1, E.io3)
      const a0 = -Math.PI / 2
      const a1 = a0 + (Math.PI / 2) * kO
      const LAY: Array<[number, number, string]> = [
        [1, 0.955, '#A8875F'],
        [0.955, 0.895, '#FB923C'],
        [0.895, 0.545, '#EA580C'],
        [0.545, 0.192, '#FBBF24'],
        [0.192, 0, '#FEF3C7']
      ]
      const sector = (r: number): void => {
        c.beginPath()
        c.moveTo(cx, cy)
        c.arc(cx, cy, r, a0, a1)
        c.closePath()
      }
      if (kO > 0.002) {
        for (const [ro, ri, col] of LAY) {
          sector(rr * ro)
          c.fillStyle = radial(c, cx, cy, rr * ri, rr * ro, [shade(col, 0.22), col, shade(col, -0.22)])
          c.fill()
        }
        // 外核熔体流动 + 内核辉光
        c.save()
        sector(rr * 0.545)
        c.clip()
        c.globalCompositeOperation = 'lighter'
        c.lineWidth = Math.max(1, u * 0.35)
        c.lineCap = 'round'
        for (let q = 0; q < 7; q++) {
          const off = fract(m.t * 0.07 * (q % 2 ? 1 : -1) + hash(q, 3)) * TAU
          c.strokeStyle = 'rgba(255,247,174,0.18)'
          c.beginPath()
          c.arc(cx, cy, rr * (0.23 + q * 0.045), off, off + 0.6)
          c.stroke()
        }
        c.lineCap = 'butt'
        c.restore()
        c.save()
        sector(rr * 0.6)
        c.clip()
        glow(c, cx, cy, rr * 0.42, '#FFFBEB', 0.7)
        c.restore()
        for (const f of [0.955, 0.895, 0.545, 0.192]) {
          c.strokeStyle = 'rgba(255,255,255,0.35)'
          c.lineWidth = 1
          c.beginPath()
          c.arc(cx, cy, rr * f, a0, a1)
          c.stroke()
        }
        const edge = 'rgba(255,255,255,0.75)'
        line(c, cx, cy, cx, cy - rr, edge, Math.max(1, u * 0.25))
        line(c, cx, cy, cx + Math.cos(a1) * rr, cy + Math.sin(a1) * rr, edge, Math.max(1, u * 0.25))
      }
      // 剖面竖边上的界面深度
      const kB = m.k(1.7, 0.6)
      if (kB > 0) {
        const B: Array<[number, string]> = [
          [0.955, '33 km · 莫霍界面'],
          [0.545, '2900 km · 古登堡界面'],
          [0.192, '5150 km'],
          [0, '6371 km · 地心']
        ]
        B.forEach(([f, s], i) => {
          const kk = clamp(kB * 4 - i * 0.6)
          if (kk <= 0) return
          const y = cy - rr * f
          line(c, cx - u * 1.2, y, cx + u * 0.6, y, rgba('#FFFFFF', 0.9 * kk), Math.max(1, u * 0.25))
          pill(c, s, cx - u * 1.8, y, { size: u * 1.35, bg: 'rgba(8,14,28,0.88)', color: '#FFFFFF', weight: 700, align: 'right', a: kk })
        })
      }
      // 引线标注（右侧垫一块深色底）
      const CL: Array<[number, number, string, string, string]> = [
        [-1.12, 0.978, '地壳', '平均厚约 17 km · 岩石', '#D6B88A'],
        [-0.78, 0.74, '地幔', '33–2900 km · 上部有软流层', '#FB923C'],
        [-0.46, 0.37, '外核', '2900–5150 km · 液态铁镍', '#FBBF24'],
        [-0.22, 0.1, '内核', '5150–6371 km · 固态铁镍', '#FEF3C7']
      ]
      const cs = m.P ? u * 2.1 : u * 2.4
      const kx = cx + R + u * 4
      const ky0 = cy - R * 0.9
      const gapY = R * 0.36
      const k0 = m.k(1.9, 0.5)
      if (k0 > 0) {
        const tw = Math.max(...CL.map(([, , t, s]) => Math.max(measure(c, t, { size: cs, weight: 800 }), measure(c, s, { size: cs * 0.72, weight: 600 }))))
        m.alpha(ka * k0)
        glass(c, kx - u * 1.5, ky0 - cs * 2.2, tw + cs * 1.6 + u * 3, gapY * 3 + cs * 4.2, u * 1.2, { tint: NAVY, a: 0.72 })
        m.alpha(ka)
      }
      CL.forEach(([a, f, title, sub, col], i) => {
        const k = m.k(1.9 + i * 0.32, 0.9)
        if (k <= 0) return
        callout(c, cx + Math.cos(a) * rr * f, cy + Math.sin(a) * rr * f, kx, ky0 + i * gapY, title, k, { color: col, size: cs, sub, side: 1 })
      })
      text(c, '* 地壳厚度按示意放大', cx, cy + R + u * 3.2, { size: u * 1.3, weight: 600, color: 'rgba(226,232,240,0.6)', shadow: HALO, blur: u * 0.6, a: kB })
      // 地震波波速图
      const kC = m.k(2.6, 0.6)
      if (kC <= 0) return
      m.alpha(ka * kC)
      const vert = !m.P
      const qx = m.P ? z.L : m.w * 0.665
      const qw = m.P ? z.W : z.R - qx
      const qy = m.P ? cy + R + u * 6 : m.h * 0.15
      const qh = m.P ? m.h * 0.67 - qy : m.h * 0.75
      panel(c, qx, qy, qw, qh, acc, u)
      text(c, '地震波波速与圈层', qx + u * 3, qy + u * 4, { size: u * 2.1, weight: 900, color: '#FFFFFF', align: 'left' })
      const ox = qx + u * (vert ? 9 : 8)
      const oy = qy + u * (vert ? 10 : 8.5)
      const ow = qw - u * (vert ? 12.5 : 11.5)
      const oh = qh - u * (vert ? 15 : 15.5)
      const map = (d: number, v: number): Pt => (vert ? [ox + (v / 14) * ow, oy + (d / 6371) * oh] : [ox + (d / 6371) * ow, oy + oh - (v / 14) * oh])
      const BANDS: Array<[number, number, string, string]> = [
        [0, 33, '#A8875F', '地壳'],
        [33, 2900, '#EA580C', '地幔'],
        [2900, 5150, '#FBBF24', '外核'],
        [5150, 6371, '#FEF3C7', '内核']
      ]
      for (const [d0, d1, col, name] of BANDS) {
        const [x0, y0] = map(d0, 0)
        const [x1, y1] = map(d1, 14)
        fillRR(c, Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0), 0, rgba(col, 0.12))
        if (d1 - d0 > 500) {
          const [bx0, by0] = map((d0 + d1) / 2, 0)
          if (vert) text(c, name, ox + u * 1.4, by0, { size: u * 1.5, weight: 800, color: shade(col, 0.2), align: 'left' })
          else text(c, name, bx0, oy + u * 1.6, { size: u * 1.4, weight: 800, color: shade(col, 0.2) })
        }
      }
      const lab: TO = { size: u * 1.2, weight: 700, fam: 'num', color: MUTED }
      for (let d = 0; d <= 6000; d += vert ? 1000 : 2000) {
        const [x, y] = map(d, 0)
        if (vert) text(c, String(d), ox - u, y, { ...lab, align: 'right' })
        else text(c, d === 6000 ? '6000 km' : String(d), x, oy + oh + u * 1.8, lab)
      }
      for (let v = 0; v <= 14; v += vert ? 2 : 7) {
        const [x, y] = map(0, v)
        if (vert) text(c, String(v), x, oy - u * 1.5, lab)
        else text(c, String(v), ox - u, y, { ...lab, align: 'right' })
      }
      if (vert) text(c, '深度 / km', ox - u, oy + oh + u * 2.4, { ...lab, align: 'left' })
      text(c, '波速 / (km/s)', vert ? ox + ow : qx + u * 3, vert ? oy - u * 4 : qy + u * 7, { ...lab, align: vert ? 'right' : 'left' })
      for (const d of [2900, 5150]) {
        const [x0, y0] = map(d, 0)
        const [x1, y1] = map(d, 14)
        line(c, x0, y0, x1, y1, 'rgba(255,255,255,0.4)', 1, [u * 0.5, u * 0.5])
      }
      const PW: Pt[] = [[0, 6], [33, 6.8], [33, 8.1], [410, 9], [660, 10.3], [2900, 13.7], [2900, 8], [5150, 10.3], [5150, 11], [6371, 11.3]]
      const SW: Pt[] = [[0, 3.5], [33, 3.9], [33, 4.5], [410, 4.9], [660, 5.6], [2900, 7.3]]
      const kP = m.k(2.9, 1.3, E.io2)
      const lw = Math.max(1.5, u * 0.42)
      polyline(c, PW.map(([d, v]) => map(d, v)), kP, CYAN, lw)
      polyline(c, SW.map(([d, v]) => map(d, v)), clamp(kP * 1.4), CORAL, lw)
      const kn = m.k(4.0, 0.5)
      if (kn > 0) {
        const [px1, py1] = map(4000, 9.5)
        text(c, '纵波 P', px1 + (vert ? u * 1.2 : 0), py1 - (vert ? 0 : u * 1.6), { size: u * 1.6, weight: 800, color: CYAN, align: vert ? 'left' : 'center', a: kn })
        const [sx1, sy1] = map(1500, 6.2)
        text(c, '横波 S', sx1 - (vert ? u * 1.2 : 0), sy1 + (vert ? 0 : u * 1.8), { size: u * 1.6, weight: 800, color: CORAL, align: vert ? 'right' : 'center', a: kn })
        const [ex, ey] = map(2900, 7.3)
        cross(c, ex, ey, u * 1.8, kn, CORAL, u * 0.35)
        text(c, '横波消失', ex + (vert ? -u * 1.6 : u * 1.6), ey + u * 2, { size: u * 1.4, weight: 800, color: CORAL, align: vert ? 'right' : 'left', a: kn })
        text(c, '横波不能在液体中传播 → 外核是液态', qx + u * 3, qy + qh - u * 2.6, { size: u * 1.4, weight: 700, color: '#FFFFFF', align: 'left', maxW: qw - u * 6, a: kn })
      }
    }
  }),

  motion({
    id: 'sci-lens',
    name: '凸透镜成像',
    cat: 'science',
    sec: 9,
    build: 7.6,
    note: '凸透镜成像规律的光路图：蜡烛从 3 倍焦距外慢慢移向透镜，三条特殊光线（平行主光轴 → 过焦点、过光心不偏折、过焦点 → 平行射出）实时算出像的位置和大小——倒立缩小实像（照相机）→ 等大 → 倒立放大实像（投影仪）→ 焦点上不成像 → 正立放大虚像（放大镜，反向延长线画虚线）；旁边的成像规律表同步高亮当前这一行，顶上按 1/u + 1/v = 1/f 给出物距、像距和放大率',
    params: [
      P.pick('mode', '演示方式', 'sweep', [
        ['sweep', '蜡烛从远到近移动'],
        ['fixed', '固定物距']
      ]),
      P.num('uo', '物距 u（cm，固定物距时用）', 30, 2, 60, 1),
      P.num('fl', '焦距 f（cm）', 10, 2, 30, 1),
      P.text('text', '标题', '凸透镜成像规律'),
      P.accent(AMBER)
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', AMBER)
      const f = Math.max(1, m.n('fl', 10))
      const ka = m.k(0, 0.4)
      if (ka <= 0) return
      m.alpha(ka)
      const ks = E.ioSine(clamp((m.T - 1.8) / 5.6))
      const uo = m.s('mode') !== 'fixed' ? lerp(f * 3, f * 0.55, ks) : Math.max(0.2, m.n('uo', 30))
      const nearF = Math.abs(uo - f) < f * 0.03
      const v = nearF ? 0 : (uo * f) / (uo - f)
      const mg = nearF ? 0 : -v / uo
      const row = nearF ? 3 : Math.abs(uo - 2 * f) < f * 0.04 ? 1 : uo > 2 * f ? 0 : uo > f ? 2 : 4
      // 光具座
      const pw = m.P ? z.W : Math.min(m.w * 0.56, u * 100)
      const ph = m.P ? m.h * 0.26 : m.h * 0.62
      const px = z.L
      const py = m.P ? m.h * 0.165 : (m.h - ph) / 2
      panel(c, px, py, pw, ph, acc, u)
      text(c, m.s('text'), px + u * 3.5, py + u * 4.4, { size: u * 2.6, weight: 900, color: '#FFFFFF', align: 'left', maxW: pw * 0.42 })
      const rd = nearF ? `u = f = ${num4(f)} cm · 不成像` : `u = ${uo.toFixed(1)} cm   v = ${row === 4 ? '−' : ''}${Math.abs(v).toFixed(1)} cm   放大率 ${Math.abs(mg).toFixed(2)}`
      text(c, rd, px + pw - u * 3.5, py + u * 4.4, { size: u * 1.55, weight: 800, fam: 'num', color: acc, align: 'right', maxW: pw * 0.54 })
      const ya = py + ph * 0.56
      const xl = px + pw * 0.46
      const sf = (pw * 0.92) / (8.2 * f)
      const X = (x: number): number => xl + x * sf
      const Y = (y: number): number => ya - y * sf
      const ho = f * 0.9
      c.save()
      c.beginPath()
      c.rect(px + u, py + u * 7.5, pw - u * 2, ph - u * 8.5)
      c.clip()
      const kg = m.k(0.2, 0.6)
      line(c, px + u, ya, px + pw - u, ya, rgba('#E2E8F0', 0.6 * kg), Math.max(1, u * 0.2))
      for (let q = -18; q <= 24; q++) line(c, X((q * f) / 5), ya, X((q * f) / 5), ya + (q % 5 ? u * 0.6 : u * 1.1), rgba('#E2E8F0', 0.32 * kg), 1)
      for (const [q, s] of [[-2, '2F'], [-1, 'F'], [1, 'F′'], [2, '2F′']] as Array<[number, string]>) {
        dot(c, X(q * f), ya, u * 0.6, rgba('#FFFFFF', kg))
        text(c, s, X(q * f), ya + u * 2.6, { size: u * 1.5, weight: 800, fam: 'num', color: Math.abs(q) === 2 ? MUTED : '#FFFFFF', a: kg })
      }
      text(c, 'O', xl + u * 1.4, ya + u * 2.6, { size: u * 1.5, weight: 800, fam: 'num', color: '#FFFFFF', a: kg })
      // 透镜
      const kL = m.k(0.3, 0.6, E.outBack)
      if (kL > 0) {
        const hh = ((ph - u * 12) * 0.46) * kL
        const bulge = (ph - u * 12) * 0.09
        c.beginPath()
        c.moveTo(xl, ya - hh)
        c.quadraticCurveTo(xl + bulge * 2, ya, xl, ya + hh)
        c.quadraticCurveTo(xl - bulge * 2, ya, xl, ya - hh)
        c.closePath()
        c.fillStyle = lin(c, xl - bulge, 0, xl + bulge, 0, ['rgba(186,230,253,0.14)', 'rgba(224,242,254,0.34)', 'rgba(186,230,253,0.14)'])
        c.fill()
        c.strokeStyle = 'rgba(224,242,254,0.85)'
        c.lineWidth = Math.max(1, u * 0.25)
        c.stroke()
        arrowHead(c, xl, ya - hh - u * 0.2, -Math.PI / 2, u * 1.4, 'rgba(224,242,254,0.9)')
        arrowHead(c, xl, ya + hh + u * 0.2, Math.PI / 2, u * 1.4, 'rgba(224,242,254,0.9)')
      }
      // 蜡烛（s 是带符号的放大率：负数倒立；virtual 画虚线轮廓）
      const candle = (x: number, hp: number, s: number, virtual: boolean): void => {
        const a = Math.abs(s)
        const up = (h: number): number => ya - h * hp * s
        const bw = hp * 0.22 * a
        const yb1 = up(0.62)
        const fl = 1 + Math.sin(m.t * 13) * 0.05 + Math.sin(m.t * 7.3) * 0.04
        const yTip = up(0.62 + 0.38 * fl)
        const yMid = up(0.75)
        const rf = hp * 0.085 * a
        const flame = (): void => {
          c.beginPath()
          c.moveTo(x, yTip)
          c.quadraticCurveTo(x + rf * 1.6, yMid, x, up(0.65))
          c.quadraticCurveTo(x - rf * 1.6, yMid, x, yTip)
          c.closePath()
        }
        if (virtual) {
          c.save()
          c.setLineDash([u * 0.6, u * 0.45])
          strokeRR(c, x - bw / 2, Math.min(ya, yb1), bw, Math.abs(yb1 - ya), bw * 0.15, 'rgba(253,230,138,0.8)', Math.max(1, u * 0.22))
          flame()
          c.strokeStyle = 'rgba(253,186,116,0.9)'
          c.stroke()
          c.restore()
          return
        }
        glow(c, x, yMid, rf * 5, '#FDBA74', s > 0 ? 0.55 : 0.35)
        fillRR(c, x - bw / 2, Math.min(ya, yb1), bw, Math.abs(yb1 - ya), bw * 0.15, lin(c, x - bw / 2, 0, x + bw / 2, 0, ['#CBD5E1', '#FFFFFF', '#CBD5E1']))
        line(c, x, yb1, x, up(0.66), '#334155', Math.max(1, hp * 0.012 * a))
        flame()
        c.fillStyle = radial(c, x, up(0.7), 0, rf * 2.6, ['#FFFBEB', '#FDE047', '#F97316'])
        c.fill()
      }
      // 三条特殊光线
      const T: Pt = [-uo, ho]
      const far = 9 * f
      const toS = (p: Pt): Pt => [X(p[0]), Y(p[1])]
      const along = (p: Pt, d: Pt, L: number): Pt => {
        const n = Math.hypot(d[0], d[1]) || 1
        return [p[0] + (d[0] / n) * L, p[1] + (d[1] / n) * L]
      }
      const ray = (pts: Pt[], k: number, col: string): void => {
        const sp = pts.map(toS)
        polyline(c, sp, k, rgba(col, 0.2), u * 1.2)
        polyline(c, sp, k, col, Math.max(1, u * 0.3))
      }
      const back = (a: Pt, b: Pt, col: string, k: number): void => {
        if (k <= 0) return
        const [ax, ay] = toS(a)
        const [bx, by] = toS(b)
        line(c, ax, ay, lerp(ax, bx, k), lerp(ay, by, k), rgba(col, 0.8), Math.max(1, u * 0.22), [u * 0.6, u * 0.5])
      }
      const kR = m.k(1.0, 0.8)
      const y3 = nearF ? 0 : uo > f ? -(ho * f) / (uo - f) : (ho * f) / (f - uo)
      const show3 = !nearF && Math.abs(y3) * sf < ph * 0.5
      const C2 = '#38BDF8'
      const C3 = '#F472B6'
      if (kR > 0) {
        ray([T, [0, ho], along([0, ho], [f, -ho], far)], kR, acc)
        ray([T, [0, 0], along([0, 0], [uo, -ho], far)], kR, C2)
        if (show3) ray([T, [0, y3], [far, y3]], kR, C3)
        if (row === 4) {
          const I: Pt = [v, (-ho * v) / uo]
          const kb = m.k(1.6, 0.6)
          back([0, ho], I, acc, kb)
          back([0, 0], I, C2, kb)
          if (show3) back([0, y3], I, C3, kb)
        }
      }
      // 像 + 物
      const kI = m.k(1.5, 0.5)
      if (kI > 0 && !nearF && Math.abs(mg) < 8) {
        m.alpha(ka * kI * (row === 4 ? 1 : 0.88))
        candle(X(v), ho * sf, mg, row === 4)
        m.alpha(ka)
      }
      candle(X(-uo), ho * sf, 1, false)
      c.restore()
      const ktag = m.k(1.6, 0.5)
      if (ktag > 0) {
        text(c, '物', X(-uo), Y(ho) - u * 2.6, { size: u * 1.6, weight: 800, color: '#FFFFFF', a: ktag })
        if (!nearF && Math.abs(mg) < 8) {
          const ix = X(v)
          const iy = mg < 0 ? ya - u * 2 : Y(ho * mg) - u * 2.6
          if (ix > px + u * 3 && ix < px + pw - u * 3) text(c, row === 4 ? '虚像' : '实像', ix, iy, { size: u * 1.6, weight: 800, color: acc, a: ktag })
        }
      }
      // 成像规律表
      const RULES: Array<[string, string, string, string]> = [
        ['u > 2f', '倒立 · 缩小 · 实像', 'f < v < 2f', '照相机'],
        ['u = 2f', '倒立 · 等大 · 实像', 'v = 2f', '测焦距'],
        ['f < u < 2f', '倒立 · 放大 · 实像', 'v > 2f', '投影仪'],
        ['u = f', '不成像', '—', '获得平行光'],
        ['u < f', '正立 · 放大 · 虚像', '像物同侧', '放大镜']
      ]
      const kt = m.k(0.9, 0.6)
      if (kt <= 0) return
      m.alpha(ka * kt)
      const tx = m.P ? z.L : px + pw + u * 3
      const tw = m.P ? z.W : z.R - tx
      const ty = m.P ? py + ph + u * 3 : py
      const rh = m.P ? u * 5.2 : (ph - u * 16) / 5
      const th = m.P ? u * 8.5 + rh * 5 + u * 3 : ph
      panel(c, tx, ty, tw, th, acc, u)
      fx(c, '1/u + 1/v = 1/f', tx + u * 3, ty + u * 4.4, { size: u * 2.1, weight: 800, fam: 'num', color: '#FFFFFF', align: 'left' })
      const cols = [tx + u * 3, tx + tw * 0.25, tx + tw * 0.6, tx + tw - u * 3]
      const hy = ty + u * (m.P ? 8.6 : 9.5)
        ;['物距', '像的性质', '像距', '应用'].forEach((s, i) => text(c, s, cols[i], hy, { size: u * 1.4, weight: 700, color: MUTED, align: i === 3 ? 'right' : 'left' }))
      RULES.forEach((r, i) => {
        const y = hy + u * 2.4 + i * rh + rh / 2
        const on = i === row && m.T > 1.2
        if (on) {
          fillRR(c, tx + u * 1.5, y - rh / 2 + u * 0.3, tw - u * 3, rh - u * 0.6, u * 0.8, rgba(acc, 0.16))
          fillRR(c, tx + u * 1.5, y - rh / 2 + u * 0.3, u * 0.5, rh - u * 0.6, u * 0.25, acc)
        }
        const col = on ? '#FFFFFF' : 'rgba(226,232,240,0.6)'
        text(c, r[0], cols[0], y, { size: u * 1.6, weight: 800, fam: 'num', color: on ? acc : col, align: 'left' })
        text(c, r[1], cols[1], y, { size: u * 1.6, weight: 700, color: col, align: 'left', maxW: cols[2] - cols[1] - u })
        text(c, r[2], cols[2], y, { size: u * 1.5, weight: 700, fam: 'num', color: col, align: 'left', maxW: cols[3] - cols[2] - u * 7 })
        text(c, r[3], cols[3], y, { size: u * 1.6, weight: 800, color: on ? acc : col, align: 'right' })
      })
    }
  }),

  motion({
    id: 'sci-pendulum',
    name: '单摆',
    cat: 'science',
    sec: 8,
    build: 2.2,
    note: '单摆的等时性：按摆长算出周期 T = 2π√(L/g)，摆球按真实周期来回摆（小角度近似），身后拖着频闪残影；摆球上实时画出速度和回复力，动能 / 势能条此消彼长（最低点动能最大、两端势能最大）；右边的 x–t 图像同步画出余弦曲线、标出 T、2T，秒表数着完成了几次全振动',
    params: [P.num('len', '摆长 L（m）', 1, 0.1, 10, 0.1), P.num('amp0', '最大摆角 θ（°）', 10, 2, 15, 1), P.text('text', '标题', '单摆的周期'), P.accent(CYAN)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', CYAN)
      const L = Math.max(0.05, m.n('len', 1))
      const th0 = (clamp(m.n('amp0', 10), 1, 20) * Math.PI) / 180
      const Tp = TAU * Math.sqrt(L / 9.8)
      const w0 = TAU / Tp
      const ka = m.k(0, 0.4)
      if (ka <= 0) return
      m.alpha(ka)
      // 摆的周期要真实：用真实经过的秒，1 秒时松手
      const tr = Math.max(0, m.t - 1)
      const th = (t: number): number => th0 * Math.cos(w0 * Math.max(0, t))
      const lpX = z.L
      const lpW = m.P ? z.W : m.w * 0.42
      const lpY = m.P ? m.h * 0.165 : m.h * 0.14
      const lpH = m.P ? m.h * 0.3 : m.h * 0.72
      panel(c, lpX, lpY, lpW, lpH, acc, u)
      text(c, m.s('text'), lpX + u * 3.5, lpY + u * 4.4, { size: u * 2.6, weight: 900, color: '#FFFFFF', align: 'left', maxW: lpW * 0.6 })
      text(c, `L = ${num4(L)} m`, lpX + lpW - u * 3.5, lpY + u * 4.4, { size: u * 1.8, weight: 800, fam: 'num', color: acc, align: 'right' })
      const pvx = lpX + lpW * (m.P ? 0.4 : 0.44)
      const pvy = lpY + u * 10
      const Ls = lpY + lpH - u * 8 - pvy
      // 悬点
      fillRR(c, pvx - u * 10, pvy - u * 1.4, u * 20, u * 1.4, u * 0.3, '#475569')
      for (let i = 0; i < 10; i++) line(c, pvx - u * 9.5 + i * u * 2, pvy - u * 1.4, pvx - u * 8 + i * u * 2, pvy - u * 3, 'rgba(148,163,184,0.6)', 1)
      // 平衡位置 + 轨迹 + A/O/B
      line(c, pvx, pvy, pvx, pvy + Ls + u * 3, 'rgba(226,232,240,0.3)', 1, [u * 0.5, u * 0.5])
      c.save()
      c.setLineDash([u * 0.5, u * 0.6])
      c.strokeStyle = rgba(acc, 0.45)
      c.lineWidth = 1
      c.beginPath()
      c.arc(pvx, pvy, Ls, Math.PI / 2 - th0 * 1.05, Math.PI / 2 + th0 * 1.05)
      c.stroke()
      c.restore()
      const pos = (a: number): Pt => [pvx + Math.sin(a) * Ls, pvy + Math.cos(a) * Ls]
      const lab: TO = { size: u * 1.5, weight: 800, fam: 'num', color: MUTED }
      for (const s of [-1, 1]) {
        const [ex, ey] = pos(s * th0)
        dot(c, ex, ey, u * 0.45, 'rgba(255,255,255,0.6)')
        text(c, s < 0 ? 'A' : 'B', ex + s * u * 2.4, ey + u * 0.4, lab)
      }
      text(c, 'O', pvx, pvy + Ls + u * 4.2, lab)
      c.strokeStyle = rgba(AMBER, 0.85)
      c.lineWidth = Math.max(1, u * 0.2)
      c.beginPath()
      c.arc(pvx, pvy, u * 7, Math.PI / 2 - th0, Math.PI / 2)
      c.stroke()
      text(c, 'θ', pvx + Math.cos(Math.PI / 2 - th0 / 2) * u * 9.4 + u * 0.6, pvy + Math.sin(Math.PI / 2 - th0 / 2) * u * 9.4, { size: u * 1.6, weight: 800, color: AMBER })
      // 频闪残影 + 摆线 + 摆球
      const bobR = u * 2.3
      const a = th(tr)
      if (tr > 0) {
        for (let k = 6; k >= 1; k--) {
          const [gx, gy] = pos(th(tr - k * 0.05))
          dot(c, gx, gy, bobR * 0.92, rgba(acc, 0.055 * (7 - k)))
        }
      }
      const [bx, by] = pos(a)
      line(c, pvx, pvy, bx, by, 'rgba(226,232,240,0.9)', Math.max(1, u * 0.2))
      dot(c, pvx, pvy, u * 0.6, '#E2E8F0')
      if (tr > 0) {
        const om = -th0 * w0 * Math.sin(w0 * tr)
        const tx = Math.cos(a)
        const ty = -Math.sin(a)
        const vl = (om / (th0 * w0)) * u * 9
        vec(c, bx, by, bx + tx * vl, by + ty * vl, acc, Math.max(1.5, u * 0.32), u * 1.4)
        if (Math.abs(vl) > u * 2) fx(c, 'v', bx + tx * (vl + Math.sign(vl) * u * 1.6), by + ty * vl - u * 1.4, { size: u * 1.7, weight: 800, fam: 'num', color: acc })
        // 回复力 F = mg·sinθ 指向平衡位置（画在球下方一点，和速度错开）
        const nx = Math.sin(a) * bobR * 1.6
        const ny = Math.cos(a) * bobR * 1.6
        const fl = (-Math.sin(a) / Math.sin(th0)) * u * 7
        vec(c, bx + nx, by + ny, bx + nx + tx * fl, by + ny + ty * fl, AMBER, Math.max(1.5, u * 0.32), u * 1.4)
        if (Math.abs(fl) > u * 2) text(c, '回复力', bx + nx + tx * fl, by + ny + ty * fl + u * 2.2, { size: u * 1.4, weight: 800, color: AMBER })
      }
      glow(c, bx, by, bobR * 2.4, acc, 0.35)
      ball(c, bx, by, bobR, '#CBD5E1')
      // 动能 / 势能
      const ep = (1 - Math.cos(a)) / (1 - Math.cos(th0))
      const ebx = lpX + lpW - u * (m.P ? 13 : 12)
      const eby = lpY + lpH - u * 6
      const ebh = Ls * 0.5
      const bars: Array<[number, string, string]> = [
        [1 - ep, acc, '动能'],
        [ep, AMBER, '势能']
      ]
      bars.forEach(([val, col, name], i) => {
        const x = ebx + i * u * 5
        fillRR(c, x, eby - ebh, u * 2.6, ebh, u * 0.5, 'rgba(255,255,255,0.08)')
        if (val > 0.005) fillRR(c, x, eby - ebh * val, u * 2.6, ebh * val, u * 0.5, col)
        text(c, name, x + u * 1.3, eby + u * 2, { size: u * 1.35, weight: 700, color: MUTED })
      })
      // x–t 图像
      const kg = m.k(0.6, 0.5)
      if (kg <= 0) return
      m.alpha(ka * kg)
      const gpX = m.P ? z.L : lpX + lpW + u * 3
      const gpW = m.P ? z.W : z.R - gpX
      const gpY = m.P ? lpY + lpH + u * 3 : lpY
      const gpH = m.P ? m.h * 0.67 - gpY : lpH
      panel(c, gpX, gpY, gpW, gpH, acc, u)
      text(c, 'x–t 图像', gpX + u * 3.5, gpY + u * 4.4, { size: u * 2.2, weight: 900, color: '#FFFFFF', align: 'left' })
      fx(c, `T = 2π√(L/g) = ${Tp.toFixed(2)} s`, gpX + gpW - u * 3.5, gpY + u * 4.4, { size: u * 1.9, weight: 800, fam: 'num', color: acc, align: 'right', maxW: gpW * 0.6 })
      const ox = gpX + u * 7
      const ow = gpW - u * 11
      const oy = gpY + u * 9
      const oh = gpH - u * (m.P ? 16 : 27)
      const mid = oy + oh / 2
      const amp = oh * 0.38
      const axc = 'rgba(226,232,240,0.8)'
      line(c, ox, mid, ox + ow, mid, axc, Math.max(1, u * 0.2))
      line(c, ox, oy, ox, oy + oh, axc, Math.max(1, u * 0.2))
      arrowHead(c, ox + ow + u * 0.4, mid, 0, u * 1.2, axc)
      arrowHead(c, ox, oy - u * 0.4, -Math.PI / 2, u * 1.2, axc)
      text(c, 'x', ox - u * 1.6, oy + u * 0.4, { ...lab, color: '#FFFFFF' })
      text(c, 't', ox + ow + u * 0.6, mid + u * 2.2, { ...lab, color: '#FFFFFF' })
      const A = L * Math.sin(th0)
      for (const s of [-1, 1]) {
        line(c, ox, mid - s * amp, ox + ow, mid - s * amp, 'rgba(255,255,255,0.1)', 1, [u * 0.5, u * 0.5])
        text(c, `${s > 0 ? '' : '−'}${A.toFixed(2)}`, ox - u * 1, mid - s * amp, { size: u * 1.2, weight: 700, fam: 'num', color: MUTED, align: 'right' })
      }
      const win = 3 * Tp
      const t1 = Math.max(win, tr)
      const t0w = t1 - win
      const tX = (t: number): number => ox + ((t - t0w) / win) * ow
      for (let n = Math.max(1, Math.ceil(t0w / Tp - 1e-6)); n * Tp <= t1 + 1e-6; n++) {
        const x = tX(n * Tp)
        line(c, x, oy, x, oy + oh, 'rgba(255,255,255,0.12)', 1, [u * 0.4, u * 0.5])
        text(c, n === 1 ? 'T' : `${n}T`, x, oy + oh + u * 2, lab)
      }
      if (tr > 0) {
        const ts = Math.max(0, t0w)
        const pts: Pt[] = []
        for (let i = 0; i <= 160; i++) {
          const t = lerp(ts, tr, i / 160)
          pts.push([tX(t), mid - Math.cos(w0 * t) * amp])
        }
        polyline(c, pts, 1, rgba(acc, 0.25), u * 1.2)
        polyline(c, pts, 1, acc, Math.max(1.5, u * 0.4))
        const [ex, ey] = pts[pts.length - 1]
        glow(c, ex, ey, u * 2.6, acc, 0.6)
        dot(c, ex, ey, u * 0.7, '#FFFFFF')
      }
      const ry = oy + oh + u * 5.6
      text(c, `t = ${tr.toFixed(2)} s`, ox, ry, { size: u * 2.2, weight: 800, fam: 'num', color: '#FFFFFF', align: 'left' })
      text(c, `已完成 ${Math.floor(tr / Tp + 1e-6)} 次全振动`, ox + ow, ry, { size: u * 1.6, weight: 700, color: MUTED, align: 'right' })
      if (!m.P) para(c, '周期只和摆长、当地重力加速度有关，与摆球质量、（小）振幅无关——单摆的等时性', ox, ry + u * 5, { size: u * 1.6, weight: 600, color: rgba(acc, 0.95), align: 'left', maxW: ow, lines: 2, lh: 1.45 })
    }
  }),

  motion({
    id: 'sci-magnet',
    name: '磁感线',
    cat: 'science',
    sec: 8,
    build: 3.2,
    note: '磁体周围的铁屑和磁感线：先像撒铁屑一样铺满短线，每根铁屑带着一点回弹转到当地的磁场方向；再按磁偶极子的磁场一步步积分画出磁感线（磁体外部从 N 极出发回到 S 极，带方向箭头，越靠近两极越密），几枚小磁针晃几下后 N 极指向磁场方向。可选条形磁铁、异名磁极相吸、同名磁极相斥',
    params: [
      P.pick('mode', '磁体', 'bar', [
        ['bar', '条形磁铁'],
        ['attract', '异名磁极（相吸）'],
        ['repel', '同名磁极（相斥）']
      ]),
      P.text('text', '标题（留空用默认）', ''),
      P.accent(CYAN)
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', CYAN)
      const mode = m.s('mode') === 'attract' ? 'attract' : m.s('mode') === 'repel' ? 'repel' : 'bar'
      const ka = m.k(0, 0.4)
      if (ka <= 0) return
      m.alpha(ka)
      const fw = m.P ? z.W : m.w * 0.6
      const fh = m.P ? m.h * 0.31 : m.h * 0.72
      const fx0 = z.L
      const fy0 = m.P ? m.h * 0.165 : (m.h - fh) / 2
      panel(c, fx0, fy0, fw, fh, acc, u)
      const title = m.s('text').trim() || (mode === 'bar' ? '条形磁铁的磁场' : mode === 'attract' ? '异名磁极相互吸引' : '同名磁极相互排斥')
      text(c, title, fx0 + u * 3.5, fy0 + u * 4.4, { size: u * 2.6, weight: 900, color: '#FFFFFF', align: 'left', maxW: fw * 0.6 })
      const cx = fx0 + fw / 2
      const cy = fy0 + fh / 2 + u * 2.5
      const mh = u * 7.5
      const mags: Array<{ x: number; w: number; nLeft: boolean }> = []
      if (mode === 'bar') mags.push({ x: cx, w: Math.min(fw * 0.34, u * 44), nLeft: true })
      else {
        const w = Math.min(fw * 0.26, u * 32)
        const gap = u * 13
        mags.push({ x: cx - gap / 2 - w / 2, w, nLeft: false }, { x: cx + gap / 2 + w / 2, w, nLeft: mode === 'repel' })
      }
      // 磁荷模型：每根磁铁两端各一个点「磁荷」
      const Q: Array<[number, number, number]> = []
      for (const g of mags) {
        const d = (g.w / 2 - mh * 0.45) * (g.nLeft ? -1 : 1)
        Q.push([g.x + d, cy, 1], [g.x - d, cy, -1])
      }
      const B = (x: number, y: number): Pt => {
        let bx = 0
        let by = 0
        for (const [qx, qy, q] of Q) {
          const dx = x - qx
          const dy = y - qy
          const r2 = dx * dx + dy * dy + u * u * 0.05
          const r3 = r2 * Math.sqrt(r2)
          bx += (q * dx) / r3
          by += (q * dy) / r3
        }
        return [bx, by]
      }
      const inside = (x: number, y: number, pad: number): boolean => mags.some((g) => Math.abs(x - g.x) < g.w / 2 + pad && Math.abs(y - cy) < mh / 2 + pad)
      const ix0 = fx0 + u * 1.5
      const ix1 = fx0 + fw - u * 1.5
      const iy0 = fy0 + u * 8
      const iy1 = fy0 + fh - u * 1.5
      // 铁屑：按场强分四档一起描（几百根，不逐根 stroke）
      const kf = m.k(0.3, 1.2)
      if (kf > 0) {
        const gs = u * (m.P ? 2.9 : 3.1)
        const buckets: Array<Array<[number, number, number]>> = [[], [], [], []]
        let idx = 0
        for (let y = iy0 + gs / 2; y < iy1; y += gs) {
          for (let x = ix0 + gs / 2; x < ix1; x += gs) {
            idx++
            const jx = x + (hash(idx, 1) - 0.5) * gs * 0.7
            const jy = y + (hash(idx, 2) - 0.5) * gs * 0.7
            if (inside(jx, jy, u) || kf * 3 - hash(idx, 5) * 2 <= 0) continue
            const [bxv, byv] = B(jx, jy)
            const s = Math.hypot(bxv, byv) * (u * 12) * (u * 12)
            const lv = Math.min(3, Math.floor(clamp(Math.pow(s, 0.45)) * 3.99))
            const ra = hash(idx, 3) * Math.PI
            let ta = Math.atan2(byv, bxv)
            while (ta - ra > Math.PI / 2) ta -= Math.PI
            while (ta - ra < -Math.PI / 2) ta += Math.PI
            buckets[lv].push([jx, jy, lerp(ra, ta, clamp(spring(m.T - 0.5 - hash(idx, 4) * 0.6, 9, 0.42), 0, 1.25))])
          }
        }
        const len = u * 0.8
        c.lineCap = 'round'
        c.lineWidth = Math.max(1, u * 0.24)
        buckets.forEach((list, lv) => {
          if (!list.length) return
          c.beginPath()
          for (const [x, y, a] of list) {
            c.moveTo(x - Math.cos(a) * len, y - Math.sin(a) * len)
            c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len)
          }
          c.strokeStyle = `rgba(203,213,225,${0.22 + lv * 0.17})`
          c.stroke()
        })
        c.lineCap = 'butt'
      }
      // 磁感线：从 N 极附近出发，沿磁场方向做中点法积分，到 S 极或出画为止
      const kl = m.k(1.3, 1.5, E.io2)
      if (kl > 0) {
        const ds = u * 0.8
        const nPer = mode === 'bar' ? 14 : 12
        c.save()
        c.beginPath()
        c.rect(ix0, iy0 - u, ix1 - ix0, iy1 - iy0 + u)
        c.clip()
        for (const [qx, qy, q] of Q) {
          if (q < 0) continue
          for (let i = 0; i < nPer; i++) {
            const a0 = (i / nPer) * TAU + Math.PI / nPer
            let x = qx + Math.cos(a0) * u * 2.2
            let y = qy + Math.sin(a0) * u * 2.2
            const pts: Pt[] = [[x, y]]
            for (let s = 0; s < 700; s++) {
              const [b1x, b1y] = B(x, y)
              const n1 = Math.hypot(b1x, b1y) || 1
              const [b2x, b2y] = B(x + (b1x / n1) * ds * 0.5, y + (b1y / n1) * ds * 0.5)
              const n2 = Math.hypot(b2x, b2y) || 1
              x += (b2x / n2) * ds
              y += (b2y / n2) * ds
              pts.push([x, y])
              if (x < ix0 - u * 4 || x > ix1 + u * 4 || y < iy0 - u * 4 || y > iy1 + u * 4) break
              if (Q.some(([sx, sy, sq]) => sq < 0 && Math.abs(x - sx) < u * 1.4 && Math.abs(y - sy) < u * 1.4)) break
            }
            polyline(c, pts, kl, rgba(acc, 0.8), Math.max(1, u * 0.26))
            const j = Math.floor(pts.length * 0.5)
            if (kl > 0.7 && pts.length > 12) {
              const [ax, ay] = pts[j]
              if (!inside(ax, ay, u * 0.5) && ax > ix0 && ax < ix1 && ay > iy0 && ay < iy1) arrowHead(c, ax, ay, Math.atan2(pts[j + 1][1] - ay, pts[j + 1][0] - ax), u * 1.5, rgba(acc, clamp((kl - 0.7) * 3.3)))
            }
          }
        }
        c.restore()
      }
      // 磁铁：N 红 S 蓝
      for (const g of mags) {
        const x0 = g.x - g.w / 2
        const y0 = cy - mh / 2
        const r = u * 0.8
        card(c, x0, y0, g.w, mh, r, '#111827', { shadow: 'rgba(0,0,0,0.45)', blur: u * 2 })
        const nX = g.nLeft ? x0 : g.x
        const sX = g.nLeft ? g.x : x0
        fillRR(c, nX, y0, g.w / 2, mh, g.nLeft ? [r, 0, 0, r] : [0, r, r, 0], lin(c, 0, y0, 0, y0 + mh, ['#F87171', '#DC2626', '#991B1B']))
        fillRR(c, sX, y0, g.w / 2, mh, g.nLeft ? [0, r, r, 0] : [r, 0, 0, r], lin(c, 0, y0, 0, y0 + mh, ['#60A5FA', '#2563EB', '#1E3A8A']))
        fillRR(c, x0 + u * 0.6, y0 + u * 0.5, g.w - u * 1.2, mh * 0.18, u * 0.4, 'rgba(255,255,255,0.18)')
        text(c, 'N', nX + g.w / 4, cy + u * 0.2, { size: mh * 0.55, weight: 900, color: '#FFFFFF' })
        text(c, 'S', sX + g.w / 4, cy + u * 0.2, { size: mh * 0.55, weight: 900, color: '#FFFFFF' })
      }
      // 小磁针
      const kc = m.k(1.0, 0.6)
      if (kc > 0) {
        const left = mags[0].x - mags[0].w / 2
        const right = mags[mags.length - 1].x + mags[mags.length - 1].w / 2
        const span = right - left
        const spots: Pt[] =
          mode === 'bar'
            ? [[left - u * 7, cy], [right + u * 7, cy], [cx, cy - fh * 0.3], [cx, cy + fh * 0.3], [cx - span * 0.6, cy - fh * 0.25], [cx + span * 0.6, cy + fh * 0.25]]
            : [[cx, cy - fh * 0.3], [cx, cy + fh * 0.28], [left - u * 6, cy], [right + u * 6, cy], [cx - span * 0.3, cy - fh * 0.28], [cx + span * 0.3, cy + fh * 0.28]]
        spots.forEach(([x, y], i) => {
          const r = u * 3
          if (x < ix0 + r || x > ix1 - r || y < iy0 + r || y > iy1 - r) return
          const [bxv, byv] = B(x, y)
          const ra = hash(i, 61) * TAU
          let ta = Math.atan2(byv, bxv)
          while (ta - ra > Math.PI) ta -= TAU
          while (ta - ra < -Math.PI) ta += TAU
          const a = lerp(ra, ta, spring(m.T - 1.1 - i * 0.12, 7, 0.28))
          dot(c, x, y, r, rgba(NAVY, 0.9 * kc))
          c.strokeStyle = rgba('#E2E8F0', 0.55 * kc)
          c.lineWidth = Math.max(1, u * 0.2)
          circle(c, x, y, r)
          c.stroke()
          c.save()
          c.translate(x, y)
          c.rotate(a)
          c.globalAlpha *= kc
          for (const [s, col] of [[1, '#EF4444'], [-1, '#E2E8F0']] as Array<[number, string]>) {
            c.beginPath()
            c.moveTo(s * r * 0.82, 0)
            c.lineTo(0, -r * 0.2)
            c.lineTo(0, r * 0.2)
            c.closePath()
            c.fillStyle = col
            c.fill()
          }
          c.restore()
          dot(c, x, y, r * 0.12, '#334155')
        })
      }
      // 规律
      const ki = m.k(1.8, 0.6)
      if (ki <= 0) return
      m.alpha(ka * ki)
      const RULES = [
        '磁体外部，磁感线从 N 极出发，回到 S 极',
        '磁感线越密，磁场越强——两极附近最密',
        '小磁针静止时 N 极（红）所指的方向就是该点的磁场方向',
        mode === 'bar' ? '磁感线是闭合曲线，在磁体内部从 S 极回到 N 极' : mode === 'attract' ? '异名磁极之间的磁感线首尾相连，相互吸引' : '同名磁极的磁感线相互「排挤」，中间有一个磁场为零的点'
      ]
      const qx = m.P ? z.L : fx0 + fw + u * 3
      const qw = m.P ? z.W : z.R - qx
      const qy = m.P ? fy0 + fh + u * 3 : fy0
      const qh = m.P ? m.h * 0.67 - qy : fh
      panel(c, qx, qy, qw, qh, acc, u)
      text(c, '磁感线的特点', qx + u * 3.5, qy + u * 4.6, { size: u * 2.3, weight: 900, color: '#FFFFFF', align: 'left' })
      RULES.forEach((s, i) => {
        const kk = clamp(ki * 4 - i * 0.6)
        const y = qy + u * (m.P ? 10 : 12.5) + i * u * (m.P ? 5.2 : 11.5)
        dot(c, qx + u * 4.6, y, u * 1.25, rgba(acc, 0.2 * kk))
        text(c, String(i + 1), qx + u * 4.6, y + u * 0.1, { size: u * 1.4, weight: 800, fam: 'num', color: acc, a: kk })
        para(c, s, qx + u * 7.5, y, { size: u * 1.75, weight: 700, color: i === 0 ? acc : '#FFFFFF', align: 'left', maxW: qw - u * 11, lines: m.P ? 1 : 3, lh: 1.45, a: kk })
      })
    }
  }),

  motion({
    id: 'sci-ph',
    name: 'pH 试纸测酸碱',
    cat: 'science',
    sec: 8,
    build: 5,
    note: '用 pH 试纸测溶液酸碱度的规范操作：玻璃棒从烧杯里蘸取待测液、点在白瓷板上的 pH 试纸上 → 试纸显色晕开 → 和标准比色卡比对，对上的那一格亮起来（广泛试纸读整数）；下面是 0–14 的 pH 色带，胃液、柠檬汁、食醋、咖啡、纯水、血液、小苏打、肥皂水、氨水、漂白水…按大致 pH 标在色带上，指针滑到读数，同时给出 c(H⁺) 和酸性 / 中性 / 碱性',
    params: [
      P.pick('sub', '待测液', 'lemon', [...PH_LIST.map(([id, n, p]): [string, string] => [id, `${n}（pH ≈ ${p}）`]), ['custom', '自定义']]),
      P.num('ph', '自定义 pH', 6, 0, 14, 0.1),
      P.text('name', '自定义名称', '待测液'),
      P.text('text', '标题', '用 pH 试纸测酸碱度'),
      P.accent(MINT)
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', MINT)
      const pick = PH_LIST.find((p) => p[0] === m.s('sub'))
      const pH = pick ? pick[2] : clamp(m.n('ph', 6), 0, 14)
      const name = pick ? pick[1] : m.s('name').trim() || '待测液'
      const tint = pick ? pick[3] : '#E0F2FE'
      const read = clamp(Math.round(pH), 1, 14)
      const ka = m.k(0, 0.4)
      if (ka <= 0) return
      m.alpha(ka)
      const px = z.L
      const pw = z.W
      const py = m.P ? m.h * 0.165 : m.h * 0.13
      const hh = m.P ? m.h * 0.505 : m.h * 0.74
      panel(c, px, py, pw, hh, acc, u)
      text(c, m.s('text'), px + u * 3.5, py + u * 4.4, { size: u * 2.6, weight: 900, color: '#FFFFFF', align: 'left', maxW: pw * 0.5 })
      text(c, `待测液：${name}`, px + pw - u * 3.5, py + u * 4.4, { size: u * 1.8, weight: 800, color: acc, align: 'right', maxW: pw * 0.45 })
      // 烧杯
      const bw = m.P ? u * 15 : u * 18
      const bh = m.P ? u * 19 : u * 24
      const bx = px + u * (m.P ? 5 : 7)
      const by = py + u * (m.P ? 13 : 13)
      const lvl = by + bh * 0.38
      c.fillStyle = lin(c, 0, lvl, 0, by + bh, [rgba(tint, 0.55), rgba(shade(tint, -0.25), 0.75)])
      c.beginPath()
      c.moveTo(bx + u * 0.4, lvl)
      c.lineTo(bx + bw - u * 0.4, lvl)
      c.lineTo(bx + bw - u * 0.4, by + bh - u * 0.8)
      c.quadraticCurveTo(bx + bw - u * 0.4, by + bh - u * 0.2, bx + bw - u * 1.2, by + bh - u * 0.2)
      c.lineTo(bx + u * 1.2, by + bh - u * 0.2)
      c.quadraticCurveTo(bx + u * 0.4, by + bh - u * 0.2, bx + u * 0.4, by + bh - u * 0.8)
      c.closePath()
      c.fill()
      c.strokeStyle = 'rgba(226,242,255,0.75)'
      c.lineWidth = Math.max(1, u * 0.28)
      c.beginPath()
      c.moveTo(bx - u * 0.8, by)
      c.lineTo(bx, by + u * 0.8)
      c.lineTo(bx, by + bh - u)
      c.quadraticCurveTo(bx, by + bh, bx + u, by + bh)
      c.lineTo(bx + bw - u, by + bh)
      c.quadraticCurveTo(bx + bw, by + bh, bx + bw, by + bh - u)
      c.lineTo(bx + bw, by)
      c.stroke()
      for (let i = 1; i <= 3; i++) line(c, bx + bw - u * 3, by + bh * (0.25 + i * 0.17), bx + bw - u * 0.6, by + bh * (0.25 + i * 0.17), 'rgba(226,242,255,0.45)', 1)
      // 白瓷板 + 试纸
      const tx = bx + bw + u * (m.P ? 6 : 9)
      const tw = m.P ? Math.min(px + pw - u * 5 - tx, u * 36) : u * 34
      const ty = by + bh - u * 7
      card(c, tx, ty, tw, u * 7, u * 1, lin(c, 0, ty, 0, ty + u * 7, ['#F8FAFC', '#CBD5E1']), { shadow: 'rgba(0,0,0,0.35)', blur: u * 1.6 })
      const sw = Math.min(tw * 0.72, u * 22)
      const sx = tx + (tw - sw) / 2
      const sy = ty + u * 2
      fillRR(c, sx, sy, sw, u * 3, u * 0.3, '#F2B544')
      const scx = sx + sw * 0.62
      text(c, 'pH 试纸', sx + u * 0.8, sy + u * 1.5, { size: u * 1.2, weight: 700, color: 'rgba(120,53,15,0.75)', align: 'left' })
      // 玻璃棒：蘸取 → 移过去 → 点在试纸上 → 拿开
      const KEY: Array<[number, Pt]> = [
        [0.5, [bx + bw * 0.62, by - u * 11]],
        [0.9, [bx + bw * 0.62, lvl + u * 3]],
        [1.3, [bx + bw * 0.62, by - u * 11]],
        [1.9, [scx, sy - u * 12]],
        [2.2, [scx, sy + u * 0.4]],
        [2.5, [scx, sy + u * 0.4]],
        [2.9, [scx + u * 6, sy - u * 16]]
      ]
      let tip = KEY[0][1]
      for (let i = 1; i < KEY.length; i++) {
        if (m.T >= KEY[i - 1][0]) tip = [lerp(KEY[i - 1][1][0], KEY[i][1][0], E.io2(seg(m.T, KEY[i - 1][0], KEY[i][0]))), lerp(KEY[i - 1][1][1], KEY[i][1][1], E.io2(seg(m.T, KEY[i - 1][0], KEY[i][0])))]
      }
      const kRod = m.k(0.3, 0.3) * (1 - m.k(2.9, 0.4))
      // 点上去之后试纸显色、晕开
      const ksp = m.k(2.25, 0.8)
      if (ksp > 0) {
        const r = u * 1.8 * E.out3(ksp)
        const col = mixColor(tint, phCol(pH), clamp(ksp * 1.4))
        c.fillStyle = radial(c, scx, sy + u * 1.5, 0, r * 1.25, [col, rgba(col, 0.85), rgba(col, 0)])
        c.beginPath()
        c.ellipse(scx, sy + u * 1.5, r * 1.25, Math.min(r, u * 1.45), 0, 0, TAU)
        c.fill()
      }
      if (kRod > 0) {
        const prev = c.globalAlpha
        c.globalAlpha = prev * kRod
        const top: Pt = [tip[0] + u * 3, tip[1] - u * 22]
        line(c, top[0], top[1], tip[0], tip[1], 'rgba(224,242,254,0.5)', u * 0.9)
        line(c, top[0] - u * 0.2, top[1], tip[0] - u * 0.2, tip[1], 'rgba(255,255,255,0.85)', Math.max(1, u * 0.2))
        if (m.T > 0.9 && m.T < 2.25) dot(c, tip[0], tip[1] + u * 0.5, u * 0.7, rgba(tint, 0.95))
        c.globalAlpha = prev
      }
      // 标准比色卡
      const cardX = m.P ? px + u * 4 : tx + tw + u * 8
      const cardW = m.P ? pw - u * 8 : px + pw - u * 5 - cardX
      const cardY = m.P ? ty + u * 13 : py + u * 16
      const gapW = u * 0.6
      const swW = (cardW - gapW * 13) / 14
      const swH = m.P ? u * 4.6 : u * 6
      const kc = m.k(0.6, 0.6)
      if (kc > 0) {
        text(c, '标准比色卡', cardX, cardY - u * 2.4, { size: u * 1.5, weight: 800, color: MUTED, align: 'left', a: kc })
        const km = m.k(3.2, 0.6)
        for (let i = 1; i <= 14; i++) {
          const x = cardX + (i - 1) * (swW + gapW)
          const kk = clamp(kc * 16 - i)
          if (kk <= 0) continue
          const on = i === read && km > 0
          const pop = on ? 1 + 0.12 * E.outBack(km) : 1
          const w2 = swW * pop
          const h2 = swH * pop
          fillRR(c, x + (swW - w2) / 2, cardY + (swH - h2) / 2, w2, h2, u * 0.4, rgba(PH_CHART[i], kk))
          if (on) strokeRR(c, x + (swW - w2) / 2 - u * 0.4, cardY + (swH - h2) / 2 - u * 0.4, w2 + u * 0.8, h2 + u * 0.8, u * 0.6, '#FFFFFF', Math.max(1.5, u * 0.3))
          text(c, String(i), x + swW / 2, cardY + swH + u * 1.8, { size: u * 1.3, weight: on ? 900 : 700, fam: 'num', color: on ? '#FFFFFF' : MUTED, a: kk })
        }
        // 试纸色斑 → 比色卡那一格的虚线箭头
        if (km > 0) {
          const ex = cardX + (read - 1) * (swW + gapW) + swW / 2
          const ey = m.P ? cardY - u * 0.8 : cardY + swH + u * 4
          c.save()
          c.setLineDash([u * 0.5, u * 0.5])
          const k2 = E.io2(km)
          const cxm = (scx + ex) / 2
          const cym = Math.min(sy, ey) - u * (m.P ? 2 : 8)
          c.strokeStyle = rgba('#FFFFFF', 0.7)
          c.lineWidth = Math.max(1, u * 0.22)
          c.beginPath()
          c.moveTo(scx, sy - u * 0.6)
          c.quadraticCurveTo(cxm, cym, lerp(scx, ex, k2), lerp(sy - u * 0.6, ey, k2))
          c.stroke()
          c.restore()
        }
      }
      // pH 色带 + 常见物质
      const barX = px + u * 6
      const barW = pw - u * 12
      const barY = py + hh - u * (m.P ? 13 : 16)
      const X = (p: number): number => barX + (p / 14) * barW
      const kb = m.k(1.0, 0.6)
      if (kb > 0) {
        fillRR(c, barX, barY, barW * E.out3(kb), u * 3, u * 1.5, lin(c, barX, 0, barX + barW, 0, PH_CHART.map((col, i): [number, string] => [i / 14, col])))
        for (let i = 0; i <= 14; i++) text(c, String(i), X(i), barY + u * 5, { size: u * 1.2, weight: 700, fam: 'num', color: i === 7 ? '#FFFFFF' : MUTED, a: kb })
        const zt: TO = { size: u * 1.5, weight: 800, a: kb }
        text(c, '← 酸性增强', X(3.5), barY - u * 1.8, { ...zt, color: '#FCA5A5' })
        text(c, '中性', X(7), barY - u * 1.8, { ...zt, color: '#86EFAC' })
        text(c, '碱性增强 →', X(10.5), barY - u * 1.8, { ...zt, color: '#A5B4FC' })
        let lastX = -1e9
        let flip = 0
        for (const [id, n, p] of PH_LIST) {
          const x = X(p)
          if (x - lastX < u * 2.5 && id !== m.s('sub')) continue
          lastX = x
          flip = 1 - flip
          const on = id === m.s('sub')
          const y = flip ? barY + u * 8 : barY + u * 10.4
          line(c, x, barY + u * 3.2, x, y - u * 1, rgba('#FFFFFF', (on ? 0.8 : 0.3) * kb), 1)
          text(c, n, x, y, { size: u * (m.P ? 1.15 : 1.3), weight: on ? 900 : 700, color: on ? '#FFFFFF' : MUTED, a: kb })
        }
      }
      // 读数指针 + 结论
      const kr = m.k(3.4, 0.7)
      if (kr <= 0) return
      const pxp = X(lerp(7, pH, E.out3(kr)))
      c.fillStyle = '#FFFFFF'
      c.beginPath()
      c.moveTo(pxp, barY - u * 0.3)
      c.lineTo(pxp - u * 1.2, barY - u * 3.4)
      c.lineTo(pxp + u * 1.2, barY - u * 3.4)
      c.closePath()
      c.fill()
      const nature = pH < 6.95 ? '酸性' : pH > 7.05 ? '碱性' : '中性'
      const rx = m.P ? px + u * 4 : cardX
      const ry = m.P ? cardY + swH + u * 8.5 : cardY + swH + u * 12
      m.alpha(ka * kr)
      const w1 = text(c, `pH ≈ ${read}`, rx, ry, { size: u * (m.P ? 3.6 : 4.4), weight: 900, fam: 'num', color: '#FFFFFF', align: 'left' })
      pill(c, nature, rx + w1 + u * 2, ry, { size: u * 1.7, bg: rgba(phCol(pH), 0.25), color: shade(phCol(pH), 0.35), weight: 800, align: 'left', stroke: rgba(phCol(pH), 0.6) })
      fx(c, `c(H^+) = 10^{-${num4(pH)}} mol/L`, rx, ry + u * 4.4, { size: u * 1.8, weight: 700, fam: 'num', color: MUTED, align: 'left' })
      // 操作要点
      const nx = m.P ? px + u * 4 : bx
      const ny = m.P ? ry + u * 10.5 : by + bh + u * 6
      const nw = m.P ? pw - u * 8 : tx + tw - bx
      fillRR(c, nx, ny - u * 2.2, u * 0.5, u * 8.6, u * 0.25, acc)
      text(c, '操作要点', nx + u * 2, ny, { size: u * 1.6, weight: 900, color: acc, align: 'left' })
      para(c, '用洁净的玻璃棒蘸取待测液点在试纸上，再与标准比色卡对照读数；不能把试纸直接伸进待测液里', nx + u * 2, ny + u * 3.4, { size: u * 1.5, weight: 600, color: '#FFFFFF', align: 'left', maxW: nw - u * 2, lines: 2, lh: 1.5 })
    }
  }),

  motion({
    id: 'sci-blackhole',
    name: '黑洞',
    cat: 'science',
    sec: 8,
    build: 3.2,
    note: '黑洞的经典样子：中间是连光都逃不出来的黑影（事件视界），紧贴着一圈极亮的光子环，倾斜的吸积盘高速旋转（内圈快外圈慢，迎面转过来的一侧因为多普勒效应更亮），背面那半圈吸积盘被引力透镜弯到黑影上方，周围的星光也被扭开。资料卡按 r = 2GM/c² 算出史瓦西半径，并和熟悉的尺度并排比较：M87*、人马座 A*，或者「假如太阳 / 地球变成黑洞」有多大',
    params: [
      P.pick('who', '黑洞', 'm87', [
        ['m87', 'M87*（第一张黑洞照片）'],
        ['sgra', '人马座 A*（银河系中心）'],
        ['sun', '假如太阳变成黑洞'],
        ['earth', '假如地球变成黑洞']
      ]),
      P.text('text', '标题', '黑洞'),
      P.accent('#FDBA74')
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FDBA74')
      // 尺寸对比条：[名称, 数值（同单位，只用来算比例）, 显示, 是否黑洞本身]
      type Bar = [string, number, string, boolean]
      const DATA: Record<string, { nm: string; M: number; where: string; mass: string; cmp: string; fact: string; bars: Bar[] }> = {
        m87: {
          nm: 'M87*',
          M: 6.5e9,
          where: '室女座 A 星系中心 · 距地球约 5500 万光年',
          mass: '65 亿个太阳质量',
          cmp: '约 128 个日地距离，比冥王星的轨道还大',
          fact: '2019 年事件视界望远镜拍下了人类第一张黑洞照片',
          bars: [['事件视界半径', 128, '128 AU', true], ['冥王星轨道半径', 39.5, '39.5 AU', false], ['日地距离', 1, '1 AU', false]]
        },
        sgra: {
          nm: '人马座 A*',
          M: 4.3e6,
          where: '银河系中心 · 距地球约 2.6 万光年',
          mass: '430 万个太阳质量',
          cmp: '约 18 个太阳半径，整个能装进水星轨道以内',
          fact: '2022 年公布照片，是离我们最近的超大质量黑洞',
          bars: [['水星轨道半径', 5790, '5790 万 km', false], ['事件视界半径', 1270, '1270 万 km', true], ['太阳半径', 70, '70 万 km', false]]
        },
        sun: {
          nm: '太阳 → 黑洞',
          M: 1,
          where: '假如把整个太阳压缩成黑洞',
          mass: '1 个太阳质量',
          cmp: '直径约 6 km，差不多一座小镇大小',
          fact: '太阳质量不够，实际上永远不会变成黑洞',
          bars: [['马拉松全程', 42.195, '42.2 km', false], ['珠峰海拔', 8.849, '8.85 km', false], ['事件视界半径', 2.95, '2.95 km', true]]
        },
        earth: {
          nm: '地球 → 黑洞',
          M: 3.003e-6,
          where: '假如把整个地球压缩成黑洞',
          mass: '1 个地球质量',
          cmp: '直径约 1.8 cm，和一颗玻璃弹珠差不多',
          fact: '只是思想实验：地球的引力远远不足以把自己压到这么小',
          bars: [['乒乓球直径', 40, '40 mm', false], ['事件视界直径', 17.7, '17.7 mm', true], ['玻璃弹珠直径', 16, '16 mm', false]]
        }
      }
      const D = DATA[m.s('who')] ?? DATA.m87
      const rsKm = 2.953 * D.M
      const sciN = (v: number): string => {
        const e = Math.floor(Math.log10(v))
        return `${(v / 10 ** e).toFixed(2)} × 10^${e}`
      }
      const rsStr = rsKm < 1e-3 ? `${(rsKm * 1e6).toFixed(1)} mm` : rsKm < 1 ? `${(rsKm * 1000).toFixed(0)} m` : rsKm < 1e5 ? `${fmtNum(rsKm, { dec: rsKm < 10 ? 2 : 0, sep: true })} km` : `${sciN(rsKm)} km`
      const ka = m.k(0, 0.5)
      if (ka <= 0) return
      m.alpha(ka)
      const R = m.P ? z.W * 0.44 : Math.min(m.h * 0.42, u * 44)
      const cx = m.P ? z.cx : m.w * 0.35
      const cy = m.P ? m.h * 0.3 : m.h * 0.5
      const kd = E.out3(m.k(0.2, 1.4))
      const rsh = R * 0.25
      // 深空底
      c.fillStyle = radial(c, cx, cy, 0, R * 1.25, ['rgba(2,4,10,0.94)', 'rgba(2,4,10,0.8)', [0.8, 'rgba(2,4,10,0.38)'], 'rgba(2,4,10,0)'])
      c.fillRect(cx - R * 1.25, cy - R * 1.25, R * 2.5, R * 2.5)
      // 星光：越靠近黑洞被推得越开（引力透镜）
      for (let i = 0; i < 150; i++) {
        const a = hash(i, 1) * TAU
        const r0 = Math.sqrt(hash(i, 2)) * R * 1.15
        const r1 = r0 + (rsh * rsh * 1.4 * kd) / Math.max(r0, rsh * 0.3)
        if (r1 > R * 1.2) continue
        const tw = 0.5 + 0.5 * Math.sin(m.t * (1 + hash(i, 3) * 2) + i)
        dot(c, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * 0.92, u * (0.12 + hash(i, 4) * 0.22), rgba('#E0F2FE', (0.25 + 0.5 * tw) * clamp((r1 - rsh * 1.3) / (rsh * 0.8))))
      }
      const tilt = 0.22
      const rot = -0.12
      const rIn = rsh * 1.7
      const rOut = rsh * 4.1 * lerp(0.55, 1, kd)
      // 角速度按开普勒定律 ω ∝ r^-1.5：内圈快、外圈慢。角度递减 = 左侧迎面转来、右侧远去
      const omega = (r: number): number => 0.9 * Math.pow(rIn / r, 1.5)
      // 吸积盘整盘先画进离屏层：平滑底色 → 发光细丝 → 尘埃暗缝 → 右侧（远去）多普勒变暗；再按前后两半分别贴回
      const paintDisk = (g: CanvasRenderingContext2D, ox: number, oy: number, off: boolean): void => {
        g.save()
        g.translate(ox, oy)
        g.rotate(rot)
        g.scale(1, tilt)
        const ringPath = (): void => {
          g.beginPath()
          g.arc(0, 0, rOut, 0, TAU)
          g.arc(0, 0, rIn, 0, TAU, true)
        }
        ringPath()
        g.fillStyle = radial(g, 0, 0, rIn, rOut, [
          [0, rgba('#FFF8EC', 0.92 * kd)],
          [0.1, rgba('#FFD8A8', 0.8 * kd)],
          [0.36, rgba('#FB923C', 0.48 * kd)],
          [0.7, rgba('#C2410C', 0.18 * kd)],
          [1, 'rgba(124,45,18,0)']
        ])
        g.fill()
        g.globalCompositeOperation = 'lighter'
        g.lineCap = 'round'
        for (let i = 0; i < 110; i++) {
          const f = Math.pow(hash(i, 11), 1.4)
          const r = lerp(rIn * 1.03, rOut * 0.97, f)
          const a0 = hash(i, 12) * TAU - m.t * omega(r)
          g.strokeStyle = rgba(mixColor('#FFFBEB', '#FDBA74', f), (0.1 + hash(i, 14) * 0.32) * (1 - f) * kd)
          g.lineWidth = (rOut - rIn) * (0.005 + hash(i, 15) * 0.016)
          g.beginPath()
          g.arc(0, 0, r, a0, a0 + 0.3 + hash(i, 13) * 1.1)
          g.stroke()
        }
        if (off) {
          g.globalCompositeOperation = 'destination-out'
          for (let i = 0; i < 16; i++) {
            const r = lerp(rIn * 1.12, rOut * 0.9, hash(i, 21))
            const a0 = hash(i, 22) * TAU - m.t * omega(r)
            g.strokeStyle = `rgba(0,0,0,${(0.22 + hash(i, 23) * 0.3).toFixed(3)})`
            g.lineWidth = (rOut - rIn) * (0.008 + hash(i, 24) * 0.012)
            g.beginPath()
            g.arc(0, 0, r, a0, a0 + 0.8 + hash(i, 25) * 1.6)
            g.stroke()
          }
          g.globalCompositeOperation = 'destination-in'
          g.fillStyle = lin(g, -rOut, 0, rOut, 0, [[0, 'rgba(0,0,0,1)'], [0.45, 'rgba(0,0,0,0.8)'], [1, 'rgba(0,0,0,0.3)']])
          g.fillRect(-rOut * 1.1, -rOut * 1.1, rOut * 2.2, rOut * 2.2)
        }
        // 左侧迎面转来，多普勒增亮
        g.globalCompositeOperation = 'lighter'
        ringPath()
        g.fillStyle = lin(g, -rOut, 0, rOut * 0.5, 0, [[0, 'rgba(255,248,235,0)'], [0.22, rgba('#FFF4E0', 0.42 * kd)], [1, 'rgba(255,244,224,0)']])
        g.fill()
        g.restore()
      }
      const hx = rOut * 1.03 + 4
      const hy = rOut * Math.hypot(Math.sin(rot), tilt * Math.cos(rot)) * 1.06 + 4
      const DL = layer('sci-blackhole-disk', hx * 2, hy * 2)
      if (DL) paintDisk(DL, hx, hy, true)
      const half = (front: boolean): void => {
        c.save()
        c.translate(cx, cy)
        c.rotate(rot)
        c.beginPath()
        c.rect(-rOut * 1.2, front ? 0 : -rOut * 1.2, rOut * 2.4, rOut * 1.2)
        c.clip()
        c.rotate(-rot)
        if (DL) c.drawImage(DL.canvas, -hx, -hy)
        else paintDisk(c, 0, 0, false)
        c.restore()
      }
      half(false)
      // 黑影
      c.fillStyle = '#000000'
      circle(c, cx, cy, rsh * 1.01)
      c.fill()
      // 引力透镜：盘的背面被弯到黑影上方（厚）和下方（薄）。两圆径向渐变 → 上厚下薄、外缘自然淡出
      const ringO = rsh * 1.66
      const ringOff = rsh * 0.24
      const ringPath = (): void => {
        c.beginPath()
        c.arc(cx, cy - ringOff, ringO, 0, TAU)
        c.arc(cx, cy, rsh * 1.01, 0, TAU, true)
      }
      c.save()
      const rg = c.createRadialGradient(cx, cy, rsh * 1.01, cx, cy - ringOff, ringO)
      rg.addColorStop(0, rgba('#FFFFFF', 0.95 * kd))
      rg.addColorStop(0.07, rgba('#FFE7C2', 0.85 * kd))
      rg.addColorStop(0.3, rgba('#FDBA74', 0.5 * kd))
      rg.addColorStop(0.65, rgba('#EA580C', 0.16 * kd))
      rg.addColorStop(1, 'rgba(194,65,12,0)')
      ringPath()
      c.fillStyle = rg
      c.fill()
      c.clip()
      c.globalCompositeOperation = 'lighter'
      c.lineCap = 'round'
      for (let i = 0; i < 46; i++) {
        const f = hash(i, 31)
        const r = rsh * (1.04 + f * 0.6)
        const a0 = hash(i, 32) * TAU - m.t * 1.3 * Math.pow(1.04 / (1.04 + f * 0.6), 1.5)
        c.strokeStyle = rgba(mixColor('#FFFFFF', '#FDBA74', f), (0.14 + hash(i, 33) * 0.3) * (1 - f) * kd)
        c.lineWidth = rsh * (0.012 + hash(i, 34) * 0.03)
        c.beginPath()
        c.arc(cx, cy - ringOff * f, r, a0, a0 + 0.35 + hash(i, 35) * 0.8)
        c.stroke()
      }
      c.fillStyle = lin(c, cx - ringO, 0, cx + ringO, 0, [[0, rgba('#FFF7ED', 0.28 * kd)], [0.5, rgba('#FFF7ED', 0.06 * kd)], [1, 'rgba(255,247,237,0)']])
      c.fillRect(cx - ringO * 1.1, cy - ringO * 1.4, ringO * 2.2, ringO * 2.8)
      c.restore()
      // 光子环
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.strokeStyle = rgba('#FDBA74', 0.4 * kd)
      c.lineWidth = rsh * 0.09
      circle(c, cx, cy, rsh * 1.04)
      c.stroke()
      c.strokeStyle = rgba('#FFF7ED', 0.95 * kd)
      c.lineWidth = Math.max(1, rsh * 0.028)
      circle(c, cx, cy, rsh * 1.02)
      c.stroke()
      c.restore()
      half(true)
      c.save()
      c.globalCompositeOperation = 'lighter'
      glow(c, cx, cy, rOut * 1.05, acc, 0.08 * kd)
      c.restore()
      // 标签
      const kl = m.k(1.8, 0.6)
      if (kl > 0) {
        const lc = rgba('#FFFFFF', 0.6 * kl)
        const tag = (s: string, x: number, y: number, col: string, al: 'left' | 'center' | 'right'): void => {
          pill(c, s, x, y, { size: u * 1.45, bg: 'rgba(8,12,24,0.9)', color: col, weight: 800, align: al, a: kl })
        }
        text(c, '事件视界', cx, cy - rsh * 0.3, { size: u * 1.55, weight: 700, color: 'rgba(226,232,240,0.62)', a: kl })
        const tx = cx + Math.cos(-2.3) * rsh * 1.03
        const ty = cy + Math.sin(-2.3) * rsh * 1.03
        line(c, tx, ty, tx - u * 7, ty - u * 5, lc, 1)
        tag('光子环', tx - u * 7.4, ty - u * 5, '#FFF1DC', 'right')
        const ay = cy - ringOff - ringO * 0.9
        line(c, cx + rsh * 0.4, ay + rsh * 0.12, cx + rsh * 0.9, ay - u * 4, lc, 1)
        tag('盘的背面 · 被引力弯到上方', cx + rsh * 0.9 + u * 0.6, ay - u * 4, '#FED7AA', 'left')
        const dx = cx + Math.cos(rot) * rOut * 0.9
        const dy = cy + Math.sin(rot) * rOut * 0.9
        line(c, dx, dy, dx, dy + u * 7.6, lc, 1)
        tag('吸积盘 · 远去侧偏暗', dx, dy + u * 9, acc, 'center')
        const ex = cx - Math.cos(rot) * rOut * 0.86
        const ey = cy - Math.sin(rot) * rOut * 0.86
        line(c, ex, ey, ex, ey + u * 6.2, lc, 1)
        tag('迎面转来 · 更亮', ex, ey + u * 7.6, '#FFFBEB', 'center')
      }
      // 资料卡
      const kc = m.k(1.4, 0.6)
      if (kc <= 0) return
      m.alpha(ka * kc)
      const x = m.P ? z.L : m.w * 0.64
      const w = m.P ? z.W : z.R - x
      const y = m.P ? cy + R * 0.62 : m.h * 0.2
      const h = m.P ? m.h * 0.67 - y : m.h * 0.6
      panel(c, x, y, w, h, acc, u, true)
      const ix = x + u * 4
      const iw = w - u * 8
      const q = (lv: number, pv: number): number => y + u * (m.P ? pv : lv)
      const nw = text(c, D.nm, ix, q(6.5, 5.8), { size: u * (m.P ? 3.8 : 4.6), weight: 900, color: '#FFFFFF', align: 'left', maxW: iw * 0.7 })
      pill(c, m.s('text'), ix + nw + u * 2, q(6.5, 5.8), { size: u * 1.5, bg: rgba(acc, 0.18), color: acc, weight: 800, align: 'left' })
      text(c, D.where, ix, q(11.5, 10.3), { size: u * 1.6, weight: 600, color: MUTED, align: 'left', maxW: iw })
      const r1 = q(16.8, 14.8)
      text(c, '质量', ix, r1, { size: u * 1.6, weight: 600, color: MUTED, align: 'left' })
      text(c, D.mass, ix + iw, r1, { size: u * 2.1, weight: 800, color: '#FFFFFF', align: 'right' })
      line(c, ix, r1 + u * 2.6, ix + iw, r1 + u * 2.6, 'rgba(255,255,255,0.08)', 1)
      const r2 = r1 + u * (m.P ? 5.2 : 5.6)
      text(c, '史瓦西半径', ix, r2, { size: u * 1.6, weight: 600, color: MUTED, align: 'left' })
      fx(c, 'r_s = 2GM/c^2', ix + iw, r2, { size: u * 1.8, weight: 800, fam: 'num', color: MUTED, align: 'right' })
      fx(c, rsStr, ix, r2 + u * (m.P ? 4.6 : 5.4), { size: u * (m.P ? 3.4 : 4.2), weight: 900, fam: 'num', color: acc, align: 'left', maxW: iw })
      text(c, D.cmp, ix, r2 + u * (m.P ? 8.4 : 9.8), { size: u * 1.65, weight: 700, color: '#FFFFFF', align: 'left', maxW: iw })
      // 同尺度对比条
      const b0 = r2 + u * (m.P ? 12.4 : 14.8)
      const bs = u * (m.P ? 3.2 : 3.7)
      if (b0 + bs * 2 + u * 1.6 < y + h) {
        line(c, ix, b0 - u * 2.4, ix + iw, b0 - u * 2.4, 'rgba(255,255,255,0.08)', 1)
        const maxV = Math.max(...D.bars.map((b) => b[1]))
        const lw0 = u * (m.P ? 15 : 13)
        const vw = u * (m.P ? 11.5 : 10.5)
        const bx = ix + lw0
        const bw = iw - lw0 - vw
        D.bars.forEach(([lb, v, vs, me], i) => {
          const yy = b0 + i * bs
          const kb = m.k(1.9 + i * 0.15, 0.9, E.out3)
          text(c, lb, ix, yy, { size: u * 1.45, weight: me ? 800 : 600, color: me ? '#FFFFFF' : MUTED, align: 'left', maxW: lw0 - u })
          fillRR(c, bx, yy - u * 0.55, bw, u * 1.1, u * 0.55, 'rgba(255,255,255,0.07)')
          const fw = Math.max(u * 1.1, bw * (v / maxV)) * kb
          if (fw > 1) fillRR(c, bx, yy - u * 0.55, fw, u * 1.1, u * 0.55, me ? acc : 'rgba(148,163,184,0.7)')
          text(c, vs, ix + iw, yy, { size: u * 1.5, weight: 800, fam: 'num', color: me ? acc : '#FFFFFF', align: 'right', a: kb })
        })
        const fy = b0 + bs * 2 + u * 4.6
        if (!m.P && fy + u * 3 < y + h) para(c, D.fact, ix, fy, { size: u * 1.55, weight: 600, color: MUTED, align: 'left', maxW: iw, lines: 2, lh: 1.45 })
      }
    }
  }),

  motion({
    id: 'sci-virus',
    name: '病毒与抗体',
    cat: 'science',
    sec: 8,
    build: 6.1,
    note: '抗体中和病毒的过程：表面长满刺突蛋白的病毒颗粒飘向细胞，想用刺突去抓细胞膜上的受体；Y 形的抗体从四周游过来，两条「手臂」末端精准卡住刺突（抗原–抗体特异性结合），一个个扣上去后病毒被包住、再也抓不住受体——中和作用。计数器显示已结合的抗体数，最后一句点出疫苗的原理',
    params: [P.text('text', '标题', '抗体如何中和病毒'), P.text('sub', '结尾一句', '疫苗的作用：提前让免疫系统学会生产这种抗体'), P.accent('#38BDF8')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#38BDF8')
      const ka = m.k(0, 0.4)
      if (ka <= 0) return
      m.alpha(ka)
      const sw = m.P ? z.W : m.w * 0.58
      const sh = m.P ? m.h * 0.33 : m.h * 0.74
      const sx = z.L
      const sy = m.P ? m.h * 0.165 : (m.h - sh) / 2
      panel(c, sx, sy, sw, sh, acc, u)
      c.save()
      c.beginPath()
      c.rect(sx + u * 0.6, sy + u * 0.6, sw - u * 1.2, sh - u * 1.2)
      c.clip()
      // 细胞膜（磷脂双分子层）+ 受体
      const memY = sy + sh * 0.84
      const memA = (x: number): number => memY + Math.sin((x - sx) / (sw * 0.18)) * u * 0.8
      const lipG = u * 1.6
      for (let x = sx - lipG; x < sx + sw + lipG; x += lipG) {
        const y = memA(x)
        line(c, x, y - u * 1.2, x, y - u * 0.2, 'rgba(253,224,171,0.35)', 1)
        line(c, x, y + u * 0.2, x, y + u * 1.2, 'rgba(253,224,171,0.35)', 1)
        dot(c, x, y - u * 1.6, u * 0.55, 'rgba(251,191,36,0.75)')
        dot(c, x, y + u * 1.6, u * 0.55, 'rgba(251,191,36,0.55)')
      }
      fillRR(c, sx, memY + u * 2.4, sw, sh, 0, 'rgba(251,191,36,0.06)')
      text(c, '细胞', sx + u * 3.5, memY + u * 5, { size: u * 1.5, weight: 700, color: 'rgba(253,230,138,0.7)', align: 'left' })
      const recX = [0.2, 0.42, 0.62, 0.82].map((f) => sx + sw * f)
      for (const x of recX) {
        const y = memA(x) - u * 1.8
        line(c, x, y, x, y - u * 3.2, '#A78BFA', Math.max(1.5, u * 0.5))
        c.strokeStyle = '#A78BFA'
        c.lineWidth = Math.max(1.5, u * 0.5)
        c.beginPath()
        c.arc(x, y - u * 4.2, u * 1.1, 0.15 * Math.PI, 0.85 * Math.PI, true)
        c.stroke()
      }
      // 病毒：先飘向细胞，被抗体包住后退开
      const N = 8
      const Tb = (i: number): number => 2 + i * 0.3
      const bound = (i: number): number => clamp((m.T - Tb(i) - 0.8) / 0.12)
      const nb = Array.from({ length: N }, (_, i) => bound(i)).reduce((p, q) => p + q, 0)
      const rv = Math.min(sw, sh) * (m.P ? 0.16 : 0.15)
      const kin = E.out3(m.k(0.2, 1.6))
      const push = E.io2(m.k(Tb(N - 1) + 1, 1))
      const vx = lerp(sx + sw * 0.18, sx + sw * 0.5, kin) + Math.sin(m.t * 0.7) * u * 0.8
      const vy = lerp(sy + sh * 0.12, memY - rv * 2.3, kin) - push * rv * 0.5 + Math.cos(m.t * 0.9) * u * 0.6
      const spin = m.t * 0.12
      const NS = 16
      const spikeA = (k: number): number => (k / NS) * TAU + spin
      // 刺突
      for (let k = 0; k < NS; k++) {
        const a = spikeA(k)
        const bi = k % 2 === 0 ? bound(k / 2) : 0
        const x0 = vx + Math.cos(a) * rv * 0.95
        const y0 = vy + Math.sin(a) * rv * 0.95
        const x1 = vx + Math.cos(a) * rv * 1.32
        const y1 = vy + Math.sin(a) * rv * 1.32
        line(c, x0, y0, x1, y1, '#F87171', Math.max(1.2, rv * 0.06))
        dot(c, x1, y1, rv * 0.11, mixColor('#EF4444', '#94A3B8', bi))
      }
      c.fillStyle = radial(c, vx - rv * 0.3, vy - rv * 0.35, rv * 0.1, rv * 1.05, ['#E2E8F0', '#94A3B8', '#475569'])
      circle(c, vx, vy, rv)
      c.fill()
      c.strokeStyle = 'rgba(255,255,255,0.35)'
      c.lineWidth = Math.max(1, u * 0.2)
      circle(c, vx, vy, rv * 0.9)
      c.stroke()
      const rna: Pt[] = []
      for (let q = 0; q <= 40; q++) {
        const a = (q / 40) * TAU * 1.6 + spin * 2
        const r = rv * (0.25 + 0.38 * (q / 40))
        rna.push([vx + Math.cos(a) * r, vy + Math.sin(a) * r])
      }
      polyline(c, rna, 1, 'rgba(244,114,182,0.75)', Math.max(1, u * 0.28), true)
      for (let q = 0; q < 10; q++) dot(c, vx + Math.cos(q * 2.4 + spin) * rv * 0.72, vy + Math.sin(q * 2.4 + spin) * rv * 0.72, rv * 0.05, 'rgba(30,41,59,0.6)')
      // 抗体（Y 形：重链深色、轻链浅色），游过来卡住刺突
      const antibody = (x: number, y: number, a: number, s: number): void => {
        c.save()
        c.translate(x, y)
        c.rotate(a)
        c.lineCap = 'round'
        const arm = s * 0.9
        const lw = Math.max(1.5, s * 0.16)
        for (const sd of [-1, 1]) {
          line(c, 0, s * 0.9, sd * arm * 0.55, 0, '#0EA5E9', lw)
          line(c, sd * lw * 0.9, s * 0.9 - lw * 0.4, sd * (arm * 0.55 + lw * 0.9), -lw * 0.2, '#BAE6FD', lw * 0.7)
        }
        line(c, -lw * 0.45, s * 0.9, -lw * 0.45, s * 1.8, '#0284C7', lw)
        line(c, lw * 0.45, s * 0.9, lw * 0.45, s * 1.8, '#0369A1', lw)
        c.lineCap = 'butt'
        c.restore()
      }
      const abS = rv * 0.36
      for (let i = 0; i < N; i++) {
        const k = i * 2
        const kk = m.k(Tb(i), 0.85, E.io3)
        if (kk <= 0) continue
        const a = spikeA(k)
        const hx = vx + Math.cos(a) * rv * 1.32
        const hy = vy + Math.sin(a) * rv * 1.32
        // 终点：Y 的叉口正好套住刺突的头；起点在画外
        const ex = hx + Math.cos(a) * abS * 0.15
        const ey = hy + Math.sin(a) * abS * 0.15
        const sa = a + (hash(i, 3) - 0.5) * 1.6
        const fx0 = vx + Math.cos(sa) * (rv + sw * 0.55)
        const fy0 = vy + Math.sin(sa) * (rv + sh * 0.6)
        const x = lerp(fx0, ex, kk)
        const y = lerp(fy0, ey, kk)
        const ang = lerp(a + (hash(i, 4) - 0.5) * 3, a, kk) - Math.PI / 2 + Math.PI
        antibody(x, y, ang + Math.PI, abS)
        const fl = bound(i) * (1 - clamp((m.T - Tb(i) - 0.95) / 0.4))
        if (fl > 0) {
          glow(c, hx, hy, abS * 1.6, '#FFFFFF', 0.7 * fl)
          c.strokeStyle = rgba('#FFFFFF', fl)
          c.lineWidth = Math.max(1, u * 0.25)
          circle(c, hx, hy, abS * (1.4 - fl * 0.6))
          c.stroke()
        }
      }
      // 结论
      const kn = m.k(Tb(N - 1) + 1.1, 0.5)
      if (kn > 0) {
        pill(c, '已被中和', vx, vy - rv * 1.9, { size: u * 1.8, bg: rgba(acc, 0.22), color: '#FFFFFF', weight: 900, align: 'center', stroke: rgba(acc, 0.7), a: kn })
        const rx = recX[2]
        cross(c, rx, memA(rx) - u * 8.5, u * 2.6, kn, '#F87171', u * 0.5)
        text(c, '无法结合受体', rx + u * 2.6, memA(rx) - u * 8.5, { size: u * 1.5, weight: 800, color: '#FCA5A5', align: 'left', a: kn })
      }
      c.restore()
      // 说明面板
      const kp = m.k(0.6, 0.6)
      if (kp <= 0) return
      m.alpha(ka * kp)
      const px = m.P ? z.L : sx + sw + u * 3
      const pw = m.P ? z.W : z.R - px
      const py = m.P ? sy + sh + u * 3 : sy
      const ph = m.P ? m.h * 0.67 - py : sh
      panel(c, px, py, pw, ph, acc, u)
      text(c, m.s('text'), px + u * 3.5, py + u * 4.6, { size: u * 2.5, weight: 900, color: '#FFFFFF', align: 'left', maxW: pw - u * (m.P ? 22 : 7) })
      // 中和进度：每结合一个抗体点亮一格
      const segBar = (x0: number, y0: number, wd: number, hh: number): void => {
        const gap = u * 0.5
        const s1 = (wd - gap * (N - 1)) / N
        for (let i = 0; i < N; i++) {
          const f = bound(i)
          const xx = x0 + i * (s1 + gap)
          fillRR(c, xx, y0, s1, hh, hh / 2, 'rgba(255,255,255,0.08)')
          if (f > 0) {
            fillRR(c, xx, y0, s1 * f, hh, hh / 2, acc)
            const fl = 1 - clamp((m.T - Tb(i) - 0.92) / 0.5)
            if (fl > 0) glow(c, xx + s1 * f, y0 + hh / 2, Math.min(s1 * 0.5, hh * 3.2), acc, 0.6 * fl)
          }
        }
      }
      if (m.P) {
        text(c, `已结合 ${Math.round(nb)} / ${N}`, px + pw - u * 3.5, py + u * 4.6, { size: u * 1.6, weight: 800, fam: 'num', color: acc, align: 'right' })
        segBar(px + u * 3.5, py + u * 7.6, pw - u * 7, u * 0.8)
      } else {
        const gy = py + ph - u * 22
        line(c, px + u * 3.5, gy - u * 4, px + pw - u * 3.5, gy - u * 4, 'rgba(255,255,255,0.08)', 1)
        text(c, '中和进度', px + u * 3.5, gy, { size: u * 1.6, weight: 700, color: MUTED, align: 'left' })
        text(c, `${Math.round(nb)} / ${N}`, px + pw - u * 3.5, gy, { size: u * 2.6, weight: 900, fam: 'num', color: acc, align: 'right' })
        segBar(px + u * 3.5, gy + u * 3, pw - u * 7, u * 1.3)
        text(c, nb >= N - 0.01 ? '全部刺突已被封住' : '抗体正在结合刺突…', px + u * 3.5, gy + u * 7, { size: u * 1.45, weight: 600, color: MUTED, align: 'left' })
      }
      const PTS: Array<[string, string, string, string]> = [
        ['virus', '病毒', '表面的刺突蛋白就是「钥匙」，能插进细胞膜上的受体', '#F87171'],
        ['shield-check', '抗体', 'Y 形的蛋白质，手臂末端只认一种抗原（特异性）', acc],
        ['lock', '中和', '刺突被抗体包住，病毒就进不了细胞，随后被清除', '#A78BFA']
      ]
      PTS.forEach(([ic, t, s, col], i) => {
        const kk = clamp(kp * 4 - i * 0.6)
        const y = py + u * (m.P ? 11.8 : 13) + i * u * (m.P ? 5 : 10.5)
        dot(c, px + u * 5.5, y, u * 2.2, rgba(col, 0.18 * kk))
        icon(c, ic, px + u * 5.5, y, u * 2.4, col, { a: kk })
        text(c, t, px + u * 9.5, y - (m.P ? 0 : u * 1.3), { size: u * 1.8, weight: 900, color: col, align: 'left', a: kk })
        if (m.P) text(c, s, px + u * 14, y, { size: u * 1.45, weight: 600, color: '#FFFFFF', align: 'left', maxW: pw - u * 17, a: kk })
        else para(c, s, px + u * 9.5, y + u * 2, { size: u * 1.55, weight: 600, color: '#FFFFFF', align: 'left', maxW: pw - u * 13, lines: 2, lh: 1.45, a: kk })
      })
      const ks = m.k(Tb(N - 1) + 1.4, 0.6)
      if (ks > 0) para(c, m.s('sub'), px + u * 3.5, py + ph - u * (m.P ? 3 : 6.5), { size: u * 1.6, weight: 800, color: acc, align: 'left', maxW: pw - u * 7, lines: 2, lh: 1.45, a: ks })
    }
  })
]

// ── 数量级之旅：每一站的小插图 ────────────────────────────────────────

type Glyph = (c: C, x: number, y: number, r: number, t: number) => void

/** 闭合的圆滑多边形（过各边中点的二次曲线） */
function blobPath(c: C, pts: Pt[]): void {
  const n = pts.length
  c.beginPath()
  for (let k = 0; k <= n; k++) {
    const p0 = pts[k % n]
    const p1 = pts[(k + 1) % n]
    const mx = (p0[0] + p1[0]) / 2
    const my = (p0[1] + p1[1]) / 2
    if (k === 0) c.moveTo(mx, my)
    else c.quadraticCurveTo(p0[0], p0[1], mx, my)
  }
  c.closePath()
}

function polyFill(c: C, pts: Pt[], fill: string | CanvasGradient): void {
  c.beginPath()
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.closePath()
  c.fillStyle = fill
  c.fill()
}

/** 插图都画在半径 r 的圆里（r 可以缩到只剩一个点），t 是真实秒数 */
const MAG_GLYPH: Record<string, Glyph> = {
  proton: (c, x, y, r, t) => {
    glow(c, x, y, r * 1.15, '#FB7185', 0.3)
    c.strokeStyle = 'rgba(251,113,133,0.45)'
    c.lineWidth = Math.max(1, r * 0.018)
    circle(c, x, y, r * 0.9)
    c.stroke()
    const Q: Array<[string, string]> = [
      ['u', '#F87171'],
      ['u', '#4ADE80'],
      ['d', '#60A5FA']
    ]
    const qp = Q.map((_, i): Pt => {
      const a = t * 0.7 + (i * TAU) / 3 - Math.PI / 2
      const rr = r * (0.4 + 0.04 * Math.sin(t * 3 + i * 2))
      return [x + Math.cos(a) * rr, y + Math.sin(a) * rr]
    })
    // 胶子：夸克之间的弹簧线
    for (let i = 0; i < 3; i++) {
      const [ax, ay] = qp[i]
      const [bx, by] = qp[(i + 1) % 3]
      const L = Math.hypot(bx - ax, by - ay) || 1
      const nx = -(by - ay) / L
      const ny = (bx - ax) / L
      const pts: Pt[] = []
      for (let k = 0; k <= 28; k++) {
        const f = k / 28
        const w = Math.sin(f * TAU * 4.5 - t * 7) * r * 0.045 * Math.sin(f * Math.PI)
        pts.push([lerp(ax, bx, f) + nx * w, lerp(ay, by, f) + ny * w])
      }
      polyline(c, pts, 1, 'rgba(253,230,138,0.8)', Math.max(1, r * 0.022))
    }
    qp.forEach(([qx, qy], i) => {
      glow(c, qx, qy, r * 0.32, Q[i][1], 0.35)
      ball(c, qx, qy, r * 0.16, Q[i][1])
      if (r > 40) text(c, Q[i][0], qx, qy + r * 0.01, { size: r * 0.15, weight: 900, fam: 'num', color: '#0B1424' })
    })
  },
  atom: (c, x, y, r, t) => {
    c.fillStyle = radial(c, x, y, 0, r * 0.95, [rgba('#38BDF8', 0.3), rgba('#38BDF8', 0.1), 'rgba(56,189,248,0)'])
    circle(c, x, y, r * 0.95)
    c.fill()
    for (let i = 0; i < 3; i++) {
      c.save()
      c.translate(x, y)
      c.rotate((i * Math.PI) / 3 + 0.35)
      c.strokeStyle = 'rgba(186,230,253,0.5)'
      c.lineWidth = Math.max(1, r * 0.011)
      c.beginPath()
      c.ellipse(0, 0, r * 0.84, r * 0.3, 0, 0, TAU)
      c.stroke()
      const ph = t * (1.5 + i * 0.35) + i * 2.1
      const ex = Math.cos(ph) * r * 0.84
      const ey = Math.sin(ph) * r * 0.3
      glow(c, ex, ey, r * 0.09, '#7DD3FC', 0.7)
      dot(c, ex, ey, Math.max(0.8, r * 0.032), '#F0F9FF')
      c.restore()
    }
    for (let i = 0; i < 6; i++) {
      const rr = i ? r * 0.04 : 0
      ball(c, x + Math.cos(i * 2.4) * rr, y + Math.sin(i * 2.4) * rr, Math.max(0.6, r * 0.038), i % 2 ? '#CBD5E1' : '#F87171')
    }
  },
  dna: (c, x, y, r, t) => {
    const H = r * 1.75
    const Wd = r * 0.42
    const turns = 1.7
    const top = y - H / 2
    for (let k = 0; k <= 34; k++) {
      const f = k / 34
      const ph = f * TAU * turns + t * 1.3
      const yy = top + f * H
      const x1 = x + Math.sin(ph) * Wd
      const x2 = x - Math.sin(ph) * Wd
      const a = 0.4 + 0.3 * Math.abs(Math.cos(ph))
      const mx = (x1 + x2) / 2
      line(c, x1, yy, mx, yy, rgba(k % 3 ? '#FBBF24' : '#FB7185', a), Math.max(1, r * 0.028))
      line(c, mx, yy, x2, yy, rgba(k % 3 ? '#A78BFA' : '#4ADE80', a), Math.max(1, r * 0.028))
    }
    for (const s of [1, -1]) {
      const pts: Pt[] = []
      for (let k = 0; k <= 70; k++) {
        const f = k / 70
        pts.push([x + s * Math.sin(f * TAU * turns + t * 1.3) * Wd, top + f * H])
      }
      polyline(c, pts, 1, s > 0 ? '#38BDF8' : '#5EEAD4', Math.max(1.2, r * 0.055))
    }
  },
  virus: (c, x, y, r, t) => {
    const rv = r * 0.6
    const sp = t * 0.15
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * TAU + sp
      const x1 = x + Math.cos(a) * rv * 1.36
      const y1 = y + Math.sin(a) * rv * 1.36
      line(c, x + Math.cos(a) * rv * 0.96, y + Math.sin(a) * rv * 0.96, x1, y1, '#F87171', Math.max(1, rv * 0.05))
      dot(c, x1, y1, rv * 0.1, '#EF4444')
    }
    c.fillStyle = radial(c, x - rv * 0.3, y - rv * 0.35, rv * 0.1, rv * 1.1, ['#E2E8F0', '#94A3B8', '#475569'])
    circle(c, x, y, rv)
    c.fill()
    const pts: Pt[] = []
    for (let q = 0; q <= 40; q++) {
      const a = (q / 40) * TAU * 1.6 + sp * 2
      const rr = rv * (0.22 + 0.4 * (q / 40))
      pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr])
    }
    polyline(c, pts, 1, 'rgba(244,114,182,0.75)', Math.max(1, rv * 0.035), true)
  },
  rbc: (c, x, y, r, t) => {
    // 红细胞：双凹圆盘，中间凹下去偏暗、边缘鼓起来有高光
    const cell = (cx: number, cy: number, rr: number, rot: number, sq: number, a: number): void => {
      c.save()
      c.translate(cx, cy)
      c.rotate(rot)
      c.scale(1, sq)
      c.fillStyle = radial(c, 0, 0, 0, rr, [
        [0, rgba('#B91C1C', a)],
        [0.42, rgba('#DC2626', a)],
        [0.74, rgba('#F87171', a)],
        [0.9, rgba('#EF4444', a)],
        [1, rgba('#7F1D1D', a)]
      ])
      circle(c, 0, 0, rr)
      c.fill()
      c.strokeStyle = rgba('#FECACA', 0.4 * a)
      c.lineWidth = Math.max(1, rr * 0.03)
      c.beginPath()
      c.arc(0, 0, rr * 0.8, Math.PI * 1.05, Math.PI * 1.55)
      c.stroke()
      c.restore()
    }
    const dr = Math.sin(t * 0.6) * r * 0.03
    cell(x + r * 0.66, y - r * 0.52 + dr, r * 0.28, 0.7, 0.42, 0.75)
    cell(x - r * 0.62, y + r * 0.56 - dr, r * 0.25, -0.5, 0.55, 0.65)
    cell(x, y, r * 0.6, 0, 1, 1)
  },
  sand: (c, x, y, r, t) => {
    const pts: Pt[] = []
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * TAU + 0.4
      const rr = r * (0.6 + hash(k, 41) * 0.2)
      pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.86])
    }
    c.save()
    blobPath(c, pts)
    c.fillStyle = lin(c, x - r * 0.6, y - r * 0.6, x + r * 0.6, y + r * 0.6, ['#F7E3C0', '#D9AE6E', '#8E6232'])
    c.fill()
    c.clip()
    const spk = [new Path2D(), new Path2D()]
    for (let k = 0; k < 46; k++) {
      const px = x + (hash(k, 42) - 0.5) * r * 1.5
      const py = y + (hash(k, 43) - 0.5) * r * 1.3
      const pr = Math.max(0.5, r * 0.012 * (1 + hash(k, 44) * 2))
      const p = spk[hash(k, 45) > 0.5 ? 0 : 1]
      p.moveTo(px + pr, py)
      p.arc(px, py, pr, 0, TAU)
    }
    c.fillStyle = 'rgba(255,255,255,0.3)'
    c.fill(spk[0])
    c.fillStyle = 'rgba(91,58,26,0.3)'
    c.fill(spk[1])
    c.fillStyle = radial(c, x - r * 0.25, y - r * 0.28, 0, r * 0.45, ['rgba(255,255,255,0.35)', 'rgba(255,255,255,0)'])
    c.fillRect(x - r, y - r, r * 2, r * 2)
    c.restore()
    sparkle(c, x - r * 0.28, y - r * 0.3, r * 0.08, '#FFFFFF', 0.4 + 0.4 * Math.sin(t * 2.2))
  },
  human: (c, x, y, r, t) => {
    const H = r * 1.7
    const top = y - H / 2
    const g = lin(c, 0, top, 0, top + H, ['#F1F5F9', '#CBD5E1'])
    c.fillStyle = 'rgba(0,0,0,0.3)'
    c.beginPath()
    c.ellipse(x, top + H * 0.985, H * 0.16, H * 0.025, 0, 0, TAU)
    c.fill()
    c.save()
    c.lineCap = 'round'
    dot(c, x, top + H * 0.075, H * 0.068, '#F1F5F9')
    fillRR(c, x - H * 0.095, top + H * 0.165, H * 0.19, H * 0.34, H * 0.07, g)
    const sw = Math.sin(t * 1.2) * 0.02
    c.strokeStyle = g
    c.lineWidth = H * 0.052
    c.beginPath()
    c.moveTo(x - H * 0.1, top + H * 0.2)
    c.lineTo(x - H * (0.15 + sw), top + H * 0.47)
    c.moveTo(x + H * 0.1, top + H * 0.2)
    c.lineTo(x + H * (0.15 + sw), top + H * 0.47)
    c.stroke()
    c.lineWidth = H * 0.068
    c.beginPath()
    c.moveTo(x - H * 0.045, top + H * 0.5)
    c.lineTo(x - H * 0.055, top + H * 0.96)
    c.moveTo(x + H * 0.045, top + H * 0.5)
    c.lineTo(x + H * 0.055, top + H * 0.96)
    c.stroke()
    c.restore()
    const hx = x + H * 0.32
    const lw = Math.max(1, r * 0.012)
    line(c, hx, top, hx, top + H, 'rgba(56,189,248,0.75)', lw)
    line(c, hx - H * 0.03, top, hx + H * 0.03, top, 'rgba(56,189,248,0.75)', lw)
    line(c, hx - H * 0.03, top + H, hx + H * 0.03, top + H, 'rgba(56,189,248,0.75)', lw)
    if (r > 30) text(c, '1.7 m', hx + H * 0.04, y, { size: r * 0.1, weight: 800, fam: 'num', color: '#7DD3FC', align: 'left' })
  },
  peak: (c, x, y, r, t) => {
    const b = y + r * 0.52
    const S: Pt = [x - r * 0.06, y - r * 0.64]
    const R2: Pt = [x + r * 0.5, y - r * 0.18]
    // 后面的山
    polyFill(c, [[x + r * 0.02, b], R2, [x + r * 0.98, b]], '#334155')
    polyFill(c, [R2, [x + r * 0.62, y - r * 0.04], [x + r * 0.53, y - r * 0.08], [x + r * 0.44, y - r * 0.02]], '#CBD5E1')
    // 主峰：左边受光、右边背光
    polyFill(c, [[x - r * 0.95, b], S, [x + r * 0.05, b]], lin(c, x - r, 0, x, 0, ['#94A3B8', '#64748B']))
    polyFill(c, [S, [x + r * 0.74, b], [x + r * 0.05, b]], '#3B4A5E')
    // 雪顶
    polyFill(c, [S, [x - r * 0.25, y - r * 0.35], [x - r * 0.15, y - r * 0.4], [x - r * 0.08, y - r * 0.32], [x - r * 0.03, y - r * 0.42]], '#F8FAFC')
    polyFill(c, [S, [x - r * 0.03, y - r * 0.42], [x + r * 0.06, y - r * 0.36], [x + r * 0.17, y - r * 0.43]], '#CBD5E1')
    line(c, x - r, b, x + r, b, 'rgba(226,232,240,0.4)', Math.max(1, r * 0.01))
    if (r > 30) {
      const fy = S[1] - r * 0.16
      line(c, S[0], S[1], S[0], fy, '#E2E8F0', Math.max(1, r * 0.01))
      const wv = Math.sin(t * 4) * r * 0.01
      polyFill(c, [[S[0], fy], [S[0] + r * 0.1, fy + r * 0.025 + wv], [S[0], fy + r * 0.055]], '#EF4444')
    }
  },
  earth: (c, x, y, r, t) => {
    const R = r * 0.8
    glow(c, x, y, R * 1.3, '#38BDF8', 0.3)
    c.save()
    circle(c, x, y, R)
    c.clip()
    c.fillStyle = radial(c, x - R * 0.35, y - R * 0.35, R * 0.05, R * 1.5, ['#4F8EF7', '#1D4ED8', '#0B1E4A'])
    c.fillRect(x - R, y - R, R * 2, R * 2)
    // 大陆：每块由 3 团圆滑色块拼成，经度随自转移过去，正交投影压扁
    const spin = t * 0.22
    for (let k = 0; k < 9; k++) {
      const lon0 = (k / 9) * TAU + hash(k, 51) * 0.5 + spin
      const lat0 = (hash(k, 52) - 0.5) * 1.6
      for (let q = 0; q < 3; q++) {
        const j = k * 3 + q
        const lon = lon0 + (hash(j, 58) - 0.5) * 0.5
        const lat = lat0 + (hash(j, 59) - 0.5) * 0.45
        if (Math.cos(lon) * Math.cos(lat) <= 0.03) continue
        const sz = R * (0.12 + hash(j, 53) * 0.14)
        c.save()
        c.translate(x + Math.sin(lon) * Math.cos(lat) * R, y - Math.sin(lat) * R)
        c.scale(Math.max(0.08, Math.cos(lon)), Math.max(0.08, Math.cos(lat)))
        blobPath(
          c,
          Array.from({ length: 7 }, (_, s): Pt => {
            const a = (s / 7) * TAU
            const rr = sz * (0.6 + hash(j * 7 + s, 54) * 0.5)
            return [Math.cos(a) * rr, Math.sin(a) * rr]
          })
        )
        c.fillStyle = q === 2 && hash(k, 55) > 0.6 ? '#C8A464' : hash(j, 56) > 0.5 ? '#2E9D5B' : '#3C8D4A'
        c.fill()
        c.restore()
      }
    }
    // 极冠
    c.fillStyle = 'rgba(241,245,249,0.88)'
    c.beginPath()
    c.ellipse(x, y - R * 0.97, R * 0.42, R * 0.09, 0, 0, TAU)
    c.fill()
    c.beginPath()
    c.ellipse(x, y + R * 0.98, R * 0.34, R * 0.07, 0, 0, TAU)
    c.fill()
    // 云带
    for (let k = 0; k < 9; k++) {
      const lon = hash(k, 56) * TAU + t * 0.3
      const lat = (hash(k, 57) - 0.5) * 1.8
      if (Math.cos(lon) <= 0.05) continue
      c.fillStyle = `rgba(255,255,255,${(0.32 + 0.2 * hash(k, 60)).toFixed(3)})`
      c.beginPath()
      c.ellipse(x + Math.sin(lon) * Math.cos(lat) * R, y - Math.sin(lat) * R, R * (0.14 + hash(k, 61) * 0.14) * Math.cos(lon), R * 0.03, 0.12, 0, TAU)
      c.fill()
    }
    // 高光
    c.fillStyle = radial(c, x - R * 0.42, y - R * 0.45, 0, R * 0.7, ['rgba(255,255,255,0.2)', 'rgba(255,255,255,0)'])
    c.fillRect(x - R, y - R, R * 2, R * 2)
    // 晨昏线：右下压暗
    c.fillStyle = lin(c, x - R * 0.2, y - R * 0.3, x + R, y + R * 0.5, ['rgba(2,6,23,0)', 'rgba(2,6,23,0.72)'])
    c.fillRect(x - R, y - R, R * 2, R * 2)
    c.restore()
    c.strokeStyle = 'rgba(125,211,252,0.6)'
    c.lineWidth = Math.max(1, R * 0.025)
    circle(c, x, y, R)
    c.stroke()
  },
  sun: (c, x, y, r, t) => {
    const R = r * 0.74
    c.save()
    c.globalCompositeOperation = 'lighter'
    glow(c, x, y, R * 1.7, '#F97316', 0.4)
    glow(c, x, y, R * 1.25, '#FDBA74', 0.4)
    c.restore()
    c.fillStyle = radial(c, x, y, 0, R, [
      [0, '#FFFBEB'],
      [0.45, '#FDE68A'],
      [0.82, '#FB923C'],
      [1, '#EA580C']
    ])
    circle(c, x, y, R)
    c.fill()
    c.save()
    circle(c, x, y, R)
    c.clip()
    // 米粒组织：两档透明度交替闪
    const gr = [new Path2D(), new Path2D()]
    for (let k = 0; k < 70; k++) {
      const a = hash(k, 61) * TAU + t * 0.05
      const rr = Math.sqrt(hash(k, 62)) * R
      const px = x + Math.cos(a) * rr
      const py = y + Math.sin(a) * rr
      const pr = R * (0.025 + hash(k, 63) * 0.035)
      gr[k % 2].moveTo(px + pr, py)
      gr[k % 2].arc(px, py, pr, 0, TAU)
    }
    gr.forEach((p, i) => {
      c.fillStyle = rgba('#EA580C', 0.15 + 0.08 * Math.sin(t * 2 + i * Math.PI))
      c.fill(p)
    })
    c.restore()
    // 日珥：贴着边缘拱起来的小环
    c.save()
    c.globalCompositeOperation = 'lighter'
    c.strokeStyle = rgba('#FB923C', 0.55)
    c.lineWidth = Math.max(1, R * 0.03)
    for (let k = 0; k < 3; k++) {
      const a = -0.9 + k * 2.3
      c.beginPath()
      c.arc(x + Math.cos(a) * R, y + Math.sin(a) * R, R * (0.09 + 0.025 * Math.sin(t * 1.3 + k)), a - Math.PI / 2, a + Math.PI / 2)
      c.stroke()
    }
    c.restore()
    // 同比例的地球
    const ex = x + R * 1.18
    const ey = y + R * 0.66
    dot(c, ex, ey, Math.max(1, R / 109), '#60A5FA')
    if (r > 40) text(c, '同比例的地球', ex, ey + Math.max(9, r * 0.06) * 1.2, { size: Math.max(9, r * 0.06), weight: 800, color: '#BFDBFE' })
  },
  solar: (c, x, y, r, t) => {
    const AU = [0.39, 0.72, 1, 1.52, 5.2, 9.58, 19.2, 30.1]
    const COL = ['#A8A29E', '#FCD34D', '#60A5FA', '#F87171', '#FDBA74', '#FDE68A', '#67E8F9', '#818CF8']
    const sq = 0.42
    c.save()
    c.globalCompositeOperation = 'lighter'
    glow(c, x, y, r * 0.16, '#FDBA74', 0.9)
    c.restore()
    dot(c, x, y, Math.max(1.2, r * 0.035), '#FFF7D6')
    AU.forEach((au, i) => {
      // 轨道半径按平方根压缩，不然内行星全挤在中间
      const rr = r * 0.92 * Math.sqrt(au / 30.1)
      c.strokeStyle = 'rgba(226,232,240,0.18)'
      c.lineWidth = 1
      c.beginPath()
      c.ellipse(x, y, rr, rr * sq, 0, 0, TAU)
      c.stroke()
      const a = hash(i, 81) * TAU + (t * 0.8) / Math.pow(au, 0.8)
      dot(c, x + Math.cos(a) * rr, y + Math.sin(a) * rr * sq, Math.max(1, r * (i >= 4 ? 0.022 : 0.014)), COL[i])
    })
  },
  galaxy: (c, x, y, r, t) => {
    const sq = 0.62
    const rot = t * 0.06
    const arm = (rr: number): number => Math.log(rr / (r * 0.06)) * 1.9
    c.save()
    c.globalCompositeOperation = 'lighter'
    c.save()
    c.translate(x, y)
    c.scale(1, sq)
    c.fillStyle = radial(c, 0, 0, 0, r, ['rgba(165,180,252,0.2)', 'rgba(165,180,252,0.06)', 'rgba(165,180,252,0)'])
    circle(c, 0, 0, r)
    c.fill()
    c.restore()
    // 480 颗星按「颜色 × 亮度档」分 9 条路径一次填完
    const COLS = ['#FDE68A', '#A5B4FC', '#E0E7FF']
    const paths = Array.from({ length: 9 }, () => new Path2D())
    for (let k = 0; k < 480; k++) {
      const f = Math.pow(hash(k, 71), 0.8)
      const rr = r * (0.06 + 0.9 * f)
      const th = (k % 2) * Math.PI + arm(rr) + (hash(k, 72) - 0.5) * (0.55 + f * 0.3) + rot
      const ci = f < 0.25 ? 0 : hash(k, 74) > 0.55 ? 1 : 2
      const px = x + Math.cos(th) * rr
      const py = y + Math.sin(th) * rr * sq
      const pr = Math.max(0.6, r * 0.005 * (1 + hash(k, 73) * 1.6))
      const p = paths[ci * 3 + Math.min(2, Math.floor(f * 3))]
      p.moveTo(px + pr, py)
      p.arc(px, py, pr, 0, TAU)
    }
    paths.forEach((p, i) => {
      c.fillStyle = rgba(COLS[Math.floor(i / 3)], 0.3 + 0.5 * (1 - ((i % 3) + 0.5) / 3))
      c.fill(p)
    })
    glow(c, x, y, r * 0.22, '#FDE68A', 0.75)
    c.restore()
    // 太阳的位置：距银心约 2.6 万光年（银盘半径约 5 万光年）
    if (r > 50) {
      const a = arm(r * 0.52) + rot + 0.3
      const sx = x + Math.cos(a) * r * 0.52
      const sy = y + Math.sin(a) * r * 0.52 * sq
      c.strokeStyle = 'rgba(253,230,138,0.95)'
      c.lineWidth = 1
      circle(c, sx, sy, r * 0.03)
      c.stroke()
      text(c, '太阳在这里', sx + r * 0.05, sy - r * 0.05, { size: Math.max(9, r * 0.06), weight: 800, color: '#FDE68A', align: 'left' })
    }
  },
  nucleus: (c, x, y, r, t) => {
    // 质子（红）中子（灰）按黄金角螺旋紧密堆在一起，整体微微颤动
    glow(c, x, y, r * 0.95, '#FB7185', 0.22)
    const N = 14
    const br = r * 0.2
    const P2: Array<[number, number, number]> = []
    for (let k = 0; k < N; k++) {
      const rr = br * 1.05 * Math.sqrt(k)
      const a = k * 2.39996 + t * 0.15
      P2.push([x + Math.cos(a) * rr + Math.sin(t * 9 + k) * r * 0.008, y + Math.sin(a) * rr * 0.92, k])
    }
    // 从后往前画：外圈先画，看起来像一团球
    for (let i = N - 1; i >= 0; i--) {
      const [px, py, k] = P2[i]
      ball(c, px, py, br, hash(k, 95) > 0.5 ? '#F87171' : '#CBD5E1')
    }
  },
  nearstar: (c, x, y, r, t) => {
    const fld = new Path2D()
    for (let k = 0; k < 60; k++) {
      const px = x + (hash(k, 101) - 0.5) * r * 1.9
      const py = y + (hash(k, 102) - 0.5) * r * 1.9
      const pr = Math.max(0.5, r * 0.006 * (1 + hash(k, 103) * 2))
      fld.moveTo(px + pr, py)
      fld.arc(px, py, pr, 0, TAU)
    }
    c.fillStyle = 'rgba(226,232,240,0.45)'
    c.fill(fld)
    const sx = x - r * 0.62
    const px = x + r * 0.62
    line(c, sx, y, px, y, 'rgba(226,232,240,0.5)', Math.max(1, r * 0.008), [r * 0.03, r * 0.03])
    c.save()
    c.globalCompositeOperation = 'lighter'
    glow(c, sx, y, r * 0.2, '#FDE68A', 0.9)
    glow(c, px, y, r * 0.14 * (1 + 0.15 * Math.sin(t * 3)), '#F87171', 0.9)
    c.restore()
    dot(c, sx, y, Math.max(1, r * 0.03), '#FFF7D6')
    dot(c, px, y, Math.max(1, r * 0.022), '#FECACA')
    if (r > 50) {
      const fs = Math.max(9, r * 0.06)
      text(c, '太阳', sx, y + r * 0.13, { size: fs, weight: 800, color: '#FDE68A' })
      text(c, '比邻星', px, y + r * 0.13, { size: fs, weight: 800, color: '#FCA5A5' })
      text(c, '4.2 光年', x, y - r * 0.07, { size: fs, weight: 800, fam: 'num', color: '#E2E8F0' })
    }
  },
  cluster: (c, x, y, r, t) => {
    // 球状星团：越往中心越密
    c.save()
    c.globalCompositeOperation = 'lighter'
    glow(c, x, y, r * 0.75, '#FDE68A', 0.35)
    const ps = [new Path2D(), new Path2D()]
    for (let k = 0; k < 320; k++) {
      const a = hash(k, 111) * TAU
      const rr = Math.pow(hash(k, 112), 1.8) * r * 0.85
      const px = x + Math.cos(a) * rr
      const py = y + Math.sin(a) * rr
      const pr = Math.max(0.5, r * 0.006 * (1 + hash(k, 113) * 1.5))
      const p = ps[hash(k, 114) > 0.7 ? 1 : 0]
      p.moveTo(px + pr, py)
      p.arc(px, py, pr, 0, TAU)
    }
    c.fillStyle = rgba('#FEF3C7', 0.6 + 0.1 * Math.sin(t * 2))
    c.fill(ps[0])
    c.fillStyle = rgba('#BFDBFE', 0.7)
    c.fill(ps[1])
    c.restore()
  },
  group: (c, x, y, r, t) => {
    // 本星系群：银河系、仙女座两个大旋涡 + 一圈矮星系
    const spiral = (gx: number, gy: number, gr: number, tilt: number, rot: number, col: string): void => {
      c.save()
      c.translate(gx, gy)
      c.rotate(rot)
      c.scale(1, tilt)
      c.fillStyle = radial(c, 0, 0, 0, gr, [rgba(col, 0.75), rgba(col, 0.25), rgba(col, 0)])
      circle(c, 0, 0, gr)
      c.fill()
      c.strokeStyle = rgba(col, 0.55)
      c.lineWidth = Math.max(1, gr * 0.06)
      for (let s = 0; s < 2; s++) {
        c.beginPath()
        for (let q = 0; q <= 24; q++) {
          const f = q / 24
          const a = s * Math.PI + f * 4 + t * 0.1
          const rr = gr * (0.15 + 0.8 * f)
          if (q) c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
          else c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
        }
        c.stroke()
      }
      c.restore()
    }
    c.save()
    c.globalCompositeOperation = 'lighter'
    spiral(x - r * 0.35, y + r * 0.1, r * 0.22, 0.6, 0.3, '#C7D2FE')
    spiral(x + r * 0.38, y - r * 0.12, r * 0.3, 0.42, -0.5, '#E9D5FF')
    for (let k = 0; k < 12; k++) {
      const a = hash(k, 121) * TAU
      const rr = r * (0.3 + hash(k, 122) * 0.55)
      glow(c, x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.8, r * (0.025 + hash(k, 123) * 0.03), '#E0E7FF', 0.8)
    }
    c.restore()
    if (r > 50) {
      const fs = Math.max(9, r * 0.055)
      text(c, '银河系', x - r * 0.35, y + r * 0.32, { size: fs, weight: 800, color: '#C7D2FE' })
      text(c, '仙女座星系', x + r * 0.38, y + r * 0.12, { size: fs, weight: 800, color: '#E9D5FF' })
    }
  },
  cosmos: (c, x, y, r, t) => {
    // 宇宙大尺度结构：星系团连成的纤维网；边缘是宇宙微波背景
    c.save()
    circle(c, x, y, r * 0.92)
    c.clip()
    c.fillStyle = radial(c, x, y, 0, r * 0.92, ['rgba(30,27,75,0.85)', 'rgba(15,12,40,0.9)'])
    c.fillRect(x - r, y - r, r * 2, r * 2)
    const N = 64
    const pts: Pt[] = Array.from({ length: N }, (_, k): Pt => {
      const a = hash(k, 91) * TAU
      const rr = Math.sqrt(hash(k, 92)) * r * 0.9
      return [x + Math.cos(a) * rr, y + Math.sin(a) * rr]
    })
    c.globalCompositeOperation = 'lighter'
    // 纤维按距离分 3 档、节点按颜色分 2 档，各一条路径；只给最亮的几个星系团加光晕
    const lim = r * 0.26
    const fil = [new Path2D(), new Path2D(), new Path2D()]
    for (let i = 0; i < N; i++) {
      for (let j = i + 1; j < N; j++) {
        const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1])
        if (d >= lim) continue
        const p = fil[Math.min(2, Math.floor((d / lim) * 3))]
        p.moveTo(pts[i][0], pts[i][1])
        p.lineTo(pts[j][0], pts[j][1])
      }
    }
    c.lineWidth = Math.max(0.6, r * 0.006)
    fil.forEach((p, b) => {
      c.strokeStyle = rgba('#A78BFA', 0.35 * (1 - (b + 0.5) / 3))
      c.stroke(p)
    })
    const nodes = [new Path2D(), new Path2D()]
    pts.forEach(([px, py], k) => {
      const pr = Math.max(0.6, r * (0.006 + hash(k, 93) * 0.01))
      const p = nodes[k % 3 ? 0 : 1]
      p.moveTo(px + pr, py)
      p.arc(px, py, pr, 0, TAU)
      if (hash(k, 94) > 0.84) glow(c, px, py, r * (0.04 + hash(k, 93) * 0.03), k % 3 ? '#C4B5FD' : '#F0ABFC', 0.55 + 0.3 * Math.sin(t * 2 + k))
    })
    c.fillStyle = rgba('#DDD6FE', 0.9)
    c.fill(nodes[0])
    c.fillStyle = rgba('#F5D0FE', 0.9)
    c.fill(nodes[1])
    c.restore()
    c.save()
    c.globalCompositeOperation = 'lighter'
    c.strokeStyle = rgba('#FB923C', 0.45)
    c.lineWidth = Math.max(1, r * 0.03)
    circle(c, x, y, r * 0.92)
    c.stroke()
    c.restore()
    dot(c, x, y, Math.max(1, r * 0.012), '#FFFFFF')
    if (r > 50) {
      const fs = Math.max(9, r * 0.055)
      text(c, '我们在中心', x, y + r * 0.08, { size: fs, weight: 800, color: '#E9D5FF' })
      text(c, '宇宙微波背景', x, y - r * 0.84, { size: fs, weight: 800, color: '#FED7AA' })
    }
  }
}

/** [名称, 尺寸（m）, 尺寸说明, 冷知识, 插图] */
const MAG_STOPS: Array<[string, number, string, string, string]> = [
  ['质子', 1.7e-15, '直径约 1.7 fm（飞米）', '由 3 个夸克组成，靠胶子「粘」在一起', 'proton'],
  ['原子', 1e-10, '直径约 0.1 nm', '原子核只有原子直径的十万分之一，原子里几乎是空的', 'atom'],
  ['DNA', 2e-9, '双螺旋直径约 2 nm', '一个细胞里的 DNA 全部拉直，大约有 2 米长', 'dna'],
  ['病毒', 1e-7, '新冠病毒直径约 100 nm', '比细菌小得多，普通光学显微镜看不见', 'virus'],
  ['红细胞', 7.5e-6, '直径约 7.5 μm', '双凹圆盘形，能挤过比自己还细的毛细血管', 'rbc'],
  ['沙粒', 5e-4, '细沙直径约 0.5 mm', '肉眼能分辨的极限大约是 0.1 mm', 'sand'],
  ['人', 1.7, '身高约 1.7 m', '一个成年人大约由 30 万亿个细胞组成', 'human'],
  ['珠穆朗玛峰', 8849, '海拔 8848.86 m', '地球表面的最高点，现在每年还在长高几毫米', 'peak'],
  ['地球', 1.2742e7, '直径约 12742 km', '沿赤道绕一圈约 40075 km', 'earth'],
  ['太阳', 1.3927e9, '直径约 139 万 km', '直径上能并排放下 109 个地球', 'sun'],
  ['太阳系', 9e12, '海王星轨道直径约 60 AU', '阳光要走 4 个多小时才能到达海王星', 'solar'],
  ['银河系', 1e21, '直径约 10 万光年', '太阳绕银河系中心转一圈，大约要 2.3 亿年', 'galaxy'],
  ['可观测宇宙', 8.8e26, '直径约 930 亿光年', '比「138 亿年 × 光速」大得多——空间本身一直在膨胀', 'cosmos'],
  // 以下只在缩放途中「路过」（不作为停靠站），填补站与站之间空着的量级
  ['原子核', 1e-14, '直径约 10 fm', '质子和中子挤在一起，靠强相互作用束缚', 'nucleus'],
  ['比邻星', 4e16, '距离约 4.2 光年', '离太阳最近的恒星', 'nearstar'],
  ['球状星团', 9.5e17, '直径约 100 光年', '几十万颗古老恒星挤成一团', 'cluster'],
  ['本星系群', 9.5e22, '直径约 1000 万光年', '银河系、仙女座星系和几十个矮星系', 'group']
]

/** 量级 → 这个尺度上常用的单位 */
const magUnit = (n: number): string =>
  n <= -13 ? '飞米 fm' : n <= -10 ? '皮米 pm' : n <= -7 ? '纳米 nm' : n <= -4 ? '微米 μm' : n === -3 ? '毫米 mm' : n <= -1 ? '厘米 cm' : n <= 2 ? '米 m' : n <= 10 ? '千米 km' : n <= 14 ? '天文单位 AU' : '光年 ly'

/** 科学计数法（1–1000 m 直接写） */
const sciM = (v: number): string => {
  const ex = Math.floor(Math.log10(v) + 1e-9)
  if (ex >= 0 && ex <= 3) return `${num4(v)} m`
  return `${Number((v / 10 ** ex).toPrecision(2))} × 10^${ex} m`
}

const SCIENCE_C: MotionAssetDef[] = [
  motion({
    id: 'sci-magnitude',
    name: '数量级之旅',
    cat: 'science',
    sec: 9,
    build: 2,
    note: '从质子到可观测宇宙的「十的幂次」之旅：底部是一把对数标尺（每一大格 10 倍，格内小刻度按 log2…log9 排，像计算尺那样越往右越密），刻度一路滑过 fm、nm、μm、mm、m、km、AU、光年；中间的取景圈像镜头一样连续缩放——上一个物体缩成一个点，下一个更大尺度的物体从外面收进画面（质子、原子、DNA、病毒、红细胞、沙粒、人、珠峰、地球、太阳、太阳系、银河系、可观测宇宙），旁边给出真实尺寸、科学计数法、比上一站大多少倍和一句冷知识。每站停留时间按片段时长自动分配',
    params: [
      P.pick('range', '范围', 'all', [
        ['all', '全程：质子 → 宇宙'],
        ['micro', '微观：质子 → 人'],
        ['macro', '宏观：人 → 宇宙']
      ]),
      P.text('text', '标题', '数量级之旅'),
      P.accent(CYAN)
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', CYAN)
      const rg = m.s('range')
      const idx = rg === 'micro' ? [0, 1, 2, 3, 4, 5, 6] : rg === 'macro' ? [6, 7, 8, 9, 10, 11, 12] : [0, 1, 3, 4, 6, 8, 9, 11, 12]
      const st = idx.map((i) => MAG_STOPS[i])
      const n = st.length
      const lg = st.map((s) => Math.log10(s[1]))
      const ka = m.k(0, 0.5)
      if (ka <= 0) return
      m.alpha(ka)
      // 节奏：0.8 s 后出发；每站前 45% 停留、后 55% 缩放到下一站；末站多停一会
      const per = Math.max(0.55, (m.D - 2.25) / Math.max(1, n - 1))
      const sp = Math.max(0, m.T - 0.8) / per
      const i0 = Math.min(n - 1, Math.floor(sp))
      const ft = i0 >= n - 1 ? 0 : E.io3(clamp((sp - i0 - 0.45) / 0.55))
      const e = i0 >= n - 1 ? lg[n - 1] : lerp(lg[i0], lg[i0 + 1], ft)
      const cf = i0 + ft
      const ci = Math.round(cf)
      const ra = clamp(1 - Math.abs(cf - ci) * 2.6)
      const ne = Math.round(e)
      const vx = m.P ? z.cx : m.w * 0.5
      const vy = m.P ? m.h * 0.3 : m.h * 0.4
      const Rv = m.P ? m.h * 0.135 : m.h * 0.235
      // 取景圈：缩放的十进制圆环 + 当前和相邻两站的插图
      glow(c, vx, vy, Rv * 1.4, acc, 0.12)
      c.fillStyle = radial(c, vx, vy, 0, Rv, [rgba('#13213D', 0.95), rgba(NAVY, 0.96)])
      circle(c, vx, vy, Rv)
      c.fill()
      c.save()
      circle(c, vx, vy, Rv * 0.985)
      c.clip()
      const g0 = Rv * 0.62
      for (let nn = Math.floor(e) - 2; nn <= Math.floor(e) + 2; nn++) {
        const rad = g0 * Math.pow(10, nn - e)
        if (rad < u * 1.5 || rad > Rv * 3) continue
        const fa = clamp(Math.min((rad - u * 1.5) / (Rv * 0.15), (Rv * 1.6 - rad) / (Rv * 0.6)))
        c.strokeStyle = rgba(acc, 0.22 * fa)
        c.lineWidth = 1
        c.setLineDash([u * 0.4, u * 0.8])
        circle(c, vx, vy, rad)
        c.stroke()
        c.setLineDash([])
        if (rad < Rv * 0.95 && rad > Rv * 0.2) fx(c, `10^${nn} m`, vx + rad * 0.707 + u * 0.6, vy - rad * 0.707 - u * 0.6, { size: u * 1.2, weight: 700, fam: 'num', color: rgba(acc, 0.6 * fa), align: 'left' })
      }
      // 所有物体都参与缩放（不停靠的那些在途中一闪而过），站与站之间不会空着
      for (const S of MAG_STOPS) {
        const ls = Math.log10(S[1]) - e
        if (ls > 0.75 || ls < -1.6) continue
        const al = ls > 0 ? clamp(1 - ls / 0.75) : clamp(1 + ls / 1.6)
        const rr = g0 * Math.pow(10, ls)
        if (al <= 0.01 || rr < 0.6) continue
        const paint = MAG_GLYPH[S[4]] ?? MAG_GLYPH.atom
        c.save()
        c.globalAlpha *= al
        paint(c, vx, vy, rr, m.t)
        c.restore()
      }
      c.restore()
      c.strokeStyle = rgba(acc, 0.85)
      c.lineWidth = Math.max(1.5, u * 0.28)
      circle(c, vx, vy, Rv)
      c.stroke()
      const tr = -e * 0.4
      for (let k = 0; k < 72; k++) {
        const a = (k / 72) * TAU + tr
        const big = k % 6 === 0
        const r1 = Rv * (big ? 1.075 : 1.05)
        line(c, vx + Math.cos(a) * Rv * 1.025, vy + Math.sin(a) * Rv * 1.025, vx + Math.cos(a) * r1, vy + Math.sin(a) * r1, rgba(acc, big ? 0.8 : 0.35), 1)
      }
      // 对数标尺
      const kr = m.k(0.15, 0.6)
      const rx0 = z.L
      const rw = z.W
      // 标尺分三层：上面一排是物体名，中间刻度，下面 10ⁿ
      const ry = m.P ? m.h * 0.595 : m.h * 0.685
      const rh = u * (m.P ? 9.5 : 11)
      const nameY = ry + u * (m.P ? 2.1 : 2.4)
      const tY = ry + u * (m.P ? 4.2 : 4.8)
      const tH = u * (m.P ? 2.8 : 3.6)
      const rcx = vx
      glass(c, rx0, ry, rw, rh, u * 1.2, { tint: NAVY, a: 0.9 })
      const pd = rw / (m.P ? 6.5 : 9.5)
      const fade = (x: number): number => clamp(1 - Math.pow(Math.abs(x - rcx) / (rw / 2 - u * 1.5), 4))
      c.save()
      c.beginPath()
      c.rect(rx0 + u * 0.5, ry, rw - u, rh)
      c.clip()
      line(c, rx0, tY, rx0 + rw, tY, 'rgba(226,232,240,0.18)', 1)
      for (let nn = Math.floor(e - 6.5); nn <= Math.ceil(e + 6.5); nn++) {
        const x = rcx + (nn - e) * pd
        const tri = ((nn % 3) + 3) % 3 === 0
        // 格内小刻度一条路径画完（log2…log9），透明度按格中点淡出
        const fm = fade(x + pd * 0.5) * kr
        if (fm > 0) {
          c.beginPath()
          for (let d = 2; d <= 9; d++) {
            const xm = x + Math.log10(d) * pd
            c.moveTo(xm, tY)
            c.lineTo(xm, tY + tH * (d === 5 ? 0.48 : 0.3))
          }
          c.strokeStyle = rgba('#E2E8F0', 0.42 * fm)
          c.lineWidth = 1
          c.stroke()
        }
        const fa = fade(x) * kr
        if (fa <= 0) continue
        line(c, x, tY, x, tY + tH * (tri ? 1 : 0.78), rgba('#E2E8F0', 0.95 * fa), Math.max(1, u * 0.2))
        fx(c, `10^${nn}`, x, ry + rh - u * (m.P ? 1.9 : 2.2), { size: u * (tri ? 1.5 : 1.35), weight: tri ? 800 : 600, fam: 'num', color: rgba('#E2E8F0', fa * (tri ? 0.95 : 0.7)) })
      }
      const MARKS: Array<[string, number, boolean]> = [...MAG_STOPS.map((s): [string, number, boolean] => [s[0], Math.log10(s[1]), false]), ['1 AU', Math.log10(1.496e11), true], ['1 光年', Math.log10(9.461e15), true]]
      for (const [nm, v, spc] of MARKS) {
        const x = rcx + (v - e) * pd
        const fa = fade(x) * kr
        if (fa <= 0.02) continue
        const on = !spc && Math.abs(v - e) < 0.12
        const col = spc ? AMBER : on ? acc : '#E2E8F0'
        line(c, x, tY - u * 0.9, x, tY, rgba(col, 0.9 * fa), Math.max(1, u * 0.18))
        if (on) pill(c, nm, x, nameY, { size: u * 1.35, bg: acc, color: NAVY, weight: 900, align: 'center', a: fa })
        else text(c, nm, x, nameY, { size: u * 1.3, weight: 700, color: spc ? AMBER : 'rgba(226,232,240,0.8)', a: fa })
      }
      c.restore()
      // 指针
      line(c, rcx, tY - u * 0.4, rcx, tY + tH + u * 0.5, acc, Math.max(1.5, u * 0.3))
      c.fillStyle = acc
      c.beginPath()
      c.moveTo(rcx - u * 0.85, tY - u * 0.9)
      c.lineTo(rcx + u * 0.85, tY - u * 0.9)
      c.lineTo(rcx, tY + u * 0.3)
      c.closePath()
      c.fill()
      glow(c, rcx, tY + tH * 0.4, u * 3, acc, 0.35 * kr)
      if (!m.P) line(c, vx, vy + Rv * 1.09, vx, ry - u * 0.6, rgba(acc, 0.5 * kr), 1, [u * 0.5, u * 0.5])
      // 读数
      const kp = m.k(0.3, 0.5)
      if (kp <= 0) return
      m.alpha(ka * kp)
      const S = st[ci]
      const ratio = (): string => {
        const d = lg[ci] - lg[ci - 1]
        return d < 3.5 ? `${fmtNum(Math.round(10 ** d), { sep: true })} 倍` : `10^${Math.round(d)} 倍`
      }
      // 旅程进度条（从第一站到最后一站，按量级线性排）
      const trip = (x0: number, x1: number, y: number, labels: boolean): void => {
        const tX = (v: number): number => lerp(x0, x1, (v - lg[0]) / (lg[n - 1] - lg[0]))
        line(c, x0, y, x1, y, 'rgba(255,255,255,0.14)', Math.max(1, u * 0.3))
        line(c, x0, y, tX(e), y, acc, Math.max(1.5, u * 0.3))
        lg.forEach((v, j) => dot(c, tX(v), y, u * (j === ci ? 0.75 : 0.5), j <= cf + 0.01 ? acc : 'rgba(255,255,255,0.35)'))
        glow(c, tX(e), y, u * 2, acc, 0.6)
        dot(c, tX(e), y, u * 0.55, '#FFFFFF')
        if (labels) {
          text(c, st[0][0], x0, y + u * 2.6, { size: u * 1.35, weight: 700, color: MUTED, align: 'left' })
          text(c, st[n - 1][0], x1, y + u * 2.6, { size: u * 1.35, weight: 700, color: MUTED, align: 'right' })
        }
      }
      if (m.P) {
        const tw = measure(c, m.s('text'), { size: u * 3.2, weight: 900 })
        glass(c, z.cx - tw / 2 - u * 3, m.h * 0.125 - u * 3, tw + u * 6, u * 6, u * 3, { tint: NAVY, a: 0.8 })
        text(c, m.s('text'), z.cx, m.h * 0.125, { size: u * 3.2, weight: 900, color: '#FFFFFF' })
        const px = z.L
        const pw = z.W
        const py = m.h * 0.45
        const ph = m.h * 0.125
        panel(c, px, py, pw, ph, acc, u)
        const ix = px + u * 3.5
        const iw = pw - u * 7
        fx(c, `10^${ne} m`, ix, py + u * 5.6, { size: u * 4.4, weight: 900, fam: 'num', color: '#FFFFFF', align: 'left' })
        text(c, `${magUnit(ne)} 级`, ix, py + u * 10.2, { size: u * 1.6, weight: 800, color: acc, align: 'left' })
        m.alpha(ka * kp * ra)
        text(c, S[0], ix + iw, py + u * 5.4, { size: u * 3.4, weight: 900, color: '#FFFFFF', align: 'right', maxW: iw * 0.5 })
        text(c, S[2], ix + iw, py + u * 10.2, { size: u * 1.6, weight: 800, color: acc, align: 'right', maxW: iw * 0.6 })
        para(c, S[3], ix, py + u * 14.4, { size: u * 1.5, weight: 600, color: '#FFFFFF', align: 'left', maxW: iw, lines: 2, lh: 1.45 })
        m.alpha(ka * kp)
        trip(ix, ix + iw, py + ph - u * 3, false)
        return
      }
      const pw = vx - Rv * 1.1 - u * 3 - z.L
      const py = vy - Rv
      const ph = Rv * 2
      // 左：量级
      panel(c, z.L, py, pw, ph, acc, u)
      const lx = z.L + u * 3.5
      const lw = pw - u * 7
      text(c, m.s('text'), lx, py + u * 4.8, { size: u * 2.6, weight: 900, color: '#FFFFFF', align: 'left', maxW: lw })
      text(c, `每一大格 = 10 倍 · 跨越 ${Math.round(lg[n - 1] - lg[0])} 个数量级`, lx, py + u * 8.6, { size: u * 1.45, weight: 600, color: MUTED, align: 'left', maxW: lw })
      line(c, lx, py + u * 11.5, lx + lw, py + u * 11.5, 'rgba(255,255,255,0.08)', 1)
      text(c, '当前量级', lx, py + u * 15, { size: u * 1.5, weight: 700, color: MUTED, align: 'left' })
      fx(c, `10^${ne} m`, lx, py + u * 22, { size: u * 6.2, weight: 900, fam: 'num', color: '#FFFFFF', align: 'left', maxW: lw })
      text(c, `${magUnit(ne)} 级`, lx, py + u * 28, { size: u * 1.9, weight: 800, color: acc, align: 'left' })
      text(c, `第 ${ci + 1} / ${n} 站`, lx + lw, py + ph - u * 11.6, { size: u * 1.45, weight: 800, color: '#FFFFFF', align: 'right' })
      trip(lx, lx + lw, py + ph - u * 8, true)
      // 右：这一站
      const qx = vx + Rv * 1.1 + u * 3
      const qw = z.R - qx
      panel(c, qx, py, qw, ph, acc, u)
      const sx = qx + u * 3.5
      const sw = qw - u * 7
      m.alpha(ka * kp * ra)
      text(c, S[0], sx, py + u * 6.6, { size: u * 4.2, weight: 900, color: '#FFFFFF', align: 'left', maxW: sw })
      text(c, S[2], sx, py + u * 12.4, { size: u * 2, weight: 800, color: acc, align: 'left', maxW: sw })
      fx(c, sciM(S[1]), sx, py + u * 16.6, { size: u * 1.7, weight: 700, fam: 'num', color: MUTED, align: 'left', maxW: sw })
      line(c, sx, py + u * 19.8, sx + sw, py + u * 19.8, 'rgba(255,255,255,0.08)', 1)
      para(c, S[3], sx, py + u * 23.6, { size: u * 1.7, weight: 600, color: '#FFFFFF', align: 'left', maxW: sw, lines: 3, lh: 1.5 })
      if (ci > 0) {
        text(c, `比上一站「${st[ci - 1][0]}」大`, sx, py + ph - u * 9, { size: u * 1.5, weight: 700, color: MUTED, align: 'left', maxW: sw })
        fx(c, `约 ${ratio()}`, sx, py + ph - u * 4.8, { size: u * 2.8, weight: 900, color: acc, align: 'left', maxW: sw })
      } else text(c, '旅程从这里出发 →', sx, py + ph - u * 5, { size: u * 1.8, weight: 800, color: acc, align: 'left' })
    }
  }),

  motion({
    id: 'sci-lightspeed',
    name: '光速有多快',
    cat: 'science',
    sec: 8,
    build: 6.6,
    note: '光到底有多快，三种场景：①太阳 → 八大行星：光从太阳出发，波前一路扫过各行星，到达时弹出真实的光行时间（地球 8 分 19 秒、木星 43 分、海王星 4 小时 10 分）——距离按平方根压缩、时钟按平方加速，所以波前在画面上匀速推进；②地球 ⇄ 月球：按真实大小和真实距离摆放（中间正好放得下 30 个地球），激光脉冲按真实光速飞 1.26 秒到月面反射镜再返回（阿波罗月面激光测距）；③1 秒绕地球 7.5 圈：慢放 5 倍演示，绕过一圈后整条轨道留下余辉，旁边对比民航客机、高铁、步行绕一圈要多久',
    params: [
      P.pick('scene', '场景', 'solar', [
        ['solar', '太阳 → 八大行星'],
        ['moon', '地球 ⇄ 月球（真实速度）'],
        ['earth', '1 秒绕地球 7.5 圈']
      ]),
      P.text('text', '标题', '光速有多快'),
      P.accent('#FDE68A')
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FDE68A')
      const sc = m.s('scene')
      const ka = m.k(0, 0.5)
      if (ka <= 0) return
      m.alpha(ka)
      const C_KM = 299792.458
      // 标题卡
      const sub = sc === 'earth' ? '光速 299 792 km/s · 赤道周长 40 075 km' : 'c = 299 792 458 m/s'
      const ts = u * (m.P ? 3 : 2.9)
      const tw = Math.max(measure(c, m.s('text'), { size: ts, weight: 900 }), measure(c, sub, { size: u * 1.5, weight: 700, fam: 'num' }))
      const hw = tw + u * 7
      const hx = m.P ? z.cx - hw / 2 : z.L
      const hy = m.P ? m.h * 0.1 : m.h * 0.09
      // 标题卡最后画（压在图解的光晕上面）
      const head = (): void => {
        glass(c, hx, hy, hw, u * 9, u * 1.4, { tint: NAVY, a: 0.86 })
        fillRR(c, hx + u * 1.4, hy, hw - u * 2.8, Math.max(1.5, u * 0.3), u * 0.2, acc)
        text(c, m.s('text'), hx + u * 3.5, hy + u * 3.8, { size: ts, weight: 900, color: '#FFFFFF', align: 'left' })
        text(c, sub, hx + u * 3.5, hy + u * 7, { size: u * 1.5, weight: 700, fam: 'num', color: acc, align: 'left' })
      }
      // 读数卡：[标签, 数值, 颜色]
      const hud = (x: number, y: number, w: number, rows: Array<[string, string, string]>, big: number): void => {
        const h = u * (3.2 + rows.length * 4.6)
        glass(c, x, y, w, h, u * 1.4, { tint: NAVY, a: 0.86 })
        rows.forEach(([lb, v, col], i) => {
          const yy = y + u * (3.6 + i * 4.6)
          text(c, lb, x + u * 3, yy, { size: u * 1.45, weight: 700, color: MUTED, align: 'left' })
          text(c, v, x + w - u * 3, yy, { size: u * (i === 0 ? big : 1.9), weight: 900, fam: 'num', color: col, align: 'right', maxW: w * 0.62 })
        })
      }
      const cnTime = (s: number): string => {
        if (s < 3600) {
          const S = Math.round(s)
          return `${Math.floor(S / 60)} 分 ${S % 60} 秒`
        }
        const M = Math.round(s / 60)
        return `${Math.floor(M / 60)} 小时 ${M % 60} 分`
      }
      const hms = (s: number): string => {
        const S = Math.floor(s)
        return `${Math.floor(S / 3600)}:${String(Math.floor((S % 3600) / 60)).padStart(2, '0')}:${String(S % 60).padStart(2, '0')}`
      }

      if (sc === 'moon') {
        // ── 地球 ⇄ 月球：真实大小、真实距离、真实光速 ──
        const RE = 6371
        const RM = 1737
        const DEM = 384400
        const y0 = m.P ? m.h * 0.37 : m.h * 0.5
        const xE = z.L + u * 6
        const xM = z.R - u * 4
        const kpx = (xM - xE) / DEM
        const rE = RE * kpx
        const rM = RM * kpx
        const bh = Math.max(rE * 2.6, u * 13)
        glass(c, z.L, y0 - bh / 2, z.W, bh, u * 1.6, { tint: NAVY, a: 0.82 })
        // 中间能并排放下 30 个地球
        const k30 = m.k(0.4, 1.2, E.lin)
        for (let i = 1; i <= 29; i++) {
          if (i / 29 > k30) break
          c.strokeStyle = 'rgba(96,165,250,0.16)'
          c.lineWidth = 1
          circle(c, xE + rE * 2 * i, y0, rE)
          c.stroke()
        }
        const paintE = MAG_GLYPH.earth
        paintE(c, xE, y0, rE / 0.8, m.t)
        c.fillStyle = radial(c, xM - rM * 0.35, y0 - rM * 0.4, rM * 0.1, rM * 1.1, ['#F1F5F9', '#94A3B8', '#475569'])
        circle(c, xM, y0, rM)
        c.fill()
        glow(c, xM, y0, rM * 3, '#E2E8F0', 0.25)
        const lb: TO = { size: u * 1.5, weight: 800, color: '#FFFFFF' }
        text(c, '地球', xE, y0 + bh / 2 - u * 2.2, lb)
        text(c, '月球', xM, y0 + bh / 2 - u * 2.2, lb)
        text(c, '中间正好放得下 30 个地球', (xE + xM) / 2, y0 - bh / 2 + u * 2.4, { size: u * 1.35, weight: 700, color: 'rgba(147,197,253,0.85)' })
        // 尺寸线
        const dy = y0 + bh / 2 + u * 3
        line(c, xE, dy, xM, dy, 'rgba(226,232,240,0.55)', 1)
        line(c, xE, dy - u * 0.8, xE, dy + u * 0.8, 'rgba(226,232,240,0.55)', 1)
        line(c, xM, dy - u * 0.8, xM, dy + u * 0.8, 'rgba(226,232,240,0.55)', 1)
        pill(c, '平均距离 384 400 km · 真实比例', (xE + xM) / 2, dy, { size: u * 1.4, bg: 'rgba(8,12,24,0.92)', color: '#E2E8F0', weight: 800, align: 'center', fam: 'num' })
        // 激光脉冲：按真实时间飞（不跟着时间轴压缩），每 3.4 s 发一次
        const ts1 = (DEM - RE - RM) / C_KM
        const cyc = 3.4
        const tp = m.t < 0.8 ? -1 : (m.t - 0.8) % cyc
        const xa = xE + rE
        const xb = xM - rM
        const pulse = (x: number, dir: number, col: string): void => {
          const len = 0.05 * C_KM * kpx
          c.save()
          c.globalCompositeOperation = 'lighter'
          c.strokeStyle = lin(c, x - dir * len, 0, x, 0, [rgba(col, 0), rgba(col, 0.95)])
          c.lineWidth = Math.max(2, u * 0.45)
          c.lineCap = 'round'
          c.beginPath()
          c.moveTo(x - dir * len, y0)
          c.lineTo(x, y0)
          c.stroke()
          glow(c, x, y0, u * 2.4, col, 0.9)
          c.restore()
          dot(c, x, y0, Math.max(1.5, u * 0.35), '#FFFFFF')
        }
        let st = '准备发射'
        let el = 0
        let km = 0
        if (tp >= 0) {
          el = Math.min(tp, ts1 * 2)
          line(c, xa, y0, xb, y0, rgba('#F87171', 0.18), 1)
          if (tp < ts1) {
            const x = lerp(xa, xb, tp / ts1)
            line(c, xa, y0, x, y0, rgba('#F87171', 0.35), Math.max(1, u * 0.2))
            pulse(x, 1, '#F87171')
            st = '飞向月球'
            km = tp * C_KM
          } else if (tp < ts1 * 2) {
            const x = lerp(xb, xa, (tp - ts1) / ts1)
            line(c, x, y0, xb, y0, rgba(acc, 0.35), Math.max(1, u * 0.2))
            pulse(x, -1, acc)
            st = '月面反射镜返回'
            km = tp * C_KM
            const fl = 1 - clamp((tp - ts1) / 0.5)
            if (fl > 0) ripples(c, xM, y0, tp - ts1, 0.5, u * 5, rgba('#FFFFFF', fl), Math.max(1, u * 0.2), 2)
          } else {
            st = '收到回波'
            km = ts1 * 2 * C_KM
            const fl = 1 - clamp((tp - ts1 * 2) / 0.6)
            if (fl > 0) glow(c, xE, y0, rE * 3, acc, 0.8 * fl)
          }
        }
        const hwid = m.P ? z.W : u * 36
        hud(m.P ? z.L : z.R - hwid, m.P ? y0 + bh / 2 + u * 7 : m.h * 0.09, hwid, [
          ['光已飞行', `${el.toFixed(2)} s`, '#FFFFFF'],
          ['飞行距离', `${fmtNum(Math.round(km), { sep: true })} km`, acc],
          ['状态', st, tp >= ts1 * 2 ? acc : '#E2E8F0']
        ], 3.6)
        const ny = m.P ? y0 + bh / 2 + u * 26.5 : dy + u * 6
        para(c, `单程约 ${ts1.toFixed(2)} 秒，往返约 ${(ts1 * 2).toFixed(2)} 秒——阿波罗宇航员在月面留下了反射镜，地面用激光往返测距，精度达到厘米级`, z.L, ny, {
          size: u * 1.5,
          weight: 700,
          color: '#FFFFFF',
          align: 'left',
          maxW: m.P ? z.W : z.W * 0.6,
          lines: 2,
          lh: 1.5,
          shadow: 'rgba(0,0,0,0.8)',
          blur: u * 0.8
        })
        head()
        return
      }

      if (sc === 'earth') {
        // ── 1 秒绕地球 7.5 圈（慢放 10 倍）──
        const gx = m.P ? z.cx : m.w * 0.33
        const gy = m.P ? m.h * 0.33 : m.h * 0.54
        const R = m.P ? z.W * 0.28 : m.h * 0.26
        const slow = 5
        const tl = Math.max(0, m.t - 0.8) / slow
        const per = 40075 / C_KM
        const laps = tl / per
        const rx = R * 1.2
        const ry = R * 0.36
        const rot = -0.22
        const ptE = (a: number): Pt => [gx + Math.cos(a) * rx * Math.cos(rot) - Math.sin(a) * ry * Math.sin(rot), gy + Math.cos(a) * rx * Math.sin(rot) + Math.sin(a) * ry * Math.cos(rot)]
        // 深空圆窗：边缘柔和收住，压在亮背景上也不会像一团脏影
        const RB = R * 1.5
        c.fillStyle = radial(c, gx, gy, 0, RB, [
          [0, 'rgba(4,8,22,0.92)'],
          [0.78, 'rgba(4,8,22,0.88)'],
          [0.93, 'rgba(4,8,22,0.55)'],
          [1, 'rgba(4,8,22,0)']
        ])
        circle(c, gx, gy, RB)
        c.fill()
        const stars = new Path2D()
        for (let k = 0; k < 50; k++) {
          const a = hash(k, 131) * TAU
          const rr = (0.3 + 0.62 * Math.sqrt(hash(k, 132))) * RB
          const pr = Math.max(0.6, u * 0.12 * (1 + hash(k, 133)))
          stars.moveTo(gx + Math.cos(a) * rr + pr, gy + Math.sin(a) * rr)
          stars.arc(gx + Math.cos(a) * rr, gy + Math.sin(a) * rr, pr, 0, TAU)
        }
        c.fillStyle = 'rgba(226,232,240,0.55)'
        c.fill(stars)
        const th = laps * TAU
        const orbit = (front: boolean): void => {
          // 光跑过一圈之后整条轨道都留着淡淡的余辉
          const lit = clamp(laps)
          c.strokeStyle = rgba(acc, (front ? 0.3 : 0.14) + lit * (front ? 0.25 : 0.12))
          c.lineWidth = Math.max(1, u * 0.16 * (1 + lit))
          c.beginPath()
          c.ellipse(gx, gy, rx, ry, rot, front ? 0 : Math.PI, front ? Math.PI : TAU)
          c.stroke()
          if (tl <= 0) return
          c.save()
          c.globalCompositeOperation = 'lighter'
          c.lineCap = 'round'
          const NS = 32
          const tail = 3
          for (let k = 0; k < NS; k++) {
            const a1 = th - tail * (1 - (k + 1) / NS)
            const a0 = th - tail * (1 - k / NS)
            const mid = (a0 + a1) / 2
            if (Math.sin(mid) > 0 !== front) continue
            const f = (k + 1) / NS
            const [x0, y0] = ptE(a0)
            const [x1, y1] = ptE(a1)
            c.strokeStyle = rgba(k > NS - 3 ? '#FFFFFF' : acc, 0.9 * f)
            c.lineWidth = Math.max(1.5, u * 0.5 * (0.4 + f * 0.6))
            c.beginPath()
            c.moveTo(x0, y0)
            c.lineTo(x1, y1)
            c.stroke()
          }
          const [hx2, hy2] = ptE(th)
          if (Math.sin(th) > 0 === front) glow(c, hx2, hy2, u * 3, acc, 0.9)
          c.restore()
        }
        orbit(false)
        MAG_GLYPH.earth(c, gx, gy, R / 0.8, m.t * 0.6)
        orbit(true)
        pill(c, `慢放 ×${slow}`, gx + R * 0.92, gy - R * 0.98, { size: u * 1.5, bg: 'rgba(8,12,24,0.9)', color: acc, weight: 900, align: 'left', stroke: rgba(acc, 0.6) })
        const kd = E.outBack(clamp((m.t - 0.8 - slow) / 0.45))
        if (kd > 0) {
          c.save()
          c.translate(gx, gy + R * 1.36)
          c.scale(kd, kd)
          pill(c, '1 秒 ≈ 7.5 圈', 0, 0, { size: u * 2.2, bg: acc, color: NAVY, weight: 900, align: 'center' })
          c.restore()
        }
        // 右侧 / 下方：读数 + 绕一圈要多久
        const px = m.P ? z.L : m.w * 0.62
        const pw = m.P ? z.W : z.R - px
        const py = m.P ? m.h * 0.535 : m.h * 0.26
        hud(px, py, pw, [
          ['光行时间', `${Math.min(tl, 1).toFixed(2)} s`, '#FFFFFF'],
          ['已绕赤道', `${Math.min(laps, 1 / per).toFixed(1)} 圈`, acc]
        ], 3.6)
        if (m.P) {
          para(c, '同样绕赤道一圈：民航客机要 44.5 小时，高铁要 4.8 天，步行要 334 天', z.L, py + u * 15.4, { size: u * 1.5, weight: 700, color: '#FFFFFF', align: 'left', maxW: z.W, lines: 2, lh: 1.5, shadow: 'rgba(0,0,0,0.85)', blur: u * 0.8 })
        } else {
          const by = py + u * 15
          glass(c, px, by, pw, m.h * 0.74 - by, u * 1.4, { tint: NAVY, a: 0.86 })
          text(c, '绕赤道一圈要多久', px + u * 3, by + u * 4, { size: u * 1.8, weight: 900, color: '#FFFFFF', align: 'left' })
          const ROWS: Array<[string, number, string]> = [
            ['光', per, `${per.toFixed(3)} 秒`],
            ['民航客机 900 km/h', 40075 / 900 * 3600, '44.5 小时'],
            ['高铁 350 km/h', 40075 / 350 * 3600, '4.8 天'],
            ['步行 5 km/h', 40075 / 5 * 3600, '334 天']
          ]
          const lmin = -1
          const lmax = 8
          ROWS.forEach(([nm, s, v], i) => {
            const yy = by + u * (9.5 + i * 5)
            const kb = m.k(0.6 + i * 0.15, 0.8, E.out3)
            text(c, nm, px + u * 3, yy - u * 1.1, { size: u * 1.4, weight: 700, color: i ? MUTED : acc, align: 'left' })
            text(c, v, px + pw - u * 3, yy - u * 1.1, { size: u * 1.5, weight: 900, fam: 'num', color: i ? '#FFFFFF' : acc, align: 'right' })
            const bw = pw - u * 6
            fillRR(c, px + u * 3, yy + u * 0.6, bw, u * 0.9, u * 0.45, 'rgba(255,255,255,0.07)')
            const f = clamp((Math.log10(s) - lmin) / (lmax - lmin))
            fillRR(c, px + u * 3, yy + u * 0.6, Math.max(u * 0.9, bw * f * kb), u * 0.9, u * 0.45, i ? 'rgba(148,163,184,0.75)' : acc)
          })
          text(c, '条长按对数刻度', px + pw - u * 3, by + u * 30.5, { size: u * 1.2, weight: 600, color: MUTED, align: 'right' })
        }
        head()
        return
      }

      // ── 太阳 → 八大行星 ──
      const PL: Array<[string, number, number, string]> = [
        ['水星', 0.387, 0.38, '#A8A29E'],
        ['金星', 0.723, 0.95, '#FCD34D'],
        ['地球', 1, 1, '#60A5FA'],
        ['火星', 1.524, 0.53, '#F87171'],
        ['木星', 5.203, 11.2, '#FDBA74'],
        ['土星', 9.537, 9.45, '#FDE68A'],
        ['天王星', 19.19, 4.0, '#67E8F9'],
        ['海王星', 30.07, 3.88, '#818CF8']
      ]
      const AUMAX = 30.07
      const Rs = m.P ? m.h * 0.085 : m.h * 0.2
      // 图解底板：横屏一条横带；竖屏一大块，轴从左上角斜向右下，内行星才排得开
      const band = m.P ? u * 24 : m.h * 0.17
      const bx0 = z.L
      const by0 = m.P ? m.h * 0.165 : m.h * 0.53 - band - u * 2
      const bh0 = m.P ? m.h * 0.41 : band * 2 + u * 4
      panel(c, bx0, by0, z.W, bh0, acc, u)
      c.save()
      c.beginPath()
      c.rect(bx0 + u * 0.4, by0 + u * 0.4, z.W - u * 0.8, bh0 - u * 0.8)
      c.clip()
      const scx = m.P ? z.L + Rs * 0.15 : z.L - Rs * 0.35
      const scy = m.P ? by0 + Rs * 0.3 : m.h * 0.53
      const ex = z.R - u * 3
      const ey = m.P ? m.h * 0.53 : scy
      const a0 = Math.atan2(ey - scy, ex - scx)
      const s0 = Rs + u * 2
      const s1 = Math.hypot(ex - scx, ey - scy)
      const rad = (au: number): number => s0 + (s1 - s0) * Math.sqrt(clamp(au / AUMAX))
      const at = (r: number): Pt => [scx + Math.cos(a0) * r, scy + Math.sin(a0) * r]
      const nx = Math.sin(a0)
      const ny = -Math.cos(a0)
      // 轨道切片（以太阳为圆心的弧）
      const kO = m.k(0.2, 0.8)
      for (const [, au] of PL) {
        const r = rad(au)
        const sp = Math.asin(Math.min(1, band / r))
        c.strokeStyle = rgba('#E2E8F0', 0.16 * kO)
        c.lineWidth = 1
        c.setLineDash([u * 0.5, u * 0.7])
        c.beginPath()
        c.arc(scx, scy, r, a0 - sp * kO, a0 + sp * kO)
        c.stroke()
        c.setLineDash([])
      }
      // 太阳
      c.save()
      c.globalCompositeOperation = 'lighter'
      glow(c, scx, scy, Rs * 1.9, '#F97316', 0.45)
      glow(c, scx, scy, Rs * 1.3, '#FDBA74', 0.5)
      c.restore()
      c.fillStyle = radial(c, scx, scy, 0, Rs, [
        [0, '#FFFBEB'],
        [0.5, '#FDE68A'],
        [0.85, '#FB923C'],
        [1, '#EA580C']
      ])
      circle(c, scx, scy, Rs)
      c.fill()
      // 波前：p = √(AU/AU_max) 匀速推进，对应的真实时间 t = 499 s × AU = 15005 s × p²
      const p = clamp((m.T - 0.9) / 5.5)
      const tSim = 499.005 * AUMAX * p * p
      const fr = s0 + (s1 - s0) * p
      if (p > 0) {
        const sp = Math.asin(Math.min(1, band / fr))
        const [bx, by] = at(fr)
        const g = lin(c, bx - nx * band, by - ny * band, bx + nx * band, by + ny * band, [rgba(acc, 0), rgba(acc, 1), rgba(acc, 0)])
        const gw = lin(c, bx - nx * band, by - ny * band, bx + nx * band, by + ny * band, ['rgba(255,255,255,0)', 'rgba(255,255,255,1)', 'rgba(255,255,255,0)'])
        // 余辉：身后一串同心弧，越往太阳方向越淡
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.strokeStyle = g
        c.lineWidth = u * 1.6
        const A0 = c.globalAlpha
        for (let q = 1; q <= 9; q++) {
          const rq = fr - q * u * 1.6
          if (rq <= s0) break
          const sq = Math.asin(Math.min(1, band / rq))
          c.globalAlpha = A0 * 0.16 * Math.pow(1 - q / 10, 1.6)
          c.beginPath()
          c.arc(scx, scy, rq, a0 - sq, a0 + sq)
          c.stroke()
        }
        c.restore()
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.strokeStyle = g
        c.lineWidth = u * 1.6
        c.globalAlpha *= 0.45
        c.beginPath()
        c.arc(scx, scy, fr, a0 - sp, a0 + sp)
        c.stroke()
        c.restore()
        c.strokeStyle = gw
        c.lineWidth = Math.max(1.5, u * 0.3)
        c.beginPath()
        c.arc(scx, scy, fr, a0 - sp, a0 + sp)
        c.stroke()
      }
      // 行星 + 到达标签（内行星上下错开两层）
      const LV = [2, -1, 1, -2, 1, -1, 1, -1]
      PL.forEach(([nm, au, rel, col], i) => {
        const r = rad(au)
        const [x, y] = at(r)
        const pr = u * (0.75 + 0.5 * Math.sqrt(rel))
        const hit = p >= Math.sqrt(au / AUMAX)
        const kh = hit ? clamp((p - Math.sqrt(au / AUMAX)) * 14) : 0
        if (hit && kh < 1) glow(c, x, y, pr * 4, acc, 0.8 * (1 - kh))
        if (nm === '土星') {
          c.strokeStyle = rgba('#FDE68A', 0.75)
          c.lineWidth = Math.max(1, u * 0.22)
          c.beginPath()
          c.ellipse(x, y, pr * 1.8, pr * 0.55, -0.35, 0, TAU)
          c.stroke()
        }
        ball(c, x, y, pr, col)
        if (!hit) {
          text(c, nm, x, y + pr + u * 1.8, { size: u * 1.3, weight: 700, color: 'rgba(226,232,240,0.75)' })
          return
        }
        const off = (Math.abs(LV[i]) === 2 ? u * 9.5 : u * 5.4) * Math.sign(LV[i])
        const tx2 = x + nx * off
        const ty2 = y + ny * off
        const kt = E.outBack(clamp(kh * 1.4))
        line(c, x + nx * pr * Math.sign(off), y + ny * pr * Math.sign(off), tx2, ty2, rgba('#FFFFFF', 0.55 * kt), 1)
        const lab = `${nm} ${cnTime(499.005 * au)}`
        const earth = nm === '地球'
        const al = tx2 > z.R - u * 10 ? 'right' : 'center'
        c.save()
        c.translate(tx2, ty2)
        c.scale(kt, kt)
        pill(c, lab, 0, 0, { size: u * 1.4, bg: earth ? acc : 'rgba(8,12,24,0.92)', color: earth ? NAVY : '#FFFFFF', weight: 900, align: al, stroke: earth ? undefined : rgba(col, 0.7) })
        c.restore()
      })
      const note = '距离按平方根压缩 · 行星大小没按比例'
      text(c, note, bx0 + z.W - u * 3, by0 + bh0 - u * 2.4, { size: u * 1.25, weight: 700, color: 'rgba(226,232,240,0.62)', align: 'right' })
      c.restore()
      // 读数
      const hwid = m.P ? z.W : u * 40
      hud(m.P ? z.L : z.R - hwid, m.P ? by0 + bh0 + u * 2 : m.h * 0.09, hwid, [
        ['光已飞行', hms(tSim), '#FFFFFF'],
        ['飞行距离', `${(tSim / 499.005).toFixed(2)} AU · ${fmtNum((tSim / 499.005) * 1.496, { dec: 2 })} 亿 km`, acc]
      ], 3.8)
      head()
    }
  }),

  motion({
    id: 'sci-photosynthesis',
    name: '光合作用',
    cat: 'science',
    sec: 9,
    build: 6.8,
    note: '叶绿体里的光合作用全过程：阳光照进来，类囊体（基粒）吸收光能把水分解、放出氧气，同时产生 ATP 和 NADPH 送进基质；二氧化碳从气孔进来，在基质的卡尔文循环里被固定、还原成葡萄糖。水、二氧化碳、氧气、葡萄糖都画成分子模型沿各自路线流动，下方总反应式 6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂ 随物质到达逐项点亮；旁边分光反应 / 暗反应讲清在哪里、做什么，并实时数出放出的氧气和合成的葡萄糖',
    params: [P.text('text', '标题', '光合作用'), P.text('sub', '副标题', '把光能变成储存在糖里的化学能'), P.accent('#4ADE80')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#4ADE80')
      const ka = m.k(0, 0.5)
      if (ka <= 0) return
      m.alpha(ka)
      const dx = z.L
      const dy = m.P ? m.h * 0.165 : m.h * 0.13
      const dw = m.P ? z.W : m.w * 0.6 - z.L
      const dh = m.P ? m.h * 0.31 : m.h * 0.74
      panel(c, dx, dy, dw, dh, acc, u)
      const eqH = u * (m.P ? 6.5 : 8)
      const cx = dx + dw * 0.53
      const cy = dy + (dh - eqH) * 0.53 + u
      const rx = dw * (m.P ? 0.36 : 0.35)
      const ry = (dh - eqH) * 0.3
      const Q = (fx0: number, fy0: number): Pt => [cx + fx0 * rx, cy + fy0 * ry]
      const T = m.T
      // ── 分子小模型 ──
      const co2 = (x: number, y: number, s: number, a: number): void => {
        const ox = Math.cos(a) * s * 0.95
        const oy = Math.sin(a) * s * 0.95
        ball(c, x - ox, y - oy, s * 0.62, '#F87171')
        ball(c, x + ox, y + oy, s * 0.62, '#F87171')
        ball(c, x, y, s * 0.56, '#9CA3AF')
      }
      const h2o = (x: number, y: number, s: number, a: number): void => {
        for (const d of [-0.91, 0.91]) ball(c, x + Math.cos(a + Math.PI / 2 + d) * s * 0.78, y + Math.sin(a + Math.PI / 2 + d) * s * 0.78, s * 0.38, '#F1F5F9')
        ball(c, x, y, s * 0.62, '#F87171')
      }
      const o2 = (x: number, y: number, s: number): void => {
        glow(c, x, y, s * 2.4, '#7DD3FC', 0.35)
        c.strokeStyle = 'rgba(186,230,253,0.55)'
        c.lineWidth = Math.max(1, s * 0.08)
        circle(c, x, y, s * 1.55)
        c.stroke()
        ball(c, x - s * 0.5, y, s * 0.6, '#F87171')
        ball(c, x + s * 0.5, y, s * 0.6, '#F87171')
      }
      const glu = (x: number, y: number, s: number, a: number): void => {
        const pts: Pt[] = Array.from({ length: 6 }, (_, i): Pt => [x + Math.cos(a + (i * Math.PI) / 3) * s * 1.2, y + Math.sin(a + (i * Math.PI) / 3) * s * 1.2])
        polyFill(c, pts, rgba(AMBER, 0.3))
        c.strokeStyle = AMBER
        c.lineWidth = Math.max(1.2, s * 0.2)
        c.lineJoin = 'round'
        c.beginPath()
        pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)))
        c.closePath()
        c.stroke()
        pts.forEach(([px, py], i) => dot(c, px, py, s * 0.26, i === 0 ? '#F87171' : '#E5E7EB'))
      }
      const ms = u * (m.P ? 1.05 : 1.25)
      // ── 叶绿体：双层膜 + 基质 ──
      const kc = m.k(0.1, 0.7)
      c.save()
      c.globalAlpha *= kc
      c.fillStyle = radial(c, cx - rx * 0.2, cy - ry * 0.3, ry * 0.2, rx * 1.1, ['rgba(134,239,172,0.3)', 'rgba(34,197,94,0.2)', 'rgba(20,83,45,0.4)'])
      c.beginPath()
      c.ellipse(cx, cy, rx, ry, 0, 0, TAU)
      c.fill()
      c.strokeStyle = rgba(acc, 0.85)
      c.lineWidth = Math.max(1.5, u * 0.32)
      c.stroke()
      c.strokeStyle = rgba(acc, 0.45)
      c.lineWidth = Math.max(1, u * 0.18)
      c.beginPath()
      c.ellipse(cx, cy, rx - u * 1.1, ry - u * 1.1, 0, 0, TAU)
      c.stroke()
      // 基粒（类囊体垛叠）+ 基质片层
      const G: Pt[] = [
        [-0.58, -0.16],
        [-0.28, -0.45],
        [0.06, -0.3],
        [-0.42, 0.3],
        [-0.1, 0.1],
        [0.32, -0.04]
      ]
      const gw = rx * 0.16
      const dh0 = ry * 0.07
      const gap = ry * 0.022
      const stackH = dh0 * 5 + gap * 4
      c.strokeStyle = 'rgba(134,239,172,0.4)'
      c.lineWidth = Math.max(1, u * 0.2)
      for (const [a, b] of [[0, 1], [1, 2], [0, 3], [3, 4], [4, 2], [2, 5], [4, 5]] as Array<[number, number]>) {
        const [x0, y0] = Q(G[a][0], G[a][1])
        const [x1, y1] = Q(G[b][0], G[b][1])
        c.beginPath()
        c.moveTo(x0, y0 + stackH * 0.1)
        c.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + ry * 0.08, x1, y1 + stackH * 0.1)
        c.stroke()
      }
      const lit = m.k(0.6, 0.6)
      G.forEach(([gx0, gy0], i) => {
        const [x, y] = Q(gx0, gy0)
        const pulse = 0.55 + 0.45 * Math.sin(m.t * 3 + i * 1.3)
        if (lit > 0) {
          c.save()
          c.globalCompositeOperation = 'lighter'
          glow(c, x, y, gw * 1.25, '#FDE68A', 0.28 * lit * pulse)
          c.restore()
        }
        for (let k = 0; k < 5; k++) {
          const yy = y - stackH / 2 + k * (dh0 + gap)
          fillRR(c, x - gw / 2, yy, gw, dh0, dh0 / 2, lin(c, 0, yy, 0, yy + dh0, ['#4ADE80', '#15803D']))
          strokeRR(c, x - gw / 2, yy, gw, dh0, dh0 / 2, 'rgba(187,247,208,0.6)', 1)
        }
      })
      c.restore()
      // ── 阳光：从左上角照进来，光子沿光线落到基粒上 ──
      const sx = dx + u * 7
      const sy = dy + u * 7
      const kl = m.k(0.3, 0.6)
      if (kl > 0) {
        c.save()
        c.globalAlpha *= kl
        c.globalCompositeOperation = 'lighter'
        glow(c, sx, sy, u * 9, '#FDBA74', 0.6)
        rays(c, sx, sy, u * 3.6, u * 6.2, 12, m.t * 0.3, rgba('#FDE68A', 0.75), 0.4)
        G.forEach(([gx0, gy0], i) => {
          const [x, y] = Q(gx0, gy0)
          c.strokeStyle = lin(c, sx, sy, x, y, [rgba('#FDE68A', 0.32), rgba('#FDE68A', 0.06)])
          c.lineWidth = Math.max(1, u * 0.5)
          c.beginPath()
          c.moveTo(sx, sy)
          c.lineTo(x, y)
          c.stroke()
          for (let q = 0; q < 2; q++) {
            const f = fract(m.t * 0.7 + i * 0.37 + q * 0.5)
            dot(c, lerp(sx, x, f), lerp(sy, y, f), u * 0.4, rgba('#FFF7D6', 0.9 * Math.sin(f * Math.PI)))
          }
        })
        c.restore()
        dot(c, sx, sy, u * 3.2, '#FDE68A')
        dot(c, sx, sy, u * 2.4, '#FFFBEB')
      }
      // ── 物质流：[路线, 开始, 周期, 个数]，第 i 个在 start + i·P/n 出发，P 秒走完 ──
      const flow = (pts: Pt[], start: number, per: number, n: number, paint: (x: number, y: number, f: number, i: number) => void): number => {
        const L = pathLength(pts)
        let arrived = 0
        for (let i = 0; i < n * 10; i++) {
          const q = (T - start) / per - i / n
          if (q < 0) break
          if (q >= 1) {
            arrived++
            continue
          }
          const [x, y] = ptAt(pts, q * L)
          c.save()
          c.globalAlpha *= clamp(q * 8) * clamp((1 - q) * 8)
          paint(x, y, q, i)
          c.restore()
        }
        return arrived
      }
      const g2 = Q(G[2][0], G[2][1])
      const g5 = Q(G[5][0], G[5][1])
      const cyc = Q(0.5, 0.42)
      const cr = ry * 0.26
      const pH2O = smoothPts([Q(0.03, 1.32), Q(0.04, 0.85), Q(0.05, 0.35), [g2[0], g2[1] + stackH * 0.55]], 8)
      const pO2 = smoothPts([[g2[0], g2[1] - stackH * 0.55], Q(0.1, -0.85), Q(0.2, -1.2), Q(0.3, -1.45)], 8)
      const pCO2 = smoothPts([[dx + u * 2.5, cy + ry * 0.66], Q(-0.82, 0.64), Q(0.05, 0.64), [cyc[0] - cr * 1.05, cyc[1] + cr * 0.2]], 8)
      const pATP = smoothPts([[g5[0], g5[1] + stackH * 0.55], Q(0.4, 0.14), [cyc[0], cyc[1] - cr * 1.05]], 8)
      const pGlu = smoothPts([[cyc[0] + cr * 0.75, cyc[1] + cr * 0.75], Q(0.75, 0.95), Q(0.92, 1.3)], 8)
      const tH = 0.9
      const PH = 1.8
      const tC = 1.2
      const PC = 2.2
      const tO = tH + PH
      const tA = tH + PH
      const tG = tC + PC + 0.8
      const PG = 2.4
      flow(pH2O, tH, PH, 3, (x, y, _f, i) => h2o(x, y, ms, 0.3 * Math.sin(m.t * 2 + i)))
      const nO2 = flow(pO2, tO, PH, 3, (x, y) => o2(x, y, ms))
      flow(pCO2, tC, PC, 3, (x, y, _f, i) => co2(x, y, ms, Math.sin(m.t * 1.5 + i) * 0.6))
      flow(pATP, tA, 0.9, 2, (x, y) => {
        glow(c, x, y, ms * 1.8, '#FBBF24', 0.6)
        dot(c, x, y, ms * 0.5, '#FDE68A')
      })
      const nGlu = flow(pGlu, tG, PG, 2, (x, y, _f, i) => glu(x, y, ms * 0.9, m.t * 0.6 + i))
      // 卡尔文循环
      const kcy = m.k(tC + PC - 0.3, 0.5)
      if (kcy > 0) {
        c.save()
        c.globalAlpha *= kcy
        c.strokeStyle = rgba(acc, 0.9)
        c.lineWidth = Math.max(1.5, u * 0.35)
        circle(c, cyc[0], cyc[1], cr)
        c.stroke()
        for (let k = 0; k < 3; k++) {
          const a = m.t * 1.4 + (k * TAU) / 3
          arrowHead(c, cyc[0] + Math.cos(a) * cr, cyc[1] + Math.sin(a) * cr, a + Math.PI / 2, u * 1.3, acc)
        }
        text(c, '卡尔文', cyc[0], cyc[1] - u * 1, { size: u * 1.35, weight: 900, color: '#DCFCE7' })
        text(c, '循环', cyc[0], cyc[1] + u * 1, { size: u * 1.35, weight: 900, color: '#DCFCE7' })
        c.restore()
      }
      // 标注
      const kt = m.k(1, 0.6)
      if (kt > 0) {
        const lab: TO = { size: u * 1.55, weight: 800, color: 'rgba(220,252,231,0.92)', a: kt }
        const ldr = rgba('#FFFFFF', 0.5 * kt)
        // 类囊体：从右上那摞基粒引出（左上是阳光的光路，标注别压在光线上）
        const lx0 = g5[0] + gw * 0.55
        const ly0 = g5[1] - stackH * 0.32
        const lx1 = g5[0] + gw * 1.25
        const ly1 = g5[1] - stackH * 0.95
        line(c, lx0, ly0, lx1, ly1, ldr, 1)
        dot(c, lx0, ly0, u * 0.32, rgba('#FFFFFF', 0.85 * kt))
        text(c, '类囊体（基粒）', lx1 + u * 0.6, ly1, { ...lab, align: 'left' })
        // 基质：卡尔文循环就在基质里，标在循环右边
        text(c, '基质', ...Q(0.79, 0.24), lab)
        // 叶绿体：左下膜外，引线指到外膜
        const [mx0, my0] = Q(Math.cos(TAU * 0.36), Math.sin(TAU * 0.36))
        const [mx1, my1] = Q(-0.78, 1.08)
        line(c, mx0, my0, mx1, my1, ldr, 1)
        dot(c, mx0, my0, u * 0.32, rgba('#FFFFFF', 0.85 * kt))
        text(c, '叶绿体', mx1 - u * 0.6, my1 + u * 0.7, { ...lab, size: u * 1.75, weight: 900, color: acc, align: 'right' })
        const [hx0, hy0] = pH2O[0]
        text(c, '水 ↑ 根部运来', hx0 + u * 1.5, hy0 - u * 0.5, { ...lab, align: 'left', color: '#FECACA' })
        const [ox1, oy1] = pO2[pO2.length - 1]
        text(c, '放出 O₂', ox1 + u * 2, oy1 + u * 1.5, { ...lab, align: 'left', color: '#BAE6FD' })
        text(c, 'CO₂ 从气孔进入', dx + u * 2.5, cy + ry * 0.66 - u * 2.6, { ...lab, align: 'left', color: '#E5E7EB' })
        const [gx1, gy1] = pGlu[pGlu.length - 1]
        text(c, '葡萄糖', gx1 - u * 1.5, gy1 + u * 1.4, { ...lab, align: 'right', color: '#FDE68A' })
      }
      // ── 总反应式：物质到达后逐项点亮 ──
      const arr = (t0: number): number => clamp((T - t0) / 0.4)
      const terms: Array<[string, string, number]> = [
        ['6CO2', '#E5E7EB', arr(tC + PC)],
        ['+', '#94A3B8', 1],
        ['6H2O', '#FECACA', arr(tH + PH)],
        ['→', acc, arr(tH + PH)],
        ['C6H12O6', '#FDE68A', arr(tG + PG)],
        ['+', '#94A3B8', 1],
        ['6O2', '#BAE6FD', arr(tO + PH)]
      ]
      const es = u * (m.P ? 2.2 : 2.7)
      const eo: TO = { size: es, weight: 900, fam: 'num' }
      const gapE = u * 1.2
      const ws = terms.map(([s]) => (s === '→' ? u * 9 : fxW(c, s, eo)))
      const tot = ws.reduce((p, q) => p + q, 0) + gapE * (terms.length - 1)
      const ey = dy + dh - eqH / 2 - u * 0.4
      line(c, dx + u * 2, ey - eqH / 2 + u * 0.2, dx + dw - u * 2, ey - eqH / 2 + u * 0.2, 'rgba(255,255,255,0.08)', 1)
      let ex = dx + dw / 2 - tot / 2
      terms.forEach(([s, col, k], i) => {
        const w = ws[i]
        const a = 0.3 + 0.7 * k
        if (s === '→') {
          line(c, ex, ey, ex + w - u * 0.6, ey, rgba(col, a), Math.max(1.5, u * 0.3))
          arrowHead(c, ex + w, ey, 0, u * 1.2, rgba(col, a))
          text(c, '光照', ex + w / 2, ey - u * 1.6, { size: u * 1.2, weight: 800, color: rgba('#FDE68A', a) })
          text(c, '叶绿体', ex + w / 2, ey + u * 1.7, { size: u * 1.2, weight: 800, color: rgba(acc, a) })
        } else {
          if (k > 0 && k < 1) glow(c, ex + w / 2, ey, w * 0.8, col, 0.5 * Math.sin(k * Math.PI))
          fx(c, s, ex, ey, { ...eo, color: rgba(col, a), align: 'left' })
        }
        ex += w + gapE
      })
      // ── 说明面板 ──
      const kp = m.k(0.5, 0.6)
      if (kp <= 0) return
      m.alpha(ka * kp)
      const px = m.P ? z.L : dx + dw + u * 3
      const pw = m.P ? z.W : z.R - px
      const py = m.P ? dy + dh + u * 2.5 : dy
      const ph = m.P ? m.h * 0.67 - py : dh
      panel(c, px, py, pw, ph, acc, u)
      const ix = px + u * 3.5
      const iw = pw - u * 7
      text(c, m.s('text'), ix, py + u * 4.6, { size: u * (m.P ? 2.6 : 3), weight: 900, color: '#FFFFFF', align: 'left', maxW: iw * 0.6 })
      text(c, m.s('sub'), ix, py + u * (m.P ? 8.4 : 8.6), { size: u * (m.P ? 1.4 : 1.5), weight: 600, color: MUTED, align: 'left', maxW: iw })
      const ST: Array<[string, string, string, string]> = [
        ['光反应', '类囊体薄膜上', '光能把水分解：放出 O₂，同时产生 ATP 和 NADPH', AMBER],
        ['暗反应', '叶绿体基质里', '卡尔文循环固定 CO₂，用 ATP、NADPH 还原成葡萄糖', acc]
      ]
      ST.forEach(([nm, where, what, col], i) => {
        const y = py + u * (m.P ? 12.8 + i * 6.6 : 14.5 + i * 11)
        const pwid = pill(c, nm, ix, y, { size: u * 1.5, bg: rgba(col, 0.18), color: col, weight: 900, align: 'left', stroke: rgba(col, 0.6) })
        text(c, where, ix + pwid + u * 1.4, y, { size: u * 1.45, weight: 700, color: MUTED, align: 'left' })
        if (m.P) text(c, what, ix, y + u * 3.2, { size: u * 1.5, weight: 700, color: '#FFFFFF', align: 'left', maxW: iw })
        else para(c, what, ix, y + u * 3.6, { size: u * 1.6, weight: 600, color: '#FFFFFF', align: 'left', maxW: iw, lines: 2, lh: 1.45 })
      })
      // 能量转换链：跟着过程逐格点亮（光照到 → ATP 送出 → 第一个葡萄糖出来）
      {
        const bt = py + u * (m.P ? 25.2 : 39.9)
        const bh = u * (m.P ? 4.2 : 4.4)
        if (!m.P) {
          line(c, ix, py + u * 34.1, ix + iw, py + u * 34.1, 'rgba(255,255,255,0.08)', 1)
          text(c, '能量怎么转换', ix, py + u * 37.5, { size: u * 1.45, weight: 700, color: MUTED, align: 'left' })
        }
        const CH: Array<[string, string, number]> = [
          ['光能', '#FDE68A', 0.6],
          ['ATP · NADPH', AMBER, tA],
          ['葡萄糖里的化学能', acc, tG + PG - 0.2]
        ]
        const cw = (iw - u * 6) / 3
        CH.forEach(([s, col, t0], i) => {
          const x0 = ix + i * (cw + u * 3)
          const kk = m.k(t0, 0.5)
          const a = 0.28 + 0.72 * kk
          if (kk > 0 && kk < 1) glow(c, x0 + cw / 2, bt + bh / 2, cw * 0.45, col, 0.35 * Math.sin(kk * Math.PI))
          fillRR(c, x0, bt, cw, bh, u * 1, rgba(col, 0.04 + 0.12 * kk))
          strokeRR(c, x0, bt, cw, bh, u * 1, rgba(col, 0.2 + 0.45 * kk), 1)
          text(c, s, x0 + cw / 2, bt + bh / 2, { size: u * 1.45, weight: 900, color: col, maxW: cw - u, a })
          if (i < 2) arrowHead(c, x0 + cw + u * 2.2, bt + bh / 2, 0, u * 1.1, rgba('#FFFFFF', 0.25 + 0.5 * m.k(CH[i + 1][2], 0.5)))
        })
      }
      // 实时计数
      const cyR = m.P ? py + u * 4.6 : py + u * 53
      const cnt = (lb: string, n: number, col: string, x: number, al: 'left' | 'right'): void => {
        if (m.P) {
          text(c, `${lb} ×${n}`, x, cyR, { size: u * 1.8, weight: 900, fam: 'num', color: col, align: al })
          return
        }
        text(c, lb, x, cyR, { size: u * 1.45, weight: 700, color: MUTED, align: al })
        text(c, `×${n}`, x, cyR + u * 4.2, { size: u * 3.6, weight: 900, fam: 'num', color: col, align: al })
      }
      if (m.P) {
        cnt('O₂', nO2, '#BAE6FD', ix + iw - u * 13, 'right')
        cnt('葡萄糖', nGlu, '#FDE68A', ix + iw, 'right')
      } else {
        line(c, ix, cyR - u * 3.4, ix + iw, cyR - u * 3.4, 'rgba(255,255,255,0.08)', 1)
        cnt('已放出氧气 O₂', nO2, '#BAE6FD', ix, 'left')
        cnt('已合成葡萄糖', nGlu, '#FDE68A', ix + iw, 'right')
        para(c, '地球大气里的氧气，几乎都来自光合作用', ix, py + ph - u * 4.4, { size: u * 1.45, weight: 700, color: rgba(acc, 0.95), align: 'left', maxW: iw, lines: 1 })
      }
    }
  })
]

// ── 月相：月面纹理 ───────────────────────────────────────────────────

/** 月球正面（北在上）的月海：[中心 x, 中心 y, 横半径, 纵半径]，单位是月面半径 */
const MARIA: Array<[number, number, number, number]> = [
  [-0.56, -0.02, 0.3, 0.42], // 风暴洋
  [-0.3, -0.44, 0.24, 0.2], // 雨海
  [0.13, -0.38, 0.15, 0.14], // 澄海
  [0.3, -0.08, 0.2, 0.15], // 静海
  [0.64, -0.3, 0.1, 0.08], // 危海
  [0.52, 0.18, 0.11, 0.14], // 丰富海
  [0.3, 0.3, 0.08, 0.08], // 酒海
  [-0.18, 0.34, 0.17, 0.13], // 云海
  [-0.5, 0.4, 0.09, 0.08], // 湿海
  [-0.02, -0.7, 0.32, 0.06] // 冷海
]
const MARIA_PTS: Pt[][] = MARIA.map(([mx, my, ax, ay], j) =>
  Array.from({ length: 10 }, (_, i): Pt => {
    const a = (i / 10) * TAU
    const q = 0.8 + 0.32 * hash(i, j + 3)
    return [mx + Math.cos(a) * ax * q, my + Math.sin(a) * ay * q]
  })
)
/** 环形山 [x, y, 半径]（第谷单独画） */
const CRATERS: Array<[number, number, number]> = Array.from({ length: 24 }, (_, i): [number, number, number] => {
  const a = hash(i, 41) * TAU
  const d = Math.sqrt(hash(i, 42)) * 0.84
  return [Math.cos(a) * d, Math.sin(a) * d, 0.02 + 0.05 * hash(i, 43) ** 2]
})

/** 月球正面：月海、环形山、第谷辐射纹、临边昏暗 */
function moonFace(c: C, x: number, y: number, r: number): void {
  c.save()
  circle(c, x, y, r)
  c.clip()
  c.fillStyle = radial(c, x - r * 0.25, y - r * 0.3, r * 0.1, r * 1.05, ['#F8FAFC', '#E2E8F0', '#A3AEBF'])
  c.fillRect(x - r, y - r, r * 2, r * 2)
  c.fillStyle = 'rgba(100,116,139,0.45)'
  for (const pts of MARIA_PTS) {
    blobPath(
      c,
      pts.map(([px, py]): Pt => [x + px * r, y + py * r])
    )
    c.fill()
  }
  c.beginPath()
  for (const [qx, qy, qr] of CRATERS) {
    const cx0 = x + qx * r
    const cy0 = y + qy * r
    c.moveTo(cx0 + qr * r, cy0)
    c.arc(cx0, cy0, qr * r, 0, TAU)
  }
  c.fillStyle = 'rgba(100,116,139,0.16)'
  c.fill()
  c.strokeStyle = 'rgba(71,85,105,0.4)'
  c.lineWidth = Math.max(0.6, r * 0.01)
  c.stroke()
  // 第谷环形山和它的辐射纹
  const tx = x - r * 0.12
  const ty = y + r * 0.7
  c.strokeStyle = 'rgba(248,250,252,0.24)'
  c.lineWidth = Math.max(0.6, r * 0.012)
  c.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + 0.3
    const L = r * (0.22 + 0.4 * hash(i, 7))
    c.moveTo(tx + Math.cos(a) * r * 0.04, ty + Math.sin(a) * r * 0.04)
    c.lineTo(tx + Math.cos(a) * L, ty + Math.sin(a) * L)
  }
  c.stroke()
  dot(c, tx, ty, r * 0.035, 'rgba(248,250,252,0.9)')
  c.fillStyle = radial(c, x, y, r * 0.5, r, ['rgba(15,23,42,0)', 'rgba(15,23,42,0.3)'])
  c.fillRect(x - r, y - r, r * 2, r * 2)
  c.restore()
}

/** 被照亮那部分的路径（北半球看）。th 是相位角：0 新月 → π 满月 → 2π；盈月右边亮，亏月左边亮 */
function moonLitPath(c: C, x: number, y: number, r: number, th: number): void {
  const t = ((th % TAU) + TAU) % TAU
  const wax = t <= Math.PI
  const k = Math.cos(t)
  const s = wax ? 1 : -1
  c.beginPath()
  c.arc(x, y, r, -Math.PI / 2, Math.PI / 2, !wax)
  // 晨昏线是半个椭圆：k > 0（月牙）凸向亮边，k < 0（凸月）凸向暗边
  const bulge = k > 0 ? s : -s
  c.ellipse(x, y, Math.max(0.001, r * Math.abs(k)), r, 0, Math.PI / 2, bulge > 0 ? -Math.PI / 2 : Math.PI * 1.5, bulge > 0)
  c.closePath()
}

/** 从地球上看到的月亮；tex=false 时只画亮暗两色（小图标用），暗面留一点地照 */
function moonPhase(c: C, x: number, y: number, r: number, th: number, tex: boolean): void {
  if (tex) {
    c.save()
    c.globalAlpha *= 0.17
    moonFace(c, x, y, r)
    c.restore()
  } else dot(c, x, y, r, 'rgba(51,65,85,0.9)')
  c.save()
  moonLitPath(c, x, y, r, th)
  c.clip()
  if (tex) moonFace(c, x, y, r)
  else dot(c, x, y, r * 1.05, '#E2E8F0')
  c.restore()
}

/** 从北极上空俯视的地球：北冰洋冰盖在中间，大陆绕极点逆时针转；背着太阳（右边）的半球是夜 */
function earthTop(c: C, x: number, y: number, R: number, spin: number): void {
  if (R <= 0.5) return
  glow(c, x, y, R * 1.5, '#38BDF8', 0.28)
  c.save()
  circle(c, x, y, R)
  c.clip()
  c.fillStyle = radial(c, x - R * 0.3, y - R * 0.3, R * 0.05, R * 1.3, ['#4F8EF7', '#1D4ED8', '#0B1E4A'])
  c.fillRect(x - R, y - R, R * 2, R * 2)
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + hash(k, 71) * 0.6 - spin
    const d = R * (0.5 + hash(k, 72) * 0.32)
    const sz = R * (0.17 + hash(k, 73) * 0.12)
    const px = x + Math.cos(a) * d
    const py = y + Math.sin(a) * d
    blobPath(
      c,
      Array.from({ length: 7 }, (_, s): Pt => {
        const b = (s / 7) * TAU
        const rr = sz * (0.6 + hash(k * 7 + s, 74) * 0.55)
        return [px + Math.cos(b) * rr, py + Math.sin(b) * rr]
      })
    )
    c.fillStyle = hash(k, 75) > 0.5 ? '#2E9D5B' : '#3C8D4A'
    c.fill()
  }
  c.fillStyle = 'rgba(241,245,249,0.92)'
  blobPath(
    c,
    Array.from({ length: 8 }, (_, s): Pt => {
      const b = (s / 8) * TAU - spin
      const rr = R * (0.22 + hash(s, 76) * 0.08)
      return [x + Math.cos(b) * rr, y + Math.sin(b) * rr]
    })
  )
  c.fill()
  c.fillStyle = lin(c, x - R * 0.06, 0, x + R * 0.5, 0, ['rgba(2,6,23,0)', 'rgba(2,6,23,0.8)'])
  c.fillRect(x - R, y - R, R * 2, R * 2)
  c.restore()
  c.strokeStyle = 'rgba(125,211,252,0.6)'
  c.lineWidth = Math.max(1, R * 0.03)
  circle(c, x, y, R)
  c.stroke()
}

/** [名称, 什么时候看得到, 为什么] */
const MOON_PH: Array<[string, string, string]> = [
  ['新月', '和太阳同升同落，淹没在阳光里看不见', '月球转到地球和太阳之间，亮面背对着我们'],
  ['蛾眉月', '傍晚出现在西边低空，亮边朝着落日', '亮面开始转过来，先露出右边细细一弯'],
  ['上弦月', '正午前后升起，日落时在正南，半夜落下', '日、地、月成直角，亮面一半朝着我们：右半边亮'],
  ['盈凸月', '下午升起，一直挂到后半夜', '亮面大半朝着我们，左边还缺一块'],
  ['满月', '日落时东升、日出时西落，整夜可见', '地球在太阳和月球之间，亮面正对着我们'],
  ['亏凸月', '入夜后才升起，一直挂到第二天上午', '亮面开始转走，右边先暗下去'],
  ['下弦月', '半夜升起，日出时在正南，正午前后落下', '再次成直角，只剩左半边亮'],
  ['残月', '黎明前出现在东边低空，亮边朝着太阳', '亮面快要完全背过去，只剩左边细细一弯']
]

/** 农历日期（1–30） */
const lunarDay = (d: number): string => {
  const n = '十一二三四五六七八九'
  if (d < 10) return `初${n[d]}`
  if (d === 10) return '初十'
  if (d < 20) return `十${n[d - 10]}`
  if (d === 20) return '二十'
  if (d < 30) return `廿${n[d - 20]}`
  return '三十'
}

// ── 地球历史一天 ─────────────────────────────────────────────────────

/** 宙：[名称, 开始（亿年前）, 颜色]（颜色参考国际地层年代表的色系） */
const EONS: Array<[string, number, string]> = [
  ['冥古宙', 46, '#D946EF'],
  ['太古宙', 40, '#F43F5E'],
  ['元古宙', 25, '#FB923C'],
  ['显生宙', 5.39, '#5EEAD4']
]

/** [亿年前, 事件, 距今] */
const EARTH_EV: Array<[number, string, string]> = [
  [46, '地球形成', '46 亿年前'],
  [38, '最早的生命（单细胞）', '约 38 亿年前'],
  [35, '蓝细菌开始光合作用', '约 35 亿年前'],
  [24, '大氧化事件：大气里有了氧', '约 24 亿年前'],
  [20, '真核细胞出现', '约 20 亿年前'],
  [5.39, '寒武纪生命大爆发', '5.4 亿年前'],
  [4.7, '植物登上陆地', '约 4.7 亿年前'],
  [2.3, '恐龙出现', '约 2.3 亿年前'],
  [0.66, '小行星撞击，恐龙灭绝', '6600 万年前'],
  [0.07, '人类和黑猩猩的祖先分家', '约 700 万年前'],
  [0.003, '智人出现', '约 30 万年前']
]

/** 钟面时间 HH:MM:SS（dec 时带一位小数秒） */
const clockStr = (h: number, dec = false): string => {
  const s = Math.max(0, h) * 3600
  const S = Math.floor(s + 1e-6)
  const p2 = (v: number): string => String(v).padStart(2, '0')
  const base = `${p2(Math.floor(S / 3600))}:${p2(Math.floor((S % 3600) / 60))}:${p2(S % 60)}`
  return dec ? `${base}.${Math.min(9, Math.floor((s - S) * 10))}` : base
}

/** 沿圆弧居中排一小段字：上半圈字头朝外，下半圈翻过来字头朝里（都能正着读） */
function arcLabel(c: C, s: string, cx: number, cy: number, r: number, mid: number, o: TO): void {
  const list = Array.from(s)
  const n = list.length
  const step = (o.size * 1.08) / r
  const flip = Math.sin(mid) > 0.05
  list.forEach((ch, i) => {
    const off = (i - (n - 1) / 2) * step
    const a = flip ? mid - off : mid + off
    c.save()
    c.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
    c.rotate(flip ? a - Math.PI / 2 : a + Math.PI / 2)
    text(c, ch, 0, 0, { ...o, align: 'center' })
    c.restore()
  })
}

// ── 能量金字塔 ───────────────────────────────────────────────────────

/** 食物链：[营养级, 代表生物, 插图, 能量 kJ, 颜色] */
const PYR: Array<[string, string, string, number, string]> = [
  ['生产者', '草', 'grass', 10000, '#22C55E'],
  ['初级消费者', '鼠', 'mouse', 1000, '#EAB308'],
  ['次级消费者', '蛇', 'snake', 100, '#F97316'],
  ['三级消费者', '鹰', 'eagle', 10, '#EF4444']
]

/** 食物链上的小插图（画在半径 r 的圆里，动物朝右），t 是真实秒数 */
const PYR_GLYPH: Record<string, Glyph> = {
  grass: (c, x, y, r, t) => {
    const by = y + r * 0.62
    for (let i = 0; i < 7; i++) {
      const bx = x + (i - 3) * r * 0.2
      const sway = Math.sin(t * 1.6 + i) * r * 0.06
      const hg = r * (0.78 + 0.4 * hash(i, 91))
      c.fillStyle = i % 2 ? '#22C55E' : '#16A34A'
      c.beginPath()
      c.moveTo(bx - r * 0.08, by)
      c.quadraticCurveTo(bx - r * 0.03 + sway * 0.5, by - hg * 0.6, bx + sway + (i - 3) * r * 0.06, by - hg)
      c.quadraticCurveTo(bx + r * 0.04 + sway * 0.5, by - hg * 0.5, bx + r * 0.09, by)
      c.closePath()
      c.fill()
    }
    const fx0 = x + r * 0.4
    const fy0 = y - r * 0.3
    line(c, fx0, fy0, x + r * 0.32, by, '#15803D', Math.max(1, r * 0.06))
    for (let k = 0; k < 5; k++) {
      const a = (k * TAU) / 5 + t * 0.3
      dot(c, fx0 + Math.cos(a) * r * 0.11, fy0 + Math.sin(a) * r * 0.11, r * 0.09, '#FEF3C7')
    }
    dot(c, fx0, fy0, r * 0.07, '#F59E0B')
  },
  mouse: (c, x, y, r, t) => {
    const s = r * 0.6
    const ox = x - s * 0.1
    c.strokeStyle = '#D6A8A0'
    c.lineWidth = Math.max(1, s * 0.08)
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(ox - s * 0.62, y + s * 0.28)
    c.bezierCurveTo(ox - s * 1.1, y + s * 0.4, ox - s * 1.15, y - s * 0.2, ox - s * 1.4, y - s * 0.05 + Math.sin(t * 2.4) * s * 0.08)
    c.stroke()
    c.lineCap = 'butt'
    c.fillStyle = '#A8A29E'
    c.beginPath()
    c.ellipse(ox - s * 0.05, y + s * 0.12, s * 0.7, s * 0.44, 0, 0, TAU)
    c.fill()
    c.beginPath()
    c.moveTo(ox + s * 0.3, y - s * 0.26)
    c.quadraticCurveTo(ox + s * 1.12, y - s * 0.02, ox + s * 1.08, y + s * 0.18)
    c.quadraticCurveTo(ox + s * 0.72, y + s * 0.4, ox + s * 0.28, y + s * 0.38)
    c.closePath()
    c.fill()
    dot(c, ox + s * 0.36, y - s * 0.32, s * 0.25, '#A8A29E')
    dot(c, ox + s * 0.36, y - s * 0.32, s * 0.15, '#F9A8D4')
    dot(c, ox + s * 0.7, y - s * 0.02, s * 0.065, '#1C1917')
    dot(c, ox + s * 1.08, y + s * 0.17, s * 0.065, '#F472B6')
    c.fillStyle = '#E7E5E4'
    c.beginPath()
    c.ellipse(ox + s * 0.28, y + s * 0.55, s * 0.16, s * 0.07, 0, 0, TAU)
    c.ellipse(ox - s * 0.42, y + s * 0.55, s * 0.2, s * 0.08, 0, 0, TAU)
    c.fill()
  },
  snake: (c, x, y, r, t) => {
    const s = r * 0.62
    const pts: Pt[] = Array.from({ length: 26 }, (_, i): Pt => {
      const q = i / 25
      return [x + (q - 0.55) * s * 2.1, y + s * 0.22 + Math.sin(q * Math.PI * 2.3 + t * 2) * s * 0.3 * (0.35 + q * 0.65)]
    })
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.strokeStyle = '#4D7C0F'
    c.lineWidth = s * 0.3
    c.beginPath()
    pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)))
    c.stroke()
    c.strokeStyle = 'rgba(190,242,100,0.9)'
    c.lineWidth = s * 0.11
    c.setLineDash([s * 0.16, s * 0.2])
    c.stroke()
    c.setLineDash([])
    const [hx, hy] = pts[pts.length - 1]
    c.fillStyle = '#4D7C0F'
    c.beginPath()
    c.ellipse(hx + s * 0.12, hy, s * 0.26, s * 0.18, 0, 0, TAU)
    c.fill()
    dot(c, hx + s * 0.2, hy - s * 0.07, s * 0.05, '#FEF08A')
    if (Math.sin(t * 5) > 0.1) {
      c.strokeStyle = '#EF4444'
      c.lineWidth = Math.max(1, s * 0.045)
      c.beginPath()
      c.moveTo(hx + s * 0.36, hy + s * 0.02)
      c.lineTo(hx + s * 0.52, hy + s * 0.02)
      c.lineTo(hx + s * 0.6, hy - s * 0.05)
      c.moveTo(hx + s * 0.52, hy + s * 0.02)
      c.lineTo(hx + s * 0.6, hy + s * 0.09)
      c.stroke()
    }
    c.lineCap = 'butt'
  },
  eagle: (c, x, y, r, t) => {
    const s = r * 0.58
    const fl = Math.sin(t * 3) * 0.12
    for (const sd of [-1, 1]) {
      c.save()
      c.translate(x, y)
      c.scale(sd, 1)
      c.fillStyle = '#7C3A12'
      c.beginPath()
      c.moveTo(s * 0.1, -s * 0.12)
      c.quadraticCurveTo(s * 0.62, -s * (0.58 + fl), s * 1.5, -s * (0.46 + fl * 1.6))
      c.lineTo(s * 1.32, -s * (0.27 + fl))
      c.lineTo(s * 1.42, -s * (0.19 + fl))
      c.lineTo(s * 1.18, -s * (0.09 + fl * 0.7))
      c.lineTo(s * 1.26, -s * (0.01 + fl * 0.5))
      c.lineTo(s * 0.98, s * 0.05)
      c.quadraticCurveTo(s * 0.52, s * 0.12, s * 0.1, s * 0.22)
      c.closePath()
      c.fill()
      c.restore()
    }
    c.fillStyle = '#5B2A0C'
    c.beginPath()
    c.ellipse(x, y + s * 0.1, s * 0.18, s * 0.44, 0, 0, TAU)
    c.fill()
    c.fillStyle = '#F5F5F4'
    c.beginPath()
    c.moveTo(x - s * 0.12, y + s * 0.46)
    c.lineTo(x - s * 0.24, y + s * 0.78)
    c.lineTo(x + s * 0.24, y + s * 0.78)
    c.lineTo(x + s * 0.12, y + s * 0.46)
    c.closePath()
    c.fill()
    dot(c, x, y - s * 0.38, s * 0.17, '#F5F5F4')
    c.fillStyle = '#FBBF24'
    c.beginPath()
    c.moveTo(x - s * 0.06, y - s * 0.3)
    c.lineTo(x + s * 0.06, y - s * 0.3)
    c.lineTo(x, y - s * 0.17)
    c.closePath()
    c.fill()
    dot(c, x - s * 0.07, y - s * 0.42, s * 0.032, '#1C1917')
    dot(c, x + s * 0.07, y - s * 0.42, s * 0.032, '#1C1917')
  }
}

// ── 进化树 ───────────────────────────────────────────────────────────

/** 进化树末端的剪影（半径 r 的圆里，朝右） */
const EVO_GLYPH: Record<string, Glyph> = {
  shark: (c, x, y, r) => {
    const P0 = (px: number, py: number): Pt => [x + px * r, y + py * r]
    const body: Pt[] = [P0(1, 0.05), P0(0.45, -0.28), P0(-0.1, -0.3), P0(-0.62, -0.1), P0(-1, -0.55), P0(-0.82, 0.02), P0(-1, 0.42), P0(-0.62, 0.12), P0(0, 0.28), P0(0.55, 0.22)]
    c.fillStyle = '#94A3B8'
    blobPath(c, body)
    c.fill()
    polyFill(c, [P0(0.05, -0.26), P0(-0.12, -0.74), P0(-0.32, -0.22)], '#94A3B8')
    polyFill(c, [P0(-0.62, -0.08), P0(-1, -0.55), P0(-0.8, 0.02), P0(-1, 0.42), P0(-0.62, 0.1)], '#94A3B8')
    polyFill(c, [P0(0.25, 0.18), P0(0.02, 0.6), P0(-0.06, 0.2)], '#64748B')
    dot(c, x + r * 0.66, y - r * 0.03, r * 0.06, '#0F172A')
  },
  fish: (c, x, y, r) => {
    polyFill(
      c,
      [
        [x - r * 0.42, y],
        [x - r * 0.95, y - r * 0.4],
        [x - r * 0.88, y],
        [x - r * 0.95, y + r * 0.4]
      ],
      '#F97316'
    )
    c.fillStyle = '#FB923C'
    c.beginPath()
    c.ellipse(x + r * 0.1, y, r * 0.62, r * 0.36, 0, 0, TAU)
    c.fill()
    polyFill(
      c,
      [
        [x - r * 0.1, y - r * 0.32],
        [x - r * 0.3, y - r * 0.58],
        [x + r * 0.2, y - r * 0.34]
      ],
      '#EA580C'
    )
    c.strokeStyle = 'rgba(124,45,18,0.6)'
    c.lineWidth = Math.max(1, r * 0.06)
    c.beginPath()
    c.arc(x + r * 0.42, y, r * 0.26, -1.1, 1.1)
    c.stroke()
    dot(c, x + r * 0.5, y - r * 0.08, r * 0.07, '#1C1917')
  },
  frog: (c, x, y, r) => {
    c.fillStyle = '#16A34A'
    c.beginPath()
    c.ellipse(x - r * 0.62, y + r * 0.42, r * 0.32, r * 0.16, 0.2, 0, TAU)
    c.ellipse(x + r * 0.62, y + r * 0.42, r * 0.32, r * 0.16, -0.2, 0, TAU)
    c.fill()
    c.fillStyle = '#4ADE80'
    c.beginPath()
    c.ellipse(x, y + r * 0.14, r * 0.68, r * 0.44, 0, 0, TAU)
    c.fill()
    for (const sd of [-1, 1]) {
      dot(c, x + sd * r * 0.32, y - r * 0.3, r * 0.21, '#4ADE80')
      dot(c, x + sd * r * 0.32, y - r * 0.32, r * 0.12, '#F8FAFC')
      dot(c, x + sd * r * 0.32, y - r * 0.32, r * 0.065, '#0F172A')
      c.fillStyle = '#22C55E'
      c.beginPath()
      c.ellipse(x + sd * r * 0.24, y + r * 0.6, r * 0.14, r * 0.07, 0, 0, TAU)
      c.fill()
    }
    c.strokeStyle = '#14532D'
    c.lineWidth = Math.max(1, r * 0.05)
    c.beginPath()
    c.arc(x, y - r * 0.02, r * 0.3, 0.35, Math.PI - 0.35)
    c.stroke()
  },
  lizard: (c, x, y, r) => {
    c.strokeStyle = '#84CC16'
    c.lineCap = 'round'
    c.lineWidth = r * 0.16
    c.beginPath()
    c.moveTo(x - r * 0.22, y + r * 0.04)
    c.bezierCurveTo(x - r * 0.75, y + r * 0.12, x - r * 1.0, y + r * 0.0, x - r * 0.88, y - r * 0.28)
    c.stroke()
    c.lineWidth = r * 0.09
    c.beginPath()
    for (const [ax, sd] of [
      [0.32, 1],
      [-0.12, -1]
    ] as Array<[number, number]>) {
      c.moveTo(x + ax * r, y + r * 0.06)
      c.lineTo(x + (ax + 0.14 * sd) * r, y + r * 0.34)
      c.moveTo(x + ax * r, y - r * 0.04)
      c.lineTo(x + (ax + 0.14 * sd) * r, y - r * 0.3)
    }
    c.stroke()
    c.lineCap = 'butt'
    c.fillStyle = '#A3E635'
    c.beginPath()
    c.ellipse(x + r * 0.08, y, r * 0.44, r * 0.15, 0, 0, TAU)
    c.ellipse(x + r * 0.64, y - r * 0.02, r * 0.22, r * 0.12, 0, 0, TAU)
    c.fill()
    dot(c, x + r * 0.7, y - r * 0.06, r * 0.045, '#1A2E05')
  },
  croc: (c, x, y, r) => {
    const P0 = (px: number, py: number): Pt => [x + px * r, y + py * r]
    polyFill(c, [P0(1, 0.02), P0(0.45, -0.08), P0(0.3, -0.18), P0(0.05, -0.17), P0(-0.55, -0.1), P0(-1, 0.02), P0(-0.55, 0.1), P0(0.05, 0.14), P0(0.45, 0.08)], '#4D7C0F')
    for (let i = 0; i < 6; i++) {
      const bx = -0.45 + i * 0.14
      polyFill(c, [P0(bx - 0.05, -0.12 + i * 0.002), P0(bx, -0.24), P0(bx + 0.05, -0.13)], '#365314')
    }
    dot(c, x + r * 0.34, y - r * 0.17, r * 0.07, '#4D7C0F')
    dot(c, x + r * 0.35, y - r * 0.18, r * 0.035, '#FDE047')
    c.strokeStyle = '#365314'
    c.lineWidth = r * 0.09
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(x + r * 0.15, y + r * 0.1)
    c.lineTo(x + r * 0.22, y + r * 0.3)
    c.moveTo(x - r * 0.35, y + r * 0.08)
    c.lineTo(x - r * 0.42, y + r * 0.28)
    c.stroke()
    c.lineCap = 'butt'
  },
  bird: (c, x, y, r) => {
    polyFill(
      c,
      [
        [x - r * 0.35, y + r * 0.12],
        [x - r * 0.95, y + r * 0.38],
        [x - r * 0.82, y + r * 0.02]
      ],
      '#38BDF8'
    )
    c.fillStyle = '#7DD3FC'
    c.beginPath()
    c.ellipse(x, y + r * 0.05, r * 0.5, r * 0.32, -0.3, 0, TAU)
    c.fill()
    dot(c, x + r * 0.4, y - r * 0.3, r * 0.21, '#7DD3FC')
    c.fillStyle = '#0EA5E9'
    c.beginPath()
    c.ellipse(x - r * 0.1, y + r * 0.02, r * 0.32, r * 0.17, -0.45, 0, TAU)
    c.fill()
    polyFill(
      c,
      [
        [x + r * 0.58, y - r * 0.36],
        [x + r * 0.88, y - r * 0.28],
        [x + r * 0.58, y - r * 0.22]
      ],
      '#F59E0B'
    )
    dot(c, x + r * 0.46, y - r * 0.34, r * 0.05, '#0F172A')
    c.strokeStyle = '#F59E0B'
    c.lineWidth = Math.max(1, r * 0.06)
    c.beginPath()
    c.moveTo(x, y + r * 0.34)
    c.lineTo(x - r * 0.04, y + r * 0.62)
    c.moveTo(x + r * 0.14, y + r * 0.32)
    c.lineTo(x + r * 0.12, y + r * 0.62)
    c.stroke()
  },
  dog: (c, x, y, r) => {
    c.strokeStyle = '#B45309'
    c.lineCap = 'round'
    c.lineWidth = r * 0.14
    c.beginPath()
    for (const lx of [-0.4, -0.22, 0.2, 0.36]) {
      c.moveTo(x + lx * r, y + r * 0.1)
      c.lineTo(x + lx * r, y + r * 0.58)
    }
    c.moveTo(x - r * 0.5, y - r * 0.08)
    c.quadraticCurveTo(x - r * 0.75, y - r * 0.2, x - r * 0.82, y - r * 0.46)
    c.stroke()
    c.lineCap = 'butt'
    c.fillStyle = '#D97706'
    c.beginPath()
    c.ellipse(x - r * 0.05, y, r * 0.52, r * 0.24, 0, 0, TAU)
    c.fill()
    dot(c, x + r * 0.5, y - r * 0.26, r * 0.22, '#D97706')
    c.beginPath()
    c.ellipse(x + r * 0.74, y - r * 0.2, r * 0.16, r * 0.1, 0, 0, TAU)
    c.fill()
    c.fillStyle = '#92400E'
    c.beginPath()
    c.ellipse(x + r * 0.4, y - r * 0.32, r * 0.08, r * 0.2, 0.5, 0, TAU)
    c.fill()
    dot(c, x + r * 0.88, y - r * 0.22, r * 0.05, '#1C1917')
    dot(c, x + r * 0.56, y - r * 0.32, r * 0.045, '#1C1917')
  },
  human: (c, x, y, r) => {
    const col = '#F1F5F9'
    dot(c, x, y - r * 0.62, r * 0.18, col)
    c.strokeStyle = col
    c.lineCap = 'round'
    c.lineWidth = r * 0.17
    c.beginPath()
    c.moveTo(x, y - r * 0.36)
    c.lineTo(x, y + r * 0.12)
    c.moveTo(x - r * 0.02, y + r * 0.12)
    c.lineTo(x - r * 0.16, y + r * 0.78)
    c.moveTo(x + r * 0.02, y + r * 0.12)
    c.lineTo(x + r * 0.18, y + r * 0.78)
    c.moveTo(x - r * 0.04, y - r * 0.3)
    c.lineTo(x - r * 0.3, y + r * 0.1)
    c.moveTo(x + r * 0.04, y - r * 0.3)
    c.lineTo(x + r * 0.32, y + r * 0.08)
    c.stroke()
    c.lineCap = 'butt'
  }
}

/** 进化树：叶子 [类群, 例子, 插图, 颜色]（自上而下） */
const EVO_LEAF: Array<[string, string, string, string]> = [
  ['软骨鱼', '鲨鱼', 'shark', '#94A3B8'],
  ['辐鳍鱼', '鲤鱼', 'fish', '#FB923C'],
  ['两栖类', '青蛙', 'frog', '#4ADE80'],
  ['鳞龙类', '蜥蜴、蛇', 'lizard', '#A3E635'],
  ['鳄类', '鳄鱼', 'croc', '#84CC16'],
  ['鸟类', '恐龙的后代', 'bird', '#7DD3FC'],
  ['哺乳类', '狗', 'dog', '#F59E0B'],
  ['灵长类', '人', 'human', '#F1F5F9']
]
/** 分叉点：[距今百万年, 子节点（≥ 0 是叶子，< 0 是 -(节点号+1)）] */
const EVO_NODE: Array<[number, number[]]> = [
  [450, [0, -2]], // 0 有颌类
  [420, [1, -3]], // 1 硬骨鱼
  [360, [2, -4]], // 2 四足动物
  [320, [-5, -7]], // 3 羊膜动物
  [255, [3, -6]], // 4 蜥形类
  [245, [4, 5]], // 5 主龙类
  [90, [6, 7]] // 6 胎盘哺乳类
]
/** 关键「新发明」：[距今百万年, 名称, 落在哪条边上（目标：叶子号或 -(节点号+1)；-99 是根到第一个分叉）] */
const EVO_MARK: Array<[number, string, number]> = [
  [470, '颌', -99],
  [375, '四肢', -3],
  [335, '羊膜卵', -4],
  [200, '毛发 · 乳汁', -7],
  [155, '羽毛', 5],
  [6, '直立行走', 7]
]
/** 地质年代（纪）：[起点 Ma, 名称] */
const PERIODS: Array<[number, string]> = [
  [539, '寒武纪'],
  [485, '奥陶纪'],
  [444, '志留纪'],
  [419, '泥盆纪'],
  [359, '石炭纪'],
  [299, '二叠纪'],
  [252, '三叠纪'],
  [201, '侏罗纪'],
  [145, '白垩纪'],
  [66, '古近纪'],
  [23, '新近纪'],
  [2.6, '第四纪']
]

// ── 人体器官 ─────────────────────────────────────────────────────────

/** 人体正面轮廓的右半边（单位 = 身体比例尺 s，原点在胸口中线；左半边镜像） */
const BODY_R: Pt[] = [
  [0.032, -0.33],
  [0.036, -0.285],
  [0.075, -0.262],
  [0.155, -0.248],
  [0.198, -0.215],
  [0.212, -0.13],
  [0.222, -0.03],
  [0.232, 0.09],
  [0.236, 0.19],
  [0.242, 0.25],
  [0.222, 0.285],
  [0.198, 0.262],
  [0.19, 0.19],
  [0.176, 0.07],
  [0.165, -0.03],
  [0.152, -0.13],
  [0.142, -0.165],
  [0.138, -0.1],
  [0.124, 0],
  [0.128, 0.08],
  [0.152, 0.16],
  [0.158, 0.25],
  [0.15, 0.4],
  [0.14, 0.56],
  [0.03, 0.56],
  [0.024, 0.32],
  [0, 0.255]
]
const BODY: Pt[] = [...BODY_R, ...BODY_R.slice(0, -1).reverse().map(([x, y]): Pt => [-x, y])]

/** 器官：[名称, 系统, 大数字, 数字说明, 一句话, 颜色, 标注锚点 x, y（身体坐标）] */
const ORGANS: Array<[string, string, string, string, string, string, number, number]> = [
  ['大脑', '神经系统', '20%', '全身能量被它用掉', '重约 1.4 kg，只占体重的 2%，却要消耗全身约五分之一的能量', '#F9A8D4', 0.058, -0.44],
  ['肺', '呼吸系统', '70 m²', '肺泡摊开的面积', '约 3 亿个肺泡，摊开差不多一个羽毛球场，负责把氧气换进血液', '#FB7185', -0.11, -0.13],
  ['心脏', '循环系统', '10 万次', '每天跳动的次数', '每天泵出约 7000 升血，一辈子要跳 30 亿次左右', '#EF4444', 0.05, -0.09],
  ['肝脏', '消化系统', '1.5 kg', '体内最大的实质器官', '解毒、合成蛋白质、分泌胆汁；切掉一部分还能再长回来', '#E07A4E', -0.11, -0.005],
  ['胃', '消化系统', 'pH 2', '胃酸的酸度', '胃酸和柠檬汁一样酸；胃黏膜几天就更新一遍，才不会把自己消化掉', '#FDBA74', 0.1, 0.0],
  ['肠道', '消化系统', '6 m', '小肠的长度', '小肠是吸收营养的主战场，大肠负责吸收水分、形成粪便', '#FCD34D', -0.085, 0.12],
  ['肾脏', '泌尿系统', '180 L', '每天过滤的血浆', '滤出来的水 99% 又被重吸收回去，最后只排出约 1.5 升尿', '#C08457', 0.08, 0.035]
]

/** 每个器官再补一条冷知识（和 ORGANS 一一对应） */
const ORGAN_FUN = [
  '大脑里大约有 860 亿个神经元',
  '左肺比右肺小一点，要给心脏腾位置',
  '心脏自带「起搏器」窦房结，离开身体还能跳一会儿',
  '肝脏有 500 多种功能，是身体里的「化工厂」',
  '空着时只有拳头大，吃饱能撑到 1.5 升左右',
  '肠道里住着约 38 万亿个细菌，和人体细胞数量差不多',
  '每个肾里大约有 100 万个肾单位在过滤血液'
]

const SCIENCE_D: MotionAssetDef[] = [
  motion({
    id: 'sci-organs',
    name: '人体器官',
    cat: 'science',
    sec: 11,
    build: 9.8,
    note: '全息扫描风格的人体器官图：半透明人体轮廓带扫描线，扫描光带从头扫到腿，大脑、肺、心脏、肝脏、胃、肠道（大肠框着盘曲的小肠）、肾脏和膀胱依次显形——心脏在跳、肺在呼吸、小肠在蠕动、大脑有神经闪光。随后逐个聚焦讲解：当前器官高亮发光、其余变暗，引线标出名称和关键数字；说明面板给出所属系统、大数字（大脑耗能 20%、肺泡 70 m²、心脏每天 10 万次、肝脏 1.5 kg、胃酸 pH 2、小肠 6 m、肾脏每天过滤 180 L）和一句话解释，底部是 7 个器官的进度。也可以只聚焦某一个器官',
    params: [
      P.pick('focus', '聚焦', 'tour', [
        ['tour', '依次讲解全部器官'],
        ['0', '大脑'],
        ['1', '肺'],
        ['2', '心脏'],
        ['3', '肝脏'],
        ['4', '胃'],
        ['5', '肠道'],
        ['6', '肾脏']
      ]),
      P.text('text', '标题', '人体器官'),
      P.text('sub', '副标题', '一次看懂身体里最重要的 7 个器官'),
      P.accent('#38BDF8')
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#38BDF8')
      const ka = m.k(0, 0.5)
      if (ka <= 0) return
      m.alpha(ka)
      const TT = 1.4
      const STEP = 1.2
      const fsel = m.s('focus')
      const tour = fsel === 'tour'
      const idx = tour ? (m.T < TT ? -1 : Math.min(ORGANS.length - 1, Math.floor((m.T - TT) / STEP))) : clamp(Math.round(Number(fsel) || 0), 0, ORGANS.length - 1)
      const tIn = tour ? TT + Math.max(0, idx) * STEP : TT
      const kSw = m.k(tIn, 0.35)
      // ── 人体全息图 ──
      const dx = z.L
      const dy = m.h * (m.P ? 0.12 : 0.13)
      const dw = m.P ? z.W : m.w * 0.55 - z.L
      const dh = m.h * (m.P ? 0.31 : 0.74)
      panel(c, dx, dy, dw, dh, acc, u)
      const s = (dh - u * 6) / 0.93
      const cx = dx + dw * 0.5
      const cy = dy + u * 3 + 0.512 * s
      const B = (x: number, y: number): Pt => [cx + x * s, cy + y * s]
      const yTop = cy - 0.52 * s
      const yBot = dy + dh
      // 扫描：入场时从头扫到底，之后每 3 秒淡淡扫一遍
      const scan = m.k(0.3, 1.1, E.io2)
      const yScan = lerp(yTop, yBot, scan)
      c.save()
      rr(c, dx + 1, dy + 1, dw - 2, dh - 2, u * 1.5)
      c.clip()
      const bodyPath = (): void => {
        const pts = smoothPts(
          BODY.map(([x, y]) => B(x, y)),
          6
        )
        c.beginPath()
        pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
        c.closePath()
        c.moveTo(cx + 0.072 * s, cy - 0.42 * s)
        c.ellipse(cx, cy - 0.42 * s, 0.072 * s, 0.092 * s, 0, 0, TAU)
      }
      const kb = m.k(0.1, 0.6)
      c.save()
      c.globalAlpha *= kb
      bodyPath()
      c.fillStyle = lin(c, 0, yTop, 0, yBot, [rgba(acc, 0.16), rgba(acc, 0.07), rgba(acc, 0)])
      c.fill()
      c.save()
      c.clip()
      c.strokeStyle = rgba(acc, 0.07)
      c.lineWidth = 1
      c.beginPath()
      for (let yy = yTop; yy < yBot; yy += u * 1.2) {
        c.moveTo(cx - 0.26 * s, yy)
        c.lineTo(cx + 0.26 * s, yy)
      }
      c.stroke()
      c.restore()
      bodyPath()
      c.shadowColor = acc
      c.shadowBlur = u * 1.2
      c.strokeStyle = lin(c, 0, yTop, 0, yBot, [rgba('#BAE6FD', 0.9), rgba('#7DD3FC', 0.55), rgba('#7DD3FC', 0)])
      c.lineWidth = Math.max(1.2, u * 0.28)
      c.stroke()
      c.restore()
      // ── 器官（扫描线扫过才显形；聚焦时其余变暗）──
      c.save()
      c.beginPath()
      c.rect(dx, dy, dw, yScan - dy)
      c.clip()
      // 还没开始聚焦时全亮；聚焦后当前器官全亮、其余压暗（第一次切换时渐变过去）
      const al = (i: number): number => (idx < 0 ? 0.85 : i === idx ? 1 : lerp(0.85, 0.3, idx === 0 || !tour ? kSw : 1))
      const fill = (i: number, pts: Pt[]): void => {
        const col = ORGANS[i][5]
        const on = i === idx
        c.save()
        c.globalAlpha *= al(i)
        if (on) {
          c.shadowColor = col
          c.shadowBlur = u * 2.2
        }
        const P2 = pts.map(([x, y]) => B(x, y))
        const [gx, gy] = P2.reduce<Pt>((a, p) => [a[0] + p[0] / P2.length, a[1] + p[1] / P2.length], [0, 0])
        const R0 = Math.max(...P2.map(([x, y]) => Math.hypot(x - gx, y - gy)))
        blobPath(c, P2)
        c.fillStyle = radial(c, gx - R0 * 0.3, gy - R0 * 0.3, R0 * 0.1, R0 * 1.1, [shade(col, 0.35), col, shade(col, -0.35)])
        c.fill()
        c.restore()
      }
      const t = m.t
      // 肾脏 + 膀胱（在后面，先画）
      for (const sd of [-1, 1]) {
        const kx = sd * 0.075
        fill(6, [
          [kx - 0.014 * sd, 0.0],
          [kx, -0.012],
          [kx + 0.02 * sd, 0.0],
          [kx + 0.024 * sd, 0.035],
          [kx + 0.014 * sd, 0.065],
          [kx - 0.004 * sd, 0.068],
          [kx - 0.012 * sd, 0.048],
          [kx - 0.004 * sd, 0.034],
          [kx - 0.016 * sd, 0.02]
        ])
      }
      fill(6, [
        [-0.022, 0.2],
        [0.022, 0.2],
        [0.026, 0.222],
        [0, 0.236],
        [-0.026, 0.222]
      ])
      c.save()
      c.globalAlpha *= al(6)
      c.strokeStyle = rgba(ORGANS[6][5], 0.9)
      c.lineWidth = Math.max(1, s * 0.004)
      c.beginPath()
      for (const sd of [-1, 1]) {
        const [a0, b0] = B(sd * 0.068, 0.065)
        const [a1, b1] = B(sd * 0.018, 0.202)
        c.moveTo(a0, b0)
        c.quadraticCurveTo(cx + sd * 0.06 * s, cy + 0.15 * s, a1, b1)
      }
      c.stroke()
      c.restore()
      // 肺（会呼吸）+ 气管
      const br = 1 + 0.03 * Math.sin(t * 1.6)
      for (const sd of [-1, 1]) {
        const L0: Pt[] = [
          [0.026, -0.215],
          [0.06, -0.236],
          [0.108, -0.19],
          [0.126, -0.1],
          [0.126, -0.03],
          [0.09, -0.018],
          [0.05, -0.034]
        ]
        const pts = (sd > 0 ? [...L0, [0.046, -0.07], [0.034, -0.12]] : [...L0, [0.03, -0.1]]) as Pt[]
        fill(
          1,
          pts.map(([x, y]): Pt => [sd * (0.025 + (x - 0.025) * br), -0.13 + (y + 0.13) * br])
        )
      }
      c.save()
      c.globalAlpha *= al(1)
      c.strokeStyle = rgba('#FECDD3', 0.85)
      c.lineCap = 'round'
      c.lineWidth = Math.max(1.5, s * 0.009)
      c.beginPath()
      c.moveTo(...B(0, -0.31))
      c.lineTo(...B(0, -0.2))
      c.moveTo(...B(0, -0.2))
      c.quadraticCurveTo(...B(-0.02, -0.19), ...B(-0.045, -0.165))
      c.moveTo(...B(0, -0.2))
      c.quadraticCurveTo(...B(0.02, -0.19), ...B(0.045, -0.165))
      c.stroke()
      c.lineCap = 'butt'
      c.restore()
      // 心脏（在跳）+ 主动脉弓
      const beat = 1 + 0.07 * Math.pow(Math.max(0, Math.sin(t * TAU * 1.15)), 6)
      const hc: Pt = [0.022, -0.09]
      fill(
        2,
        (
          [
            [-0.022, -0.118],
            [0.012, -0.132],
            [0.05, -0.118],
            [0.062, -0.088],
            [0.048, -0.056],
            [0.03, -0.036],
            [0.006, -0.05],
            [-0.022, -0.078]
          ] as Pt[]
        ).map(([x, y]): Pt => [hc[0] + (x - hc[0]) * beat, hc[1] + (y - hc[1]) * beat])
      )
      c.save()
      c.globalAlpha *= al(2)
      c.strokeStyle = '#DC2626'
      c.lineWidth = Math.max(1.5, s * 0.011)
      c.lineCap = 'round'
      c.beginPath()
      c.moveTo(...B(0.008, -0.125))
      c.bezierCurveTo(...B(0.0, -0.16), ...B(0.04, -0.168), ...B(0.044, -0.13))
      c.stroke()
      c.lineCap = 'butt'
      c.restore()
      // 肝脏
      fill(3, [
        [-0.13, -0.036],
        [-0.06, -0.048],
        [0.02, -0.044],
        [0.048, -0.028],
        [0.004, -0.004],
        [-0.07, 0.022],
        [-0.122, 0.03],
        [-0.142, 0.002]
      ])
      // 胃
      fill(4, [
        [0.03, -0.036],
        [0.086, -0.046],
        [0.112, -0.018],
        [0.106, 0.03],
        [0.072, 0.056],
        [0.032, 0.052],
        [0.012, 0.036],
        [0.034, 0.026],
        [0.07, 0.018],
        [0.078, -0.006],
        [0.05, -0.016]
      ])
      // 肠道：大肠框住盘曲的小肠（小肠在蠕动）
      c.save()
      c.globalAlpha *= al(5)
      if (idx === 5) {
        c.shadowColor = ORGANS[5][5]
        c.shadowBlur = u * 2
      }
      c.lineCap = 'round'
      c.lineJoin = 'round'
      const colon = smoothPts(
        [
          B(-0.07, 0.18),
          B(-0.088, 0.12),
          B(-0.09, 0.058),
          B(-0.06, 0.044),
          B(0.0, 0.05),
          B(0.07, 0.046),
          B(0.092, 0.07),
          B(0.09, 0.15),
          B(0.06, 0.19),
          B(0.02, 0.2)
        ],
        8
      )
      c.strokeStyle = '#F59E0B'
      c.lineWidth = s * 0.026
      c.beginPath()
      colon.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
      c.stroke()
      c.strokeStyle = '#FCD34D'
      c.lineWidth = s * 0.018
      c.setLineDash([s * 0.012, s * 0.006])
      c.stroke()
      c.setLineDash([])
      // 小肠：来回盘五道，每道两头用半圆弯过去（不用样条，免得拐弯处打结）
      const sip: Pt[] = []
      const rowH = 0.021
      for (let r = 0; r < 5; r++) {
        const yy = 0.078 + r * rowH
        const ltr = r % 2 === 0
        for (let q = 0; q <= 10; q++) {
          const f = q / 10
          const xx = (ltr ? f : 1 - f) * 0.1 - 0.05
          sip.push(B(xx, yy + Math.sin(f * Math.PI * 3) * 0.003))
        }
        if (r === 4) break
        const tx = ltr ? 0.05 : -0.05
        for (let q = 1; q < 8; q++) {
          const a = -Math.PI / 2 + (q / 8) * Math.PI
          sip.push(B(tx + (ltr ? 1 : -1) * Math.cos(a) * rowH * 0.5, yy + rowH * 0.5 + Math.sin(a) * rowH * 0.5))
        }
      }
      c.strokeStyle = '#FDA4AF'
      c.lineWidth = s * 0.013
      c.beginPath()
      sip.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
      c.stroke()
      c.strokeStyle = 'rgba(255,241,242,0.55)'
      c.lineWidth = s * 0.004
      c.setLineDash([s * 0.01, s * 0.016])
      c.lineDashOffset = -t * s * 0.03
      c.stroke()
      c.setLineDash([])
      c.lineCap = 'butt'
      c.restore()
      // 大脑：左右半球 + 沟回 + 神经闪光
      for (const sd of [-1, 1]) {
        fill(
          0,
          Array.from({ length: 12 }, (_, i): Pt => {
            const a = (i / 12) * TAU
            const q = 1 + 0.05 * Math.sin(i * 2.3 + sd)
            return [sd * 0.031 + Math.cos(a) * 0.033 * q, -0.434 + Math.sin(a) * 0.05 * q]
          })
        )
      }
      c.save()
      c.globalAlpha *= al(0)
      c.strokeStyle = 'rgba(131,24,67,0.55)'
      c.lineWidth = Math.max(1, s * 0.0035)
      c.beginPath()
      for (const sd of [-1, 1])
        for (let k = 0; k < 4; k++) {
          const y0 = -0.466 + k * 0.022
          for (let q = 0; q <= 6; q++) {
            const xx = sd * (0.008 + q * 0.008)
            const [px, py] = B(xx, y0 + Math.sin(q * 1.9 + k) * 0.005)
            if (q) c.lineTo(px, py)
            else c.moveTo(px, py)
          }
        }
      c.moveTo(...B(0, -0.48))
      c.lineTo(...B(0, -0.39))
      c.stroke()
      for (let i = 0; i < 6; i++) {
        const f = fract(t * 0.9 + i / 6)
        const [nx, ny] = B((hash(i, 21) - 0.5) * 0.1, -0.434 + (hash(i, 22) - 0.5) * 0.07)
        sparkle(c, nx, ny, u * 0.7 * Math.sin(f * Math.PI), '#FFFFFF', Math.sin(f * Math.PI))
      }
      c.restore()
      c.restore()
      // 扫描光带
      if (scan < 1) {
        c.fillStyle = lin(c, 0, yScan - u * 3, 0, yScan, [rgba(acc, 0), rgba(acc, 0.35)])
        c.fillRect(dx, yScan - u * 3, dw, u * 3)
        line(c, dx, yScan, dx + dw, yScan, rgba('#E0F2FE', 0.9), Math.max(1.5, u * 0.25))
      } else {
        const q = fract((m.t - 1.4) / 3)
        const yq = lerp(yTop, yBot, q)
        line(c, cx - 0.27 * s, yq, cx + 0.27 * s, yq, rgba(acc, 0.25 * Math.sin(q * Math.PI)), 1)
      }
      // 聚焦引线
      if (idx >= 0) {
        const [nm, , big, , , col, ax0, ay0] = ORGANS[idx]
        const sd = ax0 >= 0 ? 1 : -1
        const [ax, ay] = B(ax0, ay0)
        const kx = cx + sd * 0.29 * s
        const ky = ay - u * (m.P ? 2 : 3)
        c.save()
        c.globalAlpha *= kSw
        dot(c, ax, ay, u * 0.5, '#FFFFFF')
        c.strokeStyle = rgba('#FFFFFF', 0.6)
        c.lineWidth = 1
        circle(c, ax, ay, u * (0.9 + 0.4 * Math.sin(t * 4)))
        c.stroke()
        const ex = kx + sd * u * (m.P ? 11 : 14)
        polyline(
          c,
          [
            [ax, ay],
            [kx, ky],
            [ex, ky]
          ],
          kSw,
          rgba(col, 0.9),
          Math.max(1, u * 0.2)
        )
        const al2 = sd > 0 ? 'left' : 'right'
        text(c, nm, kx + sd * u * 0.4, ky - u * 1.7, { size: u * (m.P ? 2 : 2.4), weight: 900, color: col, align: al2, shadow: HALO, blur: u * 0.6 })
        text(c, big, kx + sd * u * 0.4, ky + u * 1.6, { size: u * (m.P ? 1.5 : 1.7), weight: 900, fam: 'num', color: '#FFFFFF', align: al2, shadow: HALO, blur: u * 0.6 })
        c.restore()
      }
      c.restore()
      text(c, '示意图 · 器官位置和大小做了简化', dx + dw - u * 3, dy + dh - u * 2.6, { size: u * 1.2, weight: 700, color: 'rgba(226,232,240,0.5)', align: 'right', a: kb })

      // ── 说明面板 ──
      const kp = m.k(0.5, 0.6)
      if (kp <= 0) return
      m.alpha(ka * kp)
      const px = m.P ? z.L : dx + dw + u * 3
      const pw = m.P ? z.W : z.R - px
      const py = m.P ? dy + dh + u * 2.5 : dy
      const ph = m.P ? m.h * 0.67 - py : dh
      panel(c, px, py, pw, ph, acc, u)
      const ix = px + u * 3.5
      const iw = pw - u * 7
      text(c, m.s('text'), ix, py + u * 4.6, { size: u * (m.P ? 2.6 : 3), weight: 900, color: '#FFFFFF', align: 'left', maxW: iw })
      text(c, m.s('sub'), ix, py + u * (m.P ? 8 : 8.6), { size: u * (m.P ? 1.35 : 1.5), weight: 600, color: MUTED, align: 'left', maxW: iw })
      if (idx >= 0) {
        const [nm, sys, big, cap, desc, col] = ORGANS[idx]
        const sl = (1 - kSw) * u * 2
        c.save()
        c.globalAlpha *= kSw
        if (m.P) {
          const nw = text(c, nm, ix + sl, py + u * 13.4, { size: u * 3, weight: 900, color: col, align: 'left' })
          pill(c, sys, ix + sl + nw + u * 1.4, py + u * 13.4, { size: u * 1.25, bg: rgba(col, 0.16), color: col, weight: 800, align: 'left', stroke: rgba(col, 0.5) })
          const bw0 = text(c, big, ix + sl, py + u * 19, { size: u * 3.4, weight: 900, fam: 'num', color: '#FFFFFF', align: 'left' })
          text(c, cap, ix + sl + bw0 + u * 1.4, py + u * 19.3, { size: u * 1.4, weight: 700, color: MUTED, align: 'left' })
          para(c, desc, ix + sl, py + u * 23.8, { size: u * 1.45, weight: 600, color: '#FFFFFF', align: 'left', maxW: iw, lines: 2, lh: 1.45 })
          const fw = pill(c, '你知道吗', ix + sl, py + u * 29.8, { size: u * 1.2, bg: rgba(col, 0.16), color: col, weight: 900, align: 'left' })
          text(c, ORGAN_FUN[idx], ix + sl + fw + u * 1.1, py + u * 29.8, { size: u * 1.35, weight: 700, color: rgba('#FFFFFF', 0.88), align: 'left', maxW: iw - fw - u * 1.1 })
        } else {
          pill(c, sys, ix + sl, py + u * 14.6, { size: u * 1.35, bg: rgba(col, 0.16), color: col, weight: 800, align: 'left', stroke: rgba(col, 0.5) })
          text(c, nm, ix + sl, py + u * 20.4, { size: u * 4, weight: 900, color: col, align: 'left' })
          text(c, big, ix + sl, py + u * 28.4, { size: u * 5.2, weight: 900, fam: 'num', color: '#FFFFFF', align: 'left', maxW: iw })
          text(c, cap, ix + sl, py + u * 33.2, { size: u * 1.5, weight: 700, color: MUTED, align: 'left' })
          line(c, ix, py + u * 36.6, ix + iw, py + u * 36.6, 'rgba(255,255,255,0.08)', 1)
          para(c, desc, ix + sl, py + u * 40.4, { size: u * 1.65, weight: 600, color: '#FFFFFF', align: 'left', maxW: iw, lines: 3, lh: 1.5 })
          const fy = py + u * 50.6
          const fw = pill(c, '你知道吗', ix + sl, fy, { size: u * 1.25, bg: rgba(col, 0.16), color: col, weight: 900, align: 'left' })
          para(c, ORGAN_FUN[idx], ix + sl + fw + u * 1.2, fy, { size: u * 1.5, weight: 700, color: rgba('#FFFFFF', 0.9), align: 'left', maxW: iw - fw - u * 1.2, lines: 2, lh: 1.45 })
        }
        c.restore()
      } else {
        text(c, '扫描中…', ix, py + u * (m.P ? 15 : 22), { size: u * 2, weight: 900, color: rgba(acc, 0.8), align: 'left' })
      }
      // 7 个器官的进度
      const cols = m.P ? 7 : 4
      const gap = u * 1
      const cw = (iw - gap * (cols - 1)) / cols
      const chH = u * (m.P ? 3 : 3.6)
      const gy0 = py + ph - u * (m.P ? 5.4 : 11.6)
      ORGANS.forEach(([nm, , , , , col], i) => {
        const x0 = ix + (i % cols) * (cw + gap)
        const y0 = gy0 + Math.floor(i / cols) * (chH + gap)
        const on = i === idx
        const seen = tour ? i < idx : false
        fillRR(c, x0, y0, cw, chH, u * 0.8, on ? rgba(col, 0.9) : seen ? rgba(col, 0.14) : 'rgba(255,255,255,0.05)')
        if (!on) strokeRR(c, x0, y0, cw, chH, u * 0.8, rgba(col, seen ? 0.55 : 0.18), 1)
        text(c, nm, x0 + cw / 2, y0 + chH / 2, { size: u * (m.P ? 1.25 : 1.45), weight: 900, color: on ? '#1C1917' : seen ? col : 'rgba(226,232,240,0.55)', maxW: cw - u })
      })
    }
  }),

  motion({
    id: 'sci-evolution',
    name: '生命进化树',
    cat: 'science',
    sec: 10,
    build: 7.4,
    note: '脊椎动物的系统发育树（进化树）：横轴是时间（5 亿年前 → 现在），背景标出古生代、中生代、新生代和两次大灭绝。一条时间扫描线从左往右走，分支跟着长出来、分叉点逐个亮起，关键「新发明」——颌、四肢、羊膜卵、毛发与乳汁、羽毛、直立行走——在对应的枝上弹出；扫到现在时，右侧八个类群（鲨鱼、鲤鱼、青蛙、蜥蜴、鳄鱼、鸟、狗、人）带剪影插图逐个出现，最后高亮「从鱼到人」的那条谱系。扫描线上实时显示距今多少年、哪个纪；说明面板讲清怎么读进化树，以及鸟是恐龙的后代、人和青蛙 / 狗的共同祖先分别生活在什么时候。分化时间取主流估计值',
    params: [P.text('text', '标题', '生命进化树'), P.text('sub', '副标题', '所有脊椎动物都来自同一个祖先'), P.accent('#FBBF24')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FBBF24')
      const ka = m.k(0, 0.5)
      if (ka <= 0) return
      m.alpha(ka)
      const T0 = 0.8
      const T1 = 6.0
      const dx = z.L
      const dy = m.h * (m.P ? 0.12 : 0.13)
      const dw = m.P ? z.W : m.w * 0.62 - z.L
      const dh = m.h * (m.P ? 0.33 : 0.74)
      panel(c, dx, dy, dw, dh, acc, u)
      const tl = dx + u * 4
      const tr = dx + dw - u * (m.P ? 21 : 23)
      const tt = dy + u * 10
      const tb = dy + dh - u * 8
      const X = (ma: number): number => tl + ((500 - ma) / 500) * (tr - tl)
      const leafY = (i: number): number => tt + ((i + 0.5) / EVO_LEAF.length) * (tb - tt)
      const nodeY: number[] = []
      const yOf = (ch: number): number => (ch >= 0 ? leafY(ch) : nodeY[-ch - 1])
      for (let i = EVO_NODE.length - 1; i >= 0; i--) {
        const kids = EVO_NODE[i][1]
        nodeY[i] = kids.reduce((s, ch) => s + yOf(ch), 0) / kids.length
      }
      const ma = 500 * (1 - clamp((m.T - T0) / (T1 - T0)))
      const xs = X(ma)
      // ── 背景：代的色带、大灭绝、时间轴 ──
      const ERAS: Array<[number, number, string, string]> = [
        [500, 252, '古生代', 'rgba(56,189,248,0.07)'],
        [252, 66, '中生代', 'rgba(74,222,128,0.07)'],
        [66, 0, '新生代', 'rgba(251,191,36,0.09)']
      ]
      const kb = m.k(0.2, 0.6)
      ERAS.forEach(([a0, a1, nm, col], i) => {
        fillRR(c, X(a0), tt - u * 4.5, X(a1) - X(a0), tb - tt + u * 5, i === 0 ? [u, 0, 0, u] : i === 2 ? [0, u, u, 0] : 0, rgba(col, kb))
        text(c, nm, (X(a0) + X(a1)) / 2, tt - u * 2.6, { size: u * 1.3, weight: 800, color: rgba('#E2E8F0', 0.6 * kb) })
      })
      for (const [a0, nm] of [
        [252, '二叠纪末大灭绝'],
        [66, '恐龙灭绝']
      ] as Array<[number, string]>) {
        line(c, X(a0), tt - u * 0.8, X(a0), tb + u * 0.5, rgba('#F87171', 0.45 * kb), 1, [u * 0.5, u * 0.5])
        text(c, nm, X(a0) + u * 0.6, tb - u * 0.4, { size: u * 1.1, weight: 700, color: rgba('#FCA5A5', 0.8 * kb), align: 'left' })
      }
      const ay = tb + u * 2.4
      line(c, tl, ay, tr, ay, rgba('#E2E8F0', 0.35 * kb), 1)
      for (let a0 = 500; a0 >= 0; a0 -= 100) {
        line(c, X(a0), ay - u * 0.5, X(a0), ay + u * 0.5, rgba('#E2E8F0', 0.5 * kb), 1)
        text(c, a0 === 0 ? '现在' : a0 === 500 ? '5 亿年前' : `${a0 / 100}`, X(a0), ay + u * 2, { size: u * 1.25, weight: 700, fam: 'num', color: rgba('#E2E8F0', 0.65 * kb) })
      }
      // ── 树：先画普通枝，最后高亮「从鱼到人」 ──
      // 通向「人」的那几条边（按子节点编号）：根 → 有颌类 → 硬骨鱼 → 四足动物 → 羊膜动物 → 哺乳类 → 人
      const human = new Set<number>([-2, -3, -4, -7, 7])
      const kh = m.k(T1 + 1, 0.8)
      const edge = (x0: number, y0: number, x1: number, y1: number, col: string, key: number): void => {
        if (xs <= x0) return
        const kv = clamp((xs - x0) / (u * 5))
        const lw = Math.max(1.5, u * 0.42)
        line(c, x0, y0, x0, lerp(y0, y1, E.out2(kv)), col, lw)
        if (kv < 1) return
        const xe = Math.min(x1, xs)
        line(c, x0, y1, xe, y1, col, lw)
        if (kh > 0 && human.has(key)) {
          c.save()
          c.globalAlpha *= kh
          c.shadowColor = acc
          c.shadowBlur = u * 1.2
          line(c, x0, y0, x0, y1, acc, lw * 1.6)
          line(c, x0, y1, xe, y1, acc, lw * 1.6)
          c.restore()
        }
      }
      const NEUT = 'rgba(226,232,240,0.7)'
      // 根 → 第一个分叉
      if (xs > tl) {
        line(c, tl, nodeY[0], Math.min(X(EVO_NODE[0][0]), xs), nodeY[0], NEUT, Math.max(1.5, u * 0.42))
        if (kh > 0) {
          c.save()
          c.globalAlpha *= kh
          c.shadowColor = acc
          c.shadowBlur = u * 1.2
          line(c, tl, nodeY[0], X(EVO_NODE[0][0]), nodeY[0], acc, Math.max(1.5, u * 0.42) * 1.6)
          c.restore()
        }
        dot(c, tl, nodeY[0], u * 0.6, '#FFFFFF')
      }
      EVO_NODE.forEach(([a0, kids], i) => {
        const x0 = X(a0)
        kids.forEach((ch) => {
          const x1 = ch >= 0 ? X(0) : X(EVO_NODE[-ch - 1][0])
          edge(x0, nodeY[i], x1, yOf(ch), ch >= 0 ? rgba(EVO_LEAF[ch][3], 0.85) : NEUT, ch)
        })
      })
      // 分叉点 = 共同祖先
      EVO_NODE.forEach(([a0], i) => {
        const x0 = X(a0)
        if (xs < x0) return
        const kn = clamp((xs - x0) / (u * 3))
        dot(c, x0, nodeY[i], u * 0.62 * E.outBack(kn), '#FFFFFF')
        const kr = clamp((xs - x0) / (u * 14))
        if (kr < 1) {
          c.strokeStyle = rgba('#FFFFFF', 0.6 * (1 - kr))
          c.lineWidth = 1
          circle(c, x0, nodeY[i], u * (0.8 + 2.6 * kr))
          c.stroke()
        }
      })
      // 新发明
      EVO_MARK.forEach(([a0, nm, key]) => {
        const x0 = X(a0)
        if (xs < x0) return
        // 离「现在」很近的（直立行走）扫描线走完时也要完整弹出来
        const km = Math.max(clamp((xs - x0) / (u * 4)), m.k(T1 - 0.05, 0.4))
        const yy = key === -99 ? nodeY[0] : yOf(key)
        line(c, x0, yy - u * 0.9, x0, yy + u * 0.9, rgba('#FFFFFF', km), Math.max(1.5, u * 0.3))
        pill(c, nm, x0 + (a0 < 30 ? -u * 0.8 : 0), yy - u * 2.4, {
          size: u * 1.2,
          bg: 'rgba(8,12,24,0.92)',
          color: acc,
          weight: 900,
          align: a0 < 30 ? 'right' : 'center',
          stroke: rgba(acc, 0.55),
          a: E.out2(km)
        })
      })
      // 叶子：剪影徽章 + 类群名
      EVO_LEAF.forEach(([grp, eg, gk, col], i) => {
        const kl = m.k(T1 - 0.1 + i * 0.07, 0.45, E.outBack)
        if (kl <= 0) return
        const y = leafY(i)
        const br = Math.min(u * 2, ((tb - tt) / EVO_LEAF.length) * 0.42)
        const bx = tr + u * 1.4 + br
        c.save()
        c.globalAlpha *= clamp(kl)
        dot(c, bx, y, br * clamp(kl, 0, 1.2), 'rgba(2,6,23,0.7)')
        c.strokeStyle = rgba(col, 0.8)
        c.lineWidth = Math.max(1, u * 0.2)
        circle(c, bx, y, br)
        c.stroke()
        EVO_GLYPH[gk](c, bx, y, br * 0.8, m.t)
        const on = kh > 0 && i === 7
        text(c, grp, bx + br + u * 1, y - u * 0.75, { size: u * 1.35, weight: 900, color: on ? acc : col, align: 'left' })
        text(c, eg, bx + br + u * 1, y + u * 1.05, { size: u * 1.1, weight: 700, color: MUTED, align: 'left', maxW: dx + dw - (bx + br + u * 1) - u * 1.5 })
        c.restore()
      })
      // 扫描线 + 读数
      if (m.T > T0 && m.T < T1 + 0.6) {
        const kx = clamp((T1 + 0.6 - m.T) / 0.4)
        c.save()
        c.globalAlpha *= kx
        line(c, xs, tt - u * 1, xs, tb + u * 1, rgba(acc, 0.85), Math.max(1, u * 0.22))
        glow(c, xs, tb + u * 1, u * 2, acc, 0.5)
        const pd = PERIODS.find(([s], j) => ma <= s && (j === PERIODS.length - 1 || ma > PERIODS[j + 1][0])) ?? PERIODS[0]
        const lbl = ma < 0.5 ? '现在' : `距今 ${ma >= 100 ? (ma / 100).toFixed(1) + ' 亿' : Math.round(ma) + '00 万'}年 · ${pd[1]}`
        pill(c, lbl, Math.min(xs, tr - u * 2), tt - u * 6.6, { size: u * 1.25, bg: rgba(acc, 0.95), color: '#1C1917', weight: 900, align: xs > tr - u * 12 ? 'right' : 'center' })
        c.restore()
      }
      // ── 说明面板 ──
      const kp = m.k(0.5, 0.6)
      if (kp <= 0) return
      m.alpha(ka * kp)
      const px = m.P ? z.L : dx + dw + u * 3
      const pw = m.P ? z.W : z.R - px
      const py = m.P ? dy + dh + u * 2.5 : dy
      const ph = m.P ? m.h * 0.67 - py : dh
      panel(c, px, py, pw, ph, acc, u)
      const ix = px + u * 3.5
      const iw = pw - u * 7
      text(c, m.s('text'), ix, py + u * 4.6, { size: u * (m.P ? 2.6 : 3), weight: 900, color: '#FFFFFF', align: 'left', maxW: iw })
      text(c, m.s('sub'), ix, py + u * (m.P ? 8 : 8.6), { size: u * (m.P ? 1.35 : 1.5), weight: 600, color: MUTED, align: 'left', maxW: iw })
      // 怎么读
      const ry = py + u * (m.P ? 12.4 : 14.4)
      dot(c, ix + u * 0.6, ry, u * 0.6, '#FFFFFF')
      text(c, '分叉点 = 共同祖先', ix + u * 2.2, ry, { size: u * 1.4, weight: 800, color: '#FFFFFF', align: 'left' })
      const rw = measure(c, '分叉点 = 共同祖先', { size: u * 1.4, weight: 800 })
      text(c, '越靠左，分开得越早', ix + u * 2.2 + rw + u * 2.4, ry, { size: u * 1.4, weight: 700, color: MUTED, align: 'left', maxW: ix + iw - (ix + u * 4.6 + rw) })
      // 三个结论：跟着扫描线解锁
      const tAt = (a0: number): number => T0 + ((500 - a0) / 500) * (T1 - T0)
      const FACT: Array<[number, string, string, string]> = [
        [360, '3.6 亿年前', '我们和青蛙有共同的祖先：一种长出四肢、爬上陆地的肉鳍鱼', '#4ADE80'],
        [245, '2.45 亿年前', '鸟是恐龙的后代，和鳄鱼同属主龙类——比蜥蜴还近', '#7DD3FC'],
        [90, '9000 万年前', '人和狗的共同祖先生活在恐龙时代，是一种小型哺乳动物', '#F59E0B']
      ]
      FACT.forEach(([a0, when, what, col], i) => {
        const kk = m.k(tAt(a0) + 0.2, 0.5)
        const y = py + u * (m.P ? 17.4 + i * 6.4 : 21.5 + i * 11.4)
        const on = kk > 0
        fillRR(c, ix, y - u * (m.P ? 2.2 : 2.6), u * 0.4, u * (m.P ? 4.6 : 7.6), u * 0.2, on ? col : 'rgba(255,255,255,0.12)')
        text(c, when, ix + u * 1.8, y - u * (m.P ? 0.9 : 0.6), { size: u * (m.P ? 1.45 : 1.8), weight: 900, fam: 'num', color: on ? col : 'rgba(226,232,240,0.3)', align: 'left' })
        if (on) para(c, what, ix + u * 1.8, y + u * (m.P ? 1.3 : 2.4), { size: u * (m.P ? 1.3 : 1.5), weight: 600, color: '#FFFFFF', align: 'left', maxW: iw - u * 1.8, lines: m.P ? 1 : 2, lh: 1.45, a: kk })
      })
      if (!m.P) {
        const kf = m.k(T1 + 1, 0.5)
        line(c, ix, py + ph - u * 11, ix + iw, py + ph - u * 11, 'rgba(255,255,255,0.08)', 1)
        text(c, '高亮的这条线', ix, py + ph - u * 7.6, { size: u * 1.4, weight: 700, color: MUTED, align: 'left', a: kf })
        text(c, '从鱼到人：5 亿年、5 次关键升级', ix, py + ph - u * 4, { size: u * 2, weight: 900, color: acc, align: 'left', maxW: iw, a: kf })
      }
    }
  }),

  motion({
    id: 'sci-pyramid',
    name: '能量金字塔',
    cat: 'science',
    sec: 9,
    build: 5.8,
    note: '生态系统的能量金字塔（草 → 鼠 → 蛇 → 鹰）：四层立体台阶依次升起，每一级里的光点代表能量（一个点 = 100 kJ）——生产者 100 个、初级消费者 10 个、次级消费者 1 个、到鹰只剩十分之一个点。能量流动按「十分之一定律」演示：每一级的光点十个里只有一个往上传，其余九个变红、从侧面以热能散失（呼吸作用）；左边是营养级、代表生物插图和逐级递减的能量值，右边标出每一级约 10% 的传递效率。说明面板讲清林德曼效率（10%–20%）、按真实比例画出来会有多悬殊，以及为什么食物链一般不超过 4–5 级',
    params: [P.text('text', '标题', '能量金字塔'), P.text('sub', '副标题', '能量沿食物链单向流动、逐级递减'), P.accent('#4ADE80')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#4ADE80')
      const ka = m.k(0, 0.5)
      if (ka <= 0) return
      m.alpha(ka)
      const HEAT = '#F87171'
      const dx = z.L
      const dy = m.h * (m.P ? 0.12 : 0.13)
      const dw = m.P ? z.W : m.w * 0.58 - z.L
      const dh = m.h * (m.P ? 0.3 : 0.74)
      panel(c, dx, dy, dw, dh, acc, u)
      // ── 金字塔几何：左边留标签，右边留散热 ──
      const LW = u * 25
      const Wb = Math.min(dw - u * 47, (dh - u * 14) * 1.05)
      const pyL = dx + LW + u * 3
      const pcx = pyL + Wb / 2
      const pyB = dy + dh - u * 7.5
      const th = (dh - u * 14) / 4
      const hwAt = (j: number): number => (Wb / 2) * (1 - (0.86 * j) / 4)
      const yAt = (j: number): number => pyB - j * th
      const gapY = u * 0.4
      const d3 = u * 1.8
      const tTier = (i: number): number => 0.3 + i * 0.18
      const tDots = [1.1, 2.7, 4.0, 5.2]
      const tFlow = [1.9, 3.3, 4.6]
      for (let i = 0; i < 4; i++) {
        const k = m.k(tTier(i), 0.55)
        if (k <= 0) continue
        const col = PYR[i][4]
        const lift = (1 - k) * u * 3
        const yb = yAt(i) - gapY / 2 + lift
        const yt = yAt(i + 1) + gapY / 2 + lift
        const hb = hwAt(i)
        const ht = hwAt(i + 1)
        c.save()
        c.globalAlpha *= k
        polyFill(
          c,
          [
            [pcx + hb, yb],
            [pcx + hb + d3, yb - d3 * 0.55],
            [pcx + ht + d3, yt - d3 * 0.55],
            [pcx + ht, yt]
          ],
          shade(col, -0.5)
        )
        polyFill(
          c,
          [
            [pcx - ht, yt],
            [pcx + ht, yt],
            [pcx + ht + d3, yt - d3 * 0.55],
            [pcx - ht + d3, yt - d3 * 0.55]
          ],
          shade(col, 0.25)
        )
        polyFill(
          c,
          [
            [pcx - hb, yb],
            [pcx + hb, yb],
            [pcx + ht, yt],
            [pcx - ht, yt]
          ],
          lin(c, 0, yt, 0, yb, [shade(col, -0.05), shade(col, -0.38)])
        )
        line(c, pcx - ht, yt + 0.5, pcx + ht, yt + 0.5, 'rgba(255,255,255,0.35)', 1)
        c.restore()
      }
      // ── 能量光点：100 → 10 → 1 → 0.1（一个点 = 100 kJ）──
      const dotR = Math.min(th * 0.075, u * 0.72)
      const LAY: Array<[number, number]> = [
        [4, 25],
        [2, 5],
        [1, 1],
        [1, 1]
      ]
      const dp = new Path2D()
      for (let i = 0; i < 4; i++) {
        const [rows, cols] = LAY[i]
        const n = rows * cols
        for (let rI = 0; rI < rows; rI++) {
          const fy = (rI + 1) / (rows + 1)
          const yy = yAt(i) - th * fy
          const hwY = lerp(hwAt(i), hwAt(i + 1), fy) - u * 1.8
          const sp = Math.min((hwY * 2) / Math.max(1, cols - 1), dotR * 3.6)
          for (let cI = 0; cI < cols; cI++) {
            const j = rI * cols + cI
            const kd = clamp((m.T - tDots[i] - (j / n) * (i === 0 ? 0.8 : 0.35)) / 0.25)
            if (kd <= 0) continue
            const xx = pcx + (cI - (cols - 1) / 2) * sp
            const rr = dotR * E.outBack(kd) * (i === 3 ? Math.sqrt(0.1) : 1)
            dp.moveTo(xx + rr, yy)
            dp.arc(xx, yy, Math.max(0.1, rr), 0, TAU)
          }
        }
      }
      c.fillStyle = 'rgba(255,255,255,0.94)'
      c.fill(dp)
      // 最顶上那 0.1 个点：画出整点的虚线轮廓作对比
      const k3 = m.k(tDots[3], 0.4)
      if (k3 > 0) {
        c.save()
        c.setLineDash([u * 0.3, u * 0.3])
        c.strokeStyle = rgba('#FFFFFF', 0.7 * k3)
        c.lineWidth = 1
        circle(c, pcx, yAt(3) - th * 0.5, dotR)
        c.stroke()
        c.restore()
      }
      // ── 能量流：每一级十个里一个往上传，九个变红、从右侧以热能散失 ──
      for (let i = 0; i < 3; i++) {
        const tS = tFlow[i]
        if (m.T < tS) continue
        const P0 = 1.8
        for (let j = 0; j < 10; j++) {
          const q = (m.T - tS) / P0 - j / 10
          if (q < 0) continue
          const f = fract(q)
          const sd = j + i * 10
          const fy = 0.25 + 0.45 * hash(sd, 62)
          const sx0 = pcx + (hash(sd, 61) - 0.5) * 1.3 * lerp(hwAt(i), hwAt(i + 1), fy)
          const sy0 = yAt(i) - th * fy
          if (j === 0) {
            const e = E.io2(f)
            const x = lerp(sx0, pcx, e)
            const y = lerp(sy0, yAt(i + 1) - th * 0.5, e)
            const al = Math.sin(f * Math.PI)
            glow(c, x, y, dotR * 3.2, '#FDE68A', 0.75 * al)
            dot(c, x, y, dotR * 0.85, rgba('#FFFBEB', al))
          } else {
            const e1 = clamp(f / 0.45)
            const e2 = clamp((f - 0.45) / 0.55)
            const fyE = fy + 0.12
            const yE = yAt(i) - th * fyE
            const xE = pcx + lerp(hwAt(i), hwAt(i + 1), fyE) + d3 * 0.6
            let x = lerp(sx0, xE, E.io2(e1))
            let y = lerp(sy0, yE, E.io2(e1))
            if (e2 > 0) {
              x = xE + e2 * u * 11
              y = yE - e2 * u * 3.5 + Math.sin(e2 * 9 + j) * u * 0.7
            }
            const al = clamp(f * 6) * (1 - e2)
            dot(c, x, y, dotR * 0.7, rgba(mixColor('#FDE68A', HEAT, clamp(f * 1.7)), 0.95 * al))
          }
        }
        // 右侧：这一级往上只传约 10%
        const kq = m.k(tS + 0.3, 0.5, E.outBack)
        if (kq > 0)
          pill(c, '↑ 约 10%', pcx + hwAt(i + 1) + d3 + u * 2.4, yAt(i + 1) - u * 0.2, {
            size: u * 1.3,
            bg: 'rgba(8,12,24,0.9)',
            color: shade(PYR[i + 1][4], 0.35),
            weight: 900,
            align: 'left',
            stroke: rgba(PYR[i + 1][4], 0.6),
            a: clamp(kq)
          })
      }
      // ── 左侧：营养级 + 代表生物 + 能量 ──
      for (let i = 0; i < 4; i++) {
        const kL = m.k(tTier(i) + 0.3, 0.5)
        if (kL <= 0) continue
        const [lv, nm, gk, kj, col] = PYR[i]
        const y = yAt(i) - th / 2
        const br = Math.min(u * 3, th * 0.36)
        const bx = dx + u * 3 + br
        c.save()
        c.globalAlpha *= kL
        dot(c, bx, y, br, 'rgba(2,6,23,0.65)')
        c.strokeStyle = rgba(col, 0.8)
        c.lineWidth = Math.max(1, u * 0.22)
        circle(c, bx, y, br)
        c.stroke()
        c.save()
        circle(c, bx, y, br - 1)
        c.clip()
        PYR_GLYPH[gk](c, bx, y, br * 0.86, m.t)
        c.restore()
        const tx = bx + br + u * 1.3
        text(c, `${lv} · ${nm}`, tx, y - u * 1.35, { size: u * 1.45, weight: 900, color: shade(col, 0.35), align: 'left', maxW: pyL - tx - u * 2 })
        const kv = m.k(tDots[i], i === 0 ? 0.8 : 0.4)
        text(c, `${fmtNum(kj * kv)} kJ`, tx, y + u * 1.5, { size: u * 1.85, weight: 900, fam: 'num', color: '#FFFFFF', align: 'left' })
        const xs = pcx - (hwAt(i) + hwAt(i + 1)) / 2
        line(c, pyL - u * 1.6, y, xs - u * 0.8, y, rgba(col, 0.45), 1, [u * 0.4, u * 0.5])
        c.restore()
      }
      // ── 底部图例 ──
      const kb = m.k(1.4, 0.5)
      if (kb > 0) {
        const ly = pyB + u * 3.6
        const lt: TO = { size: u * 1.3, weight: 700, color: MUTED, align: 'left', a: kb }
        dot(c, dx + u * 3.8, ly, dotR, rgba('#FFFFFF', kb))
        text(c, '每个光点 = 100 kJ', dx + u * 5.4, ly, lt)
        const hx = pcx + Wb / 2 + d3
        dot(c, hx - u * 9.5, ly, dotR * 0.7, rgba(HEAT, kb))
        text(c, '以热能散失（呼吸作用）', hx - u * 8.2, ly, lt)
      }

      // ── 说明面板 ──
      const kp = m.k(0.5, 0.6)
      if (kp <= 0) return
      m.alpha(ka * kp)
      const px = m.P ? z.L : dx + dw + u * 3
      const pw = m.P ? z.W : z.R - px
      const py = m.P ? dy + dh + u * 2.5 : dy
      const ph = m.P ? m.h * 0.67 - py : dh
      panel(c, px, py, pw, ph, acc, u)
      const ix = px + u * 3.5
      const iw = pw - u * 7
      text(c, m.s('text'), ix, py + u * 4.6, { size: u * (m.P ? 2.6 : 3), weight: 900, color: '#FFFFFF', align: 'left', maxW: iw })
      text(c, m.s('sub'), ix, py + u * (m.P ? 8 : 8.6), { size: u * (m.P ? 1.35 : 1.5), weight: 600, color: MUTED, align: 'left', maxW: iw })
      const y1 = py + u * (m.P ? 12.2 : 14.2)
      const pw1 = pill(c, '十分之一定律', ix, y1, { size: u * 1.35, bg: rgba(acc, 0.16), color: acc, weight: 900, align: 'left', stroke: rgba(acc, 0.5) })
      text(c, '林德曼效率 10%–20%', ix + pw1 + u * 1.2, y1, { size: u * 1.3, weight: 700, color: MUTED, align: 'left' })
      const law = '每升高一个营养级，只有约 10% 的能量能传下去；其余大部分在呼吸作用中以热能散失，或随遗体、粪便流向分解者'
      para(c, law, ix, y1 + u * (m.P ? 3.4 : 3.8), { size: u * (m.P ? 1.45 : 1.6), weight: 600, color: '#FFFFFF', align: 'left', maxW: iw, lines: m.P ? 2 : 3, lh: 1.5 })
      // 按真实比例画
      const y2 = py + u * (m.P ? 22 : 29)
      text(c, '如果按真实比例画', ix, y2, { size: u * 1.4, weight: 700, color: MUTED, align: 'left' })
      const rh = u * (m.P ? 2.9 : 4.2)
      const bx0 = ix + u * (m.P ? 5 : 6)
      const bw = iw - u * (m.P ? 15 : 17)
      PYR.forEach(([, nm, , kj, col], i) => {
        const y = y2 + u * (m.P ? 3 : 3.8) + i * rh
        const kk = m.k(tDots[i], 0.6)
        text(c, nm, ix, y, { size: u * 1.45, weight: 900, color: shade(col, 0.35), align: 'left' })
        fillRR(c, bx0, y - u * 0.55, bw, u * 1.1, u * 0.3, 'rgba(255,255,255,0.06)')
        fillRR(c, bx0, y - u * 0.55, Math.max(1, bw * (kj / 10000) * kk), u * 1.1, u * 0.3, col)
        text(c, `${kj === 10000 ? 100 : kj / 100}%`, ix + iw, y, { size: u * 1.45, weight: 900, fam: 'num', color: '#FFFFFF', align: 'right', a: 0.3 + 0.7 * kk })
      })
      // 结论
      const kf = m.k(tDots[3] + 0.2, 0.5)
      if (m.P) {
        text(c, '按 10% 估算：鹰长 1 kg，背后大约是 1000 kg 草', ix, py + ph - u * 3.6, { size: u * 1.5, weight: 900, color: acc, align: 'left', maxW: iw, a: kf })
      } else {
        line(c, ix, py + u * 53, ix + iw, py + u * 53, 'rgba(255,255,255,0.08)', 1)
        text(c, '按 10% 估算', ix, py + u * 56.6, { size: u * 1.4, weight: 700, color: MUTED, align: 'left', a: kf })
        text(c, '鹰长 1 kg ≈ 1000 kg 草', ix, py + u * 60.6, { size: u * 2.4, weight: 900, color: '#FFFFFF', align: 'left', maxW: iw, a: kf })
        para(c, '能量传不了几级就耗光了，所以食物链一般不超过 4–5 级，越往上的动物数量越少', ix, py + u * 65.6, { size: u * 1.5, weight: 600, color: rgba(acc, 0.95), align: 'left', maxW: iw, lines: 2, lh: 1.45, a: kf })
      }
    }
  }),

  motion({
    id: 'sci-plates',
    name: '板块俯冲',
    cat: 'science',
    sec: 9,
    build: 5.4,
    note: '大洋板块俯冲到大陆板块下面的地质剖面：海水、带磁条带的洋壳和岩石圈地幔、厚重的大陆地壳、橙红色的软流圈分层画出，大洋板块带着条带纹理一路向右、沿俯冲带钻进地幔，下方地幔对流环缓缓转动。依次出现俯冲的后果：海沟被拽深；震源沿俯冲带由浅到深闪动（贝尼奥夫带），地表震中泛起地震波；俯冲板块脱水让上方地幔熔融，岩浆上涌进岩浆房、火山喷发出熔岩和火山灰；大陆边缘被挤压抬升成雪山。右侧讲清海沟、地震、火山、山脉的成因和实例（秘鲁–智利海沟、安第斯山脉），以及板块每年只移动几厘米。剖面垂直方向按示意放大',
    params: [P.text('text', '标题', '板块俯冲'), P.text('sub', '副标题', '又重又薄的大洋板块，钻到又轻又厚的大陆板块下面'), P.accent('#FB923C')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FB923C')
      const ka = m.k(0, 0.5)
      if (ka <= 0) return
      m.alpha(ka)
      const tTr = 1.0
      const tEq = 2.0
      const tMg = 3.0
      const tMt = 4.2
      const FEAT: Array<[string, string, string, string, number]> = [
        ['海沟', 'ripple', '#38BDF8', '海底被俯冲板块往下拽，形成又深又窄的海沟（秘鲁–智利海沟深约 8000 m）', tTr],
        ['地震', 'activity', '#FACC15', '板块摩擦卡住、再突然错动；震源沿俯冲带往大陆一侧越来越深', tEq],
        ['火山', 'flame', '#F97316', '俯冲板块在约 100 km 深处脱水，上方地幔熔融，岩浆上涌形成火山弧', tMg],
        ['山脉', 'mountain', '#A3E635', '大陆边缘被挤压抬升——南美洲的安第斯山脉就是这样隆起的', tMt]
      ]
      // ── 剖面 ──
      const dx = z.L
      const dy = m.h * (m.P ? 0.12 : 0.13)
      const dw = m.P ? z.W : m.w * 0.6 - z.L
      const dh = m.h * (m.P ? 0.31 : 0.74)
      panel(c, dx, dy, dw, dh, acc, u)
      const X = (f: number): number => dx + dw * f
      const ys = dy + dh * 0.34
      const yf = ys + dh * 0.07
      const xt = X(0.46)
      const ytr = ys + dh * 0.17
      const xc = X(0.56)
      const xv = X(0.72)
      const Tc = dh * 0.035
      const Tl = dh * 0.075
      // 俯冲板块顶面（海底 → 海沟 → 俯冲带），两条偏移线是洋壳和岩石圈地幔的中线
      const S = smoothPts(
        [
          [dx - u * 3, yf],
          [X(0.32), yf],
          [X(0.41), yf + dh * 0.025],
          [xt, ytr],
          [X(0.55), ytr + dh * 0.08],
          [X(0.68), ytr + dh * 0.25],
          [X(0.82), ytr + dh * 0.46],
          [X(0.96), ytr + dh * 0.7]
        ],
        10
      )
      const off = (d: number): Pt[] =>
        S.map((p, i) => {
          const a = S[Math.max(0, i - 1)]
          const b = S[Math.min(S.length - 1, i + 1)]
          const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
          return [p[0] - ((b[1] - a[1]) / L) * d, p[1] + ((b[0] - a[0]) / L) * d]
        })
      const stroke = (pts: Pt[], lw: number, col: string): void => {
        c.strokeStyle = col
        c.lineWidth = lw
        c.beginPath()
        pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
        c.stroke()
      }
      // 俯冲带那一段的弧长（震源、标签都按它取点）
      let sTr = 0
      for (let i = 1; i < S.length; i++) {
        if (S[i][0] > xt) break
        sTr += Math.hypot(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1])
      }
      const sAll = pathLength(S)
      const onSlab = (f: number, d: number): Pt => {
        const s = sTr + (sAll - sTr) * f
        const p = ptAt(S, s)
        const q = ptAt(S, s + u)
        const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
        return [p[0] - ((q[1] - p[1]) / L) * d, p[1] + ((q[0] - p[0]) / L) * d]
      }
      const kL = m.k(0.2, 0.7)
      c.save()
      rr(c, dx + 1, dy + 1, dw - 2, dh - 2, u * 1.5)
      c.clip()
      c.globalAlpha *= kL
      // 软流圈：熔融的橙红色，里面几团热斑慢慢漂
      c.fillStyle = lin(c, 0, yf, 0, dy + dh, ['rgba(194,65,12,0.88)', 'rgba(127,29,29,0.94)'])
      c.fillRect(dx, yf, dw, dy + dh - yf)
      c.save()
      c.globalCompositeOperation = 'lighter'
      for (let i = 0; i < 6; i++) {
        const hx = X(0.08 + 0.84 * hash(i, 31)) + Math.sin(m.t * 0.4 + i) * u * 2
        const hy = ys + dh * (0.3 + 0.32 * hash(i, 32)) + Math.cos(m.t * 0.3 + i * 2) * u * 1.5
        glow(c, hx, hy, dh * (0.08 + 0.06 * hash(i, 33)), '#FDBA74', 0.16)
      }
      c.restore()
      // 地幔对流环（顶上跟着大洋板块往右走）
      const lcx = X(0.22)
      const lcy = ys + dh * 0.43
      const lrx = dw * 0.14
      const lry = dh * 0.14
      c.save()
      c.setLineDash([u * 1.6, u * 1.2])
      c.lineDashOffset = -m.t * u * 3
      c.strokeStyle = 'rgba(254,215,170,0.5)'
      c.lineWidth = Math.max(1.5, u * 0.3)
      c.beginPath()
      c.ellipse(lcx, lcy, lrx, lry, 0, 0, TAU)
      c.stroke()
      c.restore()
      for (let k = 0; k < 4; k++) {
        const ph0 = (k * Math.PI) / 2 + m.t * 0.5
        arrowHead(c, lcx + Math.cos(ph0) * lrx, lcy + Math.sin(ph0) * lry, Math.atan2(lry * Math.cos(ph0), -lrx * Math.sin(ph0)), u * 1.4, 'rgba(254,215,170,0.85)')
      }
      // 海水
      c.fillStyle = lin(c, 0, ys, 0, ytr, ['rgba(56,189,248,0.5)', 'rgba(7,89,133,0.9)'])
      c.fillRect(dx, ys, xc - dx + u * 2, ytr - ys + u * 2)
      line(c, dx, ys, xc, ys, 'rgba(186,230,253,0.7)', Math.max(1, u * 0.2))
      // 大洋板块：岩石圈地幔 + 洋壳（磁条带跟着板块往前走）
      c.lineJoin = 'round'
      stroke(off(Tc + Tl / 2), Tl, '#4B4540')
      const crust = off(Tc / 2)
      stroke(crust, Tc, '#334155')
      c.save()
      c.setLineDash([u * 1.6, u * 1.6])
      c.lineDashOffset = -m.t * u * 2.4
      stroke(crust, Tc, '#52627A')
      c.restore()
      line(c, dx, yf, xt - dw * 0.08, yf, 'rgba(148,163,184,0.6)', 1)
      // 大陆地壳：上表面（海岸 → 山 → 火山 → 山）+ 莫霍面 + 贴着俯冲带的底
      const xM = X(0.6)
      const top: Pt[] = [
        [xt + dw * 0.004, ytr],
        [X(0.51), ys + dh * 0.06],
        [xc, ys],
        [X(0.59), ys - dh * 0.015],
        [X(0.64), ys - dh * 0.06],
        [X(0.665), ys - dh * 0.035],
        [xv - dw * 0.02, ys - dh * 0.15],
        [xv + dw * 0.02, ys - dh * 0.15],
        [X(0.78), ys - dh * 0.05],
        [X(0.82), ys - dh * 0.085],
        [X(0.87), ys - dh * 0.03],
        [dx + dw + u * 3, ys - dh * 0.025]
      ]
      const moho: Pt[] = [
        [dx + dw + u * 3, ys + dh * 0.2],
        [X(0.85), ys + dh * 0.21],
        [xv, ys + dh * 0.27],
        [X(0.64), ys + dh * 0.3]
      ]
      const under = S.filter(([x]) => x > xt && x < xM).reverse()
      const crustPoly: Pt[] = [...top, ...moho, ...under]
      c.beginPath()
      crustPoly.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
      c.closePath()
      c.fillStyle = lin(c, 0, ys - dh * 0.15, 0, ys + dh * 0.3, ['#B8B0A6', '#8A8178', '#5C554F'])
      c.fill()
      // 地层纹理
      c.save()
      c.clip()
      c.strokeStyle = 'rgba(41,37,36,0.25)'
      c.lineWidth = 1
      c.beginPath()
      for (let i = 1; i < 6; i++) {
        const yy = ys + dh * (0.02 + i * 0.045)
        c.moveTo(xt, yy + Math.sin(i) * u)
        for (let xx = xt; xx <= dx + dw + u; xx += dw * 0.05) c.lineTo(xx, yy + Math.sin(xx * 0.01 + i) * u * 0.8 + (xx > xv - dw * 0.1 && xx < xv + dw * 0.12 ? -u * 0.8 : 0))
      }
      c.stroke()
      c.restore()
      // 雪顶
      const kMt = m.k(tMt, 0.6)
      for (const [pi, w0] of [
        [4, 1],
        [9, 1.2]
      ] as Array<[number, number]>) {
        const [sx, sy] = top[pi]
        polyFill(
          c,
          [
            [sx, sy],
            [sx - u * 1.3 * w0, sy + u * 1.5 * w0],
            [sx - u * 0.3, sy + u * 1.1 * w0],
            [sx + u * 0.5, sy + u * 1.6 * w0],
            [sx + u * 1.4 * w0, sy + u * 1.4 * w0]
          ],
          'rgba(248,250,252,0.92)'
        )
      }
      // ── 岩浆：俯冲板块约 100 km 深处 → 岩浆房 → 火山口 ──
      const [mx0, my0] = onSlab(0.36, -u * 0.5)
      const chY = ys + dh * 0.15
      const mPath = smoothPts(
        [
          [mx0, my0],
          [xv - dw * 0.025, ys + dh * 0.34],
          [xv + dw * 0.01, ys + dh * 0.24],
          [xv, chY]
        ],
        10
      )
      const kMg = m.k(tMg, 0.8)
      if (kMg > 0) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        glow(c, mx0, my0, dh * 0.06, '#FB923C', 0.6 * kMg)
        c.restore()
        const ML = pathLength(mPath)
        for (let i = 0; i < 7; i++) {
          const q = fract(m.t * 0.32 + i / 7)
          if (m.T - tMg < q * 2.4) continue
          const [bx, by] = ptAt(mPath, q * ML)
          const br = u * (0.9 - q * 0.35) * (0.8 + 0.4 * hash(i, 5))
          glow(c, bx, by, br * 2.6, '#F97316', 0.55 * kMg)
          dot(c, bx, by, br, rgba('#FED7AA', 0.9 * kMg))
        }
        // 岩浆房 + 通道
        const kc2 = m.k(tMg + 0.6, 0.6)
        if (kc2 > 0) {
          c.fillStyle = radial(c, xv, chY, 0, dw * 0.045, [rgba('#FDE68A', 0.95 * kc2), rgba('#F97316', 0.9 * kc2), rgba('#9A3412', 0.6 * kc2)])
          c.beginPath()
          c.ellipse(xv, chY, dw * 0.04, dh * 0.028, 0, 0, TAU)
          c.fill()
          line(c, xv, chY - dh * 0.02, xv, lerp(chY, ys - dh * 0.15, E.out2(kc2)), rgba('#FB923C', 0.95), Math.max(1.5, u * 0.45))
        }
      }
      // 火山喷发：熔岩顺着山坡流 + 火山灰往右上飘
      const ke = m.k(tMg + 1.0, 0.8)
      const [cvx, cvy] = [xv, ys - dh * 0.15]
      if (ke > 0) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        glow(c, cvx, cvy, u * 5, '#FB923C', 0.8 * ke)
        c.restore()
        for (const sd of [-1, 1]) {
          const lv: Pt[] = [
            [cvx + sd * dw * 0.012, cvy],
            [cvx + sd * dw * 0.03, cvy + dh * 0.04],
            [cvx + sd * dw * 0.045, cvy + dh * 0.085]
          ]
          polyline(c, smoothPts(lv, 6), ke, rgba('#FB923C', 0.95), Math.max(1.5, u * 0.4))
        }
      }
      // 震源：沿俯冲带由浅到深依次闪
      const FOC = [0.05, 0.13, 0.22, 0.32, 0.43, 0.55]
      const kq0 = m.k(tEq, 0.4)
      if (kq0 > 0) {
        FOC.forEach((f, i) => {
          const [qx, qy] = onSlab(f, -Tc * 0.1)
          const per = 2.8
          const q = (m.T - tEq) / per - i / FOC.length
          dot(c, qx, qy, u * 0.45, rgba('#FEF08A', 0.85 * kq0))
          if (q < 0) return
          const f0 = fract(q)
          if (f0 < 0.5) {
            const e = f0 / 0.5
            sparkle(c, qx, qy, u * (1.2 + 1.6 * E.out2(e)), '#FEF9C3', 1 - e)
            c.strokeStyle = rgba('#FDE047', 0.8 * (1 - e))
            c.lineWidth = Math.max(1, u * 0.22)
            circle(c, qx, qy, u * (0.8 + 4 * e))
            c.stroke()
          }
        })
      }
      // 山脉抬升箭头
      if (kMt > 0) {
        for (const fx0 of [0.64, 0.82]) {
          const ax = X(fx0)
          const ay = ys + dh * 0.12 - E.out2(kMt) * dh * 0.03
          vec(c, ax, ay + dh * 0.04, ax, ay, rgba('#ECFCCB', 0.9 * kMt), Math.max(1.5, u * 0.35), u * 1.2)
        }
      }
      c.restore()
      // ── 火山灰：往右上飘、越飘越大越淡 ──
      if (ke > 0) {
        for (let i = 0; i < 10; i++) {
          const q = fract(m.t * 0.28 + i / 10)
          const px0 = cvx + q * dw * 0.09 + Math.sin(q * 5 + i) * u * 0.8
          const py0 = cvy - u * 1 - q * dh * 0.2
          if (py0 < dy + u * 2) continue
          const pr = u * (0.9 + q * 3.2)
          dot(c, px0, py0, pr, `rgba(120,113,108,${(0.62 * (1 - q) * ke).toFixed(3)})`)
          dot(c, px0 - pr * 0.25, py0 - pr * 0.25, pr * 0.55, `rgba(168,162,158,${(0.45 * (1 - q) * ke).toFixed(3)})`)
        }
      }
      // ── 标注 ──
      const lab = (s: string, x: number, y: number, k: number, o: Partial<TO> = {}): void => {
        if (k <= 0) return
        text(c, s, x, y, { size: u * 1.45, weight: 800, color: '#FFFFFF', a: k, shadow: HALO, blur: u * 0.6, ...o })
      }
      const kl0 = m.k(0.7, 0.6)
      // 板块运动方向
      if (kl0 > 0) {
        const ay = yf - dh * 0.035
        vec(c, X(0.06), ay, X(0.2), ay, rgba('#E0F2FE', 0.9 * kl0), Math.max(2, u * 0.4), u * 1.4)
        lab('大洋板块', X(0.13), ay - u * 2, kl0, { align: 'center', color: '#E0F2FE' })
        const by0 = ys - dh * 0.2
        vec(c, X(0.95), by0, X(0.84), by0, rgba('#F5F5F4', 0.9 * kl0), Math.max(2, u * 0.4), u * 1.4)
        lab('大陆板块', X(0.895), by0 - u * 2, kl0, { align: 'center', color: '#F5F5F4' })
        lab('洋壳', X(0.26), yf + Tc * 0.5, kl0, { size: u * 1.2, color: 'rgba(226,232,240,0.85)' })
        lab('大陆地壳', X(0.9), ys + dh * 0.1, kl0, { size: u * 1.3, color: '#292524', shadow: undefined })
        lab('软流圈（地幔对流）', lcx, lcy, kl0, { size: u * 1.35, color: '#FFEDD5' })
        // 俯冲带：沿着板块斜着写
        const [sx1, sy1] = onSlab(0.49, Tc + Tl * 0.55)
        const [sx2, sy2] = onSlab(0.55, Tc + Tl * 0.55)
        c.save()
        c.translate(sx1, sy1)
        c.rotate(Math.atan2(sy2 - sy1, sx2 - sx1))
        lab('俯冲带', 0, 0, kl0, { size: u * 1.35, color: '#E2E8F0' })
        c.restore()
      }
      // 海沟
      const kt1 = m.k(tTr, 0.5)
      if (kt1 > 0) {
        const ly = ys - dh * 0.07
        line(c, xt, ly + u * 1.2, xt, ytr - u * 0.6, rgba('#BAE6FD', 0.7 * kt1), 1, [u * 0.4, u * 0.4])
        dot(c, xt, ytr - u * 0.2, u * 0.45, rgba('#BAE6FD', kt1))
        lab('海沟', xt, ly, kt1, { color: '#7DD3FC', size: u * 1.55, weight: 900 })
      }
      // 震源
      if (kq0 > 0) {
        const [qx, qy] = onSlab(FOC[2], 0)
        lab('震源', qx - u * 2.6, qy + u * 2.2, kq0, { color: '#FDE047', align: 'right' })
      }
      // 火山弧 / 岩浆
      if (kMg > 0) lab('岩浆上涌', xv + dw * 0.035, ys + dh * 0.31, kMg, { color: '#FED7AA', align: 'left' })
      if (ke > 0) lab('火山弧', xv - dw * 0.055, ys - dh * 0.2, ke, { color: '#FDBA74', size: u * 1.55, weight: 900, align: 'right' })
      text(c, '剖面示意 · 垂直方向放大', dx + dw - u * 3, dy + dh - u * 2.6, { size: u * 1.2, weight: 700, color: 'rgba(255,237,213,0.7)', align: 'right', a: kl0 })

      // ── 说明面板 ──
      const kp = m.k(0.5, 0.6)
      if (kp <= 0) return
      m.alpha(ka * kp)
      const px = m.P ? z.L : dx + dw + u * 3
      const pw = m.P ? z.W : z.R - px
      const py = m.P ? dy + dh + u * 2.5 : dy
      const ph = m.P ? m.h * 0.67 - py : dh
      panel(c, px, py, pw, ph, acc, u)
      const ix = px + u * 3.5
      const iw = pw - u * 7
      text(c, m.s('text'), ix, py + u * 4.6, { size: u * (m.P ? 2.6 : 3), weight: 900, color: '#FFFFFF', align: 'left', maxW: iw })
      para(c, m.s('sub'), ix, py + u * (m.P ? 8 : 8.6), { size: u * (m.P ? 1.35 : 1.5), weight: 600, color: MUTED, align: 'left', maxW: iw, lines: m.P ? 1 : 2, lh: 1.45 })
      FEAT.forEach(([nm, ic, col, desc, t0], i) => {
        const kk = m.k(t0, 0.5)
        const y = py + u * (m.P ? 12.6 + i * 5.8 : 15.5 + i * 10.6)
        const br = u * (m.P ? 1.6 : 2)
        const on = kk > 0
        dot(c, ix + br, y, br, on ? rgba(col, 0.18 + 0.1 * kk) : 'rgba(255,255,255,0.05)')
        c.strokeStyle = rgba(col, on ? 0.75 : 0.2)
        c.lineWidth = Math.max(1, u * 0.18)
        circle(c, ix + br, y, br)
        c.stroke()
        icon(c, ic, ix + br, y, br * 1.15, on ? col : 'rgba(226,232,240,0.3)', { lw: 2.2 })
        const tx = ix + br * 2 + u * 1.4
        text(c, nm, tx, m.P ? y : y - u * 1.5, { size: u * (m.P ? 1.55 : 1.8), weight: 900, color: on ? col : 'rgba(226,232,240,0.35)', align: 'left' })
        if (!on) return
        if (m.P) text(c, desc, tx + u * 4.4, y, { size: u * 1.35, weight: 700, color: '#FFFFFF', align: 'left', maxW: ix + iw - tx - u * 4.4, a: kk })
        else para(c, desc, tx, y + u * 1.9, { size: u * 1.5, weight: 600, color: '#FFFFFF', align: 'left', maxW: ix + iw - tx, lines: 2, lh: 1.45, a: kk })
      })
      const kf = m.k(tMt + 0.5, 0.5)
      if (m.P) {
        text(c, '板块每年只移动几厘米，和指甲长得差不多快', ix, py + ph - u * 3.4, { size: u * 1.45, weight: 900, color: acc, align: 'left', maxW: iw, a: kf })
      } else {
        line(c, ix, py + ph - u * 15, ix + iw, py + ph - u * 15, 'rgba(255,255,255,0.08)', 1)
        text(c, '板块移动有多快', ix, py + ph - u * 11.6, { size: u * 1.4, weight: 700, color: MUTED, align: 'left', a: kf })
        text(c, '每年只有几厘米', ix, py + ph - u * 7.6, { size: u * 2.6, weight: 900, color: '#FFFFFF', align: 'left', a: kf })
        text(c, '和指甲长得差不多快，但 100 万年就能推进几十千米', ix, py + ph - u * 3.8, { size: u * 1.45, weight: 700, color: rgba(acc, 0.95), align: 'left', maxW: iw, a: kf })
      }
    }
  }),

  motion({
    id: 'sci-moonphase',
    name: '月相变化',
    cat: 'science',
    sec: 10,
    build: 1.8,
    note: '为什么月亮有圆缺：左边是从北极上空俯视的日–地–月示意图，阳光从左边平行照来，月球绕地球逆时针公转、永远是朝太阳的半边亮，蓝色弧线标出朝地球的那一半——两者重叠的部分就是我们看到的月相；成一直线（新月 / 满月）、成直角（上弦 / 下弦）时会提示。右边是北半球看到的月亮（带月海、环形山、第谷辐射纹和暗面地照），实时给出月相名称、农历日期、被照亮的比例、什么时候能看到以及为什么；底部是 29.5 天的朔望月进度条。可完整演示一个周期（在新月、上弦、满月、下弦各停一下），也可停在某个月相',
    params: [
      P.pick('phase', '月相', 'cycle', [
        ['cycle', '完整演示一个周期'],
        ['0', '新月'],
        ['1', '蛾眉月'],
        ['2', '上弦月'],
        ['3', '盈凸月'],
        ['4', '满月'],
        ['5', '亏凸月'],
        ['6', '下弦月'],
        ['7', '残月']
      ]),
      P.text('text', '标题', '月相变化'),
      P.text('sub', '副标题', '月亮自己不发光：被太阳照亮的那一半，我们看到多少就是月相'),
      P.accent('#93C5FD')
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#93C5FD')
      const ka = m.k(0, 0.5)
      if (ka <= 0) return
      m.alpha(ka)
      const SUNC = '#FDE68A'
      // ── 相位角 th：0 新月 → π 满月 → 2π；完整演示时在新月、上弦、满月、下弦各停一下 ──
      const pick = m.s('phase')
      let th = 0
      if (pick === 'cycle') {
        const s = clamp((m.t - 1.6) / Math.max(2, m.D - 2.6)) * 4
        const j = Math.min(3, Math.floor(s))
        th = (j + E.io2(clamp((s - j) / 0.72))) * (Math.PI / 2)
      } else {
        const idx = clamp(Math.round(Number(pick) || 0), 0, 7)
        th = idx * (Math.PI / 4) * E.io3(m.k(1.6, 0.5 + idx * 0.32, E.lin))
      }
      const q8 = th / (Math.PI / 4)
      const ph = Math.round(q8) % 8
      const age = (th / TAU) * 29.53
      const lit = (1 - Math.cos(th)) / 2
      const D0 = MOON_PH[ph]
      // ── 俯视示意图 ──
      const dx = z.L
      const dy = m.h * (m.P ? 0.12 : 0.13)
      const dw = m.P ? z.W : m.w * 0.55 - z.L
      const dh = m.h * (m.P ? 0.28 : 0.74)
      panel(c, dx, dy, dw, dh, acc, u)
      const R = Math.min(dw * 0.5 - u * 9, dh * 0.5 - u * 7.5) * (m.P ? 0.92 : 0.86)
      const ex = dx + dw * 0.56
      const ey = dy + dh * 0.5
      const lab: TO = { size: u * 1.45, weight: 700, color: 'rgba(226,232,240,0.72)' }
      // 阳光：左边一道暖色光带 + 一排平行光往右流
      const ks = m.k(0.15, 0.6)
      if (ks > 0) {
        c.save()
        c.globalAlpha *= ks
        fillRR(c, dx, dy, u * 11, dh, [u * 1.6, 0, 0, u * 1.6], lin(c, dx, 0, dx + u * 11, 0, [rgba(SUNC, 0.26), rgba(SUNC, 0)]))
        const nR = m.P ? 7 : 10
        c.setLineDash([u * 2.2, u * 3.4])
        c.lineDashOffset = -m.t * u * 9
        c.strokeStyle = rgba(SUNC, 0.14)
        c.lineWidth = Math.max(1, u * 0.18)
        c.beginPath()
        for (let i = 0; i < nR; i++) {
          const yy = dy + dh * ((i + 0.5) / nR)
          c.moveTo(dx + u * 2, yy)
          c.lineTo(dx + dw - u * 2, yy)
        }
        c.stroke()
        c.setLineDash([])
        text(c, '阳光', dx + u * 3, dy + u * 4, { size: u * 1.6, weight: 900, color: SUNC, align: 'left' })
        line(c, dx + u * 6.8, dy + u * 4, dx + u * 9.4, dy + u * 4, SUNC, Math.max(1.5, u * 0.25))
        arrowHead(c, dx + u * 10.2, dy + u * 4, 0, u * 1.1, SUNC)
        c.restore()
      }
      // 轨道（逆时针画出来）+ 公转方向
      const ko = m.k(0.4, 0.9)
      if (ko > 0) {
        c.save()
        c.setLineDash([u * 0.9, u * 0.9])
        c.strokeStyle = rgba(acc, 0.45)
        c.lineWidth = Math.max(1, u * 0.2)
        c.beginPath()
        c.arc(ex, ey, R, Math.PI, Math.PI - TAU * ko, true)
        c.stroke()
        c.restore()
        for (const j of [0.5, 2.5, 4.5, 6.5]) {
          if (ko < j / 8) continue
          const a = Math.PI - (j * Math.PI) / 4
          arrowHead(c, ex + Math.cos(a) * R, ey + Math.sin(a) * R, a - Math.PI / 2, u * 1.1, rgba(acc, 0.75))
        }
      }
      const rE = R * 0.17
      const kmv = m.k(1.2, 0.5)
      const a = Math.PI - th
      const mx = ex + Math.cos(a) * R
      const my = ey + Math.sin(a) * R
      const rm = R * 0.085
      // 成一直线（新月 / 满月）、成直角（上弦 / 下弦）：先画在底下，标签压在上面
      const al = clamp(1 - Math.abs(Math.sin(th)) / 0.14) * kmv
      const ar = clamp(1 - Math.abs(Math.cos(th)) / 0.14) * kmv
      if (al > 0) line(c, dx + u * 12, ey, ex + R + rm + u * 2, ey, rgba(SUNC, 0.5 * al), Math.max(1, u * 0.2), [u * 1.2, u * 0.8])
      if (ar > 0) {
        const sg = Math.sin(a) > 0 ? 1 : -1
        const q = rE + u * 1.6
        line(c, dx + u * 12, ey, ex - rE - u * 0.6, ey, rgba(SUNC, 0.45 * ar), Math.max(1, u * 0.2), [u * 1.2, u * 0.8])
        c.strokeStyle = rgba(SUNC, 0.85 * ar)
        c.lineWidth = Math.max(1, u * 0.2)
        c.beginPath()
        c.moveTo(ex - q, ey)
        c.lineTo(ex - q, ey + sg * q)
        c.lineTo(ex, ey + sg * q)
        c.stroke()
      }
      // 地球（俯视，北极在中间）
      const ke = m.k(0.25, 0.6, E.outBack)
      if (ke > 0) {
        earthTop(c, ex, ey, rE * ke, m.t * 0.5)
        text(c, '地球', ex, ey + rE + u * 2.1, { ...lab, color: '#BFDBFE', a: clamp(ke) })
      }
      // 月球：永远是朝太阳的左半边亮
      const halfMoon = (x: number, y: number, r: number, op: number): void => {
        c.save()
        c.globalAlpha *= op
        ball(c, x, y, r, '#1E293B')
        c.beginPath()
        c.rect(x - r * 1.2, y - r * 1.2, r * 1.2, r * 2.4)
        c.clip()
        ball(c, x, y, r, '#E2E8F0')
        c.restore()
        c.strokeStyle = rgba('#CBD5E1', 0.35 * op)
        c.lineWidth = 1
        circle(c, x, y, r)
        c.stroke()
      }
      const kg = m.k(0.8, 0.8)
      for (let i = 0; i < 8; i++) {
        const kk = clamp(kg * 8 - i * 0.7)
        if (kk <= 0) continue
        const ai = Math.PI - (i * Math.PI) / 4
        const on = i === ph
        halfMoon(ex + Math.cos(ai) * R, ey + Math.sin(ai) * R, R * 0.055, (on ? 0.3 : 0.62) * kk)
        // 当前月相的标签往外让一让，别被放大的月球和蓝弧压住
        const lr = R + u * (m.P ? 3.6 : 4.3) + (on ? rm + u * 0.9 : 0)
        text(c, MOON_PH[i][0], ex + Math.cos(ai) * lr, ey + Math.sin(ai) * lr, {
          ...lab,
          size: u * (on ? 1.65 : 1.45),
          weight: on ? 900 : 700,
          color: on ? acc : lab.color,
          a: kk,
          shadow: HALO,
          blur: u * 0.6
        })
      }
      if (kmv > 0) {
        const tip = Math.max(al, ar)
        if (tip > 0.02) {
          const ty = ar > al && Math.sin(a) < 0 ? ey + R * 0.5 : ey - R * 0.5
          pill(c, al > ar ? '日、地、月几乎在一条直线上' : '日、地、月成直角', ex, ty, {
            size: u * 1.35,
            bg: 'rgba(8,12,24,0.9)',
            color: SUNC,
            weight: 800,
            align: 'center',
            stroke: rgba(SUNC, 0.5),
            a: tip
          })
        }
        // 视线 + 当前位置的月球（蓝弧 = 朝地球的那一半）
        line(
          c,
          ex + Math.cos(a) * (rE + u * 1.2),
          ey + Math.sin(a) * (rE + u * 1.2),
          mx - Math.cos(a) * (rm + u * 1.4),
          my - Math.sin(a) * (rm + u * 1.4),
          rgba(acc, 0.6 * kmv),
          Math.max(1, u * 0.2),
          [u * 0.6, u * 0.6]
        )
        c.save()
        c.globalAlpha *= kmv
        glow(c, mx, my, rm * 3, acc, 0.3)
        halfMoon(mx, my, rm, 1)
        const af = a + Math.PI
        c.strokeStyle = acc
        c.lineWidth = Math.max(1.5, u * 0.34)
        c.lineCap = 'round'
        c.beginPath()
        c.arc(mx, my, rm + u * 0.75, af - Math.PI / 2, af + Math.PI / 2)
        c.stroke()
        c.lineCap = 'butt'
        c.restore()
      }
      // 图例
      const kl = m.k(1.4, 0.5)
      if (kl > 0) {
        const lx = dx + u * 3
        const ly = dy + dh - u * (m.P ? 5.6 : 6.4)
        const ls: TO = { size: u * 1.3, weight: 700, color: MUTED, align: 'left', a: kl }
        halfMoon(lx + u * 0.9, ly, u * 0.85, kl)
        text(c, '亮面：朝太阳的一半', lx + u * 2.6, ly, ls)
        c.strokeStyle = rgba(acc, kl)
        c.lineWidth = Math.max(1.5, u * 0.3)
        c.beginPath()
        c.arc(lx + u * 1.3, ly + u * 3, u * 0.85, Math.PI / 2, Math.PI * 1.5)
        c.stroke()
        text(c, '朝地球的一半：我们看得到', lx + u * 2.6, ly + u * 3, ls)
        text(c, '从北极上空俯视 · 大小和距离未按比例', dx + dw - u * 3, dy + dh - u * 2.6, { ...ls, align: 'right', color: 'rgba(226,232,240,0.5)' })
      }

      // ── 右侧 / 下方：从地球上看 ──
      const kp = m.k(0.5, 0.6)
      if (kp <= 0) return
      m.alpha(ka * kp)
      const px = m.P ? z.L : dx + dw + u * 3
      const pw = m.P ? z.W : z.R - px
      const py = m.P ? dy + dh + u * 2.5 : dy
      const phH = m.P ? m.h * 0.67 - py : dh
      panel(c, px, py, pw, phH, acc, u)
      const ix = px + u * 3.5
      const iw = pw - u * 7
      text(c, m.s('text'), ix, py + u * 4.6, { size: u * (m.P ? 2.6 : 3), weight: 900, color: '#FFFFFF', align: 'left', maxW: iw })
      para(c, m.s('sub'), ix, py + u * (m.P ? 8.3 : 8.8), { size: u * (m.P ? 1.35 : 1.5), weight: 600, color: MUTED, align: 'left', maxW: iw, lines: m.P ? 1 : 2, lh: 1.45 })
      const mr = u * (m.P ? 6.8 : 9.5)
      const mcx = ix + mr + u
      const mcy = py + u * (m.P ? 19.4 : 25.5)
      c.fillStyle = radial(c, mcx, mcy, mr * 0.9, mr * 1.5, ['rgba(2,6,23,0.9)', 'rgba(2,6,23,0)'])
      circle(c, mcx, mcy, mr * 1.5)
      c.fill()
      for (let i = 0; i < 16; i++) {
        const sa = hash(i, 81) * TAU
        const sd = mr * (1.14 + hash(i, 82) * 0.24)
        const tw = 0.35 + 0.65 * Math.abs(Math.sin(m.t * (0.7 + hash(i, 83)) + i))
        dot(c, mcx + Math.cos(sa) * sd, mcy + Math.sin(sa) * sd, u * (0.1 + 0.12 * hash(i, 84)), rgba('#E2E8F0', 0.75 * tw))
      }
      glow(c, mcx, mcy, mr * 1.7, '#E2E8F0', 0.2 * lit)
      moonPhase(c, mcx, mcy, mr, th, true)
      // 名称在两个月相交界处稍微暗一下，提示正在换
      const na = 0.35 + 0.65 * clamp((0.5 - Math.abs(q8 - Math.round(q8))) / 0.12)
      const tx = mcx + mr + u * (m.P ? 3.4 : 4.2)
      const tw = ix + iw - tx
      const nmY = mcy - mr * 0.42
      const nw = text(c, D0[0], tx, nmY, { size: u * (m.P ? 3 : 3.6), weight: 900, color: '#FFFFFF', align: 'left', maxW: tw * 0.6, a: na })
      pill(c, '北半球视角', tx + nw + u * 1.4, nmY, { size: u * 1.2, bg: 'rgba(255,255,255,0.08)', color: MUTED, weight: 700, align: 'left' })
      const day = clamp(Math.floor(age) + 1, 1, 30)
      text(c, m.P ? `农历${lunarDay(day)}前后 · 第 ${age.toFixed(1)} 天` : `农历${lunarDay(day)}前后`, tx, mcy + mr * 0.1, { size: u * 1.7, weight: 800, color: acc, align: 'left', maxW: tw })
      const by = mcy + mr * 0.6
      text(c, '被照亮', tx, by, { size: u * 1.4, weight: 700, color: MUTED, align: 'left' })
      const bx = tx + u * 5.4
      const bw = Math.max(u * 6, ix + iw - bx - u * 6.5)
      fillRR(c, bx, by - u * 0.45, bw, u * 0.9, u * 0.45, 'rgba(255,255,255,0.1)')
      if (lit > 0.004) fillRR(c, bx, by - u * 0.45, Math.max(u * 0.9, bw * lit), u * 0.9, u * 0.45, '#E2E8F0')
      text(c, `${Math.round(lit * 100)}%`, ix + iw, by, { size: u * 1.6, weight: 900, fam: 'num', color: '#FFFFFF', align: 'right' })
      if (m.P) {
        const rows: Array<[string, string]> = [
          ['何时可见', D0[1]],
          ['为什么', D0[2]]
        ]
        rows.forEach(([k0, v0], i) => {
          const y = py + u * (30.4 + i * 4)
          const pw0 = pill(c, k0, ix, y, { size: u * 1.25, bg: rgba(acc, 0.16), color: acc, weight: 900, align: 'left', padX: u * 0.8 })
          text(c, v0, ix + pw0 + u * 1.2, y, { size: u * 1.45, weight: 700, color: '#FFFFFF', align: 'left', maxW: iw - pw0 - u * 1.2, a: na })
        })
      } else {
        line(c, ix, py + u * 39.5, ix + iw, py + u * 39.5, 'rgba(255,255,255,0.08)', 1)
        text(c, '什么时候看得到', ix, py + u * 43, { size: u * 1.45, weight: 700, color: MUTED, align: 'left' })
        para(c, D0[1], ix, py + u * 46.6, { size: u * 1.75, weight: 700, color: '#FFFFFF', align: 'left', maxW: iw, lines: 2, lh: 1.4, a: na })
        text(c, '为什么是这样', ix, py + u * 52.6, { size: u * 1.45, weight: 700, color: MUTED, align: 'left' })
        para(c, D0[2], ix, py + u * 56.2, { size: u * 1.6, weight: 600, color: 'rgba(255,255,255,0.9)', align: 'left', maxW: iw, lines: 2, lh: 1.45, a: na })
      }
      // 朔望月进度条
      const sy = py + phH - u * (m.P ? 4.6 : 5.8)
      const sx0 = ix + u * 1.6
      const sx1 = ix + iw - u * 1.6
      if (!m.P) {
        text(c, '朔望月：一圈约 29.5 天', ix, sy - u * 5, { size: u * 1.45, weight: 700, color: MUTED, align: 'left' })
        text(c, `第 ${age.toFixed(1)} 天`, ix + iw, sy - u * 5, { size: u * 1.7, weight: 900, fam: 'num', color: acc, align: 'right' })
      }
      line(c, sx0, sy, sx1, sy, 'rgba(255,255,255,0.12)', Math.max(1, u * 0.3))
      const xa = lerp(sx0, sx1, th / TAU)
      line(c, sx0, sy, xa, sy, rgba(acc, 0.85), Math.max(1.5, u * 0.3))
      const iOn = th > TAU * (15 / 16) ? 8 : ph
      for (let i = 0; i <= 8; i++) {
        const xi = lerp(sx0, sx1, i / 8)
        const on = i === iOn
        const r0 = u * (on ? 1.45 : 1.1)
        moonPhase(c, xi, sy, r0, (i * Math.PI) / 4, false)
        if (on) {
          c.strokeStyle = acc
          c.lineWidth = Math.max(1.5, u * 0.25)
          circle(c, xi, sy, r0 + u * 0.5)
          c.stroke()
        }
        text(c, MOON_PH[i % 8][0], xi, sy + u * (m.P ? 2.7 : 3), { size: u * (m.P ? 1.2 : 1.3), weight: on ? 900 : 700, color: on ? acc : 'rgba(226,232,240,0.6)' })
      }
      arrowHead(c, xa, sy - u * 2.3, Math.PI / 2, u * 1, acc)
    }
  }),

  motion({
    id: 'sci-earthday',
    name: '地球历史的一天',
    cat: 'science',
    sec: 11,
    build: 9.6,
    note: '把地球 46 亿年的历史压缩成 24 小时：表盘外圈按冥古宙、太古宙、元古宙、显生宙分段着色，指针从 0 点走到 24 点（最后 3 小时放慢），走过的事件逐条点亮——最早的生命在凌晨 4 点、大氧化事件在中午前、寒武纪大爆发要到晚上 9 点、恐龙灭绝在 23:39、智人出现时只剩最后 6 秒。表盘中间实时读出钟面时间、距今多少年和所在的宙；走完后放大最后 1 分钟：农耕和文字只占最后 0.2 秒，一个人活 80 岁只有 0.0015 秒。按 46 亿年 = 24 小时换算',
    params: [P.text('text', '标题', '如果地球历史是一天'), P.text('sub', '副标题', '把 46 亿年压缩成 24 小时'), P.accent('#5EEAD4')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#5EEAD4')
      const ka = m.k(0, 0.5)
      if (ka <= 0) return
      m.alpha(ka)
      // ── 指针：前 21 小时匀速，最后 3 小时放慢 ──
      const T0 = 1.2
      const TS = 6.4
      const hOf = (p: number): number => (p < 0.62 ? (21 * p) / 0.62 : 21 + 3 * E.out3((p - 0.62) / 0.38))
      const pOf = (h: number): number => (h <= 21 ? (0.62 * h) / 21 : 0.62 + 0.38 * (1 - Math.cbrt(Math.max(0, (24 - h) / 3))))
      const H = hOf(clamp((m.T - T0) / TS))
      const hrOf = (g: number): number => ((46 - g) / 46) * 24
      const ang = (h: number): number => -Math.PI / 2 + (h / 24) * TAU
      const eonAt = (h: number): number => {
        let k = 0
        EONS.forEach(([, g], i) => {
          if (h >= hrOf(g)) k = i
        })
        return k
      }
      const ei = eonAt(H)
      const eCol = EONS[ei][2]
      const evT = EARTH_EV.map(([g]) => T0 + TS * pOf(hrOf(g)))
      const done = m.T >= T0 + TS
      // ── 表盘 ──
      const dx = z.L
      const dy = m.h * (m.P ? 0.12 : 0.13)
      const dh = m.h * (m.P ? 0.29 : 0.74)
      const dw = m.P ? z.W : dh
      panel(c, dx, dy, dw, dh, acc, u)
      const cx = dx + dw / 2
      const cy = dy + dh / 2 + u * 0.4
      const Rd = Math.min(dw, dh) / 2 - u * (m.P ? 7 : 8)
      const lw = u * 2.6
      c.fillStyle = radial(c, cx, cy - Rd * 0.3, Rd * 0.1, Rd * 1.1, ['rgba(30,41,59,0.55)', 'rgba(2,6,23,0.8)'])
      circle(c, cx, cy, Rd - lw / 2)
      c.fill()
      // 走过的扇区
      if (H > 0.01) {
        c.beginPath()
        c.moveTo(cx, cy)
        c.arc(cx, cy, Rd - lw / 2, ang(0), ang(H))
        c.closePath()
        c.fillStyle = radial(c, cx, cy, Rd * 0.4, Rd, [rgba(eCol, 0.03), rgba(eCol, 0.2)])
        c.fill()
      }
      // 宙的色环 + 弧形标签
      const kr = m.k(0.4, 0.8, E.io2)
      EONS.forEach(([nm, g, col], i) => {
        const h0 = hrOf(g)
        const h1 = i < EONS.length - 1 ? hrOf(EONS[i + 1][1]) : 24
        const e1 = Math.min(h1, 24 * kr)
        if (e1 <= h0) return
        c.strokeStyle = rgba(col, i === ei && H > 0.01 ? 0.95 : 0.7)
        c.lineWidth = lw
        c.beginPath()
        c.arc(cx, cy, Rd, ang(h0) + 0.004, ang(e1) - 0.004)
        c.stroke()
        if (e1 >= h1) arcLabel(c, nm, cx, cy, Rd + u * 3.4, ang((h0 + h1) / 2), { size: u * 1.45, weight: 900, color: col })
      })
      // 刻度：每刻钟一格，整点长一些，每 3 小时标数字
      c.strokeStyle = 'rgba(226,232,240,0.45)'
      c.lineWidth = Math.max(1, u * 0.16)
      c.beginPath()
      for (let i = 0; i < 96; i++) {
        const a = ang(i / 4)
        const r0 = Rd - lw / 2 - u * 0.6
        const r1 = r0 - u * (i % 4 === 0 ? 1.3 : 0.5)
        c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0)
        c.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1)
      }
      c.stroke()
      // 0 点不标数字：指针起止都在那儿，顶上外圈已经写了「地球诞生 / 现在」
      for (let i = 3; i < 24; i += 3) {
        const a = ang(i)
        const rl = Rd - lw / 2 - u * 3.5
        text(c, String(i), cx + Math.cos(a) * rl, cy + Math.sin(a) * rl, {
          size: u * (i % 6 === 0 ? 1.5 : 1.25),
          weight: 800,
          fam: 'num',
          color: i % 6 === 0 ? '#E2E8F0' : 'rgba(226,232,240,0.6)'
        })
      }
      // 顶上：起点 → 现在
      const kn = m.k(T0 + TS - 0.1, 0.5)
      text(c, '地球诞生', cx, cy - Rd - u * 3.4, { size: u * 1.35, weight: 800, color: MUTED, a: 1 - kn })
      text(c, '现在', cx, cy - Rd - u * 3.4, { size: u * 1.5, weight: 900, color: '#FFFFFF', a: kn })
      // 事件刻在色环上，指针走过时亮起并泛一圈涟漪
      EARTH_EV.forEach(([g], i) => {
        const hh = hrOf(g)
        if (kr < hh / 24) return
        const a = ang(hh)
        const x = cx + Math.cos(a) * Rd
        const y = cy + Math.sin(a) * Rd
        const on = m.T >= evT[i]
        const r0 = u * (on ? 0.55 : 0.4)
        dot(c, x, y, r0, on ? '#FFFFFF' : 'rgba(15,23,42,0.9)')
        c.strokeStyle = on ? 'rgba(15,23,42,0.85)' : 'rgba(255,255,255,0.6)'
        c.lineWidth = 1
        circle(c, x, y, r0)
        c.stroke()
        const kq = m.k(evT[i], 0.7, E.out2)
        if (kq > 0 && kq < 1) {
          c.strokeStyle = rgba('#FFFFFF', 0.7 * (1 - kq))
          c.lineWidth = Math.max(1, u * 0.25)
          circle(c, x, y, u * (0.6 + 2.6 * kq))
          c.stroke()
        }
      })
      // 指针
      const hub = Rd * 0.42
      const kh = m.k(T0 - 0.3, 0.4)
      if (kh > 0) {
        const a = ang(H)
        c.save()
        c.globalAlpha *= kh
        c.lineCap = 'round'
        line(c, cx + Math.cos(a) * hub, cy + Math.sin(a) * hub, cx + Math.cos(a) * (Rd + u * 1.9), cy + Math.sin(a) * (Rd + u * 1.9), '#FFFFFF', Math.max(2, u * 0.42))
        c.lineCap = 'butt'
        glow(c, cx + Math.cos(a) * Rd, cy + Math.sin(a) * Rd, u * 3.2, eCol, 0.7)
        dot(c, cx + Math.cos(a) * Rd, cy + Math.sin(a) * Rd, u * 0.75, '#FFFFFF')
        c.restore()
      }
      // 中心读数：所在的宙 / 钟面时间 / 距今
      glass(c, cx - hub, cy - hub, hub * 2, hub * 2, hub, { tint: NAVY, a: 0.92, shadow: false })
      c.strokeStyle = rgba(eCol, 0.6)
      c.lineWidth = Math.max(1, u * 0.22)
      circle(c, cx, cy, hub)
      c.stroke()
      pill(c, EONS[ei][0], cx, cy - hub * 0.5, { size: u * 1.3, bg: rgba(eCol, 0.2), color: eCol, weight: 900, align: 'center', stroke: rgba(eCol, 0.6) })
      text(c, clockStr(H, H > 23.99 && !done), cx, cy + hub * 0.02, { size: u * (m.P ? 2.6 : 3.4), weight: 900, fam: 'num', color: '#FFFFFF', maxW: hub * 1.8 })
      const Y = ((24 - H) / 24) * 46e8
      const ago = done ? '现在' : Y >= 1e9 ? `距今 ${Math.round(Y / 1e8)} 亿年` : Y >= 1e8 ? `距今 ${(Y / 1e8).toFixed(1)} 亿年` : Y >= 1e4 ? `距今 ${Math.round(Y / 1e4)} 万年` : `距今 ${Math.max(1, Math.round(Y))} 年`
      text(c, ago, cx, cy + hub * 0.5, { size: u * 1.45, weight: 800, color: acc, maxW: hub * 1.7 })
      // 竖屏：表盘两侧放图例和结论
      if (m.P) {
        const lx = dx + u * 3
        EONS.forEach(([nm, g, col], i) => {
          const y = cy - u * 7.5 + i * u * 5
          const g1 = i < EONS.length - 1 ? EONS[i + 1][1] : 0
          fillRR(c, lx, y - u * 1.3, u * 0.6, u * 3.4, u * 0.3, col)
          text(c, nm, lx + u * 1.6, y - u * 0.2, { size: u * 1.35, weight: 900, color: col, align: 'left' })
          text(c, g1 ? `${g}–${g1 === 5.39 ? 5.4 : g1} 亿年前` : '5.4 亿年前至今', lx + u * 1.6, y + u * 1.6, { size: u * 1.1, weight: 700, fam: 'num', color: MUTED, align: 'left' })
        })
        const kc = m.k(evT[5], 0.6)
        if (kc > 0) {
          const rx = dx + dw - u * 3
          text(c, '寒武纪之前', rx, cy - u * 4.2, { size: u * 1.3, weight: 700, color: MUTED, align: 'right', a: kc })
          text(c, '88%', rx, cy, { size: u * 3.6, weight: 900, fam: 'num', color: acc, align: 'right', a: kc })
          text(c, '的时间里', rx, cy + u * 3.6, { size: u * 1.3, weight: 700, color: MUTED, align: 'right', a: kc })
          text(c, '生命大多是单细胞', rx, cy + u * 5.8, { size: u * 1.3, weight: 700, color: MUTED, align: 'right', a: kc })
        }
      }

      // ── 事件表 ──
      const kp = m.k(0.5, 0.6)
      if (kp <= 0) return
      m.alpha(ka * kp)
      const px = m.P ? z.L : dx + dw + u * 3
      const pw = m.P ? z.W : z.R - px
      const py = m.P ? dy + dh + u * 2.5 : dy
      const ph = m.P ? m.h * 0.67 - py : dh
      panel(c, px, py, pw, ph, acc, u)
      const ix = px + u * 3.5
      const iw = pw - u * 7
      text(c, m.s('text'), ix, py + u * 4.6, { size: u * (m.P ? 2.6 : 3), weight: 900, color: '#FFFFFF', align: 'left', maxW: iw })
      text(c, m.s('sub'), ix, py + u * (m.P ? 8 : 8.6), { size: u * (m.P ? 1.35 : 1.5), weight: 600, color: MUTED, align: 'left', maxW: iw })
      const rh = u * (m.P ? 3.5 : 3.6)
      const r0 = py + u * (m.P ? 12.4 : 13.8)
      const nShow = m.P ? 5 : EARTH_EV.length
      let cur = 0
      evT.forEach((t0, i) => {
        if (m.T >= t0) cur = i
      })
      // 竖屏只放最近 5 条：新的一条进来时整体往上滚一格
      const first = m.P ? Math.max(0, cur - nShow + 1) : 0
      const scroll = m.P && first > 0 ? (1 - m.k(evT[cur], 0.35)) * rh : 0
      if (m.P) clipRect(c, px, r0 - rh * 0.5, pw, rh * nShow)
      const iA = m.P ? Math.max(0, first - 1) : 0
      const iB = m.P ? Math.min(EARTH_EV.length, first + nShow) : EARTH_EV.length
      for (let i = iA; i < iB; i++) {
        const [g, nm, agoS] = EARTH_EV[i]
        const hh = hrOf(g)
        const col = EONS[eonAt(hh)][2]
        const y = r0 + (i - first) * rh + scroll
        const tStr = hh < 23 ? clockStr(hh).slice(0, 5) : clockStr(hh)
        const rv = m.k(evT[i], 0.35)
        if (rv <= 0) {
          text(c, tStr, ix, y, { size: u * 1.5, weight: 800, fam: 'num', color: 'rgba(226,232,240,0.22)', align: 'left' })
          fillRR(c, ix + u * 10, y - u * 0.45, iw * 0.32, u * 0.9, u * 0.45, 'rgba(255,255,255,0.05)')
          continue
        }
        const isCur = i === cur
        if (isCur) {
          fillRR(c, ix - u * 1.4, y - rh * 0.44, iw + u * 2.8, rh * 0.88, u * 0.8, rgba(col, 0.14 * rv))
          fillRR(c, ix - u * 1.4, y - rh * 0.44, u * 0.4, rh * 0.88, u * 0.2, rgba(col, rv))
        }
        const a0 = (isCur ? 1 : 0.72) * rv
        const sl = (1 - rv) * u * 2
        text(c, tStr, ix + sl, y, { size: u * 1.5, weight: 900, fam: 'num', color: col, align: 'left', a: a0 })
        text(c, nm, ix + u * 10 + sl, y, { size: u * (m.P ? 1.5 : 1.6), weight: isCur ? 900 : 700, color: '#FFFFFF', align: 'left', maxW: iw - u * 22, a: a0 })
        text(c, agoS, ix + iw, y, { size: u * 1.35, weight: 700, color: MUTED, align: 'right', a: a0 })
      }
      if (m.P) c.restore()
      // ── 底部：走的时候是比例尺，走完换成「放大最后 1 分钟」 ──
      const zy = py + ph - u * (m.P ? 14.2 : 17.5)
      line(c, ix, zy - u * 1.5, ix + iw, zy - u * 1.5, 'rgba(255,255,255,0.08)', 1)
      const kz = m.k(T0 + TS + 0.15, 0.6)
      if (kz < 1) {
        const SC: Array<[string, string]> = [
          ['1 小时', '1.9 亿年'],
          ['1 分钟', '320 万年'],
          ['1 秒', '5.3 万年']
        ]
        const cw = iw / 3
        SC.forEach(([k0, v0], i) => {
          const x0 = ix + i * cw
          text(c, `${k0} ≈`, x0, zy + u * 2.2, { size: u * 1.45, weight: 700, color: MUTED, align: 'left', a: 1 - kz })
          text(c, v0, x0, zy + u * 6.4, { size: u * (m.P ? 2.4 : 2.8), weight: 900, fam: 'num', color: acc, align: 'left', a: 1 - kz })
        })
      }
      if (kz > 0) {
        c.save()
        c.globalAlpha *= kz
        text(c, '放大最后 1 分钟', ix, zy + u * 1.6, { size: u * 1.5, weight: 800, color: '#FFFFFF', align: 'left' })
        text(c, '23:59:00 → 24:00:00', ix + iw, zy + u * 1.6, { size: u * 1.35, weight: 700, fam: 'num', color: MUTED, align: 'right' })
        const bY = zy + u * 5
        const kb = m.k(T0 + TS + 0.3, 0.7, E.io2)
        fillRR(c, ix, bY - u * 0.4, iw, u * 0.8, u * 0.4, 'rgba(255,255,255,0.08)')
        if (kb > 0) fillRR(c, ix, bY - u * 0.4, iw * kb, u * 0.8, u * 0.4, lin(c, ix, 0, ix + iw, 0, [rgba(acc, 0.2), rgba(acc, 0.9)]))
        c.strokeStyle = 'rgba(226,232,240,0.45)'
        c.lineWidth = 1
        c.beginPath()
        for (let s = 0; s <= 60; s += 10) {
          const x = lerp(ix, ix + iw, s / 60)
          c.moveTo(x, bY - u * 1)
          c.lineTo(x, bY + u * 1)
        }
        c.stroke()
        const M2: Array<[number, string]> = [
          [54.4, '智人出现 · 最后 6 秒'],
          [59.81, '农耕和文字 · 最后 0.2 秒']
        ]
        M2.forEach(([s, lb], i) => {
          const km = m.k(T0 + TS + 0.7 + i * 0.45, 0.45)
          if (km <= 0) return
          const x = lerp(ix, ix + iw, s / 60)
          const ly2 = bY + u * (2.9 + i * 2.6)
          line(c, x, bY + u * 0.6, x, ly2 - u * 0.9, rgba('#FFFFFF', 0.6 * km), 1)
          dot(c, x, bY, u * 0.55 * E.outBack(km), '#FFFFFF')
          text(c, lb, x, ly2, { size: u * 1.4, weight: 800, color: '#FFFFFF', align: 'right', a: km })
        })
        text(c, '一个人活 80 岁 ≈ 最后 0.0015 秒', ix, zy + u * (m.P ? 12.6 : 15.4), { size: u * (m.P ? 1.6 : 1.8), weight: 900, color: acc, align: 'left', maxW: iw, a: m.k(T0 + TS + 1.6, 0.5) })
        c.restore()
      }
    }
  }),

  motion({
    id: 'sci-funfact',
    name: '冷知识翻卡',
    cat: 'science',
    sec: 7,
    build: 4.8,
    note: '「冷知识」栏目卡：一叠卡片里最上面那张带透视飞入，正面是栏目编号、发光的主题图标、问题和「答案马上揭晓」的思考进度条；进度走满后卡片真 3D 翻面（按透视逐条投影、转到侧面时变暗、翻到一半微微抬起），背面揭晓答案——大号数字滚动出现、带光晕下划线，配一句解释和信息来源，揭晓瞬间迸出一圈火花。问题、答案、解释、来源、编号、图标都能改；默认是「一道闪电有多热」（约 2.8 万 °C，太阳表面的 5 倍左右，来源美国国家气象局）',
    params: [
      P.text('tag', '栏目', '冷知识'),
      P.text('no', '编号', '07'),
      P.text('q', '问题', '一道闪电有多热？'),
      P.text('a', '答案', '约 2.8 万 °C'),
      P.text('exp', '解释', '闪电通道里的空气会在一瞬间被加热到约 2.8 万 °C，大约是太阳表面温度的 5 倍'),
      P.text('src', '来源', '美国国家气象局（NWS）'),
      P.pick('ico', '图标', 'bolt', [
        ['bolt', '闪电'],
        ['atom', '原子'],
        ['planet', '行星'],
        ['dna', 'DNA'],
        ['flask', '化学'],
        ['brain', '大脑'],
        ['heartbeat', '心跳'],
        ['world', '地球'],
        ['microscope', '显微镜'],
        ['rocket', '火箭']
      ]),
      P.accent('#FACC15')
    ],
    draw(m) {
      const { c, u } = m
      const acc = m.col('accent', '#FACC15')
      const kIn = m.k(0, 0.75, E.out3)
      if (kIn <= 0) return
      m.alpha(clamp(kIn * 1.6))
      // 竖屏：卡片更高，卡面上的字号整体放大一档
      const v = m.P ? u * 1.22 : u
      const W = m.P ? m.w * 0.84 : m.w * 0.4
      const H = m.P ? m.h * 0.44 : m.h * 0.6
      const cx = m.w / 2
      const cy = m.h * (m.P ? 0.42 : 0.48) + (1 - kIn) * u * 6
      const tF0 = 2.8
      const tF1 = 3.5
      const kf = m.k(tF0, tF1 - tF0, E.io3)
      const th = -0.55 * (1 - kIn) + Math.PI * kf
      const back = th > Math.PI / 2
      const ang = back ? th - Math.PI : th
      const sn = Math.abs(Math.sin(ang))
      const R = v * 2.2
      const lift = 1 + 0.06 * Math.sin(kf * Math.PI)
      const tag = `${m.s('tag')} #${m.s('no')}`
      // 下面压着两张同款卡片：实色、一圈淡描边，落定时微微散开，像一摞抽认卡
      for (const [rot, ox, oy] of [
        [-0.055, -u * 0.8, u * 1.9],
        [0.032, u * 0.9, u * 1]
      ] as Array<[number, number, number]>) {
        c.save()
        c.globalAlpha *= clamp(kIn * 1.4)
        c.translate(cx + ox, cy + oy)
        c.rotate(rot * (0.3 + 0.7 * kIn))
        card(c, -W / 2, -H / 2, W, H, R, lin(c, 0, -H / 2, 0, H / 2, [shade(NAVY, 0.1), '#070C17']), {
          shadow: 'rgba(0,0,0,0.38)',
          blur: u * 3,
          oy: u * 0.8,
          stroke: rgba(acc, 0.24),
          lw: 1.2
        })
        c.restore()
      }
      // ── 先把当前这一面画到离屏层 ──
      const g = layer('sci-funfact-face', W, H)
      if (!g) return
      const base = (top: string): void => {
        fillRR(g, 0, 0, W, H, R, lin(g, 0, 0, 0, H, [top, '#0B1424']))
        const gp = v * 3
        g.fillStyle = 'rgba(255,255,255,0.05)'
        g.beginPath()
        for (let y0 = gp; y0 < H - v; y0 += gp)
          for (let x0 = gp; x0 < W - v; x0 += gp) {
            g.moveTo(x0 + v * 0.18, y0)
            g.arc(x0, y0, v * 0.18, 0, TAU)
          }
        g.fill()
        strokeRR(g, 0.75, 0.75, W - 1.5, H - 1.5, R, rgba(acc, 0.45), 1.5)
        fillRR(g, R, 0, W - R * 2, Math.max(2, v * 0.4), v * 0.2, acc)
      }
      if (!back) {
        base('#16233D')
        pill(g, tag, v * 3.5, v * 4.8, { size: v * 1.5, bg: rgba(acc, 0.16), color: acc, weight: 900, align: 'left', stroke: rgba(acc, 0.55) })
        text(g, '你知道吗？', W - v * 3.5, v * 4.8, { size: v * 1.5, weight: 800, color: MUTED, align: 'right' })
        const ir = Math.min(W, H) * 0.13
        const iy = H * 0.36
        glow(g, W / 2, iy, ir * 2.3, acc, 0.35)
        dot(g, W / 2, iy, ir, rgba(acc, 0.14))
        g.strokeStyle = rgba(acc, 0.75)
        g.lineWidth = Math.max(1.5, v * 0.3)
        circle(g, W / 2, iy, ir)
        g.stroke()
        icon(g, m.s('ico'), W / 2, iy, ir * 1.1, acc, { lw: 1.8 })
        const qb = 1 + 0.08 * Math.sin(m.t * 4)
        dot(g, W / 2 + ir * 0.75, iy - ir * 0.75, ir * 0.32 * qb, acc)
        text(g, '?', W / 2 + ir * 0.75, iy - ir * 0.73, { size: ir * 0.44 * qb, weight: 900, fam: 'num', color: '#1C1917' })
        // 问题折成两行时整体往上提半行，保持在图标和进度条中间
        const qo = { size: v * 3.2, weight: 900, maxW: W - v * 8 }
        const qn = Math.min(2, lineCount(g, m.s('q'), qo))
        para(g, m.s('q'), W / 2, H * 0.64 - ((qn - 1) * qo.size * 1.3) / 2, { ...qo, color: '#FFFFFF', align: 'center', lines: 2, lh: 1.3 })
        const kt = m.k(0.8, tF0 - 0.8, E.lin)
        text(g, kt < 1 ? '答案马上揭晓' : '揭晓！', W / 2, H - v * 7.4, { size: v * 1.4, weight: 700, color: kt < 1 ? MUTED : acc })
        fillRR(g, v * 7, H - v * 4.6, W - v * 14, v * 0.8, v * 0.4, 'rgba(255,255,255,0.1)')
        if (kt > 0) fillRR(g, v * 7, H - v * 4.6, Math.max(v * 0.8, (W - v * 14) * kt), v * 0.8, v * 0.4, acc)
      } else {
        base(mixColor('#16233D', acc, 0.14))
        // 右下角压一枚很淡的大图标当水印（按卡片圆角裁掉出界的部分）
        g.save()
        rr(g, 0, 0, W, H, R)
        g.clip()
        const wm = Math.min(W, H) * 0.5
        icon(g, m.s('ico'), W - wm * 0.36, H - wm * 0.3, wm, rgba(acc, 0.07), { lw: 2.6 })
        g.restore()
        pill(g, '答案', v * 3.5, v * 4.8, { size: v * 1.5, bg: acc, color: '#1C1917', weight: 900, align: 'left' })
        text(g, tag, W - v * 3.5, v * 4.8, { size: v * 1.4, weight: 800, color: MUTED, align: 'right' })
        // 问题 / 答案 / 解释三块作为一组，在顶栏和来源栏之间垂直居中
        const ka2 = m.k(tF1 - 0.1, 1.2, E.out3)
        const ke = m.k(tF1 + 0.1, 0.6, E.out2)
        const bs = Math.min(W * 0.14, H * 0.17)
        const qs = v * 1.7
        const eo0 = { size: v * 1.9, weight: 700, maxW: W - v * 10 }
        const eo = { ...eo0, maxW: balanceW(g, m.s('exp'), eo0) }
        const en = Math.min(3, lineCount(g, m.s('exp'), eo))
        const gap1 = v * 2.4
        const gap2 = v * 4.6
        const blockH = qs + gap1 + bs + gap2 + en * eo.size * 1.5
        const qy = v * 8 + Math.max(0, (H - v * 16 - blockH) / 2) + qs / 2
        const ay = qy + qs / 2 + gap1 + bs / 2
        text(g, m.s('q'), W / 2, qy, { size: qs, weight: 800, color: MUTED, maxW: W - v * 8 })
        text(g, countUp(m.s('a'), ka2), W / 2, ay, { size: bs, weight: 900, fam: 'num', color: acc, maxW: W - v * 8, shadow: rgba(acc, 0.55), blur: v * 2.2 })
        fillRR(g, W / 2 - W * 0.2 * ka2, ay + bs * 0.6, W * 0.4 * ka2, v * 0.5, v * 0.25, rgba(acc, 0.85))
        g.globalAlpha = ke
        para(g, m.s('exp'), W / 2, ay + bs / 2 + gap2 + eo.size * 0.75, { ...eo, color: '#FFFFFF', align: 'center', lines: 3, lh: 1.5 })
        line(g, v * 4, H - v * 8, W - v * 4, H - v * 8, 'rgba(255,255,255,0.08)', 1)
        const src = `来源：${m.s('src')}`
        const sw = measure(g, src, { size: v * 1.35, weight: 700 })
        icon(g, 'circle-check', W / 2 - sw / 2 - v * 1.3, H - v * 4.4, v * 1.8, rgba(acc, 0.9), { lw: 2 })
        text(g, src, W / 2 + v * 0.9, H - v * 4.4, { size: v * 1.35, weight: 700, color: MUTED, maxW: W - v * 12 })
        g.globalAlpha = 1
      }
      // 转到侧面时远的一边变暗：在离屏层里用 source-atop，只压在卡面上，不会溢出圆角
      if (sn > 0.01) {
        g.globalCompositeOperation = 'source-atop'
        g.fillStyle = lin(g, 0, 0, W, 0, ang > 0 ? ['rgba(2,6,23,0)', rgba('#020617', 0.55 * sn)] : [rgba('#020617', 0.55 * sn), 'rgba(2,6,23,0)'])
        g.fillRect(0, 0, W, H)
        g.globalCompositeOperation = 'source-over'
      }
      // ── 透视投影：按竖条一条条画回主画布 ──
      const D = W * 2.4
      const proj = (x: number): [number, number] => {
        const zz = x * Math.sin(ang)
        const f = D / (D + zz)
        return [cx + x * Math.cos(ang) * f * lift, f * lift]
      }
      const [xl, fl] = proj(-W / 2)
      const [xr, fr] = proj(W / 2)
      // 卡片自己的投影：往里缩一圈的透视四边形带模糊阴影，本体被卡面盖住，只露出外圈的影子
      const ins = R * 0.7
      const [xli, fli] = proj(-W / 2 + ins)
      const [xri, fri] = proj(W / 2 - ins)
      shadow(c, 'rgba(0,0,0,0.5)', u * 4 * (1 + 0.6 * sn), u * 1.6)
      c.beginPath()
      c.moveTo(xli, cy - (fli * H) / 2 + ins)
      c.lineTo(xri, cy - (fri * H) / 2 + ins)
      c.lineTo(xri, cy + (fri * H) / 2 - ins)
      c.lineTo(xli, cy + (fli * H) / 2 - ins)
      c.closePath()
      c.fillStyle = NAVY
      c.fill()
      noShadow(c)
      const N = 48
      for (let i = 0; i < N; i++) {
        const [sx0, f0] = proj(-W / 2 + (i / N) * W)
        const [sx1, f1] = proj(-W / 2 + ((i + 1) / N) * W)
        const dws = Math.abs(sx1 - sx0)
        if (dws < 0.05) continue
        const fh = ((f0 + f1) / 2) * H
        c.drawImage(g.canvas, (i / N) * W, 0, W / N, H, Math.min(sx0, sx1), cy - fh / 2, dws + 0.6, fh)
      }
      // 近的一边一道高光
      if (sn > 0.01) {
        const ne = ang > 0 ? xl : xr
        const nf = ang > 0 ? fl : fr
        line(c, ne, cy - (nf * H) / 2 + R, ne, cy + (nf * H) / 2 - R, rgba('#FFFFFF', 0.5 * sn), Math.max(1, u * 0.2))
      }
      if (Math.abs(Math.cos(ang)) < 0.06) line(c, cx, cy - (H / 2) * lift, cx, cy + (H / 2) * lift, rgba(acc, 0.8), Math.max(2, u * 0.35))
      // 揭晓那一下迸出一圈火花
      const kb = m.k(tF1 - 0.05, 0.9, E.out2)
      if (kb > 0 && kb < 1) {
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * TAU + hash(i, 3) * 0.4
          const d = (W * 0.36 + hash(i, 4) * W * 0.18) * kb
          sparkle(c, cx + Math.cos(a) * d, cy + Math.sin(a) * d * (H / W), u * (0.8 + hash(i, 5) * 0.9) * (1 - kb * 0.5), i % 3 ? acc : '#FFFFFF', 1 - kb, a)
        }
      }
    }
  })
]

export const SCIENCE: MotionAssetDef[] = [...SCIENCE_A, ...SCIENCE_B, ...SCIENCE_C, ...SCIENCE_D]
