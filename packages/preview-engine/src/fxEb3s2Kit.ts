/**
 * 「多层版式」第二种剪辑风格（跟头摇晃 + 人下方叠加）的元件车间 —— 共用画法。
 *
 * 风格 2 的主画面一直是整屏口播：画面跟着头自然地晃（fx-eb3-sway），讲到重点推近、讲完缩回；
 * 素材、重点、并列词、数字、对比……都叠在人头下方那块「叠加区」里，反应贴和批注贴在人头旁边。
 * 所有元件用同一套笔（强调色、3D 字、卡片、手绘小件沿用风格 1 的 fxEb3s1Kit），换哪个元件都还是同一个风格：
 * - 叠加区：竖屏在人头下方（上沿不高过肩膀、下沿给字幕留位），横屏在人的一侧；也可以放到人的一侧 / 头顶上方 / 字幕上方；
 * - 卡片：白卡（默认）/ 深灰便签 / 玻璃 / 便利贴 / 描边卡，带柔和投影，像贴在画面上的一层；
 * - 动画：弹出回弹、逐个出现、讲到第几个就亮第几个，结尾整块缩一点淡出。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */
import { numParam as wnum, strParam as wstr, type MotionParamDef, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import { R, Sel, clamp, clamp01, lerp, sec, setFont, type Box, type Ctx, type FxItem } from './fxWgKit'
import { S1_ACCENTS, S1_CARDS, TAU, eBack, eOut, type Accent } from './fxEb3s1Kit'

export { TAU }

// ── 共用参数 ──────────────────────────────────────────────────────────

export const S2_PLACES: Array<[string, string]> = [
  ['below', '人头下方（默认：竖屏在胸前，横屏自动放到人空着的那一侧）'],
  ['side', '人的一侧（空着的那边，竖屏是窄长一条）'],
  ['top', '画面上方（头顶上面一条）'],
  ['low', '画面下方（字幕上面一条）']
]

export const P2_ACCENT = (): MotionParamDef => Sel('accent', '强调色（一条片子只用一种）', 'look', 'blue', S1_ACCENTS)
export const P2_CARD = (def = 'light'): MotionParamDef => Sel('card', '卡片样式', 'look', def, S1_CARDS)
export const P2_IN = (def = 0.45): MotionParamDef => sec(R('inSec', '入场时长', 'anim', 0, 2, 0.01, def))
export const P2_OUT = (def = 0.25): MotionParamDef => sec(R('outSec', '结尾退场（缩一点淡出；0 = 硬切）', 'anim', 0, 1.5, 0.01, def))

/** 叠加区的位置参数（每个叠加区元件都有） */
export const P2_ZONE = (h = 0.24): MotionParamDef[] => [
  Sel('place', '放哪', 'transform', 'below', S2_PLACES),
  R('dockH', '叠加区高度（竖屏，占画面高）', 'transform', 0.1, 0.5, 0.005, h),
  R('dockW', '叠加区宽度（横屏 / 放一侧时，占画面宽）', 'transform', 0.2, 0.6, 0.005, 0.36),
  R('shift', '上下微调（往下为正）', 'transform', -0.2, 0.2, 0.005, 0)
]

// ── 叠加区 ────────────────────────────────────────────────────────────

/** 字幕带的上沿（风格 2 字幕放在 0.86–0.9，叠加区不许压到它） */
export const S2_SUB_TOP = 0.82

/**
 * 叠加区放在哪（work 坐标）。
 * - below：竖屏人头下方（上沿 = 下巴往下 0.15 个脸高、不高于 0.3H，下沿不过字幕带）；横屏放到人空着的那一侧；
 * - side：人空着的那一侧，竖屏是窄长一条（和头顶齐平往下）；
 * - top：头顶上面一条（脸太靠上时收矮）；
 * - low：贴着字幕带上沿的一条。
 */
export function dockBox(W: number, H: number, face: Box, land: boolean, v: MotionValues): Box {
  const place = wstr(v, 'place', 'below')
  const shift = clamp(wnum(v, 'shift', 0), -0.2, 0.2) * H
  const dockH = clamp(wnum(v, 'dockH', 0.24), 0.08, 0.6) * H
  const fcx = face.x + face.w / 2
  const floor = H * S2_SUB_TOP
  if (land || place === 'side') {
    const zw = clamp(wnum(v, 'dockW', 0.36), 0.15, 0.7) * W * (land ? 1 : 0.95)
    const right = fcx < W / 2
    const gap = face.w * (land ? 0.75 : 0.35)
    const x = right ? clamp(face.x + face.w + gap, W * 0.04, W * 0.96 - zw) : clamp(face.x - gap - zw, W * 0.04, W * 0.96 - zw)
    if (land) return { x, y: H * 0.2 + shift, w: zw, h: H * 0.56 }
    const zh = Math.min(H * 0.4, floor - face.y)
    return { x, y: clamp(face.y + shift, H * 0.08, floor - zh), w: zw, h: zh }
  }
  if (place === 'top') {
    const room = Math.max(H * 0.1, face.y - face.h * 0.25 - H * 0.04)
    const zh = Math.min(dockH, room)
    return { x: W * 0.07, y: clamp(H * 0.04 + shift, 0, H * 0.5), w: W * 0.86, h: zh }
  }
  if (place === 'low') {
    const zh = Math.min(dockH, H * 0.3)
    return { x: W * 0.07, y: clamp(floor - zh + shift, H * 0.3, floor - zh * 0.5), w: W * 0.86, h: zh }
  }
  const chin = face.y + face.h * 1.15
  const top = Math.max(H * 0.3, chin) + shift
  // 近景（脸大、下巴低）时下巴到字幕带只剩一点：叠加区至少 0.2H，贴着字幕带往上长，宁可压到一点下巴
  const zh = clamp(Math.min(dockH, floor - top), Math.min(dockH, H * 0.2), H * 0.5)
  return { x: W * 0.07, y: clamp(top, H * 0.22, floor - zh), w: W * 0.86, h: zh }
}

// ── 生命周期：入场 / 结尾退场 ───────────────────────────────────────────

export type Life = { t: number; dur: number; inSec: number; fade: number; outScale: number }

export function lifeOf(item: FxItem, v: MotionValues, t: number, inDef = 0.45): Life {
  const dur = Math.max(0.3, item.duration ?? 4)
  const inSec = Math.max(0.12, clamp(wnum(v, 'inSec', inDef), 0, 2))
  const outSec = clamp(wnum(v, 'outSec', 0.25), 0, 1.5)
  const q = outSec > 0.01 ? clamp01((dur - t) / outSec) : 1
  return { t, dur, inSec, fade: q, outScale: lerp(0.9, 1, eOut(q)) }
}

/** 退场：整块绕 (cx, cy) 缩一点淡出 */
export function withLife(ctx: Ctx, cx: number, cy: number, life: Life, fn: () => void): void {
  if (life.fade <= 0.001) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha *= life.fade
  if (life.outScale < 0.999) {
    ctx.translate(cx, cy)
    ctx.scale(life.outScale, life.outScale)
    ctx.translate(-cx, -cy)
  }
  fn()
  ctx.restore()
}

/** 绕 (cx, cy) 缩放后执行（弹出动画用） */
export function scaled(ctx: Ctx, cx: number, cy: number, s: number, fn: () => void): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(s, s)
  ctx.translate(-cx, -cy)
  fn()
  ctx.restore()
}

