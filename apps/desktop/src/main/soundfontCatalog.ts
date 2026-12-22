import { createHash } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import {
  SOUNDFONT_CATALOG,
  soundfontCatalogItem,
  type SoundFontCatalogItem,
  type SoundFontCatalogStatus,
  type SoundFontDownloadProgress,
  type SoundFontDownloadResult
} from '../shared/soundfontCatalog'
import { downloadToFile } from './localModelDownload'
import { licenseSidecarPath, looksLikeSoundFont, readLicenseSidecar, type LicenseSidecar } from './soundfontFiles'
import { assetDir } from './storage'
import { mainCount, mainError, mainLog } from './fileLog'
import { runLogged } from './runLog'

/**
 * 免费可商用音色库的下载（清单在 shared/soundfontCatalog.ts）。
 *
 * 下到资产目录「音色库」—— 和用户自己导入的音色库放在一起，清单、加载、换工程都走同一条路；
 * 旁边存一份许可说明 `<文件名>.license.json`（许可、作者、来源、哈希、下载时间、许可原文），
 * 以后谁拿到这个文件夹都知道这些音色库能不能商用、该怎么署名。
 *
 * 网络部分复用模型下载那条经过实战的路径（多源换源、断点续传、content-length 校验），不另写一份。
 * 完整性按清单里钉死的字节数 + sha256 判断：先下到带哈希前缀的临时文件（别的版本的半截文件不会被续上），
 * 校验通过才改名成正式文件；「已下载」也按哈希认，同名的别的文件（用户自己导入的）不算、也不覆盖。
 *
 * 压缩包（FreePats 的单件乐器是 .7z / .tar.bz2）：压缩包先按它自己的字节数 + sha256 校验，
 * 再用系统自带的 tar（Windows 10 1803 起自带 bsdtar）解到「音色库」里的临时目录，按字节数 + sha256 找出那个 sf2 放到位。
 * 只解哈希对得上的压缩包 —— 包里是什么事先就知道，不会解开来路不明的东西。
 * 这台电脑的 tar 解不开（较老的 Windows 10 不支持 7z / bz2）：压缩包原样放进「音色库」文件夹，告诉用户怎么手动解压导入。
 */

type ProgressFn = (progress: SoundFontDownloadProgress) => void

/** 一次「下载」最多连着试几次（网络中途断开时续传） */
const DOWNLOAD_ATTEMPTS = 4

/** 正式文件名；同名的位置被别的文件（用户自己导入的同名音色库）占了，就用带哈希前缀的备用名 */
function candidatesOf(item: SoundFontCatalogItem): string[] {
  const dir = assetDir('soundfont')
  const ext = extname(item.fileName)
  const stem = item.fileName.slice(0, item.fileName.length - ext.length)
  return [join(dir, item.fileName), join(dir, `${stem}-${item.sha256.slice(0, 8)}${ext}`)]
}

/** 下载用的临时文件：名字带内容哈希（压缩包条目按压缩包的哈希），清单换了版本也不会接着旧版本的半截文件续传 */
function tempOf(item: SoundFontCatalogItem): string {
  return join(assetDir('soundfont'), `.${item.id}-${(item.archive?.sha256 ?? item.sha256).slice(0, 16)}.download`)
}

/** 解不开的压缩包放在这里（用户看得见的名字），下次点下载直接拿它重试解压 */
function keptArchiveOf(item: SoundFontCatalogItem): string | null {
  return item.archive ? join(assetDir('soundfont'), item.archive.fileName) : null
}

/** 已经下好、还没解开的压缩包（放进「音色库」的那份，或者还在临时文件名上的那份）：只看大小，清单用 */
function pendingArchiveOf(item: SoundFontCatalogItem): string | null {
  if (!item.archive) return null
  for (const path of [keptArchiveOf(item)!, tempOf(item)]) {
    try {
      if (statSync(path).size === item.archive.bytes) return path
    } catch {
      // 不在
    }
  }
  return null
}

function extractDirOf(item: SoundFontCatalogItem): string {
  return join(assetDir('soundfont'), `.${item.id}-extract`)
}

