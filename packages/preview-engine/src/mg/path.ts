/**
 * 路径核心（path.ts）：SVG 解析 → 规范化 M/L/C/Z、弧长测量、截取、修剪（trim）、多笔画描绘排程、
 * 形状变形（morph）、样条、沿路径运动 / 文字沿路径排布、路径修改器。
 *
 * 为什么：描边生长、形变、沿路径飞行、文字绕圈都需要同一个「可测量、可切分」的路径模型；
 * Canvas 的 Path2D 既不能量长度也不能切，所以这里自己维护「直线 + 三次贝塞尔」的规范形式。
 *
 * 关键决定（见 tmp-audit/animlib/99b-geometry.md §1–14）：
 * - 规范形式只有 L 与 C：Q/T 升阶为 C，A 按 W3C F.6.5 转成 ≤90° 的三次段，H/V → L；
 *   Z = 显式闭合 L（终点≠起点时）+ closed 标记（未修剪的闭合轮廓用 closePath，拐角衔接正确、没有端帽）。
 * - 解析容错：参数不全的命令组丢弃并记警告（Konva 做法），绝不抛错 —— 一条坏路径不能让整帧崩。
 * - 弧长：20 点 Gauss–Legendre 求段长 + 每段按 ~4px 取样的弧长表（LUT，末项缩放到 GL 精确长度）。
 * - trim：e − s ≥ 1 − 1e-6 才视为未修剪（Lottie 用 0.99 会在 99% 处跳变）；offset 用浮点取模；
 *   开放路径默认夹紧、闭合路径默认绕回（wrap:true 可强制开放路径绕回）。
 * - morph：结构相同 → 控制点直接插值；否则按弧长重采样（保留原顶点）+ 统一绕向 + 以质心为参照的循环对齐。
 * - 圆角修改器是真正的圆角（fillet）：切点距离 r/tan(θ/2)，句柄 4/3·tan(φ/4)·r。
 * - 一切结果都是输入的纯函数；缓存只按字符串 / 对象身份（限长 Map / WeakMap），从不按时间。
 *   解析与缓存返回的 PathData 视为只读，调用方不要原地修改。
 *
 * 坐标：像素，y 向下；「顺时针」= 屏幕上顺时针（有向面积为正）。法线 = (−ty, tx)：
 * 向右行进时法线朝下（行进方向的右手侧），baselineShift / offset 为正即移到右手侧。
 *
 * 来源：Konva（解析器、GL 弧长、TextPath）、Remotion（a2c、reduceInstructions、warpPath）、
 * Motion Canvas（trim 端点内缩、圆角折线）、Lottie（trim 规则、pucker/bloat、zig-zag）、
 * zrender（morph 对齐）、three.js（向心 Catmull-Rom）、Graphite（自然样条、面积公式、重采样）、vivus（多笔画排程）。
 */
import type { Pt, Box, Seg, SubPath, PathData, PathSample, PathSampler } from './types'
import { easeFn, type EaseSpec } from './ease'
import { simplex2, simplex3 } from './noise'
import { seedOf, mixSeed } from './random'

// ───────────────────────────── 基础小工具 ─────────────────────────────

type CSeg = Extract<Seg, { k: 'C' }>
type LSeg = Extract<Seg, { k: 'L' }>

const EPS = 1e-9
const TAU = Math.PI * 2
const HALF_PI = Math.PI / 2
/** 圆弧常数（最小径向误差版），全库统一 */
export const KAPPA = 0.5519150245

const P = (x: number, y: number): Pt => ({ x, y })
const lerpPt = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
const dist = (a: Pt, b: Pt): number => Math.hypot(b.x - a.x, b.y - a.y)
const near = (a: Pt, b: Pt, e = EPS): boolean => Math.abs(a.x - b.x) < e && Math.abs(a.y - b.y) < e
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v)
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)
const fmod = (a: number, n: number): number => ((a % n) + n) % n
const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const linear = (x: number): number => x

export const lineSeg = (p0: Pt, p1: Pt): LSeg => ({ k: 'L', p0, p1 })
export const cubicSeg = (p0: Pt, c1: Pt, c2: Pt, p1: Pt): CSeg => ({ k: 'C', p0, c1, c2, p1 })

/** 直线升阶为三次段：句柄在 1/3、2/3 处（弧长参数均匀） */
export function toCubic(g: Seg): CSeg {
  if (g.k === 'C') return g
  return cubicSeg(g.p0, lerpPt(g.p0, g.p1, 1 / 3), lerpPt(g.p0, g.p1, 2 / 3), g.p1)
}

/** 段上 t 处的点（de Casteljau 等价的伯恩斯坦形式） */
export function segPoint(g: Seg, t: number): Pt {
  if (g.k === 'L') return lerpPt(g.p0, g.p1, t)
  const mt = 1 - t
  const a = mt * mt * mt
  const b = 3 * mt * mt * t
  const c = 3 * mt * t * t
  const d = t * t * t
  return P(a * g.p0.x + b * g.c1.x + c * g.c2.x + d * g.p1.x, a * g.p0.y + b * g.c1.y + c * g.c2.y + d * g.p1.y)
}

/** 一阶导 B′(t) */
function segDeriv(g: Seg, t: number): Pt {
  if (g.k === 'L') return P(g.p1.x - g.p0.x, g.p1.y - g.p0.y)
  const mt = 1 - t
  const a = 3 * mt * mt
  const b = 6 * mt * t
  const c = 3 * t * t
  return P(
    a * (g.c1.x - g.p0.x) + b * (g.c2.x - g.c1.x) + c * (g.p1.x - g.c2.x),
    a * (g.c1.y - g.p0.y) + b * (g.c2.y - g.c1.y) + c * (g.p1.y - g.c2.y)
  )
}

/** 二阶导 B″(t) */
function segDeriv2(g: Seg, t: number): Pt {
  if (g.k === 'L') return P(0, 0)
  const mt = 1 - t
  return P(
    6 * (mt * (g.c2.x - 2 * g.c1.x + g.p0.x) + t * (g.p1.x - 2 * g.c2.x + g.c1.x)),
    6 * (mt * (g.c2.y - 2 * g.c1.y + g.p0.y) + t * (g.p1.y - 2 * g.c2.y + g.c1.y))
  )
}

/** 单位切线；导数退化（句柄与端点重合）时按 c2−p0 / p1−p0 兜底，方向符号始终与行进一致 */
export function segTangent(g: Seg, t: number): Pt {
  let d = segDeriv(g, t)
  let l = Math.hypot(d.x, d.y)
  if (l < 1e-12 && g.k === 'C') {
    d = t < 0.5 ? P(g.c2.x - g.p0.x, g.c2.y - g.p0.y) : P(g.p1.x - g.c1.x, g.p1.y - g.c1.y)
    l = Math.hypot(d.x, d.y)
  }
  if (l < 1e-12) {
    d = P(g.p1.x - g.p0.x, g.p1.y - g.p0.y)
    l = Math.hypot(d.x, d.y)
  }
  return l < 1e-12 ? P(1, 0) : P(d.x / l, d.y / l)
}

/** de Casteljau 在 t 处一分为二 */
export function splitSeg(g: Seg, t: number): [Seg, Seg] {
  if (g.k === 'L') {
    const m = lerpPt(g.p0, g.p1, t)
    return [lineSeg(g.p0, m), lineSeg(m, g.p1)]
  }
  const p01 = lerpPt(g.p0, g.c1, t)
  const p12 = lerpPt(g.c1, g.c2, t)
  const p23 = lerpPt(g.c2, g.p1, t)
  const p012 = lerpPt(p01, p12, t)
  const p123 = lerpPt(p12, p23, t)
  const m = lerpPt(p012, p123, t)
  return [cubicSeg(g.p0, p01, p012, m), cubicSeg(m, p123, p23, g.p1)]
}

/** 取段的 [ta, tb] 子区间（端点精确复用原端点） */
export function segRange(g: Seg, ta: number, tb: number): Seg {
  if (ta <= 0 && tb >= 1) return g
  if (g.k === 'L') return lineSeg(ta <= 0 ? g.p0 : lerpPt(g.p0, g.p1, ta), tb >= 1 ? g.p1 : lerpPt(g.p0, g.p1, tb))
  if (ta <= 0) return splitSeg(g, tb)[0]
  const right = splitSeg(g, ta)[1]
  if (tb >= 1) return right
  return splitSeg(right, (tb - ta) / (1 - ta))[0]
}

function reverseSeg(g: Seg): Seg {
  return g.k === 'L' ? lineSeg(g.p1, g.p0) : cubicSeg(g.p1, g.c2, g.c1, g.p0)
}

/** 子路径里实际要画的段数（闭合子路径末尾那条回到起点的 L 交给 closePath 画） */
function drawnCount(sub: SubPath): number {
  const n = sub.segs.length
  if (!sub.closed || !n) return n
  const last = sub.segs[n - 1]
  return last.k === 'L' && near(last.p1, sub.segs[0].p0, 1e-6) ? n - 1 : n
}

// ───────────────────────────── 1–2. SVG 解析 ─────────────────────────────

const CMD_RE = /([MmLlHhVvCcSsQqTtAaZz])([^MmLlHhVvCcSsQqTtAaZz]*)/g
const NUM_RE = /[-+]?(?:\d+\.\d*|\.\d+|\d+)(?:[eE][-+]?\d+)?/g
const NUM_STICKY = /[-+]?(?:\d+\.\d*|\.\d+|\d+)(?:[eE][-+]?\d+)?/y
const ARITY: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 }

function scanNumbers(s: string): number[] {
  const m = s.match(NUM_RE)
  return m ? m.map(Number) : []
}

/** 弧命令参数：第 4、5 个字段是单字符标志 0|1，不需要分隔符（SVGO 压缩写法 `a1 1 0 011 1`） */
function scanArc(s: string): number[] {
  const out: number[] = []
  let i = 0
  while (i < s.length) {
    const ch = s.charCodeAt(i)
    if (ch === 32 || ch === 44 || (ch >= 9 && ch <= 13)) {
      i += 1
      continue
    }
    const f = out.length % 7
    if (f === 3 || f === 4) {
      if (ch === 48 || ch === 49) {
        out.push(ch - 48)
        i += 1
        continue
      }
      break
    }
    NUM_STICKY.lastIndex = i
    const m = NUM_STICKY.exec(s)
    if (!m) break
    out.push(Number(m[0]))
    i = NUM_STICKY.lastIndex
  }
  return out
}

/**
 * 端点式椭圆弧 → ≤90° 的三次段（W3C F.6.5；与 Konva / Remotion a2c 相同）。
 * 起终点重合 → 不画；半径为 0 → 直线。
 */
export function arcToSegs(p1: Pt, rx: number, ry: number, rotDeg: number, large: boolean, sweep: boolean, p2: Pt): Seg[] {
  if (near(p1, p2, 1e-12)) return []
  rx = Math.abs(rx)
  ry = Math.abs(ry)
  if (rx < 1e-12 || ry < 1e-12) return [lineSeg(p1, p2)]
  const phi = (rotDeg * Math.PI) / 180
  const cos = Math.cos(phi)
  const sin = Math.sin(phi)
  const dx2 = (p1.x - p2.x) / 2
  const dy2 = (p1.y - p2.y) / 2
  const xp = cos * dx2 + sin * dy2
  const yp = -sin * dx2 + cos * dy2
  const lam = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry)
  if (lam > 1) {
    const k = Math.sqrt(lam)
    rx *= k
    ry *= k
  }
  const rx2 = rx * rx
  const ry2 = ry * ry
  const den = rx2 * yp * yp + ry2 * xp * xp
  let f = den > 0 ? Math.sqrt(Math.max(0, (rx2 * ry2 - rx2 * yp * yp - ry2 * xp * xp) / den)) : 0
  if (large === sweep) f = -f
  const cxp = (f * rx * yp) / ry
  const cyp = (-f * ry * xp) / rx
  const cx = cos * cxp - sin * cyp + (p1.x + p2.x) / 2
  const cy = sin * cxp + cos * cyp + (p1.y + p2.y) / 2
  const ux = (xp - cxp) / rx
  const uy = (yp - cyp) / ry
  const vx = (-xp - cxp) / rx
  const vy = (-yp - cyp) / ry
  const th1 = Math.atan2(uy, ux)
  let dth = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
  if (!sweep && dth > 0) dth -= TAU
  if (sweep && dth < 0) dth += TAU
  const n = Math.max(1, Math.ceil(Math.abs(dth) / HALF_PI - 1e-9))
  const d = dth / n
  const k = (4 / 3) * Math.tan(d / 4)
  const map = (X: number, Y: number): Pt => P(cx + cos * rx * X - sin * ry * Y, cy + sin * rx * X + cos * ry * Y)
  const out: Seg[] = []
  let prev = p1
  for (let j = 0; j < n; j += 1) {
    const a = th1 + j * d
    const b = a + d
    const ca = Math.cos(a)
    const sa = Math.sin(a)
    const cb = Math.cos(b)
    const sb = Math.sin(b)
    const end = j === n - 1 ? p2 : map(cb, sb)
    out.push(cubicSeg(prev, map(ca - k * sa, sa + k * ca), map(cb + k * sb, sb - k * cb), end))
    prev = end
  }
  return out
}

export interface ParsedPath {
  path: PathData
  /** 给 AI 看的中文警告（丢弃的参数组等）；空数组 = 干净 */
  warnings: string[]
}

const parseCache = new Map<string, ParsedPath>()

/** 解析 SVG path `d`，同时返回警告。结果按字符串缓存（只读） */
export function parsePathEx(d: string): ParsedPath {
  const key = typeof d === 'string' ? d : String(d ?? '')
  const hit = parseCache.get(key)
  if (hit) return hit
  const res = parseUncached(key)
  if (parseCache.size >= 512) parseCache.clear()
  parseCache.set(key, res)
  return res
}

/** 完整 SVG path 语法（含 A 弧、隐式重复、压缩写法）→ 规范化 PathData；坏的尾部参数组被丢弃，不抛错 */
export function parsePath(d: string): PathData {
  return parsePathEx(d).path
}

/** 只要警告（给 lint / AI 自检用） */
export function pathIssues(d: string): string[] {
  return parsePathEx(d).warnings
}

