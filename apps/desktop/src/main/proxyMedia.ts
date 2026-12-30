import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, linkSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { mp4Truncated } from './mp4Check'
import { basename, join } from 'node:path'
import { proxyDir as pathsProxyDir } from './paths'
import {
  DEFAULT_PROXY_HEIGHT,
  normalizeProxyHeight,
  type ProxyHeight,
  type ProxyProgress,
  type ProxyRequest,
  type ProxyRequestItem,
  type ProxyResult,
  type ProxyResultItem,
  type ProxyStats
} from '../shared/proxyMedia'
import { PROXY_ENCODERS, pickProxyEncoder, type VideoEncoderProfile } from './encoderProbe'
import { runFfmpeg, runFfprobeJson } from './ffmpeg'
import { streamHasAlpha, type FfprobeStream } from './media'
import {
  mainCount,
  mainError,
  mainLog,
  mainLogThrottled,
  mainSpan,
  registerDiagnosticsSection
} from './fileLog'

/**
 * 代理素材：预览专用的低分辨率副本。
 *
 * 背景（有实测数据）：预览用 <video> 元素解原始素材，2560x1440 VP9 长 GOP 的随机
 * seek 实测中位 40ms、P90 554ms、最大 1217ms，拖动时 81% 的 seek 目标被直接丢弃。
 * 原因不是算力不够（本机 RTX 4070 SUPER，硬解硬编都可用），而是「长 GOP + 高分辨率
 * + 同一文件被 front/back 两个元素各解一遍 + 每条上层轨再一个解码器」。
 *
 * 代理把这几项一次性压下来：
 * - 分辨率降到 360~1080p（默认 540p）→ 像素量降一个数量级
 * - GOP 缩到 1 秒 → 随机 seek 最多只需解 1 秒的帧
 * - 编码换成 H.264 → 硬解通路比 VP9 成熟得多
 * - faststart → moov 在文件头，配合 kb-media 协议的 Range 响应能立刻起播
 *
 * 三条硬约束：
 * 1. **代理必须带音频**。engine 的混音路径同样走 `asset.proxyPath ?? asset.path`
 *    （engine.ts:2000 主混音、1141 复合音频），代理没声音就等于预览没声音。
 * 2. **帧率保持原样**。engine 是按 `sourceTimeSec` 定位的，改帧率会让取帧落到邻帧上。
 *    真正的收益来自分辨率与 GOP，不需要动帧率。
 * 3. **导出永远读原始文件**。导出链路用的是 `asset.path`，画质不受代理影响。
 */

/**
 * 代理文件放在 userData 下，跟工程解耦（换工程也能复用，删掉不影响工程）。
 * 目录由 paths.ts 的 `proxyDir()` 统一给 —— 那里也登记了它的容量上限（8 GB）。
 * 注意这个路径会被写进工程文件的 `asset.proxyPath`，改目录名等于让所有存档失链。
 */
/**
 * 生成参数变了就 +1，旧代理自动作废（否则会拿着老参数的文件当好的用）。
 *
 * v2：GOP 从「一秒」改成「四分之一秒」。v1 的代理关键帧太稀，拖动播放头时每次随机
 * seek 都要多解半秒的帧 —— 那是「代理生成完还是不流畅」的主因之一，必须重建才生效。
 * 重建一次的代价是又跑一遍转码（实测 10 个文件约 4 分钟），之后长期受益。
 */
const CACHE_VERSION = '2'
/** 小于这个字节数的产物一定不是正常视频，判为失败。 */
const MIN_VALID_BYTES = 16 * 1024
/**
 * 源高度比代理档位还低（或只高一点）就不值得转：转了反而多一次解码开销。
 * 留 1.2 倍余量，避免 600p 源去转 540p 代理这种几乎没收益的情况。
 */
const WORTH_IT_RATIO = 1.2

const stats = {
  builtTotal: 0,
  failedTotal: 0,
  reusedTotal: 0,
  skippedTotal: 0
}

let cacheDir = ''

export function proxyCacheDir(): string {
  if (cacheDir) return cacheDir
  const dir = pathsProxyDir()
  try {
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  } catch (error) {
    // 目录建不出来 → 代理功能整体不可用，预览会继续解原文件（慢但能用）
    mainError('proxy', '代理缓存目录无法创建，代理功能不可用', error, { dir })
  }
  cacheDir = dir
  return dir
}

