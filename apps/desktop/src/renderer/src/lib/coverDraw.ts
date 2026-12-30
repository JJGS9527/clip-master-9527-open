import {
  drawMotionAsset,
  drawStickerAsset,
  fontString,
  fontsReady,
  motionAssetById,
  motionControls,
  previewLog,
  stickerAssetById,
  stickerControls
} from '@kb/preview-engine'
import type { MotionValues } from '@kb/preview-engine'
import { encodeCanvas } from './compositeFrame'

/**
 * 封面的数据模型与绘制。
 *
 * ## 图层
 *
 * 封面 = 底色 / 底图 + 一叠图层（下 → 上）。图层六种：
 * - `sticker` / `motion`：贴纸动画、动效花字，参数与时间线里的完全同构。它们本身是会动的：
 *   画布上按 {@link COVER_LOOP_SEC} 循环播放、导出 GIF 动图时也这样动；导出 PNG / JPG
 *   取每层自己的「静帧时刻」（`freeze`，默认动画中点）；
 * - `image`：图片（合成帧、片段帧、导入的图、AI 出的图），多张叠加就是多个 image 图层；
 * - `text`：文字（描边、投影、底板、渐变）；
 * - `shape`：矩形 / 椭圆 / 直线 / 箭头；
 * - `brush`：画笔笔迹。
 *
 * 每层都有 名称 / 显示 / 锁定 / 不透明度 / 混合模式。
 *
 * ## 单位
 *
 * - 位置 `x` `y`：图层**中心**，画布比例 0..1（左上 0,0）；
 * - 尺寸 `w` `h`：分别相对画布宽、高；
 * - 长度类（字号、描边、圆角、笔宽、投影）：**以短边 1080 为基准的像素**，
 *   画的时候乘 `短边 / 1080` —— 换比例、换导出尺寸，相对粗细都不变。
 *
 * 贴纸 / 动效沿用它们自己的参数（x/y 是相对画面中心的偏移，scale/rotate 在 params 里），
 * 老的封面预设因此原样可读。
 */

/** 长度类数值的基准短边 */
export const COVER_REF = 1080

export type CoverBlend =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'soft-light'
  | 'hard-light'
  | 'difference'
  | 'color-dodge'
  | 'color-burn'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity'

export const COVER_BLENDS: Array<{ id: CoverBlend; label: string }> = [
  { id: 'normal', label: '正常' },
  { id: 'multiply', label: '正片叠底' },
  { id: 'screen', label: '滤色' },
  { id: 'overlay', label: '叠加' },
  { id: 'soft-light', label: '柔光' },
  { id: 'hard-light', label: '强光' },
  { id: 'darken', label: '变暗' },
  { id: 'lighten', label: '变亮' },
  { id: 'difference', label: '差值' },
  { id: 'color-dodge', label: '颜色减淡' },
  { id: 'color-burn', label: '颜色加深' },
  // 下面四个按「这一层的颜色属性 + 下面画面的其余属性」合成：灰色块 + 饱和度 = 把下面的照片变黑白，彩色块 + 颜色 = 单色调
  { id: 'hue', label: '色相' },
  { id: 'saturation', label: '饱和度' },
  { id: 'color', label: '颜色' },
  { id: 'luminosity', label: '明度' }
]

type CoverLayerBase = {
  key: string
  /** 图层面板里显示的名字 */
  name?: string
  /** 默认 true */
  visible?: boolean
  /** 锁定后画布上点不中、拖不动（图层面板里仍可选中改属性）。默认 false */
  locked?: boolean
  /** 0..1，默认 1 */
  opacity?: number
  /** 默认 normal */
  blend?: CoverBlend
}

/**
 * 贴纸 / 动效花字（与时间线贴纸同构）。
 *
 * 拆成两个成员而不是 `kind: 'sticker' | 'motion'`：TS 对「一个成员的判别字段本身是联合」
 * 收窄不了 `kind === 'sticker' || kind === 'motion'` 的反面分支。
 */
type CoverAssetBase = CoverLayerBase & {
  id: string
  params: MotionValues
  /**
   * 静帧时刻：导出 PNG / JPG（以及画布「定格」时）取动画的哪一刻，0..1，默认 0.5。
   * 贴纸动画、动效本身会动，封面图片只能挑一刻；GIF 动图按循环播放，不看这个值。
   */
  freeze?: number
}
export type CoverStickerLayer = CoverAssetBase & { kind: 'sticker' }
export type CoverMotionLayer = CoverAssetBase & { kind: 'motion' }
export type CoverAssetLayer = CoverStickerLayer | CoverMotionLayer

export type CoverImageLayer = CoverLayerBase & {
  kind: 'image'
  /** 文件路径或 data: URL */
  src: string
  x: number
  y: number
  w: number
  h: number
  rotate?: number
  /** cover 铺满裁切（默认）/ contain 完整显示 / stretch 拉伸 */
  fit?: 'cover' | 'contain' | 'stretch'
  /**
   * 「铺满裁切」时的取景：focusX / focusY = 框中心对准图片上的哪一点（0..1，默认 0.5 居中），
   * zoom = 在铺满的基础上再放大几倍（1..4，默认 1）。换图时框不动，靠它们把人脸摆进框里。
   */
  focusX?: number
  focusY?: number
  zoom?: number
  radius?: number
  stroke?: string
  strokeWidth?: number
  /** 投影模糊半径，0 = 无 */
  shadow?: number
  flipX?: boolean
  /** 模板里的装饰图（纹理、插画）：不算「换图格」，模板填空里不列出来 */
  deco?: boolean
  /**
   * 贴纸白边：沿着图里不透明的轮廓往外包一圈（抠好的透明人像 / 物件 = 剪下来的贴纸；
   * 不透明的照片 = 一圈圆角相纸边）。edge = 颜色，edgeWidth = 宽（短边 1080 基准像素）
   */
  edge?: string
  edgeWidth?: number
}

/**
 * 投影 / 发光（文字、形状共用）：shadow = 模糊半径；偏移不写时只往下偏一点（文字 shadow × 0.3、形状 × 0.25），
 * 写 shadowY = 0 就是四周均匀的发光；shadowX / shadowY 给大、模糊给 0 = 硬投影（立体字的厚度）
 */
type CoverShadowFields = {
  shadow?: number
  shadowColor?: string
  shadowX?: number
  shadowY?: number
}

export type CoverTextLayer = CoverLayerBase & {
  kind: 'text'
  text: string
  x: number
  y: number
  /** 字号 */
  size: number
  color: string
  /** 渐变字：color → color2（上 → 下） */
  color2?: string
  /** 字体档位 key（sans / serif / round / kai / mono） */
  font?: string
  weight?: number
  italic?: boolean
  align?: 'left' | 'center' | 'right'
  /**
   * 文字框钉在哪一边。不写 = x 是文字框的中心（改字时两边一起伸缩）；
   * left = x 是文字框的左边（改字时往右长），right = x 是右边（往左长）。左对齐 / 右对齐的标题用它
   */
  pin?: 'left' | 'right'
  stroke?: string
  strokeWidth?: number
  /** 外描边：描边外面再包一圈（白字 + 黑边 + 白边这种贴纸字） */
  stroke2?: string
  strokeWidth2?: number
  /** 文字底板颜色，空 = 无底板（只要描边的空心底板写 transparent） */
  bg?: string
  bgPad?: number
  bgRadius?: number
  /** 底板形状：圆角矩形（默认）/ 笔刷（两头毛边，bgSeed 换一种毛边）/ 六边形（两头尖） */
  bgShape?: 'rect' | 'brush' | 'hex'
  bgSeed?: number
  /** 底板水平斜切（度）：平行四边形，正 = 上边往右错 */
  bgSkew?: number
  bgStroke?: string
  bgStrokeWidth?: number
  rotate?: number
  lineHeight?: number
  letterSpacing?: number
  /**
   * 弧形字：最宽那一行沿圆弧排开占的圆心角（度，-180..180）。正 = 拱起来（彩虹），负 = 往下弯（笑脸）。
   * 弯的时候一律居中排、不画底板
   */
  arc?: number
} & CoverShadowFields

export type CoverShapeLayer = CoverLayerBase & {
  kind: 'shape'
  /** path = 预设图形（图标、笔刷、花纹）：路径在 path 里，不能在画布上画出来 */
  shape: 'rect' | 'ellipse' | 'line' | 'arrow' | 'path'
  x: number
  y: number
  w: number
  h: number
  rotate?: number
  fill?: string
  /** 渐变：fill → fill2 */
  fill2?: string
  /** 渐变方向（度）：0 = 从上到下，90 = 从左到右，-90 = 从右到左 */
  gradAngle?: number
  /** 径向渐变：中心 fill → 四角 fill2（gradAngle 不起作用） */
  gradRadial?: boolean
  stroke?: string
  strokeWidth?: number
  radius?: number
  /** shape = path：SVG 路径数据（d 属性），坐标在 vb 视框里，画的时候拉伸到 w × h 的框 */
  path?: string
  /** 视框宽高，默认 [100, 100] */
  vb?: [number, number]
  /** 路径的填充规则：evenodd = 套在里面的圈挖空（镂空图标） */
  rule?: 'nonzero' | 'evenodd'
} & CoverShadowFields

