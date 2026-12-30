/**
 * 「排版」口播出镜一族的共用件（P17–P20：四张「竖版口播视频布局模板」合集图，每张 9 款，共 36 款）。
 *
 * 版面：竖版 9:16 设计稿，宽 100 单位、高 DH（≈177.8）单位（talk 的 board 可以改成 1:1 方形 SQ = 100）。
 * 任何画幅都把整张版面等比放进画面正中（方形版面在 9:16 里上下露出底色），
 * 格子（RefDef.cellsAt）和装饰用同一套版面坐标，换画幅不会压字、出框、照片变形。底色（渐变、光斑、点阵、波浪）铺满整个画面。
 * 画面比版面宽很多（16:9）时分栏：版面沿空着的横缝切成几段从左到右并排（和 talkKit 同一套，见 talkKit 的 Board.cuts），
 * 不再只占中间一栏；有整屏格子（host / fullMat）的款不分栏。
 * 左 / 右半屏人物这类贴画面边的款不分栏，写 gx（多出来的宽插在哪几道竖缝）+ 人物格 snap：人物贴住画面边、撑宽，装饰挪到另一边。
 *
 * - 人物格：第 0 格 = 最下层轨道（口播主画面），role face（按人脸取景），入场从整屏缩进版面里的框（from 整屏），
 *   出场再放回整屏；split.ts 自带的米白描边关掉（ring false），描边 / 落影这里自己画，颜色、粗细可调。
 * - 素材格：第 1 格起，按轨道顺序放上层的素材；没放素材时露出底层画的占位块（淡底 + 一个线稿图标），
 *   版面不会空一块。
 * - 元件：标题、关键词卡、图标、胶囊……用 mod() 包起来（属性面板里能单独显示 / 挪 / 缩放 / 转 / 换色）；
 *   挨着素材格的说明字跟着格子走，不做元件。
 *
 * 参考卡上的模板编号和说明（「1 大圆人像居中 + 四角关键词卡片」这类）是图集标注，不做进画面。
 */
import { numParam } from '../motionParams'
import type { SplitFade } from '../split'
import { type O, type RefCell, ap, cc, defPb, mod, pcol, pnum, txt } from '../splitRef'
import { TAU, clamp, gear, heart, rgba, rrSub, star } from '../stickerPack/kit'
import { type G, type Pt, type TS, FONT, eb, eo, fillIt, line, noShadow, strokeIt, textW } from './els'
import { cellRad, cellSub } from './kit'
import { type Col, type Plan, type Probe, COL_FAR, TALK_COLS, colAt, fillCells, paintCols, pickSegs, probeO, scanRows, share, toPx } from './talkKit'

export { mod, pcol, pnum, txt }
export type { O }

/** 文案读取器 */
export type T = (key: string) => string

// ═══════════════════════════════════════════════════════════════════
// 版面
// ═══════════════════════════════════════════════════════════════════

/** 版面高（单位）：9:16 设计稿宽 100 单位 */
export const DH = 1600 / 9
/** 1:1 方形版面的高（talk 的 board 写它） */
export const SQ = 100

/** 这个画幅下版面的摆法：1 单位 = S 像素，版面左上角在 (ox, oy)；bh = 版面高（单位） */
export function frameOf(w: number, h: number, bh = DH): { S: number; ox: number; oy: number } {
  const S = Math.max(1e-6, Math.min(w / 100, h / bh))
  return { S, ox: (w - 100 * S) / 2, oy: (h - bh * S) / 2 }
}

/**
 * 版面（或分栏里的一栏）的摆法：x = 版面 x → 画面像素（不插缝时 = ox + 单位 × S）；ox = x(0)；
 * at = 二维换算（分栏时按 yu 落在哪一栏算；波浪这类铺满画面宽的件用）
 */
type Fr = { S: number; ox: number; oy: number; x: (xu: number) => number; at: (xu: number, yu: number) => Pt }

/** 不分栏的摆法：gx = 画面比版面宽时多出来的宽插在哪几道竖缝（见 TalkSpec.gx；缺省 = 版面居中） */
function frOf(w: number, h: number, bh: number, gx?: Array<[number, number]>): Fr {
  const { S, ox, oy } = frameOf(w, h, bh)
  const ex = w - 100 * S
  const x = gx && ex > 0.5 ? (xu: number): number => xu * S + ex * share(gx, xu) : (xu: number): number => ox + xu * S
  return { S, ox: x(0), oy, x, at: (xu, yu) => [x(xu), oy + yu * S] }
}

/**
 * 分栏的摆法（plan 见 talkKit 的 pickSegs：各栏同一个比例），剩下的宽均分到两边和栏缝里，
 * 每栏按画了东西的那一截竖向居中（见 talkKit 的 colsOf）
 */
function colsFr(plan: Plan, w: number, h: number, pr: Probe): Array<Col<Fr>> {
  const { segs, spans, s: S } = plan
  const n = segs.length
  const gap = Math.max(0, w - n * 100 * S) / (n + 1)
  const far = COL_FAR * Math.max(w, h)
  const maps = spans.map(([ca, cb], i) => ({ left: gap + i * (100 * S + gap), oy: h / 2 - ((ca + cb) / 2) * S }))
  const at = (xu: number, yu: number): Pt => {
    const q = maps[Math.max(0, segs.findIndex(([, yb], i) => yu < yb || i === n - 1))]
    return [q.left + xu * S, q.oy + yu * S]
  }
  const edge = (y: number): [number, number] => {
    const q = pr.cuts.find((v) => Math.abs(v[0] - y) < 1e-6)
    return q ? [q[1], q[2]] : [y, y]
  }
  return segs.map(([ya, yb], i): Col<Fr> => {
    const { left, oy } = maps[i]
    return {
      ya,
      yb,
      B: { S, ox: left, oy, x: (xu) => left + xu * S, at },
      F: { S, ox: left + far, oy, x: (xu) => left + far + xu * S, at },
      tile: [i === 0 ? 0 : (maps[i - 1].left + 100 * S + left) / 2, i === n - 1 ? w : (left + 100 * S + maps[i + 1].left) / 2],
      top: i === 0 ? 0 : oy + edge(ya)[1] * S,
      bot: i === n - 1 ? h : oy + edge(yb)[0] * S
    }
  })
}

/** 装饰绘制用的版面换算 */
export type D = {
  /** 版面 1 单位 = 多少像素（不含「装饰字号」） */
  S: number
  ox: number
  oy: number
  /** 版面高（单位）：9:16 = DH，方形 = SQ */
  H: number
  /** 元件画笔（u = S × 装饰字号） */
  g: G
  /** 版面坐标 → 画面像素 */
  x: (xu: number) => number
  y: (yu: number) => number
  p: (xu: number, yu: number) => Pt
  /** 二维换算（分栏时按 yu 落在哪一栏算，不管这一遍画的是哪一栏；不分栏时 = p） */
  at: (xu: number, yu: number) => Pt
  /** n 个尺寸单位 → 像素（含装饰字号） */
  s: (n: number) => number
}

/** fr = 分栏里这一栏的摆法（默认不分栏，版面放在画面正中） */
export function dOf(o: O, bh = DH, fr?: Fr): D {
  const { S, ox, oy, x, at } = fr ?? frOf(o.w, o.h, bh)
  const u = S * numParam(o.p, 'decoScale', 1)
  return {
    S,
    ox,
    oy,
    H: bh,
    g: { c: o.c, u, t: o.t, still: o.thumb },
    x,
    y: (yu) => oy + yu * S,
    p: (xu, yu) => [x(xu), oy + yu * S],
    at,
    s: (n) => n * u
  }
}

// ═══════════════════════════════════════════════════════════════════
// 格子
// ═══════════════════════════════════════════════════════════════════

/** 版面上的一格（版面单位：左上角 + 宽高；椭圆 / 圆就是外接框） */
export type TCell = {
  x: number
  y: number
  w: number
  h: number
  /** capsule = 竖 / 横胶囊（短边整个倒圆） */
  shape?: 'rect' | 'oval' | 'poly' | 'capsule'
  /** 多边形的点（版面单位） */
  poly?: Pt[]
  rotate?: number
  /** 口播人物格（只给第 0 格） */
  person?: boolean
  /**
   * 人物格从整屏缩进来（默认 true；多边形格不缩）。false：人物格不缩、按配对顺序最后画（压在素材格上面，
   * 素材当整屏背景、人物小圆压在上面的款用）
   */
  travel?: boolean
  /**
   * 人物格按人脸取景（role face，默认 true）。整屏 / 半屏高的大人像写 false：face 格按格子高度推近，
   * 格子一高就推得太近；不加 face 时按顺序配对（第 0 格 = 最下层轨道），照片居中铺满
   */
  face?: boolean
  /** 铺满整个画面（任何画幅都是整屏，不跟版面走）：整屏口播、整屏背景素材 */
  full?: boolean
  anim?: string
  fade?: SplitFade
  mat?: 'polaroid' | 'card'
  matPad?: number
  matFoot?: number
  /** 没放素材时占位块上的图标 */
  hold?: TIco
  /** 拍立得格（mat polaroid）没放素材时也画出白边（下边要写字的款用，见 footLabel） */
  holdMat?: boolean
  /**
   * 这条边贴画面边：'l' 左边贴画面左边、'r' 右边贴画面右边（离画面边照版面那么远），另一条边照旧按版面落位（横屏 / 方屏里插缝的空余把格子撑宽，见 TalkSpec.gx）。
   * 左 / 右半屏人物用（9:16 里版面和画面一样宽，贴不贴一样）；有贴边格子的款不分栏
   */
  snap?: 'l' | 'r'
  /** 贴边撑宽以后的宽高比上限（宽 / 高）：从没贴边的那头收（竖屏口播塞进太扁的格子只剩胸口，人物格一般给 0.75） */
  maxA?: number
  /** 矩形格左右两条边各自按插缝落位（跨缝的格子跟着拉宽，见 TalkSpec.gx）：大素材格用；缺省按横向中线落位、不变宽 */
  stretch?: boolean
}

/** 椭圆格 */
export const oval = (cx: number, cy: number, w: number, h = w, extra: Partial<TCell> = {}): TCell => ({ x: cx - w / 2, y: cy - h / 2, w, h, shape: 'oval', ...extra })
/** 矩形格 */
export const rect = (x: number, y: number, w: number, h: number, extra: Partial<TCell> = {}): TCell => ({ x, y, w, h, ...extra })
/** 第 0 格人物 */
export const who = (c: TCell): TCell => ({ ...c, person: true })
/** 整屏口播（第 0 格）：任何画幅都铺满、不做入场，装饰在上面依次出现 */
export const host = (extra: Partial<TCell> = {}): TCell => ({ x: 0, y: 0, w: 100, h: DH, person: true, full: true, travel: false, face: false, anim: 'none', ...extra })
/** 整屏背景素材格 */
export const fullMat = (extra: Partial<TCell> = {}): TCell => ({ x: 0, y: 0, w: 100, h: DH, full: true, ...extra })

/** cols = 分栏（格子按竖向中线落进哪一栏就按那一栏摆）；gx = 不分栏时多出来的宽插在哪几道竖缝（见 TalkSpec.gx） */
function toCells(list: TCell[], w: number, h: number, bh = DH, cols: Array<Col<Fr>> | null = null, gx?: Array<[number, number]>): RefCell[] {
  const one = cols ? null : frOf(w, h, bh, gx)
  return list.map((c) => {
    let mid = c.y + c.h / 2
    if (c.shape === 'poly' && c.poly?.length) {
      const ys = c.poly.map((p) => p[1])
      mid = (Math.min(...ys) + Math.max(...ys)) / 2
    }
    const { S, ox, oy, x } = one ?? colAt(cols as Array<Col<Fr>>, mid).B
    const fy = (yu: number): number => (oy + yu * S) / h
    const out: RefCell = c.full ? { x: 0, y: 0, w: 1, h: 1 } : { x: (ox + c.x * S) / w, y: fy(c.y), w: (c.w * S) / w, h: (c.h * S) / h }
    let px = x
    if (!c.full && one && (gx || c.snap || c.stretch)) {
      // 插缝：格子按横向中线落位（不跨缝变形）；stretch 的格子和多边形两头（多边形按各顶点）各自落位、跟着拉宽；
      // 贴边的那条边离画面边照版面那么远（9:16 不变）、另一条边按版面落位；太扁就从没贴边的那头收（都没贴边两头一起收）
      const xs = c.shape === 'poly' && c.poly?.length ? c.poly.map((p) => p[0]) : null
      const l = xs ? Math.min(...xs) : c.x
      const r = xs ? Math.max(...xs) : c.x + c.w
      const free = !!xs || !!c.stretch
      let x0 = c.snap === 'l' ? l * S : free || c.snap === 'r' ? x(l) : x((l + r) / 2) - ((r - l) * S) / 2
      let x1 = c.snap === 'r' ? w - (100 - r) * S : free || c.snap === 'l' ? x(r) : x0 + (r - l) * S
      const cap = c.maxA ? c.maxA * c.h * S : Infinity
      if (x1 - x0 > cap) {
        if (c.snap === 'r') x0 = x1 - cap
        else if (c.snap === 'l') x1 = x0 + cap
        else {
          const m = (x0 + x1) / 2
          x0 = m - cap / 2
          x1 = m + cap / 2
        }
      }
      out.x = x0 / w
      out.w = Math.max(1, x1 - x0) / w
      // 多边形贴边 / 收窄以后各顶点按插缝落位的比例压进新的左右边（贴着多边形画的线要用 o.cells 里的顶点，见 cellPoly）
      if (xs) {
        const a = x(l)
        const span = Math.max(1e-6, x(r) - a)
        px = (xu: number): number => x0 + ((x(xu) - a) / span) * (x1 - x0)
      }
    }
    if (c.shape === 'oval') out.clip = 'circle'
    if (c.shape === 'capsule') out.clip = 'capsule'
    if (c.shape === 'poly' && c.poly?.length) {
      out.clip = 'poly'
      out.poly = c.poly.map(([vx, vy]) => [px(vx) / w, fy(vy)] as [number, number])
      out.roundPoly = true
    }
    if (c.rotate) out.rotate = c.rotate
    if (c.fade) out.fade = c.fade
    if (c.mat) out.mat = c.mat
    if (c.matPad !== undefined) out.matPad = c.matPad
    if (c.matFoot !== undefined) out.matFoot = c.matFoot
    if (c.person) {
      if (c.face !== false) out.role = 'face'
      out.ring = false
      out.anim = c.anim ?? 'fade'
      // 只有人脸格从整屏缩进来：不加 face 的格子按素材片段自己的时间走（口播片段早就开始了，一上来就停在终点；
      // 片段和效果同时开始又会卡在整屏那一帧），所以大人像只做淡入
      if (c.travel !== false && c.face !== false && c.shape !== 'poly' && !c.full) out.from = { x: 0, y: 0, w: 1, h: 1 }
    } else if (c.anim) out.anim = c.anim
    return out
  })
}

// ═══════════════════════════════════════════════════════════════════
// 登记
// ═══════════════════════════════════════════════════════════════════

