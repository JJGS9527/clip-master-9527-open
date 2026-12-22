/**
 * 风格18「3D 科技金融卡」· 金融卡共用的小件（FEAT-007 新建；FEAT-009 可以并进 fxEb7TfKit.ts）：
 * 金额写法参数（照填写 / 中文万亿亿 / 英文 B T / 完整数字、美元 / 人民币、小数位）、涨跌色、底板、数字牌、金币、扇形 / 环段挤出体、多边形挤出体、印章、箭头。
 */
import { E, clamp, mixColor, rgba } from './motionLib/kit'
import { R, Sel } from './fxWgKit'
import type { MotionParamDef } from './motionParams'
import { chain, fmtNum, headText, mRz, mS, mT, numOf, slab, txt, type BoxStyle, type FaceStyle, type Mat, type Paint, type Scene, type Tx, type V3 } from './fxEb7TfKit'

// ── 金额写法 ─────────────────────────────────────────────────────────

/** 金额写法四个参数（只给默认内容里有「…美元 / 元」金额的卡挂） */
export function moneyParams(): MotionParamDef[] {
  const notAs = [{ key: 'money', not: ['as'] }]
  return [
    Sel('money', '金额写法', 'text', 'as', [
      ['as', '照填写的'],
      ['cn', '中文（万亿 / 亿）'],
      ['en', '英文（$1.2T / $580B）'],
      ['full', '完整数字（千分位）']
    ]),
    { ...Sel('cur', '币种', 'text', 'usd', [['usd', '美元'], ['cny', '人民币（按汇率换算）']]), when: notAs },
    { ...R('cnyRate', '汇率（1 美元换多少人民币）', 'text', 6, 8, 0.01, 7.1, '元'), when: [...notAs, { key: 'cur', is: ['cny'] }] },
    decParam()
  ]
}
/** 只有小数位（数字不是金额的卡：百分比、天数、家数） */
export function decParam(): MotionParamDef {
  return Sel('dec', '小数位', 'text', 'auto', [['auto', '照填写的'], ['0', '0 位'], ['1', '1 位'], ['2', '2 位']])
}

const MULT: Record<string, number> = { 万亿: 1e12, 千亿: 1e11, 百亿: 1e10, 十亿: 1e9, 亿: 1e8, 千万: 1e7, 百万: 1e6, 万: 1e4, 千: 1e3 }
const UNIT_RE = /^\s*(万亿|千亿|百亿|十亿|亿|千万|百万|万|千)?\s*(美元|人民币|元)/
const NUM_RE = /[-+−]?\d[\d,]*(?:\.\d+)?/

const decOfRaw = (raw: string): number => {
  const m = String(raw).match(/\.(\d+)/)
  return m ? m[1].length : 0
}
const strip0 = (s: string): string => (s.includes('.') ? s.replace(/\.?0+$/, '') : s)

/** 一个数按「小数位」参数写出来（auto = 照 raw 的位数），带千分位时保留千分位 */
function decFmt(x: Tx, v: number, raw: string): string {
  const d = x.s('dec', 'auto')
  const dec = d === 'auto' ? decOfRaw(raw) : clamp(Number(d) || 0, 0, 3)
  return String(raw).includes(',') ? fmtNum(v, dec) : v.toFixed(dec)
}

export type Amt = { num: string; unit: string; text: string }

/**
 * 数值 v（按 unit 的口径，比如「亿美元」）写成要显示的样子。k = 滚动进度（0..1，量级按最终值定，滚动中不跳单位）。
 * raw = 原来写的数（决定「照填写的」小数位和千分位）。
 */
