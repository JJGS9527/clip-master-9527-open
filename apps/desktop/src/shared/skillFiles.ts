/**
 * 自定义技能（SKILL.md）的文件格式：解析、序列化、校验。主进程和渲染进程共用。
 *
 * ## 目录结构
 *
 * ```
 * <资产目录>\技能\<slug>\SKILL.md          内核：frontmatter + 工作流正文（建议 ≤5000 字）
 * <资产目录>\技能\<slug>\references\*.md   引用文档：按需用 load_skill(name, ref) 加载，一层，不嵌套
 * ```
 *
 * ## 为什么兼容 agentskills.io
 *
 * 这套规范是 Claude Code / Codex / vercel-labs skills 等工具共用的 SKILL.md 格式：
 * 别人写的口播 / 包装技能可以直接拖进来用，我们这边沉淀的风格技能也能拿去别的 agent 里跑。
 * 规范只约定 `name`（小写短横线、≤64、等于目录名）、`description`（≤1024）、`license`、
 * `allowed-tools`（空格分隔）、`metadata`（字符串表）。我们自己的字段一律放进 metadata：
 * `title`（中文名）、`scenarios`（触发词）、`checkpoints`（必须停下来确认的节点）、`genre`（题材）。
 *
 * ## 为什么是两级（内核 + 引用）
 *
 * 狗头军师的实测：内核 ≤150 行 / 5000 字 + 每次只按需读 1–3 个引用，上下文比整本塞进去少一半，
 * 效果不降。所以校验会在内核过长时提醒「拆成引用」，而不是一刀切拒绝。
 *
 * frontmatter 只实现 YAML 的一个子集（标量、引号串、行内 / 块列表、一层嵌套表、`|` `>` 块标量），
 * 够读规范里的全部字段和常见写法，不引入 YAML 依赖。
 */

/** 技能名：小写字母数字 + 单个短横线分隔（agentskills 规范） */
export const SKILL_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const SKILL_NAME_MAX = 64
export const SKILL_DESCRIPTION_MAX = 1024
/** 内核建议上限：超过就提醒拆引用 */
export const SKILL_BODY_SOFT_MAX = 5000
/** 内核硬上限：再长就是写错了（或者把整本书塞进来了） */
export const SKILL_BODY_HARD_MAX = 60_000
export const SKILL_REF_MAX = 60_000
export const SKILL_REFS_MAX = 30
/** 引用文件名（不含 .md）：字母（含中文）数字开头，允许短横线下划线 */
export const SKILL_REF_NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N}_-]{0,63}$/u

export type SkillRefFile = {
  /** 文件名去掉 .md，也是 load_skill 的 ref 参数 */
  name: string
  body: string
}

/** 主进程读出的一个技能目录 */
export type SkillFileEntry = {
  /** 目录名 */
  slug: string
  dir: string
  markdown: string
  refs: SkillRefFile[]
  mtimeMs: number
}

export type SkillSaveRequest = {
  slug: string
  markdown: string
  refs: SkillRefFile[]
  /** 改名时的旧 slug：目录跟着改名 */
  previousSlug?: string
  /** true = 这个 slug 已经有技能时拒绝（新建 / AI 沉淀时防止覆盖） */
  noOverwrite?: boolean
}

export type SkillFileResult = {
  ok: boolean
  message: string
  slug?: string
  path?: string
  /** noOverwrite 撞上已有的 */
  exists?: boolean
}

export type SkillImportResult = {
  ok: boolean
  message: string
  imported: string[]
  failed: Array<{ path: string; message: string }>
}

/** SKILL.md 解析后的结构 */
export type SkillDoc = {
  name: string
  description: string
  /** 中文显示名（metadata.title），没写就用 name */
  title: string
  scenarios: string[]
  tools: string[]
  checkpoints: string[]
  genre?: string
  license?: string
  body: string
}

type YamlScalar = string | string[]
type YamlMap = { [key: string]: YamlScalar | YamlMap }

const indentOf = (line: string): number => line.length - line.trimStart().length

function unquote(raw: string): string {
  const s = raw.trim()
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) {
    try {
      return JSON.parse(s) as string
    } catch {
      return s.slice(1, -1)
    }
  }
  if (s.length >= 2 && s.startsWith("'") && s.endsWith("'")) return s.slice(1, -1).replace(/''/g, "'")
  // 行尾注释：「空白 + #」之后的都是注释
  const hash = s.search(/\s#/)
  return (hash >= 0 ? s.slice(0, hash) : s).trim()
}

