/**
 * 蒙版快切卡点片头（make_mask_cut_opener）：一组视频 / 图片 + 一首歌 + 一句标题 → 参考片 D「Travel Vlog」那种旅行 Vlog 片头。
 *
 * 参考片（tmp-audit/beat-refs/D，123 BPM，一拍 0.488 秒，前 10 秒逐帧量；1280×720）：
 * - 开头 4 拍：深蓝底（#1B406D，上下两头略暗），正中压一行白色小标题，小方窗踩着半拍（偶尔 1/4 拍）一个个跳出来：
 *   左窗 → 右窗（左窗收掉）→ 左右一对 → 中间大窗 → 对角三连（左上、中、右下依次加上）→ 中间大窗 ×2 → 三联排；
 *   方窗边长 0.45–0.62 个画面高，四周一圈 8–9 像素的柔和暗边；窗里是整段画面缩进去（不是蒙版）。
 * - 1 拍白底大标题卡：中间近白、上下渐灰，#1B669C 的大字从 1.42 倍缩回原大（0.17 秒三次缓出），透明度 0.2 → 1。
 * - 整屏快切 3 段（一段一拍），小标题一直压在正中。
 * - 3.5 拍「虚化底」：一段画面糊成一片当底，左 / 右小方窗半拍一换，再来一对；下一段从画面中间一条竖条线性展开到整屏（0.43 秒，画面不缩放）。
 * - 1 拍蓝底白字大标题卡（同样的缩回动画）。
 * - 整屏快切：前三段一拍，接着三段从左 / 右 / 左擦进来（0.15–0.2 秒，画面不动），中间夹一帧黑场，最后几段半拍、1/4 拍越切越快。
 * - 片尾 1 拍：黑底深蓝大字 Keep the passion，上面压一行同样的白色小字。
 *
 * 落时间线：每段画面一条片段（同时在场的几段各占一条画面轨，开头三联排那会儿最多 3–4 条），
 * 上面一条效果轨放一条 fx-split-vlog-cut 盖住整段，每段怎么摆、标题卡 / 片尾在哪几拍写进它的隐藏参数 plan。
 * 标题、片尾字、字体、颜色是效果条上的普通参数，落地后也能改。再调一次 = 整段重做（旧的先删掉），一步撤销。
 */
import { VLOG_BOXES, VLOG_CUT_ID, previewLog, type WinBox } from '@kb/preview-engine'
import { toolEditor as useEditor } from '../store'
import type { AgentToolResult } from './agentTools'
import {
  clamp,
  fail,
  landWindowBeats,
  num,
  pickMaterials,
  str,
  type OverlaySpec,
  type Raw,
  type RoleSpec,
  type Template,
  type ViewSpec
} from './windowBeatKit'

export const MASK_CUT_TOOL_NAMES: ReadonlySet<string> = new Set(['make_mask_cut_opener'])

type Section = 'intro' | 'card' | 'cuts' | 'blur' | 'fast' | 'end' | 'textmask' | 'split' | 'reveal' | 'mosaic' | 'shapes'
const SECTION_NAMES: ReadonlySet<string> = new Set(['intro', 'card', 'cuts', 'blur', 'fast', 'end', 'textmask', 'split', 'reveal', 'mosaic', 'shapes'])
/** 参考片的顺序：小方窗开场 → 白底标题卡 → 整屏快切 → 虚化底 + 竖条展开 → 蓝底标题卡 → 擦入快切 → 片尾字 */
const DEFAULT_SECTIONS: readonly Section[] = ['intro', 'card', 'cuts', 'blur', 'card', 'fast', 'end']
/**
 * 「丰富」（默认）：参考片的骨架（开场 → 标题卡 → 快切 → 片尾）里换进更多蒙版手法：
 * 文字蒙版推进字里开场 → 小方窗 → 分屏组合 → 标题卡 → 蒙版转场快切 → 格子拼图 → 形状蒙版窗 → 标题卡 → 擦入快切 → 片尾。
 * 素材少（不到 20 个）用短的一套。
 */
