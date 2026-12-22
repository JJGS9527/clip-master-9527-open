/**
 * 律动图文 · 讲解板（fx-er2-s3）的效果定义：整片效果的参数（两套风格包、编排时间串），
 * 以及五个可以单独用的镜头效果（人物小窗、重点推近、重音轻震、板面展开、字幕底带）和缩略图。
 * 画法：整片在 fxBoardWhole.ts，卡片在 fxBoardCards.ts。
 */
import { BOARD_EFFECT_ID } from '@kb/project-schema'
import { boolParam, numParam, strParam } from './motionParams'
import type { MotionParamDef } from './motionParams'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { B, I, R, Sel, T, faceRect, frameOf, sec, timeOf } from './fxWgKit'
import { clamp, clamp01, easeInOut, prog } from './fxCleanKit'
import { paintSurface } from './fxBoardKit'
import { drawBoardCard } from './fxBoardCards'
import { specOf } from './fxBoardSpec'
import { geoOf, paintSubtitle, presenterWindow } from './fxBoardLayout'
import { FRAME_PARAM, STUDIO_LOOK_PARAMS, SUB_PARAMS, TAG_PARAMS, WHITE_LOOK_PARAMS, themesOf } from './fxBoardLooks'
import { paintBoardWhole } from './fxBoardWhole'

const defaultSlots = 12
const slot = (i: number): string => (i === 0 ? 'img' : 'img' + (i + 1))

/** 有干货风 / 白板风的卡时，那一套的外观参数才起作用（编排里每张卡带 fam；没有编排时看 mode 放哪套示例） */
const STUDIO_ON = [{ key: 'mode', is: ['studio'] }, { key: 'beats', has: '"fam":"studio"' }]
const WHITE_ON = [{ key: 'mode', is: ['board'] }, { key: 'beats', has: '"fam":"board"' }]
export const BOARD_LOOKS: MotionParamDef[] = [
  Sel('mode', '没有卡片时用哪种视觉（字幕位置、纯配音的底）', 'look', 'studio', [
    ['studio', '干货风（深色底、信息卡）'],
    ['board', '白板风（纸面、便签）']
  ]),
  ...[...STUDIO_LOOK_PARAMS, ...SUB_PARAMS, ...TAG_PARAMS].map((p) => ({
    ...p,
    whenAny: STUDIO_ON,
    ...(p.key === 'tag' ? { when: [{ key: 'column', not: [''] }] } : {})
  })),
  ...[
    ...WHITE_LOOK_PARAMS,
    FRAME_PARAM,
    Sel('camera', '白板风 · 镜头', 'anim', 'page', [
      ['page', '每张卡单独一页'],
      ['board', '整片一块白板（镜头在格子间平移，写过的留着）']
    ])
  ].map((p) => ({ ...p, whenAny: WHITE_ON }))
]

const VIDEO_EFFECTS = [
  ['frame', '讲解板 · 人物小窗'],
  ['zoom', '讲解板 · 重点推近'],
  ['shake', '讲解板 · 重音轻震'],
  ['reveal', '讲解板 · 板面展开'],
  ['caption', '讲解板 · 字幕底带']
] as const
type Aux = (typeof VIDEO_EFFECTS)[number][0]

const WINDOW_PARAMS: MotionParamDef[] = [
  Sel('mode', '视觉', 'look', 'studio', [
    ['studio', '干货风（左下圆窗）'],
    ['board', '白板风（右下相框）']
  ]),
  { ...STUDIO_LOOK_PARAMS[0]!, when: [{ key: 'mode', is: ['studio'] }] },
  { ...STUDIO_LOOK_PARAMS[1]!, when: [{ key: 'mode', is: ['studio'] }] },
  { ...WHITE_LOOK_PARAMS[0]!, when: [{ key: 'mode', is: ['board'] }] },
  { ...WHITE_LOOK_PARAMS[1]!, when: [{ key: 'mode', is: ['board'] }] },
  { ...FRAME_PARAM, when: [{ key: 'mode', is: ['board'] }] }
]

export const BOARD_EFFECTS: Eb3EffectDef[] = [
  {
    id: BOARD_EFFECT_ID,
    name: '律动图文·讲解板（整片：干货风信息卡 / 白板风便签，上卡下人、全屏讲解、人物小窗）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      ...BOARD_LOOKS,
      { ...T('title', '主题（白板风的随机种子没写时用它）', ''), hidden: true },
      T('beats', '卡片编排（工具生成，秒数与 JSON，按 | 分隔；空着放一段示例）', ''),
      { ...T('looks', '外观变更（工具生成，秒数与 JSON，按 | 分隔）', ''), hidden: true },
      { ...T('moves', '镜头编排：推近 / 轻震 / 白板总览（工具生成）', ''), hidden: true },
      { ...T('marks', '标记编排（工具生成，秒数与 JSON，按 | 分隔）', ''), hidden: true },
      B('mg', '没有真人，仅用动效和配音', 'look', false),
      B('subs', '画进时间线字幕', 'look', true),
      sec(R('hold', '卡片默认时长', 'anim', 2, 16, 0.1, 6.5)),
      ...Array.from({ length: defaultSlots }, (_, i) => I(slot(i), '截图或视频 ' + (i + 1)))
    ]
  },
  ...VIDEO_EFFECTS.map(
    ([id, name]): Eb3EffectDef => ({
      id: 'fx-er2-board-' + id,
      name,
      category: 'eb3',
      durationFrames: id === 'shake' ? 35 : 120,
      params:
        id === 'caption'
          ? [
            Sel('mode', '视觉', 'look', 'studio', [
              ['studio', '干货风'],
              ['board', '白板风（纸上深色字）']
            ]),
            { ...SUB_PARAMS[0]!, when: [{ key: 'mode', is: ['studio'] }] },
            { ...STUDIO_LOOK_PARAMS[1]!, when: [{ key: 'mode', is: ['studio'] }] },
            { ...WHITE_LOOK_PARAMS[1]!, when: [{ key: 'mode', is: ['board'] }] },
            B('subs', '画进时间线字幕', 'look', true),
            T('text', '时间线没有字幕时用的文字（**词** 标重点）', '先把**光线**找好，再按快门')
          ]
          : id === 'frame' || id === 'reveal'
            ? WINDOW_PARAMS
            : [R('strength', '幅度', 'anim', 0.05, 0.55, 0.01, id === 'zoom' ? 0.16 : 0.2)]
    })
  )
]
export const BOARD_EFFECT_IDS = new Set(BOARD_EFFECTS.map((d) => d.id))

