import { withPaintObjects } from './paintObjects'
/**
 * 视频效果「人物聚焦」分类（fx-eb1-*）：按工作区《剪辑技巧整理》文档里的口播 / vlog / 网感 / 剧情手法做的画面效果。
 * 都在 work 阶段改写本层画面（预览、缩略图、导出同一条管线）；人像按人脸框取景（AppliedEffect.face，没有就按口播构图猜）。
 *
 * - fx-eb1-focus     圆形聚焦：画面从全屏收成对准人脸的圆 / 圆角方，圈外同画面虚化压暗，白圈 + 声波小弧 + 旁边重点词
 * - fx-eb1-dimword   压暗竖排重点词：整屏虚化压暗，重点词竖排逐字落下
 * - fx-eb1-spot      人物聚焦光圈：推近一点，光圈外去色压暗，头顶一个会晃的重点符号（疑问 / 感叹）
 * - fx-eb1-vignette  情绪暗角：说到低落 / 悬疑的词时暗角压上来（黑 / 冷蓝 / 暖褐 / 暗红），可带轻微去色、呼吸
 * - fx-eb1-sink      情绪下沉：画面一点点褪成灰、变暗、带颗粒，自嘲 / 负面句用
 * - fx-eb1-suspense  悬疑推近：慢慢推向人脸 + 青绿冷调 + 暗角 + 遮幅黑边 + 轻微手持晃
 * - fx-eb1-reaction  反应色闪推近：冲击推近 + 闪白 + 整屏染色（冷蓝 / 粉红 / 明黄 / 黑白）+ 抖动大字
 * - fx-eb1-quad      四分屏搞笑转场：画面变成 2×2 四格依次弹出，中间压一块斜贴的字牌
 * - fx-eb1-parallel  并列句多窗：2–4 个圆角 / 圆形人像窗按时间依次出现，说完的那几个压暗（谁说话谁亮）
 * - fx-eb1-heart     心形羽化窗：波点 / 星星 / 格子糖果底上，人像在羽化的心形 / 星形 / 圆形窗里，四周小星星闪
 * - fx-eb1-dv        DV 记录感：REC 闪点、时间码、电量、取景角框、橙色日期戳，轻微暖调 + 扫描线 + 颗粒
 * - fx-eb1-memory    回忆滤镜：上下遮幅、暖色褪色、高光柔光晕、颗粒、轻微闪烁、四周柔焦、左侧暖色漏光、灰尘划痕
 * - fx-eb1-rewind    倒带回溯：画面从大缩到正常、逐渐去色，横向撕裂条 + 噪点带 + ◀◀ 倒带标
 * - fx-eb1-jdrama    日剧暖调：黄橙暖色、抬黑褪色、高光柔光、略降饱和
 * - fx-eb1-tiny      缩小人物·巨字：人缩成一张白边小卡，上方一行巨字砸下来，小卡左右晃
 * - fx-eb1-surround  四周铺素材：人缩到中间，四个角依次弹出图标卡（列举「塔罗、星座、MBTI…」时用）
 * - fx-eb1-lightleak 胶片漏光：暖光从画边漫进来、慢慢挪，高光红晕 + 灰尘划痕 + 颗粒，可加胶片齿孔边 / 柔白圆角边
 * - fx-eb1-bokeh     梦幻光斑：柔焦 + 粉嫩褪色 + 往上飘的焦外光斑（避开脸）+ 星光
 * - fx-eb1-scrapbook 手帐拼贴页：人像缩成一张白边照片贴在方格 / 点阵 / 横线 / 牛皮纸本上，两条和纸胶带、手写标题、小涂鸦
 * - fx-eb1-crayon    蜡笔涂鸦：按人脸位置画一组会抖的蜡笔涂鸦（开心光芒 / 心动爱心 / 害羞腮红 / 灵光灯泡 / 委屈泪痕）
 *
 * 后四个的手作笔触（蜡笔线、涂鸦、和纸胶带、漏光、光斑）在 eb1Craft.ts，和人物聚焦 的动效 / 贴纸 / 转场共用一套。
 *
 * 声音不在效果里：配哪个音效写在音画搭配表里（效果 + add_sfx 一起落）。
 */

import { contentRect, solveHostCrop, drawHostCrop } from './hostFraming'
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import {
  BOKEH_OPTIONS,
  LEAK_OPTIONS,
  bokeh,
  boilSeed,
  doodle,
  filmDust,
  glint,
  inkStrokes,
  lightLeak,
  strokePath,
  washi,
  wobbleStrokes,
  type BokehTone,
  type CraftStrokes,
  type DoodleKind,
  type LeakSide,
  type LeakTone
} from './eb1Craft'
import {
  B,
  C,
  R,
  Sel as S,
  T,
  capsule,
  circlePath,
  clamp,
  clamp01,
  drawRun,
  easeOutBack,
  easeOutCubic,
  emoji,
  faceRect,
  fitSize,
  frameOf,
  hash,
  label,
  lerp,
  listOf,
  markup,
  plain,
  runWidth,
  sec,
  setFont,
  timeOf,
  type Box,
  type Ctx,
  type FxItem
} from './fxWgKit'

export type Eb1EffectDef = { id: string; name: string; category: 'eb1'; durationFrames: number; params: MotionParamDef[] }

export interface Eb1Tools {
  values: (item: FxItem) => MotionValues
  snapshot: (slot: string, work: HTMLCanvasElement) => HTMLCanvasElement | null
}

const TAU = Math.PI * 2

const BG_KINDS: Array<[string, string]> = [
  ['blur', '同画面虚化'],
  ['black', '黑底'],
  ['white', '白底'],
  ['color', '纯色']
]

const CRAYON_THEMES: Array<[string, string]> = [
  ['sunny', '开心：头顶光芒 + 小花'],
  ['love', '心动：围着脸的小爱心'],
  ['shy', '害羞：脸颊腮红 + 斜线'],
  ['idea', '灵感：头顶小灯泡'],
  ['cry', '委屈：两道泪痕']
]

