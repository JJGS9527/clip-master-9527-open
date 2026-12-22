/**
 * 三维动效 风格9「动效卡片」零件库：一份画法，三个地方用 ——
 * - 动效窗口「动效卡片」十个分类：eb7d-<id>（motionLib/eb7d.ts，带音效）；
 * - 视频效果窗口「三维动效 · 动效卡片」：fx-eb7d-<id>（叠在任何画面上，painter 见 EB7D_PAINTERS）；
 * - 编排工具 包装真人口播：口播讲到什么，就在那个词上落一张对应的卡片（叠在人身边，避开人脸 / 字幕）。
 *
 * 中文名 / 用法 / 参数表在 fxEb7MvMeta.ts，画法按类分文件 fxEb7Mv<类>.ts，画法工具在 fxEb7MvKit.ts。
 * 每个零件都带公共参数：放在哪 zone、底 bg（透明叠加 / 整屏插入）、卡面 look、主色 accent、辅色 accent2、品牌名 brandName、账号 handle，
 * 用到品牌图的再带图片位（头像标 mark / 标志 logo / 产品截图 screen1、screen2 / 人物照片 person1、person2）。
 * 最后 0.35 秒统一「加速 + 模糊 + 上移 + 淡出」退场；整屏插入的底不淡（片段结束硬切回口播）。
 * 卡片的种类、版式和动作参考 Motion Director 的 moves 库（Sharbel，MIT，github.com/sharbelxyz/motion-director），用本软件的画布引擎重画。
 */
import type { MotionAssetDef, MotionCategory } from './motion'
import type { MotionParamDef } from './motionParams'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { motionPicture } from './motionImages'
import { motion, type M } from './motionLib/kit'
import { C, I, Sel, T, timeOf } from './fxWgKit'
import { E, ZONES, about, c01, ground, palOf, regionOf, rng, splitList, type MvArt, type MvCat, type MvCommon, type MvMeta, type Mx } from './fxEb7MvKit'
import { MV_META } from './fxEb7MvMeta'
import { SOCIAL_ART } from './fxEb7MvSocial'
import { CREATOR_ART } from './fxEb7MvCreator'
import { AI_ART } from './fxEb7MvAi'
import { DEV_ART } from './fxEb7MvDev'
import { PRODUCTIVITY_ART } from './fxEb7MvWork'
import { BUSINESS_ART } from './fxEb7MvBiz'
import { DATA_ART } from './fxEb7MvData'
import { DATA2_ART } from './fxEb7MvData2'
import { PAPER_ART } from './fxEb7MvPaper'
import { SYSTEM_ART } from './fxEb7MvSystem'
import { EXPLAIN_ART } from './fxEb7MvExplain'

export type { MvCat } from './fxEb7MvKit'

/** 面板分类（动效窗口的分类 id、中文名、什么时候用） */
export const EB7D_CATS: Record<MvCat, { id: MotionCategory; cn: string; desc: string }> = {
  social: { id: 'mv-social', cn: '社交互动', desc: '帖子、评论、私信、关注、快拍、投票、点赞、用户好评' },
  creator: { id: 'mv-creator', cn: '创作者', desc: '视频、频道、剪辑工具、字幕、封面、章节、播客、清单编号' },
  ai: { id: 'mv-ai', cn: 'AI 智能体', desc: '智能体、提示词、模型、AI 回答、记忆、自动化、连接器' },
  dev: { id: 'mv-dev', cn: '开发者', desc: '代码、终端、合并请求、部署、接口、日志、状态页、网站和域名' },
  productivity: { id: 'mv-productivity', cn: '效率办公', desc: '文档、邮件、日历、任务、文件、会议、搜索、计时' },
  business: { id: 'mv-business', cn: '商业交易', desc: '成交、发票、付款、定价、购物车和订单、招聘、预约、产品' },
  data: { id: 'mv-data', cn: '数据图表', desc: '图表、统计数字、排行、增长、按数字比较、地图' },
  paper: { id: 'mv-paper', cn: '纸张实物', desc: '剪报、信件、小票、印章、证书、印刷品、书' },
  system: { id: 'mv-system', cn: '系统界面', desc: '手机和电脑系统：通知、弹窗、验证码、窗口、设置、快捷键' },
  explain: { id: 'mv-explain', cn: '讲解拆解', desc: '把一个想法拆开讲：组成部分、步骤、清单、框架、利弊、结论、指着东西讲' }
}

// ── 公共参数 ─────────────────────────────────────────────────────────

const P_ZONE: MotionParamDef = Sel('zone', '放在哪', 'transform', 'auto', ZONES)
/** 叠加时避开的框（人脸，画面比例 "x0,y0,x1,y1"）：编排工具 按人脸写进来，属性面板不显示 */
const P_AVOID: MotionParamDef = { ...T('avoid', '避开的区域（人脸）', ''), group: 'transform', hidden: true }
const bgParam = (alpha: boolean): MotionParamDef =>
  Sel('bg', '底', 'look', alpha ? 'none' : 'look', [
    ['none', '透明（叠在口播上）'],
    ['look', '整屏插入（自带深色底）']
  ])
