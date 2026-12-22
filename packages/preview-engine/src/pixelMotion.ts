/**
 * 像素卡片的入场动画（a01–a22）、出场（按风格五种）、停稳后的阶梯浮动。
 * 全部用位移、遮罩、像素溶解、格子擦除这一类做法；a11「阶梯弹出」和 a15「翻牌」带缩放，只在 plan 点名时用，风格默认不用。
 */
import { clamp01, ditherClip, easeOut, hash, lerp, snap, stepped, type Box, type Ctx } from './pixelKit'

export const PX_ANIMS: Array<[string, string]> = [
  ['a01', '右侧阶梯滑入'],
  ['a02', '左侧阶梯滑入'],
  ['a03', '从上落下'],
  ['a04', '从下升起'],
  ['a05', '像素溶解'],
  ['a06', '方块列擦除'],
  ['a07', '百叶窗'],
  ['a08', '棋盘格展开'],
  ['a09', '按格行从上显现'],
  ['a10', '闪烁出现'],
  ['a11', '阶梯弹出（带缩放）'],
  ['a12', '对角格子扫入'],
  ['a13', '中心向外展开'],
  ['a14', '弹跳落下'],
  ['a15', '翻牌（横向翻转）'],
  ['a16', '方形光圈'],
  ['a17', '一圈一圈格子'],
  ['a18', '抖动定格'],
  ['a19', '横线拉开'],
  ['a20', '两扇门合上'],
  ['a21', '跳格移入'],
  ['a22', '扫描线显现']
]
export const PX_ANIM_IDS = PX_ANIMS.map(([id]) => id)
/** 每种动画走完的秒数 */
export const pxAnimSec = (id: string): number => (id === 'a14' || id === 'a21' ? 0.6 : id === 'a10' ? 0.45 : id === 'a05' || id === 'a08' || id === 'a17' ? 0.5 : 0.42)

export type PxPose = { dx: number; dy: number; alpha: number; sx: number; sy: number; clip?: (g: Ctx, b: Box) => void; split?: number; scan?: number }
const NONE: PxPose = { dx: 0, dy: 0, alpha: 1, sx: 1, sy: 1 }

function cellsClip(b: Box, cell: number, keep: (i: number, j: number, cols: number, rows: number) => boolean): (g: Ctx) => void {
  return (g) => {
    g.beginPath()
    const cols = Math.ceil(b.w / cell),
      rows = Math.ceil(b.h / cell)
    for (let j = 0; j < rows; j += 1) for (let i = 0; i < cols; i += 1) if (keep(i, j, cols, rows)) g.rect(b.x + i * cell, b.y + j * cell, cell + 0.5, cell + 0.5)
    g.clip()
  }
}
const bounce = (t: number): number => {
  const k = clamp01(t)
  if (k < 1 / 2.75) return 7.5625 * k * k
  if (k < 2 / 2.75) return 7.5625 * (k - 1.5 / 2.75) ** 2 + 0.75
  if (k < 2.5 / 2.75) return 7.5625 * (k - 2.25 / 2.75) ** 2 + 0.9375
  return 7.5625 * (k - 2.625 / 2.75) ** 2 + 0.984375
}

