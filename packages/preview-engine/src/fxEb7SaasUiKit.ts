/**
 * 三维动效 风格6 · 界面类零件共用的小工具：面板在画面里的框、3D 立正入场、输入框、列表行。
 */
import { EZ, al, c01, fillR, glass, ico, lerp, strokeR, tilted, tx, type Box, type Ctx, type Sx } from './fxEb7SaasKit'

/** 一块面板：按宽高比 ar（宽 / 高）塞进画面 fw × fh 那么大的地方，居中（cy 是中心高度比例） */
export function panelBox(sx: Sx, ar0: number, fw = 0.72, fh0 = 0.74, cy = 0.5): Box {
  // 竖屏：横着的面板改成竖一点（内容按框的高度排，更高的框能放下更多行），也允许占得更高
  const ar = sx.P && ar0 > 0.9 ? Math.max(0.72, Math.min(0.95, ar0 * 0.55)) : ar0
  const fh = sx.P ? Math.max(fh0, 0.72) : fh0
  const maxW = sx.w * (sx.P ? Math.min(0.92, fw + 0.2) : fw)
  const maxH = sx.h * fh
  let w = maxW
  let h = w / ar
  if (h > maxH) {
    h = maxH
    w = h * ar
  }
  return { x: (sx.w - w) / 2, y: sx.h * cy - h / 2, w, h }
}

/**
 * 面板 3D 立正入场：从后仰 rotX、缩小、往下的位置 expo-out 到正，之后轻轻浮动。
 * paint 在 (0,0)–(b.w,b.h) 里画（b 的左上角是原点）。
 */
export function standUp(sx: Sx, key: string, b: Box, at: number, paint: (c: Ctx) => void, o: { rot?: number; dur?: number; float?: number; from?: 'below' | 'front' } = {}): number {
  const k = EZ.out(c01((sx.T - at) / (o.dur ?? 1.2)))
  if (k <= 0.002) return 0
  const rot = (o.rot ?? 0.62) * (1 - k)
  const sc = lerp(o.from === 'front' ? 1.12 : 0.9, 1, k)
  const fl = (o.float ?? 1) * Math.sin(sx.t * 0.9) * sx.u * 0.3
  const cy = b.y + b.h / 2 + (1 - k) * sx.u * 6 + fl
  const c = sx.c
  c.save()
  c.globalAlpha *= c01(k * 1.6)
  tilted(sx, key, b.w, b.h, b.x + b.w / 2, cy, sc, rot, 0, paint)
  c.restore()
  return k
}

/** 输入框：placeholder / 已输入的字 / 焦点框 / 光标 */
export function input(sx: Sx, b: Box, o: { label?: string; value: string; typed: number; focus: number; placeholder?: string; icon?: string; a?: number }): void {
  const { c, pal, u, t } = sx
  const a = o.a ?? 1
  if (a <= 0.002) return
  c.save()
  c.globalAlpha *= a
  const r = Math.min(b.h * 0.28, u * 1.2)
  if (o.label) tx(c, o.label, b.x, b.y - u * 1.7, { size: u * 1.55, weight: 600, color: pal.fg2 })
  fillR(c, b.x, b.y, b.w, b.h, r, pal.dark ? 'rgba(255,255,255,0.04)' : '#ffffff')
  strokeR(c, b.x, b.y, b.w, b.h, r, o.focus > 0.01 ? al(pal.a1, 0.4 + 0.6 * o.focus) : pal.line, Math.max(1, u * 0.12))
  if (o.focus > 0.01) {
    c.save()
    c.globalAlpha *= o.focus * 0.35
    strokeR(c, b.x - u * 0.35, b.y - u * 0.35, b.w + u * 0.7, b.h + u * 0.7, r + u * 0.35, pal.a1, u * 0.35)
    c.restore()
  }
  let x = b.x + u * 1.3
  if (o.icon) {
    ico(c, o.icon, x + u * 0.9, b.y + b.h / 2, u * 1.9, pal.mute, { lw: 2 })
    x += u * 2.6
  }
  const chars = Array.from(o.value)
  const n = Math.round(chars.length * c01(o.typed))
  const shown = chars.slice(0, n).join('')
  const fs = Math.min(b.h * 0.42, u * 2)
  if (!shown && o.placeholder) tx(c, o.placeholder, x, b.y + b.h / 2, { size: fs, weight: 450, color: pal.mute, maxW: b.w - (x - b.x) - u })
  const w = tx(c, shown, x, b.y + b.h / 2, { size: fs, weight: 500, color: pal.fg, maxW: b.w - (x - b.x) - u })
  if (o.focus > 0.5 && Math.floor(t * 2.2) % 2 === 0) fillR(c, x + w + u * 0.2, b.y + b.h * 0.25, Math.max(1.5, u * 0.15), b.h * 0.5, 1, pal.a1)
  c.restore()
}

/** 面板（玻璃，带标题栏样式的一行）：直接画在当前坐标里 */
export function card(sx: Sx, b: Box, o: { a?: number; tint?: string; r?: number } = {}): void {
  glass(sx, b.x, b.y, b.w, b.h, o.r ?? Math.min(b.w, b.h) * 0.06, { a: o.a, tint: o.tint, strong: true })
}

/** 局部 Sx：零件在离屏层里画时，借用父 Sx 的时间 / 配色，只换画布 */
export function onCtx(sx: Sx, c: Ctx): Sx {
  return { ...sx, c }
}
