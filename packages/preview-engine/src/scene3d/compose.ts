/**
 * 3D合成的 2D 部分：把求值出来的图像树画成画布 —— 纯色 / 渐变、文字、2D 合并、模糊、调色、遮罩（平面分割切出来的块也是遮罩）；
 * 渲染3D 交给 render.ts。预览和导出都走这里，所以两边是同一张图。
 *
 * - 每个图像节点一块画布，按 3D合成片段分池；这一帧没用到的画布当场放掉（节点删了、断开了）。
 * - 文字、纯色这种「参数不变画面就不变」的按签名缓存，不用每帧重画。
 * - 卡片投影也在这里做：平面那张图的剪影（按圆角裁过）缩小、模糊，交给 3D 当投影面片的贴图。
 *   用剪影而不是一块圆角矩形：贴纸、文字、带透明留边的素材，投影都贴着真正有画面的地方。
 * - 画布都是普通 2D 上下文（不能 desynchronized：要当 WebGL 贴图，见 engine.ts renderScene3dInput 的说明）。
 *
 * 图的尺寸：素材输入、渲染3D、2D 合并 = 工程画面大小；纯色 = 自己的宽高；文字 = 刚好包住文字；
 * 模糊（透明边）每边多出模糊的余量；调色、遮罩和来源一样大（没接图的遮罩 = 工程画面大小）。两张不一样大的图叠在一起时都按中心对齐。
 */
import { effectFont, effectFontsSettled } from '../effectFonts'
import { fontString } from '../fontKit'
import { pinImage } from '../fxTrack'
import { roundRectPath } from '../paintKit'
import { previewLog } from '../previewLog'
import { chokeAlpha, rotoFrameAt } from '../rotoMasks'
import { decodeMask, maskKeyOf, scaleQuad } from '../tracking'
import {
  BLEND_MODES,
  flattenPlanes,
  planarMotionAt,
  registerTextSplitLayout,
  shadowKeyOf,
  shadowPad,
  shadowScale,
  textureImagesOf,
  type ImageOp,
  type MaskOp,
  type MatteOp,
  type PlanarOp,
  type PlanarState,
  type Scene3dFrame,
  type SolidOp,
  type TextStyle,
  type TextUnit
} from './evaluate'
import { closedContours, maskToImage, type MaskShape } from './mask'
import { disposeScene3dKey, followRank, keyImage, pruneScene3dScenes, renderScene3d, scene3dRenderKey } from './render'
import { drawToonCard, toonCardSize } from './toonCard'
import { drawScienceBoard } from './scienceBoard'

type Rect = { x: number; y: number; w: number; h: number }

/** 子时间线里的一层画面（引擎的子引擎画好的） */
export type Scene3dLayerImage = {
  canvas: HTMLCanvasElement
  /** 只要这一块（素材输入选了「只要素材本身」）；null = 整幅 */
  rect: Rect | null
  /**
   * 素材按比例放进工程画面后的那个框（视频 / 图片；和 rect 同一个算法，「整幅画面」时也给）。
   * AI 抠像 / 自定义抠像的遮罩、平面跟踪的区域都是对着素材算的（源画面归一化），按它贴回画面上
   */
  media?: Rect | null
  /** 这一帧这层画面的素材时间（秒）和资产 id：逐帧遮罩、跟踪数据按它取（不知道 = null） */
  srcTime?: number | null
  assetId?: string | null
  /** 这层是图片（画面不动）：逐帧遮罩只有一帧，不按素材时间取 */
  still?: boolean
}

/** 抠像 / 平面跟踪节点这一帧的摆放：素材画面框在来源图里的位置（像素）、平面跟踪的区域（像素）和状态 —— 视口里的编辑层按它对齐 */
export type FootageInfo = {
  /** 来源图（被抠 / 被跟踪的那张）的尺寸 */
  width: number
  height: number
  /** 素材画面框在来源图里的位置（像素） */
  rect: Rect
  srcTime: number | null
  assetId: string | null
  /** 平面跟踪：这一帧的区域四角（来源图像素，左上、右上、右下、左下） */
  quad?: number[] | null
  state?: PlanarState
}

export type ComposeResult = {
  /** false = 有渲染3D 没画出来（WebGL 不可用），按 2D 平铺兜底了 */
  ok: boolean
  /** 这一帧画好的图：图像节点 id → 画布；投影剪影的键是 `~shadow:` + shadowKeyOf（视口当贴图用） */
  images: Map<string, HTMLCanvasElement>
  /** 抠像 / 平面跟踪节点 id → 这一帧的摆放（见 FootageInfo） */
  footage: Map<string, FootageInfo>
}

type Slot = { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; sig: string; used: boolean; textRaster: boolean }

const pools = new Map<string, Map<string, Slot>>()
const MAX_SIDE = 8192

function resetCtx(ctx: CanvasRenderingContext2D): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.filter = 'none'
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
}

/** 池里这个节点的画布（尺寸不对就改，改了尺寸签名作废）；这一帧标成用过 */
function slotOf(pool: Map<string, Slot>, id: string, width: number, height: number, textRaster = false): Slot | null {
  const w = Math.max(1, Math.min(MAX_SIDE, Math.round(width)))
  const h = Math.max(1, Math.min(MAX_SIDE, Math.round(height)))
  let slot = pool.get(id)
  if (slot && slot.textRaster !== textRaster) {
    slot.canvas.width = slot.canvas.height = 0
    pool.delete(id)
    slot = undefined
  }
  if (!slot) {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    // Textures on slanted signs magnify glyph edge differences across GPU
    // processes. Rasterize text once per signature and keep the 3D pass on GL.
    const ctx = canvas.getContext('2d', { alpha: true, desynchronized: false, ...(textRaster ? { willReadFrequently: true } : {}) })
    if (!ctx) return null
    slot = { canvas, ctx, sig: '', used: true, textRaster }
    pool.set(id, slot)
  } else if (slot.canvas.width !== w || slot.canvas.height !== h) {
    slot.canvas.width = w
    slot.canvas.height = h
    slot.sig = ''
  }
  slot.used = true
  resetCtx(slot.ctx)
  return slot
}

// ── 文字 ──

type SpacingCtx = CanvasRenderingContext2D & { letterSpacing?: string }

/** 文字节点的 ctx.font：`kb:` 开头的是随包带的内置字体，其余是 fontKit 的档位 */
export function textFontOf(style: TextStyle): string {
  if (style.font.startsWith('kb:')) return effectFont(style.font.slice(3), style.size)
  return fontString({ family: style.font, size: style.size, weight: style.weight })
}

