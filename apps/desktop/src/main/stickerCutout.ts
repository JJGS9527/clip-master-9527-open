/**
 * 贴纸抠图的主进程这一半：解码 → 抠（shared/stickerCutout.ts 的纯函数）→ 裁 → 存进工程缓存「抠像」分类。
 *
 * make_reel_scene 给 sticker 用的每张图片都过一遍（见 renderer/lib/reelSceneTools.ts）：
 * 网上「免抠 PNG」的预览图是画出来的棋盘格、AI 出图偶尔是白底，原样摆上去就是一张方块图；
 * 透明 PNG 四周留着一大圈空白的，按宽度放上去物件就显得小。
 *
 * 背景是实景 / 花的（按颜色抠不了）：设置 → AI 抠像里下载过通用物体分割模型（BiRefNet Lite / IS-Net / BEN2…）就交给模型抠
 * （main/objectSegment.ts）——「人民币那种实景底的图也能抠成贴纸」。没有模型、或者模型也认不出主体（满幅的风景照），
 * 才记成「抠不了」，调用方按照片卡放。
 *
 * 结果按「源文件 + 大小 + 修改时间 + 算法版本」缓存（旁边一个 .json 记结论），同一张图反复改镜头表不会重算。
 * 模型抠的 / 「抠不了」的结论还记着用的（试过的）是哪个模型：之后下载了模型、换了模型，这两种缓存作废重来。
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { mkdir, rm } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { algorithmImage } from './algorithmMatting'
import { normalizeMattingMethod, type AiMattingMethod, type AlgorithmMatting } from '../shared/matting'
import { imageSamKey, tryCustomImage } from './coverCutout'
import { detectFaces } from './faceDetect'
import { withModel } from './modelResources'
import { PNG } from 'pngjs'
import { runFfmpeg } from './ffmpeg'
import { mainCount, mainError, mainLog } from './fileLog'
import { findSegModel, segmentObject, type SegModelInfo } from './objectSegment'
import { registerMediaRoot, tempWorkDir } from './paths'
import { projectCacheDir } from './storage'
import { segCleanup, segVerdict } from '../shared/objectSegment'
import { alphaBox, cropPixels, cutoutNote, cutoutPixels, padBox, type StickerCutoutResult } from '../shared/stickerCutout'

/** 算法改了就加一：旧缓存自动作废（2：单色图标只挖镂空的洞；3：实景底交给物体分割模型） */
const ALGO_VERSION = 5
/** 处理时的长边上限：贴纸在 1080 宽的画面里最多占九成，推近 1.5 倍也用不到 2048 */
const MAX_SIDE = 2048

/** 缓存里记的模型身份：id + 文件大小（同名换了权重也算换了） */
const modelKey = (m: SegModelInfo | null): string => (m ? `${m.id}:${m.bytes}` : 'none')

function readCached(metaPath: string, model: string): StickerCutoutResult | null {
  try {
    const meta = JSON.parse(readFileSync(metaPath, 'utf8')) as StickerCutoutResult
    if (meta.ok && !existsSync(meta.path)) return null
    // 模型抠的 / 抠不了的：模型变了（新下载了、换了一个）就重来；按颜色抠的和模型无关
    if (meta.ok && meta.method === 'model' && meta.model !== 'sam2.1-tiny-video' && meta.model !== model) return null
    if (!meta.ok && meta.reason === 'complex' && (meta.model ?? 'none') !== model) return null
    return { ...meta, cached: true }
  } catch {
    return null
  }
}

