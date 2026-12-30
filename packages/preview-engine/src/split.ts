import { ProjectIndex } from './projectIndex'
import { withPaintObjects } from './paintObjects'
import { solveHostCrop } from './hostFraming'
import { boolParam, numParam, strParam, type MotionValues } from './motionParams'
import { resolvePhaseWindow, resolveSplitSchedule } from './splitTimeline'
import { THEME, setType } from './talkPaint'
import { paintPanelBeat } from './splitPanelBeat'
import { paintGrow } from './splitGrow'
import { paintWindowPlan } from './splitWindows'
import { paintTalkCard } from './splitTalkCard'
import { paintMotionTalk } from './splitMotionTalk'
import { paintDetailShow } from './splitDetailShow'
import { paintPcWindow } from './splitPcWindow'
import { bodyFitBox, type SubjectBody } from './subjectFit'

export type SplitBox = { x: number; y: number; w: number; h: number }
export type SplitClip =
  | 'rect'
  | 'diag-a'
  | 'diag-b'
  | 'circle'
  | 'poly'
  | 'slash-a'
  | 'slash-b'
  | 'capsule'
  | 'diamond'
  | 'hex'
  | 'arch'
export type SplitFade = 'top' | 'bottom' | 'left' | 'right' | 'radial'

/**
 * 格子遮罩：格子画面画好以后按这个形状裁一遍（destination-in），画得不透明的地方留下（文字镂空 / 任意形状）。
 * 坐标是整个画面的像素（和格子的 x / y 同一套）；入场时格子的位移 / 旋转 / 缩放遮罩跟着一起动。
 * values 是效果参数（遮罩里要读文案时用），time 是效果内的秒数。
 */
export type SplitMask = (ctx: CanvasRenderingContext2D, width: number, height: number, values: MotionValues, time: number) => void

export type SplitCell = SplitBox & {
  clip?: SplitClip
  rotate?: number
  poly?: Array<[number, number]>
  mat?: 'polaroid' | 'card'
  /** 拍立得白边：上 / 左右边宽 = 短边 × matPad（默认 0.06），下边 = 上边 × matFoot（默认 1.6） */
  matPad?: number
  matFoot?: number
  role?: 'face'
  /** 圆 / 胶囊人物格外面那圈米白描边（paintFaceRing）：false = 不画（排版模板自己画边框时关掉），默认画 */
  ring?: boolean
  fade?: SplitFade
  anim?: string
  from?: SplitBox
  away?: SplitBox
  solid?: boolean
  delay?: number
  tag?: 'in' | 'above' | 'below' | 'left' | 'right'
  caption?: SplitBox
  /**
   * 多边形格吃「圆角」（cellPath 按 radius 倒圆每个角）。只有内置版式自己切出来的多边形打这个标：
   * 这些版式的圆角默认是 0，没动过滑块的工程画面不变；参考版式 / 自定义版式的多边形照旧不倒圆。
   */
  roundPoly?: boolean
  /**
   * 接缝淡化（半屏分屏的「边缘淡化」，见 featherHalfSeam）：格子朝 side 那一边的最后 px 像素渐隐成透明，
   * 和 fade 不同的是带宽可调、只淡一条边。
   */
  feather?: { side: 'top' | 'bottom' | 'left' | 'right'; px: number }
  /** 形状遮罩（自定义分屏用，见 SplitMask） */
  mask?: SplitMask
  /**
   * 这一格的圆角单独由参数 roundKey 控制（不吃通用「圆角」）：值是**画面短边的百分比**（绝对大小，
   * 大图小格一样圆），没设过就用 roundDef。排版模板「大图圆角 / 小格圆角」分开调用它（见 splitCellRadius）。
   */
  roundKey?: string
  roundDef?: number
}

/**
 * 一格实际用的圆角（cellPath 的口径：格子短边的比例）。格子带 roundKey 时按参数的绝对圆角（画面短边 %）换算，
 * 否则就是通用「圆角」fallback。装饰层挖洞 / 描边（layoutPb/kit.ts 的 cellSub、photoEdge）用同一套算法。
 */
export function splitCellRadius(cell: SplitCell, values: MotionValues | undefined, width: number, height: number, fallback: number): number {
  if (!cell.roundKey) return fallback
  const pct = Math.max(0, numParam(values, cell.roundKey, cell.roundDef ?? 0))
  return (pct / 100) * Math.min(width, height) / Math.max(1, Math.min(cell.w, cell.h))
}

export type SplitPaintSource = {
  opacity: number
  srcW?: number
  srcH?: number
  /** 1 = 最下层视频轨 V1，数字越大越靠上 */
  lane?: number
  kind?: 'media' | 'motion'
  localSec?: number
  startSec?: number
  label?: string
  /** 这一层带音频吗（用来自动认出主画面 / a-roll） */
  hasAudio?: boolean
  /**
   * 人脸在**源画面**里的位置（0..1，来自片段的 Clip.face）。
   * 人物格（role: 'face'）按它取景：脸放在格子里合适的位置、按格子大小推近，
   * 不再机械地取源画面正中 —— 竖屏口播塞进圆头像 / 半屏格时，正中是胸口。
   */
  face?: { x: number; y: number; w: number; h: number; body?: SubjectBody }
  /** 这一层是哪条片段（小窗类卡点按它在方案里认段；缩略图里的演示素材没有） */
  clipId?: string
  paint: (ctx: CanvasRenderingContext2D, box: SplitBox) => void
}

export function isSplitEffect(id: string): boolean {
  return id.startsWith('fx-split-')
}

// ---------------------------------------------------------------------------
// 自定义分屏（对话里定义、见 effectDoc.ts）
// ---------------------------------------------------------------------------

/** 自定义分屏的一格：坐标全部是**画面比例 0..1**（poly 的点也是），注册时换算成像素。 */
export type CustomSplitCell = {
  x: number
  y: number
  w: number
  h: number
  clip?: SplitClip
  rotate?: number
  poly?: Array<[number, number]>
  mat?: 'polaroid' | 'card'
  /** 拍立得白边宽（见 SplitCell.matPad / matFoot） */
  matPad?: number
  matFoot?: number
  role?: 'face'
  /** 人物格的米白描边（见 SplitCell.ring） */
  ring?: boolean
  fade?: SplitFade
  anim?: string
  delay?: number
  solid?: boolean
  from?: SplitBox
  away?: SplitBox
  caption?: SplitBox
  tag?: 'in' | 'above' | 'below' | 'left' | 'right'
  /** 形状遮罩：格子只在遮罩画到的地方露出来（文字镂空等，见 SplitMask） */
  mask?: SplitMask
  /** 这一格的圆角单独由参数控制（见 SplitCell.roundKey） */
  roundKey?: string
  roundDef?: number
  /** 多边形格也倒圆角（见 SplitCell.roundPoly；配 roundKey 用分组圆角，不配就吃通用「圆角」） */
  roundPoly?: boolean
}

export type CustomSplitSpec = {
  cells: CustomSplitCell[]
  /**
   * 按画幅给格子（可选）。有它就不用 `cells`：同一个版式在 9:16 / 16:9 / 1:1 下可以换排法
   * （横屏转置、圆保持正圆…）。**格数必须和 `cells` 一样**，素材路数是按 `cells` 数的。
   * values = 效果参数（排版 / 分屏的「图片格」位移、缩放从这里读；缩略图、参数探测时没有）。
   */
  cellsFor?: (width: number, height: number, values?: MotionValues) => CustomSplitCell[]
  /** 垫在所有格子下面的底层（纸张、地图、底色…）。参数同 paintOverlay。 */
  paintUnderlay?: CustomSplitSpec['paintOverlay']
  /**
   * 叠在格子之上的装饰层（标题条、边框、角标、编号…）。
   * 绘制函数由 effectDoc 注入（它认识 MotionDoc 的图层），split 这边不关心内容。
   */
  paintOverlay?: (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    progress: number,
    time: number,
    duration: number,
    params: MotionValues
  ) => void
}

/** layout 名（`fx-split-` 后面那段）→ 自定义格子 */
export const projectSplitLayouts = new ProjectIndex<CustomSplitSpec>()
const customSplitLayouts = new Map<string, CustomSplitSpec>()

export function registerCustomSplitLayout(layout: string, spec: CustomSplitSpec): void {
  customSplitLayouts.set(layout, spec)
  // 格数缓存按 layout 名记，重注册（改了格子数）要作废
  sourceCountCache.delete(layout)
}

export function unregisterCustomSplitLayout(layout: string): void {
  customSplitLayouts.delete(layout)
  sourceCountCache.delete(layout)
}

export function customSplitLayout(layout: string): CustomSplitSpec | undefined {
  return projectSplitLayouts.get(layout) ?? customSplitLayouts.get(layout)
}

/** 自定义分屏里有没有人脸格（有的话按口播头像版的规则配对：人脸格固定给主画面那一路）。 */
function customSplitHasFace(layout: string): boolean {
  return Boolean(customSplitLayout(layout)?.cells.some((cell) => cell.role === 'face'))
}

/**
 * 比例格子 → 像素格子。
 *
 * 间距的口径和内置 `grid()` 一致：外边距 = gap，格与格之间 = gap。做法是每条边内缩 gap/2，
 * 贴着画面边缘的那条边再多缩 gap/2。人脸格（通常铺满全屏垫底）不缩。
 */
function customSplitCells(spec: CustomSplitSpec, width: number, height: number, gap: number, values?: MotionValues): SplitCell[] {
  const g = Math.max(0, gap)
  const edge = 0.004
  const box = (b: SplitBox): SplitBox => ({ x: b.x * width, y: b.y * height, w: b.w * width, h: b.h * height })
  const list = spec.cellsFor ? spec.cellsFor(width, height, values) : spec.cells
  return list.map((cell) => {
    const inset = cell.role === 'face' || cell.clip === 'poly' ? 0 : g / 2
    const left = inset + (cell.x <= edge ? inset : 0)
    const top = inset + (cell.y <= edge ? inset : 0)
    const right = inset + (cell.x + cell.w >= 1 - edge ? inset : 0)
    const bottom = inset + (cell.y + cell.h >= 1 - edge ? inset : 0)
    const px = cell.x * width + left
    const py = cell.y * height + top
    const out: SplitCell = {
      x: px,
      y: py,
      w: Math.max(1, cell.w * width - left - right),
      h: Math.max(1, cell.h * height - top - bottom)
    }
    if (cell.clip) out.clip = cell.clip
    if (cell.rotate) out.rotate = cell.rotate
    if (cell.poly?.length) out.poly = cell.poly.map(([x, y]) => [x * width, y * height])
    if (cell.mat) out.mat = cell.mat
    if (cell.matPad !== undefined) out.matPad = cell.matPad
    if (cell.matFoot !== undefined) out.matFoot = cell.matFoot
    if (cell.role) out.role = cell.role
    if (cell.ring === false) out.ring = false
    if (cell.fade) out.fade = cell.fade
    if (cell.anim) out.anim = cell.anim
    if (cell.delay !== undefined) out.delay = cell.delay
    if (cell.solid) out.solid = true
    if (cell.from) out.from = box(cell.from)
    if (cell.away) out.away = box(cell.away)
    if (cell.caption) out.caption = box(cell.caption)
    if (cell.tag) out.tag = cell.tag
    if (cell.mask) out.mask = cell.mask
    if (cell.roundKey) {
      out.roundKey = cell.roundKey
      if (cell.roundDef !== undefined) out.roundDef = cell.roundDef
    }
    if (cell.roundPoly && out.poly) out.roundPoly = true
    return out
  })
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function easeOut(t: number): number {
  const p = clamp(t, 0, 1)
  return 1 - (1 - p) ** 3
}

function easeOutBack(t: number): number {
  const p = clamp(t, 0, 1)
  const c = 1.70158
  return 1 + (p - 1) ** 2 * ((c + 1) * (p - 1) + c)
}

type SplitAnimPose = {
  alpha: number
  scale: number
  sx: number
  sy: number
  dx: number
  dy: number
  rot: number
  zoom: number
  panX: number
  panY: number
  /**
   * 擦开类入场：画面本身不缩放，按进度从一侧露出来（p = 0 全遮住，1 全露出）。
   * 和「横向展开」（整格从中间压扁拉开）区分开 —— 原来两个选项是同一行代码。
   */
  reveal?: { kind: 'left' | 'right'; p: number }
}

function splitAnimPose(
  anim: string,
  appear: number,
  outT: number,
  baseAlpha: number,
  time: number,
  speed: number,
  holdSec: number,
  index: number,
  width: number,
  height: number,
  /**
   * 入场的线性进度（0..1，没缓动过）。回弹类曲线（easeOutBack）要套在它上面：
   * 原来套在已经 easeOut 过的 appear 上，等于缓动了两次 —— 冲过头的那一下挤在入场前 1/4，
   * 后面四分之三都在慢慢落位，「弹出」「砸入」看着是软的。
   */
  linear = appear,
  /** 这一格停稳时的位置（滑入类按它算从画面外哪里进来） */
  rest: SplitBox = { x: 0, y: 0, w: width, h: height }
): SplitAnimPose {
  const t = clamp(appear, 0, 1)
  const leave = 1 - clamp(outT, 0, 1)
  const u = 1 - t + leave
  const loop = time * speed * Math.PI * 2
  const pose: SplitAnimPose = {
    alpha: baseAlpha * t * (1 - leave),
    scale: 1,
    sx: 1,
    sy: 1,
    dx: 0,
    dy: 0,
    rot: 0,
    zoom: 1,
    panX: 0,
    panY: 0
  }
  const side = index % 2 ? 1 : -1
  const jitter = ((index * 37) % 21) - 10
  const back = easeOutBack(clamp(linear, 0, 1))
  const hold = time / Math.max(0.2, holdSec)
  /**
   * 滑入的距离：从画面外整格滑进来（原来只挪画面高的 24% / 宽的 28%，格子一开始就有四分之三在画面里，
   * 又同时从透明淡入，看起来是「淡入 + 一点点漂移」，不像滑入）。滑入全程不透明，靠位移本身完成进出场。
   */
  const fromBelow = height - rest.y
  const fromAbove = -(rest.y + rest.h)
  const fromLeft = -(rest.x + rest.w)
  const fromRight = width - rest.x

  if (anim === 'none') {
    // 无动画 = 直接出现、直接消失（原来进场是直接出现，出场却会淡到黑）
    pose.alpha = baseAlpha
    return pose
  }

  switch (anim) {
    case 'fade':
      break
    case 'fadeup':
      pose.dy = u * height * 0.1
      break
    case 'fadedown':
      pose.dy = u * -height * 0.1
      break
    case 'reveal':
      pose.scale = 1 - u * 0.12
      pose.dy = u * 28
      break
    case 'slide':
      pose.dx = u * (side > 0 ? fromRight : fromLeft)
      pose.alpha = baseAlpha
      break
    case 'slideleft':
      pose.dx = u * fromLeft
      pose.alpha = baseAlpha
      break
    case 'slideright':
      pose.dx = u * fromRight
      pose.alpha = baseAlpha
      break
    case 'slideup':
      pose.dy = u * fromBelow
      pose.alpha = baseAlpha
      break
    case 'slidedown':
      pose.dy = u * fromAbove
      pose.alpha = baseAlpha
      break
    case 'slidediag':
      pose.dx = u * (side > 0 ? fromRight : fromLeft)
      pose.dy = u * fromBelow
      pose.alpha = baseAlpha
      break
    case 'pop':
      // 弹出要冲过头再落回（原来是线性放大，和「放大进入」没区别）；透明度很快到满，不拖着淡入
      pose.scale = 0.35 + back * 0.65 - leave * 0.35
      pose.alpha = baseAlpha * clamp(linear * 3, 0, 1) * (1 - leave)
      break
    case 'snap':
      pose.scale = 0.2 + back * 0.8 - leave * 0.25
      break
    case 'bounce':
      pose.scale = 0.55 + back * 0.45 - leave * 0.2
      pose.dy = (1 - back + leave) * 36
      break
    case 'bounceleft':
      pose.dx = (1 - back + leave) * -width * 0.22
      pose.scale = 0.7 + back * 0.3
      break
    case 'bounceright':
      pose.dx = (1 - back + leave) * width * 0.22
      pose.scale = 0.7 + back * 0.3
      break
    case 'elastic':
      pose.scale = 1 + Math.sin(t * Math.PI) * 0.22 * (1 - t) - leave * 0.08
      pose.sx = Math.max(0.08, 0.7 + t * 0.3 - leave * 0.25)
      break
    case 'rubber':
      pose.sx = 1 + Math.sin(t * Math.PI * 2) * 0.28 * (1 - t) - leave * 0.12
      pose.sy = 1 - Math.sin(t * Math.PI * 2) * 0.16 * (1 - t)
      break
    case 'zoom':
      pose.scale = 0.18 + t * 0.82 - leave * 0.2
      break
    case 'zoomout':
      pose.scale = 1.42 - t * 0.42 + leave * 0.2
      break
    case 'zoomrot':
      pose.scale = 0.22 + t * 0.78 - leave * 0.18
      pose.rot = u * 48 * side
      break
    case 'pushin':
      pose.scale = 0.72 + t * 0.28 + leave * 0.08
      pose.zoom = 1.08
      break
    case 'pullout':
      pose.scale = 1.28 - t * 0.28 - leave * 0.1
      pose.zoom = 1.12
      break
    case 'flip':
      pose.sx = Math.max(0.02, t * (1 - leave))
      pose.rot = u * 10 * side
      break
    case 'flipx':
      // 左右翻页：以一条竖边为轴翻开（那条边不动），不是从中间压扁 —— 原来和「翻转」共用一段代码
      pose.sx = Math.max(0.02, t * (1 - leave))
      pose.dx = -(1 - pose.sx) * rest.w * 0.5 * side
      break
    case 'flipy':
      // 上下翻页：以上边为轴往下翻开（上边不动）—— 原来和「折叠展开」「纵向展开」是同一行代码
      pose.sy = Math.max(0.02, t * (1 - leave))
      pose.dy = -(1 - pose.sy) * rest.h * 0.5
      break
    case 'fold':
      // 折叠展开：纵向展开时冲过头再收回，横向跟着轻轻收一下（纸张展开的弹性）
      pose.sy = Math.max(0.02, back * (1 - leave))
      pose.sx = 1 - Math.sin(t * Math.PI) * 0.08
      break
    case 'unfold':
      pose.sx = Math.max(0.02, 0.15 + t * 0.85 - leave * 0.3)
      pose.sy = Math.max(0.02, 0.55 + t * 0.45)
      break
    case 'pageflip':
      pose.sx = Math.max(0.02, t * (1 - leave))
      pose.rot = u * 8 * side
      pose.dx = u * width * 0.06 * side
      break
    case 'door':
      pose.sx = Math.max(0.03, t * (1 - leave))
      pose.dx = u * width * 0.08 * side
      pose.rot = u * 6 * side
      break
    case 'cube':
      pose.sx = Math.max(0.04, 0.2 + t * 0.8 - leave * 0.25)
      pose.rot = u * 18 * side
      pose.dx = u * width * 0.1 * side
      break
    case 'blinds':
      pose.sy = Math.max(0.03, t * (1 - leave))
      pose.dy = u * 16
      break
    case 'wipe':
      // 横向擦开：画面不变形，从一侧擦出来（单双格方向相反）；出场原路擦回去
      pose.alpha = baseAlpha
      pose.reveal = { kind: side > 0 ? 'right' : 'left', p: t * (1 - leave) }
      break
    case 'expandw':
      pose.sx = Math.max(0.03, t * (1 - leave))
      break
    case 'wipediag':
      pose.sx = Math.max(0.04, t * (1 - leave))
      pose.sy = Math.max(0.04, 0.45 + t * 0.55)
      pose.rot = u * 8 * side
      break
    case 'expandh':
      pose.sy = Math.max(0.03, t * (1 - leave))
      break
    case 'curtain':
      pose.sy = Math.max(0.03, t * (1 - leave))
      pose.dy = u * -height * 0.12
      break
    case 'iris':
      pose.scale = 0.08 + t * 0.92 - leave * 0.2
      break
    case 'shutter':
      pose.sy = Math.max(0.03, t * (1 - leave))
      pose.sx = 0.86 + t * 0.14
      break
    case 'rotate':
      pose.rot = u * 90 * side
      pose.scale = 0.55 + t * 0.45 - leave * 0.12
      break
    case 'swing':
      pose.rot = u * 22 * side
      pose.dy = u * -18
      break
    case 'pendulum':
      pose.rot = Math.sin(u * Math.PI) * 26 * side + (t >= 0.99 && leave < 0.01 ? Math.sin(loop * 0.45 + index) * 3 : 0)
      pose.dy = u * -12
      break
    case 'roll':
      pose.rot = u * 160 * side
      pose.dx = u * width * 0.2 * side
      pose.scale = 0.75 + t * 0.25
      break
    case 'tumble':
      pose.rot = u * 120 * side
      pose.dy = u * -height * 0.2
      pose.dx = u * width * 0.08 * side
      break
    case 'hinge':
      pose.rot = u * 68 * side
      pose.dx = u * width * 0.12 * side
      pose.alpha = baseAlpha * t * (1 - leave)
      break
    case 'tiltin':
      pose.rot = u * 16 * side
      pose.dy = u * height * 0.14
      pose.scale = 0.9 + t * 0.1
      break
    case 'skew':
      pose.rot = u * 14 * side
      pose.sx = 0.72 + t * 0.28
      pose.dx = u * width * 0.1 * side
      break
    case 'drop':
      pose.dy = (1 - back + leave) * -height * 0.28
      pose.scale = 0.9 + t * 0.1
      break
    case 'rise':
      pose.dy = u * height * 0.22
      pose.scale = 0.92 + t * 0.08
      break
    case 'slam':
      pose.dy = (1 - back + leave) * -height * 0.34
      pose.scale = 1.12 - back * 0.12 + leave * 0.08
      break
    case 'leap':
      pose.dy = (1 - Math.sin(t * Math.PI * 0.5) + leave) * height * 0.2
      pose.dx = u * width * 0.08 * side
      pose.scale = 0.86 + t * 0.14
      break
    case 'hop':
      pose.dy = Math.sin((1 - t) * Math.PI) * -height * 0.16 + leave * height * 0.1
      pose.scale = 0.88 + t * 0.12
      break
    case 'sink':
      pose.dy = u * -height * 0.18
      pose.scale = 1.08 - t * 0.08
      break
    case 'rain':
      pose.dy = u * -height * 0.3
      pose.dx = u * jitter * 3
      pose.rot = u * 8 * side
      break
    case 'shuffle':
      pose.dx = u * width * 0.14 * side
      pose.dy = u * jitter * 4
      pose.rot = u * 16 * side
      break
    case 'assemble':
      pose.dx = u * width * 0.2 * side
      pose.dy = u * height * 0.12 * (index % 3 === 0 ? -1 : 1)
      pose.scale = 0.55 + t * 0.45
      pose.rot = u * 12 * side
      break
    case 'scatter': {
      // 聚拢：每格从画面外沿着「画面中心 → 格子」的方向收拢进来（原来和「聚合」是同一段代码）
      const vx = rest.x + rest.w / 2 - width / 2
      const vy = rest.y + rest.h / 2 - height / 2
      const len = Math.hypot(vx, vy)
      const nx = len > 1 ? vx / len : side
      const ny = len > 1 ? vy / len : 0
      pose.dx = u * nx * width * 0.32
      pose.dy = u * ny * height * 0.32
      pose.scale = 1.2 - t * 0.2
      break
    }
    case 'magnet':
      pose.dx = u * width * 0.16 * side
      pose.scale = 0.7 + back * 0.3
      break
    case 'spiral': {
      const a = u * Math.PI
      pose.dx = Math.cos(a + index) * u * width * 0.16
      pose.dy = Math.sin(a + index) * u * height * 0.14
      pose.rot = u * 180 * side
      pose.scale = 0.25 + t * 0.75 - leave * 0.15
      break
    }
    case 'orbit': {
      const a = u * Math.PI * 1.2 + index
      pose.dx = Math.cos(a) * u * width * 0.2
      pose.dy = Math.sin(a) * u * height * 0.16
      pose.rot = u * 40 * side
      pose.scale = 0.55 + t * 0.45
      break
    }
    case 'carousel':
      // 落位时位移必须归零：原来是 sin(uπ + index)，第二格起停稳后还偏着 15% 画宽
      pose.dx = Math.sin(u * Math.PI) * width * 0.18 * side
      pose.scale = 0.55 + Math.cos(u * Math.PI) * 0.2 + t * 0.25
      pose.rot = u * 10 * side
      break
    case 'fan':
      pose.rot = u * (18 + index * 6) * side
      pose.dx = u * width * 0.08 * side
      pose.scale = 0.7 + t * 0.3
      break
    case 'lightspeed':
      pose.dx = u * width * 0.42 * side
      pose.sx = 1 + u * 1.4
      pose.alpha = baseAlpha * t * (1 - leave)
      break
    case 'glitch':
      pose.dx = u * (8 + Math.sin(time * 40 + index) * 18)
      pose.dy = Math.cos(time * 33 + index) * u * 10
      pose.sx = 1 + u * 0.08 * side
      break
    case 'shake':
      pose.dx = u * Math.sin(time * 48 + index) * 16
      pose.dy = u * Math.cos(time * 41 + index) * 12
      pose.rot = u * Math.sin(time * 20) * 4
      break
    case 'rumble': {
      // 震动落位：先从上方落下，落地后震几下慢慢停住（原来和「震入」是同一段代码）
      const p = clamp(linear, 0, 1)
      const quake = p > 0.6 ? 1 - (p - 0.6) / 0.4 : 0
      pose.dy = (1 - easeOut(p / 0.6)) * -height * 0.16 + quake * Math.sin(time * 70 + index) * 8 + leave * height * 0.08
      pose.dx = quake * Math.cos(time * 57 + index) * 3
      break
    }
    case 'peel':
      pose.sy = Math.max(0.04, 0.2 + t * 0.8 - leave * 0.25)
      pose.rot = u * -12
      pose.dy = u * -14
      break
    case 'punch':
      pose.scale = 0.4 + back * 0.6 - leave * 0.15
      pose.sx = 1 + (1 - back) * 0.2
      break
    case 'swell':
      pose.scale = 0.65 + t * 0.35 + Math.sin(t * Math.PI) * 0.12 - leave * 0.1
      break
    case 'grow':
      pose.scale = 0.12 + t * 0.88 - leave * 0.18
      pose.sy = 0.4 + t * 0.6
      break
    case 'shrink':
      pose.scale = 1.35 - t * 0.35 + leave * 0.12
      break
    case 'squeeze':
      pose.sx = Math.max(0.04, t * (1 - leave))
      pose.sy = 1.25 - t * 0.25
      break
    case 'stretch':
      pose.sy = Math.max(0.04, t * (1 - leave))
      pose.sx = 1.2 - t * 0.2
      break
    case 'newspaper':
      pose.scale = 0.2 + back * 0.8 - leave * 0.2
      pose.rot = u * 18 * side
      break
    case 'breathe':
      pose.scale = 1 + Math.sin(loop + index) * 0.03
      break
    case 'pulse':
      pose.scale = 1 + Math.abs(Math.sin(loop * 1.4 + index)) * 0.05
      break
    case 'heartbeat':
      pose.scale = 1 + Math.max(0, Math.sin(loop * 2.2 + index)) ** 6 * 0.08
      break
    case 'kenburns':
      pose.zoom = 1.14
      pose.panX = Math.sin(hold * Math.PI * 2 + index * 1.3) * 0.07
      pose.panY = Math.cos(hold * Math.PI * 2 + index * 0.7) * 0.05
      break
    case 'drift':
      pose.dx = Math.sin(loop * 0.35 + index) * 10
      pose.dy = Math.cos(loop * 0.28 + index * 1.2) * 8
      break
    case 'sway':
      pose.rot = Math.sin(loop * 0.6 + index) * 4
      break
    case 'wobble':
      pose.rot = Math.sin(loop * 1.1 + index) * 6
      pose.sx = 1 + Math.sin(loop * 0.9 + index) * 0.04
      break
    case 'jello':
      pose.sx = 1 + Math.sin(loop * 1.6 + index) * 0.07
      pose.sy = 1 - Math.sin(loop * 1.6 + index) * 0.05
      break
    case 'flicker':
      pose.alpha = baseAlpha * t * (1 - leave) * (0.62 + 0.38 * Math.sin(loop * 3 + index))
      break
    case 'flash':
      pose.alpha = baseAlpha * t * (1 - leave) * (0.72 + 0.28 * Math.abs(Math.sin(loop * 2 + index)))
      pose.scale = 1 + Math.abs(Math.sin(loop * 2 + index)) * 0.03
      break
    case 'strobe':
      pose.alpha = baseAlpha * t * (1 - leave) * (Math.sin(loop * 6 + index) > 0 ? 1 : 0.15)
      break
    case 'panleft':
      // 放大 1.12 倍只留得出 ±0.06 的余量，平移超过它格子边上就露底；长片段一直推下去会越推越出界
      pose.zoom = 1.12
      pose.panX = clamp(-0.05 + hold * 0.04, -0.05, 0.05)
      break
    case 'panright':
      pose.zoom = 1.12
      pose.panX = clamp(0.05 - hold * 0.04, -0.05, 0.05)
      break
    case 'in-up':
    case 'in-down':
    case 'in-left':
    case 'in-right':
    case 'in-up-left':
    case 'in-up-right':
    case 'in-down-left':
    case 'in-down-right':
      pose.scale = 0.94 + t * 0.06
      break
    case 'in-soft-up':
    case 'in-soft-down':
    case 'in-soft-left':
    case 'in-soft-right':
      pose.scale = 0.97 + t * 0.03
      break
    case 'in-bounce-up':
    case 'in-bounce-down':
      pose.scale = 0.72 + back * 0.28
      break
    case 'in-pop':
      pose.scale = 0.35 + back * 0.65 - leave * 0.2
      pose.alpha = baseAlpha * clamp(linear * 3, 0, 1) * (1 - leave)
      break
    case 'in-scale':
      // 缩放进入：从大一圈收进位（「放大进入」是从小长大，原来两个选项同一行代码）
      pose.scale = 1.3 - t * 0.3 + leave * 0.12
      break
    case 'in-zoom':
      pose.scale = 0.2 + t * 0.8 - leave * 0.12
      break
    case 'in-fade':
      break
    case 'in-flip':
      pose.sx = Math.max(0.02, t * (1 - leave))
      break
    case 'in-spin':
      pose.rot = u * 80 * side
      pose.scale = 0.55 + t * 0.45
      break
    case 'in-throw':
      pose.rot = u * 28 * side
      pose.scale = 0.82 + back * 0.18
      break
    case 'in-deal':
      pose.rot = u * -22 + side * 4
      pose.scale = 0.88 + t * 0.12
      break
    case 'in-polaroid':
      pose.rot = (1 - back) * 14 * side + leave * 6
      pose.scale = 0.9 + back * 0.1
      break
    case 'in-stamp':
      pose.scale = 1.55 - back * 0.55
      pose.rot = u * 8 * side
      break
    case 'in-helix':
      pose.rot = u * 220 * side
      pose.scale = 0.7 + t * 0.3
      pose.sx = 1 + Math.sin(t * Math.PI) * 0.08
      break
    case 'in-tumble':
      pose.rot = u * 360 * side
      pose.scale = 0.75 + t * 0.25
      break
    case 'in-boomerang':
      pose.rot = u * 160 * side
      pose.scale = 0.78 + back * 0.22
      break
    case 'in-overshoot':
      pose.scale = 1 + Math.sin(t * Math.PI) * 0.12 * (1 - t)
      pose.dy = Math.sin(t * Math.PI) * -22 * (1 - t)
      break
    case 'in-skid':
      pose.sx = 1.18 - back * 0.18
      pose.sy = 0.88 + back * 0.12
      pose.rot = u * -6 * side
      break
    case 'in-coin':
      pose.sx = Math.max(0.04, Math.abs(Math.cos(u * Math.PI * 1.5)))
      pose.rot = u * 18 * side
      pose.scale = 0.85 + t * 0.15
      break
    case 'in-swing':
      pose.rot = (1 - back) * 42 * side
      pose.scale = 0.92 + t * 0.08
      break
    case 'in-orbit':
      pose.rot = u * 90 * side
      pose.scale = 0.7 + t * 0.3
      pose.dx = Math.sin((1 - t) * Math.PI) * 18 * side
      // 落位时要归零（原来 cos(0)*14，停稳后一直往下偏 14 像素）
      pose.dy = (1 - Math.cos((1 - t) * Math.PI)) * 7
      break
    case 'in-impact':
      pose.scale = 1.42 - back * 0.42
      pose.zoom = 1.08
      break
    case 'in-glitch':
      pose.dx = (1 - t) * (((index * 13 + 7) % 11) - 5) * 3
      pose.dy = (1 - t) * (((index * 9 + 3) % 9) - 4) * 3
      pose.sx = 1 + (1 - t) * 0.12 * side
      pose.alpha = baseAlpha * t * (1 - leave) * (t > 0.18 && t < 0.28 ? 0.35 : 1)
      break
    case 'in-peek':
      pose.sy = Math.max(0.04, t * (1 - leave))
      pose.scale = 0.96 + t * 0.04
      break
    case 'in-fold':
      pose.sx = Math.max(0.03, back * (1 - leave))
      pose.rot = u * 8 * side
      break
    default:
      pose.scale = 1 - u * 0.12
      pose.dy = u * 28
      break
  }
  return pose
}

function grid(cols: number, rows: number, width: number, height: number, gap: number): SplitCell[] {
  const cw = (width - gap * (cols + 1)) / cols
  const ch = (height - gap * (rows + 1)) / rows
  const cells: SplitCell[] = []
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      cells.push({
        x: gap + col * (cw + gap),
        y: gap + row * (ch + gap),
        w: cw,
        h: ch
      })
    }
  }
  return cells
}

function pack(
  rects: Array<{
    x: number
    y: number
    w: number
    h: number
    rotate?: number
    clip?: SplitCell['clip']
    mat?: SplitCell['mat']
    role?: SplitCell['role']
    fade?: SplitFade
    anim?: string
    from?: SplitBox
    solid?: boolean
  }>,
  width: number,
  height: number
): SplitCell[] {
  return rects.map((item) => ({
    x: item.x * width,
    y: item.y * height,
    w: item.w * width,
    h: item.h * height,
    rotate: item.rotate,
    clip: item.clip,
    mat: item.mat,
    role: item.role,
    fade: item.fade,
    anim: item.anim,
    from: item.from,
    solid: item.solid
  }))
}

function isHeadLayout(layout: string): boolean {
  return layout.startsWith('head-')
}

function isShowcaseLayout(layout: string): boolean {
  return layout.startsWith('head-show-')
}

function isTitledHead(layout: string): boolean {
  return (
    layout.startsWith('head-multi-') ||
    layout.startsWith('head-named-') ||
    layout.startsWith('head-march-') ||
    layout.startsWith('head-turn-')
  )
}

function scaleBox(
  box: SplitBox,
  axis: 'x' | 'y',
  scale: number,
  origin: number
): SplitBox {
  if (axis === 'y') {
    return { ...box, y: origin + (box.y - origin) * scale, h: box.h * scale }
  }
  return { ...box, x: origin + (box.x - origin) * scale, w: box.w * scale }
}

function applyHeadRatio(cells: SplitCell[], width: number, height: number, ratio: number): SplitCell[] {
  const face = cells.find((cell) => cell.role === 'face')
  if (!face) return cells
  const faceRatio = clamp(ratio, 0.1, 0.9)
  const squareish = face.w / Math.max(1, face.h) < 1.35 && face.h / Math.max(1, face.w) < 1.35
  if (squareish) return cells

  const bottomBand = face.w > width * 0.55 && face.y > height * 0.22
  const topBand = face.w > width * 0.55 && face.y + face.h < height * 0.45
  const leftBand = face.h > height * 0.55 && face.x + face.w < width * 0.48
  const rightBand = face.h > height * 0.55 && face.x > width * 0.48

  const mapCell = (cell: SplitCell, axis: 'x' | 'y', scale: number, origin: number, faceBox: SplitBox): SplitCell => {
    if (cell.role === 'face') {
      return {
        ...cell,
        ...faceBox,
        from: cell.from ? { ...cell.from, ...(axis === 'y' ? { y: faceBox.y, h: faceBox.h } : { x: faceBox.x, w: faceBox.w }) } : cell.from,
        away: cell.away ? { ...cell.away, ...(axis === 'y' ? { y: faceBox.y, h: faceBox.h } : { x: faceBox.x, w: faceBox.w }) } : cell.away
      }
    }
    const dest = scaleBox(cell, axis, scale, origin)
    return {
      ...cell,
      ...dest,
      from: cell.from ? scaleBox(cell.from, axis, scale, origin) : cell.from,
      away: cell.away ? scaleBox(cell.away, axis, scale, origin) : cell.away,
      caption: cell.caption ? scaleBox(cell.caption, axis, scale, origin) : cell.caption
    }
  }

  if (bottomBand) {
    const oldY = face.y
    const newY = height * (1 - faceRatio)
    const scale = newY / Math.max(1, oldY)
    if (Math.abs(scale - 1) < 0.01) return cells
    return cells.map((cell) => mapCell(cell, 'y', scale, 0, { x: face.x, y: newY, w: face.w, h: height - newY }))
  }
  if (topBand) {
    const oldEnd = face.y + face.h
    const newH = height * faceRatio
    const scale = (height - newH) / Math.max(1, height - oldEnd)
    if (Math.abs(scale - 1) < 0.01) return cells
    return cells.map((cell) => {
      if (cell.role === 'face') {
        return { ...cell, y: 0, h: newH }
      }
      const shifted = { ...cell, y: newH + (cell.y - oldEnd) * scale, h: cell.h * scale }
      return {
        ...shifted,
        from: cell.from ? { ...cell.from, y: newH + (cell.from.y - oldEnd) * scale, h: cell.from.h * scale } : cell.from,
        away: cell.away ? { ...cell.away, y: newH + (cell.away.y - oldEnd) * scale, h: cell.away.h * scale } : cell.away,
        caption: cell.caption
          ? { ...cell.caption, y: newH + (cell.caption.y - oldEnd) * scale, h: cell.caption.h * scale }
          : cell.caption
      }
    })
  }
  if (leftBand) {
    const oldW = face.x + face.w
    const newW = width * faceRatio
    const scale = (width - newW) / Math.max(1, width - oldW)
    if (Math.abs(scale - 1) < 0.01) return cells
    return cells.map((cell) => {
      if (cell.role === 'face') return { ...cell, x: 0, w: newW, h: face.h }
      const dest = { ...cell, x: newW + (cell.x - oldW) * scale, w: cell.w * scale }
      const shift = (box: SplitBox): SplitBox => ({ ...box, x: newW + (box.x - oldW) * scale, w: box.w * scale })
      return {
        ...dest,
        from: cell.from ? shift(cell.from) : cell.from,
        away: cell.away ? shift(cell.away) : cell.away,
        caption: cell.caption ? shift(cell.caption) : cell.caption
      }
    })
  }
  if (rightBand) {
    const oldX = face.x
    const newX = width * (1 - faceRatio)
    const scale = newX / Math.max(1, oldX)
    if (Math.abs(scale - 1) < 0.01) return cells
    return cells.map((cell) => mapCell(cell, 'x', scale, 0, { x: newX, y: face.y, w: width - newX, h: face.h }))
  }
  return cells
}

function insetBox(box: SplitBox, gap: number): SplitBox {
  const pad = gap / 2
  return {
    x: box.x + pad,
    y: box.y + pad,
    w: Math.max(4, box.w - gap),
    h: Math.max(4, box.h - gap)
  }
}

/**
 * 半屏分屏的「边缘淡化」：素材格靠接缝的那条边渐隐到人物格上，不再是一刀切的硬边。
 *
 * feather = 淡化带宽度占画面（分割方向）的比例。淡化带以接缝为中心：素材格往人物那边多伸出半条带，
 * 人物格往素材那边多伸出半条带，两格在带里重叠 —— 人物先画、素材后画（见 paintSplitLayout 的 fills 排序），
 * 素材在带里从不透明渐隐到透明，透出来的是人物格自己的画面，不是黑底。接缝位置（素材占比）不变。
 * 素材格的出发位置跟着加宽后的尺寸算，入场第一帧照样整格在画外；带宽在画的时候按推开的进度缩放，
 * 两格推进来的每一帧重叠都正好是那条带（见 paintSplitLayout 里的 seamScale）。
 */
function featherHalfSeam(cells: SplitCell[], layout: string, width: number, height: number, feather: number): SplitCell[] {
  const vertical = layout === 'head-half-top' || layout === 'head-half-bottom'
  const band = Math.round((vertical ? height : width) * feather)
  if (band < 2) return cells
  const half = band / 2
  // 素材格的接缝在它哪一边（渐隐朝那边）；人物格朝反方向伸
  const side: NonNullable<SplitCell['feather']>['side'] =
    layout === 'head-half-top' ? 'bottom' : layout === 'head-half-bottom' ? 'top' : layout === 'head-half-left' ? 'right' : 'left'
  const grow = (box: SplitBox, toward: NonNullable<SplitCell['feather']>['side']): SplitBox =>
    toward === 'bottom'
      ? { ...box, h: box.h + half }
      : toward === 'top'
        ? { ...box, y: box.y - half, h: box.h + half }
        : toward === 'right'
          ? { ...box, w: box.w + half }
          : { ...box, x: box.x - half, w: box.w + half }
  const back = side === 'bottom' ? 'top' : side === 'top' ? 'bottom' : side === 'right' ? 'left' : 'right'
  return cells.map((cell): SplitCell => {
    const own = { x: cell.x, y: cell.y, w: cell.w, h: cell.h }
    if (cell.role === 'face') return { ...cell, ...grow(own, back) }
    const rest = grow(own, side)
    // 从画外推进来：出发位置 = 停稳位置整格挪到画外（原来的出发位置就是这么定的，只是尺寸跟着加宽）
    const from = !cell.from
      ? undefined
      : side === 'bottom'
        ? { ...rest, y: -rest.h }
        : side === 'top'
          ? { ...rest, y: height }
          : side === 'right'
            ? { ...rest, x: -rest.w }
            : { ...rest, x: width }
    return { ...cell, ...rest, from, feather: { side, px: band } }
  })
}

function applyHeadGap(cells: SplitCell[], gap: number, width: number, height: number): SplitCell[] {
  if (gap <= 0) return cells
  return cells.map((cell) => {
    if (cell.role === 'face') return cell
    if (cell.w > width * 0.92 && cell.h > height * 0.92) return cell
    return {
      ...cell,
      ...insetBox(cell, gap),
      caption: cell.caption ? insetBox(cell.caption, gap) : cell.caption
    }
  })
}

function headFaceDefaults(layout: string): { x: number; y: number; size: number } {
  switch (layout) {
    case 'head-br':
      return { x: 0.68, y: 0.58, size: 0.3 }
    case 'head-bl':
      return { x: 0.04, y: 0.58, size: 0.3 }
    case 'head-tr':
      return { x: 0.68, y: 0.06, size: 0.3 }
    case 'head-tl':
      return { x: 0.04, y: 0.06, size: 0.3 }
    case 'head-left':
      return { x: 0.04, y: 0.22, size: 0.42 }
    case 'head-right':
      return { x: 0.56, y: 0.22, size: 0.42 }
    case 'head-bottom':
      return { x: 0.36, y: 0.64, size: 0.32 }
    case 'head-top':
      return { x: 0.36, y: 0.04, size: 0.32 }
    case 'head-center':
      return { x: 0.32, y: 0.22, size: 0.36 }
    case 'head-duo':
      return { x: 0.04, y: 0.2, size: 0.4 }
    case 'head-strip':
      return { x: 0.03, y: 0.22, size: 0.38 }
    case 'head-mag':
      return { x: 0.04, y: 0.18, size: 0.4 }
    case 'head-cap':
      return { x: 0.7, y: 0.62, size: 0.28 }
    case 'head-rect-br':
    case 'head-peek-in':
      return { x: 0.66, y: 0.56, size: 0.3 }
    case 'head-rect-bl':
      return { x: 0.04, y: 0.56, size: 0.3 }
    case 'head-rect-tr':
      return { x: 0.66, y: 0.06, size: 0.3 }
    case 'head-capsule':
      return { x: 0.7, y: 0.2, size: 0.24 }
    case 'head-capsule-left':
      return { x: 0.04, y: 0.12, size: 0.28 }
    case 'head-diamond':
      return { x: 0.06, y: 0.22, size: 0.38 }
    case 'head-hex':
      return { x: 0.62, y: 0.52, size: 0.32 }
    case 'head-oval':
      return { x: 0.62, y: 0.58, size: 0.34 }
    case 'head-arch-win':
      return { x: 0.08, y: 0.16, size: 0.36 }
    case 'head-square':
      return { x: 0.66, y: 0.54, size: 0.3 }
    case 'head-soft-circle':
      return { x: 0.6, y: 0.5, size: 0.38 }
    default:
      return { x: 0.68, y: 0.58, size: 0.3 }
  }
}

function showcasePipDefaults(layout: string): { x: number; y: number; w: number; h: number } {
  switch (layout) {
    case 'head-show-card':
      return { x: 0.09, y: 0.22, w: 0.3, h: 0.44 }
    case 'head-show-photo':
      return { x: 0.09, y: 0.2, w: 0.28, h: 0.48 }
    case 'head-show-wide':
      return { x: 0.08, y: 0.26, w: 0.34, h: 0.24 }
    case 'head-show-round':
      return { x: 0.09, y: 0.24, w: 0.28, h: 0.38 }
    case 'head-show-polaroid':
      return { x: 0.09, y: 0.2, w: 0.28, h: 0.42 }
    case 'head-show-tilt':
      return { x: 0.1, y: 0.22, w: 0.3, h: 0.42 }
    case 'head-show-phone':
      return { x: 0.1, y: 0.2, w: 0.22, h: 0.5 }
    case 'head-show-square':
      return { x: 0.09, y: 0.24, w: 0.3, h: 0.36 }
    case 'head-show-capsule':
      return { x: 0.1, y: 0.2, w: 0.22, h: 0.5 }
    case 'head-show-soft':
      return { x: 0.09, y: 0.22, w: 0.3, h: 0.4 }
    case 'head-show-stack':
      return { x: 0.09, y: 0.18, w: 0.3, h: 0.24 }
    case 'head-show-offset':
      return { x: 0.08, y: 0.18, w: 0.28, h: 0.24 }
    case 'head-show-reel-top':
    case 'head-show-reel-top4':
      return { x: 0.09, y: 0.18, w: 0.3, h: 0.28 }
    case 'head-show-reel-mid':
      return { x: 0.09, y: 0.28, w: 0.3, h: 0.3 }
    case 'head-show-reel-wide':
      return { x: 0.08, y: 0.28, w: 0.34, h: 0.22 }
    case 'head-show-reel-duo':
      return { x: 0.09, y: 0.18, w: 0.3, h: 0.22 }
    case 'head-show-trio':
      return { x: 0.09, y: 0.18, w: 0.3, h: 0.16 }
    case 'head-show-trio-top':
      return { x: 0.09, y: 0.17, w: 0.28, h: 0.14 }
    case 'head-show-trio-mid':
      return { x: 0.09, y: 0.24, w: 0.3, h: 0.15 }
    case 'head-show-trio-fan':
      return { x: 0.09, y: 0.22, w: 0.28, h: 0.36 }
    case 'head-show-trio-tilt':
      return { x: 0.08, y: 0.18, w: 0.28, h: 0.16 }
    case 'head-show-north-card':
      return { x: 0.5, y: 0.14, w: 0.32, h: 0.24 }
    case 'head-show-north-wide':
      return { x: 0.5, y: 0.15, w: 0.38, h: 0.2 }
    case 'head-show-north-duo':
      return { x: 0.5, y: 0.14, w: 0.28, h: 0.22 }
    case 'head-show-north-reel':
      return { x: 0.5, y: 0.14, w: 0.32, h: 0.24 }
    case 'head-show-north-trio':
      return { x: 0.5, y: 0.14, w: 0.22, h: 0.2 }
    case 'head-show-north-offset':
      return { x: 0.5, y: 0.13, w: 0.22, h: 0.2 }
    case 'head-show-south-card':
      return { x: 0.5, y: 0.62, w: 0.32, h: 0.22 }
    case 'head-show-south-wide':
      return { x: 0.5, y: 0.64, w: 0.38, h: 0.18 }
    case 'head-show-south-duo':
      return { x: 0.5, y: 0.62, w: 0.28, h: 0.2 }
    case 'head-show-south-reel':
      return { x: 0.5, y: 0.62, w: 0.32, h: 0.22 }
    case 'head-show-south-trio':
      return { x: 0.5, y: 0.62, w: 0.22, h: 0.2 }
    case 'head-show-south-offset':
      return { x: 0.5, y: 0.6, w: 0.22, h: 0.2 }
    default:
      if (layout.includes('north')) return { x: 0.5, y: 0.14, w: 0.32, h: 0.24 }
      if (layout.includes('south')) return { x: 0.5, y: 0.62, w: 0.32, h: 0.22 }
      return { x: 0.09, y: 0.22, w: 0.3, h: 0.4 }
  }
}

/**
 * x / y / width / height 四个参数没给值时按什么算（paintSplitLayout 和判参数共用一份）：
 * 陈列类是左侧单卡的绝对位置；人物版式是头像位置和大小。
 */
function pipDefaults(layout: string): { x: number; y: number; w: number; h: number } {
  if (isShowcaseLayout(layout)) return showcasePipDefaults(layout)
  const face = isHeadLayout(layout) ? headFaceDefaults(layout) : { x: 0.68, y: 0.62, size: 0.28 }
  return { x: face.x, y: face.y, w: face.size, h: face.size }
}

function sourceLane(item: SplitPaintSource): number {
  return Math.max(1, Math.round(item.lane ?? 1))
}

function resolveFaceLane(sources: SplitPaintSource[], faceLane: string): number {
  const lanes = sources.map(sourceLane)
  const bottom = Math.min(...lanes)
  const top = Math.max(...lanes)
  if (faceLane === 'top') return top
  const wanted = faceLane === 'bottom' || faceLane === '' ? 1 : Number(faceLane)
  if (Number.isFinite(wanted) && lanes.includes(wanted)) return wanted
  return bottom
}

function pickFaceSource(sources: SplitPaintSource[], faceLane: string): SplitPaintSource | undefined {
  if (!sources.length) return undefined
  const lane = resolveFaceLane(sources, faceLane)
  const onLane = sources.filter((item) => sourceLane(item) === lane)
  return onLane.find((item) => item.kind !== 'motion') ?? onLane[0] ?? sources[0]
}

function faceCell(
  width: number,
  height: number,
  pip: { x: number; y: number; w: number; h: number } | undefined,
  layout: string
): SplitCell {
  const fallback = headFaceDefaults(layout)
  const size = clamp(pip?.w ?? fallback.size, 0.12, 0.58)
  const dim = size * Math.min(width, height)
  const nx = clamp(pip?.x ?? fallback.x, 0, 0.92)
  const ny = clamp(pip?.y ?? fallback.y, 0, 0.92)
  return {
    x: nx * width,
    y: ny * height,
    w: dim,
    h: dim,
    clip: 'circle',
    role: 'face'
  }
}

function facePlate(
  width: number,
  height: number,
  pip: { x: number; y: number; w: number; h: number } | undefined,
  layout: string,
  spec: Partial<SplitCell> & { aspect?: number } = {}
): SplitCell {
  const fallback = headFaceDefaults(layout)
  const fw = clamp(pip?.w ?? fallback.size, 0.1, 0.86)
  const fh = clamp(pip?.h ?? fallback.size * (spec.aspect ?? 1.15), 0.1, 0.9)
  return {
    x: clamp(pip?.x ?? fallback.x, 0, 0.92) * width,
    y: clamp(pip?.y ?? fallback.y, 0, 0.92) * height,
    w: fw * width,
    h: fh * height,
    role: 'face',
    clip: spec.clip ?? 'rect',
    fade: spec.fade,
    anim: spec.anim,
    mat: spec.mat
  }
}

/**
 * 按版式的几何默认值：倾斜 / 主格占比 / 分条数 / 间距 / 圆角，以及占比滑块的有效区间。
 *
 * 通用参数表的默认值是 tilt 10 / ratio 0.58 / strips 4 / gap 8 / round 0.06，可这一批版式原来把几何写死了
 * （左右二分恒 50%、竖切四线恒 4 条且不斜、斜切二分的格子不留缝也不倒圆…），面板上的滑块拖了不动。
 * 现在都接上了，默认值取**原来写死的那个数**：没动过滑块的工程画面一帧不变，拖了就按拖的值走。
 * 属性面板的默认值 / 区间也从这里取（effects.ts 的 applySplitGeometry），两边不会对不上。
 */
export type SplitGeometrySpec = {
  tilt?: number
  ratio?: number
  strips?: number
  gap?: number
  round?: number
  /** 占比滑块的有效区间（几何里按它夹，面板按它显示，不留拖了不动的区间） */
  ratioRange?: readonly [number, number]
  /** 分条数的下限（几何里本来就按 Math.max 夹，面板上低于它的一截拖了不动） */
  stripsMin?: number
  /** 倾斜滑块的区间（卡片类的倾斜是卡片转角，用不到 ±70°） */
  tiltRange?: readonly [number, number]
  /** 拼贴卡片类：「倾斜」按比例缩放每张卡原来的转角（默认值 = 原来最斜那张的角度） */
  cardTilt?: boolean
}

const cardTilt = (deg: number): SplitGeometrySpec => ({ tilt: deg, tiltRange: [-45, 45], cardTilt: true })

const GRID_SPLIT: SplitGeometrySpec = { ratio: 0.5, tilt: 0, ratioRange: [0.1, 0.9] }
/** 斜切类多边形版式：格子原来不留缝、不倒圆 */
const SHAPE_SPLIT: SplitGeometrySpec = { gap: 0, round: 0 }
/** 条格类版式：原来的格子是不倒圆的多边形 */
const STRIP_SPLIT: SplitGeometrySpec = { round: 0 }

const SPLIT_GEOMETRY: Readonly<Record<string, SplitGeometrySpec>> = {
  '2h': GRID_SPLIT,
  '2v': GRID_SPLIT,
  '3h': { ...GRID_SPLIT, ratio: 1 / 3, ratioRange: [0.1, 0.8] },
  '3v': { ...GRID_SPLIT, ratio: 1 / 3, ratioRange: [0.1, 0.8] },
  '3l': GRID_SPLIT,
  '3r': GRID_SPLIT,
  '3t': GRID_SPLIT,
  '3b': GRID_SPLIT,
  '4t': GRID_SPLIT,
  '4l': GRID_SPLIT,
  '4': GRID_SPLIT,
  '6': { ...GRID_SPLIT, ratio: 1 / 3, ratioRange: [0.1, 0.8] },
  '9': { ...GRID_SPLIT, ratio: 1 / 3, ratioRange: [0.1, 0.8] },
  '2d': { ...SHAPE_SPLIT, ratio: 0.5, ratioRange: [0.15, 0.85] },
  slash: { ...SHAPE_SPLIT, ratio: 0.47, tilt: 0, ratioRange: [0.15, 0.85] },
  trap: { ...SHAPE_SPLIT, ratio: 0.57, tilt: 0, ratioRange: [0.2, 0.8] },
  notch: { ...SHAPE_SPLIT, ratio: 0.62, ratioRange: [0.2, 0.9] },
  wedge: { ...SHAPE_SPLIT, ratio: 0.37, tilt: 0, ratioRange: [0.12, 0.62] },
  offset2: { ratio: 0.47, ratioRange: [0.2, 0.8] },
  overlap2: cardTilt(5),
  polaroid: cardTilt(11),
  fan: cardTilt(15),
  float3: cardTilt(4),
  cascade: cardTilt(8),
  fold: cardTilt(8),
  leanbars: cardTilt(12),
  // 随机卡点：倾斜 = 随机转角的幅度（±度），占比 = 卡片大小倍数
  'rand-pop': { tilt: 8, tiltRange: [0, 45], ratio: 1, ratioRange: [0.4, 1.8] },
  'rand-pop-face': { tilt: 8, tiltRange: [0, 45], ratio: 1, ratioRange: [0.4, 1.8] },
  // 折线 / 人字：「倾斜」= 折线左右摆的幅度、人字尖的深度（画面宽度的百分之几，默认 = 原来写死的 8% / 12%）
  zigzag: { ...SHAPE_SPLIT, tilt: 8, tiltRange: [0, 20] },
  chevron: { ...SHAPE_SPLIT, tilt: 12, tiltRange: [-30, 30] },
  tilt2: SHAPE_SPLIT,
  tilt3: SHAPE_SPLIT,
  slice3: SHAPE_SPLIT,
  prism: { ...SHAPE_SPLIT, ratio: 0.38, ratioRange: [0.15, 0.8] },
  vstrips3: { ...STRIP_SPLIT, tilt: 0, strips: 3 },
  vstrips4: { ...STRIP_SPLIT, tilt: 0, ratio: 0.5, strips: 4 },
  vstrips5: { ...STRIP_SPLIT, tilt: 0, ratio: 0.5, strips: 5 },
  hstrips3: { ...STRIP_SPLIT, tilt: 0, strips: 3 },
  hstrips4: { ...STRIP_SPLIT, tilt: 0, ratio: 0.5, strips: 4 },
  unevenv: { ...STRIP_SPLIT, tilt: 0, stripsMin: 3 },
  tiltstrips: { ...STRIP_SPLIT, stripsMin: 3 },
  venetian: { ...STRIP_SPLIT, tilt: 0, ratio: 0.5, strips: 5, stripsMin: 5 },
  blinds: { ...STRIP_SPLIT, ratio: 0.5, stripsMin: 4 },
  runway: { ...STRIP_SPLIT, ratio: 0.5, strips: 3 },
  splinter: { ...STRIP_SPLIT, ratio: 0.32, strips: 4 },
  accordion: { ...STRIP_SPLIT, ratio: 0.5, stripsMin: 4 },
  golden: { ratio: 0.6, ratioRange: [0.2, 0.85] },
  magazine: { ratio: 0.56, ratioRange: [0.2, 0.85] },
  comic: { ratio: 0.6, ratioRange: [0.2, 0.85] },
  arch: { ratio: 0.34, ratioRange: [0.12, 0.8] },
  mosaic: { ratio: 0.58, ratioRange: [0.3, 0.8] },
  ribbon: { ratio: 0.4, ratioRange: [0.15, 0.75] },
  duetbar: { ratio: 0.68, ratioRange: [0.3, 0.85] },
  tower: { ratio: 0.48, ratioRange: [0.2, 0.85] },
  'head-cover-top': { ratio: 0.66, ratioRange: [0.1, 0.9] },
  'head-cover-side': { ratio: 0.68, ratioRange: [0.1, 0.9] },
  'head-dock-bottom': { ratio: 0.3, ratioRange: [0.1, 0.9] },
  'head-dock-left': { ratio: 0.3, ratioRange: [0.1, 0.9] },
  'head-insert-bar': { ratio: 0.78, ratioRange: [0.1, 0.9] },
  'head-swap-v': { ratio: 0.5, ratioRange: [0.1, 0.9] }
}

/** 这个版式自己的几何默认值（没有专门写的版式返回 undefined，按通用默认走） */
export function splitGeometrySpec(layout: string): SplitGeometrySpec | undefined {
  return SPLIT_GEOMETRY[layout]
}

/** 「用户一个参数都没调」时 tilt / ratio / strips 的取值（paintSplitLayout、缩略图、数格子、判参数共用） */
export function splitGeometryDefaults(layout: string): { tilt: number; ratio: number; strips: number } {
  const own = SPLIT_GEOMETRY[layout]
  return {
    tilt: own?.tilt ?? (layout === 'slash-push' ? 28 : 10),
    ratio:
      own?.ratio ??
      (isTitledHead(layout) ? 0.44 : layout === 'slash-push' ? 0.36 : layout.startsWith('head-half-') ? 0.5 : 0.58),
    strips: own?.strips ?? (layout === 'slash-push' ? 3 : 4)
  }
}

/** 占比按版式的有效区间夹（没写区间的版式按通用 0.1–0.9） */
function layoutRatio(layout: string, raw: number): number {
  const range = SPLIT_GEOMETRY[layout]?.ratioRange ?? [0.1, 0.9]
  return clamp(raw, range[0], range[1])
}

/**
 * 陈列类里「固定几张卡排成栏 / 角 / 网格」的版式（headMoreCells 的 slot()）。
 * 卡片位置写死在版式里，左侧单卡那套「素材水平 / 垂直 / 宽度 / 高度」（x / y / width / height）对它们不起作用；
 * 位置大小改由 groupX / groupY / groupScale 管：整组偏移和每张卡的缩放倍数（默认 0 / 0 / 1 = 原样，见 railGroup）。
 */
const RAIL_SHOWCASE_LAYOUTS: ReadonlySet<string> = new Set([
  'head-show-right-rail',
  'head-show-left-rail',
  'head-show-top-rail',
  'head-show-bottom-rail',
  'head-show-four-corners',
  'head-show-diagonal3',
  'head-show-overlap-pair',
  'head-show-l-shape',
  'head-show-hero3',
  'head-show-grid4',
  'head-show-film-vertical',
  'head-show-fan3',
  'head-show-polaroid3',
  'head-show-push-left2',
  'head-show-push-right2',
  'head-show-push-up2',
  'head-show-push-down2',
  'head-show-center-badge',
  'head-show-ticker',
  'head-show-tri-band',
  'head-show-stack-right',
  'head-show-quad-grid',
  'head-show-duo-halves'
])

export function isRailShowcase(layout: string): boolean {
  return RAIL_SHOWCASE_LAYOUTS.has(layout)
}

/** 栏 / 角 / 网格陈列的整组位置和大小（参数 groupX / groupY / groupScale） */
export type SplitRailGroup = { x?: number; y?: number; scale?: number }

/**
 * 栏 / 角 / 网格陈列的整组位置和大小：group.x / group.y = 整组左右 / 上下移动（画面比例），
 * group.scale = 素材大小倍数（每张卡绕自己的中心缩放，宽高一起、比例不变）。每张卡最后夹回画面里：
 * 竖栏、四角这类本来就贴着画面边排的版式，放大或挪过头时卡片停在画面边上，不会被裁出画面。
 * 默认 0 / 0 / 1 原样返回（一个像素都不变）。
 *
 * 不复用 x / y / width：这几个版式上那三个滑块原来挂着左侧单卡的绝对坐标、渲染一个都不读，
 * 旧工程里可能存着拖过的值（比如「素材宽度 0.38」），换成相对含义读出来会把卡片挪走、缩没。
 */
function railGroup(cells: SplitCell[], group: SplitRailGroup | undefined, width: number, height: number): SplitCell[] {
  const offX = clamp(group?.x ?? 0, -0.6, 0.6)
  const offY = clamp(group?.y ?? 0, -0.6, 0.6)
  const zoom = clamp(group?.scale ?? 1, 0.3, 2)
  if (zoom === 1 && offX === 0 && offY === 0) return cells
  const inside = (start: number, size: number, span: number): number =>
    size >= span ? (span - size) / 2 : clamp(start, 0, span - size)
  return cells.map((cell) => {
    if (cell.role === 'face') return cell
    const w = cell.w * zoom
    const h = cell.h * zoom
    const to: SplitBox = {
      x: inside(cell.x + (cell.w - w) / 2 + offX * width, w, width),
      y: inside(cell.y + (cell.h - h) / 2 + offY * height, h, height),
      w,
      h
    }
    // 卡片从画面左外侧推进来（和 slot() 的 pushIn 一致）；展示类的插入动画之后还会按所选方向重算
    return { ...cell, ...to, from: cell.from ? { ...to, x: -to.w } : cell.from }
  })
}

/** 多边形面积（鞋带公式） */
function polyArea(poly: ReadonlyArray<readonly [number, number]>): number {
  let s = 0
  for (let i = 0; i < poly.length; i += 1) {
    const [x0, y0] = poly[i]
    const [x1, y1] = poly[(i + 1) % poly.length]
    s += x0 * y1 - x1 * y0
  }
  return Math.abs(s) / 2
}

/**
 * 外框盖满整屏、形状却没盖满的多边形格（倾斜切分的每一格外框都是整屏）。
 * 「铺满整屏的格子不切圆角」这条规则对它们不适用，否则圆角永远进不去。
 */
function partialPoly(cell: SplitCell, width: number, height: number): boolean {
  return Boolean(cell.roundPoly && cell.poly?.length && polyArea(cell.poly) < width * height * 0.995)
}

/** 给版式切出来的多边形格打「吃圆角」的标（缩略图 / 智能分屏沿用原样，不打） */
function roundable(cells: SplitCell[], on: boolean): SplitCell[] {
  if (!on) return cells
  return cells.map((cell) => (cell.clip === 'poly' && cell.poly?.length ? { ...cell, roundPoly: true } : cell))
}

/**
 * 多边形格之间留缝：不贴画面四边的边（两格共用的分割线）各往里收 d，贴着画面边的边不动。
 * 新顶点 = 相邻两条（收过的）边所在直线的交点，所以斜线、折线、缺角都按真实形状收。
 */
function insetSharedEdges(poly: Array<[number, number]>, d: number, width: number, height: number): Array<[number, number]> {
  const n = poly.length
  if (!(d > 0) || n < 3) return poly
  const tol = 0.5
  const onFrame = (a: [number, number], b: [number, number]): boolean =>
    (Math.abs(a[0]) < tol && Math.abs(b[0]) < tol) ||
    (Math.abs(a[0] - width) < tol && Math.abs(b[0] - width) < tol) ||
    (Math.abs(a[1]) < tol && Math.abs(b[1]) < tol) ||
    (Math.abs(a[1] - height) < tol && Math.abs(b[1] - height) < tol)
  let area2 = 0
  for (let i = 0; i < n; i += 1) {
    const [x0, y0] = poly[i]
    const [x1, y1] = poly[(i + 1) % n]
    area2 += x0 * y1 - x1 * y0
  }
  // 画布坐标（y 向下）里鞋带和为正时，(-dy, dx) 指向多边形内部
  const sign = area2 >= 0 ? 1 : -1
  const lines = poly.map((a, i) => {
    const b = poly[(i + 1) % n]
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const len = Math.hypot(dx, dy) || 1
    const off = onFrame(a, b) ? 0 : d
    const nx = (-dy / len) * sign
    const ny = (dx / len) * sign
    return { px: a[0] + nx * off, py: a[1] + ny * off, dx, dy, nx, ny, off }
  })
  return poly.map((p, i) => {
    const a = lines[(i - 1 + n) % n]
    const b = lines[i]
    const cross = a.dx * b.dy - a.dy * b.dx
    if (Math.abs(cross) < 1e-9 * (Math.hypot(a.dx, a.dy) * Math.hypot(b.dx, b.dy) || 1)) {
      // 前后两条边共线：顶点沿法线挪
      return [p[0] + b.nx * b.off, p[1] + b.ny * b.off] as [number, number]
    }
    const t = ((b.px - a.px) * b.dy - (b.py - a.py) * b.dx) / cross
    return [a.px + a.dx * t, a.py + a.dy * t] as [number, number]
  })
}

/** 整屏多边形版式（斜切二分、梯形对切…）按「间距」在分割线两侧留缝 */
function seamCells(cells: SplitCell[], gap: number, width: number, height: number): SplitCell[] {
  if (!(gap > 0)) return cells
  return cells.map((cell) => {
    if (cell.clip !== 'poly' || !cell.poly?.length) return cell
    const poly = insetSharedEdges(cell.poly, gap / 2, width, height)
    return { ...cell, poly }
  })
}

/**
 * 拼贴类版式（黄金分割、杂志拼贴、拍立得…）的格子是按画面比例摆的，原来不读「间距」。
 * 默认间距 8 = 原来的样子；大于 8 每格四边各收 (gap − 8) / 2，格与格、格与画面边之间的留白一起变大，
 * 小于 8 反过来放大一点（最多 4px）。
 */
const PACK_GAP_BASE = 8
function packGap(cells: SplitCell[], gap: number): SplitCell[] {
  const pad = (gap - PACK_GAP_BASE) / 2
  if (pad === 0) return cells
  return cells.map((cell) => {
    const w = Math.max(8, cell.w - pad * 2)
    const h = Math.max(8, cell.h - pad * 2)
    return { ...cell, x: cell.x + (cell.w - w) / 2, y: cell.y + (cell.h - h) / 2, w, h }
  })
}

/**
 * 规则网格（左右二分、左大右二、上一下三…）的「主分割线」按倾斜角斜过去。
 * 主分割线 = 贯穿整个画面的那条（几条）：axis 'v' 是竖线（x = e 变成 x = e + s·(1 − 2y/H)），
 * 'h' 是横线（y = e 变成 y = e + s·(1 − 2x/W)），和斜条类版式同一个方向约定。
 * 次分割线（左大右二右边那两格之间的横线）保持水平，端点跟着斜过去的主线走。
 * 斜出来的错位 s 夹在「一边斜一边直的格子」宽（高）度的 90% 以内，格子不会被斜穿。
 */
function shearGrid(cells: SplitCell[], axis: 'v' | 'h', tilt: number, width: number, height: number, gap: number, round: boolean): SplitCell[] {
  if (!tilt) return cells
  const k = Math.tan((clamp(tilt, -70, 70) * Math.PI) / 180)
  const along = axis === 'v' ? height : width
  const span = axis === 'v' ? width : height
  const inner = (v: number): boolean => v > gap + 0.5 && v < span - gap - 0.5
  let limit = Number.POSITIVE_INFINITY
  for (const cell of cells) {
    const a = axis === 'v' ? cell.x : cell.y
    const size = axis === 'v' ? cell.w : cell.h
    if (inner(a) !== inner(a + size)) limit = Math.min(limit, size)
  }
  const reach = (k * along) / 2
  const s = Number.isFinite(limit) ? clamp(reach, -0.9 * limit, 0.9 * limit) : reach
  return cells.map((cell) => {
    const x0 = cell.x
    const x1 = cell.x + cell.w
    const y0 = cell.y
    const y1 = cell.y + cell.h
    let poly: Array<[number, number]>
    if (axis === 'v') {
      const l = inner(x0)
      const r = inner(x1)
      if (!l && !r) return cell
      const at = (x: number, y: number, moves: boolean): number => (moves ? x + s * (1 - (2 * y) / height) : x)
      poly = [
        [at(x0, y0, l), y0],
        [at(x1, y0, r), y0],
        [at(x1, y1, r), y1],
        [at(x0, y1, l), y1]
      ]
    } else {
      const t = inner(y0)
      const b = inner(y1)
      if (!t && !b) return cell
      const at = (y: number, x: number, moves: boolean): number => (moves ? y + s * (1 - (2 * x) / width) : y)
      poly = [
        [x0, at(y0, x0, t)],
        [x1, at(y0, x1, t)],
        [x1, at(y1, x1, b)],
        [x0, at(y1, x0, b)]
      ]
    }
    const xs = poly.map((p) => p[0])
    const ys = poly.map((p) => p[1])
    const bx = Math.min(...xs)
    const by = Math.min(...ys)
    return {
      ...cell,
      x: bx,
      y: by,
      w: Math.max(...xs) - bx,
      h: Math.max(...ys) - by,
      clip: 'poly' as const,
      poly,
      ...(round ? { roundPoly: true } : {})
    }
  })
}

/**
 * 左右二分 / 三横三竖 / 左大右二…这类规则网格按主格占比重新切。
 * 主格占比 = 第一格（大格）在切分方向上占的比例；三横 / 三竖是第一行（列），其余平分。
 * 占比和倾斜都是默认值时直接返回原来的格子（一个像素都不变）。
 */
const RATIO_GRID_LAYOUTS: ReadonlySet<string> = new Set(['2h', '2v', '3h', '3v', '3l', '3r', '3t', '3b', '4t', '4l', '4', '6', '9'])

/** 等分网格（四宫格 / 六分 / 九宫格）：第一列按占比、其余列平分，行照旧等分；倾斜作用在竖分割线上 */
function columnGrid(cols: number, rows: number, width: number, height: number, g: number, r: number): SplitCell[] {
  const usableW = width - g * (cols + 1)
  const ch = (height - g * (rows + 1)) / rows
  const wts = weights(cols, r)
  const cells: SplitCell[] = []
  for (let row = 0; row < rows; row += 1) {
    let x = g
    for (let col = 0; col < cols; col += 1) {
      const cw = usableW * wts[col]
      cells.push({ x, y: g + row * (ch + g), w: cw, h: ch })
      x += cw + g
    }
  }
  return cells
}

function ratioGrid(layout: string, width: number, height: number, g: number, rawRatio: number, tilt: number, round: boolean): SplitCell[] | null {
  if (!RATIO_GRID_LAYOUTS.has(layout)) return null
  const r = layoutRatio(layout, rawRatio)
  const innerW = Math.max(1, width - g * 2)
  const innerH = Math.max(1, height - g * 2)
  const halfW = (innerW - g) / 2
  const halfH = (innerH - g) / 2
  const thirdW = (innerW - g * 2) / 3
  const thirdH = (innerH - g * 2) / 3
  // 两格方向上可分的总长（去掉三道缝）
  const usableW = width - g * 3
  const usableH = height - g * 3
  const a = usableW * r
  const b = usableW - a
  const c = usableH * r
  const e = usableH - c
  let cells: SplitCell[]
  let axis: 'v' | 'h'
  switch (layout) {
    case '2h':
      axis = 'v'
      cells = [
        { x: g, y: g, w: a, h: innerH },
        { x: g + a + g, y: g, w: b, h: innerH }
      ]
      break
    case '2v':
      axis = 'h'
      cells = [
        { x: g, y: g, w: innerW, h: c },
        { x: g, y: g + c + g, w: innerW, h: e }
      ]
      break
    case '3h':
    case '3v': {
      const vertical = layout === '3v'
      axis = vertical ? 'v' : 'h'
      const usable = (vertical ? width : height) - g * 4
      const wts = weights(3, r)
      cells = []
      let at = g
      for (let i = 0; i < 3; i += 1) {
        const size = usable * wts[i]
        cells.push(vertical ? { x: at, y: g, w: size, h: innerH } : { x: g, y: at, w: innerW, h: size })
        at += size + g
      }
      break
    }
    case '3l':
      axis = 'v'
      cells = [
        { x: g, y: g, w: a, h: innerH },
        { x: g + a + g, y: g, w: b, h: halfH },
        { x: g + a + g, y: g + halfH + g, w: b, h: halfH }
      ]
      break
    case '3r':
      axis = 'v'
      cells = [
        { x: g + b + g, y: g, w: a, h: innerH },
        { x: g, y: g, w: b, h: halfH },
        { x: g, y: g + halfH + g, w: b, h: halfH }
      ]
      break
    case '3t':
      axis = 'h'
      cells = [
        { x: g, y: g, w: innerW, h: c },
        { x: g, y: g + c + g, w: halfW, h: e },
        { x: g + halfW + g, y: g + c + g, w: halfW, h: e }
      ]
      break
    case '3b':
      axis = 'h'
      cells = [
        { x: g, y: g + e + g, w: innerW, h: c },
        { x: g, y: g, w: halfW, h: e },
        { x: g + halfW + g, y: g, w: halfW, h: e }
      ]
      break
    case '4t':
      axis = 'h'
      cells = [
        { x: g, y: g, w: innerW, h: c },
        { x: g, y: g + c + g, w: thirdW, h: e },
        { x: g + thirdW + g, y: g + c + g, w: thirdW, h: e },
        { x: g + (thirdW + g) * 2, y: g + c + g, w: thirdW, h: e }
      ]
      break
    case '4l':
      axis = 'v'
      cells = [
        { x: g, y: g, w: a, h: innerH },
        { x: g + a + g, y: g, w: b, h: thirdH },
        { x: g + a + g, y: g + thirdH + g, w: b, h: thirdH },
        { x: g + a + g, y: g + (thirdH + g) * 2, w: b, h: thirdH }
      ]
      break
    case '4':
      axis = 'v'
      cells = columnGrid(2, 2, width, height, g, r)
      break
    case '6':
      axis = 'v'
      cells = columnGrid(3, 2, width, height, g, r)
      break
    case '9':
      axis = 'v'
      cells = columnGrid(3, 3, width, height, g, r)
      break
    default:
      return null
  }
  return shearGrid(cells, axis, tilt, width, height, g, round)
}

function autoLayout(count: number): string {
  if (count <= 1) return 'full'
  if (count === 2) return 'tilt2'
  if (count === 3) return 'tiltstrips'
  if (count === 4) return 'vstrips4'
  if (count <= 6) return 'vstrips5'
  return '9'
}

function weights(count: number, ratio: number): number[] {
  if (count <= 1) return [1]
  const first = clamp(ratio, 0.08, 0.92)
  const rest = (1 - first) / (count - 1)
  return [first, ...Array.from({ length: count - 1 }, () => rest)]
}

function unevenStripWeights(count: number, ratio: number): number[] {
  if (count <= 1) return [1]
  const first = clamp(ratio, 0.08, 0.88)
  if (count === 2) return [first, 1 - first]
  const leftover = 1 - first
  const raw = Array.from({ length: count - 1 }, (_, i) => Math.max(0.16, 1.08 - i * 0.26))
  const sum = raw.reduce((total, value) => total + value, 0)
  return [first, ...raw.map((value) => (value / sum) * leftover)]
}

function slantedStrips(
  count: number,
  width: number,
  height: number,
  gap: number,
  tilt: number,
  ratio: number,
  vertical: boolean
): SplitCell[] {
  const n = Math.max(2, count)
  const wts = weights(n, ratio)
  const shear = Math.tan((tilt * Math.PI) / 180) * (vertical ? height : width)
  const cells: SplitCell[] = []
  let acc = 0
  const usable = (vertical ? width : height) - gap * (n + 1)
  for (let i = 0; i < n; i += 1) {
    const size = usable * wts[i]
    const start = gap + acc + i * gap
    acc += size
    if (vertical) {
      const x0 = start
      const x1 = start + size
      const s = shear / 2
      cells.push({
        x: x0 - Math.abs(s),
        y: 0,
        w: size + Math.abs(shear),
        h: height,
        clip: 'poly',
        poly: [
          [x0 + s, 0],
          [x1 + s, 0],
          [x1 - s, height],
          [x0 - s, height]
        ]
      })
    } else {
      const y0 = start
      const y1 = start + size
      const s = shear / 2
      cells.push({
        x: 0,
        y: y0 - Math.abs(s),
        w: width,
        h: size + Math.abs(shear),
        clip: 'poly',
        poly: [
          [0, y0 + s],
          [width, y0 - s],
          [width, y1 - s],
          [0, y1 + s]
        ]
      })
    }
  }
  return cells
}

function slantedHPush(
  count: number,
  width: number,
  height: number,
  gap: number,
  tilt: number,
  ratio: number,
  enter: string
): SplitCell[] {
  const n = Math.max(2, count)
  const wts = unevenStripWeights(n, ratio)
  const minGap = Math.max(12, height * 0.06 + gap)
  const pattern = [1, -0.68, 0.42, -1.12, 0.78, -0.36]
  const mag = clamp(tilt, -70, 70)
  const left = [0]
  const right = [0]
  let acc = 0
  for (let i = 0; i < n - 1; i += 1) {
    acc += wts[i]
    const centerY = clamp(acc * height, minGap, height - minGap)
    const ang = mag * pattern[i % pattern.length]
    const k = Math.tan((ang * Math.PI) / 180)
    let yL = centerY + k * (0 - width / 2)
    let yR = centerY + k * (width / 2)
    yL = Math.max(left[i] + minGap, clamp(yL, minGap, height - minGap))
    yR = Math.max(right[i] + minGap, clamp(yR, minGap, height - minGap))
    left.push(yL)
    right.push(yR)
  }
  left.push(height)
  right.push(height)
  for (let i = n - 1; i >= 1; i -= 1) {
    left[i] = Math.min(left[i], left[i + 1] - minGap)
    right[i] = Math.min(right[i], right[i + 1] - minGap)
  }

  return Array.from({ length: n }, (_, i) => {
    const poly: Array<[number, number]> = [
      [0, left[i]],
      [width, right[i]],
      [width, right[i + 1]],
      [0, left[i + 1]]
    ]
    const ys = poly.map((p) => p[1])
    const box: SplitBox = {
      x: 0,
      y: Math.min(...ys),
      w: width,
      h: Math.max(8, Math.max(...ys) - Math.min(...ys))
    }
    const stay = enter === 'push' && i === 0
    return {
      ...box,
      clip: 'poly' as const,
      poly,
      from: stay ? undefined : { ...box, x: i % 2 === 0 ? -width : width },
      solid: true,
      delay: i
    }
  })
}

function tiltCut(width: number, height: number, parts: number, tilt: number, ratio: number, seam = 0): SplitCell[] {
  const n = Math.max(2, parts)
  const wts = weights(n, ratio)
  const k = Math.tan((tilt * Math.PI) / 180)
  // 留缝：每条分割线两侧各让出 seam / 2（按垂直于斜线的距离算，换成水平方向的位移）
  const across = seam > 0 ? (seam / 2) * Math.hypot(1, (k * width) / height) : 0
  const cells: SplitCell[] = []
  let acc = 0
  for (let i = 0; i < n; i += 1) {
    const a = acc
    acc += wts[i]
    const lo = i > 0 ? across : 0
    const hi = i < n - 1 ? across : 0
    const left = (u: number): number => (a + k * (u - 0.5)) * width + lo
    const right = (u: number): number => (acc + k * (u - 0.5)) * width - hi
    cells.push({
      x: 0,
      y: 0,
      w: width,
      h: height,
      clip: 'poly',
      poly: [
        [left(0), 0],
        [right(0), 0],
        [right(1), height],
        [left(1), height]
      ]
    })
  }
  return cells
}

function move(to: SplitBox, from: SplitBox, extra: Partial<SplitCell> = {}): SplitCell {
  return { ...to, from, solid: true, ...extra }
}

type PushDir = 'up' | 'down' | 'left' | 'right' | 'tl' | 'tr' | 'bl' | 'br'

function offscreen(to: SplitBox, dir: PushDir, frameW: number, frameH: number): SplitBox {
  if (dir === 'up') return { ...to, y: -to.h }
  if (dir === 'down') return { ...to, y: frameH }
  if (dir === 'left') return { ...to, x: -to.w }
  if (dir === 'right') return { ...to, x: frameW }
  if (dir === 'tl') return { ...to, x: -to.w, y: -to.h }
  if (dir === 'tr') return { ...to, x: frameW, y: -to.h }
  if (dir === 'bl') return { ...to, x: -to.w, y: frameH }
  return { ...to, x: frameW, y: frameH }
}

function pushIn(
  to: SplitBox,
  dir: PushDir,
  frameW: number,
  frameH: number,
  extra: Partial<SplitCell> = {}
): SplitCell {
  return move(to, offscreen(to, dir, frameW, frameH), extra)
}

function lerpBox(a: SplitBox, b: SplitBox, t: number): SplitBox {
  const p = clamp(t, 0, 1)
  return {
    x: a.x + (b.x - a.x) * p,
    y: a.y + (b.y - a.y) * p,
    w: a.w + (b.w - a.w) * p,
    h: a.h + (b.h - a.h) * p
  }
}

function showFace(width: number, height: number): SplitCell {
  return { x: 0, y: 0, w: width, h: height, role: 'face' }
}

function showBox(
  width: number,
  height: number,
  pip: { x: number; y: number; w: number; h: number } | undefined,
  nx: number,
  ny: number,
  nw: number,
  nh: number
): SplitBox {
  const x = clamp(pip?.x ?? nx, 0.06, 0.22)
  const y = clamp(pip?.y ?? ny, 0.16, 0.34)
  const w = clamp(pip?.w ?? nw, 0.16, 0.4)
  const h = clamp(pip?.h ?? nh, 0.16, 0.56)
  return {
    x: x * width,
    y: y * height,
    w: Math.min(w * width, width * 0.44 - x * width),
    h: Math.min(h * height, height * 0.74 - y * height)
  }
}

function showCard(
  width: number,
  height: number,
  pip: { x: number; y: number; w: number; h: number } | undefined,
  nx: number,
  ny: number,
  nw: number,
  nh: number,
  extra: Partial<SplitCell> = {}
): SplitCell {
  const box = showBox(width, height, pip, nx, ny, nw, nh)
  return pushIn(box, 'left', width, height, extra)
}

function showReel(
  to: SplitBox,
  width: number,
  height: number,
  count: number,
  extra: Partial<SplitCell> = {},
  startDelay = 0,
  step = 1,
  dir: PushDir = 'left'
): SplitCell[] {
  return Array.from({ length: count }, (_, index) =>
    pushIn(to, dir, width, height, {
      mat: 'card',
      clip: 'rect',
      delay: startDelay + index * step,
      away: offscreen(to, dir, width, height),
      ...extra
    })
  )
}

function showBandBox(
  width: number,
  height: number,
  pip: { x: number; y: number; w: number; h: number } | undefined,
  nx: number,
  ny: number,
  nw: number,
  nh: number,
  band: 'top' | 'bottom'
): SplitBox {
  const top = band === 'top'
  const rawX = pip?.x ?? nx
  const x = clamp(rawX <= 0.28 ? (1 - (pip?.w ?? nw)) / 2 : rawX, 0.04, 0.72)
  const y = clamp(pip?.y ?? ny, top ? 0.12 : 0.56, top ? 0.22 : 0.7)
  const w = clamp(pip?.w ?? nw, 0.16, 0.42)
  const h = clamp(pip?.h ?? nh, 0.14, 0.32)
  const maxRight = width * 0.94
  const maxBottom = top ? height * 0.38 : height * 0.86
  return {
    x: x * width,
    y: y * height,
    w: Math.min(w * width, maxRight - x * width),
    h: Math.min(h * height, maxBottom - y * height)
  }
}

function showRow(
  first: SplitBox,
  width: number,
  height: number,
  count: number,
  staggerY: number
): SplitBox[] {
  const gap = Math.max(8, width * 0.024)
  const maxSpan = width * 0.88
  const need = first.w * count + gap * (count - 1)
  const w = need > maxSpan ? Math.max(width * 0.16, (maxSpan - gap * (count - 1)) / count) : first.w
  const rowW = w * count + gap * (count - 1)
  const left = (width - rowW) / 2
  return Array.from({ length: count }, (_, index) => ({
    x: left + (w + gap) * index,
    y: first.y + height * staggerY * (index % 2),
    w,
    h: first.h
  }))
}

function showColumn(
  first: SplitBox,
  width: number,
  height: number,
  count: number,
  staggerX: number
): SplitBox[] {
  const gap = Math.max(8, height * 0.028)
  const maxBottom = height * 0.74
  const need = first.h * count + gap * (count - 1)
  const h = need > maxBottom - first.y ? Math.max(height * 0.12, (maxBottom - first.y - gap * (count - 1)) / count) : first.h
  return Array.from({ length: count }, (_, index) => ({
    x: Math.min(first.x + width * staggerX * (index % 2), width * 0.16),
    y: first.y + (h + gap) * index,
    w: first.w,
    h
  }))
}

function headMoreCells(
  layout: string,
  width: number,
  height: number,
  pip?: { x: number; y: number; w: number; h: number },
  extras?: { ratio?: number }
): SplitCell[] | null {
  const ratio = clamp(extras?.ratio ?? 0.46, 0.1, 0.9)
  const face = (): SplitCell => faceCell(width, height, pip, layout)
  const plate = (spec: Partial<SplitCell> & { aspect?: number } = {}): SplitCell =>
    facePlate(width, height, pip, layout, spec)
  const full = (): SplitCell => ({ x: 0, y: 0, w: width, h: height })
  /**
   * 口播半屏分屏：一半素材、一半人物（人物格按人脸取景，见 faceFitBox）。
   * ratio = 素材格占的比例（0.25–0.75，默认 0.5）。不管人物在哪条轨，人物格固定取口播主画面（faceLane）。
   * - head-half-top：素材在上、人物在下（竖屏最常用）；head-half-bottom 反过来
   * - head-half-left：素材在左、人物在右（横屏）；head-half-right 反过来
   *
   * 进出场是「推」不是「淡」：人物从整屏让出半边、素材从它那一侧推进来，两格的接缝始终对齐；
   * 退场原路退回整屏人物。淡入淡出会在一整屏上先黑一下（分屏底下没有别的画面），看着像闪黑场。
   */
  if (layout.startsWith('head-half-')) {
    const r = clamp(extras?.ratio ?? 0.5, 0.25, 0.75)
    const person = (box: SplitBox): SplitCell => move(box, full(), { clip: 'rect', role: 'face' })
    if (layout === 'head-half-top') {
      const mh = Math.round(height * r)
      return [move({ x: 0, y: 0, w: width, h: mh }, { x: 0, y: -mh, w: width, h: mh }), person({ x: 0, y: mh, w: width, h: height - mh })]
    }
    if (layout === 'head-half-bottom') {
      const mh = Math.round(height * r)
      return [move({ x: 0, y: height - mh, w: width, h: mh }, { x: 0, y: height, w: width, h: mh }), person({ x: 0, y: 0, w: width, h: height - mh })]
    }
    if (layout === 'head-half-left') {
      const mw = Math.round(width * r)
      return [move({ x: 0, y: 0, w: mw, h: height }, { x: -mw, y: 0, w: mw, h: height }), person({ x: mw, y: 0, w: width - mw, h: height })]
    }
    if (layout === 'head-half-right') {
      const mw = Math.round(width * r)
      return [move({ x: width - mw, y: 0, w: mw, h: height }, { x: width, y: 0, w: mw, h: height }), person({ x: 0, y: 0, w: width - mw, h: height })]
    }
  }
  if (isShowcaseLayout(layout)) {
    const card = (nx: number, ny: number, nw: number, nh: number, extra: Partial<SplitCell> = {}): SplitCell =>
      showCard(width, height, pip, nx, ny, nw, nh, extra)
    if (layout === 'head-show-card') {
      return [card(0.09, 0.22, 0.3, 0.44, { mat: 'card', clip: 'rect' }), showFace(width, height)]
    }
    if (layout === 'head-show-photo') {
      return [card(0.09, 0.2, 0.28, 0.48, { clip: 'rect' }), showFace(width, height)]
    }
    if (layout === 'head-show-wide') {
      return [card(0.08, 0.26, 0.34, 0.24, { mat: 'card', clip: 'rect' }), showFace(width, height)]
    }
    if (layout === 'head-show-round') {
      return [card(0.09, 0.24, 0.28, 0.38, { clip: 'circle' }), showFace(width, height)]
    }
    if (layout === 'head-show-polaroid') {
      return [card(0.09, 0.2, 0.28, 0.42, { mat: 'polaroid', clip: 'rect' }), showFace(width, height)]
    }
    if (layout === 'head-show-tilt') {
      return [card(0.1, 0.22, 0.3, 0.42, { mat: 'card', clip: 'rect', rotate: -7 }), showFace(width, height)]
    }
    if (layout === 'head-show-phone') {
      return [card(0.1, 0.2, 0.22, 0.5, { mat: 'card', clip: 'rect' }), showFace(width, height)]
    }
    if (layout === 'head-show-square') {
      return [card(0.09, 0.24, 0.3, 0.36, { mat: 'card', clip: 'rect' }), showFace(width, height)]
    }
    if (layout === 'head-show-capsule') {
      return [card(0.1, 0.2, 0.22, 0.5, { clip: 'capsule' }), showFace(width, height)]
    }
    if (layout === 'head-show-soft') {
      return [card(0.09, 0.22, 0.3, 0.4, { clip: 'circle', fade: 'radial' }), showFace(width, height)]
    }
    if (layout === 'head-show-stack') {
      const top = showBox(width, height, pip, 0.09, 0.18, 0.3, 0.24)
      const gap = Math.max(10, height * 0.035)
      const bottom: SplitBox = { ...top, y: Math.min(top.y + top.h + gap, height * 0.74 - top.h) }
      return [
        pushIn(top, 'left', width, height, { mat: 'card', clip: 'rect', delay: 0 }),
        pushIn(bottom, 'left', width, height, { mat: 'card', clip: 'rect', delay: 1 }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-offset') {
      const top = showBox(width, height, pip, 0.08, 0.18, 0.28, 0.24)
      const gap = Math.max(10, height * 0.03)
      const bottom: SplitBox = {
        ...top,
        x: Math.min(top.x + width * 0.04, width * 0.16),
        y: Math.min(top.y + top.h + gap, height * 0.74 - top.h)
      }
      return [
        pushIn(top, 'left', width, height, { mat: 'card', clip: 'rect', rotate: -4, delay: 0 }),
        pushIn(bottom, 'left', width, height, { mat: 'card', clip: 'rect', rotate: 5, delay: 1 }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-reel-top') {
      return [...showReel(showBox(width, height, pip, 0.09, 0.18, 0.3, 0.28), width, height, 3), showFace(width, height)]
    }
    if (layout === 'head-show-reel-mid') {
      return [...showReel(showBox(width, height, pip, 0.09, 0.28, 0.3, 0.3), width, height, 3), showFace(width, height)]
    }
    if (layout === 'head-show-reel-top4') {
      return [...showReel(showBox(width, height, pip, 0.09, 0.18, 0.3, 0.28), width, height, 4), showFace(width, height)]
    }
    if (layout === 'head-show-reel-wide') {
      return [...showReel(showBox(width, height, pip, 0.08, 0.28, 0.34, 0.22), width, height, 3), showFace(width, height)]
    }
    if (layout === 'head-show-reel-duo') {
      const top = showBox(width, height, pip, 0.09, 0.18, 0.3, 0.22)
      const mid: SplitBox = {
        ...top,
        y: Math.min(top.y + top.h + Math.max(10, height * 0.03), height * 0.5)
      }
      return [
        ...showReel(top, width, height, 2, {}, 0, 2),
        ...showReel(mid, width, height, 2, {}, 1, 2),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-trio' || layout === 'head-show-trio-top' || layout === 'head-show-trio-mid') {
      const first =
        layout === 'head-show-trio-mid'
          ? showBox(width, height, pip, 0.09, 0.24, 0.3, 0.15)
          : layout === 'head-show-trio-top'
            ? showBox(width, height, pip, 0.09, 0.17, 0.28, 0.14)
            : showBox(width, height, pip, 0.09, 0.18, 0.3, 0.16)
      return [
        ...showColumn(first, width, height, 3, 0.03).map((box, index) =>
          pushIn(box, 'left', width, height, { mat: 'card', clip: 'rect', delay: index })
        ),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-trio-fan') {
      const base = showBox(width, height, pip, 0.09, 0.22, 0.28, 0.36)
      return [
        pushIn({ ...base, x: base.x }, 'left', width, height, { mat: 'card', clip: 'rect', rotate: -8, delay: 0 }),
        pushIn({ ...base, x: Math.min(base.x + width * 0.02, width * 0.14) }, 'left', width, height, {
          mat: 'card',
          clip: 'rect',
          rotate: 0,
          delay: 1
        }),
        pushIn({ ...base, x: Math.min(base.x + width * 0.04, width * 0.16) }, 'left', width, height, {
          mat: 'card',
          clip: 'rect',
          rotate: 7,
          delay: 2
        }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-trio-tilt') {
      const first = showBox(width, height, pip, 0.08, 0.18, 0.28, 0.16)
      const tilts = [-6, 3, -4]
      return [
        ...showColumn(first, width, height, 3, 0.035).map((box, index) =>
          pushIn(box, 'left', width, height, { mat: 'card', clip: 'rect', rotate: tilts[index], delay: index })
        ),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-north-card') {
      return [
        pushIn(showBandBox(width, height, pip, 0.12, 0.14, 0.32, 0.24, 'top'), 'up', width, height, {
          mat: 'card',
          clip: 'rect'
        }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-north-wide') {
      return [
        pushIn(showBandBox(width, height, pip, 0.1, 0.15, 0.38, 0.2, 'top'), 'up', width, height, {
          mat: 'card',
          clip: 'rect'
        }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-north-duo') {
      const first = showBandBox(width, height, pip, 0.1, 0.14, 0.28, 0.22, 'top')
      return [
        ...showRow(first, width, height, 2, 0).map((box, index) =>
          pushIn(box, 'up', width, height, { mat: 'card', clip: 'rect', delay: index })
        ),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-north-reel') {
      return [
        ...showReel(showBandBox(width, height, pip, 0.12, 0.14, 0.32, 0.24, 'top'), width, height, 3, {}, 0, 1, 'up'),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-north-trio') {
      const first = showBandBox(width, height, pip, 0.1, 0.14, 0.22, 0.2, 'top')
      return [
        ...showRow(first, width, height, 3, 0).map((box, index) =>
          pushIn(box, 'up', width, height, { mat: 'card', clip: 'rect', delay: index })
        ),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-north-offset') {
      const first = showBandBox(width, height, pip, 0.1, 0.13, 0.22, 0.2, 'top')
      return [
        ...showRow(first, width, height, 3, 0.018).map((box, index) =>
          pushIn(box, 'up', width, height, { mat: 'card', clip: 'rect', rotate: index === 1 ? 3 : -3, delay: index })
        ),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-south-card') {
      return [
        pushIn(showBandBox(width, height, pip, 0.12, 0.62, 0.32, 0.22, 'bottom'), 'down', width, height, {
          mat: 'card',
          clip: 'rect'
        }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-south-wide') {
      return [
        pushIn(showBandBox(width, height, pip, 0.1, 0.64, 0.38, 0.18, 'bottom'), 'down', width, height, {
          mat: 'card',
          clip: 'rect'
        }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-south-duo') {
      const first = showBandBox(width, height, pip, 0.1, 0.62, 0.28, 0.2, 'bottom')
      return [
        ...showRow(first, width, height, 2, 0).map((box, index) =>
          pushIn(box, 'down', width, height, { mat: 'card', clip: 'rect', delay: index })
        ),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-south-reel') {
      return [
        ...showReel(showBandBox(width, height, pip, 0.12, 0.62, 0.32, 0.22, 'bottom'), width, height, 3, {}, 0, 1, 'down'),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-south-trio') {
      const first = showBandBox(width, height, pip, 0.1, 0.62, 0.22, 0.2, 'bottom')
      return [
        ...showRow(first, width, height, 3, 0).map((box, index) =>
          pushIn(box, 'down', width, height, { mat: 'card', clip: 'rect', delay: index })
        ),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-south-offset') {
      const first = showBandBox(width, height, pip, 0.1, 0.6, 0.22, 0.2, 'bottom')
      return [
        ...showRow(first, width, height, 3, 0.016).map((box, index) =>
          pushIn(box, 'down', width, height, { mat: 'card', clip: 'rect', rotate: index === 1 ? -3 : 3, delay: index })
        ),
        showFace(width, height)
      ]
    }
    // 固定几张卡的栏 / 角 / 网格：整组的位置和大小由 splitCells 里的 railGroup 统一处理
    const slot = (nx: number, ny: number, nw: number, nh: number, extra: Partial<SplitCell> = {}): SplitCell =>
      pushIn(
        { x: nx * width, y: ny * height, w: nw * width, h: nh * height },
        'left',
        width,
        height,
        { mat: 'card', ...extra }
      )
    if (layout === 'head-show-right-rail') {
      return [
        slot(0.68, 0.06, 0.28, 0.26, { clip: 'rect' }),
        slot(0.68, 0.37, 0.28, 0.26, { clip: 'rect' }),
        slot(0.68, 0.68, 0.28, 0.26, { clip: 'rect' }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-left-rail') {
      return [
        slot(0.04, 0.06, 0.28, 0.26, { clip: 'rect' }),
        slot(0.04, 0.37, 0.28, 0.26, { clip: 'rect' }),
        slot(0.04, 0.68, 0.28, 0.26, { clip: 'rect' }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-top-rail') {
      return [
        slot(0.04, 0.06, 0.28, 0.22, { clip: 'rect' }),
        slot(0.36, 0.06, 0.28, 0.22, { clip: 'rect' }),
        slot(0.68, 0.06, 0.28, 0.22, { clip: 'rect' }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-bottom-rail') {
      return [
        slot(0.04, 0.72, 0.28, 0.22, { clip: 'rect' }),
        slot(0.36, 0.72, 0.28, 0.22, { clip: 'rect' }),
        slot(0.68, 0.72, 0.28, 0.22, { clip: 'rect' }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-four-corners') {
      return [
        slot(0.04, 0.08, 0.26, 0.24, { clip: 'rect' }),
        slot(0.7, 0.08, 0.26, 0.24, { clip: 'rect' }),
        slot(0.04, 0.68, 0.26, 0.24, { clip: 'rect' }),
        slot(0.7, 0.68, 0.26, 0.24, { clip: 'rect' }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-diagonal3') {
      return [
        slot(0.05, 0.08, 0.26, 0.22, { clip: 'rect' }),
        slot(0.37, 0.39, 0.26, 0.22, { clip: 'rect' }),
        slot(0.69, 0.7, 0.26, 0.22, { clip: 'rect' }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-overlap-pair') {
      return [
        slot(0.06, 0.16, 0.42, 0.62, { rotate: -5, mat: 'polaroid' }),
        slot(0.44, 0.22, 0.44, 0.6, { rotate: 6, mat: 'polaroid' }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-l-shape') {
      return [
        slot(0.05, 0.08, 0.26, 0.4, { clip: 'rect' }),
        slot(0.05, 0.52, 0.26, 0.4, { clip: 'rect' }),
        slot(0.35, 0.72, 0.6, 0.2, { clip: 'rect' }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-hero3') {
      return [
        slot(0.05, 0.12, 0.4, 0.76, { clip: 'rect' }),
        slot(0.5, 0.18, 0.44, 0.3, { clip: 'rect' }),
        slot(0.5, 0.54, 0.44, 0.3, { clip: 'rect' }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-grid4') {
      return [
        slot(0.5, 0.1, 0.22, 0.36, { clip: 'rect' }),
        slot(0.74, 0.1, 0.22, 0.36, { clip: 'rect' }),
        slot(0.5, 0.52, 0.22, 0.36, { clip: 'rect' }),
        slot(0.74, 0.52, 0.22, 0.36, { clip: 'rect' }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-film-vertical') {
      return [
        slot(0.72, 0.06, 0.24, 0.26, { clip: 'rect' }),
        slot(0.72, 0.37, 0.24, 0.26, { clip: 'rect' }),
        slot(0.72, 0.68, 0.24, 0.26, { clip: 'rect' }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-fan3') {
      return [
        slot(0.05, 0.18, 0.32, 0.62, { rotate: -8, mat: 'polaroid' }),
        slot(0.35, 0.12, 0.32, 0.68, { rotate: 0, mat: 'polaroid' }),
        slot(0.65, 0.18, 0.32, 0.62, { rotate: 8, mat: 'polaroid' }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-polaroid3') {
      return [
        slot(0.06, 0.1, 0.3, 0.5, { rotate: -7, mat: 'polaroid' }),
        slot(0.36, 0.26, 0.3, 0.5, { rotate: 2, mat: 'polaroid' }),
        slot(0.64, 0.42, 0.3, 0.5, { rotate: 9, mat: 'polaroid' }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-push-left2') {
      return [
        slot(0.05, 0.14, 0.4, 0.32, { clip: 'rect' }),
        slot(0.05, 0.54, 0.4, 0.32, { clip: 'rect' }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-push-right2') {
      return [
        slot(0.55, 0.14, 0.4, 0.32, { clip: 'rect' }),
        slot(0.55, 0.54, 0.4, 0.32, { clip: 'rect' }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-push-up2') {
      return [
        slot(0.16, 0.62, 0.3, 0.32, { clip: 'rect' }),
        slot(0.54, 0.62, 0.3, 0.32, { clip: 'rect' }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-push-down2') {
      return [
        slot(0.16, 0.06, 0.3, 0.32, { clip: 'rect' }),
        slot(0.54, 0.06, 0.3, 0.32, { clip: 'rect' }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-center-badge') {
      return [slot(0.38, 0.06, 0.24, 0.24, { clip: 'circle' }), showFace(width, height)]
    }
    if (layout === 'head-show-ticker') {
      return [slot(0.08, 0.78, 0.84, 0.16, { clip: 'rect' }), showFace(width, height)]
    }
    if (layout === 'head-show-tri-band') {
      return [
        slot(0.1, 0.1, 0.8, 0.2, { clip: 'rect' }),
        slot(0.1, 0.4, 0.8, 0.2, { clip: 'rect' }),
        slot(0.1, 0.7, 0.8, 0.2, { clip: 'rect' }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-stack-right') {
      return [
        slot(0.66, 0.14, 0.3, 0.4, { rotate: -4, mat: 'card' }),
        slot(0.6, 0.3, 0.3, 0.4, { rotate: 3, mat: 'card' }),
        slot(0.66, 0.46, 0.3, 0.4, { rotate: 7, mat: 'card' }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-quad-grid') {
      return [
        slot(0.06, 0.08, 0.2, 0.3, { clip: 'rect' }),
        slot(0.28, 0.08, 0.2, 0.3, { clip: 'rect' }),
        slot(0.06, 0.42, 0.2, 0.3, { clip: 'rect' }),
        slot(0.28, 0.42, 0.2, 0.3, { clip: 'rect' }),
        showFace(width, height)
      ]
    }
    if (layout === 'head-show-duo-halves') {
      return [
        slot(0.04, 0.3, 0.36, 0.4, { clip: 'rect' }),
        slot(0.6, 0.3, 0.36, 0.4, { clip: 'rect' }),
        showFace(width, height)
      ]
    }
  }

  if (layout === 'head-rect-br' || layout === 'head-rect-bl' || layout === 'head-rect-tr') {
    return [full(), { ...plate({ aspect: 1.2, clip: 'rect' }), mat: 'card' }]
  }
  if (layout === 'head-capsule') {
    return [full(), plate({ clip: 'capsule', aspect: 1.55 })]
  }
  if (layout === 'head-capsule-left') {
    return [
      ...pack(
        [
          { x: 0.36, y: 0.04, w: 0.6, h: 0.44, mat: 'card' },
          { x: 0.36, y: 0.52, w: 0.6, h: 0.44, mat: 'card' }
        ],
        width,
        height
      ),
      plate({ clip: 'capsule', aspect: 2.1 })
    ]
  }
  if (layout === 'head-diamond') {
    return [full(), plate({ clip: 'diamond', aspect: 1 })]
  }
  if (layout === 'head-hex') {
    return [full(), plate({ clip: 'hex', aspect: 1 })]
  }
  if (layout === 'head-oval') {
    // 头像高度：相对默认 0.28 的倍数（原来椭圆的高恒等于宽 × 0.82 / 1.15，「头像高度」拖了不动）
    const tall = clamp((pip?.h ?? 0.28) / 0.28, 0.3, 3)
    return [full(), { ...face(), w: face().w * 1.15, h: face().h * 0.82 * tall }]
  }
  if (layout === 'head-arch-win') {
    return [
      ...pack([{ x: 0.46, y: 0.06, w: 0.5, h: 0.88 }], width, height),
      plate({ clip: 'arch', aspect: 1.45 })
    ]
  }
  if (layout === 'head-square') {
    return [full(), { ...plate({ clip: 'rect', aspect: 1 }), mat: 'card' }]
  }
  if (layout === 'head-fade-bottom') {
    return [
      full(),
      { x: 0, y: height * (1 - ratio - 0.08), w: width, h: height * (ratio + 0.08), role: 'face', fade: 'top' }
    ]
  }
  if (layout === 'head-fade-top') {
    return [full(), { x: 0, y: 0, w: width, h: height * (ratio + 0.08), role: 'face', fade: 'bottom' }]
  }
  if (layout === 'head-fade-left') {
    return [full(), { x: 0, y: 0, w: width * (ratio + 0.08), h: height, role: 'face', fade: 'right' }]
  }
  if (layout === 'head-fade-right') {
    return [
      full(),
      { x: width * (1 - ratio - 0.08), y: 0, w: width * (ratio + 0.08), h: height, role: 'face', fade: 'left' }
    ]
  }
  if (layout === 'head-fade-radial') {
    // 头像大小：相对默认 0.64 的倍数（原来柔化圆恒为短边 × 0.72，「头像大小」拖了不动）
    const grow = clamp((pip?.w ?? 0.64) / 0.64, 0.3, 2.2)
    const dim = Math.min(width, height) * 0.72 * grow
    return [full(), { ...face(), fade: 'radial', w: dim, h: dim }]
  }
  if (layout === 'head-grad-split') {
    const seam = 0.08
    return [
      { x: 0, y: 0, w: width, h: height * (1 - ratio + seam) },
      {
        x: 0,
        y: height * (1 - ratio - seam),
        w: width,
        h: height * (ratio + seam),
        role: 'face',
        fade: 'top'
      }
    ]
  }
  if (layout === 'head-grad-side') {
    const seam = 0.08
    return [
      { x: width * (ratio - seam), y: 0, w: width * (1 - ratio + seam), h: height },
      { x: 0, y: 0, w: width * (ratio + seam), h: height, role: 'face', fade: 'right' }
    ]
  }
  if (layout === 'head-soft-circle') {
    return [full(), { ...face(), fade: 'radial' }]
  }
  if (layout === 'head-slide-down') {
    const matH = height * (1 - ratio)
    const faceH = height * ratio
    return [
      move({ x: 0, y: 0, w: width, h: matH }, { x: 0, y: -matH, w: width, h: matH }),
      move({ x: 0, y: matH, w: width, h: faceH }, { x: 0, y: 0, w: width, h: height }, { role: 'face' })
    ]
  }
  if (layout === 'head-slide-up') {
    const faceH = height * ratio
    const matH = height * (1 - ratio)
    return [
      move({ x: 0, y: faceH, w: width, h: matH }, { x: 0, y: height, w: width, h: matH }),
      move({ x: 0, y: 0, w: width, h: faceH }, { x: 0, y: 0, w: width, h: height }, { role: 'face' })
    ]
  }
  if (layout === 'head-slide-left') {
    const faceW = width * ratio
    const matW = width * (1 - ratio)
    return [
      move({ x: faceW, y: 0, w: matW, h: height }, { x: width, y: 0, w: matW, h: height }),
      move({ x: 0, y: 0, w: faceW, h: height }, { x: 0, y: 0, w: width, h: height }, { role: 'face' })
    ]
  }
  if (layout === 'head-slide-right') {
    const matW = width * (1 - ratio)
    const faceW = width * ratio
    return [
      move({ x: 0, y: 0, w: matW, h: height }, { x: -matW, y: 0, w: matW, h: height }),
      move({ x: matW, y: 0, w: faceW, h: height }, { x: 0, y: 0, w: width, h: height }, { role: 'face' })
    ]
  }
  if (layout === 'head-push-down') {
    const matH = height * (1 - ratio)
    return [
      move({ x: 0, y: 0, w: width, h: matH }, { x: 0, y: -matH, w: width, h: matH }),
      move({ x: 0, y: matH, w: width, h: height }, { x: 0, y: 0, w: width, h: height }, { role: 'face' })
    ]
  }
  if (layout === 'head-push-left') {
    const faceW = width * ratio
    const matW = width * (1 - ratio)
    return [
      move({ x: faceW, y: 0, w: matW, h: height }, { x: width, y: 0, w: matW, h: height }),
      /**
       * 人物从整屏往左让出右边那一块（和「左侧插素材」对称）。原来起点 / 终点写反了：
       * 人物从右移 matW 的位置往回走到整屏，入场第一帧左边露一条黑，停稳后人物也没让位。
       */
      move({ x: -matW, y: 0, w: width, h: height }, { x: 0, y: 0, w: width, h: height }, { role: 'face' })
    ]
  }
  if (layout === 'head-push-right') {
    const matW = width * (1 - ratio)
    return [
      move({ x: 0, y: 0, w: matW, h: height }, { x: -matW, y: 0, w: matW, h: height }),
      move({ x: matW, y: 0, w: width, h: height }, { x: 0, y: 0, w: width, h: height }, { role: 'face' })
    ]
  }
  /**
   * 顶栏 / 侧栏 / 底栏 / 顶条 / 对滑这几个：「人物占比」= 人物那一块占画面的比例（默认就是原来写死的比例）。
   * 按「和默认差多少」去挪原来的常数，默认值下每个数都和原来一模一样。
   */
  const barShift = (def: number): number => clamp(extras?.ratio ?? def, 0.1, 0.9) - def
  if (layout === 'head-cover-top') {
    const bar = height * (0.34 - barShift(0.66))
    return [
      move({ x: 0, y: 0, w: width, h: bar }, { x: 0, y: -bar, w: width, h: bar }),
      move({ x: 0, y: bar, w: width, h: height - bar }, { x: 0, y: 0, w: width, h: height }, { role: 'face' })
    ]
  }
  if (layout === 'head-cover-side') {
    const side = width * (0.32 - barShift(0.68))
    return [
      move({ x: width - side, y: 0, w: side, h: height }, { x: width, y: 0, w: side, h: height }),
      move({ x: 0, y: 0, w: width - side, h: height }, { x: 0, y: 0, w: width, h: height }, { role: 'face' })
    ]
  }
  if (layout === 'head-dock-bottom') {
    const bar = height * (0.3 + barShift(0.3))
    // 头像大小 = 人物胶囊条的宽（默认 0.84，水平居中）
    const dw = clamp(pip?.w ?? 0.84, 0.3, 1) - 0.84
    const faceW = width * (0.84 + dw)
    return [
      move({ x: 0, y: 0, w: width, h: height - bar }, { x: 0, y: -height + bar, w: width, h: height - bar }),
      move(
        { x: width * (0.08 - dw / 2), y: height - bar, w: faceW, h: bar * 0.92 },
        { x: 0, y: 0, w: width, h: height },
        { role: 'face', clip: 'capsule' }
      )
    ]
  }
  if (layout === 'head-dock-left') {
    const side = width * (0.3 + barShift(0.3))
    // 头像高度 = 人物胶囊条的高（默认 0.76，垂直居中）
    const dh = clamp(pip?.h ?? 0.76, 0.3, 1) - 0.76
    return [
      move({ x: side, y: 0, w: width - side, h: height }, { x: width, y: 0, w: width - side, h: height }),
      move(
        { x: width * 0.03, y: height * (0.12 - dh / 2), w: side * 0.9, h: height * (0.76 + dh) },
        { x: 0, y: 0, w: width, h: height },
        { role: 'face', clip: 'capsule' }
      )
    ]
  }
  if (layout === 'head-rise-plate') {
    const cardA = { x: width * 0.08, y: height * 0.05, w: width * 0.84, h: height * 0.36 }
    const cardB = { x: width * 0.52, y: height * 0.46, w: width * 0.42, h: height * 0.48 }
    return [
      move(cardA, { ...cardA, y: -cardA.h }, { mat: 'card' }),
      move(cardB, { ...cardB, x: width }, { mat: 'card' }),
      { ...face(), solid: true }
    ]
  }
  if (layout === 'head-peek-in') {
    const pipFace = face()
    return [
      { ...full(), solid: true },
      move(pipFace, { ...pipFace, x: width }, { role: 'face', clip: 'circle' })
    ]
  }
  if (layout === 'head-wipe-up') {
    const matH = height * (1 - ratio)
    return [
      move({ x: 0, y: 0, w: width, h: matH }, { x: 0, y: -matH, w: width, h: matH }),
      move({ x: 0, y: matH, w: width, h: height * ratio }, { x: 0, y: 0, w: width, h: height }, { role: 'face' })
    ]
  }
  if (layout === 'head-insert-bar') {
    const bar = height * (0.22 - barShift(0.78))
    return [
      move({ x: 0, y: 0, w: width, h: bar }, { x: 0, y: -bar, w: width, h: bar }),
      move({ x: 0, y: bar, w: width, h: height - bar }, { x: 0, y: 0, w: width, h: height }, { role: 'face' })
    ]
  }
  if (layout === 'head-swap-v') {
    const d = barShift(0.5)
    const top = height * (0.5 - d)
    const low = height * (0.5 + d)
    return [
      move({ x: 0, y: 0, w: width, h: top }, { x: 0, y: -top, w: width, h: top }),
      move({ x: 0, y: top, w: width, h: low }, { x: 0, y: height, w: width, h: low }, { role: 'face' })
    ]
  }

  const box = (x: number, y: number, w: number, h: number): SplitBox => ({
    x: x * width,
    y: y * height,
    w: w * width,
    h: h * height
  })
  const stayFace = (x: number, y: number, w: number, h: number, extra: Partial<SplitCell> = {}): SplitCell => ({
    ...box(x, y, w, h),
    role: 'face',
    solid: true,
    ...extra
  })
  const named = (
    mx: number,
    my: number,
    mw: number,
    mh: number,
    cx: number,
    cy: number,
    cw: number,
    ch: number,
    dir: PushDir,
    delay: number,
    extra: Partial<SplitCell> = {}
  ): SplitCell =>
    pushIn(box(mx, my, mw, mh), dir, width, height, {
      delay,
      caption: box(cx, cy, cw, ch),
      ...extra
    })
  const turn = (
    mx: number,
    my: number,
    mw: number,
    mh: number,
    cx: number,
    cy: number,
    cw: number,
    ch: number,
    enter: PushDir,
    count: number,
    extra: Partial<SplitCell> = {}
  ): SplitCell[] => {
    const to = box(mx, my, mw, mh)
    const cap = box(cx, cy, cw, ch)
    const exit: PushDir = enter === 'left' ? 'right' : enter === 'right' ? 'left' : enter === 'up' ? 'down' : 'up'
    return Array.from({ length: count }, (_, index) =>
      pushIn(to, enter, width, height, {
        delay: index,
        caption: cap,
        away: offscreen(to, exit, width, height),
        ...extra
      })
    )
  }

  if (layout === 'head-multi-top3') {
    return [
      named(0.02, 0.02, 0.3, 0.34, 0.02, 0.38, 0.3, 0.14, 'up', 0),
      named(0.35, 0.02, 0.3, 0.34, 0.35, 0.38, 0.3, 0.14, 'up', 1),
      named(0.68, 0.02, 0.3, 0.34, 0.68, 0.38, 0.3, 0.14, 'up', 2),
      stayFace(0, 0.56, 1, 0.44)
    ]
  }
  if (layout === 'head-multi-film') {
    return [
      named(0.34, 0.02, 0.64, 0.17, 0.02, 0.02, 0.3, 0.17, 'left', 0),
      named(0.34, 0.21, 0.64, 0.17, 0.02, 0.21, 0.3, 0.17, 'right', 1),
      named(0.34, 0.4, 0.64, 0.17, 0.02, 0.4, 0.3, 0.17, 'left', 2),
      stayFace(0, 0.6, 1, 0.4)
    ]
  }
  if (layout === 'head-multi-side3') {
    return [
      named(0.62, 0.02, 0.36, 0.3, 0.36, 0.02, 0.24, 0.3, 'right', 0),
      named(0.62, 0.35, 0.36, 0.3, 0.36, 0.35, 0.24, 0.3, 'right', 1),
      named(0.62, 0.68, 0.36, 0.3, 0.36, 0.68, 0.24, 0.3, 'right', 2),
      stayFace(0, 0, 0.34, 1)
    ]
  }
  if (layout === 'head-multi-left3') {
    return [
      named(0.02, 0.02, 0.36, 0.3, 0.4, 0.02, 0.24, 0.3, 'left', 0),
      named(0.02, 0.35, 0.36, 0.3, 0.4, 0.35, 0.24, 0.3, 'left', 1),
      named(0.02, 0.68, 0.36, 0.3, 0.4, 0.68, 0.24, 0.3, 'left', 2),
      stayFace(0.66, 0, 0.34, 1)
    ]
  }
  if (layout === 'head-multi-down3') {
    return [
      named(0.02, 0.64, 0.3, 0.34, 0.02, 0.48, 0.3, 0.14, 'down', 0),
      named(0.35, 0.64, 0.3, 0.34, 0.35, 0.48, 0.3, 0.14, 'down', 1),
      named(0.68, 0.64, 0.3, 0.34, 0.68, 0.48, 0.3, 0.14, 'down', 2),
      stayFace(0, 0, 1, 0.46)
    ]
  }
  if (layout === 'head-multi-cols') {
    return [
      named(0.02, 0.02, 0.3, 0.48, 0.02, 0.52, 0.3, 0.14, 'up', 0),
      named(0.35, 0.02, 0.3, 0.48, 0.35, 0.52, 0.3, 0.14, 'up', 1),
      named(0.68, 0.02, 0.3, 0.48, 0.68, 0.52, 0.3, 0.14, 'up', 2),
      stayFace(0.18, 0.7, 0.64, 0.28, { clip: 'capsule' })
    ]
  }
  if (layout === 'head-multi-mag') {
    return [
      named(0.42, 0.03, 0.34, 0.36, 0.78, 0.03, 0.2, 0.36, 'tr', 0),
      named(0.42, 0.42, 0.34, 0.26, 0.78, 0.42, 0.2, 0.26, 'right', 1),
      named(0.42, 0.71, 0.34, 0.26, 0.78, 0.71, 0.2, 0.26, 'br', 2),
      stayFace(0.03, 0.18, 0.36, 0.64, { clip: 'circle' })
    ]
  }
  if (layout === 'head-multi-stair') {
    return [
      named(0.5, 0.04, 0.46, 0.26, 0.38, 0.04, 0.11, 0.26, 'right', 0, { mat: 'card' }),
      named(0.58, 0.34, 0.4, 0.28, 0.46, 0.34, 0.11, 0.28, 'right', 1, { mat: 'card' }),
      named(0.5, 0.66, 0.48, 0.3, 0.38, 0.66, 0.11, 0.3, 'right', 2, { mat: 'card' }),
      stayFace(0.02, 0.22, 0.34, 0.56, { clip: 'circle' })
    ]
  }
  if (layout === 'head-multi-fan') {
    return [
      named(0.42, 0.06, 0.2, 0.7, 0.42, 0.78, 0.2, 0.18, 'right', 0, { mat: 'card' }),
      named(0.64, 0.1, 0.16, 0.66, 0.64, 0.78, 0.16, 0.18, 'right', 1, { mat: 'card' }),
      named(0.82, 0.14, 0.16, 0.62, 0.82, 0.78, 0.16, 0.18, 'right', 2, { mat: 'card' }),
      stayFace(0.03, 0.22, 0.34, 0.56, { clip: 'circle' })
    ]
  }
  if (layout === 'head-multi-quad') {
    return [
      named(0.03, 0.03, 0.24, 0.26, 0.03, 0.3, 0.24, 0.12, 'tl', 0, { mat: 'card' }),
      named(0.73, 0.03, 0.24, 0.26, 0.73, 0.3, 0.24, 0.12, 'tr', 1, { mat: 'card' }),
      named(0.03, 0.62, 0.24, 0.24, 0.03, 0.87, 0.24, 0.11, 'bl', 2, { mat: 'card' }),
      named(0.73, 0.62, 0.24, 0.24, 0.73, 0.87, 0.24, 0.11, 'br', 3, { mat: 'card' }),
      stayFace(0.3, 0.22, 0.4, 0.56, { clip: 'circle' })
    ]
  }
  if (layout === 'head-multi-around') {
    return [
      named(0.28, 0.02, 0.44, 0.16, 0.74, 0.02, 0.24, 0.16, 'up', 0),
      named(0.8, 0.28, 0.18, 0.44, 0.8, 0.74, 0.18, 0.16, 'right', 1),
      named(0.28, 0.82, 0.44, 0.16, 0.02, 0.82, 0.24, 0.16, 'down', 2),
      named(0.02, 0.28, 0.18, 0.44, 0.02, 0.1, 0.18, 0.16, 'left', 3),
      stayFace(0.28, 0.26, 0.44, 0.48, { clip: 'circle' })
    ]
  }
  if (layout === 'head-multi-cards') {
    return [
      named(0.04, 0.04, 0.3, 0.4, 0.04, 0.46, 0.3, 0.12, 'tl', 0),
      named(0.36, 0.04, 0.3, 0.4, 0.36, 0.46, 0.3, 0.12, 'up', 1),
      named(0.04, 0.6, 0.3, 0.28, 0.36, 0.6, 0.26, 0.28, 'left', 2),
      stayFace(0.66, 0.52, 0.32, 0.42, { clip: 'circle' })
    ]
  }
  if (layout === 'head-multi-l') {
    return [
      named(0.34, 0.02, 0.64, 0.28, 0.02, 0.02, 0.3, 0.28, 'up', 0),
      named(0.02, 0.34, 0.3, 0.64, 0.34, 0.34, 0.24, 0.28, 'left', 1),
      named(0.34, 0.34, 0.28, 0.28, 0.34, 0.64, 0.28, 0.14, 'right', 2),
      stayFace(0.64, 0.52, 0.34, 0.46, { clip: 'circle' })
    ]
  }
  if (layout === 'head-multi-duo-top') {
    return [
      named(0.02, 0.02, 0.47, 0.36, 0.02, 0.4, 0.47, 0.14, 'tl', 0),
      named(0.51, 0.02, 0.47, 0.36, 0.51, 0.4, 0.47, 0.14, 'tr', 1),
      stayFace(0, 0.58, 1, 0.42)
    ]
  }
  if (layout === 'head-multi-duo-side') {
    return [
      named(0.02, 0.02, 0.28, 0.7, 0.02, 0.74, 0.28, 0.24, 'left', 0),
      named(0.7, 0.02, 0.28, 0.7, 0.7, 0.74, 0.28, 0.24, 'right', 1),
      stayFace(0.34, 0.1, 0.32, 0.8)
    ]
  }
  if (layout === 'head-multi-corners') {
    return [
      named(0.02, 0.02, 0.36, 0.28, 0.4, 0.02, 0.18, 0.28, 'tl', 0),
      named(0.62, 0.02, 0.36, 0.28, 0.62, 0.32, 0.36, 0.1, 'tr', 1),
      named(0.02, 0.42, 0.28, 0.56, 0.02, 0.32, 0.28, 0.08, 'left', 2),
      stayFace(0.36, 0.44, 0.62, 0.54)
    ]
  }
  if (layout === 'head-multi-mosaic') {
    return [
      named(0.4, 0.03, 0.36, 0.3, 0.78, 0.03, 0.2, 0.3, 'right', 0),
      named(0.4, 0.36, 0.28, 0.28, 0.4, 0.66, 0.28, 0.12, 'right', 1),
      named(0.7, 0.36, 0.28, 0.28, 0.7, 0.66, 0.28, 0.12, 'right', 2),
      stayFace(0.02, 0.03, 0.36, 0.94)
    ]
  }
  if (layout === 'head-multi-ribbon') {
    return [
      named(0.32, 0.03, 0.68, 0.18, 0.02, 0.03, 0.28, 0.18, 'left', 0),
      named(0.32, 0.24, 0.66, 0.2, 0.02, 0.24, 0.28, 0.2, 'right', 1),
      named(0.32, 0.47, 0.68, 0.16, 0.02, 0.47, 0.28, 0.16, 'left', 2),
      stayFace(0.12, 0.68, 0.76, 0.3, { clip: 'capsule' })
    ]
  }
  if (layout === 'head-multi-shelf') {
    return [
      named(0.03, 0.03, 0.46, 0.32, 0.03, 0.36, 0.46, 0.12, 'up', 0),
      named(0.51, 0.03, 0.46, 0.32, 0.51, 0.36, 0.46, 0.12, 'up', 1),
      named(0.03, 0.52, 0.3, 0.32, 0.03, 0.86, 0.3, 0.12, 'left', 2),
      stayFace(0.36, 0.52, 0.61, 0.46)
    ]
  }
  if (layout === 'head-multi-tiles') {
    return [
      named(0.01, 0.02, 0.24, 0.36, 0.01, 0.4, 0.24, 0.14, 'up', 0),
      named(0.26, 0.02, 0.24, 0.36, 0.26, 0.4, 0.24, 0.14, 'up', 1),
      named(0.5, 0.02, 0.24, 0.36, 0.5, 0.4, 0.24, 0.14, 'up', 2),
      named(0.75, 0.02, 0.24, 0.36, 0.75, 0.4, 0.24, 0.14, 'up', 3),
      stayFace(0, 0.58, 1, 0.42)
    ]
  }
  if (layout === 'head-multi-diag') {
    return [
      named(0.03, 0.03, 0.46, 0.32, 0.03, 0.36, 0.46, 0.12, 'tl', 0),
      named(0.51, 0.03, 0.46, 0.32, 0.51, 0.36, 0.46, 0.12, 'tr', 1),
      named(0.03, 0.52, 0.46, 0.32, 0.03, 0.86, 0.46, 0.12, 'bl', 2),
      stayFace(0.52, 0.52, 0.45, 0.46)
    ]
  }
  if (layout === 'head-multi-pile') {
    return [
      named(0.04, 0.04, 0.3, 0.42, 0.04, 0.48, 0.3, 0.12, 'up', 0),
      named(0.36, 0.08, 0.3, 0.38, 0.36, 0.48, 0.3, 0.12, 'up', 1),
      named(0.68, 0.04, 0.3, 0.42, 0.68, 0.48, 0.3, 0.12, 'up', 2),
      stayFace(0.18, 0.64, 0.64, 0.32, { clip: 'capsule' })
    ]
  }
  if (layout === 'head-multi-strips') {
    return [
      named(0.02, 0.02, 0.18, 0.72, 0.02, 0.76, 0.18, 0.22, 'up', 0),
      named(0.22, 0.02, 0.18, 0.72, 0.22, 0.76, 0.18, 0.22, 'down', 1),
      named(0.42, 0.02, 0.18, 0.72, 0.42, 0.76, 0.18, 0.22, 'up', 2),
      stayFace(0.64, 0.12, 0.34, 0.6, { clip: 'circle' })
    ]
  }
  if (layout === 'head-multi-orbit-in') {
    return [
      named(0.06, 0.08, 0.22, 0.22, 0.06, 0.32, 0.22, 0.14, 'tl', 0, { clip: 'circle' }),
      named(0.72, 0.06, 0.22, 0.22, 0.72, 0.3, 0.22, 0.14, 'tr', 1, { clip: 'circle' }),
      named(0.06, 0.7, 0.22, 0.22, 0.3, 0.78, 0.22, 0.16, 'bl', 2, { clip: 'circle' }),
      stayFace(0.36, 0.3, 0.4, 0.5, { clip: 'circle' })
    ]
  }
  if (layout === 'head-named-rows') {
    return [
      named(0.36, 0.02, 0.62, 0.2, 0.02, 0.02, 0.32, 0.2, 'right', 0),
      named(0.36, 0.24, 0.62, 0.2, 0.02, 0.24, 0.32, 0.2, 'right', 1),
      named(0.36, 0.46, 0.62, 0.2, 0.02, 0.46, 0.32, 0.2, 'right', 2),
      stayFace(0, 0.7, 1, 0.3)
    ]
  }
  if (layout === 'head-named-stack') {
    return [
      named(0.4, 0.03, 0.28, 0.28, 0.7, 0.03, 0.28, 0.28, 'right', 0),
      named(0.4, 0.34, 0.28, 0.28, 0.7, 0.34, 0.28, 0.28, 'right', 1),
      named(0.4, 0.65, 0.28, 0.28, 0.7, 0.65, 0.28, 0.28, 'right', 2),
      stayFace(0.02, 0.16, 0.34, 0.68, { clip: 'circle' })
    ]
  }
  if (layout === 'head-named-board') {
    return [
      named(0.02, 0.02, 0.3, 0.36, 0.64, 0.02, 0.34, 0.18, 'up', 0),
      named(0.33, 0.02, 0.3, 0.36, 0.64, 0.22, 0.34, 0.16, 'up', 1),
      named(0.02, 0.4, 0.3, 0.26, 0.64, 0.4, 0.34, 0.26, 'left', 2),
      stayFace(0.34, 0.68, 0.32, 0.3, { clip: 'circle' })
    ]
  }
  if (layout === 'head-named-poster') {
    return [
      named(0.02, 0.04, 0.22, 0.28, 0.5, 0.04, 0.48, 0.18, 'left', 0),
      named(0.02, 0.34, 0.22, 0.28, 0.5, 0.24, 0.48, 0.18, 'left', 1),
      named(0.26, 0.04, 0.22, 0.58, 0.5, 0.44, 0.48, 0.18, 'up', 2),
      stayFace(0.18, 0.68, 0.64, 0.3, { clip: 'capsule' })
    ]
  }
  if (layout === 'head-named-list') {
    return [
      named(0.72, 0.04, 0.26, 0.22, 0.36, 0.04, 0.34, 0.22, 'right', 0),
      named(0.72, 0.29, 0.26, 0.22, 0.36, 0.29, 0.34, 0.22, 'right', 1),
      named(0.72, 0.54, 0.26, 0.22, 0.36, 0.54, 0.34, 0.22, 'right', 2),
      stayFace(0.03, 0.22, 0.3, 0.56, { clip: 'circle' })
    ]
  }
  if (layout === 'head-named-banner') {
    return [
      named(0.02, 0.22, 0.3, 0.34, 0.02, 0.02, 0.3, 0.18, 'up', 0),
      named(0.35, 0.22, 0.3, 0.34, 0.35, 0.02, 0.3, 0.18, 'up', 1),
      named(0.68, 0.22, 0.3, 0.34, 0.68, 0.02, 0.3, 0.18, 'up', 2),
      stayFace(0, 0.6, 1, 0.4)
    ]
  }
  if (layout === 'head-named-aside') {
    return [
      named(0.02, 0.02, 0.28, 0.3, 0.32, 0.02, 0.66, 0.3, 'left', 0),
      named(0.02, 0.34, 0.28, 0.3, 0.32, 0.34, 0.66, 0.3, 'left', 1),
      named(0.02, 0.66, 0.28, 0.32, 0.32, 0.66, 0.34, 0.32, 'left', 2),
      stayFace(0.68, 0.66, 0.3, 0.32, { clip: 'circle' })
    ]
  }
  if (layout === 'head-named-strip') {
    return [
      named(0.02, 0.02, 0.3, 0.42, 0.02, 0.46, 0.3, 0.16, 'up', 0),
      named(0.35, 0.02, 0.3, 0.42, 0.35, 0.46, 0.3, 0.16, 'up', 1),
      named(0.68, 0.02, 0.3, 0.42, 0.68, 0.46, 0.3, 0.16, 'up', 2),
      stayFace(0.2, 0.66, 0.6, 0.32, { clip: 'capsule' })
    ]
  }
  if (layout === 'head-named-quote') {
    return [
      named(0.02, 0.58, 0.3, 0.38, 0.02, 0.04, 0.46, 0.5, 'up', 0),
      named(0.35, 0.58, 0.3, 0.38, 0.52, 0.04, 0.46, 0.24, 'up', 1),
      named(0.68, 0.58, 0.3, 0.38, 0.52, 0.3, 0.46, 0.24, 'up', 2),
      stayFace(0.36, 0.58, 0.28, 0.38, { clip: 'circle' })
    ]
  }
  if (layout === 'head-named-rail') {
    return [
      named(0.28, 0.02, 0.7, 0.22, 0.02, 0.02, 0.24, 0.22, 'right', 0),
      named(0.28, 0.26, 0.7, 0.22, 0.02, 0.26, 0.24, 0.22, 'right', 1),
      named(0.28, 0.5, 0.7, 0.22, 0.02, 0.5, 0.24, 0.22, 'right', 2),
      stayFace(0.22, 0.76, 0.56, 0.22, { clip: 'capsule' })
    ]
  }
  if (layout === 'head-march-rtl3') {
    return [
      named(0.02, 0.02, 0.3, 0.34, 0.02, 0.38, 0.3, 0.14, 'right', 0),
      named(0.35, 0.02, 0.3, 0.34, 0.35, 0.38, 0.3, 0.14, 'right', 1),
      named(0.68, 0.02, 0.3, 0.34, 0.68, 0.38, 0.3, 0.14, 'right', 2),
      stayFace(0, 0.56, 1, 0.44)
    ]
  }
  if (layout === 'head-march-rtl2') {
    return [
      named(0.02, 0.02, 0.47, 0.36, 0.02, 0.4, 0.47, 0.14, 'right', 0),
      named(0.51, 0.02, 0.47, 0.36, 0.51, 0.4, 0.47, 0.14, 'right', 1),
      stayFace(0, 0.58, 1, 0.42)
    ]
  }
  if (layout === 'head-march-rtl4') {
    return [
      named(0.01, 0.02, 0.23, 0.32, 0.01, 0.36, 0.23, 0.16, 'right', 0),
      named(0.26, 0.02, 0.23, 0.32, 0.26, 0.36, 0.23, 0.16, 'right', 1),
      named(0.51, 0.02, 0.23, 0.32, 0.51, 0.36, 0.23, 0.16, 'right', 2),
      named(0.76, 0.02, 0.23, 0.32, 0.76, 0.36, 0.23, 0.16, 'right', 3),
      stayFace(0, 0.56, 1, 0.44)
    ]
  }
  if (layout === 'head-march-rtl-rows') {
    return [
      named(0.32, 0.02, 0.66, 0.16, 0.02, 0.02, 0.28, 0.16, 'right', 0),
      named(0.32, 0.2, 0.66, 0.16, 0.02, 0.2, 0.28, 0.16, 'right', 1),
      named(0.32, 0.38, 0.66, 0.16, 0.02, 0.38, 0.28, 0.16, 'right', 2),
      stayFace(0, 0.58, 1, 0.42)
    ]
  }
  if (layout === 'head-march-rtl-hero') {
    return [
      named(0.02, 0.02, 0.48, 0.5, 0.02, 0.4, 0.48, 0.12, 'right', 0),
      named(0.52, 0.02, 0.46, 0.24, 0.52, 0.27, 0.46, 0.1, 'right', 1),
      named(0.52, 0.38, 0.46, 0.14, 0.52, 0.4, 0.46, 0.12, 'right', 2),
      stayFace(0, 0.56, 1, 0.44)
    ]
  }
  if (layout === 'head-march-rtl-tall') {
    return [
      named(0.02, 0.02, 0.3, 0.42, 0.02, 0.46, 0.3, 0.12, 'right', 0),
      named(0.35, 0.02, 0.3, 0.42, 0.35, 0.46, 0.3, 0.12, 'right', 1),
      named(0.68, 0.02, 0.3, 0.42, 0.68, 0.46, 0.3, 0.12, 'right', 2),
      stayFace(0, 0.62, 1, 0.38)
    ]
  }
  if (layout === 'head-march-rtl-low') {
    return [
      named(0.02, 0.02, 0.3, 0.22, 0.02, 0.26, 0.3, 0.12, 'right', 0),
      named(0.35, 0.02, 0.3, 0.22, 0.35, 0.26, 0.3, 0.12, 'right', 1),
      named(0.68, 0.02, 0.3, 0.22, 0.68, 0.26, 0.3, 0.12, 'right', 2),
      stayFace(0, 0.42, 1, 0.58)
    ]
  }
  if (layout === 'head-march-rtl-cards') {
    return [
      named(0.03, 0.03, 0.28, 0.36, 0.03, 0.41, 0.28, 0.13, 'right', 0, { mat: 'card' }),
      named(0.36, 0.03, 0.28, 0.36, 0.36, 0.41, 0.28, 0.13, 'right', 1, { mat: 'card' }),
      named(0.69, 0.03, 0.28, 0.36, 0.69, 0.41, 0.28, 0.13, 'right', 2, { mat: 'card' }),
      stayFace(0, 0.58, 1, 0.42)
    ]
  }
  if (layout === 'head-march-rtl-dots') {
    return [
      named(0.06, 0.04, 0.22, 0.32, 0.06, 0.38, 0.22, 0.14, 'right', 0, { clip: 'circle' }),
      named(0.39, 0.04, 0.22, 0.32, 0.39, 0.38, 0.22, 0.14, 'right', 1, { clip: 'circle' }),
      named(0.72, 0.04, 0.22, 0.32, 0.72, 0.38, 0.22, 0.14, 'right', 2, { clip: 'circle' }),
      stayFace(0, 0.56, 1, 0.44)
    ]
  }
  if (layout === 'head-march-ltr3') {
    return [
      named(0.02, 0.02, 0.3, 0.34, 0.02, 0.38, 0.3, 0.14, 'left', 2),
      named(0.35, 0.02, 0.3, 0.34, 0.35, 0.38, 0.3, 0.14, 'left', 1),
      named(0.68, 0.02, 0.3, 0.34, 0.68, 0.38, 0.3, 0.14, 'left', 0),
      stayFace(0, 0.56, 1, 0.44)
    ]
  }
  if (layout === 'head-march-rtl-gap') {
    return [
      named(0.03, 0.03, 0.26, 0.3, 0.03, 0.35, 0.26, 0.18, 'right', 0),
      named(0.37, 0.03, 0.26, 0.3, 0.37, 0.35, 0.26, 0.18, 'right', 1),
      named(0.71, 0.03, 0.26, 0.3, 0.71, 0.35, 0.26, 0.18, 'right', 2),
      stayFace(0, 0.58, 1, 0.42)
    ]
  }
  if (layout === 'head-turn-ltr') {
    return [...turn(0.02, 0.02, 0.96, 0.36, 0.02, 0.4, 0.96, 0.14, 'left', 3), stayFace(0, 0.56, 1, 0.44)]
  }
  if (layout === 'head-turn-ltr-wide') {
    return [...turn(0.02, 0.02, 0.96, 0.44, 0.02, 0.48, 0.96, 0.12, 'left', 3), stayFace(0, 0.62, 1, 0.38)]
  }
  if (layout === 'head-turn-ltr-low') {
    return [...turn(0.02, 0.02, 0.96, 0.24, 0.02, 0.28, 0.96, 0.12, 'left', 3), stayFace(0, 0.42, 1, 0.58)]
  }
  if (layout === 'head-turn-ltr-card') {
    return [
      ...turn(0.16, 0.03, 0.68, 0.36, 0.16, 0.41, 0.68, 0.13, 'left', 3, { mat: 'card' }),
      stayFace(0, 0.56, 1, 0.44)
    ]
  }
  if (layout === 'head-turn-ltr4') {
    return [...turn(0.02, 0.02, 0.96, 0.36, 0.02, 0.4, 0.96, 0.14, 'left', 4), stayFace(0, 0.56, 1, 0.44)]
  }
  if (layout === 'head-turn-rtl') {
    return [...turn(0.02, 0.02, 0.96, 0.36, 0.02, 0.4, 0.96, 0.14, 'right', 3), stayFace(0, 0.56, 1, 0.44)]
  }
  return null
}

function splitRand(a: number, b: number): number {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return n - Math.floor(n)
}

export function splitCells(
  layout: string,
  count: number,
  width: number,
  height: number,
  gap: number,
  pip?: { x: number; y: number; w: number; h: number },
  time = 0,
  extras?: { tilt?: number; ratio?: number; strips?: number; enter?: string; thumb?: boolean; group?: SplitRailGroup; values?: MotionValues }
): SplitCell[] {
  // 自定义分屏优先：格子由文档给出，后面的通用绘制（入场、裁形、淡边、标题）全部复用
  // values：效果参数（排版 / 分屏的「图片格」位移、缩放，见 splitRef.ts 的 adaptCells）
  const custom = customSplitLayout(layout)
  if (custom) return customSplitCells(custom, width, height, gap, extras?.values)
  const g = Math.max(0, gap)
  const innerW = Math.max(1, width - g * 2)
  const innerH = Math.max(1, height - g * 2)
  const halfW = (innerW - g) / 2
  const halfH = (innerH - g) / 2
  const thirdW = (innerW - g * 2) / 3
  const thirdH = (innerH - g * 2) / 3
  const resolved = layout === 'auto' ? autoLayout(count) : layout
  const geo = splitGeometryDefaults(resolved)
  /**
   * 智能分屏按路数换版式（两路斜分、三路斜条、四五路竖条…）：换出来的版式沿用原来写死的几何，
   * 它自己的倾斜 / 占比 / 分条数照旧只给斜分和斜条用（智能分屏的默认值和那几个版式不同，接上就变样了）。
   */
  const legacy = layout === 'auto'
  /** 缩略图按默认参数的样子画：传进来的间距只是按缩略图尺寸缩小的，不触发留缝 / 拼贴间距 / 圆角多边形 */
  const thumb = Boolean(extras?.thumb)
  const fresh = !legacy && !thumb
  const tilt = extras?.tilt ?? geo.tilt
  const ratio = extras?.ratio ?? geo.ratio
  const strips = Math.round(extras?.strips ?? geo.strips)
  /** 分条数：条格类版式在 2–16 条之间 */
  const stripCount = (fallback: number): number => (legacy ? fallback : clamp(strips, 2, 16))

  if (resolved === 'full') return [{ x: g, y: g, w: innerW, h: innerH }]
  // 规则网格的主格占比 / 分割线倾斜（默认值下走下面原来的格子，一个像素都不变）
  if (!legacy && RATIO_GRID_LAYOUTS.has(resolved) && (ratio !== geo.ratio || tilt !== 0)) {
    const out = ratioGrid(resolved, width, height, g, ratio, tilt, fresh)
    if (out) return out
  }
  // 随机卡点：多个素材逐一在画面随机位置弹出（可加旋转），适合音频卡点
  if (resolved === 'rand-pop' || resolved === 'rand-pop-face') {
    /**
     * `count` 是喂进来的**素材总路数**。
     *
     * `rand-pop-face` 末尾会多追加一个全屏人脸格，那一格要占掉其中一路素材
     * （配对时 `pickFaceSource` 从同一批 sources 里挑人脸那路），
     * 所以卡片数得比总路数少一张 —— 否则格子总数是 `count + 1`，
     * 永远比素材多一个，最后一张卡片格永远空着。
     */
    const cardCount = resolved === 'rand-pop-face' ? count - 1 : count
    const n = Math.max(1, Math.min(12, cardCount))
    // 卡片大小倍数（主格占比）、随机转角幅度（倾斜）：默认 1 倍、±8°，和原来写死的一样
    const scale = layoutRatio(resolved, ratio)
    const swing = clamp(tilt, 0, 45)
    const cells: SplitCell[] = []
    for (let i = 0; i < n; i += 1) {
      const w = Math.min(innerW, width * (0.18 + splitRand(i * 4.7 + 2.1, 7.3) * 0.16) * scale)
      const h = w * (0.62 + splitRand(i * 1.9 + 0.4, 2.7) * 0.36)
      const x = g + splitRand(i * 2.3 + 0.5, 1.7) * Math.max(1, innerW - w)
      const y = g + splitRand(i * 3.1 + 1.3, 4.9) * Math.max(1, innerH - h)
      const shrink = 0.5 + splitRand(i * 6.5, 3.9) * 0.15
      cells.push({
        x,
        y,
        w,
        h,
        mat: 'card',
        clip: 'rect',
        rotate: (splitRand(i * 5.3 + 1.1, 9.1) - 0.5) * (swing * 2),
        delay: i,
        solid: true,
        from: { x: x + (w * (1 - shrink)) / 2, y: y + (h * (1 - shrink)) / 2, w: w * shrink, h: h * shrink }
      })
    }
    // rand-pop-face：最后追加一个全屏人脸格（抠像人物作主画面，卡片逐一弹出）
    if (resolved === 'rand-pop-face') {
      cells.push({ x: 0, y: 0, w: width, h: height, role: 'face' })
    }
    return cells
  }
  if (resolved === '2h') return grid(2, 1, width, height, g)
  if (resolved === '2v') return grid(1, 2, width, height, g)
  if (resolved === '2d') {
    if (!fresh) {
      return [
        { x: 0, y: 0, w: width, h: height, clip: 'diag-a' },
        { x: 0, y: 0, w: width, h: height, clip: 'diag-b' }
      ]
    }
    // 和 diag-a / diag-b 同一条路径，换成多边形才吃得进间距（沿对角线留缝）和圆角；
    // 主格占比 = 对角线沿主对角方向平移（0.5 = 正好过两个角，和原来一样）
    const r = layoutRatio('2d', ratio)
    const k = 2 * r - 1
    const polys: Array<Array<[number, number]>> =
      k === 0
        ? [
          [[0, 0], [width, 0], [0, height]],
          [[width, 0], [width, height], [0, height]]
        ]
        : k < 0
          ? [
            [[0, 0], [width * 2 * r, 0], [0, height * 2 * r]],
            [[width * 2 * r, 0], [width, 0], [width, height], [0, height], [0, height * 2 * r]]
          ]
          : [
            [[0, 0], [width, 0], [width, height * k], [width * k, height], [0, height]],
            [[width, height * k], [width, height], [width * k, height]]
          ]
    return roundable(
      seamCells(
        polys.map((poly) => ({ x: 0, y: 0, w: width, h: height, clip: 'poly' as const, poly })),
        g,
        width,
        height
      ),
      true
    )
  }
  if (resolved === '3h') return grid(1, 3, width, height, g)
  if (resolved === '3v') return grid(3, 1, width, height, g)
  if (resolved === '3l') {
    return [
      { x: g, y: g, w: halfW, h: innerH },
      { x: g + halfW + g, y: g, w: halfW, h: halfH },
      { x: g + halfW + g, y: g + halfH + g, w: halfW, h: halfH }
    ]
  }
  if (resolved === '3r') {
    return [
      { x: g + halfW + g, y: g, w: halfW, h: innerH },
      { x: g, y: g, w: halfW, h: halfH },
      { x: g, y: g + halfH + g, w: halfW, h: halfH }
    ]
  }
  if (resolved === '3t') {
    return [
      { x: g, y: g, w: innerW, h: halfH },
      { x: g, y: g + halfH + g, w: halfW, h: halfH },
      { x: g + halfW + g, y: g + halfH + g, w: halfW, h: halfH }
    ]
  }
  if (resolved === '3b') {
    return [
      { x: g, y: g + halfH + g, w: innerW, h: halfH },
      { x: g, y: g, w: halfW, h: halfH },
      { x: g + halfW + g, y: g, w: halfW, h: halfH }
    ]
  }
  if (resolved === '4') return grid(2, 2, width, height, g)
  if (resolved === '4t') {
    return [
      { x: g, y: g, w: innerW, h: halfH },
      { x: g, y: g + halfH + g, w: thirdW, h: halfH },
      { x: g + thirdW + g, y: g + halfH + g, w: thirdW, h: halfH },
      { x: g + (thirdW + g) * 2, y: g + halfH + g, w: thirdW, h: halfH }
    ]
  }
  if (resolved === '4l') {
    return [
      { x: g, y: g, w: halfW, h: innerH },
      { x: g + halfW + g, y: g, w: halfW, h: thirdH },
      { x: g + halfW + g, y: g + thirdH + g, w: halfW, h: thirdH },
      { x: g + halfW + g, y: g + (thirdH + g) * 2, w: halfW, h: thirdH }
    ]
  }
  if (resolved === '6') return grid(3, 2, width, height, g)
  if (resolved === '9') return grid(3, 3, width, height, g)
  if (resolved === 'pip') {
    const px = clamp(pip?.x ?? 0.68, 0, 1)
    const py = clamp(pip?.y ?? 0.62, 0, 1)
    const pw = clamp(pip?.w ?? 0.28, 0.08, 0.6)
    const ph = clamp(pip?.h ?? 0.28, 0.08, 0.6)
    return [
      { x: 0, y: 0, w: width, h: height },
      { x: px * width, y: py * height, w: pw * width, h: ph * height, mat: 'card' }
    ]
  }
  /** 拼贴类：按「间距」收放每一格（默认 8 = 原样，见 packGap）；卡片类按「倾斜」等比例转每张卡 */
  const packed = (rects: Parameters<typeof pack>[0]): SplitCell[] => {
    let cells = pack(rects, width, height)
    const own = SPLIT_GEOMETRY[resolved]
    if (own?.cardTilt && own.tilt && tilt !== own.tilt) {
      const k = clamp(tilt, -45, 45) / own.tilt
      cells = cells.map((cell) => (cell.rotate ? { ...cell, rotate: cell.rotate * k } : cell))
    }
    return thumb ? cells : packGap(cells, g)
  }
  /** 斜切类整屏多边形：按「间距」沿分割线留缝、打「吃圆角」的标 */
  const shaped = (cells: SplitCell[]): SplitCell[] => (fresh ? roundable(seamCells(cells, g, width, height), true) : cells)
  /** 和默认占比差多少（各版式按它挪原来的常数，默认值下每个数都和原来一模一样） */
  const shift = (): number => layoutRatio(resolved, ratio) - geo.ratio
  /**
   * 斜切 / 梯形 / 楔形的「倾斜」：在原来的斜度上再斜多少度（0 = 原样）。
   * end = -1 是分割线上端、1 是下端；正值上端往右、下端往左（和斜条类同一个方向），端点留在画面里。
   */
  const slantX = (x: number, end: -1 | 1): number => {
    if (!tilt) return x
    const e = (Math.tan((clamp(tilt, -70, 70) * Math.PI) / 180) * height) / 2
    return clamp(x - end * e, width * 0.02, width * 0.98)
  }
  if (resolved === 'golden') {
    const d = shift()
    return packed([
      { x: 0.03, y: 0.05, w: 0.6 + d, h: 0.9 },
      { x: 0.66 + d, y: 0.12, w: 0.31 - d, h: 0.76 }
    ])
  }
  if (resolved === 'offset2') {
    const d = shift()
    return packed([
      { x: 0.03, y: 0.06, w: 0.47 + d, h: 0.88 },
      { x: 0.54 + d, y: 0.16, w: 0.43 - d, h: 0.66 }
    ])
  }
  if (resolved === 'overlap2') {
    return packed([
      { x: 0.04, y: 0.1, w: 0.58, h: 0.78, rotate: -4, mat: 'card' },
      { x: 0.4, y: 0.16, w: 0.56, h: 0.7, rotate: 5, mat: 'card' }
    ])
  }
  if (resolved === 'slash') {
    const d = shift()
    const top = slantX(width * (0.58 + d), -1)
    const low = slantX(width * (0.36 + d), 1)
    return shaped([
      {
        x: 0,
        y: 0,
        w: width,
        h: height,
        clip: 'poly',
        poly: [
          [0, 0],
          [top, 0],
          [low, height],
          [0, height]
        ]
      },
      {
        x: 0,
        y: 0,
        w: width,
        h: height,
        clip: 'poly',
        poly: [
          [top, 0],
          [width, 0],
          [width, height],
          [low, height]
        ]
      }
    ])
  }
  if (resolved === 'peek') {
    return [
      { x: 0, y: 0, w: width, h: height },
      { x: width * 0.66, y: height * 0.58, w: width * 0.28, h: height * 0.34, clip: 'circle' }
    ]
  }
  if (resolved === 'magazine') {
    const d = shift()
    return packed([
      { x: 0.03, y: 0.05, w: 0.56 + d, h: 0.9 },
      { x: 0.62 + d, y: 0.05, w: 0.35 - d, h: 0.34 },
      { x: 0.6 + d, y: 0.44, w: 0.37 - d, h: 0.51 }
    ])
  }
  if (resolved === 'stair') {
    return packed([
      { x: 0.04, y: 0.06, w: 0.5, h: 0.44, mat: 'card' },
      { x: 0.26, y: 0.3, w: 0.46, h: 0.4, mat: 'card' },
      { x: 0.5, y: 0.54, w: 0.46, h: 0.4, mat: 'card' }
    ])
  }
  if (resolved === 'polaroid') {
    return packed([
      { x: 0.06, y: 0.14, w: 0.42, h: 0.54, rotate: -9, mat: 'polaroid' },
      { x: 0.34, y: 0.08, w: 0.46, h: 0.58, rotate: 3, mat: 'polaroid' },
      { x: 0.52, y: 0.36, w: 0.42, h: 0.54, rotate: 11, mat: 'polaroid' }
    ])
  }
  if (resolved === 'fan') {
    return packed([
      { x: 0.06, y: 0.12, w: 0.38, h: 0.78, rotate: -15, mat: 'card' },
      { x: 0.31, y: 0.08, w: 0.38, h: 0.84, rotate: 0, mat: 'card' },
      { x: 0.56, y: 0.12, w: 0.38, h: 0.78, rotate: 15, mat: 'card' }
    ])
  }
  if (resolved === 'arch') {
    // 主格占比 = 顶部横幅的高
    const d = shift()
    return packed([
      { x: 0.04, y: 0.04, w: 0.92, h: 0.34 + d },
      { x: 0.04, y: 0.43 + d, w: 0.4, h: 0.52 - d },
      { x: 0.5, y: 0.4 + d, w: 0.46, h: 0.55 - d }
    ])
  }
  if (resolved === 'float3') {
    return packed([
      { x: 0.03, y: 0.1, w: 0.5, h: 0.64, rotate: -2, mat: 'card' },
      { x: 0.58, y: 0.05, w: 0.37, h: 0.36, rotate: 4, mat: 'card' },
      { x: 0.52, y: 0.48, w: 0.44, h: 0.46, rotate: -3, mat: 'card' }
    ])
  }
  if (resolved === 'comic') {
    const d = shift()
    return packed([
      { x: 0.03, y: 0.04, w: 0.6 + d, h: 0.92 },
      { x: 0.67 + d, y: 0.04, w: 0.3 - d, h: 0.4 },
      { x: 0.64 + d, y: 0.5, w: 0.33 - d, h: 0.46 }
    ])
  }
  if (resolved === 'ribbon') {
    // 主格占比 = 中间那条色带的高；上下两条按原来 20 : 24 的比例分剩下的
    const d = shift()
    const up = d * (0.2 / 0.44)
    const down = d * (0.24 / 0.44)
    return packed([
      { x: 0.02, y: 0.04, w: 0.96, h: 0.2 - up },
      { x: 0.08, y: 0.28 - up, w: 0.84, h: 0.4 + d },
      { x: 0, y: 0.72 + d - up, w: 1, h: 0.24 - down }
    ])
  }
  if (resolved === 'mosaic') {
    // 主格占比 = 左上主图的边长（宽高一起），右边两格、底下通栏跟着让
    const d = shift()
    return packed([
      { x: 0.03, y: 0.04, w: 0.58 + d, h: 0.58 + d },
      { x: 0.65 + d, y: 0.04, w: 0.32 - d, h: 0.27 + d / 2 },
      { x: 0.65 + d, y: 0.35 + d / 2, w: 0.32 - d, h: 0.27 + d / 2 },
      { x: 0.03, y: 0.66 + d, w: 0.94, h: 0.3 - d }
    ])
  }
  if (resolved === 'cascade') {
    return packed([
      { x: 0.04, y: 0.08, w: 0.5, h: 0.58, rotate: -6, mat: 'polaroid' },
      { x: 0.28, y: 0.16, w: 0.46, h: 0.54, rotate: 2, mat: 'polaroid' },
      { x: 0.5, y: 0.24, w: 0.42, h: 0.5, rotate: 8, mat: 'polaroid' },
      { x: 0.18, y: 0.48, w: 0.4, h: 0.46, rotate: -3, mat: 'polaroid' }
    ])
  }
  if (resolved === 'cluster') {
    return packed([
      { x: 0.06, y: 0.1, w: 0.54, h: 0.74, clip: 'circle' },
      { x: 0.54, y: 0.06, w: 0.38, h: 0.42, clip: 'circle' },
      { x: 0.56, y: 0.48, w: 0.4, h: 0.46, clip: 'circle' }
    ])
  }
  if (resolved === 'filmstrip') {
    return packed([
      { x: 0.08, y: 0.06, w: 0.84, h: 0.26 },
      { x: 0.08, y: 0.37, w: 0.84, h: 0.26 },
      { x: 0.08, y: 0.68, w: 0.84, h: 0.26 }
    ])
  }
  if (resolved === 'orbit') {
    const pw = clamp(pip?.w ?? 0.26, 0.12, 0.45)
    const ph = clamp(pip?.h ?? 0.26, 0.12, 0.45)
    const ang = time * Math.PI * 2
    const cx = 0.5 + Math.cos(ang) * 0.28 - pw / 2
    const cy = 0.5 + Math.sin(ang) * 0.24 - ph / 2
    return [
      { x: 0, y: 0, w: width, h: height },
      { x: clamp(cx, 0.02, 0.72) * width, y: clamp(cy, 0.02, 0.72) * height, w: pw * width, h: ph * height, clip: 'circle' }
    ]
  }
  /**
   * 条格类：竖切 / 横切三四五线原来把条数、倾斜、占比写死（3/4/5 条、不斜、首条 50%），
   * 百叶 / 斜百叶 / 跑道 / 碎片 / 手风琴写死了首条占比，现在都按参数走（默认值 = 原来写死的数）。
   * 智能分屏换到四五路竖条时照旧用写死的那套（legacy）。
   */
  const strip = (cells: SplitCell[]): SplitCell[] => roundable(cells, fresh)
  const own = (key: 'tilt' | 'ratio'): number => (legacy ? geo[key] : key === 'tilt' ? tilt : ratio)
  if (resolved === 'vstrips3') return strip(slantedStrips(stripCount(3), width, height, g, own('tilt'), ratio, true))
  if (resolved === 'vstrips4') return strip(slantedStrips(stripCount(4), width, height, g, own('tilt'), own('ratio'), true))
  if (resolved === 'vstrips5') return strip(slantedStrips(stripCount(5), width, height, g, own('tilt'), own('ratio'), true))
  if (resolved === 'hstrips3') return strip(slantedStrips(stripCount(3), width, height, g, own('tilt'), ratio, false))
  if (resolved === 'hstrips4') return strip(slantedStrips(stripCount(4), width, height, g, own('tilt'), own('ratio'), false))
  if (resolved === 'unevenv') return strip(slantedStrips(Math.max(3, strips), width, height, g, tilt, ratio, true))
  if (resolved === 'slash-push') {
    const parts = Math.max(2, Math.min(8, extras?.strips ?? Math.max(2, count)))
    return strip(slantedHPush(parts, width, height, g, tilt, ratio, extras?.enter === 'push' ? 'push' : 'meet'))
  }
  // 倾斜切分（tiltCut）自己按间距在分割线两侧留缝：两端那两条斜边不贴画面边，不能交给 seamCells 收
  const cut = (parts: number, cutTilt: number, cutRatio: number): SplitCell[] =>
    roundable(tiltCut(width, height, parts, cutTilt, cutRatio, fresh ? g : 0), fresh)
  if (resolved === 'tilt2') return cut(2, tilt, ratio)
  if (resolved === 'tilt3') return cut(3, tilt, ratio)
  if (resolved === 'tiltstrips') return strip(slantedStrips(Math.max(3, strips), width, height, g, tilt, ratio, true))
  if (resolved === 'venetian') return strip(slantedStrips(Math.max(5, strips), width, height, g * 0.4, tilt, ratio, true))
  if (resolved === 'blinds') return strip(slantedStrips(Math.max(4, strips), width, height, g, tilt, ratio, false))
  if (resolved === 'zigzag') {
    const mid = ratio
    const zig = clamp(tilt, 0, 20) / 100
    return shaped([
      {
        x: 0,
        y: 0,
        w: width,
        h: height,
        clip: 'poly',
        poly: [
          [0, 0],
          [width * (mid + zig), 0],
          [width * (mid - zig), height * 0.33],
          [width * (mid + zig), height * 0.66],
          [width * (mid - zig), height],
          [0, height]
        ]
      },
      {
        x: 0,
        y: 0,
        w: width,
        h: height,
        clip: 'poly',
        poly: [
          [width * (mid + zig), 0],
          [width, 0],
          [width, height],
          [width * (mid - zig), height],
          [width * (mid + zig), height * 0.66],
          [width * (mid - zig), height * 0.33]
        ]
      }
    ])
  }
  if (resolved === 'chevron') {
    const mid = ratio
    const depth = clamp(tilt, -30, 30) / 100
    return shaped([
      {
        x: 0,
        y: 0,
        w: width,
        h: height,
        clip: 'poly',
        poly: [
          [0, 0],
          [width * mid, 0],
          [width * (mid - depth), height * 0.5],
          [width * mid, height],
          [0, height]
        ]
      },
      {
        x: 0,
        y: 0,
        w: width,
        h: height,
        clip: 'poly',
        poly: [
          [width * mid, 0],
          [width, 0],
          [width, height],
          [width * mid, height],
          [width * (mid - depth), height * 0.5]
        ]
      }
    ])
  }
  if (resolved === 'wedge') {
    // 主格占比 = 第一块楔形（左边那条分割线整体左右挪）；倾斜两条分割线一起斜
    const d = shift()
    const aTop = slantX(width * (0.46 + d), -1)
    const aLow = slantX(width * (0.28 + d), 1)
    const bTop = Math.max(aTop + width * 0.04, slantX(width * 0.78, -1))
    const bLow = Math.max(aLow + width * 0.04, slantX(width * 0.7, 1))
    return shaped([
      { x: 0, y: 0, w: width, h: height, clip: 'poly', poly: [[0, 0], [aTop, 0], [aLow, height], [0, height]] },
      {
        x: 0,
        y: 0,
        w: width,
        h: height,
        clip: 'poly',
        poly: [
          [aTop, 0],
          [bTop, 0],
          [bLow, height],
          [aLow, height]
        ]
      },
      { x: 0, y: 0, w: width, h: height, clip: 'poly', poly: [[bTop, 0], [width, 0], [width, height], [bLow, height]] }
    ])
  }
  if (resolved === 'trap') {
    // 主格占比 = 分割线位置（上下两端一起挪，保持原来的斜度）；倾斜 = 在原来的斜度上再斜
    const d = shift()
    const top = slantX(width * (0.72 + d), -1)
    const low = slantX(width * (0.42 + d), 1)
    return shaped([
      {
        x: 0,
        y: 0,
        w: width,
        h: height,
        clip: 'poly',
        poly: [
          [0, 0],
          [top, 0],
          [low, height],
          [0, height]
        ]
      },
      {
        x: 0,
        y: 0,
        w: width,
        h: height,
        clip: 'poly',
        poly: [
          [top, 0],
          [width, 0],
          [width, height],
          [low, height]
        ]
      }
    ])
  }
  if (resolved === 'duetbar') {
    const d = shift()
    return packed([
      { x: 0.02, y: 0.04, w: 0.68 + d, h: 0.92 },
      { x: 0.73 + d, y: 0.04, w: 0.25 - d, h: 0.92 }
    ])
  }
  if (resolved === 'columns') {
    return packed([
      { x: 0.02, y: 0.04, w: 0.3, h: 0.84 },
      { x: 0.35, y: 0.14, w: 0.3, h: 0.82 },
      { x: 0.68, y: 0.06, w: 0.3, h: 0.86 }
    ])
  }
  if (resolved === 'prism') return cut(3, tilt + 8, layoutRatio('prism', ratio))
  if (resolved === 'fold') {
    return packed([
      { x: 0.03, y: 0.08, w: 0.48, h: 0.84, rotate: -8, mat: 'card' },
      { x: 0.49, y: 0.08, w: 0.48, h: 0.84, rotate: 8, mat: 'card' }
    ])
  }
  if (resolved === 'tower') {
    // 主格占比 = 中间那格的宽，两侧对称让
    const d = shift()
    return packed([
      { x: 0.02, y: 0.04, w: 0.22 - d / 2, h: 0.92 },
      { x: 0.26 - d / 2, y: 0.04, w: 0.48 + d, h: 0.92 },
      { x: 0.76 + d / 2, y: 0.04, w: 0.22 - d / 2, h: 0.92 }
    ])
  }
  if (resolved === 'runway') return strip(slantedStrips(stripCount(3), width, height, g, tilt, ratio, false))
  if (resolved === 'splinter') return strip(slantedStrips(stripCount(4), width, height, g * 0.5, tilt + 6, ratio, true))
  if (resolved === 'notch') {
    // 主格占比 = 缺角从哪儿开始（越小缺角越大）
    const d = shift()
    return shaped([
      {
        x: 0,
        y: 0,
        w: width,
        h: height,
        clip: 'poly',
        poly: [
          [0, 0],
          [width, 0],
          [width, height * (0.62 + d)],
          [width * (0.62 + d), height],
          [0, height]
        ]
      },
      {
        x: 0,
        y: 0,
        w: width,
        h: height,
        clip: 'poly',
        poly: [
          [width, height * (0.62 + d)],
          [width, height],
          [width * (0.62 + d), height]
        ]
      }
    ])
  }
  if (resolved === 'slice3') return cut(3, tilt, ratio)
  if (resolved === 'leanbars') {
    return packed([
      { x: 0.04, y: 0.08, w: 0.28, h: 0.84, rotate: -10, mat: 'card' },
      { x: 0.36, y: 0.06, w: 0.28, h: 0.88, rotate: 2, mat: 'card' },
      { x: 0.68, y: 0.1, w: 0.28, h: 0.82, rotate: 12, mat: 'card' }
    ])
  }
  if (resolved === 'accordion') return strip(slantedStrips(Math.max(4, strips), width, height, g, tilt * 0.6, ratio, true))
  if (isHeadLayout(resolved)) {
    const extraCells = headMoreCells(resolved, width, height, pip, extras)
    if (extraCells) return isRailShowcase(resolved) ? railGroup(extraCells, extras?.group, width, height) : extraCells
    const face = faceCell(width, height, pip, resolved)
    if (resolved === 'head-br' || resolved === 'head-bl' || resolved === 'head-tr' || resolved === 'head-tl') {
      return [{ x: 0, y: 0, w: width, h: height }, face]
    }
    if (resolved === 'head-left') {
      return [
        ...pack(
          [
            { x: 0.48, y: 0.04, w: 0.48, h: 0.44, mat: 'card' },
            { x: 0.48, y: 0.52, w: 0.48, h: 0.44, mat: 'card' }
          ],
          width,
          height
        ),
        face
      ]
    }
    if (resolved === 'head-right') {
      return [
        ...pack(
          [
            { x: 0.04, y: 0.04, w: 0.48, h: 0.44, mat: 'card' },
            { x: 0.04, y: 0.52, w: 0.48, h: 0.44, mat: 'card' }
          ],
          width,
          height
        ),
        face
      ]
    }
    if (resolved === 'head-bottom') {
      return [...pack([{ x: 0.03, y: 0.03, w: 0.94, h: 0.58 }], width, height), face]
    }
    if (resolved === 'head-top') {
      return [...pack([{ x: 0.03, y: 0.38, w: 0.94, h: 0.58 }], width, height), face]
    }
    if (resolved === 'head-center') {
      return [
        ...pack(
          [
            { x: 0.03, y: 0.04, w: 0.28, h: 0.28, mat: 'card' },
            { x: 0.69, y: 0.04, w: 0.28, h: 0.28, mat: 'card' },
            { x: 0.03, y: 0.68, w: 0.28, h: 0.28, mat: 'card' },
            { x: 0.69, y: 0.68, w: 0.28, h: 0.28, mat: 'card' }
          ],
          width,
          height
        ),
        face
      ]
    }
    if (resolved === 'head-duo') {
      return [
        ...pack(
          [
            { x: 0.48, y: 0.06, w: 0.48, h: 0.42, rotate: -3, mat: 'card' },
            { x: 0.5, y: 0.52, w: 0.46, h: 0.42, rotate: 4, mat: 'card' }
          ],
          width,
          height
        ),
        face
      ]
    }
    if (resolved === 'head-strip') {
      return [
        ...pack(
          [
            { x: 0.42, y: 0.05, w: 0.55, h: 0.28 },
            { x: 0.42, y: 0.36, w: 0.55, h: 0.28 },
            { x: 0.42, y: 0.67, w: 0.55, h: 0.28 }
          ],
          width,
          height
        ),
        face
      ]
    }
    if (resolved === 'head-mag') {
      return [
        ...pack(
          [
            { x: 0.48, y: 0.04, w: 0.48, h: 0.36 },
            { x: 0.48, y: 0.44, w: 0.48, h: 0.24 },
            { x: 0.48, y: 0.72, w: 0.48, h: 0.24 }
          ],
          width,
          height
        ),
        face
      ]
    }
    if (resolved === 'head-cap') {
      return [
        ...pack(
          [
            { x: 0, y: 0, w: 1, h: 0.76 },
            { x: 0.03, y: 0.8, w: 0.58, h: 0.16, mat: 'card' }
          ],
          width,
          height
        ),
        face
      ]
    }
    return [{ x: 0, y: 0, w: width, h: height }, face]
  }
  return grid(2, 1, width, height, g)
}

/**
 * 人物格的取景（role: 'face' 的格子，铺满模式）。
 *
 * 原来人物格和素材格一样用 fitBox 取源画面**正中**：竖屏口播（1080×1920）塞进圆头像或上下半屏，
 * 正中是胸口，脸在格子上沿甚至出格 —— 「圆头像框到胸口」就是这么来的。
 *
 * - 有人脸框（Clip.face，源画面 0..1）：脸中心对到格子水平中线、竖直 48%（圆）/ 40%（矩形）处；
 *   再按格子大小推近，让脸高约占圆直径的 42%、矩形格高的 30%（留肩膀和手势），最多推到铺满倍数的 2.4 倍。
 * - 没有人脸框：按口播最常见的构图猜（脸在源画面水平居中、高度 32% 处），只挪位置不推近。
 * 最后夹回「源画面盖满格子」的范围，任何时候都不露底。
 */
function faceFitBox(
  srcW: number,
  srcH: number,
  dest: SplitBox,
  face: { x: number; y: number; w: number; h: number; body?: SubjectBody } | undefined,
  round: boolean,
  zoom = 1,
  panX = 0,
  panY = 0
): SplitBox {
  if (face?.body) {
    const b = bodyFitBox(srcW, srcH, dest, face.body, false, zoom, round)
    return { ...b, x: clamp(b.x + panX * dest.w, dest.x + dest.w - b.w, dest.x), y: clamp(b.y + panY * dest.h, dest.y + dest.h - b.h, dest.y) }
  }
  if (srcW <= 0 || srcH <= 0 || dest.w <= 0 || dest.h <= 0) return dest
  if (!face || face.w <= .01 || face.h <= .01) {
    const scale = Math.max(dest.w/srcW, dest.h/srcH)*Math.max(1, zoom)
    const w = srcW*scale, h = srcH*scale
    return { x: clamp(dest.x + (dest.w-w)*.5 + panX*dest.w, dest.x+dest.w-w, dest.x),
      y: clamp(dest.y + dest.h*((round ? .48 : .4) + panY) - .32*h, dest.y+dest.h-h, dest.y), w, h }
  }
  const crop = solveHostCrop({x:0,y:0,w:srcW,h:srcH}, dest,
    { x:face.x*srcW, y:face.y*srcH, w:face.w*srcW, h:face.h*srcH },
    { circle:round, headFrac:round ? .64 : .5, zoom, panX, faceAt:panY ? (round ? .48 : .4)+panY : undefined })
  const k = dest.w / crop.w
  return { x:dest.x-crop.x*k, y:dest.y-crop.y*k, w:srcW*k, h:srcH*k }
}

function fitBox(srcW: number, srcH: number, dest: SplitBox, mode: string, zoom = 1, panX = 0, panY = 0): SplitBox {
  if (srcW <= 0 || srcH <= 0 || mode === 'stretch') return dest
  const scale = (mode === 'contain' ? Math.min(dest.w / srcW, dest.h / srcH) : Math.max(dest.w / srcW, dest.h / srcH)) * zoom
  const w = srcW * scale
  const h = srcH * scale
  return {
    x: dest.x + (dest.w - w) / 2 + panX * dest.w,
    y: dest.y + (dest.h - h) / 2 + panY * dest.h,
    w,
    h
  }
}

function addRoundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number): void {
  const r = Math.min(Math.max(0, radius), w / 2, h / 2)
  ctx.beginPath()
  if (r < 0.5) {
    ctx.rect(x, y, w, h)
    return
  }
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/**
 * 多边形的圆角路径：每个角按 radius 倒圆，切点离角点不超过相邻两条边各自的一半
 * （很尖的角自动收小半径，不会把格子削穿；共线的点 arcTo 自己画直线）。
 */
function roundedPolyPath(ctx: CanvasRenderingContext2D, poly: ReadonlyArray<readonly [number, number]>, radius: number): void {
  ctx.beginPath()
  roundedPolySub(ctx, poly, radius)
}

/** 同 roundedPolyPath，但只加子路径、不 beginPath（装饰层挖洞 / 描边和格子用同一个形状，见 layoutPb/kit.ts 的 cellSub） */
export function roundedPolySub(ctx: CanvasRenderingContext2D, poly: ReadonlyArray<readonly [number, number]>, radius: number): void {
  const n = poly.length
  if (n < 3) return
  const [lx, ly] = poly[n - 1]
  const [fx, fy] = poly[0]
  ctx.moveTo((lx + fx) / 2, (ly + fy) / 2)
  for (let i = 0; i < n; i += 1) {
    const [px, py] = poly[(i - 1 + n) % n]
    const [cx, cy] = poly[i]
    const [nx, ny] = poly[(i + 1) % n]
    const l1 = Math.hypot(px - cx, py - cy)
    const l2 = Math.hypot(nx - cx, ny - cy)
    let r = 0
    if (l1 > 1e-6 && l2 > 1e-6) {
      const cos = clamp(((px - cx) * (nx - cx) + (py - cy) * (ny - cy)) / (l1 * l2), -1, 1)
      const tanHalf = Math.tan(Math.acos(cos) / 2)
      // 切点到角点的距离 = r / tan(θ/2)
      if (tanHalf > 1e-6) r = Math.min(radius, (Math.min(l1, l2) / 2) * tanHalf)
    }
    ctx.arcTo(cx, cy, nx, ny, Math.max(0, r))
  }
  ctx.closePath()
}

function cellPath(ctx: CanvasRenderingContext2D, cell: SplitCell, radius: number): void {
  const { x, y, w, h } = cell
  const cx = x + w / 2
  const cy = y + h / 2
  if (cell.clip === 'poly' && cell.poly?.length) {
    const r = cell.roundPoly ? Math.min(w, h) * radius : 0
    if (r >= 0.5 && cell.poly.length >= 3) {
      roundedPolyPath(ctx, cell.poly, r)
      return
    }
    ctx.beginPath()
    cell.poly.forEach(([px, py], index) => {
      if (index === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    })
    ctx.closePath()
    return
  }
  if (cell.clip === 'diag-a' || cell.clip === 'slash-a') {
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + w, y)
    ctx.lineTo(x, y + h)
    ctx.closePath()
    return
  }
  if (cell.clip === 'diag-b' || cell.clip === 'slash-b') {
    ctx.beginPath()
    ctx.moveTo(x + w, y)
    ctx.lineTo(x + w, y + h)
    ctx.lineTo(x, y + h)
    ctx.closePath()
    return
  }
  if (cell.clip === 'circle') {
    ctx.beginPath()
    ctx.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2)
    return
  }
  if (cell.clip === 'capsule') {
    addRoundRect(ctx, x, y, w, h, Math.min(w, h) / 2)
    return
  }
  if (cell.clip === 'diamond') {
    ctx.beginPath()
    ctx.moveTo(cx, y)
    ctx.lineTo(x + w, cy)
    ctx.lineTo(cx, y + h)
    ctx.lineTo(x, cy)
    ctx.closePath()
    return
  }
  if (cell.clip === 'hex') {
    ctx.beginPath()
    for (let i = 0; i < 6; i += 1) {
      const a = (Math.PI / 3) * i - Math.PI / 6
      const px = cx + Math.cos(a) * (w / 2)
      const py = cy + Math.sin(a) * (h / 2)
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.closePath()
    return
  }
  if (cell.clip === 'arch') {
    ctx.beginPath()
    ctx.moveTo(x, y + h)
    ctx.lineTo(x, y + h * 0.42)
    ctx.bezierCurveTo(x, y, x + w, y, x + w, y + h * 0.42)
    ctx.lineTo(x + w, y + h)
    ctx.closePath()
    return
  }
  addRoundRect(ctx, x, y, w, h, Math.min(w, h) * radius)
}

function clipCell(ctx: CanvasRenderingContext2D, cell: SplitCell, radius: number): void {
  cellPath(ctx, cell, radius)
  ctx.clip()
}

function fadeGradient(ctx: CanvasRenderingContext2D, w: number, h: number, fade: SplitFade): CanvasGradient {
  if (fade === 'radial') {
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.18, w / 2, h / 2, Math.min(w, h) * 0.5)
    g.addColorStop(0, 'rgba(0,0,0,1)')
    g.addColorStop(0.62, 'rgba(0,0,0,0.82)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    return g
  }
  const vertical = fade === 'top' || fade === 'bottom'
  const g = vertical ? ctx.createLinearGradient(0, 0, 0, h) : ctx.createLinearGradient(0, 0, w, 0)
  const clear = 'rgba(0,0,0,0)'
  const solid = 'rgba(0,0,0,1)'
  if (fade === 'top' || fade === 'left') {
    g.addColorStop(0, clear)
    g.addColorStop(0.4, solid)
    g.addColorStop(1, solid)
  } else {
    g.addColorStop(0, solid)
    g.addColorStop(0.6, solid)
    g.addColorStop(1, clear)
  }
  return g
}

let fadePlate: HTMLCanvasElement | null = null
let underPlate: HTMLCanvasElement | null = null
let softLayerPlate: HTMLCanvasElement | null = null
let softMaskPlate: HTMLCanvasElement | null = null

/**
 * 按一条路径做遮罩画一层，遮罩边缘柔化 feather（px，遮罩本身做高斯模糊）。
 *
 * 圆形开场 / 扇形扫描的「边缘柔化」原来是先 clip、再把 filter 设成 blur：clip 的边永远是硬的，
 * filter 只会糊掉画进去的素材 —— 而紧接着画素材的那一步又把 filter 重置成 none，
 * 结果这个滑块从 0 拖到 1 画面一个像素都不变。
 */
function paintSoftMasked(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  feather: number,
  path: (ctx: CanvasRenderingContext2D) => void,
  draw: (ctx: CanvasRenderingContext2D) => void
): void {
  const hard = (): void => {
    dest.save()
    path(dest)
    dest.clip()
    draw(dest)
    dest.restore()
  }
  if (feather < 0.5 || typeof document === 'undefined') {
    hard()
    return
  }
  const w = Math.max(1, Math.ceil(width))
  const h = Math.max(1, Math.ceil(height))
  if (!softLayerPlate) softLayerPlate = document.createElement('canvas')
  if (!softMaskPlate) softMaskPlate = document.createElement('canvas')
  for (const plate of [softLayerPlate, softMaskPlate]) {
    if (plate.width !== w || plate.height !== h) {
      plate.width = w
      plate.height = h
    }
  }
  const layer = softLayerPlate.getContext('2d')
  const mask = softMaskPlate.getContext('2d')
  if (!layer || !mask) {
    hard()
    return
  }
  mask.setTransform(1, 0, 0, 1, 0, 0)
  mask.globalAlpha = 1
  mask.globalCompositeOperation = 'source-over'
  mask.filter = 'none'
  mask.clearRect(0, 0, w, h)
  mask.filter = `blur(${feather.toFixed(2)}px)`
  mask.fillStyle = '#ffffff'
  mask.beginPath()
  path(mask)
  mask.fill()
  mask.filter = 'none'
  layer.setTransform(1, 0, 0, 1, 0, 0)
  layer.globalAlpha = 1
  layer.globalCompositeOperation = 'source-over'
  layer.filter = 'none'
  layer.clearRect(0, 0, w, h)
  draw(layer)
  layer.setTransform(1, 0, 0, 1, 0, 0)
  layer.globalAlpha = 1
  layer.globalCompositeOperation = 'destination-in'
  layer.drawImage(softMaskPlate, 0, 0)
  layer.globalCompositeOperation = 'source-over'
  dest.save()
  dest.globalCompositeOperation = 'source-over'
  dest.globalAlpha = 1
  dest.drawImage(softLayerPlate, 0, 0)
  dest.restore()
}

/**
 * 进出场垫底（见 paintSplitLayout）：这一路画面按「不分屏时」的样子（完整显示、居中，带它自己的效果）
 * 画进一张整帧底板，再按透明度垫在最下面。不透明时直接画，省掉底板那一次。
 */
function paintSplitUnderlay(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  source: SplitPaintSource,
  alpha: number
): void {
  const box = fitBox(Math.max(1, source.srcW ?? 16), Math.max(1, source.srcH ?? 9), { x: 0, y: 0, w: width, h: height }, 'contain')
  if (alpha >= 0.999) {
    dest.save()
    source.paint(dest, box)
    dest.restore()
    return
  }
  if (typeof document === 'undefined') return
  if (!underPlate) underPlate = document.createElement('canvas')
  if (underPlate.width !== width || underPlate.height !== height) {
    underPlate.width = width
    underPlate.height = height
  }
  const plate = underPlate.getContext('2d')
  if (!plate) return
  plate.setTransform(1, 0, 0, 1, 0, 0)
  plate.globalAlpha = 1
  plate.globalCompositeOperation = 'source-over'
  plate.clearRect(0, 0, width, height)
  source.paint(plate, box)
  dest.save()
  dest.globalCompositeOperation = 'source-over'
  dest.globalAlpha = alpha
  dest.drawImage(underPlate, 0, 0)
  dest.restore()
}

/**
 * 接缝淡化的遮罩：朝 side 那一边的最后 px 像素从不透明渐隐到透明。
 * 用 smoothstep 曲线（几个色标近似）而不是直线：直线渐变在带的两头各有一道看得出的折痕。
 */
function featherGradient(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  feather: NonNullable<SplitCell['feather']>
): CanvasGradient {
  const vertical = feather.side === 'top' || feather.side === 'bottom'
  const span = Math.max(1, vertical ? h : w)
  const band = clamp(feather.px / span, 0, 1)
  // 起点在格子的左 / 上边：朝 bottom / right 淡就是「先实后虚」，朝 top / left 反过来
  const g = vertical ? ctx.createLinearGradient(0, 0, 0, h) : ctx.createLinearGradient(0, 0, w, 0)
  const towardEnd = feather.side === 'bottom' || feather.side === 'right'
  const steps = [0, 0.25, 0.5, 0.75, 1]
  for (const t of steps) {
    // t = 0 在带的实心那头，t = 1 在接缝那头
    const alpha = 1 - t * t * (3 - 2 * t)
    const at = towardEnd ? 1 - band + band * t : band - band * t
    g.addColorStop(clamp(at, 0, 1), `rgba(0,0,0,${alpha.toFixed(3)})`)
  }
  if (towardEnd && band < 1) g.addColorStop(0, 'rgba(0,0,0,1)')
  if (!towardEnd && band < 1) g.addColorStop(1, 'rgba(0,0,0,1)')
  return g
}

function paintWithFade(
  dest: CanvasRenderingContext2D,
  cell: SplitCell,
  draw: (ctx: CanvasRenderingContext2D) => void,
  /** 格子的形状遮罩（已绑好参数；坐标 = 整个画面的像素） */
  mask?: (ctx: CanvasRenderingContext2D) => void
): void {
  const feather = cell.feather && cell.feather.px >= 1 ? cell.feather : undefined
  if (!cell.fade && !feather && !mask) {
    draw(dest)
    return
  }
  if (typeof document === 'undefined') {
    draw(dest)
    return
  }
  if (!fadePlate) fadePlate = document.createElement('canvas')
  const w = Math.max(2, Math.ceil(cell.w))
  const h = Math.max(2, Math.ceil(cell.h))
  fadePlate.width = w
  fadePlate.height = h
  const plate = fadePlate.getContext('2d')
  if (!plate) {
    draw(dest)
    return
  }
  plate.setTransform(1, 0, 0, 1, 0, 0)
  plate.clearRect(0, 0, w, h)
  plate.translate(-cell.x, -cell.y)
  draw(plate)
  plate.setTransform(1, 0, 0, 1, 0, 0)
  plate.globalCompositeOperation = 'destination-in'
  if (cell.fade) {
    plate.fillStyle = fadeGradient(plate, w, h, cell.fade)
    plate.fillRect(0, 0, w, h)
  }
  if (feather) {
    plate.fillStyle = featherGradient(plate, w, h, feather)
    plate.fillRect(0, 0, w, h)
  }
  if (mask) {
    plate.save()
    plate.translate(-cell.x, -cell.y)
    plate.fillStyle = '#ffffff'
    plate.strokeStyle = '#ffffff'
    mask(plate)
    plate.restore()
  }
  plate.globalCompositeOperation = 'source-over'
  dest.drawImage(fadePlate, cell.x, cell.y)
}

function paintFaceRing(ctx: CanvasRenderingContext2D, cell: SplitCell): void {
  if (cell.fade || cell.ring === false) return
  const lw = Math.max(2, Math.min(cell.w, cell.h) * 0.036)
  ctx.save()
  cellPath(ctx, cell, 0.12)
  ctx.strokeStyle = 'rgba(0,0,0,0.38)'
  ctx.lineWidth = lw + 2
  ctx.stroke()
  cellPath(ctx, cell, 0.12)
  ctx.strokeStyle = '#f4f0e8'
  ctx.lineWidth = lw
  ctx.stroke()
  ctx.restore()
}

function slotKey(cell: SplitBox): string {
  return `${Math.round(cell.x)}:${Math.round(cell.y)}:${Math.round(cell.w)}:${Math.round(cell.h)}`
}

function prettyLabel(name: string): string {
  return name.replace(/\.[a-z0-9]{2,5}$/i, '').trim()
}

function boxesOverlap(a: SplitBox, b: SplitBox): boolean {
  const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  if (ox <= 0 || oy <= 0) return false
  return ox * oy > Math.min(a.w * a.h, b.w * b.h) * 0.22
}

function overlayTitleBox(cell: SplitBox, place: string, pad: number): SplitBox {
  const inset = Math.max(0, pad)
  const h = clamp(cell.h * 0.28, 28, Math.max(28, cell.h * 0.45))
  const dock = overlayDock(place)
  const y =
    dock === 'top'
      ? cell.y + inset
      : dock === 'center'
        ? cell.y + (cell.h - h) / 2
        : cell.y + cell.h - h - inset
  return {
    x: cell.x + inset,
    y,
    w: Math.max(16, cell.w - inset * 2),
    h
  }
}

function overlayDock(place: string): 'top' | 'center' | 'bottom' {
  if (place === 'top' || place === 'overlay-top') return 'top'
  if (place === 'center' || place === 'overlay-center') return 'center'
  return 'bottom'
}

function resolveTitleFlow(titleFlow: string, titlePlace: string, beside: boolean): 'horizontal' | 'vertical' {
  if (titleFlow === 'vertical') return 'vertical'
  if (titleFlow === 'horizontal') return 'horizontal'
  return titlePlace === 'left' || titlePlace === 'right' || beside ? 'vertical' : 'horizontal'
}

function sideTitleBox(
  parked: SplitBox,
  place: 'left' | 'right',
  width: number,
  height: number,
  titleGap: number,
  titleSize: number,
  titlePad: number,
  vertical: boolean
): SplitBox {
  const w = vertical
    ? clamp(titleSize * 1.45 + titlePad, 28, 80)
    : clamp(parked.w * 0.92, 120, Math.max(160, parked.w))
  const h = vertical ? Math.max(32, parked.h) : clamp(Math.min(width, height) * 0.085, 40, 78)
  const x = place === 'left' ? parked.x - w - titleGap : parked.x + parked.w + titleGap
  return {
    x: clamp(x, 4, width - w - 4),
    y: clamp(parked.y, 4, height - h - 4),
    w,
    h
  }
}

function titleBoxForPlace(
  place: string,
  drawn: SplitBox,
  parked: SplitBox,
  width: number,
  height: number,
  titleGap: number,
  titlePad: number,
  flow: 'horizontal' | 'vertical',
  titleSize: number
): { box: SplitBox; beside: boolean } {
  if (place === 'left' || place === 'right') {
    return {
      beside: true,
      box: sideTitleBox(parked, place, width, height, titleGap, titleSize, titlePad, flow === 'vertical')
    }
  }
  if (place === 'above' || place === 'below') {
    return tagTarget({ ...parked, tag: place }, parked, width, height, titleGap)
  }
  return { beside: false, box: overlayTitleBox(drawn, place, titlePad) }
}

function slotEnterBox(rest: SplitBox, anim: string, index: number): SplitBox {
  const g = Math.max(10, Math.min(rest.w, rest.h) * 0.18)
  const below = { ...rest, y: rest.y + rest.h + g }
  const above = { ...rest, y: rest.y - rest.h - g }
  const left = { ...rest, x: rest.x - rest.w - g }
  const right = { ...rest, x: rest.x + rest.w + g }
  switch (anim) {
    case 'in-down':
    case 'in-bounce-down':
    case 'in-soft-down':
    case 'slidedown':
    case 'drop':
    case 'fadedown':
    case 'slam':
    case 'sink':
      return above
    case 'in-left':
    case 'in-soft-left':
    case 'slideleft':
    case 'bounceleft':
    case 'panleft':
      return left
    case 'in-right':
    case 'in-soft-right':
    case 'slideright':
    case 'bounceright':
    case 'panright':
      return right
    case 'in-up-left':
      return { ...rest, x: rest.x - rest.w - g, y: rest.y + rest.h + g }
    case 'in-up-right':
      return { ...rest, x: rest.x + rest.w + g, y: rest.y + rest.h + g }
    case 'in-down-left':
      return { ...rest, x: rest.x - rest.w - g, y: rest.y - rest.h - g }
    case 'in-down-right':
      return { ...rest, x: rest.x + rest.w + g, y: rest.y - rest.h - g }
    case 'slide':
      return index % 2 ? right : left
    case 'slidediag':
      return index % 2
        ? { ...rest, x: rest.x + rest.w + g, y: rest.y + rest.h + g }
        : { ...rest, x: rest.x - rest.w - g, y: rest.y + rest.h + g }
    case 'in-pop':
    case 'in-fade':
    case 'in-scale':
    case 'in-zoom':
    case 'in-flip':
    case 'in-spin':
    case 'in-stamp':
    case 'in-impact':
    case 'in-glitch':
    case 'in-peek':
    case 'in-fold':
    case 'fade':
    case 'pop':
    case 'zoom':
    case 'iris':
    case 'none':
      return rest
    case 'in-throw':
      return index % 2
        ? { ...rest, x: rest.x + rest.w + g, y: rest.y + rest.h + g }
        : { ...rest, x: rest.x - rest.w - g, y: rest.y + rest.h + g }
    case 'in-deal':
      return { ...rest, x: rest.x + rest.w * 0.55 + g, y: rest.y - rest.h - g }
    case 'in-polaroid':
    case 'in-tumble':
    case 'in-coin':
      return above
    case 'in-helix':
    case 'in-overshoot':
      return { ...rest, y: rest.y + rest.h + g * 1.8 }
    case 'in-boomerang':
    case 'in-skid':
    case 'in-swing':
      return index % 2 ? right : left
    case 'in-orbit':
      return index % 2
        ? { ...rest, x: rest.x + rest.w + g, y: rest.y - rest.h - g }
        : { ...rest, x: rest.x - rest.w - g, y: rest.y + rest.h + g }
    default:
      return below
  }
}

function cardInsertRemain(
  pair: { cell: SplitCell; item: SplitPaintSource; index: number },
  time: number,
  stagger: number,
  inSec: number
): number {
  if (pair.cell.role === 'face') return 0
  const age = pair.item.localSec ?? time
  const delay = (pair.cell.delay ?? pair.index) * stagger
  return delay + inSec - age
}

function titleAppearRaw(
  timing: string,
  appear: number,
  ownRemain: number,
  maxRemain: number,
  titleIndex: number,
  titleInSec: number,
  titleStagger: number
): number {
  if (timing === 'follow') return appear
  if (timing === 'after-own') return ownRemain > 0 ? -1 : -ownRemain / titleInSec
  if (maxRemain > 0) return -1
  const since = -maxRemain
  if (timing === 'after-stagger') return (since - titleIndex * titleStagger) / titleInSec
  return since / titleInSec
}

function applySlotEnter(cell: SplitCell, anim: string, index: number): SplitCell {
  if (cell.role === 'face') return cell
  const rest = { x: cell.x, y: cell.y, w: cell.w, h: cell.h }
  const from = slotEnterBox(rest, anim, index)
  return {
    ...cell,
    from,
    away: cell.away ? slotEnterBox(rest, anim, index) : cell.away,
    solid: true
  }
}

function resolveCardAspect(key: string, srcW: number, srcH: number): number | null {
  if (!key || key === 'free') return null
  if (key === 'source' || key === 'auto' || key === 'original') {
    return srcW > 0 && srcH > 0 ? srcW / srcH : null
  }
  const parts = key.split(':')
  if (parts.length !== 2) return null
  const a = Number(parts[0])
  const b = Number(parts[1])
  if (!(a > 0) || !(b > 0)) return null
  return a / b
}

function shiftBox(box: SplitBox, dx: number, dy = 0): SplitBox {
  return { ...box, x: box.x + dx, y: box.y + dy }
}

function shiftCell(cell: SplitCell, dx: number, dy = 0): SplitCell {
  return {
    ...cell,
    ...shiftBox(cell, dx, dy),
    from: cell.from ? shiftBox(cell.from, dx, dy) : cell.from,
    away: cell.away ? shiftBox(cell.away, dx, dy) : cell.away,
    caption: cell.caption ? shiftBox(cell.caption, dx, dy) : cell.caption
  }
}

function groupBounds(boxes: SplitBox[]): SplitBox {
  const x = Math.min(...boxes.map((box) => box.x))
  const y = Math.min(...boxes.map((box) => box.y))
  const right = Math.max(...boxes.map((box) => box.x + box.w))
  const bottom = Math.max(...boxes.map((box) => box.y + box.h))
  return { x, y, w: right - x, h: bottom - y }
}

function bandAlignX(raw: number): number {
  const q = Math.round(raw * 100) / 100
  if (q === 0.1 || q === 0.12 || q === 0.68) return 0.5
  return raw
}

function alignGroupX(cells: SplitCell[], width: number, centerFrac: number): SplitCell[] {
  if (!cells.length) return cells
  const g = groupBounds(cells)
  const margin = width * 0.06
  const cx = clamp(centerFrac, 0.12, 0.88) * width
  const left = clamp(cx - g.w / 2, margin, Math.max(margin, width - margin - g.w))
  const dx = left - g.x
  if (Math.abs(dx) < 0.5) return cells
  return cells.map((cell) => shiftCell(cell, dx))
}

function frameMaterialCell(
  cell: SplitCell,
  aspect: number,
  lock: 'width' | 'height',
  width: number,
  height: number
): SplitCell {
  const apply = (box: SplitBox): SplitBox => {
    if (lock === 'height') {
      let h = box.h
      let w = h * aspect
      const maxW = width * 0.84
      const maxH = height * 0.34
      if (w > maxW) {
        w = maxW
        h = w / aspect
      }
      if (h > maxH) {
        h = maxH
        w = h * aspect
      }
      return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h }
    }
    let w = box.w
    let h = w / aspect
    const maxW = width * 0.42
    const maxH = height * 0.62
    if (h > maxH) {
      h = maxH
      w = h * aspect
    }
    if (w > maxW) {
      w = maxW
      h = w / aspect
    }
    return { x: box.x, y: box.y + (box.h - h) / 2, w, h }
  }
  return {
    ...cell,
    ...apply(cell),
    from: cell.from ? apply(cell.from) : cell.from,
    away: cell.away ? apply(cell.away) : cell.away
  }
}

function tagTarget(
  cell: SplitCell,
  parked: SplitBox,
  width: number,
  height: number,
  titleGap: number
): { box: SplitBox; beside: boolean } {
  if (cell.caption) {
    const cap = cell.caption
    const beside =
      Math.abs(cap.x + cap.w / 2 - (parked.x + parked.w / 2)) >
      Math.abs(cap.y + cap.h / 2 - (parked.y + parked.h / 2))
    if (beside) {
      const left = cap.x + cap.w / 2 < parked.x + parked.w / 2
      const w = clamp(cap.w, 48, width - 8)
      return {
        beside: true,
        box: {
          x: left ? clamp(cap.x, 4, Math.max(4, parked.x - w - titleGap)) : parked.x + parked.w + titleGap,
          y: parked.y,
          w,
          h: parked.h
        }
      }
    }
    const above = cap.y + cap.h / 2 < parked.y + parked.h / 2
    if (above) {
      return {
        beside: false,
        box: {
          x: parked.x,
          y: 4,
          w: parked.w,
          h: Math.max(24, parked.y - titleGap - 4)
        }
      }
    }
    const y = parked.y + parked.h + titleGap
    return {
      beside: false,
      box: {
        x: parked.x,
        y: clamp(y, 4, height - 24),
        w: parked.w,
        h: Math.max(24, height - y - 4)
      }
    }
  }
  const place = cell.tag && cell.tag !== 'in' ? cell.tag : 'below'
  const chipH = clamp(Math.min(width, height) * 0.085, 40, 78)
  const chipW = clamp(cell.w * 0.92, 120, Math.max(160, cell.w))
  let x = cell.x
  let y = cell.y + cell.h + titleGap
  let beside = false
  if (place === 'above') {
    y = cell.y - chipH - titleGap
  } else if (place === 'left') {
    x = cell.x - chipW - titleGap
    y = cell.y
    beside = true
  } else if (place === 'right') {
    x = cell.x + cell.w + titleGap
    y = cell.y
    beside = true
  }
  return {
    beside,
    box: {
      x: clamp(x, 4, width - chipW - 4),
      y: clamp(y, 4, height - chipH - 4),
      w: chipW,
      h: chipH
    }
  }
}

function wrapCaption(ctx: CanvasRenderingContext2D, label: string, maxW: number, maxLines: number): string[] {
  const chars = [...label]
  if (!chars.length || maxLines <= 0) return []
  const canBreak = (ch: string): boolean => /[、，。！？；：,.;:!?…\s\-—]/.test(ch)
  const lines: string[] = []
  let current = ''
  let breakAt = -1
  const pushLine = (text: string, ellipsis: boolean): void => {
    const value = ellipsis && text.length ? `${text.slice(0, Math.max(1, text.length - 1))}…` : text
    if (value) lines.push(value)
  }
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i]
    const next = current + ch
    if (current && ctx.measureText(next).width > maxW) {
      const last = lines.length + 1 >= maxLines
      if (breakAt >= 0) {
        const kept = current.slice(0, breakAt + 1).trimEnd()
        const leftover = current.slice(breakAt + 1)
        pushLine(kept, last && leftover.length + chars.length - i > 0)
        if (last) return lines
        current = leftover + ch
      } else {
        pushLine(current, last)
        if (last) return lines
        current = ch
      }
      breakAt = canBreak(ch) ? current.length - 1 : -1
    } else {
      current = next
      if (canBreak(ch)) breakAt = current.length - 1
    }
  }
  if (current && lines.length < maxLines) lines.push(current)
  return lines.filter(Boolean)
}

function wrapAuto(ctx: CanvasRenderingContext2D, label: string, maxW: number, maxLines: number): string[] {
  const cap = maxLines <= 0 ? 8 : Math.max(1, Math.floor(maxLines))
  if (ctx.measureText(label).width <= maxW) return [label]
  for (let n = 1; n <= cap; n += 1) {
    const lines = wrapCaption(ctx, label, maxW, n)
    const rendered = lines.join('').replace(/…$/, '')
    if (rendered.length >= label.length || n === cap) return lines
  }
  return wrapCaption(ctx, label, maxW, cap)
}

function paintVerticalChip(
  ctx: CanvasRenderingContext2D,
  box: SplitBox,
  label: string,
  opts: {
    size: number
    maxLines: number
    align: 'top' | 'middle'
    textAlign?: 'left' | 'center' | 'right'
    color?: string
    opacity?: number
    stroke?: number
  }
): void {
  ctx.save()
  const pad = Math.max(4, Math.min(box.w, box.h) * 0.06)
  const fs = clamp(opts.size, 10, 160)
  const color = opts.color || THEME.fg
  setType(ctx, fs, { weight: 750, color, align: 'center', baseline: 'middle' })
  const chars = [...label.replace(/\s+/g, '')]
  const charH = fs * 1.12
  const colW = fs * 1.28
  const innerH = Math.max(charH, box.h - pad * 2)
  const perCol =
    opts.maxLines > 0
      ? Math.max(1, Math.ceil(chars.length / Math.max(1, opts.maxLines)))
      : Math.max(1, Math.floor(innerH / charH))
  const cols = Math.max(1, Math.ceil(chars.length / perCol))
  const contentW = cols * colW
  const contentH = Math.min(perCol, chars.length) * charH
  const textAlign = opts.textAlign ?? 'center'
  const originX =
    textAlign === 'left'
      ? box.x + pad + contentW - colW / 2
      : textAlign === 'right'
        ? box.x + box.w - pad - colW / 2
        : box.x + box.w / 2 + (cols - 1) * (colW / 2)
  const originY =
    opts.align === 'top' ? box.y + pad + charH / 2 : box.y + box.h / 2 - contentH / 2 + charH / 2
  // 乘在调用方的透明度上（标题动画的淡入 / 跟着格子出场的淡出都在那里），原来直接覆盖掉了
  ctx.globalAlpha *= clamp(opts.opacity ?? 1, 0, 1)
  ctx.shadowColor = 'rgba(0,0,0,0.7)'
  ctx.shadowBlur = 8
  ctx.shadowOffsetY = 1
  const stroke = Math.max(0, opts.stroke ?? 0)
  chars.forEach((ch, index) => {
    const col = Math.floor(index / perCol)
    const row = index % perCol
    /**
     * 竖排多列时，中文传统是**从右往左**开列（originX 在最右，列号递增往左走）。
     *
     * 但 `perCol === 1` 时每个字各占一列、这个「竖排」实际只有一行 ——
     * 继续从右往左就是把横排文字倒着写：「要点」画成「点要」、「案例」画成「例案」。
     * 框高只够一个字时就会落到这条路上（侧边窄标题栏 + 短文案很容易触发），
     * 缩略图和成片上都能看到。这时列序必须反过来。
     */
    const colSlot = perCol > 1 ? col : cols - 1 - col
    const x = originX - colSlot * colW
    const y = originY + row * charH
    if (stroke > 0) {
      ctx.lineWidth = stroke
      ctx.strokeStyle = 'rgba(0,0,0,0.85)'
      ctx.lineJoin = 'round'
      ctx.miterLimit = 2
      ctx.strokeText(ch, x, y)
    }
    ctx.fillText(ch, x, y)
  })
  ctx.restore()
}

function paintKeywordChip(
  ctx: CanvasRenderingContext2D,
  box: SplitBox,
  label: string,
  opts: {
    size: number
    maxLines: number
    align: 'top' | 'middle'
    textAlign?: 'left' | 'center' | 'right'
    color?: string
    opacity?: number
    stroke?: number
    flow?: 'horizontal' | 'vertical'
  }
): void {
  if (opts.flow === 'vertical') {
    paintVerticalChip(ctx, box, label, opts)
    return
  }
  ctx.save()
  const pad = Math.max(4, Math.min(box.w, box.h) * 0.04)
  const maxW = Math.max(16, box.w - pad * 2)
  const fs = clamp(opts.size, 10, 160)
  const textAlign = opts.textAlign ?? 'center'
  const color = opts.color || THEME.fg
  setType(ctx, fs, { weight: 750, color, align: textAlign, baseline: 'middle' })
  const fitLines =
    opts.maxLines <= 0 ? Math.max(1, Math.min(8, Math.floor((box.h - pad * 2) / (fs * 1.18)))) : opts.maxLines
  const lines = wrapAuto(ctx, label, maxW, fitLines)
  const lineH = fs * 1.18
  const contentH = Math.max(lineH, lines.length * lineH)
  const top =
    opts.align === 'middle' ? box.y + box.h / 2 - contentH / 2 + lineH / 2 : box.y + pad + lineH / 2
  const x = textAlign === 'left' ? box.x + pad : textAlign === 'right' ? box.x + box.w - pad : box.x + box.w / 2
  /**
   * 乘在调用方的透明度上。原来是直接赋值，把 paintSplitLayout 里算好的标题透明度
   * （标题动画的淡入、跟着格子一起出场的淡出）整个覆盖成「标题不透明度」：
   * 「淡入」和「直接出现」画出来一模一样，格子都退场了标题还亮着、最后一帧硬切掉。
   */
  ctx.globalAlpha *= clamp(opts.opacity ?? 1, 0, 1)
  ctx.shadowColor = 'rgba(0,0,0,0.7)'
  ctx.shadowBlur = 8
  ctx.shadowOffsetY = 1
  const stroke = Math.max(0, opts.stroke ?? 0)
  lines.forEach((line, index) => {
    const y = top + index * lineH
    if (stroke > 0) {
      ctx.lineWidth = stroke
      ctx.strokeStyle = 'rgba(0,0,0,0.85)'
      ctx.lineJoin = 'round'
      ctx.miterLimit = 2
      ctx.strokeText(line, x, y)
    }
    ctx.fillText(line, x, y)
  })
  ctx.restore()
}

function paintMat(ctx: CanvasRenderingContext2D, cell: SplitCell, radius: number): void {
  if (!cell.mat) return
  const pad = cell.mat === 'polaroid' ? Math.min(cell.w, cell.h) * (cell.matPad ?? 0.06) : 6
  const extra = cell.mat === 'polaroid' ? pad * (cell.matFoot ?? 1.6) : pad
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.38)'
  ctx.shadowBlur = 18
  ctx.shadowOffsetY = 8
  ctx.fillStyle = '#f8fafc'
  addRoundRect(ctx, cell.x - pad, cell.y - pad, cell.w + pad * 2, cell.h + pad + extra, Math.min(cell.w, cell.h) * radius + pad)
  ctx.fill()
  ctx.restore()
}

function easeOutBounce(t: number): number {
  const p = clamp(t, 0, 1)
  const n1 = 7.5625
  const d1 = 2.75
  if (p < 1 / d1) return n1 * p * p
  if (p < 2 / d1) {
    const x = p - 1.5 / d1
    return n1 * x * x + 0.75
  }
  if (p < 2.5 / d1) {
    const x = p - 2.25 / d1
    return n1 * x * x + 0.9375
  }
  const x = p - 2.625 / d1
  return n1 * x * x + 0.984375
}

const DIAG_CORNERS = ['tl', 'tr', 'bl', 'br']

const DIAG_PARTNER: Record<string, string> = { tl: 'br', br: 'tl', tr: 'bl', bl: 'tr' }

/** 多种插值算法（供滑入等动画使用）。 */
export function applyEase(name: string, t: number): number {
  const p = clamp(t, 0, 1)
  const pow = Math.pow
  switch (name) {
    case 'linear':
      return p
    case 'easeIn':
      return p * p * p
    case 'easeOut':
      return 1 - pow(1 - p, 3)
    case 'easeInOut':
      return p < 0.5 ? 4 * p * p * p : 1 - pow(-2 * p + 2, 3) / 2
    case 'easeInQuad':
      return p * p
    case 'easeOutQuad':
      return 1 - (1 - p) * (1 - p)
    case 'easeInOutQuad':
      return p < 0.5 ? 2 * p * p : 1 - pow(-2 * p + 2, 2) / 2
    case 'easeInQuart':
      return p * p * p * p
    case 'easeOutQuart':
      return 1 - pow(1 - p, 4)
    case 'easeInOutQuart':
      return p < 0.5 ? 8 * p * p * p * p : 1 - pow(-2 * p + 2, 4) / 2
    case 'easeInSine':
      return 1 - Math.cos((p * Math.PI) / 2)
    case 'easeOutSine':
      return Math.sin((p * Math.PI) / 2)
    case 'easeInOutSine':
      return -(Math.cos(Math.PI * p) - 1) / 2
    case 'easeInExpo':
      return p <= 0 ? 0 : pow(2, 10 * p - 10)
    case 'easeOutExpo':
      return p >= 1 ? 1 : 1 - pow(2, -10 * p)
    case 'easeInOutExpo':
      if (p <= 0) return 0
      if (p >= 1) return 1
      return p < 0.5 ? pow(2, 20 * p - 10) / 2 : (2 - pow(2, -20 * p + 10)) / 2
    case 'easeInCirc':
      return 1 - Math.sqrt(1 - p * p)
    case 'easeOutCirc':
      return Math.sqrt(1 - pow(p - 1, 2))
    case 'easeInOutCirc':
      return p < 0.5
        ? (1 - Math.sqrt(1 - pow(2 * p, 2))) / 2
        : (Math.sqrt(1 - pow(-2 * p + 2, 2)) + 1) / 2
    case 'easeInBack': {
      const c1 = 1.70158
      const c3 = c1 + 1
      return c3 * p * p * p - c1 * p * p
    }
    case 'easeInOutBack': {
      const c1 = 1.70158
      const c2 = c1 * 1.525
      return p < 0.5
        ? (pow(2 * p, 2) * ((c2 + 1) * 2 * p - c2)) / 2
        : (pow(2 * p - 2, 2) * ((c2 + 1) * (p * 2 - 2) + c2) + 2) / 2
    }
    case 'easeInBounce':
      return 1 - easeOutBounce(1 - p)
    case 'easeInOutBounce':
      return p < 0.5 ? (1 - easeOutBounce(1 - 2 * p)) / 2 : (1 + easeOutBounce(2 * p - 1)) / 2
    case 'easeInElastic': {
      if (p === 0 || p === 1) return p
      const c4 = (2 * Math.PI) / 3
      return -pow(2, 10 * p - 10) * Math.sin((p * 10 - 10.75) * c4)
    }
    case 'easeOutElastic': {
      if (p === 0 || p === 1) return p
      const c4 = (2 * Math.PI) / 3
      return pow(2, -10 * p) * Math.sin((p * 10 - 0.75) * c4) + 1
    }
    // 「回弹·出」：原来缺这一项，落到 default 的 easeOut，面板上选了和默认的「缓出」一模一样
    case 'easeOutBack':
    case 'back':
      return easeOutBack(p)
    case 'bounce':
    case 'easeOutBounce':
      return easeOutBounce(p)
    case 'elastic':
      return applyEase('easeOutElastic', p)
    default:
      return easeOut(p)
  }
}

/** 对角线为界的半屏三角形（该角所在的一半）。 */
function diagHalfPoly(W: number, H: number, corner: string): Array<[number, number]> {
  if (corner === 'tr') return [[0, 0], [W, 0], [W, H]]
  if (corner === 'bl') return [[0, 0], [0, H], [W, H]]
  if (corner === 'tl') return [[0, 0], [W, 0], [0, H]]
  return [[W, 0], [W, H], [0, H]]
}

/**
 * 多层对角滑入：各层按层序错开、各自从角上滑满入场（后面的层在最上面，最后入场）；
 * 最后一层（最顶层）是「完整对角滑入」——同一个视频沿对角线分成两块，从对角两端同时滑入拼合。
 */
function paintDiagMaskSources(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  sources: SplitPaintSource[],
  values: MotionValues,
  time: number,
  duration = 5
): void {
  const bgOpacity = clamp(numParam(values, 'bgOpacity', 0), 0, 1)
  if (bgOpacity > 0) {
    dest.save()
    dest.globalAlpha = bgOpacity
    dest.fillStyle = strParam(values, 'bgColor', '#000000')
    dest.fillRect(0, 0, width, height)
    dest.restore()
  }
  if (!sources.length) return
  const ordered = [...sources].sort(
    (a, b) =>
      (a.lane ?? 1) - (b.lane ?? 1) ||
      (a.startSec ?? 0) - (b.startSec ?? 0) ||
      (a.kind === 'motion' ? 1 : 0) - (b.kind === 'motion' ? 1 : 0)
  )
  const cornerRaw = strParam(values, 'corner', 'cycle')
  const ease = strParam(values, 'ease', 'easeOut')
  const inSec = Math.max(0.05, numParam(values, 'inSec', 0.7))
  const stagger = Math.max(0, numParam(values, 'stagger', 0.14))
  const distance = clamp(numParam(values, 'distance', 1), 0, 3)
  const fit = strParam(values, 'fit', 'cover')
  const maxDim = Math.max(width, height)
  const diagLen = Math.max(1, Math.hypot(width, height))
  const count = ordered.length
  const topIndex = count - 1
  const usedCorners = new Set<string>()
  const travel = distance * maxDim * 0.7071

  // 卡点模式：入场的计时从播放头所在的那个拍点算起
  const win = resolvePhaseWindow({ values, time, duration: Math.max(0.05, duration), fallbackT: 1 })
  ordered.forEach((item, index) => {
    const corner = cornerRaw === 'cycle' ? DIAG_CORNERS[index % 4] : cornerRaw
    const isHero = index === topIndex
    const local = clamp((win.local - index * stagger) / inSec, 0, 1)
    const e = clamp(applyEase(ease, local), 0, 1)
    const alpha = clamp(item.opacity, 0, 1)
    if (alpha <= 0.001) return
    const srcW = Math.max(1, item.srcW ?? 16)
    const srcH = Math.max(1, item.srcH ?? 9)
    const s = fit === 'contain' ? Math.min(width / srcW, height / srcH) : Math.max(width / srcW, height / srcH)
    const box: SplitBox = {
      x: (width - srcW * s) / 2,
      y: (height - srcH * s) / 2,
      w: srcW * s,
      h: srcH * s
    }
    const off = travel * (1 - e)
    // 最顶层拼合完成后直接整幅绘制，避免对角两块的抗锯齿接缝。
    if (isHero && off <= 0.01) {
      dest.save()
      dest.globalCompositeOperation = 'source-over'
      dest.filter = 'none'
      dest.globalAlpha = alpha
      item.paint(dest, box)
      dest.restore()
      return
    }
    const parts = isHero ? [corner, DIAG_PARTNER[corner]] : [corner]
    for (const part of parts) {
      usedCorners.add(part)
      const poly = diagHalfPoly(width, height, part)
      const ux = part === 'tl' || part === 'bl' ? -1 : 1
      const uy = part === 'tl' || part === 'tr' ? -1 : 1
      dest.save()
      dest.globalCompositeOperation = 'source-over'
      dest.filter = 'none'
      dest.globalAlpha = alpha
      dest.translate(ux * off, uy * off)
      dest.beginPath()
      dest.moveTo(poly[0][0], poly[0][1])
      dest.lineTo(poly[1][0], poly[1][1])
      dest.lineTo(poly[2][0], poly[2][1])
      dest.closePath()
      dest.clip()
      item.paint(dest, box)
      dest.restore()
    }
  })

  if (boolParam(values, 'seam', false)) {
    const seamIn = clamp((time - topIndex * stagger) / inSec, 0, 1)
    if (seamIn > 0) {
      dest.save()
      dest.globalAlpha = seamIn
      dest.strokeStyle = strParam(values, 'seamColor', '#ffffff')
      dest.lineWidth = Math.max(1, numParam(values, 'seamWidth', 4))
      dest.beginPath()
      for (const corner of usedCorners) {
        const [x0, y0, x1, y1] =
          corner === 'tl' || corner === 'br' ? [width, 0, 0, height] : [0, 0, width, height]
        const tx = (x1 - x0) / diagLen
        const ty = (y1 - y0) / diagLen
        dest.moveTo(x0 - tx * diagLen, y0 - ty * diagLen)
        dest.lineTo(x1 + tx * diagLen, y1 + ty * diagLen)
      }
      dest.stroke()
      dest.restore()
    }
  }
}

/**
 * 多轨道条格滑入：把画面按条格分给各条轨道（按层序），每条轨道的素材占据一格，
 * 各格交替从上/下（或左/右）错开滑入 —— 与单层「条格错位滑入」同一原理，但是跨轨道的。
 */
function paintStripSlideSources(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  sources: SplitPaintSource[],
  values: MotionValues,
  time: number,
  duration = 5
): void {
  const bgOpacity = clamp(numParam(values, 'bgOpacity', 0), 0, 1)
  if (bgOpacity > 0) {
    dest.save()
    dest.globalAlpha = bgOpacity
    dest.fillStyle = strParam(values, 'bgColor', '#000000')
    dest.fillRect(0, 0, width, height)
    dest.restore()
  }
  if (!sources.length) return
  const ordered = [...sources].sort(
    (a, b) =>
      (a.lane ?? 1) - (b.lane ?? 1) ||
      (a.startSec ?? 0) - (b.startSec ?? 0) ||
      (a.kind === 'motion' ? 1 : 0) - (b.kind === 'motion' ? 1 : 0)
  )
  const axis = strParam(values, 'axis', 'v')
  const countParam = Math.round(clamp(numParam(values, 'count', 0), 0, 24))
  const count = Math.max(1, Math.min(countParam > 0 ? countParam : ordered.length, 24))
  const direction = strParam(values, 'direction', 'alternate')
  const orderMode = strParam(values, 'order', 'ltr')
  const ease = strParam(values, 'ease', 'easeOut')
  const distance = clamp(numParam(values, 'distance', 1), 0.1, 3)
  const inSec = Math.max(0.05, numParam(values, 'inSec', 0.6))
  const stagger = Math.max(0, numParam(values, 'stagger', 0.1))
  const fit = strParam(values, 'fit', 'cover')
  const size = axis === 'v' ? width / count : height / count

  // 每格的播放顺序
  const rank = new Map<number, number>()
  const order = Array.from({ length: count }, (_, i) => i)
  if (orderMode === 'rtl') order.forEach((i, k) => rank.set(i, count - 1 - k))
  else if (orderMode === 'center') {
    const mid = (count - 1) / 2
    order.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))
    order.forEach((i, k) => rank.set(i, k))
  } else if (orderMode === 'edges') {
    const mid = (count - 1) / 2
    order.sort((a, b) => Math.abs(b - mid) - Math.abs(a - mid))
    order.forEach((i, k) => rank.set(i, k))
  } else order.forEach((i, k) => rank.set(i, k))

  // 卡点模式：入场计时从播放头所在的那个拍点算起
  const win = resolvePhaseWindow({ values, time, duration: Math.max(0.05, duration), fallbackT: 1 })
  ordered.forEach((item, index) => {
    if (index >= count) return
    const step = rank.get(index) ?? index
    const local = clamp((win.local - step * stagger) / inSec, 0, 1)
    const e = clamp(applyEase(ease, local), 0, 1)
    const sign = direction === 'alternate' ? (index % 2 === 0 ? -1 : 1) : direction === 'up' ? -1 : 1
    const off = (1 - e) * size * distance * count * 0.5
    const srcW = Math.max(1, item.srcW ?? width)
    const srcH = Math.max(1, item.srcH ?? height)
    const s = fit === 'contain' ? Math.min(width / srcW, height / srcH) : Math.max(width / srcW, height / srcH)
    const box: SplitBox = {
      x: (width - srcW * s) / 2,
      y: (height - srcH * s) / 2,
      w: srcW * s,
      h: srcH * s
    }
    dest.save()
    dest.globalCompositeOperation = 'source-over'
    dest.filter = 'none'
    dest.globalAlpha = clamp(item.opacity, 0, 1)
    if (axis === 'v') dest.translate(0, sign * off)
    else dest.translate(sign * off, 0)
    dest.beginPath()
    if (axis === 'v') dest.rect(index * size, -height, size + 1, height * 3)
    else dest.rect(-width, index * size, width * 3, size + 1)
    dest.clip()
    item.paint(dest, box)
    dest.restore()
  })

  if (boolParam(values, 'seam', false)) {
    dest.save()
    // 缝隙线从第一帧就画出来，不要等全部滑入完才出现
    dest.globalAlpha = 1
    dest.strokeStyle = strParam(values, 'seamColor', '#ffffff')
    dest.lineWidth = Math.max(0.5, numParam(values, 'seamWidth', 1.5))
    dest.beginPath()
    for (let i = 1; i < count; i += 1) {
      if (axis === 'v') {
        dest.moveTo(i * size, 0)
        dest.lineTo(i * size, height)
      } else {
        dest.moveTo(0, i * size)
        dest.lineTo(width, i * size)
      }
    }
    dest.stroke()
    dest.restore()
  }
}

/**
 * 卡点逐格换层：竖分成 N 格，每个拍点闪一格并换到「下一层」的画面；
 * 一层格子全闪完，才开始下一轮（下一轮闪过的格子显示再下一层）—— 一层一层往下闪。
 */
function paintBeatLayerFlash(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  sources: SplitPaintSource[],
  values: MotionValues,
  time: number
): void {
  if (!sources.length) return
  // 层序：最上层在前（闪耀后往下换层）
  const layers = [...sources].sort(
    (a, b) =>
      (b.lane ?? 1) - (a.lane ?? 1) ||
      (b.startSec ?? 0) - (a.startSec ?? 0) ||
      (a.kind === 'motion' ? 1 : 0) - (b.kind === 'motion' ? 1 : 0)
  )
  const N = Math.max(1, Math.min(Math.round(clamp(numParam(values, 'count', 5), 2, 24)), 24))
  const orderMode = strParam(values, 'order', 'ltr')
  const interval = Math.max(0.05, numParam(values, 'interval', 0.5))
  const offset = Math.max(0, numParam(values, 'offset', 0))
  const flashOn = boolParam(values, 'flash', true)
  const flashColor = strParam(values, 'flashColor', '#ffffff')
  const flashStrength = clamp(numParam(values, 'flashStrength', 0.85), 0, 1)
  const flashSec = Math.max(0.01, numParam(values, 'flashSec', 0.14))
  const seamWidth = Math.max(0, numParam(values, 'seamWidth', 0))
  const seamColor = strParam(values, 'seamColor', '#000000')
  const rawBeats = Array.isArray((values as Record<string, unknown>).beats)
    ? ((values as Record<string, unknown>).beats as number[])
    : []
  const beats = rawBeats.length
    ? rawBeats.filter((b) => Number.isFinite(b)).sort((a, b) => a - b)
    : Array.from({ length: 240 }, (_, i) => offset + i * interval)
  // 到当前时间为止已经响过的拍点：count 决定闪到第几格、第几轮，lastBeat 用来算闪光衰减。
  // 注意外部传进来的 beats 没有按时间截断，这里必须自己截。
  const fired = beats.filter((b) => b <= time + 0.001)
  const count = fired.length
  const lastBeat = count > 0 ? fired[count - 1] : -Infinity
  const pass = Math.floor((count > 0 ? count - 1 : 0) / N)
  const stepIdx = count > 0 ? (count - 1) % N : -1
  // 闪光顺序 → 单元格下标（随机按轮次重新洗牌，所以每一层的顺序都不同）
  let cellOf: (k: number) => number
  if (orderMode === 'random') {
    const order = Array.from({ length: N }, (_, i) => i)
    let seed = 20240915 + pass * 7919
    const rnd = (): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648
      return seed / 2147483648
    }
    for (let i = order.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rnd() * (i + 1))
      const tmp = order[i]
      order[i] = order[j]
      order[j] = tmp
    }
    cellOf = (k) => order[k % N]
  } else if (orderMode === 'rtl') {
    cellOf = (k) => N - 1 - (k % N)
  } else {
    cellOf = (k) => k % N
  }
  const colW = width / N
  const bgOpacity = clamp(numParam(values, 'bgOpacity', 0), 0, 1)
  if (bgOpacity > 0) {
    dest.save()
    dest.globalAlpha = bgOpacity
    dest.fillStyle = strParam(values, 'bgColor', '#000000')
    dest.fillRect(0, 0, width, height)
    dest.restore()
  }
  for (let i = 0; i < N; i += 1) {
    // 这一格已经闪过的次数：本轮（第 pass 轮）已闪过的格 +1
    let flashed = pass
    if (stepIdx >= 0 && cellOf(stepIdx) === i) flashed = pass + 1
    else {
      for (let k = 0; k < stepIdx; k += 1) {
        if (cellOf(k) === i) {
          flashed = pass + 1
          break
        }
      }
    }
    const layerIdx = Math.max(0, Math.min(layers.length - 1, flashed))
    const item = layers[layerIdx]
    const srcW = Math.max(1, item.srcW ?? width)
    const srcH = Math.max(1, item.srcH ?? height)
    const s = Math.max(width / srcW, height / srcH)
    const box: SplitBox = {
      x: (width - srcW * s) / 2,
      y: (height - srcH * s) / 2,
      w: srcW * s,
      h: srcH * s
    }
    dest.save()
    dest.globalCompositeOperation = 'source-over'
    dest.filter = 'none'
    dest.globalAlpha = clamp(item.opacity, 0, 1)
    dest.beginPath()
    dest.rect(i * colW, 0, colW + 0.5, height)
    dest.clip()
    item.paint(dest, box)
    // 刚闪的那一格上叠一层闪光
    if (flashOn && stepIdx >= 0 && cellOf(stepIdx) === i && lastBeat > -Infinity) {
      const age = time - lastBeat
      if (age >= 0 && age < flashSec) {
        dest.globalAlpha = flashStrength * (1 - age / flashSec)
        dest.fillStyle = flashColor
        dest.fillRect(i * colW, 0, colW, height)
      }
    }
    dest.restore()
  }
  if (seamWidth > 0.2) {
    dest.save()
    dest.strokeStyle = seamColor
    dest.lineWidth = seamWidth
    dest.beginPath()
    for (let i = 1; i < N; i += 1) {
      dest.moveTo(i * colW, 0)
      dest.lineTo(i * colW, height)
    }
    dest.stroke()
    dest.restore()
  }
}

/**
 * 卡点扇形扫描换层：以左下角为圆心，扇形遮罩顺时针扫过（0→80° 常规、80→90° 慢扫），
 * 扇形内显示「下一层」，外面仍是「本层」；扫满 90° 后整屏换成下一层，再开始下一轮。
 */
function paintAngularSweep(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  sources: SplitPaintSource[],
  values: MotionValues,
  time: number
): void {
  if (!sources.length) return
  const layers = [...sources].sort(
    (a, b) =>
      (b.lane ?? 1) - (a.lane ?? 1) ||
      (b.startSec ?? 0) - (a.startSec ?? 0) ||
      (a.kind === 'motion' ? 1 : 0) - (b.kind === 'motion' ? 1 : 0)
  )
  const fastDeg = clamp(numParam(values, 'fastDeg', 80), 5, 89)
  const slowDeg = clamp(numParam(values, 'slowDeg', 10), 0, 45)
  const fastSec = Math.max(0.05, numParam(values, 'fastSec', 0.4))
  const slowSec = Math.max(0.05, numParam(values, 'slowSec', 0.5))
  const interval = Math.max(0.05, numParam(values, 'interval', 0.5))
  const offset = Math.max(0, numParam(values, 'offset', 0))
  const soften = clamp(numParam(values, 'soften', 0.3), 0, 1)
  const ease = strParam(values, 'ease', 'easeOut')
  const easeSlow = strParam(values, 'easeSlow', 'easeInOut')
  const align = strParam(values, 'align', 'equal')
  const edgeColor = strParam(values, 'edgeColor', '')
  const edgeWidth = Math.max(0, numParam(values, 'edgeWidth', 0))
  const pulse = clamp(numParam(values, 'pulse', 0.4), 0, 1)
  const pulseSec = Math.max(0.02, numParam(values, 'pulseSec', 0.12))

  const rawBeats = Array.isArray((values as Record<string, unknown>).beats)
    ? ((values as Record<string, unknown>).beats as number[])
    : []
  const beats = rawBeats.length
    ? rawBeats.filter((b) => Number.isFinite(b)).sort((a, b) => a - b)
    : Array.from({ length: 400 }, (_, i) => offset + i * interval)
  // 角度：常规段缓出 → 慢扫段缓入缓出（同一套曲线，两种对齐方式共用）
  const angleFor = (elapsed: number): number => {
    const e = Math.max(0, elapsed)
    const fastPart = clamp(applyEase(ease, Math.min(1, e / fastSec)), 0, 1)
    const slowRaw = slowDeg > 0 ? Math.min(1, Math.max(0, e - fastSec) / slowSec) : 1
    const slowPart = clamp(applyEase(easeSlow, slowRaw), 0, 1)
    return Math.min(90, fastDeg * fastPart + (slowDeg > 0 ? slowDeg * slowPart : 90 - fastDeg))
  }

  // 铺满整屏地画某一层（paintWedge 会在扇形遮罩里调它，所以必须先声明）
  const drawLayer = (item: SplitPaintSource, ctx: CanvasRenderingContext2D = dest): void => {
    const srcW = Math.max(1, item.srcW ?? width)
    const srcH = Math.max(1, item.srcH ?? height)
    const s = Math.max(width / srcW, height / srcH)
    const box: SplitBox = {
      x: (width - srcW * s) / 2,
      y: (height - srcH * s) / 2,
      w: srcW * s,
      h: srcH * s
    }
    ctx.save()
    ctx.globalCompositeOperation = 'source-over'
    ctx.filter = 'none'
    ctx.globalAlpha = clamp(item.opacity, 0, 1)
    item.paint(ctx, box)
    ctx.restore()
  }

  const bgOpacity = clamp(numParam(values, 'bgOpacity', 0), 0, 1)
  if (bgOpacity > 0) {
    dest.save()
    dest.globalAlpha = bgOpacity
    dest.fillStyle = strParam(values, 'bgColor', '#000000')
    dest.fillRect(0, 0, width, height)
    dest.restore()
  }

  const radius = Math.hypot(width, height) * 1.6
  const pivotY = height
  const startAngle = -Math.PI / 2
  const feather = soften * Math.min(width, height) * 0.012
  const paintWedge = (item: SplitPaintSource, angle: number): void => {
    if (angle <= 0.05) return
    const end = startAngle + (Math.min(90, angle) * Math.PI) / 180
    // 柔化只该落在扫描前缘上：遮罩从正左方（画面外）扫起，再并上画面下方一整块（也在画面外），
    // 否则贴着画面左边 / 底边的两条边也会糊出一道半透明，扫满那一下底边还会跳一下
    paintSoftMasked(
      dest,
      width,
      height,
      feather,
      (ctx) => {
        ctx.beginPath()
        ctx.moveTo(0, pivotY)
        ctx.arc(0, pivotY, radius, -Math.PI, end, false)
        ctx.closePath()
        ctx.rect(-radius, pivotY, radius * 2, radius)
      },
      (ctx) => drawLayer(item, ctx)
    )
    if (edgeWidth > 0.2 && edgeColor) {
      dest.save()
      dest.strokeStyle = edgeColor
      dest.lineWidth = edgeWidth
      dest.globalAlpha = 0.9
      dest.beginPath()
      dest.moveTo(0, pivotY)
      dest.lineTo(Math.cos(end) * radius, pivotY + Math.sin(end) * radius)
      dest.stroke()
      dest.restore()
    }
  }

  // 扫满 90° 的扇形盖住整个画面，它之前的层和扇形都看不见了：从最后一个扫满的画起
  // （原来每帧把响过的每一拍都重画一遍，片段越往后越慢；柔化遮罩每画一层还要多两次整帧合成）
  if (align === 'clipStart') {
    // 按素材起点：每层从「自己开始出现的那一刻」起扫（素材起点已对齐卡点标记）
    const byStart = [...layers].sort((a, b) => (a.startSec ?? 0) - (b.startSec ?? 0))
    const angles = byStart.map((item, i) => (i === 0 ? 90 : angleFor(item.localSec ?? time)))
    let first = 0
    for (let i = 1; i < byStart.length; i += 1) if (angles[i] >= 90) first = i
    drawLayer(byStart[first])
    for (let i = first + 1; i < byStart.length; i += 1) paintWedge(byStart[i], angles[i])
  } else {
    // 等长：所有层同一时间范围，卡点标记各自启动一轮扫描（可多层同时进行）
    const started: number[] = []
    for (const beat of beats) {
      if (beat > time + 0.0001) break
      started.push(angleFor(time - beat))
    }
    let first = -1
    for (let k = 0; k < started.length; k += 1) if (started[k] >= 90 && Math.min(layers.length - 1, k + 1) > 0) first = k
    drawLayer(layers[first < 0 ? 0 : Math.min(layers.length - 1, first + 1)])
    for (let k = first + 1; k < started.length; k += 1) {
      const idxReveal = Math.min(layers.length - 1, k + 1)
      if (idxReveal === 0) continue
      paintWedge(layers[idxReveal], started[k])
    }
  }

  // 拍点闪光（用最近一次卡点时间）
  const lastBeat = (() => {
    let last = -Infinity
    for (const beat of beats) {
      if (beat <= time + 0.0001) last = beat
    }
    return last
  })()
  if (pulse > 0.01 && lastBeat > -Infinity && time - lastBeat < pulseSec) {
    // k：拍点之后的衰减（1 → 0）。辉光贴在扇形当前的前缘上，圆心是左下角 (0, height)，
    // 所以 hx/hy 就是从圆心沿 end 方向推 0.45 个画面宽度。
    const k = clamp(1 - (time - lastBeat) / pulseSec, 0, 1)
    const end = startAngle + (Math.min(90, angleFor(time - lastBeat)) * Math.PI) / 180
    const hx = Math.cos(end) * width * 0.45
    const hy = height + Math.sin(end) * width * 0.45
    const g = dest.createRadialGradient(hx, hy, 0, hx, hy, radius * 0.4)
    g.addColorStop(0, 'rgba(255,255,255,' + (pulse * k * 0.5).toFixed(3) + ')')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    dest.save()
    dest.globalCompositeOperation = 'lighter'
    dest.fillStyle = g
    dest.fillRect(0, 0, width, height)
    dest.restore()
  }
}
/**
 * 圆形开场（卡点）：圆形遮罩从四角之一放大，圆内显示「下层素材」，圆外仍是「本层素材」；
 * 每个卡点启动一个圆（可同时在放大），铺满全屏即完成该层切换。
 */
function paintCircleOpen(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  sources: SplitPaintSource[],
  values: MotionValues,
  time: number
): void {
  if (!sources.length) return
  const layers = [...sources].sort(
    (a, b) =>
      (b.lane ?? 1) - (a.lane ?? 1) ||
      (b.startSec ?? 0) - (a.startSec ?? 0) ||
      (a.kind === 'motion' ? 1 : 0) - (b.kind === 'motion' ? 1 : 0)
  )
  const cornerMode = strParam(values, 'corner', 'auto')
  const growSec = Math.max(0.05, numParam(values, 'growSec', 0.6))
  const startSize = clamp(numParam(values, 'startSize', 0.06), 0, 1)
  const ease = strParam(values, 'ease', 'easeOut')
  const soften = clamp(numParam(values, 'soften', 0.25), 0, 1)
  /**
   * 光圈宽度按短边归一化（基准 1080）。原来是裸像素直接喂给 `lineWidth`，
   * 于是同一个数值在 4K 上只有 1080p 一半的相对粗细、在 540p 预览上又粗一倍 ——
   * 预览和成片长得不一样。基准取 1080 让既有工程在 1080p 下观感不变。
   */
  const ringWidth = (Math.max(0, numParam(values, 'ringWidth', 0)) / 1080) * Math.min(width, height)
  const ringColor = strParam(values, 'ringColor', '#ffffff')
  const ringGlow = clamp(numParam(values, 'ringGlow', 0.5), 0, 1)
  const interval = Math.max(0.05, numParam(values, 'interval', 0.5))
  const offset = Math.max(0, numParam(values, 'offset', 0))

  const rawBeats = Array.isArray((values as Record<string, unknown>).beats)
    ? ((values as Record<string, unknown>).beats as number[])
    : []
  const beats = rawBeats.length
    ? rawBeats.filter((b) => Number.isFinite(b)).sort((a, b) => a - b)
    : Array.from({ length: 400 }, (_, i) => offset + i * interval)

  const maxR = Math.hypot(width, height)
  const minR = Math.max(1, startSize * maxR)
  const corners: Array<[number, number]> = [
    [0, 0],
    [width, 0],
    [width, height],
    [0, height]
  ]
  const startOf = (k: number): number => {
    const idx = Math.min(layers.length - 1, k + 1)
    const [cx, cy] = corners[
      cornerMode === 'auto'
        ? ((k % 4) + 4) % 4
        : cornerMode === 'tr'
          ? 1
          : cornerMode === 'br'
            ? 2
            : cornerMode === 'bl'
              ? 3
              : 0
    ]
    return idx * 0 + 0 + (cx + cy) * 0 + idx
  }
  void startOf

  const drawLayer = (item: SplitPaintSource, ctx: CanvasRenderingContext2D = dest): void => {
    const srcW = Math.max(1, item.srcW ?? width)
    const srcH = Math.max(1, item.srcH ?? height)
    const s = Math.max(width / srcW, height / srcH)
    const box: SplitBox = {
      x: (width - srcW * s) / 2,
      y: (height - srcH * s) / 2,
      w: srcW * s,
      h: srcH * s
    }
    ctx.save()
    ctx.globalCompositeOperation = 'source-over'
    ctx.filter = 'none'
    ctx.globalAlpha = clamp(item.opacity, 0, 1)
    item.paint(ctx, box)
    ctx.restore()
  }

  const bgOpacity = clamp(numParam(values, 'bgOpacity', 0), 0, 1)
  if (bgOpacity > 0) {
    dest.save()
    dest.globalAlpha = bgOpacity
    dest.fillStyle = strParam(values, 'bgColor', '#000000')
    dest.fillRect(0, 0, width, height)
    dest.restore()
  }

  // 柔化边缘的宽度；圆多放大这么一圈，放大完成时柔化的那圈也正好出了画面（不在对角留一块半透明）
  const feather = soften * Math.min(width, height) * 0.01
  const fullR = maxR + feather * 3
  const growOf = (k: number): number => clamp(applyEase(ease, Math.min(1, (time - (beats[k] as number)) / growSec)), 0, 1)
  /**
   * 本层铺满；每个卡点各画一个「圆内 = 下层」的圆。
   * 放大完成的圆盖住整个画面，它之前的层和圆都看不见了：从最后一个放大完成的圆画起
   * （原来每帧把响过的每一拍都重画一遍，片段越往后越慢；柔化遮罩每画一层还要多两次整帧合成）。
   */
  let first = -1
  for (let k = 0; k < beats.length; k += 1) {
    if ((beats[k] as number) > time + 0.0001) break
    if (Math.min(layers.length - 1, k + 1) > 0 && growOf(k) >= 1) first = k
  }
  drawLayer(layers[first < 0 ? 0 : Math.min(layers.length - 1, first + 1)])
  for (let k = first + 1; k < beats.length; k += 1) {
    const beat = beats[k]
    if (beat > time + 0.0001) break
    const idx = Math.min(layers.length - 1, k + 1)
    if (idx === 0) continue
    const p = growOf(k)
    const r = minR + (fullR - minR) * p
    const corner = cornerMode === 'auto' ? ((k % 4) + 4) % 4 : cornerMode === 'tr' ? 1 : cornerMode === 'br' ? 2 : cornerMode === 'bl' ? 3 : 0
    const [cx, cy] = corners[corner]
    paintSoftMasked(
      dest,
      width,
      height,
      feather,
      (ctx) => {
        ctx.beginPath()
        ctx.arc(cx, cy, r, 0, Math.PI * 2)
      },
      (ctx) => drawLayer(layers[idx], ctx)
    )
    if (ringWidth > 0.2) {
      dest.save()
      dest.strokeStyle = ringColor
      dest.lineWidth = ringWidth
      if (ringGlow > 0.01) {
        dest.shadowColor = ringColor
        dest.shadowBlur = ringWidth * 4 * ringGlow
      }
      dest.beginPath()
      dest.arc(cx, cy, r, 0, Math.PI * 2)
      dest.stroke()
      dest.restore()
    }
  }
}
/**
 * 列轮播：竖分为 N 列，每列内是若干视频小格按固定随机素材持续滚动（自上而下/自下而上），
 * 素材取自下层所有可见视频轨 —— 类似竖版轮播墙；列与小格都有错开，边缘自动淡出。
 */
function paintColumnRoll(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  sources: SplitPaintSource[],
  values: MotionValues,
  time: number
): void {
  if (!sources.length) return
  // 背景：列缝、小格间距和边缘淡出处露出来的底色（0 = 透出下层）。原来面板上有这两项、绘制时不读
  const bgOpacity = clamp(numParam(values, 'bgOpacity', 0), 0, 1)
  if (bgOpacity > 0.002) {
    dest.save()
    dest.globalAlpha = bgOpacity
    dest.fillStyle = strParam(values, 'bgColor', '#000000')
    dest.fillRect(0, 0, width, height)
    dest.restore()
  }
  const hash01 = (x: number): number => {
    const n = Math.sin(x * 12.9898 + 78.233) * 43758.5453
    return n - Math.floor(n)
  }
  const roundRectPath = (x: number, y: number, w: number, h: number, r: number): void => {
    const rr = Math.max(0, Math.min(r, Math.min(w, h) / 2))
    dest.beginPath()
    dest.moveTo(x + rr, y)
    dest.lineTo(x + w - rr, y)
    dest.quadraticCurveTo(x + w, y, x + w, y + rr)
    dest.lineTo(x + w, y + h - rr)
    dest.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
    dest.lineTo(x + rr, y + h)
    dest.quadraticCurveTo(x, y + h, x, y + h - rr)
    dest.lineTo(x, y + rr)
    dest.quadraticCurveTo(x, y, x + rr, y)
    dest.closePath()
  }
  const horizontal = strParam(values, 'axis', 'v') === 'h'
  const lines = Math.round(clamp(numParam(values, 'cols', 6), 1, 12))
  const dirMode = strParam(values, 'direction', 'alternate')
  const speed = numParam(values, 'speed', 0.35) * (horizontal ? width : height)
  const aspectKey = strParam(values, 'aspect', '9:16')
  const aspectVal =
    aspectKey === '1:1'
      ? 1
      : aspectKey === '4:3'
        ? 4 / 3
        : aspectKey === '3:4'
          ? 3 / 4
          : aspectKey === '16:9'
            ? 16 / 9
            : aspectKey === '9:16'
              ? 9 / 16
              : 0
  const tileRatio = clamp(numParam(values, 'tileRatio', 0.26), 0.05, 1)
  const gapRatio = clamp(numParam(values, 'gap', 0.02), 0, 0.5)
  const colGapRatio = clamp(numParam(values, 'colGap', 0.06), 0, 0.6)
  const stagger = clamp(numParam(values, 'stagger', 0.4), 0, 1)
  const fit = strParam(values, 'fit', 'cover')
  const fade = clamp(numParam(values, 'fade', 0.5), 0, 1)
  const reversePick = boolParam(values, 'reversePick', false)
  const radius = clamp(numParam(values, 'radius', 0.08), 0, 0.5)
  const strokeW = Math.max(0, numParam(values, 'strokeW', 0))
  const strokeColor = strParam(values, 'strokeColor', '#ffffff')
  const titleIn = boolParam(values, 'titleIn', true)
  const titleUnder = boolParam(values, 'titleUnder', false)
  const titleText = strParam(values, 'titleText', '').trim()
  const titleSize = clamp(numParam(values, 'titleSize', 0.12), 0.02, 0.5)
  const titleColor = strParam(values, 'titleColor', '#ffffff')
  const titleGlow = clamp(numParam(values, 'titleGlow', 0.5), 0, 1.5)
  const titleStrokeW = Math.max(0, numParam(values, 'titleStroke', 0))
  const titleStrokeColor = strParam(values, 'titleStrokeColor', '#000000')

  // 垂直于运动方向的一条"列/行"的尺寸
  const lineSpan = (horizontal ? height : width) / lines
  const inset = (colGapRatio * lineSpan) / 2
  const crossSpan = Math.max(2, lineSpan - inset * 2) // 列宽（竖版）/ 行高（横版）
  const mainSpan =
    aspectVal > 0
      ? horizontal
        ? crossSpan * aspectVal
        : crossSpan / aspectVal
      : horizontal
        ? crossSpan * 1.6
        : height * tileRatio
  const textSize = Math.max(8, crossSpan * titleSize)
  const underSpace = titleUnder ? textSize * 1.9 : 0
  const pitch = mainSpan + underSpace + Math.max(0, crossSpan * gapRatio)
  const fontMain = `700 ${Math.round(textSize)}px "Noto Sans SC","Microsoft YaHei",sans-serif`
  const band = Math.max(1, (horizontal ? width : height) * 0.08 * fade)
  const total = horizontal ? width : height

  for (let l = 0; l < lines; l += 1) {
    const dir = dirMode === 'alternate' ? (l % 2 === 0 ? 1 : -1) : dirMode === 'up' ? -1 : 1
    const scroll = time * speed * dir
    const phase = ((((l * stagger) % 1) + 1) % 1) * pitch
    const first = Math.floor((-scroll - phase) / pitch) - 1
    const count = Math.ceil(total / pitch) + 2
    for (let k = first; k <= first + count; k += 1) {
      const pos = scroll + phase + k * pitch
      if (pos > total || pos + mainSpan + underSpace < 0) continue
      const pickSeed = l * 131.7 + k * 17.3 + (reversePick ? 5.1 : 0)
      const pick = sources[Math.floor(hash01(pickSeed) * sources.length) % sources.length]
      const tileX = horizontal ? pos : l * lineSpan + inset
      const tileY = horizontal ? l * lineSpan + inset : pos
      const tileW = horizontal ? mainSpan : crossSpan
      const tileH = horizontal ? crossSpan : mainSpan
      const srcW = Math.max(1, pick.srcW ?? width)
      const srcH = Math.max(1, pick.srcH ?? height)
      const s =
        fit === 'contain'
          ? Math.min(tileW / srcW, tileH / srcH)
          : Math.max(tileW / srcW, tileH / srcH)
      const box: SplitBox = {
        x: tileX + (tileW - srcW * s) / 2,
        y: tileY + (tileH - srcH * s) / 2,
        w: srcW * s,
        h: srcH * s
      }
      const edge = clamp(
        Math.min((pos + mainSpan) / band, (total - pos) / band),
        0,
        1
      )
      const label = titleText || pick.label || ''
      dest.save()
      dest.globalAlpha = edge
      roundRectPath(tileX, tileY, tileW, tileH, crossSpan * radius)
      dest.save()
      dest.clip()
      dest.globalAlpha = edge * clamp(pick.opacity, 0, 1)
      pick.paint(dest, box)
      dest.restore()
      if (strokeW > 0.2) {
        dest.strokeStyle = strokeColor
        dest.lineWidth = strokeW
        roundRectPath(tileX, tileY, tileW, tileH, crossSpan * radius)
        dest.stroke()
      }
      if (label && (titleIn || titleUnder)) {
        dest.font = fontMain
        dest.textAlign = 'center'
        dest.textBaseline = 'middle'
        dest.lineJoin = 'round'
        const cx = tileX + tileW / 2
        const insideY = tileY + tileH * 0.82
        const underY = tileY + tileH + textSize * 0.95
        if (titleIn) {
          if (titleGlow > 0.01) {
            dest.shadowColor = titleColor
            dest.shadowBlur = textSize * 0.6 * titleGlow
          }
          if (titleStrokeW > 0.2) {
            dest.lineWidth = titleStrokeW
            dest.strokeStyle = titleStrokeColor
            dest.strokeText(label, cx, insideY, tileW * 0.92)
          }
          dest.fillStyle = titleColor
          dest.fillText(label, cx, insideY, tileW * 0.92)
        }
        if (titleUnder) {
          if (titleGlow > 0.01) {
            dest.shadowColor = titleColor
            dest.shadowBlur = textSize * 0.6 * titleGlow
          }
          if (titleStrokeW > 0.2) {
            dest.lineWidth = titleStrokeW
            dest.strokeStyle = titleStrokeColor
            dest.strokeText(label, cx, underY, tileW * 0.92)
          }
          dest.fillStyle = titleColor
          dest.fillText(label, cx, underY, tileW * 0.92)
        }
      }
      dest.restore()
    }
  }
}

/**
 * 卡片缩放上移：最下层素材变成圆角卡片，两层同时缩小并整体上移
 * （上层通常是抠像人物，以底边为基准缩放，像站在卡片上）。
 */
/**
 * 卡片顶部素材展示（放在人物轨之上的轨道）：
 * row 并排 / pan 平移轮播 / drop 滑入滑出 / scan 扫描展示。
 */
/** 稳定伪随机（mulberry32）：同一个 seed 每次渲染结果一致，不会逐帧乱跳。 */
function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * 一条“条带”的成形评分：条内每块的宽高比偏离它自己的目标比例多少（越小越好）。
 * 这是 squarified treemap 的核心判据。
 * 多轨左右滑入卡片组：
 * 每张素材是一个带比例/描边/阴影的卡片，位置**错落不重叠**、大小不一；
 * 动画为 入场（左/右滑入）→ 展示（静止或漂浮/微旋）→ 出场（原路返回或向前推出）；
 * 展示时可随机换素材，标题可放在卡片下方或卡片内。
 */
/** 画一张圆角卡片：源画面按 fit 填进去，绕卡片中心旋转。 */
function drawFxCard(
  dest: CanvasRenderingContext2D,
  item: SplitPaintSource,
  box: SplitBox,
  width: number,
  height: number,
  angle: number,
  alpha: number,
  radius: number,
  fit: string,
  shadow = 18
): void {
  if (alpha <= 0.002 || box.w <= 0.5 || box.h <= 0.5) return
  const cx = box.x + box.w / 2
  const cy = box.y + box.h / 2
  dest.save()
  dest.globalAlpha *= clamp(item.opacity, 0, 1) * clamp(alpha, 0, 1)
  dest.translate(cx, cy)
  if (angle) dest.rotate((angle * Math.PI) / 180)
  const local: SplitBox = { x: -box.w / 2, y: -box.h / 2, w: box.w, h: box.h }
  if (shadow > 0) {
    dest.save()
    dest.shadowColor = 'rgba(0,0,0,0.5)'
    dest.shadowBlur = shadow
    dest.shadowOffsetY = shadow * 0.35
    dest.fillStyle = 'rgba(0,0,0,0.9)'
    addRoundRect(dest, local.x, local.y, local.w, local.h, radius)
    dest.fill()
    dest.restore()
  }
  addRoundRect(dest, local.x, local.y, local.w, local.h, radius)
  dest.clip()
  const srcW = Math.max(1, item.srcW ?? width)
  const srcH = Math.max(1, item.srcH ?? height)
  item.paint(dest, fitBox(srcW, srcH, local, fit))
  dest.restore()
}

/**
 * 多轨传送带：所有画面层排成一条横向卡片带，整体从右往左匀速走，走完一层接下一层循环。
 * 轨道越多，带子上的卡片越多；卡片宽度 / 间距 / 高度 / 倾斜都可调。
 */
function paintConveyor(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  sources: SplitPaintSource[],
  values: MotionValues,
  time: number
): void {
  if (!sources.length) return
  const bgA = clamp(numParam(values, 'bgOpacity', 1), 0, 1)
  if (bgA > 0.002) {
    dest.save()
    dest.globalAlpha = bgA
    dest.fillStyle = strParam(values, 'bgColor', '#050506')
    dest.fillRect(0, 0, width, height)
    dest.restore()
  }
  const ordered = [...sources].sort(
    (a, b) => (a.lane ?? 1) - (b.lane ?? 1) || (a.startSec ?? 0) - (b.startSec ?? 0)
  )
  const n = ordered.length
  const cardW = clamp(numParam(values, 'cardW', 0.38), 0.12, 0.9) * width
  const cardH = clamp(numParam(values, 'cardH', 0.56), 0.16, 0.9) * height
  const gap = clamp(numParam(values, 'gap', 0.035), 0, 0.3) * width
  const y = clamp(numParam(values, 'y', 0.52), 0.1, 0.9) * height
  const speed = clamp(numParam(values, 'speed', 0.12), 0.01, 0.8) * width
  const tilt = clamp(numParam(values, 'tilt', 0), -30, 30)
  const radius = clamp(numParam(values, 'round', 0.06), 0, 0.5) * Math.min(cardW, cardH)
  const fit = strParam(values, 'fit', 'cover')
  const step = cardW + gap
  const shift = Math.max(0, time) * speed
  const slot = Math.floor(shift / step)
  const local = shift - slot * step
  const first = -1
  const last = Math.ceil(width / step) + 1
  for (let k = first; k <= last; k += 1) {
    const idx = ((k + slot) % n + n) % n
    const box: SplitBox = { x: k * step - local, y: y - cardH / 2, w: cardW, h: cardH }
    drawFxCard(dest, ordered[idx], box, width, height, tilt, 1, radius, fit)
  }
  // 左右边缘压暗，带子走出画面更自然
  const edge = Math.min(width * 0.12, 160)
  for (const side of [0, 1]) {
    const g = dest.createLinearGradient(side === 0 ? 0 : width, 0, side === 0 ? edge : width - edge, 0)
    g.addColorStop(0, 'rgba(5,5,6,0.92)')
    g.addColorStop(1, 'rgba(5,5,6,0)')
    dest.save()
    dest.fillStyle = g
    dest.fillRect(side === 0 ? 0 : width - edge, 0, edge, height)
    dest.restore()
  }
}

/**
 * 镜头拉远到视频矩阵：开始主画面铺满，随后镜头拉远，主画面缩进中心格，
 * 其余画面层在四周展开成矩阵；矩阵可正常排、倾斜排或上下错位。
 */
function paintMatrixZoom(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  sources: SplitPaintSource[],
  values: MotionValues,
  time: number
): void {
  if (!sources.length) return
  const bgA = clamp(numParam(values, 'bgOpacity', 1), 0, 1)
  if (bgA > 0.002) {
    dest.save()
    dest.globalAlpha = bgA
    dest.fillStyle = strParam(values, 'bgColor', '#050506')
    dest.fillRect(0, 0, width, height)
    dest.restore()
  }
  const cols = Math.round(clamp(numParam(values, 'cols', 3), 2, 4))
  const rows = Math.round(clamp(numParam(values, 'rows', 3), 2, 4))
  const gap = clamp(numParam(values, 'gap', 0.018), 0, 0.08) * Math.min(width, height)
  const cellW = Math.max(2, (width - gap * (cols + 1)) / cols)
  const cellH = Math.max(2, (height - gap * (rows + 1)) / rows)
  const radius = clamp(numParam(values, 'round', 0.035), 0, 0.3) * Math.min(cellW, cellH)
  const fit = strParam(values, 'fit', 'cover')
  const mode = strParam(values, 'layout', 'normal')
  const tilt = clamp(numParam(values, 'tilt', 12), 0, 30)
  const stagger = clamp(numParam(values, 'stagger', 0.05), 0, 0.2) * cellH
  const zoomSec = Math.max(0.2, numParam(values, 'zoomSec', 1.35))
  const holdSec = Math.max(0, numParam(values, 'holdSec', 0.3))
  const u = clamp((Math.max(0, time) - holdSec) / zoomSec, 0, 1)
  const z = u * u * (3 - 2 * u)
  const mainMode = strParam(values, 'mainMode', 'auto')
  const main =
    mainMode === 'first'
      ? sources[0]
      : mainMode === 'last'
        ? sources[sources.length - 1]
        : (sources.find((item) => item.hasAudio) ?? sources[0])
  const centerCol = Math.floor((cols - 1) / 2)
  const centerRow = Math.floor((rows - 1) / 2)
  const centerIndex = centerRow * cols + centerCol
  const centerBox: SplitBox = {
    x: gap + centerCol * (cellW + gap),
    y: gap + centerRow * (cellH + gap),
    w: cellW,
    h: cellH
  }
  const ordered = [...sources].sort(
    (a, b) => (a.lane ?? 1) - (b.lane ?? 1) || (a.startSec ?? 0) - (b.startSec ?? 0)
  )
  // 四周的格子先出现（从中心往外展开），主画面最后画，保证中心格不被别的层盖住
  for (let i = 0; i < cols * rows; i += 1) {
    if (i === centerIndex) continue
    const col = i % cols
    const row = Math.floor(i / cols)
    const dx = col - centerCol
    const dy = row - centerRow
    const dist = Math.max(Math.abs(dx), Math.abs(dy))
    const delay = Math.min(0.55, dist * 0.11)
    const a = clamp((z - delay) / Math.max(0.08, 1 - delay), 0, 1)
    if (a <= 0.002) continue
    const finalBox: SplitBox = {
      x: gap + col * (cellW + gap),
      y: gap + row * (cellH + gap),
      w: cellW,
      h: cellH
    }
    const box: SplitBox = {
      x: finalBox.x + (width / 2 - (finalBox.x + cellW / 2)) * (1 - z) * 0.55,
      y: finalBox.y + (height / 2 - (finalBox.y + cellH / 2)) * (1 - z) * 0.55,
      w: cellW * (0.78 + 0.22 * z),
      h: cellH * (0.78 + 0.22 * z)
    }
    if (mode === 'stagger') box.y += (row % 2 === 0 ? -1 : 1) * stagger * (1 - z * 0.35)
    const angle =
      mode === 'tilt' ? (col - (cols - 1) / 2) * tilt : mode === 'stagger' ? (row % 2 === 0 ? -1 : 1) * tilt * 0.35 : 0
    drawFxCard(dest, ordered[i % ordered.length], box, width, height, angle * z, a, radius, fit, 14)
  }
  const mainBox: SplitBox = {
    x: centerBox.x * z,
    y: centerBox.y * z,
    w: width + (centerBox.w - width) * z,
    h: height + (centerBox.h - height) * z
  }
  const mainAngle =
    mode === 'tilt' ? (centerCol - (cols - 1) / 2) * tilt * z : mode === 'stagger' ? tilt * 0.35 * z : 0
  drawFxCard(dest, main, mainBox, width, height, mainAngle, 1, radius * z, fit, 0)
}

/**
 * 抽卡展示：最下层素材当主画面正常铺满；上面几层在**展示框底部叠成一摞**（只从框的
 * 下边缘露出一点，露出多少、层间距、倾斜、横向错位都可调，所以看得出是叠加）。
 * 然后按顺序把一摞里的素材**向上抽出**到展示框上半区展示（左上角有标题 / 小标题），
 * 展示完再**回落**回那一摞，接着抽下一层，直到最后一层。
 * 整个展示框可以整体位移（含移出画面外）。
 */
function paintPullCardsSources(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  sources: SplitPaintSource[],
  values: MotionValues,
  time: number,
  duration: number
): void {
  if (sources.length === 0) return
  const el = Math.max(0, time)
  const dur = Math.max(0.001, duration)

  // ── 主画面（a-roll）：默认自动认「带声音的那一层」，找不到就用最下层；也可以指定第几层 ──
  const baseMode = strParam(values, 'baseMode', 'auto')
  const baseIndex = Math.round(clamp(numParam(values, 'baseIndex', 1), 1, 12))
  let baseIdx = 0
  if (baseMode === 'index') {
    baseIdx = Math.min(sources.length - 1, Math.max(0, baseIndex - 1))
  } else {
    const hit = sources.findIndex((item) => Boolean(item.hasAudio))
    baseIdx = hit >= 0 ? hit : 0
  }
  const base = sources[baseIdx]
  if (base) {
    // 主画面正常铺满整幅（不做任何缩放变形）
    const baseBox = fitBox(
      base.srcW ?? width,
      base.srcH ?? height,
      { x: 0, y: 0, w: width, h: height },
      strParam(values, 'baseFit', 'cover')
    )
    dest.save()
    dest.globalAlpha = clamp(base.opacity, 0, 1)
    base.paint(dest, baseBox)
    dest.restore()
  }
  // 其余层 = 叠加卡（按原顺序保留）
  const cards = sources.filter((_, index) => index !== baseIdx)
  if (cards.length === 0) return

  // ── 节奏：抽出 → 展示 → 回落，一段接一段到最后一层（共用时间表）──
  const reverse = strParam(values, 'order', 'last') !== 'first'
  // seq = 抽出顺序；seq[0] 是最先被抽出来的那一层
  const seq = reverse ? [...cards].reverse() : [...cards]
  const n = seq.length
  const schedule = resolveSplitSchedule({
    values,
    count: n,
    time: el,
    duration: dur,
    keys: { entry: 'pullSec', hold: 'holdSec', exit: 'dropSec', perSegment: 'holdList' }
  })
  const shownIndex = schedule.index
  const k = schedule.k
  const contentAlpha = schedule.contentAlpha
  if (contentAlpha <= 0.002) return

  /**
   * ── 展示形状由「比例预设」决定，展示框再由内部组件反算 ──
   * 卡片宽 = 卡片宽度参数；卡片高 = 卡片宽 ÷ **比例预设**（16:9 / 4:3 / 1:1 / 3:4 / 9:16 / 自定义）。
   * 素材不管什么比例，都按**自身比例等比缩放后裁剪**填满这张卡（cover，不拉伸）。
   * 展示框 = 边距 + 标题区 + 卡片 + 底部露出的叠加区 + 边距。
   */
  const presetMode = strParam(values, 'cardAspect', '1.7778')
  const parsedAspect = Number(presetMode)
  const cardAspect =
    Number.isFinite(parsedAspect) && parsedAspect > 0
      ? clamp(parsedAspect, 0.15, 6)
      : clamp(numParam(values, 'cardRatio', 1.7778), 0.15, 6)
  const cardW = clamp(numParam(values, 'cardW', 0.5), 0.08, 1.3) * width
  const cardSizeOf = (_item?: SplitPaintSource): { w: number; h: number } => ({
    w: cardW,
    h: cardW / cardAspect
  })
  const peek = clamp(numParam(values, 'peek', 0.03), 0.002, 0.12) * height
  const peekZone = peek * cards.length

  // 标题放在「展示位置的顶部」时，框里要先让出标题区的高度
  const titleAtTop = strParam(values, 'titlePos', 'card') === 'top'
  const titleSizePx = Math.max(8, clamp(numParam(values, 'titleSize', 0.042), 0.01, 0.2) * height)
  const subSizePx = Math.max(7, clamp(numParam(values, 'subtitleSize', 0.024), 0.008, 0.12) * height)
  const hasSub = strParam(values, 'subtitleText', '').trim().length > 0
  const headerH0 = titleAtTop ? titleSizePx * 1.9 + (hasSub ? subSizePx * 1.7 : 0) : 0
  // 边距按**画面**比例算（和参数标签一致）
  const pad = clamp(numParam(values, 'pad', 0.025), 0, 0.25) * width

  /**
   * 展示框 = 边距 + 标题区 + 卡片 + 底部露出的叠加区 + 边距（完全由内部组件算出来，尺寸稳定）。
   * 框的**底边固定**（frameY 就是底边位置），所以不管素材什么比例，一摞都不会上下抖。
   */
  const frameW = cardW + pad * 2
  const frameH = pad + headerH0 + cardSizeOf().h + peekZone + pad
  const posX = clamp(numParam(values, 'posX', 0), -0.9, 0.9) * width
  const posY = clamp(numParam(values, 'posY', 0), -0.9, 0.9) * height
  const frameBottom = clamp(numParam(values, 'frameY', 0.95), 0, 1.2) * height + posY
  const frameBox: SplitBox = {
    x: width / 2 - frameW / 2 + posX,
    y: frameBottom - frameH,
    w: frameW,
    h: frameH
  }

  const radius = clamp(numParam(values, 'radius', 0.03), 0, 0.2) * Math.min(width, height)
  const shadowBlur = Math.max(0, numParam(values, 'shadowBlur', 26))
  const shadowAlpha = clamp(numParam(values, 'shadowAlpha', 0.45), 0, 1)
  const shadowColor = strParam(values, 'shadowColor', '#000000')
  const strokeW = Math.max(0, numParam(values, 'strokeW', 0))
  const strokeColor = strParam(values, 'strokeColor', '#ffffff')
  // 卡片已经是素材自身的比例了，cover/contain 结果一样；留着是为了万一卡片被别的参数改形
  const fit = strParam(values, 'fit', 'cover')
  const panX = clamp(numParam(values, 'panX', 0), -0.5, 0.5)
  const panY = clamp(numParam(values, 'panY', 0), -0.5, 0.5)
  const frameRadius = Math.min(radius * 2, Math.min(frameW, frameH) / 2)

  // 框底 + 边框（contentAlpha：全部展示完选「只留主画面」时整体淡出）
  dest.save()
  if (shadowAlpha > 0.01 && shadowBlur > 0.5) {
    dest.save()
    dest.shadowColor = shadowColor
    dest.shadowBlur = shadowBlur
    dest.shadowOffsetY = shadowBlur * 0.25
    dest.globalAlpha = shadowAlpha * contentAlpha
    dest.fillStyle = '#000000'
    addRoundRect(dest, frameBox.x, frameBox.y, frameBox.w, frameBox.h, frameRadius)
    dest.fill()
    dest.restore()
  }
  const frameBgOpacity = clamp(numParam(values, 'frameBgOpacity', 0.28), 0, 1)
  if (frameBgOpacity > 0.002) {
    dest.globalAlpha = frameBgOpacity * contentAlpha
    dest.fillStyle = strParam(values, 'frameBg', '#0b0f16')
    addRoundRect(dest, frameBox.x, frameBox.y, frameBox.w, frameBox.h, frameRadius)
    dest.fill()
    dest.globalAlpha = 1
  }
  const frameBorderW = Math.max(0, numParam(values, 'frameBorderW', 2))
  dest.restore()

  const tilt = clamp(numParam(values, 'tilt', 0), -12, 12)
  const xJitter = clamp(numParam(values, 'xJitter', 0), -0.08, 0.08) * width
  const headerH = headerH0

  /** 展示区：框里除标题区和底部叠加区之外的那块，卡片在其中居中 */
  const displayBox: SplitBox = {
    x: frameBox.x + pad,
    y: frameBox.y + pad + headerH,
    w: Math.max(2, cardW),
    h: Math.max(2, frameBox.h - pad * 2 - headerH - peekZone)
  }
  /** 每张卡按**素材自身比例**定尺寸，在展示区里居中（比例一致时正好填满） */
  const cardRectOf = (item: SplitPaintSource | undefined): SplitBox => {
    const size = cardSizeOf(item)
    return {
      x: displayBox.x + (displayBox.w - size.w) / 2,
      y: displayBox.y + (displayBox.h - size.h) / 2,
      w: size.w,
      h: size.h
    }
  }

  /**
   * 一摞里第 orderIndex 层的位置：每层顶边依次高出 peek（露出等高的一条，整齐阶梯），
   * 卡片再按自己的比例决定高度。位置只跟层号有关 —— 抽走一层时这一摞**不动**。
   */
  const pileRectOf = (orderIndex: number, item: SplitPaintSource | undefined): SplitBox => {
    const size = cardSizeOf(item)
    const cx = frameBox.x + frameBox.w / 2 + orderIndex * xJitter
    return {
      x: cx - size.w / 2,
      y: frameBox.y + frameBox.h - peek * (orderIndex + 1),
      w: size.w,
      h: size.h
    }
  }

  const drawCard = (
    item: SplitPaintSource,
    rect: SplitBox,
    rotateDeg: number,
    alpha: number,
    withShadow: boolean
  ): void => {
    if (alpha <= 0.002 || rect.w <= 1 || rect.h <= 1) return
    const r = Math.min(radius, Math.min(rect.w, rect.h) / 2)
    dest.save()
    dest.translate(rect.x + rect.w / 2, rect.y + rect.h / 2)
    dest.rotate((rotateDeg * Math.PI) / 180)
    dest.globalAlpha = alpha * clamp(item.opacity, 0, 1)
    if (withShadow && shadowAlpha > 0.01 && shadowBlur > 0.5) {
      dest.save()
      dest.shadowColor = shadowColor
      dest.shadowBlur = shadowBlur * 0.8
      dest.shadowOffsetY = shadowBlur * 0.2
      dest.globalAlpha = alpha * shadowAlpha
      dest.fillStyle = '#000000'
      addRoundRect(dest, -rect.w / 2, -rect.h / 2, rect.w, rect.h, r)
      dest.fill()
      dest.restore()
      dest.globalAlpha = alpha * clamp(item.opacity, 0, 1)
    }
    const local: SplitBox = { x: -rect.w / 2, y: -rect.h / 2, w: rect.w, h: rect.h }
    // 卡片底色：素材比例和展示框不一致时留出来的边就是这块底色（不是拉伸）
    const cardBgOpacity = clamp(numParam(values, 'cardBgOpacity', 1), 0, 1)
    if (cardBgOpacity > 0.002) {
      dest.save()
      dest.globalAlpha = alpha * cardBgOpacity
      dest.fillStyle = strParam(values, 'cardBg', '#0b0f16')
      addRoundRect(dest, local.x, local.y, local.w, local.h, r)
      dest.fill()
      dest.restore()
      dest.globalAlpha = alpha * clamp(item.opacity, 0, 1)
    }
    addRoundRect(dest, local.x, local.y, local.w, local.h, r)
    dest.save()
    dest.clip()
    // 素材按**自身比例**等比缩放后再按卡片裁剪：cover = 裁掉超出部分填满卡片，不拉伸
    item.paint(
      dest,
      fitBox(item.srcW ?? width, item.srcH ?? height, local, fit, 1, panX, panY)
    )
    dest.restore()
    if (strokeW > 0.2) {
      dest.strokeStyle = strokeColor
      dest.lineWidth = strokeW
      addRoundRect(dest, local.x, local.y, local.w, local.h, r)
      dest.stroke()
    }
    dest.restore()
  }

  // 一摞（先画后面的，再把前面的压上来）；正在抽的那张不画在这里
  const rotateOf = (orderIndex: number): number => tilt * (orderIndex % 2 === 0 ? -1 : 1)
  const paperColor = strParam(values, 'paperColor', '#1b2430')
  // 抽出的顺序 ↔ 一摞里的格子：**最先抽的那张在最里面（最上面那一格）**，
  // 所以它往上抽时是从前面所有层的后面钻出来，一眼看得出是从这一摞里抽的
  const shown = seq[shownIndex]
  dest.save()
  addRoundRect(dest, frameBox.x, frameBox.y, frameBox.w, frameBox.h, frameRadius)
  dest.clip()
  // 先铺一层「纸背」：某张被抽走的那个格子露出来的是纸背，而不是空成框底色
  dest.fillStyle = paperColor
  dest.globalAlpha = contentAlpha
  for (let slot = seq.length - 1; slot >= 0; slot -= 1) {
    const back = pileRectOf(slot, seq[0])
    addRoundRect(dest, back.x, back.y, back.w, back.h, Math.min(radius, Math.min(back.w, back.h) / 2))
    dest.fill()
  }
  dest.globalAlpha = 1
  // 按格子从里到外画：正在抽的那张画在**它自己那一格**上，抽出时从前面那几层后面钻出来
  for (let slot = seq.length - 1; slot >= 0; slot -= 1) {
    const pullIndex = seq.length - 1 - slot
    const item = seq[pullIndex]
    if (!item) continue
    if (pullIndex !== shownIndex || !shown) {
      drawCard(item, pileRectOf(slot, item), rotateOf(slot), contentAlpha, false)
      continue
    }
    // 从它在一摞里的位置**原尺寸向上滑到**展示区，再滑回来
    const from = pileRectOf(slot, shown)
    const to = cardRectOf(shown)
    const t = applyEase('easeInOut', k)
    const rect: SplitBox = {
      x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t,
      w: from.w + (to.w - from.w) * t,
      h: from.h + (to.h - from.h) * t
    }
    drawCard(shown, rect, rotateOf(slot) * (1 - t), contentAlpha, k > 0.02)

    // 展示画面的左上角：标题 + 小标题（完全抽出来才显示，回落时淡出）
    const titleAlpha = clamp((k - 0.6) / 0.3, 0, 1)
    if (titleAlpha > 0.002) {
      const lines = strParam(values, 'titleText', '')
        .split(/[|\n]/)
        .map((line) => line.trim())
      const subs = strParam(values, 'subtitleText', '')
        .split(/[|\n]/)
        .map((line) => line.trim())
      const title = (lines[shownIndex] || shown.label || '').trim()
      const subtitle = (subs[shownIndex] ?? '').trim()
      if (title || subtitle) {
        const titleSize = titleSizePx
        const subSize = subSizePx
        const titlePad = clamp(numParam(values, 'titlePad', 0.05), 0, 0.2) * Math.min(width, height)
        // 位置：跟着画面（左上一角）还是放在展示位置的顶部（图片已经让出了顶部空间）
        const baseX = titleAtTop ? displayBox.x + titlePad : rect.x + titlePad
        const baseY = titleAtTop ? displayBox.y - headerH + titleSize * 0.55 : rect.y + titlePad
        const x = baseX
        const maxW = Math.max(20, (titleAtTop ? displayBox.w : rect.w) - titlePad * 2)
        const barOpacity = clamp(numParam(values, 'titleBgOpacity', 0.35), 0, 1)
        if (barOpacity > 0.01) {
          const barW = Math.min(maxW, Math.max(titleSize * 4, (title.length + (subtitle.length ? 4 : 0)) * titleSize * 0.6))
          const barH = titleSize * 1.35 + (subtitle ? subSize * 1.5 : 0) + titleSize * 0.4
          dest.save()
          dest.globalAlpha = titleAlpha * barOpacity
          dest.fillStyle = strParam(values, 'titleBg', '#000000')
          addRoundRect(dest, x - titleSize * 0.4, baseY - titleSize * 0.35, barW, barH, titleSize * 0.35)
          dest.fill()
          dest.restore()
        }
        const glow = clamp(numParam(values, 'titleGlow', 0.2), 0, 1.5)
        const strokeW2 = Math.max(0, numParam(values, 'titleStroke', 0))
        const strokeColor2 = strParam(values, 'titleStrokeColor', '#000000')
        dest.save()
        dest.globalAlpha = titleAlpha
        if (title) {
          drawSplitCaption(
            dest,
            title,
            x,
            baseY + titleSize * 0.7,
            maxW,
            titleSize,
            strParam(values, 'titleColor', '#ffffff'),
            glow,
            strokeW2,
            strokeColor2,
            'left'
          )
        }
        if (subtitle) {
          drawSplitCaption(
            dest,
            subtitle,
            x,
            baseY + titleSize * 1.35 + subSize * 0.5,
            maxW,
            subSize,
            strParam(values, 'subtitleColor', '#cbd5e1'),
            glow * 0.5,
            strokeW2 * 0.6,
            strokeColor2,
            'left'
          )
        }
        dest.restore()
      }
    }
  }
  dest.restore()

  // 框的边框画在最上层，抽出的卡片不会盖住框线
  if (frameBorderW > 0.2) {
    dest.save()
    dest.globalAlpha = contentAlpha
    dest.strokeStyle = strParam(values, 'frameBorder', '#7dd3fc')
    dest.lineWidth = frameBorderW
    addRoundRect(dest, frameBox.x, frameBox.y, frameBox.w, frameBox.h, frameRadius)
    dest.stroke()
    dest.restore()
  }
}

/**
 * 资料叠加：多层素材从画面下方外面升起，按阶梯错开叠成一摞（上面每层都露出顶部一条，
 * 像一摞资料），上方有标题；然后从最前面一张开始，展示完就向左滑出画面、露出下一张，
 * 直到最后一张滑走。
 */
function paintDocStackSources(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  sources: SplitPaintSource[],
  values: MotionValues,
  time: number,
  duration: number
): void {
  if (sources.length === 0) return
  const el = Math.max(0, time)
  const dur = Math.max(0.001, duration)

  // 最底层素材（a-roll）默认当正常画面铺满显示，不参与叠卡
  const keepBase = strParam(values, 'bottomMode', 'normal') !== 'all'
  const base = keepBase ? sources[0] : undefined
  const cards = keepBase ? sources.slice(1) : sources
  if (base) {
    const baseBox = fitBox(
      base.srcW ?? width,
      base.srcH ?? height,
      { x: 0, y: 0, w: width, h: height },
      strParam(values, 'baseFit', 'cover')
    )
    dest.save()
    dest.globalAlpha = clamp(base.opacity, 0, 1)
    base.paint(dest, baseBox)
    dest.restore()
  }
  const total = cards.length
  if (total === 0) return

  /**
   * ── 节奏：整摞入场（只做一次）→ 每张展示 → 逐张滑出 ──
   * 时间表由共用模块算，所以和「多轨抽卡展示」用同一套参数语义：
   * 时间来源(固定/卡点)、每张展示时长(可逐段)、超出片段自动压缩、全部展示完后的收尾。
   */
  const schedule = resolveSplitSchedule({
    values,
    count: total,
    time: el,
    duration: dur,
    keys: { entry: 'inSec', hold: 'holdSec', exit: 'slideSec', perSegment: 'holdList', stagger: 'inStagger' },
    entryOnce: true
  })
  // 每张的入场进度（整组一起进，可逐张错开）与滑出进度（滑出去就不再回来）
  const entryT = (index: number): number =>
    applyEase(
      'easeOut',
      clamp((el - index * schedule.staggerSec) / Math.max(Number.EPSILON, schedule.entrySpan), 0, 1)
    )
  const keepLast = strParam(values, 'afterMode', 'keep') === 'keep'
  const exitT = (index: number): number =>
    keepLast && index === total - 1 ? 0 : index < schedule.index ? 1 : index === schedule.index ? schedule.exitT : 0
  const contentAlpha = schedule.contentAlpha
  if (contentAlpha <= 0.002) return

  // ── 叠放排版 ──
  const ratioOf = (index: number): number => {
    const mode = strParam(values, 'aspectMode', 'auto')
    if (mode === 'auto') {
      const item = cards[index]
      const sw = item?.srcW ?? width
      const sh = item?.srcH ?? height
      return sh > 0 && sw > 0 ? sw / sh : 1.33
    }
    const parsed = Number(mode)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : clamp(numParam(values, 'aspectRatio', 1.33), 0.2, 5)
  }
  const cardW = clamp(numParam(values, 'cardW', 0.62), 0.15, 0.98) * width
  // 整摞的底边位置（画面比），默认压在画面偏下，别顶到中间
  const baseBottom = clamp(numParam(values, 'bottomY', 0.93), 0.2, 1.2) * height
  const step = clamp(numParam(values, 'step', 0.045), 0, 0.14) * height
  const depthScale = clamp(numParam(values, 'depthScale', 0.03), 0, 0.2)
  const tilt = clamp(numParam(values, 'tilt', 1.6), -14, 14)
  const xJitter = clamp(numParam(values, 'xJitter', 0.012), -0.1, 0.1) * width
  const enterDist = clamp(numParam(values, 'enterDist', 0.9), 0.1, 1.5) * height
  const exitDir = strParam(values, 'exitDir', 'left') === 'right' ? 1 : -1
  const exitDist = clamp(numParam(values, 'exitDist', 1.15), 0.5, 1.9) * width
  const radius = clamp(numParam(values, 'radius', 0.035), 0, 0.2) * Math.min(width, height)
  const fit = strParam(values, 'fit', 'cover')
  const strokeW = Math.max(0, numParam(values, 'strokeW', 0))
  const strokeColor = strParam(values, 'strokeColor', '#ffffff')
  const shadowBlur = Math.max(0, numParam(values, 'shadowBlur', 24))
  const shadowAlpha = clamp(numParam(values, 'shadowAlpha', 0.42), 0, 1)
  const shadowColor = strParam(values, 'shadowColor', '#000000')
  const exitFade = boolParam(values, 'exitFade', false)

  const bgOpacity = clamp(numParam(values, 'bgOpacity', 0), 0, 1) * contentAlpha
  if (bgOpacity > 0.002) {
    dest.save()
    dest.globalAlpha = bgOpacity
    dest.fillStyle = strParam(values, 'bgColor', '#000000')
    dest.fillRect(0, 0, width, height)
    dest.restore()
  }

  // 前面还有几张没走（连续值）：每张滑出时，后面的那摞平滑往下落一格
  const slotOf = (index: number): number => {
    let slot = 0
    for (let j = 0; j < index; j += 1) slot += 1 - exitT(j)
    return slot
  }

  const drawCard = (item: SplitPaintSource, rect: SplitBox, rotateDeg: number, alpha: number): void => {
    if (alpha <= 0.002 || rect.w <= 1 || rect.h <= 1) return
    const r = Math.min(radius, Math.min(rect.w, rect.h) / 2)
    dest.save()
    dest.translate(rect.x + rect.w / 2, rect.y + rect.h / 2)
    dest.rotate((rotateDeg * Math.PI) / 180)
    dest.globalAlpha = alpha * clamp(item.opacity, 0, 1)
    if (shadowAlpha > 0.01 && shadowBlur > 0.5) {
      dest.save()
      dest.shadowColor = shadowColor
      dest.shadowBlur = shadowBlur
      dest.shadowOffsetY = shadowBlur * 0.22
      dest.globalAlpha = alpha * shadowAlpha
      dest.fillStyle = '#000000'
      addRoundRect(dest, -rect.w / 2, -rect.h / 2, rect.w, rect.h, r)
      dest.fill()
      dest.restore()
      dest.globalAlpha = alpha * clamp(item.opacity, 0, 1)
    }
    const local: SplitBox = { x: -rect.w / 2, y: -rect.h / 2, w: rect.w, h: rect.h }
    addRoundRect(dest, local.x, local.y, local.w, local.h, r)
    dest.save()
    dest.clip()
    item.paint(dest, fitBox(item.srcW ?? width, item.srcH ?? height, local, fit))
    dest.restore()
    if (strokeW > 0.2) {
      dest.strokeStyle = strokeColor
      dest.lineWidth = strokeW
      addRoundRect(dest, local.x, local.y, local.w, local.h, r)
      dest.stroke()
    }
    dest.restore()
  }

  // 从最后一张开始画（最底下），最前面那张最后画，所以它压住后面那摞
  let stackTop = Number.POSITIVE_INFINITY
  for (let index = total - 1; index >= 0; index -= 1) {
    const item = cards[index]
    if (!item) continue
    const inT = entryT(index)
    const outT = exitT(index)
    if (outT >= 1) continue
    const slot = slotOf(index)
    const scale = Math.max(0.05, 1 - slot * depthScale) * (0.95 + 0.05 * inT)
    const w = cardW * scale
    const h = w / Math.max(0.1, ratioOf(index))
    const cx =
      width / 2 +
      slot * xJitter +
      outT * exitDist * exitDir +
      (1 - inT) * 0
    // 底边对齐基准线：后面的往上错开，形成阶梯露头
    const cy = baseBottom - slot * step - h / 2 + (1 - inT) * enterDist
    const rect: SplitBox = { x: cx - w / 2, y: cy - h / 2, w, h }
    const alpha = (exitFade && outT > 0 ? 1 - outT : 1) * contentAlpha
    drawCard(item, rect, tilt * (index % 2 === 0 ? 1 : -1), alpha)
    if (outT < 1) stackTop = Math.min(stackTop, rect.y)
  }

  // ── 上方标题（跟随每张素材 / 固定一条）──
  const titleMode = strParam(values, 'titleMode', 'perCard')
  if (titleMode === 'off') return
  let front = -1
  for (let i = 0; i < total; i += 1) {
    if (exitT(i) < 1) {
      front = i
      break
    }
  }
  if (front < 0) return
  const lines = strParam(values, 'titleText', '')
    .split(/[|\n]/)
    .map((line) => line.trim())
  const custom = titleMode === 'fixed' ? (lines.find((line) => line && line !== '-') ?? '') : lines[front] ?? ''
  if (custom === '-') return
  const label = custom || cards[front]?.label || ''
  if (!label) return
  const titleSize = Math.max(8, clamp(numParam(values, 'titleSize', 0.05), 0.01, 0.25) * height)
  const titleGap = Math.max(0, numParam(values, 'titleGap', 0.02) * height)
  const titlePos = strParam(values, 'titlePos', 'above')
  const frontSlot = slotOf(front)
  const frontW = cardW * Math.max(0.05, 1 - frontSlot * depthScale)
  const frontCy = baseBottom - frontSlot * step - frontW / Math.max(0.1, ratioOf(front)) / 2
  const anchorY =
    titlePos === 'inside'
      ? frontCy - (frontW / Math.max(0.1, ratioOf(front))) / 2 + titleSize * 1.4
      : (Number.isFinite(stackTop) ? stackTop - titleGap - titleSize * 0.8 : frontCy - titleSize)
  const maxW = Math.max(40, width * 0.92)
  // 最后一张滑走时标题一起淡出
  const titleAlpha =
    entryT(front) * (front === total - 1 ? 1 - exitT(front) : 1) * contentAlpha
  if (titleAlpha <= 0.002) return
  const titleBgOpacity = clamp(numParam(values, 'titleBgOpacity', 0), 0, 1)
  if (titleBgOpacity > 0.01) {
    dest.save()
    dest.globalAlpha = titleAlpha * titleBgOpacity
    dest.font = `700 ${Math.round(titleSize)}px "Noto Sans SC","Microsoft YaHei",sans-serif`
    const textW = Math.min(maxW, dest.measureText(label).width)
    const padX = titleSize * 0.5
    const padY = titleSize * 0.3
    addRoundRect(
      dest,
      width / 2 - (textW + padX * 2) / 2,
      anchorY - titleSize * 0.35 - padY,
      textW + padX * 2,
      titleSize + padY * 2,
      Math.min((titleSize + padY * 2) / 2, titleSize * 0.45)
    )
    dest.fillStyle = strParam(values, 'titleBg', '#000000')
    dest.fill()
    dest.restore()
  }
  dest.save()
  dest.globalAlpha = titleAlpha
  drawSplitCaption(
    dest,
    label,
    width / 2,
    anchorY,
    maxW,
    titleSize,
    strParam(values, 'titleColor', '#ffffff'),
    clamp(numParam(values, 'titleGlow', 0.35), 0, 1.5),
    Math.max(0, numParam(values, 'titleStroke', 0)),
    strParam(values, 'titleStrokeColor', '#000000'),
    'center'
  )
  dest.restore()
}

function paintSlideCardsSources(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  sources: SplitPaintSource[],
  values: MotionValues,
  time: number,
  progress: number,
  duration: number
): void {
  const total = sources.length
  if (total === 0) return

  // ── 时序（三段式：入场 → 展示 → 出场）──
  const dur = Math.max(0.001, duration)
  const easeInName = strParam(values, 'easeIn', 'easeOut')
  const easeOutName = strParam(values, 'easeOut', 'easeIn')
  // 卡点模式：整段动画压进播放头所在的那两个拍点之间
  const win = resolvePhaseWindow({ values, time, duration: dur, fallbackT: progress })
  const bySeconds = strParam(values, 'phaseMode', 'ratio') === 'seconds'
  let inT = clamp(numParam(values, 'inRatio', 0.3), 0, 0.95)
  let outT = clamp(numParam(values, 'outRatio', 0.25), 0, 0.95)
  if (bySeconds) {
    inT = clamp(numParam(values, 'inSec', 0.7) / win.span, 0, 0.95)
    outT = clamp(numParam(values, 'outSec', 0.6) / win.span, 0, 0.95)
  }
  const delayT = clamp(numParam(values, 'delay', 0) / win.span, 0, 0.95)
  const t = win.t
  let shown = 1
  let exitFrac = 0
  if (t < delayT) shown = 0
  else if (t < delayT + inT) shown = clamp(applyEase(easeInName, (t - delayT) / Math.max(0.0001, inT)), 0, 1)
  else if (t > 1 - outT) {
    shown = 1
    exitFrac = clamp(applyEase(easeOutName, (t - (1 - outT)) / Math.max(0.0001, outT)), 0, 1)
  }

  // ── 舞台（默认铺满整幅画面）──
  const areaW = clamp(numParam(values, 'areaW', 1), 0.2, 1) * width
  const areaX = (width - areaW) / 2
  const areaY = clamp(numParam(values, 'areaY', 0), 0, 0.8) * height
  const areaH = clamp(numParam(values, 'areaH', 1), 0.15, 1) * height
  const gap = Math.max(0, numParam(values, 'gap', 0) * width)
  const radius = clamp(numParam(values, 'radius', 0.04), 0, 0.5) * Math.min(areaW, areaH)
  const fit = strParam(values, 'fit', 'cover')
  const layout = strParam(values, 'layout', 'brick')
  const sizeVar = clamp(numParam(values, 'sizeVar', 0), 0, 0.5)
  const strokeW = Math.max(0, numParam(values, 'strokeW', 0))
  const strokeColor = strParam(values, 'strokeColor', '#ffffff')
  const shadowBlur = Math.max(0, numParam(values, 'shadowBlur', 22))
  const shadowX = numParam(values, 'shadowX', 0)
  const shadowY = numParam(values, 'shadowY', 10)
  const shadowColor = strParam(values, 'shadowColor', '#000000')
  const shadowAlpha = clamp(numParam(values, 'shadowAlpha', 0.45), 0, 1)

  // 标题（下方模式要在格子里**单独预留**标题带，不能压到别的卡片）
  const titleMode = strParam(values, 'titleMode', 'below')
  const titleSize = Math.max(8, clamp(numParam(values, 'titleSize', 0.045), 0.01, 0.3) * height)
  const titleColor = strParam(values, 'titleColor', '#ffffff')
  const titleGlow = clamp(numParam(values, 'titleGlow', 0.35), 0, 1.5)
  const titleStrokeW = Math.max(0, numParam(values, 'titleStroke', 0))
  const titleStrokeColor = strParam(values, 'titleStrokeColor', '#000000')
  const titleBg = strParam(values, 'titleBg', '#000000')
  const titleBgOpacity = clamp(numParam(values, 'titleBgOpacity', 0), 0, 1)
  const titleGap = Math.max(0, numParam(values, 'titleGap', 0.012) * height)
  const titleLines = strParam(values, 'titleText', '')
    .split(/[|\n]/)
    .map((item) => item.trim())
  const titleReserve = titleMode === 'below' ? titleSize * 1.5 + titleGap : 0

  // ── 铺满布局：按格子比例预设**搜索**行列数，行内按权重分宽 → 铺满、缝错落、大小不一 ──
  const aspectMode = strParam(values, 'aspectMode', 'mixed')
  const customRatio = clamp(numParam(values, 'aspectRatio', 1.33), 0.2, 5)
  const aspectTarget = ((): number => {
    if (aspectMode === 'auto') return 1.25
    if (aspectMode === 'mixed') return 1.2
    if (aspectMode === 'custom') return customRatio
    const parsed = Number(aspectMode)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 1.25
  })()
  // 比例优先时每张卡片用的比例（mixed = 依次轮换预设，保证每张不一样）
  const MIXED_RATIOS = [1, 4 / 3, 3 / 4, 16 / 9, 9 / 16, 3 / 2]
  const ratioOf = (item: SplitPaintSource | undefined, index: number): number => {
    if (aspectMode === 'auto') {
      const sw = item?.srcW ?? width
      const sh = item?.srcH ?? height
      return sh > 0 && sw > 0 ? sw / sh : customRatio
    }
    if (aspectMode === 'mixed') return MIXED_RATIOS[index % MIXED_RATIOS.length] ?? aspectTarget
    if (aspectMode === 'custom') return customRatio
    const parsed = Number(aspectMode)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : customRatio
  }
  // 卡片数：**独立于图层数**——可以比轨道多，素材不够就重复使用
  const cardParam = Math.round(numParam(values, 'count', 0))
  const stage = cardParam > 0 ? Math.max(1, cardParam) : total

  // ── 随机素材顺序（稳定；展示中可按 swapSec 换一批）──
  const shuffle = boolParam(values, 'shuffle', true)
  const swapSec = Math.max(0, numParam(values, 'swapSec', 0))
  const orderRand = seededRandom(20260916)
  const baseOrder = sources.map((_, index) => index)
  if (shuffle) {
    for (let i = baseOrder.length - 1; i > 0; i -= 1) {
      const j = Math.floor(orderRand() * (i + 1))
      const tmp = baseOrder[i] as number
      baseOrder[i] = baseOrder[j] as number
      baseOrder[j] = tmp
    }
  }
  const swapRound = swapSec > 0 && shown >= 1 ? Math.floor(Math.max(0, time - inT * dur) / swapSec) : 0
  const orderAll =
    swapRound > 0 ? baseOrder.map((_, index) => baseOrder[(index + swapRound) % total] as number) : baseOrder
  // 按卡片数取素材：超过图层数时循环重复（所以同一素材可以出现在多张卡片上）
  const order = Array.from(
    { length: stage },
    (_, index) => orderAll[index % Math.max(1, orderAll.length)] as number
  )

  // ── 砖墙错缝：**每张卡严格等于自己的比例**（卡宽 = 卡高 × 比例），
  //    行高由“这一行必须铺满宽度”反解；行与行尺寸不同、交替错缝 → 不同尺寸的砖墙。
  const ratios = order.map((sourceIndex, index) => ratioOf(sources[sourceIndex], index))
  const spread = layout === 'grid' ? 0 : layout === 'even' ? 0.25 : 0.7
  const weightOf = (index: number): number => {
    if (layout === 'grid') return 1
    return 1 + (seededRandom(4200 + index * 131)() - 0.5) * spread
  }
  const brickStagger = clamp(numParam(values, 'brickStagger', 0.25), 0, 0.6)
  const avgRatio = ratios.reduce((sum, item) => sum + item, 0) / Math.max(1, ratios.length)
  const targetH = Math.max(16, Math.sqrt((areaW * areaH) / Math.max(1, stage * avgRatio)))
  const buildRows = (fillScale: number): Array<{ items: number[]; height: number; off: number }> => {
    const rowsOut: Array<{ items: number[]; height: number; off: number }> = []
    const rowW = Math.max(60, areaW * fillScale)
    let cursor = 0
    let rowIndex = 0
    while (cursor < stage) {
      const off = rowIndex % 2 === 1 ? rowW * brickStagger : 0
      const usable = Math.max(60, rowW - off)
      const k = clamp(Math.round(usable / Math.max(12, targetH * avgRatio)), 1, stage - cursor)
      const items = Array.from({ length: k }, (_, i) => cursor + i)
      const sum = items.reduce((acc, index) => acc + (ratios[index] ?? 1.33) * weightOf(index), 0)
      const H = Math.max(8, (usable - gap * (k - 1)) / Math.max(0.0001, sum))
      const maxWeight = items.reduce((acc, index) => Math.max(acc, weightOf(index)), 1)
      rowsOut.push({ items, height: H * maxWeight + titleReserve, off })
      cursor += k
      rowIndex += 1
    }
    return rowsOut
  }
  /**
   * 行与行之间也留「卡片间距」。原来间距只加在同一行的卡片之间、行是紧贴着摞的：
   * 素材少、铺满区又是横的时候固定点会收成一行一张，间距滑块拖到头画面也一点不变。
   */
  const rowGaps = (rowsOut: Array<{ height: number }>): number => gap * Math.max(0, rowsOut.length - 1)
  // 固定点：调整整体宽度占用，让所有行高之和（加上行间距）≈ 铺满区高度
  let fillScale = 1
  let rowsBuilt = buildRows(fillScale)
  for (let pass = 0; pass < 8; pass += 1) {
    const rowsH = rowsBuilt.reduce((acc, row) => acc + row.height, 0)
    if (rowsH <= 1) break
    const adjust = Math.max(1, areaH - rowGaps(rowsBuilt)) / rowsH
    if (Math.abs(1 - adjust) < 0.012) break
    fillScale = clamp(fillScale * adjust, 0.25, 2.5)
    rowsBuilt = buildRows(fillScale)
  }

  const cards: Array<{ x: number; y: number; w: number; h: number; bandY: number; bandH: number }> = []
  {
    const totalRowH = rowsBuilt.reduce((acc, row) => acc + row.height, 0) + rowGaps(rowsBuilt)
    let y = areaY + Math.max(0, (areaH - totalRowH) / 2)
    const rowW = Math.max(60, areaW * fillScale)
    rowsBuilt.forEach((row) => {
      const items = row.items
      const usable = Math.max(60, rowW - row.off)
      const H = Math.max(
        8,
        (usable - gap * (items.length - 1)) /
        Math.max(0.0001, items.reduce((acc, index) => acc + (ratios[index] ?? 1.33) * weightOf(index), 0))
      )
      const bandArea = H * items.reduce((acc, index) => Math.max(acc, weightOf(index)), 1)
      let x = areaX + (areaW - rowW) / 2 + row.off
      items.forEach((index) => {
        const weight = weightOf(index)
        const cardH = Math.max(2, H * weight)
        const cardW = Math.max(2, cardH * (ratios[index] ?? 1.33))
        // 卡自身保持精确比例；标题带是它下方**单独预留**的一条（不压邻块、不改卡片比例）
        cards.push({
          x,
          y: y + Math.max(0, (bandArea - cardH) / 2),
          w: cardW,
          h: cardH,
          bandY: y + bandArea,
          bandH: titleReserve
        })
        x += cardW + gap
      })
      y += row.height + gap
    })
  }
  while (cards.length < stage) {
    const last = cards[cards.length - 1]
    if (!last) break
    cards.push({ ...last })
  }

  // 入场 / 出场方向
  const entryDir = strParam(values, 'entryDir', 'alternate')

  const exitMode = strParam(values, 'exitMode', 'back')
  const dirRand = seededRandom(7717)
  const dirInOf = (index: number): number => {
    if (entryDir === 'left') return -1
    if (entryDir === 'right') return 1
    if (entryDir === 'random') return dirRand() < 0.5 ? -1 : 1
    return index % 2 === 0 ? -1 : 1
  }

  // 逐张错开
  const stagger = clamp(numParam(values, 'stagger', 0.35), 0, 1)
  const span = Math.max(0.0001, 1 - stagger * Math.min(0.95, (stage - 1) / Math.max(1, stage)))
  const perCard = (value: number, index: number): number =>
    clamp((value - (index * stagger) / Math.max(1, stage)) / span, 0, 1)

  // 展示动画：静止 / 漂浮 / 微旋
  const holdAnim = strParam(values, 'holdAnim', 'none')
  const floatSec = Math.max(0.2, numParam(values, 'floatSec', 4))
  const floatAmp = numParam(values, 'floatAmp', 0.02)
  const floatDeg = numParam(values, 'floatDeg', 2.5)
  const floatGain = clamp(shown, 0, 1) * (1 - exitFrac)

  order.forEach((sourceIndex, index) => {
    const item = sources[sourceIndex]
    if (!item) return
    // 预排好的拼贴块（严格保持该卡的比例）
    const slot = cards[index] ?? cards[cards.length - 1]
    if (!slot) return
    const jitter = seededRandom(4242 + index * 977)()
    const shrink = 1 - sizeVar * jitter
    let cardW = Math.max(2, slot.w * shrink)
    let cardH = Math.max(2, slot.h * shrink)
    const cardX = slot.x + (slot.w - cardW) / 2
    const cardY = slot.y + (slot.h - cardH) / 2

    // 入场 / 出场位移
    const dirIn = dirInOf(index)
    const dirOut = exitMode === 'forward' ? -dirIn : dirIn
    const travel = width + cardW
    const enPi = perCard(shown, index)
    const exPi = perCard(exitFrac, index)
    const offsetX =
      dirIn * travel * (1 - applyEase(easeInName, enPi)) + dirOut * travel * applyEase(easeOutName, exPi)
    if (shown <= 0.001 && exitFrac <= 0.001) return

    // 展示：漂浮 / 微旋（每张相位不同）
    const phase = (time / floatSec) * Math.PI * 2 + index * 0.9
    let floatX = 0
    let floatY = 0
    let rot = 0
    if (holdAnim === 'updown') floatY = Math.sin(phase) * floatAmp * height * floatGain
    if (holdAnim === 'leftright') floatX = Math.sin(phase) * floatAmp * width * floatGain
    if (holdAnim === 'spin') rot = (Math.sin(phase) * floatDeg * Math.PI * 0.5 * floatGain) / 180
    if (holdAnim === 'updown+spin') {
      floatY = Math.sin(phase) * floatAmp * height * floatGain
      rot = (Math.sin(phase * 0.7) * floatDeg * Math.PI * 0.5 * floatGain) / 180
    }

    const x = cardX + offsetX + floatX
    const y = cardY + floatY
    const alpha = clamp(item.opacity, 0, 1) * clamp(shown + exitFrac, 0, 1)

    dest.save()
    if (rot !== 0) {
      const cx = x + cardW / 2
      const cy = y + cardH / 2
      dest.translate(cx, cy)
      dest.rotate(rot)
      dest.translate(-cx, -cy)
    }
    dest.globalAlpha = alpha

    // 卡片：阴影层 → 圆角裁切素材 → 描边
    dest.save()
    dest.shadowColor = shadowAlpha > 0.01 ? shadowColor : 'rgba(0,0,0,0)'
    dest.shadowBlur = shadowBlur
    dest.shadowOffsetX = shadowX
    dest.shadowOffsetY = shadowY
    dest.fillStyle = 'rgba(0,0,0,0.65)'
    addRoundRect(dest, x, y, cardW, cardH, radius)
    dest.fill()
    dest.restore()

    dest.save()
    addRoundRect(dest, x, y, cardW, cardH, radius)
    dest.save()
    dest.clip()
    item.paint(dest, fitBox(item.srcW ?? width, item.srcH ?? height, { x, y, w: cardW, h: cardH }, fit))
    dest.restore()
    if (strokeW > 0.2) {
      dest.strokeStyle = strokeColor
      dest.lineWidth = strokeW
      addRoundRect(dest, x, y, cardW, cardH, radius)
      dest.stroke()
    }
    dest.restore()

    // 标题：卡片下方（用本块内部的预留带，绝不压到邻块）/ 卡片内
    if (titleMode !== 'off') {
      const label = titleLines[index] === '-' ? '' : titleLines[index] || item.label || ''
      if (label) {
        const inset = Math.min(cardW * 0.08, titleSize)
        const maxW = Math.max(8, cardW - inset * 2)
        // 标题带窄的小块自动缩字号，避免溢出到别的块上
        const localSize =
          titleMode === 'inside'
            ? titleSize
            : clamp(Math.min(titleSize, Math.max(8, slot.bandH * 0.95)), 8, titleSize)
        const anchorY =
          titleMode === 'inside'
            ? y + cardH - localSize * 1.6 - Math.min(cardH * 0.05, localSize)
            : slot.bandY + Math.max(1, titleGap * 0.5)
        dest.save()
        dest.globalAlpha = alpha
        if (titleBgOpacity > 0.01) {
          dest.font = `700 ${Math.round(localSize)}px "Noto Sans SC","Microsoft YaHei",sans-serif`
          const textW = Math.min(maxW, dest.measureText(label).width)
          const padX = localSize * 0.5
          const padY = localSize * 0.3
          const bw = textW + padX * 2
          const bh = localSize + padY * 2
          dest.globalAlpha = alpha * titleBgOpacity
          addRoundRect(
            dest,
            x + cardW / 2 - bw / 2,
            anchorY + localSize * 0.75 - bh / 2,
            bw,
            bh,
            Math.min(bh / 2, localSize * 0.45)
          )
          dest.fillStyle = titleBg
          dest.fill()
        }
        dest.restore()
        dest.save()
        dest.globalAlpha = alpha
        drawSplitCaption(
          dest,
          label,
          x + cardW / 2,
          anchorY + localSize * 0.75,
          maxW,
          localSize,
          titleColor,
          titleGlow,
          titleStrokeW,
          titleStrokeColor,
          'center'
        )
        dest.restore()
      }
    }

    dest.restore()
  })
}

/** 经典鼠标箭头（归一化坐标 0..1），后续按光标大小缩放 */
const CURSOR_PATH: Array<[number, number]> = [
  [0, 0],
  [0, 0.72],
  [0.2, 0.56],
  [0.33, 0.86],
  [0.46, 0.8],
  [0.33, 0.5],
  [0.6, 0.48]
]

/**
 * 鼠标点击放大：多轨素材排成网格，光标依次移动到某张并点击，
 * 被点中的素材放大显示（其余可压暗），点完继续移向下一张。
 */
function paintCursorClickSources(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  sources: SplitPaintSource[],
  values: MotionValues,
  time: number,
  progress: number,
  duration: number
): void {
  const total = sources.length
  if (total === 0) return

  // 网格整体淡入（可选延迟）
  const dur = Math.max(0.001, duration)
  const easeInName = strParam(values, 'easeIn', 'easeOut')
  // 卡点模式：把整段动画压进播放头所在的那两个拍点之间
  const win = resolvePhaseWindow({ values, time, duration: dur, fallbackT: progress })
  const bySeconds = strParam(values, 'phaseMode', 'ratio') === 'seconds'
  let inT = clamp(numParam(values, 'inRatio', 0.1), 0, 0.9)
  if (bySeconds) inT = clamp(numParam(values, 'inSec', 0.35) / win.span, 0, 0.9)
  const delaySec = Math.max(0, numParam(values, 'delay', 0))
  const tNorm = win.t
  let fade = 1
  if (tNorm * dur < delaySec) fade = 0
  else if (tNorm * dur < delaySec + inT * dur) {
    fade = clamp(applyEase(easeInName, (tNorm * dur - delaySec) / Math.max(0.0001, inT * dur)), 0, 1)
  }
  if (fade <= 0.002) return

  // ── 网格布局 ──
  const areaW = clamp(numParam(values, 'areaW', 1), 0.2, 1) * width
  const areaX = (width - areaW) / 2
  const areaY = clamp(numParam(values, 'areaY', 0), 0, 0.8) * height
  const areaH = clamp(numParam(values, 'areaH', 1), 0.15, 1) * height
  const gap = Math.max(0, numParam(values, 'gap', 0.012) * width)
  const radius = clamp(numParam(values, 'radius', 0.03), 0, 0.4) * Math.min(areaW, areaH)
  const gridFit = strParam(values, 'fit', 'cover')
  const colsParam = Math.round(numParam(values, 'cols', 0))
  const cols = clamp(
    colsParam > 0 ? colsParam : Math.max(1, Math.round(Math.sqrt(total * (areaW / Math.max(1, areaH))))),
    1,
    total
  )
  const rows = Math.max(1, Math.ceil(total / cols))
  const cellW = Math.max(2, (areaW - gap * (cols - 1)) / cols)
  const cellH = Math.max(2, (areaH - gap * (rows - 1)) / rows)
  const cellRect = (index: number): SplitBox => {
    const col = index % cols
    const row = Math.floor(index / cols)
    return { x: areaX + col * (cellW + gap), y: areaY + row * (cellH + gap), w: cellW, h: cellH }
  }

  // ── 卡片比例：跟随素材 / 混合 / 预设 / 自定义 ──
  const aspectMode = strParam(values, 'aspectMode', 'auto')
  const customRatio = clamp(numParam(values, 'aspectRatio', 1.33), 0.2, 5)
  const MIXED_RATIOS = [1, 4 / 3, 3 / 4, 16 / 9, 9 / 16, 3 / 2]
  const ratioOf = (item: SplitPaintSource | undefined, index: number): number => {
    if (aspectMode === 'auto') {
      const sw = item?.srcW ?? width
      const sh = item?.srcH ?? height
      return sh > 0 && sw > 0 ? sw / sh : customRatio
    }
    if (aspectMode === 'mixed') return MIXED_RATIOS[index % MIXED_RATIOS.length] ?? customRatio
    if (aspectMode === 'custom') return customRatio
    const parsed = Number(aspectMode)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : customRatio
  }
  // 卡片框 = 在格子内按比例内接（下方标题时先扣掉标题带），标题带单独留出、不压别的卡片
  const titleMode = strParam(values, 'titleMode', 'off')
  const titleSize = Math.max(8, clamp(numParam(values, 'titleSize', 0.04), 0.01, 0.3) * height)
  const titleGap = Math.max(0, numParam(values, 'titleGap', 0.01) * height)
  const titleReserve = titleMode === 'below' ? titleSize * 1.5 + titleGap : 0
  const cardRect = (index: number): { box: SplitBox; bandY: number } => {
    const cell = cellRect(index)
    const innerH = Math.max(2, cell.h - titleReserve)
    const ratio = ratioOf(sources[index], index)
    let w = cell.w
    let h = w / ratio
    if (h > innerH) {
      h = innerH
      w = h * ratio
    }
    return {
      box: { x: cell.x + (cell.w - w) / 2, y: cell.y + (innerH - h) / 2, w, h },
      bandY: cell.y + innerH
    }
  }

  // ── 时间轴：网格停留 → 光标移动到目标 → 按下 → 放大到全屏 → 保持 ──
  const gridHold = Math.max(0, numParam(values, 'gridHold', 0.6))
  const moveSec = Math.max(0.05, numParam(values, 'moveSec', 0.5))
  const pressSec = Math.max(0.02, numParam(values, 'pressSec', 0.15))
  const zoomSec = Math.max(0.05, numParam(values, 'zoomSec', 0.6))
  const el = Math.max(0, time - delaySec)
  const moveRaw = clamp((el - gridHold) / moveSec, 0, 1)
  const moveT = moveRaw
  const pressT = clamp((el - gridHold - moveSec) / pressSec, 0, 1)
  const zoomT = applyEase(
    strParam(values, 'zoomEase', 'easeInOut'),
    clamp((el - gridHold - moveSec - pressSec) / zoomSec, 0, 1)
  )
  const clicked = zoomT >= 1

  // 属性里指定"点哪一条轨道"（按 stack 顺序，第 1 个 = 最底层素材）
  const pickRaw = Math.round(numParam(values, 'pick', 1))
  const pickIndex = clamp(pickRaw - 1, 0, total - 1)
  const targetCard = cardRect(pickIndex)
  const target = targetCard.box
  const targetCenter = { x: target.x + target.w / 2, y: target.y + target.h / 2 }

  // 光标从**渲染区域外**进入
  const fromCorner = strParam(values, 'cursorFrom', 'br')
  const fromX =
    fromCorner === 'bl' || fromCorner === 'tl' ? -width * 0.08 : width * 1.08
  const fromY =
    fromCorner === 'tl' || fromCorner === 'tr' ? -height * 0.1 : height * 1.1
  const moveEase = strParam(values, 'moveEase', 'easeOut')
  const cursorX = fromX + (targetCenter.x - fromX) * applyEase(moveEase, moveT)
  const cursorY = fromY + (targetCenter.y - fromY) * applyEase(moveEase, moveT)

  // 卡片入场：错开淡入 + 轻微缩放（先把卡片展示出来，再等光标进来点）
  const gridInSec = Math.max(0, numParam(values, 'gridInSec', 0.35))
  const gridStagger = clamp(numParam(values, 'gridStagger', 0.4), 0, 1)
  const cardIn = (index: number): number => {
    if (gridInSec <= 0.01) return 1
    const delayIn = (index / Math.max(1, total - 1)) * gridInSec * gridStagger
    return applyEase('easeOut', clamp((el - delayIn) / gridInSec, 0, 1))
  }

  // 标题：卡片下方（用格子里的预留带，不压别的卡片）/ 卡片内
  const titleTextLines = strParam(values, 'titleText', '')
    .split(/[|\n]/)
    .map((line) => line.trim())
  const titleColor = strParam(values, 'titleColor', '#ffffff')
  const titleGlow = clamp(numParam(values, 'titleGlow', 0.35), 0, 1.5)
  const titleStrokeW = Math.max(0, numParam(values, 'titleStroke', 0))
  const titleStrokeColor = strParam(values, 'titleStrokeColor', '#000000')
  const titleBg = strParam(values, 'titleBg', '#000000')
  const titleBgOpacity = clamp(numParam(values, 'titleBgOpacity', 0), 0, 1)
  const drawTitle = (index: number, box: SplitBox, bandY: number, alpha: number): void => {
    if (titleMode === 'off' || alpha <= 0.002) return
    const custom = titleTextLines[index]
    if (custom === '-') return
    const label = custom || sources[index]?.label || ''
    if (!label) return
    const inset = Math.min(box.w * 0.08, titleSize)
    const maxW = Math.max(8, box.w - inset * 2)
    const localSize =
      titleMode === 'inside' ? titleSize : clamp(Math.min(titleSize, titleReserve * 0.9), 8, titleSize)
    const anchorY =
      titleMode === 'inside'
        ? box.y + box.h - localSize * 1.6 - Math.min(box.h * 0.05, localSize)
        : bandY + Math.max(1, titleGap * 0.5)
    if (titleBgOpacity > 0.01) {
      dest.save()
      dest.globalAlpha = alpha * fade * titleBgOpacity
      dest.font = `700 ${Math.round(localSize)}px "Noto Sans SC","Microsoft YaHei",sans-serif`
      const textW = Math.min(maxW, dest.measureText(label).width)
      const padX = localSize * 0.5
      const padY = localSize * 0.3
      const bw = textW + padX * 2
      const bh = localSize + padY * 2
      addRoundRect(
        dest,
        box.x + box.w / 2 - bw / 2,
        anchorY + localSize * 0.75 - bh / 2,
        bw,
        bh,
        Math.min(bh / 2, localSize * 0.45)
      )
      dest.fillStyle = titleBg
      dest.fill()
      dest.restore()
    }
    dest.save()
    dest.globalAlpha = alpha * fade
    drawSplitCaption(
      dest,
      label,
      box.x + box.w / 2,
      anchorY + localSize * 0.75,
      maxW,
      localSize,
      titleColor,
      titleGlow,
      titleStrokeW,
      titleStrokeColor,
      'center'
    )
    dest.restore()
  }

  const strokeW = Math.max(0, numParam(values, 'strokeW', 0))
  const strokeColor = strParam(values, 'strokeColor', '#ffffff')
  const shadowBlur = Math.max(0, numParam(values, 'shadowBlur', 14))
  const shadowAlpha = clamp(numParam(values, 'shadowAlpha', 0.35), 0, 1)
  const shadowColor = strParam(values, 'shadowColor', '#000000')
  const dim = clamp(numParam(values, 'dim', 0.45), 0, 1)
  const dimColor = strParam(values, 'dimColor', '#000000')
  const clickScale = clamp(numParam(values, 'clickScale', 1.08), 1, 1.6)
  const pop = 1 + (clickScale - 1) * Math.sin(Math.PI * pressT)
  // 网格（含标题）随"放大到全屏"的进程淡出，放大完成后完全不参与
  const gridFadeOut = 1 - zoomT

  // ── 1) 网格（点中的那张在放大过程中从原位长到全屏，其余随网格淡出）──
  const drawCard = (
    item: SplitPaintSource,
    rect: SplitBox,
    alpha: number,
    boxFit: string,
    cardRadius: number,
    lineScale: number
  ): void => {
    if (alpha <= 0.002) return
    dest.save()
    dest.globalAlpha = fade * alpha * clamp(item.opacity, 0, 1)
    if (shadowAlpha > 0.01) {
      dest.save()
      dest.shadowColor = shadowColor
      dest.shadowBlur = shadowBlur * lineScale
      dest.shadowOffsetY = shadowBlur * 0.3 * lineScale
      dest.globalAlpha = fade * alpha * shadowAlpha
      dest.fillStyle = 'rgba(0,0,0,0.9)'
      addRoundRect(dest, rect.x, rect.y, rect.w, rect.h, cardRadius)
      dest.fill()
      dest.restore()
    }
    addRoundRect(dest, rect.x, rect.y, rect.w, rect.h, cardRadius)
    dest.save()
    dest.clip()
    item.paint(dest, fitBox(item.srcW ?? width, item.srcH ?? height, rect, boxFit))
    dest.restore()
    if (strokeW > 0.2) {
      dest.strokeStyle = strokeColor
      dest.lineWidth = strokeW * lineScale
      addRoundRect(dest, rect.x, rect.y, rect.w, rect.h, cardRadius)
      dest.stroke()
    }
    dest.restore()
  }

  if (gridFadeOut > 0.002) {
    dest.save()
    sources.forEach((item, index) => {
      if (index === pickIndex) return
      const a = cardIn(index)
      if (a <= 0.002) return
      const card = cardRect(index)
      const cell = card.box
      const sc = 0.92 + 0.08 * a
      const rect: SplitBox = {
        x: cell.x + (cell.w * (1 - sc)) / 2,
        y: cell.y + (cell.h * (1 - sc)) / 2,
        w: cell.w * sc,
        h: cell.h * sc
      }
      drawCard(item, rect, gridFadeOut * fade * a, gridFit, radius * sc, 1)
      drawTitle(index, rect, card.bandY, gridFadeOut * a)
    })
    dest.restore()
  }

  // ── 2) 点中的那张：**保持卡片比例**放大（按比例最大内接到画面里，居中）──
  const bigFit = strParam(values, 'bigFit', 'contain')
  const pickRatio = Math.max(0.1, ratioOf(sources[pickIndex], pickIndex))
  let finalW = width
  let finalH = finalW / pickRatio
  if (finalH > height) {
    finalH = height
    finalW = finalH * pickRatio
  }
  const frameRect: SplitBox = {
    x: (width - finalW) / 2,
    y: (height - finalH) / 2,
    w: finalW,
    h: finalH
  }
  const bigRect: SplitBox = {
    x: target.x + (frameRect.x - target.x) * zoomT,
    y: target.y + (frameRect.y - target.y) * zoomT,
    w: target.w + (frameRect.w - target.w) * zoomT,
    h: target.h + (frameRect.h - target.h) * zoomT
  }
  const popRect: SplitBox = {
    x: bigRect.x - (bigRect.w * (pop - 1)) / 2,
    y: bigRect.y - (bigRect.h * (pop - 1)) / 2,
    w: bigRect.w * pop,
    h: bigRect.h * pop
  }
  const targetItem = sources[pickIndex]
  if (targetItem) {
    // 放大过程中压暗其余部分
    if (dim > 0.01 && zoomT > 0.01 && !clicked) {
      dest.save()
      dest.globalAlpha = fade * dim * zoomT
      dest.fillStyle = dimColor
      dest.fillRect(0, 0, width, height)
      dest.restore()
    }
    // 结束时就是"正常的全屏显示"（按素材自身比例 contain 到画面）
    const radiusNow = radius + (0 - radius) * zoomT
    const targetAlpha = zoomT > 0.001 ? 1 : cardIn(pickIndex)
    drawCard(targetItem, popRect, fade * targetAlpha, clicked ? bigFit : gridFit, radiusNow, 1 + zoomT * 0.5)
    // 标题只属于"卡片布局展示阶段"：还在网格里时显示，一开始放大就淡出，放大后不再出现
    if (titleMode !== 'off' && zoomT < 0.999) {
      const gridCard = cardRect(pickIndex)
      drawTitle(pickIndex, gridCard.box, gridCard.bandY, targetAlpha * (1 - zoomT))
    }
  }

  // ── 3) 光标 + 点击波纹（放大开始后淡出）──
  const cursorAlpha = fade * (1 - zoomT)
  if (cursorAlpha > 0.01) {
    const cursorSize = clamp(numParam(values, 'cursorSize', 0.07), 0.01, 0.4) * Math.min(width, height)
    const cursorColor = strParam(values, 'cursorColor', '#ffffff')
    const cursorGlow = clamp(numParam(values, 'cursorGlow', 0.35), 0, 1.5)
    const pulse = clamp(numParam(values, 'pulse', 0.7), 0, 1.5)
    const pulseMax = Math.max(4, numParam(values, 'pulseSize', 0.1) * Math.min(width, height))
    const pulseSec = Math.max(0.05, numParam(values, 'pulseSec', 0.5))
    const clickT = clamp((el - gridHold - moveSec) / pulseSec, 0, 1)
    const scalePress = 0.82 + 0.18 * pressT
    dest.save()
    dest.globalAlpha = cursorAlpha
    if (pulse > 0.01 && clickT > 0 && clickT < 1) {
      dest.save()
      dest.globalAlpha = cursorAlpha * pulse * (1 - clickT)
      dest.strokeStyle = cursorColor
      dest.lineWidth = Math.max(1.5, cursorSize * 0.08)
      dest.beginPath()
      dest.arc(cursorX, cursorY, pulseMax * applyEase('easeOut', clickT), 0, Math.PI * 2)
      dest.stroke()
      dest.restore()
    }
    dest.save()
    dest.translate(cursorX, cursorY + cursorSize * 0.1)
    dest.scale(scalePress, scalePress)
    dest.beginPath()
    CURSOR_PATH.forEach(([px, py], index) => {
      const x = px * cursorSize * 0.8
      const y = py * cursorSize
      if (index === 0) dest.moveTo(x, y)
      else dest.lineTo(x, y)
    })
    dest.closePath()
    dest.shadowColor = cursorColor
    dest.shadowBlur = cursorSize * 0.5 * cursorGlow
    dest.fillStyle = cursorColor
    dest.fill()
    dest.shadowBlur = 0
    dest.lineWidth = Math.max(1, cursorSize * 0.06)
    dest.strokeStyle = 'rgba(0,0,0,0.75)'
    dest.stroke()
    dest.restore()
    dest.restore()
  }
}


/** 画一行带发光/描边的标题（顶部素材标题、底部文本框都用它）。 */
function drawSplitCaption(
  dest: CanvasRenderingContext2D,
  label: string,
  x: number,
  y: number,
  maxWidth: number,
  size: number,
  color: string,
  glow: number,
  strokeW: number,
  strokeColor: string,
  align: 'left' | 'center' | 'right'
): void {
  if (!label || maxWidth <= 4) return
  dest.save()
  dest.font = `700 ${Math.round(size)}px "Noto Sans SC","Microsoft YaHei",sans-serif`
  dest.textAlign = align
  dest.textBaseline = 'middle'
  dest.lineJoin = 'round'
  if (glow > 0.01) {
    dest.shadowColor = color
    dest.shadowBlur = size * 0.6 * glow
  }
  if (strokeW > 0.2) {
    dest.lineWidth = strokeW
    dest.strokeStyle = strokeColor
    dest.strokeText(label, x, y, maxWidth)
  }
  dest.fillStyle = color
  dest.fillText(label, x, y, maxWidth)
  dest.restore()
}

/**
 * 卡片顶部素材展示（放在人物轨之上的轨道）：
 * row 并排 / pan 平移轮播 / drop 滑入滑出 / scan 扫描展示；
 * 每张素材可以带标题（素材下方 或 叠加在素材上）。
 */
/**
 * 多轨向下翻页：每一层都像一页纸，从上边向下展开；
 * 各层按轨道顺序错开，展开时露出下面一层 → 叠起来就是连续的向下翻页。
 */
function paintPageFlipSources(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  sources: SplitPaintSource[],
  values: MotionValues,
  time: number
): void {
  if (!sources.length) return
  const dir = strParam(values, 'dir', 'down')
  const mode = strParam(values, 'mode', 'squash')
  const fit = strParam(values, 'fit', 'cover')
  const from = clamp(numParam(values, 'from', 0), 0, 0.95)
  const delay = Math.max(0, numParam(values, 'delay', 0))
  const staggerRatio = Math.max(0, numParam(values, 'stagger', 0.35))
  const intro = Math.max(0, numParam(values, 'intro', 0))
  const duration = Math.max(0.05, numParam(values, 'duration', 0.7))
  const ease = strParam(values, 'ease', 'easeOut')
  // 速度分段：前 speedSplit 比例的轨道用基础速度，后面的用 fastSpeed 倍速
  const speedSplit = clamp(numParam(values, 'speedSplit', 0.4), 0, 1)
  const fastSpeed = clamp(numParam(values, 'fastSpeed', 2), 0.25, 4)
  const pageCount = Math.max(1, sources.length - 1)
  const slowPages = Math.round(pageCount * speedSplit)
  const timingOf = (pageIndex: number): { intro: number; duration: number } => {
    if (pageIndex < slowPages) return { intro, duration }
    return { intro: intro / fastSpeed, duration: duration / fastSpeed }
  }
  const crease = clamp(numParam(values, 'crease', 0.45), 0, 1)
  const creaseColor = strParam(values, 'creaseColor', '#000000')
  const creaseW = Math.max(0, numParam(values, 'creaseW', 10))
  const backShade = clamp(numParam(values, 'backShade', 0.35), 0, 1)
  const backBlur = Math.max(0, numParam(values, 'backBlur', 0))
  const backBend = clamp(numParam(values, 'backBend', 0.35), 0, 1)
  const edgeGlow = clamp(numParam(values, 'edgeGlow', 0.25), 0, 1.5)
  const edgeColor = strParam(values, 'edgeColor', '#ffffff')
  const vertical = dir === 'down' || dir === 'up'
  const anchoredStart = dir === 'down' || dir === 'right'
  const bgOpacity = clamp(numParam(values, 'bgOpacity', 0), 0, 1)
  if (bgOpacity > 0) {
    dest.save()
    dest.globalAlpha = bgOpacity
    dest.fillStyle = strParam(values, 'bgColor', '#000000')
    dest.fillRect(0, 0, width, height)
    dest.restore()
  }
  const frame: SplitBox = { x: 0, y: 0, w: width, h: height }
  const pageBox = (page: SplitPaintSource): SplitBox =>
    fitBox(page.srcW ?? width, page.srcH ?? height, frame, fit)

  // 最底层一直在下面当底页
  const base = sources[0]
  dest.save()
  dest.globalAlpha = clamp(base.opacity, 0, 1)
  base.paint(dest, pageBox(base))
  dest.restore()

  // 每层错开 = 比例 × 上一层自己的翻页周期；1 = 上一层翻完下一层才开始，0 = 同时
  let offset = 0
  for (let index = 1; index < sources.length; index += 1) {
    const page = sources[index]
    const timing = timingOf(index - 1)
    const local = Math.max(0, time - delay - offset)
    offset += (timing.intro + timing.duration) * staggerRatio
    const q =
      timing.intro > 0 && local < timing.intro
        ? clamp(applyEase(ease, local / timing.intro), 0, 1)
        : 1 - clamp(applyEase(ease, (local - timing.intro) / timing.duration), 0, 1)
    const grow = 1 - (1 - from) * clamp(q, 0, 1)
    const full = pageBox(page)
    dest.save()
    dest.globalAlpha = clamp(page.opacity, 0, 1)
    if (grow >= 0.999) {
      page.paint(dest, full)
      dest.restore()
      continue
    }
    const rect: SplitBox = vertical
      ? {
        x: full.x,
        y: anchoredStart ? full.y : full.y + full.h - full.h * grow,
        w: full.w,
        h: Math.max(2, full.h * grow)
      }
      : {
        x: anchoredStart ? full.x : full.x + full.w - full.w * grow,
        y: full.y,
        w: Math.max(2, full.w * grow),
        h: full.h
      }
    if (grow > 0.002) {
      if (mode === 'reveal') {
        dest.save()
        dest.beginPath()
        dest.rect(rect.x, rect.y, rect.w, rect.h)
        dest.clip()
        page.paint(dest, full)
        dest.restore()
      } else {
        page.paint(dest, rect)
      }
    }
    const edgeX = anchoredStart ? rect.x + rect.w : rect.x
    const edgeY = anchoredStart ? rect.y + rect.h : rect.y

    if (mode === 'fold') {
      const keep = 1 - backBend * 0.6
      const flapW = vertical ? full.w : full.w - rect.w
      const flapH = vertical ? full.h - rect.h : full.h
      const flapPath = (): void => {
        if (vertical) {
          const flapY = anchoredStart ? edgeY : edgeY - flapH * keep
          dest.rect(full.x, flapY, full.w, Math.max(0, flapH * keep))
        } else {
          const flapX = anchoredStart ? edgeX : edgeX - flapW * keep
          dest.rect(flapX, full.y, Math.max(0, flapW * keep), full.h)
        }
      }
      dest.save()
      dest.beginPath()
      flapPath()
      dest.clip()
      if (vertical) {
        dest.translate(0, edgeY * 2)
        dest.scale(1, -1)
      } else {
        dest.translate(edgeX * 2, 0)
        dest.scale(-1, 1)
      }
      dest.filter = backBlur > 0.1 ? `blur(${backBlur}px)` : 'none'
      page.paint(dest, rect)
      dest.filter = 'none'
      dest.restore()
      if (backShade > 0.01) {
        dest.save()
        dest.beginPath()
        flapPath()
        dest.globalAlpha = backShade * 0.85
        dest.fillStyle = creaseColor
        dest.fill()
        dest.restore()
      }
    }

    if (crease > 0.01 && creaseW > 0.5) {
      dest.save()
      dest.globalAlpha = crease
      if (vertical) {
        const top = Math.max(0, edgeY - creaseW / 2)
        const grad = dest.createLinearGradient(0, top, 0, top + creaseW)
        grad.addColorStop(0, 'rgba(0,0,0,0)')
        grad.addColorStop(0.5, creaseColor)
        grad.addColorStop(1, 'rgba(0,0,0,0)')
        dest.fillStyle = grad
        dest.fillRect(full.x, top, full.w, creaseW)
      } else {
        const left = Math.max(0, edgeX - creaseW / 2)
        const grad = dest.createLinearGradient(left, 0, left + creaseW, 0)
        grad.addColorStop(0, 'rgba(0,0,0,0)')
        grad.addColorStop(0.5, creaseColor)
        grad.addColorStop(1, 'rgba(0,0,0,0)')
        dest.fillStyle = grad
        dest.fillRect(left, full.y, creaseW, full.h)
      }
      dest.restore()
    }
    if (edgeGlow > 0.01) {
      dest.save()
      dest.globalAlpha = clamp(edgeGlow, 0, 1)
      dest.fillStyle = edgeColor
      if (vertical) dest.fillRect(full.x, edgeY - (anchoredStart ? 1.5 : 0), full.w, 1.5)
      else dest.fillRect(edgeX - (anchoredStart ? 1.5 : 0), full.y, 1.5, full.h)
      dest.restore()
    }
    dest.restore()
  }
}

function paintTopMaterials(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  items: SplitPaintSource[],
  values: MotionValues,
  time: number,
  alpha: number
): void {
  const mode = strParam(values, 'topMode', 'row')
  if (!items.length || alpha <= 0.002 || mode === 'off') return
  const rowY = clamp(numParam(values, 'topY', 0.04), 0, 0.8) * height
  const rowH = clamp(numParam(values, 'topH', 0.24), 0.02, 0.8) * height
  const rowW = clamp(numParam(values, 'topW', 0.8), 0.1, 1) * width
  const rowX = (width - rowW) / 2
  const gap = Math.max(0, numParam(values, 'topGap', 0.02) * width)
  const radius = clamp(numParam(values, 'topRadius', 0.05), 0, 0.5) * Math.min(rowW, rowH)
  const strokeW = Math.max(0, numParam(values, 'topStroke', 0))
  const strokeColor = strParam(values, 'topStrokeColor', '#ffffff')
  const fit = strParam(values, 'topFit', 'cover')
  const hold = Math.max(0.05, numParam(values, 'holdSec', 1.1))
  const move = Math.max(0.05, numParam(values, 'moveSec', 0.5))
  const dir = strParam(values, 'topDir', 'left')
  const total = items.length

  // 素材比例：auto 跟素材本身，custom 用 topRatio，其余是宽高比数值（宽÷高）
  const aspectMode = strParam(values, 'topAspect', 'auto')
  const customRatio = clamp(numParam(values, 'topRatio', 1.5), 0.2, 5)
  const ratioOf = (item?: SplitPaintSource): number => {
    if (aspectMode === 'custom') return customRatio
    if (aspectMode !== 'auto') {
      const parsed = Number(aspectMode)
      if (Number.isFinite(parsed) && parsed > 0) return parsed
    }
    const sw = item?.srcW ?? width
    const sh = item?.srcH ?? height
    return sh > 0 && sw > 0 ? sw / sh : customRatio
  }
  const slotFor = (item?: SplitPaintSource): SplitBox => {
    const w = Math.max(2, Math.min(rowW, rowH * ratioOf(item)))
    return { x: rowX + (rowW - w) / 2, y: rowY, w, h: rowH }
  }

  // 标题：默认用素材名，可用 | 分隔自定义（- 表示这张不显示标题）
  const titleMode = strParam(values, 'topTitleMode', 'below')
  const titleSize = Math.max(8, clamp(numParam(values, 'topTitleSize', 0.05), 0.01, 0.3) * height)
  const titleColor = strParam(values, 'topTitleColor', '#ffffff')
  const titleGlow = clamp(numParam(values, 'topTitleGlow', 0.4), 0, 1.5)
  const titleStrokeW = Math.max(0, numParam(values, 'topTitleStroke', 0))
  const titleStrokeColor = strParam(values, 'topTitleStrokeColor', '#000000')
  const titleBg = strParam(values, 'topTitleBg', '#000000')
  const titleBgOpacity = clamp(numParam(values, 'topTitleBgOpacity', 0), 0, 1)
  const titleGap = Math.max(0, numParam(values, 'topTitleGap', 0.012) * height)
  const titleSpace = titleMode === 'below' ? titleSize * 1.6 + titleGap : 0
  const titleLines = strParam(values, 'topTitleText', '')
    .split(/[|\n]/)
    .map((item) => item.trim())
  const titleOf = (item: SplitPaintSource | undefined, index: number): string => {
    const custom = titleLines[index]
    if (custom === '-') return ''
    if (custom) return custom
    return item?.label ?? ''
  }
  const drawCellTitle = (
    label: string,
    cellX: number,
    cellY: number,
    cellW: number,
    cellH: number,
    cellAlpha: number
  ): void => {
    if (!label) return
    const inset = Math.min(cellW * 0.08, titleSize)
    const overY = cellY + cellH - titleSize * 1.7 - Math.min(cellH * 0.05, titleSize)
    const anchorY = titleMode === 'over' ? overY + titleSize * 0.75 : cellY + cellH + titleGap + titleSize * 0.75
    dest.save()
    dest.globalAlpha = cellAlpha
    if (titleBgOpacity > 0.01) {
      dest.font = `700 ${Math.round(titleSize)}px "Noto Sans SC","Microsoft YaHei",sans-serif`
      const maxW = cellW - inset * 2
      const textW = Math.min(maxW, dest.measureText(label).width)
      const padX = titleSize * 0.5
      const padY = titleSize * 0.3
      const bw = textW + padX * 2
      const bh = titleSize + padY * 2
      dest.globalAlpha = cellAlpha * titleBgOpacity
      addRoundRect(dest, cellX + cellW / 2 - bw / 2, anchorY - bh / 2, bw, bh, Math.min(bh / 2, titleSize * 0.45))
      dest.fillStyle = titleBg
      dest.fill()
    }
    dest.restore()
    dest.save()
    dest.globalAlpha = cellAlpha
    drawSplitCaption(
      dest,
      label,
      cellX + cellW / 2,
      anchorY,
      cellW - inset * 2,
      titleSize,
      titleColor,
      titleGlow,
      titleStrokeW,
      titleStrokeColor,
      'center'
    )
    dest.restore()
  }

  const drawCell = (
    item: SplitPaintSource | undefined,
    index: number,
    x: number,
    y: number,
    w: number,
    h: number,
    cellAlpha: number,
    plain = false
  ): void => {
    if (!item || cellAlpha <= 0.002 || w <= 0.5 || h <= 0.5) return
    const box = fitBox(item.srcW ?? width, item.srcH ?? height, { x, y, w, h }, fit)
    const itemAlpha = cellAlpha * clamp(item.opacity, 0, 1)
    dest.save()
    dest.globalAlpha = itemAlpha
    if (!plain && radius > 0.5) {
      addRoundRect(dest, x, y, w, h, radius)
      dest.save()
      dest.clip()
    }
    item.paint(dest, box)
    if (!plain && radius > 0.5) {
      dest.restore()
      if (strokeW > 0.2) {
        dest.strokeStyle = strokeColor
        dest.lineWidth = strokeW
        addRoundRect(dest, x, y, w, h, radius)
        dest.stroke()
      }
    }
    dest.restore()
    if (titleMode !== 'off') drawCellTitle(titleOf(item, index), x, y, w, h, itemAlpha)
  }

  if (mode === 'row') {
    // 并排：有几张就分成几张，每张按比例定宽，整排居中
    const divW = Math.max(2, (rowW - gap * (total - 1)) / total)
    const widths = items.map((item) => Math.max(2, Math.min(divW, rowH * ratioOf(item))))
    const span = widths.reduce((sum, item) => sum + item, 0) + gap * (total - 1)
    let x = rowX + Math.max(0, (rowW - span) / 2)
    items.forEach((item, index) => {
      const cellW = widths[index] ?? divW
      drawCell(item, index, x, rowY, cellW, rowH, alpha)
      x += cellW + gap
    })
    return
  }

  if (mode === 'pan') {
    // 平移轮播：一张一张从一侧进、另一侧出
    const cycle = hold + move
    const step = Math.max(0, Math.floor(time / cycle))
    const local = time - step * cycle
    const t = local <= hold ? 0 : clamp((local - hold) / move, 0, 1)
    const e = applyEase('easeInOut', t)
    const curIndex = step % total
    const nextIndex = (step + 1) % total
    const cur = items[curIndex]
    const next = items[nextIndex]
    const slot = slotFor(cur)
    const span = slot.w + gap
    const goingRight = dir === 'right'
    dest.save()
    dest.beginPath()
    dest.rect(rowX, rowY, rowW, rowH + titleSpace)
    dest.clip()
    drawCell(cur, curIndex, slot.x + (goingRight ? e : -e) * span, rowY, slot.w, rowH, alpha)
    drawCell(next, nextIndex, slot.x + (goingRight ? -(1 - e) : 1 - e) * span, rowY, slot.w, rowH, alpha)
    dest.restore()
    return
  }

  if (mode === 'drop') {
    // 滑入滑出：从窗口上方滑下来展示，再向上滑出窗口，换下一张继续
    const stage = move + hold + move
    const step = Math.max(0, Math.floor(time / stage))
    const local = time - step * stage
    const index = step % total
    const item = items[index]
    const slot = slotFor(item)
    const offset = rowH + gap + titleSpace
    let y = rowY
    if (local < move) {
      y = rowY - (1 - applyEase('easeOut', clamp(local / move, 0, 1))) * offset
    } else if (local > move + hold) {
      y = rowY - applyEase('easeIn', clamp((local - move - hold) / move, 0, 1)) * offset
    }
    dest.save()
    dest.beginPath()
    dest.rect(0, 0, width, height)
    dest.clip()
    drawCell(item, index, slot.x, y, slot.w, rowH, alpha)
    dest.restore()
    return
  }

  // scan 扫描展示：一条光带扫过，扫过的地方换成下一张，光带本身发亮
  const scanGlow = clamp(numParam(values, 'scanGlow', 0.6), 0, 1.5)
  const sweep = Math.max(0.15, move)
  const cycle = hold + sweep
  const step = Math.max(0, Math.floor(time / cycle))
  const local = time - step * cycle
  const t = local <= hold ? 0 : clamp((local - hold) / sweep, 0, 1)
  const e = applyEase('easeInOut', t)
  const curIndex = step % total
  const nextIndex = (step + 1) % total
  const cur = items[curIndex]
  const next = items[nextIndex]
  const slot = slotFor(cur)
  const band = clamp(numParam(values, 'scanW', 0.12), 0.01, 0.5) * slot.w
  const rightward = dir !== 'right'
  const seam = rightward ? slot.x + e * slot.w : slot.x + (1 - e) * slot.w
  drawCell(cur, curIndex, slot.x, rowY, slot.w, rowH, alpha)
  if (t > 0) {
    dest.save()
    dest.beginPath()
    if (rightward) dest.rect(seam, rowY, slot.x + slot.w - seam, rowH + titleSpace)
    else dest.rect(slot.x, rowY, seam - slot.x, rowH + titleSpace)
    dest.clip()
    drawCell(next, nextIndex, slot.x, rowY, slot.w, rowH, alpha, true)
    dest.restore()
    if (scanGlow > 0.01) {
      const grad = dest.createLinearGradient(seam - band, 0, seam + band, 0)
      grad.addColorStop(0, 'rgba(255,255,255,0)')
      grad.addColorStop(0.5, `rgba(255,255,255,${clamp(0.5 * scanGlow * (1 - Math.abs(0.5 - t) * 1.2), 0, 1)})`)
      grad.addColorStop(1, 'rgba(255,255,255,0)')
      dest.save()
      dest.globalAlpha = alpha
      dest.fillStyle = grad
      dest.fillRect(seam - band, rowY, band * 2, rowH + titleSpace)
      dest.restore()
    }
  }
}

/**
 * 卡片缩放上移：最下层素材变成圆角卡片，整组缩小上移；
 * 抠像人物层完整叠在卡片上，人物轨之上的素材做顶部展示，
 * 入场动画完成后底部再滑入一个文本框（叠在人物层之上）。
 */
function paintCardScale(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  sources: SplitPaintSource[],
  values: MotionValues,
  progress: number,
  time = 0,
  duration = 5
): void {
  if (!sources.length) return
  // splitSources 按 stack 绘制顺序推入：第一个最靠后（背景），依次往上。
  // 第二个是抠像人物（叠在卡片上），再往上都是顶部展示素材。
  const flip = strParam(values, 'order', 'personTop') === 'personBottom'
  const bg = flip && sources.length > 1 ? sources[1] : sources[0]
  const person = sources.length > 1 ? (flip ? sources[0] : sources[1]) : null
  const topItems = sources.length > 2 ? sources.slice(2) : []

  // 三段式：入场动画 → 展示（保持卡片）→ 出场动画（还原成原样）
  // amount: 0 = 原素材原样，1 = 卡片状态
  const dur = Math.max(0.001, duration)
  const easeInName = strParam(values, 'easeIn', 'easeOut')
  const easeOutName = strParam(values, 'easeOut', 'easeIn')
  // 卡点模式：整段动画压进播放头所在的那两个拍点之间
  const win = resolvePhaseWindow({ values, time, duration: dur, fallbackT: progress })
  const bySeconds = strParam(values, 'phaseMode', 'ratio') === 'seconds'
  let inT = clamp(numParam(values, 'inRatio', 0.2), 0, 0.95)
  let outT = clamp(numParam(values, 'outRatio', 0.2), 0, 0.95)
  if (bySeconds) {
    inT = clamp(numParam(values, 'inSec', 0.6) / win.span, 0, 0.95)
    outT = clamp(numParam(values, 'outSec', 0.6) / win.span, 0, 0.95)
  }
  if (inT + outT > 0.98) {
    const k = 0.98 / Math.max(0.0001, inT + outT)
    inT *= k
    outT *= k
  }
  const t = win.t
  const amount =
    inT > 0 && t < inT
      ? applyEase(easeInName, t / inT)
      : outT > 0 && t > 1 - outT
        ? 1 - applyEase(easeOutName, (t - (1 - outT)) / outT)
        : 1
  const p = amount
  const lerp = (a: number, b: number): number => a + (b - a) * p

  // 整组（背景 + 人物）一起缩小、上移，落到画面中间，上下留出放内容的空间
  const scale = clamp(lerp(numParam(values, 'scaleFrom', 1), numParam(values, 'scaleTo', 0.72)), 0.05, 3)
  const lift = numParam(values, 'lift', 0.12) * height * p
  // 卡片与人物各自的上下位置（随动画量走，收尾时一起归零）
  const cardOffset = numParam(values, 'cardOffset', 0) * height * p
  const personOffset = numParam(values, 'personOffset', 0) * height * p
  const radius = clamp(numParam(values, 'radius', 0.06) * p, 0, 0.5) * Math.min(width, height) * scale
  const strokeW = Math.max(0, numParam(values, 'strokeW', 0) * p)
  const strokeColor = strParam(values, 'strokeColor', '#ffffff')
  // 裁剪量也随 amount 走：入场从「不裁」长到「裁这么多」，出场再退回不裁 → 结束就是原样
  const cropTop = clamp(numParam(values, 'cropTop', 0.5) * p, 0, 0.95)
  const cropBottom = clamp(numParam(values, 'cropBottom', 0) * p, 0, 0.95)
  const keepV = Math.max(0.05, 1 - cropTop - cropBottom)

  const bgOpacity = clamp(numParam(values, 'bgOpacity', 0) * p, 0, 1)
  if (bgOpacity > 0) {
    dest.save()
    dest.globalAlpha = bgOpacity
    dest.fillStyle = strParam(values, 'bgColor', '#000000')
    dest.fillRect(0, 0, width, height)
    dest.restore()
  }

  // 缩放后的整幅画面矩形（人物与背景共用，所以始终对位）
  const fw = width * scale
  const fh = height * scale
  const fx = (width - fw) / 2
  const fy = (height - fh) / 2 - lift
  const frameBox: SplitBox = { x: fx, y: fy, w: fw, h: fh }
  // 适配预览窗口比例：按素材自身比例在画面矩形里铺满/完整，避免换比例时被拉伸
  const fit = strParam(values, 'fit', 'cover')
  const refW = bg.srcW && bg.srcW > 0 ? bg.srcW : width
  const refH = bg.srcH && bg.srcH > 0 ? bg.srcH : height
  const contentBox = fitBox(refW, refH, frameBox, fit)

  // 背景卡片 = 画面矩形裁掉上方/下方后剩下的那一段（位置不动，所以人物头顶会超出去）
  const cardX = fx
  const cardW = fw
  const cardH = Math.max(2, fh * keepV)
  // 卡片上下位置：在素材范围内滑动，移出素材就会露空白，所以夹住
  const cardY = clamp(
    fy + cropTop * fh + cardOffset,
    fy,
    Math.max(fy, fy + fh - cardH)
  )

  dest.save()
  const rr = Math.max(0, Math.min(radius, Math.min(cardW, cardH) / 2))
  addRoundRect(dest, cardX, cardY, cardW, cardH, rr)
  dest.save()
  dest.clip()
  dest.globalAlpha = clamp(bg.opacity, 0, 1)
  // 背景画满整个画面矩形，被卡片区域裁掉 → 上方那部分就是被裁掉的内容
  bg.paint(dest, contentBox)
  dest.restore()
  if (strokeW > 0.2) {
    dest.strokeStyle = strokeColor
    dest.lineWidth = strokeW
    dest.stroke()
  }
  dest.restore()

  // 人物（抠像层）：不裁、不圆角，完整画在同一画面矩形上，超出卡片的部分自然露出来
  if (person) {
    dest.save()
    dest.globalAlpha = clamp(person.opacity, 0, 1)
    person.paint(dest, { x: contentBox.x, y: contentBox.y + personOffset, w: contentBox.w, h: contentBox.h })
    dest.restore()
  }

  // 顶部素材：卡片收拢到位后淡入，出场跟着卡片一起退掉
  const stageSec = Math.max(0, time - inT * dur)
  paintTopMaterials(dest, width, height, topItems, values, stageSec, clamp(amount, 0, 1))

  // 底部文本框：入场动画完成后从下往上滑入，叠在人物层之上；出场时再滑回去
  if (boolParam(values, 'boxOn', true)) {
    const label = strParam(values, 'boxText', '这里是标题文字').trim()
    if (label) {
      const boxIn = clamp(
        (time - inT * dur) / Math.max(0.05, numParam(values, 'boxInSec', 0.4)),
        0,
        1
      )
      const show = clamp(applyEase('easeOut', boxIn) * clamp(amount, 0, 1), 0, 1)
      if (show > 0.002) {
        const boxH = clamp(numParam(values, 'boxH', 0.1), 0.02, 0.6) * height
        const boxW = clamp(numParam(values, 'boxW', 0.6), 0.05, 1) * width
        const boxX = (width - boxW) / 2
        const gap = numParam(values, 'boxGap', 0.02) * height
        const boxY = cardY + cardH + gap + (1 - show) * (boxH + Math.abs(gap) + 4)
        const boxR = clamp(numParam(values, 'boxRadius', 0.08), 0, 0.5) * boxH
        dest.save()
        dest.globalAlpha = show * clamp(numParam(values, 'boxOpacity', 0.85), 0, 1)
        addRoundRect(dest, boxX, boxY, boxW, boxH, boxR)
        dest.fillStyle = strParam(values, 'boxColor', '#111827')
        dest.fill()
        const boxStroke = Math.max(0, numParam(values, 'boxStroke', 0))
        if (boxStroke > 0.2) {
          dest.lineWidth = boxStroke
          dest.strokeStyle = strParam(values, 'boxStrokeColor', '#ffffff')
          dest.stroke()
        }
        dest.restore()

        const size = Math.max(8, clamp(numParam(values, 'boxSize', 0.06), 0.01, 0.4) * height)
        const pad = boxH * 0.3
        const align = strParam(values, 'boxAlign', 'center')
        const tx = align === 'left' ? boxX + pad : align === 'right' ? boxX + boxW - pad : boxX + boxW / 2
        dest.save()
        dest.globalAlpha = show
        dest.font = `700 ${Math.round(size)}px "Noto Sans SC","Microsoft YaHei",sans-serif`
        dest.textAlign = align === 'left' ? 'left' : align === 'right' ? 'right' : 'center'
        dest.textBaseline = 'middle'
        dest.lineJoin = 'round'
        const textColor = strParam(values, 'boxTextColor', '#ffffff')
        const glow = clamp(numParam(values, 'boxTextGlow', 0.2), 0, 1.5)
        if (glow > 0.01) {
          dest.shadowColor = textColor
          dest.shadowBlur = size * 0.6 * glow
        }
        const textStroke = Math.max(0, numParam(values, 'boxTextStroke', 0))
        if (textStroke > 0.2) {
          dest.lineWidth = textStroke
          dest.strokeStyle = strParam(values, 'boxTextStrokeColor', '#000000')
          dest.strokeText(label, tx, boxY + boxH / 2, boxW - pad * 2)
        }
        dest.fillStyle = textColor
        dest.fillText(label, tx, boxY + boxH / 2, boxW - pad * 2)
        dest.restore()
      }
    }
  }
}

export function paintSplitLayout(dest:CanvasRenderingContext2D,width:number,height:number,effectId:string,
  params:MotionValues|undefined,sources:SplitPaintSource[],progress=1,time=0,duration=5,frameSec=0){
  if (effectId==='fx-split-grow' && typeof params?.__objectState==='string' && params.__objectState.includes('"grow-bg"')) {
    return paintSplitBody(dest,width,height,effectId,params,sources,progress,time,duration,frameSec)
  }
  withPaintObjects(dest,params??{},(surface,at)=>paintSplitBody(surface,width,height,effectId,params,sources,
    at==null?progress:at/Math.max(.001,duration),at??time,duration,frameSec),time)
}

function paintSplitBody(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  effectId: string,
  params: MotionValues | undefined,
  sources: SplitPaintSource[],
  progress = 1,
  time = 0,
  duration = 5,
  /**
   * 一帧多少秒（引擎传 1/fps）。`time` 最多只到「最后一帧」= duration - frameSec，
   * 出场按 duration 算的话最后一帧还剩两三成没走完，看着是「抖一下再硬切」。
   * 面板缩略图之类不传，按 0 算（行为和原来一样）。
   */
  frameSec = 0
): void {
  const values = params ?? {}
  const layout = effectId === 'fx-split-auto' ? 'auto' : effectId.replace('fx-split-', '')
  if (layout === 'diag-mask') {
    paintDiagMaskSources(dest, width, height, sources, values, time, duration)
    return
  }
  if (layout === 'page-flip') {
    paintPageFlipSources(dest, width, height, sources, values, time)
    return
  }
  if (layout === 'slide-cards') {
    paintSlideCardsSources(dest, width, height, sources, values, time, progress, duration)
    return
  }
  if (layout === 'cursor-click') {
    paintCursorClickSources(dest, width, height, sources, values, time, progress, duration)
    return
  }
  if (layout === 'doc-stack') {
    paintDocStackSources(dest, width, height, sources, values, time, duration)
    return
  }
  if (layout === 'pull-cards') {
    paintPullCardsSources(dest, width, height, sources, values, time, duration)
    return
  }
  if (layout === 'card-scale') {
    paintCardScale(dest, width, height, sources, values, progress, time, duration)
    return
  }
  if (layout === 'column-roll') {
    paintColumnRoll(dest, width, height, sources, values, time)
    return
  }
  if (layout === 'circle-open') {
    paintCircleOpen(dest, width, height, sources, values, time)
    return
  }
  if (layout === 'angular-sweep') {
    paintAngularSweep(dest, width, height, sources, values, time)
    return
  }
  if (layout === 'beat-layer-flash') {
    paintBeatLayerFlash(dest, width, height, sources, values, time)
    return
  }
  if (layout === 'strip-slide') {
    paintStripSlideSources(dest, width, height, sources, values, time, duration)
    return
  }
  if (layout === 'panel-beat') {
    paintPanelBeat(dest, width, height, sources, values, time, frameSec)
    return
  }
  if (layout === 'grow') {
    paintGrow(dest, width, height, sources, values, time, frameSec)
    return
  }
  if (layout === 'vlog-cut' || layout === 'pip-beat') {
    paintWindowPlan(dest, width, height, effectId, sources, values, time, frameSec)
    return
  }
  if (layout === 'talk-card') {
    paintTalkCard(dest, width, height, sources, values, time, frameSec)
    return
  }
  if (layout === 'motion-talk') {
    paintMotionTalk(dest, width, height, sources, values, time, frameSec, duration)
    return
  }
  if (layout === 'detail-show') {
    paintDetailShow(dest, width, height, sources, values, time, frameSec)
    return
  }
  if (layout === 'pc-window') {
    paintPcWindow(dest, width, height, sources, values, time, frameSec, duration)
    return
  }
  if (layout === 'conveyor') {
    paintConveyor(dest, width, height, sources, values, time)
    return
  }
  if (layout === 'matrix-zoom') {
    paintMatrixZoom(dest, width, height, sources, values, time)
    return
  }
  const geoSpec = splitGeometrySpec(layout)
  const gap = numParam(values, 'gap', geoSpec?.gap ?? 8)
  const radius = numParam(values, 'round', geoSpec?.round ?? 0.06)
  const fit = strParam(values, 'fit', 'cover')
  const animRaw = strParam(
    values,
    'anim',
    isShowcaseLayout(layout)
      ? layout.includes('north') || layout.includes('south')
        ? 'in-up'
        : 'in-left'
      : 'reveal'
  )
  /**
   * 「排版」模板（pb-*）每一格都按设计稿定好了自己的动画（cell.anim），原来面板上的「动画」下拉对它们完全不起作用
   * （2026-11-28 参数体检：159 款拧了没反应）。现在默认值是「按版式设计」（design）= 照旧；
   * 用户选了别的动画就**所有格子一起换**成它。没有自带动画的格子在「按版式设计」时用 animBase（这一款原来的默认动画）。
   * 别的版式不变：格子自带的动画照旧优先（它们的人物格、整屏格按版式让位，改了会裂缝 / 露黑）。
   */
  const animDesign = animRaw === 'design'
  const anim = animDesign ? strParam(values, 'animBase', 'reveal') : animRaw
  const overrideCellAnim = !animDesign && layout.startsWith('pb-')
  const cellAnimOf = (cell: SplitCell): string => (overrideCellAnim ? anim : (cell.anim ?? anim))
  const cellOwnsAnim = (cell: SplitCell): boolean => cell.anim !== undefined && !overrideCellAnim
  /** 这个版式的面板上有没有「动画」下拉（标题类人物版式没有，格子必须按版式自己的路径走） */
  const animSelectable = typeof values.anim === 'string'
  const speed = numParam(values, 'speed', 1)
  const inSec = Math.max(0.05, numParam(values, 'inSec', 0.6))
  // 展示时长：0 = 跟随效果条（见下面 outEnd）
  const holdSec = Math.max(0, numParam(values, 'holdSec', 0))
  const outSec = numParam(values, 'outSec', 0.4)
  const stagger = numParam(values, 'stagger', 0.12)
  const geoDefault = splitGeometryDefaults(layout)
  const tilt = numParam(values, 'tilt', geoDefault.tilt)
  const ratio = numParam(values, 'ratio', geoDefault.ratio)
  const strips = numParam(values, 'strips', geoDefault.strips)
  const showTitle = boolParam(values, 'showTitle', isTitledHead(layout) || isShowcaseLayout(layout))
  const titleSize = numParam(values, 'titleSize', 28)
  const titleLines = numParam(values, 'titleLines', 0)
  const titleGap = numParam(values, 'titleGap', 8)
  const titlePad = numParam(values, 'titlePad', 10)
  const titlePlace = strParam(values, 'titlePlace', 'overlay')
  // Background blur and full-panel decorations are painted in paintOverlay.
  // Keep an explicitly positioned external label above that pass.
  const externalTitles: Array<() => void> = []
  const titleAlign = strParam(values, 'titleAlign', 'center')
  const titleFlow = strParam(values, 'titleFlow', 'auto')
  const titleTiming = strParam(values, 'titleTiming', 'after-all')
  const titleMotion = strParam(values, 'titleMotion', 'rise')
  const titleInSec = Math.max(0.05, numParam(values, 'titleInSec', 0.4))
  const cardRatio = strParam(values, 'cardRatio', isShowcaseLayout(layout) ? 'source' : 'free')
  const titleColor = strParam(values, 'titleColor', '#f8fafc')
  const titleOpacity = numParam(values, 'titleOpacity', 1)
  const titleStroke = numParam(values, 'titleStroke', 2)
  const pipDef = pipDefaults(layout)
  let cells = splitCells(
    layout,
    sources.length,
    width,
    height,
    gap,
    {
      x: numParam(values, 'x', pipDef.x),
      y: numParam(values, 'y', pipDef.y),
      w: numParam(values, 'width', pipDef.w),
      h: numParam(values, 'height', pipDef.h)
    },
    time * speed,
    {
      tilt,
      ratio,
      strips,
      enter: strParam(values, 'enter', 'meet'),
      group: isRailShowcase(layout)
        ? { x: numParam(values, 'groupX', 0), y: numParam(values, 'groupY', 0), scale: numParam(values, 'groupScale', 1) }
        : undefined,
      values
    }
  )
  if (isTitledHead(layout)) cells = applyHeadRatio(cells, width, height, ratio)
  if (isHeadLayout(layout)) cells = applyHeadGap(cells, gap, width, height)
  const halfLayout = layout.startsWith('head-half-')
  // 半屏分屏的边缘淡化（默认 0 = 硬边，没动过的工程画面不变）
  const seamFeather = halfLayout ? clamp(numParam(values, 'feather', 0), 0, 0.5) : 0
  if (seamFeather > 0) cells = featherHalfSeam(cells, layout, width, height, seamFeather)
  /**
   * 人物格让位的时钟。默认按效果自己的时间走；半屏分屏的素材比分屏晚开始时，人物等素材到了再一起推 ——
   * 原来人物按效果时间早就让出了半边，素材还没来，那半边一直是黑的，素材来了再从画外推进来。
   */
  let faceClock = time
  const faceLane = strParam(values, 'faceLane', 'bottom')
  const pairs: Array<{ cell: SplitCell; item: SplitPaintSource; index: number }> = []
  if ((isHeadLayout(layout) || customSplitHasFace(layout)) && sources.length) {
    const faceIndex = cells.findIndex((cell) => cell.role === 'face')
    const faceCellIndex = faceIndex >= 0 ? faceIndex : cells.length - 1
    const faceSlot = cells[faceCellIndex]
    const matCells = cells.filter((_, index) => index !== faceCellIndex)
    const faceSource = pickFaceSource(sources, faceLane)
    const matSources = sources
      .filter((item) => item !== faceSource)
      .sort(
        (a, b) =>
          (a.lane ?? 1) - (b.lane ?? 1) ||
          (a.startSec ?? 0) - (b.startSec ?? 0) ||
          (a.kind === 'motion' ? 1 : 0) - (b.kind === 'motion' ? 1 : 0)
      )
    matSources.forEach((item, index) => {
      if (matCells[index]) pairs.push({ cell: matCells[index], item, index })
    })
    if (halfLayout && faceSource) {
      const mat = pairs.find((pair) => pair.cell.role !== 'face')
      /**
       * 这一刻没有素材（素材比分屏短 / 晚到，或者同一时间的卡片都叠在分屏上层、不当格子素材）：
       * 人物照常铺满整屏，不留半屏黑。
       */
      if (!mat) {
        const srcW = Math.max(1, faceSource.srcW ?? 16)
        const srcH = Math.max(1, faceSource.srcH ?? 9)
        dest.save()
        dest.globalCompositeOperation = 'source-over'
        dest.globalAlpha = clamp(faceSource.opacity, 0, 1)
        faceSource.paint(dest, fitBox(srcW, srcH, { x: 0, y: 0, w: width, h: height }, 'cover'))
        dest.restore()
        return
      }
      const matAge = mat.item.localSec
      if (typeof matAge === 'number' && matAge < time) faceClock = Math.max(0, matAge)
    }
    if (faceSlot && faceSource) pairs.push({ cell: faceSlot, item: faceSource, index: pairs.length })
    if (pairs.some((pair) => pair.cell.from)) {
      /**
       * 铺满整屏的格子（出发时或停稳后盖满画面：让位前的人物、垫底的素材）先画，其余按人物格优先。
       * 原来只按「人物格优先」排，圆头滑入的整屏素材画在人物圆头之后，把滑进来的圆头整个盖住了 ——
       * 这个效果从头到尾一帧都看不到圆头。其它版式的叠放次序不变（人物格本来就是铺满的那一格）。
       */
      const fills = (c: SplitCell): boolean =>
        [c, c.from].some((b) => Boolean(b) && b!.x <= 0.5 && b!.y <= 0.5 && b!.x + b!.w >= width - 0.5 && b!.y + b!.h >= height - 0.5)
      pairs.sort(
        (a, b) =>
          Number(!fills(a.cell)) - Number(!fills(b.cell)) ||
          Number(a.cell.role !== 'face') - Number(b.cell.role !== 'face')
      )
    }
    if (isShowcaseLayout(layout)) {
      if (cardRatio !== 'free') {
        const lock = layout.includes('north') || layout.includes('south') ? 'height' : 'width'
        for (let i = 0; i < pairs.length; i += 1) {
          const pair = pairs[i]
          if (pair.cell.role === 'face') continue
          const aspect = resolveCardAspect(cardRatio, pair.item.srcW ?? 16, pair.item.srcH ?? 9)
          if (!aspect) continue
          pairs[i] = { ...pair, cell: frameMaterialCell(pair.cell, aspect, lock, width, height) }
        }
      }
      if (layout.includes('north') || layout.includes('south')) {
        const mats = pairs.filter((pair) => pair.cell.role !== 'face')
        const aligned = alignGroupX(mats.map((pair) => pair.cell), width, bandAlignX(numParam(values, 'x', 0.5)))
        let n = 0
        for (let i = 0; i < pairs.length; i += 1) {
          if (pairs[i].cell.role === 'face') continue
          pairs[i] = { ...pairs[i], cell: aligned[n] }
          n += 1
        }
      }
      let enterIndex = 0
      for (let i = 0; i < pairs.length; i += 1) {
        if (pairs[i].cell.role === 'face') continue
        pairs[i] = { ...pairs[i], cell: applySlotEnter(pairs[i].cell, anim, enterIndex) }
        enterIndex += 1
      }
    }
  } else if (layout === 'slash-push' && sources.length) {
    for (let i = 0; i < cells.length; i += 1) {
      pairs.push({ cell: cells[i], item: sources[i % sources.length], index: i })
    }
  } else {
    const used = Math.min(cells.length, sources.length)
    for (let i = 0; i < used; i += 1) pairs.push({ cell: cells[i], item: sources[i], index: i })
  }
  const used = pairs.length
  const matPairs = pairs.filter((pair) => pair.cell.role !== 'face')
  const maxInsertRemain = matPairs.length
    ? Math.max(...matPairs.map((pair) => cardInsertRemain(pair, time, stagger, inSec)))
    : 0
  /**
   * 全部入场完的时刻 = 最晚落位的那一格（和下面逐格的 raw 同一套算法）。
   * 原来一律按「序号 × 错开」算，人物格（自己会移动的格子按效果时间、不错开）也被当成最后一个错开的格子，
   * 多算了一个错开：效果条短的时候出场被推到效果条之外（「上栏四次左入」5 秒的效果条一帧出场都没有）。
   * 其它版式两种算法完全一样。
   */
  const landOf = (pair: { cell: SplitCell; index: number }): number =>
    (pair.cell.from || pair.cell.solid
      ? pair.cell.from && pair.cell.role !== 'face'
        ? (pair.cell.delay ?? pair.index) * stagger
        : 0
      : pair.index * stagger) + inSec
  const introEnd = pairs.length ? Math.max(...pairs.map(landOf)) : inSec
  // 出场按「最后一帧」的时刻算，最后一帧正好走完（见 frameSec 的说明）
  const endSec = Math.max(0, duration - Math.max(0, frameSec))
  /**
   * 出场在哪儿走完：展示时长 0（默认）= 效果条最后一帧；大于 0 = 入场完 + 展示时长 + 出场时长（不晚于最后一帧），
   * 之后格子都已离场、垫底接回分屏之前的画面，效果条剩下的时间就是原画面。
   * 原来 holdSec 只挪 outStart，而出场曲线锚在最后一帧，挪了也不动 —— 展示时长在所有分屏版式里都是死的。
   */
  const outEnd = holdSec > 0 ? Math.min(endSec, introEnd + holdSec + outSec) : endSec
  const outStart = Math.max(introEnd, outEnd - outSec)
  /**
   * 出场段长度：正常就是 outSec；片段太短、入场一结束就该出场时，按剩下的时间走完
   * （原来固定按 outSec 算，出场开头那一帧会从 1 直接跳到 0.4 左右，格子猛缩一下）。
   */
  const outSpan = Math.max(1e-3, Math.min(outSec, outEnd - outStart) || outSec)
  const outT =
    outSec <= 0
      ? holdSec > 0 && time >= outEnd
        ? 0
        : 1
      : time < outStart
        ? 1
        : easeOut((outEnd - time) / outSpan)
  /**
   * 出场垫底：分屏结束时格子陆续离开，还没让出的地方会露黑 —— 在最底下垫回一层「分屏之前的画面」
   * （人物那一路；没有人物格的版式取最下层那一路），随格子离开淡入，分屏结束那一帧正好接回原画面。
   *
   * 入场**不**垫原画面：以前进场也垫，结果飞入的格子底下透出一张同样内容的整帧原图，成了「双重画面」
   * （已经分屏了，底下还浮着一张正常的整画面，入场完成才消失），观感很糟。入场未盖到的地方交给版式
   * 自己的底色 / 黑场即可（和专业剪辑里分屏飞入一致）。baseSource 仍要算：下面铺满整屏的底图格判定要用。
   */
  const baseSource = (() => {
    if (pairs.length && (isHeadLayout(layout) || customSplitHasFace(layout))) {
      const face = pairs.find((pair) => pair.cell.role === 'face')?.item
      if (face) return face
    }
    const media = sources.filter((item) => item.kind !== 'motion')
    return media.length ? media.reduce((low, item) => ((item.lane ?? 1) < (low.lane ?? 1) ? item : low)) : undefined
  })()
  const underAlpha = 1 - clamp(outT, 0, 1)
  if (baseSource && underAlpha > 0.004) paintSplitUnderlay(dest, width, height, baseSource, underAlpha)
  const underlay = customSplitLayout(layout)?.paintUnderlay
  if (underlay) {
    dest.save()
    try {
      underlay(dest, width, height, progress, time, duration, values)
    } finally {
      dest.restore()
    }
  }
  for (let i = 0; i < used; i += 1) {
    const { cell, item, index } = pairs[i]
    const srcW = Math.max(1, item.srcW ?? 16)
    const srcH = Math.max(1, item.srcH ?? 9)
    const traveling = Boolean(cell.from || cell.solid)
    const layoutClock = layout === 'slash-push'
    /**
     * 素材格按自己片段的起点计时（卡片一张张插进来）；人物格按效果自己的时间走：
     * 口播片段通常比分屏早开始很久，按片段计时的话人物格一开场就已经「到位」，
     * 从整屏让出半边的那一下不会发生，素材推进来时底下露黑。
     */
    const age = layoutClock ? time : cell.role === 'face' ? faceClock : (item.localSec ?? time)
    const slotDelay = traveling && cell.from && cell.role !== 'face' ? (cell.delay ?? index) * stagger : 0
    const raw = traveling ? (age - slotDelay) / inSec : (time - index * stagger) / inSec
    if (traveling && cell.from && raw < 0) continue
    const appear = easeOut(raw)
    const rest = { x: cell.x, y: cell.y, w: cell.w, h: cell.h }
    const pose = splitAnimPose(
      cellAnimOf(cell),
      appear,
      clamp(outT, 0, 1),
      clamp(item.opacity, 0, 1),
      time,
      speed,
      // 缓推 / 左右移缓推的推移周期：固定 2 秒（原来借用 holdSec 的默认值；展示时长现在另有用处）
      2,
      index,
      width,
      height,
      clamp(raw, 0, 1),
      rest
    )
    /**
     * 自己会移动（from → rest）的格子怎么吃「动画」选项。
     *
     * 入场仍走格子自己的路径（ownPath）的几种情况：动画选「无」（推入类版式的默认）、展示类的插入动画
     * （in-* / 圆形放大，路径就是插入方向）、人物格（按版式让位）、版式自己给格子定了动画、
     * 以及这个版式的面板上根本没有「动画」下拉（标题类人物版式）。这时动画选项不再叠位移；
     * 推入类两格首尾相接，叠缩放 / 旋转会在两格之间裂出黑缝，所以也去掉，只留透明度和画面内推拉。
     *
     * 其余情况 = 用户在面板上明确选了一个动画（弹出、旋转进入、从左滑入…）：素材格停在自己的位置，
     * 完整吃这个动画的位移 / 缩放 / 旋转，人物格照样让位。原来这里一律清掉，推入类 18 个版式和随机卡点
     * 的 87 个动画选项只渲得出 11 种画面 —— 71 个都是同一个淡入、6 个滑入和「无」一模一样，切了没反应。
     * 从中心长出来的格子（随机卡点）路径和动画不会互相打架，两者叠着用。
     */
    const cellAnim = cellAnimOf(cell)
    const insertAnim = cellAnim.startsWith('in-') || cellAnim === 'iris'
    const ownPath =
      !cell.from ||
      !animSelectable ||
      cellAnim === 'none' ||
      insertAnim ||
      cell.role === 'face' ||
      cellOwnsAnim(cell)
    if (traveling) {
      if ((cell.from && ownPath) || insertAnim) {
        pose.dx = 0
        pose.dy = 0
      }
      if (cell.from && ownPath && !insertAnim) {
        pose.scale = 1
        pose.sx = 1
        pose.sy = 1
        pose.rot = 0
      }
    }
    /** 从中心长出来的路径（from 和停稳位置同心）：和所选动画叠着用也不会裂缝 */
    const concentric =
      Boolean(cell.from) &&
      Math.abs((cell.from?.x ?? 0) + (cell.from?.w ?? 0) / 2 - (cell.x + cell.w / 2)) < 1 &&
      Math.abs((cell.from?.y ?? 0) + (cell.from?.h ?? 0) / 2 - (cell.y + cell.h / 2)) < 1
    void progress
    /**
     * 铺满整个画面、而且画的就是垫底那一路（分屏之前的画面）的格子，不做入场 / 退场的缩放、位移、淡入淡出：
     * 它和垫底是同一个画面，一动就是「一个缩小的自己叠在自己上面」（小窗底下那层人物、从整屏让出半边的人物）。
     * 从整屏出发的移动格照样按 from → rest 移动，只是不跟着淡；画面内的推拉（zoom / pan）不受影响。
     * 铺满整屏的**素材**格（圆头像底下的 B-roll）照常按所选动画进出：底下垫着原画面，不会露黑。
     */
    const covers = (b: SplitBox): boolean => b.x <= 0.5 && b.y <= 0.5 && b.x + b.w >= width - 0.5 && b.y + b.h >= height - 0.5
    // 倾斜切分的格子外框是整屏、形状不是：按真实形状算，圆角才进得去
    const fullFrame = covers(rest) && !partialPoly(cell, width, height)
    if (covers(cell.from ?? rest) && (!baseSource || item === baseSource)) {
      pose.alpha = clamp(item.opacity, 0, 1)
      pose.scale = 1
      pose.sx = 1
      pose.sy = 1
      pose.dx = 0
      pose.dy = 0
      pose.rot = 0
    }
    let nextRaw = 0
    if (cell.away && cell.role !== 'face') {
      const mine = cell.delay ?? index
      let nextOrder = Number.POSITIVE_INFINITY
      for (const other of pairs) {
        if (other.cell.role === 'face' || other.cell === cell) continue
        if (slotKey(other.cell) !== slotKey(cell)) continue
        const otherOrder = other.cell.delay ?? other.index
        if (otherOrder <= mine || otherOrder >= nextOrder) continue
        nextOrder = otherOrder
        const otherAge = other.item.localSec ?? time
        const otherDelay = other.cell.from ? otherOrder * stagger : 0
        nextRaw = (otherAge - otherDelay) / inSec
      }
    }
    if (cell.away && nextRaw >= 1) continue
    const live = cell.from && (ownPath || concentric)
      ? cell.away && nextRaw > 0
        ? lerpBox(rest, cell.away, easeOut(nextRaw) * clamp(outT, 0, 1))
        : lerpBox(cell.from, rest, appear * clamp(outT, 0, 1))
      : cell
    /**
     * 接缝淡化带跟着推开的进度缩放（见 featherHalfSeam）：两格从「人物整屏、素材在画外」一起推到停稳位置，
     * 它们的重叠宽度 = 进度 × 带宽。带宽不跟着缩的话，推到一半时素材渐隐的那一截底下还没有人物，透出黑边。
     */
    const seamScale = cell.feather && cell.from && (ownPath || concentric) && !(cell.away && nextRaw > 0) ? appear * clamp(outT, 0, 1) : 1
    const drawn: SplitCell = {
      ...cell,
      ...live,
      poly:
        cell.poly && (live.x !== rest.x || live.y !== rest.y)
          ? cell.poly.map(([px, py]) => [px + (live.x - rest.x), py + (live.y - rest.y)])
          : cell.poly,
      ...(cell.feather ? { feather: { ...cell.feather, px: cell.feather.px * clamp(seamScale, 0, 1) } } : {})
    }
    // 人物格按人脸取景（见 faceFitBox）；素材格、完整模式照旧居中
    const box =
      cell.role === 'face' && item.kind !== 'motion' && fit !== 'contain' && fit !== 'stretch'
        ? faceFitBox(srcW, srcH, drawn, item.face, drawn.clip === 'circle' || drawn.clip === 'capsule', pose.zoom, pose.panX, pose.panY)
        : fitBox(srcW, srcH, drawn, fit, pose.zoom, pose.panX, pose.panY)
    dest.save()
    dest.globalCompositeOperation = 'source-over'
    dest.filter = 'none'
    dest.globalAlpha = pose.alpha
    const cx = drawn.x + drawn.w / 2
    const cy = drawn.y + drawn.h / 2
    dest.translate(cx + pose.dx, cy + pose.dy)
    dest.rotate((((drawn.rotate ?? 0) + pose.rot) * Math.PI) / 180)
    dest.scale(pose.scale * pose.sx, pose.scale * pose.sy)
    dest.translate(-cx, -cy)
    // 铺满整个画面的格子不切圆角：切了只会在成片四角露出黑底；带 roundKey 的格子按自己的参数（见 splitCellRadius）
    const cellRadius = fullFrame ? 0 : splitCellRadius(drawn, values, width, height, radius)
    if (pose.reveal) {
      // 擦开类：按进度只露出格子的一侧（底板、画面、描边一起被擦出来）
      const p = clamp(pose.reveal.p, 0, 1)
      if (p <= 0.002) {
        dest.restore()
        continue
      }
      dest.beginPath()
      if (pose.reveal.kind === 'left') dest.rect(drawn.x - 2, drawn.y - 2, drawn.w * p + 2, drawn.h + 4)
      else dest.rect(drawn.x + drawn.w * (1 - p), drawn.y - 2, drawn.w * p + 2, drawn.h + 4)
      dest.clip()
    }
    paintMat(dest, drawn, cellRadius)
    dest.save()
    clipCell(dest, drawn, cellRadius)
    const cellMask = drawn.mask
    paintWithFade(
      dest,
      drawn,
      (layer) => {
        if (cell.role === 'face' && item.face && !item.face.body && fit !== 'contain' && fit !== 'stretch' &&
          (box.x > drawn.x+.01 || box.y > drawn.y+.01 || box.x+box.w < drawn.x+drawn.w-.01 || box.y+box.h < drawn.y+drawn.h-.01)) {
          layer.save()
          layer.filter = 'blur(' + Math.max(3, Math.min(drawn.w, drawn.h)*.045) + 'px) brightness(0.78)'
          item.paint(layer, fitBox(srcW, srcH, drawn, 'cover', 1.3))
          layer.restore()
        }
        item.paint(layer, box)
      },
      cellMask ? (layer) => cellMask(layer, width, height, values, time) : undefined
    )
    dest.restore()
    if (drawn.role === 'face' && (drawn.clip === 'circle' || drawn.clip === 'capsule')) paintFaceRing(dest, drawn)
    dest.restore()
    const slot = drawn.role === 'face' ? 0 : (drawn.delay ?? index) + 1
    const typed =
      drawn.role === 'face' ? strParam(values, 'faceKw', '') : strParam(values, `kw${slot}`, '')
    const reserved = Boolean(cell.caption)
    const overlaySlot = reserved && boxesOverlap(cell, cell.caption as SplitBox)
    const keyword = prettyLabel(typed.trim() || (showTitle ? item.label || '' : ''))
    const allowFace = drawn.role !== 'face' || Boolean(typed.trim())
    if (showTitle && keyword && allowFace && nextRaw <= 0) {
      // 人物格按效果时间在入场时长走完时落位；cardInsertRemain 对人物格恒给 0，
      // 「各卡落位后」的标题进度就一直停在 0 —— 填了头像标题也永远不出来
      const ownRemain =
        drawn.role === 'face' ? (traveling ? inSec - faceClock : index * stagger + inSec - faceClock) : cardInsertRemain({ cell, item, index }, time, stagger, inSec)
      const titleIndex = Math.max(
        0,
        matPairs.findIndex((pair) => pair.cell === cell || pair.item === item)
      )
      /**
       * 同一个格子里会被后一张顶替的卡（依次左入 / 轮播这类）等不到「全部入场」：
       * 最后一张落位时它早被挤出去了，「全部入场后」的标题一次都画不出来 —— 素材 1 / 2 标题填了也看不到。
       * 用户给这张卡填了标题时改按「各卡落位后」出；没填（默认）照旧，画面不变。
       */
      const replaced =
        Boolean(cell.away) &&
        pairs.some(
          (other) =>
            other.cell !== cell &&
            other.cell.role !== 'face' &&
            slotKey(other.cell) === slotKey(cell) &&
            (other.cell.delay ?? other.index) > (cell.delay ?? index)
        )
      const timing =
        replaced && typed.trim() && (titleTiming === 'after-all' || titleTiming === 'after-stagger') ? 'after-own' : titleTiming
      const titleRaw = titleAppearRaw(
        timing,
        appear,
        ownRemain,
        maxInsertRemain,
        titleIndex,
        titleInSec,
        Math.max(0.04, stagger)
      )
      if (titleRaw > 0) {
        const tagT = easeOut(titleRaw)
        const parked = { x: cell.x, y: cell.y, w: cell.w, h: cell.h }
        const slotMode = reserved && !overlaySlot
        const flowGuess = resolveTitleFlow(titleFlow, titlePlace, titlePlace === 'left' || titlePlace === 'right')
        let target = slotMode
          ? tagTarget(cell, parked, width, height, titleGap)
          : titleBoxForPlace(titlePlace, drawn, parked, width, height, titleGap, titlePad, flowGuess, titleSize)
        const flow = resolveTitleFlow(titleFlow, titlePlace, target.beside)
        if (slotMode && flow === 'vertical' && target.beside) {
          const side = target.box.x + target.box.w / 2 < parked.x + parked.w / 2 ? 'left' : 'right'
          target = {
            beside: true,
            box: sideTitleBox(parked, side, width, height, titleGap, titleSize, titlePad, true)
          }
        }
        const u = 1 - tagT
        let chip = target.box
        if (titleMotion === 'rise') chip = { ...chip, y: chip.y + chip.h * 0.55 * u }
        else if (titleMotion === 'drop') chip = { ...chip, y: chip.y - chip.h * 0.55 * u }
        else if (titleMotion === 'slide') {
          if (titlePlace === 'right' || (target.beside && chip.x >= parked.x + parked.w / 2)) {
            chip = { ...chip, x: chip.x + Math.max(18, chip.w * 0.35) * u }
          } else {
            // 标题不在格子右侧时一律从左边横向滑进来。原来叠加 / 上下方的标题是纵向上移 0.45 个字条高，
            // 和默认的「升起」（0.55）几乎一样 —— 六十多个版式里这两个选项看不出区别
            chip = { ...chip, x: chip.x - Math.max(18, chip.w * 0.35) * u }
          }
        }
        const shown =
          titleMotion === 'type'
            ? [...keyword].slice(0, Math.max(1, Math.ceil(tagT * [...keyword].length))).join('')
            : keyword
        const scale =
          titleMotion === 'pop' ? 0.42 + tagT * 0.58 : titleMotion === 'spin' ? 0.7 + tagT * 0.3 : 1
        const sx = titleMotion === 'flip' ? Math.max(0.04, tagT) : 1
        const rot = titleMotion === 'spin' ? u * 64 : 0
        // 标题跟着格子一起出场（原来格子都退了标题还亮着，最后一帧硬切掉）
        const alpha = (titleMotion === 'none' || titleMotion === 'type' ? 1 : tagT) * clamp(outT, 0, 1)
        const drawTitle = () => {
          dest.save()
          dest.globalAlpha = alpha
          const tcx = chip.x + chip.w / 2
          const tcy = chip.y + chip.h / 2
          dest.translate(tcx, tcy)
          dest.rotate((rot * Math.PI) / 180)
          dest.scale(scale * sx, scale)
          dest.translate(-tcx, -tcy)
          paintKeywordChip(dest, chip, shown, {
            size: titleSize,
            maxLines: titleLines,
            align:
              target.beside || overlayDock(titlePlace) === 'center' || titlePlace === 'below'
                ? 'middle'
                : overlayDock(titlePlace) === 'top' || titlePlace === 'above'
                  ? 'top'
                  : 'middle',
            textAlign: titleAlign === 'left' || titleAlign === 'right' ? titleAlign : 'center',
            color: titleColor,
            opacity: titleOpacity,
            stroke: titleStroke,
            flow
          })
          dest.restore()
        }
        if (layout.startsWith('pb-') && !slotMode && ['above','below','left','right'].includes(titlePlace)) {
          externalTitles.push(drawTitle)
        } else drawTitle()
      }
    }
  }
  // 自定义分屏的装饰层画在所有格子之上（标题条、边框、角标）
  const overlay = customSplitLayout(layout)?.paintOverlay
  if (overlay) {
    dest.save()
    try {
      overlay(dest, width, height, progress, time, duration, values)
    } finally {
      dest.restore()
    }
  }
  for (const title of externalTitles) title()
}

const THUMB_COLORS = ['#38bdf8', '#f59e0b', '#a78bfa', '#34d399', '#f472b6', '#facc15', '#fb7185', '#2dd4bf', '#c084fc']

function thumbCount(layout: string): number {
  if (layout.startsWith('head-')) {
    if (layout === 'head-center') return 5
    if (layout === 'head-strip' || layout === 'head-mag' || layout === 'head-cap') return 4
    if (
      layout === 'head-left' ||
      layout === 'head-right' ||
      layout === 'head-duo' ||
      layout === 'head-capsule-left' ||
      layout === 'head-rise-plate' ||
      layout === 'head-multi-duo-top' ||
      layout === 'head-multi-duo-side' ||
      layout === 'head-show-stack' ||
      layout === 'head-show-offset' ||
      layout === 'head-show-north-duo' ||
      layout === 'head-show-south-duo'
    ) {
      return 3
    }
    if (layout === 'head-show-reel-top4' || layout === 'head-show-reel-duo') return 5
    if (
      layout === 'head-show-reel-top' ||
      layout === 'head-show-reel-mid' ||
      layout === 'head-show-reel-wide' ||
      layout.startsWith('head-show-trio') ||
      layout === 'head-show-north-reel' ||
      layout === 'head-show-north-trio' ||
      layout === 'head-show-north-offset' ||
      layout === 'head-show-south-reel' ||
      layout === 'head-show-south-trio' ||
      layout === 'head-show-south-offset'
    ) {
      return 4
    }
    if (
      layout === 'head-multi-quad' ||
      layout === 'head-multi-around' ||
      layout === 'head-multi-tiles' ||
      layout === 'head-march-rtl4'
    ) {
      return 5
    }
    if (layout === 'head-march-rtl2') return 3
    if (layout === 'head-turn-ltr4') return 5
    if (
      layout.startsWith('head-multi-') ||
      layout.startsWith('head-named-') ||
      layout.startsWith('head-march-') ||
      layout.startsWith('head-turn-')
    ) {
      return 4
    }
    return 2
  }
  if (['vstrips5', 'venetian', 'accordion'].includes(layout)) return 5
  if (['vstrips4', 'hstrips4', 'tiltstrips', 'blinds', 'splinter', 'mosaic', 'cascade', '4t', '4l', '4'].includes(layout)) {
    return 4
  }
  if (layout === 'slash-push') return 3
  if (layout === 'pc-window') return 1
  if (layout === 'conveyor' || layout === 'matrix-zoom') return 4
  if (['pip', 'orbit', 'golden', 'offset2', 'overlap2', 'slash', 'peek', 'tilt2', 'trap', 'duetbar', 'fold', 'notch'].includes(layout) || layout.startsWith('2')) {
    return 2
  }
  if (layout === '6') return 6
  if (layout === '9') return 9
  return 3
}

/**
 * 这 12 个 layout 在 `paintSplitLayout` 开头就被专用渲染器接走了（见那边的 early return），
 * `splitCells` 里**没有**它们的分支。所以不能靠数格子来问它们要几路素材 ——
 * 真去数会落到 `splitCells` 的全局兜底 `grid(2,1)`，得到一个和实际无关的 2。
 *
 * 它们各自要几路由自己的绘制函数决定，这里沿用 `thumbCount` 的判断。
 */
const OWN_RENDERER_LAYOUTS: ReadonlySet<string> = new Set([
  'diag-mask',
  'page-flip',
  'slide-cards',
  'cursor-click',
  'doc-stack',
  'pull-cards',
  'card-scale',
  'column-roll',
  'circle-open',
  'angular-sweep',
  'beat-layer-flash',
  'strip-slide',
  // 几何块遮罩卡点（splitPanelBeat.ts）：同一时间两路（揭开中的新画面 + 底），缩略图轮换 3 路
  'panel-beat',
  // 万物生长（splitGrow.ts）：同一时间两路（正在长的这张 + 上一张），缩略图轮换 3 路
  'grow',
  // 蒙版快切片头 / 小窗卡点（splitWindows.ts）：同一时间最多五路（底 + 四个小窗），缩略图轮换 3 路
  'vlog-cut',
  'pip-beat',
  // 卡片式口播（splitTalkCard.ts）：人像一路 + 素材格一路，缩略图演示用 3 路（第一路当人像）
  'talk-card',
  // 运动口播（splitMotionTalk.ts）：主画面一路 + 素材一路，缩略图演示同上（第一路当主画面）
  'motion-talk',
  // 细节展示口播（splitDetailShow.ts）：主画面一路 + 同时好几个素材小窗，缩略图演示同上（第一路当主画面，其余轮着当素材）
  'detail-show',
  // 电脑窗口（splitPcWindow.ts）：效果条下面所有画面叠好放进窗口的画面框，缩略图演示只用 1 路
  'pc-window',
  // 多轨传送带 / 镜头拉远视频矩阵（本文件）：需要多路视频，缩略图演示 4 路
  'conveyor',
  'matrix-zoom'
])

/** 数格子用的参考画幅。格数只取决于布局本身，画幅多大都一样，取个常见的就行。 */
const REF_W = 1920
const REF_H = 1080
const REF_GAP = 8

const sourceCountCache = new Map<string, number>()

/**
 * 这个分屏效果要喂几路素材才能填满它的格子。
 *
 * **直接问布局本身**：真跑一次 `splitCells` 数出格子数，而不是另外维护一张表。
 *
 * 为什么非这样不可：以前这里走 `thumbCount`，那是一条和 `splitCells` 完全独立的硬编码
 * if 链。两边各自演进，早就对不上了 —— `headMoreCells` 里后加的那批陈列布局
 * （右侧竖栏、四角卡片、L 型三卡…共 21 个）压根没同步进 `thumbCount`，
 * 全部落到 head 兜底的「2 路」，而它们实际产 3~5 个格子。
 * 于是效果面板的预览图里，好几个格子永远是空的，看起来就像这个效果坏了。
 * 还有反过来的：`head-cap` 要 4 路只有 3 格、`accordion` 要 5 路只有 4 格，
 * 多喂的那一路在 `paintSplitLayout` 的 `Math.min` 那里被静默丢掉。
 *
 * 数格子有个循环依赖要处理：少数布局的**格数本身取决于喂进来几路**
 * （`auto` 按路数选布局、`rand-pop` 按路数撒卡片、`slash-push` 按路数切条）。
 * 所以用不动点迭代 —— 拿上一轮的格数当下一轮的路数，稳定了就是答案。
 * 实测都在两轮内收敛；设上限纯粹是防某个布局左右摇摆导致死循环。
 */
export function splitSourceCount(effectId: string): number {
  if (!isSplitEffect(effectId)) return 0
  // 削法必须和 paintSplitLayout 一致，否则面板按一个布局备素材、画面按另一个布局画
  const layout = effectId === 'fx-split-auto' ? 'auto' : effectId.replace('fx-split-', '')
  const cached = sourceCountCache.get(layout)
  if (cached !== undefined) return cached
  const count = OWN_RENDERER_LAYOUTS.has(layout) ? thumbCount(layout) : cellCountOf(layout)
  sourceCountCache.set(layout, count)
  return count
}

/**
 * 真跑布局数格子，用不动点迭代解开「格数 ↔ 路数」的互相依赖。
 *
 * 带发散保护：万一某个布局的格数恒等于「路数 + k」，迭代会一路往上爬永不相等。
 * 那种布局是实现本身有问题（格子总比素材多，最后一格必然空着），
 * 但审计脚本不该因此转圈，所以第一次发现「越迭代越多」就停下，用第一轮的结果。
 */
function cellCountOf(layout: string): number {
  const first = splitCells(layout, thumbCount(layout), REF_W, REF_H, REF_GAP, undefined, 0, thumbExtras(layout)).length
  let count = first
  for (let round = 0; round < 4; round += 1) {
    const n = splitCells(layout, count, REF_W, REF_H, REF_GAP, undefined, 0, thumbExtras(layout)).length
    if (n === count) return Math.max(1, count)
    if (n > count) return Math.max(1, first)
    count = n
  }
  return Math.max(1, count)
}

/**
 * 格数随喂进来的路数变（自动版式、随机卡点、多角斜分）：喂几路就换一套格子（auto 两路是双斜分、
 * 三路是斜条…）。引擎把下面所有可见的画面层都喂给分屏，所以判参数时这几个版式按几种常见路数各算一遍。
 */
const COUNT_DRIVEN_LAYOUTS: ReadonlySet<string> = new Set(['auto', 'rand-pop', 'rand-pop-face', 'slash-push'])
const COUNT_DRIVEN_PROBES: readonly number[] = [2, 3, 4, 5, 6, 9]

/**
 * 判参数用的参考画幅：横屏、竖屏、方屏各算一遍，任一画幅下用得上就保留。
 * 有的版式按画幅走不同的几何（标题人物版的主格占比在竖屏是上下分、横屏是左右分，
 * 有的只在其中一种里起作用），只按横屏判会把竖屏口播里有用的滑块裁掉。
 */
const PROBE_FRAMES: ReadonlyArray<readonly [number, number]> = [
  [REF_W, REF_H],
  [REF_H, REF_W],
  [REF_H, REF_H]
]

/**
 * 两组格子（连同出发 / 离场位置、裁形顶点、标题框等全部字段）在 0.1px 精度下是不是一样。
 * 逐字段比、碰到不同就停：splitParamsInUse 每个效果要比上百次，拼字符串签名比这慢一倍。
 */
function sameProbeShape(a: unknown, b: unknown): boolean {
  if (typeof a === 'number' && typeof b === 'number') return Math.round(a * 10) === Math.round(b * 10)
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  const ka = Object.keys(a)
  if (ka.length !== Object.keys(b).length) return false
  for (const k of ka) {
    if (!sameProbeShape((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k])) return false
  }
  return true
}

/** 圆角不进的裁形（这些格子按自己的形状裁，cellPath 的兜底矩形分支才读圆角） */
const ROUNDLESS_CLIPS: ReadonlySet<string> = new Set(['poly', 'diag-a', 'diag-b', 'slash-a', 'slash-b', 'circle', 'capsule', 'diamond', 'hex', 'arch'])

/**
 * 「错开」在这组格子里有没有用（和 paintSplitLayout 里逐格的 raw / landOf 同一套规则）：
 * - 不自己移动的格子按序号错开：序号 ≥ 1 的格子就吃错开；
 * - 自己移动的素材格按 delay（没有就按序号）错开，人物格按效果时间走、不错开；
 * - 两个以上素材格时「全部入场后逐条」的标题按它一条条出；
 * - 参考版式的装饰层按「入场 + 错开 × (格数 − 1)」等格子全部进场（splitRef 的 painter）。
 * 只有一个素材格 + 一个人物格、两格都自己移动的版式（半屏、人物滑走 / 推入这一类）错开完全不起作用。
 * 人物版式的配对顺序：素材格按出现顺序排 0、1、2…，人物格排最后（见 paintSplitLayout 的 pairs）。
 */
function staggerMatters(layout: string, cells: SplitCell[]): boolean {
  if (customSplitLayout(layout) && cells.length >= 2) return true
  const headLike = isHeadLayout(layout) || customSplitHasFace(layout)
  const mats = cells.filter((cell) => cell.role !== 'face')
  if (mats.length >= 2) return true
  const ordered = headLike ? [...mats, ...cells.filter((cell) => cell.role === 'face')] : cells
  return ordered.some((cell, index) => {
    const traveling = Boolean(cell.from || cell.solid)
    if (!traveling) return index > 0
    return Boolean(cell.from) && cell.role !== 'face' && (cell.delay ?? index) > 0
  })
}

/**
 * 「标题间距」在这组格子里有没有用：按 paintSplitLayout 摆标题的同一套函数（tagTarget / titleBoxForPlace /
 * sideTitleBox，夹边也在它们里面），把每个格子的标题放到格子外的四个方向，间距换几个值看标题框动不动。
 * 格子贴满画面、外面放不下标题时这几个函数会把标题夹回画面里，间距怎么拖都不动。
 * 预留了标题位的格子（cell.caption，不和格子重叠）不看「标题位置」，按预留位摆，也一起判。
 */
function titleGapMatters(cells: SplitCell[], width: number, height: number, gap: number, size: number, pad: number): boolean {
  const gaps = [0, gap + 40].filter((g) => g !== gap)
  for (const cell of cells) {
    const parked: SplitBox = { x: cell.x, y: cell.y, w: cell.w, h: cell.h }
    const boxesAt = (g: number): SplitBox[] => {
      if (cell.caption && !boxesOverlap(cell, cell.caption)) {
        const slot = tagTarget(cell, parked, width, height, g)
        return slot.beside
          ? [slot.box, sideTitleBox(parked, 'left', width, height, g, size, pad, true), sideTitleBox(parked, 'right', width, height, g, size, pad, true)]
          : [slot.box]
      }
      const out: SplitBox[] = []
      for (const place of ['above', 'below', 'left', 'right']) {
        for (const flow of ['horizontal', 'vertical'] as const) {
          out.push(titleBoxForPlace(place, cell, parked, width, height, g, pad, flow, size).box)
        }
      }
      return out
    }
    const ref = boxesAt(gap)
    if (gaps.some((g) => !sameProbeShape(boxesAt(g), ref))) return true
  }
  return false
}

/**
 * 面板上的分屏参数在这个版式里**用不用得上**，返回 keys 里用得上的那些。
 * 用不上 = 改它画面一帧都不会变，不该出现在属性面板上。
 *
 * 通用参数表（splitParams / headParams / 展示类 / 参考版式）是整批套在几百个版式上的，
 * 而倾斜、主格占比、分条数只有十来个版式读，人物位置 / 大小只有圆头像这一类读，
 * 素材 4 标题在三格版式里根本没有第四格 —— 控件体检扫出来上千个「拖了没反应」，大头都是这种。
 *
 * 判法和 {@link splitSourceCount} 一样**直接问布局**：按 paintSplitLayout 同一条路径
 * （splitCells → applyHeadRatio → applyHeadGap）用默认值和改过的值各算一遍格子，格子没变就是用不上
 * （横屏 / 竖屏 / 方屏都算，见 PROBE_FRAMES）。gap / tilt / ratio / strips / y / width / height
 * 在 paintSplitLayout 里只喂给这条路径，所以「格子不变」严格等价于「画面不变」；
 * x 在上下带状陈列版式里还管素材组的水平对齐（alignGroupX），那几个版式一律保留。
 * 圆角 / 素材标题 / 错开 / 标题间距按算出来的格子判：圆角只对矩形类、不铺满的格子和卡片底板起作用；
 * 素材 N 标题要有第 N 个素材格；错开要至少两格（它除了错开各格入场，还决定「全部入场完」的时刻 ——
 * 标题「全部入场后」出现、展示时长从那里起算 —— 两格以上就一律保留）；标题间距见 titleGapMatters。
 * 格数跟着路数变的版式（COUNT_DRIVEN_LAYOUTS）按几种路数都算，任一种用得上就保留。
 *
 * 不在这里判的：自带渲染器的 12 个版式（OWN_RENDERER_LAYOUTS）参数表是各自写的，一律保留。
 */
export function splitParamsInUse(effectId: string, keys: readonly string[], values: MotionValues): Set<string> {
  const layout = effectId === 'fx-split-auto' ? 'auto' : effectId.replace('fx-split-', '')
  if (!isSplitEffect(effectId) || OWN_RENDERER_LAYOUTS.has(layout)) return new Set(keys)
  const counts = COUNT_DRIVEN_LAYOUTS.has(layout) ? COUNT_DRIVEN_PROBES : [splitSourceCount(effectId)]
  const titleGap = numParam(values, 'titleGap', 8)
  const titleSize = numParam(values, 'titleSize', 28)
  const titlePad = numParam(values, 'titlePad', 10)
  const pipDef = pipDefaults(layout)
  const extras = thumbExtras(layout)
  const base = {
    gap: numParam(values, 'gap', splitGeometrySpec(layout)?.gap ?? REF_GAP),
    tilt: numParam(values, 'tilt', extras.tilt),
    ratio: numParam(values, 'ratio', extras.ratio),
    strips: numParam(values, 'strips', extras.strips),
    x: numParam(values, 'x', pipDef.x),
    y: numParam(values, 'y', pipDef.y),
    width: numParam(values, 'width', pipDef.w),
    height: numParam(values, 'height', pipDef.h)
  }
  type Probe = typeof base
  const nudges: Record<keyof Probe, number[]> = {
    gap: [base.gap + 40],
    tilt: [base.tilt + 15, base.tilt - 15],
    ratio: [clamp(base.ratio + 0.15, 0.1, 0.9), clamp(base.ratio - 0.15, 0.1, 0.9)],
    strips: [base.strips + 2],
    x: [clamp(base.x + 0.15, 0, 0.95), clamp(base.x - 0.15, 0, 0.95)],
    y: [clamp(base.y + 0.15, 0, 0.95), clamp(base.y - 0.15, 0, 0.95)],
    width: [clamp(base.width + 0.12, 0.05, 1), clamp(base.width - 0.12, 0.05, 1)],
    height: [clamp(base.height + 0.12, 0.05, 1), clamp(base.height - 0.12, 0.05, 1)]
  }
  const enter = strParam(values, 'enter', 'meet')
  const bandShowcase = isShowcaseLayout(layout) && (layout.includes('north') || layout.includes('south'))
  const live = new Set<string>()
  const pending = keys.filter((key) => {
    if (key === 'x' && bandShowcase) {
      live.add(key)
      return false
    }
    return true
  })
  for (const count of counts) {
    for (const [frameW, frameH] of PROBE_FRAMES) {
      if (pending.every((key) => live.has(key))) return live
      const cellsOf = (v: Probe): SplitCell[] => {
        let cells = splitCells(layout, count, frameW, frameH, v.gap, { x: v.x, y: v.y, w: v.width, h: v.height }, 0, {
          tilt: v.tilt,
          ratio: v.ratio,
          strips: v.strips,
          enter
        })
        if (isTitledHead(layout)) cells = applyHeadRatio(cells, frameW, frameH, v.ratio)
        if (isHeadLayout(layout)) cells = applyHeadGap(cells, v.gap, frameW, frameH)
        return cells
      }
      const cells = cellsOf(base)
      const covers = (b: SplitBox): boolean => b.x <= 0.5 && b.y <= 0.5 && b.x + b.w >= frameW - 0.5 && b.y + b.h >= frameH - 0.5
      const mats = cells.filter((c) => c.role !== 'face').length
      for (const key of pending) {
        if (live.has(key)) continue
        let used: boolean
        if (key in base) {
          const k = key as keyof Probe
          used = nudges[k].some((v) => !sameProbeShape(cellsOf({ ...base, [k]: v }), cells))
        } else if (key === 'round') {
          // 圆角只进矩形类裁形、打了 roundPoly 的版式多边形和卡片底板（cellPath / paintMat）；
          // 铺满整屏的格子不切圆角（多边形按真实形状算，见 partialPoly）
          // 带 roundKey 的格子圆角由自己的参数管（大图 / 小格圆角），不吃通用「圆角」
          used = cells.some(
            (c) =>
              !c.roundKey &&
              (Boolean(c.mat) ||
                (c.roundPoly
                  ? !covers(c) || partialPoly(c, frameW, frameH)
                  : !covers(c) && !ROUNDLESS_CLIPS.has(String(c.clip ?? ''))))
          )
        } else if (key === 'faceKw') {
          used = cells.some((c) => c.role === 'face')
        } else if (key === 'stagger') {
          used = staggerMatters(layout, cells)
        } else if (key === 'titleGap') {
          used = titleGapMatters(cells, frameW, frameH, titleGap, titleSize, titlePad)
        } else if (key === 'anim') {
          /**
           * 「动画」只作用在素材格上：只有一个铺满整屏的格子（就是垫底那一路，见 paintSplitLayout 的 covers）时
           * 它不做入出场，选什么动画画面都一样（2026-11-28 体检：排版模板里这种单图整屏款「动画」拖了没反应）。
           * 人物版式里铺满整屏的素材格（圆头像底下的 B-roll）照常按动画进出，所以人物版式一律保留。
           */
          const matCells = cells.filter((c) => c.role !== 'face')
          used = isHeadLayout(layout) || matCells.length >= 2 || matCells.some((c) => !covers(c))
        } else {
          const kw = /^kw(\d+)$/.exec(key)
          // 条格类版式（多角斜分、不等宽竖条…）的格数跟着「分条数」走：分条数拉满时有第 N 格也算用得上
          used = kw
            ? Number(kw[1]) <= mats ||
            Number(kw[1]) <= cellsOf({ ...base, strips: Math.max(base.strips, 8) }).filter((c) => c.role !== 'face').length
            : true
        }
        if (used) live.add(key)
      }
    }
  }
  return live
}

/**
 * 这个版式有几个素材格、有没有人物格（默认参数，横 / 竖 / 方三种画幅、几种路数里取最多）。
 *
 * 用途：格子标题的「位置 / 动画 / 行数 / 间距 / 边距」只作用在画出来的格子标题上。
 * 素材格的标题默认就有（素材名 / 素材 N 标题），人物格只有填了「人物标题」才画（paintSplitLayout 的 allowFace）。
 * 所以一个素材格都没有的版式（排版模板里「人像 + 自己画的文字」那批），这几项要先填人物标题才起作用；
 * 连人物格也没有的，这几项永远用不上（2026-11-28 体检：p17 / p10 一批模板标题位置等拖了没反应）。
 * 自带渲染器的版式（OWN_RENDERER_LAYOUTS）不在这里判，按有素材格算。
 */
export function splitCellRoles(effectId: string): { mats: number; face: boolean } {
  const layout = effectId === 'fx-split-auto' ? 'auto' : effectId.replace('fx-split-', '')
  if (!isSplitEffect(effectId) || OWN_RENDERER_LAYOUTS.has(layout)) return { mats: 1, face: true }
  const counts = COUNT_DRIVEN_LAYOUTS.has(layout) ? COUNT_DRIVEN_PROBES : [splitSourceCount(effectId)]
  const extras = thumbExtras(layout)
  const pip = pipDefaults(layout)
  const gap = splitGeometrySpec(layout)?.gap ?? REF_GAP
  let mats = 0
  let face = false
  for (const count of counts) {
    for (const [frameW, frameH] of PROBE_FRAMES) {
      const cells = splitCells(layout, count, frameW, frameH, gap, { x: pip.x, y: pip.y, w: pip.w, h: pip.h }, 0, {
        tilt: extras.tilt,
        ratio: extras.ratio,
        strips: extras.strips,
        enter: 'meet'
      })
      mats = Math.max(mats, cells.filter((c) => c.role !== 'face').length)
      face = face || cells.some((c) => c.role === 'face')
    }
  }
  return { mats, face }
}

export type SplitTitleUse = 'mats' | 'face' | 'none'

/**
 * 格子标题的「位置 / 边距 / 间距」在这个版式里谁用得上：素材格（mats）、只有人物格（face，要先填人物标题）、都用不上（none）。
 *
 * 判法照 paintSplitLayout 画标题那一段：
 * - 预留了标题位的格子（cell.caption，不和格子重叠 = slotMode）按预留位摆，不看「标题位置」；
 *   边距只在预留位在格子旁边（beside）、竖排时进 sideTitleBox。
 * - 其余格子：位置、边距都用得上（叠加时边距是标题离格边的距离）；间距按 titleGapMatters 判。
 * - 人物格的标题只有填了「人物标题」才画。
 * slotOnly = 素材格全是预留标题位的：这时「标题间距」不管「标题位置」选什么都起作用（tagTarget 读它）。
 */
export function splitTitleUse(effectId: string, values: MotionValues): { place: SplitTitleUse; pad: SplitTitleUse; gap: SplitTitleUse; slotOnly: boolean } {
  const layout = effectId === 'fx-split-auto' ? 'auto' : effectId.replace('fx-split-', '')
  const all = { place: 'mats' as const, pad: 'mats' as const, gap: 'mats' as const, slotOnly: false }
  if (!isSplitEffect(effectId) || OWN_RENDERER_LAYOUTS.has(layout)) return all
  const counts = COUNT_DRIVEN_LAYOUTS.has(layout) ? COUNT_DRIVEN_PROBES : [splitSourceCount(effectId)]
  const extras = thumbExtras(layout)
  const pip = pipDefaults(layout)
  const gapPx = numParam(values, 'gap', splitGeometrySpec(layout)?.gap ?? REF_GAP)
  const titleGap = numParam(values, 'titleGap', 8)
  const titleSize = numParam(values, 'titleSize', 28)
  const titlePad = numParam(values, 'titlePad', 10)
  const ratio = numParam(values, 'ratio', extras.ratio)
  const use = { place: { mats: false, face: false }, pad: { mats: false, face: false }, gap: { mats: false, face: false } }
  let slotOnly = true
  let anyMat = false
  for (const count of counts) {
    for (const [frameW, frameH] of PROBE_FRAMES) {
      let cells = splitCells(layout, count, frameW, frameH, gapPx, { x: pip.x, y: pip.y, w: pip.w, h: pip.h }, 0, {
        tilt: numParam(values, 'tilt', extras.tilt),
        ratio,
        strips: numParam(values, 'strips', extras.strips),
        enter: strParam(values, 'enter', 'meet')
      })
      if (isTitledHead(layout)) cells = applyHeadRatio(cells, frameW, frameH, ratio)
      if (isHeadLayout(layout)) cells = applyHeadGap(cells, gapPx, frameW, frameH)
      for (const cell of cells) {
        const role = cell.role === 'face' ? 'face' : 'mats'
        const slot = Boolean(cell.caption) && !boxesOverlap(cell, cell.caption as SplitBox)
        if (role === 'mats') anyMat = true
        if (!slot) {
          use.place[role] = true
          use.pad[role] = true
          if (role === 'mats') slotOnly = false
        } else if (tagTarget(cell, { x: cell.x, y: cell.y, w: cell.w, h: cell.h }, frameW, frameH, titleGap).beside) {
          use.pad[role] = true
        }
        if (!use.gap[role] && titleGapMatters([cell], frameW, frameH, titleGap, titleSize, titlePad)) use.gap[role] = true
      }
    }
  }
  const pick = (u: { mats: boolean; face: boolean }): SplitTitleUse => (u.mats ? 'mats' : u.face ? 'face' : 'none')
  return { place: pick(use.place), pad: pick(use.pad), gap: pick(use.gap), slotOnly: anyMat && slotOnly }
}

/**
 * 「用户一个参数都没调」时的 extras，取值逐字抄自 `paintSplitLayout`（见那边读
 * tilt / ratio / strips 的三行）。数格子和画缩略图都用它。
 *
 * 三个里只有 `strips` 影响格数（条格类布局按它切几条），tilt / ratio 只改几何比例。
 * 但还是三个都对齐 —— 缩略图画出来的样子该和默认参数下的实际渲染一致，
 * 以前这里 tilt 写的是 12、ratio 少了标题版的 0.44 分支，缩略图的倾斜和占比就有偏差。
 * 现在和 paintSplitLayout 共用 splitGeometryDefaults（按版式的默认值，见 SPLIT_GEOMETRY）。
 */
function thumbExtras(layout: string): { tilt: number; ratio: number; strips: number } {
  return splitGeometryDefaults(layout)
}

/**
 * 「多轨素材依次入场」这一类效果的通用缩略图：三张错开的卡片 + 一个入场箭头。
 *
 * 用在那 12 个自带渲染器的 layout 上。它们各自的动作不一样（翻页、抽卡、扫描、逐格闪…），
 * 一张静态图表达不了，但至少能说清共同点：**多路素材、依次进场**。
 * 比落到 `splitCells` 兜底画出来的左右二分诚实得多。
 */
function paintMultiTrackThumb(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const pad = Math.max(2, width * 0.06)
  const w = width - pad * 2
  const h = height - pad * 2
  ctx.save()
  ctx.fillStyle = '#1e293b'
  ctx.fillRect(pad, pad, w, h)
  const cardW = w * 0.46
  const cardH = h * 0.54
  const colors = ['#64748b', '#93c5fd', '#fcd34d']
  // 从右下往左上错开叠三张，最上面那张最亮 —— 读出来就是「后面还有，正在往前推」
  for (let i = 2; i >= 0; i -= 1) {
    const x = pad + w * 0.1 + (w * 0.16 * i)
    const y = pad + h * 0.14 + (h * 0.12 * i)
    ctx.globalAlpha = i === 0 ? 1 : 0.55 - i * 0.12
    ctx.fillStyle = colors[i]
    ctx.fillRect(x, y, cardW, cardH)
  }
  ctx.globalAlpha = 1
  // 入场方向箭头
  ctx.strokeStyle = '#f8fafc'
  ctx.lineWidth = Math.max(1, height * 0.035)
  ctx.lineCap = 'round'
  const ax = pad + w * 0.74
  const ay = pad + h * 0.78
  const alen = w * 0.14
  ctx.beginPath()
  ctx.moveTo(ax - alen, ay)
  ctx.lineTo(ax, ay)
  ctx.moveTo(ax - alen * 0.42, ay - alen * 0.34)
  ctx.lineTo(ax, ay)
  ctx.lineTo(ax - alen * 0.42, ay + alen * 0.34)
  ctx.stroke()
  ctx.restore()
}

export function paintSplitThumb(ctx: CanvasRenderingContext2D, id: string, width: number, height: number): boolean {
  if (!isSplitEffect(id)) return false
  ctx.fillStyle = '#15171c'
  ctx.fillRect(0, 0, width, height)
  // 削法跟 paintSplitLayout 一致。以前这里把 auto 削成 'magazine'，
  // 于是缩略图画的是三宫杂志排版，实际渲染走 autoLayout 出来是斜条，两个样子。
  const layout = id === 'fx-split-auto' ? 'auto' : id.replace('fx-split-', '')
  if (layout === 'diag-mask') {
    const pad = Math.max(2, width * 0.03)
    const w = width - pad * 2
    const h = height - pad * 2
    const colors = ['#38bdf8', '#f59e0b', '#a78bfa', '#34d399']
    const tris: Array<Array<[number, number]>> = [
      [[pad, pad], [pad + w, pad], [pad + w, pad + h]],
      [[pad, pad], [pad + w, pad], [pad, pad + h]],
      [[pad, pad], [pad, pad + h], [pad + w, pad + h]],
      [[pad + w, pad], [pad + w, pad + h], [pad, pad + h]]
    ]
    tris.forEach((tri, i) => {
      ctx.beginPath()
      ctx.moveTo(tri[0][0], tri[0][1])
      ctx.lineTo(tri[1][0], tri[1][1])
      ctx.lineTo(tri[2][0], tri[2][1])
      ctx.closePath()
      ctx.globalAlpha = 0.55
      ctx.fillStyle = colors[i % colors.length]
      ctx.fill()
    })
    ctx.globalAlpha = 1
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = Math.max(1, width * 0.03)
    ctx.beginPath()
    ctx.moveTo(pad, pad)
    ctx.lineTo(pad + w, pad + h)
    ctx.moveTo(pad + w, pad)
    ctx.lineTo(pad, pad + h)
    ctx.stroke()
    return true
  }
  /**
   * 自带渲染器的那 12 个 layout 不能走 `splitCells` —— 它们在里面没有分支，
   * 数出来是全局兜底的 `grid(2,1)`，也就是**左右二分**。
   * 其中几个（cursor-click / slide-cards / page-flip）后面有自己的缩略图，会整块盖掉，
   * 白画一遍而已；剩下的就只剩那两个色块，看起来像「这个效果就是个二分」。
   * 给它们画一张通用的多轨示意，比画错的二分诚实。
   */
  if (layout === 'conveyor' || layout === 'matrix-zoom') {
    const defs: SplitPaintSource[] = THUMB_COLORS.slice(0, 4).map((col, i) => {
      const cv = document.createElement('canvas')
      cv.width = 320
      cv.height = 180
      const c2 = cv.getContext('2d') as CanvasRenderingContext2D
      const g = c2.createLinearGradient(0, 0, 320, 180)
      g.addColorStop(0, col)
      g.addColorStop(1, 'rgba(10,12,18,0.75)')
      c2.fillStyle = g
      c2.fillRect(0, 0, 320, 180)
      c2.fillStyle = 'rgba(255,255,255,0.2)'
      for (let y = 0; y < 180; y += 24) for (let x = (y / 24) % 2 ? 12 : 0; x < 320; x += 24) c2.fillRect(x, y, 10, 10)
      c2.fillStyle = '#fff'
      c2.font = '900 80px sans-serif'
      c2.textAlign = 'center'
      c2.textBaseline = 'middle'
      c2.fillText(String(i + 1), 160, 92)
      return {
        opacity: 1,
        srcW: 320,
        srcH: 180,
        lane: i + 1,
        paint: (d, box) => d.drawImage(cv, box.x, box.y, box.w, box.h)
      }
    })
    if (layout === 'conveyor') paintConveyor(ctx, width, height, defs, { speed: 0.22, cardW: 0.38, cardH: 0.54 }, 1.2)
    else paintMatrixZoom(ctx, width, height, defs, { cols: 3, rows: 3, gap: 0.02 }, 99)
    return true
  }
  if (OWN_RENDERER_LAYOUTS.has(layout)) {
    paintMultiTrackThumb(ctx, width, height)
    // 不 return：下面那几个有专属缩略图的分支仍然要跑，它们会把这张示意图盖掉
  }
  const cells = OWN_RENDERER_LAYOUTS.has(layout)
    ? []
    : splitCells(layout, splitSourceCount(id), width, height, Math.max(2, width * 0.03), undefined, 0, { ...thumbExtras(layout), thumb: true })
  const customSpec = customSplitLayout(layout)
  if (customSpec?.paintUnderlay) {
    ctx.save()
    customSpec.paintUnderlay(ctx, width, height, 1, 99, 100, { thumb: true })
    ctx.restore()
  }
  cells.forEach((cell, index) => {
    ctx.save()
    const cx = cell.x + cell.w / 2
    const cy = cell.y + cell.h / 2
    ctx.translate(cx, cy)
    ctx.rotate(((cell.rotate ?? 0) * Math.PI) / 180)
    ctx.translate(-cx, -cy)
    clipCell(ctx, cell, 0.12)
    const thumbFill = cell.role === 'face' ? '#f2c4a0' : THUMB_COLORS[index % THUMB_COLORS.length]
    ctx.fillStyle = thumbFill
    const thumbMask = cell.mask
    if (thumbMask) {
      paintWithFade(
        ctx,
        cell,
        (layer) => {
          layer.fillStyle = thumbFill
          layer.fillRect(cell.x, cell.y, cell.w, cell.h)
        },
        (layer) => thumbMask(layer, width, height, { thumb: true }, 99)
      )
    } else ctx.fillRect(cell.x, cell.y, cell.w, cell.h)
    ctx.restore()
    if (cell.role === 'face') paintFaceRing(ctx, cell)
  })
  if (customSpec?.paintOverlay) {
    ctx.save()
    customSpec.paintOverlay(ctx, width, height, 1, 99, 100, { thumb: true })
    ctx.restore()
  }
  if (layout === 'cursor-click') {
    const pad2 = Math.max(2, width * 0.05)
    ctx.fillStyle = '#1e293b'
    ctx.fillRect(pad2, pad2, width - pad2 * 2, height - pad2 * 2)
    const gw = (width - pad2 * 2) / 2
    const gh = (height - pad2 * 2) / 2.6
    ctx.fillStyle = '#475569'
    ctx.fillRect(pad2, pad2, gw * 0.94, gh * 0.9)
    ctx.fillRect(pad2 + gw, pad2, gw * 0.94, gh * 0.9)
    ctx.fillRect(pad2, pad2 + gh, gw * 0.94, gh * 0.9)
    ctx.fillStyle = '#93c5fd'
    ctx.fillRect(width * 0.22, height * 0.42, width * 0.56, height * 0.5)
    ctx.strokeStyle = '#f8fafc'
    ctx.lineWidth = Math.max(1, height * 0.02)
    ctx.strokeRect(width * 0.22, height * 0.42, width * 0.56, height * 0.5)
    // 光标
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.moveTo(width * 0.66, height * 0.5)
    ctx.lineTo(width * 0.66, height * 0.72)
    ctx.lineTo(width * 0.71, height * 0.66)
    ctx.lineTo(width * 0.75, height * 0.76)
    ctx.lineTo(width * 0.79, height * 0.73)
    ctx.lineTo(width * 0.74, height * 0.63)
    ctx.lineTo(width * 0.8, height * 0.62)
    ctx.closePath()
    ctx.fill()
    return true
  }
  if (layout === 'slide-cards') {
    const pad = Math.max(2, width * 0.06)
    const w = width - pad * 2
    const h = height - pad * 2
    ctx.fillStyle = '#1e293b'
    ctx.fillRect(pad, pad, w, h)
    const colors = ['#93c5fd', '#fca5a5', '#86efac', '#fcd34d']
    const cards = [
      { x: pad + w * 0.02, y: pad + h * 0.06, w: w * 0.44, h: h * 0.46 },
      { x: pad + w * 0.52, y: pad + h * 0.22, w: w * 0.4, h: h * 0.4 },
      { x: pad + w * 0.1, y: pad + h * 0.56, w: w * 0.38, h: h * 0.34 },
      { x: pad + w * 0.56, y: pad + h * 0.66, w: w * 0.36, h: h * 0.28 }
    ]
    cards.forEach((card, index) => {
      ctx.fillStyle = colors[index % colors.length] ?? '#93c5fd'
      ctx.fillRect(card.x, card.y, card.w, card.h)
      ctx.fillStyle = 'rgba(255,255,255,0.75)'
      ctx.fillRect(card.x, card.y + card.h + Math.max(1, h * 0.02), card.w * 0.7, Math.max(1, h * 0.03))
    })
    return true
  }
  if (layout === 'page-flip') {
    const pad = Math.max(2, width * 0.08)
    const w = width - pad * 2
    const h = height - pad * 2
    ctx.fillStyle = '#1e293b'
    ctx.fillRect(pad, pad, w, h)
    const pageH = h * 0.58
    ctx.fillStyle = '#93c5fd'
    ctx.fillRect(pad, pad, w, pageH)
    // 折痕下面的背面镜像
    ctx.save()
    ctx.globalAlpha = 0.4
    ctx.fillStyle = '#60a5fa'
    ctx.translate(0, (pad + pageH) * 2)
    ctx.scale(1, -1)
    ctx.fillRect(pad, pad, w, pageH * 0.5)
    ctx.restore()
    ctx.globalAlpha = 1
    ctx.strokeStyle = '#f8fafc'
    ctx.lineWidth = Math.max(1, height * 0.03)
    ctx.beginPath()
    ctx.moveTo(pad, pad + pageH)
    ctx.lineTo(pad + w, pad + pageH)
    ctx.stroke()
    const arrow = Math.max(3, height * 0.1)
    ctx.fillStyle = '#f8fafc'
    ctx.beginPath()
    ctx.moveTo(width / 2, pad + h - 1)
    ctx.lineTo(width / 2 - arrow * 0.6, pad + h - arrow * 1.4)
    ctx.lineTo(width / 2 + arrow * 0.6, pad + h - arrow * 1.4)
    ctx.closePath()
    ctx.fill()
    return true
  }
  if (id === 'fx-split-auto') {
    ctx.fillStyle = '#e2e8f0'
    ctx.font = `600 ${Math.max(10, Math.round(height * 0.2))}px sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('N', width / 2, height / 2)
  }
  return true
}
