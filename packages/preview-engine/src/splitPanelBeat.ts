import { numParam, strParam, type MotionValues } from './motionParams'
import type { SplitBox, SplitPaintSource } from './split'

/**
 * 几何块遮罩卡点（fx-split-panel-beat）：下一段画面一块一块地「闪白 → 显出来」，一组块走完再换下一段。
 *
 * ## 参考片口径（tmp-audit/beat-refs/B，逐帧量；每块最后一帧纯白，白色区域就是块的准确形状）
 *
 * - 每块占 1/4 拍（117.5 BPM 下 4 帧）：前两帧新画面上蒙 ~32% 的白，第三帧 ~62%，第四帧纯白，下一帧露出画面；
 * - 一段画面用一组块揭出来，块外面是更早的画面（都在播）。一组块不一定盖满整屏：
 *   第一组是画面中间一块矩形里的 4 条竖条（四周一圈还是上一段），第二组是内接菱形的 4 个三角
 *   （四个角还是更早的两段），第三组 4 条横带才整屏盖满 —— 同一时间常有三段画面在场；
 * - 第四组是**人物剪影**：下一段里的人按自己的轮廓闪出来（1 块），背景还是上一段；
 *   第五组的 4 个三角从人**后面**换掉背景，人一直站在最前面，直到后面两组（菱形 + 四个角）把人也盖住。
 *
 * ## 怎么画：一层一层叠
 *
 * 每段画面对应方案里的一段（plan.ph[i]，按「这段画面从效果条第几秒开始」对上号），从下往上叠：
 * 第 i 段画在它已经闪过的那些块里（人物剪影那段就是画面自己的透明通道），正在闪的那一块蒙白。
 * 带 u 的段画在上一段**下面**（人后面换背景）。从最上面往下数，第一个「整屏盖满、已经揭完」的层以下都看不见，不画。
 * 时间线上的摆法（几段并存、各放一条轨）由工具按覆盖情况算好（panelBeatTools.ts）。
 *
 * 对不上方案（手动加的效果条、片段被挪过）时退回两层：开始得晚的那段从上面按默认节奏揭开，另一段当底。
 */

export const PANEL_BEAT_ID = 'fx-split-panel-beat'

type Pt = readonly [number, number]
type Poly = readonly Pt[]

const rect = (x0: number, y0: number, x1: number, y1: number): Poly => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1]
]

/** 斜条：上边往右、下边往左错开 s（「/」形），外侧两条伸出画外保证盖满 */
function slantStrips(): Poly[] {
  const s = 0.14
  const a = [-0.4, 0.26, 0.5, 0.74, 1.4]
  const out: Poly[] = []
  for (let j = 0; j < 4; j += 1) {
    out.push([
      [a[j] + s, 0],
      [a[j + 1] + s, 0],
      [a[j + 1] - s, 1],
      [a[j] - s, 1]
    ])
  }
  return out
}

/** 参考片第一组的内框：画面四周各留 12% */
const IN0 = 0.12
const IN1 = 0.88
/** 内接菱形的四个顶点 + 中心 */
const DT: Pt = [0.5, 0]
const DR: Pt = [1, 0.5]
const DB: Pt = [0.5, 1]
const DL: Pt = [0, 0.5]
const DC: Pt = [0.5, 0.5]

/** 一块：一片或几片多边形一起闪（百叶窗、棋盘格这种散开的块） */
type Block = readonly Poly[]

/**
 * 一组块：polys = 块（画面比例坐标，原点左上、y 向下，按闪的先后），每块一片；
 * blocks = 每块可以是几片；shape = 按画面宽高比现算（圆、格子要按比例才不变形），块数不能随比例变；
 * full = 这组块合起来盖满整屏；matte = 块的形状来自这段画面自己的透明通道（人物剪影，1 块）。
 * 同一块里、同一组里的多边形不要交叠（裁剪按非零环绕，带洞的环用「钥匙孔」画成一片：外圈一个方向、内圈反过来）。
 */
type PatternDef = { polys?: readonly Poly[]; blocks?: readonly Block[]; shape?: (ar: number) => readonly Block[]; full: boolean; matte?: boolean }

/** 画面短边当 1 时的宽高（圆按短边量半径） */
function unitWH(ar: number): [number, number] {
  return ar >= 1 ? [ar, 1] : [1, 1 / Math.max(1e-6, ar)]
}

/** 圆弧上的点（中心在画面中心，半径按短边量；角度弧度，0 = 3 点钟，顺时针为正（y 向下）），含两端 */
function arcPts(ar: number, r: number, a0: number, a1: number, steps: number): Pt[] {
  const [W, H] = unitWH(ar)
  const out: Pt[] = []
  for (let i = 0; i <= steps; i += 1) {
    const a = a0 + ((a1 - a0) * i) / steps
    out.push([0.5 + (r * Math.cos(a)) / W, 0.5 + (r * Math.sin(a)) / H])
  }
  return out
}