/**
 * 缓存键：源路径 + 大小 + 修改时间 + 目标高度 + 版本。
 * 带上大小与修改时间，源文件被替换（同名不同内容）时不会拿旧代理糊弄。
 */
function cacheKey(filePath: string, height: number, conformFps: number, portrait: boolean): string {
  let size = -1
  let mtime = -1
  try {
    const info = statSync(filePath)
    size = info.size
    mtime = Math.round(info.mtimeMs)
  } catch (error) {
    // 读不到属性就只按路径算，下面 ffprobe 那步还会再报一次。
    // 但这里要留痕：缓存键不带大小 / 修改时间时，源文件被替换成同名新文件也会复用旧代理（预览和成片不一致）
    mainLogThrottled(`proxy-stat:${filePath}`, 60_000, 'proxy', 'warn', '读不到源文件属性，代理缓存键只按路径算', {
      filePath,
      detail: error instanceof Error ? error.message : String(error)
    })
  }
  // conformFps 必须进 key：开关一开一关产出的是两个不同帧率的文件，
  // 共用缓存键会让「关掉开关后还在用 conform 过的代理」，帧率对不上还查不出原因。
  const raw = `${CACHE_VERSION}|${filePath}|${size}|${mtime}|${height}|fps${conformFps || 0}`
  /**
   * 竖屏素材多带一个标记：档位按短边算以后，竖屏代理从「定高」（1080×1920 → 304×540）
   * 改成了「定宽」（→ 540×960），旧文件名下的是老尺寸，不能拿来复用。
   * 横屏素材的 key 不变 —— 它们的尺寸本来就对，没必要整批重转。
   */
  return createHash('sha1')
    .update(portrait ? `${raw}|short` : raw)
    .digest('hex')
    .slice(0, 24)
}

/**
 * 代理文件名带上编码器名：不同编码器产出不同容器（H.264→mp4，VP8→webm），
 * 换了编码器必须是另一个文件，否则会拿着 webm 当 mp4 用。
 */
function proxyPathFor(
  filePath: string,
  height: number,
  profile: VideoEncoderProfile,
  conformFps: number,
  portrait: boolean
): string {
  const key = createHash('sha1')
    .update(`${cacheKey(filePath, height, conformFps, portrait)}|${profile.codec}`)
    .digest('hex')
    .slice(0, 24)
  // 文件名里带上帧率，人工翻缓存目录时能直接看出哪个是 conform 过的
  const fpsTag = conformFps > 0 ? `-${Math.round(conformFps)}fps` : ''
  return join(proxyCacheDir(), `${key}-${height}p${fpsTag}${profile.ext}`)
}

const VIDEO_EXT = /\.(mp4|m4v|mov|webm|mkv|avi|flv|wmv|mts|m2ts|ts|mpe?g|3gp|ogv)$/i

/**
 * 素材被原样复制到了新路径（保存工程时收进工程文件夹，见 projectMedia.ts）：把旧路径名下已有的代理
 * 硬链接（不行就复制）一份到新路径的名字下。返回带过去的代理个数。
 *
 * 代理的缓存键含源路径（{@link cacheKey}），不带的话下次打开工程时，每段收进工程的视频都要整段重转一遍
 * （实测 10 个文件约 4 分钟；罗斯福那份是 14 段 B-roll）。键里的档位 / 帧率 / 编码器 / 横竖当时用的哪个这里不知道，
 * 就按代理目录里实际有的档位、帧率和全部候选编码器逐个试 —— 只算哈希、查文件名，不转码。
 *
 * @param fpsHints 时间线帧率（开了帧率 conform 时它进了缓存键，文件名里只有取整后的值）
 */
