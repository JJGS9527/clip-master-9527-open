/**
 * 三维动效 风格21 舞台（fxEb7Arena.ts）每个分镜的其余呈现方式共用的小工具。
 *
 * 画法的基本件（画面窗、文字、logo、胶囊、玻璃卡、光标…）都在 fxEb7Arena.ts 里，它在加载时把这些件装进 K（installArenaKit），
 * 呈现方式文件（fxEb7ArenaV1/V2/V3.ts）只从这里拿 K，不反过来引 fxEb7Arena（不成环）。
 */
import type { ArenaKit, Box, Build, Cell } from './fxEb7Arena'
import type { Rgba } from './fxEb7ArenaGl'

export let K: ArenaKit = null as unknown as ArenaKit
export function installArenaKit(k: ArenaKit): void {
  K = k
}

/** 这一格出场的进度（移镜进来后淡入），d 是再晚几秒 */
export function enter(b: Build, t0: number, d = 0): number {
  const trans = K.clamp(K.wnum(b.v, 'transSec', 0.9), 0.3, 2.5)
  return K.easeOut(K.seg(b.t, t0 + trans * 0.3 + d, t0 + trans + 0.3 + d))
}

/** 一格一格走的步进：返回现在走到第几步（小数部分是这一步转到哪了，带回弹）。step / hold 用开场环的「每一步转动用时 / 停顿」 */
export function stepper(b: Build, t: number, start: number): number {
  const step = K.clamp(K.wnum(b.v, 'ringStep', 0.45), 0.15, 1.5)
  const hold = K.clamp(K.wnum(b.v, 'ringHold', 0.9), 0, 3)
  const over = K.clamp(K.wnum(b.v, 'ringOvershoot', 0.18), 0, 0.6)
  const lt = Math.max(0, t - start)
  const P = step + hold
  const idx = Math.floor(lt / P)
  const ph = lt - idx * P
  return idx + (ph < step ? K.backOut(ph / step, over * 9) : 1)
}

/** Canvas2D 画一张小图当贴图（图表、圆环、跑道…），按 key 缓存：key 里要带上会变的东西（进度量化后的值） */
const canvasCache = new Map<string, HTMLCanvasElement>()
export function canvasTex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void): { src: HTMLCanvasElement; key: string } {
  const k = `cv:${key}:${w}x${h}`
  let c = canvasCache.get(k)
  if (!c) {
    c = document.createElement('canvas')
    c.width = Math.max(2, Math.round(w))
    c.height = Math.max(2, Math.round(h))
    const g = c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D
    draw(g, c.width, c.height)
    if (canvasCache.size > 400) canvasCache.clear()
    canvasCache.set(k, c)
  }
  return { src: c, key: k }
}

/** 把一张 Canvas2D 图放到世界里的一块（不缓存到别的键上） */
export function drawCanvas(b: Build, bx: Box, key: string, px: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, o: { opacity?: number; order?: number; z?: number; rx?: number; ry?: number; rz?: number } = {}): void {
  const s = Math.max(0.5, Math.min(2, px))
  const { src, key: k } = canvasTex(key, bx.w * s, bx.h * s, draw)
  K.push(b, { kind: 'panel', x: bx.x, y: bx.y, w: bx.w, h: bx.h, src, key: k, fit: 'stretch', order: 20, ...o })
}

export type Device = 'phone' | 'tablet' | 'laptop' | 'monitor' | 'tv' | 'oldtv'
/**
 * 设备外框：屏幕区 screen（世界坐标）外面加一圈机身。返回机身那一块（排版用）。
 * 机身颜色用参数「设备外框颜色」；屏幕本身由调用方画（画面按比例放在 screen 里）。
 */
