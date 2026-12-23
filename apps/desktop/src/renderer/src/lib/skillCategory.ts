/**
 * 对话窗口「技能与任务」页按技能分类显示预览：
 * - 工具技能（tool）：不直接出某种剪辑效果，是干某件事的工具或流程 —— 口播清理、多文件夹批量剪、补素材、一键成片、
 *   自检与导出、封面、自定义效果、艺术花字、手绘动画、发布前排雷、文案、视频转文章……
 * - 剪辑风格（style）：用了就出一种剪辑效果 / 成片样子 —— 动效包装、片头、MV、地图、麻将、扑克、玻璃球、时钟……
 * - 新剪辑技能（industry）：按行业和工作场景设计的剪辑技能与风格。
 *
 * 内置技能默认算剪辑风格，工具技能和新剪辑技能按 slug 单独登记。
 * 插件技能：插件给它登记了风格（plugin.json 的 contributes.styles）就算剪辑风格，否则算工具技能。
 * 自定义技能（我的技能）多半是学习复刻存下来的风格，算剪辑风格。
 */
import type { AgentSkill } from './agentSkills'
import { pluginPreviewItem } from './pluginTools'

export type SkillCategory = 'tool' | 'style' | 'industry'

/** 按行业和工作场景开发的新技能在这里登记。 */
const INDUSTRY_SKILL_SLUGS: ReadonlySet<string> = new Set(['interior-design'])

/** 内置技能里的工具技能（slug） */
export const TOOL_SKILL_SLUGS: ReadonlySet<string> = new Set([
  'koubo-cleanup',
  'other-speakers',
  'koubo-restructure',
  'koubo-captions',
  'koubo-multi-timeline',
  'koubo-asset-gen',
  'koubo-verify-export',
  'koubo-fullauto',
  'koubo-copy',
  'koubo-cover',
  'koubo-custom-effect',
  'koubo-art-text',
  'koubo-hand-anim',
  'koubo-publish-check',
  'article-remake',
  'cut-language'
])

export function skillCategory(skill: AgentSkill): SkillCategory {
  if (skill.source === 'builtin') {
    if (INDUSTRY_SKILL_SLUGS.has(skill.slug)) return 'industry'
    return TOOL_SKILL_SLUGS.has(skill.slug) ? 'tool' : 'style'
  }
  if (skill.source === 'plugin') return pluginPreviewItem(skill.slug)?.styles.length ? 'style' : 'tool'
  return 'style'
}

export const SKILL_CATEGORY_LABEL: Record<SkillCategory, string> = { tool: '工具技能', style: '剪辑风格', industry: '新剪辑技能' }
