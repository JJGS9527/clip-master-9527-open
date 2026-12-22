/**
 * 自定义技能的落盘：`<资产目录>\技能\<slug>\SKILL.md` + `references\*.md`。
 *
 * 和自定义动效一样「一个技能一个目录」：用户可以直接把某个技能文件夹发给别人，
 * 对方用「导入」或者直接丢进这个目录就能用；也可以拿去 Claude Code / Codex 里跑（agentskills 规范）。
 *
 * 这里只管搬文件和路径安全，**不做内容校验**：SKILL.md 的解析和 lint 在渲染进程
 * （`shared/skillFiles.ts`），它要对照工具清单和内置技能名，那些只有渲染进程知道。
 *
 * 删除走系统回收站（`shell.trashItem`）：技能是用户的心血，误删要能找回来。
 */

import { existsSync } from 'node:fs'
import { copyFile, mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { shell } from 'electron'
import {
  SKILL_BODY_HARD_MAX,
  SKILL_NAME_MAX,
  SKILL_REF_MAX,
  SKILL_REF_NAME_RE,
  SKILL_REFS_MAX,
  SKILL_SLUG_RE,
  parseSkillMarkdown,
  serializeSkillMarkdown,
  toSkillSlug,
  type SkillFileEntry,
  type SkillFileResult,
  type SkillImportResult,
  type SkillRefFile,
  type SkillSaveRequest
} from '../shared/skillFiles'
import { mainCount, mainError, mainLog } from './fileLog'
import { assetRoot } from './storage'

const CAT = 'skills'
const SKILL_FILE = 'SKILL.md'
const REF_DIR = 'references'
/** 单个 SKILL.md 读盘上限（字符）。正文硬上限之外再留 frontmatter 的余量 */
const MAX_MARKDOWN = SKILL_BODY_HARD_MAX + 8000
/** 导出时整个目录的文件数上限（防止有人把整个工程丢进技能目录） */
const MAX_EXPORT_FILES = 300

export function skillsRoot(): string {
  return join(assetRoot(), '技能')
}

async function ensureRoot(): Promise<string> {
  const root = skillsRoot()
  if (!existsSync(root)) await mkdir(root, { recursive: true })
  return root
}

/** target 必须在 root 里面（防 ../ 穿越） */
function inside(root: string, target: string): boolean {
  const rel = relative(resolve(root), resolve(target))
  return Boolean(rel) && !rel.startsWith('..') && !rel.includes(':')
}

function validSlug(slug: unknown): slug is string {
  return typeof slug === 'string' && slug.length <= SKILL_NAME_MAX && SKILL_SLUG_RE.test(slug)
}

/** 找 SKILL.md（大小写不敏感：有人写成 skill.md） */
async function findSkillFile(dir: string): Promise<string | null> {
  try {
    const names = await readdir(dir)
    const hit = names.find((name) => name.toLowerCase() === SKILL_FILE.toLowerCase())
    return hit ? join(dir, hit) : null
  } catch {
    return null
  }
}

async function readRefs(dir: string): Promise<SkillRefFile[]> {
  const refDir = join(dir, REF_DIR)
  if (!existsSync(refDir)) return []
  const out: SkillRefFile[] = []
  let names: string[] = []
  try {
    names = await readdir(refDir)
  } catch {
    return []
  }
  for (const name of names.sort()) {
    if (!name.toLowerCase().endsWith('.md') || out.length >= SKILL_REFS_MAX) continue
    try {
      const body = await readFile(join(refDir, name), 'utf8')
      out.push({ name: name.slice(0, -3), body: body.slice(0, SKILL_REF_MAX) })
    } catch (error) {
      mainError(CAT, '引用文档读不出来，跳过', error, { dir, name })
    }
  }
  return out
}

/** 读出全部自定义技能。坏的跳过并留痕，不影响其它。 */
export async function listSkillFiles(): Promise<SkillFileEntry[]> {
  const root = await ensureRoot()
  const out: SkillFileEntry[] = []
  let entries: import('node:fs').Dirent[] = []
  try {
    entries = await readdir(root, { withFileTypes: true })
  } catch (error) {
    mainError(CAT, '读不出技能目录', error, { root })
    return []
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const dir = join(root, entry.name)
    const file = await findSkillFile(dir)
    if (!file) continue
    try {
      const markdown = await readFile(file, 'utf8')
      if (markdown.length > MAX_MARKDOWN) {
        mainLog(CAT, 'warn', 'SKILL.md 过大，跳过', { dir, 字数: markdown.length })
        continue
      }
      const info = await stat(file)
      out.push({ slug: entry.name, dir, markdown, refs: await readRefs(dir), mtimeMs: info.mtimeMs })
    } catch (error) {
      mainError(CAT, 'SKILL.md 读不出来，跳过', error, { dir })
      mainCount('skills.readFailed')
    }
  }
  mainLog(CAT, 'info', '已读出自定义技能', { 数量: out.length, root })
  return out
}

function checkRefs(refs: SkillRefFile[]): string | null {
  if (refs.length > SKILL_REFS_MAX) return `引用文档最多 ${SKILL_REFS_MAX} 个`
  const seen = new Set<string>()
  for (const ref of refs) {
    if (typeof ref?.name !== 'string' || !SKILL_REF_NAME_RE.test(ref.name)) return `引用名「${String(ref?.name)}」不合法`
    if (seen.has(ref.name.toLowerCase())) return `引用名「${ref.name}」重复`
    seen.add(ref.name.toLowerCase())
    if (typeof ref.body !== 'string' || ref.body.length > SKILL_REF_MAX) return `引用「${ref.name}」超过 ${SKILL_REF_MAX} 字`
  }
  return null
}

/** 把引用文档目录同步成 refs 这份清单（多出来的 .md 删掉，非 .md 文件不动） */
async function syncRefs(dir: string, refs: SkillRefFile[]): Promise<void> {
  const refDir = join(dir, REF_DIR)
  if (refs.length && !existsSync(refDir)) await mkdir(refDir, { recursive: true })
  const keep = new Set(refs.map((ref) => `${ref.name}.md`.toLowerCase()))
  for (const ref of refs) await writeFile(join(refDir, `${ref.name}.md`), ref.body, 'utf8')
  if (!existsSync(refDir)) return
  for (const name of await readdir(refDir)) {
    if (name.toLowerCase().endsWith('.md') && !keep.has(name.toLowerCase())) {
      await unlink(join(refDir, name)).catch(() => undefined)
    }
  }
}

/** 保存（新建 / 覆盖 / 改名）一个技能。 */
export async function saveSkillFile(request: SkillSaveRequest): Promise<SkillFileResult> {
  const { slug, markdown, previousSlug } = request
  const refs = Array.isArray(request.refs) ? request.refs : []
  if (!validSlug(slug)) return { ok: false, message: `技能名「${String(slug)}」不合法：只能用小写字母、数字和短横线` }
  if (previousSlug !== undefined && !validSlug(previousSlug)) return { ok: false, message: '旧技能名不合法' }
  if (typeof markdown !== 'string' || !markdown.trim()) return { ok: false, message: 'SKILL.md 是空的' }
  if (markdown.length > MAX_MARKDOWN) return { ok: false, message: `SKILL.md 太大（${markdown.length} 字）` }
  const refIssue = checkRefs(refs)
  if (refIssue) return { ok: false, message: refIssue }
  try {
    const root = await ensureRoot()
    const dir = join(root, slug)
    if (!inside(root, dir)) return { ok: false, message: '路径不合法' }
    const renaming = Boolean(previousSlug && previousSlug !== slug)
    if (renaming && existsSync(dir)) return { ok: false, exists: true, message: `已经有叫「${slug}」的技能了，换个名字` }
    if (!renaming && request.noOverwrite && existsSync(dir)) {
      return { ok: false, exists: true, message: `已经有叫「${slug}」的技能了（不覆盖）。换个名字，或者让用户确认后再覆盖` }
    }
    if (renaming && previousSlug) {
      const old = join(root, previousSlug)
      if (existsSync(old)) await rename(old, dir)
    }
    if (!existsSync(dir)) await mkdir(dir, { recursive: true })
    // 目录里原来的 SKILL.md 可能是小写 skill.md，统一写成规范名，旧的删掉
    const existing = await findSkillFile(dir)
    if (existing && basename(existing) !== SKILL_FILE) await unlink(existing).catch(() => undefined)
    const path = join(dir, SKILL_FILE)
    await writeFile(path, markdown, 'utf8')
    await syncRefs(dir, refs)
    mainLog(CAT, 'info', '已保存技能', { slug, 改名自: renaming ? previousSlug : undefined, 字数: markdown.length, 引用: refs.length })
    mainCount('skills.saved')
    return { ok: true, slug, path, message: `已保存技能「${slug}」` }
  } catch (error) {
    mainError(CAT, '保存技能失败', error, { slug })
    mainCount('skills.saveFailed')
    return { ok: false, message: error instanceof Error ? error.message : '写文件失败' }
  }
}

/** 删除一个技能：整个目录进系统回收站。 */
export async function deleteSkillFile(slug: string): Promise<SkillFileResult> {
  if (!validSlug(slug)) return { ok: false, message: '技能名不合法' }
  const root = await ensureRoot()
  const dir = join(root, slug)
  if (!inside(root, dir)) return { ok: false, message: '路径不合法' }
  if (!existsSync(dir)) return { ok: true, slug, message: '技能已经不在了' }
  try {
    await shell.trashItem(dir)
    mainLog(CAT, 'info', '技能已移到回收站', { slug })
    mainCount('skills.deleted')
    return { ok: true, slug, message: `已把技能「${slug}」移到回收站` }
  } catch (error) {
    mainError(CAT, '删除技能失败', error, { slug })
    return { ok: false, message: `没能移到回收站：${error instanceof Error ? error.message : String(error)}` }
  }
}

/** 引用名安全化（导入别人的技能时文件名可能不规范） */
function safeRefName(raw: string, used: Set<string>): string | null {
  let name = raw
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}_-]+/gu, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 64)
  if (!name) return null
  if (!SKILL_REF_NAME_RE.test(name)) return null
  let n = 2
  const base = name
  while (used.has(name.toLowerCase())) name = `${base.slice(0, 60)}-${n++}`
  used.add(name.toLowerCase())
  return name
}