const RICH_SECTIONS: readonly Section[] = ['textmask', 'intro', 'split', 'card', 'reveal', 'mosaic', 'shapes', 'card', 'fast', 'end']
const RICH_SECTIONS_SHORT: readonly Section[] = ['textmask', 'split', 'card', 'reveal', 'mosaic', 'fast', 'end']
type Look = 'ref' | 'rich' | 'random'
const SECTION_ZH: Record<Section, string> = {
  intro: '蓝底小方窗开场',
  card: '标题卡',
  cuts: '整屏快切',
  blur: '虚化底 + 竖条展开',
  fast: '擦入快切',
  end: '片尾字',
  textmask: '文字蒙版（画面在标题字里，再推进字里铺满）',
  split: '分屏组合（左右 / 斜切 / 斜条三联 / 四宫格…一块块跳出来）',
  reveal: '蒙版转场快切（圆形展开 / 百叶窗 / 开门 / 横条展开…）',
  mosaic: '格子拼图（两段画面拼九宫格，再三条百叶窗换下一段）',
  shapes: '形状蒙版窗（圆窗 / 菱形 / 双圆 / 六边形，最后圆形展开铺满）'
}

/** 分屏的缝和小窗之间的间距：按画面短边量 */
const GAP = 0.012

/** 横屏口径的「宽 / 高」（竖屏按横竖对调算，所以都用长边 / 短边） */
type Geo = { ar: number; gx: number; gy: number }
const geoOf = (ar: number): Geo => ({ ar, gx: GAP / ar, gy: GAP })

const R = (x0: number, y0: number, x1: number, y1: number): number[] => [x0, y0, x1, y0, x1, y1, x0, y1]

/** 分屏组合的几种（画面比例坐标的多边形，按跳出来的先后；竖屏横竖对调） */
const SPLIT_LAYOUTS: Record<string, { zh: string; panels: (g: Geo) => number[][] }> = {
  halves: {
    zh: '左右两半',
    panels: ({ gx }) => [R(0, 0, 0.5 - gx, 1), R(0.5 + gx, 0, 1, 1)]
  },
  diag: {
    zh: '斜切两半',
    panels: ({ gx, gy }) => [
      [0, 0, 1 - gx * 1.6, 0, 0, 1 - gy * 1.6],
      [1, gy * 1.6, 1, 1, gx * 1.6, 1]
    ]
  },
  slant3: {
    zh: '斜条三联',
    panels: ({ gx }) => {
      const s = 0.07
      const b1 = 1 / 3
      const b2 = 2 / 3
      return [
        [0, 0, b1 + s - gx, 0, b1 - s - gx, 1, 0, 1],
        [b1 + s + gx, 0, b2 + s - gx, 0, b2 - s - gx, 1, b1 - s + gx, 1],
        [b2 + s + gx, 0, 1, 0, 1, 1, b2 - s + gx, 1]
      ]
    }
  },
  quads: {
    zh: '四宫格',
    panels: ({ gx, gy }) => [
      R(0, 0, 0.5 - gx, 0.5 - gy),
      R(0.5 + gx, 0, 1, 0.5 - gy),
      R(0.5 + gx, 0.5 + gy, 1, 1),
      R(0, 0.5 + gy, 0.5 - gx, 1)
    ]
  },
  center3: {
    zh: '中间大、两边窄',
    panels: ({ gx }) => [R(0.25 + gx, 0, 0.75 - gx, 1), R(0, 0, 0.25 - gx, 1), R(0.75 + gx, 0, 1, 1)]
  },
  triad: {
    zh: '左大右二',
    panels: ({ gx, gy }) => [R(0, 0, 0.6 - gx, 1), R(0.6 + gx, 0, 1, 0.5 - gy), R(0.6 + gx, 0.5 + gy, 1, 1)]
  },
  rows3: {
    zh: '上中下三条',
    panels: ({ gy }) => [R(0, 0, 1, 1 / 3 - gy), R(0, 1 / 3 + gy, 1, 2 / 3 - gy), R(0, 2 / 3 + gy, 1, 1)]
  },
  chevron: {
    zh: '箭头三联',
    panels: ({ gx }) => {
      const d = 0.09
      const b1 = 0.36
      const b2 = 0.64
      return [
        [0, 0, b1 - gx, 0, b1 + d - gx, 0.5, b1 - gx, 1, 0, 1],
        [b1 + gx, 0, b2 - gx, 0, b2 + d - gx, 0.5, b2 - gx, 1, b1 + gx, 1, b1 + d + gx, 0.5],
        [b2 + gx, 0, 1, 0, 1, 1, b2 + gx, 1, b2 + d + gx, 0.5]
      ]
    }
  }
}
const SPLIT_POOL = Object.keys(SPLIT_LAYOUTS)
/** 丰富：第一次 / 第二次出现的分屏组合（每组一拍） */
const SPLIT_RICH: readonly string[][] = [
  ['halves', 'diag', 'slant3', 'quads'],
  ['center3', 'triad', 'chevron', 'rows3']
]

