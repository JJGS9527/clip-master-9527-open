/**
 * 滤镜 / 调色类效果统一的「作用范围 · 强度 · 混合 · 渐入渐出」。
 *
 * ## 为什么要有
 *
 * 2026-11-28 参数体检：滤镜 63 款里 61 款、调色 34 款里 28 款只有 1–2 个参数（「强度」），
 * 想「只模糊背景一圈」「只给上半屏调色」「效果慢慢出来」「和原画面叠一半」都做不到。
 * 这些控制对每一款都成立、和效果内部怎么算无关，所以做成一层通用包装：
 * 把这一层「不加这个效果」和「加了这个效果」各画一遍，按范围遮罩 × 强度 × 渐入渐出混回去，
 * 「加了」那一版还可以按混合方式（滤色 / 正片叠底 / 叠加…）合到原画面上。
 *
 * 默认值下（全画面、强度 1、正常混合、不渐变）这一层什么都不做，旧工程画面不变。
 * 用了这些控制的效果不走 GL 快路径（engine.ts tryPaintVisualGl），Canvas2D 管线每帧多画一遍这一层。
 */
import type { MotionParamDef, MotionValues } from './motionParams'

export type AreaBox = { x: number; y: number; w: number; h: number }

const SHAPED = ['circle', 'ellipse', 'rect', 'roundrect', 'radial-in', 'radial-out']
const BOXED = [...SHAPED]
const NOT_ALL = { key: 'u_area', not: ['all'] }

export const AREA_CONTROL_PARAMS: MotionParamDef[] = [
  { key: 'u_mix', label: '效果强度（和原画面混合，1 = 完全）', type: 'range', group: 'look', min: 0, max: 1, step: 0.01, default: 1 },
  {
    key: 'u_blend',
    label: '混合方式',
    type: 'select',
    group: 'look',
    default: 'normal',
    options: [
      { value: 'normal', label: '正常（直接替换）' },
      { value: 'screen', label: '滤色（只变亮）' },
      { value: 'multiply', label: '正片叠底（只变暗）' },
      { value: 'overlay', label: '叠加' },
      { value: 'soft-light', label: '柔光' },
      { value: 'hard-light', label: '强光' },
      { value: 'lighten', label: '变亮' },
      { value: 'darken', label: '变暗' },
      { value: 'color', label: '只换颜色（保留明暗）' },
      { value: 'luminosity', label: '只换明暗（保留颜色）' },
      { value: 'difference', label: '差值' }
    ]
  },
  {
    key: 'u_area',
    label: '作用范围',
    type: 'select',
    group: 'transform',
    default: 'all',
    options: [
      { value: 'all', label: '全画面' },
      { value: 'circle', label: '圆形' },
      { value: 'ellipse', label: '椭圆' },
      { value: 'rect', label: '矩形' },
      { value: 'roundrect', label: '圆角矩形' },
      { value: 'radial-in', label: '中间最强、往外渐弱' },
      { value: 'radial-out', label: '四周最强、往中间渐弱' },
      { value: 'top', label: '上半' },
      { value: 'bottom', label: '下半' },
      { value: 'left', label: '左半' },
      { value: 'right', label: '右半' },
      { value: 'hband', label: '中间横带' },
      { value: 'vband', label: '中间竖带' }
    ]
  },
  { key: 'u_cx', label: '范围中心 · 左右', type: 'range', group: 'transform', min: 0, max: 1, step: 0.01, default: 0.5, when: [{ key: 'u_area', is: [...SHAPED, 'vband'] }] },
  { key: 'u_cy', label: '范围中心 · 上下', type: 'range', group: 'transform', min: 0, max: 1, step: 0.01, default: 0.5, when: [{ key: 'u_area', is: [...SHAPED, 'hband'] }] },
  { key: 'u_w', label: '范围宽度', type: 'range', group: 'transform', min: 0.05, max: 1.6, step: 0.01, default: 0.55, when: [{ key: 'u_area', is: [...BOXED, 'vband'] }] },
  { key: 'u_h', label: '范围高度', type: 'range', group: 'transform', min: 0.05, max: 1.6, step: 0.01, default: 0.55, when: [{ key: 'u_area', is: ['ellipse', 'rect', 'roundrect', 'hband'] }] },
  { key: 'u_split', label: '分界位置', type: 'range', group: 'transform', min: 0.05, max: 0.95, step: 0.01, default: 0.5, when: [{ key: 'u_area', is: ['top', 'bottom', 'left', 'right'] }] },
  { key: 'u_angle', label: '范围旋转', type: 'range', group: 'transform', min: -180, max: 180, step: 1, default: 0, unit: '°', when: [{ key: 'u_area', is: ['ellipse', 'rect', 'roundrect'] }] },
  { key: 'u_feather', label: '边缘羽化', type: 'range', group: 'transform', min: 0, max: 0.6, step: 0.01, default: 0.12, when: [NOT_ALL] },
  { key: 'u_invert', label: '反转范围（只作用在范围外）', type: 'toggle', group: 'transform', default: false, when: [NOT_ALL] },
  { key: 'u_in', label: '渐入时长（效果慢慢出来）', type: 'range', group: 'anim', min: 0, max: 5, step: 0.05, default: 0, unit: '秒' },
  { key: 'u_out', label: '渐出时长（效果慢慢退掉）', type: 'range', group: 'anim', min: 0, max: 5, step: 0.05, default: 0, unit: '秒' }
]