export function fmtAmt(x: Tx, v: number, unit: string, k = 1, raw?: string, ref?: number): Amt {
  const r = raw ?? String(v)
  const mode = x.s('money', 'as')
  const um = String(unit ?? '').match(UNIT_RE)
  const cur = v * clamp(k, 0, 1)
  if (mode === 'as' || !um) {
    const num = decFmt(x, cur, r)
    const u = String(unit ?? '')
    return { num, unit: u, text: u ? `${num} ${u}`.replace(/ (?=[%％])/, '') : num }
  }
  const src = um[2] === '美元' ? 'usd' : 'cny'
  const tgt = x.s('cur', 'usd') === 'cny' ? 'cny' : 'usd'
  const rate = clamp(x.n('cnyRate', 7.1), 1, 20)
  const conv = src === tgt ? 1 : src === 'usd' ? rate : 1 / rate
  const rest = String(unit).slice((um.index ?? 0) + um[0].length)
  const A = v * (MULT[um[1] ?? ''] ?? 1) * conv
  const a = cur * (MULT[um[1] ?? ''] ?? 1) * conv
  // 量级按 ref（一组数里最大的那个）定，同一张卡上的数用同一个量级
  const AR = Math.abs((ref ?? v) * (MULT[um[1] ?? ''] ?? 1) * conv)
  const d = x.s('dec', 'auto')
  const decFor = (n: number): number => (d === 'auto' ? (Math.abs(n) < 10 ? 2 : Math.abs(n) < 100 ? 1 : 0) : clamp(Number(d) || 0, 0, 3))
  const put = (n: number, dec: number): string => (d === 'auto' ? strip0(n.toFixed(dec)) : n.toFixed(dec))
  const curWord = tgt === 'usd' ? '美元' : '元'
  const sym = tgt === 'usd' ? '$' : '¥'
  if (mode === 'cn') {
    const sc = AR >= 1e12 ? [1e12, '万亿'] : AR >= 1e8 ? [1e8, '亿'] : AR >= 1e4 ? [1e4, '万'] : [1, '']
    const n = A / (sc[0] as number)
    const num = put(a / (sc[0] as number), decFor(n))
    const u = `${sc[1]}${curWord}${rest}`
    return { num, unit: u, text: `${num} ${u}` }
  }
  if (mode === 'en') {
    const sc = AR >= 1e12 ? [1e12, 'T'] : AR >= 1e9 ? [1e9, 'B'] : AR >= 1e6 ? [1e6, 'M'] : AR >= 1e3 ? [1e3, 'K'] : [1, '']
    const n = A / (sc[0] as number)
    const num = `${sym}${put(a / (sc[0] as number), decFor(n))}${sc[1]}`
    const u = rest.trim()
    return { num, unit: u, text: u ? `${num} ${u}` : num }
  }
  const num = `${sym}${fmtNum(a, d === 'auto' ? 0 : clamp(Number(d) || 0, 0, 3))}`
  const u = rest.trim()
  return { num, unit: u, text: u ? `${num} ${u}` : num }
}

/** 卡片标题栏「单位：…」：照填写时原样；换了金额写法时按 ref（最大的那个数）定的量级写 */
export function unitHead(x: Tx, unit: string, ref: number): string {
  const mode = x.s('money', 'as')
  if (mode === 'as' || !String(unit ?? '').match(UNIT_RE)) return `单位：${unit}`
  const a = fmtAmt(x, ref, unit, 1, undefined, ref)
  const cw = x.s('cur', 'usd') === 'cny' ? '人民币' : '美元'
  return `单位：${mode === 'cn' ? a.unit : cw + (a.unit ? ' ' + a.unit : '')}`
}

/** 一段字里的第一个数（和它后面的金额单位）按金额写法重写，k = 滚动进度。「约 100 亿美元」「+103%」「1158 亿美元」都认 */
export function fmtText(x: Tx, raw: string, k = 1): string {
  const s = String(raw ?? '')
  const m = s.match(NUM_RE)
  if (!m || m.index === undefined) return s
  const pre = s.slice(0, m.index)
  const after = s.slice(m.index + m[0].length)
  const v = Number(m[0].replace(/,/g, '').replace('−', '-'))
  const sign = /^\+/.test(m[0]) ? '+' : ''
  const um = after.match(UNIT_RE)
  if (um) {
    const unitStr = after.slice(0, (um.index ?? 0) + um[0].length).trim()
    const tail = after.slice((um.index ?? 0) + um[0].length)
    const a = fmtAmt(x, Math.abs(v), unitStr, k, m[0].replace(/^[-+−]/, ''))
    const spaced = /^\s/.test(after) || x.s('money', 'as') !== 'as'
    return `${pre}${v < 0 ? '-' : sign}${a.num}${a.unit ? (spaced ? ' ' : '') + a.unit : ''}${tail}`
  }
  const body = decFmt(x, Math.abs(v) * clamp(k, 0, 1), m[0].replace(/^[-+−]/, ''))
  return `${pre}${v < 0 ? '-' : sign}${body}${after}`
}

