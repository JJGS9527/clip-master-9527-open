/**
 * 插件开放给内置 AI 和 MCP 的那一面（方案见 方案/插件系统方案.md 第 7 节），以及插件技能。
 *
 * - 工具定义由宿主生成（@kb/plugin-sdk 的 pluginToolName / pluginToolDescription），不照搬开发者原文；
 * - 默认不进每轮都发的工具清单：模型用 search_tools 查到、call_plugin_tool 调；用户设为「常驻」的插件才进清单；
 * - 每条命令可以在插件管理器里单独关掉；清单文字有注入特征的命令默认关；
 * - 结果包成 { 来源, 数据 }、清洗字符串、限 8 KB，不带图片 / visionPrompt；
 * - 调用前：插件有联网 / 云端模型权限就每次问；这一轮被别的第三方内容污染过也问；调用后标记污染；
 * - 每次调用写审计日志，插件管理器里能看到最近的调用记录。
 *
 * 插件技能：用户在插件管理器里看过全文、手动启用的才交给 AI。slug 一律加 plugin-<短码>- 前缀，
 * 技能里声明的工具可以是这个插件自己的工具、只读工具和内置剪辑工具（2026-12-03 放开：剪辑风格总要加字幕、动效、效果）；
 * 别的插件的工具、改设置 / 存技能的工具不行（列了就不让启用）。声明的内置剪辑工具在插件管理器里列给用户看。
 *
 * 插件风格（contributes.styles）：每种风格挂在一个插件技能下面，变成这个技能的配方引用 style-<id>（带编排工具），
 * 技能预览里有样片和「用这个风格」，导出前风格闸门照内置风格一样核对编排工具落地没有（见 pickedStyle.ts）。
 */

import { create } from 'zustand'
import { previewLog } from '@kb/preview-engine'
import {
  isPluginToolName,
  pluginShortCode,
  pluginSourceLabel,
  pluginToolDescription,
  pluginToolName,
  pluginToolTitle,
  sanitizeText,
  type PluginCommandManifest
} from '@kb/plugin-sdk'
import { AGENT_TOOLS, type AgentToolDef } from '../../../shared/agentChat'
import { OPEN_WORLD_TOOLS, READ_ONLY_TOOLS, setMcpExtraTools, type McpToolDescriptor } from '../../../shared/mcp'
import type { SkillPreviewItem } from '../../../shared/skillPreview'
import {
  lintSkill,
  parseSkillMarkdown,
  SKILL_REF_MAX,
  SKILL_REF_NAME_RE,
  SKILL_REFS_MAX,
  SKILL_SLUG_RE,
  type SkillDoc
} from '../../../shared/skillFiles'
import { BUILTIN_SKILL_SLUGS, setPluginSkillIssues, setPluginSkills, type AgentSkill, type AgentSkillRef } from './agentSkills'
import { confirmWithReason, markTainted, pluginToolGate, type TaintChannel } from './agentTaint'
import { setPluginToolBackend, type AgentToolResult } from './agentTools'
import { invokePluginCommand, syncPluginHost, type PluginHostView } from './pluginHost'
import { onPluginsLoaded, type PluginView, type PluginsLoaded } from './plugins'
import { rankByText } from './toolSearch'

/** 插件结果交给模型的上限（JSON 字节数） */
const RESULT_MAX_BYTES = 8 * 1024
const STRING_MAX = 2000
const RECENT_MAX = 20

export type PluginTool = {
  name: string
  pluginId: string
  pluginName: string
  version: string
  command: PluginCommandManifest
  def: AgentToolDef
  /** 开放给 AI / MCP（清单 ai 字段 + 注入特征 + 用户开关） */
  enabled: boolean
  /** 清单文字有注入特征（默认不开放） */
  flagged: boolean
  pinned: boolean
  /** 有联网 / 云端模型权限：每次调用都要确认 */
  risky: boolean
  /** 有改工程的权限（MCP destructiveHint） */
  destructive: boolean
}

export type PluginAiCall = { at: number; tool: string; channel: TaintChannel; ok: boolean; ms: number; confirmed: boolean; message?: string }

