/**
 * COLMAP 的遮罩（feature_extractor 的 --ImageReader.mask_path）：masks/<图名>.png，和抽出来的图一样大，
 * 灰度 0 的地方不取特征点。给了遮罩目录就每张图都要有遮罩文件（COLMAP 4.2 对没有遮罩文件的图一个点都不取），
 * 没遮东西的帧写全白的；一帧都没遮上就不传遮罩目录。遮罩怎么画见 shared/trackMasks.ts。
 *
 * 人物：另起一个 ffmpeg 按同一段素材解小图（长边 640，RGB24，-copyts + showinfo 拿真实时间），
 *   每两个分析帧跑一次 YuNet 人脸检测（主进程 onnxruntime-node，一帧 5～10 毫秒）；没认出脸的那次沿用上一次的范围，
 *   连着三次都没认出才算人走了。帧号按 round(时间 × fps) 对到分析帧，和抽帧同一个口径。
 * 智能抠像：.kbroto 整个读进来（preview-engine 的 rotoCodec，纯函数），每张图按它的素材时间取最近的一帧。
 * 两种都有就取并集，最后往外扩一圈（长边的 1.5%）。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join, normalize } from 'node:path'
import { PNG } from 'pngjs'
import { decodeRotoFrame, parseRotoFile, rotoFrameBytes, rotoIndexAt, ROTO_EXT, type RotoFile } from '../../../../../packages/preview-engine/src/rotoCodec'
import type { ColmapMaskStats } from '../../shared/colmapTrack'
import { MASK_GROW, dilateMask, maskCoverage, paintAlpha, paintPeople, type NormBox } from '../../shared/trackMasks'
import { detectFacesInFrame } from '../faceDetect'
import { mainLog } from '../fileLog'
import { openFrames } from '../sam/samFrames'

/** 人脸检测用的小图长边 */
const DETECT_SIDE = 640
/** 每几个分析帧检测一次 */
const DETECT_EVERY = 2
/** 连着几次没认出脸才算人不在了 */
const MISS_HOLD = 3
/** 一次最多用几份抠像遮罩 */
const MAX_ROTO = 8

/** JPEG 的宽高（第一个 SOF 段里的）；不是 JPEG 返回 null */
export function jpegSize(buf: Uint8Array): { width: number; height: number } | null {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null
  let i = 2
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) {
      i += 1
      continue
    }
    const marker = buf[i + 1] as number
    if (marker === 0xff) {
      i += 1
      continue
    }
    // 没有长度的段：SOI、TEM、RST0–7
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2
      continue
    }
    const len = ((buf[i + 2] as number) << 8) | (buf[i + 3] as number)
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: ((buf[i + 5] as number) << 8) | (buf[i + 6] as number), width: ((buf[i + 7] as number) << 8) | (buf[i + 8] as number) }
    }
    i += 2 + len
  }
  return null
}

export type MaskJob = {
  /** COLMAP 工作目录（images/ 在里面，masks/ 写在旁边） */
  work: string
  ffmpeg: string
  /** 素材文件 */
  file: string
  fps: number
  first: number
  step: number
  count: number
  /** 图名 → 第几个分析帧（extractFrames 给的） */
  frameOf: Map<string, number>
  people: boolean
  roto: string[]
  /** 反过来：只在抠像主体上取点（跟踪这个物体），主体以外全遮；主体不在画面里的帧整张遮住 */
  rotoOnly?: boolean
  cancelled: () => boolean
  progress: (fraction: number, text: string) => void
}

type LoadedRoto = { file: RotoFile; alpha: Uint8Array; name: string }

