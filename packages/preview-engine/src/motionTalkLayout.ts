/**
 * 运动口播（fx-split-motion-talk）的方案格式和版式几何。纯函数，不碰画布：
 * 预览引擎的画法（splitMotionTalk.ts）、对话工具（motionTalkTools.ts）、自检脚本共用这一份。
 *
 * 画面：口播主画面（讲话的人）**始终在画面里**。每说到一个重点，主画面就靠遮罩（矩形 / 圆角 / 圆 / 椭圆 / 胶囊 / 拱门）
 * 和移动缩放给重点词、句子、素材腾出位置；下一个重点再挪到下一个版式。版式分三类：
 * - 分区（layer = split）：主画面占一块（上 / 下 / 中间 / 左 / 右 / 圆形），其余的格放文字或素材，互不重叠；
 * - 叠加（layer = over）：素材 / 文字铺在下层，主画面是盖在最上层的圆形或矩形小窗；
 * - 垫底（layer = under）：主画面整屏垫底，素材小窗 / 大字叠在上面（混合版式用）。
 * 基础版式 30 种（no 1–30），混合版式 20 种（no 31–50，几种分区 / 叠加组合在一个画面里）。
 *
 * 坐标：F(x, y, w, h) 是画面比例（x / w 按画面宽、y / h 按画面高）；A(at, w, h, m) 是按短边算大小、
 * 贴着画面某个位置的框（小窗用：横竖屏都是同样大小的圆 / 方，不会在横屏里压扁）。
 *
 * 一条效果条盖住整段口播；方案（plan 参数）按时间记着一串「状态」，每个状态一个版式 + 一份内容。
 * 状态之间：旧内容淡出 → 主画面窗口移动、变形（四角半径逐项插值，矩形 ↔ 圆 ↔ 胶囊连续变化）→ 新内容从腾出来的位置进场。
 */

export const MOTION_TALK_ID = 'fx-split-motion-talk'

/** host = 只有主画面（整屏讲）；word = 一个重点词大字；其余同卡片式口播 */
export type MtKind = 'host' | 'word' | 'sentence' | 'keywords' | 'list' | 'media' | 'mg'
export const MT_KINDS: readonly MtKind[] = ['host', 'word', 'sentence', 'keywords', 'list', 'media', 'mg']

/** 内置演示动画：步骤流程 / 数字滚动 / 柱状图 / 打勾清单 / 对比 / 金句 */
export type MtMgKind = 'steps' | 'counter' | 'bars' | 'checklist' | 'compare' | 'quote'
export const MT_MG_KINDS: readonly MtMgKind[] = ['steps', 'counter', 'bars', 'checklist', 'compare', 'quote']

/** 主画面的遮罩形状 */
export type MtShape = 'rect' | 'round' | 'circle' | 'oval' | 'capsule' | 'arch'
export const MT_SHAPES: readonly MtShape[] = ['rect', 'round', 'circle', 'oval', 'capsule', 'arch']
export const MT_SHAPE_NAMES: Readonly<Record<MtShape, string>> = { rect: '矩形', round: '圆角矩形', circle: '圆形', oval: '椭圆', capsule: '胶囊', arch: '拱门' }

/** 版式分组：full 全屏 / stack 上下 / band 中间 / side 左右 / shape 圆形·异形 / pip 小窗叠加 / mix 混合 */
export type MtFamily = 'full' | 'stack' | 'band' | 'side' | 'shape' | 'pip' | 'mix'
export const MT_FAMILIES: ReadonlyArray<readonly [MtFamily, string]> = [
  ['full', '全屏'],
  ['stack', '上下分屏（主画面在上 / 下）'],
  ['band', '中间主画面（上下两区）'],
  ['side', '左右分屏'],
  ['shape', '圆形 / 异形主画面'],
  ['pip', '小窗叠加（主画面在上层）'],
  ['mix', '混合版式']
]

/**
 * 一个状态（时间相对效果条起点，秒）：
 * - k 放什么、ly 版式 id、lb 小标题（'' 或不写 = 不要）
 * - tx 重点词 / 重点句（`**字**` 强调）/ 素材的说明 / 演示动画的说明 / 金句
 * - w 关键词 / 清单条目 / 步骤 / 柱子名字 / 对比的两边；重点句带 w = 句子 + 关键词两份内容
 * - m 素材片段 id（k = media 是主内容；文字类状态带 m = 文字 + 配图两份内容）、mx 视频比这段短时接着放的片段、fit 素材铺法
 * - mg 演示动画种类（k = mg）、n 数值（数字滚动「99元」；柱状图「30,60,90」）
 * - sh 主画面形状（不写 = 版式默认）
 * - fb 这一段的人脸框（源画面 0–1：x, y, w, h，工具在这一段中间量的）、fc fb 是对着哪条口播片段量的
 */
export type MtState = {
  t: number
  k: MtKind
  ly: string
  lb?: string
  tx?: string
  w?: string[]
  m?: string
  mx?: string[]
  fit?: 'cover' | 'contain'
  mg?: MtMgKind
  n?: string
  sh?: MtShape
  fb?: [number, number, number, number]
  fc?: string
}

/** 一条字幕：[开始秒, 结束秒, 文字]（相对效果条起点） */
export type MtCue = [number, number, string]

/**
 * 方案：s 状态（按 t 排好）、c 字幕、h 主画面片段 id、hs 这一次隐藏的字幕片段 id（重做 / 删掉时恢复）、
 * cl 这一次放的片段 id（素材、角色透明版；重做时删掉）、
 * hc 主画面是角色主播的水果时，它的透明版片段 id（窗口里画透明版、整只装进形状；整屏时还是画带背景的主画面）
 */
export type MtPlan = {
  v: 1
  s: MtState[]
  c?: MtCue[]
  h?: string[]
  hc?: string[]
  hs?: string[]
  cl?: string[]
}

// ── 编码 ─────────────────────────────────────────────────────────────

const r4 = (v: number): number => Math.round(v * 10000) / 10000
const r3 = (v: number): number => Math.round(v * 1000) / 1000
const fin = (v: unknown): number | null => {
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}
const cleanText = (v: unknown, max = 240): string | undefined => (typeof v === 'string' && v ? v.slice(0, max) : undefined)
const cleanList = (v: unknown): string[] | undefined => {
  if (!Array.isArray(v)) return undefined
  const out = v
    .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    .map((x) => x.slice(0, 60))
    .slice(0, 8)
  return out.length ? out : undefined
}
const idList = (v: unknown): string[] | undefined => {
  if (!Array.isArray(v)) return undefined
  const out = v.filter((x): x is string => typeof x === 'string' && x.length > 0)
  return out.length ? out : undefined
}
const faceBoxOf = (v: unknown): [number, number, number, number] | undefined => {
  if (!Array.isArray(v) || v.length !== 4) return undefined
  const n = v.map((x) => fin(x))
  if (n.some((x) => x === null)) return undefined
  const [x, y, w, h] = n as number[]
  if (w <= 0 || h <= 0 || w > 1.5 || h > 1.5 || x < -0.5 || y < -0.5 || x > 1.5 || y > 1.5) return undefined
  return [x, y, w, h]
}

export function encodeMotionTalkPlan(plan: MtPlan): string {
  return JSON.stringify({
    v: 1,
    s: plan.s.map((s) => ({
      t: r4(s.t),
      k: s.k,
      ly: s.ly,
      ...(s.lb ? { lb: s.lb } : {}),
      ...(s.tx ? { tx: s.tx } : {}),
      ...(s.w?.length ? { w: s.w } : {}),
      ...(s.m ? { m: s.m } : {}),
      ...(s.mx?.length ? { mx: s.mx } : {}),
      ...(s.fit ? { fit: s.fit } : {}),
      ...(s.mg ? { mg: s.mg } : {}),
      ...(s.n ? { n: s.n } : {}),
      ...(s.sh ? { sh: s.sh } : {}),
      ...(s.fb ? { fb: s.fb.map(r4) } : {}),
      ...(s.fc ? { fc: s.fc } : {})
    })),
    ...(plan.c?.length ? { c: plan.c.map(([a, b, t]) => [r3(a), r3(b), t]) } : {}),
    ...(plan.h?.length ? { h: plan.h } : {}),
    ...(plan.hc?.length ? { hc: plan.hc } : {}),
    ...(plan.hs?.length ? { hs: plan.hs } : {}),
    ...(plan.cl?.length ? { cl: plan.cl } : {})
  })
}

