/**
 * 实验功能「Blender 角色唱歌」：接剪辑高手9527 自己的 Blender 插件「角色主播」（kb_character_host），
 * 让 Rigify 角色（默认 工作区下的 blender插件2\角色主播\Main\Main.blend 里那位）站在舞台上唱一首歌：
 * 口型和表情跟着歌词、手和腰跟着节奏、相机环绕拍、头和眼睛跟着相机。
 *
 * 一次出片（一个任务目录 kb-singer-<时间戳>，做完删）：
 * 1. FFmpeg 把歌转成 48k 立体声 WAV（合成成片的音轨）；
 * 2. 后台 Blender 打开角色文件跑插件的 app_runner.py：按方案生成「唱歌」动作、环绕相机、舞台 → 存一份渲染用 .blend（原角色文件不动）；
 * 3. 分段 `blender -b render.blend -a` 出 PNG 序列（崩了从缺的那帧续）；
 * 4. FFmpeg 合成 MP4（歌唱完留的尾奏淡出），进工程缓存「AI视频」。
 *
 * 插件随安装包带着（resources\kbhost\kb_character_host，见 packaging/stage-kbhost.mjs）；出片直接用随包那份的代码，
 * 不依赖 Blender 里装没装。另外第一次用时把它装进 Blender 的扩展目录，用户打开 Blender 就能在侧边栏「角色主播」里用。
 * Blender 用 3D合成那套 findBlender；角色文件、Blender 都能在 userData/blender-singer.json 里手动指定。
 */
import { app } from 'electron'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { copyPluginTree } from './copyPluginTree'
import { dirname, join } from 'node:path'
import type { ChildProcess } from 'node:child_process'
import type {
  BlenderSingerConfig,
  BlenderSingerInstallResult,
  BlenderSingerPlan,
  BlenderSingerPrepareResult,
  BlenderSingerProgress,
  BlenderSingerRenderRequest,
  BlenderSingerRenderResult,
  BlenderSingerStatus
} from '../shared/blenderSinger'
import { findBlender } from './blenderService'
import { ffmpegEncoderList, runFfmpeg } from './ffmpeg'
import { mainCount, mainError, mainLog } from './fileLog'
import { resolveLibRoot } from './localRuntime'
import { tempStampDir, userDataRoot } from './paths'
import { killTree, runLogged } from './runLog'
import { adoptResultPaths } from './storage'

const CAT = 'blenderSinger'
const ADDON_ID = 'kb_character_host'
const CHUNK = 240
const STEP_TIMEOUT_MS = 20 * 60_000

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
const real = (p: string): string => {
  try {
    return realpathSync(p)
  } catch {
    return p
  }
}

function configFile(): string {
  return join(userDataRoot(), 'blender-singer.json')
}
function readConfig(): BlenderSingerConfig {
  try {
    return JSON.parse(readFileSync(configFile(), 'utf8')) as BlenderSingerConfig
  } catch {
    return {}
  }
}
export function setBlenderSingerConfig(next: BlenderSingerConfig): BlenderSingerConfig {
  const merged = { ...readConfig(), ...next }
  for (const k of Object.keys(merged) as Array<keyof BlenderSingerConfig>) if (!merged[k]) delete merged[k]
  writeFileSync(configFile(), JSON.stringify(merged, null, 2), 'utf8')
  return merged
}

/** 开发工作区根目录（库的上两级） */
function devRoot(): string | null {
  try {
    return join(dirname(resolveLibRoot()), '扩展组件')
  } catch {
    return null
  }
}

const addonUsable = (dir: string): boolean => isFile(join(dir, 'blender_manifest.toml')) && isFile(join(dir, 'app_runner.py')) && isFile(join(dir, 'core', 'perform.py'))