export type CoverBrushLayer = CoverLayerBase & {
  kind: 'brush'
  /** 画布比例坐标 */
  points: Array<[number, number]>
  color: string
  width: number
}

/** 封面里的一个图层 */
export type CoverSpecLayer = CoverAssetLayer | CoverImageLayer | CoverTextLayer | CoverShapeLayer | CoverBrushLayer
export type CoverLayerKind = CoverSpecLayer['kind']

/**
 * 封面是从哪个模板来的：套用内置封面预设（preset）/ 自己存的封面模板（template）时记下。
 * AI 做封面时按它「填空」（换图格换成视频画面、抠图格抠图、文字格改写），不另起炉灶换版式。
 */
export type CoverOrigin = {
  kind: 'preset' | 'template'
  /** 内置预设的 id（cv-…）/ 封面模板的 id */
  id: string
  name: string
  /** 内置预设的风格（卡片第二行） */
  style?: string
  /** 套用时选的比例（内置预设） */
  ratio?: string
}

/** 一份封面"配方"：画布比例 + 底色 / 底图 + 图层。预设、当前编辑、AI 工具共用这个结构。 */
export type CoverSpec = {
  /** 从哪个模板套来的（没有 = 自己从零排的 / 老配方）。整份换成别的、清空画布时去掉 */
  origin?: CoverOrigin
  aspect: string
  bgColor: string
  /** 底图：文件路径或 data URL（全分辨率） */
  bgSrc?: string
  /** 底图的缩小版 data URL。老预设只有这个；新预设额外存一份，缓存被清掉时还能画出来 */
  bgDataUrl?: string
  /** 底图铺法，默认 cover */
  bgFit?: 'cover' | 'contain'
  layers: CoverSpecLayer[]
  /**
   * 排版提示词（封面窗口图层区的「提示词」页）：纯文本，不参与绘制。
   * 随工程 / 模板保存；导出封面时在图片旁边另写一份同名 .txt
   */
  prompt?: string
  /**
   * 封面的比例版本（只在工程存档里有：AI 自动封面按设置里勾的比例各做一张，见 lib/coverAuto.ts）。
   * 键是 9:16 / 3:4 / 4:3 / 16:9，值是那个比例下的整张封面（里面不再嵌套版本）。
   * coverStore.spec() 不带它（存模板、套用、渲染都只要当前这一张），存盘时 projectFile 另外挂上。
   */
  variants?: Partial<Record<'9:16' | '3:4' | '4:3' | '16:9', CoverSpec>>
}

export const COVER_KIND_LABEL: Record<CoverLayerKind, string> = {
  sticker: '贴纸',
  motion: '动效',
  image: '图片',
  text: '文字',
  shape: '形状',
  brush: '画笔'
}

export const COVER_SHAPE_LABEL: Record<CoverShapeLayer['shape'], string> = {
  rect: '矩形',
  ellipse: '椭圆',
  line: '直线',
  arrow: '箭头',
  path: '图形'
}

// ---------------------------------------------------------------------------
// 图片缓存
// ---------------------------------------------------------------------------

type ImageEntry = { image: HTMLImageElement; state: 'loading' | 'ready' | 'failed'; used: number }

const IMAGE_CACHE_MAX = 48
const imageCache = new Map<string, ImageEntry>()
const imageListeners = new Set<() => void>()
let useTick = 0

function srcUrl(src: string): string {
  if (/^(data|blob|https?):/i.test(src)) return src
  return window.desktop.toMediaUrl(src)
}

function evictImages(): void {
  if (imageCache.size <= IMAGE_CACHE_MAX) return
  const oldest = [...imageCache.entries()].sort((a, b) => a[1].used - b[1].used)
  for (const [key] of oldest.slice(0, imageCache.size - IMAGE_CACHE_MAX)) imageCache.delete(key)
}

/**
 * 取一张图（没加载过就开始加载）。加载完成会通知 `subscribeCoverImages` 的订阅者重画 ——
 * 以前底图还没解码完就画了那一帧就一直是纯色，要等用户下一次操作才补上。
 */
function coverImageEntry(src: string): ImageEntry {
  useTick += 1
  const hit = imageCache.get(src)
  if (hit) {
    hit.used = useTick
    return hit
  }
  const image = new Image()
  const entry: ImageEntry = { image, state: 'loading', used: useTick }
  const crossSite = !/^(data|blob):/i.test(src)
  let retried = false
  image.onload = () => {
    entry.state = 'ready'
    for (const listener of imageListeners) listener()
  }
  image.onerror = () => {
    // 个别环境下自定义协议 + CORS 加载失败：退回普通加载，至少画得出来（导出时会因为画布被污染而报错）
    if (crossSite && !retried) {
      retried = true
      image.removeAttribute('crossorigin')
      image.src = srcUrl(src)
      return
    }
    entry.state = 'failed'
    previewLog.warnOnce(`cover-img:${src.slice(0, 120)}`, 'ui:cover', '封面图片加载失败（文件可能已移动或被清理）', {
      src: src.startsWith('data:') ? `${src.slice(0, 32)}…` : src
    })
    for (const listener of imageListeners) listener()
  }
  /**
   * kb-media 对页面是跨源的。不带 crossOrigin 加载的图会污染画布：
   * 导出 PNG、render_cover、吸管取色的读回全都会抛 SecurityError。
   */
  if (crossSite) image.crossOrigin = 'anonymous'
  image.src = srcUrl(src)
  imageCache.set(src, entry)
  evictImages()
  return entry
}

/** 就绪的图；还在加载 / 失败返回 null */
export function coverImage(src: string | undefined): HTMLImageElement | null {
  if (!src) return null
  const entry = coverImageEntry(src)
  return entry.state === 'ready' && entry.image.naturalWidth > 0 ? entry.image : null
}

/** 兼容老调用：底图缓存 */
export function coverBgImage(url: string | undefined): HTMLImageElement | null {
  return coverImage(url)
}

/** 有图加载完成（或失败）时回调，返回取消订阅函数。画布、预设缩略图靠它补画。 */
export function subscribeCoverImages(listener: () => void): () => void {
  imageListeners.add(listener)
  return () => {
    imageListeners.delete(listener)
  }
}

/** 这份封面用到的所有图片源 */
export function coverSpecImageSources(spec: CoverSpec): string[] {
  const out: string[] = []
  if (spec.bgSrc) out.push(spec.bgSrc)
  if (spec.bgDataUrl) out.push(spec.bgDataUrl)
  for (const layer of spec.layers) if (layer.kind === 'image' && layer.src) out.push(layer.src)
  return [...new Set(out)]
}

/** 等这些图都加载完（或失败 / 超时）。导出、AI 渲染前用，保证一帧定终身时图都在。 */
export function whenCoverImagesReady(sources: string[], timeoutMs = 15_000): Promise<void> {
  const pending = sources.map((src) => coverImageEntry(src)).filter((entry) => entry.state === 'loading')
  if (!pending.length) return Promise.resolve()
  return new Promise((resolve) => {
    const timer = window.setTimeout(done, timeoutMs)
    function check(): void {
      if (pending.every((entry) => entry.state !== 'loading')) done()
    }
    function done(): void {
      window.clearTimeout(timer)
      imageListeners.delete(check)
      resolve()
    }
    imageListeners.add(check)
    check()
  })
}

// ---------------------------------------------------------------------------
// 几何：每层在画布上的包围框（像素，带旋转）
// ---------------------------------------------------------------------------

export type CoverBox = { cx: number; cy: number; hw: number; hh: number; rot: number }