export const EB1_EFFECT_ASSETS: Eb1EffectDef[] = [
  {
    id: 'fx-eb1-focus',
    name: '圆形聚焦（圈外虚化压暗 + 白圈 + 声波）',
    category: 'eb1',
    durationFrames: 90,
    params: [
      S('shape', '形状', 'look', 'circle', [
        ['circle', '圆形'],
        ['round', '圆角方']
      ]),
      R('size', '聚焦框大小（短边比例）', 'transform', 0.3, 0.95, 0.01, 0.62),
      S('outside', '框外', 'look', 'blur', [
        ['blur', '同画面虚化压暗'],
        ['dim', '原画面压暗'],
        ['black', '黑底'],
        ['white', '白底']
      ]),
      R('dim', '框外压暗', 'look', 0, 0.95, 0.01, 0.55),
      R('ring', '白圈粗细', 'look', 0, 20, 0.5, 6),
      C('ringColor', '白圈颜色', '#ffffff'),
      B('waves', '圈旁声波小弧（扩音器感）', 'look', true),
      T('text', '旁边的重点词（**词** 换色，留空不显示）', ''),
      C('textColor', '重点词颜色', '#fff6c8'),
      { ...C('accent', '强调色', '#ffb36b'), when: [{ key: 'text', has: '**' }] },
      sec(R('inSec', '收缩时长', 'anim', 0.05, 1.2, 0.01, 0.25)),
      sec(R('outSec', '结尾放开时长（0 = 不放开）', 'anim', 0, 1, 0.01, 0.18))
    ]
  },
  {
    id: 'fx-eb1-dimword',
    name: '压暗竖排重点词（整屏虚化 + 大字逐字落下）',
    category: 'eb1',
    durationFrames: 75,
    params: [
      T('text', '重点词（**词** 换色）', '信息**壁垒**'),
      S('layout', '排法', 'look', 'vertical', [
        ['vertical', '竖排'],
        ['row', '横排']
      ]),
      S('side', '位置', 'transform', 'center', [
        ['center', '画面中间'],
        ['left', '左侧'],
        ['right', '右侧']
      ]),
      R('size', '字号（短边比例）', 'look', 0.06, 0.4, 0.005, 0.16),
      R('blur', '背景虚化', 'look', 0, 1, 0.01, 0.55),
      R('dim', '背景压暗', 'look', 0, 0.9, 0.01, 0.5),
      C('color', '字色', '#ffffff'),
      C('accent', '强调色', '#ffd76a'),
      T('sub', '小字注释（留空不显示）', ''),
      sec(R('inSec', '压暗时长', 'anim', 0.05, 1.2, 0.01, 0.3)),
      sec(R('stagger', '逐字间隔', 'anim', 0.02, 0.3, 0.005, 0.08))
    ]
  },
  {
    id: 'fx-eb1-spot',
    name: '人物聚焦光圈（圈外去色压暗 + 头顶符号）',
    category: 'eb1',
    durationFrames: 75,
    params: [
      R('radius', '光圈半径（短边比例）', 'transform', 0.15, 0.8, 0.01, 0.4),
      R('soft', '光圈边缘柔和', 'look', 0.05, 0.8, 0.01, 0.35),
      R('dark', '圈外压暗', 'look', 0, 1, 0.01, 0.7),
      R('gray', '圈外去色', 'look', 0, 1, 0.01, 0.65),
      R('zoom', '推近倍数', 'look', 1, 1.4, 0.01, 1.08),
      T('text', '头顶符号 / 短词（留空不显示）', '？'),
      S('textPos', '符号位置', 'transform', 'above', [
        ['above', '头顶'],
        ['side', '脸旁'],
        ['below', '下巴下']
      ]),
      C('color', '符号颜色', '#ffe14d'),
      sec(R('inSec', '入场时长', 'anim', 0.05, 1.2, 0.01, 0.35))
    ]
  },
  {
    id: 'fx-eb1-vignette',
    name: '情绪暗角（低落 / 悬疑时压上来）',
    category: 'eb1',
    durationFrames: 75,
    params: [
      R('amount', '暗角浓度', 'look', 0, 1, 0.01, 0.78),
      R('size', '中间留亮范围', 'look', 0.1, 0.9, 0.01, 0.42),
      R('feather', '过渡宽度', 'look', 0.1, 1.2, 0.01, 0.6),
      S('tone', '暗角颜色', 'look', 'black', [
        ['black', '黑'],
        ['blue', '冷蓝'],
        ['warm', '暖褐'],
        ['red', '暗红']
      ]),
      R('desat', '顺带去色', 'look', 0, 1, 0.01, 0.2),
      B('pulse', '慢慢呼吸', 'anim', false),
      sec(R('inSec', '压上来的时长', 'anim', 0.05, 1.5, 0.01, 0.35)),
      sec(R('outSec', '结尾散开时长', 'anim', 0, 1.5, 0.01, 0.3))
    ]
  },
  {
    id: 'fx-eb1-sink',
    name: '情绪下沉（逐渐褪灰 + 变暗 + 颗粒）',
    category: 'eb1',
    durationFrames: 90,
    params: [
      R('sat', '最终饱和度（0 = 全灰）', 'look', 0, 1, 0.01, 0.05),
      R('dark', '变暗', 'look', 0, 0.6, 0.01, 0.2),
      R('grain', '颗粒', 'look', 0, 1, 0.01, 0.2),
      R('drift', '慢慢推近', 'look', 0, 0.12, 0.002, 0.035),
      C('tint', '冷色罩', '#6f7f99'),
      R('tintAmt', '冷色罩浓度', 'look', 0, 0.6, 0.01, 0.18),
      sec(R('overSec', '褪色用时', 'anim', 0.2, 5, 0.05, 1.3))
    ]
  },
  {
    id: 'fx-eb1-suspense',
    name: '悬疑推近（慢推 + 冷调 + 暗角 + 遮幅）',
    category: 'eb1',
    durationFrames: 120,
    params: [
      R('zoom', '推到多近', 'look', 1, 1.6, 0.01, 1.22),
      S('tint', '色调', 'look', 'teal', [
        ['teal', '青绿'],
        ['blue', '冷蓝'],
        ['none', '不调色']
      ]),
      R('vignette', '暗角', 'look', 0, 1, 0.01, 0.65),
      B('bars', '上下遮幅黑边', 'look', true),
      R('barSize', '遮幅高度（画高比例）', 'look', 0, 0.18, 0.002, 0.075),
      R('shake', '手持晃动', 'look', 0, 1, 0.01, 0.15),
      sec(R('overSec', '推近用时', 'anim', 0.3, 8, 0.05, 2.6))
    ]
  },
  {
    id: 'fx-eb1-reaction',
    name: '反应色闪推近（冲击推近 + 染色 + 抖动大字）',
    category: 'eb1',
    durationFrames: 45,
    params: [
      S('tint', '染色', 'look', 'blue', [
        ['blue', '冷蓝（尴尬 / 无语）'],
        ['pink', '粉红（害羞 / 心动）'],
        ['yellow', '明黄（震惊 / 兴奋）'],
        ['gray', '黑白（心死 / 绝望）']
      ]),
      R('zoom', '推近倍数', 'look', 1, 1.8, 0.01, 1.3),
      R('shake', '抖动', 'look', 0, 1, 0.01, 0.6),
      B('flash', '开头闪白', 'look', true),
      T('text', '大字（留空不显示）', '准备'),
      R('size', '大字字号（短边比例）', 'look', 0.05, 0.3, 0.005, 0.13),
      C('textColor', '大字颜色', '#ffe600'),
      C('stroke', '描边颜色', '#111111'),
      sec(R('inSec', '推近时长', 'anim', 0.05, 0.6, 0.01, 0.16))
    ]
  },
  {
    id: 'fx-eb1-quad',
    name: '四分屏搞笑转场（四格依次弹出 + 中间字牌）',
    category: 'eb1',
    durationFrames: 45,
    params: [
      T('text', '中间字牌（留空不显示）', '专业转场'),
      R('gap', '格子间距', 'look', 0, 0.05, 0.001, 0.012),
      C('border', '格子描边', '#ffffff'),
      C('bg', '底色', '#121212'),
      B('mirror', '右边两格镜像', 'look', true),
      B('tint', '四格各一种色调', 'look', true),
      C('labelBg', '字牌底色', '#ffffff'),
      C('labelColor', '字牌字色', '#111111'),
      sec(R('stagger', '四格错开', 'anim', 0, 0.3, 0.005, 0.07)),
      sec(R('inSec', '单格弹出时长', 'anim', 0.05, 0.8, 0.01, 0.22))
    ]
  },
  {
    id: 'fx-eb1-parallel',
    name: '并列句多窗（依次出现，谁说话谁亮）',
    category: 'eb1',
    durationFrames: 120,
    params: [
      R('count', '窗口数', 'look', 2, 4, 1, 3),
      S('layout', '排法', 'transform', 'vertical', [
        ['vertical', '竖排（横屏自动横排）'],
        ['row', '横排'],
        ['stair', '斜排阶梯']
      ]),
      S('shape', '窗口形状', 'look', 'round', [
        ['round', '圆角方'],
        ['circle', '圆形']
      ]),
      R('round', '圆角（0–0.5）', 'look', 0, 0.5, 0.01, 0.3),
      T('times', '每个窗口出现的秒（相对效果条起点，逗号分隔；留空 = 均分）', ''),
      T('labels', '每个窗口旁的字（| 分隔，留空不显示）', ''),
      R('dim', '说完的窗口压暗', 'look', 0, 0.9, 0.01, 0.55),
      R('border', '描边粗细', 'look', 0, 14, 0.5, 4),
      C('activeColor', '正在说的那个描边色', '#ffe36e'),
      S('bg', '背景', 'look', 'blur', BG_KINDS),
      C('bgColor', '纯色背景', '#1c1c22'),
      R('faceFrac', '脸占窗口高', 'transform', 0.2, 0.7, 0.01, 0.42)
    ]
  },
  {
    id: 'fx-eb1-heart',
    name: '心形羽化窗（糖果底 + 小星星）',
    category: 'eb1',
    durationFrames: 120,
    params: [
      S('shape', '窗口形状', 'look', 'heart', [
        ['heart', '心形'],
        ['star', '星形'],
        ['circle', '圆形']
      ]),
      R('size', '窗口大小（短边比例）', 'transform', 0.35, 1, 0.01, 0.78),
      R('feather', '边缘羽化', 'look', 0, 1, 0.01, 0.45),
      S('pattern', '底纹', 'look', 'dots', [
        ['dots', '波点'],
        ['stars', '小星星'],
        ['grid', '格子'],
        ['plain', '纯色']
      ]),
      C('bgColor', '底色', '#ffd9e4'),
      C('ink', '底纹颜色', '#ffffff'),
      B('deco', '四周小星星闪', 'look', true),
      C('decoColor', '小星星颜色', '#ffffff'),
      sec(R('inSec', '弹出时长', 'anim', 0.05, 1, 0.01, 0.35))
    ]
  },
  {
    id: 'fx-eb1-dv',
    name: 'DV 记录感（REC + 时间码 + 日期戳）',
    category: 'eb1',
    durationFrames: 150,
    params: [
      T('date', '日期戳（留空不显示）', '2026.11.05'),
      B('rec', 'REC 闪点', 'look', true),
      B('timecode', '时间码', 'look', true),
      B('battery', '电量', 'look', true),
      B('corners', '取景角框', 'look', true),
      R('warm', '暖调', 'look', 0, 1, 0.01, 0.35),
      R('soft', '柔焦', 'look', 0, 1, 0.01, 0.3),
      R('scan', '扫描线', 'look', 0, 1, 0.01, 0.25),
      R('grain', '颗粒', 'look', 0, 1, 0.01, 0.3),
      C('hudColor', '界面颜色', '#ffffff'),
      C('dateColor', '日期颜色', '#ffb347')
    ]
  },
  {
    id: 'fx-eb1-memory',
    name: '回忆滤镜（遮幅 + 暖褪色 + 柔光 + 颗粒）',
    category: 'eb1',
    durationFrames: 150,
    params: [
      R('bars', '上下遮幅（画高比例）', 'look', 0, 0.2, 0.002, 0.1),
      R('warm', '暖色', 'look', 0, 1, 0.01, 0.55),
      R('fade', '褪色抬黑', 'look', 0, 1, 0.01, 0.3),
      R('glow', '高光柔光', 'look', 0, 1, 0.01, 0.5),
      R('edge', '四周柔焦', 'look', 0, 1, 0.01, 0.45),
      R('grain', '颗粒', 'look', 0, 1, 0.01, 0.35),
      R('flicker', '闪烁', 'look', 0, 1, 0.01, 0.3),
      R('leak', '暖色漏光', 'look', 0, 1, 0.01, 0.3),
      R('dust', '灰尘划痕', 'look', 0, 1, 0.01, 0.25),
      sec(R('inSec', '进入回忆的时长', 'anim', 0, 1.5, 0.01, 0.4))
    ]
  },
  {
    id: 'fx-eb1-rewind',
    name: '倒带回溯（由大到小 + 去色 + 撕裂条 + ◀◀）',
    category: 'eb1',
    durationFrames: 60,
    params: [
      R('zoomFrom', '开始时放大到', 'look', 1, 1.7, 0.01, 1.3),
      R('desat', '去色程度', 'look', 0, 1, 0.01, 1),
      R('jitter', '横向撕裂', 'look', 0, 1, 0.01, 0.5),
      R('noise', '噪点带', 'look', 0, 1, 0.01, 0.5),
      T('hud', '左上角文字（留空不显示）', 'REWIND'),
      C('hudColor', '文字颜色', '#ffffff'),
      sec(R('overSec', '缩小 + 去色用时', 'anim', 0.2, 5, 0.05, 1.5))
    ]
  },
  {
    id: 'fx-eb1-jdrama',
    name: '日剧暖调（黄橙暖色 + 抬黑 + 柔光）',
    category: 'eb1',
    durationFrames: 150,
    params: [
      R('warm', '暖色', 'look', 0, 1, 0.01, 0.6),
      R('fade', '抬黑褪色', 'look', 0, 1, 0.01, 0.35),
      R('bloom', '高光柔光', 'look', 0, 1, 0.01, 0.35),
      R('sat', '饱和度', 'look', 0.4, 1.4, 0.01, 0.92),
      R('grain', '颗粒', 'look', 0, 1, 0.01, 0.12),
      sec(R('inSec', '渐入时长（0 = 直接上）', 'anim', 0, 1.5, 0.01, 0))
    ]
  },
  {
    id: 'fx-eb1-tiny',
    name: '缩小人物·巨字（小卡 + 上方巨字砸下）',
    category: 'eb1',
    durationFrames: 75,
    params: [
      T('text', '巨字（**词** 换色）', '我**裂开**了'),
      R('size', '巨字字号（短边比例）', 'look', 0.08, 0.4, 0.005, 0.2),
      R('card', '小卡宽度（画宽比例）', 'transform', 0.22, 0.7, 0.01, 0.42),
      S('bg', '背景', 'look', 'paper', [
        ['paper', '米色纸'],
        ['black', '黑底'],
        ['blur', '同画面虚化'],
        ['color', '纯色']
      ]),
      C('bgColor', '纯色背景', '#f4ecdf'),
      C('textColor', '字色', '#1f1f1f'),
      C('accent', '强调色', '#ff5a4f'),
      B('wobble', '小卡左右晃', 'anim', true),
      sec(R('inSec', '缩小时长', 'anim', 0.05, 1, 0.01, 0.26))
    ]
  },
  {
    id: 'fx-eb1-surround',
    name: '四周铺素材（人在中间，四角依次弹卡）',
    category: 'eb1',
    durationFrames: 120,
    params: [
      T('items', '四个词（| 分隔）', '塔罗牌|星座|MBTI|烧香'),
      T('icons', '四个图标 emoji（| 分隔）', '🔮|⭐|🧠|🙏'),
      T('times', '每张卡出现的秒（逗号分隔；留空 = 均分）', ''),
      R('main', '中间人像宽度（画宽比例）', 'transform', 0.3, 0.75, 0.01, 0.5),
      C('cardColor', '卡片底色', '#ffffff'),
      C('textColor', '卡片字色', '#222222'),
      S('bg', '背景', 'look', 'blur', BG_KINDS),
      C('bgColor', '纯色背景', '#1c1c22')
    ]
  },
  {
    id: 'fx-eb1-lightleak',
    name: '胶片漏光（暖光从画边漫进来 + 高光红晕 + 灰尘颗粒）',
    category: 'eb1',
    durationFrames: 150,
    params: [
      S('tone', '漏光颜色', 'look', 'warm', LEAK_OPTIONS),
      S('side', '光从哪边来', 'look', 'right', [
        ['right', '右边'],
        ['left', '左边'],
        ['top', '上边'],
        ['bottom', '下边'],
        ['auto', '绕着画面慢慢走']
      ]),
      R('amount', '漏光强度', 'look', 0, 1, 0.01, 0.6),
      R('speed', '光挪动速度', 'anim', 0, 3, 0.05, 1),
      R('halation', '高光红晕', 'look', 0, 1, 0.01, 0.35),
      R('fade', '褪色抬黑', 'look', 0, 1, 0.01, 0.2),
      R('dust', '灰尘划痕', 'look', 0, 1, 0.01, 0.35),
      R('grain', '颗粒', 'look', 0, 1, 0.01, 0.25),
      S('border', '画面边框', 'look', 'none', [
        ['none', '不加'],
        ['film', '胶片齿孔边'],
        ['soft', '柔白圆角边']
      ]),
      sec(R('inSec', '渐入时长', 'anim', 0, 1.5, 0.01, 0.5))
    ]
  },
  {
    id: 'fx-eb1-bokeh',
    name: '梦幻光斑（柔焦 + 飘浮光斑 + 星光，避开脸）',
    category: 'eb1',
    durationFrames: 120,
    params: [
      S('tone', '光斑颜色', 'look', 'cream', BOKEH_OPTIONS),
      R('count', '光斑数量', 'look', 4, 40, 1, 16),
      R('size', '光斑大小（短边比例）', 'look', 0.02, 0.2, 0.005, 0.075),
      R('amount', '光斑亮度', 'look', 0, 1, 0.01, 0.6),
      R('soft', '柔焦', 'look', 0, 1, 0.01, 0.4),
      R('pastel', '粉嫩褪色', 'look', 0, 1, 0.01, 0.25),
      R('drift', '飘动', 'anim', 0, 2, 0.05, 0.6),
      B('avoidFace', '脸上不放光斑', 'look', true),
      B('glints', '星光点缀', 'look', true),
      sec(R('inSec', '渐入时长', 'anim', 0, 1.5, 0.01, 0.5))
    ]
  },
  {
    id: 'fx-eb1-scrapbook',
    name: '手帐拼贴页（人像贴在本子上 + 和纸胶带 + 手写标题 + 小涂鸦）',
    category: 'eb1',
    durationFrames: 120,
    params: [
      T('title', '手写标题（**词** 换色，留空不显示）', '今天也要**好好吃饭**'),
      T('note', '角落小字（留空不显示）', 'day 03'),
      S('paper', '纸', 'look', 'grid', [
        ['grid', '方格本'],
        ['dots', '点阵本'],
        ['lines', '横线本'],
        ['kraft', '牛皮纸']
      ]),
      C('paperColor', '纸色（牛皮纸自动换成牛皮色）', '#fbf7ef'),
      R('size', '照片宽度（竖屏画宽比例）', 'transform', 0.4, 0.92, 0.01, 0.74),
      R('tilt', '照片歪斜（度）', 'look', -12, 12, 0.5, -3),
      C('tape', '胶带颜色 1', '#f6c9a8'),
      C('tape2', '胶带颜色 2', '#bcd8e8'),
      C('ink', '手写字色', '#4a3f38'),
      C('accent', '强调色 / 涂鸦色', '#e0786a'),
      B('doodles', '画小涂鸦', 'look', true),
      sec(R('inSec', '缩成照片的时长', 'anim', 0.05, 1.2, 0.01, 0.45))
    ]
  },
  {
    id: 'fx-eb1-crayon',
    name: '蜡笔涂鸦围着脸（开心光芒 / 心动爱心 / 害羞腮红 / 灵光灯泡 / 委屈泪痕）',
    category: 'eb1',
    durationFrames: 75,
    params: [
      S('theme', '涂鸦主题', 'look', 'sunny', CRAYON_THEMES),
      C('ink', '线条颜色（留空 = 按主题配色）', ''),
      R('width', '线条粗细', 'look', 0.4, 2.5, 0.05, 1),
      R('scale', '涂鸦大小', 'transform', 0.5, 1.8, 0.01, 1),
      B('boil', '线条抖动（手绘动画感）', 'anim', true),
      sec(R('inSec', '画出来的时长', 'anim', 0.1, 1.5, 0.01, 0.55)),
      sec(R('outSec', '结尾淡出时长', 'anim', 0, 1, 0.01, 0.25))
    ]
  }
]

export const EB1_IDS: ReadonlySet<string> = new Set(EB1_EFFECT_ASSETS.map((item) => item.id))

// ── 小工具 ────────────────────────────────────────────────────────────

const easeInOut = (t: number): number => {
  const x = clamp01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
}
const easeIn = (t: number): number => clamp01(t) ** 3

function enterK(t: number, v: MotionValues, def: number, key = 'inSec'): number {
  const d = numParam(v, key, def)
  return d <= 0.001 ? 1 : clamp01(t / d)
}

/** 结尾 0..1（最后 outSec 秒从 0 走到 1；outSec = 0 恒为 0） */
function exitK(t: number, item: FxItem, outSec: number): number {
  const d = item.duration ?? 0
  if (outSec <= 0 || d <= 0) return 0
  return clamp01((t - (d - outSec)) / outSec)
}

const pool = new Map<string, HTMLCanvasElement>()

function scratch(slot: string, w: number, h: number): { c: HTMLCanvasElement; g: Ctx } | null {
  if (typeof document === 'undefined' || w < 1 || h < 1) return null
  let c = pool.get(slot)
  if (!c) {
    c = document.createElement('canvas')
    pool.set(slot, c)
  }
  if (c.width !== w || c.height !== h) {
    c.width = w
    c.height = h
  }
  const g = c.getContext('2d')
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
  g.filter = 'none'
  g.shadowColor = 'rgba(0,0,0,0)'
  g.shadowBlur = 0
  g.clearRect(0, 0, w, h)
  return { c, g }
}

function clearWork(ctx: Ctx, W: number, H: number): void {
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  ctx.restore()
}

/** 整屏虚化（先缩到 1/4 再模糊、放大回来）；blurPx 太小时直接画原图 */
function blurInto(ctx: Ctx, src: CanvasImageSource, W: number, H: number, blurPx: number, dim = 1): void {
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const f = 4
  const sw = Math.max(1, Math.round(W / f))
  const sh = Math.max(1, Math.round(H / f))
  const s = blurPx > 0.3 ? scratch('eb1-blur', sw, sh) : null
  if (!s) ctx.drawImage(src, 0, 0, W, H)
  else {
    const r = blurPx / f
    const m = r * 2.2
    s.g.filter = `blur(${r.toFixed(2)}px)`
    s.g.drawImage(src, -m, -m, sw + m * 2, sh + m * 2)
    s.g.filter = 'none'
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(s.c, 0, 0, W, H)
  }
  if (dim < 0.999) {
    ctx.fillStyle = `rgba(0,0,0,${(1 - clamp01(dim)).toFixed(3)})`
    ctx.fillRect(0, 0, W, H)
  }
  ctx.restore()
}

function fillBg(ctx: Ctx, snap: HTMLCanvasElement, W: number, H: number, kind: string, color: string, S0: number): void {
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  if (kind === 'blur') {
    ctx.fillStyle = '#000000'
    ctx.fillRect(0, 0, W, H)
    blurInto(ctx, snap, W, H, S0 * 0.04, 0.62)
  } else if (kind === 'paper') {
    paperBg(ctx, W, H, '#f4ecdf')
  } else {
    ctx.fillStyle = kind === 'white' ? '#ffffff' : kind === 'color' ? color : '#000000'
    ctx.fillRect(0, 0, W, H)
  }
  ctx.restore()
}

