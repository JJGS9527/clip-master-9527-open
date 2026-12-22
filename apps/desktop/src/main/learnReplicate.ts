/**
 * 学习复刻模式的主进程侧：按帧间隔抽参考视频的帧 + 检测镜头切换。
 * 设计说明见 `shared/learnReplicate.ts`。
 *
 * 产物落在**工程缓存 → 学习复刻 → <sessionId>**：学完的东西属于这个工程，
 * 用户可以在「设置 → 缓存与资产」里单独清掉。每个会话目录里还有一份 index.json，
 * 应用重启后按 sessionId 仍能把帧读回来（对话历史里记着 sessionId）。
 *
 * 对话是全局的、缓存是按工程的：学到一半换了工程、或者新工程 Ctrl+S 换了缓存根，
 * 光按「当前工程缓存」找会话就找不到了。所以每次抽帧成功都在 userData 里登记一笔
 * sessionId → 目录（learn-sessions.json），读帧时先找当前工程，找不到再查登记。
 */

import { app } from 'electron'
import type { ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import {
  LEARN_DEFAULT_MAX_FRAMES,
  clampLearnInterval,
  effectiveLearnInterval,
  type LearnExtractRequest,
  type LearnExtractResult,
  type LearnFrame,
  type LearnReadRequest,
  type LearnReadResult
} from '../shared/learnReplicate'
import { generatedCategoryDef } from '../shared/storage'
import { FfmpegCancelledError, runFfmpeg, runFfprobeJson, type FfmpegRunControl } from './ffmpeg'
import { mainCount, mainError, mainLog, mainSpan } from './fileLog'
import { projectCacheDir, unsavedProjectCacheRoot } from './storage'

const IMAGE_EXT = /\.(png|jpe?g|webp|bmp|gif|tiff?)$/i
/** 可能是动图的格式：探测到时长就按视频抽帧（贴纸、表情包参考常是 GIF / WebP 动图） */
const ANIMATED_EXT = /\.(gif|webp|png)$/i
const VIDEO_EXT = /\.(mp4|mov|m4v|mkv|webm|avi|flv|wmv|mts|m2ts|ts|3gp|mpg|mpeg)$/i
/**
 * 没指定时长时默认只看前 120 秒。
 *
 * 学风格不需要整条：两分钟足够看出节奏和包装套路。整条十几分钟的视频要解码两遍，
 * 期间停止按钮拦不住（ffmpeg 在主进程里跑完才返回），用户只能干等。
 */
const DEFAULT_SPAN_SEC = 120
/** 单次最多读几张 base64（约 360p JPEG，每张 20~40KB） */
const MAX_READ = 64
/** 硬上限：不管设置怎么写，一次学习最多落这么多帧 */
const HARD_MAX_FRAMES = 1200
/** 会话登记最多留多少条（最老的先丢；丢了只是跨工程找不回，当前工程里照样能找到） */
const REGISTRY_LIMIT = 80

type ProbeInfo = { width: number; height: number; fps: number; durationSec: number; hasAudio: boolean }

function safeSession(id: string): string {
  const cleaned = String(id ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64)
  return cleaned || `learn-${Date.now()}`
}

function sessionDir(sessionId: string): string {
  return join(projectCacheDir('learning'), safeSession(sessionId))
}

function parseRate(value: unknown): number {
  if (typeof value !== 'string') return 0
  const [num, den] = value.split('/').map(Number)
  if (!Number.isFinite(num) || !num) return 0
  const fps = den ? num / den : num
  return Number.isFinite(fps) && fps > 0 && fps < 1000 ? fps : 0
}

async function probeMedia(path: string): Promise<ProbeInfo> {
  const json = (await runFfprobeJson(path)) as {
    streams?: Array<{
      codec_type?: string
      width?: number
      height?: number
      avg_frame_rate?: string
      r_frame_rate?: string
      duration?: string
    }>
    format?: { duration?: string }
  }
  const streams = json?.streams ?? []
  const video = streams.find((item) => item.codec_type === 'video')
  const fps = parseRate(video?.avg_frame_rate) || parseRate(video?.r_frame_rate) || 30
  const durationSec = Number(video?.duration) || Number(json?.format?.duration) || 0
  return {
    width: Number(video?.width) || 0,
    height: Number(video?.height) || 0,
    fps,
    durationSec: Number.isFinite(durationSec) ? durationSec : 0,
    hasAudio: streams.some((item) => item.codec_type === 'audio')
  }
}

/** 短边缩到 shortSide（不放大）。宽高按原比例、取偶数。 */
function scaleFilter(info: ProbeInfo, shortSide: number): string {
  const side = Math.max(120, Math.min(1080, Math.round(shortSide)))
  if (!info.width || !info.height) return `scale=-2:${side}`
  const landscape = info.width >= info.height
  const current = landscape ? info.height : info.width
  if (current <= side) return 'scale=trunc(iw/2)*2:trunc(ih/2)*2'
  return landscape ? `scale=-2:${side}` : `scale=${side}:-2`
}

function stampsFrom(line: string, into: number[]): void {
  // [Parsed_showinfo_1 @ ...] n:   3 pts:  12288 pts_time:0.48 ...
  const pattern = /pts_time:\s*(-?[0-9.]+)/g
  let hit: RegExpExecArray | null
  while ((hit = pattern.exec(line))) {
    const value = Number(hit[1])
    if (Number.isFinite(value)) into.push(value)
  }
}

/**
 * stderr 是按块来的，不是按行：一个 `pts_time:1.234` 可能被切成 `pts_time:1.2` + `34` 两块，
 * 直接逐块匹配会读成 1.2。攒成整行再解析，结束时把最后半行也冲掉。
 */
function stampCollector(into: number[]): { push: (chunk: string) => void; flush: () => void } {
  let rest = ''
  return {
    push: (chunk) => {
      const lines = (rest + chunk).split(/\r?\n/)
      rest = lines.pop() ?? ''
      for (const line of lines) stampsFrom(line, into)
    },
    flush: () => {
      if (rest) stampsFrom(rest, into)
      rest = ''
    }
  }
}

async function writeIndex(dir: string, result: LearnExtractResult): Promise<void> {
  try {
    await writeFile(join(dir, 'index.json'), JSON.stringify(result, null, 2), 'utf8')
  } catch (error) {
    // 写不上只影响「重启后再读」，这次会话照样能用内存里的结果
    mainLog('learn', 'warn', '学习会话索引写盘失败', { dir, detail: error instanceof Error ? error.message : String(error) })
  }
}

const sessions = new Map<string, LearnExtractResult>()

// ── 会话登记：sessionId → 会话目录（跨工程 / 换缓存根之后按 id 找回帧） ──

let registryCache: Record<string, string> | null = null

function registryFile(): string {
  return join(app.getPath('userData'), 'learn-sessions.json')
}

async function readRegistry(): Promise<Record<string, string>> {
  if (registryCache) return registryCache
  const next: Record<string, string> = {}
  try {
    const parsed = JSON.parse(await readFile(registryFile(), 'utf8')) as unknown
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof value === 'string' && value) next[key] = value
      }
    }
  } catch (error) {
    // 没有登记文件（第一次用）/ 文件坏了：当空的用，下次登记会重写。
    // 「文件坏了」要留痕：那意味着之前登记的学习会话都找不回来了
    const code = (error as NodeJS.ErrnoException)?.code
    if (code !== 'ENOENT') {
      mainLog('learn', 'warn', '学习会话登记文件读不出来，按空的处理（之前的会话记录会丢）', {
        file: registryFile(),
        detail: error instanceof Error ? error.message : String(error)
      })
    }
  }
  registryCache = next
  return next
}