/** 解码缓存：预览和导出可能同时在画两条不同的效果条，留两份 */
const planCache = new Map<string, MtPlan | null>()

export function decodeMotionTalkPlan(raw: unknown): MtPlan | null {
  if (typeof raw !== 'string' || !raw.trim()) return null
  if (planCache.has(raw)) return planCache.get(raw) ?? null
  let out: MtPlan | null = null
  try {
    const p = JSON.parse(raw) as Record<string, unknown>
    if (p && Array.isArray(p.s)) {
      const states: MtState[] = []
      for (const item of p.s) {
        if (!item || typeof item !== 'object') continue
        const o = item as Record<string, unknown>
        const t = fin(o.t)
        const k = MT_KINDS.find((x) => x === o.k)
        if (t === null || !k) continue
        const mg = MT_MG_KINDS.find((x) => x === o.mg)
        const sh = MT_SHAPES.find((x) => x === o.sh)
        const fb = faceBoxOf(o.fb)
        states.push({
          t: Math.max(0, t),
          k,
          ly: typeof o.ly === 'string' ? o.ly : '',
          ...(typeof o.lb === 'string' && o.lb.trim() ? { lb: o.lb.slice(0, 40) } : {}),
          ...(cleanText(o.tx) ? { tx: cleanText(o.tx) } : {}),
          ...(cleanList(o.w) ? { w: cleanList(o.w) } : {}),
          ...(typeof o.m === 'string' && o.m ? { m: o.m } : {}),
          ...(idList(o.mx) ? { mx: idList(o.mx) } : {}),
          ...(o.fit === 'contain' || o.fit === 'cover' ? { fit: o.fit } : {}),
          ...(mg ? { mg } : {}),
          ...(cleanText(o.n, 120) ? { n: cleanText(o.n, 120) } : {}),
          ...(sh ? { sh } : {}),
          ...(fb ? { fb } : {}),
          ...(typeof o.fc === 'string' && o.fc ? { fc: o.fc } : {})
        })
      }
      states.sort((a, b) => a.t - b.t)
      const cues: MtCue[] = []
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
        ...(idList(p.h) ? { h: idList(p.h) } : {}),
        ...(idList(p.hc) ? { hc: idList(p.hc) } : {}),
        ...(idList(p.hs) ? { hs: idList(p.hs) } : {}),
        ...(idList(p.cl) ? { cl: idList(p.cl) } : {})
      }
    }
  } catch {
    out = null
  }
  while (planCache.size >= 2) planCache.delete(planCache.keys().next().value as string)
  planCache.set(raw, out)
  return out
}

// ── 版式表 ───────────────────────────────────────────────────────────

export type MtRect = { x: number; y: number; w: number; h: number }
export type MtAnchor = 'tl' | 't' | 'tr' | 'l' | 'c' | 'r' | 'bl' | 'b' | 'br'
/** 画面比例的框 */
export type MtFrac = { x: number; y: number; w: number; h: number }
/** 按短边算大小的框：w / h / m（离画面边的距离）/ dx / dy 都按短边算 */
export type MtAnch = { at: MtAnchor; w: number; h: number; m: number; dx: number; dy: number }
export type MtBox = MtFrac | MtAnch

/**
 * 内容格：role = 放什么（any 什么都行；media 素材优先；text 文字优先）
 * - full 素材铺满整个画面（在主画面下面）；bleed 素材贴边铺满这一格（不加圆角框）
 * - panel 文字下面垫一块底板（盖在素材 / 主画面上时）；scrim 文字下面压一道暗渐变、字是白的
 * - framed 这一格是浮在主画面上的小窗（投影 + 白边）；circle 素材裁成圆
 */
export type MtSlot = {
  box: MtBox
  role: 'any' | 'media' | 'text'
  full?: boolean
  bleed?: boolean
  panel?: boolean
  scrim?: boolean
  framed?: boolean
  circle?: boolean
}

/** 版式能装哪几种内容：one 一份；mt 素材 + 文字；tt 重点句 + 关键词 */
export type MtHold = 'one' | 'mt' | 'tt'

export type MtLayout = {
  id: string
  /** 编号：1–30 基础，31–50 混合 */
  no: number
  name: string
  family: MtFamily
  /** 自动挑版式时优先的画幅：p 竖屏 / l 横屏 / any 都行（点名时哪种画幅都能用） */
  orient: 'p' | 'l' | 'any'
  holds: readonly MtHold[]
  /** 主画面：框、形状、圆形在框里靠哪边、是不是浮起来的窗（投影 + 描边）、取景（0 = 按人脸推近，1 = 整个画面铺满） */
  host: { box: MtBox; shape: MtShape; align: MtAnchor; framed: boolean; body: number }
  slots: readonly MtSlot[]
  sub: MtBox
  layer: 'split' | 'over' | 'under'
}

const F = (x: number, y: number, w: number, h: number): MtFrac => ({ x, y, w, h })
const A = (at: MtAnchor, w: number, h: number, m = 0.05, dx = 0, dy = 0): MtAnch => ({ at, w, h, m, dx, dy })
const FULL = F(0, 0, 1, 1)
const anyS = (box: MtBox, extra: Partial<MtSlot> = {}): MtSlot => ({ box, role: 'any', ...extra })
const mediaS = (box: MtBox, extra: Partial<MtSlot> = {}): MtSlot => ({ box, role: 'media', ...extra })
const textS = (box: MtBox, extra: Partial<MtSlot> = {}): MtSlot => ({ box, role: 'text', ...extra })
const H = (box: MtBox, shape: MtShape, o: { align?: MtAnchor; framed?: boolean; body?: number } = {}): MtLayout['host'] => ({
  box,
  shape,
  align: o.align ?? 'c',
  framed: o.framed ?? false,
  body: o.body ?? 0
})

type Def = Omit<MtLayout, 'no' | 'holds' | 'layer'> & { holds?: readonly MtHold[]; layer?: MtLayout['layer'] }
const ONE: readonly MtHold[] = ['one']
const MT: readonly MtHold[] = ['mt']
const TT: readonly MtHold[] = ['tt']
const ONE_MT: readonly MtHold[] = ['one', 'mt']

