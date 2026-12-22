/**
 * Fluent Emoji 的绘制层。
 *
 * 为什么引入外部资源：贴纸里的表情、器物、符号类图形，之前是用 Canvas2D 手写路径画的 ——
 * 一个"麦克风"就是几个圆角矩形叠起来，一个"火焰"是两条贝塞尔。这种画法能做到"看得出是什么"，
 * 但做不到专业插画的水准（多层渐变、高光、体积、细节），而视频包装恰恰吃这个。
 *
 * Fluent Emoji（MIT，Microsoft）是成套设计的矢量图形，1500+ 个，覆盖表情 / 物件 / 符号，
 * 风格统一。用它替掉手绘图形，图形质量直接到位，我们只负责本地化的中文排版和动画。
 *
 * ── 同步绘制与异步解码的矛盾 ──
 *
 * 引擎的 draw 是同步的（`drawStickerAsset(ctx, ...)` 必须当帧画完），
 * 而 SVG 解码成可绘制位图是异步的。所以这里的做法是：
 *
 * 1. 首次请求某个 emoji 时启动解码，当帧先返回 null；
 * 2. 调用方拿到 null 就回退到手绘版本 —— 保证首帧不是空白；
 * 3. 解码完成后通知外部重绘，之后的帧走位图。
 *
 * 这和项目里 `motionImages.getMotionImage` 处理用户自选图片是同一套路子。
 */

import { EMOJI_SVG } from './emojiAssets'
import { previewLog } from './previewLog'

type Decoded = HTMLImageElement | ImageBitmap

const cache = new Map<string, Decoded>()
const pending = new Set<string>()
const failed = new Set<string>()
const listeners = new Set<() => void>()

/** emoji 解码完成后触发，宿主据此重绘当前帧。 */
export function onEmojiReady(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function notify(): void {
  for (const listener of listeners) listener()
}

function startDecode(key: string): void {
  const svg = EMOJI_SVG[key]
  if (!svg) {
    failed.add(key)
    previewLog.warnOnce(`emoji-miss:${key}`, 'sticker', `emoji 资源不存在，回退手绘图形：${key}`, { key })
    return
  }
  if (typeof Image === 'undefined') {
    failed.add(key)
    return
  }
  pending.add(key)
  const image = new Image()
  // SVG 走 data URL 而不是 Blob URL：Blob URL 需要手动 revoke，
  // 而这些资源要长期缓存，生命周期和页面一致，data URL 更省心。
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  const done = (): void => {
    pending.delete(key)
    if (image.naturalWidth > 0) {
      cache.set(key, image)
      notify()
    } else {
      failed.add(key)
    }
  }
  if (image.decode) {
    image
      .decode()
      .then(done)
      .catch(() => {
        // decode() 在部分实现里对 SVG 会抛，退回 onload 兜一次
        image.onload = done
        image.onerror = () => {
          pending.delete(key)
          failed.add(key)
          previewLog.warnOnce(`emoji-fail:${key}`, 'sticker', `emoji 解码失败，回退手绘图形：${key}`, { key })
        }
      })
  } else {
    image.onload = done
    image.onerror = () => {
      pending.delete(key)
      failed.add(key)
    }
  }
}

/**
 * 取一个已解码的 emoji。没就绪返回 null（调用方应回退手绘）。
 */
export function getEmoji(key: string): Decoded | null {
  const hit = cache.get(key)
  if (hit) return hit
  if (pending.has(key) || failed.has(key)) return null
  startDecode(key)
  return null
}

/** 这个 emoji 是否永久不可用（资源缺失或解码失败），用于跳过重试。 */
export function emojiFailed(key: string): boolean {
  return failed.has(key)
}

/**
 * 把 emoji 画在 (cx, cy)，高度为 size。
 *
 * 返回是否画成功；false 表示调用方要走手绘回退。
 *
 * `shadow` 默认开：Fluent Emoji 本身没有投影，压在视频画面上需要一点落影才不会显得是贴片。
 */
export function drawEmoji(
  ctx: CanvasRenderingContext2D,
  key: string,
  cx: number,
  cy: number,
  size: number,
  opts: { rotate?: number; opacity?: number; shadow?: boolean; flip?: boolean } = {}
): boolean {
  const img = getEmoji(key)
  if (!img) return false
  const { rotate = 0, opacity = 1, shadow = true, flip = false } = opts
  ctx.save()
  if (opacity !== 1) ctx.globalAlpha *= Math.max(0, Math.min(1, opacity))
  ctx.translate(cx, cy)
  if (rotate) ctx.rotate(rotate)
  if (flip) ctx.scale(-1, 1)
  if (shadow) {
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = size * 0.14
    ctx.shadowOffsetY = size * 0.05
  }
  ctx.drawImage(img, -size / 2, -size / 2, size, size)
  ctx.restore()
  return true
}

/**
 * 预热一批 emoji。面板打开时调一次，避免用户滚动时逐个闪回手绘版。
 */
export function warmEmoji(keys: readonly string[]): void {
  for (const key of keys) getEmoji(key)
}

/** 已内联的全部 emoji 键，供预热和自检用。 */
export function emojiKeys(): string[] {
  return Object.keys(EMOJI_SVG)
}