/**
 * navy 深藏青 / deep 深蓝发光 / mist 浅蓝白 / sky 蓝白；abyss 深海蓝（中间一团淡光）/ night 近黑的深蓝 / pale 灰蓝浅底；
 * marine 偏亮的深海蓝（上下差不多亮）/ ink 墨蓝（略带青灰）
 */
export type Theme = 'navy' | 'deep' | 'mist' | 'sky' | 'abyss' | 'night' | 'pale' | 'marine' | 'ink'

export type TalkSpec = {
  /** 版式名（效果 id = fx-split-pb-<id>，发布后不能改） */
  id: string
  name: string
  theme: Theme
  cells: TCell[]
  texts?: Array<[string, string, string]>
  /** 主色 / 副色默认值（装饰里读了 o.a / o.b 才有这两个颜色控件） */
  a?: string
  b?: string
  /** 素材格默认入场动画 */
  anim?: string
  /** 格子圆角默认值（格子短边的比例） */
  round?: number
  /** 版面高（单位）：默认 9:16 的 DH；1:1 方形模板写 SQ */
  board?: number
  /** 分栏的切口（版面单位 y，见 talkKit 的 Board.cuts）：缺省 = 自动找；false = 不分栏（围着人像一圈摆的这类拆开就散了） */
  cuts?: number[] | false
  /**
   * 画面比版面宽时（横屏 / 方屏）多出来的宽插在哪几道竖缝：[版面 x, 权重]（缺省 = 左右各一半，版面居中；同 talkKit 的 Board.gx）。
   * 缝左边的东西不动、右边的整体右移；跨缝的线、多边形格和贴边 / 拉宽的格子（TCell.snap / stretch）两头各自落位、跟着拉长，
   * 卡片 / 字这类元件别跨缝（要跟着拉宽的卡片宽写成 d.x(右) - d.x(左)）。写了 gx 的款不分栏
   */
  gx?: Array<[number, number]>
  /** 底层：主题底色之上、格子之下（卡片底、点阵、波浪、占位之外的东西） */
  back?: (o: O, d: D) => void
  over?: (o: O, t: T, d: D) => void
  defaults?: Record<string, number | string | boolean>
}

export function talk(s: TalkSpec): void {
  const dict: Record<string, string> = Object.fromEntries((s.texts ?? []).map(([k, , v]) => [k, v]))
  const over = s.over
  const holdIdx = s.cells.map((c, i) => (c.person ? -1 : i)).filter((i) => i >= 0)
  const holds = holdIdx.map((i): [number, TIco, boolean] => [i, s.cells[i].hold ?? 'image', s.cells[i].holdMat === true])
  const bh = s.board ?? DH
  const back = (o: O, d: D): void => {
    themeBg(o, s.theme)
    s.back?.(o, d)
    holders(o, d, s.theme, holds)
  }
  // 分栏（见 talkKit 的 Board.cuts）：整屏格子按画面铺满，不分栏；写了 gx 的款横屏 / 方屏按插缝摆，也不分栏
  const canCols = s.cuts !== false && !s.gx && s.cells.every((c) => !c.full && !c.snap)
  let auto: Probe | undefined
  const probe = (): Probe => {
    if (auto) return auto
    // 版面原比例画在 240 像素宽的小画布上：一遍正常画（格子涂实色），一遍版面内容挪到画外，比出空横条（≥ 0.9 单位高才能切）
    const pw = 240
    const ph = Math.max(16, Math.round((bh * pw) / 100))
    const fr = frOf(pw, ph, bh)
    const far = COL_FAR * Math.max(pw, ph)
    const off: Fr = { ...fr, ox: fr.ox + far, x: (xu) => fr.x(xu) + far }
    const px = toCells(s.cells, pw, ph, bh).map((q) => toPx(q, pw, ph))
    auto = scanRows(pw, ph, Math.max(2, 0.9 * fr.S), (py) => (py - fr.oy) / fr.S, px, (c, real) => {
      const o = probeO(c, pw, ph, px, s.a, s.b)
      const d = dOf(o, bh, real ? fr : off)
      back(o, d)
      if (real) fillCells(c, px)
      over?.(o, (key) => txt(o, key, dict[key] ?? ''), d)
    })
    return auto
  }
  const cuts = (): number[] => (Array.isArray(s.cuts) ? [...s.cuts].sort((a, b) => a - b) : probe().cuts.map((q) => q[0]))
  const colCache = new Map<string, Array<Col<Fr>> | null>()
  const colsAt = (w: number, h: number): Array<Col<Fr>> | null => {
    if (!canCols) return null
    const key = `${w}x${h}`
    let v = colCache.get(key)
    if (v === undefined) {
      const plan = pickSegs(100, bh, 0, probe, w, h, cuts)
      v = plan ? colsFr(plan, w, h, probe()) : null
      if (colCache.size > 32) colCache.clear()
      colCache.set(key, v)
    }
    return v
  }
  TALK_COLS.set(s.id, () => ({ can: canCols, H: bh, probe: canCols ? probe() : null, plan: canCols ? pickSegs(100, bh, 0, probe, 1920, 1080, cuts) : null }))
  /** 画一层装饰：不分栏就整层画一遍，分栏就每栏各画（见 talkKit 的 paintCols） */
  const layer = (o: O, draw: (d: D) => void): void => {
    const cols = colsAt(o.w, o.h)
    if (cols) paintCols(o, cols, (fr) => draw(dOf(o, bh, fr)))
    else draw(dOf(o, bh, frOf(o.w, o.h, bh, s.gx)))
  }
  defPb({
    layout: s.id,
    name: s.name,
    cells: toCells(s.cells, 1080, Math.round((1080 * bh) / 100), bh, null, s.gx),
    cellsAt: (w, h) => toCells(s.cells, w, h, bh, colsAt(w, h), s.gx),
    orient: 'keep',
    anim: s.anim ?? 'fade',
    a: s.a,
    b: s.b,
    texts: s.texts,
    under: (o) => layer(o, (d) => back(o, d)),
    over: over
      ? (o) => {
        const t: T = (key) => txt(o, key, dict[key] ?? '')
        layer(o, (d) => over(o, t, d))
      }
      : undefined,
    defaults: { gap: 0, round: s.round ?? 0.08, ...(s.defaults ?? {}) }
  })
}

// ═══════════════════════════════════════════════════════════════════
// 时间
// ═══════════════════════════════════════════════════════════════════

const easeOut = (x: number): number => 1 - Math.pow(1 - clamp(x, 0, 1), 3)

/**
 * 第 i 格（素材格，i ≥ 1）入场到哪了：和 split.ts 逐格的 raw 同一套（素材按轨道顺序错开），出场跟格子一起淡。
 * 有人脸格时素材按「第几个素材」错开（第 1 格不等）；没有人脸格（整屏 / 半屏大人像）时按格子序号错开
 */
export function cellIn(o: O, i: number): number {
  if (o.thumb) return 1
  const inSec = Math.max(0.05, numParam(o.p, 'inSec', 0.6))
  const stagger = numParam(o.p, 'stagger', 0.12)
  const faced = o.cells.some((cl) => cl.role === 'face')
  return easeOut((o.t - Math.max(0, faced ? i - 1 : i) * stagger) / inSec) * easeOut(o.out)
}

/** 人物格落位后才出现的东西（描边、落影）：入场缩进来的那 0.6 秒不画；出场人物一开始放大就收掉 */
export function landK(o: O, delay = 0.05): number {
  if (o.thumb) return 1
  const inSec = Math.max(0.05, numParam(o.p, 'inSec', 0.6))
  const k = easeOut((o.t - inSec * 0.85 - delay) / 0.3)
  return k * clamp((easeOut(o.out) - 0.8) / 0.2, 0, 1)
}

/** 第 i 件装饰的出现进度（一组按 step 错开） */
export const kAt = (o: O, delay: number, i = 0, step = 0.1, dur = 0.5): number => ap(o, delay + i * step, dur)

/** 一块按 k 淡入 + 从 (dx, dy) 像素处滑到原位 */
export function slide(g: G, k: number, dx: number, dy: number, fn: () => void): void {
  if (k <= 0) return
  const c = g.c
  c.save()
  c.globalAlpha *= clamp(k * 1.4, 0, 1)
  c.translate(dx * (1 - k), dy * (1 - k))
  fn()
  c.restore()
}

