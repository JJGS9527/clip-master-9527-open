/** Local editing features only. New experimental features require an explicit review. */
export const EDITING_EXPERIMENTS = [
  'scene3d', 'handAnim', 'cursorFleet', 'iceCube', 'metahuman', 'podcastBalls', 'greasePencil2d', 'blenderSinger', 'quickFlow'
] as const
export type EditingExperiment = typeof EDITING_EXPERIMENTS[number]
export const AGENT_SWITCHES = ['autoRun', ...EDITING_EXPERIMENTS] as const

export function agentSwitch(args: Record<string, unknown>) {
  const feature = AGENT_SWITCHES.find(id => id === args.feature)
  if (!feature || typeof args.enabled !== 'boolean' || Object.keys(args).some(k => k !== 'feature' && k !== 'enabled')) return null
  return { feature, enabled: args.enabled }
}

/** An old, inactive spending preference must never become a grant when automation resumes. */
export function automationPatch(current: {autoRun:boolean}, enabled:boolean) {
  return current.autoRun === enabled ? null : {autoRun:enabled, autoSpend:false}
}