function parseUncached(d: string): ParsedPath {
  const warnings: string[] = []
  const subs: SubPath[] = []
  let segs: Seg[] = []
  let cp = P(0, 0)
  let sp = cp
  let prevCmd = ''
  let prevCtrl = cp
  const flush = (closed: boolean): void => {
    if (segs.length) subs.push({ segs, closed })
    segs = []
  }
  const first = d.search(/[MmLlHhVvCcSsQqTtAaZz]/)
  if (first < 0) {
    if (d.trim()) warnings.push('路径里没有任何命令字母（M/L/C/A/Z…），已按空路径处理')
    return { path: { subs }, warnings }
  }
  if (d.slice(0, first).trim()) warnings.push(`路径开头的「${d.slice(0, first).trim().slice(0, 12)}」不属于任何命令，已忽略`)
  if (d[first] !== 'M' && d[first] !== 'm') warnings.push('路径应以 M 开头；已从 (0,0) 起笔')
  CMD_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = CMD_RE.exec(d))) {
    const cmd = m[1]
    const lc = cmd.toLowerCase()
    const rel = cmd === lc
    if (lc === 'z') {
      if (segs.length) {
        if (!near(cp, sp)) segs.push(lineSeg(cp, sp))
        flush(true)
      }
      cp = sp
      prevCmd = 'z'
      if (m[2].trim()) warnings.push('Z 后面不应有数字，已忽略')
      continue
    }
    const arity = ARITY[lc]
    const nums = lc === 'a' ? scanArc(m[2]) : scanNumbers(m[2])
    const groups = Math.floor(nums.length / arity)
    if (nums.length % arity !== 0 || groups === 0) {
      warnings.push(`路径命令 ${cmd} 需要 ${arity} 的整数倍个数字（实际 ${nums.length} 个），不完整的一组已丢弃`)
    }
    for (let g = 0; g < groups; g += 1) {
      const o = g * arity
      const ox = rel ? cp.x : 0
      const oy = rel ? cp.y : 0
      switch (lc) {
        case 'm': {
          const p = P(ox + nums[o], oy + nums[o + 1])
          if (g === 0) {
            flush(false)
            sp = p
            prevCmd = 'm'
          } else {
            segs.push(lineSeg(cp, p))
            prevCmd = 'l'
          }
          cp = p
          break
        }
        case 'l': {
          const p = P(ox + nums[o], oy + nums[o + 1])
          segs.push(lineSeg(cp, p))
          cp = p
          prevCmd = 'l'
          break
        }
        case 'h': {
          const p = P(ox + nums[o], cp.y)
          segs.push(lineSeg(cp, p))
          cp = p
          prevCmd = 'h'
          break
        }
        case 'v': {
          const p = P(cp.x, oy + nums[o])
          segs.push(lineSeg(cp, p))
          cp = p
          prevCmd = 'v'
          break
        }
        case 'c': {
          const c1 = P(ox + nums[o], oy + nums[o + 1])
          const c2 = P(ox + nums[o + 2], oy + nums[o + 3])
          const p = P(ox + nums[o + 4], oy + nums[o + 5])
          segs.push(cubicSeg(cp, c1, c2, p))
          prevCtrl = c2
          cp = p
          prevCmd = 'c'
          break
        }
        case 's': {
          const c1 = prevCmd === 'c' || prevCmd === 's' ? P(2 * cp.x - prevCtrl.x, 2 * cp.y - prevCtrl.y) : cp
          const c2 = P(ox + nums[o], oy + nums[o + 1])
          const p = P(ox + nums[o + 2], oy + nums[o + 3])
          segs.push(cubicSeg(cp, c1, c2, p))
          prevCtrl = c2
          cp = p
          prevCmd = 's'
          break
        }
        case 'q':
        case 't': {
          let q: Pt
          let p: Pt
          if (lc === 'q') {
            q = P(ox + nums[o], oy + nums[o + 1])
            p = P(ox + nums[o + 2], oy + nums[o + 3])
          } else {
            q = prevCmd === 'q' || prevCmd === 't' ? P(2 * cp.x - prevCtrl.x, 2 * cp.y - prevCtrl.y) : cp
            p = P(ox + nums[o], oy + nums[o + 1])
          }
          // 二次 → 三次升阶：c1 = p0 + ⅔(q−p0)，c2 = p1 + ⅔(q−p1)
          segs.push(cubicSeg(cp, lerpPt(cp, q, 2 / 3), lerpPt(p, q, 2 / 3), p))
          prevCtrl = q
          cp = p
          prevCmd = lc
          break
        }
        case 'a': {
          const p = P(ox + nums[o + 5], oy + nums[o + 6])
          for (const s of arcToSegs(cp, nums[o], nums[o + 1], nums[o + 2], nums[o + 3] !== 0, nums[o + 4] !== 0, p)) segs.push(s)
          cp = p
          prevCmd = 'a'
          break
        }
      }
    }
  }
  flush(false)
  return { path: { subs }, warnings }
}

/** 折线 / 多边形 → PathData */
export function pathFromPoints(pts: Pt[], closed = false): PathData {
  if (pts.length < 2) return { subs: [] }
  const segs: Seg[] = []
  for (let i = 1; i < pts.length; i += 1) segs.push(lineSeg(pts[i - 1], pts[i]))
  if (closed && !near(pts[pts.length - 1], pts[0])) segs.push(lineSeg(pts[pts.length - 1], pts[0]))
  return { subs: [{ segs, closed }] }
}

/** 合并多个路径（子路径依次拼接；填充规则取第一个） */
export function joinPaths(...paths: PathData[]): PathData {
  const subs: SubPath[] = []
  for (const p of paths) for (const s of p.subs) subs.push(s)
  return { subs, fillRule: paths[0]?.fillRule }
}

function fmtNum(v: number, digits: number): string {
  const s = String(+v.toFixed(digits))
  return s === '-0' ? '0' : s
}

/** PathData → SVG `d`（只含 M/L/C/Z，调试与 AI 往返用） */
export function pathToSvg(path: PathData, precision = 3): string {
  const out: string[] = []
  const f = (p: Pt): string => fmtNum(p.x, precision) + ' ' + fmtNum(p.y, precision)
  for (const sub of path.subs) {
    if (!sub.segs.length) continue
    out.push('M' + f(sub.segs[0].p0))
    const n = drawnCount(sub)
    for (let i = 0; i < n; i += 1) {
      const g = sub.segs[i]
      out.push(g.k === 'L' ? 'L' + f(g.p1) : 'C' + f(g.c1) + ' ' + f(g.c2) + ' ' + f(g.p1))
    }
    if (sub.closed) out.push('Z')
  }
  return out.join('')
}

/** 规范文档里的别名 */
export const serializePath = pathToSvg

/** 把路径描到 ctx 当前路径或 Path2D 上（不 beginPath、不填充） */
export function tracePath(target: CanvasRenderingContext2D | Path2D, path: PathData): void {
  for (const sub of path.subs) {
    if (!sub.segs.length) continue
    const s0 = sub.segs[0].p0
    target.moveTo(s0.x, s0.y)
    const n = drawnCount(sub)
    for (let i = 0; i < n; i += 1) {
      const g = sub.segs[i]
      if (g.k === 'L') target.lineTo(g.p1.x, g.p1.y)
      else target.bezierCurveTo(g.c1.x, g.c1.y, g.c2.x, g.c2.y, g.p1.x, g.p1.y)
    }
    if (sub.closed) target.closePath()
  }
}

const path2dCache = new WeakMap<PathData, Path2D>()

/** PathData → Path2D（按对象缓存；无 DOM 环境会抛错，只在渲染端调用） */
export function toPath2D(path: PathData): Path2D {
  const hit = path2dCache.get(path)
  if (hit) return hit
  if (typeof Path2D === 'undefined') throw new Error('toPath2D: 当前环境没有 Path2D')
  const p2 = new Path2D()
  tracePath(p2, path)
  path2dCache.set(path, p2)
  return p2
}

// ───────────────────────────── 4. 变换 / 包围盒 / 面积 / 反向 / 展平 ─────────────────────────────

/** 2×3 仿射矩阵（与 DOMMatrix 的 a–f 同义） */
export interface Mat2D {
  a: number
  b: number
  c: number
  d: number
  e: number
  f: number
}

function mapSegs(segs: Seg[], fn: (p: Pt) => Pt): Seg[] {
  const out: Seg[] = []
  let prev: Pt | null = null
  for (const g of segs) {
    const p0: Pt = prev ?? fn(g.p0)
    const p1 = fn(g.p1)
    out.push(g.k === 'L' ? lineSeg(p0, p1) : cubicSeg(p0, fn(g.c1), fn(g.c2), p1))
    prev = p1
  }
  return out
}

/** 对所有锚点与控制点施加矩阵或点映射（三次贝塞尔对仿射变换不变，结果精确） */
export function transformPath(path: PathData, m: Mat2D | ((p: Pt) => Pt)): PathData {
  const fn = typeof m === 'function' ? m : (p: Pt): Pt => P(m.a * p.x + m.c * p.y + m.e, m.b * p.x + m.d * p.y + m.f)
  return { subs: path.subs.map((s) => ({ segs: mapSegs(s.segs, fn), closed: s.closed })), fillRule: path.fillRule }
}

export function translatePath(path: PathData, dx: number, dy: number): PathData {
  return transformPath(path, { a: 1, b: 0, c: 0, d: 1, e: dx, f: dy })
}

/** 缩放；origin 缺省 = 包围盒中心（Remotion 以左上角缩放，容易出乎意料） */
export function scalePath(path: PathData, sx: number, sy = sx, origin?: Pt): PathData {
  const o = origin ?? boxCenter(pathBBox(path))
  return transformPath(path, { a: sx, b: 0, c: 0, d: sy, e: o.x - sx * o.x, f: o.y - sy * o.y })
}

/** 旋转（弧度，屏幕顺时针为正）；origin 缺省 = 包围盒中心 */
export function rotatePath(path: PathData, rad: number, origin?: Pt): PathData {
  const o = origin ?? boxCenter(pathBBox(path))
  const c = Math.cos(rad)
  const s = Math.sin(rad)
  return transformPath(path, { a: c, b: s, c: -s, d: c, e: o.x - c * o.x + s * o.y, f: o.y - s * o.x - c * o.y })
}

/** 把包围盒中心移到 target（缺省原点） */
export function centerPath(path: PathData, target: Pt = P(0, 0)): PathData {
  const c = boxCenter(pathBBox(path))
  return translatePath(path, target.x - c.x, target.y - c.y)
}

/** 放进 box：contain 等比完整放入 / cover 等比铺满 / fill 拉伸 */
export function fitPath(path: PathData, box: Box, mode: 'contain' | 'cover' | 'fill' = 'contain'): PathData {
  const b = pathBBox(path)
  const kx = b.w > EPS ? box.w / b.w : 1
  const ky = b.h > EPS ? box.h / b.h : 1
  let sx = kx
  let sy = ky
  if (mode !== 'fill') {
    const k = mode === 'cover' ? Math.max(b.w > EPS ? kx : 0, b.h > EPS ? ky : 0) : Math.min(b.w > EPS ? kx : Infinity, b.h > EPS ? ky : Infinity)
    sx = sy = Number.isFinite(k) && k > 0 ? k : 1
  }
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  return transformPath(path, { a: sx, b: 0, c: 0, d: sy, e: box.x + box.w / 2 - sx * cx, f: box.y + box.h / 2 - sy * cy })
}

function boxCenter(b: Box): Pt {
  return P(b.x + b.w / 2, b.y + b.h / 2)
}

/** 三次段某一轴导数的根（t ∈ (0,1)），用数值稳定的求根式 */
function axisExtrema(p0: number, c1: number, c2: number, p1: number, out: number[]): void {
  const a = -p0 + 3 * c1 - 3 * c2 + p1
  const b = 2 * (p0 - 2 * c1 + c2)
  const c = c1 - p0
  if (Math.abs(a) < 1e-12) {
    if (Math.abs(b) > 1e-12) out.push(-c / b)
    return
  }
  const D = b * b - 4 * a * c
  if (D < 0) return
  const sq = Math.sqrt(D)
  const q = -(b + (b < 0 ? -sq : sq)) / 2
  out.push(q / a)
  if (Math.abs(q) > 1e-12) out.push(c / q)
}

/** 精确包围盒（三次段按导数零点求极值） */
export function pathBBox(path: PathData): Box {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  const add = (p: Pt): void => {
    if (p.x < x0) x0 = p.x
    if (p.x > x1) x1 = p.x
    if (p.y < y0) y0 = p.y
    if (p.y > y1) y1 = p.y
  }
  const ts: number[] = []
  for (const sub of path.subs) {
    for (const g of sub.segs) {
      add(g.p0)
      add(g.p1)
      if (g.k !== 'C') continue
      ts.length = 0
      axisExtrema(g.p0.x, g.c1.x, g.c2.x, g.p1.x, ts)
      axisExtrema(g.p0.y, g.c1.y, g.c2.y, g.p1.y, ts)
      for (const t of ts) if (t > 0 && t < 1) add(segPoint(g, t))
    }
  }
  if (x0 === Infinity) return { x: 0, y: 0, w: 0, h: 0 }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

/** 段对有向面积的贡献（Green 公式；y 向下时正值 = 屏幕顺时针） */
function segArea(g: Seg): number {
  if (g.k === 'L') return (g.p0.x * g.p1.y - g.p1.x * g.p0.y) / 2
  const { p0, c1, c2, p1 } = g
  return (
    (p0.x * (6 * c1.y + 3 * c2.y + p1.y) +
      3 * (c1.x * (-2 * p0.y + c2.y + p1.y) - c2.x * (p0.y + c1.y - 2 * p1.y)) -
      p1.x * (p0.y + 3 * c1.y + 6 * c2.y)) /
    20
  )
}

/** 子路径有向面积（开放子路径按填充语义用弦闭合） */
export function subPathArea(sub: SubPath): number {
  const n = sub.segs.length
  if (!n) return 0
  let a = 0
  for (const g of sub.segs) a += segArea(g)
  const e = sub.segs[n - 1].p1
  const s = sub.segs[0].p0
  return a + (e.x * s.y - s.x * e.y) / 2
}

/** 路径有向面积之和（正 = 屏幕顺时针；反向的洞会相减） */
export function pathArea(path: PathData): number {
  let a = 0
  for (const s of path.subs) a += subPathArea(s)
  return a
}

/** 自适应展平：控制点到弦的最大距离 > tol 就二分（tol 像素，默认 0.25） */
export function flattenPath(path: PathData, tol = 0.25): Array<{ pts: Pt[]; closed: boolean }> {
  const out: Array<{ pts: Pt[]; closed: boolean }> = []
  for (const sub of path.subs) {
    if (!sub.segs.length) continue
    const pts: Pt[] = [sub.segs[0].p0]
    for (const g of sub.segs) {
      if (g.k === 'L') pts.push(g.p1)
      else flattenCubic(g, Math.max(1e-4, tol), pts, 0)
    }
    if (sub.closed && pts.length > 1 && near(pts[0], pts[pts.length - 1], 1e-9)) pts.pop()
    out.push({ pts, closed: sub.closed })
  }
  return out
}

function distToChord(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const l = Math.hypot(dx, dy)
  if (l < 1e-12) return dist(p, a)
  return Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / l
}

function flattenCubic(g: CSeg, tol: number, out: Pt[], depth: number): void {
  if (depth >= 12 || Math.max(distToChord(g.c1, g.p0, g.p1), distToChord(g.c2, g.p0, g.p1)) <= tol) {
    out.push(g.p1)
    return
  }
  const [l, r] = splitSeg(g, 0.5) as [CSeg, CSeg]
  flattenCubic(l, tol, out, depth + 1)
  flattenCubic(r, tol, out, depth + 1)
}

/** 多边形面积质心（Σ(xi+xi+1)·ai / 3A）；面积≈0 时退化为按边长加权的中点平均 */
export function pathCentroid(path: PathData): Pt {
  const rings = flattenPath(path, 0.5)
  let A = 0
  let cx = 0
  let cy = 0
  let L = 0
  let lx = 0
  let ly = 0
  for (const { pts } of rings) {
    const n = pts.length
    for (let i = 0; i < n; i += 1) {
      const a = pts[i]
      const b = pts[(i + 1) % n]
      const cr = a.x * b.y - b.x * a.y
      A += cr
      cx += (a.x + b.x) * cr
      cy += (a.y + b.y) * cr
      if (i < n - 1 || n > 2) {
        const l = dist(a, b)
        L += l
        lx += ((a.x + b.x) / 2) * l
        ly += ((a.y + b.y) / 2) * l
      }
    }
  }
  if (Math.abs(A) > 1e-9) return P(cx / (3 * A), cy / (3 * A))
  if (L > 1e-12) return P(lx / L, ly / L)
  const s = path.subs[0]?.segs[0]?.p0
  return s ? P(s.x, s.y) : P(0, 0)
}

/** 反向：每条子路径段序反转、三次段 (p0,c1,c2,p1) → (p1,c2,c1,p0)，closed 保留 */
export function reversePath(path: PathData): PathData {
  return {
    subs: path.subs.map((s) => ({ segs: s.segs.slice().reverse().map(reverseSeg), closed: s.closed })),
    fillRule: path.fillRule
  }
}

/** 点是否在填充区域内（展平后按绕数 / 奇偶，无需 DOM） */
export function pointInPath(path: PathData, x: number, y: number, rule: 'nonzero' | 'evenodd' = path.fillRule ?? 'nonzero'): boolean {
  let wn = 0
  let cross = 0
  for (const { pts } of flattenPath(path, 0.5)) {
    const n = pts.length
    for (let i = 0; i < n; i += 1) {
      const a = pts[i]
      const b = pts[(i + 1) % n]
      if (a.y <= y) {
        if (b.y > y && (b.x - a.x) * (y - a.y) - (x - a.x) * (b.y - a.y) > 0) {
          wn += 1
          cross += 1
        }
      } else if (b.y <= y && (b.x - a.x) * (y - a.y) - (x - a.x) * (b.y - a.y) < 0) {
        wn -= 1
        cross += 1
      }
    }
  }
  return rule === 'evenodd' ? cross % 2 === 1 : wn !== 0
}

// ───────────────────────────── 3. 弧长测量 ─────────────────────────────

interface GLRule {
  x: Float64Array
  w: Float64Array
}

/** Gauss–Legendre 节点与权重（牛顿迭代求 Legendre 多项式零点，避免手抄常数出错） */
function gaussLegendre(n: number): GLRule {
  const x = new Float64Array(n)
  const w = new Float64Array(n)
  const m = (n + 1) >> 1
  for (let i = 0; i < m; i += 1) {
    let z = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5))
    let pp = 1
    for (let it = 0; it < 100; it += 1) {
      let p1 = 1
      let p2 = 0
      for (let j = 1; j <= n; j += 1) {
        const p3 = p2
        p2 = p1
        p1 = ((2 * j - 1) * z * p2 - (j - 1) * p3) / j
      }
      pp = (n * (z * p1 - p2)) / (z * z - 1)
      const z1 = z
      z = z1 - p1 / pp
      if (Math.abs(z - z1) < 1e-15) break
    }
    x[i] = -z
    x[n - 1 - i] = z
    w[i] = w[n - 1 - i] = 2 / ((1 - z * z) * pp * pp)
  }
  return { x, w }
}