/** 数（可带正负号）是不是跌 */
export const isDown = (s: string | number): boolean => (typeof s === 'number' ? s < 0 : /^\s*[约]?\s*[-−]/.test(String(s)))
/** 涨跌色（按 updown 参数） */
export const udCol = (x: Tx, down: boolean): string => (down ? x.pal.down : x.pal.up)
/** 涨跌色上写白字够对比度：压深一点 */
export const udPlate = (x: Tx, down: boolean): string => mixColor(udCol(x, down), '#000000', 0.28)

// ── 底板、牌子、地台 ─────────────────────────────────────────────────

/** 整张厚板 + 左上标题（副标题 / 单位 / logo）；返回标题区下沿（局部 y）。extra 在标题之后往卡面上画 */
export function board(x: Tx, title: string, o: { sub?: string; unit?: string; logo?: boolean; size?: number; extra?: Paint; m?: Mat; w?: number; h?: number } = {}): number {
  const w = o.w ?? x.fw
  const h = o.h ?? x.fh
  const size = o.size ?? Math.min(h * 0.105, w * 0.062)
  const pad = Math.min(w, h) * 0.07
  slab(x, o.m ?? x.root, w, h, (g, tw, th) => {
    o.extra?.(g, tw, th)
    headText(x, g, tw, th, title, { sub: o.sub, unit: o.unit, logo: o.logo, size })
  })
  let y = pad + size * 1.42
  if (o.sub) y += size * 0.8
  return -h / 2 + y
}

/** 牌子底色（深色卡面用深蓝、浅色用白） */
export const plateBg = (x: Tx): string => (x.pal.dark ? '#0F1A2E' : '#FFFFFF')

/** 立体牌子：正面贴图（先铺 col，再 paint） */
export function plate(x: Tx, m: Mat, cx: number, cy: number, cz: number, w: number, h: number, d: number, col: string, paint: Paint, o: { layer?: number; glow?: string; glowA?: number; edge?: string; noFit?: boolean; alpha?: number; blur?: number; sub?: number } = {}): void {
  const st: BoxStyle = {
    fill: mixColor(col, '#000000', 0.3),
    front: {
      texBg: col,
      tex: (g, tw, th) => {
        g.fillStyle = col
        g.fillRect(0, 0, tw, th)
        if (o.edge) {
          g.strokeStyle = o.edge
          g.lineWidth = Math.max(1, th * 0.045)
          g.strokeRect(th * 0.04, th * 0.04, tw - th * 0.08, th - th * 0.08)
        }
        paint(g, tw, th)
      },
      glow: o.glow,
      glowA: o.glowA,
      glowBlur: 18 * x.U
    },
    layer: o.layer ?? 3,
    noFit: o.noFit,
    alpha: o.alpha,
    blur: o.blur
  }
  x.sc.box(m, cx, cy, cz, w, h, d, st, { sub: o.sub })
}

/** 一行字的立体牌子（字居中，按牌子高定字号） */
export function textPlate(x: Tx, m: Mat, cx: number, cy: number, cz: number, w: number, h: number, s: string, o: { col?: string; ink?: string; size?: number; weight?: number; fam?: 'sans' | 'num'; layer?: number; glow?: string; glowA?: number; edge?: string; noFit?: boolean; alpha?: number } = {}): void {
  const col = o.col ?? plateBg(x)
  plate(x, m, cx, cy, cz, w, h, Math.max(2, h * 0.16), col, (g, tw, th) => {
    txt(g, s, tw / 2, th / 2, { size: o.size ?? th * 0.56, weight: o.weight ?? 800, fam: o.fam ?? 'num', color: o.ink ?? x.pal.ink, align: 'center', maxW: tw * 0.92, bg: col })
  }, o)
}

