import { withPaintObjects } from './paintObjects'
/**
 * 「病毒式竖屏图文片」效果包（viral reels / documentary collage）。
 *
 * 风格来源与逐帧实测见 `apps/desktop/src/shared/reelStyle.ts` 的文件头 —— 那边是知识与手法目录，
 * 这边是把其中「引擎里原本没有」的十二件事做出来。原有的 fxViral（45 个热门效果）解决的是
 * 「卡点、闪、抖、残影」那一路，这套风格缺的是另一类：**平面设计动作**
 * （去色留一色、马克笔高亮、剪贴描边、幽灵词墙、刻字、数字滚动……）。
 *
 * 全部在 work 阶段改写本层画面，预览与导出同一条管线（和 fxZen / fxList 一样）。
 *
 * ## 两个贯穿全包的约定
 *
 * **一、时间按「窗口内的秒数」算，不按效果条进度。**
 * 这套风格的动作都极短（0.13–0.47 秒，见下表），而效果条常常有好几秒。用 `progress` 的话
 * 把 0.33 秒的擦除摊成了整条，出来是慢动作。所以入场型一律 `p = clamp01(time / inSec)`，
 * `inSec` 的默认值直接就是实测数。
 *
 * | 效果 | 默认 inSec | 来源 |
 * | --- | --- | --- |
 * | fx-reel-marker 擦满 | 0.33 | 实测 10 帧 @30fps |
 * | fx-reel-blurrise 升起到位 | 0.47 | 实测 14 帧 |
 * | fx-reel-barwipe 长满 | 0.13 | 实测 4 帧 |
 * | fx-reel-odometer 换一位 | 0.25 | 实测 |
 *
 * **二、尺寸参数一律「px@1080」或「短边比例」，不写死像素。**
 * 预览是 480p 代理、导出是 1080p/4K，写死像素的描边在两边粗细完全不同
 * （glowCore 的 `glowSizePx` 就是为这件事存在的）。这里用 `px1080()` 折算。
 */

import { fontOptions, fontString } from './fontKit'
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'

type Box = { x: number; y: number; w: number; h: number }
type FxItem = {
  id: string
  params?: MotionValues
  progress?: number
  time?: number
  duration?: number
  clipId?: string
}
type EffectDef = {
  id: string
  name: string
  category: 'color' | 'style' | 'mask' | 'layout'
  durationFrames: number
  params: MotionParamDef[]
}

export interface ReelTools {
  values: (item: FxItem) => MotionValues
  /** 取一份当前 work 的副本（同一帧内同一 slot 复用同一张画布，不每帧新建） */
  snapshot: (slot: string, work: HTMLCanvasElement) => HTMLCanvasElement | null
}

// ── 参数小工具（和 fxZen 同一套写法） ────────────────────────────────

const R = (
  key: string,
  label: string,
  group: MotionParamDef['group'],
  min: number,
  max: number,
  step: number,
  def: number,
  unit?: string
): MotionParamDef => ({ key, label, type: 'range', group, min, max, step, default: def, ...(unit ? { unit } : {}) })
const C = (key: string, label: string, def: string): MotionParamDef => ({ key, label, type: 'color', group: 'look', default: def })
const T = (key: string, label: string, def = ''): MotionParamDef => ({ key, label, type: 'text', group: 'text', default: def })
const B = (key: string, label: string, group: MotionParamDef['group'], def: boolean): MotionParamDef => ({
  key,
  label,
  type: 'toggle',
  group,
  default: def
})
const S = (
  key: string,
  label: string,
  group: MotionParamDef['group'],
  def: string,
  options: Array<[string, string]>
): MotionParamDef => ({
  key,
  label,
  type: 'select',
  group,
  default: def,
  options: options.map(([value, name]) => ({ value, label: name }))
})
/** 字体档位（和其它文字类效果共用同一份清单） */
const FONT = (def = 'sans'): MotionParamDef => ({
  key: 'font',
  label: '字体',
  type: 'select',
  group: 'text',
  default: def,
  options: fontOptions()
})
const IN_SEC = (def: number): MotionParamDef => ({ ...R('inSec', '动作时长', 'anim', 0.05, 2, 0.01, def), unit: '秒' })
const DELAY = (def = 0): MotionParamDef => ({ ...R('delay', '开始延迟', 'anim', 0, 6, 0.02, def), unit: '秒' })

// ── 资产表 ──────────────────────────────────────────────────────────