/** 插件代码：KB_OPEN_SINGER_SRC → 随包那份（resources\kbhost）→ 开发机上的 工作区下的 blender插件2\kb_character_host */
function addonSource(): string | null {
  const bundle = app.isPackaged ? join(process.resourcesPath, 'kbhost', ADDON_ID) : join(app.getAppPath(), 'out', 'kbhost', ADDON_ID)
  const list = [process.env.KB_OPEN_SINGER_SRC?.trim(), bundle]
  const dev = devRoot()
  if (dev) list.push(join(dev, 'kbhost', ADDON_ID))
  return list.find((dir): dir is string => Boolean(dir) && addonUsable(dir as string)) ?? null
}

/** 角色文件：手动指定的 → 开发机上的 Main.blend */
function characterBlend(override?: string): string | null {
  const list = [override?.trim(), readConfig().blend]
  const dev = devRoot()
  if (dev) list.push(join(dev, 'kbhost', '角色主播', 'Main', 'Main.blend'))
  return list.find((p): p is string => Boolean(p) && isFile(p as string)) ?? null
}

async function blenderExe(): Promise<string | null> {
  const custom = readConfig().blender
  if (custom && isFile(custom)) return custom
  return findBlender()
}

// ── Blender 扩展目录（装插件给用户在 Blender 里用）──────────────────────

const extDirCache = new Map<string, string>()
async function extensionsDir(exe: string): Promise<string | null> {
  const hit = extDirCache.get(exe)
  if (hit) return hit
  const r = await runLogged(`${CAT}:extDir`, exe, ['-b', '--factory-startup', '--python-expr', "import bpy;print('KB_EXT', bpy.utils.user_resource('EXTENSIONS', path='user_default'))"], {
    timeoutMs: 120_000,
    failOnNonZero: false
  })
  const line = r.stdout.split(/\r?\n/).find((l) => l.startsWith('KB_EXT '))
  if (!line) return null
  const dir = line.slice('KB_EXT '.length).trim()
  extDirCache.set(exe, dir)
  return dir
}

type Stamp = { version?: string; hash?: string }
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
/** 没有 kb-bundle.json（开发机上直接用源码目录）时现算一个内容指纹：只看 .py 和 manifest */
function contentHash(dir: string): string {
  const hash = createHash('sha1')
  const walk = (d: string, rel: string): void => {
    for (const name of readdirSync(d).sort()) {
      if (name === '__pycache__' || name === 'kb-bundle.json') continue
      const p = join(d, name)
      if (isDir(p)) walk(p, `${rel}${name}/`)
      else if (/\.(py|toml|json|txt)$/i.test(name)) {
        hash.update(rel + name)
        hash.update(readFileSync(p))
      }
    }
  }
  try {
    walk(dir, '')
  } catch {
    return ''
  }
  return hash.digest('hex')
}
const hashOf = (dir: string): string => readStamp(dir)?.hash || contentHash(dir)

type AddonState = BlenderSingerStatus['addonState']
function addonState(target: string | null, source: string | null): AddonState {
  if (!target) return 'missing'
  let st
  try {
    st = lstatSync(target)
  } catch {
    return 'missing'
  }
  if (st.isSymbolicLink()) return 'linked'
  if (!addonUsable(target)) return 'missing'
  const mine = readStamp(target)
  if (!mine) return 'foreign'
  return source && mine.hash !== hashOf(source) ? 'outdated' : 'current'
}

type Located = { blender: string | null; target: string | null; source: string | null; state: AddonState; blend: string | null }
async function locate(blendOverride?: string): Promise<Located> {
  const blender = await blenderExe()
  const ext = blender ? await extensionsDir(blender) : null
  const target = ext ? join(ext, ADDON_ID) : null
  const source = addonSource()
  return { blender, target, source, state: addonState(target, source), blend: characterBlend(blendOverride) }
}