/** 透视地台（顶面带网格），顶面在 y，往里深 d */
export function floor(x: Tx, m: Mat, y: number, w: number, d: number, o: { layer?: number; z?: number } = {}): void {
  const { pal } = x
  x.sc.box(m, 0, y + x.fh * 0.015, (o.z ?? 0) - d / 2, w, x.fh * 0.03, d, {
    fill: pal.dark ? '#142036' : '#C9D0DB',
    top: {
      fill: pal.dark ? '#18273F' : '#E7EBF1',
      tex: (g, tw, th) => {
        g.fillStyle = pal.dark ? '#16243C' : '#E9EDF3'
        g.fillRect(0, 0, tw, th)
        g.strokeStyle = rgba(pal.acc, pal.dark ? 0.28 : 0.4)
        g.lineWidth = Math.max(1, tw * 0.002)
        g.beginPath()
        for (let i = 1; i < 12; i += 1) {
          g.moveTo((tw * i) / 12, 0)
          g.lineTo((tw * i) / 12, th)
        }
        for (let j = 1; j < 5; j += 1) {
          g.moveTo(0, (th * j) / 5)
          g.lineTo(tw, (th * j) / 5)
        }
        g.stroke()
      }
    },
    layer: o.layer ?? 1
  })
}

/** 第 i 个系列的颜色（主色、辅色，再往后混出来） */
export function seriesCol(x: Tx, i: number): string {
  const { pal } = x
  const base = [pal.acc, pal.acc2, mixColor(pal.acc, pal.acc2, 0.5), mixColor(pal.acc, '#FFFFFF', 0.45), mixColor(pal.acc2, '#FFFFFF', 0.45), mixColor(pal.acc, '#000000', 0.35), mixColor(pal.acc2, '#000000', 0.35), '#8EA0BC']
  return base[i % base.length]
}

// ── 立体件 ───────────────────────────────────────────────────────────

/** 金币（竖轴薄圆柱），中心 (cx, cy, cz) */
export function coin(x: Tx, m: Mat, cx: number, cy: number, cz: number, r: number, th: number, o: { col?: string; layer?: number; noFit?: boolean; glow?: number; alpha?: number } = {}): void {
  const col = o.col ?? '#E8B53A'
  x.sc.cyl(m, cx, cy, cz, r, th, {
    fill: mixColor(col, '#000000', 0.22),
    edge: rgba('#FFF3C4', 0.35),
    edgeW: 0.6,
    top: { fill: mixColor(col, '#FFFFFF', 0.25), glow: o.glow ? '#FFE9A0' : undefined, glowA: o.glow, glowBlur: 14 * x.U },
    layer: o.layer ?? 2,
    noFit: o.noFit,
    alpha: o.alpha
  }, { axis: 'y', n: 16 })
}

/**
 * 扇形 / 环段挤出体：盘面在局部 xy 平面（a 从正上方顺时针，弧度），r0 = 内半径（0 = 扇形），
 * 从 z0（朝镜头那面）挤到 z1（z0 < z1）。
 */
