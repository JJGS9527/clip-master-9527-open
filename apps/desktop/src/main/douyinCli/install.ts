/**
 * 从官方渠道装 / 升级抖音官方组件（照官方《安装指南》的「Windows ZIP 手动安装」走）：
 * 1. 问官方版本接口要最新版本号（只认 1.2.3 这种格式）；
 * 2. 按 CPU 选 amd64 / arm64，从官方 CDN 下 douyin-open-cli-<版本>-windows-<架构>.zip 和 SHA256SUMS-<版本>；
 * 3. 校验 SHA-256，对不上就删掉、报错，不装；
 * 4. 用系统自带的 tar.exe 解到暂存目录，确认 exe 在、`--version` 报的版本对得上，再搬到 versions\<版本>；
 * 5. 记安装记录；旧版本留一份能退回，更早的删掉。
 *
 * 不改 PATH，不往 ~\.agents\skills 装官方 Skill（本软件自己调 exe）。
 * Windows 版官方组件不会自己升级（官方指南写明），所以由这里每天最多查一次版本，有新版在窗口里提示。
 * 注意：校验文件和安装包来自同一个 CDN，校验只能防下载损坏；来源可信靠的是官方 HTTPS 域名。exe 本身没有代码签名。
 */
import { net } from 'electron'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { basename, dirname, join, relative } from 'node:path'
import { DOUYIN_CLI_BASE, DOUYIN_CLI_VERSION_URL, type DouyinInstallProgress } from '../../shared/douyinCli'
import { mainError, mainLog } from '../fileLog'
import { EXE_NAME, downloadDir, readInstallRecord, versionsDir, writeInstallRecord } from './paths'

const VERSION_RE = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/

/** 先走 Chromium 的网络栈（认系统代理），不通再用 Node 直连 */
async function fetchAny(url: string, timeoutMs: number): Promise<Response> {
  try {
    return await net.fetch(url, { signal: AbortSignal.timeout(timeoutMs) })
  } catch (error) {
    mainLog('douyinCli', 'warn', '系统网络栈请求失败，改用直连', { url: url.slice(0, 120), 原因: error instanceof Error ? error.message : String(error) })
    return fetch(url, { signal: AbortSignal.timeout(timeoutMs) })
  }
}

export async function fetchLatestVersion(): Promise<string> {
  const res = await fetchAny(DOUYIN_CLI_VERSION_URL, 15_000)
  if (!res.ok) throw new Error(`官方版本接口返回 ${res.status}`)
  const body = (await res.json()) as { data?: { latest_version?: unknown } }
  const version = String(body?.data?.latest_version ?? '').trim()
  if (!VERSION_RE.test(version)) throw new Error(`官方版本接口返回的版本号不对：${version.slice(0, 40)}`)
  return version
}

/** 1.0.10 > 1.0.9（预发布后缀不比，只比主次修订号） */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(/[-+]/)[0].split('.').map((n) => Number(n) || 0)
  const pb = b.split(/[-+]/)[0].split('.').map((n) => Number(n) || 0)
  for (let i = 0; i < 3; i += 1) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0)
  return 0
}

function archName(): 'amd64' | 'arm64' {
  return process.arch === 'arm64' ? 'arm64' : 'amd64'
}

async function download(url: string, target: string, onBytes: (received: number, total: number) => void, signal?: AbortSignal): Promise<void> {
  const res = await fetchAny(url, 30 * 60_000)
  if (!res.ok || !res.body) throw new Error(`下载失败（${res.status}）：${basename(url)}`)
  const total = Number(res.headers.get('content-length') ?? 0)
  // 官方 Windows 包约 20 MB：大得离谱的不收（防止被劫持成别的东西把盘写满）
  if (total > 300 * 1024 * 1024) throw new Error(`安装包大小不正常（${Math.round(total / 1048576)} MB），没下载`)
  const part = `${target}.part`
  mkdirSync(dirname(target), { recursive: true })
  const out = createWriteStream(part)
  let received = 0
  const reader = res.body.getReader()
  try {
    for (; ;) {
      if (signal?.aborted) throw new Error('已取消')
      const { done, value } = await reader.read()
      if (done) break
      received += value.byteLength
      if (received > 300 * 1024 * 1024) throw new Error('安装包大小不正常，已停止下载')
      if (!out.write(value)) await new Promise<void>((resolve) => out.once('drain', () => resolve()))
      onBytes(received, total)
    }
    await new Promise<void>((resolve, reject) => out.end((error?: Error | null) => (error ? reject(error) : resolve())))
  } catch (error) {
    out.destroy()
    rmSync(part, { force: true })
    throw error
  }
  if (total && received !== total) {
    rmSync(part, { force: true })
    throw new Error(`下载不完整（${received} / ${total} 字节）`)
  }
  rmSync(target, { force: true })
  renameSync(part, target)
}

function sha256Of(file: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256')
    createReadStream(file)
      .on('data', (chunk) => hash.update(chunk))
      .on('error', reject)
      .on('end', () => resolve(hash.digest('hex')))
  })
}

function tarCommand(): string {
  const sys = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')
  return existsSync(sys) ? sys : 'tar'
}