export function carryProxies(moved: Record<string, string>, fpsHints: number[] = []): number {
  const pairs = Object.entries(moved).filter(([from, to]) => from !== to && VIDEO_EXT.test(from))
  if (!pairs.length) return 0
  const dir = proxyCacheDir()
  let names: Set<string>
  try {
    names = new Set(readdirSync(dir))
  } catch {
    return 0
  }
  const heights = new Set<number>()
  const fpsCandidates = new Set<number>([0])
  for (const name of names) {
    const match = /^[0-9a-f]{24}-(\d+)p(?:-(\d+)fps)?\.[a-z0-9]+$/i.exec(name)
    if (!match) continue
    heights.add(Number(match[1]))
    const tag = Number(match[2] ?? 0)
    if (!tag) continue
    fpsCandidates.add(tag)
    for (const hint of fpsHints) if (Number.isFinite(hint) && hint > 0 && Math.round(hint) === tag) fpsCandidates.add(hint)
  }
  if (!heights.size) return 0
  let carried = 0
  for (const [from, to] of pairs) {
    if (!existsSync(from) || !existsSync(to)) continue
    for (const height of heights) {
      for (const conformFps of fpsCandidates) {
        for (const encoder of PROXY_ENCODERS) {
          for (const portrait of [false, true]) {
            const source = proxyPathFor(from, height, encoder, conformFps, portrait)
            if (!names.has(basename(source))) continue
            const target = proxyPathFor(to, height, encoder, conformFps, portrait)
            if (names.has(basename(target))) continue
            try {
              try {
                linkSync(source, target)
              } catch {
                copyFileSync(source, target)
              }
              names.add(basename(target))
              carried += 1
            } catch (error) {
              mainError('proxy', '把代理带到素材的新位置失败（下次打开会重新生成）', error, { file: basename(to) })
            }
          }
        }
      }
    }
  }
  if (carried) mainLog('proxy', 'info', '素材换了位置，已有代理跟着带过去', { 代理数: carried, 素材数: pairs.length })
  return carried
}

/** width / height 是**摆正之后**的显示尺寸（ffmpeg 转码时默认自动旋转，滤镜看到的就是它）。 */
type ProbeInfo = { durationSec: number; width: number; height: number; fps: number; hasAudio: boolean; alpha: boolean }

/**
 * 可能装着透明通道的容器：WebM / MKV（VP8 / VP9 alpha）、MOV（ProRes 4444、PNG、Animation、HEVC alpha）、AVI。
 * MP4 / M4V 里没有这些带透明的编码，复用代理时不必为它们多跑一次 ffprobe。
 */
function mayCarryAlpha(filePath: string): boolean {
  return !/\.(mp4|m4v)$/i.test(filePath)
}

type ProbeStream = FfprobeStream & { side_data_list?: Array<{ rotation?: number | string }> }

/** 显示矩阵 / 老式 rotate 标签里的旋转角：转 90° / 270° 的素材显示时宽高互换。五官识别（faceMeshService）也用它。 */
export function quarterTurned(stream: ProbeStream | undefined): boolean {
  if (!stream) return false
  const fromSide = stream.side_data_list?.find((entry) => entry.rotation !== undefined)?.rotation
  const deg = Number(fromSide ?? stream.tags?.rotate ?? 0)
  return Number.isFinite(deg) && Math.abs(Math.round(deg)) % 180 === 90
}

async function probeForProxy(filePath: string): Promise<ProbeInfo | null> {
  try {
    const raw = (await runFfprobeJson(filePath)) as {
      format?: { duration?: string }
      streams?: ProbeStream[]
    }
    const streams = raw.streams ?? []
    const video = streams.find((item) => item.codec_type === 'video')
    const audio = streams.find((item) => item.codec_type === 'audio')
    const durationSec = Number(raw.format?.duration ?? 0)
    const [num, den] = (video?.avg_frame_rate ?? '').split('/').map(Number)
    const fps = num && den ? num / den : num || 30
    const turned = quarterTurned(video)
    const codedW = video?.width ?? 0
    const codedH = video?.height ?? 0
    return {
      durationSec: Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0,
      width: turned ? codedH : codedW,
      height: turned ? codedW : codedH,
      fps: Number.isFinite(fps) && fps > 0 ? fps : 30,
      hasAudio: Boolean(audio),
      alpha: streamHasAlpha(video)
    }
  } catch (error) {
    mainError('proxy', '代理转码前的探测失败，跳过这个素材', error, { file: basename(filePath) })
    return null
  }
}

/** 队列：一次只转一个。转码很吃 CPU/编码器会话，并发只会互相拖慢。 */
let chain: Promise<unknown> = Promise.resolve()
let queued = 0
let running = ''
let cancellationGeneration = 0

