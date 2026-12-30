/**
 * 卡片式口播（fx-split-talk-card）的方案格式和版式几何。纯函数，不碰画布：
 * 预览引擎的画法（splitTalkCard.ts）、对话工具（talkCardTools.ts）、自检脚本用的是同一份几何。
 *
 * 画面 = 纹理底 + 一张圆角卡片；卡片里按「版式」分成几个互不重叠的格：
 * - 人像格（圆 / 椭圆 / 圆角矩形 / 拱门，按人脸取景；抠像时人从形状上沿探出头，仍在人像格里）
 * - 内容格 a（个别版式还有 b）：重点句 / 关键词 / 要点清单 / 素材 / 演示动画
 * - 字幕格：字幕由效果自己画在这里（时间线上的字幕片段在这一段被工具隐藏）
 *
 * 一条效果条盖住整段口播；方案（plan 参数）按时间记着一串「状态」，每个状态一个版式 + 一份内容。
 * 状态之间的切换就是「占位变化」：旧内容淡出 → 人像格 / 字幕格移动变形到新位置 → 新内容进场。
 * 内容只在人像停稳之后出现，过渡里也不和人像叠在一起。
 *
 * 版式坐标都是卡片内框的比例（x / w 按内框宽、y / h 按内框高），格与格之间留了间距；
 * 竖屏一套、横屏 / 方形一套，画幅变了自动换成对应朝向的版式（mapTemplate）。
 *
 * 两格版式（有内容格 b 的：三明治、头像标题栏、新闻播报、双格）：a 放主内容，b 放第二份内容（状态的 x：标题句 / 关键词 / 数据 / 第二张素材）。
 * 题材模板（talkCardTopics.ts）只改「优先轮哪些版式」，几何还是这一份。
 */
import { talkTopic, topicRing } from './talkCardTopics'
import { talkDecor } from './talkCardDecor'

export const TALK_CARD_ID = 'fx-split-talk-card'

/** host = 只有人像（大窗）+ 字幕；其余是内容格里放什么 */
export type TalkCardKind = 'host' | 'sentence' | 'keywords' | 'list' | 'media' | 'mg'
export const TALK_CARD_KINDS: readonly TalkCardKind[] = ['host', 'sentence', 'keywords', 'list', 'media', 'mg']

/**
 * 内置演示动画：步骤流程 / 数字滚动 / 柱状图 / 打勾清单 / 对比 / 金句，
 * 以及题材模板用的：时间线（时政 / 科普）/ 名词解释（科普 / 讲解）/ 新闻标题卡（时政）/ 色号色卡（美妆 / 穿搭配色）/
 * 单品价签（穿搭 / 好物 / 美食）/ 评分（测评）/ 百分比环（科普 / 财经）/ 公式（穿搭搭配公式 / 配方）
 */
export type TalkMgKind =
  | 'steps'
  | 'counter'
  | 'bars'
  | 'checklist'
  | 'compare'
  | 'quote'
  | 'timeline'
  | 'term'
  | 'headline'
  | 'swatch'
  | 'tags'
  | 'rating'
  | 'ring'
  | 'formula'
export const TALK_MG_KINDS: readonly TalkMgKind[] = [
  'steps',
  'counter',
  'bars',
  'checklist',
  'compare',
  'quote',
  'timeline',
  'term',
  'headline',
  'swatch',
  'tags',
  'rating',
  'ring',
  'formula'
]

/** 第二格（b）能放的内容（没有人像大窗） */
export type TalkPartKind = Exclude<TalkCardKind, 'host'>
export const TALK_PART_KINDS: readonly TalkPartKind[] = ['sentence', 'keywords', 'list', 'media', 'mg']

/** 多图素材格最多几张（第一张是 m，其余在 g 里） */
export const TALK_GALLERY_MAX = 4

export type FaceShape = 'circle' | 'oval' | 'round' | 'arch'
export const FACE_SHAPES: readonly FaceShape[] = ['circle', 'oval', 'round', 'arch']

/** 圆形在格子里靠哪边：c 居中；b / t 下 / 上；br / bl / tr / tl 角；l / r 左 / 右 */
export type FaceAlign = 'c' | 'b' | 't' | 'br' | 'bl' | 'tr' | 'tl' | 'l' | 'r'

/**
 * 一个状态（时间相对效果条起点，秒）：
 * - k 放什么、tp 版式 id、lb 小标题（'' = 不要；不写 = 按种类默认）
 * - tx 重点句（`**字**` 强调）/ 素材说明 / 演示动画的说明文字 / 金句
 * - w 关键词 / 清单条目 / 步骤 / 柱子的名字 / 对比的两边
 * - m 素材片段 id（k = media）、mx 接着放的片段（视频比这一段短时同一条视频轮回来的那几段）、fit 素材铺法（cover 铺满裁切 / contain 完整放下）
 * - mg 演示动画种类（k = mg）、n 数值（数字滚动「99元」；柱状图「30,60,90」）
 * - g 多图素材格的其余几张（每张一串片段 id：第一个是这张，后面是视频比这一段短时接着放的那几段；k = media）；
 *   有 g 时 w 是每张图下面的小标签
 * - x 第二格（b）的内容（两格版式用：标题句 / 关键词 / 演示动画 / 第二张素材），字段和主内容一样
 * - sh 人像形状（不写 = 版式默认）
 * - fb 这一段的人脸框（源画面 0–1：x, y, w, h，工具在这一段中间量的；人会动，每段按自己的取景）、
 *   fc fb 是对着哪条人像片段量的（这一刻画的不是这条就用片段上标的人脸框）
 */
export type TalkCardState = {
  t: number
  k: TalkCardKind
  tp: string
  lb?: string
  tx?: string
  w?: string[]
  m?: string
  mx?: string[]
  g?: string[][]
  fit?: 'cover' | 'contain'
  mg?: TalkMgKind
  n?: string
  x?: TalkCardPart
  sh?: FaceShape
  fb?: [number, number, number, number]
  fc?: string
}

/** 一份内容（主内容格 a 或第二格 b 里放的东西） */
export type TalkCardPart = {
  k: TalkPartKind
  lb?: string
  tx?: string
  w?: string[]
  m?: string
  mx?: string[]
  g?: string[][]
  fit?: 'cover' | 'contain'
  mg?: TalkMgKind
  n?: string
}

/** 一条字幕：[开始秒, 结束秒, 文字]（相对效果条起点） */
export type TalkCardCue = [number, number, string]

/**
 * 方案：
 * - s 状态（按 t 排好）、c 字幕
 * - h 人像片段 id（遮罩模式 = 口播片段；抠像模式 = 抠好的透明人像片段）
 * - hs 这一次隐藏的字幕片段 id（重做 / 删掉时恢复）
 * - cl 这一次放的片段 id（素材、抠像人像；重做时删掉）
 * - pm 人像方式：window 遮罩 / cutout 抠像
 */
export type TalkCardPlan = {
  v: 1
  s: TalkCardState[]
  c?: TalkCardCue[]
  h?: string[]
  hs?: string[]
  cl?: string[]
  pm?: 'window' | 'cutout'
}

// ── 编码 ─────────────────────────────────────────────────────────────