export const AREA_CONTROL_KEYS: ReadonlySet<string> = new Set(AREA_CONTROL_PARAMS.map((p) => p.key))

function num(v: MotionValues | undefined, key: string, fallback: number): number {
  const x = v?.[key]
  return typeof x === 'number' && Number.isFinite(x) ? x : fallback
}
function str(v: MotionValues | undefined, key: string, fallback: string): string {
  const x = v?.[key]
  return typeof x === 'string' && x ? x : fallback
}

/** 这组控制在这份参数下有没有改过（没改过 = 不用包装，原样走） */
export function areaControlsActive(v: MotionValues | undefined): boolean {
  if (!v) return false
  return (
    num(v, 'u_mix', 1) < 0.999 ||
    str(v, 'u_blend', 'normal') !== 'normal' ||
    str(v, 'u_area', 'all') !== 'all' ||
    num(v, 'u_in', 0) > 0 ||
    num(v, 'u_out', 0) > 0
  )
}

/** 把这组控制复位（画「加了效果」那一版时用，免得递归回来又包一层） */
export function withoutAreaControls(v: MotionValues | undefined): MotionValues {
  return { ...(v ?? {}), u_mix: 1, u_blend: 'normal', u_area: 'all', u_in: 0, u_out: 0 }
}

/** 这一帧的整体强度 = 强度 × 渐入 × 渐出（time / duration 是效果条内的秒） */
export function areaStrength(v: MotionValues | undefined, time: number, duration: number): number {
  const mix = Math.min(1, Math.max(0, num(v, 'u_mix', 1)))
  const inSec = Math.max(0, num(v, 'u_in', 0))
  const outSec = Math.max(0, num(v, 'u_out', 0))
  // 渐入渐出走缓动（线性的看着生硬）；强度本身不缓动，0.3 就是 0.3
  const ease = (x: number): number => {
    const t = Math.min(1, Math.max(0, x))
    return t * t * (3 - 2 * t)
  }
  let k = mix
  if (inSec > 0) k *= ease(time / inSec)
  if (outSec > 0 && duration > 0) k *= ease((duration - time) / outSec)
  return k
}

export function areaBlendMode(v: MotionValues | undefined): GlobalCompositeOperation {
  const mode = str(v, 'u_blend', 'normal')
  return mode === 'normal' ? 'source-over' : (mode as GlobalCompositeOperation)
}

/**
 * 把范围遮罩画进 ctx（调用方已经把 ctx 的变换设成和目标画布一样）：alpha = 这一点效果作用多少（再乘 k）。
 * box = 这一层在目标画布上的落位（范围按这一层自己的宽高算，跟着画面走）。
 */