const P_LOOK: MotionParamDef = Sel('look', '卡面', 'look', 'dark', [
  ['dark', '深色烟熏玻璃'],
  ['light', '浅色（亮的画面上用）']
])
const P_ACCENT: MotionParamDef = C('accent', '主色', '#FF6A3D')
const P_ACCENT2: MotionParamDef = C('accent2', '辅色', '#7C5CFF')
const P_BRAND: MotionParamDef = T('brandName', '品牌 / 账号名', '我的频道')
const P_HANDLE: MotionParamDef = T('handle', '账号（空 = @品牌名）', '')
const img = (key: string, label: string): MotionParamDef => ({ ...I(key, label), material: false })
const IMG_PARAMS: Record<string, MotionParamDef[]> = {
  mark: [img('mark', '头像标（空 = 品牌名首字）')],
  logo: [img('logo', '标志图（空 = 头像标 + 品牌名）')],
  screens: [img('screen1', '产品截图 1（空 = 画通用界面）'), img('screen2', '产品截图 2')],
  people: [img('person1', '人物照片 1（空 = 剪影）'), img('person2', '人物照片 2')],
  // 只用得上一张的卡：不往面板上摆读不到的第二个图片位
  screen: [img('screen1', '产品截图（空 = 画通用界面）')],
  person: [img('person1', '人物照片（空 = 剪影或首字头像）')]
}

const COMMON: Record<MvCommon, MotionParamDef> = { brand: P_BRAND, handle: P_HANDLE, accent: P_ACCENT, accent2: P_ACCENT2, look: P_LOOK }
/** 这张卡要拼的公共参数（MvArt.uses；没写 = 全拼）：拧了没反应的不往面板上摆 */
function commonParams(art: MvArt): Record<MvCommon, MotionParamDef[]> {
  const out: Record<MvCommon, MotionParamDef[]> = { brand: [], handle: [], accent: [], accent2: [], look: [] }
  for (const u of art.uses ?? (['brand', 'handle', 'accent', 'accent2', 'look'] as MvCommon[])) {
    const [k, when, whenAny] = Array.isArray(u) ? u : [u, undefined, undefined]
    const p = when?.length ? { ...COMMON[k], when } : COMMON[k]
    out[k] = [whenAny?.length ? { ...p, whenAny } : p]
  }
  return out
}

export type MvDesign = MvMeta & MvArt
const ARTS: MvArt[] = [...SOCIAL_ART, ...CREATOR_ART, ...AI_ART, ...DEV_ART, ...PRODUCTIVITY_ART, ...BUSINESS_ART, ...DATA_ART, ...DATA2_ART, ...PAPER_ART, ...SYSTEM_ART, ...EXPLAIN_ART]
const ART_BY_ID = new Map(ARTS.map((a) => [a.id, a]))
const CAT_ORDER: MvCat[] = ['social', 'creator', 'ai', 'dev', 'productivity', 'business', 'data', 'paper', 'system', 'explain']

/** 全部零件（有画法的；参数已经拼上公共参数），按类别排 */
export const EB7D_DESIGNS: ReadonlyArray<MvDesign> = CAT_ORDER.flatMap((cat) =>
  Object.entries(MV_META)
    .filter(([id, m]) => m.cat === cat && ART_BY_ID.has(id))
    .map(([id, m]) => {
      const art = ART_BY_ID.get(id) as MvArt
      const imgs = (m.imgs ?? []).flatMap((k) => IMG_PARAMS[k] ?? [])
      const common = commonParams(art)
      return { ...m, ...art, id, params: lastOfEachKey([...m.params, ...imgs, ...common.brand, ...common.handle, P_ZONE, P_AVOID, bgParam(m.alpha), ...common.look, ...common.accent, ...common.accent2]) }
    })
)

/**
 * 同一个 key 只留最后那一个。卡片自己的参数表和公共参数 / 图片位撞名时（关注主页卡、手机信息流、帖子卡自己也写了 handle，
 * 发布会大屏自己写了 screen2），原来是后面的顶掉前面的，面板上却摆了两个、前一个拧了没反应（fx-lint 2026-12-11）。
 * 留最后一个 = 原来真正起作用的那个，画面不变。
 */
function lastOfEachKey(list: MotionParamDef[]): MotionParamDef[] {
  const last = new Map(list.map((param, index) => [param.key, index] as const))
  return list.filter((param, index) => last.get(param.key) === index)
}
/** 参数表里有、还没画法的 id（自检用） */
export const EB7D_MISSING: ReadonlyArray<string> = Object.keys(MV_META).filter((id) => !ART_BY_ID.has(id))
const BY_ID = new Map(EB7D_DESIGNS.map((d) => [d.id, d]))
export const eb7dDesign = (id: string): MvDesign | undefined => BY_ID.get(id.replace(/^(fx-)?eb7d-/, ''))