function statusOf(loc: Located): BlenderSingerStatus {
  const miss: string[] = []
  if (!loc.blender) miss.push('没找到 Blender（4.2 以上，推荐 5.x；到 blender.org 下载装好，或在 blender-singer.json 里写 blender 路径）')
  if (!loc.source) miss.push('没找到「角色主播」插件（这一版安装包没带）')
  if (!loc.blend) miss.push('没找到角色文件（Main.blend）：在 blender-singer.json 里写 blend 路径，或调用时传 blend')
  const canInstall = Boolean(loc.blender && loc.target && loc.source && loc.state !== 'linked')
  return {
    ok: miss.length === 0,
    blender: loc.blender,
    blend: loc.blend,
    addonSource: loc.source,
    addonTarget: loc.target,
    addonState: loc.state,
    addonVersion: loc.source ? manifestVersion(loc.source) : undefined,
    canInstall,
    message: miss.length
      ? miss.join('；')
      : [`Blender：${loc.blender}`, `角色：${loc.blend}`, loc.state === 'current' || loc.state === 'linked' ? 'Blender 里的插件已装好' : '插件会在第一次出片时装进 Blender（侧边栏「角色主播」）'].join('；')
  }
}

export async function blenderSingerStatus(blend?: string): Promise<BlenderSingerStatus> {
  return statusOf(await locate(blend))
}

/** 把随软件的插件复制进 Blender 的扩展目录并启用（旧的挪到 userData\blender-singer-backup） */
async function installAddon(loc: Located, force: boolean): Promise<BlenderSingerInstallResult> {
  if (!loc.blender) return { ok: false, message: '没找到 Blender', state: loc.state }
  if (!loc.source) return { ok: false, message: '这一版没带「角色主播」插件', state: loc.state }
  if (!loc.target) return { ok: false, message: '问不出 Blender 的扩展目录', state: loc.state }
  if (loc.state === 'linked') return { ok: true, action: 'kept', message: `Blender 里的插件是目录联接（${real(loc.target)}），不动它`, dir: loc.target, state: loc.state }
  const replace = force || loc.state === 'missing' || loc.state === 'outdated'
  if (!replace) return { ok: true, action: 'kept', message: loc.state === 'current' ? '插件已是最新' : '插件已装（另外装的那份，没覆盖）', dir: loc.target, state: loc.state }
  const parent = dirname(dirname(loc.target))
  const tmp = join(parent, `.kb-new-${ADDON_ID}`)
  try {
    mkdirSync(dirname(loc.target), { recursive: true })
    rmSync(tmp, { recursive: true, force: true })
    copyPluginTree(loc.source, tmp, (p) => !/[\\/]__pycache__([\\/]|$)|\.py[co]$/i.test(p))
    if (!readStamp(tmp)) writeFileSync(join(tmp, 'kb-bundle.json'), JSON.stringify({ id: ADDON_ID, version: manifestVersion(tmp), hash: hashOf(loc.source) }), 'utf8')
    const existed = existsSync(loc.target)
    if (existed) {
      const backups = join(userDataRoot(), 'blender-singer-backup')
      rmSync(backups, { recursive: true, force: true })
      mkdirSync(backups, { recursive: true })
      const old = join(backups, `${ADDON_ID}-${Date.now()}`)
      try {
        renameSync(loc.target, old)
      } catch {
        copyPluginTree(loc.target, old)
        rmSync(loc.target, { recursive: true, force: true })
      }
    }
    renameSync(tmp, loc.target)
    const enable = await runLogged(
      `${CAT}:enable`,
      loc.blender,
      [
        '-b',
        '--python-expr',
        [
          'import addon_utils, bpy',
          `name = next((m.__name__ for m in addon_utils.modules(refresh=True) if m.__name__.endswith(".${ADDON_ID}")), None)`,
          'if name:',
          '    bpy.ops.preferences.addon_enable(module=name)',
          '    bpy.ops.wm.save_userpref()',
          'print("KB_ENABLED", name)'
        ].join('\n')
      ],
      { timeoutMs: 180_000, failOnNonZero: false }
    )
    const enabled = new RegExp(`KB_ENABLED \\S*${ADDON_ID}`).test(enable.stdout)
    mainLog(CAT, 'info', existed ? '更新角色主播插件' : '安装角色主播插件', { to: loc.target, enabled })
    return {
      ok: true,
      action: existed ? 'updated' : 'installed',
      message: `${existed ? '已更新' : '已安装'}「角色主播」插件 → ${loc.target}${enabled ? '（已在 Blender 里启用，3D 视图侧边栏「角色主播」）' : ''}`,
      dir: loc.target,
      state: addonState(loc.target, loc.source)
    }
  } catch (error) {
    rmSync(tmp, { recursive: true, force: true })
    mainError(CAT, '安装角色主播插件失败', error, { to: loc.target })
    const code = (error as NodeJS.ErrnoException)?.code
    return {
      ok: false,
      message: `安装插件失败：${code === 'EPERM' || code === 'EBUSY' ? '文件被占用，先关掉 Blender 再装' : error instanceof Error ? error.message : String(error)}`,
      state: addonState(loc.target, loc.source)
    }
  }
}

