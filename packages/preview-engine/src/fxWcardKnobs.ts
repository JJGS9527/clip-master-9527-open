/**
 * 白卡讲解卡片的外观参数（动效窗口、视频效果共用）：按卡片能用上的调节开参数，读回 WcardLook。
 * 默认值 = 原来的画面（倍数 1、pop 入场、黑体、数字滚动开）。
 */
import { WCARD_BY_ID } from '@kb/project-schema'
import type { MotionParamDef, MotionValues } from './motionParams'
import { wcardItems } from './fxWcardKit'
import { boolParam, numParam, strParam } from './motionParams'
import { B, R, Sel, sec } from './fxWgKit'
import type { Fam } from './fxCleanKit'
import { WCARD_KNOBS, wcardChrome, type WcardKnobs } from './fxWcardCards'
import type { WcardLook } from './fxWcardStack'

export const WCARD_FONTS: Array<[string, string]> = [
  ['sans', '思源黑体'],
  ['heavy', '特粗黑体'],
  ['round', '圆体'],
  ['serif', '宋体'],
  ['kai', '楷体']
]
export const WCARD_ENTERS: Array<[string, string]> = [
  ['pop', '弹起'],
  ['none', '直接出现'],
  ['fade', '淡入'],
  ['rise', '上浮'],
  ['slide', '从左滑入']
]
const FONT_IDS = new Set(WCARD_FONTS.map(([id]) => id))

type When = MotionParamDef['when']
/** 一组卡片的外观参数；ids = 这些参数对哪几种卡起作用（视频效果里按 card 选项写 when），只给一种卡时不写 when */
export function wcardLookParams(ids: readonly string[], opt: { whenKey?: string } = {}): MotionParamDef[] {
  const has = (pick: (k: WcardKnobs) => boolean): string[] => ids.filter((id) => WCARD_KNOBS[id] && pick(WCARD_KNOBS[id]!))
  const when = (list: string[]): When => (opt.whenKey && list.length < ids.length ? [{ key: opt.whenKey, is: list }] : undefined)
  const add = (list: string[], def: MotionParamDef): MotionParamDef[] => (list.length ? [{ ...def, ...(when(list) ? { when: when(list) } : {}) }] : [])
  const tone = has((k) => k.tone)
  const firstTone = wcardChrome(tone[0] ?? 'hook')
  return [
    ...add(
      tone,
      Sel('cardTone', '卡片底色', 'look', ids.length === 1 ? firstTone : 'auto', [
        ...(ids.length === 1 ? [] : ([['auto', '随卡片']] as Array<[string, string]>)),
        ['white', '白卡'],
        ['dark', '深色卡']
      ])
    ),
    ...add(has((k) => k.radius), R('corner', '圆角倍数', 'look', 0, 3, 0.05, 1)),
    ...add(has((k) => k.shadow), R('cardShadow', '投影强度', 'look', 0, 3, 0.05, 1)),
    ...add([...ids], R('titleSize', '标题与栏目字号', 'look', 0.6, 1.6, 0.01, 1)),
    ...add(has((k) => k.text), R('textSize', '正文字号', 'look', 0.6, 1.6, 0.01, 1)),
    ...add(has((k) => k.font), Sel('titleFont', '标题字体', 'look', 'sans', WCARD_FONTS)),
    ...add([...ids], Sel('enter', '卡片入场', 'anim', 'pop', WCARD_ENTERS)),
    ...add([...ids], R('pace', '入场快慢（倍）', 'anim', 0.4, 2.5, 0.05, 1)),
    ...add(has((k) => k.stagger), R('stagger', '依次出现的间隔（倍）', 'anim', 0.3, 3, 0.05, 1)),
    ...add(has((k) => k.count), B('countUp', '数字从 0 滚上去', 'anim', true))
  ]
}

/** 读回外观（没写的保持默认） */
export function wcardLookOf(v: MotionValues): WcardLook {
  const tone = strParam(v, 'cardTone', 'auto')
  const font = strParam(v, 'titleFont', 'sans')
  return {
    tone: tone === 'white' || tone === 'dark' ? tone : undefined,
    radius: numParam(v, 'corner', 1),
    shadow: numParam(v, 'cardShadow', 1),
    title: numParam(v, 'titleSize', 1),
    text: numParam(v, 'textSize', 1),
    font: (FONT_IDS.has(font) ? font : 'sans') as Fam,
    enter: strParam(v, 'enter', 'pop'),
    pace: numParam(v, 'pace', 1),
    stagger: numParam(v, 'stagger', 1),
    count: boolParam(v, 'countUp', true)
  }
}

/** 这张卡的字：都没填就用卡片表里的示例（视频效果从面板直接拖进来时有字可看） */
export function contentOf(id: string, v: MotionValues) {
  const ex = WCARD_BY_ID.get(id)
  const keys = ['title', 'kicker', 'note', 'items', 'source'] as const
  const typed = keys.some((key) => strParam(v, key, '').trim())
  const pick = (key: (typeof keys)[number], i: number): string => (typed ? strParam(v, key, '') : key === 'source' ? '' : String(ex?.[i] ?? ''))
  return { title: pick('title', 4), kicker: pick('kicker', 6), note: pick('note', 7), items: wcardItems(pick('items', 5)), source: pick('source', 0) }
}

/** 版式效果 / 整片的人物窗参数 */
export const WINDOW_PARAMS: MotionParamDef[] = [
  R('winCorner', '人物窗圆角倍数', 'look', 0, 3, 0.05, 1),
  R('winShadow', '人物窗投影强度', 'look', 0, 3, 0.05, 1)
]
export const morphParam = (def = 0.45): MotionParamDef => sec(R('morph', '版式切换时长', 'anim', 0.1, 1.5, 0.05, def))
