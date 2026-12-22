/**
 * 人像展台（蓝阶实验室 fx-er1-s9-host-01…20）的版式表和参数表。
 * 口播画面从全屏「收进」一张倾斜立体卡（默认入场），结束时再「放回」全屏，前后和原画面无缝衔接。
 */
import type { AdPreset } from '@kb/project-schema'
import { P } from './motionLib/kit'
import type { MotionParamDef } from './motionParams'
import { AD_BLUE, AD_SKY, ENTER_MODES, EXIT_MODES } from './fxAdKit'

/** 一款的默认版式：x / y 是卡片中心（画面比例），scale 是卡宽占画面宽，aspect 是卡片宽高比（0 = 和画面一样） */
export type HostLay = { x: number; y: number; scale: number; yaw: number; pitch?: number; aspect?: number; depth?: number; chamfer?: number; px?: number; py?: number; pscale?: number }

export const HOST_LAYS: HostLay[] = [
  { x: 0.45, y: 0.45, scale: 0.64, yaw: 1 },
  { x: 0.55, y: 0.45, scale: 0.64, yaw: -1 },
  { x: 0.5, y: 0.46, scale: 0.8, yaw: 0.25, pitch: 0.4 },
  { x: 0.76, y: 0.68, scale: 0.34, yaw: -0.8, px: 0.72, py: 0.66, pscale: 0.62 },
  { x: 0.3, y: 0.46, scale: 0.34, yaw: 0.9, aspect: 0.75, px: 0.5, py: 0.42, pscale: 0.62 },
  { x: 0.5, y: 0.47, scale: 0.6, yaw: 0.2, pitch: 3 },
  { x: 0.5, y: 0.42, scale: 0.56, yaw: 0.5 },
  { x: 0.42, y: 0.4, scale: 0.56, yaw: 0.7, py: 0.36 },
  { x: 0.34, y: 0.45, scale: 0.5, yaw: 0.8, py: 0.33, pscale: 0.82 },
  { x: 0.5, y: 0.45, scale: 0.66, yaw: -0.6 },
  { x: 0.5, y: 0.46, scale: 0.56, yaw: 1 },
  { x: 0.33, y: 0.45, scale: 0.5, yaw: 0.8, py: 0.33, pscale: 0.82 },
  { x: 0.5, y: 0.45, scale: 0.62, yaw: -0.7, depth: 3.2, chamfer: 1.8 },
  { x: 0.5, y: 0.45, scale: 0.62, yaw: 0.6 },
  { x: 0.3, y: 0.45, scale: 0.46, yaw: 0.8, py: 0.28, pscale: 0.78 },
  { x: 0.52, y: 0.45, scale: 0.58, yaw: -0.8 },
  { x: 0.5, y: 0.45, scale: 0.86, yaw: 0.3, aspect: 2.35 },
  { x: 0.24, y: 0.68, scale: 0.34, yaw: 0.8, px: 0.28, py: 0.66, pscale: 0.62 },
  { x: 0.5, y: 0.3, scale: 0.9, yaw: 0.2, aspect: 3.2, pitch: -0.6, py: 0.22 },
  { x: 0.5, y: 0.45, scale: 0.58, yaw: 0.5 }
]

const DEFAULT_TEXT: Record<number, { title?: string; note?: string; kicker?: string; items?: string }> = {
  7: { title: '主讲人', note: 'AI 基础设施研究者' },
  8: { title: 'AI 的五层', items: '能源|芯片|基础设施|模型|应用' },
  11: { kicker: 'TOPIC', title: '今天聊：AI 的五层蛋糕', note: '从能源一直讲到应用' }
}
export const hostText = (i: number): { title?: string; note?: string; kicker?: string; items?: string } => DEFAULT_TEXT[i] ?? {}

export function hostParams(p: AdPreset): MotionParamDef[] {
  const i = p.index
  const lay = HOST_LAYS[i]!
  const tx = DEFAULT_TEXT[i]
  const floor = [{ key: 'backdrop', is: ['floor'] }]
  return [
    ...(tx?.kicker !== undefined ? [P.text('kicker', '眉题', tx.kicker)] : []),
    ...(tx?.title !== undefined ? [P.text('title', i === 8 ? '层塔标题' : '标题', tx.title)] : []),
    ...(tx?.note !== undefined ? [P.text('note', i === 7 ? '身份 / 说明' : '说明', tx.note)] : []),
    ...(tx?.items !== undefined ? [P.text('items', '层塔各层（从底层写起，用 | 分开）', tx.items)] : []),
    P.pick('backdrop', '背景', 'floor', [['floor', '冰蓝地台'], ['blur', '原画柔焦'], ['dim', '原画压暗']]),
    { ...P.color('bgTop', '地台上方颜色', '#F7FBFF'), when: floor },
    { ...P.color('bgBottom', '地台下方颜色', '#D8E9FA'), when: floor },
    { ...P.num('dimAmt', '背景压暗', 0.35, 0, 0.85, 0.01), when: [{ key: 'backdrop', is: ['blur', 'dim'] }] },
    P.accent(AD_BLUE, '主色（侧边）'),
    ...(i === 19 ? [P.color('accent2', '光环颜色', AD_SKY)] : []),
    P.color('face', '卡框颜色', '#FFFFFF'),
    P.num('frame', '卡框宽度', 0.022, 0, 0.08, 0.001),
    P.num('cardScale', '人像卡大小', lay.scale, 0.25, 1, 0.01),
    P.num('posX', '卡片水平位置', lay.x, 0.1, 0.9, 0.01),
    P.num('posY', '卡片垂直位置', lay.y, 0.15, 0.85, 0.01),
    P.num('zoom', '人像放大', 1, 1, 2.5, 0.02),
    ...(i === 14 ? [P.num('zoom2', '特写卡放大', 2.2, 1.2, 4, 0.05)] : []),
    ...(i === 15 ? [P.num('echoes', '回声层数', 3, 1, 5, 1)] : []),
    ...(i === 19 ? [P.num('ring', '光环大小', 1, 0.6, 1.6, 0.02)] : []),
    ...(i === 10 ? [P.num('pushSec', '推近转正用时', 3, 0.5, 8, 0.1, '秒', 'anim')] : []),
    P.num('yaw', '朝内倾角（左右）', 22, 0, 50, 1, '°'),
    P.num('pitch', '俯仰倾角（正数 = 上沿往后倒）', 6, -30, 40, 1, '°'),
    P.num('thick', '卡片厚度', 1, 0, 2.5, 0.05),
    P.num('chamfer', '切角大小', 1, 0, 2.5, 0.05),
    P.num('shadow', '投影浓度', 1, 0, 2, 0.05),
    P.num('sway', '悬浮摆动幅度', i === 13 ? 2.4 : 0.6, 0, 3, 0.05),
    { ...P.num('swaySec', '摆动周期', i === 13 ? 5 : 6, 1.5, 12, 0.1, '秒', 'anim'), when: [{ key: 'sway', not: [0] }] },
    P.pick('enter', '入场方式', i === 9 ? 'flip' : 'lift', [['lift', '从全屏收进卡片'], ...ENTER_MODES]),
    P.num('inSec', '入场时长', 0.8, 0.2, 2, 0.02, '秒', 'anim'),
    P.pick('exit', '出场方式', 'land', [['land', '放回全屏'], ...EXIT_MODES]),
    P.num('outSec', '出场时长', 0.6, 0.1, 1.5, 0.01, '秒', 'anim')
  ]
}
