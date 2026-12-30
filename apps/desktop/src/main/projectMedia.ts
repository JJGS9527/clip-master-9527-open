/**
 * 保存工程时把「软件自己管的目录」里的素材收进工程文件夹（`<工程目录>\缓存\…`），并把工程里的路径改过去。
 *
 * ## 为什么要收
 *
 * 工程文件只存素材的绝对路径。用户自己导入的视频在哪就是哪（那是用户的文件，不该动）；
 * 可软件生成 / 下载的素材全在用户看不见的地方：
 * - 没保存过的工程，配音、AI 音乐 / 音效 / 图片、定格、抠像、MG 渲染都落在 `userData\缓存\未保存工程`
 *   —— 首次保存时以前**一个都不带走**（只带了封面图、自定义动效文档和 MG 场景源码）；
 * - 联网素材（B-roll、网页截图）一直在 `userData\web-media`，从来不进工程；
 * - 另存为到新目录，生成物还留在旧工程的 `缓存` 里；
 * - 更老的版本落在 kb-generated / kb-audio / kb-storyboard / 缓存\tts，启动时会按容量淘汰。
 *
 * 结果：工程文件夹里只有一个工程文件，「设置 → 清理未保存工程的缓存」、换台电脑、
 * 把工程文件夹拷走，配音和 B-roll 就全没了。2026-10-13 罗斯福那份：配音 11 MB 在未保存工程缓存，
 * 14 段 B-roll 73 MB 在 web-media，工程文件夹里一个素材文件都没有。
 *
 * ## 规则
 *
 * - 只收软件自己管的目录：未保存工程缓存、别的工程的 `缓存\<分类>`、web-media、旧版生成目录、
 *   会被定期清掉的临时生成目录。用户自己的文件、资产目录、代理（随时能重建）都不动。
 * - **复制不搬走**：同一份缓存可能还被别的工程、曲库、画布引用着，搬走就是替别人制造失链。
 * - 保留原来的相对结构（`AI配音\x.wav`、`MG场景\<id>\renders\v3.mp4`），联网素材放进 `联网素材\`，
 *   旧版目录放进 `旧版生成\<原目录名>\`；出处旁注 `<文件>.source.json` 一起带上。
 * - 目标已有同名文件：大小一样当作同一份直接用，不一样另起名字（`名字-2.mp4`）。
 * - 已经在这个工程缓存里的不再碰：收过一次以后，再保存什么都不用复制。
 *
 * 这个模块只用 node:fs / node:path（目录由调用方传进来），方便脱离 Electron 单测。
 */

import { randomUUID } from 'node:crypto'
import { constants, existsSync } from 'node:fs'
import { copyFile, link, mkdir, open, rm, stat } from 'node:fs/promises'
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import type { Project } from '@kb/project-schema'
import { projectFileRefs, rewriteMediaPaths } from '../shared/projectMediaPaths'

export type ProjectMediaRoots = {
  /** 收到哪：`<工程目录>\缓存` */
  targetCacheRoot: string
  /** 未保存工程的缓存根（`userData\缓存\未保存工程`） */
  unsavedCacheRoot: string
  /** 缓存分类文件夹名（AI配音、MG场景…）：认「别的工程的 `缓存\<分类>`」用 */
  cacheFolders: readonly string[]
  /** 联网素材下载目录（`userData\web-media`） */
  webMediaRoot: string
  /** 旧版生成目录、会被定期清掉的临时生成目录 */
  legacyRoots: readonly string[]
  /** 不动的目录：资产根、代理目录… */
  keepRoots: readonly string[]
}

export type CollectedMedia = {
  project: Project
  /** 旧路径 → 新路径（只含真的换了位置的） */
  moved: Record<string, string>
  /** 这次新复制的文件数 */
  copied: number
  /** 目标里已有同一份、直接用的 */
  reused: number
  /** 这次复制的字节数 */
  bytes: number
  /** 该收但文件已经不在了（失链素材，交给打开时的重链接去处理） */
  missing: string[]
  failed: Array<{ path: string; error: string }>
}

/** 联网素材在工程缓存里的文件夹 */
export const WEB_MEDIA_FOLDER = '联网素材'
/** 旧版生成目录在工程缓存里的文件夹 */
export const LEGACY_FOLDER = '旧版生成'

function keyOf(path: string): string {
  const full = resolve(path)
  return process.platform === 'win32' ? full.toLowerCase() : full
}

function isUnder(path: string, root: string): boolean {
  if (!path || !root) return false
  const probe = keyOf(path)
  const base = keyOf(root)
  return probe !== base && probe.startsWith(base.endsWith(sep) ? base : base + sep)
}

/**
 * 这个文件该收到工程缓存里的哪个位置；null = 不用收（用户自己的文件、资产、代理、已经在这个工程里的）。
 */
