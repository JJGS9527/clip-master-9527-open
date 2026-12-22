/**
 * 3D合成导入模型在主进程这一侧：选模型文件、放行模型所在的目录、调本机的 Blender 把 .blend 转成 GLB。
 *
 * - 选中 / 拖进来的模型文件：放行它所在的目录（registerMediaRoot）—— glTF 旁边的 .bin 和贴图都在那里，
 *   渲染进程走 kb-media 才读得到。只认模型后缀，别的文件不放行。
 * - Blender 工程：找本机装的 Blender（手动指定的 → 安装目录 → Steam → PATH），后台跑一段 Python：
 *   打开工程、调 Blender 自带的 glTF 导出器（应用修改器、带灯光和摄像机、Y 朝上、贴图打包进 GLB）。
 *   命令行只放 ASCII 的相对路径（cwd 设成任务目录；工程路径、输出路径写进 UTF-8 的任务文件，Python 里读）——
 *   用户名、工程目录多半带中文，Windows 上命令行参数按系统代码页解析不稳。
 *   转好的 GLB 放在缓存目录「3D模型」下，按工程路径 + 大小 + 修改时间认：没改过的工程再导入直接用上次的。
 * - 各个 Blender 版本导出器的参数名不全一样：不认识的参数 Python 里去掉再试（最多试 20 次）。
 * - 灯光强度按「无单位」导出（export_import_convert_lighting_mode = COMPAT：点光 / 聚光 = 功率 ÷ 4π，太阳 = 强度），
 *   和 Blender 里看到的亮度对得上；默认的「标准」再乘 683（瓦 → 流明），这里的渲染器没有对应的曝光补偿，会亮几百倍。
 * - 找 Blender：手动指定的 → 双击 .blend 用的那个（注册表里的文件关联，绿色版自己关联过也算）和它旁边并排放的
 *   别的版本（解压版常这样放一排）→ 安装目录 → Steam → PATH；版本新的在前（新版打得开旧工程，反过来会丢东西）。
 */
import { BrowserWindow, dialog } from 'electron'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, delimiter, dirname, extname, join } from 'node:path'
import type { BlenderConvertResult, BlenderStatus } from '../shared/blender'
import { mainCount, mainError, mainLog } from './fileLog'
import { cacheRoot, registerMediaRoot, tempStampDir, userDataRoot } from './paths'
import { runLogged } from './runLog'

const CAT = 'scene3d:model'
const MODEL_EXT = new Set(['.glb', '.gltf', '.fbx', '.obj', '.blend'])
/** 脚本改了就换一个版本号：缓存的 GLB 跟着作废 */
const SCRIPT_VERSION = 2
const CONVERT_TIMEOUT_MS = 15 * 60_000
/** 系统工具走绝对路径（不让工作目录里的同名程序冒充） */
const REG_EXE = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'reg.exe')
/** 注册表、并排目录查出来的候选记一会儿（每次打开素材库「模型」页都要问一遍） */
const SCAN_TTL_MS = 10 * 60_000

function configFile(): string {
  return join(userDataRoot(), 'blender-path.json')
}

function customBlender(): string | null {
  try {
    const raw = JSON.parse(readFileSync(configFile(), 'utf8')) as { path?: unknown }
    return typeof raw.path === 'string' && raw.path ? raw.path : null
  } catch {
    return null
  }
}

/** 版本号排序用：Blender 4.2 > Blender 3.6 > Blender 2.93；只认目录名里第一个版本号（blender-5.2.2-windows-x64 → 5.2.2，x64 不算） */
function versionOf(name: string): number[] {
  return (/\d+(?:\.\d+)*/.exec(name)?.[0] ?? '').split('.').filter(Boolean).map(Number)
}

function newerFirst(a: string, b: string): number {
  const va = versionOf(a)
  const vb = versionOf(b)
  for (let i = 0; i < Math.max(va.length, vb.length); i += 1) {
    const d = (vb[i] ?? 0) - (va[i] ?? 0)
    if (d) return d
  }
  return 0
}

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

