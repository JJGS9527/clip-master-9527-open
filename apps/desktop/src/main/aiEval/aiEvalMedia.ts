/**
 * 三维动效 风格21「AI 剪辑大测评」的主进程小工具（编排工具 编排工具 和测评采集器用）：
 *
 * - aiEval:readJson：读测评目录里的 contestants.json（只认 .json）；
 * - aiEval:writeJson：采集器把测评数据写回去；
 * - aiEval:probe：时长 / 宽高；
 * - aiEval:logo：随包的 AI 公司 logo（SVG）转成的 PNG 路径；
 * - aiEval:frame：取一帧当海报（原片播放前那张）；
 * - aiEval:solid：一张纯色图（整片舞台的承载画面）；
 * - aiEval:timelapse：把一整段剪辑过程的录屏压成「进度条那几秒」的延时视频，前后用首帧 / 末帧补齐到片段长度
 *   （外部 ffmpeg 直接做，不走时间线变速；whole = 全程等间隔压进去，first = 先 N 倍快放再取开头）。
 *
 * 产物放缓存目录的「AI测评」下，生成后登记成可读的媒体文件。
 */
import { app } from 'electron'
import { existsSync, mkdirSync, statSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, join } from 'node:path'
import { createHash } from 'node:crypto'
import { runFfmpeg, runFfprobeJson } from '../ffmpeg'
import { mainLog } from '../fileLog'
import { handleLogged } from '../ipcLog'
import { cacheRoot, registerMediaFiles } from '../paths'
import { evalEncoder, withExt } from './aiEvalEncode'

type Raw = Record<string, unknown>
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d)

function outDir(): string {
  const dir = join(cacheRoot(), 'AI测评')
  mkdirSync(dir, { recursive: true })
  return dir
}

function tag(parts: unknown[]): string {
  return createHash('sha1').update(JSON.stringify(parts)).digest('hex').slice(0, 12)
}

/** 随包的 AI 公司 logo 目录（resources/mg/assets/ailogos，@lobehub/icons MIT，见同目录 NOTICE.txt）：正式版在 resourcesPath，开发版在 app 目录 */
function ailogosDir(): string | null {
  const parts = ['mg', 'assets', 'ailogos']
  const packaged = join(process.resourcesPath ?? '', ...parts)
  const dev = [join(app.getAppPath(), 'resources', ...parts), join(__dirname, '..', '..', 'resources', ...parts)]
  for (const dir of app.isPackaged ? [packaged, ...dev] : [...dev, packaged]) {
    if (dir && existsSync(join(dir, 'index.json'))) return dir
  }
  return null
}

/**
 * 资料卡、开场环上的厂商 logo：随包的是 SVG，舞台按图片路径读，所以转成 PNG 放缓存目录。
 * 第一次：没有 PNG 时把 SVG 原文回给渲染进程，它画成 PNG（Canvas）再带着 png（base64）调一次，这里写盘、登记。
 */
async function bundledLogo(req: Raw): Promise<{ ok: boolean; message: string; path?: string; svg?: string }> {
  const id = str(req.id).replace(/[^a-z0-9-]/gi, '')
  if (!id) return { ok: false, message: '没给 logo id' }
  const dir = join(outDir(), 'logos')
  mkdirSync(dir, { recursive: true })
  const png = join(dir, `${id}.png`)
  const data = str(req.png)
  if (data) {
    await writeFile(png, Buffer.from(data.replace(/^data:image\/png;base64,/, ''), 'base64'))
    registerMediaFiles([png])
    return { ok: true, message: '', path: png }
  }
  if (existsSync(png) && statSync(png).size > 0) {
    registerMediaFiles([png])
    return { ok: true, message: '', path: png }
  }
  const src = ailogosDir()
  // 随包就是 PNG 的（剪辑高手9527 自己的图标 kb9527.png）直接用
  const pngFile = src ? join(src, `${id}.png`) : ''
  if (pngFile && existsSync(pngFile)) {
    registerMediaFiles([pngFile])
    return { ok: true, message: '', path: pngFile }
  }
  const svgFile = src ? join(src, `${id}.svg`) : ''
  if (!svgFile || !existsSync(svgFile)) return { ok: false, message: `随包的 logo 里没有 ${id}` }
  return { ok: false, message: '要先画成 PNG', svg: await readFile(svgFile, 'utf8') }
}

