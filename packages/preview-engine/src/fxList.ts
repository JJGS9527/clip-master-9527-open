import { withPaintObjects } from './paintObjects'
/**
 * 并列句九种排版（学自剪辑博主「Z嗯」《口播剪辑并列句的几种排版方式》，5fps 逐帧量过位置 / 大小 / 节奏）。
 *
 * 口播里一口气说出几个并列的词（2–6 个）时，每个词**卡在说出口的那一刻**出现，段与段之间硬切。
 * 九个效果都挂在口播片段上，在 work 阶段重画本层画面，预览与导出同一条管线：
 *
 * 1. fx-list-tray     虚线托盘：毛玻璃虚线圆角框，每栏图标弹出 + 标签打字机
 * 2. fx-list-orbit    圆头像环词：背景虚化，人物缩进白边圆框，词绕圆框弹出（左下 → 右下 → 正上）
 * 3. fx-list-typer    小人打字列表：黑底点阵，每行人物小窗 + 大字打字（方块光标）+ 上方红色谐音小字
 * 4. fx-list-carousel 横幅轮播：顶部虚线照片卡（新卡右进、旧卡左出），下方人物红色虚线竖框
 * 5. fx-list-bubbles  透明泡泡：泡泡从镜头前飞来落位、轻轻漂浮，泡泡里配图 + 发光斜体字
 * 6. fx-list-flags    彩旗卡阶梯：背景虚化，照片卡上下排开，彩色斜角旗左右交替从屏幕边展开
 * 7. fx-list-icons    图标高亮：顶部一排圆形虚线图标，说到哪个哪个变色放大；人物白描边贴纸
 * 8. fx-list-bands    三条点亮：画面等分横条，鼠标点到哪条哪条由灰变彩 + 竖排标签；左下圆角小窗
 * 9. fx-list-cards3d  斜卡升起：透视斜卡从下往上升起、左右交替倾斜；抠像片段上卡片藏在人物身后
 *
 * 共用参数：items（| 、，分隔）、times（每个词出现时刻，秒，相对效果条起点）、icons（每项 emoji）、palette（每项主色）。
 *
 * 每项的画面（素材位 img…img6）和多轨分屏一样从时间线上来：图片 / 视频片段放在口播上方的轨道、
 * 和效果条重叠，按轨道从下到上（同一条轨按先后）依次给第 1、2、3… 个词；没有素材的词用 emoji 拼的照片卡。
 * 没填 times 时，素材片段晚于效果条开头的，那个词就在它的素材出现时冒出来；再没有就按效果条前一半均分。
 * 竖屏 9:16 按原视频量出的比例排；横屏把版式收进居中的一列（宽 ≈ 0.9 × 画面高）。
 */

import { fontString } from './fontKit'
import { HAND_STYLES, handSpec, paintHandText, type HandStyle } from './handLetter'
import { looksMatted, rrPath } from './fxZen'
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'

type Ctx = CanvasRenderingContext2D
type Box = { x: number; y: number; w: number; h: number }
type FxItem = { id: string; params?: MotionValues; progress?: number; time?: number; duration?: number; clipId?: string; frameSec?: number }
type EffectDef = { id: string; name: string; category: 'list'; durationFrames: number; params: MotionParamDef[] }

export interface ListTools {
  values: (item: FxItem) => MotionValues
  snapshot: (slot: string, work: HTMLCanvasElement) => HTMLCanvasElement | null
  image: (path: string) => CanvasImageSource | null
}

// ── 参数 ──────────────────────────────────────────────────────────────

const R = (key: string, label: string, group: MotionParamDef['group'], min: number, max: number, step: number, def: number, unit?: string): MotionParamDef => ({
  key,
  label,
  type: 'range',
  group,
  min,
  max,
  step,
  default: def,
  ...(unit ? { unit } : {})
})
const C = (key: string, label: string, def: string): MotionParamDef => ({ key, label, type: 'color', group: 'look', default: def })
const T = (key: string, label: string, def: string): MotionParamDef => ({ key, label, type: 'text', group: 'text', default: def })
const B = (key: string, label: string, group: MotionParamDef['group'], def: boolean): MotionParamDef => ({ key, label, type: 'toggle', group, default: def })
const S = (key: string, label: string, group: MotionParamDef['group'], def: string, options: Array<[string, string]>): MotionParamDef => ({
  key,
  label,
  type: 'select',
  group,
  default: def,
  options: options.map(([value, name]) => ({ value, label: name }))
})
const I = (key: string, label: string): MotionParamDef => ({ key, label, type: 'image', group: 'image', default: '' })
const sec = (def: MotionParamDef): MotionParamDef => ({ ...def, unit: '秒' })

/** 素材位：每个词一个（最多 6 个词），画面从轨道上收（引擎填 kb-material: 记号，见 engine 的 fillMaterialSlots） */
const IMG_KEYS = ['img', 'img2', 'img3', 'img4', 'img5', 'img6'] as const

function itemsParams(items: string, icons?: string, palette?: [string, string]): MotionParamDef[] {
  const out: MotionParamDef[] = [
    T('items', '并列词（| 、， 分隔，2–6 个）', items),
    T('times', '每个词出现时刻（秒，相对效果条起点，逗号分隔；空 = 跟着素材片段的起点，没有素材就均分）', ''),
    sec(R('interval', '自动间隔（0 = 按效果条长度均分）', 'anim', 0, 3, 0.05, 0)),
    sec(R('delay', '第一个词延迟', 'anim', 0, 3, 0.05, 0))
  ]
  if (icons !== undefined) {
    out.push(T('icons', '没有素材时每项的 emoji（| 分隔）', icons))
    IMG_KEYS.forEach((key, i) => out.push(I(key, `第 ${i + 1} 个词`)))
  }
  if (palette) out.push(T('palette', palette[0], palette[1]))
  return out
}

const personParams = (fx: number, fy: number, zoom: number): MotionParamDef[] => [
  R('focusX', '人物取景中心·水平', 'transform', 0, 1, 0.005, fx),
  R('focusY', '人物取景中心·垂直', 'transform', 0, 1, 0.005, fy),
  R('zoom', '人物取景放大', 'transform', 0.5, 3, 0.01, zoom)
]

const LETTERING: Array<[string, string]> = [
  ['font', '字库粗体'],
  ['brush', '笔画·毛笔'],
  ['bubble', '笔画·泡泡胖字'],
  ['marker', '笔画·马克笔'],
  ['block', '笔画·立体块字']
]

const titleParams = (size: number, color: string, stroke: string, lettering = 'font'): MotionParamDef[] => [
  R('titleSize', '标题字号（短边比例）', 'look', 0.05, 0.25, 0.002, size),
  C('titleColor', '标题颜色', color),
  C('titleStroke', '标题描边', stroke),
  S('lettering', '标题字形', 'look', lettering, LETTERING)
]

const bgParams = (blur: number, dim: number): MotionParamDef[] => [
  R('bgBlur', '背景虚化（px@1080）', 'look', 0, 120, 1, blur),
  R('bgDim', '背景亮度', 'look', 0, 1, 0.01, dim)
]