/** 圆环（钥匙孔画法：外圈顺时针一圈，内圈逆时针一圈，两圈在 0 度处接上）；r0 = 0 就是实心圆 */
function ringPoly(ar: number, r0: number, r1: number): Poly {
  const SEG = 72
  const outer = arcPts(ar, r1, 0, Math.PI * 2, SEG)
  if (r0 <= 0) return outer.slice(0, SEG)
  return [...outer, ...arcPts(ar, r0, Math.PI * 2, 0, SEG)]
}

/** 回字框（钥匙孔画法）：外框 a 到内框 b（四周各缩进 a、b） */
function framePoly(a: number, b: number): Poly {
  return [
    [a, a],
    [1 - a, a],
    [1 - a, 1 - a],
    [a, 1 - a],
    [a, a],
    [b, b],
    [b, 1 - b],
    [1 - b, 1 - b],
    [1 - b, b],
    [b, b]
  ]
}

/** 等分成 n 条（竖条 axis = 'x'，横带 axis = 'y'），在 [a, b] 范围里 */
function slices(n: number, axis: 'x' | 'y', a = 0, b = 1, c = 0, d = 1): Poly[] {
  return Array.from({ length: n }, (_, j) => {
    const s0 = a + ((b - a) * j) / n
    const s1 = a + ((b - a) * (j + 1)) / n
    return axis === 'x' ? rect(s0, c, s1, d) : rect(c, s0, d, s1)
  })
}

/** 百叶窗：12 条细条，第 j 块 = 序号除 4 余 j 的三条 */
function blinds(axis: 'x' | 'y'): Block[] {
  const s = slices(12, axis)
  return [0, 1, 2, 3].map((j) => s.filter((_, i) => i % 4 === j))
}

/** 从中间往两边：8 条，第 j 块 = 中间往外第 j 对 */
function fromMiddle(axis: 'x' | 'y'): Block[] {
  const s = slices(8, axis)
  return [0, 1, 2, 3].map((j) => [s[3 - j], s[4 + j]])
}

/** 画面中心 + 四条边中点 + 四个角：8 个楔形三角（12 点钟起顺时针） */
const WEDGE_RIM: readonly Pt[] = [
  [0.5, 0],
  [1, 0],
  [1, 0.5],
  [1, 1],
  [0.5, 1],
  [0, 1],
  [0, 0.5],
  [0, 0]
]
const WEDGES: readonly Poly[] = WEDGE_RIM.map((p, i) => [DC, p, WEDGE_RIM[(i + 1) % WEDGE_RIM.length]])

/** 马赛克乱闪：6 × 4 格（竖屏 4 × 6），每格属于哪块（相邻格不同块，每块 6 格） */
const MOSAIC_TABLE: readonly (readonly number[])[] = [
  [0, 2, 1, 3, 0, 2],
  [3, 1, 0, 2, 1, 3],
  [2, 0, 3, 1, 2, 0],
  [1, 3, 2, 0, 3, 1]
]

function mosaic(ar: number): Block[] {
  const wide = ar >= 1
  const cols = wide ? 6 : 4
  const rows = wide ? 4 : 6
  const out: Poly[][] = [[], [], [], []]
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      const b = wide ? MOSAIC_TABLE[j][i] : MOSAIC_TABLE[i][j]
      out[b].push(rect(i / cols, j / rows, (i + 1) / cols, (j + 1) / rows))
    }
  }
  return out
}

/** 碎片：一个偏心的点连到画面边上 8 个不均匀的点，8 片三角两两一起闪（隔开的两片） */
function shards(): Block[] {
  const P: Pt = [0.57, 0.43]
  const rim: Pt[][] = [
    [[0, 0], [0.3, 0]],
    [[0.3, 0], [0.78, 0]],
    [[0.78, 0], [1, 0], [1, 0.28]],
    [[1, 0.28], [1, 0.74]],
    [[1, 0.74], [1, 1], [0.66, 1]],
    [[0.66, 1], [0.2, 1]],
    [[0.2, 1], [0, 1], [0, 0.62]],
    [[0, 0.62], [0, 0]]
  ]
  const t = rim.map((edge): Poly => [...edge, P])
  return [
    [t[1], t[5]],
    [t[3], t[7]],
    [t[0], t[4]],
    [t[2], t[6]]
  ]
}

/** 箭头条（「>」形，从左到右）：外侧两条伸出画外保证盖满 */
function chevrons(): Poly[] {
  const d = 0.15
  const b = [-0.8, 0.2, 0.45, 0.7, 1.6]
  return [0, 1, 2, 3].map((j): Poly => [
    [b[j], 0],
    [b[j + 1], 0],
    [b[j + 1] + d, 0.5],
    [b[j + 1], 1],
    [b[j], 1],
    [b[j] + d, 0.5]
  ])
}

/** 斜带（x + y = c 分界，从左上角到右下角）：外侧两条伸出画外 */
function diagBands(): Poly[] {
  const c = [-1, 0.55, 1, 1.45, 3]
  return [0, 1, 2, 3].map((j): Poly => [
    [c[j] + 1, -1],
    [c[j + 1] + 1, -1],
    [c[j + 1] - 2, 2],
    [c[j] - 2, 2]
  ])
}

