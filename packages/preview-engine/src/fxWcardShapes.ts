/**
 * 白卡讲解的独立形状图标：星标 / 爱心 / 火焰 / 闪电 / 定位 / 皇冠 / 警告 / 禁止 / 靶心 / 播放键。
 * 局部坐标，中心 0,0；s = 半边长。金色的用 th.gold、红色的用 th.no（贴纸换主色时一起换），火焰外焰用 orange 参数。
 */
import { font, mix } from './fxCleanKit'
import type { Ctx, WcardTheme } from './fxWcardKit'

const TAU = Math.PI * 2
export const SHAPE_GLYPHS = new Set(['star', 'heart', 'fire', 'bolt', 'pin', 'crown', 'warn', 'ban', 'target', 'play'])

function poly(c: Ctx, pts: ReadonlyArray<readonly [number, number]>, s: number): void {
  c.beginPath()
  pts.forEach(([x, y], i) => (i ? c.lineTo(x * s, y * s) : c.moveTo(x * s, y * s)))
  c.closePath()
}

export function shapeGlyph(c: Ctx, id: string, s: number, th: WcardTheme, orange = '#f2762e'): void {
  const GOLD = th.gold,
    RED = th.no
  c.lineJoin = 'round'
  c.lineCap = 'round'
  if (id === 'star') {
    c.beginPath()
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5,
        r = i % 2 ? s * 0.42 : s
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    c.closePath()
    c.fillStyle = GOLD
    c.fill()
  } else if (id === 'heart') {
    c.beginPath()
    c.moveTo(0, s * 0.85)
    c.bezierCurveTo(-s * 1.15, 0, -s * 0.6, -s * 0.95, 0, -s * 0.38)
    c.bezierCurveTo(s * 0.6, -s * 0.95, s * 1.15, 0, 0, s * 0.85)
    c.fillStyle = RED
    c.fill()
  } else if (id === 'fire') {
    const flame = (k: number, col: string, dy: number): void => {
      c.beginPath()
      c.moveTo(0, -s * k + dy)
      c.bezierCurveTo(s * 0.55 * k, -s * 0.35 * k + dy, s * 0.7 * k, s * 0.35 * k + dy, 0, s * 0.95 * k + dy)
      c.bezierCurveTo(-s * 0.7 * k, s * 0.35 * k + dy, -s * 0.6 * k, -s * 0.2 * k + dy, 0, -s * k + dy)
      c.fillStyle = col
      c.fill()
    }
    flame(1, orange, 0)
    flame(0.55, mix(orange, '#ffd23f', 0.6), s * 0.38)
  } else if (id === 'bolt') {
    poly(c, [[0.15, -1], [-0.55, 0.12], [-0.05, 0.12], [-0.2, 1], [0.55, -0.15], [0.05, -0.15]], s)
    c.fillStyle = GOLD
    c.fill()
  } else if (id === 'pin') {
    c.beginPath()
    c.arc(0, -s * 0.3, s * 0.58, Math.PI * 0.82, Math.PI * 2.18)
    c.lineTo(0, s)
    c.closePath()
    c.fillStyle = RED
    c.fill()
    c.fillStyle = '#ffffff'
    c.beginPath()
    c.arc(0, -s * 0.3, s * 0.22, 0, TAU)
    c.fill()
  } else if (id === 'crown') {
    poly(c, [[-0.9, 0.55], [-0.9, -0.45], [-0.45, 0], [0, -0.75], [0.45, 0], [0.9, -0.45], [0.9, 0.55]], s)
    c.fillStyle = GOLD
    c.fill()
    c.fillStyle = '#ffffff'
    for (const x of [-0.45, 0, 0.45]) {
      c.beginPath()
      c.arc(x * s, s * 0.3, s * 0.09, 0, TAU)
      c.fill()
    }
  } else if (id === 'warn') {
    c.beginPath()
    c.moveTo(0, -s * 0.9)
    c.lineTo(s * 0.95, s * 0.75)
    c.lineTo(-s * 0.95, s * 0.75)
    c.closePath()
    c.lineWidth = s * 0.18
    c.strokeStyle = GOLD
    c.fillStyle = GOLD
    c.stroke()
    c.fill()
    font(c, s * 1.05, 900)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = '#2a2116'
    c.fillText('!', 0, s * 0.2)
  } else if (id === 'ban') {
    c.lineWidth = s * 0.22
    c.strokeStyle = RED
    c.beginPath()
    c.arc(0, 0, s * 0.82, 0, TAU)
    c.moveTo(-s * 0.58, -s * 0.58)
    c.lineTo(s * 0.58, s * 0.58)
    c.stroke()
  } else if (id === 'target') {
    ;[
      [1, th.no],
      [0.7, '#ffffff'],
      [0.42, th.no],
      [0.16, '#ffffff']
    ].forEach(([r, col]) => {
      c.fillStyle = col as string
      c.beginPath()
      c.arc(0, 0, s * (r as number), 0, TAU)
      c.fill()
    })
  } else {
    c.fillStyle = RED
    c.beginPath()
    c.roundRect(-s, -s * 0.7, s * 2, s * 1.4, s * 0.38)
    c.fill()
    poly(c, [[-0.28, -0.38], [0.42, 0], [-0.28, 0.38]], s)
    c.fillStyle = '#ffffff'
    c.fill()
  }
}