const GL20 = gaussLegendre(20)
const GL8 = gaussLegendre(8)

function speed(g: CSeg, t: number): number {
  const d = segDeriv(g, t)
  return Math.hypot(d.x, d.y)
}

function glLength(g: CSeg, t0: number, t1: number, rule: GLRule): number {
  const h = (t1 - t0) / 2
  const m = (t1 + t0) / 2
  let s = 0
  for (let i = 0; i < rule.x.length; i += 1) s += rule.w[i] * speed(g, m + h * rule.x[i])
  return s * h
}

function cubicLen(g: CSeg, depth: number): number {
  const chord = dist(g.p0, g.p1)
  const h1 = dist(g.p0, g.c1)
  const h2 = dist(g.c2, g.p1)
  const poly = h1 + dist(g.c1, g.c2) + h2
  if (poly < 1e-12) return 0
  // 尖点 / 打圈风险：控制多边形远长于弦或句柄过长 → 二分后分别积分
  if (depth < 4 && (poly > 1.6 * chord || Math.max(h1, h2) > 3 * chord)) {
    const [l, r] = splitSeg(g, 0.5) as [CSeg, CSeg]
    return cubicLen(l, depth + 1) + cubicLen(r, depth + 1)
  }
  return glLength(g, 0, 1, GL20)
}

/** 段长（直线精确；三次 20 点 GL，必要时自适应二分） */
export function segLength(g: Seg): number {
  return g.k === 'L' ? dist(g.p0, g.p1) : cubicLen(g, 0)
}

/** 段弧长表：N = clamp(ceil(len/4), 16, 256) 个均匀 t 采样的累计弦长，缩放到精确长度 */
function buildLut(g: CSeg, len: number): Float64Array {
  const n = Math.min(256, Math.max(16, Math.ceil(len / 4)))
  const lut = new Float64Array(n + 1)
  let prev = g.p0
  let acc = 0
  for (let j = 1; j <= n; j += 1) {
    const p = segPoint(g, j / n)
    acc += dist(prev, p)
    lut[j] = acc
    prev = p
  }
  if (acc > 0) {
    const k = len / acc
    for (let j = 1; j <= n; j += 1) lut[j] *= k
  }
  return lut
}

function lutT(lut: Float64Array, s: number): number {
  const n = lut.length - 1
  if (s <= 0) return 0
  if (s >= lut[n]) return 1
  let lo = 0
  let hi = n
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (lut[mid] <= s) lo = mid
    else hi = mid
  }
  const a = lut[lo]
  const b = lut[hi]
  return (lo + (b > a ? (s - a) / (b - a) : 0)) / n
}

/** 精修：在 LUT 区间内做 2 步牛顿（区间内弧长用 8 点 GL） */
function refineT(g: CSeg, lut: Float64Array, t: number, s: number): number {
  const n = lut.length - 1
  const j = Math.min(n - 1, Math.max(0, Math.floor(t * n)))
  const lo = j / n
  const hi = (j + 1) / n
  for (let k = 0; k < 2; k += 1) {
    const v = speed(g, t)
    if (v < 1e-12) break
    const cur = lut[j] + (t > lo ? glLength(g, lo, t, GL8) : 0)
    t = clamp(t - (cur - s) / v, lo, hi)
  }
  return t
}

interface SegInfo {
  g: Seg
  len: number
  /** 该段起点处的全局弧长 */
  start: number
  sub: number
  lut: Float64Array | null
}

/** measurePath 的完整取样结果 */
export interface PathSampleEx extends PathSample {
  /** 单位切线 */
  tx: number
  ty: number
  /** 单位法线 (−ty, tx)：行进方向右手侧 */
  nx: number
  ny: number
  sub: number
  seg: number
  t: number
  s: number
}

export interface PathMeasure extends PathSampler {
  length: number
  subLengths: number[]
  /** 每条子路径起点的全局弧长 */
  subStarts: number[]
  closed: boolean[]
  path: PathData
  /** s 为全局弧长 px；超出 [0, L] 时沿端点切线外推（PathSampler 约定） */
  at(s: number): PathSampleEx
  /** 夹紧到 [0, L] 的取样；exact = 牛顿精修（文字沿路径 / morph 用） */
  sample(s: number, exact?: boolean): PathSampleEx
  /** u ∈ [0,1] 的总长比例 */
  atFraction(u: number): PathSampleEx
  pointAt(s: number): Pt
  tangentAt(s: number): Pt
  normalAt(s: number): Pt
  /** 切线角（弧度，canvas 约定） */
  angleAt(s: number): number
  /** 有向曲率（屏幕顺时针转弯为正） */
  curvatureAt(s: number): number
  /** 全局弧长 → 段号 + t。side='start'：落在段边界时取后一段；'end'：取前一段 */
  locate(s: number, side?: 'start' | 'end', exact?: boolean): { seg: number; t: number }
  slice(s0: number, s1: number): PathData
  /** 均匀重采样：count 个点或按 spacing；闭合子路径不重复终点 */
  resample(o?: { count?: number; spacing?: number }): Pt[][]
}

class Measure implements PathMeasure {
  length = 0
  subLengths: number[] = []
  subStarts: number[] = []
  closed: boolean[] = []
  path: PathData
  segs: SegInfo[] = []
  subFirst: number[] = []

  constructor(path: PathData) {
    this.path = path
    let acc = 0
    path.subs.forEach((sub, k) => {
      this.subStarts.push(acc)
      this.subFirst.push(this.segs.length)
      this.closed.push(sub.closed)
      let subLen = 0
      for (const g of sub.segs) {
        const len = segLength(g)
        this.segs.push({ g, len, start: acc + subLen, sub: k, lut: g.k === 'C' && len > 0 ? buildLut(g, len) : null })
        subLen += len
      }
      this.subLengths.push(subLen)
      acc += subLen
    })
    this.length = acc
  }

  /** 在 [first, last] 段范围内定位 */
  locateIn(first: number, last: number, s: number, side: 'start' | 'end', exact: boolean): { seg: number; t: number } {
    const segs = this.segs
    let lo = first
    let hi = last
    if (side === 'start') {
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1
        if (segs[mid].start <= s) lo = mid
        else hi = mid - 1
      }
    } else {
      while (lo < hi) {
        const mid = (lo + hi) >> 1
        if (segs[mid].start + segs[mid].len >= s) hi = mid
        else lo = mid + 1
      }
    }
    let i = lo
    if (segs[i].len <= 0) {
      // 零长段：往回 / 往前找同一子路径里有长度的段，保证切线有意义
      let j = i
      while (j > first && segs[j].len <= 0 && segs[j - 1].sub === segs[i].sub) j -= 1
      if (segs[j].len > 0) return { seg: j, t: 1 }
      j = i
      while (j < last && segs[j].len <= 0 && segs[j + 1].sub === segs[i].sub) j += 1
      if (segs[j].len > 0) return { seg: j, t: 0 }
      return { seg: i, t: 0 }
    }
    const info = segs[i]
    const local = clamp(s - info.start, 0, info.len)
    return { seg: i, t: this.segT(info, local, exact) }
  }

  segT(info: SegInfo, local: number, exact: boolean): number {
    if (info.len <= 0) return 0
    if (info.g.k === 'L' || !info.lut) return local / info.len
    const t = lutT(info.lut, local)
    return exact && t > 0 && t < 1 ? refineT(info.g, info.lut, t, local) : t
  }

  locate(s: number, side: 'start' | 'end' = 'start', exact = false): { seg: number; t: number } {
    if (!this.segs.length) return { seg: -1, t: 0 }
    return this.locateIn(0, this.segs.length - 1, clamp(s, 0, this.length), side, exact)
  }

  sample(s: number, exact = false): PathSampleEx {
    if (!this.segs.length) return { x: 0, y: 0, angle: 0, tx: 1, ty: 0, nx: -0, ny: 1, sub: 0, seg: -1, t: 0, s: 0 }
    const sc = clamp(s, 0, this.length)
    const { seg, t } = this.locate(sc, 'start', exact)
    const g = this.segs[seg].g
    const p = segPoint(g, t)
    const d = segTangent(g, t)
    return { x: p.x, y: p.y, angle: Math.atan2(d.y, d.x), tx: d.x, ty: d.y, nx: -d.y, ny: d.x, sub: this.segs[seg].sub, seg, t, s: sc }
  }

  at(s: number): PathSampleEx {
    const L = this.length
    if (s >= 0 && s <= L) return this.sample(s)
    const e = this.sample(s < 0 ? 0 : L)
    const d = s < 0 ? s : s - L
    return { ...e, x: e.x + e.tx * d, y: e.y + e.ty * d, s }
  }

  atFraction(u: number): PathSampleEx {
    return this.sample(clamp01(u) * this.length)
  }

  pointAt(s: number): Pt {
    const r = this.sample(s)
    return P(r.x, r.y)
  }

  tangentAt(s: number): Pt {
    const r = this.sample(s)
    return P(r.tx, r.ty)
  }

  normalAt(s: number): Pt {
    const r = this.sample(s)
    return P(r.nx, r.ny)
  }

  angleAt(s: number): number {
    return this.sample(s).angle
  }

  curvatureAt(s: number): number {
    if (!this.segs.length) return 0
    const { seg, t } = this.locate(clamp(s, 0, this.length))
    const g = this.segs[seg].g
    const d1 = segDeriv(g, t)
    const d2 = segDeriv2(g, t)
    const den = Math.pow(d1.x * d1.x + d1.y * d1.y, 1.5)
    return den < 1e-12 ? 0 : (d1.x * d2.y - d1.y * d2.x) / den
  }

  slice(s0: number, s1: number): PathData {
    return { subs: sliceSubs(this, s0, s1), fillRule: this.path.fillRule }
  }

  resample(o: { count?: number; spacing?: number } = {}): Pt[][] {
    const out: Pt[][] = []
    for (let k = 0; k < this.subLengths.length; k += 1) {
      const L = this.subLengths[k]
      const closed = this.closed[k]
      let intervals: number
      if (o.spacing && o.spacing > 0) intervals = Math.max(1, Math.round(L / o.spacing))
      else {
        const c = Math.max(2, Math.round(num(o.count, 32)))
        intervals = closed ? c : c - 1
      }
      const pts: Pt[] = []
      const cnt = closed ? intervals : intervals + 1
      for (let i = 0; i < cnt; i += 1) pts.push(this.pointAt(this.subStarts[k] + (L * i) / intervals))
      out.push(pts)
    }
    return out
  }
}

const measureCache = new WeakMap<PathData, Measure>()

function measureOf(path: PathData): Measure {
  let m = measureCache.get(path)
  if (!m) {
    m = new Measure(path)
    measureCache.set(path, m)
  }
  return m
}

/** 测量路径（按对象缓存）：总长、子路径长度、按弧长取点 / 切线 / 法线 / 曲率 */
export function measurePath(path: PathData): PathMeasure {
  return measureOf(path)
}

/** 路径总长 px */
export function pathLength(path: PathData): number {
  return measureOf(path).length
}

// ───────────────────────────── 4. 截取 ─────────────────────────────

function sliceSubs(m: Measure, s0: number, s1: number): SubPath[] {
  if (s0 > s1) [s0, s1] = [s1, s0]
  s0 = clamp(s0, 0, m.length)
  s1 = clamp(s1, 0, m.length)
  const out: SubPath[] = []
  if (!m.segs.length || s1 - s0 <= 1e-9) return out
  for (let k = 0; k < m.subLengths.length; k += 1) {
    const a0 = m.subStarts[k]
    const a1 = a0 + m.subLengths[k]
    if (a1 < s0 || a0 > s1) continue
    const lo = Math.max(s0, a0)
    const hi = Math.min(s1, a1)
    if (lo <= a0 + 1e-9 && hi >= a1 - 1e-9) {
      if (m.subLengths[k] > 0 || (s0 < a0 && s1 > a0)) out.push(m.path.subs[k])
      continue
    }
    if (hi - lo <= 1e-9) continue
    const first = m.subFirst[k]
    const last = first + m.path.subs[k].segs.length - 1
    const A = m.locateIn(first, last, lo, 'start', true)
    const B = m.locateIn(first, last, hi, 'end', true)
    const segs: Seg[] = []
    for (let i = A.seg; i <= B.seg; i += 1) {
      const ta = i === A.seg ? A.t : 0
      const tb = i === B.seg ? B.t : 1
      if (tb - ta <= 1e-12) continue
      segs.push(segRange(m.segs[i].g, ta, tb))
    }
    if (segs.length) out.push({ segs, closed: false })
  }
  return out
}

/**
 * 按弧长截取 [s0, s1]（px，跨子路径计）。完整覆盖的子路径原样保留（含 closed），部分覆盖的变成开放子路径。
 * 端点用 LUT + 牛顿精修定位（Remotion 的 t = s/段长 对曲线是错的）。
 */
export function slicePath(path: PathData, s0: number, s1: number): PathData {
  return { subs: sliceSubs(measureOf(path), s0, s1), fillRule: path.fillRule }
}

// ───────────────────────────── 5. 修剪（trim） ─────────────────────────────

export interface TrimOpts {
  /** 0..1（任意顺序） */
  start?: number
  end?: number
  /** 相位，单位「圈」（1 = 绕闭合形状一整圈） */
  offset?: number
  /** each：每条子路径各自按同一比例修剪（缺省）；sequential：所有子路径首尾相接当成一条 */
  mode?: 'each' | 'sequential'
  /** 缺省：闭合轮廓绕回、开放路径夹紧；true 强制开放路径也绕回 */
  wrap?: boolean
  /** 两端固定内缩 px（给箭头留位置） */
  inset?: [number, number]
}

/**
 * 修剪路径（描边生长 / 擦除 / 跑马灯）。e − s ≥ 1 − 1e-6 且无内缩时原样返回（同一对象，缓存可命中）。
 * 短于 1e-3 px 的切片直接丢弃（圆端帽否则会在 p=0 处露出一个点）。
 */
export function trimPath(path: PathData, o: TrimOpts): PathData {
  let s = clamp01(num(o.start, 0))
  let e = clamp01(num(o.end, 1))
  if (s > e) [s, e] = [e, s]
  const off = num(o.offset, 0)
  const iA = Math.max(0, num(o.inset?.[0], 0))
  const iB = Math.max(0, num(o.inset?.[1], 0))
  if (e - s >= 1 - 1e-6 && iA === 0 && iB === 0) return path
  const m = measureOf(path)
  const out: SubPath[] = []
  if (o.mode === 'sequential') {
    const wrap = o.wrap ?? (m.closed.length > 0 && m.closed.every(Boolean))
    trimRange(m, 0, m.length, s, e, off, iA, iB, wrap, false, out)
  } else {
    for (let k = 0; k < path.subs.length; k += 1) {
      trimRange(m, m.subStarts[k], m.subLengths[k], s, e, off, iA, iB, o.wrap ?? m.closed[k], m.closed[k], out)
    }
  }
  return { subs: out, fillRule: path.fillRule }
}

