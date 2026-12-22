/**
 * GitHub 项目推荐（宣传展示 风格 45）的「真录屏」和示例素材（repoTour.ts 用）：
 *
 * - recordPaints：离屏窗口按 30 帧一直在画，每一帧（paint 事件给的图）实时送进 ffmpeg 编成 H.264。
 *   按墙上的时钟写帧：哪一帧慢了就把上一张多写几次，录出来的时长和真实时间一样（动画不会变慢）。
 * - hasMotion：录之前先看这一屏有没有东西在动（首屏动画、自动播放的示例视频、README 里的 GIF），没动的屏不录。
 * - prepareExample：页面上找到的示例视频 / GIF / 大图下载下来，视频统一转成 H.264（带透明的 WebM 先贴在页面底色上），
 *   最长 8 秒、关键帧密（场景里逐帧对齐时 seek 快），再截一张首帧当作品墙上的封面。
 *
 * 编码器用代理同一套实测结果（encoderProbe.pickProxyEncoder：NVENC / QSV / AMF / MF / x264 / OpenH264 / VP8 依次试），只是质量参数调高。
 */
import { spawn } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { nativeImage, type BrowserWindow, type NativeImage } from 'electron'
import type { TourExample } from '../shared/repoTour'
import { pickProxyEncoder, type VideoEncoderProfile } from './encoderProbe'
import { resolveBinaries, runFfmpeg, runFfprobeJson } from './ffmpeg'
import { mainLog } from './fileLog'
import { httpGet } from './webMedia'

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))
type Rec = Record<string, unknown>
const rec = (v: unknown): Rec => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Rec) : {})
const even = (n: number): number => Math.max(2, Math.round(n / 2) * 2)

/** 录屏 / 示例的编码：代理那一套实测能用的编码器，质量调到「推近 2 倍还清楚」 */
async function encoder(): Promise<{ codec: string; ext: '.mp4' | '.webm'; args: string[] }> {
  const p: VideoEncoderProfile | null = await pickProxyEncoder(1080)
  const codec = p?.codec ?? 'libopenh264'
  const q: Record<string, string[]> = {
    h264_nvenc: ['-preset', 'p5', '-rc', 'vbr', '-cq', '21', '-b:v', '0'],
    h264_qsv: ['-preset', 'medium', '-global_quality', '21'],
    h264_amf: ['-quality', 'quality', '-rc', 'cqp', '-qp_i', '20', '-qp_p', '22'],
    h264_mf: ['-b:v', '12M'],
    libx264: ['-preset', 'fast', '-crf', '20'],
    libopenh264: ['-b:v', '12M', '-profile:v', 'constrained_baseline'],
    libvpx: ['-b:v', '10M', '-deadline', 'realtime', '-cpu-used', '6', '-auto-alt-ref', '0', '-lag-in-frames', '0']
  }
  // 关键帧每 10 帧一个：MG 场景逐帧 seek 视频，关键帧稀了每一帧都要从很远解起
  const gop = p ? p.gopArgs(10) : ['-g', '10']
  return { codec, ext: p?.ext ?? '.mp4', args: [...(q[codec] ?? q.libopenh264), ...gop] }
}

// ---------------------------------------------------------------------------
// 看这一屏有没有在动
// ---------------------------------------------------------------------------

/** 离屏窗口最近一次画出来的图（paint 事件）；没画过就截一张 */
export function paintTracker(win: BrowserWindow): { last: () => NativeImage | null; count: () => number; stop: () => void } {
  let last: NativeImage | null = null
  let n = 0
  const on = (_e: unknown, _dirty: unknown, image: NativeImage): void => {
    last = image
    n += 1
  }
  win.webContents.on('paint', on)
  return { last: () => last, count: () => n, stop: () => win.webContents.removeListener('paint', on) }
}

/** 两张缩略图有多少像素明显不一样（0..1） */
function changed(a: Buffer, b: Buffer): number {
  if (a.length !== b.length || !a.length) return 1
  let n = 0
  for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) n += 1
  return n / (a.length / 4)
}

/**
 * 看 ms 毫秒：每 150 毫秒取一张 120 像素宽的缩略图和上一张比，至少 3 次有 0.4% 以上的像素变了才算「在动」
 * （光标闪、小转圈动画变的像素不到这个数）。
 */
export async function hasMotion(tracker: ReturnType<typeof paintTracker>, ms = 1500): Promise<boolean> {
  let prev: Buffer | null = null
  let moving = 0
  const end = Date.now() + ms
  while (Date.now() < end) {
    await wait(150)
    const img = tracker.last()
    if (!img) continue
    const small = img.resize({ width: 120, quality: 'good' }).toBitmap()
    if (prev && changed(prev, small) > 0.004) moving += 1
    prev = small
    if (moving >= 3) return true
  }
  return false
}