export function sector(sc: Scene, m: Mat, a0: number, a1: number, r0: number, r1: number, z0: number, z1: number, st: FaceStyle & { front?: FaceStyle; side?: FaceStyle }, o: { sub?: number } = {}): void {
  if (a1 - a0 < 1e-4 || r1 <= r0 + 0.5 || z1 - z0 < 0.01) return
  const n = Math.max(2, Math.ceil((a1 - a0) / (Math.PI / 30)))
  const P = (a: number, r: number, z: number): V3 => [r * Math.sin(a), -r * Math.cos(a), z]
  const am = (a0 + a1) / 2
  const dp = P(am, (r0 + r1) / 2, (z0 + z1) / 2)
  const dd = m[8] * dp[0] + m[9] * dp[1] + m[10] * dp[2] + m[11]
  const base: FaceStyle = { ...st }
  delete (base as { front?: FaceStyle }).front
  delete (base as { side?: FaceStyle }).side
  const sideSt: FaceStyle = { cull: true, ...base, ...(st.side ?? {}), tex: undefined }
  const sub = o.sub ?? 0
  const angs: number[] = []
  for (let i = 0; i <= n; i += 1) angs.push(a0 + ((a1 - a0) * i) / n)
  for (let i = 0; i < n; i += 1) {
    const a = angs[i]
    const b = angs[i + 1]
    const mid = (a + b) / 2
    sc.face(m, [P(a, r1, z0), P(b, r1, z0), P(b, r1, z1), P(a, r1, z1)], [Math.sin(mid), -Math.cos(mid), 0], sideSt, { depth: dd, sub: sub + 0.1 + i * 1e-4 })
    if (r0 > 0.5) sc.face(m, [P(b, r0, z0), P(a, r0, z0), P(a, r0, z1), P(b, r0, z1)], [-Math.sin(mid), Math.cos(mid), 0], sideSt, { depth: dd, sub: sub + i * 1e-4 })
  }
  // 两头的截面
  sc.face(m, [P(a0, r0, z0), P(a0, r1, z0), P(a0, r1, z1), P(a0, r0, z1)], [-Math.cos(a0), -Math.sin(a0), 0], sideSt, { depth: dd, sub: sub + 0.2 })
  sc.face(m, [P(a1, r1, z0), P(a1, r0, z0), P(a1, r0, z1), P(a1, r1, z1)], [Math.cos(a1), Math.sin(a1), 0], sideSt, { depth: dd, sub: sub + 0.2 })
  const front: V3[] = angs.map((a) => P(a, r1, z0))
  if (r0 > 0.5) for (let i = n; i >= 0; i -= 1) front.push(P(angs[i], r0, z0))
  else front.push([0, 0, z0])
  sc.face(m, front, [0, 0, -1], { cull: true, ...base, ...(st.front ?? {}), tex: undefined }, { depth: dd, sub: sub + 0.3 })
}

/** 多边形挤出体（局部 xy 平面，点按屏幕顺时针排），从 z0 挤到 z1 */
export function prism(sc: Scene, m: Mat, poly: Array<[number, number]>, z0: number, z1: number, st: FaceStyle & { front?: FaceStyle; side?: FaceStyle }, o: { sub?: number } = {}): void {
  if (poly.length < 3) return
  let cx = 0
  let cy = 0
  for (const p of poly) {
    cx += p[0] / poly.length
    cy += p[1] / poly.length
  }
  const c: V3 = [cx, cy, (z0 + z1) / 2]
  const dd = m[8] * c[0] + m[9] * c[1] + m[10] * c[2] + m[11]
  const base: FaceStyle = { ...st }
  delete (base as { front?: FaceStyle }).front
  delete (base as { side?: FaceStyle }).side
  const sub = o.sub ?? 0
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const ex = b[0] - a[0]
    const ey = b[1] - a[1]
    const l = Math.hypot(ex, ey) || 1
    sc.face(m, [[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]], [ey / l, -ex / l, 0], { cull: true, ...base, ...(st.side ?? {}), tex: undefined }, { depth: dd, sub: sub + 0.1 })
  }
  sc.face(m, poly.map(([a, b]) => [a, b, z0] as V3), [0, 0, -1], { cull: true, ...base, ...(st.front ?? {}) }, { depth: dd, sub: sub + 0.3 })
}

/** 在贴图上画实心三角箭头（up = 朝上） */
export function triArrow(g: CanvasRenderingContext2D, cx: number, cy: number, s: number, up: boolean, col: string): void {
  g.save()
  g.fillStyle = col
  g.beginPath()
  if (up) {
    g.moveTo(cx, cy - s * 0.5)
    g.lineTo(cx + s * 0.5, cy + s * 0.4)
    g.lineTo(cx - s * 0.5, cy + s * 0.4)
  } else {
    g.moveTo(cx, cy + s * 0.5)
    g.lineTo(cx + s * 0.5, cy - s * 0.4)
    g.lineTo(cx - s * 0.5, cy - s * 0.4)
  }
  g.closePath()
  g.fill()
  g.restore()
}

