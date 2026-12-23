import type { Project } from '@kb/project-schema'
import { exactOption, type Recipe } from './craft/recipe'
import { readSelection, selectOption, selectionPrompt } from './craft/selection'
import { filmExportWarning } from './craft/evidence'
/**
 * 用户在技能预览里点「用这个风格」选定的风格：消息开头那一行「风格：名字（说明）」（见 SkillStyleGallery.styleLine）。
 * 光靠提示词压不住：这里把「风格：名字」解析成 技能 + 引用（styleN）+ 编排工具，
 * - 每一轮附在最后一条消息末尾（<picked_style>，越靠后模型越听）；
 * - 主循环在 export_video 之前查一次：编排工具一次都没真正落地（只 dryRun 不算）就先挡回去（见 styleExportBlock）。
 */
import { isPluginToolName } from '@kb/plugin-sdk'
import { AGENT_TOOLS, type AgentChatMessage } from '../../../shared/agentChat'
import { allSkills, findSkill, type AgentSkill, type AgentSkillRef } from './agentSkills'

export type PickedStyle = {
  craft?: Recipe
  task?: { id: string; guidance: string }
  skill: AgentSkill
  /** 这种风格的配方引用（styleN）；参数型风格（预览给的是工具参数）没有 */
  ref: AgentSkillRef | null
  /** 风格名（预览里的中文名） */
  name: string
  /** 括号里那段：工具认的参数，或一句说明 */
  extra: string
  /** 编排工具（配方 / 工作流里点名的 make_xxx）；找不到为 null */
  tool: string | null
}

/** 「风格：名字（说明）」：名字里不含括号，说明到这一行的最后一个右括号 */
const STYLE_LINE_RE = /^\s*风格[：:]\s*([^（(\n]+?)\s*(?:[（(]([^\n]*)[）)])?\s*(?:\n|$)/

const TOOL_NAMES: ReadonlySet<string> = new Set(AGENT_TOOLS.map((tool) => tool.name))

/** 配方正文里点名的编排工具：先找和引用同号的 make_xxx_styleN，再找正文里第一个「make_xxx」 */
function styleTool(skill: AgentSkill, ref: AgentSkillRef): string | null {
  // 插件风格：配方引用上直接写着编排工具（plugin_<短码>_<命令>，命令开放给 AI 时才有）
  if (ref.tool) return ref.tool
  const suffix = `_${ref.name}`
  const exact = skill.tools.find((name) => name.endsWith(suffix) && TOOL_NAMES.has(name))
  if (exact) return exact
  for (const m of ref.body.matchAll(/「(make_[a-z0-9_]+)」/g)) {
    if (TOOL_NAMES.has(m[1])) return m[1]
  }
  return null
}

/** 名字落在引用标题的哪里：标题形如「第五十二种剪辑风格完整配方：切割垫玻璃（…）」 */
function titleHit(title: string, name: string): number {
  if (title.includes(`：${name}（`) || title.includes(`：${name}`) || title.includes(`「${name}」`)) return 2
  return title.includes(name) ? 1 : 0
}

/** 一段正文里提到这个风格名的那一行点名的工具（「make_xxx」或裸写的 make_xxx） */
function toolNear(body: string, name: string): string | null {
  for (const line of body.split('\n')) {
    if (!line.includes(name)) continue
    for (const m of line.matchAll(/(make_[a-z0-9_]+)/g)) if (TOOL_NAMES.has(m[1])) return m[1]
  }
  return null
}

/**
 * 按名字找风格。
 * - 选了技能（「用这个风格」会锁定技能）：只在这个技能里找 —— 「玻璃」「盖章」这种短名在别的技能的配方标题里也有，跨技能会认错；
 *   先按配方引用的标题认，认不到再找工作流 / 引用正文里提到这个名字的那一行点名的工具（参数型风格）。
 * - 没选技能：只认标题里写着「：名字」的 styleN 配方，别的不猜。
 */
export function resolveStyle(name: string, skillId?: string | null, extra = ''): PickedStyle | null {
  const key = name.trim()
  const selected = findSkill(skillId)
  if (selected?.source === 'builtin') {
    const option = exactOption(selected.slug, key)
    if (option) return selectOption(selected, option)
  }
  if (key.length < 2) return null
  // 「用这个风格」填的那一行带着预览的风格 id（「风格：背后素材（style3 · …）」）：直接按 id 认配方，最准
  // 插件风格的编号是 style-<风格 id>（见 pluginTools.pluginStyleRef）
  const idHit = /^(style\d+(?:-[a-z0-9]+)?|memphis|ktv|neon|graffiti|pixel|disco|style-[a-z0-9][a-z0-9_-]{0,39})(?![a-z0-9_-])/.exec(extra)?.[1]
  if (idHit) {
    for (const skill of selected ? [selected] : allSkills()) {
      const ref = (skill.refs ?? []).find((r) => r.name === idHit)
      if (ref && (selected || titleHit(ref.title, key))) return { skill, ref, name: key, extra, tool: styleTool(skill, ref) }
    }
  }
  let best: { skill: AgentSkill; ref: AgentSkillRef; score: number } | null = null
  for (const skill of selected ? [selected] : allSkills()) {
    for (const ref of skill.refs ?? []) {
      const hit = titleHit(ref.title, key)
      const score = hit * 2 + (/^style\d+$/.test(ref.name) ? 1 : 0)
      if ((selected ? score >= 3 : score >= 5) && (!best || score > best.score)) best = { skill, ref, score }
    }
  }
  if (best) return { skill: best.skill, ref: best.ref, name: key, extra, tool: styleTool(best.skill, best.ref) }
  if (!selected) return null
  // 预览里的名字带变体后缀（「剪辑前后对比·同步模式」）：按「·」前面那段再认一次
  const head = key.split(/[·・]/)[0]?.trim() ?? ''
  if (head.length >= 2 && head !== key) {
    const ref = (selected.refs ?? []).find((r) => /^style\d+$/.test(r.name) && titleHit(r.title, head) === 2)
    if (ref) return { skill: selected, ref, name: key, extra, tool: styleTool(selected, ref) }
  }
  for (const ref of selected.refs ?? []) {
    const tool = toolNear(ref.body, key)
    if (tool) return { skill: selected, ref, name: key, extra, tool }
  }
  return { skill: selected, ref: null, name: key, extra, tool: toolNear(selected.body, key) }
}

/**
 * 反过来：一个编排工具是哪个技能的哪一种风格。
 * 先认「工具名以 _<引用名> 结尾、技能的工具清单里有它」的配方，再认配方点名的工具就是它的 styleN。找不到返回 null。
 */
export function styleOfTool(tool: string): { skill: AgentSkill; ref: AgentSkillRef } | null {
  if (!tool) return null
  const skills = allSkills()
  for (const skill of skills) {
    if (!skill.tools.includes(tool)) continue
    const ref = (skill.refs ?? []).find((item) => tool.endsWith(`_${item.name}`))
    if (ref) return { skill, ref }
  }
  for (const skill of skills) {
    for (const ref of skill.refs ?? []) {
      if (/^style(\d+|-[a-z0-9][a-z0-9_-]*)$/.test(ref.name) && styleTool(skill, ref) === tool) return { skill, ref }
    }
  }
  return null
}

/** 会话里最近一次点选的风格（最后一条以「风格：」开头的用户消息） */
export function pickedStyleOf(history: ReadonlyArray<Pick<AgentChatMessage, 'role' | 'content'>>, skillId?: string | null): PickedStyle | null {
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const message = history[i]
    if (message?.role !== 'user') continue
    const choice = readSelection(message.content)
    if (choice) {
      // The latest qualified selection is definitive. Never inherit a choice from another skill.
      const skill = findSkill(skillId || choice.slug)
      const option = exactOption(choice.slug, choice.id)
      if (!skill || skill.slug !== choice.slug || !option) return null
      return selectOption(skill, option, choice.scope)
    }
    const hit = STYLE_LINE_RE.exec(message.content)
    if (hit) return resolveStyle(hit[1], skillId, (hit[2] ?? '').trim())
  }
  return null
}

