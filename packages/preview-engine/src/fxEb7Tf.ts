/**
 * 三维动效 风格18「3D 科技金融卡」：一份画法，三个地方用 ——
 * - 动效窗口「3D 科技金融卡」十一类：eb7t-<id>（motionLib/eb7t.ts，带音效；只画卡片，参数「放在哪」+「底」）；
 * - 视频效果窗口「三维动效 · 3D 科技金融卡」：fx-eb7t-<id>（拿下面的口播画面，按参数「版式」画舞台、主画面和卡片），
 *   底板 fx-eb7t-base（两张卡之间只有主画面时：主画面怎么摆 + 舞台）；
 * - 编排工具 包装真人口播：每 1–3 句一张卡、一个版式。
 * 3D 底层在 fxEb7TfKit.ts，舞台 fxEb7TfStage.ts，版式 fxEb7TfLayout.ts，卡片按类分文件 fxEb7Tf<类>.ts，logo 在 fxEb7TfLogo.ts。
 */
import type { MotionAssetDef, MotionCategory } from './motion'
import type { MotionParamDef, MotionParamValue, MotionValues } from './motionParams'
import type { MotionSoundCue } from './motionSound'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { motion, type M } from './motionLib/kit'
import { C, I, R, Sel, T, timeOf } from './fxWgKit'
import { TF_LOGO_OPTIONS } from './fxEb7TfLogo'
import { paintStage, TF_STAGES } from './fxEb7TfStage'
import { baseParams, layoutParams, layoutParamsOf, paintHostOnly, paintLayout, TF_LAYOUTS, type TfFront, type TfLayCat, type TfLayout } from './fxEb7TfLayout'
import { APPEAR_OPTIONS, drawTfCard, EXIT_OPTIONS, familyAccent, rollNum, slab, STAGE_COLOR, TF_APPEAR, TF_EXIT, TF_ZONES, tfRegion, txt, txtW, type Box, type TfCard, type TfCat, type TfFamily, type TfFit, type TfUse } from './fxEb7TfKit'
import { CHIP_CARDS } from './fxEb7TfChip'
import { MEM_CARDS } from './fxEb7TfMem'
import { PC_CARDS } from './fxEb7TfPc'
import { PC2_CARDS } from './fxEb7TfPc2'
import { AI_CARDS } from './fxEb7TfAi'
import { ORG_CARDS } from './fxEb7TfOrg'
import { COMMON_CARDS } from './fxEb7TfCommon'
import { CAP_CARDS } from './fxEb7TfCap'
import { REPORT_CARDS } from './fxEb7TfReport'
import { FLOW_CARDS } from './fxEb7TfFlow'
import { FLOW2_CARDS } from './fxEb7TfFlow2'
import { SHARE_CARDS } from './fxEb7TfShare'
import { MACRO_CARDS } from './fxEb7TfMacro'

export type { TfCat as Eb7tCat, TfFamily as Eb7tFamily } from './fxEb7TfKit'