// ---------------------------------------------------------------------------
// 录
// ---------------------------------------------------------------------------

/**
 * 把离屏窗口接下来 sec 秒的画面录成视频（30 帧）。按墙上时钟写帧，慢了就重复上一张，时长 = 真实时长。
 * maxW：录出来的视频最宽多少像素（窗口画面更宽就缩小）。返回实际文件路径（编码器不支持 H.264 时是 .webm）。
 */
export async function recordPaints(tracker: ReturnType<typeof paintTracker>, file: string, sec: number, maxW = 2560): Promise<{ path: string; w: number; h: number; sec: number } | null> {
  const { ffmpeg } = await resolveBinaries()
  const first = tracker.last()
  if (!ffmpeg || !first) return null
  const enc = await encoder()
  const out = file.replace(/\.[^.]+$/, enc.ext)
  const size = first.getSize()
  const w = even(Math.min(maxW, size.width))
  const h = even((size.height * w) / size.width)
  const fps = 30
  const args = ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-', '-vf', `scale=${w}:${h}:flags=lanczos,format=yuv420p`, '-c:v', enc.codec, ...enc.args, '-an', '-movflags', '+faststart', out]
  const child = spawn(ffmpeg, args, { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true })
  let err = ''
  child.stderr.on('data', (d: Buffer) => {
    err = (err + d.toString()).slice(-2000)
  })
  const closed = new Promise<number>((resolve) => child.on('close', (code) => resolve(code ?? -1)))
  const total = Math.round(sec * fps)
  const start = Date.now()
  let written = 0
  let lastJpg: Buffer | null = null
  let lastImg: NativeImage | null = null
  try {
    while (written < total) {
      const due = Math.min(total, Math.floor(((Date.now() - start) / 1000) * fps) + 1)
      if (due <= written) {
        await wait(Math.max(1, start + (written * 1000) / fps - Date.now()))
        continue
      }
      const img = tracker.last()
      if (img && (img !== lastImg || !lastJpg)) {
        lastJpg = img.toJPEG(90)
        lastImg = img
      }
      if (!lastJpg) break
      for (; written < due; written += 1) {
        if (!child.stdin.write(lastJpg)) await new Promise<void>((resolve) => child.stdin.once('drain', () => resolve()))
      }
    }
  } finally {
    child.stdin.end()
  }
  const code = await closed
  if (code !== 0 || !existsSync(out) || statSync(out).size < 1000) {
    mainLog('repoTour', 'warn', '录网页动画失败', { file: out, code, err: err.slice(-400) })
    return null
  }
  return { path: out, w, h, sec: Math.round((written / fps) * 100) / 100 }
}

// ---------------------------------------------------------------------------
// 示例素材：下载 + 转码
// ---------------------------------------------------------------------------

export type MediaHit = { kind: 'video' | 'gif' | 'image'; src: string; poster?: string; w: number; h: number; y: number; label: string }

/** 'rgb(27, 27, 29)' → '0x1b1b1d'（透明 / 认不出 → 给的默认色） */
export function hexColor(css: string, fallback: string): string {
  const m = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/.exec(css || '')
  if (!m || (m[4] !== undefined && Number(m[4]) < 0.5)) return fallback
  return '0x' + [m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, '0')).join('')
}

async function download(url: string, file: string): Promise<{ path: string; type: string } | null> {
  const out = await httpGet(url, { binary: true, timeoutMs: 45_000, maxBytes: 60 * 1024 * 1024 })
  if (!out.ok || !out.bytes?.length) return null
  await writeFile(file, out.bytes)
  return { path: file, type: out.contentType.toLowerCase() }
}

async function probe(path: string): Promise<{ codec: string; alpha: boolean; w: number; h: number; dur: number; frames: number } | null> {
  try {
    const j = rec(await runFfprobeJson(path))
    const streams = Array.isArray(j.streams) ? (j.streams as Rec[]) : []
    const v = streams.find((s) => s.codec_type === 'video')
    if (!v) return null
    const tags = rec(v.tags)
    const dur = Number(rec(j.format).duration) || Number(v.duration) || 0
    return {
      codec: String(v.codec_name ?? ''),
      alpha: String(tags.alpha_mode ?? tags.ALPHA_MODE ?? '') === '1' || /yuva|rgba|argb|bgra|pal8/.test(String(v.pix_fmt ?? '')),
      w: Number(v.width) || 0,
      h: Number(v.height) || 0,
      dur,
      frames: Number(v.nb_frames) || 0
    }
  } catch {
    return null
  }
}