export const REEL_EFFECT_ASSETS: EffectDef[] = [
  {
    id: 'fx-reel-mono',
    name: '图文片 · 单色底（去色只留一种强调色）',
    category: 'color',
    durationFrames: 150,
    params: [
      R('amount', '去色强度', 'look', 0, 1, 0.01, 0.92),
      /**
       * 默认**全部去色**（空）。
       *
       * 一开始默认填朱红，拿真实帧一渲就看出来错了：人的肤色色相和朱红只差 0.02–0.05，
       * 在色相容差里，于是「保留朱红」把整张脸和手一起保留了，画面根本没变成黑白
       * （tmp-audit/reel-shots/base.png 第二格）。
       *
       * 回头看参考片也是这个道理：那一种彩色是**后加的图形**（马克笔色块、标签、卡片），
       * 不是从素材里捞出来的。素材一律全黑白，彩色全部由上层图形提供 —— 这才是
       * 「黑白底 + 一种彩色」真正的做法。只有在素材里确实有一件该留色的东西
       * （红色的书、绿色的钞票）时才填这个参数，并且把容差压到 0.08 以下。
       */
      C('keep', '保留的色相（空=全部去色，推荐）', ''),
      { ...R('tol', '色相容差（填了保留色才有用，建议 ≤0.08）', 'look', 0, 1, 0.01, 0.08), when: [{ key: 'keep', not: [''] }] },
      { ...R('boost', '保留色的饱和加成', 'look', 0, 2, 0.01, 0.5), when: [{ key: 'keep', not: [''] }] },
      R('contrast', '对比度', 'look', -0.5, 1, 0.01, 0.18),
      R('lift', '提亮 / 压暗', 'look', -0.4, 0.4, 0.01, 0.04),
      C('tint', '整体染色（空=不染）', ''),
      { ...R('tintAmount', '染色强度', 'look', 0, 1, 0.01, 0.12), when: [{ key: 'tint', not: [''] }] }
    ]
  },
  {
    id: 'fx-reel-burst',
    name: '图文片 · 放射条纹底',
    category: 'style',
    durationFrames: 150,
    params: [
      C('color', '条纹色', '#000000'),
      R('count', '条纹根数', 'look', 3, 36, 1, 11),
      R('strength', '对比度', 'look', 0, 0.6, 0.01, 0.1),
      R('cx', '中心水平', 'transform', 0, 1, 0.005, 0.5),
      R('cy', '中心垂直', 'transform', 0, 1, 0.005, 0.46),
      R('inner', '中心空出（短边比例）', 'transform', 0, 0.6, 0.005, 0.04),
      R('spin', '旋转（度/秒）', 'anim', -60, 60, 0.5, 4, '°'),
      B('behind', '垫在本层画面下（抠像层用）', 'look', false),
      { ...C('base', '垫底色（仅垫底时）', '#5e0b10'), when: [{ key: 'behind', is: [true] }] }
    ]
  },
  {
    id: 'fx-reel-ripple',
    name: '图文片 · 剪纸同心波纹',
    category: 'style',
    durationFrames: 120,
    params: [
      C('color', '圈色', '#c1121f'),
      C('base', '间色', '#f2efe9'),
      R('rings', '圈数', 'look', 3, 14, 1, 7),
      R('wobble', '波浪起伏', 'look', 0, 0.3, 0.005, 0.07),
      R('cx', '中心水平', 'transform', 0, 1, 0.005, 0.5),
      R('cy', '中心垂直', 'transform', 0, 1, 0.005, 0.45),
      IN_SEC(0.6),
      { ...R('stagger', '每圈错峰', 'anim', 0, 0.4, 0.01, 0.08), unit: '秒' },
      DELAY(),
      B('behind', '垫在本层画面下（抠像层用）', 'look', true)
    ]
  },
  {
    id: 'fx-reel-cutout',
    name: '图文片 · 剪贴贴纸（抠像描边 + 硬投影）',
    category: 'style',
    durationFrames: 150,
    params: [
      C('stroke', '描边色', '#ffffff'),
      R('strokeWidth', '描边粗细（px@1080）', 'look', 0, 60, 0.5, 14),
      C('shadow', '硬投影色', '#121212'),
      R('shadowOpacity', '投影不透明度', 'look', 0, 1, 0.01, 0.5),
      R('shadowX', '投影偏移 X（px@1080）', 'look', -120, 120, 1, 18),
      R('shadowY', '投影偏移 Y（px@1080）', 'look', -120, 120, 1, 20),
      R('shadowBlur', '投影模糊（px@1080，0=硬）', 'look', 0, 80, 1, 0),
      R('tilt', '倾斜', 'transform', -30, 30, 0.5, -3, '°'),
      R('scale', '缩放', 'transform', 0.4, 1.6, 0.005, 1),
      R('x', '水平位移', 'transform', -0.5, 0.5, 0.005, 0),
      R('y', '垂直位移', 'transform', -0.5, 0.5, 0.005, 0),
      { ...R('sway', '轻摆幅度（度）', 'anim', 0, 8, 0.1, 0), unit: '°' },
      { ...R('swaySpeed', '轻摆速度', 'anim', 0.1, 3, 0.05, 0.5), when: [{ key: 'sway', not: [0] }] }
    ]
  },
  {
    id: 'fx-reel-blurrise',
    name: '图文片 · 模糊升起（主体入场）',
    category: 'style',
    durationFrames: 60,
    params: [
      IN_SEC(0.47),
      DELAY(),
      R('rise', '起点下移（画面高比例）', 'transform', 0, 0.6, 0.005, 0.18),
      R('from', '起点缩放', 'transform', 0.4, 1.2, 0.005, 0.86),
      R('blur', '起点模糊（px@1080）', 'look', 0, 60, 0.5, 14),
      R('fade', '起点不透明度', 'look', 0, 1, 0.01, 0.1),
      S('ease', '缓动', 'anim', 'expo', [
        ['expo', '指数（前快后慢，最接近参考片）'],
        ['cubic', '三次'],
        ['back', '带一点过冲']
      ]),
      B('exit', '末尾反向退场', 'anim', false)
    ]
  },
  {
    id: 'fx-reel-wire',
    name: '图文片 · 线框重影（轮廓残像）',
    category: 'style',
    durationFrames: 150,
    params: [
      C('color', '线框色', '#ffffff'),
      R('layers', '层数', 'look', 1, 8, 1, 4),
      R('gap', '每层偏移（画面宽比例）', 'transform', 0.002, 0.08, 0.001, 0.018),
      R('angle', '偏移方向', 'transform', -180, 180, 1, 150, '°'),
      R('alpha', '首层不透明度', 'look', 0, 1, 0.01, 0.42),
      R('decay', '逐层衰减', 'look', 0.1, 1, 0.01, 0.6),
      R('width', '线宽（px@1080）', 'look', 0.5, 12, 0.5, 2.5),
      R('spin', '逐层旋转（度）', 'transform', -20, 20, 0.5, 3, '°')
    ]
  },
  {
    id: 'fx-reel-stamps',
    name: '图文片 · 邮票贴片网格（依次弹出）',
    category: 'layout',
    durationFrames: 150,
    params: [
      R('cols', '列数', 'transform', 1, 5, 1, 3),
      R('rows', '行数', 'transform', 1, 5, 1, 2),
      R('cell', '贴片占格比例', 'transform', 0.4, 1, 0.01, 0.82),
      R('top', '网格顶部（画面高比例）', 'transform', 0, 0.9, 0.005, 0.2),
      R('height', '网格高度（画面高比例）', 'transform', 0.1, 1, 0.005, 0.34),
      C('paper', '贴片底色', '#fbfaf6'),
      R('border', '白边（px@1080）', 'look', 0, 40, 0.5, 10),
      B('teeth', '锯齿齿孔', 'look', true),
      C('shadow', '投影色', '#1b1b1b'),
      R('shadowOpacity', '投影不透明度', 'look', 0, 1, 0.01, 0.35),
      R('bedBlur', '底的虚化（px@1080）', 'look', 0, 80, 1, 26),
      R('bedDim', '底的压暗', 'look', 0, 1, 0.01, 0.45),
      { ...R('stagger', '每片间隔', 'anim', 0, 0.8, 0.01, 0.2), unit: '秒' },
      IN_SEC(0.26),
      DELAY(),
      R('tilt', '随机倾斜（度）', 'look', 0, 15, 0.5, 3, '°')
    ]
  },
  {
    id: 'fx-reel-ghost',
    name: '图文片 · 幽灵重影词墙（垫底）',
    category: 'style',
    durationFrames: 180,
    params: [
      T('text', '文字'),
      FONT(),
      R('size', '字号（画面高比例）', 'text', 0.04, 0.5, 0.005, 0.16),
      R('rows', '行数', 'look', 1, 10, 1, 5),
      C('color', '文字色', '#ffffff'),
      R('alpha', '对比度', 'look', 0.01, 0.4, 0.01, 0.09),
      R('drift', '横飘（画面宽比例）', 'anim', 0, 0.3, 0.005, 0.03),
      R('driftSec', '横飘周期', 'anim', 2, 30, 0.5, 9, '秒'),
      R('track', '字距', 'text', -0.1, 0.3, 0.005, 0.02),
      R('lead', '行距', 'text', 0.8, 2, 0.01, 1.04),
      B('outline', '只描边不填充', 'look', false),
      B('behind', '垫在本层画面下（抠像层用）', 'look', true)
    ]
  },
  {
    id: 'fx-reel-engrave',
    name: '图文片 · 墙面刻字（硬投影）',
    category: 'style',
    durationFrames: 150,
    params: [
      T('text', '文字（| 换行）'),
      FONT(),
      R('size', '字号（画面高比例）', 'text', 0.04, 0.4, 0.005, 0.11),
      R('x', '水平位置', 'transform', 0, 1, 0.005, 0.5),
      R('y', '垂直位置', 'transform', 0, 1, 0.005, 0.44),
      S('align', '对齐', 'transform', 'center', [
        ['left', '左'],
        ['center', '居中'],
        ['right', '右']
      ]),
      C('color', '字色', '#6e6a63'),
      R('shadowX', '投影偏移 X（字高比例）', 'look', -0.2, 0.2, 0.002, 0.022),
      R('shadowY', '投影偏移 Y（字高比例）', 'look', -0.2, 0.2, 0.002, 0.026),
      C('shadow', '投影色', '#1d1b18'),
      R('shadowOpacity', '投影不透明度', 'look', 0, 1, 0.01, 0.5),
      /**
       * 字后面垫一层压暗。
       *
       * 刻字靠的是「字色只比底色暗两成」，这在干净的水泥墙上很高级，压在一张人像照片上
       * 就完全读不出来（tmp-audit/reel-shots/scenes.png 第一格：字糊在头发和脸上）。
       * 底不干净时把这一档拉到 0.35–0.5，字后面就有一块可读区；底本来就干净时留 0。
       */
      R('plate', '字后压暗（底不干净时拉起来）', 'look', 0, 1, 0.01, 0),
      R('lead', '行距', 'text', 0.8, 2, 0.01, 1.02),
      R('track', '字距', 'text', -0.1, 0.3, 0.005, 0.01),
      { ...R('stagger', '逐字出现间隔', 'anim', 0, 0.3, 0.005, 0.03), unit: '秒' },
      IN_SEC(0.17),
      DELAY()
    ]
  },
  {
    id: 'fx-reel-marker',
    name: '图文片 · 马克笔高亮擦除（强调词反白）',
    category: 'style',
    durationFrames: 90,
    params: [
      T('text', '整行文字'),
      T('hit', '要高亮的词（空=最后一个词）'),
      FONT(),
      R('size', '字号（画面高比例）', 'text', 0.03, 0.3, 0.005, 0.085),
      R('x', '水平位置', 'transform', 0, 1, 0.005, 0.5),
      R('y', '垂直位置', 'transform', 0, 1, 0.005, 0.5),
      S('align', '对齐', 'transform', 'center', [
        ['left', '左'],
        ['center', '居中'],
        ['right', '右']
      ]),
      C('color', '字色', '#141414'),
      C('mark', '高亮块色', '#d62828'),
      C('knockout', '反白后的字色', '#ffffff'),
      S('dir', '擦除方向', 'anim', 'rtl', [
        ['rtl', '从词尾向词首（参考片的做法）'],
        ['ltr', '从词首向词尾']
      ]),
      R('pad', '块比字高出', 'look', 0, 0.6, 0.01, 0.16),
      R('skew', '块倾斜', 'look', -12, 12, 0.5, 0, '°'),
      IN_SEC(0.33),
      DELAY(0.2),
      R('track', '字距', 'text', -0.1, 0.3, 0.005, 0.02)
    ]
  },
  {
    id: 'fx-reel-barwipe',
    name: '图文片 · 底衬条擦除',
    category: 'style',
    durationFrames: 60,
    params: [
      C('color', '条色', '#111111'),
      R('x', '左端（画面宽比例）', 'transform', 0, 1, 0.005, 0.08),
      R('y', '中心（画面高比例）', 'transform', 0, 1, 0.005, 0.72),
      R('width', '条长（画面宽比例）', 'transform', 0.05, 1, 0.005, 0.62),
      R('height', '条高（画面高比例）', 'transform', 0.005, 0.3, 0.002, 0.052),
      S('dir', '擦除方向', 'anim', 'ltr', [
        ['ltr', '从左长出'],
        ['rtl', '从右长出'],
        ['center', '从中间向两边']
      ]),
      IN_SEC(0.13),
      DELAY(),
      R('skew', '倾斜', 'look', -12, 12, 0.5, 0, '°'),
      R('alpha', '不透明度', 'look', 0, 1, 0.01, 1),
      T('text', '条上文字'),
      FONT(),
      C('textColor', '文字色', '#ffffff'),
      R('textSize', '文字占条高', 'text', 0.3, 1, 0.01, 0.62),
      { ...R('textDelay', '文字延迟', 'anim', 0, 1, 0.01, 0.08), unit: '秒' }
    ]
  },
  {
    id: 'fx-reel-whip',
    name: '图文片 · 甩镜进出（带拖影，衔接两段）',
    category: 'style',
    durationFrames: 30,
    params: [
      S('mode', '方式', 'anim', 'in', [
        ['in', '甩进来（这段的开头）'],
        ['out', '甩出去（这段的结尾）'],
        ['inout', '开头甩进来 + 结尾甩出去']
      ]),
      S('dir', '画面往哪走', 'anim', 'up', [
        ['up', '往上（从下面甩进来、往上面甩出去）—— 参考片开场就是这一下'],
        ['down', '往下'],
        ['left', '往左'],
        ['right', '往右']
      ]),
      IN_SEC(0.8),
      { ...R('outSec', '甩出去用多久', 'anim', 0.05, 1.5, 0.01, 0.3), unit: '秒', when: [{ key: 'mode', is: ['out', 'inout'] }] },
      R('dist', '推开多远（画面比例）', 'transform', 0.2, 2, 0.01, 1.15),
      R('smear', '拖影', 'look', 0, 2, 0.01, 0.9),
      S('fill', '推开后露出的空当', 'look', 'mirror', [
        ['mirror', '镜像补边（镜头穿过一整片画面）'],
        ['none', '不补（露出下一层轨道）']
      ]),
      R('koma', '一拍几（0=每帧动；15=一拍二，参考片的质感）', 'anim', 0, 30, 1, 0)
    ]
  },
  {
    /**
     * 这一套真正的运镜：镜头冲着这一段的重点去（人脸 / 大字 / 高亮词），起步很快、收尾很慢，
     * 段够长就过半再推一档（推、停、再推）。EarnEdits / Vox / Instagram 教程里都是这个做法 ——
     * 之前给实拍底叠「手持微晃」是读错了，那不是运镜。和 make_reel_scene 的 focus 用同一组曲线。
     * 放在这一段效果的最后：底、字、高亮一起推（相当于 AE 里所有层都挂在同一串 Null 上）。
     */
    id: 'fx-reel-focus',
    name: '图文片 · 聚焦推近（镜头跟着重点走）',
    category: 'style',
    durationFrames: 90,
    params: [
      R('x', '焦点 X（画面宽比例）', 'transform', 0, 1, 0.005, 0.5),
      R('y', '焦点 Y（画面高比例）', 'transform', 0, 1, 0.005, 0.42),
      R('from', '起始缩放', 'transform', 1, 2, 0.005, 1),
      R('zoom', '推到几倍', 'transform', 1, 2.5, 0.005, 1.14),
      R('center', '把焦点往画面中心拉多少（1=正中）', 'transform', 0, 1, 0.01, 0.6),
      R('rot', '推完顺带转几度', 'transform', -15, 15, 0.1, 0, '°'),
      IN_SEC(0.85),
      DELAY(),
      S('ease', '速度曲线', 'anim', 'snap', [
        ['snap', '起步快、收尾慢（教程的做法）'],
        ['open', '带着速度进来（切点上接着冲）'],
        ['smooth', '缓入缓出（长距离慢摇）'],
        ['linear', '匀速']
      ]),
      { ...R('at2', '第二拍什么时候出发（0=没有第二拍）', 'anim', 0, 20, 0.05, 0), unit: '秒' },
      R('x2', '第二拍焦点 X（-1=同第一拍）', 'transform', -1, 1, 0.005, -1),
      R('y2', '第二拍焦点 Y（-1=同第一拍）', 'transform', -1, 1, 0.005, -1),
      R('zoom2', '第二拍推到几倍', 'transform', 1, 2.5, 0.005, 1.26),
      R('rot2', '第二拍转几度', 'transform', -15, 15, 0.1, 0, '°'),
      R('drift', '落稳后每秒再慢推多少', 'anim', -0.05, 0.05, 0.001, 0.012),
      R('blur', '运动模糊（快门，0=关）', 'look', 0, 1.5, 0.01, 0.5),
      R('wiggle', '手持感（px@1080，0=关；不是运镜）', 'look', 0, 30, 0.5, 0),
      { ...R('wiggleHz', '手持感频率', 'look', 0.1, 6, 0.05, 1, 'Hz'), when: [{ key: 'wiggle', not: [0] }] },
      R('koma', '一拍几（0=每帧动；15=一拍二）', 'anim', 0, 30, 1, 0)
    ]
  },
  {
    id: 'fx-reel-flicker',
    name: '图文片 · 重音抖动（可选；参考片和教程里都没有，不是运镜）',
    category: 'style',
    durationFrames: 18,
    params: [
      R('every', '几帧换一次', 'anim', 1, 12, 1, 4),
      R('times', '闪几次', 'anim', 1, 12, 1, 4),
      DELAY(),
      R('zoom', '每闪的缩放抖动', 'transform', 0, 0.6, 0.01, 0.22),
      R('rot', '每闪的旋转抖动', 'transform', 0, 20, 0.5, 6, '°'),
      R('shift', '每闪的位移抖动（画面宽比例）', 'transform', 0, 0.3, 0.005, 0.05),
      R('dark', '闪的间隙压暗', 'look', 0, 1, 0.01, 0),
      R('blur', '每闪的运动模糊（px@1080）', 'look', 0, 40, 0.5, 6)
    ]
  },
  {
    id: 'fx-reel-parallax',
    name: '图文片 · 分层视差（按层序分远近）',
    category: 'style',
    durationFrames: 150,
    params: [
      S('depth', '这一层的远近', 'transform', 'auto', [
        ['auto', '按轨道层序自动（越上层越近）'],
        ['bg', '底（最慢）'],
        ['mid', '中景'],
        ['fg', '前景 / 大字（最快）']
      ]),
      R('push', '镜头推近量（整段走完）', 'transform', -0.3, 0.3, 0.005, 0.05),
      R('panX', '镜头横移（画面宽比例）', 'transform', -0.3, 0.3, 0.005, 0),
      R('panY', '镜头纵移（画面高比例）', 'transform', -0.3, 0.3, 0.005, -0.012),
      R('spin', '这一层自转（整段走完）', 'transform', -20, 20, 0.5, 0, '°'),
      R('fade', '这一层末尾变淡到', 'look', 0, 1, 0.01, 1),
      R('bgRate', '底的倍率', 'transform', 0, 1, 0.01, 0.35),
      R('fgRate', '前景的倍率', 'transform', 1, 3, 0.05, 1.7)
    ]
  },
  {
    id: 'fx-reel-odometer',
    name: '图文片 · 数字滚动替换',
    category: 'style',
    durationFrames: 90,
    params: [
      T('from', '旧数字', '300'),
      T('to', '新数字', '381'),
      FONT(),
      R('size', '字号（画面高比例）', 'text', 0.04, 0.4, 0.005, 0.13),
      R('x', '水平位置', 'transform', 0, 1, 0.005, 0.5),
      R('y', '垂直位置', 'transform', 0, 1, 0.005, 0.56),
      C('color', '旧数字块色', '#141414'),
      C('mark', '新数字块色', '#d62828'),
      C('textColor', '数字色', '#ffffff'),
      R('pad', '块内边距（字高比例）', 'look', 0, 0.5, 0.01, 0.1),
      { ...R('step', '换一位用多久', 'anim', 0.05, 1, 0.01, 0.25), unit: '秒' },
      DELAY(0.3),
      R('track', '字距', 'text', -0.1, 0.3, 0.005, 0.02)
    ]
  }
]

/**
 * 文字默认空着、没填字整块不画的几款：字号 / 字体 / 颜色 / 动作这些要先填了字才有用（2026-11-28 参数体检：全部拖了没反应）。
 * 值是「跟着文字走的参数」；'*' = 除了文字本身以外都是。
 */
const NEEDS_TEXT: Readonly<Record<string, '*' | readonly string[]>> = {
  'fx-reel-ghost': '*',
  'fx-reel-engrave': '*',
  'fx-reel-marker': '*',
  'fx-reel-barwipe': ['font', 'textColor', 'textSize', 'textDelay']
}
for (const def of REEL_EFFECT_ASSETS) {
  const keys = NEEDS_TEXT[def.id]
  if (!keys) continue
  def.params = def.params.map((p) =>
    p.key !== 'text' && (keys === '*' || keys.includes(p.key))
      ? { ...p, when: [...(p.when ?? []), { key: 'text', not: [''] }] }
      : p
  )
}

