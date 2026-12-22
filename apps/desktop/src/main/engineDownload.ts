/**
 * 引擎下载：sherpa-onnx CPU 版、sd.cpp CUDA 12 版、CUDA 12 运行库（清单见 shared/enginePacks.ts）。
 *
 * 流程（和音色库下载 soundfontCatalog.ts 同一套做法）：
 * 1. 依赖先装（sd CUDA 版要 CUDA 运行库）—— 走同一个 inflight，两个地方同时点只下一份；
 * 2. 每个压缩包下到 {LIB}\.kb-engine-dl\（downloadToFile：多地址、.part 断点续传），断线自动重试几次；
 * 3. 字节数 + sha256 和清单对上才解（对不上就删，不留着给下次续传）；
 * 4. Windows 自带的 tar（bsdtar）先列目录、再只解要的那几个文件到临时目录 ——
 *    cuBLAS 的包 500 多 MB，里面要的只有两个 DLL；
 *    tar 打不开带中文的绝对路径：一律在下载目录里跑、只传相对路径（库目录多半有中文）；
 * 5. 平铺进暂存目录，全部到齐后一步改名成正式目录（引擎解析按「第一个匹配的目录」挑，半截目录会被误用）；
 * 6. 需要的话从随包引擎旁边补一份 VC++ 运行库，删掉压缩包和临时目录。
 *
 * 库根就是 resolveLibRoot()：开发版从工作区查找，安装版是 用户数据/lib。
 * 装好的东西不在安装包的引擎种子里，seedLib 不会碰，升级重装也不会丢。
 */
import { createHash } from 'node:crypto'
import { copyFileSync, createReadStream, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, statfsSync, unlinkSync } from 'node:fs'
import { basename, dirname, join, relative } from 'node:path'
import {
  ENGINE_PACKS,
  enginePack,
  enginePackBytes,
  type EngineArchive,
  type EngineCatalogStatus,
  type EngineDownloadProgress,
  type EngineDownloadResult,
  type EnginePack
} from '../shared/enginePacks'
import { mainCount, mainError, mainLog } from './fileLog'
import { downloadToFile } from './localModelDownload'
import { detectNvidia, resolveLibRoot } from './localRuntime'
import { runLogged } from './runLog'

type ProgressFn = (progress: EngineDownloadProgress) => void

/** 一次下载最多连着试几次（GitHub 在国内经常中途 ECONNRESET，每次接着已经下到的部分续传） */
const DOWNLOAD_ATTEMPTS = 5
/** 下载进度最快多久推一次（downloadToFile 每个数据块都回调，一秒上千次） */
const PROGRESS_EVERY_MS = 250
/** VC++ 运行库（app-local 那一份，和 packaging/stage-vcrt.mjs 收集的同一组） */
const VC_RUNTIME = ['msvcp140.dll', 'msvcp140_codecvt_ids.dll', 'vcruntime140.dll', 'vcruntime140_1.dll', 'vcomp140.dll']

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error))
const mb = (bytes: number): string => `${(bytes / 1048576).toFixed(bytes >= 100 * 1048576 ? 0 : 1)} MB`

function targetDir(lib: string, pack: EnginePack): string {
  return join(lib, ...pack.target.split('/'))
}

function workDir(lib: string): string {
  return join(lib, '.kb-engine-dl')
}

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

function missingMarkers(lib: string, pack: EnginePack): string[] {
  const dir = targetDir(lib, pack)
  return pack.marker.filter((name) => !isFile(join(dir, name)))
}

/** sd.cpp CUDA 版自己要的那三个运行库（cuFFT 是 audio.cpp 才要的） */
const SD_CUDA_DLLS = ['cudart64_12.dll', 'cublas64_12.dll', 'cublasLt64_12.dll']

