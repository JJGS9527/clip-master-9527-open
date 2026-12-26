/**
 * 三维动效 风格6「SaaS 网页动效」零件库：一份画法，三个地方用 ——
 * - 动效窗口「SaaS 网页动效」八个分类：eb7p-<id>（motionLib/eb7p.ts，带音效）；
 * - 视频效果窗口「三维动效 · SaaS 网页动效」：fx-eb7p-<id>（叠在任何画面上，painter 见 EB7P_PAINTERS）；
 * - 编排工具 做 SaaS 宣传片：背景 bg-* 垫底，每句一段零件，转场 tr-* 压在换段处。
 *
 * 零件按类分文件：文字 fxEb7SaasText / 界面 fxEb7SaasUi / 数据 fxEb7SaasData / 流程与 AI fxEb7SaasFlow /
 * 卡片 fxEb7SaasCard / 设备 fxEb7SaasDevice / 背景 fxEb7SaasBg / 转场与点缀 fxEb7SaasFx；画法工具在 fxEb7SaasKit、通用界面在 fxEb7SaasScreens。
 *
 * 每个零件都带：配色 theme（四种深色 + 两种浅色）、主色 accent、辅色 accent2；非背景 / 转场的还有 zone（整个画面 / 留字幕位 / 左右半边 / 上下半边 / 中间）
 * 和 drift（镜头慢推）。最后 0.4 秒统一「模糊 + 上移 + 淡出」退场。
 */
import type { MotionAssetDef, MotionCategory } from './motion'
import type { MotionParamDef } from './motionParams'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { motionPicture } from './motionImages'
import { motion, type M } from './motionLib/kit'
import { R, Sel, timeOf } from './fxWgKit'
import { EZ, P_ACCENT, P_ACCENT2, P_DRIFT, P_THEME, P_ZONE, c01, clamp, palOf, zoneBox, type Box, type SaasCat, type SaasDesign, type Sx } from './fxEb7SaasKit'
import { TEXT_DESIGNS } from './fxEb7SaasText'
import { UI_DESIGNS } from './fxEb7SaasUi'
import { DATA_DESIGNS } from './fxEb7SaasData'
import { FLOW_DESIGNS } from './fxEb7SaasFlow'
import { CARD_DESIGNS } from './fxEb7SaasCard'
import { DEVICE_DESIGNS } from './fxEb7SaasDevice'
import { BG_DESIGNS } from './fxEb7SaasBg'
import { FX_DESIGNS } from './fxEb7SaasFx'
import { SAAS_MG_EFFECT_ASSETS, SAAS_MG_MOTIONS, SAAS_MG_PAINTERS, paintSaasMgThumb } from './fxEb7SaasMg'

export { SAAS_MG_TEMPLATES, saasMgTemplate, registerSaasMgSprites, type SaasMgTemplate } from './fxEb7SaasMg'

export type { SaasDesign, SaasCat } from './fxEb7SaasKit'
export { THEMES as EB7P_THEMES } from './fxEb7SaasKit'
export { SCREEN_KINDS as EB7P_SCREENS } from './fxEb7SaasScreens'

/** 面板分类（动效窗口的分类 id、中文名） */
export const EB7P_CATS: Record<SaasCat, { id: MotionCategory; cn: string }> = {
  text: { id: 'saas-text', cn: '文字标题' },
  ui: { id: 'saas-ui', cn: '界面组件' },
  data: { id: 'saas-data', cn: '数据图表' },
  flow: { id: 'saas-flow', cn: '流程与 AI' },
  card: { id: 'saas-card', cn: '卡片版块' },
  device: { id: 'saas-device', cn: '设备展示' },
  bg: { id: 'saas-bg', cn: '背景' },
  fx: { id: 'saas-fx', cn: '转场与点缀' }
}

const RAW: SaasDesign[] = [...TEXT_DESIGNS, ...UI_DESIGNS, ...DATA_DESIGNS, ...FLOW_DESIGNS, ...CARD_DESIGNS, ...DEVICE_DESIGNS, ...BG_DESIGNS, ...FX_DESIGNS]

