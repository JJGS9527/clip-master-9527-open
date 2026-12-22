/**
 * 封面的 AI 自定义抠像（封面编辑器里的抠像窗口）：主进程这边只做两件事 ——
 *
 * - maskSource：给窗口一张不透明的预览图（JPG，透明处原来的颜色照样显示）+ 输出尺寸 + 原图有没有透明度；
 *   再次修改这里抠出来的图（cutout-*.png）时，被抠掉的部分在预览里看得见，能用保留笔找回来。
 * - maskApply：渲染进程给的遮罩（1024 长边）放大到原图尺寸 → 按原图明暗边缘贴合一遍（快速导向滤波）→ 乘进透明度
 *   → 同样大小的透明 PNG 存进工程缓存「封面」（不裁边：封面里的图框和取景都不跳）。
 *
 * 合成不在渲染进程做：canvas 存 PNG 会把透明处的 RGB 清零，下次再改就找不回来了；这里用 pngjs 原样写。
 * 点选 / 框选的分割走 SAM 2.1（samService，同一帧只编码一次），自动人像 / 主体走一键抠图（coverCutout.ts，raw 模式）。
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { mkdir, rm } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { PNG } from 'pngjs'
import { runFfmpeg } from './ffmpeg'
import { mainCount, mainError, mainLog } from './fileLog'
import { registerMediaRoot, tempWorkDir } from './paths'
import { fastGuidedFilter, resizeBilinear } from './sam/samCore'
import { projectCacheDir } from './storage'
import type { CoverMaskApplyRequest, CoverMaskApplyResult, CoverMaskSourceRequest, CoverMaskSourceResult } from '../shared/coverCutout'
import { generatedCategoryDef } from '../shared/storage'

/** 算法改了就加一：旧缓存作废 */
const ALGO_VERSION = 1
/** 解码时的长边上限（和一键抠图一致） */
const MAX_SIDE = 2048
/** 预览图长边上限（窗口里显示用） */
const PREVIEW_SIDE = 1600
/** 遮罩尺寸的合理范围（渲染进程按 1024 长边给） */
const MASK_MIN = 8
const MASK_MAX = 4096

/** 这张图是不是这里（一键抠图 / 自定义抠像）抠出来的：工程缓存「封面」里的 cutout-<16 位十六进制>.png */
export function isOurCutout(path: string): boolean {
  return /^cutout-[0-9a-f]{16}\.png$/i.test(basename(path)) && basename(dirname(path)) === generatedCategoryDef('cover').folder
}

/** 原图 → RGBA（长边不超过 2048），走 ffmpeg：JPG / PNG / WebP / HEIC 截图都能读 */
async function decodeRgba(path: string, work: string, stage: string): Promise<PNG> {
  const decoded = join(work, 'in.png')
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
    { 阶段: stage, 源: path }
  )
  return PNG.sync.read(readFileSync(decoded))
}

function anyTransparent(px: Uint8Array | Buffer): boolean {
  for (let i = 3; i < px.length; i += 4) if ((px[i] as number) < 255) return true
  return false
}

function sourceKey(path: string, extra: string): string {
  const stat = statSync(path)
  return createHash('sha1').update(`${path}|${stat.size}|${stat.mtimeMs}|${extra}|v${ALGO_VERSION}`).digest('hex').slice(0, 16)
}

export async function coverMaskSource(request: CoverMaskSourceRequest): Promise<CoverMaskSourceResult> {
  const path = typeof request?.path === 'string' ? request.path : ''
  if (!path || !existsSync(path)) return { ok: false, message: `找不到图片：${path || '（没给路径）'}` }
  const key = sourceKey(path, 'source')
  const dir = projectCacheDir('cover')
  const preview = join(dir, `matte-src-${key}.jpg`)
  const metaPath = join(dir, `matte-src-${key}.json`)
  if (existsSync(preview) && existsSync(metaPath)) {
    try {
      const meta = JSON.parse(readFileSync(metaPath, 'utf8')) as CoverMaskSourceResult
      if (meta.ok) {
        registerMediaRoot(preview)
        return { ...meta, preview }
      }
    } catch {
      // 缓存坏了就重做
    }
  }
  const started = Date.now()
  const work = tempWorkDir('kb-sticker', `matte-src-${key}`)
  await mkdir(work, { recursive: true })
  try {
    const png = await decodeRgba(path, work, '抠像窗口解码')
    const hasAlpha = anyTransparent(png.data)
    // 预览从解码出来的 RGBA 转：转 JPG 时透明度直接丢掉（不和黑底混），透明处原来的颜色照样留着
    await runFfmpeg(
      [
        '-y',
        '-i',
        join(work, 'in.png'),
        '-frames:v',
        '1',
        '-vf',
        `scale=w='min(iw,${PREVIEW_SIDE})':h='min(ih,${PREVIEW_SIDE})':force_original_aspect_ratio=decrease:flags=lanczos`,
        '-q:v',
        '3',
        preview
      ],
      undefined,
      { 阶段: '抠像窗口预览图', 源: path }
    )
    registerMediaRoot(preview)
    const result: CoverMaskSourceResult = { ok: true, preview, width: png.width, height: png.height, hasAlpha, ours: isOurCutout(path) }
    writeFileSync(metaPath, JSON.stringify(result), 'utf8')
    mainLog('coverMatte', 'info', '抠像窗口预览图就绪', { 源: path, 尺寸: `${png.width}x${png.height}`, hasAlpha, ours: result.ours, ms: Date.now() - started })
    return result
  } catch (error) {
    mainCount('coverMatte.sourceError')
    mainError('coverMatte', '抠像窗口读图失败', error, { 源: path })
    return { ok: false, message: `读不了这张图：${error instanceof Error ? error.message : String(error)}` }
  } finally {
    await rm(work, { recursive: true, force: true }).catch(() => undefined)
  }
}