/** 米色纸底：底色 + 极淡的纤维斑点（确定性，不随帧变） */
function paperBg(ctx: Ctx, W: number, H: number, color: string): void {
  ctx.fillStyle = color
  ctx.fillRect(0, 0, W, H)
  const S0 = Math.min(W, H)
  ctx.save()
  for (let i = 0; i < 220; i += 1) {
    const x = hash(i * 3.1) * W
    const y = hash(i * 7.7 + 2) * H
    const r = S0 * (0.002 + hash(i * 1.9) * 0.006)
    ctx.fillStyle = hash(i * 5.3) > 0.5 ? 'rgba(120,96,70,0.07)' : 'rgba(255,255,255,0.35)'
    ctx.beginPath()
    ctx.arc(x, y, r, 0, TAU)
    ctx.fill()
  }
  const g = ctx.createRadialGradient(W / 2, H / 2, S0 * 0.2, W / 2, H / 2, Math.hypot(W, H) * 0.6)
  g.addColorStop(0, 'rgba(255,255,255,0)')
  g.addColorStop(1, 'rgba(110,84,52,0.16)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  ctx.restore()
}

/** 绕 (cx,cy) 放大 z 倍画快照（z ≥ 1 时任何时候都铺满画布） */
function zoomAt(ctx: Ctx, snap: HTMLCanvasElement, cx: number, cy: number, z: number, dx = 0, dy = 0, filter = 'none'): void {
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.translate(cx + dx, cy + dy)
  ctx.scale(z, z)
  ctx.translate(-cx, -cy)
  ctx.filter = filter
  ctx.drawImage(snap, 0, 0)
  ctx.restore()
}

type Xf = { s: number; dx: number; dy: number; src: Box; win: Box }

function framing(snap: HTMLCanvasElement, box: Box, face: Box, x: number, y: number, w: number, h: number, faceFrac: number, faceY = .45): Xf {
  const src = contentRect(box, snap.width, snap.height)
  const win = { x, y, w, h }
  const crop = solveHostCrop(src, win, face, { headFrac: faceFrac * 1.64, faceAt: faceY, circle: w === h })
  const s = w / crop.w
  return { src, win, s, dx: x-crop.x*s, dy: y-crop.y*s }
}

function drawXf(ctx: Ctx, snap: HTMLCanvasElement, xf: Xf): void {
  const { win, s, dx, dy, src } = xf
  drawHostCrop(ctx, snap, src, { x:(win.x-dx)/s, y:(win.y-dy)/s, w:win.w/s, h:win.h/s }, win)
}

function lerpXf(snap: HTMLCanvasElement, b: Xf, k: number): Xf {
  return { src:b.src, s:lerp(1,b.s,k), dx:b.dx*k, dy:b.dy*k,
    win:{x:b.win.x*k, y:b.win.y*k, w:lerp(snap.width,b.win.w,k), h:lerp(snap.height,b.win.h,k)} }
}

/** 颗粒：三张 192² 的确定性噪点图轮换（按帧号挑），pattern 平铺 */
const grainTiles: HTMLCanvasElement[] = []
function grainTile(i: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  if (!grainTiles.length) {
    for (let n = 0; n < 3; n += 1) {
      const c = document.createElement('canvas')
      c.width = 192
      c.height = 192
      const g = c.getContext('2d')
      if (!g) return null
      const img = g.createImageData(192, 192)
      for (let p = 0; p < 192 * 192; p += 1) {
        // 围着中灰起伏（overlay 下中灰不改画面），比 0–255 满幅噪点柔和得多
        const v = Math.round(128 + (hash(p * 0.731 + n * 97.3) - 0.5) * 132)
        img.data[p * 4] = v
        img.data[p * 4 + 1] = v
        img.data[p * 4 + 2] = v
        img.data[p * 4 + 3] = 255
      }
      g.putImageData(img, 0, 0)
      grainTiles.push(c)
    }
  }
  return grainTiles[((i % 3) + 3) % 3] ?? null
}

function grain(ctx: Ctx, W: number, H: number, amount: number, t: number): void {
  if (amount <= 0.01) return
  const tile = grainTile(Math.floor(t * 24))
  if (!tile) return
  const pat = ctx.createPattern(tile, 'repeat')
  if (!pat) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'overlay'
  ctx.globalAlpha = clamp01(amount) * 0.5
  const sc = Math.max(1, Math.min(W, H) / 720)
  ctx.scale(sc, sc)
  ctx.fillStyle = pat
  ctx.fillRect(0, 0, W / sc, H / sc)
  ctx.restore()
}

/** 径向暗角：中心 (cx,cy)，inner 以内透明，outer 处是 color 的 alpha */
function vignette(ctx: Ctx, W: number, H: number, cx: number, cy: number, inner: number, outer: number, rgb: string, alpha: number): void {
  if (alpha <= 0.005) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const g = ctx.createRadialGradient(cx, cy, Math.max(0, inner), cx, cy, Math.max(inner + 1, outer))
  g.addColorStop(0, `rgba(${rgb},0)`)
  g.addColorStop(1, `rgba(${rgb},${clamp01(alpha).toFixed(3)})`)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  ctx.restore()
}

/** 整屏叠色（混合模式），alpha 0..1 */
function wash(ctx: Ctx, W: number, H: number, color: string, alpha: number, mode: GlobalCompositeOperation): void {
  if (alpha <= 0.005) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = mode
  ctx.globalAlpha = clamp01(alpha)
  ctx.fillStyle = color
  ctx.fillRect(0, 0, W, H)
  ctx.restore()
}

/** 高光柔光：亮部提出来虚化后 screen 叠回 */
function bloom(ctx: Ctx, src: CanvasImageSource, W: number, H: number, amount: number, blurPx: number, warmTint = false): void {
  if (amount <= 0.01) return
  const f = 4
  const sw = Math.max(1, Math.round(W / f))
  const sh = Math.max(1, Math.round(H / f))
  const s = scratch('eb1-bloom', sw, sh)
  if (!s) return
  s.g.filter = `brightness(1.25) contrast(1.6) blur(${(blurPx / f).toFixed(2)}px)${warmTint ? ' sepia(0.35)' : ''}`
  s.g.drawImage(src, 0, 0, sw, sh)
  s.g.filter = 'none'
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'screen'
  ctx.globalAlpha = clamp01(amount) * 0.55
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(s.c, 0, 0, W, H)
  ctx.restore()
}

/** 「0, 0.9, 1.8」→ 秒数组；不够 n 个按 span 均分补齐 */
function timesOf(raw: string, n: number, span: number): number[] {
  const given = listOf(raw)
    .map((x) => Number(x))
    .filter((x) => Number.isFinite(x) && x >= 0)
  const out: number[] = []
  for (let i = 0; i < n; i += 1) out.push(given[i] ?? (n <= 1 ? 0 : (span * i) / (n - 1)))
  return out
}

function heartPath(cx: number, cy: number, w: number): Path2D {
  const s = w / 2
  const p = new Path2D()
  const top = cy - s * 0.42
  p.moveTo(cx, cy + s * 0.92)
  p.bezierCurveTo(cx - s * 0.18, cy + s * 0.72, cx - s * 1.02, cy + s * 0.18, cx - s * 1.0, cy - s * 0.36)
  p.bezierCurveTo(cx - s * 0.98, cy - s * 0.92, cx - s * 0.22, cy - s * 1.04, cx, top)
  p.bezierCurveTo(cx + s * 0.22, cy - s * 1.04, cx + s * 0.98, cy - s * 0.92, cx + s * 1.0, cy - s * 0.36)
  p.bezierCurveTo(cx + s * 1.02, cy + s * 0.18, cx + s * 0.18, cy + s * 0.72, cx, cy + s * 0.92)
  p.closePath()
  return p
}

/** 圆角五角星（外角是圆的，像贴纸） */
function starPath(cx: number, cy: number, R0: number, r0: number, n = 5, rot = -Math.PI / 2): Path2D {
  const pts: Array<[number, number]> = []
  for (let i = 0; i < n * 2; i += 1) {
    const a = rot + (i * Math.PI) / n
    const rr = i % 2 === 0 ? R0 : r0
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr])
  }
  const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const p = new Path2D()
  const start = mid(pts[pts.length - 1], pts[0])
  p.moveTo(start[0], start[1])
  for (let i = 0; i < pts.length; i += 1) {
    const q = mid(pts[i], pts[(i + 1) % pts.length])
    p.quadraticCurveTo(pts[i][0], pts[i][1], q[0], q[1])
  }
  p.closePath()
  return p
}

/** 四角星闪光（细腰十字） */
function twinkle(ctx: Ctx, x: number, y: number, r: number, color: string, alpha: number): void {
  if (r <= 0.5 || alpha <= 0.01) return
  ctx.save()
  ctx.globalAlpha *= clamp01(alpha)
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(x, y - r)
  ctx.quadraticCurveTo(x + r * 0.16, y - r * 0.16, x + r, y)
  ctx.quadraticCurveTo(x + r * 0.16, y + r * 0.16, x, y + r)
  ctx.quadraticCurveTo(x - r * 0.16, y + r * 0.16, x - r, y)
  ctx.quadraticCurveTo(x - r * 0.16, y - r * 0.16, x, y - r)
  ctx.fill()
  ctx.restore()
}

/** 柔投影的逐字（drawRun 外面先挂投影） */
function softRun(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  size: number,
  align: 'left' | 'center' | 'right',
  o: { fill: string; accent?: string; stroke?: string; strokeW?: number; family?: string; weight?: number; reveal?: number; pop?: (i: number, n: number) => number; shadowA?: number }
): number {
  ctx.save()
  ctx.shadowColor = `rgba(0,0,0,${(o.shadowA ?? 0.45).toFixed(3)})`
  ctx.shadowBlur = size * 0.16
  ctx.shadowOffsetX = size * 0.03
  ctx.shadowOffsetY = size * 0.05
  const w = drawRun(ctx, markup(text), x, y, size, align, { ...o, family: o.family ?? 'sans', weight: o.weight ?? 900 })
  ctx.restore()
  return w
}

// ── fx-eb1-focus 圆形聚焦 ─────────────────────────────────────────────

function eb1Focus(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb1Tools): void {
  const { W, H, S: S0, k } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb1-focus', work)
  if (!snap) return
  const face = faceRect(item, box, snap)
  const r1 = (numParam(v, 'size', 0.62) * S0) / 2
  const cx = clamp(face.x + face.w / 2, r1 * 0.95, W - r1 * 0.95)
  const cy = clamp(face.y + face.h * 0.55, r1 * 0.95, H - r1 * 0.95)
  const far = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) * 1.02
  const kin = easeOutCubic(enterK(t, v, 0.25))
  const kout = easeIn(exitK(t, item, numParam(v, 'outSec', 0.18)))
  const kk = kin * (1 - kout)
  const r = lerp(far, r1, kk)
  const round = strParam(v, 'shape', 'circle') === 'round'
  const path = round ? rrPath(cx - r, cy - r, r * 2, r * 2, r * 0.3) : circlePath(cx, cy, r)
  const outside = strParam(v, 'outside', 'blur')
  const dim = numParam(v, 'dim', 0.55)
  clearWork(ctx, W, H)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  if (outside === 'blur') blurInto(ctx, snap, W, H, S0 * 0.035 * kk, 1 - dim * kk)
  else if (outside === 'dim') blurInto(ctx, snap, W, H, 0, 1 - dim * kk)
  else {
    ctx.fillStyle = outside === 'white' ? '#ffffff' : '#000000'
    ctx.fillRect(0, 0, W, H)
  }
  ctx.save()
  ctx.clip(path)
  ctx.drawImage(snap, 0, 0)
  ctx.restore()
  const ringW = numParam(v, 'ring', 6) * k * kk
  if (ringW > 0.4) {
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = S0 * 0.02
    ctx.strokeStyle = strParam(v, 'ringColor', '#ffffff')
    ctx.lineWidth = ringW
    ctx.stroke(path)
    ctx.restore()
  }
  // 声波：圈的右上方三道弧，一道道往外闪
  if (boolParam(v, 'waves', true) && kk > 0.85) {
    ctx.save()
    ctx.strokeStyle = strParam(v, 'ringColor', '#ffffff')
    ctx.lineCap = 'round'
    for (let i = 0; i < 3; i += 1) {
      const ph = ((t * 2.2 - i * 0.28) % 1 + 1) % 1
      ctx.globalAlpha = (1 - ph) * 0.9 * clamp01((kk - 0.85) / 0.15)
      ctx.lineWidth = Math.max(1, S0 * 0.008)
      const rr = r + S0 * (0.03 + i * 0.03 + ph * 0.012)
      ctx.beginPath()
      ctx.arc(cx, cy, rr, -Math.PI * 0.32, -Math.PI * 0.08)
      ctx.stroke()
    }
    ctx.restore()
  }
  const text = strParam(v, 'text', '').trim()
  const show = clamp01((t - numParam(v, 'inSec', 0.25) * 0.7) / 0.22)
  if (text && show > 0) {
    const size = fitSize(ctx, markup(text), S0 * 0.075, W * 0.86, { weight: 900 })
    let ty = cy - r1 - size * 0.95
    if (ty < H * 0.07 + size / 2) ty = cy + r1 + size * 0.95
    const pop = easeOutBack(show)
    ctx.save()
    ctx.translate(W / 2, ty)
    ctx.scale(pop, pop)
    softRun(ctx, text, 0, 0, size, 'center', {
      fill: strParam(v, 'textColor', '#fff6c8'),
      accent: strParam(v, 'accent', '#ffb36b'),
      stroke: 'rgba(24,24,28,0.9)',
      strokeW: size * 0.07
    })
    ctx.restore()
  }
  ctx.restore()
}

// ── fx-eb1-dimword 压暗竖排重点词 ─────────────────────────────────────

function eb1DimWord(work: HTMLCanvasElement, ctx: Ctx, _box: Box, item: FxItem, v: MotionValues, tools: Eb1Tools): void {
  const { W, H, S: S0 } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb1-dimword', work)
  if (!snap) return
  const kin = easeOutCubic(enterK(t, v, 0.3))
  clearWork(ctx, W, H)
  blurInto(ctx, snap, W, H, S0 * 0.05 * numParam(v, 'blur', 0.55) * kin, 1 - numParam(v, 'dim', 0.5) * kin)
  const chars = markup(strParam(v, 'text', '信息**壁垒**').trim())
  if (!chars.length) return
  const side = strParam(v, 'side', 'center')
  const x0 = side === 'left' ? W * 0.24 : side === 'right' ? W * 0.76 : W / 2
  const st = Math.max(0.02, numParam(v, 'stagger', 0.08))
  const start = numParam(v, 'inSec', 0.3) * 0.5
  const fill = strParam(v, 'color', '#ffffff')
  const accent = strParam(v, 'accent', '#ffd76a')
  const vertical = strParam(v, 'layout', 'vertical') === 'vertical'
  let size = S0 * numParam(v, 'size', 0.16)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  if (vertical) {
    const step = 1.08
    size = Math.min(size, (H * 0.78) / (chars.length * step))
    const total = chars.length * size * step
    const y0 = H * 0.47 - total / 2 + (size * step) / 2
    setFont(ctx, size, { weight: 900 })
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    chars.forEach((c, i) => {
      const kc = clamp01((t - start - i * st) / 0.3)
      if (kc <= 0) return
      const e = easeOutCubic(kc)
      const y = y0 + i * size * step - (1 - e) * size * 0.55
      ctx.save()
      ctx.globalAlpha = clamp01(kc * 2.2)
      ctx.translate(x0, y)
      const s = lerp(1.25, 1, e)
      ctx.scale(s, s)
      ctx.shadowColor = 'rgba(0,0,0,0.5)'
      ctx.shadowBlur = size * 0.14
      ctx.shadowOffsetY = size * 0.05
      ctx.fillStyle = c.accent ? accent : fill
      ctx.fillText(c.ch, 0, 0)
      ctx.restore()
    })
    const sub = strParam(v, 'sub', '').trim()
    if (sub) {
      const ks = clamp01((t - start - chars.length * st - 0.1) / 0.3)
      if (ks > 0) {
        ctx.globalAlpha = ks
        const sx = side === 'right' ? x0 - size * 0.95 : x0 + size * 0.95
        const subSize = Math.max(10, size * 0.22)
        setFont(ctx, subSize, { weight: 500 })
        ctx.fillStyle = 'rgba(255,255,255,0.85)'
        Array.from(sub).forEach((ch, i) => ctx.fillText(ch, sx, y0 - size * 0.3 + i * subSize * 1.15))
      }
    }
  } else {
    size = fitSize(ctx, chars, size, W * 0.88, { weight: 900 })
    const y = H * 0.47
    softRun(ctx, strParam(v, 'text', '信息**壁垒**').trim(), x0, y, size, 'center', {
      fill,
      accent,
      shadowA: 0.5,
      pop: (i) => {
        const kc = clamp01((t - start - i * st) / 0.28)
        return kc <= 0 ? 0 : easeOutBack(kc)
      }
    })
    const sub = strParam(v, 'sub', '').trim()
    if (sub) {
      const ks = clamp01((t - start - chars.length * st - 0.1) / 0.3)
      if (ks > 0) {
        ctx.globalAlpha = ks
        label(ctx, sub, x0, y + size * 0.95, Math.max(10, size * 0.26), 'rgba(255,255,255,0.88)', { weight: 500, maxW: W * 0.8 })
      }
    }
  }
  ctx.restore()
}

// ── fx-eb1-spot 人物聚焦光圈 ──────────────────────────────────────────

