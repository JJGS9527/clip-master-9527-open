/**
 * 实验功能「MetaHuman 数字人主播」：把随软件带的虚幻引擎插件「数字人演播室」（DigitalHumanStudio）装进虚幻引擎。
 *
 * 随包插件：packaging/stage-dhs.mjs 暂存的 out/dhs/DigitalHumanStudio → 安装版 resources\dhs\DigitalHumanStudio。
 * 只带插件本体（.uplugin、编好的 DLL、源码、Python 脚本、图标），不带调试符号（.pdb，约 136 MB）和任何 MetaHuman 角色资产。
 * 预编译的 DLL 只适配编它的那个引擎版本（dhs-bundle.json 的 engine，现在是 5.8），别的版本不让装。
 *
 * 装到哪：
 * - 引擎：<引擎>\Engine\Plugins\DigitalHumanStudio（所有工程都能用；.uplugin 改成 Installed=true，安装版引擎才不会要求重编）。
 *   Epic 启动器默认装在 Program Files 下，没有写权限时弹一次 Windows 管理员确认，用提权的 PowerShell 复制。
 * - 工程：<工程>\Plugins\DigitalHumanStudio（只这个工程能用，不用管理员）。
 * 找引擎：Epic 启动器的 LauncherInstalled.dat、源码版引擎在注册表 HKCU\Software\Epic Games\Unreal Engine\Builds 里登记的、
 * 用户自己选的引擎目录（设置页「选择引擎目录…」，记在 userData\metahuman-engines.json）。
 */
import { app, dialog } from 'electron'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { copyPluginTree } from './copyPluginTree'
import { tmpdir } from 'node:os'
import { dirname, join, relative, sep } from 'node:path'
import type { MetahumanEngine, MetahumanInstallResult, MetahumanInstallTarget, MetahumanSetupStatus } from '../shared/metahuman'
import { mainError, mainLog } from './fileLog'

const CAT = 'metahuman'
const PLUGIN = 'DigitalHumanStudio'

type Bundle = { dir: string; version: string; engine: string; hash: string }

/** 随包插件目录。开发版用 out/dhs（跑过 packaging/stage-dhs.mjs 才有） */
function bundle(): Bundle | null {
  const dir = join(app.isPackaged ? join(process.resourcesPath, 'dhs') : join(app.getAppPath(), 'out', 'dhs'), PLUGIN)
  try {
    const info = JSON.parse(readFileSync(join(dir, 'dhs-bundle.json'), 'utf8')) as Partial<Bundle>
    if (!existsSync(join(dir, `${PLUGIN}.uplugin`))) return null
    return { dir, version: String(info.version ?? '?'), engine: String(info.engine ?? ''), hash: String(info.hash ?? '') }
  } catch {
    return null
  }
}

function engineVersion(root: string): string {
  try {
    const v = JSON.parse(readFileSync(join(root, 'Engine', 'Build', 'Build.version'), 'utf8').replace(/^\uFEFF/, '')) as {
      MajorVersion?: number
      MinorVersion?: number
    }
    return v.MajorVersion ? `${v.MajorVersion}.${v.MinorVersion ?? 0}` : ''
  } catch {
    return ''
  }
}

const isEngineRoot = (root: string): boolean => existsSync(join(root, 'Engine', 'Binaries', 'Win64', 'UnrealEditor.exe'))

function pickedFile(): string {
  return join(app.getPath('userData'), 'metahuman-engines.json')
}
function pickedRoots(): string[] {
  try {
    const list = JSON.parse(readFileSync(pickedFile(), 'utf8')) as unknown
    return Array.isArray(list) ? list.filter((p): p is string => typeof p === 'string') : []
  } catch {
    return []
  }
}

function launcherRoots(): string[] {
  const file = join(process.env.ProgramData || 'C:\\ProgramData', 'Epic', 'UnrealEngineLauncher', 'LauncherInstalled.dat')
  try {
    const data = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) as {
      InstallationList?: Array<{ InstallLocation?: string; AppName?: string }>
    }
    return (data.InstallationList ?? [])
      .filter((item) => /^UE_\d/.test(item.AppName ?? '') && item.InstallLocation)
      .map((item) => item.InstallLocation as string)
  } catch {
    return []
  }
}