/** 一排倒三角 / 正三角交替（从左到右，两头伸出画外） */
const ZIGZAG: readonly Poly[] = [
  [[-1 / 3, 1], [0, 0], [1 / 3, 1]],
  [[0, 0], [2 / 3, 0], [1 / 3, 1]],
  [[1 / 3, 1], [2 / 3, 0], [1, 1]],
  [[2 / 3, 0], [4 / 3, 0], [1, 1]]
]

/** 十字 + 四角：竖杠 → 横杠两臂 → 左上右下两角 → 右上左下两角 */
function crossBlocks(): Block[] {
  const a = 0.36
  const b = 0.64
  return [
    [rect(a, 0, b, 1)],
    [rect(0, a, a, b), rect(b, a, 1, b)],
    [rect(0, 0, a, a), rect(b, b, 1, 1)],
    [rect(b, 0, 1, a), rect(0, b, a, 1)]
  ]
}

/** 四扇窗（横屏竖着排、竖屏横着排），缝和四周留着上一段 */
function windows(ar: number): Block[] {
  const m = 0.06
  const g = 0.03
  const w = (1 - 2 * m - 3 * g) / 4
  return [0, 1, 2, 3].map((j) => {
    const s0 = m + j * (w + g)
    return [ar >= 1 ? rect(s0, 0.12, s0 + w, 0.88) : rect(0.12, s0, 0.88, s0 + w)]
  })
}

/** 圆的半径（按短边量）：圆里四块 / 圆外四角共用，正好拼成整屏 */
const CIRCLE_R = 0.42
const QUARTERS: ReadonlyArray<[number, number]> = [
  [Math.PI, Math.PI * 1.5],
  [Math.PI * 1.5, Math.PI * 2],
  [0, Math.PI * 0.5],
  [Math.PI * 0.5, Math.PI]
]

/** 圆里四块：左上 → 右上 → 右下 → 左下 */
function circleQuarters(ar: number): Block[] {
  return QUARTERS.map(([a0, a1]) => [[DC, ...arcPts(ar, CIRCLE_R, a0, a1, 18)]])
}

/** 圆外的四个角：每个四分之一画面减去圆的那一角（和圆里四块用同一组弧上的点，拼起来没有缝） */
function circleCorners(ar: number): Block[] {
  const corners: Pt[][] = [
    [[0, 0.5], [0, 0], [0.5, 0]],
    [[0.5, 0], [1, 0], [1, 0.5]],
    [[1, 0.5], [1, 1], [0.5, 1]],
    [[0.5, 1], [0, 1], [0, 0.5]]
  ]
  return QUARTERS.map(([a0, a1], i) => [[...corners[i], ...arcPts(ar, CIRCLE_R, a1, a0, 18)]])
}

/** 圆环从中间往外：实心圆 → 三圈环，最外一圈超过画面对角线（盖满四个角） */
function irisRings(ar: number): Block[] {
  const [W, H] = unitWH(ar)
  const half = Math.hypot(W, H) / 2
  const r = [half * 0.25, half * 0.5, half * 0.75, half * 1.2]
  return [[ringPoly(ar, 0, r[0])], [ringPoly(ar, r[0], r[1])], [ringPoly(ar, r[1], r[2])], [ringPoly(ar, r[2], r[3])]]
}