export function deviceFrame(b: Build, screen: Box, kind: Device, k: number, order = 11, o: { z?: number; rx?: number; ry?: number } = {}): Box {
  const L = b.look
  const body = K.rgba(K.wstr(b.v, 'deviceColor', '#1B1D22'))
  const S = L.S
  const m = kind === 'phone' ? Math.min(screen.w, screen.h) * 0.06 : kind === 'tablet' ? Math.min(screen.w, screen.h) * 0.05 : kind === 'oldtv' ? Math.min(screen.w, screen.h) * 0.12 : S * 0.012
  const r = kind === 'phone' ? Math.min(screen.w, screen.h) * 0.16 : kind === 'tablet' ? S * 0.03 : kind === 'oldtv' ? S * 0.05 : S * 0.012
  const extraB = kind === 'oldtv' ? screen.h * 0.16 : 0
  const bodyBox = { x: screen.x, y: screen.y - extraB / 2, w: screen.w + m * 2, h: screen.h + m * 2 + extraB }
  K.shadowOf(b, bodyBox.x, bodyBox.y, bodyBox.w, bodyBox.h, { radius: r, order, opacity: k, ...o })
  K.push(b, { kind: 'panel', x: bodyBox.x, y: bodyBox.y, w: bodyBox.w, h: bodyBox.h, fill: body, radius: r, opacity: k, order, ...o })
  if (kind === 'phone') K.push(b, { kind: 'panel', x: screen.x, y: screen.y + screen.h / 2 - m * 0.9, w: screen.w * 0.28, h: m * 0.9, fill: body, radius: m * 0.45, opacity: k, order: order + 2, ...o })
  if (kind === 'oldtv') {
    // 下面一条面板 + 两个旋钮
    for (const dx of [0.3, 0.42]) {
      const d = extraB * 0.55
      K.push(b, { kind: 'panel', x: bodyBox.x + bodyBox.w * dx, y: screen.y - screen.h / 2 - m * 0.4 - extraB / 2, w: d, h: d, fill: K.rgba(L.muted), radius: d / 2, opacity: k, order: order + 1, ...o })
    }
  }
  if (kind === 'laptop') {
    // 键盘底座：屏幕下面一条更宽的扁板
    K.push(b, { kind: 'panel', x: screen.x, y: bodyBox.y - bodyBox.h / 2 - S * 0.012, w: bodyBox.w * 1.16, h: S * 0.024, fill: body, radius: S * 0.012, opacity: k, order, ...o })
  }
  if (kind === 'monitor' || kind === 'tv') {
    // 支架
    const sh = kind === 'monitor' ? S * 0.05 : S * 0.02
    K.push(b, { kind: 'panel', x: screen.x, y: bodyBox.y - bodyBox.h / 2 - sh / 2, w: S * (kind === 'monitor' ? 0.03 : 0.012), h: sh, fill: body, opacity: k, order: order - 0.1, ...o })
    K.push(b, { kind: 'panel', x: screen.x, y: bodyBox.y - bodyBox.h / 2 - sh, w: bodyBox.w * (kind === 'monitor' ? 0.3 : 0.6), h: S * 0.012, fill: body, radius: S * 0.006, opacity: k, order: order - 0.1, ...o })
  }
  return bodyBox
}

/** 一块画面（素材位）按自己的比例放进 bx 里（不裁） */
export function fitMedia(b: Build, slot: string, bx: Box, o: Parameters<ArenaKit['media']>[3] = {}, fb = 9 / 16, ax = 0.5, ay = 0.5): Box {
  const f = K.fitIn(bx, K.arOf(b, slot, fb), ax, ay)
  K.media(b, slot, f, o)
  return f
}

/** 用时卡（总用时 / Token / 费用三行；进度条走完后数字一行行出来） */
export function statCard(b: Build, i: number, cb: Box, k: number, revealAt: number, o: { order?: number; fill?: Rgba } = {}): void {
  const L = b.look
  const m = b.models[i]
  if (!m) return
  const order = o.order ?? 20
  K.push(b, { kind: 'panel', x: cb.x, y: cb.y, w: cb.w, h: cb.h, fill: o.fill ?? K.rgba(L.soft), radius: L.S * 0.02, opacity: k, order })
  const rows: Array<[string, string]> = [
    ['总用时', m.time],
    ['Token', m.tokens],
    ['费用', m.cost]
  ]
  const pad = L.S * 0.022
  const fs = Math.min(L.S * 0.026, (cb.h / rows.length) * 0.5)
  rows.forEach(([label, value], r) => {
    const ry = cb.y + cb.h / 2 - (cb.h * (r + 0.5)) / rows.length
    const vk = K.easeOut(K.seg(b.t, revealAt + r * 0.15, revealAt + 0.35 + r * 0.15))
    const lw = K.text(b, label, { size: fs, weight: 700, color: L.ink }, cb.x - cb.w / 2 + pad, ry, 'lc', { opacity: k, order: order + 10 }).w
    K.text(b, vk > 0.5 ? value : '—', { size: fs, weight: 800, color: L.ink, maxW: Math.max(L.S * 0.04, cb.w - pad * 2 - lw - L.S * 0.014), shrink: true }, cb.x + cb.w / 2 - pad, ry, 'rc', { opacity: k * (vk > 0.5 ? vk : 1), order: order + 10 })
  })
}

