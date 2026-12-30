import { withPaintObjects } from './paintObjects'
/**
 * 口播包装（学自一位口播剪辑博主的成片，逐帧看过后复刻）。都在 work 阶段改写本层画面，
 * 预览与导出同一条管线。人像窗口按人脸框（AppliedEffect.face，没有就按口播构图猜）取景；
 * 本层是抠像（透明底人像）时背景垫到人身后，没抠像时退成「画面小窗 + 背景」，并在日志里提示先抠像。
 *
 * - fx-sy-speedzoom 集中线推近：画面朝人脸猛推一下 + 晃动，四周漫画集中线闪动
 * - fx-sy-window 缩成小窗：整幅画面缩成居中小窗，窗外黑底 / 白底 / 同画面虚化 / 纯色
 * - fx-sy-card 圆角卡片小窗：缩成白边圆角竖卡（按脸取景），左上小标签 + 卡片下白色胶囊字
 * - fx-sy-shape 圆形 / 方形收缩停留：画面收成对准人脸的圆 / 方，停住，结尾再放开
 * - fx-sy-outro 片尾圆形收缩变暗：收成白细圈圆形，再慢慢暗到全黑
 * - fx-sy-avatar 圆形头像：黑底圆头像（抠像时头发冒出圆框）+ 下方胶囊字 + 四周手写词
 * - fx-sy-multi 多画面竖排：2–4 个同一画面的圆 / 圆角方竖排，左侧竖排字
 * - fx-sy-duo 双头像对话：上下两个圆角方头像各配一段字，下段出现后上段变暗
 * - fx-sy-blurpanel 背景虚化面板：整屏虚化，半透明白面板里逐字打出重点句
 * - fx-sy-search 搜索框打字：整屏虚化，白色搜索框横向展开、逐字打出、结尾翻转飞走
 * - fx-sy-softedge 白色柔边：画面四周（或只底部）泛白
 * - fx-sy-bgcycle 换背景·纯色轮换：抠像人物后面的纯色按节奏换
 * - fx-sy-rays 放射光芒背景：旋转的黄黑放射光 + 人物白描边 + 头顶灵光短线
 * - fx-sy-paper 纸纹底：牛皮纸 / 冰蓝 / 米白纸纹底 + 标题 + 人像 + 两条要点
 * - fx-sy-glowcut 抠像发光描边：人物外缘发光 / 白边，背景压黑
 * - fx-sy-behind 头后大字：奶黄大字在头顶（抠像时藏到头后），残影抖入 / 落下 / 淡入 / 弹出
 */

import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import { previewLog } from './previewLog'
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
  faceRect,
  fitSize,
  frameOf,
  hash,
  isMatted,
  label,
  lerp,
  listOf,
  markup,
  paintBehindPerson,
  plain,
  runWidth,
  sec,
  setFont,
  timeOf,
  type Box,
  type Ctx,
  type FxItem
} from './fxWgKit'

export type SyEffectDef = { id: string; name: string; category: 'talk'; durationFrames: number; params: MotionParamDef[] }

export interface SyTools {
  values: (item: FxItem) => MotionValues
  snapshot: (slot: string, work: HTMLCanvasElement) => HTMLCanvasElement | null
}

/** 参考成片里关键词大字的奶黄色（量自「大杂烩」那几帧：#FCFB8C） */
const CREAM = '#fcfb8c'
const ACCENT = '#ffe65c'

const BG_KINDS: Array<[string, string]> = [
  ['black', '黑底'],
  ['white', '白底'],
  ['blur', '同画面虚化'],
  ['color', '纯色']
]

