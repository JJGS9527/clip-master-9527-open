/**
 * 片段缩略图的雪碧图抽取。设计背景见 `shared/filmstrip.ts` 顶部的说明。
 *
 * 一次 ffmpeg pass：`fps` 采样 → `scale` 缩到缩略图尺寸 → `tile` 拼成网格 → 一张 JPEG。
 * 产物落在 userData 下的缓存目录（**不是 temp**）：缩略图要跨会话复用，
 * 每次重开工程都重抽一遍是这个功能最大的浪费。
 */

import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { runFfmpeg, runFfprobeJson } from './ffmpeg'
import { mainCount, mainError, mainLog, mainSpan } from './fileLog'
import { filmstripDir } from './paths'
import { EMPTY_FILMSTRIP_SHEET, type FilmstripSheetRequest, type FilmstripSheetResult } from '../shared/filmstrip'

// 目录由 paths.ts 统一给（那里也登记了它的容量上限），不要在这里再拼一遍

/**
 * 每格高度（像素）。时间线行高 40~52 CSS px，2× DPR 下要 80~104；
 * 64 是「清晰度够用」和「一张图别太大」之间的折中 —— 缩略图本来就只是定位用的。
 */
const DEFAULT_CELL_H = 64
/**
 * 最多几格。
 *
 * 600 格在 16:9 下约 2850×1536，JPEG 落盘几百 KB，解码成 ImageBitmap 约 17MB。
 * 再往上单张图会逼近 GPU 纹理上限，而且解码内存按张数线性涨。
 */
const DEFAULT_MAX_CELLS = 600
/** 采样间隔下限（秒）。短素材不必比这更密 —— 0.4 秒一帧对定位已经很够 */
const MIN_INTERVAL_SEC = 0.4
/** 网格列数。固定列数让「格号 → 行列」的换算最简单 */
const GRID_COLS = 25

function cacheDir(): string {
  return filmstripDir()
}

