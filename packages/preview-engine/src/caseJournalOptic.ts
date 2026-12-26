/** 法理透镜。自然光透射、厚玻璃棱柱、真实比例量尺与两种适用路径。 */
import {
  stack,
  alpha,
  grad,
  clip,
  rect,
  oval,
  line,
  poly,
  photo,
  mix,
  text,
  price,
  scaled,
  forkText,
  portrait,
  motif,
  note,
  ease,
  type J
} from './caseJournalKit'
function cast(j: J, x: number, y: number, w: number, h: number) {
  const { c, accent, ink, n } = j
  stack(c, () => {
    c.translate(x, y)
    c.transform(1, -0.036, -1.22, 1, 0, 0)
    const g = c.createRadialGradient(0, 0, 1, 0, 0, w * 0.54)
    const tone = mix(ink, accent, 0.52)
    g.addColorStop(0, tone + '87')
    g.addColorStop(0.4, tone + '42')
    g.addColorStop(0.65, accent + '22')
    g.addColorStop(1, accent + '00')
    c.scale(1, h / w)
    c.globalAlpha *= n('density', 0.78)
    rect(c, -w * 0.56, -w * 0.56, w * 1.12, w * 1.12, g)
  })
}
/** 正交投影到台面。高度是独立可动画量，顶面 / 侧壁 / 内部反光分别随高度和观察位置计算。 */
function prism(j: J, x: number, base: number, w: number, h: number, depth: number, tint: number) {
  const { c, accent, ink, paper, motion, n, weight } = j
  const dx = depth * (0.79 + 0.07 * motion),
    dy = depth * 0.51
  const rear = base - h,
    stone = mix('#EFF5EE', accent, 0.12 + 0.64 * tint)
  const dark = mix(ink, accent, 0.3 + tint * 0.27)
  const white = '#FFFFFF'
  const side = grad(c, x + w, base, x + w + dx, base - dy, [
    stone,
    [0.06, dark],
    [0.19, mix(accent, ink, 0.15)],
    [0.78, mix(dark, stone, 0.18)],
    [0.94, stone],
    accent
  ])
  const face = grad(c, x, base, x + w, rear, [
    mix(ink, accent, 0.65),
    [0.035, accent],
    [0.115, mix(stone, accent, 0.12)],
    [0.37, stone],
    [0.74, mix(stone, paper, 0.33)],
    [0.94, mix(stone, accent, tint * 0.6)],
    dark
  ])
  const top = grad(c, x, rear, x + w, rear - dy, [stone, mix(white, accent, 0.14), white, stone])
  cast(j, x + w * 0.48, base + 2, w * 2.2, h * 0.57)
  alpha(c, n('density', 0.87), () => {
    poly(
      c,
      [x, base, x + w, base, x + w + dx + depth * 0.91, base + dy * 1.3, x + depth * 1.33, base + dy * 1.3],
      grad(c, x, base, x, base + dy * 1.4, [accent + '6C', accent + '00'])
    )
    poly(c, [x + w, rear, x + w + dx, rear - dy, x + w + dx, base - dy, x + w, base], side, dark + '77', 1.2)
    rect(c, x, rear, w, h, face, 2)
    poly(c, [x, rear, x + dx, rear - dy, x + w + dx, rear - dy, x + w, rear], top, white + 'D5', weight * 0.46)
    const shine = 0.31 + 0.24 * j.progress
    poly(
      c,
      [x + 4, rear, x + w * 0.25, rear, x + w * shine, base - 7, x + w * (shine - 0.18), base - 7],
      grad(c, x, rear, x + w, base, ['#FFFFFF29', '#FFFFFF7C', '#FFFFFF08'])
    )
    line(c, x + 3, rear + 5, x + 3, base - 3, white + 'C8', weight * 0.74)
    line(c, x + w - 2, rear + 3, x + w - 2, base - 4, white + 'F1', weight)
    line(c, x + 4, base - 7, x + w - 6, base - 7, accent + '70', weight)
    line(c, x, rear + 4, x + w, rear + 4, white + 'D7', weight * 0.76)
    line(c, x + dx, rear - dy + 4, x + w + dx, rear - dy + 4, accent + '65', weight * 0.58)
  })
}
function movingRay(j: J, x: number, y: number, w: number, h: number) {
  const { c, progress, n } = j
  const a = w * (0.18 + 0.64 * progress)
  alpha(c, n('glint', 0.34), () =>
    rect(
      c,
      x,
      y,
      w,
      h,
      grad(c, x + a - w * 0.24, y, x + a + w * 0.24, y + h * 0.23, [
        '#FFFFFF00',
        '#FFFFFF76',
        '#FFFFFF0D',
        '#FFFFFFC8',
        '#FFFFFF00'
      ])
    )
  )
}
function sculpture(j: J) {
  const { c, A, B, tall, accent, ink, base, src, z, n, a, b, title, am, p, q, ts, bs, font } = j
  const high = tall ? 170 : B * 0.074,
    ph = tall ? 744 : B * 0.822
  const ww = tall ? A : A * 0.766,
    x = tall ? 0 : A - ww
  if (src.plate) {
    stack(c, () => {
      clip(c, x, high, ww, ph)
      photo(c, src.plate, [x, high, ww, ph], z, n('focus', 0.55), 0.48)
      if (tall) {
        rect(c, 0, high, A, 147, grad(c, 0, high, 0, high + 147, [base, base + '00']))
        rect(c, 0, high + ph - 122, A, 124, grad(c, 0, high + ph - 122, 0, high + ph, [base + '00', base]))
      } else {
        rect(
          c,
          x,
          high,
          ww * 0.42,
          ph,
          grad(c, x, 0, x + ww * 0.42, 0, [base, [0.28, base + 'F8'], [0.65, base + '8A'], base + '00'])
        )
        rect(c, A - ww * 0.094, high, ww * 0.094, ph, grad(c, A - ww * 0.094, 0, A, 0, [base + '00', base]))
        rect(c, x, high, ww, ph * 0.127, grad(c, 0, high, 0, high + ph * 0.127, [base, base + '00']))
        rect(c, x, high + ph * 0.789, ww, ph * 0.212, grad(c, 0, high + ph * 0.789, 0, high + ph, [base + '00', base]))
      }
      alpha(c, n('wash', 0.038), () => rect(c, x, high, ww, ph, base))
      movingRay(j, x, high, ww, ph)
    })
  } else {
    prism(j, A * (tall ? 0.345 : 0.62), B * 0.68, A * 0.27, B * 0.26, 108, 0.66)
  }
  const ax = tall ? A * 0.5 : A * 0.056,
    align = tall ? 'center' : 'left',
    max = tall ? A * 0.86 : A * 0.323
  alpha(c, am, () => {
    text(c, title, ax, (tall ? 133 : B * 0.27) + 22 * (1 - p), max, (tall ? 102 : 93) * ts, ink, font, align)
    text(c, a, ax, tall ? 960 : B * 0.414, max, (tall ? 50 : 43) * bs, ink, 'heavy', align)
    alpha(c, q, () => {
      const y = (tall ? 1088 : B * 0.568) + 24 * (1 - q)
      if (/^\d/.test(b)) price(c, b, ax, y, max, (tall ? 153 : 139) * bs, accent, 'poppins', font, align)
      else text(c, b, ax, y, max, (tall ? 87 : 74) * bs, accent, font, align)
    })
  })
}
function comparison(j: J) {
  const { c, A, B, tall, accent, ink, paper, k, a, b, badge, choice, weight, p, q, r, bs } = j
  const center = A * 0.5,
    fork = k === 'fork',
    offset = tall ? 0.223 : 0.218,
    bw = A * (tall ? 0.366 : 0.355)
  for (let i = 0; i < 2; i++) {
    const x = center + (i ? 1 : -1) * offset * A,
      y = B * 0.68,
      opacity = i ? q : p
    const color = i ? ink : accent
    const v = i ? b : a
    alpha(c, opacity, () => {
      const f = forkText(v),
        z = B * (tall ? 0.193 : 0.19)
      prism(j, x - bw * 0.55, y, bw * 0.975, z * opacity, B * 0.064, i ? 0.11 : 0.78)
      if (fork) {
        cast(j, x, B * 0.438, bw * 0.78, B * 0.055)
        motif(j, j.s(i ? 'rightIcon' : 'leftIcon'), x, B * 0.347, tall ? 1.13 : 0.91, opacity, paper, ink, color)
        text(c, f[0], x, y - z * 0.62, bw * 0.84, 57 * bs, ink, 'heavy', 'center')
        text(c, f[1], x, B * 0.79, bw * 0.98, 56 * bs, color, 'heavy', 'center')
      } else {
        text(c, v, x, B * 0.354, bw * 0.99, 59 * bs, ink, 'heavy', 'center')
        alpha(c, i ? r : p, () => text(c, i ? choice : badge, x, y - z * 0.58, bw * 0.85, 65 * bs, ink, 'heavy', 'center'))
      }
    })
  }
  if (fork) alpha(c, q, () => text(c, choice, center, B * 0.792, A * 0.105, 46 * bs, ink, 'serif', 'center'))
  else
    alpha(c, r, () => {
      const y = B * 0.793
      for (const x of [A * 0.277, A * 0.723]) {
        const flash = grad(c, x - A * 0.2, y, x + A * 0.18, y, [accent + '00', accent + '30', accent + '00'])
        oval(c, x, y, A * 0.172, weight * 2.4, flash)
      }
    })
}
function inspect(j: J) {
  const { c, A, B, k, s, n, a, b, title, accent, paper, ink, bs, ts, weight, p, q, r, badge, font, tall } = j
  const x = A / 2,
    y = B * 0.47,
    w = A * (tall ? 0.76 : 0.72),
    h = B * 0.362
  const file = k === 'file'
  if (file) text(c, s('notice'), x, B * 0.092, w, 39 * bs, accent, 'heavy', 'center')
  text(c, title, x, B * (file ? 0.202 : 0.167), w, 94 * ts, ink, font, 'center')
  // 清玻璃中的两行内容为可编辑文字，不把材料做成图片。
  const left = x - w / 2,
    top = y - h * 0.45 + 19 * (1 - p)
  cast(j, x, y + h * 0.65, w * 1.14, h * 0.34)
  rect(c, left + 9, top + 10, w, h, grad(c, left, top, left + w, top + h, [paper, accent, paper, ink]), 20)
  rect(c, left, top, w, h, grad(c, left, top, left + w, top + h, ['#FFFFFF', '#E2EDE8', '#F7FAF5', '#FFFFFF']), 19)
  alpha(c, n('density', 0.88), () => {
    line(c, left + 2, top + 12, left + 2, top + h - 10, '#FFFFFF', weight * 1.5)
    line(c, left + 10, top + h - 6, left + w - 10, top + h - 6, mix(accent, paper, 0.66), weight)
    poly(
      c,
      [left + w * 0.52, top + 2, left + w * 0.64, top + 2, left + w * 0.42, top + h - 9, left + w * 0.318, top + h - 9],
      '#FFFFFF77'
    )
  })
  movingRay(j, left, top, w, h)
  const textW = w * 0.83
  text(c, a, x, top + h * 0.307, textW, (tall ? 62 : 58) * bs, ink, 'heavy', 'center')
  alpha(c, q, () => text(c, b, x, top + h * 0.664 + 24 * (1 - q), textW, (tall ? 68 : 61) * bs, accent, 'heavy', 'center'))
  alpha(c, r, () => text(c, badge, x, B * 0.823 + 16 * (1 - r), A * 0.835, 101 * bs, accent, font, 'center'))
}
function article(j: J) {
  const { c, k, A, B, n, s, a, b, title, ink, accent, ts, bs, font, p, q, r, badge, tall } = j
  const x = A / 2
  if (k === 'ruling' || k === 'file') {
    inspect(j)
    return
  }
  text(c, title, x, B * 0.133 + (1 - p) * 24, A * 0.84, (tall ? 99 : 92) * ts, ink, font, 'center')
  if (k === 'fork' || k === 'compare') {
    comparison(j)
    return
  }
  if (k === 'time') {
    const w = A * 0.785,
      left = x - w / 2,
      mid = left + w * n('ratio', 0.5),
      base = B * 0.544,
      hh = B * 0.124
    const count = n('ticks'),
      size = w / (count || 1),
      cut = Math.round(count * n('ratio', 0.5))
    const gap = count ? Math.min(size * 0.09, 5) : 7
    if (count) {
      for (let i = 0; i < count; i++) {
        const lo = i < cut
        const e = ease(((lo ? p : q) * 1.54 - (lo ? i / Math.max(1, cut) : (i - cut) / Math.max(1, count - cut))) * 2)
        if (e > 0) prism(j, left + i * size, base, size - gap, hh * e, Math.min(28, size * 0.53), lo ? 0.85 : 0.08)
      }
    } else {
      prism(j, left, base, mid - left - gap, hh * p, 24, 0.92)
      alpha(c, q, () => prism(j, mid, base, left + w - mid - gap, hh * q, 24, 0.2))
    }
    for (let i = 0; i < 2; i++)
      alpha(c, i ? q : p, () => {
        const cx = i ? (mid + left + w) / 2 : (left + mid) / 2
        const m = i ? left + w - mid : mid - left
        text(c, i ? b : a, cx, B * 0.316, m * 0.94, 65 * bs, i ? ink : accent, font, 'center')
        text(c, s(i ? 'endDate' : 'startDate'), cx, B * 0.637, m * 0.97, 44 * bs, ink, 'poppins', 'center')
      })
    alpha(c, r, () => text(c, badge, x, B * 0.813, A * 0.83, 91 * bs, accent, 'heavy', 'center'))
  } else {
    const count = n('units')
    const width = Math.min(A * 0.19, (A * 0.79) / Math.max(1, count))
    const from = x - (width * count) / 2
    text(c, a, x, B * 0.267, A * 0.85, (tall ? 57 : 53) * bs, ink, 'heavy', 'center')
    if (!count) prism(j, x - A * 0.19, B * 0.562, A * 0.34, B * 0.137 * p, 58, 0.6)
    for (let i = 0; i < count; i++) {
      const unit = ease((q * 1.42 - i / count) * 2.1)
      alpha(c, unit, () =>
        prism(
          j,
          from + width * (i + 0.015),
          B * 0.541,
          width * 0.754,
          B * 0.155 * unit,
          width * 0.243,
          i < count * 0.5 ? 0.23 : 0.9
        )
      )
    }
    alpha(c, q, () => text(c, b, x, B * 0.646, A * 0.83, 64 * bs, ink, 'heavy', 'center'))
    alpha(c, r, () =>
      price(c, badge, x, B * 0.815 + 19 * (1 - r), A * 0.832, (tall ? 192 : 178) * bs, accent, 'poppins', font)
    )
  }
}
export function opticShot(j: J) {
  const { c, k, A, B, n, src, base, am, z } = j
  rect(c, 0, 0, A, B, base)
  if (k === 'lead') sculpture(j)
  else {
    alpha(c, n('wash', 0.082), () => photo(c, src.plate, [0, 0, A, B], z, n('focus', 0.51)))
    rect(c, 0, 0, A, B, grad(c, 0, 0, 0, B, [base + '77', base + '42', base]))
    if (k !== 'ruling' && k !== 'file') movingRay(j, 0, 0, A, B)
    alpha(c, am, () => scaled(c, A / 2, B / 2, n('scale', 1), () => article(j), (n('angle') * Math.PI) / 180))
  }
}
export function opticSide(j: J) {
  const { c, tall, base, ink, accent, n, s, edge, W, sidebar, right, bs, p, am } = j
  const size = (tall ? 357 : 432) * n('windowSize', 1),
    x = tall ? (right ? W - 94 - size : 91) : edge + (sidebar - size) / 2
  const y = tall ? 1574 - size * 0.5 : 95
  const cx = x + size / 2,
    cy = y + size / 2
  cast(j, cx, y + size, size * 1.3, size * 0.16)
  oval(
    c,
    cx,
    cy,
    size * 0.52,
    size * 0.52,
    grad(c, x, y, x + size, y + size, [base, '#FFFFFF', mix(accent, base, 0.69), '#FFFFFF', base])
  )
  portrait(j, { x, y, w: size, h: size }, 'round')
  const X = tall ? (right ? (x + 15) / 2 : (x + size + W - 26) / 2) : cx
  const w = tall ? W - size - 245 : sidebar - 75,
    Y = tall ? 1440 : 604
  alpha(c, am, () => {
    text(c, s('section'), X, Y, w, 40 * bs, accent, 'heavy', 'center')
    note(j, X, Y + (tall ? 103 : 78), w, tall ? 78 : 63, 'center')
    const Yobj = tall ? 1720 : 819
    const sc = (tall ? 0.98 : 0.73) * n('objectScale', 1)
    cast(j, X, Yobj + 74 * sc, 255 * sc, 42 * sc)
    motif(j, s('object'), X, Yobj, sc, p, base, ink, accent)
  })
}