/** 蒙版转场快切的几种进场方式 */
const REVEAL_ZH: Record<string, string> = {
  iris: '圆形从中间展开',
  'iris-corner': '圆形从左下角展开',
  'bars-v': '竖百叶窗张开',
  'bars-h': '横百叶窗张开',
  'strip-h': '中间一条横缝展开',
  'strip-v': '中间一条竖缝展开',
  door: '上一段从中间左右开门',
  'door-h': '上一段从中间上下开门',
  'wipe-t': '从上往下擦入',
  'wipe-b': '从下往上擦入'
}
const REVEAL_POOL = Object.keys(REVEAL_ZH)
const REVEAL_RICH: readonly string[][] = [
  ['iris', 'bars-v', 'door', 'strip-h', 'iris-corner', 'bars-h'],
  ['wipe-t', 'door-h', 'strip-v', 'iris', 'wipe-b', 'bars-v']
]
/** 蒙版转场快切每段多长（1/4 拍）：前四段一拍，后两段 3/4 拍 */
const REVEAL_LENS: readonly number[] = [4, 4, 4, 4, 3, 3]

/** 圆从 (x, y) 展开到刚好盖满整屏要多大（按短边量；横屏口径，竖屏对调后一样） */
function irisReach(ar: number, x = 0.5, y = 0.5): number {
  const cx = x * ar
  return Math.max(Math.hypot(cx, y), Math.hypot(ar - cx, y), Math.hypot(cx, 1 - y), Math.hypot(ar - cx, 1 - y)) * 1.03
}

/** 3 × 3 格子（行优先），缝 GAP */
function grid3(g: Geo): number[][] {
  const out: number[][] = []
  for (let j = 0; j < 3; j += 1) {
    for (let i = 0; i < 3; i += 1) {
      out.push(R(i / 3 + (i ? g.gx : 0), j / 3 + (j ? g.gy : 0), (i + 1) / 3 - (i < 2 ? g.gx : 0), (j + 1) / 3 - (j < 2 ? g.gy : 0)))
    }
  }
  return out
}

/** 画面中心的正多边形（半径按短边量，看着是正的；rot = 第一个顶点的角度） */
function regular(g: Geo, n: number, r: number, rot: number, cx = 0.5, cy = 0.5): number[] {
  const out: number[] = []
  for (let i = 0; i < n; i += 1) {
    const a = rot + (i * Math.PI * 2) / n
    out.push(cx + (r * Math.cos(a)) / g.ar, cy + r * Math.sin(a))
  }
  return out
}

/** 按种子出的伪随机数（mulberry32） */
function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 洗牌（random 风格用） */
function shuffled<T>(list: readonly T[], rnd: () => number): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1))
      ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

type IntroItem = { s: number; e: number; b: WinBox; role: string }
/** 开场小方窗（参考片 D 0–1.93 秒，单位 1/4 拍）：半拍一跳，对角三连和左右一对是 1/4 拍一个个加上去的 */
const INTRO_FULL: { len: number; items: IntroItem[] } = {
  len: 16,
  items: [
    { s: 0, e: 1, b: VLOG_BOXES.left, role: '左窗' },
    { s: 1, e: 4, b: VLOG_BOXES.right, role: '右窗' },
    { s: 2, e: 4, b: VLOG_BOXES.left, role: '左窗（和右窗一对）' },
    { s: 4, e: 6, b: VLOG_BOXES.center, role: '中间大窗' },
    { s: 6, e: 10, b: VLOG_BOXES.diagTL, role: '对角三连·左上' },
    { s: 7, e: 10, b: VLOG_BOXES.diagC, role: '对角三连·中' },
    { s: 8, e: 10, b: VLOG_BOXES.diagBR, role: '对角三连·右下' },
    { s: 10, e: 12, b: VLOG_BOXES.center, role: '中间大窗' },
    { s: 12, e: 14, b: VLOG_BOXES.center, role: '中间大窗' },
    { s: 14, e: 16, b: VLOG_BOXES.tri1, role: '三联排·左' },
    { s: 14, e: 16, b: VLOG_BOXES.tri2, role: '三联排·中' },
    { s: 14, e: 16, b: VLOG_BOXES.tri3, role: '三联排·右' }
  ]
}
/** 素材少时的短开场（2 拍）：左 → 右 → 一对 → 中间大窗 → 三联排 */
const INTRO_SHORT: { len: number; items: IntroItem[] } = {
  len: 8,
  items: [
    { s: 0, e: 1, b: VLOG_BOXES.left, role: '左窗' },
    { s: 1, e: 4, b: VLOG_BOXES.right, role: '右窗' },
    { s: 2, e: 4, b: VLOG_BOXES.left, role: '左窗（和右窗一对）' },
    { s: 4, e: 6, b: VLOG_BOXES.center, role: '中间大窗' },
    { s: 6, e: 8, b: VLOG_BOXES.tri1, role: '三联排·左' },
    { s: 6, e: 8, b: VLOG_BOXES.tri2, role: '三联排·中' },
    { s: 6, e: 8, b: VLOG_BOXES.tri3, role: '三联排·右' }
  ]
}