export async function probeMedia(path: string): Promise<{ ok: boolean; message: string; durationSec?: number; width?: number; height?: number; hasAudio?: boolean }> {
  if (!path || !existsSync(path)) return { ok: false, message: `文件不存在：${path}` }
  try {
    const info = (await runFfprobeJson(path)) as { format?: { duration?: string }; streams?: Array<{ codec_type?: string; width?: number; height?: number; duration?: string; tags?: Record<string, string>; side_data_list?: Array<{ rotation?: number }> }> }
    const v = info.streams?.find((s) => s.codec_type === 'video')
    const rot = Math.abs(Number(v?.tags?.rotate ?? v?.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? 0)) % 180 === 90
    const d = Number(info.format?.duration ?? v?.duration ?? 0)
    return {
      ok: true,
      message: '',
      durationSec: Number.isFinite(d) ? d : 0,
      width: rot ? v?.height : v?.width,
      height: rot ? v?.width : v?.height,
      hasAudio: Boolean(info.streams?.some((s) => s.codec_type === 'audio'))
    }
  } catch (error) {
    return { ok: false, message: `读不出媒体信息：${error instanceof Error ? error.message : String(error)}` }
  }
}

async function frame(req: Raw): Promise<Raw> {
  const input = str(req.input)
  const at = Math.max(0, num(req.atSec, 0.4))
  if (!existsSync(input)) return { ok: false, message: `文件不存在：${input}` }
  const out = str(req.output) || join(outDir(), `poster-${tag([input, statSync(input).mtimeMs, at])}.jpg`)
  if (!existsSync(out)) await runFfmpeg(['-hide_banner', '-loglevel', 'error', '-y', '-ss', String(at), '-i', input, '-frames:v', '1', '-q:v', '2', out], undefined, { 用途: 'AI 测评海报' })
  registerMediaFiles([out])
  return { ok: existsSync(out), message: existsSync(out) ? '' : '海报没取出来', path: out }
}

