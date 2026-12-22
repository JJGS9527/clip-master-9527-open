import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'

import { join } from 'node:path'
import { runFfmpeg } from './ffmpeg'
import { mainCount, mainError, mainLog, mainSpan } from './fileLog'
import { tempWorkDir } from './paths'
import { depthMap } from './depthService'

/**
 * 画布节点的无损图像操作（裁剪 / 放大）。
 *
 * 为什么走主进程 + ffmpeg：
 * - **不能**在渲染层把结果做成 base64 塞回节点：canvasStore 会把节点写进 localStorage，
 *   一张 1024² 图 1–2MB，几个节点就撑爆配额，整个画布存不下来。
 * - ffmpeg 已是项目现有依赖（`main/ffmpeg.ts` 已有解析与执行），crop/scale 都是内置滤镜，**零新依赖**；
 *   sharp 需要新装 native 包，而本机网络不通。
 *
 * 输出统一写到系统临时目录，返回**文件路径**给渲染层（节点只存路径，和生成图一致）。
 */
export type ImageCropBox = {
  /** 全部是 0~1 的比例（相对原图） */
  x: number
  y: number
  w: number
  h: number
}

export type ImageTransformRequest = {
  path: string
  crop?: ImageCropBox
  /** 放大倍率，1 或省略表示不放大；建议 1.5 / 2 / 4 */
  scale?: number
  /** 可选自定义输出目录，默认系统临时目录下的 kb-canvas-edit */
  outputDir?: string
  /** 允许先试 ESRGAN 真超分（模型目录里有 upscale_models 才有效） */
  allowAiUpscale?: boolean
}

export type ImageTransformResult = {
  ok: boolean
  path?: string
  message: string
  /** 实际用的放大方式。UI 拿它写文案，别再把插值说成 AI 放大 */
  upscaler?: 'esrgan' | 'lanczos'
}

/** 构图控制图的提取方式：前三种是 ffmpeg 内置滤镜（不要模型），depth 用万物生长那个深度模型（main/depthService.ts） */
export type ImagePreprocessMode = 'canny' | 'sobel' | 'wires' | 'depth'

export type ImagePreprocessRequest = {
  path: string
  mode: ImagePreprocessMode
  /**
   * 反色。
   * canny 原始输出是黑底白线（ControlNet Canny 要的就是这个），
   * 反色后变白底黑线，只是看着顺眼；喂给模型时别开。
   */
  invert?: boolean
  /** canny 双阈值（0~1）：低的抓细节，高的定主轮廓 */
  low?: number
  high?: number
}

/**
 * 把渲染层画好的蒙版落成 PNG 文件。
 *
 * 为什么必须落盘：sd-cli 只吃文件路径，而渲染层手里是 canvas 像素。
 * 也不能把 base64 塞进节点 —— 画布节点会进 localStorage，一张 1024² 的图就能撑爆配额。
 *
 * 蒙版约定（实测确认）：**白 = 重绘，黑 = 保留**。渲染层负责按这个极性画，
 * 这里只管写文件，不做取反 —— 极性的真源放在一处，两边都改就会互相抵消。
 */
export async function writeMaskPng(bytes: Uint8Array): Promise<ImageTransformResult> {
  if (!bytes?.length) {
    mainLog('imageTools', 'warn', '蒙版字节为空，拒绝写文件')
    return { ok: false, message: '蒙版是空的' }
  }
  const dir = tempWorkDir('kb-canvas-mask')
  try {
    mkdirSync(dir, { recursive: true })
    const target = join(dir, `mask-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.png`)
    writeFileSync(target, bytes)
    const size = statSync(target).size
    mainLog('imageTools', 'info', '蒙版已写入', { target, 字节: size })
    if (size < 100) {
      mainError('imageTools', '蒙版文件异常小，可能没画上东西', undefined, { target, 字节: size })
      return { ok: false, message: '蒙版文件异常（几乎是空的）' }
    }
    return { ok: true, path: target, message: '蒙版已保存' }
  } catch (error) {
    mainCount('imageTools.maskWriteFailed')
    mainError('imageTools', '写蒙版失败', error, { dir })
    return { ok: false, message: error instanceof Error ? error.message : '写蒙版失败' }
  }
}