const r4 = (v: number): number => Math.round(v * 10000) / 10000
const r3 = (v: number): number => Math.round(v * 1000) / 1000
const fin = (v: unknown): number | null => {
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}
const MAX_TEXT = 240
const MAX_ITEMS = 8
const cleanText = (v: unknown): string | undefined => (typeof v === 'string' ? v.slice(0, MAX_TEXT) : undefined)
const cleanList = (v: unknown): string[] | undefined =>
  Array.isArray(v)
    ? v
      .filter((x): x is string => typeof x === 'string')
      .map((x) => x.slice(0, 60))
      .slice(0, MAX_ITEMS)
    : undefined
const idList = (v: unknown): string[] | undefined => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length > 0) : undefined)
/** 人脸框 [x, y, w, h]（源画面 0–1）：四个有限数、宽高为正、大致在画面里，不然不认 */
const faceBoxOf = (v: unknown): [number, number, number, number] | undefined => {
  if (!Array.isArray(v) || v.length !== 4) return undefined
  const n = v.map((x) => fin(x))
  if (n.some((x) => x === null)) return undefined
  const [x, y, w, h] = n as number[]
  if (w <= 0 || h <= 0 || w > 1.5 || h > 1.5 || x < -0.5 || y < -0.5 || x > 1.5 || y > 1.5) return undefined
  return [x, y, w, h]
}

/** 多图素材的其余几张：每张一串片段 id，最多 TALK_GALLERY_MAX - 1 张 */
const galleryOf = (v: unknown): string[][] | undefined => {
  if (!Array.isArray(v)) return undefined
  const out = v
    .map((g) => idList(g))
    .filter((g): g is string[] => Boolean(g?.length))
    .slice(0, TALK_GALLERY_MAX - 1)
  return out.length ? out : undefined
}

/** 一份内容的字段（主内容和第二格共用；编码时空的不写） */
function encodePart(p: Omit<TalkCardPart, 'k'>): Record<string, unknown> {
  return {
    ...(p.lb !== undefined ? { lb: p.lb } : {}),
    ...(p.tx ? { tx: p.tx } : {}),
    ...(p.w?.length ? { w: p.w } : {}),
    ...(p.m ? { m: p.m } : {}),
    ...(p.mx?.length ? { mx: p.mx } : {}),
    ...(p.g?.length ? { g: p.g } : {}),
    ...(p.fit ? { fit: p.fit } : {}),
    ...(p.mg ? { mg: p.mg } : {}),
    ...(p.n ? { n: p.n } : {})
  }
}

function decodeFields(o: Record<string, unknown>): Omit<TalkCardPart, 'k'> {
  const mg = TALK_MG_KINDS.find((x) => x === o.mg)
  const g = galleryOf(o.g)
  return {
    ...(typeof o.lb === 'string' ? { lb: o.lb.slice(0, 40) } : {}),
    ...(cleanText(o.tx) ? { tx: cleanText(o.tx) } : {}),
    ...(cleanList(o.w)?.length ? { w: cleanList(o.w) } : {}),
    ...(typeof o.m === 'string' && o.m ? { m: o.m } : {}),
    ...(idList(o.mx)?.length ? { mx: idList(o.mx) } : {}),
    ...(g ? { g } : {}),
    ...(o.fit === 'contain' || o.fit === 'cover' ? { fit: o.fit } : {}),
    ...(mg ? { mg } : {}),
    ...(typeof o.n === 'string' && o.n ? { n: o.n.slice(0, 120) } : {})
  }
}

function decodePart(v: unknown): TalkCardPart | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined
  const o = v as Record<string, unknown>
  const k = TALK_PART_KINDS.find((x) => x === o.k)
  return k ? { k, ...decodeFields(o) } : undefined
}

export function encodeTalkCardPlan(plan: TalkCardPlan): string {
  return JSON.stringify({
    v: 1,
    s: plan.s.map((s) => ({
      t: r4(s.t),
      k: s.k,
      tp: s.tp,
      ...encodePart(s),
      ...(s.x ? { x: { k: s.x.k, ...encodePart(s.x) } } : {}),
      ...(s.sh ? { sh: s.sh } : {}),
      ...(s.fb ? { fb: s.fb.map(r4) } : {}),
      ...(s.fc ? { fc: s.fc } : {})
    })),
    ...(plan.c?.length ? { c: plan.c.map(([a, b, t]) => [r3(a), r3(b), t]) } : {}),
    ...(plan.h?.length ? { h: plan.h } : {}),
    ...(plan.hs?.length ? { hs: plan.hs } : {}),
    ...(plan.cl?.length ? { cl: plan.cl } : {}),
    ...(plan.pm ? { pm: plan.pm } : {})
  })
}

let planRaw = ''
let planCache: TalkCardPlan | null = null

export function decodeTalkCardPlan(raw: unknown): TalkCardPlan | null {
  if (typeof raw !== 'string' || !raw.trim()) return null
  if (raw === planRaw) return planCache
  let out: TalkCardPlan | null = null
  try {
    const p = JSON.parse(raw) as Record<string, unknown>
    if (p && Array.isArray(p.s)) {
      const states: TalkCardState[] = []
      for (const item of p.s) {
        if (!item || typeof item !== 'object') continue
        const o = item as Record<string, unknown>
        const t = fin(o.t)
        const k = TALK_CARD_KINDS.find((x) => x === o.k)
        if (t === null || !k) continue
        const sh = FACE_SHAPES.find((x) => x === o.sh)
        const x = decodePart(o.x)
        states.push({
          t: Math.max(0, t),
          k,
          tp: typeof o.tp === 'string' ? o.tp : '',
          ...decodeFields(o),
          ...(x ? { x } : {}),
          ...(sh ? { sh } : {}),
          ...(faceBoxOf(o.fb) ? { fb: faceBoxOf(o.fb) } : {}),
          ...(typeof o.fc === 'string' && o.fc ? { fc: o.fc } : {})
        })
      }
      states.sort((a, b) => a.t - b.t)
      const cues: TalkCardCue[] = []
      if (Array.isArray(p.c)) {
        for (const c of p.c) {
          if (!Array.isArray(c)) continue
          const a = fin(c[0])
          const b = fin(c[1])
          if (a === null || b === null || b <= a || typeof c[2] !== 'string') continue
          cues.push([a, b, c[2].slice(0, 120)])
        }
        cues.sort((x, y) => x[0] - y[0])
      }
      out = {
        v: 1,
        s: states,
        ...(cues.length ? { c: cues } : {}),
        ...(idList(p.h)?.length ? { h: idList(p.h) } : {}),
        ...(idList(p.hs)?.length ? { hs: idList(p.hs) } : {}),
        ...(idList(p.cl)?.length ? { cl: idList(p.cl) } : {}),
        ...(p.pm === 'cutout' || p.pm === 'window' ? { pm: p.pm } : {})
      }
    }
  } catch {
    out = null
  }
  planRaw = raw
  planCache = out
  return out
}

// ── 卡片 ─────────────────────────────────────────────────────────────

export type Rect = { x: number; y: number; w: number; h: number }
export type Orient = 'portrait' | 'land'

export type CardFrame = {
  S: number
  /** 按 1080 短边折算的像素系数 */
  k: number
  card: Rect
  radius: number
  inner: Rect
  orient: Orient
}

