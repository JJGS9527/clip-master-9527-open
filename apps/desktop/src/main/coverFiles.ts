import { existsSync } from 'node:fs'
import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, join, resolve } from 'node:path'
import { dialog, type BrowserWindow } from 'electron'
import {
  COVER_SIDECAR_RATIOS,
  coverRatioSuffix,
  type CoverFormat,
  type CoverPickSaveRequest,
  type CoverPickSaveResult,
  type CoverSidecarRatio,
  type CoverWriteRequest,
  type CoverWriteResult
} from '../shared/coverFile'
import { runFfmpeg } from './ffmpeg'
import { timeKey } from './exportCopyFile'
import type { UploadCover } from '../shared/manualUpload'
import { mainCount, mainError, mainLog } from './fileLog'
import { registerMediaFiles, tempWorkDir } from './paths'

/**
 * 封面落盘：「导出封面」按钮（先弹保存对话框）和「导出视频时一并导出同名封面」。
 *
 * 写入位置只认两种来源（见 shared/coverFile.ts）：用户刚在对话框里选的路径（一次性），
 * 或本次运行里刚导出过的视频旁边。渲染进程传进来的其它路径一律拒绝。
 */

const CAT = 'cover:file'

/** 对话框选定后多久内必须写入（渲染封面、编 GIF 都在这段时间里） */
const PICK_TTL_MS = 30 * 60_000

/** 路径比较键：Windows 路径不分大小写 */
function keyOf(path: string): string {
  const full = resolve(path)
  return process.platform === 'win32' ? full.toLowerCase() : full
}

/** 用户刚在保存对话框里选定、还没写入的封面路径 → 选定时间。写完即删 */
const pickedPaths = new Map<string, number>()
/** 导出完成后重新登记，不能把上一次的同名封面误送给新视频。 */
type FinishedExport = { path: string; stamp: string; covers: Map<string, UploadCover> }
const exportOutputs = new Map<string, FinishedExport>()

export function finishedExport(path: string): FinishedExport | undefined {
  const file = exportOutputs.get(keyOf(path))
  return file?.stamp && timeKey(file.path) === file.stamp ? file : undefined
}

export function rememberExportOutput(path: string): void {
  if (!path) return
  exportOutputs.delete(keyOf(path))
  exportOutputs.set(keyOf(path), { path, stamp: timeKey(path), covers: new Map() })
  // 只留最近的一批：一次会话导出几百条已经很夸张了
  while (exportOutputs.size > 200) {
    const oldest = exportOutputs.keys().next().value
    if (oldest === undefined) break
    exportOutputs.delete(oldest)
  }
}

const FILTERS: Record<CoverFormat, { name: string; extensions: string[] }> = {
  png: { name: 'PNG 图片', extensions: ['png'] },
  jpg: { name: 'JPG 图片', extensions: ['jpg', 'jpeg'] },
  gif: { name: 'GIF 动图（贴纸动画会动）', extensions: ['gif'] }
}

function formatOf(path: string): CoverFormat | null {
  const ext = extname(path).toLowerCase()
  if (ext === '.png') return 'png'
  if (ext === '.jpg' || ext === '.jpeg') return 'jpg'
  if (ext === '.gif') return 'gif'
  return null
}

