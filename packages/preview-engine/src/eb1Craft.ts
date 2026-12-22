/**
 * 手作画材：视频效果 fx-eb1-、动效 eb1-、贴纸 pk-eb1-、转场 tr-eb1- 共用一套笔触，
 * 让四个窗口里的元件放在一起是同一种「干净、软、手作」的样子：
 * 蜡笔线条（主线 + 毛边 + 纸纹断点）、手绘小涂鸦（爱心 / 星 / 小花 / 螺旋 / 太阳 / 笑脸 / 云 / 音符 / 水滴 / 灯泡…）、
 * 线条抖动（boil：每秒换 8 次手抖，手绘动画感）、和纸胶带、胶片漏光、灰尘划痕、柔光斑。
 *
 * 和「人像排版」刻意分开：这里没有粗斜体、色块卡片、立体倾斜、巨字和机械的时间动画，颜色都是低饱和的。
 * 只用 canvas 2D，不 import 引擎其它模块；坐标是调用方当前变换下的单位（像素、贴纸单位都行）。
 */

type Ctx = CanvasRenderingContext2D
export type CraftPt = [number, number]
export type CraftStrokes = CraftPt[][]

const TAU = Math.PI * 2
const c01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)

/** 确定性伪随机 0..1 */
export function craftHash(i: number, s = 0): number {
  const x = Math.sin(i * 127.1 + s * 311.7 + 0.37) * 43758.5453
  return x - Math.floor(x)
}

/** 线条抖动的种子：每 1/fps 秒换一次，三组轮换（手绘动画里的 boil） */
export function boilSeed(t: number, fps = 8): number {
  return Math.floor(Math.max(0, t) * fps) % 3
}

/** 给一条线加手抖：沿线低频起伏，amp = 最大偏移 */
export function wobblePts(pts: CraftPt[], amp: number, seed = 1): CraftPt[] {
  if (amp <= 0 || pts.length < 2) return pts
  const a = craftHash(seed, 1) * TAU
  const b = craftHash(seed, 2) * TAU
  return pts.map(([x, y], i) => [
    x + amp * (Math.sin(i * 0.37 + a) * 0.65 + Math.sin(i * 0.11 + b) * 0.35),
    y + amp * (Math.cos(i * 0.29 + b) * 0.65 + Math.sin(i * 0.17 + a) * 0.35)
  ])
}

export function wobbleStrokes(strokes: CraftStrokes, amp: number, seed = 1): CraftStrokes {
  return amp <= 0 ? strokes : strokes.map((pts, i) => wobblePts(pts, amp, seed * 7 + i))
}

function lenOf(pts: CraftPt[]): number {
  let L = 0
  for (let i = 1; i < pts.length; i += 1) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
  return L
}

/** 一条线的前 u（0..1，按长度）段 */
function headOf(pts: CraftPt[], u: number): CraftPt[] {
  if (u >= 1) return pts
  const want = lenOf(pts) * c01(u)
  const out: CraftPt[] = [pts[0]]
  let acc = 0
  for (let i = 1; i < pts.length; i += 1) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    if (acc + d >= want) {
      const f = d > 0 ? (want - acc) / d : 0
      out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f])
      return out
    }
    acc += d
    out.push(pts[i])
  }
  return out
}

/** 一条线从 u（0..1，按长度）开始的后半段（转场「擦掉」用） */
function tailOf(pts: CraftPt[], u: number): CraftPt[] {
  if (u <= 0) return pts
  const L = lenOf(pts)
  const skip = L * c01(u)
  let acc = 0
  for (let i = 1; i < pts.length; i += 1) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    if (acc + d >= skip) {
      const f = d > 0 ? (skip - acc) / d : 0
      const p: CraftPt = [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f]
      return [p, ...pts.slice(i)]
    }
    acc += d
  }
  return []
}

export type InkOpt = {
  /** 蜡笔质感：主线略透 + 两道错开的毛边细线 + 断续的纸纹亮点 */
  crayon?: boolean
  /** 先垫一道更宽的颜色（白线压在亮画面上也看得清），如 'rgba(20,22,26,0.3)' */
  under?: string
  /** 纸纹断点的颜色（默认半透明白；白线时自动换成浅灰） */
  grain?: string
  seed?: number
  /** 从 from（0..1，按总长度）开始画：转场「擦掉」用，默认 0 */
  from?: number
}

function tracePath(c: Ctx, pts: CraftPt[]): void {
  c.beginPath()
  c.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i += 1) c.lineTo(pts[i][0], pts[i][1])
}