const aux =
  (id: Aux): Eb3Painter =>
    (work, c, box, item, v, tools) => {
      const { W, H, S } = frameOf(work),
        t = timeOf(item),
        len = Math.max(0.25, item.duration ?? 3)
      const g = geoOf(W, H)
      const th = themesOf((k, d) => strParam(v, k, d))
      c.save()
      c.setTransform(1, 0, 0, 1, 0, 0)
      if (id === 'caption') {
        const text = (boolParam(v, 'subs', true) ? strParam(v, '__sub', '') : '') || strParam(v, 'text', '')
        const board = strParam(v, 'mode', 'studio') === 'board'
        paintSubtitle(c, text, g, board ? 'W' : 'A', board ? 'board' : 'studio', th, board)
      } else {
        const img = tools.snapshot('er2-board-' + id, work)
        if (img) {
          const face = faceRect(item, box)
          const k = easeInOut(prog(t, 0, Math.min(0.5, len * 0.34))) * (1 - easeInOut(prog(t, len * 0.82, len * 0.18)))
          if (id === 'frame' || id === 'reveal') {
            const board = strParam(v, 'mode', 'studio') === 'board'
            const surface = board ? th.white.surface : strParam(v, 'base', 'carbon')
            c.save()
            c.globalAlpha = Math.min(1, k * 2.5)
            if (id === 'reveal') {
              // 板面从上往下展开（白板风从左往右）
              c.beginPath()
              if (board) c.rect(0, 0, W * clamp01(k * 1.2), H)
              else c.rect(0, 0, W, H * clamp01(k * 1.2))
              c.clip()
            }
            paintSurface(c, W, H, surface, th, g.s)
            c.restore()
            presenterWindow(c, img, W, H, face, board ? g.wCircle : g.cCircle, k, board ? th.white.frame : 'squircle', th.white.ink, board ? th.white.red : th.studio.accent)
          } else if (id === 'zoom') {
            const z = 1 + k * numParam(v, 'strength', 0.16),
              cx = clamp(face.x + face.w / 2, 0, W),
              cy = clamp(face.y + face.h / 2, 0, H)
            c.drawImage(img, cx * (1 - z), cy * (1 - z), W * z, H * z)
          } else {
            const sway = S * numParam(v, 'strength', 0.2) * 0.1 * Math.sin(t * 52) * k
            c.drawImage(img, -S * 0.031 + sway, -S * 0.031 - sway * 0.37, W + S * 0.062, H + S * 0.062)
          }
        }
      }
      c.restore()
    }

export const BOARD_PAINTERS: Record<string, Eb3Painter> = {
  [BOARD_EFFECT_ID]: paintBoardWhole,
  ...Object.fromEntries(VIDEO_EFFECTS.map(([id]) => ['fx-er2-board-' + id, aux(id)]))
}

/** 效果面板的缩略图：整片画一张步骤卡，小窗类画一个示意 */
export function paintBoardThumb(c: CanvasRenderingContext2D, id: string, W: number, H: number): boolean {
  if (!BOARD_EFFECT_IDS.has(id)) return false
  const th = themesOf((_k, d) => d)
  c.save()
  paintSurface(c, W, H, id.endsWith('reveal') || id.endsWith('frame') ? 'grid' : 'carbon', th, Math.min(W, H) / 1080)
  const spec = {
    ...specOf(id === BOARD_EFFECT_ID ? 'steps' : id.endsWith('caption') ? 'warn' : 'note-wall', {
      title: id === BOARD_EFFECT_ID ? '三步搞定 **收纳**' : (BOARD_EFFECTS.find((x) => x.id === id)?.name.split(' · ')[1] ?? ''),
      note: '讲解板',
      items: id === BOARD_EFFECT_ID ? ['分类', '装箱', '贴标签'] : ['人物', '推近', '字幕']
    }),
    t: 9,
    dur: 10,
    layout: 'B' as const,
    image: null
  }
  drawBoardCard(c, th, spec, { x: W * 0.08, y: H * 0.08, w: W * 0.84, h: H * 0.84 }, { align: 'center', valign: 'middle' })
  c.restore()
  return true
}
