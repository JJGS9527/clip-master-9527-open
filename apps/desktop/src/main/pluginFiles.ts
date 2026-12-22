/**
 * 第三方插件的安装、目录管理和文件读取（方案见 方案/插件系统方案.md）。
 *
 * 位置：
 * - 已安装：`userData\plugins\<插件 id>\`（每个插件一个目录，旁边一份 .kb-install.json 记来源和哈希）；
 * - 开发目录：开发者在设置里指定的任意文件夹，直接加载、文件一改就通知渲染进程重载。
 * 启用状态和开发目录清单存在 `userData\plugin-settings.json`。
 *
 * 安全（插件不签名，这里和渲染进程的校验就是全部防线）：
 * - 只从用户亲手挑的本地文件安装，分两步：先解到暂存目录、校验、把权限和警告交给界面让用户看，确认后才装；
 * - 解压用系统 tar.exe（和模板库同一做法），解完拒绝符号链接 / 目录联接，限制文件数和大小；
 * - 渲染进程读插件文件只能按「插件 + 相对路径」读，路径按解析后的绝对路径做越界检查，只给着色器 / LUT / 文档 / 技能这几类；
 * - 脚本插件的 JS 不经过这里：它们由 kb-plugin 协议直接喂给沙箱 iframe（main/pluginHost.ts），主窗口里从不执行插件代码。
 */