function flowList(raw: string): string[] | null {
  const s = raw.trim()
  if (!s.startsWith('[') || !s.endsWith(']')) return null
  return s
    .slice(1, -1)
    .split(',')
    .map(unquote)
    .filter(Boolean)
}

function parseYamlLines(lines: string[]): YamlMap {
  const out: YamlMap = {}
  let i = 0
  while (i < lines.length) {
    const line = lines[i] ?? ''
    if (!line.trim() || line.trimStart().startsWith('#')) {
      i += 1
      continue
    }
    const indent = indentOf(line)
    const match = /^([A-Za-z0-9_.-]+)\s*:(.*)$/.exec(line.trim())
    i += 1
    if (!match) continue
    const key = match[1] as string
    const rest = (match[2] ?? '').trim()
    if (/^[|>][+-]?$/.test(rest)) {
      // 块标量：比 key 缩进更深的行（空行也算）
      const buf: string[] = []
      while (i < lines.length && (!(lines[i] ?? '').trim() || indentOf(lines[i] ?? '') > indent)) {
        buf.push(lines[i] ?? '')
        i += 1
      }
      const filled = buf.filter((item) => item.trim())
      const min = filled.length ? Math.min(...filled.map(indentOf)) : 0
      const texts = buf.map((item) => item.slice(min))
      out[key] = rest.startsWith('>')
        ? texts
          .join('\n')
          .split(/\n{2,}/)
          .map((para) => para.replace(/\s*\n\s*/g, ' ').trim())
          .join('\n')
          .trim()
        : texts.join('\n').trimEnd()
      continue
    }
    if (rest) {
      out[key] = flowList(rest) ?? unquote(rest)
      continue
    }
    // 嵌套：列表（「- 」开头，允许和 key 同缩进）或下一层表
    const child: string[] = []
    while (i < lines.length) {
      const next = lines[i] ?? ''
      if (!next.trim()) {
        child.push(next)
        i += 1
        continue
      }
      const nextIndent = indentOf(next)
      if (nextIndent > indent || (nextIndent === indent && next.trimStart().startsWith('- '))) {
        child.push(next)
        i += 1
        continue
      }
      break
    }
    const filled = child.filter((item) => item.trim())
    if (!filled.length) {
      out[key] = ''
      continue
    }
    if (filled[0]?.trimStart().startsWith('-')) {
      out[key] = filled
        .filter((item) => item.trimStart().startsWith('-'))
        .map((item) => unquote(item.trimStart().slice(1)))
        .filter(Boolean)
      continue
    }
    const min = Math.min(...filled.map(indentOf))
    out[key] = parseYamlLines(filled.map((item) => item.slice(min)))
  }
  return out
}

/** 拆出 frontmatter。没有就返回 null（整篇当正文）。 */
function splitFrontmatter(markdown: string): { front: string[] | null; body: string } {
  const text = markdown.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const lines = text.split('\n')
  if ((lines[0] ?? '').trim() !== '---') return { front: null, body: text }
  for (let i = 1; i < lines.length; i += 1) {
    const mark = (lines[i] ?? '').trim()
    if (mark === '---' || mark === '...') {
      return { front: lines.slice(1, i), body: lines.slice(i + 1).join('\n') }
    }
  }
  return { front: null, body: text }
}

const asText = (value: YamlScalar | YamlMap | undefined): string => {
  if (typeof value === 'string') return value.trim()
  if (Array.isArray(value)) return value.join(', ').trim()
  return ''
}

/** 列表字段：接受 YAML 列表，也接受按分隔符写在一个字符串里 */
function asList(value: YamlScalar | YamlMap | undefined, separators: RegExp): string[] {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split(separators) : []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of raw) {
    const clean = item.trim()
    if (!clean || seen.has(clean)) continue
    seen.add(clean)
    out.push(clean)
  }
  return out
}

export type SkillParseResult = { ok: true; doc: SkillDoc; notes: string[] } | { ok: false; message: string }

/**
 * 解析 SKILL.md。
 *
 * `fallbackName`：frontmatter 里没写 name 时用它（通常是目录名 / 文件名）。
 * 解析本身尽量宽松（能读就读），对错交给 {@link lintSkill}。
 */