/**
 * 卡片外框的样子：card = 四周等宽留边的一张卡片（默认）；
 * poster = 海报版（装饰风格「火花海报」）：上面留一条大字头带、下面留一条脚带给背景设计，卡片内边距小一点、圆角小一点。
 */
export type CardLook = 'card' | 'poster'

/** 画面四周留 5% 短边、卡片圆角 3.5%、卡片内边距 5.5%；内框宽高比 ≥ 0.9（横屏、方形）用横屏版式 */
export function cardFrame(W: number, H: number, look: CardLook = 'card'): CardFrame {
  const S = Math.max(1, Math.min(W, H))
  if (look === 'poster') {
    // 竖屏头带 15% 短边、脚带 10%；横屏 / 方形画面矮，头带 11%、脚带 7%
    const tall = H > W * 1.2
    const side = S * 0.045
    const top = S * (tall ? 0.15 : 0.11)
    const bottom = S * (tall ? 0.1 : 0.07)
    const card = { x: side, y: top, w: Math.max(1, W - 2 * side), h: Math.max(1, H - top - bottom) }
    const pad = S * 0.034
    const inner = { x: card.x + pad, y: card.y + pad, w: Math.max(1, card.w - 2 * pad), h: Math.max(1, card.h - 2 * pad) }
    return { S, k: S / 1080, card, radius: S * 0.018, inner, orient: inner.w / inner.h >= 0.9 ? 'land' : 'portrait' }
  }
  const m = S * 0.05
  const card = { x: m, y: m, w: Math.max(1, W - 2 * m), h: Math.max(1, H - 2 * m) }
  const pad = S * 0.055
  const inner = { x: card.x + pad, y: card.y + pad, w: Math.max(1, card.w - 2 * pad), h: Math.max(1, card.h - 2 * pad) }
  return { S, k: S / 1080, card, radius: S * 0.035, inner, orient: inner.w / inner.h >= 0.9 ? 'land' : 'portrait' }
}

// ── 版式 ─────────────────────────────────────────────────────────────

type Slot = { x: number; y: number; w: number; h: number }
/** body = 全身窗（穿搭）：按全身取景，头放在窗口上部，不按脸推近 */
type FaceSlot = Slot & { shape: FaceShape; align?: FaceAlign; body?: boolean }

export type TalkTemplate = {
  id: string
  name: string
  orient: Orient
  face: FaceSlot
  a?: Slot
  b?: Slot
  sub: Slot
  /** 主内容格能放什么 */
  fits: readonly TalkCardKind[]
  /** 第二格能放什么（有 b 的版式；不写 = 都能放） */
  bFits?: readonly TalkPartKind[]
  /** 第二格是标题栏（头像标题栏 / 新闻播报）：不画小标题，重点句当标题画（大一点、不画横格线） */
  bTitle?: boolean
  /** 人像在哪（选版式时错开，前后两个状态尽量不在同一处） */
  pos: 'top' | 'bottom' | 'corner' | 'cornerL' | 'badge' | 'mid' | 'side' | 'full' | 'left' | 'right'
}

/** 有第二格的版式（要第二份内容：标题 / 关键词 / 第二张素材 …） */
export function isTwoPart(tpl: TalkTemplate): boolean {
  return Boolean(tpl.b)
}

const SUB_P: Slot = { x: 0, y: 0.875, w: 1, h: 0.125 }
const SUB_L: Slot = { x: 0, y: 0.845, w: 1, h: 0.155 }

