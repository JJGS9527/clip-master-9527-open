import { GLASS_GROUPS, GLASS_MG, GLASS_PRESETS } from '@kb/project-schema'
import { glassCopy, glassParams, glassStage } from '../fxGlass'
import { drawGlassCard } from '../fxGlassCards'
import { drawGlassMg } from '../fxGlassMg'
import { clamp, motion } from './kit'

const category = { card: 'glasscard', stack: 'glassstack', wire: 'glasswire', tools: 'glasstools', mg: 'glassmg' } as const
type MotionGlassGroup = keyof typeof category

export const GLASS_MOTIONS = GLASS_PRESETS.flatMap((preset) => {
  if (!(preset.group in category)) return []
  const group = preset.group as MotionGlassGroup
  const info = GLASS_GROUPS[group]
  return [motion({
    id: preset.id,
    name: preset.name,
    cat: category[group],
    sec: info.sec,
    build: 0.75,
    exit: 0.26,
    note: group === 'mg' ? `雾面玻璃 · ${GLASS_MG[preset.index]!.use}。条目用 | 分隔；数据写「名称:数值」。` :
      `雾面玻璃 · ${info.use}。条目用 | 分隔；工具名可以写「名称:说明」。`,
    params: glassParams(preset),
    draw: (m) => {
      const lead = m.n('inSec', 0.62)
      const stage = glassStage(m.c, m.w, m.h, preset, m.v, m.k(0, lead, (x) => x), m.t)
      if (group === 'mg') {
        const duration = Math.min(m.n('mgBeat', 1.4), Math.max(0.3, m.D - lead - 0.3))
        const progress = clamp((m.t - Math.min(lead * 0.42, m.D * 0.2)) / duration)
        drawGlassMg(stage, GLASS_MG[preset.index]!, glassCopy(m.v), m.s('unit'), progress)
      } else drawGlassCard(stage, preset, glassCopy(m.v))
    }
  })]
})