/** 导入一个技能目录（里面有 SKILL.md）或单个 .md 文件 */
async function importOne(root: string, source: string, file: string, refsFrom: string | null): Promise<{ slug: string } | { error: string }> {
  const markdown = await readFile(file, 'utf8')
  if (markdown.length > MAX_MARKDOWN) return { error: `SKILL.md 太大（${markdown.length} 字）` }
  const baseName =
    basename(file).toLowerCase() === SKILL_FILE.toLowerCase() ? basename(dirname(file)) : basename(file).replace(/\.md$/i, '')
  const parsed = parseSkillMarkdown(markdown, toSkillSlug(baseName, 'imported-skill'))
  if (!parsed.ok) return { error: parsed.message }
  let out = markdown
  let slug = parsed.doc.name
  if (!validSlug(slug)) {
    // 名字不合规（中文、空格、下划线）：换成合法 slug 并把 frontmatter 按规范重写
    slug = toSkillSlug(slug || baseName, 'imported-skill')
    out = serializeSkillMarkdown({ ...parsed.doc, name: slug, title: parsed.doc.title || parsed.doc.name })
  }
  const dir = join(root, slug)
  if (!inside(root, dir)) return { error: '路径不合法' }
  if (existsSync(dir)) return { error: `已经有叫「${slug}」的技能了：先删掉或改名再导入` }
  const refs: SkillRefFile[] = []
  if (refsFrom) {
    const used = new Set<string>()
    for (const ref of await readRefs(refsFrom)) {
      const name = safeRefName(ref.name, used)
      if (name) refs.push({ name, body: ref.body })
    }
  }
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, SKILL_FILE), out, 'utf8')
  await syncRefs(dir, refs)
  mainLog(CAT, 'info', '已导入技能', { slug, 来源: source, 引用: refs.length })
  mainCount('skills.imported')
  return { slug }
}

