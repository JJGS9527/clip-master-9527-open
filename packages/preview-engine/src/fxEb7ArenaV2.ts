/**
 * 三维动效 风格21 舞台：分镜 4 – 6（提示词、剪辑过程、原片和成片对比）其余呈现方式的登记。
 */
import type { MotionParamDef } from './motionParams'
import { PROMPT_PARAMS, PROMPT_USES, PROMPT_VARIANTS } from './fxEb7ArenaVPrompt'
import { RESULT_PARAMS, RESULT_USES, RESULT_VARIANTS } from './fxEb7ArenaVResult'
import { RUN_PARAMS, RUN_USES, RUN_VARIANTS } from './fxEb7ArenaVRun'

export { PROMPT_VARIANTS, RESULT_VARIANTS, RUN_VARIANTS }
export const V2_PARAMS: MotionParamDef[] = [...PROMPT_PARAMS, ...RUN_PARAMS, ...RESULT_PARAMS]
export const V2_USES: Record<string, [string, string[]]> = { ...PROMPT_USES, ...RUN_USES, ...RESULT_USES }
