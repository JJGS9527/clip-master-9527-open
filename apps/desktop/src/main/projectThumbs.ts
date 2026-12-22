/**
 * 开始页「最近项目」的缩略图。
 *
 * 取哪一帧见 shared/projectPoster.ts；这里读工程文件、用 ffmpeg 抽一帧缩到 480 以内，存进 userData/缓存/工程缩略图
 * （paths.ts 的 projectThumbDir：有容量上限，「清理缓存」会清掉，清了下次打开开始页重抽）。
 * 文件名带着工程文件的修改时间和大小：工程一保存就换新图，不用另记索引；同一个工程的旧图在写新图时删掉。
 *
 * 按需生成：开始页滚到哪张卡才要哪张。最多同时跑两个 ffmpeg，同一张图同时被要多次只抽一次。
 * 返回 data URL（约 20 KB），不走 kb-media —— 那边的放行名单只认当前工程的素材目录，开始页时还没打开任何工程。
 *
 * 取的是素材原画面，不含字幕和包装：开始页要的是「一眼认出是哪条片子」，合成画面得把整套预览引擎跑起来，不值当。
 */
import { createHash } from 'node:crypto'
import { existsSync, type Stats } from 'node:fs'
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { parseProjectWithReport } from '@kb/project-schema'
import type { RecentProjectThumb } from '../shared/projectFile'
import { pickProjectPosters, type ProjectPoster } from '../shared/projectPoster'
import { runFfmpeg } from './ffmpeg'
import { mainCount, mainLog } from './fileLog'
import { projectThumbDir } from './paths'

const CAT = 'project:thumb'
/** 缩略图的长边上限（像素）：开始页的卡片最宽两百多像素，留一倍给高分屏 */
const THUMB_BOX = 480
const MAX_PARALLEL = 2
/** 一张缩略图的 ffmpeg 最多等多久：素材在掉线的网盘上时宁可没有图，也不能把队列堵死 */
const FFMPEG_TIMEOUT_MS = 20_000
/** 太大的工程文件不为一张缩略图去解析 */
const MAX_PROJECT_BYTES = 64 * 1048576
/**
 * 每像素不到这么多字节的 JPEG 基本是纯色 / 渐变 / 黑场：认不出是哪条片子，换下一个候选，全都这样才用最好的那张。
 * 实测（q=5、长边 480）：MG 场景只有红色底色的一帧 0.015，正常画面 0.045 以上（只有几行字的 MG 帧约 0.05）。
 */
const FLAT_BYTES_PER_PIXEL = 0.025

/** JPEG 的像素数（读 SOF 段的宽高）；读不出按 480×270 算 */
function jpegPixels(buffer: Buffer): number {
  let i = 2
  while (i + 9 < buffer.length && buffer[i] === 0xff) {
    const marker = buffer[i + 1]
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return Math.max(1, buffer.readUInt16BE(i + 5) * buffer.readUInt16BE(i + 7))
    }
    i += 2 + buffer.readUInt16BE(i + 2)
  }
  return THUMB_BOX * 270
}

function thumbDir(): string {
  return projectThumbDir()
}

let active = 0
const waiting: Array<() => void> = []

async function withSlot<T>(task: () => Promise<T>): Promise<T> {
  if (active >= MAX_PARALLEL) await new Promise<void>((resolve) => waiting.push(resolve))
  active += 1
  try {
    return await task()
  } finally {
    active -= 1
    waiting.shift()?.()
  }
}

/** 正在生成的缩略图（按输出文件去重） */
const inflight = new Map<string, Promise<RecentProjectThumb>>()

async function readThumb(file: string): Promise<RecentProjectThumb> {
  const buffer = await readFile(file)
  return { ok: true, dataUrl: `data:image/jpeg;base64,${buffer.toString('base64')}` }
}

/** 删掉同一个工程的旧缩略图（工程保存过之后，文件名里的修改时间就变了） */
async function dropStale(key: string, keep: string): Promise<void> {
  let names: string[]
  try {
    names = await readdir(thumbDir())
  } catch {
    return
  }
  const keepName = basename(keep)
  for (const name of names) {
    if (name.startsWith(`${key}-`) && name !== keepName) await rm(join(thumbDir(), name), { force: true }).catch(() => undefined)
  }
}

/** 抽一帧缩到 THUMB_BOX 以内，先写临时文件再改名（抽到一半被杀不会留下半张图） */
async function grabFrame(src: string, kind: ProjectPoster['kind'], atSec: number, out: string): Promise<void> {
  const tmp = `${out}.tmp.jpg`
  const vf = `scale=${THUMB_BOX}:${THUMB_BOX}:force_original_aspect_ratio=decrease`
  const seek = kind === 'video' ? ['-ss', Math.max(0, atSec).toFixed(3)] : []
  let timedOut = false
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await runFfmpeg(
      ['-y', ...seek, '-i', src, '-frames:v', '1', '-vf', vf, '-q:v', '5', tmp],
      undefined,
      { tag: 'projectThumb', src, at: atSec },
      {
        onChild: (child) => {
          timer = setTimeout(() => {
            timedOut = true
            child.kill()
          }, FFMPEG_TIMEOUT_MS)
        },
        cancelled: () => timedOut
      }
    )
    if (!existsSync(tmp)) throw new Error('ffmpeg 没有产出文件（取的时间点可能超出了素材长度）')
    await rename(tmp, out)
  } catch (error) {
    await rm(tmp, { force: true }).catch(() => undefined)
    throw timedOut ? new Error(`抽帧超过 ${FFMPEG_TIMEOUT_MS / 1000} 秒没结束`) : error
  } finally {
    if (timer) clearTimeout(timer)
  }
}