const DEFS: Def[] = [
  // ── 基础 1：全屏 ──
  { id: 'full', name: '全屏主画面', family: 'full', orient: 'any', host: H(FULL, 'rect', { body: 1 }), slots: [], sub: F(0.06, 0.82, 0.88, 0.09), holds: [] },
  // ── 基础 2–7：上下分屏 ──
  { id: 'bottom-half', name: '下半屏主画面·上方展示', family: 'stack', orient: 'any', host: H(F(0, 0.5, 1, 0.5), 'rect', { body: 0.3 }), slots: [anyS(F(0.06, 0.06, 0.88, 0.38))], sub: F(0.06, 0.86, 0.88, 0.08) },
  { id: 'bottom-big', name: '下方大主画面·上方横幅', family: 'stack', orient: 'any', host: H(F(0, 0.36, 1, 0.64), 'rect', { body: 0.5 }), slots: [anyS(F(0.06, 0.05, 0.88, 0.26))], sub: F(0.06, 0.87, 0.88, 0.08) },
  { id: 'bottom-card', name: '下方圆角主画面·上方展示', family: 'stack', orient: 'any', host: H(F(0.05, 0.48, 0.9, 0.47), 'round', { framed: true, body: 0.2 }), slots: [anyS(F(0.07, 0.06, 0.86, 0.37))], sub: F(0.08, 0.85, 0.84, 0.08) },
  { id: 'top-half', name: '上半屏主画面·下方展示', family: 'stack', orient: 'any', host: H(F(0, 0, 1, 0.5), 'rect', { body: 0.3 }), slots: [anyS(F(0.06, 0.54, 0.88, 0.31))], sub: F(0.06, 0.87, 0.88, 0.08) },
  { id: 'top-big', name: '上方大主画面·下方横幅', family: 'stack', orient: 'any', host: H(F(0, 0, 1, 0.64), 'rect', { body: 0.5 }), slots: [anyS(F(0.06, 0.67, 0.88, 0.19))], sub: F(0.06, 0.88, 0.88, 0.08) },
  { id: 'top-card', name: '上方圆角主画面·下方展示', family: 'stack', orient: 'any', host: H(F(0.05, 0.05, 0.9, 0.47), 'round', { framed: true, body: 0.2 }), slots: [anyS(F(0.07, 0.56, 0.86, 0.29))], sub: F(0.06, 0.87, 0.88, 0.08) },
  // ── 基础 8–11：中间主画面 ──
  { id: 'mid-media-top', name: '中间主画面·上素材下文字', family: 'band', orient: 'p', host: H(F(0, 0.33, 1, 0.36), 'rect', { body: 0.3 }), slots: [mediaS(F(0.05, 0.04, 0.9, 0.27)), textS(F(0.07, 0.72, 0.86, 0.17))], sub: F(0.06, 0.6, 0.88, 0.07), holds: MT },
  { id: 'mid-text-top', name: '中间主画面·上文字下素材', family: 'band', orient: 'p', host: H(F(0, 0.3, 1, 0.36), 'rect', { body: 0.3 }), slots: [textS(F(0.07, 0.05, 0.86, 0.21)), mediaS(F(0.05, 0.69, 0.9, 0.27))], sub: F(0.06, 0.57, 0.88, 0.07), holds: MT },
  { id: 'mid-band', name: '中间横条主画面·上方文字', family: 'band', orient: 'any', host: H(F(0, 0.34, 1, 0.42), 'rect', { body: 0.3 }), slots: [anyS(F(0.07, 0.06, 0.86, 0.24))], sub: F(0.06, 0.8, 0.88, 0.09) },
  { id: 'mid-sandwich', name: '中间圆角主画面·上句子下关键词', family: 'band', orient: 'p', host: H(F(0.06, 0.31, 0.88, 0.4), 'round', { framed: true, body: 0.2 }), slots: [textS(F(0.07, 0.05, 0.86, 0.23)), textS(F(0.07, 0.75, 0.86, 0.14))], sub: F(0.08, 0.62, 0.84, 0.07), holds: TT },
  // ── 基础 12–17：左右分屏 ──
  { id: 'left-half', name: '左半屏主画面·右侧展示', family: 'side', orient: 'l', host: H(F(0, 0, 0.5, 1), 'rect', { body: 0.3 }), slots: [anyS(F(0.54, 0.08, 0.42, 0.72))], sub: F(0.53, 0.84, 0.44, 0.1) },
  { id: 'right-half', name: '右半屏主画面·左侧展示', family: 'side', orient: 'l', host: H(F(0.5, 0, 0.5, 1), 'rect', { body: 0.3 }), slots: [anyS(F(0.04, 0.08, 0.42, 0.72))], sub: F(0.03, 0.84, 0.44, 0.1) },
  { id: 'left-narrow', name: '左侧竖条主画面·右侧大展示', family: 'side', orient: 'l', host: H(F(0, 0, 0.36, 1), 'rect', { body: 0.2 }), slots: [anyS(F(0.4, 0.07, 0.56, 0.74))], sub: F(0.39, 0.84, 0.58, 0.1) },
  { id: 'right-narrow', name: '右侧竖条主画面·左侧大展示', family: 'side', orient: 'l', host: H(F(0.64, 0, 0.36, 1), 'rect', { body: 0.2 }), slots: [anyS(F(0.04, 0.07, 0.56, 0.74))], sub: F(0.03, 0.84, 0.58, 0.1) },
  { id: 'left-card', name: '左侧圆角竖窗·右侧展示', family: 'side', orient: 'any', host: H(F(0.04, 0.06, 0.42, 0.88), 'round', { framed: true, body: 0.2 }), slots: [anyS(F(0.5, 0.08, 0.46, 0.72))], sub: F(0.49, 0.84, 0.48, 0.1) },
  { id: 'right-card', name: '右侧圆角竖窗·左侧展示', family: 'side', orient: 'any', host: H(F(0.54, 0.06, 0.42, 0.88), 'round', { framed: true, body: 0.2 }), slots: [anyS(F(0.04, 0.08, 0.46, 0.72))], sub: F(0.03, 0.84, 0.48, 0.1) },
  // ── 基础 18–23：圆形 / 异形主画面 ──
  { id: 'circle-top', name: '上方圆形主画面·下方展示', family: 'shape', orient: 'any', host: H(F(0.1, 0.04, 0.8, 0.42), 'circle', { framed: true }), slots: [anyS(F(0.07, 0.5, 0.86, 0.35))], sub: F(0.06, 0.87, 0.88, 0.08) },
  { id: 'circle-bottom', name: '下方圆形主画面·上方展示', family: 'shape', orient: 'any', host: H(F(0.1, 0.46, 0.8, 0.41), 'circle', { framed: true }), slots: [anyS(F(0.07, 0.05, 0.86, 0.38))], sub: F(0.06, 0.89, 0.88, 0.08) },
  { id: 'circle-left', name: '左侧圆形主画面·右侧展示', family: 'shape', orient: 'l', host: H(F(0.03, 0.08, 0.44, 0.84), 'circle', { framed: true }), slots: [anyS(F(0.52, 0.1, 0.44, 0.68))], sub: F(0.5, 0.82, 0.46, 0.1) },
  { id: 'circle-right', name: '右侧圆形主画面·左侧展示', family: 'shape', orient: 'l', host: H(F(0.53, 0.08, 0.44, 0.84), 'circle', { framed: true }), slots: [anyS(F(0.04, 0.1, 0.44, 0.68))], sub: F(0.04, 0.82, 0.46, 0.1) },
  { id: 'arch-bottom', name: '下方拱门主画面·上方展示', family: 'shape', orient: 'p', host: H(F(0.14, 0.44, 0.72, 0.56), 'arch', { framed: true, body: 0.2 }), slots: [anyS(F(0.07, 0.05, 0.86, 0.36))], sub: F(0.17, 0.87, 0.66, 0.08) },
  { id: 'capsule-right', name: '右侧胶囊竖窗·左侧展示', family: 'shape', orient: 'p', host: H(F(0.6, 0.06, 0.34, 0.88), 'capsule', { framed: true, body: 0.2 }), slots: [anyS(F(0.05, 0.1, 0.5, 0.66))], sub: F(0.04, 0.8, 0.52, 0.1) },
  // ── 基础 24–30：小窗叠加（素材 / 文字在下层，主画面小窗在上层） ──
  { id: 'pip-circle-br', name: '右下圆形小窗·整屏素材', family: 'pip', orient: 'any', layer: 'over', holds: ONE_MT, host: H(A('br', 0.38, 0.38), 'circle', { framed: true }), slots: [mediaS(FULL, { full: true }), textS(F(0.07, 0.08, 0.86, 0.36), { panel: true })], sub: F(0.05, 0.78, 0.5, 0.1) },
  { id: 'pip-circle-bl', name: '左下圆形小窗·整屏素材', family: 'pip', orient: 'any', layer: 'over', holds: ONE_MT, host: H(A('bl', 0.38, 0.38), 'circle', { framed: true }), slots: [mediaS(FULL, { full: true }), textS(F(0.07, 0.08, 0.86, 0.36), { panel: true })], sub: F(0.45, 0.78, 0.5, 0.1) },
  { id: 'pip-circle-tr', name: '右上圆形小窗·整屏素材', family: 'pip', orient: 'any', layer: 'over', holds: ONE_MT, host: H(A('tr', 0.34, 0.34), 'circle', { framed: true }), slots: [mediaS(FULL, { full: true }), textS(F(0.07, 0.56, 0.86, 0.24), { panel: true })], sub: F(0.06, 0.86, 0.88, 0.08) },
  { id: 'pip-circle-tl', name: '左上圆形小窗·整屏素材', family: 'pip', orient: 'any', layer: 'over', holds: ONE_MT, host: H(A('tl', 0.34, 0.34), 'circle', { framed: true }), slots: [mediaS(FULL, { full: true }), textS(F(0.07, 0.56, 0.86, 0.24), { panel: true })], sub: F(0.06, 0.86, 0.88, 0.08) },
  { id: 'pip-rect-br', name: '右下矩形小窗·整屏素材', family: 'pip', orient: 'any', layer: 'over', holds: ONE_MT, host: H(A('br', 0.36, 0.5), 'round', { framed: true, body: 0.2 }), slots: [mediaS(FULL, { full: true }), textS(F(0.07, 0.08, 0.86, 0.34), { panel: true })], sub: F(0.05, 0.78, 0.5, 0.1) },
  { id: 'pip-rect-tl', name: '左上矩形小窗·整屏素材', family: 'pip', orient: 'any', layer: 'over', holds: ONE_MT, host: H(A('tl', 0.36, 0.5), 'round', { framed: true, body: 0.2 }), slots: [mediaS(FULL, { full: true }), textS(F(0.07, 0.6, 0.86, 0.22), { panel: true })], sub: F(0.06, 0.86, 0.88, 0.08) },
  { id: 'pip-circle-b', name: '底部居中圆形小窗·整屏素材', family: 'pip', orient: 'any', layer: 'over', holds: ONE_MT, host: H(A('b', 0.32, 0.32, 0.04), 'circle', { framed: true }), slots: [mediaS(FULL, { full: true }), textS(F(0.07, 0.07, 0.86, 0.4), { panel: true })], sub: A('b', 0.9, 0.09, 0.4) },
  // ── 混合 31–50 ──
  { id: 'mix-seam-circle', name: '上素材·下文字·接缝圆窗', family: 'mix', orient: 'p', layer: 'over', holds: ONE_MT, host: H(A('c', 0.36, 0.36, 0), 'circle', { framed: true }), slots: [mediaS(F(0, 0, 1, 0.5), { bleed: true }), textS(F(0.07, 0.7, 0.86, 0.17))], sub: F(0.06, 0.89, 0.88, 0.08) },
  { id: 'mix-lr-seam', name: '左素材·右文字·底部接缝圆窗', family: 'mix', orient: 'l', layer: 'over', holds: ONE_MT, host: H(A('b', 0.3, 0.3, 0.05), 'circle', { framed: true }), slots: [mediaS(F(0, 0, 0.5, 1), { bleed: true }), textS(F(0.56, 0.08, 0.4, 0.5))], sub: F(0.66, 0.66, 0.3, 0.1) },
  { id: 'mix-l-br', name: 'L形·上素材·左下文字·右下主画面', family: 'mix', orient: 'p', holds: MT, host: H(F(0.5, 0.53, 0.47, 0.44), 'round', { framed: true, body: 0.2 }), slots: [mediaS(F(0, 0, 1, 0.5), { bleed: true }), textS(F(0.05, 0.55, 0.41, 0.34))], sub: F(0.05, 0.9, 0.41, 0.07) },
  { id: 'mix-l-bl', name: 'L形·上素材·右下文字·左下主画面', family: 'mix', orient: 'p', holds: MT, host: H(F(0.03, 0.53, 0.47, 0.44), 'round', { framed: true, body: 0.2 }), slots: [mediaS(F(0, 0, 1, 0.5), { bleed: true }), textS(F(0.54, 0.55, 0.41, 0.34))], sub: F(0.54, 0.9, 0.41, 0.07) },
  { id: 'mix-l-tr', name: 'L形·右上主画面·左上文字·下素材', family: 'mix', orient: 'p', holds: MT, host: H(F(0.5, 0.03, 0.47, 0.44), 'round', { framed: true, body: 0.2 }), slots: [textS(F(0.05, 0.06, 0.41, 0.38)), mediaS(F(0, 0.5, 1, 0.5), { bleed: true })], sub: F(0.06, 0.88, 0.88, 0.08) },
  { id: 'mix-l-tl', name: 'L形·左上主画面·右上文字·下素材', family: 'mix', orient: 'p', holds: MT, host: H(F(0.03, 0.03, 0.47, 0.44), 'round', { framed: true, body: 0.2 }), slots: [textS(F(0.54, 0.06, 0.41, 0.38)), mediaS(F(0, 0.5, 1, 0.5), { bleed: true })], sub: F(0.06, 0.88, 0.88, 0.08) },
  { id: 'mix-top-host-split', name: '上主画面·下左文字右素材', family: 'mix', orient: 'any', holds: MT, host: H(F(0, 0, 1, 0.5), 'rect', { body: 0.3 }), slots: [textS(F(0.05, 0.55, 0.42, 0.31)), mediaS(F(0.51, 0.55, 0.45, 0.31))], sub: F(0.06, 0.88, 0.88, 0.08) },
  { id: 'mix-bottom-host-split', name: '下主画面·上左素材右文字', family: 'mix', orient: 'any', holds: MT, host: H(F(0, 0.5, 1, 0.5), 'rect', { body: 0.3 }), slots: [mediaS(F(0.04, 0.05, 0.45, 0.38)), textS(F(0.53, 0.06, 0.43, 0.36))], sub: F(0.06, 0.86, 0.88, 0.08) },
  { id: 'mix-left-host-stack', name: '左主画面·右上素材右下文字', family: 'mix', orient: 'l', holds: MT, host: H(F(0, 0, 0.46, 1), 'rect', { body: 0.3 }), slots: [mediaS(F(0.5, 0.04, 0.46, 0.46)), textS(F(0.51, 0.54, 0.45, 0.28))], sub: F(0.5, 0.85, 0.46, 0.1) },
  { id: 'mix-right-host-stack', name: '右主画面·左上素材左下文字', family: 'mix', orient: 'l', holds: MT, host: H(F(0.54, 0, 0.46, 1), 'rect', { body: 0.3 }), slots: [mediaS(F(0.04, 0.04, 0.46, 0.46)), textS(F(0.04, 0.54, 0.45, 0.28))], sub: F(0.04, 0.85, 0.46, 0.1) },
  { id: 'mix-full-side-list', name: '整屏素材·左上圆窗·右侧文字栏', family: 'mix', orient: 'any', layer: 'over', holds: ONE_MT, host: H(A('tl', 0.3, 0.3), 'circle', { framed: true }), slots: [mediaS(FULL, { full: true }), textS(F(0.55, 0.1, 0.4, 0.6), { panel: true })], sub: F(0.05, 0.82, 0.9, 0.08) },
  { id: 'mix-full-band-host', name: '整屏素材·下方横条主画面·上方文字', family: 'mix', orient: 'any', layer: 'over', holds: ONE_MT, host: H(F(0.04, 0.6, 0.92, 0.25), 'round', { framed: true, body: 0.4 }), slots: [mediaS(FULL, { full: true }), textS(F(0.06, 0.07, 0.88, 0.3), { panel: true })], sub: F(0.06, 0.88, 0.88, 0.08) },
  { id: 'mix-card-text-circle', name: '上素材卡·右下文字·左下圆形主画面', family: 'mix', orient: 'any', holds: MT, host: H(A('bl', 0.32, 0.32), 'circle', { framed: true }), slots: [mediaS(F(0.05, 0.04, 0.9, 0.42)), textS(F(0.38, 0.5, 0.57, 0.3))], sub: F(0.38, 0.83, 0.57, 0.1) },
  { id: 'mix-dual-window', name: '双窗并排·上方文字', family: 'mix', orient: 'any', holds: MT, host: H(F(0.04, 0.33, 0.44, 0.42), 'round', { framed: true, body: 0.2 }), slots: [textS(F(0.07, 0.06, 0.86, 0.22)), mediaS(F(0.52, 0.33, 0.44, 0.42))], sub: F(0.06, 0.8, 0.88, 0.09) },
  { id: 'mix-host-full-media-win', name: '主画面整屏·右上素材小窗', family: 'mix', orient: 'any', layer: 'under', holds: ONE, host: H(FULL, 'rect', { body: 1 }), slots: [anyS(A('tr', 0.48, 0.36), { framed: true, panel: true })], sub: F(0.06, 0.82, 0.88, 0.09) },
  { id: 'mix-host-full-scrim', name: '主画面整屏·上方压暗大字', family: 'mix', orient: 'any', layer: 'under', holds: ONE, host: H(FULL, 'rect', { body: 1 }), slots: [textS(F(0.07, 0.07, 0.86, 0.3), { scrim: true })], sub: F(0.06, 0.82, 0.88, 0.09) },
  { id: 'mix-quad', name: '田字格·左上主画面·右上素材·下方文字', family: 'mix', orient: 'any', holds: MT, host: H(F(0, 0, 0.5, 0.5), 'rect', { body: 0.3 }), slots: [mediaS(F(0.5, 0, 0.5, 0.5), { bleed: true }), textS(F(0.06, 0.55, 0.88, 0.3))], sub: F(0.06, 0.88, 0.88, 0.08) },
  { id: 'mix-center-circle', name: '中心圆形主画面·上文字·下素材', family: 'mix', orient: 'any', holds: MT, host: H(F(0.2, 0.27, 0.6, 0.36), 'circle', { framed: true }), slots: [textS(F(0.07, 0.04, 0.86, 0.2)), mediaS(F(0.05, 0.7, 0.9, 0.26))], sub: F(0.06, 0.635, 0.88, 0.055) },
  { id: 'mix-full-side-capsule', name: '整屏素材·左侧文字·右侧胶囊主画面', family: 'mix', orient: 'any', layer: 'over', holds: ONE_MT, host: H(F(0.61, 0.08, 0.34, 0.84), 'capsule', { framed: true, body: 0.2 }), slots: [mediaS(FULL, { full: true }), textS(F(0.05, 0.12, 0.5, 0.5), { panel: true })], sub: F(0.05, 0.78, 0.52, 0.1) },
  { id: 'mix-twin-circles', name: '双圆·主画面圆 + 素材圆·上方文字', family: 'mix', orient: 'any', holds: MT, host: H(F(0.04, 0.38, 0.44, 0.4), 'circle', { framed: true }), slots: [textS(F(0.07, 0.06, 0.86, 0.26)), mediaS(F(0.52, 0.38, 0.44, 0.4), { circle: true })], sub: F(0.06, 0.84, 0.88, 0.09) }
]