function num(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

// ---------------------------------------------------------------------------
// 动画：贴纸 / 动效在封面上怎么动、静帧取哪一刻
// ---------------------------------------------------------------------------

/** 封面动画一个循环多少秒（画布预览与 GIF 动图共用同一个节奏，所见即所得） */
export const COVER_LOOP_SEC = 3.2
/**
 * 一个循环里播动画的哪一段：跳过入场、出场，只播中段。
 * 和贴纸面板悬停预览是同一个取法 —— 进度 0 附近贴纸还没出场，1 附近已经退场，放进封面就是一片空。
 */
const LOOP_FROM = 0.2
const LOOP_SPAN = 0.6
/** 默认静帧时刻：动画中点（入场已完成、还没出场），也是老版本封面一直取的那一刻 */
export const COVER_FREEZE_DEFAULT = 0.5

/** 这一层的静帧时刻（0..1） */
export function coverFreezeOf(layer: CoverAssetLayer): number {
  return Math.max(0, Math.min(1, num(layer.freeze, COVER_FREEZE_DEFAULT)))
}

/** 动画图层在某一时刻（秒）的进度；time 不给 = 静帧（导出 PNG / JPG、画布定格） */
export function coverLayerProgress(layer: CoverAssetLayer, time?: number): number {
  if (time === undefined || !Number.isFinite(time)) return coverFreezeOf(layer)
  const cycle = (((time / COVER_LOOP_SEC) % 1) + 1) % 1
  return LOOP_FROM + cycle * LOOP_SPAN
}

/** 封面里有没有会动的图层（贴纸动画 / 动效）：决定画布要不要播、导出时能不能选 GIF 动图 */
export function coverHasAnimation(spec: Pick<CoverSpec, 'layers'>): boolean {
  return spec.layers.some(
    (layer) => (layer.kind === 'sticker' || layer.kind === 'motion') && layer.visible !== false && num(layer.opacity, 1) > 0
  )
}

let scratch: CanvasRenderingContext2D | null = null
function measureCtx(): CanvasRenderingContext2D | null {
  if (!scratch) scratch = document.createElement('canvas').getContext('2d')
  return scratch
}

function setLetterSpacing(ctx: CanvasRenderingContext2D, px: number): void {
  // letterSpacing 是较新的画布属性，老版本类型库里没有
  const target = ctx as CanvasRenderingContext2D & { letterSpacing?: string }
  if ('letterSpacing' in target) target.letterSpacing = `${px}px`
}

type TextMetricsBox = { lines: string[]; fontPx: number; lineH: number; maxW: number; widths: number[]; pad: number }

function measureText(layer: CoverTextLayer, W: number, H: number, ctx: CanvasRenderingContext2D): TextMetricsBox {
  const k = Math.min(W, H) / COVER_REF
  const fontPx = Math.max(4, num(layer.size, 96) * k)
  ctx.font = fontString({ family: layer.font ?? 'sans', size: fontPx, weight: num(layer.weight, 800), italic: layer.italic })
  setLetterSpacing(ctx, num(layer.letterSpacing, 0) * k)
  const lines = (layer.text || ' ').split('\n')
  const widths = lines.map((line) => ctx.measureText(line || ' ').width)
  const maxW = Math.max(1, ...widths)
  const lineH = fontPx * num(layer.lineHeight, 1.2)
  const outline = num(layer.strokeWidth, 0) + (layer.stroke2 ? num(layer.strokeWidth2, 0) : 0)
  const pad = layer.bg ? num(layer.bgPad, 24) * k : Math.max(outline * k, fontPx * 0.08)
  return { lines, fontPx, lineH, maxW, widths, pad }
}

/** 底板两头比文字框多出去的宽（斜切的错位 / 六边形的尖 / 笔刷的毛边），像素 */
function plateExtra(layer: CoverTextLayer, hh: number): number {
  if (!layer.bg) return 0
  if (layer.bgShape === 'hex') return hh * 0.6
  if (layer.bgShape === 'brush') return hh * 0.35
  const skew = Math.max(-60, Math.min(60, num(layer.bgSkew, 0)))
  return skew ? Math.abs(Math.tan((skew * Math.PI) / 180) * hh) : 0
}

type TextGeom = { m: TextMetricsBox; cx: number; cy: number; hw: number; hh: number; ex: number }

/** 弧形字的圆心角（度）；太小当直排 */
function textArc(layer: CoverTextLayer): number {
  const arc = Math.max(-180, Math.min(180, num(layer.arc, 0)))
  return Math.abs(arc) < 0.5 ? 0 : arc
}

/**
 * 文字图层的几何：框中心（pin 钉住左 / 右边时由 x 换算）、文字框半宽高、底板两头多出去的宽。
 * 绘制、选中框、点选都从这里取，三者永远对得上。
 */
function textGeom(layer: CoverTextLayer, W: number, H: number, ctx: CanvasRenderingContext2D): TextGeom {
  const m = measureText(layer, W, H, ctx)
  const hw = m.maxW / 2 + m.pad
  let hh = (m.lines.length * m.lineH) / 2 + m.pad
  const arc = textArc(layer)
  if (arc) {
    // 弯起来以后两头比中间低（或高）一截：框上下各放出这么多，选中框框得住
    const span = (Math.abs(arc) * Math.PI) / 180
    hh += (m.maxW / span) * (1 - Math.cos(span / 2))
  }
  const ex = arc ? 0 : plateExtra(layer, hh)
  const shift = layer.pin === 'left' ? hw + ex : layer.pin === 'right' ? -(hw + ex) : 0
  return { m, cx: layer.x * W + shift, cy: layer.y * H, hw, hh, ex }
}

// ---------------------------------------------------------------------------
// 贴纸 / 动效：谁负责 x / y / scale / rotate
// ---------------------------------------------------------------------------

type TransformKey = 'x' | 'scale' | 'rotate'

/**
 * 这个贴纸 / 动效自己会不会处理某个变换参数。
 *
 * 画法是黑盒，各家不一样：内置贴纸自己认 x/y/scale/rotate；动效的外层会平移缩放但**不旋转**；
 * 动效文档做的自定义贴纸一个都不认（文档自己的图层管位置）；花字自己认全部四个。
 * 封面上的拖动、缩放、旋转手柄改的都是这四个参数 —— 画法不认的那几个要在外面补一层变换，
 * 否则手柄只转了选中框，画面纹丝不动。
 */
function assetOwns(layer: CoverAssetLayer, key: TransformKey): boolean {
  if (layer.kind === 'motion') {
    const def = motionAssetById(layer.id)
    if (key !== 'rotate') return true
    return Boolean(def && motionControls(def).some((spec) => spec.key === 'rotate'))
  }
  const def = stickerAssetById(layer.id)
  // 内置（没有自定义 draw）的贴纸四个都自己处理
  if (!def || !def.draw) return true
  return stickerControls(def).some((spec) => spec.key === key)
}

const absPosCache = new Map<string, boolean>()

/**
 * 这张贴纸的 x / y 参数是不是「画面上的绝对位置」（0..1，0.5 = 正中）：贴纸包（pk-*）是这么定义的。
 * 封面里贴纸 / 动效一律存「相对画面中心的偏移」（0 = 正中；拖动、缩放、AI 摆放、拖进画布都按偏移写），
 * 这类贴纸画的时候要换算回绝对位置，不然全挤在左上角。
 */
function stickerAbsPos(id: string): boolean {
  const hit = absPosCache.get(id)
  if (hit !== undefined) return hit
  const def = stickerAssetById(id)
  if (!def) return false
  const spec = stickerControls(def).find((item) => item.key === 'x')
  const abs = Boolean(spec && spec.type === 'range' && (spec.min ?? -1) >= 0 && (spec.max ?? 0) <= 1)
  absPosCache.set(id, abs)
  return abs
}

/** 交给贴纸画法的参数：绝对位置的贴纸把偏移换成 0..1 的位置 */
function stickerDrawParams(id: string, params: MotionValues): MotionValues {
  if (!stickerAbsPos(id)) return params
  return { ...params, x: 0.5 + num(params.x, 0), y: 0.5 + num(params.y, 0) }
}

/** 画贴纸 / 动效前补上它自己不处理的那部分变换（围绕它的锚点：画面中心 + 偏移） */
function applyAssetTransform(ctx: CanvasRenderingContext2D, layer: CoverAssetLayer, W: number, H: number): void {
  const moveOwn = assetOwns(layer, 'x')
  const scaleOwn = assetOwns(layer, 'scale')
  const rotateOwn = assetOwns(layer, 'rotate')
  if (moveOwn && scaleOwn && rotateOwn) return
  const ax = W / 2 + num(layer.params.x, 0) * W
  const ay = H / 2 + num(layer.params.y, 0) * H
  // 自己会平移的，外层就绕它的锚点转；不会平移的，外层把画面中心搬到锚点上
  ctx.translate(ax, ay)
  if (!rotateOwn) ctx.rotate((num(layer.params.rotate, 0) * Math.PI) / 180)
  if (!scaleOwn) {
    const scale = Math.max(0.05, num(layer.params.scale, 1))
    ctx.scale(scale, scale)
  }
  if (moveOwn) ctx.translate(-ax, -ay)
  else ctx.translate(-W / 2, -H / 2)
}

/**
 * 贴纸 / 动效在「不平移、不缩放、不旋转」时实际画在哪（画布比例的中心与半宽高）。
 *
 * 画法是黑盒，只能画一遍量出来：在小画布上画、扫 alpha 找边界。按「除位置 / 大小 / 角度以外的参数」缓存，
 * 拖动时不会重复量。画出来是空的就不缓存，下次再量。
 */
type ContentBox = { cx: number; cy: number; hw: number; hh: number }
const contentBoxCache = new Map<string, ContentBox>()
let measureCanvas: HTMLCanvasElement | null = null

function assetContentBox(layer: CoverAssetLayer, W: number, H: number): ContentBox | null {
  const neutral: MotionValues = { ...layer.params, x: 0, y: 0, scale: 1, rotate: 0 }
  // 按静帧那一刻量：导出的图就是这一刻，选中框该框住它
  const progress = coverFreezeOf(layer)
  let key = ''
  try {
    key = `${layer.kind}:${layer.id}:${Math.round((W / Math.max(1, H)) * 1000)}:${progress.toFixed(3)}:${JSON.stringify(neutral)}`
  } catch {
    return null
  }
  const hit = contentBoxCache.get(key)
  if (hit) return hit
  const mw = 240
  const mh = Math.max(2, Math.round((mw * H) / Math.max(1, W)))
  if (!measureCanvas) measureCanvas = document.createElement('canvas')
  measureCanvas.width = mw
  measureCanvas.height = mh
  const ctx = measureCanvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.clearRect(0, 0, mw, mh)
  try {
    if (layer.kind === 'sticker') drawStickerAsset(ctx, layer.id, progress, mw, mh, stickerDrawParams(layer.id, neutral), 1)
    else drawMotionAsset(ctx, layer.id, progress, mw, mh, undefined, neutral, 1)
  } catch {
    return null
  }
  let data: Uint8ClampedArray
  try {
    data = ctx.getImageData(0, 0, mw, mh).data
  } catch {
    return null
  }
  let minX = mw
  let minY = mh
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < mh; y += 1) {
    for (let x = 0; x < mw; x += 1) {
      if ((data[(y * mw + x) * 4 + 3] ?? 0) > 12) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  if (maxX < 0) return null
  const box: ContentBox = {
    cx: (minX + maxX + 1) / 2 / mw,
    cy: (minY + maxY + 1) / 2 / mh,
    hw: (maxX - minX + 1) / 2 / mw,
    hh: (maxY - minY + 1) / 2 / mh
  }
  if (contentBoxCache.size > 200) contentBoxCache.clear()
  contentBoxCache.set(key, box)
  return box
}

/** 图层包围框（画布像素）。贴纸 / 动效按实际画出来的范围算（量不出来时退回经验框）。 */
export function coverLayerBox(layer: CoverSpecLayer, W: number, H: number): CoverBox {
  const k = Math.min(W, H) / COVER_REF
  switch (layer.kind) {
    case 'sticker':
    case 'motion': {
      const scale = Math.max(0.05, num(layer.params.scale, 1))
      const rot = num(layer.params.rotate, 0)
      const ax = W / 2 + num(layer.params.x, 0) * W
      const ay = H / 2 + num(layer.params.y, 0) * H
      const content = assetContentBox(layer, W, H)
      if (!content) return { cx: ax, cy: ay, hw: W * 0.17 * scale, hh: H * 0.1 * scale, rot }
      // 内容相对画面中心的偏移，跟着缩放、再绕锚点旋转
      const dx = (content.cx - 0.5) * W * scale
      const dy = (content.cy - 0.5) * H * scale
      const r = (rot * Math.PI) / 180
      return {
        cx: ax + dx * Math.cos(r) - dy * Math.sin(r),
        cy: ay + dx * Math.sin(r) + dy * Math.cos(r),
        hw: Math.max(6, content.hw * W * scale),
        hh: Math.max(6, content.hh * H * scale),
        rot
      }
    }
    case 'image':
    case 'shape': {
      const thick = layer.kind === 'shape' && (layer.shape === 'line' || layer.shape === 'arrow')
      return {
        cx: layer.x * W,
        cy: layer.y * H,
        hw: Math.max(2, (layer.w * W) / 2),
        // 直线的「高」只用来点中它，至少给一截能点的厚度
        hh: thick ? Math.max(10 * k, num(layer.strokeWidth, 8) * k * 2) : Math.max(2, (layer.h * H) / 2),
        rot: num(layer.rotate, 0)
      }
    }
    case 'text': {
      const ctx = measureCtx()
      if (!ctx) return { cx: layer.x * W, cy: layer.y * H, hw: 40, hh: 20, rot: num(layer.rotate, 0) }
      const g = textGeom(layer, W, H, ctx)
      return { cx: g.cx, cy: g.cy, hw: g.hw + g.ex, hh: g.hh, rot: num(layer.rotate, 0) }
    }
    case 'brush': {
      if (!layer.points.length) return { cx: 0, cy: 0, hw: 0, hh: 0, rot: 0 }
      let minX = Infinity
      let minY = Infinity
      let maxX = -Infinity
      let maxY = -Infinity
      for (const [px, py] of layer.points) {
        minX = Math.min(minX, px * W)
        minY = Math.min(minY, py * H)
        maxX = Math.max(maxX, px * W)
        maxY = Math.max(maxY, py * H)
      }
      const half = (num(layer.width, 12) * k) / 2
      return {
        cx: (minX + maxX) / 2,
        cy: (minY + maxY) / 2,
        hw: (maxX - minX) / 2 + half,
        hh: (maxY - minY) / 2 + half,
        rot: 0
      }
    }
  }
}

/** 点（画布像素）转到图层框的局部坐标 */
function toLocal(box: CoverBox, px: number, py: number): { lx: number; ly: number } {
  const rot = (-box.rot * Math.PI) / 180
  const rx = px - box.cx
  const ry = py - box.cy
  return { lx: rx * Math.cos(rot) - ry * Math.sin(rot), ly: rx * Math.sin(rot) + ry * Math.cos(rot) }
}

export type CoverHit = { key: string; mode: 'move' | 'scale' | 'rotate' }

function handleSize(W: number): number {
  return Math.max(8, W * 0.014)
}

/**
 * 画布上点中了哪个图层、点在框上的哪个位置（移动 / 角点缩放 / 旋转手柄）。
 *
 * 选中的那层先判手柄（手柄在框外也能抓到）；其余自上而下判框内。
 * 隐藏和锁定的图层点不中 —— 锁定就是为了拖底图上的字时不把底图拖走。
 */
export function hitTestCover(
  spec: CoverSpec,
  W: number,
  H: number,
  px: number,
  py: number,
  selectedKey: string | null,
  /** 右键菜单要能点中锁定的图层（不然「解锁」永远出不来） */
  options: { includeLocked?: boolean } = {}
): CoverHit | null {
  const handle = handleSize(W)
  const selected = selectedKey ? spec.layers.find((layer) => layer.key === selectedKey) : undefined
  if (selected && selected.visible !== false && !selected.locked) {
    const box = coverLayerBox(selected, W, H)
    const { lx, ly } = toLocal(box, px, py)
    const rotatable = selected.kind !== 'brush'
    if (rotatable && Math.abs(lx) < handle * 1.6 && Math.abs(ly - (-box.hh - H * 0.05)) < handle * 1.6) {
      return { key: selected.key, mode: 'rotate' }
    }
    if (selected.kind !== 'brush' && Math.abs(Math.abs(lx) - box.hw) < handle * 1.4 && Math.abs(Math.abs(ly) - box.hh) < handle * 1.4) {
      return { key: selected.key, mode: 'scale' }
    }
  }
  for (let i = spec.layers.length - 1; i >= 0; i -= 1) {
    const layer = spec.layers[i]
    if (!layer || layer.visible === false || (layer.locked && !options.includeLocked)) continue
    const box = coverLayerBox(layer, W, H)
    const { lx, ly } = toLocal(box, px, py)
    if (Math.abs(lx) <= box.hw + handle * 0.5 && Math.abs(ly) <= box.hh + handle * 0.5) {
      if (layer.kind === 'brush' && !nearBrush(layer, W, H, px, py)) continue
      return { key: layer.key, mode: 'move' }
    }
  }
  return null
}

/** 画笔的包围框里大半是空的，要真的点在笔迹附近才算点中 */
function nearBrush(layer: CoverBrushLayer, W: number, H: number, px: number, py: number): boolean {
  const k = Math.min(W, H) / COVER_REF
  const reach = Math.max(8, (num(layer.width, 12) * k) / 2 + 6)
  const pts = layer.points
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i] as [number, number]
    const b = (pts[i + 1] ?? a) as [number, number]
    const ax = a[0] * W
    const ay = a[1] * H
    const bx = b[0] * W
    const by = b[1] * H
    const dx = bx - ax
    const dy = by - ay
    const len2 = dx * dx + dy * dy
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0
    if (Math.hypot(px - (ax + t * dx), py - (ay + t * dy)) <= reach) return true
  }
  return false
}

