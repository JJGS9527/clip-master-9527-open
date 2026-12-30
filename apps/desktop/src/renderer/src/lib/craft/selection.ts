import type { AgentSkill } from '../agentSkills'
import type { Option } from './catalog'
import type { PickedStyle } from '../pickedStyle'
import { exactOption, recipeFor, utilityGuidance, type Scope } from './recipe'
import { utilityProfile } from './profiles'

export type ScopedStyle = { craftScope?: Scope }

export function styleLine(style: { id?: string; name: string; hint?: string; desc?: string }): string {
  const extra = style.hint || style.desc
  // 插件风格的编号是 style-<风格 id>（见 lib/pluginTools.ts 的 pluginStyleRef），一样带上
  const id = !style.hint && style.id && /^style(\d+|-[a-z0-9][a-z0-9_-]*)$/.test(style.id) ? style.id : ''
  const inner = [id, extra].filter(Boolean).join(' · ')
  return `风格：${style.name}${inner ? `（${inner}）` : ''}`
}

export function selectionLine(slug: string, id: string, scope: Scope = 'film'): string | undefined {
  const o = exactOption(slug, id)
  if (!o) return
  const mode = utilityProfile(slug) ? '工具' : scope === 'single' ? '局部' : '成片'
  return '风格：' + o.name + '（' + mode + ' · ' + slug + '/' + o.id + '）'
}

const lineRE = /^\s*风格[：:][^\r\n]*?（(成片|局部|工具) · ([-a-z0-9]+)\/([-a-z0-9]+)）[ \t]*(?:\r?\n|$)/

export function readSelection(text: string) {
  const m = lineRE.exec(text)
  return m ? { slug: m[2], id: m[3], scope: (m[1] === '局部' ? 'single' : 'film') as Scope } : null
}

export function selectOption(skill: AgentSkill, option: Option, scope: Scope = 'film'): PickedStyle | null {
  if (skill.source !== 'builtin') return null
  const { name, id, hint, desc } = option
  const extra = hint || desc || ''
  const spec = utilityProfile(skill.slug)
  if (spec) return {
    skill, name, extra, tool: null,
    ref: skill.refs?.find(r => r.name === id) ?? null,
    task: { id, guidance: utilityGuidance(skill.slug, option) }
  }
  const craft = recipeFor(skill.slug, id, scope)
  if (!craft) return null
  return { skill, name, extra, ref: craft.ref, craft,
    tool: scope === 'single' ? craft.signature.tool : 'compose_skill_film' }
}

export function selectionPrompt(style: PickedStyle): string {
  const { craft, task } = style
  if (!craft && !task) return ''
  const instructions = craft
    ? craft.ref.body
    : [task!.guidance, '只交付所选工作流的结果，不附加无关剪辑步骤。'].join('\n')
  return ['<picked_style>', style.skill.slug + ' / ' + (craft?.option.id ?? task?.id),
    instructions, '</picked_style>'].join('\n')
}