/** Windows 自带的 bsdtar（能解 .7z / .tar.bz2）。用绝对路径：PATH 里要是有 Git 带的 GNU tar，它会把「C:」当成远程主机名 */
function tarCommand(): string {
  if (process.platform === 'win32') {
    const sys = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')
    if (existsSync(sys)) return sys
  }
  return 'tar'
}

/** 文件内容的 sha256（流式读，几十 MB 也不占内存、不卡主进程） */
function sha256File(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256')
    const stream = createReadStream(path)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('error', reject)
    stream.on('end', () => resolve(hash.digest('hex')))
  })
}

/** 算过的哈希（按 路径 + 大小 + 修改时间 记，文件没动就不再算） */
const hashCache = new Map<string, { size: number; mtimeMs: number; sha256: string }>()

async function contentHash(path: string): Promise<string | null> {
  let size = 0
  let mtimeMs = 0
  try {
    const info = statSync(path)
    size = info.size
    mtimeMs = info.mtimeMs
  } catch {
    return null
  }
  const hit = hashCache.get(path)
  if (hit && hit.size === size && hit.mtimeMs === mtimeMs) return hit.sha256
  try {
    const sha256 = await sha256File(path)
    hashCache.set(path, { size, mtimeMs, sha256 })
    return sha256
  } catch {
    return null
  }
}

/** 这个文件的字节数、哈希是不是这两个 */
async function fileMatches(path: string, bytes: number, sha256: string): Promise<boolean> {
  try {
    const info = statSync(path)
    if (!info.isFile() || info.size !== bytes) return false
  } catch {
    return false
  }
  return (await contentHash(path)) === sha256
}

/** 这个文件是不是清单里的那一个（字节数一样、哈希一样） */
async function isExactly(path: string, item: SoundFontCatalogItem): Promise<boolean> {
  let info: ReturnType<typeof statSync>
  try {
    info = statSync(path)
  } catch {
    return false
  }
  if (!info.isFile() || info.size !== item.bytes) return false
  const sidecar = readLicenseSidecar(path)
  // 快路径：下载时校验过、之后没动过（大小和修改时间都和许可说明里记的一样）—— 不用再读一遍上百 MB 的文件算哈希
  if (sidecar?.sha256 === item.sha256 && sidecar.bytes === info.size && sidecar.mtimeMs === info.mtimeMs) return true
  const ok = (await contentHash(path)) === item.sha256
  if (ok && sidecar?.sha256 === item.sha256 && sidecar.mtimeMs !== info.mtimeMs) {
    // 旧版本写的许可说明没记修改时间：补上，下次走快路径
    try {
      writeFileSync(licenseSidecarPath(path), JSON.stringify({ ...sidecar, mtimeMs: info.mtimeMs } satisfies LicenseSidecar, null, 2), 'utf8')
    } catch {
      // 写不了就下次再算
    }
  }
  return ok
}

async function installedAt(item: SoundFontCatalogItem): Promise<string | null> {
  for (const path of candidatesOf(item)) if (await isExactly(path, item)) return path
  return null
}

export async function listSoundFontCatalog(): Promise<SoundFontCatalogStatus[]> {
  return Promise.all(
    SOUNDFONT_CATALOG.map(async (item) => {
      const path = await installedAt(item)
      const pending = path ? null : pendingArchiveOf(item)
      return {
        id: item.id,
        group: item.group,
        label: item.label,
        fileName: item.fileName,
        bytes: item.bytes,
        downloadBytes: item.archive?.bytes ?? item.bytes,
        ...(item.archive ? { archiveFormat: item.archive.format } : {}),
        license: item.license,
        note: item.note,
        source: item.source,
        installed: Boolean(path),
        ...(path ? { path } : {}),
        ...(pending ? { pendingArchive: pending } : {})
      }
    })
  )
}

function emit(onProgress: ProgressFn | undefined, id: string, patch: Partial<SoundFontDownloadProgress>): void {
  const received = patch.received ?? 0
  const total = patch.total ?? 0
  try {
    onProgress?.({
      id,
      received,
      total,
      percent: total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 0,
      phase: patch.phase ?? 'download',
      message: patch.message ?? ''
    })
  } catch (error) {
    // 进度是往渲染进程发 IPC，窗口关了会抛；不能让它中断下载
    mainLog('soundfont', 'debug', '下载进度回调失败（窗口可能已关闭）', { detail: error instanceof Error ? error.message : String(error) })
  }
}

