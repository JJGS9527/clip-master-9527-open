import { withPaintObjects } from './paintObjects'
/**
 * 视频效果「人像排版」分类（fx-eb2-*）：口播排版，照竖屏口播排版参考图（168 张）做的版式。
 * 都在 work 阶段改写本层画面（预览与导出同一条管线）。人像按人脸框（AppliedEffect.face，没有就从抠像 alpha 找头 / 按口播构图猜）取景；
 * 本层是抠像（透明底人像）时人物直接摆在版面上（带描边、头部出圈、压在字前），没抠像时退成人像窗口，并在日志里提示先抠像。
 * 「画面」位（img / img2 / img3）是素材位：和效果重叠的图片 / 视频片段按轨道依次填进来；没有素材时用本画面虚化或配色渐变顶上。
 *
 * - fx-eb2-frame   外框标题版：彩色圆角外框 + 左上主副标题 + 上方画面窗 + 左下人物
 * - fx-eb2-avatar  圆头像标题版：圆形头像（抠像时头部出圈）+ 旁边主副标题 + 下方大画面窗
 * - fx-eb2-split   上下分屏：人物 / 画面上下各半（直线或斜切），接缝压一个标签
 * - fx-eb2-bands   三段条带：上中下（或左中右）三条画面，每条一个半透明巨字，讲到谁谁亮
 * - fx-eb2-slant   斜切三段：顶部文案 / 中间人物 / 底部画面，三条斜着滑进来
 * - fx-eb2-cutout  抠像描边换底：人物白色虚线 / 实线描边，换成科技暗底 / 点阵 / 纸纹 / 磨砂等背景
 * - fx-eb2-behind  巨字在人后：衬线白 / 奶油粗黑 / 金属金 / 半透明灰 / 空心 / 拉丝，横排 / 拆两边 / 竖排
 * - fx-eb2-ring    圆形环绕：圆形人像窗 + 关键词沿圆弧排（上 / 左下 / 右下），抠像时头部出圈
 * - fx-eb2-corners 四角巨字：人物缩进中间的窗，四个大字压在窗的四个角
 * - fx-eb2-tilt    透视卡：人物在一张侧转的立体卡里，另一侧竖排三张图卡
 * - fx-eb2-swap    窗口大小互换：人物窗和画面窗按时间轮流变大（大窗发光），顶部章节标题
 * - fx-eb2-torn    撕纸边窗：画面窗撕纸边 + 撕纸圆头像压在窗沿 + 章节大标题
 * - fx-eb2-magazine 杂志拼贴：灰蓝磨砂底 + 黑色粗衬线大字压在人后 + 五官特写三联条 + 小圆窗
 *
 * 声音不在效果里：配哪个音效写在音画搭配表里（效果 + add_sfx 一起落）。
 */

