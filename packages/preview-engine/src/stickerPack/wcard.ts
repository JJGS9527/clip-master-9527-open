import { WCARD_MARKS } from '@kb/project-schema'
import { wcardTint } from '../fxWcardKit'
import { wcardMark } from '../fxWcardMarks'
import { P } from '../motionLib/kit'
import { boolParam, numParam, strParam } from '../motionParams'
import { clamp01 } from '../fxCleanKit'
import type { StickerAssetDef } from '../stickers'

/** 有文字参数的贴纸：默认文字 */
const TEXTS: Record<string, [string, string]> = {
  chip: ['标签文字', '划重点'],
  num: ['编号', '1'],
  badge: ['角标数字', '3'],
  price: ['价格', '¥99'],
  bubble: ['气泡文字', '真的吗？'],
  hot: ['角标文字', 'HOT'],
  new: ['角标文字', 'NEW'],
  sale: ['角标文字', '-30%']
}
const GREEN = '#1f9d61',
  RED = '#e5484d',
  GOLD = '#e8a21c',
  STAR = '#f2b01e',
  INK = '#17191d'
/** 每种贴纸的主色（默认值；贴纸只有一个主色，换了它整张一起换） */
const MAIN: Record<string, string> = {
  check: GREEN, cross: RED, num: GREEN, badge: RED, chip: INK, price: RED, bubble: INK, hot: RED, new: GREEN, sale: GOLD,
  arrow: GREEN, underline: GREEN, circle: RED, highlight: GREEN, spark: GOLD, up: GREEN, down: RED, cursor: GREEN,
  star: STAR, warn: STAR, bulb: GOLD, question: GREEN, thumb: GREEN, thumbdown: RED, heart: RED, fire: '#f2762e', bolt: STAR,
  pin: RED, clock: GREEN, bell: GOLD, lock: '#2a2d33', gift: RED, crown: STAR, trophy: GOLD, target: RED, eye: GREEN, ban: RED, play: RED, plus: GREEN
}
const ENTERS: Array<[string, string]> = [
  ['pop', '弹出 / 画出'],
  ['fade', '淡入'],
  ['none', '直接出现']
]

/** 贴纸动画「白卡讲解」39 种：圆标与标签 / 强调标记 / 图标（律动图文 风格5 的小零件） */
export const WCARD_STICKERS: StickerAssetDef[] = WCARD_MARKS.map(([id, name, sub]) => {
  const text = TEXTS[id]
  const main = MAIN[id] ?? GREEN
  return {
    id: 'pk-er2-wcard-' + id,
    name,
    category: 'wcard',
    format: 'motion',
    durationFrames: 60,
    sub,
    style: 'icon',
    text: '',
    text2: '',
    colors: [main, '#ffffff', INK],
    x: 0.5,
    y: 0.5,
    note: '白卡讲解原生贴纸。位置、尺寸、主色、入场和停住后的浮动都可以在属性面板调整。',
    params: [
      P.color('fill', '主色', main),
      P.num('x', '水平位置', 0.5, 0, 1, 0.01),
      P.num('y', '垂直位置', 0.5, 0, 1, 0.01),
      P.num('size', '尺寸', 0.22, 0.05, 0.95, 0.005),
      ...(text ? [P.text('text', text[0], text[1])] : []),
      P.pick('enter', '入场方式', 'pop', ENTERS),
      P.num('enterSec', '入场时长', 0.56, 0.1, 1.6, 0.02, '秒', 'anim'),
      P.flag('float', '停住后轻轻浮动', false),
      P.flag('dropShadow', '投影', false)
    ],
    thumb: { x: 0.5, y: 0.5, size: 0.72 },
    draw: (c, p, w, h, values = {}) => {
      const D = numParam(values, '__clipSec', 2) || 2
      const t = p * D
      const kIn = clamp01(t / Math.max(0.05, numParam(values, 'enterSec', 0.56)))
      const enter = strParam(values, 'enter', 'pop')
      const k = enter === 'pop' ? kIn : 1
      const S = Math.min(w, h)
      c.save()
      c.globalAlpha *= (1 - clamp01((p - 0.88) / 0.12)) * (enter === 'fade' ? kIn : 1)
      if (boolParam(values, 'dropShadow', false)) {
        c.shadowColor = 'rgba(0,0,0,0.32)'
        c.shadowBlur = S * 0.03
        c.shadowOffsetY = S * 0.012
      }
      const bob = boolParam(values, 'float', false) ? S * 0.018 * Math.sin(t * 2.6) * clamp01((t - 0.6) / 0.4) : 0
      wcardMark(
        c,
        id,
        w * numParam(values, 'x', 0.5),
        h * numParam(values, 'y', 0.5) + bob,
        S * numParam(values, 'size', 0.22),
        k,
        wcardTint(strParam(values, 'fill', main)),
        strParam(values, 'text', text?.[1] ?? '')
      )
      c.restore()
    }
  }
})