/** 零件拿到的上下文 */
function mxOf(m: M): Mx {
  const W = m.w
  const H = m.h
  const overlay = m.s('bg', 'none') !== 'look'
  const R = regionOf(m.s('zone', 'auto'), W, H, overlay, m.s('avoid', ''))
  const brand = m.s('brandName', '').trim() || '我的频道'
  const handle = m.s('handle', '').trim() || `@${brand.replace(/\s+/g, '')}`
  return {
    c: m.c,
    W,
    H,
    R,
    base: typeof m.c.getTransform === 'function' ? m.c.getTransform() : undefined,
    U: Math.min(W, H) / 1080,
    P: R.h > R.w * 1.1,
    SQ: R.h <= R.w * 1.1 && R.h > R.w * 0.78,
    FP: H > W * 1.08,
    alpha: overlay,
    T: m.T,
    t: m.t,
    D: m.D,
    X: m.X,
    k: (a, d, ease = E.expo) => ease(c01((m.T - a) / Math.max(1e-4, d))),
    v: m.v,
    s: (key, def = '') => m.s(key, def),
    n: (key, def = 0) => m.n(key, def),
    b: (key, def = false) => m.b(key, def),
    list: (key, def = '') => splitList(m.s(key, def)),
    pal: palOf(m.v),
    brand,
    handle,
    pic: (key) => {
      const p = m.s(key, '').trim()
      return p ? motionPicture(p) : null
    },
    rand: (seed) => rng(seed)
  }
}

function drawDesign(d: MvDesign, m: M): void {
  const x = mxOf(m)
  const c = x.c
  if (!x.alpha) ground(x)
  if (x.alpha && m.X >= 0.999) return
  c.save()
  const X = x.alpha ? m.X : 0 // 整屏插入：撑到片段结束硬切回口播
  if (X > 0.001) {
    c.globalAlpha *= 1 - E.p3i(X)
    const { R } = x
    about(c, R.x + R.w / 2, R.y + R.h / 2, 1 - 0.05 * E.p2i(X))
    c.translate(0, -16 * x.U * E.p2i(X))
    if (X > 0.05) c.filter = `blur(${(X * 10 * x.U).toFixed(1)}px)`
  }
  try {
    d.draw(x)
  } finally {
    c.restore()
  }
}

// ── 动效窗口：eb7d-<id> ─────────────────────────────────────────────

const PART_MOTIONS: MotionAssetDef[] = EB7D_DESIGNS.map((d) => ({
  ...motion({
    id: `eb7d-${d.id}`,
    name: `动效卡片·${EB7D_CATS[d.cat].cn}·${d.cn}`,
    cat: EB7D_CATS[d.cat].id,
    sec: d.sec,
    note: d.note,
    params: d.params,
    build: d.build ?? d.still,
    exit: 0.35,
    exitMode: 'self',
    draw: (m) => drawDesign(d, m)
  }),
  sounds: d.sounds
}))
const MOTION_BY_ID = new Map(PART_MOTIONS.map((m) => [m.id.slice('eb7d-'.length), m]))
export const EB7D_MOTIONS: MotionAssetDef[] = PART_MOTIONS

// ── 视频效果窗口：fx-eb7d-<id> ───────────────────────────────────────

const PART_EFFECTS: Eb3EffectDef[] = EB7D_DESIGNS.map((d) => ({
  id: `fx-eb7d-${d.id}`,
  name: `三维动效·动效卡片·${EB7D_CATS[d.cat].cn}·${d.cn}`,
  category: 'eb3',
  durationFrames: Math.round(d.sec * 30),
  params: d.params
}))
export const EB7D_EFFECT_ASSETS: Eb3EffectDef[] = PART_EFFECTS
export const EB7D_IDS: ReadonlySet<string> = new Set(PART_EFFECTS.map((d) => d.id))

const paintMv: Eb3Painter = (work, ctx, _box, item, v) => {
  const id = item.id.slice('fx-eb7d-'.length)
  const def = MOTION_BY_ID.get(id)
  const d = BY_ID.get(id)
  if (!def?.draw || !d) return
  const D = Math.max(0.2, item.duration ?? d.sec)
  const t = timeOf(item)
  ctx.save()
  def.draw(ctx, c01(t / D), work.width, work.height, { ...v, __clipSec: D })
  ctx.restore()
}
export const EB7D_PAINTERS: Record<string, Eb3Painter> = Object.fromEntries(PART_EFFECTS.map((d) => [d.id, paintMv]))

/** 缩略图：灰色底板（代表口播画面）+ 这个零件画完整的那一帧 */
export function paintEb7dThumb(ctx: CanvasRenderingContext2D, id: string, width: number, height: number): boolean {
  const key = id.startsWith('fx-eb7d-') ? id.slice('fx-eb7d-'.length) : id.startsWith('eb7d-') ? id.slice('eb7d-'.length) : ''
  const d = BY_ID.get(key)
  const def = MOTION_BY_ID.get(key)
  if (!d || !def?.draw) return false
  ctx.save()
  const g = ctx.createLinearGradient(0, 0, 0, height)
  g.addColorStop(0, '#5E6878')
  g.addColorStop(1, '#8A909A')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, width, height)
  const sec = Math.max(d.sec, d.still + 0.6)
  def.draw(ctx, d.still / sec, width, height, { __clipSec: sec, zone: 'full' })
  ctx.restore()
  return true
}