/** 用户改了设置 / 关了窗口时叫停后续排队项（正在跑的那个由 ffmpeg 自己跑完）。 */
export function cancelProxyQueue(): void {
  if (!queued && !running) return
  cancellationGeneration++
  mainLog('proxy', 'info', '代理队列已请求取消', { 排队中: queued, 正在转: running })
}

async function buildOne(
  item: ProxyRequestItem,
  height: ProxyHeight,
  conformFps: number,
  index: number,
  total: number,
  emit: (progress: ProxyProgress) => void
): Promise<ProxyResultItem> {
  const name = basename(item.path)
  const report = (phase: ProxyProgress['phase'], percent: number, message: string): void => {
    emit({ assetId: item.assetId, name, index, total, phase, percent, message })
  }
  const skip = (message: string): ProxyResultItem => {
    stats.skippedTotal += 1
    report('skipped', 100, message)
    mainLog('proxy', 'debug', '跳过代理', { file: name, 原因: message })
    return { assetId: item.assetId, state: 'skipped', proxyPath: '', message }
  }

  if (item.kind !== 'video') return skip('不是视频素材，不需要代理')
  if (!existsSync(item.path)) return skip('源文件不存在')

  // 编码器要先定下来：它决定容器扩展名，也就决定了代理文件叫什么。
  // 这一步是实测「能不能真的打开」，不是查清单——本机 nvenc/qsv/amf 都在清单里但全打不开。
  const encoder = await pickProxyEncoder(height)
  if (!encoder) {
    stats.failedTotal += 1
    const message = '这台机器上没有可用的视频编码器，无法生成代理'
    report('error', 0, message)
    return { assetId: item.assetId, state: 'failed', proxyPath: '', message }
  }

  /**
   * 碰缓存之前先弄清两件事：源带不带透明通道、是横是竖。
   *
   * - 透明通道：代理是 yuv420p 的 H.264，透明区会变成实心画面。旧版抠像产物（VP9 alpha 的 webm）
   *   存档里没有 alpha 标记，渲染进程拦不住，这里每次都探测一遍 —— 不然打开旧工程时
   *   会直接复用缓存里那份已经转坏的不透明代理，预览里背景抠不掉、抠像描边也没有边可描。
   *   MP4 装不了带透明的编码，按扩展名跳过，打开旧工程的复用路径照样便宜。
   * - 横竖：档位是短边（设置页写的就是「按短边高度」），竖屏素材的短边是宽。
   *   渲染进程传了宽高就不用为它探测。
   */
  let info: ProbeInfo | null = null
  const knownW = item.width ?? 0
  const knownH = item.height ?? 0
  if (mayCarryAlpha(item.path) || !(knownW > 0 && knownH > 0)) {
    report('probe', 0, '正在读取素材信息')
    info = await probeForProxy(item.path)
    if (!info) return skip('读不出素材信息')
    if (info.alpha) {
      stats.skippedTotal += 1
      const message = '源带透明通道，不做代理（代理是不透明的 H.264，透明区会变成实心画面）'
      emit({ assetId: item.assetId, name, index, total, phase: 'skipped', percent: 100, message, alpha: true })
      mainLog('proxy', 'info', '跳过代理：源带透明通道，预览直接解原文件', { file: name })
      return { assetId: item.assetId, state: 'skipped', proxyPath: '', message, alpha: true }
    }
  }
  const portrait = info ? info.width > 0 && info.width < info.height : knownW > 0 && knownW < knownH
  const target = proxyPathFor(item.path, height, encoder, conformFps, portrait)
  // 已经有了就直接复用。这是打开旧工程时的常见路径，必须便宜。
  if (existsSync(target)) {
    try {
      const bytes = statSync(target).size
      if (bytes >= MIN_VALID_BYTES && !mp4Truncated(target)) {
        stats.reusedTotal += 1
        report('reused', 100, '已有代理，直接复用')
        return { assetId: item.assetId, state: 'reused', proxyPath: target, message: '复用已有代理', bytes }
      }
      // 上次转到一半就退出了，留下个残缺文件（太小，或者 MP4 没有索引）。删掉重转，否则会一直拿它当好的用。
      mainLog('proxy', 'warn', bytes >= MIN_VALID_BYTES ? '已有代理文件没有 MP4 索引（moov），判为残缺，删除后重新生成' : '已有代理文件过小，判为残缺，删除后重新生成', {
        file: name,
        bytes,
        下限: MIN_VALID_BYTES
      })
      rmSync(target, { force: true })
    } catch (error) {
      mainError('proxy', '检查已有代理文件失败，按重新生成处理', error, { target })
    }
  }

  if (!info) {
    report('probe', 0, '正在读取素材信息')
    info = await probeForProxy(item.path)
    if (!info) return skip('读不出素材信息')
  }
  const sourceHeight = info.height || knownH
  // 值不值得转按短边比：竖屏 1080×1920 的短边是 1080，不是 1920
  const sourceShort = Math.min(info.width || knownW || sourceHeight, sourceHeight)
  if (sourceShort > 0 && sourceShort < height * WORTH_IT_RATIO) {
    return skip(`源短边 ${sourceShort}px 已经接近或低于 ${height}p，转代理没有收益`)
  }
  if (info.durationSec <= 0) return skip('读不出时长')

  /**
   * GOP 四分之一秒。
   *
   * 原来是「一秒一个关键帧」——方向对，量级不够。代理存在的意义是**随机访问便宜**，
   * 而随机访问的代价就是「从最近的关键帧解到目标帧」这段距离：60fps 源的 1 秒 GOP
   * 意味着平均 30 帧、最坏 60 帧的额外解码，而拖动播放头时**每一次往回移动都是一次
   * 随机 seek**（解码器只能向前读）。实测日志里 542 次 seek 对应的正是拖动时
   * P90 408ms / P99 1.7s 的那条长尾，中位数只有 30ms —— 卡的全是 seek。
   *
   * 四分之一秒把单次 seek 的额外解码量降到 1/4。代价是关键帧变密、码率上升
   * （cq 30 下大约 +20~30%，540p 一分钟仍在 10MB 量级），对一个只用于预览、
   * 随时可以删掉重建的文件完全划算 —— 导出读的是原始文件，画质不受影响。
   *
   * 注意 GOP 参数由 profile 给（各编码器写法不同），不能一套参数打天下 ——
   * 之前统一写 `-sc_threshold 0`，在新版 ffmpeg 里这个 AVOption 已经无效，
   * 日志里会看到 "Codec AVOption sc_threshold has not been used for any stream"。
   * conform 时 GOP 按目标帧率算（关键帧间隔的语义要跟着输出帧率走）。
   */
  const outFps = conformFps > 0 ? conformFps : info.fps
  const gop = Math.max(2, Math.round(outFps / 4))
  /**
   * 先转到旁边的临时文件（xxx.partial.mp4），转完、大小校验过了才改名成正式代理。
   * 原来直接写正式文件名：转到一半软件被关掉 / 崩溃，留下的半截文件只要超过大小下限，下次就被当成好的代理复用 ——
   * 半截的 MP4 没有索引解不开，webm 能放但比原素材短，播放到后面节目预览就停在最后一帧不动（2026-12-11 排查静帧）。
   */
  const partial = target.replace(/(\.[^.\\/]+)$/, '.partial$1')
  try {
    if (existsSync(partial)) rmSync(partial, { force: true })
  } catch {
    /* 删不掉的话 ffmpeg -y 会覆盖 */
  }
  const webm = encoder.ext === '.webm'
  /**
   * 滤镜链顺序：先 fps 再 scale。
   *
   * fps 放前面能少缩放一批注定要被丢掉的帧（60→30 时能省掉一半 scale 的开销）。
   * `fps` 滤镜就是标准的丢帧/复制帧 conform：高于目标帧率丢、低于目标帧率复制，
   * 时长和音画同步都不变（不是 setpts 那种改速度的做法）。
   */
  const filters = [
    ...(conformFps > 0 ? [`fps=${conformFps}`] : []),
    /**
     * 档位是短边：横屏定高、竖屏定宽。原来一律 `-2:${height}` 定高，竖屏 1080×1920 被缩成 304×540，
     * 放进 1080×1920 的工程要放大 3.5 倍，比同档位的横屏代理少四分之三的像素，预览明显发糊。
     * -2 保证另一边是偶数（H.264 要求），并保持宽高比。
     */
    // 横竖以探测结果为准（带旋转元数据的手机素材，素材库里记的可能是没摆正的宽高）
    (info.width > 0 && info.height > 0 ? info.width < info.height : portrait)
      ? `scale=${height}:-2:flags=fast_bilinear`
      : `scale=-2:${height}:flags=fast_bilinear`
  ]
  const args = [
    '-y',
    '-hide_banner',
    '-i',
    item.path,
    '-map',
    '0:v:0',
    // 音频可有可无：源没有音轨时 -map 会失败，用 ? 标记成可选
    ...(info.hasAudio ? ['-map', '0:a:0?'] : []),
    '-vf',
    filters.join(','),
    '-c:v',
    encoder.codec,
    ...encoder.args(height),
    ...encoder.gopArgs(gop),
    '-pix_fmt',
    'yuv420p',
    // webm 里 aac 不合法，要用 opus
    ...(info.hasAudio ? (webm ? ['-c:a', 'libopus', '-b:a', '96k', '-ac', '2'] : ['-c:a', 'aac', '-b:a', '128k', '-ac', '2']) : ['-an']),
    // moov 放到文件头：kb-media 协议按 Range 返回，moov 在尾部会让起播先拉一遍整个文件。
    // webm 没有 moov 的概念，这个参数只对 mp4 有意义。
    ...(webm ? [] : ['-movflags', '+faststart']),
    partial
  ]

  const startedAt = Date.now()
  report('encode', 0, `正在生成 ${height}p 代理`)
  mainLog('proxy', 'info', '开始生成代理', {
    file: name,
    源高度: sourceHeight || '(未知)',
    目标高度: height,
    时长秒: Number(info.durationSec.toFixed(1)),
    原生fps: Number(info.fps.toFixed(2)),
    输出fps: conformFps > 0 ? conformFps : '（保持源帧率）',
    帧率处理:
      conformFps > 0
        ? info.fps > conformFps + 0.5
          ? `丢帧 ${info.fps.toFixed(2)} → ${conformFps}`
          : info.fps < conformFps - 0.5
            ? `补帧 ${info.fps.toFixed(2)} → ${conformFps}`
            : '同帧率，不变'
        : '未开启 conform',
    滤镜链: filters.join(','),
    GOP: gop,
    编码器: `${encoder.codec}（${encoder.label}）`,
    容器: encoder.ext,
    硬件编码: encoder.hardware,
    带音频: info.hasAudio,
    输出: target
  })

  try {
    await runFfmpeg(
      args,
      (line) => {
        // ffmpeg 进度行形如 `time=00:01:23.45`。一次 stderr 回调可能带好几行，
        // 取最后一条才是最新进度。
        const found = [...line.matchAll(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/g)]
        const match = found[found.length - 1]
        if (!match) return
        const done = Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])
        const percent = Math.min(99, Math.round((done / info.durationSec) * 100))
        report('encode', percent, `正在生成 ${height}p 代理 ${percent}%`)
        mainLogThrottled(`proxy-progress:${item.assetId}`, 5000, 'proxy', 'debug', '代理转码进度', {
          file: name,
          percent,
          已转秒: Number(done.toFixed(1)),
          总秒: Number(info.durationSec.toFixed(1))
        })
      },
      { tag: 'proxy', src: item.path, height }
    )
  } catch (error) {
    stats.failedTotal += 1
    mainCount('proxy.failed')
    // 失败时把残留的临时文件删掉
    try {
      if (existsSync(partial)) rmSync(partial, { force: true })
    } catch {
      /* 删不掉也不影响主流程，下次的大小校验会拦住它 */
    }
    const message = error instanceof Error ? error.message : String(error)
    mainError('proxy', '代理生成失败，这个素材预览会继续解原文件（拖动会明显更慢）', error, {
      file: name,
      目标高度: height,
      编码器: encoder.codec
    })
    report('error', 0, message)
    return { assetId: item.assetId, state: 'failed', proxyPath: '', message }
  }

  let bytes = 0
  try {
    bytes = existsSync(partial) ? statSync(partial).size : 0
  } catch (error) {
    mainError('proxy', '读取代理产物大小失败', error, { target: partial })
  }
  if (bytes < MIN_VALID_BYTES) {
    // ffmpeg 退出码 0 但产物是空的/极小：滤镜把帧丢了，或者磁盘写失败
    stats.failedTotal += 1
    mainCount('proxy.emptyOutput')
    mainError('proxy', 'ffmpeg 报成功但代理产物过小，判为失败', undefined, {
      file: name,
      bytes,
      下限: MIN_VALID_BYTES,
      输出: partial
    })
    try {
      if (existsSync(partial)) rmSync(partial, { force: true })
    } catch {
      /* 同上 */
    }
    const message = `产物只有 ${bytes} 字节，判为失败`
    report('error', 0, message)
    return { assetId: item.assetId, state: 'failed', proxyPath: '', message }
  }
  // 转完了：临时文件改名成正式代理（同一个目录里改名是原子的；旧的正式文件先删掉，Windows 上不能覆盖着改名）
  try {
    if (existsSync(target)) rmSync(target, { force: true })
    renameSync(partial, target)
  } catch (error) {
    stats.failedTotal += 1
    mainError('proxy', '代理转好了但改不了名，这次不用代理', error, { from: partial, to: target })
    try {
      if (existsSync(partial)) rmSync(partial, { force: true })
    } catch {
      /* 同上 */
    }
    const message = '代理文件改名失败（可能被别的程序占用）'
    report('error', 0, message)
    return { assetId: item.assetId, state: 'failed', proxyPath: '', message }
  }

  const ms = Date.now() - startedAt
  stats.builtTotal += 1
  mainCount('proxy.built')
  let sourceBytes = 0
  try {
    sourceBytes = statSync(item.path).size
  } catch {
    /* 只用于日志里的压缩比，读不到就算了 */
  }
  mainLog('proxy', 'info', '代理生成完成', {
    file: name,
    目标高度: height,
    产物MB: Number((bytes / 1048576).toFixed(1)),
    源MB: sourceBytes ? Number((sourceBytes / 1048576).toFixed(1)) : '(未知)',
    压缩到: sourceBytes ? `${Math.round((bytes / sourceBytes) * 100)}%` : '(未知)',
    耗时ms: ms,
    // 转码速度倍率 <1 说明比实时还慢，长素材会等很久
    速度倍率: Number((info.durationSec / Math.max(0.001, ms / 1000)).toFixed(2))
  })
  report('done', 100, '代理已生成')
  return { assetId: item.assetId, state: 'built', proxyPath: target, message: '代理已生成', bytes, ms }
}