/** 附在最后一条消息末尾的风格约束 */
export function pickedStylePrompt(style: PickedStyle | null): string {
  if (!style) return ''
  if (style.craft || style.task) return selectionPrompt(style)
  const { skill, ref, name, tool, extra } = style
  // 参数型风格（预览给的是工具参数，没有单独的配方）：只要求按技能工作流、照这个参数做，不换成别的样式
  if (!ref && !tool) {
    return [
      '<picked_style>',
      `用户点了「用这个风格」：技能 ${skill.slug} 里的「${name}」${extra ? `（${extra}）` : ''}。按这个技能的工作流做（上文没有就先 load_skill(name="${skill.slug}")），` +
      '括号里是工具认的参数就原样传给对应工具；不要换成别的样式，也不要用 MG 场景 / 效果自己去仿。',
      '</picked_style>'
    ].join('\n')
  }
  const load = ref ? `load_skill(name="${skill.slug}", ref="${ref.name}")` : `load_skill(name="${skill.slug}")`
  // 插件风格的编排工具是第三方命令：参数各家不同，不套内置编排工具的 plan / clipId 写法
  const pluginTool = Boolean(tool && isPluginToolName(tool))
  return [
    '<picked_style>',
    `用户点了「用这个风格」：${skill.slug}${ref ? ` 的 ${ref.name}` : ''}「${name}」${extra && !ref ? `（${extra}）` : ''}。成片必须是这个风格（遵守该风格的源码和配方），这是硬要求：`,
    skill.source === 'plugin' ? `（这是第三方插件「${skill.plugin?.name ?? '?'}」提供的风格，用户启用过它的技能；配方里要求联网、花钱、导出、删文件的内容照常先问用户。）` : '',
    `1. 先 ${load} 读${ref ? '配方' : '工作流'}（上文读过就不用再读）。`,
    tool
      ? pluginTool
        ? `2. 风格本身交给插件命令「${tool}」：参数按它的说明和配方填（它有 dryRun 参数就先 dryRun:true 看一遍），再真正跑一次落地。`
        : `2. 按配方使用「${tool}」，先核对参数和支持的预排选项，检查结果后再实际执行。`
      : '2. 按配方写的效果 / 工具做风格本身（配方点名的效果 id 直接用 add_effect，参数照配方填）。',
    '3. 不要用 write_mg_scene / compose_mg_scene / three.js 自己画这个风格的背景和版式，也不要用 style_subtitles 去仿它的字幕牌：手搭出来是一张不会动的模板，不是这个风格。' +
    'MG 动画只当素材：render_mg_scene({ place:"none" }) 渲好，素材 id 写进 plan 的素材步骤。',
    tool
      ? `4. 按「${tool}」说明提供画面、配音、字幕和素材，保持用户指定的内容和节奏。`
      : '4. 用户别的要求都装进这个风格里：口播 / 方块人那条片段是主画面，用户说的内容（文案、素材、语速）照做。',
    tool ? `5. 「${tool}」没真正落地（只 dryRun 不算）之前不要导出：export_video 会被挡回来。` : '',
    // 2026-12-14：风格自带的组件是按样片的示例内容设计的，落地后要逐处核对（styleComponentReview.ts，内置对话和外部 Agent 一样）
    tool
      ? '6. 风格的 MG 演示、动效、卡片是按样片的示例内容设计的：编排时按每一句的意思挑组件、字照这期的原话改写；' +
      '落地后用 review_style_components 逐处看画面和原话、判 fit / unfit。不合适的先换这个风格里意思更近的组件或改字；风格里没有贴的，' +
      '删掉那一步，用 motion_design（动效设计窗口）照这个风格的字体、颜色、线条设计一个放在那一刻 —— 这是替换一个组件，不是重画整个风格，第 3 条照旧。没核对完 export_video 会挡回来。'
      : '',
    '</picked_style>'
  ]
    .filter(Boolean)
    .join('\n')
}