function isWhite(color: string): boolean {
  const s = color.trim().toLowerCase()
  return s === '#fff' || s === '#ffffff' || s === 'white' || s.startsWith('#fffff') || s.startsWith('rgba(255,255,255')
}

function inkOne(c: Ctx, pts: CraftPt[], color: string, lw: number, o: InkOpt): void {
  if (pts.length < 2) return
  const a0 = c.globalAlpha
  if (o.under) {
    tracePath(c, pts)
    c.strokeStyle = o.under
    c.lineWidth = lw + Math.max(2, lw * 0.9)
    c.stroke()
  }
  if (!o.crayon) {
    tracePath(c, pts)
    c.strokeStyle = color
    c.lineWidth = lw
    c.stroke()
    return
  }
  tracePath(c, pts)
  c.strokeStyle = color
  c.globalAlpha = a0 * 0.9
  c.lineWidth = lw
  c.stroke()
  const edges: Array<[number, number, number, number]> = [
    [lw * 0.24, -lw * 0.2, 0.5, 0.5],
    [-lw * 0.22, lw * 0.18, 0.42, 0.42]
  ]
  for (const [dx, dy, w, a] of edges) {
    c.save()
    c.translate(dx, dy)
    tracePath(c, pts)
    c.globalAlpha = a0 * a
    c.lineWidth = lw * w
    c.stroke()
    c.restore()
  }
  // 纸纹断点：蜡笔压不实的地方透出纸
  tracePath(c, pts)
  c.globalAlpha = a0 * 0.5
  c.strokeStyle = o.grain ?? (isWhite(color) ? 'rgba(200,196,190,0.9)' : 'rgba(255,255,255,0.75)')
  c.lineWidth = Math.max(0.6, lw * 0.26)
  c.setLineDash([Math.max(0.6, lw * 0.18), Math.max(1.2, lw * 0.95)])
  c.lineDashOffset = (o.seed ?? 0) * lw * 0.7
  c.stroke()
  c.setLineDash([])
  c.globalAlpha = a0
}

/**
 * 按顺序一笔笔画出来：u 0..1 是整组笔画的总进度（按长度分配）。返回笔尖位置（画完返回最后一点；没画返回 null）。
 */
export function inkStrokes(c: Ctx, strokes: CraftStrokes, u: number, color: string, lw: number, o: InkOpt = {}): CraftPt | null {
  const lens = strokes.map(lenOf)
  const total = lens.reduce((a, b) => a + b, 0)
  const from = c01(o.from ?? 0)
  if (total <= 0 || u <= from) return null
  let start = from * total
  let left = c01(u) * total
  let tip: CraftPt | null = null
  c.save()
  c.lineCap = 'round'
  c.lineJoin = 'round'
  for (let i = 0; i < strokes.length; i += 1) {
    const L = lens[i]
    if (left <= 0) break
    let part = left >= L ? strokes[i] : headOf(strokes[i], left / L)
    if (start > 0) {
      part = start >= L ? [] : tailOf(part, start / Math.max(1e-6, lenOf(part)))
      start -= L
    }
    left -= L
    if (part.length >= 2) {
      inkOne(c, part, color, lw, o)
      tip = part[part.length - 1]
    }
  }
  c.restore()
  return tip
}

/** 闭合路径（涂鸦里要填色的那几种：爱心 / 星 / 云 / 水滴 / 灯泡）：沿第一笔描一条可 fill 的路径 */
export function strokePath(c: Ctx, pts: CraftPt[]): void {
  if (pts.length < 2) return
  tracePath(c, pts)
  c.closePath()
}

// ── 手绘小涂鸦 ─────────────────────────────────────────────────────────

export type DoodleKind =
  | 'heart'
  | 'star'
  | 'sparkle'
  | 'flower'
  | 'swirl'
  | 'sun'
  | 'smile'
  | 'cloud'
  | 'note'
  | 'drop'
  | 'rays'
  | 'loop'
  | 'bulb'
  | 'leaf'
  | 'arrow'

export const DOODLE_OPTIONS: Array<[string, string]> = [
  ['heart', '小爱心'],
  ['star', '小星星'],
  ['sparkle', '闪光'],
  ['flower', '小花'],
  ['smile', '笑脸'],
  ['swirl', '螺旋'],
  ['none', '不画']
]

function ring(x: number, y: number, rx: number, ry: number, a0: number, a1: number, n = 32): CraftPt[] {
  const out: CraftPt[] = []
  for (let i = 0; i <= n; i += 1) {
    const a = a0 + ((a1 - a0) * i) / n
    out.push([x + Math.cos(a) * rx, y + Math.sin(a) * ry])
  }
  return out
}