import { numParam, strParam, boolParam, type MotionParamDef, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import { previewLog } from './previewLog'
import {
  B,
  C,
  I,
  R,
  Sel as S,
  T,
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
  lerp,
  listOf,
  markup,
  pictOf,
  cover,
  plain,
  runWidth,
  sec,
  setFont,
  timeOf,
  tornPath,
  type Box,
  type Ctx,
  type FxItem,
  type Pict
} from './fxWgKit'

export type Eb2EffectDef = { id: string; name: string; category: 'eb2'; durationFrames: number; params: MotionParamDef[] }

export interface Eb2Tools {
  values: (item: FxItem) => MotionValues
  snapshot: (slot: string, work: HTMLCanvasElement) => HTMLCanvasElement | null
  image: (path: string) => CanvasImageSource | null
}

const TAU = Math.PI * 2

/** 背景（科技暗底那几种是参考图里出现最多的） */
export const BG_OPTS: Array<[string, string]> = [
  ['blur', '本画面虚化压暗'],
  ['tech', '暗色科技（漂浮几何）'],
  ['grid', '暗网格'],
  ['dots', '黑底点阵'],
  ['cream', '米白点阵'],
  ['kraft', '牛皮纸'],
  ['frost', '灰蓝磨砂'],
  ['metal', '灰色拉丝'],
  ['white', '白底'],
  ['color', '纯色'],
  ['broll', '素材画面（素材位 img，没有 = 本画面）'],
  ['halftone', '素材画面 + 彩色网点'],
  ['persp', '黑底透视网格 + 光束'],
  ['tunnel', '黑底蓝线方框隧道'],
  ['speed', '白底漫画集中线'],
  ['cement', '水泥灰纸'],
  ['dust', '黑色粉尘']
]

export const THEMES: Array<[string, string]> = [
  ['blue', '科技蓝'],
  ['green', '薄荷绿'],
  ['orange', '活力橙'],
  ['ink', '黑白']
]
export const THEME: Record<string, { main: string; sub: string; bg: string; soft: string }> = {
  blue: { main: '#1f5fbf', sub: '#2c4470', bg: '#eef3f9', soft: '#cfe0f5' },
  green: { main: '#18a05e', sub: '#24533b', bg: '#eef4ef', soft: '#cdebd9' },
  orange: { main: '#f07a1a', sub: '#7a3a0c', bg: '#fbf3ea', soft: '#fbdcc0' },
  ink: { main: '#141414', sub: '#4a4a4a', bg: '#f4f4f2', soft: '#dedede' }
}

export const IN_SEC = (def = 0.5): MotionParamDef => sec(R('inSec', '入场时长（0 = 直接出现）', 'anim', 0, 1.5, 0.01, def))

export const EB2_EFFECT_ASSETS: Eb2EffectDef[] = [
  {
    id: 'fx-eb2-frame',
    name: '外框标题版（彩色外框 + 主副标题 + 上方画面 + 人物）',
    category: 'eb2',
    durationFrames: 150,
    params: [
      T('title', '主标题', '主标题内容'),
      T('sub', '副标题', '副标题内容位置参考'),
      S('theme', '配色', 'look', 'blue', THEMES),
      I('img', '上方画面（素材位，没有 = 本画面虚化）'),
      S('person', '人物', 'look', 'corner', [
        ['corner', '左下角（抠像 = 人物压在窗上；没抠像 = 小窗）'],
        ['right', '右下角（抠像 = 人物压在窗右下角）'],
        ['none', '不放人物']
      ]),
      S('outline', '抠像人物描边', 'look', 'solid', [
        ['solid', '白色实线'],
        ['none', '不描边（柔投影）']
      ]),
      B('italic', '标题斜体', 'look', true),
      IN_SEC(0.55),
      C('frameColor', '外框和画面窗描边颜色（空 = 按配色）', ''),
      C('titleColor', '主标题颜色（空 = 按配色）', '')
    ]
  },
  {
    id: 'fx-eb2-avatar',
    name: '圆头像标题版（圆头像 + 主副标题 + 下方大画面）',
    category: 'eb2',
    durationFrames: 150,
    params: [
      T('title', '主标题', '主标题内容'),
      T('sub', '副标题', '副标题内容位置参考'),
      S('side', '头像位置', 'look', 'left', [
        ['left', '头像在左、标题在右'],
        ['right', '标题在左、头像在右']
      ]),
      C('ring', '头像描边', '#ffffff'),
      C('subColor', '副标题颜色', '#ffd23a'),
      I('img', '下方画面（素材位）'),
      S('bg', '背景', 'look', 'blur', BG_OPTS),
      C('bgColor', '纯色背景', '#14161c'),
      B('popHead', '抠像时头部冒出圆框', 'look', true),
      IN_SEC(0.55)
    ]
  },
  {
    id: 'fx-eb2-split',
    name: '上下分屏（人物 / 画面各半 + 接缝标签）',
    category: 'eb2',
    durationFrames: 150,
    params: [
      S('order', '上下顺序', 'look', 'personTop', [
        ['personTop', '人物在上、画面在下'],
        ['brollTop', '画面在上、人物在下']
      ]),
      R('ratio', '分界线位置（从上往下）', 'transform', 0.3, 0.7, 0.005, 0.5),
      S('cut', '分界', 'look', 'straight', [
        ['straight', '水平直线'],
        ['slant', '斜切']
      ]),
      C('lineColor', '分界线颜色', '#ffffff'),
      T('tab', '接缝标签（空 = 不要）', '主标题内容'),
      S('tabStyle', '标签样式', 'look', 'pill', [
        ['pill', '绿色胶囊（白边）'],
        ['slant', '蓝色斜切牌 + 黄色小签'],
        ['dark', '暗色小标签「·」']
      ]),
      C('tabColor', '标签底色', '#1d9a5b'),
      I('img', '画面（素材位）'),
      IN_SEC(0.5)
    ]
  },
  {
    id: 'fx-eb2-bands',
    name: '三段条带（每条一个巨字，讲到谁谁亮）',
    category: 'eb2',
    durationFrames: 180,
    params: [
      T('words', '每条的字（| 分隔，2–4 条）', '草莓|蓝莓|蔓越莓'),
      S('dir', '方向', 'look', 'rows', [
        ['rows', '横条（上中下）'],
        ['cols', '竖条（左中右）']
      ]),
      I('img', '第 1 条画面'),
      I('img2', '第 2 条画面'),
      I('img3', '第 3 条画面'),
      T('times', '依次点亮的秒数（逗号分隔，空 = 全亮）', '0, 1.2, 2.4'),
      S('wordStyle', '字的样式', 'look', 'giant', [
        ['giant', '半透明巨字'],
        ['capsule', '竖排小胶囊（贴右边）']
      ]),
      S('person', '人物', 'look', 'corner', [
        ['corner', '左下圆角小窗'],
        ['middle', '中间那条放人物'],
        ['none', '不放人物']
      ]),
      IN_SEC(0.6),
      C('bandColor', '条带套色（空 = 原画面、黑缝；填了 = 底色 + 每条压一层这个颜色）', ''),
      C('wordColor', '条上的字色（空 = 白）', '')
    ]
  },
  {
    id: 'fx-eb2-slant',
    name: '斜切三段（顶部文案 / 中间人物 / 底部画面）',
    category: 'eb2',
    durationFrames: 150,
    params: [
      T('title', '顶部文案', '上面压按放文案'),
      I('img', '底部画面（素材位）'),
      R('angle', '斜度', 'look', -14, 14, 0.5, -7, '°'),
      C('lineColor', '分隔线颜色', '#ffffff'),
      C('titleColor', '文案颜色', '#ffffff'),
      IN_SEC(0.6)
    ]
  },
  {
    id: 'fx-eb2-cutout',
    name: '抠像描边换底（白色虚线 / 实线描边 + 换背景）',
    category: 'eb2',
    durationFrames: 150,
    params: [
      S('bg', '背景', 'look', 'tech', BG_OPTS),
      C('bgColor', '纯色背景', '#14161c'),
      I('img', '背景素材（背景选「素材画面」时用）'),
      S('outline', '描边', 'look', 'dash', [
        ['dash', '虚线（离人一点距离）'],
        ['solid', '实线（贴着人）'],
        ['rough', '毛边（宽窄不齐）'],
        ['none', '不描边']
      ]),
      C('outlineColor', '描边颜色', '#ffffff'),
      R('lineW', '描边粗细', 'look', 2, 24, 0.5, 7),
      R('gap', '虚线离人多远', 'look', 0, 40, 1, 14),
      T('label', '身上的字（空 = 不要）', ''),
      { ...C('labelColor', '身上的字颜色', '#2f6bff'), when: [{ key: 'label', not: [''] }] },
      R('personScale', '人物大小', 'transform', 0.5, 1.2, 0.01, 0.92),
      R('personY', '人物上下', 'transform', -0.3, 0.3, 0.005, 0.03),
      IN_SEC(0.5)
    ]
  },
  {
    id: 'fx-eb2-behind',
    name: '巨字在人后（衬线白 / 奶油 / 金属金 / 半透明灰 / 空心 / 拉丝）',
    category: 'eb2',
    durationFrames: 150,
    params: [
      T('text', '大字', '开心果'),
      T('sub', '叠在大字上的一行字（空 = 不要）', ''),
      S('look', '字的样式', 'look', 'white', [
        ['white', '白色粗衬线'],
        ['cream', '奶油超粗黑'],
        ['gold', '金属金'],
        ['gray', '半透明灰（垫在小字下面）'],
        ['outline', '空心描边'],
        ['streak', '白字拉丝残影']
      ]),
      S('layout', '排法', 'look', 'row', [
        ['row', '一行横排'],
        ['sides', '拆到人两边（「铺 满」）'],
        ['vertical', '竖排在人旁边']
      ]),
      R('size', '字号（画宽比例）', 'transform', 0.1, 0.5, 0.005, 0.3),
      R('yPos', '字的高度（0 = 按脸自动）', 'transform', 0, 0.9, 0.005, 0),
      C('subColor', '小字颜色', '#ffe14d'),
      S('anim', '入场', 'anim', 'rise', [
        ['rise', '从下升起'],
        ['drop', '从上砸下'],
        ['zoom', '由大到小落定'],
        ['streak', '拉丝滑入'],
        ['fade', '淡入']
      ]),
      IN_SEC(0.55)
    ]
  },
  {
    id: 'fx-eb2-ring',
    name: '圆形环绕（圆形人像 + 关键词沿圆弧）',
    category: 'eb2',
    durationFrames: 150,
    params: [
      S('mode', '字怎么排', 'look', 'three', [
        ['three', '上 / 左下 / 右下 三个词'],
        ['arc', '一行字弯在头顶'],
        ['none', '不要字']
      ]),
      T('words', '三个词（| 分隔）', '矿泉水|花生|饮料'),
      // 弯字只在「一行字弯在头顶」时画（参数体检 12-01）
      { ...T('arc', '头顶弯字', '让你的视频更有趣'), when: [{ key: 'mode', is: ['arc'] }] },
      S('ring', '圆圈', 'look', 'white', [
        ['white', '白色实线'],
        ['dash', '粉色虚线'],
        ['glow', '金色发光'],
        ['none', '不要']
      ]),
      B('popHead', '抠像时头部冒出圆框', 'look', true),
      R('size', '圆的大小（画宽比例）', 'transform', 0.35, 0.9, 0.005, 0.64),
      S('bg', '背景', 'look', 'blur', BG_OPTS),
      C('bgColor', '纯色背景', '#14161c'),
      C('textColor', '字色', '#fff3c4'),
      IN_SEC(0.55)
    ]
  },
  {
    id: 'fx-eb2-corners',
    name: '四角巨字（人物缩进中间的窗，四个大字压四角）',
    category: 'eb2',
    durationFrames: 120,
    params: [
      T('text', '四个字', '出其不意'),
      C('textColor', '字色', '#ffc21a'),
      S('win', '人物窗', 'look', 'round', [
        ['round', '圆角窗'],
        ['rect', '直角窗（黑色粗边）'],
        ['full', '不缩窗（满屏人物）']
      ]),
      S('bg', '窗外背景', 'look', 'blur', BG_OPTS),
      C('bgColor', '纯色背景', '#14161c'),
      B('speed', '漫画速度线', 'look', false),
      sec(R('stagger', '每个字间隔', 'anim', 0, 0.4, 0.01, 0.12)),
      IN_SEC(0.35)
    ]
  },
  {
    id: 'fx-eb2-tilt',
    name: '透视卡（人物在侧转的立体卡里 + 三张图卡）',
    category: 'eb2',
    durationFrames: 150,
    params: [
      T('items', '图卡上的字（| 分隔）', '薯片|虾条|爆米花'),
      I('img', '图卡 1'),
      I('img2', '图卡 2'),
      I('img3', '图卡 3'),
      S('side', '人物卡在', 'look', 'right', [
        ['right', '右边'],
        ['left', '左边']
      ]),
      R('tilt', '透视角度', 'look', 0, 0.4, 0.01, 0.16),
      S('bg', '背景', 'look', 'grid', BG_OPTS),
      C('bgColor', '纯色背景', '#14161c'),
      sec(R('stagger', '图卡间隔', 'anim', 0, 0.6, 0.01, 0.18)),
      IN_SEC(0.55)
    ]
  },
  {
    id: 'fx-eb2-swap',
    name: '窗口大小互换（人物窗 / 画面窗轮流变大）',
    category: 'eb2',
    durationFrames: 180,
    params: [
      T('title', '章节标题（空 = 不要）', '章节标题'),
      I('img', '另一个画面（素材位）'),
      T('times', '切换的秒数（逗号分隔）', '1.6, 3.4'),
      S('start', '开头谁大', 'look', 'person', [
        ['person', '人物大'],
        ['broll', '画面大']
      ]),
      S('bg', '背景', 'look', 'frost', BG_OPTS),
      C('bgColor', '纯色背景', '#14161c'),
      C('glow', '大窗发光色', '#ffe36e'),
      IN_SEC(0.5)
    ]
  },
  {
    id: 'fx-eb2-torn',
    name: '撕纸边窗（撕纸画面窗 + 撕纸圆头像 + 章节大标题）',
    category: 'eb2',
    durationFrames: 150,
    params: [
      T('title', '章节标题（空 = 不要）', '章节标题'),
      I('img', '窗里的画面（素材位）'),
      S('paper', '底', 'look', 'white', [
        ['white', '白卡纸'],
        ['dark', '暗色拉丝'],
        ['kraft', '牛皮纸']
      ]),
      S('avatar', '人物头像', 'look', 'top', [
        ['top', '圆头像压在窗上沿'],
        ['bottom', '圆头像压在窗下沿'],
        ['none', '不要']
      ]),
      S('titlePos', '标题位置', 'look', 'bottom', [
        ['bottom', '底部'],
        ['top', '顶部']
      ]),
      IN_SEC(0.55)
    ]
  },
  {
    id: 'fx-eb2-magazine',
    name: '杂志拼贴（粗衬线大字压在人后 + 五官特写条）',
    category: 'eb2',
    durationFrames: 150,
    params: [
      T('title', '大字', '花字标题'),
      S('layout', '版式', 'look', 'strips', [
        ['strips', '眼睛三联特写条 + 小圆窗'],
        ['frames', '错落方框特写']
      ]),
      C('ink', '字色', '#111111'),
      S('bg', '背景', 'look', 'frost', BG_OPTS),
      C('bgColor', '纯色背景', '#c9ced8'),
      IN_SEC(0.6)
    ]
  }
]

export const EB2_IDS: ReadonlySet<string> = new Set(EB2_EFFECT_ASSETS.map((item) => item.id))

// ── 时间 / 缓动 ───────────────────────────────────────────────────────

export const easeInOut = (t: number): number => {
  const x = clamp01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
}

export function enterK(t: number, v: MotionValues, def: number, delay = 0): number {
  const d = numParam(v, 'inSec', def)
  return d <= 0.001 ? 1 : clamp01((t - delay) / d)
}

/** 「0, 1.2, 2.4」→ 秒数组（不合法的丢掉） */
export function timesOf(raw: string): number[] {
  return listOf(raw)
    .map((x) => Number(x))
    .filter((x) => Number.isFinite(x) && x >= 0)
}

// ── 离屏画布 ──────────────────────────────────────────────────────────

const pool = new Map<string, HTMLCanvasElement>()

export function scratch(slot: string, w: number, h: number): { c: HTMLCanvasElement; g: Ctx } | null {
  if (typeof document === 'undefined' || w < 1 || h < 1) return null
  let c = pool.get(slot)
  if (!c) {
    c = document.createElement('canvas')
    pool.set(slot, c)
  }
  const cw = Math.max(1, Math.round(w))
  const ch = Math.max(1, Math.round(h))
  if (c.width !== cw || c.height !== ch) {
    c.width = cw
    c.height = ch
  }
  const g = c.getContext('2d')
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
  g.filter = 'none'
  g.shadowColor = 'rgba(0,0,0,0)'
  g.shadowBlur = 0
  g.setLineDash([])
  g.clearRect(0, 0, cw, ch)
  return { c, g }
}

export function clearWork(ctx: Ctx, W: number, H: number): void {
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  ctx.restore()
}

/** 整屏虚化（先缩到 1/4 再模糊，四周多画一圈免得边缘透底） */
export function blurInto(ctx: Ctx, src: CanvasImageSource, W: number, H: number, blurPx: number, dim = 1): void {
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const f = 4
  const s = blurPx > 0.3 ? scratch('eb2-blur', W / f, H / f) : null
  if (!s) ctx.drawImage(src, 0, 0, W, H)
  else {
    const r = blurPx / f
    const m = r * 2.2
    s.g.filter = `blur(${r.toFixed(2)}px)`
    s.g.drawImage(src, -m, -m, s.c.width + m * 2, s.c.height + m * 2)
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

/** 颗粒小图（确定性），磨砂 / 纸纹背景平铺 */
let noiseTile: HTMLCanvasElement | null = null
function noise(): HTMLCanvasElement | null {
  if (noiseTile || typeof document === 'undefined') return noiseTile
  const c = document.createElement('canvas')
  c.width = 160
  c.height = 160
  const g = c.getContext('2d')
  if (!g) return null
  const img = g.createImageData(160, 160)
  for (let p = 0; p < 160 * 160; p += 1) {
    const n = Math.round(128 + (hash(p * 0.917 + 3.3) - 0.5) * 120)
    img.data[p * 4] = n
    img.data[p * 4 + 1] = n
    img.data[p * 4 + 2] = n
    img.data[p * 4 + 3] = 255
  }
  g.putImageData(img, 0, 0)
  noiseTile = c
  return c
}

export function grainOver(ctx: Ctx, W: number, H: number, amount: number): void {
  const tile = noise()
  if (!tile || amount <= 0.01) return
  const pat = ctx.createPattern(tile, 'repeat')
  if (!pat) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'overlay'
  ctx.globalAlpha = clamp01(amount)
  const sc = Math.max(1, Math.min(W, H) / 720)
  ctx.scale(sc, sc)
  ctx.fillStyle = pat
  ctx.fillRect(0, 0, W / sc, H / sc)
  ctx.restore()
}

// ── 背景 ──────────────────────────────────────────────────────────────

/** 科技暗底上漂着的小几何（三角、方块、叉、播放键），慢慢往上飘 */
export function techBits(ctx: Ctx, W: number, H: number, t: number, alpha: number): void {
  const S0 = Math.min(W, H)
  ctx.save()
  ctx.lineWidth = Math.max(1, S0 * 0.0022)
  for (let i = 0; i < 46; i += 1) {
    const kind = Math.floor(hash(i * 3.7) * 5)
    const size = S0 * (0.008 + hash(i * 1.3) * 0.018)
    const x = hash(i * 7.1) * W + Math.sin(t * 0.4 + i) * S0 * 0.01
    const y = (((hash(i * 5.9) * H - t * S0 * (0.01 + hash(i) * 0.02)) % H) + H) % H
    const a = alpha * (0.25 + 0.75 * hash(i * 2.2)) * (0.75 + 0.25 * Math.sin(t * 2 + i * 1.7))
    ctx.globalAlpha = clamp01(a)
    ctx.strokeStyle = '#d8e6ff'
    ctx.fillStyle = '#d8e6ff'
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(hash(i * 9.3) * TAU + t * 0.2 * (hash(i) - 0.5))
    ctx.beginPath()
    if (kind === 0) {
      ctx.moveTo(-size * 0.5, -size * 0.6)
      ctx.lineTo(size * 0.6, 0)
      ctx.lineTo(-size * 0.5, size * 0.6)
      ctx.closePath()
      ctx.stroke()
    } else if (kind === 1) {
      ctx.rect(-size / 2, -size / 2, size, size)
      ctx.stroke()
    } else if (kind === 2) {
      ctx.moveTo(-size / 2, -size / 2)
      ctx.lineTo(size / 2, size / 2)
      ctx.moveTo(size / 2, -size / 2)
      ctx.lineTo(-size / 2, size / 2)
      ctx.stroke()
    } else if (kind === 3) {
      ctx.fillRect(-size * 0.15, -size * 0.15, size * 0.3, size * 0.3)
    } else {
      ctx.moveTo(-size * 0.6, 0)
      ctx.lineTo(size * 0.6, 0)
      ctx.stroke()
    }
    ctx.restore()
  }
  ctx.restore()
}

/** 网点小图（按格子大小缓存）：彩色网点背景用 */
const dotTiles = new Map<number, HTMLCanvasElement>()
function dotTile(step: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const n = Math.max(4, Math.round(step))
  let c = dotTiles.get(n)
  if (c) return c
  c = document.createElement('canvas')
  c.width = n
  c.height = n
  const g = c.getContext('2d')
  if (!g) return null
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, n, n)
  g.fillStyle = '#5a5a5a'
  g.beginPath()
  g.arc(n / 2, n / 2, n * 0.34, 0, TAU)
  g.fill()
  dotTiles.set(n, c)
  return c
}

/** 画面上压一层网点（正片叠底 + 提饱和），参考图「B-roll 放大 + 彩色半调网点」 */
export function halftoneOver(ctx: Ctx, W: number, H: number, amount = 0.55): void {
  const tile = dotTile(Math.min(W, H) * 0.011)
  if (!tile) return
  const pat = ctx.createPattern(tile, 'repeat')
  if (!pat) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'multiply'
  ctx.globalAlpha = clamp01(amount)
  ctx.fillStyle = pat
  ctx.fillRect(0, 0, W, H)
  ctx.restore()
}

/** 版面背景：kind 见 BG_OPTS；snap 用于「本画面虚化」；pict = 素材画面（broll / halftone 用，没有就拿本画面） */
export function backdrop(ctx: Ctx, W: number, H: number, kind: string, snap: HTMLCanvasElement | null, color: string, t: number, matted: boolean, pict: Pict | null = null): void {
  const S0 = Math.min(W, H)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  if (kind === 'broll' || kind === 'halftone') {
    ctx.fillStyle = '#15171c'
    ctx.fillRect(0, 0, W, H)
    if (kind === 'halftone') ctx.filter = 'saturate(1.45) contrast(1.06)'
    if (pict) cover(ctx, pict, 0, 0, W, H)
    else if (snap && !matted) {
      const s = 1.35
      ctx.filter = `${kind === 'halftone' ? 'saturate(1.45) ' : ''}blur(${(S0 * 0.012).toFixed(1)}px)`
      ctx.drawImage(snap, (W - W * s) / 2, (H - H * s) * 0.4, W * s, H * s)
    } else {
      const g = ctx.createLinearGradient(0, 0, W, H)
      g.addColorStop(0, '#d7716a')
      g.addColorStop(0.5, '#6f86c9')
      g.addColorStop(1, '#2b3a6b')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, W, H)
    }
    ctx.filter = 'none'
    if (kind === 'halftone') halftoneOver(ctx, W, H, 0.5)
    else {
      ctx.fillStyle = 'rgba(0,0,0,0.12)'
      ctx.fillRect(0, 0, W, H)
    }
    ctx.restore()
    return
  }
  if (kind === 'persp') {
    ctx.fillStyle = '#050608'
    ctx.fillRect(0, 0, W, H)
    // 一面往右后方退远的墙：横线收向画外右侧的消失点，竖线越往右越密
    const vx = W * 1.55
    const vy = H * 0.48
    ctx.strokeStyle = 'rgba(255,255,255,0.3)'
    ctx.lineWidth = Math.max(1, S0 * 0.0016)
    ctx.beginPath()
    for (let i = -14; i <= 14; i += 1) {
      ctx.moveTo(-W * 0.1, vy + i * S0 * 0.085)
      ctx.lineTo(vx, vy)
    }
    const drift = (t * 0.04) % 1
    for (let j = 0; j < 22; j += 1) {
      const x = W * (1 - 0.86 ** (j + drift)) * 1.25 - W * 0.05
      if (x > W * 1.05) break
      ctx.moveTo(x, 0)
      ctx.lineTo(x, H)
    }
    ctx.stroke()
    // 两道斜光束
    for (let i = 0; i < 2; i += 1) {
      const g = ctx.createLinearGradient(W * (0.7 - i * 0.3), 0, W * (0.2 - i * 0.2), H)
      g.addColorStop(0, 'rgba(255,255,255,0)')
      g.addColorStop(0.5, `rgba(220,230,255,${0.08 + 0.04 * Math.sin(t * 1.3 + i)})`)
      g.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.moveTo(W * (0.75 - i * 0.35), 0)
      ctx.lineTo(W * (0.95 - i * 0.35), 0)
      ctx.lineTo(W * (0.25 - i * 0.3), H)
      ctx.lineTo(W * (0.05 - i * 0.3), H)
      ctx.closePath()
      ctx.fill()
    }
    ctx.restore()
    return
  }
  if (kind === 'tunnel') {
    ctx.fillStyle = '#030408'
    ctx.fillRect(0, 0, W, H)
    const cx = W / 2
    const cy = H * 0.45
    ctx.lineWidth = Math.max(1, S0 * 0.0022)
    for (let i = 0; i < 26; i += 1) {
      const s = Math.max(W, H) * 1.5 * 0.86 ** (i + ((t * 0.5) % 1))
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(i * 0.13 + t * 0.12)
      ctx.strokeStyle = `rgba(47,100,216,${clamp01(0.85 - i * 0.03)})`
      ctx.strokeRect(-s / 2, -s / 2, s, s)
      ctx.restore()
    }
    ctx.restore()
    return
  }
  if (kind === 'speed') {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, W, H)
    const cx = W / 2
    const cy = H * 0.5
    const far = Math.hypot(W, H)
    ctx.fillStyle = '#111111'
    for (let i = 0; i < 150; i += 1) {
      const a = hash(i * 2.71 + Math.floor(t * 12) * 0.37) * TAU
      const r0 = S0 * (0.32 + hash(i * 1.9) * 0.3)
      const wdt = (0.004 + hash(i * 4.4) * 0.012) * 1.6
      ctx.beginPath()
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0)
      ctx.lineTo(cx + Math.cos(a - wdt) * far, cy + Math.sin(a - wdt) * far)
      ctx.lineTo(cx + Math.cos(a + wdt) * far, cy + Math.sin(a + wdt) * far)
      ctx.closePath()
      ctx.fill()
    }
    ctx.restore()
    return
  }
  if (kind === 'cement') {
    ctx.fillStyle = '#e4e4e1'
    ctx.fillRect(0, 0, W, H)
    for (let i = 0; i < 90; i += 1) {
      ctx.fillStyle = `rgba(90,90,90,${(0.02 + hash(i * 3.3) * 0.05).toFixed(3)})`
      ctx.beginPath()
      ctx.ellipse(hash(i * 1.1) * W, hash(i * 2.3) * H, S0 * (0.02 + hash(i * 5.1) * 0.12), S0 * (0.01 + hash(i * 7.7) * 0.05), hash(i) * TAU, 0, TAU)
      ctx.fill()
    }
    ctx.strokeStyle = 'rgba(70,70,70,0.12)'
    ctx.lineWidth = Math.max(1, S0 * 0.0012)
    for (let i = 0; i < 30; i += 1) {
      const x = hash(i * 9.1) * W
      const y = hash(i * 6.7) * H
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + (hash(i * 2.9) - 0.5) * S0 * 0.3, y + (hash(i * 8.3) - 0.5) * S0 * 0.08)
      ctx.stroke()
    }
    grainOver(ctx, W, H, 0.25)
    ctx.restore()
    return
  }
  if (kind === 'dust') {
    ctx.fillStyle = '#0d0d0f'
    ctx.fillRect(0, 0, W, H)
    const fog = ctx.createRadialGradient(W * 0.32, H * 0.42, 0, W * 0.32, H * 0.42, S0 * 0.8)
    fog.addColorStop(0, 'rgba(120,120,125,0.35)')
    fog.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = fog
    ctx.fillRect(0, 0, W, H)
    for (let i = 0; i < 260; i += 1) {
      ctx.fillStyle = `rgba(255,255,255,${(0.08 + hash(i * 4.1) * 0.4).toFixed(3)})`
      const r = S0 * (0.0008 + hash(i * 1.7) * 0.0022)
      ctx.beginPath()
      ctx.arc(hash(i * 3.9) * W, ((hash(i * 7.3) * H - t * S0 * 0.004 * (1 + hash(i))) % H + H) % H, r, 0, TAU)
      ctx.fill()
    }
    grainOver(ctx, W, H, 0.22)
    ctx.restore()
    return
  }
  if (kind === 'blur' && snap && !matted) {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, W, H)
    blurInto(ctx, snap, W, H, S0 * 0.05, 0.58)
  } else if (kind === 'blur' || kind === 'tech') {
    // 抠像层没有可虚化的背景：退成科技暗底
    const g = ctx.createRadialGradient(W / 2, H * 0.42, S0 * 0.05, W / 2, H * 0.5, Math.max(W, H) * 0.75)
    g.addColorStop(0, '#1a2233')
    g.addColorStop(1, '#05070b')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    techBits(ctx, W, H, t, 0.5)
  } else if (kind === 'grid') {
    ctx.fillStyle = '#0c0e12'
    ctx.fillRect(0, 0, W, H)
    const step = S0 * 0.055
    ctx.strokeStyle = 'rgba(255,255,255,0.09)'
    ctx.lineWidth = Math.max(1, S0 * 0.0016)
    ctx.beginPath()
    for (let x = (W / 2) % step; x < W; x += step) {
      ctx.moveTo(x, 0)
      ctx.lineTo(x, H)
    }
    for (let y = (H / 2) % step; y < H; y += step) {
      ctx.moveTo(0, y)
      ctx.lineTo(W, y)
    }
    ctx.stroke()
    const v = ctx.createRadialGradient(W / 2, H / 2, S0 * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.6)
    v.addColorStop(0, 'rgba(0,0,0,0)')
    v.addColorStop(1, 'rgba(0,0,0,0.6)')
    ctx.fillStyle = v
    ctx.fillRect(0, 0, W, H)
  } else if (kind === 'dots' || kind === 'cream') {
    const dark = kind === 'dots'
    ctx.fillStyle = dark ? '#060606' : '#f7f2e6'
    ctx.fillRect(0, 0, W, H)
    const step = S0 * (dark ? 0.03 : 0.06)
    ctx.fillStyle = dark ? 'rgba(255,255,255,0.16)' : 'rgba(170,150,110,0.35)'
    ctx.beginPath()
    for (let y = step / 2; y < H; y += step)
      for (let x = step / 2; x < W; x += step) {
        const r = S0 * (dark ? 0.0028 : 0.0042)
        ctx.moveTo(x + r, y)
        ctx.arc(x, y, r, 0, TAU)
      }
    ctx.fill()
    if (dark) {
      // 两侧一道竖向金属光（参考图黑点阵版两边的亮边）
      const side = ctx.createLinearGradient(0, 0, W, 0)
      side.addColorStop(0, 'rgba(180,170,190,0.28)')
      side.addColorStop(0.06, 'rgba(0,0,0,0)')
      side.addColorStop(0.94, 'rgba(0,0,0,0)')
      side.addColorStop(1, 'rgba(180,170,190,0.28)')
      ctx.fillStyle = side
      ctx.fillRect(0, 0, W, H)
    }
  } else if (kind === 'kraft') {
    ctx.fillStyle = '#e6d3ad'
    ctx.fillRect(0, 0, W, H)
    for (let i = 0; i < 420; i += 1) {
      ctx.fillStyle = hash(i * 1.7) > 0.5 ? 'rgba(120,90,50,0.08)' : 'rgba(255,248,230,0.3)'
      ctx.fillRect(hash(i * 3.1) * W, hash(i * 5.3) * H, S0 * (0.01 + hash(i * 2.9) * 0.04), Math.max(1, S0 * 0.0016))
    }
    grainOver(ctx, W, H, 0.18)
  } else if (kind === 'frost') {
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, '#c3c9d4')
    g.addColorStop(0.55, '#9ea7b6')
    g.addColorStop(1, '#b8b2bf')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    grainOver(ctx, W, H, 0.32)
  } else if (kind === 'metal') {
    const g = ctx.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, '#9a9ea4')
    g.addColorStop(1, '#6b6f75')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    for (let i = 0; i < 260; i += 1) {
      ctx.fillStyle = hash(i * 2.3) > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'
      ctx.fillRect(0, hash(i * 4.7) * H, W, Math.max(1, S0 * 0.0012))
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'
    ctx.lineWidth = Math.max(1, S0 * 0.001)
    for (let i = 0; i < 14; i += 1) {
      const x = hash(i * 8.1) * W
      const y = hash(i * 6.3) * H
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + (hash(i * 3.3) - 0.5) * S0 * 0.5, y + (hash(i * 9.9) - 0.5) * S0 * 0.3)
      ctx.stroke()
    }
    grainOver(ctx, W, H, 0.2)
  } else if (kind === 'white') {
    ctx.fillStyle = '#f6f6f3'
    ctx.fillRect(0, 0, W, H)
  } else {
    ctx.fillStyle = color
    ctx.fillRect(0, 0, W, H)
  }
  ctx.restore()
}