export const LIST_EFFECT_ASSETS: EffectDef[] = [
  {
    id: 'fx-list-tray',
    name: '并列·虚线托盘（图标弹出 + 打字）',
    category: 'list',
    durationFrames: 75,
    params: [
      ...itemsParams('薯条|炸鸡|汉堡包', '🍟|🍗|🍔'),
      R('y', '托盘中心·垂直', 'transform', 0.1, 0.95, 0.005, 0.69),
      R('w', '托盘宽（画面宽比例，3 项时）', 'transform', 0.3, 1, 0.005, 0.82),
      R('scale', '整体大小', 'transform', 0.5, 1.6, 0.01, 1),
      R('glass', '毛玻璃白度', 'look', 0, 0.6, 0.01, 0.16),
      C('borderColor', '虚线颜色', '#ffffff'),
      C('labelColor', '标签颜色', '#ffffff'),
      C('labelStroke', '标签描边', '#1a1a1a'),
      R('labelSize', '标签字号（短边比例）', 'look', 0.03, 0.12, 0.002, 0.06),
      R('typeCps', '打字速度（字/秒）', 'anim', 2, 40, 1, 12),
      B('cursor', '打字光标', 'anim', true)
    ]
  },
  {
    id: 'fx-list-orbit',
    name: '并列·圆头像环词',
    category: 'list',
    durationFrames: 75,
    params: [
      ...itemsParams('芒果|榴莲|菠萝蜜'),
      R('cx', '圆框中心·水平', 'transform', 0, 1, 0.005, 0.5),
      R('cy', '圆框中心·垂直', 'transform', 0, 1, 0.005, 0.37),
      R('radius', '圆框半径（短边比例）', 'transform', 0.1, 0.48, 0.005, 0.27),
      ...personParams(0.5, 0.33, 1.45),
      R('size', '词字号（短边比例）', 'look', 0.04, 0.2, 0.002, 0.115),
      C('color', '词颜色', '#fff27a'),
      C('stroke', '词描边色', '#3a2a00'),
      R('strokeWidth', '词描边（px@1080）', 'look', 0, 24, 0.5, 0),
      S('lettering', '词字形', 'look', 'font', LETTERING),
      C('ringColor', '圆框颜色', '#ffffff'),
      R('ringWidth', '圆框粗细（px@1080）', 'look', 0, 30, 0.5, 5),
      ...bgParams(50, 0.62)
    ]
  },
  {
    id: 'fx-list-typer',
    name: '并列·小人打字列表（谐音小字）',
    category: 'list',
    durationFrames: 75,
    params: [
      ...itemsParams('油条|豆浆|茶叶蛋'),
      T('notes', '每行上方小字（谐音 / 英文，| 分隔）', 'oil tiao|dou juice|cha ye egg'),
      B('photoRows', '逐项配图（未配图时保留原画面）', 'image', false),
      ...[
        R('photoX', '配图中心·水平', 'transform', 0.1, 0.8, 0.005, 0.29),
        R('photoWidth', '配图宽度（画幅比例）', 'transform', 0.08, 0.48, 0.005, 0.22),
        R('photoRadius', '配图圆角（短边比例）', 'look', 0, 0.5, 0.01, 0.08),
        // Explicit photos only. New slots must not capture tracks in existing projects.
        ...IMG_KEYS.map((key, i) => ({ ...I(key, '第 ' + (i + 1) + ' 行配图'), material: false }))
      ].map(p => ({ ...p, when: [{ key: 'photoRows', is: [true] }] })),
      R('y', '列表中心·垂直', 'transform', 0.2, 0.8, 0.005, 0.45),
      R('textX', '文字中心·水平', 'transform', 0.3, 0.95, 0.005, 0.685),
      ...personParams(0.5, 0.42, 1),
      R('textSize', '大字字号（短边比例）', 'look', 0.06, 0.25, 0.002, 0.17),
      R('noteSize', '小字 / 大字', 'look', 0.2, 0.8, 0.01, 0.41),
      C('textColor', '大字颜色', '#ffffff'),
      C('noteColor', '小字颜色', '#ff2442'),
      S('bg', '背景', 'look', 'dots', [
        ['dots', '黑底点阵'],
        ['black', '纯黑'],
        ['blur', '同画面虚化压暗']
      ]),
      R('typeCps', '打字速度（字/秒）', 'anim', 2, 40, 1, 9),
      B('cursor', '方块光标', 'anim', true)
    ]
  },
  {
    id: 'fx-list-carousel',
    name: '并列·横幅卡轮播 + 人物竖框',
    category: 'list',
    durationFrames: 75,
    params: [
      ...itemsParams('烧烤|啤酒|麻辣烫', '🍢|🍺|🍲', ['没配图时的卡片底色（逗号分隔）', '#ff7a3d,#f5b82e,#e8453c']),
      R('cardY', '卡片中心·垂直', 'transform', 0.08, 0.6, 0.005, 0.21),
      R('cardW', '卡片宽（画面宽比例）', 'transform', 0.4, 1, 0.005, 0.9),
      R('pipX', '人物框中心·水平', 'transform', 0.1, 0.9, 0.005, 0.5),
      R('pipY', '人物框中心·垂直', 'transform', 0.3, 0.95, 0.005, 0.62),
      R('pipW', '人物框宽（短边比例）', 'transform', 0.2, 0.9, 0.005, 0.46),
      ...personParams(0.5, 0.42, 1),
      ...titleParams(0.157, '#ffffff', '#141414'),
      C('cardBorder', '卡片虚线色', '#ffffff'),
      C('pipBorder', '人物框虚线色', '#ff7a7a'),
      sec(R('slideSec', '换卡时长', 'anim', 0.1, 1.2, 0.02, 0.3))
    ]
  },
  {
    id: 'fx-list-bubbles',
    name: '并列·透明泡泡',
    category: 'list',
    durationFrames: 75,
    params: [
      ...itemsParams('生蚝|扇贝|三文鱼', '🦪|🐚|🍣', ['每个泡泡的字发光色（逗号分隔）', '#2f7bff,#ff3d8b,#ff7a1a']),
      S('arrange', '泡泡摆位', 'transform', 'a', [
        ['a', '左下大 · 右中 · 左上'],
        ['b', '正下大 · 左上 · 右上']
      ]),
      R('size', '泡泡大小', 'transform', 0.5, 1.6, 0.01, 1),
      R('labelSize', '字号（泡泡半径比例）', 'look', 0.2, 0.7, 0.01, 0.42),
      R('float', '漂浮幅度', 'anim', 0, 3, 0.05, 1),
      sec(R('flySec', '飞入时长', 'anim', 0.1, 1.2, 0.02, 0.4))
    ]
  },
  {
    id: 'fx-list-flags',
    name: '并列·彩旗卡阶梯',
    category: 'list',
    durationFrames: 75,
    params: [
      ...itemsParams('薯片|虾条|爆米花', '🥔|🦐|🍿', ['彩旗颜色（逗号分隔，左右交替）', '#f8a700,#3a9bf6,#19df6c']),
      R('y', '卡片组中心·垂直', 'transform', 0.2, 0.8, 0.005, 0.44),
      R('cardW', '卡片宽（画面宽比例）', 'transform', 0.3, 0.9, 0.005, 0.62),
      ...titleParams(0.157, '#fff1c9', '#7a3420', 'bubble'),
      ...bgParams(60, 0.55),
      sec(R('popSec', '弹出时长', 'anim', 0.1, 1, 0.02, 0.3))
    ]
  },
  {
    id: 'fx-list-icons',
    name: '并列·图标高亮 + 人物白边',
    category: 'list',
    durationFrames: 75,
    params: [
      ...itemsParams('蛋挞|泡芙|马卡龙', '🍮|🧁|🍪', ['高亮色（逗号分隔，每项一个）', '#ffe14a,#ff8a80,#9df5a0']),
      R('y', '图标行·垂直', 'transform', 0.05, 0.6, 0.005, 0.132),
      R('iconSize', '图标半径（短边比例）', 'look', 0.05, 0.2, 0.002, 0.117),
      C('labelColor', '未说到的字色', '#ffffff'),
      R('personScale', '人物大小', 'transform', 0.4, 1.2, 0.01, 0.8),
      R('personY', '人物上下偏移', 'transform', -0.4, 0.4, 0.005, 0),
      R('outline', '人物白边（px@1080，抠像片段才有）', 'look', 0, 40, 0.5, 14),
      C('outlineColor', '白边颜色', '#ffffff'),
      ...bgParams(50, 0.6)
    ]
  },
  {
    id: 'fx-list-bands',
    name: '并列·三条点亮（鼠标点击）',
    category: 'list',
    durationFrames: 75,
    params: [
      ...itemsParams('草莓|蓝莓|蔓越莓', '🍓|🍇|🍒', ['没配图时的横条底色（逗号分隔）', '#e8343c,#4a5fae,#d4202e']),
      B('gray', '没说到的横条去色', 'look', true),
      R('chipX', '竖排标签·水平', 'transform', 0.1, 0.95, 0.005, 0.78),
      C('chipColor', '标签底色', '#ffffff'),
      R('chipOpacity', '标签底不透明度', 'look', 0, 1, 0.01, 0.58),
      C('chipText', '标签字色', '#3c3c3c'),
      B('cursor', '鼠标指针', 'anim', true),
      R('pipX', '小窗左边·水平', 'transform', 0, 0.9, 0.005, 0.093),
      R('pipY', '小窗上边·垂直', 'transform', 0, 0.95, 0.005, 0.524),
      R('pipW', '小窗宽（短边比例）', 'transform', 0.15, 0.9, 0.005, 0.43),
      ...personParams(0.5, 0.36, 1)
    ]
  },
  {
    id: 'fx-list-cards3d',
    name: '并列·斜卡升起（人物身后）',
    category: 'list',
    durationFrames: 75,
    params: [
      ...itemsParams('苹果|香蕉|哈密瓜', '🍎|🍌|🍈', ['没配图时的卡片底色（逗号分隔）', '#d93a3a,#f2c230,#f39a3c']),
      R('x', '卡片组中心·水平', 'transform', 0.1, 0.9, 0.005, 0.42),
      R('y', '卡片组中心·垂直', 'transform', 0.2, 0.8, 0.005, 0.385),
      R('cardW', '卡片宽（画面宽比例）', 'transform', 0.3, 0.95, 0.005, 0.62),
      R('tilt', '透视倾斜', 'look', 0, 40, 0.5, 16, '°'),
      ...titleParams(0.14, '#ffffff', '#141414'),
      B('behind', '卡片藏到人物身后（抠像片段）', 'look', true),
      R('shift', '没抠像时人物右移（给左边卡片让位）', 'transform', 0, 0.5, 0.005, 0.22),
      sec(R('popSec', '升起时长', 'anim', 0.1, 1, 0.02, 0.34))
    ]
  }
]

export const LIST_IDS: ReadonlySet<string> = new Set(LIST_EFFECT_ASSETS.map((item) => item.id))

// ── 通用 ──────────────────────────────────────────────────────────────

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))
const clamp01 = (v: number): number => clamp(v, 0, 1)
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
const easeOut = (t: number): number => 1 - (1 - clamp01(t)) ** 3
const easeInOut = (t: number): number => {
  const x = clamp01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
}
function easeBack(t: number): number {
  const c = 1.70158
  const p = clamp01(t) - 1
  return 1 + (c + 1) * p * p * p + c * p * p
}
/** 弹出：age ≤ 0 时 0（没出现），之后回弹到 1 */
const pop = (age: number, dur = 0.28, from = 0): number => (age <= 0 ? 0 : lerp(from, 1, easeBack(age / dur)))
function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

/**
 * 版面单位：S = 竖屏等效宽（9:16 下就是画面宽）、FX/FW = 版式所在的居中列。
 * 竖屏 S = FW = W；横屏 S = 0.6H、FW = 0.9H，元素相对画面高的比例和竖屏一样。
 */
type Frame = { W: number; H: number; S: number; FX: number; FW: number; k: number }
function frameOf(work: HTMLCanvasElement): Frame {
  const W = work.width
  const H = work.height
  const S = Math.min(W, H * 0.6)
  const FW = Math.min(W, Math.max(S, H * 0.9))
  return { W, H, S, FX: (W - FW) / 2, FW, k: S / 1080 }
}

/** 时钟：t = 效果条内秒数（帧中点取样），at[i] = 第 i 个词出现的时刻 */
type Clock = { t: number; at: number[] }
function clockOf(item: FxItem, v: MotionValues, n: number): Clock {
  const p = item.progress ?? 0
  const dur = item.duration && item.duration > 0 ? item.duration : p > 0.001 ? (item.time ?? 0) / p : 2.5
  const t = Math.max(0, (item.time ?? 0) + (item.frameSec ?? 0) / 2)
  const delay = Math.max(0, numParam(v, 'delay', 0))
  let gap = numParam(v, 'interval', 0)
  // 自动：最后一个词在效果条一半处出现，后一半整版停留（原片 0.6 秒一个词）
  if (!(gap > 0)) gap = n > 1 ? clamp(((dur - delay) * 0.5) / (n - 1), 0.12, 6) : 0
  const given = strParam(v, 'times', '')
    .split(/[\s,，;；|]+/)
    .filter(Boolean)
    .map(Number)
    .filter((x) => Number.isFinite(x) && x >= 0)
  // 素材片段的起点（引擎填的，相对效果条，空 = 这个词没有素材）：晚于效果条开头一帧以上的才算「卡点」
  const mats = strParam(v, '__materialAt', '').split(',').map((x) => (x.trim() ? Number(x) : Number.NaN))
  const at: number[] = []
  for (let i = 0; i < n; i += 1) {
    const mat = mats[i]
    if (i < given.length) at.push(given[i])
    else if (Number.isFinite(mat) && mat > 0.04) at.push(mat)
    else at.push(i === 0 ? delay : at[i - 1] + gap)
  }
  return { t, at }
}
const activeOf = (c: Clock): number => c.at.reduce((a, x, i) => (c.t >= x ? i : a), -1)

const listOf = (raw: string): string[] =>
  raw
    .split(/\s*(?:\||\n|、|，|,|；|;)\s*/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 6)
const barOf = (raw: string): string[] => raw.split('|').map((s) => s.trim())

// ── 颜色 ──────────────────────────────────────────────────────────────

