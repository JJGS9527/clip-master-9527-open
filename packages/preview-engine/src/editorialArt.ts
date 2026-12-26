import { outlineLabel } from './deckRoundings'
import { rectPx, type Rect } from './deckKit'
import { fillRR, rgba, setFont, text, wrap, type Fam } from './motionLib/kit'
import type { EditorialDeck } from './editorialLayouts'

type Palette = { paper: string; ink: string; ink2: string; accent: string }
type Box = { x: number; y: number; w: number; h: number }

const TYPE: Record<EditorialDeck, { font: Fam; weight: number; size: number; center?: boolean }> = {
  varietyBeat: { font: 'marker', weight: 700, size: .10, center: true },
  photoAlbum: { font: 'marker', weight: 650, size: .10 },
  readingBook: { font: 'serif', weight: 750, size: .116 },
  proof: { font: 'cond', weight: 850, size: 0.082, center: true },
  stress: { font: 'sans', weight: 900, size: 0.112 },
  countdown: { font: 'serif', weight: 750, size: 0.105, center: true },
  wall: { font: 'sans', weight: 850, size: 0.09, center: true },
  board: { font: 'sans', weight: 700, size: 0.099 },
  kitchen: { font: 'serif', weight: 750, size: 0.118 },
  botanical: { font: 'serif', weight: 600, size: 0.104 },
  clinic: { font: 'sans', weight: 550, size: 0.079, center: true },
  bauhaus: { font: 'sans', weight: 900, size: 0.133 },
  portal: { font: 'serif', weight: 720, size: 0.118 },
  reaction: { font: 'sans', weight: 900, size: 0.129 },
  diagram: { font: 'sans', weight: 800, size: 0.106 },
  daylog: { font: 'sans', weight: 700, size: 0.095 },
  saasLaunch: { font: 'sans', weight: 850, size: 0.12 },
  saasDemo: { font: 'sans', weight: 750, size: 0.105, center: true },
  reveal: { font: 'sans', weight: 900, size: 0.135 },
  quotes: { font: 'cond', weight: 850, size: 0.107 }
}

export function editorialChapter(
  design: EditorialDeck, c: CanvasRenderingContext2D, box: Box, chapter: {num: string; text: string; sub: string},
  pal: Palette, H: number, reveal: number
): void {
  if (reveal <= 0) return
  const { x, y, w, h } = box
  const { font, weight, size, center } = TYPE[design]
  const gutter = w * (center ? 0.12 : 0.045)
  const anchor = center ? x + w / 2 : x + gutter
  const width = w - 2 * gutter
  let px = Math.min(H * size, h * 0.31)
  setFont(c, px, weight, font)
  const shortTitle = design !== 'varietyBeat' && Array.from(chapter.text).length <= 8
  // An eight-character chapter is still a single line. Measure it before
  // the generic text fitter sets its minimum size relative to the display size.
  if (design === 'countdown' && shortTitle && width > 0) {
    const measured = c.measureText(chapter.text).width
    if (measured > width) px = Math.max(1, Math.floor(px * (width - 1) / measured))
  }
  let lines = shortTitle ? [chapter.text] : wrap(c, chapter.text, width)
  while (lines.length > 2 && px > 10) {
    px *= 0.9
    setFont(c, px, weight, font)
    lines = wrap(c, chapter.text, width)
  }
  if (lines.length === 2 && Array.from(lines[1]).length === 1 && lines[0].length > 3) {
    const first = Array.from(lines[0])
    const tail = first.splice(Math.ceil(first.length * 0.73)).join('')
    lines = [first.join(''), tail + lines[1]]
  }
  c.save()
  c.globalAlpha *= reveal
  c.beginPath()
  c.rect(x, y, w, h)
  c.clip()
  const line = H * 0.0025
  const indexY = y + h * 0.13
  if (design === 'clinic') {
    fillRR(c, x + w * 0.38, indexY, w * 0.24, h * 0.16, h * 0.08, rgba(pal.accent, 0.14))
  } else if (design === 'bauhaus') {
    fillRR(c, anchor, indexY - h * 0.07, Math.min(w * 0.17, h * 0.21), h * 0.16, h * 0.035, pal.accent)
  } else {
    outlineLabel(c, { x: x + w * 0.012, y: y + h * 0.027, w: w * 0.976, h: h * 0.915 },
      rgba(pal.accent, 0.47), H * 0.026, line * 0.67)
  }
  const indexColor = design === 'bauhaus' ? pal.paper : pal.accent
  text(c, chapter.num, anchor + (design === 'bauhaus' ? w * 0.025 : 0), indexY + (center ? h * 0.08 : 0), {
    size: Math.min(H * 0.034, h * 0.10), weight: 700, fam: 'mono', color: indexColor, align: center ? 'center' : 'left', base: 'middle'
  })
  const titleY = y + h * 0.42
  lines.forEach((lineText, i) => text(c, lineText, anchor, titleY + i * px * 1.06 + (1 - reveal) * h * 0.10, {
    size: px, weight, fam: font, color: pal.ink, align: center ? 'center' : 'left', base: 'middle', maxW: width
  }))
  if (chapter.sub) text(c, chapter.sub, anchor, y + h * 0.87, {
    size: Math.min(H * 0.031, h * 0.12), weight: 500,
    fam: design === 'botanical' ? 'en' : 'sans', italic: design === 'botanical',
    color: pal.ink2, align: center ? 'center' : 'left', base: 'middle', maxW: width
  })
  c.restore()
}