/** 登记串行做：两次抽帧同时结束时，各自「读 → 改 → 写」交错会把对方那条丢掉 */
let registryChain: Promise<void> = Promise.resolve()

function rememberSession(sessionId: string, dir: string): Promise<void> {
  const run = registryChain.then(() => rememberNow(sessionId, dir))
  registryChain = run.catch(() => undefined)
  return run
}

async function rememberNow(sessionId: string, dir: string): Promise<void> {
  const current = await readRegistry()
  // 键的插入顺序就是新旧顺序：先删旧位置再追加到末尾，超出上限从最老的开始丢
  const next: Record<string, string> = {}
  for (const [key, value] of Object.entries(current)) if (key !== sessionId) next[key] = value
  next[sessionId] = dir
  const keys = Object.keys(next)
  for (const key of keys.slice(0, Math.max(0, keys.length - REGISTRY_LIMIT))) delete next[key]
  registryCache = next
  try {
    await writeFile(registryFile(), JSON.stringify(next, null, 2), 'utf8')
  } catch (error) {
    // 登记写不上只影响「换了工程之后再读」，当前工程里照样找得到
    mainLog('learn', 'warn', '学习会话登记写盘失败', { detail: error instanceof Error ? error.message : String(error) })
  }
}

// ── 取消：停止按钮 → learn:cancel → kill 正在跑的那一遍 ffmpeg ──