/** 一块按 k 从 (x, y) 处弹出（缩放 + 淡入） */
export function popAt(g: G, k: number, x: number, y: number, fn: () => void): void {
  if (k <= 0) return
  const c = g.c
  const s = 0.55 + 0.45 * eb(k)
  c.save()
  c.globalAlpha *= clamp(k * 2, 0, 1)
  c.translate(x, y)
  c.scale(s, s)
  c.translate(-x, -y)
  fn()
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// 底色
// ═══════════════════════════════════════════════════════════════════

/** 主题默认底色（上 / 下） */
const BG: Record<Theme, [string, string]> = {
  navy: ['#13263D', '#02132A'],
  deep: ['#0B2340', '#031A37'],
  mist: ['#F4F7FC', '#EAF1FA'],
  sky: ['#F7F9FD', '#EFF3FA'],
  abyss: ['#0D2448', '#06162F'],
  night: ['#09173A', '#050E25'],
  pale: ['#E6EDF7', '#D5E0EF'],
  marine: ['#0D2747', '#06223F'],
  ink: ['#112236', '#07182B']
}

export const isDark = (th: Theme): boolean => th === 'navy' || th === 'deep' || th === 'abyss' || th === 'night' || th === 'marine' || th === 'ink'

function themeBg(o: O, th: Theme): void {
  const c = o.c
  const [t0, b0] = BG[th]
  const top = pcol(o, 'bg1', '背景色（上）', t0)
  const bottom = pcol(o, 'bg2', '背景色（下）', b0)
  const g = c.createLinearGradient(0, 0, 0, o.h)
  g.addColorStop(0, top)
  g.addColorStop(1, bottom)
  c.fillStyle = g
  c.fillRect(0, 0, o.w, o.h)
  const M = Math.max(o.w, o.h)
  const glow = (x: number, y: number, r: number, col: string): void => {
    const rg = c.createRadialGradient(x, y, 0, x, y, r)
    rg.addColorStop(0, col)
    rg.addColorStop(1, rgba(col, 0))
    c.fillStyle = rg
    c.fillRect(0, 0, o.w, o.h)
  }
  const light = pnum(o, 'bgGlow', '底色光晕', 1, 0, 2, 0.01)
  if (light <= 0) return
  // One normal pass preserves the existing design at 1. Reapply only
  // the extra fraction above 1 since globalAlpha cannot exceed 1.
  for (let strength = light; strength > 0; strength -= 1) {
    c.save()
    c.globalAlpha *= Math.min(1, strength)
    if (th === 'navy') {
      glow(o.w * 0.5, o.h * 0.3, M * 0.55, 'rgba(70,110,175,0.22)')
      glow(o.w * 0.08, o.h * 0.02, M * 0.35, 'rgba(120,150,200,0.12)')
    } else if (th === 'deep') {
      glow(o.w * 0.5, o.h * 0.35, M * 0.6, 'rgba(60,110,190,0.2)')
      // 左上斜向两道淡光
      c.save()
      c.translate(o.w * 0.1, 0)
      c.rotate(-0.5)
      for (const [x, w, a] of [
        [0, 0.05, 0.05],
        [0.09, 0.025, 0.04]
      ] as Array<[number, number, number]>) {
        const lg2 = c.createLinearGradient(0, 0, 0, M * 0.7)
        lg2.addColorStop(0, `rgba(150,190,255,${a})`)
        lg2.addColorStop(1, 'rgba(150,190,255,0)')
        c.fillStyle = lg2
        c.fillRect(x * M, 0, w * M, M * 0.7)
      }
      c.restore()
    } else if (th === 'mist') {
      glow(o.w * 0.85, o.h * 0.12, M * 0.35, 'rgba(255,255,255,0.9)')
      glow(o.w * 0.1, o.h * 0.55, M * 0.4, 'rgba(214,226,246,0.55)')
      glow(o.w * 0.9, o.h * 0.85, M * 0.35, 'rgba(206,220,246,0.5)')
    } else if (th === 'abyss') {
      glow(o.w * 0.5, o.h * 0.32, M * 0.55, 'rgba(66,112,190,0.2)')
      glow(o.w * 0.92, o.h * 0.06, M * 0.3, 'rgba(110,150,215,0.1)')
    } else if (th === 'night') {
      glow(o.w * 0.5, o.h * 0.4, M * 0.6, 'rgba(40,80,150,0.14)')
    } else if (th === 'pale') {
      glow(o.w * 0.8, o.h * 0.1, M * 0.4, 'rgba(255,255,255,0.75)')
      glow(o.w * 0.15, o.h * 0.8, M * 0.4, 'rgba(196,212,238,0.5)')
    } else if (th === 'marine') {
      glow(o.w * 0.55, o.h * 0.3, M * 0.55, 'rgba(78,124,198,0.18)')
      glow(o.w * 0.1, o.h * 0.95, M * 0.4, 'rgba(60,110,190,0.1)')
    } else if (th === 'ink') {
      glow(o.w * 0.5, o.h * 0.35, M * 0.6, 'rgba(52,92,160,0.13)')
      glow(o.w * 0.5, o.h * 1.05, M * 0.5, 'rgba(40,96,200,0.12)')
    } else {
      glow(o.w * 0.2, o.h * 0.15, M * 0.4, 'rgba(255,255,255,0.85)')
      glow(o.w * 0.85, o.h * 0.7, M * 0.4, 'rgba(222,231,248,0.6)')
    }
    c.restore()
  }
}

/** 没放素材的格子露出来的占位块（底层画，跟着格子的形状 / 圆角 / 斜度；淡入同格子）。mat：拍立得格先画一圈白边 */
function holders(o: O, d: D, th: Theme, list: Array<[number, TIco, boolean]>): void {
  if (!list.length) return
  const c = o.c
  const dark = isDark(th)
  const fill = pcol(o, 'holdCol', '素材占位颜色', dark ? '#1C3556' : '#E2E9F3')
  const ink = dark ? 'rgba(255,255,255,0.32)' : 'rgba(80,110,160,0.38)'
  for (const [i, kind, mat] of list) {
    const cl = o.cells[i]
    const k = cellIn(o, i)
    if (!cl || k <= 0.002) continue
    c.save()
    c.globalAlpha *= k
    c.beginPath()
    cellSub(o, i)
    if (mat && cl.mat === 'polaroid') {
      // 白边（和 split.ts 的 paintMat 同色），占位块只铺照片那一块
      c.fillStyle = '#F8FAFC'
      c.fill()
      c.beginPath()
      c.save()
      c.translate(cl.x + cl.w / 2, cl.y + cl.h / 2)
      c.rotate(((cl.rotate ?? 0) * Math.PI) / 180)
      rrSub(c, -cl.w / 2, -cl.h / 2, cl.w, cl.h, cellRad(o, i))
      c.restore()
    }
    c.fillStyle = fill
    c.fill()
    c.clip()
    const q = cc(o, i)
    const rot = cl.rotate ?? 0
    // 微斜的卡片图标跟着斜；转得多的（45° 菱形）图标摆正、收小、略往上，不压格子里的说明字
    const tilted = Math.abs(rot) > 20
    const r = Math.min(q.w, q.h) * (tilted ? 0.15 : 0.2)
    c.translate(q.cx, q.cy)
    if (!tilted) c.rotate((rot * Math.PI) / 180)
    tico(d.g, kind, 0, tilted ? -r * 0.3 : 0, r / d.g.u, ink)
    c.restore()
  }
}

// ═══════════════════════════════════════════════════════════════════
// 人物 / 素材格的边
// ═══════════════════════════════════════════════════════════════════

/**
 * 第 i 格描边（含圆 / 圆角 / 多边形 / 斜放），lw 单位。shadow：格子外面一圈落影 / 光晕（只画在格子外面）
 */
export function edge(o: O, d: D, i: number, col: string, lw: number, k = 1, shadow = '', blur = 2.4): void {
  if (k <= 0 || !o.cells[i]) return
  const c = o.c
  c.save()
  c.globalAlpha *= clamp(k * 1.4, 0, 1)
  if (shadow) {
    c.save()
    c.beginPath()
    c.rect(-2, -2, o.w + 4, o.h + 4)
    cellSub(o, i)
    c.clip('evenodd')
    c.beginPath()
    cellSub(o, i)
    c.shadowColor = shadow
    c.shadowBlur = blur * d.g.u
    c.shadowOffsetY = blur * 0.25 * d.g.u
    c.fillStyle = '#000'
    c.fill()
    c.restore()
  }
  if (lw > 0) {
    c.beginPath()
    cellSub(o, i)
    c.lineJoin = 'round'
    c.strokeStyle = col
    c.lineWidth = Math.max(1, lw * d.g.u)
    c.stroke()
  }
  c.restore()
}

/**
 * 第 i 格多边形落到画面上的顶点（像素）。横屏 / 方屏里贴边或收窄的多边形格顶点不在 d.p 算的地方（见 toCells），
 * 贴着多边形边画的线用这个；不是多边形格时退回 fb（版面顶点经 d.p）
 */
export function cellPoly(o: O, i: number, fb: Pt[]): Pt[] {
  const p = o.cells[i]?.poly
  return p && p.length === fb.length ? p.map(([x, y]) => [x, y] as Pt) : fb
}

/**
 * 人物描边元件（颜色 / 粗细可调）。holes：压在人物上面的素材格 —— 描边画在所有格子之后，
 * 不挖掉的话人物的边会从这些素材上面划过去
 */
export function personEdge(o: O, d: D, def: { col: string; w: number; shadow?: string; blur?: number }, i = 0, holes: number[] = []): void {
  mod(o, 'ring', '人像描边', () => {
    const col = pcol(o, 'ringCol', '描边颜色', def.col)
    const lw = pnum(o, 'ringW', '描边粗细', def.w, 0, 3, 0.05)
    const c = o.c
    c.save()
    for (const j of holes) {
      if (!o.cells[j] || cellIn(o, j) <= 0) continue
      c.beginPath()
      c.rect(-2, -2, o.w + 4, o.h + 4)
      cellSub(o, j)
      c.clip('evenodd')
    }
    edge(o, d, i, col, lw, landK(o), def.shadow ?? '', def.blur ?? 2.4)
    c.restore()
  })
}

/**
 * 拍立得素材格（mat polaroid）下边那截白边里写一行字：跟着格子转、跟着格子淡入淡出。
 * 白边的宽和 split.ts 的 paintMat 一样算（上 / 左右 = 短边 × matPad，下 = 上 × matFoot）
 */
export function footLabel(o: O, d: D, i: number, text: string, t: TS): void {
  const cl = o.cells[i]
  const k = cellIn(o, i)
  if (!cl || k <= 0 || !text) return
  const pad = Math.min(cl.w, cl.h) * (cl.matPad ?? 0.06)
  const extra = pad * (cl.matFoot ?? 1.6)
  const c = o.c
  c.save()
  c.globalAlpha *= clamp(k * 1.4, 0, 1)
  c.translate(cl.x + cl.w / 2, cl.y + cl.h / 2)
  c.rotate(((cl.rotate ?? 0) * Math.PI) / 180)
  line(d.g, text, 0, cl.h / 2 + extra / 2, { align: 'center', ...t, maxW: cl.w })
  c.restore()
}

/** 第 i 格中心 / 边（像素） */
export const box = cc

/** 第 i 格这一帧的圆角（像素） */
export const radOf = cellRad

// ═══════════════════════════════════════════════════════════════════
// 字
// ═══════════════════════════════════════════════════════════════════

/** 黑体 */
export const HEI = (size: number, color: string, weight: number | string = 700, x: Partial<TS> = {}): TS => ({ size, family: FONT.hei, weight, color, ...x })

/** 多行字，整块按 y 竖直居中（x 按 align），返回总高（像素） */
export function block(g: G, text: string, x: number, y: number, t: TS, lh = 1.3, k = 1): number {
  const rows = text.split('\n')
  const step = lh * t.size * g.u
  const y0 = y - ((rows.length - 1) * step) / 2
  rows.forEach((r, i) => line(g, r, x, y0 + i * step, t, clamp(k * (rows.length + 0.4) - i * 0.7, 0, 1)))
  return rows.length * step
}

/** 一段字最宽一行的宽（像素） */
export function blockW(g: G, text: string, t: TS): number {
  return Math.max(0, ...text.split('\n').map((r) => textW(g, r, t)))
}

/** 「/」或「|」拆条 */
export function items(s: string, n?: number): string[] {
  const list = s
    .split(s.includes('|') ? '|' : '/')
    .map((x) => x.trim())
    .filter(Boolean)
  return n ? list.slice(0, n) : list
}

/** 一条里「标题 说明」两段（按第一个空格拆） */
export function two(s: string): [string, string] {
  const i = s.search(/\s/)
  return i > 0 ? [s.slice(0, i), s.slice(i + 1).trim()] : [s, '']
}

/** 两个字以上的词按「\n」（或两字一行）折成两行（「痛点分析」→「痛点\n分析」） */
export function wrap2(s: string): string {
  if (s.includes('\n')) return s
  const ch = [...s]
  if (ch.length <= 3) return s
  const h = Math.ceil(ch.length / 2)
  return `${ch.slice(0, h).join('')}\n${ch.slice(h).join('')}`
}

// ═══════════════════════════════════════════════════════════════════
// 卡片 / 胶囊
// ═══════════════════════════════════════════════════════════════════

/**
 * 卡片样式：white 白卡落影；soft 半透明白 + 浅蓝边（浅色款）；mist 浅灰白卡 + 细边；
 * frost 深色款上的磨砂浅片；slate 深色款灰蓝片；glass 深色款深蓝玻璃片；line 只描边
 */
export type Look = 'white' | 'soft' | 'mist' | 'frost' | 'slate' | 'glass' | 'line'

/** 一张圆角卡（x, y 左上，w / h 像素，r 单位）；fill 覆盖底色 */
export function card(g: G, x: number, y: number, w: number, h: number, r: number, look: Look, fill = '', edgeCol = ''): void {
  const c = g.c
  const R = Math.max(0, Math.min(r * g.u, w / 2, h / 2))
  c.save()
  c.beginPath()
  rrSub(c, x, y, w, h, R)
  const shade = (a: number, blur: number, oy: number): void => {
    c.shadowColor = `rgba(38,60,110,${a})`
    c.shadowBlur = blur * g.u
    c.shadowOffsetY = oy * g.u
  }
  if (look === 'white') {
    shade(0.13, 2.6, 0.7)
    fillIt(c, fill || '#FFFFFF')
  } else if (look === 'soft') {
    shade(0.08, 2.2, 0.5)
    fillIt(c, fill || 'rgba(255,255,255,0.72)')
    noShadow(c)
    strokeIt(c, edgeCol || 'rgba(196,212,240,0.95)', Math.max(1, 0.2 * g.u))
  } else if (look === 'mist') {
    shade(0.06, 1.8, 0.4)
    fillIt(c, fill || 'rgba(247,249,253,0.96)')
    noShadow(c)
    strokeIt(c, edgeCol || 'rgba(226,233,244,1)', Math.max(1, 0.16 * g.u))
  } else if (look === 'frost') {
    fillIt(c, fill || 'rgba(255,255,255,0.1)')
    strokeIt(c, edgeCol || 'rgba(255,255,255,0.3)', Math.max(1, 0.18 * g.u))
  } else if (look === 'slate') {
    fillIt(c, fill || 'rgba(96,116,140,0.42)')
    strokeIt(c, edgeCol || 'rgba(255,255,255,0.16)', Math.max(1, 0.15 * g.u))
  } else if (look === 'glass') {
    fillIt(c, fill || 'rgba(28,52,84,0.62)')
    strokeIt(c, edgeCol || 'rgba(255,255,255,0.26)', Math.max(1, 0.16 * g.u))
  } else strokeIt(c, edgeCol || fill || 'rgba(255,255,255,0.5)', Math.max(1, 0.2 * g.u))
  c.restore()
}

/** 胶囊（中心 x, y；w 像素宽、h 单位高），字居中 */
export function capsule(g: G, text: string, x: number, y: number, h: number, look: Look, t: TS, w = 0, fill = '', padX = 1.1): number {
  const H = h * g.u
  const W = w || textW(g, text, t) + H * padX
  card(g, x - W / 2, y - H / 2, W, H, h / 2, look, fill)
  line(g, text, x, y + H * 0.02, { ...t, align: 'center', maxW: W - H * 0.5 })
  return W
}

/** 圆底图标（实心圆 + 图标）；ring：外圈细边 */
export function disc(g: G, kind: TIco, x: number, y: number, r: number, bg: string, fg: string, ring = '', ringW = 0.18, iconK = 0.56): void {
  const c = g.c
  c.save()
  c.beginPath()
  c.arc(x, y, r * g.u, 0, TAU)
  fillIt(c, bg)
  if (ring) strokeIt(c, ring, Math.max(1, ringW * g.u))
  c.restore()
  tico(g, kind, x, y, r * iconK, fg)
}

/** 画面上的一个点 + 柔光（装饰小圆点） */
export function dot(g: G, x: number, y: number, r: number, col: string, glow = 0): void {
  const c = g.c
  c.save()
  if (glow > 0) {
    c.shadowColor = col
    c.shadowBlur = glow * g.u
  }
  c.beginPath()
  c.arc(x, y, r * g.u, 0, TAU)
  fillIt(c, col)
  c.restore()
}

/** 四角星闪光 */
export function sparkle(g: G, x: number, y: number, r: number, col: string, k = 1): void {
  if (k <= 0) return
  const c = g.c
  const R = r * g.u * (0.6 + 0.4 * eb(k))
  c.save()
  c.globalAlpha *= clamp(k * 2, 0, 1)
  c.translate(x, y)
  c.beginPath()
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * TAU - Math.PI / 2
    const rr = i % 2 ? R * 0.22 : R
    if (i) c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
    else c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
  }
  c.closePath()
  fillIt(c, col)
  c.restore()
}

/** 点阵（cols × rows 个小点，左上角 x, y，间距 gap 单位） */
export function dotGrid(g: G, x: number, y: number, cols: number, rows: number, gap: number, r: number, col: string, k = 1): void {
  if (k <= 0) return
  const c = g.c
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  c.fillStyle = col
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      c.beginPath()
      c.arc(x + i * gap * g.u, y + j * gap * g.u, r * g.u, 0, TAU)
      c.fill()
    }
  }
  c.restore()
}

/** 虚线圆弧（圆心 x, y，半径 R 像素，a0..a1 弧度），k 画到哪；dash 单位，空 = 实线 */
export function dashArc(g: G, x: number, y: number, R: number, a0: number, a1: number, col: string, lw: number, dash: [number, number] | null, k = 1): void {
  if (k <= 0 || R <= 0) return
  const c = g.c
  const end = a0 + (a1 - a0) * eo(k)
  c.save()
  if (dash) c.setLineDash(dash.map((v) => v * g.u))
  c.beginPath()
  if (Math.abs(end - a0) >= TAU - 1e-6) c.arc(x, y, R, a0, end, a1 < a0)
  else {
    // 不满一圈的弧按折线画（5° 一段）：元件量外接框时 arc() 按整圆算，缩放 / 旋转中心会偏到圆心去
    const n = Math.max(8, Math.ceil(Math.abs(end - a0) / (Math.PI / 36)))
    for (let i = 0; i <= n; i += 1) {
      const a = a0 + ((end - a0) * i) / n
      if (i) c.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R)
      else c.moveTo(x + Math.cos(a) * R, y + Math.sin(a) * R)
    }
  }
  c.lineCap = 'round'
  strokeIt(c, col, Math.max(1, lw * g.u))
  c.restore()
}

/** 角度 → 弧度 */
export const rad = (deg: number): number => (deg * Math.PI) / 180

/** 一块按 k 淡入、往上浮 3 单位到原位（标题 / 副标题） */
export function rise(g: G, k: number, fn: () => void, dy = 3): void {
  slide(g, k, 0, dy * g.u, fn)
}

/** 虚线 / 实线折线（像素点），k 画到哪；arrow：末端箭头长（单位） */
export function path(g: G, pts: Pt[], col: string, lw: number, k = 1, dash: [number, number] | null = null, arrow = 0): void {
  if (k <= 0 || pts.length < 2) return
  const c = g.c
  // 按长度截到 k
  const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]))
  const total = seg.reduce((a, b) => a + b, 0)
  let left = total * eo(k)
  const out: Pt[] = [pts[0]]
  for (let i = 0; i < seg.length && left > 0; i += 1) {
    const f = Math.min(1, left / Math.max(1e-6, seg[i]))
    const a = pts[i]
    const b = pts[i + 1]
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f])
    left -= seg[i]
  }
  c.save()
  if (dash) c.setLineDash(dash.map((v) => v * g.u))
  c.beginPath()
  out.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.lineCap = 'round'
  c.lineJoin = 'round'
  strokeIt(c, col, Math.max(1, lw * g.u))
  c.setLineDash([])
  if (arrow > 0 && out.length >= 2) {
    const [x1, y1] = out[out.length - 1]
    const [x0, y0] = out[out.length - 2]
    const a = Math.atan2(y1 - y0, x1 - x0)
    const L = arrow * g.u
    c.beginPath()
    c.moveTo(x1 + Math.cos(a) * L * 0.2, y1 + Math.sin(a) * L * 0.2)
    c.lineTo(x1 - Math.cos(a - 0.5) * L, y1 - Math.sin(a - 0.5) * L)
    c.lineTo(x1 - Math.cos(a + 0.5) * L, y1 - Math.sin(a + 0.5) * L)
    c.closePath()
    fillIt(c, col)
  }
  c.restore()
}

/** 二次曲线采样成折线（像素点） */
export function curve(p0: Pt, p1: Pt, p2: Pt, n = 28): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n
    const a = (1 - t) * (1 - t)
    const b = 2 * (1 - t) * t
    const e = t * t
    return [a * p0[0] + b * p1[0] + e * p2[0], a * p0[1] + b * p1[1] + e * p2[1]] as Pt
  })
}