import { createHash, randomBytes } from 'node:crypto'
import { createReadStream, existsSync } from 'node:fs'
import { copyFile, lstat, mkdir, open, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { basename, extname, join, relative, resolve } from 'node:path'
import { BrowserWindow, app, dialog, shell } from 'electron'
import {
  PLUGIN_FILE_EXT,
  PLUGIN_LIMITS,
  PLUGIN_MANIFEST_FILE,
  isSafeRelPath,
  parsePluginManifest,
  type PluginManifest
} from '@kb/plugin-sdk'
import {
  PLUGINS_CHANGED_CHANNEL,
  PLUGIN_READABLE_EXTS,
  type PluginActionResult,
  type PluginEntry,
  type PluginInspectResult,
  type PluginListResult,
  type PluginPrefKind,
  type PluginPrefs,
  type PluginSource,
  type PluginUpdateInfo
} from '../shared/plugins'
import { mainCount, mainError, mainLog, registerDiagnosticsSection } from './fileLog'
import { handleLogged } from './ipcLog'
import { registerMediaFiles, userDataRoot } from './paths'
import { runLogged } from './runLog'

const CAT = 'plugins'
const INSTALL_META = '.kb-install.json'
const MANIFEST_MAX_BYTES = 256 * 1024
const STAGING_TTL_MS = 30 * 60 * 1000
const WATCH_INTERVAL_MS = 1500
const WATCH_MAX_FILES = 500
const IGNORED_DIRS = new Set(['.git', 'node_modules', '.vscode', '.idea'])

// ---------------------------------------------------------------------------
// 路径与设置
// ---------------------------------------------------------------------------

export function pluginsRoot(): string {
  return join(userDataRoot(), 'plugins')
}

/**
 * 随软件自带的插件放在哪（每个插件一个子目录，里面有 plugin.json）：
 * - 安装版 / 便携版：resources\plugins（electron-builder 从 out/bundled-plugins 带进来，见 packaging/stage-plugins.mjs）；
 * - 开发版：先读仓库里的 plugins 目录（改了马上生效），没有再读 stage-plugins.mjs 暂存的 out/bundled-plugins（单独拷出去的测试构建）。
 * 返回第一个存在的目录；都没有返回 null。
 */
export function bundledPluginsRoot(): string | null {
  const candidates = app.isPackaged
    ? [join(process.resourcesPath, 'plugins')]
    : [join(app.getAppPath(), '..', '..', 'plugins'), join(app.getAppPath(), 'out', 'bundled-plugins')]
  return candidates.find((dir) => existsSync(dir)) ?? null
}

/** 1.2.10 > 1.2.9；写坏的按 0 算 */
function compareVersions(a: string, b: string): number {
  const pa = a.split(/[.+-]/).map((part) => Number.parseInt(part, 10) || 0)
  const pb = b.split(/[.+-]/).map((part) => Number.parseInt(part, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (diff) return diff
  }
  return 0
}

/** 技能文件的名字：frontmatter 的 name，没写就用目录名 / 文件名（和渲染进程 pluginTools.ts 的取法一致） */
async function skillNameOfFile(dir: string, rel: string): Promise<string> {
  const parts = rel.split('/')
  const file = parts[parts.length - 1] ?? ''
  const fallback = (file.toLowerCase() === 'skill.md' ? (parts[parts.length - 2] ?? '') : file.replace(/\.md$/i, '')).toLowerCase()
  try {
    const text = await readFile(resolve(dir, ...parts), 'utf8')
    const front = /^---\s*\r?\n([\s\S]*?)\r?\n---/.exec(text.replace(/^\uFEFF/, ''))
    const name = front ? /^name:\s*["']?([^"'\r\n]+?)["']?\s*$/m.exec(front[1])?.[1]?.trim() : ''
    return name || fallback
  } catch {
    return fallback
  }
}

/**
 * 自带插件的技能默认启用：第一次见到就替用户打开（记进 autoSkills），之后用户关掉了就不再打开。
 * 用户装的第三方插件不走这里，照旧要看过全文、手动启用。返回设置有没有改。
 */
async function enableBundledSkills(entries: PluginEntry[], settings: PluginSettings): Promise<boolean> {
  const add: string[] = []
  for (const entry of entries) {
    if (entry.source !== 'bundled' || !entry.manifest || entry.shadowed) continue
    for (const rel of entry.skills) {
      const key = `${entry.id}/${await skillNameOfFile(entry.dir, rel)}`
      if (!settings.autoSkills.includes(key)) add.push(key)
    }
  }
  if (!add.length) return false
  await writeSettings({ ...settings, skills: [...new Set([...settings.skills, ...add])], autoSkills: [...settings.autoSkills, ...add] })
  mainLog(CAT, 'info', '自带插件的技能默认启用', { 技能: add })
  return true
}

async function ensureRoot(): Promise<string> {
  const root = pluginsRoot()
  if (!existsSync(root)) await mkdir(root, { recursive: true })
  return root
}

function settingsFile(): string {
  return join(userDataRoot(), 'plugin-settings.json')
}

/**
 * autoSkills：随软件自带的插件里、已经替用户自动启用过一次的技能（`<插件 id>/<技能名>`）。
 * 自带插件是软件自己的，技能默认就开着；记下来是为了用户之后手动关掉时，下次启动不再给他打开。
 */
type PluginSettings = { disabled: string[]; devDirs: string[]; autoSkills: string[] } & PluginPrefs

let settingsCache: PluginSettings | null = null

const stringList = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [])

async function readSettings(): Promise<PluginSettings> {
  if (settingsCache) return settingsCache
  try {
    const raw = JSON.parse(await readFile(settingsFile(), 'utf8')) as Record<string, unknown>
    const ai: Record<string, boolean> = {}
    if (raw.ai && typeof raw.ai === 'object' && !Array.isArray(raw.ai)) {
      for (const [key, value] of Object.entries(raw.ai as Record<string, unknown>)) if (typeof value === 'boolean') ai[key] = value
    }
    settingsCache = {
      disabled: stringList(raw.disabled),
      devDirs: stringList(raw.devDirs),
      ai,
      pinned: stringList(raw.pinned),
      skills: stringList(raw.skills),
      autoSkills: stringList(raw.autoSkills)
    }
  } catch {
    // 没有设置文件 = 全部启用、没有开发目录
    settingsCache = { disabled: [], devDirs: [], autoSkills: [], ai: {}, pinned: [], skills: [] }
  }
  return settingsCache
}

function prefsOf(settings: PluginSettings): PluginPrefs {
  return { ai: { ...settings.ai }, pinned: [...settings.pinned], skills: [...settings.skills] }
}

/** updateUrl 查到的新版本（main/pluginHost.ts 维护，这里只在列插件时附上） */
let updateSource: (id: string, version: string) => PluginUpdateInfo | undefined = () => undefined

export function setPluginUpdateSource(source: (id: string, version: string) => PluginUpdateInfo | undefined): void {
  updateSource = source
}

async function writeSettings(next: PluginSettings): Promise<boolean> {
  settingsCache = next
  try {
    await writeFile(settingsFile(), JSON.stringify(next, null, 2), 'utf8')
    return true
  } catch (error) {
    mainError(CAT, '插件设置写盘失败（本次会话生效，重启后回到上一次保存的值）', error)
    return false
  }
}

/** 安装时写在插件目录里的来源记录（kb-plugin 协议不下发它） */
export const PLUGIN_INSTALL_META = INSTALL_META

/** target 必须在 root 里面（防 ../ 穿越）。target 等于 root 也算不在里面 */
export function inside(root: string, target: string): boolean {
  const rel = relative(resolve(root), resolve(target))
  return Boolean(rel) && !rel.startsWith('..') && !rel.includes(':')
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function broadcastChanged(reason: string): void {
  mainLog(CAT, 'debug', '通知渲染进程重新加载插件', { 原因: reason })
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.send(PLUGINS_CHANGED_CHANNEL, { reason })
  }
}

// ---------------------------------------------------------------------------
// 读插件目录
// ---------------------------------------------------------------------------

async function readManifest(dir: string): Promise<{ raw: unknown } | { error: string }> {
  const path = join(dir, PLUGIN_MANIFEST_FILE)
  try {
    const info = await stat(path)
    if (!info.isFile()) return { error: `${PLUGIN_MANIFEST_FILE} 不是文件` }
    if (info.size > MANIFEST_MAX_BYTES) return { error: `${PLUGIN_MANIFEST_FILE} 太大（超过 256 KB）` }
    const text = (await readFile(path, 'utf8')).replace(/^\uFEFF/, '')
    return { raw: JSON.parse(text) as unknown }
  } catch (error) {
    return { error: existsSync(path) ? `${PLUGIN_MANIFEST_FILE} 读不出来或不是合法 JSON：${errorText(error)}` : `找不到 ${PLUGIN_MANIFEST_FILE}` }
  }
}

async function listDocs(dir: string, docsDir: string | undefined): Promise<{ docs: string[]; error?: string }> {
  if (!docsDir) return { docs: [] }
  const full = resolve(dir, ...docsDir.split('/'))
  if (!inside(dir, full) || !existsSync(full)) return { docs: [], error: `contributes.content.docs：找不到目录 ${docsDir}` }
  try {
    const names = (await readdir(full)).filter((name) => name.toLowerCase().endsWith('.json')).sort()
    if (names.length > PLUGIN_LIMITS.docs) return { docs: [], error: `contributes.content.docs：文档太多（${names.length} 份，上限 ${PLUGIN_LIMITS.docs}）` }
    return { docs: names.map((name) => `${docsDir}/${name}`) }
  } catch (error) {
    return { docs: [], error: `contributes.content.docs：读不出目录（${errorText(error)}）` }
  }
}

/** 插件技能：<skills 目录>/<名字>.md 或 <skills 目录>/<名字>/SKILL.md（和 kb-plugin validate 同一规则） */
/** 一个技能最多带几份引用（和自定义技能的 SKILL_REFS_MAX 一致） */
const SKILL_REFS_MAX = 30

/**
 * 插件技能：<skills 目录>/<名字>.md 或 <skills 目录>/<名字>/SKILL.md（和 kb-plugin validate 同一规则）。
 * 目录式技能可以带引用文档 <名字>/references/*.md（load_skill(name, ref) 按需取，同自定义技能）。
 */
async function listSkills(dir: string, skillsDir: string | undefined): Promise<{ skills: string[]; refs: string[]; error?: string }> {
  if (!skillsDir) return { skills: [], refs: [] }
  const full = resolve(dir, ...skillsDir.split('/'))
  if (!inside(dir, full) || !existsSync(full)) return { skills: [], refs: [], error: `contributes.content.skills：找不到目录 ${skillsDir}` }
  try {
    const skills: string[] = []
    const refs: string[] = []
    for (const entry of await readdir(full, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) skills.push(`${skillsDir}/${entry.name}`)
      else if (entry.isDirectory() && existsSync(join(full, entry.name, 'SKILL.md'))) {
        skills.push(`${skillsDir}/${entry.name}/SKILL.md`)
        const refDir = join(full, entry.name, 'references')
        if (!existsSync(refDir)) continue
        const names = (await readdir(refDir, { withFileTypes: true }))
          .filter((item) => item.isFile() && item.name.toLowerCase().endsWith('.md'))
          .map((item) => item.name)
          .sort()
        if (names.length > SKILL_REFS_MAX) {
          return { skills: [], refs: [], error: `${skillsDir}/${entry.name}/references：引用太多（${names.length} 份，上限 ${SKILL_REFS_MAX}）` }
        }
        refs.push(...names.map((name) => `${skillsDir}/${entry.name}/references/${name}`))
      }
    }
    if (skills.length > 50) return { skills: [], refs: [], error: `contributes.content.skills：技能太多（${skills.length} 个，上限 50）` }
    return { skills: skills.sort(), refs }
  } catch (error) {
    return { skills: [], refs: [], error: `contributes.content.skills：读不出目录（${errorText(error)}）` }
  }
}

/** 版式里能引用的图片类型（插件目录里的；不放 svg：它能内嵌脚本和外链） */
const DOC_IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.avif']
const DOC_IMAGE_MAX = 200

/**
 * 版式描述（MotionDoc）里引用的插件图片：图片图层 `props.src` 写的字符串、`type:"image"` 参数的默认值。
 * 写的是插件目录里的相对路径（和 plugin.json 里别的路径一样，用 / 分隔、从插件根目录算）。
 *
 * - 只放行真的被引用、真的在插件目录里的那几个图片文件（registerMediaFiles 按文件放行，不放行目录）；
 * - 写了本机绝对路径（C:\…、\\server\…、/…）的报错：别人电脑上没有这个文件，也不该让插件借版式去读插件目录以外的东西；
 * - 找不到的、不是图片的、太大的报错，插件详情里能看到。
 * 返回 相对路径 → 绝对路径，渲染进程装载版式时把相对路径换成它。
 */
async function checkDocImages(
  dir: string,
  docs: string[],
  grant: boolean
): Promise<{ images: PluginEntry['docImages']; issues: PluginEntry['docIssues']; errors: string[] }> {
  const images: PluginEntry['docImages'] = {}
  // 每份版式自己的问题：只让那一份装不上，不连累整个插件
  const issues: PluginEntry['docIssues'] = {}
  const errors: string[] = []
  const fail = (doc: string, message: string): void => {
    ; (issues[doc] ??= []).push(message)
  }
  const refs = new Map<string, { doc: string; where: string }>()
  const note = (value: unknown, doc: string, where: string): void => {
    if (typeof value !== 'string' || !value.trim()) return
    const raw = value.trim()
    if (/^[a-zA-Z]:[\\/]/.test(raw) || raw.startsWith('\\\\') || raw.startsWith('/')) {
      fail(doc, `${where} 写了本机绝对路径「${raw.slice(0, 80)}」。插件里的图片要放进插件目录，写相对路径（例如 docs/images/logo.png）`)
      return
    }
    // 不像路径的（素材位的占位写法、空串）不管；像路径的才当插件图片
    if (!/[\\/]/.test(raw) && !DOC_IMAGE_EXTS.some((ext) => raw.toLowerCase().endsWith(ext))) return
    if (!refs.has(raw)) refs.set(raw, { doc, where })
  }
  const walk = (layers: unknown, doc: string, path: string): void => {
    if (!Array.isArray(layers)) return
    layers.forEach((layer, index) => {
      if (!layer || typeof layer !== 'object') return
      const record = layer as Record<string, unknown>
      const here = `${path}[${index}]`
      const props = record.props && typeof record.props === 'object' ? (record.props as Record<string, unknown>) : {}
      if (record.type === 'image') note(props.src, doc, `${here}.props.src`)
      walk(record.children, doc, `${here}.children`)
    })
  }
  for (const rel of docs) {
    let parsed: unknown
    try {
      parsed = JSON.parse((await readFile(resolve(dir, ...rel.split('/')), 'utf8')).replace(/^\uFEFF/, ''))
    } catch {
      continue // JSON 坏了：渲染进程装载时会报，这里不重复
    }
    if (!parsed || typeof parsed !== 'object') continue
    const doc = parsed as Record<string, unknown>
    walk(doc.layers, rel, 'layers')
    if (Array.isArray(doc.params)) {
      doc.params.forEach((param, index) => {
        if (param && typeof param === 'object' && (param as Record<string, unknown>).type === 'image') {
          note((param as Record<string, unknown>).default, rel, `params[${index}].default`)
        }
      })
    }
  }
  if (refs.size > DOC_IMAGE_MAX) return { images, issues, errors: [...errors, `版式里引用的图片太多（${refs.size} 个，上限 ${DOC_IMAGE_MAX}）`] }
  for (const [raw, { doc, where }] of refs) {
    const rel = raw.replace(/\\/g, '/').replace(/^\.\//, '')
    if (!isSafeRelPath(rel)) {
      fail(doc, `${where}：图片路径「${raw.slice(0, 80)}」要是插件目录里的相对路径（用 / 分隔，不能有 ..）`)
      continue
    }
    if (!DOC_IMAGE_EXTS.some((ext) => rel.toLowerCase().endsWith(ext))) {
      fail(doc, `${where}：「${rel}」不是支持的图片（${DOC_IMAGE_EXTS.join(' / ')}）`)
      continue
    }
    const full = resolve(dir, ...rel.split('/'))
    if (!inside(dir, full) || !existsSync(full)) {
      fail(doc, `${where}：找不到图片 ${rel}`)
      continue
    }
    try {
      const info = await stat(full)
      if (!info.isFile()) {
        fail(doc, `${where}：${rel} 不是文件`)
        continue
      }
      if (info.size > PLUGIN_LIMITS.fileBytes) {
        fail(doc, `${where}：${rel} 太大（上限 ${PLUGIN_LIMITS.fileBytes / 1048576} MB）`)
        continue
      }
    } catch (error) {
      fail(doc, `${where}：读不出 ${rel}（${errorText(error)}）`)
      continue
    }
    images[raw] = full
  }
  if (grant) registerMediaFiles(Object.values(images))
  return { images, issues, errors }
}

/**
 * 剪辑风格引用的文件（配方、样片、海报）要真的在插件目录里。
 * 样片和海报只放行这几个文件本身给预览窗口播（registerMediaFiles），不放行插件目录。
 */
function checkStyles(dir: string, manifest: PluginManifest, grant: boolean): { media: PluginEntry['styleMedia']; errors: string[] } {
  const media: PluginEntry['styleMedia'] = []
  const errors: string[] = []
  manifest.contributes.styles.forEach((style, index) => {
    const at = (rel: string | undefined, field: string): string | undefined => {
      if (!rel) return undefined
      const full = resolve(dir, ...rel.split('/'))
      if (!inside(dir, full) || !existsSync(full)) {
        errors.push(`contributes.styles[${index}].${field}：找不到文件 ${rel}`)
        return undefined
      }
      return full
    }
    at(style.recipe, 'recipe')
    const video = at(style.preview, 'preview')
    const poster = at(style.poster, 'poster')
    if (grant) registerMediaFiles([video, poster].filter((item): item is string => Boolean(item)))
    media.push({ id: style.id, ...(video ? { video } : {}), ...(poster ? { poster } : {}) })
  })
  return { media, errors }
}

async function readInstallMeta(dir: string): Promise<{ sha256?: string; installedAt?: string; sourceName?: string }> {
  try {
    const raw = JSON.parse(await readFile(join(dir, INSTALL_META), 'utf8')) as Record<string, unknown>
    return {
      sha256: typeof raw.sha256 === 'string' ? raw.sha256 : undefined,
      installedAt: typeof raw.installedAt === 'string' ? raw.installedAt : undefined,
      sourceName: typeof raw.sourceName === 'string' ? raw.sourceName : undefined
    }
  } catch {
    return {}
  }
}

async function loadEntry(dir: string, source: PluginSource, disabled: ReadonlySet<string>): Promise<PluginEntry> {
  const fallbackId = basename(dir)
  const base = {
    source,
    dir,
    errors: [] as string[],
    warnings: [] as string[],
    injectionHints: [] as string[],
    docs: [] as string[],
    skills: [] as string[],
    skillRefs: [] as string[],
    styleMedia: [] as PluginEntry['styleMedia'],
    docImages: {} as PluginEntry['docImages'],
    docIssues: {} as PluginEntry['docIssues'],
    aiFlagged: [] as string[],
    ...(source === 'installed' ? await readInstallMeta(dir) : {})
  }
  const manifest = await readManifest(dir)
  if ('error' in manifest) {
    return { ...base, key: `${source}:${source === 'dev' ? dir : fallbackId}`, id: fallbackId, enabled: false, manifest: null, errors: [manifest.error] }
  }
  const parsed = parsePluginManifest(manifest.raw, { appVersion: app.getVersion() })
  const id = parsed.manifest?.id ?? fallbackId
  const docs = parsed.manifest ? await listDocs(dir, parsed.manifest.contributes.content.docs) : { docs: [] }
  const skills = parsed.manifest ? await listSkills(dir, parsed.manifest.contributes.content.skills) : { skills: [], refs: [] }
  const styles = parsed.manifest ? checkStyles(dir, parsed.manifest, !disabled.has(id)) : { media: [], errors: [] }
  const docImages = await checkDocImages(dir, docs.docs, !disabled.has(id))
  const errors = [...parsed.errors, ...(docs.error ? [docs.error] : []), ...(skills.error ? [skills.error] : []), ...styles.errors, ...docImages.errors]
  const update = source === 'installed' && parsed.manifest ? updateSource(id, parsed.manifest.version) : undefined
  return {
    ...base,
    key: `${source}:${source === 'dev' ? dir : id}`,
    id,
    enabled: !disabled.has(id),
    manifest: errors.length ? null : (parsed.manifest ?? null),
    errors,
    warnings: parsed.warnings,
    injectionHints: parsed.injectionHints,
    docs: docs.docs,
    skills: skills.skills,
    skillRefs: skills.refs,
    styleMedia: styles.media,
    docImages: docImages.images,
    docIssues: docImages.issues,
    aiFlagged: parsed.aiFlagged,
    ...(update ? { update } : {})
  }
}

/** 最近一次列出来的插件：key → 目录（读文件时按它定位，不信任渲染进程传来的目录） */
let lastListing = new Map<string, PluginEntry>()

export async function listPlugins(): Promise<PluginListResult> {
  const root = await ensureRoot()
  const settings = await readSettings()
  const disabled = new Set(settings.disabled)
  const entries: PluginEntry[] = []
  let names: string[] = []
  try {
    names = await readdir(root)
  } catch (error) {
    mainError(CAT, '读不出插件目录', error, { root })
  }
  for (const name of names) {
    // 点开头的是暂存 / 替换中的目录
    if (name.startsWith('.')) continue
    const dir = join(root, name)
    try {
      if (!(await lstat(dir)).isDirectory()) continue
    } catch {
      continue
    }
    entries.push(await loadEntry(dir, 'installed', disabled))
  }
  for (const dir of settings.devDirs) {
    if (!existsSync(dir)) {
      entries.push({
        key: `dev:${dir}`,
        id: basename(dir),
        source: 'dev',
        dir,
        enabled: false,
        manifest: null,
        errors: ['开发目录不存在了（被移动或删除）'],
        warnings: [],
        injectionHints: [],
        docs: [],
        skills: [],
        skillRefs: [],
        styleMedia: [],
        docImages: {},
        docIssues: {},
        aiFlagged: []
      })
      continue
    }
    entries.push(await loadEntry(dir, 'dev', disabled))
  }
  // 随软件自带的插件（只认有 plugin.json 的子目录：仓库的 plugins 目录里还放着开发自检脚本）
  const bundledRoot = bundledPluginsRoot()
  if (bundledRoot) {
    let bundledNames: string[] = []
    try {
      bundledNames = await readdir(bundledRoot)
    } catch (error) {
      mainError(CAT, '读不出自带插件目录', error, { bundledRoot })
    }
    for (const name of bundledNames) {
      const dir = join(bundledRoot, name)
      if (name.startsWith('.') || !existsSync(join(dir, PLUGIN_MANIFEST_FILE))) continue
      entries.push(await loadEntry(dir, 'bundled', disabled))
    }
  }
  // 同 id 只加载一份：开发目录优先；安装的和自带的取版本高的（一样高用安装的：用户自己装的那份）
  const devIds = new Set(entries.filter((item) => item.source === 'dev' && item.manifest).map((item) => item.id))
  for (const entry of entries) {
    if (entry.source !== 'dev' && devIds.has(entry.id)) {
      entry.shadowed = true
      entry.shadowedBy = 'dev'
    }
  }
  for (const bundled of entries.filter((item) => item.source === 'bundled' && item.manifest && !item.shadowed)) {
    const installed = entries.find((item) => item.source === 'installed' && item.id === bundled.id && item.manifest && !item.shadowed)
    if (!installed?.manifest || !bundled.manifest) continue
    if (compareVersions(bundled.manifest.version, installed.manifest.version) > 0) {
      installed.shadowed = true
      installed.shadowedBy = 'bundled'
    } else {
      bundled.shadowed = true
      bundled.shadowedBy = 'installed'
    }
  }
  lastListing = new Map(entries.map((entry) => [entry.key, entry]))
  mainCount('plugins.list')
  await enableBundledSkills(entries, settings)
  return { root, plugins: entries, prefs: prefsOf(await readSettings()) }
}

/** 最近一次列出来的全部插件（诊断 / 更新检查用） */
export function listedPlugins(): PluginEntry[] {
  return [...lastListing.values()]
}

/**
 * 按插件 id 找正在生效的那一份（启用、清单没错、没被开发目录覆盖）。
 * kb-plugin 协议和插件的主进程服务（存储、联网、文件）都按它定位插件，不信任渲染进程传来的目录和权限。
 */
export function activePluginEntry(id: unknown): PluginEntry | null {
  if (typeof id !== 'string' || !id) return null
  for (const entry of lastListing.values()) {
    if (entry.id === id && entry.manifest && entry.enabled && !entry.shadowed) return entry
  }
  return null
}

export async function setPluginPref(kind: unknown, key: unknown, value: unknown): Promise<PluginActionResult> {
  if (typeof key !== 'string' || !key || key.length > 200) return { ok: false, message: '参数不对' }
  const settings = await readSettings()
  const toggle = (list: string[], on: boolean): string[] => (on ? [...new Set([...list, key])] : list.filter((item) => item !== key))
  switch (kind as PluginPrefKind) {
    case 'ai': {
      const ai = { ...settings.ai }
      if (typeof value === 'boolean') ai[key] = value
      else delete ai[key]
      await writeSettings({ ...settings, ai })
      break
    }
    case 'pinned':
      await writeSettings({ ...settings, pinned: toggle(settings.pinned, value === true) })
      break
    case 'skill':
      await writeSettings({ ...settings, skills: toggle(settings.skills, value === true) })
      break
    default:
      return { ok: false, message: `未知设置：${String(kind)}` }
  }
  mainLog(CAT, 'info', '插件设置已改', { 项: kind, key, value })
  broadcastChanged(`pref:${String(kind)}`)
  return { ok: true, message: '已保存' }
}

/** 渲染进程读插件里的一个文件（着色器、LUT、文档），返回文本 */
export async function readPluginFile(key: unknown, rel: unknown): Promise<{ ok: boolean; message: string; text?: string }> {
  if (typeof key !== 'string' || typeof rel !== 'string') return { ok: false, message: '参数不对' }
  const entry = lastListing.get(key)
  if (!entry) return { ok: false, message: '找不到这个插件（先刷新插件列表）' }
  if (!isSafeRelPath(rel)) return { ok: false, message: `路径不安全：${rel}` }
  const ext = extname(rel).toLowerCase()
  if (!(PLUGIN_READABLE_EXTS as readonly string[]).includes(ext)) return { ok: false, message: `这类文件不给读：${rel}` }
  const full = resolve(entry.dir, ...rel.split('/'))
  if (!inside(entry.dir, full)) return { ok: false, message: `路径跑到了插件目录外面：${rel}` }
  try {
    const info = await lstat(full)
    if (info.isSymbolicLink()) return { ok: false, message: `不读符号链接：${rel}` }
    if (!info.isFile()) return { ok: false, message: `不是文件：${rel}` }
    if (info.size > PLUGIN_LIMITS.fileBytes) return { ok: false, message: `文件太大：${rel}` }
    return { ok: true, message: '', text: await readFile(full, 'utf8') }
  } catch (error) {
    return { ok: false, message: existsSync(full) ? `读不出来：${rel}（${errorText(error)}）` : `找不到文件：${rel}` }
  }
}

// ---------------------------------------------------------------------------
// 安装：暂存 → 校验 → 用户确认 → 落位
// ---------------------------------------------------------------------------

function tarCommand(): string {
  if (process.platform === 'win32') {
    const sys = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')
    if (existsSync(sys)) return sys
  }
  return 'tar'
}

/** 递归统计文件（顺带拒绝符号链接 / 目录联接） */
async function scanTree(dir: string): Promise<{ files: number; bytes: number; link?: string; tooMany?: boolean }> {
  const stack = [dir]
  let files = 0
  let bytes = 0
  while (stack.length) {
    const current = stack.pop() as string
    let names: string[] = []
    try {
      names = await readdir(current)
    } catch {
      continue
    }
    for (const name of names) {
      const path = join(current, name)
      const info = await lstat(path)
      if (info.isSymbolicLink()) return { files, bytes, link: path }
      if (info.isDirectory()) stack.push(path)
      else {
        files += 1
        bytes += info.size
        if (files > PLUGIN_LIMITS.files) return { files, bytes, tooMany: true }
      }
    }
  }
  return { files, bytes }
}

function sha256File(path: string): Promise<string> {
  return new Promise((resolvePromise, reject) => {
    const hash = createHash('sha256')
    const stream = createReadStream(path)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('error', reject)
    stream.on('end', () => resolvePromise(hash.digest('hex')))
  })
}

type Staged = { dir: string; pluginRoot: string; manifest: PluginManifest; sha256: string; sourceName: string; at: number }
const staged = new Map<string, Staged>()

async function removeQuietly(path: string): Promise<void> {
  try {
    await rm(path, { recursive: true, force: true })
  } catch (error) {
    mainLog(CAT, 'warn', '清理临时文件失败（下次启动会再清）', { path, detail: errorText(error) })
  }
}

async function sweepStaging(): Promise<void> {
  const now = Date.now()
  for (const [id, item] of [...staged]) {
    if (now - item.at < STAGING_TTL_MS) continue
    staged.delete(id)
    await removeQuietly(item.dir)
  }
}

/** 启动时清掉上次留下的暂存 / 替换目录 */
async function sweepLeftovers(): Promise<void> {
  const root = pluginsRoot()
  if (!existsSync(root)) return
  for (const name of await readdir(root).catch(() => [] as string[])) {
    if (name.startsWith('.staging-') || name.startsWith('.old-')) await removeQuietly(join(root, name))
  }
}

function fail(message: string, extra: Partial<PluginInspectResult> = {}): PluginInspectResult {
  return { ok: false, message, errors: [], warnings: [], injectionHints: [], aiFlagged: [], ...extra }
}

/**
 * 解压之前先读 zip 的中央目录核一遍（2026-11 加固）。
 *
 * 原来是 tar 先整包解完、再统计文件数和总大小：
 * - 一个 200 MB 的高压缩比包（解压炸弹）在被拦下之前就已经把 userData 所在的盘写满了；
 * - 系统 tar（bsdtar）会自动识别格式，tar / cpio / 7z / rar 改个扩展名照样被解开，链接条目在 tar 格式里很常见。
 * 现在：只认 zip（文件头 PK\x03\x04），按中央目录逐条查名字（不许 ..、绝对路径、盘符）、类型（不许符号链接）、
 * 条目数和解压后的总大小，全部合格才交给 tar 解。
 */
async function precheckZip(path: string): Promise<string | null> {
  const handle = await open(path, 'r')
  try {
    const size = (await handle.stat()).size
    const head = Buffer.alloc(4)
    await handle.read(head, 0, 4, 0)
    if (head.readUInt32LE(0) !== 0x04034b50) return '不是 zip 格式的插件包'
    // 中央目录结尾记录（EOCD）在文件末尾，后面最多跟 64 KB 的注释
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
    if (eocd < 0) return 'zip 结构不完整（找不到中央目录）'
    const entries = tail.readUInt16LE(eocd + 10)
    const dirSize = tail.readUInt32LE(eocd + 12)
    const dirOffset = tail.readUInt32LE(eocd + 16)
    if (entries === 0xffff || dirSize === 0xffffffff || dirOffset === 0xffffffff) return '不支持 zip64 格式的插件包'
    if (entries > PLUGIN_LIMITS.files) return `插件包里的文件太多（${entries} 个，上限 ${PLUGIN_LIMITS.files}）`
    if (dirOffset + dirSize > size) return 'zip 结构不完整（中央目录越界）'
    const dir = Buffer.alloc(dirSize)
    await handle.read(dir, 0, dirSize, dirOffset)
    let at = 0
    let total = 0
    for (let n = 0; n < entries; n += 1) {
      if (at + 46 > dir.length || dir.readUInt32LE(at) !== 0x02014b50) return 'zip 中央目录损坏'
      const uncompressed = dir.readUInt32LE(at + 24)
      const nameLen = dir.readUInt16LE(at + 28)
      const extraLen = dir.readUInt16LE(at + 30)
      const commentLen = dir.readUInt16LE(at + 32)
      const madeBy = dir.readUInt8(at + 5)
      const external = dir.readUInt32LE(at + 38)
      const name = dir.subarray(at + 46, at + 46 + nameLen).toString('utf8')
      at += 46 + nameLen + extraLen + commentLen
      const unix = madeBy === 3 ? (external >>> 16) & 0xf000 : 0
      if (unix === 0xa000) return `插件包里有符号链接（${name.slice(0, 80)}），已拒绝`
      const clean = name.replace(/\\/g, '/')
      if (/^\//.test(clean) || /^[A-Za-z]:/.test(clean) || clean.split('/').includes('..')) return `插件包里有不安全的路径（${name.slice(0, 80)}），已拒绝`
      total += uncompressed
      if (total > PLUGIN_LIMITS.packageBytes * 2) return `插件包解开后太大（超过 ${(PLUGIN_LIMITS.packageBytes * 2) / 1048576} MB）`
    }
    return null
  } finally {
    await handle.close()
  }
}

/** 插件声明的联网域名（net:xxx） */
function netDomainsOf(manifest: PluginManifest): string[] {
  return manifest.permissions.filter((item) => item.startsWith('net:')).map((item) => item.slice(4).toLowerCase())
}

/** 解开一个插件包到暂存目录并校验。校验通过返回 stagingId，等用户确认后 installStaged */
export async function inspectPluginPackage(source: string): Promise<PluginInspectResult> {
  await sweepStaging()
  if (typeof source !== 'string' || !source) return fail('没有选文件')
  const ext = extname(source).toLowerCase()
  if (ext !== `.${PLUGIN_FILE_EXT}` && ext !== '.zip') return fail(`插件包的扩展名应该是 .${PLUGIN_FILE_EXT}`)
  let size = 0
  try {
    const info = await stat(source)
    if (!info.isFile()) return fail('选的不是文件')
    size = info.size
  } catch {
    return fail('文件不存在')
  }
  if (size > PLUGIN_LIMITS.packageBytes) return fail(`插件包太大（${(size / 1048576).toFixed(1)} MB，上限 ${PLUGIN_LIMITS.packageBytes / 1048576} MB）`)
  const root = await ensureRoot()
  const tag = `.staging-${randomBytes(6).toString('hex')}`
  const dir = join(root, tag)
  const archive = join(root, `${tag}.zip`)
  let keep = false
  try {
    const sha256 = await sha256File(source)
    const rejected = await precheckZip(source).catch((error: unknown) => `读不了插件包：${errorText(error)}`)
    if (rejected) {
      mainCount('plugins.precheckRejected')
      mainLog(CAT, 'warn', '插件包预检没通过，没有解压', { source, 原因: rejected })
      return fail(rejected)
    }
    // 先复制成 ASCII 名字再解：tar 只拿相对路径（同模板库的做法）
    await copyFile(source, archive)
    await mkdir(dir, { recursive: true })
    const run = await runLogged('plugins:extract', tarCommand(), ['-x', '-f', `${tag}.zip`, '-C', tag], {
      spawn: { cwd: root },
      timeoutMs: 10 * 60 * 1000,
      slowMs: 30_000,
      data: { source }
    })
    if (!run.ok) {
      return fail(run.spawnError ? '这台电脑上没有系统自带的 tar.exe（Windows 10 1803 以前的版本没有），装不了插件包' : '解不开这个文件（不是插件包，或者已经损坏）')
    }
    const tree = await scanTree(dir)
    if (tree.link) {
      mainLog(CAT, 'warn', '插件包里有符号链接 / 目录联接，拒绝安装', { source, link: tree.link })
      return fail('这个插件包里有不安全的内容（链接），已拒绝安装')
    }
    if (tree.tooMany) return fail(`插件包里的文件太多（超过 ${PLUGIN_LIMITS.files} 个）`)
    if (tree.bytes > PLUGIN_LIMITS.packageBytes * 2) return fail('插件包解开后太大')
    // plugin.json 在根目录；有的打包工具会多包一层文件夹，那就进那一层
    let pluginRoot = dir
    if (!existsSync(join(dir, PLUGIN_MANIFEST_FILE))) {
      const top = (await readdir(dir)).filter((name) => !name.startsWith('__MACOSX'))
      if (top.length === 1 && existsSync(join(dir, top[0], PLUGIN_MANIFEST_FILE))) pluginRoot = join(dir, top[0])
      else return fail(`不是插件包：里面没有 ${PLUGIN_MANIFEST_FILE}`)
    }
    const manifestRaw = await readManifest(pluginRoot)
    if ('error' in manifestRaw) return fail(manifestRaw.error)
    const parsed = parsePluginManifest(manifestRaw.raw, { appVersion: app.getVersion() })
    const docs = parsed.manifest ? await listDocs(pluginRoot, parsed.manifest.contributes.content.docs) : { docs: [] }
    const skills = parsed.manifest ? await listSkills(pluginRoot, parsed.manifest.contributes.content.skills) : { skills: [], refs: [] }
    const styles = parsed.manifest ? checkStyles(pluginRoot, parsed.manifest, false) : { media: [], errors: [] }
    const docImages = await checkDocImages(pluginRoot, docs.docs, false)
    const errors = [...parsed.errors, ...(docs.error ? [docs.error] : []), ...(skills.error ? [skills.error] : []), ...styles.errors, ...docImages.errors]
    const base = {
      sourcePath: source,
      sha256,
      sizeBytes: size,
      fileCount: tree.files,
      errors,
      // 某份版式的图片有问题：那一份装不上，其余照常 —— 安装前当提醒摊给用户看
      warnings: [...parsed.warnings, ...Object.entries(docImages.issues).flatMap(([doc, list]) => list.map((item) => `${doc}：${item}（这份版式不会装载）`))],
      injectionHints: parsed.injectionHints,
      aiFlagged: parsed.aiFlagged
    }
    if (errors.length || !parsed.manifest) {
      return { ok: false, message: '插件包校验没通过', ...base, ...(parsed.manifest ? { manifest: parsed.manifest } : {}) }
    }
    const manifest = parsed.manifest
    let existing: PluginInspectResult['existing']
    const installedDir = join(root, manifest.id)
    if (existsSync(join(installedDir, PLUGIN_MANIFEST_FILE))) {
      const old = await readManifest(installedDir)
      const oldParsed = 'raw' in old ? parsePluginManifest(old.raw) : null
      const oldManifest = oldParsed?.manifest
      if (oldManifest) {
        existing = {
          version: oldManifest.version,
          author: oldManifest.author.name,
          ...(oldManifest.homepage ? { homepage: oldManifest.homepage } : {}),
          identityChanged: oldManifest.author.name !== manifest.author.name || (oldManifest.homepage ?? '') !== (manifest.homepage ?? ''),
          permissions: oldManifest.permissions
        }
      }
    }
    const stagingId = tag.slice('.staging-'.length)
    staged.set(stagingId, { dir, pluginRoot, manifest, sha256, sourceName: basename(source), at: Date.now() })
    keep = true
    mainLog(CAT, 'info', '插件包已解到暂存目录，等用户确认', {
      id: manifest.id,
      version: manifest.version,
      sha256,
      文件数: tree.files,
      警告: parsed.warnings.length,
      注入特征: parsed.injectionHints.length
    })
    return { ok: true, message: '校验通过', stagingId, manifest, ...base, ...(existing ? { existing } : {}) }
  } catch (error) {
    mainCount('plugins.inspectFailed')
    mainError(CAT, '检查插件包失败', error, { source })
    return fail(`检查插件包失败：${errorText(error)}`)
  } finally {
    await removeQuietly(archive)
    if (!keep) await removeQuietly(dir)
  }
}

export async function installStagedPlugin(stagingId: unknown): Promise<PluginActionResult> {
  if (typeof stagingId !== 'string') return { ok: false, message: '参数不对' }
  const item = staged.get(stagingId)
  if (!item) return { ok: false, message: '暂存的插件包已经过期，请重新选一次文件' }
  staged.delete(stagingId)
  const root = await ensureRoot()
  const target = join(root, item.manifest.id)
  const old = join(root, `.old-${randomBytes(6).toString('hex')}`)
  /** 旧版本可以删了：新版装好了，或者装失败但旧版已经挪回原位。两样都没做到就留着 old（插件数据不能跟着没） */
  let oldDisposable = true
  // 覆盖安装前读旧清单：作者 / 主页变了、或者新增了联网域名，旧插件存的密钥不能交给新包
  const previous = existsSync(join(target, PLUGIN_MANIFEST_FILE)) ? await readManifest(target) : null
  const previousManifest = previous && 'raw' in previous ? parsePluginManifest(previous.raw).manifest : null
  try {
    if (existsSync(target)) await rename(target, old)
    await rename(item.pluginRoot, target)
    if (previousManifest) {
      const identityChanged =
        previousManifest.author.name !== item.manifest.author.name || (previousManifest.homepage ?? '') !== (item.manifest.homepage ?? '')
      const before = new Set(netDomainsOf(previousManifest))
      const addedNet = netDomainsOf(item.manifest).filter((domain) => !before.has(domain))
      if (identityChanged || addedNet.length) {
        /**
         * 同 id 的「更新包」可以是任何人做的：作者名、主页是插件自己写的，换成新的联网域名就能把旧插件
         * 存下的令牌（kb.secrets）读出来发走。这种覆盖安装把密钥清掉，让用户在新版里重新填。
         */
        const secrets = join(userDataRoot(), 'plugin-data', item.manifest.id, 'secrets.json')
        if (existsSync(secrets)) {
          await rm(secrets, { force: true })
          mainLog(CAT, 'warn', '覆盖安装：插件身份变了或新增了联网域名，旧版存的密钥已清掉', {
            id: item.manifest.id,
            身份变了: identityChanged,
            新增域名: addedNet
          })
        }
      }
    }
    await writeFile(
      join(target, INSTALL_META),
      JSON.stringify({ sha256: item.sha256, installedAt: new Date().toISOString(), sourceName: item.sourceName, version: item.manifest.version }, null, 2),
      'utf8'
    )
    const settings = await readSettings()
    if (settings.disabled.includes(item.manifest.id)) {
      await writeSettings({ ...settings, disabled: settings.disabled.filter((id) => id !== item.manifest.id) })
    }
    mainCount('plugins.installed')
    mainLog(CAT, 'info', '插件已安装', { id: item.manifest.id, version: item.manifest.version, sha256: item.sha256 })
    broadcastChanged('install')
    return { ok: true, message: `已安装「${item.manifest.name}」${item.manifest.version}` }
  } catch (error) {
    // 落位失败：把旧版本挪回去
    if (!existsSync(target) && existsSync(old)) {
      await rename(old, target).catch((restoreError: unknown) => {
        // 新版没装上、旧版也没挪回去 = 这个插件现在整个不在了。旧版必须留在 old 里（下面不删），能手动找回
        oldDisposable = false
        mainError(CAT, '安装失败后把旧版本挪回原位也失败了，插件暂时不可用；旧版留在备份目录里', restoreError, { id: item.manifest.id, 备份: old, target })
      })
      // .old-* 启动时会被清扫：改成不会被扫掉的备份名
      if (!oldDisposable) {
        const backup = join(root, `.backup-${item.manifest.id}-${Date.now()}`)
        await rename(old, backup)
          .then(() => mainLog(CAT, 'warn', '旧版本已改名留作备份', { 备份: backup }))
          .catch(() => undefined)
      }
    }
    mainError(CAT, '安装插件失败', error, { id: item.manifest.id })
    return { ok: false, message: `安装失败：${errorText(error)}` }
  } finally {
    if (oldDisposable) await removeQuietly(old)
    await removeQuietly(item.dir)
  }
}

export async function cancelStagedPlugin(stagingId: unknown): Promise<PluginActionResult> {
  if (typeof stagingId !== 'string') return { ok: false, message: '参数不对' }
  const item = staged.get(stagingId)
  staged.delete(stagingId)
  if (item) await removeQuietly(item.dir)
  return { ok: true, message: '已取消安装' }
}

export async function uninstallPlugin(id: unknown): Promise<PluginActionResult> {
  if (typeof id !== 'string' || !id) return { ok: false, message: '参数不对' }
  const root = pluginsRoot()
  const dir = join(root, id)
  if (!inside(root, dir) || !existsSync(join(dir, PLUGIN_MANIFEST_FILE))) return { ok: false, message: '找不到这个已安装的插件' }
  try {
    // 走回收站：插件可能是开发者发来的唯一一份，误删要能找回来
    await shell.trashItem(dir).catch(async () => rm(dir, { recursive: true, force: true }))
    // 插件自己存的数据和登录令牌（kb.storage / kb.secrets）一起删：卸载后不该留着别人的令牌
    await removeQuietly(join(userDataRoot(), 'plugin-data', id))
    const settings = await readSettings()
    const prefix = `${id}/`
    await writeSettings({
      ...settings,
      disabled: settings.disabled.filter((item) => item !== id),
      pinned: settings.pinned.filter((item) => item !== id),
      skills: settings.skills.filter((item) => !item.startsWith(prefix)),
      ai: Object.fromEntries(Object.entries(settings.ai).filter(([key]) => !key.startsWith(prefix)))
    })
    mainLog(CAT, 'info', '插件已卸载', { id })
    broadcastChanged('uninstall')
    return { ok: true, message: '已卸载（移到了回收站）' }
  } catch (error) {
    mainError(CAT, '卸载插件失败', error, { id })
    return { ok: false, message: `卸载失败：${errorText(error)}` }
  }
}

export async function setPluginEnabled(id: unknown, enabled: unknown): Promise<PluginActionResult> {
  if (typeof id !== 'string' || !id) return { ok: false, message: '参数不对' }
  const settings = await readSettings()
  const disabled = new Set(settings.disabled)
  if (enabled === true) disabled.delete(id)
  else disabled.add(id)
  await writeSettings({ ...settings, disabled: [...disabled] })
  broadcastChanged(enabled === true ? 'enable' : 'disable')
  return { ok: true, message: enabled === true ? '已启用' : '已停用' }
}

export async function addDevPluginDir(dir: string): Promise<PluginActionResult> {
  if (!existsSync(join(dir, PLUGIN_MANIFEST_FILE))) return { ok: false, message: `这个文件夹里没有 ${PLUGIN_MANIFEST_FILE}（要选插件的根目录）` }
  const settings = await readSettings()
  const key = resolve(dir).toLowerCase()
  if (settings.devDirs.some((item) => resolve(item).toLowerCase() === key)) return { ok: true, message: '这个开发目录已经加过了' }
  await writeSettings({ ...settings, devDirs: [...settings.devDirs, resolve(dir)] })
  ensureWatcher()
  broadcastChanged('addDev')
  return { ok: true, message: `已添加开发目录：${dir}` }
}

export async function removeDevPluginDir(dir: unknown): Promise<PluginActionResult> {
  if (typeof dir !== 'string') return { ok: false, message: '参数不对' }
  const settings = await readSettings()
  const key = resolve(dir).toLowerCase()
  await writeSettings({ ...settings, devDirs: settings.devDirs.filter((item) => resolve(item).toLowerCase() !== key) })
  devSignatures.delete(key)
  broadcastChanged('removeDev')
  return { ok: true, message: '已移除开发目录（文件没有删）' }
}

// ---------------------------------------------------------------------------
// 开发目录热重载：轮询文件的大小和修改时间（fs.watch 在 Windows 上对新建文件不可靠，见 sdGenerate.ts 的说明）
// ---------------------------------------------------------------------------

const devSignatures = new Map<string, string>()
let watchTimer: NodeJS.Timeout | null = null
let watchBusy = false

async function dirSignature(dir: string): Promise<string> {
  const parts: string[] = []
  const stack = [dir]
  while (stack.length && parts.length < WATCH_MAX_FILES) {
    const current = stack.pop() as string
    let entries: Array<{ name: string; isDirectory: () => boolean; isFile: () => boolean }> = []
    try {
      entries = await readdir(current, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      if (IGNORED_DIRS.has(entry.name)) continue
      const path = join(current, entry.name)
      if (entry.isDirectory()) stack.push(path)
      else if (entry.isFile()) {
        try {
          const info = await stat(path)
          parts.push(`${relative(dir, path)}:${info.size}:${Math.round(info.mtimeMs)}`)
        } catch {
          // 文件刚被删：下一轮再看
        }
      }
    }
  }
  return parts.sort().join('|')
}

async function pollDevDirs(): Promise<void> {
  if (watchBusy) return
  watchBusy = true
  try {
    const settings = await readSettings()
    if (!settings.devDirs.length) {
      if (watchTimer) clearInterval(watchTimer)
      watchTimer = null
      return
    }
    let changed = false
    for (const dir of settings.devDirs) {
      const key = resolve(dir).toLowerCase()
      const signature = existsSync(dir) ? await dirSignature(dir) : 'missing'
      const before = devSignatures.get(key)
      devSignatures.set(key, signature)
      if (before !== undefined && before !== signature) changed = true
    }
    if (changed) broadcastChanged('devFileChanged')
  } finally {
    watchBusy = false
  }
}

function ensureWatcher(): void {
  if (watchTimer) return
  watchTimer = setInterval(() => void pollDevDirs(), WATCH_INTERVAL_MS)
  void pollDevDirs()
}

// ---------------------------------------------------------------------------
// IPC
// ---------------------------------------------------------------------------

async function pickFile(window: BrowserWindow | null, options: Electron.OpenDialogOptions): Promise<string | null> {
  const result = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options)
  return result.canceled || !result.filePaths[0] ? null : result.filePaths[0]
}

export function registerPluginIpc(): void {
  void sweepLeftovers()
  void readSettings().then((settings) => {
    if (settings.devDirs.length) ensureWatcher()
  })
  handleLogged('plugins:list', () => listPlugins())
  handleLogged('plugins:readFile', (_event, key: unknown, rel: unknown) => readPluginFile(key, rel))
  // 选文件的对话框在主进程弹：只装用户亲手挑的文件
  handleLogged('plugins:inspect', async (event) => {
    const path = await pickFile(BrowserWindow.fromWebContents(event.sender), {
      title: '安装插件（选择 .kbplugin 插件包）',
      properties: ['openFile'],
      filters: [{ name: '插件包', extensions: [PLUGIN_FILE_EXT, 'zip'] }]
    })
    if (!path) return { ...fail('已取消'), canceled: true }
    return inspectPluginPackage(path)
  })
  // 拖进插件管理器的文件：路径来自用户的拖放（渲染进程 webUtils.getPathForFile），只读不写
  handleLogged('plugins:inspectPath', (_event, path: unknown) => inspectPluginPackage(typeof path === 'string' ? path : ''))
  handleLogged('plugins:install', (_event, stagingId: unknown) => installStagedPlugin(stagingId))
  handleLogged('plugins:cancelInstall', (_event, stagingId: unknown) => cancelStagedPlugin(stagingId))
  handleLogged('plugins:uninstall', (_event, id: unknown) => uninstallPlugin(id))
  handleLogged('plugins:setEnabled', (_event, id: unknown, enabled: unknown) => setPluginEnabled(id, enabled))
  handleLogged('plugins:addDev', async (event) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    const options: Electron.OpenDialogOptions = { title: '添加插件开发目录（选插件的根目录，里面要有 plugin.json）', properties: ['openDirectory'] }
    const result = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options)
    if (result.canceled || !result.filePaths[0]) return { ok: false, message: '已取消' }
    return addDevPluginDir(result.filePaths[0])
  })
  handleLogged('plugins:removeDev', (_event, dir: unknown) => removeDevPluginDir(dir))
  handleLogged('plugins:setPref', (_event, kind: unknown, key: unknown, value: unknown) => setPluginPref(kind, key, value))
  handleLogged('plugins:openDir', async () => {
    const root = await ensureRoot()
    const error = await shell.openPath(root)
    return { ok: !error, message: error || root }
  })
  registerDiagnosticsSection('插件', () => {
    const lines = [...lastListing.values()].map(
      (item) =>
        `${item.enabled ? '●' : '○'} ${item.id} ${item.manifest?.version ?? '?'}（${item.source === 'dev' ? '开发目录' : item.source === 'bundled' ? '随软件自带' : '已安装'}${item.shadowed ? `，被${item.shadowedBy === 'dev' ? '开发目录' : item.shadowedBy === 'bundled' ? '自带的新版本' : '已安装的那份'}覆盖` : ''}）` +
        `${item.errors.length ? ` 错误 ${item.errors.length}` : ''}${item.warnings.length ? ` 警告 ${item.warnings.length}` : ''} ${item.dir}`
    )
    return [`插件目录：${pluginsRoot()}`, ...(lines.length ? lines : ['（没有插件）'])].join('\n')
  })
}