export type PluginSkillRecord = {
  pluginId: string
  /** `<插件 id>/<技能名>`（设置里存的 key） */
  key: string
  slug: string
  rel: string
  doc: SkillDoc | null
  markdown: string
  errors: string[]
  warnings: string[]
  enabled: boolean
  /** 声明的内置剪辑工具（会改工程的；启用前给用户看） */
  editTools: string[]
  /** 其中联网 / 调云端模型 / 可能花钱的 */
  openWorldTools: string[]
  /** 引用文档名（references/*.md） */
  refs: string[]
  /** 挂在这个技能下面的风格名 */
  styles: string[]
  /** 「查看全文」里跟在技能正文后面的：引用文档、风格配方（AI 都会读到） */
  extras: Array<{ label: string; text: string }>
}

/** 插件提供的剪辑风格（plugin.json 的 contributes.styles） */
export type PluginStyleRecord = {
  pluginId: string
  pluginName: string
  id: string
  /** 技能里的配方引用名 style-<id>；也是「用这个风格」那一行带的编号 */
  ref: string
  name: string
  description: string
  group?: string
  /** 挂在哪个插件技能下面；技能不存在为 null */
  skillSlug: string | null
  /** `<插件 id>/<技能名>`（启用开关的 key） */
  skillKey: string
  /** 编排工具（命令开放给 AI 时才有） */
  tool: string | null
  video?: string
  poster?: string
  /** 有问题时的说明（插件管理器里显示） */
  problem?: string
}

type PluginAiState = {
  tools: PluginTool[]
  /** 插件 id → 最近被 AI / MCP 调用的记录（新的在前） */
  recent: Record<string, PluginAiCall[]>
  skills: PluginSkillRecord[]
  styles: PluginStyleRecord[]
}

export const usePluginAi = create<PluginAiState>(() => ({ tools: [], recent: {}, skills: [], styles: [] }))

let byName = new Map<string, PluginTool>()

/** 开放开关：用户的选择优先，没选过按清单（ai:false 或有注入特征 = 关） */
export function pluginCommandAiEnabled(prefs: PluginsLoaded['prefs'], pluginId: string, command: PluginCommandManifest, flagged: boolean): boolean {
  const key = `${pluginId}/${command.id}`
  if (typeof prefs.ai[key] === 'boolean') return prefs.ai[key]
  return command.ai && !flagged
}

function buildTools(state: PluginsLoaded): PluginTool[] {
  const out: PluginTool[] = []
  const seen = new Set<string>()
  for (const view of state.plugins) {
    const manifest = view.manifest
    if (!view.active || !manifest || !manifest.main) continue
    const permissions = manifest.permissions
    const risky = permissions.includes('tools.openWorld') || permissions.some((item) => item.startsWith('net:'))
    for (const command of manifest.contributes.commands) {
      const name = pluginToolName(manifest.id, command.id)
      if (seen.has(name)) {
        // 两个插件 id 的短码撞了（概率极低）：后来的那个不开放，免得调错插件
        previewLog.log('plugin', 'warn', '插件工具名撞车，后一个不开放给 AI', { 插件: manifest.id, 工具: name })
        continue
      }
      seen.add(name)
      const flagged = view.aiFlagged.includes(command.id)
      out.push({
        name,
        pluginId: manifest.id,
        pluginName: manifest.name,
        version: manifest.version,
        command,
        def: { name, description: pluginToolDescription(manifest, command), parameters: command.params as unknown as Record<string, unknown> },
        enabled: pluginCommandAiEnabled(state.prefs, manifest.id, command, flagged),
        flagged,
        pinned: state.prefs.pinned.includes(manifest.id),
        risky,
        destructive: permissions.includes('tools.edit')
      })
    }
  }
  return out
}

function pushMcp(tools: PluginTool[]): void {
  const list: McpToolDescriptor[] = tools
    .filter((tool) => tool.enabled)
    .map((tool) => ({
      name: tool.name,
      description: tool.def.description,
      inputSchema: tool.def.parameters,
      annotations: {
        title: pluginToolTitle({ name: tool.pluginName }, tool.command),
        readOnlyHint: false,
        destructiveHint: tool.destructive,
        openWorldHint: tool.risky
      }
    }))
  // 渲染进程这一份给 mcpBridge 的 isMcpForwardable 用；主进程那一份给 tools/list
  setMcpExtraTools(list)
  void window.desktop.pluginsSetAiTools(list).catch((error: unknown) => previewLog.error('plugin', '插件工具清单推给主进程失败', error))
}

// ---------------------------------------------------------------------------
// 结果包装
// ---------------------------------------------------------------------------

const DROP_KEYS = new Set(['images', 'videos', 'visionPrompt'])