/** 过一串点的平滑曲线（Catmull-Rom，每段 n 个点；点是像素坐标），首尾就是第一个 / 最后一个点 */
export function spline(pts: Pt[], n = 12): Pt[] {
  if (pts.length < 3) return pts.slice()
  const out: Pt[] = []
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[Math.max(0, i - 1)]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[Math.min(pts.length - 1, i + 2)]
    for (let j = 0; j < n; j += 1) {
      const t = j / n
      const t2 = t * t
      const t3 = t2 * t
      const f = (a: number, b: number, c: number, d: number): number =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  out.push(pts[pts.length - 1])
  return out
}

/** 三次曲线采样成折线 */
export function bezier(p0: Pt, p1: Pt, p2: Pt, p3: Pt, n = 32): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n
    const m = 1 - t
    return [
      m * m * m * p0[0] + 3 * m * m * t * p1[0] + 3 * m * t * t * p2[0] + t * t * t * p3[0],
      m * m * m * p0[1] + 3 * m * m * t * p1[1] + 3 * m * t * t * p2[1] + t * t * t * p3[1]
    ] as Pt
  })
}

/** 小十字（浮动的「+」装饰） */
export function plus(g: G, x: number, y: number, r: number, col: string, lw = 0.35, k = 1): void {
  if (k <= 0) return
  const c = g.c
  const R = r * g.u
  c.save()
  c.globalAlpha *= clamp(k * 2, 0, 1)
  c.beginPath()
  c.moveTo(x - R, y)
  c.lineTo(x + R, y)
  c.moveTo(x, y - R)
  c.lineTo(x, y + R)
  c.lineCap = 'round'
  strokeIt(c, col, Math.max(1, lw * g.u))
  c.restore()
}

/** 柔光球（深色底上的蓝色小球 / 玻璃球） */
export function orb(g: G, x: number, y: number, r: number, col: string, k = 1): void {
  if (k <= 0) return
  const c = g.c
  const R = r * g.u
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  const rg = c.createRadialGradient(x - R * 0.35, y - R * 0.4, R * 0.05, x, y, R)
  rg.addColorStop(0, rgba('#FFFFFF', 0.55))
  rg.addColorStop(0.35, col)
  rg.addColorStop(1, rgba(col, 0.75))
  c.beginPath()
  c.arc(x, y, R, 0, TAU)
  c.fillStyle = rg
  c.fill()
  c.restore()
}

/** 层叠波浪（底部浅蓝波浪带）：y0 波浪顶（像素），n 层，颜色由浅到深 */
export function waves(o: O, d: D, y0: number, cols: string[], amp: number, k = 1, seed = 0): void {
  if (k <= 0) return
  // 铺满画面宽：分栏时按二维换算落位（每栏各画一遍也接得上）
  y0 = d.at(0, (y0 - d.oy) / d.S)[1]
  const c = o.c
  const W = o.w
  const tt = o.thumb ? 0 : o.t
  c.save()
  c.globalAlpha *= clamp(k * 1.3, 0, 1)
  cols.forEach((col, j) => {
    const top = y0 + j * amp * 0.9 * d.S
    const A = amp * d.S * (1 - j * 0.12)
    const ph = seed + j * 1.7 + tt * 0.35 * (j % 2 ? -1 : 1)
    c.beginPath()
    c.moveTo(0, o.h)
    for (let i = 0; i <= 40; i += 1) {
      const x = (W * i) / 40
      const v = Math.sin((x / W) * TAU * 0.9 + ph) * 0.6 + Math.sin((x / W) * TAU * 1.7 + ph * 1.3) * 0.4
      c.lineTo(x, top + v * A)
    }
    c.lineTo(W, o.h)
    c.closePath()
    const lg2 = c.createLinearGradient(0, top - A, 0, o.h)
    lg2.addColorStop(0, col)
    lg2.addColorStop(1, rgba(col, 0.95))
    c.fillStyle = lg2
    c.fill()
    // 波峰一道白细边
    c.beginPath()
    for (let i = 0; i <= 40; i += 1) {
      const x = (W * i) / 40
      const v = Math.sin((x / W) * TAU * 0.9 + ph) * 0.6 + Math.sin((x / W) * TAU * 1.7 + ph * 1.3) * 0.4
      if (i) c.lineTo(x, top + v * A)
      else c.moveTo(x, top + v * A)
    }
    strokeIt(c, 'rgba(255,255,255,0.55)', Math.max(1, 0.25 * d.S))
  })
  c.restore()
}

/**
 * 丝带波浪（下半屏一层层错开的浅蓝丝带，每层波峰亮、往下渐深，波峰一道白细边）：
 * y0 第一层波峰（像素），gap 层距（单位），amp 起伏（单位），cols 由浅到深；tilt：右边比左边高多少（单位）
 */