function eb1Spot(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb1Tools): void {
  const { W, H, S: S0 } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb1-spot', work)
  if (!snap) return
  const face = faceRect(item, box, snap)
  const fx = clamp(face.x + face.w / 2, W * 0.15, W * 0.85)
  const fy = clamp(face.y + face.h * 0.55, H * 0.15, H * 0.85)
  const kin = easeOutCubic(enterK(t, v, 0.35))
  const z = lerp(1, numParam(v, 'zoom', 1.08), kin)
  clearWork(ctx, W, H)
  zoomAt(ctx, snap, fx, fy, z)
  const rad = numParam(v, 'radius', 0.4) * S0
  const soft = numParam(v, 'soft', 0.35)
  const inner = rad * (1 - soft)
  const outer = rad * (1 + soft * 0.6)
  const gray = numParam(v, 'gray', 0.65) * kin
  if (gray > 0.01) {
    const s = scratch('eb1-spot-gray', W, H)
    if (s) {
      s.g.filter = 'grayscale(1) contrast(1.05)'
      s.g.drawImage(work, 0, 0)
      s.g.filter = 'none'
      s.g.globalCompositeOperation = 'destination-out'
      const g = s.g.createRadialGradient(fx, fy, inner, fx, fy, outer)
      g.addColorStop(0, 'rgba(0,0,0,1)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      s.g.fillStyle = g
      s.g.fillRect(0, 0, W, H)
      s.g.globalCompositeOperation = 'source-over'
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalAlpha = clamp01(gray)
      ctx.drawImage(s.c, 0, 0)
      ctx.restore()
    }
  }
  vignette(ctx, W, H, fx, fy, inner, outer * 1.9, '0,0,0', numParam(v, 'dark', 0.7) * kin)
  const text = strParam(v, 'text', '？').trim()
  const show = clamp01((t - numParam(v, 'inSec', 0.35) * 0.6) / 0.25)
  if (text && show > 0) {
    const pos = strParam(v, 'textPos', 'above')
    const size = S0 * (Array.from(text).length <= 2 ? 0.13 : 0.08)
    const zf = { x: fx + (face.x + face.w / 2 - fx) * z, top: fy + (face.y - fy) * z, bottom: fy + (face.y + face.h - fy) * z, w: face.w * z }
    let x = zf.x
    let y = zf.top - size * 0.75
    if (pos === 'side') {
      x = zf.x + zf.w * 0.85 + size * 0.4
      y = (zf.top + zf.bottom) / 2 - size * 0.3
    } else if (pos === 'below') y = zf.bottom + size * 0.75
    x = clamp(x, size, W - size)
    y = clamp(y, size * 0.8, H - size * 0.8)
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.translate(x, y)
    ctx.rotate(Math.sin(t * 5.5) * 0.12 * show)
    const pop = easeOutBack(show)
    ctx.scale(pop, pop)
    softRun(ctx, text, 0, 0, size, 'center', { fill: strParam(v, 'color', '#ffe14d'), stroke: '#151515', strokeW: size * 0.08, shadowA: 0.4 })
    ctx.restore()
  }
}

// ── fx-eb1-vignette 情绪暗角 ──────────────────────────────────────────

const TONE_RGB: Record<string, string> = { black: '0,0,0', blue: '8,22,58', warm: '52,26,8', red: '62,2,10' }

function eb1Vignette(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb1Tools): void {
  const { W, H } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb1-vignette', work)
  if (!snap) return
  const face = faceRect(item, box, snap)
  const kk = easeOutCubic(enterK(t, v, 0.35)) * (1 - easeIn(exitK(t, item, numParam(v, 'outSec', 0.3))))
  const breathe = boolParam(v, 'pulse', false) ? 1 + 0.08 * Math.sin((t * TAU) / 1.8) : 1
  const desat = numParam(v, 'desat', 0.2) * kk
  clearWork(ctx, W, H)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.filter = desat > 0.01 ? `saturate(${(1 - desat).toFixed(3)})` : 'none'
  ctx.drawImage(snap, 0, 0)
  ctx.restore()
  const diag = Math.hypot(W, H) / 2
  const inner = numParam(v, 'size', 0.42) * diag * (2 - breathe)
  const outer = inner + numParam(v, 'feather', 0.6) * diag
  const cy = clamp(face.y + face.h * 0.6, H * 0.3, H * 0.7)
  vignette(ctx, W, H, W / 2, cy, inner, outer, TONE_RGB[strParam(v, 'tone', 'black')] ?? TONE_RGB.black, numParam(v, 'amount', 0.78) * kk * breathe)
}

// ── fx-eb1-sink 情绪下沉 ──────────────────────────────────────────────

function eb1Sink(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb1Tools): void {
  const { W, H } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb1-sink', work)
  if (!snap) return
  const face = faceRect(item, box, snap)
  const k = easeInOut(clamp01(t / Math.max(0.05, numParam(v, 'overSec', 1.3))))
  const sat = lerp(1, numParam(v, 'sat', 0.05), k)
  const dark = numParam(v, 'dark', 0.2) * k
  const z = 1 + numParam(v, 'drift', 0.035) * clamp01(t / Math.max(0.5, item.duration ?? 3))
  clearWork(ctx, W, H)
  zoomAt(ctx, snap, face.x + face.w / 2, face.y + face.h / 2, z, 0, 0, `saturate(${sat.toFixed(3)}) brightness(${(1 - dark).toFixed(3)}) contrast(${lerp(1, 0.93, k).toFixed(3)})`)
  wash(ctx, W, H, strParam(v, 'tint', '#6f7f99'), numParam(v, 'tintAmt', 0.18) * k, 'soft-light')
  grain(ctx, W, H, numParam(v, 'grain', 0.3) * k, t)
}

// ── fx-eb1-suspense 悬疑推近 ──────────────────────────────────────────

function eb1Suspense(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb1Tools): void {
  const { W, H, S: S0 } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb1-suspense', work)
  if (!snap) return
  const face = faceRect(item, box, snap)
  const fx = clamp(face.x + face.w / 2, W * 0.2, W * 0.8)
  const fy = clamp(face.y + face.h * 0.5, H * 0.2, H * 0.8)
  const k = clamp01(t / Math.max(0.1, numParam(v, 'overSec', 2.6)))
  const e = 1 - (1 - k) * (1 - k)
  const amp = numParam(v, 'shake', 0.15) * S0 * 0.006
  const sx = (Math.sin(t * 3.1) + Math.sin(t * 7.3) * 0.4) * amp
  const sy = (Math.cos(t * 2.7) + Math.cos(t * 6.1) * 0.4) * amp
  const edge = Math.max(1, Math.min(fx, W - fx, fy, H - fy))
  const z = Math.max(lerp(1, numParam(v, 'zoom', 1.22), e), 1 + (Math.abs(sx) + Math.abs(sy)) / edge)
  const kin = easeOutCubic(clamp01(t / 0.45))
  const tint = strParam(v, 'tint', 'teal')
  clearWork(ctx, W, H)
  zoomAt(ctx, snap, fx, fy, z, sx, sy, tint === 'none' ? 'none' : `saturate(${lerp(1, 0.78, kin).toFixed(3)}) contrast(${lerp(1, 1.08, kin).toFixed(3)})`)
  if (tint !== 'none') wash(ctx, W, H, tint === 'blue' ? '#1d3f7a' : '#1f6a64', 0.5 * kin, 'soft-light')
  vignette(ctx, W, H, fx, fy, S0 * 0.28, Math.hypot(W, H) * 0.62, '0,0,0', numParam(v, 'vignette', 0.65) * kin)
  if (boolParam(v, 'bars', true)) {
    const bh = numParam(v, 'barSize', 0.075) * H * easeOutCubic(clamp01(t / 0.5))
    if (bh > 0.5) {
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.fillStyle = '#000000'
      ctx.fillRect(0, 0, W, bh)
      ctx.fillRect(0, H - bh, W, bh)
      ctx.restore()
    }
  }
}

// ── fx-eb1-reaction 反应色闪推近 ─────────────────────────────────────

const REACTION_TINT: Record<string, { filter: string; color: string; a: number }> = {
  blue: { filter: 'saturate(0.55) contrast(1.12) brightness(0.96)', color: '#2f6bff', a: 0.5 },
  pink: { filter: 'saturate(1.1) brightness(1.05)', color: '#ff4f9a', a: 0.42 },
  yellow: { filter: 'saturate(1.2) contrast(1.08)', color: '#ffcf2e', a: 0.38 },
  gray: { filter: 'grayscale(1) contrast(1.3) brightness(0.95)', color: '#000000', a: 0 }
}

function eb1Reaction(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb1Tools): void {
  const { W, H, S: S0 } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb1-reaction', work)
  if (!snap) return
  const face = faceRect(item, box, snap)
  const fx = clamp(face.x + face.w / 2, W * 0.2, W * 0.8)
  const fy = clamp(face.y + face.h * 0.5, H * 0.18, H * 0.8)
  const kin = enterK(t, v, 0.16)
  const amp = numParam(v, 'shake', 0.6) * S0 * 0.012 * (0.35 + 1.4 * (1 - clamp01(t / 0.45)))
  const sx = (Math.sin(t * 61) + Math.sin(t * 37) * 0.5) * amp
  const sy = (Math.cos(t * 53) + Math.cos(t * 29) * 0.5) * amp
  const edge = Math.max(1, Math.min(fx, W - fx, fy, H - fy))
  const z = Math.max(lerp(1, numParam(v, 'zoom', 1.3), easeOutBack(kin)), 1 + (Math.abs(sx) + Math.abs(sy)) / edge)
  const tint = REACTION_TINT[strParam(v, 'tint', 'blue')] ?? REACTION_TINT.blue
  clearWork(ctx, W, H)
  zoomAt(ctx, snap, fx, fy, z, sx, sy, tint.filter)
  if (tint.a > 0) {
    wash(ctx, W, H, tint.color, tint.a, 'color')
    wash(ctx, W, H, tint.color, tint.a * 0.25, 'screen')
  }
  if (boolParam(v, 'flash', true) && t < 0.12) wash(ctx, W, H, '#ffffff', (1 - t / 0.12) * 0.75, 'source-over')
  const text = strParam(v, 'text', '准备').trim()
  if (text) {
    const kt = clamp01((t - 0.04) / 0.18)
    if (kt > 0) {
      const chars = markup(text)
      const size = fitSize(ctx, chars, S0 * numParam(v, 'size', 0.13), W * 0.9, { weight: 900 })
      const ty = clamp(fy - face.h * z * 0.95 - size * 0.4, size * 0.9, H * 0.4)
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.translate(W / 2, ty)
      const pop = easeOutBack(kt)
      ctx.scale(pop, pop)
      // 抖动字：每 1/14 秒每个字换一次大小（开头抖得凶，后面轻一点）
      const wob = 0.06 + 0.1 * (1 - clamp01(t / 0.6))
      drawRun(ctx, chars, 0, 0, size, 'center', {
        fill: strParam(v, 'textColor', '#ffe600'),
        stroke: strParam(v, 'stroke', '#111111'),
        strokeW: size * 0.09,
        weight: 900,
        pop: (i) => 1 + (hash(i * 3.3 + Math.floor(t * 14)) - 0.5) * wob * 2
      })
      ctx.restore()
    }
  }
}

// ── fx-eb1-quad 四分屏搞笑转场 ────────────────────────────────────────

const QUAD_TINTS: Array<{ filter: string; wash?: [string, number] }> = [
  { filter: 'none' },
  { filter: 'saturate(1.15)', wash: ['#ff9a3d', 0.22] },
  { filter: 'saturate(0.9)', wash: ['#3d8bff', 0.24] },
  { filter: 'grayscale(1) contrast(1.15)' }
]

function eb1Quad(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb1Tools): void {
  const { W, H, S: S0 } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb1-quad', work)
  if (!snap) return
  const face = faceRect(item, box, snap)
  const gap = numParam(v, 'gap', 0.012) * S0
  const cw = (W - gap * 3) / 2
  const ch = (H - gap * 3) / 2
  const st = numParam(v, 'stagger', 0.07)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.22))
  const mirror = boolParam(v, 'mirror', true)
  const tinted = boolParam(v, 'tint', true)
  const radius = S0 * 0.018
  clearWork(ctx, W, H)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  // 第一格弹出的那一下，原画面渐渐被底色盖住（从整屏收成四格）
  const k0 = easeOutCubic(clamp01(t / inSec))
  if (k0 < 1) ctx.drawImage(snap, 0, 0)
  ctx.globalAlpha = k0
  ctx.fillStyle = strParam(v, 'bg', '#121212')
  ctx.fillRect(0, 0, W, H)
  ctx.globalAlpha = 1
  for (let i = 0; i < 4; i += 1) {
    const ki = clamp01((t - i * st) / inSec)
    if (ki <= 0) continue
    const col = i % 2
    const row = i >> 1
    const x = gap + col * (cw + gap)
    const y = gap + row * (ch + gap)
    const s = lerp(0.6, 1, easeOutBack(ki))
    ctx.save()
    ctx.globalAlpha = clamp01(ki * 2)
    ctx.translate(x + cw / 2, y + ch / 2)
    ctx.rotate((1 - easeOutCubic(ki)) * (col ? 0.12 : -0.12))
    ctx.scale(s, s)
    ctx.translate(-(x + cw / 2), -(y + ch / 2))
    const path = rrPath(x, y, cw, ch, radius)
    ctx.save()
    ctx.clip(path)
    const xf = framing(snap, box, face, x, y, cw, ch, 0.36, 0.46)
    if (mirror && col === 1) {
      ctx.translate(x + cw / 2, 0)
      ctx.scale(-1, 1)
      ctx.translate(-(x + cw / 2), 0)
    }
    const tint = tinted ? QUAD_TINTS[i] : QUAD_TINTS[0]
    ctx.filter = tint.filter
    drawXf(ctx, snap, xf)
    ctx.filter = 'none'
    ctx.restore()
    if (tint.wash) {
      ctx.save()
      ctx.clip(path)
      ctx.globalCompositeOperation = 'soft-light'
      ctx.globalAlpha *= tint.wash[1] * 2
      ctx.fillStyle = tint.wash[0]
      ctx.fillRect(x, y, cw, ch)
      ctx.restore()
    }
    ctx.strokeStyle = strParam(v, 'border', '#ffffff')
    ctx.lineWidth = Math.max(1, S0 * 0.005)
    ctx.stroke(path)
    ctx.restore()
  }
  const text = strParam(v, 'text', '专业转场').trim()
  const kl = clamp01((t - 3 * st - inSec * 0.6) / 0.22)
  if (text && kl > 0) {
    const size = fitSize(ctx, plain(text), S0 * 0.085, W * 0.7, { weight: 900 })
    setFont(ctx, size, { weight: 900 })
    const tw = ctx.measureText(text).width + size * 1.1
    const th = size * 1.55
    ctx.save()
    ctx.translate(W / 2, H / 2)
    ctx.rotate(-0.07)
    const pop = easeOutBack(kl)
    ctx.scale(pop, pop)
    ctx.shadowColor = 'rgba(0,0,0,0.45)'
    ctx.shadowBlur = S0 * 0.02
    ctx.shadowOffsetY = S0 * 0.008
    ctx.fillStyle = strParam(v, 'labelBg', '#ffffff')
    ctx.fill(rrPath(-tw / 2, -th / 2, tw, th, size * 0.18))
    ctx.shadowColor = 'rgba(0,0,0,0)'
    ctx.strokeStyle = '#111111'
    ctx.lineWidth = Math.max(1.5, size * 0.06)
    ctx.stroke(rrPath(-tw / 2, -th / 2, tw, th, size * 0.18))
    label(ctx, text, 0, 0, size, strParam(v, 'labelColor', '#111111'), { weight: 900 })
    ctx.restore()
  }
  ctx.restore()
}

// ── fx-eb1-parallel 并列句多窗 ────────────────────────────────────────

