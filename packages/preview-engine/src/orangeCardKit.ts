/**
 * 律动图文 风格8「橙色章节卡」的画法工具：橙色系配色、纯色纸面、干净白卡（圆角 + 很淡的投影，没有描边、没有手绘线）、
 * 标签胶囊、对勾、编号徽章、矢量小图标。外观照参考图：浅灰底、白色圆角卡、粗黑标题第二行上强调色、DONE / NOW 清单。
 * 文字排版工具（字号适配、折行、富文本）沿用 sketchCardKit.ts。
 */
import { clamp01, easeOut, fitSize, mix, plain, prog, rgba, richLine, rrPath, setFont, wrapText, type Box, type Ctx } from './sketchCardKit'
export { clamp, clamp01, easeBack, easeInOut, easeOut, fitSize, inset, lerp, lerpBox, mix, plain, prog, rgba, richLine, rnd, rrPath, setFont, typed, wrapText } from './sketchCardKit'
export type { Box, Ctx, Src, HostPaint } from './sketchCardKit'

export type OcTheme = { key: string; paper: string; paper2: string; card: string; panel: string; ink: string; ink2: string; mute: string; accent: string; soft: string; deep: string; ok: string; no: string; paperKind: string }
/** 橙色系配色：主色 / 浅底 / 深色（深色给数字和图表的第二色） */
export const OC_PALETTES: Array<[string, string, string, string, string]> = [
  ['orange', '活力橙（默认）', '#F26A1B', '#FFEBDD', '#B9470B'],
  ['tangerine', '橘子橙', '#FF8A2A', '#FFF0E0', '#C25E0C'],
  ['amber', '琥珀橙', '#E8960E', '#FDF1D9', '#A9660A'],
  ['coral', '珊瑚橙', '#EE5A36', '#FDE6DE', '#B23A1D'],
  ['burnt', '焦糖橙', '#C9561C', '#F8E4D6', '#8E3A11'],
  ['peach', '蜜桃橙', '#F2875E', '#FDEDE5', '#B85A37']
]
export const OC_PAPERS: Array<[string, string]> = [
  ['mist', '浅灰（默认）'],
  ['warm', '暖灰'],
  ['white', '纯白'],
  ['cool', '冷灰'],
  ['cream', '奶油'],
  ['dot', '浅灰点阵']
]
const PAPER: Record<string, [string, string]> = { mist: ['#EDEDEF', '#E2E2E6'], warm: ['#F1EEEA', '#E6E1DA'], white: ['#F8F8F9', '#EDEDF0'], cool: ['#E9ECF0', '#DCE1E8'], cream: ['#F6F1E8', '#ECE4D6'], dot: ['#EDEDEF', '#D6D6DC'] }
export function ocTheme(pal: string, paper: string, over: { accent?: string; ink?: string; card?: string } = {}): OcTheme {
  const p = OC_PALETTES.find((x) => x[0] === pal) ?? OC_PALETTES[0]!
  const bg = PAPER[paper] ?? PAPER.mist!
  const hex = (c?: string): boolean => /^#[0-9a-f]{6}$/i.test(c ?? '')
  const accent = hex(over.accent) ? over.accent! : p[2]
  return {
    key: p[0],
    paper: bg[0],
    paper2: bg[1],
    card: hex(over.card) ? over.card! : '#FFFFFF',
    panel: '#F5F5F7',
    ink: hex(over.ink) ? over.ink! : '#141416',
    ink2: '#55555E',
    mute: '#A2A2AB',
    accent,
    soft: accent === p[2] ? p[3] : mix(accent, '#FFFFFF', 0.86),
    deep: accent === p[2] ? p[4] : mix(accent, '#000000', 0.3),
    ok: '#2B7A4B',
    no: '#D2452F',
    paperKind: PAPER[paper] ? paper : 'mist'
  }
}