function applyTextState(ctx: CanvasRenderingContext2D, style: TextStyle): void {
  ctx.font = textFontOf(style)
    ; (ctx as SpacingCtx).letterSpacing = `${style.letterSpacing}px`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.direction = 'ltr'
}

let measureCtx: CanvasRenderingContext2D | null | undefined

function measurer(): CanvasRenderingContext2D | null {
  if (measureCtx === undefined) measureCtx = document.createElement('canvas').getContext('2d')
  return measureCtx ?? null
}

type TextLayout = { width: number; height: number; ascent: number; gap: number; top: number; lines: Array<{ text: string; x: number }> }

/** 排版：画布刚好包住文字（留出描边和字形出头的余量），宽高取偶数 —— 平面居中放时像素不落在半格上 */
function layoutText(style: TextStyle): TextLayout | null {
  const ctx = measurer()
  if (!ctx) return null
  applyTextState(ctx, style)
  const lines = style.text.replace(/\r\n?/g, '\n').split('\n')
  // 行高按字体自己的上下沿算（不按这几个字实际有多高），换几个字不会让整块跳动
  const probe = ctx.measureText('国Hg')
  const ascent = probe.fontBoundingBoxAscent > 0 ? probe.fontBoundingBoxAscent : style.size * 0.88
  const descent = probe.fontBoundingBoxDescent > 0 ? probe.fontBoundingBoxDescent : style.size * 0.12
  const gap = style.size * style.lineHeight
  // 量出来的宽带着最后一个字后面那份字距，对齐时去掉
  const widths = lines.map((line) => (line ? Math.max(0, ctx.measureText(line).width - style.letterSpacing) : 0))
  const contentW = Math.max(1, ...widths)
  const contentH = ascent + descent + gap * Math.max(0, lines.length - 1)
  const pad = Math.ceil(style.strokeWidth + style.size * 0.12 + 2)
  const even = (value: number): number => {
    const n = Math.max(2, Math.ceil(value))
    return n % 2 ? n + 1 : n
  }
  const width = Math.min(MAX_SIDE, even(contentW + pad * 2))
  const height = Math.min(MAX_SIDE, even(contentH + pad * 2))
  const left = (width - contentW) / 2
  const top = (height - contentH) / 2
  return {
    width,
    height,
    ascent,
    gap,
    top,
    lines: lines.map((text, i) => {
      const w = widths[i] ?? 0
      const x = style.align === 'left' ? left : style.align === 'right' ? left + contentW - w : left + (contentW - w) / 2
      return { text, x }
    })
  }
}

function drawText(ctx: CanvasRenderingContext2D, style: TextStyle, layout: TextLayout): void {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  applyTextState(ctx, style)
  ctx.lineJoin = 'round'
  ctx.miterLimit = 2
  layout.lines.forEach((line, i) => {
    if (!line.text) return
    const y = layout.top + layout.ascent + i * layout.gap
    if (style.strokeWidth > 0) {
      // 描边往外描 N 像素：线宽 2N 骑在字的轮廓上，里面那一半被填色盖住
      ctx.lineWidth = style.strokeWidth * 2
      ctx.strokeStyle = style.strokeColor
      ctx.strokeText(line.text, line.x, y)
    }
    ctx.fillStyle = style.color
    ctx.fillText(line.text, line.x, y)
  })
}

/**
 * 文字拆分「保持原来的排版」：每一块在整段文字里的中心（相对整段的中心，Y 朝上）。
 * 和整段文字同一套排版量出来，所以拆开的每个字落回原处、和没拆时重合
 */
function splitLayout(style: TextStyle, units: readonly TextUnit[]): Array<[number, number]> | null {
  const ctx = measurer()
  const layout = layoutText(style)
  if (!ctx || !layout) return null
  applyTextState(ctx, style)
  const probe = ctx.measureText('国Hg')
  const ascent = probe.fontBoundingBoxAscent > 0 ? probe.fontBoundingBoxAscent : style.size * 0.88
  const descent = probe.fontBoundingBoxDescent > 0 ? probe.fontBoundingBoxDescent : style.size * 0.12
  const lines = style.text.replace(/\r\n?/g, '\n').split('\n')
  const starts: number[] = []
  let offset = 0
  for (const line of lines) {
    starts.push(offset)
    offset += line.length + 1
  }
  return units.map((unit) => {
    const line = lines[unit.line] ?? ''
    const x0 = layout.lines[unit.line]?.x ?? 0
    const before = line.slice(0, Math.max(0, unit.start - (starts[unit.line] ?? 0)))
    const left = x0 + (before ? ctx.measureText(before).width : 0)
    const w = Math.max(0, ctx.measureText(unit.text).width - style.letterSpacing)
    const cx = left + w / 2
    const cy = layout.top + unit.line * layout.gap + (ascent + descent) / 2
    return [cx - layout.width / 2, layout.height / 2 - cy]
  })
}

registerTextSplitLayout(splitLayout)

/** 文字出成一张图（素材库里文字预设的缩略图用；和成片同一套排版） */
export function renderTextImage(style: TextStyle): HTMLCanvasElement | null {
  if (!style.text.trim()) return null
  const layout = layoutText(style)
  if (!layout) return null
  const canvas = document.createElement('canvas')
  canvas.width = layout.width
  canvas.height = layout.height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  drawText(ctx, style, layout)
  return canvas
}

// ── 纯色 / 渐变 ──

function paintSolid(ctx: CanvasRenderingContext2D, op: SolidOp): void {
  const { width: w, height: h } = ctx.canvas
  ctx.clearRect(0, 0, w, h)
  if (op.mode === 'linear') {
    // 和 CSS linear-gradient 一样：0° 往上、90° 往右；渐变线长度刚好让两个角落在起止颜色上
    const a = (op.angle * Math.PI) / 180
    const dx = Math.sin(a)
    const dy = -Math.cos(a)
    const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2
    const gradient = ctx.createLinearGradient(w / 2 - dx * half, h / 2 - dy * half, w / 2 + dx * half, h / 2 + dy * half)
    gradient.addColorStop(0, op.colorA)
    gradient.addColorStop(1, op.colorB)
    ctx.fillStyle = gradient
  } else if (op.mode === 'radial') {
    const gradient = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2)
    gradient.addColorStop(0, op.colorA)
    gradient.addColorStop(1, op.colorB)
    ctx.fillStyle = gradient
  } else {
    ctx.fillStyle = op.colorA
  }
  ctx.fillRect(0, 0, w, h)
}