export function silk(o: O, d: D, y0: number, cols: string[], gap: number, amp: number, k = 1, tilt = 0, seed = 0): void {
  if (k <= 0) return
  // 铺满画面宽：分栏时按二维换算落位（每栏各画一遍也接得上）
  y0 = d.at(0, (y0 - d.oy) / d.S)[1]
  const c = o.c
  const W = o.w
  const tt = o.thumb ? 0 : o.t
  const N = 48
  const T = tilt * d.S
  c.save()
  c.globalAlpha *= clamp(k * 1.3, 0, 1)
  // 整体右高左低：竖向剪切（竖线不变，每层的明暗渐变跟着一起斜）
  c.transform(1, -T / Math.max(1, W), 0, 1, 0, T / 2)
  const bottom = o.h + Math.abs(T) + 2
  cols.forEach((col, j) => {
    const base = y0 + j * gap * d.S
    const A = amp * d.S * (1 - j * 0.06)
    const ph = seed + j * 1.35 + tt * 0.3 * (j % 2 ? -1 : 1)
    const yAt = (x: number): number => {
      const u = x / W
      return base + (Math.sin(u * TAU * 0.75 + ph) * 0.65 + Math.sin(u * TAU * 1.45 + ph * 1.6 + 1) * 0.35) * A
    }
    c.beginPath()
    c.moveTo(0, bottom)
    for (let i = 0; i <= N; i += 1) c.lineTo((W * i) / N, yAt((W * i) / N))
    c.lineTo(W, bottom)
    c.closePath()
    // 波峰发亮 → 本色 → 往下略深（下一层的亮波峰压上来，一层层分得开）
    const lg2 = c.createLinearGradient(0, base - A, 0, base + A + gap * 1.1 * d.S)
    lg2.addColorStop(0, mixHex(col, '#FFFFFF', 0.72))
    lg2.addColorStop(0.55, col)
    lg2.addColorStop(1, mixHex(col, '#6F86CF', 0.22))
    c.fillStyle = lg2
    c.fill()
    c.beginPath()
    for (let i = 0; i <= N; i += 1) {
      const x = (W * i) / N
      if (i) c.lineTo(x, yAt(x))
      else c.moveTo(x, yAt(x))
    }
    strokeIt(c, 'rgba(255,255,255,0.8)', Math.max(1, 0.32 * d.S))
  })
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// 图标（线稿；solid = 主体实心、细节挖空）
// ═══════════════════════════════════════════════════════════════════

export type TIco =
  | 'doc' | 'chartUp' | 'bars' | 'users' | 'user' | 'puzzle' | 'folder' | 'gear' | 'target' | 'megaphone' | 'calendar'
  | 'clock' | 'brief' | 'layers' | 'cube' | 'gem' | 'pen' | 'check' | 'list' | 'shield' | 'chat' | 'eye' | 'rocket'
  | 'flag' | 'star' | 'heart' | 'play' | 'image' | 'palette' | 'compass' | 'warn' | 'refresh' | 'trophy' | 'book'
  | 'plant' | 'bulb' | 'mic' | 'camera' | 'lamp' | 'wall' | 'flow' | 'mind' | 'phone' | 'bolt' | 'wave' | 'smile'
  | 'plus' | 'key' | 'mail' | 'cup' | 'laptop' | 'alarm' | 'clip' | 'pie' | 'search' | 'grid' | 'hand' | 'medal'
  | 'leaf' | 'drop' | 'sparkle' | 'sun' | 'bottle' | 'bag' | 'chair' | 'share' | 'gift' | 'send' | 'thumb' | 'userPlus'
  | 'home' | 'ppt' | 'speech' | 'globe' | 'cart' | 'bell'

/** 中文名 → 图标（文案里写图标名用） */
const ICO_ALIAS: Record<string, TIco> = {
  文档: 'doc', 文件: 'doc', 报告: 'doc', 笔记: 'doc', 协作: 'doc', 案例分析: 'doc',
  增长: 'chartUp', 趋势: 'chartUp', 数据: 'chartUp', 市场: 'chartUp', 复盘: 'chartUp', 看板: 'chartUp',
  柱状图: 'bars', 统计: 'bars', 图表: 'bars', 报表: 'bars',
  用户: 'users', 团队: 'users', 受众: 'users', 调研: 'users',
  人: 'user', 个人: 'user', 头像: 'user', 选题: 'user',
  拼图: 'puzzle', 方案: 'puzzle', 解决: 'puzzle', 进阶: 'puzzle',
  文件夹: 'folder', 成功: 'folder', 案例: 'folder',
  工具: 'gear', 设置: 'gear', 齿轮: 'gear', 学习: 'gear',
  目标: 'target', 定位: 'target', 精准: 'target', 靶心: 'target',
  喇叭: 'megaphone', 号召: 'megaphone', 发布: 'megaphone', 推广: 'megaphone',
  日历: 'calendar', 计划: 'calendar', 日程: 'calendar', 坚持: 'calendar',
  时钟: 'clock', 时间: 'clock', 规划: 'clock', 转化: 'clock',
  公文包: 'brief', 效率: 'brief', 工具箱: 'brief', 内容: 'brief',
  图层: 'layers', 资源: 'layers', 创新: 'layers',
  立方体: 'cube', 成长: 'cube', 模型: 'cube',
  钻石: 'gem', 材质: 'gem', 价值: 'gem',
  笔: 'pen', 铅笔: 'pen', 设计: 'pen', 草图: 'pen',
  勾: 'check', 完成: 'check', 实战: 'check',
  清单: 'list', 任务: 'list', 列表: 'list', 分解: 'list',
  盾牌: 'shield', 信任: 'shield', 安全: 'shield', 执行力: 'shield',
  对话: 'chat', 互动: 'chat', 沟通: 'chat', 评论: 'chat',
  眼睛: 'eye', 视觉: 'eye',
  火箭: 'rocket', 提升: 'rocket', 突破: 'rocket', 行动: 'rocket', 启动: 'rocket',
  旗: 'flag', 旗帜: 'flag',
  星: 'star', 亮点: 'star',
  心: 'heart', 真诚: 'heart', 情绪: 'heart',
  视频: 'play', 播放: 'play',
  图片: 'image', 素材: 'image', 照片: 'image',
  调色: 'palette', 配色: 'palette', 色彩: 'palette',
  指南针: 'compass', 方向: 'compass', 策略: 'compass', 指南: 'compass',
  警告: 'warn', 避坑: 'warn', 痛点: 'warn', 风险: 'warn',
  迭代: 'refresh', 优化: 'refresh', 刷新: 'refresh', 循环: 'refresh',
  奖杯: 'trophy', 成果: 'trophy', 成就: 'trophy',
  书: 'book', 书籍: 'book', 知识: 'book', 阅读: 'book',
  植物: 'plant', 绿植: 'plant', 环境: 'plant',
  灯泡: 'bulb', 灵感: 'bulb', 想法: 'bulb', 创意: 'bulb',
  话筒: 'mic', 麦克风: 'mic', 收音: 'mic',
  相机: 'camera', 拍摄: 'camera', 设备: 'camera',
  灯光: 'lamp', 台灯: 'lamp', 道具: 'lamp',
  背景: 'wall', 背景墙: 'wall',
  流程: 'flow', 流程图: 'flow',
  思维导图: 'mind', 脑图: 'mind',
  手机: 'phone', 截图: 'phone', 产品: 'phone',
  闪电: 'bolt', 高效: 'bolt', 速度: 'bolt',
  节奏: 'wave', 声音: 'wave', 音频: 'wave',
  笑脸: 'smile', 开心: 'smile',
  加: 'plus', 加号: 'plus',
  钥匙: 'key',
  信封: 'mail', 观点: 'mail', 邮件: 'mail',
  咖啡: 'cup', 杯子: 'cup',
  电脑: 'laptop', 笔记本: 'laptop',
  闹钟: 'alarm', 自律: 'alarm',
  剪贴板: 'clip', 行动清单: 'clip',
  饼图: 'pie', 分析: 'pie',
  搜索: 'search', 放大镜: 'search',
  宫格: 'grid', 结构: 'grid', 布局: 'grid',
  手: 'hand', 手势: 'hand',
  奖章: 'medal', 专业: 'medal', 干货: 'medal',
  叶子: 'leaf', 叶: 'leaf', 天然: 'leaf', 舒缓: 'leaf', 净化: 'leaf', 萃取: 'leaf',
  水滴: 'drop', 保湿: 'drop', 补水: 'drop', 水润: 'drop', 玻尿酸: 'drop',
  闪光: 'sparkle', 星光: 'sparkle', 抗氧: 'sparkle',
  太阳: 'sun', 阳光: 'sun', 光线: 'sun', 焕亮: 'sun',
  瓶子: 'bottle', 精华: 'bottle', 滋养: 'bottle',
  购物袋: 'bag', 精选: 'bag', 成分: 'bag',
  椅子: 'chair', 座椅: 'chair',
  分享: 'share', 输出: 'share',
  礼物: 'gift', 领取: 'gift',
  发送: 'send', 纸飞机: 'send',
  赞: 'thumb', 点赞: 'heart',
  关注: 'userPlus', 加关注: 'userPlus',
  家: 'home', 房子: 'home',
  PPT: 'ppt', 幻灯片: 'ppt', 模板: 'ppt',
  留言: 'speech', 气泡: 'speech', 说话: 'speech',
  地球: 'globe', 全球: 'globe', 性价比: 'globe', 国际: 'globe',
  购物车: 'cart', 购买: 'cart', 下单: 'cart', 口碑: 'cart',
  铃铛: 'bell', 提醒: 'bell', 通知: 'bell', 订阅: 'bell',
  修护: 'shield', 屏障: 'shield', 紧致: 'target'
}
const ICO_KEYS = new Set<string>(Object.values(ICO_ALIAS))

/** 图标名（中文名或英文键）→ 图标，不认得用 fb */
export function icoOf(name: string, fb: TIco): TIco {
  const s = name.trim()
  return ICO_ALIAS[s] ?? (ICO_KEYS.has(s) ? (s as TIco) : fb)
}

/** 一列图标名（「/」分隔）→ 图标；没写的按 fb 补 */
export function icosOf(list: string, fb: TIco[]): TIco[] {
  const names = items(list)
  return fb.map((f, i) => icoOf(names[i] ?? '', f))
}

type IP = { c: CanvasRenderingContext2D; R: number; col: string; hole: string; lw: number; solid: boolean }

const pl = (c: CanvasRenderingContext2D, pts: Array<[number, number]>, close = true): void => {
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  if (close) c.closePath()
}
/** 主体：实心款填，线稿款描 */
const body = (p: IP): void => {
  if (p.solid) fillIt(p.c, p.col)
  else strokeIt(p.c, p.col, p.lw)
}
/** 细节线：实心款用挖空色，线稿款用原色 */
const det = (p: IP, lw = p.lw): void => strokeIt(p.c, p.solid ? p.hole : p.col, lw)
/** 一直描边的线 */
const ln = (p: IP, lw = p.lw): void => strokeIt(p.c, p.col, lw)
/** 一直实心 */
const fl = (p: IP): void => fillIt(p.c, p.col)

function icoDraw(p: IP, kind: TIco): void {
  const { c, R } = p
  const r = (v: number): number => v * R
  c.beginPath()
  switch (kind) {
    case 'doc':
      pl(c, [[r(-0.62), r(-0.9)], [r(0.22), r(-0.9)], [r(0.62), r(-0.5)], [r(0.62), r(0.9)], [r(-0.62), r(0.9)]])
      body(p)
      c.beginPath()
      pl(c, [[r(0.2), r(-0.9)], [r(0.2), r(-0.48)], [r(0.62), r(-0.48)]], false)
      det(p)
      c.beginPath()
      for (const y of [-0.12, 0.2, 0.52]) {
        c.moveTo(r(-0.34), r(y))
        c.lineTo(r(y > 0.4 ? 0.12 : 0.34), r(y))
      }
      det(p)
      break
    case 'chartUp':
      ;[[-0.72, 0.38], [-0.24, 0.12], [0.24, -0.16]].forEach(([x, top]) => {
        c.beginPath()
        rrSub(c, r(x), r(top), r(0.36), r(0.86 - top), r(0.06))
        fl(p)
      })
      c.beginPath()
      pl(c, [[r(-0.85), r(-0.08)], [r(-0.35), r(-0.48)], [r(0.02), r(-0.28)], [r(0.62), r(-0.78)]], false)
      ln(p)
      c.beginPath()
      pl(c, [[r(0.86), r(-0.98)], [r(0.38), r(-0.88)], [r(0.76), r(-0.5)]])
      fl(p)
      break
    case 'bars':
      rrSub(c, r(-0.85), r(-0.85), r(1.7), r(1.7), r(0.2))
      ln(p)
        ;[[-0.48, 0.1], [-0.08, -0.32], [0.32, -0.08]].forEach(([x, top]) => {
          c.beginPath()
          c.rect(r(x), r(top), r(0.22), r(0.5 - top))
          fl(p)
        })
      break
    case 'users':
      c.arc(r(0.38), r(-0.42), r(0.26), 0, TAU)
      body(p)
      c.beginPath()
      c.moveTo(r(0.02), r(0.1))
      c.quadraticCurveTo(r(0.38), r(-0.12), r(0.92), r(0.12))
      c.lineTo(r(0.95), r(0.62))
      c.lineTo(r(0.3), r(0.62))
      body(p)
      c.beginPath()
      c.arc(r(-0.22), r(-0.32), r(0.32), 0, TAU)
      body(p)
      c.beginPath()
      c.moveTo(r(-0.9), r(0.86))
      c.quadraticCurveTo(r(-0.9), r(0.1), r(-0.22), r(0.12))
      c.quadraticCurveTo(r(0.46), r(0.1), r(0.46), r(0.86))
      c.closePath()
      body(p)
      break
    case 'user':
      c.arc(0, r(-0.4), r(0.36), 0, TAU)
      body(p)
      c.beginPath()
      c.moveTo(r(-0.78), r(0.9))
      c.quadraticCurveTo(r(-0.78), r(0.08), 0, r(0.08))
      c.quadraticCurveTo(r(0.78), r(0.08), r(0.78), r(0.9))
      c.closePath()
      body(p)
      break
    case 'puzzle':
      c.moveTo(r(-0.7), r(-0.5))
      c.lineTo(r(-0.18), r(-0.5))
      c.arc(0, r(-0.62), r(0.2), Math.PI * 0.8, Math.PI * 0.2)
      c.lineTo(r(0.62), r(-0.5))
      c.lineTo(r(0.62), r(-0.12))
      c.arc(r(0.76), r(0.06), r(0.2), Math.PI * 1.3, Math.PI * 0.7)
      c.lineTo(r(0.62), r(0.78))
      c.lineTo(r(-0.7), r(0.78))
      c.closePath()
      body(p)
      break
    case 'folder':
      pl(c, [[r(-0.88), r(-0.62)], [r(-0.3), r(-0.62)], [r(-0.14), r(-0.42)], [r(0.88), r(-0.42)], [r(0.88), r(0.72)], [r(-0.88), r(0.72)]])
      body(p)
      c.beginPath()
      c.moveTo(r(-0.88), r(-0.18))
      c.lineTo(r(0.88), r(-0.18))
      det(p)
      break
    case 'gear':
      if (p.solid) {
        gear(c, 0, 0, r(0.95), r(0.74), 8, 0.2, r(0.3))
        c.fillStyle = p.col
        c.fill('evenodd')
      } else {
        gear(c, 0, 0, r(0.95), r(0.74), 8, 0.2)
        ln(p)
        c.beginPath()
        c.arc(0, 0, r(0.3), 0, TAU)
        ln(p)
      }
      break
    case 'target':
      c.arc(0, 0, r(0.86), 0, TAU)
      ln(p)
      c.beginPath()
      c.arc(0, 0, r(0.52), 0, TAU)
      ln(p)
      c.beginPath()
      c.arc(0, 0, r(0.18), 0, TAU)
      fl(p)
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(r(0.85), r(-0.85))
      ln(p)
      c.beginPath()
      pl(c, [[r(0.62), r(-0.98)], [r(0.62), r(-0.62)], [r(0.98), r(-0.62)]], false)
      ln(p)
      break
    case 'megaphone':
      pl(c, [[r(-0.82), r(-0.28)], [r(-0.18), r(-0.28)], [r(0.6), r(-0.78)], [r(0.6), r(0.78)], [r(-0.18), r(0.28)], [r(-0.82), r(0.28)]])
      body(p)
      c.beginPath()
      pl(c, [[r(-0.62), r(0.28)], [r(-0.46), r(0.82)], [r(-0.2), r(0.82)], [r(-0.3), r(0.28)]], false)
      ln(p)
      c.beginPath()
      c.moveTo(r(0.82), r(-0.3))
      c.quadraticCurveTo(r(1), 0, r(0.82), r(0.3))
      ln(p)
      break
    case 'calendar':
      rrSub(c, r(-0.86), r(-0.68), r(1.72), r(1.56), r(0.18))
      body(p)
      c.beginPath()
      c.moveTo(r(-0.86), r(-0.24))
      c.lineTo(r(0.86), r(-0.24))
      det(p)
      c.beginPath()
      c.moveTo(r(-0.42), r(-0.92))
      c.lineTo(r(-0.42), r(-0.5))
      c.moveTo(r(0.42), r(-0.92))
      c.lineTo(r(0.42), r(-0.5))
      ln(p)
      for (let j = 0; j < 2; j += 1) {
        for (let i = 0; i < 3; i += 1) {
          c.beginPath()
          c.arc(r(-0.45 + i * 0.45), r(0.15 + j * 0.38), r(0.09), 0, TAU)
          fillIt(c, p.solid ? p.hole : p.col)
        }
      }
      break
    case 'clock':
      c.arc(0, 0, r(0.88), 0, TAU)
      body(p)
      c.beginPath()
      c.moveTo(0, r(-0.55))
      c.lineTo(0, 0)
      c.lineTo(r(0.4), r(0.24))
      det(p)
      break
    case 'brief':
      rrSub(c, r(-0.88), r(-0.48), r(1.76), r(1.28), r(0.16))
      body(p)
      c.beginPath()
      rrSub(c, r(-0.32), r(-0.8), r(0.64), r(0.32), r(0.1))
      ln(p)
      c.beginPath()
      c.moveTo(r(-0.88), r(0.04))
      c.lineTo(r(0.88), r(0.04))
      det(p)
      c.beginPath()
      c.rect(r(-0.12), r(-0.06), r(0.24), r(0.22))
      fillIt(c, p.solid ? p.hole : p.col)
      break
    case 'layers':
      pl(c, [[0, r(-0.82)], [r(0.9), r(-0.4)], [0, r(0.02)], [r(-0.9), r(-0.4)]])
      body(p)
      for (const y of [0.24, 0.52]) {
        c.beginPath()
        pl(c, [[r(-0.9), r(y - 0.32)], [0, r(y + 0.1)], [r(0.9), r(y - 0.32)]], false)
        ln(p)
      }
      break
    case 'cube':
      pl(c, [[0, r(-0.92)], [r(0.82), r(-0.48)], [r(0.82), r(0.46)], [0, r(0.92)], [r(-0.82), r(0.46)], [r(-0.82), r(-0.48)]])
      body(p)
      c.beginPath()
      pl(c, [[r(-0.82), r(-0.48)], [0, r(-0.02)], [r(0.82), r(-0.48)]], false)
      c.moveTo(0, r(-0.02))
      c.lineTo(0, r(0.92))
      det(p)
      break
    case 'gem':
      pl(c, [[r(-0.88), r(-0.28)], [r(-0.46), r(-0.76)], [r(0.46), r(-0.76)], [r(0.88), r(-0.28)], [0, r(0.86)]])
      body(p)
      c.beginPath()
      c.moveTo(r(-0.88), r(-0.28))
      c.lineTo(r(0.88), r(-0.28))
      pl(c, [[r(-0.46), r(-0.76)], [r(-0.22), r(-0.28)], [0, r(0.86)], [r(0.22), r(-0.28)], [r(0.46), r(-0.76)]], false)
      det(p, p.lw * 0.7)
      break
    case 'pen':
      c.save()
      c.rotate(Math.PI / 4)
      rrSub(c, r(-0.22), r(-0.95), r(0.44), r(1.25), r(0.08))
      body(p)
      c.beginPath()
      pl(c, [[r(-0.22), r(0.3)], [0, r(0.82)], [r(0.22), r(0.3)]])
      body(p)
      c.beginPath()
      c.moveTo(r(-0.22), r(-0.62))
      c.lineTo(r(0.22), r(-0.62))
      det(p)
      c.restore()
      break
    case 'check':
      c.arc(0, 0, r(0.88), 0, TAU)
      body(p)
      c.beginPath()
      pl(c, [[r(-0.42), r(0.02)], [r(-0.1), r(0.34)], [r(0.46), r(-0.3)]], false)
      det(p, p.lw * 1.15)
      break
    case 'list':
      for (const y of [-0.55, 0, 0.55]) {
        c.beginPath()
        c.arc(r(-0.68), r(y), r(0.13), 0, TAU)
        fl(p)
        c.beginPath()
        c.moveTo(r(-0.32), r(y))
        c.lineTo(r(0.86), r(y))
        ln(p)
      }
      break
    case 'shield':
      c.moveTo(0, r(-0.92))
      c.lineTo(r(0.78), r(-0.6))
      c.quadraticCurveTo(r(0.8), r(0.5), 0, r(0.94))
      c.quadraticCurveTo(r(-0.8), r(0.5), r(-0.78), r(-0.6))
      c.closePath()
      body(p)
      c.beginPath()
      pl(c, [[r(-0.32), r(0)], [r(-0.06), r(0.28)], [r(0.38), r(-0.24)]], false)
      det(p)
      break
    case 'chat':
      rrSub(c, r(-0.9), r(-0.72), r(1.8), r(1.24), r(0.36))
      c.moveTo(r(-0.42), r(0.5))
      c.lineTo(r(-0.56), r(0.92))
      c.lineTo(r(0.02), r(0.5))
      body(p)
      for (const x of [-0.42, 0, 0.42]) {
        c.beginPath()
        c.arc(r(x), r(-0.1), r(0.1), 0, TAU)
        fillIt(c, p.solid ? p.hole : p.col)
      }
      break
    case 'eye':
      c.moveTo(r(-0.95), 0)
      c.quadraticCurveTo(0, r(-0.85), r(0.95), 0)
      c.quadraticCurveTo(0, r(0.85), r(-0.95), 0)
      c.closePath()
      body(p)
      c.beginPath()
      c.arc(0, 0, r(0.3), 0, TAU)
      fillIt(c, p.solid ? p.hole : p.col)
      break
    case 'rocket':
      c.moveTo(0, r(-0.95))
      c.quadraticCurveTo(r(0.5), r(-0.5), r(0.34), r(0.42))
      c.lineTo(r(-0.34), r(0.42))
      c.quadraticCurveTo(r(-0.5), r(-0.5), 0, r(-0.95))
      body(p)
      c.beginPath()
      pl(c, [[r(-0.34), r(0.05)], [r(-0.7), r(0.52)], [r(-0.3), r(0.42)]])
      pl(c, [[r(0.34), r(0.05)], [r(0.7), r(0.52)], [r(0.3), r(0.42)]])
      fl(p)
      c.beginPath()
      c.arc(0, r(-0.3), r(0.16), 0, TAU)
      fillIt(c, p.solid ? p.hole : p.col)
      c.beginPath()
      c.moveTo(r(-0.14), r(0.6))
      c.lineTo(0, r(0.95))
      c.lineTo(r(0.14), r(0.6))
      ln(p)
      break
    case 'flag':
      c.moveTo(r(-0.62), r(0.95))
      c.lineTo(r(-0.62), r(-0.9))
      ln(p)
      c.beginPath()
      c.moveTo(r(-0.62), r(-0.86))
      c.quadraticCurveTo(r(0.05), r(-1.05), r(0.78), r(-0.62))
      c.lineTo(r(0.78), r(0.06))
      c.quadraticCurveTo(r(0.05), r(-0.3), r(-0.62), r(-0.14))
      c.closePath()
      body(p)
      break
    case 'star':
      star(c, 0, r(0.06), r(0.95), r(0.42), 5)
      body(p)
      break
    case 'heart':
      heart(c, 0, r(0.08), r(1.02))
      body(p)
      break
    case 'play':
      rrSub(c, r(-0.9), r(-0.7), r(1.8), r(1.4), r(0.24))
      body(p)
      c.beginPath()
      pl(c, [[r(-0.24), r(-0.36)], [r(0.38), 0], [r(-0.24), r(0.36)]])
      fillIt(c, p.solid ? p.hole : p.col)
      break
    case 'image':
      rrSub(c, r(-0.9), r(-0.72), r(1.8), r(1.44), r(0.18))
      body(p)
      c.beginPath()
      pl(c, [[r(-0.7), r(0.52)], [r(-0.22), r(-0.06)], [r(0.08), r(0.26)], [r(0.32), r(0.02)], [r(0.72), r(0.52)]], false)
      det(p)
      c.beginPath()
      c.arc(r(0.38), r(-0.34), r(0.14), 0, TAU)
      fillIt(c, p.solid ? p.hole : p.col)
      break
    case 'palette':
      c.moveTo(r(0.1), r(0.9))
      c.bezierCurveTo(r(-0.75), r(0.9), r(-1.05), r(-0.05), r(-0.55), r(-0.62))
      c.bezierCurveTo(r(-0.1), r(-1.1), r(0.95), r(-0.85), r(0.92), r(-0.05))
      c.bezierCurveTo(r(0.9), r(0.4), r(0.35), r(0.22), r(0.28), r(0.5))
      c.quadraticCurveTo(r(0.25), r(0.9), r(0.1), r(0.9))
      body(p)
      for (const [x, y] of [[-0.48, -0.06], [-0.24, -0.5], [0.24, -0.52]]) {
        c.beginPath()
        c.arc(r(x), r(y), r(0.13), 0, TAU)
        fillIt(c, p.solid ? p.hole : p.col)
      }
      break
    case 'compass':
      c.arc(0, 0, r(0.9), 0, TAU)
      body(p)
      c.beginPath()
      pl(c, [[r(0.42), r(-0.42)], [r(0.12), r(0.12)], [r(-0.42), r(0.42)], [r(-0.12), r(-0.12)]])
      fillIt(c, p.solid ? p.hole : p.col)
      break
    case 'warn':
      pl(c, [[0, r(-0.9)], [r(0.95), r(0.78)], [r(-0.95), r(0.78)]])
      c.lineJoin = 'round'
      body(p)
      c.beginPath()
      c.moveTo(0, r(-0.32))
      c.lineTo(0, r(0.22))
      det(p, p.lw * 1.1)
      c.beginPath()
      c.arc(0, r(0.5), r(0.08), 0, TAU)
      fillIt(c, p.solid ? p.hole : p.col)
      break
    case 'refresh':
      c.arc(0, 0, r(0.72), -Math.PI * 0.95, -Math.PI * 0.15)
      ln(p)
      c.beginPath()
      c.arc(0, 0, r(0.72), Math.PI * 0.05, Math.PI * 0.85)
      ln(p)
      c.beginPath()
      pl(c, [[r(0.62), r(-0.74)], [r(0.7), r(-0.3)], [r(0.28), r(-0.36)]])
      pl(c, [[r(-0.62), r(0.74)], [r(-0.7), r(0.3)], [r(-0.28), r(0.36)]])
      fl(p)
      break
    case 'trophy':
      c.moveTo(r(-0.55), r(-0.8))
      c.lineTo(r(0.55), r(-0.8))
      c.lineTo(r(0.5), r(-0.1))
      c.quadraticCurveTo(r(0.4), r(0.32), 0, r(0.34))
      c.quadraticCurveTo(r(-0.4), r(0.32), r(-0.5), r(-0.1))
      c.closePath()
      body(p)
      c.beginPath()
      c.moveTo(r(-0.55), r(-0.62))
      c.quadraticCurveTo(r(-0.95), r(-0.6), r(-0.82), r(-0.22))
      c.quadraticCurveTo(r(-0.72), r(0.02), r(-0.46), r(0.02))
      c.moveTo(r(0.55), r(-0.62))
      c.quadraticCurveTo(r(0.95), r(-0.6), r(0.82), r(-0.22))
      c.quadraticCurveTo(r(0.72), r(0.02), r(0.46), r(0.02))
      ln(p)
      c.beginPath()
      c.moveTo(0, r(0.34))
      c.lineTo(0, r(0.66))
      c.moveTo(r(-0.4), r(0.86))
      c.lineTo(r(0.4), r(0.86))
      ln(p)
      break
    case 'book':
      c.moveTo(0, r(-0.6))
      c.quadraticCurveTo(r(-0.45), r(-0.88), r(-0.92), r(-0.68))
      c.lineTo(r(-0.92), r(0.68))
      c.quadraticCurveTo(r(-0.45), r(0.5), 0, r(0.8))
      c.quadraticCurveTo(r(0.45), r(0.5), r(0.92), r(0.68))
      c.lineTo(r(0.92), r(-0.68))
      c.quadraticCurveTo(r(0.45), r(-0.88), 0, r(-0.6))
      c.closePath()
      body(p)
      c.beginPath()
      c.moveTo(0, r(-0.6))
      c.lineTo(0, r(0.78))
      det(p)
      break
    case 'plant':
      pl(c, [[r(-0.44), r(0.3)], [r(0.44), r(0.3)], [r(0.32), r(0.92)], [r(-0.32), r(0.92)]])
      body(p)
      c.beginPath()
      c.moveTo(0, r(0.3))
      c.quadraticCurveTo(r(-0.1), r(-0.3), r(-0.62), r(-0.62))
      c.quadraticCurveTo(r(-0.3), r(-0.02), 0, r(0.3))
      c.moveTo(0, r(0.3))
      c.quadraticCurveTo(r(0.12), r(-0.42), r(0.58), r(-0.85))
      c.quadraticCurveTo(r(0.42), r(-0.08), 0, r(0.3))
      fl(p)
      break
    case 'bulb':
      c.arc(0, r(-0.22), r(0.56), Math.PI * 0.8, Math.PI * 0.2)
      c.lineTo(r(0.22), r(0.5))
      c.lineTo(r(-0.22), r(0.5))
      c.closePath()
      body(p)
      c.beginPath()
      c.moveTo(r(-0.2), r(0.68))
      c.lineTo(r(0.2), r(0.68))
      c.moveTo(r(-0.12), r(0.86))
      c.lineTo(r(0.12), r(0.86))
      ln(p)
      break
    case 'mic':
      rrSub(c, r(-0.3), r(-0.92), r(0.6), r(1.1), r(0.3))
      body(p)
      c.beginPath()
      c.moveTo(r(-0.58), r(-0.1))
      c.quadraticCurveTo(r(-0.58), r(0.5), 0, r(0.5))
      c.quadraticCurveTo(r(0.58), r(0.5), r(0.58), r(-0.1))
      c.moveTo(0, r(0.5))
      c.lineTo(0, r(0.9))
      c.moveTo(r(-0.32), r(0.9))
      c.lineTo(r(0.32), r(0.9))
      ln(p)
      break
    case 'camera':
      rrSub(c, r(-0.92), r(-0.5), r(1.84), r(1.28), r(0.2))
      c.moveTo(r(-0.36), r(-0.5))
      c.lineTo(r(-0.22), r(-0.74))
      c.lineTo(r(0.22), r(-0.74))
      c.lineTo(r(0.36), r(-0.5))
      body(p)
      c.beginPath()
      c.arc(0, r(0.12), r(0.34), 0, TAU)
      det(p)
      break
    case 'lamp':
      pl(c, [[r(-0.2), r(-0.92)], [r(0.62), r(-0.42)], [r(0.2), r(0.02)]])
      body(p)
      c.beginPath()
      c.moveTo(r(0.04), r(-0.36))
      c.lineTo(r(-0.48), r(0.2))
      c.lineTo(r(-0.12), r(0.78))
      c.moveTo(r(-0.62), r(0.86))
      c.lineTo(r(0.42), r(0.86))
      ln(p)
      break
    case 'wall':
      rrSub(c, r(-0.82), r(-0.6), r(1.64), r(1.38), r(0.14))
      body(p)
      c.beginPath()
      c.moveTo(r(-0.4), r(-0.6))
      c.lineTo(0, r(-0.95))
      c.lineTo(r(0.4), r(-0.6))
      ln(p)
      c.beginPath()
      c.arc(0, r(-0.12), r(0.2), 0, TAU)
      c.moveTo(r(-0.38), r(0.56))
      c.quadraticCurveTo(0, r(0.02), r(0.38), r(0.56))
      det(p)
      break
    case 'flow':
      c.rect(r(-0.95), r(-0.85), r(0.62), r(0.46))
      c.rect(r(0.33), r(-0.85), r(0.62), r(0.46))
      c.rect(r(-0.31), r(0.39), r(0.62), r(0.46))
      ln(p)
      c.beginPath()
      c.moveTo(r(-0.33), r(-0.62))
      c.lineTo(r(0.33), r(-0.62))
      c.moveTo(r(-0.64), r(-0.39))
      c.lineTo(r(-0.64), r(0.1))
      c.lineTo(0, r(0.1))
      c.lineTo(0, r(0.39))
      ln(p, p.lw * 0.8)
      break
    case 'mind':
      c.arc(r(-0.18), 0, r(0.32), 0, TAU)
      body(p)
      for (const [x, y] of [[0.68, -0.64], [0.78, 0.04], [0.62, 0.66], [-0.78, -0.62]]) {
        c.beginPath()
        c.moveTo(r(-0.18), 0)
        c.lineTo(r(x), r(y))
        ln(p, p.lw * 0.8)
        c.beginPath()
        c.arc(r(x), r(y), r(0.16), 0, TAU)
        fl(p)
      }
      break
    case 'phone':
      rrSub(c, r(-0.5), r(-0.95), r(1), r(1.9), r(0.18))
      body(p)
      c.beginPath()
      c.moveTo(r(-0.14), r(0.72))
      c.lineTo(r(0.14), r(0.72))
      det(p)
      break
    case 'bolt':
      pl(c, [[r(0.18), r(-0.95)], [r(-0.6), r(0.12)], [r(-0.05), r(0.12)], [r(-0.2), r(0.95)], [r(0.62), r(-0.18)], [r(0.06), r(-0.18)]])
      c.lineJoin = 'round'
      body(p)
      break
    case 'wave':
      ;[0.3, 0.62, 0.95, 0.62, 0.3].forEach((h, i) => {
        c.beginPath()
        c.moveTo(r(-0.72 + i * 0.36), r(-h * 0.85))
        c.lineTo(r(-0.72 + i * 0.36), r(h * 0.85))
        ln(p, p.lw * 1.15)
      })
      break
    case 'smile':
      c.arc(0, 0, r(0.88), 0, TAU)
      body(p)
      c.beginPath()
      c.arc(r(-0.3), r(-0.22), r(0.09), 0, TAU)
      c.arc(r(0.3), r(-0.22), r(0.09), 0, TAU)
      fillIt(c, p.solid ? p.hole : p.col)
      c.beginPath()
      c.arc(0, r(0.05), r(0.44), Math.PI * 0.18, Math.PI * 0.82)
      det(p)
      break
    case 'plus':
      c.moveTo(r(-0.62), 0)
      c.lineTo(r(0.62), 0)
      c.moveTo(0, r(-0.62))
      c.lineTo(0, r(0.62))
      ln(p, p.lw * 1.4)
      break
    case 'key':
      c.arc(r(-0.4), r(-0.3), r(0.4), 0, TAU)
      body(p)
      c.beginPath()
      c.moveTo(r(-0.12), r(-0.02))
      c.lineTo(r(0.78), r(0.88))
      c.moveTo(r(0.42), r(0.52))
      c.lineTo(r(0.62), r(0.32))
      c.moveTo(r(0.6), r(0.7))
      c.lineTo(r(0.8), r(0.5))
      ln(p)
      break
    case 'mail':
      rrSub(c, r(-0.9), r(-0.62), r(1.8), r(1.24), r(0.16))
      body(p)
      c.beginPath()
      pl(c, [[r(-0.82), r(-0.52)], [0, r(0.08)], [r(0.82), r(-0.52)]], false)
      det(p)
      break
    case 'cup':
      c.moveTo(r(-0.7), r(-0.42))
      c.lineTo(r(0.46), r(-0.42))
      c.lineTo(r(0.38), r(0.62))
      c.quadraticCurveTo(r(-0.12), r(0.82), r(-0.62), r(0.62))
      c.closePath()
      body(p)
      c.beginPath()
      c.arc(r(0.58), r(0.02), r(0.24), -Math.PI * 0.5, Math.PI * 0.5)
      ln(p)
      c.beginPath()
      c.moveTo(r(-0.3), r(-0.62))
      c.quadraticCurveTo(r(-0.18), r(-0.8), r(-0.3), r(-0.95))
      c.moveTo(r(0.06), r(-0.62))
      c.quadraticCurveTo(r(0.18), r(-0.8), r(0.06), r(-0.95))
      ln(p, p.lw * 0.8)
      break
    case 'laptop':
      rrSub(c, r(-0.72), r(-0.7), r(1.44), r(1), r(0.1))
      body(p)
      c.beginPath()
      c.moveTo(r(-0.98), r(0.48))
      c.lineTo(r(0.98), r(0.48))
      c.lineTo(r(0.86), r(0.66))
      c.lineTo(r(-0.86), r(0.66))
      c.closePath()
      fl(p)
      break
    case 'alarm':
      c.arc(0, r(0.08), r(0.74), 0, TAU)
      body(p)
      c.beginPath()
      c.moveTo(0, r(-0.32))
      c.lineTo(0, r(0.08))
      c.lineTo(r(0.3), r(0.26))
      det(p)
      c.beginPath()
      c.arc(r(-0.66), r(-0.66), r(0.24), Math.PI * 0.85, Math.PI * 1.9)
      c.moveTo(r(0.9), r(-0.66))
      c.arc(r(0.66), r(-0.66), r(0.24), Math.PI * 1.1, Math.PI * 0.15)
      ln(p)
      break
    case 'clip':
      rrSub(c, r(-0.7), r(-0.78), r(1.4), r(1.7), r(0.14))
      body(p)
      c.beginPath()
      rrSub(c, r(-0.3), r(-0.95), r(0.6), r(0.32), r(0.1))
      fl(p)
      c.beginPath()
      for (const y of [-0.22, 0.14, 0.5]) {
        c.moveTo(r(-0.4), r(y))
        c.lineTo(r(-0.24), r(y + 0.12))
        c.lineTo(r(-0.04), r(y - 0.1))
        c.moveTo(r(0.1), r(y))
        c.lineTo(r(0.44), r(y))
      }
      det(p, p.lw * 0.8)
      break
    case 'pie':
      c.moveTo(0, 0)
      c.arc(0, 0, r(0.86), -Math.PI / 2, Math.PI * 1.15)
      c.closePath()
      body(p)
      c.beginPath()
      c.moveTo(r(0.12), r(-0.12))
      c.arc(r(0.12), r(-0.12), r(0.78), -Math.PI / 2, -Math.PI * 0.85, true)
      c.closePath()
      fl(p)
      break
    case 'search':
      c.arc(r(-0.14), r(-0.14), r(0.6), 0, TAU)
      ln(p)
      c.beginPath()
      c.moveTo(r(0.3), r(0.3))
      c.lineTo(r(0.86), r(0.86))
      ln(p, p.lw * 1.3)
      break
    case 'grid':
      for (const [x, y] of [[-0.88, -0.88], [0.1, -0.88], [-0.88, 0.1], [0.1, 0.1]]) {
        c.beginPath()
        rrSub(c, r(x), r(y), r(0.78), r(0.78), r(0.14))
        body(p)
      }
      break
    case 'hand':
      c.moveTo(r(-0.5), r(0.92))
      c.lineTo(r(-0.6), r(0.1))
      c.quadraticCurveTo(r(-0.72), r(-0.2), r(-0.5), r(-0.22))
      c.lineTo(r(-0.36), r(0.02))
      c.lineTo(r(-0.36), r(-0.78))
      c.quadraticCurveTo(r(-0.22), r(-0.98), r(-0.08), r(-0.78))
      c.lineTo(r(-0.08), r(-0.2))
      c.lineTo(r(0.5), r(-0.1))
      c.quadraticCurveTo(r(0.66), r(-0.06), r(0.62), r(0.18))
      c.lineTo(r(0.5), r(0.92))
      c.closePath()
      body(p)
      break
    case 'medal':
      pl(c, [[r(-0.5), r(-0.95)], [r(-0.12), r(-0.95)], [r(0.08), r(-0.38)], [r(-0.22), r(-0.3)]])
      pl(c, [[r(0.5), r(-0.95)], [r(0.12), r(-0.95)], [r(-0.08), r(-0.38)], [r(0.22), r(-0.3)]])
      fl(p)
      c.beginPath()
      c.arc(0, r(0.3), r(0.6), 0, TAU)
      body(p)
      c.beginPath()
      star(c, 0, r(0.32), r(0.32), r(0.14), 5)
      fillIt(c, p.solid ? p.hole : p.col)
      break
    case 'leaf':
      c.moveTo(r(-0.78), r(0.8))
      c.bezierCurveTo(r(-0.92), r(-0.32), r(-0.18), r(-0.9), r(0.88), r(-0.88))
      c.bezierCurveTo(r(0.9), r(0.18), r(0.32), r(0.92), r(-0.78), r(0.8))
      c.closePath()
      body(p)
      c.beginPath()
      c.moveTo(r(-0.78), r(0.8))
      c.quadraticCurveTo(r(0.02), r(0.06), r(0.58), r(-0.58))
      det(p)
      break
    case 'drop':
      c.moveTo(0, r(-0.95))
      c.quadraticCurveTo(r(0.66), r(-0.24), r(0.66), r(0.28))
      c.arc(0, r(0.28), r(0.66), 0, Math.PI)
      c.quadraticCurveTo(r(-0.66), r(-0.24), 0, r(-0.95))
      c.closePath()
      body(p)
      c.beginPath()
      c.arc(0, r(0.28), r(0.4), Math.PI * 0.58, Math.PI * 0.95)
      det(p, p.lw * 0.85)
      break
    case 'sparkle': {
      // 一大一小两颗四角星（实心）
      const sp = (x: number, y: number, s: number): void => {
        c.moveTo(r(x), r(y - s))
        c.quadraticCurveTo(r(x + s * 0.16), r(y - s * 0.16), r(x + s), r(y))
        c.quadraticCurveTo(r(x + s * 0.16), r(y + s * 0.16), r(x), r(y + s))
        c.quadraticCurveTo(r(x - s * 0.16), r(y + s * 0.16), r(x - s), r(y))
        c.quadraticCurveTo(r(x - s * 0.16), r(y - s * 0.16), r(x), r(y - s))
        c.closePath()
      }
      sp(-0.18, 0.14, 0.8)
      sp(0.62, -0.58, 0.36)
      fl(p)
      break
    }
    case 'sun':
      c.arc(0, 0, r(0.4), 0, TAU)
      body(p)
      c.beginPath()
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * TAU
        c.moveTo(Math.cos(a) * r(0.6), Math.sin(a) * r(0.6))
        c.lineTo(Math.cos(a) * r(0.92), Math.sin(a) * r(0.92))
      }
      ln(p)
      break
    case 'bottle':
      rrSub(c, r(-0.44), r(-0.22), r(0.88), r(1.14), r(0.14))
      body(p)
      c.beginPath()
      c.rect(r(-0.22), r(-0.46), r(0.44), r(0.24))
      fl(p)
      c.beginPath()
      rrSub(c, r(-0.14), r(-0.95), r(0.28), r(0.5), r(0.12))
      fl(p)
      c.beginPath()
      c.moveTo(r(-0.24), r(0.32))
      c.lineTo(r(0.24), r(0.32))
      det(p)
      break
    case 'bag':
      pl(c, [[r(-0.72), r(-0.32)], [r(0.72), r(-0.32)], [r(0.82), r(0.9)], [r(-0.82), r(0.9)]])
      c.lineJoin = 'round'
      body(p)
      c.beginPath()
      c.arc(0, r(-0.32), r(0.34), Math.PI, 0)
      ln(p)
      break
    case 'chair':
      rrSub(c, r(-0.42), r(-0.95), r(0.84), r(0.84), r(0.18))
      body(p)
      c.beginPath()
      rrSub(c, r(-0.64), r(0.02), r(1.28), r(0.24), r(0.1))
      body(p)
      c.beginPath()
      c.moveTo(0, r(0.26))
      c.lineTo(0, r(0.62))
      c.moveTo(r(-0.55), r(0.9))
      c.lineTo(0, r(0.62))
      c.lineTo(r(0.55), r(0.9))
      ln(p)
      break
    case 'share': {
      const pts: Array<[number, number]> = [[0.55, -0.62], [-0.55, 0], [0.55, 0.62]]
      const rr0 = 0.26
      // 连线只画在圆和圆之间（线稿款不从圆里穿过去）
      for (const [a, b] of [[0, 1], [1, 2]] as Array<[number, number]>) {
        const [x0, y0] = pts[a]
        const [x1, y1] = pts[b]
        const L = Math.hypot(x1 - x0, y1 - y0)
        const ux = (x1 - x0) / L
        const uy = (y1 - y0) / L
        c.moveTo(r(x0 + ux * rr0), r(y0 + uy * rr0))
        c.lineTo(r(x1 - ux * rr0), r(y1 - uy * rr0))
      }
      ln(p)
      for (const [x, y] of pts) {
        c.beginPath()
        c.arc(r(x), r(y), r(rr0), 0, TAU)
        body(p)
      }
      break
    }
    case 'gift':
      c.rect(r(-0.76), r(-0.18), r(1.52), r(1.08))
      body(p)
      c.beginPath()
      c.rect(r(-0.9), r(-0.46), r(1.8), r(0.28))
      body(p)
      c.beginPath()
      c.moveTo(0, r(-0.46))
      c.lineTo(0, r(0.9))
      det(p, p.lw * 1.2)
      c.beginPath()
      c.moveTo(0, r(-0.46))
      c.bezierCurveTo(r(-0.2), r(-0.98), r(-0.74), r(-0.82), r(-0.42), r(-0.46))
      c.moveTo(0, r(-0.46))
      c.bezierCurveTo(r(0.2), r(-0.98), r(0.74), r(-0.82), r(0.42), r(-0.46))
      ln(p)
      break
    case 'send':
      pl(c, [[r(-0.92), r(-0.08)], [r(0.92), r(-0.86)], [r(0.32), r(0.9)], [r(0.02), r(0.2)]])
      c.lineJoin = 'round'
      body(p)
      c.beginPath()
      c.moveTo(r(0.02), r(0.2))
      c.lineTo(r(0.92), r(-0.86))
      det(p, p.lw * 0.8)
      break
    case 'thumb':
      c.rect(r(-0.92), r(-0.08), r(0.36), r(0.98))
      body(p)
      c.beginPath()
      c.moveTo(r(-0.46), r(-0.08))
      c.lineTo(r(-0.08), r(-0.82))
      c.quadraticCurveTo(r(0.16), r(-0.98), r(0.2), r(-0.7))
      c.lineTo(r(0.1), r(-0.22))
      c.lineTo(r(0.66), r(-0.22))
      c.quadraticCurveTo(r(0.92), r(-0.2), r(0.86), r(0.08))
      c.lineTo(r(0.74), r(0.74))
      c.quadraticCurveTo(r(0.68), r(0.9), r(0.5), r(0.9))
      c.lineTo(r(-0.46), r(0.9))
      c.closePath()
      body(p)
      break
    case 'userPlus':
      c.arc(r(-0.2), r(-0.38), r(0.34), 0, TAU)
      body(p)
      c.beginPath()
      c.moveTo(r(-0.92), r(0.9))
      c.quadraticCurveTo(r(-0.92), r(0.08), r(-0.2), r(0.08))
      c.quadraticCurveTo(r(0.52), r(0.08), r(0.52), r(0.9))
      c.closePath()
      body(p)
      c.beginPath()
      c.moveTo(r(0.6), r(-0.3))
      c.lineTo(r(0.98), r(-0.3))
      c.moveTo(r(0.79), r(-0.5))
      c.lineTo(r(0.79), r(-0.1))
      ln(p, p.lw * 1.2)
      break
    case 'home':
      pl(c, [[0, r(-0.9)], [r(0.92), r(-0.06)], [r(0.66), r(-0.06)], [r(0.66), r(0.86)], [r(-0.66), r(0.86)], [r(-0.66), r(-0.06)], [r(-0.92), r(-0.06)]])
      c.lineJoin = 'round'
      body(p)
      c.beginPath()
      c.rect(r(-0.2), r(0.3), r(0.4), r(0.56))
      fillIt(c, p.solid ? p.hole : p.col)
      break
    case 'ppt':
      rrSub(c, r(-0.92), r(-0.78), r(1.84), r(1.24), r(0.1))
      body(p)
      c.beginPath()
      pl(c, [[r(-0.6), r(0.16)], [r(-0.22), r(-0.2)], [r(0.08), r(0.02)], [r(0.56), r(-0.46)]], false)
      det(p)
      c.beginPath()
      c.moveTo(0, r(0.46))
      c.lineTo(0, r(0.78))
      c.moveTo(r(-0.4), r(0.86))
      c.lineTo(r(0.4), r(0.86))
      ln(p)
      break
    case 'speech':
      // 圆的对话气泡（左下一个小尾巴）：一条路径画完，线稿款尾巴和圆连成一笔
      c.ellipse(0, r(-0.1), r(0.92), r(0.74), 0, rad(135), rad(465))
      c.lineTo(r(-0.72), r(0.94))
      c.closePath()
      body(p)
      break
    case 'globe':
      c.arc(0, 0, r(0.9), 0, TAU)
      body(p)
      c.beginPath()
      c.ellipse(0, 0, r(0.38), r(0.9), 0, 0, TAU)
      c.moveTo(r(-0.9), 0)
      c.lineTo(r(0.9), 0)
      c.moveTo(r(-0.76), r(-0.46))
      c.lineTo(r(0.76), r(-0.46))
      c.moveTo(r(-0.76), r(0.46))
      c.lineTo(r(0.76), r(0.46))
      det(p)
      break
    case 'cart':
      pl(c, [[r(-0.62), r(-0.44)], [r(0.94), r(-0.44)], [r(0.74), r(0.3)], [r(-0.44), r(0.3)]])
      c.lineJoin = 'round'
      body(p)
      c.beginPath()
      pl(c, [[r(-0.98), r(-0.74)], [r(-0.72), r(-0.74)], [r(-0.44), r(0.3)], [r(-0.54), r(0.52)], [r(0.8), r(0.52)]], false)
      ln(p)
      for (const x of [-0.34, 0.58]) {
        c.beginPath()
        c.arc(r(x), r(0.78), r(0.15), 0, TAU)
        fl(p)
      }
      break
    case 'bell':
      c.moveTo(r(-0.74), r(0.5))
      c.quadraticCurveTo(r(-0.58), r(0.3), r(-0.58), r(-0.06))
      c.quadraticCurveTo(r(-0.58), r(-0.72), 0, r(-0.74))
      c.quadraticCurveTo(r(0.58), r(-0.72), r(0.58), r(-0.06))
      c.quadraticCurveTo(r(0.58), r(0.3), r(0.74), r(0.5))
      c.closePath()
      c.lineJoin = 'round'
      body(p)
      c.beginPath()
      c.arc(0, r(0.7), r(0.17), 0, TAU)
      fl(p)
      c.beginPath()
      c.arc(0, r(-0.84), r(0.1), 0, TAU)
      fl(p)
      break
  }
}

