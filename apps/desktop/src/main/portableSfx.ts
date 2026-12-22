/** 便携版音效伴随包。
 * 两个 ZIP 一起解压时不用写盘。单独解压程序时也能识别旁边或上一级的配套 ZIP。
 * 清单随主程序封在 app.asar 中，只接受打包时核验过的同一份文件。
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { lstat, mkdir, mkdtemp, open, rename, rm, writeFile, type FileHandle } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { Unzip } from 'fflate'
import { FREE_SFX_DIR_PARTS } from '../shared/freeSfx'

export type PortableSfxPack = { fileName: string; bytes: number; sha256: string; count: number }

export function readPortableSfxPack(appPath: string): PortableSfxPack | undefined {
  const file = join(appPath, 'out', 'main', 'portable-sfx.json')
  if (!existsSync(file)) return
  const pack = JSON.parse(readFileSync(file, 'utf8')) as PortableSfxPack
  if (basename(pack.fileName) !== pack.fileName || !pack.fileName.endsWith('.zip') ||
      !/^[a-f\d]{64}$/.test(pack.sha256) || !(pack.bytes > 0 && pack.count > 0)) throw new Error('便携版音效包清单无效')
  return pack
}

/** Windows 的「全部提取」可能给每个 ZIP 建立独立目录。 */
export function portableSfxFolders(home: string, pack?: PortableSfxPack): string[] {
  const roots = [home]
  if (pack) {
    const name = basename(pack.fileName, '.zip')
    roots.push(join(home, name), join(dirname(home), name))
  }
  return roots.map(root => join(root, ...FREE_SFX_DIR_PARTS))
}

async function verify(file: FileHandle, pack: PortableSfxPack): Promise<void> {
  const stats = await file.stat()
  if (!stats.isFile() || stats.size !== pack.bytes) throw new Error('音效压缩包大小不符，请核对下载是否完整')
  const hash = createHash('sha256')
  for await (const part of file.createReadStream({ start: 0, autoClose: false })) hash.update(part)
  if (hash.digest('hex') !== pack.sha256) throw new Error('音效包校验未通过，请使用与便携版配套的原始 ZIP')
}

// 发行脚本用 7-Zip 的存储模式打包。只写清单、来源说明和一层分类里的 OGG，不执行包内脚本。
async function unpack(file: FileHandle, pack: PortableSfxPack, stage: string): Promise<void> {
  const prefix = FREE_SFX_DIR_PARTS.join('/') + '/'
  const docs = new Set(['catalog.json', 'LICENSES.md', 'README.md'])
  const written = new Set<string>()
  const hash = createHash('sha256')
  const batch: { name: string; data: Buffer }[] = []
  const reader = new Unzip(entry => {
    if (entry.name.endsWith('/') || entry.name === '怎么装.txt') return
    const name = entry.name.slice(prefix.length)
    const parts = name.split('/')
    if (!entry.name.startsWith(prefix) || entry.compression !== 0 || !entry.size || entry.size > 64 * 1024 ** 2 ||
        parts.some(p => !p || p.startsWith('.') || /[\\:<>"|?*\x00-\x1f]|[. ]$/.test(p)) ||
        (!docs.has(name) && !(parts.length === 2 && /\.ogg$/i.test(parts[1])))) {
      throw new Error('音效包结构与发行清单不一致')
    }
    const data = Buffer.alloc(entry.size)
    let at = 0
    entry.ondata = (error, chunk, final) => {
      if (error) throw error
      data.set(chunk, at)
      at += chunk.length
      if (!final) return
      if (at !== data.length || written.has(name)) throw new Error('音效包内存在残缺或重复的文件')
      written.add(name)
      batch.push({ name, data })
    }
    entry.start()
  })
  const made = new Set<string>()
  for await (const chunk of file.createReadStream({ start: 0, autoClose: false, highWaterMark: 512 * 1024 })) {
    hash.update(chunk)
    reader.push(chunk)
    for (const { name } of batch) {
      const folder = dirname(name)
      if (folder !== '.' && !made.has(folder)) {
        await mkdir(join(stage, folder))
        made.add(folder)
      }
    }
    await Promise.all(batch.map(({ name, data }) => writeFile(join(stage, name), data, { flag: 'wx' })))
    batch.length = 0
  }
  reader.push(new Uint8Array(), true)
  if (hash.digest('hex') !== pack.sha256 || batch.length || written.size !== pack.count + docs.size ||
      [...docs].some(name => !written.has(name))) throw new Error('音效包内容不完整')
}

export async function installPortableSfx(home: string, pack: PortableSfxPack): Promise<string | undefined> {
  const folders = portableSfxFolders(home, pack)
  const ready = folders.find(folder => existsSync(join(folder, 'catalog.json')))
  if (ready) return ready
  const zip = [home, dirname(home)].map(dir => join(dir, pack.fileName)).find(p => existsSync(p))
  if (!zip) return
  const destination = folders[0]
  if (existsSync(destination)) throw new Error('音效目录已存在但缺少清单，已保留原文件。请将两个包一起解压到新目录')
  const archive = await open(zip, 'r')
  try {
    await verify(archive, pack)
    const parent = dirname(destination)
    await mkdir(parent, { recursive: true })
    const stat = await lstat(parent)
    if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('便携版素材目录必须为本地文件夹')
    const stage = await mkdtemp(join(parent, '.sfx-'))
    try {
      await unpack(archive, pack, stage)
      await rename(stage, destination)
    } catch (error) {
      await rm(stage, { recursive: true, force: true })
      // 两个窗口同时启动时，已经由另一个进程完成安装。
      if (!existsSync(join(destination, 'catalog.json'))) throw error
    }
    return destination
  } finally {
    await archive.close()
  }
}