/** 许可原文（小文件）：失败不影响音色库本身能用，许可说明里退回写摘要 + 地址 */
async function fetchLicenseText(item: SoundFontCatalogItem): Promise<string> {
  if (!item.licenseUrls.length) return ''
  const tmp = join(assetDir('soundfont'), `.${item.id}.license.tmp`)
  try {
    await downloadToFile(item.licenseUrls, tmp, `${item.label} 许可原文`, 'soundfont')
    const text = readFileSync(tmp, 'utf8')
    return text.length > 64 * 1024 ? text.slice(0, 64 * 1024) : text
  } catch (error) {
    mainLog('soundfont', 'warn', '许可原文下载失败，许可说明里只写摘要和地址', { id: item.id, detail: error instanceof Error ? error.message : String(error) })
    return ''
  } finally {
    removeQuietly(tmp)
    removeQuietly(`${tmp}.part`)
  }
}

/** 压缩包里带的许可 / 说明文件（按文件名找，不分大小写），拼成一段存进许可说明 */
function readLicenseFiles(files: string[], names: readonly string[] | undefined): string {
  if (!names?.length) return ''
  const wanted = new Set(names.map((n) => n.toLowerCase()))
  const parts: string[] = []
  let total = 0
  for (const file of files) {
    if (!wanted.has(basename(file).toLowerCase())) continue
    try {
      const text = readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
      parts.push(`==== ${basename(file)} ====\n${text.trim()}\n`)
      total += text.length
      if (total > 64 * 1024) break
    } catch {
      // 读不了就跳过这一份
    }
  }
  return parts.join('\n')
}

function removeQuietly(path: string): void {
  try {
    if (existsSync(path)) unlinkSync(path)
  } catch {
    // 临时文件删不掉不要紧
  }
}

function removeDirQuietly(path: string): void {
  try {
    rmSync(path, { recursive: true, force: true })
  } catch {
    // 删不掉的临时目录下次解压前还会再清
  }
}

/** 解压目录里的所有文件（包里就几个文件；防御性地限个数和层数） */
function walkFiles(dir: string, depth = 0, out: string[] = []): string[] {
  if (depth > 6 || out.length > 500) return out
  let names: string[] = []
  try {
    names = readdirSync(dir)
  } catch {
    return out
  }
  for (const name of names) {
    const path = join(dir, name)
    try {
      if (statSync(path).isDirectory()) walkFiles(path, depth + 1, out)
      else out.push(path)
    } catch {
      // 读不到属性就跳过
    }
  }
  return out
}

function writeSidecar(item: SoundFontCatalogItem, target: string, licenseText: string): void {
  let mtimeMs: number | undefined
  try {
    mtimeMs = statSync(target).mtimeMs
  } catch {
    mtimeMs = undefined
  }
  const body: LicenseSidecar = {
    catalogId: item.id,
    label: item.label,
    license: item.license,
    source: item.source,
    urls: item.urls,
    sha256: item.sha256,
    bytes: item.bytes,
    ...(mtimeMs !== undefined ? { mtimeMs } : {}),
    ...(item.archive ? { archive: { fileName: item.archive.fileName, sha256: item.archive.sha256 } } : {}),
    downloadedAt: new Date().toISOString(),
    licenseText: licenseText || `（许可原文没下载下来，见 ${item.license.url ?? item.licenseUrls[0] ?? item.source}）`
  }
  writeFileSync(licenseSidecarPath(target), JSON.stringify(body, null, 2), 'utf8')
}

/** 正在下载的（按清单 id）：主窗口的音效页和独立的 AI 音乐窗口可能同时点同一个，两份下载会写同一个临时文件 */
const inflight = new Map<string, { promise: Promise<SoundFontDownloadResult>; listeners: Set<ProgressFn> }>()