export function editorialPaper(
  design: 'kitchen' | 'botanical' | 'clinic', c: CanvasRenderingContext2D, W: number, H: number,
  host: Rect | null, mat: Rect | undefined, pal: Palette, color: string, amount: number
): void {
  if (amount <= 0) return
  c.save()
  const focus = mat ?? host
  if (design === 'kitchen') {
    c.fillStyle = pal.accent
    const margin = W * 0.055
    const unit = W * 0.0105
    for (let i = 0; i < 8; i++) fillRR(c, margin + i * unit * 1.75, H * 0.026, unit * amount, H * 0.027, unit * 0.28, i % 2 ? color : pal.accent)
  } else if (design === 'botanical' && focus) {
    const b = rectPx(focus, W, H)
    const inset = H * 0.012 * amount
    outlineLabel(c, { x: b.x - inset, y: b.y - inset, w: b.w + inset * 2, h: b.h + inset * 2 }, color, H * 0.034, Math.max(1, H * 0.0015))
    c.fillStyle = pal.accent
    c.beginPath()
    c.ellipse(W * 0.93, H * 0.045, H * 0.021 * amount, H * 0.009 * amount, -0.55, 0, Math.PI * 2)
    c.fill()
  } else if (design === 'clinic' && focus) {
    const b = rectPx(focus, W, H)
    const pad = H * 0.018 * amount
    fillRR(c, b.x - pad, b.y - pad, b.w + 2 * pad, b.h + 2 * pad, H * 0.036 * amount, color)
    outlineLabel(c, { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 }, rgba(pal.accent, 0.32), H * 0.036 * amount, H * 0.0015)
  }
  c.restore()
}

export function bauhausGrid(
  c: CanvasRenderingContext2D, W: number, H: number, host: Rect | null,
  colors: { red: string; blue: string; yellow: string }, size: number, enter: number, radius: number
): void {
  if (!host) return
  const b = rectPx(host, W, H)
  const inset = Math.min(W, H) * 0.024 * size
  const shift = inset * (1 - enter)
  fillRR(c, b.x - inset + shift, b.y - inset, b.w + inset * 2, b.h + inset * 2, radius, colors.blue)
  const edge = Math.min(W * 0.10, H * 0.16) * size
  const cx = b.x < W * 0.3 ? W * 0.90 : W * 0.11
  c.fillStyle = colors.red
  c.beginPath()
  c.arc(cx, H * 0.72 + shift, edge * 0.66, 0, 2 * Math.PI)
  c.fill()
  c.fillStyle = colors.yellow
  c.beginPath()
  c.moveTo(W * 0.87, H * 0.06)
  c.lineTo(W * 0.87 + edge, H * 0.06)
  c.lineTo(W * 0.87 + edge, H * 0.06 + edge * enter)
  c.closePath()
  c.fill()
}

