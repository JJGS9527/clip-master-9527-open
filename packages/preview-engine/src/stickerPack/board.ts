import { BOARD_MARKS } from '@kb/project-schema'
import { boardMark } from '../fxBoardKit'
import { P } from '../motionLib/kit'
import { numParam, strParam } from '../motionParams'
import { clamp01 } from '../fxCleanKit'
import type { StickerAssetDef } from '../stickers'

export const BOARD_STICKERS: StickerAssetDef[] = BOARD_MARKS.map(([id, name]) => ({
  id: 'pk-er2-board-' + id,
  name,
  category: 'board',
  format: 'motion',
  durationFrames: 72,
  sub: ['stamp', 'badge', 'tape', 'clip', 'pin', 'tag'].includes(id) ? '标签与附件' : '手绘标记',
  style: 'icon',
  text: '',
  text2: '',
  colors: ['#24857c', '#f4f1df', '#223643'],
  x: 0.5,
  y: 0.5,
  note: '讲解板原生贴纸。位置、尺寸和颜色可以在属性面板调整。',
  params: [
    P.color('ink', '笔色', '#24857c'),
    P.num('x', '水平位置', 0.5, 0, 1, 0.01),
    P.num('y', '垂直位置', 0.5, 0, 1, 0.01),
    P.num('size', '尺寸', 0.24, 0.055, 0.95, 0.005),
    ...(['stamp', 'tag', 'badge'].includes(id) ? [P.text('text', '标签文字', '')] : [])
  ],
  thumb: { x: 0.5, y: 0.5, size: 0.72 },
  draw: (c, p, w, h, values = {}) => {
    c.save()
    c.globalAlpha *= 1 - clamp01((p - 0.88) / 0.12)
    boardMark(
      c,
      id,
      w * numParam(values, 'x', 0.5),
      h * numParam(values, 'y', 0.5),
      Math.min(w, h) * numParam(values, 'size', 0.24),
      clamp01(p / 0.23),
      strParam(values, 'ink', '#24857c'),
      strParam(values, 'text', '')
    )
    c.restore()
  }
}))