/** 正在抽帧的会话 */
const activeExtracts = new Set<string>()
/** 会话当前那一遍 ffmpeg 的进程 */
const runningChildren = new Map<string, ChildProcess>()
/** 被叫停的会话。先登记再 kill：两遍 ffmpeg 之间、spawn 之前的空窗靠它拦住 */
const cancelledSessions = new Set<string>()

class LearnCancelled extends Error {
  constructor() {
    super('已停止抽帧')
    this.name = 'LearnCancelled'
  }
}

/**
 * 叫停抽帧。不给 sessionId 就停掉所有正在抽的。
 * 返回 true 表示确实有在跑的被叫停了。
 */
export function cancelLearnExtract(sessionId?: string): boolean {
  const ids = sessionId ? [safeSession(sessionId)] : [...activeExtracts]
  const hits = ids.filter((id) => activeExtracts.has(id))
  for (const id of hits) {
    cancelledSessions.add(id)
    try {
      runningChildren.get(id)?.kill()
    } catch {
      // 进程已经退出就无所谓了
    }
  }
  if (hits.length) mainLog('learn', 'info', '学习复刻：抽帧已叫停', { 会话: hits })
  return hits.length > 0
}

function extractControl(sessionId: string): FfmpegRunControl {
  return {
    onChild: (child) => {
      runningChildren.set(sessionId, child)
      // spawn 和叫停之间有个空窗：进程刚起来时再确认一次
      if (cancelledSessions.has(sessionId)) {
        try {
          child.kill()
        } catch {
          // 已经退出
        }
      }
    },
    cancelled: () => cancelledSessions.has(sessionId)
  }
}

function failResult(request: LearnExtractRequest, message: string, dir = ''): LearnExtractResult {
  return {
    ok: false,
    message,
    sessionId: safeSession(request.sessionId),
    kind: 'video',
    dir,
    width: 0,
    height: 0,
    fps: 0,
    durationSec: 0,
    totalFrames: 0,
    requestedInterval: clampLearnInterval(request.frameInterval),
    effectiveInterval: clampLearnInterval(request.frameInterval),
    frames: [],
    cuts: [],
    hasAudio: false
  }
}

/**
 * 抽帧 + 镜头检测。
 *
 * 两遍 ffmpeg：第一遍按 `not(mod(n, 间隔))` 挑帧落盘（showinfo 读真实时刻），
 * 第二遍在 160 宽的缩略流上算 scene 分数找切点。分两遍是因为切点要在**每一帧**上算，
 * 而落盘只要间隔帧 —— 合成一遍的话要么切点漏检，要么落盘爆量。
 *
 * 能叫停（cancelLearnExtract）：正在跑的那一遍 ffmpeg 直接 kill，半截的帧删掉，返回 cancelled。
 */