// ---------------------------------------------------------------------------
// 变换：移动 / 缩放 / 旋转（返回要合进图层的补丁，调用方从拖动起点的快照算，避免误差累积）
// ---------------------------------------------------------------------------

/** 平移（画布比例）。贴纸 / 动效的偏移夹在 ±0.46，和以前一致，免得拖出画面找不回来 */
export function coverMovePatch(origin: CoverSpecLayer, dx: number, dy: number): Record<string, unknown> {
  switch (origin.kind) {
    case 'sticker':
    case 'motion':
      return {
        params: {
          ...origin.params,
          x: Math.max(-0.46, Math.min(0.46, num(origin.params.x, 0) + dx)),
          y: Math.max(-0.46, Math.min(0.46, num(origin.params.y, 0) + dy))
        }
      }
    case 'brush':
      return { points: origin.points.map(([px, py]) => [px + dx, py + dy] as [number, number]) }
    default:
      return { x: origin.x + dx, y: origin.y + dy }
  }
}

/** 等比缩放 factor 倍 */
export function coverScalePatch(origin: CoverSpecLayer, factor: number): Record<string, unknown> {
  const f = Math.max(0.05, Math.min(20, factor))
  switch (origin.kind) {
    case 'sticker':
    case 'motion':
      return { params: { ...origin.params, scale: Math.max(0.2, Math.min(3, num(origin.params.scale, 1) * f)) } }
    case 'text':
      return { size: Math.max(8, Math.min(1200, origin.size * f)) }
    case 'brush': {
      const box = { x: 0, y: 0 }
      for (const [px, py] of origin.points) {
        box.x += px
        box.y += py
      }
      const cx = box.x / Math.max(1, origin.points.length)
      const cy = box.y / Math.max(1, origin.points.length)
      return { points: origin.points.map(([px, py]) => [cx + (px - cx) * f, cy + (py - cy) * f] as [number, number]) }
    }
    default:
      return { w: Math.max(0.005, origin.w * f), h: Math.max(0.005, origin.h * f) }
  }
}

