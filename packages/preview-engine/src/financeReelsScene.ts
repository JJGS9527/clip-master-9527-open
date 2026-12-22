import { FINANCE_LAYOUTS, type FinanceCard } from '@kb/project-schema'
import { rrPath, type Box } from './fxCleanKit'
import { clamp01 } from './fxWgKit'
import { financePlot, financeType, FINANCE_INK, readFinanceSeries } from './financeReelsPlot'

type C = CanvasRenderingContext2D
export const FINANCE_PALETTES: [string, string][] = [
  ['mint', '薄荷铬'],
  ['ice', '冰蓝钛'],
  ['gold', '香槟金']
]
export function financeAccent(palette: string) {
  return palette === 'gold' ? '#f4c888' : palette === 'ice' ? '#a5bdff' : '#a5f7d6'
}
export function financeBoxes(layout: string, w: number, h: number) {
  const [, , frame, subject, content] = FINANCE_LAYOUTS.find((row) => row[0] === layout) ?? FINANCE_LAYOUTS[0]
  const rect = ([x, y, b, a]: readonly number[]): Box =>
    w > h * 1.05
      ? { x: (y * w) / 100, y: (0.045 + (0.82 * x) / 100) * h, w: (a * w) / 100, h: (0.82 * b * h) / 100 }
      : { x: (x * w) / 100, y: (y * h) / 100, w: (b * w) / 100, h: (a * h) / 100 }
  const host = rect(subject)
  if (frame === 'round') {
    const d = Math.min(host.w, host.h)
    host.x += (host.w - d) / 2
    host.y += (host.h - d) / 2
    host.w = d
    host.h = d
  }
  return { frame, host, card: rect(content) }
}

// A torus machined from a single mesh. Vertices rotate in camera space before perspective projection.
const segments = 44,
  sides = 8
