/**
 * 风格8「橙色章节卡」的卡片入场动画（O01–O22）：全部是位移、遮罩、透明的组合，没有任何放大 / 缩小。
 * 换段时两段都有的块原地平滑换位（不重新入场），新块按这里的动画进来，离开的块 0.2 秒往上淡出。
 */
import { clamp01, easeBack, easeInOut, easeOut, rrPath, type Box, type Ctx } from './orangeCardKit'

export type OcPose = { dx: number; dy: number; alpha: number; clip: null | ((g: Ctx, b: Box) => void); sweep: number; trace: number }
const P0: OcPose = { dx: 0, dy: 0, alpha: 1, clip: null, sweep: -1, trace: -1 }
type A = { id: string; name: string; sec: number; pose: (p: number, b: Box, S: number) => Partial<OcPose> }
const rect = (x: number, y: number, w: number, h: number) => (g: Ctx) => g.rect(x, y, w, h)
const D: A[] = [
  { id: 'o01', name: '遮罩上推（从底边往上露出）', sec: 0.5, pose: (p) => ({ clip: (g, b) => { const h = b.h * easeInOut(p) + 2; g.rect(b.x - 40, b.y + b.h - h, b.w + 80, h + 40) } }) },
  { id: 'o02', name: '遮罩下拉（从顶边往下露出）', sec: 0.5, pose: (p) => ({ clip: (g, b) => g.rect(b.x - 40, b.y - 40, b.w + 80, (b.h + 40) * easeInOut(p) + 2) }) },
  { id: 'o03', name: '左推入（带遮罩，从左边推进来）', sec: 0.5, pose: (p, b) => ({ dx: -(1 - easeOut(p)) * b.w * 0.35, clip: (g, bb) => g.rect(bb.x - 40, bb.y - 40, bb.w + 80, bb.h + 80), alpha: clamp01(p * 3) }) },
  { id: 'o04', name: '右推入', sec: 0.5, pose: (p, b) => ({ dx: (1 - easeOut(p)) * b.w * 0.35, alpha: clamp01(p * 3) }) },
  { id: 'o05', name: '淡入上移', sec: 0.5, pose: (p, _b, S) => ({ dy: (1 - easeOut(p)) * S * 0.04, alpha: easeOut(p) }) },
  { id: 'o06', name: '橙色色块先扫过，卡片在后面露出', sec: 0.7, pose: (p) => ({ sweep: p, clip: (g, b) => g.rect(b.x - 40, b.y - 40, (b.w + 80) * clamp01((p - 0.35) / 0.55), b.h + 80) }) },
  { id: 'o07', name: '橙线绕卡一圈，卡片随后淡入', sec: 0.8, pose: (p) => ({ trace: clamp01(p / 0.65), alpha: clamp01((p - 0.4) / 0.5) }) },
  { id: 'o08', name: '横向百叶窗', sec: 0.6, pose: (p) => ({ clip: (g, b) => { const n = 7, h = b.h / n; for (let i = 0; i < n; i += 1) { const k = clamp01(p * 1.6 - i * 0.09); g.rect(b.x - 40, b.y + i * h, b.w + 80, h * easeOut(k) + 0.5) } } }) },
  { id: 'o09', name: '竖向百叶窗', sec: 0.6, pose: (p) => ({ clip: (g, b) => { const n = 7, w = b.w / n; for (let i = 0; i < n; i += 1) { const k = clamp01(p * 1.6 - i * 0.09); g.rect(b.x + i * w, b.y - 40, w * easeOut(k) + 0.5, b.h + 80) } } }) },
  { id: 'o10', name: '拉链（上半从上、下半从下合拢）', sec: 0.55, pose: (p) => ({ clip: (g, b) => { const e = easeOut(p); g.rect(b.x - 40, b.y - 40, b.w + 80, 40 + (b.h / 2) * e + 1); g.rect(b.x - 40, b.y + b.h - (b.h / 2) * e - 1, b.w + 80, (b.h / 2) * e + 41) } }) },
  { id: 'o11', name: '中缝展开（从中线往两边打开）', sec: 0.55, pose: (p) => ({ clip: (g, b) => { const w = (b.w + 80) * easeInOut(p); g.rect(b.x + b.w / 2 - w / 2, b.y - 40, w, b.h + 80) } }) },
  { id: 'o12', name: '对角擦出（左上到右下）', sec: 0.6, pose: (p) => ({ clip: (g, b) => { const L = (b.w + b.h) * 1.1 * easeInOut(p); g.moveTo(b.x - 40, b.y - 40); g.lineTo(b.x - 40 + L, b.y - 40); g.lineTo(b.x - 40, b.y - 40 + L); g.closePath() } }) },
  { id: 'o13', name: '圆形遮罩打开（内容不缩放）', sec: 0.6, pose: (p) => ({ clip: (g, b) => g.arc(b.x + b.w / 2, b.y + b.h / 2, Math.hypot(b.w, b.h) * 0.56 * easeOut(p) + 1, 0, Math.PI * 2) }) },
  { id: 'o14', name: '从相邻卡片后面抽出（右边沿）', sec: 0.55, pose: (p, b) => ({ dx: (1 - easeOut(p)) * b.w * 0.7, clip: (g, bb) => g.rect(bb.x - 40, bb.y - 40, bb.w + 80, bb.h + 80) }) },
  { id: 'o15', name: '弹性上弹（冲过头再回位）', sec: 0.6, pose: (p, _b, S) => ({ dy: (1 - easeBack(p, 2)) * S * 0.07, alpha: clamp01(p * 3) }) },
  { id: 'o16', name: '侧滑回弹（从左冲过头）', sec: 0.6, pose: (p, b) => ({ dx: -(1 - easeBack(p, 2)) * b.w * 0.25, alpha: clamp01(p * 3) }) },
  { id: 'o17', name: '方格逐块拼出', sec: 0.7, pose: (p) => ({ clip: (g, b) => { const cols = 6, rows = 4; for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) { const k = clamp01(p * 2.2 - (r + c) * 0.12); if (k > 0) g.rect(b.x + (b.w * c) / cols, b.y + (b.h * r) / rows, (b.w / cols) * easeOut(k) + 0.5, b.h / rows + 0.5) } } }) },
  { id: 'o18', name: '纯淡入', sec: 0.45, pose: (p) => ({ alpha: easeInOut(p) }) },
  { id: 'o19', name: '从上方落下（轻轻落定）', sec: 0.6, pose: (p, _b, S) => { const e = p < 0.7 ? (p / 0.7) ** 2 : 1 - Math.sin(((p - 0.7) / 0.3) * Math.PI) * 0.06; return { dy: -(1 - e) * S * 0.12, alpha: clamp01(p * 3) } } },
  { id: 'o20', name: '扫描线（一条橙线往下扫，扫过的地方露出）', sec: 0.6, pose: (p) => ({ sweep: -2 - p, clip: (g, b) => g.rect(b.x - 40, b.y - 40, b.w + 80, 40 + b.h * easeInOut(p)) }) },
  { id: 'o21', name: '下滑入（从上往下推进来）', sec: 0.5, pose: (p, b) => ({ dy: -(1 - easeOut(p)) * b.h * 0.3, alpha: clamp01(p * 3) }) },
  { id: 'o22', name: '浅橙底卡先到，白卡随后滑上', sec: 0.7, pose: (p, _b, S) => ({ sweep: -10 - p, dy: (1 - easeOut(clamp01((p - 0.25) / 0.75))) * S * 0.03, alpha: clamp01((p - 0.25) * 3) }) }
]
export const OC_ANIMS: Array<[string, string]> = D.map((a) => [a.id, a.name])
const BY = new Map(D.map((a) => [a.id, a]))
export const ocAnimSec = (id: string): number => (BY.get(id) ?? D[0]!).sec
export function ocPose(id: string, p: number, b: Box, S: number): OcPose {
  if (p >= 1) return P0
  const a = BY.get(id) ?? D[0]!
  return { ...P0, ...a.pose(clamp01(p), b, S) }
}
/**
 * 按姿态画：位移 + 遮罩 + 透明；色块（O06）、扫描线（O20）、底卡（O22）、描边光（O07）这几样附加图形也在这里画。
 * accent / soft 是这一款的强调色和浅底，r 是卡片圆角。
 */
