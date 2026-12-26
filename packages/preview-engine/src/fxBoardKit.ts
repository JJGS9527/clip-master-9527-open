/**
 * 讲解板的纸面 / 底色和手绘标记（圈、波浪线、箭头、勾叉、图标、印章、胶带…）。
 * 卡片的风格包在 fxBoardTheme.ts，卡片画法在 fxBoardCards.ts。
 */
import { BOARD_MARKS, BOARD_SURFACES, type BoardMarkId } from '@kb/project-schema'
import { clamp01, fillRR, rgba } from './fxCleanKit'
import { rnd, setFace, type Studio, type White } from './fxBoardTheme'

export { BOARD_MARKS, BOARD_SURFACES }
type C = CanvasRenderingContext2D

export function boardText(c: C, text: string, x: number, y: number, width: number, size: number, color: string, weight = 600, align: CanvasTextAlign = 'left', family = 'sans'): void {
  if (!text || width <= 0) return
  setFace(c, family, size, weight)
  c.textAlign = align
  c.textBaseline = 'middle'
  c.fillStyle = color
  c.fillText(text, x, y, width)
}
export function boardLine(c: C, points: Array<[number, number]>, color: string, width: number): void {
  if (!points.length) return
  c.beginPath()
  for (const [i, [x, y]] of points.entries()) i ? c.lineTo(x, y) : c.moveTo(x, y)
  c.lineWidth = width
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.strokeStyle = color
  c.stroke()
}
export function boardDot(c: C, x: number, y: number, r: number, color: string): void {
  c.beginPath()
  c.arc(x, y, Math.max(0.01, r), 0, Math.PI * 2)
  c.fillStyle = color
  c.fill()
}

export const STUDIO_SURFACES: ReadonlySet<string> = new Set(['carbon', 'ocean', 'pine', 'ivory'])
/**
 * 纸面 / 底色铺满 (0,0)–(w,h)。s：设计像素到画布像素（格线间距跟着缩放）；ox / oy：纸面纹理的偏移（整板运镜时纸跟着走）。
 * 干货风：底色 + 一层淡点阵。白板风：方格 / 横线（右边蓝色双页边线）/ 点阵（线色跟配色的蓝）/ 牛皮纸横纤维 / 软木颗粒（铝边 + 塑料护角）/ 素白。
 */
