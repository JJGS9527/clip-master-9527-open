import { filmProfile, utilityProfile } from './craft/profiles'
import { exactOption, recipeFor, utilityGuidance, type Scope } from './craft/recipe'
/**
 * 「复制」按钮：把一个技能 / 一种剪辑风格写成一段话放进剪贴板，粘到豆包、千问办公、Kimi、Claude 这类
 * 接了本软件 MCP（连接器 kb-clip-open）的 AI 工具里，它就照这个技能 / 风格剪。
 *
 * 写的是 MCP 那一侧真实可调的入口（pick_style / load_skill / list_styles，见 shared/mcp.ts 的 MCP_LOCAL_TOOLS），
 * 用的编号和软件里「用这个风格」认的是同一套（风格 id = styleN / 模板参数 / 插件的 style-<id>）。
 * 不带令牌、不带本机路径：这段话会被发到别家的服务上。
 */
import { MCP_SERVER_KEY } from '../../../shared/mcp'
import type { SkillPreviewStyle } from '../../../shared/skillPreview'
import type { AgentSkill } from './agentSkills'
import { skillCategory } from './skillCategory'

const APP = '剪辑高手9527开源版'
/** 一句话说明最多带多少字（技能描述里后半段多是给内置 AI 看的触发词） */
const DESC_MAX = 160