async function solid(req: Raw): Promise<Raw> {
  const w = Math.max(16, Math.round(num(req.width, 1080)))
  const h = Math.max(16, Math.round(num(req.height, 1440)))
  const color = /^#[0-9a-f]{6}$/i.test(str(req.color)) ? str(req.color) : '#000000'
  const out = join(outDir(), `solid-${color.slice(1)}-${w}x${h}.png`)
  if (!existsSync(out)) await runFfmpeg(['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `color=c=0x${color.slice(1)}:s=${w}x${h}`, '-frames:v', '1', out], undefined, { 用途: 'AI 测评承载画面' })
  registerMediaFiles([out])
  return { ok: existsSync(out), message: existsSync(out) ? '' : '承载画面没做出来', path: out }
}

/**
 * 延时视频：总长 durationSec；[barStart, barEnd] 里放压缩后的录屏，之前停在首帧、之后停在末帧。
 * whole：整段录屏均匀压进进度条那几秒；first：speed 倍快放后取开头那几秒。
 */
async function timelapse(req: Raw): Promise<Raw> {
  const input = str(req.input)
  if (!existsSync(input)) return { ok: false, message: `录屏不存在：${input}` }
  const info = await probeMedia(input)
  const inDur = info.durationSec ?? 0
  if (!info.ok || inDur <= 0.1) return { ok: false, message: info.message || '录屏没有时长' }
  const D = Math.max(0.5, num(req.durationSec, 6))
  const a = Math.min(D - 0.2, Math.max(0, num(req.barStartSec, 1)))
  const b = Math.min(D, Math.max(a + 0.2, num(req.barEndSec, a + 3)))
  const mode = str(req.mode) === 'first' ? 'first' : 'whole'
  const speed = mode === 'first' ? Math.max(1, num(req.speed, 20)) : inDur / (b - a)
  const height = Math.max(240, Math.round(num(req.height, 1080)))
  const enc = await evalEncoder(height)
  const out = withExt(str(req.output) || join(outDir(), `timelapse-${basename(input, extname(input)).slice(0, 24)}-${tag([input, statSync(input).mtimeMs, D, a, b, mode, speed, height])}.mp4`), enc.ext)
  if (!existsSync(out)) {
    mkdirSync(dirname(out), { recursive: true })
    const vf = [
      `setpts=PTS/${speed.toFixed(6)}`,
      'fps=30',
      `scale=-2:${height}:flags=lanczos`,
      `trim=duration=${(b - a).toFixed(3)}`,
      'setpts=PTS-STARTPTS',
      `tpad=start_duration=${a.toFixed(3)}:start_mode=clone:stop_duration=${Math.max(0, D - b + 0.5).toFixed(3)}:stop_mode=clone`,
      'format=yuv420p'
    ].join(',')
    await runFfmpeg(['-hide_banner', '-loglevel', 'error', '-y', '-i', input, '-vf', vf, '-an', '-t', D.toFixed(3), ...enc.args, ...(enc.ext === '.mp4' ? ['-movflags', '+faststart'] : []), out], undefined, { 用途: 'AI 测评录屏延时', 倍速: speed.toFixed(1) })
  }
  registerMediaFiles([out])
  mainLog('aiEval', 'info', '录屏延时视频', { 录屏: input, 原长: inDur.toFixed(1), 倍速: speed.toFixed(1), 片长: D, 进度条: [a, b] })
  return { ok: existsSync(out), message: existsSync(out) ? '' : '延时视频没做出来', path: out, speed }
}

/** 人物底片铺满 durationSec：比它短时循环（loop）或来回放（pingpong），去掉原声 */
async function extend(req: Raw): Promise<Raw> {
  const input = str(req.input)
  if (!existsSync(input)) return { ok: false, message: `人物视频不存在：${input}` }
  const info = await probeMedia(input)
  const inDur = info.durationSec ?? 0
  const D = Math.max(0.5, num(req.durationSec, 10))
  if (!info.ok || inDur <= 0.2) return { ok: false, message: info.message || '人物视频没有时长' }
  const mode = str(req.mode) === 'loop' ? 'loop' : 'pingpong'
  const enc = await evalEncoder(1080)
  const out = withExt(join(outDir(), `host-${mode}-${tag([input, statSync(input).mtimeMs, D, mode])}.mp4`), enc.ext)
  if (!existsSync(out)) {
    const args =
      mode === 'loop' || inDur >= D
        ? ['-hide_banner', '-loglevel', 'error', '-y', '-stream_loop', '-1', '-i', input, '-t', D.toFixed(3), '-an', '-vf', 'fps=30,format=yuv420p', ...enc.args, out]
        : ['-hide_banner', '-loglevel', 'error', '-y', '-i', input, '-filter_complex', `[0:v]fps=30,format=yuv420p,split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1:a=0,loop=loop=-1:size=${Math.ceil(inDur * 60) + 2},trim=duration=${D.toFixed(3)},setpts=PTS-STARTPTS[v]`, '-map', '[v]', '-an', ...enc.args, out]
    await runFfmpeg(args, undefined, { 用途: 'AI 对口型人物底片铺满', 方式: mode })
  }
  registerMediaFiles([out])
  return { ok: existsSync(out), message: existsSync(out) ? '' : '人物底片没铺出来', path: out }
}

/** 画面 + 声音合成一条（对口型出的视频配上配音，风格21 的真人口播模式要带声音的主播视频） */
async function mux(req: Raw): Promise<Raw> {
  const video = str(req.video)
  const audio = str(req.audio)
  if (!existsSync(video) || !existsSync(audio)) return { ok: false, message: '画面或声音文件不存在' }
  const start = Math.max(0, num(req.audioStartSec, 0))
  const D = num(req.durationSec, 0)
  const out = str(req.output) || join(outDir(), `${basename(video, extname(video)).slice(0, 30)}-有声-${tag([video, audio, start, D])}.mp4`)
  await runFfmpeg(['-hide_banner', '-loglevel', 'error', '-y', '-i', video, '-ss', start.toFixed(3), '-i', audio, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', ...(D > 0 ? ['-t', D.toFixed(3)] : ['-shortest']), '-movflags', '+faststart', out], undefined, { 用途: 'AI 对口型配上声音' })
  registerMediaFiles([out])
  return { ok: existsSync(out), message: existsSync(out) ? '' : '合成失败', path: out }
}

export function registerAiEvalMediaIpc(): void {
  handleLogged('aiEval:extend', (_event, req: Raw) => extend(req ?? {}))
  handleLogged('aiEval:mux', (_event, req: Raw) => mux(req ?? {}))
  handleLogged('aiEval:readJson', async (_event, path: unknown) => {
    const p = str(path)
    if (!p || extname(p).toLowerCase() !== '.json') return { ok: false, message: '只能读 .json 文件' }
    if (!existsSync(p)) return { ok: false, message: `文件不存在：${p}` }
    try {
      return { ok: true, message: '', data: JSON.parse((await readFile(p, 'utf8')).replace(/^\uFEFF/, '')) as unknown }
    } catch (error) {
      return { ok: false, message: `JSON 读不出来：${error instanceof Error ? error.message : String(error)}` }
    }
  })
  handleLogged('aiEval:writeJson', async (_event, path: unknown, data: unknown) => {
    const p = str(path)
    if (!p || extname(p).toLowerCase() !== '.json') return { ok: false, message: '只能写 .json 文件' }
    mkdirSync(dirname(p), { recursive: true })
    await writeFile(p, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
    return { ok: true, message: '', path: p }
  })
  handleLogged('aiEval:probe', (_event, path: unknown) => probeMedia(str(path)))
  // 编排工具 auto 没给测评目录时新建一个（软件缓存目录\AI测评\run-时间）
  handleLogged('aiEval:newRunDir', () => {
    const dir = join(outDir(), `run-${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}`)
    mkdirSync(dir, { recursive: true })
    return { ok: true, path: dir }
  })
  handleLogged('aiEval:logo', (_event, req: Raw) => bundledLogo(req ?? {}))
  handleLogged('aiEval:frame', (_event, req: Raw) => frame(req ?? {}))
  handleLogged('aiEval:solid', (_event, req: Raw) => solid(req ?? {}))
  handleLogged('aiEval:timelapse', (_event, req: Raw) => timelapse(req ?? {}))
}