/**
 * 库里已经有一份够 sd.cpp 用的 CUDA 12 运行库（名字像 cudart-*cu12*，三个 DLL 都在）。
 *
 * sd.cpp 发布页自带的 cudart-sd-bin-win-cu12-x64 就是这种：sd 用它完全够，只是缺 audio.cpp 要的 cuFFT，
 * 所以「CUDA 12 运行库」那个包的 marker 判它没装。只为装 sd 引擎就再下 750MB 的 NVIDIA 官方包没有必要 ——
 * 升级 sd 引擎（Qwen-Image 2.1 要新版）的时候尤其冤：模型目录所在的盘往往已经不宽裕了。
 */
function sdCudaRuntimeIn(lib: string): string | null {
  try {
    for (const name of readdirSync(lib)) {
      if (!/^cudart-.*cu12/i.test(name)) continue
      const dir = join(lib, name)
      if (SD_CUDA_DLLS.every((dll) => isFile(join(dir, dll)))) return dir
    }
  } catch {
    // 库目录读不了就当没有，照常装依赖
  }
  return null
}

function removeQuietly(path: string): void {
  try {
    rmSync(path, { recursive: true, force: true })
  } catch (error) {
    mainLog('engine', 'debug', '临时文件删不掉（下次再清）', { path, detail: message(error) })
  }
}

/** Windows 自带的 bsdtar（能解 zip / tar.bz2）。用绝对路径：PATH 里要是有 Git 带的 GNU tar，它会把「C:」当成远程主机名 */
function tarCommand(): string {
  if (process.platform === 'win32') {
    const sys = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')
    if (existsSync(sys)) return sys
  }
  return 'tar'
}

/** 文件内容的 sha256（流式读：几百 MB 也不占内存、不卡主进程） */
function sha256File(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256')
    const stream = createReadStream(path)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('error', reject)
    stream.on('end', () => resolve(hash.digest('hex')))
  })
}

async function fileMatches(path: string, bytes: number, sha256: string): Promise<boolean> {
  try {
    if (statSync(path).size !== bytes) return false
    return (await sha256File(path)) === sha256
  } catch {
    return false
  }
}

let nvidiaCache: Promise<{ ok: boolean; name: string }> | null = null
/** 有没有 N 卡（nvidia-smi 一次要几百毫秒，进程内只查一次） */
export function nvidiaOnce(): Promise<{ ok: boolean; name: string }> {
  nvidiaCache ??= detectNvidia().catch(() => ({ ok: false, name: '' }))
  return nvidiaCache
}

/** 这个包正在下载 / 安装（可能是别的窗口点的） */
export function engineDownloadRunning(id: string): boolean {
  return inflight.has(id)
}

/** 一个引擎包装好了没有（marker 文件齐不齐），装好了返回它的目录 */
export function installedPackDir(id: string): string | null {
  const pack = enginePack(id)
  if (!pack) return null
  const lib = resolveLibRoot()
  return missingMarkers(lib, pack).length ? null : targetDir(lib, pack)
}

/**
 * 能用的 CUDA 12 运行库目录（cudart / cuBLAS / cuBLASLt）：NVIDIA 官方那个包装好了用它，
 * 否则用 sd.cpp 发布页自带的那份（三个 DLL 也齐，只是没有 cuFFT —— ONNX Runtime 用不到 cuFFT）
 */
export function cudaRuntimeDir(): string | null {
  return installedPackDir('cuda12-runtime') ?? sdCudaRuntimeIn(resolveLibRoot())
}

/** 能补 VC++ 运行库的地方：安装包随引擎铺进库里的那几份（开发机上没有，系统里装着 VC++ 运行库，也用不着） */
function vcRuntimeSource(lib: string): string | null {
  const candidates = [
    join(lib, 'audio.cpp-dev', 'build', 'bin'),
    join(lib, 'sd-master-7f410a3-bin-win-vulkan-x64'),
    join(lib, 'whisper.cpp-master', 'build-cuda', 'bin')
  ]
  return candidates.find((dir) => VC_RUNTIME.every((name) => isFile(join(dir, name)))) ?? null
}

// ── 清单状态 ──────────────────────────────────────────────────────────

