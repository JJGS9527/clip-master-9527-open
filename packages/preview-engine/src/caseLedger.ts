/** 新案卷的局部画布为 920 × 880。纸张、装订、笔迹、日历、计算和结果均由时间线数据驱动。 */
import { lineText as text, paperGrain, rule, noteMark } from './casePaper'
import { clamp01 as sat, type Ctx } from './fxWgKit'
import { evidenceObject } from './caseObjects'
import { effectFont } from './effectFonts'
export type Desk = {
  title: string
  a: string
  b: string
  note: string
  result: string
  other: string
  label: string
  startDate: string
  endDate: string
  ticks: number
  symbol: string
  leftIcon: string
  rightIcon: string
  ratio: number
  font: string
  ts: number
  bs: number
  color: string
  ink: string
  paper: string
  gold: string
  p: number
  q: number
  r: number
  motion: number
  weight: number
  grain: number
  angle: number
  shade: number
}
const alpha = (c: Ctx, k: number, fn: () => void) => {
  c.save()
  c.globalAlpha *= sat(k)
  fn()
  c.restore()
}
function round(c: Ctx, x: number, y: number, w: number, h: number, r: number, color: string | CanvasGradient) {
  c.fillStyle = color
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fill()
}
function clip(c: Ctx, x: number, y: number, w: number, h: number) {
  c.beginPath()
  c.rect(x, y, w, h)
  c.clip()
}
export function mix(a: string, b: string, t: number) {
  const ch = (s: string, k: number) => parseInt(s.slice(k, k + 2), 16)
  return (
    '#' +
    [1, 3, 5]
      .map((k) =>
        Math.round(ch(a, k) * (1 - t) + ch(b, k) * t)
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  )
}
const toned = (c: Ctx, x1: number, y1: number, x2: number, y2: number, colors: string[]) => {
  const g = c.createLinearGradient(x1, y1, x2, y2)
  colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v))
  return g
}
const metal = (c: Ctx, x: number, w: number) =>
  toned(c, x, 0, x + w, 10, ['#604631', '#f8e9b4', '#aa8c60', '#fff6d6', '#74604a'])