/** 动效窗口的分类（id 就是 MotionCategory）、中文名、什么时候用 */
export const EB7T_CATS: Record<TfCat, { id: MotionCategory; cn: string; family: TfFamily; desc: string }> = {
  'tf-chip': { id: 'tf-chip', cn: '芯片与算力', family: 'tech', desc: 'GPU、CPU、晶圆、制程、算力、数据中心、功耗' },
  'tf-mem': { id: 'tf-mem', cn: '内存与存储', family: 'tech', desc: 'DRAM、HBM、闪存、硬盘、带宽、容量、KV 缓存、显存' },
  'tf-pc': { id: 'tf-pc', cn: '电脑与硬件', family: 'tech', desc: '主机、主板、CPU 流水线、二进制、计算机发展、摩尔定律' },
  'tf-ai': { id: 'tf-ai', cn: 'AI 与模型', family: 'tech', desc: '神经网络、token、参数量、训练、聊天、模型家族、用户增长' },
  'tf-org': { id: 'tf-org', cn: '公司与人物', family: 'tech', desc: 'logo、总部、创始人、时间线、年份、发布会、两家对决' },
  'tf-cap': { id: 'tf-cap', cn: '市值与股价', family: 'fin', desc: '市值对比、万亿台阶、K 线、报价、涨了多少倍、排名' },
  'tf-report': { id: 'tf-report', cn: '财报与营收', family: 'fin', desc: '季度营收、业务构成、毛利率、同比、资本开支、研发投入' },
  'tf-flow': { id: 'tf-flow', cn: '资金与投资', family: 'fin', desc: '融资轮次、估值、资金流向、投资人、上市、股权结构' },
  'tf-share': { id: 'tf-share', cn: '份额与竞争', family: 'fin', desc: '市场份额、护城河、供应链、价格暴涨、供需、行业周期' },
  'tf-macro': { id: 'tf-macro', cn: '时间与宏观', family: 'fin', desc: '年份刻度、复利、泡沫、利率、日历、倒计时、当年 vs 现在' },
  'tf-common': { id: 'tf-common', cn: '片头 · 章节 · 结尾', family: 'common', desc: '片头大标题、章节门牌、结尾关注卡' }
}
const CAT_ORDER: TfCat[] = ['tf-chip', 'tf-mem', 'tf-pc', 'tf-ai', 'tf-org', 'tf-cap', 'tf-report', 'tf-flow', 'tf-share', 'tf-macro', 'tf-common']

// ── 公共参数（按卡片的 uses 拼，用不上的不往面板上摆） ─────────────────

function commonParams(card: TfCard): MotionParamDef[] {
  const [a1, a2] = familyAccent(card.family)
  const d = card.defaults ?? {}
  const dn = (k: string, v: number): number => (typeof d[k] === 'number' ? (d[k] as number) : v)
  const ds = (k: string, v: string): string => (typeof d[k] === 'string' ? (d[k] as string) : v)
  const uses = new Set<TfUse>(card.uses ?? [])
  const out: MotionParamDef[] = [
    Sel('look', '卡面', 'look', ds('look', 'dark'), [
      ['dark', '深空玻璃'],
      ['light', '白瓷'],
      ['glass', '冷玻璃（透出背后）']
    ]),
    C('accent', '主色', ds('accent', a1)),
    C('accent2', '辅色', ds('accent2', a2))
  ]
  if (uses.has('updown')) {
    out.push(Sel('updown', '涨跌配色', 'look', ds('updown', 'cn'), [
      ['cn', '红涨绿跌（国内）'],
      ['us', '绿涨红跌（海外）']
    ]))
  }
  if (uses.has('logo')) {
    out.push(Sel('logo', 'logo', 'look', ds('logo', 'none'), TF_LOGO_OPTIONS), { ...I('logoImg', '自己的 logo 图'), material: false, when: [{ key: 'logo', is: ['custom'] }] })
  }
  out.push(
    R('textScale', '字号倍数', 'text', 0.7, 1.5, 0.05, dn('textScale', 1)),
    R('yaw', '朝向（正 = 朝画面中间转）', 'look', -40, 40, 1, dn('yaw', 16), '°'),
    R('pitch', '俯仰（正 = 上沿往后倒）', 'look', -30, 40, 1, dn('pitch', 10), '°'),
    R('thick', '卡片厚度', 'look', 0, 0.15, 0.005, dn('thick', 0.05)),
    R('chamfer', '切角大小', 'look', 0, 0.15, 0.005, dn('chamfer', 0.05)),
    R('glow', '边缘光', 'look', 0, 1.5, 0.05, dn('glow', 0.7)),
    R('grid', '卡面网格纹', 'look', 0, 1, 0.05, dn('grid', 0.5)),
    R('shadow', '投影', 'look', 0, 1, 0.05, dn('shadow', 0.6)),
    Sel('appear', '出现方式', 'anim', ds('appear', 'swing'), APPEAR_OPTIONS),
    R('appearSec', '出现用时', 'anim', 0.2, 2, 0.05, dn('appearSec', 0.7), '秒'),
    R('delay', '出现前等待', 'anim', 0, 2, 0.05, dn('delay', 0), '秒'),
    R('drift', '落点后悠动幅度', 'anim', 0, 10, 0.5, dn('drift', 3), '°'),
    { ...R('driftSec', '悠动一个来回', 'anim', 2, 12, 0.5, dn('driftSec', 6), '秒'), when: [{ key: 'drift', not: [0] }] },
    Sel('exit', '离场方式', 'anim', ds('exit', 'tilt'), EXIT_OPTIONS),
    R('exitSec', '离场用时', 'anim', 0.15, 1.5, 0.05, dn('exitSec', 0.4), '秒')
  )
  // 景深：有前后几层的卡（爆炸图、机柜、神经网络…）后面几层虚化；卡片自己用 x.dof(远近) 写进 blur
  if (uses.has('dof')) out.push(R('dof', '景深（后面几层虚化）', 'look', 0, 1, 0.05, dn('dof', 0.5)))
  return out
}