export async function listEngines(): Promise<EngineCatalogStatus> {
  const lib = resolveLibRoot()
  const nvidia = await nvidiaOnce()
  return {
    libRoot: lib,
    nvidia,
    packs: ENGINE_PACKS.map((pack) => {
      const missing = missingMarkers(lib, pack)
      return {
        id: pack.id,
        providers: pack.providers,
        name: pack.name,
        version: pack.version,
        note: pack.note,
        license: pack.license,
        needsNvidia: Boolean(pack.needsNvidia),
        requires: pack.requires ?? [],
        downloadBytes: enginePackBytes(pack),
        dir: targetDir(lib, pack),
        installed: missing.length === 0,
        missing,
        running: inflight.has(pack.id)
      }
    })
  }
}

// ── 下载入口 ──────────────────────────────────────────────────────────

/**
 * 正在装的（按包 id）。设置窗口关了再开、sd 页和 audio.cpp 页同时点 CUDA 运行库：都挂到同一份下载上，
 * 不会两份下载写同一个 .part。
 */
const inflight = new Map<string, { promise: Promise<EngineDownloadResult>; listeners: Set<ProgressFn> }>()

export function downloadEngine(id: string, onProgress?: ProgressFn): Promise<EngineDownloadResult> {
  const running = inflight.get(id)
  if (running) {
    if (onProgress) running.listeners.add(onProgress)
    return running.promise
  }
  const listeners = new Set<ProgressFn>(onProgress ? [onProgress] : [])
  const fanOut: ProgressFn = (progress) => {
    for (const fn of listeners) {
      try {
        fn(progress)
      } catch (error) {
        mainLog('engine', 'debug', '下载进度回调失败（窗口可能已关闭）', { detail: message(error) })
      }
    }
  }
  const promise = runInstall(id, throttled(fanOut))
    .catch((error: unknown): EngineDownloadResult => {
      mainError('engine', '引擎安装异常', error, { id })
      fanOut(progressOf(id, '', 'error', 0, 0, message(error)))
      return { ok: false, message: `安装出错：${message(error)}` }
    })
    .finally(() => inflight.delete(id))
  inflight.set(id, { promise, listeners })
  return promise
}

function progressOf(
  id: string,
  step: string,
  phase: EngineDownloadProgress['phase'],
  received: number,
  total: number,
  text: string
): EngineDownloadProgress {
  return {
    id,
    step,
    phase,
    received,
    total,
    percent: total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 0,
    message: text
  }
}

/** 下载阶段节流（阶段切换、完成、出错照常立即推） */
function throttled(emit: ProgressFn): ProgressFn {
  let last = 0
  let lastPhase = ''
  return (progress) => {
    const now = Date.now()
    if (progress.phase === 'download' && lastPhase === 'download' && now - last < PROGRESS_EVERY_MS) return
    last = now
    lastPhase = progress.phase
    emit(progress)
  }
}

/** 下一个压缩包到 dest（续传、断线自动重试）。成功返回 null，失败返回原因 */
async function fetchWithRetry(
  pack: EnginePack,
  archive: EngineArchive,
  dest: string,
  step: string,
  emit: ProgressFn
): Promise<string | null> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await downloadToFile(archive.urls, dest, archive.label, 'engine', (patch) =>
        emit(
          progressOf(
            pack.id,
            step,
            'download',
            patch.received ?? 0,
            patch.total || archive.bytes,
            patch.total
              ? `正在下载 ${archive.label} · ${mb(patch.received ?? 0)} / ${mb(patch.total)}`
              : patch.message ?? `正在下载 ${archive.label}…`
          )
        )
      )
      return null
    } catch (error) {
      const detail = message(error)
      // 416：续传起点超出了文件（半截文件比服务器上的还长，或者其实已经下满）—— 扔掉半截文件从头来
      const rangeRejected = /HTTP 416/.test(detail)
      if (rangeRejected) removeQuietly(`${dest}.part`)
      if (attempt < DOWNLOAD_ATTEMPTS && (rangeRejected || !/HTTP 4\d\d|没有这个包/.test(detail))) {
        mainLog('engine', 'warn', '引擎下载中断，稍后接着下', { id: pack.id, 文件: archive.fileName, 第几次: attempt, detail })
        emit(progressOf(pack.id, step, 'download', 0, 0, `网络断了，${attempt * 2} 秒后接着下（第 ${attempt + 1} 次）…`))
        await new Promise((resolve) => setTimeout(resolve, attempt * 2000))
        continue
      }
      mainCount('engine.downloadFailed')
      mainError('engine', '引擎下载失败', error, { id: pack.id, 文件: archive.fileName, 次数: attempt })
      return `${archive.label} 下载失败：${detail}（已自动重试 ${attempt} 次；换个网络再点一次会接着下）`
    }
  }
}