/** 绕 (cx, cy) 旋转 + 缩放 */
export function posed(ctx: Ctx, cx: number, cy: number, rot: number, s: number, fn: () => void): void {
  ctx.save()
  ctx.translate(cx, cy)
  if (rot) ctx.rotate(rot)
  if (s !== 1) ctx.scale(s, s)
  ctx.translate(-cx, -cy)
  fn()
  ctx.restore()
}

/** 弹出系数：从 at 秒开始、inSec 秒回弹到 1（之前 0） */
export const popK = (t: number, at: number, inSec: number, over = 1.4): number => (t < at ? 0 : eBack((t - at) / Math.max(0.05, inSec), over))

/** 讲到第几个的时间点（相对效果条）：times → 素材在轨道上的起点（__materialAt）→ 平均分 / 隔 gap 依次 */
export function cuesOf(v: MotionValues, n: number, dur: number, gap?: number): number[] {
  const parse = (raw: string): number[] => raw.split(',').map((s) => (s.trim() ? parseFloat(s.trim()) : NaN))
  const own = parse(wstr(v, 'times', ''))
  const mat = parse(wstr(v, '__materialAt', ''))
  const out: number[] = []
  for (let i = 0; i < n; i += 1) {
    const fallback = gap !== undefined ? i * gap : (i * Math.max(0.5, dur)) / Math.max(1, n)
    const at = Number.isFinite(own[i]) ? own[i] : Number.isFinite(mat[i]) ? mat[i] : fallback
    out.push(Math.max(i ? out[i - 1] : 0, Math.max(0, Math.min(at, dur))))
  }
  return out
}

/** 现在讲到第几个 */
export function cueAt(cues: number[], t: number): number {
  let c = 0
  for (let i = 1; i < cues.length; i += 1) if (t >= cues[i]) c = i
  return c
}

// ── 小件 ──────────────────────────────────────────────────────────────

