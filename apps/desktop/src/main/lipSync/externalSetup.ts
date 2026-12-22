/**
 * AI 对口型 ·「一键配置外部备用」（API 配置 → AI 对口型）。两个外部备用，用户自己点、确认许可后才装：
 *
 * - LatentSync 1.6（默认）：CUDA 12 运行库（引擎包 cuda12-runtime，库里已有能用的就跳过）
 *   → audio.cpp v0.9.6 CUDA 12.4 官方发布包（解到 {LIB}\lipsync-engines\，保留 model_specs 子目录）
 *   → LatentSync 1.6 GGUF（放到「模型文件」字段的默认位置）。
 * - TBDub 学生版：在一个纯英文目录里（见 lipSyncPrep.tbdubDefaultRoot）用 uv 装 Python 3.10 + venv
 *   → 下钉死提交的 TBDub 代码和 ComfyUI-TBDub 补丁 → PyTorch 2.9.0 cu128 → 照补丁仓库的锁定清单装其余依赖
 *   → 8 个权重文件（约 15 GB）→ 把 venv 里 imageio-ffmpeg 自带的 ffmpeg 放进 tools\ → 跑一遍 import 检查 → 写 ready.json。
 *
 * 下载：大文件走 lipSyncDownload 的分块并行续传（hf-mirror / GitHub 加速站 / 官方地址轮流），小文件整个取；
 * 每个文件都按清单核对字节数和 sha256，对不上就丢。已经核对过的文件记在 <目录>\.kb-verified.json（大小 + 修改时间），
 * 再点一次不重算 15 GB 的 sha256。中途停了 / 断网了，再点一次接着装。
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, statfsSync, writeFileSync } from 'node:fs'
import { request } from 'node:https'
import { totalmem } from 'node:os'
import { basename, dirname, join, relative } from 'node:path'
import { cudaRuntimeDir, downloadEngine, nvidiaOnce } from '../engineDownload'
import { mainCount, mainError, mainLog } from '../fileLog'
import { buildYueEnv, resolveLibRoot, resolveYueEngine } from '../localRuntime'
import { downloadPackFile, sha256File } from './lipSyncDownload'
import { latentSyncSetupEngineDir, latentSyncSetupModelPath, lipSyncSettings, resolveTbdub, tbdubDefaultRoot, tbdubLayout } from './lipSyncPrep'
import { LATENTSYNC_SETUP, TBDUB_SETUP, type LipSyncSetupFile, type LipSyncSetupProgress, type LipSyncSetupTarget } from '../../shared/lipSync'

const CAT = 'lipsync:setup'
const SMALL = 32 * 1024 * 1024

export type SetupSignal = { cancelled: boolean; child: ChildProcess | null }
type Emit = (p: Omit<LipSyncSetupProgress, 'percent'>) => void

class Cancelled extends Error {
  constructor() {
    super('已取消')
  }
}

const gib = (b: number): string => `${(b / 1073741824).toFixed(1)} GB`
const mb = (b: number): string => `${(b / 1048576).toFixed(0)} MB`
const errText = (e: unknown): string => (e instanceof Error ? e.message : String(e))

function check(signal: SetupSignal): void {
  if (signal.cancelled) throw new Cancelled()
}

function removeQuietly(path: string): void {
  try {
    rmSync(path, { recursive: true, force: true })
  } catch (error) {
    mainLog(CAT, 'debug', '临时文件删不掉（下次再清）', { path, detail: errText(error) })
  }
}

/** 进程树一起结束（TBDub 的 python 会再起一个 MediaPipe 子进程，只杀父进程的话子进程会留着） */
export function killTree(child: ChildProcess | null): void {
  if (!child?.pid) return
  try {
    spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' })
  } catch {
    child.kill()
  }
}

// ── 核对过的文件（大小 + 修改时间没变就不重算 sha256） ─────────────────

type Verified = Record<string, { bytes: number; mtimeMs: number; sha256: string }>

function verifiedPath(root: string): string {
  return join(root, '.kb-verified.json')
}