export const SY_EFFECT_ASSETS: SyEffectDef[] = [
  {
    id: 'fx-sy-speedzoom',
    name: '集中线推近（速度线 + 晃动 + 推近）',
    category: 'talk',
    durationFrames: 60,
    params: [
      R('zoom', '推近倍数', 'look', 1, 1.8, 0.01, 1.2),
      R('shake', '晃动', 'look', 0, 1, 0.01, 0.5),
      R('density', '线条密度', 'look', 0.3, 1.8, 0.01, 1),
      R('clear', '中间留空（人脸周围）', 'look', 0.3, 0.95, 0.01, 0.6),
      S('lineColor', '线条颜色', 'look', 'mix', [
        ['mix', '黑白相间'],
        ['dark', '黑'],
        ['light', '白']
      ]),
      R('lineAlpha', '线条不透明度', 'look', 0.2, 1, 0.01, 0.85),
      B('flicker', '线条闪动', 'anim', true),
      sec(R('inSec', '推近时长', 'anim', 0.05, 1.5, 0.01, 0.28))
    ]
  },
  {
    id: 'fx-sy-window',
    name: '缩成小窗（窗外黑底 / 白底 / 虚化）',
    category: 'talk',
    durationFrames: 120,
    params: [
      R('size', '小窗宽度（画宽比例）', 'transform', 0.25, 0.95, 0.01, 0.62),
      R('cy', '小窗中心·垂直', 'transform', 0.15, 0.85, 0.005, 0.46),
      R('round', '圆角', 'look', 0, 0.25, 0.005, 0.03),
      R('border', '描边粗细', 'look', 0, 24, 0.5, 0),
      C('borderColor', '描边颜色', '#ffffff'),
      // 黑底上投影看不见（参数体检 12-01）
      { ...B('shadow', '投影', 'look', false), when: [{ key: 'bg', not: ['black'] }] },
      S('bg', '窗外背景', 'look', 'black', BG_KINDS),
      C('bgColor', '纯色背景', '#111111'),
      sec(R('inSec', '缩小时长', 'anim', 0.05, 1.5, 0.01, 0.3)),
      sec(R('outSec', '结尾放回时长（0 = 不放回）', 'anim', 0, 1.5, 0.01, 0))
    ]
  },
  {
    id: 'fx-sy-card',
    name: '圆角卡片小窗（左上标签 + 胶囊字）',
    category: 'talk',
    durationFrames: 150,
    params: [
      T('tag', '卡片左上标签（**词** 换色，留空不显示）', "**11'** 声明"),
      C('tagColor', '标签字色', '#ffffff'),
      C('tagAccent', '标签强调色', '#ff9ab2'),
      T('caption', '卡片下胶囊字（留空不显示）', ''),
      C('capBg', '胶囊底色', '#ffffff'),
      C('capColor', '胶囊字色', '#2b2b2b'),
      R('size', '卡片宽度（画宽比例）', 'transform', 0.3, 0.9, 0.01, 0.64),
      R('aspect', '卡片高宽比', 'look', 0.8, 1.8, 0.01, 1.38),
      R('cy', '卡片中心·垂直', 'transform', 0.2, 0.8, 0.005, 0.4),
      R('round', '圆角', 'look', 0, 0.2, 0.005, 0.07),
      R('border', '白边粗细', 'look', 0, 16, 0.5, 3),
      C('borderColor', '白边颜色', '#f2f2f2'),
      R('faceFrac', '人像大小（脸高占卡片高）', 'transform', 0.12, 0.6, 0.01, 0.24),
      S('bg', '卡片外背景', 'look', 'black', BG_KINDS),
      C('bgColor', '纯色背景', '#111111'),
      sec(R('inSec', '缩小时长', 'anim', 0.05, 1.5, 0.01, 0.32))
    ]
  },
  {
    id: 'fx-sy-shape',
    name: '圆形 / 方形收缩停留（对准人脸）',
    category: 'talk',
    durationFrames: 30,
    params: [
      S('shape', '形状', 'look', 'circle', [
        ['circle', '圆形'],
        ['square', '方形'],
        ['rounded', '圆角方']
      ]),
      R('size', '停留时大小（短边比例）', 'transform', 0.2, 1, 0.01, 0.58),
      B('follow', '对准人脸', 'transform', true),
      R('ring', '描边粗细', 'look', 0, 20, 0.5, 0),
      C('ringColor', '描边颜色', '#ffffff'),
      C('bgColor', '外面底色', '#000000'),
      sec(R('inSec', '收缩时长', 'anim', 0.05, 1.5, 0.01, 0.2)),
      sec(R('outSec', '结尾放开时长（0 = 不放开）', 'anim', 0, 1.5, 0.01, 0.15))
    ]
  },
  {
    id: 'fx-sy-outro',
    name: '片尾圆形收缩变暗',
    category: 'talk',
    durationFrames: 30,
    params: [
      R('size', '圆直径（短边比例）', 'transform', 0.3, 1, 0.01, 0.82),
      R('ring', '白圈粗细', 'look', 0, 12, 0.5, 2),
      C('ringColor', '白圈颜色', '#e8e8e8'),
      R('darkFrom', '从片段第几成开始变暗', 'anim', 0.1, 0.95, 0.01, 0.45),
      sec(R('inSec', '收缩时长', 'anim', 0.05, 1.5, 0.01, 0.2))
    ]
  },
  {
    id: 'fx-sy-avatar',
    name: '圆形头像（黑底 + 胶囊字 + 四周手写词）',
    category: 'talk',
    durationFrames: 150,
    params: [
      T('caption', '头像下的字（留空不显示）', '所以如果是卡在基础上'),
      S('capStyle', '字样式', 'look', 'pill', [
        ['pill', '白色胶囊'],
        ['plain', '白字'],
        ['hand', '白色手写']
      ]),
      T('words', '四周手写词（| 分隔，**词** 变黄，留空不显示）', ''),
      C('wordColor', '手写词颜色', '#ffffff'),
      { ...C('wordAccent', '手写词强调色', ACCENT), when: [{ key: 'words', has: '**' }] },
      R('size', '头像直径（画宽比例）', 'transform', 0.2, 0.8, 0.01, 0.5),
      R('cy', '头像中心·垂直', 'transform', 0.15, 0.7, 0.005, 0.3),
      R('faceFrac', '脸占圆的比例', 'transform', 0.25, 0.8, 0.01, 0.58),
      R('ring', '白圈粗细', 'look', 0, 12, 0.5, 2.5),
      C('ringColor', '白圈颜色', '#ffffff'),
      B('popHead', '抠像时头发冒出圆框', 'look', true),
      C('bgColor', '背景色', '#000000'),
      sec(R('stagger', '手写词依次出现间隔', 'anim', 0.1, 2, 0.05, 0.5)),
      sec(R('inSec', '入场时长', 'anim', 0.05, 1.5, 0.01, 0.3))
    ]
  },
  {
    id: 'fx-sy-multi',
    name: '多画面竖排（同一画面 2–4 个圆）',
    category: 'talk',
    durationFrames: 90,
    params: [
      R('count', '画面个数', 'look', 2, 4, 1, 3),
      S('shape', '形状', 'look', 'circle', [
        ['circle', '圆形'],
        ['rounded', '圆角方']
      ]),
      T('label', '竖排字（留空不显示）', '多画面'),
      C('labelColor', '竖排字颜色', '#ffffff'),
      R('labelSize', '竖排字大小（短边比例）', 'look', 0.03, 0.12, 0.002, 0.055),
      R('size', '每个画面大小（画宽比例）', 'transform', 0.15, 0.6, 0.01, 0.44),
      R('cx', '画面列·水平', 'transform', 0.2, 0.8, 0.005, 0.55),
      R('gap', '间距（短边比例）', 'transform', 0, 0.2, 0.005, 0.05),
      R('faceFrac', '脸占画面的比例', 'transform', 0.3, 0.85, 0.01, 0.6),
      C('bgColor', '背景色', '#000000'),
      sec(R('stagger', '依次出现间隔', 'anim', 0, 1, 0.01, 0.1)),
      sec(R('inSec', '入场时长', 'anim', 0.05, 1.5, 0.01, 0.3))
    ]
  },
  {
    id: 'fx-sy-duo',
    name: '双头像对话（上下两段字）',
    category: 'talk',
    durationFrames: 180,
    params: [
      T('t1', '上段字（**词** 变黄）', '优点可能是**教资力量**'),
      T('t2', '下段字（**词** 变黄）', '缺点就是**人太多了**'),
      T('h1', '上段小标题（留空不显示）', ''),
      T('h2', '下段小标题（留空不显示）', ''),
      sec(R('at', '下段出现时刻', 'anim', 0, 20, 0.05, 1.2)),
      B('dim', '下段出现后上段变暗', 'look', true),
      R('size', '头像宽度（画宽比例）', 'transform', 0.18, 0.5, 0.01, 0.3),
      R('round', '圆角', 'look', 0, 0.5, 0.01, 0.16),
      R('border', '白边粗细', 'look', 0, 12, 0.5, 3),
      R('faceFrac', '脸占头像的比例', 'transform', 0.3, 0.85, 0.01, 0.58),
      C('accent', '强调色', ACCENT),
      C('bgColor', '背景色', '#000000'),
      sec(R('inSec', '入场时长', 'anim', 0.05, 1.5, 0.01, 0.3))
    ]
  },
  {
    id: 'fx-sy-blurpanel',
    name: '背景虚化 + 半透明面板逐字',
    category: 'talk',
    durationFrames: 120,
    params: [
      T('head', '面板上方小字（留空不显示）', '全程不需要记任何笔记'),
      T('lines', '面板里的字（| 或换行分行，**词** 变黄）', '先跟上去听|我用**写**的方式'),
      R('blur', '虚化程度', 'look', 0, 60, 0.5, 22),
      R('dim', '背景亮度', 'look', 0.3, 1, 0.01, 0.86),
      R('panelAlpha', '面板不透明度', 'look', 0, 0.9, 0.01, 0.3),
      R('cy', '面板中心·垂直', 'transform', 0.15, 0.85, 0.005, 0.42),
      R('size', '字号（短边比例）', 'look', 0.03, 0.12, 0.002, 0.058),
      S('font', '字体', 'look', 'kai', [
        ['kai', '手写楷体'],
        ['sans', '黑体'],
        ['round', '圆体']
      ]),
      C('textColor', '字色', '#ffffff'),
      C('accent', '强调色', ACCENT),
      sec(R('charSec', '逐字间隔', 'anim', 0, 0.3, 0.005, 0.07)),
      sec(R('lineGap', '每行之间停顿', 'anim', 0, 3, 0.05, 0.35)),
      sec(R('inSec', '虚化入场时长', 'anim', 0.05, 1.5, 0.01, 0.25))
    ]
  },
  {
    id: 'fx-sy-search',
    name: '搜索框打字（背景虚化）',
    category: 'talk',
    durationFrames: 90,
    params: [
      T('query', '搜索词', '小白如何选剪辑呢？'),
      R('blur', '虚化程度', 'look', 0, 60, 0.5, 22),
      R('dim', '背景亮度', 'look', 0.3, 1, 0.01, 0.9),
      R('cy', '搜索框中心·垂直', 'transform', 0.1, 0.9, 0.005, 0.37),
      R('width', '搜索框宽度（画宽比例）', 'transform', 0.4, 0.95, 0.01, 0.8),
      C('barColor', '搜索框颜色', '#ffffff'),
      C('textColor', '字色', '#222222'),
      sec(R('charSec', '逐字间隔', 'anim', 0.02, 0.4, 0.005, 0.09)),
      B('flyOut', '结尾翻转飞走', 'anim', true),
      sec(R('inSec', '入场时长', 'anim', 0.05, 1.5, 0.01, 0.3))
    ]
  },
  {
    id: 'fx-sy-softedge',
    name: '白色柔边（四周 / 底部泛白）',
    category: 'talk',
    durationFrames: 150,
    params: [
      S('mode', '范围', 'look', 'frame', [
        ['frame', '四周一圈'],
        ['bottom', '只有底部']
      ]),
      C('edgeColor', '颜色', '#ffffff'),
      R('amount', '浓度', 'look', 0, 1, 0.01, 0.8),
      R('size', '宽度（短边比例）', 'look', 0.05, 0.6, 0.01, 0.22),
      sec(R('inSec', '淡入时长', 'anim', 0, 1.5, 0.01, 0.25))
    ]
  },
  {
    id: 'fx-sy-bgcycle',
    name: '换背景·纯色轮换（需抠像）',
    category: 'talk',
    durationFrames: 30,
    params: [
      T('colors', '背景色（| 分隔，按顺序轮换）', '#f8c8d4|#f7f5c4|#9fefe6|#c8c2fa'),
      sec(R('interval', '每个颜色停留', 'anim', 0.05, 5, 0.01, 0.2)),
      B('loop', '轮完从头再来', 'anim', true),
      R('size', '没抠像时：画面小窗宽度', 'transform', 0.4, 0.95, 0.01, 0.74)
    ]
  },
  {
    id: 'fx-sy-rays',
    name: '放射光芒背景（人物白描边 + 灵光）',
    category: 'talk',
    durationFrames: 60,
    params: [
      C('ray1', '亮光颜色', '#ffe600'),
      C('ray2', '暗光颜色', '#3a3000'),
      R('rays', '光束条数', 'look', 8, 40, 1, 22),
      R('spin', '旋转速度', 'anim', -1, 1, 0.01, 0.12),
      R('cy', '光心·垂直', 'transform', 0, 1, 0.005, 0.42),
      R('vignette', '四周压暗', 'look', 0, 1, 0.01, 0.75),
      R('outlineW', '人物白边粗细（抠像时，0 = 不描边）', 'look', 0, 24, 0.5, 7),
      B('idea', '头顶灵光短线', 'look', true),
      C('ideaColor', '灵光颜色', '#ffe600'),
      R('size', '没抠像时：画面小窗宽度', 'transform', 0.4, 0.95, 0.01, 0.7),
      sec(R('inSec', '入场时长', 'anim', 0.05, 1.5, 0.01, 0.25))
    ]
  },
  {
    id: 'fx-sy-paper',
    name: '纸纹底（牛皮纸 / 冰蓝 + 标题 + 要点）',
    category: 'talk',
    durationFrames: 150,
    params: [
      S('paper', '纸纹', 'look', 'kraft', [
        ['kraft', '牛皮纸'],
        ['ice', '冰蓝纹理'],
        ['cream', '米白纸']
      ]),
      T('title', '标题（留空不显示）', '学剪辑的渠道'),
      T('items', '要点（| 分隔，留空不显示）', '自学|抱班'),
      R('titleSize', '标题字号（短边比例）', 'look', 0.04, 0.14, 0.002, 0.075),
      C('titleColor', '标题字色', '#ffffff'),
      C('itemColor', '要点字色', '#fff4a0'),
      R('personY', '人像中心·垂直', 'transform', 0.3, 0.8, 0.005, 0.54),
      R('personSize', '人像大小', 'transform', 0.4, 1.2, 0.01, 0.72),
      sec(R('stagger', '要点依次出现间隔', 'anim', 0, 2, 0.05, 0.5)),
      sec(R('inSec', '入场时长', 'anim', 0.05, 1.5, 0.01, 0.3))
    ]
  },
  {
    id: 'fx-sy-glowcut',
    name: '抠像发光描边（黑底）',
    category: 'talk',
    durationFrames: 120,
    params: [
      S('style', '描边样式', 'look', 'glow', [
        ['glow', '发光'],
        ['solid', '实线边'],
        ['both', '实线边 + 外发光']
      ]),
      C('lineColor', '描边颜色', '#fff27a'),
      R('width', '描边粗细', 'look', 1, 40, 0.5, 10),
      R('glow', '发光强度', 'look', 0, 1, 0.01, 0.8),
      B('pulse', '呼吸闪动', 'anim', false),
      S('bg', '背景', 'look', 'black', [
        ['black', '黑底'],
        ['color', '纯色'],
        ['keep', '透出下层'],
        ['blur', '原画面虚化压暗（没抠像时）']
      ]),
      C('bgColor', '纯色背景', '#101010'),
      sec(R('inSec', '入场时长', 'anim', 0.05, 1.5, 0.01, 0.25))
    ]
  },
  {
    id: 'fx-sy-behind',
    name: '头后大字（字在人后，奶黄字）',
    category: 'talk',
    durationFrames: 90,
    params: [
      T('text', '大字（**词** 换色）', '优化'),
      R('size', '字号（短边比例）', 'look', 0.06, 0.4, 0.002, 0.2),
      R('cy', '字中心·垂直', 'transform', 0.02, 0.6, 0.005, 0.13),
      C('fill', '字色', CREAM),
      { ...C('accent', '强调色', '#ff8f8f'), when: [{ key: 'text', has: '**' }] },
      S('enter', '入场', 'anim', 'ghost', [
        ['ghost', '残影抖入'],
        ['drop', '从上落下'],
        ['fade', '淡入'],
        ['pop', '弹出']
      ]),
      sec(R('inSec', '入场时长', 'anim', 0.05, 1.5, 0.01, 0.3))
    ]
  }
]

export const SY_IDS: ReadonlySet<string> = new Set(SY_EFFECT_ASSETS.map((item) => item.id))

// ── 小工具 ────────────────────────────────────────────────────────────

const easeInOut = (t: number): number => {
  const x = clamp01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
}
const easeIn = (t: number): number => clamp01(t) ** 3

/** 入场 0..1（inSec 内） */
function enterK(t: number, v: MotionValues, def: number): number {
  return clamp01(t / Math.max(0.03, numParam(v, 'inSec', def)))
}

/** 结尾 0..1（最后 outSec 秒从 0 走到 1；outSec = 0 恒为 0） */
function exitK(t: number, item: FxItem, outSec: number): number {
  const d = item.duration ?? 0
  if (outSec <= 0 || d <= 0) return 0
  return clamp01((t - (d - outSec)) / outSec)
}

const pool = new Map<string, HTMLCanvasElement>()

/** 模块内复用的小画布（虚化降采样、剪影、发光用）；拿到的已清空、状态已复位 */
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