let tail: Promise<unknown> = Promise.resolve()
export function installBlenderSinger(force = false): Promise<BlenderSingerInstallResult> {
  const run = tail.then(async () => installAddon(await locate(), force))
  tail = run.catch(() => undefined)
  return run
}

// ── 方案、歌曲预处理（给 Blender 里的插件用，所以放在设置目录、不删）────────────

function singerDir(sub: string): string {
  const dir = join(userDataRoot(), 'blender-singer', sub)
  mkdirSync(dir, { recursive: true })
  return dir
}

/** 歌 → 16 kHz 单声道 WAV（插件读响度）。同一首歌只转一次 */
export async function prepareBlenderSingerAudio(audioPath: string): Promise<BlenderSingerPrepareResult> {
  if (!audioPath || !isFile(audioPath)) return { ok: false, message: `歌曲文件不在：${audioPath}` }
  const st = statSync(audioPath)
  const key = createHash('sha1').update(`${audioPath}|${st.size}|${st.mtimeMs}`).digest('hex').slice(0, 16)
  const wav = join(singerDir('audio'), `song-${key}.wav`)
  if (!isFile(wav)) {
    try {
      await runFfmpeg(['-y', '-hide_banner', '-loglevel', 'error', '-i', audioPath, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wav], undefined, { 用途: 'Blender 唱歌：歌曲转 16k' })
    } catch (error) {
      return { ok: false, message: `歌曲转码失败：${error instanceof Error ? error.message : String(error)}` }
    }
  }
  const bytes = statSync(wav).size
  return { ok: true, message: '好了', wav, durationSec: Math.max(0, (bytes - 44) / 32000) }
}

/** 方案存一份 JSON（插件「导入方案」、出片都从文件读），返回路径 */
export function saveBlenderSingerPlan(plan: BlenderSingerPlan): string {
  const name = `${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')}-${(plan.title || 'song').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 30)}.json`
  const p = join(singerDir('plans'), name)
  writeFileSync(p, JSON.stringify(plan, null, 2), 'utf8')
  return p
}

// ── 出片 ──────────────────────────────────────────────────────────────

type Job = { cancelled: boolean; child: ChildProcess | null }
const jobs = new Map<string, Job>()