/** 白底标题卡后面的整屏快切（1/4 拍）：参考片 1 拍 / 1.5 拍 / 1 拍 */
const CUTS_REF: readonly number[] = [4, 6, 4]
type Wipe = { len: number; dir: 'l' | 'r' | 't' | 'b' }
/**
 * 蓝底标题卡后面的快切（1/4 拍，参考片 D 6.23–9.55 秒逐帧量）：三段 1 拍；三段擦入背靠背（从左 1.5 / 从右 1 / 从左 3.5，
 * 每下 0.12–0.15 秒扫完）；然后 2 / 3 / 1.5 / 1 / 1.5，第八段前一帧黑场。再多就按 2 / 1 / 1.5 / 1 轮着。
 */
const FAST_REF: ReadonlyArray<number | Wipe> = [4, 4, 4, { len: 1.5, dir: 'l' }, { len: 1, dir: 'r' }, { len: 3.5, dir: 'l' }, 2, 3, 1.5, 1, 1.5]
const FAST_MORE: readonly number[] = [2, 1, 1.5, 1]
/** 丰富：擦入四个方向都用上（左 → 上 → 右 → 下），节奏同参考片 */
const FAST_RICH: ReadonlyArray<number | Wipe> = [4, 4, 4, { len: 1.5, dir: 'l' }, { len: 1, dir: 't' }, { len: 1.5, dir: 'r' }, { len: 1, dir: 'b' }, 2, 3, 1.5, 1, 1.5]

type Opts = {
  sections: Section[]
  intro: 'full' | 'short'
  cuts: number
  fast: number
  look: Look
  /** 横屏口径的长边 / 短边（形状按它出，看着是正的） */
  ar: number
  hasTitle: boolean
  rnd: () => number
}

/** 第 use 次出现的分屏组合 / 蒙版转场：丰富按定好的两套轮，随机每次洗牌 */
function splitSet(o: Opts, use: number): string[] {
  if (o.look === 'random') return shuffled(SPLIT_POOL, o.rnd).slice(0, 4)
  return [...SPLIT_RICH[use % SPLIT_RICH.length]]
}

function revealSet(o: Opts, use: number): string[] {
  if (o.look !== 'random') return [...REVEAL_RICH[use % REVEAL_RICH.length]]
  const out = shuffled(REVEAL_POOL, o.rnd).slice(0, 6)
  // 开门要有上一段整屏：不放第一个
  const k = out.findIndex((t) => !t.startsWith('door'))
  if (k > 0) [out[0], out[k]] = [out[k], out[0]]
  return out
}