function editOutputPath(request: ImageTransformRequest): string {
  const dir = request.outputDir?.trim() || tempWorkDir('kb-canvas-edit')
  try {
    mkdirSync(dir, { recursive: true })
  } catch (error) {
    mainLog('imageTools', 'warn', '输出目录创建失败，后续写入可能失败', {
      dir,
      detail: error instanceof Error ? error.message : String(error)
    })
  }
  return join(dir, `edit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.png`)
}

export async function transformImage(request: ImageTransformRequest): Promise<ImageTransformResult> {
  const source = request.path?.trim()
  mainLog('imageTools', 'info', '收到图像处理请求', {
    path: source,
    存在: source ? existsSync(source) : false,
    crop: request.crop,
    scale: request.scale,
    outputDir: request.outputDir
  })
  if (!source) {
    mainLog('imageTools', 'warn', '缺少图片路径，直接返回失败')
    return { ok: false, message: '缺少图片路径' }
  }
  if (!existsSync(source)) {
    // 画布节点存的是路径，源文件被删/移动后这里必然失败，点名比 ffmpeg 的报错清楚
    mainError('imageTools', '源图片不存在', undefined, { path: source })
    return { ok: false, message: `源图片不存在：${source}` }
  }
  const filters: string[] = []
  const crop = request.crop
  if (crop) {
    const x = Math.min(0.95, Math.max(0, crop.x))
    const y = Math.min(0.95, Math.max(0, crop.y))
    const w = Math.min(1 - x, Math.max(0.05, crop.w))
    const h = Math.min(1 - y, Math.max(0.05, crop.h))
    // ffmpeg 表达式取整，否则浮点宽高会被拒
    filters.push(`crop=floor(iw*${w}):floor(ih*${h}):floor(iw*${x}):floor(ih*${y})`)
  }
  const scale = request.scale ?? 1
  const wantsUpscale = Number.isFinite(scale) && scale > 1.001

  /**
   * 纯放大（没有裁剪）时先试 ESRGAN 真超分。
   *
   * 只在「纯放大」这一种情况走：混着裁剪的话得先裁再超分，那是两次子进程，
   * 收益不值当这个复杂度 —— 这时老老实实用一条 ffmpeg 滤镜链。
   * 超分模型的倍率是模型定的（一般 4×），所以这里不承诺用户点的那个倍数，
   * 由返回的 upscaler 字段让 UI 如实说明。
   */
  if (wantsUpscale && !crop && request.allowAiUpscale) {
    const target = editOutputPath(request)
    const { upscaleWithEsrgan } = await import('./sdGenerate')
    const esrgan = await upscaleWithEsrgan(source, target)
    if (esrgan?.ok) {
      mainLog('imageTools', 'info', '放大走了 ESRGAN 真超分', { target, 说明: esrgan.message })
      return { ok: true, path: target, message: esrgan.message, upscaler: 'esrgan' }
    }
    if (esrgan && !esrgan.ok) {
      // 有模型但跑失败了：不静默吞掉，记一条再退回插值
      mainLog('imageTools', 'warn', 'ESRGAN 超分失败，退回 lanczos 插值', { 原因: esrgan.message })
    }
  }

  if (wantsUpscale) {
    const k = Math.min(8, Math.max(1.05, scale))
    filters.push(`scale=floor(iw*${k}):floor(ih*${k}):flags=lanczos`)
  }
  if (!filters.length) {
    mainLog('imageTools', 'warn', '裁剪和放大都没给（或放大倍率≈1），无操作可做', {
      crop: request.crop,
      scale: request.scale
    })
    return { ok: false, message: '没有需要执行的操作（裁剪或放大至少给一个）' }
  }

  const target = editOutputPath(request)
  mainLog('imageTools', 'debug', '滤镜链已拼好', { filters: filters.join(','), target })
  try {
    await mainSpan(
      'imageTools:transform',
      () =>
        runFfmpeg(['-y', '-i', source, '-vf', filters.join(','), '-frames:v', '1', target], undefined, {
          阶段: '画布图像处理',
          源: source,
          滤镜: filters.join(',')
        }),
      { slowMs: 30_000, data: { filters: filters.join(',') } }
    )
    let bytes = -1
    try {
      bytes = statSync(target).size
    } catch {
      bytes = -1
    }
    if (bytes <= 0) {
      // 退出码 0 但没产出文件/空文件：节点会拿到一个打不开的路径
      mainError('imageTools', 'ffmpeg 报成功但输出文件缺失或为空', undefined, { target, bytes })
      mainCount('imageTools.emptyOutput')
      return { ok: false, message: '处理完成但没有产出有效文件' }
    }
    mainLog('imageTools', 'info', '图像处理完成', { target, 字节: bytes, 放大方式: wantsUpscale ? 'lanczos' : '-' })
    return {
      ok: true,
      path: target,
      // 文案如实说明：插值是把像素拉大，不补细节，不能叫「AI 放大」
      message: wantsUpscale ? '已用 lanczos 插值放大（非 AI 超分，不会补细节）' : '处理完成',
      upscaler: wantsUpscale ? 'lanczos' : undefined
    }
  } catch (error) {
    mainCount('imageTools.failed')
    mainError('imageTools', '图像处理失败', error, {
      源: source,
      滤镜: filters.join(','),
      target
    })
    return { ok: false, message: error instanceof Error ? error.message : '图像处理失败' }
  }
}

