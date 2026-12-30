/** 抠像区间的类型。只在应用时生成透明素材，预览和导出都不把待处理条当成画面效果。 */
export const AI_MATTING_EFFECT_IDS = ['fx-auto-matte', 'fx-algorithm-matte', 'fx-modnet', 'fx-birefnet'] as const
export type AiMattingEffectId = (typeof AI_MATTING_EFFECT_IDS)[number]
export function isMattingEffectId(id: unknown): id is AiMattingEffectId {
  return typeof id === 'string' && (AI_MATTING_EFFECT_IDS as readonly string[]).includes(id)
}