/** 动效版另有：放在哪、底（透明 / 整屏舞台）、舞台样式；隐藏的人脸框 avoid */
function motionExtras(card: TfCard): MotionParamDef[] {
  const onStage = [{ key: 'bg', is: ['stage'] as MotionParamValue[] }]
  return [
    Sel('zone', '放在哪', 'transform', 'auto', TF_ZONES),
    { ...T('avoid', '避开的区域（人脸）', ''), group: 'transform', hidden: true },
    Sel('bg', '底', 'look', card.alpha ? 'none' : 'stage', [
      ['none', '透明（叠在口播上）'],
      ['stage', '整屏舞台（自带背景）']
    ]),
    { ...Sel('stage', '舞台样式', 'look', 'grid', TF_STAGES), when: onStage },
    { ...C('stageColor', '舞台底色', STAGE_COLOR[card.family]), when: onStage },
    { ...R('stageFlow', '舞台流动速度', 'anim', 0, 3, 0.1, 1), when: [...onStage, { key: 'stage', not: ['plain'] }] }
  ]
}

export type Eb7tDesign = {
  id: string
  cn: string
  cat: TfCat
  family: TfFamily
  sec: number
  still: number
  fit: TfFit
  tags: string[]
  note: string
  /** 视频效果版默认版式 */
  layout: string
  uses: TfUse[]
  sounds: MotionSoundCue[]
  /** 内容 + 公共参数（不含放在哪 / 版式） */
  params: MotionParamDef[]
  motionParams: MotionParamDef[]
  effectParams: MotionParamDef[]
}

/** 每类一个文件（tf-pc、tf-flow 各拆成前后两个文件，两批卡片分开画）；EB7T_DESIGNS 再按 CAT_ORDER 排 */
const CARDS: TfCard[] = [
  ...CHIP_CARDS, ...MEM_CARDS, ...PC_CARDS, ...PC2_CARDS, ...AI_CARDS, ...ORG_CARDS, ...COMMON_CARDS,
  ...CAP_CARDS, ...REPORT_CARDS, ...FLOW_CARDS, ...FLOW2_CARDS, ...SHARE_CARDS, ...MACRO_CARDS
]
const CARD_BY_ID = new Map(CARDS.map((c) => [c.id, c]))

/** 全部卡片（按类排；参数已拼好） */
export const EB7T_DESIGNS: ReadonlyArray<Eb7tDesign> = CAT_ORDER.flatMap((cat) =>
  CARDS.filter((c) => c.cat === cat).map((c) => {
    const params = [...c.params, ...commonParams(c)]
    const layout = c.layout ?? 'pip-corner'
    return {
      id: c.id, cn: c.cn, cat: c.cat, family: c.family, sec: c.sec, still: c.still, fit: c.fit, tags: c.tags, note: c.note,
      layout, uses: c.uses ?? [], sounds: c.sounds,
      params,
      motionParams: [...params, ...motionExtras(c)],
      effectParams: [...params, ...layoutParams(layout, c.family)]
    }
  })
)
const DESIGN_BY_ID = new Map(EB7T_DESIGNS.map((d) => [d.id, d]))
export const eb7tDesign = (id: string): Eb7tDesign | undefined => DESIGN_BY_ID.get(id.replace(/^(fx-)?eb7t-/, ''))

