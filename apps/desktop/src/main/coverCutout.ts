/**
 * 封面的一键抠图（抠人像 / 抠主体）：解码 → 分割模型出遮罩 → 清碎块 → 乘进透明度 → 同样大小的透明 PNG 存进工程缓存「封面」。
 *
 * 和贴纸抠图（stickerCutout.ts）的区别：
 * - 不裁边：封面里的图框是排好版的，换成同样大小的透明图，框和取景都不跳；
 * - 不按「满幅实景」拒绝：人像特写顶到画面边是常事（贴纸抠图会把它当成「整张都是主体」）；只有什么都没认出来才算失败；
 * - 抠人像时人像专用模型优先（BiRefNet Portrait / RMBG 2.0 / U²-Net Human），抠物件时通用物体模型优先。
 *
 * 推理复用 objectSegment.ts（同一个 ONNX 会话缓存和排队）；结果按「源文件 + 大小 + 修改时间 + 模型 + 档位」缓存。
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { mkdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { PNG } from 'pngjs'
import { loadApiSettings } from './apiSettingsStore'
import { runFfmpeg } from './ffmpeg'
import { mainCount, mainError, mainLog } from './fileLog'
import { resolveMattingModelPath } from './localRuntime'
import { segmentObject, type SegModelInfo } from './objectSegment'
import { registerMediaRoot, tempWorkDir } from './paths'
import { projectCacheDir } from './storage'
import {
  COVER_CUTOUT_MODEL_NAMES,
  COVER_OBJECT_MODELS,
  COVER_PERSON_MODELS,
  type CoverCutoutMode,
  type CoverCutoutRequest,
  type CoverCutoutResult
} from '../shared/coverCutout'
import { segCleanup, segFamily } from '../shared/objectSegment'

/** 算法改了就加一：旧缓存作废 */
const ALGO_VERSION = 1
/** 解码时的长边上限（模型按 1024 推理，封面导出长边 1080～1920） */
const MAX_SIDE = 2048

async function findModel(mode: CoverCutoutMode): Promise<SegModelInfo | null> {
  try {
    const settings = await loadApiSettings()
    const dir = settings.providers.matting.fields.modelDir?.trim() || ''
    if (!dir || !existsSync(dir)) return null
    for (const id of mode === 'person' ? COVER_PERSON_MODELS : COVER_OBJECT_MODELS) {
      const path = resolveMattingModelPath(dir, id)
      if (!path) continue
      const st = statSync(path)
      return { id, name: COVER_CUTOUT_MODEL_NAMES[id] ?? id, family: segFamily(id), path, bytes: st.size, mtimeMs: st.mtimeMs }
    }
  } catch (error) {
    mainError('coverCutout', '找抠图模型失败', error)
  }
  return null
}

export async function cutoutCoverImage(request: CoverCutoutRequest): Promise<CoverCutoutResult> {
  const path = typeof request?.path === 'string' ? request.path : ''
  const mode: CoverCutoutMode = request?.mode === 'object' ? 'object' : 'person'
  const raw = request?.raw === true
  if (!path || !existsSync(path)) return { ok: false, reason: 'error', message: `找不到图片：${path || '（没给路径）'}` }
  const model = await findModel(mode)
  if (!model) {
    mainCount('coverCutout.noModel')
    return {
      ok: false,
      reason: 'nomodel',
      message:
        mode === 'person'
          ? '还没有抠图模型：到 设置 → API 配置 → AI 抠像 下载「BiRefNet Portrait」（抠人像最好）或「BiRefNet Lite」，下完再点一次'
          : '还没有抠图模型：到 设置 → API 配置 → AI 抠像 下载「BiRefNet Lite」或「IS-Net」，下完再点一次'
    }
  }
  const stat = statSync(path)
  const key = createHash('sha1')
    .update(`${path}|${stat.size}|${stat.mtimeMs}|${model.id}:${model.bytes}|${mode}${raw ? '|raw' : ''}|v${ALGO_VERSION}`)
    .digest('hex')
    .slice(0, 16)
  const dir = projectCacheDir('cover')
  const outPath = join(dir, `cutout-${key}.png`)
  const metaPath = join(dir, `cutout-${key}.json`)
  if (existsSync(outPath) && existsSync(metaPath)) {
    try {
      const meta = JSON.parse(readFileSync(metaPath, 'utf8')) as CoverCutoutResult
      if (meta.ok) {
        registerMediaRoot(outPath)
        return { ...meta, path: outPath, cached: true }
      }
    } catch {
      // 缓存坏了就重抠
    }
  }
  const started = Date.now()
  const work = tempWorkDir('kb-sticker', `cover-${key}`)
  await mkdir(work, { recursive: true })
  const decoded = join(work, 'in.png')
  try {
    await runFfmpeg(
      [
        '-y',
        '-i',
        path,
        '-frames:v',
        '1',
        '-vf',
        `scale=w='min(iw,${MAX_SIDE})':h='min(ih,${MAX_SIDE})':force_original_aspect_ratio=decrease:flags=lanczos,format=rgba`,
        '-pix_fmt',
        'rgba',
        decoded
      ],
      undefined,
      { 阶段: '封面抠图解码', 源: path }
    )
    const png = PNG.sync.read(readFileSync(decoded))
    const alpha = await segmentObject(png.data, png.width, png.height, model)
    // 离主体很远的碎渣（背景里的反光、远处路人的一角）清掉
    const cleaned = segCleanup(alpha, png.width, png.height)
    const px = png.data
    let fg = 0
    for (let i = 0; i < alpha.length; i += 1) {
      // raw：只要模型的遮罩（抠像窗口拿它当底稿，原图自带的透明度应用时再算）
      const a = raw ? (alpha[i] as number) : Math.round(((px[i * 4 + 3] as number) * (alpha[i] as number)) / 255)
      px[i * 4 + 3] = a
      if (a >= 128) fg += 1
    }
    const share = alpha.length ? fg / alpha.length : 0
    if (share < 0.005) {
      mainCount('coverCutout.empty')
      mainLog('coverCutout', 'warn', '封面抠图没认出主体', { 源: path, 模型: model.id, mode, 占比: share })
      return {
        ok: false,
        reason: 'empty',
        message: `${model.name} 在这张图里没认出${mode === 'person' ? '人' : '主体'}（${mode === 'person' ? '换成「抠主体」试试，或者' : ''}换一张主体更清楚的图）`
      }
    }
    writeFileSync(outPath, PNG.sync.write(png))
    registerMediaRoot(outPath)
    const result: CoverCutoutResult = { ok: true, path: outPath, width: png.width, height: png.height, model: model.id, modelName: model.name, share }
    writeFileSync(metaPath, JSON.stringify(result), 'utf8')
    mainCount(`coverCutout.ok.${mode}`)
    mainLog('coverCutout', 'info', '封面抠图完成', {
      源: path,
      尺寸: `${png.width}x${png.height}`,
      模型: model.id,
      mode,
      raw,
      主体占比: Math.round(share * 1000) / 1000,
      去掉碎块: cleaned.removed,
      ms: Date.now() - started
    })
    return result
  } catch (error) {
    mainCount('coverCutout.error')
    mainError('coverCutout', '封面抠图失败', error, { 源: path, 模型: model.id, mode })
    return { ok: false, reason: 'error', message: `抠图没成功：${error instanceof Error ? error.message : String(error)}` }
  } finally {
    await rm(work, { recursive: true, force: true }).catch(() => undefined)
  }
}