/** 拿到一个校验过的压缩包：上次下好的直接用，否则下载 + 校验 */
async function ensureArchive(
  pack: EnginePack,
  archive: EngineArchive,
  dir: string,
  step: string,
  emit: ProgressFn
): Promise<{ path: string } | { error: string }> {
  const path = join(dir, archive.fileName)
  if (existsSync(path)) {
    emit(progressOf(pack.id, step, 'verify', archive.bytes, archive.bytes, `正在校验上次下好的 ${archive.label}…`))
    if (await fileMatches(path, archive.bytes, archive.sha256)) return { path }
    // 大小或内容不对的旧文件：删掉重下（不能拿它当半截文件续传）
    removeQuietly(path)
  }
  mainLog('engine', 'info', '开始下载引擎压缩包', { id: pack.id, 文件: archive.fileName, 字节: archive.bytes })
  const failed = await fetchWithRetry(pack, archive, path, step, emit)
  if (failed) return { error: failed }
  emit(progressOf(pack.id, step, 'verify', archive.bytes, archive.bytes, `正在校验 ${archive.label}…`))
  if (!(await fileMatches(path, archive.bytes, archive.sha256))) {
    mainCount('engine.verifyFailed')
    mainLog('engine', 'warn', '下载到的压缩包和清单对不上，已删除', { id: pack.id, 文件: archive.fileName, 声明字节: archive.bytes })
    removeQuietly(path)
    return {
      error: `${archive.label} 下载到的文件和清单对不上（大小或 sha256 不一致：可能是网络劫持、错误页，或者上游换了文件），已丢弃，请重试或换个网络`
    }
  }
  return { path }
}

// ── 解压 ──────────────────────────────────────────────────────────────

/** 压缩包里要哪些条目（按清单的 files / dir 规则），以及它们平铺后的文件名 */
function pickMembers(entries: string[], archive: EngineArchive): { members: string[]; all: boolean } | { error: string } {
  const files = entries.filter((entry) => !entry.endsWith('/'))
  const tops = new Set(entries.map((entry) => entry.split('/')[0]))
  // 压缩包只有一个顶层目录（xxx-archive/…）时，dir 相对它算
  const top = tops.size === 1 && entries.some((entry) => entry.includes('/')) ? `${[...tops][0]}/` : ''
  const inner = (entry: string): string => (top && entry.startsWith(top) ? entry.slice(top.length) : entry)
  let members: string[]
  if (archive.files?.length) {
    const wanted = new Set(archive.files.map((name) => name.toLowerCase()))
    members = files.filter((entry) => wanted.has(basename(entry).toLowerCase()))
    const got = new Set(members.map((entry) => basename(entry).toLowerCase()))
    const lack = archive.files.filter((name) => !got.has(name.toLowerCase()))
    if (lack.length) return { error: `${archive.label} 的压缩包里没有 ${lack.join('、')}` }
  } else if (archive.dir) {
    const prefix = `${archive.dir.replace(/\/+$/, '')}/`.toLowerCase()
    members = files.filter((entry) => {
      const rel = inner(entry).toLowerCase()
      return rel.startsWith(prefix) && !rel.slice(prefix.length).includes('/')
    })
  } else {
    members = files
  }
  if (archive.skipSuffix?.length) {
    const skip = archive.skipSuffix.map((suffix) => suffix.toLowerCase())
    members = members.filter((entry) => !skip.some((suffix) => entry.toLowerCase().endsWith(suffix)))
  }
  if (!members.length) return { error: `${archive.label} 的压缩包里没有可用的文件` }
  // 平铺：同名文件出现两次就分不清该用哪个
  const names = new Map<string, string>()
  for (const entry of members) {
    const key = basename(entry).toLowerCase()
    const seen = names.get(key)
    if (seen) return { error: `${archive.label} 的压缩包里有两个 ${basename(entry)}（${seen} / ${entry}），没法平铺` }
    names.set(key, entry)
  }
  return { members, all: members.length === files.length }
}