function fastener(c: Ctx, x: number, y: number, z: number) {
  c.save()
  c.translate(x, y)
  c.scale(z, z)
  c.rotate(-0.09)
  c.lineCap = 'round'
  c.lineWidth = 7
  const shape = new Path2D('M19 39 V101 A15 15 0 1 1 -11 101 V8 A20 20 0 0 1 29 8 V92')
  c.strokeStyle = 'rgba(27,22,18,.38)'
  c.translate(4, 5)
  c.stroke(shape)
  c.translate(-4, -5)
  c.strokeStyle = '#524437'
  c.stroke(shape)
  c.strokeStyle = metal(c, -14, 45)
  c.lineWidth = 5
  c.stroke(shape)
  c.restore()
}
function grain(c: Ctx, x: number, y: number, w: number, h: number, k: number) {
  c.save()
  c.translate(x, y)
  paperGrain(c, w, h, k)
  c.restore()
}
// 一束窗光掠过页边，保留中心的阅读对比度。
function windowLight(c: Ctx, d: Desk, x: number, y: number, w: number, h: number) {
  c.save()
  clip(c, x, y, w, h)
  const m = d.motion * 46
  const g = c.createLinearGradient(x + 30 + m, y + 90, x + w + m, y + h)
  for (const [at, col] of [
    [0, '#6551373d'],
    [0.109, '#795d4321'],
    [0.129, '#fff1c52a'],
    [0.17, '#fff3cd1d'],
    [0.2, '#54433213'],
    [0.232, '#ffd99006'],
    [0.71, '#ffffff00'],
    [0.85, '#f7dc9a19'],
    [0.885, '#1729311a'],
    [1, '#14253030']
  ] as const)
    g.addColorStop(at, col)
  c.fillStyle = g
  c.fillRect(x, y, w, h)
  c.restore()
}
function folder(c: Ctx, d: Desk, w: number, h: number) {
  c.save()
  c.translate(460, 443)
  c.rotate((d.angle * Math.PI) / 180 + d.motion * 0.009 + (1 - d.p) * 0.09)
  const x = -w / 2,
    y = -h / 2
  c.translate(x, y + 28 * (1 - d.p))
  c.shadowColor = 'rgba(21,13,8,' + d.shade + ')'
  c.shadowOffsetY = 14
  c.shadowOffsetX = 3
  c.shadowBlur = 26
  c.save()
  c.rotate(-0.046)
  const cover = toned(c, 0, 0, w, h, [mix(d.gold, d.ink, 0.48), mix(d.gold, d.ink, 0.21), mix(d.gold, d.ink, 0.53)])
  round(c, -16, 12, w + 26, h + 34, 9, cover)
  round(c, 22, -20, 239, 66, 11, cover)
  c.shadowColor = 'transparent'
  c.fillStyle = cover
  c.fillRect(17, 0, 228, 28)
  grain(c, -16, 12, w + 26, h + 34, d.grain)
  c.restore()
  for (const [k, col] of [
    [0.024, d.ink],
    [-0.014, '#c7baa1'],
    [0.007, '#e3d6b9'],
    [0, d.paper]
  ] as const) {
    c.save()
    c.rotate(k)
    c.shadowBlur = k === 0 ? 14 : 6
    c.shadowOffsetY = 6
    round(c, 0, 0, w, h, 2, col)
    c.restore()
  }
  c.shadowColor = 'transparent'
  grain(c, 0, 0, w, h, d.grain)
  const crease = c.createLinearGradient(0, h * 0.59, 0, h * 0.59 + 20)
  crease.addColorStop(0, '#ffffff00')
  crease.addColorStop(0.44, '#ffffff19')
  crease.addColorStop(0.57, '#775d4018')
  crease.addColorStop(1, '#00000000')
  c.fillStyle = crease
  c.fillRect(2, h * 0.59, w - 4, 20)
  fastener(c, w - 91, -4, 0.91)
}
function finish(c: Ctx, d: Desk, w: number, h: number) {
  windowLight(c, d, 0, 0, w, h)
  c.restore()
}
// 批注使用笔迹与活字，避免生成真实公章、编号、签名。
function mark(c: Ctx, x: number, y: number, w: number, progress: number, d: Desk) {
  c.save()
  clip(c, x - 4, y - 12, (w + 12) * sat(progress), 75)
  c.globalAlpha *= 0.53
  c.fillStyle = d.gold
  c.beginPath()
  c.moveTo(x, y + 6)
  c.lineTo(x + w - 5, y)
  c.lineTo(x + w, y + 22)
  c.lineTo(x + 3, y + 29)
  c.fill()
  c.restore()
}
function dossier(c: Ctx, d: Desk) {
  const { title, a, b, result, label, font, ts, bs, p, q, r, weight, ink, color } = d
  const W = 775,
    H = 758
  folder(c, d, W, H)
  text(c, label, 64, 84, 530, 32 * bs, color, 'heavy')
  text(c, title, 64, 200, 650, 80 * ts, ink, font)
  rule(c, 64, 284, 64 + 644 * p, 284, ink, weight)
  rule(c, 64, 294, 64 + 644 * p, 294, ink, 1)
  for (const [str, at, k] of [
    [a, 393, p],
    [b, 501, q]
  ] as const) {
    alpha(c, k, () => {
      const w = width(c, str, 50 * bs, 'heavy', 643)
      if (str === b) mark(c, 61, at + 4, w + 12, k, d)
      text(c, str, 64, at + (1 - k) * 14, 643, 50 * bs, ink)
    })
  }
  alpha(c, r, () => {
    const w = text(c, result, W - 70, 641, 584, 56 * bs, color, font, 'right')
    noteMark(c, W - 70 - w, 679, w, color, r, weight * 2)
  })
  finish(c, d, W, H)
}
function width(c: Ctx, str: string, size: number, font: string, max: number) {
  c.font = effectFont(font, size)
  return Math.min(max, c.measureText(str).width)
}
// 一行把数字与单位分开排，避免把“4个月工资”整行压成细小字。
export function figure(
  c: Ctx,
  value: string,
  cx: number,
  cy: number,
  w: number,
  size: number,
  ink: string,
  gold: string,
  font: string,
  align: 'left' | 'center' | 'right' = 'center'
) {
  const m = value.match(/^([\d,]+(?:\.\d+)?|N)(.*)$/u)
  if (!m || !m[1] || m[1].length > 8) return text(c, value, cx, cy, w, size * 0.58, gold, font, align)
  const n = m[1],
    unit = m[2]!.trim(),
    h = size * 0.35
  const a = width(c, n, size, 'fraunces', 10000),
    b = width(c, unit, h, font, 10000)
  const all = a + (unit ? b + size * 0.073 : 0),
    z = Math.min(1, w / all)
  c.save()
  c.translate(cx - (align === 'center' ? 0.5 : align === 'right' ? 1 : 0) * all * z, cy)
  c.scale(z, z)
  text(c, n, 0, 0, a + 7, size, gold, 'fraunces')
  if (unit) text(c, unit, a + size * 0.073, size * 0.17, b + 4, h, ink, font)
  c.restore()
  return all * z
}
function timeStrip(c: Ctx, d: Desk) {
  const { a, b, title, startDate, endDate, result, ts, bs, ink, font, color, p, q, r, ratio, weight, gold, paper } = d
  const x = 58,
    w = 724,
    div = w * ratio,
    qty = Math.round(d.ticks)
  c.save()
  c.translate(460, 436 + 38 * (1 - p))
  c.rotate((d.angle * Math.PI) / 180 + d.motion * 0.011)
  c.translate(-420, -380)
  // 双簧圈台历，首段与余期在同一张月格上累积。
  c.save()
  c.shadowColor = 'rgba(18,16,12,' + d.shade + ')'
  c.shadowOffsetY = 20
  c.shadowBlur = 28
  round(c, 0, 47, 840, 712, 15, mix(ink, paper, 0.12))
  c.restore()
  for (let i = 6; i >= 0; i--)
    round(
      c,
      13 - i * 0.9,
      54 + i * 3,
      814 + i * 1.8,
      665,
      7,
      i === 0 ? paper : i % 2 ? mix(ink, paper, 0.68) : mix(ink, paper, 0.91)
    )
  round(c, 11, 39, 818, 175, 7, toned(c, 0, 0, 826, 205, [mix(ink, gold, 0.22), ink, mix(ink, paper, 0.13)]))
  for (let i = 0; i < 13; i++) {
    const a = 64 + i * 59
    c.beginPath()
    c.arc(a, 87, 10, 0, 6.284)
    c.fillStyle = '#11191c'
    c.fill()
    c.save()
    c.translate(a, 0)
    c.shadowColor = 'rgba(16,18,17,.62)'
    c.shadowBlur = 4
    c.shadowOffsetX = 3
    c.beginPath()
    c.moveTo(0, 86)
    c.bezierCurveTo(9, 18, 3, 5, -1, 5)
    c.quadraticCurveTo(-9, 1, -11, 38)
    c.strokeStyle = metal(c, -6, 13)
    c.lineWidth = 10
    c.lineCap = 'round'
    c.stroke()
    c.restore()
  }
  text(c, title, 420, 148, 702, 63 * ts, paper, font, 'center')
  const date = (str: string, cx: number, at: number, delay: number) => {
    if (!str) return
    const active = easeAt(delay)
    c.save()
    c.translate(cx, at)
    const bg = mix(paper, ink, 0.067)
    round(c, -169, -55, 338, 113, 5, bg)
    alpha(c, active, () => text(c, str, 0, 0, 315, 44 * bs, ink, 'heavy', 'center'))
    // 纸页绕上边翻过去，背面始终留白。
    if (active < 1) {
      const height = 112 * Math.cos(active * Math.PI * 0.5)
      c.fillStyle = toned(c, 0, -55, 0, -55 + height, [mix(ink, paper, 0.7), paper])
      c.fillRect(-169, -55, 338, height)
      rule(c, -166, -55 + height, 166, -55 + height, color, weight)
    }
    c.restore()
  }
  date(startDate, 225, 307, p)
  date(endDate, 615, 307, q)
  const y = startDate || endDate ? 417 : 343
  const enabled = (div * p + (w - div) * q) / w
  // 未知量不显示示例月份数。只比较两个时段或两个事件。
  if (!qty) {
    round(c, x, y - 22, w, 51, 4, mix(paper, ink, 0.13))
    if (p > 0) round(c, x, y - 22, div * p, 51, 4, ink)
    if (q > 0) round(c, x + div, y - 22, (w - div) * q, 51, 4, mix(gold, ink, 0.21))
  }
  for (let i = 0; i < qty; i++) {
    const left = x + (w * i) / qty + 2
    const on = sat((enabled - i / qty) * qty)
    round(c, left, y - 22, w / qty - 4, 51, 4, mix(paper, ink, 0.13))
    if (on > 0) round(c, left, y - 22, (w / qty - 4) * on, 51, 4, (i + 0.5) / qty < ratio ? ink : mix(gold, ink, 0.21))
  }
  const cut = x + div
  rule(c, cut, y - 36, cut, y + 43, color, weight)
  text(c, a, x + div / 2, y + 97, div - 14, 47 * bs, ink, 'heavy', 'center')
  alpha(c, q, () => text(c, b, cut + (w - div) / 2, y + 97, w - div - 14, 47 * bs, color, 'heavy', 'center'))
  alpha(c, r, () => {
    const m = text(c, result, 420, 633 + 16 * (1 - r), 704, 60 * bs, color, font, 'center')
    noteMark(c, (840 - m) / 2, 676, m, color, r, weight * 1.8)
  })
  grain(c, 13, 212, 814, 500, d.grain)
  windowLight(c, d, 13, 80, 814, 636)
  c.restore()
}
const easeAt = (x: number) => x * x * (3 - 2 * x)
function wages(c: Ctx, d: Desk, x: number, y: number, show: number, index: number, scale: number) {
  const { gold, ink, paper } = d
  const metalShadow = mix(gold, ink, 0.73)
  const edge = toned(c, -79, 0, 79, 0, [metalShadow, gold, mix(gold, paper, 0.4), mix(gold, ink, 0.36), gold, metalShadow])
  c.save()
  c.translate(x, y)
  c.scale(scale, scale)
  alpha(c, d.shade * show, () => {
    c.fillStyle = '#142127'
    c.beginPath()
    c.ellipse(-5, 7, 88, 22, 0, 0, Math.PI * 2)
    c.fill()
  })
  for (let i = 0; i < 6; i++) {
    const f = easeAt(sat(show * 2 - i * 0.2))
    if (!f) continue
    c.save()
    c.globalAlpha *= f
    c.translate(1.4 * Math.sin(i * 5.3 + index), -i * 21 - 60 * (1 - f))
    c.beginPath()
    c.moveTo(-80, -26)
    c.lineTo(80, -26)
    c.lineTo(80, -6)
    c.ellipse(0, -6, 80, 20, 0, 0, Math.PI)
    c.closePath()
    c.fillStyle = edge
    c.fill()
    for (let j = 1; j < 32; j++) {
      const t = (j * Math.PI) / 32,
        xx = 80 * Math.cos(t),
        yy = 20 * Math.sin(t)
      rule(c, xx, yy - 22, xx, yy - 10, metalShadow, 1.25)
    }
    c.beginPath()
    c.ellipse(0, -26, 80, 20, 0, 0, Math.PI * 2)
    c.fillStyle = toned(c, 0, -46, 0, -6, [gold, mix(gold, paper, 0.53), mix(gold, ink, 0.25)])
    c.fill()
    c.strokeStyle = mix(gold, paper, 0.5)
    c.lineWidth = 1.6
    c.stroke()
    c.beginPath()
    c.ellipse(0, -26, 62, 13, 0, 0, Math.PI * 2)
    c.strokeStyle = mix(ink, gold, 0.63)
    c.stroke()
    c.restore()
  }
  c.restore()
}
function mathPage(c: Ctx, d: Desk) {
  const { a, b, title, result, ts, bs, ink, font, p, q, r, weight, paper, gold } = d
  // 仅按明确的月份数画等量堆叠，约定工资不参与金额运算。
  const count = Number(result.match(/^(?:额外)?([1-6])个月(?:工资)?$/u)?.[1] ?? 0)
  c.save()
  c.translate(460, 440)
  c.rotate((d.angle * Math.PI) / 180)
  c.translate(-460, -440)
  c.shadowColor = 'rgba(8,16,21,' + d.shade + ')'
  c.shadowBlur = 12
  c.shadowOffsetY = 4
  text(c, title, 460, 82, 835, 79 * ts, paper, font, 'center')
  text(c, a, 460, 240, 826, 57 * bs, gold, 'heavy', 'center')
  alpha(c, q, () => text(c, b, 460, 329 + (1 - q) * 24, 837, 47 * bs, paper, 'heavy', 'center'))
  c.shadowColor = 'transparent'
  const maxWidth = 738
  const unit = Math.min(192, maxWidth / Math.max(1, count))
  if (count > 0) {
    const pre = count === 4 ? 2 : count === 2 ? 1 : 0
    for (let i = 0; i < count; i++) {
      const v = i < pre ? p : pre ? sat((q - 0.42) / 0.58) : q
      // 余下各组从乘数或第二年的原话开始出现，逐枚累加。
      const f = sat(v * 1.38 - (i < pre ? i : i - pre) * 0.078)
      const anchor = i < pre ? pre + (count - pre) * easeAt(q) : count
      const center = (i - (anchor - 1) / 2) * unit
      wages(c, d, 460 + center, 552, f, i, unit / 188)
    }
  } else {
    evidenceObject(c, d.symbol || 'coins', 460, 492, 1.14, p, d.motion, ink, paper, gold, weight)
  }
  rule(c, 90, 601, 90 + 740 * p, 601, mix(paper, ink, 0.48), weight * 0.63)
  alpha(c, r, () => {
    c.save()
    clip(c, 25, 608, 870, 244)
    c.shadowColor = 'rgba(9,15,16,' + d.shade + ')'
    c.shadowBlur = 12
    figure(c, result, 460, 715 + 113 * (1 - r), 817, 215 * bs, paper, gold, font)
    c.restore()
  })
  grain(c, 0, 0, 920, 880, d.grain * 0.52)
  c.restore()
}
function choices(c: Ctx, d: Desk) {
  const { title, a, b, other, ts, bs, ink, font, color, p, q, weight, gold, paper } = d
  text(c, title, 460, 106, 852, 88 * ts, paper, font, 'center')
  for (const [str, x, k, icon, dir] of [
    [a, 236, p, d.leftIcon || 'calendar', -1],
    [b, 684, sat((q - 0.42) / 0.58), d.rightIcon || 'coins', 1]
  ] as const) {
    alpha(c, k, () => {
      const spread = easeAt(q)
      const size = dir < 0 ? 1 + 0.112 * (1 - spread) : 1
      // 先让第一种方式占据中心，第二种出现时给它让位。
      c.save()
      c.translate(dir < 0 ? 460 + (x - 460) * spread : x + dir * 125 * (1 - spread), 494 + (1 - k) * 33)
      c.scale(size, size)
      c.rotate(((d.angle + dir * (2.3 + d.motion * 0.6 + 5 * (1 - k))) * Math.PI) / 180)
      c.shadowColor = 'rgba(18,15,11,' + d.shade + ')'
      c.shadowOffsetY = 12
      c.shadowBlur = 20
      round(c, -187, -268, 374, 556, 6, mix(paper, gold, 0.65))
      c.shadowColor = 'transparent'
      round(c, -191, -276, 382, 546, 5, paper)
      for (let i = 0; i < 11; i++) {
        c.beginPath()
        c.arc(-159 + 32 * i, -249, 6, 0, Math.PI * 2)
        c.fillStyle = color
        c.fill()
      }
      evidenceObject(c, icon, 0, -94, 1.17, 1, d.motion, paper, ink, color, weight)
      const parts = str.split('/')
      for (let i = 0; i < parts.length; i++) {
        const sz = (i === 0 ? 58 : 45) * bs
        text(
          c,
          parts[i]!,
          0,
          115 + (i - (parts.length - 1) * 0.5) * 91,
          342,
          sz,
          i === 0 ? ink : color,
          i === 0 ? font : 'heavy',
          'center'
        )
      }
      grain(c, -190, -273, 380, 541, d.grain)
      windowLight(c, d, -190, -273, 380, 541)
      c.restore()
    })
  }
  alpha(c, sat((q - 0.66) * 3), () => {
    c.fillStyle = ink
    c.beginPath()
    c.arc(460, 490, 57, 0, Math.PI * 2)
    c.fill()
    c.strokeStyle = gold
    c.lineWidth = weight
    c.stroke()
    text(c, other, 460, 490, 85, 47 * bs, paper, font, 'center')
  })
}
function verdict(c: Ctx, d: Desk) {
  const { title, a, b, result, ts, bs, ink, font, color, p, q, r, weight } = d
  const W = 807,
    H = 763
  folder(c, d, W, H)
  text(c, title, 65, 118, 645, 65 * ts, ink, font)
  text(c, a, 67, 292, 674, 49 * bs, ink)
  alpha(c, q, () => {
    const len = width(c, b, 54 * bs, 'heavy', 665)
    mark(c, 65, 411, len + 7, q, d)
    text(c, b, 67, 404, 665, 54 * bs, ink)
  })
  rule(c, 65, 505, 65 + 671 * p, 505, ink, weight * 0.7)
  alpha(c, r, () => {
    const m = text(c, result, W / 2, 620 + 22 * (1 - r), 677, 95 * bs, color, font, 'center')
    noteMark(c, (W - m) * 0.5, 694, m, color, r, weight * 2)
  })
  finish(c, d, W, H)
}
function compare(c: Ctx, d: Desk) {
  const { title, a, b, result, other, ts, bs, ink, font, gold, paper, p, q, r, weight } = d
  text(c, title, 460, 94, 846, 87 * ts, paper, font, 'center')
  // 处理结果依次落在两条独立凭条上。保留第一条供对照。
  for (const [i, str, amount, y, k] of [
    [0, a, result, 335, p],
    [1, b, other, 665, q]
  ] as const) {
    alpha(c, k, () => {
      c.save()
      c.translate(460 + 88 * (1 - k) * (i ? -1 : 1), y + (i ? 0 : 132 * (1 - easeAt(q))))
      c.rotate(((d.angle + (i ? 1 : -1) * (0.75 + d.motion * 0.6)) * Math.PI) / 180)
      c.shadowColor = 'rgba(19,15,12,' + d.shade + ')'
      c.shadowOffsetY = 9
      c.shadowBlur = 22
      const bg = i ? mix(ink, paper, 0.09) : paper
      round(c, -412, -134, 824, 270, 4, bg)
      c.shadowColor = 'transparent'
      const col = i ? paper : ink,
        hot = i ? gold : d.color
      grain(c, -410, -133, 821, 268, d.grain)
      rule(c, -412, -134, -412, 135, i ? gold : d.color, weight * 3)
      text(c, str, -358, -61, 712, 48 * bs, col, 'heavy')
      alpha(c, i === 0 ? p : r, () => {
        const len = text(c, amount, 365, 48 + 22 * (1 - (i ? r : p)), 724, 81 * bs, hot, font, 'right')
        if (i === 1) noteMark(c, 364 - len, 101, len, hot, r, weight * 1.8)
      })
      windowLight(c, d, -411, -132, 822, 265)
      c.restore()
    })
  }
}
export const CASE_DESK = { file: dossier, time: timeStrip, math: mathPage, fork: choices, ruling: verdict, compare }