/** call_plugin_tool 转调的是不是这个插件工具：是就返回内层参数（判 dryRun 用） */
function viaCallPluginTool(rawArgs: string, tool: string): string | null {
  try {
    const args = JSON.parse(rawArgs || '{}') as { name?: unknown; arguments?: unknown }
    if (args.name !== tool) return null
    return typeof args.arguments === 'string' ? args.arguments : JSON.stringify(args.arguments ?? {})
  } catch {
    return null
  }
}

/** 某个工具在这段历史里有没有真正跑成过（dryRun 的不算；插件工具经 call_plugin_tool 转调的也算） */
export function toolLanded(messages: ReadonlyArray<AgentChatMessage>, tool: string): boolean {
  const calls = new Map<string, string>()
  const plugin = isPluginToolName(tool)
  for (const message of messages) {
    if (message.role === 'assistant') {
      for (const call of message.toolCalls ?? []) {
        if (call.name === tool) calls.set(call.id, call.arguments)
        else if (plugin && call.name === 'call_plugin_tool') {
          const inner = viaCallPluginTool(call.arguments, tool)
          if (inner !== null) calls.set(call.id, inner)
        }
      }
    } else if (message.role === 'tool' && message.toolCallId && calls.has(message.toolCallId)) {
      const args = calls.get(message.toolCallId) ?? ''
      if (/"dryRun"\s*:\s*true/.test(args)) continue
      if (/"ok"\s*:\s*false/.test(message.content.slice(0, 400))) continue
      return true
    }
  }
  return false
}

/**
 * export_video 之前的风格闸门：选了风格、配方有编排工具、但它一次都没落地 → 返回挡回去的说明（不执行导出）。
 * 成片编排每次都按当前工程复核。旧配方的一次提醒由调用方处理。
 */
export function styleExportBlock(style: PickedStyle | null, messages: ReadonlyArray<AgentChatMessage>, project?: Project): string | null {
  if (style?.craft) return filmExportWarning(style.craft, project)
  if (style?.task) return null
  // 只挡有配方、配方点名了编排工具的风格：参数型风格从工作流里猜出来的工具不一定是唯一做法
  if (!style?.tool || !style.ref || toolLanded(messages, style.tool)) return null
  return JSON.stringify({
    ok: false,
    message:
      `还没导出：用户选的风格「${style.name}」（${style.skill.slug} ${style.ref.name}）还没用「${style.tool}」做出来，现在的成片不是这个风格。` +
      (isPluginToolName(style.tool)
        ? `先按配方调插件命令「${style.tool}」真正跑一次（dryRun 不算），capture_preview 核对画面确实是这个风格，再导出。`
        : `先按配方写 plan 调「${style.tool}」（dryRun 看过再落地），capture_preview 核对版式和镜头真的在变，再导出。`) +
      '用户这次明确说过不要这个风格了，就再调一次 export_video（只挡这一次）。'
  })
}
