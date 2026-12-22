/**
 * 实验功能「方块人口播」：接 Blender 的 Ice Cube 插件（Minecraft 风格方块角色 + Ice Cube Studio 口播工作台），
 * 从 AI 对话里一键出片。插件自带的 TTS / 转写 / 大模型都不用 —— 配音和词级时间由剪辑软件做好交过来。
 *
 * 一次出片（一个任务目录，在系统临时目录 kb-icecube-<时间戳>，做完删）：
 * 1. FFmpeg 把配音转成 48k 16bit 单声道 WAV（插件读音量包络只认 PCM WAV）；
 * 2. 系统 Python 跑 ics_plan.py：复用插件 studio_gui 里的规则版表演规划（情绪 / 手势 / 点头）、
 *    timeline.build（口型按拼音视位 + 音量、表情、眨眼、呼吸）、运镜规划 → timeline.json / camera.json；
 * 3. 后台 Blender 跑 ics_scene.py：启用插件，直接调 Studio.api 搭场景、写时间线 / 运镜 / 渲染参数，存一份渲染用 .blend；
 * 4. 分段起 `blender -b <blend> --python Studio/render_worker.py -a` 出 PNG 序列帧（和插件工作台同一套：崩了从缺的那帧续）；
 * 5. FFmpeg 合成 MP4（有 NVENC 用 NVENC，没有用软件编码），进工程缓存「AI视频」。
 *
 * 找东西：Blender 用 3D合成那套 findBlender（手动指定 → 文件关联 → 安装目录 → PATH）；
 * 插件目录 = 这个 Blender 的扩展目录 user_default/ice_cube_rig（开发机上是指到 ice_cube-master 的目录联接）。
 * 插件随安装包带着（resources\icecube\ice_cube_rig，见 packaging/stage-icecube.mjs，不带插件工作台的推理库）：
 * 没装 / 是旧的就在出片前自动装进 Blender，设置页也有「安装插件」按钮（installIceCube）。
 * 表演规划用 Blender 自带的 Python（自带 numpy）+ 随包的 pypinyin（resources\icecube\pylib），不用另装 Python；
 * 系统里有装好 numpy、pypinyin 的 Python 也行。
 * 三样都能在 userData/icecube.json 里手动指定。
 */
import { app } from 'electron'
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { copyPluginTree } from './copyPluginTree'
import { delimiter, dirname, join } from 'node:path'
import type { ChildProcess } from 'node:child_process'
import type { IceCubeConfig, IceCubeInstallResult, IceCubeProgress, IceCubeRenderRequest, IceCubeRenderResult, IceCubeStatus } from '../shared/iceCube'
import { findBlender } from './blenderService'
import { ffmpegEncoderList, runFfmpeg } from './ffmpeg'
import { mainCount, mainError, mainLog } from './fileLog'
import { resolveLibRoot } from './localRuntime'
import { tempStampDir, userDataRoot } from './paths'
import { killTree, runLogged } from './runLog'
import { adoptResultPaths } from './storage'
import PLAN_SCRIPT from '../../resources/icecube/ics_plan.py?raw'
import SCENE_SCRIPT from '../../resources/icecube/ics_scene.py?raw'

const CAT = 'icecube'
const CHUNK = 240
const STEP_TIMEOUT_MS = 20 * 60_000

function configFile(): string {
  return join(userDataRoot(), 'icecube.json')
}
function readConfig(): IceCubeConfig {
  try {
    return JSON.parse(readFileSync(configFile(), 'utf8')) as IceCubeConfig
  } catch {
    return {}
  }
}
export function setIceCubeConfig(next: IceCubeConfig): IceCubeConfig {
  const merged = { ...readConfig(), ...next }
  for (const k of Object.keys(merged) as Array<keyof IceCubeConfig>) if (!merged[k]) delete merged[k]
  writeFileSync(configFile(), JSON.stringify(merged, null, 2), 'utf8')
  return merged
}

const isFile = (p: string): boolean => {
  try {
    return statSync(p).isFile()
  } catch {
    return false
  }
}
const isDir = (p: string): boolean => {
  try {
    return statSync(p).isDirectory()
  } catch {
    return false
  }
}

const ADDON_ID = 'ice_cube_rig'
/** 插件目录能不能拿来出片：有渲染脚本和表演规划代码（原版 Ice Cube 没有 Studio / studio_gui，不算） */
const addonUsable = (dir: string): boolean => isFile(join(dir, 'Studio', 'render_worker.py')) && isDir(join(dir, 'studio_gui', 'app'))
const real = (p: string): string => {
  try {
    return realpathSync(p)
  } catch {
    return p
  }
}

// ── 随包带的插件（packaging/stage-icecube.mjs 暂存的 out/icecube → 安装版 resources\icecube）──────────

