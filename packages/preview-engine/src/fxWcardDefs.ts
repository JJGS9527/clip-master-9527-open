/**
 * 白卡讲解的视频效果清单：整片 fx-er2-s5、15 种版式各一个独立效果（fx-er2-wcard-<版式>）、重点推近、字幕胶囊。
 * 卡片的字段和外观调节按选中的卡片写 when（只显示这张卡用得上的）；用不上纸面 / 人物窗的版式不开那几项。
 */
import { WCARD_CARDS, WCARD_EFFECT_ID, WCARD_LAYOUTS } from '@kb/project-schema'
import type { MotionParamDef } from './motionParams'
import type { Eb3EffectDef } from './fxEb3'
import { B, I, R, Sel, T, sec } from './fxWgKit'
import { WCARD_ACCENT_OPTIONS, WCARD_PAPER_OPTIONS } from './fxWcardKit'
import { WCARD_KNOBS } from './fxWcardCards'
import { WINDOW_PARAMS, morphParam, wcardLookParams } from './fxWcardKnobs'
import { slot } from './fxWcardHost'

const ACCENT = Sel('accent', '强调色', 'look', 'green', WCARD_ACCENT_OPTIONS)
const PAPER = Sel('paper', '纸面', 'look', 'warm', WCARD_PAPER_OPTIONS)
export const LOOKS = [ACCENT, PAPER]
const CARD_IDS = WCARD_CARDS.filter(([id]) => id !== 'broll').map(([id]) => id as string)
const cardOptions = WCARD_CARDS.filter(([id]) => id !== 'broll').map(([id, name]): [string, string] => [id, name])
/** 独立版式效果的默认卡片 */
export const LAYOUT_CARD: Record<string, string> = { overlay: 'hook', 'overlay-low': 'price', inset: 'quote', full: 'stat', 'full-pip': 'next', 'split-right': 'compare', 'split-bottom': 'chat' }
export const MARK_OPTIONS: Array<[string, string]> = [
  ['ok', '绿 ✓'],
  ['no', '红 ✗'],
  ['none', '不加']
]
export const LAYOUT_PREFIX = 'fx-er2-wcard-'
/** 没有人物窗的版式（真人整屏 / 纯卡片）：人物窗参数不开 */
const NO_WINDOW = new Set(['overlay', 'overlay-low', 'full'])
/** 看不见纸面的版式（真人或配图铺满整屏） */
const NO_PAPER = new Set(['overlay', 'overlay-low', 'pip-bl', 'pip-br', 'pip-round'])
const FIELD_PARAMS: Array<[string, string, string]> = [
  ['t', 'title', '标题（字段都不填时用这张卡的示例）'],
  ['k', 'kicker', '栏目小字'],
  ['n', 'note', '补充说明 / 按钮文字'],
  ['i', 'items', '条目（分号分隔，✓ / ✗ 开头标对错，数据写 名称=数值）'],
  ['s', 'source', '来源']
]
/** 卡片的字段：按卡片写 when（这张卡用不上的字段收起） */
export function cardFieldParams(cardKey = 'card'): MotionParamDef[] {
  return FIELD_PARAMS.map(([f, key, label]) => {
    const ids = CARD_IDS.filter((id) => WCARD_KNOBS[id]?.f.includes(f))
    return { ...T(key, label, ''), ...(ids.length < CARD_IDS.length ? { when: [{ key: cardKey, is: ids }] } : {}) }
  })
}
const hidden = (p: MotionParamDef): MotionParamDef => ({ ...p, hidden: true })

