import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { utilityProcess } from 'electron'
import { ROTO_EXT } from '../../../../packages/preview-engine/src/rotoCodec'
import {
  mattingRefineFromParams,
  normalizeAlgorithm,
  type MattingApplyRequest,
  type MattingApplyResult,
  type MattingProgress
} from '../shared/matting'
import type { CoverCutoutRequest, CoverCutoutResult } from '../shared/coverCutout'
import { resolveBinaries } from './ffmpeg'
import { mainLog } from './fileLog'
import { ALGORITHM_VERSION, checkHints } from './matting/algorithm'
import type { AlgorithmJob, AlgorithmReply, AlgorithmStats } from './matting/algorithmProtocol'
import algorithmEntry from './matting/algorithmWorker?modulePath'
import { probeAsset } from './media'
import { withModel } from './modelResources'
import { registerMediaRoot } from './paths'
import { projectCacheDir } from './storage'

const running = new Map<string, () => void>()
const draining = new Set<Promise<unknown>>()
let closing = false

export function cancelAlgorithmMatting(id: string): void {
  running.get(id)?.()
}

export function disposeAlgorithmMatting(): Promise<void> | undefined {
  closing = true
  for (const cancel of running.values()) cancel()
  if (draining.size) return Promise.allSettled([...draining]).then(() => undefined)
}

function aborted(): Error {
  return Object.assign(new Error('已取消纯算法抠像'), { name: 'AbortError' })
}

type Report = (p: MattingProgress) => void
function execute(job: AlgorithmJob, id: string, progress: Report): Promise<AlgorithmStats> {
  if (closing) throw aborted()
  return new Promise((resolve, reject) => {
    // Windows 下 node:worker_threads 有时已交回结果，terminate 后仍不发 exit。
    // 与 SAM 一样使用独立的 Electron 辅助进程，按任务释放 OpenCV 和编解码器。
    const worker = utilityProcess.fork(algorithmEntry, [], { serviceName: 'Algorithm Matting' })
    let settled = false
    let failure: Error | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    const idle = setTimeout(() => cancel(Error('纯算法抠像长时间无进度，已停止。请检查素材能否正常读取或缩短范围。')), 120000)
    function finish(stats?: AlgorithmStats, exited = false) {
      if (settled) return
      settled = true
      clearTimeout(idle)
      clearTimeout(timer)
      if (running.get(id) === cancel) running.delete(id)
      // done 只会在 finally 关闭所有管道、写完文件之后发送。下游还会核验临时文件。
      if (!exited) worker.kill()
      if (failure) reject(failure)
      else if (stats) resolve(stats)
      else reject(Error('纯算法抠像未返回结果'))
    }
    function cancel(reason = aborted()) {
      if (settled || failure) return
      failure = reason
      clearTimeout(idle)
      // 先让子进程关闭 FFmpeg 管道。同步的 OpenCV 调用未及时返回时再结束进程。
      timer = setTimeout(() => finish(), 1800)
      try {
        worker.postMessage('cancel')
      } catch {
        finish()
      }
    }
    running.set(id, cancel)
    worker.on('message', (reply: AlgorithmReply) => {
      if (settled) return
      if (reply.t === 'progress') {
        if (failure) return
        idle.refresh()
        progress({
          phase: reply.done === reply.total ? 'encode' : 'infer',
          percent: 1 + Math.floor((96 * reply.done) / reply.total),
          message: '纯算法抠像 · ' + reply.done + ' / ' + reply.total + ' 帧'
        })
        return
      }
      if (reply.t === 'error') failure ??= reply.cancelled ? aborted() : Error(reply.message)
      finish(reply.t === 'done' ? reply.stats : undefined)
    })
    worker.on('error', type => {
      failure ??= Error('纯算法抠像进程异常 ' + String(type))
      finish()
    })
    worker.once('exit', code => {
      if (settled) return
      failure ??= Error('纯算法抠像进程意外退出，退出码 ' + code)
      finish(undefined, true)
    })
    try {
      worker.postMessage(job)
    } catch (err) {
      failure = err instanceof Error ? err : Error(String(err))
      finish()
    }
  })
}