export const OC_FONTS: Array<[string, string, string]> = [
  ['sans', '思源黑体（默认）', '"Noto Sans SC", "Source Han Sans SC", sans-serif'],
  ['serif', '思源宋体', '"Noto Serif SC", "Source Han Serif SC", serif'],
  ['douyin', '抖音美好体', '"Douyin Sans", "Noto Sans SC", sans-serif'],
  ['kuaile', '站酷快乐体', '"ZCOOL KuaiLe", "Noto Sans SC", sans-serif']
]
export const OC_SANS = OC_FONTS[0]![2]
export const OC_MONO = '"JetBrains Mono", "Noto Sans SC", monospace'
export const ocFontOf = (k: string): string => (OC_FONTS.find((f) => f[0] === k) ?? OC_FONTS[0]!)[2]

export function ocPaper(g: Ctx, W: number, H: number, th: OcTheme): void {
  const S = Math.min(W, H)
  g.save()
  g.fillStyle = th.paper
  g.fillRect(0, 0, W, H)
  if (th.paperKind === 'dot') {
    g.fillStyle = th.paper2
    const step = S * 0.032
    for (let y = step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) g.fillRect(x, y, S * 0.0024, S * 0.0024)
  }
  g.restore()
}

export type OcCardLook = { r: number; shadow: number; fill?: string; alpha?: number; edge?: number }
/** 干净白卡：圆角、很淡的投影；edge > 0 时画一条极细的浅灰边（默认 0，和参考图一样没有边） */
export function ocCard(g: Ctx, b: Box, th: OcTheme, o: OcCardLook): void {
  if (b.w < 2 || b.h < 2) return
  g.save()
  g.globalAlpha *= o.alpha ?? 1
  if (o.shadow > 0) {
    g.shadowColor = `rgba(20,20,40,${0.07 * o.shadow})`
    g.shadowBlur = Math.max(6, o.r * 1.4)
    g.shadowOffsetY = Math.max(1, o.r * 0.22)
  }
  g.fillStyle = o.fill ?? th.card
  rrPath(g, b, o.r)
  g.fill()
  g.shadowColor = 'transparent'
  if ((o.edge ?? 0) > 0) {
    g.strokeStyle = rgba('#000000', 0.08 * (o.edge ?? 0))
    g.lineWidth = Math.max(1, o.r * 0.05)
    rrPath(g, b, o.r)
    g.stroke()
  }
  g.restore()
}
/** 卡里的浅灰小卡（参考图主卡里那张） */
export function ocPanel(g: Ctx, b: Box, th: OcTheme, r: number, alpha = 1): void {
  g.save()
  g.globalAlpha *= alpha
  g.fillStyle = th.panel
  rrPath(g, b, r)
  g.fill()
  g.restore()
}
/** 标签胶囊：浅橙底、橙色粗字（参考图「风格 · 纸片立体书」） */
export function ocPill(g: Ctx, text: string, x: number, y: number, size: number, th: OcTheme, o: { bg?: string; fg?: string; align?: 'left' | 'center' | 'right'; alpha?: number; maxW?: number; family?: string; weight?: number } = {}): Box {
  const fam = o.family ?? OC_SANS
  const fs = o.maxW ? fitSize(g, text, o.maxW - size * 1.6, size, o.weight ?? 800, fam, 0.55) : size
  setFont(g, fs, o.weight ?? 800, fam)
  const tw = g.measureText(plain(text)).width
  const w = tw + fs * 1.6,
    h = fs * 2
  const x0 = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x
  g.save()
  g.globalAlpha *= o.alpha ?? 1
  g.fillStyle = o.bg ?? th.soft
  rrPath(g, { x: x0, y: y - h / 2, w, h }, h / 2)
  g.fill()
  g.textBaseline = 'middle'
  richLine(g, text, x0 + fs * 0.8, y + fs * 0.04, o.fg ?? th.accent, th.ink)
  g.restore()
  return { x: x0, y: y - h / 2, w, h }
}
/** 干净的对勾 / 叉（不是手写） */
export function ocCheck(g: Ctx, x: number, y: number, s: number, color: string, k = 1): void {
  if (k <= 0) return
  g.save()
  g.strokeStyle = color
  g.lineWidth = s * 0.16
  g.lineCap = 'round'
  g.lineJoin = 'round'
  const a: Array<[number, number]> = [[x, y + s * 0.52], [x + s * 0.36, y + s * 0.86], [x + s, y + s * 0.12]]
  const L1 = Math.hypot(a[1][0] - a[0][0], a[1][1] - a[0][1]),
    L2 = Math.hypot(a[2][0] - a[1][0], a[2][1] - a[1][1])
  const d = (L1 + L2) * easeOut(k)
  g.beginPath()
  g.moveTo(a[0][0], a[0][1])
  if (d <= L1) g.lineTo(a[0][0] + ((a[1][0] - a[0][0]) * d) / L1, a[0][1] + ((a[1][1] - a[0][1]) * d) / L1)
  else {
    g.lineTo(a[1][0], a[1][1])
    const e = (d - L1) / L2
    g.lineTo(a[1][0] + (a[2][0] - a[1][0]) * e, a[1][1] + (a[2][1] - a[1][1]) * e)
  }
  g.stroke()
  g.restore()
}
export function ocCross(g: Ctx, x: number, y: number, s: number, color: string, k = 1): void {
  if (k <= 0) return
  g.save()
  g.strokeStyle = color
  g.lineWidth = s * 0.16
  g.lineCap = 'round'
  const e = easeOut(k)
  g.beginPath()
  g.moveTo(x, y)
  g.lineTo(x + s * Math.min(1, e * 2), y + s * Math.min(1, e * 2))
  if (e > 0.5) {
    g.moveTo(x + s, y)
    g.lineTo(x + s - s * (e - 0.5) * 2, y + s * (e - 0.5) * 2)
  }
  g.stroke()
  g.restore()
}
/** 编号徽章：橙色圆 + 白色数字 */
export function ocBadge(g: Ctx, n: string, cx: number, cy: number, r: number, th: OcTheme, o: { fill?: string; fg?: string; alpha?: number } = {}): void {
  g.save()
  g.globalAlpha *= o.alpha ?? 1
  g.fillStyle = o.fill ?? th.accent
  g.beginPath()
  g.arc(cx, cy, r, 0, Math.PI * 2)
  g.fill()
  setFont(g, r * 1.05, 700, OC_MONO)
  g.fillStyle = o.fg ?? '#FFFFFF'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(n, cx, cy + r * 0.04)
  g.restore()
}
/** 一行字：返回宽 */
export function ocText(g: Ctx, s: string, x: number, y: number, size: number, th: OcTheme, o: { color?: string; weight?: number; align?: CanvasTextAlign; family?: string; maxW?: number; alpha?: number; base?: CanvasTextBaseline; min?: number } = {}): number {
  if (!s) return 0
  const fam = o.family ?? OC_SANS
  const fs = o.maxW ? fitSize(g, s, o.maxW, size, o.weight ?? 700, fam, o.min ?? 0.45) : size
  setFont(g, fs, o.weight ?? 700, fam)
  g.textBaseline = o.base ?? 'middle'
  return richLine(g, s, x, y, o.color ?? th.ink, th.accent, o.align ?? 'left', o.alpha ?? 1)
}
/** 多行字（自动折行，最多 lines 行），返回用掉的高度 */
export function ocPara(g: Ctx, s: string, x: number, y: number, w: number, size: number, th: OcTheme, o: { color?: string; weight?: number; family?: string; lines?: number; lh?: number; alpha?: number; k?: number } = {}): number {
  const fam = o.family ?? OC_SANS
  setFont(g, size, o.weight ?? 500, fam)
  const rows = wrapText(g, s, w, o.lines ?? 3)
  rows.forEach((r, i) => {
    const kk = o.k === undefined ? 1 : clamp01(o.k * rows.length - i)
    ocText(g, r, x, y + i * size * (o.lh ?? 1.4) + size * 0.6, size, th, { color: o.color, weight: o.weight ?? 500, family: fam, alpha: (o.alpha ?? 1) * kk, base: 'middle' })
  })
  return rows.length * size * (o.lh ?? 1.4)
}