export const TALK_TEMPLATES: readonly TalkTemplate[] = [
  // ── 竖屏 ──
  { id: 'p-top-circle', name: '上圆头像', orient: 'portrait', face: { x: 0.1, y: 0, w: 0.8, h: 0.37, shape: 'circle' }, a: { x: 0, y: 0.4, w: 1, h: 0.445 }, sub: SUB_P, fits: ['sentence', 'keywords', 'list', 'mg'], pos: 'top' },
  { id: 'p-top-wide', name: '上方横窗', orient: 'portrait', face: { x: 0, y: 0, w: 1, h: 0.4, shape: 'round' }, a: { x: 0, y: 0.43, w: 1, h: 0.415 }, sub: SUB_P, fits: ['sentence', 'keywords', 'list', 'mg', 'media'], pos: 'top' },
  { id: 'p-bottom-circle', name: '下圆头像', orient: 'portrait', a: { x: 0, y: 0, w: 1, h: 0.445 }, face: { x: 0.1, y: 0.475, w: 0.8, h: 0.37, shape: 'circle' }, sub: SUB_P, fits: ['sentence', 'keywords', 'list', 'media', 'mg'], pos: 'bottom' },
  { id: 'p-bottom-wide', name: '下方横窗', orient: 'portrait', a: { x: 0, y: 0, w: 1, h: 0.42 }, face: { x: 0, y: 0.45, w: 1, h: 0.395, shape: 'round' }, sub: SUB_P, fits: ['sentence', 'keywords', 'list', 'media', 'mg'], pos: 'bottom' },
  {
    id: 'p-corner',
    name: '角落小圆',
    orient: 'portrait',
    a: { x: 0, y: 0, w: 1, h: 0.665 },
    face: { x: 0.55, y: 0.695, w: 0.45, h: 0.305, shape: 'circle', align: 'br' },
    sub: { x: 0, y: 0.71, w: 0.51, h: 0.29 },
    fits: ['media', 'mg', 'sentence', 'list'],
    pos: 'corner'
  },
  {
    id: 'p-sandwich',
    name: '三明治',
    orient: 'portrait',
    a: { x: 0, y: 0, w: 1, h: 0.235 },
    face: { x: 0, y: 0.265, w: 1, h: 0.33, shape: 'round' },
    b: { x: 0, y: 0.625, w: 1, h: 0.22 },
    sub: SUB_P,
    fits: ['sentence', 'keywords'],
    bFits: ['keywords', 'sentence', 'mg'],
    pos: 'mid'
  },
  { id: 'p-side', name: '侧边椭圆', orient: 'portrait', a: { x: 0, y: 0, w: 0.5, h: 0.845 }, face: { x: 0.54, y: 0.1, w: 0.46, h: 0.6, shape: 'oval' }, sub: SUB_P, fits: ['list', 'keywords', 'media', 'mg'], pos: 'side' },
  { id: 'p-host', name: '人像大窗', orient: 'portrait', face: { x: 0, y: 0, w: 1, h: 0.845, shape: 'round' }, sub: SUB_P, fits: ['host'], pos: 'full' },
  { id: 'p-host-arch', name: '拱门人像', orient: 'portrait', face: { x: 0.04, y: 0, w: 0.92, h: 0.845, shape: 'arch' }, sub: SUB_P, fits: ['host'], pos: 'full' },
  // 角落小圆的镜像：人像在左下，字幕在右下
  {
    id: 'p-corner-left',
    name: '左下小圆',
    orient: 'portrait',
    a: { x: 0, y: 0, w: 1, h: 0.665 },
    face: { x: 0, y: 0.695, w: 0.45, h: 0.305, shape: 'circle', align: 'bl' },
    sub: { x: 0.49, y: 0.71, w: 0.51, h: 0.29 },
    fits: ['media', 'mg', 'sentence', 'list', 'keywords'],
    pos: 'cornerL'
  },
  // 顶上一个小圆头像，下面一整块大格（时间线、多图、长清单）
  { id: 'p-top-mini', name: '顶部小圆', orient: 'portrait', face: { x: 0.3, y: 0, w: 0.4, h: 0.2, shape: 'circle' }, a: { x: 0, y: 0.23, w: 1, h: 0.615 }, sub: SUB_P, fits: ['media', 'mg', 'list', 'sentence', 'keywords'], pos: 'top' },
  // 全身竖窗（穿搭）：人整个站在左 / 右边的高窗里，另一边一竖格
  { id: 'p-tall-left', name: '左侧全身窗', orient: 'portrait', face: { x: 0, y: 0, w: 0.46, h: 0.845, shape: 'round', body: true }, a: { x: 0.49, y: 0, w: 0.51, h: 0.845 }, sub: SUB_P, fits: ['sentence', 'keywords', 'list', 'media', 'mg'], pos: 'left' },
  { id: 'p-tall-right', name: '右侧全身窗', orient: 'portrait', a: { x: 0, y: 0, w: 0.51, h: 0.845 }, face: { x: 0.54, y: 0, w: 0.46, h: 0.845, shape: 'round', body: true }, sub: SUB_P, fits: ['sentence', 'keywords', 'list', 'media', 'mg'], pos: 'right' },
  // ── 竖屏两格 ──
  // 头像标题栏：左上小圆头像 + 右边标题栏（b），下面一大格放主内容
  {
    id: 'p-badge',
    name: '头像标题栏',
    orient: 'portrait',
    face: { x: 0, y: 0, w: 0.3, h: 0.15, shape: 'circle', align: 'l' },
    b: { x: 0.33, y: 0, w: 0.67, h: 0.15 },
    a: { x: 0, y: 0.18, w: 1, h: 0.665 },
    sub: SUB_P,
    fits: ['sentence', 'keywords', 'list', 'media', 'mg'],
    bFits: ['sentence', 'keywords', 'mg'],
    bTitle: true,
    pos: 'badge'
  },
  // 新闻播报：上面现场画面 / 数据（a），下面左边主播窗、右边标题（b）
  {
    id: 'p-news',
    name: '新闻播报',
    orient: 'portrait',
    a: { x: 0, y: 0, w: 1, h: 0.45 },
    face: { x: 0, y: 0.48, w: 0.4, h: 0.365, shape: 'round' },
    b: { x: 0.43, y: 0.48, w: 0.57, h: 0.365 },
    sub: SUB_P,
    fits: ['media', 'mg', 'sentence', 'keywords'],
    bFits: ['sentence', 'keywords', 'mg', 'list'],
    bTitle: true,
    pos: 'bottom'
  },
  // 双格：上面左右两格（前后对比 / 两件单品 / 两份数据），下面人像横窗
  {
    id: 'p-duo',
    name: '双格对照',
    orient: 'portrait',
    a: { x: 0, y: 0, w: 0.485, h: 0.5 },
    b: { x: 0.515, y: 0, w: 0.485, h: 0.5 },
    face: { x: 0, y: 0.53, w: 1, h: 0.315, shape: 'round' },
    sub: SUB_P,
    fits: ['media', 'mg', 'sentence', 'keywords', 'list'],
    pos: 'bottom'
  },
  // ── 横屏 / 方形 ──
  { id: 'l-left', name: '左侧人像', orient: 'land', face: { x: 0, y: 0, w: 0.42, h: 0.8, shape: 'round' }, a: { x: 0.45, y: 0, w: 0.55, h: 0.8 }, sub: SUB_L, fits: ['sentence', 'keywords', 'list', 'media', 'mg'], pos: 'left' },
  { id: 'l-right', name: '右侧人像', orient: 'land', a: { x: 0, y: 0, w: 0.55, h: 0.8 }, face: { x: 0.58, y: 0, w: 0.42, h: 0.8, shape: 'round' }, sub: SUB_L, fits: ['sentence', 'keywords', 'list', 'media', 'mg'], pos: 'right' },
  { id: 'l-left-circle', name: '左圆头像', orient: 'land', face: { x: 0, y: 0, w: 0.36, h: 0.8, shape: 'circle' }, a: { x: 0.39, y: 0, w: 0.61, h: 0.8 }, sub: SUB_L, fits: ['sentence', 'keywords', 'list', 'mg'], pos: 'left' },
  // 左圆头像的镜像：竖屏的下圆头像 / 侧边椭圆换到横屏还是圆的（以前对到 l-right，圆形变成了圆角矩形）
  { id: 'l-right-circle', name: '右圆头像', orient: 'land', a: { x: 0, y: 0, w: 0.61, h: 0.8 }, face: { x: 0.64, y: 0, w: 0.36, h: 0.8, shape: 'circle' }, sub: SUB_L, fits: ['sentence', 'keywords', 'list', 'media', 'mg'], pos: 'right' },
  {
    id: 'l-corner',
    name: '角落小圆',
    orient: 'land',
    a: { x: 0, y: 0, w: 0.7, h: 0.8 },
    face: { x: 0.73, y: 0.18, w: 0.27, h: 0.62, shape: 'circle', align: 'br' },
    sub: SUB_L,
    fits: ['media', 'mg', 'sentence', 'list'],
    pos: 'corner'
  },
  {
    id: 'l-left-two',
    name: '左人像·右上下两栏',
    orient: 'land',
    face: { x: 0, y: 0, w: 0.42, h: 0.8, shape: 'round' },
    a: { x: 0.45, y: 0, w: 0.55, h: 0.38 },
    b: { x: 0.45, y: 0.42, w: 0.55, h: 0.38 },
    sub: SUB_L,
    fits: ['sentence', 'keywords', 'mg'],
    bFits: ['keywords', 'sentence', 'mg'],
    pos: 'left'
  },
  { id: 'l-host', name: '人像大窗', orient: 'land', face: { x: 0.1, y: 0, w: 0.8, h: 0.8, shape: 'round' }, sub: SUB_L, fits: ['host'], pos: 'full' },
  { id: 'l-host-oval', name: '椭圆人像', orient: 'land', face: { x: 0.2, y: 0, w: 0.6, h: 0.8, shape: 'oval' }, sub: SUB_L, fits: ['host'], pos: 'full' },
  {
    id: 'l-corner-left',
    name: '左下小圆',
    orient: 'land',
    a: { x: 0.3, y: 0, w: 0.7, h: 0.8 },
    face: { x: 0, y: 0.18, w: 0.27, h: 0.62, shape: 'circle', align: 'bl' },
    sub: SUB_L,
    fits: ['media', 'mg', 'sentence', 'list', 'keywords'],
    pos: 'cornerL'
  },
  { id: 'l-top-mini', name: '顶部小圆', orient: 'land', face: { x: 0.42, y: 0, w: 0.16, h: 0.3, shape: 'circle' }, a: { x: 0, y: 0.34, w: 1, h: 0.47 }, sub: SUB_L, fits: ['media', 'mg', 'list', 'sentence', 'keywords'], pos: 'top' },
  { id: 'l-tall-left', name: '左侧全身窗', orient: 'land', face: { x: 0, y: 0, w: 0.26, h: 0.8, shape: 'round', body: true }, a: { x: 0.29, y: 0, w: 0.71, h: 0.8 }, sub: SUB_L, fits: ['sentence', 'keywords', 'list', 'media', 'mg'], pos: 'left' },
  { id: 'l-tall-right', name: '右侧全身窗', orient: 'land', a: { x: 0, y: 0, w: 0.71, h: 0.8 }, face: { x: 0.74, y: 0, w: 0.26, h: 0.8, shape: 'round', body: true }, sub: SUB_L, fits: ['sentence', 'keywords', 'list', 'media', 'mg'], pos: 'right' },
  // ── 横屏两格 ──
  {
    id: 'l-badge',
    name: '头像标题栏',
    orient: 'land',
    face: { x: 0, y: 0, w: 0.17, h: 0.32, shape: 'circle', align: 'l' },
    b: { x: 0.19, y: 0, w: 0.81, h: 0.32 },
    a: { x: 0, y: 0.36, w: 1, h: 0.45 },
    sub: SUB_L,
    fits: ['sentence', 'keywords', 'list', 'media', 'mg'],
    bFits: ['sentence', 'keywords', 'mg'],
    bTitle: true,
    pos: 'badge'
  },
  {
    id: 'l-news',
    name: '新闻播报',
    orient: 'land',
    a: { x: 0, y: 0, w: 0.62, h: 0.8 },
    face: { x: 0.65, y: 0, w: 0.35, h: 0.45, shape: 'round' },
    b: { x: 0.65, y: 0.49, w: 0.35, h: 0.31 },
    sub: SUB_L,
    fits: ['media', 'mg', 'sentence', 'keywords'],
    bFits: ['sentence', 'keywords', 'mg', 'list'],
    bTitle: true,
    pos: 'right'
  },
  {
    id: 'l-duo',
    name: '双格对照',
    orient: 'land',
    a: { x: 0, y: 0, w: 0.34, h: 0.8 },
    b: { x: 0.36, y: 0, w: 0.34, h: 0.8 },
    face: { x: 0.72, y: 0, w: 0.28, h: 0.8, shape: 'round' },
    sub: SUB_L,
    fits: ['media', 'mg', 'sentence', 'keywords', 'list'],
    pos: 'right'
  }
]