export function paintSurface(c: C, w: number, h: number, surface: string, th: { studio: Studio; white: White }, s = 1, ox = 0, oy = 0, frame = true): void {
  if (STUDIO_SURFACES.has(surface)) {
    const st = th.studio
    c.fillStyle = st.base
    c.fillRect(0, 0, w, h)
    const gap = 32 * s
    c.fillStyle = st.dark ? 'rgba(255,255,255,0.06)' : 'rgba(18,22,28,0.06)'
    const x0 = (((ox % gap) + gap) % gap) - gap,
      y0 = (((oy % gap) + gap) % gap) - gap
    for (let x = x0; x < w + gap; x += gap) for (let y = y0; y < h + gap; y += gap) {
      c.beginPath()
      c.arc(x + gap / 2, y + gap / 2, 1.6 * s, 0, Math.PI * 2)
      c.fill()
    }
    return
  }
  const wt = th.white
  c.fillStyle = wt.paper
  c.fillRect(0, 0, w, h)
  const kind = wt.surface
  const gap = (kind === 'ruled' ? 56 : kind === 'dot' ? 40 : 44) * s
  const x0 = (((ox % gap) + gap) % gap) - gap,
    y0 = (((oy % gap) + gap) % gap) - gap
  c.save()
  if (kind === 'grid' || kind === 'ruled') {
    // 格线 / 横线跟配色的蓝色走；横线本的页边线在右边
    c.strokeStyle = rgba(wt.blue, 0.14)
    c.lineWidth = Math.max(0.6, 1.4 * s)
    c.beginPath()
    if (kind === 'grid')
      for (let x = x0; x < w + gap; x += gap) {
        c.moveTo(x, 0)
        c.lineTo(x, h)
      }
    for (let y = y0; y < h + gap; y += gap) {
      c.moveTo(0, y)
      c.lineTo(w, y)
    }
    c.stroke()
    if (frame && kind === 'ruled') {
      c.strokeStyle = rgba(wt.blue, 0.42)
      c.lineWidth = Math.max(1, 2.5 * s)
      c.beginPath()
      c.moveTo(w - 78 * s + ox, 0)
      c.lineTo(w - 78 * s + ox, h)
      c.moveTo(w - 86 * s + ox, 0)
      c.lineTo(w - 86 * s + ox, h)
      c.stroke()
    }
  } else if (kind === 'dot') {
    c.fillStyle = rgba(wt.blue, 0.3)
    for (let x = x0; x < w + gap; x += gap) for (let y = y0; y < h + gap; y += gap) c.fillRect(x - 1.6 * s, y - 1.6 * s, 3.2 * s, 3.2 * s)
  } else if (kind === 'kraft' || kind === 'cork') {
    // 固定种子的纹理：导出、拖动预览都一样
    const tile = 300 * s
    const n = kind === 'kraft' ? 46 : 260
    const tx0 = (((ox % tile) + tile) % tile) - tile,
      ty0 = (((oy % tile) + tile) % tile) - tile
    for (let tx = tx0; tx < w; tx += tile)
      for (let ty = ty0; ty < h; ty += tile)
        for (let i = 0; i < n; i++) {
          const x = tx + rnd(kind + 'x' + i) * tile,
            y = ty + rnd(kind + 'y' + i) * tile
          if (kind === 'kraft') {
            // 横向细长纤维 + 稀疏的深色颗粒
            const dark = rnd(kind + 'd' + i) < 0.5
            c.fillStyle = dark ? 'rgba(110,70,30,0.15)' : 'rgba(255,240,215,0.2)'
            c.save()
            c.translate(x, y)
            c.rotate((rnd(kind + 'r' + i) - 0.5) * 0.12)
            c.fillRect(0, 0, (40 + rnd(kind + 'l' + i) * 90) * s, 1.1 * s)
            c.restore()
            if (i % 4 === 0) {
              c.fillStyle = 'rgba(70,42,15,0.32)'
              c.beginPath()
              c.arc(x + 17 * s, y + 9 * s, (0.8 + rnd(kind + 'g' + i) * 1.4) * s, 0, Math.PI * 2)
              c.fill()
            }
          } else {
            const dark = rnd(kind + 'd' + i) < 0.55
            c.fillStyle = dark ? 'rgba(90,55,20,0.28)' : 'rgba(255,236,205,0.22)'
            const r = (1 + rnd(kind + 'l' + i) * 2.6) * s
            c.beginPath()
            c.arc(x, y, r, 0, Math.PI * 2)
            c.fill()
          }
        }
    if (kind === 'cork' && frame) {
      // 14px 深灰铝边 + 四角黑色塑料护角
      const b = 14 * s
      c.fillStyle = '#585D64'
      c.fillRect(0, 0, w, b)
      c.fillRect(0, h - b, w, b)
      c.fillRect(0, 0, b, h)
      c.fillRect(w - b, 0, b, h)
      c.fillStyle = 'rgba(255,255,255,0.22)'
      c.fillRect(b, b - 1.5 * s, w - b * 2, 1.5 * s)
      const k = 46 * s
      c.fillStyle = '#16181B'
      for (const [cx, cy, sx, sy] of [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]] as const) {
        c.beginPath()
        c.moveTo(cx, cy)
        c.lineTo(cx + sx * k, cy)
        c.quadraticCurveTo(cx + sx * k * 0.5, cy + sy * k * 0.5, cx, cy + sy * k)
        c.closePath()
        c.fill()
      }
    }
  } else {
    const g = c.createRadialGradient(w / 2, h * 0.4, 0, w / 2, h * 0.4, Math.max(w, h) * 0.75)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(1, 'rgba(0,0,0,0.06)')
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
  }
  c.restore()
}