// ── 人像 ──────────────────────────────────────────────────────────────

export type Xf = { s: number; dx: number; dy: number }

/** 按脸取景：快照缩放后铺满 (x,y,w,h)，脸水平居中、脸心在 faceY 高度、脸高约占框高 faceFrac */
export function framing(snap: HTMLCanvasElement, face: Box, x: number, y: number, w: number, h: number, faceFrac: number, faceY = 0.42): Xf {
  const base = Math.max(w / Math.max(1, snap.width), h / Math.max(1, snap.height))
  const want = (h * faceFrac) / Math.max(1, face.h)
  const s = clamp(want, base, base * 4)
  const dw = snap.width * s
  const dh = snap.height * s
  return {
    s,
    dx: clamp(x + w / 2 - (face.x + face.w / 2) * s, x + w - dw, x),
    dy: clamp(y + h * faceY - (face.y + face.h / 2) * s, y + h - dh, y)
  }
}

export function drawXf(ctx: Ctx, snap: CanvasImageSource, sw: number, sh: number, xf: Xf): void {
  ctx.drawImage(snap, xf.dx, xf.dy, sw * xf.s, sh * xf.s)
}

/**
 * 人像框（圆 / 圆角矩形）：底色 + 按脸取景的人像；抠像时 popHead 让圆心以上的头发冒出框。
 * 返回取景变换（外面要再画一遍头 / 描边时用）。
 */
export function portrait(
  ctx: Ctx,
  snap: HTMLCanvasElement,
  face: Box,
  x: number,
  y: number,
  w: number,
  h: number,
  o: { circle?: boolean; round?: number; faceFrac?: number; faceY?: number; backing?: string; popHead?: boolean; matted?: boolean; filter?: string } = {}
): Xf {
  const xf = framing(snap, face, x, y, w, h, o.faceFrac ?? 0.42, o.faceY ?? 0.42)
  const path = o.circle ? circlePath(x + w / 2, y + h / 2, Math.min(w, h) / 2) : rrPath(x, y, w, h, o.round ?? 0)
  ctx.save()
  ctx.clip(path)
  ctx.fillStyle = o.backing ?? '#2a2f3a'
  ctx.fillRect(x, y, w, h)
  if (o.filter) ctx.filter = o.filter
  drawXf(ctx, snap, snap.width, snap.height, xf)
  ctx.restore()
  if (o.popHead && o.matted) {
    // 头部出框：框中线以上、框宽以内再画一遍人（框外那一截就是冒出来的头发 / 头顶）
    ctx.save()
    ctx.beginPath()
    ctx.rect(x - w * 0.02, y - h * 0.6, w * 1.04, h * 0.6 + h * 0.5)
    ctx.clip()
    drawXf(ctx, snap, snap.width, snap.height, xf)
    ctx.restore()
  }
  return xf
}

export function circlePath(cx: number, cy: number, r: number): Path2D {
  const p = new Path2D()
  p.arc(cx, cy, Math.max(0.5, r), 0, TAU)
  return p
}

/** 抠像剪影（scale 分辨率，所有不透明像素涂成白） */
export function silhouette(slot: string, snap: HTMLCanvasElement, scale: number): HTMLCanvasElement | null {
  const s = scratch(slot, snap.width * scale, snap.height * scale)
  if (!s) return null
  s.g.drawImage(snap, 0, 0, s.c.width, s.c.height)
  s.g.globalCompositeOperation = 'source-in'
  s.g.fillStyle = '#ffffff'
  s.g.fillRect(0, 0, s.c.width, s.c.height)
  s.g.globalCompositeOperation = 'source-over'
  return s.c
}

/** 剪影往外扩 r 像素（同心几圈偏移叠出来，中间不漏洞） */
export function dilate(g: Ctx, sil: HTMLCanvasElement, r: number): void {
  g.drawImage(sil, 0, 0)
  if (r < 0.5) return
  const rings = r > 6 ? [1, 0.66, 0.33] : [1, 0.5]
  for (const f of rings) {
    const rr = r * f
    const n = rr > 5 ? 18 : 12
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * TAU
      g.drawImage(sil, Math.cos(a) * rr, Math.sin(a) * rr)
    }
  }
}

/** 毛边外扩：每个方向扩出去的距离不一样（撕纸 / 粉笔那种不齐的白边） */
function roughDilate(g: Ctx, sil: HTMLCanvasElement, r: number): void {
  g.drawImage(sil, 0, 0)
  if (r < 0.5) return
  const n = 40
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * TAU
    const k = 0.45 + 0.95 * hash(i * 3.17 + 0.5)
    for (const f of [1, 0.55]) g.drawImage(sil, Math.cos(a) * r * k * f, Math.sin(a) * r * k * f)
  }
}

/**
 * 抠像人物描边（画在 snap 同尺寸坐标里，外面可以先套变换）：
 * solid = 贴着人的实线；dash = 离人 gap 远的一圈虚线（参考图里最多的「白色虚线描边」）；
 * rough = 宽窄不齐的毛边（撕纸 / 粉笔边，参考图 125 / 134）。
 * progress < 1 时虚线按角度一段段长出来。
 */
export function personOutline(ctx: Ctx, snap: HTMLCanvasElement, mode: string, color: string, width: number, gap: number, progress = 1, center?: [number, number]): void {
  if (mode === 'none' || width < 0.5 || progress <= 0.001) return
  const f = 1 / 3
  const sil = silhouette('eb2-sil', snap, f)
  if (!sil) return
  const ring = scratch('eb2-ring', sil.width, sil.height)
  if (!ring) return
  const outer = (mode === 'dash' ? gap + width : mode === 'rough' ? width * 1.6 : width) * f
  if (mode === 'rough') roughDilate(ring.g, sil, outer)
  else dilate(ring.g, sil, outer)
  const cut = scratch('eb2-cut', sil.width, sil.height)
  if (cut) {
    if (mode === 'dash') dilate(cut.g, sil, gap * f)
    else cut.g.drawImage(sil, 0, 0)
    ring.g.globalCompositeOperation = 'destination-out'
    ring.g.drawImage(cut.c, 0, 0)
  }
  if (mode === 'dash' || progress < 0.999) {
    const cx = (center?.[0] ?? snap.width / 2) * f
    const cy = (center?.[1] ?? snap.height * 0.6) * f
    const n = mode === 'dash' ? 96 : 1
    const g = ring.g.createConicGradient(-Math.PI / 2, cx, cy)
    const on = 'rgba(0,0,0,1)'
    const off = 'rgba(0,0,0,0)'
    const lim = clamp01(progress)
    for (let i = 0; i < n; i += 1) {
      const a0 = i / n
      const a1 = (i + (mode === 'dash' ? 0.56 : 1)) / n
      if (a0 >= lim) break
      g.addColorStop(a0, off)
      g.addColorStop(Math.min(a0 + 0.0001, 1), on)
      g.addColorStop(Math.min(a1, lim), on)
      g.addColorStop(Math.min(Math.min(a1, lim) + 0.0001, 1), off)
    }
    g.addColorStop(1, off)
    ring.g.globalCompositeOperation = 'destination-in'
    ring.g.fillStyle = g
    ring.g.fillRect(0, 0, ring.c.width, ring.c.height)
  }
  ring.g.globalCompositeOperation = 'source-in'
  ring.g.fillStyle = color
  ring.g.fillRect(0, 0, ring.c.width, ring.c.height)
  ring.g.globalCompositeOperation = 'source-over'
  ctx.save()
  ctx.imageSmoothingQuality = 'high'
  ctx.shadowColor = 'rgba(0,0,0,0.28)'
  ctx.shadowBlur = width * 1.2
  ctx.drawImage(ring.c, 0, 0, snap.width, snap.height)
  ctx.restore()
}

/** 把抠像人物按「脸心 x、画面底」为锚缩放摆到 (ax, ay)：返回在画布上的脸框 */
export function placePerson(ctx: Ctx, snap: HTMLCanvasElement, face: Box, ax: number, ay: number, scale: number, draw: () => void): Box {
  const fx = face.x + face.w / 2
  const fy = snap.height
  ctx.save()
  ctx.translate(ax, ay)
  ctx.scale(scale, scale)
  ctx.translate(-fx, -fy)
  draw()
  ctx.restore()
  return { x: ax + (face.x - fx) * scale, y: ay + (face.y - fy) * scale, w: face.w * scale, h: face.h * scale }
}

const noMatteWarned = new Set<string>()
export function warnNoMatte(id: string): void {
  if (noMatteWarned.has(id)) return
  noMatteWarned.add(id)
  previewLog.warnOnce(`eb2-no-matte:${id}`, 'effects', `「${id}」抠像后效果最好（人物压在版面上、带描边、字在人后），现在先用人像窗口代替`, {
    怎么用: '先「matte_layer」把这段口播抠出一层（原画面留在下面），效果加在抠好的那层上'
  })
}

// ── 画面位（B-roll） ──────────────────────────────────────────────────

/** 没有素材时的配色渐变（按序号换色），比空灰框好看，也让人一眼看出这里该放画面 */
const FALLBACK_HUES = [212, 18, 152, 280, 40]

export function brollFill(ctx: Ctx, pict: Pict | null, snap: HTMLCanvasElement | null, matted: boolean, x: number, y: number, w: number, h: number, index: number, filter = ''): void {
  if (w < 2 || h < 2) return
  ctx.save()
  if (filter) ctx.filter = filter
  if (pict) cover(ctx, pict, x, y, w, h)
  else if (snap && !matted) {
    // 本画面虚化 + 一层冷色：读起来像「背景画面」，而不是第二个人
    const s = Math.max(w / snap.width, h / snap.height) * 1.25
    ctx.filter = `${filter} blur(${(Math.min(w, h) * 0.02).toFixed(1)}px) saturate(1.15)`.trim()
    ctx.drawImage(snap, x + w / 2 - (snap.width * s) / 2, y + h / 2 - (snap.height * s) / 2, snap.width * s, snap.height * s)
    ctx.filter = 'none'
    ctx.fillStyle = `hsla(${FALLBACK_HUES[index % FALLBACK_HUES.length]},60%,35%,0.32)`
    ctx.fillRect(x, y, w, h)
  } else {
    const hue = FALLBACK_HUES[index % FALLBACK_HUES.length]
    const g = ctx.createLinearGradient(x, y, x + w, y + h)
    g.addColorStop(0, `hsl(${hue},55%,62%)`)
    g.addColorStop(1, `hsl(${hue + 24},50%,30%)`)
    ctx.fillStyle = g
    ctx.fillRect(x, y, w, h)
    ctx.fillStyle = 'rgba(255,255,255,0.08)'
    for (let i = 0; i < 9; i += 1) ctx.fillRect(x + (w * i) / 9, y + h * (0.35 + 0.4 * hash(i + index * 7)), w / 9 - 2, h)
  }
  ctx.restore()
}

export const pictsOf = (v: MotionValues, tools: Eb2Tools, keys: string[]): Array<Pict | null> => keys.map((key) => pictOf(tools.image(strParam(v, key, ''))))

// ── 文字 ──────────────────────────────────────────────────────────────

export type TextOpt = {
  fill: string
  family?: string
  weight?: number
  italic?: boolean
  stroke?: string
  strokeW?: number
  shadow?: string
  spacing?: number
  reveal?: number
  pop?: (i: number, n: number) => number
  accent?: string
}