/** 画法不读配色 / 主色 / 辅色的零件（参数体检 12-01：每种配色、每个选项下改了都不变）：不给它们拼这几个参数 */
const NO_THEME = new Set(['ov-badge', 'ov-confetti', 'ov-cursor', 'ov-sparkle'])
const NO_ACCENT = new Set(['chrome', 'collab', 'fan', 'logowall', 'marquee', 'ov-keys', 'realtime', 'reviewwall', 'slider', 'terminal'])
const NO_ACCENT2 = new Set(['bell', 'bg-dots', 'bg-stars', 'calendar', 'chrome', 'cmdk', 'code', 'collab', 'comparetable', 'dropdown', 'fan', 'faq', 'heatmap', 'logowall', 'marquee', 'ov-badge', 'ov-callout', 'ov-cursor', 'ov-keys', 'reviewwall', 'search', 'slider', 'toggles', 'tr-beam', 'tr-blinds', 'tr-flash', 'tr-glass', 'tr-iris', 'tr-morph', 'tr-tiles', 'tr-zoom'])
/** 只在某个选项下才用配色 / 主色的零件：柔光闪白选「背景色」才用配色、选「主色」才用主色 */
const PAL_WHEN: Record<string, { theme?: MotionParamDef['when']; accent?: MotionParamDef['when'] }> = {
  'tr-flash': { theme: [{ key: 'fill', is: ['bg'] }], accent: [{ key: 'fill', is: ['accent'] }] }
}
function palParams(d: SaasDesign): MotionParamDef[] {
  const w = PAL_WHEN[d.id] ?? {}
  return [
    ...(NO_THEME.has(d.id) ? [] : [w.theme ? { ...P_THEME, when: w.theme } : P_THEME]),
    ...(NO_ACCENT.has(d.id) ? [] : [w.accent ? { ...P_ACCENT, when: w.accent } : P_ACCENT]),
    ...(NO_ACCENT2.has(d.id) ? [] : [P_ACCENT2])
  ]
}
/** 全部零件（参数已经拼上配色 / 区域 / 慢推） */
export const EB7P_DESIGNS: ReadonlyArray<SaasDesign> = RAW.map((d) => ({
  ...d,
  params: [...d.params, ...palParams(d), ...(d.role === 'bg' || d.role === 'tr' ? [] : [P_ZONE, P_DRIFT])]
}))
const BY_ID = new Map(EB7P_DESIGNS.map((d) => [d.id, d]))
export const eb7pDesign = (id: string): SaasDesign | undefined => BY_ID.get(id)

/** 零件拿到的上下文：画布已经平移到区域左上角，w / h 是区域大小 */
function sxOf(m: M, box: Box): Sx {
  const S = Math.max(1, Math.min(box.w, box.h))
  return {
    c: m.c,
    w: box.w,
    h: box.h,
    S,
    // 视频不是网页：按短边的 1/60 当单位（1080p 下 18 像素），小字也能在手机上看清
    u: S / 60,
    P: box.h > box.w * 1.08,
    W: box.w > box.h * 1.3,
    T: m.T,
    t: m.t,
    D: m.D,
    X: m.X,
    k: (a, d, ease = EZ.out) => ease(c01((m.T - a) / Math.max(1e-4, d))),
    v: m.v,
    s: (key, def = '') => m.s(key, def),
    n: (key, def = 0) => m.n(key, def),
    b: (key, def = false) => m.b(key, def),
    pal: palOf(m.v),
    pic: (key) => {
      const p = m.s(key, '').trim()
      return p ? motionPicture(p) : null
    }
  }
}

const PODCAST_PARTS = new Set(['blurtitle', 'boxword', 'workflow', 'steps3', 'bignum', 'decode', 'flipchars', 'beamhub', 'gradflow', 'splitword'])
const REGION_PARAMS = [
  R('boxX', '信息区左边距', 'look', 0, 0.85, 0.001, 0.08),
  R('boxY', '信息区上边距', 'look', 0, 0.85, 0.001, 0.10),
  R('boxW', '信息区宽度', 'look', 0.10, 1, 0.001, 0.45),
  R('boxH', '信息区高度', 'look', 0.10, 1, 0.001, 0.55)
].map((param): MotionParamDef => ({ ...param, when: [{ key: 'region', is: ['box'] }] }))
const REGION_MODE = Sel('region', '排版方式', 'look', 'preset', [['preset', '预设区域'], ['box', '自定义信息区']])

function drawDesign(d: SaasDesign, m: M): void {
  const c = m.c
  if (d.role === 'bg' || d.role === 'tr') {
    d.draw(sxOf(m, { x: 0, y: 0, w: m.w, h: m.h }))
    return
  }
  const custom = PODCAST_PARTS.has(d.id) && m.s('region') === 'box'
  const x = clamp(m.n('boxX', 0.08), 0, 0.85)
  const y = clamp(m.n('boxY', 0.10), 0, 0.85)
  const box = custom
    ? { x: x * m.w, y: y * m.h, w: clamp(m.n('boxW', 0.45), 0.10, 1 - x) * m.w, h: clamp(m.n('boxH', 0.55), 0.10, 1 - y) * m.h }
    : zoneBox(m.s('zone', 'full'), m.w, m.h)
  const X = m.X
  if (X >= 0.999) return
  const sx = sxOf(m, box)
  // 手机下方横向信息格只有整帧约 1/5 高。按短边二次缩字会让主词小于字幕。
  // 仅限定制文字格，留出原动画进场和光晕的空间。其他整屏、表格和流程仍按原比例。
  if (custom && m.h >= m.w*1.55 && box.w>box.h*1.45 &&
      ['blurtitle','boxword','decode','flipchars','gradflow','splitword'].includes(d.id)) {
    const len=Math.max(1,...['title','word','first','second'].map(k=>Array.from(m.s(k,'')).reduce((w,c)=>w+(/[ -~]/.test(c)?.56:1),0)))
    // Two long words must both fit the split animation before either half moves.
    const factor=d.id==='splitword'?17.6:10.8
    sx.u*=Math.max(.65,Math.min(1.76,box.w/(sx.u*factor*len)))
  }
  c.save()
  c.globalAlpha *= 1 - EZ.in(X)
  if (custom) {
    c.beginPath()
    c.rect(box.x, box.y, box.w, box.h)
    c.clip()
  }
  c.translate(box.x, box.y)
  const drift = clamp(m.n('drift', 0.6), 0, 1)
  const z = 1 + drift * (0.03 * (1 - EZ.out(c01(m.T / 1.2))) + 0.028 * c01(m.t / Math.max(1, m.D))) + X * 0.03
  c.translate(box.w / 2, box.h / 2 - X * sx.u * 1.6)
  c.scale(z, z)
  c.translate(-box.w / 2, -box.h / 2)
  if (X > 0.02) c.filter = `blur(${(X * sx.u * 0.9).toFixed(1)}px)`
  try {
    d.draw(sx)
  } finally {
    c.restore()
  }
}

