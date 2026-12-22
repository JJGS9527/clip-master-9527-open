/**
 * 音效文件自带的「名称 / 描述」标签：列清单时挂到每个文件上（带缓存），右键编辑时写回文件本身。
 *
 * - 读：sfxTagRead.ts 自己解析文件头，不跑 ffprobe（外部资产音效一万多个）。
 * - 写：ffmpeg `-c copy` 只改标签、不重新编码，先写到同目录的临时文件，读回核对无误再替换原文件；
 *   核对不过、替换失败都删掉临时文件，原文件不动。
 * - OGG / Opus 的 Vorbis 注释在流上：只写全局 -metadata 时旧的流级 TITLE 会留着、描述被拼成「旧;新」，
 *   所以这几种格式另外按流写一遍（-metadata:s:a:0）。
 */
import { constants, existsSync, statSync } from 'node:fs'
import { access, rename, unlink } from 'node:fs/promises'
import { basename, dirname, extname, join, resolve, sep } from 'node:path'
import { randomBytes } from 'node:crypto'
import {
  SFX_RENAME_FILE_WITH_TITLE,
  SFX_TAG_DESCRIPTION_MAX,
  SFX_TAG_TITLE_MAX,
  SFX_TAG_WRITABLE_EXTS,
  type SfxTagWriteRequest,
  type SfxTagWriteResult
} from '../shared/sfxTags'
import { externalAssetsRoot } from './externalAssets'
import { mainLog } from './fileLog'
import { runFfmpeg, runFfprobeJson } from './ffmpeg'
import { freeMusicRoot } from './freeMusic'
import { freeSfxRoot } from './freeSfx'
import { handleLogged } from './ipcLog'
import { readSfxTags, type SfxTagInfo } from './sfxTagRead'
import { dropOverlay, overlayFor, overlayKeyOf, overlayPath, setOverlay, type SfxTagRoots } from './sfxTagOverlay'

/** key = 路径|mtimeMs|字节数：文件改过就自然失效 */
const cache = new Map<string, SfxTagInfo>()
const CONCURRENCY = 16

function cacheKey(file: { path: string; mtimeMs: number; bytes: number }): string {
  return `${file.path}|${file.mtimeMs}|${file.bytes}`
}

/** 允许改名称 / 描述的根目录：无版权音效、无版权音乐、外部资产「音效」 */
function tagRoots(): SfxTagRoots {
  return { free: freeSfxRoot(), freeMusic: freeMusicRoot(), external: join(externalAssetsRoot(), '音效') }
}

function forget(path: string): void {
  const prefix = `${path}|`
  for (const key of [...cache.keys()]) if (key.startsWith(prefix)) cache.delete(key)
}

/** 给一批文件挂上名称 / 描述标签（没有标签的原样返回） */
export async function withSfxTags<T extends { path: string; mtimeMs: number; bytes: number }>(
  files: T[]
): Promise<Array<T & { title?: string; description?: string }>> {
  const out: Array<T & { title?: string; description?: string }> = new Array(files.length)
  const roots = tagRoots()
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < files.length) {
      const index = next
      next += 1
      const file = files[index]
      const key = cacheKey(file)
      let tags = cache.get(key)
      if (!tags) {
        tags = await readSfxTags(file.path)
        cache.set(key, tags)
      }
      // 用户目录里的覆盖表（升级重装后、或文件写不进去时改过的名称 / 描述）优先，见 sfxTagOverlay.ts
      const over = overlayFor(file.path, roots)
      const title = over ? over.title : tags.title
      const description = over ? over.description : tags.description
      out[index] = {
        ...file,
        ...(title ? { title } : {}),
        ...(description ? { description } : {})
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, files.length) }, worker))
  return out
}

/** path 是否在 root 里面（解析后的绝对路径比前缀，Windows 不分大小写；和 externalAssets.ts 的同一个判法） */
function isInside(root: string, path: string): boolean {
  const base = resolve(root)
  const full = resolve(path)
  const a = process.platform === 'win32' ? base.toLowerCase() : base
  const b = process.platform === 'win32' ? full.toLowerCase() : full
  return b.startsWith(a.endsWith(sep) ? a : a + sep)
}