/** 入场动画在进度 t（0–1）时的样子；p = 一格多大 */
export function pxPose(id: string, t: number, b: Box, p: number): PxPose {
  if (t >= 1) return NONE
  const k = clamp01(t)
  if (k <= 0) return { ...NONE, alpha: 0 }
  const e = stepped(easeOut(k), 6)
  const cell = p * 3
  switch (id) {
    case 'a01':
      return { ...NONE, dx: snap((1 - e) * Math.min(b.w * 0.4, p * 40), p), alpha: Math.min(1, k * 3) }
    case 'a02':
      return { ...NONE, dx: -snap((1 - e) * Math.min(b.w * 0.4, p * 40), p), alpha: Math.min(1, k * 3) }
    case 'a03':
      return { ...NONE, dy: -snap((1 - e) * Math.min(b.h * 0.5, p * 30), p), alpha: Math.min(1, k * 3) }
    case 'a04':
      return { ...NONE, dy: snap((1 - e) * Math.min(b.h * 0.5, p * 30), p), alpha: Math.min(1, k * 3) }
    case 'a05':
      return { ...NONE, clip: (g, bb) => ditherClip(g, bb, cell, k * 1.02, 11) }
    case 'a06': {
      const w = snap(b.w * stepped(k, 10), cell)
      return { ...NONE, clip: (g, bb) => (g.beginPath(), g.rect(bb.x, bb.y, w, bb.h), g.clip()) }
    }
    case 'a07': {
      const n = 6
      return {
        ...NONE,
        clip: (g, bb) => {
          g.beginPath()
          const sh = bb.h / n
          for (let i = 0; i < n; i += 1) g.rect(bb.x, bb.y + i * sh, bb.w, snap(sh * stepped(k, 5), p) + 0.5)
          g.clip()
        }
      }
    }
    case 'a08':
      return { ...NONE, clip: (g, bb) => cellsClip(bb, cell * 2, (i, j) => ((i + j) % 2 === 0 ? k > 0.05 : k > 0.5))(g) }
    case 'a09':
      return { ...NONE, clip: (g, bb) => cellsClip(bb, cell * 2, (_i, j, _c, rows) => j / rows < stepped(k, 8))(g) }
    case 'a10':
      return { ...NONE, alpha: k > 0.75 ? 1 : Math.floor(k * 9) % 2 === 0 ? 1 : 0 }
    case 'a11': {
      const s = lerp(0.7, 1, stepped(k, 4))
      return { ...NONE, sx: s, sy: s, alpha: Math.min(1, k * 3) }
    }
    case 'a12':
      return { ...NONE, clip: (g, bb) => cellsClip(bb, cell * 2, (i, j, c, r) => (i + j) / (c + r - 1) < stepped(k, 10))(g) }
    case 'a13': {
      const w = b.w * stepped(k, 8),
        h = b.h * Math.min(1, stepped(k, 8) * 1.4)
      return { ...NONE, clip: (g, bb) => (g.beginPath(), g.rect(bb.x + (bb.w - w) / 2, bb.y + (bb.h - h) / 2, w, h), g.clip()) }
    }
    case 'a14':
      return { ...NONE, dy: -snap((1 - bounce(k)) * Math.min(b.h * 0.6, p * 40), p), alpha: Math.min(1, k * 4) }
    case 'a15': {
      const s = Math.max(0.04, stepped(Math.sin((k * Math.PI) / 2), 5))
      return { ...NONE, sx: s }
    }
    case 'a16': {
      const d = Math.max(b.w, b.h) * stepped(k, 8)
      return { ...NONE, clip: (g, bb) => (g.beginPath(), g.rect(bb.x + bb.w / 2 - d / 2, bb.y + bb.h / 2 - d / 2, d, d), g.clip()) }
    }
    case 'a17':
      return {
        ...NONE,
        clip: (g, bb) =>
          cellsClip(bb, cell * 2, (i, j, c, r) => {
            const d = Math.max(Math.abs(i - (c - 1) / 2) / Math.max(1, c / 2), Math.abs(j - (r - 1) / 2) / Math.max(1, r / 2))
            return d < stepped(k, 7) * 1.05
          })(g)
      }
    case 'a18': {
      const amp = (1 - k) * p * 3
      return { ...NONE, dx: snap(Math.sin(k * 46) * amp, p), dy: snap(Math.cos(k * 39) * amp * 0.5, p), alpha: Math.min(1, k * 4) }
    }
    case 'a19': {
      const h = b.h * stepped(k, 8)
      return { ...NONE, clip: (g, bb) => (g.beginPath(), g.rect(bb.x, bb.y + (bb.h - h) / 2, bb.w, h), g.clip()) }
    }
    case 'a20':
      return { ...NONE, split: snap((1 - e) * b.w * 0.5, p), alpha: Math.min(1, k * 3) }
    case 'a21': {
      const hop = Math.floor(k * 4)
      const f = k * 4 - hop
      return { ...NONE, dx: snap((1 - Math.min(4, hop + (f > 0.6 ? 1 : 0)) / 4) * Math.min(b.w * 0.3, p * 36), p), dy: -snap(Math.sin(f * Math.PI) * p * 3, p), alpha: Math.min(1, k * 4) }
    }
    case 'a22': {
      const y = stepped(k, 24)
      return { ...NONE, scan: y, clip: (g, bb) => (g.beginPath(), g.rect(bb.x, bb.y, bb.w, bb.h * y), g.clip()) }
    }
  }
  return { ...NONE, alpha: k }
}