/** 一条进度条（底 + 走过的那段），返回走到哪（0 – 1） */
export function bar(b: Build, x0: number, x1: number, y: number, p: number, k: number, o: { h?: number; color?: string; order?: number } = {}): void {
  const L = b.look
  const bh = o.h ?? Math.max(6, L.S * 0.014)
  K.push(b, { kind: 'panel', x: (x0 + x1) / 2, y, w: x1 - x0, h: bh, fill: K.rgba(L.soft), radius: bh / 2, opacity: k, order: o.order ?? 20 })
  if (p > 0) K.push(b, { kind: 'panel', x: x0 + ((x1 - x0) * p) / 2, y, w: (x1 - x0) * p, h: bh, fill: K.rgba(o.color ?? L.accent), radius: bh / 2, opacity: k, order: (o.order ?? 20) + 0.5 })
}

/** 胶片条：一条深色底 + 上下两排齿孔（齿孔随 offset 横移，像在走片） */
export function filmStrip(b: Build, bx: Box, k: number, offset = 0, order = 10, o: { vertical?: boolean } = {}): void {
  const L = b.look
  const col = K.rgba(K.wstr(b.v, 'filmColor', '#202228'))
  K.push(b, { kind: 'panel', x: bx.x, y: bx.y, w: bx.w, h: bx.h, fill: col, radius: L.S * 0.01, opacity: k, order })
  // 竖着走的胶片齿孔在左右两边，横着走的在上下两边
  const v = Boolean(o.vertical)
  const across = v ? bx.w : bx.h
  const along = v ? bx.h : bx.w
  const hole = Math.min(across * 0.06, L.S * 0.018)
  const gap = hole * 2.2
  const n = Math.ceil(along / gap) + 1
  const off = ((offset % gap) + gap) % gap
  for (const side of [1, -1]) {
    for (let j = 0; j < n; j += 1) {
      const a = -along / 2 + off + j * gap
      if (a < -along / 2 + hole || a > along / 2 - hole) continue
      const c = side * (across / 2 - hole * 1.1)
      K.push(b, { kind: 'panel', x: bx.x + (v ? c : a), y: bx.y + (v ? -a : c), w: v ? hole * 0.8 : hole * 1.1, h: v ? hole * 1.1 : hole * 0.8, fill: [0.92, 0.92, 0.9, 0.9], radius: hole * 0.2, opacity: k, order: order + 0.2 })
    }
  }
}

/** 画面比例坐标的点（u 0 左 – 1 右，v 0 上 – 1 下） */
export const P = (cell: Cell, b: Build, u: number, v: number): [number, number] => K.at(cell, b.look, u, v)
/** 画面比例坐标的一块 */
export const BX = (cell: Cell, b: Build, u0: number, v0: number, u1: number, v1: number): Box => K.box(cell, b.look, u0, v0, u1, v1)

/** 横屏 / 竖屏各一套比例坐标 */
export const LP = (b: Build, land: [number, number, number, number], port: [number, number, number, number]): [number, number, number, number] => (b.look.land ? land : port)

/** 把 from 之后加进清单的几块一起乘上透明度（整组淡入淡出） */
export function fadeFrom(b: Build, from: number, k: number): void {
  for (let i = from; i < b.q.length; i += 1) b.q[i].opacity = (b.q[i].opacity ?? 1) * k
  if (k <= 0.003) b.q.length = from
}