/** 注册表里一个键的默认值 / 列出来的值名（读不到返回空）。reg.exe 按系统代码页输出：只认 ASCII 路径，带中文的路径交给手动指定 */
async function regQuery(key: string, defaultOnly: boolean): Promise<string> {
  try {
    const run = await runLogged('blender:where', REG_EXE, defaultOnly ? ['query', key, '/ve'] : ['query', key], { timeoutMs: 5000, failOnNonZero: false })
    return run.code === 0 ? run.stdout : ''
  } catch {
    return ''
  }
}

/** 「shell\open\command」里的程序路径（"D:\...\blender-launcher.exe" "%1" → 那个 exe） */
function exeOfCommand(command: string): string | null {
  const quoted = /^\s*"([^"]+\.exe)"/i.exec(command)?.[1]
  const bare = quoted ?? /^\s*(\S+\.exe)/i.exec(command)?.[1]
  return bare ?? null
}

/**
 * 双击 .blend 用的程序（安装版、绿色版自己关联过的）：.blend 的默认程序、「打开方式」里列着的、用户选的默认，
 * 各自 shell\open\command 指的那个 exe 所在目录里的 blender.exe（关联的常是 blender-launcher.exe）
 */
async function associatedBlenders(): Promise<string[]> {
  const progIds = new Set<string>()
  for (const hive of ['HKCU', 'HKLM']) {
    const base = `${hive}\\Software\\Classes\\.blend`
    const def = /REG_SZ\s+(\S+)/i.exec(await regQuery(base, true))?.[1]
    if (def) progIds.add(def)
    for (const match of (await regQuery(`${base}\\OpenWithProgids`, false)).matchAll(/^\s+(\S+)\s+REG_NONE/gim)) progIds.add(match[1] as string)
  }
  const choice = /ProgId\s+REG_SZ\s+(\S+)/i.exec(await regQuery('HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\FileExts\\.blend\\UserChoice', false))?.[1]
  if (choice) progIds.add(choice)
  const out: string[] = []
  for (const progId of progIds) {
    if (!/^[\w.-]+$/.test(progId)) continue
    for (const hive of ['HKCU', 'HKLM']) {
      const value = /REG_(?:EXPAND_)?SZ\s+(.+)$/im.exec(await regQuery(`${hive}\\Software\\Classes\\${progId}\\shell\\open\\command`, true))?.[1]
      const exe = value ? exeOfCommand(value.trim()) : null
      if (exe) out.push(join(dirname(exe), 'blender.exe'))
    }
  }
  return out
}

/** 和已知的 Blender 并排放着的别的版本（解压版：D:\blender\blender-4.5-windows-x64、blender-5.2-windows-x64…） */
function siblingBlenders(known: readonly string[]): string[] {
  const out: string[] = []
  const parents = new Set(known.filter(isFile).map((exe) => dirname(dirname(exe))))
  for (const parent of parents) {
    try {
      for (const name of readdirSync(parent)) {
        if (/blender/i.test(name)) out.push(join(parent, name, 'blender.exe'))
      }
    } catch {
      // 读不了这个目录
    }
  }
  return out
}

let scanned: { list: string[]; at: number } | null = null