export const MT_LAYOUTS: readonly MtLayout[] = DEFS.map((d, i) => ({
  ...d,
  no: i + 1,
  holds: d.holds ?? ONE,
  layer: d.layer ?? 'split'
}))

const LAYOUT_BY_ID = new Map(MT_LAYOUTS.map((l) => [l.id, l]))

/** 版式 id 或编号（"12"、"#12"、"no12"）都认 */
export function motionLayout(ref: string | number | undefined): MtLayout | undefined {
  if (ref === undefined || ref === null) return undefined
  const s = String(ref).trim()
  const byId = LAYOUT_BY_ID.get(s)
  if (byId) return byId
  const m = /^(?:#|no\.?|NO\.?)?\s*(\d{1,2})$/.exec(s)
  if (m) return MT_LAYOUTS[Number(m[1]) - 1]
  return undefined
}

export const isMixLayout = (l: MtLayout): boolean => l.no > 30

// ── 几何 ─────────────────────────────────────────────────────────────

export type MtCorner = { rx: number; ry: number }
/** 主画面的遮罩：外框 + 四角椭圆半径（左上、右上、右下、左下）。所有形状都用这一种表示，切换时逐项插值 */
export type MtHostGeom = MtRect & { r: [MtCorner, MtCorner, MtCorner, MtCorner]; shape: MtShape }
export type MtSlotGeom = MtRect & Omit<MtSlot, 'box'>

export type MtGeom = {
  layout: MtLayout
  S: number
  hostSlot: MtRect
  host: MtHostGeom
  slots: MtSlotGeom[]
  sub: MtRect
}

const isAnch = (b: MtBox): b is MtAnch => 'at' in b

export function boxRect(W: number, H: number, b: MtBox): MtRect {
  if (!isAnch(b)) return { x: b.x * W, y: b.y * H, w: b.w * W, h: b.h * H }
  const S = Math.max(1, Math.min(W, H))
  const w = b.w * S
  const h = b.h * S
  const m = b.m * S
  const horiz = b.at === 'tl' || b.at === 'l' || b.at === 'bl' ? 'l' : b.at === 'tr' || b.at === 'r' || b.at === 'br' ? 'r' : 'c'
  const vert = b.at === 'tl' || b.at === 't' || b.at === 'tr' ? 't' : b.at === 'bl' || b.at === 'b' || b.at === 'br' ? 'b' : 'c'
  const x = horiz === 'l' ? m : horiz === 'r' ? W - w - m : (W - w) / 2
  const y = vert === 't' ? m : vert === 'b' ? H - h - m : (H - h) / 2
  return { x: x + b.dx * S, y: y + b.dy * S, w, h }
}

/** 形状放进框：圆按 align 靠边（直径 = 框的短边）；其余铺满框。roundK = 圆角大小的倍数（效果条上可调） */
export function hostShapeIn(slot: MtRect, shape: MtShape, align: MtAnchor, S: number, roundK = 1): MtHostGeom {
  const c = (rx: number, ry = rx): MtCorner => ({ rx, ry })
  if (shape === 'circle') {
    const d = Math.min(slot.w, slot.h)
    const left = align === 'l' || align === 'tl' || align === 'bl'
    const right = align === 'r' || align === 'tr' || align === 'br'
    const top = align === 't' || align === 'tl' || align === 'tr'
    const bottom = align === 'b' || align === 'bl' || align === 'br'
    const x = left ? slot.x : right ? slot.x + slot.w - d : slot.x + (slot.w - d) / 2
    const y = top ? slot.y : bottom ? slot.y + slot.h - d : slot.y + (slot.h - d) / 2
    const k = c(d / 2)
    return { x, y, w: d, h: d, r: [k, k, k, k], shape }
  }
  if (shape === 'oval') {
    const k = c(slot.w / 2, slot.h / 2)
    return { ...slot, r: [k, k, k, k], shape }
  }
  if (shape === 'capsule') {
    const k = c(Math.min(slot.w, slot.h) / 2)
    return { ...slot, r: [k, k, k, k], shape }
  }
  const small = Math.max(0, Math.min(S * 0.035 * roundK, slot.w / 4, slot.h / 4))
  if (shape === 'arch') {
    const top = c(slot.w / 2, Math.min(slot.w / 2, slot.h / 2))
    const sc = c(small)
    return { ...slot, r: [top, top, sc, sc], shape }
  }
  if (shape === 'round') {
    const k = c(small)
    return { ...slot, r: [k, k, k, k], shape }
  }
  const z = c(0)
  return { ...slot, r: [z, z, z, z], shape }
}

export function motionGeom(W: number, H: number, state: Pick<MtState, 'ly' | 'sh'>, roundK = 1): MtGeom {
  const layout = motionLayout(state.ly) ?? (MT_LAYOUTS[0] as MtLayout)
  const S = Math.max(1, Math.min(W, H))
  const reading = W / H < 0.8 && (layout.id === 'mix-l-br' || layout.id === 'mix-l-bl')
  const isRight = layout.id === 'mix-l-br'
  const verticalStack = W / H < 0.8 && (layout.id === 'bottom-card' || layout.id === 'bottom-half')
  const hostSlot = reading ? boxRect(W, H, F(isRight ? 0.51 : 0.045, 0.606, 0.445, 0.339))
    : verticalStack ? boxRect(W, H, layout.id === 'bottom-half' ? F(0, 0.55, 1, 0.45) : F(0.055, 0.557, 0.89, 0.396))
      : boxRect(W, H, layout.host.box)
  // 整屏的主画面改形状没有意义（会露出四角的底），只有窗口能换形状
  const fullHost = hostSlot.w >= W - 1 && hostSlot.h >= H - 1
  const shape = !fullHost && state.sh ? state.sh : layout.host.shape
  const host = hostShapeIn(hostSlot, shape, layout.host.align, S, roundK)
  const slots = layout.slots.map((s, index): MtSlotGeom => {
    const { box, ...rest } = s
    const slot = verticalStack ? F(0.06, 0.041, 0.88, 0.381)
      : !reading ? box : index === 0 ? F(0, 0, 1, 0.491)
      : F(isRight ? 0.043 : 0.535, 0.615, 0.42, 0.305)
    return { ...boxRect(W, H, slot), ...rest }
  })
  const sub = reading ? F(0.045, 0.502, 0.91, 0.088)
    : verticalStack ? F(0.045, 0.435, 0.91, 0.098) : layout.sub
  return { layout, S, hostSlot, host, slots, sub: boxRect(W, H, sub) }
}

// ── 内容放进哪一格 ───────────────────────────────────────────────────

export type MtPart = 'media' | 'text' | 'chips'
export type MtPlaced = {
  media?: MtSlotGeom
  text?: MtSlotGeom
  chips?: MtSlotGeom
  /** 素材格下面带一行说明（素材 + 文字但版式只有一格） */
  caption: boolean
  /** 关键词没有自己的格：和重点句挤在同一格（句子在上、关键词在下） */
  chipsShare: boolean
  /** 版式里放不下、没画的内容 */
  dropped: MtPart[]
  /** 空着、看得出来的格（不算整屏素材格和叠在素材上的文字底板：那两种空着就是露出下面） */
  empty: number
}

/** 这一段有哪几份内容：主内容排第一 */
export function statePartsOf(state: Pick<MtState, 'k' | 'm' | 'tx' | 'w'>): MtPart[] {
  if (state.k === 'host') return []
  if (state.k === 'media') return state.tx || state.w?.length ? ['media', 'text'] : ['media']
  const out: MtPart[] = ['text']
  if (state.m) out.push('media')
  if (state.k === 'sentence' && state.w?.length) out.push('chips')
  return out
}

/**
 * 内容进格：主内容先挑；素材优先进 media 格，其次 any，最后 text 格；文字优先进 text 格，其次 any，
 * 最后不铺满的 media 格；关键词（重点句的第二份）只进文字格。放不下的记进 dropped（素材 + 文字放不下时文字改成素材下面的说明）。
 */
export function placeParts(state: Pick<MtState, 'k' | 'm' | 'tx' | 'w'>, geom: MtGeom): MtPlaced {
  const free = [...geom.slots]
  const take = (order: Array<(s: MtSlotGeom) => boolean>): MtSlotGeom | undefined => {
    for (const ok of order) {
      const i = free.findIndex(ok)
      if (i >= 0) return free.splice(i, 1)[0]
    }
    return undefined
  }
  const out: MtPlaced = { caption: false, chipsShare: false, dropped: [], empty: 0 }
  for (const part of statePartsOf(state)) {
    if (part === 'media') {
      const s = take([(x) => x.role === 'media', (x) => x.role === 'any', (x) => x.role === 'text' && !x.scrim])
      if (s) out.media = s
      else out.dropped.push('media')
    } else if (part === 'text') {
      const s = take([(x) => x.role === 'text', (x) => x.role === 'any', (x) => x.role === 'media' && !x.full && !x.circle])
      if (s) out.text = s
      else if (state.k === 'media' && state.tx) out.caption = true
      else out.dropped.push('text')
    } else {
      const s = take([(x) => x.role === 'text', (x) => x.role === 'any' && !x.framed])
      if (s) out.chips = s
      else if (out.text) out.chipsShare = true
      else out.dropped.push('chips')
    }
  }
  out.empty = free.filter((s) => !s.full && !s.panel).length
  return out
}

/** 这个版式装得下这一段的内容吗（一份 / 素材 + 文字 / 重点句 + 关键词） */
export function holdOf(state: Pick<MtState, 'k' | 'm' | 'tx' | 'w'>): MtHold | 'none' {
  const parts = statePartsOf(state)
  if (!parts.length) return 'none'
  if (parts.includes('media') && parts.includes('text')) return 'mt'
  if (parts.includes('chips')) return 'tt'
  return 'one'
}

// ── 时间：哪个状态、切换走到哪 ─────────────────────────────────────────

const EPS = 1e-3
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))