/**
 * 把压缩包里要的文件解到 outDir，返回 文件名 → 解出来的位置。
 * cwd 设成压缩包所在目录、参数只用相对路径：tar 拿到的都是 ASCII，不怕库目录路径里的中文遇上系统代码页。
 */
async function extractArchive(
  pack: EnginePack,
  archive: EngineArchive,
  archivePath: string,
  outDir: string
): Promise<{ files: Map<string, string> } | { error: string }> {
  const cwd = dirname(archivePath)
  const name = basename(archivePath)
  const listed = await runLogged('engine:list', tarCommand(), ['-tf', name], {
    spawn: { cwd },
    timeoutMs: 10 * 60 * 1000,
    slowMs: 30_000,
    data: { id: pack.id, 压缩包: name }
  })
  if (!listed.ok) {
    mainCount('engine.extractFailed')
    return { error: `这台电脑自带的 tar 读不了 ${archive.label} 的压缩包（${listed.stderr.trim().split(/\r?\n/).pop() || `退出码 ${listed.code}`}）` }
  }
  const entries = listed.stdout
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/\\/g, '/'))
    .filter(Boolean)
  const picked = pickMembers(entries, archive)
  if ('error' in picked) return picked
  removeQuietly(outDir)
  mkdirSync(outDir, { recursive: true })
  const outRel = relative(cwd, outDir)
  const args = ['-xf', name, '-C', outRel, ...(picked.all ? [] : picked.members)]
  const run = await runLogged('engine:extract', tarCommand(), args, {
    spawn: { cwd },
    timeoutMs: 20 * 60 * 1000,
    slowMs: 60_000,
    data: { id: pack.id, 压缩包: name, 条目数: picked.members.length }
  })
  if (!run.ok) {
    mainCount('engine.extractFailed')
    return { error: `${archive.label} 解压失败（${run.stderr.trim().split(/\r?\n/).pop() || `退出码 ${run.code}`}）` }
  }
  const files = new Map<string, string>()
  for (const entry of picked.members) {
    const path = join(outDir, ...entry.split('/'))
    if (!isFile(path)) return { error: `${archive.label} 解压后少了 ${entry}` }
    files.set(basename(entry), path)
  }
  return { files }
}

// ── 安装 ──────────────────────────────────────────────────────────────

/**
 * 改名；被占用就等一下再试。
 *
 * 刚解出来的 exe / dll 会被杀毒软件（Windows Defender 实时保护）打开扫描，扫完之前整个目录改名会报
 * EPERM —— 实测 sd.cpp 的 CUDA 版（300 多 MB DLL）几乎每次都撞上。
 */
async function renameWithRetry(from: string, to: string, attempts: number): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      renameSync(from, to)
      return
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (attempt >= attempts || (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES')) throw error
      await new Promise((resolve) => setTimeout(resolve, Math.min(1500, 150 * attempt)))
    }
  }
}

