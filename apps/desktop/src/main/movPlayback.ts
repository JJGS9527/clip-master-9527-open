import { createHash, randomUUID } from 'node:crypto'
import { mkdir, rename, rm, stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { runFfmpeg, runFfprobeJson } from './ffmpeg'
import { streamHasAlpha, streamQuarterTurned, type FfprobeStream } from './mediaStreams'
import { proxyDir } from './paths'

type Metadata = { streams?: FfprobeStream[]; format?: { duration?: string | number } }
type Hit = { path: string; stamp: string }
const hits = new Map<string, Hit>()
const active = new Map<string, Promise<string>>()
let encoderReady = Promise.resolve()

async function stamp(file: string): Promise<string> {
  const s = await stat(file)
  if (!s.isFile() || !s.size) throw new Error('媒体文件不可读 ' + basename(file))
  return [s.size, s.mtimeMs, s.ctimeMs, s.birthtimeMs].join('/')
}

function remember(key: string, path: string, signature: string): string {
  hits.delete(key)
  hits.set(key, { path, stamp: signature })
  if (hits.size > 256) hits.delete(hits.keys().next().value!)
  return path
}

async function validate(path: string, input: Metadata, video: FfprobeStream): Promise<string> {
  const signature = await stamp(path)
  const output = (await runFfprobeJson(path)) as Metadata
  const stream = output.streams?.find((v) => v.codec_type === 'video')
  const rotated = streamQuarterTurned(video)
  const withAudio = (data: Metadata): boolean => !!data.streams?.some((s) => s.codec_type === 'audio')
  const seconds = Number(input.format?.duration ?? video.duration)
  const diff = Math.abs(Number(output.format?.duration) - seconds)
  if (stream?.codec_name !== 'vp9' || !streamHasAlpha(stream) ||
    stream.width !== (rotated ? video.height : video.width) ||
    stream.height !== (rotated ? video.width : video.height) ||
    withAudio(input) !== withAudio(output) || (seconds > 0 && !(diff < 0.1))) {
    throw new Error('透明 MOV 播放文件校验失败')
  }
  return signature
}

// Chromium 不解 QuickTime Animation / PNG / ProRes 4444。工程、音频、媒体信息仍指向原片。
// 只在播放时替换字节流，绝不能复用丢失透明度的降分辨率预览代理。
export async function resolveMovPlayback(source: string, supplied?: Metadata): Promise<string> {
  if (!/\.mov$/i.test(source)) return source
  const signature = await stamp(source)
  const key = createHash('sha256').update(JSON.stringify(['mov-alpha-v2', source, signature])).digest('hex')
  const cached = hits.get(key)
  if (cached?.path === source) return source
  const pending = active.get(key)
  if (pending) return pending
  const job = (async () => {
    if (cached && (await stamp(cached.path).catch(() => '')) === cached.stamp) return cached.path
    const input = supplied ?? ((await runFfprobeJson(source)) as Metadata)
    const video = input.streams?.find((v) => v.codec_type === 'video')
    if (!video || !streamHasAlpha(video) || !['qtrle', 'png', 'prores'].includes(video.codec_name ?? '')) {
      return remember(key, source, signature)
    }
    const dir = proxyDir()
    const path = join(dir, 'mov-alpha-' + key + '.webm')
    if (!cached) {
      const ready = await validate(path, input, video).catch(() => '')
      if (ready) return remember(key, path, ready)
    }
    // 同源多个范围请求共用一个任务，不同源串行编码，避免多条时间线同时占满内存。
    const create = encoderReady.then(async () => {
      await mkdir(dir, { recursive: true })
      const partial = join(dir, key + '-' + randomUUID() + '.partial')
      try {
        // FFmpeg 将未标色彩空间的 RGB 默认转为 BT.601。若未写矩阵，Chromium 常按 BT.709 解码。
        const matrix = video.color_space
        const color = matrix && !['unknown', 'gbr', 'rgb', 'unspecified'].includes(matrix)
          ? [] : ['-colorspace', 'smpte170m']
        await runFfmpeg([
          '-hide_banner', '-nostdin', '-v', 'error', '-y', '-i', source,
          '-map', '0:v:0', '-map', '0:a:0?', ...color, '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p',
          '-lossless', '1', '-auto-alt-ref', '0', '-deadline', 'good', '-cpu-used', '5',
          '-row-mt', '1', '-threads', '4', '-g', '30', '-fps_mode', 'passthrough',
          '-c:a', 'libopus', '-b:a', '160k', '-f', 'webm', partial
        ], undefined, { 任务: '透明 MOV 播放兼容', file: basename(source) })
        await validate(partial, input, video)
        if ((await stamp(source)) !== signature) throw new Error('转换期间原片已变化，请重新导入')
        await rename(partial, path)
        return remember(key, path, await stamp(path))
      } finally {
        await rm(partial, { force: true }).catch(() => {})
      }
    })
    encoderReady = create.then(() => {}, () => {})
    return create
  })()
  active.set(key, job)
  try {
    return await job
  } finally {
    active.delete(key)
  }
}
