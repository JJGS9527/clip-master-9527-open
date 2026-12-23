import { SOLO_TRACK_HEIGHT, type Asset, type AssetKind } from '@kb/project-schema'
import { previewLog } from '@kb/preview-engine'
import { uiWarn } from './uiLog'

/**
 * 拖到时间线上时那个跟着光标走的预览有多高。
 *
 * 取的是**片段**的高度，不是轨道行高。轨道行高是 SOLO_TRACK_HEIGHT（56），但片段并不铺满：
 * `.clip` 在 styles.css 里写的是 `top: 6px; bottom: 6px`，所以眼睛看到的那一条是 44px。
 * 原来这里直接用了 SOLO_TRACK_HEIGHT，于是预览比松手后真正出现的片段高一圈 ——
 * 而 56 正好等于折叠混合轨的行高，所以看起来像是「按折叠轨道的高度画的」。
 */
export const CLIP_DRAG_H = SOLO_TRACK_HEIGHT - 12
/** 预览宽度：按片段高度换算成 16:9，够看出拖的是什么，又不至于糊住落点 */
export const CLIP_DRAG_W = Math.round((CLIP_DRAG_H * 16) / 9)
/** 转场预览：转场是压在剪切点上的一个小条（见 .tl-trans），按它的尺寸来，别画成一整条片段 */
export const TRANS_DRAG_W = 56
export const TRANS_DRAG_H = 17

const AUDIO_DECODE_LIMIT = 12 * 1024 * 1024
const bitmapCache = new Map<string, ImageBitmap>()
const inflight = new Map<string, Promise<ImageBitmap | null>>()

function cacheKey(asset: Asset): string {
  return `${asset.id}:${asset.path}:${asset.kind}` + (asset.kind === 'subtitle' ? ':' + asset.name : '')
}

function mediaUrl(asset: Asset): string {
  return window.desktop.toMediaUrl(asset.proxyPath ?? asset.path)
}

function fillThumb(ctx: CanvasRenderingContext2D, color: string): void {
  ctx.fillStyle = color
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
}

function paintCover(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sourceW: number,
  sourceH: number
): void {
  const { width, height } = ctx.canvas
  fillThumb(ctx, '#14161a')
  if (sourceW <= 0 || sourceH <= 0) return
  // 等比缩放完整显示（contain），不拉伸也不裁切
  const scale = Math.min(width / sourceW, height / sourceH)
  const w = sourceW * scale
  const h = sourceH * scale
  ctx.drawImage(source, (width - w) / 2, (height - h) / 2, w, h)
}

function paintLabel(ctx: CanvasRenderingContext2D, text: string, color: string): void {
  const { width, height } = ctx.canvas
  ctx.fillStyle = color
  ctx.font = `${Math.max(10, Math.round(height * 0.22))}px sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, width / 2, height / 2, width - 8)
}

export function paintKindFallback(ctx: CanvasRenderingContext2D, kind: AssetKind): void {
  if (kind === 'audio') {
    paintStylizedWave(ctx, '#16a34a')
    return
  }
  if (kind === 'subtitle') {
    fillThumb(ctx, '#0c4a6e')
    paintLabel(ctx, '字幕', '#7dd3fc')
    return
  }
  if (kind === 'image') {
    fillThumb(ctx, '#1c1917')
    paintLabel(ctx, '图像', '#a8a29e')
    return
  }
  if (kind === 'compound') {
    paintCompoundBadge(ctx)
    return
  }
  fillThumb(ctx, '#1a1a1c')
  paintLabel(ctx, kind === 'video' ? '视频' : '素材', '#8b8b8b')
}

/** 复合片段：画几层叠起来的“胶片”示意，和普通素材区分开。 */
function paintCompoundBadge(ctx: CanvasRenderingContext2D): void {
  const { width, height } = ctx.canvas
  fillThumb(ctx, '#0f172a')
  const boxW = width * 0.52
  const boxH = height * 0.4
  const steps = 3
  for (let i = steps - 1; i >= 0; i -= 1) {
    const offset = i * Math.min(width, height) * 0.07
    ctx.fillStyle = i === 0 ? 'rgba(56, 189, 248, 0.9)' : `rgba(56, 189, 248, ${0.24 + i * 0.06})`
    ctx.fillRect((width - boxW) / 2 - offset, (height - boxH) / 2 + offset, boxW, boxH)
  }
  ctx.fillStyle = '#0f172a'
  ctx.font = `700 ${Math.max(9, Math.round(height * 0.16))}px sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('复合', width / 2, height / 2, boxW - 6)
}