/**
 * 版式表（工具自动挑版式用）：fit = 适合哪类卡，needsHost = 要下面的口播画面，
 * front = 前后（host 主画面压在卡片上 / card 卡片压在主画面上 / side 并排），morph = 能接力（相邻两段都是时主画面直接移过去，见 prevLayout），
 * effect = 视频效果窗口里这一种版式的独立效果
 */
export const EB7T_LAYOUTS: ReadonlyArray<{ id: string; cn: string; cat: TfLayCat; desc: string; fit: TfFit[]; needsHost: boolean; front: TfFront; morph: boolean; note: string; effect: string }> = TF_LAYOUTS.map((l) => ({
  id: l.id, cn: l.cn, cat: l.cat, desc: l.desc, fit: l.fit, needsHost: l.needsHost, front: l.front, morph: l.morph, note: l.note, effect: `fx-eb7t-lay-${l.id}`
}))
/** 出现方式和离场方式 */
export const EB7T_APPEARS: ReadonlyArray<{ id: string; cn: string; kind: 'appear' | 'exit'; sec: number }> = [
  ...Object.entries(TF_APPEAR).map(([id, m]) => ({ id, cn: m.cn, kind: 'appear' as const, sec: m.sec })),
  ...Object.entries(TF_EXIT).map(([id, m]) => ({ id, cn: m.cn, kind: 'exit' as const, sec: m.sec }))
]

const defaultsOf = (params: MotionParamDef[]): MotionValues => Object.fromEntries(params.map((p) => [p.key, p.default]))
const strV = (v: MotionValues, k: string, d: string): string => (typeof v[k] === 'string' && v[k] ? String(v[k]) : d)

// ── 动效窗口：eb7t-<id> ─────────────────────────────────────────────

function drawMotionCard(card: TfCard, m: M): void {
  const { c, w: W, h: H, v } = m
  const [a1, a2] = familyAccent(card.family)
  if (m.s('bg', card.alpha ? 'none' : 'stage') === 'stage') {
    paintStage(c, W, H, m.s('stage', 'grid'), { color: m.s('stageColor', STAGE_COLOR[card.family]) || STAGE_COLOR[card.family], accent: m.s('accent', a1) || a1, accent2: m.s('accent2', a2) || a2, flow: m.n('stageFlow', 1), t: m.t })
  }
  drawTfCard(card, c, W, H, tfRegion(m.s('zone', 'auto'), W, H, m.s('avoid', '')), v, m.t, m.D)
}

export const EB7T_MOTIONS: MotionAssetDef[] = EB7T_DESIGNS.map((d) => {
  const card = CARD_BY_ID.get(d.id) as TfCard
  return {
    ...motion({
      id: `eb7t-${d.id}`,
      name: `3D 科技金融卡·${EB7T_CATS[d.cat].cn}·${d.cn}`,
      cat: EB7T_CATS[d.cat].id,
      sec: d.sec,
      note: d.note,
      params: d.motionParams,
      build: d.still,
      exit: 0.4,
      exitMode: 'self',
      draw: (m) => drawMotionCard(card, m)
    }),
    sounds: d.sounds
  }
})

// ── 视频效果窗口：fx-eb7t-<id>、fx-eb7t-base ─────────────────────────

const BASE_ID = 'fx-eb7t-base'
const [BASE_A1, BASE_A2] = familyAccent('tech')
const BASE_PARAMS = baseParams('common', BASE_A1, BASE_A2)

// ── 版式效果 fx-eb7t-lay-<版式>：这一种版式 + 一张通用标题卡 ─────────────

