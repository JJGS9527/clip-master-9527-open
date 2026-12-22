/**
 * 讲解板的外观参数：两套风格包（干货风 / 白板风）的面板参数，以及「参数值 + 中途换外观」→ 主题。
 * 整片效果、单独的动效、小窗效果都从这里拿。
 */
import {
  BOARD_FRAMES,
  BOARD_HAND_FONTS,
  BOARD_MOTIONS,
  BOARD_NOTES,
  BOARD_NUMBER_FONTS,
  BOARD_PALETTES,
  BOARD_PAPERS,
  BOARD_TITLE_FONTS,
  STUDIO_ACCENTS,
  STUDIO_BASES,
  STUDIO_FINISHES,
  STUDIO_MOTIONS,
  STUDIO_SUBS,
  STUDIO_TAGS,
  STUDIO_TITLE_FONTS
} from '@kb/project-schema'
import type { MotionParamDef } from './motionParams'
import { R, Sel, T } from './fxWgKit'
import { studioTheme, whiteTheme, type Studio, type White } from './fxBoardTheme'

const opts = (rows: ReadonlyArray<readonly [string, string]>): Array<[string, string]> => rows.map(([a, b]) => [a, b])

/** 干货风的风格包参数 */
export const STUDIO_LOOK_PARAMS: MotionParamDef[] = [
  Sel('base', '干货风 · 底色', 'look', 'carbon', opts(STUDIO_BASES)),
  Sel('accent', '干货风 · 强调色', 'look', 'gold', opts(STUDIO_ACCENTS)),
  Sel('finish', '干货风 · 卡片质感', 'look', 'paper', opts(STUDIO_FINISHES)),
  Sel('titleFont', '干货风 · 标题字体', 'look', 'sans', opts(STUDIO_TITLE_FONTS)),
  Sel('numberFont', '干货风 · 数字字体', 'look', 'barlow', opts(BOARD_NUMBER_FONTS)),
  Sel('entrance', '干货风 · 卡片进场', 'anim', 'rise', opts(STUDIO_MOTIONS))
]
/** 白板风的风格包参数 */
export const WHITE_LOOK_PARAMS: MotionParamDef[] = [
  Sel('paper', '白板风 · 纸张', 'look', 'grid', opts(BOARD_PAPERS)),
  Sel('palette', '白板风 · 配色', 'look', 'classic', opts(BOARD_PALETTES)),
  Sel('boardTitleFont', '白板风 · 标题字体', 'look', 'marker', opts(BOARD_TITLE_FONTS)),
  Sel('handFont', '白板风 · 手写字体', 'look', 'longcang', opts(BOARD_HAND_FONTS)),
  Sel('noteKind', '白板风 · 便签款式', 'look', 'tape', opts(BOARD_NOTES)),
  Sel('boardMotion', '白板风 · 出场方式', 'anim', 'pop', opts(BOARD_MOTIONS)),
  R('tilt', '白板风 · 歪斜程度', 'look', 0, 2, 0.1, 1),
  T('seed', '白板风 · 随机种子（每条视频换成视频名，便签角度、侧滑方向跟着变）', '')
]
export const FRAME_PARAM = Sel('frame', '白板风 · 人物相框', 'look', 'tape', opts(BOARD_FRAMES))
export const SUB_PARAMS: MotionParamDef[] = [Sel('subStyle', '干货风 · 字幕样式', 'look', 'shadow', opts(STUDIO_SUBS))]
export const TAG_PARAMS: MotionParamDef[] = [Sel('tag', '干货风 · 栏目标签样式', 'look', 'bar', opts(STUDIO_TAGS)), T('column', '栏目标签文字（如「本期话题 · No.12」）', '')]

/** 旧参数（讲解板第一版）的值换成新参数：surface 拆成 base / paper，finish 里的便签款式挪到 noteKind */
const OLD_NOTES = new Set(['tape', 'masking', 'sticky', 'clip', 'torn', 'fold', 'pin', 'mix'])
export function normalizeLook(set: Record<string, string>): Record<string, string> {
  const out = { ...set }
  const surface = out.surface
  if (surface) {
    if (['carbon', 'ocean', 'pine', 'ivory'].includes(surface)) out.base = surface
    else if (surface !== 'auto') out.paper = surface
    delete out.surface
  }
  if (out.finish && OLD_NOTES.has(out.finish)) {
    out.noteKind = out.finish
    delete out.finish
  }
  if (out.titleFont && ['marker', 'kuaile', 'douyin', 'longcang'].includes(out.titleFont)) {
    out.boardTitleFont = out.titleFont === 'longcang' ? 'marker' : out.titleFont
    delete out.titleFont
  }
  if (out.entrance && ['pop', 'drop'].includes(out.entrance)) {
    out.boardMotion = out.entrance
    delete out.entrance
  }
  if (out.camera === 'pan' || out.camera === 'overview') out.camera = 'board'
  return out
}
export type LookGet = (key: string, def: string) => string
export function themesOf(get: LookGet, seedFallback = ''): { studio: Studio; white: White } {
  return {
    studio: studioTheme({
      surface: get('base', 'carbon'),
      accent: get('accent', 'gold'),
      finish: get('finish', 'paper'),
      titleFont: get('titleFont', 'sans'),
      numberFont: get('numberFont', 'barlow'),
      entrance: get('entrance', 'rise'),
      subStyle: get('subStyle', 'shadow'),
      tag: get('tag', 'bar'),
      column: get('column', '')
    }),
    white: whiteTheme({
      surface: get('paper', 'grid'),
      palette: get('palette', 'classic'),
      titleFont: get('boardTitleFont', 'marker'),
      handFont: get('handFont', 'longcang'),
      frame: get('frame', 'tape'),
      note: get('noteKind', 'tape'),
      entrance: get('boardMotion', 'pop'),
      tilt: Number(get('tilt', '1')),
      seed: get('seed', '') || seedFallback || 'board'
    })
  }
}