export function downloadSoundFontFromCatalog(id: string, onProgress?: ProgressFn): Promise<SoundFontDownloadResult> {
  const running = inflight.get(id)
  if (running) {
    // 后来的窗口挂上进度，等同一份下载的结果
    if (onProgress) running.listeners.add(onProgress)
    return running.promise
  }
  const listeners = new Set<ProgressFn>(onProgress ? [onProgress] : [])
  const fanOut: ProgressFn = (progress) => {
    for (const fn of listeners) {
      try {
        fn(progress)
      } catch (error) {
        mainLog('soundfont', 'debug', '下载进度回调失败（窗口可能已关闭）', { detail: error instanceof Error ? error.message : String(error) })
      }
    }
  }
  const promise = runDownload(id, fanOut).finally(() => inflight.delete(id))
  inflight.set(id, { promise, listeners })
  return promise
}

/**
 * 下载到 dest（续传、自动重试几次）。成功返回 null，失败返回给人看的结果。
 * 连 GitHub 的网络常被中途重置（ECONNRESET）：每次接着已经下到的部分续传。
 */
async function fetchWithRetry(item: SoundFontCatalogItem, dest: string, expectedBytes: number, onProgress: ProgressFn): Promise<SoundFontDownloadResult | null> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await downloadToFile(item.urls, dest, item.label, 'soundfont', (patch) =>
        emit(onProgress, item.id, { phase: 'download', received: patch.received ?? 0, total: patch.total || expectedBytes, message: patch.message ?? '' })
      )
      return null
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error)
      // 416：续传的起点超出了文件（半截文件比服务器上的还长，或者其实已经下满）—— 扔掉半截文件从头来
      const rangeRejected = /HTTP 416/.test(detail)
      if (rangeRejected) removeQuietly(`${dest}.part`)
      if (attempt < DOWNLOAD_ATTEMPTS && (rangeRejected || !/HTTP 4\d\d|没有这个包/.test(detail))) {
        mainLog('soundfont', 'warn', '音色库下载中断，稍后接着下', { id: item.id, 第几次: attempt, detail })
        emit(onProgress, item.id, { phase: 'download', message: `网络断了，${attempt * 2} 秒后接着下（第 ${attempt + 1} 次）…` })
        await new Promise((resolve) => setTimeout(resolve, attempt * 2000))
        continue
      }
      mainCount('soundfont.downloadFailed')
      mainError('soundfont', '音色库下载失败', error, { id: item.id, 次数: attempt })
      emit(onProgress, item.id, { phase: 'error', message: detail })
      return {
        ok: false,
        message: `「${item.label}」下载失败：${detail}（已经自动重试 ${attempt} 次；可以换个网络再点一次，会接着下；或者用浏览器下载后点「导入音色库」）`
      }
    }
  }
}

const mismatch = (item: SoundFontCatalogItem, what: string): SoundFontDownloadResult => ({
  ok: false,
  message: `「${item.label}」下载到的${what}和清单对不上（大小或内容哈希不一致：可能是网络劫持、错误页，或者上游换了文件），已丢弃，请重试或换网络`
})

/** 校验通过的 sf2 放到正式位置 + 写许可说明。正式文件名被别的同名文件占着（用户自己导入过同名的另一个版本）就用带哈希的备用名，不覆盖 */
function install(item: SoundFontCatalogItem, source: string, licenseText: string): string {
  const [primary, alternate] = candidatesOf(item)
  const target = existsSync(primary) ? alternate : primary
  if (existsSync(target)) unlinkSync(target)
  renameSync(source, target)
  writeSidecar(item, target, licenseText)
  try {
    hashCache.set(target, { size: item.bytes, mtimeMs: statSync(target).mtimeMs, sha256: item.sha256 })
  } catch {
    // 下次清单时重新算
  }
  return target
}

async function runDownload(id: string, onProgress: ProgressFn): Promise<SoundFontDownloadResult> {
  const item = soundfontCatalogItem(id)
  if (!item) return { ok: false, message: `音色库清单里没有 ${id}` }
  const already = await installedAt(item)
  if (already) {
    // 文件在、但许可说明丢了（或是旧版本写的、没有哈希）：补一份
    if (readLicenseSidecar(already)?.sha256 !== item.sha256) writeSidecar(item, already, await fetchLicenseText(item))
    emit(onProgress, id, { phase: 'done', received: item.bytes, total: item.bytes, message: '已经下载过了' })
    return { ok: true, message: `「${item.label}」已经在资产目录「音色库」里了`, path: already }
  }
  const result = item.archive ? await runArchiveDownload(item, onProgress) : await runFileDownload(item, onProgress)
  if (result.ok) {
    mainCount('soundfont.downloaded')
    emit(onProgress, id, { phase: 'done', received: item.bytes, total: item.bytes, message: '已下载' })
  }
  return result
}