/**
 * 一个涂鸦的笔画（以 (x,y) 为中心，s ≈ 外框边长）。起笔落笔都故意错开一点，像手画的。
 */
export function doodle(kind: DoodleKind, x: number, y: number, s: number): CraftStrokes {
  const r = s / 2
  switch (kind) {
    case 'heart': {
      const k = s / 34
      const pts: CraftPt[] = []
      for (let i = 0; i <= 56; i += 1) {
        const t = (i / 56) * TAU * 1.04
        const px = 16 * Math.sin(t) ** 3
        const py = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))
        pts.push([x + px * k, y + (py + 2) * k])
      }
      return [pts]
    }
    case 'star': {
      const pts: CraftPt[] = []
      for (let i = 0; i <= 10; i += 1) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5
        const rr = i % 2 === 0 ? r : r * 0.44
        pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr])
      }
      pts.push([x + Math.cos(-Math.PI / 2 + 0.2) * r * 0.9, y + Math.sin(-Math.PI / 2 + 0.2) * r * 0.9])
      return [pts]
    }
    case 'sparkle': {
      const pts: CraftPt[] = []
      const tips: CraftPt[] = [
        [x, y - r],
        [x + r * 0.8, y],
        [x, y + r],
        [x - r * 0.8, y]
      ]
      for (let q = 0; q < 4; q += 1) {
        const p0 = tips[q]
        const p1 = tips[(q + 1) % 4]
        const cx = x + (p0[0] + p1[0] - 2 * x) * 0.1
        const cy = y + (p0[1] + p1[1] - 2 * y) * 0.1
        for (let i = q === 0 ? 0 : 1; i <= 8; i += 1) {
          const t = i / 8
          const u = 1 - t
          pts.push([u * u * p0[0] + 2 * u * t * cx + t * t * p1[0], u * u * p0[1] + 2 * u * t * cy + t * t * p1[1]])
        }
      }
      return [pts]
    }
    case 'flower': {
      // 五瓣圆花瓣（花边圆）+ 花心
      const petals: CraftPt[] = []
      for (let i = 0; i <= 100; i += 1) {
        const a = -Math.PI / 2 + (i / 100) * TAU * 1.02
        const rr = r * (0.5 + 0.5 * Math.abs(Math.sin(2.5 * (a + Math.PI / 2))) ** 0.7)
        petals.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr])
      }
      return [petals, ring(x, y, r * 0.22, r * 0.22, 0, TAU * 1.05, 20)]
    }
    case 'swirl': {
      const pts: CraftPt[] = []
      const turns = 2.4
      for (let i = 0; i <= 80; i += 1) {
        const u = i / 80
        const a = u * TAU * turns
        pts.push([x + Math.cos(a) * r * u, y + Math.sin(a) * r * u * 0.92])
      }
      return [pts]
    }
    case 'sun': {
      const out: CraftStrokes = [ring(x, y, r * 0.42, r * 0.42, -Math.PI / 2, Math.PI * 1.55, 28)]
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * TAU - Math.PI / 2
        out.push([
          [x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62],
          [x + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.95]
        ])
      }
      return out
    }
    case 'smile':
      return [
        ring(x, y, r, r * 0.96, -Math.PI / 2, Math.PI * 1.56, 40),
        [
          [x - r * 0.34, y - r * 0.3],
          [x - r * 0.32, y - r * 0.08]
        ],
        [
          [x + r * 0.32, y - r * 0.3],
          [x + r * 0.34, y - r * 0.08]
        ],
        ring(x, y + r * 0.02, r * 0.52, r * 0.46, Math.PI * 0.18, Math.PI * 0.84, 18)
      ]
    case 'cloud': {
      const pts: CraftPt[] = []
      for (let i = 0; i <= 72; i += 1) {
        const a = Math.PI * 0.9 + (i / 72) * TAU * 1.02
        const top = Math.sin(a) < 0
        const bump = top ? 1 + 0.2 * Math.abs(Math.sin(a * 3.5)) : 1
        pts.push([x + Math.cos(a) * r * bump, y + Math.sin(a) * r * 0.55 * bump + (top ? 0 : -r * 0.08)])
      }
      return [pts]
    }
    case 'note': {
      const hx = x - r * 0.28
      const hy = y + r * 0.52
      const head = ring(hx, hy, r * 0.3, r * 0.21, 0, TAU * 1.05, 22).map(([px, py]): CraftPt => {
        // 音符头往右上歪一点
        const dx = px - hx
        const dy = py - hy
        const a = -0.45
        return [hx + dx * Math.cos(a) - dy * Math.sin(a), hy + dx * Math.sin(a) + dy * Math.cos(a)]
      })
      const sx = hx + r * 0.27
      return [
        head,
        [
          [sx, hy - r * 0.08],
          [sx + r * 0.02, y - r * 0.92]
        ],
        [
          [sx + r * 0.02, y - r * 0.92],
          [sx + r * 0.32, y - r * 0.62],
          [sx + r * 0.55, y - r * 0.4],
          [sx + r * 0.42, y - r * 0.12]
        ]
      ]
    }
    case 'drop': {
      const pts: CraftPt[] = []
      for (let i = 0; i <= 48; i += 1) {
        const a = (i / 48) * TAU
        pts.push([x + r * 0.62 * Math.sin(a) * Math.abs(Math.sin(a / 2)) ** 1.4, y - r * Math.cos(a) * 0.98 + r * 0.06])
      }
      return [pts]
    }
    case 'rays': {
      const out: CraftStrokes = []
      for (let i = -1; i <= 1; i += 1) {
        const a = -Math.PI / 2 + i * 0.55
        out.push([
          [x + Math.cos(a) * r * 0.22, y + Math.sin(a) * r * 0.22],
          [x + Math.cos(a) * r, y + Math.sin(a) * r]
        ])
      }
      return out
    }
    case 'loop':
      return [loopLine(x - s / 2, y, s, s / 6)]
    case 'bulb': {
      // 玻璃泡从左下起笔绕过顶到右下，再收成灯口回到起点（第一笔闭合，可以填色）
      const globe = ring(x, y - r * 0.18, r * 0.62, r * 0.62, Math.PI * 0.72, Math.PI * 2.28, 40)
      return [
        [...globe, [x + r * 0.24, y + r * 0.52], [x - r * 0.24, y + r * 0.52], globe[0]],
        [
          [x - r * 0.24, y + r * 0.66],
          [x + r * 0.24, y + r * 0.66]
        ],
        [
          [x - r * 0.18, y + r * 0.8],
          [x + r * 0.18, y + r * 0.8]
        ],
        [
          [x - r * 0.16, y + r * 0.1],
          [x - r * 0.06, y - r * 0.12],
          [x + r * 0.04, y + r * 0.1],
          [x + r * 0.14, y - r * 0.12]
        ]
      ]
    }
    case 'leaf': {
      // 两道弧围成的叶子 + 叶脉
      const left = ring(x + r * 0.9, y, r * 1.25, r * 1.05, Math.PI * 0.72, Math.PI * 1.28, 14)
      const right = ring(x - r * 0.9, y, r * 1.25, r * 1.05, -Math.PI * 0.28, Math.PI * 0.28, 14)
      return [
        [...left, ...right],
        [
          [x, y + r * 0.95],
          [x + r * 0.04, y - r * 0.55]
        ]
      ]
    }
    case 'arrow':
      return [
        [
          [x - r, y + r * 0.2],
          [x - r * 0.4, y - r * 0.25],
          [x + r * 0.3, y - r * 0.25],
          [x + r * 0.9, y + r * 0.05]
        ],
        [
          [x + r * 0.45, y - r * 0.32],
          [x + r * 0.92, y + r * 0.05],
          [x + r * 0.42, y + r * 0.34]
        ]
      ]
    default:
      return []
  }
}