function trimRange(
  m: Measure, base: number, L: number, s: number, e: number, off: number,
  iA: number, iB: number, wrap: boolean, closedContour: boolean, out: SubPath[]
): void {
  const Lp = Math.max(0, L - iA - iB)
  if (Lp <= 1e-9) return
  let a = iA + Lp * (s + off)
  let b = iA + Lp * (e + off)
  if (!wrap) {
    a = clamp(a, iA, iA + Lp)
    b = clamp(b, iA, iA + Lp)
    if (b - a > 1e-3) for (const sp of sliceSubs(m, base + a, base + b)) out.push(sp)
    return
  }
  const a2 = fmod(a - iA, Lp) + iA
  const b2 = a2 + (b - a)
  const endA = Math.min(b2, iA + Lp)
  const first = endA - a2 > 1e-3 ? sliceSubs(m, base + a2, base + endA) : []
  const second = b2 - Lp - iA > 1e-3 ? sliceSubs(m, base + iA, base + b2 - Lp) : []
  if (closedContour && iA === 0 && iB === 0 && first.length === 1 && second.length === 1 && !first[0].closed && !second[0].closed) {
    // 闭合轮廓跨过起点：两段在接缝处首尾相连，拼成一条（接缝处不出现端帽）
    out.push({ segs: first[0].segs.concat(second[0].segs), closed: false })
    return
  }
  for (const sp of first) out.push(sp)
  for (const sp of second) out.push(sp)
}

/** 流星 / 闪过：u = e(p)·(1+w)，窗口 [u−w, u] 裁到 [0,1]（manim passing flash） */
export function passingFlash(path: PathData, p: number, o: { width?: number; ease?: EaseSpec } = {}): PathData {
  const w = Math.max(1e-4, num(o.width, 0.1))
  const u = easeFn(o.ease ?? 'smooth', linear)(clamp01(p)) * (1 + w)
  const lo = Math.max(0, u - w)
  const hi = Math.min(1, u)
  if (hi - lo <= 1e-6) return { subs: [], fillRule: path.fillRule }
  return trimPath(path, { start: lo, end: hi, wrap: false })
}

// ───────────────────────────── 6. 虚线 ─────────────────────────────

/**
 * 虚线数组规范化（px）：单值 → [d,d]；dash ≥ 0（0 = 圆端帽点）、gap ≥ 0.1；全 0 或非法 → null（实线）。
 * 与 trim 组合时先 trim 再 setLineDash（虚线画在切片上）。
 */
export function normalizeDash(array: number | number[] | null | undefined, scale = 1): number[] | null {
  if (array == null) return null
  const src = Array.isArray(array) ? array : [array, array]
  const out = src.map((v) => Math.max(0, num(v, 0) * scale))
  if (!out.length || out.every((v) => v <= 0)) return null
  for (let i = 1; i < out.length; i += 2) out[i] = Math.max(0.1, out[i])
  return out.length % 2 ? out.concat(out) : out
}

/** 跑马灯：offset 线性前进；loopSec 给出时把速度量化到图案周期的整数倍，循环无缝 */
export function marchingDashOffset(dash: number[], tSec: number, speed: number, loopSec?: number): number {
  const period = dash.reduce((a, b) => a + b, 0)
  if (period <= 0) return 0
  let v = speed
  if (loopSec && loopSec > 0) {
    const laps = Math.round((speed * loopSec) / period)
    v = (laps * period) / loopSec
  }
  return -fmod(v * tSec, period)
}

// ───────────────────────────── 7. 多笔画描绘排程（vivus） ─────────────────────────────

export interface DrawScheduleOpts {
  /** delayed：错开起笔（缺省）；sync：一起画；oneByOne：一支笔匀速逐笔；scenario：items 显式给出 */
  mode?: 'delayed' | 'sync' | 'oneByOne' | 'scenario'
  /** delayed 的错开量（缺省 1/3，= vivus delay） */
  spread?: number
  /** 整个排程的时间扭曲（vivus animTimingFunction） */
  ease?: EaseSpec
  /** 每一笔内部的缓动 */
  strokeEase?: EaseSpec
  /** 排程占用的进度区间（缺省 0..1） */
  t0?: number
  t1?: number
  order?: 'document' | 'reverse'
  /** oneByOne 每笔附加的间隔长度 px（缺省 1） */
  gap?: number
  items?: Array<{ start: number; dur: number }>
}

/** 每一笔的 {start, dur}（占排程区间的比例；纯函数） */
export function scheduleStrokes(lengths: number[], o: DrawScheduleOpts = {}): Array<{ start: number; dur: number }> {
  const n = lengths.length
  const mode = o.mode ?? 'delayed'
  const rev = o.order === 'reverse'
  const order = Array.from({ length: n }, (_, i) => (rev ? n - 1 - i : i))
  const res = Array.from({ length: n }, () => ({ start: 0, dur: 1 }))
  if (mode === 'sync' || n === 0) return res
  if (mode === 'scenario') {
    return res.map((r, i) => {
      const it = o.items?.[i]
      return it ? { start: clamp01(num(it.start, 0)), dur: Math.max(1e-6, num(it.dur, 1)) } : r
    })
  }
  if (mode === 'oneByOne') {
    const gap = Math.max(0, num(o.gap, 1))
    const Ls = lengths.map((l) => Math.max(0, num(l, 0)) + gap)
    const total = Ls.reduce((a, b) => a + b, 0) || 1
    let cur = 0
    for (const i of order) {
      res[i] = { start: cur / total, dur: Ls[i] / total }
      cur += Ls[i]
    }
    return res
  }
  // delayed：只给可画的笔（长度 > 0）排号（vivus 把被忽略的路径也计数，是 bug）
  const spread = clamp(num(o.spread, 1 / 3), 0, 1)
  const drawable = order.filter((i) => num(lengths[i], 0) > 0)
  const nd = drawable.length
  drawable.forEach((i, r) => {
    res[i] = nd > 1 ? { start: (spread * r) / (nd - 1), dur: Math.max(1e-6, 1 - spread) } : { start: 0, dur: 1 }
  })
  return res
}

/**
 * 多笔画描绘：给每一笔的长度与进度 p，返回每笔的描绘量 q_i ∈ [0,1]（作 trim end 用；0 = 这一笔不画）。
 */
export function drawSchedule(subLengths: number[], p: number, o: DrawScheduleOpts = {}): number[] {
  const t0 = num(o.t0, 0)
  const t1 = num(o.t1, 1)
  const T = easeFn(o.ease ?? 'linear', linear)(clamp01(t1 > t0 ? (p - t0) / (t1 - t0) : p >= t1 ? 1 : 0))
  const se = easeFn(o.strokeEase ?? 'linear', linear)
  return scheduleStrokes(subLengths, o).map(({ start, dur }) => {
    const q = clamp01(dur > 0 ? (T - start) / dur : T >= start ? 1 : 0)
    return q <= 0 ? 0 : q >= 1 ? 1 : clamp01(se(q))
  })
}

/** 描完再填：每笔描完后填充透明度 0→1（vivus hacks「fill after draw」），fillDur 为排程比例 */
export function fillAfterOpacity(subLengths: number[], p: number, fillDur: number, o: DrawScheduleOpts = {}): number[] {
  const t0 = num(o.t0, 0)
  const t1 = num(o.t1, 1)
  const T = easeFn(o.ease ?? 'linear', linear)(clamp01(t1 > t0 ? (p - t0) / (t1 - t0) : 1))
  const fd = Math.max(1e-6, fillDur)
  return scheduleStrokes(subLengths, o).map(({ start, dur }) => clamp01((T - (start + dur)) / fd))
}

// ───────────────────────────── 9. 形状变形（morph） ─────────────────────────────

export interface MorphOpts {
  /** auto：结构相同就直接插值控制点，否则重采样；direct 强制直接（结构不同时退回 resample）；resample 强制重采样 */
  mode?: 'auto' | 'direct' | 'resample'
  /** 每个轮廓的采样点数（缺省按 spacing 自动，64..1024） */
  samples?: number
  /** 采样间距 px（缺省 4） */
  spacing?: number
  /** 多出来的子路径缩成哪个点：自身质心（缺省）/ 自身起点 / 对方最大轮廓的质心 */
  collapse?: 'centroid' | 'start' | 'partner'
  /** 中间帧用向心 Catmull-Rom 平滑（缺省 false = 多边形；点够密时看不出棱角） */
  smooth?: boolean
}

interface MorphRing {
  a: Pt[]
  b: Pt[]
  closed: boolean
}

/** morphPrepare 的结果（纯数据，可缓存复用；每帧只做 morphAt 的线性插值） */
export interface MorphPlan {
  kind: 'direct' | 'resample'
  a: PathData
  b: PathData
  rings: MorphRing[]
  smooth: boolean
}

function sameStructure(a: PathData, b: PathData): boolean {
  if (a.subs.length !== b.subs.length || !a.subs.length) return false
  for (let i = 0; i < a.subs.length; i += 1) {
    if (a.subs[i].closed !== b.subs[i].closed || a.subs[i].segs.length !== b.subs[i].segs.length) return false
  }
  return true
}

interface Contour {
  k: number
  len: number
  area: number
  closed: boolean
  weight: number
  segCount: number
}

function contoursOf(m: Measure): Contour[] {
  const out: Contour[] = []
  m.path.subs.forEach((sub, k) => {
    if (!sub.segs.length) return
    const len = m.subLengths[k]
    const area = subPathArea(sub)
    // 闭合按面积、开放按「同周长圆的面积」排序，二者量纲一致
    const weight = sub.closed ? Math.abs(area) : (len * len) / (4 * Math.PI)
    out.push({ k, len, area, closed: sub.closed, weight, segCount: sub.segs.length })
  })
  return out.sort((x, y) => y.weight - x.weight)
}

/** 按弧长把一条子路径重采样成 N 个区间：每段分到 ∝ 段长的点数，从段起点开始采 → 原顶点全部保留 */
function resampleContour(m: Measure, k: number, N: number, ring: boolean): Pt[] {
  const first = m.subFirst[k]
  const infos = m.segs.slice(first, first + m.path.subs[k].segs.length)
  const L = m.subLengths[k]
  const ideal = infos.map((i) => (L > 0 ? (N * i.len) / L : 0))
  const alloc = ideal.map((v, j) => (infos[j].len > 1e-9 ? Math.max(1, Math.round(v)) : 0))
  let diff = N - alloc.reduce((a, b) => a + b, 0)
  let guard = 4 * N + 8
  while (diff !== 0 && guard-- > 0) {
    let best = -1
    let score = -Infinity
    for (let j = 0; j < infos.length; j += 1) {
      if (infos[j].len <= 1e-9 || (diff < 0 && alloc[j] <= 1)) continue
      const sc = diff > 0 ? ideal[j] - alloc[j] : alloc[j] - ideal[j]
      if (sc > score) {
        score = sc
        best = j
      }
    }
    if (best < 0) break
    alloc[best] += diff > 0 ? 1 : -1
    diff += diff > 0 ? -1 : 1
  }
  const pts: Pt[] = []
  infos.forEach((info, j) => {
    for (let i = 0; i < alloc[j]; i += 1) pts.push(segPoint(info.g, m.segT(info, (info.len * i) / alloc[j], true)))
  })
  const start = infos[0]?.g.p0 ?? P(0, 0)
  const end = infos[infos.length - 1]?.g.p1 ?? start
  const want = ring ? N : N + 1
  if (!ring) pts.push(P(end.x, end.y))
  while (pts.length < want) pts.push(P(end.x, end.y))
  if (pts.length > want) pts.length = want
  return pts
}

function ringArea(pts: Pt[]): number {
  let a = 0
  for (let i = 0; i < pts.length; i += 1) {
    const p = pts[i]
    const q = pts[(i + 1) % pts.length]
    a += p.x * q.y - q.x * p.y
  }
  return a / 2
}

function meanPt(pts: Pt[]): Pt {
  let x = 0
  let y = 0
  for (const p of pts) {
    x += p.x
    y += p.y
  }
  return pts.length ? P(x / pts.length, y / pts.length) : P(0, 0)
}

/** 闭合环对齐：k* = argmin Σ|(a_i − cA) − (b_(i+k) − cB)|²；N > 256 先每 4 个粗搜再 ±4 精搜 */
function bestShift(a: Pt[], b: Pt[]): number {
  const N = a.length
  const ca = meanPt(a)
  const cb = meanPt(b)
  const ax = new Float64Array(N)
  const ay = new Float64Array(N)
  const bx = new Float64Array(N)
  const by = new Float64Array(N)
  for (let i = 0; i < N; i += 1) {
    ax[i] = a[i].x - ca.x
    ay[i] = a[i].y - ca.y
    bx[i] = b[i].x - cb.x
    by[i] = b[i].y - cb.y
  }
  const cost = (k: number): number => {
    let s = 0
    for (let i = 0; i < N; i += 1) {
      const j = (i + k) % N
      const dx = ax[i] - bx[j]
      const dy = ay[i] - by[j]
      s += dx * dx + dy * dy
    }
    return s
  }
  let best = 0
  let bestC = Infinity
  const step = N > 256 ? 4 : 1
  for (let k = 0; k < N; k += step) {
    const c = cost(k)
    if (c < bestC) {
      bestC = c
      best = k
    }
  }
  if (step > 1) {
    const c0 = best
    for (let d = -step; d <= step; d += 1) {
      const k = fmod(c0 + d, N)
      const c = cost(k)
      if (c < bestC) {
        bestC = c
        best = k
      }
    }
  }
  return best
}

function openCost(a: Pt[], b: Pt[], reversed: boolean): number {
  const ca = meanPt(a)
  const cb = meanPt(b)
  const n = a.length
  let s = 0
  for (let i = 0; i < n; i += 1) {
    const q = b[reversed ? n - 1 - i : i]
    const dx = a[i].x - ca.x - (q.x - cb.x)
    const dy = a[i].y - ca.y - (q.y - cb.y)
    s += dx * dx + dy * dy
  }
  return s
}

function collapsePoint(m: Measure, c: Contour, partnerLargest: Contour | undefined, pm: Measure, mode: MorphOpts['collapse']): Pt {
  if (mode === 'start') {
    const g = m.path.subs[c.k].segs[0]
    return P(g.p0.x, g.p0.y)
  }
  if (mode === 'partner' && partnerLargest) return pathCentroid({ subs: [pm.path.subs[partnerLargest.k]] })
  return pathCentroid({ subs: [m.path.subs[c.k]] })
}

const morphCache = new WeakMap<PathData, WeakMap<PathData, Map<string, MorphPlan>>>()

/** 准备 a → b 的变形（纯函数，按 (a, b 对象, 选项) 缓存） */
export function morphPrepare(a: PathData, b: PathData, o: MorphOpts = {}): MorphPlan {
  const key = `${o.mode ?? 'auto'}|${o.samples ?? ''}|${o.spacing ?? ''}|${o.collapse ?? ''}|${o.smooth ? 1 : 0}`
  let inner = morphCache.get(a)
  if (!inner) {
    inner = new WeakMap()
    morphCache.set(a, inner)
  }
  let plans = inner.get(b)
  if (!plans) {
    plans = new Map()
    inner.set(b, plans)
  }
  const hit = plans.get(key)
  if (hit) return hit
  const plan = buildMorph(a, b, o)
  if (plans.size > 16) plans.clear()
  plans.set(key, plan)
  return plan
}