/**
 * 一段视频 / GIF → 最长 8 秒的 H.264（长边不超过 1440，带透明的贴在 bg 色上），外加一张首帧封面。
 * 太短（< 0.6 秒）或者只有一帧的 GIF 当图片用。
 */
export async function transcodeExample(input: string, dir: string, base: string, bg: string, maxSec = 8): Promise<{ path: string; poster: string; w: number; h: number; sec: number } | null> {
  const info = await probe(input)
  if (!info || !info.w || !info.h) return null
  if (info.dur < 0.6 && info.frames <= 1) return null
  const k = Math.min(1, 1440 / Math.max(info.w, info.h))
  const w = even(info.w * k)
  const h = even(info.h * k)
  const enc = await encoder()
  const out = join(dir, `${base}${enc.ext}`)
  const sec = Math.min(maxSec, info.dur > 0 ? info.dur : maxSec)
  // 透明视频要用 libvpx 解（ffmpeg 自带的 vp8 / vp9 解码器会丢掉透明通道）
  const decoder = info.alpha && info.codec === 'vp8' ? ['-c:v', 'libvpx'] : info.alpha && info.codec === 'vp9' ? ['-c:v', 'libvpx-vp9'] : []
  const graph = info.alpha
    ? `color=c=${bg}:s=${w}x${h}:r=30[c];[0:v]scale=${w}:${h}:flags=lanczos,format=yuva420p[f];[c][f]overlay=shortest=1,fps=30,format=yuv420p[v]`
    : `[0:v]scale=${w}:${h}:flags=lanczos,fps=30,format=yuv420p[v]`
  try {
    await runFfmpeg(['-y', '-hide_banner', '-loglevel', 'error', ...decoder, '-i', input, '-t', String(sec), '-filter_complex', graph, '-map', '[v]', '-c:v', enc.codec, ...enc.args, '-an', '-movflags', '+faststart', out], undefined, { 用途: 'GitHub 项目推荐示例转码' })
    const poster = join(dir, `${base}-poster.jpg`)
    await runFfmpeg(['-y', '-hide_banner', '-loglevel', 'error', '-ss', String(Math.min(1, sec * 0.3)), '-i', out, '-frames:v', '1', '-q:v', '3', poster])
    return { path: out, poster, w, h, sec: Math.round(sec * 100) / 100 }
  } catch (error) {
    mainLog('repoTour', 'warn', '示例转码失败', { input, error: error instanceof Error ? error.message.slice(0, 300) : String(error) })
    return null
  }
}

/** 页面上找到的一个示例 → 下载转好的 TourExample（失败返回 null，不挡整个流程） */
export async function prepareExample(hit: MediaHit, dir: string, base: string, bg: string, from: TourExample['from']): Promise<TourExample | null> {
  await mkdir(dir, { recursive: true })
  const ext = (extname(new URL(hit.src).pathname) || '').toLowerCase()
  const raw = join(dir, `${base}-src${ext && ext.length <= 5 ? ext : hit.kind === 'image' ? '.img' : '.bin'}`)
  const got = await download(hit.src, raw)
  if (!got) return null
  try {
    if (hit.kind === 'image' && !/gif/.test(got.type)) {
      if (/svg/.test(got.type)) return null
      const img = nativeImage.createFromPath(raw)
      if (img.isEmpty()) return null
      const size = img.getSize()
      if (size.width < 560 || size.height < 240) return null
      const file = join(dir, `${base}.jpg`)
      await writeFile(file, img.toJPEG(92))
      return { kind: 'image', path: file, w: size.width, h: size.height, label: hit.label, from, src: hit.src }
    }
    const v = await transcodeExample(raw, dir, base, bg)
    if (!v) return null
    return { kind: 'video', path: v.path, poster: v.poster, w: v.w, h: v.h, sec: v.sec, label: hit.label, from, src: hit.src }
  } finally {
    await rm(raw, { force: true }).catch(() => undefined)
  }
}

/** 一条录屏当示例：截首帧封面 */
export async function liveAsExample(path: string, w: number, h: number, sec: number, label: string, from: TourExample['from']): Promise<TourExample | null> {
  const poster = path.replace(/\.[^.]+$/, '-poster.jpg')
  try {
    await runFfmpeg(['-y', '-hide_banner', '-loglevel', 'error', '-ss', '0.4', '-i', path, '-frames:v', '1', '-vf', 'scale=1280:-2', '-q:v', '3', poster])
  } catch {
    return null
  }
  return { kind: 'video', path, poster, w, h, sec, label, from }
}