export const REEL_IDS: ReadonlySet<string> = new Set(REEL_EFFECT_ASSETS.map((item) => item.id))

// ── 通用小工具 ──────────────────────────────────────────────────────

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))
const clamp01 = (v: number): number => clamp(v, 0, 1)
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
const easeOutCubic = (t: number): number => 1 - (1 - clamp01(t)) ** 3
const easeOutExpo = (t: number): number => (clamp01(t) >= 1 ? 1 : 1 - 2 ** (-9 * clamp01(t)))
function easeOutBack(t: number): number {
  const c = 1.70158
  const p = clamp01(t) - 1
  return 1 + (c + 1) * p ** 3 + c * p ** 2
}

/**
 * 「px@1080」折算成当前画面的像素。
 *
 * 参数面板上写的是 1080 画幅下的粗细，实际绘制可能是 480p 代理或 4K 导出。
 * 不折算的话，同一个描边在预览里是粗黑边、在成片里细得看不见（glowCore 里同样的理由）。
 */
const px1080 = (value: number, box: Box): number => (value * Math.min(box.w, box.h)) / 1080

/** 把 #rgb / #rrggbb 解析成 rgb；认不出返回 null（空字符串 = 用户没填，调用方按「不处理」走） */
function hexRgb(color: string): [number, number, number] | null {
  const raw = String(color ?? '').trim().replace('#', '')
  if (raw.length !== 3 && raw.length !== 6) return null
  const parts =
    raw.length === 3
      ? raw.split('').map((c) => parseInt(c + c, 16))
      : [raw.slice(0, 2), raw.slice(2, 4), raw.slice(4, 6)].map((c) => parseInt(c, 16))
  if (parts.some((n) => !Number.isFinite(n))) return null
  return [parts[0]!, parts[1]!, parts[2]!]
}