// ── 卡片投影的剪影 ──

function paintShadow(pool: Map<string, Slot>, key: string, image: HTMLCanvasElement, radius: number, blur: number): HTMLCanvasElement | null {
  const pad = shadowPad(blur)
  const k = shadowScale(blur)
  const fullW = image.width + pad * 2
  const fullH = image.height + pad * 2
  const w = Math.max(2, Math.ceil(fullW * k))
  const h = Math.max(2, Math.ceil(fullH * k))
  const silhouette = slotOf(pool, `~silhouette:${key}`, w, h)
  const out = slotOf(pool, `~shadow:${key}`, w, h)
  if (!silhouette || !out) return null
  const sx = w / fullW
  const sy = h / fullH
  const x = pad * sx
  const y = pad * sy
  const iw = image.width * sx
  const ih = image.height * sy
  // 先画缩小的剪影（按圆角裁），再整张模糊：带着裁剪直接模糊的话，模糊会被裁成硬边
  const sc = silhouette.ctx
  sc.clearRect(0, 0, w, h)
  if (radius > 0) {
    sc.save()
    roundRectPath(sc, x, y, iw, ih, radius * Math.min(sx, sy))
    sc.clip()
  }
  sc.drawImage(image, x, y, iw, ih)
  if (radius > 0) sc.restore()
  const oc = out.ctx
  oc.clearRect(0, 0, w, h)
  const sigma = blur * Math.min(sx, sy)
  oc.filter = sigma >= 0.3 ? `blur(${sigma.toFixed(3)}px)` : 'none'
  oc.drawImage(silhouette.canvas, 0, 0)
  oc.filter = 'none'
  return out.canvas
}

// ── 遮罩 ──

/** 羽化按 σ = 羽化 / 2 模糊；σ 大时在缩小的图上画、模糊（小图上 σ 不超过 4 像素），再放大回来 —— 模糊过的边本来就是软的，放大看不出来 */
function maskScale(sigma: number): number {
  return sigma > 4 ? Math.max(1 / 8, 4 / sigma) : 1
}

/** 形状的每一条闭合路径（图上的像素，原点在左上角往外留了 pad，再整体乘 k） */
function maskPaths(shape: MaskShape, w: number, h: number, pad: number, k: number): Path2D[] {
  const ox = w / 2 + pad
  const oy = h / 2 + pad
  const at = (x: number, y: number): [number, number] => {
    const p = maskToImage(shape, x, y)
    return [(ox + p[0]) * k, (oy + p[1]) * k]
  }
  return closedContours(shape.contours).map((contour) => {
    const path = new Path2D()
    const pts = contour.points
    const first = pts[0] as (typeof pts)[number]
    const start = at(first.x, first.y)
    path.moveTo(start[0], start[1])
    for (let i = 0; i < pts.length; i += 1) {
      const a = pts[i] as (typeof pts)[number]
      const b = pts[(i + 1) % pts.length] as (typeof pts)[number]
      const c1 = at(a.x + a.ox, a.y + a.oy)
      const c2 = at(b.x + b.ix, b.y + b.iy)
      const end = at(b.x, b.y)
      path.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], end[0], end[1])
    }
    path.closePath()
    return path
  })
}

/**
 * 硬边的形状（白色）画进 ctx：每条路径各自填满（几条路径叠在一起是并起来），扩展 = 沿轮廓描一圈往外长；
 * 收缩 = 沿轮廓挖掉一圈 —— 几条路径时每条各自缩完再并（直接挖会在两条路径重叠的地方挖出一道缝）
 */
function paintHardMask(ctx: CanvasRenderingContext2D, paths: Path2D[], expand: number, k: number, scratch: () => CanvasRenderingContext2D | null): void {
  const { width, height } = ctx.canvas
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = '#ffffff'
  ctx.lineJoin = 'round'
  const line = Math.abs(expand) * 2 * k
  if (expand >= 0 || line < 0.01) {
    for (const path of paths) {
      ctx.fill(path)
      if (line >= 0.01) {
        ctx.lineWidth = line
        ctx.stroke(path)
      }
    }
    return
  }
  const shrink = (target: CanvasRenderingContext2D, path: Path2D): void => {
    target.fillStyle = '#ffffff'
    target.strokeStyle = '#ffffff'
    target.lineJoin = 'round'
    target.fill(path)
    target.globalCompositeOperation = 'destination-out'
    target.lineWidth = line
    target.stroke(path)
    target.globalCompositeOperation = 'source-over'
  }
  if (paths.length === 1) {
    shrink(ctx, paths[0] as Path2D)
    return
  }
  const one = scratch()
  if (!one) return
  for (const path of paths) {
    one.clearRect(0, 0, width, height)
    shrink(one, path)
    ctx.drawImage(one.canvas, 0, 0)
  }
}

/** 浓度：遮掉的地方还留 1 - density（白色、alpha 1 - density 盖在上面：a = (1 - d) + d · a） */
function applyDensity(ctx: CanvasRenderingContext2D, density: number): void {
  if (density >= 1) return
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = `rgba(255, 255, 255, ${(1 - Math.max(0, density)).toFixed(4)})`
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
}

/** 模糊「边缘延伸」：四边各往外抻 p 像素（边上那一排像素拉长），模糊时边上就不会发暗、发透明 */
function extendEdges(ctx: CanvasRenderingContext2D, src: HTMLCanvasElement, p: number): void {
  const w = src.width
  const h = src.height
  ctx.drawImage(src, p, p)
  ctx.drawImage(src, 0, 0, w, 1, p, 0, w, p)
  ctx.drawImage(src, 0, h - 1, w, 1, p, p + h, w, p)
  ctx.drawImage(src, 0, 0, 1, h, 0, p, p, h)
  ctx.drawImage(src, w - 1, 0, 1, h, p + w, p, p, h)
  ctx.drawImage(src, 0, 0, 1, 1, 0, 0, p, p)
  ctx.drawImage(src, w - 1, 0, 1, 1, p + w, 0, p, p)
  ctx.drawImage(src, 0, h - 1, 1, 1, 0, p + h, p, p)
  ctx.drawImage(src, w - 1, h - 1, 1, 1, p + w, p + h, p, p)
}

const BLEND_OP = new Map<string, GlobalCompositeOperation>(BLEND_MODES.map((item) => [item.value, item.op as GlobalCompositeOperation]))