/** 旋转到 deg 度（-180..180） */
export function coverRotatePatch(origin: CoverSpecLayer, deg: number): Record<string, unknown> {
  const wrapped = ((((deg + 180) % 360) + 360) % 360) - 180
  if (origin.kind === 'sticker' || origin.kind === 'motion') return { params: { ...origin.params, rotate: wrapped } }
  if (origin.kind === 'brush') return {}
  return { rotate: wrapped }
}

export function coverLayerRotation(layer: CoverSpecLayer): number {
  if (layer.kind === 'sticker' || layer.kind === 'motion') return num(layer.params.rotate, 0)
  if (layer.kind === 'brush') return 0
  return num(layer.rotate, 0)
}

// ---------------------------------------------------------------------------
// 绘制
// ---------------------------------------------------------------------------

function compositeOf(blend: CoverBlend | undefined): GlobalCompositeOperation {
  if (!blend || blend === 'normal') return 'source-over'
  return blend
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2))
  ctx.beginPath()
  if (radius <= 0) {
    ctx.rect(x, y, w, h)
    return
  }
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

/** 多边形路径（拐角按 r 倒圆，r 会收到最短边的一半以内） */
function polyPath(ctx: CanvasRenderingContext2D, pts: Array<[number, number]>, r = 0): void {
  ctx.beginPath()
  const n = pts.length
  if (n < 3) return
  let shortest = Infinity
  for (let i = 0; i < n; i += 1) {
    const [ax, ay] = pts[i] as [number, number]
    const [bx, by] = pts[(i + 1) % n] as [number, number]
    shortest = Math.min(shortest, Math.hypot(bx - ax, by - ay))
  }
  const radius = Math.max(0, Math.min(r, shortest / 2))
  if (radius <= 0) {
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.closePath()
    return
  }
  const [lx, ly] = pts[n - 1] as [number, number]
  const [fx, fy] = pts[0] as [number, number]
  ctx.moveTo((lx + fx) / 2, (ly + fy) / 2)
  for (let i = 0; i < n; i += 1) {
    const [x1, y1] = pts[i] as [number, number]
    const [x2, y2] = pts[(i + 1) % n] as [number, number]
    ctx.arcTo(x1, y1, x2, y2, radius)
  }
  ctx.closePath()
}

/**
 * 按图层的投影字段设好 ctx 的投影（k = 短边 / 1080）。没有要画的投影返回 false。
 * dropRatio：没写 shadowY 时往下偏 模糊半径 × 多少。
 */
function applyShadow(ctx: CanvasRenderingContext2D, layer: CoverShadowFields, k: number, dropRatio: number, fallback: string): boolean {
  const blur = Math.max(0, num(layer.shadow, 0)) * k
  const dx = num(layer.shadowX, 0) * k
  const dy = layer.shadowY !== undefined ? num(layer.shadowY, 0) * k : blur * dropRatio
  if (blur <= 0 && dx === 0 && dy === 0) return false
  ctx.shadowColor = layer.shadowColor || fallback
  ctx.shadowBlur = blur
  ctx.shadowOffsetX = dx
  ctx.shadowOffsetY = dy
  return true
}

function clearShadow(ctx: CanvasRenderingContext2D): void {
  ctx.shadowColor = 'transparent'
  ctx.shadowBlur = 0
  ctx.shadowOffsetX = 0
  ctx.shadowOffsetY = 0
}

/** 同一个种子出同一串 0..1 的数（笔刷毛边每次画出来要一样） */
function seeded(seed: number): () => number {
  let a = (Math.floor(Math.abs(seed) * 9973) ^ 0x9e3779b9) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * 笔刷带的轮廓（中心在原点，半宽 hw、半高 hh，像素）：一块两头参差的主体 + 两头各伸出几缕飞白。
 * 文字的笔刷底板、封面预设里的笔刷装饰共用；同一个 seed 形状不变。按 nonzero 填充（几块叠在一起不挖空）。
 */
export function brushStroke(hw: number, hh: number, seed = 1): Array<Array<[number, number]>> {
  const r = seeded(seed)
  const inset = Math.min(hw * 0.12, hh * 1.6)
  const left = -hw + inset
  const span = 2 * hw - 2 * inset
  const steps = 14
  const body: Array<[number, number]> = []
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps
    body.push([left + span * t, -hh * (0.84 + 0.12 * (r() - 0.5)) - Math.sin(t * Math.PI) * hh * 0.05])
  }
  const teeth = 5
  for (let i = 1; i < teeth; i += 1) {
    const y = -hh * 0.84 + (1.68 * hh * i) / teeth
    body.push([hw - inset * (0.05 + 0.5 * r()), y - hh * 0.09])
    body.push([hw - inset * (0.55 + 0.45 * r()), y + hh * 0.05])
  }
  for (let i = steps; i >= 0; i -= 1) {
    const t = i / steps
    body.push([left + span * t, hh * (0.84 + 0.12 * (r() - 0.5)) + Math.sin(t * Math.PI) * hh * 0.04])
  }
  for (let i = teeth - 1; i >= 1; i -= 1) {
    const y = -hh * 0.84 + (1.68 * hh * i) / teeth
    body.push([-hw + inset * (0.05 + 0.5 * r()), y + hh * 0.05])
    body.push([-hw + inset * (0.55 + 0.45 * r()), y - hh * 0.09])
  }
  const out: Array<Array<[number, number]>> = [body]
  for (const side of [-1, 1]) {
    const n = 2 + Math.floor(r() * 2)
    for (let i = 0; i < n; i += 1) {
      const y = (r() - 0.5) * hh * 1.5
      const t = hh * (0.04 + 0.07 * r())
      const from = side * (hw - inset * 2.2)
      const to = side * (hw + inset * (0.05 + 0.45 * r()))
      out.push([
        [from, y - t],
        [to, y - t * 0.25],
        [to, y + t * 0.25],
        [from, y + t]
      ])
    }
  }
  return out
}

/** 形状的填充：纯色，或者 fill → fill2 的线性 / 径向渐变（铺满 w × h 的框，框中心在原点） */
function shapeFill(ctx: CanvasRenderingContext2D, layer: CoverShapeLayer, w: number, h: number): string | CanvasGradient | null {
  if (!layer.fill) return null
  if (!layer.fill2) return layer.fill
  let gradient: CanvasGradient
  if (layer.gradRadial) {
    gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(1, Math.hypot(w, h) / 2))
  } else {
    const a = (num(layer.gradAngle, 0) * Math.PI) / 180
    const dx = Math.sin(a)
    const dy = Math.cos(a)
    const half = Math.max(1, Math.abs((w / 2) * dx) + Math.abs((h / 2) * dy))
    gradient = ctx.createLinearGradient(-dx * half, -dy * half, dx * half, dy * half)
  }
  gradient.addColorStop(0, layer.fill)
  gradient.addColorStop(1, layer.fill2)
  return gradient
}

/** 解析过的 SVG 路径（同一串路径在预览里每帧都要画，别每次重新解析） */
const pathCache = new Map<string, Path2D | null>()

function parsedPath(d: string): Path2D | null {
  const hit = pathCache.get(d)
  if (hit !== undefined) return hit
  let path: Path2D | null = null
  try {
    path = new Path2D(d)
  } catch {
    path = null
  }
  if (pathCache.size > 400) pathCache.clear()
  pathCache.set(d, path)
  return path
}

type CoverBitmap = HTMLImageElement | HTMLCanvasElement
function drawFitted(
  ctx: CanvasRenderingContext2D,
  image: CoverBitmap,
  x: number,
  y: number,
  w: number,
  h: number,
  fit: 'cover' | 'contain' | 'stretch',
  framing?: { focusX?: number; focusY?: number; zoom?: number }
): void {
  if (fit === 'stretch') {
    ctx.drawImage(image, x, y, w, h)
    return
  }
  const iw = 'naturalWidth' in image ? image.naturalWidth : image.width
  const ih = 'naturalHeight' in image ? image.naturalHeight : image.height
  if (fit === 'cover') {
    // 取景：框中心对准图片上的 (focusX, focusY)，但图片始终盖满整个框（不露底）
    const zoom = Math.max(1, Math.min(4, num(framing?.zoom, 1)))
    const scale = Math.max(w / iw, h / ih) * zoom
    const dw = iw * scale
    const dh = ih * scale
    const fx = Math.max(0, Math.min(1, num(framing?.focusX, 0.5)))
    const fy = Math.max(0, Math.min(1, num(framing?.focusY, 0.5)))
    const left = Math.min(x, Math.max(x + w - dw, x + w / 2 - fx * dw))
    const top = Math.min(y, Math.max(y + h - dh, y + h / 2 - fy * dh))
    ctx.drawImage(image, left, top, dw, dh)
    return
  }
  const scale = Math.min(w / iw, h / ih)
  const dw = iw * scale
  const dh = ih * scale
  ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
}

type EdgedSheet = { canvas: HTMLCanvasElement; pad: number }
/** 按图片对象分开缓存（同一个地址的图是同一个对象），每张图只留最近几种尺寸 / 参数 */
const edgedCache = new WeakMap<CoverBitmap, Map<string, EdgedSheet>>()

/**
 * 带「贴纸白边」的图：先把图按框裁好（圆角、取景都算上），再把它不透明的轮廓往外扩 e 像素、涂成边的颜色垫在下面。
 * 扩边 = 把轮廓沿一圈方向各挪 e（外圈 + 半径一半的内圈，细的地方也不漏缝）叠起来。
 * 结果按「图 + 参数」缓存：拖动 / 播放时不用每帧重算
 */
