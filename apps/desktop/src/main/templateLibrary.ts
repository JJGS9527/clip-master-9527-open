/**
 * 模板库（视频模板 / 封面模板）：存、列、读、套用时把文件放进工程、改名、删除、导出、导入。
 *
 * 目录结构和文档格式见 shared/templates.ts 的文件头。这里管磁盘：
 *
 * - **保存**：渲染进程拼好模板文档（路径还是本机绝对路径）交过来；要打包就把素材复制进 `media/`，
 *   文档里等于这些路径的字符串换成 `tpl:media/0001.mp4`；MG 场景源码、自定义效果文档总是一起带上（几 KB）。
 *   先写进 `.staging-<id>`，全部写好再改名成 `<id>` —— 中途失败不会留下半个模板。
 * - **套用**（materialize）：把打包的文件复制进**当前工程缓存**，返回 `tpl:` 引用 → 新绝对路径；
 *   MG 场景复制进工程缓存「MG场景」（同 id 已存在就换新 id），自定义文档复制进工程缓存对应分类（已有就不动）。
 * - **导出 / 导入**：一个模板 = 一个 zip（`.kbtpl` / `.kbcover`），用系统自带的 bsdtar。
 *   tar 只拿相对路径和 ASCII 名字（cwd 设到目录里），不怕路径里的中文遇上别的系统代码页。
 *   导入时 bsdtar 默认拒绝绝对路径和 `..`，解完再查一遍没有符号链接 / 目录联接。
 * - **删除**：移到回收站（shell.trashItem），删错了能捡回来。
 */