/** 字号：按最长那行缩到 maxW 放得下 */
export function fitFont(ctx: Ctx, text: string, size: number, maxW: number, family = 'sans', weight = 900): number {
  setFont(ctx, size, { family, weight })
  const w = ctx.measureText(text).width
  return w > maxW ? (size * maxW) / Math.max(1, w) : size
}

/** 强调色渐变填充 */
export function accFill(ctx: Ctx, acc: Accent, y0: number, y1: number): CanvasGradient {
  const g = ctx.createLinearGradient(0, y0, 0, y1)
  g.addColorStop(0, acc.hi)
  g.addColorStop(1, acc.lo)
  return g
}

/** 胶囊（强调色 / 白 / 深色），返回宽 */
export function pill(ctx: Ctx, text: string, cx: number, cy: number, size: number, look: 'accent' | 'light' | 'dark', acc: Accent, family = 'sans'): number {
  setFont(ctx, size, { family, weight: 900 })
  const w = ctx.measureText(text).width + size * 1.3
  const h = size * 1.7
  ctx.save()
  ctx.shadowColor = 'rgba(20,20,40,0.22)'
  ctx.shadowBlur = size * 0.5
  ctx.shadowOffsetY = size * 0.12
  ctx.fillStyle = look === 'accent' ? accFill(ctx, acc, cy - h / 2, cy + h / 2) : look === 'dark' ? 'rgba(22,24,32,0.9)' : '#ffffff'
  ctx.fill(rrPath(cx - w / 2, cy - h / 2, w, h, h / 2))
  ctx.restore()
  ctx.fillStyle = look === 'light' ? '#12131a' : '#ffffff'
  setFont(ctx, size, { family, weight: 900 })
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, cx, cy + size * 0.04)
  return w
}

/** 速度线（从中心向外放射，冲击感） */
export function speedLines(ctx: Ctx, cx: number, cy: number, r0: number, r1: number, n: number, seed: number, color: string, width: number): void {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineCap = 'round'
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * TAU + Math.sin(seed + i * 12.9898) * 0.08
    const len = 0.6 + 0.4 * Math.abs(Math.sin(seed * 1.7 + i * 78.233))
    ctx.lineWidth = width * (0.5 + Math.abs(Math.sin(i * 3.1 + seed)))
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0)
    ctx.lineTo(cx + Math.cos(a) * lerp(r0, r1, len), cy + Math.sin(a) * lerp(r0, r1, len))
    ctx.stroke()
  }
  ctx.restore()
}

/** 鼠标箭头（片尾点关注用） */
export function cursor(ctx: Ctx, x: number, y: number, size: number, press: number): void {
  ctx.save()
  ctx.translate(x, y)
  const s = size * (1 - press * 0.12)
  ctx.scale(s / 24, s / 24)
  const p = new Path2D('M0 0 L0 19 L5 14.5 L8.5 22 L11.5 20.6 L8 13.4 L14.5 13.4 Z')
  ctx.shadowColor = 'rgba(0,0,0,0.35)'
  ctx.shadowBlur = 4
  ctx.shadowOffsetY = 1.5
  ctx.fillStyle = '#ffffff'
  ctx.fill(p)
  ctx.shadowColor = 'transparent'
  ctx.strokeStyle = '#111111'
  ctx.lineWidth = 1.6
  ctx.stroke(p)
  ctx.restore()
}

/** 画面整体放大绘制（推近）：以 (fx, fy) 为中心放大 z 倍，但画面始终铺满画布 */
export function drawZoomed(ctx: Ctx, snap: HTMLCanvasElement, W: number, H: number, z: number, fx: number, fy: number, dx = 0, dy = 0): { ox: number; oy: number } {
  const ox = clamp(fx - fx * z, W - W * z, 0)
  const oy = clamp(fy - fy * z, H - H * z, 0)
  ctx.drawImage(snap, ox + dx, oy + dy, W * z, H * z)
  return { ox, oy }
}

/** 一段圆角渐变「玻璃」底（深色半透明，叠在画面上不挡太多） */
export function glassDark(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.3)'
  ctx.shadowBlur = Math.min(w, h) * 0.12
  ctx.shadowOffsetY = Math.min(w, h) * 0.04
  ctx.fillStyle = 'rgba(16,18,26,0.72)'
  ctx.fill(rrPath(x, y, w, h, r))
  ctx.restore()
  ctx.save()
  ctx.strokeStyle = 'rgba(255,255,255,0.18)'
  ctx.lineWidth = Math.max(1.2, Math.min(w, h) * 0.01)
  ctx.stroke(rrPath(x, y, w, h, r))
  ctx.restore()
}