/** 一行字（**重点** 换 accent 色）：外面挂投影后逐字画，返回宽度 */
export function line(ctx: Ctx, text: string, x: number, y: number, size: number, align: 'left' | 'center' | 'right', o: TextOpt): number {
  if (!text.trim() || size < 1) return 0
  ctx.save()
  if (o.shadow) {
    ctx.shadowColor = o.shadow
    ctx.shadowBlur = size * 0.16
    ctx.shadowOffsetY = size * 0.06
  }
  const w = drawRun(ctx, markup(text), x, y, size, align, { ...o, family: o.family ?? 'sans', weight: o.weight ?? 900 })
  ctx.restore()
  return w
}

/** 字号缩到一行放进 maxW */
export function fit(ctx: Ctx, text: string, size: number, maxW: number, family = 'sans', weight = 900, spacing = 1): number {
  return fitSize(ctx, markup(text), size, maxW, { family, weight, spacing })
}

/** 竖排：每个字一行（标点也占一格） */
export function vline(ctx: Ctx, text: string, x: number, y: number, size: number, o: TextOpt & { gap?: number }): number {
  const list = Array.from(text.replace(/\*\*/g, ''))
  const step = size * (o.gap ?? 1.08)
  const n = list.length
  const y0 = y - ((n - 1) * step) / 2
  list.forEach((ch, i) => {
    const vis = o.reveal === undefined ? 1 : clamp01(o.reveal * n - i)
    if (vis <= 0.01) return
    ctx.save()
    ctx.globalAlpha *= vis
    line(ctx, ch, x, y0 + i * step + (1 - vis) * size * 0.3, size, 'center', { ...o, reveal: undefined })
    ctx.restore()
  })
  return n * step
}

/** 沿圆弧排字。outward = 字头朝外（圆顶上的字）；否则字头朝圆心（圆底下的字，从左往右读） */
export function arcWords(ctx: Ctx, text: string, cx: number, cy: number, r: number, angle: number, size: number, outward: boolean, o: TextOpt): void {
  const chars = plain(text.trim())
  const n = chars.length
  if (!n || r <= 1) return
  setFont(ctx, size, { family: o.family ?? 'sans', weight: o.weight ?? 900 })
  const ws = chars.map((c) => ctx.measureText(c.ch).width * (o.spacing ?? 1.04))
  const total = ws.reduce((a, b) => a + b, 0)
  let along = -total / 2
  for (let i = 0; i < n; i += 1) {
    const mid = along + ws[i] / 2
    along += ws[i]
    const vis = o.reveal === undefined ? 1 : clamp01(o.reveal * n - i)
    if (vis <= 0.02) continue
    const a = outward ? angle + mid / r : angle - mid / r
    ctx.save()
    ctx.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
    ctx.rotate(outward ? a + Math.PI / 2 : a - Math.PI / 2)
    const k = o.pop ? o.pop(i, n) : 0.6 + 0.4 * easeOutBack(vis)
    ctx.scale(k, k)
    ctx.globalAlpha *= vis
    line(ctx, chars[i].ch, 0, 0, size, 'center', { ...o, reveal: undefined, pop: undefined })
    ctx.restore()
  }
}

/** 胶囊 / 牌子标签，中心 (cx,cy)。返回宽高 */
export function tag(ctx: Ctx, text: string, cx: number, cy: number, size: number, o: { bg: string; fg: string; border?: string; borderW?: number; skew?: number; radius?: number; family?: string; italic?: boolean }): { w: number; h: number } {
  const chars = plain(text.trim())
  if (!chars.length) return { w: 0, h: 0 }
  const tw = runWidth(ctx, chars, size, { family: o.family ?? 'sans', weight: 900 })
  const w = tw + size * 1.6
  const h = size * 1.7
  ctx.save()
  ctx.translate(cx, cy)
  if (o.skew) ctx.transform(1, 0, o.skew, 1, 0, 0)
  const path = rrPath(-w / 2, -h / 2, w, h, o.radius ?? h / 2)
  ctx.shadowColor = 'rgba(0,0,0,0.3)'
  ctx.shadowBlur = size * 0.4
  ctx.shadowOffsetY = size * 0.12
  ctx.fillStyle = o.bg
  ctx.fill(path)
  ctx.shadowColor = 'rgba(0,0,0,0)'
  if (o.border) {
    ctx.strokeStyle = o.border
    ctx.lineWidth = o.borderW ?? size * 0.12
    ctx.stroke(path)
  }
  ctx.restore()
  line(ctx, text, cx, cy + size * 0.02, size, 'center', { fill: o.fg, family: o.family, italic: o.italic })
  return { w, h }
}

/** 窗口描边 + 投影（先画，再在里面填内容） */
export function windowBase(ctx: Ctx, path: Path2D, o: { shadow?: number; border?: number; borderColor?: string; glow?: string; glowK?: number }): void {
  ctx.save()
  if (o.glow && (o.glowK ?? 0) > 0.01) {
    ctx.shadowColor = o.glow
    ctx.shadowBlur = (o.shadow ?? 20) * 1.6 * (o.glowK ?? 1)
    ctx.fillStyle = o.glow
    ctx.globalAlpha *= clamp01(o.glowK ?? 1)
    ctx.fill(path)
    ctx.globalAlpha = 1
  }
  if (o.shadow) {
    ctx.shadowColor = 'rgba(0,0,0,0.38)'
    ctx.shadowBlur = o.shadow
    ctx.shadowOffsetY = o.shadow * 0.35
    ctx.fillStyle = '#1b1e25'
    ctx.fill(path)
  }
  ctx.restore()
}

export function windowStroke(ctx: Ctx, path: Path2D, color: string, width: number): void {
  if (width < 0.5) return
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke(path)
  ctx.restore()
}

/** 人物抠像在版面上的缩放：让「头顶到画面底」这一截人高 = targetH */
export function personScaleFor(snap: HTMLCanvasElement, face: Box, targetH: number): number {
  const top = Math.max(0, face.y - face.h * 0.45)
  return targetH / Math.max(1, snap.height - top)
}

/** 共用的开头：是否抠像（必须在动本层之前问）、快照、脸框 */
export function begin(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, tools: Eb2Tools, slot: string): { snap: HTMLCanvasElement; face: Box; matted: boolean } | null {
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot(slot, work)
  if (!snap) return null
  return { snap, face: faceRect(item, box, snap), matted }
}

// ── fx-eb2-frame 外框标题版 ───────────────────────────────────────────

function eb2Frame(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb2Tools): void {
  const { W, H, S: S0, land } = frameOf(work)
  const t = timeOf(item)
  const b0 = begin(work, ctx, box, item, tools, 'eb2-frame')
  if (!b0) return
  const { snap, face, matted } = b0
  const th = THEME[strParam(v, 'theme', 'blue')] ?? THEME.blue
  const frameC = strParam(v, 'frameColor', '').trim() || th.main
  const titleC = strParam(v, 'titleColor', '').trim() || th.main
  const kF = easeOutCubic(enterK(t, v, 0.55))
  const kT = easeOutCubic(enterK(t, v, 0.55, 0.12))
  const kW = easeInOut(enterK(t, v, 0.55, 0.05))
  const kP = enterK(t, v, 0.45, 0.25)
  const [pict] = pictsOf(v, tools, ['img'])
  clearWork(ctx, W, H)
  // 底：主题浅色 + 一点对角渐变
  const bg = ctx.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, '#ffffff')
  bg.addColorStop(1, th.bg)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  const m = S0 * 0.03
  const R0 = S0 * 0.05
  const outer = rrPath(m, m, W - m * 2, H - m * 2, R0)
  ctx.save()
  ctx.globalAlpha = kF
  ctx.shadowColor = rgbaOf(frameC, 0.35)
  ctx.shadowBlur = S0 * 0.03
  ctx.strokeStyle = frameC
  ctx.lineWidth = S0 * 0.012
  ctx.stroke(outer)
  ctx.restore()
  // 标题
  const pad = m + S0 * 0.045
  const titleSize = fit(ctx, strParam(v, 'title', ''), S0 * (land ? 0.07 : 0.088), (land ? W * 0.5 : W - pad * 2) * 0.98)
  const ty = m + S0 * 0.02 + titleSize * 0.85
  const italic = boolParam(v, 'italic', true)
  ctx.save()
  ctx.globalAlpha = kT
  const dx = (1 - kT) * -S0 * 0.08
  line(ctx, strParam(v, 'title', ''), pad + dx, ty, titleSize, 'left', { fill: titleC, italic, weight: 900, shadow: 'rgba(255,255,255,0.6)' })
  const subSize = titleSize * 0.42
  line(ctx, strParam(v, 'sub', ''), pad + dx * 0.6, ty + titleSize * 0.82, subSize, 'left', { fill: th.sub, italic, weight: 800 })
  ctx.restore()
  // 画面窗
  const wx = land ? W * 0.38 : m + S0 * 0.035
  const wy = land ? m + S0 * 0.06 : ty + titleSize * 0.82 + subSize + S0 * 0.03
  const ww = land ? W - wx - m - S0 * 0.035 : W - wx * 2
  const wh = land ? H - wy - m - S0 * 0.06 : H * 0.5
  const win = rrPath(wx, wy, ww, wh, S0 * 0.035)
  ctx.save()
  windowBase(ctx, win, { shadow: S0 * 0.025 })
  ctx.clip(win)
  ctx.beginPath()
  ctx.rect(wx, wy, ww * kW, wh)
  ctx.clip()
  brollFill(ctx, pict, snap, matted, wx, wy, ww, wh, 0)
  ctx.restore()
  windowStroke(ctx, win, frameC, S0 * 0.006)
  // 人物
  const where = strParam(v, 'person', 'corner')
  if (where === 'none' || kP <= 0) return
  const onRight = where === 'right'
  const pop = easeOutBack(kP)
  if (matted) {
    const s = personScaleFor(snap, face, (land ? H * 0.78 : H * 0.5) * pop)
    const plain0 = strParam(v, 'outline', 'solid') === 'none'
    ctx.save()
    ctx.clip(outer)
    ctx.globalAlpha = clamp01(kP * 2)
    placePerson(ctx, snap, face, onRight ? (land ? W * 0.8 : W * 0.7) : land ? W * 0.2 : W * 0.3, H - m, s, () => {
      if (plain0) {
        ctx.shadowColor = 'rgba(0,0,0,0.35)'
        ctx.shadowBlur = (S0 * 0.03) / s
        ctx.shadowOffsetX = (S0 * 0.008) / s
      } else personOutline(ctx, snap, 'solid', '#ffffff', S0 * 0.012 / s, 0)
      ctx.drawImage(snap, 0, 0)
    })
    ctx.restore()
  } else {
    warnNoMatte('fx-eb2-frame')
    const pw = land ? W * 0.28 : W * 0.44
    const ph = pw * 1.18
    const px = onRight ? W - m - S0 * 0.035 - pw : m + S0 * 0.035
    const py = H - m - ph - S0 * 0.035
    ctx.save()
    ctx.globalAlpha = clamp01(kP * 2)
    ctx.translate(px + pw / 2, py + ph / 2)
    ctx.scale(pop, pop)
    ctx.translate(-(px + pw / 2), -(py + ph / 2))
    const path = rrPath(px, py, pw, ph, S0 * 0.03)
    windowBase(ctx, path, { shadow: S0 * 0.03 })
    portrait(ctx, snap, face, px, py, pw, ph, { round: S0 * 0.03, faceFrac: 0.36 })
    windowStroke(ctx, path, '#ffffff', S0 * 0.01)
    ctx.restore()
  }
}