function loadVerified(root: string): Verified {
  try {
    return JSON.parse(readFileSync(verifiedPath(root), 'utf8')) as Verified
  } catch {
    return {}
  }
}

async function alreadyGood(root: string, dest: string, f: LipSyncSetupFile): Promise<boolean> {
  let st
  try {
    st = statSync(dest)
  } catch {
    return false
  }
  if (st.size !== f.bytes) return false
  const v = loadVerified(root)[relative(root, dest)]
  if (v && v.bytes === f.bytes && v.mtimeMs === st.mtimeMs && v.sha256 === f.sha256) return true
  if ((await sha256File(dest)) !== f.sha256) return false
  markVerified(root, dest, f)
  return true
}

function markVerified(root: string, dest: string, f: LipSyncSetupFile): void {
  try {
    const v = loadVerified(root)
    v[relative(root, dest)] = { bytes: f.bytes, mtimeMs: statSync(dest).mtimeMs, sha256: f.sha256 }
    mkdirSync(root, { recursive: true })
    writeFileSync(verifiedPath(root), JSON.stringify(v, null, 1))
  } catch (error) {
    mainLog(CAT, 'debug', '核对记录写不了（下次会重算 sha256）', { detail: errText(error) })
  }
}

// ── 下载 ─────────────────────────────────────────────────────────────

/** 整个取一个小文件（codeload 的源码包不支持按字节取；配置文件几 KB） */
function getWhole(url: string, signal: SetupSignal, hops = 0): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const target = new URL(url)
    const req = request(
      { hostname: target.hostname, port: target.port || 443, path: `${target.pathname}${target.search}`, method: 'GET', headers: { 'User-Agent': 'kb-editor/lipsync-setup', Accept: '*/*' } },
      (res) => {
        const code = res.statusCode ?? 0
        if (code >= 300 && code < 400 && res.headers.location && hops < 6) {
          res.resume()
          resolve(getWhole(new URL(res.headers.location, target).toString(), signal, hops + 1))
          return
        }
        if (code !== 200) {
          res.resume()
          reject(new Error(`HTTP ${code}`))
          return
        }
        const parts: Buffer[] = []
        let got = 0
        res.on('data', (d: Buffer) => {
          if (signal.cancelled) res.destroy(new Cancelled())
          parts.push(d)
          got += d.length
          if (got > SMALL * 2) res.destroy(new Error('文件比清单大得多'))
        })
        res.on('error', reject)
        res.on('end', () => resolve(Buffer.concat(parts)))
      }
    )
    req.setTimeout(60_000, () => req.destroy(new Error('连接超时')))
    req.on('error', reject)
    req.end()
  })
}

/** 拿到一个核对过的文件：已经有就跳过，否则下载（大文件分块并行续传） */
async function ensureFile(root: string, dest: string, f: LipSyncSetupFile, signal: SetupSignal, onBytes: (have: number) => void, parallel = 8): Promise<void> {
  if (await alreadyGood(root, dest, f)) {
    onBytes(f.bytes)
    return
  }
  check(signal)
  mkdirSync(dirname(dest), { recursive: true })
  if (f.bytes <= SMALL) {
    let last = ''
    for (let round = 0; round < 3; round += 1) {
      for (const url of f.urls) {
        check(signal)
        try {
          const buf = await getWhole(url, signal)
          const { createHash } = await import('node:crypto')
          if (buf.length !== f.bytes || createHash('sha256').update(buf).digest('hex') !== f.sha256) {
            last = `${f.label} 内容和清单对不上（${url}）`
            continue
          }
          writeFileSync(`${dest}.part`, buf)
          renameSync(`${dest}.part`, dest)
          markVerified(root, dest, f)
          onBytes(f.bytes)
          return
        } catch (error) {
          if (error instanceof Cancelled || signal.cancelled) throw new Cancelled()
          last = `${f.label}：${errText(error)}`
          mainLog(CAT, 'warn', '小文件下载失败，换地址', { url, detail: errText(error) })
        }
      }
      await new Promise((r) => setTimeout(r, 2000 * (round + 1)))
    }
    throw new Error(`${last || `${f.label} 下载失败`}（换个网络再点一次）`)
  }
  await downloadPackFile(
    f.urls,
    dirname(dest),
    { name: basename(dest), offset: 0, bytes: f.bytes, sha256: f.sha256 },
    onBytes,
    signal,
    (message, data) => mainLog(CAT, 'warn', message, data),
    parallel
  )
  check(signal)
  markVerified(root, dest, f)
}