/** 自动找到的候选（不含手动指定的）：路径里看得出版本号的按新到旧，看不出的（Steam、PATH）排后面 */
async function autoCandidates(): Promise<string[]> {
  if (scanned && Date.now() - scanned.at < SCAN_TTL_MS) return scanned.list
  const out: string[] = []
  const associated = process.platform === 'win32' ? await associatedBlenders() : []
  out.push(...associated, ...siblingBlenders(associated))
  const roots = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Programs')]
  for (const root of roots) {
    if (!root) continue
    const foundation = join(root, 'Blender Foundation')
    try {
      for (const name of readdirSync(foundation)) out.push(join(foundation, name, 'blender.exe'))
    } catch {
      // 没装在这里
    }
  }
  const unversioned: string[] = []
  for (const root of [process.env['ProgramFiles(x86)'], process.env.ProgramFiles]) {
    if (root) unversioned.push(join(root, 'Steam', 'steamapps', 'common', 'Blender', 'blender.exe'))
  }
  for (const dir of (process.env.PATH ?? '').split(delimiter)) {
    if (dir) unversioned.push(join(dir, process.platform === 'win32' ? 'blender.exe' : 'blender'))
  }
  const seen = new Set<string>()
  const unique = (list: string[]): string[] =>
    list.filter((path) => {
      const key = path.toLowerCase()
      if (seen.has(key) || !isFile(path)) return false
      seen.add(key)
      return true
    })
  const versioned = unique(out).sort((a, b) => newerFirst(basename(dirname(a)), basename(dirname(b))))
  const list = [...versioned, ...unique(unversioned)]
  scanned = { list, at: Date.now() }
  mainLog(CAT, 'info', '找 Blender', { 候选: list })
  return list
}

export async function findBlender(): Promise<string | null> {
  const custom = customBlender()
  if (custom && isFile(custom)) return custom
  return (await autoCandidates())[0] ?? null
}

export async function blenderStatus(): Promise<BlenderStatus> {
  const custom = customBlender()
  const path = await findBlender()
  if (custom && path !== custom) {
    return { found: Boolean(path), path, custom: false, message: `手动指定的 Blender 不在了（${custom}）${path ? `，改用自动找到的 ${path}` : ''}` }
  }
  return {
    found: Boolean(path),
    path,
    custom: Boolean(custom && path === custom),
    message: path ? `用的是 ${path}` : '没找到 Blender：装一个（blender.org，免费），或者指定 blender.exe 在哪'
  }
}

export async function setBlenderPath(path: string): Promise<BlenderStatus> {
  try {
    if (!path) {
      rmSync(configFile(), { force: true })
      // 改回自动找：重新查一遍（可能刚装了新版本）
      scanned = null
    } else {
      if (!isFile(path) || !/blender(\.exe)?$/i.test(basename(path))) {
        return { ...(await blenderStatus()), message: '选的不是 blender.exe' }
      }
      writeFileSync(configFile(), JSON.stringify({ path }), 'utf8')
    }
  } catch (error) {
    mainError(CAT, '记 Blender 路径失败', error, { path })
  }
  mainLog(CAT, 'info', path ? '手动指定 Blender' : '改回自动找 Blender', { path })
  return blenderStatus()
}

/** 选模型文件（对话框）：选中的文件所在目录放行给 kb-media */
export async function pickModelFile(window: BrowserWindow | null): Promise<string | null> {
  const options: Electron.OpenDialogOptions = {
    title: '导入模型（glTF / Blender / FBX / OBJ）',
    properties: ['openFile'],
    filters: [
      { name: '3D 模型', extensions: ['glb', 'gltf', 'blend', 'fbx', 'obj'] },
      { name: '所有文件', extensions: ['*'] }
    ]
  }
  const result = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options)
  const picked = result.canceled ? null : (result.filePaths[0] ?? null)
  mainLog(CAT, 'info', picked ? '选了模型文件' : '取消了选模型', { picked })
  if (picked && !grantModelFile(picked)) return null
  return picked
}

/** 放行一个模型文件所在的目录（拖进来的文件也走这里）；不是模型文件、文件不在返回 false */
export function grantModelFile(path: unknown): boolean {
  if (typeof path !== 'string' || !path) return false
  if (!MODEL_EXT.has(extname(path).toLowerCase()) || !isFile(path)) return false
  registerMediaRoot(path)
  return true
}