function paintStylizedWave(ctx: CanvasRenderingContext2D, color: string): void {
  const { width, height } = ctx.canvas
  fillThumb(ctx, '#102012')
  ctx.fillStyle = color
  const mid = height / 2
  const bars = Math.max(16, Math.floor(width / 6))
  const gap = width / bars
  for (let i = 0; i < bars; i += 1) {
    const n = Math.abs(Math.sin(i * 0.55) * 0.55 + Math.sin(i * 1.7) * 0.25) + 0.12
    const h = n * height * 0.72
    ctx.globalAlpha = 0.85
    ctx.fillRect(i * gap + 1, mid - h / 2, Math.max(2, gap - 2), h)
  }
  ctx.globalAlpha = 1
}

function paintWaveform(ctx: CanvasRenderingContext2D, buffer: AudioBuffer): void {
  const { width, height } = ctx.canvas
  fillThumb(ctx, '#102012')
  const data = buffer.getChannelData(0)
  ctx.strokeStyle = '#4ade80'
  ctx.lineWidth = Math.max(1, height / 48)
  ctx.beginPath()
  const step = Math.max(1, Math.floor(data.length / width))
  for (let x = 0; x < width; x += 1) {
    let min = 1
    let max = -1
    const start = x * step
    for (let i = 0; i < step; i += 1) {
      const v = data[Math.min(data.length - 1, start + i)] ?? 0
      if (v < min) min = v
      if (v > max) max = v
    }
    const y0 = height / 2 - max * height * 0.42
    const y1 = height / 2 - min * height * 0.42
    ctx.moveTo(x, y0)
    ctx.lineTo(x, y1)
  }
  ctx.stroke()
}