/** 缓存键：文件 + mtime + 尺寸参数。mtime 变了（重新转码过）就要重抽 */
function cacheKey(filePath: string, mtimeMs: number, cellH: number, maxCells: number): string {
  let hash = 2166136261
  const text = `${filePath}|${Math.round(mtimeMs)}|${cellH}|${maxCells}`
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

type Probed = { durationSec: number; width: number; height: number }

async function probeForStrip(filePath: string): Promise<Probed | null> {
  try {
    const raw = (await runFfprobeJson(filePath)) as {
      streams?: Array<{ codec_type?: string; width?: number; height?: number; duration?: string }>
      format?: { duration?: string }
    }
    const video = (raw.streams ?? []).find((stream) => stream.codec_type === 'video')
    if (!video) return null
    const streamDuration = Number(video.duration)
    const duration = streamDuration > 0 && Number.isFinite(streamDuration) ? streamDuration : Number(raw.format?.duration)
    const width = Number(video.width ?? 0)
    const height = Number(video.height ?? 0)
    if (!Number.isFinite(duration) || duration <= 0) return null
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null
    return { durationSec: duration, width, height }
  } catch (error) {
    mainLog('filmstrip', 'warn', 'ffprobe 失败，无法决定采样密度', {
      file: basename(filePath),
      detail: error instanceof Error ? error.message : String(error)
    })
    return null
  }
}

/**
 * 按时长决定采样间隔与格数。
 *
 * 间隔 = `max(下限, 时长 / 格数上限)`：短素材拿到最密的采样，长素材把格数压在上限内。
 * 举例（下限 0.4s、上限 600 格）：
 *   30s → 0.4s 一格，75 格；240s → 0.4s，600 格；600s → 1s，600 格；1800s → 3s，600 格。
 */
function planGrid(durationSec: number, maxCells: number): { intervalSec: number; cells: number } {
  const interval = Math.max(MIN_INTERVAL_SEC, durationSec / Math.max(1, maxCells))
  const cells = Math.max(1, Math.min(maxCells, Math.floor(durationSec / interval)))
  return { intervalSec: Number(interval.toFixed(4)), cells }
}

const pending = new Map<string, Promise<FilmstripSheetResult>>()
let generation = 0

export async function buildFilmstripSheet(request: FilmstripSheetRequest): Promise<FilmstripSheetResult> {
  const filePath = request.filePath
  if (!filePath || !existsSync(filePath)) {
    mainCount('filmstrip.missingFile')
    mainLog('filmstrip', 'warn', '素材文件不存在，没有缩略图', { path: filePath })
    return { ...EMPTY_FILMSTRIP_SHEET, message: '素材文件不存在' }
  }
  const cellH = Math.max(24, Math.min(160, Math.round(request.cellHeight ?? DEFAULT_CELL_H)))
  const maxCells = Math.max(8, Math.min(1200, Math.round(request.maxCells ?? DEFAULT_MAX_CELLS)))

  let mtimeMs = 0
  try {
    mtimeMs = (await stat(filePath)).mtimeMs
  } catch {
    // 拿不到 mtime 只影响缓存精度：素材被改过时可能继续用旧图
    mtimeMs = 0
  }
  const key = cacheKey(filePath, mtimeMs, cellH, maxCells)
  const dir = cacheDir()
  const identity = JSON.stringify([dir, key, filePath, generation])
  const existing = pending.get(identity)
  if (existing) return existing
  const job = buildSheet(filePath, cellH, maxCells, dir, key, generation)
  pending.set(identity, job)
  try {
    return await job
  } finally {
    pending.delete(identity)
  }
}

async function buildSheet(filePath: string, cellH: number, maxCells: number, dir: string, key: string, epoch: number): Promise<FilmstripSheetResult> {
  const sheetPath = join(dir, `${key}.jpg`)
  const metaPath = join(dir, `${key}.json`)

  // 命中磁盘缓存：两个文件都在才算（只有图没有元信息的话不知道怎么取格）
  if (existsSync(sheetPath) && existsSync(metaPath)) {
    try {
      const meta = JSON.parse(await readFile(metaPath, 'utf8')) as FilmstripSheetResult
      if (Number.isInteger(meta.cells) && meta.cells > 0 && meta.cells <= maxCells && meta.cellW > 0 && meta.cellH === cellH &&
        meta.cols > 0 && meta.rows > 0 && meta.cols * meta.rows >= meta.cells && meta.intervalSec > 0 && meta.durationSec > 0 &&
        (await stat(sheetPath)).size > 0) {
        mainCount('filmstrip.cacheHit')
        mainLog('filmstrip', 'debug', '命中磁盘缓存', { file: basename(filePath), 格数: meta.cells })
        return { ...meta, ok: true, path: sheetPath, message: '' }
      }
    } catch (error) {
      // 元信息坏了就当没缓存，重抽一次
      mainLog('filmstrip', 'warn', '缓存元信息损坏，重新抽取', {
        file: basename(filePath),
        detail: error instanceof Error ? error.message : String(error)
      })
    }
  }

  const probed = await probeForStrip(filePath)
  if (!probed) {
    mainCount('filmstrip.probeFailed')
    return { ...EMPTY_FILMSTRIP_SHEET, message: '读不出时长或尺寸，无法生成缩略图' }
  }
  const { intervalSec, cells } = planGrid(probed.durationSec, maxCells)
  const cellW = Math.max(2, Math.round((cellH * probed.width) / probed.height))
  const cols = Math.min(cells, GRID_COLS)
  const rows = Math.max(1, Math.ceil(cells / cols))

  return mainSpan(
    'filmstrip:build',
    async () => {
      await mkdir(dir, { recursive: true })
      /**
       * `scale` 用**算好的绝对尺寸**而不是 `-1`：格子宽度要参与「格号 → 像素」的换算，
       * 交给 ffmpeg 按奇偶规则自己圆的话，这边算出来的 cellW 就和图里的不一致，
       * 表现是整条胶片越往右越错位。
       *
       * `tile` 在输入帧不够填满网格时，剩下的格子用底色补 —— 所以 `cells` 要按
       * 真实帧数算（planGrid 已经按 floor 算了），渲染端也会把格号夹在 cells-1 内。
       */
      // Transparent VP9 cut-outs can decode to limited-range YUV. MJPEG expects
      // full range. Convert before tiling and keep odd cell widths pixel-accurate.
      // The fps filter rounds very short streams down to zero frames. A single
      // cell only needs the first decoded frame, regardless of source timebase.
      const sample = cells === 1 ? '' : `fps=1/${intervalSec},`
      const filter = `${sample}scale=${cellW}:${cellH}:out_range=full,format=yuvj444p,tile=${cols}x${rows}`
      const scratch = join(dir, `${key}-${randomUUID()}`)
      const jpg = scratch + '.jpg'
      const json = scratch + '.json'
      try {
        await runFfmpeg(
          ['-v', 'error', '-i', filePath, '-vf', filter, '-frames:v', '1', '-q:v', '5', '-y', jpg],
          undefined,
          { file: basename(filePath), filter }
        )
        if (generation !== epoch) return { ...EMPTY_FILMSTRIP_SHEET, message: '缓存已清空' }
        if (!(await stat(jpg).catch(() => null))?.size) {
          mainCount('filmstrip.noOutput')
          mainLog('filmstrip', 'warn', 'ffmpeg 没报错但没产出图', { file: basename(filePath), filter })
          return { ...EMPTY_FILMSTRIP_SHEET, message: '没有产出缩略图' }
        }
        await rename(jpg, sheetPath)
      } catch (error) {
        mainCount('filmstrip.ffmpegFailed')
        mainError('filmstrip', '抽取雪碧图失败', error, { file: basename(filePath), filter })
        return { ...EMPTY_FILMSTRIP_SHEET, message: '抽取缩略图失败' }
      } finally {
        await rm(jpg, { force: true }).catch(() => undefined)
      }
      const meta: FilmstripSheetResult = {
        ok: true,
        message: '',
        path: sheetPath,
        cols,
        rows,
        cells,
        cellW,
        cellH,
        intervalSec,
        durationSec: probed.durationSec
      }
      // 元信息和图一起落盘：下次开工程直接用，不再跑 ffprobe 也不再抽帧
      try {
        await writeFile(json, JSON.stringify(meta), 'utf8')
        if (epoch === generation) await rename(json, metaPath)
      } catch (error) {
        mainLog('filmstrip', 'warn', '缓存元信息写入失败，下次会重抽', {
          file: basename(filePath),
          detail: error instanceof Error ? error.message : String(error)
        })
      } finally {
        await rm(json, { force: true }).catch(() => undefined)
      }
      let bytes = 0
      try {
        bytes = (await stat(sheetPath)).size
      } catch {
        // 只是日志里少一个数字
      }
      mainCount('filmstrip.built')
      mainLog('filmstrip', 'info', '雪碧图生成完成', {
        file: basename(filePath),
        时长秒: Number(probed.durationSec.toFixed(2)),
        间隔秒: intervalSec,
        格数: cells,
        网格: `${cols}x${rows}`,
        单格: `${cellW}x${cellH}`,
        磁盘KB: Math.round(bytes / 1024)
      })
      return meta
    },
    { slowMs: 30_000, data: { file: basename(filePath), 格数: cells } }
  )
}

/** 清空胶片条缓存，返回删掉的文件数。设置页「清理缓存」用 */
export async function clearFilmstripCache(): Promise<number> {
  generation++
  const dir = cacheDir()
  if (!existsSync(dir)) return 0
  try {
    const names = await readdir(dir)
    await rm(dir, { recursive: true, force: true })
    mainLog('filmstrip', 'info', '已清空胶片条缓存', { 文件数: names.length })
    return names.length
  } catch (error) {
    mainError('filmstrip', '清空胶片条缓存失败', error, { dir })
    return 0
  }
}