/** 整屏虚化：先缩到 1/4 再模糊、放大回来（全尺寸直接 blur 太慢）；四周多画一圈免得边缘发虚透底 */
function blurInto(ctx: Ctx, src: CanvasImageSource, W: number, H: number, blurPx: number, dim = 1, alpha = 1): void {
  if (alpha <= 0.002) return
  const f = 4
  const sw = Math.max(1, Math.round(W / f))
  const sh = Math.max(1, Math.round(H / f))
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = alpha
  const s = scratch('sy-blur', sw, sh)
  if (!s || blurPx <= 0.2) {
    if (blurPx > 0.2) ctx.filter = `blur(${blurPx.toFixed(1)}px)`
    ctx.drawImage(src, 0, 0, W, H)
    ctx.filter = 'none'
  } else {
    const r = blurPx / f
    const m = r * 2.2
    s.g.filter = `blur(${r.toFixed(2)}px)`
    s.g.drawImage(src, -m, -m, sw + m * 2, sh + m * 2)
    s.g.filter = 'none'
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(s.c, 0, 0, W, H)
  }
  if (dim < 1) {
    ctx.fillStyle = `rgba(0,0,0,${(1 - clamp01(dim)).toFixed(3)})`
    ctx.fillRect(0, 0, W, H)
  }
  ctx.restore()
}

/** 背景：黑 / 白 / 同画面虚化 / 纯色 */
function fillBg(ctx: Ctx, snap: HTMLCanvasElement, W: number, H: number, kind: string, color: string, S0: number): void {
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  if (kind === 'blur') {
    ctx.fillStyle = '#000000'
    ctx.fillRect(0, 0, W, H)
    blurInto(ctx, snap, W, H, S0 * 0.035, 0.72)
  } else {
    ctx.fillStyle = kind === 'white' ? '#ffffff' : kind === 'color' ? color : '#000000'
    ctx.fillRect(0, 0, W, H)
  }
  ctx.restore()
}

/** 清空本层（work 阶段的画布是透明的，下面是下层轨道） */
function clearWork(ctx: Ctx, W: number, H: number): void {
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  ctx.restore()
}

type Xf = { s: number; dx: number; dy: number }

/**
 * 按人脸取景的变换：快照缩放 s 后画在 (dx,dy)，铺满 (x,y,w,h) 不露底；脸水平居中、脸心落在 faceY 高度、
 * 脸高约占窗口高 faceFrac（放不大 / 放太大都夹住）。
 */
function framing(snap: HTMLCanvasElement, face: Box, x: number, y: number, w: number, h: number, faceFrac: number, faceY = 0.45): Xf {
  const base = Math.max(w / Math.max(1, snap.width), h / Math.max(1, snap.height))
  const want = (h * faceFrac) / Math.max(1, face.h)
  const s = clamp(want, base, base * 3.6)
  const dw = snap.width * s
  const dh = snap.height * s
  const fx = face.x + face.w / 2
  const fy = face.y + face.h / 2
  return { s, dx: clamp(x + w / 2 - fx * s, x + w - dw, x), dy: clamp(y + h * faceY - fy * s, y + h - dh, y) }
}

function drawXf(ctx: Ctx, snap: HTMLCanvasElement, xf: Xf): void {
  ctx.drawImage(snap, xf.dx, xf.dy, snap.width * xf.s, snap.height * xf.s)
}

const lerpXf = (a: Xf, b: Xf, k: number): Xf => ({ s: lerp(a.s, b.s, k), dx: lerp(a.dx, b.dx, k), dy: lerp(a.dy, b.dy, k) })

/** 带投影的逐字（drawRun 本身不画投影：在外面先挂上投影参数，drawRun 每个字 save 时会带着） */
function shadowRun(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  size: number,
  align: 'left' | 'center' | 'right',
  o: { fill: string; accent?: string; family?: string; weight?: number; stroke?: string; strokeW?: number; reveal?: number; pop?: (i: number, n: number) => number; shadow?: string; spacing?: number }
): number {
  ctx.save()
  if (o.shadow) {
    ctx.shadowColor = o.shadow
    ctx.shadowBlur = size * 0.1
    ctx.shadowOffsetX = size * 0.045
    ctx.shadowOffsetY = size * 0.055
  }
  const w = drawRun(ctx, markup(text), x, y, size, align, { ...o, family: o.family ?? 'sans', weight: o.weight ?? 900 })
  ctx.restore()
  return w
}

/** 白边圆角小窗（没抠像时的退路）：按脸取景、白边 + 投影。返回窗里那张脸在画布上的位置 */
function fallbackWindow(ctx: Ctx, snap: HTMLCanvasElement, face: Box, W: number, H: number, S0: number, size: number, cy: number, k: number): Box {
  const w = Math.min(W * size, H * 0.62 / 1.25)
  const h = Math.min(H * 0.62, w * 1.25)
  const x = W / 2 - w / 2
  const y = clamp(cy - h / 2, H * 0.04, H * 0.96 - h)
  const r = w * 0.06
  const xf = framing(snap, face, x, y, w, h, 0.3, 0.42)
  ctx.save()
  ctx.globalAlpha = clamp01(k)
  ctx.shadowColor = 'rgba(0,0,0,0.35)'
  ctx.shadowBlur = S0 * 0.03
  ctx.shadowOffsetY = S0 * 0.01
  ctx.fillStyle = '#ffffff'
  ctx.fill(rrPath(x - S0 * 0.008, y - S0 * 0.008, w + S0 * 0.016, h + S0 * 0.016, r + S0 * 0.008))
  ctx.shadowColor = 'rgba(0,0,0,0)'
  ctx.clip(rrPath(x, y, w, h, r))
  drawXf(ctx, snap, xf)
  ctx.restore()
  return { x: xf.dx + face.x * xf.s, y: xf.dy + face.y * xf.s, w: face.w * xf.s, h: face.h * xf.s }
}

function warnNoMatte(id: string): void {
  previewLog.warnOnce(`sy-no-matte:${id}`, 'effects', `「${id}」要先抠像才能把背景换到人后面，现在先用画面小窗代替`, {
    怎么用: '口播片段先加「AI 抠像」（fx-auto-matte，默认自定义抠像），或用抠像三明治（复制一层再抠）'
  })
}

/** 抠像人物的剪影（同尺寸，所有不透明像素涂成 color）；half = 半分辨率（描边 / 发光用，快 4 倍） */
function silhouette(slot: string, snap: HTMLCanvasElement, color: string, scale: number): HTMLCanvasElement | null {
  const w = Math.max(1, Math.round(snap.width * scale))
  const h = Math.max(1, Math.round(snap.height * scale))
  const s = scratch(slot, w, h)
  if (!s) return null
  s.g.drawImage(snap, 0, 0, w, h)
  s.g.globalCompositeOperation = 'source-in'
  s.g.fillStyle = color
  s.g.fillRect(0, 0, w, h)
  s.g.globalCompositeOperation = 'source-over'
  return s.c
}

/** 实线描边：剪影往 12 个方向各挪 width 叠出一圈（1/3 分辨率算，放大画回；描边本来就要圆润，糊一点正好） */
function solidOutline(ctx: Ctx, snap: HTMLCanvasElement, color: string, width: number, alpha = 1): void {
  if (width <= 0.5 || alpha <= 0.01) return
  const f = 1 / 3
  const sil = silhouette('sy-sil', snap, color, f)
  if (!sil) return
  const ring = scratch('sy-ring', sil.width, sil.height)
  if (!ring) return
  const r = width * f
  const n = r > 4 ? 16 : 12
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2
    ring.g.drawImage(sil, Math.cos(a) * r, Math.sin(a) * r)
  }
  ring.g.drawImage(sil, 0, 0)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = clamp01(alpha)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(ring.c, 0, 0, snap.width, snap.height)
  ctx.restore()
}

/**
 * 外发光：剪影缩到 1/4，在小画布上叠两层模糊（宽一层 + 紧一层），最后只放大画回一次（lighter 叠加）。
 * 全尺寸合成只有一次：软件渲染下这是大头。
 */
function glowOutline(ctx: Ctx, snap: HTMLCanvasElement, color: string, width: number, strength: number): void {
  if (strength <= 0.01 || width <= 0.5) return
  const sil = silhouette('sy-sil4', snap, color, 0.25)
  if (!sil) return
  const g = scratch('sy-glow', sil.width, sil.height)
  if (!g) return
  g.g.globalCompositeOperation = 'lighter'
  for (const [blur, a] of [
    [width * 0.9, 0.9],
    [width * 0.35, 1]
  ] as Array<[number, number]>) {
    g.g.globalAlpha = clamp01(strength * a)
    g.g.filter = `blur(${Math.max(0.5, blur / 4).toFixed(2)}px)`
    g.g.drawImage(sil, 0, 0)
  }
  g.g.filter = 'none'
  g.g.globalAlpha = 1
  g.g.globalCompositeOperation = 'source-over'
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'lighter'
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(g.c, 0, 0, snap.width, snap.height)
  ctx.restore()
}

/** 白边小手绘：头顶一圈「灵光」短线（参考成片「天才」那一帧） */
function ideaDashes(ctx: Ctx, cx: number, top: number, r: number, color: string, t: number, S0: number): void {
  const n = 7
  const pulse = 0.85 + 0.15 * Math.sin(t * 9)
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineCap = 'round'
  ctx.lineWidth = S0 * 0.012
  for (let i = 0; i < n; i += 1) {
    const a = Math.PI * (1.15 + (0.7 * i) / (n - 1))
    const r0 = r * (1.05 + 0.06 * hash(i * 2.3))
    const len = r * (0.22 + 0.14 * hash(i * 4.1)) * pulse
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(a) * r0, top + r + Math.sin(a) * r0)
    ctx.lineTo(cx + Math.cos(a) * (r0 + len), top + r + Math.sin(a) * (r0 + len))
    ctx.stroke()
  }
  ctx.restore()
}

// ── fx-sy-speedzoom 集中线推近 ─────────────────────────────────────────

function focusLines(ctx: Ctx, W: number, H: number, cx: number, cy: number, rx: number, ry: number, n: number, mode: string, alpha: number, seed: number): void {
  const far = Math.hypot(W, H)
  ctx.save()
  ctx.globalAlpha = clamp01(alpha)
  for (let pass = 0; pass < 2; pass += 1) {
    if (mode === 'dark' && pass === 1) continue
    if (mode === 'light' && pass === 0) continue
    ctx.fillStyle = pass === 0 ? 'rgba(12,12,14,0.92)' : 'rgba(255,255,255,0.92)'
    ctx.beginPath()
    for (let i = 0; i < n; i += 1) {
      if (mode === 'mix' && i % 2 !== pass) continue
      const h1 = hash(i * 1.37 + seed * 7.1)
      const h2 = hash(i * 3.11 + seed * 2.3)
      const h3 = hash(i * 5.71 + seed * 4.9)
      const a = ((i + h1 * 0.9) / n) * Math.PI * 2
      const inner = 1 + h2 * 0.55
      const half = (0.0035 + h3 * 0.011) * Math.PI * 2
      const ix = cx + Math.cos(a) * rx * inner
      const iy = cy + Math.sin(a) * ry * inner
      ctx.moveTo(ix, iy)
      ctx.lineTo(cx + Math.cos(a - half) * far, cy + Math.sin(a - half) * far)
      ctx.lineTo(cx + Math.cos(a + half) * far, cy + Math.sin(a + half) * far)
      ctx.closePath()
    }
    ctx.fill()
  }
  ctx.restore()
}