/**
 * 暂存目录 → 正式目录。
 *
 * 正式目录不在：先试整个目录一步改名（最干净）；改不动（杀毒软件还在扫）就逐个文件搬。
 * 逐个搬时 marker 文件（sd-cli.exe、cudart64_12.dll…）最后搬：引擎解析只认 marker 齐了的目录，
 * 搬到一半时不会被当成装好了。正式目录已经在（上次装了一半、或者手动放过一部分）就逐个替换。
 */
async function promote(stage: string, target: string, markers: string[]): Promise<string | null> {
  if (!existsSync(target)) {
    mkdirSync(dirname(target), { recursive: true })
    try {
      await renameWithRetry(stage, target, 6)
      return null
    } catch (error) {
      mainLog('engine', 'info', '整个目录改名没成（多半是杀毒软件在扫新解出来的文件），改成逐个文件搬', {
        target,
        detail: message(error)
      })
    }
  }
  mkdirSync(target, { recursive: true })
  const isMarker = new Set(markers.map((name) => name.toLowerCase()))
  const names = readdirSync(stage).sort(
    (a, b) => Number(isMarker.has(a.toLowerCase())) - Number(isMarker.has(b.toLowerCase()))
  )
  for (const name of names) {
    const to = join(target, name)
    try {
      if (existsSync(to)) unlinkSync(to)
      await renameWithRetry(join(stage, name), to, 25)
    } catch (error) {
      return `${to} 换不掉（${message(error)}）：可能引擎正在运行，等出图 / 配音 / 识别任务结束后再试`
    }
  }
  removeQuietly(stage)
  return null
}