function buildMorph(a: PathData, b: PathData, o: MorphOpts): MorphPlan {
  const smooth = !!o.smooth
  if (o.mode !== 'resample' && sameStructure(a, b)) return { kind: 'direct', a, b, rings: [], smooth }
  const ma = measureOf(a)
  const mb = measureOf(b)
  const ca = contoursOf(ma)
  const cb = contoursOf(mb)
  const spacing = Math.max(0.05, num(o.spacing, 4))
  const rings: MorphRing[] = []
  const n = Math.max(ca.length, cb.length)
  for (let i = 0; i < n; i += 1) {
    const A = ca[i]
    const B = cb[i]
    const closed = A && B ? A.closed && B.closed : (A ?? B).closed
    const maxLen = Math.max(A?.len ?? 0, B?.len ?? 0)
    let N = o.samples ? Math.round(o.samples) : Math.ceil(maxLen / spacing)
    N = clamp(N, 64, 1024)
    N = Math.max(N, A?.segCount ?? 0, B?.segCount ?? 0)
    const cnt = closed ? N : N + 1
    const ra = A ? resampleContour(ma, A.k, N, closed) : fillPts(collapsePoint(mb, B, ca[0], ma, o.collapse), cnt)
    let rb = B ? resampleContour(mb, B.k, N, closed) : fillPts(collapsePoint(ma, A, cb[0], mb, o.collapse), cnt)
    if (A && B) {
      if (closed) {
        // 绕向不同 → 反转 b 的环（保持 0 号点）
        if (Math.sign(ringArea(ra)) !== Math.sign(ringArea(rb)) && Math.abs(ringArea(rb)) > 1e-9) rb = [rb[0]].concat(rb.slice(1).reverse())
        const k = bestShift(ra, rb)
        if (k) rb = rb.slice(k).concat(rb.slice(0, k))
      } else if (openCost(ra, rb, true) < openCost(ra, rb, false)) {
        rb = rb.slice().reverse()
      }
    }
    rings.push({ a: ra, b: rb, closed })
  }
  return { kind: 'resample', a, b, rings, smooth }
}

function fillPts(p: Pt, n: number): Pt[] {
  return Array.from({ length: n }, () => P(p.x, p.y))
}

/** 取变形中间帧；t ≤ 0 原样返回 a、t ≥ 1 原样返回 b（首尾帧精确） */
export function morphAt(plan: MorphPlan, t: number): PathData {
  if (!(t > 0)) return plan.a
  if (t >= 1) return plan.b
  const fillRule = t < 0.5 ? plan.a.fillRule : plan.b.fillRule
  if (plan.kind === 'direct') {
    const subs = plan.a.subs.map((sa, i) => {
      const sb = plan.b.subs[i]
      const segs: Seg[] = []
      let prev = lerpPt(sa.segs[0].p0, sb.segs[0].p0, t)
      for (let j = 0; j < sa.segs.length; j += 1) {
        const ga = sa.segs[j]
        const gb = sb.segs[j]
        const p1 = lerpPt(ga.p1, gb.p1, t)
        if (ga.k === 'L' && gb.k === 'L') segs.push(lineSeg(prev, p1))
        else {
          const A = toCubic(ga)
          const B = toCubic(gb)
          segs.push(cubicSeg(prev, lerpPt(A.c1, B.c1, t), lerpPt(A.c2, B.c2, t), p1))
        }
        prev = p1
      }
      return { segs, closed: sa.closed }
    })
    return { subs, fillRule }
  }
  const subs: SubPath[] = []
  for (const r of plan.rings) {
    const pts = r.a.map((p, i) => lerpPt(p, r.b[i], t))
    const sp = plan.smooth ? catmullRom(pts, r.closed) : pathFromPoints(pts, r.closed)
    for (const s of sp.subs) subs.push(s)
  }
  return { subs, fillRule }
}

/** 一步到位：a → b 的第 u 帧（u 已缓动；计划按对象缓存） */
export function morphPath(a: PathData, b: PathData, u: number, o: MorphOpts = {}): PathData {
  if (!(u > 0)) return a
  if (u >= 1) return b
  return morphAt(morphPrepare(a, b, o), u)
}

// ───────────────────────────── 12. 样条 ─────────────────────────────

/**
 * 向心 Catmull-Rom（α = 0.5 缺省；0 均匀、1 弦长）：穿过每个点、段内不打圈、不出尖（Yuksel）。
 * 开放端点用幻影点 P(−1) = 2P0 − P1；传 tension 时改用均匀基数样条（three：T1 = tension·(P2−P0)）。
 */
export function catmullRom(pts: Pt[], closed = false, alpha = 0.5, tension?: number): PathData {
  const n = pts.length
  if (n < 2) return { subs: [] }
  if (n === 2 && !closed) return pathFromPoints(pts)
  const get = (i: number): Pt => {
    if (closed) return pts[fmod(i, n)]
    if (i < 0) return P(2 * pts[0].x - pts[1].x, 2 * pts[0].y - pts[1].y)
    if (i >= n) return P(2 * pts[n - 1].x - pts[n - 2].x, 2 * pts[n - 1].y - pts[n - 2].y)
    return pts[i]
  }
  const segs: Seg[] = []
  const count = closed ? n : n - 1
  for (let i = 0; i < count; i += 1) {
    const p0 = get(i - 1)
    const p1 = get(i)
    const p2 = get(i + 1)
    const p3 = get(i + 2)
    if (tension !== undefined) {
      const k = tension / 3
      segs.push(cubicSeg(p1, P(p1.x + k * (p2.x - p0.x), p1.y + k * (p2.y - p0.y)), P(p2.x - k * (p3.x - p1.x), p2.y - k * (p3.y - p1.y)), p2))
      continue
    }
    const d2 = (a: Pt, b: Pt): number => (b.x - a.x) ** 2 + (b.y - a.y) ** 2
    let dt0 = Math.pow(d2(p0, p1), alpha / 2)
    let dt1 = Math.pow(d2(p1, p2), alpha / 2)
    let dt2 = Math.pow(d2(p2, p3), alpha / 2)
    if (dt1 < 1e-4) dt1 = 1
    if (dt0 < 1e-4) dt0 = dt1
    if (dt2 < 1e-4) dt2 = dt1
    const t1x = ((p1.x - p0.x) / dt0 - (p2.x - p0.x) / (dt0 + dt1) + (p2.x - p1.x) / dt1) * dt1
    const t1y = ((p1.y - p0.y) / dt0 - (p2.y - p0.y) / (dt0 + dt1) + (p2.y - p1.y) / dt1) * dt1
    const t2x = ((p2.x - p1.x) / dt1 - (p3.x - p1.x) / (dt1 + dt2) + (p3.x - p2.x) / dt2) * dt1
    const t2y = ((p2.y - p1.y) / dt1 - (p3.y - p1.y) / (dt1 + dt2) + (p3.y - p2.y) / dt2) * dt1
    segs.push(cubicSeg(p1, P(p1.x + t1x / 3, p1.y + t1y / 3), P(p2.x - t2x / 3, p2.y - t2y / 3), p2))
  }
  return { subs: [{ segs, closed }] }
}

/** 弦长加权基数样条（Konva getControlPoints = MC Spline）；tension 缺省 0.4。开放两端为二次段 */
export function cardinal(pts: Pt[], tension = 0.4, closed = false): PathData {
  const n = pts.length
  if (n < 3) return pathFromPoints(pts, closed && n > 2)
  const hIn: Pt[] = []
  const hOut: Pt[] = []
  for (let i = 0; i < n; i += 1) {
    const p1 = pts[i]
    const p0 = closed ? pts[fmod(i - 1, n)] : pts[Math.max(0, i - 1)]
    const p2 = closed ? pts[fmod(i + 1, n)] : pts[Math.min(n - 1, i + 1)]
    const d01 = dist(p0, p1)
    const d12 = dist(p1, p2)
    const sum = d01 + d12
    const fa = sum > 0 ? (tension * d01) / sum : 0
    const fb = sum > 0 ? (tension * d12) / sum : 0
    hIn.push(P(p1.x - fa * (p2.x - p0.x), p1.y - fa * (p2.y - p0.y)))
    hOut.push(P(p1.x + fb * (p2.x - p0.x), p1.y + fb * (p2.y - p0.y)))
  }
  const segs: Seg[] = []
  const quad = (a: Pt, q: Pt, b: Pt): Seg => cubicSeg(a, lerpPt(a, q, 2 / 3), lerpPt(b, q, 2 / 3), b)
  if (closed) {
    for (let i = 0; i < n; i += 1) segs.push(cubicSeg(pts[i], hOut[i], hIn[(i + 1) % n], pts[(i + 1) % n]))
  } else {
    segs.push(quad(pts[0], hIn[1], pts[1]))
    for (let i = 1; i < n - 2; i += 1) segs.push(cubicSeg(pts[i], hOut[i], hIn[i + 1], pts[i + 1]))
    segs.push(quad(pts[n - 2], hOut[n - 2], pts[n - 1]))
  }
  return { subs: [{ segs, closed }] }
}

/** 自然三次样条（C²，插值；Thomas 算法 O(n)）。闭合时解循环三对角（Gauss–Seidel，对角占优收敛快） */
export function naturalSpline(pts: Pt[], closed = false): PathData {
  const n = pts.length
  if (n < 3) return pathFromPoints(pts, false)
  const segs: Seg[] = []
  if (closed) {
    const Dx = new Float64Array(n)
    const Dy = new Float64Array(n)
    for (let it = 0; it < 80; it += 1) {
      for (let i = 0; i < n; i += 1) {
        const a = fmod(i - 1, n)
        const b = (i + 1) % n
        Dx[i] = (3 * (pts[b].x - pts[a].x) - Dx[a] - Dx[b]) / 4
        Dy[i] = (3 * (pts[b].y - pts[a].y) - Dy[a] - Dy[b]) / 4
      }
    }
    for (let i = 0; i < n; i += 1) {
      const j = (i + 1) % n
      segs.push(cubicSeg(pts[i], P(pts[i].x + Dx[i] / 3, pts[i].y + Dy[i] / 3), P(pts[j].x - Dx[j] / 3, pts[j].y - Dy[j] / 3), pts[j]))
    }
    return { subs: [{ segs, closed: true }] }
  }
  const m = n - 1
  const solve = (K: number[]): Float64Array => {
    const a = new Float64Array(m)
    const b = new Float64Array(m)
    const c = new Float64Array(m)
    const r = new Float64Array(m)
    for (let i = 0; i < m; i += 1) {
      if (i === 0) {
        b[i] = 2
        c[i] = 1
        r[i] = K[0] + 2 * K[1]
      } else if (i === m - 1) {
        a[i] = 2
        b[i] = 7
        r[i] = 8 * K[m - 1] + K[m]
      } else {
        a[i] = 1
        b[i] = 4
        c[i] = 1
        r[i] = 4 * K[i] + 2 * K[i + 1]
      }
    }
    for (let i = 1; i < m; i += 1) {
      const w = a[i] / b[i - 1]
      b[i] -= w * c[i - 1]
      r[i] -= w * r[i - 1]
    }
    const h = new Float64Array(m)
    h[m - 1] = r[m - 1] / b[m - 1]
    for (let i = m - 2; i >= 0; i -= 1) h[i] = (r[i] - c[i] * h[i + 1]) / b[i]
    return h
  }
  const hx = solve(pts.map((p) => p.x))
  const hy = solve(pts.map((p) => p.y))
  for (let i = 0; i < m; i += 1) {
    const c1 = P(hx[i], hy[i])
    const c2 = i < m - 1 ? P(2 * pts[i + 1].x - hx[i + 1], 2 * pts[i + 1].y - hy[i + 1]) : P((pts[m].x + hx[m - 1]) / 2, (pts[m].y + hy[m - 1]) / 2)
    segs.push(cubicSeg(pts[i], c1, c2, pts[i + 1]))
  }
  return { subs: [{ segs, closed: false }] }
}

/** 均匀三次 B 样条（逼近型、C²；d3 basis）：开放时端点三重化让曲线从 P0 到 Pn；beta < 1 先做 bundle 拉直 */
export function bspline(pts: Pt[], closed = false, beta = 1): PathData {
  const n = pts.length
  if (n < 3) return pathFromPoints(pts, false)
  let src = pts
  if (!closed && beta < 1) {
    const p0 = pts[0]
    const pj = pts[n - 1]
    src = pts.map((p, i) => P(beta * p.x + (1 - beta) * (p0.x + (i / (n - 1)) * (pj.x - p0.x)), beta * p.y + (1 - beta) * (p0.y + (i / (n - 1)) * (pj.y - p0.y))))
  }
  const q = closed ? src : [src[0], src[0]].concat(src, [src[n - 1], src[n - 1]])
  const len = q.length
  const get = (i: number): Pt => (closed ? q[fmod(i, len)] : q[i])
  const segs: Seg[] = []
  const count = closed ? len : len - 3
  let prev: Pt | null = null
  for (let i = 0; i < count; i += 1) {
    const a = get(i - (closed ? 1 : 0))
    const b = get(i + (closed ? 0 : 1))
    const c = get(i + (closed ? 1 : 2))
    const d = get(i + (closed ? 2 : 3))
    const b0: Pt = prev ?? P((a.x + 4 * b.x + c.x) / 6, (a.y + 4 * b.y + c.y) / 6)
    const b1 = P((2 * b.x + c.x) / 3, (2 * b.y + c.y) / 3)
    const b2 = P((b.x + 2 * c.x) / 3, (b.y + 2 * c.y) / 3)
    const b3 = P((b.x + 4 * c.x + d.x) / 6, (b.y + 4 * c.y + d.y) / 6)
    if (dist(b0, b3) < 1e-12 && dist(b0, b1) < 1e-12) continue
    segs.push(near(b1, b0, 1e-9) && near(b2, b0, 1e-9) ? lineSeg(b0, b3) : cubicSeg(b0, b1, b2, b3))
    prev = b3
  }
  if (closed && segs.length) {
    // 首尾精确相接
    const s0 = segs[0].p0
    const last = segs[segs.length - 1]
    segs[segs.length - 1] = last.k === 'L' ? lineSeg(last.p0, s0) : cubicSeg(last.p0, last.c1, last.c2, s0)
  }
  return { subs: [{ segs, closed }] }
}

/** Chaikin 切角：每条边 → ¾/¼ 两点；开放路径保留首尾点。收敛到二次 B 样条 */
export function chaikinPoints(pts: Pt[], iterations = 3, closed = false): Pt[] {
  let cur = pts
  for (let it = 0; it < Math.min(8, Math.max(0, Math.round(iterations))); it += 1) {
    const n = cur.length
    if (n < 3) break
    const out: Pt[] = closed ? [] : [cur[0]]
    const edges = closed ? n : n - 1
    for (let i = 0; i < edges; i += 1) {
      const a = cur[i]
      const b = cur[(i + 1) % n]
      out.push(lerpPt(a, b, 0.25), lerpPt(a, b, 0.75))
    }
    if (!closed) out.push(cur[n - 1])
    cur = out
  }
  return cur
}

export function chaikin(pts: Pt[], iterations = 3, closed = false): PathData {
  return pathFromPoints(chaikinPoints(pts, iterations, closed), closed)
}

/** 单调三次（d3 monotoneX / Steffen 斜率）：数据折线不过冲。点须按 x 递增 */
export function monotoneX(pts: Pt[]): PathData {
  const n = pts.length
  if (n < 3) return pathFromPoints(pts)
  const sgn = (v: number): number => (v < 0 ? -1 : 1)
  const m = new Float64Array(n)
  for (let i = 1; i < n - 1; i += 1) {
    const h0 = pts[i].x - pts[i - 1].x
    const h1 = pts[i + 1].x - pts[i].x
    const s0 = h0 !== 0 ? (pts[i].y - pts[i - 1].y) / h0 : 0
    const s1 = h1 !== 0 ? (pts[i + 1].y - pts[i].y) / h1 : 0
    const p = h0 + h1 !== 0 ? (s0 * h1 + s1 * h0) / (h0 + h1) : 0
    m[i] = (sgn(s0) + sgn(s1)) * Math.min(Math.abs(s0), Math.abs(s1), 0.5 * Math.abs(p)) || 0
  }
  const end = (i0: number, i1: number, t: number): number => {
    const h = pts[i1].x - pts[i0].x
    return h ? (3 * (pts[i1].y - pts[i0].y)) / h / 2 - t / 2 : t
  }
  m[0] = end(0, 1, m[1])
  m[n - 1] = end(n - 2, n - 1, m[n - 2])
  const segs: Seg[] = []
  for (let i = 0; i < n - 1; i += 1) {
    const a = pts[i]
    const b = pts[i + 1]
    const dx = (b.x - a.x) / 3
    segs.push(cubicSeg(a, P(a.x + dx, a.y + dx * m[i]), P(b.x - dx, b.y - dx * m[i + 1]), b))
  }
  return { subs: [{ segs, closed: false }] }
}

