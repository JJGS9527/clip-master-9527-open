import { clamp, R, C, Sel, type Box, type Ctx } from './fxWgKit'
import { rectPx, type Rect } from './deckKit'
import { DECK_PAGE_PARAMS, roundPath, roundedPage } from './deckRoundings'
import { numParam as num, strParam as str, type MotionParamDef, type MotionValues } from './motionParams'
import { paintMotionRelay, type MotionRelayCue } from './motionRelay'
export { motionRelayGeometry } from './motionRelay'

const materialOnly: NonNullable<MotionParamDef['whenAny']> = [
  { key: 'beats', has: 'mat' }, { key: 'beats', has: 'pair' }
]
const withMaterial = (p: MotionParamDef): MotionParamDef => ({ ...p, whenAny: materialOnly })
const forMode = (p: MotionParamDef, mode: 'legacy' | 'relay'): MotionParamDef =>
  ({ ...p, when: [{ key: 'motionMode', is: [mode] }] })

export const MOTION_MATCH_PARAMS: MotionParamDef[] = [
  ...DECK_PAGE_PARAMS,
  Sel('motionMode', '剪辑方式', 'anim', 'relay', [['relay', '双镜接力'], ['legacy', '原穿镜']]),
  { key: 'beats', label: '镜头切点（例如 0 talk | 4 mat @ | 8 talk）', type: 'text', group: 'text', default: '' },
  C('paper', '画幅边缘和字幕区底色', '#171B1B'),
  C('ink', '外围框线默认颜色', '#E0DCD0'),
  R('hostZoom', '口播基础取景倍率', 'look', 1, 1.6, 0.01, 1),
  R('pan', '镜头横向漂移幅度', 'anim', 0, 0.085, 0.001, 0.028),
  R('lift', '镜头纵向漂移幅度', 'anim', 0, 0.065, 0.001, 0.013),
  { ...R('driftRate', '持续运镜周期', 'anim', 1.2, 6.0, 0.1, 3.6), unit: '秒',
    whenAny: [{ key: 'pan', not: [0] }, { key: 'lift', not: [0] }] },
  withMaterial({ ...R('sweepSec', '运镜单程用时', 'anim', 0.14, 1.3, 0.01, 0.57), unit: '秒' }),
  withMaterial(Sel('direction', '穿镜方向（竖屏接力时对应上、下）', 'anim', 'left', [['left', '向左／向上'], ['right', '向右／向下']])),
  withMaterial(forMode(R('curve', '遮挡边缘弯曲幅度', 'look', 0, 0.34, 0.005, 0.18), 'legacy')),
  withMaterial(R('edge', '接缝宽度', 'look', 0, 0.075, 0.001, 0.032)),
  withMaterial(R('matPush', '素材与真人间的视差幅度', 'anim', 0, 0.2, 0.005, 0.085)),
  withMaterial(forMode(R('relayShare', '接力时素材所占比例', 'look', 0.38, 0.70, 0.005, 0.61), 'relay')),
  withMaterial(forMode(R('relayBlur', '运镜时的方向拖影', 'anim', 0, 0.4, 0.01, 0.20), 'relay')),
  withMaterial(Sel('matFit', '素材适配', 'look', 'cover', [['cover', '铺满'], ['contain', '完整显示']]))
]

const smooth = (x: number): number => {
  const p = clamp(x, 0, 1)
  return p * p * (3 - 2 * p)
}

export function sweepWindow(t: number, age: number, remaining: number, travel: number, duration: number) {
  const room = Number.isFinite(remaining) ? age + remaining : duration - (t - age)
  const leg = Math.min(travel, Math.max(1 / 30, room * 0.43))
  const enter = smooth(age / leg)
  const exit = smooth((Number.isFinite(remaining) ? remaining : duration - t) / leg)
  return { coverage: Math.min(enter, exit), leaving: exit < enter }
}

export function motionMatchStage(aspect: number): Rect {
  return aspect > 1 ? [0.038, 0.042, 0.962, 0.769] : [0.055, 0.04, 0.945, 0.755]
}