function edgedImage(
  image: CoverBitmap,
  layer: CoverImageLayer,
  bw: number,
  bh: number,
  radius: number,
  e: number
): EdgedSheet | null {
  const pad = Math.ceil(e) + 1
  const key = [
    bw,
    bh,
    layer.fit ?? 'cover',
    num(layer.focusX, 0.5).toFixed(3),
    num(layer.focusY, 0.5).toFixed(3),
    num(layer.zoom, 1).toFixed(3),
    radius.toFixed(1),
    layer.edge,
    e.toFixed(1)
  ].join('|')
  let perImage = edgedCache.get(image)
  if (!perImage) {
    perImage = new Map()
    edgedCache.set(image, perImage)
  }
  const hit = perImage.get(key)
  if (hit) return hit
  const art = document.createElement('canvas')
  art.width = bw
  art.height = bh
  const actx = art.getContext('2d')
  const sheet = document.createElement('canvas')
  sheet.width = bw + pad * 2
  sheet.height = bh + pad * 2
  const sctx = sheet.getContext('2d')
  if (!actx || !sctx) return null
  roundRectPath(actx, 0, 0, bw, bh, radius)
  actx.clip()
  drawFitted(actx, image, 0, 0, bw, bh, layer.fit ?? 'cover', layer)
  const steps = Math.max(16, Math.min(48, Math.round(e * 1.2)))
  for (const ring of [1, 0.55]) {
    const r = e * ring
    for (let i = 0; i < steps; i += 1) {
      const a = (i / steps) * Math.PI * 2
      sctx.drawImage(art, pad + Math.cos(a) * r, pad + Math.sin(a) * r)
    }
  }
  sctx.globalCompositeOperation = 'source-in'
  sctx.fillStyle = layer.edge || '#ffffff'
  sctx.fillRect(0, 0, sheet.width, sheet.height)
  sctx.globalCompositeOperation = 'source-over'
  sctx.drawImage(art, pad, pad)
  const out = { canvas: sheet, pad }
  if (perImage.size > 6) perImage.clear()
  perImage.set(key, out)
  return out
}

function drawImageLayer(ctx: CanvasRenderingContext2D, layer: CoverImageLayer, W: number, H: number, bitmap?: CoverBitmap): void {
  const k = Math.min(W, H) / COVER_REF
  const w = layer.w * W
  const h = layer.h * H
  const radius = num(layer.radius, 0) * k
  ctx.translate(layer.x * W, layer.y * H)
  ctx.rotate((num(layer.rotate, 0) * Math.PI) / 180)
  if (layer.flipX) ctx.scale(-1, 1)
  const image = bitmap ?? coverImage(layer.src)
  const shadow = num(layer.shadow, 0) * k
  const bw = Math.max(2, Math.round(Math.abs(w)))
  const bh = Math.max(2, Math.round(Math.abs(h)))
  const edgeWidth = layer.edge ? Math.max(0, num(layer.edgeWidth, 0) * k) : 0
  if (image && edgeWidth >= 0.5) {
    const sheet = edgedImage(image, layer, bw, bh, radius, edgeWidth)
    if (sheet) {
      ctx.save()
      if (shadow > 0) {
        ctx.shadowColor = 'rgba(0,0,0,0.45)'
        ctx.shadowBlur = shadow
        ctx.shadowOffsetY = shadow * 0.25
      }
      // 白边往框外伸 edgeWidth：贴纸剪下来的边本来就比图大一圈
      const sx = w / bw
      const sy = h / bh
      ctx.drawImage(sheet.canvas, -w / 2 - sheet.pad * sx, -h / 2 - sheet.pad * sy, sheet.canvas.width * sx, sheet.canvas.height * sy)
      ctx.restore()
      const strokeWidth = num(layer.strokeWidth, 0) * k
      if (layer.stroke && strokeWidth > 0) {
        roundRectPath(ctx, -w / 2, -h / 2, w, h, radius)
        ctx.lineWidth = strokeWidth
        ctx.strokeStyle = layer.stroke
        ctx.stroke()
      }
      return
    }
  }
  const off = image && shadow > 0 ? document.createElement('canvas') : null
  const octx = off?.getContext('2d') ?? null
  if (image && off && octx) {
    /**
     * 投影要跟着图片自己的轮廓走：抠像后的透明 PNG、「完整显示」留下的空边都不该投出一块黑板。
     * 裁切区域外又画不出投影，所以先把裁好的图画到离屏画布，再带着投影整张贴上来。
     */
    off.width = bw
    off.height = bh
    roundRectPath(octx, 0, 0, bw, bh, radius)
    octx.clip()
    drawFitted(octx, image, 0, 0, bw, bh, layer.fit ?? 'cover', layer)
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.45)'
    ctx.shadowBlur = shadow
    ctx.shadowOffsetY = shadow * 0.25
    ctx.drawImage(off, -w / 2, -h / 2, w, h)
    ctx.restore()
  } else {
    ctx.save()
    roundRectPath(ctx, -w / 2, -h / 2, w, h, radius)
    ctx.clip()
    if (image) {
      drawFitted(ctx, image, -w / 2, -h / 2, w, h, layer.fit ?? 'cover', layer)
    } else {
      // 还在加载 / 文件丢了：画个占位，别让用户以为图层不存在
      ctx.fillStyle = 'rgba(120,130,150,0.35)'
      ctx.fillRect(-w / 2, -h / 2, w, h)
    }
    ctx.restore()
  }
  const strokeWidth = num(layer.strokeWidth, 0) * k
  if (layer.stroke && strokeWidth > 0) {
    roundRectPath(ctx, -w / 2, -h / 2, w, h, radius)
    ctx.lineWidth = strokeWidth
    ctx.strokeStyle = layer.stroke
    ctx.stroke()
  }
}

/** 文字底板（圆角矩形 / 斜切平行四边形 / 六边形 / 笔刷），坐标原点在文字框中心 */
function drawTextPlate(ctx: CanvasRenderingContext2D, layer: CoverTextLayer, hw: number, hh: number, ex: number, k: number): void {
  const shape = layer.bgShape ?? 'rect'
  const radius = num(layer.bgRadius, 16) * k
  if (shape === 'brush') {
    ctx.beginPath()
    for (const poly of brushStroke(hw + ex, hh, num(layer.bgSeed, 1))) {
      poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
      ctx.closePath()
    }
  } else if (shape === 'hex') {
    polyPath(
      ctx,
      [
        [-hw - ex, 0],
        [-hw, -hh],
        [hw, -hh],
        [hw + ex, 0],
        [hw, hh],
        [-hw, hh]
      ],
      Math.min(radius, hh * 0.25)
    )
  } else if (ex > 0) {
    const t = num(layer.bgSkew, 0) > 0 ? ex : -ex
    polyPath(
      ctx,
      [
        [-hw + t, -hh],
        [hw + t, -hh],
        [hw - t, hh],
        [-hw - t, hh]
      ],
      radius
    )
  } else {
    roundRectPath(ctx, -hw, -hh, hw * 2, hh * 2, radius)
  }
  ctx.fillStyle = layer.bg || 'transparent'
  ctx.fill()
  const strokeWidth = num(layer.bgStrokeWidth, 3) * k
  if (layer.bgStroke && strokeWidth > 0) {
    ctx.lineJoin = 'round'
    ctx.lineWidth = strokeWidth
    ctx.strokeStyle = layer.bgStroke
    ctx.stroke()
  }
}

/**
 * 弧形字：一个字一个字沿同心圆排（第一行的中点就在原来那一行的位置）。
 * 外描边 → 描边 → 字分三遍画，投影只跟第一遍（和直排一样）；渐变按每个字自己的上下铺
 */