export const WCARD_EFFECTS: Eb3EffectDef[] = [
  {
    id: WCARD_EFFECT_ID,
    name: '律动图文 · 白卡讲解（整片）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      ...LOOKS,
      Sel('talk', '没有卡片时的真人画面', 'look', 'full', [
        ['full', '真人整屏'],
        ['inset', '纸面相框']
      ]),
      T('kicker', '栏目小字（纯配音时字幕卡上方 / 没有编排时的卡片）', ''),
      T('legal', '底部免责声明（整段常驻）', ''),
      // 没有编排（直接从效果面板拖进来）：开头、结尾是真人，中间出这一张卡
      Sel('card', '没有编排时显示的卡片', 'look', 'list', cardOptions),
      Sel('layout', '没有编排时的版式', 'look', 'split', WCARD_LAYOUTS.filter((l) => l[2] === 'card').map(([id, name]): [string, string] => [id, name])),
      ...cardFieldParams().filter((p) => p.key !== 'kicker'),
      ...wcardLookParams(CARD_IDS, { whenKey: 'card' }),
      ...WINDOW_PARAMS,
      morphParam(),
      R('capSize', '字幕字号', 'look', 0.5, 2, 0.01, 1),
      hidden(T('beats', '卡片编排（工具生成，秒数与 JSON，按 | 分隔）', '')),
      hidden(T('ticks', '逐条出现的条目（工具生成）', '')),
      hidden(T('chips', '标签条（工具生成）', '')),
      hidden(T('names', '人名条（工具生成）', '')),
      hidden(T('moves', '推近 / 轻震（工具生成）', '')),
      hidden(T('legals', '免责声明变更（工具生成）', '')),
      hidden(T('looks', '换纸面 / 强调色 / 真人画面（工具生成）', '')),
      B('mg', '没有真人，仅用卡片和配音', 'look', false),
      B('subs', '画进时间线字幕', 'look', true),
      sec(R('hold', '分屏卡片默认时长', 'anim', 2, 20, 0.1, 7)),
      ...Array.from({ length: 12 }, (_, i) => I(slot(i), '配图或视频 ' + (i + 1)))
    ]
  },
  ...WCARD_LAYOUTS.map(([id, name, kind]): Eb3EffectDef => {
    // 价签卡、避坑卡不用强调色：选它们时强调色收起
    const accent = kind === 'media' ? ACCENT : { ...ACCENT, when: [{ key: 'card', not: ['price', 'avoid'] }] }
    const common = [accent, ...(NO_PAPER.has(id) ? [] : [PAPER]), ...(NO_WINDOW.has(id) ? [] : WINDOW_PARAMS), sec(R('inSec', '版式展开时长', 'anim', 0.1, 2.5, 0.05, 0.45))]
    return {
      id: LAYOUT_PREFIX + id,
      name: '白卡讲解 · ' + name,
      category: 'eb3',
      durationFrames: 150,
      params:
        kind === 'media'
          ? [
            ...common,
            I('img', '配图或视频'),
            ...(id === 'duo' ? [I('img2', '第二张配图')] : []),
            T('text', '标签', '在手背上试色'),
            Sel('mark', '标签图标', 'look', 'ok', MARK_OPTIONS),
            R('chipSize', '标签字号', 'look', 0.5, 2, 0.01, 1),
            R('push', '配图慢推幅度', 'anim', 0, 0.2, 0.005, 0.04)
          ]
          : [...common, Sel('card', '卡片', 'look', LAYOUT_CARD[id] ?? 'list', cardOptions), ...cardFieldParams(), ...wcardLookParams(CARD_IDS, { whenKey: 'card' })]
    }
  }),
  { id: LAYOUT_PREFIX + 'punch', name: '白卡讲解 · 重点推近', category: 'eb3', durationFrames: 45, params: [R('strength', '推近幅度', 'anim', 0.04, 0.4, 0.01, 0.12)] },
  {
    id: LAYOUT_PREFIX + 'caption',
    name: '白卡讲解 · 字幕胶囊',
    category: 'eb3',
    durationFrames: 120,
    params: [ACCENT, B('subs', '画进时间线字幕', 'look', true), T('text', '时间线没有字幕时用的文字', '先照顾好**自己**'), R('capSize', '字幕字号', 'look', 0.5, 2, 0.01, 1), R('capBg', '底色不透明度', 'look', 0, 1, 0.01, 0.86), R('capY', '垂直位置', 'look', 0.1, 0.95, 0.01, 0.8)]
  }
]
export const WCARD_EFFECT_IDS = new Set(WCARD_EFFECTS.map((d) => d.id))
