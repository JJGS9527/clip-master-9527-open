/**
 * MotionGit .motion 模板宿主（https://motiongit.com/spec）。
 *
 * .motion 是 ZIP + JSON 清单 + 一个 HTML/JS 动画工程，运行方式由模板自己声明（film-kit/1、html-canvas/1、
 * native-python-node/1、adu-authored-unit/1…），没有统一的动画库。所以这里不自己实现渲染，而是给模板准备它声明的环境、
 * 照它自己的入口执行（和 Claude / Codex 用这些模板的方式一样）：
 *
 * - 个人包（官网下载，personal-download-v1）：全部操作交给随包官方助手 assistant/motion.mjs（验签、只读解开核心、
 *   按运行方式执行）。默认 --offline；加密核心第一次解锁、setup 装依赖要联网，由调用方显式 allowNetwork；
 * - 作者包（根目录 motion.json 写着 runtime.entry）：整包解开，入口是 .mjs 用 Node 跑，.py 用本机 Python 跑。
 *
 * 环境（2026-11-16 在本机实测 film-kit「相机模式」「牌桌洗牌」整条 compose → plan → preview → render 跑通）：
 * - Node.js 22+：随软件带一份（库/node-runtime/node.exe）。安装版的 exe 关掉了 runAsNode 熔断开关，不能拿自己当 Node；
 * - FFmpeg：模板脚本都写死 `-c:v libx264` 并直接 spawn('ffmpeg')，软件自带的 LGPL 版没有 x264 →
 *   PATH 最前面放转接器（库/motion-host/ffmpeg.exe，源码 packaging/ffmpeg-shim），把 libx264 换成本机实测能用的
 *   h264_nvenc / libopenh264。官方助手起子进程时只透传 PATH / TEMP 这几个环境变量，转接器的配置写成旁边的 ffmpeg.shim.txt；
 * - 浏览器：模板脚本自己找本机的 Chrome / Edge（doctor 会报缺什么）。
 *
 * 安全：导入前按中央目录查 zip（路径穿越、绝对路径、符号链接、条目数、解开后总大小）；实例目录之外不写文件；
 * 传给脚本的参数只许实例内相对路径；个人包里的 personal/（下载者的 Key）只交给官方助手读，本软件不读不拷不打印。
 */