export function collectTarget(path: string, roots: ProjectMediaRoots): string | null {
  if (!path || !isAbsolute(path) || /^kb-[a-z]+:/i.test(path)) return null
  if (isUnder(path, roots.targetCacheRoot)) return null
  if (roots.keepRoots.some((root) => isUnder(path, root))) return null
  // 旧版目录先认：`缓存\tts` 名字里也带「缓存」
  for (const legacy of roots.legacyRoots) {
    if (isUnder(path, legacy)) return join(roots.targetCacheRoot, LEGACY_FOLDER, basename(resolve(legacy)), relative(legacy, path))
  }
  if (isUnder(path, roots.unsavedCacheRoot)) return join(roots.targetCacheRoot, relative(roots.unsavedCacheRoot, path))
  if (isUnder(path, roots.webMediaRoot)) return join(roots.targetCacheRoot, WEB_MEDIA_FOLDER, relative(roots.webMediaRoot, path))
  /**
   * 别的工程的缓存：`…\缓存\<分类文件夹>\…`。分类文件夹名对得上才算 ——
   * 用户自己也可能有个叫「缓存」的文件夹放素材，那是用户的文件，不该被复制一份。
   */
  const parts = resolve(path).split(sep)
  for (let index = parts.length - 3; index >= 0; index -= 1) {
    if (parts[index] !== '缓存') continue
    // Older builds may have generated and referenced a cached map before
    // the first save. Its original temporary root is not the current one.
    const folder = index + (parts[index+1] === '未保存工程' ? 2 : 1)
    if (folder < parts.length - 1 && roots.cacheFolders.includes(parts[folder] ?? '')) {
      return join(roots.targetCacheRoot, ...parts.slice(folder))
    }
  }
  return null
}

/** The size alone cannot distinguish two same-name renders or cached masks. */
async function sameMedia(left: string, right: string, bytes: number): Promise<boolean> {
  if ((await stat(right)).size !== bytes) return false
  const a = await open(left, 'r')
  try {
    const b = await open(right, 'r')
    try {
      const x = Buffer.allocUnsafe(Math.min(bytes, 512 * 1024))
      const y = Buffer.allocUnsafe(x.length)
      for (let pos = 0; pos < bytes;) {
        const length = Math.min(x.length, bytes - pos)
        const [p,q] = await Promise.all([a.read(x,0,length,pos),b.read(y,0,length,pos)])
        const read = Math.min(p.bytesRead, q.bytesRead)
        if (!read || !x.subarray(0,read).equals(y.subarray(0,read))) return false
        pos += read
      }
      return true
    } finally {
      await b.close()
    }
  } finally {
    await a.close()
  }
}

/** Publish only a complete copy. A competing save must never replace an
 * existing project's file, even if it chose the same proposed filename. */
async function copyInto(path: string, target: string): Promise<{ path: string; copied: boolean; bytes: number }> {
  const size = (await stat(path)).size
  const ext = extname(target)
  const stem = basename(target, ext)
  let candidate = target
  let reuse = false
  let partial: string | undefined
  try {
    for (let n = 2; ; n++) {
      if (existsSync(candidate)) {
        if (await sameMedia(path, candidate, size)) {
          reuse = true
          break
        }
      } else {
        if (!partial) {
          await mkdir(dirname(target), { recursive: true })
          partial = join(dirname(target), '.media-' + randomUUID() + '.part')
          await copyFile(path, partial, constants.COPYFILE_EXCL)
        }
        try {
          try {
            await link(partial, candidate)
          } catch (e) {
            const code = (e as NodeJS.ErrnoException).code
            if (!['ENOTSUP','ENOSYS','EINVAL','EPERM','EACCES','EXDEV'].includes(code ?? '')) throw e
            await copyFile(partial, candidate, constants.COPYFILE_EXCL)
          }
          break
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
          if (await sameMedia(path, candidate, size)) {
            reuse = true
            break
          }
        }
      }
      candidate = join(dirname(target), stem + '-' + n + ext)
    }
  } finally {
    if (partial) await rm(partial,{force:true}).catch(() => undefined)
  }
  // 联网素材的出处旁注（来源角标、片尾出处卡、「能不能商用」都按它）
  const sidecar = `${path}.source.json`
  if (existsSync(sidecar) && !existsSync(`${candidate}.source.json`)) {
    await copyFile(sidecar, `${candidate}.source.json`, constants.COPYFILE_EXCL).catch(() => undefined)
  }
  return { path: candidate, copied: !reuse, bytes: reuse ? 0 : size }
}

/**
 * 把工程用到的、在软件自己目录里的素材收进工程缓存。复制失败的保持原路径（不影响保存本身）。
 * 「用到」= 素材路径、配乐原曲、片段自带的声音、片段参数里的图片（网页截图卡的 img），见 shared/projectMediaPaths.ts。
 */
export async function collectProjectMedia(project: Project, roots: ProjectMediaRoots): Promise<CollectedMedia> {
  const moved: Record<string, string> = {}
  const missing: string[] = []
  const failed: Array<{ path: string; error: string }> = []
  let copied = 0
  let reused = 0
  let bytes = 0
  for (const path of projectFileRefs(project)) {
    const target = collectTarget(path, roots)
    if (!target) continue
    if (!existsSync(path)) {
      missing.push(path)
      continue
    }
    try {
      const result = await copyInto(path, target)
      moved[path] = result.path
      if (result.copied) {
        copied += 1
        bytes += result.bytes
      } else {
        reused += 1
      }
    } catch (error) {
      failed.push({ path, error: error instanceof Error ? error.message : String(error) })
    }
  }
  return { project: rewriteMediaPaths(project, moved), moved, copied, reused, bytes, missing, failed }
}