function sySpeedZoom(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: SyTools): void {
  const { W, H, S: S0 } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('sy-speedzoom', work)
  if (!snap) return
  const face = faceRect(item, box, snap)
  const fx = clamp(face.x + face.w / 2, W * 0.2, W * 0.8)
  const fy = clamp(face.y + face.h * 0.55, H * 0.2, H * 0.8)
  const u = enterK(t, v, 0.28)
  const zoom = numParam(v, 'zoom', 1.2)
  const amp = numParam(v, 'shake', 0.5) * S0 * 0.022
  const decay = (1 - u) ** 2 * 0.75 + 0.25
  const sx = (Math.sin(t * 67.3) + Math.sin(t * 41.7) * 0.6) * amp * decay
  const sy = (Math.cos(t * 59.1) + Math.cos(t * 37.9) * 0.6) * amp * decay
  // 推近倍数至少要盖住晃动，四边不露底
  const edge = Math.max(1, Math.min(fx, W - fx, fy, H - fy))
  const z = Math.max(lerp(1, zoom, easeOutBack(u)), 1 + (Math.abs(sx) + Math.abs(sy)) / edge)
  clearWork(ctx, W, H)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.translate(fx + sx, fy + sy)
  ctx.scale(z, z)
  ctx.translate(-fx, -fy)
  ctx.drawImage(snap, 0, 0)
  ctx.restore()
  const clear = numParam(v, 'clear', 0.6)
  const n = Math.round(150 * numParam(v, 'density', 1))
  const seed = boolParam(v, 'flicker', true) ? Math.floor(t * 12) : 0
  const lineIn = clamp01(u * 1.6)
  focusLines(ctx, W, H, fx, fy, W * 0.62 * clear, H * 0.5 * clear, n, strParam(v, 'lineColor', 'mix'), numParam(v, 'lineAlpha', 0.85) * lineIn, seed)
}

// ── fx-sy-window 缩成小窗 ─────────────────────────────────────────────

function syWindow(work: HTMLCanvasElement, ctx: Ctx, _box: Box, item: FxItem, v: MotionValues, tools: SyTools): void {
  const { W, H, S: S0, k } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('sy-window', work)
  if (!snap) return
  const kin = easeOutCubic(enterK(t, v, 0.3))
  const kk = kin * (1 - easeInOut(exitK(t, item, numParam(v, 'outSec', 0))))
  const tw = W * numParam(v, 'size', 0.62)
  const th = (tw * H) / W
  const tcy = clamp(numParam(v, 'cy', 0.46) * H, th / 2 + H * 0.02, H - th / 2 - H * 0.02)
  const w = lerp(W, tw, kk)
  const h = lerp(H, th, kk)
  const x = W / 2 - w / 2
  const y = lerp(H / 2, tcy, kk) - h / 2
  const r = numParam(v, 'round', 0.03) * w * kk
  const border = numParam(v, 'border', 0) * k * kk
  fillBg(ctx, snap, W, H, strParam(v, 'bg', 'black'), strParam(v, 'bgColor', '#111111'), S0)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  if (boolParam(v, 'shadow', false) && kk > 0.01) {
    ctx.save()
    ctx.shadowColor = `rgba(0,0,0,${(0.38 * kk).toFixed(3)})`
    ctx.shadowBlur = S0 * 0.04
    ctx.shadowOffsetY = S0 * 0.014
    ctx.fillStyle = border > 0.5 ? strParam(v, 'borderColor', '#ffffff') : '#000000'
    ctx.fill(rrPath(x - border, y - border, w + border * 2, h + border * 2, r + border))
    ctx.restore()
  } else if (border > 0.5) {
    ctx.fillStyle = strParam(v, 'borderColor', '#ffffff')
    ctx.fill(rrPath(x - border, y - border, w + border * 2, h + border * 2, r + border))
  }
  ctx.clip(rrPath(x, y, w, h, r))
  ctx.drawImage(snap, x, y, w, h)
  ctx.restore()
}

// ── fx-sy-card 圆角卡片小窗 ───────────────────────────────────────────

function syCard(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: SyTools): void {
  const { W, H, S: S0, k } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('sy-card', work)
  if (!snap) return
  const face = faceRect(item, box, snap)
  const kk = easeOutCubic(enterK(t, v, 0.32))
  let tw = W * numParam(v, 'size', 0.64)
  let th = tw * numParam(v, 'aspect', 1.38)
  const roomH = H * 0.8
  if (th > roomH) {
    tw *= roomH / th
    th = roomH
  }
  const tag = strParam(v, 'tag', '').trim()
  const caption = strParam(v, 'caption', '').trim()
  const tagSize = S0 * 0.042
  const capSize = S0 * 0.032
  const above = tag ? tagSize * 1.8 : 0
  const below = caption ? capSize * 3.2 : 0
  const tcy = clamp(numParam(v, 'cy', 0.4) * H, above + th / 2 + H * 0.03, H - below - th / 2 - H * 0.03)
  const tx = W / 2 - tw / 2
  const ty = tcy - th / 2
  const w = lerp(W, tw, kk)
  const h = lerp(H, th, kk)
  const x = lerp(0, tx, kk)
  const y = lerp(0, ty, kk)
  const r = numParam(v, 'round', 0.07) * tw * kk
  const border = numParam(v, 'border', 3) * k * kk
  const target = framing(snap, face, tx, ty, tw, th, numParam(v, 'faceFrac', 0.24), 0.4)
  const xf = lerpXf({ s: 1, dx: 0, dy: 0 }, target, kk)
  fillBg(ctx, snap, W, H, strParam(v, 'bg', 'black'), strParam(v, 'bgColor', '#111111'), S0)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  if (border > 0.5) {
    ctx.fillStyle = strParam(v, 'borderColor', '#f2f2f2')
    ctx.fill(rrPath(x - border, y - border, w + border * 2, h + border * 2, r + border))
  }
  ctx.save()
  ctx.clip(rrPath(x, y, w, h, r))
  drawXf(ctx, snap, xf)
  ctx.restore()
  // 标签、胶囊字在卡片落位后出来
  const show = clamp01((t - numParam(v, 'inSec', 0.32) * 0.8) / 0.2)
  if (tag && show > 0) {
    ctx.globalAlpha = show
    drawRun(ctx, markup(tag), tx + tw * 0.04, ty - tagSize * 0.95, fitSize(ctx, markup(tag), tagSize, tw), 'left', {
      fill: strParam(v, 'tagColor', '#ffffff'),
      accent: strParam(v, 'tagAccent', '#ff9ab2'),
      weight: 800
    })
  }
  if (caption && show > 0) {
    ctx.globalAlpha = show
    capsule(ctx, caption, W / 2, ty + th + capSize * 1.9, capSize, strParam(v, 'capBg', '#ffffff'), strParam(v, 'capColor', '#2b2b2b'), {
      maxW: W * 0.82,
      padX: 2.2,
      weight: 700
    })
  }
  ctx.restore()
}

// ── fx-sy-shape 圆形 / 方形收缩停留 ───────────────────────────────────

function shapePath(shape: string, cx: number, cy: number, r: number): Path2D {
  if (shape === 'circle') return circlePath(cx, cy, r)
  return rrPath(cx - r, cy - r, r * 2, r * 2, shape === 'rounded' ? r * 0.22 : 0)
}

function syShape(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: SyTools): void {
  const { W, H, S: S0, k } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('sy-shape', work)
  if (!snap) return
  const shape = strParam(v, 'shape', 'circle')
  const face = faceRect(item, box, snap)
  const r1 = (numParam(v, 'size', 0.58) * S0) / 2
  const follow = boolParam(v, 'follow', true)
  const cx = follow ? clamp(face.x + face.w / 2, r1, W - r1) : W / 2
  const cy = follow ? clamp(face.y + face.h * 0.52, r1, H - r1) : H / 2
  // 盖住整幅画面要多大：到最远角的距离（方形按切比雪夫距离）
  const far = shape === 'circle' ? Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) : Math.max(cx, W - cx, cy, H - cy)
  const kin = easeOutCubic(enterK(t, v, 0.2))
  const kout = easeIn(exitK(t, item, numParam(v, 'outSec', 0.15)))
  const r = lerp(lerp(far * 1.02, r1, kin), far * 1.02, kout)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = strParam(v, 'bgColor', '#000000')
  ctx.fillRect(0, 0, W, H)
  const path = shapePath(shape, cx, cy, r)
  ctx.save()
  ctx.clip(path)
  ctx.drawImage(snap, 0, 0)
  ctx.restore()
  const ring = numParam(v, 'ring', 0) * k
  if (ring > 0.5) {
    ctx.strokeStyle = strParam(v, 'ringColor', '#ffffff')
    ctx.lineWidth = ring
    ctx.stroke(path)
  }
  ctx.restore()
}

// ── fx-sy-outro 片尾圆形收缩变暗 ──────────────────────────────────────

function syOutro(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: SyTools): void {
  const { W, H, k } = frameOf(work)
  const t = timeOf(item)
  const d = Math.max(0.2, item.duration ?? 1)
  const snap = tools.snapshot('sy-outro', work)
  if (!snap) return
  const face = faceRect(item, box, snap)
  const r1 = (numParam(v, 'size', 0.82) * Math.min(W, H)) / 2
  const cx = clamp(face.x + face.w / 2, r1, W - r1)
  const cy = clamp(face.y + face.h * 0.55, r1, H - r1)
  const far = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy))
  const kin = easeOutCubic(enterK(t, v, 0.2))
  const r = lerp(far * 1.02, r1, kin)
  const dark = easeIn(clamp01((t - d * numParam(v, 'darkFrom', 0.45)) / Math.max(0.05, d * 0.97 - d * numParam(v, 'darkFrom', 0.45))))
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = '#000000'
  ctx.fillRect(0, 0, W, H)
  const path = circlePath(cx, cy, r)
  ctx.save()
  ctx.clip(path)
  ctx.drawImage(snap, 0, 0)
  if (dark > 0) {
    ctx.fillStyle = `rgba(0,0,0,${dark.toFixed(3)})`
    ctx.fillRect(0, 0, W, H)
  }
  ctx.restore()
  const ring = numParam(v, 'ring', 2) * k
  if (ring > 0.3 && dark < 0.98) {
    ctx.globalAlpha = 1 - dark
    ctx.strokeStyle = strParam(v, 'ringColor', '#e8e8e8')
    ctx.lineWidth = ring
    ctx.stroke(path)
  }
  ctx.restore()
}

// ── fx-sy-avatar 圆形头像 ─────────────────────────────────────────────

/** 头像四周手写词的落点（相对圆心，按直径 d） */
const WORD_SPOTS: Array<[number, number, number]> = [
  [0.62, -0.42, -0.08],
  [-0.66, 0.06, 0.06],
  [0.5, 0.6, -0.05],
  [-0.5, -0.5, 0.07]
]