// ── 子进程 / 解压 ─────────────────────────────────────────────────────

type RunResult = { code: number | null; tail: string[] }

/** 跑一个命令，逐行回调；取消时整棵进程树一起结束 */
function runCmd(signal: SetupSignal, cmd: string, args: string[], opts: { cwd?: string; env?: NodeJS.ProcessEnv }, onLine?: (line: string) => void): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    if (signal.cancelled) {
      reject(new Cancelled())
      return
    }
    const p = spawn(cmd, args, { cwd: opts.cwd, env: opts.env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    signal.child = p
    const tail: string[] = []
    let rest = ''
    const eat = (d: Buffer): void => {
      const text = rest + d.toString()
      const lines = text.split(/\r?\n|\r/)
      rest = lines.pop() ?? ''
      for (const line of lines) {
        if (!line.trim()) continue
        onLine?.(line)
        tail.push(line)
        if (tail.length > 40) tail.shift()
      }
    }
    p.stdout?.on('data', eat)
    p.stderr?.on('data', eat)
    p.on('error', (error) => {
      signal.child = null
      reject(error)
    })
    p.on('close', (code) => {
      signal.child = null
      if (signal.cancelled) reject(new Cancelled())
      else resolve({ code, tail })
    })
  })
}

function tarCommand(): string {
  const sys = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')
  return existsSync(sys) ? sys : 'tar'
}

/** 系统自带的 bsdtar 解 zip：在压缩包所在目录跑、只传相对路径（tar 打不开带中文的绝对路径） */
async function unzipTo(signal: SetupSignal, zip: string, outDir: string): Promise<void> {
  removeQuietly(outDir)
  mkdirSync(outDir, { recursive: true })
  const cwd = dirname(zip)
  const r = await runCmd(signal, tarCommand(), ['-xf', basename(zip), '-C', relative(cwd, outDir)], { cwd })
  if (r.code !== 0) throw new Error(`解压 ${basename(zip)} 失败：${r.tail.slice(-2).join(' ') || `退出码 ${r.code}`}`)
}

