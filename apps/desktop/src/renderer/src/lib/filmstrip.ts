/**
 * 片段缩略图的雪碧图加载。抽取在主进程做，设计背景见 `shared/filmstrip.ts` 顶部。
 *
 * 这一层只做三件事：向主进程要一次网格图（它会落盘缓存）、把图解成 `ImageBitmap`、
 * 按 LRU 控制解码后占的内存。**不做任何抽帧** —— 上一版在这里建隐藏 `<video>` 逐帧 seek，
 * 那是把顺序解码问题当成了随机访问问题，慢一个数量级，而且裁剪和缩放都会让缓存失效。
 */
import type { Asset } from '@kb/project-schema'
import { previewLog } from '@kb/preview-engine'
import { EMPTY_FILMSTRIP_SHEET, type FilmstripSheetResult } from '../../../shared/filmstrip'

/**
 * 解码后的雪碧图最多留几张。
 *
 * 一张 600 格的图解成 ImageBitmap 约 17MB，所以这个数直接决定内存上限。
 * 4 张覆盖「一条时间线上常见的几个视频素材」，再多的按 LRU 淘汰 ——
 * 磁盘上的图还在，淘汰掉只是下次显示要重新解码（几十毫秒），不会重抽帧。
 */
const DECODED_LIMIT = 4

export type Filmstrip = FilmstripSheetResult & { bitmap: ImageBitmap }

const decoded = new Map<string, Filmstrip>()
const inflight = new Map<string, Promise<Filmstrip | null>>()

/**
 * 只有这两类素材有画面可抽：视频走主进程雪碧图，图片在渲染进程解成一格（见 loadStillStrip）。
 * 其余（动效/贴纸/效果/转场/字幕/复合）不画缩略图。
 */
export function assetHasFilmstrip(asset: Asset): boolean {
  return asset.kind === 'video' || asset.kind === 'image'
}

function sourcePath(asset: Asset): string {
  // 代理文件解码快得多，缩略图这个用途完全够
  return asset.proxyPath ?? asset.path
}

function remember(key: string, strip: Filmstrip): void {
  decoded.set(key, strip)
  if (decoded.size <= DECODED_LIMIT) return
  const oldest = decoded.keys().next().value
  if (oldest === undefined) return
  /**
   * 刻意**不调** `bitmap.close()`：可能还有组件正握着它在画，关掉会让 drawImage 抛。
   * 从表里摘掉就行，没人引用之后由 GC 回收。
   */
  decoded.delete(oldest)
}

function decodeSheet(url: string): Promise<ImageBitmap> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    const timer = window.setTimeout(() => reject(new Error('雪碧图解码超时')), 20_000)
    image.crossOrigin = 'anonymous'
    image.onload = () => {
      window.clearTimeout(timer)
      createImageBitmap(image).then(resolve, reject)
    }
    image.onerror = () => {
      window.clearTimeout(timer)
      reject(new Error('雪碧图加载失败'))
    }
    image.src = url
  })
}

/**
 * 取某个素材的胶片条。
 *
 * 一个素材只要一条，**和片段的裁剪、时间线缩放都无关** —— 网格覆盖整条素材，
 * 显示时按源时间换算格号即可。所以裁剪把手怎么拖、缩放条怎么拉，都不会触发重抽。
 *
 * 失败返回 null 且不缓存失败，所以调用方重试是有意义的
 * （最常见的原因是代理文件还在转码队列里）。
 */
export function loadFilmstrip(asset: Asset): Promise<Filmstrip | null> {
  if (!assetHasFilmstrip(asset)) return Promise.resolve(null)
  const path = sourcePath(asset)
  if (asset.kind === 'image') return loadStillStrip(asset, path)
  const key = `${asset.id}:${path}`
  const hit = decoded.get(key)
  if (hit) return Promise.resolve(hit)
  const running = inflight.get(key)
  if (running) return running
  const started = performance.now()
  const task = window.desktop
    .getFilmstripSheet({ filePath: path })
    .then(async (sheet) => {
      if (!sheet.ok || !sheet.path || sheet.cells <= 0 || sheet.cellW <= 0) {
        previewLog.warnOnce(`filmstrip-empty:${asset.id}`, 'ui:filmstrip', '没有生成缩略图', {
          素材: asset.name,
          原因: sheet.message || '(主进程未给出原因)',
          path
        })
        return null
      }
      const bitmap = await decodeSheet(window.desktop.toMediaUrl(sheet.path))
      const strip: Filmstrip = { ...sheet, bitmap }
      remember(key, strip)
      previewLog.record('ui:filmstrip.load', performance.now() - started, 3000)
      previewLog.log('ui:filmstrip', 'debug', '胶片条就绪', {
        素材: asset.name,
        格数: sheet.cells,
        间隔秒: sheet.intervalSec,
        网格: `${sheet.cols}x${sheet.rows}`
      })
      return strip
    })
    .catch((error: unknown) => {
      /**
       * 常见原因：代理文件还在转码队列里（取源优先用 proxyPath）、
       * 文件被移动导致 kb-media 404、编码 ffmpeg 读不了。
       * 不缓存失败，调用方会退避重试。
       */
      previewLog.error('ui:filmstrip', '取缩略图失败，片段上不会有画面', error, {
        素材: asset.name,
        kind: asset.kind,
        path
      })
      previewLog.count('filmstrip.failed')
      return null
    })
    .finally(() => {
      inflight.delete(key)
    })
  inflight.set(key, task)
  return task
}