function loadRotos(paths: string[], source: string, notes: string[]): LoadedRoto[] {
  const out: LoadedRoto[] = []
  const want = normalize(source).toLowerCase()
  for (const path of paths.slice(0, MAX_ROTO)) {
    const name = basename(path)
    if (!path.toLowerCase().endsWith(ROTO_EXT) || !existsSync(path)) {
      notes.push(`抠像遮罩文件不在了（${name}，工程缓存被清过？在「自定义抠像」里重新跟踪一次）`)
      continue
    }
    try {
      const file = parseRotoFile(new Uint8Array(readFileSync(path)))
      if (!file) {
        notes.push(`抠像遮罩文件读不了（${name}）`)
        continue
      }
      if (file.header.source && normalize(file.header.source).toLowerCase() !== want) {
        notes.push(`抠像遮罩不是这段素材的（${name}）`)
        continue
      }
      out.push({ file, alpha: new Uint8Array(file.header.w * file.header.h), name })
    } catch (error) {
      notes.push(`抠像遮罩文件读不了（${name}：${error instanceof Error ? error.message : String(error)}）`)
    }
  }
  return out
}

/** 写遮罩：返回遮罩目录（相对工作目录；一张都没写返回 null）和统计 */
export async function writeColmapMasks(job: MaskJob): Promise<{ dir: string | null; stats: ColmapMaskStats }> {
  const started = Date.now()
  const notes: string[] = []
  const stats: ColmapMaskStats = { frames: 0, people: 0, roto: 0, coverage: 0, notes }
  const byIndex = new Map<number, string>()
  for (const [name, i] of job.frameOf) byIndex.set(i, name)
  const firstName = [...job.frameOf.keys()].sort()[0]
  const size = firstName ? jpegSize(new Uint8Array(readFileSync(join(job.work, 'images', firstName)))) : null
  if (!size) {
    notes.push('读不出抽帧的尺寸，这次不遮')
    return { dir: null, stats }
  }
  const W = size.width
  const H = size.height
  const rotos = job.roto.length ? loadRotos(job.roto, job.file, notes) : []
  if (!job.people && !rotos.length) return { dir: null, stats }
  const dir = join(job.work, 'masks')
  mkdirSync(dir, { recursive: true })
  const grow = Math.max(1, Math.round(MASK_GROW * Math.max(W, H)))
  let coverSum = 0
  /** 哪些分析帧已经处理过（人脸那一遍解码跳了帧时，剩下的按抠像补） */
  const visited = new Uint8Array(job.count)
  /** 哪些图已经写了遮罩文件 */
  const written = new Set<string>()
  const encode = (gray: Buffer): Buffer =>
    PNG.sync.write({ width: W, height: H, data: gray } as unknown as PNG, {
      colorType: 0,
      inputColorType: 0,
      inputHasAlpha: false,
      deflateLevel: 3
    })

  const writeOne = (i: number, faces: readonly NormBox[] | null): void => {
    if (i >= 0 && i < job.count) visited[i] = 1
    const name = byIndex.get(i)
    if (!name) return
    let mask: Uint8Array | null = null
    const ensure = (): Uint8Array => (mask ??= new Uint8Array(W * H))
    // 这一帧真遮住了东西才在这里写（主体出画、没认出人的帧最后统一补全白的，见下面）
    let used = false
    if (faces && faces.length && paintPeople(faces, ensure(), W, H) > 0) {
      stats.people += 1
      used = true
    }
    if (rotos.length) {
      const t = (job.first + i * job.step) / job.fps
      // 只跟主体：几份抠像的主体先取并集画进 keep，再反过来遮（往外扩一圈 = 主体往里缩一圈，边上一半是背景的点不要）
      const keep = job.rotoOnly ? new Uint8Array(W * H) : null
      let any = false
      for (const roto of rotos) {
        const k = rotoIndexAt(roto.file.header, t)
        if (k < 0 || (roto.file.header.scores[k] ?? 1) <= 0) continue
        if (!decodeRotoFrame(rotoFrameBytes(roto.file, k), roto.alpha)) continue
        if (paintAlpha(roto.alpha, roto.file.header.w, roto.file.header.h, keep ?? ensure(), W, H) > 0) any = true
      }
      if (any) stats.roto += 1
      if (keep) {
        // 主体不在画面里的帧整张遮住：不要背景上的点
        const m = ensure()
        for (let j = 0; j < m.length; j += 1) if (!keep[j]) m[j] = 1
        used = true
      } else if (any) used = true
    }
    if (!mask || !used) return
    const grown = dilateMask(mask, W, H, grow)
    const gray = Buffer.alloc(W * H)
    for (let j = 0; j < grown.length; j += 1) gray[j] = grown[j] ? 0 : 255
    writeFileSync(join(dir, `${name}.png`), encode(gray))
    written.add(name)
    coverSum += maskCoverage(grown)
    stats.frames += 1
  }

  /**
   * COLMAP 4.2 实测（tmp-audit/colmap-mask-check.cjs）：给了 mask_path、某张图却没有遮罩文件，那张图一个点都不取 ——
   * 所以只要有一帧遮了东西，其余的图都补一张全白的（全白 = 整张照常取点；同一个尺寸编码一次，几 KB）
   */
  const fillWhite = (): void => {
    if (!stats.frames || job.cancelled()) return
    let white: Buffer | null = null
    for (const name of job.frameOf.keys()) {
      if (written.has(name)) continue
      white ??= encode(Buffer.alloc(W * H, 255))
      writeFileSync(join(dir, `${name}.png`), white)
    }
  }

  if (job.people) {
    // 小图：按抽帧的长宽比，长边 DETECT_SIDE，取偶数
    const k = DETECT_SIDE / Math.max(W, H)
    const dw = Math.max(2, 2 * Math.round((W * k) / 2))
    const dh = Math.max(2, 2 * Math.round((H * k) / 2))
    const last = job.first + (job.count - 1) * job.step
    const stream = openFrames({
      ffmpeg: job.ffmpeg,
      file: job.file,
      fromSec: job.first / job.fps,
      maxFrames: last - job.first + 3,
      size: 0,
      width: dw,
      height: dh,
      fps: job.fps
    })
    let faces: NormBox[] = []
    let misses = 0
    let lastDetect = -Infinity
    let nextWanted = 0
    let detected = 0
    try {
      for (; ;) {
        if (job.cancelled()) break
        const frame = await stream.next()
        if (!frame) break
        const src = Math.round(frame.time * job.fps)
        if (src > last) break
        const off = src - job.first
        if (off < 0 || off % job.step !== 0) continue
        const i = off / job.step
        if (i < nextWanted || i >= job.count) continue
        nextWanted = i + 1
        if (i - lastDetect >= DETECT_EVERY) {
          lastDetect = i
          detected += 1
          let found: NormBox[] = []
          try {
            found = await detectFacesInFrame(frame.rgb, dw, dh)
          } catch (error) {
            notes.push(`人脸检测没跑起来（${error instanceof Error ? error.message : String(error)}），这次只按抠像遮`)
            job.people = false
            faces = []
            break
          }
          if (found.length) {
            faces = found
            misses = 0
          } else if ((misses += 1) >= MISS_HOLD) faces = []
        }
        writeOne(i, faces)
        job.progress(i / job.count, `正在遮住画面里的人 ${i + 1} / ${job.count}`)
      }
    } finally {
      stream.close()
    }
    // 人脸那一遍提前停了 / 跳了帧（检测出错、解码少了帧）：没处理到的帧只按抠像补
    if (rotos.length && !job.cancelled()) for (let i = 0; i < job.count; i += 1) if (!visited[i]) writeOne(i, null)
    mainLog('colmap', 'info', '人物遮罩', { 检测次数: detected, 有人的帧: stats.people, 小图: `${dw}x${dh}` })
  } else {
    for (let i = 0; i < job.count; i += 1) {
      if (job.cancelled()) break
      writeOne(i, null)
      if (i % 8 === 0) job.progress(i / job.count, `正在写抠像遮罩 ${i + 1} / ${job.count}`)
    }
  }
  fillWhite()
  stats.coverage = stats.frames ? coverSum / stats.frames : 0
  mainLog('colmap', 'info', '遮罩写好了', {
    帧: stats.frames,
    人物: stats.people,
    抠像: stats.roto,
    抠像文件: rotos.map((r) => r.name),
    平均遮住: Number(stats.coverage.toFixed(3)),
    扩边px: grow,
    尺寸: `${W}x${H}`,
    毫秒: Date.now() - started,
    notes
  })
  return { dir: stats.frames ? 'masks' : null, stats }
}