function eb1Parallel(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb1Tools): void {
  const { W, H, S: S0, k } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb1-parallel', work)
  if (!snap) return
  const face = faceRect(item, box, snap)
  const n = Math.round(clamp(numParam(v, 'count', 3), 2, 4))
  const d = item.duration ?? 4
  const times = timesOf(strParam(v, 'times', ''), n, Math.min(Math.max(0.6, d * 0.55), 2.4))
  const labels = listOf(strParam(v, 'labels', ''))
  const layout = strParam(v, 'layout', 'vertical')
  const circle = strParam(v, 'shape', 'round') === 'circle'
  const round = numParam(v, 'round', 0.3)
  const faceFrac = numParam(v, 'faceFrac', 0.42)
  const hasLabels = labels.length > 0
  type Win = { cx: number; cy: number; w: number; h: number }
  const wins: Win[] = []
  const gap = S0 * 0.035
  // 横屏里竖排三四个窗会小得看不清：自动改横排
  const row = layout === 'row' || (layout === 'vertical' && W > H * 1.05)
  if (row) {
    const w = Math.min((W * 0.92 - gap * (n - 1)) / n, H * 0.42)
    const h = circle ? w : w * 1.28
    for (let i = 0; i < n; i += 1) wins.push({ cx: W / 2 + (i - (n - 1) / 2) * (w + gap), cy: H * 0.45, w, h })
  } else if (layout === 'stair') {
    const w = Math.min(W, H) * (n >= 4 ? 0.36 : 0.42)
    const h = circle ? w : w * 1.1
    for (let i = 0; i < n; i += 1) {
      const u = n <= 1 ? 0.5 : i / (n - 1)
      wins.push({ cx: lerp(W * 0.3, W * 0.7, u), cy: lerp(H * 0.24, H * 0.7, u), w, h })
    }
  } else {
    const maxH = (H * 0.84 - gap * (n - 1)) / n
    let w = Math.min(W * (hasLabels ? 0.52 : 0.6), maxH * 1.2)
    let h = circle ? w : w / 1.2
    if (circle) {
      w = Math.min(w, maxH)
      h = w
    }
    const cx = hasLabels ? W * 0.4 : W / 2
    for (let i = 0; i < n; i += 1) wins.push({ cx, cy: H * 0.47 + (i - (n - 1) / 2) * (h + gap), w, h })
  }
  fillBg(ctx, snap, W, H, strParam(v, 'bg', 'blur'), strParam(v, 'bgColor', '#1c1c22'), S0)
  let current = -1
  for (let i = 0; i < n; i += 1) if (t >= times[i]) current = i
  const border = numParam(v, 'border', 4) * k
  const dim = numParam(v, 'dim', 0.55)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  wins.forEach((win, i) => {
    if (t < times[i]) return
    const ki = clamp01((t - times[i]) / 0.22)
    const s = lerp(0.5, 1, easeOutBack(ki))
    const x = win.cx - win.w / 2
    const y = win.cy - win.h / 2
    const path = circle ? circlePath(win.cx, win.cy, win.w / 2) : rrPath(x, y, win.w, win.h, (Math.min(win.w, win.h) / 2) * round)
    ctx.save()
    ctx.globalAlpha = clamp01(ki * 2.5)
    ctx.translate(win.cx, win.cy)
    ctx.scale(s, s)
    ctx.translate(-win.cx, -win.cy)
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.4)'
    ctx.shadowBlur = S0 * 0.025
    ctx.shadowOffsetY = S0 * 0.008
    ctx.fillStyle = '#20232b'
    ctx.fill(path)
    ctx.restore()
    ctx.save()
    ctx.clip(path)
    drawXf(ctx, snap, framing(snap, box, face, x, y, win.w, win.h, faceFrac, 0.45))
    if (i < current && dim > 0.01) {
      ctx.fillStyle = `rgba(0,0,0,${dim.toFixed(3)})`
      ctx.fillRect(x, y, win.w, win.h)
    }
    ctx.restore()
    if (border > 0.4) {
      ctx.strokeStyle = i === current ? strParam(v, 'activeColor', '#ffe36e') : 'rgba(255,255,255,0.92)'
      ctx.lineWidth = i === current ? border * 1.35 : border
      ctx.stroke(path)
    }
    ctx.restore()
    const text = labels[i]
    if (text && ki > 0) {
      const size = S0 * 0.042
      let lx = win.cx
      let ly = win.cy + win.h / 2 + size * 1.3
      let align: 'center' | 'left' = 'center'
      if (layout === 'vertical' && !row) {
        lx = win.cx + win.w / 2 + size * 0.7
        ly = win.cy
        align = 'left'
      }
      ctx.save()
      ctx.globalAlpha = clamp01(ki * 1.6) * (i < current ? 1 - dim * 0.6 : 1)
      if (align === 'left') {
        ctx.save()
        ctx.shadowColor = 'rgba(0,0,0,0.5)'
        ctx.shadowBlur = size * 0.2
        label(ctx, text, lx, ly, size, i === current ? strParam(v, 'activeColor', '#ffe36e') : '#ffffff', { weight: 800, align: 'left', maxW: W - lx - size * 0.5 })
        ctx.restore()
      } else {
        capsule(ctx, text, lx, ly, size * 0.85, i === current ? strParam(v, 'activeColor', '#ffe36e') : 'rgba(255,255,255,0.92)', '#1b1b1b', { maxW: win.w * 1.2, weight: 800 })
      }
      ctx.restore()
    }
  })
  ctx.restore()
}

// ── fx-eb1-heart 心形羽化窗 ───────────────────────────────────────────

function shapeOf(kind: string, cx: number, cy: number, size: number): Path2D {
  if (kind === 'star') return starPath(cx, cy + size * 0.04, size * 0.54, size * 0.27)
  if (kind === 'circle') return circlePath(cx, cy, size / 2)
  return heartPath(cx, cy, size)
}

function candyPattern(ctx: Ctx, W: number, H: number, kind: string, ink: string, S0: number, drift: number): void {
  if (kind === 'plain') return
  ctx.save()
  ctx.globalAlpha = 0.55
  ctx.fillStyle = ink
  ctx.strokeStyle = ink
  const step = S0 * (kind === 'grid' ? 0.09 : 0.11)
  const off = drift % step
  if (kind === 'grid') {
    ctx.lineWidth = Math.max(1, S0 * 0.003)
    ctx.beginPath()
    for (let x = -step + off; x < W + step; x += step) {
      ctx.moveTo(x, 0)
      ctx.lineTo(x, H)
    }
    for (let y = -step + off; y < H + step; y += step) {
      ctx.moveTo(0, y)
      ctx.lineTo(W, y)
    }
    ctx.stroke()
  } else {
    let row = 0
    for (let y = -step + off; y < H + step; y += step * 0.866, row += 1) {
      for (let x = -step + off + (row % 2 ? step / 2 : 0); x < W + step; x += step) {
        if (kind === 'dots') {
          ctx.beginPath()
          ctx.arc(x, y, step * 0.13, 0, TAU)
          ctx.fill()
        } else twinkle(ctx, x, y, step * 0.17, ink, 1)
      }
    }
  }
  ctx.restore()
}

function eb1Heart(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb1Tools): void {
  const { W, H, S: S0 } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb1-heart', work)
  if (!snap) return
  const face = faceRect(item, box, snap)
  const kind = strParam(v, 'shape', 'heart')
  const size = numParam(v, 'size', 0.78) * S0
  const cx = W / 2
  const cy = clamp(face.y + face.h * 0.62, size * 0.52, H - size * 0.52)
  const kin = enterK(t, v, 0.35)
  const pop = easeOutBack(kin)
  clearWork(ctx, W, H)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = strParam(v, 'bgColor', '#ffd9e4')
  ctx.fillRect(0, 0, W, H)
  candyPattern(ctx, W, H, strParam(v, 'pattern', 'dots'), strParam(v, 'ink', '#ffffff'), S0, t * S0 * 0.02)
  ctx.restore()
  if (pop <= 0.01) return
  const x = cx - size / 2
  const y = cy - size / 2
  const feather = numParam(v, 'feather', 0.45) * S0 * 0.035
  const A = scratch('eb1-heart-a', W, H)
  const M = scratch('eb1-heart-m', W, H)
  if (!A || !M) return
  drawXf(A.g, snap, framing(snap, box, face, x, y, size, size, 0.4, 0.5))
  M.g.filter = feather > 0.5 ? `blur(${feather.toFixed(1)}px)` : 'none'
  M.g.fillStyle = '#ffffff'
  M.g.fill(shapeOf(kind, cx, cy, size * (feather > 0.5 ? 0.97 : 1)))
  M.g.filter = 'none'
  A.g.globalCompositeOperation = 'destination-in'
  A.g.drawImage(M.c, 0, 0)
  A.g.globalCompositeOperation = 'source-over'
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.translate(cx, cy)
  ctx.scale(pop, pop)
  ctx.rotate((1 - easeOutCubic(kin)) * -0.2)
  ctx.translate(-cx, -cy)
  // 底下一层柔白光，像贴纸浮在糖果底上
  ctx.save()
  ctx.filter = `blur(${(S0 * 0.02).toFixed(1)}px)`
  ctx.globalAlpha = 0.75
  ctx.fillStyle = '#ffffff'
  ctx.translate(cx, cy)
  ctx.scale(1.05, 1.05)
  ctx.translate(-cx, -cy)
  ctx.fill(shapeOf(kind, cx, cy, size))
  ctx.restore()
  ctx.drawImage(A.c, 0, 0)
  ctx.restore()
  if (boolParam(v, 'deco', true)) {
    const col = strParam(v, 'decoColor', '#ffffff')
    const spots: Array<[number, number, number]> = [
      [-0.56, -0.42, 0.07],
      [0.6, -0.3, 0.05],
      [0.5, 0.48, 0.065],
      [-0.52, 0.4, 0.045],
      [0.06, -0.62, 0.04]
    ]
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    spots.forEach(([dx, dy, r], i) => {
      const ph = 0.5 + 0.5 * Math.sin(t * 3.2 + i * 1.7)
      twinkle(ctx, cx + dx * size, cy + dy * size, S0 * r * (0.7 + 0.3 * ph) * pop, col, (0.5 + 0.5 * ph) * clamp01(kin * 1.5))
    })
    ctx.restore()
  }
}

// ── fx-eb1-dv DV 记录感 ───────────────────────────────────────────────

const scanTiles = new Map<number, HTMLCanvasElement>()
function scanTile(h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const key = Math.max(2, Math.round(h))
  let c = scanTiles.get(key)
  if (!c) {
    c = document.createElement('canvas')
    c.width = 4
    c.height = key
    const g = c.getContext('2d')
    if (!g) return null
    g.fillStyle = 'rgba(0,0,0,1)'
    g.fillRect(0, 0, 4, Math.max(1, Math.round(key / 2)))
    scanTiles.set(key, c)
  }
  return c
}

function scanlines(ctx: Ctx, W: number, H: number, amount: number, S0: number): void {
  if (amount <= 0.01) return
  const tile = scanTile(S0 / 270)
  if (!tile) return
  const pat = ctx.createPattern(tile, 'repeat')
  if (!pat) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = clamp01(amount) * 0.22
  ctx.fillStyle = pat
  ctx.fillRect(0, 0, W, H)
  ctx.restore()
}

function eb1Dv(work: HTMLCanvasElement, ctx: Ctx, _box: Box, item: FxItem, v: MotionValues, tools: Eb1Tools): void {
  const { W, H, S: S0, k } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb1-dv', work)
  if (!snap) return
  clearWork(ctx, W, H)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.filter = 'saturate(1.06) contrast(0.95) brightness(1.02)'
  ctx.drawImage(snap, 0, 0)
  ctx.filter = 'none'
  ctx.restore()
  const soft = numParam(v, 'soft', 0.3)
  if (soft > 0.01) {
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = soft * 0.5
    blurInto(ctx, snap, W, H, S0 * 0.006, 1)
    ctx.restore()
  }
  wash(ctx, W, H, '#ff9b42', numParam(v, 'warm', 0.35) * 0.45, 'soft-light')
  vignette(ctx, W, H, W / 2, H / 2, Math.min(W, H) * 0.42, Math.hypot(W, H) * 0.6, '0,0,0', 0.3)
  scanlines(ctx, W, H, numParam(v, 'scan', 0.25), S0)
  grain(ctx, W, H, numParam(v, 'grain', 0.3), t)
  // ── 界面 ──
  const hud = strParam(v, 'hudColor', '#ffffff')
  const m = S0 * 0.065
  const size = S0 * 0.038
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.shadowColor = 'rgba(0,0,0,0.45)'
  ctx.shadowBlur = S0 * 0.008
  ctx.strokeStyle = hud
  ctx.fillStyle = hud
  ctx.lineWidth = Math.max(1.5, 3 * k)
  ctx.lineCap = 'square'
  if (boolParam(v, 'corners', true)) {
    const L = S0 * 0.07
    const c4: Array<[number, number, number, number]> = [
      [m, m, 1, 1],
      [W - m, m, -1, 1],
      [m, H - m, 1, -1],
      [W - m, H - m, -1, -1]
    ]
    ctx.beginPath()
    for (const [x, y, sx, sy] of c4) {
      ctx.moveTo(x, y + sy * L)
      ctx.lineTo(x, y)
      ctx.lineTo(x + sx * L, y)
    }
    ctx.stroke()
  }
  const inset = m + S0 * 0.03
  if (boolParam(v, 'rec', true)) {
    const on = ((t % 1) + 1) % 1 < 0.62
    if (on) {
      ctx.save()
      ctx.fillStyle = '#ff3b30'
      ctx.beginPath()
      ctx.arc(inset + size * 0.4, inset + size * 0.55, size * 0.36, 0, TAU)
      ctx.fill()
      ctx.restore()
    }
    setFont(ctx, size, { weight: 800 })
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText('REC', inset + size * 1.0, inset + size * 0.58)
  }
  if (boolParam(v, 'timecode', true)) {
    const total = Math.max(0, t)
    const mm = Math.floor(total / 60)
    const ss = Math.floor(total % 60)
    const ff = Math.floor((total % 1) * 30)
    const tc = `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}:${String(ff).padStart(2, '0')}`
    setFont(ctx, size, { family: 'mono', weight: 700 })
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.fillText(tc, W - inset, inset + size * 0.58)
  }
  if (boolParam(v, 'battery', true)) {
    const bw = size * 1.7
    const bh = size * 0.85
    const bx = inset
    const by = H - inset - bh
    ctx.lineWidth = Math.max(1.2, 2.2 * k)
    ctx.strokeRect(bx, by, bw, bh)
    ctx.fillRect(bx + bw, by + bh * 0.3, bh * 0.18, bh * 0.4)
    for (let i = 0; i < 3; i += 1) ctx.fillRect(bx + bw * (0.1 + i * 0.29), by + bh * 0.2, bw * 0.22, bh * 0.6)
  }
  const date = strParam(v, 'date', '2026.11.05').trim()
  if (date) {
    setFont(ctx, size * 1.15, { family: 'mono', weight: 800 })
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.shadowColor = strParam(v, 'dateColor', '#ffb347')
    ctx.shadowBlur = size * 0.5
    ctx.fillStyle = strParam(v, 'dateColor', '#ffb347')
    ctx.fillText(date, W - inset, H - inset - size * 0.45)
  }
  ctx.restore()
}

// ── fx-eb1-memory 回忆滤镜 ────────────────────────────────────────────

function eb1Memory(work: HTMLCanvasElement, ctx: Ctx, _box: Box, item: FxItem, v: MotionValues, tools: Eb1Tools): void {
  const { W, H, S: S0 } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb1-memory', work)
  if (!snap) return
  const kin = easeOutCubic(enterK(t, v, 0.4))
  const warm = numParam(v, 'warm', 0.55) * kin
  const fade = numParam(v, 'fade', 0.3) * kin
  const flick = numParam(v, 'flicker', 0.3) * kin
  const fl = 1 + (hash(Math.floor(t * 12) * 1.31) - 0.5) * 0.06 * flick
  clearWork(ctx, W, H)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.filter = `sepia(${(warm * 0.45).toFixed(3)}) saturate(${(1 - warm * 0.18).toFixed(3)}) contrast(${(1 - fade * 0.18).toFixed(3)}) brightness(${(fl * (1 + fade * 0.04)).toFixed(3)})`
  ctx.drawImage(snap, 0, 0)
  ctx.filter = 'none'
  ctx.restore()
  // 抬黑：一层奶白 lighten，暗部被托起来
  wash(ctx, W, H, '#f1e4d0', fade * 0.32, 'lighten')
  wash(ctx, W, H, '#ffb46a', warm * 0.28, 'soft-light')
  bloom(ctx, snap, W, H, numParam(v, 'glow', 0.5) * kin, S0 * 0.03, true)
  // 四周柔焦：虚化的一层，中间挖空
  const edge = numParam(v, 'edge', 0.45) * kin
  if (edge > 0.01) {
    const s = scratch('eb1-memory-edge', W, H)
    if (s) {
      blurInto(s.g, work, W, H, S0 * 0.02, 1)
      s.g.globalCompositeOperation = 'destination-out'
      const g = s.g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.hypot(W, H) * 0.55)
      g.addColorStop(0, 'rgba(0,0,0,1)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      s.g.fillStyle = g
      s.g.fillRect(0, 0, W, H)
      s.g.globalCompositeOperation = 'source-over'
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalAlpha = clamp01(edge)
      ctx.drawImage(s.c, 0, 0)
      ctx.restore()
    }
  }
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  lightLeak(ctx, W, H, t * 0.6, numParam(v, 'leak', 0.3) * kin, 'warm', { side: 'left', seed: 7 })
  filmDust(ctx, W, H, t, numParam(v, 'dust', 0.25) * kin, 9)
  ctx.restore()
  grain(ctx, W, H, numParam(v, 'grain', 0.35) * kin, t)
  const bh = numParam(v, 'bars', 0.1) * H * kin
  if (bh > 0.5) {
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = '#050505'
    ctx.fillRect(0, 0, W, bh)
    ctx.fillRect(0, H - bh, W, bh)
    ctx.restore()
  }
}