export async function cutoutSticker(path: string, method?: AiMattingMethod, algorithm?: Partial<AlgorithmMatting>): Promise<StickerCutoutResult> {
  if (typeof path !== 'string' || !path || !existsSync(path)) {
    return { ok: false, reason: 'error', message: `找不到图片：${String(path)}` }
  }
  if (method === 'algorithm') {
    const result = await algorithmImage({ path, aiMethod: method, algorithm }, true)
    if (!result.ok) return { ok: false, reason: 'error', message: result.message }
    return { ok: true, path: result.path, width: result.width, height: result.height, method: 'algorithm',
      note: '纯算法抠像，保留透明度并裁去四周留白', cached: result.cached }
  }
  const stat = statSync(path)
  const choice = normalizeMattingMethod(method)
  const sam = choice === 'custom' ? await imageSamKey() : ''
  const key = createHash('sha1').update(`${path}|${stat.size}|${stat.mtimeMs}|${choice}|${sam}|v${ALGO_VERSION}`).digest('hex').slice(0, 16)
  const dir = projectCacheDir('matting')
  const outPath = join(dir, `sticker-${key}.png`)
  const metaPath = join(dir, `sticker-${key}.json`)
  const seg = await findSegModel()
  const segKey = modelKey(seg)
  const cached = existsSync(metaPath) ? readCached(metaPath, segKey) : null
  if (cached) return cached

  const started = Date.now()
  const work = tempWorkDir('kb-sticker', key)
  await mkdir(work, { recursive: true })
  const decoded = join(work, 'in.png')
  try {
    // 统一解成 RGBA PNG（JPG / WebP / GIF 第一帧 / 调色板 PNG 都一样），太大的先缩到长边 2048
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
      { 阶段: '贴纸抠图解码', 源: path }
    )
    const png = PNG.sync.read(readFileSync(decoded))
    const outcome = cutoutPixels(png.data, png.width, png.height)
    let result: StickerCutoutResult
    let segInfo: Record<string, unknown> | undefined
    if (outcome.kind === 'complex') {
      // 透明图和纯色素材保留无损快路径。只有复杂底图需要模型，和其他 AI 入口同样先按偏好选 SAM。
      // 自动贴纸中的主讲人需要眼睛和肩部的提示。远景小脸不应抢走物件的选区。
      const faces = sam ? await detectFaces(path).catch(() => null) : null
      const portrait = faces?.ok && faces.faces.some(f => f.score >= 0.75 && f.w * f.h >= 0.025)
      const custom = sam ? await tryCustomImage(path, portrait ? 'person' : 'object', sam) : null
      const clipped = custom?.ok ? trimCustomSticker(custom.path, outPath) : null
      result = clipped ?? (seg
        ? await withModel('matting', { detail: basename(path) }, () =>
          segmentSticker(png, seg, outPath, (info) => (segInfo = { ...(segInfo ?? {}), ...info })))
        : {
          ok: false,
          reason: 'complex',
          message: '复杂背景未能分离主体。请在设置 → API 配置 → AI 抠像检查 SAM 2.1 或通用物体分割模型。',
          model: 'none'
        })
    } else if (outcome.kind === 'empty' || !outcome.box) {
      result = { ok: false, reason: 'subject', message: '物件和底色太像，抠完什么都不剩' }
    } else {
      const box = outcome.box
      const trimmed = box.w * box.h < png.width * png.height * 0.92
      if (outcome.kind === 'alpha' && !trimmed) {
        // 本来就透明、四周也没什么留白：直接用原图
        result = { ok: true, path, width: png.width, height: png.height, method: 'alpha', note: cutoutNote(outcome, false) }
      } else {
        const out = new PNG({ width: box.w, height: box.h })
        Buffer.from(cropPixels(png.data, png.width, box)).copy(out.data)
        writeFileSync(outPath, PNG.sync.write(out))
        registerMediaRoot(outPath)
        result = { ok: true, path: outPath, width: box.w, height: box.h, method: outcome.kind, note: cutoutNote(outcome, trimmed) }
      }
    }
    writeFileSync(metaPath, JSON.stringify(result), 'utf8')
    mainCount(`sticker.cutout.${result.ok ? result.method : result.reason}`)
    mainLog('sticker', 'info', '贴纸抠图', {
      源: path,
      尺寸: `${png.width}x${png.height}`,
      结论: outcome.kind,
      底色占边缘: Math.round(outcome.borderShare * 100) / 100,
      图标: outcome.icon,
      影子: outcome.shadow,
      碎块: outcome.specks,
      透明占比: Math.round(outcome.transparent * 1000) / 1000,
      ...(segInfo ? { 物体分割: segInfo } : {}),
      输出: result.ok ? `${result.width}x${result.height}` : result.reason,
      ms: Date.now() - started
    })
    return result
  } catch (error) {
    mainError('sticker', '贴纸抠图失败', error, { 源: path })
    return { ok: false, reason: 'error', message: `读不了这张图：${error instanceof Error ? error.message : String(error)}` }
  } finally {
    await rm(work, { recursive: true, force: true }).catch(() => undefined)
  }
}