/** 暂存目录 → 正式目录（杀毒软件在扫新解出来的 exe 时改名会 EPERM，等一下再试） */
async function promoteDir(stage: string, target: string): Promise<void> {
  removeQuietly(target)
  mkdirSync(dirname(target), { recursive: true })
  for (let attempt = 1; ; attempt += 1) {
    try {
      renameSync(stage, target)
      return
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (attempt >= 25 || (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES')) throw error
      await new Promise((r) => setTimeout(r, Math.min(1500, 150 * attempt)))
    }
  }
}

function freeBytes(path: string): number | null {
  let p = path
  while (p && !existsSync(p)) {
    const up = dirname(p)
    if (up === p) break
    p = up
  }
  try {
    const s = statfsSync(p)
    return Number(s.bavail) * Number(s.bsize)
  } catch {
    return null
  }
}

function needDisk(path: string, bytes: number, what: string): void {
  const free = freeBytes(path)
  if (free !== null && free < bytes) throw new Error(`${what}装不下：${path} 所在的盘只剩 ${gib(free)}，大约要 ${gib(bytes)}`)
}

// ── LatentSync（外部备用 · 默认） ──────────────────────────────────────

async function setupLatentSync(signal: SetupSignal, emit: Emit): Promise<string> {
  const steps = 4
  const say = (step: number, phase: LipSyncSetupProgress['phase'], received: number, total: number, message: string): void =>
    emit({ target: 'latentsync', step, steps, phase, received, total, message })

  // 1. N 卡 + CUDA 12 运行库
  say(1, 'verify', 0, 0, '检查显卡和 CUDA 运行库…')
  const nv = await nvidiaOnce()
  if (!nv.ok) throw new Error('LatentSync 要 NVIDIA 显卡（audio.cpp 是 CUDA 版），这台电脑没检测到 N 卡')
  const lib = resolveLibRoot()
  const engineDir = latentSyncSetupEngineDir()
  const modelPath = latentSyncSetupModelPath()
  needDisk(lib, LATENTSYNC_SETUP.engine.bytes * 2.5 + LATENTSYNC_SETUP.model.bytes + 0.8e9, 'LatentSync ')
  if (!cudaRuntimeDir()) {
    const r = await downloadEngine('cuda12-runtime', (p) => say(1, 'download', p.received, p.total, `CUDA 12 运行库：${p.message}`))
    check(signal)
    if (!r.ok) throw new Error(`CUDA 12 运行库没装好：${r.message}`)
  }
  check(signal)

  // 2. audio.cpp 引擎
  const cli = join(engineDir, 'audiocpp_cli.exe')
  const spec = join(engineDir, 'model_specs', 'latentsync.json')
  if (!existsSync(cli) || !existsSync(spec)) {
    const work = join(lib, '.kb-engine-dl', 'lipsync')
    const zip = join(work, LATENTSYNC_SETUP.engine.path)
    const f = LATENTSYNC_SETUP.engine
    await ensureFile(work, zip, f, signal, (have) => say(2, 'download', have, f.bytes, `正在下载 ${f.label} · ${mb(have)} / ${mb(f.bytes)}`))
    say(2, 'install', 0, 0, `正在解压 ${f.label}…`)
    const stage = `${engineDir}.stage`
    await unzipTo(signal, zip, stage)
    if (!existsSync(join(stage, 'audiocpp_cli.exe')) || !existsSync(join(stage, 'model_specs', 'latentsync.json'))) {
      removeQuietly(stage)
      throw new Error(`${f.label} 的压缩包里没有 audiocpp_cli.exe / model_specs\\latentsync.json`)
    }
    await promoteDir(stage, engineDir)
    removeQuietly(zip)
    try {
      if (!readdirSync(work).length) removeQuietly(work)
    } catch {
      // 不要紧
    }
  }
  say(2, 'done', 1, 1, 'audio.cpp 已就绪')
  check(signal)

  // 3. 模型
  const m = LATENTSYNC_SETUP.model
  await ensureFile(dirname(modelPath), modelPath, m, signal, (have) => say(3, 'download', have, m.bytes, `正在下载 ${m.label} · ${mb(have)} / ${mb(m.bytes)}`))
  check(signal)

  // 4. 起得来：缺 DLL 的话一启动就 0xC0000135
  say(4, 'verify', 0, 0, '检查 audio.cpp 能不能启动…')
  const engine = await resolveYueEngine({ engineDir, binaryPath: cli })
  const r = await runCmd(signal, cli, ['--help'], { env: buildYueEnv(engine), cwd: engineDir })
  if (r.code === 3221225781 || r.code === 3221225785 || r.code === -1073741515) {
    throw new Error('audio.cpp 起不来：缺 CUDA / VC++ 运行库（在「API 配置 → audio.cpp → 引擎配置」里装「CUDA 12 运行库」后再试）')
  }
  mainCount('lipsync.setup.latentsync')
  mainLog(CAT, 'info', 'LatentSync 一键配置完成', { engineDir, modelPath })
  return `LatentSync 已配置好（引擎 ${engineDir}，模型 ${modelPath}）`
}

// ── TBDub（外部备用） ─────────────────────────────────────────────────

/** 给 uv / venv 里的 python 用的环境：不让用户自己的 Python / conda / uv 配置混进来 */
function cleanEnv(extra: Record<string, string>): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, ...extra }
  for (const k of ['PYTHONHOME', 'PYTHONPATH', 'VIRTUAL_ENV', 'CONDA_PREFIX', 'PIP_INDEX_URL', 'PIP_EXTRA_INDEX_URL', 'UV_INDEX_URL', 'UV_EXTRA_INDEX_URL', 'UV_DEFAULT_INDEX', 'UV_INDEX']) delete env[k]
  env.PYTHONIOENCODING = 'utf-8'
  env.PYTHONUTF8 = '1'
  return env
}

