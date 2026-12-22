import { existsSync, readFileSync } from 'node:fs'
import { copyFile, open, readdir, stat } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import { dialog, type BrowserWindow } from 'electron'
import type { SoundFontFile, SoundFontImportResult, SoundFontLicense } from '../shared/soundfont'
import { soundfontCatalogItem } from '../shared/soundfontCatalog'
import { mainCount, mainError, mainLog } from './fileLog'
import { assetDir } from './storage'

/**
 * SoundFont 音色库（sf2 / sf3）的导入与清单。
 *
 * 导入 = 复制进资产目录「音色库」：
 * - 资产根在 kb-media 白名单里，渲染进程可以直接按 URL 读（几十上百 MB 的文件不走 IPC 拷贝）；
 * - 换工程、清缓存都还在；用户想删就去资产目录里删（软件里不删资产，和其它资产一致）。
 * 选文件的对话框在主进程里弹：渲染进程不经手任何路径，就不存在「让主进程复制任意文件」这种口子。
 */
const MAX_BYTES = 2 * 1024 * 1024 * 1024

function extOf(path: string): 'sf2' | 'sf3' | null {
  const ext = extname(path).toLowerCase()
  return ext === '.sf2' ? 'sf2' : ext === '.sf3' ? 'sf3' : null
}

/** 许可说明的旁路文件（下载目录下的音色库才有，见 soundfontCatalog.ts） */
export function licenseSidecarPath(soundfontPath: string): string {
  return `${soundfontPath}.license.json`
}

export type LicenseSidecar = {
  catalogId?: string
  label?: string
  license?: SoundFontLicense
  source?: string
  urls?: string[]
  /** 下载时校验过的内容哈希和字节数（文件被换掉的话对不上，许可说明就不作数） */
  sha256?: string
  bytes?: number
  /** 校验时文件的修改时间：大小和修改时间都没变，清单判断「已下载」就不用再读一遍文件算哈希 */
  mtimeMs?: number
  /** 从压缩包里解出来的：压缩包的名字和哈希 */
  archive?: { fileName: string; sha256: string }
  downloadedAt?: string
  licenseText?: string
}

/** 读一个音色库旁边的许可说明（没有 / 坏了返回 null） */
export function readLicenseSidecar(soundfontPath: string): LicenseSidecar | null {
  const file = licenseSidecarPath(soundfontPath)
  if (!existsSync(file)) return null
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as LicenseSidecar
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

/** 文件头是不是 RIFF…sfbk（扩展名对但内容不对的，别拷进资产） */
export async function looksLikeSoundFont(path: string): Promise<boolean> {
  let handle: Awaited<ReturnType<typeof open>> | null = null
  try {
    handle = await open(path, 'r')
    const head = Buffer.alloc(12)
    await handle.read(head, 0, 12, 0)
    return head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'sfbk'
  } catch {
    return false
  } finally {
    await handle?.close()
  }
}

export async function listSoundFonts(): Promise<SoundFontFile[]> {
  const dir = assetDir('soundfont')
  const out: SoundFontFile[] = []
  try {
    for (const name of await readdir(dir)) {
      const ext = extOf(name)
      if (!ext) continue
      const path = join(dir, name)
      try {
        const info = await stat(path)
        if (!info.isFile() || info.size <= 12) continue
        const raw = readLicenseSidecar(path)
        // 许可说明记着下载时的字节数：文件后来被换成别的（大小对不上）就不再按它标许可
        const sidecar = raw && (raw.bytes === undefined || raw.bytes === info.size) ? raw : null
        // 单件乐器对应的 GM 音色号按当前清单给（清单以后调整了，已下载的也跟着对）
        const gmProgram = sidecar?.catalogId ? soundfontCatalogItem(sidecar.catalogId)?.gmProgram : undefined
        out.push({
          path,
          name: sidecar?.label || name.slice(0, -4),
          size: info.size,
          mtime: info.mtimeMs,
          ext,
          ...(sidecar?.license ? { license: sidecar.license } : {}),
          ...(sidecar?.catalogId ? { catalogId: sidecar.catalogId } : {}),
          ...(gmProgram !== undefined ? { gmProgram } : {})
        })
      } catch {
        // 读不到属性就跳过
      }
    }
  } catch (error) {
    mainError('soundfont', '读取音色库目录失败', error, { dir })
  }
  out.sort((a, b) => b.mtime - a.mtime)
  return out
}

export async function importSoundFonts(window: BrowserWindow | null): Promise<SoundFontImportResult> {
  const options: Electron.OpenDialogOptions = {
    title: '导入 SoundFont 音色库（sf2 / sf3）',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'SoundFont', extensions: ['sf2', 'sf3'] }]
  }
  const picked = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options)
  if (picked.canceled || !picked.filePaths.length) return { ok: false, items: [], message: '已取消' }
  const dir = assetDir('soundfont')
  const items: SoundFontFile[] = []
  const skipped: string[] = []
  for (const source of picked.filePaths.slice(0, 20)) {
    const ext = extOf(source)
    try {
      const info = await stat(source)
      if (!ext || !info.isFile() || info.size > MAX_BYTES || !(await looksLikeSoundFont(source))) {
        skipped.push(`${basename(source)}（不是 sf2 / sf3，或超过 2GB）`)
        continue
      }
      const stem = basename(source).slice(0, -4).replace(/[\\/:*?"<>|]/g, '_').slice(0, 80) || 'soundfont'
      let target = join(dir, `${stem}.${ext}`)
      let reuse = false
      for (let n = 2; ; n += 1) {
        try {
          const existing = await stat(target)
          // 同名同大小：当成同一个文件，不再拷一份
          if (existing.size === info.size) {
            reuse = true
            break
          }
          target = join(dir, `${stem} (${n}).${ext}`)
        } catch {
          break
        }
      }
      if (!reuse) await copyFile(source, target)
      const saved = await stat(target)
      items.push({ path: target, name: basename(target).slice(0, -4), size: saved.size, mtime: saved.mtimeMs, ext })
      mainCount('soundfont.imported')
    } catch (error) {
      mainError('soundfont', '导入音色库失败', error, { source })
      skipped.push(`${basename(source)}（复制失败）`)
    }
  }
  mainLog('soundfont', 'info', '导入音色库', { 导入: items.length, 跳过: skipped })
  return {
    ok: items.length > 0,
    items,
    message: items.length
      ? `已导入 ${items.length} 个音色库${skipped.length ? `；跳过：${skipped.join('、')}` : ''}`
      : `没有导入：${skipped.join('、') || '没有可用的文件'}`
  }
}