export function paintAreaMask(ctx: CanvasRenderingContext2D, box: AreaBox, v: MotionValues | undefined, k: number): void {
  const area = str(v, 'u_area', 'all')
  const invert = v?.u_invert === true
  const feather = Math.max(0, num(v, 'u_feather', 0.12))
  const short = Math.max(1, Math.min(box.w, box.h))
  const cx = box.x + num(v, 'u_cx', 0.5) * box.w
  const cy = box.y + num(v, 'u_cy', 0.5) * box.h
  const rw = (num(v, 'u_w', 0.55) * box.w) / 2
  const rh = (num(v, 'u_h', 0.55) * box.h) / 2
  const angle = (num(v, 'u_angle', 0) * Math.PI) / 180
  const split = num(v, 'u_split', 0.5)
  const blurPx = feather * short * 0.5
  ctx.save()
  // 只在这一层自己的范围里起作用
  ctx.beginPath()
  ctx.rect(box.x, box.y, box.w, box.h)
  ctx.clip()
  if (area === 'all') {
    ctx.globalAlpha = k
    ctx.fillStyle = '#fff'
    ctx.fillRect(box.x, box.y, box.w, box.h)
    ctx.restore()
    return
  }
  if (area === 'radial-in' || area === 'radial-out') {
    const r = Math.max(4, num(v, 'u_w', 0.55) * Math.hypot(box.w, box.h) * 0.5)
    const g = ctx.createRadialGradient(cx, cy, r * Math.max(0, 1 - feather * 1.6 - 0.15), cx, cy, r)
    const inner = area === 'radial-in' !== invert ? 1 : 0
    g.addColorStop(0, `rgba(255,255,255,${inner * k})`)
    g.addColorStop(1, `rgba(255,255,255,${(1 - inner) * k})`)
    ctx.fillStyle = g
    ctx.fillRect(box.x, box.y, box.w, box.h)
    ctx.restore()
    return
  }
  const shape = (c: CanvasRenderingContext2D): void => {
    c.beginPath()
    if (area === 'circle') {
      c.arc(cx, cy, Math.max(1, num(v, 'u_w', 0.55) * short * 0.5), 0, Math.PI * 2)
    } else if (area === 'ellipse' || area === 'rect' || area === 'roundrect') {
      c.translate(cx, cy)
      c.rotate(angle)
      if (area === 'ellipse') c.ellipse(0, 0, Math.max(1, rw), Math.max(1, rh), 0, 0, Math.PI * 2)
      else if (area === 'rect') c.rect(-rw, -rh, rw * 2, rh * 2)
      else c.roundRect(-rw, -rh, rw * 2, rh * 2, Math.min(rw, rh) * 0.35)
    } else if (area === 'top') c.rect(box.x - box.w, box.y - box.h, box.w * 3, box.h * (1 + split))
    else if (area === 'bottom') c.rect(box.x - box.w, box.y + box.h * split, box.w * 3, box.h * 2)
    else if (area === 'left') c.rect(box.x - box.w, box.y - box.h, box.w * (1 + split), box.h * 3)
    else if (area === 'right') c.rect(box.x + box.w * split, box.y - box.h, box.w * 2, box.h * 3)
    else if (area === 'hband') c.rect(box.x - box.w, cy - rh, box.w * 3, rh * 2)
    else if (area === 'vband') c.rect(cx - rw, box.y - box.h, rw * 2, box.h * 3)
    c.fill()
  }
  if (blurPx > 0.5) ctx.filter = `blur(${blurPx.toFixed(1)}px)`
  if (invert) {
    ctx.globalAlpha = k
    ctx.fillStyle = '#fff'
    ctx.fillRect(box.x, box.y, box.w, box.h)
    ctx.globalCompositeOperation = 'destination-out'
    ctx.globalAlpha = 1
    ctx.save()
    shape(ctx)
    ctx.restore()
  } else {
    ctx.globalAlpha = k
    ctx.fillStyle = '#fff'
    ctx.save()
    shape(ctx)
    ctx.restore()
  }
  ctx.restore()
}