function registryRoots(): Promise<string[]> {
  return new Promise((resolve) => {
    execFile('reg', ['query', 'HKCU\\Software\\Epic Games\\Unreal Engine\\Builds'], { windowsHide: true, encoding: 'utf8' }, (error, stdout) => {
      if (error) return resolve([])
      const roots: string[] = []
      for (const line of stdout.split(/\r?\n/)) {
        const m = /\sREG_SZ\s+(.+)$/.exec(line)
        if (m?.[1]) roots.push(m[1].trim())
      }
      resolve(roots)
    })
  })
}

function editorRunning(): Promise<boolean> {
  return new Promise((resolve) => {
    execFile('tasklist', ['/FI', 'IMAGENAME eq UnrealEditor.exe', '/NH', '/FO', 'CSV'], { windowsHide: true, encoding: 'utf8' }, (error, stdout) => {
      resolve(!error && /UnrealEditor\.exe/i.test(stdout))
    })
  })
}

/** 和 stage-dhs.mjs 同一种指纹：插件目录里所有文件（dhs-bundle.json 除外）的相对路径 + 内容；.uplugin 里的 Installed 字段不算 */
function fingerprint(root: string): string {
  const files: string[] = []
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, entry.name)
      if (entry.isDirectory()) walk(p)
      else if (entry.name !== 'dhs-bundle.json') files.push(relative(root, p).split(sep).join('/'))
    }
  }
  walk(root)
  const hash = createHash('sha1')
  for (const rel of files.sort()) {
    hash.update(rel)
    hash.update('\0')
    let data = readFileSync(join(root, rel))
    if (rel === `${PLUGIN}.uplugin`) data = Buffer.from(data.toString('utf8').replace(/"Installed":\s*(true|false)/, '"Installed": false'), 'utf8')
    hash.update(data)
  }
  return hash.digest('hex')
}

function installedInfo(pluginDir: string, b: Bundle | null): { version: string; upToDate: boolean } {
  const desc = join(pluginDir, `${PLUGIN}.uplugin`)
  if (!existsSync(desc)) return { version: '', upToDate: false }
  let version = '?'
  try {
    version = String((JSON.parse(readFileSync(desc, 'utf8').replace(/^\uFEFF/, '')) as { VersionName?: string }).VersionName ?? '?')
  } catch {
    // 描述文件坏了：当成旧版
  }
  let upToDate = false
  if (b?.hash) {
    try {
      upToDate = fingerprint(pluginDir) === b.hash
    } catch {
      upToDate = false
    }
  }
  return { version, upToDate }
}

export async function metahumanSetupStatus(): Promise<MetahumanSetupStatus> {
  const b = bundle()
  const seen = new Map<string, MetahumanEngine>()
  const add = (root: string, from: MetahumanEngine['from']): void => {
    const clean = root.replace(/[\\/]+$/, '')
    const key = clean.toLowerCase()
    if (seen.has(key) || !isEngineRoot(clean)) return
    const version = engineVersion(clean)
    const info = installedInfo(join(clean, 'Engine', 'Plugins', PLUGIN), b)
    seen.set(key, {
      root: clean,
      version,
      from,
      installedVersion: info.version,
      upToDate: info.upToDate,
      compatible: !!b && !!b.engine && version === b.engine
    })
  }
  for (const root of launcherRoots()) add(root, 'launcher')
  for (const root of await registryRoots()) add(root, 'registry')
  for (const root of pickedRoots()) add(root, 'picked')
  const engines = [...seen.values()]
  const running = await editorRunning()
  const message = !b
    ? '这一版软件没带「数字人演播室」插件（开发版先跑 packaging/stage-dhs.mjs）'
    : !engines.length
      ? `没找到虚幻引擎：先用 Epic Games 启动器装 UE ${b.engine}，或者点「选择引擎目录…」指到引擎根目录`
      : engines.some((e) => e.compatible)
        ? ''
        : `找到的引擎都不是 ${b.engine}：随软件带的插件是给 UE ${b.engine} 编的，别的版本用不了`
  return { bundled: !!b, bundledVersion: b?.version ?? '', bundledEngine: b?.engine ?? '', engines, editorRunning: running, message }
}

