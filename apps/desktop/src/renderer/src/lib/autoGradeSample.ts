import {
  deriveReferenceTarget,
  measureFrameStats,
  mergeFrameStats,
  planAutoGrade,
  type AutoGradePlan,
  type FrameStats,
  type GradeTarget
} from '@kb/project-schema'
import { previewLog } from '@kb/preview-engine'
import { mapLimit } from '../../../shared/concurrent'

/**
 * 给自动校色取样：抽帧 → 解码 → 测光。
 *
 * ## 为什么在渲染进程做，而不是主进程
 *
 * 测光要和**预览引擎看到的像素**是同一套色彩口径。抽帧交给主进程的 ffmpeg，
 * 但解码成像素这一步必须在渲染进程走 Chromium 的解码器 —— 和预览画布同一条路。
 * 换成主进程自己解，两边的 YUV→RGB 处理不一定一致，校出来的参数在预览里就是错的。
 *
 * ## 为什么抽帧而不是读预览画布
 *
 * 预览画布上的画面**已经叠了效果**（包括正在调的这层调色），拿它测光会形成反馈环：
 * 校色改变画面 → 再测光得到不同结果 → 再校色。取样必须来自**原始素材**。
 */

/** 一条素材的测光结果 */
export type AssetGradeSample = {
  assetId: string
  assetName: string
  /** 合并多帧后的统计 */
  stats: FrameStats
  /** 实际用上的帧数 */
  frames: number
}

/**
 * 取样用多少帧。
 *
 * 1 帧不够：那一帧可能正好是转场、闪光灯、或者主体被挡住。
 * 太多帧也没用 —— 测的是分布，3 帧已经能把单帧的偶然性平掉，
 * 而抽帧是整个流程里唯一慢的部分（每帧都要 seek + 解码）。
 */
const FRAMES_PER_ASSET = 3

/**
 * 解码时缩到多大。
 *
 * 测光只关心像素值的分布，不关心细节，所以缩小对结果几乎无影响，
 * 但 `getImageData` 的开销和面积成正比。240×426 约 10 万像素，
 * 配合 `stride` 采样足够稳定，一条素材三帧的测光在 10ms 量级。
 */
const SAMPLE_W = 240
const SAMPLE_H = 426

/** 把 JPEG base64 解成像素。失败返回 null —— 单帧解不出来不该让整条素材失败。 */
async function decodeToPixels(base64: string, mime: string): Promise<Uint8ClampedArray | null> {
  try {
    const response = await fetch(`data:${mime};base64,${base64}`)
    const blob = await response.blob()
    const bitmap = await createImageBitmap(blob)
    try {
      /**
       * 用 `resizeWidth/resizeHeight` 会走浏览器的缩放，比自己 drawImage 再读更快，
       * 但不是所有实现都支持，所以这里统一走 canvas，行为可预期。
       */
      const canvas = document.createElement('canvas')
      canvas.width = SAMPLE_W
      canvas.height = SAMPLE_H
      // willReadFrequently：这个画布唯一的用途就是马上被 getImageData 读走
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) return null
      ctx.drawImage(bitmap, 0, 0, SAMPLE_W, SAMPLE_H)
      return ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data
    } finally {
      // ImageBitmap 持有解码后的位图内存，不主动关的话要等 GC，几十条素材会堆起来
      bitmap.close()
    }
  } catch (error) {
    previewLog.log('autoGrade', 'warn', '单帧解码失败，已跳过', {
      detail: error instanceof Error ? error.message : String(error)
    })
    return null
  }
}

/** 一条素材的测光。拿不到任何有效帧时返回 null。 */
export async function sampleAssetStats(asset: {
  id: string
  name: string
  path: string
  durationSec?: number
}): Promise<AssetGradeSample | null> {
  const durationSec = Math.max(0.04, asset.durationSec ?? 0)
  /**
   * 取样点避开首尾。
   *
   * 首帧常是黑场或渐入，末帧常是渐出或转场残留 —— 两头都不代表这条素材的真实色彩，
   * 把它们算进去会让测光偏暗。这和 `inspect_assets` 的抽帧策略是同一个理由。
   */
  const timestampsSec: number[] = []
  for (let i = 0; i < FRAMES_PER_ASSET; i += 1) {
    timestampsSec.push(Number((durationSec * ((i + 1) / (FRAMES_PER_ASSET + 1))).toFixed(3)))
  }
  const extracted = await window.desktop.extractFrames({
    assetId: asset.id,
    filePath: asset.path,
    timestampsSec,
    ratios: timestampsSec.map((item) => item / durationSec)
  })
  if (!extracted.ok || !extracted.frames.length) return null
  const perFrame: Array<FrameStats | null> = []
  for (const frame of extracted.frames) {
    const pixels = await decodeToPixels(frame.base64, frame.mime)
    if (pixels) perFrame.push(measureFrameStats(pixels, { stride: 2 }))
  }
  const stats = mergeFrameStats(perFrame)
  if (!stats) return null
  return {
    assetId: asset.id,
    assetName: asset.name,
    stats,
    frames: perFrame.filter((item) => item !== null).length
  }
}

/** 一条素材的完整校色方案 */
export type AssetGradePlan = AssetGradeSample & { plan: AutoGradePlan }

/**
 * 给一批素材算校色方案。
 *
 * 两趟：
 * 1. 先把所有素材测一遍光
 * 2. 用**整批**的统计算出共同目标（`deriveReferenceTarget`），再逐条反解参数
 *
 * 第 2 趟必须等第 1 趟全部完成 —— 这是段间统一的关键。
 * 逐条独立校到固定基准的话，会把每段都拉向中性灰，肤色首先遭殃
 * （实测 22 条美妆素材，固定基准让平均暖冷偏差从 0.151 掉到 0.061，
 * 而朝群体中位数对齐是 0.165，性格保住了）。
 */
export async function planGradeForAssets(
  assets: Array<{ id: string; name: string; path: string; durationSec?: number }>,
  options: { strength?: number; concurrency?: number; anchorWeight?: number; target?: GradeTarget } = {}
): Promise<{
  plans: AssetGradePlan[]
  /** 测光失败的素材名（纯音频、文件损坏、解码不支持） */
  skipped: string[]
  /** 实际用上的共同目标 */
  target: GradeTarget
}> {
  const started = Date.now()
  const results = await mapLimit(assets, Math.max(1, options.concurrency ?? 4), (asset) =>
    sampleAssetStats(asset)
  )
  const samples: AssetGradeSample[] = []
  const skipped: string[] = []
  results.forEach((item, index) => {
    if (item.ok && item.value) samples.push(item.value)
    else skipped.push(assets[index]?.name ?? `第 ${index + 1} 条`)
  })
  // 调用方显式给了目标就用它（单段校正、或者要对齐到某个参考段），否则按整批算
  const target =
    options.target ??
    deriveReferenceTarget(
      samples.map((item) => item.stats),
      { anchorWeight: options.anchorWeight }
    )
  const plans = samples.map((sample) => ({
    ...sample,
    plan: planAutoGrade(sample.stats, { strength: options.strength, target })
  }))
  previewLog.log('autoGrade', 'info', '自动校色取样完成', {
    素材数: assets.length,
    测光成功: samples.length,
    跳过: skipped.length,
    收敛: plans.filter((item) => item.plan.converged).length,
    顶到能力上限: plans.filter((item) => item.plan.outcome === 'at-limit').length,
    耗时ms: Date.now() - started,
    共同目标: target
  })
  return { plans, skipped, target }
}