/** 递归清洗插件返回的数据：字符串去不可见字符 / 标签、限长；数组、对象限量；只留 JSON 能表示的 */
function sanitizeData(value: unknown, depth = 0): unknown {
  if (value === null || typeof value === 'boolean') return value
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string') return sanitizeText(value, STRING_MAX).text
  if (depth >= 6) return '（嵌套太深，已省略）'
  if (Array.isArray(value)) return value.slice(0, 200).map((item) => sanitizeData(item, depth + 1))
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(value as Record<string, unknown>).slice(0, 100)) {
      if (depth === 0 && DROP_KEYS.has(key)) continue
      const cleanKey = sanitizeText(key, 60).text
      if (cleanKey) out[cleanKey] = sanitizeData(item, depth + 1)
    }
    return out
  }
  return null
}

function wrapResult(tool: PluginTool, data: Record<string, unknown> | null): string {
  const 来源 = pluginSourceLabel({ name: tool.pluginName, version: tool.version })
  const clean = sanitizeData(data ?? {}) as Record<string, unknown>
  const ok = clean.ok !== false
  const full = JSON.stringify({ ok, 来源, 数据: clean })
  if (new TextEncoder().encode(full).byteLength <= RESULT_MAX_BYTES) return full
  // 太长：截成一段文字（模型照样能读），说清楚截断了
  const body = JSON.stringify(clean)
  // 按最坏情况（全是中文，一个字 3 字节）留余量
  return JSON.stringify({ ok, 来源, 数据摘要: `${body.slice(0, 2400)}…`, 截断: `插件返回了 ${body.length} 个字符，超过上限，只保留开头` })
}

function fail(message: string, extra?: Record<string, unknown>): AgentToolResult {
  return { content: JSON.stringify({ ok: false, message, ...(extra ?? {}) }) }
}

// ---------------------------------------------------------------------------
// 调用
// ---------------------------------------------------------------------------

function resolveCall(name: string, rawArgs: string): { tool: PluginTool | null; target: string; args: unknown; error?: string } {
  let parsed: unknown = {}
  try {
    parsed = rawArgs ? JSON.parse(rawArgs) : {}
  } catch {
    return { tool: null, target: name, args: {}, error: '工具参数不是合法 JSON' }
  }
  if (name !== 'call_plugin_tool') return { tool: byName.get(name) ?? null, target: name, args: parsed }
  const record = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
  const target = typeof record.name === 'string' ? record.name.trim() : ''
  let inner: unknown = record.arguments ?? {}
  if (typeof inner === 'string') {
    try {
      inner = inner.trim() ? JSON.parse(inner) : {}
    } catch {
      return { tool: null, target, args: {}, error: 'arguments 不是合法 JSON' }
    }
  }
  if (!target) return { tool: null, target, args: inner, error: 'call_plugin_tool 缺少 name（插件工具名，先 search_tools 查）' }
  return { tool: byName.get(target) ?? null, target, args: inner }
}

function remember(tool: PluginTool, entry: PluginAiCall): void {
  const recent = { ...usePluginAi.getState().recent }
  recent[tool.pluginId] = [entry, ...(recent[tool.pluginId] ?? [])].slice(0, RECENT_MAX)
  usePluginAi.setState({ recent })
}