/** 设置页「选择引擎目录…」：选到的目录记下来，下次查状态也列出来 */
export async function metahumanPickEngine(): Promise<{ ok: boolean; message: string; root?: string }> {
  const picked = await dialog.showOpenDialog({ title: '选择虚幻引擎目录（例如 C:\\Program Files\\Epic Games\\UE_5.8）', properties: ['openDirectory'] })
  const chosen = picked.filePaths[0]
  if (picked.canceled || !chosen) return { ok: false, message: '没选' }
  // 选到 Engine 子目录或更深也认：往上找到引擎根
  let root = chosen
  for (let i = 0; i < 4 && !isEngineRoot(root); i += 1) root = dirname(root)
  if (!isEngineRoot(root)) return { ok: false, message: `这里不是虚幻引擎目录（找不到 Engine\\Binaries\\Win64\\UnrealEditor.exe）：${chosen}` }
  const list = pickedRoots().filter((p) => p.toLowerCase() !== root.toLowerCase())
  list.push(root)
  mkdirSync(dirname(pickedFile()), { recursive: true })
  writeFileSync(pickedFile(), JSON.stringify(list, null, 2), 'utf8')
  return { ok: true, message: `已添加：${root}（UE ${engineVersion(root) || '版本未知'}）`, root }
}

/** 设置页「装到工程…」：选一个 .uproject */
export async function metahumanPickProject(): Promise<{ ok: boolean; message: string; uproject?: string }> {
  const picked = await dialog.showOpenDialog({
    title: '选择要装插件的虚幻工程（.uproject）',
    properties: ['openFile'],
    filters: [{ name: '虚幻工程', extensions: ['uproject'] }]
  })
  const file = picked.filePaths[0]
  if (picked.canceled || !file) return { ok: false, message: '没选' }
  return { ok: true, message: '', uproject: file }
}

function copyPlugin(src: string, target: string, installed: boolean): void {
  const staging = `${target}.kb-new`
  rmSync(staging, { recursive: true, force: true })
  mkdirSync(dirname(target), { recursive: true })
  copyPluginTree(src, staging)
  const desc = join(staging, `${PLUGIN}.uplugin`)
  writeFileSync(desc, readFileSync(desc, 'utf8').replace(/"Installed":\s*(true|false)/, `"Installed": ${installed}`), 'utf8')
  rmSync(target, { recursive: true, force: true })
  renameSync(staging, target)
}

/** 没有写权限（Program Files）：写一个临时脚本，用 Windows 管理员确认框提权跑一次 */
const psQuote = (s: string): string => `'${s.replace(/'/g, "''")}'`

/** 提权复制用的 PowerShell 脚本正文（单独拿出来便于测试：不提权直接跑同一份脚本） */
export function elevatedCopyScript(src: string, target: string, done: string): string {
  const q = psQuote
  return [
    "$ErrorActionPreference = 'Stop'",
    `$src = ${q(src)}`,
    `$dst = ${q(target)}`,
    `$done = ${q(done)}`,
    'try {',
    '  if (Test-Path -LiteralPath $dst) { Remove-Item -LiteralPath $dst -Recurse -Force }',
    '  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dst) | Out-Null',
    '  Copy-Item -LiteralPath $src -Destination $dst -Recurse -Force',
    `  $desc = Join-Path $dst '${PLUGIN}.uplugin'`,
    "  $text = [IO.File]::ReadAllText($desc) -replace '\"Installed\":\\s*(true|false)', '\"Installed\": true'",
    '  [IO.File]::WriteAllText($desc, $text, (New-Object System.Text.UTF8Encoding $false))',
    "  [IO.File]::WriteAllText($done, 'ok')",
    '} catch {',
    '  [IO.File]::WriteAllText($done, \"fail: \" + $_.Exception.Message)',
    '}'
  ].join('\r\n')
}