function rgba(color: string, alpha: number): string {
  const rgb = hexRgb(color)
  if (!rgb) return `rgba(255,255,255,${clamp01(alpha)})`
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${clamp01(alpha)})`
}

/** rgb → 色相（0..1） */
function hueOf(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  if (d === 0) return 0
  let h = 0
  if (max === r) h = ((g - b) / d) % 6
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  return ((h / 6) % 1 + 1) % 1
}

/** 色相环上的最短距离（0..0.5） */
const hueDist = (a: number, b: number): number => {
  const d = Math.abs(a - b) % 1
  return Math.min(d, 1 - d)
}

/** 本层在 box 里的区域（取整并夹到画布内；宽高至少 1，getImageData 收到 0 会抛） */
function region(work: HTMLCanvasElement, box: Box): { x: number; y: number; w: number; h: number } {
  const x = clamp(Math.floor(box.x), 0, Math.max(0, work.width - 1))
  const y = clamp(Math.floor(box.y), 0, Math.max(0, work.height - 1))
  return {
    x,
    y,
    w: Math.max(1, Math.min(work.width - x, Math.round(box.w))),
    h: Math.max(1, Math.min(work.height - y, Math.round(box.h)))
  }
}

/**
 * 本层的「剪影」：只保留 alpha、填成指定色的一张画布（和 work 等大，位置不变）。
 *
 * 用 `source-in` 而不是逐像素改 alpha —— 后者在 4K 上每帧几百万次循环，实测掉到 3fps。
 */
function silhouette(work: HTMLCanvasElement, color: string, alpha: number): HTMLCanvasElement | null {
  const plate = document.createElement('canvas')
  plate.width = work.width
  plate.height = work.height
  const ctx = plate.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(work, 0, 0)
  ctx.globalCompositeOperation = 'source-in'
  ctx.fillStyle = rgba(color, alpha)
  ctx.fillRect(0, 0, plate.width, plate.height)
  return plate
}

/** 本层画面是不是带透明通道（抠像层）。不是的话描边 / 线框这类无从下手，直接跳过并记一笔 */
function hasAlpha(work: HTMLCanvasElement, ctx: CanvasRenderingContext2D, box: Box): boolean {
  const r = region(work, box)
  // 抽样而不是全扫：四条边各取若干点，抠像层的边缘一定有透明
  try {
    const step = Math.max(1, Math.floor(Math.min(r.w, r.h) / 24))
    const data = ctx.getImageData(r.x, r.y, r.w, r.h).data
    for (let y = 0; y < r.h; y += step) {
      for (let x = 0; x < r.w; x += step) {
        if (data[(y * r.w + x) * 4 + 3]! < 24) return true
      }
    }
  } catch {
    return false
  }
  return false
}

/** 文字排版：逐字算宽（字距要自己加，measureText 不含 letter-spacing） */
function layoutLine(ctx: CanvasRenderingContext2D, text: string, size: number, track: number): { chars: string[]; widths: number[]; total: number } {
  const chars = [...String(text)]
  const widths = chars.map((ch) => ctx.measureText(ch).width)
  const total = widths.reduce((sum, w) => sum + w, 0) + track * size * Math.max(0, chars.length - 1)
  return { chars, widths, total }
}

/**
 * 字号按**画面宽**收一次，必要时折行。
 *
 * 为什么非要有这一层：这一包的 `size` 都是「画面高的比例」（和 under / 版式那边一致），
 * 可中文一行的宽度受的是**画面宽**的限制。竖屏 9:16 下 `size = 0.09 × H` 等于 `0.16 × W`，
 * 一行只放得下 6 个字 —— 写 7 个字就出血，写一句话直接糊成一条。
 * 拿真实帧渲第一版时「米其林有个麻烦」就是这么溢出画面的
 * （tmp-audit/reel-shots/base.png 第四格）。参考片全是英文、每屏两三个词，碰不到这个。
 *
 * 处理顺序是**先折行、再收字号**：收字号会让字变小变弱，而这套风格的字就该大；
 * 折行只是多占一点垂直空间，竖屏有的是。超过 maxLines 行才开始收。
 */
function fitLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  size: number,
  track: number,
  maxW: number,
  maxLines: number,
  font: string
): { lines: string[]; size: number } {
  const measure = (text: string, px: number): number => {
    ctx.font = fontString({ family: font, size: px, weight: 800 })
    return layoutLine(ctx, text, px, track).total
  }
  // ① 一行放不下的，按「能放几个字」切成几行（用户用 | 显式分的行不再切）
  let out: string[] = []
  for (const line of lines) {
    if (lines.length > 1 || measure(line, size) <= maxW) {
      out.push(line)
      continue
    }
    const chars = [...line]
    const per = Math.max(1, Math.floor((chars.length * maxW) / Math.max(1, measure(line, size))))
    for (let i = 0; i < chars.length; i += per) out.push(chars.slice(i, i + per).join(''))
  }
  if (out.length > maxLines) {
    // 折太多行（一屏装不下）：并回 maxLines 行，剩下的靠收字号
    const per = Math.ceil([...out.join('')].length / maxLines)
    const all = [...out.join('')]
    out = []
    for (let i = 0; i < all.length; i += per) out.push(all.slice(i, i + per).join(''))
  }
  // ② 还有行超宽就整组等比收字号（取最宽那一行定系数，各行字号要一致）
  let widest = 0
  for (const line of out) widest = Math.max(widest, measure(line, size))
  const next = widest > maxW ? Math.max(4, size * (maxW / widest)) : size
  ctx.font = fontString({ family: font, size: next, weight: 800 })
  return { lines: out, size: next }
}

/**
 * 只收字号、不折行的那一档。
 *
 * 马克笔高亮、底衬条、数字滚动都是**一行**：高亮块要按字的左右边界算，折行就无从算起
 * （块会横跨两行）。所以这三个宁可把字收小也不折。
 */
function fitOne(ctx: CanvasRenderingContext2D, text: string, size: number, track: number, maxW: number, font: string): number {
  ctx.font = fontString({ family: font, size, weight: 800 })
  const total = layoutLine(ctx, text, size, track).total
  const next = total > maxW ? Math.max(4, size * (maxW / total)) : size
  ctx.font = fontString({ family: font, size: next, weight: 800 })
  return next
}

function drawChars(
  ctx: CanvasRenderingContext2D,
  chars: string[],
  widths: number[],
  startX: number,
  y: number,
  size: number,
  track: number,
  per: (index: number) => { alpha: number; dx: number; dy: number } | null
): void {
  let x = startX
  for (let i = 0; i < chars.length; i += 1) {
    const state = per(i)
    if (state && state.alpha > 0.002) {
      ctx.save()
      ctx.globalAlpha *= state.alpha
      ctx.fillText(chars[i]!, x + state.dx, y + state.dy)
      ctx.restore()
    }
    x += widths[i]! + track * size
  }
}

/** 窗口内的秒数（扣掉延迟）→ 0..1 */
function phase(item: FxItem, v: MotionValues, inKey = 'inSec', defIn = 0.3): number {
  const t = (item.time ?? 0) - numParam(v, 'delay', 0)
  return clamp01(t / Math.max(0.01, numParam(v, inKey, defIn)))
}

// ── ① 单色底 ────────────────────────────────────────────────────────

/**
 * 去色 + 保留一种色相 + 对比度 / 提亮 + 整体染色，一次 getImageData 全做完。
 *
 * 为什么不用 `ctx.filter = 'grayscale()'` 叠 CSS 滤镜：这套风格要的是**选择性保留**
 * （底全黑白、只有红色留下来），CSS 滤镜链做不到按色相分流。而且分三次 filter 画三遍，
 * 4K 上比一次像素循环还慢。
 */
function monoBase(work: HTMLCanvasElement, ctx: CanvasRenderingContext2D, box: Box, v: MotionValues): void {
  const amount = clamp01(numParam(v, 'amount', 0.92))
  const contrast = numParam(v, 'contrast', 0.18)
  const lift = numParam(v, 'lift', 0.04)
  const tintAmount = clamp01(numParam(v, 'tintAmount', 0.12))
  const tint = tintAmount > 0.002 ? hexRgb(strParam(v, 'tint', '')) : null
  if (amount <= 0.002 && Math.abs(contrast) <= 0.002 && Math.abs(lift) <= 0.002 && !tint) return
  const keepRgb = hexRgb(strParam(v, 'keep', ''))
  const keepHue = keepRgb ? hueOf(keepRgb[0] / 255, keepRgb[1] / 255, keepRgb[2] / 255) : null
  const tol = clamp(numParam(v, 'tol', 0.08), 0, 1) * 0.5
  const boost = numParam(v, 'boost', 0.5)
  const r = region(work, box)
  let image: ImageData
  try {
    image = ctx.getImageData(r.x, r.y, r.w, r.h)
  } catch {
    return
  }
  const data = image.data
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3]! === 0) continue
    let red = data[i]! / 255
    let green = data[i + 1]! / 255
    let blue = data[i + 2]! / 255
    // 该不该留住这个像素的颜色：色相离强调色多近，并且本身得有饱和度（灰色没有色相可言）
    let keep = 0
    if (keepHue !== null && tol > 0.001) {
      const max = Math.max(red, green, blue)
      const sat = max <= 0.001 ? 0 : (max - Math.min(red, green, blue)) / max
      if (sat > 0.12) keep = clamp01(1 - hueDist(hueOf(red, green, blue), keepHue) / tol)
    }
    const gray = 0.2126 * red + 0.7152 * green + 0.0722 * blue
    const drop = amount * (1 - keep)
    red = lerp(red, gray, drop)
    green = lerp(green, gray, drop)
    blue = lerp(blue, gray, drop)
    if (keep > 0.01 && boost > 0.001) {
      const g2 = 0.2126 * red + 0.7152 * green + 0.0722 * blue
      const k = 1 + boost * keep
      red = g2 + (red - g2) * k
      green = g2 + (green - g2) * k
      blue = g2 + (blue - g2) * k
    }
    if (contrast !== 0) {
      const k = 1 + contrast
      red = (red - 0.5) * k + 0.5
      green = (green - 0.5) * k + 0.5
      blue = (blue - 0.5) * k + 0.5
    }
    if (lift !== 0) {
      red += lift
      green += lift
      blue += lift
    }
    if (tint) {
      // 染色只作用在「已经被去色」的部分，不然强调色也被染一遍，保留就白做了
      const w = tintAmount * (1 - keep)
      red = lerp(red, tint[0] / 255, w)
      green = lerp(green, tint[1] / 255, w)
      blue = lerp(blue, tint[2] / 255, w)
    }
    data[i] = clamp01(red) * 255
    data[i + 1] = clamp01(green) * 255
    data[i + 2] = clamp01(blue) * 255
  }
  ctx.putImageData(image, r.x, r.y)
}

// ── ② 放射条纹底 ────────────────────────────────────────────────────

function radialBurst(_work: HTMLCanvasElement, ctx: CanvasRenderingContext2D, box: Box, item: FxItem, v: MotionValues): void {
  const count = Math.max(3, Math.round(numParam(v, 'count', 11)))
  const strength = clamp(numParam(v, 'strength', 0.1), 0, 1)
  if (strength <= 0.002) return
  const behind = boolParam(v, 'behind', false)
  const cx = box.x + box.w * numParam(v, 'cx', 0.5)
  const cy = box.y + box.h * numParam(v, 'cy', 0.46)
  const reach = Math.hypot(box.w, box.h)
  const inner = Math.min(box.w, box.h) * clamp(numParam(v, 'inner', 0.04), 0, 0.6)
  const spin = (numParam(v, 'spin', 4) * (item.time ?? 0) * Math.PI) / 180
  ctx.save()
  ctx.beginPath()
  ctx.rect(box.x, box.y, box.w, box.h)
  ctx.clip()
  /**
   * 垫底（behind）：destination-over 是一层层往下垫 —— 条纹先垫（只落在透明处），底色最后垫到最底下。
   * 原来先垫了满幅底色，透明处全被填实，后面的条纹再往下垫就全压在底下，垫底模式里条纹一根都看不见
   * （条数、强度、颜色、旋转全没反应）。
   * 压在画面上（默认）：multiply 让条纹变成「底图上的明暗」而不是一层半透明色片。
   */
  ctx.globalCompositeOperation = behind ? 'destination-over' : 'multiply'
  ctx.fillStyle = rgba(strParam(v, 'color', '#000000'), strength)
  const step = (Math.PI * 2) / count
  for (let i = 0; i < count; i += 1) {
    const a0 = spin + i * step
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(a0) * inner, cy + Math.sin(a0) * inner)
    ctx.lineTo(cx + Math.cos(a0) * reach, cy + Math.sin(a0) * reach)
    ctx.lineTo(cx + Math.cos(a0 + step * 0.5) * reach, cy + Math.sin(a0 + step * 0.5) * reach)
    ctx.lineTo(cx + Math.cos(a0 + step * 0.5) * inner, cy + Math.sin(a0 + step * 0.5) * inner)
    ctx.closePath()
    ctx.fill()
  }
  if (behind) {
    ctx.fillStyle = rgba(strParam(v, 'base', '#5e0b10'), 1)
    ctx.fillRect(box.x, box.y, box.w, box.h)
  }
  ctx.restore()
}

// ── ③ 剪纸同心波纹 ──────────────────────────────────────────────────

function paperRipple(_work: HTMLCanvasElement, ctx: CanvasRenderingContext2D, box: Box, item: FxItem, v: MotionValues): void {
  const rings = Math.max(3, Math.round(numParam(v, 'rings', 7)))
  const behind = boolParam(v, 'behind', true)
  const cx = box.x + box.w * numParam(v, 'cx', 0.5)
  const cy = box.y + box.h * numParam(v, 'cy', 0.45)
  const reach = Math.hypot(box.w, box.h) * 0.62
  const wobble = numParam(v, 'wobble', 0.07)
  const stagger = numParam(v, 'stagger', 0.08)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.6))
  const t = (item.time ?? 0) - numParam(v, 'delay', 0)
  const colors = [strParam(v, 'color', '#c1121f'), strParam(v, 'base', '#f2efe9')]
  ctx.save()
  ctx.beginPath()
  ctx.rect(box.x, box.y, box.w, box.h)
  ctx.clip()
  if (behind) ctx.globalCompositeOperation = 'destination-over'
  // 从外往内画：外圈大、先画，内圈压在上面 —— 剪纸就是一层层叠出来的
  for (let i = rings - 1; i >= 0; i -= 1) {
    const grow = easeOutCubic(clamp01((t - i * stagger) / inSec))
    if (grow <= 0.002) continue
    const radius = (reach * (i + 1)) / rings * grow
    ctx.fillStyle = rgba(colors[i % 2]!, 1)
    ctx.beginPath()
    // 不是正圆：半径上加一点低频起伏，才有手撕纸的样子
    const steps = 72
    for (let s = 0; s <= steps; s += 1) {
      const a = (s / steps) * Math.PI * 2
      const rr = radius * (1 + wobble * Math.sin(a * 5 + i * 1.7))
      const px = cx + Math.cos(a) * rr
      const py = cy + Math.sin(a) * rr
      if (s === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

// ── ④ 剪贴贴纸 ──────────────────────────────────────────────────────

/**
 * 抠像层 → 带白描边和硬投影的贴纸。
 *
 * 描边用「剪影绕一圈偏移画 N 次」而不是 `ctx.shadowBlur=0` 的多向阴影 —— 后者在
 * Chromium 上每次 drawImage 都重算一遍阴影，16 个方向就是 16 倍开销；剪影只做一张，
 * 之后都是纯 drawImage。
 */
function cutoutSticker(
  work: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  box: Box,
  item: FxItem,
  v: MotionValues,
  tools: ReelTools
): void {
  if (!hasAlpha(work, ctx, box)) return
  const src = tools.snapshot('reel-cutout', work)
  if (!src) return
  const strokeW = px1080(numParam(v, 'strokeWidth', 14), box)
  const shadowOpacity = clamp01(numParam(v, 'shadowOpacity', 0.5))
  const sway = numParam(v, 'sway', 0)
  const tilt = numParam(v, 'tilt', -3) + (sway > 0.01 ? Math.sin((item.time ?? 0) * numParam(v, 'swaySpeed', 0.5) * Math.PI * 2) * sway : 0)
  const scale = numParam(v, 'scale', 1)
  const dx = box.w * numParam(v, 'x', 0)
  const dy = box.h * numParam(v, 'y', 0)
  const cx = box.x + box.w / 2
  const cy = box.y + box.h / 2

  const stroke = strokeW > 0.3 ? silhouette(src, strParam(v, 'stroke', '#ffffff'), 1) : null
  const shade = shadowOpacity > 0.004 ? silhouette(src, strParam(v, 'shadow', '#121212'), 1) : null

  ctx.save()
  ctx.clearRect(box.x, box.y, box.w, box.h)
  ctx.translate(cx + dx, cy + dy)
  ctx.rotate((tilt * Math.PI) / 180)
  ctx.scale(scale, scale)
  ctx.translate(-cx, -cy)
  if (shade) {
    const blur = px1080(numParam(v, 'shadowBlur', 0), box)
    ctx.save()
    ctx.globalAlpha = shadowOpacity
    if (blur > 0.3) ctx.filter = `blur(${blur.toFixed(2)}px)`
    ctx.drawImage(shade, px1080(numParam(v, 'shadowX', 18), box), px1080(numParam(v, 'shadowY', 20), box))
    ctx.filter = 'none'
    ctx.restore()
  }
  if (stroke) {
    const steps = 16
    for (let i = 0; i < steps; i += 1) {
      const a = (i / steps) * Math.PI * 2
      ctx.drawImage(stroke, Math.cos(a) * strokeW, Math.sin(a) * strokeW)
    }
  }
  ctx.drawImage(src, 0, 0)
  ctx.restore()
}

// ── ⑤ 模糊升起 ──────────────────────────────────────────────────────

function blurRise(
  work: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  box: Box,
  item: FxItem,
  v: MotionValues,
  tools: ReelTools
): void {
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.47))
  const t = (item.time ?? 0) - numParam(v, 'delay', 0)
  let p = clamp01(t / inSec)
  if (boolParam(v, 'exit', false)) {
    const dur = item.duration ?? 0
    // 末尾反向走一遍：出场窗口和入场一样长，两边都从「起点状态」出发
    if (dur > inSec * 2) p = Math.min(p, clamp01((dur - (item.time ?? 0)) / inSec))
  }
  if (p >= 0.999) return
  const mode = strParam(v, 'ease', 'expo')
  const k = mode === 'cubic' ? easeOutCubic(p) : mode === 'back' ? easeOutBack(p) : easeOutExpo(p)
  const src = tools.snapshot('reel-blurrise', work)
  if (!src) return
  const rise = box.h * numParam(v, 'rise', 0.18) * (1 - k)
  const scale = lerp(numParam(v, 'from', 0.86), 1, k)
  const blur = px1080(numParam(v, 'blur', 14), box) * (1 - k)
  const alpha = lerp(clamp01(numParam(v, 'fade', 0.1)), 1, clamp01(p * 2.2))
  const cx = box.x + box.w / 2
  // 升起的支点在脚下，不是在中心：人是从画面下方「站起来」的，绕中心缩放会连脚一起往上缩
  const anchor = box.y + box.h
  ctx.save()
  ctx.clearRect(box.x, box.y, box.w, box.h)
  ctx.globalAlpha = alpha
  if (blur > 0.3) ctx.filter = `blur(${blur.toFixed(2)}px)`
  ctx.translate(cx, anchor + rise)
  ctx.scale(scale, scale)
  ctx.translate(-cx, -anchor)
  ctx.drawImage(src, 0, 0)
  ctx.filter = 'none'
  ctx.restore()
}

// ── ⑥ 线框重影 ──────────────────────────────────────────────────────

/**
 * 轮廓残像：拿剪影做「描边减填充」得到一圈线，再按方向逐层偏移 + 衰减画在主体后面。
 *
 * 用 `destination-over` 把残影压到主体下面 —— 画在上面的话轮廓线会糊住主体的脸，
 * 参考片里残影是**拖在后面**的。
 */
function wireEcho(
  work: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  box: Box,
  v: MotionValues,
  tools: ReelTools
): void {
  if (!hasAlpha(work, ctx, box)) return
  const src = tools.snapshot('reel-wire', work)
  if (!src) return
  const width = px1080(numParam(v, 'width', 2.5), box)
  const color = strParam(v, 'color', '#ffffff')
  const fill = silhouette(src, color, 1)
  if (!fill) return
  // 线 = 外扩一圈的剪影 减去 原剪影
  const line = document.createElement('canvas')
  line.width = fill.width
  line.height = fill.height
  const lctx = line.getContext('2d')
  if (!lctx) return
  const steps = 12
  for (let i = 0; i < steps; i += 1) {
    const a = (i / steps) * Math.PI * 2
    lctx.drawImage(fill, Math.cos(a) * width, Math.sin(a) * width)
  }
  lctx.globalCompositeOperation = 'destination-out'
  lctx.drawImage(fill, 0, 0)

  const layers = Math.max(1, Math.round(numParam(v, 'layers', 4)))
  const gap = box.w * numParam(v, 'gap', 0.018)
  const angle = (numParam(v, 'angle', 150) * Math.PI) / 180
  const alpha0 = clamp01(numParam(v, 'alpha', 0.42))
  const decay = clamp(numParam(v, 'decay', 0.6), 0.1, 1)
  const spin = numParam(v, 'spin', 3)
  const cx = box.x + box.w / 2
  const cy = box.y + box.h / 2
  ctx.save()
  ctx.globalCompositeOperation = 'destination-over'
  for (let i = layers; i >= 1; i -= 1) {
    const alpha = alpha0 * decay ** (i - 1)
    if (alpha <= 0.004) continue
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(cx + Math.cos(angle) * gap * i, cy + Math.sin(angle) * gap * i)
    ctx.rotate((spin * i * Math.PI) / 180)
    ctx.translate(-cx, -cy)
    ctx.drawImage(line, 0, 0)
    ctx.restore()
  }
  ctx.restore()
}

// ── ⑦ 邮票贴片网格 ──────────────────────────────────────────────────

/**
 * 把本层画面当成「一张贴片」，复制成 cols×rows 的网格依次弹出。
 *
 * 一条素材变一组列举画面，省掉「找六条素材」。贴片之间不换内容是故意的 ——
 * 参考片里那组邮票（Dell / ASUS / MSI…）本来也是同一个版式换 logo，
 * 要换内容就摆六条素材各自加一次这个效果、把 cols/rows 设成 1。
 */
function stampGrid(
  work: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  box: Box,
  item: FxItem,
  v: MotionValues,
  tools: ReelTools
): void {
  const cols = Math.max(1, Math.round(numParam(v, 'cols', 3)))
  const rows = Math.max(1, Math.round(numParam(v, 'rows', 2)))
  const src = tools.snapshot('reel-stamps', work)
  if (!src) return
  const gridTop = box.y + box.h * numParam(v, 'top', 0.2)
  const gridH = box.h * numParam(v, 'height', 0.34)
  const cellW = box.w / cols
  const cellH = gridH / rows
  const fillRatio = clamp(numParam(v, 'cell', 0.82), 0.2, 1)
  const border = px1080(numParam(v, 'border', 10), box)
  const teeth = boolParam(v, 'teeth', true)
  const paper = strParam(v, 'paper', '#fbfaf6')
  const shadowOpacity = clamp01(numParam(v, 'shadowOpacity', 0.35))
  const stagger = numParam(v, 'stagger', 0.2)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.26))
  const t = (item.time ?? 0) - numParam(v, 'delay', 0)
  const tiltMax = numParam(v, 'tilt', 3)

  ctx.save()
  /**
   * 底不是清空，是「原画面模糊压暗」。
   *
   * 第一版直接 clearRect 再画贴片 —— 透明通道在时间线上就是黑，出图是六张贴片浮在
   * 纯黑上（tmp-audit/reel-shots/scenes.png 第五格）。参考片里那组邮票是摆在绿色桌垫上的，
   * 底一直在。所以这里留一层虚化压暗的原画面当桌面，贴片才像「摆上去」而不是「抠出来」。
   */
  ctx.clearRect(box.x, box.y, box.w, box.h)
  const bedBlur = px1080(numParam(v, 'bedBlur', 26), box)
  const bedDim = clamp01(numParam(v, 'bedDim', 0.45))
  if (bedBlur > 0.3) ctx.filter = `blur(${bedBlur.toFixed(2)}px)`
  ctx.drawImage(src, 0, 0)
  ctx.filter = 'none'
  if (bedDim > 0.004) {
    ctx.fillStyle = rgba('#0b0b0b', bedDim)
    ctx.fillRect(box.x, box.y, box.w, box.h)
  }
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const index = r * cols + c
      const pop = easeOutBack(clamp01((t - index * stagger) / inSec))
      if (pop <= 0.004) continue
      const w = cellW * fillRatio
      const h = cellH * fillRatio
      const cx = box.x + cellW * (c + 0.5)
      const cy = gridTop + cellH * (r + 0.5)
      // 每片一个固定的伪随机倾斜：用序号算，不用 Math.random —— 随机数每帧都变，贴片会一直抖
      const tilt = tiltMax * (((index * 37) % 11) / 5 - 1)
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate((tilt * Math.PI) / 180)
      ctx.scale(pop, pop)
      if (shadowOpacity > 0.004) {
        ctx.fillStyle = rgba(strParam(v, 'shadow', '#1b1b1b'), shadowOpacity)
        ctx.fillRect(-w / 2 + border * 0.8, -h / 2 + border * 0.9, w, h)
      }
      ctx.fillStyle = rgba(paper, 1)
      ctx.fillRect(-w / 2, -h / 2, w, h)
      if (teeth) {
        // 齿孔：沿四边挖半圆（用底色画圆当「挖」，纸是不透明的，不需要真的 clear）
        const step = Math.max(6, w / 9)
        const rr = step * 0.3
        ctx.fillStyle = rgba(paper, 1)
        for (let x = -w / 2; x <= w / 2; x += step) {
          ctx.beginPath()
          ctx.arc(x, -h / 2, rr, 0, Math.PI * 2)
          ctx.arc(x, h / 2, rr, 0, Math.PI * 2)
          ctx.fill()
        }
        for (let y = -h / 2; y <= h / 2; y += step) {
          ctx.beginPath()
          ctx.arc(-w / 2, y, rr, 0, Math.PI * 2)
          ctx.arc(w / 2, y, rr, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      // 贴片里的画面：按「填满」裁，别拉变形
      const inW = w - border * 2
      const inH = h - border * 2
      if (inW > 1 && inH > 1) {
        const srcAspect = box.w / Math.max(1, box.h)
        const dstAspect = inW / inH
        let sw = box.w
        let sh = box.h
        if (srcAspect > dstAspect) sw = box.h * dstAspect
        else sh = box.w / dstAspect
        ctx.drawImage(src, box.x + (box.w - sw) / 2, box.y + (box.h - sh) / 2, sw, sh, -inW / 2, -inH / 2, inW, inH)
      }
      ctx.restore()
    }
  }
  ctx.restore()
}

// ── ⑧ 幽灵重影词墙 ──────────────────────────────────────────────────

function ghostWall(_work: HTMLCanvasElement, ctx: CanvasRenderingContext2D, box: Box, item: FxItem, v: MotionValues): void {
  const raw = strParam(v, 'text', '').trim()
  if (!raw) return
  const size = box.h * clamp(numParam(v, 'size', 0.16), 0.01, 1)
  const rows = Math.max(1, Math.round(numParam(v, 'rows', 5)))
  const track = numParam(v, 'track', 0.02)
  const lead = numParam(v, 'lead', 1.04)
  const alpha = clamp01(numParam(v, 'alpha', 0.09))
  if (alpha <= 0.004) return
  const drift = box.w * numParam(v, 'drift', 0.03)
  const driftSec = Math.max(0.5, numParam(v, 'driftSec', 9))
  const shift = Math.sin(((item.time ?? 0) / driftSec) * Math.PI * 2) * drift
  const outline = boolParam(v, 'outline', false)
  ctx.save()
  ctx.beginPath()
  ctx.rect(box.x, box.y, box.w, box.h)
  ctx.clip()
  if (boolParam(v, 'behind', true)) ctx.globalCompositeOperation = 'destination-over'
  ctx.font = fontString({ family: strParam(v, 'font', 'sans'), size, weight: 800 })
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = rgba(strParam(v, 'color', '#ffffff'), alpha)
  ctx.strokeStyle = rgba(strParam(v, 'color', '#ffffff'), alpha)
  ctx.lineWidth = Math.max(1, size * 0.02)
  const { chars, widths, total } = layoutLine(ctx, raw, size, track)
  if (total <= 1) {
    ctx.restore()
    return
  }
  const rowH = size * lead
  const top = box.y + box.h / 2 - (rows * rowH) / 2 + rowH / 2
  for (let r = 0; r < rows; r += 1) {
    // 逐行错开半个词 + 交替方向漂：铺满但不像复制粘贴
    const dir = r % 2 ? -1 : 1
    let x = box.x - total + ((r * total * 0.37 + shift * dir) % total)
    const y = top + r * rowH
    while (x < box.x + box.w) {
      let cx = x
      for (let i = 0; i < chars.length; i += 1) {
        if (cx > box.x - size && cx < box.x + box.w + size) {
          if (outline) ctx.strokeText(chars[i]!, cx, y)
          else ctx.fillText(chars[i]!, cx, y)
        }
        cx += widths[i]! + track * size
      }
      x += total + size * 0.6
    }
  }
  ctx.restore()
}

// ── ⑨ 墙面刻字 ──────────────────────────────────────────────────────

function engraveText(_work: HTMLCanvasElement, ctx: CanvasRenderingContext2D, box: Box, item: FxItem, v: MotionValues): void {
  const raw = strParam(v, 'text', '').trim()
  if (!raw) return
  const want = raw.split('|').map((part) => part.trim()).filter(Boolean)
  if (!want.length) return
  const track = numParam(v, 'track', 0.01)
  const lead = numParam(v, 'lead', 1.02)
  const align = strParam(v, 'align', 'center')
  const font = strParam(v, 'font', 'sans')
  // 先折行再收字号（见 fitLines）：留 7% 边距，字贴着画面边缘不像设计过的
  const fitted = fitLines(ctx, want, box.h * clamp(numParam(v, 'size', 0.11), 0.01, 1), track, box.w * 0.86, 3, font)
  const lines = fitted.lines
  const size = fitted.size
  const stagger = numParam(v, 'stagger', 0.03)
  const inSec = Math.max(0.02, numParam(v, 'inSec', 0.17))
  const t = (item.time ?? 0) - numParam(v, 'delay', 0)
  const shadowOpacity = clamp01(numParam(v, 'shadowOpacity', 0.5))
  const sx = size * numParam(v, 'shadowX', 0.022)
  const sy = size * numParam(v, 'shadowY', 0.026)
  const ax = box.x + box.w * numParam(v, 'x', 0.5)
  const rowH = size * lead
  const top = box.y + box.h * numParam(v, 'y', 0.44) - ((lines.length - 1) * rowH) / 2
  ctx.save()
  ctx.beginPath()
  ctx.rect(box.x, box.y, box.w, box.h)
  ctx.clip()
  ctx.font = fontString({ family: font, size, weight: 800 })
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  // 字后面的压暗底：按整块文字的包围盒画一层径向渐变，边缘化开（硬边矩形一眼就是贴上去的）
  const plate = clamp01(numParam(v, 'plate', 0))
  if (plate > 0.004) {
    let widest = 0
    for (const line of lines) widest = Math.max(widest, layoutLine(ctx, line, size, track).total)
    const blockH = lines.length * rowH
    const cx = align === 'left' ? ax + widest / 2 : align === 'right' ? ax - widest / 2 : ax
    const cy = top + blockH / 2 - rowH / 2 + rowH / 2
    const rx = widest / 2 + size * 0.9
    const ry = blockH / 2 + size * 0.7
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(rx / Math.max(1, ry), 1)
    const grad = ctx.createRadialGradient(0, 0, ry * 0.25, 0, 0, ry)
    grad.addColorStop(0, rgba('#000000', plate))
    grad.addColorStop(1, rgba('#000000', 0))
    ctx.fillStyle = grad
    ctx.fillRect(-ry * 1.2, -ry * 1.2, ry * 2.4, ry * 2.4)
    ctx.restore()
    ctx.font = fontString({ family: font, size, weight: 800 })
  }
  let seen = 0
  for (let r = 0; r < lines.length; r += 1) {
    const { chars, widths, total } = layoutLine(ctx, lines[r]!, size, track)
    const startX = align === 'left' ? ax : align === 'right' ? ax - total : ax - total / 2
    const y = top + r * rowH
    const base = seen
    const per = (i: number): { alpha: number; dx: number; dy: number } | null => {
      // 逐字 blur-in 的「位移 + 淡入」，模糊那一档交给 fx-reel-blurrise / 入场动画，
      // 这里只做位移和淡入：刻字是「出现在墙上」，不是从远处飞来
      const p = clamp01((t - (base + i) * stagger) / inSec)
      if (p <= 0.002) return null
      return { alpha: p, dx: 0, dy: (1 - easeOutCubic(p)) * size * 0.16 }
    }
    if (shadowOpacity > 0.004) {
      ctx.save()
      ctx.globalAlpha = shadowOpacity
      ctx.fillStyle = rgba(strParam(v, 'shadow', '#1d1b18'), 1)
      drawChars(ctx, chars, widths, startX + sx, y + sy, size, track, per)
      ctx.restore()
    }
    ctx.fillStyle = rgba(strParam(v, 'color', '#6e6a63'), 1)
    drawChars(ctx, chars, widths, startX, y, size, track, per)
    seen += chars.length
  }
  ctx.restore()
}

// ── ⑩ 马克笔高亮擦除 ────────────────────────────────────────────────

/**
 * 一整行字 + 其中一个词被强调色块从一侧擦过盖住、盖住的部分反白。
 *
 * 反白是**硬切**不是渐变：块扫到哪一列，那一列的字就立刻换成反白色。实测参考片里
 * 没有过渡帧 —— 做成渐变会变成「字在变色」，马克笔的「盖上去」的感觉就没了。
 * 实现上靠两次裁剪：块左边画正常色、块右边画反白色（方向相反时对调）。
 */
function markerHighlight(_work: HTMLCanvasElement, ctx: CanvasRenderingContext2D, box: Box, item: FxItem, v: MotionValues): void {
  const raw = strParam(v, 'text', '').trim()
  if (!raw) return
  const track = numParam(v, 'track', 0.02)
  const align = strParam(v, 'align', 'center')
  const font = strParam(v, 'font', 'sans')
  const ax = box.x + box.w * numParam(v, 'x', 0.5)
  const y = box.y + box.h * numParam(v, 'y', 0.5)
  ctx.save()
  ctx.beginPath()
  ctx.rect(box.x, box.y, box.w, box.h)
  ctx.clip()
  // 高亮块按字的左右边界算，不能折行，所以只收字号（见 fitOne）
  const size = fitOne(ctx, raw, box.h * clamp(numParam(v, 'size', 0.085), 0.01, 1), track, box.w * 0.88, font)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  const { chars, widths, total } = layoutLine(ctx, raw, size, track)
  const startX = align === 'left' ? ax : align === 'right' ? ax - total : ax - total / 2

  // 要高亮哪一段：给了 hit 就按子串找，没给就取最后一个「词」（空格分词，中文退化成整行末尾两字）
  const hit = strParam(v, 'hit', '').trim()
  let from = 0
  let to = chars.length
  if (hit) {
    const at = raw.indexOf(hit)
    if (at >= 0) {
      from = [...raw.slice(0, at)].length
      to = from + [...hit].length
    }
  } else {
    const words = raw.split(/\s+/).filter(Boolean)
    const last = words[words.length - 1] ?? raw
    const at = raw.lastIndexOf(last)
    from = at >= 0 ? [...raw.slice(0, at)].length : Math.max(0, chars.length - 2)
    to = chars.length
  }
  from = clamp(from, 0, chars.length)
  to = clamp(to, from, chars.length)

  const edgeOf = (index: number): number => {
    let x = startX
    for (let i = 0; i < index; i += 1) x += widths[i]! + track * size
    return x
  }
  const markLeft = edgeOf(from)
  const markRight = edgeOf(to) - (to > from ? track * size : 0)
  const pad = size * clamp(numParam(v, 'pad', 0.16), 0, 1)
  const markY = y - size * 0.58 - pad / 2
  const markH = size * 1.16 + pad
  const grow = clamp01(phase(item, v, 'inSec', 0.33))
  const full = Math.max(0, markRight - markLeft)
  const rtl = strParam(v, 'dir', 'rtl') === 'rtl'
  const covered = full * grow
  const coverLeft = rtl ? markRight - covered : markLeft
  const coverRight = coverLeft + covered

  const skew = (numParam(v, 'skew', 0) * Math.PI) / 180
  // 块本体
  if (covered > 0.5) {
    ctx.save()
    ctx.fillStyle = rgba(strParam(v, 'mark', '#d62828'), 1)
    ctx.beginPath()
    const dx = Math.tan(skew) * markH
    ctx.moveTo(coverLeft + dx, markY)
    ctx.lineTo(coverRight + dx, markY)
    ctx.lineTo(coverRight, markY + markH)
    ctx.lineTo(coverLeft, markY + markH)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }
  // 文字：块覆盖区外用原色、区内用反白色，靠裁剪切开（硬边，没有过渡）
  const paint = (color: string, clip?: [number, number]): void => {
    ctx.save()
    if (clip) {
      ctx.beginPath()
      ctx.rect(clip[0], markY - size, Math.max(0, clip[1] - clip[0]), markH + size * 2)
      ctx.clip()
    }
    ctx.fillStyle = rgba(color, 1)
    drawChars(ctx, chars, widths, startX, y, size, track, () => ({ alpha: 1, dx: 0, dy: 0 }))
    ctx.restore()
  }
  if (covered <= 0.5) {
    paint(strParam(v, 'color', '#141414'))
  } else {
    paint(strParam(v, 'color', '#141414'), [box.x - size, coverLeft])
    paint(strParam(v, 'knockout', '#ffffff'), [coverLeft, coverRight])
    paint(strParam(v, 'color', '#141414'), [coverRight, box.x + box.w + size])
  }
  ctx.restore()
}

// ── ⑪ 底衬条擦除 ────────────────────────────────────────────────────

function barWipe(_work: HTMLCanvasElement, ctx: CanvasRenderingContext2D, box: Box, item: FxItem, v: MotionValues): void {
  const alpha = clamp01(numParam(v, 'alpha', 1))
  if (alpha <= 0.004) return
  const x0 = box.x + box.w * numParam(v, 'x', 0.08)
  const full = box.w * clamp(numParam(v, 'width', 0.62), 0.01, 1)
  const h = box.h * clamp(numParam(v, 'height', 0.052), 0.002, 1)
  const cy = box.y + box.h * numParam(v, 'y', 0.72)
  const grow = easeOutCubic(phase(item, v, 'inSec', 0.13))
  if (grow <= 0.004) return
  const dir = strParam(v, 'dir', 'ltr')
  const w = full * grow
  const left = dir === 'rtl' ? x0 + full - w : dir === 'center' ? x0 + (full - w) / 2 : x0
  const skew = (numParam(v, 'skew', 0) * Math.PI) / 180
  ctx.save()
  ctx.beginPath()
  ctx.rect(box.x, box.y, box.w, box.h)
  ctx.clip()
  ctx.globalAlpha = alpha
  ctx.fillStyle = rgba(strParam(v, 'color', '#111111'), 1)
  const dx = Math.tan(skew) * h
  ctx.beginPath()
  ctx.moveTo(left + dx, cy - h / 2)
  ctx.lineTo(left + w + dx, cy - h / 2)
  ctx.lineTo(left + w, cy + h / 2)
  ctx.lineTo(left, cy + h / 2)
  ctx.closePath()
  ctx.fill()
  const raw = strParam(v, 'text', '').trim()
  if (raw) {
    const t = (item.time ?? 0) - numParam(v, 'delay', 0) - numParam(v, 'textDelay', 0.08)
    const show = clamp01(t / Math.max(0.02, numParam(v, 'inSec', 0.13)))
    if (show > 0.004) {
      ctx.globalAlpha = alpha * show
      // 条上的字不能比条长（条是按 width 给的，字超出去就被裁成半个字）。
      // fitOne 里已经把 ctx.font 设好了，这里不需要再拿字号回来
      fitOne(ctx, raw, h * clamp(numParam(v, 'textSize', 0.62), 0.1, 1), 0.02, full * 0.92, strParam(v, 'font', 'sans'))
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = rgba(strParam(v, 'textColor', '#ffffff'), 1)
      // 文字只画在已经长出来的那一段里：条还没长到的地方先有字是最常见的「动画没对上」
      ctx.beginPath()
      ctx.rect(left, cy - h, Math.max(0, w), h * 2)
      ctx.clip()
      ctx.fillText(raw, x0 + full / 2, cy)
    }
  }
  ctx.restore()
}

// ── ⑫ 数字滚动替换 ──────────────────────────────────────────────────

/**
 * 300 → 381：从个位往前逐位替换，换到的那一位盖一块强调色块、数字反白，没换的留原色块。
 *
 * 按「位」而不是按整串做，是因为参考片里 300 的那个 3 一直没动 —— 只有变了的位才换块，
 * 整串一起换就成了「切一张新图」。
 */
function odometer(_work: HTMLCanvasElement, ctx: CanvasRenderingContext2D, box: Box, item: FxItem, v: MotionValues): void {
  const from = [...strParam(v, 'from', '300').trim()]
  const to = [...strParam(v, 'to', '381').trim()]
  if (!from.length && !to.length) return
  const len = Math.max(from.length, to.length)
  // 右对齐补位：381 和 1200 比的时候个位要对上个位
  const padLeft = (arr: string[]): string[] => Array.from({ length: len }, (_, i) => arr[i - (len - arr.length)] ?? '')
  const a = padLeft(from)
  const b = padLeft(to)
  const track = numParam(v, 'track', 0.02)
  const step = Math.max(0.02, numParam(v, 'step', 0.25))
  const t = (item.time ?? 0) - numParam(v, 'delay', 0.3)
  const cx = box.x + box.w * numParam(v, 'x', 0.5)
  const cy = box.y + box.h * numParam(v, 'y', 0.56)
  ctx.save()
  ctx.beginPath()
  ctx.rect(box.x, box.y, box.w, box.h)
  ctx.clip()
  // 数位块比字还宽（带内边距），所以按 0.72 收 —— 「四年 → 两年」这种带单位的也放得下
  const size = fitOne(ctx, b.join('') || a.join(''), box.h * clamp(numParam(v, 'size', 0.13), 0.01, 1), track, box.w * 0.72, strParam(v, 'font', 'sans'))
  const pad = size * clamp(numParam(v, 'pad', 0.1), 0, 1)
  ctx.font = fontString({ family: strParam(v, 'font', 'sans'), size, weight: 900 })
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const widths = Array.from({ length: len }, (_, i) => ctx.measureText(b[i] || a[i] || '0').width + pad * 2)
  const total = widths.reduce((sum, w) => sum + w, 0) + track * size * Math.max(0, len - 1)
  let x = cx - total / 2
  const boxH = size * 1.3 + pad
  for (let i = 0; i < len; i += 1) {
    // 从个位（最右）往前换：第 i 位的轮次 = len-1-i
    const turn = len - 1 - i
    const changed = a[i] !== b[i]
    const swapped = changed && t >= turn * step
    const digit = swapped ? b[i]! : a[i]!
    const w = widths[i]!
    if (digit) {
      ctx.fillStyle = rgba(swapped ? strParam(v, 'mark', '#d62828') : strParam(v, 'color', '#141414'), 1)
      ctx.fillRect(x, cy - boxH / 2, w, boxH)
      ctx.fillStyle = rgba(strParam(v, 'textColor', '#ffffff'), 1)
      ctx.fillText(digit, x + w / 2, cy)
    }
    x += w + track * size
  }
  ctx.restore()
}

// ── ⑬ 重音抖动 ──────────────────────────────────────────────────────

/**
 * 每几帧换一下缩放 / 角度 / 位置的抖动。
 *
 * **参考片里其实没有这个**。当初加它，是因为场景检测在 NVIDIA 那条的 0.60–1.13 秒、
 * 13.75–14.21 秒报了一串「每 4 帧一个切点」，读成了频闪。逐帧看下来那两段是：
 * 一记连续的竖向甩镜（电脑和云冲出画面上沿、镜头穿过天空、草地升上来），
 * 和手机从下方大特写升起落位 —— 都是 15fps 一拍二放在 30 的容器里，每张画面停两帧，
 * 快速运动时相邻两张差很多，检测就当成了切点。衔接两段请用 fx-reel-whip。
 *
 * 这个效果留着给「就想要一下抖动重音」的场合，默认流程（plan_reel_style）不会排它。
 */
function flicker(
  work: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  box: Box,
  item: FxItem,
  v: MotionValues,
  tools: ReelTools
): void {
  const every = Math.max(1, Math.round(numParam(v, 'every', 4)))
  const times = Math.max(1, Math.round(numParam(v, 'times', 4)))
  const frameSec = (item as { frameSec?: number }).frameSec || 1 / 30
  const t = (item.time ?? 0) - numParam(v, 'delay', 0)
  if (t < 0) return
  const frame = Math.floor(t / frameSec)
  const step = Math.floor(frame / every)
  if (step >= times) return
  const src = tools.snapshot('reel-flicker', work)
  if (!src) return
  // 每一闪一组固定的伪随机量（按 step 算，不用 Math.random —— 随机数每帧都变，一闪之内也会抖）
  const rnd = (salt: number): number => {
    const x = Math.sin((step + 1) * 12.9898 + salt * 78.233) * 43758.5453
    return (x - Math.floor(x)) * 2 - 1
  }
  const zoom = 1 + Math.abs(rnd(1)) * numParam(v, 'zoom', 0.22)
  const rot = rnd(2) * numParam(v, 'rot', 6)
  const dx = rnd(3) * box.w * numParam(v, 'shift', 0.05)
  const dy = rnd(4) * box.h * numParam(v, 'shift', 0.05)
  const blur = px1080(numParam(v, 'blur', 6), box) * Math.abs(rnd(5))
  const cx = box.x + box.w / 2
  const cy = box.y + box.h / 2
  ctx.save()
  ctx.clearRect(box.x, box.y, box.w, box.h)
  if (blur > 0.3) ctx.filter = `blur(${blur.toFixed(2)}px)`
  ctx.translate(cx + dx, cy + dy)
  ctx.rotate((rot * Math.PI) / 180)
  ctx.scale(zoom, zoom)
  ctx.translate(-cx, -cy)
  ctx.drawImage(src, 0, 0)
  ctx.filter = 'none'
  ctx.restore()
  const dark = clamp01(numParam(v, 'dark', 0))
  // 奇数闪压暗：频闪里掺一点明暗变化，比纯几何抖动更像「切」
  if (dark > 0.004 && step % 2 === 1) {
    ctx.save()
    ctx.globalCompositeOperation = 'source-atop'
    ctx.fillStyle = rgba('#000000', dark)
    ctx.fillRect(box.x, box.y, box.w, box.h)
    ctx.restore()
  }
}

// ── ⑯ 聚焦推近 ──────────────────────────────────────────────────────

/** 三次贝塞尔缓动：x 是时间、y 是进度（和 AE 速度曲线 / CSS cubic-bezier 同一个口径），二分反解 */
function bezierEase(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const cx = 3 * x1
  const bx = 3 * (x2 - x1) - cx
  const ax = 1 - cx - bx
  const cy = 3 * y1
  const by = 3 * (y2 - y1) - cy
  const ay = 1 - cy - by
  const X = (t: number): number => ((ax * t + bx) * t + cx) * t
  const Y = (t: number): number => ((ay * t + by) * t + cy) * t
  return (x: number): number => {
    const u = clamp01(x)
    if (u <= 0 || u >= 1) return u
    let lo = 0
    let hi = 1
    for (let i = 0; i < 24; i += 1) {
      const mid = (lo + hi) / 2
      if (X(mid) < u) lo = mid
      else hi = mid
    }
    return Y((lo + hi) / 2)
  }
}

/**
 * 和 resources/mg/kit/reel.js 的 FOCUS_EASES 同一组曲线（场景模板和实拍补层看起来要一样）。
 * snap：第 1 张画面只走 8%、峰速在 14% 处、一半时间走完 85% —— 教程说的「起步很快、收尾很慢」。
 */
const FOCUS_EASE: Record<string, (x: number) => number> = {
  snap: bezierEase(0.2, 0, 0.1, 1),
  open: bezierEase(0.1, 0.5, 0.1, 1),
  smooth: bezierEase(0.33, 0, 0.35, 1),
  linear: clamp01
}

/** 镜头状态：看向哪（相对画框中心的像素偏移）、缩放、转角 */
type FocusCam = { lx: number; ly: number; s: number; r: number }

/**
 * 画面不露边：转了角度要多推一点才盖得住，看向的偏移不能超过推出来的余量。
 * 推得不够大、焦点又贴着画框边时，镜头只能挪到边为止（宁可没拉到正中，也不露出下一层轨道）。
 */
function fitFocus(box: Box, c: FocusCam): FocusCam {
  const a = Math.abs((c.r * Math.PI) / 180)
  const cos = Math.cos(a)
  const sin = Math.sin(a)
  const hw = box.w / 2
  const hh = box.h / 2
  const s = Math.max(c.s, (cos * hw + sin * hh) / hw, (sin * hw + cos * hh) / hh)
  const ex = Math.max(0, hw - (cos * hw + sin * hh) / s)
  const ey = Math.max(0, hh - (sin * hw + cos * hh) / s)
  return { lx: clamp(c.lx, -ex, ex), ly: clamp(c.ly, -ey, ey), s, r: c.r }
}

/**
 * 某一刻的镜头：起点 → 第一拍（delay 出发）→ 第二拍（at2 出发）。
 * 动作是叠上去的（每拍只加「比上一拍多走多少」），两拍重叠时各走各的 —— 和 AE 里一串 Null 一样。
 */
function focusCamAt(box: Box, v: MotionValues, t: number): FocusCam {
  const cx = box.x + box.w / 2
  const cy = box.y + box.h / 2
  const ease = FOCUS_EASE[strParam(v, 'ease', 'snap')] ?? FOCUS_EASE.snap!
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.85))
  const amt = clamp01(numParam(v, 'center', 0.6))
  // 焦点落在「本来的位置往中心拉 amt」那里：屏幕 = 中心 + R(r)·s·(p − 中心 − 看向) 反解出看向
  const goal = (fx: number, fy: number, z: number, rot: number): FocusCam => {
    const px = box.x + clamp01(fx) * box.w
    const py = box.y + clamp01(fy) * box.h
    const vx = lerp(px, cx, amt) - cx
    const vy = lerp(py, cy, amt) - cy
    const a = (-rot * Math.PI) / 180
    return {
      lx: px - cx - (vx * Math.cos(a) - vy * Math.sin(a)) / z,
      ly: py - cy - (vx * Math.sin(a) + vy * Math.cos(a)) / z,
      s: z,
      r: rot
    }
  }
  const x1 = numParam(v, 'x', 0.5)
  const y1 = numParam(v, 'y', 0.42)
  const beats: Array<{ at: number; to: FocusCam }> = [
    { at: numParam(v, 'delay', 0), to: goal(x1, y1, Math.max(1, numParam(v, 'zoom', 1.14)), numParam(v, 'rot', 0)) }
  ]
  const at2 = numParam(v, 'at2', 0)
  if (at2 > 0) {
    const x2 = numParam(v, 'x2', -1)
    const y2 = numParam(v, 'y2', -1)
    beats.push({
      at: at2,
      to: goal(x2 < 0 ? x1 : x2, y2 < 0 ? y1 : y2, Math.max(1, numParam(v, 'zoom2', 1.26)), numParam(v, 'rot2', 0))
    })
  }
  let prev: FocusCam = { lx: 0, ly: 0, s: Math.max(1, numParam(v, 'from', 1)), r: 0 }
  let lx = prev.lx
  let ly = prev.ly
  let lz = Math.log(prev.s)
  let r = prev.r
  for (const b of beats) {
    const e = t <= b.at ? 0 : ease((t - b.at) / inSec)
    lx += (b.to.lx - prev.lx) * e
    ly += (b.to.ly - prev.ly) * e
    lz += (Math.log(b.to.s) - Math.log(prev.s)) * e
    r += (b.to.r - prev.r) * e
    prev = b.to
  }
  const s = Math.exp(lz) * Math.max(0.5, 1 + numParam(v, 'drift', 0.012) * Math.max(0, t))
  const wig = numParam(v, 'wiggle', 0)
  if (wig > 0) {
    // AE 的 wiggle(频率, 振幅)：两个不成倍数的正弦叠起来，平滑、同一时刻永远同一个值
    const amp = px1080(wig, box) / s
    const ph = Math.PI * 2 * numParam(v, 'wiggleHz', 1) * t
    lx += amp * (0.6 * Math.sin(ph + 1.3) + 0.4 * Math.sin(ph * 1.73 + 4.1))
    ly += amp * (0.6 * Math.sin(ph * 0.91 + 2.2) + 0.4 * Math.sin(ph * 1.37 + 5.7))
  }
  return fitFocus(box, { lx, ly, s, r })
}

function drawFocus(ctx: CanvasRenderingContext2D, src: HTMLCanvasElement, box: Box, c: FocusCam): void {
  const cx = box.x + box.w / 2
  const cy = box.y + box.h / 2
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate((c.r * Math.PI) / 180)
  ctx.scale(c.s, c.s)
  ctx.translate(-cx - c.lx, -cy - c.ly)
  ctx.drawImage(src, 0, 0)
  ctx.restore()
}

/**
 * 聚焦推近：整层（底 + 已经叠上去的字和高亮）跟着镜头推 / 挪 / 转。
 * 动得快的那几张带运动模糊：这一张到下一张走了多远，就在这段路上叠几张（底下垫着不动的那张，
 * 挪开的几张盖不到的边上保留它，不会糊出一条透明边）。
 */
function focusPush(
  work: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  box: Box,
  item: FxItem,
  v: MotionValues,
  tools: ReelTools
): void {
  const koma = Math.round(numParam(v, 'koma', 0))
  const raw = item.time ?? 0
  const t = koma > 0 ? Math.floor(raw * koma + 1e-6) / koma : raw
  const frameSec = koma > 0 ? 1 / koma : (item as { frameSec?: number }).frameSec || 1 / 30
  const c = focusCamAt(box, v, t)
  const n = focusCamAt(box, v, t + frameSec)
  const still = (q: FocusCam): boolean => Math.abs(q.s - 1) < 0.0005 && Math.abs(q.lx) < 0.3 && Math.abs(q.ly) < 0.3 && Math.abs(q.r) < 0.02
  if (still(c) && still(n)) return
  const src = tools.snapshot('reel-focus', work)
  if (!src) return
  ctx.save()
  ctx.beginPath()
  ctx.rect(box.x, box.y, box.w, box.h)
  ctx.clip()
  ctx.clearRect(box.x, box.y, box.w, box.h)
  drawFocus(ctx, src, box, c)
  const shutter = numParam(v, 'blur', 0.5)
  const half = Math.max(box.w, box.h) / 2
  const moved =
    Math.hypot((n.lx - c.lx) * c.s, (n.ly - c.ly) * c.s) + Math.abs(n.s / c.s - 1) * half + Math.abs(((n.r - c.r) * Math.PI) / 180) * half
  if (shutter > 0 && moved * shutter > 1.5) {
    const samples = 6
    for (let i = 0; i < samples; i += 1) {
      const f = (i / (samples - 1) - 0.5) * shutter
      ctx.globalAlpha = 1 / (i + 2)
      drawFocus(
        ctx,
        src,
        box,
        fitFocus(box, {
          lx: c.lx + (n.lx - c.lx) * f,
          ly: c.ly + (n.ly - c.ly) * f,
          s: c.s * (n.s / c.s) ** f,
          r: c.r + (n.r - c.r) * f
        })
      )
    }
    ctx.globalAlpha = 1
  }
  ctx.restore()
}

// ── ⑮ 甩镜进出 ──────────────────────────────────────────────────────

/** 甩镜方向 = 画面往哪走。向量是「甩进来那一刻画面被推开的方向」（up：画面一开始在下面） */
const WHIP_DIRS: Record<string, { x: number; y: number }> = {
  up: { x: 0, y: 1 },
  down: { x: 0, y: -1 },
  left: { x: 1, y: 0 },
  right: { x: -1, y: 0 }
}

/** 甩镜要两张临时画布（补边后的整帧 / 拖影源），按尺寸缓存，不每帧新建 */
const whipBufs = new Map<string, HTMLCanvasElement>()
function whipBuf(slot: string, w: number, h: number): HTMLCanvasElement | null {
  const key = `${slot}:${w}x${h}`
  let c = whipBufs.get(key)
  if (!c) {
    if (typeof document === 'undefined') return null
    c = document.createElement('canvas')
    c.width = w
    c.height = h
    whipBufs.set(key, c)
  }
  return c
}

/**
 * 甩镜：画面带拖影甩进来（先快后慢地落位）/ 甩出去（ease-in 加速离开）。
 *
 * 对应参考片开场 0.4–1.3 秒那一下：电脑和云一起加速冲出画面上沿（甩出），
 * 镜头穿过一整片天空，草地和标题从下面升上来落位（甩进）。是**镜头运动**，不是转场效果 ——
 * 两段各自加一个（上一段 out、这一段 in，方向一样），中间照样硬切。
 *
 * 拖影是沿运动方向叠 8 张取平均（running average）：ctx.filter 的 blur 是各向同性的高斯，
 * 糊成一团，出不来那种纵向拉丝。推开后露出的空当默认镜像补边 —— 镜像拼接没有接缝，
 * 看起来就是镜头穿过一整片画面，而不是一块图片被拖走、后面露出黑底。
 */
function whip(work: HTMLCanvasElement, ctx: CanvasRenderingContext2D, box: Box, item: FxItem, v: MotionValues, tools: ReelTools): void {
  const mode = strParam(v, 'mode', 'in')
  const u = WHIP_DIRS[strParam(v, 'dir', 'up')] ?? WHIP_DIRS.up!
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.8))
  const outSec = Math.max(0.05, numParam(v, 'outSec', 0.3))
  const dist = numParam(v, 'dist', 1.15)
  const koma = Math.round(numParam(v, 'koma', 0))
  const raw = item.time ?? 0
  const t = koma > 0 ? Math.floor(raw * koma + 1e-6) / koma : raw
  const dur = Math.max(0.05, item.duration ?? inSec)
  const frameSec = koma > 0 ? 1 / koma : (item as { frameSec?: number }).frameSec || 1 / 30
  const offAt = (tt: number): number => {
    let off = 0
    // 三次方减速（不用 expo：expo 三成时间走完九成路，出图上 0.3 秒就落位了，参考片里要走二十来帧）
    if ((mode === 'in' || mode === 'inout') && tt < inSec) off += (1 - easeOutCubic(tt / inSec)) * dist
    if (mode === 'out' || mode === 'inout') {
      const r = dur - tt
      if (r < outSec) off -= clamp01(1 - r / outSec) ** 3 * dist * 0.8
    }
    return off
  }
  const off = offAt(t)
  const vel = Math.abs(offAt(t + frameSec) - off)
  if (Math.abs(off) < 0.0005 && vel < 0.0005) return
  const src = tools.snapshot('reel-whip', work)
  if (!src) return
  const axis = u.y !== 0 ? box.h : box.w
  const ox = u.x * off * box.w
  const oy = u.y * off * box.h
  // ① 推开 + 补边，画到一张整帧大小的临时画布上
  const frame = whipBuf('frame', work.width, work.height)
  if (!frame) return
  const f = frame.getContext('2d')
  if (!f) return
  f.setTransform(1, 0, 0, 1, 0, 0)
  f.globalAlpha = 1
  f.globalCompositeOperation = 'source-over'
  f.clearRect(0, 0, frame.width, frame.height)
  const tile = (dx: number, dy: number, flipX: boolean, flipY: boolean): void => {
    f.save()
    f.translate(box.x + dx + (flipX ? box.w : 0), box.y + dy + (flipY ? box.h : 0))
    f.scale(flipX ? -1 : 1, flipY ? -1 : 1)
    f.drawImage(src, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h)
    f.restore()
  }
  tile(ox, oy, false, false)
  if (strParam(v, 'fill', 'mirror') === 'mirror') {
    if (u.y !== 0) {
      tile(ox, oy - box.h, false, true)
      tile(ox, oy + box.h, false, true)
    } else {
      tile(ox - box.w, oy, true, false)
      tile(ox + box.w, oy, true, false)
    }
  }
  // ② 拖影：这一张画面期间走了多远就拖多长（上限画面的 30%）
  const len = Math.min(axis * 0.3, vel * axis * numParam(v, 'smear', 0.9))
  ctx.save()
  ctx.beginPath()
  ctx.rect(box.x, box.y, box.w, box.h)
  ctx.clip()
  ctx.clearRect(box.x, box.y, box.w, box.h)
  if (len < 1.5) {
    ctx.drawImage(frame, 0, 0)
  } else {
    const n = 8
    for (let i = 0; i < n; i += 1) {
      const k = i / (n - 1) - 0.5
      ctx.globalAlpha = 1 / (i + 1)
      ctx.drawImage(frame, u.x * len * k, u.y * len * k)
    }
  }
  ctx.restore()
}

// ── ⑭ 分层视差 ──────────────────────────────────────────────────────

/**
 * 同一组镜头运动，按「这一层有多近」给不同的倍率 —— 旋钮版的父子关系。
 *
 * 真正的父子（底带着物件、物件带着字）要在一个合成里做，时间线上的效果各自只认识自己那一层。
 * 能做到的是：**每一层都用同一组镜头参数，但乘以自己的远近倍率**，底 ×0.35、中景 ×1、
 * 前景 ×1.7。三层叠起来看就是视差。层序不用手填，`layerIndex`（引擎按轨道传的）越大越近。
 *
 * 这一招和真正的父子差在哪：物件不会跟着底的旋转走（各自独立），底遮不住前景
 * （遮挡要靠真的分层合成）。要「前景云遮住中景物件」这种，用 make_reel_scene 的场景模板。
 */
function parallax(
  work: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  box: Box,
  item: FxItem,
  v: MotionValues,
  tools: ReelTools
): void {
  const dur = Math.max(0.1, item.duration ?? 0)
  const p = clamp01((item.time ?? 0) / dur)
  const mode = strParam(v, 'depth', 'auto')
  const bgRate = numParam(v, 'bgRate', 0.35)
  const fgRate = numParam(v, 'fgRate', 1.7)
  const layer = (item as { layerIndex?: number }).layerIndex ?? 1
  const rate =
    mode === 'bg' ? bgRate : mode === 'mid' ? 1 : mode === 'fg' ? fgRate : layer <= 0 ? bgRate : layer === 1 ? 1 : fgRate
  const push = numParam(v, 'push', 0.05) * rate
  const panX = numParam(v, 'panX', 0) * rate
  const panY = numParam(v, 'panY', -0.012) * rate
  const spin = numParam(v, 'spin', 0)
  const fade = clamp01(numParam(v, 'fade', 1))
  // 匀速（不加缓动）：实测参考片的慢推是线性的，加了 ease 会在镜头头尾看出「起步和刹车」
  const scale = 1 + push * p
  const dx = box.w * panX * p
  const dy = box.h * panY * p
  const rot = spin * p
  if (Math.abs(scale - 1) < 0.0005 && Math.abs(dx) < 0.3 && Math.abs(dy) < 0.3 && Math.abs(rot) < 0.02 && fade >= 0.999) return
  const src = tools.snapshot('reel-parallax', work)
  if (!src) return
  const cx = box.x + box.w / 2
  const cy = box.y + box.h / 2
  ctx.save()
  ctx.clearRect(box.x, box.y, box.w, box.h)
  ctx.globalAlpha = lerp(1, fade, p)
  ctx.translate(cx + dx, cy + dy)
  ctx.rotate((rot * Math.PI) / 180)
  ctx.scale(scale, scale)
  ctx.translate(-cx, -cy)
  ctx.drawImage(src, 0, 0)
  ctx.restore()
}

// ── 入口 ────────────────────────────────────────────────────────────

/** work 阶段：按效果条顺序逐个改写本层画面 */
export function applyReelWork(
  work: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  box: Box,
  effects: FxItem[],
  tools: ReelTools
): void {
  for (const item of effects) {
    if (!REEL_IDS.has(item.id)) continue
    const v = tools.values(item)
    ctx.save()
    try {
      withPaintObjects(ctx,v,(surface,at)=>{
        const ctx=surface
        const timed=at==null?item:{...item,time:at,progress:at/Math.max(.001,item.duration??1)}
        if (timed.id === 'fx-reel-mono') monoBase(work, ctx, box, v)
        else if (timed.id === 'fx-reel-burst') radialBurst(work, ctx, box, timed, v)
        else if (timed.id === 'fx-reel-ripple') paperRipple(work, ctx, box, timed, v)
        else if (timed.id === 'fx-reel-cutout') cutoutSticker(work, ctx, box, timed, v, tools)
        else if (timed.id === 'fx-reel-blurrise') blurRise(work, ctx, box, timed, v, tools)
        else if (timed.id === 'fx-reel-wire') wireEcho(work, ctx, box, v, tools)
        else if (timed.id === 'fx-reel-stamps') stampGrid(work, ctx, box, timed, v, tools)
        else if (timed.id === 'fx-reel-ghost') ghostWall(work, ctx, box, timed, v)
        else if (timed.id === 'fx-reel-engrave') engraveText(work, ctx, box, timed, v)
        else if (timed.id === 'fx-reel-marker') markerHighlight(work, ctx, box, timed, v)
        else if (timed.id === 'fx-reel-barwipe') barWipe(work, ctx, box, timed, v)
        else if (timed.id === 'fx-reel-odometer') odometer(work, ctx, box, timed, v)
        else if (timed.id === 'fx-reel-flicker') flicker(work, ctx, box, timed, v, tools)
        else if (timed.id === 'fx-reel-parallax') parallax(work, ctx, box, timed, v, tools)
        else if (timed.id === 'fx-reel-whip') whip(work, ctx, box, timed, v, tools)
        else if (timed.id === 'fx-reel-focus') focusPush(work, ctx, box, timed, v, tools)
      },item.time??0)
    } finally {
      ctx.restore()
    }
  }
}

// ── 面板缩略图 ──────────────────────────────────────────────────────

function thumbFigure(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, alpha = 1): void {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(x, y - s * 0.4, s * 0.17, s * 0.19, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillRect(x - s * 0.2, y - s * 0.16, s * 0.4, s * 0.52)
  ctx.restore()
}

export function paintReelThumb(ctx: CanvasRenderingContext2D, id: string, width: number, height: number): boolean {
  if (!REEL_IDS.has(id)) return false
  const cx = width / 2
  const cy = height / 2
  const s = Math.min(width, height)
  ctx.save()
  ctx.fillStyle = '#e8e5de'
  ctx.fillRect(0, 0, width, height)
  if (id === 'fx-reel-mono') {
    ctx.fillStyle = '#9a9a9a'
    ctx.fillRect(0, 0, width / 2, height)
    ctx.fillStyle = '#d62828'
    ctx.fillRect(width / 2, 0, width / 2, height)
    ctx.fillStyle = '#2a2a2a'
    ctx.fillRect(width * 0.18, height * 0.44, width * 0.64, height * 0.12)
  } else if (id === 'fx-reel-burst') {
    ctx.fillStyle = '#5e0b10'
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = 'rgba(0,0,0,0.3)'
    for (let i = 0; i < 11; i += 1) {
      const a = (i / 11) * Math.PI * 2
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.lineTo(cx + Math.cos(a) * s, cy + Math.sin(a) * s)
      ctx.lineTo(cx + Math.cos(a + 0.28) * s, cy + Math.sin(a + 0.28) * s)
      ctx.closePath()
      ctx.fill()
    }
  } else if (id === 'fx-reel-ripple') {
    for (let i = 6; i >= 0; i -= 1) {
      ctx.fillStyle = i % 2 ? '#f2efe9' : '#c1121f'
      ctx.beginPath()
      ctx.arc(cx, cy, (s * 0.52 * (i + 1)) / 7, 0, Math.PI * 2)
      ctx.fill()
    }
  } else if (id === 'fx-reel-cutout') {
    ctx.fillStyle = 'rgba(18,18,18,0.5)'
    thumbFigure(ctx, cx + s * 0.05, cy + s * 0.06, s * 0.7, '#121212', 0.5)
    thumbFigure(ctx, cx, cy, s * 0.78, '#ffffff', 1)
    thumbFigure(ctx, cx, cy, s * 0.7, '#3a3a3a', 1)
  } else if (id === 'fx-reel-blurrise') {
    thumbFigure(ctx, cx, cy + s * 0.22, s * 0.6, '#9aa0a6', 0.3)
    thumbFigure(ctx, cx, cy + s * 0.1, s * 0.68, '#6b7177', 0.6)
    thumbFigure(ctx, cx, cy, s * 0.74, '#2a2e33', 1)
  } else if (id === 'fx-reel-wire') {
    ctx.fillStyle = '#2b2b2b'
    ctx.fillRect(0, 0, width, height)
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'
    ctx.lineWidth = Math.max(1, s * 0.012)
    for (const d of [0.16, 0.09]) {
      ctx.beginPath()
      ctx.rect(cx - s * 0.22 + s * d, cy - s * 0.16 + s * d * 0.6, s * 0.44, s * 0.32)
      ctx.stroke()
    }
    ctx.fillStyle = '#f2f2f2'
    ctx.fillRect(cx - s * 0.22, cy - s * 0.16, s * 0.44, s * 0.32)
  } else if (id === 'fx-reel-stamps') {
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < 3; c += 1) {
        const w = width / 3.6
        const h = height / 2.8
        const x = width * (0.08 + c * 0.3)
        const y = height * (0.16 + r * 0.38)
        ctx.fillStyle = 'rgba(27,27,27,0.3)'
        ctx.fillRect(x + 2, y + 2, w, h)
        ctx.fillStyle = '#fbfaf6'
        ctx.fillRect(x, y, w, h)
        ctx.fillStyle = '#7d8591'
        ctx.fillRect(x + w * 0.14, y + h * 0.16, w * 0.72, h * 0.68)
      }
    }
  } else if (id === 'fx-reel-ghost') {
    ctx.fillStyle = '#17171a'
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = 'rgba(255,255,255,0.1)'
    ctx.font = `800 ${Math.round(s * 0.22)}px sans-serif`
    ctx.textBaseline = 'middle'
    for (let r = 0; r < 5; r += 1) ctx.fillText('WORD WORD', -s * 0.1 + (r % 2) * s * 0.16, height * (0.14 + r * 0.18))
    ctx.fillStyle = '#ffffff'
    ctx.font = `800 ${Math.round(s * 0.16)}px sans-serif`
    ctx.textAlign = 'center'
    ctx.fillText('WORD', cx, cy)
  } else if (id === 'fx-reel-engrave') {
    ctx.fillStyle = '#d9d5cc'
    ctx.fillRect(0, 0, width, height)
    ctx.font = `800 ${Math.round(s * 0.24)}px sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = 'rgba(29,27,24,0.5)'
    ctx.fillText('WALL', cx + s * 0.02, cy + s * 0.024)
    ctx.fillStyle = '#6e6a63'
    ctx.fillText('WALL', cx, cy)
  } else if (id === 'fx-reel-marker') {
    ctx.font = `800 ${Math.round(s * 0.2)}px sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#141414'
    ctx.fillText('SELL', cx - s * 0.24, cy)
    ctx.fillStyle = '#d62828'
    ctx.fillRect(cx - s * 0.02, cy - s * 0.14, s * 0.5, s * 0.28)
    ctx.fillStyle = '#ffffff'
    ctx.fillText('HARD', cx + s * 0.23, cy)
  } else if (id === 'fx-reel-barwipe') {
    ctx.fillStyle = '#111111'
    ctx.fillRect(width * 0.1, height * 0.46, width * 0.52, height * 0.14)
    ctx.fillStyle = '#ffffff'
    ctx.font = `800 ${Math.round(s * 0.1)}px sans-serif`
    ctx.textBaseline = 'middle'
    ctx.fillText('TEXT', width * 0.16, height * 0.53)
  } else if (id === 'fx-reel-whip') {
    ctx.fillStyle = '#4aa8c8'
    ctx.fillRect(0, 0, width, height)
    // 一块往上甩的画面 + 纵向拖影
    for (let i = 0; i < 6; i += 1) {
      ctx.globalAlpha = 0.12 + i * 0.12
      ctx.fillStyle = '#f2f2f2'
      ctx.fillRect(cx - s * 0.2, cy - s * 0.1 + (5 - i) * s * 0.05, s * 0.4, s * 0.3)
    }
    ctx.globalAlpha = 1
    ctx.fillStyle = '#e8362c'
    ctx.beginPath()
    ctx.moveTo(cx, cy - s * 0.42)
    ctx.lineTo(cx - s * 0.1, cy - s * 0.28)
    ctx.lineTo(cx + s * 0.1, cy - s * 0.28)
    ctx.closePath()
    ctx.fill()
  } else if (id === 'fx-reel-flicker') {
    ctx.fillStyle = '#17171a'
    ctx.fillRect(0, 0, width, height)
    for (let i = 0; i < 3; i += 1) {
      ctx.save()
      ctx.globalAlpha = 0.3 + i * 0.3
      ctx.translate(cx, cy)
      ctx.rotate(((i - 1) * 7 * Math.PI) / 180)
      ctx.scale(1 + i * 0.12, 1 + i * 0.12)
      ctx.fillStyle = '#e2e8f0'
      ctx.fillRect(-s * 0.2, -s * 0.26, s * 0.4, s * 0.52)
      ctx.restore()
    }
  } else if (id === 'fx-reel-parallax') {
    ctx.fillStyle = '#1b2430'
    ctx.fillRect(0, 0, width, height)
    // 三层各走一段，层间速度差就是视差
    const rows: Array<[number, number, string]> = [
      [0.22, 0.1, '#3f5468'],
      [0.46, 0.26, '#6b86a3'],
      [0.7, 0.5, '#e8eef5']
    ]
    for (const [y, off, color] of rows) {
      ctx.fillStyle = color
      ctx.fillRect(width * 0.1 + width * off * 0.5, height * y, width * 0.34, height * 0.1)
    }
  } else if (id === 'fx-reel-focus') {
    // 一大一小两个取景框：镜头从整幅推到重点上
    ctx.fillStyle = '#3c6e8f'
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = '#f2c230'
    ctx.beginPath()
    ctx.arc(cx + s * 0.12, cy - s * 0.04, s * 0.12, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = Math.max(1, s * 0.03)
    const corner = (x: number, y: number, w: number, h: number): void => {
      const k = Math.min(w, h) * 0.28
      ctx.beginPath()
      for (const [px, py, dx, dy] of [
        [x, y, 1, 1],
        [x + w, y, -1, 1],
        [x, y + h, 1, -1],
        [x + w, y + h, -1, -1]
      ] as Array<[number, number, number, number]>) {
        ctx.moveTo(px + dx * k, py)
        ctx.lineTo(px, py)
        ctx.lineTo(px, py + dy * k)
      }
      ctx.stroke()
    }
    ctx.globalAlpha = 0.45
    corner(width * 0.1, height * 0.12, width * 0.8, height * 0.76)
    ctx.globalAlpha = 1
    corner(cx + s * 0.12 - s * 0.24, cy - s * 0.04 - s * 0.2, s * 0.48, s * 0.4)
  } else if (id === 'fx-reel-odometer') {
    ctx.font = `900 ${Math.round(s * 0.22)}px sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const digits: Array<[string, string]> = [['3', '#141414'], ['8', '#d62828'], ['1', '#d62828']]
    digits.forEach(([ch, color], i) => {
      const w = s * 0.2
      const x = cx + (i - 1) * w * 1.08
      ctx.fillStyle = color
      ctx.fillRect(x - w / 2, cy - s * 0.16, w, s * 0.32)
      ctx.fillStyle = '#ffffff'
      ctx.fillText(ch, x, cy)
    })
  }
  ctx.restore()
  return true
}
