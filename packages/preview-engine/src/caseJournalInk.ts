/** 案情速写。画面像一幅连载插画，核证、计算时移到旁边的工作笔记。 */
import {
  stack,
  alpha,
  grad,
  rect,
  oval,
  clip,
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
  sat,
  ease,
  type J
} from './caseJournalKit'
import { paperGrain, noteMark } from './casePaper'
function circle(j: J, x: number, y: number, w: number, h: number, p: number) {
  const { c, accent, weight } = j
  if (p < 0.01) return
  stack(c, () => {
    c.lineCap = 'round'
    c.strokeStyle = accent
    for (let k = 0; k < 2; k++) {
      c.lineWidth = weight * (k ? 0.52 : 1.42)
      c.beginPath()
      c.ellipse(x + 4 * k, y - 5 * k, w - 3 * k, h + 3 * k, -0.054 + 0.014 * k, 3.98, 3.98 + 6.51 * p)
      c.stroke()
    }
  })
}
function etched(j: J, x: number, y: number, w: number, h: number, p: number, content: () => void) {
  const { c } = j
  stack(c, () => {
    clip(c, x, y, w, h)
    if (p < 1) {
      c.beginPath()
      for (let i = 0; i < 85; i++) {
        const dx = Math.sin(i * 49.72) * 0.078,
          y0 = y + h * (i / 84)
        const X = x + w * sat(p * 1.39 - 0.18 + dx + 0.17 * (1 - i / 84))
        if (!i) c.moveTo(x, y)
        c.lineTo(X, y0)
      }
      c.lineTo(x, y + h)
      c.closePath()
      c.clip()
    }
    content()
  })
}
function leaflet(j: J, x: number, y: number, w: number, h: number) {
  const { c, ink, paper, n } = j
  const snow = mix(paper, '#FFFFFF', 0.52)
  stack(c, () => {
    c.shadowColor = ink + '46'
    c.shadowOffsetY = 15
    c.shadowBlur = 25
    rect(c, x + 12, y + 10, w, h, mix(paper, '#C9B891', 0.54))
  })
  rect(
    c,
    x,
    y,
    w,
    h,
    grad(c, x, 0, x + w, 0, [
      snow,
      [0.48, snow],
      [0.493, mix(snow, ink, 0.054)],
      [0.5, mix(snow, ink, 0.092)],
      [0.514, '#FFFDF9'],
      snow
    ])
  )
  poly(c, [x + w - 72, y + h, x + w - 3, y + h - 68, x + w - 66, y + h - 68], mix(paper, ink, 0.12))
  poly(c, [x + w - 70, y + h, x + w, y + h - 70, x + w, y + h], paper)
  stack(c, () => {
    c.translate(x, y)
    paperGrain(c, w, h, n('grain', 0.06))
  })
}
function day(j: J, x: number, y: number, w: number, h: number, title: string, day: string, act: number, k: number) {
  const { c, paper, ink, accent, weight, ts, bs } = j
  stack(c, () => {
    c.translate(x, y + 27 * (1 - act))
    c.rotate((k ? 1 : -1) * (0.037 + 0.028 * (1 - act)))
    const l = -w / 2,
      b = -h / 2,
      top = k ? accent : ink
    for (let i = 3; i >= 0; i--) {
      rect(c, l + i * 3, b + i * 6, w, h, i ? mix(paper, ink, 0.12 + i * 0.07) : '#FFFDF6', 5)
    }
    rect(c, l, b, w, h * 0.227, top, 5)
    for (let i of [-1, 1]) {
      oval(c, i * w * 0.32, b + h * 0.064, 10, 9, paper)
      line(c, i * w * 0.32, b - 15, i * w * 0.32, b + h * 0.064, ink, weight * 2.7)
    }
    text(c, day, 0, b + h * 0.128, w * 0.83, 43 * bs, '#FFFDF5', 'heavy', 'center')
    text(c, title, 0, h * 0.025, w * 0.87, 80 * ts, top, 'serif', 'center')
    const total = Math.round(j.n('ticks')),
      a = Math.round(total * j.n('ratio', 0.5)),
      count = k ? total - a : a
    const extent = w * 0.77
    if (total && count > 0) {
      for (let t = 0; t < count; t++) {
        const z = ease((act * 1.4 - t / count) * 3.5)
        const X = -extent / 2 + (extent * (t + 0.5)) / count
        const Y = h * 0.278
        line(c, X - 4, Y + 12, X + 4, Y - 12, top + '33', weight * 1.1)
        if (z > 0) line(c, X - 4, Y + 12, X - 4 + 8 * z, Y + 12 - 24 * z, top, weight * 1.3)
      }
    } else if (!total) {
      const dx = (k ? 1 - j.n('ratio', 0.5) : j.n('ratio', 0.5)) / 0.75
      noteMark(c, -extent * 0.49, h * 0.24, extent * dx, top, act, weight)
    }
  })
}
function counted(j: J, x: number, y: number, k: number, n: number) {
  const { c, accent, ink, weight } = j
  const w = Math.min(130, 820 / Math.max(n, 1)),
    v = ease((j.q * 1.43 - k / n) * 2.75)
  const col = k < Math.floor(n / 2) ? ink : accent
  alpha(c, v, () =>
    scaled(c, x, y + (1 - v) * 24, w / 135, () => {
      oval(c, x + 5, y + 19, 58, 13, ink + '1C')
      for (let z = 0; z < 3; z++) {
        const yy = y - z * 17 + (1 - v) * 25
        rect(c, x - 51, yy - 11, 102, 18, col)
        oval(c, x, yy + 7, 51, 13, col)
        for (let a = -42; a <= 42; a += 7)
          line(c, x + a, yy + 3 - 6 * (a / 50) ** 2, x + a, yy + 13 - 6 * (a / 50) ** 2, '#FEF8E8', weight * 0.5)
        oval(c, x, yy - 8, 51, 13, '#FFFCF5')
        oval(c, x, yy - 8, 51, 13, col, weight * 1.12)
        oval(c, x, yy - 8, 39, 8, col, weight * 0.65)
      }
    })
  )
}
function keynote(j: J) {
  const { c, A, B, tall, src, n, font, title, ts, bs, accent, ink, a, b, p, q, am, paper, motion, z } = j
  const x = tall ? 77 : 65,
    y = tall ? 131 : B * 0.21
  const artTop = tall ? 407 : 0
  const artH = B - artTop
  // 人物处于图的右半侧，宽幅让文字和人物共用自然纸白。
  etched(j, 0, artTop, A, artH, Math.min(1, 0.18 + 0.89 * p), () => {
    photo(c, src.plate, [0, artTop, A, artH], z, n('focus', 0.52), 0.43)
    rect(
      c,
      0,
      artTop,
      A,
      artH,
      tall
        ? grad(c, 0, artTop, 0, artTop + 157, [paper, [0.28, paper + 'F8'], paper + '00'])
        : grad(c, 0, 0, A * 0.73, 0, [paper, [0.38, paper + 'F8'], [0.67, paper + 'C4'], paper + '00'])
    )
  })
  if (!src.plate) motif(j, j.s('object'), A * (tall ? 0.53 : 0.748), B * 0.645, 1.56, p)
  alpha(c, am, () => {
    const wide = tall ? A - 158 : A * 0.47
    text(c, title, x, y + 21 * (1 - p), wide, (tall ? 127 : 116) * ts, ink, font)
    const mid = y + (tall ? 144 : 164),
      end = y + (tall ? 258 : 319)
    text(c, a, x, mid, wide, (tall ? 58 : 48) * bs, ink, 'marker')
    alpha(c, q, () => {
      const measured = text(c, b, x, end + 19 * (1 - q), wide, (tall ? 89 : 76) * bs, accent, 'serif')
      noteMark(c, x - 3, end + (tall ? 58 : 52), measured + 9, accent, q, j.weight * 1.9)
    })
  })
  if (tall) rect(c, 0, B - 77, A, 78, grad(c, 0, B - 77, 0, B, [paper + '00', paper]))
  else rect(c, 0, B - 150, A, 150, grad(c, 0, B - 150, 0, B, [paper + '00', paper]))
  // 细小纸纹在镜头推进时仍固定于纸面。
  alpha(c, n('wash', 0.095), () =>
    rect(c, 0, artTop, A, artH, grad(c, 0, 0, A * (1 + 0.14 * motion), B, [paper + '00', ink]))
  )
}
function page(j: J) {
  const { c, A, B, tall, ink, paper, accent, n, s, font, title, a, b, badge, choice, ts, bs, weight, p, q, r, k } = j
  const x = A * 0.5,
    top = tall ? B * 0.147 : B * 0.166
  const titleSize = (tall ? 99 : 96) * ts
  const hand = (str: string, x: number, y: number, m: number, z: number, mark: number) => {
    alpha(c, mark, () =>
      scaled(c, x, y, 1, () => text(c, str, x, y + 13 * (1 - mark), m, z * bs, accent, 'marker', 'center'), -0.065)
    )
  }
  if (k === 'file' || k === 'ruling') {
    const w = Math.min(1000, A * 0.844),
      h = B * (tall ? 0.749 : 0.811),
      lx = x - w / 2,
      ly = B * (tall ? 0.126 : 0.105)
    stack(c, () => {
      c.translate(x, B * 0.51 + (1 - p) * 42)
      c.rotate(-0.036 + 0.021 * j.motion - 0.043 * (1 - p))
      c.translate(-x, -B * 0.51)
      leaflet(j, lx, ly, w, h)
      const left = lx + w * 0.088
      text(c, k === 'file' ? s('notice') : s('section'), left, ly + h * 0.109, w * 0.8, 41 * bs, accent, 'marker')
      text(c, title, left, ly + h * 0.266, w * 0.83, (tall ? 95 : 81) * ts, ink, font)
      line(c, left, ly + h * 0.37, left + w * 0.818, ly + h * 0.37, ink + 'BB', weight * 0.59)
      text(c, a, left, ly + h * 0.483, w * 0.83, 58 * bs, ink)
      alpha(c, q, () => {
        const len = text(c, b, left + 14 * (1 - q), ly + h * 0.636, w * 0.82, 58 * bs, ink)
        noteMark(c, left, ly + h * 0.696, len, accent, q, weight * 1.77)
      })
      const len = w * 0.53,
        xc = lx + w * 0.62,
        yc = ly + h * 0.843
      hand(badge, xc, yc, len, 86, r)
      circle(j, xc, yc, len * 0.54, h * 0.093, r)
    })
    return
  }
  text(c, title, x, top + 20 * (1 - p), A * 0.86, titleSize, ink, font, 'center')
  if (k === 'time') {
    const size = A * (tall ? 0.386 : 0.339),
      ch = B * (tall ? 0.339 : 0.38)
    day(j, x - size * 0.552, B * 0.49, size, ch, a, s('startDate'), p, 0)
    alpha(c, q, () => day(j, x + size * 0.552, B * 0.49, size, ch, b, s('endDate'), q, 1))
    hand(badge, x, B * 0.827, A * 0.69, 97, r)
    circle(j, x, B * 0.827, A * 0.286, B * 0.085, r)
  } else if (k === 'math') {
    text(c, a, x, B * 0.32, A * 0.82, 63 * bs, ink, 'heavy', 'center')
    alpha(c, q, () => text(c, b, x, B * 0.449 + 18 * (1 - q), A * 0.82, 68 * bs, accent, font, 'center'))
    const count = n('units'),
      span = Math.min(145, (A * 0.78) / Math.max(1, count))
    if (count === 0) motif(j, 'coins', x, B * 0.6, 0.71, q)
    for (let i = 0; i < count; i++) counted(j, x + (i - (count - 1) / 2) * span, B * 0.628, i, count)
    alpha(c, r, () => {
      const len = price(c, badge, x, B * 0.807 + 18 * (1 - r), A * 0.77, (tall ? 195 : 172) * bs, ink, 'fraunces', font)
      noteMark(c, x - len / 2, B * 0.909, len, accent, r, weight * 1.95)
    })
  } else if (k === 'fork') {
    const bw = A * 0.4,
      bh = B * 0.544,
      by = B * 0.545
    ;[a, b].forEach((value, i) => {
      const X = A * (i ? 0.725 : 0.275),
        [f, u] = forkText(value)
      alpha(c, i ? q : p, () =>
        scaled(
          c,
          X,
          by,
          1,
          () => {
            leaflet(j, X - bw / 2, by - bh / 2, bw, bh)
            motif(j, s(i ? 'rightIcon' : 'leftIcon'), X, by - bh * 0.224, tall ? 1.1 : 0.89, i ? q : p)
            text(c, f, X, by + 0.065 * bh, bw * 0.84, 69 * bs, ink, font, 'center')
            text(c, u, X, by + 0.26 * bh, bw * 0.84, 52 * bs, accent, 'heavy', 'center')
          },
          i ? 0.04 : -0.048
        )
      )
    })
    alpha(c, q, () => {
      oval(c, x, by, 57, 57, accent)
      text(c, choice, x, by, 89, 52 * bs, paper, font, 'center')
    })
  } else if (k === 'compare') {
    for (const i of [0, 1]) {
      const Y = B * (i ? 0.73 : 0.394),
        op = i ? q : p,
        side = i ? r : p,
        l = A * 0.105,
        len = A * 0.79
      alpha(c, op, () => {
        text(c, i ? b : a, l, Y - 46, len, 60 * bs, ink, 'heavy')
        hand(i ? choice : badge, A * 0.59, Y + 58, A * 0.59, tall ? 84 : 77, side)
        noteMark(c, A * 0.36, Y + 105, A * 0.475, accent, side, weight)
      })
    }
    line(c, A * 0.11, B * 0.572, A * 0.887, B * 0.572, ink + '69', weight * 0.47)
  }
}
export function inkShot(j: J) {
  const { c, A, B, k, am, src, z, base, paper, n, tall } = j
  rect(c, 0, 0, A, B, base)
  if (k === 'lead') keynote(j)
  else {
    alpha(c, n('wash', 0.14), () => photo(c, src.plate, [0, 0, A, B], z, n('focus', 0.52)))
    rect(c, 0, 0, A, B, grad(c, 0, 0, 0, B, [paper + '73', paper + '2C', paper]))
    alpha(c, am, () => scaled(c, A / 2, B / 2, n('scale', 1), () => page(j), (n('angle') * Math.PI) / 180))
  }
  if (!tall) rect(c, 0, B - 100, A, 101, grad(c, 0, B - 100, 0, B, [base + '00', base]))
}
export function inkSide(j: J) {
  const { c, W, H, tall, ink, accent, n, right, edge, sidebar, bs, s, am, p } = j
  const u = n('windowSize', 1)
  const ww = tall ? 353 * u : sidebar - 105,
    hh = tall ? 413 * u : 575 * u
  const x = tall ? (right ? W - 81 - ww : 82) : edge + 52,
    y = tall ? 1575 - hh / 2 : 72
  stack(c, () => {
    c.shadowColor = ink + '37'
    c.shadowBlur = 18
    c.shadowOffsetY = 11
    rect(c, x - 11, y - 11, ww + 22, hh + 25, '#FFFCF3', n('corner', 5) + 5)
  })
  portrait(j, { x, y, w: ww, h: hh }, 'paper')
  const X = tall ? (right ? 79 : x + ww + 49) : x - 3,
    wide = tall ? (right ? x - 121 : W - X - 78) : ww + 6
  const Y = tall ? 1442 : y + hh + 72
  alpha(c, am, () => {
    text(c, s('section'), X, Y, tall ? wide : wide * 0.625, (tall ? 49 : 42) * bs, accent, 'marker')
    note(j, X, Y + (tall ? 102 : 77), wide, tall ? 77 : 57)
    if (tall) motif(j, s('object'), X + wide * 0.44, 1724, 1.03 * n('objectScale', 1), p)
    else motif(j, s('object'), X + wide * 0.82, Y - 5, 0.454 * n('objectScale', 1), p)
  })
  paperGrain(c, W, H, n('grain', 0.045))
}
