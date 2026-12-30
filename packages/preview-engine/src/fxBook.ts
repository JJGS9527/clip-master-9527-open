/**
 * 书本开场（fx-book-open）：一本合着的书，封面印着视频标题 → 翻开（镜头拉远）→ 再翻几页 → 推近到目标页，
 * 片段画面当纹理「印」在目标页的插图框里 —— 推近之后画面只是更大地展示在窗口里，四周仍然是纸。
 *
 * 在 work 阶段整层改写：work 里此刻是片段这一帧（在 box 里），拿它当视频纹理，再把整个书本场景画回 work。
 * 预览和导出走同一条管线。渲染优先 WebGL2（book/bookGl：真实材质 + 卷曲翻页 + 阴影），
 * 拿不到就用 Canvas2D 平面兜底（book/bookArt.paintBook2d），不会黑屏。
 *
 * 时间：按效果条起点算（item.time），一条效果条可以压着「开头定格图 + 正片」两段画面，书的动作连续不跳。
 * AI 工具 make_book_intro 按 bookTimeline(...).playAt 在开头垫一张首帧定格、把正片顺延，正片正好在推近到位前 lead 秒开始播。
 */

import { fontOptions } from './fontKit'
import { type MotionParamDef, type MotionValues } from './motionParams'
import { R, Sel, T, sec, timeOf, type Box, type Ctx, type FxItem } from './fxWgKit'
import { BOOK_EFFECT_ID, bookLayout, bookTimeline } from './book/bookTimeline'
import {
  BOOK_DESKS,
  BOOK_FOILS,
  BOOK_MATERIALS,
  BOOK_PAPERS,
  bookArtKey,
  buildBookArt,
  paintBook2d,
  paintBookThumbArt,
  stampArt,
  type BookArt
} from './book/bookArt'
import { disposeBookGl, prewarmBookGl, renderBookGl } from './book/bookGl'

export type BookEffectDef = { id: string; name: string; category: 'showcase'; durationFrames: number; params: MotionParamDef[] }

export const BOOK_OUTROS: Array<[string, string]> = [
  ['stay', '停在书页上（正片一直嵌在纸上播）'],
  ['fill', '推满画面（效果条结束时无缝接回正片）'],
  ['close', '合上书（拉远后封面合回来）']
]

export const BOOK_EFFECT_ASSETS: BookEffectDef[] = [
  {
    id: BOOK_EFFECT_ID,
    name: '书本翻开（视频嵌在书页里）',
    category: 'showcase',
    durationFrames: 240,
    params: [
      T('title', '封面标题（视频标题）', '剪辑教程 第一节'),
      T('subtitle', '封面副标题', ''),
      T('author', '署名（封面底部 / 扉页）', ''),
      T('chapter', '目标页章节标题（视频上方）', ''),
      T('caption', '视频下方图注', ''),
      // 左页只在再翻 1 页以上时画，目录页要翻 2 页以上（bookArt.buildBookArt）
      { ...T('leftTitle', '左页标题', '本节导读'), when: [{ key: 'flips', not: [0] }] },
      { ...T('leftText', '左页要点（| 分隔，最多 6 条）', ''), when: [{ key: 'flips', not: [0] }] },
      { ...T('toc', '目录条目（| 分隔；翻 2 页以上才有目录页）', ''), when: [{ key: 'flips', not: [0, 1] }] },
      Sel('material', '封面材质', 'look', 'leather-brown', BOOK_MATERIALS.map((m): [string, string] => [m.id, m.label])),
      Sel('foil', '封面字工艺', 'look', 'gold', [...BOOK_FOILS]),
      Sel('paper', '纸张', 'look', 'cream', BOOK_PAPERS.map((p): [string, string] => [p[0], p[1]])),
      Sel('desk', '桌面', 'look', 'oak', BOOK_DESKS.map((d): [string, string] => [d[0], d[1]])),
      Sel('font', '书里的字体', 'look', 'serif', fontOptions().map((o): [string, string] => [o.value, o.label])),
      R('clarity', '推近后画面清晰度（1 = 不受纸面光影影响）', 'look', 0, 1, 0.01, 0.85),
      R('coverFill', '封面镜头：书占画面比例', 'transform', 0.3, 0.98, 0.01, 0.8),
      R('zoom', '推近后：画面占窗口比例', 'transform', 0.3, 0.99, 0.01, 0.84),
      R('tilt', '摊开时镜头俯角', 'transform', 0, 50, 0.5, 24, '°'),
      R('sway', '镜头呼吸感', 'anim', 0, 1, 0.01, 0.35),
      sec(R('coverSec', '封面停留', 'anim', 0, 10, 0.05, 1)),
      sec(R('openSec', '翻开封面', 'anim', 0.2, 8, 0.05, 1.2)),
      // 默认 0：翻开封面，第一页就是视频那页（用户原话「翻开书的第一页就是这个视频」）；1–2 页多一段翻页、左页有导读 / 目录
      R('flips', '再翻几页（0 = 翻开封面就是目标页）', 'anim', 0, 6, 1, 0),
      { ...sec(R('flipSec', '每页翻页时长', 'anim', 0.2, 6, 0.05, 0.7)), when: [{ key: 'flips', not: [0] }] },
      sec(R('pushSec', '推近时长', 'anim', 0.2, 10, 0.05, 1.5)),
      sec(R('lead', '推近到位前提前开播', 'anim', 0, 3, 0.05, 0.4)),
      Sel('outro', '结尾', 'anim', 'stay', BOOK_OUTROS),
      { ...sec(R('outroSec', '结尾动作时长', 'anim', 0.2, 8, 0.05, 1.2)), when: [{ key: 'outro', not: ['stay'] }] }
    ]
  }
]