async function runPluginTool(name: string, rawArgs: string, channel: TaintChannel): Promise<AgentToolResult> {
  const call = resolveCall(name, rawArgs)
  if (call.error) return fail(call.error)
  const tool = call.tool
  if (!tool) {
    return fail(
      isPluginToolName(call.target)
        ? `没有这个插件工具：${call.target}（插件可能已停用或卸载；用 search_tools 重新查）`
        : `「${call.target}」不是插件工具：插件工具的名字以 plugin_ 开头（用 search_tools 查）`
    )
  }
  if (!tool.enabled) return fail(`用户没有把「${tool.pluginName} · ${tool.command.title}」开放给 AI（设置 → 插件 里可以打开）`)
  if (call.args !== undefined && (call.args === null || typeof call.args !== 'object' || Array.isArray(call.args))) return fail('arguments 必须是对象')
  const shownArgs = JSON.stringify(call.args ?? {})
  const reason = pluginToolGate(tool.name, channel, {
    risky: tool.risky,
    prefix: `plugin_${pluginShortCode(tool.pluginId)}_`,
    // 插件技能的 slug 是 plugin-<短码>-<名字>（agentTools.ts 记成 load_skill:<slug>）
    skillPrefix: `load_skill:plugin-${pluginShortCode(tool.pluginId)}-`
  })
  let confirmed = false
  if (reason) {
    const allowed = await confirmWithReason(tool.name, `${tool.pluginName} · ${tool.command.title}`, `${reason}\n\n这是第三方插件（${tool.pluginId} ${tool.version}，未经验证）。`, shownArgs, channel, 'plugin')
    if (!allowed) {
      remember(tool, { at: Date.now(), tool: tool.name, channel, ok: false, ms: 0, confirmed: false, message: '用户拒绝' })
      return fail(
        `用户拒绝了这次插件调用（${tool.pluginName} · ${tool.command.title}）。不要换个工具绕过去；需要的话先向用户说明为什么要做这一步。`,
        { denied: true }
      )
    }
    confirmed = true
  }
  const started = performance.now()
  const caller = channel === 'mcp' ? 'mcp' : 'ai'
  const result = await invokePluginCommand(tool.pluginId, tool.command.id, call.args ?? {}, caller)
  const ms = Math.round(performance.now() - started)
  // 不管成没成，插件返回的东西都进了上下文：从现在起按污染处理
  markTainted(tool.name, channel)
  const ok = result.ok && result.value?.ok !== false
  remember(tool, { at: Date.now(), tool: tool.name, channel, ok, ms, confirmed, ...(result.ok ? {} : { message: result.error }) })
  previewLog.log('plugin', ok ? 'info' : 'warn', 'AI 调用了插件工具', {
    插件: tool.pluginId,
    命令: tool.command.id,
    调用方: caller,
    确认过: confirmed || undefined,
    参数: shownArgs.slice(0, 300),
    ok,
    ms,
    ...(result.ok ? {} : { 原因: result.error })
  })
  if (!result.ok) {
    return fail(`插件命令没做成：${sanitizeText(result.error, 300).text}`, { 来源: pluginSourceLabel({ name: tool.pluginName, version: tool.version }) })
  }
  return { content: wrapResult(tool, result.value) }
}

function historyLabel(name: string, rawArgs: string): string {
  const call = resolveCall(name, rawArgs)
  return call.tool ? `AI · ${call.tool.pluginName} · ${call.tool.command.title}` : `AI · ${call.target || name}`
}

function search(query: string, withParams: boolean): Array<Record<string, unknown>> {
  // 和内置工具同一套分词打分（原来整句当一个子串，多词查询一条都搜不到）
  return rankByText(
    usePluginAi.getState().tools.filter((tool) => tool.enabled),
    query,
    (tool) => ({
      strong: `${tool.name} ${tool.command.title} ${tool.pluginName}`,
      mid: tool.def.description,
      weak: JSON.stringify(tool.def.parameters ?? {})
    }),
    12
  )
    .map((tool) => ({
      name: tool.name,
      description: tool.def.description,
      ...(withParams ? { parameters: tool.def.parameters } : {})
    }))
}

function pinnedDefs(): AgentToolDef[] {
  return usePluginAi
    .getState()
    .tools.filter((tool) => tool.enabled && tool.pinned)
    .map((tool) => tool.def)
}

/** 开放给 AI 的全部插件工具（按需带：技能 / 风格点名的、搜到过的、调过的） */
function enabledDefs(): AgentToolDef[] {
  return usePluginAi
    .getState()
    .tools.filter((tool) => tool.enabled)
    .map((tool) => tool.def)
}

// ---------------------------------------------------------------------------
// 插件技能
// ---------------------------------------------------------------------------

function skillNameOf(rel: string): string {
  const parts = rel.split('/')
  const file = parts[parts.length - 1] ?? ''
  return (file.toLowerCase() === 'skill.md' ? (parts[parts.length - 2] ?? '') : file.replace(/\.md$/i, '')).toLowerCase()
}

async function readPluginText(view: PluginView, rel: string): Promise<{ text: string; error?: string }> {
  try {
    const read = await window.desktop.pluginsReadFile(view.key, rel)
    if (read.ok && typeof read.text === 'string') return { text: read.text }
    return { text: '', error: read.message || `读不出 ${rel}` }
  } catch (error) {
    return { text: '', error: `读不出 ${rel}：${error instanceof Error ? error.message : String(error)}` }
  }
}

