/**
 * MG 地图数据包的下载与状态（包的定义见 shared/mgData.ts，为什么不随软件分发也写在那里）。
 *
 * 存放：`<userData>/mg-data/<包 id>/<仓库内路径>`。场景渲染进程通过 `kb-mg://data/<包 id>/<路径>` 只读访问。
 * 下载复用模型 / 字体那条多源下载（localModelDownload.downloadToFile：换源、断点续传、逐段日志）。
 */
import { existsSync, statSync } from 'node:fs'
import { readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import {
  MG_DATA_PACKS,
  mgDataPack,
  nearestHistoryYear,
  type MgDataFile,
  type MgDataInstallRequest,
  type MgDataInstallResult,
  type MgDataPack,
  type MgDataProgress,
  type MgDataStatus,
  type MgTileLayer
} from '../shared/mgData'
import { mainCount, mainError, mainLog, registerDiagnosticsSection } from './fileLog'
import { downloadToFile } from './localModelDownload'
import { userDataRoot } from './paths'

export function mgDataDir(): string {
  return join(userDataRoot(), 'mg-data')
}

function packDir(pack: MgDataPack): string {
  return join(mgDataDir(), pack.id)
}

function localFile(pack: MgDataPack, file: MgDataFile): string {
  return join(packDir(pack), ...file.path.split('/'))
}

/** 存在、大小合理（±25%；瓦片这类只有估计大小的，不是空文件就行）。内容在下载完那一刻校验过，这里不重复解析 */
function fileReady(pack: MgDataPack, file: MgDataFile): boolean {
  const target = localFile(pack, file)
  if (!existsSync(target)) return false
  try {
    const size = statSync(target).size
    if (file.approx) return size > 600
    return size > file.bytes * 0.75 && size < file.bytes * 1.25
  } catch {
    return false
  }
}

/** 候选下载地址：文件自带地址的直接用；GitHub 上的走 jsDelivr（国内一般能直连）优先，GitHub 原站和代理兜底。都钉在 commit 上 */
function candidateUrls(pack: MgDataPack, file: MgDataFile): string[] {
  if (file.urls?.length) return file.urls
  if (!pack.repo) return []
  const { owner, name, ref } = pack.repo
  const raw = `https://raw.githubusercontent.com/${owner}/${name}/${ref}/${file.path}`
  return [
    `https://cdn.jsdelivr.net/gh/${owner}/${name}@${ref}/${file.path}`,
    `https://fastly.jsdelivr.net/gh/${owner}/${name}@${ref}/${file.path}`,
    `https://gcore.jsdelivr.net/gh/${owner}/${name}@${ref}/${file.path}`,
    raw,
    `https://ghfast.top/${raw}`
  ]
}

export function mgDataList(): MgDataStatus[] {
  return MG_DATA_PACKS.map((pack) => {
    const ready = pack.files.filter((f) => fileReady(pack, f))
    const status: MgDataStatus = {
      id: pack.id,
      name: pack.name,
      summary: pack.summary,
      license: pack.license,
      source: pack.source,
      notes: pack.notes,
      usage: pack.usage,
      bytes: pack.files.reduce((sum, f) => sum + f.bytes, 0),
      installedFiles: ready.length,
      totalFiles: pack.files.length,
      // 历史疆域按年份下、瓦片按需补：下了任何一份就算「能用」
      installed: pack.partial ? ready.length > 0 : ready.length === pack.files.length
    }
    if (pack.id === 'history') {
      status.years = ready.map((f) => f.year as number).sort((a, b) => a - b)
      status.availableYears = pack.files.map((f) => f.year as number)
    }
    return status
  })
}

/** 已经能用的包：包 id → 本地目录（交给渲染进程做 kb-mg://data 路由） */
export function mgDataRoots(): Record<string, string> {
  const out: Record<string, string> = {}
  for (const status of mgDataList()) {
    if (status.installedFiles > 0) {
      const pack = mgDataPack(status.id)
      if (pack) out[pack.id] = packDir(pack)
    }
  }
  return out
}

/**
 * 场景渲染进程按需补瓦片用的表：装了的瓦片包 → 本地目录 + 图层（地址模板、投影、最高级别）。
 * 渲染进程只认这里给的主机和路径格式，场景自己不能指定下载地址。
 */
export function mgDataRemote(): Record<string, { root: string; layers: MgTileLayer[] }> {
  const out: Record<string, { root: string; layers: MgTileLayer[] }> = {}
  for (const status of mgDataList()) {
    const pack = mgDataPack(status.id)
    if (pack?.tiles?.length && status.installedFiles > 0) out[pack.id] = { root: packDir(pack), layers: pack.tiles }
  }
  return out
}

/** 下载后的内容校验：GeoJSON 要能解析；图片看文件头（CDN 错误页、被劫持的 HTML 在这里拦下） */
async function validDownload(path: string): Promise<boolean> {
  if (/\.(jpe?g|png)$/i.test(path)) {
    try {
      const head = (await readFile(path)).subarray(0, 8)
      const jpg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff
      const png = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47
      return jpg || png
    } catch {
      return false
    }
  }
  try {
    const data = JSON.parse(await readFile(path, 'utf8')) as { type?: string; features?: unknown[] }
    return data.type === 'FeatureCollection' && Array.isArray(data.features)
  } catch {
    return false
  }
}

let installing: Promise<MgDataInstallResult> | null = null

export async function mgDataInstall(req: MgDataInstallRequest, onProgress?: (p: MgDataProgress) => void): Promise<MgDataInstallResult> {
  const pack = mgDataPack(String(req.pack))
  if (!pack) return { ok: false, message: `没有数据包「${String(req.pack)}」。有：${MG_DATA_PACKS.map((p) => p.id).join(' / ')}` }
  if (installing) return { ok: false, message: '已经有一个数据包在下载，等它完成再试' }
  const run = async (): Promise<MgDataInstallResult> => {
    let files = pack.files
    let years: number[] | undefined
    if (pack.id === 'history' && Array.isArray(req.years) && req.years.length) {
      years = [...new Set(req.years.map((y) => nearestHistoryYear(Number(y))))].sort((a, b) => a - b)
      files = pack.files.filter((f) => years?.includes(f.year as number))
    }
    const todo = files.filter((f) => !fileReady(pack, f))
    const started = Date.now()
    mainLog('mgData', 'info', '开始下载数据包', { pack: pack.id, 文件数: files.length, 需下载: todo.length, 年份: years })
    let bytes = 0
    let done = 0
    /** 一个文件：下载 → 校验；失败返回给人看的原因 */
    const one = async (file: MgDataFile, index: number): Promise<string | null> => {
      const dest = localFile(pack, file)
      try {
        await downloadToFile(candidateUrls(pack, file), dest, `${pack.id}/${file.path}`, 'mg-data', (patch) => {
          try {
            // 瓦片很小、一起下：进度按「第几个文件」报，单个文件内的字节进度没意义
            if (pack.tiles) onProgress?.({ pack: pack.id, file: file.path, index: done, count: todo.length, received: done, total: todo.length })
            else onProgress?.({ pack: pack.id, file: file.path, index, count: todo.length, received: patch.received ?? 0, total: patch.total || file.bytes })
          } catch {
            // 窗口关了，进度发不出去，不影响下载
          }
        })
      } catch (error) {
        mainError('mgData', '数据包文件下载失败', error, { pack: pack.id, file: file.path })
        mainCount('mgData.downloadFailed')
        return `「${file.path}」下载失败：${error instanceof Error ? error.message : String(error)}（网络不通时可以稍后再试）`
      }
      if (!(await validDownload(dest))) {
        await rm(dest, { force: true })
        mainCount('mgData.invalidFile')
        return `「${file.path}」下下来的不是有效的数据（可能被网络拦截换成了网页），已删除，请稍后再试`
      }
      bytes += statSync(dest).size
      done += 1
      return null
    }
    // 瓦片包几百个小文件：6 路并行；别的包文件大、一个一个下（断点续传、进度清楚）
    const lanes = pack.tiles ? 6 : 1
    let next = 0
    let firstError: string | null = null
    await Promise.all(
      Array.from({ length: Math.min(lanes, todo.length) }, async () => {
        while (next < todo.length && !firstError) {
          const index = next++
          const err = await one(todo[index] as MgDataFile, index)
          if (err && !firstError) firstError = err
        }
      })
    )
    if (firstError) {
      // 按年份 / 按瓦片下的包：前面下好的照样能用，说清楚，免得用户以为全白下了
      const kept = pack.partial && done > 0 ? `；这次已经下好的 ${done} 个文件可以直接用${years ? '（场景里缺的年份会退到已下载里最近的一份）' : ''}，再点一次只补没下的` : ''
      return { ok: false, message: firstError + kept }
    }
    mainLog('mgData', 'info', '数据包下载完成', { pack: pack.id, 下载文件: todo.length, 跳过: files.length - todo.length, MB: Math.round((bytes / 1048576) * 10) / 10, ms: Date.now() - started })
    return { ok: true, pack: pack.id, files: todo.length, bytes, skipped: files.length - todo.length, years }
  }
  installing = run().finally(() => {
    installing = null
  })
  return installing
}

registerDiagnosticsSection('MG 地图数据包', () =>
  mgDataList()
    .map((s) => `${s.id}：${s.installedFiles}/${s.totalFiles} 个文件${s.years?.length ? `（年份 ${s.years.join(',')}）` : ''}`)
    .join('\n')
)