export type MtEase = 'smooth' | 'spring' | 'snap'
export const MT_EASES: ReadonlyArray<readonly [MtEase, string]> = [
  ['smooth', '平滑'],
  ['spring', '弹性（略过头再回来）'],
  ['snap', '快进慢停']
]

export function easeOf(kind: string): (t: number) => number {
  if (kind === 'spring') {
    return (t: number): number => {
      const x = clamp01(t)
      const c1 = 1.25
      const p = x - 1
      return 1 + (c1 + 1) * p * p * p + c1 * p * p
    }
  }
  if (kind === 'snap') return (t: number): number => (t >= 1 ? 1 : 1 - 2 ** (-9 * clamp01(t)))
  return (t: number): number => {
    const x = clamp01(t)
    return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
  }
}

export function motionStateIndexAt(plan: Pick<MtPlan, 's'>, time: number): number {
  let idx = 0
  for (let i = 0; i < plan.s.length; i += 1) {
    if (plan.s[i].t <= time + EPS) idx = i
    else break
  }
  return idx
}

/**
 * 切换的分段（相对新状态开始，秒；T = 切换时长，状态很短时按比例压缩）：
 * 旧内容 [0, 0.3T] 淡出 → 主画面 [0.12T, 0.8T] 移动变形 → 0.72T 起新内容进场（从腾出来的那一侧出来）。
 */