function trimCustomSticker(file: string, target: string): StickerCutoutResult | null {
  try {
    const { width, height, data } = PNG.sync.read(readFileSync(file))
    const alpha = new Uint8Array(width * height)
    for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3]
    if (!segVerdict(alpha, width, height).ok) return null
    const tight = alphaBox(data, width, height)
    if (!tight) return null
    const box = padBox(tight, width, height)
    const out = new PNG({ width: box.w, height: box.h })
    Buffer.from(cropPixels(data, width, box)).copy(out.data)
    writeFileSync(target, PNG.sync.write(out))
    registerMediaRoot(target)
    return { ok: true, path: target, width: box.w, height: box.h, method: 'model',
      model: 'sam2.1-tiny-video', note: '自定义抠像（SAM 2.1），已裁掉四周留白' }
  } catch (error) {
    mainError('sticker', '裁切自定义抠像结果失败', error)
    return null
  }
}

/**
 * 实景底：物体分割模型出遮罩 → 乘进原图的透明度 → 看遮罩能不能用（没找到主体 / 整张都当成了主体就不用）→ 裁到物件外框。
 */
async function segmentSticker(
  png: { width: number; height: number; data: Buffer },
  seg: SegModelInfo,
  outPath: string,
  report: (info: Record<string, unknown>) => void
): Promise<StickerCutoutResult> {
  const key = modelKey(seg)
  const fallback = (message: string): StickerCutoutResult => ({ ok: false, reason: 'complex', message, model: key })
  let alpha: Uint8Array
  try {
    alpha = await segmentObject(png.data, png.width, png.height, seg)
  } catch (error) {
    mainError('sticker', '物体分割失败', error, { model: seg.id })
    report({ 模型: seg.id, 失败: error instanceof Error ? error.message : String(error) })
    return fallback(`背景是实景，按颜色抠不了；物体分割模型（${seg.name}）也没跑成：${error instanceof Error ? error.message : String(error)}`)
  }
  const verdict = segVerdict(alpha, png.width, png.height)
  report({
    模型: seg.id,
    前景占比: Math.round(verdict.share * 1000) / 1000,
    边缘前景: Math.round(verdict.border * 100) / 100,
    半透明: Math.round(verdict.soft * 100) / 100,
    结论: verdict.ok ? '用' : verdict.reason
  })
  if (!verdict.ok) {
    return fallback(
      verdict.reason === 'full'
        ? `这是一张满幅的实景照片（物体分割模型 ${seg.name} 把整张都当成了主体），没有可以单独抠出来的物件`
        : verdict.reason === 'unsure'
          ? `物体分割模型（${seg.name}）对这张拿不准：主体和背景分不清（像一整张实物特写），抠出来会是一片半透明的鬼影`
          : `背景是实景，物体分割模型（${seg.name}）也没认出明确的主体`
    )
  }
  // 离主体很远的碎渣（背景里的反光被当成了一点点前景）清掉，再乘进原图的透明度
  const cleaned = segCleanup(alpha, png.width, png.height)
  if (cleaned.removed) report({ 模型: seg.id, 去掉碎块: cleaned.removed, 留下: cleaned.kept })
  const px = png.data
  for (let i = 0; i < alpha.length; i += 1) px[i * 4 + 3] = Math.round(((px[i * 4 + 3] as number) * (alpha[i] as number)) / 255)
  const tight = alphaBox(px, png.width, png.height)
  if (!tight) return fallback(`物体分割模型（${seg.name}）抠完什么都不剩`)
  const box = padBox(tight, png.width, png.height)
  const out = new PNG({ width: box.w, height: box.h })
  Buffer.from(cropPixels(px, png.width, box)).copy(out.data)
  writeFileSync(outPath, PNG.sync.write(out))
  registerMediaRoot(outPath)
  return {
    ok: true,
    path: outPath,
    width: box.w,
    height: box.h,
    method: 'model',
    note: `背景是实景，用物体分割模型（${seg.name}）抠出来的，四周留白已裁掉${verdict.share > 0.75 ? '（主体占了大半张图，边上可能带着一点原来的背景）' : ''}`,
    model: key
  }
}