/** 位姿到位姿的三次曲线：from/to = [x, y, 朝向°(0=上, 顺时针)]，handle = 句柄占距离比例（缺省 1/3） */
export function poseCurve(from: [number, number, number], to: [number, number, number], handle = 1 / 3): PathData {
  const S = P(from[0], from[1])
  const E = P(to[0], to[1])
  const d = handle * dist(S, E)
  const dir = (deg: number): Pt => P(Math.sin((deg * Math.PI) / 180), -Math.cos((deg * Math.PI) / 180))
  const ds = dir(from[2])
  const de = dir(to[2])
  return { subs: [{ segs: [cubicSeg(S, P(S.x + ds.x * d, S.y + ds.y * d), P(E.x - de.x * d, E.y - de.y * d), E)], closed: false }] }
}

/** 弧形飞行（Hero）：二次控制点 = mid + (corner − mid)·bend，向上飞时 corner = (to.x, from.y)，否则 (from.x, to.y) */
export function arcMotion(from: Pt, to: Pt, bend = 1): PathData {
  const mid = lerpPt(from, to, 0.5)
  const corner = to.y < from.y ? P(to.x, from.y) : P(from.x, to.y)
  const q = P(mid.x + (corner.x - mid.x) * bend, mid.y + (corner.y - mid.y) * bend)
  return { subs: [{ segs: [cubicSeg(from, lerpPt(from, q, 2 / 3), lerpPt(to, q, 2 / 3), to)], closed: false }] }
}

// ───────────────────────────── 13. 沿路径运动 ─────────────────────────────

export interface FollowOpts {
  /** 朝向路径切线（缺省 false → 返回 angle = 0） */
  orient?: boolean
  /** 朝向附加角（度；素材默认朝上时填 90） */
  offsetDeg?: number
  /** u 取模 1（闭合路径无缝循环） */
  loop?: boolean
  reverse?: boolean
  /** u 超出 [0,1]（回弹缓动）时沿端点切线外推（缺省 true），false = 夹紧 */
  extrapolate?: boolean
  /** 在路径局部坐标系里的偏移 px：[沿切线, 沿法线] */
  offset?: [number, number]
  /** 切线平滑窗口半宽 px（折线拐角处避免贴纸瞬间转向；建议 0.01·S），缺省 0 */
  smoothAngle?: number
}

/** 沿路径运动：u = 0..1 的长度比例（匀速；缓动 u 即变速）。angle 弧度（canvas 约定），tangent = 原始切线角 */
export function followPath(m: PathSampler, u: number, o: FollowOpts = {}): { x: number; y: number; angle: number; tangent: number } {
  const L = m.length
  let uu = num(u, 0)
  if (o.loop) uu = fmod(uu, 1)
  else if (o.extrapolate === false) uu = clamp01(uu)
  let s = uu * L
  if (o.reverse) s = L - s
  const smp = m.at(s)
  let ang = smp.angle
  const win = num(o.smoothAngle, 0)
  if (win > 0 && L > 0) {
    let cx = 0
    let cy = 0
    for (let i = -2; i <= 2; i += 1) {
      let si = s + (win * i) / 2
      si = o.loop ? fmod(si, L) : clamp(si, 0, L)
      const a = m.at(si).angle
      const w = 3 - Math.abs(i)
      cx += Math.cos(a) * w
      cy += Math.sin(a) * w
    }
    if (Math.hypot(cx, cy) > 1e-9) ang = Math.atan2(cy, cx)
  }
  if (o.reverse) ang += Math.PI
  let x = smp.x
  let y = smp.y
  if (o.offset) {
    const c = Math.cos(ang)
    const sn = Math.sin(ang)
    x += c * o.offset[0] - sn * o.offset[1]
    y += sn * o.offset[0] + c * o.offset[1]
  }
  return { x, y, angle: o.orient ? ang + (num(o.offsetDeg, 0) * Math.PI) / 180 : 0, tangent: ang }
}

// ───────────────────────────── 14. 文字沿路径 ─────────────────────────────

export interface PlaceOpts {
  /** 起点：路径总长的比例 u0（0..1，可动画 → 文字沿路径流动） */
  startOffset?: number
  align?: 'left' | 'center' | 'right'
  /** 字间距 px */
  letterSpacing?: number
  /** chord（缺省，紧弯处更稳）/ tangent / none */
  rotate?: 'chord' | 'tangent' | 'none'
  /** 超出路径：clip 隐藏（缺省）/ visible 沿端点切线外推 / wrap 绕回（闭合路径） */
  overflow?: 'clip' | 'visible' | 'wrap'
  /** 基线偏移 px，正 = 行进方向右手侧（向右走时是下方） */
  baselineShift?: number
}

export interface GlyphPlacement {
  x: number
  y: number
  /** 弧度 */
  angle: number
  visible: boolean
  /** 字形中心所在弧长 px */
  s: number
}

/**
 * 按字宽把字形排在路径上（Konva TextPath 算法）：字形中心落在路径上，绘制时
 * translate(x,y) rotate(angle) + textAlign 'center' / textBaseline 'middle'（并设 ctx.fontKerning = 'none'）。
 */
export function placeOnPath(m: PathSampler, advances: number[], o: PlaceOpts = {}): GlyphPlacement[] {
  const L = m.length
  const n = advances.length
  const ls = num(o.letterSpacing, 0)
  let W = 0
  for (const w of advances) W += Math.max(0, num(w, 0))
  W += Math.max(0, n - 1) * ls
  const u0 = num(o.startOffset, 0) * L
  let s = o.align === 'center' ? u0 + (L - W) / 2 : o.align === 'right' ? u0 + L - W : u0
  const overflow = o.overflow ?? 'clip'
  const shift = num(o.baselineShift, 0)
  const wrapS = (v: number): number => (overflow === 'wrap' && L > 0 ? fmod(v, L) : v)
  const out: GlyphPlacement[] = []
  for (let i = 0; i < n; i += 1) {
    const w = Math.max(0, num(advances[i], 0))
    let sc = s + w / 2
    let visible = true
    if (sc < 0 || sc > L) {
      if (overflow === 'wrap' && L > 0) sc = fmod(sc, L)
      else if (overflow !== 'visible') visible = false
    }
    const c = m.at(sc)
    let angle = 0
    if (o.rotate === 'tangent') angle = c.angle
    else if (o.rotate !== 'none') {
      const a = m.at(wrapS(sc - w / 2))
      const b = m.at(wrapS(sc + w / 2))
      angle = Math.hypot(b.x - a.x, b.y - a.y) > 1e-6 ? Math.atan2(b.y - a.y, b.x - a.x) : c.angle
    }
    out.push({ x: c.x - Math.sin(c.angle) * shift, y: c.y + Math.cos(c.angle) * shift, angle, visible, s: sc })
    s += w + ls
  }
  return out
}

// ───────────────────────────── 11. 路径修改器 ─────────────────────────────

function tAtLength(g: Seg, len: number, s: number): number {
  if (len <= 0) return 0
  if (g.k === 'L') return clamp01(s / len)
  const lut = buildLut(g, len)
  const t = lutT(lut, s)
  return t > 0 && t < 1 ? refineT(g, lut, t, s) : t
}

export interface RoundOpts {
  /** 圆角半径 px */
  radius: number
  /** 按顶点序号给半径（覆盖 radius；星形尖角 / 凹角分开用） */
  radiusAt?: (vertex: number) => number
  /** 0 = 倒角直线，1 = 正圆弧（缺省），1.2–1.4 = 更紧的「类超椭圆」角 */
  roundness?: number
  /** 共享边最多被一侧圆角吃掉的比例（缺省 0.5） */
  edgeLimit?: number
  /** 夹角接近平角（差值 < minAngle°）时不处理（缺省 5） */
  minAngle?: number
}

/**
 * 真圆角（fillet）：顶点 C 处内角 θ，切点距离 Lt = r/tan(θ/2)（受 edgeLimit 限制时反推 r），
 * 转角 φ = π − θ，按 ≤90° 分成 ceil(φ/(π/2)) 段三次，句柄 = roundness·4/3·tan(φ段/4)·r。
 * 曲线边上切点按弧长求，句柄沿真实切线 → 圆角与曲线 G1 相接。
 */
export function roundCorners(path: PathData, o: RoundOpts): PathData {
  return { subs: path.subs.map((s) => roundSub(s, o)), fillRule: path.fillRule }
}

function roundSub(sub: SubPath, o: RoundOpts): SubPath {
  const segs = sub.segs.filter((g) => segLength(g) > 1e-9)
  const n = segs.length
  const closed = sub.closed
  if (n < 2) return sub
  const lens = segs.map(segLength)
  const edgeLimit = clamp(num(o.edgeLimit, 0.5), 0, 1)
  const minAng = (clamp(num(o.minAngle, 5), 0, 90) * Math.PI) / 180
  const roundness = Math.max(0, num(o.roundness, 1))
  const cut0 = new Float64Array(n)
  const cut1 = new Float64Array(n)
  const corner: Array<{ r: number; theta: number } | null> = new Array(n).fill(null)
  for (let i = closed ? 0 : 1; i < n; i += 1) {
    const iin = (i - 1 + n) % n
    const r = Math.max(0, o.radiusAt ? num(o.radiusAt(i), 0) : num(o.radius, 0))
    if (r <= 0) continue
    const tin = segTangent(segs[iin], 1)
    const w = segTangent(segs[i], 0)
    const theta = Math.acos(clamp(-tin.x * w.x - tin.y * w.y, -1, 1))
    if (theta > Math.PI - minAng || theta < 1e-3) continue
    const kin = !closed && iin === 0 ? 1 : edgeLimit
    const kout = !closed && i === n - 1 ? 1 : edgeLimit
    let Lt = r / Math.tan(theta / 2)
    let rr = r
    const lim = Math.min(kin * lens[iin], kout * lens[i])
    if (Lt > lim) {
      Lt = lim
      rr = Lt * Math.tan(theta / 2)
    }
    if (Lt <= 1e-9) continue
    cut1[iin] = Lt
    cut0[i] = Lt
    corner[i] = { r: rr, theta }
  }
  const pieces: Array<Seg | null> = []
  const startPt: Pt[] = []
  const endPt: Pt[] = []
  const startDir: Pt[] = []
  const endDir: Pt[] = []
  for (let i = 0; i < n; i += 1) {
    const g = segs[i]
    let t0 = cut0[i] > 0 ? tAtLength(g, lens[i], cut0[i]) : 0
    let t1 = cut1[i] > 0 ? tAtLength(g, lens[i], lens[i] - cut1[i]) : 1
    if (t1 < t0) t0 = t1 = (t0 + t1) / 2
    const piece = t1 - t0 > 1e-9 ? segRange(g, t0, t1) : null
    pieces.push(piece)
    startPt.push(piece ? piece.p0 : segPoint(g, t0))
    endPt.push(piece ? piece.p1 : startPt[i])
    startDir.push(segTangent(g, t0))
    endDir.push(segTangent(g, t1))
  }
  const out: Seg[] = []
  for (let i = 0; i < n; i += 1) {
    const pc = pieces[i]
    if (pc) out.push(pc)
    const j = (i + 1) % n
    if (!closed && j === 0) break
    const c = corner[j]
    if (c) filletSegs(endPt[i], endDir[i], startPt[j], startDir[j], segs[j].p0, c.r, c.theta, roundness, out)
    else if (!near(endPt[i], startPt[j], 1e-9)) out.push(lineSeg(endPt[i], startPt[j]))
  }
  return { segs: out, closed }
}

function filletSegs(T1: Pt, d1: Pt, T2: Pt, d2: Pt, C: Pt, r: number, theta: number, roundness: number, out: Seg[]): void {
  if (roundness <= 0) {
    out.push(lineSeg(T1, T2))
    return
  }
  const phi = Math.PI - theta
  const pieces = Math.max(1, Math.ceil(phi / HALF_PI - 1e-9))
  const h = roundness * (4 / 3) * Math.tan(phi / (4 * pieces)) * r
  if (pieces === 1) {
    out.push(cubicSeg(T1, P(T1.x + d1.x * h, T1.y + d1.y * h), P(T2.x - d2.x * h, T2.y - d2.y * h), T2))
    return
  }
  // 多段：圆心按直线边的理想构造（C + 角平分线·r/sin(θ/2)）
  let bx = -d1.x + d2.x
  let by = -d1.y + d2.y
  const bl = Math.hypot(bx, by) || 1
  bx /= bl
  by /= bl
  const k = r / Math.sin(theta / 2)
  const O = P(C.x + bx * k, C.y + by * k)
  const sgn = d1.x * d2.y - d1.y * d2.x >= 0 ? 1 : -1
  const a0 = Math.atan2(T1.y - O.y, T1.x - O.x)
  let prev = T1
  let prevDir = d1
  for (let j = 1; j <= pieces; j += 1) {
    const a = a0 + (sgn * phi * j) / pieces
    const end = j === pieces ? T2 : P(O.x + r * Math.cos(a), O.y + r * Math.sin(a))
    const endDir = j === pieces ? d2 : P(-sgn * Math.sin(a), sgn * Math.cos(a))
    out.push(cubicSeg(prev, P(prev.x + prevDir.x * h, prev.y + prevDir.y * h), P(end.x - endDir.x * h, end.y - endDir.y * h), end))
    prev = end
    prevDir = endDir
  }
}

/** 锚点均值（Lottie pucker/bloat 的中心） */
function anchorMean(path: PathData): Pt {
  let x = 0
  let y = 0
  let n = 0
  for (const sub of path.subs) {
    for (const g of sub.segs) {
      x += g.p0.x
      y += g.p0.y
      n += 1
    }
    const last = sub.segs[sub.segs.length - 1]
    if (last && !sub.closed) {
      x += last.p1.x
      y += last.p1.y
      n += 1
    }
  }
  return n ? P(x / n, y / n) : P(0, 0)
}

/**
 * 收缩 / 膨胀（Lottie pb，amount −1..1）：锚点 v' = v + (c−v)·k，句柄 q' = q − (c−q)·k。
 * 直线先升为「句柄落在锚点上」的三次段，否则直线永远不会弯。k>0 花瓣状膨胀，k<0 尖刺状收缩。
 */
export function puckerBloat(path: PathData, amount: number): PathData {
  const k = num(amount, 0)
  if (!k) return path
  const c = anchorMean(path)
  const mv = (v: Pt): Pt => P(v.x + (c.x - v.x) * k, v.y + (c.y - v.y) * k)
  const mh = (q: Pt): Pt => P(q.x - (c.x - q.x) * k, q.y - (c.y - q.y) * k)
  return {
    subs: path.subs.map((sub) => {
      const segs: Seg[] = []
      let prev: Pt | null = null
      for (const g of sub.segs) {
        const p0: Pt = prev ?? mv(g.p0)
        const p1 = mv(g.p1)
        const c1 = g.k === 'C' ? g.c1 : g.p0
        const c2 = g.k === 'C' ? g.c2 : g.p1
        segs.push(cubicSeg(p0, mh(c1), mh(c2), p1))
        prev = p1
      }
      return { segs, closed: sub.closed }
    }),
    fillRule: path.fillRule
  }
}

/**
 * 锯齿 / 波浪（Lottie zig-zag）：每段按弧长插入 ridges 个点，全局点号 m 交替 ±size 沿法线位移；
 * 锚点用相邻两段法线的平均；闭合轮廓总点数为奇数时最后一个插入点不位移（避免接缝折角）。
 */