export type MtPhase = { T: number; outEnd: number; moveStart: number; moveEnd: number; inStart: number }

export function motionPhaseOf(plan: Pick<MtPlan, 's'>, i: number, trans: number): MtPhase {
  const s = plan.s[i]
  const next = plan.s[i + 1]
  const prev = plan.s[i - 1]
  const own = next ? next.t - s.t : Infinity
  const before = prev ? s.t - prev.t : Infinity
  const T = Math.max(0.12, Math.min(trans, own * 0.45, before * 0.6))
  return { T, outEnd: 0.3 * T, moveStart: 0.12 * T, moveEnd: 0.8 * T, inStart: 0.72 * T }
}

const lerpRect = (a: MtRect, b: MtRect, t: number): MtRect => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) })

export function lerpHost(a: MtHostGeom, b: MtHostGeom, t: number): MtHostGeom {
  const c = (i: number): MtCorner => ({ rx: Math.max(0, lerp(a.r[i].rx, b.r[i].rx, t)), ry: Math.max(0, lerp(a.r[i].ry, b.r[i].ry, t)) })
  const r = lerpRect(a, b, t)
  return { ...r, w: Math.max(1, r.w), h: Math.max(1, r.h), r: [c(0), c(1), c(2), c(3)], shape: t < 0.5 ? a.shape : b.shape }
}

export type MtFrame = {
  /** 这一刻的主画面遮罩 / 主画面格 / 字幕位置（切换中是插值） */
  host: MtHostGeom
  hostSlot: MtRect
  sub: MtRect
  /** 浮窗程度 0..1（投影 + 描边跟着它淡入淡出） */
  framed: number
  /** 取景：0 = 按人脸推近，1 = 整个画面铺满 */
  body: number
  /** 主画面移动进度 0..1（停稳 = 1） */
  move: number
  /** 这一刻主画面垫在内容下面（垫底版式） */
  under: boolean
  cur: { index: number; state: MtState; geom: MtGeom; age: number; since: number; dur: number }
  /** 同一展示窗换图时保持旧图做底，下一张从透明叠至不透明。 */
  mediaMix?: number
  /** 正在淡出的上一个状态（alpha > 0 才有） */
  prev?: { index: number; state: MtState; geom: MtGeom; alpha: number; age: number; since: number; dur: number }
}