/** 第二格能不能放这种内容 */
export function partFits(tpl: TalkTemplate, kind: TalkPartKind): boolean {
  return Boolean(tpl.b) && (!tpl.bFits || tpl.bFits.includes(kind))
}

const TEMPLATE_BY_ID = new Map(TALK_TEMPLATES.map((t) => [t.id, t]))

/** 换了朝向时对应的版式（人像位置尽量相近） */
const ORIENT_MAP: Record<string, string> = {
  'p-top-circle': 'l-left-circle',
  'p-top-wide': 'l-left',
  'p-bottom-circle': 'l-right-circle',
  'p-bottom-wide': 'l-right',
  'p-corner': 'l-corner',
  'p-sandwich': 'l-left-two',
  'p-side': 'l-right-circle',
  'p-host': 'l-host',
  'p-host-arch': 'l-host-oval',
  'p-corner-left': 'l-corner-left',
  'p-top-mini': 'l-top-mini',
  'p-tall-left': 'l-tall-left',
  'p-tall-right': 'l-tall-right',
  'p-badge': 'l-badge',
  'p-news': 'l-news',
  'p-duo': 'l-duo',
  'l-left': 'p-top-wide',
  'l-right': 'p-bottom-wide',
  'l-left-circle': 'p-top-circle',
  'l-right-circle': 'p-bottom-circle',
  'l-corner': 'p-corner',
  'l-left-two': 'p-sandwich',
  'l-host': 'p-host',
  'l-host-oval': 'p-host-arch',
  'l-corner-left': 'p-corner-left',
  'l-top-mini': 'p-top-mini',
  'l-tall-left': 'p-tall-left',
  'l-tall-right': 'p-tall-right',
  'l-badge': 'p-badge',
  'l-news': 'p-news',
  'l-duo': 'p-duo'
}

export const TALK_ORIENT_MAP: Readonly<Record<string, string>> = ORIENT_MAP

/** 每种内容按顺序轮着用的版式（同一种内容连着出现时人像换位置） */
const ROTATION: Record<Orient, Record<TalkCardKind, readonly string[]>> = {
  portrait: {
    host: ['p-host', 'p-host-arch'],
    sentence: ['p-top-circle', 'p-bottom-wide', 'p-top-wide', 'p-bottom-circle', 'p-corner'],
    keywords: ['p-bottom-circle', 'p-top-wide', 'p-side', 'p-top-circle', 'p-bottom-wide'],
    list: ['p-side', 'p-top-circle', 'p-bottom-wide', 'p-corner'],
    media: ['p-corner', 'p-bottom-circle', 'p-top-wide', 'p-bottom-wide', 'p-side', 'p-corner-left'],
    mg: ['p-corner', 'p-top-circle', 'p-bottom-wide', 'p-top-wide', 'p-corner-left']
  },
  // 横屏照竖屏那一套按 ORIENT_MAP 逐个换过来（同一份方案换画幅，人像形状不变：竖屏是圆，横屏也是圆）
  land: {
    host: ['l-host', 'l-host-oval'],
    sentence: ['l-left-circle', 'l-right', 'l-left', 'l-right-circle', 'l-corner'],
    keywords: ['l-right-circle', 'l-left', 'l-left-circle', 'l-right'],
    list: ['l-right-circle', 'l-left-circle', 'l-right', 'l-corner'],
    media: ['l-corner', 'l-right-circle', 'l-left', 'l-right', 'l-corner-left'],
    mg: ['l-corner', 'l-left-circle', 'l-right', 'l-left', 'l-corner-left']
  }
}

/**
 * 内容里有很多东西排一长条的（时间线、三四张多图）：优先放进宽的大格（顶部小圆 / 角落小圆），
 * 不进侧边窄栏、半屏小格
 */
const WIDE_FIRST: Record<Orient, readonly string[]> = {
  portrait: ['p-top-mini', 'p-corner', 'p-corner-left', 'p-badge'],
  land: ['l-top-mini', 'l-corner', 'l-corner-left', 'l-badge']
}

/** 这个版式能不能放这种内容 */
export function templateFits(tpl: TalkTemplate, kind: TalkCardKind): boolean {
  return tpl.fits.includes(kind)
}

export function talkTemplate(id: string): TalkTemplate | undefined {
  return TEMPLATE_BY_ID.get(id)
}

/** 这个朝向下实际用的版式：不对朝向的按对应表换，认不出 / 放不下这种内容的用这种内容的第一个版式 */
export function mapTemplate(id: string, kind: TalkCardKind, orient: Orient): TalkTemplate {
  let tpl = TEMPLATE_BY_ID.get(id)
  if (tpl && tpl.orient !== orient) tpl = TEMPLATE_BY_ID.get(ORIENT_MAP[tpl.id] ?? '')
  if (tpl && tpl.orient === orient && templateFits(tpl, kind)) return tpl
  const first = ROTATION[orient][kind][0] ?? (orient === 'land' ? 'l-host' : 'p-host')
  return TEMPLATE_BY_ID.get(first) as TalkTemplate
}