export function cancelBlenderSinger(id: string): boolean {
  const job = jobs.get(id)
  if (!job) return false
  job.cancelled = true
  if (job.child) killTree(job.child)
  mainLog(CAT, 'info', '取消 Blender 唱歌渲染', { id })
  return true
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

export function renderBlenderSinger(req: BlenderSingerRenderRequest, onProgress: (p: BlenderSingerProgress) => void): Promise<BlenderSingerRenderResult> {
  const run = tail.then(() => doRender(req, onProgress))
  tail = run.catch(() => undefined)
  return run
}

async function doRender(req: BlenderSingerRenderRequest, onProgress: (p: BlenderSingerProgress) => void): Promise<BlenderSingerRenderResult> {
  const started = Date.now()
  const job: Job = { cancelled: false, child: null }
  jobs.set(req.id, job)
  const say = (phase: BlenderSingerProgress['phase'], percent: number, message: string): void => onProgress({ id: req.id, phase, percent, message })
  const fail = (message: string): BlenderSingerRenderResult => {
    say('error', 1, message)
    mainCount('blenderSinger.failed')
    return { ok: false, message, ms: Date.now() - started }
  }
  const cancelled = (): BlenderSingerRenderResult => ({ ok: false, cancelled: true, message: '已取消', ms: Date.now() - started })
  const work = tempStampDir('kb-singer')
  try {
    say('prepare', 0.01, '检查 Blender / 角色文件 / 插件…')
    const loc = await locate(req.blend)
    const st = statusOf(loc)
    if (!st.ok || !loc.blender || !loc.source || !loc.blend) return fail(st.message)
    // 顺手装进 Blender（给用户在 Blender 里用；装不上不影响出片，出片用的是随包那份代码）
    if (loc.state === 'missing' || loc.state === 'outdated') {
      say('prepare', 0.02, loc.state === 'outdated' ? '更新 Blender 里的「角色主播」插件…' : '把「角色主播」插件装进 Blender…')
      const ins = await installAddon(loc, false)
      if (!ins.ok) mainLog(CAT, 'warn', '插件没装进 Blender（不影响出片）', { message: ins.message })
    }
    if (job.cancelled) return cancelled()
    const plan = req.plan
    if (!plan?.audio || !isFile(plan.audio)) return fail(`歌曲文件不在了：${plan?.audio ?? '（方案里没有）'}`)
    const fps = Math.max(12, Math.min(60, Math.round(plan.fps || 24)))
    const duration = Math.max(1, plan.duration || 0)
    // 1. 歌 → 48k 立体声 WAV（成片音轨）
    const wav = join(work, 'song.wav')
    await runFfmpeg(['-y', '-hide_banner', '-loglevel', 'error', '-i', plan.audio, '-vn', '-ac', '2', '-ar', '48000', '-c:a', 'pcm_s16le', wav], undefined, { 用途: 'Blender 唱歌：成片音轨' })
    if (job.cancelled) return cancelled()
    // 2. 后台 Blender：按方案生成表演、存渲染用 .blend
    say('scene', 0.04, 'Blender 生成表演：口型、表情、律动、手势、环绕运镜…')
    const blend = join(work, 'render.blend')
    const jobFile = join(work, 'job.json')
    writeFileSync(jobFile, JSON.stringify({ plan: { ...plan, fps, duration }, blend }), 'utf8')
    const runner = join(loc.source, 'app_runner.py')
    const scene = await runLogged(`${CAT}:scene`, loc.blender, ['-b', loc.blend, '--python', runner, '--', jobFile], {
      timeoutMs: STEP_TIMEOUT_MS,
      slowMs: 60_000,
      spawn: { cwd: work },
      failOnNonZero: false,
      onChild: (c) => (job.child = c),
      cancelled: () => job.cancelled
    })
    if (job.cancelled) return cancelled()
    const okLine = scene.stdout.split(/\r?\n/).find((l) => l.startsWith('KBH_BUILD_OK '))
    if (!okLine || !isFile(blend)) {
      const why = scene.stdout.split(/\r?\n/).find((l) => l.startsWith('KBH_BUILD_FAIL')) ?? scene.stdout.split(/\r?\n/).filter(Boolean).slice(-3).join(' · ')
      return fail(`Blender 生成表演失败：${why.slice(0, 400)}`)
    }
    let summary: Record<string, unknown> = {}
    try {
      summary = JSON.parse(okLine.slice('KBH_BUILD_OK '.length)) as Record<string, unknown>
    } catch {
      // 摘要坏了不影响出片
    }
    const fe = Math.max(2, Number(summary.frames) || Math.round(duration * fps) + 1)
    // 3. 分段渲染 PNG
    const frames = join(work, 'frames')
    mkdirSync(frames, { recursive: true })
    let failures = 0
    let done = 0
    say('render', 0.06, `渲染 0/${fe} 帧…`)
    for (;;) {
      if (job.cancelled) return cancelled()
      const start = firstMissing(frames, 1, fe)
      if (start === null) break
      const end = Math.min(fe, start + CHUNK - 1)
      const before = readdirSync(frames).filter((f) => f.endsWith('.png')).length
      done = before
      let buf = ''
      const lastLines: string[] = []
      const r = await runLogged(`${CAT}:render`, loc.blender, ['-b', blend, '-o', join(frames, '#####'), '-F', 'PNG', '-x', '1', '-s', String(start), '-e', String(end), '-a'], {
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
              done = Math.min(fe, done + 1)
              say('render', 0.06 + 0.88 * (done / fe), `渲染 ${done}/${fe} 帧`)
            }
          }
        }
      })
      if (job.cancelled) return cancelled()
      const after = readdirSync(frames).filter((f) => f.endsWith('.png')).length
      if (r.code !== 0 && after <= before) {
        failures += 1
        if (buf.trim()) lastLines.push(buf.trim())
        const why = r.stderr.split(/\r?\n/).filter(Boolean).slice(-2).join(' · ') || lastLines.slice(-3).join(' · ')
        mainLog(CAT, 'warn', 'Blender 渲染段失败', { code: r.code, 起始帧: start, 第几次: failures, 输出: why.slice(0, 600) })
        if (failures >= 3) return fail(`Blender 渲染连续失败（退出码 ${r.code}）：${why.slice(0, 300) || '没有输出'}`)
      } else failures = 0
    }
    // 4. 合成 MP4：画面 + 歌（截到成片时长，最后 1.5 秒淡出）
    say('encode', 0.96, '合成 MP4…')
    const encoders = await ffmpegEncoderList().catch(() => '')
    const nvenc = /h264_nvenc/.test(encoders)
    const vcodec = nvenc
      ? ['-c:v', 'h264_nvenc', '-preset', 'p5', '-rc', 'vbr', '-cq', '19', '-b:v', '0', '-pix_fmt', 'yuv420p']
      : ['-c:v', /libx264/.test(encoders) ? 'libx264' : 'libopenh264', '-b:v', '10M', '-pix_fmt', 'yuv420p']
    const videoSec = (fe - 1) / fps
    const fadeAt = Math.max(0, videoSec - 1.5)
    const name = (req.name || plan.title || `角色唱歌-${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')}`).replace(/[\\/:*?"<>|]+/g, '_').slice(0, 60)
    const out = join(work, `${name}.mp4`)
    await runFfmpeg(
      [
        '-y', '-hide_banner', '-loglevel', 'error',
        '-framerate', String(fps), '-start_number', '1', '-i', join(frames, '%05d.png'),
        '-i', wav,
        ...vcodec,
        '-af', `afade=t=out:st=${fadeAt.toFixed(2)}:d=1.5`,
        '-c:a', 'aac', '-b:a', '256k',
        '-t', videoSec.toFixed(3),
        '-movflags', '+faststart',
        out
      ],
      undefined,
      { 用途: 'Blender 唱歌：合成 MP4', id: req.id }
    )
    if (!isFile(out)) return fail('视频没合成出来')
    const adopted = await adoptResultPaths({ ok: true, path: out }, 'aiVideo')
    say('done', 1, '完成')
    mainCount('blenderSinger.ok')
    mainLog(CAT, 'info', 'Blender 角色唱歌出片', { path: adopted.path, frames: fe, ms: Date.now() - started })
    return {
      ok: true,
      message: `出片完成：${fe} 帧，${videoSec.toFixed(1)} 秒`,
      path: adopted.path,
      durationSec: videoSec,
      frames: fe,
      summary,
      ms: Date.now() - started
    }
  } catch (error) {
    mainError(CAT, 'Blender 唱歌出片异常', error, { id: req.id })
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
