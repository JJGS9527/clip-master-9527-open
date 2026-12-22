/**
 * 读书展示 风格1「绘本长卷」：米白纸配藏青线描的会动绘本，四款视频效果。
 *   fx-e12-scroll 绘本长卷：背景横卷 + 前景视差 + 走路的角色 + 弹出的道具 + 拟声气泡 + 标题
 *   fx-e12-card   科普图卡：纸面上一张科普图 + 依次弹出的标注 + 大号数字 + 讲解角色
 *   fx-e12-morph  三物变形：两到三样东西依次出现或原地变身（稻谷 → 糙米 → 白米）
 *   fx-e12-line   一行字过渡页：纸面上打出一行字
 * 四款都能选「米粒铺满」等入出场：上一页盖满、下一页揭开，两页接得上。
 * 图片参数都是普通图片位（material:false），填图片路径；空着时画程序版的小人 / 米粒 / 草丛 / 稻穗。
 */
import type { EffectAssetDef } from './effects'
import type { Eb3Painter } from './fxEb3'
import { timeOf, type Ctx } from './fxWgKit'
import { CARD_PARAMS, LINE_PARAMS, MORPH_PARAMS } from './fxE12PageParams'
import { paintCard, paintLine, paintMorph } from './fxE12Pages'
import { paintScroll } from './fxE12Scroll'
import { SCROLL_PARAMS } from './fxE12ScrollParams'
import type { MotionValues } from './motionParams'

export const E12_SCROLL_ID = 'fx-e12-scroll'
export const E12_CARD_ID = 'fx-e12-card'
export const E12_MORPH_ID = 'fx-e12-morph'
export const E12_LINE_ID = 'fx-e12-line'

export const E12_ASSETS: EffectAssetDef[] = [
  { id: E12_SCROLL_ID, name: '绘本长卷', category: 'editor12', durationFrames: 180, params: SCROLL_PARAMS },
  { id: E12_CARD_ID, name: '科普图卡', category: 'editor12', durationFrames: 150, params: CARD_PARAMS },
  { id: E12_MORPH_ID, name: '三物变形', category: 'editor12', durationFrames: 150, params: MORPH_PARAMS },
  { id: E12_LINE_ID, name: '一行字过渡页', category: 'editor12', durationFrames: 90, params: LINE_PARAMS },
]
export const E12_IDS = new Set(E12_ASSETS.map((a) => a.id))

const defaults = new Map(E12_ASSETS.map((a) => [a.id, Object.fromEntries(a.params.map((p) => [p.key, p.default])) as MotionValues]))
const full = (id: string, v: MotionValues): MotionValues => ({ ...defaults.get(id), ...v })

export const E12_PAINTERS: Record<string, Eb3Painter> = {
  [E12_SCROLL_ID]: (work, c, _box, item, v, tools) => {
    const vals = full(E12_SCROLL_ID, v)
    const host = String(vals.bg ?? '').trim() ? null : tools.snapshot('e12-host', work)
    c.setTransform(1, 0, 0, 1, 0, 0)
    paintScroll(c, work.width, work.height, vals, timeOf(item), item.duration ?? 6, (p) => tools.image(p), host)
  },
  [E12_CARD_ID]: (work, c, _box, item, v, tools) => {
    c.setTransform(1, 0, 0, 1, 0, 0)
    paintCard(c, work.width, work.height, full(E12_CARD_ID, v), timeOf(item), item.duration ?? 5, (p) => tools.image(p))
  },
  [E12_MORPH_ID]: (work, c, _box, item, v, tools) => {
    c.setTransform(1, 0, 0, 1, 0, 0)
    paintMorph(c, work.width, work.height, full(E12_MORPH_ID, v), timeOf(item), item.duration ?? 5, (p) => tools.image(p))
  },
  [E12_LINE_ID]: (work, c, _box, item, v, tools) => {
    c.setTransform(1, 0, 0, 1, 0, 0)
    paintLine(c, work.width, work.height, full(E12_LINE_ID, v), timeOf(item), item.duration ?? 3, (p) => tools.image(p))
  },
}

/** 效果面板缩略图：程序画法、停在入场后的一刻 */
export function paintE12Thumb(c: Ctx, id: string, w: number, h: number): boolean {
  if (!E12_IDS.has(id)) return false
  const none = (): null => null
  if (id === E12_SCROLL_ID) paintScroll(c, w, h, full(id, { title: '一粒米的旅行' }), 2.2, 6, none, null)
  else if (id === E12_CARD_ID) paintCard(c, w, h, full(id, {}), 4, 6, none)
  else if (id === E12_MORPH_ID) paintMorph(c, w, h, full(id, {}), 4.4, 6, none)
  else paintLine(c, w, h, full(id, {}), 3, 4, none)
  return true
}