/** 出场：k = 0 → 1（走完） */
export function pxExitPose(kind: string, k0: number, b: Box, p: number): PxPose {
  const k = clamp01(k0)
  if (k <= 0) return NONE
  if (k >= 1) return { ...NONE, alpha: 0 }
  switch (kind) {
    case 'blocks':
      return { ...NONE, clip: (g, bb) => ditherClip(g, bb, p * 4, 1 - k, 29) }
    case 'slide':
      return { ...NONE, dx: snap(k * p * 30, p), alpha: 1 - k }
    case 'blink':
      return { ...NONE, alpha: k > 0.7 ? 0 : Math.floor(k * 10) % 2 === 0 ? 1 : 0.15 }
    case 'fold': {
      const h = b.h * stepped(1 - k, 6)
      return { ...NONE, clip: (g, bb) => (g.beginPath(), g.rect(bb.x, bb.y + (bb.h - h) / 2, bb.w, h), g.clip()) }
    }
    case 'drop':
      return { ...NONE, dy: snap(k * k * p * 40, p), alpha: 1 - k }
  }
  return { ...NONE, alpha: 1 - k }
}

/** 停稳后的阶梯浮动（amp 格，period 秒，0 = 不动） */
export function pxIdle(t: number, i: number, p: number, amp: number, period: number): number {
  if (amp <= 0 || period <= 0) return 0
  const v = Math.sin((t * Math.PI * 2) / period + i * 1.7 + hash(i) * 2)
  return Math.round(v * amp) * p
}

/** 按动画画一块：先位移 / 缩放 / 遮罩，再画内容；split = 两扇门，scan = 扫描线位置 */
export function withPxPose(g: Ctx, pose: PxPose, b: Box, draw: () => void, scanColor = 'rgba(255,255,255,0.85)'): void {
  if (pose.alpha <= 0.001) return
  g.save()
  g.globalAlpha *= pose.alpha
  g.translate(pose.dx, pose.dy)
  if (pose.sx !== 1 || pose.sy !== 1) {
    const cx = b.x + b.w / 2,
      cy = b.y + b.h / 2
    g.translate(cx, cy)
    g.scale(pose.sx, pose.sy)
    g.translate(-cx, -cy)
  }
  if (pose.split !== undefined && pose.split > 0) {
    for (const side of [-1, 1]) {
      g.save()
      g.translate(side * pose.split, 0)
      g.beginPath()
      g.rect(side < 0 ? b.x - 4 : b.x + b.w / 2, b.y - 8, b.w / 2 + 4, b.h + 16)
      g.clip()
      draw()
      g.restore()
    }
    g.restore()
    return
  }
  if (pose.clip) {
    // 投影和描边会出 1–2 格：遮罩往外放一点
    const m = 12
    pose.clip(g, { x: b.x - m, y: b.y - m, w: b.w + m * 2, h: b.h + m * 2 })
  }
  draw()
  g.restore()
  if (pose.scan !== undefined && pose.scan < 1) {
    g.save()
    g.fillStyle = scanColor
    g.fillRect(b.x - 4, b.y + b.h * pose.scan - 3, b.w + 8, 4)
    g.restore()
  }
}