/** 通用标题卡：小标签胶囊、大标题、主色短线、副标题、大数字（滚动到位）；哪一块的字空着就不画那一块 */
const TITLE_CARD: TfCard = {
  id: 'lay-title', cn: '通用标题卡', cat: 'tf-common', family: 'common', sec: 6, still: 1.2, aspect: [1, 2.4], alpha: true, fit: 'any',
  tags: [], note: '', params: [], sounds: [],
  draw: (x) => {
    const { fw, fh, root, pal } = x
    slab(x, root, fw, fh, (g, w, h) => {
      const pad = Math.min(w, h) * 0.08
      const kicker = x.s('kicker', '').trim()
      const title = x.s('title', '').trim()
      const sub = x.s('sub', '').trim()
      const value = x.s('value', '').trim()
      const ts = Math.min(h * (value ? 0.15 : 0.19), w * 0.085)
      let y = pad
      if (kicker) {
        const ks = ts * 0.42
        const kw = txtW(g, kicker, { size: ks, weight: 800 }) + ks * 1.3
        const ph = ks * 1.6
        const r = ph / 2
        g.save()
        g.fillStyle = pal.acc
        g.beginPath()
        g.moveTo(pad + r, y)
        g.lineTo(pad + kw - r, y)
        g.arc(pad + kw - r, y + r, r, -Math.PI / 2, Math.PI / 2)
        g.lineTo(pad + r, y + ph)
        g.arc(pad + r, y + r, r, Math.PI / 2, Math.PI * 1.5)
        g.closePath()
        g.fill()
        g.restore()
        txt(g, kicker, pad + ks * 0.65, y + ks * 0.8, { size: ks, weight: 800, color: '#05070C', bg: pal.acc, maxW: w - pad * 2 })
        y += ks * 2.3
      }
      if (title) {
        txt(g, title, pad, y + ts * 0.6, { size: ts, weight: 900, color: pal.ink, maxW: w - pad * 2 })
        y += ts * 1.3
      }
      // 主色长线 + 辅色短线；右下角辅色角标
      const kb = x.k(0.2, 0.6)
      const bh = Math.max(2, ts * 0.09)
      g.save()
      g.fillStyle = pal.acc
      g.fillRect(pad, y, ts * 1.6 * kb, bh)
      g.fillStyle = pal.acc2
      g.fillRect(pad + ts * 1.75, y, ts * 0.7 * kb, bh)
      const cs = Math.min(w, h) * 0.12
      g.lineWidth = Math.max(2, cs * 0.12)
      g.strokeStyle = pal.acc2
      g.beginPath()
      g.moveTo(w - pad, h - pad - cs * kb)
      g.lineTo(w - pad, h - pad)
      g.lineTo(w - pad - cs * kb, h - pad)
      g.stroke()
      g.restore()
      y += ts * 0.4
      if (sub) {
        txt(g, sub, pad, y + ts * 0.3, { size: ts * 0.48, weight: 500, color: pal.sub, maxW: w - pad * 2 })
        y += ts * 0.8
      }
      if (value) {
        const vs = Math.max(ts * 0.6, Math.min(h - y - pad, h * 0.34, w * 0.2))
        txt(g, rollNum(value, x.k(0.3, 0.9)), pad, h - pad - vs * 0.55, { size: vs, weight: 900, fam: 'num', color: pal.accInk, maxW: w - pad * 2 })
      }
    })
  }
}
const TITLE_COMMON = commonParams(TITLE_CARD)
const layId = (l: TfLayout): string => `fx-eb7t-lay-${l.id}`
function titleParams(l: TfLayout, i: number): MotionParamDef[] {
  return [
    T('kicker', '小标签（空 = 不画）', `版式 ${String(i + 1).padStart(2, '0')}`),
    T('title', '标题（空 = 不画）', l.cn),
    T('sub', '副标题（空 = 不画）', '三维动效 · 3D 科技金融卡'),
    T('value', '大数字（空 = 不画）', '')
  ]
}
/** 35 条版式效果的说明（面板上没有说明栏，工具 / 技能读这里） */
export const EB7T_LAY_EFFECTS: ReadonlyArray<{ id: string; layout: string; cn: string; note: string }> = TF_LAYOUTS.map((l) => ({ id: layId(l), layout: l.id, cn: l.cn, note: l.note }))