export async function extractLearnFrames(request: LearnExtractRequest): Promise<LearnExtractResult> {
  const path = (request?.path ?? '').trim()
  if (!path || !existsSync(path)) {
    mainCount('learn.missingFile')
    return failResult(request, '参考文件不存在')
  }
  const sessionId = safeSession(request.sessionId)
  const dir = sessionDir(sessionId)
  activeExtracts.add(sessionId)
  cancelledSessions.delete(sessionId)
  try {
    return await mainSpan(
      'learn:extract',
      async () => {
        try {
          return await extractSession(request, path, sessionId, dir)
        } catch (error) {
          // 叫停不是故障：在 span 里面接住，别记成一次失败
          const stopped =
            error instanceof LearnCancelled || error instanceof FfmpegCancelledError || cancelledSessions.has(sessionId)
          if (!stopped) throw error
          mainCount('learn.cancelled')
          await rm(dir, { recursive: true, force: true }).catch(() => undefined)
          mainLog('learn', 'info', '学习复刻：抽帧已停止，半截的帧已删除', { src: basename(path) })
          return { ...failResult(request, '已停止抽帧'), cancelled: true }
        }
      },
      { slowMs: 120_000, data: { src: basename(path) } }
    )
  } catch (error) {
    mainCount('learn.failed')
    mainError('learn', '学习复刻抽帧失败', error, { src: path })
    return failResult(request, error instanceof Error ? error.message : '抽帧失败', dir)
  } finally {
    activeExtracts.delete(sessionId)
    runningChildren.delete(sessionId)
    cancelledSessions.delete(sessionId)
  }
}