/**
 * 给一批素材准备代理。串行执行，进度通过 emit 推给渲染进程。
 * 已有代理直接复用，所以打开旧工程时这个调用很便宜。
 */
export function ensureProxies(
  request: ProxyRequest,
  emit: (progress: ProxyProgress) => void
): Promise<ProxyResult> {
  const height = normalizeProxyHeight(request.height)
  // 非法/缺失都当「不 conform」处理，绝不能把 NaN 传给 ffmpeg 的 fps 滤镜
  const rawFps = Number(request.conformFps)
  const conformFps = Number.isFinite(rawFps) && rawFps >= 1 && rawFps <= 240 ? rawFps : 0
  const items = request.items ?? []
  // 取消涵盖已经入队但还没轮到的批次，新发起的任务使用下一个代次。
  const generation = cancellationGeneration
  const run = async (): Promise<ProxyResult> => {
    const out: ProxyResultItem[] = []
    mainLog('proxy', 'info', '代理任务开始', {
      素材数: items.length,
      目标高度: height,
      帧率conform: conformFps ? `${conformFps}fps` : '保持源帧率',
      缓存目录: proxyCacheDir()
    })
    for (let index = 0; index < items.length; index += 1) {
      if (generation !== cancellationGeneration) {
        // 剩下的全部记成 skipped，调用方能看出是被取消而不是失败
        for (let rest = index; rest < items.length; rest += 1) {
          out.push({
            assetId: items[rest].assetId,
            state: 'skipped',
            proxyPath: '',
            message: '已取消'
          })
        }
        mainLog('proxy', 'warn', '代理任务被取消', { 已完成: index, 总数: items.length })
        break
      }
      running = basename(items[index].path)
      try {
        out.push(await buildOne(items[index], height, conformFps, index + 1, items.length,
          (progress) => emit({ ...progress, requestId: request.requestId })))
      } catch (error) {
        // buildOne 内部已经兜住了绝大多数情况；这里防的是它自己抛（不该发生）
        stats.failedTotal += 1
        mainError('proxy', '代理任务内部异常', error, { file: running })
        out.push({
          assetId: items[index].assetId,
          state: 'failed',
          proxyPath: '',
          message: error instanceof Error ? error.message : String(error)
        })
      } finally {
        running = ''
      }
    }
    const result: ProxyResult = {
      items: out,
      reused: out.filter((item) => item.state === 'reused').length,
      built: out.filter((item) => item.state === 'built').length,
      skipped: out.filter((item) => item.state === 'skipped').length,
      failed: out.filter((item) => item.state === 'failed').length
    }
    mainLog('proxy', 'info', '代理任务结束', {
      复用: result.reused,
      新建: result.built,
      跳过: result.skipped,
      失败: result.failed,
      ...(result.failed
        ? { 注意: '失败的素材预览仍会解原文件，拖动会明显更慢' }
        : {})
    })
    return result
  }
  // 串成一条链：多次调用（导入 + 打开工程补齐）不会并发抢编码器
  queued += items.length
  const next = chain.then(run, run).finally(() => {
    queued = Math.max(0, queued - items.length)
  })
  chain = next.catch(() => undefined)
  return mainSpan('proxy:ensure', () => next, {
    slowMs: 10 * 60 * 1000,
    data: { 素材数: items.length, 目标高度: height }
  })
}