export async function coverMaskApply(request: CoverMaskApplyRequest): Promise<CoverMaskApplyResult> {
  const path = typeof request?.path === 'string' ? request.path : ''
  if (!path || !existsSync(path)) return { ok: false, message: `找不到图片：${path || '（没给路径）'}` }
  const w = Math.round(Number(request?.w))
  const h = Math.round(Number(request?.h))
  const mask = request?.mask
  if (!(mask instanceof Uint8Array) || !Number.isFinite(w) || !Number.isFinite(h) || w < MASK_MIN || h < MASK_MIN || w > MASK_MAX || h > MASK_MAX || mask.length !== w * h) {
    return { ok: false, message: '遮罩数据不对（尺寸和像素数对不上）' }
  }
  const snap = request.snap !== false
  const maskHash = createHash('sha1').update(mask).digest('hex').slice(0, 16)
  const key = sourceKey(path, `apply|${w}x${h}|${maskHash}|${snap ? 'snap' : 'raw'}`)
  const dir = projectCacheDir('cover')
  const outPath = join(dir, `cutout-${key}.png`)
  const started = Date.now()
  const work = tempWorkDir('kb-sticker', `matte-${key}`)
  await mkdir(work, { recursive: true })
  try {
    const png = await decodeRgba(path, work, '抠像应用解码')
    const W = png.width
    const H = png.height
    const px = png.data
    const n = W * H
    // 遮罩 0..1 → 原图尺寸
    const small = new Float32Array(w * h)
    for (let i = 0; i < small.length; i += 1) small[i] = (mask[i] as number) / 255
    let p = resizeBilinear(small, w, h, W, H)
    if (snap) {
      // 引导图：原图灰度。半径按长边约 1/340（2048 长边是 6 像素，和 SAM 在 1024 上的 1/170 是同一个物理宽度）
      const guide = new Float32Array(n)
      for (let i = 0, j = 0; i < n; i += 1, j += 4) guide[i] = ((px[j] as number) * 0.299 + (px[j + 1] as number) * 0.587 + (px[j + 2] as number) * 0.114) / 255
      const r = Math.max(2, Math.round(Math.max(W, H) / 340))
      const q = fastGuidedFilter(guide, p, W, H, r, 1e-3)
      // 滤完稍微拉陡一点（导向滤波会把边缘摊宽）
      for (let i = 0; i < n; i += 1) q[i] = (q[i] - 0.5) * 1.2 + 0.5
      p = q
    }
    // 这里抠出来的图：遮罩就是新的透明度（整个换掉，抠掉的能找回来）；别人带透明度的图：乘上原来的（透明处本来就没东西）
    const replace = isOurCutout(path)
    let fg = 0
    for (let i = 0; i < n; i += 1) {
      const v = Math.min(1, Math.max(0, p[i] as number))
      const m = v < 0.012 ? 0 : v > 0.988 ? 255 : Math.round(v * 255)
      const a = replace ? m : Math.round(((px[i * 4 + 3] as number) * m) / 255)
      px[i * 4 + 3] = a
      if (a >= 128) fg += 1
    }
    const share = n ? fg / n : 0
    if (share < 0.002) {
      mainCount('coverMatte.empty')
      return { ok: false, message: '整张图都被抠掉了：先点一下要保留的主体，或者用保留笔涂出来' }
    }
    if (!existsSync(outPath)) writeFileSync(outPath, PNG.sync.write(png))
    registerMediaRoot(outPath)
    mainCount('coverMatte.apply')
    mainLog('coverMatte', 'info', '自定义抠像已应用', {
      源: path,
      尺寸: `${W}x${H}`,
      遮罩: `${w}x${h}`,
      贴合: snap,
      替换透明度: replace,
      保留占比: Math.round(share * 1000) / 1000,
      ms: Date.now() - started
    })
    return { ok: true, path: outPath, width: W, height: H, share }
  } catch (error) {
    mainCount('coverMatte.error')
    mainError('coverMatte', '自定义抠像应用失败', error, { 源: path, 遮罩: `${w}x${h}` })
    return { ok: false, message: `抠像没应用上：${error instanceof Error ? error.message : String(error)}` }
  } finally {
    await rm(work, { recursive: true, force: true }).catch(() => undefined)
  }
}
