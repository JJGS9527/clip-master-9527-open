/**
 * MG 场景：AI 写的 HTML / CSS / SVG / Canvas / WebGL 动画，逐帧确定性渲染成视频片段。
 *
 * ## 分工
 * - 这里（主进程）：场景文件的读写、渲染进程的生命周期、编码器选择、把任务派给渲染进程。
 * - resources/mg/worker.cjs（独立 Electron 进程）：离屏窗口加载场景、逐帧推进虚拟时钟、截图、喂给 ffmpeg。
 * - resources/mg/runtime.js（注入场景页面）：接管页面里的时间来源，保证第 N 帧永远画成同一个样子。
 *
 * 为什么渲染放在独立进程，见 worker.cjs 文件头（设备像素比只能进程级改；AI 写的代码要隔离）。
 *
 * ## 存储
 * 场景源码和渲染结果都在**当前工程缓存**的「MG场景」分类里（和 AI 出图、配音同一套规矩）：
 * `<工程>\缓存\MG场景\<场景 id>\{scene.json, index.html, 其它文件, renders\*.mp4|webm}`。
 * 时间线片段引用的是 renders 里的视频文件，素材上记着 `mgScene: { id, version }`，改了场景可以重渲染替换。
 */
import { app } from 'electron'
import { MG_WORKER_SHA256 } from './security/buildFlags'
import { spawn, type ChildProcess } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { copyFile, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { createContext, runInContext } from 'node:vm'
import { musicStyleTempos } from '../shared/mgMusicStyles'
import {
  isMgSceneId,
  type MgStudioCatalog,
  type MgStudioRequest,
  type MgStudioResult,
  type MgStudioValidation,
  type MgAttachAudioRequest,
  type MgAttachAudioResult,
  type MgExampleEntry,
  type MgExampleResult,
  type MgStyleAudioResult,
  type MgIconSearchResult,
  type MgObjectRequest,
  type MgObjectResult,
  type MgObjectNode,
  type MgFramesRequest,
  type MgFramesResult,
  type MgRenderProgress,
  type MgRenderRequest,
  type MgRenderResult,
  type MgRuntimeError,
  type MgSceneFile,
  type MgSceneMeta,
  type MgSceneSaveRequest,
  type MgSceneSaveResult,
  type MgSceneSummary,
  type MgAnimEvent,
  type MgLibraryName,
  type MgSoundDecl
} from '../shared/mgScene'
import { pickProxyEncoder, type VideoEncoderProfile } from './encoderProbe'
import { mgCardList, mgCardTemplate } from './mgCards'
import { resolveBinaries, runFfmpeg } from './ffmpeg'
import { mainCount, mainError, mainLog, registerDiagnosticsSection } from './fileLog'
import { installedFontFiles } from './fontLibrary'
import { mgDataRemote, mgDataRoots } from './mgData'
import { mediaReadableRoots, registerMediaRoot, tempWorkDir } from './paths'
import { projectCacheDir } from './storage'

// ---------------------------------------------------------------------------
// 资源与库的位置
// ---------------------------------------------------------------------------

/** resources/mg（runtime.js / worker.cjs）。开发态 appPath = apps/desktop */
function mgResourceDir(): string {
  const candidates = [
    join(app.getAppPath(), 'resources', 'mg'),
    join(__dirname, '..', '..', 'resources', 'mg'),
    join(process.resourcesPath ?? '', 'mg')
  ]
  for (const dir of candidates) {
    if (existsSync(join(dir, 'worker.cjs')) && existsSync(join(dir, 'runtime.js'))) return dir
  }
  throw new Error(`找不到 MG 渲染资源（resources/mg），查过：${candidates.join('；')}`)
}

const workerTrustCache = new Map<string, boolean>()
function workerTrusted(dir: string): boolean {
  if (!MG_WORKER_SHA256) return true
  const file = join(dir, 'worker.cjs')
  const cached = workerTrustCache.get(file)
  if (cached !== undefined) return cached
  let ok = false
  try {
    ok = createHash('sha256').update(readFileSync(file)).digest('hex') === MG_WORKER_SHA256
  } catch {
    ok = false
  }
  if (!ok) mainLog('mg', 'warn', 'MG worker 完整性校验未通过', { file })
  workerTrustCache.set(file, ok)
  return ok
}

function readMgTextSync(file: string): string {
  return readFileSync(file, 'utf8')
}

async function readMgText(file: string): Promise<string> {
  return readFile(file, 'utf8')
}

/** 从 appPath 往上找 node_modules/<name>（npm workspaces 会把依赖提升到仓库根目录） */
function packageDir(name: string): string | null {
  const starts = [app.getAppPath(), __dirname]
  for (const start of starts) {
    let dir = resolve(start)
    for (let depth = 0; depth < 8; depth += 1) {
      const candidate = join(dir, 'node_modules', name)
      if (existsSync(join(candidate, 'package.json'))) return candidate
      const parent = dirname(dir)
      if (parent === dir) break
      dir = parent
    }
  }
  return null
}

/**
 * 场景里能用的库：`kb-mg://lib/<名字>/<包内路径>`。
 * 名字 → npm 包。版本在 apps/desktop/package.json 里钉死。
 * 名字表在 shared/mgScene.ts 的 MG_LIBRARY_NAMES（渲染进程的静态检查用它认库名）：加库两边一起加。
 */
export const MG_LIBRARIES: Record<MgLibraryName, { pkg: string; entry: string; note: string }> = {
  gsap: { pkg: 'gsap', entry: 'dist/gsap.min.js', note: 'GSAP 3（含 SplitText / MorphSVG / DrawSVG / MotionPath / CustomEase / ScrambleText 等插件，dist/<插件>.min.js）' },
  three: { pkg: 'three', entry: 'build/three.module.js', note: 'three.js（ES 模块：import * as THREE from "three"；扩展 import … from "three/addons/…"）' },
  anime: { pkg: 'animejs', entry: 'dist/bundles/anime.umd.min.js', note: 'anime.js v4（全局 anime.animate / anime.createTimeline）' },
  d3: { pkg: 'd3', entry: 'dist/d3.min.js', note: 'D3 v7（比例尺、形状、地理投影、力导向…）' },
  echarts: { pkg: 'echarts', entry: 'dist/echarts.min.js', note: 'ECharts 6（图表；动画由运行时的虚拟时钟驱动）' },
  topojson: { pkg: 'topojson-client', entry: 'dist/topojson-client.min.js', note: 'TopoJSON 解码（配 world-atlas 画地图）' },
  'world-atlas': { pkg: 'world-atlas', entry: 'countries-110m.json', note: '世界地图数据（countries-110m.json / countries-50m.json / land-110m.json）' },
  lottie: { pkg: 'lottie-web', entry: 'build/player/lottie.min.js', note: 'Lottie 播放器' },
  matter: { pkg: 'matter-js', entry: 'build/matter.min.js', note: 'Matter.js 2D 物理' },
  rough: { pkg: 'roughjs', entry: 'bundled/rough.js', note: 'Rough.js 手绘风线条（简笔画 / 草图风）' },
  'rough-notation': { pkg: 'rough-notation', entry: 'lib/rough-notation.iife.js', note: 'Rough Notation 手绘圈注（下划线 / 圈 / 框 / 高亮 / 删除线 / 括号）' },
  katex: { pkg: 'katex', entry: 'dist/katex.min.js', note: 'KaTeX 公式排版（HTML，含字体；contrib/mhchem 化学式）' },
  mathjax: { pkg: 'mathjax', entry: 'es5/tex-svg-full.js', note: 'MathJax 3 公式转 SVG 路径（能逐笔「写」出来）' },
  hanzi: { pkg: 'hanzi-writer', entry: 'dist/hanzi-writer.min.js', note: 'Hanzi Writer 汉字笔顺书写动画' },
  'hanzi-data': { pkg: 'hanzi-writer-data', entry: '阿.json', note: '汉字笔画数据（9000+ 字，<字>.json）' },
  xkcd: { pkg: 'chart.xkcd', entry: 'dist/chart.xkcd.min.js', note: 'chart.xkcd 手绘风图表' },
  icons: { pkg: '@tabler/icons', entry: 'icons.json', note: 'Tabler Icons 5000+ 线条图标（icons/outline/<名>.svg）' },
  dagre: { pkg: '@dagrejs/dagre', entry: 'dist/dagre.min.js', note: 'dagre 流程图 / 关系图自动布局' },
  'd3-geo-projection': { pkg: 'd3-geo-projection', entry: 'dist/d3-geo-projection.min.js', note: 'D3 扩展地图投影（Robinson、Winkel Tripel…）' },
  'topojson-server': { pkg: 'topojson-server', entry: 'dist/topojson-server.min.js', note: 'GeoJSON → TopoJSON（合并省份算疆域用）' },
  'polygon-clipping': { pkg: 'polygon-clipping', entry: 'dist/polygon-clipping.umd.min.js', note: '多边形布尔运算（交 / 并 / 差；geo kit 用它按中国标准国界裁邻国）' },
  hljs: { pkg: '@highlightjs/cdn-assets', entry: 'highlight.min.js', note: 'highlight.js 代码高亮（styles/ 主题）' },
  opentype: { pkg: 'opentype.js', entry: 'dist/opentype.mjs', note: 'opentype.js 2 读字体文件拿字形轮廓（ES 模块：import { parse } from "kb-mg://lib/opentype/dist/opentype.mjs"；认 TTF / OTF / WOFF，不认 WOFF2）' },
  'simplex-noise': { pkg: 'simplex-noise', entry: 'dist/esm/simplex-noise.js', note: 'simplex-noise 4 噪声（ES 模块：createNoise2D / 3D / 4D，传带种子的随机函数才确定，如 MG.random(7)）' }
}

let libCache: Record<string, string> | null = null
function libRoots(): Record<string, string> {
  if (libCache) return libCache
  const out: Record<string, string> = { mg: mgResourceDir() }
  const missing: string[] = []
  for (const [name, def] of Object.entries(MG_LIBRARIES)) {
    const dir = packageDir(def.pkg)
    if (dir) out[name] = dir
    else missing.push(def.pkg)
  }
  if (missing.length) mainLog('mg', 'warn', '有场景库没找到（npm install 过吗？）', { missing })
  libCache = out
  return out
}

// ---------------------------------------------------------------------------
// 场景文件
// ---------------------------------------------------------------------------

function sceneRoot(): string {
  return projectCacheDir('mgScene')
}

function sceneDir(id: string): string {
  return join(sceneRoot(), id)
}

function newSceneId(): string {
  return `mg-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
}

const FILE_NAME = /^[A-Za-z0-9_\-.]+(\/[A-Za-z0-9_\-.]+)?$/
const RESERVED = new Set(['scene.json', 'index.html'])
const MAX_HTML = 600 * 1024
const MAX_FILE = 25 * 1024 * 1024

const clampNum = (v: unknown, lo: number, hi: number, def: number): number => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def
}
const even = (n: number): number => Math.max(16, Math.round(n / 2) * 2)

async function readMeta(id: string): Promise<MgSceneMeta | null> {
  try {
    return JSON.parse(await readFile(join(sceneDir(id), 'scene.json'), 'utf8')) as MgSceneMeta
  } catch {
    return null
  }
}

async function writeMeta(meta: MgSceneMeta): Promise<void> {
  await writeFile(join(sceneDir(meta.id), 'scene.json'), JSON.stringify(meta, null, 2), 'utf8')
}

export async function saveMgScene(req: MgSceneSaveRequest): Promise<MgSceneSaveResult> {
  const html = String(req.html ?? '')
  if (!html.trim()) return { ok: false, message: '场景代码是空的（html）' }
  if (Buffer.byteLength(html, 'utf8') > MAX_HTML) return { ok: false, message: `场景代码太大（上限 ${MAX_HTML / 1024} KB）：大段数据放进 files 里的 JSON，再在代码里 fetch` }
  if (req.id !== undefined && !isMgSceneId(req.id)) return { ok: false, message: `场景 id「${String(req.id)}」不合法` }
  const previous = req.id ? await readMeta(req.id) : null
  if (req.id && !previous) return { ok: false, message: `没有 id 为「${req.id}」的场景（要新建就别传 id）` }
  const files: MgSceneFile[] = Array.isArray(req.files) ? req.files : []
  for (const f of files) {
    if (!f || typeof f.name !== 'string' || !FILE_NAME.test(f.name) || RESERVED.has(f.name) || /^(?:renders|_objects)(?:\/|$)/i.test(f.name) || f.name.includes('..')) {
      return { ok: false, message: `附带文件名「${String(f?.name)}」不合法（只许字母数字 _-. 和一级子目录，不能叫 scene.json / index.html）` }
    }
  }
  const now = new Date().toISOString()
  const id = previous?.id ?? newSceneId()
  const meta: MgSceneMeta = {
    id,
    name: String(req.name || previous?.name || '未命名场景').slice(0, 60),
    width: even(clampNum(req.width, 64, 4096, previous?.width ?? 1920)),
    height: even(clampNum(req.height, 64, 4096, previous?.height ?? 1080)),
    fps: clampNum(req.fps, 1, 60, previous?.fps ?? 30),
    duration: Math.round(clampNum(req.duration, 0.2, 600, previous?.duration ?? 5) * 1000) / 1000,
    transparent: Boolean(req.transparent ?? previous?.transparent ?? false),
    seed: Math.round(clampNum(req.seed, 0, 2 ** 31, previous?.seed ?? Math.floor(Math.random() * 1e6))),
    params: req.params && typeof req.params === 'object' ? req.params : (previous?.params ?? {}),
    notes: req.notes ? String(req.notes).slice(0, 400) : previous?.notes,
    version: (previous?.version ?? 0) + 1,
    createdAt: previous?.createdAt ?? now,
    updatedAt: now,
    lastRender: previous?.lastRender
  }
  const design = req.designSize
  if (design && Number.isInteger(design.width) && Number.isInteger(design.height) &&
      design.width > meta.width && design.height > meta.height && design.width <= 4096 && design.height <= 4096 &&
      design.width * meta.height === design.height * meta.width) {
    meta.designSize = { width: design.width, height: design.height }
  }
  const dir = sceneDir(id)
  try {
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, 'index.html'), html, 'utf8')
    for (const f of files) {
      const target = join(dir, ...f.name.split('/'))
      await mkdir(dirname(target), { recursive: true })
      const data = typeof f.base64 === 'string' ? Buffer.from(f.base64, 'base64') : Buffer.from(String(f.text ?? ''), 'utf8')
      if (data.length > MAX_FILE) return { ok: false, message: `附带文件「${f.name}」太大（上限 25 MB）` }
      await writeFile(target, data)
    }
    await writeMeta(meta)
  } catch (error) {
    mainError('mg', '保存场景失败', error, { id, dir })
    return { ok: false, message: `保存场景失败：${error instanceof Error ? error.message : String(error)}` }
  }
  mainLog('mg', 'info', previous ? '场景已更新' : '场景已新建', { id, name: meta.name, version: meta.version, 尺寸: `${meta.width}x${meta.height}`, fps: meta.fps, 秒: meta.duration, 透明: meta.transparent, 代码KB: Math.round(html.length / 1024), 附带文件: files.length })
  return { ok: true, meta, dir }
}

export async function readMgScene(id: string): Promise<{ ok: true; meta: MgSceneMeta; html: string; files: string[]; dir: string } | { ok: false; message: string }> {
  if (!isMgSceneId(id)) return { ok: false, message: `场景 id「${String(id)}」不合法` }
  const meta = await readMeta(id)
  if (!meta) return { ok: false, message: `没有 id 为「${id}」的场景` }
  const dir = sceneDir(id)
  const html = await readFile(join(dir, 'index.html'), 'utf8').catch(() => '')
  const files: string[] = []
  const walk = async (sub: string): Promise<void> => {
    const entries = await readdir(join(dir, sub), { withFileTypes: true }).catch(() => [])
    for (const e of entries) {
      const rel = sub ? `${sub}/${e.name}` : e.name
      if (e.isDirectory()) {
        if (rel !== 'renders' && rel !== '_objects' && !sub) await walk(rel)
      } else if (!RESERVED.has(rel)) files.push(rel)
    }
  }
  await walk('')
  return { ok: true, meta, html, files, dir }
}

export async function listMgScenes(): Promise<MgSceneSummary[]> {
  const root = sceneRoot()
  const names = await readdir(root).catch(() => [] as string[])
  const out: MgSceneSummary[] = []
  for (const name of names) {
    if (!isMgSceneId(name)) continue
    const meta = await readMeta(name)
    if (!meta) continue
    out.push({ id: meta.id, name: meta.name, width: meta.width, height: meta.height, fps: meta.fps, duration: meta.duration, transparent: meta.transparent, version: meta.version, updatedAt: meta.updatedAt, notes: meta.notes, lastRender: meta.lastRender })
  }
  return out.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
}

// ---------------------------------------------------------------------------
// 示例场景（resources/mg/examples：index.json 清单 + <name>.html），给 AI 照着改
// ---------------------------------------------------------------------------

export async function mgSceneExamples(name?: string): Promise<MgExampleResult> {
  let dir: string
  let mgDir: string
  try {
    mgDir = mgResourceDir()
    dir = join(mgDir, 'examples')
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) }
  }
  // 卡片库（resources/mg/cards）：'__cards' 取清单，'card-…' 取一张适配好的卡片当模板（main/mgCards.ts）
  if (name === '__cards') return mgCardList(mgDir)
  if (name && name.startsWith('card-')) return mgCardTemplate(mgDir, name)
  let list: MgExampleEntry[]
  try {
    const raw = JSON.parse(await readMgText(join(dir, 'index.json'))) as unknown
    list = (Array.isArray(raw) ? raw : []).filter((e): e is MgExampleEntry => Boolean(e && typeof e === 'object' && typeof (e as MgExampleEntry).name === 'string'))
  } catch (error) {
    mainError('mg', '读示例清单失败', error, { dir })
    const msg = '示例清单读不出来（resources/mg/examples/index.json）'
    return { ok: false, message: msg }
  }
  if (name === undefined || name === '') return { ok: true, list }
  if (!/^[a-z0-9-]+$/.test(name)) return { ok: false, message: `示例名「${name}」不合法` }
  const entry = list.find((e) => e.name === name)
  if (!entry) return { ok: false, message: `没有示例「${name}」。有：${list.map((e) => e.name).join('、')}` }
  const html = await readMgText(join(dir, `${name}.html`)).catch(() => null)
  if (html === null) return { ok: false, message: `示例「${name}」的源码文件不见了` }
  return { ok: true, ...entry, html }
}

/**
 * 风格模板（resources/mg/styles/<名>/audio.m4a）的原片声音：配乐和音效已经按片子的节拍混好，
 * 场景写了 MG.music({ track: '<名>' }) 时，渲染进程合成声音拿它铺底（mgSound.ts）。名字只认 [a-z0-9-]，只读 styles 目录。
 */
export async function mgStyleAudio(name: string): Promise<MgStyleAudioResult> {
  if (!/^[a-z0-9][a-z0-9-]{0,47}$/.test(name)) return { ok: false, message: `风格「${name}」不合法` }
  try {
    const data = await readFile(join(mgResourceDir(), 'styles', name, 'audio.m4a'))
    return { ok: true, data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength) }
  } catch {
    return { ok: false, message: `风格「${name}」没有原片声音（resources/mg/styles/${name}/audio.m4a）` }
  }
}

// ---------------------------------------------------------------------------
// 工具包文档（resources/mg/kit/<名>.js 文件头的注释就是 API 说明：只维护一份，mg_reference 直接读它）
// ---------------------------------------------------------------------------

const MG_KITS = ['geo', 'mapstory', 'globeintro', 'travelglobe', 'globe3d', 'product3d', 'saas3d', 'solar3d', 'blockfield3d', 'mememv', 'draw', 'stickman', 'math', 'diagram', 'ui', 'collage', 'finance', 'githubtour', 'core', 'studio'] as const

// ---------------------------------------------------------------------------
// 分镜层 MGStudio：主进程在一个只有 window 的 Node 沙箱里载入 kit/studio*.js，
// 拿目录（给 AI 的参考、工具 schema 的可选值）和保存前的分镜校验（算总长、报错字段、猜错名字）。
// 分包载入时约定不碰 DOM / GSAP，所以能在这里跑；文件改了（mtime / 大小变）自动重载。
// ---------------------------------------------------------------------------

const STUDIO_FILES = ['studio.js', 'studio-fx.js', 'studio-themes.js', 'studio-text.js', 'studio-data.js', 'studio-visual.js']
let studioBox: { key: string; api: { catalog(): unknown; validate(spec: unknown): unknown } } | null = null

function studioApi(): { catalog(): unknown; validate(spec: unknown): unknown } {
  const dir = join(mgResourceDir(), 'kit')
  const key = STUDIO_FILES.map((f) => {
    try {
      const s = statSync(join(dir, f))
      return `${f}:${s.mtimeMs}:${s.size}`
    } catch {
      return `${f}:-`
    }
  }).join('|')
  if (studioBox && studioBox.key === key) return studioBox.api
  const sandbox: Record<string, unknown> = { console: { log() { }, info() { }, warn() { }, error() { } } }
  sandbox.window = sandbox
  sandbox.globalThis = sandbox
  const context = createContext(sandbox)
  for (const f of STUDIO_FILES) {
    const file = join(dir, f)
    if (!existsSync(file)) continue
    runInContext(readMgTextSync(file), context, { filename: f, timeout: 3000 })
  }
  const api = sandbox.MGStudio as { catalog(): unknown; validate(spec: unknown): unknown } | undefined
  if (!api || typeof api.catalog !== 'function') throw new Error('MGStudio 没有载入（kit/studio.js）')
  studioBox = { key, api }
  return api
}

export function mgStudio(req: MgStudioRequest): MgStudioResult {
  try {
    const api = studioApi()
    // 过一遍 JSON：沙箱里的对象原型来自另一个 realm，IPC 结构化克隆前先变成普通数据
    if (req.action === 'catalog') return { ok: true, catalog: JSON.parse(JSON.stringify(api.catalog())) as MgStudioCatalog }
    return { ok: true, validation: JSON.parse(JSON.stringify(api.validate(req.spec))) as MgStudioValidation }
  } catch (error) {
    mainError('mg', 'MGStudio 沙箱出错', error, { action: req.action })
    return { ok: false, message: `分镜层出错：${error instanceof Error ? error.message : String(error)}` }
  }
}

export async function mgKitDoc(name: string): Promise<{ ok: true; name: string; doc: string } | { ok: false; message: string }> {
  if (!(MG_KITS as readonly string[]).includes(name)) return { ok: false, message: `没有工具包「${name}」。有：${MG_KITS.join(' / ')}` }
  try {
    const src = await readMgText(join(mgResourceDir(), 'kit', `${name}.js`))
    const m = /^\s*\/\*\*([\s\S]*?)\*\//.exec(src)
    if (!m) return { ok: false, message: `工具包 ${name} 没有文档注释` }
    const doc = m[1]
      .split('\n')
      .map((line) => line.replace(/^\s*\* ?/, ''))
      .join('\n')
      .trim()
    return { ok: true, name, doc }
  } catch (error) {
    mainError('mg', '读工具包文档失败', error, { name })
    return { ok: false, message: `工具包 ${name} 的文件读不出来` }
  }
}

// ---------------------------------------------------------------------------
// 图标搜索（@tabler/icons 的 icons.json：5000+ 线条图标，名字 + 分类 + 英文标签）
// ---------------------------------------------------------------------------

type IconEntry = { name: string; category: string; tags: string[]; filled: boolean; hay: string }
let iconIndex: IconEntry[] | null = null

async function loadIconIndex(): Promise<IconEntry[]> {
  if (iconIndex) return iconIndex
  const dir = packageDir('@tabler/icons')
  if (!dir) throw new Error('没找到 @tabler/icons（npm install 过吗？）')
  const raw = JSON.parse(await readFile(join(dir, 'icons.json'), 'utf8')) as Record<string, { name?: string; category?: string; tags?: unknown[]; styles?: Record<string, unknown> }>
  iconIndex = Object.values(raw)
    .filter((e) => e && typeof e.name === 'string' && e.styles && 'outline' in e.styles)
    .map((e) => {
      const tags = (Array.isArray(e.tags) ? e.tags : []).map((t) => String(t).toLowerCase())
      const category = String(e.category || '')
      const name = String(e.name)
      return { name, category, tags, filled: Boolean(e.styles && 'filled' in e.styles), hay: `${name} ${category.toLowerCase()} ${tags.join(' ')}` }
    })
  return iconIndex
}

/** 常用中文词 → 英文关键词（图标标签是英文；模型一般直接用英文搜，这里兜个底） */
const ICON_ZH: Record<string, string> = {
  火箭: 'rocket', 灯泡: 'bulb', 想法: 'bulb', 钱: 'coin', 金币: 'coin', 存钱: 'pig-money', 银行: 'building-bank', 书: 'book', 学校: 'school', 学习: 'school',
  地球: 'world', 世界: 'world', 地图: 'map', 定位: 'map-pin', 人: 'user', 用户: 'user', 团队: 'users', 手机: 'device-mobile', 电脑: 'device-laptop', 时钟: 'clock',
  时间: 'clock', 日历: 'calendar', 奖杯: 'trophy', 冠军: 'trophy', 大脑: 'brain', 心: 'heart', 爱: 'heart', 星: 'star', 太阳: 'sun', 月亮: 'moon', 云: 'cloud',
  雨: 'cloud-rain', 雪: 'snowflake', 风: 'wind', 火: 'flame', 水: 'droplet', 树: 'tree', 花: 'flower', 叶子: 'leaf', 植物: 'plant', 山: 'mountain', 车: 'car',
  汽车: 'car', 飞机: 'plane', 船: 'ship', 火车: 'train', 自行车: 'bike', 房子: 'home', 家: 'home', 医院: 'building-hospital', 药: 'pill', 购物: 'shopping-cart',
  礼物: 'gift', 相机: 'camera', 音乐: 'music', 视频: 'video', 麦克风: 'microphone', 电话: 'phone', 邮件: 'mail', 聊天: 'message', 消息: 'message', 锁: 'lock',
  钥匙: 'key', 设置: 'settings', 搜索: 'search', 图表: 'chart', 数据: 'database', 代码: 'code', 猫: 'cat', 狗: 'dog', 鱼: 'fish', 咖啡: 'coffee', 食物: 'tools-kitchen',
  苹果: 'apple', 奖牌: 'medal', 旗帜: 'flag', 皇冠: 'crown', 剑: 'sword', 盾: 'shield', 安全: 'shield', 警告: 'alert-triangle', 对: 'check', 错: 'x', 箭头: 'arrow',
  上涨: 'trending-up', 下跌: 'trending-down', 增长: 'trending-up', 目标: 'target', 闪电: 'bolt', 电: 'bolt', 电池: 'battery', 工厂: 'building-factory', 城市: 'building',
  原子: 'atom', 实验: 'flask', 化学: 'flask', 数学: 'math', 计算器: 'calculator', 显微镜: 'microscope', 望远镜: 'telescope', 病毒: 'virus', 基因: 'dna', 运动: 'run',
  跑步: 'run', 足球: 'ball-football', 篮球: 'ball-basketball', 游戏: 'device-gamepad', 机器人: 'robot', 人工智能: 'robot', 芯片: 'cpu', 网络: 'network', 无线: 'wifi'
}

export async function mgIconSearch(query: string, limit = 40): Promise<MgIconSearchResult> {
  let index: IconEntry[]
  try {
    index = await loadIconIndex()
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) }
  }
  const q = String(query || '').trim().toLowerCase()
  const words = q
    .split(/[\s,，、/]+/)
    .filter(Boolean)
    .map((w) => ICON_ZH[w] ?? w)
  if (!words.length) return { ok: false, message: '要给 query（英文关键词，如 "rocket" / "money growth" / "weather rain"）' }
  const scoreWord = (e: IconEntry, w: string): number => {
    if (e.name === w) return 100
    if (e.name.split('-').includes(w)) return 40
    if (e.name.includes(w)) return 25
    if (e.tags.includes(w)) return 15
    if (e.category.toLowerCase() === w) return 8
    if (e.hay.includes(w)) return 4
    return 0
  }
  // 先要求每个词都命中；命中太少再放宽成「任意一个词」（排在后面）
  const scored: Array<{ e: IconEntry; s: number }> = []
  const loose: Array<{ e: IconEntry; s: number }> = []
  for (const e of index) {
    const hits = words.map((w) => scoreWord(e, w))
    const s = hits.reduce((a, b) => a + b, 0)
    // 名字越短越「基础」（rocket 排在 rocket-off 前面）
    if (hits.every((h) => h > 0)) scored.push({ e, s: s - e.name.length * 0.2 })
    else if (s > 0) loose.push({ e, s: s - e.name.length * 0.2 - 1000 })
  }
  if (scored.length < 8 && words.length > 1) scored.push(...loose)
  scored.sort((a, b) => b.s - a.s)
  const n = Math.max(1, Math.min(120, Math.round(limit)))
  return {
    ok: true,
    query: q,
    words,
    total: scored.length,
    hits: scored.slice(0, n).map(({ e }) => ({ name: e.name, category: e.category, tags: e.tags.slice(0, 8), filled: e.filled }))
  }
}

export async function deleteMgScene(id: string): Promise<{ ok: boolean; message: string }> {
  if (!isMgSceneId(id)) return { ok: false, message: '场景 id 不合法' }
  const dir = sceneDir(id)
  if (!existsSync(dir)) return { ok: false, message: '没有这个场景' }
  await rm(dir, { recursive: true, force: true })
  mainLog('mg', 'info', '场景已删除', { id })
  return { ok: true, message: '已删除' }
}

// ---------------------------------------------------------------------------
// 渲染进程（懒启动、空闲 3 分钟自动退出、崩了下次重开）
// ---------------------------------------------------------------------------

type WorkerMessage = {
  type: string
  id?: string
  ok?: boolean
  level?: string
  message?: string
  data?: unknown
  done?: number
  total?: number
  ms?: number
  [key: string]: unknown
}

type Pending = {
  kind: 'frames' | 'render' | 'objects'
  resolve: (msg: WorkerMessage) => void
  onProgress?: (p: MgRenderProgress) => void
  startedAt: number
  sceneId: string
}

let worker: ChildProcess | null = null
let workerStarting: Promise<ChildProcess> | null = null
const pending = new Map<string, Pending>()
let idleTimer: NodeJS.Timeout | null = null
let workerStderr = ''
let workerStarts = 0
const IDLE_MS = 3 * 60_000

function scheduleIdle(): void {
  if (idleTimer) clearTimeout(idleTimer)
  idleTimer = setTimeout(() => {
    if (pending.size || !worker) return
    mainLog('mg', 'info', 'MG 渲染进程空闲，退出')
    try {
      worker.send({ type: 'quit' })
    } catch {
      worker.kill()
    }
  }, IDLE_MS)
}

function onWorkerMessage(msg: WorkerMessage): void {
  if (!msg || typeof msg !== 'object') return
  if (msg.type === 'log') {
    const level = msg.level === 'error' ? 'error' : msg.level === 'warn' ? 'warn' : 'info'
    mainLog('mg:worker', level, String(msg.message ?? ''), msg.data as Record<string, unknown> | undefined)
    return
  }
  if (msg.type === 'progress' && msg.id) {
    const p = pending.get(msg.id)
    p?.onProgress?.({ id: msg.id, done: Number(msg.done) || 0, total: Number(msg.total) || 0, ms: Number(msg.ms) || 0 })
    return
  }
  if (msg.type === 'result' && msg.id) {
    const p = pending.get(msg.id)
    if (!p) return
    pending.delete(msg.id)
    p.resolve(msg)
    scheduleIdle()
  }
}

function startWorker(): Promise<ChildProcess> {
  if (worker && worker.connected) return Promise.resolve(worker)
  if (workerStarting) return workerStarting
  workerStarting = new Promise<ChildProcess>((resolveStart, rejectStart) => {
    let dir: string
    try {
      dir = mgResourceDir()
      if (!workerTrusted(dir)) throw new Error('MG 渲染进程与当前构建不匹配，请重新构建或恢复原文件')
    } catch (error) {
      workerStarting = null
      rejectStart(error)
      return
    }
    const env: NodeJS.ProcessEnv = { ...process.env }
    delete env.ELECTRON_RUN_AS_NODE
    const started = Date.now()
    workerStarts += 1
    // CSS/SVG tile boundaries changed across identical offscreen captures.
    // Composite the MG page on the CPU. The editor and WebGL programs keep
    // their selected ANGLE backend; never disable the GPU application-wide.
    const angle = app.commandLine.getSwitchValue('use-angle') === 'swiftshader' ? ['--use-angle=swiftshader'] : []
    const child = spawn(process.execPath, [join(dir, 'worker.cjs'), '--disable-gpu-rasterization', '--disable-gpu-compositing', ...angle, `--mg-user-data=${tempWorkDir('kb-mg-worker')}`], {
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
      env,
      windowsHide: true
    })
    let settled = false
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      workerStarting = null
      child.kill()
      rejectStart(new Error('MG 渲染进程 30 秒内没有启动'))
    }, 30_000)
    child.stderr?.on('data', (d: Buffer) => {
      workerStderr = (workerStderr + d.toString()).slice(-6000)
    })
    child.stdout?.on('data', () => {
      // 渲染进程的业务消息都走 IPC；stdout 只有 Chromium 自己的噪音
    })
    child.on('message', (raw) => {
      const msg = raw as WorkerMessage
      if (msg?.type === 'ready' && !settled) {
        settled = true
        clearTimeout(timer)
        worker = child
        workerStarting = null
        mainLog('mg', 'info', 'MG 渲染进程已启动', { ms: Date.now() - started, electron: msg.electron, chrome: msg.chrome, 第几次: workerStarts })
        resolveStart(child)
        scheduleIdle()
        return
      }
      onWorkerMessage(msg)
    })
    child.on('exit', (code, signal) => {
      if (!settled) {
        settled = true
        clearTimeout(timer)
        workerStarting = null
        rejectStart(new Error(`MG 渲染进程启动失败（退出码 ${code}）：${workerStderr.split('\n').filter(Boolean).slice(-3).join(' | ')}`))
      }
      if (worker === child) worker = null
      const unfinished = [...pending.entries()]
      pending.clear()
      if (unfinished.length) {
        mainError('mg', 'MG 渲染进程中途退出，未完成的任务全部失败', undefined, { code, signal, 任务数: unfinished.length, stderr: workerStderr.slice(-1500) })
        mainCount('mg.worker.crashed')
      }
      for (const [, p] of unfinished) p.resolve({ type: 'result', ok: false, message: `MG 渲染进程意外退出（退出码 ${code ?? signal}），请重试` })
    })
  })
  return workerStarting
}

function jobSetup(sceneId: string): Record<string, unknown> {
  return {
    sceneId,
    sceneDir: sceneDir(sceneId),
    libs: libRoots(),
    dataRoots: mgDataRoots(),
    // 按需补瓦片的数据包（earth-hd）：渲染进程缺瓦片时按这里的地址模板代下（场景自己不能联网）
    dataRemote: mgDataRemote(),
    mediaRoots: mediaReadableRoots(),
    fonts: installedFontFiles().map((f) => ({ family: f.family, weight: f.weight, file: f.file })),
    // 场景里 MG.music({ style }) 没写 bpm 时的速度：和渲染层编曲用的是同一张表
    musicStyles: musicStyleTempos()
  }
}

async function runWorkerJob(kind: 'frames' | 'render' | 'objects', sceneId: string, body: Record<string, unknown>, timeoutMs: number, onProgress?: (p: MgRenderProgress) => void): Promise<WorkerMessage> {
  const child = await startWorker()
  if (idleTimer) clearTimeout(idleTimer)
  const id = `${kind}-${Date.now().toString(36)}-${randomBytes(2).toString('hex')}`
  return new Promise<WorkerMessage>((resolveJob) => {
    const timer = setTimeout(() => {
      if (!pending.has(id)) return
      pending.delete(id)
      try {
        child.send({ type: 'cancel', id })
      } catch { }
      scheduleIdle()
      resolveJob({ type: 'result', ok: false, message: `任务超时（${Math.round(timeoutMs / 1000)} 秒）` })
    }, timeoutMs)
    pending.set(id, {
      kind,
      sceneId,
      startedAt: Date.now(),
      onProgress: onProgress ? (p) => onProgress({ ...p, id }) : undefined,
      resolve: (msg) => {
        clearTimeout(timer)
        resolveJob(msg)
      }
    })
    try {
      child.send({ type: kind, id, ...jobSetup(sceneId), ...body })
    } catch (error) {
      pending.delete(id)
      clearTimeout(timer)
      resolveJob({ type: 'result', ok: false, message: `派发任务失败：${error instanceof Error ? error.message : String(error)}` })
    }
    if(kind!=='objects') lastJobId.set(sceneId, id)
  })
}

/** 场景 id → 它最近一个任务的 id（取消用） */
const lastJobId = new Map<string, string>()

export function cancelMgScene(sceneId: string): boolean {
  const id = lastJobId.get(sceneId)
  if (!id || !pending.has(id) || !worker) return false
  try {
    worker.send({ type: 'cancel', id })
    return true
  } catch {
    return false
  }
}

// ---------------------------------------------------------------------------
// 抽帧 / 渲染
// ---------------------------------------------------------------------------

/** Keep the exact authored inputs for editable clips. A later save of the same
 * MG document must not silently change earlier timeline instances. */
async function objectSource(id:string,version:number,inspect:boolean) {
  const dir=sceneDir(id)
  const history=join(dir,'_objects')
  const dest=join(history,'v'+version)
  if(existsSync(join(dest,'scene.json'))&&existsSync(join(dest,'index.html')))return dest
  const current=await readMeta(id)
  if(!current || current.version!==version)throw Error('当前 MG 场景与工程所用的版本不符，请恢复场景或重新渲染')
  if(!inspect)return dir
  await mkdir(history,{recursive:true})
  const stage=await mkdtemp(join(history,'.save-'))
  try{
    // Only authored files, never previous renders, symlinks or other snapshots.
    const copy=async(sub:string)=>{
      for(const item of await readdir(join(dir,sub),{withFileTypes:true})){
        if(item.isSymbolicLink()||!sub&&['renders','_objects'].includes(item.name))continue
        const rel=sub?sub+'/'+item.name:item.name
        if(!FILE_NAME.test(rel)||rel.includes('..'))continue
        if(item.isFile())await copyFile(join(dir,rel),join(stage,rel))
        else if(item.isDirectory()&&!sub){
          await mkdir(join(stage,rel))
          await copy(rel)
        }
      }
    }
    await copy('')
    const saved=JSON.parse(await readFile(join(stage,'scene.json'),'utf8')) as MgSceneMeta
    if(saved.id!==id||saved.version!==version||!existsSync(join(stage,'index.html'))||(await readMeta(id))?.version!==version)
      throw Error('采集期间场景已更新，请重新展开')
    await rename(stage,dest).catch(err=>{
      if(!existsSync(join(dest,'scene.json')))throw err
    })
    return dest
  }finally{
    await rm(stage,{recursive:true,force:true}).catch(()=>{})
  }
}

/** No paths, JavaScript or renderer-provided worker settings cross this endpoint. */
export async function mgSceneObjects(request: MgObjectRequest): Promise<MgObjectResult> {
  try {
    const {id,version,action,session,seconds,maxSide,state}=request
    if (!isMgSceneId(id) || !Number.isSafeInteger(version) || version<0 || !/^[a-z0-9-]{8,64}$/i.test(session) ||
      !['draw','inspect','release'].includes(action)) throw Error('场景对象请求无效')
    if (action==='release') {
      if (worker?.connected) worker.send({type:'releaseObjects',sceneId:id+'-v'+version,session})
      return {ok:true}
    }
    if (action==='draw' && (typeof seconds!=='number' || !Number.isFinite(seconds) ||
      typeof state!=='string' || state.length>2_000_000)) throw Error('对象编辑数据无效或过大')
    const folder=await objectSource(id,version,action==='inspect')
    const limit=Math.min(8192,Math.max(16,Math.round(Number(maxSide)||640)))
    const result=await runWorkerJob('objects',id,{sceneId:id+'-v'+version,sceneDir:folder,action,session,version,maxSide:limit,seconds,state},150000)
    if(!result.ok)throw Error(String(result.message||'场景对象处理失败'))
    return {ok:true,nodes:result.nodes as MgObjectNode[]|undefined,images:result.images as string[]|undefined,truncated:!!result.truncated}
  }catch(error){
    return {ok:false,message:error instanceof Error?error.message:String(error)}
  }
}

export async function mgSceneFrames(req: MgFramesRequest): Promise<MgFramesResult> {
  if (!isMgSceneId(req.id)) return { ok: false, message: '场景 id 不合法' }
  const meta = await readMeta(req.id)
  if (!meta) return { ok: false, message: `没有 id 为「${req.id}」的场景` }
  const started = Date.now()
  // 最多 24 张（和 worker 一致）：Vox2 图文片每镜抽 3 张拼成一条给模型看
  const times = (Array.isArray(req.times) ? req.times : []).filter((t) => Number.isFinite(Number(t))).map(Number).slice(0, 24)
  let msg: WorkerMessage
  try {
    msg = await runWorkerJob(
      'frames',
      req.id,
      { times, autoTimes: req.autoTimes === true, maxSide: req.maxSide ?? 640, format: req.format ?? 'jpeg' },
      180_000 + meta.duration * 4000
    )
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) }
  }
  if (!msg.ok) return { ok: false, message: String(msg.message ?? '抽帧失败'), cancelled: Boolean(msg.cancelled) }
  const result = msg as unknown as Extract<MgFramesResult, { ok: true }>
  mainLog('mg', 'info', '场景抽帧完成', { id: req.id, 张数: times.length, ms: Date.now() - started, 报错: result.errors?.length ?? 0 })
  return { ...result, ok: true, ms: Date.now() - started }
}

function masterBitrate(height: number): string {
  if (height >= 2000) return '60M'
  if (height >= 1400) return '30M'
  if (height >= 1000) return '18M'
  if (height >= 700) return '10M'
  return '6M'
}

type MasterEncoder = { codec: string; args: string[]; pixFmt: string; ext: '.mp4' | '.webm' }

const vp9 = (gop: number, alpha: boolean): MasterEncoder => ({
  codec: 'libvpx-vp9',
  args: ['-b:v', '0', '-crf', alpha ? '22' : '24', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '4', '-g', String(gop), ...(alpha ? ['-auto-alt-ref', '0'] : [])],
  pixFmt: alpha ? 'yuva420p' : 'yuv420p',
  ext: '.webm'
})

/**
 * 成片质量的编码参数。编码器沿用代理探测的结论（真编过几帧、确认能打开的那个），
 * 只把质量档调到「成品」：这些片段之后还要跟着时间线再导出一次，这里压狠了就是二次损失。
 */
async function masterEncoder(meta: MgSceneMeta): Promise<MasterEncoder> {
  const gop = Math.max(1, Math.round(meta.fps))
  if (meta.transparent) return vp9(gop, true)
  const profile: VideoEncoderProfile | null = await pickProxyEncoder(meta.height)
  const g = ['-g', String(gop)]
  switch (profile?.codec) {
    case 'h264_nvenc':
      return { codec: 'h264_nvenc', args: ['-preset', 'p5', '-tune', 'hq', '-rc', 'vbr', '-cq', '19', '-b:v', '0', '-profile:v', 'high', ...g], pixFmt: 'yuv420p', ext: '.mp4' }
    case 'h264_qsv':
      return { codec: 'h264_qsv', args: ['-preset', 'medium', '-global_quality', '20', ...g], pixFmt: 'nv12', ext: '.mp4' }
    case 'h264_amf':
      return { codec: 'h264_amf', args: ['-quality', 'quality', '-rc', 'cqp', '-qp_i', '18', '-qp_p', '20', ...g], pixFmt: 'yuv420p', ext: '.mp4' }
    case 'h264_mf':
      return { codec: 'h264_mf', args: ['-b:v', masterBitrate(meta.height), ...g], pixFmt: 'nv12', ext: '.mp4' }
    case 'libx264':
      return { codec: 'libx264', args: ['-preset', 'medium', '-crf', '18', ...g], pixFmt: 'yuv420p', ext: '.mp4' }
    case 'libopenh264':
      return { codec: 'libopenh264', args: ['-b:v', masterBitrate(meta.height), '-profile:v', 'constrained_baseline', ...g], pixFmt: 'yuv420p', ext: '.mp4' }
    default:
      return vp9(gop, false)
  }
}

const renderQueue: { tail: Promise<unknown> } = { tail: Promise.resolve() }

export async function renderMgScene(req: MgRenderRequest, onProgress?: (p: MgRenderProgress) => void): Promise<MgRenderResult> {
  if (!isMgSceneId(req.id)) return { ok: false, message: '场景 id 不合法' }
  // 同一时间只渲染一个场景：几个 WebGL 场景同时抢显卡只会一起变慢
  const run = async (): Promise<MgRenderResult> => {
    const meta = await readMeta(req.id)
    if (!meta) return { ok: false, message: `没有 id 为「${req.id}」的场景` }
    const { ffmpeg } = await resolveBinaries()
    if (!ffmpeg) return { ok: false, message: '找不到 FFmpeg，无法编码（请把 FFmpeg 放进 库 目录）' }
    const enc = await masterEncoder(meta)
    const rendersDir = join(sceneDir(meta.id), 'renders')
    await mkdir(rendersDir, { recursive: true })
    const output = join(rendersDir, `v${meta.version}-${Date.now().toString(36)}${enc.ext}`)
    const totalFrames = Math.max(1, Math.round(meta.duration * meta.fps))
    /**
     * 不透明场景截帧用 JPEG（质量 95），透明场景照旧 PNG（要 alpha）。
     * 实测同一个 249 帧的 1080p 场景：PNG 每帧 144ms、JPEG 63ms，成片肉眼看不出差别（之后还要编成 H.264）。
     * 2026-10-12 那支片子 22 次场景渲染花了 16 分钟，主要就耗在 PNG 压缩和传输上；多开几路截图反而几乎不快（36.5s vs 38.6s）。
     */
    const captureFormat = meta.transparent ? 'png' : 'jpeg'
    /**
     * 默认几路：JPEG 截帧时 2 路，PNG 和很短的场景 1 路。
     * 实测（tmp-audit/mg-bench）：711 帧的场景 1 路 47.9s、2 路 34.4s、3 路 34.1s；249 帧的 1 路 15.1s、2 路 12.3s ——
     * 2 路快 19%–28%，3 路不再变快（截图走同一个 GPU 进程，到 2 路就排满了）。PNG 时多开几路几乎不快（压缩是瓶颈）。
     */
    const defaultWorkers = captureFormat === 'jpeg' && totalFrames >= 90 ? 2 : 1
    const workers = Math.max(1, Math.min(3, Math.round(Number(req.workers) || defaultWorkers)))
    const started = Date.now()
    mainLog('mg', 'info', '开始渲染场景', { id: meta.id, name: meta.name, 帧数: totalFrames, 编码器: enc.codec, 透明: meta.transparent, 并行: workers, 截帧: captureFormat })
    let msg: WorkerMessage
    try {
      msg = await runWorkerJob('render', meta.id, { output, ffmpeg, encoder: enc, workers, captureFormat }, 60_000 + totalFrames * 3000, onProgress)
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error) }
    }
    if (!msg.ok) {
      if (!msg.cancelled) mainError('mg', '场景渲染失败', undefined, { id: meta.id, message: msg.message })
      return { ok: false, message: String(msg.message ?? '渲染失败'), cancelled: Boolean(msg.cancelled) }
    }
    if (!existsSync(output) || statSync(output).size <= 0) return { ok: false, message: '渲染结束了但没有产出文件' }
    registerMediaRoot(rendersDir)
    const ms = Date.now() - started
    const next: MgSceneMeta = { ...meta, lastRender: { path: output, version: meta.version, at: new Date().toISOString(), frames: totalFrames, ms, codec: enc.codec } }
    await writeMeta(next).catch(() => { })
    mainLog('mg', 'info', '场景渲染完成', { id: meta.id, 帧数: totalFrames, ms, 每帧ms: Math.round(ms / totalFrames), 编码器: enc.codec, MB: Math.round((statSync(output).size / 1048576) * 10) / 10 })
    return {
      ok: true,
      path: output,
      frames: totalFrames,
      fps: meta.fps,
      width: meta.width,
      height: meta.height,
      duration: totalFrames / meta.fps,
      ms,
      codec: enc.codec,
      workers: Number(msg.workers) || workers,
      errors: (msg.errors as MgRuntimeError[] | undefined) ?? [],
      warnings: (msg.warnings as string[]) ?? [],
      meta: next,
      sound: (msg.sound as MgSoundDecl | null | undefined) ?? undefined,
      events: Array.isArray(msg.events) ? (msg.events as MgAnimEvent[]) : undefined
    }
  }
  const job = renderQueue.tail.then(run, run)
  renderQueue.tail = job.catch(() => undefined)
  return job
}

/**
 * 把渲染层合成好的声音（音效点 + 配乐的混音，48k 立体声 wav）合进刚渲染出的视频：
 * 画面流原样拷贝（不重新编码），声音编成 AAC（mp4）或 Opus（带透明通道的 webm——webm 里不能放 AAC）。
 * 成功后无声的那一份删掉，场景的 lastRender 指向带声音的新文件。
 */
export async function attachMgSceneAudio(req: MgAttachAudioRequest): Promise<MgAttachAudioResult> {
  if (!isMgSceneId(req.id)) return { ok: false, message: '场景 id 不合法' }
  const meta = await readMeta(req.id)
  if (!meta) return { ok: false, message: `没有 id 为「${req.id}」的场景` }
  const rendersDir = join(sceneDir(meta.id), 'renders')
  const video = resolve(String(req.video ?? ''))
  // 只许动这个场景自己 renders 目录里的文件
  if (!video.toLowerCase().startsWith(resolve(rendersDir).toLowerCase() + '\\') && !video.toLowerCase().startsWith(resolve(rendersDir).toLowerCase() + '/')) {
    return { ok: false, message: '视频不在这个场景的渲染目录里' }
  }
  if (!existsSync(video)) return { ok: false, message: '要配声音的视频文件不在了（重新 render_mg_scene）' }
  const bytes = req.wav instanceof Uint8Array ? req.wav : new Uint8Array(req.wav as ArrayBufferLike)
  if (bytes.length <= 44) return { ok: false, message: '声音是空的' }
  const ext = video.toLowerCase().endsWith('.webm') ? '.webm' : '.mp4'
  const stem = video.slice(0, video.length - ext.length)
  const wavPath = `${stem}.wav`
  const output = `${stem}-a${ext}`
  const started = Date.now()
  try {
    await writeFile(wavPath, bytes)
    const audioArgs = ext === '.webm' ? ['-c:a', 'libopus', '-b:a', '160k'] : ['-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart']
    await runFfmpeg(
      ['-hide_banner', '-loglevel', 'error', '-y', '-i', video, '-i', wavPath, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', ...audioArgs, '-ar', '48000', '-ac', '2', output],
      undefined,
      { 用途: 'MG 场景配声音', id: meta.id }
    )
  } catch (error) {
    await rm(output, { force: true }).catch(() => undefined)
    mainError('mg', 'MG 场景的声音合不进视频', error, { id: meta.id, video })
    return { ok: false, message: `声音合进视频失败：${error instanceof Error ? error.message : String(error)}` }
  } finally {
    await rm(wavPath, { force: true }).catch(() => undefined)
  }
  if (!existsSync(output) || statSync(output).size <= 0) return { ok: false, message: '合声音结束了但没有产出文件' }
  await rm(video, { force: true }).catch(() => undefined)
  const next: MgSceneMeta = meta.lastRender ? { ...meta, lastRender: { ...meta.lastRender, path: output, audio: true } } : meta
  await writeMeta(next).catch(() => { })
  mainLog('mg', 'info', 'MG 场景已配上声音', { id: meta.id, ms: Date.now() - started, 声音KB: Math.round(bytes.length / 1024), 格式: ext })
  return { ok: true, path: output, meta: next }
}

export function shutdownMgWorker(): void {
  if (!worker) return
  try {
    worker.send({ type: 'quit' })
  } catch {
    worker.kill()
  }
}

registerDiagnosticsSection('MG 场景渲染', () => {
  const lines = [
    `渲染进程：${worker && worker.connected ? `运行中（pid ${worker.pid}）` : '未启动'}，累计启动 ${workerStarts} 次`,
    `进行中的任务：${pending.size}`,
    ...[...pending.entries()].map(([id, p]) => `  ${id} ${p.kind} 场景 ${p.sceneId} 已 ${Math.round((Date.now() - p.startedAt) / 1000)}s`)
  ]
  if (workerStderr) lines.push('最近 stderr：', workerStderr.slice(-800))
  return lines.join('\n')
})
