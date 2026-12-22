export const DEPTH_ENTRIES = {
  'push-top': '上方推入，真人下移',
  'push-bottom': '下方推入，真人上移',
  'push-left': '左方推入，真人右移',
  'push-right': '右方推入，真人左移',
  'fly-up': '下方飞入叠放，真人保持全幅'
} as const

export type DepthEntry = keyof typeof DEPTH_ENTRIES

export function depthEntryOf(value: unknown): DepthEntry | undefined {
  return typeof value === 'string' && Object.hasOwn(DEPTH_ENTRIES, value) ? value as DepthEntry : undefined
}