export type PickHint = {
  kind: TalkCardKind
  /** 短句不应只占据一整张纸的一个角。 */
  brief?: boolean
  hostAspect?: number
  /** 点名的版式（不对朝向 / 放不下就自动挑） */
  want?: string
  /** 重点句 + 关键词一起（优先三明治 / 两栏） */
  twoPart?: boolean
  /** 有第二份内容（第二格放什么）：优先题材模板的两格版式 */
  part?: TalkPartKind
  /** 内容排一长条（时间线 / 三四张多图）：优先宽的大格 */
  wide?: boolean
  /** 素材宽高比（挑最接近的格） */
  aspect?: number
  /** 关键词 / 清单有几项（只有一两项时不用瘦高的侧边栏，空得太多） */
  items?: number
}

/** 瘦高的内容格（侧边一竖栏 / 全身窗旁边那一竖格）：项数少的清单 / 关键词放进去上下全是空 */
const NARROW_SLOT = new Set(['p-side'])

/** 两格版式默认的优先顺序（题材模板没写时） */
const TWO_DEFAULT: Record<Orient, readonly string[]> = {
  portrait: ['p-badge', 'p-duo', 'p-news', 'p-sandwich'],
  land: ['l-badge', 'l-duo', 'l-news', 'l-left-two']
}

/**
 * 给一串状态挑版式：点名的照用；没点名的按种类轮着用（题材模板有自己优先的轮换），连续说明固定人物侧，给内容留出足够的展示空间；
 * 有第二份内容的挑两格版式；素材挑格子宽高比最接近素材的（三个候选里挑）。
 */
export function pickTemplates(hints: PickHint[], orient: Orient, W: number, H: number, topicKey?: string): string[] {
  const out: string[] = []
  const used = new Map<string, number>()
  const topic = talkTopic(topicKey)
  let prev: TalkTemplate | undefined
  for (const [index, hint] of hints.entries()) {
    const want = hint.want ? TEMPLATE_BY_ID.get(hint.want) : undefined
    if (want) {
      const tpl = mapTemplate(want.id, hint.kind, orient)
      out.push(tpl.id)
      prev = tpl
      continue
    }
    let ring: string[]
    let rotate = true
    if (hint.part && hint.kind !== 'host') {
      // 两格：题材模板的两格版式 → 默认两格版式；主内容和第二格都放得下的才要
      const part = hint.part
      ring = [...new Set([...(topicRing(topic, 'two', orient, ORIENT_MAP) ?? []), ...TWO_DEFAULT[orient]])].filter((id) => {
        const t = TEMPLATE_BY_ID.get(id)
        return Boolean(t && t.orient === orient && templateFits(t, hint.kind) && partFits(t, part))
      })
      // 第二格是素材 / 清单：双格（两格一样大）排前面；是一句标题：标题栏版式（头像标题栏 / 新闻播报）排前面
      if (part === 'media' || part === 'list') ring.sort((x, y) => Number(!/duo$/.test(x)) - Number(!/duo$/.test(y)))
      else if (part === 'sentence') ring.sort((x, y) => Number(!TEMPLATE_BY_ID.get(x)?.bTitle) - Number(!TEMPLATE_BY_ID.get(y)?.bTitle))
      rotate = false
    } else {
      const base = ROTATION[orient][hint.kind]
      const own = hint.kind === 'host' ? null : topicRing(topic, hint.kind, orient, ORIENT_MAP)
      ring = own ? [...new Set([...own, ...base])] : [...base]
      if (hint.wide) ring = [...new Set([...WIDE_FIRST[orient], ...ring])]
      if (hint.twoPart && hint.kind === 'sentence') {
        ring.unshift(orient === 'land' ? 'l-left-two' : 'p-sandwich')
        rotate = false
      }
    }
    const key = `${hint.kind}|${hint.part ?? ''}|${hint.wide ? 1 : 0}`
    const n = used.get(key) ?? 0
    used.set(key, n + 1)
    const order = !rotate || !ring.length ? ring : [...ring.slice(n % ring.length), ...ring.slice(0, n % ring.length)]
    let cands = order.map((id) => TEMPLATE_BY_ID.get(id)).filter((t): t is TalkTemplate => Boolean(t && t.orient === orient && templateFits(t, hint.kind)))
    if (!cands.length) cands = ROTATION[orient][hint.kind].map((id) => TEMPLATE_BY_ID.get(id)).filter((t): t is TalkTemplate => Boolean(t))
    if ((hint.kind === 'list' || hint.kind === 'keywords') && (hint.items ?? 3) <= 2) {
      const wide = cands.filter((t) => !NARROW_SLOT.has(t.id))
      if (wide.length) cands = wide
    }
    if (hint.wide) {
      const roomy = cands.filter((t) => !NARROW_SLOT.has(t.id) && !t.face.body)
      if (roomy.length) cands = roomy
    }
    const before = hints[index - 1]
    const sameSeries = prev && hint.kind === 'media' && before?.kind === 'media' &&
      hint.part === before.part && cands.some(t => t.id === prev?.id)
    if (sameSeries && prev) {
      out.push(prev.id)
      continue
    }
    const fr = cardFrame(W, H)
    const previous = prev && slotRect(fr.inner, prev.face)
    const score = (t: TalkTemplate, order: number) => {
      const a = t.a && slotRect(fr.inner, t.a)
      const host = slotRect(fr.inner, t.face)
      let cost = order * 0.11
      if (orient === 'portrait' && hint.kind === 'media' && !hint.part) {
        if (t.id === 'p-bottom-wide') cost -= 4.6
        else if (t.id === 'p-bottom-circle') cost -= 4.2
      }
      if (a && hint.kind === 'media' && hint.aspect && hint.aspect > 0) {
        cost += Math.abs(Math.log(a.w / Math.max(1, a.h - fr.S * 0.08) / hint.aspect))
      }
      if (hint.brief && t.face.body) cost += orient === 'land' ? 1.4 : 2.5
      if (!hint.want && orient === 'portrait' && hint.kind === 'sentence' && !hint.part && !hint.twoPart) {
        // A 16:9 close-up in a full-length fashion slot loses both sides of the head.
        if (hint.hostAspect && hint.hostAspect > 1.1 && host.w / host.h < 0.58) cost += 2.6
        if (t.id === 'p-bottom-wide') cost -= (hint.hostAspect ?? 1) >= 0.9 ? 2.3 : 0.5
        if (t.id === 'p-bottom-circle') cost -= (hint.hostAspect ?? 1) < 0.9 ? 1.8 : 0.25
      }
      if (hint.brief && !hint.part && !hint.twoPart && t.b) cost += 1.2
      if (previous) {
        const dx = (host.x + host.w * 0.5 - previous.x - previous.w * 0.5) / fr.inner.w
        const dy = (host.y + host.h * 0.5 - previous.y - previous.h * 0.5) / fr.inner.h
        cost += Math.hypot(dx, dy) * 2.5
        if (t.id === prev?.id) cost += 0.26
      }
      return cost
    }
    let pick = cands[0] ?? mapTemplate('', hint.kind, orient)
    let best = Infinity
    for (const [orderNo, c] of cands.entries()) {
      const value = score(c, orderNo)
      if (value < best) { best = value; pick = c }
    }
    out.push(pick.id)
    prev = pick
  }
  return out
}