type Extra = { image?: 'image' | 'sticker'; object?: boolean; raw?: boolean }

async function generate(req: MattingApplyRequest, extra: Extra, report: Report, check: () => void) {
  if (closing) throw aborted()
  check()
  const { ffmpeg } = await resolveBinaries()
  if (!ffmpeg) throw Error('没有找到应用的 FFmpeg')
  const fps = Math.max(1, Math.min(120, Number(req.fps) || 30))
  const startSec = Math.max(0, req.startSec)
  const count = extra.image ? 1 : Math.round(req.durationSec * fps)
  if (!Number.isFinite(count) || count < 1 || count > 108000 || !Number.isFinite(startSec))
    throw Error('抠像时间范围无效')
  const file = req.sourcePath
  const source = await stat(file)
  const media = await probeAsset(file, fps)
  if (!media.width || !media.height) throw Error('无法读取素材宽高')
  const kind: AlgorithmJob['kind'] = extra.image || (req.output === 'roto' ? 'roto' : 'video')
  const long = extra.image ? 2048 : req.depthOcclusion ? 1920 : req.alphaPlate ? 448 : 1280
  const scale = Math.min(1, long / Math.max(media.width, media.height))
  const multiple = kind === 'video' ? 2 : 1
  const size = (v: number) => Math.max(multiple, Math.round((v * scale) / multiple) * multiple)
  const w = size(media.width),
    h = size(media.height)
  const still = media.kind === 'image'
  const audio = kind === 'video' && !still && Boolean(media.hasAudio && req.hasAudio)
  const dir = projectCacheDir(kind === 'image' ? 'cover' : 'matting', req.projectDir)
  const settings = normalizeAlgorithm(req.algorithm)
  const hints = checkHints(req.hints)
  const refine = mattingRefineFromParams(req.refine)
  const inputs = {
    file,
    kind,
    fps,
    startSec,
    count,
    w,
    h,
    settings,
    hints,
    audio,
    still,
    raw: !!extra.raw,
    object: !!extra.object || req.algorithmTarget === 'object',
    refine,
    vp9Alpha: !!media.alpha && /\.webm$/i.test(file),
    ...(kind === 'roto' ? { asset: req.assetId, key: req.key } : {})
  }
  const signature = createHash('sha256')
    .update(JSON.stringify(['algorithm', ALGORITHM_VERSION, source.size, source.mtimeMs, inputs]))
    .digest('hex')
    .slice(0, 32)
  const ext = extra.image ? '.png' : kind === 'roto' ? ROTO_EXT : '.webm'
  const out = join(dir, 'algorithm-' + signature + ext)
  const meta = out + '.json'
  const temp = join(dir, 'algorithm-' + randomUUID() + '.tmp' + ext)
  await mkdir(dir, { recursive: true })
  let stats: AlgorithmStats | undefined
  try {
    const data = JSON.parse(await readFile(meta, 'utf8'))
    const info = await stat(out)
    if (
      data.signature === signature &&
      info.size > 0 &&
      data.bytes === info.size &&
      data.mtimeMs === info.mtimeMs &&
      data.stats?.count === count &&
      data.stats?.w &&
      data.stats?.h
    )
      stats = data.stats
  } catch {
    /* 缓存不完整时重新计算 */
  }
  const cacheHit = Boolean(stats)
  check()
  if (!stats) {
    report({ phase: 'extract', percent: 1, message: '准备纯算法抠像 · CPU' })
    try {
      stats = await execute({ ...inputs, temp, ffmpeg }, req.jobId || randomUUID(), report)
      check()
      if (closing) throw aborted()
      const info = await stat(temp)
      if (!info.size || stats.count !== count) throw Error('纯算法抠像输出不完整')
      if (kind === 'video') {
        const video = await probeAsset(temp, fps)
        if (
          !video.alpha ||
          video.width !== w ||
          video.height !== h ||
          Boolean(video.hasAudio) !== audio ||
          Math.abs(video.durationSec * fps - count) > Math.max(1, fps * 0.02)
        )
          throw Error('透明视频尺寸、音轨、帧数或透明通道不符')
      }
      check()
      if (closing) throw aborted()
      await writeFile(
        temp + '.json',
        JSON.stringify(
          {
            signature,
            method: 'algorithm',
            sourcePath: file,
            effectId: 'fx-algorithm-matte',
            bytes: info.size,
            mtimeMs: info.mtimeMs,
            fps,
            w,
            h,
            startSec,
            count,
            settings,
            refine,
            stats
          },
          null,
          2
        )
      )
      await rename(temp, out)
      await rename(temp + '.json', meta)
    } finally {
      await Promise.all([temp, temp + '.json'].map(p => rm(p, { force: true }).catch(() => undefined)))
    }
  }
  check()
  registerMediaRoot(out)
  const message = (cacheHit ? '复用纯算法抠像缓存' : '纯算法抠像完成') + '（CPU，' + count + ' 帧）'
  mainLog('matting', 'info', message, {
    mode: settings.mode,
    cacheHit,
    route: stats.route,
    ms: stats.ms,
    lost: stats.lost
  })
  report({ phase: 'done', percent: 100, message })
  return { out, stats, cacheHit, message, fps, startSec, count, audio }
}