/** 引用文档的一句话标题：第一个 # 标题，没有就第一行字 */
function refTitleOf(body: string, fallback: string): string {
  const heading = /^\s*#{1,3}\s+(.+)$/m.exec(body)?.[1]
  const first = body.split('\n').find((line) => line.trim() && !line.trim().startsWith('---'))
  return sanitizeText(heading ?? first ?? fallback, 80).text || fallback
}

/**
 * 插件技能能声明的工具：这个插件自己的工具、只读工具、内置剪辑工具。
 * 不能声明：别的插件的工具、会改软件设置 / 沉淀新技能的工具（第三方文字不该走到这两步）。
 * `tools` 只是「主要用到哪些工具」，不是授权：内置 AI 照样只能做用户这一轮要它做的事，联网 / 花钱 / 导出照常要确认。
 */
// 导出、写盘、装东西这一档（和插件 kb.tools.call 的「每次都要用户点同意」同一份）也不许写进插件技能：
// 剪辑风格用不着它们，用户要导出时 AI 照样能导出
const PLUGIN_SKILL_DENIED_TOOLS: ReadonlySet<string> = new Set([
  'call_plugin_tool',
  'save_skill',
  'configure_settings',
  'export_video',
  'export_cover',
  'define_effect',
  'remove_custom_effect',
  'install_model'
])
const BUILTIN_TOOL_NAMES: ReadonlySet<string> = new Set(AGENT_TOOLS.map((tool) => tool.name))

/** 插件风格在技能引用里的名字：style-<风格 id>（内置的是 styleN，撞不上） */
export function pluginStyleRef(styleId: string): string {
  return `style-${styleId}`
}

