/**
 * 律动图文 风格6「手绘讲解台」的视频效果清单（整片 fx-er2-s6）和画法登记。
 * 没有编排（直接从效果面板拖进来）时按 demoLay / demoMain / demoSide 出一个场景，方便单独用、单独调。
 */
import { HAND_ACCENTS, HAND_CARDS, HAND_EFFECT_ID, HAND_FRAMES, HAND_FRAME_LOOKS, HAND_PAPERS, HAND_PIPS, HAND_PIP_LOOKS, HAND_TOPICS, HAND_WORDS, HAND_ANIMS } from '@kb/project-schema'
import type { MotionParamDef } from './motionParams'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { B, C, I, R, Sel, T, sec } from './fxWgKit'
import { MASCOT_MOODS, OUT_IDS } from './fxHdKit'
import { paintHandThumbInto, paintHandWhole } from './fxHdWhole'
const opts = (rows: ReadonlyArray<readonly [string, string, string]>): Array<[string, string]> => rows.map(([id, name]) => [id, `${id} ${name}`])
const FONTS: Array<[string, string]> = [['marker', '霞鹜漫黑（马克笔手写）'], ['kuaile', '站酷快乐体'], ['longcang', '龙藏体（毛笔手写）'], ['douyin', '抖音美好体'], ['sans', '思源黑体']]
const hidden = (p: MotionParamDef): MotionParamDef => ({ ...p, hidden: true })
const when = (p: MotionParamDef, key: string, not: Array<string | number | boolean>): MotionParamDef => ({ ...p, when: [{ key, not }] })
const CONTENT = [...opts(HAND_CARDS), ...opts(HAND_WORDS), ...opts(HAND_TOPICS)]
export const HAND_EFFECTS: Eb3EffectDef[] = [
  {
    id: HAND_EFFECT_ID,
    name: '律动图文 · 手绘讲解台（整片）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      Sel('paper', '纸面', 'look', 'dot', opts(HAND_PAPERS)),
      Sel('accent', '强调色组', 'look', 'warm', opts(HAND_ACCENTS)),
      R('dotGap', '点阵 / 格子间距', 'look', 0.5, 2, 0.05, 1),
      R('drift', '纸面纹路移动速度', 'anim', 0, 3, 0.05, 0),
      Sel('titleFont', '标题字体', 'look', 'marker', FONTS),
      Sel('bodyFont', '正文字体', 'look', 'marker', FONTS),
      R('lineW', '手绘线粗细', 'look', 0.4, 2.5, 0.05, 1),
      R('shadow', '硬投影偏移', 'look', 0, 3, 0.05, 1),
      R('corner', '卡片圆角', 'look', 0, 3, 0.05, 1),
      R('hatchGap', '斜线填充间距', 'look', 0.5, 2.5, 0.05, 1),
      R('wobble', '轻微摇晃幅度（0 = 不晃）', 'anim', 0, 3, 0.05, 1),
      when(sec(R('wobSec', '摇晃一次几秒', 'anim', 0.8, 6, 0.1, 2.6)), 'wobble', [0]),
      B('boil', '线条抖动（手绘动画感）', 'anim', false),
      T('headTitle', '栏目条标题（空 = 不显示栏目条）', '本期重点'),
      when(T('headTag', '栏目条小标签', '干货'), 'headTitle', ['']),
      T('issue', '右上角期数（空 = 不显示）', ''),
      Sel('frameLook', '主画面大框外观（auto = 跟版式）', 'look', 'auto', [['auto', '跟版式'], ...opts(HAND_FRAME_LOOKS)]),
      Sel('pipLook', '小窗外观（auto = 跟版式）', 'look', 'auto', [['auto', '跟版式'], ...opts(HAND_PIP_LOOKS), ['hang', '挂牌'], ['cloud', '云朵'], ['player', '播放器']]),
      { ...T('frameLabel', '预览窗 / 三色窗口 / 浏览器标题栏文字', '预览'), when: [{ key: 'frameLook', is: ['auto', 'w01', 'w02', 'w03'] }] },
      { ...T('caption', '拍立得下边的字', ''), when: [{ key: 'frameLook', is: ['auto', 'w08'] }] },
      { ...T('hostName', '视频通话名牌', '主讲'), when: [{ key: 'pipLook', is: ['auto', 'o11'] }] },
      { ...C('ringColor', '圆形小窗手绘圈颜色', '#f2a33a'), when: [{ key: 'pipLook', is: ['auto', 'o01'] }] },
      B('rec', '显示 REC', 'look', true),
      B('tc', '显示时间码', 'look', true),
      B('tape', '显示纸胶带', 'look', true),
      R('hostZoom', '主画面取景推近', 'look', 0.7, 1.8, 0.01, 1),
      Sel('anim', '默认入场动画（auto = 每场轮换）', 'anim', 'auto', [['auto', '每场轮换'], ...opts(HAND_ANIMS)]),
      sec(R('inSec', '入场时长', 'anim', 0.1, 1.5, 0.01, 0.45)),
      Sel('outAnim', '出场方式', 'anim', 'fade', OUT_IDS.map((id): [string, string] => [id, { fade: '淡出', shrink: '缩小', drop: '往下掉', up: '往上收', wipe: '擦掉', none: '直接消失' }[id]])),
      when(sec(R('outSec', '出场时长', 'anim', 0, 1, 0.01, 0.3)), 'outAnim', ['none']),
      sec(R('gapIn', '各格依次出现的间隔', 'anim', 0, 0.8, 0.01, 0.22)),
      sec(R('morph', '版式切换时长', 'anim', 0.1, 1.5, 0.01, 0.5)),
      sec(R('hold', '每场默认停留', 'anim', 2, 20, 0.1, 6)),
      Sel('lowFill', '9:16 副栏空着时', 'look', 'mascot', [['mascot', '场记板小人'], ['none', '留空']]),
      when(Sel('mood', '小人表情', 'look', 'auto', [['auto', '每场轮换'], ...MASCOT_MOODS]), 'lowFill', ['none']),
      B('subs', '画进时间线字幕', 'look', true),
      Sel('subFont', '字幕字体', 'look', 'marker', FONTS),
      R('capSize', '字幕字号', 'look', 0.6, 1.8, 0.01, 1),
      R('capY', '9:16 字幕高度（画面高度比例，默认离底部 1/3）', 'look', 0.45, 0.85, 0.005, 0.667),
      R('capYB', '其他画幅字幕高度（画面高度比例，默认在底部）', 'look', 0.75, 0.96, 0.005, 0.91),
      C('subColor', '字幕颜色', '#1e1d1b'),
      C('subHot', '字幕重点词颜色', '#e0533d'),
      Sel('subAnim', '字幕入场', 'anim', 'pop', [['pop', '轻弹'], ['fade', '淡入'], ['rise', '上浮'], ['type', '打字'], ['none', '直接出现']]),
      T('sampleSub', '没有字幕时显示的示例字幕', ''),
      Sel('demoLay', '没有编排时第一场的版式', 'look', 'F01', [...opts(HAND_FRAMES), ...opts(HAND_PIPS)]),
      Sel('demoLay2', '没有编排时第二场的版式（片段后半段）', 'look', 'P01', [['none', '不换'], ...opts(HAND_FRAMES), ...opts(HAND_PIPS)]),
      Sel('demoMain', '没有编排时的主内容', 'look', 'D03', CONTENT),
      Sel('demoSide', '没有编排时的第二格', 'look', 'K02', [['none', '不放'], ...CONTENT]),
      T('demoTitle', '没有编排时的主内容标题', ''),
      T('demoItems', '没有编排时的主内容条目（分号分隔，数据写 名称=数值）', ''),
      B('mg', '没有真人（主画面那块也放内容）', 'look', false),
      hidden(T('beats', '场景编排（工具生成）', '')),
      hidden(T('heads', '栏目条换字（工具生成）', '')),
      hidden(T('looks', '换纸面 / 强调色（工具生成）', '')),
      ...Array.from({ length: 12 }, (_, i) => I(i ? 'img' + (i + 1) : 'img', '素材 ' + (i + 1)))
    ]
  }
]
export const HAND_EFFECT_IDS = new Set(HAND_EFFECTS.map((d) => d.id))
export const HAND_PAINTERS: Record<string, Eb3Painter> = { [HAND_EFFECT_ID]: paintHandWhole }
export function paintHandThumb(c: CanvasRenderingContext2D, id: string, W: number, H: number): boolean {
  if (!HAND_EFFECT_IDS.has(id)) return false
  c.save()
  paintHandThumbInto(c, W, H)
  c.restore()
  return true
}