/** 打开工程 → 调 glTF 导出器；不认识的参数去掉再试 */
const EXPORT_SCRIPT = `
import bpy, sys, json, re, traceback
job = json.load(open(sys.argv[sys.argv.index('--') + 1], encoding='utf-8'))
try:
    bpy.ops.wm.open_mainfile(filepath=job['src'])
    kw = dict(
        filepath=job['out'],
        export_format='GLB',
        export_apply=True,
        export_lights=True,
        export_cameras=True,
        export_yup=True,
        export_animations=False,
        export_extras=False,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_image_format='AUTO',
        export_import_convert_lighting_mode='COMPAT',
        use_visible=False,
        use_renderable=True,
    )
    for attempt in range(20):
        try:
            bpy.ops.export_scene.gltf(**kw)
            break
        except TypeError as error:
            match = re.search(r'keyword "([^"]+)"', str(error))
            if not match or match.group(1) not in kw or match.group(1) == 'filepath':
                raise
            print('KB_DROP_ARG', match.group(1))
            kw.pop(match.group(1))
    print('KB_GLTF_OK')
except Exception:
    traceback.print_exc()
    print('KB_GLTF_FAIL')
    sys.exit(2)
`

export async function blendToGlb(src: string): Promise<BlenderConvertResult> {
  if (!src || extname(src).toLowerCase() !== '.blend' || !isFile(src)) return { ok: false, message: '找不到这个 Blender 工程文件' }
  const blender = await findBlender()
  if (!blender) {
    mainCount('scene3d.blender.missing')
    return {
      ok: false,
      message: '没找到 Blender：装一个（blender.org，免费）后再导入；也可以在 Blender 里「文件 → 导出 → glTF 2.0（.glb）」再导入那个 glb'
    }
  }
  const stat = statSync(src)
  const key = createHash('sha1').update(`${src}|${stat.size}|${stat.mtimeMs}|v${SCRIPT_VERSION}`).digest('hex').slice(0, 16)
  const dir = join(cacheRoot(), '3D模型', key)
  const out = join(dir, `${basename(src, extname(src))}.glb`)
  if (isFile(out) && statSync(out).size > 0) {
    registerMediaRoot(out)
    mainLog(CAT, 'info', '用上次转好的 GLB', { src, out })
    return { ok: true, path: out, cached: true, message: '用上次转好的' }
  }
  mkdirSync(dir, { recursive: true })
  const job = tempStampDir('kb-blender')
  writeFileSync(join(job, 'kb_export.py'), EXPORT_SCRIPT, 'utf8')
  writeFileSync(join(job, 'job.json'), JSON.stringify({ src, out }), 'utf8')
  const started = Date.now()
  try {
    const result = await runLogged('blender', blender, ['--factory-startup', '-b', '--python', 'kb_export.py', '--', 'job.json'], {
      timeoutMs: CONVERT_TIMEOUT_MS,
      slowMs: 60_000,
      spawn: { cwd: job },
      failOnNonZero: false,
      data: { src, out }
    })
    const ms = Date.now() - started
    const okLine = result.stdout.includes('KB_GLTF_OK')
    if (!okLine || !isFile(out) || statSync(out).size <= 0) {
      const tail = `${result.stdout}\n${result.stderr}`.split(/\r?\n/).filter((line) => line.trim()).slice(-6).join(' · ')
      mainLog(CAT, 'warn', 'Blender 没导出来', { src, code: result.code, timedOut: result.timedOut, tail })
      mainCount('scene3d.blender.failed')
      return {
        ok: false,
        ms,
        message: result.timedOut
          ? 'Blender 转换超时（工程太大）：在 Blender 里「文件 → 导出 → glTF 2.0（.glb）」再导入那个 glb'
          : `Blender 没导出来：${tail.slice(0, 300) || `退出码 ${result.code}`}`
      }
    }
    registerMediaRoot(out)
    mainCount('scene3d.blender.ok')
    mainLog(CAT, 'info', 'Blender 工程已转成 GLB', { src, out, ms, 字节: statSync(out).size })
    return { ok: true, path: out, cached: false, ms, message: `已转换（${(ms / 1000).toFixed(1)} 秒）` }
  } finally {
    try {
      rmSync(job, { recursive: true, force: true })
    } catch {
      // 临时目录删不掉没关系（tempSweep 兜底）
    }
    if (!isFile(out)) {
      try {
        rmSync(dir, { recursive: true, force: true })
      } catch {
        // 同上
      }
    }
  }
}
