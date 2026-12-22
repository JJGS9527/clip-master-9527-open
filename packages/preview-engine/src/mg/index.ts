/**
 * MG 工具箱（Canvas 2D，全部是 (时间, 参数) 的纯函数，可任意 seek、结果确定）。
 *
 * 按模块分命名空间导出，避免几百个名字挤进包的顶层：
 * `import { mg } from '@kb/preview-engine'` → `mg.ease.easeFn('back.out')`、`mg.fx.drawWithEffects(…)`。
 * MotionDoc 解释器（motionDoc.ts / motionDocPaint.ts）就是这些模块的使用者；手写动效 / 贴纸也可以直接调。
 */
export * as types from './types'
export * as random from './random'
export * as noise from './noise'
export * as spring from './spring'
export * as ease from './ease'
export * as color from './color'
export * as track from './track'
export * as timeline from './timeline'
export * as format from './format'
export * as surface from './surface'
export * as path from './path'
export * as shapes from './shapes'
export * as text from './text'
export * as particles from './particles'
export * as draw from './draw'
export * as data from './data'
export * as pose from './pose'
export * as sticker from './sticker'
export * as fx from './fx'
export * as mesh from './mesh'
export * as space from './space'
export * as repeater from './repeater'
export * as backgrounds from './backgrounds'
