/**
 * 蓝光过场（蓝阶实验室 fx-er1-s9-trans-01…20）：参数表和共用的时间曲线。
 * 过场盖在剪切点上：前半段把画面盖住，在「完全遮住的时刻」最满，后半段揭开。
 */
import type { AdPreset } from '@kb/project-schema'
import { clamp, E, P, rgba } from './motionLib/kit'
import { numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { AD_BLUE, AD_SKY, skinOf, write, type Ctx, type Skin } from './fxAdKit'
import { gridFace } from './fxAdScene'

type Def = { count?: [number, number, number, string]; angle?: number; dir?: string; glow?: boolean; width?: boolean; card?: boolean }
export const TRANS_DEFS: Def[] = [
  { angle: 20, glow: true, width: true },
  { card: true },
  { count: [8, 3, 24, '叶片数量'], card: true },
  { count: [8, 3, 20, '每行方块数'], card: true },
  { count: [6, 3, 14, '框的层数'], glow: true },
  { count: [3, 2, 6, '卡片层数'], dir: 'right', card: true },
  { glow: true },
  { angle: 24, dir: 'right', glow: true },
  { glow: true },
  { count: [12, 4, 30, '网格密度'], dir: 'right' },
  { card: true },
  { count: [7, 3, 20, '竖条数量'] },
  { count: [7, 3, 16, '每行菱形数'] },
  { dir: 'right', card: true },
  { count: [60, 12, 160, '光点数量'], glow: true },
  { dir: 'up' },
  { count: [5, 2, 12, '波纹条数'] },
  { count: [14, 6, 30, '地板网格线'] },
  { count: [7, 3, 16, '每行卡片数'], card: true },
  { glow: true }
]

export function transParams(p: AdPreset): MotionParamDef[] {
  const d = TRANS_DEFS[p.index]!
  const label = [{ key: 'label', not: [''] }]
  return [
    P.color('face', '遮挡颜色', '#F4F9FF'),
    P.accent(AD_BLUE, '主色（边缘 / 线条）'),
    ...([4, 6, 15, 17].includes(p.index) ? [] : [P.color('accent2', '辅助色', AD_SKY)]),
    P.num('peak', '完全遮住的时刻（占过场的比例）', 0.5, 0.25, 0.75, 0.01),
    ...(d.count ? [P.num('count', d.count[3], d.count[0], d.count[1], d.count[2], 1)] : []),
    ...(d.angle !== undefined ? [P.num('angle', '倾斜角度', d.angle, -60, 60, 1, '°')] : []),
    ...(d.dir ? [P.pick('dir', '方向', d.dir, [['right', '从左往右'], ['left', '从右往左'], ['down', '从上往下'], ['up', '从下往上']])] : []),
    ...(d.glow ? [P.num('glow', '光晕强度', 1, 0, 2, 0.05)] : []),
    ...(d.width ? [P.num('band', '光带宽度', 0.22, 0.05, 0.6, 0.01)] : []),
    ...(d.card ? [P.num('thick', '卡片厚度', 1, 0, 2.5, 0.05), P.num('shadow', '投影浓度', 1, 0, 2, 0.05)] : []),
    P.text('label', '过场文字（留空不显示）', ''),
    { ...P.num('labelSize', '过场文字字号', 0.09, 0.03, 0.2, 0.005), when: label },
    { ...P.color('labelColor', '过场文字颜色', AD_BLUE), when: label }
  ]
}

export type TransKit = {
  c: Ctx; w: number; h: number; S: number
  /** 0..1 过场进度 */
  q: number
  /** 前半段（0→1 盖上）和后半段（0→1 揭开） */
  a: number
  b: number
  /** 当前遮挡量 0..1 */
  cover: number
  /** 完全遮住的时刻 */
  pk: number
  face: string; accent: string; accent2: string
  n: number; ang: number; dir: string; glow: number; t: number
  v: MotionValues
}

export function transKit(c: Ctx, w: number, h: number, q: number, t: number, v: MotionValues, index: number): TransKit {
  const d = TRANS_DEFS[index]!
  const pk = clamp(numParam(v, 'peak', 0.5), 0.05, 0.95)
  const a = E.io3(clamp(q / pk))
  const b = E.io3(clamp((q - pk) / (1 - pk)))
  return {
    c, w, h, S: Math.min(w, h), q, a, b, cover: q <= pk ? a : 1 - b, pk,
    face: strParam(v, 'face', '#F4F9FF') || '#F4F9FF',
    accent: strParam(v, 'accent', AD_BLUE) || AD_BLUE,
    accent2: strParam(v, 'accent2', AD_SKY) || AD_SKY,
    n: Math.round(numParam(v, 'count', d.count?.[0] ?? 8)),
    ang: (numParam(v, 'angle', d.angle ?? 0) * Math.PI) / 180,
    dir: strParam(v, 'dir', d.dir ?? 'right'),
    glow: numParam(v, 'glow', 1),
    t, v
  }
}

/** 过场文字：在完全遮住前后显示 */
export function transLabel(k: TransKit): void {
  const label = strParam(k.v, 'label', '')
  if (!label) return
  const pk = clamp(numParam(k.v, 'peak', 0.5), 0.05, 0.95)
  const a = clamp(1 - Math.abs(k.q - pk) / 0.22)
  if (a <= 0.01) return
  k.c.save()
  k.c.globalAlpha *= E.out2(a)
  write(k.c, label, k.w / 2, k.h / 2, k.S * numParam(k.v, 'labelSize', 0.09), k.w * 0.86, strParam(k.v, 'labelColor', AD_BLUE) || AD_BLUE, 900, 'center', 'sans')
  k.c.restore()
}

/** 方向 → 单位向量 */
export const dirVec = (dir: string): [number, number] => dir === 'left' ? [-1, 0] : dir === 'down' ? [0, 1] : dir === 'up' ? [0, -1] : [1, 0]

export function transSkin(k: TransKit, chamfer = 0): Skin {
  return { ...skinOf(k.v), chamfer, face: k.face }
}

/** 遮挡卡的卡面：浅色 + 网格 + 一道强调色 */
export function coverFace(k: TransKit) {
  return (g: Ctx, w: number, h: number): void => {
    g.fillStyle = k.face
    g.fillRect(0, 0, w, h)
    gridFace(g, w, h, k.accent, 10, 0.12)
    g.fillStyle = rgba(k.accent2, 0.5)
    g.fillRect(0, h * 0.9, w, h * 0.012)
  }
}