const torus = Array.from({ length: segments * sides }, (_, i) => {
  const a = (Math.floor(i / sides) * 2 * Math.PI) / segments,
    b = ((i % sides) * 2 * Math.PI) / sides
  const r = 0.79 + 0.16 * Math.cos(b)
  return [r * Math.cos(a), r * Math.sin(a), 0.16 * Math.sin(b)]
})
function chromeRing(c: C, x: number, y: number, size: number, t: number, accent: string) {
  const angle = 0.88 + 0.15 * Math.sin(t * 0.38),
    cs = Math.cos(angle),
    sn = Math.sin(angle)
  const spin = -0.7 + 0.065 * t,
    ca = Math.cos(spin),
    sa = Math.sin(spin)
  const vertices = torus.map(([x, y, z]) => {
    const a = x * cs + z * sn,
      depth = z * cs - x * sn,
      s = size / (3.8 - depth)
    return [(a * ca - y * sa) * s, (a * sa + y * ca) * s, depth]
  })
  const faces = vertices
    .flatMap((v, i) => {
      const j = Math.floor(i / sides),
        k = i % sides
      const points = [
        v,
        vertices[((j + 1) % segments) * sides + k],
        vertices[((j + 1) % segments) * sides + ((k + 1) % sides)],
        vertices[j * sides + ((k + 1) % sides)]
      ]
      const [a, b, d] = points,
        normal = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0])
      return normal > 0
        ? [
            {
              points,
              z: points.reduce((sum, p) => sum + p[2], 0),
              shine:
                (Math.cos((k * Math.PI) / 4 - 0.9) * 0.5 + 0.5) *
                (0.55 + 0.45 * Math.cos((j * 2 * Math.PI) / segments - 0.5))
            }
          ]
        : []
    })
    .sort((a, b) => a.z - b.z)
  c.save()
  c.translate(x, y)
  for (const { points, shine } of faces) {
    c.beginPath()
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
    c.closePath()
    c.fillStyle = shine > 0.82 ? accent : 'hsl(201, 22%, ' + (13 + shine * 58) + '%)'
    c.fill()
    c.strokeStyle = c.fillStyle
    c.lineWidth = 0.55
    c.stroke()
  }
  c.restore()
}
export function financeStage(c: C, w: number, h: number, t: number, accent: string) {
  const u = Math.min(w, h)
  const wall = c.createLinearGradient(0, 0, w * 0.9, h)
  wall.addColorStop(0, '#233443')
  wall.addColorStop(0.56, '#0c1721')
  wall.addColorStop(1, '#172935')
  c.fillStyle = wall
  c.fillRect(0, 0, w, h)
  const light = c.createRadialGradient(w * 0.19, h * 0.25, 0, w * 0.19, h * 0.25, u * 0.83)
  light.addColorStop(0, accent + '2e')
  light.addColorStop(1, accent + '00')
  c.fillStyle = light
  c.fillRect(0, 0, w, h)
  chromeRing(c, w * 0.9, h * 0.53, u * 2.25, t, accent)
  const horizon = h * 0.73
  c.beginPath()
  for (let i = -8; i <= 8; i++) {
    c.moveTo(w * 0.43 + i * w * 0.018, horizon)
    c.lineTo(w * (0.43 + i * 0.23), h)
  }
  for (let i = 1; i <= 6; i++) {
    const y = horizon + (h - horizon) * (i / 6) ** 2
    c.moveTo(0, y)
    c.lineTo(w, y)
  }
  c.lineWidth = Math.max(0.5, u * 0.0009)
  c.strokeStyle = '#99c2cf20'
  c.stroke()
}
export type FinanceContent = { title?: string; series?: string; source?: string }
export function financeCard(c: C, card: FinanceCard, content: FinanceContent, b: Box, t: number, accent: string) {
  const { w, h } = b,
    u = Math.min(w, h)
  if (u < 2) return
  const p = 1 - (1 - clamp01(t / 0.64)) ** 3
  const radius = u * 0.066,
    pad = Math.min(w * 0.063, h * 0.095)
  c.save()
  // Reveal the side face first, then settle the instrument panel front-on.
  c.translate(b.x + w * 0.5, b.y + h * 0.5 + (1 - p) * u * 0.18)
  c.transform(0.79 + 0.21 * p, -0.055 * (1 - p), 0.065 * (1 - p), 0.94 + 0.06 * p, 0, 0)
  c.translate(-w * 0.5, -h * 0.5)
  c.shadowColor = '#02080e99'
  c.shadowBlur = u * 0.075
  c.shadowOffsetY = u * 0.038
  rrPath(c, u * 0.008, u * 0.021, w, h, radius)
  c.fillStyle = '#475a68'
  c.fill()
  c.shadowColor = 'transparent'
  const glass = c.createLinearGradient(0, 0, w * 0.86, h)
  glass.addColorStop(0, '#354b59')
  glass.addColorStop(0.28, '#20313d')
  glass.addColorStop(0.68, '#15232f')
  glass.addColorStop(1, '#283641')
  rrPath(c, 0, 0, w, h, radius)
  c.fillStyle = glass
  c.fill()
  const rim = c.createLinearGradient(0, 0, w, h)
  rim.addColorStop(0, '#e0f9f4')
  rim.addColorStop(0.32, accent + '51')
  rim.addColorStop(0.7, '#52606c')
  rim.addColorStop(1, '#a7b8bf')
  c.strokeStyle = rim
  c.lineWidth = Math.max(0.8, u * 0.003)
  c.stroke()
  const inner = w - pad * 2
  financeType(
    c,
    card[2],
    pad,
    h * 0.105,
    inner * 0.68,
    Math.min(inner * 0.047, h * 0.047),
    accent,
    'left',
    620,
    true
  )
  financeType(
    c,
    card[3],
    w - pad,
    h * 0.105,
    inner * 0.25,
    Math.min(inner * 0.046, h * 0.046),
    '#bbcbd4',
    'right',
    550
  )
  financeType(
    c,
    content.title || card[1],
    pad,
    h * 0.246,
    inner,
    Math.min(inner * 0.102, h * 0.122),
    FINANCE_INK,
    'left',
    720
  )
  const raw = content.series ?? card[4],
    rows = readFinanceSeries(raw)
  const footer = content.source || (raw === card[4] ? '示例数据' : '')
  c.save()
  c.translate(pad, h * 0.375)
  const plotH = h * (footer ? 0.48 : 0.54)
  c.beginPath()
  c.rect(0, 0, inner, plotH)
  c.clip()
  financePlot(c, inner, plotH, card[0], rows, t, accent)
  c.restore()
  if (footer)
    financeType(c, footer, pad, h * 0.93, inner, Math.min(inner * 0.038, h * 0.044), '#b1c1ca', 'left', 530)
  c.restore()
}