function enqueue(req: MattingApplyRequest, extra: Extra, report: Report, check: () => void) {
  return withModel(
    'algorithm',
    { key: req.jobId ? 'matting:' + req.jobId : undefined, detail: basename(req.sourcePath) },
    async () => {
      const work = generate(req, extra, report, check)
      draining.add(work)
      try {
        return await work
      } finally {
        draining.delete(work)
      }
    }
  )
}

export async function algorithmMatting(
  req: MattingApplyRequest,
  report: Report,
  check: () => void
): Promise<MattingApplyResult> {
  const { out, stats, cacheHit, message, fps, startSec, count, audio } = await enqueue(req, {}, report, check)
  const result: MattingApplyResult = { ok: true, method: 'algorithm', message, cacheHit }
  if (req.output === 'roto') {
    result.roto = {
      path: out,
      count,
      t0: startSec,
      t1: startSec + (count - 1) / fps,
      fps,
      w: stats.w,
      h: stats.h,
      lost: stats.lost
    }
  } else {
    result.asset = {
      path: out,
      name: (req.sourceName || basename(req.sourcePath)) + ' 纯算法抠像',
      width: stats.w,
      height: stats.h,
      durationSec: count / fps,
      durationFrames: count,
      nativeFps: fps,
      hasAudio: audio,
      alpha: true,
      mattingMethod: 'algorithm'
    }
  }
  return result
}

export async function algorithmImage(req: CoverCutoutRequest, sticker = false): Promise<CoverCutoutResult> {
  try {
    const { out, stats, cacheHit } = await enqueue(
      {
        effectId: 'fx-algorithm-matte',
        sourcePath: req.path,
        sourceName: basename(req.path),
        startSec: 0,
        durationSec: 1 / 30,
        fps: 30,
        algorithm: req.algorithm,
        hints: req.hints
      },
      { image: sticker ? 'sticker' : 'image', object: req.mode === 'object', raw: req.raw },
      () => {},
      () => {}
    )
    return {
      ok: true,
      path: out,
      width: stats.w,
      height: stats.h,
      share: stats.share,
      model: 'algorithm',
      modelName: '纯算法抠像（无需模型）',
      cached: cacheHit
    }
  } catch (error) {
    return { ok: false, reason: 'error', message: error instanceof Error ? error.message : String(error) }
  }
}