/** #rrggbb → rgba() */
export function rgbaOf(hex: string, a: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return `rgba(0,0,0,${a})`
  const n = parseInt(m[1], 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

// ── fx-eb2-avatar 圆头像标题版 ─────────────────────────────────────────

function eb2Avatar(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb2Tools): void {
  const { W, H, S: S0, land } = frameOf(work)
  const t = timeOf(item)
  const b0 = begin(work, ctx, box, item, tools, 'eb2-avatar')
  if (!b0) return
  const { snap, face, matted } = b0
  const [pict] = pictsOf(v, tools, ['img'])
  const kA = enterK(t, v, 0.5)
  const kT = easeOutCubic(enterK(t, v, 0.5, 0.15))
  const kW = easeOutCubic(enterK(t, v, 0.55, 0.08))
  clearWork(ctx, W, H)
  backdrop(ctx, W, H, strParam(v, 'bg', 'blur'), snap, strParam(v, 'bgColor', '#14161c'), t, matted)
  const right = strParam(v, 'side', 'left') === 'right'
  const r = land ? H * 0.2 : W * 0.2
  const cx = land ? W * 0.17 : right ? W * 0.76 : W * 0.25
  const cy = land ? H * 0.3 : H * 0.17
  // 下方大画面窗
  const wx = land ? W * 0.36 : W * 0.06
  const wy = land ? H * 0.1 : cy + r + S0 * 0.06
  const ww = land ? W * 0.58 : W * 0.88
  const wh = land ? H * 0.8 : H * 0.44
  ctx.save()
  ctx.globalAlpha = kW
  ctx.translate(0, (1 - kW) * S0 * 0.08)
  const win = rrPath(wx, wy, ww, wh, S0 * 0.03)
  windowBase(ctx, win, { shadow: S0 * 0.03 })
  ctx.save()
  ctx.clip(win)
  brollFill(ctx, pict, snap, matted, wx, wy, ww, wh, 1)
  ctx.restore()
  windowStroke(ctx, win, 'rgba(255,255,255,0.75)', S0 * 0.004)
  ctx.restore()
  // 圆头像
  if (kA > 0) {
    const pop = easeOutBack(kA)
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(pop, pop)
    ctx.translate(-cx, -cy)
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.4)'
    ctx.shadowBlur = S0 * 0.03
    ctx.fillStyle = strParam(v, 'ring', '#ffffff')
    ctx.fill(circlePath(cx, cy, r + S0 * 0.009))
    ctx.restore()
    portrait(ctx, snap, face, cx - r, cy - r, r * 2, r * 2, {
      circle: true,
      faceFrac: 0.4,
      faceY: 0.46,
      backing: matted ? '#e9e2d6' : undefined,
      popHead: boolParam(v, 'popHead', true),
      matted
    })
    ctx.restore()
  }
  // 标题
  const tx = land ? W * 0.04 : right ? W * 0.06 : cx + r + S0 * 0.045
  const tw = land ? W * 0.3 : right ? cx - r - S0 * 0.045 - tx : W - tx - W * 0.05
  const title = strParam(v, 'title', '')
  const size = fit(ctx, title, S0 * 0.085, tw)
  const ty = land ? cy + r + size * 1.2 : cy - size * 0.3
  ctx.save()
  ctx.globalAlpha = kT
  const off = (1 - kT) * S0 * 0.08 * (right ? -1 : 1)
  line(ctx, title, tx + off, ty, size, 'left', { fill: '#ffffff', italic: true, stroke: 'rgba(0,0,0,0.55)', strokeW: size * 0.05, shadow: 'rgba(0,0,0,0.5)' })
  const sub = strParam(v, 'sub', '')
  const subSize = fit(ctx, sub, size * 0.45, tw)
  line(ctx, sub, tx + off * 0.6, ty + size * 0.85, subSize, 'left', { fill: strParam(v, 'subColor', '#ffd23a'), italic: true, stroke: '#1a1a1a', strokeW: subSize * 0.12 })
  ctx.restore()
}

// ── fx-eb2-split 上下分屏 ─────────────────────────────────────────────

function eb2Split(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb2Tools): void {
  const { W, H, S: S0 } = frameOf(work)
  const t = timeOf(item)
  const b0 = begin(work, ctx, box, item, tools, 'eb2-split')
  if (!b0) return
  const { snap, face, matted } = b0
  const [pict] = pictsOf(v, tools, ['img'])
  const k = easeOutCubic(enterK(t, v, 0.5))
  const kTab = enterK(t, v, 0.4, 0.3)
  const personTop = strParam(v, 'order', 'personTop') !== 'brollTop'
  const yMid = H * numParam(v, 'ratio', 0.5)
  const slant = strParam(v, 'cut', 'straight') === 'slant'
  const d = slant ? W * 0.07 : 0
  const yl = yMid + d
  const yr = yMid - d
  const top = new Path2D()
  top.moveTo(0, 0)
  top.lineTo(W, 0)
  top.lineTo(W, yr)
  top.lineTo(0, yl)
  top.closePath()
  const bottom = new Path2D()
  bottom.moveTo(0, yl)
  bottom.lineTo(W, yr)
  bottom.lineTo(W, H)
  bottom.lineTo(0, H)
  bottom.closePath()
  const personPath = personTop ? top : bottom
  const brollPath = personTop ? bottom : top
  const pTop = personTop ? 0 : Math.min(yl, yr)
  const pH = personTop ? Math.max(yl, yr) : H - pTop
  clearWork(ctx, W, H)
  // 画面那一半
  ctx.save()
  ctx.translate(0, (1 - k) * (personTop ? H * 0.25 : -H * 0.25))
  ctx.clip(brollPath)
  const bTop = personTop ? Math.min(yl, yr) : 0
  const bH = personTop ? H - bTop : Math.max(yl, yr)
  brollFill(ctx, pict, snap, matted, 0, bTop, W, bH, 2)
  ctx.restore()
  // 人物那一半
  ctx.save()
  ctx.translate(0, (1 - k) * (personTop ? -H * 0.25 : H * 0.25))
  ctx.clip(personPath)
  if (matted) {
    backdrop(ctx, W, H, 'tech', null, '#000', t, true)
    const s = personScaleFor(snap, face, pH * 1.15)
    placePerson(ctx, snap, face, W / 2, pTop + pH + pH * 0.12, s, () => {
      personOutline(ctx, snap, 'solid', '#ffffff', (S0 * 0.009) / s, 0)
      ctx.drawImage(snap, 0, 0)
    })
  } else {
    const xf = framing(snap, face, 0, pTop, W, pH, 0.34, personTop ? 0.42 : 0.4)
    drawXf(ctx, snap, snap.width, snap.height, xf)
  }
  ctx.restore()
  // 分界线
  ctx.save()
  ctx.globalAlpha = k
  ctx.strokeStyle = strParam(v, 'lineColor', '#ffffff')
  ctx.lineWidth = S0 * 0.008
  ctx.shadowColor = 'rgba(0,0,0,0.4)'
  ctx.shadowBlur = S0 * 0.015
  ctx.beginPath()
  ctx.moveTo(-2, yl)
  ctx.lineTo(W + 2, yr)
  ctx.stroke()
  ctx.restore()
  // 接缝标签
  const text = strParam(v, 'tab', '')
  if (!text.trim() || kTab <= 0) return
  const style = strParam(v, 'tabStyle', 'pill')
  const pop = easeOutBack(kTab)
  ctx.save()
  ctx.globalAlpha = clamp01(kTab * 2)
  if (style === 'dark') {
    const size = S0 * 0.045
    const lx = W * 0.07
    const ly = (personTop ? Math.min(yl, yr) : Math.max(yl, yr)) + (personTop ? size * 1.5 : -size * 1.5)
    const label = `· ${text.trim()}`
    const tw = runWidth(ctx, plain(label), size, { family: 'serif', weight: 800 })
    ctx.fillStyle = 'rgba(20,24,32,0.72)'
    ctx.fill(rrPath(lx - size * 0.4, ly - size * 0.8, (tw + size * 0.8) * pop, size * 1.6, size * 0.15))
    line(ctx, label, lx, ly, size, 'left', { fill: '#ffffff', family: 'serif', weight: 800, reveal: kTab })
  } else {
    const size = S0 * 0.05
    const cx = style === 'slant' ? W * 0.6 : W / 2
    const cy = (yl + yr) / 2 + (style === 'slant' ? -size * 1.1 : 0)
    ctx.translate(cx, cy)
    ctx.scale(pop, pop)
    ctx.translate(-cx, -cy)
    if (style === 'slant') {
      tag(ctx, text, cx, cy, size, { bg: '#1f5bdc', fg: '#ffffff', skew: -0.22, radius: size * 0.2, italic: true })
      tag(ctx, '— SPECIAL CUT —', cx - size * 1.6, cy + size * 1.25, size * 0.42, { bg: '#ffd23a', fg: '#1b2a55', skew: -0.22, radius: size * 0.08 })
    } else {
      tag(ctx, text, cx, cy, size, { bg: strParam(v, 'tabColor', '#1d9a5b'), fg: '#ffffff', border: '#ffffff', borderW: size * 0.12 })
    }
  }
  ctx.restore()
}

// ── fx-eb2-bands 三段条带 ─────────────────────────────────────────────

function eb2Bands(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb2Tools): void {
  const { W, H, S: S0 } = frameOf(work)
  const t = timeOf(item)
  const b0 = begin(work, ctx, box, item, tools, 'eb2-bands')
  if (!b0) return
  const { snap, face, matted } = b0
  const words = listOf(strParam(v, 'words', '草莓|蓝莓|蔓越莓')).slice(0, 4)
  const n = clamp(words.length || 3, 2, 4)
  const picts = pictsOf(v, tools, ['img', 'img2', 'img3'])
  const rows = strParam(v, 'dir', 'rows') !== 'cols'
  const times = timesOf(strParam(v, 'times', ''))
  let active = -1
  if (times.length) for (let i = 0; i < n; i += 1) if (times[i] !== undefined && t >= times[i]) active = i
  const person = strParam(v, 'person', 'corner')
  const mid = person === 'middle' ? Math.floor(n / 2) : -1
  const giant = strParam(v, 'wordStyle', 'giant') !== 'capsule'
  const bandC = strParam(v, 'bandColor', '').trim()
  const wordC = strParam(v, 'wordColor', '').trim()
  clearWork(ctx, W, H)
  ctx.fillStyle = bandC || '#0d0f13'
  ctx.fillRect(0, 0, W, H)
  const gap = S0 * 0.004
  for (let i = 0; i < n; i += 1) {
    const k = easeOutCubic(enterK(t, v, 0.6, i * 0.1))
    if (k <= 0) continue
    const x = rows ? 0 : (W * i) / n
    const y = rows ? (H * i) / n : 0
    const w = rows ? W : W / n
    const h = rows ? H / n : H
    const lit = active < 0 || active === i
    const zoom = lit && active === i ? 1 + 0.04 * easeOutCubic(clamp01((t - (times[i] ?? 0)) / 0.4)) : 1
    ctx.save()
    const dir = i % 2 === 0 ? -1 : 1
    ctx.translate(rows ? (1 - k) * W * dir : 0, rows ? 0 : (1 - k) * H * dir)
    ctx.beginPath()
    ctx.rect(x + (rows ? 0 : gap / 2), y + (rows ? gap / 2 : 0), w - (rows ? 0 : gap), h - (rows ? gap : 0))
    ctx.clip()
    ctx.translate(x + w / 2, y + h / 2)
    ctx.scale(zoom, zoom)
    ctx.translate(-(x + w / 2), -(y + h / 2))
    const filter = lit ? '' : 'grayscale(1) brightness(0.55)'
    if (i === mid) {
      if (filter) ctx.filter = filter
      if (matted) {
        backdrop(ctx, W, H, 'tech', null, '#000', t, true)
        const s = personScaleFor(snap, face, h * 1.2)
        placePerson(ctx, snap, face, x + w / 2, y + h + h * 0.15, s, () => ctx.drawImage(snap, 0, 0))
      } else drawXf(ctx, snap, snap.width, snap.height, framing(snap, face, x, y, w, h, 0.5, 0.45))
      ctx.filter = 'none'
    } else brollFill(ctx, picts[i % 3], snap, matted, x, y, w, h, i, filter)
    // 套色：每条画面上正片叠底压一层条带色（双色印刷感），讲到的那条压得浅一些
    if (bandC) {
      ctx.globalCompositeOperation = 'multiply'
      ctx.globalAlpha = lit ? 0.55 : 0.8
      ctx.fillStyle = bandC
      ctx.fillRect(x, y, w, h)
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1
    }
    ctx.restore()
    // 字
    const word = words[i] ?? ''
    if (!word) continue
    ctx.save()
    ctx.globalAlpha = k * (lit ? 1 : 0.55)
    if (giant) {
      if (rows) {
        // 中间那条放人物、或左下角有人物小窗的最后一条：字挪到右边，不压人
        const dodge = i === mid || (person === 'corner' && i === n - 1)
        const size = Math.min(h * 0.62, fit(ctx, word, h * 0.62, w * (i === mid ? 0.4 : dodge ? 0.5 : 0.8), 'serif', 900, 1.08))
        const wx = i === mid ? x + w * 0.8 : dodge ? x + w * 0.7 : x + w / 2
        line(ctx, word, wx, y + h / 2, size, 'center', { fill: wordC || 'rgba(255,255,255,0.86)', family: 'serif', weight: 900, spacing: 1.08, shadow: 'rgba(0,0,0,0.45)', reveal: k })
      } else {
        const size = Math.min(w * 0.62, (h * 0.5) / Math.max(1, Array.from(word).length))
        vline(ctx, word, x + w / 2, y + h * 0.36, size, { fill: wordC || 'rgba(255,255,255,0.9)', family: 'serif', weight: 900, shadow: 'rgba(0,0,0,0.5)', reveal: k })
      }
    } else {
      const size = S0 * 0.048
      const chars = Array.from(word)
      const ch = chars.length * size * 1.12 + size * 0.9
      const cxp = rows ? x + w - size * 1.4 : x + w / 2
      const cyp = rows ? y + h / 2 : y + h * 0.3
      ctx.fillStyle = 'rgba(255,255,255,0.35)'
      ctx.fill(rrPath(cxp - size * 0.75, cyp - ch / 2, size * 1.5, ch, size * 0.3))
      vline(ctx, word, cxp, cyp, size, { fill: wordC || '#ffffff', weight: 900, shadow: 'rgba(0,0,0,0.4)', reveal: k })
    }
    ctx.restore()
  }
  // 左下人物小窗
  if (person !== 'corner') return
  const kP = enterK(t, v, 0.45, 0.3)
  if (kP <= 0) return
  const pop = easeOutBack(kP)
  const pw = rows ? W * 0.36 : W * 0.4
  const ph = pw * 1.05
  const px = W * 0.08
  const py = H * 0.93 - ph
  ctx.save()
  ctx.translate(px + pw / 2, py + ph / 2)
  ctx.scale(pop, pop)
  ctx.translate(-(px + pw / 2), -(py + ph / 2))
  const path = rrPath(px, py, pw, ph, S0 * 0.025)
  windowBase(ctx, path, { shadow: S0 * 0.03 })
  portrait(ctx, snap, face, px, py, pw, ph, { round: S0 * 0.025, faceFrac: 0.42, backing: matted ? '#efe6d4' : undefined })
  windowStroke(ctx, path, '#f2e2b4', S0 * 0.009)
  ctx.restore()
}

// ── fx-eb2-slant 斜切三段 ─────────────────────────────────────────────

function eb2Slant(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb2Tools): void {
  const { W, H, S: S0, land } = frameOf(work)
  const t = timeOf(item)
  const b0 = begin(work, ctx, box, item, tools, 'eb2-slant')
  if (!b0) return
  const { snap, face, matted } = b0
  const [pict] = pictsOf(v, tools, ['img'])
  const tan = Math.tan((numParam(v, 'angle', -7) * Math.PI) / 180)
  const y1 = H * (land ? 0.24 : 0.25)
  const y2 = H * (land ? 0.72 : 0.7)
  const d = (tan * W) / 2
  const band = (a: number, b: number): Path2D => {
    const p = new Path2D()
    p.moveTo(-2, a - d)
    p.lineTo(W + 2, a + d)
    p.lineTo(W + 2, b + d)
    p.lineTo(-2, b - d)
    p.closePath()
    return p
  }
  const kTop = easeOutCubic(enterK(t, v, 0.6))
  const kMid = easeOutCubic(enterK(t, v, 0.6, 0.08))
  const kBot = easeOutCubic(enterK(t, v, 0.6, 0.18))
  clearWork(ctx, W, H)
  // 顶部：本画面虚化压暗（抠像时科技暗底）+ 文案
  ctx.save()
  ctx.clip(band(-H, y1))
  ctx.globalAlpha = kTop
  if (matted) backdrop(ctx, W, H, 'tech', null, '#000', t, true)
  else blurInto(ctx, snap, W, H, S0 * 0.05, 0.45)
  ctx.restore()
  const title = strParam(v, 'title', '')
  if (title.trim()) {
    const size = fit(ctx, title, S0 * 0.065, W * 0.84, 'sans', 900, 1.12)
    ctx.save()
    ctx.globalAlpha = kTop
    line(ctx, title, W / 2, y1 * 0.5, size, 'center', { fill: strParam(v, 'titleColor', '#ffffff'), spacing: 1.12, shadow: 'rgba(0,0,0,0.5)', reveal: kTop })
    ctx.restore()
  }
  // 中间：人物
  ctx.save()
  ctx.translate((1 - kMid) * -W, 0)
  ctx.clip(band(y1, y2))
  if (matted) {
    ctx.fillStyle = '#d7d2c9'
    ctx.fillRect(0, 0, W, H)
    const s = personScaleFor(snap, face, (y2 - y1) * 1.25)
    placePerson(ctx, snap, face, W / 2, y2 + (y2 - y1) * 0.15, s, () => ctx.drawImage(snap, 0, 0))
  } else drawXf(ctx, snap, snap.width, snap.height, framing(snap, face, 0, y1 - Math.abs(d), W, y2 - y1 + Math.abs(d) * 2, 0.42, 0.42))
  ctx.restore()
  // 底部：画面
  ctx.save()
  ctx.translate((1 - kBot) * W, 0)
  ctx.clip(band(y2, H * 2))
  brollFill(ctx, pict, snap, matted, 0, y2 - Math.abs(d), W, H - y2 + Math.abs(d), 3)
  ctx.restore()
  // 两条白线
  ctx.save()
  ctx.strokeStyle = strParam(v, 'lineColor', '#ffffff')
  ctx.lineWidth = S0 * 0.006
  ctx.shadowColor = 'rgba(0,0,0,0.35)'
  ctx.shadowBlur = S0 * 0.012
  for (const [y, k] of [
    [y1, kMid],
    [y2, kBot]
  ] as Array<[number, number]>) {
    if (k <= 0) continue
    ctx.beginPath()
    ctx.moveTo(-2, y - d)
    ctx.lineTo(-2 + (W + 4) * k, y - d + 2 * d * k)
    ctx.stroke()
  }
  ctx.restore()
}

// ── fx-eb2-cutout 抠像描边换底 ─────────────────────────────────────────

function eb2Cutout(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb2Tools): void {
  const { W, H, S: S0 } = frameOf(work)
  const t = timeOf(item)
  const b0 = begin(work, ctx, box, item, tools, 'eb2-cutout')
  if (!b0) return
  const { snap, face, matted } = b0
  const k = enterK(t, v, 0.5)
  const kLine = easeOutCubic(enterK(t, v, 0.7, 0.12))
  const mode = strParam(v, 'outline', 'dash')
  const color = strParam(v, 'outlineColor', '#ffffff')
  const lw = numParam(v, 'lineW', 7) * (S0 / 1080)
  const gap = numParam(v, 'gap', 14) * (S0 / 1080)
  clearWork(ctx, W, H)
  backdrop(ctx, W, H, strParam(v, 'bg', 'tech'), snap, strParam(v, 'bgColor', '#14161c'), t, matted, pictsOf(v, tools, ['img'])[0])
  const sc = numParam(v, 'personScale', 0.92) * (0.9 + 0.1 * easeOutBack(k))
  const yOff = numParam(v, 'personY', 0.03) * H
  const fcx = face.x + face.w / 2
  // 人物以「脸心 x、画面底」为锚缩放，横向往中间收一点
  const ax = lerp(fcx, W / 2, 0.5)
  if (matted) {
    ctx.save()
    ctx.globalAlpha = clamp01(k * 2.5)
    const faceOn = placePerson(ctx, snap, { ...face, x: face.x, y: face.y }, ax, H + yOff, sc, () => {
      personOutline(ctx, snap, mode, color, lw / sc, gap / sc, kLine, [fcx, face.y + face.h * 2])
      ctx.drawImage(snap, 0, 0)
    })
    ctx.restore()
    const label = strParam(v, 'label', '')
    if (label.trim()) {
      const size = fit(ctx, label, S0 * 0.06, faceOn.w * 2.3, 'sans', 900, 1.14)
      ctx.save()
      ctx.globalAlpha = enterK(t, v, 0.4, 0.35)
      line(ctx, label, faceOn.x + faceOn.w / 2, faceOn.y + faceOn.h * 2.35, size, 'center', {
        fill: strParam(v, 'labelColor', '#2f6bff'),
        italic: true,
        spacing: 1.14,
        reveal: enterK(t, v, 0.5, 0.35)
      })
      ctx.restore()
    }
    return
  }
  // 没抠像：圆角人像窗 + 窗外一圈虚线
  warnNoMatte('fx-eb2-cutout')
  const pw = W * 0.8 * sc
  const ph = Math.min(H * 0.7, pw * 1.35)
  const px = W / 2 - pw / 2
  const py = H * 0.52 - ph / 2 + yOff
  ctx.save()
  ctx.globalAlpha = clamp01(k * 2.5)
  const path = rrPath(px, py, pw, ph, S0 * 0.04)
  windowBase(ctx, path, { shadow: S0 * 0.035 })
  portrait(ctx, snap, face, px, py, pw, ph, { round: S0 * 0.04, faceFrac: 0.3 })
  if (mode !== 'none') {
    ctx.save()
    ctx.strokeStyle = color
    ctx.lineWidth = lw
    if (mode === 'dash') ctx.setLineDash([lw * 3, lw * 2.2])
    const g = mode === 'dash' ? gap + lw : lw / 2
    ctx.lineDashOffset = -t * lw * 4
    ctx.stroke(rrPath(px - g, py - g, pw + g * 2, ph + g * 2, S0 * 0.04 + g))
    ctx.restore()
  }
  ctx.restore()
}

// ── fx-eb2-behind 巨字在人后 ───────────────────────────────────────────

export function bigLook(ctx: Ctx, look: string, size: number): TextOpt {
  switch (look) {
    case 'cream':
      return { fill: '#f6edd3', family: 'sans', weight: 900, shadow: 'rgba(0,0,0,0.35)' }
    case 'gold': {
      const g = ctx.createLinearGradient(0, -size * 0.5, 0, size * 0.5)
      g.addColorStop(0, '#fff3c8')
      g.addColorStop(0.42, '#e0b24a')
      g.addColorStop(0.58, '#9a6418')
      g.addColorStop(1, '#f4d27a')
      return { fill: g as unknown as string, family: 'sans', weight: 900, shadow: 'rgba(0,0,0,0.45)' }
    }
    case 'gray':
      return { fill: 'rgba(225,225,225,0.62)', family: 'sans', weight: 900 }
    case 'outline':
      return { fill: 'rgba(0,0,0,0)', family: 'sans', weight: 900, stroke: '#ffffff', strokeW: size * 0.025 }
    case 'streak':
      return { fill: '#ffffff', family: 'sans', weight: 900, shadow: 'rgba(0,0,0,0.3)' }
    default:
      return { fill: '#ffffff', family: 'serif', weight: 900, shadow: 'rgba(0,0,0,0.35)' }
  }
}

function eb2Behind(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb2Tools): void {
  const { W, H } = frameOf(work)
  const t = timeOf(item)
  const b0 = begin(work, ctx, box, item, tools, 'eb2-behind')
  if (!b0) return
  const { snap, face, matted } = b0
  const text = strParam(v, 'text', '').trim()
  if (!text) return
  const look = strParam(v, 'look', 'white')
  const layout = strParam(v, 'layout', 'row')
  const anim = strParam(v, 'anim', 'rise')
  const raw = enterK(t, v, 0.55)
  const k = easeOutCubic(raw)
  const size0 = numParam(v, 'size', 0.3) * W
  const yGiven = numParam(v, 'yPos', 0)
  const cy = yGiven > 0.001 ? yGiven * H : matted ? face.y + face.h * 0.12 : Math.max(size0 * 0.62, face.y - size0 * 0.55)
  const paintText = (): void => {
    const groups: Array<{ s: string; x: number; y: number; vertical?: boolean }> = []
    let size = size0
    if (layout === 'sides') {
      const list = Array.from(text)
      const half = Math.ceil(list.length / 2)
      const L = list.slice(0, half).join('')
      const Rr = list.slice(half).join('')
      const roomL = face.x + face.w * 0.3
      const roomR = W - (face.x + face.w * 0.7)
      size = Math.min(size0 * 1.1, fit(ctx, L, size0 * 1.1, roomL * 0.92, 'sans', 900), Rr ? fit(ctx, Rr, size0 * 1.1, roomR * 0.92, 'sans', 900) : size0)
      groups.push({ s: L, x: roomL / 2, y: cy })
      if (Rr) groups.push({ s: Rr, x: W - roomR / 2, y: cy })
    } else if (layout === 'vertical') {
      const n = Array.from(text).length
      size = Math.min(size0, (H * 0.6) / Math.max(1, n))
      const leftRoom = face.x
      const rightRoom = W - face.x - face.w
      const x = leftRoom > rightRoom ? Math.max(size * 0.7, face.x - size * 0.3) : Math.min(W - size * 0.7, face.x + face.w + size * 0.3)
      groups.push({ s: text, x, y: yGiven > 0.001 ? cy : H * 0.4, vertical: true })
    } else {
      size = Math.min(size0, fit(ctx, text, size0, W * 0.94, look === 'white' ? 'serif' : 'sans', 900, 1.02))
      groups.push({ s: text, x: W / 2, y: cy })
    }
    const o = bigLook(ctx, look, size)
    let dx = 0
    let dy = 0
    let sc = 1
    let alpha = k
    if (anim === 'rise') dy = (1 - k) * size * 0.7
    else if (anim === 'drop') {
      const e = easeOutBack(raw)
      dy = -(1 - e) * size * 1.2
      alpha = clamp01(raw * 3)
    } else if (anim === 'zoom') {
      sc = 1 + (1 - k) * 0.8
      alpha = clamp01(raw * 2)
    } else if (anim === 'streak') {
      dx = (1 - k) * W * 0.6
      alpha = clamp01(raw * 2)
    }
    const streak = look === 'streak' || (anim === 'streak' && raw < 1)
    for (const gr of groups) {
      ctx.save()
      ctx.globalAlpha *= alpha
      ctx.translate(gr.x + dx, gr.y + dy)
      ctx.scale(sc, sc)
      if (streak) {
        // 拉丝：右侧拖一串越来越淡、横向糊开的影子
        const len = look === 'streak' ? size * 0.9 : (1 - k) * size * 2
        for (let i = 6; i >= 1; i -= 1) {
          ctx.save()
          ctx.globalAlpha *= 0.12 * (1 - i / 7)
          ctx.filter = `blur(${(size * 0.02 * i).toFixed(1)}px)`
          if (gr.vertical) vline(ctx, gr.s, 0, (len * i) / 6, size, { ...o, shadow: undefined })
          else line(ctx, gr.s, (len * i) / 6, 0, size, 'center', { ...o, shadow: undefined, spacing: 1.02 })
          ctx.restore()
        }
      }
      if (gr.vertical) vline(ctx, gr.s, 0, 0, size, { ...o, reveal: anim === 'rise' ? clamp01(raw * 1.3) : undefined })
      else line(ctx, gr.s, 0, 0, size, 'center', { ...o, spacing: 1.02, reveal: anim === 'rise' ? clamp01(raw * 1.3) : undefined })
      ctx.restore()
    }
  }
  if (matted) {
    clearWork(ctx, W, H)
    paintText()
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(snap, 0, 0)
    ctx.restore()
  } else paintText()
  // 叠在大字上的小字（在人前面）
  const sub = strParam(v, 'sub', '')
  if (sub.trim()) {
    const kS = enterK(t, v, 0.4, 0.3)
    const size = fit(ctx, sub, size0 * 0.32, W * 0.8)
    ctx.save()
    ctx.globalAlpha = kS
    line(ctx, sub, W / 2, cy + size0 * 0.05 + (1 - easeOutCubic(kS)) * size * 0.5, size, 'center', {
      fill: strParam(v, 'subColor', '#ffe14d'),
      stroke: '#1a1a1a',
      strokeW: size * 0.1,
      shadow: 'rgba(0,0,0,0.4)',
      reveal: kS
    })
    ctx.restore()
  }
}

// ── fx-eb2-ring 圆形环绕 ──────────────────────────────────────────────

function eb2Ring(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb2Tools): void {
  const { W, H, S: S0 } = frameOf(work)
  const t = timeOf(item)
  const b0 = begin(work, ctx, box, item, tools, 'eb2-ring')
  if (!b0) return
  const { snap, face, matted } = b0
  const kC = enterK(t, v, 0.55)
  const kWords = enterK(t, v, 0.7, 0.25)
  const r = (numParam(v, 'size', 0.64) * Math.min(W, H * 0.8)) / 2
  const fcx = face.x + face.w / 2
  const cx = clamp(lerp(fcx, W / 2, 0.6), r + S0 * 0.02, W - r - S0 * 0.02)
  const cy = clamp(face.y + face.h * 0.8, r + S0 * 0.18, H - r - S0 * 0.12)
  clearWork(ctx, W, H)
  backdrop(ctx, W, H, strParam(v, 'bg', 'blur'), snap, strParam(v, 'bgColor', '#14161c'), t, matted)
  const pop = easeOutBack(kC)
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(Math.max(0.01, pop), Math.max(0.01, pop))
  ctx.translate(-cx, -cy)
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.45)'
  ctx.shadowBlur = S0 * 0.04
  ctx.fillStyle = '#1b1e25'
  ctx.fill(circlePath(cx, cy, r))
  ctx.restore()
  const xf = portrait(ctx, snap, face, cx - r, cy - r, r * 2, r * 2, { circle: true, faceFrac: 0.34, faceY: 0.42, backing: matted ? '#d8b590' : undefined })
  // 圆圈
  const ring = strParam(v, 'ring', 'white')
  ctx.save()
  if (ring === 'white') {
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = S0 * 0.01
    ctx.stroke(circlePath(cx, cy, r))
  } else if (ring === 'dash') {
    ctx.strokeStyle = '#ff8fab'
    ctx.lineWidth = S0 * 0.008
    ctx.setLineDash([S0 * 0.035, S0 * 0.022])
    ctx.lineDashOffset = -t * S0 * 0.05
    ctx.stroke(circlePath(cx, cy, r * 1.08))
  } else if (ring === 'glow') {
    ctx.strokeStyle = '#ffe08a'
    ctx.shadowColor = '#ffcf4a'
    ctx.shadowBlur = S0 * 0.04
    ctx.lineWidth = S0 * 0.008
    ctx.stroke(circlePath(cx, cy, r))
  }
  ctx.restore()
  // 头部出圈
  if (matted && boolParam(v, 'popHead', true)) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(cx - r * 1.02, cy - r * 2, r * 2.04, r * 2)
    ctx.clip()
    ctx.save()
    ctx.translate(xf.dx, xf.dy)
    ctx.scale(xf.s, xf.s)
    if (ring === 'white') personOutline(ctx, snap, 'solid', '#ffffff', (S0 * 0.008) / xf.s, 0)
    ctx.drawImage(snap, 0, 0)
    ctx.restore()
    ctx.restore()
  }
  ctx.restore()
  // 字
  const mode = strParam(v, 'mode', 'three')
  if (mode === 'none' || kWords <= 0) return
  const color = strParam(v, 'textColor', '#fff3c4')
  const o: TextOpt = { fill: color, weight: 900, stroke: 'rgba(20,16,10,0.85)', strokeW: S0 * 0.006, shadow: 'rgba(0,0,0,0.45)', reveal: kWords }
  if (mode === 'arc') {
    const size = S0 * 0.055
    arcWords(ctx, strParam(v, 'arc', ''), cx, cy, r + size * 1.2, -Math.PI / 2, size, true, { ...o, spacing: 1.35 })
    return
  }
  const words = listOf(strParam(v, 'words', ''))
  const big = S0 * 0.11
  const small = S0 * 0.09
  if (words[0]) arcWords(ctx, words[0], cx, cy, r + big * 0.62, -Math.PI / 2, big, true, o)
  if (words[1]) arcWords(ctx, words[1], cx, cy, r + small * 0.68, Math.PI * 0.76, small, false, o)
  if (words[2]) arcWords(ctx, words[2], cx, cy, r + small * 0.68, Math.PI * 0.24, small, false, o)
}

