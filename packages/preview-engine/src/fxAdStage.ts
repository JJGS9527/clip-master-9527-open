/**
 * 冰蓝演示台（蓝阶实验室 fx-er1-s9-stage-01…20）：铺满画面的淡蓝底板，纯配音 / 没有真人时垫在最下面。
 * 每款一种图案；底色、图案颜色 / 浓度、流动速度、淡入淡出都能调，各款再有自己的算法参数。
 */
import type { AdPreset } from '@kb/project-schema'
import { clamp, E, hash, mixColor, P, rgba } from './motionLib/kit'
import { numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { AD_BLUE, AD_SKY, DEG, type Ctx } from './fxAdKit'
import { paintStageB } from './fxAdStage2'

type Extra = Array<'horizon' | 'count' | 'cell' | 'glow' | 'angle' | 'amp' | 'lit' | 'label' | 'podium'>
type Def = { extra: Extra; count?: [number, number, number, string]; cell?: [number, number, number, string] }
const DEFS: Def[] = [
  { extra: ['horizon', 'count', 'glow'], count: [24, 6, 40, '网格线数量'] },
  { extra: ['horizon', 'count', 'glow'], count: [36, 10, 80, '柱子数量'] },
  { extra: ['horizon', 'podium', 'glow'] },
  { extra: ['cell', 'lit'], cell: [0.05, 0.02, 0.12, '六边形大小'] },
  { extra: ['count', 'cell'], count: [18, 6, 40, '走线数量'], cell: [0.05, 0.02, 0.1, '走线拐角间距'] },
  { extra: ['cell', 'glow'], cell: [0.035, 0.015, 0.08, '点阵间距'] },
  { extra: ['count', 'angle'], count: [5, 2, 12, '光束数量'] },
  { extra: ['count', 'cell'], count: [12, 4, 30, '方块数量'], cell: [0.05, 0.02, 0.12, '方块大小'] },
  { extra: ['horizon', 'glow'] },
  { extra: ['count'], count: [7, 3, 14, '隔板数量'] },
  { extra: ['cell'], cell: [0.06, 0.025, 0.14, '网格大小'] },
  { extra: ['count'], count: [16, 6, 40, '线条数量'] },
  { extra: ['count', 'cell'], count: [70, 10, 200, '微粒数量'], cell: [0.006, 0.002, 0.02, '微粒大小'] },
  { extra: ['count', 'cell'], count: [14, 4, 40, '光斑数量'], cell: [0.09, 0.03, 0.2, '光斑大小'] },
  { extra: ['count', 'angle'], count: [4, 2, 8, '色带数量'] },
  { extra: ['count', 'glow'], count: [9, 3, 20, '光环数量'] },
  { extra: ['count', 'horizon'], count: [5, 3, 8, '台阶层数'] },
  { extra: ['count', 'amp'], count: [22, 8, 40, '网格线数量'] },
  { extra: ['count', 'amp'], count: [3, 2, 6, '光带数量'] },
  { extra: ['cell', 'label'], cell: [0.05, 0.02, 0.12, '格子大小'] }
]

/** 只用一种图案颜色的几款（没有辅助色参数） */
const NO_A2 = new Set([0, 2, 5, 10, 15, 16, 17])

export function stageParams(p: AdPreset): MotionParamDef[] {
  const d = DEFS[p.index]!
  const out: MotionParamDef[] = [
    P.color('bgTop', '上方底色', '#F7FBFF'),
    P.color('bgBottom', '下方底色', '#D8E9FA'),
    P.accent(AD_BLUE, '图案颜色'),
    ...(NO_A2.has(p.index) ? [] : [P.color('accent2', '辅助色', AD_SKY)]),
    P.num('pattern', '图案浓度', 1, 0, 2, 0.05),
    P.num('drift', '流动速度（0 = 静止）', 1, 0, 3, 0.05),
    P.num('cover', '底板不透明度', 1, 0.2, 1, 0.01)
  ]
  for (const key of d.extra) {
    if (key === 'horizon') out.push(P.num('horizon', p.index === 2 ? '台面高度' : p.index === 16 ? '台阶底边高度' : '地平线高度', p.index === 2 ? 0.7 : 0.64, 0.35, 0.9, 0.01))
    if (key === 'count' && d.count) out.push(P.num('count', d.count[3], d.count[0], d.count[1], d.count[2], 1))
    if (key === 'cell' && d.cell) out.push(P.num('cell', d.cell[3], d.cell[0], d.cell[1], d.cell[2], 0.001))
    if (key === 'glow') out.push(P.num('glow', '中心光晕', 1, 0, 2, 0.05))
    if (key === 'angle') out.push(P.num('angle', '倾斜角度', 28, -60, 60, 1, '°'))
    if (key === 'amp') out.push(P.num('amp', '起伏幅度', p.index === 18 ? 0.08 : 0.04, 0, 0.2, 0.005))
    if (key === 'lit') out.push(P.num('lit', '点亮比例', 0.18, 0, 0.6, 0.01))
    if (key === 'label') out.push(P.text('label', '角标文字（留空不显示）', 'AI FACTORY · BLUEPRINT'))
    if (key === 'podium') out.push(P.num('podium', '台面大小', 0.55, 0.2, 0.95, 0.01))
  }
  out.push(P.num('inSec', '淡入时长', 0.4, 0, 2, 0.02, '秒', 'anim'), P.num('outSec', '淡出时长', 0, 0, 2, 0.02, '秒', 'anim'))
  return out
}

const line = (c: Ctx, x0: number, y0: number, x1: number, y1: number): void => {
  c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke()
}

/** 画一款演示台：t 是秒，alpha 是淡入淡出后的整体不透明度 */
export function paintStage(c: Ctx, w: number, h: number, index: number, v: MotionValues, t0: number, alpha: number): void {
  const S = Math.min(w, h)
  const a1 = strParam(v, 'accent', AD_BLUE) || AD_BLUE
  const a2 = strParam(v, 'accent2', AD_SKY) || AD_SKY
  const pa = clamp(numParam(v, 'pattern', 1), 0, 2)
  const t = t0 * Math.max(0, numParam(v, 'drift', 1))
  const n = Math.round(numParam(v, 'count', DEFS[index]!.count?.[0] ?? 10))
  const cell = S * numParam(v, 'cell', DEFS[index]!.cell?.[0] ?? 0.05)
  const hz = h * numParam(v, 'horizon', index === 2 ? 0.7 : 0.64)
  const glow = numParam(v, 'glow', 1)
  const ang = numParam(v, 'angle', 28) * DEG
  const amp = numParam(v, 'amp', index === 18 ? 0.08 : 0.04) * h
  c.save()
  c.globalAlpha *= alpha * clamp(numParam(v, 'cover', 1), 0, 1)
  const bg = c.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, strParam(v, 'bgTop', '#F7FBFF') || '#F7FBFF')
  bg.addColorStop(1, strParam(v, 'bgBottom', '#D8E9FA') || '#D8E9FA')
  c.fillStyle = bg
  c.fillRect(0, 0, w, h)
  const halo = (x: number, y: number, r: number, k: number): void => {
    if (k <= 0) return
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, `rgba(255,255,255,${clamp(0.9 * k)})`)
    g.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
  }
  c.lineWidth = Math.max(0.8, S * 0.0016)
  c.strokeStyle = rgba(a1, 0.16 * pa)
  c.fillStyle = rgba(a1, 0.12 * pa)
  switch (index) {
    case 0: {
      halo(w / 2, hz * 0.8, S * 0.8, glow)
      for (let k = -n; k <= n; k += 1) line(c, w / 2 + (k * w) / (n * 1.6), hz, w / 2 + (k * w) / (n * 0.25), h)
      for (let k = 0; k < 9; k += 1) {
        const q = Math.pow(((k + (t * 0.25) % 1) / 9), 2)
        line(c, 0, hz + (h - hz) * q, w, hz + (h - hz) * q)
      }
      c.strokeStyle = rgba(a1, 0.35 * pa)
      line(c, 0, hz, w, hz)
      break
    }
    case 1: {
      halo(w / 2, hz, S * 0.9, glow)
      for (let k = 0; k < n; k += 1) {
        const bw = w / n
        const bh = (0.15 + 0.6 * hash(k, 3)) * hz * 0.7
        const flick = 0.6 + 0.4 * Math.sin(t * 2 + k * 1.7)
        c.fillStyle = rgba(mixColor(a1, a2, hash(k, 5)), 0.14 * pa * flick)
        c.fillRect(k * bw + bw * 0.12, hz - bh, bw * 0.76, bh)
      }
      c.strokeStyle = rgba(a1, 0.3 * pa)
      line(c, 0, hz, w, hz)
      for (let k = 1; k < 6; k += 1) line(c, 0, hz + ((h - hz) * k * k) / 36, w, hz + ((h - hz) * k * k) / 36)
      break
    }
    case 2: {
      const pr = w * numParam(v, 'podium', 0.55) * 0.5
      const sway = Math.sin(t * 0.6) * w * 0.05
      const g = c.createRadialGradient(w / 2 + sway, 0, 0, w / 2, hz, h)
      g.addColorStop(0, `rgba(255,255,255,${clamp(0.85 * glow * (0.7 + 0.3 * Math.sin(t * 1.4)))})`)
      g.addColorStop(1, 'rgba(255,255,255,0)')
      c.fillStyle = g
      c.beginPath(); c.moveTo(w / 2 + sway - pr * 0.3, 0); c.lineTo(w / 2 + sway + pr * 0.3, 0); c.lineTo(w / 2 + pr, hz); c.lineTo(w / 2 - pr, hz); c.closePath(); c.fill()
      c.save()
      c.setLineDash([S * 0.03, S * 0.02])
      c.lineDashOffset = -t * S * 0.06
      c.strokeStyle = rgba(a1, 0.35 * pa)
      c.lineWidth = Math.max(1, S * 0.003)
      c.beginPath(); c.ellipse(w / 2, hz + S * 0.01, pr * 1.12, pr * 0.22, 0, 0, Math.PI * 2); c.stroke()
      c.restore()
      c.fillStyle = rgba(a1, 0.12 * pa)
      c.beginPath(); c.ellipse(w / 2, hz + S * 0.03, pr * 1.04, pr * 0.2, 0, 0, Math.PI * 2); c.fill()
      c.fillStyle = rgba('#FFFFFF', 0.9)
      c.beginPath(); c.ellipse(w / 2, hz, pr, pr * 0.18, 0, 0, Math.PI * 2); c.fill()
      c.strokeStyle = rgba(a1, 0.4 * pa)
      c.stroke()
      break
    }
    default:
      paintStageB(c, w, h, index, { a1, a2, pa, t, n, cell, hz, glow, ang, amp, S, v, halo })
  }
  c.restore()
}

export const stageFade = (t: number, dur: number, v: MotionValues): number => {
  const inSec = numParam(v, 'inSec', 0.4)
  const outSec = numParam(v, 'outSec', 0)
  const a = inSec > 0 ? E.out2(clamp(t / inSec)) : 1
  const b = outSec > 0 ? E.out2(clamp((dur - t) / outSec)) : 1
  return a * b
}