async function runInstall(id: string, emit: ProgressFn): Promise<EngineDownloadResult> {
  const pack = enginePack(id)
  if (!pack) return { ok: false, message: `引擎清单里没有 ${id}` }
  const lib = resolveLibRoot()
  const target = targetDir(lib, pack)
  if (!missingMarkers(lib, pack).length) {
    emit(progressOf(id, '', 'done', 1, 1, '已经装好了'))
    return { ok: true, message: `「${pack.name}」已经装好了（${target}）`, dir: target }
  }

  // 依赖先装：走 downloadEngine，和别处同时点的同一个依赖共用一份下载；依赖自己的进度原样转给这边的监听者
  for (const depId of pack.requires ?? []) {
    const dep = enginePack(depId)
    if (!dep || !missingMarkers(lib, dep).length) continue
    // 只要 cudart / cuBLAS / cuBLASLt 的包：只给 sd 用的，和不挂在设置页下的（providers 为空：COLMAP N 卡加速版，
    // ONNX Runtime 的 CUDA 后端也只要这三个，见 cudaRuntimeDir）。库里已有 sd.cpp 自带的那份就不再下 NVIDIA 官方那 750MB
    const sdRuntime = depId === 'cuda12-runtime' && pack.providers.every((p) => p === 'sd') ? sdCudaRuntimeIn(lib) : null
    if (sdRuntime) {
      mainLog('engine', 'info', '库里已有 sd.cpp 自带的 CUDA 运行库（cudart / cuBLAS / cuBLASLt），跳过依赖', { id, 依赖: depId, 现有: sdRuntime })
      continue
    }
    emit(progressOf(id, dep.name, 'download', 0, 0, `先装依赖：${dep.name}…`))
    const result = await downloadEngine(depId, emit)
    if (!result.ok) {
      emit(progressOf(id, dep.name, 'error', 0, 0, `${dep.name} 没装好`))
      return { ok: false, message: `「${pack.name}」要先装「${dep.name}」，它没装好：${result.message}` }
    }
  }

  const work = workDir(lib)
  mkdirSync(work, { recursive: true })
  // 磁盘：压缩包 + 解出来的文件，按压缩包大小的 2.5 倍留余量
  const need = enginePackBytes(pack) * 2.5
  try {
    const disk = statfsSync(work)
    const free = Number(disk.bavail) * Number(disk.bsize)
    if (free < need) {
      return { ok: false, message: `「${pack.name}」装不下：库目录所在的盘只剩 ${mb(free)}，大约要 ${mb(need)}（${lib}）` }
    }
  } catch (error) {
    mainLog('engine', 'debug', '查不了剩余空间，照常下载', { detail: message(error) })
  }

  mainLog('engine', 'info', '开始安装引擎', { id, 目标: target, 压缩包: pack.archives.map((a) => a.fileName), 下载字节: enginePackBytes(pack) })
  const stage = join(work, `stage-${pack.id}`)
  removeQuietly(stage)
  mkdirSync(stage, { recursive: true })
  const downloaded: string[] = []
  const total = pack.archives.length
  for (const [index, archive] of pack.archives.entries()) {
    const step = total > 1 ? `${archive.label}（${index + 1}/${total}）` : archive.label
    const got = await ensureArchive(pack, archive, work, step, emit)
    if ('error' in got) {
      emit(progressOf(id, step, 'error', 0, 0, got.error))
      return { ok: false, message: `「${pack.name}」${got.error}` }
    }
    downloaded.push(got.path)
    if (archive.raw) {
      // 单个文件（ONNX 模型）：不解压，原样挪进暂存目录
      try {
        await renameWithRetry(got.path, join(stage, archive.fileName), 25)
      } catch (error) {
        emit(progressOf(id, step, 'error', 0, 0, message(error)))
        return { ok: false, message: `「${pack.name}」${archive.label} 挪不动（${message(error)}），再点一次试试` }
      }
      continue
    }
    emit(progressOf(id, step, 'extract', 0, 0, `正在解压 ${archive.label}…`))
    const out = join(work, `x-${pack.id}-${index}`)
    const extracted = await extractArchive(pack, archive, got.path, out)
    if ('error' in extracted) {
      removeQuietly(out)
      emit(progressOf(id, step, 'error', 0, 0, extracted.error))
      return { ok: false, message: `「${pack.name}」${extracted.error}（压缩包留着，再点一次会直接重试解压）` }
    }
    try {
      for (const [name, path] of extracted.files) await renameWithRetry(path, join(stage, name), 25)
    } catch (error) {
      removeQuietly(out)
      emit(progressOf(id, step, 'error', 0, 0, message(error)))
      return { ok: false, message: `「${pack.name}」解出来的文件挪不动（${message(error)}），再点一次试试` }
    }
    removeQuietly(out)
  }

  emit(progressOf(id, '', 'install', 0, 0, '正在放到库目录…'))
  const blocked = await promote(stage, target, pack.marker)
  if (blocked) {
    emit(progressOf(id, '', 'error', 0, 0, blocked))
    return { ok: false, message: `「${pack.name}」${blocked}` }
  }
  if (pack.vcRuntime) {
    // MSVC 编的引擎要 VC++ 运行库：系统里没装的话，从安装包随引擎铺进来的那份补到旁边（DLL 先找 exe 所在目录）
    const source = vcRuntimeSource(lib)
    for (const name of source ? VC_RUNTIME : []) {
      const to = join(target, name)
      if (!isFile(to)) copyFileSync(join(source!, name), to)
    }
  }
  const missing = missingMarkers(lib, pack)
  if (missing.length) {
    emit(progressOf(id, '', 'error', 0, 0, `装完还缺 ${missing.join('、')}`))
    return { ok: false, message: `「${pack.name}」装完还缺 ${missing.join('、')}（${target}）` }
  }
  for (const path of downloaded) removeQuietly(path)
  try {
    // 下载目录空了就删掉（别的包还在下的话里面有东西，留着）
    if (!readdirSync(work).length) rmSync(work, { recursive: true, force: true })
  } catch {
    // 删不掉无所谓
  }
  mainCount('engine.installed')
  mainLog('engine', 'info', '引擎安装完成', { id, 目标: target, 文件数: readdirSync(target).length })
  emit(progressOf(id, '', 'done', 1, 1, '已装好'))
  return { ok: true, message: `已装好「${pack.name}」（${target}）`, dir: target }
}