/**
 * 连笔圈圈线（长摆线）：从 x0 起宽 w、圈高约 h，圈数按宽高比自动定（每个圈约 2.4 个 h 宽）。
 * 手写标题下面那一道「写顺手了」的线。
 */
export function loopLine(x0: number, y: number, w: number, h: number): CraftPt[] {
  const n = Math.max(2, Math.round(w / Math.max(1, h * 2.4)))
  const R = w / (TAU * n)
  const dx = Math.max(R * 1.5, h * 0.42)
  const steps = 40 * n
  const pts: CraftPt[] = []
  for (let i = 0; i <= steps; i += 1) {
    const th = (i / steps) * TAU * n
    // 圈高带一点起伏，不像机器画的
    pts.push([x0 + R * th - dx * Math.sin(th), y + (h / 2) * Math.cos(th) * (0.7 + 0.3 * Math.sin(i * 0.05))])
  }
  return pts
}

/** 手绘圆角框（两圈，起笔落笔错开），返回两笔 */
export function sketchBox(x: number, y: number, w: number, h: number, r: number, seed = 1): CraftStrokes {
  const one = (inset: number, sd: number, startShift: number): CraftPt[] => {
    const rr = Math.max(0, Math.min(r, w / 2, h / 2))
    const pts: CraftPt[] = []
    const corners: Array<[number, number, number]> = [
      [x + w - rr, y + rr, -Math.PI / 2],
      [x + w - rr, y + h - rr, 0],
      [x + rr, y + h - rr, Math.PI / 2],
      [x + rr, y + rr, Math.PI]
    ]
    // 从上边中间偏左起笔，顺时针一圈再多走一点
    pts.push([x + w * (0.3 + startShift), y + inset])
    for (const [cx, cy, a0] of corners) {
      for (let i = 0; i <= 8; i += 1) {
        const a = a0 + (i / 8) * (Math.PI / 2)
        pts.push([cx + Math.cos(a) * (rr - inset), cy + Math.sin(a) * (rr - inset)])
      }
    }
    pts.push([x + w * (0.36 + startShift), y + inset * 1.6])
    // 中间加点，抖动才连贯
    const dense: CraftPt[] = []
    for (let i = 1; i < pts.length; i += 1) {
      const [x0, y0] = pts[i - 1]
      const [x1, y1] = pts[i]
      const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / Math.max(4, Math.min(w, h) * 0.05)))
      for (let j = 0; j < n; j += 1) dense.push([x0 + ((x1 - x0) * j) / n, y0 + ((y1 - y0) * j) / n])
    }
    dense.push(pts[pts.length - 1])
    return wobblePts(dense, Math.min(w, h) * 0.012, sd)
  }
  return [one(0, seed, 0), one(Math.min(w, h) * 0.025, seed + 3, 0.08)]
}