async function buildThumb(projectPath: string, sizeBytes: number, key: string, out: string, none: string): Promise<RecentProjectThumb> {
  if (sizeBytes > MAX_PROJECT_BYTES) return { ok: false, reason: '工程文件太大，不为缩略图去解析' }
  let posters: ProjectPoster[]
  try {
    const raw = await readFile(projectPath, 'utf8')
    posters = pickProjectPosters(parseProjectWithReport(JSON.parse(raw)).project)
  } catch (error) {
    mainCount('project.thumb.unreadable')
    mainLog(CAT, 'warn', '缩略图：工程文件读不出来', { path: projectPath, 原因: error instanceof Error ? error.message : String(error) })
    return { ok: false, reason: '工程文件读不出来' }
  }
  await mkdir(thumbDir(), { recursive: true })
  if (!posters.length) {
    // 记一笔「没有画面」，工程没改之前不用再解析一遍
    await writeFile(none, '', 'utf8').catch(() => undefined)
    await dropStale(key, none)
    mainCount('project.thumb.noPicture')
    return { ok: false, reason: '工程里没有能取帧的画面' }
  }
  let missing = 0
  let lastError = ''
  // 太素的帧先放这里兜底（留每像素字节数最高的那张）
  const flatFile = `${out}.flat.jpg`
  let flatScore = -1
  for (const poster of posters) {
    const src = [poster.proxyPath, poster.path].find((path): path is string => Boolean(path && existsSync(path)))
    if (!src) {
      missing += 1
      continue
    }
    // 视频先取算好的那一秒，抽不出来（代理比原片短、时间点超出素材）再取第 0 秒
    const times = poster.kind === 'video' && poster.sourceSec > 0 ? [poster.sourceSec, 0] : [0]
    for (const atSec of times) {
      try {
        await grabFrame(src, poster.kind, atSec, out)
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error)
        continue
      }
      const buffer = await readFile(out)
      const score = buffer.length / jpegPixels(buffer)
      if (score >= FLAT_BYTES_PER_PIXEL) {
        await rm(flatFile, { force: true }).catch(() => undefined)
        await dropStale(key, out)
        mainCount('project.thumb.made')
        mainLog(CAT, 'debug', '已生成工程缩略图', { 工程: basename(projectPath), 素材: basename(src), 素材秒: atSec, 时间线秒: poster.atSec })
        return { ok: true, dataUrl: `data:image/jpeg;base64,${buffer.toString('base64')}` }
      }
      // 几乎是纯色：留着兜底，换下一个候选（同一段不再退到第 0 秒，开头更可能是黑场）
      if (score > flatScore) {
        await rename(out, flatFile)
        flatScore = score
      } else await rm(out, { force: true })
      break
    }
  }
  if (flatScore >= 0) {
    await rename(flatFile, out)
    await dropStale(key, out)
    mainCount('project.thumb.flat')
    mainLog(CAT, 'debug', '工程缩略图只取到很素的画面（纯色 / 黑场），先用着', { 工程: basename(projectPath), 每像素字节: Number(flatScore.toFixed(4)) })
    return readThumb(out)
  }
  if (missing === posters.length) {
    mainCount('project.thumb.mediaMissing')
    return { ok: false, reason: '素材文件找不到' }
  }
  mainCount('project.thumb.failed')
  mainLog(CAT, 'warn', '缩略图：候选画面都没抽出帧', { path: projectPath, 候选: posters.length, 素材缺失: missing, 最后的错误: lastError.slice(0, 300) })
  return { ok: false, reason: '取帧失败' }
}

/** 某个工程文件的缩略图：有缓存直接读，没有就排队生成 */
export async function recentProjectThumb(projectPath: string): Promise<RecentProjectThumb> {
  let info: Stats
  try {
    info = await stat(projectPath)
  } catch {
    return { ok: false, reason: '工程文件不在了' }
  }
  if (!info.isFile()) return { ok: false, reason: '不是工程文件' }
  const key = createHash('sha1').update(projectPath.toLowerCase()).digest('hex').slice(0, 16)
  const stamp = `${Math.round(info.mtimeMs)}-${info.size}`
  const out = join(thumbDir(), `${key}-${stamp}.jpg`)
  const none = join(thumbDir(), `${key}-${stamp}.none`)
  if (existsSync(out)) return readThumb(out)
  if (existsSync(none)) return { ok: false, reason: '工程里没有能取帧的画面' }
  const pending = inflight.get(out)
  if (pending) return pending
  const job = withSlot(() => buildThumb(projectPath, info.size, key, out, none)).finally(() => inflight.delete(out))
  inflight.set(out, job)
  return job
}
