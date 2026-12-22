/**
 * 三维动效 风格21 舞台：分镜 1 – 3（开场、工具介绍、模型介绍、原片介绍）其余呈现方式的登记，和几处分镜共用的外观参数。
 */
import { C } from './fxWgKit'
import type { MotionParamDef } from './motionParams'
import { INTRO_PARAMS, INTRO_USES, INTRO_VARIANTS, TERM_PARAMS } from './fxEb7ArenaVIntro'
import { OPEN_PARAMS, OPEN_USES, OPEN_VARIANTS } from './fxEb7ArenaVOpen'
import { SOURCE_PARAMS, SOURCE_USES, SOURCE_VARIANTS } from './fxEb7ArenaVSource'
import { TOOLS_USES, TOOLS_VAR_PARAMS, TOOLS_VARIANTS } from './fxEb7ArenaVTools'

export { INTRO_VARIANTS, OPEN_VARIANTS, SOURCE_VARIANTS, TOOLS_VARIANTS }

/** 几处分镜都会画的东西：设备外框（手机、笔记本、显示器）、胶片 */
const SHARED_PARAMS: MotionParamDef[] = [
  {
    ...C('deviceColor', '设备外框颜色（手机、平板、笔记本、显示器）', '#1B1D22'),
    whenAny: [
      { key: 'vSource', is: ['device'] },
      { key: 'vRun', is: ['laptop'] },
      { key: 'vResult', is: ['monitors', 'device'] },
      { key: 'vWall', is: ['phones'] }
    ]
  },
  {
    ...C('filmColor', '胶片颜色', '#202228'),
    whenAny: [
      { key: 'vOpen', is: ['belt'] },
      { key: 'vSource', is: ['film'] },
      { key: 'vWall', is: ['film'] }
    ]
  }
]

export const V1_PARAMS: MotionParamDef[] = [...OPEN_PARAMS, ...TOOLS_VAR_PARAMS, ...INTRO_PARAMS, ...SOURCE_PARAMS, ...TERM_PARAMS, ...SHARED_PARAMS]
export const V1_USES: Record<string, [string, string[]]> = { ...OPEN_USES, ...TOOLS_USES, ...INTRO_USES, ...SOURCE_USES }