// ── 几何 ─────────────────────────────────────────────────────────────

export function slotRect(inner: Rect, s: Slot): Rect {
  return { x: inner.x + s.x * inner.w, y: inner.y + s.y * inner.h, w: s.w * inner.w, h: s.h * inner.h }
}

/** 一个角的椭圆半径 */
export type Corner = { rx: number; ry: number }

/**
 * 人像形状：外框 + 四个角的椭圆半径（左上、右上、右下、左下）。
 * 圆 = 正方形四角半径都是半边长；椭圆 = 四角 (w/2, h/2)；圆角矩形；拱门 = 上面两角是半圆。
 * 四种形状都用这一种表示，切换版式时逐项插值，形状连续变化。
 */
export type FaceGeom = Rect & { r: [Corner, Corner, Corner, Corner]; shape: FaceShape }

/** 椭圆的宽高比跟着格子走：瘦高的格子用瘦一点的椭圆（0.62），其余 0.8 */
const ovalAspect = (slot: Rect): number => Math.min(0.8, Math.max(0.62, slot.w / Math.max(1, slot.h)))

export function faceGeomIn(slot: Rect, shape: FaceShape, align: FaceAlign, S: number): FaceGeom {
  if (shape === 'circle') {
    const d = Math.min(slot.w, slot.h)
    const left = align === 'l' || align === 'tl' || align === 'bl'
    const right = align === 'r' || align === 'tr' || align === 'br'
    const top = align === 't' || align === 'tl' || align === 'tr'
    const bottom = align === 'b' || align === 'bl' || align === 'br'
    const x = left ? slot.x : right ? slot.x + slot.w - d : slot.x + (slot.w - d) / 2
    const y = top ? slot.y : bottom ? slot.y + slot.h - d : slot.y + (slot.h - d) / 2
    const c = { rx: d / 2, ry: d / 2 }
    return { x, y, w: d, h: d, r: [c, c, c, c], shape }
  }
  if (shape === 'oval') {
    const aspect = ovalAspect(slot)
    let h = Math.min(slot.h, slot.w / aspect)
    let w = h * aspect
    if (w > slot.w) {
      w = slot.w
      h = w / aspect
    }
    const c = { rx: w / 2, ry: h / 2 }
    return { x: slot.x + (slot.w - w) / 2, y: slot.y + (slot.h - h) / 2, w, h, r: [c, c, c, c], shape }
  }
  const small = Math.min(S * 0.045, slot.w / 4, slot.h / 4)
  const sc = { rx: small, ry: small }
  if (shape === 'arch') {
    const top = { rx: slot.w / 2, ry: Math.min(slot.w / 2, slot.h / 2) }
    return { ...slot, r: [top, top, sc, sc], shape }
  }
  return { ...slot, r: [sc, sc, sc, sc], shape }
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))
export const easeInOutCubic = (t: number): number => {
  const x = clamp01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
}

export function lerpRect(a: Rect, b: Rect, t: number): Rect {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) }
}

export function lerpFace(a: FaceGeom, b: FaceGeom, t: number): FaceGeom {
  const c = (i: number): Corner => ({ rx: lerp(a.r[i].rx, b.r[i].rx, t), ry: lerp(a.r[i].ry, b.r[i].ry, t) })
  return { ...lerpRect(a, b, t), r: [c(0), c(1), c(2), c(3)], shape: t < 0.5 ? a.shape : b.shape }
}

/** 一个状态停稳时的几何 */
export type StateGeom = {
  tpl: TalkTemplate
  faceSlot: Rect
  face: FaceGeom
  a?: Rect
  b?: Rect
  sub: Rect
}

export function stateGeom(W: number, H: number, state: Pick<TalkCardState, 'k' | 'tp' | 'sh' | 'tx'>, fr = cardFrame(W, H)): StateGeom {
  const tpl = mapTemplate(state.tp, state.k, fr.orient)
  const reading = fr.orient === 'portrait' && (state.k === 'media' || state.k === 'sentence') &&
    (tpl.id === 'p-bottom-wide' || tpl.id === 'p-bottom-circle')
  const note = reading && state.k === 'media' && !!state.tx?.trim()
  const faceSlot = slotRect(fr.inner, reading ? (note
    ? { x: 0.525, y: 0.628, w: 0.475, h: 0.348 }
    : { x: 0, y: 0.628, w: 1, h: 0.348 }) : tpl.face)
  // 改形状时保持版式的取向：圆形照版式靠边，其它形状都铺满人像格（椭圆居中）
  const shape = state.sh ?? tpl.face.shape
  const face = faceGeomIn(faceSlot, shape, tpl.face.align ?? 'c', fr.S)
  return {
    tpl,
    faceSlot,
    face,
    ...(tpl.a ? { a: slotRect(fr.inner, reading ? { x: 0, y: 0, w: 1, h: 0.493 } : tpl.a) } : {}),
    ...(tpl.b ? { b: slotRect(fr.inner, tpl.b) } : note
      ? { b: slotRect(fr.inner, { x: 0.018, y: 0.65, w: 0.462, h: 0.3 }) } : {}),
    sub: slotRect(fr.inner, reading ? { x: 0, y: 0.506, w: 1, h: 0.103 } : tpl.sub)
  }
}

// ── 时间：哪个状态、切换走到哪 ─────────────────────────────────────────

/** 时间比较容差（方案里的秒存 4 位小数） */
const EPS = 1e-3

export function stateIndexAt(plan: TalkCardPlan, time: number): number {
  let idx = 0
  for (let i = 0; i < plan.s.length; i += 1) {
    if (plan.s[i].t <= time + EPS) idx = i
    else break
  }
  return idx
}

/**
 * 切换的分段（相对新状态开始，单位秒；T = 切换时长，状态很短时按比例压缩）：
 * 旧内容 [0, 0.3T] 淡出 → 人像格 / 字幕格 [0.15T, 0.8T] 移动变形 → 0.8T 起新内容进场。
 */
export type Phase = { T: number; outEnd: number; moveStart: number; moveEnd: number; inStart: number }

export function phaseOf(plan: TalkCardPlan, i: number, trans: number): Phase {
  const s = plan.s[i]
  const next = plan.s[i + 1]
  const prev = plan.s[i - 1]
  const own = next ? next.t - s.t : Infinity
  const before = prev ? s.t - prev.t : Infinity
  const T = Math.max(0.12, Math.min(trans, own * 0.45, before * 0.6))
  return { T, outEnd: 0.3 * T, moveStart: 0.15 * T, moveEnd: 0.8 * T, inStart: 0.8 * T }
}

export type TalkCardFrame = {
  fr: CardFrame
  /** 这一刻的人像格 / 人像形状 / 字幕格（切换中是插值） */
  faceSlot: Rect
  face: FaceGeom
  sub: Rect
  /** 0 = 卡片主色，1 = 卡片第二色（状态交替着换，切换中渐变） */
  tint: number
  /** 人像移动进度（0..1，停稳 = 1） */
  move: number
  mediaMix?: number
  cur: { index: number; state: TalkCardState; geom: StateGeom; age: number }
  /** 正在淡出的上一个状态（alpha > 0 才有） */
  prev?: { index: number; state: TalkCardState; geom: StateGeom; alpha: number; age: number }
}