let colorCtx: Ctx | null | undefined
function rgbOf(c: string): [number, number, number] {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c.trim())
  if (m) {
    const h = m[1].length === 3 ? [...m[1]].map((x) => x + x).join('') : m[1]
    return [Number.parseInt(h.slice(0, 2), 16), Number.parseInt(h.slice(2, 4), 16), Number.parseInt(h.slice(4, 6), 16)]
  }
  if (colorCtx === undefined) colorCtx = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d')
  if (colorCtx) {
    colorCtx.fillStyle = '#808080'
    colorCtx.fillStyle = c
    const s = String(colorCtx.fillStyle)
    if (s.startsWith('#')) return rgbOf(s)
    const n = s.match(/[\d.]+/g)
    if (n && n.length >= 3) return [Number(n[0]), Number(n[1]), Number(n[2])]
  }
  return [128, 128, 128]
}
function mix(a: string, b: string, t: number): string {
  const x = rgbOf(a)
  const y = rgbOf(b)
  return `rgb(${Math.round(lerp(x[0], y[0], t))},${Math.round(lerp(x[1], y[1], t))},${Math.round(lerp(x[2], y[2], t))})`
}
function paletteOf(v: MotionValues, def: string): string[] {
  const list = strParam(v, 'palette', def).split(/[\s,，|]+/).filter(Boolean)
  return list.length ? list : def.split(',')
}

// ── 画布池 / 图片 ─────────────────────────────────────────────────────

const pool = new Map<string, HTMLCanvasElement>()
function scratch(slot: string, w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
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
  return c
}

type Visual = { img: CanvasImageSource | null; iw: number; ih: number; emoji: string; color: string }

function dims(img: CanvasImageSource): [number, number] {
  const o = img as unknown as Record<string, unknown>
  const pick = (...keys: string[]): number => {
    for (const key of keys) {
      const x = o[key]
      if (typeof x === 'number' && x > 0) return x
    }
    return 0
  }
  return [pick('naturalWidth', 'videoWidth', 'displayWidth', 'width'), pick('naturalHeight', 'videoHeight', 'displayHeight', 'height')]
}

function visualsOf(v: MotionValues, tools: ListTools, n: number, palette: string[]): Visual[] {
  const icons = barOf(strParam(v, 'icons', ''))
  return Array.from({ length: n }, (_, i) => {
    const path = i < IMG_KEYS.length ? strParam(v, IMG_KEYS[i], '') : ''
    const src = path ? tools.image(path) : null
    const [iw, ih] = src ? dims(src) : [0, 0]
    return { img: src && iw > 0 && ih > 0 ? src : null, iw, ih, emoji: icons[i] ?? '', color: palette[i % palette.length] ?? '#888888' }
  })
}

function cover(ctx: Ctx, img: CanvasImageSource, iw: number, ih: number, x: number, y: number, w: number, h: number): void {
  if (w <= 0 || h <= 0 || iw <= 0 || ih <= 0) return
  const s = Math.max(w / iw, h / ih)
  const sw = w / s
  const sh = h / s
  ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h)
}