/** 图标：r 单位半径；solid = 主体实心（细节用 hole 色挖出来） */
export function tico(g: G, kind: TIco, x: number, y: number, r: number, col: string, o: { solid?: boolean; hole?: string; lw?: number } = {}): void {
  const c = g.c
  const R = r * g.u
  if (R <= 0.2) return
  c.save()
  c.translate(x, y)
  c.lineCap = 'round'
  c.lineJoin = 'round'
  icoDraw({ c, R, col, hole: o.hole ?? '#FFFFFF', lw: Math.max(1, (o.lw ?? 0.14) * R), solid: Boolean(o.solid) }, kind)
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// 立体小图标（深色款「3D 风格素材图标」、浅色款喇叭）
// ═══════════════════════════════════════════════════════════════════

export type Ico3 = 'cube' | 'pencil' | 'gem' | 'knot' | 'stack' | 'megaphone'

/** 玻璃质感的浅蓝立体图标：r 单位半径（大致外接圆） */
export function ico3d(g: G, kind: Ico3, x: number, y: number, r: number, tint = '#8FB4F2'): void {
  const c = g.c
  const R = r * g.u
  const L = (a: number): string => mixHex(tint, '#FFFFFF', a)
  const D2 = (a: number): string => mixHex(tint, '#1C3F86', a)
  c.save()
  c.translate(x, y)
  c.lineJoin = 'round'
  const face = (pts: Array<[number, number]>, col: string | CanvasGradient): void => {
    c.beginPath()
    pl(c, pts.map(([px, py]) => [px * R, py * R] as [number, number]))
    c.fillStyle = col
    c.fill()
  }
  c.shadowColor = 'rgba(0,0,0,0.28)'
  c.shadowBlur = R * 0.35
  c.shadowOffsetY = R * 0.15
  if (kind === 'cube') {
    face([[0, -0.95], [0.86, -0.48], [0.86, 0.5], [0, 0.98], [-0.86, 0.5], [-0.86, -0.48]], D2(0.2))
    noShadow(c)
    face([[0, -0.95], [0.86, -0.48], [0, 0], [-0.86, -0.48]], L(0.55))
    face([[-0.86, -0.48], [0, 0], [0, 0.98], [-0.86, 0.5]], L(0.12))
    face([[0.86, -0.48], [0, 0], [0, 0.98], [0.86, 0.5]], D2(0.15))
  } else if (kind === 'gem') {
    face([[-0.95, -0.25], [-0.5, -0.78], [0.5, -0.78], [0.95, -0.25], [0, 0.95]], D2(0.1))
    noShadow(c)
    face([[-0.5, -0.78], [0.5, -0.78], [0.25, -0.25], [-0.25, -0.25]], L(0.65))
    face([[-0.95, -0.25], [-0.5, -0.78], [-0.25, -0.25]], L(0.35))
    face([[0.95, -0.25], [0.5, -0.78], [0.25, -0.25]], L(0.2))
    face([[-0.95, -0.25], [-0.25, -0.25], [0, 0.95]], L(0.25))
    face([[-0.25, -0.25], [0.25, -0.25], [0, 0.95]], L(0.5))
    face([[0.25, -0.25], [0.95, -0.25], [0, 0.95]], D2(0.05))
  } else if (kind === 'pencil') {
    // 白杆铅笔斜放：笔尖朝左下、橡皮头朝右上（同参考）
    c.rotate(Math.PI * 0.25)
    face([[-0.21, -0.78], [0.21, -0.78], [0.21, 0.42], [-0.21, 0.42]], '#F7F9FD')
    noShadow(c)
    face([[0.03, -0.78], [0.21, -0.78], [0.21, 0.42], [0.03, 0.42]], L(0.62))
    face([[-0.21, 0.42], [0.21, 0.42], [0, 0.96]], '#F1D9B5')
    face([[0, 0.42], [0.21, 0.42], [0, 0.96]], '#E2C49B')
    face([[-0.075, 0.8], [0.075, 0.8], [0, 0.97]], '#3B4A63')
    face([[-0.21, -0.86], [0.21, -0.86], [0.21, -0.74], [-0.21, -0.74]], D2(0.25))
    c.beginPath()
    rrSub(c, -0.21 * R, -1.02 * R, 0.42 * R, 0.2 * R, 0.09 * R)
    c.fillStyle = L(0.35)
    c.fill()
    face([[-0.15, -0.7], [-0.09, -0.7], [-0.09, 0.36], [-0.15, 0.36]], 'rgba(255,255,255,0.9)')
  } else if (kind === 'stack') {
    for (let i = 2; i >= 0; i -= 1) {
      const dy = (i - 1) * 0.42
      face([[0, -0.52 + dy], [0.92, -0.12 + dy], [0, 0.28 + dy], [-0.92, -0.12 + dy]], L(0.62 - i * 0.12))
      if (i === 2) noShadow(c)
      face([[-0.92, -0.12 + dy], [0, 0.28 + dy], [0, 0.42 + dy], [-0.92, 0.02 + dy]], D2(0.1))
      face([[0.92, -0.12 + dy], [0, 0.28 + dy], [0, 0.42 + dy], [0.92, 0.02 + dy]], D2(0.3))
    }
  } else if (kind === 'knot') {
    // 两道粗弧上下咬合成的 S 形扭结（玻璃管，上半「C」、下半反「C」）
    const tube = (cx: number, cy: number, a0: number, a1: number, shade: number): void => {
      const lg2 = c.createLinearGradient(-R, -R, R, R)
      lg2.addColorStop(0, L(0.78))
      lg2.addColorStop(1, D2(shade))
      c.beginPath()
      c.ellipse(cx * R, cy * R, R * 0.6, R * 0.4, -0.18, a0, a1)
      c.strokeStyle = lg2
      c.lineWidth = R * 0.32
      c.lineCap = 'round'
      c.stroke()
      noShadow(c)
      c.beginPath()
      c.ellipse(cx * R, cy * R, R * 0.6, R * 0.4, -0.18, a0 + (a1 - a0) * 0.3, a0 + (a1 - a0) * 0.62)
      c.strokeStyle = 'rgba(255,255,255,0.6)'
      c.lineWidth = R * 0.07
      c.stroke()
    }
    tube(-0.12, 0.33, Math.PI * 1.2, Math.PI * 2.75, 0.4)
    tube(0.12, -0.33, Math.PI * 0.2, Math.PI * 1.75, 0.15)
  } else {
    // 喇叭（白喇叭口 + 蓝边 + 蓝后座 + 蓝手柄，口朝右上）
    c.rotate(-0.3)
    face([[-0.44, 0.2], [-0.2, 0.2], [-0.1, 0.9], [-0.36, 0.95]], '#2457C2')
    const back = c.createLinearGradient(0, -0.3 * R, 0, 0.3 * R)
    back.addColorStop(0, '#5B90F2')
    back.addColorStop(1, '#2457C2')
    c.beginPath()
    rrSub(c, -0.98 * R, -0.28 * R, 0.5 * R, 0.56 * R, 0.14 * R)
    c.fillStyle = back
    c.fill()
    noShadow(c)
    const cone = c.createLinearGradient(0, -0.75 * R, 0, 0.75 * R)
    cone.addColorStop(0, '#FFFFFF')
    cone.addColorStop(1, '#D3DFF4')
    face([[-0.56, -0.3], [0.4, -0.76], [0.4, 0.76], [-0.56, 0.3]], cone)
    face([[-0.5, -0.27], [0.36, -0.68], [0.36, -0.6], [-0.5, -0.2]], 'rgba(255,255,255,0.95)')
    c.beginPath()
    c.ellipse(0.42 * R, 0, R * 0.2, R * 0.78, 0, 0, TAU)
    c.fillStyle = '#2F6BE0'
    c.fill()
    c.beginPath()
    c.ellipse(0.46 * R, 0, R * 0.12, R * 0.6, 0, 0, TAU)
    c.fillStyle = '#1D4AAE'
    c.fill()
    c.beginPath()
    c.ellipse(0.47 * R, 0, R * 0.05, R * 0.17, 0, 0, TAU)
    c.fillStyle = '#7FA6F4'
    c.fill()
  }
  c.restore()
}

/** 两个 #RRGGBB 混色 */
function mixHex(a: string, b: string, t: number): string {
  const p = (s: string, i: number): number => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16)
  const ok = /^#[0-9a-fA-F]{6}$/
  if (!ok.test(a) || !ok.test(b)) return a
  const v = [0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * clamp(t, 0, 1)))
  return `#${v.map((n) => n.toString(16).padStart(2, '0')).join('')}`
}

