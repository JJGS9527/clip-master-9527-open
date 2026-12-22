/**
 * 自定义技能：读盘 → 解析 → 校验 → 注册给模型和界面。
 *
 * 文件在 `<资产目录>\技能\<slug>\SKILL.md`（主进程 main/skillFiles.ts 只管搬文件）。
 * 模型那一侧（skillIndexPrompt / load_skill / search_skills）是同步读 `allSkills()` 的，
 * 所以这里在启动、换工程、保存 / 导入 / 删除之后异步重读一遍并 `setCustomSkills`，
 * 发消息时技能表永远是现成的。
 *
 * 校验不通过的技能**照样列出来**（界面上标红、给出原因），但不交给模型 ——
 * 否则用户看不到自己放进去的文件去哪了，也没法改。
 */

import { AGENT_TOOLS } from '../../../shared/agentChat'
import {
  lintSkill,
  parseSkillMarkdown,
  serializeSkillMarkdown,
  SKILL_SLUG_RE,
  toSkillSlug,
  type SkillDoc,
  type SkillFileEntry,
  type SkillFileResult,
  type SkillLintResult,
  type SkillRefFile
} from '../../../shared/skillFiles'
import { BUILTIN_SKILL_SLUGS, setCustomSkills, type AgentSkill } from './agentSkills'
import { uiAction, uiFail } from './uiLog'

const KNOWN_TOOLS: ReadonlySet<string> = new Set(AGENT_TOOLS.map((tool) => tool.name))

/** 界面用：每个自定义技能的原始文件 + 解析结果 + 校验结果（包括校验不过、没交给模型的） */
export type CustomSkillRecord = {
  slug: string
  dir: string
  doc: SkillDoc
  refs: SkillRefFile[]
  lint: SkillLintResult
  /** 解析阶段的提示（没有 frontmatter 之类） */
  notes: string[]
  mtimeMs: number
}

let records: CustomSkillRecord[] = []
let loading: Promise<CustomSkillRecord[]> | null = null
const listeners = new Set<() => void>()

export function customSkillRecords(): CustomSkillRecord[] {
  return records
}