export const EB7T_EFFECT_ASSETS: Eb3EffectDef[] = [
  ...EB7T_DESIGNS.map((d) => ({
    id: `fx-eb7t-${d.id}`,
    name: `三维动效·3D 科技金融卡·${EB7T_CATS[d.cat].cn}·${d.cn}`,
    category: 'eb3' as const,
    durationFrames: Math.round(d.sec * 30),
    params: d.effectParams
  })),
  ...TF_LAYOUTS.map((l, i) => ({
    id: layId(l),
    name: `三维动效·3D 科技金融卡·版式·${l.cn}`,
    category: 'eb3' as const,
    durationFrames: 180,
    params: [...titleParams(l, i), ...TITLE_COMMON, ...layoutParamsOf(l.id, 'common')]
  })),
  { id: BASE_ID, name: '三维动效·3D 科技金融卡·主画面底板', category: 'eb3', durationFrames: 150, params: BASE_PARAMS }
]
export const EB7T_IDS: ReadonlySet<string> = new Set(EB7T_EFFECT_ASSETS.map((d) => d.id))
const EFFECT_DEFAULTS = new Map(EB7T_EFFECT_ASSETS.map((d) => [d.id, defaultsOf(d.params)]))

type Src = CanvasImageSource & { width: number; height: number }

/** 卡片效果：快照下面的口播 → 版式（舞台 + 主画面 + 卡片）。lay 不写 = 参数「版式」 */
function paintCardEffect(c: CanvasRenderingContext2D, W: number, H: number, card: TfCard, v: MotionValues, t: number, D: number, snap: Src | null, box: Box, face?: Box, clipId?: string, lay?: string): void {
  const [a1, a2] = familyAccent(card.family)
  const id = lay ?? strV(v, 'layout', card.layout ?? 'pip-corner')
  paintLayout(c, W, H, id, v, t, D, { family: card.family, accent: strV(v, 'accent', a1), accent2: strV(v, 'accent2', a2), snap, box, face, clipId }, (g, Rg, ct, cD, o) => {
    drawTfCard(card, g, W, H, Rg, v, ct, cD, o)
  })
}

const cardPainter = (card: TfCard): Eb3Painter => (work, ctx, box, item, v0, tools) => {
  const id = `fx-eb7t-${card.id}`
  const v = { ...(EFFECT_DEFAULTS.get(id) ?? {}), ...v0 }
  const W = work.width
  const H = work.height
  const t = timeOf(item)
  const D = Math.max(0.3, item.duration ?? card.sec)
  const snap = tools.snapshot('eb7t-host', work)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  paintCardEffect(ctx, W, H, card, v, t, D, snap, box, item.face, item.clipId)
  ctx.restore()
}

const basePainter: Eb3Painter = (work, ctx, box, item, v0, tools) => {
  const v = { ...(EFFECT_DEFAULTS.get(BASE_ID) ?? {}), ...v0 }
  const snap = tools.snapshot('eb7t-host', work)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  paintHostOnly(ctx, work.width, work.height, v, timeOf(item), { family: 'common', accent: strV(v, 'accent', BASE_A1), accent2: strV(v, 'accent2', BASE_A2), snap, box, face: item.face, clipId: item.clipId })
  ctx.restore()
}

const layPainter = (l: TfLayout): Eb3Painter => (work, ctx, box, item, v0, tools) => {
  const v = { ...(EFFECT_DEFAULTS.get(layId(l)) ?? {}), ...v0 }
  const W = work.width
  const H = work.height
  const snap = tools.snapshot('eb7t-host', work)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  paintCardEffect(ctx, W, H, TITLE_CARD, v, timeOf(item), Math.max(0.3, item.duration ?? TITLE_CARD.sec), snap, box, item.face, item.clipId, l.id)
  ctx.restore()
}