const PATTERNS: Readonly<Record<string, PatternDef>> = {
  // 竖条从左到右（整屏）
  'strips-v': { full: true, polys: [rect(0, 0, 0.25, 1), rect(0.25, 0, 0.5, 1), rect(0.5, 0, 0.75, 1), rect(0.75, 0, 1, 1)] },
  // 参考片第一组：中间一块矩形里的 4 条竖条，四周一圈还是上一段
  'inset-v': {
    full: false,
    polys: [0, 1, 2, 3].map((j) => rect(IN0 + ((IN1 - IN0) * j) / 4, IN0, IN0 + ((IN1 - IN0) * (j + 1)) / 4, IN1))
  },
  // 对角线切开的四个三角（上 → 右 → 下 → 左，整屏）；参考片第五组就是它从人后面换背景
  'diag-x': {
    full: true,
    polys: [
      [[0, 0], [1, 0], DC],
      [[1, 0], [1, 1], DC],
      [[1, 1], [0, 1], DC],
      [[0, 1], [0, 0], DC]
    ]
  },
  // 参考片第二组：内接菱形的四个三角（左上 → 右上 → 右下 → 左下），四个角还是更早的画面
  'diamond-q': {
    full: false,
    polys: [
      [DT, DL, DC],
      [DT, DR, DC],
      [DR, DB, DC],
      [DB, DL, DC]
    ]
  },
  // 菱形外的四个角（和 diamond-q 正好互补：两组接着用就是整屏）
  corners: {
    full: false,
    polys: [
      [[0, 0], DT, DL],
      [DT, [1, 0], DR],
      [DR, [1, 1], DB],
      [DB, [0, 1], DL]
    ]
  },
  // 参考片第三组：横带从上到下（整屏）
  'bands-h': { full: true, polys: [rect(0, 0, 1, 0.25), rect(0, 0.25, 1, 0.5), rect(0, 0.5, 1, 0.75), rect(0, 0.75, 1, 1)] },
  // 扇形：从左下角扫到左上角（整屏）
  fan: {
    full: true,
    polys: [
      [[0, 1], [1, 1], [1, 0.5]],
      [[0, 1], [1, 0.5], [1, 0]],
      [[0, 1], [1, 0], [0.5, 0]],
      [[0, 1], [0.5, 0], [0, 0]]
    ]
  },
  slant: { full: true, polys: slantStrips() },
  // 四宫格对角跳：左上 → 右下 → 右上 → 左下
  quads: { full: true, polys: [rect(0, 0, 0.5, 0.5), rect(0.5, 0.5, 1, 1), rect(0.5, 0, 1, 0.5), rect(0, 0.5, 0.5, 1)] },
  // 四个角先闪，最后中间菱形（5 块，整屏）
  diamond: {
    full: true,
    polys: [
      [[0, 0], DT, DL],
      [DT, [1, 0], DR],
      [DR, [1, 1], DB],
      [DB, [0, 1], DL],
      [DT, DR, DB, DL]
    ]
  },
  // 一刀斜切两半（2 块）
  slash: {
    full: true,
    polys: [
      [[0, 0], [1, 0], [0, 1]],
      [[1, 0], [1, 1], [0, 1]]
    ]
  },
  // ── 下面这些是参考片以外加的（工具默认的「丰富」轮换会混着用；都是 4 块，正好一拍） ──
  // 百叶窗：12 条细条分 4 次闪（每次隔三条闪一条）
  'blinds-h': { full: true, blocks: blinds('y') },
  'blinds-v': { full: true, blocks: blinds('x') },
  // 从中间往两边：8 条一对一对往外
  'strips-mid': { full: true, blocks: fromMiddle('x') },
  'bands-mid': { full: true, blocks: fromMiddle('y') },
  // 棋盘格：4 × 4，先黑格再白格（每次 4 格）
  checker: {
    full: true,
    blocks: [
      [0, 0],
      [1, 1],
      [1, 0],
      [0, 1]
    ].map(([pi, pj]) => {
      const out: Poly[] = []
      for (let j = 0; j < 4; j += 1) for (let i = 0; i < 4; i += 1) if (i % 2 === pi && j % 2 === pj) out.push(rect(i / 4, j / 4, (i + 1) / 4, (j + 1) / 4))
      return out
    })
  },
  // 马赛克乱闪：6 × 4 格散着闪，每次 6 格
  mosaic: { full: true, shape: mosaic },
  // 风车：中心 8 个楔形，对着的两片一起，转一圈
  pinwheel: { full: true, blocks: [0, 1, 2, 3].map((j) => [WEDGES[j], WEDGES[j + 4]]) },
  // 时钟扫一圈：8 个楔形一片一片（8 块，两拍）
  clock8: { full: true, polys: WEDGES },
  // 圆环：中间的圆 → 一圈圈往外（倒序 r 就是从外往里收）
  iris: { full: true, shape: irisRings },
  // 回字框：从最外一圈往里，最后中间一块（倒序 r 就是从中间往外）
  frames: { full: true, blocks: [[framePoly(0, 0.125)], [framePoly(0.125, 0.25)], [framePoly(0.25, 0.375)], [rect(0.375, 0.375, 0.625, 0.625)]] },
  // 箭头条「>」从左到右
  chevron: { full: true, polys: chevrons() },
  // 一排三角正倒交替，从左到右
  zigzag: { full: true, polys: ZIGZAG },
  // 碎片：偏心放射的 8 片不规则三角，隔开的两片一起闪
  shards: { full: true, blocks: shards() },
  // 十字先出来，再两两闪四个角
  cross: { full: true, blocks: crossBlocks() },
  // 斜带：从左上角往右下角
  'diag-bands': { full: true, polys: diagBands() },
  // 四扇窗（缝和四周留上一段）
  windows: { full: false, shape: windows },
  // 中间框里的横带（四周一圈留上一段）
  'inset-h': { full: false, polys: slices(4, 'y', IN0, IN1, IN0, IN1) },
  // 圆里四块（圆外留更早的画面）；接着用 circle-out 正好整屏
  'circle-q': { full: false, shape: circleQuarters },
  'circle-out': { full: false, shape: circleCorners },
  // 整屏一块：淡白 → 纯白 → 露出画面（人物剪影抠不出来时顶替它，节奏不变）
  flash: { full: true, polys: [rect(0, 0, 1, 1)] },
  // 参考片第四组：人物剪影（这段画面是抠好的透明背景视频，人按自己的轮廓闪出来，1 块）
  person: { full: false, matte: true, polys: [rect(0, 0, 1, 1)] }
}

/** 没有方案时（手动加的效果条）默认轮换的几组：都是整屏的 */
export const PANEL_BEAT_PATTERN_ORDER: readonly string[] = ['strips-v', 'diag-x', 'bands-h', 'fan', 'slant', 'quads', 'diamond', 'slash']