function safeStem(name: string | undefined): string {
  return (name ?? '').replace(/[\\/:*?"<>|]+/g, '_').trim().slice(0, 80)
}

/** 已存在就加「-2」「-3」… 直到不重名 */
function uniquePath(path: string): string {
  if (!existsSync(path)) return path
  const ext = extname(path)
  const stem = path.slice(0, path.length - ext.length)
  for (let n = 2; n < 1000; n += 1) {
    const next = `${stem}-${n}${ext}`
    if (!existsSync(next)) return next
  }
  return `${stem}-${Date.now()}${ext}`
}

/** 本次运行里写过的同名封面：再导出一次同一个视频时可以直接覆盖（那是我们自己上次写的） */
const writtenSidecars = new Set<string>()

/**
 * 同名封面的落点：`视频名.<格式>`。
 *
 * 那个位置已经有文件、又不是本次运行里我们自己写的（可能是作者自己做的同名图），
 * 就改用 `视频名-封面.<格式>`（再冲突就加序号），绝不悄悄覆盖。
 */
function sidecarTarget(video: string, format: CoverFormat, ratio?: CoverSidecarRatio): string {
  // 比例版本：视频名-4x3.png（同样的冲突规则：别人的同名文件不覆盖）
  const stem = join(dirname(video), basename(video, extname(video))) + (ratio ? coverRatioSuffix(ratio) : '')
  const plain = `${stem}.${format}`
  if (!existsSync(plain) || writtenSidecars.has(keyOf(plain))) return plain
  const named = `${stem}-封面.${format}`
  if (!existsSync(named) || writtenSidecars.has(keyOf(named))) return named
  return uniquePath(named)
}

export async function pickCoverSavePath(
  window: BrowserWindow | null,
  request: CoverPickSaveRequest
): Promise<CoverPickSaveResult> {
  const formats: CoverFormat[] = request?.animated ? ['png', 'jpg', 'gif'] : ['png', 'jpg']
  const options: Electron.SaveDialogOptions = {
    title: request?.title || '导出封面',
    defaultPath: `${safeStem(request?.defaultName) || '封面'}.png`,
    filters: formats.map((format) => FILTERS[format])
  }
  mainLog(CAT, 'debug', '打开「导出封面」保存对话框', { defaultPath: options.defaultPath, 可选格式: formats })
  const result = window ? await dialog.showSaveDialog(window, options) : await dialog.showSaveDialog(options)
  if (result.canceled || !result.filePath) {
    mainLog(CAT, 'info', '用户取消了导出封面')
    return { canceled: true }
  }
  let path = result.filePath
  let format = formatOf(path)
  if (!format || !formats.includes(format)) {
    // 扩展名被删掉 / 改成了这次不能用的格式（例如封面里没有动画却写了 .gif）：按 PNG 存。
    // 改过的名字没经过对话框的「覆盖确认」，已存在就另起一个名字，不能悄悄盖掉别的文件
    const stem = format ? path.slice(0, -extname(path).length) : path
    path = uniquePath(`${stem}.png`)
    format = 'png'
  }
  pickedPaths.set(keyOf(path), Date.now())
  mainLog(CAT, 'info', '用户选定了封面保存位置', { path, format })
  return { canceled: false, path, format }
}

function fail(message: string, data?: Record<string, unknown>): CoverWriteResult {
  mainLog(CAT, 'warn', message, data)
  return { ok: false, path: '', message }
}

export async function writeCoverOutput(request: CoverWriteRequest): Promise<CoverWriteResult> {
  const format = request?.format
  if (format !== 'png' && format !== 'jpg' && format !== 'gif') return fail('不支持的封面格式', { format })
  let target = ''
  if (request.target?.kind === 'picked') {
    const key = keyOf(request.target.path || '.')
    const at = pickedPaths.get(key)
    if (!at || Date.now() - at > PICK_TTL_MS) {
      mainCount('cover.write.rejected')
      return fail('这个位置不是刚在保存对话框里选定的，已拒绝写入', { path: request.target.path })
    }
    pickedPaths.delete(key)
    target = request.target.path
    if (formatOf(target) !== format) return fail('封面格式和保存的扩展名对不上', { path: target, format })
  } else if (request.target?.kind === 'sidecar') {
    const video = finishedExport(request.target.videoPath || '.')
    if (!video) {
      mainCount('cover.write.rejected')
      return fail('同名封面只能写在刚导出的视频旁边', { videoPath: request.target.videoPath })
    }
    const ratio = request.target.ratio
    if (ratio !== undefined && !COVER_SIDECAR_RATIOS.includes(ratio)) return fail('不认识的封面比例', { ratio })
    target = sidecarTarget(video.path, format, ratio)
  } else {
    return fail('没有给定封面的保存位置')
  }

  // 对话框里确认过覆盖这张图：同名的提示词 .txt 也算同一份导出，一起覆盖
  const overwroteImage = existsSync(target)
  try {
    await mkdir(dirname(target), { recursive: true })
    if (format === 'gif') {
      await encodeGif(request.frames ?? [], request.fps ?? 15, target)
    } else {
      const buffer = Buffer.from(request.dataBase64 ?? '', 'base64')
      if (!buffer.length) return fail('封面数据是空的', { target })
      await writeFile(target, buffer)
    }
    if (request.target.kind === 'sidecar') {
      writtenSidecars.add(keyOf(target))
      const { videoPath, ratio } = request.target
      finishedExport(videoPath)?.covers.set(ratio ?? '', { path: target, ratio })
    }
    // 写好的封面之后可能被拖进素材库、在预览里看：放行给 kb-media
    registerMediaFiles([target])
    mainCount(`cover.write.${format}`)
    mainLog(CAT, 'info', '封面已写入', { target, format, 来源: request.target.kind })
    const prompt = request.target.kind === 'picked' ? writeablePrompt(request.promptText) : ''
    if (!prompt) return { ok: true, path: target, message: `封面已保存：${target}` }
    const promptPath = await writeCoverPrompt(target, prompt, overwroteImage)
    return promptPath
      ? { ok: true, path: target, promptPath, message: `封面已保存：${target}；提示词：${promptPath}` }
      : { ok: true, path: target, message: `封面已保存：${target}；提示词 .txt 没写上（详见日志）` }
  } catch (error) {
    mainCount('cover.write.failed')
    mainError(CAT, '封面写入失败', error, { target, format })
    return { ok: false, path: '', message: `封面保存失败：${error instanceof Error ? error.message : String(error)}` }
  }
}

/** 提示词最长收多少字：再长就不是排版提示词了，防止渲染进程塞进来一大坨 */
const PROMPT_MAX_CHARS = 200_000

function writeablePrompt(text: unknown): string {
  if (typeof text !== 'string' || !text.trim()) return ''
  return text.slice(0, PROMPT_MAX_CHARS)
}

/**
 * 在封面图旁边写同名提示词：`封面.png` → `封面.txt`（UTF-8，换行统一成 CRLF，记事本里不挤成一行）。
 *
 * 那个 .txt 已经存在时：这次是确认过覆盖原图的就一起覆盖；否则另起名字（`封面-提示词.txt`、再冲突加序号），
 * 不悄悄盖掉用户自己的文件。写失败只记日志，不影响已经写好的图。
 */
async function writeCoverPrompt(imagePath: string, prompt: string, overwrite: boolean): Promise<string> {
  const stem = imagePath.slice(0, imagePath.length - extname(imagePath).length)
  const plain = `${stem}.txt`
  const target = !existsSync(plain) || overwrite ? plain : uniquePath(`${stem}-提示词.txt`)
  try {
    await writeFile(target, prompt.replace(/\r?\n/g, '\r\n'), 'utf8')
    mainCount('cover.write.prompt')
    mainLog(CAT, 'info', '封面提示词已写入', { target, 字数: prompt.length })
    return target
  } catch (error) {
    mainError(CAT, '封面提示词写入失败', error, { target })
    return ''
  }
}

/**
 * 逐帧 JPEG → GIF 动图。
 *
 * 两遍调色板（palettegen + paletteuse）：GIF 只有 256 色，直接编码会用一张通用调色板，
 * 渐变底图和贴纸的阴影全是色带；先按这段画面统计出专属调色板再抖动映射，观感接近原图。
 */
async function encodeGif(frames: string[], fps: number, target: string): Promise<void> {
  if (frames.length < 2) throw new Error('动图至少要两帧')
  const dir = tempWorkDir('kb-cover-anim', `gif-${Date.now()}`)
  try {
    for (let index = 0; index < frames.length; index += 1) {
      await writeFile(join(dir, `f${String(index).padStart(4, '0')}.jpg`), Buffer.from(frames[index] ?? '', 'base64'))
    }
    const rate = Math.max(4, Math.min(30, Math.round(fps)))
    // 先编到临时目录，成功了再拷到目标：编到一半失败时，目标位置原来的文件还完好
    const staged = join(dir, 'out.gif')
    await runFfmpeg(
      [
        '-y',
        '-hide_banner',
        '-framerate',
        String(rate),
        '-i',
        join(dir, 'f%04d.jpg'),
        '-filter_complex',
        '[0:v]split[a][b];[a]palettegen=stats_mode=full[p];[b][p]paletteuse=dither=sierra2_4a',
        '-loop',
        '0',
        staged
      ],
      undefined,
      { 用途: '封面 GIF 动图', 帧数: frames.length, fps: rate }
    )
    await copyFile(staged, target)
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined)
  }
}