const tintOf = (i: number): number => (i % 2 === 1 ? 1 : 0)

/**
 * 这一刻的版面：画法和自检都用它。
 * 第一个状态从效果条开头直接在位（内容 0.12 秒后进场）。
 */
export function talkCardFrameAt(W: number, H: number, plan: TalkCardPlan, time: number, trans = 0.6, fr = cardFrame(W, H)): TalkCardFrame | null {
  if (!plan.s.length) return null
  const i = stateIndexAt(plan, time)
  const state = plan.s[i]
  const geom = stateGeom(W, H, state, fr)
  const since = time - state.t
  if (i === 0) {
    return { fr, faceSlot: geom.faceSlot, face: geom.face, sub: geom.sub, tint: tintOf(0), move: 1, cur: { index: 0, state, geom, age: since - 0.12 } }
  }
  const ph = phaseOf(plan, i, trans)
  const pState = plan.s[i - 1]
  const pGeom = stateGeom(W, H, pState, fr)
  const move = easeInOutCubic((since - ph.moveStart) / Math.max(1e-3, ph.moveEnd - ph.moveStart))
  const continuous = pState.k === 'media' && state.k === 'media' &&
    pState.tp === state.tp && pState.sh === state.sh && !!pState.tx === !!state.tx
  const mix = easeInOutCubic(since / Math.max(0.06, Math.min(trans * 0.3 + 0.063, 0.245)))
  const outA = continuous ? 1 - mix : 1 - clamp01(since / Math.max(1e-3, ph.outEnd))
  const prevAge = time - pState.t - phaseOf(plan, i - 1, trans).inStart
  return {
    fr,
    faceSlot: lerpRect(pGeom.faceSlot, geom.faceSlot, move),
    face: lerpFace(pGeom.face, geom.face, move),
    sub: lerpRect(pGeom.sub, geom.sub, move),
    tint: lerp(tintOf(i - 1), tintOf(i), move),
    move,
    ...(continuous ? { mediaMix: mix } : {}),
    cur: { index: i, state, geom, age: since - ph.inStart },
    ...(outA > 1e-3 ? { prev: { index: i - 1, state: pState, geom: pGeom, alpha: outA * outA, age: prevAge } } : {})
  }
}

/** 这一刻在说的字幕（没有 = null）；淡入 / 淡出各 0.08 秒 */
export function cueAt(plan: TalkCardPlan, time: number): { text: string; alpha: number; start: number; end: number; index: number } | null {
  const cues = plan.c
  if (!cues?.length) return null
  let lo = 0
  let hi = cues.length - 1
  let hit = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (cues[mid][0] <= time + EPS) {
      hit = mid
      lo = mid + 1
    } else hi = mid - 1
  }
  if (hit < 0) return null
  const [a, b, text] = cues[hit]
  if (time > b + EPS) return null
  const fade = 0.08
  const alpha = Math.min(1, clamp01((time - a) / fade + 0.35), clamp01((b - time) / fade + 0.35))
  return { text, alpha, start: a, end: b, index: hit }
}

// ── 自检：格子互不重叠、都在卡片内框里 ───────────────────────────────

export type LayoutIssue = { template: string; what: string }

const overlap = (a: Rect, b: Rect, gap: number): boolean =>
  a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap

const inside = (a: Rect, box: Rect, tol: number): boolean =>
  a.x >= box.x - tol && a.y >= box.y - tol && a.x + a.w <= box.x + box.w + tol && a.y + a.h <= box.y + box.h + tol

/**
 * 每个版式在这个画幅下：人像格、内容格、字幕格两两之间至少隔 gap（默认 0.012 短边），都在卡片内框里，
 * 人像形状在人像格里；内容格不能小得放不下东西（宽高都 ≥ 0.12 短边）。
 */
export function layoutIssues(W: number, H: number, gapFrac = 0.012): LayoutIssue[] {
  const fr = cardFrame(W, H)
  const gap = fr.S * gapFrac
  const out: LayoutIssue[] = []
  for (const tpl of TALK_TEMPLATES) {
    if (tpl.orient !== fr.orient) continue
    for (const shape of FACE_SHAPES) {
      const g = stateGeom(W, H, { k: tpl.fits[0], tp: tpl.id, sh: shape }, fr)
      const parts: Array<[string, Rect]> = [['人像格', g.faceSlot], ['字幕格', g.sub]]
      if (g.a) parts.push(['内容格 a', g.a])
      if (g.b) parts.push(['内容格 b', g.b])
      for (const [name, r] of parts) {
        if (!inside(r, fr.inner, 0.5)) out.push({ template: tpl.id, what: `${name}出了卡片内框` })
        if (name.startsWith('内容格') && (r.w < fr.S * 0.12 || r.h < fr.S * 0.12)) out.push({ template: tpl.id, what: `${name}太小（${Math.round(r.w)}×${Math.round(r.h)}）` })
      }
      for (let i = 0; i < parts.length; i += 1) {
        for (let j = i + 1; j < parts.length; j += 1) {
          if (overlap(parts[i][1], parts[j][1], gap)) out.push({ template: tpl.id, what: `${parts[i][0]}和${parts[j][0]}挨得太近或重叠（${shape}）` })
        }
      }
      if (!inside(g.face, g.faceSlot, 0.5)) out.push({ template: tpl.id, what: `人像形状（${shape}）出了人像格` })
    }
  }
  return out
}

// ── 纹理 ─────────────────────────────────────────────────────────────

/** 实拍纹理（随包 resources/mg/textures，ambientCG CC0）：键 → 文件名 */
export const TALK_REAL_TEXTURES: Readonly<Record<string, string>> = {
  paper: 'paper.jpg',
  linen: 'linen.jpg',
  felt: 'felt.jpg',
  plaster: 'plaster.jpg',
  crumple: 'crumple.jpg',
  kraft: 'kraft.jpg',
  cardboard: 'cardboard.jpg',
  cork: 'cork.jpg',
  concrete: 'concrete.jpg'
}

/**
 * 这台机器上随包纹理的目录（渲染进程启动时问主进程要一次，见 setTalkCardTextureDir）。
 * 优先用它：效果面板手动加的效果条没有 texDir 参数；程序装到别的盘之后工程里存的 texDir 也不对了。
 */
let runtimeTexDir = ''

export function setTalkCardTextureDir(dir: string | null | undefined): void {
  runtimeTexDir = typeof dir === 'string' ? dir.trim() : ''
}

/** 这条效果要预先解码的图（实拍纹理）：引擎在准备遍里解，导出会等它 */
export function talkCardImagePaths(values: Record<string, unknown> | undefined): string[] {
  const dir = runtimeTexDir || (typeof values?.texDir === 'string' ? values.texDir.trim() : '')
  // 没写纹理 / auto = 跟着装饰风格，再跟着题材模板（都没有 = 口播模板 = 纸）
  const own = typeof values?.texture === 'string' && values.texture && values.texture !== 'auto' ? values.texture : ''
  const key = own || talkDecor(values?.decor).texture || talkTopic(values?.topic).texture
  const file = TALK_REAL_TEXTURES[key]
  if (!dir || !file) return []
  const sep = dir.includes('\\') ? '\\' : '/'
  return [`${dir.replace(/[\\/]+$/, '')}${sep}${file}`]
}