function syAvatar(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: SyTools): void {
  const { W, H, S: S0, k } = frameOf(work)
  const t = timeOf(item)
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot('sy-avatar', work)
  if (!snap) return
  const face = faceRect(item, box, snap)
  const inSec = Math.max(0.03, numParam(v, 'inSec', 0.3))
  const u = clamp01(t / inSec)
  const d = Math.min(numParam(v, 'size', 0.44) * W, S0 * 0.9, H * 0.6)
  const cx = W / 2
  const cy = clamp(numParam(v, 'cy', 0.3) * H, d / 2 + H * 0.04, H * 0.8 - d / 2)
  const sc = lerp(0.55, 1, easeOutBack(u))
  const rad = (d / 2) * sc
  const xf = framing(snap, face, cx - rad, cy - rad, rad * 2, rad * 2, numParam(v, 'faceFrac', 0.5), 0.5)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = strParam(v, 'bgColor', '#000000')
  ctx.fillRect(0, 0, W, H)
  ctx.globalAlpha = clamp01(u * 2)
  ctx.save()
  ctx.clip(circlePath(cx, cy, rad))
  if (matted) {
    ctx.fillStyle = '#2a2d36'
    ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2)
  }
  drawXf(ctx, snap, xf)
  ctx.restore()
  const ring = numParam(v, 'ring', 2.5) * k
  if (ring > 0.3) {
    ctx.strokeStyle = strParam(v, 'ringColor', '#ffffff')
    ctx.lineWidth = ring
    ctx.stroke(circlePath(cx, cy, rad))
  }
  // 抠像时头发冒出圆框：圆心以上、圆宽以内的人像再画一遍（圆外那一截就是出框的头发）
  if (matted && boolParam(v, 'popHead', true)) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(cx - rad * 0.96, 0, rad * 1.92, cy)
    ctx.clip()
    drawXf(ctx, snap, xf)
    ctx.restore()
  }
  ctx.globalAlpha = 1
  const show = clamp01((t - inSec * 0.8) / 0.2)
  const caption = strParam(v, 'caption', '').trim()
  if (caption && show > 0) {
    ctx.globalAlpha = show
    const size = S0 * 0.03
    const y = cy + d / 2 + size * 2.4
    const style = strParam(v, 'capStyle', 'pill')
    if (style === 'pill') {
      // 参考成片的胶囊条很长（约 3/4 画宽），字是深色小手写
      const chars = plain(caption)
      const fs = fitSize(ctx, chars, size, W * 0.82, { family: 'kai', weight: 700 })
      const pw = clamp(runWidth(ctx, chars, fs, { family: 'kai', weight: 700 }) + fs * 3, Math.min(W * 0.74, S0 * 0.74), W * 0.9)
      const ph = fs * 1.55
      ctx.fillStyle = '#ffffff'
      ctx.fill(rrPath(cx - pw / 2, y - ph / 2, pw, ph, ph / 2))
      drawRun(ctx, chars, cx, y, fs, 'center', { fill: '#2b2b2b', family: 'kai', weight: 700 })
    } else label(ctx, caption, cx, y, size * 1.12, '#ffffff', { maxW: W * 0.86, family: style === 'hand' ? 'kai' : 'sans', weight: style === 'hand' ? 700 : 800, stroke: '#111111', strokeW: size * 0.06 })
  }
  const words = listOf(strParam(v, 'words', '')).slice(0, WORD_SPOTS.length)
  const stagger = Math.max(0.05, numParam(v, 'stagger', 0.5))
  words.forEach((word, i) => {
    const age = t - inSec - 0.15 - i * stagger
    if (age <= 0) return
    const pop = easeOutBack(clamp01(age / 0.25))
    const [ox, oy, rot] = WORD_SPOTS[i]
    const size = S0 * 0.034
    const chars = markup(word)
    const wpx = runWidth(ctx, chars, size, { family: 'kai', weight: 700 })
    const x = clamp(cx + ox * d, wpx / 2 + S0 * 0.02, W - wpx / 2 - S0 * 0.02)
    const y = cy + oy * d
    ctx.save()
    ctx.globalAlpha = clamp01(age / 0.12)
    ctx.translate(x, y)
    ctx.rotate(rot)
    ctx.scale(pop, pop)
    drawRun(ctx, chars, 0, 0, size, 'center', {
      fill: strParam(v, 'wordColor', '#ffffff'),
      accent: strParam(v, 'wordAccent', ACCENT),
      family: 'kai',
      weight: 700,
      stroke: '#111111',
      strokeW: size * 0.05
    })
    ctx.restore()
  })
  ctx.restore()
}

// ── fx-sy-multi 多画面竖排 ────────────────────────────────────────────

function syMulti(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: SyTools): void {
  const { W, H, S: S0 } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('sy-multi', work)
  if (!snap) return
  const face = faceRect(item, box, snap)
  const n = Math.round(clamp(numParam(v, 'count', 3), 2, 4))
  let d = numParam(v, 'size', 0.32) * W
  let gap = numParam(v, 'gap', 0.07) * S0
  const total = n * d + (n - 1) * gap
  if (total > H * 0.86) {
    const f = (H * 0.86) / total
    d *= f
    gap *= f
  }
  const cx = clamp(numParam(v, 'cx', 0.53) * W, d / 2 + S0 * 0.02, W - d / 2 - S0 * 0.02)
  const y0 = H / 2 - (n * d + (n - 1) * gap) / 2 + d / 2
  const inSec = Math.max(0.03, numParam(v, 'inSec', 0.3))
  const stagger = numParam(v, 'stagger', 0.1)
  const circle = strParam(v, 'shape', 'circle') === 'circle'
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = strParam(v, 'bgColor', '#000000')
  ctx.fillRect(0, 0, W, H)
  for (let i = 0; i < n; i += 1) {
    const u = clamp01((t - i * stagger) / inSec)
    if (u <= 0) continue
    const s = easeOutBack(u)
    const cy = y0 + i * (d + gap)
    const half = (d / 2) * s
    const path = circle ? circlePath(cx, cy, half) : rrPath(cx - half, cy - half, half * 2, half * 2, half * 0.3)
    ctx.save()
    ctx.globalAlpha = clamp01(u * 2)
    ctx.clip(path)
    drawXf(ctx, snap, framing(snap, face, cx - half, cy - half, half * 2, half * 2, numParam(v, 'faceFrac', 0.6), 0.5))
    ctx.restore()
  }
  const text = strParam(v, 'label', '').trim()
  if (text) {
    const size = numParam(v, 'labelSize', 0.055) * S0
    const chars = Array.from(text)
    const x = cx - d / 2 - size * 1.1
    const yTop = H / 2 - ((chars.length - 1) * size * 1.12) / 2
    const show = clamp01((t - inSec * 0.6) / 0.25)
    ctx.globalAlpha = show
    chars.forEach((ch, i) => {
      label(ctx, ch, Math.max(size * 0.7, x), yTop + i * size * 1.12, size, strParam(v, 'labelColor', '#ffffff'), { weight: 900 })
    })
  }
  ctx.restore()
}

// ── fx-sy-duo 双头像对话 ──────────────────────────────────────────────

function syDuo(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: SyTools): void {
  const { W, H, S: S0, k } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('sy-duo', work)
  if (!snap) return
  const face = faceRect(item, box, snap)
  const side = Math.min(numParam(v, 'size', 0.3) * W, H * 0.26)
  const round = numParam(v, 'round', 0.16) * side
  const border = numParam(v, 'border', 3) * k
  const inSec = Math.max(0.03, numParam(v, 'inSec', 0.3))
  const at = Math.max(0, numParam(v, 'at', 1.2))
  const accent = strParam(v, 'accent', ACCENT)
  const size = S0 * 0.034
  const slots = [
    { cy: H * 0.25, text: strParam(v, 't1', ''), head: strParam(v, 'h1', '').trim(), t0: 0 },
    { cy: H * 0.25 + side + size * 4.6, text: strParam(v, 't2', ''), head: strParam(v, 'h2', '').trim(), t0: at }
  ]
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = strParam(v, 'bgColor', '#000000')
  ctx.fillRect(0, 0, W, H)
  slots.forEach((slot, i) => {
    const u = clamp01((t - slot.t0) / inSec)
    if (u <= 0) return
    const s = lerp(0.7, 1, easeOutBack(u))
    const dimmed = i === 0 && boolParam(v, 'dim', true) && t > at + 0.1 ? lerp(1, 0.42, clamp01((t - at - 0.1) / 0.25)) : 1
    const half = (side / 2) * s
    const cx = W / 2
    const cy = slot.cy
    ctx.save()
    ctx.globalAlpha = clamp01(u * 2) * dimmed
    if (border > 0.3) {
      ctx.fillStyle = '#ffffff'
      ctx.fill(rrPath(cx - half - border, cy - half - border, half * 2 + border * 2, half * 2 + border * 2, round * s + border))
    }
    ctx.save()
    ctx.clip(rrPath(cx - half, cy - half, half * 2, half * 2, round * s))
    drawXf(ctx, snap, framing(snap, face, cx - half, cy - half, half * 2, half * 2, numParam(v, 'faceFrac', 0.58), 0.48))
    ctx.restore()
    if (slot.head) label(ctx, slot.head, cx, cy - side / 2 - size * 1.2, size * 1.05, '#ffffff', { maxW: W * 0.8, weight: 900 })
    if (slot.text.trim()) {
      const chars = markup(slot.text.trim())
      drawRun(ctx, chars, cx, cy + side / 2 + size * 1.6, fitSize(ctx, chars, size, W * 0.86), 'center', {
        fill: '#ffffff',
        accent,
        weight: 800,
        reveal: clamp01((t - slot.t0 - inSec * 0.5) / 0.3)
      })
    }
    ctx.restore()
  })
  ctx.restore()
}

// ── fx-sy-blurpanel 背景虚化 + 半透明面板逐字 ─────────────────────────