/** 几个 PyPI 源同时试一下（取 pip 的索引页，10 秒为限），连得上的按快慢排；都连不上就原样返回、让 uv 自己去试 */
async function rankIndexes(signal: SetupSignal, indexes: string[]): Promise<string[]> {
  const timed = await Promise.all(
    indexes.map(async (index) => {
      const t0 = Date.now()
      try {
        await Promise.race([getWhole(`${index.replace(/\/+$/, '')}/pip/`, signal), new Promise((_, reject) => setTimeout(() => reject(new Error('超时')), 10_000))])
        return { index, ms: Date.now() - t0 }
      } catch (error) {
        mainLog(CAT, 'info', 'PyPI 源连不上，排到最后', { index, detail: errText(error) })
        return { index, ms: Infinity }
      }
    })
  )
  check(signal)
  const ok = timed.filter((t) => Number.isFinite(t.ms)).sort((a, b) => a.ms - b.ms)
  return ok.length ? ok.map((t) => t.index) : indexes
}

async function pyOut(signal: SetupSignal, py: string, code: string, cwd?: string): Promise<string> {
  if (!existsSync(py)) return ''
  const r = await runCmd(signal, py, ['-c', code], { cwd, env: cleanEnv({}) })
  return r.code === 0 ? r.tail.join('\n') : ''
}

