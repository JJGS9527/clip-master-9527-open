import { rgba, mixColor } from './motionLib/kit'
import type { Box, Ctx } from './fxWgKit'

export type WoodlandArt = {
  wind: number; cycle: number; direction: number; leaves: number; size: number; leaf: string; light: string; haze: number
}

const wave = (phase: number) => Math.sin(phase * Math.PI * 2)

function leaf(g: Ctx, x: number, y: number, size: number, angle: number, color: string, light: string, opacity: number): void {
  g.save()
  g.translate(x, y)
  g.rotate(angle)
  g.scale(size, size)
  g.globalAlpha *= opacity
  const ink = g.createLinearGradient(-.2, -.25, .42, .35)
  ink.addColorStop(0, mixColor(color, light, .22)); ink.addColorStop(.72, color); ink.addColorStop(1, mixColor(color, '#0d3027', .48))
  g.fillStyle = ink
  g.beginPath()
  g.moveTo(-.56, 0)
  g.bezierCurveTo(-.18, -.43, .21, -.41, .61, -.16)
  g.bezierCurveTo(.40, .15, -.23, .34, -.56, 0)
  g.fill()
  g.strokeStyle = rgba(light, .40)
  g.lineWidth = .011
  g.beginPath()
  g.moveTo(-.58, .01); g.quadraticCurveTo(.04, -.047, .49, -.15)
  g.moveTo(-.19, -.02); g.lineTo(.04, -.23)
  g.moveTo(.03, -.06); g.lineTo(.25, .045)
  g.stroke()
  g.restore()
}

function sun(g: Ctx, x: number, y: number, r: number, color: string, amount: number): void {
  if (amount <= 0) return
  const haze = g.createRadialGradient(x, y, 0, x, y, r)
  haze.addColorStop(0, rgba(color, amount))
  haze.addColorStop(.5, rgba(color, amount * .46))
  haze.addColorStop(1, rgba(color, 0))
  g.fillStyle = haze
  g.fillRect(x - r, y - r, r * 2, r * 2)
}

/** Light and painted grass are behind the two picture lanes and wash out near the subtitle. */
export function woodlandPaper(g: Ctx, b: Box, paper: string, art: WoodlandArt, time: number): void {
  const { x, y, w, h } = b
  const cycle = time / art.cycle
  const lightX = x + w * (.83 + art.wind * .065 * wave(cycle * .32))
  const wash = g.createLinearGradient(x, y + h * .20, x + w * .75, y + h)
  wash.addColorStop(0, mixColor(paper, art.leaf, .26))
  wash.addColorStop(.38, mixColor(paper, '#fff5d7', .56))
  wash.addColorStop(.73, paper)
  wash.addColorStop(1, mixColor(paper, art.leaf, .42))
  g.fillStyle = wash
  g.fillRect(x, y, w, h)
  sun(g, lightX, y + h * .18, Math.max(w, h) * .29, art.light, art.haze * .67)
  const back = mixColor(paper, art.leaf, .21)
  const near = mixColor(paper, art.leaf, .33)
  for (const [level, color, depth] of [[.76, back, .014], [.88, near, .027]] as const) {
    const sway = art.direction * art.wind * depth * wave(cycle * .45)
    g.fillStyle = color
    g.beginPath()
    g.moveTo(x, y + h * (level + .046))
    g.bezierCurveTo(x + w * (.2 + sway), y + h * (level - .12),
      x + w * (.55 + sway), y + h * (level + .17), x + w, y + h * (level - .047))
    g.lineTo(x + w, y + h); g.lineTo(x, y + h); g.closePath(); g.fill()
  }
}

/** Leaves ride the frame lip. The inner cutout excludes the original footage. */
export function woodlandEdge(g: Ctx, b: Box, art: WoodlandArt, time: number, strength: number): void {
  if (strength <= 0) return
  const { x, y, w, h } = b
  const extent = Math.min(w, h) * art.size * .68
  const breeze = art.direction * art.wind * wave(time / art.cycle)
  const reach = Math.min(w, h) * .038
  g.save()
  g.beginPath()
  g.rect(x - reach, y - reach, w + reach * 2, h + reach * 2)
  g.rect(x, y, w, h)
  g.clip('evenodd')
  for (const side of [-1, 1]) {
    const edge = side < 0 ? x : x + w
    const anchor = y + h * (side < 0 ? .12 : .88)
    const length = h * .23
    const bend = side * reach * (.34 + breeze * .20)
    g.strokeStyle = rgba(art.leaf, strength * .48)
    g.lineWidth = Math.max(1, reach * .15)
    g.beginPath()
    g.moveTo(edge, anchor)
    g.quadraticCurveTo(edge + bend, anchor - side * length * .41, edge + bend, anchor - side * length)
    g.stroke()
    for (let i = 0; i < art.leaves; i++) {
      const u = (i + .5) / art.leaves
      leaf(g, edge + bend * u, anchor - side * u * length, extent * (.42 + u * .22),
        side * (i % 2 ? .77 : -1.2) + breeze * .32, art.leaf, art.light, strength * (.62 + u * .24))
    }
  }
  g.restore()
}

/** A soft-shaped layout handoff preserves the original pixels on either side. */
export function woodlandChange(g: Ctx, w: number, h: number, direction: number, p: number,
  old: () => void, incoming: () => void): void {
  old()
  if (p <= 0) return
  const eased = p * p * (3 - 2 * p)
  const pulse = Math.sin(p * Math.PI)
  const front = (v: number) => w * (-.12 + 1.24 * eased + (v - .5) * .20 * pulse)
  g.save()
  if (direction < 0) { g.translate(w, 0); g.scale(-1, 1) }
  g.beginPath(); g.moveTo(0, 0); g.lineTo(front(0), 0); g.lineTo(front(1), h)
  g.lineTo(0, h); g.closePath(); g.clip()
  if (direction < 0) { g.translate(w, 0); g.scale(-1, 1) }
  incoming()
  g.restore()
}