/** 图片缩略图最多留几张（每张只有一格，很小） */
const STILL_LIMIT = 64
const stillStrips = new Map<string, Filmstrip>()

/**
 * 图片片段的「胶片条」：只有一格，就是这张图本身。
 *
 * 主进程那条路是给视频设计的（探时长 → `fps=1/间隔` 按时间抽帧）：PNG / WebP 探不出时长，
 * JPEG 只有 0.04 秒一帧、会被 `fps` 滤掉 —— 图片片段永远拿不到网格图，时间线上只剩底色。
 * 所以图片在渲染进程直接解码（素材面板的缩略图也是这么做的），缩到格子高度当一格的网格：
 * 片段缩略图层按格号取，永远取到第 0 格，整条片段就按图片比例平铺这张图。
 */
function loadStillStrip(asset: Asset, path: string): Promise<Filmstrip | null> {
  const key = `img:${asset.id}:${path}`
  const hit = stillStrips.get(key)
  if (hit) return Promise.resolve(hit)
  const running = inflight.get(key)
  if (running) return running
  const task = new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    const timer = window.setTimeout(() => reject(new Error('图片解码超时')), 20_000)
    image.crossOrigin = 'anonymous'
    image.onload = () => {
      window.clearTimeout(timer)
      resolve(image)
    }
    image.onerror = () => {
      window.clearTimeout(timer)
      reject(new Error('图片加载失败'))
    }
    image.src = window.desktop.toMediaUrl(path)
  })
    .then(async (image): Promise<Filmstrip | null> => {
      const w = image.naturalWidth
      const h = image.naturalHeight
      if (w <= 0 || h <= 0) return null
      // 2× 屏上时间线行高 80~104 像素，128 够清楚
      const cellH = Math.min(128, h)
      const cellW = Math.max(2, Math.round((cellH * w) / h))
      const bitmap = await createImageBitmap(image, { resizeWidth: cellW, resizeHeight: cellH, resizeQuality: 'high' })
      const strip: Filmstrip = { ...EMPTY_FILMSTRIP_SHEET, ok: true, path, cols: 1, rows: 1, cells: 1, cellW, cellH, bitmap }
      stillStrips.set(key, strip)
      if (stillStrips.size > STILL_LIMIT) {
        const oldest = stillStrips.keys().next().value
        if (oldest !== undefined) stillStrips.delete(oldest)
      }
      return strip
    })
    .catch((error: unknown) => {
      // 不缓存失败：片段缩略图层会退避重试（文件刚生成、还在写盘时常见）
      previewLog.error('ui:filmstrip', '图片缩略图解码失败，片段上不会有画面', error, { 素材: asset.name, path })
      return null
    })
    .finally(() => {
      inflight.delete(key)
    })
  inflight.set(key, task)
  return task
}

/**
 * 源时间（秒）→ 网格里的格子位置。
 *
 * `fps=1/intervalSec` 产出的第 i 帧对应源时间 `i × intervalSec`，所以直接除就行。
 * 夹在 `cells - 1` 内：网格右下角可能有 ffmpeg 补的空格，取到那里会画出一块底色。
 */
export function filmstripCellRect(
  strip: Filmstrip,
  sourceSec: number
): { sx: number; sy: number } {
  const raw = Math.round(Math.max(0, sourceSec) / Math.max(0.0001, strip.intervalSec))
  const cell = Math.max(0, Math.min(strip.cells - 1, raw))
  const col = cell % Math.max(1, strip.cols)
  const row = Math.floor(cell / Math.max(1, strip.cols))
  return { sx: col * strip.cellW, sy: row * strip.cellH }
}