/**
 * 从一张图提取「构图控制图」：线稿 / 软边缘 / 线框。
 *
 * 为什么能用 ffmpeg 做完：canny、sobel、gblur 都是 ffmpeg 内置滤镜
 * （本机 ffmpeg 已确认带 edgedetect 和 sobel），**不需要任何模型**。
 * ControlNet 的 canny / lineart / softedge 预处理器做的就是这件事。
 *
 * 极性（实测确认，不是照抄文档）：
 * - `edgedetect=mode=canny` 原始输出是**黑底白线**，这正是 ControlNet Canny 要的输入；
 * - 加 `negate` 变成白底黑线，人看着舒服但喂给 canny 类模型是反的。
 * 所以默认不反色，`invert` 只是给人预览用，界面上要写清楚。
 *
 * 深度图**不在这里** —— 那需要 MiDaS / Depth-Anything 这类单目深度模型，
 * ffmpeg 没有任何滤镜能算出深度。见 canvasImage.ts 里 'depth' 的说明。
 */
export async function preprocessImage(request: ImagePreprocessRequest): Promise<ImageTransformResult> {
  const source = request.path?.trim()
  mainLog('imageTools', 'info', '收到构图控制图请求', {
    path: source,
    存在: source ? existsSync(source) : false,
    mode: request.mode,
    反色: Boolean(request.invert)
  })
  if (!source) return { ok: false, message: '没有源图片路径' }
  if (!existsSync(source)) {
    mainError('imageTools', '源图片不存在', undefined, { path: source })
    return { ok: false, message: `源图片不存在：${source}` }
  }

  if (request.mode === 'depth') return depthControlImage(source, Boolean(request.invert))
  // 阈值给个可用区间：低阈值抓细节，高阈值定主轮廓，低必须小于高
  const low = Math.min(0.9, Math.max(0.01, Number(request.low) || 0.08))
  const high = Math.min(1, Math.max(low + 0.01, Number(request.high) || 0.22))
  const filters: string[] = ['format=gray']
  if (request.mode === 'canny') {
    // 先轻微高斯模糊：不模糊的话噪点会被当成边缘，出来一片麻点
    filters.push('gblur=sigma=1.2')
    filters.push(`edgedetect=mode=canny:low=${low}:high=${high}`)
  } else if (request.mode === 'sobel') {
    filters.push('sobel')
  } else {
    filters.push('edgedetect=mode=wires')
  }
  if (request.invert) filters.push('negate')

  const dir = tempWorkDir('kb-canvas-edit')
  try {
    mkdirSync(dir, { recursive: true })
  } catch (error) {
    mainLog('imageTools', 'warn', '输出目录创建失败', {
      dir,
      detail: error instanceof Error ? error.message : String(error)
    })
  }
  const target = join(dir, `ctrl-${request.mode}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.png`)

  // runFfmpeg 失败是**抛异常**（不是返回 ok:false），所以这里必须包 try
  try {
    await mainSpan(
      'imageTools:preprocess',
      () =>
        runFfmpeg(['-y', '-i', source, '-vf', filters.join(','), '-frames:v', '1', target], undefined, {
          阶段: '构图控制图',
          源: source,
          mode: request.mode,
          滤镜: filters.join(',')
        }),
      { slowMs: 20_000, data: { mode: request.mode } }
    )
    // 退出码 0 但文件缺失/为空：节点会拿到一个打不开的路径，必须当失败
    let bytes = -1
    try {
      bytes = statSync(target).size
    } catch {
      bytes = -1
    }
    if (bytes <= 0) {
      mainError('imageTools', 'ffmpeg 报成功但输出文件缺失或为空', undefined, { target, bytes })
      mainCount('imageTools.preprocessEmptyOutput')
      return { ok: false, message: '提取完成但没有产出有效文件' }
    }
    mainLog('imageTools', 'info', '构图控制图已产出', { target, 字节: bytes, mode: request.mode })
    return { ok: true, path: target, message: `已提取${PREPROCESS_LABELS[request.mode]}` }
  } catch (error) {
    mainCount('imageTools.preprocessFailed')
    mainError('imageTools', '提取构图控制图失败', error, { source, mode: request.mode })
    return { ok: false, message: error instanceof Error ? error.message : '提取失败' }
  }
}