function clip(text: string | undefined, max = DESC_MAX): string {
  const flat = (text ?? '').replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max)}…` : flat
}

const callJson = (value: Record<string, string>): string => JSON.stringify(value)

const HOW_TOOLS = '工具不在你的工具列表里就先 search_tools 查参数，再用 call_tool 调'
const HOW_FINISH = '做完 review_video 自检、capture_preview 抓帧看画面，再 export_video 导出、save_project 保存'
const HOW_AUTO = '中途要选择的地方（字幕语言、剪多剪少、用哪种版式）按你推荐的做法直接做，不用停下来问我；做完一次性告诉我改了什么、选了什么'
const TAIL = '要剪的素材和要求：'
const NOTE = `（要先在这个 AI 工具里接好「${APP}」的 MCP 连接器 ${MCP_SERVER_KEY}：软件里「设置 → MCP 接口」有各家的接法）`

/** 一种剪辑风格 */
function taskCopy(skill: AgentSkill, styleId?: string): string | undefined {
  if (skill.source !== 'builtin' || !utilityProfile(skill.slug)) return
  const option = styleId ? exactOption(skill.slug, styleId) : undefined
  const action = option
    ? 'pick_style(' + callJson({ skill: skill.slug, style: option.id }) + ')'
    : 'load_skill(' + callJson({ name: skill.slug }) + ')'
  return [
    '请用「' + APP + '」的「' + shortSkillName(skill.name, 30) + '」处理以下任务。',
    '先调用 ' + action + '，按技能要求完成。' + HOW_TOOLS + '。',
    utilityGuidance(skill.slug, option), '', '内容和要求', '', NOTE
  ].join('\n')
}

export function styleCopyText(skill: AgentSkill, style: Pick<SkillPreviewStyle, 'id' | 'name' | 'desc' | 'hint'>, scope: Scope = 'film'): string {
  const task = taskCopy(skill, style.id)
  if (task) return task
  const recipe = skill.source === 'builtin' && recipeFor(skill.slug, style.id, scope)
  if (recipe) return [
    '请用「' + APP + '」的「' + recipe.ref.title + '」' + (scope === 'film' ? '制作成片。' : '处理指定片段。'),
    '先调用 pick_style(' + callJson({ skill: skill.slug, style: style.id, scope }) + ')。' + HOW_TOOLS + '。',
    recipe.ref.body,
    scope === 'film' ? '完成后 review_video 并用 capture_preview 抽查开头、中段和收尾，按要求保存工程并导出。' : '只核对本次操作涉及的片段。',
    '', TAIL, '', NOTE
  ].join('\n')
  const desc = clip(style.desc)
  return [
    `请用「${APP}」（MCP 连接器 ${MCP_SERVER_KEY}）按这个剪辑风格做片：`,
    `- 技能：${shortSkillName(skill.name, 30)}（${skill.slug}）`,
    `- 风格：${style.name}（${style.id}）${desc ? `：${desc}` : ''}`,
    '',
    `做法：先调 pick_style(${callJson({ skill: skill.slug, style: style.id })}) 选定这个风格，再按它返回的配方和编排工具剪（${HOW_TOOLS}）；` +
    `${HOW_FINISH}。${HOW_AUTO}。`,
    '',
    TAIL,
    '',
    NOTE
  ].join('\n')
}

/**
 * 一个技能。styleCount：这个技能分了几种风格（> 0 让它先列出来挑一种；不知道就不传，剪辑风格类的写成「分风格的话」）。
 * 工具技能（写文案、视频转文章、自检导出这类）收尾按它自己的工作流来，不硬塞「导出成片」。
 */
export function skillCopyText(skill: AgentSkill, styleCount?: number, scope: Scope = 'film'): string {
  const task = taskCopy(skill)
  if (task) return task
  if (skill.source === 'builtin' && filmProfile(skill.slug)) return [
    '请用「' + APP + '」的「' + shortSkillName(skill.name, 30) + '」' + (scope === 'film' ? '制作成片。' : '处理指定片段。'),
    '先调用 list_styles(' + callJson({skill: skill.slug}) + ')，根据本次内容选择合适的编号。',
    '调用 pick_style，传入 skill=' + skill.slug + '、所选 style 和 scope=' + scope + '，按返回的原生配方执行。' + HOW_TOOLS + '。',
    scope === 'film' ? '核对完整编排和实际落轨结果，再按要求保存并导出。' : '只应用到指定范围，保留其他内容。',
    '', TAIL, '', NOTE
  ].join('\n')
  const desc = clip(skill.description)
  const load = `load_skill(${callJson({ name: skill.slug })})`
  const style = skillCategory(skill) !== 'tool'
  const list = `list_styles(${callJson({ skill: skill.slug })})`
  const how =
    styleCount && styleCount > 0
      ? `先调 ${load} 读工作流；这个技能有 ${styleCount} 种风格，用 ${list} 看一遍，按素材内容挑最合适的一种 pick_style 选定，再按它的配方和编排工具剪`
      : styleCount === undefined && style
        ? `先调 ${load} 读工作流；这个技能分风格的话（${list} 能列出来），按素材内容挑最合适的一种 pick_style 选定，再按它的配方和编排工具剪`
        : `先调 ${load} 读完整工作流，再按它一步步做`
  const finish = style ? `；${HOW_FINISH}` : ''
  return [
    `请用「${APP}」（MCP 连接器 ${MCP_SERVER_KEY}）的技能「${shortSkillName(skill.name, 30)}」（${skill.slug}）做：`,
    ...(desc ? [`- 用途：${desc}`] : []),
    '',
    `做法：${how}（${HOW_TOOLS}）${finish}。${HOW_AUTO}。`,
    '',
    TAIL,
    '',
    NOTE
  ].join('\n')
}

/**
 * 状态栏、按钮提示里怎么称呼一个技能：不少技能名把风格清单也写进去了（「多层版式：上下分屏 / 跟头摇晃 / …」几百个字），
 * 整串放进状态栏会把菜单栏挤成竖排。长的取冒号 / 括号前那段，还长就截断。
 */
export function shortSkillName(name: string, max = 18): string {
  const flat = name.replace(/\s+/g, ' ').trim()
  if (flat.length <= max) return flat
  const head = flat.split(/[：:（(]/)[0]?.trim() ?? ''
  if (head.length >= 2 && head.length <= max) return head
  return `${flat.slice(0, max)}…`
}

/** 写进剪贴板；成功 / 失败都在状态栏说一句。返回是否成功 */
export async function copySkillText(text: string, what: string, notify: (message: string) => void): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    // 状态栏在菜单栏右边，字多了会把菜单挤成竖排：说短一点，细节在按钮的提示里
    notify(`已复制「${what}」的用法，粘到豆包等 AI 工具里补上素材就能用`)
    return true
  } catch (error) {
    notify(`复制失败：${error instanceof Error ? error.message : String(error)}`)
    return false
  }
}