function runQuiet(cmd: string, args: string[], cwd: string, timeoutMs: number): Promise<{ code: number | null; out: string }> {
  return new Promise((resolve) => {
    let out = ''
    let child: ReturnType<typeof spawn>
    try {
      child = spawn(cmd, args, { cwd, windowsHide: true })
    } catch (error) {
      resolve({ code: -1, out: error instanceof Error ? error.message : String(error) })
      return
    }
    const timer = setTimeout(() => child.kill(), timeoutMs)
    child.stdout?.on('data', (d: Buffer) => (out = (out + d.toString('utf8')).slice(-4000)))
    child.stderr?.on('data', (d: Buffer) => (out = (out + d.toString('utf8')).slice(-4000)))
    child.on('error', (error) => {
      clearTimeout(timer)
      resolve({ code: -1, out: error.message })
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      resolve({ code, out })
    })
  })
}

/** 杀毒软件在扫新解出来的 exe 时改名会 EPERM：等一下再试 */
async function promote(stage: string, target: string): Promise<void> {
  rmSync(target, { recursive: true, force: true })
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

let installing: Promise<{ ok: boolean; version?: string; message: string }> | null = null

export function isInstalling(): boolean {
  return installing !== null
}

/** 装最新版（已经是最新就直接返回）。同一时间只跑一次 */
export function installLatest(onProgress: (p: DouyinInstallProgress) => void, signal?: AbortSignal): Promise<{ ok: boolean; version?: string; message: string }> {
  if (installing) return installing
  installing = doInstall(onProgress, signal).finally(() => {
    installing = null
  })
  return installing
}

async function doInstall(onProgress: (p: DouyinInstallProgress) => void, signal?: AbortSignal): Promise<{ ok: boolean; version?: string; message: string }> {
  const say = (p: DouyinInstallProgress): void => onProgress(p)
  try {
    say({ stage: 'check', message: '正在问官方要最新版本号…' })
    const version = await fetchLatestVersion()
    const record = readInstallRecord()
    if (record && record.version === version && existsSync(record.exe)) {
      say({ stage: 'done', message: `已经是最新版 ${version}` })
      return { ok: true, version, message: `已经是最新版 ${version}` }
    }
    const name = `douyin-open-cli-${version}-windows-${archName()}.zip`
    const zip = join(downloadDir(), name)
    const sums = join(downloadDir(), `SHA256SUMS-${version}`)
    say({ stage: 'download', received: 0, message: `正在从官方 CDN 下载 ${name}…` })
    await download(`${DOUYIN_CLI_BASE}${name}`, zip, (received, total) => say({ stage: 'download', received, total, message: `正在下载 ${(received / 1048576).toFixed(1)}${total ? ` / ${(total / 1048576).toFixed(1)}` : ''} MB` }), signal)
    await download(`${DOUYIN_CLI_BASE}SHA256SUMS-${version}`, sums, () => undefined, signal)
    say({ stage: 'verify', message: '正在校验 SHA-256…' })
    let expected = ''
    for (const line of readFileSync(sums, 'utf8').split(/\r?\n/)) {
      const t = line.trim()
      if (t.endsWith(`  ${name}`) || t.endsWith(` *${name}`)) expected = t.split(/\s+/)[0].toLowerCase()
    }
    if (!/^[0-9a-f]{64}$/.test(expected)) throw new Error('官方校验文件里没有这个安装包的 SHA-256')
    const actual = await sha256Of(zip)
    if (actual !== expected) {
      rmSync(zip, { force: true })
      throw new Error('安装包的 SHA-256 和官方校验文件对不上（下载损坏或被篡改），已删除，没有安装')
    }
    say({ stage: 'extract', message: '正在解压…' })
    mkdirSync(versionsDir(), { recursive: true })
    const stage = join(versionsDir(), `${version}.stage`)
    rmSync(stage, { recursive: true, force: true })
    mkdirSync(stage, { recursive: true })
    // tar 打不开带中文的绝对路径：在压缩包所在目录跑、只传相对路径
    const cwd = dirname(zip)
    const untar = await runQuiet(tarCommand(), ['-xf', basename(zip), '-C', relative(cwd, stage)], cwd, 120_000)
    if (untar.code !== 0) throw new Error(`解压失败：${untar.out.trim().split(/\r?\n/).slice(-2).join(' ') || `退出码 ${untar.code}`}`)
    const stagedExe = join(stage, EXE_NAME)
    if (!existsSync(stagedExe) || statSync(stagedExe).size < 1_000_000) throw new Error('安装包里没有 douyin-open-cli.exe')
    const ver = await runQuiet(stagedExe, ['--version'], stage, 30_000)
    if (!ver.out.includes(version)) throw new Error(`解出来的组件报的版本和官方版本号对不上：${ver.out.trim().slice(0, 120)}`)
    const target = join(versionsDir(), version)
    await promote(stage, target)
    const exe = join(target, EXE_NAME)
    writeInstallRecord({ version, exe, sha256: actual, zip: name, installedAt: Date.now(), ...(record && record.version !== version ? { previous: record.version } : {}) })
    // 只留这一版和上一版
    const keep = new Set([version, record?.version].filter(Boolean) as string[])
    for (const dir of readdirSync(versionsDir())) {
      if (!keep.has(dir)) rmSync(join(versionsDir(), dir), { recursive: true, force: true })
    }
    rmSync(zip, { force: true })
    mainLog('douyinCli', 'info', '抖音官方组件已安装', { 版本: version, sha256: actual, 上一版: record?.version })
    say({ stage: 'done', message: `已装好抖音官方组件 ${version}` })
    return { ok: true, version, message: `已装好抖音官方组件 ${version}` }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    mainError('douyinCli', '安装抖音官方组件失败', error)
    say({ stage: 'error', message })
    return { ok: false, message }
  }
}