// ── fx-eb2-corners 四角巨字 ───────────────────────────────────────────

function speedLines(ctx: Ctx, W: number, H: number, cx: number, cy: number, t: number, color: string): void {
  const far = Math.hypot(W, H)
  const S0 = Math.min(W, H)
  ctx.save()
  ctx.fillStyle = color
  const seed = Math.floor(t * 12)
  ctx.beginPath()
  for (let i = 0; i < 90; i += 1) {
    const a = ((i + hash(i * 1.7 + seed) * 0.8) / 90) * TAU
    const inner = S0 * (0.42 + hash(i * 3.3 + seed * 1.3) * 0.25)
    const half = 0.004 + hash(i * 5.1) * 0.01
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner)
    ctx.lineTo(cx + Math.cos(a - half) * far, cy + Math.sin(a - half) * far)
    ctx.lineTo(cx + Math.cos(a + half) * far, cy + Math.sin(a + half) * far)
    ctx.closePath()
  }
  ctx.fill()
  ctx.restore()
}

function eb2Corners(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb2Tools): void {
  const { W, H, S: S0, land } = frameOf(work)
  const t = timeOf(item)
  const b0 = begin(work, ctx, box, item, tools, 'eb2-corners')
  if (!b0) return
  const { snap, face, matted } = b0
  const chars = Array.from(strParam(v, 'text', '出其不意').replace(/\s+/g, '')).slice(0, 4)
  const win = strParam(v, 'win', 'round')
  const stagger = numParam(v, 'stagger', 0.12)
  const kW = easeOutCubic(enterK(t, v, 0.35))
  const ww = land ? H * 0.62 : W * 0.6
  const wh = land ? H * 0.72 : H * 0.48
  const wx = W / 2 - ww / 2
  const wy = H * (land ? 0.5 : 0.47) - wh / 2
  // 每个字砸下来那一下画面跟着震
  let shake = 0
  for (let i = 0; i < 4; i += 1) {
    const u = t - numParam(v, 'inSec', 0.35) * 0.6 - i * stagger
    if (u > 0 && u < 0.18) shake = Math.max(shake, (1 - u / 0.18) * S0 * 0.008)
  }
  const sx = Math.sin(t * 90) * shake
  const sy = Math.cos(t * 77) * shake
  clearWork(ctx, W, H)
  if (win === 'full') {
    if (matted) backdrop(ctx, W, H, strParam(v, 'bg', 'blur'), snap, strParam(v, 'bgColor', '#14161c'), t, true)
    ctx.drawImage(snap, sx, sy)
  } else {
    backdrop(ctx, W, H, strParam(v, 'bg', 'blur'), snap, strParam(v, 'bgColor', '#14161c'), t, matted)
    if (boolParam(v, 'speed', false)) speedLines(ctx, W, H, W / 2, H * 0.47, t, strParam(v, 'bg', 'blur') === 'white' ? 'rgba(20,20,20,0.75)' : 'rgba(255,255,255,0.5)')
    const sc = 0.85 + 0.15 * kW
    ctx.save()
    ctx.globalAlpha = kW
    ctx.translate(W / 2 + sx, wy + wh / 2 + sy)
    ctx.scale(sc, sc)
    ctx.translate(-W / 2, -(wy + wh / 2))
    const path = rrPath(wx, wy, ww, wh, win === 'rect' ? 0 : S0 * 0.035)
    windowBase(ctx, path, { shadow: S0 * 0.04 })
    portrait(ctx, snap, face, wx, wy, ww, wh, { round: win === 'rect' ? 0 : S0 * 0.035, faceFrac: 0.3, backing: matted ? '#2b2f39' : undefined })
    if (win === 'rect') windowStroke(ctx, path, '#0b0b0b', S0 * 0.016)
    ctx.restore()
  }
  const size = land ? H * 0.2 : W * 0.21
  const color = strParam(v, 'textColor', '#ffc21a')
  const spots: Array<[number, number]> = [
    [wx + size * 0.1, wy + size * 0.1],
    [wx + ww - size * 0.1, wy + size * 0.1],
    [wx + size * 0.1, wy + wh - size * 0.1],
    [wx + ww - size * 0.1, wy + wh - size * 0.1]
  ]
  chars.forEach((ch, i) => {
    const u = (t - numParam(v, 'inSec', 0.35) * 0.6 - i * stagger) / 0.28
    if (u <= 0) return
    const e = clamp01(u)
    const sc = 1 + (1 - easeOutCubic(e)) * 1.4
    ctx.save()
    ctx.globalAlpha = clamp01(e * 2.5)
    ctx.translate(spots[i][0], spots[i][1])
    ctx.scale(sc, sc)
    line(ctx, ch, 0, 0, size, 'center', { fill: color, weight: 900, stroke: '#141414', strokeW: size * 0.045, shadow: 'rgba(0,0,0,0.45)' })
    ctx.restore()
  })
}