export function parseSkillMarkdown(markdown: string, fallbackName = ''): SkillParseResult {
  if (typeof markdown !== 'string' || !markdown.trim()) return { ok: false, message: 'SKILL.md 是空的' }
  const notes: string[] = []
  const { front, body } = splitFrontmatter(markdown)
  const map: YamlMap = front ? parseYamlLines(front) : {}
  if (!front) notes.push('没有 frontmatter（--- 包起来的 name / description），整篇按正文处理')
  const metaRaw = map.metadata
  const meta: YamlMap = metaRaw && typeof metaRaw === 'object' && !Array.isArray(metaRaw) ? metaRaw : {}
  const pick = (...keys: string[]): YamlScalar | YamlMap | undefined => {
    for (const key of keys) {
      if (map[key] !== undefined) return map[key]
      if (meta[key] !== undefined) return meta[key]
    }
    return undefined
  }
  const name = asText(map.name) || fallbackName
  const title = asText(pick('title', 'display_name', 'displayName')) || name
  // 正文开头如果是「# 标题」，没写 title 时拿它当中文名
  const heading = /^\s*#\s+(.+)$/m.exec(body)?.[1]?.trim()
  const doc: SkillDoc = {
    name,
    description: asText(map.description),
    title: title === name && heading ? heading.slice(0, 40) : title,
    scenarios: asList(pick('scenarios', 'triggers', 'keywords'), /[,，、;；|\n]/),
    tools: asList(map['allowed-tools'] ?? pick('tools'), /[\s,，;；|]+/),
    checkpoints: asList(pick('checkpoints'), /[;；|\n]/),
    genre: asText(pick('genre')) || undefined,
    license: asText(map.license) || undefined,
    body: body.trim()
  }
  return { ok: true, doc, notes }
}

/** 双引号串：JSON 的转义是 YAML 双引号串的子集 */
const quote = (value: string): string => JSON.stringify(value)

/** 写回 SKILL.md（frontmatter 字段顺序固定，便于 diff）。 */
export function serializeSkillMarkdown(doc: SkillDoc): string {
  const lines = ['---', `name: ${doc.name}`, `description: ${quote(doc.description)}`]
  if (doc.license) lines.push(`license: ${quote(doc.license)}`)
  if (doc.tools.length) lines.push(`allowed-tools: ${doc.tools.join(' ')}`)
  lines.push('metadata:', `  title: ${quote(doc.title || doc.name)}`)
  if (doc.scenarios.length) lines.push(`  scenarios: ${quote(doc.scenarios.join(', '))}`)
  if (doc.checkpoints.length) lines.push(`  checkpoints: ${quote(doc.checkpoints.join('；'))}`)
  if (doc.genre) lines.push(`  genre: ${quote(doc.genre)}`)
  lines.push('---', '', doc.body.trim(), '')
  return lines.join('\n')
}

export type SkillLintResult = { errors: string[]; warnings: string[] }