/**
 * 印章：从镜头这边砸到 z = cz 的平面上（t0 开始、sec 秒落下），落下后抬走，留下印文。
 * shake = 落下那一下整张卡震多少（0..1）。返回印文出现的进度（0..1）。
 */
export function stamp(x: Tx, m: Mat, cx: number, cy: number, cz: number, r: number, text: string, ink: string, t0: number, sec: number, shake: number, o: { layer?: number; rot?: number } = {}): number {
  const { sc } = x
  const kD = x.k(t0, sec, E.in3)
  if (kD <= 0.001) return 0
  const kL = x.k(t0 + sec + 0.12, 0.4, E.io2)
  const lay = o.layer ?? 5
  const rot = o.rot ?? -12
  if (kD >= 1) {
    // 印文
    const dt = x.T - (t0 + sec)
    if (shake > 0 && dt < 0.35) {
      const a = shake * 9 * x.U * Math.exp(-dt * 10) * Math.sin(dt * 70)
      sc.post = { ...sc.post, x: sc.post.x + a, y: sc.post.y - a * 0.5 }
    }
    const mP: Mat = chain(m, mT(cx, cy, cz - 0.5), rotZ(rot))
    sc.quad(mP, -r, -r * 0.62, 0, r * 2, r * 1.24, {
      layer: lay,
      flat: true,
      cull: false,
      tex: (g, w, h) => {
        g.save()
        g.strokeStyle = ink
        g.lineWidth = Math.max(2, h * 0.07)
        const rr = h * 0.1
        g.beginPath()
        g.roundRect(h * 0.06, h * 0.06, w - h * 0.12, h - h * 0.12, rr)
        g.stroke()
        g.lineWidth = Math.max(1, h * 0.025)
        g.beginPath()
        g.roundRect(h * 0.14, h * 0.14, w - h * 0.28, h - h * 0.28, rr * 0.6)
        g.stroke()
        g.restore()
        txt(g, text, w / 2, h / 2, { size: h * 0.36, weight: 900, color: ink, align: 'center', maxW: w * 0.76, bg: x.pal.solid })
      }
    })
  }
  if (kL < 0.999) {
    // 章身：圆柱（轴朝镜头），落下前在镜头这边，落下后抬走变淡
    const lift = kD < 1 ? (1 - kD) * r * 3 : kL * r * 2.5
    const mB: Mat = chain(m, mT(cx, cy, cz - lift - r * 0.55), rotZ(rot), mS(kD < 1 ? 1 + (1 - kD) * 0.25 : 1))
    sc.cyl(mB, 0, 0, 0, r * 0.62, r * 1.1, {
      fill: mixColor(ink, '#000000', 0.35),
      front: { fill: mixColor(ink, '#FFFFFF', 0.08) },
      back: { fill: ink },
      layer: lay + 1,
      alpha: 1 - kL
    }, { axis: 'z', n: 20 })
    sc.cyl(mB, 0, 0, r * 0.9, r * 0.28, r * 0.9, { fill: '#5A3A22', front: { fill: '#7A5232' }, layer: lay + 1, alpha: 1 - kL }, { axis: 'z', n: 14 })
  }
  return kD >= 1 ? 1 : 0
}

const rotZ = (deg: number): Mat => mRz(deg)

/** 「名字,数值」列表（数值解析不了的跳过） */
export function pairs(x: Tx, key: string, max = 8): Array<{ name: string; raw: string; v: number; extra: string; i: number }> {
  return x
    .list(key, '')
    .slice(0, max)
    .map((f, i) => ({ name: f[0] ?? '', raw: f[f.length - 1] ?? '', v: numOf(f[f.length - 1], NaN), extra: f.length > 2 ? f[1] : '', i }))
    .filter((it) => Number.isFinite(it.v))
}

/** 分开写的 logo 列表（「,」或「|」分隔）→ id 数组 */
export function logoList(x: Tx, key: string, def = ''): string[] {
  return x
    .s(key, def)
    .split(/[,，|]/)
    .map((s) => s.trim())
    .filter(Boolean)
}