/**
 * 导入：每个路径可以是
 * - 一个技能目录（里面有 SKILL.md，可选 references/）；
 * - 一个技能合集目录（子目录各有 SKILL.md，只看一层）；
 * - 一个 .md 文件（当成 SKILL.md，没有引用）。
 */
export async function importSkillPaths(paths: string[]): Promise<SkillImportResult> {
  const root = await ensureRoot()
  const imported: string[] = []
  const failed: Array<{ path: string; message: string }> = []
  for (const source of paths.slice(0, 50)) {
    try {
      const info = await stat(source)
      if (info.isFile()) {
        if (!/\.md$/i.test(source)) {
          failed.push({ path: source, message: '只能导入 .md 文件或技能文件夹' })
          continue
        }
        const refsFrom = basename(source).toLowerCase() === SKILL_FILE.toLowerCase() ? dirname(source) : null
        const result = await importOne(root, source, source, refsFrom)
        if ('slug' in result) imported.push(result.slug)
        else failed.push({ path: source, message: result.error })
        continue
      }
      const own = await findSkillFile(source)
      if (own) {
        const result = await importOne(root, source, own, source)
        if ('slug' in result) imported.push(result.slug)
        else failed.push({ path: source, message: result.error })
        continue
      }
      // 合集：一层子目录
      let found = 0
      for (const entry of await readdir(source, { withFileTypes: true })) {
        if (!entry.isDirectory() || found >= 50) continue
        const sub = join(source, entry.name)
        const file = await findSkillFile(sub)
        if (!file) continue
        found += 1
        const result = await importOne(root, sub, file, sub)
        if ('slug' in result) imported.push(result.slug)
        else failed.push({ path: sub, message: result.error })
      }
      if (!found) failed.push({ path: source, message: '这个文件夹里没有 SKILL.md（子文件夹里也没有）' })
    } catch (error) {
      mainError(CAT, '导入技能失败', error, { source })
      failed.push({ path: source, message: error instanceof Error ? error.message : String(error) })
    }
  }
  const message = imported.length
    ? `已导入 ${imported.length} 个技能：${imported.join('、')}${failed.length ? `；${failed.length} 个失败` : ''}`
    : failed.length
      ? `没有导入成功：${failed[0]?.message ?? ''}`
      : '没有选择任何文件'
  return { ok: imported.length > 0, message, imported, failed }
}