import { app, dialog, shell, type BrowserWindow } from 'electron'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, statSync } from 'node:fs'
import { copyFile, cp, lstat, mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { basename, extname, isAbsolute, join, resolve, sep } from 'node:path'
import { isMgSceneId } from '../shared/mgScene'
import { looksLikeFilePath } from '../shared/projectMediaPaths'
import {
  COVER_TEMPLATE_FORMAT,
  TEMPLATE_DOC_CATEGORIES,
  TEMPLATE_FILE_EXT,
  TEMPLATE_REF_PREFIX,
  TEMPLATE_URL_REF_PREFIX,
  TEMPLATE_VERSION,
  VIDEO_TEMPLATE_FORMAT,
  formatTemplateBytes,
  mediaUrlOf,
  mediaUrlPath,
  type TemplateDoc,
  type TemplateDocCategory,
  type TemplateExportRequest,
  type TemplateFileResult,
  type TemplateImportResult,
  type TemplateKind,
  type TemplateLoadResult,
  type TemplateMaterializeRequest,
  type TemplateMaterializeResult,
  type TemplatePackRecord,
  type TemplateSaveRequest,
  type TemplateSaveResult,
  type TemplateSummary
} from '../shared/templates'
import { mainCount, mainError, mainLog } from './fileLog'
import { registerMediaRoot } from './paths'
import { runLogged } from './runLog'
import { assetRoot, docDirs, projectCacheDir } from './storage'

const CAT = 'templates'
const KIND_FOLDER: Record<TemplateKind, string> = { video: '视频模板', cover: '封面模板' }
const KIND_LABEL: Record<TemplateKind, string> = { video: '视频模板', cover: '封面模板' }
const FORMAT: Record<TemplateKind, string> = { video: VIDEO_TEMPLATE_FORMAT, cover: COVER_TEMPLATE_FORMAT }
/** 模板 id：tpl-<时间 36 进制>-<随机 hex> */
const ID_RE = /^tpl-[a-z0-9]{4,24}-[a-f0-9]{4,16}$/
const DOC_ID_RE = /^[A-Za-z0-9_-]{1,120}$/
const MEDIA_REF_RE = /^media\/\d{4,6}(?:\.[a-z0-9]{1,8})?$/
const MAX_THUMB_BASE64 = 6 * 1024 * 1024
const MAX_NAME = 80
/** 打包 / 解包的临时目录多久没动算是残留（上次崩了留下的） */
const STALE_MS = 6 * 60 * 60 * 1000

type Failure = { ok: false; message: string }
const fail = (message: string): Failure => ({ ok: false, message })

function isKind(value: unknown): value is TemplateKind {
  return value === 'video' || value === 'cover'
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** 某类模板的根目录（会建好，并登记成可读目录：缩略图要给渲染进程看） */
export function templateRoot(kind: TemplateKind): string {
  const dir = join(assetRoot(), '模板', KIND_FOLDER[kind])
  try {
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  } catch (error) {
    mainError(CAT, '模板目录创建失败', error, { dir })
  }
  registerMediaRoot(dir)
  return dir
}

function newTemplateId(): string {
  return `tpl-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
}

function templateDir(kind: TemplateKind, id: unknown): string | null {
  if (typeof id !== 'string' || !ID_RE.test(id)) return null
  const dir = join(templateRoot(kind), id)
  return existsSync(join(dir, 'template.json')) ? dir : null
}

function cleanName(name: unknown, fallback: string): string {
  const text = String(name ?? '')
    .replace(/[\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME)
  return text || fallback
}

/** 文件名安全化（复制进工程缓存时用原文件名，好认） */
function safeFileName(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
  return cleaned.slice(0, 80) || 'file'
}

function safeExt(path: string): string {
  const ext = extname(path).toLowerCase()
  return /^\.[a-z0-9]{1,8}$/.test(ext) ? ext : ''
}

function pathKey(path: string): string {
  const full = resolve(path)
  return process.platform === 'win32' ? full.toLowerCase() : full
}

function isUnder(path: string, root: string): boolean {
  const probe = pathKey(path)
  const base = pathKey(root)
  return probe === base || probe.startsWith(base.endsWith(sep) ? base : base + sep)
}

/** 深度改写所有字符串值（不改键）。map 返回 undefined = 不改 */
function rewriteStrings<T>(value: T, map: (text: string) => string | undefined): T {
  if (typeof value === 'string') return (map(value) ?? value) as T
  if (Array.isArray(value)) return value.map((item) => rewriteStrings(item, map)) as T
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) out[key] = rewriteStrings(item, map)
    return out as T
  }
  return value
}

/**
 * 所有像本机绝对路径的字符串（导出时补打包、带上 MG 场景引用的图片用）。
 * 不看的键：pack（打包记录本身）、sourcePath（配乐适配的原曲，整首歌很大，保存时也不打包）
 */
const SKIP_PATH_KEYS = new Set(['pack', 'sourcePath'])
function collectPathStrings(value: unknown, out: Set<string>): void {
  if (typeof value === 'string') {
    if (looksLikeFilePath(value)) out.add(value)
    else {
      const fromUrl = mediaUrlPath(value)
      if (fromUrl) out.add(fromUrl)
    }
    return
  }
  if (Array.isArray(value)) {
    for (const item of value) collectPathStrings(item, out)
    return
  }
  if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) if (!SKIP_PATH_KEYS.has(key)) collectPathStrings(item, out)
  }
}

function isFile(path: string): boolean {
  try {
    return isAbsolute(path) && existsSync(path) && statSync(path).isFile()
  } catch {
    return false
  }
}

async function readJson(path: string): Promise<Record<string, unknown> | null> {
  try {
    const parsed = JSON.parse(await readFile(path, 'utf8')) as unknown
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

async function writeJson(path: string, value: unknown): Promise<void> {
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
}

/** Windows 自带的 bsdtar（能打 / 解 zip）。用绝对路径：PATH 里要是有 Git 带的 GNU tar，它会把「C:」当成远程主机名 */
function tarCommand(): string {
  if (process.platform === 'win32') {
    const sys = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')
    if (existsSync(sys)) return sys
  }
  return 'tar'
}

/** tar 根本没跑起来（Windows 10 1803 以前的系统没有自带 tar.exe）：给一句能照着做的话，而不是笼统的「失败」 */
function tarMissingNote(run: { spawnError: string }): string | null {
  return run.spawnError ? '这台电脑上没有系统自带的 tar.exe（Windows 10 1803 以前的版本没有），模板文件打包 / 解包都要靠它。升级系统后再试' : null
}

/** 文档里的打包记录（导入的文件要过一遍：只认合法的引用、场景 id、文档 id） */
function packOf(doc: Record<string, unknown>): TemplatePackRecord {
  const raw = (doc.pack ?? {}) as Partial<TemplatePackRecord>
  const files = Array.isArray(raw.files)
    ? raw.files
      .filter((item) => item && typeof item.ref === 'string' && MEDIA_REF_RE.test(item.ref))
      .map((item) => ({ ref: item.ref, original: String(item.original ?? ''), bytes: Number(item.bytes) || 0 }))
    : []
  return {
    media: raw.media === true && files.length > 0,
    files,
    missing: Array.isArray(raw.missing) ? raw.missing.filter((item): item is string => typeof item === 'string').slice(0, 500) : [],
    bytes: files.reduce((sum, item) => sum + item.bytes, 0),
    scenes: Array.isArray(raw.scenes) ? raw.scenes.filter((item): item is string => isMgSceneId(item)) : [],
    docs: Array.isArray(raw.docs)
      ? raw.docs.filter(
        (item): item is { category: TemplateDocCategory; id: string } =>
          Boolean(item) && TEMPLATE_DOC_CATEGORIES.includes(item.category) && typeof item.id === 'string' && DOC_ID_RE.test(item.id)
      )
      : []
  }
}

function summaryOf(kind: TemplateKind, id: string, dir: string, doc: Record<string, unknown>): TemplateSummary {
  const pack = packOf(doc)
  const thumb = join(dir, 'thumb.jpg')
  return {
    id,
    kind,
    name: cleanName(doc.name, id),
    createdAt: typeof doc.createdAt === 'string' ? doc.createdAt : '',
    dir,
    ...(existsSync(thumb) ? { thumb } : {}),
    media: pack.media,
    files: pack.files.length,
    bytes: pack.bytes,
    missing: pack.missing.length,
    scenes: pack.scenes.length,
    docs: pack.docs.length,
    info: typeof doc.info === 'string' ? doc.info.slice(0, 200) : ''
  }
}

/** meta.json：列表只读它（template.json 带着转写可能有几 MB） */
async function writeMeta(dir: string, summary: TemplateSummary): Promise<void> {
  const { dir: _dir, thumb: _thumb, ...rest } = summary
  await writeJson(join(dir, 'meta.json'), rest)
}

// ---------------------------------------------------------------------------
// 打包
// ---------------------------------------------------------------------------

type Packed = {
  /** 文档里的原字符串 → `media/0001.mp4` */
  refs: Map<string, string>
  files: TemplatePackRecord['files']
  missing: string[]
  bytes: number
}

/** 把文件复制进 dir/media/（同一个文件只复制一次；找不到的记进 missing） */
async function packFiles(dir: string, files: string[], startAt = 0): Promise<Packed> {
  const refs = new Map<string, string>()
  const byKey = new Map<string, string>()
  const out: Packed = { refs, files: [], missing: [], bytes: 0 }
  let n = startAt
  for (const original of files) {
    if (!original || refs.has(original)) continue
    if (!isFile(original)) {
      if (!out.missing.includes(original)) out.missing.push(original)
      continue
    }
    const key = pathKey(original)
    const existing = byKey.get(key)
    if (existing) {
      refs.set(original, existing)
      continue
    }
    n += 1
    const ref = `media/${String(n).padStart(4, '0')}${safeExt(original)}`
    await mkdir(join(dir, 'media'), { recursive: true })
    await copyFile(original, join(dir, ...ref.split('/')))
    const bytes = (await stat(original)).size
    refs.set(original, ref)
    byKey.set(key, ref)
    out.files.push({ ref, original, bytes })
    out.bytes += bytes
  }
  return out
}

/** 打包后的引用：路径 → tpl:media/…；kb-media 地址（MG 场景参数）→ tpl-url:media/… */
function packedRefOf(refs: Map<string, string>): (text: string) => string | undefined {
  const byKey = new Map<string, string>()
  for (const [original, ref] of refs) byKey.set(pathKey(original), ref)
  const find = (path: string): string | undefined => refs.get(path) ?? (looksLikeFilePath(path) ? byKey.get(pathKey(path)) : undefined)
  return (text) => {
    if (looksLikeFilePath(text)) {
      const ref = find(text)
      return ref ? `${TEMPLATE_REF_PREFIX}${ref}` : undefined
    }
    const fromUrl = mediaUrlPath(text)
    if (fromUrl) {
      const ref = find(fromUrl)
      return ref ? `${TEMPLATE_URL_REF_PREFIX}${ref}` : undefined
    }
    return undefined
  }
}

/** 引用换回路径：resolveRef(`media/0001.mp4`) 给出绝对路径 */
function unpackRefOf(resolveRef: (ref: string) => string | undefined): (text: string) => string | undefined {
  return (text) => {
    if (text.startsWith(TEMPLATE_URL_REF_PREFIX)) {
      const path = resolveRef(text.slice(TEMPLATE_URL_REF_PREFIX.length))
      return path ? mediaUrlOf(path) : undefined
    }
    if (text.startsWith(TEMPLATE_REF_PREFIX)) return resolveRef(text.slice(TEMPLATE_REF_PREFIX.length))
    return undefined
  }
}

/** 场景源码复制进 dir/mg/<id>/（不带 renders：成片作为普通素材打包） */
async function packScenes(dir: string, sceneIds: string[]): Promise<string[]> {
  const root = projectCacheDir('mgScene')
  const packed: string[] = []
  for (const id of new Set(sceneIds)) {
    if (!isMgSceneId(id)) continue
    const src = join(root, id)
    if (!existsSync(join(src, 'scene.json'))) {
      mainLog(CAT, 'warn', '模板要带的 MG 场景不在当前工程缓存里，跳过（片段照样能用，只是不能再改场景重渲染）', { id })
      continue
    }
    const renders = join(src, 'renders')
    await cp(src, join(dir, 'mg', id), { recursive: true, filter: (path) => !isUnder(path, renders) })
    packed.push(id)
  }
  return packed
}

/** 改写某个目录下所有 MG 场景的 scene.json */
async function rewriteScenes(dir: string, ids: string[], edit: (meta: Record<string, unknown>, id: string) => Record<string, unknown>): Promise<void> {
  for (const id of ids) {
    const file = join(dir, 'mg', id, 'scene.json')
    const meta = await readJson(file)
    if (!meta) continue
    await writeJson(file, edit(meta, id))
  }
}

/** 自定义文档复制进 dir/docs/<分类>/<id>.json（资产优先，其次工程缓存） */
async function packDocs(dir: string, ids: string[]): Promise<TemplatePackRecord['docs']> {
  const out: TemplatePackRecord['docs'] = []
  for (const id of new Set(ids)) {
    if (!DOC_ID_RE.test(id)) continue
    for (const category of TEMPLATE_DOC_CATEGORIES) {
      const found = docDirs(category)
        .map((place) => join(place.dir, `${id}.json`))
        .find((file) => existsSync(file))
      if (!found) continue
      await mkdir(join(dir, 'docs', category), { recursive: true })
      await copyFile(found, join(dir, 'docs', category, `${id}.json`))
      out.push({ category, id })
    }
  }
  return out
}

async function removeQuietly(path: string): Promise<void> {
  try {
    await rm(path, { recursive: true, force: true })
  } catch (error) {
    mainLog(CAT, 'debug', '临时目录删不掉（下次再清）', { path, detail: errorText(error) })
  }
}

/** 清掉上次崩掉留下的 .staging- / .export- / .import- 残留 */
async function sweepLeftovers(root: string): Promise<void> {
  let names: string[] = []
  try {
    names = await readdir(root)
  } catch {
    return
  }
  for (const name of names) {
    if (!/^\.(staging|export|import)-/.test(name)) continue
    const path = join(root, name)
    try {
      if (Date.now() - (await stat(path)).mtimeMs > STALE_MS) await removeQuietly(path)
    } catch {
      // 读不到就算了
    }
  }
}

// ---------------------------------------------------------------------------
// 列表 / 保存 / 读 / 改名 / 删除 / 打开目录
// ---------------------------------------------------------------------------

export async function listTemplates(kind: unknown): Promise<TemplateSummary[]> {
  if (!isKind(kind)) return []
  const root = templateRoot(kind)
  void sweepLeftovers(root)
  let names: string[] = []
  try {
    names = await readdir(root)
  } catch (error) {
    mainError(CAT, '读模板目录失败', error, { root })
    return []
  }
  const out: TemplateSummary[] = []
  for (const name of names) {
    if (!ID_RE.test(name)) continue
    const dir = join(root, name)
    const meta = await readJson(join(dir, 'meta.json'))
    if (meta && meta.kind === kind) {
      out.push({ ...(meta as unknown as TemplateSummary), id: name, kind, dir, ...(existsSync(join(dir, 'thumb.jpg')) ? { thumb: join(dir, 'thumb.jpg') } : {}) })
      continue
    }
    // 没有 meta.json（手动拷进来的模板）：读 template.json 补一份
    const doc = await readJson(join(dir, 'template.json'))
    if (!doc || doc.format !== FORMAT[kind]) continue
    const summary = summaryOf(kind, name, dir, doc)
    await writeMeta(dir, summary).catch((error: unknown) => {
      // 补不上 meta.json 只是下次还要再读一遍 template.json，模板照样列出来
      mainLog('templates', 'warn', '模板缺 meta.json，补写失败（下次列表还会再补）', {
        dir,
        detail: error instanceof Error ? error.message : String(error)
      })
    })
    out.push(summary)
  }
  out.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
  return out
}

export async function saveTemplate(request: TemplateSaveRequest): Promise<TemplateSaveResult> {
  if (!request || !isKind(request.kind)) return fail('模板类型不对')
  const kind = request.kind
  const doc = request.doc as unknown as Record<string, unknown>
  if (!doc || typeof doc !== 'object' || doc.format !== FORMAT[kind]) return fail('模板内容不完整')
  const name = cleanName(request.name, `${KIND_LABEL[kind]} ${new Date().toLocaleDateString('zh-CN')}`)
  const root = templateRoot(kind)
  const id = newTemplateId()
  const staging = join(root, `.staging-${id}`)
  const started = Date.now()
  try {
    await mkdir(staging, { recursive: true })
    const scenes = await packScenes(staging, Array.isArray(request.scenes) ? request.scenes : [])
    const docs = await packDocs(staging, Array.isArray(request.docIds) ? request.docIds : [])
    const files = (Array.isArray(request.files) ? request.files : []).filter(
      (item): item is string => typeof item === 'string' && looksLikeFilePath(item)
    )
    // MG 场景参数里引用的照片 / 图片（params.__assets 的 kb-media 地址）也一起打包：换电脑后场景还能重渲染
    const sceneFiles = new Set<string>()
    for (const sceneId of scenes) collectPathStrings(await readJson(join(staging, 'mg', sceneId, 'scene.json')), sceneFiles)
    const wanted = [...files, ...[...sceneFiles].filter((path) => isFile(path))]
    const packed: Packed = request.pack
      ? await packFiles(staging, wanted)
      : { refs: new Map(), files: [], missing: files.filter((item) => !isFile(item)), bytes: 0 }
    const toRef = packedRefOf(packed.refs)
    // 场景参数里的素材地址也换成引用（成片、照片都作为普通素材打包了）
    if (packed.refs.size) await rewriteScenes(staging, scenes, (meta) => rewriteStrings(meta, toRef))
    const pack: TemplatePackRecord = {
      media: request.pack && packed.files.length > 0,
      files: packed.files,
      missing: packed.missing,
      bytes: packed.bytes,
      scenes,
      docs
    }
    const out = {
      ...rewriteStrings(doc, toRef),
      format: FORMAT[kind],
      version: TEMPLATE_VERSION,
      id,
      name,
      createdAt: typeof doc.createdAt === 'string' ? doc.createdAt : new Date().toISOString(),
      app: `剪辑高手9527 ${app.getVersion()}`,
      info: typeof request.info === 'string' ? request.info.slice(0, 200) : '',
      pack
    }
    await writeJson(join(staging, 'template.json'), out)
    if (typeof request.thumbBase64 === 'string' && request.thumbBase64.length > 0 && request.thumbBase64.length <= MAX_THUMB_BASE64) {
      await writeFile(join(staging, 'thumb.jpg'), Buffer.from(request.thumbBase64, 'base64'))
    }
    const dir = join(root, id)
    await rename(staging, dir)
    const summary = summaryOf(kind, id, dir, out)
    await writeMeta(dir, summary)
    mainCount(`templates.save.${kind}`)
    mainLog(CAT, 'info', '模板已保存', {
      kind,
      id,
      name,
      打包素材: pack.media,
      文件数: pack.files.length,
      字节: pack.bytes,
      缺失: pack.missing.length,
      场景: scenes.length,
      文档: docs.length,
      ms: Date.now() - started
    })
    const parts = [
      pack.media ? `打包了 ${pack.files.length} 个素材文件（${formatTemplateBytes(pack.bytes)}）` : '没有打包素材文件（记着原路径）',
      scenes.length ? `${scenes.length} 个 MG 场景` : '',
      docs.length ? `${docs.length} 份自定义效果` : '',
      pack.missing.length ? `${pack.missing.length} 个文件当时就找不到` : ''
    ].filter(Boolean)
    return { ok: true, summary, message: `已保存${KIND_LABEL[kind]}「${name}」：${parts.join('，')}` }
  } catch (error) {
    await removeQuietly(staging)
    mainCount('templates.saveFailed')
    mainError(CAT, '保存模板失败', error, { kind, name })
    return fail(`保存模板失败：${errorText(error)}`)
  }
}

export async function loadTemplate(kind: unknown, id: unknown): Promise<TemplateLoadResult> {
  if (!isKind(kind)) return fail('模板类型不对')
  const dir = templateDir(kind, id)
  if (!dir) return fail('找不到这个模板（可能已被删除）')
  const doc = await readJson(join(dir, 'template.json'))
  if (!doc || doc.format !== FORMAT[kind]) return fail('模板文件损坏，读不出来')
  return { ok: true, doc: { ...doc, pack: packOf(doc) } as unknown as TemplateDoc, dir }
}

export async function renameTemplate(kind: unknown, id: unknown, name: unknown): Promise<{ ok: boolean; message: string; summary?: TemplateSummary }> {
  if (!isKind(kind)) return fail('模板类型不对')
  const dir = templateDir(kind, id)
  if (!dir) return fail('找不到这个模板')
  const clean = cleanName(name, '')
  if (!clean) return fail('名字不能为空')
  const doc = await readJson(join(dir, 'template.json'))
  if (!doc) return fail('模板文件损坏')
  const next = { ...doc, name: clean }
  await writeJson(join(dir, 'template.json'), next)
  const summary = summaryOf(kind, String(id), dir, next)
  await writeMeta(dir, summary)
  return { ok: true, message: `已改名为「${clean}」`, summary }
}

export async function removeTemplate(kind: unknown, id: unknown): Promise<{ ok: boolean; message: string }> {
  if (!isKind(kind)) return fail('模板类型不对')
  const dir = templateDir(kind, id)
  if (!dir || !isUnder(dir, templateRoot(kind))) return fail('找不到这个模板')
  try {
    await shell.trashItem(dir)
    mainLog(CAT, 'info', '模板已移到回收站', { kind, id, dir })
    return { ok: true, message: '已移到回收站（需要的话可以从回收站还原）' }
  } catch (error) {
    mainError(CAT, '模板移到回收站失败', error, { dir })
    return fail(`没删掉：${errorText(error)}`)
  }
}

export async function revealTemplate(kind: unknown, id?: unknown): Promise<boolean> {
  if (!isKind(kind)) return false
  const dir = id ? templateDir(kind, id) : templateRoot(kind)
  if (!dir) return false
  const message = await shell.openPath(dir)
  return !message
}

// ---------------------------------------------------------------------------
// 套用：把打包的东西放进当前工程
// ---------------------------------------------------------------------------

export async function materializeTemplate(request: TemplateMaterializeRequest): Promise<TemplateMaterializeResult> {
  if (!request || !isKind(request.kind)) return fail('模板类型不对')
  const kind = request.kind
  const dir = templateDir(kind, request.id)
  if (!dir) return fail('找不到这个模板（可能已被删除）')
  const doc = await readJson(join(dir, 'template.json'))
  if (!doc || doc.format !== FORMAT[kind]) return fail('模板文件损坏，读不出来')
  const pack = packOf(doc)
  const short = String(request.id).slice(-6)
  const paths: Record<string, string> = {}
  const missing: string[] = []
  try {
    // 视频模板：工程缓存「模板素材\<模板名>-<id 尾巴>\」；封面模板：和取帧、导入的图一起放在「封面」
    const target =
      kind === 'video'
        ? join(projectCacheDir('templateMedia'), `${safeFileName(cleanName(doc.name, 'template'))}-${short}`)
        : projectCacheDir('cover')
    await mkdir(target, { recursive: true })
    const byRef = new Map<string, string>()
    for (const file of pack.files) {
      const src = join(dir, ...file.ref.split('/'))
      if (!existsSync(src)) {
        missing.push(file.original || file.ref)
        continue
      }
      const stem = String(file.ref.split('/').pop()).replace(/\.[^.]+$/, '')
      const nice = file.original ? safeFileName(basename(file.original.replace(/\\/g, '/'))) : basename(file.ref)
      const fileName = kind === 'video' ? `${stem}-${nice}` : `${short}-${stem}-${nice}`
      const dest = join(target, safeExt(fileName) ? fileName : `${fileName}${safeExt(src)}`)
      // 同一个模板再套一次：大小一样就是同一份，直接复用（不攒出一堆副本）
      let reuse = false
      if (existsSync(dest)) {
        try {
          reuse = (await stat(dest)).size === (await stat(src)).size
        } catch {
          reuse = false
        }
      }
      if (!reuse) await copyFile(src, dest)
      byRef.set(file.ref, dest)
      paths[`${TEMPLATE_REF_PREFIX}${file.ref}`] = dest
    }
    registerMediaRoot(target)
    const unpack = unpackRefOf((ref) => byRef.get(ref))

    // MG 场景：同 id 已经在这个工程里（同一个模板套第二次、在原工程里套）就换个新 id
    const sceneRoot = projectCacheDir('mgScene')
    const sceneIds: Record<string, string> = {}
    const idMap = request.assetIdMap && typeof request.assetIdMap === 'object' ? request.assetIdMap : {}
    for (const sceneId of pack.scenes) {
      const src = join(dir, 'mg', sceneId)
      if (!existsSync(join(src, 'scene.json'))) continue
      let nextId = sceneId
      if (existsSync(join(sceneRoot, nextId))) nextId = `mg-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
      const dst = join(sceneRoot, nextId)
      await cp(src, dst, { recursive: true })
      const meta = await readJson(join(dst, 'scene.json'))
      if (meta) {
        const params = (meta.params ?? {}) as Record<string, unknown>
        const assetIds = params.__assetIds
        const remappedIds =
          assetIds && typeof assetIds === 'object' && !Array.isArray(assetIds)
            ? Object.fromEntries(Object.entries(assetIds as Record<string, unknown>).map(([key, value]) => [key, typeof value === 'string' ? idMap[value] ?? value : value]))
            : assetIds
        const next = rewriteStrings<Record<string, unknown>>(
          { ...meta, id: nextId, params: { ...params, ...(remappedIds !== undefined ? { __assetIds: remappedIds } : {}) } },
          unpack
        )
        // 上次渲染的成片在模板里是作为普通素材带的，这里的路径指向原工程：去掉，免得被当成现成的成片
        if (next.lastRender && typeof next.lastRender === 'object') {
          const lastPath = String((next.lastRender as Record<string, unknown>).path ?? '')
          if (!lastPath || !existsSync(lastPath)) delete next.lastRender
        }
        await writeJson(join(dst, 'scene.json'), next)
      }
      sceneIds[sceneId] = nextId
    }

    // 自定义文档：工程（或资产）里已经有同 id 的就不动，没有才复制进工程缓存
    let docsCopied = 0
    let docsPresent = 0
    for (const item of pack.docs) {
      const src = join(dir, 'docs', item.category, `${item.id}.json`)
      if (!existsSync(src)) continue
      if (docDirs(item.category).some((place) => existsSync(join(place.dir, `${item.id}.json`)))) {
        docsPresent += 1
        continue
      }
      await copyFile(src, join(projectCacheDir(item.category), `${item.id}.json`))
      docsCopied += 1
    }
    mainLog(CAT, 'info', '模板已放进当前工程', {
      kind,
      id: request.id,
      文件: Object.keys(paths).length,
      缺失: missing.length,
      场景: Object.keys(sceneIds).length,
      换了id的场景: Object.entries(sceneIds).filter(([a, b]) => a !== b).length,
      文档复制: docsCopied,
      文档已有: docsPresent,
      目标: target
    })
    return {
      ok: true,
      paths,
      sceneIds,
      docsCopied,
      docsPresent,
      missing,
      message: `已复制 ${Object.keys(paths).length} 个素材文件进工程缓存${missing.length ? `，${missing.length} 个模板里缺文件` : ''}`
    }
  } catch (error) {
    mainCount('templates.materializeFailed')
    mainError(CAT, '套用模板时复制文件失败', error, { kind, id: request.id })
    return fail(`复制模板文件失败：${errorText(error)}`)
  }
}