// ── fx-eb2-tilt 透视卡 ────────────────────────────────────────────────

/** 一张平面卡（src 画满）按「远边变矮」画成侧转的立体卡：竖条切片，每条按位置缩高 */
function perspectiveCard(ctx: Ctx, src: HTMLCanvasElement, x: number, y: number, w: number, h: number, tilt: number, farRight: boolean): Path2D {
  const N = 64
  const cy = y + h / 2
  // z = 离镜头多远（0 = 近边，1 = 远边）：远边矮，横向也越往远处越挤
  const zOf = (u: number): number => (farRight ? u : 1 - u)
  const hAt = (u: number): number => h * (1 - tilt * zOf(u))
  const along = (u: number): number => u * (1 - tilt * 0.3 * u)
  const xAt = (u: number): number => (farRight ? x + w * along(u) : x + w - w * along(1 - u))
  const p = new Path2D()
  p.moveTo(xAt(0), cy - hAt(0) / 2)
  p.lineTo(xAt(1), cy - hAt(1) / 2)
  p.lineTo(xAt(1), cy + hAt(1) / 2)
  p.lineTo(xAt(0), cy + hAt(0) / 2)
  p.closePath()
  // 投影只按外框画一次（挂在每一条切片上要模糊 64 次）
  ctx.save()
  ctx.fillStyle = '#111'
  ctx.fill(p)
  ctx.restore()
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0)'
  for (let j = 0; j < N; j += 1) {
    const u0 = j / N
    const u1 = (j + 1) / N
    const x0 = xAt(u0)
    const x1 = xAt(u1)
    const hh = hAt((u0 + u1) / 2)
    ctx.drawImage(src, (src.width * j) / N, 0, src.width / N + 0.5, src.height, x0, cy - hh / 2, x1 - x0 + 0.6, hh)
  }
  ctx.restore()
  return p
}

function eb2Tilt(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb2Tools): void {
  const { W, H, S: S0, land } = frameOf(work)
  const t = timeOf(item)
  const b0 = begin(work, ctx, box, item, tools, 'eb2-tilt')
  if (!b0) return
  const { snap, face, matted } = b0
  const right = strParam(v, 'side', 'right') !== 'left'
  const tilt = numParam(v, 'tilt', 0.16)
  const kC = easeOutCubic(enterK(t, v, 0.55))
  clearWork(ctx, W, H)
  backdrop(ctx, W, H, strParam(v, 'bg', 'grid'), snap, strParam(v, 'bgColor', '#14161c'), t, matted)
  // 人物卡
  const cw = land ? W * 0.36 : W * 0.54
  const ch = land ? H * 0.8 : H * 0.58
  const cx0 = right ? W * 0.94 - cw : W * 0.06
  const cy0 = H * (land ? 0.1 : 0.22)
  const card = scratch('eb2-tilt-card', cw, ch)
  if (card) {
    card.g.fillStyle = matted ? '#cfc6ba' : '#22262e'
    card.g.fillRect(0, 0, card.c.width, card.c.height)
    const xf = framing(snap, face, 0, 0, card.c.width, card.c.height, 0.24, 0.36)
    drawXf(card.g, snap, snap.width, snap.height, xf)
    // 卡面高光
    const g = card.g.createLinearGradient(0, 0, card.c.width, card.c.height)
    g.addColorStop(0, 'rgba(255,255,255,0.18)')
    g.addColorStop(0.4, 'rgba(255,255,255,0)')
    card.g.fillStyle = g
    card.g.fillRect(0, 0, card.c.width, card.c.height)
    ctx.save()
    ctx.globalAlpha = kC
    ctx.translate((1 - kC) * (right ? W * 0.3 : -W * 0.3), 0)
    ctx.shadowColor = 'rgba(0,0,0,0.55)'
    ctx.shadowBlur = S0 * 0.05
    ctx.shadowOffsetX = right ? -S0 * 0.02 : S0 * 0.02
    // 卡面朝向画面中间：靠里那条边是远边（变矮），靠外那条边是近边 —— 卡在右边就是左边远，在左边就是右边远
    const outline = perspectiveCard(ctx, card.c, cx0, cy0, cw, ch, tilt * (0.6 + 0.4 * kC), !right)
    ctx.shadowColor = 'rgba(0,0,0,0)'
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'
    ctx.lineWidth = S0 * 0.005
    ctx.stroke(outline)
    ctx.restore()
  }
  // 图卡
  const items = listOf(strParam(v, 'items', '')).slice(0, 3)
  const picts = pictsOf(v, tools, ['img', 'img2', 'img3'])
  const stagger = numParam(v, 'stagger', 0.18)
  const iw = land ? W * 0.28 : W * 0.34
  const ih = land ? H * 0.22 : H * 0.13
  const ix = right ? W * 0.05 : W * 0.95 - iw
  const top = cy0 + ch / 2 - (ih * 3 + S0 * 0.05) / 2
  for (let i = 0; i < 3; i += 1) {
    const k = enterK(t, v, 0.45, 0.2 + i * stagger)
    if (k <= 0) continue
    const e = easeOutBack(k)
    const y = top + i * (ih + S0 * 0.025)
    ctx.save()
    ctx.globalAlpha = clamp01(k * 2)
    ctx.translate((1 - e) * (right ? -W * 0.25 : W * 0.25), 0)
    const path = rrPath(ix, y, iw, ih, S0 * 0.012)
    windowBase(ctx, path, { shadow: S0 * 0.02 })
    ctx.save()
    ctx.clip(path)
    brollFill(ctx, picts[i], snap, matted, ix, y, iw, ih, i + 1)
    ctx.restore()
    ctx.save()
    ctx.strokeStyle = 'rgba(255,230,150,0.9)'
    ctx.lineWidth = S0 * 0.003
    ctx.setLineDash([S0 * 0.008, S0 * 0.006])
    ctx.stroke(rrPath(ix - S0 * 0.006, y - S0 * 0.006, iw + S0 * 0.012, ih + S0 * 0.012, S0 * 0.016))
    ctx.restore()
    const word = items[i] ?? ''
    if (word) {
      const size = fit(ctx, word, ih * 0.42, iw * 0.84, 'serif', 900)
      line(ctx, word, ix + iw / 2, y + ih / 2, size, 'center', { fill: '#ffffff', family: 'serif', weight: 900, shadow: 'rgba(0,0,0,0.7)' })
    }
    ctx.restore()
  }
}

// ── fx-eb2-swap 窗口大小互换 ──────────────────────────────────────────

function eb2Swap(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb2Tools): void {
  const { W, H, S: S0, land } = frameOf(work)
  const t = timeOf(item)
  const b0 = begin(work, ctx, box, item, tools, 'eb2-swap')
  if (!b0) return
  const { snap, face, matted } = b0
  const [pict] = pictsOf(v, tools, ['img'])
  const kIn = easeOutCubic(enterK(t, v, 0.5))
  // 人物有多「大」：0..1，在每个切换点用 0.45 秒换过去
  let big = strParam(v, 'start', 'person') === 'person' ? 1 : 0
  for (const at of timesOf(strParam(v, 'times', ''))) {
    if (t <= at) break
    const p = easeInOut((t - at) / 0.45)
    big = big > 0.5 ? 1 - p : p
    if (p < 1) break
  }
  clearWork(ctx, W, H)
  backdrop(ctx, W, H, strParam(v, 'bg', 'frost'), snap, strParam(v, 'bgColor', '#14161c'), t, matted)
  const title = strParam(v, 'title', '')
  const titleH = title.trim() ? S0 * 0.16 : S0 * 0.04
  if (title.trim()) {
    const size = fit(ctx, title, S0 * 0.085, W * 0.86, 'sans', 900, 1.06)
    ctx.save()
    ctx.globalAlpha = kIn
    line(ctx, title, W / 2, S0 * 0.04 + size * 0.75 + (1 - kIn) * -size * 0.4, size, 'center', { fill: '#ffffff', spacing: 1.06, shadow: 'rgba(0,0,0,0.38)' })
    ctx.restore()
  }
  const areaY = titleH + S0 * 0.04
  const areaH = land ? H - areaY - S0 * 0.05 : H * 0.48
  const bigW = land ? W * 0.5 : W * 0.6
  const smallW = land ? W * 0.24 : W * 0.28
  const aspectBig = Math.min(areaH / bigW, land ? 0.75 : 1.32)
  const aspectSmall = 1.25
  const gap = S0 * 0.035
  const pw = lerp(smallW, bigW, big)
  const bw = lerp(smallW, bigW, 1 - big)
  const ph = lerp(smallW * aspectSmall, bigW * aspectBig, big)
  const bh = lerp(smallW * aspectSmall, bigW * aspectBig, 1 - big)
  const total = pw + bw + gap
  const x0 = W / 2 - total / 2
  const cy = areaY + areaH / 2
  const sc = 0.9 + 0.1 * kIn
  ctx.save()
  ctx.globalAlpha = kIn
  ctx.translate(W / 2, cy)
  ctx.scale(sc, sc)
  ctx.translate(-W / 2, -cy)
  const glow = strParam(v, 'glow', '#ffe36e')
  // 人物窗
  const pPath = rrPath(x0, cy - ph / 2, pw, ph, S0 * 0.025)
  windowBase(ctx, pPath, { shadow: S0 * 0.03, glow, glowK: big })
  portrait(ctx, snap, face, x0, cy - ph / 2, pw, ph, { round: S0 * 0.025, faceFrac: 0.34, backing: matted ? '#ece6dc' : undefined })
  windowStroke(ctx, pPath, '#ffffff', S0 * 0.006)
  // 画面窗
  const bx = x0 + pw + gap
  const bPath = rrPath(bx, cy - bh / 2, bw, bh, S0 * 0.025)
  windowBase(ctx, bPath, { shadow: S0 * 0.03, glow, glowK: 1 - big })
  ctx.save()
  ctx.clip(bPath)
  brollFill(ctx, pict, snap, matted, bx, cy - bh / 2, bw, bh, 4)
  ctx.restore()
  windowStroke(ctx, bPath, '#ffffff', S0 * 0.006)
  ctx.restore()
}

// ── fx-eb2-torn 撕纸边窗 ──────────────────────────────────────────────

function tornCircle(cx: number, cy: number, r: number, seed: number): Path2D {
  const p = new Path2D()
  const n = 72
  for (let i = 0; i <= n; i += 1) {
    const a = (i / n) * TAU
    const rr = r * (1 + (hash(seed * 3.1 + i * 1.7) - 0.5) * 0.045)
    if (i === 0) p.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr)
    else p.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr)
  }
  p.closePath()
  return p
}

function eb2Torn(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb2Tools): void {
  const { W, H, S: S0, land } = frameOf(work)
  const t = timeOf(item)
  const b0 = begin(work, ctx, box, item, tools, 'eb2-torn')
  if (!b0) return
  const { snap, face, matted } = b0
  const [pict] = pictsOf(v, tools, ['img'])
  const paper = strParam(v, 'paper', 'white')
  const kW = easeOutCubic(enterK(t, v, 0.55))
  const kA = enterK(t, v, 0.45, 0.22)
  const kT = easeOutCubic(enterK(t, v, 0.5, 0.15))
  clearWork(ctx, W, H)
  if (paper === 'dark') {
    ctx.fillStyle = '#101113'
    ctx.fillRect(0, 0, W, H)
    for (let i = 0; i < 120; i += 1) {
      ctx.fillStyle = `rgba(255,255,255,${(0.015 + hash(i * 2.1) * 0.04).toFixed(3)})`
      ctx.fillRect(hash(i * 5.7) * W, 0, Math.max(1, S0 * 0.002 * hash(i * 1.3)), H)
    }
  } else backdrop(ctx, W, H, paper === 'kraft' ? 'kraft' : 'white', null, '#fff', t, matted)
  if (paper === 'white') grainOver(ctx, W, H, 0.12)
  const titleTop = strParam(v, 'titlePos', 'bottom') === 'top'
  const wx = land ? W * 0.3 : W * 0.1
  const ww = land ? W * 0.4 : W * 0.8
  const wy = land ? H * 0.1 : titleTop ? H * 0.25 : H * 0.2
  const wh = land ? H * 0.68 : H * 0.52
  const amp = S0 * 0.007
  // 画面窗（白纸边 + 撕边）
  ctx.save()
  ctx.globalAlpha = kW
  ctx.translate(W / 2, wy + wh / 2 + (1 - kW) * S0 * 0.08)
  ctx.rotate((1 - kW) * -0.06)
  ctx.translate(-W / 2, -(wy + wh / 2))
  const edge = tornPath(wx - S0 * 0.014, wy - S0 * 0.014, ww + S0 * 0.028, wh + S0 * 0.028, 7, amp * 1.3, 34)
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.35)'
  ctx.shadowBlur = S0 * 0.025
  ctx.shadowOffsetY = S0 * 0.008
  ctx.fillStyle = '#fbfaf6'
  ctx.fill(edge)
  ctx.restore()
  const inner = tornPath(wx, wy, ww, wh, 11, amp, 34)
  ctx.save()
  ctx.clip(inner)
  brollFill(ctx, pict, snap, matted, wx, wy, ww, wh, 0)
  ctx.restore()
  ctx.restore()
  // 撕纸圆头像
  const av = strParam(v, 'avatar', 'top')
  if (av !== 'none' && kA > 0) {
    const r = land ? H * 0.2 : W * 0.22
    const acx = land ? wx + r * 0.3 : W * 0.36
    const acy = av === 'top' ? wy + r * 0.25 : wy + wh - r * 0.15
    const pop = easeOutBack(kA)
    ctx.save()
    ctx.translate(acx, acy)
    ctx.scale(pop, pop)
    ctx.translate(-acx, -acy)
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = S0 * 0.025
    ctx.fillStyle = '#fbfaf6'
    ctx.fill(tornCircle(acx, acy, r + S0 * 0.016, 3))
    ctx.restore()
    ctx.save()
    ctx.clip(tornCircle(acx, acy, r, 5))
    ctx.fillStyle = matted ? '#ddd3c4' : '#2a2f3a'
    ctx.fillRect(acx - r, acy - r, r * 2, r * 2)
    drawXf(ctx, snap, snap.width, snap.height, framing(snap, face, acx - r, acy - r, r * 2, r * 2, 0.42, 0.46))
    ctx.restore()
    ctx.restore()
  }
  // 章节标题
  const title = strParam(v, 'title', '')
  if (!title.trim()) return
  const size = fit(ctx, title, S0 * 0.12, W * 0.86, 'sans', 900, 1.04)
  const ty = titleTop ? wy - size * 0.95 : land ? H * 0.9 : wy + wh + (H - wy - wh) * 0.5
  ctx.save()
  ctx.globalAlpha = kT
  line(ctx, title, W / 2, ty + (1 - kT) * size * 0.4, size, 'center', {
    fill: paper === 'dark' ? '#ffffff' : '#111111',
    spacing: 1.04,
    shadow: paper === 'dark' ? 'rgba(0,0,0,0.5)' : 'rgba(0,0,0,0.12)',
    reveal: kT
  })
  ctx.restore()
}

// ── fx-eb2-magazine 杂志拼贴 ──────────────────────────────────────────