/** 有名字的几组（面板「块的样子」下拉和工具的 pattern 共用；人物剪影要抠像，只由工具用） */
export const PANEL_BEAT_PATTERN_LABELS: ReadonlyArray<[string, string]> = [
  ['strips-v', '竖条（从左到右）'],
  ['inset-v', '中间框里的竖条（四周留上一段）'],
  ['diag-x', '对角四个三角'],
  ['diamond-q', '菱形四个三角（四个角留更早的画面）'],
  ['corners', '菱形外的四个角'],
  ['bands-h', '横带（从上到下）'],
  ['fan', '扇形扫开'],
  ['slant', '斜条'],
  ['quads', '四宫格跳格'],
  ['diamond', '四角 + 中间菱形'],
  ['slash', '一刀斜切两半'],
  ['blinds-h', '百叶窗（横条）'],
  ['blinds-v', '百叶窗（竖条）'],
  ['strips-mid', '竖条从中间往两边'],
  ['bands-mid', '横带从中间往上下'],
  ['checker', '棋盘格'],
  ['mosaic', '马赛克格子乱闪'],
  ['pinwheel', '风车（对着的两片一起转）'],
  ['clock8', '时钟扫一圈（8 块）'],
  ['iris', '圆环从中间往外扩'],
  ['frames', '回字框从外往里'],
  ['chevron', '箭头条（从左到右）'],
  ['zigzag', '三角排（从左到右）'],
  ['shards', '碎片（不规则三角）'],
  ['cross', '十字 + 四个角'],
  ['diag-bands', '斜带（从左上到右下）'],
  ['windows', '四扇窗（缝里留上一段）'],
  ['inset-h', '中间框里的横带（四周留上一段）'],
  ['circle-q', '圆里四块（圆外留更早的画面）'],
  ['circle-out', '圆外的四个角（接在圆里四块后面就盖满）'],
  ['flash', '整屏一块'],
  ['person', '人物剪影（要抠像）']
]

/** 这组块的每一块（画面比例坐标，按闪的先后；ar = 画面宽高比） */
function blocksOf(def: PatternDef, ar: number): readonly Block[] {
  if (def.shape) return def.shape(ar)
  if (def.blocks) return def.blocks
  return (def.polys ?? []).map((p) => [p])
}

const sizeCache = new Map<string, number>()

/** 这组块有几块（不认识的给 0） */
export function panelBeatPatternSize(spec: string): number {
  const name = spec.split(':')[0]
  const def = PATTERNS[name]
  if (!def) return 0
  let n = sizeCache.get(name)
  if (n === undefined) {
    n = blocksOf(def, 16 / 9).length
    sizeCache.set(name, n)
  }
  return n
}

/** 这组块合起来盖不盖满整屏 */
export function panelBeatPatternFull(spec: string): boolean {
  if (spec === 'full') return true
  return Boolean(PATTERNS[spec.split(':')[0]]?.full)
}

/** 这组块的形状是不是来自画面自己的透明通道（人物剪影） */
export function panelBeatPatternMatte(spec: string): boolean {
  return Boolean(PATTERNS[spec.split(':')[0]]?.matte)
}

export function isPanelBeatPattern(spec: string): boolean {
  return spec === 'full' || panelBeatPatternSize(spec) > 0
}

/**
 * 一段的方案：t = 这段开始（秒，相对效果条起点），p = 哪组块（「名字:翻转」，x 左右翻、y 上下翻、r 倒序；full = 直接整屏），
 * k = 每块开始闪的时间（相对 t），e = 揭完的时间（相对 t），u = 画在上一段下面（人后面换背景）。
 */
export type PanelBeatPhase = { t: number; p: string; k?: number[]; e?: number; u?: boolean }
/** c = 这一次落地放的画面片段 id（重做时按它删掉旧的） */
export type PanelBeatPlan = { v: 1 | 2; ph: PanelBeatPhase[]; c?: string[] }

export function encodePanelBeatPlan(plan: PanelBeatPlan): string {
  const r = (v: number): number => Math.round(v * 10000) / 10000
  return JSON.stringify({
    v: 2,
    ph: plan.ph.map((ph) => ({
      t: r(ph.t),
      p: ph.p,
      ...(ph.k ? { k: ph.k.map(r) } : {}),
      ...(ph.e !== undefined ? { e: r(ph.e) } : {}),
      ...(ph.u ? { u: 1 } : {})
    })),
    ...(plan.c?.length ? { c: plan.c } : {})
  })
}

let planCacheRaw = ''
let planCache: PanelBeatPlan | null = null

export function decodePanelBeatPlan(raw: unknown): PanelBeatPlan | null {
  if (typeof raw !== 'string' || !raw.trim()) return null
  if (raw === planCacheRaw) return planCache
  let out: PanelBeatPlan | null = null
  try {
    const parsed = JSON.parse(raw) as { ph?: unknown; c?: unknown }
    if (parsed && Array.isArray(parsed.ph)) {
      const ph: PanelBeatPhase[] = []
      for (const item of parsed.ph) {
        if (!item || typeof item !== 'object') continue
        const o = item as Record<string, unknown>
        const t = Number(o.t)
        const p = typeof o.p === 'string' ? o.p : ''
        if (!Number.isFinite(t) || !isPanelBeatPattern(p)) continue
        const k = Array.isArray(o.k) ? o.k.map(Number).filter(Number.isFinite) : undefined
        const e = Number(o.e)
        ph.push({ t, p, ...(k ? { k } : {}), ...(Number.isFinite(e) ? { e } : {}), ...(o.u ? { u: true } : {}) })
      }
      ph.sort((a, b) => a.t - b.t)
      out = { v: 2, ph, ...(Array.isArray(parsed.c) ? { c: parsed.c.filter((x): x is string => typeof x === 'string') } : {}) }
    }
  } catch {
    out = null
  }
  planCacheRaw = raw
  planCache = out
  return out
}