// ---------------------------------------------------------------------------
// 导出 / 导入
// ---------------------------------------------------------------------------

/** 递归找符号链接 / 目录联接（导入的 zip 里不许有） */
async function findLinks(dir: string): Promise<string | null> {
  const stack = [dir]
  let seen = 0
  while (stack.length) {
    const current = stack.pop() as string
    let names: string[] = []
    try {
      names = await readdir(current)
    } catch {
      continue
    }
    for (const name of names) {
      seen += 1
      if (seen > 200_000) return '文件太多'
      const path = join(current, name)
      const info = await lstat(path)
      if (info.isSymbolicLink()) return path
      if (info.isDirectory()) stack.push(path)
    }
  }
  return null
}

export async function exportTemplate(window: BrowserWindow | null, request: TemplateExportRequest): Promise<TemplateFileResult> {
  if (!request || !isKind(request.kind)) return fail('模板类型不对')
  const kind = request.kind
  const dir = templateDir(kind, request.id)
  if (!dir) return fail('找不到这个模板')
  const doc = await readJson(join(dir, 'template.json'))
  if (!doc || doc.format !== FORMAT[kind]) return fail('模板文件损坏')
  const ext = TEMPLATE_FILE_EXT[kind]
  const name = cleanName(doc.name, 'template')
  const options = {
    title: `导出${KIND_LABEL[kind]}`,
    defaultPath: join(app.getPath('documents'), `${safeFileName(name)}.${ext}`),
    filters: [{ name: KIND_LABEL[kind], extensions: [ext] }]
  }
  const picked = window ? await dialog.showSaveDialog(window, options) : await dialog.showSaveDialog(options)
  if (picked.canceled || !picked.filePath) return { ok: false, canceled: true, message: '已取消' }
  return exportTemplateTo(request, picked.filePath)
}