function paintSubtitleLines(ctx: CanvasRenderingContext2D, lines: string[]): void {
  const { width, height } = ctx.canvas
  fillThumb(ctx, '#0c4a6e')
  ctx.fillStyle = 'rgba(2, 132, 199, 0.55)'
  const barH = Math.round(height * 0.62)
  ctx.fillRect(0, height - barH, width, barH)
  ctx.fillStyle = '#f8fafc'
  ctx.font = `600 ${Math.max(9, Math.round(height * 0.16))}px sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const shown = lines.slice(0, 2)
  const startY = height - barH / 2 - (shown.length > 1 ? height * 0.1 : 0)
  shown.forEach((line, index) => {
    ctx.fillText(line, width / 2, startY + index * height * 0.2, width - 10)
  })
}

function subtitleLines(text: string): string[] {
  const lines: string[] = []
  const cleaned = text.replace(/^\uFEFF/, '')
  for (const match of cleaned.matchAll(/Dialogue:[^,]*(?:,[^,]*){8},(.*)$/gm)) {
    const row = match[1].replace(/\{[^}]*\}/g, '').replace(/\\[Nn]/g, ' ').replace(/<[^>]+>/g, '').trim()
    if (row) lines.push(row)
    if (lines.length >= 3) return lines
  }
  const blocks = cleaned.split(/\r?\n\s*\r?\n/)
  for (const block of blocks) {
    const rows = block.split(/\r?\n/).filter(Boolean)
    for (const row of rows) {
      if (/^\d+$/.test(row) || row.includes('-->') || row.startsWith('WEBVTT') || row.startsWith('NOTE')) continue
      if (row.startsWith('Style:') || row.startsWith('[') || row.startsWith('Dialogue:')) continue
      const textLine = row.replace(/<[^>]+>/g, '').replace(/\{[^}]*\}/g, '').trim()
      if (textLine) lines.push(textLine)
      if (lines.length >= 3) return lines
    }
  }
  return lines
}

async function captureVideoFrame(src: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video')
    const timer = window.setTimeout(() => fail('视频缩略图超时'), 8000)
    const cleanup = (): void => {
      window.clearTimeout(timer)
    }
    const fail = (message: string): void => {
      cleanup()
      video.removeAttribute('src')
      video.load()
      reject(new Error(message))
    }
    video.muted = true
    video.playsInline = true
    video.preload = 'auto'
    video.crossOrigin = 'anonymous'
    const finish = (): void => {
      cleanup()
      if (video.videoWidth <= 0) {
        fail('无画面')
        return
      }
      resolve(video)
    }
    video.onerror = () => {
      fail('无法解码视频')
    }
    video.onloadeddata = () => {
      const duration = Number(video.duration)
      const t = Number.isFinite(duration) && duration > 0.2 ? Math.min(1, duration * 0.08) : 0
      if (t <= 0.02) {
        finish()
        return
      }
      video.currentTime = t
    }
    video.onseeked = finish
    video.src = src
  })
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    const timer = window.setTimeout(() => reject(new Error('图片缩略图超时')), 8000)
    image.crossOrigin = 'anonymous'
    image.onload = () => {
      window.clearTimeout(timer)
      resolve(image)
    }
    image.onerror = () => {
      window.clearTimeout(timer)
      reject(new Error('无法加载图片'))
    }
    image.src = src
  })
}

async function loadWaveform(src: string): Promise<AudioBuffer | null> {
  const res = await fetch(src)
  if (!res.ok) {
    uiWarn('thumb', '读取音频失败，波形缩略图会退化成示意图', { status: res.status })
    return null
  }
  const size = Number(res.headers.get('content-length') ?? 0)
  if (size > AUDIO_DECODE_LIMIT) {
    // 超限时退化成「示意波形」而不是真波形，缩略图看起来对不上音频内容
    previewLog.debug('ui:thumb', '音频超过解码上限，缩略图用示意波形', {
      字节: size,
      上限: AUDIO_DECODE_LIMIT
    })
    return null
  }
  const bytes = await res.arrayBuffer()
  if (bytes.byteLength > AUDIO_DECODE_LIMIT) {
    previewLog.debug('ui:thumb', '音频实际大小超过上限，缩略图用示意波形', { 字节: bytes.byteLength })
    return null
  }
  const context = new AudioContext()
  try {
    return await context.decodeAudioData(bytes.slice(0))
  } finally {
    void context.close()
  }
}

async function bitmapFromCanvas(source: HTMLCanvasElement): Promise<ImageBitmap> {
  return createImageBitmap(source)
}

function fittedSize(aspect: number, base = 320): { w: number; h: number } {
  const ratio = Number.isFinite(aspect) && aspect > 0 ? aspect : 16 / 9
  let w = base
  let h = Math.round(base / ratio)
  if (h > base) {
    h = base
    w = Math.round(base * ratio)
  }
  return { w: Math.max(1, w), h: Math.max(1, h) }
}

async function buildBitmap(asset: Asset): Promise<ImageBitmap | null> {
  const inline = asset.kind === 'subtitle' && asset.path.startsWith('kb-caption:')
  const src = inline ? '' : mediaUrl(asset)
  const aspect = asset.width && asset.height ? asset.width / asset.height : 16 / 9
  const size = fittedSize(aspect)
  const work = document.createElement('canvas')
  work.width = size.w
  work.height = size.h
  const ctx = work.getContext('2d')
  if (!ctx) return null
  if (asset.kind === 'image') {
    const image = await loadImage(src)
    paintCover(ctx, image, image.naturalWidth, image.naturalHeight)
    return bitmapFromCanvas(work)
  }
  if (asset.kind === 'video') {
    const video = await captureVideoFrame(src)
    try {
      paintCover(ctx, video, video.videoWidth, video.videoHeight)
      return bitmapFromCanvas(work)
    } finally {
      video.removeAttribute('src')
      video.load()
    }
  }
  if (asset.kind === 'audio') {
    const buffer = await loadWaveform(src)
    if (buffer) paintWaveform(ctx, buffer)
    else paintStylizedWave(ctx, '#16a34a')
    return bitmapFromCanvas(work)
  }
  if (asset.kind === 'subtitle') {
    if (inline) {
      const paragraphs = asset.name.trim().split(/\r?\n/).filter(Boolean).slice(0, 3)
      if (paragraphs.length) paintSubtitleLines(ctx, paragraphs)
      else paintKindFallback(ctx, 'subtitle')
      return bitmapFromCanvas(work)
    }
    const text = await (await fetch(src)).text()
    const lines = subtitleLines(text)
    if (lines.length) paintSubtitleLines(ctx, lines)
    else paintKindFallback(ctx, 'subtitle')
    return bitmapFromCanvas(work)
  }
  paintKindFallback(ctx, asset.kind)
  return bitmapFromCanvas(work)
}

/**
 * 同时最多生成几张缩略图。
 *
 * 外部资产的「视频 / 动画」页一屏几十张卡片同时进入视野，原来是几十个 <video> 同时解码首帧、
 * 几十张原图同时全尺寸解码，主线程和解码器一起被排满，切到这个页签、滚动的那一下就卡住。
 * 排队之后先进视野的先出图，总耗时差不多，界面不会被一口气堵死。
 */
const BUILD_SLOTS = 4
let buildBusy = 0
const buildWaiting: Array<() => void> = []

async function withBuildSlot<T>(run: () => Promise<T>): Promise<T> {
  if (buildBusy < BUILD_SLOTS) buildBusy += 1
  // 名额在 release 里直接转交给排队的那个，不经过计数，避免被后来者插队
  else await new Promise<void>((resolve) => buildWaiting.push(resolve))
  try {
    return await run()
  } finally {
    const next = buildWaiting.shift()
    if (next) next()
    else buildBusy -= 1
  }
}

export async function loadAssetThumb(asset: Asset): Promise<ImageBitmap | null> {
  const key = cacheKey(asset)
  const hit = bitmapCache.get(key)
  if (hit) {
    previewLog.count('thumb.cacheHit')
    // 挪到最后：trimAssetThumbs 从最早的丢起，常看的那几张留得住
    bitmapCache.delete(key)
    bitmapCache.set(key, hit)
    return hit
  }
  const pending = inflight.get(key)
  if (pending) return pending
  previewLog.count('thumb.build')
  const started = performance.now()
  const task = withBuildSlot(() => buildBitmap(asset))
    .catch(async (error: unknown) => {
      // Editors can switch projects while proxy creation and decoding are still
      // in progress. Retry once, outside the slot, with the original media.
      const picture = asset.kind === 'video' || asset.kind === 'image'
      const transient = error instanceof Error && /超时|无画面|无法解码视频/.test(error.message)
      if (!picture || (!asset.proxyPath && !transient)) throw error
      previewLog.count('thumb.retry')
      if (!asset.proxyPath) await new Promise<void>(done => window.setTimeout(done, 220))
      return withBuildSlot(() => buildBitmap({ ...asset, proxyPath: undefined }))
    })
    .then((bitmap) => {
      if (bitmap) bitmapCache.set(key, bitmap)
      previewLog.record('ui:thumb.build', performance.now() - started, 500)
      if (!bitmap) {
        // 没抛异常但也没产出（拿不到 2d 上下文）
        uiWarn('thumb', '缩略图生成返回空，素材面板会显示占位图', {
          name: asset.name,
          kind: asset.kind
        })
      }
      return bitmap
    })
    .catch((error: unknown) => {
      // 原来是 .catch(() => null)：素材面板一片占位图，为什么全都失败无从得知
      // （常见原因：文件被移动导致 kb-media 404、编码浏览器不支持、超时 8s）
      previewLog.error('ui:thumb', '缩略图生成失败，显示占位图', error, {
        name: asset.name,
        kind: asset.kind,
        path: asset.path,
        proxy: asset.proxyPath
      })
      previewLog.count('thumb.failed')
      return null
    })
    .finally(() => {
      inflight.delete(key)
    })
  inflight.set(key, task)
  return task
}

/**
 * 按 id 前缀给缩略图缓存瘦身：这一类只留最近用过的 keep 张，更早的释放掉。
 * 外部资产窗口用（文件夹里可能成千上万个文件，全缓存着会把内存吃满）；项目素材的缩略图不受影响。
 */
export function trimAssetThumbs(idPrefix: string, keep: number): void {
  const keys = [...bitmapCache.keys()].filter((key) => key.startsWith(idPrefix))
  for (const key of keys.slice(0, Math.max(0, keys.length - keep))) {
    bitmapCache.get(key)?.close()
    bitmapCache.delete(key)
  }
}

export function drawAssetThumb(
  ctx: CanvasRenderingContext2D,
  asset: Asset,
  bitmap: ImageBitmap | null
): void {
  if (bitmap) {
    paintCover(ctx, bitmap, bitmap.width, bitmap.height)
    return
  }
  paintKindFallback(ctx, asset.kind)
}

export type TimelineGhostOptions = {
  /** 面板卡片里的缩略图 canvas（`event.currentTarget.querySelector('canvas')`），有就直接用 */
  thumb?: HTMLCanvasElement | null
  /** 素材类型：没有缩略图时按类型画占位图 */
  kind?: AssetKind
  /** 没有缩略图也没有 kind 时，画「底色 + 文字」。底色取时间线上该类片段的颜色，一眼能对应 */
  label?: string
  color?: string
  width?: number
  height?: number
  /**
   * 光标落在预览的哪儿。
   * - `'start'`（默认）：左边缘对齐光标。放下时片段的**起点**就落在光标这一帧上
   *   （见 Timeline 的 `dropOnTrack` → `frameFromEvent`），所以预览也必须从光标开始，
   *   否则「我指哪儿它从哪儿开始」这件事就是错的。
   * - `'center'`：居中。给转场用 —— 它不落在光标那一帧，而是被吸附到最近的剪切点。
   */
  anchor?: 'start' | 'center'
  /** 一次拖了几个（素材页多选）。大于 1 时右上角画个数字角标：松手之前就知道会放进去几个 */
  count?: number
}

/** 多选拖动的数量角标：右上角一个蓝底圆角块 + 白字。按画布像素画（预览是 dpr 2 的画布） */
function paintCountBadge(ctx: CanvasRenderingContext2D, count: number): void {
  const { width, height } = ctx.canvas
  const text = count > 99 ? '99+' : String(count)
  const size = Math.max(16, Math.round(height * 0.42))
  ctx.font = `bold ${Math.round(size * 0.64)}px sans-serif`
  const badgeW = Math.max(size, Math.ceil(ctx.measureText(text).width + size * 0.55))
  const margin = Math.round(size * 0.18)
  const x = width - badgeW - margin
  const y = margin
  ctx.fillStyle = '#3b82f6'
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'
  ctx.lineWidth = Math.max(2, Math.round(size * 0.08))
  ctx.beginPath()
  ctx.roundRect(x, y, badgeW, size, size / 2)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + badgeW / 2, y + size / 2 + 1)
}

/**
 * 设置「拖到时间线上」的光标预览。
 *
 * 五个来源面板（素材 / 效果 / 转场 / 动效 / 贴纸）共用这一个入口。
 * 不设的话浏览器会拿**源卡片本身**的截图当预览：尺寸是面板卡片的尺寸（和轨道毫无关系），
 * 热点还落在你按下的那一点上（抓中间就是居中），于是完全看不出会放到哪一帧。
 */
export function setTimelineDragGhost(data: DataTransfer, options: TimelineGhostOptions): void {
  const width = Math.max(8, Math.round(options.width ?? CLIP_DRAG_W))
  const height = Math.max(8, Math.round(options.height ?? CLIP_DRAG_H))
  const ghost = document.createElement('canvas')
  const dpr = 2
  ghost.width = width * dpr
  ghost.height = height * dpr
  /**
   * 必须真的挂进文档里 —— `setDragImage` 拿的是元素的渲染结果，游离节点截不出东西。
   * `opacity: 0.01` 是为了让它在页面上看不见（Chromium 截的是 canvas 的位图，不吃这个透明度），
   * 别改成 `display:none` / `visibility:hidden`：那样元素不参与渲染，预览会整个消失。
   */
  ghost.style.cssText = `position:fixed;left:0;top:0;width:${width}px;height:${height}px;opacity:0.01;border-radius:4px;pointer-events:none;z-index:0;`
  const ctx = ghost.getContext('2d')
  if (ctx) {
    if (options.thumb && options.thumb.width > 0 && options.thumb.height > 0) {
      paintCover(ctx, options.thumb, options.thumb.width, options.thumb.height)
    } else if (options.color) {
      fillThumb(ctx, options.color)
      if (options.label) paintLabel(ctx, options.label, 'rgba(255,255,255,0.92)')
    } else {
      paintKindFallback(ctx, options.kind ?? 'video')
    }
    if (options.count && options.count > 1) paintCountBadge(ctx, options.count)
  }
  document.body.appendChild(ghost)
  data.setDragImage(ghost, options.anchor === 'center' ? width / 2 : 0, height / 2)
  const drop = (): void => {
    ghost.remove()
    window.removeEventListener('dragend', drop)
  }
  window.addEventListener('dragend', drop)
}