function drawArcText(
  ctx: CanvasRenderingContext2D,
  layer: CoverTextLayer,
  m: TextMetricsBox,
  k: number,
  arc: number,
  fill: string | CanvasGradient
): void {
  const ls = num(layer.letterSpacing, 0) * k
  // 字距自己加：画布的 letterSpacing 会让居中的单个字往左偏半个字距
  setLetterSpacing(ctx, 0)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const span0 = (Math.abs(arc) * Math.PI) / 180
  const r0 = Math.max(1, m.maxW / span0)
  const up = arc > 0
  const top = -((m.lines.length - 1) * m.lineH) / 2
  // 拱起来：圆心在下面，往下的行离圆心近、半径小；往下弯：圆心在上面，往下的行半径大
  const centerY = up ? top + r0 : top - r0
  const glyphs: Array<{ ch: string; x: number; y: number; rot: number }> = []
  m.lines.forEach((line, index) => {
    const r = Math.max(1, up ? r0 - index * m.lineH : r0 + index * m.lineH)
    const chars = [...line]
    const widths = chars.map((ch) => ctx.measureText(ch).width)
    const total = widths.reduce((sum, w) => sum + w, 0) + ls * Math.max(0, chars.length - 1)
    let at = 0
    chars.forEach((ch, i) => {
      const w = widths[i] ?? 0
      const theta = (at + w / 2 - total / 2) / r
      at += w + ls
      if (!ch.trim()) return
      glyphs.push(
        up
          ? { ch, x: r * Math.sin(theta), y: centerY - r * Math.cos(theta), rot: theta }
          : { ch, x: r * Math.sin(theta), y: centerY + r * Math.cos(theta), rot: -theta }
      )
    })
  })
  const strokeWidth = num(layer.strokeWidth, 0) * k
  const outerWidth = layer.stroke2 ? num(layer.strokeWidth2, 0) * k : 0
  const passes: Array<(g: (typeof glyphs)[number]) => void> = []
  if (layer.stroke2 && outerWidth > 0) {
    passes.push((g) => {
      ctx.lineWidth = (strokeWidth + outerWidth) * 2
      ctx.strokeStyle = layer.stroke2 as string
      ctx.strokeText(g.ch, 0, 0)
    })
  }
  if (layer.stroke && strokeWidth > 0) {
    passes.push((g) => {
      ctx.lineWidth = strokeWidth * 2
      ctx.strokeStyle = layer.stroke as string
      ctx.strokeText(g.ch, 0, 0)
    })
  }
  passes.push((g) => {
    ctx.fillStyle = fill
    ctx.fillText(g.ch, 0, 0)
  })
  passes.forEach((pass, i) => {
    const shadowed = i === 0 && applyShadow(ctx, layer, k, 0.3, 'rgba(0,0,0,0.6)')
    for (const g of glyphs) {
      ctx.save()
      ctx.translate(g.x, g.y)
      ctx.rotate(g.rot)
      pass(g)
      ctx.restore()
    }
    if (shadowed) clearShadow(ctx)
  })
}

function drawTextLayer(ctx: CanvasRenderingContext2D, layer: CoverTextLayer, W: number, H: number): void {
  const k = Math.min(W, H) / COVER_REF
  const { m, cx, cy, hw, hh, ex } = textGeom(layer, W, H, ctx)
  ctx.translate(cx, cy)
  ctx.rotate((num(layer.rotate, 0) * Math.PI) / 180)
  const arc = textArc(layer)
  if (arc) {
    ctx.lineJoin = 'round'
    ctx.miterLimit = 2
    let arcFill: string | CanvasGradient = layer.color || '#ffffff'
    if (layer.color2) {
      // 每个字自己从上到下渐变（字转了角度，渐变跟着转）
      const half = m.fontPx * 0.6
      const gradient = ctx.createLinearGradient(0, -half, 0, half)
      gradient.addColorStop(0, layer.color || '#ffffff')
      gradient.addColorStop(1, layer.color2)
      arcFill = gradient
    }
    drawArcText(ctx, layer, m, k, arc, arcFill)
    setLetterSpacing(ctx, 0)
    return
  }
  if (layer.bg) drawTextPlate(ctx, layer, hw, hh, ex, k)
  const align = layer.align ?? 'center'
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  const anchorX = align === 'left' ? -m.maxW / 2 : align === 'right' ? m.maxW / 2 : 0
  const top = -((m.lines.length - 1) * m.lineH) / 2
  const strokeWidth = num(layer.strokeWidth, 0) * k
  const outerWidth = layer.stroke2 ? num(layer.strokeWidth2, 0) * k : 0
  let fill: string | CanvasGradient = layer.color || '#ffffff'
  if (layer.color2) {
    const gradient = ctx.createLinearGradient(0, -hh, 0, hh)
    gradient.addColorStop(0, layer.color || '#ffffff')
    gradient.addColorStop(1, layer.color2)
    fill = gradient
  }
  ctx.lineJoin = 'round'
  ctx.miterLimit = 2
  m.lines.forEach((line, index) => {
    const y = top + index * m.lineH
    // 从外往里画：外描边 → 描边 → 字（描边压在字的外侧）；投影只跟最外面那一遍，免得每一遍各投一次影
    const passes: Array<() => void> = []
    if (layer.stroke2 && outerWidth > 0) {
      passes.push(() => {
        ctx.lineWidth = (strokeWidth + outerWidth) * 2
        ctx.strokeStyle = layer.stroke2 as string
        ctx.strokeText(line, anchorX, y)
      })
    }
    if (layer.stroke && strokeWidth > 0) {
      passes.push(() => {
        ctx.lineWidth = strokeWidth * 2
        ctx.strokeStyle = layer.stroke as string
        ctx.strokeText(line, anchorX, y)
      })
    }
    passes.push(() => {
      ctx.fillStyle = fill
      ctx.fillText(line, anchorX, y)
    })
    passes.forEach((pass, i) => {
      const shadowed = i === 0 && applyShadow(ctx, layer, k, 0.3, 'rgba(0,0,0,0.6)')
      pass()
      if (shadowed) clearShadow(ctx)
    })
  })
  setLetterSpacing(ctx, 0)
}

function drawShapeLayer(ctx: CanvasRenderingContext2D, layer: CoverShapeLayer, W: number, H: number): void {
  const k = Math.min(W, H) / COVER_REF
  const w = layer.w * W
  const h = layer.h * H
  const strokeWidth = num(layer.strokeWidth, 0) * k
  ctx.translate(layer.x * W, layer.y * H)
  ctx.rotate((num(layer.rotate, 0) * Math.PI) / 180)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  if (layer.shape === 'line' || layer.shape === 'arrow') {
    const width = Math.max(1, strokeWidth || 8 * k)
    ctx.strokeStyle = layer.stroke || layer.fill || '#ffffff'
    ctx.lineWidth = width
    const head = layer.shape === 'arrow' ? Math.max(width * 3, 18 * k) : 0
    const shadowed = applyShadow(ctx, layer, k, 0.25, 'rgba(0,0,0,0.45)')
    ctx.beginPath()
    ctx.moveTo(-w / 2, 0)
    ctx.lineTo(w / 2 - head * 0.6, 0)
    ctx.stroke()
    if (head > 0) {
      ctx.beginPath()
      ctx.moveTo(w / 2, 0)
      ctx.lineTo(w / 2 - head, -head * 0.6)
      ctx.lineTo(w / 2 - head, head * 0.6)
      ctx.closePath()
      ctx.fillStyle = ctx.strokeStyle
      ctx.fill()
    }
    if (shadowed) clearShadow(ctx)
    return
  }
  let path: Path2D | null = null
  if (layer.shape === 'path') {
    const base = layer.path ? parsedPath(layer.path) : null
    if (!base) return
    const vw = Math.max(1e-6, num(layer.vb?.[0], 100))
    const vh = Math.max(1e-6, num(layer.vb?.[1], 100))
    path = new Path2D()
    path.addPath(base, { a: w / vw, b: 0, c: 0, d: h / vh, e: -w / 2, f: -h / 2 })
  } else if (layer.shape === 'ellipse') {
    ctx.beginPath()
    ctx.ellipse(0, 0, Math.abs(w / 2), Math.abs(h / 2), 0, 0, Math.PI * 2)
  } else {
    roundRectPath(ctx, -w / 2, -h / 2, w, h, num(layer.radius, 0) * k)
  }
  const fill = shapeFill(ctx, layer, w, h)
  const stroked = Boolean(layer.stroke) && strokeWidth > 0
  // 投影只跟第一遍（有填充跟填充，只有描边跟描边）
  let shadowed = Boolean(fill || stroked) && applyShadow(ctx, layer, k, 0.25, 'rgba(0,0,0,0.45)')
  if (fill) {
    ctx.fillStyle = fill
    if (path) ctx.fill(path, layer.rule === 'evenodd' ? 'evenodd' : 'nonzero')
    else ctx.fill()
    if (shadowed) {
      clearShadow(ctx)
      shadowed = false
    }
  }
  if (stroked) {
    ctx.lineWidth = strokeWidth
    ctx.strokeStyle = layer.stroke as string
    if (path) ctx.stroke(path)
    else ctx.stroke()
  }
  if (shadowed) clearShadow(ctx)
}

function drawBrushLayer(ctx: CanvasRenderingContext2D, layer: CoverBrushLayer, W: number, H: number): void {
  const pts = layer.points
  if (!pts.length) return
  const k = Math.min(W, H) / COVER_REF
  const width = Math.max(1, num(layer.width, 12) * k)
  ctx.strokeStyle = layer.color || '#ffffff'
  ctx.fillStyle = layer.color || '#ffffff'
  ctx.lineWidth = width
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (pts.length === 1) {
    const [px, py] = pts[0] as [number, number]
    ctx.beginPath()
    ctx.arc(px * W, py * H, width / 2, 0, Math.PI * 2)
    ctx.fill()
    return
  }
  // 过相邻点的中点做二次曲线，笔迹比直接连折线顺滑
  ctx.beginPath()
  const [x0, y0] = pts[0] as [number, number]
  ctx.moveTo(x0 * W, y0 * H)
  for (let i = 1; i < pts.length - 1; i += 1) {
    const [ax, ay] = pts[i] as [number, number]
    const [bx, by] = pts[i + 1] as [number, number]
    ctx.quadraticCurveTo(ax * W, ay * H, ((ax + bx) / 2) * W, ((ay + by) / 2) * H)
  }
  const [xl, yl] = pts[pts.length - 1] as [number, number]
  ctx.lineTo(xl * W, yl * H)
  ctx.stroke()
}