async function setupTbdub(signal: SetupSignal, emit: Emit): Promise<string> {
  const steps = 8
  const say = (step: number, phase: LipSyncSetupProgress['phase'], received: number, total: number, message: string): void =>
    emit({ target: 'tbdub', step, steps, phase, received, total, message })
  const s = await lipSyncSettings()
  const root = s.tbdubDir || tbdubDefaultRoot()
  const L = tbdubLayout(root)

  // 1. 检查
  say(1, 'verify', 0, 0, '检查显卡、内存和磁盘…')
  if (/[^\x00-\x7f]/.test(root)) throw new Error(`TBDub 要装在纯英文路径下（MediaPipe 打不开中文路径），现在是：${root}。在下面「TBDub · 运行环境目录」里换一个`)
  const nv = await nvidiaOnce()
  if (!nv.ok) throw new Error('TBDub 要 NVIDIA 显卡（PyTorch CUDA 版），这台电脑没检测到 N 卡')
  needDisk(root, TBDUB_SETUP.envDiskBytes + TBDUB_SETUP.envDownloadBytes + TBDUB_SETUP.weights.reduce((a, f) => a + f.bytes, 0) * 1.02, 'TBDub ')
  mkdirSync(root, { recursive: true })
  const memGiB = totalmem() / 1073741824
  if (memGiB < 30) mainLog(CAT, 'warn', '内存偏小，TBDub 跑一段要约 13 GB', { 内存GB: Math.round(memGiB) })
  check(signal)

  // 2. uv
  const uv = join(root, 'uv', 'uv.exe')
  if (!existsSync(uv)) {
    const f = TBDUB_SETUP.uv
    const zip = join(root, ...f.path.split('/'))
    await ensureFile(root, zip, f, signal, (have) => say(2, 'download', have, f.bytes, `正在下载 ${f.label} · ${mb(have)} / ${mb(f.bytes)}`))
    const out = join(root, 'uv', 'x')
    await unzipTo(signal, zip, out)
    const found = existsSync(join(out, 'uv.exe')) ? join(out, 'uv.exe') : ''
    if (!found) throw new Error('uv 的压缩包里没有 uv.exe')
    renameSync(found, uv)
    removeQuietly(out)
    removeQuietly(zip)
  }
  say(2, 'done', 1, 1, 'uv 已就绪')
  check(signal)

  const uvEnv = (mirror: string): NodeJS.ProcessEnv =>
    cleanEnv({
      UV_PYTHON_INSTALL_DIR: join(root, 'python'),
      UV_CACHE_DIR: join(root, 'uv-cache'),
      UV_LINK_MODE: 'copy',
      UV_NO_CONFIG: '1',
      // 国内网络连 PyPI / 镜像站时常连接超时：默认 30 秒、重试 3 次不够（实测清华、pypi.org 都超时过）
      UV_HTTP_TIMEOUT: '120',
      UV_HTTP_RETRIES: '6',
      ...(mirror ? { UV_PYTHON_INSTALL_MIRROR: mirror } : {})
    })
  /** uv 的一步：按顺序换镜像重试；进度条用不了，报最后一行输出和已用时间 */
  const uvStep = async (step: number, what: string, variants: Array<{ args: string[]; mirror?: string }>): Promise<void> => {
    let last = ''
    for (const [k, v] of variants.entries()) {
      check(signal)
      const t0 = Date.now()
      let line = ''
      const tick = setInterval(() => say(step, 'install', 0, 0, `${what}（已用 ${Math.round((Date.now() - t0) / 1000)} 秒）${line ? ` · ${line}` : ''}`), 1000)
      try {
        const r = await runCmd(signal, uv, v.args, { cwd: root, env: uvEnv(v.mirror ?? '') }, (l) => {
          line = l.trim().slice(0, 120)
        })
        if (r.code === 0) return
        last = r.tail.slice(-3).join(' ').slice(-400)
        mainLog(CAT, 'warn', `${what}失败，换源重试`, { 第几种: k + 1, 退出码: r.code, 输出: last })
      } finally {
        clearInterval(tick)
      }
    }
    throw new Error(`${what}失败：${last || '换了几个源都不行'}（换个网络再点一次会接着装）`)
  }

  // 3. Python 3.10 + venv
  const pyVer = await pyOut(signal, L.python, 'import sys;print("%d.%d" % sys.version_info[:2])')
  if (pyVer.trim() !== TBDUB_SETUP.python) {
    removeQuietly(join(root, 'venv'))
    await uvStep(
      3,
      `正在装 Python ${TBDUB_SETUP.python}`,
      TBDUB_SETUP.pythonMirrors.map((mirror) => ({ args: ['venv', '--python', TBDUB_SETUP.python, '--python-preference', 'only-managed', join(root, 'venv')], mirror }))
    )
  }
  say(3, 'done', 1, 1, `Python ${TBDUB_SETUP.python} 已就绪`)

  // 4. 代码（钉死提交）
  for (const c of TBDUB_SETUP.code) {
    const dir = join(root, c.dir)
    const marker = c.dir === 'TBDub' ? join(dir, 'inference.py') : join(dir, 'tools', 'official_reference.py')
    if (existsSync(marker)) continue
    const zip = join(root, ...c.path.split('/'))
    await ensureFile(root, zip, c, signal, (have) => say(4, 'download', have, c.bytes, `正在下载 ${c.label}`))
    const out = join(root, 'src', `x-${c.dir}`)
    await unzipTo(signal, zip, out)
    const tops = readdirSync(out)
    if (tops.length !== 1) throw new Error(`${c.label} 的压缩包结构不对`)
    await promoteDir(join(out, tops[0]), dir)
    removeQuietly(out)
  }
  say(4, 'done', 1, 1, '代码已就绪')

  // 5. PyTorch：两个 wheel 先分块并行下到本地（见 TBDUB_SETUP.torchWheels），再让 uv 从本地文件装、依赖从源里取
  const torchVer = (await pyOut(signal, L.python, 'import torch;print(torch.__version__)')).trim()
  if (torchVer !== '2.9.0+cu128') {
    const wheels = TBDUB_SETUP.torchWheels
    const wTotal = wheels.reduce((a, f) => a + f.bytes, 0)
    let wBefore = 0
    for (const f of wheels) {
      const dest = join(root, ...f.path.split('/'))
      await ensureFile(
        root,
        dest,
        f,
        signal,
        (have) => say(5, 'download', wBefore + have, wTotal, `正在下载 ${f.label} · ${gib(wBefore + have)} / ${gib(wTotal)}`),
        16
      )
      wBefore += f.bytes
    }
  }
  say(5, 'done', 1, 1, 'PyTorch 安装包已就绪')

  // 6. 装 PyTorch + 其余依赖（ComfyUI-TBDub 在 Windows 上验证过的锁定清单）：torch / torchvision 从上一步下好的本地 wheel 取，
  //    其余先走清华 PyPI 镜像，不行再走官方 PyPI，最后退回 PyTorch 官方源（不能把它放在前面：它也挂了 numpy 这些，按单连接限速很慢）
  const lock = join(L.patches, 'runtime', 'requirements-runtime.lock.txt')
  const wheelDir = join(root, 'wheels')
  const local = existsSync(wheelDir) ? ['--find-links', wheelDir] : []
  say(6, 'install', 0, 0, '正在挑能连上的 PyPI 源…')
  const indexes = await rankIndexes(signal, [TBDUB_SETUP.pypiMirror, TBDUB_SETUP.pypiMirror2, 'https://pypi.org/simple'])
  mainLog(CAT, 'info', 'PyPI 源按响应快慢排好', { 顺序: indexes })
  await uvStep(6, '正在装 PyTorch 和其余依赖（MediaPipe、diffusers 等）', [
    ...indexes.map((index) => ({ args: ['pip', 'install', '--python', L.python, '-r', lock, '--index-url', index, ...local, '--index-strategy', 'unsafe-best-match'] })),
    { args: ['pip', 'install', '--python', L.python, '-r', lock, ...local, '--extra-index-url', TBDUB_SETUP.torchIndex, '--index-strategy', 'unsafe-best-match'] }
  ])
  say(6, 'done', 1, 1, '依赖已就绪')

  // 7. 权重
  const total = TBDUB_SETUP.weights.reduce((a, f) => a + f.bytes, 0)
  let before = 0
  for (const f of TBDUB_SETUP.weights) {
    const dest = join(root, ...f.path.split('/'))
    say(7, 'verify', before, total, `正在核对 ${f.label}…`)
    await ensureFile(root, dest, f, signal, (have) => say(7, 'download', before + have, total, `正在下载 ${f.label} · 共 ${gib(before + have)} / ${gib(total)}`))
    before += f.bytes
  }
  check(signal)

  // 8. ffmpeg + 检查 + 标记
  say(8, 'verify', 0, 0, '正在检查运行环境（第一次 import 要半分钟左右）…')
  const binDir = join(root, 'venv', 'Lib', 'site-packages', 'imageio_ffmpeg', 'binaries')
  const ffName = existsSync(binDir) ? readdirSync(binDir).find((n) => /^ffmpeg.*\.exe$/i.test(n)) : undefined
  if (!ffName) throw new Error('venv 里没有 imageio-ffmpeg 自带的 ffmpeg（依赖没装全，再点一次）')
  mkdirSync(L.ffmpegDir, { recursive: true })
  copyFileSync(join(binDir, ffName), join(L.ffmpegDir, 'ffmpeg.exe'))
  const probe = await pyOut(
    signal,
    L.python,
    'import torch, mediapipe, cv2, diffusers, transformers, safetensors, inference; print("KB_OK", torch.cuda.is_available(), torch.__version__)',
    L.upstream
  )
  const ok = /KB_OK True/.test(probe)
  if (!ok) {
    mainError(CAT, 'TBDub 运行环境检查没过', undefined, { 输出: probe.slice(-600) })
    throw new Error(/KB_OK False/.test(probe) ? 'PyTorch 用不了显卡（显卡驱动太旧？CUDA 12.8 要 570 以上的驱动）' : `TBDub 运行环境检查没过：${probe.slice(-200) || 'import 失败'}`)
  }
  writeFileSync(L.ready, JSON.stringify({ at: new Date().toISOString(), torch: '2.9.0+cu128', python: TBDUB_SETUP.python, gpu: nv.name }, null, 1))
  removeQuietly(join(root, 'uv-cache'))
  removeQuietly(join(root, 'src'))
  removeQuietly(join(root, 'wheels'))
  const st = resolveTbdub({ ...s, tbdubDir: root })
  if (!st.ready) throw new Error(st.message)
  mainCount('lipsync.setup.tbdub')
  mainLog(CAT, 'info', 'TBDub 一键配置完成', { root, 内存GB: Math.round(memGiB) })
  return `TBDub 已配置好（${root}）${memGiB < 30 ? `。这台电脑内存 ${Math.round(memGiB)} GB，TBDub 一段要约 13 GB，可能跑不动` : ''}`
}