export const BOOK_IDS: ReadonlySet<string> = new Set(BOOK_EFFECT_ASSETS.map((item) => item.id))

export interface BookTools {
  values: (item: FxItem) => MotionValues
  snapshot: (slot: string, work: HTMLCanvasElement) => HTMLCanvasElement | null
}

/** 兜底画法的字图缓存（WebGL 那边自己按同一个键缓存贴图） */
let art2d: { key: string; art: BookArt } | null = null

export function disposeBook(): void {
  art2d = null
  disposeBookGl()
}

/**
 * 一层只画一本书：同一层叠了好几条书本开场时取最后一条（后加的那条）。
 * 其余效果（调色、遮罩…）已经在 work 里作用在片段画面上，会一起「印」到书页上。
 */
export function applyBookWork(work: HTMLCanvasElement, ctx: Ctx, box: Box, effects: FxItem[], tools: BookTools): void {
  let item: FxItem | undefined
  for (const e of effects) if (BOOK_IDS.has(e.id)) item = e
  if (!item || box.w < 1 || box.h < 1) return
  const v = {...tools.values(item),__sampleCenter:(item.frameSec??0)/2}
  const t = timeOf(item)
  const tl = bookTimeline(v, item.duration ?? Number.POSITIVE_INFINITY)
  const L = bookLayout(box.w / box.h)
  ctx.save()
  try {
    if (renderBookGl(work, ctx, box, v, L, tl, t)) return
    // 兜底：先把片段这一帧收起来当「视频」，再整张重画
    const snap = tools.snapshot('book-video', work)
    const aspect = work.width / Math.max(1, work.height)
    const key = bookArtKey(v, L, tl.flips.length, aspect)
    if (!art2d || art2d.key !== key) art2d = { key, art: stampArt(buildBookArt(v, L, tl.flips.length, aspect)) }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.filter = 'none'
    ctx.clearRect(0, 0, work.width, work.height)
    paintBook2d(ctx, work.width, work.height, snap, box, v, L, tl, t, art2d.art)
  } finally {
    ctx.restore()
  }
}

/**
 * 预热书本开场的 WebGL（建上下文 + 后台编这组材质 / 桌面的着色器），不等结果。
 * 着色器第一次编要半秒左右，放上时间线时先编着，第一帧就不卡。params 是工程里存的（稀疏）参数。
 */
export function prewarmBook(params: MotionValues, width: number, height: number): boolean {
  const values: MotionValues = {}
  for (const p of BOOK_EFFECT_ASSETS[0].params) values[p.key] = p.default
  return prewarmBookGl({ ...values, ...params }, width, height)
}

export function paintBookThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!BOOK_IDS.has(id)) return false
  paintBookThumbArt(ctx, width, height)
  return true
}