export function subscribeCustomSkills(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** 引用标题：取引用正文第一行标题，没有就用第一句 */
function refTitle(ref: SkillRefFile): string {
  const heading = /^\s*#{1,3}\s+(.+)$/m.exec(ref.body)?.[1]?.trim()
  if (heading) return heading.slice(0, 60)
  const first = ref.body.trim().split(/\n|。/)[0] ?? ''
  return first.slice(0, 60) || ref.name
}

export function lintSkillDoc(doc: SkillDoc, refs: SkillRefFile[], dirName?: string): SkillLintResult {
  return lintSkill(doc, { refs, knownTools: KNOWN_TOOLS, reservedSlugs: BUILTIN_SKILL_SLUGS, dirName })
}

function toRecord(entry: SkillFileEntry): CustomSkillRecord {
  const parsed = parseSkillMarkdown(entry.markdown, entry.slug)
  const doc: SkillDoc = parsed.ok
    ? parsed.doc
    : { name: entry.slug, description: '', title: entry.slug, scenarios: [], tools: [], checkpoints: [], body: '' }
  const lint = parsed.ok ? lintSkillDoc(doc, entry.refs, entry.slug) : { errors: [parsed.message], warnings: [] }
  return {
    slug: entry.slug,
    dir: entry.dir,
    doc,
    refs: entry.refs,
    lint,
    notes: parsed.ok ? parsed.notes : [],
    mtimeMs: entry.mtimeMs
  }
}

function toAgentSkill(record: CustomSkillRecord): AgentSkill {
  const { doc } = record
  return {
    id: `custom-${record.slug}`,
    // 以目录名为准：模型 load_skill 用它，主进程也按它找文件
    slug: record.slug,
    name: doc.title || doc.name,
    description: doc.description,
    scenarios: doc.scenarios,
    body: doc.body,
    tools: doc.tools.filter((tool) => KNOWN_TOOLS.has(tool)),
    checkpoints: doc.checkpoints,
    source: 'custom',
    refs: record.refs.map((ref) => ({ name: ref.name, title: refTitle(ref), body: ref.body })),
    genre: doc.genre,
    dir: record.dir,
    lint: record.lint
  }
}

/**
 * 交给模型 + 通知界面。
 *
 * 不直接 import agentStore：agentStore → agentRun → agentTools → 这里 会成环（见 agentModelRef.ts 的同类说明），
 * 由 agentStore 自己订阅 {@link subscribeCustomSkills} 刷新技能列表。
 */
function publish(): void {
  setCustomSkills(records.filter((record) => !record.lint.errors.length).map(toAgentSkill))
  for (const listener of listeners) listener()
}

/** 重读全部自定义技能。并发调用合并成一次。 */
export function loadCustomSkills(): Promise<CustomSkillRecord[]> {
  if (loading) return loading
  loading = (async () => {
    try {
      const entries = await window.desktop.listSkillFiles()
      records = entries.map(toRecord).sort((a, b) => b.mtimeMs - a.mtimeMs)
      publish()
      const broken = records.filter((record) => record.lint.errors.length)
      uiAction('skills', '已装载自定义技能', { 数量: records.length, 可用: records.length - broken.length, 有错误: broken.length })
      return records
    } catch (error) {
      uiFail('skills', '读取自定义技能失败', error)
      return records
    } finally {
      loading = null
    }
  })()
  return loading
}

/** 技能编辑表单 / AI 沉淀用的输入 */
export type SkillDraft = {
  name: string
  title: string
  description: string
  scenarios: string[]
  tools: string[]
  checkpoints: string[]
  genre?: string
  body: string
  refs: SkillRefFile[]
}

export function draftFromRecord(record: CustomSkillRecord): SkillDraft {
  const { doc } = record
  return {
    name: record.slug,
    title: doc.title,
    description: doc.description,
    scenarios: doc.scenarios,
    tools: doc.tools,
    checkpoints: doc.checkpoints,
    genre: doc.genre,
    body: doc.body,
    refs: record.refs.map((ref) => ({ ...ref }))
  }
}

export function draftToDoc(draft: SkillDraft): SkillDoc {
  return {
    name: draft.name.trim(),
    title: draft.title.trim() || draft.name.trim(),
    description: draft.description.trim(),
    scenarios: draft.scenarios.map((item) => item.trim()).filter(Boolean),
    tools: draft.tools.map((item) => item.trim()).filter(Boolean),
    checkpoints: draft.checkpoints.map((item) => item.trim()).filter(Boolean),
    genre: draft.genre?.trim() || undefined,
    body: draft.body.trim()
  }
}

export function lintDraft(draft: SkillDraft): SkillLintResult {
  const refs = draft.refs.map((ref) => ({ name: ref.name.trim(), body: ref.body }))
  return lintSkillDoc(draftToDoc(draft), refs)
}

export type SaveSkillOutcome = SkillFileResult & { lint?: SkillLintResult }

/**
 * 保存一个技能（新建或覆盖）。校验有错误就不写盘，把错误原样返回。
 *
 * `previousSlug`：编辑时改了英文名，目录跟着改名。
 * `noOverwrite`：新建 / AI 沉淀时防止覆盖同名技能。
 */
export async function saveCustomSkill(
  draft: SkillDraft,
  options: { previousSlug?: string; noOverwrite?: boolean } = {}
): Promise<SaveSkillOutcome> {
  const doc = draftToDoc(draft)
  const refs = draft.refs
    .map((ref) => ({ name: ref.name.trim(), body: ref.body.trim() }))
    .filter((ref) => ref.name || ref.body)
  const lint = lintSkillDoc(doc, refs)
  if (lint.errors.length) return { ok: false, message: `技能有 ${lint.errors.length} 处错误：${lint.errors[0]}`, lint }
  const result = await window.desktop.saveSkillFile({
    slug: doc.name,
    markdown: serializeSkillMarkdown(doc),
    refs,
    ...(options.previousSlug && options.previousSlug !== doc.name ? { previousSlug: options.previousSlug } : {}),
    ...(options.noOverwrite ? { noOverwrite: true } : {})
  })
  if (result.ok) {
    uiAction('skills', '已保存技能', { slug: doc.name, 引用: refs.length, 警告: lint.warnings.length })
    await loadCustomSkills()
  }
  return { ...result, lint }
}

export async function deleteCustomSkill(slug: string): Promise<SkillFileResult> {
  const result = await window.desktop.deleteSkillFile(slug)
  if (result.ok) await loadCustomSkills()
  return result
}

export async function importCustomSkills(kind: 'dir' | 'file'): Promise<string> {
  const result = await window.desktop.importSkills(kind)
  if (result.imported.length) await loadCustomSkills()
  const failed = result.failed.length ? `\n失败：${result.failed.map((item) => `${item.path}：${item.message}`).join('\n')}` : ''
  return `${result.message}${failed}`
}

export async function exportCustomSkill(slug: string): Promise<string> {
  const result = await window.desktop.exportSkill(slug)
  return result.message
}

export async function openCustomSkillsDir(): Promise<string> {
  const result = await window.desktop.openSkillsDir()
  return result.message
}

/** 新技能的空白草稿（带一份能过校验的骨架，用户照着改） */
export function blankSkillDraft(): SkillDraft {
  return {
    name: '',
    title: '',
    description: '',
    scenarios: [],
    tools: [],
    checkpoints: [],
    body: ['# 技能名', '', '## 目标', '', '这个技能要把视频做成什么样。', '', '## 步骤', '', '1. ', '2. ', '3. ', '', '## 检查', '', '- '].join('\n'),
    refs: []
  }
}

/** AI / 导入起的名字不规范时，给一个合法且不冲突的 slug */
export function uniqueSkillSlug(raw: string): string {
  const base = SKILL_SLUG_RE.test(raw) ? raw : toSkillSlug(raw, 'my-skill')
  const taken = new Set([...BUILTIN_SKILL_SLUGS, ...records.map((record) => record.slug)])
  if (!taken.has(base)) return base
  for (let n = 2; n < 100; n += 1) {
    const next = `${base.slice(0, 60)}-${n}`
    if (!taken.has(next)) return next
  }
  return `${base.slice(0, 50)}-${Date.now().toString(36)}`
}
