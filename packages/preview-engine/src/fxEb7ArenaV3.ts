/**
 * 三维动效 风格21 舞台：分镜 9 – 11（小结、同屏对比、结尾问询）其余呈现方式的登记。
 */
import type { MotionParamDef } from './motionParams'
import { ASK_PARAMS, ASK_USES, ASK_VARIANTS } from './fxEb7ArenaVAsk'
import { SUMMARY_PARAMS, SUMMARY_USES, SUMMARY_VARIANTS } from './fxEb7ArenaVSummary'
import { WALL_PARAMS, WALL_USES, WALL_VARIANTS } from './fxEb7ArenaVWall'

export { ASK_VARIANTS, SUMMARY_VARIANTS, WALL_VARIANTS }
export const V3_PARAMS: MotionParamDef[] = [...SUMMARY_PARAMS, ...WALL_PARAMS, ...ASK_PARAMS]
export const V3_USES: Record<string, [string, string[]]> = { ...SUMMARY_USES, ...WALL_USES, ...ASK_USES }