// ── fx-eb1-rewind 倒带回溯 ────────────────────────────────────────────

function eb1Rewind(work: HTMLCanvasElement, ctx: Ctx, _box: Box, item: FxItem, v: MotionValues, tools: Eb1Tools): void {
  const { W, H, S: S0 } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb1-rewind', work)
  if (!snap) return
  const k = clamp01(t / Math.max(0.1, numParam(v, 'overSec', 1.5)))
  const e = easeOutCubic(k)
  const z = lerp(numParam(v, 'zoomFrom', 1.3), 1, e)
  const sat = 1 - numParam(v, 'desat', 1) * easeInOut(k)
  clearWork(ctx, W, H)
  zoomAt(ctx, snap, W / 2, H / 2, z, 0, 0, `saturate(${sat.toFixed(3)}) contrast(1.05)`)
  // 横向撕裂：每 1/15 秒换一组 3–5 条带子，左右错开
  const jit = numParam(v, 'jitter', 0.5)
  if (jit > 0.01) {
    const s = scratch('eb1-rewind-src', W, H)
    if (s) {
      s.g.drawImage(work, 0, 0)
      const frame = Math.floor(t * 15)
      const bands = 3 + Math.floor(hash(frame * 1.7) * 3)
      for (let i = 0; i < bands; i += 1) {
        const y = hash(frame * 3.1 + i * 7.7) * H
        const h = H * (0.012 + hash(frame * 5.3 + i) * 0.05)
        const dx = (hash(frame * 2.9 + i * 4.1) - 0.5) * 2 * S0 * 0.06 * jit
        ctx.save()
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.drawImage(s.c, 0, y, W, h, dx, y, W, h)
        ctx.restore()
      }
    }
  }
  // 噪点带：一条亮的雪花带从下往上滚
  const nz = numParam(v, 'noise', 0.5)
  if (nz > 0.01) {
    const tile = grainTile(Math.floor(t * 24))
    const pat = tile ? ctx.createPattern(tile, 'repeat') : null
    if (pat) {
      const bandH = H * 0.07
      const y = H - (((t * 0.9) % 1) + 1) % 1 * (H + bandH)
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalAlpha = 0.45 * nz
      ctx.globalCompositeOperation = 'screen'
      ctx.fillStyle = pat
      ctx.fillRect(0, y, W, bandH)
      ctx.restore()
    }
    grain(ctx, W, H, nz * 0.8, t)
  }
  const hud = strParam(v, 'hud', 'REWIND').trim()
  if (hud && ((t * 2) % 1) < 0.72) {
    const size = S0 * 0.05
    const x = S0 * 0.07
    const y = S0 * 0.09
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.shadowColor = 'rgba(0,0,0,0.5)'
    ctx.shadowBlur = size * 0.2
    ctx.fillStyle = strParam(v, 'hudColor', '#ffffff')
    // ◀◀：两个三角形（不靠字体里的符号）
    for (let i = 0; i < 2; i += 1) {
      const ox = x + i * size * 0.62
      ctx.beginPath()
      ctx.moveTo(ox, y)
      ctx.lineTo(ox + size * 0.62, y - size * 0.38)
      ctx.lineTo(ox + size * 0.62, y + size * 0.38)
      ctx.closePath()
      ctx.fill()
    }
    setFont(ctx, size * 0.82, { weight: 800 })
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(hud, x + size * 1.55, y + size * 0.03)
    ctx.restore()
  }
}

// ── fx-eb1-jdrama 日剧暖调 ────────────────────────────────────────────

function eb1Jdrama(work: HTMLCanvasElement, ctx: Ctx, _box: Box, item: FxItem, v: MotionValues, tools: Eb1Tools): void {
  const { W, H, S: S0 } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb1-jdrama', work)
  if (!snap) return
  const kin = enterK(t, v, 0)
  const warm = numParam(v, 'warm', 0.6) * kin
  const fade = numParam(v, 'fade', 0.35) * kin
  const sat = lerp(1, numParam(v, 'sat', 0.92), kin)
  clearWork(ctx, W, H)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.filter = `sepia(${(warm * 0.2).toFixed(3)}) saturate(${sat.toFixed(3)}) contrast(${(1 - fade * 0.14).toFixed(3)}) brightness(${(1 + fade * 0.05).toFixed(3)})`
  ctx.drawImage(snap, 0, 0)
  ctx.filter = 'none'
  ctx.restore()
  wash(ctx, W, H, '#ffa84f', warm * 0.6, 'soft-light')
  wash(ctx, W, H, '#ffcf8a', warm * 0.12, 'multiply')
  wash(ctx, W, H, '#f6e7d2', fade * 0.26, 'lighten')
  bloom(ctx, snap, W, H, numParam(v, 'bloom', 0.35) * kin, S0 * 0.028, true)
  grain(ctx, W, H, numParam(v, 'grain', 0.12) * kin, t)
}

// ── fx-eb1-tiny 缩小人物·巨字 ─────────────────────────────────────────

function eb1Tiny(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb1Tools): void {
  const { W, H, S: S0, k } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb1-tiny', work)
  if (!snap) return
  const face = faceRect(item, box, snap)
  const kin = easeOutCubic(enterK(t, v, 0.26))
  const bg = strParam(v, 'bg', 'paper')
  fillBg(ctx, snap, W, H, bg, strParam(v, 'bgColor', '#f4ecdf'), S0)
  const tw = W * numParam(v, 'card', 0.42)
  const th = Math.min(tw * 1.3, H * 0.5)
  const tcx = W / 2
  const tcy = H * (W > H ? 0.64 : 0.66)
  const w = lerp(W, tw, kin)
  const h = lerp(H, th, kin)
  const cx = lerp(W / 2, tcx, kin)
  const cy = lerp(H / 2, tcy, kin)
  const wob = boolParam(v, 'wobble', true) ? Math.sin(t * 6.5) * 0.045 * kin : 0
  const target = framing(snap, box, face, tcx - tw / 2, tcy - th / 2, tw, th, 0.34, 0.42)
  const xf = lerpXf(snap, target, kin)
  const border = Math.max(2, 7 * k) * kin
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.translate(cx, cy)
  ctx.rotate(wob)
  ctx.translate(-cx, -cy)
  const x = cx - w / 2
  const y = cy - h / 2
  const r = S0 * 0.03 * kin
  ctx.save()
  ctx.shadowColor = `rgba(0,0,0,${(0.35 * kin).toFixed(3)})`
  ctx.shadowBlur = S0 * 0.03
  ctx.shadowOffsetY = S0 * 0.012
  ctx.fillStyle = '#ffffff'
  ctx.fill(rrPath(x - border, y - border, w + border * 2, h + border * 2, r + border))
  ctx.restore()
  ctx.save()
  ctx.clip(rrPath(x, y, w, h, r))
  // 卡片框和卡里的取景一起从「整屏」插值到「小卡」，画面始终填满卡片
  drawXf(ctx, snap, xf)
  ctx.restore()
  ctx.restore()
  const chars = markup(strParam(v, 'text', '我**裂开**了').trim())
  if (!chars.length) return
  const ts = clamp01((t - numParam(v, 'inSec', 0.26) * 0.7) / 0.32)
  if (ts <= 0) return
  const size = fitSize(ctx, chars, S0 * numParam(v, 'size', 0.2), W * 0.9, { weight: 900 })
  const ty = Math.max(size * 0.8, tcy - th / 2 - size * 1.0)
  const dark = bg === 'black' || bg === 'blur'
  const fill = dark ? '#ffffff' : strParam(v, 'textColor', '#1f1f1f')
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const n = chars.length
  drawRun(ctx, chars, W / 2, ty, size, 'center', {
    fill,
    accent: strParam(v, 'accent', '#ff5a4f'),
    weight: 900,
    stroke: dark ? '#111111' : undefined,
    strokeW: dark ? size * 0.06 : 0,
    pop: (i) => {
      const kc = clamp01((ts * (n * 0.5 + 1) - i * 0.5) / 1)
      return kc <= 0 ? 0 : lerp(1.7, 1, easeOutCubic(kc))
    }
  })
  ctx.restore()
}

// ── fx-eb1-surround 四周铺素材 ────────────────────────────────────────

function eb1Surround(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb1Tools): void {
  const { W, H, S: S0 } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb1-surround', work)
  if (!snap) return
  const face = faceRect(item, box, snap)
  const kin = easeOutCubic(clamp01(t / 0.3))
  fillBg(ctx, snap, W, H, strParam(v, 'bg', 'blur'), strParam(v, 'bgColor', '#1c1c22'), S0)
  const mw = W * numParam(v, 'main', 0.5)
  const mh = Math.min(mw * 1.25, H * 0.5)
  const target = framing(snap, box, face, W / 2 - mw / 2, H / 2 - mh / 2, mw, mh, 0.34, 0.42)
  const xf = lerpXf(snap, target, kin)
  const w = lerp(W, mw, kin)
  const h = lerp(H, mh, kin)
  const r = S0 * 0.03 * kin
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.45)'
  ctx.shadowBlur = S0 * 0.03
  ctx.fillStyle = '#ffffff'
  const b = S0 * 0.008 * kin
  ctx.fill(rrPath(W / 2 - w / 2 - b, H / 2 - h / 2 - b, w + b * 2, h + b * 2, r + b))
  ctx.restore()
  ctx.save()
  ctx.clip(rrPath(W / 2 - w / 2, H / 2 - h / 2, w, h, r))
  drawXf(ctx, snap, xf)
  ctx.restore()
  const items = listOf(strParam(v, 'items', '塔罗牌|星座|MBTI|烧香')).slice(0, 4)
  const icons = strParam(v, 'icons', '🔮|⭐|🧠|🙏')
    .split('|')
    .map((s) => s.trim())
  const d = item.duration ?? 4
  const times = timesOf(strParam(v, 'times', ''), 4, Math.min(Math.max(0.6, d * 0.5), 2))
  // 卡片按短边定大小，压在人像卡的四个角上（只盖住人像边缘一小截，横屏竖屏都不互相叠）
  const cw = Math.min(S0 * 0.3, H * 0.3)
  const chh = cw * 0.9
  const ox = mw / 2 + cw * 0.08
  const oy = Math.max(mh / 2 - chh * 0.12, chh * 0.56)
  const pos: Array<[number, number, number]> = [
    [W / 2 - ox, H / 2 - oy, -0.08],
    [W / 2 + ox, H / 2 - oy + chh * 0.06, 0.07],
    [W / 2 - ox, H / 2 + oy - chh * 0.04, 0.06],
    [W / 2 + ox, H / 2 + oy + chh * 0.04, -0.07]
  ]
  items.forEach((word, i) => {
    const ki = clamp01((t - 0.25 - times[i]) / 0.25)
    if (ki <= 0) return
    const [px, py, rot] = pos[i]
    const x = clamp(px, cw / 2 + S0 * 0.02, W - cw / 2 - S0 * 0.02)
    const y = clamp(py, chh / 2 + S0 * 0.02, H - chh / 2 - S0 * 0.02)
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rot * (2 - easeOutBack(ki)))
    const s = easeOutBack(ki)
    ctx.scale(s, s)
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = S0 * 0.02
    ctx.shadowOffsetY = S0 * 0.008
    ctx.fillStyle = strParam(v, 'cardColor', '#ffffff')
    ctx.fill(rrPath(-cw / 2, -chh / 2, cw, chh, S0 * 0.025))
    ctx.shadowColor = 'rgba(0,0,0,0)'
    emoji(ctx, icons[i] ?? '', 0, -chh * 0.12, chh * 0.42)
    label(ctx, word, 0, chh * 0.3, chh * 0.16, strParam(v, 'textColor', '#222222'), { weight: 800, maxW: cw * 0.88 })
    ctx.restore()
  })
  ctx.restore()
}

// ── fx-eb1-lightleak 胶片漏光 ─────────────────────────────────────────

/** 画面边框：胶片齿孔边（竖屏压在左右两条长边、横屏压在上下）/ 柔白圆角边。k 是出现进度 */
function filmBorder(ctx: Ctx, W: number, H: number, kind: string, t: number, k: number): void {
  if ((kind !== 'film' && kind !== 'soft') || k <= 0.01) return
  const S0 = Math.min(W, H)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = clamp01(k)
  if (kind === 'soft') {
    const m = S0 * 0.035
    const p = new Path2D()
    p.rect(0, 0, W, H)
    rrPath(m, m, W - m * 2, H - m * 2, S0 * 0.045, p)
    ctx.shadowColor = 'rgba(70,50,30,0.3)'
    ctx.shadowBlur = S0 * 0.02
    ctx.fillStyle = '#fbf8f2'
    ctx.fill(p, 'evenodd')
    ctx.restore()
    return
  }
  const portrait = H >= W
  const bw = S0 * 0.07
  const step = bw * 0.66
  const hw = bw * 0.36
  const hh = bw * 0.26
  // 胶片慢慢往前走
  const off = (t * S0 * 0.05) % step
  ctx.fillStyle = '#17120e'
  if (portrait) {
    ctx.fillRect(0, 0, bw, H)
    ctx.fillRect(W - bw, 0, bw, H)
  } else {
    ctx.fillRect(0, 0, W, bw)
    ctx.fillRect(0, H - bw, W, bw)
  }
  ctx.fillStyle = 'rgba(246,238,226,0.9)'
  const long = portrait ? H : W
  for (let p = -step + off; p < long + step; p += step) {
    if (portrait) {
      ctx.fill(rrPath((bw - hw) / 2, p, hw, hh, hh * 0.28))
      ctx.fill(rrPath(W - bw + (bw - hw) / 2, p, hw, hh, hh * 0.28))
    } else {
      ctx.fill(rrPath(p, (bw - hw) / 2, hh, hw, hh * 0.28))
      ctx.fill(rrPath(p, H - bw + (bw - hw) / 2, hh, hw, hh * 0.28))
    }
  }
  // 片边一道暖色曝光痕
  const g = portrait ? ctx.createLinearGradient(bw, 0, bw + S0 * 0.03, 0) : ctx.createLinearGradient(0, bw, 0, bw + S0 * 0.03)
  g.addColorStop(0, 'rgba(255,150,70,0.28)')
  g.addColorStop(1, 'rgba(255,150,70,0)')
  ctx.fillStyle = g
  if (portrait) ctx.fillRect(bw, 0, S0 * 0.03, H)
  else ctx.fillRect(0, bw, W, S0 * 0.03)
  ctx.restore()
}

function eb1LightLeak(work: HTMLCanvasElement, ctx: Ctx, _box: Box, item: FxItem, v: MotionValues, tools: Eb1Tools): void {
  const { W, H, S: S0 } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb1-lightleak', work)
  if (!snap) return
  const kin = easeOutCubic(enterK(t, v, 0.5))
  const fade = numParam(v, 'fade', 0.2) * kin
  clearWork(ctx, W, H)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.filter = `contrast(${(1 - fade * 0.15).toFixed(3)}) saturate(${(1 - fade * 0.12).toFixed(3)}) brightness(${(1 + fade * 0.03).toFixed(3)})`
  ctx.drawImage(snap, 0, 0)
  ctx.filter = 'none'
  ctx.restore()
  wash(ctx, W, H, '#f3e6d4', fade * 0.3, 'lighten')
  bloom(ctx, snap, W, H, numParam(v, 'halation', 0.35) * kin, S0 * 0.03, true)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  lightLeak(ctx, W, H, t * numParam(v, 'speed', 1), numParam(v, 'amount', 0.6) * kin, strParam(v, 'tone', 'warm') as LeakTone, {
    side: strParam(v, 'side', 'right') as LeakSide,
    seed: 2
  })
  filmDust(ctx, W, H, t, numParam(v, 'dust', 0.35) * kin, 3)
  ctx.restore()
  grain(ctx, W, H, numParam(v, 'grain', 0.25) * kin, t)
  filmBorder(ctx, W, H, strParam(v, 'border', 'none'), t, kin)
}