type PixelPoly = Array<[number, number]>

/**
 * 这组块在 width × height 画面上的像素多边形（自检 / 示意图 / 工具算覆盖用；渲染走同一份）。
 * 一块由几片拼成的（百叶窗、棋盘格…）摊平成一串，按块的先后排；每块一片的那些（参考片的几组都是）下标就是第几块。
 */
export function panelBeatPolys(spec: string, width: number, height: number): PixelPoly[] {
  return resolveBlocks(spec, width, height).flat()
}

/** 这组块在 width × height 画面上按块分好的像素多边形（第几块 → 这块的几片） */
export function panelBeatBlocks(spec: string, width: number, height: number): PixelPoly[][] {
  return resolveBlocks(spec, width, height)
}

const blockCache = new Map<string, PixelPoly[][]>()

/** 解析「名字:标记」成按块分好的像素多边形（按标记翻转 / 倒序；按画面尺寸缓存，渲染每帧都要） */
function resolveBlocks(spec: string, width: number, height: number): PixelPoly[][] {
  const key = `${spec}|${width}|${height}`
  const hit = blockCache.get(key)
  if (hit) return hit
  const [name, flags = ''] = spec.split(':')
  const base = blocksOf(PATTERNS[name] ?? PATTERNS['strips-v'], width / Math.max(1e-6, height))
  const fx = flags.includes('x')
  const fy = flags.includes('y')
  const blocks = base.map((block) =>
    block.map((poly) => poly.map(([x, y]): [number, number] => [(fx ? 1 - x : x) * width, (fy ? 1 - y : y) * height]))
  )
  if (flags.includes('r')) blocks.reverse()
  blockCache.set(key, blocks)
  while (blockCache.size > 96) blockCache.delete(blockCache.keys().next().value as string)
  return blocks
}

function clamp(v: number, a: number, b: number): number {
  return Math.min(b, Math.max(a, v))
}

/**
 * 时间比较的容差（秒）：方案里的时间存成 4 位小数（encodePanelBeatPlan），往上入的那些会比真实的帧时刻晚一点点
 * （14/30 = 0.46667 存成 0.4667）。不放宽的话「这一帧该揭完 / 该开始闪」会差一帧：揭完那一帧还留着一块纯白。
 * 1 毫秒远小于半帧（120 fps 也有 4 毫秒），不会把下一帧的事提前。
 */
const EPS = 1e-3

/**
 * 闪白强度（参考片 4 帧：0.32 / 0.32 / 0.62 / 1）：这一块的最后一帧纯白，倒数第二帧 0.62，其余 0.32。
 * 按帧算（frameSec 由引擎给）：块只有 2 帧时是 0.45 / 1，1 帧就直接白一下。缩略图没有帧长，按比例取。
 */
function washAlpha(into: number, slot: number, frameSec: number): number {
  if (frameSec > 0) {
    const frames = Math.max(1, Math.round(slot / frameSec))
    const left = slot - into
    if (left <= frameSec * 1.01) return 1
    if (frames >= 3 && left <= frameSec * 2.01) return 0.62
    return frames >= 3 ? 0.32 : 0.45
  }
  const q = into / Math.max(1e-6, slot)
  return q >= 0.75 ? 1 : q >= 0.5 ? 0.62 : 0.32
}

type Resolved = { p: string; k: number[]; e: number; u: boolean }

/** 每块多长（秒）：没有方案（或对不上）时用。参考片 1/4 拍 ≈ 0.13 秒 */
function blockSec(values: MotionValues): number {
  return clamp(numParam(values, 'interval', 0.13), 0.02, 2)
}

/** 没有方案（或对不上）时的节奏：每块 interval 秒（缩略图里另给）；人物剪影要抠好的画面，手动时不用 */
function fallbackPhase(values: MotionValues, index: number, step = blockSec(values), fit = 0): Resolved {
  const want = strParam(values, 'pattern', 'mix')
  const order = PANEL_BEAT_PATTERN_ORDER
  const name =
    want !== 'mix' && PATTERNS[want] && !PATTERNS[want].matte ? want : order[((index % order.length) + order.length) % order.length]
  const n = panelBeatPatternSize(name)
  // fit > 0：不管几块，一组都在 fit 秒里闪完（缩略图一轮的长度是定的）
  const each = fit > 0 ? fit / n : step
  return { p: name, k: Array.from({ length: n }, (_, j) => j * each), e: n * each, u: false }
}

