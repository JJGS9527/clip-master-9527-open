import { strParam, type MotionValues } from './motionParams'
import { previewLog } from './previewLog'

export type MotionImageResolver = (filePath: string) => string

/** 一块能画的画面：图片、视频帧、离屏画布都行 */
export type MotionPicture = { image: CanvasImageSource; width: number; height: number }

const IMAGE_KEYS = ['img', 'img2', 'img3', 'img4', 'img5', 'img6'] as const

/**
 * 素材位里填的不是路径，是「轨道上哪段片段」：`kb-material:片段id`。
 * 引擎在合成前把这一帧那段片段的画面放进 `setLivePictures`，画的时候按它取。
 */
const MATERIAL_PREFIX = 'kb-material:'

export function materialToken(clipId: string): string {
  return MATERIAL_PREFIX + clipId
}

export function isMaterialToken(value: string): boolean {
  return value.startsWith(MATERIAL_PREFIX)
}

/**
 * 这一帧现成的画面，引擎每帧合成前重设：素材位收来的轨道素材（键是 materialToken），
 * 以及参数里直接写了路径、引擎已经解好的图片（键是路径 —— 导出时引擎会等这些图解码完）。
 */
let live: ReadonlyMap<string, MotionPicture> = new Map()

export function setLivePictures(next: ReadonlyMap<string, MotionPicture>): void {
  live = next
}

export function livePicture(key: string): MotionPicture | null {
  return key ? live.get(key) ?? null : null
}

let resolver: MotionImageResolver | null = null
const cache = new Map<string, HTMLImageElement>()
const loading = new Set<string>()
const listeners = new Set<() => void>()
let photoValues: MotionValues = {}
let photoCursor = 0

export function setMotionImageResolver(next: MotionImageResolver | null): void {
  resolver = next
  previewLog.info('motion', next ? '已设置花字图片路径解析器' : '已清除花字图片路径解析器')
}