/** 模板（单位 1/4 拍；unit = 2 时整体放慢一倍：拍子测成倍速、一拍不到 0.33 秒时用） */
function vlogTemplate(o: Opts, unit: number, captureQ: number[]): Template {
  const roles: RoleSpec[] = []
  const overlays: OverlaySpec[] = []
  let q = 0
  let z = 0
  let cards = 0
  let splitUse = 0
  let revealUse = 0
  const U = (v: number): number => v * unit
  const box = (b: WinBox): ViewSpec => ({ q: 0, k: 'box', ...b })
  const full: ViewSpec = { q: 0, k: 'full' }
  const g = geoOf(o.ar)
  const poly = (p: number[][], at = 0): ViewSpec => ({ q: at, k: 'poly', p })
  for (const sec of o.sections) {
    if (sec === 'textmask') {
      // 文字蒙版：蓝底上标题大字里放着画面（1 拍），然后 3/4 拍推进字最粗的一笔里铺满整屏，停 1/4 拍
      if (!o.hasTitle) continue
      roles.push({
        startQ: q,
        endQ: q + U(8),
        views: [{ q: 0, k: 'text', dq: 0 }, { q: U(4), k: 'text', dq: U(3) }],
        z: z++,
        role: '文字蒙版：画面在标题字里 → 推进字里铺满'
      })
      overlays.push({ k: 'bg', startQ: q, endQ: q + U(7) })
      captureQ.push(q + U(2), q + U(5.8))
      q += U(8)
      continue
    }
    if (sec === 'split') {
      // 分屏组合：每组一拍，一块块 1/4 拍跳出来（缝里是蓝底），一组换一种切法
      const s0 = q
      for (const name of splitSet(o, splitUse)) {
        const L = SPLIT_LAYOUTS[name]
        const panels = L.panels(g)
        panels.forEach((p, j) =>
          roles.push({ startQ: q + U(j), endQ: q + U(4), views: [poly([p])], z: z++, role: `分屏·${L.zh}·第 ${j + 1} 块`, sh: true })
        )
        q += U(4)
      }
      splitUse += 1
      overlays.push({ k: 'bg', startQ: s0, endQ: q }, { k: 'title', startQ: s0, endQ: q })
      captureQ.push(s0 + U(1.5), s0 + U(11.5))
      continue
    }
    if (sec === 'reveal') {
      // 蒙版转场快切：每段换一种蒙版进场（圆形展开、百叶窗、开门…），进场用半拍左右，上一段在底下等它盖满
      const r0 = q
      const set = revealSet(o, revealUse)
      revealUse += 1
      set.forEach((tr, i) => {
        const len = REVEAL_LENS[i % REVEAL_LENS.length]
        const dq = Math.min(1.75, len * 0.5)
        const prev = i > 0 ? roles[roles.length - 1] : undefined
        if (tr.startsWith('door') && prev) {
          // 开门：上一段从中间劈开往两边滑走，新的一段在它下面
          prev.views = [...prev.views, { q: q - prev.startQ, k: 'door', dq: U(dq), ...(tr === 'door-h' ? { o: 'h' as const } : {}) }]
          prev.endQ = Math.max(prev.endQ, q + U(dq))
          roles.push({ startQ: q, endQ: q + U(len), views: [full], z: prev.z - 0.5, role: `蒙版转场·${REVEAL_ZH[tr]}` })
        } else {
          const view: ViewSpec =
            tr === 'iris'
              ? { q: 0, k: 'iris', r0: 0, r1: irisReach(o.ar), dq: U(dq) }
              : tr === 'iris-corner'
                ? { q: 0, k: 'iris', r0: 0, r1: irisReach(o.ar, 0, 1), dq: U(dq), x: 0, y: 1 }
                : tr === 'bars-v'
                  ? { q: 0, k: 'bars', n: 6, dq: U(dq) }
                  : tr === 'bars-h'
                    ? { q: 0, k: 'bars', n: 5, dq: U(dq), o: 'h' }
                    : tr === 'strip-h'
                      ? { q: 0, k: 'strip', dq: U(dq), o: 'h' }
                      : tr === 'strip-v'
                        ? { q: 0, k: 'strip', dq: U(dq) }
                        : { q: 0, k: 'wipe', dir: tr === 'wipe-b' ? 'b' : 't', dq: U(dq) }
          // 进场那一下上一段还得在底下（第一段前面是别的段，不去拉长它）
          if (prev && prev.endQ <= q + 1e-6) prev.endQ = q + U(dq)
          roles.push({ startQ: q, endQ: q + U(len), views: [view], z: z++, role: `蒙版转场·${REVEAL_ZH[tr]}` })
        }
        if (i === 1 || i === 2) captureQ.push(q + U(dq * 0.5))
        q += U(len)
      })
      overlays.push({ k: 'title', startQ: r0, endQ: q })
      continue
    }
    if (sec === 'mosaic') {
      // 格子拼图：九宫格里一段占对角和四角（1/4 拍一格），另一段补上四条边上的格子；再三条竖百叶窗换成下一段铺满
      const cells = grid3(g)
      const orderA = o.look === 'random' ? shuffled([0, 2, 4, 6, 8], o.rnd) : [4, 0, 8, 2, 6]
      const orderB = o.look === 'random' ? shuffled([1, 3, 5, 7], o.rnd) : [1, 5, 7, 3]
      const grow = (order: number[]): ViewSpec[] => order.map((_, j) => poly(order.slice(0, j + 1).map((c) => cells[c]), U(j)))
      roles.push({ startQ: q, endQ: q + U(11), views: grow(orderA), z: z++, role: '格子拼图·对角和四角', sh: true })
      roles.push({ startQ: q + U(5), endQ: q + U(11), views: grow(orderB), z: z++, role: '格子拼图·四条边', sh: true })
      roles.push({ startQ: q + U(9), endQ: q + U(12), views: [{ q: 0, k: 'bars', n: 3, dq: U(2) }], z: z++, role: '三条百叶窗换成下一段' })
      overlays.push({ k: 'bg', startQ: q, endQ: q + U(11) }, { k: 'title', startQ: q, endQ: q + U(12) })
      captureQ.push(q + U(7.5), q + U(9.8))
      q += U(12)
      continue
    }
    if (sec === 'shapes') {
      // 形状蒙版窗（蓝底）：圆窗弹出来 → 菱形 → 左右两个圆 → 六边形 → 小圆停一下再展开铺满
      const pop = (r: number, x?: number): ViewSpec => ({ q: 0, k: 'iris', r0: r * 0.7, r1: r, dq: U(0.6), ...(x !== undefined ? { x } : {}) })
      const shapes: Array<{ s: number; e: number; v: ViewSpec[]; role: string }> = [
        { s: 0, e: 2, v: [pop(0.36)], role: '圆窗' },
        { s: 2, e: 4, v: [poly([regular(g, 4, 0.4, -Math.PI / 2)])], role: '菱形窗' },
        { s: 4, e: 6, v: [pop(0.25, 0.3)], role: '左圆窗' },
        { s: 5, e: 6, v: [pop(0.25, 0.7)], role: '右圆窗（一对）' },
        { s: 6, e: 8, v: [poly([regular(g, 6, 0.38, 0)])], role: '六边形窗' },
        {
          s: 8,
          e: 12,
          v: [pop(0.22), { q: U(1), k: 'iris', r0: 0.22, r1: irisReach(o.ar), dq: U(2) }],
          role: '小圆窗 → 展开铺满'
        }
      ]
      for (const it of shapes) roles.push({ startQ: q + U(it.s), endQ: q + U(it.e), views: it.v, z: z++, role: `形状蒙版·${it.role}`, sh: true })
      overlays.push({ k: 'bg', startQ: q, endQ: q + U(11) }, { k: 'title', startQ: q, endQ: q + U(12) })
      captureQ.push(q + U(2.5), q + U(10))
      q += U(12)
      continue
    }
    if (sec === 'intro') {
      const P = o.intro === 'full' ? INTRO_FULL : INTRO_SHORT
      for (const it of P.items) roles.push({ startQ: q + U(it.s), endQ: q + U(it.e), views: [box(it.b)], z: z++, role: it.role, sh: true })
      overlays.push({ k: 'bg', startQ: q, endQ: q + U(P.len) }, { k: 'title', startQ: q, endQ: q + U(P.len) })
      captureQ.push(q + U(o.intro === 'full' ? 8.5 : 2.5), q + U(P.len - 1))
      q += U(P.len)
    } else if (sec === 'card') {
      overlays.push({ k: 'card', startQ: q, endQ: q + U(4), c: cards % 2 ? 'dark' : 'light' })
      cards += 1
      captureQ.push(q + 0.35, q + U(2))
      q += U(4)
    } else if (sec === 'cuts') {
      // 参考片：白底标题卡后面三段整屏 1 拍 / 1.5 拍 / 1 拍（再多就这样轮着）
      const n = Math.max(1, o.cuts)
      const c0 = q
      for (let i = 0; i < n; i += 1) {
        const len = CUTS_REF[i % CUTS_REF.length]
        roles.push({ startQ: q, endQ: q + U(len), views: [full], z: z++, role: '整屏' })
        q += U(len)
      }
      overlays.push({ k: 'title', startQ: c0, endQ: q })
      captureQ.push(c0 + U(1))
    } else if (sec === 'blur') {
      const b0 = q
      roles.push({ startQ: b0, endQ: b0 + U(14), views: [full], z: z++, role: '虚化铺底', bl: true })
      roles.push({ startQ: b0 + U(2), endQ: b0 + U(4), views: [box(VLOG_BOXES.blurL)], z: z++, role: '虚化底上的左窗', sh: true })
      roles.push({ startQ: b0 + U(4), endQ: b0 + U(6), views: [box(VLOG_BOXES.blurR)], z: z++, role: '虚化底上的右窗', sh: true })
      roles.push({ startQ: b0 + U(6), endQ: b0 + U(14), views: [box(VLOG_BOXES.blurL)], z: z++, role: '虚化底上的左窗', sh: true })
      roles.push({ startQ: b0 + U(8), endQ: b0 + U(14), views: [box(VLOG_BOXES.blurR)], z: z++, role: '虚化底上的右窗（一对）', sh: true })
      roles.push({ startQ: b0 + U(10), endQ: b0 + U(14), views: [{ q: 0, k: 'strip', dq: U(3.5) }], z: z++, role: '中间竖条展开到整屏' })
      overlays.push({ k: 'title', startQ: b0, endQ: b0 + U(14) })
      captureQ.push(b0 + U(9), b0 + U(11.7))
      q += U(14)
    } else if (sec === 'fast') {
      const n = Math.max(1, o.fast)
      const f0 = q
      let at = q
      for (let i = 0; i < n; i += 1) {
        const seq = o.look === 'ref' ? FAST_REF : FAST_RICH
        const step = i < seq.length ? seq[i] : FAST_MORE[(i - seq.length) % FAST_MORE.length]
        const len = typeof step === 'number' ? step : step.len
        const wipe = typeof step === 'number' ? null : step
        // 擦入用时：参考片 0.12–0.15 秒（1.25 个 1/4 拍），不超过这一段自己的长度
        const dq = wipe ? Math.min(1.25, len) : 0
        const views: ViewSpec[] = wipe ? [{ q: 0, k: 'wipe', dir: wipe.dir, dq: U(dq) }] : [full]
        // 擦入那一下上一段还得在底下
        if (wipe && roles.length) {
          const prev = roles[roles.length - 1]
          if (prev.endQ <= at + 1e-6) prev.endQ = at + U(dq)
        }
        roles.push({ startQ: at, endQ: at + U(len), views, z: z++, role: wipe ? `擦入（从${{ l: '左', r: '右', t: '上', b: '下' }[wipe.dir]}）` : '整屏' })
        if (i === 7) overlays.push({ k: 'black', startQ: at, endQ: at, frames: 1 })
        if (i === 3) captureQ.push(at + U(0.6))
        at += U(len)
      }
      overlays.push({ k: 'title', startQ: f0, endQ: at })
      q = at
    } else if (sec === 'end') {
      overlays.push({ k: 'end', startQ: q, endQ: q + U(4) })
      captureQ.push(q + U(2))
      q += U(4)
    }
  }
  const last = o.sections[o.sections.length - 1]
  const tailQ = last === 'end' || last === 'card' ? 0 : U(4)
  if (tailQ && roles.length) roles[roles.length - 1].endQ = Math.max(roles[roles.length - 1].endQ, q + tailQ)
  return { roles, overlays, totalQ: q, tailQ }
}