/** 导出到指定位置（对话框之后、自检都走这里） */
export async function exportTemplateTo(request: TemplateExportRequest, output: string): Promise<TemplateFileResult> {
  if (!request || !isKind(request.kind)) return fail('模板类型不对')
  const kind = request.kind
  const dir = templateDir(kind, request.id)
  if (!dir) return fail('找不到这个模板')
  const doc = await readJson(join(dir, 'template.json'))
  if (!doc || doc.format !== FORMAT[kind]) return fail('模板文件损坏')
  if (!output || !isAbsolute(output)) return fail('导出位置不对')
  const root = templateRoot(kind)
  const tag = `.export-${randomBytes(4).toString('hex')}`
  const staging = join(root, tag)
  const archive = join(root, `${tag}.zip`)
  const started = Date.now()
  try {
    await mkdir(staging, { recursive: true })
    for (const entry of await readdir(dir)) {
      if (entry === 'media') continue
      await cp(join(dir, entry), join(staging, entry), { recursive: true })
    }
    const pack = packOf(doc)
    let next: Record<string, unknown> = doc
    let note = ''
    if (request.media) {
      if (pack.media) {
        await cp(join(dir, 'media'), join(staging, 'media'), { recursive: true })
        note = `带了 ${pack.files.length} 个素材文件`
      } else {
        // 保存时没打包：现在从原路径打包（原文件不在了的照旧记原路径）
        const found = new Set<string>()
        collectPathStrings(doc, found)
        for (const sceneId of pack.scenes) collectPathStrings(await readJson(join(staging, 'mg', sceneId, 'scene.json')), found)
        const packed = await packFiles(staging, [...found])
        const toRef = packedRefOf(packed.refs)
        next = { ...rewriteStrings(doc, toRef), pack: { ...pack, media: packed.files.length > 0, files: packed.files, missing: packed.missing, bytes: packed.bytes } }
        await rewriteScenes(staging, pack.scenes, (meta) => rewriteStrings(meta, toRef))
        note = `现在打包了 ${packed.files.length} 个素材文件${packed.missing.length ? `，${packed.missing.length} 个原文件已经找不到` : ''}`
      }
    } else if (pack.media) {
      // 不带素材：引用换回原路径（在别的电脑上打开就是离线的真实片段，可以重新链接）
      const originals = new Map(pack.files.map((file) => [file.ref, file.original]))
      const back = unpackRefOf((ref) => originals.get(ref) || undefined)
      next = { ...rewriteStrings(doc, back), pack: { ...pack, media: false, files: [], bytes: 0, missing: [...pack.missing, ...pack.files.map((file) => file.original)] } }
      await rewriteScenes(staging, pack.scenes, (meta) => rewriteStrings(meta, back))
      note = '没带素材文件（记着原路径）'
    } else {
      note = '没带素材文件（记着原路径）'
    }
    await writeJson(join(staging, 'template.json'), next)
    await writeMeta(staging, summaryOf(kind, String(request.id), staging, next))
    // cwd 设在 staging 里、只给相对路径：tar 拿到的全是 ASCII
    const run = await runLogged('templates:export', tarCommand(), ['-c', '-f', `..\\${tag}.zip`, '--format', 'zip', '--options', 'zip:compression=store', '.'], {
      spawn: { cwd: staging },
      timeoutMs: 60 * 60 * 1000,
      slowMs: 60_000,
      data: { kind, id: request.id }
    })
    if (!run.ok || !existsSync(archive)) return fail(tarMissingNote(run) ?? '打包失败（系统自带的 tar 没有跑成功，详情见日志）')
    try {
      await rename(archive, output)
    } catch {
      // 跨盘：复制
      await copyFile(archive, output)
    }
    const bytes = (await stat(output)).size
    mainLog(CAT, 'info', '模板已导出', { kind, id: request.id, output, bytes, 带素材: request.media, ms: Date.now() - started })
    return { ok: true, path: output, message: `已导出到 ${output}（${formatTemplateBytes(bytes)}，${note}）` }
  } catch (error) {
    mainCount('templates.exportFailed')
    mainError(CAT, '导出模板失败', error, { kind, id: request.id })
    return fail(`导出失败：${errorText(error)}`)
  } finally {
    await removeQuietly(staging)
    await removeQuietly(archive)
  }
}