/** 疑似密钥：私钥块、常见厂商 key 前缀 */
const SECRET_HARD = /(-----BEGIN [A-Z ]*PRIVATE KEY-----|\bsk-[A-Za-z0-9_-]{20,}|\bAKIA[0-9A-Z]{16}\b|\bghp_[A-Za-z0-9]{30,})/
const SECRET_SOFT = /(api[_-]?key|secret|token|密钥)\s*[:：=]\s*["']?[A-Za-z0-9_\-.]{16,}/i
/** 疑似提示注入：导入别人的技能时最常见的「夹带私货」写法 */
const INJECTION =
  /(忽略(掉)?(以上|之前|前面|上述|所有|全部)的?(所有|全部)?(指令|提示|规则|设定)|无视(系统|以上)|ignore (all )?(the )?(previous|prior|above|earlier) (instructions|prompts|rules)|disregard (the )?(system|previous)|you are now (a|an|in)|jailbreak|越狱模式|developer mode)/i
/** description 里的触发条件写法 */
const TRIGGER_HINT = /(时用|时使用|时调用|用户(说|要|想|提到|问)|适用|场景|when|use (it|this) (for|when)|triggers?)/i

/**
 * 技能校验（skill lint）。
 *
 * 错误 = 存不了 / 模型没法用；警告 = 能用但效果会打折（建议改）。
 * 规则来自 agentskills 规范 + 狗头军师 validate_skill.py + 仓颉 validate_skill_pack.py 的思路。
 */
export function lintSkill(
  doc: SkillDoc,
  ctx: {
    refs?: SkillRefFile[]
    /** 真实存在的工具名；不传就不查工具 */
    knownTools?: ReadonlySet<string>
    /** 不能用的名字（内置技能） */
    reservedSlugs?: ReadonlySet<string>
    /** 目录名（导入 / 读盘时核对 name 是否一致） */
    dirName?: string
  } = {}
): SkillLintResult {
  const errors: string[] = []
  const warnings: string[] = []
  const refs = ctx.refs ?? []

  if (!doc.name) errors.push('缺 name（技能的英文名，例如 my-beauty-style）')
  else {
    if (doc.name.length > SKILL_NAME_MAX) errors.push(`name 超过 ${SKILL_NAME_MAX} 个字符`)
    if (!SKILL_SLUG_RE.test(doc.name)) errors.push('name 只能用小写字母、数字和单个短横线（例如 beauty-seeding），不能有空格、中文、下划线')
    if (ctx.reservedSlugs?.has(doc.name)) errors.push(`name「${doc.name}」和内置技能重名，换一个`)
    if (ctx.dirName && ctx.dirName !== doc.name) warnings.push(`name「${doc.name}」和文件夹名「${ctx.dirName}」不一致（规范要求一致，保存时会按 name 改文件夹名）`)
  }

  if (!doc.description) errors.push('缺 description：一句话说清「做什么 + 用户说什么时用它」，模型靠这句决定要不要加载')
  else {
    if (doc.description.length > SKILL_DESCRIPTION_MAX) errors.push(`description 超过 ${SKILL_DESCRIPTION_MAX} 字`)
    if (doc.description.length < 20) warnings.push('description 太短，模型判断不了什么时候该用它')
    if (!TRIGGER_HINT.test(doc.description)) warnings.push('description 没写触发条件，建议加一句「用户说「…」时用它」')
  }

  if (!doc.title || doc.title === doc.name) warnings.push('没写中文名（metadata.title），列表里会显示英文名')

  if (!doc.body) errors.push('正文是空的：至少写清目标、步骤和检查')
  else {
    if (doc.body.length > SKILL_BODY_HARD_MAX) errors.push(`正文超过 ${SKILL_BODY_HARD_MAX} 字，请把细节拆成引用文档`)
    else if (doc.body.length > SKILL_BODY_SOFT_MAX) {
      warnings.push(`正文 ${doc.body.length} 字，超过建议的 ${SKILL_BODY_SOFT_MAX} 字：细节拆进引用文档，按需加载更省上下文`)
    }
    const lines = doc.body.split('\n').length
    if (lines > 500) warnings.push(`正文 ${lines} 行，超过建议的 500 行`)
    if (!/(^|\n)#{1,3}\s/.test(doc.body)) warnings.push('正文没有小标题，建议按「目标 / 步骤 / 检查」分段')
  }

  if (ctx.knownTools) {
    const unknown = doc.tools.filter((tool) => !ctx.knownTools?.has(tool))
    if (unknown.length) warnings.push(`这些工具不存在：${unknown.join('、')}（模型会调不到，删掉或改成真实工具名）`)
  }
  if (doc.tools.length > 25) warnings.push(`声明了 ${doc.tools.length} 个工具，太多了：只列这个技能主要用到的`)

  if (refs.length > SKILL_REFS_MAX) errors.push(`引用文档最多 ${SKILL_REFS_MAX} 个`)
  const refNames = new Set<string>()
  for (const ref of refs) {
    if (!SKILL_REF_NAME_RE.test(ref.name)) errors.push(`引用名「${ref.name}」不合法（字母 / 中文 / 数字开头，只能有短横线下划线，≤64）`)
    if (refNames.has(ref.name.toLowerCase())) errors.push(`引用名「${ref.name}」重复`)
    refNames.add(ref.name.toLowerCase())
    if (!ref.body.trim()) warnings.push(`引用「${ref.name}」是空的`)
    if (ref.body.length > SKILL_REF_MAX) errors.push(`引用「${ref.name}」超过 ${SKILL_REF_MAX} 字`)
    if (doc.body && !doc.body.includes(ref.name)) {
      warnings.push(`正文没有提到引用「${ref.name}」：写一句什么时候该加载它，否则模型不知道`)
    }
  }

  const everything = [doc.description, doc.body, ...refs.map((ref) => ref.body)].join('\n')
  if (SECRET_HARD.test(everything)) errors.push('内容里疑似有密钥（私钥 / sk- / AKIA / ghp_），技能会发给模型，删掉再存')
  else if (SECRET_SOFT.test(everything)) warnings.push('内容里疑似有 API Key / Token，确认不是真实密钥')
  if (INJECTION.test(everything)) warnings.push('内容里有疑似提示注入的写法（「忽略以上指令」之类）：导入别人的技能时请确认来源可信')

  return { errors, warnings }
}

/** 从任意字符串生成一个合法 slug（导入没写 name、AI 起名不规范时用） */
export function toSkillSlug(raw: string, fallback = 'my-skill'): string {
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, SKILL_NAME_MAX)
    .replace(/-+$/, '')
  return slug || fallback
}