function copyElevated(src: string, target: string): Promise<{ ok: boolean; message: string }> {
  const dir = join(tmpdir(), `kb-dhs-${Date.now()}`)
  mkdirSync(dir, { recursive: true })
  const script = join(dir, 'install.ps1')
  const done = join(dir, 'done.txt')
  const q = psQuote
  // 带 BOM：Windows PowerShell 5 按系统代码页读没 BOM 的脚本，中文路径会乱
  writeFileSync(script, `\uFEFF${elevatedCopyScript(src, target, done)}`, 'utf8')
  const outer = `Start-Process -FilePath powershell.exe -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-File',${q(`"${script}"`)}`
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', outer], { windowsHide: true, encoding: 'utf8' }, (error) => {
      let result = ''
      try {
        result = readFileSync(done, 'utf8')
      } catch {
        result = ''
      }
      rmSync(dir, { recursive: true, force: true })
      if (result === 'ok') return resolve({ ok: true, message: '' })
      if (!result) return resolve({ ok: false, message: error ? '没有拿到管理员权限（管理员确认框被取消了？）' : '提权安装没有完成' })
      resolve({ ok: false, message: result.replace(/^fail:\s*/, '') })
    })
  })
}

export async function metahumanInstall(target: MetahumanInstallTarget): Promise<MetahumanInstallResult> {
  const b = bundle()
  if (!b) return { ok: false, message: '这一版软件没带「数字人演播室」插件（开发版先跑 packaging/stage-dhs.mjs）' }
  if (await editorRunning()) return { ok: false, message: '虚幻编辑器正在运行：先关掉 UE 再装（插件的 DLL 会被占用）' }
  let dest: string
  let installed: boolean
  if (target.kind === 'engine') {
    const root = target.root
    if (!isEngineRoot(root)) return { ok: false, message: `不是虚幻引擎目录：${root}` }
    const version = engineVersion(root)
    if (b.engine && version !== b.engine) {
      return { ok: false, message: `这个引擎是 UE ${version || '未知版本'}，随软件带的插件是给 UE ${b.engine} 编的，装上也加载不了` }
    }
    dest = join(root, 'Engine', 'Plugins', PLUGIN)
    installed = true
  } else {
    const file = target.uproject
    if (!file.toLowerCase().endsWith('.uproject') || !existsSync(file)) return { ok: false, message: `找不到工程文件：${file}` }
    try {
      const assoc = String((JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) as { EngineAssociation?: string }).EngineAssociation ?? '')
      if (b.engine && /^\d+\.\d+$/.test(assoc) && assoc !== b.engine) {
        return { ok: false, message: `这个工程用的是 UE ${assoc}，随软件带的插件是给 UE ${b.engine} 编的，装上也加载不了` }
      }
    } catch {
      // 读不出引擎版本就照装，UE 打开时会自己提示
    }
    dest = join(dirname(file), 'Plugins', PLUGIN)
    installed = false
  }
  mainLog(CAT, 'info', '安装数字人演播室插件', { dest, version: b.version })
  try {
    copyPlugin(b.dir, dest, installed)
    return { ok: true, target: dest, message: `已装好「数字人演播室」${b.version}：${dest}` }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    rmSync(`${dest}.kb-new`, { recursive: true, force: true })
    if ((code === 'EPERM' || code === 'EACCES') && target.kind === 'engine') {
      const r = await copyElevated(b.dir, dest)
      if (r.ok) return { ok: true, elevated: true, target: dest, message: `已用管理员权限装好「数字人演播室」${b.version}：${dest}` }
      mainError(CAT, '提权安装数字人演播室插件失败', { dest, message: r.message })
      return { ok: false, message: `装进引擎要管理员权限，${r.message}。也可以改用「装到工程…」装进某个工程的 Plugins 目录` }
    }
    mainError(CAT, '安装数字人演播室插件失败', { dest, code, message: error instanceof Error ? error.message : String(error) })
    return { ok: false, message: `安装失败：${code === 'EBUSY' ? '文件被占用，先关掉 UE 再装' : error instanceof Error ? error.message : String(error)}` }
  }
}