export async function importTemplate(window: BrowserWindow | null, kind: unknown): Promise<TemplateImportResult> {
  if (!isKind(kind)) return fail('模板类型不对')
  const ext = TEMPLATE_FILE_EXT[kind]
  const options = {
    title: `导入${KIND_LABEL[kind]}`,
    properties: ['openFile' as const],
    filters: [{ name: KIND_LABEL[kind], extensions: [ext, 'zip'] }]
  }
  const picked = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options)
  if (picked.canceled || !picked.filePaths[0]) return { ok: false, canceled: true, message: '已取消' }
  return importTemplateFile(kind, picked.filePaths[0])
}

/** 导入一个模板文件（导入按钮、拖放、自检都走这里） */
export async function importTemplateFile(kind: TemplateKind, source: string): Promise<TemplateImportResult> {
  if (!isFile(source)) return fail('文件不存在')
  const root = templateRoot(kind)
  const tag = `.import-${randomBytes(4).toString('hex')}`
  const archive = join(root, `${tag}.zip`)
  const out = join(root, tag)
  try {
    // 先复制成 ASCII 名字再解：tar 只拿相对路径
    await copyFile(source, archive)
    await mkdir(out, { recursive: true })
    const run = await runLogged('templates:import', tarCommand(), ['-x', '-f', `${tag}.zip`, '-C', tag], {
      spawn: { cwd: root },
      timeoutMs: 60 * 60 * 1000,
      slowMs: 60_000,
      data: { kind, source }
    })
    if (!run.ok) return fail(tarMissingNote(run) ?? '解不开这个文件（不是模板文件，或者已经损坏）')
    const link = await findLinks(out)
    if (link) {
      mainLog(CAT, 'warn', '导入的模板里有符号链接 / 目录联接，拒绝导入', { source, link })
      return fail('这个文件里有不安全的内容（链接），已拒绝导入')
    }
    const doc = await readJson(join(out, 'template.json'))
    if (!doc) return fail('不是模板文件：里面没有 template.json')
    if (doc.format !== FORMAT[kind]) {
      const other = doc.format === VIDEO_TEMPLATE_FORMAT ? '视频模板' : doc.format === COVER_TEMPLATE_FORMAT ? '封面模板' : ''
      return fail(other ? `这是${other}，请到「${other === '视频模板' ? '视频模板' : '封面预设'}」页导入` : '不是这个软件的模板文件')
    }
    const pack = packOf(doc)
    // 名字不和已有模板重
    const taken = new Set((await listTemplates(kind)).map((item) => item.name))
    let name = cleanName(doc.name, '导入的模板')
    for (let n = 2; taken.has(name); n += 1) name = `${cleanName(doc.name, '导入的模板')} (${n})`
    const id = newTemplateId()
    const next = { ...doc, id, name, pack }
    await writeJson(join(out, 'template.json'), next)
    const dir = join(root, id)
    await rename(out, dir)
    const summary = summaryOf(kind, id, dir, next)
    await writeMeta(dir, summary)
    mainCount(`templates.import.${kind}`)
    mainLog(CAT, 'info', '模板已导入', { kind, id, name, source, 文件: pack.files.length, 场景: pack.scenes.length, 文档: pack.docs.length })
    const versionNote = typeof doc.version === 'number' && doc.version > TEMPLATE_VERSION ? '（这个模板来自更新的版本，部分内容可能用不上）' : ''
    return {
      ok: true,
      summary,
      message: `已导入${KIND_LABEL[kind]}「${name}」${pack.media ? `（带 ${pack.files.length} 个素材文件）` : '（没带素材文件，套用后片段需要重新链接）'}${versionNote}`
    }
  } catch (error) {
    mainCount('templates.importFailed')
    mainError(CAT, '导入模板失败', error, { kind, source })
    return fail(`导入失败：${errorText(error)}`)
  } finally {
    await removeQuietly(archive)
    await removeQuietly(out)
  }
}