// ── 和纸胶带 ───────────────────────────────────────────────────────────

export type TapeLook = 'stripe' | 'dot' | 'grid' | 'plain'

/** 胶带外形：长边直、两头细锯齿（撕开的样子），以 (0,0) 为中心 */
export function tapeShape(c: Ctx, w: number, h: number, seed = 1): void {
  const teeth = 6
  const amp = h * 0.09
  c.beginPath()
  c.moveTo(-w / 2, -h / 2)
  c.lineTo(w / 2, -h / 2)
  for (let i = 1; i <= teeth; i += 1) c.lineTo(w / 2 - (i % 2 ? amp * (0.6 + craftHash(i, seed) * 0.8) : 0), -h / 2 + (h * i) / teeth)
  c.lineTo(-w / 2, h / 2)
  for (let i = teeth - 1; i >= 0; i -= 1) c.lineTo(-w / 2 + (i % 2 ? amp * (0.6 + craftHash(i, seed + 5) * 0.8) : 0), -h / 2 + (h * i) / teeth)
  c.closePath()
}

/**
 * 一条和纸胶带（半透明，带细纹）。(x,y) 是中心，rot 弧度；reveal 0..1 从左往右撕开贴上；alpha 是胶带本身的透明度。
 * shadow 是投影模糊（当前单位），0 = 不加。
 */