async function loadSkills(state: PluginsLoaded, tools: PluginTool[]): Promise<void> {
  const records: PluginSkillRecord[] = []
  const styleRecords: PluginStyleRecord[] = []
  const skills: AgentSkill[] = []
  const issues = new Map<string, string>()
  for (const view of state.plugins) {
    const manifest = view.manifest
    if (!view.active || !manifest || (!view.skills.length && !manifest.contributes.styles.length)) continue
    const code = pluginShortCode(manifest.id)
    const ownTools = tools.filter((tool) => tool.pluginId === manifest.id)
    const own = new Set(ownTools.map((tool) => tool.name))
    const skillNames = new Set<string>()
    for (const rel of view.skills) {
      const fallback = skillNameOf(rel)
      const errors: string[] = []
      const warnings: string[] = []
      const read = await readPluginText(view, rel)
      const markdown = read.text
      if (read.error) errors.push(read.error)
      const parsed = markdown ? parseSkillMarkdown(markdown, fallback) : null
      const doc = parsed?.ok ? parsed.doc : null
      if (parsed && !parsed.ok) errors.push(parsed.message)
      const name = doc?.name || fallback
      skillNames.add(name)
      const slug = `plugin-${code}-${name}`
      const editTools: string[] = []
      const openWorldTools: string[] = []
      if (doc) {
        if (!SKILL_SLUG_RE.test(name)) errors.push(`技能名「${name}」只能用小写字母、数字和单个短横线`)
        const lint = lintSkill({ ...doc, name: slug }, { reservedSlugs: BUILTIN_SKILL_SLUGS })
        errors.push(...lint.errors)
        warnings.push(...lint.warnings)
        const banned: string[] = []
        const unknown: string[] = []
        // allowed-tools 里可以写 command:<命令 id>：换成这个插件的工具名（开发者不用自己算短码）
        doc.tools = doc.tools.map((item) => {
          if (!item.startsWith('command:')) return item
          const id = item.slice('command:'.length)
          if (!manifest.contributes.commands.some((command) => command.id === id)) {
            unknown.push(item)
            return item
          }
          return pluginToolName(manifest.id, id)
        })
        for (const item of doc.tools) {
          if (unknown.includes(item)) continue
          if (own.has(item) || READ_ONLY_TOOLS.has(item)) continue
          if (PLUGIN_SKILL_DENIED_TOOLS.has(item) || isPluginToolName(item)) banned.push(item)
          else if (!BUILTIN_TOOL_NAMES.has(item)) unknown.push(item)
          else {
            editTools.push(item)
            if (OPEN_WORLD_TOOLS.has(item)) openWorldTools.push(item)
          }
        }
        if (banned.length) errors.push(`技能声明了不允许的工具：${banned.join('、')}（别的插件的工具、改设置 / 存技能、导出 / 写盘 / 装模型的工具不能写进插件技能）`)
        if (unknown.length) errors.push(`技能声明了软件里没有的工具：${unknown.join('、')}`)
      }
      // 引用文档（目录式技能的 references/*.md）
      const refs: AgentSkillRef[] = []
      const extras: Array<{ label: string; text: string }> = []
      const refPrefix = rel.toLowerCase().endsWith('/skill.md') ? `${rel.slice(0, -'SKILL.md'.length)}references/` : ''
      for (const refRel of refPrefix ? view.skillRefs.filter((item) => item.startsWith(refPrefix)) : []) {
        const refName = (refRel.split('/').pop() ?? '').replace(/\.md$/i, '')
        if (!SKILL_REF_NAME_RE.test(refName) || refName.startsWith('style-')) {
          warnings.push(`引用 ${refRel}：文件名只能用字母、数字、- 和 _，也不能以 style- 开头（留给风格配方），已跳过`)
          continue
        }
        const refRead = await readPluginText(view, refRel)
        if (refRead.error) {
          warnings.push(refRead.error)
          continue
        }
        if (refRead.text.length > SKILL_REF_MAX) warnings.push(`引用 ${refName} 超过 ${SKILL_REF_MAX} 字，后面的截掉了`)
        const body = refRead.text.slice(0, SKILL_REF_MAX)
        refs.push({ name: refName, title: refTitleOf(body, refName), body })
        extras.push({ label: `引用 ${refName}`, text: body })
      }
      // 挂在这个技能下面的剪辑风格：每种风格一份配方引用 style-<id>，带上编排工具
      const styleNames: string[] = []
      const styleTools: string[] = []
      for (const style of manifest.contributes.styles.filter((item) => item.skill === name)) {
        const media = view.styleMedia.find((item) => item.id === style.id)
        let recipe = ''
        if (style.recipe) {
          const recipeRead = await readPluginText(view, style.recipe)
          if (recipeRead.error) warnings.push(`风格「${style.name}」的配方：${recipeRead.error}`)
          recipe = recipeRead.text.slice(0, SKILL_REF_MAX)
          if (recipe) extras.push({ label: `风格「${style.name}」的配方`, text: recipe })
        }
        const toolName = style.command ? pluginToolName(manifest.id, style.command) : ''
        const toolEntry = toolName ? ownTools.find((tool) => tool.name === toolName) : undefined
        const tool = toolEntry?.enabled ? toolName : null
        const problem = toolName && !tool ? `编排命令「${toolEntry?.command.title ?? style.command}」没开放给 AI：AI 只能按配方手做，导出前不会核对` : undefined
        if (tool && !styleTools.includes(tool)) styleTools.push(tool)
        const body = [
          recipe || `# ${style.name}\n\n${style.description}`,
          tool ? `\n\n---\n编排工具：「${tool}」（第三方插件「${manifest.name}」的命令）。风格本身交给它做，参数看它的说明。` : ''
        ].join('')
        refs.push({ name: pluginStyleRef(style.id), title: `插件风格配方：${style.name}（${style.description}）`, body, ...(tool ? { tool } : {}) })
        styleNames.push(style.name)
        styleRecords.push({
          pluginId: manifest.id,
          pluginName: manifest.name,
          id: style.id,
          ref: pluginStyleRef(style.id),
          name: style.name,
          description: style.description,
          ...(style.group ? { group: style.group } : {}),
          skillSlug: slug,
          skillKey: `${manifest.id}/${name}`,
          tool,
          ...(media?.video ? { video: media.video } : {}),
          ...(media?.poster ? { poster: media.poster } : {}),
          ...(problem ? { problem } : {})
        })
      }
      if (refs.length > SKILL_REFS_MAX) {
        errors.push(`引用和风格加起来 ${refs.length} 份，超过上限 ${SKILL_REFS_MAX}`)
      }
      const key = `${manifest.id}/${name}`
      const enabled = state.prefs.skills.includes(key)
      records.push({
        pluginId: manifest.id,
        key,
        slug,
        rel,
        doc,
        markdown,
        errors,
        warnings,
        enabled,
        editTools,
        openWorldTools,
        refs: refs.filter((ref) => !ref.name.startsWith('style-')).map((ref) => ref.name),
        styles: styleNames,
        extras
      })
      if (!enabled) issues.set(slug, '用户还没在「设置 → 插件」里启用它（启用前要先看过全文）。需要的话请用户去打开，不要换别的技能冒充。')
      else if (errors.length || !doc) issues.set(slug, `技能校验没通过：${errors.join('；').slice(0, 300)}`)
      if (!enabled || errors.length || !doc) continue
      skills.push({
        id: slug,
        slug,
        name: sanitizeText(doc.title || doc.name, 40).text || name,
        // 描述会进系统提示词里的技能索引：和工具描述一样清洗、限长
        description: sanitizeText(doc.description, 300).text,
        scenarios: doc.scenarios.map((item) => sanitizeText(item, 40).text).filter(Boolean),
        body: doc.body,
        tools: [...doc.tools, ...styleTools.filter((tool) => !doc.tools.includes(tool))],
        checkpoints: doc.checkpoints.map((item) => sanitizeText(item, 200).text).filter(Boolean),
        source: 'plugin',
        plugin: { id: manifest.id, name: manifest.name, version: manifest.version },
        ...(refs.length ? { refs } : {})
      })
    }
    // 风格挂在不存在的技能上：在插件管理器里报出来
    for (const style of manifest.contributes.styles) {
      if (skillNames.has(style.skill)) continue
      styleRecords.push({
        pluginId: manifest.id,
        pluginName: manifest.name,
        id: style.id,
        ref: pluginStyleRef(style.id),
        name: style.name,
        description: style.description,
        skillSlug: null,
        skillKey: `${manifest.id}/${style.skill}`,
        tool: null,
        problem: `找不到技能「${style.skill}」（contributes.styles 的 skill 要写 skills 目录里某份技能的 name）`
      })
    }
  }
  setPluginSkills(skills)
  setPluginSkillIssues(issues)
  usePluginAi.setState({ skills: records, styles: styleRecords })
  if (records.length) previewLog.log('plugin', 'debug', '插件技能已装载', { 共: records.length, 启用: skills.length, 风格: styleRecords.length })
}