// ── 动效窗口：eb7p-<id> ─────────────────────────────────────────────

const PART_MOTIONS: MotionAssetDef[] = EB7P_DESIGNS.map((d) => ({
  ...motion({
    id: `eb7p-${d.id}`,
    name: `SaaS·${EB7P_CATS[d.cat].cn}·${d.cn}`,
    cat: EB7P_CATS[d.cat].id,
    sec: d.sec,
    note: d.note,
    params: PODCAST_PARTS.has(d.id)
      ? [...d.params.map((p) => p.key === 'zone' ? { ...p, when: [{ key: 'region', is: ['preset'] }] } : p), REGION_MODE, ...REGION_PARAMS]
      : d.params,
    build: d.build ?? Math.min(3, d.still),
    exit: d.role === 'bg' || d.role === 'tr' ? 0.01 : 0.4,
    exitMode: 'self',
    draw: (m) => drawDesign(d, m)
  }),
  sounds: d.sounds
}))
const MOTION_BY_ID = new Map(PART_MOTIONS.map((m) => [m.id.slice('eb7p-'.length), m]))
/** 动效窗口的全部条目：画布零件 + 三维 MG 模板（「3D 产品镜头」，放上时间线时渲染成视频） */
export const EB7P_MOTIONS: MotionAssetDef[] = [...SAAS_MG_MOTIONS, ...PART_MOTIONS]

// ── 视频效果窗口：fx-eb7p-<id> ───────────────────────────────────────

const PART_EFFECTS: Eb3EffectDef[] = EB7P_DESIGNS.map((d) => ({
  id: `fx-eb7p-${d.id}`,
  name: `三维动效·SaaS·${EB7P_CATS[d.cat].cn}·${d.cn}（${d.note}）`,
  category: 'eb3',
  durationFrames: Math.round(d.sec * 30),
  params: d.params
}))
/** 视频效果窗口的全部条目：三维 MG 模板排在最前，然后是画布零件 */
export const EB7P_EFFECT_ASSETS: Eb3EffectDef[] = [...SAAS_MG_EFFECT_ASSETS, ...PART_EFFECTS]
export const EB7P_IDS: ReadonlySet<string> = new Set(EB7P_EFFECT_ASSETS.map((d) => d.id))

const paintSaas: Eb3Painter = (work, ctx, _box, item, v) => {
  const id = item.id.slice('fx-eb7p-'.length)
  const def = MOTION_BY_ID.get(id)
  const d = BY_ID.get(id)
  if (!def?.draw || !d) return
  const D = Math.max(0.2, item.duration ?? d.sec)
  const t = timeOf(item)
  ctx.save()
  def.draw(ctx, c01(t / D), work.width, work.height, { ...v, __clipSec: D })
  ctx.restore()
}
export const EB7P_PAINTERS: Record<string, Eb3Painter> = { ...Object.fromEntries(PART_EFFECTS.map((d) => [d.id, paintSaas])), ...SAAS_MG_PAINTERS }

/** 缩略图：极光背景 + 这个零件画完整的那一帧（背景零件直接画自己） */
export function paintEb7pThumb(ctx: CanvasRenderingContext2D, id: string, width: number, height: number): boolean {
  if (paintSaasMgThumb(ctx, id, width, height)) return true
  const key = id.startsWith('fx-eb7p-') ? id.slice('fx-eb7p-'.length) : id.startsWith('eb7p-') ? id.slice('eb7p-'.length) : ''
  const d = BY_ID.get(key)
  const def = MOTION_BY_ID.get(key)
  if (!d || !def?.draw) return false
  ctx.save()
  if (d.role !== 'bg') MOTION_BY_ID.get('bg-aurora')?.draw?.(ctx, 2 / 12, width, height, { __clipSec: 12 })
  const sec = Math.max(d.sec, d.still + 0.6)
  def.draw(ctx, d.role === 'tr' ? 0.5 : d.still / sec, width, height, { __clipSec: sec })
  ctx.restore()
  return true
}
