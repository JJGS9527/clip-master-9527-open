/** 案卷的纸面、批注和文书。所有坐标均为设计稿像素，可在独立的 Canvas 上复用。 */
import { effectFont } from './effectFonts'
import { clamp01, type Ctx } from './fxWgKit'

let fibres: HTMLCanvasElement | undefined
export function paperGrain(c: Ctx, w: number, h: number, opacity: number) {
  if (!opacity || typeof document === 'undefined') return
  if (!fibres) {
    const tile = document.createElement('canvas')
    tile.width = tile.height = 320
    const g = tile.getContext('2d')
    if (!g) return
    const im = g.createImageData(320, 320)
    let seed = 712
    for (let i = 0; i < im.data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const k = seed >>> 24
      im.data[i] = im.data[i + 1] = im.data[i + 2] = k < 126 ? 0 : 255
      im.data[i + 3] = Math.abs(k - 126) * 2
    }
    g.putImageData(im, 0, 0)
    fibres = tile
  }
  const pat = c.createPattern(fibres, 'repeat')
  if (pat) {
    c.save()
    c.globalAlpha *= opacity
    c.fillStyle = pat
    c.fillRect(0, 0, w, h)
    c.restore()
  }
}
export function rule(c: Ctx, x: number, y: number, X: number, Y: number, stroke: string, thick = 2) {
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(X, Y)
  c.lineWidth = thick
  c.strokeStyle = stroke
  c.stroke()
}
export function lineText(
  c: Ctx,
  s: string,
  x: number,
  y: number,
  max: number,
  size: number,
  col: string,
  font = 'heavy',
  align: CanvasTextAlign = 'left'
) {
  if (!s) return 0
  c.font = effectFont(font, size)
  const m = c.measureText(s).width
  if (m > max) c.font = effectFont(font, (size * max) / m)
  c.textAlign = align
  c.textBaseline = 'middle'
  c.fillStyle = col
  c.fillText(s, x, y, max)
  return Math.min(max, m)
}
export function noteMark(c: Ctx, x: number, y: number, w: number, color: string, progress: number, thick: number) {
  c.save()
  c.beginPath()
  c.rect(x - 5, y - 30, (w + 10) * clamp01(progress), 60)
  c.clip()
  c.beginPath()
  c.moveTo(x, y + 6)
  c.quadraticCurveTo(x + w * 0.56, y - 6, x + w, y - 2)
  c.quadraticCurveTo(x + w * 0.55, y + thick * 0.37, x + 2, y + thick)
  c.fillStyle = color
  c.fill()
  c.restore()
}
export function torn(c: Ctx, w: number, y: number, h: number, color: string) {
  c.beginPath()
  c.moveTo(0, h)
  for (let i = 0; i <= w + 6; i += 5)
    c.lineTo(i, y + Math.sin(i * 0.04) * 3 + Math.sin(i * 7.44) * 4 + Math.sin(i * 0.008) * 9)
  c.lineTo(w, h)
  c.closePath()
  c.fillStyle = color
  c.fill()
}
export function impression(
  c: Ctx,
  x: number,
  y: number,
  text: string,
  col: string,
  angle: number,
  thick: number,
  k: number,
  size: number
) {
  if (!text || k <= 0) return
  c.save()
  c.translate(x, y)
  c.rotate((angle * Math.PI) / 180)
  c.globalAlpha *= k
  const z = 1 + (1 - k) * 0.55
  c.scale(z, z)
  const w = Math.min(360, 45 + text.length * size)
  c.strokeStyle = col
  c.lineWidth = thick
  c.strokeRect(-w / 2, -size * 0.77, w, size * 1.54)
  lineText(c, text, 0, 0, w - 28, size, col, 'heavy', 'center')
  c.restore()
}
export type CaseSheet = {
  title: string
  first: string
  second: string
  badge: string
  notice: string
  ink: string
  accent: string
  stock: string
  font: string
  titleSize: number
  bodySize: number
  weight: number
  rotation: number
  shade: number
  lines: number
  p: number
  q: number
  finish: number
  angle: number
  grain: number
}
/** 以纸张中心为原点。特意不画公章、签名、单位和真实案号。 */
export function drawCaseSheet(c: Ctx, d: CaseSheet) {
  c.save()
  c.rotate((d.rotation * Math.PI) / 180)
  c.shadowColor = 'rgba(21,19,13,' + d.shade + ')'
  c.shadowOffsetY = 9
  c.shadowBlur = 21
  c.fillStyle = '#BA9B6B'
  c.fillRect(-349, -320, 680, 690)
  c.fillRect(-349, -350, 223, 52)
  c.rotate(-0.065)
  c.fillStyle = '#D5C9AC'
  c.fillRect(-312, -358, 636, 709)
  c.rotate(0.095)
  c.fillStyle = d.stock
  c.fillRect(-325, -370, 650, 730)
  c.shadowColor = 'transparent'
  c.save()
  c.translate(-325, -370)
  paperGrain(c, 650, 730, d.grain)
  c.restore()
  c.lineCap = 'round'
  c.strokeStyle = '#656766'
  c.lineWidth = 6
  c.beginPath()
  c.roundRect(-257, -392, 42, 114, 20)
  c.stroke()
  lineText(c, d.notice, 0, -297, 400, 27, d.accent, 'heavy', 'center')
  lineText(c, d.title, 0, -207, 545, d.titleSize, d.ink, d.font, 'center')
  rule(c, -268, -139, 268, -139, d.ink, d.weight)
  rule(c, -268, -128, 268, -128, d.ink, 1)
  for (const [i, s, k] of [
    [0, d.first, d.p],
    [1, d.second, d.q]
  ] as const) {
    const y = -55 + 98 * i
    c.save()
    c.globalAlpha *= k
    const w = lineText(c, s, -260, y + 12 * (1 - k), 520, d.bodySize, d.ink)
    if (i === 1 && w) noteMark(c, -260, y + 29, w, d.accent, k, 12)
    c.restore()
  }
  c.save()
  c.globalAlpha *= 0.23
  for (let i = 0; i < d.lines; i++)
    rule(c, -260, 123 + 22 * i, [-2, 101, 26, -38, 68, 0, 101][i % 7]!, 123 + 22 * i, d.ink, 5)
  c.restore()
  impression(c, 156, 224, d.badge, d.accent, d.angle, d.weight, d.finish, 50)
  c.restore()
}