/** 代理产物可能是 mp4（H.264）也可能是 webm（VP8 兜底），扫描和清理都要认两种。 */
function isProxyFile(name: string): boolean {
  const lower = name.toLowerCase()
  return lower.endsWith('.mp4') || lower.endsWith('.webm')
}

function scanCache(): { files: number; bytes: number } {
  const dir = proxyCacheDir()
  let files = 0
  let bytes = 0
  try {
    for (const name of readdirSync(dir)) {
      if (!isProxyFile(name)) continue
      try {
        bytes += statSync(join(dir, name)).size
        files += 1
      } catch {
        /* 单个文件读不到就不计，不该让整次统计失败 */
      }
    }
  } catch (error) {
    mainError('proxy', '扫描代理缓存目录失败', error, { dir })
  }
  return { files, bytes }
}

export function proxyStats(): ProxyStats {
  const scan = scanCache()
  return {
    dir: proxyCacheDir(),
    files: scan.files,
    bytes: scan.bytes,
    running,
    queued,
    builtTotal: stats.builtTotal,
    failedTotal: stats.failedTotal
  }
}

/** 清空代理缓存，返回删除数量。改分辨率档位后旧档位的文件不会自动清，靠这个手动清。 */
export function clearProxyCache(): number {
  const dir = proxyCacheDir()
  let removed = 0
  try {
    for (const name of readdirSync(dir)) {
      if (!isProxyFile(name)) continue
      try {
        rmSync(join(dir, name), { force: true })
        removed += 1
      } catch (error) {
        mainError('proxy', '删除代理文件失败（可能正被预览占用）', error, { file: name })
      }
    }
  } catch (error) {
    mainError('proxy', '清空代理缓存失败', error, { dir })
  }
  mainLog('proxy', 'info', '代理缓存已清空', {
    删除数: removed,
    提示: '正在预览里使用的代理可能删不掉（文件被占用），关掉工程再清一次即可'
  })
  return removed
}

registerDiagnosticsSection('代理素材', () => {
  const info = proxyStats()
  const lines: string[] = []
  lines.push(`缓存目录 ${info.dir}`)
  lines.push(
    `代理文件 ${info.files} 个，占用 ${(info.bytes / 1048576).toFixed(1)}MB；累计新建 ${info.builtTotal}，失败 ${info.failedTotal}`
  )
  lines.push(`当前正在转码 ${info.running || '（空闲）'}，排队 ${info.queued}`)
  lines.push('编码器选择与实测过程见下面的「代理编码器探测」分区')
  lines.push(
    `默认档位 ${DEFAULT_PROXY_HEIGHT}p；跳过阈值：源高度 < 目标 × ${WORTH_IT_RATIO} 时不转`
  )
  if (info.failedTotal > 0) {
    lines.push('注意：有代理生成失败，对应素材的预览仍在解原文件，拖动会明显更慢')
  }
  return lines.join('\n')
})