// ═══════════════════════════════════════════════════════════════════
// 形状小件
// ═══════════════════════════════════════════════════════════════════

/** 正六边形（尖朝上），中心 x, y，r 像素（外接圆半径），带圆角 */
export function hexPath(c: CanvasRenderingContext2D, x: number, y: number, r: number, round = 0.12): void {
  const pts: Pt[] = Array.from({ length: 6 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 3 + Math.PI / 6
    return [x + Math.cos(a) * r, y + Math.sin(a) * r] as Pt
  })
  const rr = r * round
  const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const s = mid(pts[5], pts[0])
  c.moveTo(s[0], s[1])
  for (let i = 0; i < 6; i += 1) {
    const p = pts[i]
    const q = pts[(i + 1) % 6]
    c.arcTo(p[0], p[1], q[0], q[1], rr)
  }
  c.closePath()
}

/** 平行四边形（斜标签）：左上 x, y，w / h 像素，skew 像素（上边比下边往右挪多少），r 圆角像素 */
export function slantPath(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, skew: number, r = 0): void {
  const pts: Pt[] = [
    [x + skew, y],
    [x + w + skew, y],
    [x + w, y + h],
    [x, y + h]
  ]
  if (r <= 0.5) {
    pl(c, pts)
    return
  }
  const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const s = mid(pts[3], pts[0])
  c.moveTo(s[0], s[1])
  for (let i = 0; i < 4; i += 1) {
    const p = pts[i]
    const q = pts[(i + 1) % 4]
    c.arcTo(p[0], p[1], q[0], q[1], r)
  }
  c.closePath()
}