const VORBIS_EXTS = new Set(['.ogg', '.oga', '.opus', '.flac'])
const STREAM_TAG_EXTS = new Set(['.ogg', '.oga', '.opus'])

function errCode(error: unknown): string {
  return error && typeof error === 'object' && 'code' in error ? String((error as { code: unknown }).code) : ''
}

function errText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

async function dropTmp(tmp: string): Promise<void> {
  try {
    await unlink(tmp)
  } catch {
    // 临时文件没生成出来
  }
}

/** 把名称 / 描述写进音频文件本身（不重新编码）；roots = 允许改的文件夹 */
export async function writeSfxTags(req: SfxTagWriteRequest, roots: string[]): Promise<SfxTagWriteResult & { denied?: boolean }> {
  const file = resolve(req.path)
  const title = req.title.trim()
  const description = req.description.trim()
  /** denied = 文件在、但写不进去（没有写权限 / 只读 / 被占用 / 格式不支持）：调用方可以改记到用户目录的覆盖表 */
  const fail = (message: string, denied = false): SfxTagWriteResult & { denied?: boolean } => {
    mainLog('sfxTags', 'warn', `音效标签没写成：${message}`, { file })
    return { ok: false, message, path: file, ...(denied ? { denied } : {}) }
  }
  if (!roots.some((root) => root && isInside(root, file))) return fail(`只能改外部资产「音效」文件夹、无版权音效和无版权音乐文件夹里的文件：${file}`)
  try {
    if (!statSync(file).isFile()) return fail(`不是文件：${file}`)
  } catch {
    return fail(`文件不存在：${file}`)
  }
  const ext = extname(file).toLowerCase()
  if (!(SFX_TAG_WRITABLE_EXTS as readonly string[]).includes(ext)) return fail(`这种格式（${ext || '无扩展名'}）不支持写名称和描述`, true)
  const dir = dirname(file)
  try {
    await access(file, constants.W_OK)
    await access(dir, constants.W_OK)
  } catch {
    return fail(`没有写权限：${file}（文件只读，或装在受保护的目录里）`, true)
  }
  const stem = basename(file, extname(file))
  const tmp = join(dir, `${stem}.kbtag-${randomBytes(3).toString('hex')}${ext}`)
  const args = ['-y', '-hide_banner', '-loglevel', 'error', '-i', file, '-map', '0', '-c', 'copy', '-map_metadata', '0', '-metadata', `title=${title}`]
  if (VORBIS_EXTS.has(ext)) {
    args.push('-metadata', `description=${description}`, '-metadata', `comment=${description}`)
  } else {
    // MP3 / WAV / M4A 的描述放在注释里；旧的「description」清掉，免得读回来还是旧的
    args.push('-metadata', 'description=', '-metadata', `comment=${description}`)
  }
  if (STREAM_TAG_EXTS.has(ext)) {
    args.push('-metadata:s:a:0', `title=${title}`, '-metadata:s:a:0', `description=${description}`, '-metadata:s:a:0', `comment=${description}`)
  }
  if (ext === '.mp3') args.push('-id3v2_version', '3')
  args.push(tmp)
  try {
    await runFfmpeg(args, undefined, { 用途: '写音效标签', file })
  } catch (error) {
    await dropTmp(tmp)
    return fail(`写名称和描述失败：${errText(error)}`)
  }
  // 先核对临时文件：对不上就不替换，原文件保持原样
  const back = await readSfxTags(tmp)
  if ((back.title ?? '') !== title || (back.description ?? '') !== description) {
    await dropTmp(tmp)
    return fail(`写进去后读回来不一致（读到的名称「${back.title ?? ''}」），原文件没动`)
  }
  if (VORBIS_EXTS.has(ext)) {
    try {
      const [before, after] = await Promise.all([runFfprobeJson(file), runFfprobeJson(tmp)])
      const duration = (probe: unknown): number => Number((probe as { format?: { duration?: string } }).format?.duration)
      const originalSeconds = duration(before)
      const seconds = duration(after)
      if (!Number.isFinite(originalSeconds) || !Number.isFinite(seconds) || Math.abs(seconds - originalSeconds) > 0.1) {
        await dropTmp(tmp)
        return fail('写标签后的音频时长异常', true)
      }
    } catch (error) {
      await dropTmp(tmp)
      return fail(`写标签后无法核对音频时长：${errText(error)}`, true)
    }
  }
  try {
    await rename(tmp, file)
  } catch (error) {
    await dropTmp(tmp)
    const code = errCode(error)
    if (['EBUSY', 'EPERM', 'EACCES', 'EROFS'].includes(code)) return fail(`文件被占用或没有写权限（${code}）：${file}`, true)
    return fail(`替换原文件失败：${errText(error)}`)
  }
  forget(file)
  let path = file
  let renameNote = ''
  if (SFX_RENAME_FILE_WITH_TITLE && title) {
    const safe = title.replace(/[\\/:*?"<>|]/g, '').trim()
    const target = join(dir, `${safe}${ext}`)
    if (!safe || target.toLowerCase() === file.toLowerCase()) {
      // 名称和文件名一样（或全是不能用的字符）：不用改
    } else if (existsSync(target)) {
      renameNote = `；同名文件「${safe}${ext}」已存在，文件名没改`
    } else {
      try {
        await rename(file, target)
        path = target
        renameNote = `；文件名改成「${safe}${ext}」`
      } catch (error) {
        renameNote = `；文件名没改成（${errCode(error) || errText(error)}）`
      }
    }
  }
  mainLog('sfxTags', 'info', '音效名称 / 描述已写进文件', { file, path, title })
  return { ok: true, message: `已把名称「${title || '（空）'}」和描述写进文件${renameNote}`, path, title, description }
}

export function registerSfxTagsIpc(): void {
  handleLogged('sfxTags:write', (_event, raw: unknown) => {
    const req = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
    const path = typeof req.path === 'string' ? req.path : ''
    if (!path) return { ok: false, message: '没给文件路径', path: '' } satisfies SfxTagWriteResult
    const title = typeof req.title === 'string' ? req.title.slice(0, SFX_TAG_TITLE_MAX) : ''
    const description = typeof req.description === 'string' ? req.description.slice(0, SFX_TAG_DESCRIPTION_MAX) : ''
    return writeSfxTagsKept({ path, title: title.trim(), description: description.trim() })
  })
}

/**
 * 右键「编辑名称和描述」：写进文件，同时按 sfxTagOverlay.ts 的规则记到用户目录的覆盖表 ——
 * 无版权音效（随安装包带，升级重装会被覆盖）每次都记；外部资产只在文件写不进去时记，写成功了就删掉旧的覆盖。
 * 文件写不进去、记到了覆盖表：返回 ok，消息里写清楚文件没改的原因和存到了哪里。
 */
async function writeSfxTagsKept(req: SfxTagWriteRequest): Promise<SfxTagWriteResult> {
  const roots = tagRoots()
  const where = overlayKeyOf(req.path, roots)
  const result = await writeSfxTags(req, [roots.external, roots.free, roots.freeMusic])
  const { denied, ...plain } = result
  if (!where) return plain
  try {
    if (result.ok) {
      if (where.kind === 'free' || where.kind === 'freeMusic') {
        setOverlay(where.kind, where.key, req.title, req.description)
        return { ...plain, message: `${plain.message}；另外在用户目录存了一份（升级重装后还在）` }
      }
      dropOverlay('external', where.key)
      return plain
    }
    if (!denied) return plain
    setOverlay(where.kind, where.key, req.title, req.description)
    mainLog('sfxTags', 'info', '文件写不进去，名称 / 描述改记到用户目录的覆盖表', { file: req.path, kind: where.kind, overlay: overlayPath() })
    return {
      ok: true,
      message: `文件没改（${plain.message}）；名称「${req.title || '（空）'}」和描述存在用户目录（${overlayPath()}），列表、搜索和 AI 都用这份`,
      path: plain.path,
      title: req.title,
      description: req.description
    }
  } catch (error) {
    // 覆盖表写不进去：文件写成功的照样算成功，只是没留备份；文件也没写成就把两个原因一起报
    const why = error instanceof Error ? error.message : String(error)
    mainLog('sfxTags', 'warn', '音效名称覆盖表写不进去', { file: req.path, error: why })
    return result.ok ? { ...plain, message: `${plain.message}（用户目录的备份没存成：${why}）` } : { ...plain, message: `${plain.message}；用户目录也存不进去：${why}` }
  }
}