function fromPlan(ph: PanelBeatPhase, values: MotionValues): Resolved {
  if (ph.p === 'full') return { p: 'full', k: [], e: 0, u: false }
  const n = panelBeatPatternSize(ph.p)
  let k = (ph.k ?? []).slice(0, n)
  const step = blockSec(values)
  const reveal = ph.e !== undefined && ph.e > 0 ? ph.e : n * step
  if (k.length < n) k = Array.from({ length: n }, (_, j) => (j * reveal) / n)
  return { p: ph.p, k, e: Math.max(reveal, k[k.length - 1] + 1e-3), u: Boolean(ph.u) }
}

/** 方案里开始时间和 t 对得上的那一段的下标（片段起点按帧取整过，误差远小于半帧），没有返回 -1 */
function findPhaseIndex(plan: PanelBeatPlan | null, t: number, frameSec: number): number {
  if (!plan || !plan.ph.length) return -1
  const tol = Math.max(0.02, frameSec * 0.5)
  let lo = 0
  let hi = plan.ph.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (plan.ph[mid].t < t) lo = mid + 1
    else hi = mid
  }
  let best = -1
  for (const i of [lo - 1, lo, lo + 1]) {
    const ph = plan.ph[i]
    if (!ph) continue
    if (Math.abs(ph.t - t) <= tol && (best < 0 || Math.abs(ph.t - t) < Math.abs(plan.ph[best].t - t))) best = i
  }
  return best
}

function boxOf(src: SplitPaintSource, width: number, height: number, contain: boolean): SplitBox {
  const srcW = Math.max(1, src.srcW ?? width)
  const srcH = Math.max(1, src.srcH ?? height)
  const s = contain ? Math.min(width / srcW, height / srcH) : Math.max(width / srcW, height / srcH)
  return { x: (width - srcW * s) / 2, y: (height - srcH * s) / 2, w: srcW * s, h: srcH * s }
}

function tracePoly(ctx: CanvasRenderingContext2D, poly: Array<[number, number]>): void {
  ctx.moveTo(poly[0][0], poly[0][1])
  for (let i = 1; i < poly.length; i += 1) ctx.lineTo(poly[i][0], poly[i][1])
  ctx.closePath()
}

/** 人物剪影闪白用的离屏画布（一张复用；导出离屏引擎也在渲染进程里，有 document） */
let matteCanvas: HTMLCanvasElement | null = null

function matteLayer(width: number, height: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null
  if (!matteCanvas) matteCanvas = document.createElement('canvas')
  if (matteCanvas.width !== width || matteCanvas.height !== height) {
    matteCanvas.width = width
    matteCanvas.height = height
  }
  const ctx = matteCanvas.getContext('2d')
  if (!ctx) return null
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  ctx.filter = 'none'
  ctx.clearRect(0, 0, width, height)
  return ctx
}

type Style = { contain: boolean; flash: number; flashColor: string; seamWidth: number; seamColor: string; frameSec: number }

/**
 * 画一层：这段画面画在它已经闪过的块里，正在闪的那块蒙白。
 * 人物剪影那层：画面本身带透明通道，直接整幅画上去就是人；闪白只蒙在人身上（离屏里 source-atop）。
 */
function paintLayer(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  src: SplitPaintSource,
  phase: Resolved,
  age: number,
  st: Style
): void {
  const box = boxOf(src, width, height, st.contain)
  const draw = (ctx: CanvasRenderingContext2D): void => {
    ctx.globalAlpha = clamp(src.opacity, 0, 1)
    src.paint(ctx, box)
    ctx.globalAlpha = 1
  }
  if (phase.p === 'full') {
    draw(dest)
    return
  }
  let started = 0
  while (started < phase.k.length && age >= phase.k[started] - EPS) started += 1
  if (!started) return
  const done = age >= phase.e - EPS
  const j = started - 1
  const slotEnd = j + 1 < phase.k.length ? phase.k[j + 1] : phase.e
  const wash = !done && st.flash > 0 && age < slotEnd - EPS ? washAlpha(age - phase.k[j], slotEnd - phase.k[j], st.frameSec) * st.flash : 0
  if (panelBeatPatternMatte(phase.p)) {
    if (wash <= 0) {
      draw(dest)
      return
    }
    const layer = matteLayer(width, height)
    if (!layer) {
      draw(dest)
      return
    }
    draw(layer)
    layer.globalCompositeOperation = 'source-atop'
    layer.globalAlpha = clamp(wash, 0, 1)
    layer.fillStyle = st.flashColor
    layer.fillRect(0, 0, width, height)
    layer.globalCompositeOperation = 'source-over'
    layer.globalAlpha = 1
    dest.drawImage(layer.canvas, 0, 0)
    return
  }
  // 整屏的一组揭完了：不用裁剪，直接整幅画
  if (done && panelBeatPatternFull(phase.p)) {
    draw(dest)
    return
  }
  const blocks = resolveBlocks(phase.p, width, height)
  const traceBlocks = (from: number, to: number): void => {
    for (let n = from; n < to && n < blocks.length; n += 1) for (const poly of blocks[n]) tracePoly(dest, poly)
  }
  // 已经闪过的块 + 正在闪的那块：画在同一条路径里，块和块之间没有接缝
  dest.save()
  dest.beginPath()
  traceBlocks(0, started)
  dest.clip()
  draw(dest)
  dest.restore()
  if (wash > 0 && blocks[j]) {
    dest.beginPath()
    traceBlocks(j, j + 1)
    dest.globalAlpha = clamp(wash, 0, 1)
    dest.fillStyle = st.flashColor
    dest.fill()
    dest.globalAlpha = 1
  }
  if (st.seamWidth > 0.2) {
    dest.beginPath()
    traceBlocks(0, started)
    dest.strokeStyle = st.seamColor
    dest.lineWidth = st.seamWidth
    dest.stroke()
  }
}