export const EB7T_PAINTERS: Record<string, Eb3Painter> = {
  ...Object.fromEntries(CARDS.map((c) => [`fx-eb7t-${c.id}`, cardPainter(c)])),
  ...Object.fromEntries(TF_LAYOUTS.map((l) => [layId(l), layPainter(l)])),
  [BASE_ID]: basePainter
}

/** 审核脚本 / 缩略图用：直接画一帧卡片效果 / 版式效果 / 底板（snap = 这一帧的口播画面，铺满画布的那张） */
export function paintEb7tEffectFrame(c: CanvasRenderingContext2D, W: number, H: number, id: string, v0: MotionValues, t: number, D: number, snap: Src | null, clipId = 'review'): boolean {
  const key = id.replace(/^(fx-)?eb7t-/, '')
  const full: Box = { x: 0, y: 0, w: W, h: H }
  if (key === 'base') {
    const v = { ...(EFFECT_DEFAULTS.get(BASE_ID) ?? {}), ...v0 }
    paintHostOnly(c, W, H, v, t, { family: 'common', accent: strV(v, 'accent', BASE_A1), accent2: strV(v, 'accent2', BASE_A2), snap, box: full, clipId })
    return true
  }
  if (key.startsWith('lay-')) {
    const l = TF_LAYOUTS.find((x) => x.id === key.slice(4))
    if (!l) return false
    const v = { ...(EFFECT_DEFAULTS.get(layId(l)) ?? {}), ...v0 }
    paintCardEffect(c, W, H, TITLE_CARD, v, t, D, snap, full, undefined, clipId, l.id)
    return true
  }
  const card = CARD_BY_ID.get(key)
  if (!card) return false
  const v = { ...(EFFECT_DEFAULTS.get(`fx-eb7t-${key}`) ?? {}), ...v0 }
  paintCardEffect(c, W, H, card, v, t, D, snap, full, undefined, clipId)
  return true
}

/** 缩略图：示意口播画面 + 卡片落点那一帧 */
export function paintEb7tThumb(ctx: CanvasRenderingContext2D, id: string, width: number, height: number): boolean {
  if (!id.startsWith('fx-eb7t-') && !id.startsWith('eb7t-')) return false
  const key = id.replace(/^(fx-)?eb7t-/, '')
  ctx.save()
  try {
    if (id.startsWith('fx-')) {
      if (key === 'base') return paintEb7tEffectFrame(ctx, width, height, id, {}, 1, 5, null)
      if (key.startsWith('lay-')) return paintEb7tEffectFrame(ctx, width, height, id, {}, 2.4, 6, null)
      const card = CARD_BY_ID.get(key)
      if (!card) return false
      const D = Math.max(card.sec, card.still + 1.5)
      return paintEb7tEffectFrame(ctx, width, height, id, {}, 0.2 + card.still + 0.4, D, null)
    }
    const card = CARD_BY_ID.get(key)
    if (!card) return false
    const g = ctx.createLinearGradient(0, 0, 0, height)
    g.addColorStop(0, '#5E6878')
    g.addColorStop(1, '#8A909A')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, width, height)
    const v = { ...defaultsOf(DESIGN_BY_ID.get(key)?.motionParams ?? []), zone: 'full' }
    const D = Math.max(card.sec, card.still + 1.5)
    drawTfCard(card, ctx, width, height, tfRegion('full', width, height), v, card.still + 0.3, D)
    return true
  } finally {
    ctx.restore()
  }
}

/** 审核脚本用：卡片定义（画法 + 参数） */
export const EB7T_CARDS: ReadonlyArray<TfCard> = CARDS
export { drawTfCard, tfRegion, TF_ZONES } from './fxEb7TfKit'
export { layoutGeom, hostContent, TF_LAYOUTS, tfHostDraws } from './fxEb7TfLayout'