async function makeTool(args: Raw): Promise<AgentToolResult> {
  const picked = pickMaterials(args)
  if (!picked.ok) return picked.result
  const n = picked.clips.length
  const sectionsArg = Array.isArray(args.sections) ? (args.sections as unknown[]).map(str).filter((s) => SECTION_NAMES.has(s)) : []
  if (Array.isArray(args.sections) && sectionsArg.length < (args.sections as unknown[]).length) {
    return fail(`sections 里有不认识的段（可选 ${[...SECTION_NAMES].join(' / ')}）`)
  }
  const lookArg = str(args.look)
  const look: Look = lookArg === 'ref' || lookArg === 'random' ? lookArg : 'rich'
  // 随机按 seed 走：dryRun 看过的那一版，落地时给同一个 seed 就是同一版
  const seed = Math.round(num(args.seed) ?? Math.floor(Math.random() * 1e6))
  const rnd = seeded(seed)
  let sections: Section[]
  if (sectionsArg.length) sections = sectionsArg as Section[]
  else if (look === 'ref') sections = [...DEFAULT_SECTIONS]
  else {
    const base = n >= 20 ? RICH_SECTIONS : RICH_SECTIONS_SHORT
    // 随机：开头一段和最后的快切 + 片尾不动，中间几段打乱（两张标题卡不挨着）
    if (look === 'random') {
      let mid = shuffled(base.slice(1, -2), rnd)
      for (let k = 0; k < 6 && mid.some((s, i) => s === 'card' && mid[i + 1] === 'card'); k += 1) mid = shuffled(mid, rnd)
      sections = [base[0], ...mid, ...base.slice(-2)]
    } else sections = [...base]
  }
  const introArg = str(args.intro)
  const intro: 'full' | 'short' =
    introArg === 'short' || introArg === 'full' ? introArg : look === 'ref' || sectionsArg.length ? (n >= 16 ? 'full' : 'short') : 'short'
  const cuts = clamp(Math.round(num(args.cuts) ?? (n >= 16 ? 3 : 2)), 1, 12)
  const fast = clamp(Math.round(num(args.fast) ?? (n >= 24 ? 11 : n >= 12 ? 8 : 6)), 1, 40)
  const title = typeof args.title === 'string' ? args.title.trim() : 'Travel Vlog'
  const endText = typeof args.endText === 'string' ? args.endText.trim() : 'Keep the passion'
  const font = str(args.font)
  const values: Record<string, number | string | boolean> = { title, endText }
  if (font) values.font = font
  for (const key of ['bgColor', 'titleColor', 'endColor'] as const) {
    const v = str(args[key])
    if (/^#[0-9a-f]{6}$/i.test(v)) values[key] = v
  }
  if (args.smallTitle === false) values.smallTitle = false
  const captureQ: number[] = []
  const project = useEditor.getState().project
  const ar = Math.max(project.width, project.height) / Math.max(1, Math.min(project.width, project.height))
  const hasTitle = Boolean(title)
  const skipped = !hasTitle && sections.includes('textmask')
  const used = sections.filter((s) => s !== 'textmask' || hasTitle)
  return landWindowBeats({
    effectId: VLOG_CUT_ID,
    label: '蒙版快切片头',
    args,
    materials: picked.clips,
    template: (beatSec) => vlogTemplate({ sections, intro, cuts, fast, look, ar, hasTitle, rnd }, beatSec < 0.33 ? 2 : 1, captureQ),
    values,
    captureQ,
    outline: `${used.map((s) => SECTION_ZH[s]).join(' → ')}${look === 'random' ? `（随机种子 seed:${seed}，落地时给同一个 seed 就是这一版）` : ''}`,
    summary: ({ shots, totalSec, tracks }) =>
      `蒙版快切片头做好了（${picked.from}，${look === 'ref' && !sectionsArg.length ? '参考片原样' : look === 'random' ? '随机组合' : '丰富组合'}）：` +
      `${shots} 段画面、${Math.round(totalSec * 10) / 10} 秒，同时在场最多 ${tracks} 段；顺序：${used.map((s) => SECTION_ZH[s]).join(' → ')}` +
      `${sections.includes('card') ? `；标题卡「${title || '（没写标题）'}」` : ''}${sections.includes('end') ? `；片尾「${endText}」` : ''}` +
      `${skipped ? '；没写标题，文字蒙版那段跳过了' : ''}` +
      `${look === 'random' ? `；随机种子 seed:${seed}（同一个 seed 再做就是同一版）` : ''}` +
      `${project.width < project.height ? '（竖屏：小方窗、分屏改成上下排）' : ''}`,
    check:
      '开场小方窗是不是半拍一跳、四周有一圈暗边、小标题压在正中；标题卡的字是不是从大缩回原大、读得清；' +
      '文字蒙版里的画面看不看得出、推近时是不是冲进字里铺满；分屏的缝是不是匀的、一块块跳出来；蒙版转场（圆形展开、百叶窗、开门）是不是一下就铺满；' +
      '格子拼图是不是两段画面交错拼满九宫格；形状窗是不是正的（圆不扁）；虚化底是不是糊的；擦入是不是一条边扫过去；片尾大字和白字是不是叠在一起；人脸 / 主体有没有被方窗、分屏切掉',
    howTo:
      '整段重做：再调 make_mask_cut_opener（旧的会先删掉）。风格：look（rich 丰富默认 / ref 参考片原样 / random 每次打乱换一套）；' +
      '改标题 / 片尾字：title / endText（也能在效果条上直接改）；换字体：font（anton / bebas / heavy 思源黑体 / douyin 抖音美好体…）；' +
      '只要其中几段：sections（如 ["textmask","split","reveal","end"]）；开场短一点：intro:"short"；快切段数：cuts / fast；' +
      '不要中间小标题：smallTitle:false；换底色：bgColor（深蓝底）/ titleColor（白底卡的字色）/ endColor（片尾大字）'
  }).then((res) => {
    previewLog.info('agent', '蒙版快切片头', { materials: n, look, sections: sections.join(','), intro, cuts, fast })
    return res
  })
}

/** agentTools 分派进来：不是这组工具返回 null */
export async function runMaskCutTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  if (!MASK_CUT_TOOL_NAMES.has(name)) return null
  try {
    return await makeTool(args)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    previewLog.warn('agent', '蒙版快切片头失败', { tool: name, message })
    return fail(`蒙版快切片头没做成：${message}`)
  }
}