/** 保留老工程的擦屏。新的剪法让两路镜头在同一张卡片里接力。 */
export function paintMotionMatch(
  ctx: Ctx, W: number, H: number, t: number, duration: number, age: number, remaining: number,
  values: MotionValues, material: boolean, drawHost: (dst: Box, zoom: number, detail?: boolean) => void,
  drawMat: (dst: Box, fit: string, zoom: number) => void, cue?: MotionRelayCue
): void {
  if (str(values, 'motionMode', 'legacy') === 'relay') {
    paintMotionRelay(ctx, W, H, t, duration, age, remaining, values, material, drawHost, drawMat, cue)
    return
  }
  const paper = str(values, 'paper', '#171B1B')
  const radius = Math.min(W, H) * clamp(num(values, 'pageRadius', 0.042), 0, 0.10)
  const stage = rectPx(motionMatchStage(W / H), W, H)
  const sweepSign = str(values, 'direction', 'left') === 'left' ? 1 : -1
  const sweep = sweepWindow(t, age, remaining, clamp(num(values, 'sweepSec', 0.57), 0.14, 1.3), duration)
  const coverage = material ? sweep.coverage : 0
  const phase = t * Math.PI * 2 / clamp(num(values, 'driftRate', 3.6), 1.2, 6)
  const xDrift = Math.sin(phase) * clamp(num(values, 'pan', 0.028), 0, 0.085)
  const yDrift = Math.cos(phase * 0.5) * clamp(num(values, 'lift', 0.013), 0, 0.065)
  const parallax = clamp(num(values, 'matPush', 0.085), 0, 0.2)
  const shift = Math.sin(coverage * Math.PI) * parallax * sweepSign
  const virtualBox = (x: number, y: number): Box => {
    const marginX = Math.abs(x) * stage.w
    const marginY = Math.abs(y) * stage.h
    return {
      x: stage.x - marginX + x * stage.w,
      y: stage.y - marginY + y * stage.h,
      w: stage.w + marginX * 2,
      h: stage.h + marginY * 2
    }
  }

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.filter = 'none'
  const page = roundedPage(ctx, values, W, H, paper, str(values, 'ink', '#E0DCD0'))
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, W, H)
  ctx.save()
  roundPath(ctx, stage, radius * 0.68)
  ctx.clip()
  if (coverage < 0.999) drawHost(virtualBox(xDrift - shift * 0.4, yDrift), clamp(num(values, 'hostZoom', 1), 1, 1.6))
  if (material && coverage > 0.001) {
    const end = stage.x + stage.w
    const partial = coverage < 0.999
    const bow = Math.sin(coverage * Math.PI) * stage.w * clamp(num(values, 'curve', 0.18), 0, 0.34)
    const side = sweep.leaving ? -sweepSign : sweepSign
    const edge = side > 0 ? end - stage.w * coverage : stage.x + stage.w * coverage
    const far = side > 0 ? end : stage.x
    const y = stage.y
    const h = stage.h
    ctx.save()
    if (partial) {
      ctx.beginPath()
      ctx.moveTo(edge, y)
      ctx.bezierCurveTo(edge - side * bow, y + h * 0.26, edge + side * bow, y + h * 0.74, edge, y + h)
      ctx.lineTo(far, y + h)
      ctx.lineTo(far, y)
      ctx.closePath()
      ctx.clip()
    }
    drawMat(virtualBox(-xDrift * 0.62 + shift, -yDrift * 0.5), str(values, 'matFit', 'cover'), 1 + parallax * 0.6)
    if (partial) {
      const width = stage.w * clamp(num(values, 'edge', 0.032), 0, 0.075)
      if (width > 0.1) {
        ctx.beginPath()
        ctx.moveTo(edge, y)
        ctx.bezierCurveTo(edge - side * bow, y + h * 0.26, edge + side * bow, y + h * 0.74, edge, y + h)
        ctx.lineWidth = width
        ctx.strokeStyle = 'rgba(5,9,10,0.18)'
        ctx.shadowColor = 'rgba(5,9,10,0.42)'
        ctx.shadowBlur = width * 0.58
        ctx.stroke()
      }
    }
    ctx.restore()
  }
  ctx.restore()
  page.finish()
  ctx.restore()
}