/** 抽帧本体。叫停时各步抛 LearnCancelled / FfmpegCancelledError，由 extractLearnFrames 接住。 */
async function extractSession(
  request: LearnExtractRequest,
  path: string,
  sessionId: string,
  dir: string
): Promise<LearnExtractResult> {
  const control = extractControl(sessionId)
  const stopIfCancelled = (): void => {
    if (cancelledSessions.has(sessionId)) throw new LearnCancelled()
  }
  await rm(dir, { recursive: true, force: true }).catch(() => undefined)
  await mkdir(dir, { recursive: true })
  const info = await probeMedia(path)
  stopIfCancelled()
  const shortSide = request.shortSide ?? 360
  const requestedInterval = clampLearnInterval(request.frameInterval)

  // ── 静态图片：只出一张，镜头检测没有意义 ──
  // 动图（探测得到时长的 GIF / WebP / APNG）走视频那条路；视频容器探不到时长（浏览器录的 WebM）也照视频抽
  const animated = ANIMATED_EXT.test(path) && info.durationSec > 0.05
  const stillImage = (IMAGE_EXT.test(path) && !animated) || (!VIDEO_EXT.test(path) && !animated && info.durationSec <= 0.05)
  if (stillImage) {
    const target = join(dir, 'frame-00001.jpg')
    await runFfmpeg(
      ['-y', '-i', path, '-frames:v', '1', '-vf', scaleFilter(info, Math.max(shortSide, 720)), '-q:v', '3', target],
      undefined,
      { tag: 'learnImage', src: path },
      control
    )
    stopIfCancelled()
    const done = existsSync(target)
    const result: LearnExtractResult = {
      ok: done,
      message: done ? '参考图已读入' : '图片转换失败',
      sessionId,
      kind: 'image',
      dir,
      width: info.width,
      height: info.height,
      fps: 0,
      durationSec: 0,
      totalFrames: 1,
      requestedInterval,
      effectiveInterval: requestedInterval,
      frames: done ? [{ index: 0, frame: 0, timeSec: 0, path: target }] : [],
      cuts: [],
      hasAudio: false
    }
    sessions.set(sessionId, result)
    await writeIndex(dir, result)
    if (done) await rememberSession(sessionId, dir)
    return result
  }

  // ── 视频 ──
  const startSec = Math.max(0, Number(request.startSec) || 0)
  const available = Math.max(0, info.durationSec - startSec)
  const explicitSpan = Boolean(request.durationSec && request.durationSec > 0)
  const unknownLength = info.durationSec <= 0.05
  const capped = !explicitSpan && available > DEFAULT_SPAN_SEC
  const spanSec = explicitSpan
    ? unknownLength
      ? (request.durationSec as number)
      : Math.min(available, request.durationSec as number)
    : capped
      ? DEFAULT_SPAN_SEC
      : available
  const totalFrames = Math.max(1, Math.round(spanSec * info.fps))
  const maxFrames = Math.min(HARD_MAX_FRAMES, Math.max(1, Math.round(request.maxFrames ?? LEARN_DEFAULT_MAX_FRAMES)))
  const effectiveInterval = effectiveLearnInterval(totalFrames, requestedInterval, maxFrames)
  const seek = startSec > 0 ? ['-ss', startSec.toFixed(3)] : []
  // 时长探不到时也给个上限，不然切点检测那一遍会把整个文件解一遍
  const limit =
    explicitSpan || capped || unknownLength ? ['-t', (spanSec > 0 ? spanSec : DEFAULT_SPAN_SEC).toFixed(3)] : []

  mainLog('learn', 'info', '学习复刻：开始抽帧', {
    src: basename(path),
    时长秒: Number(spanSec.toFixed(2)),
    源fps: Number(info.fps.toFixed(3)),
    总帧: totalFrames,
    请求间隔: requestedInterval,
    实际间隔: effectiveInterval,
    上限: maxFrames
  })

  const stamps: number[] = []
  const frameStamps = stampCollector(stamps)
  await runFfmpeg(
    [
      '-y',
      ...seek,
      '-i',
      path,
      ...limit,
      '-an',
      '-vf',
      `select='not(mod(n\\,${effectiveInterval}))',showinfo,${scaleFilter(info, shortSide)}`,
      '-vsync',
      '0',
      '-frames:v',
      String(maxFrames),
      '-q:v',
      '4',
      join(dir, 'frame-%05d.jpg')
    ],
    frameStamps.push,
    { tag: 'learnFrames', src: path, interval: effectiveInterval },
    control
  )
  frameStamps.flush()
  stopIfCancelled()

  const frames: LearnFrame[] = []
  for (let index = 0; index < maxFrames; index += 1) {
    const file = join(dir, `frame-${String(index + 1).padStart(5, '0')}.jpg`)
    if (!existsSync(file)) break
    const local = stamps[index] ?? (index * effectiveInterval) / info.fps
    const timeSec = Number((startSec + Math.max(0, local)).toFixed(3))
    frames.push({ index, frame: Math.round(timeSec * info.fps), timeSec, path: file })
  }
  if (!frames.length) throw new Error('抽帧没有产出任何画面')

  // ── 镜头切换：scene 分数超过阈值的帧 ──
  const threshold = Math.min(0.6, Math.max(0.1, Number(request.sceneThreshold) || 0.3))
  const cutStamps: number[] = []
  const sceneStamps = stampCollector(cutStamps)
  try {
    await runFfmpeg(
      ['-y', ...seek, '-i', path, ...limit, '-an', '-vf', `scale=160:-2,select='gt(scene\\,${threshold})',showinfo`, '-f', 'null', '-'],
      sceneStamps.push,
      { tag: 'learnScenes', src: path },
      control
    )
    sceneStamps.flush()
  } catch (error) {
    // 叫停要往外抛；别的失败不影响学习本身，模型照样能从联系表里看出剪辑点，只是没有精确时刻
    if (error instanceof FfmpegCancelledError) throw error
    mainLog('learn', 'warn', '镜头切换检测失败，只返回抽帧结果', {
      detail: error instanceof Error ? error.message : String(error)
    })
  }
  stopIfCancelled()
  const cuts = [...new Set(cutStamps.map((value) => Number((startSec + Math.max(0, value)).toFixed(3))))]
    .filter((value) => value > startSec + 0.04)
    .sort((a, b) => a - b)

  const result: LearnExtractResult = {
    ok: true,
    message:
      `已按每 ${effectiveInterval} 帧读 1 帧抽了 ${frames.length} 张` +
      (effectiveInterval > requestedInterval
        ? `（设置是每 ${requestedInterval} 帧，但整段有 ${totalFrames} 帧，超过上限 ${maxFrames} 张，已等比放大间隔）`
        : '') +
      `，检测到 ${cuts.length} 个镜头切换` +
      (capped
        ? `。视频共 ${info.durationSec.toFixed(1)} 秒，默认只看了从 ${startSec.toFixed(1)} 秒起的 ${DEFAULT_SPAN_SEC} 秒；要看别的段落传 startSec / durationSec`
        : ''),
    sessionId,
    kind: 'video',
    dir,
    width: info.width,
    height: info.height,
    fps: Number(info.fps.toFixed(3)),
    durationSec: Number(spanSec.toFixed(3)),
    totalFrames,
    requestedInterval,
    effectiveInterval,
    frames,
    cuts,
    hasAudio: info.hasAudio
  }
  sessions.set(sessionId, result)
  await writeIndex(dir, result)
  await rememberSession(sessionId, dir)
  mainCount('learn.extracted')
  mainLog('learn', 'info', '学习复刻：抽帧完成', { 张数: frames.length, 切点: cuts.length, dir })
  return result
}