/** 单个 sf2 / sf3 文件 */
async function runFileDownload(item: SoundFontCatalogItem, onProgress: ProgressFn): Promise<SoundFontDownloadResult> {
  const [primary] = candidatesOf(item)
  // 以前的版本直接往正式文件名旁边写 .part：留下的半截文件清掉
  removeQuietly(`${primary}.part`)
  const tmp = tempOf(item)
  // 上次下完整了、但没来得及放到位（比如存的时候文件被占着）：不再下一遍
  if (!(await fileMatches(tmp, item.bytes, item.sha256))) {
    mainLog('soundfont', 'info', '开始下载音色库', { id: item.id, 文件: item.fileName, 声明字节: item.bytes })
    const failed = await fetchWithRetry(item, tmp, item.bytes, onProgress)
    if (failed) return failed
  }
  emit(onProgress, item.id, { phase: 'verify', received: item.bytes, total: item.bytes, message: '正在校验文件…' })
  if (!(await fileMatches(tmp, item.bytes, item.sha256)) || !(await looksLikeSoundFont(tmp))) {
    // 坏文件不留：留着的话下次还会被当成下载好的半截文件续传
    mainCount('soundfont.verifyFailed')
    mainLog('soundfont', 'warn', '下载到的文件和清单对不上，已删除', { id: item.id, 声明: item.bytes })
    removeQuietly(tmp)
    emit(onProgress, item.id, { phase: 'error', message: '下载到的文件校验不通过' })
    return mismatch(item, '文件')
  }
  try {
    const target = install(item, tmp, await fetchLicenseText(item))
    mainLog('soundfont', 'info', '音色库下载完成', { id: item.id, target, 字节: item.bytes })
    return { ok: true, message: `已下载「${item.label}」（${(item.bytes / 1048576).toFixed(1)} MB，${item.license.name}）到资产目录「音色库」`, path: target }
  } catch (error) {
    // 校验过的临时文件留着：再点一次下载直接拿它放到位，不用重下
    mainError('soundfont', '音色库保存失败', error, { id: item.id })
    emit(onProgress, item.id, { phase: 'error', message: '保存失败' })
    return { ok: false, message: `「${item.label}」下载好了但存不进资产目录：${error instanceof Error ? error.message : String(error)}（再点一次下载会直接重试保存）` }
  }
}

