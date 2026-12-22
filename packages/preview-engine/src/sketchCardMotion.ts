/**
 * 风格7「手绘卡片」的动画（A01–A24）：卡片入场。版式之间主画面和留下来的卡平滑换位（不重新入场），
 * 新出现的卡按这里的动画进来，离开的卡 0.2 秒内收掉（不和新卡重叠太久）。
 * 每种动画给出某一时刻的变换：位移、缩放、旋转、透明、裁切、模糊、描边画到几成。
 */
import { clamp01, easeBack, easeInOut, easeOut, rrPath, type Box, type Ctx } from './sketchCardKit'

export type SkPose = { dx: number; dy: number; sx: number; sy: number; rot: number; alpha: number; blur: number; draw: number; clip: null | { kind: 'wipe' | 'iris' | 'unfold' | 'peel' | 'drawer'; k: number }; pivot: 'center' | 'top' | 'bottom' | 'left' }
const P0: SkPose = { dx: 0, dy: 0, sx: 1, sy: 1, rot: 0, alpha: 1, blur: 0, draw: 1, clip: null, pivot: 'center' }

type A = { id: string; name: string; sec: number; pose: (p: number, b: Box, S: number) => Partial<SkPose> }
const D: A[] = [
  { id: 'a01', name: '上弹落定（从下方弹上来、轻微回弹）', sec: 0.5, pose: (p, _b, S) => ({ dy: (1 - easeBack(p, 1.8)) * S * 0.06, alpha: clamp01(p * 3) }) },
  { id: 'a02', name: '上浮', sec: 0.5, pose: (p, _b, S) => ({ dy: (1 - easeOut(p)) * S * 0.08, alpha: clamp01(p * 2.5) }) },
  { id: 'a03', name: '左侧滑入', sec: 0.55, pose: (p, b) => ({ dx: -(1 - easeOut(p)) * (b.w * 0.6 + b.x * 0.3), alpha: clamp01(p * 3) }) },
  { id: 'a04', name: '右侧滑入', sec: 0.55, pose: (p, b) => ({ dx: (1 - easeOut(p)) * b.w * 0.6, alpha: clamp01(p * 3) }) },
  { id: 'a05', name: '掉落回弹', sec: 0.6, pose: (p, b) => { const e = p < 0.6 ? (p / 0.6) ** 2 : 1 - Math.sin(((p - 0.6) / 0.4) * Math.PI) * 0.12 * (1 - p); return { dy: -(1 - e) * (b.y + b.h), alpha: clamp01(p * 4) } } },
  { id: 'a06', name: '横向翻面', sec: 0.55, pose: (p) => ({ sx: Math.max(0.02, Math.abs(Math.cos((1 - easeOut(p)) * Math.PI * 0.5))), alpha: clamp01(p * 3) }) },
  { id: 'a07', name: '纵向翻页', sec: 0.55, pose: (p) => ({ sy: Math.max(0.02, easeOut(p)), pivot: 'top', alpha: clamp01(p * 3) }) },
  { id: 'a08', name: '从上展开', sec: 0.5, pose: (p) => ({ clip: { kind: 'unfold', k: easeInOut(p) } }) },
  { id: 'a09', name: '左往右擦出', sec: 0.55, pose: (p) => ({ clip: { kind: 'wipe', k: easeInOut(p) } }) },
  { id: 'a10', name: '圆形展开', sec: 0.6, pose: (p) => ({ clip: { kind: 'iris', k: easeOut(p) } }) },
  { id: 'a11', name: '手绘描边后上色', sec: 0.8, pose: (p) => ({ draw: clamp01(p / 0.6), alpha: 1, blur: 0, sx: 1, clip: null, dx: 0, dy: 0, rot: 0, sy: 1, fill: clamp01((p - 0.5) / 0.5) } as Partial<SkPose>) },
  { id: 'a12', name: '压下（从上方落下 + 轻震）', sec: 0.45, pose: (p, _b, S) => { const k = easeOut(p); return { dy: -(1 - k) * S * 0.04, alpha: clamp01(p * 4), dx: p > 0.7 ? Math.sin(p * 80) * S * 0.003 * (1 - p) * 3 : 0 } } },
  { id: 'a13', name: '摇摆落定（顶边当挂钩）', sec: 0.8, pose: (p) => ({ rot: Math.sin(p * Math.PI * 3) * (1 - p) * 0.12, pivot: 'top', alpha: clamp01(p * 4) }) },
  { id: 'a14', name: '旋入（转正落定）', sec: 0.55, pose: (p) => ({ rot: (1 - easeOut(p)) * -0.18, alpha: clamp01(p * 3) }) },
  { id: 'a15', name: '模糊浮现', sec: 0.6, pose: (p, _b, S) => ({ blur: (1 - easeOut(p)) * S * 0.012, alpha: easeOut(p) }) },
  { id: 'a16', name: '斜向滑入（从右下）', sec: 0.55, pose: (p, _b, S) => ({ dx: (1 - easeOut(p)) * S * 0.05, dy: (1 - easeOut(p)) * S * 0.04, alpha: easeOut(p) }) },
  { id: 'a17', name: '抽屉拉出（从左边沿拉开）', sec: 0.55, pose: (p) => ({ clip: { kind: 'drawer', k: easeOut(p) }, dx: 0 }) },
  { id: 'a18', name: '洗牌（从下方牌堆转出）', sec: 0.7, pose: (p, b, S) => { const k = easeOut(p); return { dy: (1 - k) * (S * 0.3 + b.h * 0.3), rot: (1 - k) * 0.35, alpha: clamp01(p * 3) } } },
  { id: 'a19', name: '弹性滑入（从左冲过头再回位）', sec: 0.65, pose: (p, b) => ({ dx: -(1 - easeBack(p, 2.4)) * b.w * 0.3, alpha: clamp01(p * 4) }) },
  { id: 'a20', name: '揭开（右下角往外掀）', sec: 0.6, pose: (p) => ({ clip: { kind: 'peel', k: easeInOut(p) } }) },
  { id: 'a21', name: '跳两下落定', sec: 0.7, pose: (p, _b, S) => ({ dy: -Math.abs(Math.sin(p * Math.PI * 2)) * (1 - p) * S * 0.05, alpha: clamp01(p * 4) }) },
  { id: 'a22', name: '从底边立起', sec: 0.55, pose: (p) => ({ sy: Math.max(0.02, easeBack(p, 1.3)), pivot: 'bottom', alpha: clamp01(p * 3) }) },
  { id: 'a23', name: '淡入', sec: 0.45, pose: (p) => ({ alpha: easeInOut(p) }) },
  { id: 'a24', name: '虚线框先出现再填满', sec: 0.8, pose: (p) => ({ draw: clamp01(p / 0.5), dash: p < 0.5, fill: clamp01((p - 0.45) / 0.4) } as Partial<SkPose>) }
]