export function zigzag(path: PathData, o: { size: number; ridges?: number; smooth?: boolean }): PathData {
  const size = num(o.size, 0)
  const ridges = Math.max(0, Math.round(num(o.ridges, 5)))
  if (!size) return path
  const subs: SubPath[] = []
  for (const sub of path.subs) {
    const segs = sub.segs.filter((g) => segLength(g) > 1e-9)
    if (!segs.length) continue
    const closed = sub.closed
    const pts: Array<{ p: Pt; n: Pt; t: Pt; h: number }> = []
    segs.forEach((g, j) => {
      const len = segLength(g)
      const spacing = len / (ridges + 1)
      // 锚点
      const tOut = segTangent(g, 0)
      const prevG = j > 0 ? segs[j - 1] : closed ? segs[segs.length - 1] : null
      const tIn = prevG ? segTangent(prevG, 1) : tOut
      let ax = tIn.x + tOut.x
      let ay = tIn.y + tOut.y
      const al = Math.hypot(ax, ay)
      if (al < 1e-9) {
        ax = tOut.x
        ay = tOut.y
      } else {
        ax /= al
        ay /= al
      }
      const prevSpacing = prevG ? segLength(prevG) / (ridges + 1) : spacing
      pts.push({ p: g.p0, n: P(-ay, ax), t: P(ax, ay), h: (spacing + prevSpacing) / 4 })
      const lut = g.k === 'C' ? buildLut(g, len) : null
      for (let r = 1; r <= ridges; r += 1) {
        const s = (len * r) / (ridges + 1)
        const t = g.k === 'L' || !lut ? s / len : lutT(lut, s)
        const tg = segTangent(g, t)
        pts.push({ p: segPoint(g, t), n: P(-tg.y, tg.x), t: tg, h: spacing / 2 })
      }
    })
    if (!closed) {
      const g = segs[segs.length - 1]
      const tg = segTangent(g, 1)
      pts.push({ p: g.p1, n: P(-tg.y, tg.x), t: tg, h: segLength(g) / (ridges + 1) / 2 })
    }
    const total = pts.length
    const moved = pts.map((q, m) => {
      const zero = closed && total % 2 === 1 && m === total - 1
      const d = zero ? 0 : (m % 2 === 0 ? 1 : -1) * size
      return { p: P(q.p.x + q.n.x * d, q.p.y + q.n.y * d), t: q.t, h: q.h }
    })
    if (!o.smooth) {
      subs.push(...pathFromPoints(moved.map((q) => q.p), closed).subs)
      continue
    }
    const out: Seg[] = []
    const cnt = closed ? total : total - 1
    for (let i = 0; i < cnt; i += 1) {
      const a = moved[i]
      const b = moved[(i + 1) % total]
      out.push(cubicSeg(a.p, P(a.p.x + a.t.x * a.h, a.p.y + a.t.y * a.h), P(b.p.x - b.t.x * b.h, b.p.y - b.t.y * b.h), b.p))
    }
    subs.push({ segs: out, closed })
  }
  return { subs, fillRule: path.fillRule }
}

/**
 * 通用变形（Remotion warpPath）：把每段反复对半细分到弦长 ≤ threshold（缺省 1% 包围盒），
 * 再把锚点和两个控制点都送进 fn。fn 必须是纯函数。
 */
export function warpPath(path: PathData, fn: (p: Pt) => Pt, threshold?: number): PathData {
  const b = pathBBox(path)
  const thr = Math.max(0.25, num(threshold, 0.01 * Math.max(b.w, b.h)))
  const subs = path.subs.map((sub) => {
    const pieces: Seg[] = []
    const split = (g: Seg, depth: number): void => {
      if (depth >= 10 || dist(g.p0, g.p1) <= thr) {
        pieces.push(g)
        return
      }
      const [l, r] = splitSeg(g, 0.5)
      split(l, depth + 1)
      split(r, depth + 1)
    }
    for (const g of sub.segs) split(g, 0)
    return { segs: mapSegs(pieces, fn), closed: sub.closed }
  })
  return { subs, fillRule: path.fillRule }
}

/** 扭转：绕 c 旋转 angle·(1 − d/dmax)（中心转得最多，外缘不动） */
export function twistPath(path: PathData, angleDeg: number, center?: Pt): PathData {
  const b = pathBBox(path)
  const c = center ?? boxCenter(b)
  const dmax = Math.max(dist(c, P(b.x, b.y)), dist(c, P(b.x + b.w, b.y)), dist(c, P(b.x, b.y + b.h)), dist(c, P(b.x + b.w, b.y + b.h)), 1e-9)
  const ang = (num(angleDeg, 0) * Math.PI) / 180
  if (!ang) return path
  return warpPath(path, (p) => {
    const a = ang * (1 - Math.min(1, dist(c, p) / dmax))
    const cs = Math.cos(a)
    const sn = Math.sin(a)
    const dx = p.x - c.x
    const dy = p.y - c.y
    return P(c.x + dx * cs - dy * sn, c.y + dx * sn + dy * cs)
  })
}

export interface WiggleOpts {
  /** 位移幅度 px */
  size: number
  /** 每「单位长度 unit」的采样点数（缺省 40 个 / S） */
  detail?: number
  /** 时间频率（次/秒）；0 = 静态抖动（Graphite jitter） */
  freq?: number
  /** 相邻点相关度 0..1（越大越平滑） */
  correlation?: number
  seed?: number
  smooth?: boolean
  alongNormals?: boolean
  /** 长度单位（px，通常 = S），detail 按它换算 */
  unit?: number
}

/**
 * 噪声抖动（AE Wiggle Paths）：按弧长重采样，δ_i = size·noise(i·(1−corr)·0.37, t·freq) 沿法线位移。
 * 闭合轮廓在噪声空间里走一个圆（simplex3），首尾无缝；t 为秒，闭式可随意跳帧。
 */
export function wigglePath(path: PathData, o: WiggleOpts, tSec = 0): PathData {
  const size = num(o.size, 0)
  if (!size) return path
  const m = measureOf(path)
  const unit = Math.max(1e-6, num(o.unit, 1080))
  const detail = Math.max(1, num(o.detail, 40))
  const step = (1 - clamp(num(o.correlation, 0.5), 0, 0.98)) * 0.37
  const z = tSec * num(o.freq, 1)
  const along = o.alongNormals !== false
  const base = seedOf(o.seed ?? 0)
  const subs: SubPath[] = []
  path.subs.forEach((sub, k) => {
    const L = m.subLengths[k]
    if (L <= 1e-9) return
    const closed = sub.closed
    const M = Math.max(8, Math.round((L / unit) * detail))
    const seed = mixSeed(base, k)
    const R = (M * step) / TAU
    const pts: Pt[] = []
    const cnt = closed ? M : M + 1
    for (let i = 0; i < cnt; i += 1) {
      const smp = m.sample(m.subStarts[k] + (L * i) / M)
      const nz = (s: number): number => {
        if (!closed) return simplex2(s, i * step, z)
        const a = (TAU * i) / M
        return simplex3(s, R * Math.cos(a), R * Math.sin(a), z)
      }
      if (along) {
        const d = size * nz(seed)
        pts.push(P(smp.x + smp.nx * d, smp.y + smp.ny * d))
      } else pts.push(P(smp.x + size * nz(seed), smp.y + size * nz(seed + 1)))
    }
    const sp = o.smooth === false ? pathFromPoints(pts, closed) : catmullRom(pts, closed)
    subs.push(...sp.subs)
  })
  return { subs, fillRule: path.fillRule }
}

/** 多边形顶点去重（相邻重合点） */
function dedupe(pts: Pt[], closed: boolean): Pt[] {
  const out: Pt[] = []
  for (const p of pts) if (!out.length || !near(out[out.length - 1], p, 1e-7)) out.push(p)
  if (closed && out.length > 1 && near(out[0], out[out.length - 1], 1e-7)) out.pop()
  return out
}

function offsetRing(pts: Pt[], closed: boolean, d: number, sgn: number, join: 'miter' | 'round' | 'bevel', miterLimit: number): Pt[] {
  const n = pts.length
  const edges = closed ? n : n - 1
  const nx = new Float64Array(edges)
  const ny = new Float64Array(edges)
  const tx = new Float64Array(edges)
  const ty = new Float64Array(edges)
  for (let e = 0; e < edges; e += 1) {
    const a = pts[e]
    const b = pts[(e + 1) % n]
    const l = dist(a, b) || 1
    tx[e] = (b.x - a.x) / l
    ty[e] = (b.y - a.y) / l
    // 外法线 = sgn·(ty, −tx)（sgn = 主轮廓绕向；洞的绕向相反 → 自动收缩）
    nx[e] = sgn * ty[e]
    ny[e] = -sgn * tx[e]
  }
  const out: Pt[] = []
  if (!closed) out.push(P(pts[0].x + nx[0] * d, pts[0].y + ny[0] * d))
  const first = closed ? 0 : 1
  const last = closed ? n - 1 : n - 2
  for (let v = first; v <= last; v += 1) {
    const e1 = (v - 1 + edges) % edges
    const e2 = v % edges
    const p = pts[v]
    const A = P(p.x + nx[e1] * d, p.y + ny[e1] * d)
    const B = P(p.x + nx[e2] * d, p.y + ny[e2] * d)
    const cr = tx[e1] * ty[e2] - ty[e1] * tx[e2]
    const dot = nx[e1] * nx[e2] + ny[e1] * ny[e2]
    const convex = d * sgn * cr > 1e-12
    const den = 1 + dot
    if (!convex) {
      if (den > 1e-6) out.push(P(p.x + (d * (nx[e1] + nx[e2])) / den, p.y + (d * (ny[e1] + ny[e2])) / den))
      else out.push(A, B)
      continue
    }
    if (join === 'round') {
      const a1 = Math.atan2(A.y - p.y, A.x - p.x)
      const sweep = Math.atan2(nx[e1] * ny[e2] - ny[e1] * nx[e2], dot)
      const steps = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 12)))
      for (let i = 0; i <= steps; i += 1) {
        const a = a1 + (sweep * i) / steps
        out.push(P(p.x + Math.abs(d) * Math.cos(a), p.y + Math.abs(d) * Math.sin(a)))
      }
    } else if (join === 'miter' && den > 1e-6 && Math.sqrt(2 / den) <= miterLimit) {
      out.push(P(p.x + (d * (nx[e1] + nx[e2])) / den, p.y + (d * (ny[e1] + ny[e2])) / den))
    } else out.push(A, B)
  }
  if (!closed) out.push(P(pts[n - 1].x + nx[edges - 1] * d, pts[n - 1].y + ny[edges - 1] * d))
  return out
}

/**
 * 几何偏移（放大 / 缩小轮廓）：展平后每条边沿外法线平移 amount px；凹角取交点，凸角按 join 连接
 * （miter 超过 miterLimit 退化为 bevel；round = 以原顶点为心的圆弧）。amount > 0 总是向外长，洞随之收缩。
 * 局限：大幅内缩产生的自交小环没有清理。
 */
export function offsetPath(path: PathData, o: { amount: number; join?: 'miter' | 'round' | 'bevel'; miterLimit?: number; tolerance?: number }): PathData {
  const d = num(o.amount, 0)
  if (!d) return path
  const rings = flattenPath(path, num(o.tolerance, 0.25))
  let sgn = 1
  let best = -1
  for (const r of rings) {
    const a = ringArea(r.pts)
    if (Math.abs(a) > best) {
      best = Math.abs(a)
      sgn = a < 0 ? -1 : 1
    }
  }
  const subs: SubPath[] = []
  for (const r of rings) {
    const closed = r.closed
    const pts = dedupe(r.pts, closed)
    if (pts.length < (closed ? 3 : 2)) continue
    const off = offsetRing(pts, closed, d, sgn, o.join ?? 'miter', Math.max(1, num(o.miterLimit, 4)))
    subs.push(...pathFromPoints(off, closed).subs)
  }
  return { subs, fillRule: path.fillRule }
}