/**
 * 技能预览里插件技能的那一格：每种插件风格一段样片（plugin.json 的 contributes.styles）。
 * 没有插件风格就返回 undefined（照旧显示「暂无预览」）。
 */
export function pluginPreviewItem(slug: string): SkillPreviewItem | undefined {
  const styles = usePluginAi.getState().styles.filter((style) => style.skillSlug === slug)
  if (!styles.length) return undefined
  const first = styles.find((style) => style.video)
  return {
    slug,
    ...(first?.video ? { video: first.video } : {}),
    ...(first?.poster ? { poster: first.poster } : {}),
    styles: styles.map((style) => ({
      id: style.ref,
      name: style.name,
      desc: style.description,
      ...(style.group ? { group: style.group } : {}),
      ...(style.video ? { video: style.video } : {}),
      ...(style.poster ? { poster: style.poster } : {})
    }))
  }
}

// ---------------------------------------------------------------------------
// 安装
// ---------------------------------------------------------------------------

function hostViews(plugins: PluginView[]): PluginHostView[] {
  return plugins
    .filter((view) => view.active && view.manifest)
    .map((view) => ({
      id: view.id,
      name: view.manifest?.name ?? view.id,
      version: view.manifest?.version ?? '',
      source: view.source,
      manifest: view.manifest as NonNullable<PluginView['manifest']>,
      revision: view.revision
    }))
}

let installed = false

/** App 挂载时调一次：接上 AI 工具的后端，插件每次重载后同步宿主、工具清单和技能 */
export function installPluginRuntime(): () => void {
  if (installed) return () => undefined
  installed = true
  setPluginToolBackend({
    handles: (name) => name === 'call_plugin_tool' || isPluginToolName(name),
    run: runPluginTool,
    historyLabel,
    search,
    pinnedDefs,
    enabledDefs
  })
  const off = onPluginsLoaded(async (state) => {
    syncPluginHost(hostViews(state.plugins))
    const tools = buildTools(state)
    byName = new Map(tools.map((tool) => [tool.name, tool]))
    usePluginAi.setState({ tools })
    pushMcp(tools)
    await loadSkills(state, tools)
  })
  return () => {
    off()
    setPluginToolBackend(null)
    installed = false
  }
}

/** 插件管理器用：某个插件的工具 */
export function pluginToolsOf(pluginId: string): PluginTool[] {
  return usePluginAi.getState().tools.filter((tool) => tool.pluginId === pluginId)
}