export function paintPanelBeat(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  sources: SplitPaintSource[],
  values: MotionValues,
  time: number,
  frameSec = 0
): void {
  if (!sources.length) return
  const st: Style = {
    contain: strParam(values, 'fit', 'cover') === 'contain',
    flash: clamp(numParam(values, 'flash', 1), 0, 1),
    flashColor: strParam(values, 'flashColor', '#ffffff'),
    seamWidth: Math.max(0, numParam(values, 'seamWidth', 0)),
    seamColor: strParam(values, 'seamColor', '#ffffff'),
    frameSec
  }
  const bgColor = strParam(values, 'bgColor', '#000000')
  const fill = (): void => {
    dest.fillStyle = bgColor
    dest.fillRect(0, 0, width, height)
  }
  /**
   * 面板缩略图：几路素材都是同一刻开始的（localSec 一样），没有「谁先谁后」可言 ——
   * 按时间一轮轮换着揭，让缩略图里也看得到一组组块闪出来。
   */
  const demo = sources.length > 1 && sources.every((s) => Math.abs((s.localSec ?? time) - (sources[0].localSec ?? time)) < 1e-3)
  dest.save()
  dest.globalCompositeOperation = 'source-over'
  dest.filter = 'none'
  try {
    if (demo) {
      /**
       * 每轮：这组块一块块闪完再停 0.2 秒，下一路素材接着从它上面闪出来。
       * 缩略图一轮只有 2.4 秒、封面取 0.62 处：每块至少 0.2 秒（一轮 1 秒），封面正好落在第二轮闪到一半，
       * 不会停在「已经盖满、看着就是一张原图」的那一刻。
       */
      const step = Math.max(blockSec(values), 0.2)
      const cycle = 4 * step + 0.2
      const idx = Math.max(0, Math.floor(time / cycle))
      const ring = [...sources].sort((a, b) => (a.lane ?? 1) - (b.lane ?? 1))
      const phase = fallbackPhase(values, idx, step, 4 * step)
      paintLayer(dest, width, height, ring[idx % ring.length], { p: 'full', k: [], e: 0, u: false }, 0, st)
      paintLayer(dest, width, height, ring[(idx + 1) % ring.length], phase, time - idx * cycle, st)
      return
    }
    // ── 按方案一层层叠 ──
    const plan = decodePanelBeatPlan(values.plan)
    type Layer = { src: SplitPaintSource; phase: Resolved; age: number; z: number }
    const layers: Layer[] = []
    if (plan) {
      for (const src of sources) {
        const age = src.localSec ?? time
        const i = findPhaseIndex(plan, time - age, frameSec)
        if (i < 0) continue
        const phase = fromPlan(plan.ph[i], values)
        // 带 u 的段插在上一段下面（i − 1.5：在 i − 2 和 i − 1 之间）
        layers.push({ src, phase, age, z: phase.u ? i - 1.5 : i })
      }
    }
    if (layers.length) {
      layers.sort((a, b) => a.z - b.z)
      // 从上往下找第一个「整屏、已揭完」的层：它下面的都被盖住了
      let from = -1
      for (let n = layers.length - 1; n >= 0; n -= 1) {
        const L = layers[n]
        if (L.phase.p === 'full' || (panelBeatPatternFull(L.phase.p) && !panelBeatPatternMatte(L.phase.p) && L.age >= L.phase.e - EPS)) {
          from = n
          break
        }
      }
      if (from < 0) {
        fill()
        from = 0
      }
      for (let n = from; n < layers.length; n += 1) paintLayer(dest, width, height, layers[n].src, layers[n].phase, layers[n].age, st)
      return
    }
    // ── 对不上方案：两层（开始得晚的从上面按默认节奏揭开，另一段当底） ──
    const list = [...sources].sort((a, b) => (b.startSec ?? 0) - (a.startSec ?? 0) || (b.lane ?? 1) - (a.lane ?? 1))
    const top = list[0]
    const base = list[1] ?? null
    const age = top.localSec ?? time
    const phase = fallbackPhase(values, Math.round((time - age) * 8))
    if (age >= phase.e - EPS) {
      paintLayer(dest, width, height, top, { p: 'full', k: [], e: 0, u: false }, 0, st)
      return
    }
    if (base) paintLayer(dest, width, height, base, { p: 'full', k: [], e: 0, u: false }, 0, st)
    else fill()
    paintLayer(dest, width, height, top, phase, age, st)
  } finally {
    dest.restore()
  }
}