/** 矢量小图标（线条统一 0.08 倍粗细，圆头），给 MG 演示用 */
export const OC_ICONS = ['camera', 'light', 'phone', 'plant', 'lamp', 'books', 'folder', 'user', 'play', 'heart', 'bookmark', 'share', 'eye', 'music', 'window', 'sun', 'film', 'star', 'chart', 'bolt', 'pen', 'coffee'] as const
export function ocIcon(g: Ctx, kind: string, cx: number, cy: number, s: number, color: string, k = 1): void {
  if (k <= 0) return
  g.save()
  g.globalAlpha *= clamp01(k * 1.6)
  g.strokeStyle = color
  g.fillStyle = color
  g.lineWidth = Math.max(1, s * 0.08)
  g.lineCap = 'round'
  g.lineJoin = 'round'
  const r = (x: number, y: number, w: number, h: number, rr: number): void => rrPath(g, { x: cx + x * s, y: cy + y * s, w: w * s, h: h * s }, rr * s)
  const circ = (x: number, y: number, rad: number, fill = false): void => {
    g.beginPath()
    g.arc(cx + x * s, cy + y * s, rad * s, 0, Math.PI * 2)
    if (fill) g.fill()
    else g.stroke()
  }
  const line = (pts: number[][]): void => {
    g.beginPath()
    pts.forEach(([x, y], i) => (i ? g.lineTo(cx + x! * s, cy + y! * s) : g.moveTo(cx + x! * s, cy + y! * s)))
    g.stroke()
  }
  switch (kind) {
    case 'camera':
      r(-0.45, -0.22, 0.9, 0.56, 0.08), g.stroke(), circ(0, 0.06, 0.17), r(-0.28, -0.34, 0.22, 0.12, 0.03), g.stroke()
      break
    case 'light':
      line([[-0.32, -0.38], [0.32, -0.38], [0.2, -0.05], [-0.2, -0.05], [-0.32, -0.38]]), line([[0, -0.05], [0, 0.4]]), line([[-0.2, 0.4], [0.2, 0.4]])
      break
    case 'phone':
      r(-0.22, -0.42, 0.44, 0.84, 0.08), g.stroke(), line([[-0.06, 0.32], [0.06, 0.32]])
      break
    case 'plant':
      r(-0.18, 0.12, 0.36, 0.3, 0.04), g.stroke(), line([[0, 0.12], [0, -0.2]]), line([[0, -0.05], [-0.22, -0.28]]), line([[0, -0.12], [0.24, -0.38]])
      break
    case 'lamp':
      line([[-0.26, -0.1], [-0.12, -0.38], [0.12, -0.38], [0.26, -0.1], [-0.26, -0.1]]), line([[0, -0.1], [0, 0.34]]), line([[-0.18, 0.34], [0.18, 0.34]])
      break
    case 'books':
      r(-0.36, -0.3, 0.18, 0.66, 0.02), g.stroke(), r(-0.12, -0.22, 0.18, 0.58, 0.02), g.stroke(), line([[0.14, 0.36], [0.34, -0.26]])
      break
    case 'folder':
      line([[-0.42, -0.26], [-0.12, -0.26], [-0.04, -0.16], [0.42, -0.16], [0.42, 0.32], [-0.42, 0.32], [-0.42, -0.26]])
      break
    case 'user':
      circ(0, -0.16, 0.16), line([[-0.32, 0.38], [-0.26, 0.14], [0, 0.06], [0.26, 0.14], [0.32, 0.38]])
      break
    case 'play':
      circ(0, 0, 0.4), g.beginPath(), g.moveTo(cx - 0.1 * s, cy - 0.17 * s), g.lineTo(cx + 0.2 * s, cy), g.lineTo(cx - 0.1 * s, cy + 0.17 * s), g.closePath(), g.fill()
      break
    case 'heart':
      g.beginPath(), g.moveTo(cx, cy + 0.32 * s), g.bezierCurveTo(cx - 0.6 * s, cy - 0.06 * s, cx - 0.24 * s, cy - 0.5 * s, cx, cy - 0.18 * s), g.bezierCurveTo(cx + 0.24 * s, cy - 0.5 * s, cx + 0.6 * s, cy - 0.06 * s, cx, cy + 0.32 * s), g.stroke()
      break
    case 'bookmark':
      line([[-0.24, -0.38], [0.24, -0.38], [0.24, 0.38], [0, 0.18], [-0.24, 0.38], [-0.24, -0.38]])
      break
    case 'share':
      circ(-0.24, 0, 0.1), circ(0.24, -0.24, 0.1), circ(0.24, 0.24, 0.1), line([[-0.15, -0.05], [0.15, -0.2]]), line([[-0.15, 0.05], [0.15, 0.2]])
      break
    case 'eye':
      g.beginPath(), g.ellipse(cx, cy, 0.42 * s, 0.24 * s, 0, 0, Math.PI * 2), g.stroke(), circ(0, 0, 0.1, true)
      break
    case 'music':
      line([[-0.1, 0.24], [-0.1, -0.34], [0.3, -0.42], [0.3, 0.16]]), circ(-0.2, 0.26, 0.1, true), circ(0.2, 0.18, 0.1, true)
      break
    case 'window':
      r(-0.38, -0.38, 0.76, 0.76, 0.04), g.stroke(), line([[0, -0.38], [0, 0.38]]), line([[-0.38, 0], [0.38, 0]])
      break
    case 'sun':
      circ(0, 0, 0.16)
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2
        line([[Math.cos(a) * 0.26, Math.sin(a) * 0.26], [Math.cos(a) * 0.4, Math.sin(a) * 0.4]])
      }
      break
    case 'film':
      r(-0.4, -0.3, 0.8, 0.6, 0.04), g.stroke(), line([[-0.24, -0.3], [-0.24, 0.3]]), line([[0.24, -0.3], [0.24, 0.3]])
      break
    case 'star':
      g.beginPath()
      for (let i = 0; i <= 10; i += 1) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5
        const rr = i % 2 ? 0.17 : 0.4
        i ? g.lineTo(cx + Math.cos(a) * rr * s, cy + Math.sin(a) * rr * s) : g.moveTo(cx + Math.cos(a) * rr * s, cy + Math.sin(a) * rr * s)
      }
      g.stroke()
      break
    case 'chart':
      line([[-0.4, 0.36], [0.4, 0.36]]), r(-0.32, 0.06, 0.14, 0.3, 0.02), g.fill(), r(-0.07, -0.12, 0.14, 0.48, 0.02), g.fill(), r(0.18, -0.34, 0.14, 0.7, 0.02), g.fill()
      break
    case 'bolt':
      g.beginPath(), g.moveTo(cx + 0.06 * s, cy - 0.42 * s), g.lineTo(cx - 0.22 * s, cy + 0.06 * s), g.lineTo(cx, cy + 0.06 * s), g.lineTo(cx - 0.06 * s, cy + 0.42 * s), g.lineTo(cx + 0.22 * s, cy - 0.06 * s), g.lineTo(cx, cy - 0.06 * s), g.closePath(), g.fill()
      break
    case 'pen':
      line([[-0.3, 0.3], [0.24, -0.24]]), line([[0.16, -0.32], [0.32, -0.16]]), line([[-0.36, 0.36], [-0.3, 0.3]])
      break
    case 'coffee':
      r(-0.3, -0.16, 0.44, 0.5, 0.06), g.stroke(), g.beginPath(), g.arc(cx + 0.2 * s, cy + 0.06 * s, 0.11 * s, -Math.PI / 2, Math.PI / 2), g.stroke(), line([[-0.14, -0.3], [-0.14, -0.4]]), line([[0, -0.3], [0, -0.4]])
      break
    default:
      circ(0, 0, 0.36)
  }
  g.restore()
}
/** 进度：t 秒时 a 秒开始、用 d 秒的缓出 */
export const ocIn = (t: number, a: number, d: number): number => easeOut(prog(t, a, d))