// ── fx-eb1-bokeh 梦幻光斑 ─────────────────────────────────────────────

const PASTEL_WASH: Record<string, string> = { cream: '#fbeedd', pink: '#fde4ec', blue: '#e4eefb', rainbow: '#f8ecf2' }

function eb1Bokeh(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb1Tools): void {
  const { W, H, S: S0 } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb1-bokeh', work)
  if (!snap) return
  const face = faceRect(item, box, snap)
  const kin = easeOutCubic(enterK(t, v, 0.5))
  const tone = strParam(v, 'tone', 'cream')
  clearWork(ctx, W, H)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.drawImage(snap, 0, 0)
  ctx.restore()
  // 柔焦：虚化的一层 screen 叠回去（亮部发柔光，暗部不脏）
  const soft = numParam(v, 'soft', 0.4) * kin
  if (soft > 0.01) {
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalCompositeOperation = 'screen'
    ctx.globalAlpha = soft * 0.42
    blurInto(ctx, snap, W, H, S0 * 0.022, 1)
    ctx.restore()
  }
  wash(ctx, W, H, PASTEL_WASH[tone] ?? PASTEL_WASH.cream, numParam(v, 'pastel', 0.25) * kin * 0.4, 'lighten')
  bloom(ctx, snap, W, H, soft * 0.6, S0 * 0.03)
  const fx = face.x + face.w / 2
  const fy = face.y + face.h / 2
  const fr = Math.max(face.w, face.h) * 0.75
  const avoid = boolParam(v, 'avoidFace', true)
  const weight = avoid
    ? (x: number, y: number): number => {
      const d = Math.hypot(x - fx, (y - fy) * 0.85) / fr
      return clamp01((d - 0.75) / 0.6)
    }
    : undefined
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  bokeh(ctx, W, H, t, {
    count: Math.round(clamp(numParam(v, 'count', 16), 1, 60)),
    size: numParam(v, 'size', 0.075) * S0,
    tone: tone as BokehTone,
    amount: numParam(v, 'amount', 0.6) * kin,
    drift: numParam(v, 'drift', 0.6),
    seed: 5,
    weight
  })
  if (boolParam(v, 'glints', true)) {
    for (let i = 0; i < 6; i += 1) {
      const x = hash(i * 4.1 + 1) * W
      const y = hash(i * 2.7 + 5) * H * 0.85
      const w = weight ? weight(x, y) : 1
      const tw = Math.max(0, Math.sin(t * 2.6 + i * 1.9))
      glint(ctx, x, y, S0 * (0.012 + hash(i * 3.3) * 0.014) * (0.6 + tw * 0.4), '#fffaf0', tw * w * kin * 0.9)
    }
  }
  ctx.restore()
}

// ── fx-eb1-scrapbook 手帐拼贴页 ───────────────────────────────────────

function notebookPaper(ctx: Ctx, W: number, H: number, kind: string, color: string): void {
  const S0 = Math.min(W, H)
  const base = kind === 'kraft' && color.toLowerCase() === '#fbf7ef' ? '#d8bd96' : color
  paperBg(ctx, W, H, base)
  ctx.save()
  const step = S0 * 0.055
  if (kind === 'grid' || kind === 'lines') {
    ctx.strokeStyle = 'rgba(110,145,180,0.2)'
    ctx.lineWidth = Math.max(1, S0 * 0.0016)
    ctx.beginPath()
    for (let y = step * 0.5; y < H; y += step) {
      ctx.moveTo(0, y)
      ctx.lineTo(W, y)
    }
    if (kind === 'grid')
      for (let x = step * 0.5; x < W; x += step) {
        ctx.moveTo(x, 0)
        ctx.lineTo(x, H)
      }
    ctx.stroke()
    if (kind === 'lines') {
      ctx.strokeStyle = 'rgba(224,120,106,0.35)'
      ctx.beginPath()
      ctx.moveTo(S0 * 0.1, 0)
      ctx.lineTo(S0 * 0.1, H)
      ctx.stroke()
    }
  } else if (kind === 'dots') {
    ctx.fillStyle = 'rgba(110,100,90,0.26)'
    for (let y = step * 0.5; y < H; y += step)
      for (let x = step * 0.5; x < W; x += step) {
        ctx.beginPath()
        ctx.arc(x, y, Math.max(1, S0 * 0.0022), 0, TAU)
        ctx.fill()
      }
  } else if (kind === 'kraft') {
    // 牛皮纸纤维
    ctx.strokeStyle = 'rgba(90,60,30,0.08)'
    ctx.lineWidth = Math.max(1, S0 * 0.0015)
    for (let i = 0; i < 160; i += 1) {
      const x = hash(i * 1.7 + 3) * W
      const y = hash(i * 2.3 + 9) * H
      const L = S0 * (0.01 + hash(i * 3.9) * 0.03)
      const a = hash(i * 5.1) * TAU
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L)
      ctx.stroke()
    }
  }
  ctx.restore()
}

function eb1Scrapbook(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb1Tools): void {
  const { W, H, S: S0, land } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb1-scrapbook', work)
  if (!snap) return
  const face = faceRect(item, box, snap)
  const inSec = numParam(v, 'inSec', 0.45)
  const kin = easeOutCubic(enterK(t, v, 0.45))
  const ink = strParam(v, 'ink', '#4a3f38')
  const accent = strParam(v, 'accent', '#e0786a')
  clearWork(ctx, W, H)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  notebookPaper(ctx, W, H, strParam(v, 'paper', 'grid'), strParam(v, 'paperColor', '#fbf7ef'))
  // 照片的目标位置：竖屏在中间偏上，横屏在左边
  let pw: number
  let ph: number
  let pcx: number
  let pcy: number
  if (land) {
    ph = H * 0.7
    pw = Math.min(ph * 0.86, W * 0.42)
    pcx = W * 0.33
    pcy = H * 0.52
  } else {
    pw = W * numParam(v, 'size', 0.74)
    ph = Math.min(pw * 1.16, H * 0.54)
    pcx = W / 2
    pcy = H * 0.5
  }
  const tilt = (numParam(v, 'tilt', -3) * Math.PI) / 180
  const w = lerp(W, pw, kin)
  const h = lerp(H, ph, kin)
  const cx = lerp(W / 2, pcx, kin)
  const cy = lerp(H / 2, pcy, kin)
  const target = framing(snap, box, face, pcx - pw / 2, pcy - ph / 2, pw, ph, 0.36, 0.42)
  const xf = lerpXf(snap, target, kin)
  const border = S0 * 0.02 * kin
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(tilt * kin)
  ctx.translate(-cx, -cy)
  ctx.save()
  ctx.shadowColor = `rgba(70,50,30,${(0.3 * kin).toFixed(3)})`
  ctx.shadowBlur = S0 * 0.025
  ctx.shadowOffsetY = S0 * 0.01
  ctx.fillStyle = '#fffdf8'
  ctx.fillRect(cx - w / 2 - border, cy - h / 2 - border, w + border * 2, h + border * 2.6)
  ctx.restore()
  ctx.save()
  ctx.beginPath()
  ctx.rect(cx - w / 2, cy - h / 2, w, h)
  ctx.clip()
  // 照片框从整屏收到目标位置，框里的取景跟着插值（和 fx-eb1-tiny 一样始终填满）
  drawXf(ctx, snap, xf)
  ctx.restore()
  // 两条胶带压在照片上边两个角
  const kt = clamp01((t - inSec * 0.9) / 0.28)
  if (kt > 0) {
    const tw = pw * 0.34
    const th = S0 * 0.045
    washi(ctx, cx - pw / 2 + tw * 0.25, cy - ph / 2 - border * 0.2, tw, th, -0.62, strParam(v, 'tape', '#f6c9a8'), {
      look: 'stripe',
      reveal: easeOutCubic(kt),
      shadow: S0 * 0.006,
      seed: 2
    })
    const kt2 = clamp01((t - inSec * 0.9 - 0.12) / 0.28)
    washi(ctx, cx + pw / 2 - tw * 0.25, cy - ph / 2 - border * 0.2, tw, th, 0.58, strParam(v, 'tape2', '#bcd8e8'), {
      look: 'dot',
      reveal: easeOutCubic(kt2),
      shadow: S0 * 0.006,
      seed: 5
    })
  }
  ctx.restore()
  // 手写标题：笔尖从左往右写出来
  const tStart = inSec + 0.15
  const title = markup(strParam(v, 'title', '今天也要**好好吃饭**').trim())
  const tx = land ? W * 0.74 : W / 2
  const ty = land ? H * 0.4 : Math.max(S0 * 0.12, pcy - ph / 2 - S0 * 0.13)
  let titleW = 0
  let titleSize = 0
  if (title.length) {
    const maxW = land ? W * 0.4 : W * 0.86
    titleSize = fitSize(ctx, title, S0 * (land ? 0.075 : 0.085), maxW, { family: 'marker', weight: 400 })
    titleW = runWidth(ctx, title, titleSize, { family: 'marker', weight: 400 })
    const kw = clamp01((t - tStart) / Math.max(0.3, title.length * 0.09))
    if (kw > 0) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(tx - titleW / 2 - titleSize, ty - titleSize, (titleW + titleSize) * kw + titleSize * 0.5, titleSize * 2)
      ctx.clip()
      drawRun(ctx, title, tx, ty, titleSize, 'center', { fill: ink, accent, family: 'marker', weight: 400 })
      ctx.restore()
      if (kw < 1) {
        ctx.fillStyle = accent
        ctx.beginPath()
        ctx.arc(tx - titleW / 2 + titleW * kw, ty + titleSize * 0.38, titleSize * 0.07, 0, TAU)
        ctx.fill()
      }
    }
  }
  const note = strParam(v, 'note', 'day 03').trim()
  const kn = clamp01((t - tStart - 0.35) / 0.3)
  if (note && kn > 0) {
    ctx.save()
    ctx.globalAlpha = kn
    const ns = S0 * 0.042
    const nx = land ? tx : pcx + pw / 2 - S0 * 0.02
    const ny = land ? ty + (titleSize || ns) * 1.25 : pcy + ph / 2 + S0 * 0.075
    label(ctx, note, nx, ny, ns, ink, { family: 'marker', weight: 400, align: land ? 'center' : 'right', maxW: land ? W * 0.36 : W * 0.6 })
    ctx.restore()
  }
  // 小涂鸦：照片左上一颗闪光、右下一颗爱心、标题末尾一个小太阳；会轻轻抖
  if (boolParam(v, 'doodles', true)) {
    const kd = clamp01((t - tStart - 0.2) / 0.7)
    if (kd > 0) {
      const ds = S0 * 0.09
      const spots: Array<[DoodleKind, number, number, number]> = land
        ? [
          ['sparkle', pcx - pw / 2 - ds * 0.2, pcy - ph / 2 + ds * 0.2, ds * 0.9],
          ['heart', pcx + pw / 2 + ds * 0.35, pcy + ph / 2 - ds * 0.4, ds * 0.8],
          ['flower', tx + Math.min(titleW, W * 0.36) / 2 + ds * 0.3, ty - ds * 0.55, ds * 0.7]
        ]
        : [
          ['sparkle', pcx - pw / 2 - ds * 0.05, pcy - ph / 2 + ds * 0.85, ds * 0.85],
          ['heart', pcx + pw / 2 - ds * 0.1, pcy + ph / 2 + ds * 0.15, ds * 0.8],
          ['flower', pcx - pw / 2 + ds * 0.5, pcy + ph / 2 + ds * 0.95, ds * 0.7]
        ]
      const strokes: CraftStrokes = []
      spots.forEach(([kind, x, y, s]) => strokes.push(...doodle(kind, x, y, s)))
      const boiled = wobbleStrokes(strokes, S0 * 0.0016, boilSeed(t) + 1)
      ctx.save()
      inkStrokes(ctx, boiled, kd, accent, Math.max(2, S0 * 0.0065), { crayon: true, seed: boilSeed(t) })
      ctx.restore()
    }
  }
  ctx.restore()
}

// ── fx-eb1-crayon 蜡笔涂鸦围着脸 ──────────────────────────────────────

const CRAYON_INK: Record<string, string> = { sunny: '#ffd978', love: '#ff98ae', shy: '#ff98ae', idea: '#ffffff', cry: '#93c9f2' }

function eb1Crayon(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues): void {
  const { S: S0 } = frameOf(work)
  const t = timeOf(item)
  const face = faceRect(item, box, work)
  const theme = strParam(v, 'theme', 'sunny')
  const ink = strParam(v, 'ink', '').trim() || CRAYON_INK[theme] || CRAYON_INK.sunny
  const sc = clamp(numParam(v, 'scale', 1), 0.3, 3)
  const lw = Math.max(2, S0 * 0.011) * clamp(numParam(v, 'width', 1), 0.2, 4)
  const u = clamp01(t / Math.max(0.05, numParam(v, 'inSec', 0.55)))
  const out = exitK(t, item, numParam(v, 'outSec', 0.25))
  if (u <= 0 || out >= 1) return
  const fx = face.x + face.w / 2
  const fy = face.y + face.h / 2
  const fw = face.w * sc
  const fh = face.h * sc
  const strokes: CraftStrokes = []
  const fills: Array<{ path: CraftStrokes; at: number; color: string }> = []
  const glow: Array<[number, number, number]> = []
  if (theme === 'love') {
    const hearts: Array<[number, number, number]> = [
      [-0.85, -0.3, 0.3],
      [0.82, -0.48, 0.36],
      [1.0, 0.08, 0.2],
      [-0.6, -0.86, 0.18]
    ]
    hearts.forEach(([dx, dy, s], i) => {
      const hs = doodle('heart', fx + dx * fw, fy + dy * fh, fw * s)
      strokes.push(...hs)
      fills.push({ path: hs, at: (i + 1) / hearts.length, color: ink })
    })
    strokes.push(...doodle('sparkle', fx + fw * 0.45, fy - fh * 0.88, fw * 0.16))
  } else if (theme === 'shy') {
    for (const side of [-1, 1]) {
      const cx = fx + side * fw * 0.32
      const cy = fy + fh * 0.22
      glow.push([cx, cy, fw * 0.2])
      for (let i = 0; i < 3; i += 1) {
        const x = cx + (i - 1) * fw * 0.075
        strokes.push([
          [x - fw * 0.03, cy + fh * 0.045],
          [x + fw * 0.03, cy - fh * 0.045]
        ])
      }
    }
    strokes.push(...doodle('heart', fx + fw * 0.82, fy - fh * 0.42, fw * 0.22))
    strokes.push(...doodle('rays', fx - fw * 0.78, fy - fh * 0.42, fw * 0.3))
  } else if (theme === 'idea') {
    const bx = fx + fw * 0.08
    const by = face.y - fh * 0.32
    const bs = fw * 0.5
    const bulb = doodle('bulb', bx, by, bs)
    strokes.push(...bulb)
    fills.push({ path: [bulb[0]], at: 0.45, color: 'rgba(255,232,140,0.85)' })
    for (let i = 0; i < 5; i += 1) {
      const a = -Math.PI / 2 + (i - 2) * 0.55
      strokes.push([
        [bx + Math.cos(a) * bs * 0.62, by - bs * 0.1 + Math.sin(a) * bs * 0.62],
        [bx + Math.cos(a) * bs * 0.86, by - bs * 0.1 + Math.sin(a) * bs * 0.86]
      ])
    }
    strokes.push(...doodle('sparkle', bx - bs * 1.05, by + bs * 0.2, bs * 0.32))
  } else if (theme === 'cry') {
    for (const side of [-1, 1]) {
      const ex = fx + side * fw * 0.21
      const ey = fy - fh * 0.02
      const pts: Array<[number, number]> = []
      for (let i = 0; i <= 18; i += 1) {
        const k = i / 18
        pts.push([ex + side * fw * 0.03 * k + Math.sin(k * Math.PI * 3) * fw * 0.025, ey + k * fh * 0.5])
      }
      strokes.push(pts)
      const drop = doodle('drop', ex + side * fw * 0.05, ey + fh * 0.62, fw * 0.12)
      strokes.push(...drop)
      fills.push({ path: drop, at: 0.95, color: ink })
    }
  } else {
    // sunny：头顶一圈光芒 + 一朵小花 + 两颗闪光
    // 光芒从头发外沿往外放（脸框只到额头，头发再往上约 0.35 个脸高）
    const R0 = fh * 0.98
    const R1 = fh * 1.26
    for (let i = 0; i < 7; i += 1) {
      const a = -Math.PI * 0.86 + (i / 6) * Math.PI * 0.72
      const wob = i % 2 ? 0.9 : 1
      strokes.push([
        [fx + Math.cos(a) * R0, fy - fh * 0.05 + Math.sin(a) * R0],
        [fx + Math.cos(a) * R1 * wob, fy - fh * 0.05 + Math.sin(a) * R1 * wob]
      ])
    }
    strokes.push(...doodle('flower', fx + fw * 0.95, fy - fh * 0.5, fw * 0.36))
    strokes.push(...doodle('sparkle', fx - fw * 0.95, fy - fh * 0.42, fw * 0.3))
    strokes.push(...doodle('sparkle', fx - fw * 0.62, fy - fh * 1.12, fw * 0.16))
  }
  const boil = boolParam(v, 'boil', true)
  const seed = boil ? boilSeed(t) : 0
  const amp = boil ? lw * 0.32 : 0
  const drawn = wobbleStrokes(strokes, amp, seed + 1)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1 - out
  // 腮红：两团柔粉（先画，斜线压在上面）
  for (const [x, y, r] of glow) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, `rgba(255,130,155,${(0.58 * u).toFixed(3)})`)
    g.addColorStop(1, 'rgba(255,140,160,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.ellipse(x, y, r, r * 0.55, 0, 0, TAU)
    ctx.fill()
  }
  for (const f of fills) {
    const kf = clamp01((u - f.at * 0.85) / 0.15)
    if (kf <= 0) continue
    const one = wobbleStrokes(f.path, amp, seed + 1)
    ctx.save()
    ctx.globalAlpha *= kf * (f.color === ink ? 0.55 : 1)
    ctx.fillStyle = f.color
    if (theme === 'idea') {
      ctx.shadowColor = 'rgba(255,226,120,0.9)'
      ctx.shadowBlur = S0 * 0.04 * (0.8 + 0.2 * Math.sin(t * 9))
    }
    strokePath(ctx, one[0])
    ctx.fill()
    ctx.restore()
  }
  inkStrokes(ctx, drawn, u, ink, lw, { crayon: true, under: theme === 'shy' ? undefined : 'rgba(40,30,25,0.24)', seed })
  ctx.restore()
}