/** 随包目录：ice_cube_rig/（插件本体）+ pylib/（pypinyin）。开发版用 out/icecube（跑过 stage-icecube.mjs 才有） */
function bundleRoot(): string | null {
  const dir = app.isPackaged ? join(process.resourcesPath, 'icecube') : join(app.getAppPath(), 'out', 'icecube')
  return isDir(dir) ? dir : null
}

/** 一键安装用的插件来源：KB_OPEN_ICECUBE_SRC → 随包那份 → 开发工作区里的 blender插件\ice_cube-master */
function addonSource(): string | null {
  const bundle = bundleRoot()
  const list = [process.env.KB_OPEN_ICECUBE_SRC?.trim(), bundle ? join(bundle, ADDON_ID) : '']
  if (!app.isPackaged) {
    try {
      list.push(join(dirname(resolveLibRoot()), '扩展组件', 'icecube', ADDON_ID))
    } catch {
      // 库根解析失败就跳过
    }
  }
  return list.find((dir): dir is string => Boolean(dir) && addonUsable(dir as string)) ?? null
}

/** 随包的 Python 库（pypinyin），给 Blender 自带的 Python 用 */
function pylibDir(): string | null {
  const bundle = bundleRoot()
  return bundle && isDir(join(bundle, 'pylib', 'pypinyin')) ? join(bundle, 'pylib') : null
}

type Stamp = { version?: string; hash?: string }
/** kb-bundle.json：插件版本 + 内容指纹（stage-icecube.mjs 写的，装进 Blender 的那份也带着） */
function readStamp(dir: string): Stamp | null {
  try {
    return JSON.parse(readFileSync(join(dir, 'kb-bundle.json'), 'utf8')) as Stamp
  } catch {
    return null
  }
}
function manifestVersion(dir: string): string | undefined {
  try {
    return /^version\s*=\s*"([^"]+)"/m.exec(readFileSync(join(dir, 'blender_manifest.toml'), 'utf8'))?.[1]
  } catch {
    return undefined
  }
}

// ── 本机的 Blender：扩展目录、自带的 Python ─────────────────────────────

type BlenderInfo = { extDir: string | null; python: string | null; version: string | null; at: number }
const blenderInfoCache = new Map<string, BlenderInfo>()

/** Blender 安装目录里的版本目录（5.2 之类），版本大的在前 */
function versionDirs(exe: string): string[] {
  try {
    return readdirSync(dirname(exe))
      .filter((n) => /^\d+\.\d+$/.test(n) && isDir(join(dirname(exe), n)))
      .sort((a, b) => Number(b.split('.')[0]) - Number(a.split('.')[0]) || Number(b.split('.')[1]) - Number(a.split('.')[1]))
  } catch {
    return []
  }
}

/**
 * 扩展目录问 Blender 自己（bpy.utils.user_resource）：便携版 Blender、改过配置目录的都对得上。
 * 问不出来再按 %APPDATA%\Blender Foundation\Blender\<版本>\extensions\user_default 猜。
 */
async function blenderInfo(exe: string): Promise<BlenderInfo> {
  const hit = blenderInfoCache.get(exe)
  if (hit && Date.now() - hit.at < 30 * 60_000) return hit
  const version = versionDirs(exe)[0] ?? null
  const py = version ? join(dirname(exe), version, 'python', 'bin', 'python.exe') : ''
  const r = await runLogged('icecube:blenderInfo', exe, ['-b', '--factory-startup', '--python-expr', "import bpy;print('KB_EXT', bpy.utils.user_resource('EXTENSIONS', path='user_default'))"], {
    timeoutMs: 120_000,
    failOnNonZero: false
  })
  const line = r.stdout.split(/\r?\n/).find((l) => l.startsWith('KB_EXT '))
  const extDir = line ? line.slice('KB_EXT '.length).trim() : version ? join(process.env.APPDATA ?? '', 'Blender Foundation', 'Blender', version, 'extensions', 'user_default') : null
  const info: BlenderInfo = { extDir, python: py && isFile(py) ? py : null, version, at: Date.now() }
  if (line) blenderInfoCache.set(exe, info)
  return info
}

type AddonState = IceCubeStatus['addonState']
/** Blender 扩展目录里那份 ice_cube_rig 是什么状况 */
function addonState(target: string | null, source: string | null): AddonState {
  if (!target) return 'missing'
  let st
  try {
    st = lstatSync(target)
  } catch {
    return 'missing'
  }
  // 目录联接 / 符号链接（开发机指到 ice_cube-master）：用户自己管，不动它
  if (st.isSymbolicLink()) return addonUsable(target) ? 'linked' : 'broken'
  if (!addonUsable(target)) return 'broken'
  const mine = readStamp(target)
  if (!mine) return 'foreign'
  const want = source ? readStamp(source) : null
  return want?.hash && mine.hash !== want.hash ? 'outdated' : 'current'
}