export function onMotionImagesChanged(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function beginPhotoPass(values: MotionValues): void {
  photoValues = values
  photoCursor = 0
}

export function takePhotoPath(): string {
  const key = IMAGE_KEYS[Math.min(photoCursor, IMAGE_KEYS.length - 1)]
  photoCursor += 1
  return strParam(photoValues, key).trim()
}

function notify(): void {
  for (const listener of listeners) listener()
}

/** 别处自己加载的图到了（比如面板缩略图用的预览图）：让订阅了 onMotionImagesChanged 的地方补画一次 */
export function notifyMotionImagesChanged(): void {
  notify()
}

export function getMotionImage(path: string): HTMLImageElement | null {
  if (!path || typeof Image === 'undefined') return null
  if (!resolver) {
    // 没装 resolver → 所有花字里的自选图片都画成占位块，用户以为「图没选上」
    previewLog.warnOnce(
      'motion-image-no-resolver',
      'motion',
      '没有设置图片路径解析器，花字里的自选图片全部显示为占位块'
    )
    return null
  }
  const hit = cache.get(path)
  if (hit?.complete && hit.naturalWidth > 0) return hit
  if (loading.has(path)) return hit?.complete && hit.naturalWidth > 0 ? hit : null
  loading.add(path)
  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.onload = () => {
    loading.delete(path)
    previewLog.debug('motion', '花字图片已加载', {
      path,
      尺寸: `${image.naturalWidth}x${image.naturalHeight}`
    })
    notify()
  }
  image.onerror = () => {
    loading.delete(path)
    cache.delete(path)
    // 图片加载失败 → 该位置画成占位块。逐帧会重试，所以只警告一次。
    previewLog.warnOnce(`motion-image-fail:${path}`, 'motion', '花字图片加载失败，该位置显示占位块', {
      path
    })
    previewLog.count('motion.imageFailed')
  }
  image.src = resolver(path)
  cache.set(path, image)
  return image.complete && image.naturalWidth > 0 ? image : null
}

function placeholder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  bw: number,
  bh: number,
  tone: number
): void {
  const g = ctx.createLinearGradient(x, y, x + bw, y + bh)
  g.addColorStop(0, `hsl(${tone} 42% 38%)`)
  g.addColorStop(1, `hsl(${tone} 36% 16%)`)
  ctx.fillStyle = g
  ctx.fillRect(x, y, bw, bh)
  ctx.fillStyle = 'rgba(255,255,255,0.22)'
  ctx.beginPath()
  ctx.arc(x + bw * 0.5, y + bh * 0.36, Math.min(bw, bh) * 0.16, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(x + bw * 0.5, y + bh * 0.88, bw * 0.28, bh * 0.28, 0, 0, Math.PI * 2)
  ctx.fill()
}

/** 图片位要画的画面：先看这一帧现成的（轨道素材 / 引擎解好的图），再按路径懒加载 */
let inspectionPicture: MotionPicture | undefined
export function withMotionImageProbe<T>(canvas:HTMLCanvasElement, paint:()=>T):T {
  const previous=inspectionPicture
  inspectionPicture={image:canvas,width:canvas.width,height:canvas.height}
  try {return paint()} finally {inspectionPicture=previous}
}

export function motionPicture(path: string): MotionPicture | null {
  if (inspectionPicture && path) return inspectionPicture
  const hit = livePicture(path)
  if (hit) return hit
  // 素材片段这一帧不在（比如视频素材已经播完）：不能拿 kb-material: 当路径去加载
  if (!path || isMaterialToken(path)) return null
  const image = getMotionImage(path)
  return image ? { image, width: image.naturalWidth, height: image.naturalHeight } : null
}

function cover(
  ctx: CanvasRenderingContext2D,
  pic: MotionPicture,
  x: number,
  y: number,
  bw: number,
  bh: number,
  // 裁切时保留哪一段：0 顶部、0.5 居中（默认）、1 底部。网页截图要留顶部（标题在最上面）
  focusY = 0.5
): void {
  const scale = Math.max(bw / Math.max(1, pic.width), bh / Math.max(1, pic.height))
  const dw = pic.width * scale
  const dh = pic.height * scale
  ctx.drawImage(pic.image, x + (bw - dw) / 2, y + (bh - dh) * Math.min(1, Math.max(0, focusY)), dw, dh)
}

export function drawPhotoCover(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  bw: number,
  bh: number,
  tone = 210,
  path = takePhotoPath(),
  focusY = 0.5
): void {
  const pic = motionPicture(path)
  if (pic) cover(ctx, pic, x, y, bw, bh, focusY)
  else placeholder(ctx, x, y, bw, bh, tone)
}

/**
 * 画一块图片（按短边 cover 裁切 + 圆角）。
 *
 * radius 默认按图块短边取比例，不设绝对上限。
 * 原来是 `Math.min(8, bw * 0.08, bh * 0.08)`：那个 8 是裸像素上限，图块只要
 * 超过 100px 宽就被它钉死 —— 1080p 导出的圆角是 8px，4K 导出还是 8px，
 * 相对画幅细了一半，看上去就是直角。而这是全部 113 个图文版式共用的入口。
 * 0.028 这个系数取的是「1080p 典型图块（短边约 300px）下仍然是 8px 左右」，
 * 所以 1080p 的观感不变，高低分辨率跟着一起缩。
 */
export function drawPhotoFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  bw: number,
  bh: number,
  tone = 210,
  path = takePhotoPath(),
  radius = Math.min(bw, bh) * 0.028,
  focusY = 0.5
): void {
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + bw, y, x + bw, y + bh, radius)
  ctx.arcTo(x + bw, y + bh, x, y + bh, radius)
  ctx.arcTo(x, y + bh, x, y, radius)
  ctx.arcTo(x, y, x + bw, y, radius)
  ctx.closePath()
  ctx.clip()
  drawPhotoCover(ctx, x, y, bw, bh, tone, path, focusY)
  ctx.restore()
}

export function imageSlotCount(count: number): number {
  return Math.max(0, Math.min(6, Math.round(count)))
}