async function copyTree(from: string, to: string, budget: { files: number }): Promise<void> {
  await mkdir(to, { recursive: true })
  for (const entry of await readdir(from, { withFileTypes: true })) {
    if (budget.files >= MAX_EXPORT_FILES) throw new Error(`文件太多（超过 ${MAX_EXPORT_FILES} 个），停止导出`)
    const src = join(from, entry.name)
    const dst = join(to, entry.name)
    if (entry.isDirectory()) await copyTree(src, dst, budget)
    else if (entry.isFile()) {
      budget.files += 1
      await copyFile(src, dst)
    }
  }
}

/** 导出：把技能目录整个复制到 targetDir\<slug>（已存在则拒绝，不覆盖别人的文件） */
export async function exportSkillTo(slug: string, targetDir: string): Promise<SkillFileResult> {
  if (!validSlug(slug)) return { ok: false, message: '技能名不合法' }
  const root = await ensureRoot()
  const dir = join(root, slug)
  if (!existsSync(dir)) return { ok: false, message: `找不到技能「${slug}」` }
  const target = join(targetDir, slug)
  if (existsSync(target)) return { ok: false, exists: true, message: `目标位置已经有「${slug}」文件夹了` }
  try {
    await copyTree(dir, target, { files: 0 })
    mainLog(CAT, 'info', '已导出技能', { slug, target })
    return { ok: true, slug, path: target, message: `已导出到 ${target}` }
  } catch (error) {
    mainError(CAT, '导出技能失败', error, { slug, target })
    return { ok: false, message: error instanceof Error ? error.message : '复制失败' }
  }
}

/** 在资源管理器里打开技能目录 */
export async function openSkillsDir(): Promise<{ ok: boolean; dir: string; message: string }> {
  const dir = await ensureRoot()
  const error = await shell.openPath(dir)
  return error ? { ok: false, dir, message: error } : { ok: true, dir, message: `已打开 ${dir}` }
}