let pythonCache: { key: string; exe: string; args: string[]; env: NodeJS.ProcessEnv; at: number } | null = null
/**
 * 跑表演规划的 Python（要能 import numpy、pypinyin）：
 * 手动指定的 → Blender 自带的（自带 numpy，pypinyin 用随包那份）→ 系统里装的。
 * httpx 不要求：ics_plan.py 没有就塞个空模块（只有大模型规划用它）。
 */
async function findPython(blenderPython: string | null): Promise<{ exe: string; args: string[]; env: NodeJS.ProcessEnv } | null> {
  const custom = readConfig().python
  const pylib = pylibDir()
  const key = `${custom ?? ''}|${blenderPython ?? ''}|${pylib ?? ''}`
  if (pythonCache && pythonCache.key === key && Date.now() - pythonCache.at < 10 * 60_000) return pythonCache
  const env = (extra: string[]): NodeJS.ProcessEnv => {
    const paths = [...(pylib ? [pylib] : []), ...extra].filter(Boolean)
    return { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1', ...(paths.length ? { PYTHONPATH: paths.join(delimiter) } : {}) }
  }
  const cands: Array<{ exe: string; args: string[] }> = []
  if (custom) cands.push({ exe: custom, args: [] })
  // Blender 自带的 Python：-s 不读用户 site-packages（那里可能有给别的 Python 版本装的包）
  if (blenderPython) cands.push({ exe: blenderPython, args: ['-s'] })
  const local = join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Python')
  try {
    for (const name of readdirSync(local).sort().reverse()) cands.push({ exe: join(local, name, 'python.exe'), args: [] })
  } catch {
    // 没有
  }
  for (const dir of (process.env.PATH ?? '').split(delimiter)) if (dir && !/WindowsApps/i.test(dir)) cands.push({ exe: join(dir, 'python.exe'), args: [] })
  const seen = new Set<string>()
  for (const c of cands) {
    if (seen.has(c.exe.toLowerCase()) || !isFile(c.exe)) continue
    seen.add(c.exe.toLowerCase())
    const e = env([])
    const run = await runLogged('icecube:python', c.exe, [...c.args, '-c', 'import numpy, pypinyin; print("KB_PY_OK")'], { timeoutMs: 30_000, failOnNonZero: false, spawn: { env: e } })
    if (run.stdout.includes('KB_PY_OK')) {
      pythonCache = { key, exe: c.exe, args: c.args, env: e, at: Date.now() }
      return pythonCache
    }
  }
  return null
}

async function blenderExe(): Promise<string | null> {
  const custom = readConfig().blender
  if (custom && isFile(custom)) return custom
  return findBlender()
}

type Located = {
  blender: string | null
  info: BlenderInfo | null
  target: string | null
  source: string | null
  state: AddonState
  python: { exe: string; args: string[]; env: NodeJS.ProcessEnv } | null
}
async function locate(): Promise<Located> {
  const blender = await blenderExe()
  const info = blender ? await blenderInfo(blender) : null
  const target = info?.extDir ? join(info.extDir, ADDON_ID) : null
  const source = addonSource()
  const python = await findPython(info?.python ?? null)
  return { blender, info, target, source, state: addonState(target, source), python }
}

/** 随插件带的皮肤目录（ice_cube_rig/Assets/skins，Minecraft 64×64 PNG：女生1 / 女生2 / 派大星 / 川建国 / 老黄…） */
const skinDirOf = (addonDir: string | null | undefined): string | null => {
  if (!addonDir) return null
  const dir = join(addonDir, 'Assets', 'skins')
  return isDir(dir) ? dir : null
}

/** 插件自带的皮肤名（不带 .png） */
export function bundledSkins(addonDir: string | null | undefined): string[] {
  const dir = skinDirOf(addonDir)
  if (!dir) return []
  try {
    return readdirSync(dir)
      .filter((f) => /\.png$/i.test(f))
      .map((f) => f.replace(/\.png$/i, ''))
      .sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
  } catch {
    return []
  }
}

/** 皮肤：给的是现成的文件就用它；给的是名字（女生2 / 女生2.png）就到插件自带的皮肤目录里找；都没有 = 空（插件按性别用默认皮肤） */
function resolveSkin(skin: string | undefined, addonDir: string | null | undefined): string {
  const s = (skin ?? '').trim()
  if (!s) return ''
  if (isFile(s)) return s
  const dir = skinDirOf(addonDir)
  if (!dir) return ''
  const name = s.replace(/\.png$/i, '')
  const hit = [join(dir, `${name}.png`), ...bundledSkins(addonDir).filter((n) => n.toLowerCase() === name.toLowerCase()).map((n) => join(dir, `${n}.png`))].find(isFile)
  return hit ?? ''
}

/** 出片用的插件目录：手动指定的 → 这个 Blender 扩展目录里装好的那份 */
function addonDirOf(loc: Located): string | null {
  const custom = readConfig().addonDir
  if (custom && addonUsable(custom)) return real(custom)
  if (loc.target && loc.state !== 'missing' && loc.state !== 'broken') return real(loc.target)
  return null
}

function statusOf(loc: Located): IceCubeStatus {
  const dir = addonDirOf(loc)
  const canInstall = Boolean(loc.blender && loc.target && loc.source && loc.state !== 'linked')
  const miss: string[] = []
  if (!loc.blender) miss.push('没找到 Blender（4.4 以上；到 blender.org 下载装好，或在 icecube.json 里写 blender 路径）')
  if (loc.blender && !dir && !canInstall) {
    miss.push(loc.source ? '问不出 Blender 的扩展目录，插件装不进去' : '没找到 Ice Cube 插件：这一版安装包没带插件，在 Blender「编辑 → 偏好设置 → 扩展」里从磁盘安装 Ice Cube')
  }
  if (!loc.python) miss.push(loc.info?.python ? '规划用的 Python 缺 pypinyin（安装包里应自带；开发版先跑 node packaging/stage-icecube.mjs，或 pip install pypinyin）' : '没找到能用的 Python（3.10+，并装 numpy pypinyin：pip install numpy pypinyin）')
  const sourceVersion = loc.source ? (readStamp(loc.source)?.version ?? manifestVersion(loc.source)) : undefined
  const note =
    loc.state === 'missing' || loc.state === 'broken'
      ? canInstall
        ? '插件还没装进 Blender：第一次出片时自动安装（也可以在设置 → 实验功能里点「安装插件」）'
        : ''
      : loc.state === 'outdated'
        ? 'Blender 里的插件是旧的：下次出片时自动更新'
        : loc.state === 'linked'
          ? 'Blender 里的插件是目录联接（开发用），不自动安装 / 更新'
          : loc.state === 'foreign'
            ? 'Blender 里的插件是另外装的：照用，不自动覆盖（要换成随软件的这一版点「重新安装插件」）'
            : ''
  // 皮肤：装好的那份插件里有就列它的，还没装就列安装来源里的（装上以后就是同一批）
  const skins = bundledSkins(dir).length ? bundledSkins(dir) : bundledSkins(loc.source)
  return {
    ok: miss.length === 0,
    skins,
    blender: loc.blender,
    python: loc.python?.exe ?? null,
    addonDir: dir,
    addonInstalled: loc.state !== 'missing',
    addonState: loc.state,
    addonTarget: loc.target,
    addonSource: loc.source,
    addonVersion: sourceVersion,
    canInstall,
    message: miss.length ? miss.join('；') : [`Blender：${loc.blender}`, `插件：${dir ?? `${loc.target}（待安装）`}`, `Python：${loc.python?.exe}`, note].filter(Boolean).join('；')
  }
}

export async function iceCubeStatus(): Promise<IceCubeStatus> {
  return statusOf(await locate())
}

// ── 一键安装：把随包的插件复制进 Blender 的扩展目录 ───────────────────────

/**
 * 装 / 更新：先复制到扩展目录旁边的临时目录（extensions\.kb-new-ice_cube_rig，不在 Blender 扫描的仓库里），
 * 旧的那份挪到 userData\icecube-backup（只留最近一份），再换上新的；最后后台 Blender 启用插件并存偏好设置
 * （出片时脚本自己也会启用，这一步只是让用户打开 Blender 也能看到它已启用）。
 * force：用户点「重新安装」，连别处装的那份也换掉；目录联接（开发机）始终不动。
 */
async function installAddon(loc: Located, force: boolean): Promise<IceCubeInstallResult> {
  const started = Date.now()
  if (!loc.blender) return { ok: false, message: '没找到 Blender，先装 Blender（4.4 以上）', state: loc.state }
  if (!loc.source) return { ok: false, message: '这一版没带 Ice Cube 插件，装不了', state: loc.state }
  if (!loc.target || !loc.info?.extDir) return { ok: false, message: '问不出 Blender 的扩展目录', state: loc.state }
  if (loc.state === 'linked') return { ok: true, action: 'kept', message: `Blender 里的插件是目录联接（${real(loc.target)}），不动它`, dir: loc.target, state: loc.state }
  const replace = force ? true : loc.state === 'missing' || loc.state === 'broken' || loc.state === 'outdated'
  if (!replace) return { ok: true, action: 'kept', message: loc.state === 'current' ? '插件已是最新' : '插件已装（另外装的那份，没覆盖）', dir: loc.target, state: loc.state }
  const extDir = loc.info.extDir
  const parent = dirname(extDir)
  const tmp = join(parent, `.kb-new-${ADDON_ID}`)
  try {
    mkdirSync(extDir, { recursive: true })
    rmSync(tmp, { recursive: true, force: true })
    copyPluginTree(loc.source, tmp, (p) => !/[\\/]__pycache__([\\/]|$)|\.py[co]$/i.test(p))
    if (!readStamp(tmp)) writeFileSync(join(tmp, 'kb-bundle.json'), JSON.stringify({ id: ADDON_ID, version: manifestVersion(tmp), source: loc.source, hash: null }), 'utf8')
    const existed = loc.state !== 'missing'
    if (existed) {
      const backups = join(userDataRoot(), 'icecube-backup')
      rmSync(backups, { recursive: true, force: true })
      mkdirSync(backups, { recursive: true })
      const old = join(backups, `${ADDON_ID}-${Date.now()}`)
      try {
        renameSync(loc.target, old)
      } catch {
        // 不在同一个盘：复制过去再删
        copyPluginTree(loc.target, old)
        rmSync(loc.target, { recursive: true, force: true })
      }
    }
    renameSync(tmp, loc.target)
    mainLog(CAT, 'info', existed ? '更新 Ice Cube 插件' : '安装 Ice Cube 插件', { from: loc.source, to: loc.target, was: loc.state })
    // 启用 + 存偏好设置（尽力而为）
    const enable = await runLogged(
      'icecube:enable',
      loc.blender,
      [
        '-b',
        '--python-expr',
        [
          'import addon_utils, bpy',
          'name = next((m.__name__ for m in addon_utils.modules(refresh=True) if m.__name__.endswith(".ice_cube_rig")), None)',
          'if name:',
          '    bpy.ops.preferences.addon_enable(module=name)',
          '    bpy.ops.wm.save_userpref()',
          'print("KB_ENABLED", name)'
        ].join('\n')
      ],
      { timeoutMs: 180_000, failOnNonZero: false }
    )
    const enabled = /KB_ENABLED \S*ice_cube_rig/.test(enable.stdout)
    if (!enabled) mainLog(CAT, 'warn', '插件装好了但后台启用没成功（出片时会再启用）', { tail: enable.stdout.slice(-400) })
    pythonCache = null
    return {
      ok: true,
      action: existed ? 'updated' : 'installed',
      message: `${existed ? '已更新' : '已安装'} Ice Cube 插件 ${manifestVersion(loc.target) ?? ''} → ${loc.target}${enabled ? '（已在 Blender 里启用）' : ''}`,
      dir: loc.target,
      state: addonState(loc.target, loc.source),
      ms: Date.now() - started
    }
  } catch (error) {
    rmSync(tmp, { recursive: true, force: true })
    mainError(CAT, '安装 Ice Cube 插件失败', error, { to: loc.target })
    const code = (error as NodeJS.ErrnoException)?.code
    return {
      ok: false,
      message: `安装插件失败：${code === 'EPERM' || code === 'EBUSY' ? '文件被占用，先关掉 Blender 再装' : error instanceof Error ? error.message : String(error)}`,
      state: addonState(loc.target, loc.source)
    }
  }
}

/** 「安装插件」按钮 / AI 工具：和出片排同一个队，免得装到一半有渲染在读插件 */
export function installIceCube(force = false): Promise<IceCubeInstallResult> {
  const run = tail.then(async () => installAddon(await locate(), force))
  tail = run.catch(() => undefined)
  return run
}

// ── 出片 ──────────────────────────────────────────────────────────────

type Job = { cancelled: boolean; child: ChildProcess | null }
const jobs = new Map<string, Job>()
let tail: Promise<unknown> = Promise.resolve()

export function cancelIceCube(id: string): boolean {
  const job = jobs.get(id)
  if (!job) return false
  job.cancelled = true
  if (job.child) killTree(job.child)
  mainLog(CAT, 'info', '取消方块人口播渲染', { id })
  return true
}

const ORIENT_RES: Record<string, [number, number]> = { landscape: [1920, 1080], portrait: [1080, 1920], square: [1080, 1080] }
const hexRgb = (hex: string | undefined, def: number[]): number[] => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? '')
  if (!m) return def
  const n = parseInt(m[1] as string, 16)
  // 插件的颜色是线性空间（界面里按 2.2 伽马换算）
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round((v / 255) ** 2.2 * 1000) / 1000)
}
const frameOk = (p: string): boolean => {
  try {
    const st = statSync(p)
    if (st.size < 200) return false
    const buf = readFileSync(p)
    return buf.subarray(buf.length - 16).includes(Buffer.from('IEND'))
  } catch {
    return false
  }
}
const framePath = (dir: string, f: number): string => join(dir, `${String(f).padStart(5, '0')}.png`)
function firstMissing(dir: string, fs: number, fe: number): number | null {
  for (let f = fs; f <= fe; f += 1) {
    const p = framePath(dir, f)
    if (!frameOk(p)) {
      if (existsSync(p)) rmSync(p, { force: true })
      return f
    }
  }
  return null
}