export function washi(
  c: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  rot: number,
  color: string,
  o: { look?: TapeLook; alpha?: number; reveal?: number; seed?: number; shadow?: number; ink?: string } = {}
): void {
  const reveal = c01(o.reveal ?? 1)
  if (reveal <= 0.001 || w <= 1 || h <= 1) return
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  if (reveal < 1) {
    c.beginPath()
    c.rect(-w / 2 - h, -h, (w + h * 2) * reveal, h * 2)
    c.clip()
  }
  const a0 = c.globalAlpha
  tapeShape(c, w, h, o.seed ?? 1)
  if ((o.shadow ?? 0) > 0) {
    c.shadowColor = 'rgba(60,40,20,0.18)'
    c.shadowBlur = o.shadow ?? 0
    c.shadowOffsetY = (o.shadow ?? 0) * 0.3
  }
  c.globalAlpha = a0 * (o.alpha ?? 0.86)
  c.fillStyle = color
  c.fill()
  c.shadowColor = 'rgba(0,0,0,0)'
  c.shadowBlur = 0
  c.shadowOffsetY = 0
  // 纹样
  const look = o.look ?? 'stripe'
  c.save()
  tapeShape(c, w, h, o.seed ?? 1)
  c.clip()
  c.globalAlpha = a0 * 0.4
  c.strokeStyle = o.ink ?? 'rgba(255,255,255,0.9)'
  c.fillStyle = o.ink ?? 'rgba(255,255,255,0.9)'
  if (look === 'stripe') {
    c.lineWidth = h * 0.12
    for (let px = -w / 2 - h; px < w / 2 + h; px += h * 0.42) {
      c.beginPath()
      c.moveTo(px, h / 2)
      c.lineTo(px + h, -h / 2)
      c.stroke()
    }
  } else if (look === 'dot') {
    const step = h * 0.34
    for (let py = -h / 2 + step / 2, row = 0; py < h / 2; py += step, row += 1) {
      for (let px = -w / 2 + (row % 2 ? step / 2 : 0); px < w / 2; px += step) {
        c.beginPath()
        c.arc(px, py, h * 0.06, 0, TAU)
        c.fill()
      }
    }
  } else if (look === 'grid') {
    c.lineWidth = Math.max(0.5, h * 0.04)
    c.beginPath()
    for (let px = -w / 2; px < w / 2; px += h * 0.3) {
      c.moveTo(px, -h / 2)
      c.lineTo(px, h / 2)
    }
    for (let py = -h / 2; py < h / 2; py += h * 0.3) {
      c.moveTo(-w / 2, py)
      c.lineTo(w / 2, py)
    }
    c.stroke()
  }
  // 长边一点点压痕
  c.globalAlpha = a0 * 0.12
  c.fillStyle = '#000000'
  c.fillRect(-w / 2, -h / 2, w, h * 0.06)
  c.fillRect(-w / 2, h / 2 - h * 0.06, w, h * 0.06)
  c.restore()
  c.restore()
}

// ── 胶片质感：漏光 / 灰尘 / 光斑 ───────────────────────────────────────

export type LeakTone = 'warm' | 'rose' | 'gold' | 'dawn'

const LEAK_RGB: Record<LeakTone, [string, string, string]> = {
  warm: ['255,112,44', '255,170,88', '255,222,172'],
  rose: ['255,92,122', '255,156,176', '255,214,196'],
  gold: ['255,168,24', '255,208,96', '255,240,188'],
  dawn: ['132,112,255', '255,146,188', '255,220,204']
}

export const LEAK_OPTIONS: Array<[string, string]> = [
  ['warm', '暖橘'],
  ['rose', '玫瑰粉'],
  ['gold', '金黄'],
  ['dawn', '晨光蓝紫']
]

export type LeakSide = 'left' | 'right' | 'top' | 'bottom' | 'auto'

/**
 * 胶片漏光：几团大光从画面边缘漫进来、慢慢挪、轻轻呼吸（screen 叠加）。
 * t 是秒（已乘速度）；sweep（0..1）给了就让主光从左到右扫过整个画面（转场用）。调用方保证当前是像素坐标。
 */