// ── 入口 ──────────────────────────────────────────────────────────────

/** work 阶段：按效果条顺序逐个改写本层画面 */
export function applyEb1Work(work: HTMLCanvasElement, ctx: Ctx, box: Box, effects: FxItem[], tools: Eb1Tools): void {
  for (const item of effects) {
    if (!EB1_IDS.has(item.id)) continue
    const v = tools.values(item)
    ctx.save()
    try {
      withPaintObjects(ctx,v,(surface,at)=>{
        const ctx=surface
        const timed=at==null?item:{...item,time:at,progress:at/Math.max(.001,item.duration??1)}
        switch (timed.id) {
          case 'fx-eb1-focus':
            eb1Focus(work, ctx, box, timed, v, tools)
            break
          case 'fx-eb1-dimword':
            eb1DimWord(work, ctx, box, timed, v, tools)
            break
          case 'fx-eb1-spot':
            eb1Spot(work, ctx, box, timed, v, tools)
            break
          case 'fx-eb1-vignette':
            eb1Vignette(work, ctx, box, timed, v, tools)
            break
          case 'fx-eb1-sink':
            eb1Sink(work, ctx, box, timed, v, tools)
            break
          case 'fx-eb1-suspense':
            eb1Suspense(work, ctx, box, timed, v, tools)
            break
          case 'fx-eb1-reaction':
            eb1Reaction(work, ctx, box, timed, v, tools)
            break
          case 'fx-eb1-quad':
            eb1Quad(work, ctx, box, timed, v, tools)
            break
          case 'fx-eb1-parallel':
            eb1Parallel(work, ctx, box, timed, v, tools)
            break
          case 'fx-eb1-heart':
            eb1Heart(work, ctx, box, timed, v, tools)
            break
          case 'fx-eb1-dv':
            eb1Dv(work, ctx, box, timed, v, tools)
            break
          case 'fx-eb1-memory':
            eb1Memory(work, ctx, box, timed, v, tools)
            break
          case 'fx-eb1-rewind':
            eb1Rewind(work, ctx, box, timed, v, tools)
            break
          case 'fx-eb1-jdrama':
            eb1Jdrama(work, ctx, box, timed, v, tools)
            break
          case 'fx-eb1-tiny':
            eb1Tiny(work, ctx, box, timed, v, tools)
            break
          case 'fx-eb1-surround':
            eb1Surround(work, ctx, box, timed, v, tools)
            break
          case 'fx-eb1-lightleak':
            eb1LightLeak(work, ctx, box, timed, v, tools)
            break
          case 'fx-eb1-bokeh':
            eb1Bokeh(work, ctx, box, timed, v, tools)
            break
          case 'fx-eb1-scrapbook':
            eb1Scrapbook(work, ctx, box, timed, v, tools)
            break
          case 'fx-eb1-crayon':
            eb1Crayon(work, ctx, box, timed, v)
            break
          default:
            break
        }
      },item.time??0)
    } finally {
      ctx.restore()
    }
  }
}

// ── 面板缩略图（没有示例素材时的兜底示意图） ──────────────────────────

export function paintEb1Thumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB1_IDS.has(id)) return false
  const W = width
  const H = height
  const s = Math.min(W, H)
  const cx = W / 2
  const cy = H / 2
  ctx.save()
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#3a4256')
  g.addColorStop(1, '#1b1f29')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  const person = (x: number, y: number, r: number, color = '#9aa4b8'): void => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x, y - r * 0.25, r * 0.42, 0, TAU)
    ctx.fill()
    ctx.beginPath()
    ctx.ellipse(x, y + r * 0.75, r * 0.85, r * 0.6, 0, Math.PI, 0)
    ctx.fill()
  }
  const word = (text: string, x: number, y: number, size: number, fill = '#ffffff', stroke = ''): void => {
    setFont(ctx, size, { weight: 900 })
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    if (stroke) {
      ctx.lineJoin = 'round'
      ctx.lineWidth = size * 0.16
      ctx.strokeStyle = stroke
      ctx.strokeText(text, x, y)
    }
    ctx.fillStyle = fill
    ctx.fillText(text, x, y)
  }
  switch (id) {
    case 'fx-eb1-focus':
      ctx.fillStyle = 'rgba(10,12,16,0.55)'
      ctx.fillRect(0, 0, W, H)
      ctx.save()
      ctx.clip(circlePath(cx, cy, s * 0.32))
      ctx.fillStyle = '#3a4256'
      ctx.fillRect(0, 0, W, H)
      person(cx, cy + s * 0.02, s * 0.26)
      ctx.restore()
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = s * 0.02
      ctx.stroke(circlePath(cx, cy, s * 0.32))
      break
    case 'fx-eb1-dimword':
      person(cx, cy + s * 0.08, s * 0.38, '#5d6576')
      ctx.fillStyle = 'rgba(0,0,0,0.4)'
      ctx.fillRect(0, 0, W, H)
      word('重', cx, cy - s * 0.2, s * 0.16)
      word('点', cx, cy, s * 0.16, '#ffd76a')
      word('词', cx, cy + s * 0.2, s * 0.16, '#ffd76a')
      break
    case 'fx-eb1-spot':
      person(cx, cy + s * 0.08, s * 0.38, '#c9b49a')
      vignette(ctx, W, H, cx, cy, s * 0.18, s * 0.6, '0,0,0', 0.85)
      word('？', cx, cy - s * 0.32, s * 0.2, '#ffe14d', '#151515')
      break
    case 'fx-eb1-vignette':
    case 'fx-eb1-suspense':
    case 'fx-eb1-sink':
      person(cx, cy + s * 0.08, s * 0.4, id === 'fx-eb1-sink' ? '#8f8f8f' : '#9aa4b8')
      vignette(ctx, W, H, cx, cy, s * 0.2, s * 0.75, id === 'fx-eb1-suspense' ? '6,40,38' : '0,0,0', 0.85)
      if (id === 'fx-eb1-suspense') {
        ctx.fillStyle = '#000'
        ctx.fillRect(0, 0, W, H * 0.1)
        ctx.fillRect(0, H * 0.9, W, H * 0.1)
      }
      break
    case 'fx-eb1-reaction':
      ctx.fillStyle = '#2f5ec4'
      ctx.fillRect(0, 0, W, H)
      person(cx, cy + s * 0.18, s * 0.55, '#a9c1f5')
      word('准备', cx, cy - s * 0.3, s * 0.16, '#ffe600', '#111')
      break
    case 'fx-eb1-quad':
      ctx.fillStyle = '#121212'
      ctx.fillRect(0, 0, W, H)
      for (let i = 0; i < 4; i += 1) {
        const x = (i % 2) * (W / 2) + W * 0.01
        const y = (i >> 1) * (H / 2) + H * 0.01
        ctx.fillStyle = ['#3a4256', '#5a4632', '#2e4466', '#4a4a4a'][i]
        ctx.fill(rrPath(x, y, W / 2 - W * 0.02, H / 2 - H * 0.02, s * 0.02))
        person(x + W * 0.24, y + H * 0.26, s * 0.18)
      }
      ctx.fillStyle = '#fff'
      ctx.fill(rrPath(cx - s * 0.3, cy - s * 0.08, s * 0.6, s * 0.16, s * 0.03))
      word('专业转场', cx, cy, s * 0.09, '#111')
      break
    case 'fx-eb1-parallel':
      for (let i = 0; i < 3; i += 1) {
        const y = cy + (i - 1) * s * 0.3
        ctx.fillStyle = '#20232b'
        ctx.fill(rrPath(cx - s * 0.26, y - s * 0.13, s * 0.4, s * 0.26, s * 0.05))
        person(cx - s * 0.06, y, s * 0.12, i < 2 ? '#5a6274' : '#9aa4b8')
        ctx.strokeStyle = i === 2 ? '#ffe36e' : '#ffffff'
        ctx.lineWidth = s * 0.012
        ctx.stroke(rrPath(cx - s * 0.26, y - s * 0.13, s * 0.4, s * 0.26, s * 0.05))
      }
      break
    case 'fx-eb1-heart':
      ctx.fillStyle = '#ffd9e4'
      ctx.fillRect(0, 0, W, H)
      candyPattern(ctx, W, H, 'dots', '#ffffff', s, 0)
      ctx.save()
      ctx.clip(heartPath(cx, cy, s * 0.7))
      ctx.fillStyle = '#c98fa0'
      ctx.fillRect(0, 0, W, H)
      person(cx, cy + s * 0.06, s * 0.3, '#f6e3e8')
      ctx.restore()
      twinkle(ctx, cx - s * 0.4, cy - s * 0.3, s * 0.06, '#ffffff', 1)
      twinkle(ctx, cx + s * 0.4, cy + s * 0.25, s * 0.05, '#ffffff', 1)
      break
    case 'fx-eb1-dv':
    case 'fx-eb1-memory':
    case 'fx-eb1-jdrama':
    case 'fx-eb1-rewind': {
      ctx.fillStyle = id === 'fx-eb1-rewind' ? '#6a6a6a' : '#8a6a4a'
      ctx.fillRect(0, 0, W, H)
      person(cx, cy + s * 0.1, s * 0.42, id === 'fx-eb1-rewind' ? '#b8b8b8' : '#e9cfae')
      if (id === 'fx-eb1-dv') {
        ctx.fillStyle = '#ff3b30'
        ctx.beginPath()
        ctx.arc(W * 0.1, H * 0.12, s * 0.035, 0, TAU)
        ctx.fill()
        word('REC', W * 0.22, H * 0.12, s * 0.07)
        word('2026.11.05', W * 0.72, H * 0.88, s * 0.07, '#ffb347')
      } else if (id === 'fx-eb1-memory') {
        ctx.fillStyle = '#050505'
        ctx.fillRect(0, 0, W, H * 0.12)
        ctx.fillRect(0, H * 0.88, W, H * 0.12)
      } else if (id === 'fx-eb1-rewind') {
        word('◀◀ REWIND', W * 0.32, H * 0.12, s * 0.08)
      }
      break
    }
    case 'fx-eb1-tiny':
      paperBg(ctx, W, H, '#f4ecdf')
      ctx.fillStyle = '#fff'
      ctx.fill(rrPath(cx - s * 0.2, cy, s * 0.4, s * 0.42, s * 0.03))
      ctx.fillStyle = '#3a4256'
      ctx.fill(rrPath(cx - s * 0.18, cy + s * 0.02, s * 0.36, s * 0.38, s * 0.02))
      person(cx, cy + s * 0.2, s * 0.16)
      word('我裂开了', cx, cy - s * 0.2, s * 0.15, '#1f1f1f')
      break
    case 'fx-eb1-surround':
      ctx.fillStyle = '#20232b'
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = '#3a4256'
      ctx.fill(rrPath(cx - s * 0.2, cy - s * 0.25, s * 0.4, s * 0.5, s * 0.03))
      person(cx, cy, s * 0.2)
        ;[
          [0.2, 0.22],
          [0.8, 0.22],
          [0.2, 0.78],
          [0.8, 0.78]
        ].forEach(([x, y]) => {
          ctx.fillStyle = '#fff'
          ctx.fill(rrPath(W * x - s * 0.13, H * y - s * 0.12, s * 0.26, s * 0.24, s * 0.03))
        })
      break
    case 'fx-eb1-lightleak':
      ctx.fillStyle = '#7a6250'
      ctx.fillRect(0, 0, W, H)
      person(cx, cy + s * 0.1, s * 0.42, '#e9cfae')
      lightLeak(ctx, W, H, 0.6, 0.85, 'warm', { side: 'right', seed: 2 })
      break
    case 'fx-eb1-bokeh':
      ctx.fillStyle = '#5a5060'
      ctx.fillRect(0, 0, W, H)
      person(cx, cy + s * 0.1, s * 0.42, '#efd9cf')
      bokeh(ctx, W, H, 0.4, { count: 12, size: s * 0.1, tone: 'pink', amount: 0.9, seed: 5 })
      break
    case 'fx-eb1-scrapbook':
      notebookPaper(ctx, W, H, 'grid', '#fbf7ef')
      ctx.save()
      ctx.translate(cx, cy + s * 0.06)
      ctx.rotate(-0.06)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(-s * 0.26, -s * 0.3, s * 0.52, s * 0.62)
      ctx.fillStyle = '#3a4256'
      ctx.fillRect(-s * 0.23, -s * 0.27, s * 0.46, s * 0.52)
      person(0, 0, s * 0.2)
      washi(ctx, -s * 0.2, -s * 0.3, s * 0.2, s * 0.06, -0.6, '#f6c9a8')
      washi(ctx, s * 0.2, -s * 0.3, s * 0.2, s * 0.06, 0.6, '#bcd8e8', { look: 'dot' })
      ctx.restore()
      label(ctx, '今天也要好好吃饭', cx, H * 0.14, s * 0.08, '#4a3f38', { family: 'marker', weight: 400, maxW: W * 0.9 })
      break
    case 'fx-eb1-crayon': {
      person(cx, cy + s * 0.12, s * 0.42, '#c9b49a')
      const rays: CraftStrokes = []
      for (let i = 0; i < 7; i += 1) {
        const a = -Math.PI * 0.85 + (i / 6) * Math.PI * 0.7
        rays.push([
          [cx + Math.cos(a) * s * 0.26, cy + s * 0.05 + Math.sin(a) * s * 0.26],
          [cx + Math.cos(a) * s * 0.36, cy + s * 0.05 + Math.sin(a) * s * 0.36]
        ])
      }
      rays.push(...doodle('flower', cx + s * 0.3, cy - s * 0.14, s * 0.13))
      inkStrokes(ctx, rays, 1, '#ffd978', s * 0.018, { crayon: true })
      break
    }
    default:
      break
  }
  ctx.restore()
  return true
}