export function withOcPose(g: Ctx, pose: OcPose, b: Box, o: { accent: string; soft: string; r: number }, fn: () => void): void {
  if (pose.alpha <= 0.002 && pose.sweep < 0 && pose.trace < 0) return
  // 附加图形（画在卡片外层，不受透明影响）
  if (pose.sweep >= 0 && pose.sweep < 1) {
    const p = pose.sweep
    const x0 = b.x + b.w * easeInOut(clamp01((p - 0.35) / 0.6)),
      x1 = b.x + b.w * easeInOut(clamp01(p / 0.6))
    g.save()
    g.fillStyle = o.accent
    rrPath(g, { x: x0, y: b.y, w: Math.max(0, x1 - x0), h: b.h }, o.r)
    g.fill()
    g.restore()
  }
  if (pose.sweep <= -10) {
    const p = -pose.sweep - 10
    g.save()
    g.globalAlpha *= clamp01(p * 4) * (1 - clamp01((p - 0.7) / 0.3))
    g.fillStyle = o.soft
    rrPath(g, { x: b.x + 10, y: b.y + 10, w: b.w, h: b.h }, o.r)
    g.fill()
    g.restore()
  }
  if (pose.trace >= 0) {
    g.save()
    g.strokeStyle = o.accent
    g.lineWidth = Math.max(2, o.r * 0.14)
    g.globalAlpha *= 1 - clamp01((pose.trace - 0.85) / 0.15) * 0.0
    const per = 2 * (b.w + b.h)
    g.setLineDash([per * pose.trace, per])
    rrPath(g, b, o.r)
    g.stroke()
    g.restore()
  }
  g.save()
  g.globalAlpha *= pose.alpha
  g.translate(pose.dx, pose.dy)
  if (pose.clip) {
    g.beginPath()
    pose.clip(g, b)
    g.clip()
  }
  fn()
  g.restore()
  if (pose.sweep <= -2 && pose.sweep > -3) {
    const p = -pose.sweep - 2
    const y = b.y + b.h * easeInOut(p)
    g.save()
    g.fillStyle = o.accent
    g.fillRect(b.x, y - 2, b.w, 4)
    g.restore()
  }
}
export function ocExit(k: number): OcPose {
  const e = easeInOut(clamp01(k))
  return { ...P0, alpha: 1 - e, dy: -e * 14 }
}
export function ocIdle(t: number, i: number, S: number, idle: number): number {
  return Math.sin(t * 1.2 + i * 1.7) * S * 0.0014 * idle
}
export { rect }