export function lightLeak(c: Ctx, W: number, H: number, t: number, amount: number, tone: LeakTone, o: { side?: LeakSide; seed?: number; sweep?: number } = {}): void {
  if (amount <= 0.005 || W < 2 || H < 2) return
  const rgb = LEAK_RGB[tone] ?? LEAK_RGB.warm
  const S = Math.max(W, H)
  const seed = o.seed ?? 1
  const side = o.side ?? 'right'
  let ax: number
  let ay: number
  if (o.sweep !== undefined) {
    ax = (-0.35 + 1.7 * c01(o.sweep)) * W
    ay = H * (0.35 + 0.1 * Math.sin(t * 0.9))
  } else if (side === 'auto') {
    const a = t * 0.35 + seed
    ax = W * (0.5 + 0.62 * Math.cos(a))
    ay = H * (0.5 + 0.62 * Math.sin(a * 0.8))
  } else if (side === 'left') {
    ax = -W * 0.05
    ay = H * (0.32 + 0.16 * Math.sin(t * 0.4 + seed))
  } else if (side === 'top') {
    ax = W * (0.6 + 0.25 * Math.sin(t * 0.35 + seed))
    ay = -H * 0.04
  } else if (side === 'bottom') {
    ax = W * (0.4 + 0.25 * Math.sin(t * 0.35 + seed))
    ay = H * 1.04
  } else {
    ax = W * 1.05
    ay = H * (0.3 + 0.16 * Math.sin(t * 0.4 + seed))
  }
  const breathe = 0.8 + 0.2 * Math.sin(t * 1.25 + seed * 2) + (craftHash(Math.floor(t * 10), seed) - 0.5) * 0.08
  const a = c01(amount) * breathe
  c.save()
  c.globalCompositeOperation = 'screen'
  const blobs: Array<[number, number, number, number]> = [
    [0, 0, 0.62, 1],
    [-0.16, 0.22, 0.42, 0.85],
    [0.1, -0.24, 0.3, 0.7]
  ]
  blobs.forEach(([dx, dy, rs, as], i) => {
    const wob = 1 + 0.1 * Math.sin(t * 0.7 + i * 1.9 + seed)
    const x = ax + dx * S * 0.5 + Math.sin(t * 0.5 + i) * S * 0.03
    const y = ay + dy * S * 0.5 + Math.cos(t * 0.45 + i * 2) * S * 0.03
    const R = S * rs * wob
    const g = c.createRadialGradient(x, y, 0, x, y, R)
    g.addColorStop(0, `rgba(${rgb[2]},${(a * as * 0.95).toFixed(3)})`)
    g.addColorStop(0.3, `rgba(${rgb[1]},${(a * as * 0.7).toFixed(3)})`)
    g.addColorStop(0.65, `rgba(${rgb[0]},${(a * as * 0.32).toFixed(3)})`)
    g.addColorStop(1, `rgba(${rgb[0]},0)`)
    c.fillStyle = g
    c.fillRect(0, 0, W, H)
  })
  // 一道竖向的烧边亮带（胶片边上漏光那一条）
  const bx = c01(ax / W) * W
  const bw = S * 0.12
  const band = c.createLinearGradient(bx - bw, 0, bx + bw, 0)
  band.addColorStop(0, `rgba(${rgb[1]},0)`)
  band.addColorStop(0.5, `rgba(${rgb[2]},${(a * 0.28).toFixed(3)})`)
  band.addColorStop(1, `rgba(${rgb[1]},0)`)
  c.fillStyle = band
  c.fillRect(0, 0, W, H)
  c.restore()
}

/** 胶片灰尘 / 毛发 / 细划痕：每 1/12 秒换一批，amount 0..1。调用方保证当前是像素坐标。 */
export function filmDust(c: Ctx, W: number, H: number, t: number, amount: number, seed = 1): void {
  if (amount <= 0.01) return
  const S = Math.min(W, H)
  const f = Math.floor(Math.max(0, t) * 12)
  const n = Math.round(4 + amount * 14)
  c.save()
  c.lineCap = 'round'
  for (let i = 0; i < n; i += 1) {
    const h1 = craftHash(f * 31 + i, seed)
    if (h1 > 0.35 + amount * 0.6) continue
    const x = craftHash(f * 17 + i, seed + 1) * W
    const y = craftHash(f * 13 + i, seed + 2) * H
    const dark = craftHash(i + f, seed + 3) > 0.35
    c.globalAlpha = (0.25 + craftHash(i, f) * 0.45) * c01(amount)
    c.fillStyle = dark ? 'rgba(28,22,18,1)' : 'rgba(255,250,240,1)'
    c.strokeStyle = c.fillStyle
    if (craftHash(i, seed + f + 4) > 0.7) {
      // 毛发：一小段弯线
      const L = S * (0.012 + craftHash(i, 6) * 0.03)
      const a = craftHash(i, f + 7) * TAU
      c.lineWidth = Math.max(0.8, S * 0.0014)
      c.beginPath()
      c.moveTo(x, y)
      c.quadraticCurveTo(x + Math.cos(a + 0.9) * L * 0.6, y + Math.sin(a + 0.9) * L * 0.6, x + Math.cos(a) * L, y + Math.sin(a) * L)
      c.stroke()
    } else {
      c.beginPath()
      c.arc(x, y, S * (0.0012 + craftHash(i, f + 9) * 0.003), 0, TAU)
      c.fill()
    }
  }
  // 偶尔一条竖划痕
  if (craftHash(f, seed + 11) < amount * 0.35) {
    const x = craftHash(f, seed + 12) * W
    c.globalAlpha = 0.18 * c01(amount)
    c.strokeStyle = 'rgba(255,248,235,1)'
    c.lineWidth = Math.max(0.8, S * 0.0012)
    c.beginPath()
    c.moveTo(x, 0)
    c.lineTo(x + S * 0.004, H)
    c.stroke()
  }
  c.restore()
}

export type BokehTone = 'cream' | 'pink' | 'blue' | 'rainbow'

const BOKEH_RGB: Record<BokehTone, string[]> = {
  cream: ['255,236,200', '255,246,224', '255,222,180'],
  pink: ['255,196,214', '255,222,232', '255,182,200'],
  blue: ['196,220,255', '220,234,255', '206,214,255'],
  rainbow: ['255,206,206', '255,236,196', '206,240,214', '206,224,255', '232,212,255']
}