/** VS 圆章（深底白字白边） */
export function vsBadge(g: G, x: number, y: number, r: number, bg: string, ink = '#FFFFFF', k = 1, text = 'VS'): void {
  popAt(g, k, x, y, () => {
    const c = g.c
    c.save()
    c.shadowColor = 'rgba(0,0,0,0.35)'
    c.shadowBlur = r * 0.4 * g.u
    c.beginPath()
    c.arc(x, y, r * g.u, 0, TAU)
    fillIt(c, bg)
    noShadow(c)
    strokeIt(c, ink, Math.max(1, r * 0.09 * g.u))
    c.restore()
    line(g, text, x, y + r * 0.04 * g.u, { size: r * 0.86, family: FONT.en, weight: 900, color: ink, align: 'center', maxW: r * 1.7 * g.u })
  })
}

/** 一格素材下面 / 里面的说明字（跟着格子走）：y 像素 */
export function capText(g: G, text: string, x: number, y: number, t: TS, k = 1, lh = 1.28): void {
  block(g, text, x, y, { ...t, align: t.align ?? 'center' }, lh, k)
}

/** 卡片 + 挖掉若干格（卡片压在人物上，素材格要从卡片里露出来）：x, y 左上，w / h 像素，r 单位 */
export function holed(o: O, g: G, x: number, y: number, w: number, h: number, r: number, look: Look, holes: number[], fill = ''): void {
  const c = o.c
  c.save()
  // 逐格「整屏减这一格」clip 取交集 = 挖掉所有格子
  for (const i of holes) {
    if (!o.cells[i]) continue
    c.beginPath()
    c.rect(-2, -2, o.w + 4, o.h + 4)
    cellSub(o, i)
    c.clip('evenodd')
  }
  card(g, x, y, w, h, r, look, fill)
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// 第二批（P26–P30）用到的小件
// ═══════════════════════════════════════════════════════════════════

/** 气泡尾巴的位置：底边左 / 右、顶边左 / 右，none 不要尾巴 */
export type Tail = 'bl' | 'br' | 'tl' | 'tr' | 'none'

/**
 * 对话气泡（圆角矩形 + 一个小三角尾巴）：x, y 左上，w / h 像素，r 圆角（单位）。
 * at：尾巴在边上的位置（0..1，默认左尾 0.22 / 右尾 0.78）；tw / th 尾巴宽 / 高（单位），尖往外偏
 */
export function bubble(
  g: G,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  o: { edge?: string; edgeW?: number; tail?: Tail; at?: number; tw?: number; th?: number; shadow?: string } = {}
): void {
  const c = g.c
  const R = Math.max(0, Math.min(r * g.u, w / 2, h / 2))
  const tail = o.tail ?? 'none'
  const tw = (o.tw ?? 3.2) * g.u
  const th = (o.th ?? 3) * g.u
  const ax = x + w * (o.at ?? (tail.endsWith('l') ? 0.22 : 0.78))
  const lean = tail.endsWith('l') ? -1 : 1
  c.save()
  c.beginPath()
  c.moveTo(x + R, y)
  if (tail === 'tl' || tail === 'tr') {
    c.lineTo(ax - tw / 2, y)
    c.lineTo(ax + lean * tw * 0.4, y - th)
    c.lineTo(ax + tw / 2, y)
  }
  c.lineTo(x + w - R, y)
  c.arcTo(x + w, y, x + w, y + R, R)
  c.lineTo(x + w, y + h - R)
  c.arcTo(x + w, y + h, x + w - R, y + h, R)
  if (tail === 'bl' || tail === 'br') {
    c.lineTo(ax + tw / 2, y + h)
    c.lineTo(ax + lean * tw * 0.4, y + h + th)
    c.lineTo(ax - tw / 2, y + h)
  }
  c.lineTo(x + R, y + h)
  c.arcTo(x, y + h, x, y + h - R, R)
  c.lineTo(x, y + R)
  c.arcTo(x, y, x + R, y, R)
  c.closePath()
  if (o.shadow) {
    c.shadowColor = o.shadow
    c.shadowBlur = 2.4 * g.u
    c.shadowOffsetY = 0.6 * g.u
  }
  fillIt(c, fill)
  noShadow(c)
  if (o.edge) {
    c.lineJoin = 'round'
    strokeIt(c, o.edge, Math.max(1, (o.edgeW ?? 0.2) * g.u))
  }
  c.restore()
}

/** 进度环：底圈 track + 从 12 点顺时针 pct 的弧（k 画到哪），r / lw 单位 */
export function ringPct(g: G, x: number, y: number, r: number, pct: number, col: string, track: string, lw: number, k = 1): void {
  const c = g.c
  const R = r * g.u
  c.save()
  c.beginPath()
  c.arc(x, y, R, 0, TAU)
  strokeIt(c, track, Math.max(1, lw * g.u))
  const a = clamp(pct, 0, 1) * eo(clamp(k, 0, 1))
  if (a > 0.001) {
    c.beginPath()
    c.arc(x, y, R, -Math.PI / 2, -Math.PI / 2 + a * TAU)
    c.lineCap = 'round'
    strokeIt(c, col, Math.max(1, lw * g.u))
  }
  c.restore()
}

/** 手写感的下划线（两头尖、中间粗的一笔，略弯）：(x0, y0) → (x1, y1) 像素，w 最粗处（单位），bend 弯曲（单位，负 = 往上拱） */
export function swoosh(g: G, x0: number, y0: number, x1: number, y1: number, col: string, w: number, k = 1, bend = -1.2): void {
  if (k <= 0) return
  const c = g.c
  const t = eo(clamp(k, 0, 1))
  const xe = x0 + (x1 - x0) * t
  const ye = y0 + (y1 - y0) * t
  const mx = (x0 + xe) / 2
  const my = (y0 + ye) / 2 + bend * g.u
  const W = w * g.u
  c.save()
  c.beginPath()
  c.moveTo(x0, y0)
  c.quadraticCurveTo(mx, my - W / 2, xe, ye)
  c.quadraticCurveTo(mx, my + W / 2, x0, y0)
  c.closePath()
  fillIt(c, col)
  c.restore()
}

/**
 * 整个画面压一层底色（整屏口播上面的字看得清）：上沿透明度 top、下沿 bottom（0..1），乘「画面压暗」倍数（参数 shade）。
 * 画在装饰层最前面（盖住人物、压在其它装饰下面）
 */
export function veil(o: O, col: string, top: number, bottom = top): void {
  const k = pnum(o, 'shade', '画面压暗', 1, 0, 2, 0.05)
  if (k <= 0 || (top <= 0 && bottom <= 0)) return
  const c = o.c
  c.save()
  const lg = c.createLinearGradient(0, 0, 0, o.h)
  lg.addColorStop(0, rgba(col, clamp(top * k, 0, 1)))
  lg.addColorStop(1, rgba(col, clamp(bottom * k, 0, 1)))
  c.fillStyle = lg
  c.fillRect(0, 0, o.w, o.h)
  c.restore()
}

/** 「68%」这类数字：末尾的 % 缩小一号、和数字底边对齐；返回总宽（像素） */
export function pctText(g: G, s: string, x: number, y: number, t: TS, small = 0.6): number {
  const m = /^(.*?)([%％])$/.exec(s)
  if (!m) return line(g, s, x, y, t)
  const tb: TS = { ...t, size: t.size * small, maxW: undefined }
  const ta: TS = { ...t, maxW: undefined }
  const wa = textW(g, m[1], ta)
  const gap = 0.08 * t.size * g.u
  const wb = textW(g, m[2], tb)
  const tot = wa + gap + wb
  const x0 = t.align === 'left' ? x : t.align === 'right' ? x - tot : x - tot / 2
  line(g, m[1], x0, y, { ...ta, align: 'left' })
  line(g, m[2], x0 + wa + gap, y + 0.36 * (t.size - tb.size) * g.u, { ...tb, align: 'left' })
  return tot
}

/** 椭圆弧采样成折线（像素点）：圆心 x, y，半轴 rx / ry 像素，a0..a1 弧度 */
export function arcPts(x: number, y: number, rx: number, ry: number, a0: number, a1: number, n = 36): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n
    return [x + Math.cos(a) * rx, y + Math.sin(a) * ry] as Pt
  })
}

/** 圆角矩形的折线点（版面单位，给多边形格用：只有某几个角是大圆角的「拱门」形）：rs = [左上, 右上, 右下, 左下] 圆角（单位） */
export function roundRectPts(x: number, y: number, w: number, h: number, rs: [number, number, number, number], n = 8): Pt[] {
  const out: Pt[] = []
  const corner = (cx: number, cy: number, r: number, a0: number): void => {
    for (let i = 0; i <= n; i += 1) {
      const a = a0 + (Math.PI / 2) * (i / n)
      out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
    }
  }
  const [tl, tr, br, bl] = rs
  if (tl > 0.01) corner(x + tl, y + tl, tl, Math.PI)
  else out.push([x, y])
  if (tr > 0.01) corner(x + w - tr, y + tr, tr, -Math.PI / 2)
  else out.push([x + w, y])
  if (br > 0.01) corner(x + w - br, y + h - br, br, 0)
  else out.push([x + w, y + h])
  if (bl > 0.01) corner(x + bl, y + h - bl, bl, Math.PI / 2)
  else out.push([x, y + h])
  return out
}