function syBlurPanel(work: HTMLCanvasElement, ctx: Ctx, _box: Box, item: FxItem, v: MotionValues, tools: SyTools): void {
  const { W, H, S: S0, k } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('sy-blurpanel', work)
  if (!snap) return
  const kin = easeOutCubic(enterK(t, v, 0.25))
  blurInto(ctx, snap, W, H, numParam(v, 'blur', 22) * k, numParam(v, 'dim', 0.86), kin)
  const family = strParam(v, 'font', 'kai')
  const size0 = numParam(v, 'size', 0.058) * S0
  const lines = listOf(strParam(v, 'lines', '').replace(/\n/g, '|')).slice(0, 6)
  const head = strParam(v, 'head', '').trim()
  const charSec = Math.max(0, numParam(v, 'charSec', 0.07))
  const lineGap = Math.max(0, numParam(v, 'lineGap', 0.35))
  const o = { family, weight: family === 'kai' ? 700 : 800 }
  const maxW = W * 0.74
  const rows = lines.map(markup)
  const size = rows.reduce((s, row) => Math.min(s, fitSize(ctx, row, size0, maxW, o)), size0)
  const lh = size * 1.45
  const widest = rows.reduce((m, row) => Math.max(m, runWidth(ctx, row, size, o)), 0)
  const pw = Math.min(W * 0.86, Math.max(W * 0.5, widest + size * 2.2))
  const ph = Math.max(size * 2.2, rows.length * lh + size * 1.1)
  const cy = clamp(numParam(v, 'cy', 0.42) * H, ph / 2 + H * 0.1, H - ph / 2 - H * 0.08)
  const px = W / 2 - pw / 2
  const py = cy - ph / 2
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  // 面板
  ctx.globalAlpha = kin
  ctx.fillStyle = `rgba(255,255,255,${clamp01(numParam(v, 'panelAlpha', 0.3)).toFixed(3)})`
  ctx.fill(rrPath(px, py, pw, ph, size * 0.45))
  ctx.globalAlpha = 1
  // 逐字：先打上方小字，再一行行打面板里的字
  let clock = numParam(v, 'inSec', 0.25) * 0.6
  const fill = strParam(v, 'textColor', '#ffffff')
  const accent = strParam(v, 'accent', ACCENT)
  if (head) {
    const chars = plain(head)
    const hs = fitSize(ctx, chars, size * 0.62, W * 0.86, o)
    const n = chars.length
    const shown = charSec > 0 ? (t - clock) / charSec : n
    drawRun(ctx, chars, W / 2, py - hs * 1.3, hs, 'center', { ...o, fill, stroke: '#1d1d1d', strokeW: hs * 0.07, reveal: clamp01(shown / Math.max(1, n)) })
    clock += n * charSec + lineGap * 0.6
  }
  rows.forEach((row, i) => {
    const n = row.length
    const shown = charSec > 0 ? (t - clock) / charSec : n
    drawRun(ctx, row, W / 2, py + size * 0.55 + lh * (i + 0.5), size, 'center', {
      ...o,
      fill,
      accent,
      stroke: '#1d1d1d',
      strokeW: size * 0.07,
      reveal: clamp01(shown / Math.max(1, n))
    })
    clock += n * charSec + lineGap
  })
  ctx.restore()
}

// ── fx-sy-search 搜索框打字 ───────────────────────────────────────────

function magnifier(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = r * 0.32
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(x - r * 0.15, y - r * 0.15, r * 0.62, 0, Math.PI * 2)
  ctx.moveTo(x + r * 0.32, y + r * 0.32)
  ctx.lineTo(x + r * 0.8, y + r * 0.8)
  ctx.stroke()
  ctx.restore()
}

function listIcon(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  ctx.save()
  ctx.fillStyle = color
  for (let i = -1; i <= 1; i += 1) {
    ctx.fillRect(x - r * 0.95, y + i * r * 0.55 - r * 0.11, r * 0.24, r * 0.22)
    ctx.fillRect(x - r * 0.55, y + i * r * 0.55 - r * 0.11, r * 1.45, r * 0.22)
  }
  ctx.restore()
}

function sySearch(work: HTMLCanvasElement, ctx: Ctx, _box: Box, item: FxItem, v: MotionValues, tools: SyTools): void {
  const { W, H, S: S0, k } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('sy-search', work)
  if (!snap) return
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.3))
  blurInto(ctx, snap, W, H, numParam(v, 'blur', 22) * k, numParam(v, 'dim', 0.9), easeOutCubic(clamp01(t / (inSec * 0.6))))
  const bw = numParam(v, 'width', 0.8) * W
  const bh = S0 * 0.072
  const x0 = W / 2 - bw / 2
  const cy = clamp(numParam(v, 'cy', 0.37) * H, bh, H - bh)
  const grow = easeOutCubic(clamp01((t - inSec * 0.3) / (inSec * 0.8)))
  if (grow <= 0) return
  const fly = boolParam(v, 'flyOut', true) ? easeIn(exitK(t, item, 0.35)) : 0
  const query = Array.from(strParam(v, 'query', ''))
  const charSec = Math.max(0.02, numParam(v, 'charSec', 0.09))
  const typed = clamp(Math.floor((t - inSec * 1.1) / charSec), 0, query.length)
  const barColor = strParam(v, 'barColor', '#ffffff')
  const ink = strParam(v, 'textColor', '#222222')
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  // 飞走：往右甩出去，同时像翻牌一样压扁、带一点转角
  ctx.translate(W / 2 + fly * W * 0.75, cy)
  ctx.rotate(-fly * 0.35)
  ctx.scale(1, 1 - fly * 0.7)
  ctx.translate(-W / 2, -cy)
  ctx.shadowColor = 'rgba(0,0,0,0.25)'
  ctx.shadowBlur = S0 * 0.02
  ctx.shadowOffsetY = S0 * 0.006
  ctx.fillStyle = barColor
  ctx.fill(rrPath(x0, cy - bh / 2, bw * grow, bh, bh * 0.16))
  ctx.shadowColor = 'rgba(0,0,0,0)'
  if (grow > 0.25) {
    ctx.globalAlpha = clamp01((grow - 0.25) / 0.3)
    magnifier(ctx, x0 + bh * 0.55, cy, bh * 0.3, ink)
    if (grow > 0.9) listIcon(ctx, x0 + bw - bh * 0.6, cy, bh * 0.28, ink)
    ctx.globalAlpha = 1
  }
  const ts = bh * 0.42
  const str = query.slice(0, typed).join('')
  const tw = str ? runWidth(ctx, plain(str), ts, { weight: 600 }) : 0
  if (str) label(ctx, str, W / 2, cy, ts, ink, { weight: 600, maxW: bw - bh * 2.4 })
  // 光标闪动（打完后继续闪）
  if (grow >= 1 && Math.floor(t * 2.4) % 2 === 0 && fly < 0.05) {
    ctx.fillStyle = ink
    ctx.fillRect(W / 2 + Math.min(tw, bw - bh * 2.4) / 2 + ts * 0.12, cy - ts * 0.55, Math.max(1, ts * 0.08), ts * 1.1)
  }
  ctx.restore()
}

// ── fx-sy-softedge 白色柔边 ───────────────────────────────────────────

function sySoftEdge(work: HTMLCanvasElement, ctx: Ctx, _box: Box, item: FxItem, v: MotionValues): void {
  const { W, H, S: S0 } = frameOf(work)
  const t = timeOf(item)
  const inSec = numParam(v, 'inSec', 0.25)
  const kin = inSec > 0 ? easeOutCubic(clamp01(t / inSec)) : 1
  const a = clamp01(numParam(v, 'amount', 0.8)) * kin
  if (a <= 0.005) return
  const color = strParam(v, 'edgeColor', '#ffffff')
  const sz = numParam(v, 'size', 0.22) * S0
  const rgb = hexRgb(color)
  const c0 = `rgba(${rgb},${a.toFixed(3)})`
  const c1 = `rgba(${rgb},0)`
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const band = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number): void => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1)
    g.addColorStop(0, c0)
    g.addColorStop(0.45, `rgba(${rgb},${(a * 0.45).toFixed(3)})`)
    g.addColorStop(1, c1)
    ctx.fillStyle = g
    ctx.fillRect(rx, ry, rw, rh)
  }
  if (strParam(v, 'mode', 'frame') === 'bottom') {
    const h = sz * 2.2
    band(0, H, 0, H - h, 0, H - h, W, h)
  } else {
    band(0, 0, 0, sz, 0, 0, W, sz)
    band(0, H, 0, H - sz, 0, H - sz, W, sz)
    band(0, 0, sz, 0, 0, 0, sz, H)
    band(W, 0, W - sz, 0, W - sz, 0, sz, H)
  }
  ctx.restore()
}