export const BOKEH_OPTIONS: Array<[string, string]> = [
  ['cream', '奶油暖白'],
  ['pink', '樱花粉'],
  ['blue', '雾蓝'],
  ['rainbow', '淡彩虹']
]

/**
 * 柔光斑：count 个半透明圆（边缘略亮，像镜头焦外），慢慢往上飘、轻轻明灭（screen 叠加）。
 * weight(x,y) 给了就按它压淡（避开人脸）。调用方保证当前是像素坐标。
 */
export function bokeh(
  c: Ctx,
  W: number,
  H: number,
  t: number,
  o: { count: number; size: number; tone: BokehTone; amount: number; drift?: number; seed?: number; weight?: (x: number, y: number) => number }
): void {
  if (o.amount <= 0.01 || o.count < 1) return
  const S = Math.min(W, H)
  const cols = BOKEH_RGB[o.tone] ?? BOKEH_RGB.cream
  const seed = o.seed ?? 3
  c.save()
  c.globalCompositeOperation = 'screen'
  for (let i = 0; i < o.count; i += 1) {
    const R = o.size * (0.45 + craftHash(i, seed + 4) * 0.95)
    const span = H + R * 4
    const rise = (o.drift ?? 0.5) * t * S * 0.03 * (0.5 + craftHash(i, seed + 3))
    const y = ((((craftHash(i, seed + 2) * span - rise) % span) + span) % span) - R * 2
    const x = craftHash(i, seed + 1) * W + Math.sin(t * 0.35 + i * 1.7) * S * 0.012
    const w = o.weight ? c01(o.weight(x, y)) : 1
    const tw = 0.55 + 0.45 * Math.sin(t * 0.9 + i * 1.3)
    const a = c01(o.amount) * w * tw * (0.55 + craftHash(i, seed + 5) * 0.45)
    if (a <= 0.01) continue
    const rgb = cols[i % cols.length]
    const g = c.createRadialGradient(x, y, 0, x, y, R)
    g.addColorStop(0, `rgba(${rgb},${(a * 0.42).toFixed(3)})`)
    g.addColorStop(0.72, `rgba(${rgb},${(a * 0.52).toFixed(3)})`)
    g.addColorStop(0.9, `rgba(${rgb},${(a * 0.78).toFixed(3)})`)
    g.addColorStop(1, `rgba(${rgb},0)`)
    c.fillStyle = g
    c.beginPath()
    c.arc(x, y, R, 0, TAU)
    c.fill()
  }
  c.restore()
}

/** 细腰四角星光（实心），给光斑 / 涂鸦旁边点缀 */
export function glint(c: Ctx, x: number, y: number, r: number, color: string, a: number): void {
  if (r <= 0.3 || a <= 0.01) return
  c.save()
  c.globalAlpha *= c01(a)
  c.fillStyle = color
  c.shadowColor = color
  c.shadowBlur = r * 0.8
  c.beginPath()
  c.moveTo(x, y - r)
  c.quadraticCurveTo(x + r * 0.14, y - r * 0.14, x + r, y)
  c.quadraticCurveTo(x + r * 0.14, y + r * 0.14, x, y + r)
  c.quadraticCurveTo(x - r * 0.14, y + r * 0.14, x - r, y)
  c.quadraticCurveTo(x - r * 0.14, y - r * 0.14, x, y - r)
  c.fill()
  c.restore()
}

/**
 * 蜡笔涂满的笔画（转场用）：从上到下一行行来回涂，行距 = lw × 0.62，盖满整块 (0,0,W,H)。
 */
export function scribbleFill(W: number, H: number, lw: number, seed = 1): CraftPt[] {
  const rowGap = lw * 0.62
  const rows = Math.ceil((H + lw) / rowGap) + 1
  const pts: CraftPt[] = []
  for (let r = 0; r < rows; r += 1) {
    const y = -lw * 0.4 + r * rowGap
    const lean = (craftHash(r, seed) - 0.5) * rowGap * 0.8
    const ltr = r % 2 === 0
    const x0 = ltr ? -lw : W + lw
    const x1 = ltr ? W + lw : -lw
    const n = 10
    for (let i = 0; i <= n; i += 1) {
      const u = i / n
      pts.push([x0 + (x1 - x0) * u, y + lean * u + Math.sin(u * Math.PI * 2 + r) * rowGap * 0.12])
    }
  }
  return pts
}