export const SK_ANIMS: Array<[string, string]> = D.map((a) => [a.id, a.name])
const BY = new Map(D.map((a) => [a.id, a]))
export const skAnimSec = (id: string): number => (BY.get(id) ?? D[0]!).sec
export type SkPoseX = SkPose & { fill: number; dash: boolean }
export function skPose(id: string, p: number, b: Box, S: number): SkPoseX {
  if (p >= 1) return { ...P0, fill: 1, dash: false }
  const a = BY.get(id) ?? D[0]!
  return { ...P0, fill: 1, dash: false, ...(a.pose(clamp01(p), b, S) as Partial<SkPoseX>) }
}
/** 按姿态包一层：变换 + 裁切 + 模糊 + 透明，fn 在里面画（卡片本身的样子由调用方画） */
export function withPose(g: Ctx, pose: SkPoseX, b: Box, fn: () => void): void {
  if (pose.alpha <= 0.002) return
  g.save()
  g.globalAlpha *= pose.alpha
  const px = pose.pivot === 'left' ? b.x : b.x + b.w / 2
  const py = pose.pivot === 'top' ? b.y : pose.pivot === 'bottom' ? b.y + b.h : b.y + b.h / 2
  g.translate(px + pose.dx, py + pose.dy)
  if (pose.rot) g.rotate(pose.rot)
  g.scale(pose.sx, pose.sy)
  g.translate(-px, -py)
  if (pose.clip) {
    const k = pose.clip.k
    const pad = Math.min(b.w, b.h) * 0.08
    g.beginPath()
    if (pose.clip.kind === 'wipe') g.rect(b.x - pad, b.y - pad, (b.w + pad * 2) * k, b.h + pad * 2)
    else if (pose.clip.kind === 'unfold') g.rect(b.x - pad, b.y - pad, b.w + pad * 2, (b.h + pad * 2) * k)
    else if (pose.clip.kind === 'iris') g.arc(b.x + b.w / 2, b.y + b.h / 2, Math.hypot(b.w, b.h) * 0.56 * k, 0, Math.PI * 2)
    else if (pose.clip.kind === 'drawer') {
      g.rect(b.x - pad, b.y - pad, (b.w + pad * 2) * k, b.h + pad * 2)
      g.translate(-(1 - k) * b.w, 0)
    } else {
      const L = (b.w + b.h) * 1.1 * k
      g.moveTo(b.x - pad, b.y - pad)
      g.lineTo(b.x - pad + L, b.y - pad)
      g.lineTo(b.x - pad, b.y - pad + L)
      g.closePath()
    }
    g.clip()
  }
  if (pose.blur > 0.4) g.filter = `blur(${pose.blur.toFixed(1)}px)`
  fn()
  g.filter = 'none'
  g.restore()
}
/** 离场：0.2 秒缩小淡出 */
export function exitPose(k: number): SkPoseX {
  const e = easeInOut(clamp01(k))
  // 离场不缩放：往上移一点淡出
  return { ...P0, fill: 1, dash: false, alpha: 1 - e, dy: -e * 12 }
}
/** 卡片停住以后的轻微呼吸（idle 0 = 不动） */
export function idleOffset(t: number, i: number, S: number, idle: number): number {
  return Math.sin(t * 1.3 + i * 1.9) * S * 0.0016 * idle
}
export { rrPath }