function hexRgb(color: string): string {
  const m = color.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i)
  if (!m) return '255,255,255'
  let h = m[1]
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  const n = parseInt(h, 16)
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`
}

// ── fx-sy-bgcycle 换背景·纯色轮换 ─────────────────────────────────────

function syBgCycle(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: SyTools): void {
  const { W, H, S: S0 } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('sy-bgcycle', work)
  if (!snap) return
  const colors = listOf(strParam(v, 'colors', '#f8c8d4|#f7f5c4|#9fefe6|#c8c2fa'))
  if (!colors.length) return
  const every = Math.max(0.05, numParam(v, 'interval', 0.2))
  let idx = Math.floor(t / every)
  idx = boolParam(v, 'loop', true) ? idx % colors.length : Math.min(idx, colors.length - 1)
  const color = colors[idx] ?? colors[0]
  paintBehindPerson(work, ctx, box, item, snap, (matted) => {
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = color
    ctx.fillRect(0, 0, W, H)
    ctx.restore()
    if (!matted) {
      warnNoMatte('fx-sy-bgcycle')
      const face = faceRect(item, box, snap)
      fallbackWindow(ctx, snap, face, W, H, S0, numParam(v, 'size', 0.74), H * 0.46, 1)
    }
  })
}

// ── fx-sy-rays 放射光芒背景 ───────────────────────────────────────────

function raysBackdrop(ctx: Ctx, W: number, H: number, cx: number, cy: number, n: number, rot: number, c1: string, c2: string, vignette: number): void {
  const far = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) * 1.05
  ctx.fillStyle = c2
  ctx.fillRect(0, 0, W, H)
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, far)
  g.addColorStop(0, c1)
  g.addColorStop(0.55, c1)
  g.addColorStop(1, c2)
  ctx.fillStyle = g
  ctx.beginPath()
  for (let i = 0; i < n; i += 1) {
    const a0 = rot + (i / n) * Math.PI * 2
    const a1 = a0 + (Math.PI / n) * 1.05
    ctx.moveTo(cx, cy)
    ctx.arc(cx, cy, far, a0, a1)
    ctx.closePath()
  }
  ctx.fill()
  // 中心提亮 + 四周压暗
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, far * 0.55)
  glow.addColorStop(0, 'rgba(255,255,230,0.35)')
  glow.addColorStop(1, 'rgba(255,255,230,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)
  if (vignette > 0) {
    const vg = ctx.createRadialGradient(cx, cy, far * 0.25, cx, cy, far)
    vg.addColorStop(0, 'rgba(0,0,0,0)')
    vg.addColorStop(1, `rgba(0,0,0,${clamp01(vignette).toFixed(3)})`)
    ctx.fillStyle = vg
    ctx.fillRect(0, 0, W, H)
  }
}

function syRays(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: SyTools): void {
  const { W, H, S: S0, k } = frameOf(work)
  const t = timeOf(item)
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot('sy-rays', work)
  if (!snap) return
  const face = faceRect(item, box, snap)
  const kin = easeOutCubic(enterK(t, v, 0.25))
  const cx = face.x + face.w / 2
  const cy = numParam(v, 'cy', 0.42) * H
  clearWork(ctx, W, H)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kin
  raysBackdrop(ctx, W, H, cx, cy, Math.round(numParam(v, 'rays', 22)), t * numParam(v, 'spin', 0.12) * Math.PI * 2, strParam(v, 'ray1', '#ffe600'), strParam(v, 'ray2', '#3a3000'), numParam(v, 'vignette', 0.75))
  ctx.restore()
  let head = face
  if (matted) {
    const ow = numParam(v, 'outlineW', 7) * k
    if (ow > 0.5) solidOutline(ctx, snap, '#ffffff', ow, 1)
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(snap, 0, 0)
    ctx.restore()
  } else {
    warnNoMatte('fx-sy-rays')
    head = fallbackWindow(ctx, snap, face, W, H, S0, numParam(v, 'size', 0.7), H * 0.5, 1)
  }
  if (boolParam(v, 'idea', true) && t > 0.15) {
    // 灵光短线围着头顶：圆心在脸中上部，半径比头（含头发）大一圈
    const f = matted ? face : head
    const r = f.w * 0.82
    ideaDashes(ctx, f.x + f.w / 2, f.y + f.h * 0.4 - r, r, strParam(v, 'ideaColor', '#ffe600'), t, S0)
  }
}

// ── fx-sy-paper 纸纹底 ────────────────────────────────────────────────

const paperTiles = new Map<string, HTMLCanvasElement>()

/** 纸纹贴图（512² 平铺，按种类生成一次，图案每次按当前画布建）：牛皮纸斑块 + 纤维 / 冰蓝斜纹 / 米白细纹 */
function paperPattern(ctx: Ctx, kind: string): CanvasPattern | null {
  const tile = paperTile(kind)
  return tile ? ctx.createPattern(tile, 'repeat') : null
}

function paperTile(kind: string): HTMLCanvasElement | null {
  const hit = paperTiles.get(kind)
  if (hit) return hit
  if (typeof document === 'undefined') return null
  const N = 512
  const c = document.createElement('canvas')
  c.width = N
  c.height = N
  const g = c.getContext('2d')
  if (!g) return null
  // 底色量自参考帧：牛皮纸 #F9F3D3 一带（偏浅的米黄羊皮纸）、冰蓝 #C3E3EB
  const base = kind === 'ice' ? '#c3e3eb' : kind === 'cream' ? '#fbf8ea' : '#f7eecb'
  g.fillStyle = base
  g.fillRect(0, 0, N, N)
  // 平铺无缝：每个斑块在四个方向各画一份
  const wrap = (fn: (ox: number, oy: number) => void): void => {
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) fn(ox, oy)
  }
  if (kind === 'ice') {
    for (let i = 0; i < 70; i += 1) {
      const x = hash(i * 3.1) * N
      const y = hash(i * 7.7) * N
      const len = 60 + hash(i * 1.9) * 220
      const wdt = 4 + hash(i * 5.3) * 22
      const light = hash(i * 9.1) > 0.45
      wrap((ox, oy) => {
        g.save()
        g.translate(x + ox, y + oy)
        g.rotate(-0.9 + hash(i * 2.2) * 0.5)
        const gr = g.createLinearGradient(0, -wdt, 0, wdt)
        const col = light ? '255,255,255' : '120,175,195'
        gr.addColorStop(0, `rgba(${col},0)`)
        gr.addColorStop(0.5, `rgba(${col},${light ? 0.35 : 0.18})`)
        gr.addColorStop(1, `rgba(${col},0)`)
        g.fillStyle = gr
        g.fillRect(-len / 2, -wdt, len, wdt * 2)
        g.restore()
      })
    }
  } else {
    const dark = kind === 'cream' ? '200,180,120' : '170,135,70'
    for (let i = 0; i < 46; i += 1) {
      const x = hash(i * 4.3) * N
      const y = hash(i * 8.9) * N
      const r = 30 + hash(i * 2.7) * 110
      const a = (kind === 'cream' ? 0.05 : 0.11) * (0.4 + hash(i * 6.1))
      wrap((ox, oy) => {
        const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r)
        gr.addColorStop(0, `rgba(${dark},${a.toFixed(3)})`)
        gr.addColorStop(1, `rgba(${dark},0)`)
        g.fillStyle = gr
        g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2)
      })
    }
    g.lineWidth = 1
    for (let i = 0; i < 260; i += 1) {
      const x = hash(i * 1.3 + 50) * N
      const y = hash(i * 2.9 + 50) * N
      const len = 4 + hash(i * 3.7 + 50) * 18
      const ang = hash(i * 5.9 + 50) * Math.PI
      g.strokeStyle = `rgba(${dark},${(0.08 + hash(i * 7.3) * 0.12).toFixed(3)})`
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len)
      g.stroke()
    }
  }
  paperTiles.set(kind, c)
  return c
}

function syPaper(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: SyTools): void {
  const { W, H, S: S0 } = frameOf(work)
  const t = timeOf(item)
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot('sy-paper', work)
  if (!snap) return
  const face = faceRect(item, box, snap)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.3))
  const kin = easeOutCubic(clamp01(t / inSec))
  const kind = strParam(v, 'paper', 'kraft')
  clearWork(ctx, W, H)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const pat = paperPattern(ctx, kind)
  ctx.fillStyle = pat ?? (kind === 'ice' ? '#c3e3eb' : '#f1e3b6')
  ctx.save()
  ctx.scale(S0 / 720, S0 / 720)
  ctx.fillRect(0, 0, (W * 720) / S0, (H * 720) / S0)
  ctx.restore()
  // 纸面光照：上亮下略暗
  const light = ctx.createLinearGradient(0, 0, 0, H)
  light.addColorStop(0, 'rgba(255,255,255,0.12)')
  light.addColorStop(1, 'rgba(90,70,30,0.08)')
  ctx.fillStyle = light
  ctx.fillRect(0, 0, W, H)
  // 人像：抠像 → 直接摆在纸上；没抠像 → 白边小窗
  const ps = numParam(v, 'personSize', 0.72)
  const py = numParam(v, 'personY', 0.54) * H
  let personBottom = py
  if (matted) {
    // 按画面高定人像大小（脸高 ≈ 0.29 × personSize × 画高），竖屏 / 横屏一样大
    const s = clamp((0.29 * ps * H) / Math.max(1, face.h), 0.2, 3) * lerp(0.92, 1, kin)
    const fx = face.x + face.w / 2
    const fy = face.y + face.h / 2
    const dx = W / 2 - fx * s
    const dy = py - face.h * s * 0.6 - fy * s
    ctx.save()
    ctx.globalAlpha = kin
    ctx.drawImage(snap, dx, dy, W * s, H * s)
    ctx.restore()
    personBottom = Math.min(H * 0.86, dy + H * s)
  } else {
    warnNoMatte('fx-sy-paper')
    const w = W * ps * 0.82
    fallbackWindow(ctx, snap, face, W, H, S0, w / W, py, kin)
    personBottom = py + Math.min(H * 0.62, w * 1.25) / 2
  }
  const title = strParam(v, 'title', '').trim()
  if (title) {
    const size0 = numParam(v, 'titleSize', 0.075) * S0
    const chars = markup(title)
    const size = fitSize(ctx, chars, size0, W * 0.86, { weight: 900 })
    ctx.save()
    ctx.shadowColor = 'rgba(60,40,10,0.45)'
    ctx.shadowBlur = size * 0.12
    ctx.shadowOffsetY = size * 0.06
    drawRun(ctx, chars, W / 2, H * 0.14, size, 'center', {
      fill: strParam(v, 'titleColor', '#ffffff'),
      accent: ACCENT,
      weight: 900,
      stroke: '#3a2c14',
      strokeW: size * 0.07,
      reveal: clamp01(t / (inSec * 1.4))
    })
    ctx.restore()
  }
  const items = listOf(strParam(v, 'items', '')).slice(0, 4)
  const stagger = Math.max(0, numParam(v, 'stagger', 0.5))
  const isz = S0 * 0.05
  const iy = clamp(personBottom + isz * 1.2, H * 0.62, H * 0.9)
  items.forEach((it, i) => {
    const age = t - inSec - 0.2 - i * stagger
    if (age <= 0) return
    const pop = easeOutBack(clamp01(age / 0.25))
    const n = items.length
    const x = n === 1 ? W / 2 : lerp(W * 0.27, W * 0.73, i / (n - 1))
    ctx.save()
    ctx.translate(x, iy)
    ctx.scale(pop, pop)
    drawRun(ctx, plain(`· ${it}`), 0, 0, fitSize(ctx, plain(`· ${it}`), isz, W / Math.max(2, n) - S0 * 0.04), 'center', {
      fill: strParam(v, 'itemColor', '#fff4a0'),
      weight: 900,
      stroke: '#3a2c14',
      strokeW: isz * 0.08
    })
    ctx.restore()
  })
  ctx.restore()
}

// ── fx-sy-glowcut 抠像发光描边 ────────────────────────────────────────

function syGlowCut(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: SyTools): void {
  const { W, H, S: S0, k } = frameOf(work)
  const t = timeOf(item)
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot('sy-glowcut', work)
  if (!snap) return
  const kin = easeOutCubic(enterK(t, v, 0.25))
  const pulse = boolParam(v, 'pulse', false) ? 0.75 + 0.25 * Math.sin(t * 5) : 1
  const color = strParam(v, 'lineColor', '#fff27a')
  const width = numParam(v, 'width', 10) * k
  const style = strParam(v, 'style', 'glow')
  const bg = strParam(v, 'bg', 'black')
  if (!matted) {
    warnNoMatte('fx-sy-glowcut')
    const face = faceRect(item, box, snap)
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    blurInto(ctx, snap, W, H, S0 * 0.03, 0.45)
    const w = W * 0.72
    const h = Math.min(H * 0.62, w * 1.25)
    const x = W / 2 - w / 2
    const y = H * 0.46 - h / 2
    ctx.shadowColor = color
    ctx.shadowBlur = width * 2.2 * pulse * kin
    ctx.strokeStyle = color
    ctx.lineWidth = Math.max(1, width * 0.5)
    ctx.stroke(rrPath(x, y, w, h, w * 0.06))
    ctx.shadowColor = 'rgba(0,0,0,0)'
    ctx.save()
    ctx.clip(rrPath(x, y, w, h, w * 0.06))
    drawXf(ctx, snap, framing(snap, face, x, y, w, h, 0.3, 0.42))
    ctx.restore()
    ctx.restore()
    return
  }
  clearWork(ctx, W, H)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  if (bg !== 'keep') {
    ctx.globalAlpha = bg === 'color' || bg === 'black' ? 1 : kin
    ctx.fillStyle = bg === 'color' ? strParam(v, 'bgColor', '#101010') : '#000000'
    ctx.fillRect(0, 0, W, H)
  }
  ctx.restore()
  if (style === 'glow' || style === 'both') glowOutline(ctx, snap, color, width * 2.2, numParam(v, 'glow', 0.8) * kin * pulse)
  if (style === 'solid' || style === 'both') solidOutline(ctx, snap, color, width * (style === 'both' ? 0.6 : 1), kin)
  if (style === 'glow') solidOutline(ctx, snap, color, Math.max(1.5 * k, width * 0.22), kin * pulse)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.drawImage(snap, 0, 0)
  ctx.restore()
}

// ── fx-sy-behind 头后大字 ─────────────────────────────────────────────

function syBehind(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: SyTools): void {
  const { W, H, S: S0 } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('sy-behind', work)
  if (!snap) return
  const text = strParam(v, 'text', '').trim()
  if (!text) return
  const chars = markup(text)
  const size = fitSize(ctx, chars, numParam(v, 'size', 0.2) * S0, W * 0.9, { weight: 900 })
  const y0 = clamp(numParam(v, 'cy', 0.13) * H, size * 0.7, H - size * 0.7)
  const u = enterK(t, v, 0.3)
  const enter = strParam(v, 'enter', 'ghost')
  const fill = strParam(v, 'fill', CREAM)
  const accent = strParam(v, 'accent', '#ff8f8f')
  paintBehindPerson(work, ctx, box, item, snap, () => {
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    let y = y0
    let s = 1
    let a = 1
    if (enter === 'drop') {
      y = lerp(y0 - size * 1.6, y0, easeOutBack(u))
      a = clamp01(u * 3)
    } else if (enter === 'fade') a = easeOutCubic(u)
    else if (enter === 'pop') s = easeOutBack(u)
    else {
      // 残影抖入：两份淡影左右错开、收拢到正位；正文从半透明到不透明
      const spread = (1 - easeOutCubic(u)) * size * 0.32
      const jit = Math.sin(t * 61) * size * 0.03 * (1 - u)
      if (spread > 0.5) {
        ctx.globalAlpha = 0.35 * (1 - u)
        shadowRun(ctx, text, W / 2 - spread + jit, y0 + jit * 0.5, size, 'center', { fill, accent })
        shadowRun(ctx, text, W / 2 + spread - jit, y0 - jit * 0.5, size, 'center', { fill, accent })
      }
      a = lerp(0.45, 1, easeOutCubic(u))
    }
    if (a > 0.01 && s > 0.03) {
      ctx.globalAlpha = a
      ctx.translate(W / 2, y)
      ctx.scale(s, s)
      shadowRun(ctx, text, 0, 0, size, 'center', { fill, accent, shadow: 'rgba(20,22,26,0.82)' })
    }
    ctx.restore()
  })
}

// ── 入口 ──────────────────────────────────────────────────────────────

/** work 阶段：按效果条顺序逐个改写本层画面 */
export function applySyWork(work: HTMLCanvasElement, ctx: Ctx, box: Box, effects: FxItem[], tools: SyTools): void {
  for (const item of effects) {
    if (!SY_IDS.has(item.id)) continue
    const v = tools.values(item)
    ctx.save()
    try {
      withPaintObjects(ctx,v,(surface,at)=>{
        const ctx=surface
        const timed=at==null?item:{...item,time:at,progress:at/Math.max(.001,item.duration??1)}
        switch (timed.id) {
          case 'fx-sy-speedzoom':
            sySpeedZoom(work, ctx, box, timed, v, tools)
            break
          case 'fx-sy-window':
            syWindow(work, ctx, box, timed, v, tools)
            break
          case 'fx-sy-card':
            syCard(work, ctx, box, timed, v, tools)
            break
          case 'fx-sy-shape':
            syShape(work, ctx, box, timed, v, tools)
            break
          case 'fx-sy-outro':
            syOutro(work, ctx, box, timed, v, tools)
            break
          case 'fx-sy-avatar':
            syAvatar(work, ctx, box, timed, v, tools)
            break
          case 'fx-sy-multi':
            syMulti(work, ctx, box, timed, v, tools)
            break
          case 'fx-sy-duo':
            syDuo(work, ctx, box, timed, v, tools)
            break
          case 'fx-sy-blurpanel':
            syBlurPanel(work, ctx, box, timed, v, tools)
            break
          case 'fx-sy-search':
            sySearch(work, ctx, box, timed, v, tools)
            break
          case 'fx-sy-softedge':
            sySoftEdge(work, ctx, box, timed, v)
            break
          case 'fx-sy-bgcycle':
            syBgCycle(work, ctx, box, timed, v, tools)
            break
          case 'fx-sy-rays':
            syRays(work, ctx, box, timed, v, tools)
            break
          case 'fx-sy-paper':
            syPaper(work, ctx, box, timed, v, tools)
            break
          case 'fx-sy-glowcut':
            syGlowCut(work, ctx, box, timed, v, tools)
            break
          case 'fx-sy-behind':
            syBehind(work, ctx, box, timed, v, tools)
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

export function paintSyThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!SY_IDS.has(id)) return false
  const W = width
  const H = height
  const s = Math.min(W, H)
  const cx = W / 2
  const cy = H / 2
  ctx.save()
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#2a2f3a')
  g.addColorStop(1, '#14171d')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  const person = (x: number, y: number, r: number): void => {
    ctx.fillStyle = '#8a93a6'
    ctx.beginPath()
    ctx.arc(x, y - r * 0.25, r * 0.42, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.ellipse(x, y + r * 0.75, r * 0.85, r * 0.6, 0, Math.PI, 0)
    ctx.fill()
  }
  const word = (text: string, x: number, y: number, size: number, fill = CREAM): void => {
    setFont(ctx, size, { weight: 900 })
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = 'rgba(0,0,0,0.6)'
    ctx.fillText(text, x + size * 0.05, y + size * 0.06)
    ctx.fillStyle = fill
    ctx.fillText(text, x, y)
  }
  switch (id) {
    case 'fx-sy-speedzoom':
      person(cx, cy, s * 0.36)
      focusLines(ctx, W, H, cx, cy, W * 0.32, H * 0.3, 90, 'mix', 0.9, 3)
      break
    case 'fx-sy-window':
    case 'fx-sy-card':
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = '#ffffff'
      ctx.fill(rrPath(cx - s * 0.3, cy - s * 0.36, s * 0.6, s * 0.66, s * 0.04))
      ctx.fillStyle = '#3b4252'
      ctx.fill(rrPath(cx - s * 0.28, cy - s * 0.34, s * 0.56, s * 0.62, s * 0.03))
      person(cx, cy, s * 0.22)
      if (id === 'fx-sy-card') word("11' 声明", cx - s * 0.12, cy - s * 0.44, s * 0.08, '#ffffff')
      break
    case 'fx-sy-shape':
    case 'fx-sy-outro':
    case 'fx-sy-avatar':
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, W, H)
      ctx.save()
      ctx.clip(circlePath(cx, cy - s * 0.05, s * 0.3))
      ctx.fillStyle = '#3b4252'
      ctx.fillRect(0, 0, W, H)
      person(cx, cy - s * 0.02, s * 0.25)
      ctx.restore()
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = s * 0.012
      ctx.stroke(circlePath(cx, cy - s * 0.05, s * 0.3))
      if (id === 'fx-sy-outro') {
        ctx.fillStyle = 'rgba(0,0,0,0.5)'
        ctx.fill(circlePath(cx, cy - s * 0.05, s * 0.3))
      }
      break
    case 'fx-sy-multi':
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, W, H)
      for (let i = -1; i <= 1; i += 1) {
        ctx.save()
        ctx.clip(circlePath(cx + s * 0.1, cy + i * s * 0.3, s * 0.13))
        ctx.fillStyle = '#3b4252'
        ctx.fillRect(0, 0, W, H)
        person(cx + s * 0.1, cy + i * s * 0.3, s * 0.11)
        ctx.restore()
      }
      word('多', cx - s * 0.18, cy - s * 0.1, s * 0.09, '#ffffff')
      word('画', cx - s * 0.18, cy, s * 0.09, '#ffffff')
      word('面', cx - s * 0.18, cy + s * 0.1, s * 0.09, '#ffffff')
      break
    case 'fx-sy-duo':
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, W, H)
      for (let i = 0; i < 2; i += 1) {
        const y = cy - s * 0.24 + i * s * 0.42
        ctx.fillStyle = '#ffffff'
        ctx.fill(rrPath(cx - s * 0.13, y - s * 0.13, s * 0.26, s * 0.26, s * 0.05))
        ctx.fillStyle = i === 0 ? '#2a2f3a' : '#3b4252'
        ctx.fill(rrPath(cx - s * 0.12, y - s * 0.12, s * 0.24, s * 0.24, s * 0.045))
        ctx.fillStyle = i === 0 ? 'rgba(255,255,255,0.45)' : '#ffffff'
        ctx.fillRect(cx - s * 0.2, y + s * 0.17, s * 0.4, s * 0.03)
      }
      break
    case 'fx-sy-blurpanel':
    case 'fx-sy-search':
      person(cx, cy + s * 0.05, s * 0.4)
      ctx.fillStyle = 'rgba(40,44,54,0.55)'
      ctx.fillRect(0, 0, W, H)
      if (id === 'fx-sy-search') {
        ctx.fillStyle = '#ffffff'
        ctx.fill(rrPath(cx - s * 0.42, cy - s * 0.08, s * 0.84, s * 0.16, s * 0.025))
        magnifier(ctx, cx - s * 0.34, cy, s * 0.045, '#222')
        word('搜索', cx, cy, s * 0.07, '#222222')
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.3)'
        ctx.fill(rrPath(cx - s * 0.4, cy - s * 0.14, s * 0.8, s * 0.28, s * 0.04))
        word('重点句', cx, cy, s * 0.1, '#ffffff')
      }
      break
    case 'fx-sy-softedge':
      person(cx, cy + s * 0.05, s * 0.4)
      sySoftEdge({ width: W, height: H } as HTMLCanvasElement, ctx, { x: 0, y: 0, w: W, h: H }, { id, time: 1 }, { amount: 0.85, size: 0.22, inSec: 0 })
      break
    case 'fx-sy-bgcycle':
      ;['#f8c8d4', '#f7f5c4', '#9fefe6', '#c8c2fa'].forEach((col, i) => {
        ctx.fillStyle = col
        ctx.fillRect((W / 4) * i, 0, W / 4 + 1, H)
      })
      person(cx, cy + s * 0.08, s * 0.42)
      break
    case 'fx-sy-rays':
      raysBackdrop(ctx, W, H, cx, cy, 18, 0.2, '#ffe600', '#3a3000', 0.7)
      person(cx, cy + s * 0.1, s * 0.38)
      word('天才', cx, cy + s * 0.32, s * 0.16)
      break
    case 'fx-sy-paper': {
      const pat = paperPattern(ctx, 'kraft')
      ctx.fillStyle = pat ?? '#f1e3b6'
      ctx.fillRect(0, 0, W, H)
      person(cx, cy + s * 0.12, s * 0.34)
      word('学剪辑的渠道', cx, cy - s * 0.32, s * 0.1, '#ffffff')
      break
    }
    case 'fx-sy-glowcut':
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, W, H)
      ctx.shadowColor = '#fff27a'
      ctx.shadowBlur = s * 0.06
      person(cx, cy + s * 0.08, s * 0.42)
      ctx.shadowColor = 'rgba(0,0,0,0)'
      break
    default:
      person(cx, cy + s * 0.12, s * 0.42)
      word('优化', cx, cy - s * 0.3, s * 0.18)
      break
  }
  ctx.restore()
  return true
}