/**
 * 一张图按中心对齐叠到画面上（2D 合并的前景、图层节点的每一层）：混合模式、不透明度、偏移（Y 向下为正）、缩放。
 * 原大时落在整像素上逐像素拷贝，不重新采样
 */
function drawLayer(
  ctx: CanvasRenderingContext2D,
  image: HTMLCanvasElement,
  width: number,
  height: number,
  look: { blend: string; opacity: number; offset: [number, number]; scale: number }
): void {
  if (look.opacity <= 0 || look.scale <= 0) return
  ctx.globalAlpha = look.opacity
  ctx.globalCompositeOperation = BLEND_OP.get(look.blend) ?? 'source-over'
  if (look.scale === 1) {
    ctx.drawImage(image, Math.round((width - image.width) / 2 + look.offset[0]), Math.round((height - image.height) / 2 + look.offset[1]))
  } else {
    const w = image.width * look.scale
    const h = image.height * look.scale
    ctx.drawImage(image, (width - w) / 2 + look.offset[0], (height - h) / 2 + look.offset[1], w, h)
  }
  resetCtx(ctx)
}

/**
 * 画一帧 3D合成，画进 out（引擎给这个片段的画布，尺寸 = width × height）。
 * clipKey = 宿主片段@子时间线；inputs = 用到的各层画面（素材输入节点 id → 画布）。
 */