export function boardMark(
  c: C,
  id: BoardMarkId,
  x: number,
  y: number,
  size: number,
  progress: number,
  color: string,
  text = ''
): void {
  const p = clamp01(progress)
  if (p <= 0) return
  c.save()
  c.translate(x, y)
  c.scale(size / 100, size / 100)
  const line = (points: Array<[number, number]>, width = 5): void => boardLine(c, points, color, width)
  const ellipse = (rx: number, ry: number): void => {
    c.beginPath()
    c.ellipse(0, 0, rx, ry, 0, -Math.PI / 2, Math.PI * 2 * p - Math.PI / 2)
    c.strokeStyle = color
    c.lineWidth = 5
    c.stroke()
  }
  const inkPath = (points: Array<[number, number]>): void => {
    const index = p * (points.length - 1)
    const n = Math.floor(index)
    const a = points[n]!,
      b = points[Math.min(n + 1, points.length - 1)]!
    line([...points.slice(0, n + 1), [a[0] + (b[0] - a[0]) * (index - n), a[1] + (b[1] - a[1]) * (index - n)]])
  }
  if (id === 'ring' || id === 'stamp') ellipse(id === 'ring' ? 48 : 36, id === 'ring' ? 24 : 36)
  if (id === 'stamp' || id === 'badge' || id === 'tag') {
    c.globalAlpha *= p
    if (id !== 'stamp') fillRR(c, { x: -48, y: -20, w: 96, h: 40 }, id === 'tag' ? 19 : 5, color)
    boardText(
      c,
      text || (id === 'stamp' ? '核对' : id === 'badge' ? '通过' : '要点'),
      0,
      0,
      74,
      22,
      id === 'stamp' ? color : '#fff',
      700,
      'center'
    )
  } else if (id === 'highlight' || id === 'stroke') {
    if (id === 'highlight') c.globalAlpha *= 0.35
    fillRR(c, { x: -48, y: id === 'highlight' ? -9 : -3, w: 96 * p, h: id === 'highlight' ? 18 : 6 }, 3, color)
  } else if (id === 'erase') {
    const cx = -43 + 87 * p
    fillRR(c, { x: -45, y: 6, w: 88 * p, h: 7 }, 2, '#e4e8df')
    fillRR(c, { x: cx - 15, y: -13, w: 32, h: 21 }, 5, color)
    fillRR(c, { x: cx + 5, y: -13, w: 12, h: 21 }, 5, '#ebe2cf')
  } else if (id === 'tape') {
    c.rotate(-0.16)
    c.globalAlpha *= p * 0.64
    fillRR(c, { x: -38, y: -12, w: 76, h: 24 }, 2, color)
    line(
      [
        [-32, -6],
        [32, -6]
      ],
      1.5
    )
  } else if (id === 'pin') {
    // 图钉：顶盖 + 收腰 + 底座 + 细针，斜着扎下去
    c.translate(0, -18 * (1 - p))
    c.rotate(0.55)
    line(
      [
        [0, 12],
        [0, 34]
      ],
      2.4
    )
    fillRR(c, { x: -16, y: 5, w: 32, h: 8 }, 4, color)
    c.beginPath()
    c.moveTo(-8, 6)
    c.lineTo(-10, -14)
    c.lineTo(10, -14)
    c.lineTo(8, 6)
    c.closePath()
    c.fillStyle = color
    c.fill()
    fillRR(c, { x: -14, y: -24, w: 28, h: 11 }, 5, color)
    boardLine(c, [[-9, -20], [3, -20]], 'rgba(255,255,255,0.6)', 2)
  } else if (id === 'clip') {
    inkPath([
      [-17, 21],
      [-26, -11],
      [-17, -29],
      [-3, -31],
      [11, -21],
      [17, 19],
      [10, 29],
      [0, 25],
      [-5, -14],
      [0, -17],
      [5, 8]
    ])
  } else if (id === 'wave' || id === 'pulse') {
    inkPath(
      id === 'wave'
        ? Array.from({ length: 33 }, (_, i) => [i * 3 - 48, Math.sin(i * 0.63) * 7])
        : [
          [-50, 4],
          [-22, 4],
          [-13, -7],
          [-4, 24],
          [7, -24],
          [18, 4],
          [50, 4]
        ]
    )
  } else if (id === 'arrow') {
    inkPath([
      [-46, 20],
      [-28, 8],
      [-8, -2],
      [16, -6],
      [43, -5],
      [25, -20],
      [43, -5],
      [27, 12]
    ])
  } else if (id === 'check')
    inkPath([
      [-30, -1],
      [-10, 19],
      [30, -24]
    ])
  else if (id === 'cross') {
    inkPath([
      [-24, -23],
      [25, 24]
    ])
    inkPath([
      [23, -22],
      [-24, 24]
    ])
  } else if (id === 'bolt')
    inkPath([
      [8, -36],
      [-23, 5],
      [0, 5],
      [-7, 36],
      [27, -7],
      [6, -7],
      [8, -36]
    ])
  else if (id === 'star')
    inkPath(
      Array.from({ length: 11 }, (_, i) => {
        const a = (i * Math.PI) / 5 - Math.PI / 2
        const r = i % 2 ? 17 : 38
        return [r * Math.cos(a), r * Math.sin(a)]
      })
    )
  else if (id === 'eyes') {
    c.globalAlpha *= p
    for (const j of [-19, 19]) {
      boardDot(c, j, 0, 14, '#f4f4e9')
      boardDot(c, j + 3 + 4 * Math.sin(p * 3), 1, 6, color)
    }
  } else if (id === 'bulb') {
    c.translate(0, -9)
    ellipse(21, 24)
    c.translate(0, 9)
    line(
      [
        [-10, 18],
        [10, 18]
      ],
      4
    )
    line(
      [
        [-7, 27],
        [7, 27]
      ],
      4
    )
  } else if (id === 'heart') {
    inkPath([
      [0, 31],
      [-30, 5],
      [-35, -12],
      [-26, -24],
      [-12, -24],
      [0, -12],
      [12, -24],
      [26, -24],
      [35, -12],
      [30, 5],
      [0, 31]
    ])
  } else if (id === 'fire') {
    inkPath([
      [0, 37],
      [-21, 24],
      [-26, 6],
      [-16, -13],
      [-8, -3],
      [7, -38],
      [23, -9],
      [28, 14],
      [20, 29],
      [0, 37]
    ])
    if (p > 0.75)
      line(
        [
          [-4, 24],
          [-9, 14],
          [4, 0],
          [12, 16],
          [8, 25]
        ],
        3
      )
  } else if (id === 'question' || id === 'exclaim') {
    c.globalAlpha *= p
    boardText(c, id === 'question' ? '?' : '!', 0, -2, 60, 77, color, 800, 'center')
  }
  c.restore()
}