const EMOJI_FONT = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'
function emoji(ctx: Ctx, ch: string, cx: number, cy: number, size: number): void {
  if (!ch || size < 1) return
  ctx.save()
  ctx.font = `${Math.round(size)}px ${EMOJI_FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#ffffff'
  ctx.fillText(ch, cx, cy + size * 0.06)
  ctx.restore()
}

/** 小图标：配图按比例放进 size 见方，没配图画 emoji */
function icon(ctx: Ctx, vis: Visual, cx: number, cy: number, size: number): void {
  if (size < 1) return
  if (vis.img) {
    const s = Math.min(size / vis.iw, size / vis.ih)
    const w = vis.iw * s
    const h = vis.ih * s
    ctx.save()
    ctx.clip(rrPath(cx - w / 2, cy - h / 2, w, h, size * 0.08))
    ctx.drawImage(vis.img, cx - w / 2, cy - h / 2, w, h)
    ctx.restore()
  } else emoji(ctx, vis.emoji, cx, cy, size * 0.92)
}

/** 没配图时的照片卡：主色渐变 + 满铺 emoji（像一堆实物的照片），缓存 */
const fakeCache = new Map<string, HTMLCanvasElement>()
function fakePhoto(vis: Visual, w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || w < 2 || h < 2) return null
  const key = `${vis.emoji}|${vis.color}|${Math.round(w)}x${Math.round(h)}`
  const hit = fakeCache.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = Math.round(w)
  c.height = Math.round(h)
  const g = c.getContext('2d')
  if (!g) return null
  const grad = g.createLinearGradient(0, 0, c.width, c.height)
  grad.addColorStop(0, mix(vis.color, '#ffffff', 0.28))
  grad.addColorStop(1, mix(vis.color, '#000000', 0.5))
  g.fillStyle = grad
  g.fillRect(0, 0, c.width, c.height)
  if (vis.emoji) {
    const s = Math.min(c.width, c.height) * 0.36
    for (let row = 0, seed = 1; row * s * 0.82 < c.height + s; row += 1) {
      for (let col = 0; col * s * 0.95 < c.width + s; col += 1, seed += 1) {
        g.save()
        g.translate(col * s * 0.95 + (row % 2 ? s * 0.48 : 0), row * s * 0.82 + s * 0.3)
        g.rotate((hash(seed) - 0.5) * 0.9)
        emoji(g, vis.emoji, 0, 0, s * (0.85 + hash(seed * 3.7) * 0.4))
        g.restore()
      }
    }
  }
  const vg = g.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.2, c.width / 2, c.height / 2, Math.max(c.width, c.height) * 0.75)
  vg.addColorStop(0, 'rgba(0,0,0,0)')
  vg.addColorStop(1, 'rgba(0,0,0,0.4)')
  g.fillStyle = vg
  g.fillRect(0, 0, c.width, c.height)
  fakeCache.set(key, c)
  if (fakeCache.size > 40) fakeCache.delete(fakeCache.keys().next().value ?? '')
  return c
}

/** 照片区域：配图 cover 铺满，没配图用 fakePhoto */
function photo(ctx: Ctx, vis: Visual, x: number, y: number, w: number, h: number): void {
  if (vis.img) {
    cover(ctx, vis.img, vis.iw, vis.ih, x, y, w, h)
    return
  }
  const fake = fakePhoto(vis, w, h)
  if (fake) ctx.drawImage(fake, x, y, w, h)
}

/** 本层画面（快照里 box 那块）按取景中心 + 放大 cover 进目标框 */
function clipCrop(ctx: Ctx, snap: CanvasImageSource, box: Box, x: number, y: number, w: number, h: number, v: MotionValues, fx0: number, fy0: number): void {
  if (w < 1 || h < 1 || box.w < 1 || box.h < 1) return
  const zoom = Math.max(0.2, numParam(v, 'zoom', 1))
  const asp = w / h
  let sw = box.w
  let sh = sw / asp
  if (sh > box.h) {
    sh = box.h
    sw = sh * asp
  }
  sw /= zoom
  sh /= zoom
  const fx = numParam(v, 'focusX', fx0) * box.w
  const fy = numParam(v, 'focusY', fy0) * box.h
  const sx = box.x + clamp(fx - sw / 2, Math.min(0, box.w - sw), Math.max(0, box.w - sw))
  const sy = box.y + clamp(fy - sh / 2, Math.min(0, box.h - sh), Math.max(0, box.h - sh))
  ctx.drawImage(snap, sx, sy, sw, sh, x, y, w, h)
}

/** 同画面虚化压暗铺满（1/4 分辨率上模糊再放大，重模糊看不出差别、快很多） */
function blurBg(ctx: Ctx, snap: CanvasImageSource, box: Box, f: Frame, blurPx: number, dim: number): void {
  const q = 0.25
  const c = scratch('list-blur', f.W * q, f.H * q)
  const g = c?.getContext('2d')
  if (!c || !g || box.w < 1 || box.h < 1) return
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, c.width, c.height)
  const s = Math.max(c.width / box.w, c.height / box.h) * 1.1
  g.filter = blurPx > 0.5 ? `blur(${(blurPx * q).toFixed(1)}px)` : 'none'
  g.drawImage(snap, box.x, box.y, box.w, box.h, (c.width - box.w * s) / 2, (c.height - box.h * s) / 2, box.w * s, box.h * s)
  g.filter = 'none'
  // 先铺不透明底：抠像片段虚化后四周是透明的，不垫底会透出下层没虚化的原片
  ctx.fillStyle = '#0b0b0d'
  ctx.fillRect(0, 0, f.W, f.H)
  ctx.drawImage(c, 0, 0, f.W, f.H)
  if (dim < 0.999) {
    ctx.fillStyle = `rgba(0,0,0,${(1 - clamp01(dim)).toFixed(3)})`
    ctx.fillRect(0, 0, f.W, f.H)
  }
}

/** 黑底横排点阵（原片并列句段落的底），按画布尺寸缓存 */
const dotCache = new Map<string, HTMLCanvasElement>()
function dotGrid(ctx: Ctx, f: Frame): void {
  const key = `${f.W}x${f.H}`
  let c = dotCache.get(key)
  if (!c && typeof document !== 'undefined') {
    c = document.createElement('canvas')
    c.width = f.W
    c.height = f.H
    const g = c.getContext('2d')
    if (g) {
      g.fillStyle = '#040404'
      g.fillRect(0, 0, f.W, f.H)
      const rowGap = f.H * 0.052
      const dotGap = f.S * 0.03
      const r = Math.max(0.6, f.S * 0.0026)
      g.fillStyle = 'rgba(255,255,255,0.34)'
      g.beginPath()
      for (let y = rowGap * 0.6; y < f.H; y += rowGap) {
        for (let x = dotGap / 2; x < f.W; x += dotGap) {
          g.moveTo(x + r, y)
          g.arc(x, y, r, 0, Math.PI * 2)
        }
      }
      g.fill()
    }
    dotCache.set(key, c)
    if (dotCache.size > 6) dotCache.delete(dotCache.keys().next().value ?? '')
  }
  if (c) ctx.drawImage(c, 0, 0)
  else {
    ctx.fillStyle = '#040404'
    ctx.fillRect(0, 0, f.W, f.H)
  }
}

// ── 文字 ──────────────────────────────────────────────────────────────

type Lab = {
  size: number
  fill: string | CanvasGradient
  stroke?: string
  sw?: number
  weight?: number
  family?: string
  italic?: boolean
  glow?: string
  glowBlur?: number
  shadow?: string
  shadowBlur?: number
  shadowY?: number
  align?: CanvasTextAlign
}

function setFont(ctx: Ctx, o: Lab): void {
  ctx.font = fontString({ family: o.family ?? 'sans', size: o.size, weight: o.weight ?? 900, italic: o.italic })
}

function measure(ctx: Ctx, text: string, o: Lab): number {
  ctx.save()
  setFont(ctx, o)
  const w = ctx.measureText(text).width
  ctx.restore()
  return w
}

function label(ctx: Ctx, text: string, x: number, y: number, o: Lab): void {
  if (!text || o.size < 1) return
  ctx.save()
  setFont(ctx, o)
  ctx.textAlign = o.align ?? 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  if (o.glow) {
    ctx.shadowColor = o.glow
    ctx.shadowBlur = o.glowBlur ?? o.size * 0.35
    ctx.fillStyle = o.glow
    ctx.fillText(text, x, y)
    ctx.fillText(text, x, y)
    ctx.shadowColor = 'rgba(0,0,0,0)'
    ctx.shadowBlur = 0
  }
  if (o.shadow) {
    ctx.shadowColor = o.shadow
    ctx.shadowBlur = o.shadowBlur ?? o.size * 0.12
    ctx.shadowOffsetY = o.shadowY ?? o.size * 0.05
  }
  if (o.stroke && (o.sw ?? 0) > 0) {
    ctx.strokeStyle = o.stroke
    ctx.lineWidth = (o.sw ?? 0) * 2
    ctx.strokeText(text, x, y)
    ctx.shadowColor = 'rgba(0,0,0,0)'
  }
  ctx.fillStyle = o.fill
  ctx.fillText(text, x, y)
  ctx.restore()
}

/** 标题：字库粗体或笔画艺术字（handLetter），超宽自动缩字号 */
function title(ctx: Ctx, text: string, x: number, y: number, size: number, fill: string, stroke: string, sw: number, lettering: string, maxW: number): void {
  if (!text) return
  if ((HAND_STYLES as readonly string[]).includes(lettering)) {
    const s = Math.min(size, maxW / Math.max(1, [...text].length * 1.04))
    ctx.save()
    ctx.translate(x, y)
    // 标题压在照片上要清楚：笔画加粗、不要飞白，描边比字库字细
    // （笔画字的笔道比粗黑体细，同样宽的深色描边会把白色笔道吃掉，整个字看着发黑）
    paintHandText(
      ctx,
      handSpec({ text, size: s, style: lettering as HandStyle, fill, edge: sw > 0 ? stroke : '', edgeWidth: Math.min(0.035, sw / Math.max(1, s)), weight: 1.2, reveal: 'none', jitter: 0.002, dry: 0 }),
      { write: 1, time: 0 }
    )
    ctx.restore()
    return
  }
  const o: Lab = { size, fill, stroke, sw, weight: 900, shadow: 'rgba(0,0,0,0.45)', shadowBlur: size * 0.12, shadowY: size * 0.05 }
  const w = measure(ctx, text, o)
  if (w > maxW) {
    o.size = (size * maxW) / w
    o.sw = (sw * maxW) / w
  }
  label(ctx, text, x, y, o)
}

function typed(text: string, age: number, cps: number): string {
  if (age <= 0) return ''
  const chars = [...text]
  return chars.slice(0, Math.min(chars.length, Math.floor(age * cps))).join('')
}

/** 打字机：整段按居中算好起点，逐字往右写；cursor = bar 细竖线 / block 方块 */
function typedLabel(ctx: Ctx, full: string, shown: string, cx: number, cy: number, o: Lab, cursor: 'bar' | 'block' | 'none', cursorColor: string): void {
  const fw = measure(ctx, full, o)
  const x0 = cx - fw / 2
  if (shown) label(ctx, shown, x0, cy, { ...o, align: 'left' })
  if (cursor === 'none') return
  const sw = shown ? measure(ctx, shown, o) : 0
  ctx.save()
  ctx.fillStyle = cursorColor
  if (cursor === 'bar') ctx.fillRect(x0 + sw + o.size * 0.08, cy - o.size * 0.5, Math.max(1, o.size * 0.07), o.size)
  else ctx.fillRect(x0 + sw + o.size * 0.05, cy - o.size * 0.46, o.size * 0.5, o.size * 0.92)
  ctx.restore()
}

// ── 1. 虚线托盘 ───────────────────────────────────────────────────────

function tray(work: HTMLCanvasElement, ctx: Ctx, item: FxItem, v: MotionValues, tools: ListTools): void {
  const f = frameOf(work)
  const items = listOf(strParam(v, 'items', '薯条|炸鸡|汉堡包'))
  const n = items.length
  if (!n) return
  const { t, at } = clockOf(item, v, n)
  const alpha = clamp01(t / 0.12)
  if (alpha <= 0) return
  const snap = tools.snapshot('list-tray', work)
  const vis = visualsOf(v, tools, n, ['#888888'])
  const sc = numParam(v, 'scale', 1)
  const pw = Math.min(f.FW * 0.96, numParam(v, 'w', 0.82) * f.FW * Math.max(1, n / 3))
  const ph = 0.38 * f.S * sc
  const cx = f.FX + f.FW / 2
  const cy = numParam(v, 'y', 0.69) * f.H
  const x0 = cx - pw / 2
  const y0 = cy - ph / 2
  const path = rrPath(x0, y0, pw, ph, 0.026 * f.S * sc)
  ctx.globalAlpha = alpha
  const ps = lerp(0.94, 1, easeOut(t / 0.2))
  ctx.translate(cx, cy)
  ctx.scale(ps, ps)
  ctx.translate(-cx, -cy)
  // 毛玻璃：框里是同画面轻模糊 + 一层白
  if (snap) {
    ctx.save()
    ctx.clip(path)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.filter = `blur(${(0.012 * f.S).toFixed(1)}px)`
    ctx.drawImage(snap, 0, 0)
    ctx.filter = 'none'
    ctx.restore()
  }
  ctx.fillStyle = `rgba(255,255,255,${clamp01(numParam(v, 'glass', 0.16)).toFixed(3)})`
  ctx.fill(path)
  ctx.save()
  ctx.lineWidth = Math.max(1, 0.0048 * f.S * sc)
  ctx.setLineDash([0.014 * f.S * sc, 0.009 * f.S * sc])
  ctx.strokeStyle = strParam(v, 'borderColor', '#ffffff')
  ctx.stroke(path)
  ctx.restore()
  const colW = pw / n
  const iconS = Math.min(0.15 * f.S * sc, colW * 0.62)
  const longest = Math.max(...items.map((s) => [...s].length))
  const o: Lab = {
    size: Math.min(numParam(v, 'labelSize', 0.06) * f.S * sc, (colW * 0.92) / Math.max(1, longest)),
    fill: strParam(v, 'labelColor', '#ffffff'),
    stroke: strParam(v, 'labelStroke', '#1a1a1a'),
    sw: 0.0055 * f.S * sc,
    weight: 900,
    shadow: 'rgba(0,0,0,0.45)'
  }
  const cps = Math.max(1, numParam(v, 'typeCps', 12))
  const cursorOn = boolParam(v, 'cursor', true)
  for (let i = 0; i < n; i += 1) {
    const age = t - at[i]
    if (age <= 0) continue
    const ccx = x0 + colW * (i + 0.5)
    icon(ctx, vis[i], ccx, y0 + ph * 0.42, iconS * pop(age, 0.28))
    const ta = age - 0.06
    const shown = typed(items[i], ta, cps)
    const typing = cursorOn && ta > -0.06 && ta < [...items[i]].length / cps + 0.15
    typedLabel(ctx, items[i], shown, ccx, y0 + ph * 0.79, o, typing ? 'bar' : 'none', String(o.fill))
  }
}

// ── 2. 圆头像环词 ─────────────────────────────────────────────────────

/** 词绕圆框的方位（度，屏幕坐标：0 = 右，90 = 下）；3 个词 = 左下 → 右下 → 正上（原片顺序） */
const ORBIT_ANGLES: Record<number, number[]> = {
  1: [-90],
  2: [135, 45],
  3: [135, 45, -90],
  4: [148, 32, -148, -32],
  5: [150, 30, -90, -150, -30],
  6: [150, 90, 30, -150, -90, -30]
}

function orbit(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: ListTools): void {
  const f = frameOf(work)
  const items = listOf(strParam(v, 'items', '芒果|榴莲|菠萝蜜'))
  const n = items.length
  if (!n) return
  const snap = tools.snapshot('list-orbit', work)
  if (!snap) return
  const { t, at } = clockOf(item, v, n)
  ctx.clearRect(0, 0, f.W, f.H)
  blurBg(ctx, snap, box, f, numParam(v, 'bgBlur', 50) * f.k, numParam(v, 'bgDim', 0.62))
  const cx = f.FX + numParam(v, 'cx', 0.5) * f.FW
  const cy = numParam(v, 'cy', 0.37) * f.H
  const r = numParam(v, 'radius', 0.27) * f.S
  const ps = lerp(0.55, 1, easeBack(t / 0.32))
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(ps, ps)
  ctx.save()
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.clip()
  const side = Math.min(box.w, box.h) / Math.max(0.2, numParam(v, 'zoom', 1.45))
  ctx.drawImage(snap, box.x + numParam(v, 'focusX', 0.5) * box.w - side / 2, box.y + numParam(v, 'focusY', 0.33) * box.h - side / 2, side, side, -r, -r, r * 2, r * 2)
  ctx.restore()
  const ring = numParam(v, 'ringWidth', 5) * f.k
  if (ring > 0.05) {
    ctx.lineWidth = Math.max(1, ring)
    ctx.strokeStyle = strParam(v, 'ringColor', '#ffffff')
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
  const size = numParam(v, 'size', 0.115) * f.S
  const angles = ORBIT_ANGLES[Math.min(6, n)] ?? ORBIT_ANGLES[3]
  const fill = strParam(v, 'color', '#fff27a')
  const stroke = strParam(v, 'stroke', '#3a2a00')
  const sw = numParam(v, 'strokeWidth', 0) * f.k
  const lettering = strParam(v, 'lettering', 'font')
  const art = (HAND_STYLES as readonly string[]).includes(lettering)
  for (let i = 0; i < n; i += 1) {
    const s = pop(t - at[i], 0.3)
    if (s <= 0.01) continue
    const a = ((angles[i] ?? -90) * Math.PI) / 180
    const dist = r * ps + 0.012 * f.S + size * 0.62
    // 下半圈字头朝圆心、上半圈字头朝外：任何位置都是正着读
    const rot = Math.sin(a) > 0.05 ? a - Math.PI / 2 : a + Math.PI / 2
    ctx.save()
    ctx.translate(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist)
    ctx.rotate(rot)
    ctx.scale(s, s)
    if (art) title(ctx, items[i], 0, 0, size, fill, stroke, sw, lettering, f.FW * 0.6)
    else label(ctx, items[i], 0, 0, { size, fill, stroke: sw > 0 ? stroke : undefined, sw, weight: 900, shadow: 'rgba(0,0,0,0.5)', shadowBlur: size * 0.15, shadowY: size * 0.04 })
    ctx.restore()
  }
}

// ── 3. 小人打字列表 ───────────────────────────────────────────────────

function typer(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: ListTools): void {
  const f = frameOf(work)
  const items = listOf(strParam(v, 'items', '油条|豆浆|茶叶蛋'))
  const n = items.length
  if (!n) return
  const notes = barOf(strParam(v, 'notes', ''))
  const snap = tools.snapshot('list-typer', work)
  const { t, at } = clockOf(item, v, n)
  ctx.clearRect(0, 0, f.W, f.H)
  const bg = strParam(v, 'bg', 'dots')
  if (bg === 'blur' && snap) blurBg(ctx, snap, box, f, 60 * f.k, 0.35)
  else if (bg === 'black') {
    ctx.fillStyle = '#000000'
    ctx.fillRect(0, 0, f.W, f.H)
  } else dotGrid(ctx, f)
  const photos = boolParam(v, 'photoRows', false)
  const entries = photos ? visualsOf(v, tools, n, []) : []
  const pitch = photos ? Math.min(f.H * 0.26, f.H * 0.76 / n) : Math.min(0.255 * f.H, (0.86 * f.H) / n)
  const gy = numParam(v, 'y', 0.45) * f.H
  let tw = 0.31 * f.S
  let th = tw / 0.745
  if (th > pitch * 0.92) {
    th = pitch * 0.92
    tw = th * 0.745
  }
  if (photos) {
    tw = numParam(v, 'photoWidth', 0.22) * f.W
    th = Math.min(tw * 1.25, pitch * 0.84)
  }
  const tx = photos ? numParam(v, 'photoX', 0.29) * f.W - tw / 2 : f.FX + 0.11 * f.FW
  const textCX = photos ? numParam(v, 'textX', 0.685) * f.W : f.FX + numParam(v, 'textX', 0.685) * f.FW
  const size = Math.min(numParam(v, 'textSize', 0.17) * f.S, pitch * 0.42)
  const main: Lab = { size, fill: strParam(v, 'textColor', '#ffffff'), weight: 700 }
  const note: Lab = { size: size * numParam(v, 'noteSize', 0.41), fill: strParam(v, 'noteColor', '#ff2442'), weight: 500 }
  const cps = Math.max(1, numParam(v, 'typeCps', 9))
  const cursorOn = boolParam(v, 'cursor', true)
  for (let i = 0; i < n; i += 1) {
    const age = t - at[i]
    if (age <= 0) continue
    const rowY = gy + (i - (n - 1) / 2) * pitch
    const entry = entries[i]
    if (snap || entry?.img) {
      const ts = lerp(0.82, 1, easeBack(age / 0.22))
      const tcx = tx + tw / 2
      ctx.save()
      ctx.globalAlpha = clamp01(age / 0.1)
      ctx.translate(tcx, rowY)
      ctx.scale(ts, ts)
      ctx.translate(-tcx, -rowY)
      if (photos) ctx.clip(rrPath(tx, rowY - th / 2, tw, th, numParam(v, 'photoRadius', 0.08) * Math.min(tw, th)))
      if (entry?.img) {
        clipCrop(ctx, entry.img, { x: 0, y: 0, w: entry.iw, h: entry.ih }, tx, rowY - th / 2, tw, th, v, 0.5, 0.42)
      } else if (snap) clipCrop(ctx, snap, box, tx, rowY - th / 2, tw, th, v, 0.5, 0.42)
      ctx.restore()
    }
    const nt = notes[i] ?? ''
    // Fit a whole row once. Sizing by the typed prefix makes it wobble with each letter.
    const room = Math.max(0.08 * f.W, Math.min(textCX - tx - tw - 0.035 * f.W, 0.95 * f.W - textCX) * 2)
    const fit = (value: string, o: Lab, margin: number) => photos ? {
      ...o, size: o.size * Math.min(1, room / Math.max(1, measure(ctx, value, o) + margin * o.size))
    } : o
    const line = fit(items[i], main, cursorOn ? 1.1 : 0)
    const baseline = rowY + (photos && nt ? line.size * 0.25 : 0)
    if (nt) typedLabel(ctx, nt, typed(nt, age, 22), textCX, baseline - line.size * 0.86, fit(nt, note, 0), 'none', '')
    const ma = age - 0.12
    const done = [...items[i]].length / cps
    typedLabel(ctx, items[i], typed(items[i], ma, cps), textCX, baseline, line, cursorOn && ma < done + 0.18 ? 'block' : 'none', String(main.fill))
  }
}

// ── 4. 横幅卡轮播 + 人物竖框 ─────────────────────────────────────────

function carousel(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: ListTools): void {
  const f = frameOf(work)
  const items = listOf(strParam(v, 'items', '烧烤|啤酒|麻辣烫'))
  const n = items.length
  if (!n) return
  const snap = tools.snapshot('list-carousel', work)
  const clock = clockOf(item, v, n)
  const { t, at } = clock
  const vis = visualsOf(v, tools, n, paletteOf(v, '#ff7a3d,#f5b82e,#e8453c'))
  ctx.clearRect(0, 0, f.W, f.H)
  dotGrid(ctx, f)
  const rad = 0.026 * f.S
  // 人物竖框
  const pw = numParam(v, 'pipW', 0.46) * f.S
  const ph = pw / 0.667
  const pcx = f.FX + numParam(v, 'pipX', 0.5) * f.FW
  const pcy = numParam(v, 'pipY', 0.62) * f.H
  if (snap) {
    const s = lerp(0.92, 1, easeOut(t / 0.22))
    ctx.save()
    ctx.globalAlpha = clamp01(t / 0.12)
    ctx.translate(pcx, pcy)
    ctx.scale(s, s)
    ctx.translate(-pcx, -pcy)
    const path = rrPath(pcx - pw / 2, pcy - ph / 2, pw, ph, rad)
    ctx.save()
    ctx.clip(path)
    clipCrop(ctx, snap, box, pcx - pw / 2, pcy - ph / 2, pw, ph, v, 0.5, 0.42)
    ctx.restore()
    ctx.lineWidth = Math.max(1, 0.005 * f.S)
    ctx.setLineDash([0.011 * f.S, 0.007 * f.S])
    ctx.strokeStyle = strParam(v, 'pipBorder', '#ff7a7a')
    ctx.stroke(path)
    ctx.restore()
  }
  // 卡片：新卡从右侧推进来，旧卡同时被推出左侧
  const a = activeOf(clock)
  if (a < 0) return
  const cw = numParam(v, 'cardW', 0.9) * f.FW
  const ch = cw / 2.18
  const ccx = f.FX + f.FW / 2
  const ccy = numParam(v, 'cardY', 0.21) * f.H
  const p = easeOut((t - at[a]) / Math.max(0.05, numParam(v, 'slideSec', 0.3)))
  const titleSize = numParam(v, 'titleSize', 0.157) * f.S
  const lettering = strParam(v, 'lettering', 'font')
  const card = (i: number, x: number): void => {
    const x0 = x - cw / 2
    const y0 = ccy - ch / 2
    if (x0 > f.W || x0 + cw < 0) return
    const path = rrPath(x0, y0, cw, ch, rad)
    ctx.save()
    ctx.clip(path)
    photo(ctx, vis[i], x0, y0, cw, ch)
    ctx.restore()
    title(ctx, items[i], x, ccy, titleSize, strParam(v, 'titleColor', '#ffffff'), strParam(v, 'titleStroke', '#141414'), 0.012 * f.S, lettering, cw * 0.86)
    ctx.save()
    ctx.lineWidth = Math.max(1, 0.005 * f.S)
    ctx.setLineDash([0.012 * f.S, 0.008 * f.S])
    ctx.strokeStyle = strParam(v, 'cardBorder', '#ffffff')
    ctx.stroke(path)
    ctx.restore()
  }
  card(a, ccx + (1 - p) * (f.W - ccx + cw / 2 + 2))
  if (a > 0 && p < 1) card(a - 1, ccx - p * (ccx + cw / 2 + 2))
}

// ── 5. 透明泡泡 ───────────────────────────────────────────────────────

/** [x（列宽比例）, y（画面高比例）, 半径（短边比例）]，按原片两组摆位量的 */
const BUBBLE_SPOTS: Record<'a' | 'b', Array<[number, number, number]>> = {
  a: [
    [0.296, 0.677, 0.296],
    [0.796, 0.54, 0.2],
    [0.111, 0.182, 0.195],
    [0.79, 0.2, 0.17],
    [0.5, 0.36, 0.15],
    [0.22, 0.43, 0.14]
  ],
  b: [
    [0.611, 0.719, 0.315],
    [0.194, 0.273, 0.2],
    [0.815, 0.133, 0.195],
    [0.17, 0.58, 0.16],
    [0.86, 0.42, 0.15],
    [0.5, 0.3, 0.14]
  ]
}

function star(ctx: Ctx, x: number, y: number, s: number): void {
  ctx.save()
  ctx.fillStyle = 'rgba(255,255,255,0.95)'
  ctx.shadowColor = '#ffffff'
  ctx.shadowBlur = s * 0.8
  ctx.beginPath()
  ctx.moveTo(x, y - s)
  ctx.quadraticCurveTo(x, y, x + s * 0.7, y)
  ctx.quadraticCurveTo(x, y, x, y + s)
  ctx.quadraticCurveTo(x, y, x - s * 0.7, y)
  ctx.quadraticCurveTo(x, y, x, y - s)
  ctx.fill()
  ctx.restore()
}

/** minX / maxX：画面左右边。泡泡可以半出画（原片就是），字要整个留在画里 */
function bubble(ctx: Ctx, x: number, y: number, r: number, vis: Visual, text: string, labelRatio: number, minX: number, maxX: number): void {
  if (r < 2) return
  // 泡泡里的东西（配图裁圆 / emoji）
  ctx.save()
  ctx.beginPath()
  ctx.arc(x, y, r * 0.97, 0, Math.PI * 2)
  ctx.clip()
  if (vis.img) {
    const ir = r * 0.6
    ctx.beginPath()
    ctx.arc(x, y - r * 0.12, ir, 0, Math.PI * 2)
    ctx.clip()
    cover(ctx, vis.img, vis.iw, vis.ih, x - ir, y - r * 0.12 - ir, ir * 2, ir * 2)
  } else emoji(ctx, vis.emoji, x, y - r * 0.14, r * 0.95)
  ctx.restore()
  // 玻璃：中间几乎透明、边缘变白（菲涅耳）
  const body = ctx.createRadialGradient(x - r * 0.25, y - r * 0.3, r * 0.05, x, y, r)
  body.addColorStop(0, 'rgba(255,255,255,0.06)')
  body.addColorStop(0.55, 'rgba(210,235,255,0.04)')
  body.addColorStop(0.84, 'rgba(160,205,255,0.15)')
  body.addColorStop(0.96, 'rgba(225,245,255,0.45)')
  body.addColorStop(1, 'rgba(255,255,255,0.75)')
  ctx.fillStyle = body
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  // 右下彩虹边
  const iri = ctx.createLinearGradient(x + r * 0.8, y - r * 0.3, x - r * 0.3, y + r)
  iri.addColorStop(0, 'rgba(120,255,240,0)')
  iri.addColorStop(0.4, 'rgba(120,220,255,0.38)')
  iri.addColorStop(0.75, 'rgba(255,140,230,0.32)')
  iri.addColorStop(1, 'rgba(255,140,230,0)')
  ctx.save()
  ctx.strokeStyle = iri
  ctx.lineWidth = r * 0.05
  ctx.beginPath()
  ctx.arc(x, y, r * 0.95, -0.2, Math.PI * 0.78)
  ctx.stroke()
  // 左上弯月高光
  ctx.strokeStyle = 'rgba(255,255,255,0.62)'
  ctx.lineCap = 'round'
  ctx.lineWidth = r * 0.07
  ctx.shadowColor = 'rgba(255,255,255,0.8)'
  ctx.shadowBlur = r * 0.08
  ctx.beginPath()
  ctx.arc(x, y, r * 0.83, Math.PI * 1.08, Math.PI * 1.42)
  ctx.stroke()
  ctx.restore()
  star(ctx, x - r * 0.05, y - r * 0.87, r * 0.15)
  ctx.fillStyle = 'rgba(255,255,255,0.6)'
  ctx.beginPath()
  ctx.arc(x + r * 0.6, y + r * 0.52, r * 0.035, 0, Math.PI * 2)
  ctx.fill()
  // 发光斜体字：白 → 主色浅调渐变 + 同色辉光
  const size = Math.min(r * labelRatio, (r * 1.75) / Math.max(1, [...text].length))
  const half = measure(ctx, text, { size, fill: '#fff', weight: 900 }) / 2 + size * 0.2
  ctx.save()
  ctx.translate(clamp(x - r * 0.02, minX + half, maxX - half), y + r * 0.46)
  ctx.rotate(-0.16)
  ctx.transform(1, 0, -0.12, 1, 0, 0)
  const grad = ctx.createLinearGradient(0, -size / 2, 0, size / 2)
  grad.addColorStop(0, '#ffffff')
  grad.addColorStop(0.45, '#ffffff')
  grad.addColorStop(1, mix(vis.color, '#ffffff', 0.3))
  label(ctx, text, 0, 0, { size, fill: grad, stroke: mix(vis.color, '#000000', 0.25), sw: size * 0.035, weight: 900, glow: vis.color, glowBlur: size * 0.45 })
  ctx.restore()
}

function bubbles(work: HTMLCanvasElement, ctx: Ctx, item: FxItem, v: MotionValues, tools: ListTools): void {
  const f = frameOf(work)
  const items = listOf(strParam(v, 'items', '生蚝|扇贝|三文鱼'))
  const n = items.length
  if (!n) return
  const { t, at } = clockOf(item, v, n)
  const vis = visualsOf(v, tools, n, paletteOf(v, '#2f7bff,#ff3d8b,#ff7a1a'))
  const spots = BUBBLE_SPOTS[strParam(v, 'arrange', 'a') === 'b' ? 'b' : 'a']
  const scale = numParam(v, 'size', 1)
  const fly = Math.max(0.05, numParam(v, 'flySec', 0.4))
  const amp = numParam(v, 'float', 1)
  const ratio = numParam(v, 'labelSize', 0.42)
  for (let i = 0; i < n; i += 1) {
    const age = t - at[i]
    if (age <= 0) continue
    const [sx, sy, sr] = spots[i] ?? spots[0]
    const u = clamp01(age / fly)
    const e = easeOut(u)
    // 从镜头前飞来：先大、偏下偏中，缩小落位，之后轻轻漂
    const x0 = f.FX + sx * f.FW
    const y0 = sy * f.H
    const x = lerp(x0 + (f.FX + f.FW / 2 - x0) * 0.3, x0, e) + Math.cos(t * 1.3 + i * 2.1) * 0.005 * f.S * amp
    const y = lerp(y0 + 0.2 * f.H, y0, e) + Math.sin(t * 1.9 + i * 1.7) * 0.008 * f.H * amp
    ctx.save()
    ctx.globalAlpha = clamp01(u * 3)
    bubble(ctx, x, y, sr * f.S * scale * lerp(2.3, 1, e), vis[i], items[i], ratio, 0, f.W)
    ctx.restore()
  }
}

// ── 6. 彩旗卡阶梯 ─────────────────────────────────────────────────────

function flags(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: ListTools): void {
  const f = frameOf(work)
  const items = listOf(strParam(v, 'items', '薯片|虾条|爆米花'))
  const n = items.length
  if (!n) return
  const snap = tools.snapshot('list-flags', work)
  if (!snap) return
  const { t, at } = clockOf(item, v, n)
  const vis = visualsOf(v, tools, n, paletteOf(v, '#f8a700,#3a9bf6,#19df6c'))
  ctx.clearRect(0, 0, f.W, f.H)
  blurBg(ctx, snap, box, f, numParam(v, 'bgBlur', 60) * f.k, numParam(v, 'bgDim', 0.55))
  let cw = numParam(v, 'cardW', 0.62) * f.FW
  let ch = cw / 1.78
  const pitch = Math.min(0.212 * f.H, (0.86 * f.H) / n)
  if (ch > pitch * 0.86) {
    ch = pitch * 0.86
    cw = ch * 1.78
  }
  const gy = numParam(v, 'y', 0.44) * f.H
  const ccx = f.FX + f.FW / 2
  const off = 0.019 * f.S
  const titleSize = numParam(v, 'titleSize', 0.157) * f.S
  const lettering = strParam(v, 'lettering', 'bubble')
  const popSec = Math.max(0.05, numParam(v, 'popSec', 0.3))
  for (let i = 0; i < n; i += 1) {
    const age = t - at[i]
    if (age <= 0) continue
    const cy = gy + (i - (n - 1) / 2) * pitch
    const L = ccx - cw / 2
    const Rr = ccx + cw / 2
    const Tp = cy - ch / 2
    const Bm = cy + ch / 2
    const left = i % 2 === 0
    const edge = left ? f.FX : f.FX + f.FW
    const u = clamp01(age / popSec)
    const s = lerp(0.28, 1, easeBack(u))
    // 从彩旗贴着屏幕边的那个角放大出来
    ctx.save()
    ctx.globalAlpha = clamp01(u * 4)
    ctx.translate(edge, Bm + off)
    ctx.scale(s, s)
    ctx.translate(-edge, -(Bm + off))
    ctx.fillStyle = vis[i].color
    ctx.beginPath()
    if (left) {
      ctx.moveTo(L + 0.013 * f.S, Tp + off)
      ctx.lineTo(edge, Bm + off)
      ctx.lineTo(Rr - 0.04 * f.S, Bm + off)
      ctx.lineTo(Rr - 0.04 * f.S, Tp + off)
    } else {
      ctx.moveTo(Rr - 0.013 * f.S, Tp + off)
      ctx.lineTo(edge, Bm + off)
      ctx.lineTo(L + 0.04 * f.S, Bm + off)
      ctx.lineTo(L + 0.04 * f.S, Tp + off)
    }
    ctx.closePath()
    ctx.fill()
    const path = rrPath(L, Tp, cw, ch, 0.03 * f.S)
    ctx.save()
    ctx.clip(path)
    photo(ctx, vis[i], L, Tp, cw, ch)
    ctx.restore()
    ctx.lineWidth = Math.max(1, 0.003 * f.S)
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'
    ctx.stroke(path)
    title(ctx, items[i], ccx, cy, titleSize, strParam(v, 'titleColor', '#fff1c9'), strParam(v, 'titleStroke', '#7a3420'), 0.012 * f.S, lettering, cw * 0.86)
    ctx.restore()
  }
}

// ── 7. 图标高亮 + 人物白边 ───────────────────────────────────────────

function icons(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: ListTools): void {
  const f = frameOf(work)
  const items = listOf(strParam(v, 'items', '蛋挞|泡芙|马卡龙'))
  const n = items.length
  if (!n) return
  // 抠像检测要在清画布之前做（看的是本层四角透明不透明）
  const matted = looksMatted(work, ctx, box, item.clipId)
  const snap = tools.snapshot('list-icons', work)
  if (!snap) return
  const clock = clockOf(item, v, n)
  const t = clock.t
  const vis = visualsOf(v, tools, n, paletteOf(v, '#ffe14a,#ff8a80,#9df5a0'))
  ctx.clearRect(0, 0, f.W, f.H)
  blurBg(ctx, snap, box, f, numParam(v, 'bgBlur', 50) * f.k, numParam(v, 'bgDim', 0.6))
  // 人物：抠像片段 = 白描边贴纸（以画面底边中点缩放）；没抠像 = 白边圆角框
  const ps = numParam(v, 'personScale', 0.8)
  const rise = (1 - easeOut(t / 0.3)) * 0.25 * f.H + numParam(v, 'personY', 0) * f.H
  if (matted) {
    const dx = f.W / 2 + (box.x - f.W / 2) * ps
    const dy = f.H + (box.y - f.H) * ps + rise
    const dw = box.w * ps
    const dh = box.h * ps
    const ow = numParam(v, 'outline', 14) * f.k
    const c = ow > 0.3 ? scratch('list-sticker', f.W, f.H) : null
    const g = c?.getContext('2d')
    if (c && g) {
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, c.width, c.height)
      for (let j = 0; j < 16; j += 1) {
        const a = (j / 16) * Math.PI * 2
        g.drawImage(snap, box.x, box.y, box.w, box.h, dx + Math.cos(a) * ow, dy + Math.sin(a) * ow, dw, dh)
      }
      g.globalCompositeOperation = 'source-in'
      g.fillStyle = strParam(v, 'outlineColor', '#ffffff')
      g.fillRect(0, 0, c.width, c.height)
      g.globalCompositeOperation = 'source-over'
      ctx.save()
      ctx.shadowColor = 'rgba(0,0,0,0.35)'
      ctx.shadowBlur = ow * 1.2
      ctx.shadowOffsetY = ow * 0.4
      ctx.drawImage(c, 0, 0)
      ctx.restore()
    }
    ctx.drawImage(snap, box.x, box.y, box.w, box.h, dx, dy, dw, dh)
  } else {
    const w = 0.74 * f.FW * (ps / 0.8)
    const h = Math.min(0.64 * f.H, f.H - 0.33 * f.H)
    const x = f.FX + (f.FW - w) / 2
    const y = 0.33 * f.H + rise
    const path = rrPath(x, y, w, h + 0.05 * f.H, 0.04 * f.S)
    ctx.save()
    ctx.clip(path)
    clipCrop(ctx, snap, box, x, y, w, h + 0.05 * f.H, v, 0.5, 0.4)
    ctx.restore()
    ctx.lineWidth = Math.max(1, numParam(v, 'outline', 14) * f.k)
    ctx.strokeStyle = strParam(v, 'outlineColor', '#ffffff')
    ctx.stroke(path)
  }
  // 图标行：开场就全部弹出，说到哪个哪个高亮
  const spacing = Math.min(0.295 * f.S, (0.94 * f.FW) / n)
  const rad = Math.min(numParam(v, 'iconSize', 0.117) * f.S, spacing * 0.43)
  const rowY = numParam(v, 'y', 0.132) * f.H
  const labY = rowY + rad + 0.064 * f.S
  const act = activeOf(clock)
  for (let i = 0; i < n; i += 1) {
    const x = f.FX + f.FW / 2 + (i - (n - 1) / 2) * spacing
    const s = pop(t - i * 0.06, 0.3)
    if (s <= 0.01) continue
    ctx.save()
    ctx.translate(x, rowY)
    ctx.scale(s, s)
    const disk = ctx.createRadialGradient(-rad * 0.25, -rad * 0.3, rad * 0.1, 0, 0, rad)
    disk.addColorStop(0, '#bdbdbd')
    disk.addColorStop(1, '#575757')
    ctx.fillStyle = disk
    ctx.beginPath()
    ctx.arc(0, 0, rad, 0, Math.PI * 2)
    ctx.fill()
    if (vis[i].img) {
      ctx.save()
      ctx.beginPath()
      ctx.arc(0, 0, rad * 0.86, 0, Math.PI * 2)
      ctx.clip()
      cover(ctx, vis[i].img as CanvasImageSource, vis[i].iw, vis[i].ih, -rad * 0.86, -rad * 0.86, rad * 1.72, rad * 1.72)
      ctx.restore()
    } else emoji(ctx, vis[i].emoji, 0, 0, rad * 1.15)
    ctx.lineWidth = Math.max(1, 0.005 * f.S)
    ctx.setLineDash([0.011 * f.S, 0.008 * f.S])
    ctx.strokeStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(0, 0, rad, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
    const on = i === act
    const chars = Math.max(1, [...items[i]].length)
    const base = Math.min((on ? 0.089 : 0.061) * f.S, (spacing * 0.95) / chars)
    const bump = on ? 1 + 0.22 * (1 - easeOut((t - clock.at[i]) / 0.22)) : 1
    label(ctx, items[i], x, labY, {
      size: base * bump * s,
      fill: on ? vis[i].color : strParam(v, 'labelColor', '#ffffff'),
      stroke: on ? mix(vis[i].color, '#000000', 0.62) : 'rgba(0,0,0,0.55)',
      sw: (on ? 0.008 : 0.006) * f.S,
      weight: 900,
      shadow: 'rgba(0,0,0,0.4)'
    })
  }
}

// ── 8. 三条点亮（鼠标点击） ─────────────────────────────────────────

function cursorArrow(ctx: Ctx, x: number, y: number, s: number): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(0, 1)
  ctx.lineTo(0.24, 0.77)
  ctx.lineTo(0.4, 1.12)
  ctx.lineTo(0.55, 1.05)
  ctx.lineTo(0.4, 0.71)
  ctx.lineTo(0.72, 0.71)
  ctx.closePath()
  ctx.shadowColor = 'rgba(0,0,0,0.35)'
  ctx.shadowBlur = 0.12
  ctx.shadowOffsetY = 0.04
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.shadowColor = 'rgba(0,0,0,0)'
  ctx.lineWidth = 0.07
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#111111'
  ctx.stroke()
  ctx.restore()
}

function bands(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: ListTools): void {
  const f = frameOf(work)
  const items = listOf(strParam(v, 'items', '草莓|蓝莓|蔓越莓'))
  const n = items.length
  if (!n) return
  const snap = tools.snapshot('list-bands', work)
  const clock = clockOf(item, v, n)
  const { t, at } = clock
  const vis = visualsOf(v, tools, n, paletteOf(v, '#e8343c,#4a5fae,#d4202e'))
  ctx.clearRect(0, 0, f.W, f.H)
  const bh = f.H / n
  const gray = boolParam(v, 'gray', true)
  for (let i = 0; i < n; i += 1) {
    const y0 = i * bh
    const lit = clamp01((t - at[i]) / 0.14)
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, y0, f.W, bh + 0.5)
    ctx.clip()
    if (lit < 1) {
      if (gray) ctx.filter = 'grayscale(1) brightness(0.85)'
      photo(ctx, vis[i], 0, y0, f.W, bh)
      ctx.filter = 'none'
    }
    if (lit > 0) {
      ctx.globalAlpha = lit
      photo(ctx, vis[i], 0, y0, f.W, bh)
    }
    ctx.restore()
  }
  // 左下圆角小窗
  if (snap) {
    const pw = numParam(v, 'pipW', 0.43) * f.S
    const ph = pw / 0.873
    const px = f.FX + numParam(v, 'pipX', 0.093) * f.FW
    const py = numParam(v, 'pipY', 0.524) * f.H
    const path = rrPath(px, py, pw, ph, 0.052 * f.S)
    ctx.save()
    ctx.clip(path)
    ctx.fillStyle = '#1a1a1a'
    ctx.fill(path)
    clipCrop(ctx, snap, box, px, py, pw, ph, v, 0.5, 0.36)
    ctx.restore()
    ctx.lineWidth = Math.max(1, 0.004 * f.S)
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'
    ctx.stroke(path)
  }
  // 竖排标签 + 鼠标
  const chipW = 0.133 * f.S
  const cs = 0.074 * f.S
  const step = cs * 1.1
  const chipCX = f.FX + numParam(v, 'chipX', 0.78) * f.FW
  const chipH = (i: number): number => [...items[i]].length * step + cs * 0.7
  const chipColor = strParam(v, 'chipColor', '#ffffff')
  const [cr, cg, cb] = rgbOf(chipColor)
  const chipFill = `rgba(${cr},${cg},${cb},${clamp01(numParam(v, 'chipOpacity', 0.58)).toFixed(3)})`
  for (let i = 0; i < n; i += 1) {
    const age = t - at[i]
    if (age <= 0) continue
    const h = chipH(i)
    const cy = (i + 0.5) * bh
    const s = lerp(0.85, 1, easeOut(age / 0.15))
    ctx.save()
    ctx.globalAlpha = clamp01(age / 0.1)
    ctx.translate(chipCX, cy)
    ctx.scale(s, s)
    ctx.fillStyle = chipFill
    ctx.fill(rrPath(-chipW / 2, -h / 2, chipW, h, 0.012 * f.S))
      ;[...items[i]].forEach((ch, j) => label(ctx, ch, 0, -h / 2 + cs * 0.35 + step * (j + 0.5), { size: cs, fill: strParam(v, 'chipText', '#3c3c3c'), weight: 900 }))
    ctx.restore()
  }
  if (!boolParam(v, 'cursor', true)) return
  const tip = (i: number): [number, number] => [chipCX + chipW * 0.36, (i + 0.5) * bh + chipH(i) * 0.4]
  const a = activeOf(clock)
  const cur = Math.max(0, a)
  let [px, py] = tip(cur)
  let press = 0
  if (a >= 0) press = 1 - clamp01((t - at[a]) / 0.16)
  if (cur + 1 < n) {
    // 下一个词说出口之前 0.36 秒开始挪过去，落到标签上正好「点」下去
    const move = 0.36
    const m = clamp01((t - (at[cur + 1] - move)) / move)
    if (m > 0) {
      const e = easeInOut(m)
      const [nx, ny] = tip(cur + 1)
      px = lerp(px, nx, e) + Math.sin(e * Math.PI) * 0.05 * f.S
      py = lerp(py, ny, e)
    }
  }
  cursorArrow(ctx, px, py, 0.075 * f.S * (1 - 0.14 * Math.sin(press * Math.PI)))
}

// ── 9. 斜卡升起（人物身后） ─────────────────────────────────────────

/** 每张卡相对卡片组中心的左右错落（列宽比例，原片量的） */
const CARD3D_DX = [-0.005, 0.08, -0.085, 0.05, -0.05, 0.08]

/** 绕竖轴透视（竖条切片近似）：ang > 0 = 右边往里倒。切片要画进离屏再整张贴，直接带阴影画会一条一条发黑 */
function warpY(ctx: Ctx, src: HTMLCanvasElement, cx: number, cy: number, w: number, h: number, ang: number): void {
  const N = 24
  const d = w * 2.4
  const cos = Math.cos(ang)
  const sin = Math.sin(ang)
  const proj = (u: number): [number, number] => {
    const X = (u - 0.5) * w
    const p = d / (d + X * sin)
    return [X * cos * p, p]
  }
  for (let j = 0; j < N; j += 1) {
    const [x0, p0] = proj(j / N)
    const [x1, p1] = proj((j + 1) / N)
    const hh = (h * (p0 + p1)) / 2
    ctx.drawImage(src, (j / N) * src.width, 0, src.width / N, src.height, cx + x0, cy - hh / 2, x1 - x0 + 0.6, hh)
  }
}

function cards3d(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: ListTools): void {
  const f = frameOf(work)
  const items = listOf(strParam(v, 'items', '苹果|香蕉|哈密瓜'))
  const n = items.length
  if (!n) return
  const { t, at } = clockOf(item, v, n)
  const vis = visualsOf(v, tools, n, paletteOf(v, '#d93a3a,#f2c230,#f39a3c'))
  const behind = boolParam(v, 'behind', true) && looksMatted(work, ctx, box, item.clipId)
  // 抠像片段：下层就是原片，人物不能挪（挪了会露出下层的原人物），卡片垫在人物后面；
  // 没抠像：卡片只能压在画面上，于是像原片那样把人物推到右边、空出来的左边垫同画面虚化
  const shift = behind ? 0 : clamp(numParam(v, 'shift', 0.22), 0, 0.6)
  if (shift > 0.001) {
    const snap = tools.snapshot('list-cards3d', work)
    const sc = scratch('list-shift', f.W, f.H)
    const sg = sc?.getContext('2d')
    if (snap && sc && sg) {
      const dx = shift * f.W * easeOut(t / 0.4)
      ctx.clearRect(0, 0, f.W, f.H)
      blurBg(ctx, snap, box, f, 40 * f.k, 0.7)
      sg.setTransform(1, 0, 0, 1, 0, 0)
      sg.clearRect(0, 0, sc.width, sc.height)
      sg.drawImage(snap, dx, 0)
      // 挪过去的画面左边缘羽化，跟虚化底接上，不留一道硬边
      const fe = Math.min(dx, 0.09 * f.S)
      if (fe > 1) {
        const grad = sg.createLinearGradient(dx, 0, dx + fe, 0)
        grad.addColorStop(0, 'rgba(0,0,0,0)')
        grad.addColorStop(1, 'rgba(0,0,0,1)')
        sg.globalCompositeOperation = 'destination-in'
        sg.fillStyle = grad
        sg.fillRect(0, 0, sc.width, sc.height)
        sg.globalCompositeOperation = 'source-over'
      }
      ctx.drawImage(sc, 0, 0)
    }
  }
  let cw = numParam(v, 'cardW', 0.62) * f.FW * (1 - shift * 0.45)
  let ch = cw / 2.05
  const pitch = Math.min(0.2 * f.H, (0.86 * f.H) / n)
  if (ch > pitch * 0.9) {
    ch = pitch * 0.9
    cw = ch * 2.05
  }
  const gy = numParam(v, 'y', 0.385) * f.H
  const tilt = (numParam(v, 'tilt', 16) * Math.PI) / 180
  const popSec = Math.max(0.05, numParam(v, 'popSec', 0.34))
  const titleSize = numParam(v, 'titleSize', 0.14) * f.S
  const lettering = strParam(v, 'lettering', 'font')
  const card = scratch('list-card3d', cw, ch)
  const g = card?.getContext('2d')
  // 透视后的卡片（回弹最大 ≈1.04 倍、近端透视放大 ≤1.3 倍，留足余量）
  const wc = scratch('list-card3d-warp', cw * 1.25, ch * 1.45)
  const wg = wc?.getContext('2d')
  if (!card || !g || !wc || !wg) return
  const gx = numParam(v, 'x', 0.42)
  const bw = Math.max(1, 0.006 * f.S)
  for (let i = 0; i < n; i += 1) {
    const age = t - at[i]
    if (age <= 0) continue
    // 卡片先画到离屏（白边 + 照片 + 标题），再按透视贴上去
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, card.width, card.height)
    const path = rrPath(bw / 2, bw / 2, card.width - bw, card.height - bw, 0.008 * f.S)
    g.save()
    g.clip(path)
    photo(g, vis[i], 0, 0, card.width, card.height)
    g.restore()
    title(g, items[i], card.width / 2, card.height / 2, titleSize, strParam(v, 'titleColor', '#ffffff'), strParam(v, 'titleStroke', '#141414'), 0.013 * f.S, lettering, card.width * 0.86)
    g.lineWidth = bw
    g.strokeStyle = '#ffffff'
    g.stroke(path)
    const u = clamp01(age / popSec)
    const e = easeBack(u)
    const s = lerp(0.6, 1, e)
    // 没抠像时卡片压在人前面：左右错落收窄一半，卡片右端别盖到脸
    const dx = (CARD3D_DX[i % CARD3D_DX.length] ?? 0) * (behind ? 1 : 0.5)
    const cx = Math.max(f.FX + 0.02 * f.FW + cw / 2, f.FX + (gx + dx - shift * 0.45) * f.FW)
    const cy = gy + (i - (n - 1) / 2) * pitch + (1 - e) * 0.16 * f.H
    wg.setTransform(1, 0, 0, 1, 0, 0)
    wg.clearRect(0, 0, wc.width, wc.height)
    warpY(wg, card, wc.width / 2, wc.height / 2, cw * s, ch * s, (i % 2 === 0 ? 1 : -1) * tilt)
    ctx.save()
    ctx.globalAlpha = clamp01(u * 3)
    // 抠像片段：卡片垫到人物后面（只落在透明处）
    if (behind) ctx.globalCompositeOperation = 'destination-over'
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = 0.02 * f.S
    ctx.shadowOffsetY = 0.008 * f.S
    ctx.drawImage(wc, cx - wc.width / 2, cy - wc.height / 2)
    ctx.restore()
  }
}

// ── 入口 ──────────────────────────────────────────────────────────────

/** work 阶段：按效果条顺序逐个重画本层画面 */
export function applyListWork(work: HTMLCanvasElement, ctx: Ctx, box: Box, effects: FxItem[], tools: ListTools): void {
  for (const item of effects) {
    if (!LIST_IDS.has(item.id)) continue
    const v = tools.values(item)
    ctx.save()
    try {
      withPaintObjects(ctx,v,(surface,at)=>{
        const ctx=surface
        const timed=at==null?item:{...item,time:at,progress:at/Math.max(.001,item.duration??1)}
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.globalAlpha = 1
        ctx.globalCompositeOperation = 'source-over'
        ctx.filter = 'none'
        if (timed.id === 'fx-list-tray') tray(work, ctx, timed, v, tools)
        else if (timed.id === 'fx-list-orbit') orbit(work, ctx, box, timed, v, tools)
        else if (timed.id === 'fx-list-typer') typer(work, ctx, box, timed, v, tools)
        else if (timed.id === 'fx-list-carousel') carousel(work, ctx, box, timed, v, tools)
        else if (timed.id === 'fx-list-bubbles') bubbles(work, ctx, timed, v, tools)
        else if (timed.id === 'fx-list-flags') flags(work, ctx, box, timed, v, tools)
        else if (timed.id === 'fx-list-icons') icons(work, ctx, box, timed, v, tools)
        else if (timed.id === 'fx-list-bands') bands(work, ctx, box, timed, v, tools)
        else if (timed.id === 'fx-list-cards3d') cards3d(work, ctx, box, timed, v, tools)
      },item.time??0)
    } finally {
      ctx.restore()
    }
  }
}

/** 面板缩略图兜底（拿不到预览素材时）：示意版式 */
export function paintListThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!LIST_IDS.has(id)) return false
  const s = Math.min(width, height)
  const cx = width / 2
  const g = ctx.createLinearGradient(0, 0, 0, height)
  g.addColorStop(0, '#1f2937')
  g.addColorStop(1, '#0b1020')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, width, height)
  ctx.save()
  const person = (x: number, y: number, k: number): void => {
    ctx.fillStyle = '#94a3b8'
    ctx.beginPath()
    ctx.arc(x, y - k * 0.35, k * 0.22, 0, Math.PI * 2)
    ctx.fill()
    ctx.fill(rrPath(x - k * 0.38, y - k * 0.08, k * 0.76, k * 0.6, k * 0.2))
  }
  const words = ['一', '二', '三']
  const colors = ['#f8a700', '#3a9bf6', '#19df6c']
  if (id === 'fx-list-tray') {
    person(cx, height * 0.55, s * 0.7)
    ctx.setLineDash([s * 0.04, s * 0.03])
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = Math.max(1, s * 0.015)
    ctx.stroke(rrPath(cx - s * 0.5, height * 0.62, s, s * 0.3, s * 0.04))
    words.forEach((w, i) => label(ctx, w, cx + (i - 1) * s * 0.32, height * 0.62 + s * 0.15, { size: s * 0.12, fill: '#ffffff' }))
  } else if (id === 'fx-list-orbit') {
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = Math.max(1, s * 0.012)
    ctx.beginPath()
    ctx.arc(cx, height * 0.45, s * 0.22, 0, Math.PI * 2)
    ctx.stroke()
    person(cx, height * 0.5, s * 0.45)
      ;[135, 45, -90].forEach((d, i) => {
        const a = (d * Math.PI) / 180
        label(ctx, words[i], cx + Math.cos(a) * s * 0.32, height * 0.45 + Math.sin(a) * s * 0.32, { size: s * 0.12, fill: '#fff27a' })
      })
  } else if (id === 'fx-list-typer') {
    words.forEach((w, i) => {
      person(cx - s * 0.3, height * (0.25 + i * 0.27), s * 0.22)
      label(ctx, w + w, cx + s * 0.15, height * (0.25 + i * 0.27), { size: s * 0.13, fill: '#ffffff', weight: 700 })
    })
  } else if (id === 'fx-list-carousel') {
    ctx.fillStyle = '#f59e0b'
    ctx.fill(rrPath(cx - s * 0.5, height * 0.08, s, s * 0.3, s * 0.03))
    label(ctx, '卡片', cx, height * 0.08 + s * 0.15, { size: s * 0.12, fill: '#ffffff', stroke: '#111', sw: s * 0.01 })
    person(cx, height * 0.78, s * 0.5)
  } else if (id === 'fx-list-bubbles') {
    person(cx, height * 0.6, s * 0.8)
      ;[[0.3, 0.68, 0.2], [0.75, 0.5, 0.14], [0.2, 0.25, 0.13]].forEach(([x, y, r]) => {
        ctx.strokeStyle = 'rgba(200,230,255,0.9)'
        ctx.lineWidth = Math.max(1, s * 0.01)
        ctx.beginPath()
        ctx.arc(width * x, height * y, s * r, 0, Math.PI * 2)
        ctx.stroke()
      })
  } else if (id === 'fx-list-flags') {
    words.forEach((w, i) => {
      const y = height * (0.12 + i * 0.29)
      ctx.fillStyle = colors[i]
      ctx.fillRect(cx - s * 0.4, y + s * 0.2, s * 0.8, s * 0.05)
      ctx.fillStyle = '#cbd5e1'
      ctx.fill(rrPath(cx - s * 0.35, y, s * 0.7, s * 0.22, s * 0.03))
      label(ctx, w + w, cx, y + s * 0.11, { size: s * 0.11, fill: '#fff1c9', stroke: '#7a3420', sw: s * 0.01 })
    })
  } else if (id === 'fx-list-icons') {
    words.forEach((w, i) => {
      const x = cx + (i - 1) * s * 0.32
      ctx.fillStyle = '#6b7280'
      ctx.beginPath()
      ctx.arc(x, height * 0.18, s * 0.11, 0, Math.PI * 2)
      ctx.fill()
      label(ctx, w, x, height * 0.18 + s * 0.2, { size: s * (i === 1 ? 0.12 : 0.08), fill: i === 1 ? '#ff8a80' : '#ffffff' })
    })
    person(cx, height * 0.8, s * 0.6)
  } else if (id === 'fx-list-bands') {
    colors.forEach((c, i) => {
      ctx.fillStyle = i === 2 ? '#555' : c
      ctx.fillRect(0, (height / 3) * i, width, height / 3)
    })
    cursorArrow(ctx, cx + s * 0.25, height * 0.5, s * 0.14)
  } else if (id === 'fx-list-cards3d') {
    person(cx + s * 0.3, height * 0.7, s * 0.7)
    words.forEach((w, i) => {
      ctx.fillStyle = '#e5e7eb'
      ctx.fill(rrPath(cx - s * 0.5 + (i % 2) * s * 0.1, height * (0.1 + i * 0.28), s * 0.6, s * 0.22, s * 0.01))
      label(ctx, w + w, cx - s * 0.2 + (i % 2) * s * 0.1, height * (0.1 + i * 0.28) + s * 0.11, { size: s * 0.11, fill: '#ffffff', stroke: '#111', sw: s * 0.01 })
    })
  }
  ctx.restore()
  return true
}