/**
 * index.json 里的帧路径换到实际找到它的目录下。
 * 整个工程文件夹挪过位置时，记下来的绝对路径就失效了；按文件名重新拼，也顺带保证只读会话目录里的文件。
 */
function rebased(session: LearnExtractResult, dir: string): LearnExtractResult {
  return {
    ...session,
    dir,
    frames: session.frames.map((frame) => ({ ...frame, path: join(dir, basename(String(frame.path ?? ''))) }))
  }
}

async function loadSession(sessionId: string): Promise<LearnExtractResult | null> {
  const id = safeSession(sessionId)
  const hit = sessions.get(id)
  if (hit) return hit
  /**
   * 找的顺序：当前工程缓存 → 「未保存工程」的缓存 → 登记表里记的目录。
   *
   * 常见路径：在还没保存的新工程里学了一段 → Ctrl+S 存盘（缓存根换成了工程目录）→ 重启；
   * 或者学完换了个工程接着聊（对话是全局的）。帧还在原来的缓存里，只找当前工程就会报「找不到这次学习的帧」。
   */
  const registered = (await readRegistry())[id]
  const candidates = [
    sessionDir(id),
    join(unsavedProjectCacheRoot(), generatedCategoryDef('learning').folder, id),
    // 登记表是自己写的，但仍只认「目录名就是这个 sessionId」的，别被改过的文件带去读别处
    ...(registered && basename(registered) === id ? [registered] : [])
  ]
  for (const dir of [...new Set(candidates)]) {
    try {
      const json = await readFile(join(dir, 'index.json'), 'utf8')
      const parsed = JSON.parse(json) as LearnExtractResult
      if (parsed && Array.isArray(parsed.frames)) {
        const session = rebased(parsed, dir)
        sessions.set(id, session)
        return session
      }
    } catch {
      // 这个位置没有 / 被清理了，试下一个
    }
  }
  return null
}

/** 按批读帧的 base64。 */
export async function readLearnFrames(request: LearnReadRequest): Promise<LearnReadResult> {
  const session = await loadSession(request?.sessionId)
  if (!session) return { ok: false, message: '找不到这次学习的帧（可能缓存已被清理，重新抽帧即可）', frames: [] }
  const from = Math.max(0, Math.round(Number(request.from) || 0))
  const count = Math.min(MAX_READ, Math.max(1, Math.round(Number(request.count) || 16)))
  const slice = session.frames.slice(from, from + count)
  const frames: LearnReadResult['frames'] = []
  for (const item of slice) {
    try {
      const data = (await readFile(item.path)).toString('base64')
      frames.push({ index: item.index, frame: item.frame, timeSec: item.timeSec, mime: 'image/jpeg', data })
    } catch (error) {
      mainLog('learn', 'warn', '读帧失败，跳过', { path: item.path, detail: error instanceof Error ? error.message : String(error) })
    }
  }
  if (slice.length && !frames.length) {
    // 这一批一张都读不到：多半是缓存被清理了。内存里的会话也丢掉，下次按磁盘重新找
    sessions.delete(safeSession(request.sessionId))
    return { ok: false, message: '这次学习的帧文件读不到了（可能缓存已被清理），重新 learn_open 抽帧即可', frames: [] }
  }
  return {
    ok: frames.length > 0,
    message: frames.length ? `读了第 ${from + 1}–${from + frames.length} 张（共 ${session.frames.length} 张）` : '这个范围里没有帧',
    frames,
    total: session.frames.length,
    fps: session.fps,
    cuts: session.cuts,
    effectiveInterval: session.effectiveInterval,
    kind: session.kind
  }
}
