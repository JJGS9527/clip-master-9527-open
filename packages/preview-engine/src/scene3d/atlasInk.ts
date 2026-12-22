import type { AtlasFrame } from './atlasData'
import { rad, type Label } from './atlasMap'

function metric(m: number) {
  return m >= 999.99 ? Number((m / 1000).toFixed(1)) + ' 公里' : Math.round(m) + ' 米'
}
export function drawInk(
  f: AtlasFrame,
  canvas: HTMLCanvasElement,
  names: Label[],
  missing: boolean,
  occupied: [number, number, number][]
) {
  const c = canvas.getContext('2d')!
  const w = canvas.width,
    h = canvas.height,
    k = w / 1000,
    s = Math.min(k * (h > w ? 1.4 : 1), h / 560)
  const ink = '#183538',
    paper = '#fffdf3'
  const font = (sz: number, bold = 600) => {
    c.font = bold + ' ' + sz * s + 'px "' + f.font.replace(/["\\]/g, '') + '", "Microsoft YaHei",sans-serif'
  }
  const panel = (x: number, y: number, a: number, b: number, r: number, color: string) => {
    c.beginPath()
    c.roundRect(x, y, a, b, r * s)
    c.fillStyle = color
    c.fill()
  }
  const text = (str: string, x: number, y: number, color: string, limit = w) => {
    c.fillStyle = color
    c.fillText(str, x, y, limit)
  }
  c.clearRect(0, 0, w, h)
  c.textBaseline = 'middle'
  c.textAlign = 'left'
  if (f.hud) {
    const left = 23 * s,
      top = 23 * s
    font(22, 800)
    let len = c.measureText(f.title).width
    font(12)
    len += c.measureText(f.period).width
    len = Math.min(w * 0.74, len + 49 * s)
    if (f.title || f.period) {
      panel(left, top, len, 42 * s, 4, ink)
      panel(left, top, 4 * s, 42 * s, 1, f.accent)
      const tag = Math.min(len * 0.39, c.measureText(f.period).width)
      text(f.period, left + 14 * s, top + 22 * s, '#f2cc8d', tag)
      font(22, 800)
      text(f.title, left + tag + 26 * s, top + 21 * s, paper, len - tag - 34 * s)
    }
    if (f.note) {
      font(10.5)
      const noteW = Math.min(w * 0.76, c.measureText(f.note).width + 18 * s)
      const y = top + (f.title || f.period ? 46 : 0) * s
      panel(left, y, noteW, 21 * s, 3, '#fffdf3ef')
      text(f.note, left + 9 * s, y + 10.5 * s, ink, noteW - 14 * s)
    }
    const cx = w - 48 * s,
      cy = 48 * s
    c.save()
    c.translate(cx, cy)
    c.beginPath()
    c.arc(0, 0, 22 * s, 0, Math.PI * 2)
    c.fillStyle = '#fffdf3ee'
    c.fill()
    c.rotate(-Math.atan2(Math.sin(f.bearing * rad), Math.cos(f.bearing * rad) * Math.cos(f.tilt * rad)))
    c.textAlign = 'center'
    font(9, 900)
    text('N', 0, -13 * s, ink)
    for (const side of [-1, 1]) {
      c.beginPath()
      c.moveTo(0, -7 * s)
      c.lineTo(side * 7 * s, 13 * s)
      c.lineTo(0, 9 * s)
      c.fillStyle = side < 0 ? f.accent : ink
      c.fill()
    }
    c.restore()
    const unit = 10 ** Math.floor(Math.log10(f.span * 0.13))
    const bar = unit * ([5, 2, 1].find((n) => n * unit <= f.span * 0.13) ?? 1)
    const bw = (w * bar) / f.span
    panel(left, h - 64 * s, Math.max(116 * s, bw + 20 * s), 46 * s, 3, '#fffef5ed')
    font(10, 700)
    text('横向 ' + metric(f.span), left + 10 * s, h - 52 * s, ink)
    c.fillStyle = ink
    c.fillRect(left + 10 * s, h - 35 * s, bw, 3 * s)
    for (const x of [0, bw]) c.fillRect(left + 10 * s + x, h - 39 * s, 1.25 * s, 7 * s)
    font(8.5)
    text(metric(bar), left + 10 * s, h - 25 * s, ink)
  }
  font(8.6, 500)
  const copy = 'OpenFreeMap  ·  © OpenMapTiles  ·  © OpenStreetMap contributors'
  const copyW = Math.min(w, c.measureText(copy).width + 16 * s)
  panel(w - copyW, h - 15 * s, copyW, 15 * s, 0, '#fffef5dd')
  text(copy, w - copyW + 8 * s, h - 7.5 * s, ink, copyW - 12 * s)
  if (missing) {
    font(15)
    text('当前中心超出已下载地图，请重新取图', 24 * s, h * 0.24, '#983216')
  }
  const boxes = occupied.map(([x, y, r]) => [w / 2 + x * k, h / 2 - y * k, 2 * r * k, 2 * r * k])
  const printed = new Set<string>()
  c.textAlign = 'center'
  const ratio = Math.max(0.5, f.labelSize / 100)
  const count = f.span > 26000 ? 10 : f.span > 5000 ? 8 : 6
  const priority = (item: Label) => item[3] + (item[3] >= 0 && /[\u3400-\u9fff]/.test(item[2]) ? -0.4 : 0)
  for (const [dx, dy, name, rank, color] of names.sort((a, b) => priority(a) - priority(b))) {
    const custom = rank < 0
    if (
      !custom &&
      (!f.labels ||
        printed.has(name) ||
        printed.size >= count ||
        f.span < 460 ||
        /^(Ấp|Khu phố|Phường)\s*\d+|^\d+邑$/i.test(name.trim().normalize('NFC')))
    )
      continue
    if (!custom && name === '胡志明市' && f.title.includes('西贡')) continue
    const x0 = w / 2 + dx * k,
      y0 = h / 2 - dy * k
    const size = (custom ? 15 : rank === 0 ? 14 : rank === 3 ? 10.5 : 12) * ratio
    font(size, custom ? 800 : rank <= 1 ? 700 : 500)
    const a = Math.min(c.measureText(name).width + 16 * s * ratio, w * 0.32),
      b = (size + 10 * ratio) * s
    if (x0 < 0 || x0 > w || y0 < 0 || y0 > h) continue
    // 引线的末端停在角色轮廓外，地名卡片优先在标记上方或两侧留白处排布。
    const choices = custom
      ? [
          [0, -1],
          [-1, -1],
          [1, -1],
          [-1, 0],
          [1, 0],
          [0, 1]
        ]
      : [[0, 0]]
    // 近景很密时，手动标注继续向外寻找空位，自动地名仍在地理锚点就近排版。
    if (custom) {
      for (const distance of [1.65, 2.35, 3.1, 4.2, 5.4]) {
        for (const dir of [0, -0.5, 0.5, -1, 1]) {
          choices.push([dir * distance, -distance])
        }
        choices.push([-distance, 0], [distance, 0], [-distance, -0.65], [distance, -0.65], [0, distance])
      }
    }
    let x = 0,
      y = 0,
      valid = false
    let fallback: [number, number] | undefined
    for (const [u, v] of choices) {
      x = x0 + u * (a / 2 + 27 * s)
      y = y0 + v * (b / 2 + 30 * s)
      if (x - a / 2 < 10 * s || x + a / 2 > w - 10 * s || y - b / 2 < 10 * s || y + b / 2 > h * 0.8) continue
      if (f.hud && y - b / 2 < 94 * s && (x - a / 2 < w * 0.38 || x + a / 2 > w - 82 * s)) continue
      const overlaps = ([cx, cy, l, m]: number[]) => Math.abs(x - cx) < (a + l) / 2 + 8 * s && Math.abs(y - cy) < (b + m) / 2 + 8 * s
      if (boxes.some((rect, i) => i >= occupied.length && overlaps(rect))) continue
      if (custom && !fallback && v <= -1) fallback = [x, y]
      if (boxes.some(overlaps)) continue
      valid = true
      break
    }
    if (!valid) {
      if (!fallback) continue
      x = fallback[0]
      y = fallback[1]
    }
    boxes.push([x, y, a, b])
    printed.add(name)
    if (custom) {
      const length = Math.hypot(x - x0, y - y0)
      const ux = (x - x0) / length,
        uy = (y - y0) / length
      let skip = 4 * s
      for (const [ox, oy, rr] of occupied) {
        const ax = w / 2 + ox * k - x0,
          ay = h / 2 - oy * k - y0,
          r = rr * k
        const along = ax * ux + ay * uy,
          d = Math.abs(ax * uy - ay * ux)
        if (d < r && along + r > 0 && Math.hypot(ax, ay) <= r + 4 * s) skip = Math.max(skip, along + Math.sqrt(r * r - d * d))
      }
      if (skip < length - b / 2) {
        c.beginPath()
        c.moveTo(x0 + skip * ux, y0 + skip * uy)
        c.lineTo(x, y)
        c.lineCap = 'round'
        c.strokeStyle = paper
        c.lineWidth = 3.4 * s
        c.stroke()
        c.strokeStyle = color || ink
        c.lineWidth = 1.6 * s
        c.stroke()
      }
      panel(x - a / 2 - 1 * s, y - b / 2 - 1 * s, a + 2 * s, b + 2 * s, 4, paper)
      panel(x - a / 2, y - b / 2, a, b, 3, color || ink)
      text(name, x, y, paper, a - 8 * s)
    } else {
      c.lineWidth = 3 * s * ratio
      c.strokeStyle = '#fffdf4eb'
      c.lineJoin = 'round'
      c.strokeText(name, x, y, a - 8 * s)
      text(name, x, y, rank === 2 ? '#236384' : rank === 3 ? '#715737' : ink, a - 8 * s)
    }
  }
}