/**
 * 画面明暗的默认值：插件自己是 Standard 色彩映射 + 450W 主光，浅色皮肤（女生2 的白粉头发）会整片顶成纯白。
 * 试过几组（tmp-audit/ics/look/look_sheet.jpg）：AgX 不顶白但整体发灰褪色；Khronos PBR Neutral 保住粉色、亮部柔和地收住，
 * 灯光收到 0.7 头发和脸都有明暗层次。
 */
const LOOK_VIEW = 'Khronos PBR Neutral'
const LOOK_EXPOSURE = 0
const LOOK_LIGHT = 0.7
const VIEW_TRANSFORMS = ['AgX', 'Filmic', 'Standard', 'Khronos PBR Neutral', 'Filmic Log', 'Raw']

function lookOf(l: IceCubeRenderRequest['look']): { view_transform: string; exposure: number; light: number } {
  const fin = (v: unknown, lo: number, hi: number, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d)
  const vt = VIEW_TRANSFORMS.find((v) => v.toLowerCase() === String(l?.viewTransform ?? '').trim().toLowerCase()) ?? LOOK_VIEW
  return { view_transform: vt, exposure: fin(l?.exposure, -3, 3, LOOK_EXPOSURE), light: fin(l?.light, 0.2, 2, LOOK_LIGHT) }
}