/** 描边轮廓化（solidify stroke）：两侧各偏移 width/2 拼成可填充的轮廓；开放路径按 cap 封口 */
export function outlineStroke(path: PathData, o: { width: number; join?: 'miter' | 'round' | 'bevel'; cap?: 'butt' | 'round' | 'square'; miterLimit?: number }): PathData {
  const hw = Math.abs(num(o.width, 0)) / 2
  if (!hw) return { subs: [], fillRule: 'nonzero' }
  const join = o.join ?? 'miter'
  const ml = Math.max(1, num(o.miterLimit, 4))
  const subs: SubPath[] = []
  for (const r of flattenPath(path, 0.25)) {
    const pts = dedupe(r.pts, r.closed)
    if (pts.length < 2) continue
    if (r.closed && pts.length >= 3) {
      const s = ringArea(pts) < 0 ? -1 : 1
      subs.push(...pathFromPoints(offsetRing(pts, true, hw, s, join, ml), true).subs)
      subs.push(...pathFromPoints(offsetRing(pts, true, -hw, s, join, ml).reverse(), true).subs)
      continue
    }
    const left = offsetRing(pts, false, -hw, 1, join, ml)
    const right = offsetRing(pts, false, hw, 1, join, ml)
    const ring: Pt[] = left.slice()
    const cap = (end: Pt, dir: Pt, from: Pt, to: Pt): void => {
      if (o.cap === 'round') {
        const a0 = Math.atan2(from.y - end.y, from.x - end.x)
        for (let i = 1; i < 12; i += 1) {
          const a = a0 + (Math.PI * i) / 12
          ring.push(P(end.x + hw * Math.cos(a), end.y + hw * Math.sin(a)))
        }
      } else if (o.cap === 'square') {
        ring.push(P(from.x + dir.x * hw, from.y + dir.y * hw), P(to.x + dir.x * hw, to.y + dir.y * hw))
      }
    }
    const n = pts.length
    const te = P(pts[n - 1].x - pts[n - 2].x, pts[n - 1].y - pts[n - 2].y)
    const tl = Math.hypot(te.x, te.y) || 1
    cap(pts[n - 1], P(te.x / tl, te.y / tl), left[left.length - 1], right[right.length - 1])
    for (let i = right.length - 1; i >= 0; i -= 1) ring.push(right[i])
    const ts = P(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
    const sl = Math.hypot(ts.x, ts.y) || 1
    cap(pts[0], P(ts.x / sl, ts.y / sl), right[0], left[0])
    subs.push(...pathFromPoints(ring, true).subs)
  }
  return { subs, fillRule: 'nonzero' }
}

/** 镜像：关于过 center、方向角 angle°（0 = 竖直线 → 左右翻转）的直线反射；keepOriginal 时与原路径合并 */
export function mirrorPath(path: PathData, o: { angle?: number; center?: Pt; offset?: number; keepOriginal?: boolean } = {}): PathData {
  const th = (num(o.angle, 0) * Math.PI) / 180
  const n = P(Math.cos(th), Math.sin(th))
  const c0 = o.center ?? boxCenter(pathBBox(path))
  const off = num(o.offset, 0)
  const c = P(c0.x + n.x * off, c0.y + n.y * off)
  const mirrored = reversePath(transformPath(path, (p) => {
    const k = 2 * ((p.x - c.x) * n.x + (p.y - c.y) * n.y)
    return P(p.x - k * n.x, p.y - k * n.y)
  }))
  return o.keepOriginal === false ? mirrored : { subs: path.subs.concat(mirrored.subs), fillRule: path.fillRule }
}

/** 用样条重新平滑锚点（smooth 修改器） */
export function smoothPath(path: PathData, kind: 'catmullRom' | 'cardinal' | 'natural' | 'bspline' | 'chaikin' = 'catmullRom', o: { tension?: number; iterations?: number } = {}): PathData {
  const subs: SubPath[] = []
  for (const sub of path.subs) {
    if (!sub.segs.length) continue
    const pts = dedupe(sub.segs.map((g) => g.p0).concat(sub.closed ? [] : [sub.segs[sub.segs.length - 1].p1]), sub.closed)
    const c = sub.closed && pts.length >= 3
    const sp =
      kind === 'cardinal' ? cardinal(pts, num(o.tension, 0.4), c)
        : kind === 'natural' ? naturalSpline(pts, c)
          : kind === 'bspline' ? bspline(pts, c)
            : kind === 'chaikin' ? chaikin(pts, num(o.iterations, 3), c)
              : catmullRom(pts, c)
    subs.push(...sp.subs)
  }
  return { subs, fillRule: path.fillRule }
}

type ParamMeta = { def: number | string | boolean; len?: boolean; min?: number; max?: number; doc: string }

/** 修改器目录（AI 可读）。len:true 的参数单位是短边 S 的比例 */
export const MODIFIER_TYPES: Record<string, { label: string; doc: string; params: Record<string, ParamMeta> }> = {
  round: {
    label: '圆角',
    doc: '真圆角：把尖角换成半径 radius 的圆弧（roundness 0 = 倒角，1 = 圆，>1 更紧）。别名 roundCorners。',
    params: {
      radius: { def: 0.02, len: true, min: 0, doc: '圆角半径（S 比例）' },
      roundness: { def: 1, min: 0, max: 2, doc: '0 倒角直线 · 1 正圆弧 · 1.2–1.4 类超椭圆' },
      edgeLimit: { def: 0.5, min: 0, max: 1, doc: '一条边最多被一个圆角吃掉的比例' },
      minAngle: { def: 5, min: 0, max: 90, doc: '接近直线（差值小于此角度°）的顶点不处理' }
    }
  },
  puckerBloat: {
    label: '收缩膨胀',
    doc: 'amount > 0 膨胀成花瓣，< 0 收缩成尖刺（−1..1，Lottie 同款）。',
    params: { amount: { def: 0, min: -1, max: 1, doc: '−1 收缩 … 1 膨胀' } }
  },
  zigzag: {
    label: '锯齿波浪',
    doc: '沿路径加锯齿：size 幅度、ridges 每段的齿数；smooth:true 变成波浪线。',
    params: {
      size: { def: 0.02, len: true, doc: '齿高（S 比例）' },
      ridges: { def: 5, min: 0, max: 200, doc: '每段插入的齿数' },
      smooth: { def: false, doc: 'true = 圆滑波浪' }
    }
  },
  twist: {
    label: '扭转',
    doc: '绕中心扭转 angle°，中心转得最多、外缘不动。',
    params: {
      angle: { def: 30, min: -3600, max: 3600, doc: '扭转角（度）' },
      centerX: { def: 0.5, min: 0, max: 1, doc: '中心 x（包围盒比例）' },
      centerY: { def: 0.5, min: 0, max: 1, doc: '中心 y（包围盒比例）' }
    }
  },
  wiggle: {
    label: '噪声抖动',
    doc: '手绘感的「活」线条：沿法线按噪声抖动，freq 次/秒（0 = 静态），可随意跳帧。',
    params: {
      size: { def: 0.01, len: true, min: 0, doc: '抖动幅度（S 比例）' },
      detail: { def: 40, min: 1, max: 400, doc: '每个短边长度的采样点数' },
      freq: { def: 1, min: 0, max: 30, doc: '抖动频率（次/秒）' },
      correlation: { def: 0.5, min: 0, max: 0.98, doc: '相邻点相关度，越大越平滑' },
      seed: { def: 0, doc: '随机种子' },
      smooth: { def: true, doc: '用曲线连接（false = 折线）' },
      alongNormals: { def: true, doc: '只沿法线抖动（false = 自由方向）' }
    }
  },
  offset: {
    label: '偏移轮廓',
    doc: '整体外扩（amount > 0）或内缩（< 0），join 控制拐角：miter / round / bevel。',
    params: {
      amount: { def: 0.01, len: true, doc: '偏移距离（S 比例）' },
      join: { def: 'miter', doc: 'miter | round | bevel' },
      miterLimit: { def: 4, min: 1, max: 100, doc: '尖角长度上限（超过改为 bevel）' }
    }
  },
  mirror: {
    label: '镜像',
    doc: '关于过中心的直线镜像（angle 0 = 左右翻转，90 = 上下翻转），keepOriginal 保留原图形。',
    params: {
      angle: { def: 0, doc: '镜像线方向（度，0 = 竖直线）' },
      offset: { def: 0, len: true, doc: '镜像线沿法线平移（S 比例）' },
      keepOriginal: { def: true, doc: '是否保留原路径' }
    }
  },
  warp: {
    label: '整体变形',
    doc: 'kind: wave 波浪 / flag 旗帜 / bulge 鼓起 / pinch 收捏 / arc 拱形 / twist 扭转；amount 强度。',
    params: {
      kind: { def: 'wave', doc: 'wave | flag | bulge | pinch | arc | twist' },
      amount: { def: 0.02, doc: 'wave/flag：振幅（S 比例）；bulge/pinch：−1..1；arc：弯曲 −1..1；twist：角度°' },
      wavelength: { def: 0.2, len: true, min: 0.001, doc: '波长（S 比例，wave/flag）' },
      phase: { def: 0, doc: '相位（周期数）' },
      speed: { def: 0, doc: '波浪流动速度（周期/秒）' },
      axis: { def: 'x', doc: 'wave 沿 x 或 y 方向起伏' },
      radius: { def: 0.5, min: 0.01, max: 2, doc: 'bulge/pinch 影响半径（包围盒半对角线比例）' }
    }
  },
  smooth: {
    label: '平滑',
    doc: '把锚点重新连成平滑曲线：kind catmullRom（穿过各点）/ bspline（更柔）/ chaikin / natural / cardinal。',
    params: {
      kind: { def: 'catmullRom', doc: 'catmullRom | cardinal | natural | bspline | chaikin' },
      tension: { def: 0.4, min: 0, max: 1, doc: 'cardinal 张力' },
      iterations: { def: 3, min: 1, max: 8, doc: 'chaikin 迭代次数' }
    }
  },
  reverse: { label: '反向', doc: '反转路径方向（改变描边生长 / 沿路径运动的起点方向）。', params: {} },
  transform: {
    label: '变换',
    doc: '平移 x/y（S 比例）、旋转 rotate°、缩放 scale（绕包围盒中心）。',
    params: {
      x: { def: 0, len: true, doc: '平移 x（S 比例）' },
      y: { def: 0, len: true, doc: '平移 y（S 比例）' },
      rotate: { def: 0, doc: '旋转（度，顺时针）' },
      scale: { def: 1, min: 0, doc: '缩放' }
    }
  }
}

const MOD_ALIAS: Record<string, string> = { roundCorners: 'round', rounded: 'round', pb: 'puckerBloat', zigZag: 'zigzag', offsetPath: 'offset', jitter: 'wiggle', wigglePath: 'wiggle', mirrorPath: 'mirror' }

/** 编辑距离最近的若干个名字（给 AI 的「你是不是想写…」提示） */
export function nearestNames(input: string, names: string[], count = 3): string[] {
  const a = String(input).toLowerCase()
  const lev = (b: string): number => {
    const row = Array.from({ length: b.length + 1 }, (_, j) => j)
    for (let i = 1; i <= a.length; i += 1) {
      let prev = row[0]
      row[0] = i
      for (let j = 1; j <= b.length; j += 1) {
        const tmp = row[j]
        row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
        prev = tmp
      }
    }
    return row[b.length]
  }
  return names
    .map((n) => ({ n, d: lev(n.toLowerCase()) - (n.toLowerCase().includes(a) || a.includes(n.toLowerCase()) ? 2 : 0) }))
    .sort((x, y) => x.d - y.d)
    .slice(0, count)
    .map((x) => x.n)
}

const ANIMATED_VALUE_KEYS = ['keys', 'wave', 'param', 'wiggle', 'noise', 'rand', 'stagger', 'cycle', 'pick', 'add']

/** 通用参数校验（shapes.ts 也用）：未知参数、类型不符、越界 → 中文提示 */
export function paramIssues(where: string, params: Record<string, unknown>, meta: Record<string, ParamMeta>, skip: string[] = ['type']): string[] {
  const out: string[] = []
  for (const [k, v] of Object.entries(params)) {
    if (skip.includes(k)) continue
    const m = meta[k]
    if (!m) {
      const near = nearestNames(k, Object.keys(meta))
      out.push(`${where}：没有参数「${k}」${near.length ? `，可用：${Object.keys(meta).join(', ')}` : ''}`)
      continue
    }
    if (v === undefined || v === null) continue
    // MotionDoc 的属性值写法（关键帧 / 摆动 / 参数绑定…）：解释器逐帧求成常量，这里不查类型
    if (typeof v === 'object' && !Array.isArray(v) && ANIMATED_VALUE_KEYS.some((a) => a in v)) continue
    if (typeof m.def === 'number') {
      if (Array.isArray(v) && v.every((x) => typeof x === 'number')) continue
      if (typeof v !== 'number' || !Number.isFinite(v)) {
        out.push(`${where}：参数 ${k} 应是数字（${m.doc}），收到 ${JSON.stringify(v)}`)
        continue
      }
      if (m.min !== undefined && v < m.min) out.push(`${where}：参数 ${k} = ${v} 小于下限 ${m.min}（${m.doc}）`)
      if (m.max !== undefined && v > m.max) out.push(`${where}：参数 ${k} = ${v} 大于上限 ${m.max}（${m.doc}）`)
    } else if (typeof m.def === 'boolean') {
      if (typeof v !== 'boolean') out.push(`${where}：参数 ${k} 应是 true/false（${m.doc}）`)
    } else if (typeof v !== 'string') out.push(`${where}：参数 ${k} 应是字符串（${m.doc}）`)
  }
  return out
}

/** 修改器数组校验 → 中文提示（空数组 = 没问题） */
export function modifierIssues(mods: unknown): string[] {
  if (mods === undefined || mods === null) return []
  if (!Array.isArray(mods)) return ['modifiers 应是数组，例如 [{"type":"round","radius":0.02}]']
  const out: string[] = []
  mods.forEach((m, i) => {
    const where = `modifiers[${i}]`
    if (!m || typeof m !== 'object' || Array.isArray(m)) {
      out.push(`${where} 应是对象，例如 {"type":"zigzag","size":0.01}`)
      return
    }
    const rec = m as Record<string, unknown>
    const t = typeof rec.type === 'string' ? rec.type : ''
    const type = MOD_ALIAS[t] ?? t
    const meta = MODIFIER_TYPES[type]
    if (!meta) {
      out.push(`${where}：未知修改器类型「${t || '(缺 type)'}」，可选：${Object.keys(MODIFIER_TYPES).join(', ')}（最接近：${nearestNames(t, Object.keys(MODIFIER_TYPES)).join(', ')}）`)
      return
    }
    out.push(...paramIssues(`${where}(${type})`, rec, meta.params, ['type', 'enabled']))
  })
  return out
}

export interface ModifierEnv {
  /** 秒（wiggle / warp 流动用） */
  t?: number
  seed?: number
  /** len 参数的单位 px（通常 = S）；缺省 1 = 参数已是 px */
  unit?: number
}

const modCache = new WeakMap<PathData, Map<string, PathData>>()

function isTimeDependent(mods: Array<Record<string, unknown>>): boolean {
  return mods.some((m) => {
    const t = MOD_ALIAS[String(m.type)] ?? m.type
    return (t === 'wiggle' && num(m.freq, 1) !== 0) || (t === 'warp' && num(m.speed, 0) !== 0)
  })
}

/**
 * 依次应用修改器（在 trim 之前）。未知类型跳过（用 modifierIssues 报给 AI）。
 * 与时间无关的修改器链按 (路径对象, 参数, unit) 缓存。
 */
export function applyModifiers(path: PathData, mods: Array<{ type: string;[k: string]: unknown }>, env: ModifierEnv = {}): PathData {
  if (!Array.isArray(mods) || !mods.length) return path
  const unit = num(env.unit, 1)
  const list = mods.filter((m) => m && typeof m === 'object' && m.enabled !== false) as Array<Record<string, unknown>>
  const timed = isTimeDependent(list)
  let key = ''
  if (!timed) {
    key = `${unit}|${env.seed ?? ''}|${JSON.stringify(list)}`
    const hit = modCache.get(path)?.get(key)
    if (hit) return hit
  }
  let p = path
  for (const m of list) p = applyOne(p, m, unit, env)
  if (!timed) {
    let c = modCache.get(path)
    if (!c) {
      c = new Map()
      modCache.set(path, c)
    }
    if (c.size > 32) c.clear()
    c.set(key, p)
  }
  return p
}

function applyOne(p: PathData, m: Record<string, unknown>, unit: number, env: ModifierEnv): PathData {
  const type = MOD_ALIAS[String(m.type)] ?? String(m.type)
  const L = (k: string, d: number): number => num(m[k], d) * unit
  switch (type) {
    case 'round':
      return roundCorners(p, { radius: L('radius', 0.02), roundness: num(m.roundness, 1), edgeLimit: num(m.edgeLimit, 0.5), minAngle: num(m.minAngle, 5) })
    case 'puckerBloat':
      return puckerBloat(p, clamp(num(m.amount, 0), -1, 1))
    case 'zigzag':
      return zigzag(p, { size: L('size', 0.02), ridges: num(m.ridges, 5), smooth: m.smooth === true })
    case 'twist': {
      const b = pathBBox(p)
      return twistPath(p, num(m.angle, 30), P(b.x + b.w * num(m.centerX, 0.5), b.y + b.h * num(m.centerY, 0.5)))
    }
    case 'wiggle': {
      const seed = m.seed !== undefined ? mixSeed(seedOf(env.seed ?? 0), seedOf(m.seed)) : seedOf(env.seed ?? 0)
      return wigglePath(p, {
        size: L('size', 0.01), detail: num(m.detail, 40), freq: num(m.freq, 1), correlation: num(m.correlation, 0.5),
        seed, smooth: m.smooth !== false, alongNormals: m.alongNormals !== false, unit: unit > 1 ? unit : 1080
      }, num(env.t, 0))
    }
    case 'offset': {
      const j = m.join === 'round' || m.join === 'bevel' ? m.join : 'miter'
      return offsetPath(p, { amount: L('amount', 0.01), join: j, miterLimit: num(m.miterLimit, 4) })
    }
    case 'mirror':
      return mirrorPath(p, { angle: num(m.angle, 0), offset: L('offset', 0), keepOriginal: m.keepOriginal !== false })
    case 'warp':
      return warpPreset(p, m, unit, num(env.t, 0))
    case 'smooth': {
      const k = String(m.kind ?? 'catmullRom') as 'catmullRom' | 'cardinal' | 'natural' | 'bspline' | 'chaikin'
      return smoothPath(p, k, { tension: num(m.tension, 0.4), iterations: num(m.iterations, 3) })
    }
    case 'reverse':
      return reversePath(p)
    case 'transform': {
      let q = p
      const s = num(m.scale, 1)
      if (s !== 1) q = scalePath(q, s)
      const r = num(m.rotate, 0)
      if (r) q = rotatePath(q, (r * Math.PI) / 180)
      const dx = L('x', 0)
      const dy = L('y', 0)
      return dx || dy ? translatePath(q, dx, dy) : q
    }
    default:
      return p
  }
}

/** warp 修改器的预设（全部是 (x, y, t) 的纯函数） */
function warpPreset(p: PathData, m: Record<string, unknown>, unit: number, tSec: number): PathData {
  const kind = String(m.kind ?? 'wave')
  const b = pathBBox(p)
  const c = boxCenter(b)
  const amt = num(m.amount, kind === 'wave' || kind === 'flag' ? 0.02 : 0.3)
  if (!amt) return p
  if (kind === 'twist') return twistPath(p, amt)
  if (kind === 'bulge' || kind === 'pinch') {
    const a = clamp(kind === 'pinch' ? -Math.abs(amt) : amt, -1, 1)
    const R = Math.max(1e-6, num(m.radius, 0.5) * Math.hypot(b.w, b.h))
    return warpPath(p, (q) => {
      const dx = q.x - c.x
      const dy = q.y - c.y
      const r = Math.hypot(dx, dy)
      if (r >= R || r < 1e-12) return q
      const k = 1 + a * (1 - (r / R) ** 2)
      return P(c.x + dx * k, c.y + dy * k)
    })
  }
  if (kind === 'arc') {
    const bend = clamp(amt, -1, 1)
    const span = bend * Math.PI
    if (Math.abs(span) < 1e-6 || b.w < 1e-9) return p
    const R = b.w / span
    return warpPath(p, (q) => {
      const th = (q.x - c.x) / R
      const rr = R - (q.y - c.y)
      return P(c.x + rr * Math.sin(th), c.y + R - rr * Math.cos(th))
    })
  }
  const A = amt * unit
  const lam = Math.max(1e-6, num(m.wavelength, 0.2) * unit)
  const ph = num(m.phase, 0) + num(m.speed, 0) * tSec
  const alongY = m.axis === 'y'
  return warpPath(p, (q) => {
    if (kind === 'flag') {
      const k = b.w > 1e-9 ? (q.x - b.x) / b.w : 0
      return P(q.x, q.y + A * k * Math.sin(TAU * ((q.x - b.x) / lam - ph)))
    }
    return alongY ? P(q.x + A * Math.sin(TAU * (q.y / lam + ph)), q.y) : P(q.x, q.y + A * Math.sin(TAU * (q.x / lam + ph)))
  }, Math.min(lam / 8, 0.01 * Math.max(b.w, b.h) + 1))
}