// ── 入口 ─────────────────────────────────────────────────────────────

let current: { target: LipSyncSetupTarget | null; signal: SetupSignal } | null = null
/** 上一次一键配置的结果（设置窗口装到一半关掉、再打开时还看得到装好没有 / 为什么没装好） */
let last: { ok: boolean; message: string; at: number } | null = null

export function lipSyncSetupRunning(): LipSyncSetupTarget | null {
  return current?.target ?? null
}

export function lipSyncSetupLast(): { ok: boolean; message: string; at: number } | null {
  return last
}

export function lipSyncSetupCancel(): boolean {
  if (!current) return false
  current.signal.cancelled = true
  killTree(current.signal.child)
  return true
}

/** 按顺序装选中的几个；同一时间只装一份 */
export async function runLipSyncSetup(targets: LipSyncSetupTarget[], onProgress: (p: LipSyncSetupProgress) => void): Promise<{ ok: boolean; message: string; cancelled?: boolean }> {
  if (current) return { ok: false, message: '已经在配置了，等它装完' }
  const r = await runSetupOnce(targets, onProgress)
  last = { ok: r.ok, message: r.message, at: Date.now() }
  return r
}

async function runSetupOnce(targets: LipSyncSetupTarget[], onProgress: (p: LipSyncSetupProgress) => void): Promise<{ ok: boolean; message: string; cancelled?: boolean }> {
  const list = (['latentsync', 'tbdub'] as const).filter((t) => targets.includes(t))
  if (!list.length) return { ok: false, message: '没有选要装的外部备用' }
  const signal: SetupSignal = { cancelled: false, child: null }
  current = { target: list[0], signal }
  const emit: Emit = (p) => {
    try {
      onProgress({ ...p, percent: p.total > 0 ? Math.min(100, Math.round((p.received / p.total) * 100)) : 0 })
    } catch {
      // 窗口关了
    }
  }
  const done: string[] = []
  try {
    for (const target of list) {
      current.target = target
      mainLog(CAT, 'info', '开始一键配置外部备用', { target })
      done.push(target === 'latentsync' ? await setupLatentSync(signal, emit) : await setupTbdub(signal, emit))
    }
    return { ok: true, message: done.join('；') }
  } catch (error) {
    if (error instanceof Cancelled || signal.cancelled) return { ok: false, cancelled: true, message: `已停止${done.length ? `（${done.join('；')}）` : ''}，再点一次接着装` }
    mainCount('lipsync.setup.failed')
    mainError(CAT, '一键配置外部备用失败', error, { target: current?.target })
    const t = current?.target === 'tbdub' ? 'TBDub' : 'LatentSync'
    emit({ target: current?.target ?? 'latentsync', step: 0, steps: 0, phase: 'error', received: 0, total: 0, message: errText(error) })
    return { ok: false, message: `${done.length ? `${done.join('；')}。` : ''}${t} 没配置好：${errText(error)}` }
  } finally {
    current = null
  }
}