const PREPROCESS_LABELS: Record<ImagePreprocessMode, string> = {
  canny: '线稿（Canny）',
  sobel: '软边缘（Sobel）',
  wires: '线框（Wires）',
  depth: '深度图（Depth Anything V2）'
}

/**
 * 深度控制图：Depth Anything V2 Small 算出「近白远黑」的灰度图（ControlNet depth 要的就是这个极性），
 * 再按原图尺寸放大回去（模型出的是短边 518 的图），和别的三种控制图一样与原图同尺寸。
 * 模型没下载时把下载入口说清楚（它和 AI 抠像共用一个模型目录）。
 */
async function depthControlImage(source: string, invert: boolean): Promise<ImageTransformResult> {
  const depth = await depthMap({ path: source })
  if (!depth.ok) {
    mainCount(`imageTools.depth.${depth.reason}`)
    return {
      ok: false,
      message:
        depth.reason === 'nomodel'
          ? '还没有深度模型：去「API 配置 → AI 抠像」下载「深度图 Depth Anything V2 Small」（26MB），下好再点「提取」'
          : depth.message
    }
  }
  const dir = tempWorkDir('kb-canvas-edit')
  const target = join(dir, `ctrl-depth-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.png`)
  try {
    await runFfmpeg(
      [
        '-y',
        '-i',
        depth.path,
        '-i',
        source,
        '-filter_complex',
        `[0:v][1:v]scale2ref=flags=bicubic[d][s];[s]nullsink;[d]format=gray${invert ? ',negate' : ''}[out]`,
        '-map',
        '[out]',
        '-frames:v',
        '1',
        target
      ],
      undefined,
      { 阶段: '深度控制图', 源: source }
    )
    if (!existsSync(target) || statSync(target).size <= 0) return { ok: false, message: '深度图算出来了，但放大回原图尺寸失败' }
    mainLog('imageTools', 'info', '深度控制图已产出', { target, 模型: depth.model, 缓存: Boolean(depth.cached) })
    return { ok: true, path: target, message: `已提取${PREPROCESS_LABELS.depth}` }
  } catch (error) {
    mainCount('imageTools.depthFailed')
    mainError('imageTools', '深度控制图失败', error, { source })
    return { ok: false, message: error instanceof Error ? error.message : '深度图提取失败' }
  }
}