export function renderIceCube(req: IceCubeRenderRequest, onProgress: (p: IceCubeProgress) => void): Promise<IceCubeRenderResult> {
  const run = tail.then(() => doRender(req, onProgress))
  tail = run.catch(() => undefined)
  return run
}

async function doRender(req: IceCubeRenderRequest, onProgress: (p: IceCubeProgress) => void): Promise<IceCubeRenderResult> {
  const started = Date.now()
  const job: Job = { cancelled: false, child: null }
  jobs.set(req.id, job)
  const say = (phase: IceCubeProgress['phase'], percent: number, message: string): void => onProgress({ id: req.id, phase, percent, message })
  const fail = (message: string, extra: Partial<IceCubeRenderResult> = {}): IceCubeRenderResult => {
    say('error', 1, message)
    mainCount('icecube.failed')
    return { ok: false, message, ms: Date.now() - started, ...extra }
  }
  const cancelled = (): IceCubeRenderResult => ({ ok: false, cancelled: true, message: '已取消', ms: Date.now() - started })
  const work = tempStampDir('kb-icecube')
  try {
    say('prepare', 0.01, '检查 Blender / 插件 / Python…')
    let loc = await locate()
    // 插件没装 / 是旧的：用随包的那份自动装进 Blender（另外装的、目录联接的不动）
    if (loc.state === 'missing' || loc.state === 'broken' || loc.state === 'outdated') {
      if (statusOf(loc).canInstall) {
        say('prepare', 0.02, loc.state === 'outdated' ? '更新 Blender 里的 Ice Cube 插件…' : '第一次用：把 Ice Cube 插件装进 Blender…')
        const ins = await installAddon(loc, false)
        if (!ins.ok && loc.state !== 'outdated') return fail(ins.message)
        if (job.cancelled) return cancelled()
        loc = await locate()
      }
    }
    const st = statusOf(loc)
    if (!st.ok || !st.blender || !loc.python || !st.addonDir) return fail(st.message)
    const py = loc.python
    if (!isFile(req.audioPath)) return fail(`配音文件不在了：${req.audioPath}`)
    if (!req.words?.length) return fail('没有词级时间（转写结果是空的）')
    const fps = Math.max(12, Math.min(60, Math.round(req.fps ?? 30)))
    const orientation = req.orientation ?? 'landscape'
    const resolution = (req.resolution ?? ORIENT_RES[orientation] ?? [1920, 1080]).map((v) => Math.max(64, Math.round(v / 2) * 2)) as [number, number]
    // 1. 配音 → 48k 16bit 单声道 WAV
    const wav = join(work, 'voice.wav')
    await runFfmpeg(['-y', '-hide_banner', '-loglevel', 'error', '-i', req.audioPath, '-ac', '1', '-ar', '48000', '-sample_fmt', 's16', wav], undefined, { icecube: req.id })
    if (job.cancelled) return cancelled()
    // 2. 表演规划（系统 Python + 插件的 studio_gui 代码）
    say('plan', 0.05, '插件规划表演：表情、手势、口型、运镜…')
    writeFileSync(join(work, 'ics_plan.py'), PLAN_SCRIPT, 'utf8')
    writeFileSync(join(work, 'ics_scene.py'), SCENE_SCRIPT, 'utf8')
    const planJob = {
      addon_dir: st.addonDir,
      work_dir: join(work, 'proj'),
      audio_wav: wav,
      text: req.text,
      words: req.words,
      fps,
      orientation,
      resolution,
      gender: req.gender ?? 'female',
      posture: req.posture ?? 'stand',
      camera: req.camera ?? 'fixed',
      shot: req.shot ?? '',
      framing: req.framing ?? {},
      // 插件默认口型是夸张卡通的大嘴，口播默认收到 0.55（2026-11 对比渲染定的：开口约减半、嘴角不再拉到脸边）
      mouth_scale: Math.max(0.2, Math.min(1.5, Number.isFinite(req.mouthScale) ? (req.mouthScale as number) : 0.55)),
      seed: req.seed ?? 7
    }
    writeFileSync(join(work, 'plan.json'), JSON.stringify(planJob), 'utf8')
    const plan = await runLogged('icecube:plan', py.exe, [...py.args, 'ics_plan.py', 'plan.json'], {
      timeoutMs: 5 * 60_000,
      spawn: { cwd: work, env: py.env },
      failOnNonZero: false,
      onChild: (c) => (job.child = c),
      cancelled: () => job.cancelled
    })
    if (job.cancelled) return cancelled()
    const planLine = plan.stdout.split(/\r?\n/).find((l) => l.startsWith('ICS_PLAN_OK '))
    if (!planLine) return fail(`表演规划失败：${(plan.stdout + plan.stderr).split(/\r?\n/).filter(Boolean).slice(-4).join(' · ').slice(0, 400)}`)
    const planInfo = JSON.parse(planLine.slice('ICS_PLAN_OK '.length)) as { duration: number; frames: number; emotion?: string; gestures?: string[]; shots?: number }
    const fe = Math.max(2, planInfo.frames)
    // 3. 后台 Blender 搭场景
    say('scene', 0.1, 'Blender 搭场景、写表演和运镜…')
    const frames = join(work, 'frames')
    mkdirSync(frames, { recursive: true })
    const blend = join(work, 'render.blend')
    const sceneJob = {
      scene: {
        mode: 'single',
        orientation,
        background: { type: 'gradient', color: hexRgb(req.bgColor, [0.22, 0.28, 0.38]), color2: hexRgb(req.bgColor2, [0.05, 0.06, 0.09]), image: '' },
        lighting: 'studio',
        floor: !req.transparent,
        floor_style: 'tiles',
        isolate: true,
        posture: req.posture ?? 'stand',
        seat: 'stool',
        desk: false,
        spacing: 1.6,
        facing_angle: 28,
        fps,
        resolution,
        characters: [{ id: 'A', name: '主播', skin: resolveSkin(req.skin, st.addonDir), arm_type: (req.gender ?? 'female') === 'female' ? '2' : '1', variant: 'default', gender: req.gender ?? 'female' }]
      },
      look: lookOf(req.look),
      timeline: join(work, 'proj', 'timeline.json'),
      camera: join(work, 'proj', 'camera.json'),
      render: {
        fps,
        resolution,
        percentage: 100,
        engine: req.engine || 'BLENDER_EEVEE',
        samples: Math.max(1, Math.min(4096, Math.round(req.samples ?? 32))),
        cycles_device: 'OPTIX',
        transparent: Boolean(req.transparent),
        frame_start: 1,
        frame_end: fe,
        output: join(frames, '#####')
      },
      blend
    }
    writeFileSync(join(work, 'scene.json'), JSON.stringify(sceneJob), 'utf8')
    const scene = await runLogged('icecube:scene', st.blender, ['-b', '--python', 'ics_scene.py', '--', 'scene.json'], {
      timeoutMs: STEP_TIMEOUT_MS,
      slowMs: 60_000,
      spawn: { cwd: work },
      failOnNonZero: false,
      onChild: (c) => (job.child = c),
      cancelled: () => job.cancelled
    })
    if (job.cancelled) return cancelled()
    if (!scene.stdout.includes('ICS_SCENE_OK') || !isFile(blend)) {
      const why = scene.stdout.split(/\r?\n/).find((l) => l.startsWith('ICS_SCENE_FAIL')) ?? scene.stdout.split(/\r?\n/).filter(Boolean).slice(-3).join(' · ')
      return fail(`Blender 搭场景失败：${why.slice(0, 400)}`)
    }
    // 4. 分段渲染 PNG（崩了从缺的那帧续，连续 3 次没新帧就停）
    const worker = join(st.addonDir, 'Studio', 'render_worker.py')
    const cfg = JSON.stringify({ engine: req.engine || 'BLENDER_EEVEE', cycles_device: 'OPTIX' })
    const total = fe
    let failures = 0
    let done = 0
    say('render', 0.12, `渲染 0/${total} 帧…`)
    for (; ;) {
      if (job.cancelled) return cancelled()
      const start = firstMissing(frames, 1, fe)
      if (start === null) break
      const end = Math.min(fe, start + CHUNK - 1)
      const before = readdirSync(frames).filter((f) => f.endsWith('.png')).length
      done = before
      let buf = ''
      /** 最后几行输出：Blender 出错多半写在 stdout（stderr 是空的），失败时拿它说原因（2026-11-15 只报了「退出码 1：」） */
      const lastLines: string[] = []
      const r = await runLogged('icecube:render', st.blender, ['-b', '-y', blend, '--python', worker, '-o', join(frames, '#####'), '-F', 'PNG', '-x', '1', '-s', String(start), '-e', String(end), '-a', '--', cfg], {
        timeoutMs: STEP_TIMEOUT_MS * 3,
        slowMs: 120_000,
        captureStdout: false,
        failOnNonZero: false,
        onChild: (c) => (job.child = c),
        cancelled: () => job.cancelled,
        onStdout: (chunk) => {
          buf += chunk.toString('utf8')
          const lines = buf.split(/\r?\n/)
          buf = lines.pop() ?? ''
          for (const line of lines) {
            if (line.trim()) {
              lastLines.push(line.trim())
              if (lastLines.length > 6) lastLines.shift()
            }
            if (line.includes('Saved:')) {
              done = Math.min(total, done + 1)
              say('render', 0.12 + 0.83 * (done / total), `渲染 ${done}/${total} 帧`)
            } else if (line.startsWith('ICS_RENDER_ERROR')) mainLog(CAT, 'warn', line)
          }
        }
      })
      if (job.cancelled) return cancelled()
      const after = readdirSync(frames).filter((f) => f.endsWith('.png')).length
      if (r.code !== 0 && after <= before) {
        failures += 1
        if (r.code === 4) return fail('渲染进程找不到 Ice Cube 插件（Blender 扩展里没有 ice_cube_rig）')
        if (r.code === 3) return fail('Cycles 没有可用的 GPU：换 engine BLENDER_EEVEE')
        if (buf.trim()) lastLines.push(buf.trim())
        const why = r.stderr.split(/\r?\n/).filter(Boolean).slice(-2).join(' · ') || lastLines.slice(-3).join(' · ')
        mainLog(CAT, 'warn', 'Blender 渲染段失败', { code: r.code, 起始帧: start, 第几次: failures, 输出: why.slice(0, 600), blend在: isFile(blend), 已有帧: after })
        if (failures >= 3) {
          // 工作目录被删了（清理缓存、系统清临时文件）：.blend 都不在了，换个说法，别让人以为是音频 / 插件的问题
          const gone = !isFile(blend) ? '任务目录里的 render.blend 不见了（临时目录被清理过？）。' : ''
          return fail(`Blender 渲染连续失败（退出码 ${r.code}）：${gone}${why.slice(0, 300) || '没有输出'}`)
        }
      } else failures = 0
    }
    // 5. 合成 MP4
    say('encode', 0.96, req.transparent ? '合成透明 WebM…' : '合成 MP4…')
    const encoders = await ffmpegEncoderList().catch(() => '')
    const nvenc = /h264_nvenc/.test(encoders)
    // 透明：VP9 + yuva420p 的 WebM（和抠像产物同一种，素材库认得出带透明）；不透明：MP4（有 NVENC 用 NVENC）
    const alpha = Boolean(req.transparent)
    const vcodec = alpha
      ? ['-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-auto-alt-ref', '0', '-b:v', '0', '-crf', '28', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '4']
      : nvenc
        ? ['-c:v', 'h264_nvenc', '-preset', 'p5', '-rc', 'vbr', '-cq', '19', '-b:v', '0', '-pix_fmt', 'yuv420p']
        : ['-c:v', /libx264/.test(encoders) ? 'libx264' : 'libopenh264', '-b:v', '8M', '-pix_fmt', 'yuv420p']
    const name = (req.name || `方块人口播-${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')}`).replace(/[\\/:*?"<>|]+/g, '_').slice(0, 60)
    const out = join(work, `${name}.${alpha ? 'webm' : 'mp4'}`)
    await runFfmpeg(['-y', '-hide_banner', '-loglevel', 'error', '-framerate', String(fps), '-start_number', '1', '-i', join(frames, '%05d.png'), '-i', wav, ...vcodec, '-c:a', alpha ? 'libopus' : 'aac', '-b:a', '192k', '-shortest', ...(alpha ? [] : ['-movflags', '+faststart']), out], undefined, { icecube: req.id })
    if (!isFile(out)) return fail('视频没合成出来')
    const adopted = await adoptResultPaths({ ok: true, path: out }, 'aiVideo')
    say('done', 1, '完成')
    mainCount('icecube.ok')
    mainLog(CAT, 'info', '方块人口播出片', { path: adopted.path, frames: total, ms: Date.now() - started })
    return {
      ok: true,
      message: `出片完成：${total} 帧，${planInfo.duration.toFixed(1)} 秒`,
      path: adopted.path,
      durationSec: planInfo.duration,
      frames: total,
      plan: { 情绪: planInfo.emotion, 手势: planInfo.gestures, 镜头数: planInfo.shots },
      ms: Date.now() - started
    }
  } catch (error) {
    mainError(CAT, '方块人口播出片异常', error, { id: req.id })
    return job.cancelled ? cancelled() : fail(`出片失败：${error instanceof Error ? error.message : String(error)}`)
  } finally {
    jobs.delete(req.id)
    try {
      rmSync(work, { recursive: true, force: true, maxRetries: 3 })
    } catch {
      // 兜底清理交给 sweepTempWork
    }
  }
}