/** 这一刻的版面（画法和自检都用它）。第一个状态从效果条开头直接在位（内容 0.12 秒后进场） */
export function motionFrameAt(W: number, H: number, plan: Pick<MtPlan, 's'>, time: number, trans = 0.55, ease = 'smooth', roundK = 1, total = Infinity): MtFrame | null {
  if (!plan.s.length) return null
  const i = motionStateIndexAt(plan, time)
  const state = plan.s[i] as MtState
  const geom = motionGeom(W, H, state, roundK)
  const since = time - state.t
  const durOf = (k: number): number => {
    const next = plan.s[k + 1]
    const end = next ? next.t : Number.isFinite(total) ? total : plan.s[k].t + 6
    return Math.max(0.1, end - plan.s[k].t)
  }
  const framedOf = (g: MtGeom): number => (g.layout.host.framed ? 1 : 0)
  if (i === 0) {
    return {
      host: geom.host,
      hostSlot: geom.hostSlot,
      sub: geom.sub,
      framed: framedOf(geom),
      body: geom.layout.host.body,
      move: 1,
      under: geom.layout.layer === 'under',
      cur: { index: 0, state, geom, age: since - 0.12, since, dur: durOf(0) }
    }
  }
  const ph = motionPhaseOf(plan, i, trans)
  const pState = plan.s[i - 1] as MtState
  const pGeom = motionGeom(W, H, pState, roundK)
  const raw = (since - ph.moveStart) / Math.max(1e-3, ph.moveEnd - ph.moveStart)
  const move = since >= ph.moveEnd ? 1 : easeOf(ease)(raw)
  const lin = clamp01(move)
  const continuous = !!pState.m && !!state.m && pState.ly === state.ly && pState.sh === state.sh
  // The original media track supplies an extra 0.3T + 0.1s for this handoff.
  const handoff = Math.min(0.24, 0.3 * ph.T + 0.065)
  const fraction = clamp01(since / handoff)
  const mediaMix = fraction * fraction * (3 - 2 * fraction)
  const outA = continuous ? 1 - mediaMix : 1 - clamp01(since / Math.max(1e-3, ph.outEnd))
  const prevPh = motionPhaseOf(plan, i - 1, trans)
  return {
    host: lerpHost(pGeom.host, geom.host, move),
    hostSlot: lerpRect(pGeom.hostSlot, geom.hostSlot, move),
    sub: lerpRect(pGeom.sub, geom.sub, lin),
    framed: lerp(framedOf(pGeom), framedOf(geom), lin),
    body: lerp(pGeom.layout.host.body, geom.layout.host.body, lin),
    move: lin,
    under: (lin < 0.5 ? pGeom : geom).layout.layer === 'under',
    ...(continuous ? { mediaMix } : {}),
    cur: { index: i, state, geom, age: since - (continuous ? handoff * 0.3 : ph.inStart), since, dur: durOf(i) },
    ...(outA > (continuous ? 0 : 1e-3)
      ? { prev: { index: i - 1, state: pState, geom: pGeom, alpha: outA * outA, age: time - pState.t - (i - 1 === 0 ? 0.12 : prevPh.inStart), since: time - pState.t, dur: durOf(i - 1) } }
      : {})
  }
}

/** 这一刻在说的字幕（没有 = null）；淡入 / 淡出各 0.08 秒 */
export function motionCueAt(plan: Pick<MtPlan, 'c'>, time: number): { text: string; alpha: number } | null {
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
  return { text, alpha: Math.min(1, clamp01((time - a) / fade + 0.35), clamp01((b - time) / fade + 0.35)) }
}

// ── 自动挑版式 ───────────────────────────────────────────────────────

export type MtPickHint = {
  hold: MtHold | 'none'
  /** 主内容 */
  kind: MtKind
  /** 点名的版式（认不出就自动挑） */
  want?: string
  /** 输入主画面宽高比，窄条形窗口不能以裁掉头顶为代价铺满。 */
  hostAspect?: number
  /** 素材宽高比（挑格子宽高比最接近的） */
  aspect?: number
  /** 清单 / 关键词的项数（多的不进窄格） */
  items?: number
}

/** 主画面在哪：上 / 下 / 左 / 右 / 中 / 角 / 整屏（相邻两段尽量换位置） */
function hostPos(l: MtLayout): string {
  const r = boxRect(1080, 1920, l.host.box)
  if (r.w >= 1079 && r.h >= 1919) return 'full'
  const cx = (r.x + r.w / 2) / 1080
  const cy = (r.y + r.h / 2) / 1920
  const h = cx < 0.36 ? 'l' : cx > 0.64 ? 'r' : 'c'
  const v = cy < 0.36 ? 't' : cy > 0.64 ? 'b' : 'c'
  return `${v}${h}`
}

/** 文字为主时先轮分区版式，素材为主时先轮「整屏素材 + 小窗」 */
const TEXT_FAMILY_ORDER: readonly MtFamily[] = ['stack', 'shape', 'band', 'side', 'mix', 'pip']
const MEDIA_FAMILY_ORDER: readonly MtFamily[] = ['pip', 'stack', 'mix', 'shape', 'side', 'band']

/** 按分组轮流排的候选（同一组的版式不会连着出来） */
function interleave(list: MtLayout[], order: readonly MtFamily[]): MtLayout[] {
  const groups = order.map((f) => list.filter((l) => l.family === f)).filter((g) => g.length)
  const out: MtLayout[] = []
  for (let i = 0; out.length < list.length; i += 1) for (const g of groups) if (g[i]) out.push(g[i])
  return out
}

/** 只放一份内容时这个版式会不会空出一块看得见的格（两格分区版式只放文字 → 素材那块空着） */
function leavesHole(l: MtLayout, mediaFirst: boolean): boolean {
  const g = motionGeom(1080, 1920, { ly: l.id })
  return placeParts(mediaFirst ? { k: 'media' } : { k: 'sentence' }, g).empty > 0
}

function slotAspectFor(l: MtLayout, W: number, H: number, part: 'media' | 'text'): number {
  const g = motionGeom(W, H, { ly: l.id })
  const placed = placeParts(part === 'media' ? { k: 'media' } : { k: 'sentence' }, g)
  const s = part === 'media' ? placed.media : placed.text
  return s ? s.w / Math.max(1, s.h) : 1
}

/**
 * 每段挑一个版式：点名的照用；host = 全屏；其余按内容（一份 / 素材 + 文字 / 重点句 + 关键词）从能装下的版式里轮着挑，
 * 优先合这个画幅的（横屏多用左右、竖屏多用上下），同一组演示保持人物位置，换内容时优先小幅移动；
 * 素材在前三个候选里挑格子宽高比最接近素材的。families = 只用这几组（不给 = 全部）。
 */
