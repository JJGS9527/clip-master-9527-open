/** 视频、逐帧遮罩和 AI 素材共用的 SAM 入口。输出、并发和取消由主进程掌管。 */
import { createHash } from 'node:crypto'
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { ROTO_EXT } from '../../../../packages/preview-engine/src/rotoCodec'
import { samPromptOf, SAM_MODEL_FILES } from '../shared/samModel'
import { normalizeMattingQuality, type MattingApplyRequest, type MattingApplyResult, type MattingProgress } from '../shared/matting'
import { faceModelBytes } from './faceDetect'
import { resolveBinaries } from './ffmpeg'
import { mainLog } from './fileLog'
import { probeAsset } from './media'
import { runSamVideo, samStatus } from './samService'
import { projectCacheDir } from './storage'

export async function customMatting(
  req: MattingApplyRequest, progress: (p: MattingProgress) => void, check: () => void
): Promise<MattingApplyResult> {
  const status = await samStatus()
  if (!status.installed) throw new Error('未安装完整的自定义抠像模型 SAM 2.1')
  const { ffmpeg } = await resolveBinaries()
  if (!ffmpeg) throw new Error('没有找到 FFmpeg')
  check()
  const fps = Math.max(1, Math.min(120, Number(req.fps) || 30))
  const startSec = Math.max(0, Number(req.startSec) || 0)
  const count = Math.max(1, Math.round(Number(req.durationSec) * fps))
  if (!Number.isFinite(count) || !Number.isFinite(startSec) || count > 30 * 60 * 60) throw new Error('抠像区间无效或过长')
  const source = await stat(req.sourcePath)
  const media = await probeAsset(req.sourcePath, fps)
  if (!media.width || !media.height) throw new Error('读不到画面尺寸')
  const quality = normalizeMattingQuality(req.customQuality)
  const long = req.depthOcclusion ? 1920 : req.alphaPlate ? 448 : quality === 'precise' ? 1280 : 960
  const scale = Math.min(1, long / Math.max(media.width, media.height))
  const w = Math.max(2, Math.round(media.width * scale / 2) * 2)
  const h = Math.max(2, Math.round(media.height * scale / 2) * 2)
  const still = media.kind === 'image'
  const roto = req.output === 'roto' ? { asset: req.assetId, key: req.key } : undefined
  const audio = !still && !roto && Boolean(req.hasAudio && media.hasAudio)
  const b = req.hints?.box
  const prompt = samPromptOf({
    rect: b ? [b.x, b.y, b.x + b.w, b.y + b.h] : null,
    fg: req.hints?.fg?.map(s => s.points) ?? [],
    bg: req.hints?.bg?.map(s => s.points) ?? []
  }, w / h)
  const dir = projectCacheDir('matting', req.projectDir)
  const model = await Promise.all(SAM_MODEL_FILES.map(async f => (await stat(join(status.dir, f.name))).mtimeMs))
  const signature = createHash('sha256').update(JSON.stringify([
    'custom-v2', status.dir, model, req.sourcePath, source.size, source.mtimeMs,
    startSec, count, fps, w, h, quality, prompt, req.refine, audio, roto
  ])).digest('hex').slice(0, 32)
  await mkdir(dir, { recursive: true })
  const out = join(dir, 'sam-' + signature + (roto ? ROTO_EXT : '.webm'))
  const metaPath = out + '.json'
  let cacheHit = false
  let bytes = 0
  try {
    const meta = JSON.parse(await readFile(metaPath, 'utf8'))
    const file = await stat(out)
    cacheHit = file.isFile() && file.size > 0 && file.size === meta.bytes && meta.signature === signature && meta.count === count && file.mtimeMs === meta.mtimeMs
  } catch { /* 无完整缓存 */ }
  check()
  let created = false
  let stats: Awaited<ReturnType<typeof runSamVideo>> | undefined
  try {
    if (!cacheHit) {
      progress({ phase: 'infer', percent: 1, message: '正在准备自定义抠像（SAM 2.1）…' })
      const auto = !prompt.box && !prompt.points.some(p => p.label === 1)
      stats = await runSamVideo(status.dir, req.jobId || '', {
        file: req.sourcePath, ffmpeg, startSec, count, fps, w, h, quality, audio, still, roto,
        out, prompt, refine: req.refine, faceModel: auto ? faceModelBytes() ?? undefined : undefined
      }, p => {
        const writing = p.phase === 'write'
        progress({
          phase: writing ? 'encode' : 'infer',
          percent: 1 + Math.floor(97 * p.done / Math.max(1, p.total)),
          message: writing ? '正在保存自定义抠像…' : '自定义抠像 · ' + p.done + ' / ' + p.total + ' 帧'
        })
      })
      created = true
      check()
      const file = await stat(out)
      bytes = file.size
      if (!bytes || stats.count !== count) throw new Error('抠像输出不完整')
      await writeFile(metaPath, JSON.stringify({
        signature, bytes, mtimeMs: file.mtimeMs, sourcePath: req.sourcePath, effectId: 'fx-auto-matte',
        method: 'custom', quality, fps, w, h, startSec, prompt, refine: req.refine,
        ...stats, createdAt: new Date().toISOString()
      }, null, 2))
    }
    check()
    const message = (cacheHit ? '复用自定义抠像缓存' : '自定义抠像完成') + '（SAM 2.1，' + count + ' 帧）'
    const result: MattingApplyResult = { ok: true, method: 'custom', cacheHit, message }
    if (roto) {
      result.roto = { path: out, count, t0: startSec, t1: startSec + (count - 1) / fps, w, h, fps, lost: 0 }
    } else {
      const asset = await probeAsset(out, fps)
      if (!asset.alpha || asset.width !== w || asset.height !== h || Math.abs(asset.durationSec * fps - count) > Math.max(1, 0.02 * fps)) {
        throw new Error('透明视频的尺寸、时长或透明通道校验失败')
      }
      result.asset = {
        path: out, name: (req.sourceName || basename(req.sourcePath)) + ' 自定义抠像',
        width: w, height: h, durationSec: count / fps, durationFrames: count, nativeFps: fps,
        hasAudio: Boolean(asset.hasAudio), alpha: true, mattingMethod: 'custom'
      }
    }
    check()
    mainLog('matting', 'info', message, { out, cacheHit, quality, inferred: stats?.inferred, ms: stats?.ms })
    progress({ phase: 'done', percent: 100, message })
    return result
  } catch (e) {
    if (created) {
      await rm(out, { force: true }).catch(() => undefined)
      await rm(metaPath, { force: true }).catch(() => undefined)
    }
    throw e
  }
}
