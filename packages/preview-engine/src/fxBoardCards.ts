/**
 * 讲解板的卡片总表：按编号找画法（干货风 fxBoardStudio*.ts / 白板风 fxBoardWhite*.ts），算版式（A 叠在人物上 / B 上卡下人 / C 全屏），
 * 把卡片按设计尺寸缩放进给定的框里画。整片效果（fxBoardStyle.ts）、单独的动效（motionLib/board.ts）都走这里。
 */
import { BOARD_CARDS, BOARD_WHITE_CARDS, type BoardCardId } from '@kb/project-schema'
import { parseItems, type C, type Studio, type White } from './fxBoardTheme'
import type { BoardLayout, BoardSpec, StudioCard, WhiteCard } from './fxBoardSpec'
import { STUDIO_HERO } from './fxBoardStudioHero'
import { STUDIO_DATA_A } from './fxBoardStudioData'
import { STUDIO_DATA_B, tablePages } from './fxBoardStudioData2'
import { STUDIO_TEXT_A } from './fxBoardStudioText'
import { STUDIO_TEXT_B } from './fxBoardStudioText2'
import { WHITE_A } from './fxBoardWhite'
import { WHITE_B } from './fxBoardWhite2'
import { WHITE_C } from './fxBoardWhite3'
import type { Box } from './fxCleanKit'

export const STUDIO_CARD_DRAW: Record<string, StudioCard> = { ...STUDIO_HERO, ...STUDIO_DATA_A, ...STUDIO_DATA_B, ...STUDIO_TEXT_A, ...STUDIO_TEXT_B }
export const WHITE_CARD_DRAW: Record<string, WhiteCard> = { ...WHITE_A, ...WHITE_B, ...WHITE_C }
const ROW = new Map(BOARD_CARDS.map((r) => [r[0] as string, r]))

export const boardCardId = (v: string): BoardCardId | undefined => (ROW.has(v) ? (v as BoardCardId) : undefined)
export const isWhiteCard = (id: string): boolean => BOARD_WHITE_CARDS.has(id)
/** 字符串条目（动效参数里「；」分隔）→ 条目数组（兼容旧写法） */
export const boardItems = (raw: string): string[] =>
  raw
    .split(/[；;\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 16)
export { parseItems }

/** 这张卡用哪种版式：写了 A / B / C（或 overlay / split / full）照写的来；auto 时表格行多、时间轴节点多换全屏 */
export function layoutOf(id: BoardCardId, want: string, items = 0, longSub = false): BoardLayout {
  const map: Record<string, BoardLayout> = { a: 'A', overlay: 'A', b: 'B', split: 'B', c: 'C', full: 'C' }
  const w = map[want.toLowerCase()]
  if (w) return w
  const def = (ROW.get(id)?.[4] ?? 'B') as BoardLayout
  if (want.toLowerCase() === 'auto') {
    if (id === 'table' && items - 1 > 4) return 'C'
    if (id === 'timeline' && (items >= 6 || longSub)) return 'C'
  }
  return def
}
export type BoardThemes = { studio: Studio; white: White }
export function cardSize(s: BoardSpec, th: BoardThemes): { w: number; h: number } {
  if (isWhiteCard(s.id)) return (WHITE_CARD_DRAW[s.id] ?? WHITE_CARD_DRAW.list!).size(s, th.white)
  return (STUDIO_CARD_DRAW[s.id] ?? STUDIO_CARD_DRAW.steps!).size(s, th.studio)
}
/**
 * 把卡片画进框里：按设计尺寸等比缩放到框里放得下（不放大到超过 maxScale），
 * align 是框里的水平位置（left / center），框的顶部对齐。返回实际占的框。
 */
export function drawBoardCard(c: C, th: BoardThemes, s: BoardSpec, box: Box, o: { align?: 'left' | 'center'; maxScale?: number; valign?: 'top' | 'middle' } = {}): Box {
  const size = cardSize(s, th)
  const k = Math.min(box.w / size.w, box.h / size.h, o.maxScale ?? Infinity)
  const w = size.w * k,
    h = size.h * k
  const x = o.align === 'center' ? box.x + (box.w - w) / 2 : box.x
  const y = o.valign === 'middle' ? box.y + (box.h - h) / 2 : box.y
  c.save()
  c.translate(x, y)
  c.scale(k, k)
  if (isWhiteCard(s.id)) (WHITE_CARD_DRAW[s.id] ?? WHITE_CARD_DRAW.list!).draw(c, th.white, s, size.w, size.h)
  else (STUDIO_CARD_DRAW[s.id] ?? STUDIO_CARD_DRAW.steps!).draw(c, th.studio, s, size.w, size.h)
  c.restore()
  return { x, y, w, h }
}
export { tablePages }