export function pickMotionLayouts(hints: MtPickHint[], W: number, H: number, families?: readonly MtFamily[], prefer?: readonly string[]): string[] {
  const ratio = W / Math.max(1, H)
  const orient: 'p' | 'l' | 'sq' = ratio < 0.8 ? 'p' : ratio > 1.25 ? 'l' : 'sq'
  const fam = families?.length ? new Set(families) : null
  const pools = new Map<string, MtLayout[]>()
  const poolOf = (hold: MtHold, kind: MtKind): MtLayout[] => {
    const mediaFirst = kind === 'media'
    const key = `${hold}|${mediaFirst ? 'm' : 't'}`
    const hit = pools.get(key)
    if (hit) return hit
    const allowed = (l: MtLayout): boolean => l.family !== 'full' && (!fam || fam.has(l.family))
    // 重点句 + 关键词：两格文字版式不多，单格分区版式也行（关键词挤在句子下面）
    const base =
      hold === 'tt'
        ? [...MT_LAYOUTS.filter((l) => allowed(l) && l.holds.includes('tt')), ...MT_LAYOUTS.filter((l) => allowed(l) && l.holds.includes('one') && l.layer === 'split' && l.slots.length === 1)]
        : MT_LAYOUTS.filter((l) => allowed(l) && l.holds.includes(hold) && (hold !== 'one' || !leavesHole(l, mediaFirst)))
    const fitsOrient = base.filter((l) => l.orient === 'any' || orient === 'sq' || l.orient === orient)
    const list = fitsOrient.length ? fitsOrient : base
    const ordered = hold === 'tt' ? list : interleave(list, mediaFirst ? MEDIA_FAMILY_ORDER : TEXT_FAMILY_ORDER)
    pools.set(key, ordered)
    return ordered
  }
  const out: string[] = []
  const used = new Map<string, number>()
  const preferred = new Set(prefer?.map(id => motionLayout(id)?.id))
  const middle = (h: MtRect) => [(h.x + h.w / 2) / W, (h.y + h.h / 2) / H] as const
  const geometries = new Map<string, MtGeom>()
  const geom = (l: MtLayout) => {
    let value = geometries.get(l.id)
    if (!value) { value = motionGeom(W, H, { ly: l.id }); geometries.set(l.id, value) }
    return value
  }
  for (const [index, h] of hints.entries()) {
    const wanted = h.want ? motionLayout(h.want) : undefined
    if (wanted) { out.push(wanted.id); continue }
    if (h.hold === 'none' || h.kind === 'host') { out.push('full'); continue }
    const options = poolOf(h.hold, h.kind)
    const pool = options.length ? options : poolOf('one', h.kind)
    if (!pool.length) { out.push(orient === 'l' ? 'right-half' : 'bottom-half'); continue }
    const prev = index ? motionLayout(out[index - 1]) : undefined
    const previous = hints[index - 1]
    const media = h.kind === 'media' || h.hold === 'mt'
    const continuing = prev && (h.kind === 'media' || h.kind === 'mg') &&
      previous?.kind === h.kind && previous.hold === h.hold
    if (continuing && pool.includes(prev) && !leavesHole(prev, media) && h.hold === 'one') {
      out.push(prev.id)
      continue
    }
    if (continuing && pool.includes(prev) && h.hold === 'mt') { out.push(prev.id); continue }
    const hostAspect = h.hostAspect || W / H
    const score = (l: MtLayout, order: number) => {
      const g = geom(l)
      const r = g.host
      const aspect = r.w / Math.max(1, r.h)
      // With cover-fit a face grows proportionally to slotAspect / sourceAspect.
      // Prefer a compatible window even if a visual theme suggests a wide ribbon.
      const excess = Math.max(0, aspect / hostAspect - 1.28)
      let cost = 5.2 * excess + Math.min(0.4, 0.055 * order) +
        Math.min(0.9, (used.get(l.id) ?? 0) * 0.32) - (preferred.has(l.id) ? 0.48 : 0)
      if (orient === 'p') {
        if (media && h.hold === 'mt') cost += /^mix-l-b[lr]$/.test(l.id) ? -3.2 : 1.1
        if (!media && l.family === 'stack' && r.y > H * 0.2) cost -= 0.4
        if (!media && h.kind !== 'host' && h.hold !== 'mt') {
          if (l.id === 'bottom-card' || l.id === 'bottom-half') cost -= 1.7
          if (l.family === 'pip') cost += 1.45
        }
        if (media && middle(r)[1] < 0.42) cost += 0.76
      } else if (orient === 'l') {
        if (!media && l.family === 'side') cost -= 0.95
        if (media && h.hold === 'mt' && /^mix-(left|right)-host-stack$/.test(l.id)) cost -= 1.63
        if (r.h < H * 0.44 && r.w > W * 0.72) cost += 1.5
      }
      if (h.aspect && media) {
        const dest = g.slots.find(t => t.role === 'media') ?? g.slots[0]
        if (dest) cost += Math.min(1.6, Math.abs(Math.log(dest.w / Math.max(1, dest.h) / h.aspect))) * 0.9
      }
      if ((h.items ?? 0) >= 5 && slotAspectFor(l, W, H, 'text') > 4.5) cost += 3
      if (prev && prev.id !== 'full') {
        const [x,y] = middle(r), [oldX,oldY] = middle(geom(prev).host)
        cost += Math.hypot(x - oldX, y - oldY) * 2.35
        if (hostPos(l) === hostPos(prev)) cost -= 0.17
        if (prev.id === l.id) cost += 0.65
      }
      return cost
    }
    let pick = pool[0]!, best = Infinity
    for (const [order,l] of pool.entries()) {
      const value = score(l, order)
      if (value < best) { pick = l; best = value }
    }
    used.set(pick.id, (used.get(pick.id) ?? 0) + 1)
    out.push(pick.id)
  }
  return out
}

// ── 自检：格子不出画面、内容格互不重叠、主画面不压内容 ──────────────────

export type MtLayoutIssue = { layout: string; what: string }

const inter = (a: MtRect, b: MtRect, gap: number): boolean =>
  a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap

/** 圆 / 椭圆 / 胶囊和矩形相交（按四角椭圆近似：只在角上挖掉） */
function hostHits(h: MtHostGeom, r: MtRect, gap: number): boolean {
  if (!inter(h, r, gap)) return false
  // 矩形（外扩 gap）里离主画面中心最近的点，看它在不在遮罩形状里
  const px = Math.max(r.x - gap, Math.min(h.x + h.w / 2, r.x + r.w + gap))
  const py = Math.max(r.y - gap, Math.min(h.y + h.h / 2, r.y + r.h + gap))
  const corners: Array<[number, number, MtCorner, number, number]> = [
    [h.x, h.y, h.r[0], 1, 1],
    [h.x + h.w, h.y, h.r[1], -1, 1],
    [h.x + h.w, h.y + h.h, h.r[2], -1, -1],
    [h.x, h.y + h.h, h.r[3], 1, -1]
  ]
  if (px < h.x || px > h.x + h.w || py < h.y || py > h.y + h.h) return false
  for (const [x0, y0, c, sx, sy] of corners) {
    const ex = x0 + sx * c.rx
    const ey = y0 + sy * c.ry
    const inCornerBox = (sx > 0 ? px < ex : px > ex) && (sy > 0 ? py < ey : py > ey)
    if (inCornerBox && c.rx > 0 && c.ry > 0) {
      const dx = (px - ex) / c.rx
      const dy = (py - ey) / c.ry
      return dx * dx + dy * dy <= 1
    }
  }
  return true
}

/**
 * 给自检脚本用：每个版式在这个画幅下
 * - 主画面、内容格、字幕都在画面里；
 * - 不铺满的内容格两两不重叠；
 * - 分区版式主画面不压内容格；叠加版式主画面不压文字格和字幕；
 * - 字幕不压内容格（贴边铺的素材格除外）；
 * - 内容格宽高都 ≥ 0.12 短边、字幕高 ≥ 0.05 短边。
 */
export function motionLayoutIssues(W: number, H: number, gapFrac = 0.008): MtLayoutIssue[] {
  const out: MtLayoutIssue[] = []
  const S = Math.min(W, H)
  const gap = S * gapFrac
  const inside = (r: MtRect): boolean => r.x >= -1 && r.y >= -1 && r.x + r.w <= W + 1 && r.y + r.h <= H + 1
  for (const l of MT_LAYOUTS) {
    const g = motionGeom(W, H, { ly: l.id })
    const add = (what: string): void => {
      out.push({ layout: `${l.no}.${l.id}`, what })
    }
    if (!inside(g.host)) add('主画面出了画面')
    if (!inside(g.sub)) add('字幕出了画面')
    if (g.sub.h < S * 0.05) add('字幕太矮')
    const cells = g.slots.filter((s) => !s.full)
    cells.forEach((s, i) => {
      if (!inside(s)) add(`第 ${i + 1} 格出了画面`)
      if (s.w < S * 0.12 || s.h < S * 0.12) add(`第 ${i + 1} 格太小（${Math.round(s.w)}×${Math.round(s.h)}）`)
      cells.slice(i + 1).forEach((o, j) => {
        if (inter(s, o, -gap)) add(`第 ${i + 1} 格和第 ${i + j + 2} 格重叠`)
      })
      const textLike = s.role !== 'media'
      if (l.layer === 'split' && hostHits(g.host, s, s.bleed ? -1 : gap)) add(`主画面压到第 ${i + 1} 格`)
      if (l.layer === 'over' && textLike && hostHits(g.host, s, gap)) add(`小窗压到文字格（第 ${i + 1} 格）`)
      if (!s.bleed && inter(g.sub, s, 0)) add(`字幕压到第 ${i + 1} 格`)
    })
    if (l.layer === 'over' && hostHits(g.host, g.sub, gap)) add('小窗压到字幕')
  }
  return out
}