/** 压缩包：下载 + 校验压缩包 → 系统 tar 解到临时目录 → 按字节数 + 哈希找出 sf2 放到位 → 清掉临时目录和压缩包 */
async function runArchiveDownload(item: SoundFontCatalogItem, onProgress: ProgressFn): Promise<SoundFontDownloadResult> {
  const archive = item.archive!
  const dir = assetDir('soundfont')
  const kept = keptArchiveOf(item)!
  const tmp = tempOf(item)
  let archivePath: string
  if (await fileMatches(kept, archive.bytes, archive.sha256)) {
    // 上次下好了但没解开（放在「音色库」文件夹里）：不再下载，直接重试解压
    archivePath = kept
    mainLog('soundfont', 'info', '用上次下好的压缩包重试解压', { id: item.id, archive: archive.fileName })
  } else if (await fileMatches(tmp, archive.bytes, archive.sha256)) {
    archivePath = tmp
    mainLog('soundfont', 'info', '用上次下好的压缩包（临时文件）重试解压', { id: item.id, archive: archive.fileName })
  } else {
    mainLog('soundfont', 'info', '开始下载音色库（压缩包）', { id: item.id, 压缩包: archive.fileName, 声明字节: archive.bytes })
    const failed = await fetchWithRetry(item, tmp, archive.bytes, onProgress)
    if (failed) return failed
    emit(onProgress, item.id, { phase: 'verify', received: archive.bytes, total: archive.bytes, message: '正在校验压缩包…' })
    if (!(await fileMatches(tmp, archive.bytes, archive.sha256))) {
      mainCount('soundfont.verifyFailed')
      mainLog('soundfont', 'warn', '下载到的压缩包和清单对不上，已删除', { id: item.id, 声明: archive.bytes })
      removeQuietly(tmp)
      emit(onProgress, item.id, { phase: 'error', message: '下载到的压缩包校验不通过' })
      return mismatch(item, '压缩包')
    }
    archivePath = tmp
  }

  emit(onProgress, item.id, { phase: 'extract', received: 0, total: 0, message: '正在解压…' })
  const out = extractDirOf(item)
  removeDirQuietly(out)
  mkdirSync(out, { recursive: true })
  // 在「音色库」目录里跑、只传相对路径：tar 拿到的都是 ASCII 名字，不怕资产目录路径里的中文遇上别的系统代码页
  const run = await runLogged('soundfont:extract', tarCommand(), ['-xf', basename(archivePath), '-C', basename(out)], {
    spawn: { cwd: dir },
    timeoutMs: 15 * 60 * 1000,
    slowMs: 60_000,
    data: { id: item.id, 压缩包: archive.fileName, 格式: archive.format }
  })
  const files = run.ok ? walkFiles(out) : []
  let found: string | null = null
  for (const file of files) {
    if (!/\.sf[23]$/i.test(file)) continue
    if (await fileMatches(file, item.bytes, item.sha256)) {
      found = file
      break
    }
  }
  if (!run.ok || !found) {
    removeDirQuietly(out)
    if (!run.ok) {
      // 这台电脑的 tar 解不开：压缩包改成用户看得见的名字留在「音色库」文件夹里，下次点下载直接拿它重试。
      // 同名位置已经有别的文件（不是这个压缩包）就不动它，压缩包留在临时文件名上
      let leftAt = archivePath
      if (archivePath !== kept && !existsSync(kept)) {
        try {
          renameSync(archivePath, kept)
          leftAt = kept
        } catch (error) {
          mainError('soundfont', '压缩包挪不进音色库文件夹', error, { id: item.id })
        }
      }
      mainCount('soundfont.extractFailed')
      mainLog('soundfont', 'warn', '系统 tar 解不开音色库压缩包', { id: item.id, code: run.code, spawnError: run.spawnError, stderr: run.stderr.slice(-400) })
      emit(onProgress, item.id, { phase: 'error', message: '这台电脑解不开这个压缩包' })
      return {
        ok: false,
        message:
          `「${item.label}」的压缩包下载好了，但这台电脑自带的 tar 解不开 .${archive.format}（较老的 Windows 10 不支持）。` +
          `压缩包放在资产目录「音色库」里（${basename(leftAt)}）：用 7-Zip 等工具解压出里面的 .sf2，再点「导入音色库」；或者更新系统后再点一次「下载」重试解压。`
      }
    }
    // 解开了但没有清单里那个 sf2：包的内容和清单对不上（压缩包的哈希已经对过，基本不会发生）
    removeQuietly(archivePath)
    mainCount('soundfont.verifyFailed')
    mainLog('soundfont', 'warn', '压缩包里没找到清单里的 sf2', { id: item.id, 文件: files.map((f) => basename(f)) })
    emit(onProgress, item.id, { phase: 'error', message: '压缩包里没找到清单里的音色库文件' })
    return mismatch(item, '压缩包里的音色库文件')
  }
  try {
    const licenseText = readLicenseFiles(files, item.licenseFiles) || (await fetchLicenseText(item))
    const target = install(item, found, licenseText)
    removeDirQuietly(out)
    removeQuietly(archivePath)
    mainLog('soundfont', 'info', '音色库下载完成（已解压）', { id: item.id, target, 字节: item.bytes, 压缩包字节: archive.bytes })
    return {
      ok: true,
      message: `已下载「${item.label}」（下载 ${(archive.bytes / 1048576).toFixed(1)} MB，解开 ${(item.bytes / 1048576).toFixed(1)} MB，${item.license.name}）到资产目录「音色库」`,
      path: target
    }
  } catch (error) {
    removeDirQuietly(out)
    mainError('soundfont', '音色库保存失败', error, { id: item.id })
    emit(onProgress, item.id, { phase: 'error', message: '保存失败' })
    return { ok: false, message: `「${item.label}」解压好了但存不进资产目录：${error instanceof Error ? error.message : String(error)}` }
  }
}