export function composeScene3d(
  clipKey: string,
  frame: Scene3dFrame,
  inputs: Map<string, Scene3dLayerImage>,
  width: number,
  height: number,
  out: CanvasRenderingContext2D
): ComposeResult {
  let pool = pools.get(clipKey)
  if (!pool) pools.set(clipKey, (pool = new Map()))
  for (const slot of pool.values()) slot.used = false
  const images = new Map<string, HTMLCanvasElement>()
  const footage = new Map<string, FootageInfo>()
  const painted = new Map<string, HTMLCanvasElement | null>()
  const liveScenes = new Set<string>()
  const fonts = effectFontsSettled()
  let ok = true
  const slots = pool

  /**
   * 遮罩的「留下多少」：白色，alpha = 这里留下多少（反转、浓度都算进去了），和被遮的图一样大。
   * 按形状：参数（签名）没变就不重画；按遮罩口的图：每帧现画（那张图可能在动），中心对齐、一像素对一像素
   */
  const coverageOf = (op: MaskOp, w: number, h: number): HTMLCanvasElement | null => {
    const key = `~mask:${op.nodeId}`
    if (op.matte) {
      const matte = paint(op.matte)
      if (!matte) return null
      const slot = slotOf(slots, key, w, h)
      if (!slot) return null
      const ctx = slot.ctx
      ctx.clearRect(0, 0, w, h)
      if (op.invert) {
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, w, h)
        ctx.globalCompositeOperation = 'destination-out'
      }
      ctx.drawImage(matte, Math.round((w - matte.width) / 2), Math.round((h - matte.height) / 2))
      applyDensity(ctx, op.density)
      resetCtx(ctx)
      slot.sig = ''
      return slot.canvas
    }
    const shape = op.shape
    if (!shape) return null
    const sig = `${w}x${h}|${op.invert ? 1 : 0}|${op.density}|${JSON.stringify(shape)}`
    const cached = slots.get(key)
    if (cached && cached.sig === sig && cached.canvas.width === w && cached.canvas.height === h) {
      cached.used = true
      return cached.canvas
    }
    const sigma = shape.feather / 2
    const soft = sigma >= 0.3
    const k = maskScale(sigma)
    // 羽化时形状往图外多画一圈（模糊的尾巴）：不然形状伸出图外的地方，图的边上会被模糊得发虚
    const pad = soft ? Math.ceil(sigma * 3) + 2 : 0
    const sw = Math.max(1, Math.ceil((w + pad * 2) * k))
    const sh = Math.max(1, Math.ceil((h + pad * 2) * k))
    const hard = slotOf(slots, `~maskhard:${op.nodeId}`, sw, sh)
    const out = slotOf(slots, key, w, h)
    if (!hard || !out) return null
    paintHardMask(hard.ctx, maskPaths(shape, w, h, pad, k), shape.expand, k, () => slotOf(slots, `~maskone:${op.nodeId}`, sw, sh)?.ctx ?? null)
    let src = hard.canvas
    if (soft) {
      const blurred = slotOf(slots, `~masksoft:${op.nodeId}`, sw, sh)
      if (!blurred) return null
      blurred.ctx.clearRect(0, 0, sw, sh)
      blurred.ctx.filter = `blur(${(sigma * k).toFixed(3)}px)`
      blurred.ctx.drawImage(hard.canvas, 0, 0)
      blurred.ctx.filter = 'none'
      src = blurred.canvas
    }
    const ctx = out.ctx
    ctx.clearRect(0, 0, w, h)
    if (op.invert) {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, w, h)
      ctx.globalCompositeOperation = 'destination-out'
    }
    ctx.drawImage(src, 0, 0, sw, sh, -pad, -pad, sw / k, sh / k)
    applyDensity(ctx, op.density)
    resetCtx(ctx)
    out.sig = sig
    return out.canvas
  }

  /** 素材输入的画面框在这张图里的位置（像素）；不是从素材来的（或者中间变了形：合并、渲染3D…）返回 null */
  const footageRect = (op: ImageOp | null): Rect | null => {
    if (!op) return null
    switch (op.kind) {
      case 'input': {
        const layer = inputs.get(op.nodeId)
        if (!layer) return null
        // 「只要素材本身」：这张图就是那个框
        if (op.fit === 'media' && layer.rect) return { x: 0, y: 0, w: layer.rect.w, h: layer.rect.h }
        return layer.media ?? { x: 0, y: 0, w: layer.canvas.width, h: layer.canvas.height }
      }
      case 'color':
      case 'key':
      case 'mask':
      case 'matte':
        return footageRect(op.source)
      case 'planar':
        return footageRect(op.footage)
      case 'blur': {
        const r = footageRect(op.source)
        if (!r || op.radius < 0.25 || op.edge === 'extend') return r
        // 透明边的模糊每边多出 p（和下面画模糊的一样）
        const p = Math.ceil(op.radius * 2.5) + 1
        return { ...r, x: r.x + p, y: r.y + p }
      }
      default:
        return null
    }
  }

  /**
   * 抠像遮罩这一帧的覆盖图（白色，alpha = 留下多少）和它铺在素材画面上的哪一块（归一化）：
   * 逐帧遮罩按素材时间取（换了素材 / 超出抠过的范围就不用），没有就用参考帧上那一张。
   * 按签名缓存（同一帧、同样的收缩量不重做）；'pending' = 逐帧遮罩还在读（导出前引擎已经等它读完）
   */
  const matteCoverage = (op: MatteOp): { canvas: HTMLCanvasElement; rect: [number, number, number, number] } | 'pending' | null => {
    if (!op.roto && !op.still) return null
    const layer = op.footage ? inputs.get(op.footage) : undefined
    const srcTime = layer?.srcTime
    let pending = false
    let alpha: { sig: string; w: number; h: number; rect: [number, number, number, number]; make: () => Uint8ClampedArray } | null = null
    if (op.roto && typeof srcTime === 'number' && (!layer?.assetId || layer.assetId === op.roto.a)) {
      const hit = rotoFrameAt(op.roto.f, layer?.still ? op.roto.t0 : srcTime, op.choke)
      if (hit === 'pending') pending = true
      else if (hit) alpha = { sig: hit.key, w: hit.w, h: hit.h, rect: [0, 0, 1, 1], make: () => hit.alpha }
    }
    if (!alpha && op.still) {
      const mask = decodeMask(op.still)
      if (mask) {
        alpha = {
          sig: `still:${maskKeyOf(op.still)}:${op.still.length}|${op.choke}`,
          w: mask.w,
          h: mask.h,
          rect: mask.rect,
          make: () => {
            const base = new Uint8ClampedArray(mask.w * mask.h)
            if (mask.alpha) base.set(mask.alpha)
            else for (let i = 0; i < base.length; i += 1) base[i] = mask.bits[i] ? 255 : 0
            return op.choke ? chokeAlpha(base, mask.w, mask.h, op.choke) : base
          }
        }
      }
    }
    if (!alpha) return pending ? 'pending' : null
    const slot = slotOf(slots, `~matte:${op.nodeId}`, alpha.w, alpha.h)
    if (!slot) return null
    if (slot.sig !== alpha.sig) {
      const values = alpha.make()
      const data = slot.ctx.createImageData(alpha.w, alpha.h)
      for (let i = 0, j = 0; i < values.length; i += 1, j += 4) {
        data.data[j] = 255
        data.data[j + 1] = 255
        data.data[j + 2] = 255
        data.data[j + 3] = values[i] as number
      }
      slot.ctx.putImageData(data, 0, 0)
      slot.sig = alpha.sig
    }
    return { canvas: slot.canvas, rect: alpha.rect }
  }

  /** 区域四边形的路径（像素） */
  const quadPath = (q: readonly number[], dx = 0, dy = 0): Path2D => {
    const path = new Path2D()
    path.moveTo((q[0] as number) - dx, (q[1] as number) - dy)
    for (let i = 1; i < 4; i += 1) path.lineTo((q[i * 2] as number) - dx, (q[i * 2 + 1] as number) - dy)
    path.closePath()
    return path
  }

  /** 平面跟踪区域的遮罩（白色，按羽化软边），画在 box 那么大的画布上（box 在来源图像素里） */
  const quadMask = (key: string, box: Rect, q: readonly number[], feather: number): Slot | null => {
    const slot = slotOf(slots, key, box.w, box.h)
    if (!slot) return null
    const ctx = slot.ctx
    ctx.clearRect(0, 0, box.w, box.h)
    ctx.fillStyle = '#ffffff'
    if (feather > 0.5) ctx.filter = `blur(${(feather / 2).toFixed(2)}px)`
    ctx.fill(quadPath(q, box.x, box.y))
    ctx.filter = 'none'
    slot.sig = ''
    return slot
  }

  /** 区域外框（多留 pad 像素给羽化 / 模糊的尾巴），夹在图里面；区域整个在图外返回 null */
  const quadBox = (q: readonly number[], pad: number, W: number, H: number): Rect | null => {
    const xs = [q[0], q[2], q[4], q[6]] as number[]
    const ys = [q[1], q[3], q[5], q[7]] as number[]
    const x0 = Math.max(0, Math.floor(Math.min(...xs) - pad))
    const y0 = Math.max(0, Math.floor(Math.min(...ys) - pad))
    const x1 = Math.min(W, Math.ceil(Math.max(...xs) + pad))
    const y1 = Math.min(H, Math.ceil(Math.max(...ys) + pad))
    return x1 - x0 >= 1 && y1 - y0 >= 1 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null
  }

  /** 2D 平面跟踪：底图（被跟踪的素材）+ 区域里贴图 / 打码 / 模糊，或者只出贴图、只出区域形状 */
  const paintPlanar = (op: PlanarOp): HTMLCanvasElement | null => {
    const base = paint(op.footage)
    if (!base) return null
    const W = base.width
    const H = base.height
    const rect = footageRect(op.footage) ?? { x: 0, y: 0, w: W, h: H }
    const layer = op.footageInput ? inputs.get(op.footageInput) : undefined
    const srcTime = typeof layer?.srcTime === 'number' ? layer.srcTime : null
    const assetId = layer?.assetId ?? null
    // 图片不会动：区域就是框的那四个角（四角贴图）
    const motion = planarMotionAt(op.region, layer?.still ? '' : op.track, op.trackAsset, srcTime, assetId, op.smooth)
    const norm = motion.quad && Math.abs(op.expand - 1) > 1e-6 ? scaleQuad(motion.quad, op.expand) : motion.quad
    const q = norm ? norm.map((v, i) => (i % 2 === 0 ? rect.x + v * rect.w : rect.y + v * rect.h)) : null
    footage.set(op.nodeId, { width: W, height: H, rect, srcTime, assetId, quad: q, state: motion.state })
    const slot = slotOf(slots, op.nodeId, W, H)
    if (!slot) return null
    const ctx = slot.ctx
    ctx.clearRect(0, 0, W, H)
    if (op.apply === 'over' || op.apply === 'mosaic' || op.apply === 'blur') ctx.drawImage(base, 0, 0)
    if (!q || op.opacity <= 0.001) return slot.canvas
    const xs = [q[0], q[2], q[4], q[6]] as number[]
    const ys = [q[1], q[3], q[5], q[7]] as number[]
    const short = Math.max(1, Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)))
    if (op.apply === 'matte') {
      const box = quadBox(q, op.feather + 2, W, H)
      const mask = box ? quadMask(`~planarmask:${op.nodeId}`, box, q, op.feather) : null
      if (box && mask) {
        ctx.globalAlpha = op.opacity
        ctx.drawImage(mask.canvas, box.x, box.y)
        resetCtx(ctx)
      }
      return slot.canvas
    }
    if (op.apply === 'mosaic' || op.apply === 'blur') {
      const box = quadBox(q, op.feather + (op.apply === 'blur' ? op.blur * 2 : 0) + 2, W, H)
      if (!box) return slot.canvas
      const fx = slotOf(slots, `~planarfx:${op.nodeId}`, box.w, box.h)
      const mask = quadMask(`~planarmask:${op.nodeId}`, box, q, op.feather)
      if (!fx || !mask) return slot.canvas
      fx.ctx.clearRect(0, 0, box.w, box.h)
      if (op.apply === 'mosaic') {
        const cell = Math.max(2, op.mosaic)
        const sw = Math.max(1, Math.round(box.w / cell))
        const sh = Math.max(1, Math.round(box.h / cell))
        const small = slotOf(slots, `~planarsmall:${op.nodeId}`, sw, sh)
        if (!small) return slot.canvas
        small.ctx.clearRect(0, 0, sw, sh)
        small.ctx.drawImage(base, box.x, box.y, box.w, box.h, 0, 0, sw, sh)
        fx.ctx.imageSmoothingEnabled = false
        fx.ctx.drawImage(small.canvas, 0, 0, sw, sh, 0, 0, box.w, box.h)
        fx.ctx.imageSmoothingEnabled = true
      } else {
        fx.ctx.filter = `blur(${op.blur.toFixed(2)}px)`
        fx.ctx.drawImage(base, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h)
        fx.ctx.filter = 'none'
      }
      fx.ctx.globalCompositeOperation = 'destination-in'
      fx.ctx.drawImage(mask.canvas, 0, 0)
      resetCtx(fx.ctx)
      fx.sig = ''
      ctx.globalAlpha = op.opacity
      ctx.drawImage(fx.canvas, box.x, box.y)
      resetCtx(ctx)
      return slot.canvas
    }
    // 贴图：贴图口的图按「单位正方形 → 区域四边形」钉上去（Canvas 2D 分三角形近似透视，和剪辑页平面跟踪的贴图一样）
    const pic = paint(op.pin)
    if (!pic || pic.width <= 0 || pic.height <= 0) return slot.canvas
    const box = quadBox(q, op.feather + 2, W, H)
    if (!box) return slot.canvas
    const layerSlot = slotOf(slots, `~planarpin:${op.nodeId}`, box.w, box.h)
    if (!layerSlot) return slot.canvas
    const lctx = layerSlot.ctx
    lctx.clearRect(0, 0, box.w, box.h)
    const local = q.map((v, i) => v - (i % 2 === 0 ? box.x : box.y))
    const quadW = (Math.hypot((q[2] as number) - (q[0] as number), (q[3] as number) - (q[1] as number)) + Math.hypot((q[4] as number) - (q[6] as number), (q[5] as number) - (q[7] as number))) / 2
    const quadH = (Math.hypot((q[6] as number) - (q[0] as number), (q[7] as number) - (q[1] as number)) + Math.hypot((q[4] as number) - (q[2] as number), (q[5] as number) - (q[3] as number))) / 2
    const aspectImg = pic.width / pic.height
    const aspectQuad = Math.max(1e-6, quadW) / Math.max(1e-6, quadH)
    let src = { x: 0, y: 0, w: pic.width, h: pic.height }
    let dst = { u0: 0, v0: 0, u1: 1, v1: 1 }
    if (op.fit === 'contain') {
      if (aspectImg > aspectQuad) {
        const k = aspectQuad / aspectImg
        dst = { u0: 0, v0: (1 - k) / 2, u1: 1, v1: (1 + k) / 2 }
      } else {
        const k = aspectImg / aspectQuad
        dst = { u0: (1 - k) / 2, v0: 0, u1: (1 + k) / 2, v1: 1 }
      }
    } else if (op.fit === 'cover') {
      if (aspectImg > aspectQuad) {
        const w = pic.height * aspectQuad
        src = { x: (pic.width - w) / 2, y: 0, w, h: pic.height }
      } else {
        const h = pic.width / aspectQuad
        src = { x: 0, y: (pic.height - h) / 2, w: pic.width, h }
      }
    }
    lctx.imageSmoothingEnabled = true
    lctx.imageSmoothingQuality = 'high'
    pinImage(lctx, { image: pic, width: pic.width, height: pic.height }, local, src, dst)
    if (op.feather > 0.5) {
      const mask = quadMask(`~planarmask:${op.nodeId}`, box, q, Math.min(op.feather, short / 2))
      if (mask) {
        lctx.globalCompositeOperation = 'destination-in'
        lctx.drawImage(mask.canvas, 0, 0)
        resetCtx(lctx)
      }
    }
    layerSlot.sig = ''
    ctx.globalAlpha = op.opacity
    ctx.drawImage(layerSlot.canvas, box.x, box.y)
    resetCtx(ctx)
    return slot.canvas
  }

  const paintOp = (op: ImageOp): HTMLCanvasElement | null => {
    switch (op.kind) {
      case 'matte': {
        const source = paint(op.source)
        if (!source) return null
        const W = source.width
        const H = source.height
        const rect = footageRect(op.source)
        const layer = op.footage ? inputs.get(op.footage) : undefined
        if (rect) footage.set(op.nodeId, { width: W, height: H, rect, srcTime: typeof layer?.srcTime === 'number' ? layer.srcTime : null, assetId: layer?.assetId ?? null })
        const cover = matteCoverage(op)
        // 逐帧遮罩还在读：这一帧先不出（读完引擎重画；导出时已经等它读完）
        if (cover === 'pending') return null
        // 没有遮罩（超出抠过的范围、素材换了）或者不是从素材来的图：原样透过去
        if (!cover || !rect) return source
        const [x0, y0, x1, y1] = cover.rect
        const dx = rect.x + x0 * rect.w
        const dy = rect.y + y0 * rect.h
        const dw = Math.max(1, (x1 - x0) * rect.w)
        const dh = Math.max(1, (y1 - y0) * rect.h)
        // 留下的地方（白色，alpha = 留下多少）
        const keep = slotOf(slots, `~mattekeep:${op.nodeId}`, W, H)
        const out = slotOf(slots, op.nodeId, W, H)
        if (!keep || !out) return null
        const kctx = keep.ctx
        kctx.clearRect(0, 0, W, H)
        if (op.invert) {
          kctx.fillStyle = '#ffffff'
          kctx.fillRect(0, 0, W, H)
          kctx.globalCompositeOperation = 'destination-out'
        }
        kctx.imageSmoothingEnabled = true
        kctx.imageSmoothingQuality = 'high'
        if (op.soften >= 0.25) {
          // 羽化：边上的像素先往外延一圈再模糊，主体贴着画面边（口播的下半身）时那条边不会被模糊得发虚
          const sx = cover.canvas.width / dw
          const sy = cover.canvas.height / dh
          const q = Math.ceil(op.soften * Math.max(sx, sy) * 2.5) + 1
          const wide = slotOf(slots, `~matteext:${op.nodeId}`, cover.canvas.width + q * 2, cover.canvas.height + q * 2)
          if (wide) {
            wide.ctx.clearRect(0, 0, wide.canvas.width, wide.canvas.height)
            extendEdges(wide.ctx, cover.canvas, q)
            wide.sig = ''
            kctx.filter = `blur(${op.soften.toFixed(2)}px)`
            kctx.drawImage(wide.canvas, dx - q / sx, dy - q / sy, dw + (q * 2) / sx, dh + (q * 2) / sy)
            kctx.filter = 'none'
          }
        } else {
          kctx.drawImage(cover.canvas, dx, dy, dw, dh)
        }
        resetCtx(kctx)
        keep.sig = ''
        const ctx = out.ctx
        ctx.clearRect(0, 0, W, H)
        if (op.view) {
          // 只看遮罩：黑底，白 = 留下
          ctx.fillStyle = '#000000'
          ctx.fillRect(0, 0, W, H)
          ctx.drawImage(keep.canvas, 0, 0)
        } else {
          ctx.drawImage(source, 0, 0)
          ctx.globalCompositeOperation = 'destination-in'
          ctx.drawImage(keep.canvas, 0, 0)
          resetCtx(ctx)
        }
        out.sig = ''
        return out.canvas
      }
      case 'planar':
        return paintPlanar(op)
      case 'input': {
        const layer = inputs.get(op.nodeId)
        if (!layer) return null
        const r = layer.rect
        if (op.fit !== 'media' || !r || (r.w === layer.canvas.width && r.h === layer.canvas.height)) return layer.canvas
        const slot = slotOf(slots, op.nodeId, r.w, r.h)
        if (!slot) return null
        slot.ctx.clearRect(0, 0, r.w, r.h)
        slot.ctx.drawImage(layer.canvas, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h)
        return slot.canvas
      }
      case 'solid': {
        const slot = slotOf(slots, op.nodeId, op.width, op.height)
        if (!slot) return null
        const sig = `${op.mode}|${op.colorA}|${op.colorB}|${op.angle}`
        if (slot.sig !== sig) {
          paintSolid(slot.ctx, op)
          slot.sig = sig
        }
        return slot.canvas
      }
      case 'text': {
        const style = op.style
        if (!style.text.trim()) return null
        // 内置字体注册完之前画的是回退字体：签名带上「注册完没有」，注册完自动重画
        const sig = `${JSON.stringify(style)}|${fonts ? 1 : 0}`
        const cached = slots.get(op.nodeId)
        if (cached && cached.sig === sig) {
          cached.used = true
          return cached.canvas
        }
        const layout = layoutText(style)
        if (!layout) return null
        const slot = slotOf(slots, op.nodeId, layout.width, layout.height, true)
        if (!slot) return null
        drawText(slot.ctx, style, layout)
        slot.sig = sig
        return slot.canvas
      }
      case 'scienceBoard': {
        const slot = slotOf(slots, op.nodeId, op.width, op.height)
        if (!slot) return null
        const sig = JSON.stringify(op.board) + (fonts ? '1' : '0')
        if (slot.sig !== sig) {
          drawScienceBoard(slot.ctx, op.board)
          slot.sig = sig
        }
        return slot.canvas
      }
      case 'toonCard': {
        const card = op.card
        const sig = `${JSON.stringify(card)}|${fonts ? 1 : 0}`
        const cached = slots.get(op.nodeId)
        if (cached && cached.sig === sig) {
          cached.used = true
          return cached.canvas
        }
        const box = toonCardSize(card)
        if (!box) return null
        const slot = slotOf(slots, op.nodeId, box.width, box.height)
        if (!slot) return null
        slot.ctx.clearRect(0, 0, slot.canvas.width, slot.canvas.height)
        drawToonCard(slot.ctx, card)
        slot.sig = sig
        return slot.canvas
      }
      case 'render3d': {
        const slot = slotOf(slots, op.nodeId, width, height)
        if (!slot) return null
        const planeImages = new Map<string, HTMLCanvasElement>()
        const shadowImages = new Map<string, HTMLCanvasElement>()
        const planes = flattenPlanes(op.scene.objects)
        for (const plane of planes) {
          const image = paint(plane.image)
          if (!image) continue
          planeImages.set(plane.image.nodeId, image)
          const key = shadowKeyOf(plane)
          if (!key || !plane.shadow || shadowImages.has(key)) continue
          const shadow = paintShadow(slots, key, image, plane.radius, plane.shadow.blur)
          if (!shadow) continue
          shadowImages.set(key, shadow)
          images.set(`~shadow:${key}`, shadow)
        }
        // 模型的纹理接了节点图里的画（素材、文字、纯色…）：先画好，交给 3D 当贴图
        for (const source of textureImagesOf(op.scene.objects)) {
          const image = paint(source)
          if (image) planeImages.set(source.nodeId, image)
        }
        const renderKey = scene3dRenderKey(clipKey, op.nodeId)
        liveScenes.add(renderKey)
        if (!renderScene3d(renderKey, op.scene, planeImages, shadowImages, width, height, slot.ctx)) {
          ok = false
          // 3D 渲染不可用：按 2D 平铺兜底（导出时引擎直接报错，不会悄悄导出这个）
          slot.ctx.clearRect(0, 0, width, height)
          for (const plane of [...planes].sort((a, b) => followRank(a.followCamera) - followRank(b.followCamera) || a.seq - b.seq)) {
            const image = planeImages.get(plane.image.nodeId)
            if (image) slot.ctx.drawImage(image, Math.round((width - image.width) / 2), Math.round((height - image.height) / 2))
          }
        }
        return slot.canvas
      }
      case 'merge2d': {
        const base = paint(op.base)
        const top = paint(op.top)
        if (!base && !top) return null
        const slot = slotOf(slots, op.nodeId, width, height)
        if (!slot) return null
        const ctx = slot.ctx
        ctx.clearRect(0, 0, width, height)
        if (base) ctx.drawImage(base, Math.round((width - base.width) / 2), Math.round((height - base.height) / 2))
        if (top) drawLayer(ctx, top, width, height, op)
        return slot.canvas
      }
      case 'layers2d': {
        // 先画最下面那层，图层 1 最后画（盖在最上面）；每层按自己的混合模式叠在下面已经画好的上面
        const shown = op.layers.filter((layer) => layer.visible)
        const pictures = shown.map((layer) => paint(layer.image))
        if (!pictures.some(Boolean)) return null
        const slot = slotOf(slots, op.nodeId, width, height)
        if (!slot) return null
        const ctx = slot.ctx
        ctx.clearRect(0, 0, width, height)
        for (let i = shown.length - 1; i >= 0; i -= 1) {
          const picture = pictures[i]
          const layer = shown[i]
          if (picture && layer) drawLayer(ctx, picture, width, height, layer)
        }
        return slot.canvas
      }
      case 'blur': {
        const source = paint(op.source)
        if (!source) return null
        if (op.radius < 0.25) return source
        const p = Math.ceil(op.radius * 2.5) + 1
        const filter = `blur(${op.radius.toFixed(3)}px)`
        if (op.edge === 'extend') {
          const wide = slotOf(slots, `~extend:${op.nodeId}`, source.width + p * 2, source.height + p * 2)
          const slot = slotOf(slots, op.nodeId, source.width, source.height)
          if (!wide || !slot) return null
          wide.ctx.clearRect(0, 0, wide.canvas.width, wide.canvas.height)
          extendEdges(wide.ctx, source, p)
          slot.ctx.clearRect(0, 0, source.width, source.height)
          slot.ctx.filter = filter
          slot.ctx.drawImage(wide.canvas, -p, -p)
          slot.ctx.filter = 'none'
          return slot.canvas
        }
        const slot = slotOf(slots, op.nodeId, source.width + p * 2, source.height + p * 2)
        if (!slot) return null
        slot.ctx.clearRect(0, 0, slot.canvas.width, slot.canvas.height)
        slot.ctx.filter = filter
        slot.ctx.drawImage(source, p, p)
        slot.ctx.filter = 'none'
        return slot.canvas
      }
      case 'key': {
        const source = paint(op.source)
        if (!source) return null
        const slot = slotOf(slots, op.nodeId, source.width, source.height)
        if (!slot) return null
        if (!keyImage(op, source, slot.ctx)) {
          // WebGL 不可用：原样透过去（导出时引擎会因为渲染3D 不可用直接报错，不会悄悄导出这个）
          ok = false
          slot.ctx.clearRect(0, 0, source.width, source.height)
          slot.ctx.drawImage(source, 0, 0)
        }
        return slot.canvas
      }
      case 'color': {
        const source = paint(op.source)
        if (!source) return null
        if (op.brightness === 100 && op.contrast === 100 && op.saturation === 100 && op.hue === 0) return source
        const slot = slotOf(slots, op.nodeId, source.width, source.height)
        if (!slot) return null
        slot.ctx.clearRect(0, 0, source.width, source.height)
        slot.ctx.filter = `brightness(${op.brightness}%) contrast(${op.contrast}%) saturate(${op.saturation}%) hue-rotate(${op.hue}deg)`
        slot.ctx.drawImage(source, 0, 0)
        slot.ctx.filter = 'none'
        return slot.canvas
      }
      case 'mask': {
        const source = op.source ? paint(op.source) : null
        if (op.source && !source) return null
        // 钢笔还没画好（一条闭合的路径都没有）：原样透过去
        if (!op.shape && !op.matte) return source
        // 没接图：出遮罩本身，工程画面那么大
        const w = source ? source.width : width
        const h = source ? source.height : height
        const coverage = coverageOf(op, w, h)
        // 遮罩口的图这一帧没出来：当成什么都没遮住（里面那块没有，外面那块是整张）
        if (!coverage) return op.invert ? source : null
        const slot = slotOf(slots, op.nodeId, w, h)
        if (!slot) return null
        const ctx = slot.ctx
        ctx.clearRect(0, 0, w, h)
        if (op.view) {
          ctx.fillStyle = '#000000'
          ctx.fillRect(0, 0, w, h)
          ctx.drawImage(coverage, 0, 0)
        } else if (source) {
          ctx.drawImage(source, 0, 0)
          ctx.globalCompositeOperation = 'destination-in'
          ctx.drawImage(coverage, 0, 0)
          ctx.globalCompositeOperation = 'source-over'
        } else {
          ctx.drawImage(coverage, 0, 0)
        }
        return slot.canvas
      }
    }
  }

  /** 每个图像节点一帧只画一次（几个平面共用一张图、一个文字接了两处都一样） */
  const paint = (op: ImageOp | null): HTMLCanvasElement | null => {
    if (!op) return null
    if (painted.has(op.nodeId)) return painted.get(op.nodeId) ?? null
    painted.set(op.nodeId, null)
    let canvas: HTMLCanvasElement | null = null
    try {
      canvas = paintOp(op)
    } catch (error) {
      previewLog.error('scene3d', '3D合成里有一个图像节点没画出来', error, { 节点: op.nodeId, 类型: op.kind })
    }
    painted.set(op.nodeId, canvas)
    if (canvas) images.set(op.nodeId, canvas)
    return canvas
  }

  const root = paint(frame.root)
  out.clearRect(0, 0, out.canvas.width, out.canvas.height)
  if (root) out.drawImage(root, Math.round((width - root.width) / 2), Math.round((height - root.height) / 2))
  for (const [id, slot] of [...slots]) {
    if (slot.used) continue
    // 不等垃圾回收：尺寸归零马上放掉显存
    slot.canvas.width = 0
    slot.canvas.height = 0
    slots.delete(id)
  }
  pruneScene3dScenes(clipKey, liveScenes)
  return { ok, images, footage }
}

/** 片段被删 / 子引擎被清时调：放掉这个片段的画布池和它所有渲染3D 的 three 场景 */
export function disposeScene3dOutput(clipKey: string): void {
  const pool = pools.get(clipKey)
  if (pool) {
    for (const slot of pool.values()) {
      slot.canvas.width = 0
      slot.canvas.height = 0
    }
    pools.delete(clipKey)
  }
  disposeScene3dKey(clipKey)
}