function drawBackground(ctx: CanvasRenderingContext2D, spec: CoverSpec, W: number, H: number): void {
  ctx.fillStyle = spec.bgColor || '#1b2130'
  ctx.fillRect(0, 0, W, H)
  // 全分辨率底图优先；它还在加载或文件已被清理时退回缩小版
  const image = coverImage(spec.bgSrc) ?? coverImage(spec.bgDataUrl)
  if (image) {
    drawFitted(ctx, image, 0, 0, W, H, spec.bgFit ?? 'cover')
  } else if (spec.bgSrc || spec.bgDataUrl) {
    previewLog.debug('ui:cover', '底图还没就绪，本帧先画底色', { 有底图: true })
  }
}

/**
 * 画一个图层（不含选中框）。单层出错不影响整张封面。
 *
 * @param time 动画时刻（秒）。不给 = 静帧：贴纸 / 动效取各自的静帧时刻
 */
export function drawCoverLayer(ctx: CanvasRenderingContext2D, layer: CoverSpecLayer, W: number, H: number, time?: number, bitmap?: CoverBitmap): void {
  if (layer.visible === false) return
  const opacity = Math.max(0, Math.min(1, num(layer.opacity, 1)))
  if (opacity <= 0) return
  ctx.save()
  try {
    ctx.globalCompositeOperation = compositeOf(layer.blend)
    switch (layer.kind) {
      case 'sticker':
        applyAssetTransform(ctx, layer, W, H)
        drawStickerAsset(
          ctx,
          layer.id,
          coverLayerProgress(layer, time),
          W,
          H,
          // 播放时把片长设成「一个循环走完进度区间」对应的秒数：贴纸里按秒计时的动作按真实速度播，
          // 不然按默认片长算，在 3.2 秒的循环里只走一部分动画，看起来像慢放
          stickerDrawParams(layer.id, time === undefined ? layer.params : { ...layer.params, __clipSec: COVER_LOOP_SEC / LOOP_SPAN }),
          opacity
        )
        break
      case 'motion':
        applyAssetTransform(ctx, layer, W, H)
        drawMotionAsset(ctx, layer.id, coverLayerProgress(layer, time), W, H, undefined, layer.params, opacity)
        break
      case 'image':
        ctx.globalAlpha = opacity
        drawImageLayer(ctx, layer, W, H, bitmap)
        break
      case 'text':
        ctx.globalAlpha = opacity
        drawTextLayer(ctx, layer, W, H)
        break
      case 'shape':
        ctx.globalAlpha = opacity
        drawShapeLayer(ctx, layer, W, H)
        break
      case 'brush':
        ctx.globalAlpha = opacity
        drawBrushLayer(ctx, layer, W, H)
        break
    }
  } catch (error) {
    // 单个元素画失败不影响整张封面 —— 但封面上会少一个东西，要留痕
    previewLog.error('ui:cover', '封面图层绘制失败，该图层不会出现在封面上', error, {
      kind: layer.kind,
      key: layer.key
    })
    previewLog.count('cover.layerFailed')
  }
  ctx.restore()
}

function drawSelection(ctx: CanvasRenderingContext2D, layer: CoverSpecLayer, W: number, H: number): void {
  const box = coverLayerBox(layer, W, H)
  const hs = handleSize(W)
  ctx.save()
  ctx.translate(box.cx, box.cy)
  ctx.rotate((box.rot * Math.PI) / 180)
  ctx.strokeStyle = layer.locked ? '#f59e0b' : '#38bdf8'
  ctx.lineWidth = Math.max(1.5, W * 0.002)
  ctx.setLineDash([W * 0.012, W * 0.008])
  ctx.strokeRect(-box.hw, -box.hh, box.hw * 2, box.hh * 2)
  ctx.setLineDash([])
  if (!layer.locked && layer.kind !== 'brush') {
    ctx.fillStyle = '#38bdf8'
    for (const [dx, dy] of [
      [-box.hw, -box.hh],
      [box.hw, -box.hh],
      [box.hw, box.hh],
      [-box.hw, box.hh]
    ] as Array<[number, number]>) {
      ctx.beginPath()
      ctx.arc(dx, dy, hs * 0.6, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.beginPath()
    ctx.moveTo(0, -box.hh)
    ctx.lineTo(0, -box.hh - H * 0.05)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(0, -box.hh - H * 0.05, hs * 0.6, 0, Math.PI * 2)
    ctx.fillStyle = '#0ea5e9'
    ctx.fill()
  }
  ctx.restore()
}

/**
 * 把封面画到 canvas（底色 / 底图 → 图层 → 选中框）。封面画布、预设缩略图、导出共用。
 *
 * `time`（秒）给了就按动画循环画贴纸 / 动效（画布播放预览、GIF 逐帧）；不给画静帧。
 */
export function drawCoverSpec(
  ctx: CanvasRenderingContext2D,
  spec: CoverSpec,
  W: number,
  H: number,
  options: { withSelection?: string | null; time?: number } = {}
): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.clearRect(0, 0, W, H)
  drawBackground(ctx, spec, W, H)
  for (const layer of spec.layers) drawCoverLayer(ctx, layer, W, H, options.time)
  const selectedKey = options.withSelection
  if (selectedKey) {
    const layer = spec.layers.find((item) => item.key === selectedKey)
    if (layer && layer.visible !== false) drawSelection(ctx, layer, W, H)
  }
}

/**
 * 离屏渲染一整张封面（导出、AI 自检用）：先等字体、贴纸素材、全部图片就绪再画，
 * 避免「导出的那一刻底图还没解码完」这种一帧定终身的缺失。
 */
export async function renderCoverSpec(
  spec: CoverSpec,
  W: number,
  H: number,
  options: { maxSide?: number; mime?: 'image/jpeg' | 'image/png'; quality?: number } = {}
): Promise<{ data: string; mime: 'image/jpeg' | 'image/png'; width: number; height: number } | null> {
  await prepareCoverRender(spec)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(2, Math.round(W))
  canvas.height = Math.max(2, Math.round(H))
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  drawCoverSpec(ctx, spec, canvas.width, canvas.height)
  return encodeCanvas(canvas, { maxSide: options.maxSide, mime: options.mime ?? 'image/png', quality: options.quality })
}

/** 离屏渲染前的准备：字体、全部图片都就绪 */
async function prepareCoverRender(spec: CoverSpec): Promise<void> {
  await fontsReady()
  await whenCoverImagesReady(coverSpecImageSources(spec))
}

/**
 * 按动画循环逐帧渲染（GIF 动图用）：一个 {@link COVER_LOOP_SEC} 循环，默认 15 帧/秒、长边 720。
 *
 * 帧用 JPEG 编码：几十帧 PNG 过一次 IPC 动辄几十 MB，而 GIF 最终只有 256 色，JPEG 的细节损失看不出来。
 */
export async function renderCoverFrames(
  spec: CoverSpec,
  W: number,
  H: number,
  options: { fps?: number; maxSide?: number; quality?: number } = {}
): Promise<{ frames: string[]; fps: number; width: number; height: number } | null> {
  await prepareCoverRender(spec)
  const fps = Math.max(4, Math.min(30, Math.round(options.fps ?? 15)))
  const scale = Math.min(1, Math.max(64, options.maxSide ?? 720) / Math.max(1, W, H))
  const width = Math.max(2, Math.round(W * scale))
  const height = Math.max(2, Math.round(H * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const count = Math.max(2, Math.round(COVER_LOOP_SEC * fps))
  const frames: string[] = []
  for (let index = 0; index < count; index += 1) {
    // 按缩小后的尺寸直接画：图层坐标都是相对画布的，字号等长度按短边折算，整体等比缩小
    drawCoverSpec(ctx, spec, width, height, { time: index / fps })
    const url = canvas.toDataURL('image/jpeg', options.quality ?? 0.92)
    frames.push(url.slice(url.indexOf(',') + 1))
    // 每几帧让出一下主线程，界面不至于卡住
    if (index % 6 === 5) await new Promise((resolve) => setTimeout(resolve, 0))
  }
  return { frames, fps, width, height }
}

export const COVER_ASPECTS: Array<{ id: string; label: string; ratio: number | null }> = [
  { id: 'auto', label: '自动（跟随项目）', ratio: null },
  { id: '16:9', label: '16:9 横屏', ratio: 16 / 9 },
  { id: '9:16', label: '9:16 竖屏', ratio: 9 / 16 },
  { id: '1:1', label: '1:1 方形', ratio: 1 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '3:4', label: '3:4', ratio: 3 / 4 },
  { id: '3:2', label: '3:2', ratio: 3 / 2 },
  { id: '2:3', label: '2:3', ratio: 2 / 3 }
]

/** 计算封面画布的像素尺寸：自动=项目尺寸；预设=长边 1080（不超过 1920） */
export function coverSize(
  aspect: string,
  projectW: number,
  projectH: number
): { W: number; H: number } {
  const preset = COVER_ASPECTS.find((item) => item.id === aspect)
  if (!preset || preset.ratio === null) {
    return { W: Math.max(2, Math.round(projectW)), H: Math.max(2, Math.round(projectH)) }
  }
  const ratio = preset.ratio
  const long = 1080
  const W = ratio >= 1 ? long : Math.round(long * ratio)
  const H = ratio >= 1 ? Math.round(long / ratio) : long
  return { W: Math.max(2, W), H: Math.max(2, H) }
}