import { app, dialog, type BrowserWindow } from 'electron'
import { createHash, randomBytes } from 'node:crypto'
import { spawnSync, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { copyFile, mkdir, open, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { delimiter, dirname, isAbsolute, join, normalize, relative, resolve, sep } from 'node:path'
import { inflateRawSync } from 'node:zlib'
import type {
  MotionFileResult,
  MotionInspectResult,
  MotionProgress,
  MotionRunRequest,
  MotionRunResult,
  MotionStageRequest,
  MotionTemplateInfo,
  MotionWriteRequest
} from '../shared/motionTemplate'
import { pickProxyEncoder } from './encoderProbe'
import { ffmpegEncoderList, resolveBinaries } from './ffmpeg'
import { mainCount, mainError, mainLog } from './fileLog'
import { resolveLibRoot } from './localRuntime'
import { registerMediaRoot } from './paths'
import { killTree, runLogged } from './runLog'

const CAT = 'motion'
/** 规范里候选发行版的上限：个人包 384 MiB + 1344 KiB；条目 5000、解开 600 MiB */
const LIMITS = { packageBytes: 386 * 1048576, entries: 5000, expandedBytes: 700 * 1048576, entryBytes: 384 * 1048576 }
/** 允许执行的操作名（再由模板自己的脚本校验） */
const RUN_OPS = /^(doctor|setup|capabilities|compose|check-params|plan|prepare|preview|render|events|help|status)$/
/** 只读操作（个人包交给助手） */
const READ_OPS = new Set(['start', 'read', 'contract'])

function root(): string {
  return join(app.getPath('userData'), 'motion')
}
const packagesDir = (): string => join(root(), 'packages')
const instancesDir = (): string => join(root(), 'instances')
const pkgDir = (key: string): string => join(packagesDir(), key)

// ── zip（只读中央目录 + 按需解单个条目，不整包读进内存）──────────────────────────────────

type ZipEntry = { name: string; method: number; csize: number; usize: number; offset: number; isDir: boolean }

async function zipEntries(path: string): Promise<{ entries: ZipEntry[] } | { error: string }> {
  const handle = await open(path, 'r')
  try {
    const size = (await handle.stat()).size
    const head = Buffer.alloc(4)
    await handle.read(head, 0, 4, 0)
    if (head.readUInt32LE(0) !== 0x04034b50) return { error: '不是 zip 格式（.motion 应该是 ZIP 包）' }
    const tailLen = Math.min(size, 22 + 0xffff)
    const tail = Buffer.alloc(tailLen)
    await handle.read(tail, 0, tailLen, size - tailLen)
    let eocd = -1
    for (let i = tailLen - 22; i >= 0; i -= 1) {
      if (tail.readUInt32LE(i) === 0x06054b50) {
        eocd = i
        break
      }
    }
    if (eocd < 0) return { error: 'zip 结构不完整（找不到中央目录）' }
    const count = tail.readUInt16LE(eocd + 10)
    const dirSize = tail.readUInt32LE(eocd + 12)
    const dirOffset = tail.readUInt32LE(eocd + 16)
    if (count === 0xffff || dirSize === 0xffffffff || dirOffset === 0xffffffff) return { error: '不支持 zip64 格式' }
    if (count > LIMITS.entries) return { error: `包里的文件太多（${count} 个，上限 ${LIMITS.entries}）` }
    if (dirOffset + dirSize > size) return { error: 'zip 中央目录越界' }
    const dir = Buffer.alloc(dirSize)
    await handle.read(dir, 0, dirSize, dirOffset)
    const entries: ZipEntry[] = []
    const seen = new Set<string>()
    let at = 0
    let total = 0
    for (let n = 0; n < count; n += 1) {
      if (at + 46 > dir.length || dir.readUInt32LE(at) !== 0x02014b50) return { error: 'zip 中央目录损坏' }
      const madeBy = dir.readUInt8(at + 5)
      const method = dir.readUInt16LE(at + 10)
      const csize = dir.readUInt32LE(at + 20)
      const usize = dir.readUInt32LE(at + 24)
      const nameLen = dir.readUInt16LE(at + 28)
      const extraLen = dir.readUInt16LE(at + 30)
      const commentLen = dir.readUInt16LE(at + 32)
      const external = dir.readUInt32LE(at + 38)
      const offset = dir.readUInt32LE(at + 42)
      const name = dir.subarray(at + 46, at + 46 + nameLen).toString('utf8').replace(/\\/g, '/')
      at += 46 + nameLen + extraLen + commentLen
      const unix = madeBy === 3 ? (external >>> 16) & 0xf000 : 0
      if (unix === 0xa000) return { error: `包里有符号链接（${name.slice(0, 80)}），已拒绝` }
      if (name.startsWith('/') || /^[A-Za-z]:/.test(name) || name.split('/').includes('..') || name.includes('\0')) {
        return { error: `包里有不安全的路径（${name.slice(0, 80)}），已拒绝` }
      }
      const lower = name.normalize('NFC').toLowerCase()
      if (seen.has(lower)) return { error: `包里有重名条目（${name.slice(0, 80)}），已拒绝` }
      seen.add(lower)
      if (method !== 0 && method !== 8) return { error: `不支持的压缩方式 ${method}（${name.slice(0, 80)}）` }
      if (usize > LIMITS.entryBytes) return { error: `包里单个文件太大（${name.slice(0, 80)}）` }
      if (usize > 10 * 1048576 && csize > 0 && usize / csize > 200) return { error: `压缩比异常（${name.slice(0, 80)}），已拒绝` }
      total += usize
      if (total > LIMITS.expandedBytes) return { error: `包解开后太大（超过 ${LIMITS.expandedBytes / 1048576} MB）` }
      entries.push({ name, method, csize, usize, offset, isDir: name.endsWith('/') })
    }
    return { entries }
  } finally {
    await handle.close()
  }
}

async function zipRead(path: string, entry: ZipEntry): Promise<Buffer> {
  const handle = await open(path, 'r')
  try {
    const local = Buffer.alloc(30)
    await handle.read(local, 0, 30, entry.offset)
    if (local.readUInt32LE(0) !== 0x04034b50) throw new Error(`本地文件头损坏：${entry.name}`)
    const start = entry.offset + 30 + local.readUInt16LE(26) + local.readUInt16LE(28)
    const raw = Buffer.alloc(entry.csize)
    await handle.read(raw, 0, entry.csize, start)
    const data = entry.method === 0 ? raw : inflateRawSync(raw, { maxOutputLength: entry.usize + 1024 })
    if (data.length !== entry.usize) throw new Error(`解压出来的大小不对：${entry.name}`)
    return data
  } finally {
    await handle.close()
  }
}

async function zipText(path: string, entries: ZipEntry[], name: string): Promise<string | null> {
  const e = entries.find((x) => x.name === name)
  if (!e || e.usize > 8 * 1048576) return null
  return (await zipRead(path, e)).toString('utf8')
}

function safeJson(text: string | null): Record<string, unknown> | null {
  if (!text) return null
  try {
    const v = JSON.parse(text.replace(/^\uFEFF/, ''))
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
  } catch {
    return null
  }
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '')

async function sha256File(path: string): Promise<string> {
  const hash = createHash('sha256')
  await new Promise<void>((res, rej) => {
    createReadStream(path)
      .on('data', (c) => hash.update(c))
      .on('end', () => res())
      .on('error', rej)
  })
  return hash.digest('hex')
}

const keyOf = (id: string, version: string): string =>
  `${id}-${version}`
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || `motion-${Date.now().toString(36)}`

// ── 运行环境 ─────────────────────────────────────────────────────────────

type Host = { node: string; nodeEnv: Record<string, string>; env: NodeJS.ProcessEnv; notes: string[] }

/** 能跑模板脚本的 Node（≥22）：随软件带的 → 本机装的 → 开发版借 Electron 自己 */
function findNode(): { node: string; env: Record<string, string>; via: string } | null {
  const bundled = join(resolveLibRoot(), 'node-runtime', 'node.exe')
  if (existsSync(bundled)) return { node: bundled, env: {}, via: '随软件带的 Node' }
  const sys = spawnSync('node', ['-v'], { encoding: 'utf8', windowsHide: true, timeout: 10_000 })
  const major = Number(/^v(\d+)/.exec(String(sys.stdout ?? '').trim())?.[1] ?? 0)
  if (sys.status === 0 && major >= 22) {
    const where = spawnSync('where', ['node'], { encoding: 'utf8', windowsHide: true, timeout: 10_000 })
    const first = String(where.stdout ?? '').split(/\r?\n/).find((l) => l.trim().toLowerCase().endsWith('node.exe'))
    if (first) return { node: first.trim(), env: {}, via: `本机的 Node ${String(sys.stdout).trim()}` }
  }
  // 开发版的 Electron 没关 runAsNode，自己就能当 Node 22 用（安装版关了，所以安装包里必须带 node-runtime）
  if (!app.isPackaged) return { node: process.execPath, env: { ELECTRON_RUN_AS_NODE: '1' }, via: 'Electron 自带的 Node（开发版）' }
  return null
}

let shimReady = ''
/** 准备 ffmpeg 转接器：把随包的 ffmpeg.exe 拷到可写目录、旁边写上真 ffmpeg 和编码器；不需要转接（ffmpeg 自带 x264）返回空串 */
async function prepareShim(realFfmpeg: string, notes: string[]): Promise<string> {
  const encoders = await ffmpegEncoderList().catch(() => '')
  if (/\blibx264\b/.test(encoders)) return ''
  const source = join(resolveLibRoot(), 'motion-host', 'ffmpeg.exe')
  const devSource = join(app.getAppPath(), 'packaging', 'ffmpeg-shim', 'ffmpeg.exe')
  const from = existsSync(source) ? source : existsSync(devSource) ? devSource : ''
  if (!from) {
    notes.push('没找到 ffmpeg 转接器（库/motion-host/ffmpeg.exe）：模板出片用 libx264 会失败')
    return ''
  }
  const bin = join(root(), 'bin')
  await mkdir(bin, { recursive: true })
  const target = join(bin, 'ffmpeg.exe')
  const srcStat = statSync(from)
  if (!existsSync(target) || statSync(target).size !== srcStat.size) await copyFile(from, target)
  const picked = await pickProxyEncoder(1080).catch(() => null)
  const encoder = picked?.codec === 'h264_nvenc' ? 'h264_nvenc' : 'libopenh264'
  const cfg = `real=${realFfmpeg}\nencoder=${encoder}\n`
  const cfgPath = join(bin, 'ffmpeg.shim.txt')
  if (shimReady !== cfg || !existsSync(cfgPath)) {
    await writeFile(cfgPath, cfg, 'utf8')
    shimReady = cfg
    mainLog(CAT, 'info', 'ffmpeg 转接器已就绪（模板脚本的 libx264 换成本机能用的编码器）', { encoder, real: realFfmpeg })
  }
  notes.push(`模板脚本的 libx264 换成 ${encoder}（软件自带的 FFmpeg 是 LGPL 版，没有 x264）`)
  return bin
}

async function host(): Promise<Host | { error: string }> {
  const node = findNode()
  if (!node) return { error: '找不到 Node.js 22+：安装包里应该带着「库/node-runtime/node.exe」，请重装软件，或者在本机装 Node.js 22 LTS' }
  const { ffmpeg, ffprobe } = await resolveBinaries()
  if (!ffmpeg || !ffprobe) return { error: '找不到 FFmpeg / ffprobe（模板出片要用）' }
  const notes = [node.via]
  const shim = await prepareShim(ffmpeg, notes)
  const path = [shim, dirname(ffmpeg), dirname(ffprobe), node.node === process.execPath ? '' : dirname(node.node), process.env.PATH ?? '']
    .filter(Boolean)
    .join(delimiter)
  const env: NodeJS.ProcessEnv = { ...process.env, ...node.env, PATH: path }
  // 软件自己的这几个环境变量别漏给模板脚本
  delete env.NODE_OPTIONS
  delete env.ELECTRON_NO_ATTACH_CONSOLE
  return { node: node.node, nodeEnv: node.env, env, notes }
}

// ── 导入 ───────────────────────────────────────────────────────────────

async function readInfo(key: string): Promise<MotionTemplateInfo | null> {
  try {
    return JSON.parse(await readFile(join(pkgDir(key), 'info.json'), 'utf8')) as MotionTemplateInfo
  } catch {
    return null
  }
}

export async function listMotionTemplates(): Promise<MotionTemplateInfo[]> {
  const dir = packagesDir()
  if (!existsSync(dir)) return []
  const out: MotionTemplateInfo[] = []
  for (const name of await readdir(dir).catch(() => [] as string[])) {
    const info = await readInfo(name)
    if (info) out.push(info)
  }
  return out.sort((a, b) => b.installedAt.localeCompare(a.installedAt))
}

/** 文件名「MotionGit-牌桌洗牌--card-table-shuffle-v1.0.0-rc.4.motion」里的名字 / id / 版本 */
function fromFileName(path: string): { name: string; id: string; version: string } {
  const base = (path.split(/[\\/]/).pop() ?? '').replace(/\.motion$/i, '').replace(/^MotionGit-/i, '')
  const [name = base, rest = ''] = base.split('--')
  const m = /^(.*)-v(\d[\w.\-]*)$/.exec(rest)
  return { name: name.trim(), id: (m?.[1] ?? rest) || name, version: m?.[2] ?? '' }
}

/**
 * 导入一个 .motion：查包 → 认出个人包 / 作者包 → 装进 userData/motion/packages/<key>/。
 * 个人包只解出随包助手和说明（核心交给助手按需解），原包拷一份留着给助手读；作者包整包解开。
 */
export async function importMotionTemplate(source: string): Promise<MotionInspectResult> {
  const started = Date.now()
  try {
    if (typeof source !== 'string' || !source || !existsSync(source)) return { ok: false, message: '文件不存在' }
    const info0 = await stat(source)
    if (!info0.isFile()) return { ok: false, message: '选的不是文件' }
    if (info0.size > LIMITS.packageBytes) return { ok: false, message: `包太大（${(info0.size / 1048576).toFixed(1)} MB，规范上限 386 MB）` }
    const listed = await zipEntries(source)
    if ('error' in listed) return { ok: false, message: listed.error }
    const { entries } = listed
    const manifest = safeJson(await zipText(source, entries, 'motion.json'))
    if (!manifest || manifest.format !== 'motiongit-template') return { ok: false, message: '不是 MotionGit 模板：根目录没有 format = motiongit-template 的 motion.json' }
    const warnings: string[] = []
    const startHere = ((await zipText(source, entries, '00-START-HERE.md')) ?? (await zipText(source, entries, 'README.md')) ?? '').slice(0, 6000)
    const sha256 = await sha256File(source)
    const ext = obj(manifest.extensions)
    const assistant = obj(ext['motiongit.com:assistant-entry'])
    const stage = obj(ext['motiongit.com:delivery-stage'])
    const runtime = obj(manifest.runtime)
    let info: MotionTemplateInfo
    if (manifest.packageProfile === 'personal-download-v1' && str(assistant.entry)) {
      // ── 个人包：随包助手 + 原包 ──
      const helperName = str(assistant.entry)
      const helper = entries.find((e) => e.name === helperName)
      if (!helper) return { ok: false, message: `个人包里没有随包助手 ${helperName}` }
      const build = safeJson(await zipText(source, entries, 'assistant/BUILD.json'))
      const helperBytes = await zipRead(source, helper)
      const helperSha = createHash('sha256').update(helperBytes).digest('hex')
      if (build && str(build.sha256) && str(build.sha256) !== helperSha) return { ok: false, message: '随包助手的哈希和 BUILD.json 对不上（包被改过），已拒绝' }
      const fn = fromFileName(source)
      const version = str(stage.templateVersion) || fn.version || '0'
      const id = fn.id || `template-${str(stage.templateId) || 'x'}`
      const key = keyOf(id, version)
      const dir = pkgDir(key)
      await rm(dir, { recursive: true, force: true })
      await mkdir(join(dir, 'outer', 'assistant'), { recursive: true })
      await writeFile(join(dir, 'outer', helperName), helperBytes)
      for (const name of ['assistant/BUILD.json', 'assistant/guide.json', 'assistant/THIRD-PARTY-NOTICES.txt', '00-START-HERE.md', 'README.md', 'motion.json']) {
        const e = entries.find((x) => x.name === name)
        if (e) await writeFile(join(dir, 'outer', ...name.split('/')), await zipRead(source, e))
      }
      await copyFile(source, join(dir, 'package.motion'))
      const protection = str(obj(manifest.content).protection) === 'protected' ? 'protected' : 'open'
      info = {
        key,
        kind: 'personal',
        templateId: id,
        name: fn.name || id,
        version,
        profile: str(runtime.profile) || 'motiongit-host/1',
        protection,
        bytes: info0.size,
        sha256,
        installedAt: new Date().toISOString(),
        startHere,
        helperVersion: build ? str(build.helperVersion) : undefined
      }
      if (protection === 'protected') warnings.push('这个模板的核心是加密的（protected）：第一次制作要联网，用你账号的 Key 找 MotionGit 解锁，之后可以离线用缓存')
      // 助手读一次公开说明，补上真正的模板名、运行方式
      await writeFile(join(dir, 'info.json'), JSON.stringify(info, null, 2), 'utf8')
      const peek = await runMotion({ key, operation: 'read', args: ['guide.json'] }).catch(() => null)
      const out = obj(peek?.output)
      const cur = obj(out.currentTemplate)
      const content = obj(out.content)
      if (str(cur.name)) info.name = str(cur.name)
      if (str(cur.id)) info.templateId = str(cur.id)
      if (str(content.profile)) info.profile = str(content.profile)
      else if (str(obj(content.runtime).profile)) info.profile = str(obj(content.runtime).profile)
      else {
        // guide.json 里没写运行方式（卡通讲解风、现代图文）：读内层 motion.json 的 runtime.profile
        const inner = await runMotion({ key, operation: 'read', args: ['motion.json'] }).catch(() => null)
        const rt = obj(obj(obj(inner?.output).content).runtime)
        if (str(rt.profile)) info.profile = str(rt.profile)
      }
    } else if (str(runtime.entry)) {
      // ── 作者包：整包解开 ──
      const tpl = obj(manifest.template)
      const id = str(tpl.id) || fromFileName(source).id
      const version = str(tpl.version) || '0'
      const key = keyOf(id, version)
      const dir = pkgDir(key)
      await rm(dir, { recursive: true, force: true })
      const pkg = join(dir, 'pkg')
      await mkdir(pkg, { recursive: true })
      for (const e of entries) {
        const target = join(pkg, ...e.name.split('/'))
        if (!target.startsWith(pkg + sep)) return { ok: false, message: `不安全的路径：${e.name}` }
        if (e.isDir) {
          await mkdir(target, { recursive: true })
          continue
        }
        await mkdir(dirname(target), { recursive: true })
        await writeFile(target, await zipRead(source, e))
      }
      const entry = str(runtime.entry)
      if (!/\.(mjs|js|py)$/i.test(entry)) warnings.push(`入口 ${entry} 不是 Node / Python 脚本：这类模板（如 html-canvas/1 作者包）要官网个人包里的助手来跑，只能查看说明`)
      if (/\.py$/i.test(entry)) warnings.push('这个模板的入口是 Python 脚本：要本机装 Python 3.11+（doctor 会报缺什么）')
      info = {
        key,
        kind: 'author',
        templateId: id,
        name: str(tpl.name) || id,
        version,
        profile: str(runtime.profile) || '(未声明)',
        protection: 'none',
        bytes: info0.size,
        sha256,
        installedAt: new Date().toISOString(),
        startHere,
        entry
      }
    } else {
      return { ok: false, message: '认不出这个包：既不是官网个人包（personal-download-v1），motion.json 里也没有 runtime.entry' }
    }
    if (/python/i.test(info.profile)) warnings.push('运行方式是 native-python-node：要本机装 Python 3.11+，先 doctor 看缺什么')
    await writeFile(join(pkgDir(info.key), 'info.json'), JSON.stringify(info, null, 2), 'utf8')
    mainCount('motion.imported')
    mainLog(CAT, 'info', '导入 .motion 模板', { key: info.key, kind: info.kind, profile: info.profile, protection: info.protection, ms: Date.now() - started })
    return { ok: true, info, warnings }
  } catch (error) {
    mainError(CAT, '导入 .motion 失败', error, { source })
    return { ok: false, message: `导入失败：${error instanceof Error ? error.message : String(error)}` }
  }
}

// ── 实例与文件 ─────────────────────────────────────────────────────────

const INSTANCE_RE = /^[a-z0-9][a-z0-9._-]{2,100}$/

function instanceDir(instance: string): string | null {
  if (!INSTANCE_RE.test(instance)) return null
  const dir = join(instancesDir(), instance)
  return existsSync(dir) ? dir : null
}

/** 实例里的相对路径 → 绝对路径（越界返回 null） */
function insidePath(dir: string, rel: string): string | null {
  if (!rel || isAbsolute(rel) || /^[A-Za-z]:/.test(rel) || rel.split(/[\\/]/).includes('..')) return null
  const full = resolve(dir, normalize(rel))
  return full.startsWith(dir + sep) ? full : null
}

export async function writeMotionFile(req: MotionWriteRequest): Promise<MotionFileResult> {
  const dir = instanceDir(String(req?.instance ?? ''))
  if (!dir) return { ok: false, message: '没有这个实例（先 new）' }
  const target = insidePath(dir, String(req.path ?? ''))
  if (!target) return { ok: false, message: '路径只能是实例里的相对路径' }
  if (!/\.(json|srt|txt|md|vtt|csv)$/i.test(target)) return { ok: false, message: '只能写 json / srt / txt / md / vtt / csv' }
  const content = String(req.content ?? '')
  if (content.length > 4 * 1048576) return { ok: false, message: '内容太长（上限 4 MB）' }
  if (/\.json$/i.test(target)) {
    try {
      JSON.parse(content)
    } catch (error) {
      return { ok: false, message: `不是合法 JSON：${error instanceof Error ? error.message : String(error)}` }
    }
  }
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, content, 'utf8')
  return { ok: true, message: `已写入 ${relative(dir, target).replace(/\\/g, '/')}`, path: target, bytes: Buffer.byteLength(content) }
}

export async function stageMotionMedia(req: MotionStageRequest): Promise<MotionFileResult> {
  const dir = instanceDir(String(req?.instance ?? ''))
  if (!dir) return { ok: false, message: '没有这个实例（先 new）' }
  const target = insidePath(dir, String(req.dest ?? ''))
  if (!target) return { ok: false, message: '目标只能是实例里的相对路径（如 media/talk.mp4）' }
  const source = String(req.source ?? '')
  if (!source || !isAbsolute(source) || !existsSync(source) || !statSync(source).isFile()) return { ok: false, message: '源文件不存在' }
  if (!/\.(mp4|mov|m4v|mkv|webm|mp3|wav|m4a|aac|flac|ogg|png|jpe?g|webp|gif|srt)$/i.test(source)) return { ok: false, message: '只能放视频 / 音频 / 图片 / 字幕' }
  await mkdir(dirname(target), { recursive: true })
  await copyFile(source, target)
  return { ok: true, message: `已放进 ${relative(dir, target).replace(/\\/g, '/')}`, path: target, bytes: statSync(target).size }
}

// ── 执行 ───────────────────────────────────────────────────────────────

const running = new Map<string, ChildProcess>()

export function cancelMotionRun(runId: string): boolean {
  const child = running.get(runId)
  if (!child) return false
  killTree(child)
  running.delete(runId)
  return true
}

function sanitizeArgs(args: unknown): string[] | string {
  if (args === undefined) return []
  if (!Array.isArray(args) || args.length > 48) return 'args 要是字符串数组（最多 48 个）'
  const out: string[] = []
  for (const a of args) {
    if (typeof a !== 'string' && typeof a !== 'number') return 'args 里只能是字符串'
    const s = String(a)
    if (!s || s.length > 600 || /[\0\r\n]/.test(s)) return `参数不合法：${s.slice(0, 40)}`
    if (isAbsolute(s) || /^[A-Za-z]:[\\/]/.test(s) || s.split(/[\\/]/).includes('..')) return `参数只能用实例里的相对路径：${s.slice(0, 80)}`
    out.push(s)
  }
  return out
}

/** 标准输出 → 对象：整段是 JSON 就解析；否则取最后一个从行首开始的 JSON 对象 */
function parseOutput(stdout: string): unknown {
  const text = stdout.trim()
  if (!text) return undefined
  try {
    return JSON.parse(text)
  } catch {
    // 前面混着进度行
  }
  const lines = text.split(/\r?\n/)
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    if (!/^\s*[{[]/.test(lines[i] ?? '')) continue
    try {
      return JSON.parse(lines.slice(i).join('\n'))
    } catch {
      // 继续往前找
    }
  }
  return text.length > 20000 ? `${text.slice(0, 20000)}…（截断）` : text
}

function argAfter(args: string[], flag: string): string {
  const i = args.indexOf(flag)
  return i >= 0 ? (args[i + 1] ?? '') : ''
}

const TIMEOUTS: Record<string, number> = { render: 4 * 3600_000, preview: 30 * 60_000, prepare: 60 * 60_000, setup: 30 * 60_000 }

export async function runMotion(req: MotionRunRequest, onProgress?: (p: MotionProgress) => void): Promise<MotionRunResult> {
  const started = Date.now()
  const done = (ok: boolean, message: string, extra: Partial<MotionRunResult> = {}): MotionRunResult => ({ ok, message, code: null, ms: Date.now() - started, ...extra })
  const info = await readInfo(String(req?.key ?? ''))
  if (!info) return done(false, `没有导入过模板「${String(req?.key ?? '')}」（先 motion_template_import）`)
  const op = String(req.operation ?? '').trim()
  const args = sanitizeArgs(req.args)
  if (typeof args === 'string') return done(false, args)
  const dir = pkgDir(info.key)
  const offline = req.allowNetwork !== true
  if (op === 'setup' && offline) return done(false, 'setup 会联网装依赖：先问用户，同意了再带 allowNetwork:true')

  // 作者包的只读操作和 new 不用起进程
  if (info.kind === 'author') {
    const pkg = join(dir, 'pkg')
    if (op === 'read') {
      const target = insidePath(pkg, args[0] || 'guide.json')
      if (!target || !existsSync(target)) return done(false, `包里没有 ${args[0] || 'guide.json'}`)
      const text = readFileSync(target, 'utf8')
      return done(true, '已读取', { output: /\.json$/i.test(target) ? (safeJson(text) ?? text) : text.length > 200_000 ? `${text.slice(0, 200_000)}…（截断）` : text, code: 0 })
    }
    if (op === 'start' || op === 'contract') return done(true, '作者包：直接 read guide.json / README.md', { output: { startHere: info.startHere, entry: info.entry }, code: 0 })
  }
  if (op === 'new') {
    const instance = `${info.key.slice(0, 60)}-${Date.now().toString(36)}${randomBytes(2).toString('hex')}`
    const target = join(instancesDir(), instance)
    await mkdir(instancesDir(), { recursive: true })
    if (info.kind === 'author') {
      await mkdir(join(target, 'media'), { recursive: true })
      registerMediaRoot(target)
      return done(true, '已新建制作实例', { instance, instanceDir: target, code: 0 })
    }
  }

  const env = await host()
  if ('error' in env) return done(false, env.error)
  let argv: string[]
  let cwd = dir
  let instDir = ''
  if (info.kind === 'personal') {
    const helper = join(dir, 'outer', 'assistant', 'motion.mjs')
    const pkgFile = join(dir, 'package.motion')
    if (!existsSync(helper) || !existsSync(pkgFile)) return done(false, '模板文件不完整，重新导入一次')
    const pre = [helper, ...(offline ? ['--offline'] : [])]
    if (READ_OPS.has(op)) argv = [...pre, op, pkgFile, ...(op === 'start' && !args.length ? ['--summary'] : args)]
    else if (op === 'new') {
      instDir = join(instancesDir(), `${info.key.slice(0, 60)}-${Date.now().toString(36)}${randomBytes(2).toString('hex')}`)
      argv = [...pre, 'new', pkgFile, instDir]
    } else if (RUN_OPS.test(op)) {
      if (op === 'doctor' || op === 'help') argv = [...pre, 'run', pkgFile, ...(req.instance ? ['--instance', instanceDir(req.instance) ?? ''] : []), op, ...args]
      else {
        instDir = instanceDir(String(req.instance ?? '')) ?? ''
        if (!instDir) return done(false, '没有这个实例（先 new）')
        argv = [...pre, 'run', pkgFile, '--instance', instDir, op, ...args]
      }
      argv = argv.filter((a, i) => !(a === '' && argv[i - 1] === '--instance'))
    } else return done(false, `不支持的操作「${op}」：可用 start / read / contract / new / doctor / compose / check-params / plan / prepare / preview / render / setup / help`)
  } else {
    if (!RUN_OPS.test(op)) return done(false, `不支持的操作「${op}」`)
    const entry = info.entry ?? ''
    cwd = join(dir, 'pkg')
    if (op !== 'doctor' && op !== 'help') {
      instDir = instanceDir(String(req.instance ?? '')) ?? ''
      if (!instDir) return done(false, '没有这个实例（先 new）')
    }
    const tail = [...(instDir ? ['--instance', instDir] : []), op, ...args]
    if (/\.(mjs|js)$/i.test(entry)) argv = [join(cwd, ...entry.split('/')), ...tail]
    else if (/\.py$/i.test(entry)) {
      const py = spawnSync('python', ['--version'], { encoding: 'utf8', windowsHide: true, timeout: 10_000 })
      if (py.status !== 0) return done(false, '这个模板要本机的 Python 3.11+，没找到 python：请装好 Python 后再试')
      return runProcess('python', [join(cwd, ...entry.split('/')), ...tail], cwd, env.env, op, req, instDir, onProgress, started, info)
    } else return done(false, `入口 ${entry} 不能直接执行（这类模板要用官网个人包）`)
  }
  return runProcess(env.node, argv, cwd, env.env, op, req, instDir, onProgress, started, info)
}

async function runProcess(
  exe: string,
  argv: string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
  op: string,
  req: MotionRunRequest,
  instDir: string,
  onProgress: ((p: MotionProgress) => void) | undefined,
  started: number,
  info: MotionTemplateInfo
): Promise<MotionRunResult> {
  const runId = req.runId || randomBytes(4).toString('hex')
  let lineBuf = ''
  const emit = (text: string): void => {
    lineBuf += text
    const lines = lineBuf.split(/\r?\n/)
    lineBuf = lines.pop() ?? ''
    for (const line of lines) {
      const t = line.trim()
      // 进度行（「video-v1.mp4: 60/360 frames」「prepare: …」），JSON 正文不当进度
      if (t && !/^[{}[\]"]/.test(t) && t.length < 300) onProgress?.({ runId, line: t })
    }
  }
  let stdout = ''
  const r = await runLogged(`motion:${op}`, exe, argv, {
    spawn: { cwd, env, windowsHide: true },
    timeoutMs: TIMEOUTS[op] ?? 10 * 60_000,
    slowMs: 60_000,
    failOnNonZero: false,
    captureStdout: false,
    onStdout: (chunk) => {
      const s = chunk.toString('utf8')
      if (stdout.length < 4 * 1048576) stdout += s
      emit(s)
    },
    onStderr: (text) => emit(text),
    onChild: (child) => running.set(runId, child),
    data: { key: info.key, op }
  })
  running.delete(runId)
  const output = parseOutput(stdout)
  const out = obj(output)
  const stderr = r.stderr.split(/\r?\n/).filter(Boolean).slice(-12).join('\n').slice(-3000)
  const ok = r.code === 0
  const extra: Partial<MotionRunResult> & { code: number | null } = { code: r.code, output, stderr: stderr || undefined }
  if (op === 'new' && ok) {
    const dirOut = str(out.instanceDirectory) || instDir
    if (dirOut && existsSync(dirOut)) {
      extra.instanceDir = dirOut
      extra.instance = relative(instancesDir(), dirOut).split(sep)[0]
      registerMediaRoot(dirOut)
    }
  }
  if (op === 'preview' && ok) {
    const sheet = str(out.contactSheet)
    if (sheet && existsSync(sheet) && statSync(sheet).size < 3 * 1048576) extra.contactSheet = (await readFile(sheet)).toString('base64')
  }
  if (op === 'render' && ok) {
    const outArg = argAfter(req.args ?? [], '--out')
    const candidates = [str(out.output), str(out.video), outArg && instDir ? join(instDir, outArg) : ''].filter(Boolean)
    const video = candidates.find((p) => isAbsolute(p) && existsSync(p) && /\.(mp4|mov|webm)$/i.test(p))
    if (video) {
      extra.video = video
      registerMediaRoot(video)
    }
  }
  if (!ok) mainLog(CAT, 'warn', '模板操作失败', { key: info.key, op, code: r.code, stderr: stderr.slice(-600), spawnError: r.spawnError || undefined })
  // 参数校验没过（film-kit：{ valid:false, errors:[{ where, msg }] }）：把头几条错误直接写进 message
  const errs = Array.isArray(out.errors)
    ? (out.errors as unknown[])
      .slice(0, 6)
      .map((e) => (typeof e === 'string' ? e : `${str(obj(e).where)} ${str(obj(e).msg) || str(obj(e).message)}`.trim()))
      .filter(Boolean)
    : []
  const message = ok
    ? `${op} 完成`
    : r.spawnError
      ? `起不来：${r.spawnError}`
      : r.timedOut
        ? `${op} 超时`
        : `${op} 失败（退出码 ${r.code}）：${(errs.length ? `参数没通过：${errs.join('；')}` : str(out.message) || str(out.error) || stderr || stdout.slice(-600)).slice(0, 1200)}`
  return { ok, message, ms: Date.now() - started, ...extra }
}

/** 本机环境检查（不针对某个模板）：Node、FFmpeg、转接器、浏览器 */
export async function motionHostStatus(): Promise<{ ok: boolean; message: string; notes: string[]; node?: string }> {
  const env = await host()
  if ('error' in env) return { ok: false, message: env.error, notes: [] }
  const browsers = [
    join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    join(process.env.LOCALAPPDATA ?? '', 'Google', 'Chrome', 'Application', 'chrome.exe')
  ]
  const browser = browsers.find((p) => existsSync(p))
  const notes = [...env.notes, browser ? `浏览器：${browser}` : '没找到 Chrome / Edge：模板要用本机浏览器渲染']
  return { ok: Boolean(browser), message: browser ? '能跑 .motion 模板' : '缺浏览器', notes, node: env.node }
}

/** 选 .motion 文件（素材库「.motion 模板」窗口的「导入」） */
export async function pickMotionFiles(window: BrowserWindow | null): Promise<string[]> {
  const options: Electron.OpenDialogOptions = {
    title: '导入 MotionGit .motion 模板',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'MotionGit 模板', extensions: ['motion'] },
      { name: '所有文件', extensions: ['*'] }
    ]
  }
  const result = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options)
  return result.canceled ? [] : result.filePaths
}

/** 删掉一个导入过的模板（只删软件里装的那份；制作实例和已经出的成片留着） */
export async function removeMotionTemplate(key: string): Promise<{ ok: boolean; message: string }> {
  const info = await readInfo(String(key ?? ''))
  if (!info) return { ok: false, message: '没有这个模板' }
  await rm(pkgDir(info.key), { recursive: true, force: true })
  mainLog(CAT, 'info', '删除 .motion 模板', { key: info.key })
  return { ok: true, message: `已删除「${info.name}」（做过的实例和成片还在）` }
}

/** 启动时确保目录在（以后放清理旧实例） */
export function ensureMotionDirs(): void {
  try {
    mkdirSync(packagesDir(), { recursive: true })
    mkdirSync(instancesDir(), { recursive: true })
  } catch {
    // 用到时再建
  }
}