function eb2Magazine(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb2Tools): void {
  const { W, H, S: S0, land } = frameOf(work)
  const t = timeOf(item)
  const b0 = begin(work, ctx, box, item, tools, 'eb2-magazine')
  if (!b0) return
  const { snap, face, matted } = b0
  const k = easeOutCubic(enterK(t, v, 0.6))
  const ink = strParam(v, 'ink', '#111111')
  const title = strParam(v, 'title', '花字标题')
  const layout = strParam(v, 'layout', 'strips')
  clearWork(ctx, W, H)
  backdrop(ctx, W, H, strParam(v, 'bg', 'frost'), snap, strParam(v, 'bgColor', '#c9ced8'), t, true)
  // 五官特写：从本层裁（抠像时先垫底色）
  const crop = (sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number, delay: number): void => {
    const kk = easeOutCubic(enterK(t, v, 0.5, delay))
    if (kk <= 0) return
    ctx.save()
    ctx.globalAlpha = kk
    ctx.translate(0, (1 - kk) * S0 * 0.05)
    ctx.shadowColor = 'rgba(0,0,0,0.3)'
    ctx.shadowBlur = S0 * 0.02
    ctx.fillStyle = '#b9bcc4'
    ctx.fillRect(dx, dy, dw, dh)
    ctx.shadowColor = 'rgba(0,0,0,0)'
    ctx.beginPath()
    ctx.rect(dx, dy, dw, dh)
    ctx.clip()
    const s = Math.max(dw / sw, dh / sh)
    ctx.drawImage(snap, sx, sy, sw, sh, dx + dw / 2 - (sw * s) / 2, dy + dh / 2 - (sh * s) / 2, sw * s, sh * s)
    ctx.restore()
  }
  const eyeY = face.y + face.h * 0.42
  const titleSize = Math.min(S0 * (land ? 0.2 : 0.26), fit(ctx, title, S0 * 0.26, W * (land ? 0.6 : 0.95), 'serif', 900, 0.98))
  const drawTitle = (): void => {
    ctx.save()
    ctx.globalAlpha = k
    const x = land ? W * 0.06 : W * 0.04
    const y = land ? H * 0.3 : H * 0.17
    line(ctx, title, x + (1 - k) * -S0 * 0.1, y, titleSize, 'left', { fill: ink, family: 'serif', weight: 900, spacing: 0.98, reveal: k })
    ctx.restore()
  }
  // 人物：抠像 → 压在大字前；没抠像 → 右半边渐隐进底色
  const personX = land ? W * 0.72 : W * 0.62
  if (matted) {
    drawTitle()
    const s = personScaleFor(snap, face, H * 0.82)
    placePerson(ctx, snap, face, personX, H, s, () => ctx.drawImage(snap, 0, 0))
  } else {
    const pw = land ? W * 0.5 : W * 0.72
    const lay = scratch('eb2-mag-person', pw, H)
    if (lay) {
      drawXf(lay.g, snap, snap.width, snap.height, framing(snap, face, 0, 0, pw, H, 0.17, 0.3))
      lay.g.globalCompositeOperation = 'destination-in'
      const g = lay.g.createLinearGradient(0, 0, pw, 0)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(0.3, 'rgba(0,0,0,1)')
      lay.g.fillStyle = g
      lay.g.fillRect(0, 0, pw, H)
      ctx.drawImage(lay.c, W - pw, 0)
    }
    drawTitle()
  }
  const fw = face.w
  if (layout === 'frames') {
    crop(face.x - fw * 0.15, face.y + face.h * 0.18, fw * 1.3, face.h * 0.42, W * 0.04, H * (land ? 0.5 : 0.3), W * (land ? 0.3 : 0.48), H * (land ? 0.28 : 0.15), 0.15)
    crop(face.x + fw * 0.12, face.y + face.h * 0.6, fw * 0.76, face.h * 0.42, W * (land ? 0.36 : 0.08), H * (land ? 0.62 : 0.62), W * (land ? 0.26 : 0.46), H * (land ? 0.3 : 0.16), 0.3)
  } else {
    const sw = W * (land ? 0.17 : 0.3)
    const sh = H * (land ? 0.2 : 0.12)
    const sy = land ? H * 0.52 : H * 0.42
    for (let i = 0; i < 3; i += 1) {
      const cxs = face.x + fw * (0.1 + i * 0.4)
      crop(cxs - fw * 0.32, eyeY - face.h * 0.14, fw * 0.64, face.h * 0.28, W * 0.035 + i * (sw + W * 0.012), sy, sw, sh, 0.12 + i * 0.08)
    }
    // 小圆窗
    const kr = enterK(t, v, 0.45, 0.4)
    if (kr > 0) {
      const r = land ? H * 0.16 : W * 0.15
      const ccx = land ? W * 0.18 : W * 0.3
      const ccy = land ? H * 0.82 : H * 0.7
      const pop = easeOutBack(kr)
      ctx.save()
      ctx.translate(ccx, ccy)
      ctx.scale(pop, pop)
      ctx.translate(-ccx, -ccy)
      ctx.save()
      ctx.shadowColor = 'rgba(0,0,0,0.35)'
      ctx.shadowBlur = S0 * 0.025
      ctx.fillStyle = '#b9bcc4'
      ctx.fill(circlePath(ccx, ccy, r))
      ctx.restore()
      portrait(ctx, snap, face, ccx - r, ccy - r, r * 2, r * 2, { circle: true, faceFrac: 0.46, backing: '#c3c6cd' })
      ctx.restore()
    }
  }
}

// ── 分派 ──────────────────────────────────────────────────────────────

export type Eb2Painter = (work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb2Tools) => void

const PAINTERS: Record<string, Eb2Painter> = {
  'fx-eb2-frame': eb2Frame,
  'fx-eb2-avatar': eb2Avatar,
  'fx-eb2-split': eb2Split,
  'fx-eb2-bands': eb2Bands,
  'fx-eb2-slant': eb2Slant,
  'fx-eb2-cutout': eb2Cutout,
  'fx-eb2-behind': eb2Behind,
  'fx-eb2-ring': eb2Ring,
  'fx-eb2-corners': eb2Corners,
  'fx-eb2-tilt': eb2Tilt,
  'fx-eb2-swap': eb2Swap,
  'fx-eb2-torn': eb2Torn,
  'fx-eb2-magazine': eb2Magazine
}

/**
 * work 阶段：按效果条顺序逐个改写本层画面。
 * extra = 另外几个文件里的版式（fxEb2b.ts 的人像排版 新版式、fxEb1b.ts 的人物聚焦 新版式）：同一条分派，效果条顺序不乱
 */
export function applyEb2Work(work: HTMLCanvasElement, ctx: Ctx, box: Box, effects: FxItem[], tools: Eb2Tools, extra?: Record<string, Eb2Painter>): void {
  for (const item of effects) {
    const paint = PAINTERS[item.id] ?? extra?.[item.id]
    if (!paint) continue
    const v = tools.values(item)
    ctx.save()
    try {
      withPaintObjects(ctx,v,(surface,at)=>{
        const ctx=surface
        const timed=at==null?item:{...item,time:at,progress:at/Math.max(.001,item.duration??1)}
        paint(work, ctx, box, timed, v, tools)
      },item.time??0)
    } catch (error) {
      previewLog.error('effects', `「${item.id}」绘制失败`, error)
    } finally {
      ctx.restore()
    }
  }
}

// ── 面板缩略图（没有示例素材时的兜底示意图） ──────────────────────────

export function paintEb2Thumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB2_IDS.has(id)) return false
  const W = width
  const H = height
  const s = Math.min(W, H)
  const cx = W / 2
  const cy = H / 2
  const person = (x: number, y: number, r: number, color = '#c9b49a'): void => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x, y - r * 0.25, r * 0.42, 0, TAU)
    ctx.fill()
    ctx.beginPath()
    ctx.ellipse(x, y + r * 0.75, r * 0.85, r * 0.6, 0, Math.PI, 0)
    ctx.fill()
  }
  const word = (text: string, x: number, y: number, size: number, fill = '#ffffff', family = 'sans'): void => {
    setFont(ctx, size, { family, weight: 900 })
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = fill
    ctx.fillText(text, x, y)
  }
  const pane = (x: number, y: number, w: number, h: number, hue: number, r = s * 0.03): void => {
    const g = ctx.createLinearGradient(x, y, x + w, y + h)
    g.addColorStop(0, `hsl(${hue},50%,62%)`)
    g.addColorStop(1, `hsl(${hue + 20},45%,32%)`)
    ctx.fillStyle = g
    ctx.fill(rrPath(x, y, w, h, r))
  }
  ctx.save()
  ctx.fillStyle = '#16191f'
  ctx.fillRect(0, 0, W, H)
  switch (id) {
    case 'fx-eb2-frame':
      ctx.fillStyle = '#eef3f9'
      ctx.fillRect(0, 0, W, H)
      ctx.strokeStyle = '#1f5fbf'
      ctx.lineWidth = s * 0.03
      ctx.stroke(rrPath(s * 0.05, s * 0.05, W - s * 0.1, H - s * 0.1, s * 0.06))
      word('主标题', W * 0.24, H * 0.2, s * 0.14, '#1f5fbf')
      pane(W * 0.42, H * 0.14, W * 0.5, H * 0.66, 210)
      person(W * 0.22, H * 0.66, s * 0.3)
      break
    case 'fx-eb2-avatar':
      pane(W * 0.08, H * 0.48, W * 0.84, H * 0.44, 200)
      ctx.fillStyle = '#ffffff'
      ctx.fill(circlePath(W * 0.2, H * 0.25, s * 0.17))
      ctx.save()
      ctx.clip(circlePath(W * 0.2, H * 0.25, s * 0.15))
      ctx.fillStyle = '#3a4256'
      ctx.fillRect(0, 0, W, H)
      person(W * 0.2, H * 0.27, s * 0.13)
      ctx.restore()
      word('主标题', W * 0.55, H * 0.2, s * 0.13)
      word('副标题位置', W * 0.55, H * 0.33, s * 0.07, '#ffd23a')
      break
    case 'fx-eb2-split':
      ctx.fillStyle = '#3a4256'
      ctx.fillRect(0, 0, W, H / 2)
      person(cx, H * 0.3, s * 0.2)
      pane(0, H / 2, W, H / 2, 205, 0)
      ctx.fillStyle = '#1d9a5b'
      ctx.fill(rrPath(cx - s * 0.25, H / 2 - s * 0.07, s * 0.5, s * 0.14, s * 0.07))
      word('主标题', cx, H / 2, s * 0.08)
      break
    case 'fx-eb2-bands':
      ;[0, 1, 2].forEach((i) => {
        pane(0, (H * i) / 3, W, H / 3 - 2, [350, 230, 330][i], 0)
        word(['草莓', '蓝莓', '蔓越莓'][i], W * 0.66, (H * (i + 0.5)) / 3, s * 0.13, 'rgba(255,255,255,0.85)', 'serif')
      })
      ctx.fillStyle = '#f2e2b4'
      ctx.fill(rrPath(W * 0.06, H * 0.6, s * 0.36, s * 0.36, s * 0.03))
      person(W * 0.06 + s * 0.18, H * 0.6 + s * 0.2, s * 0.14)
      break
    case 'fx-eb2-slant':
      pane(0, H * 0.62, W, H * 0.38, 25, 0)
      ctx.fillStyle = '#3a4256'
      ctx.beginPath()
      ctx.moveTo(0, H * 0.3)
      ctx.lineTo(W, H * 0.2)
      ctx.lineTo(W, H * 0.58)
      ctx.lineTo(0, H * 0.68)
      ctx.fill()
      person(cx, H * 0.45, s * 0.16)
      word('上面放文案', cx, H * 0.12, s * 0.09)
      break
    case 'fx-eb2-cutout':
      ctx.fillStyle = '#060606'
      ctx.fillRect(0, 0, W, H)
      person(cx, cy + s * 0.05, s * 0.4)
      ctx.strokeStyle = '#ffffff'
      ctx.setLineDash([s * 0.03, s * 0.02])
      ctx.lineWidth = s * 0.015
      ctx.beginPath()
      ctx.arc(cx, cy - s * 0.06, s * 0.22, Math.PI, 0)
      ctx.stroke()
      ctx.setLineDash([])
      word('画面网感', cx, cy + s * 0.3, s * 0.08, '#2f6bff')
      break
    case 'fx-eb2-behind':
      pane(0, 0, W, H, 30, 0)
      word('开心果', cx, cy - s * 0.12, s * 0.3, '#ffffff', 'serif')
      person(cx, cy + s * 0.12, s * 0.42)
      break
    case 'fx-eb2-ring':
      ctx.fillStyle = '#d8b590'
      ctx.fill(circlePath(cx, cy + s * 0.06, s * 0.26))
      person(cx, cy + s * 0.08, s * 0.24, '#e7c9a6')
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = s * 0.015
      ctx.stroke(circlePath(cx, cy + s * 0.06, s * 0.26))
      word('矿泉水', cx, cy - s * 0.3, s * 0.12, '#fff3c4')
      word('花生', cx - s * 0.32, cy + s * 0.32, s * 0.09, '#fff3c4')
      word('饮料', cx + s * 0.32, cy + s * 0.32, s * 0.09, '#fff3c4')
      break
    case 'fx-eb2-corners':
      ctx.fillStyle = '#3a4256'
      ctx.fill(rrPath(cx - s * 0.32, cy - s * 0.36, s * 0.64, s * 0.72, s * 0.04))
      person(cx, cy + s * 0.05, s * 0.28)
        ;['出', '其', '不', '意'].forEach((ch, i) => word(ch, cx + (i % 2 ? 1 : -1) * s * 0.32, cy + (i < 2 ? -1 : 1) * s * 0.34, s * 0.22, '#ffc21a'))
      break
    case 'fx-eb2-tilt':
      ;[0, 1, 2].forEach((i) => pane(W * 0.05, H * (0.15 + i * 0.25), W * 0.34, H * 0.2, 30 + i * 20))
      ctx.fillStyle = '#cfc6ba'
      ctx.beginPath()
      ctx.moveTo(W * 0.48, H * 0.1)
      ctx.lineTo(W * 0.94, H * 0.18)
      ctx.lineTo(W * 0.94, H * 0.82)
      ctx.lineTo(W * 0.48, H * 0.9)
      ctx.fill()
      person(W * 0.7, H * 0.52, s * 0.25)
      break
    case 'fx-eb2-swap':
      ctx.fillStyle = '#a7afbd'
      ctx.fillRect(0, 0, W, H)
      word('章节标题', cx, H * 0.14, s * 0.12)
      ctx.fillStyle = '#ffe36e'
      ctx.fill(rrPath(W * 0.06, H * 0.27, W * 0.52, H * 0.62, s * 0.04))
      ctx.fillStyle = '#3a4256'
      ctx.fill(rrPath(W * 0.08, H * 0.29, W * 0.48, H * 0.58, s * 0.03))
      person(W * 0.32, H * 0.6, s * 0.26)
      pane(W * 0.64, H * 0.4, W * 0.3, H * 0.36, 190)
      break
    case 'fx-eb2-torn':
      ctx.fillStyle = '#f7f6f2'
      ctx.fillRect(0, 0, W, H)
      ctx.save()
      ctx.clip(tornPath(W * 0.12, H * 0.16, W * 0.76, H * 0.5, 3, s * 0.015, 18))
      pane(0, 0, W, H, 195, 0)
      ctx.restore()
      word('章节标题', cx, H * 0.84, s * 0.16, '#111111')
      break
    case 'fx-eb2-magazine':
      ctx.fillStyle = '#b4bbc8'
      ctx.fillRect(0, 0, W, H)
      word('花字', W * 0.32, H * 0.28, s * 0.34, '#111111', 'serif')
      person(W * 0.68, H * 0.6, s * 0.48, '#e2cdb6')
        ;[0, 1, 2].forEach((i) => {
          ctx.fillStyle = '#8b8f99'
          ctx.fillRect(W * (0.05 + i * 0.2), H * 0.62, W * 0.18, H * 0.14)
        })
      break
    default:
      break
  }
  ctx.restore()
  return true
}
