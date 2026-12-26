/** 争点双栏。黑白肖像和红色印刷墨组成对读关系，使用剪裁而非套卡片。 */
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
import { paperGrain } from './casePaper'
function typeset(
  j: J,
  value: string,
  x: number,
  y: number,
  w: number,
  z: number,
  fg: string,
  progress: number,
  al: CanvasTextAlign = 'left',
  font = j.font
) {
  const { c } = j
  alpha(c, ease(progress), () => {
    stack(c, () => {
      clip(c, al === 'left' ? x - 10 : al === 'center' ? x - w / 2 - 10 : x - w - 10, y - z * 0.64, w + 20, z * 1.32)
      text(c, value, x, y + (1 - progress) * z * 0.86, w, z, fg, font, al)
    })
  })
}
function mark(j: J, x: number, y: number, w: number, h: number, p: number) {
  const { c, accent } = j
  if (p <= 0) return
  poly(c, [x, y, x + w * p, y, x + w * p - h * 0.17, y + h, x - h * 0.17, y + h], accent)
}
function editorial(j: J) {
  const { c, A, B, n, s, k, tall, ink, accent, paper, src, z, p, q, am, ts, bs, title, a, b } = j
  const two = k === 'scene',
    l = A * 0.063,
    shade = n('wash', 0.18)
  const seam = A * (0.485 + 0.047 * (1 - q) + 0.01 * j.motion)
  const photoH = B * (two ? 0.79 : 1)
  if (two) {
    const angle = n('cut', 0.072) * B
    for (let i = 0; i < 2; i++)
      stack(c, () => {
        const outer = i ? A : 0
        c.beginPath()
        c.moveTo(outer, 0)
        c.lineTo(seam + angle * 0.52, 0)
        c.lineTo(seam - angle * 0.48, photoH)
        c.lineTo(outer, photoH)
        c.closePath()
        c.clip()
        const start = i ? seam - angle * 0.56 : 0,
          w = i ? A - start : seam + angle * 0.6
        const pic = i ? src.img : src.plate
        if (!photo(c, pic, [start, 0, w, photoH], z, i ? n('secondFocus', 0.44) : n('focus', 0.57), i ? 0.409 : 0.424)) {
          rect(c, start, 0, w, photoH, mix(ink, paper, i ? 0.37 : 0.19))
          motif(j, i ? 'building' : 'pass', start + w * 0.5, photoH * 0.35, 0.98, p)
        }
        alpha(c, i ? shade * (1 - q * 0.62) : shade * (0.42 + q * 0.46), () => rect(c, start, 0, w, photoH, accent))
      })
    rect(c, 0, photoH * 0.44, A, photoH * 0.57, grad(c, 0, photoH * 0.44, 0, photoH, [ink + '00', ink + '9D', ink]))
    alpha(c, am, () => {
      const u = B * 0.615,
        sz = (tall ? 57 : 56) * bs
      typeset(j, a, A * 0.252, u, A * 0.407, sz, paper, p, 'center')
      typeset(j, b, A * 0.737, u, A * 0.407, sz, paper, q, 'center')
      const x = A * 0.084,
        w = A * 0.832,
        y = B * 0.768
      mark(j, x, y - B * 0.087, w, B * 0.179, p)
      typeset(j, title, A / 2, y, A * 0.755, (tall ? 106 : 93) * ts, paper, p, 'center')
    })
  } else {
    const tallPhoto = src.plate && src.plate.ih > src.plate.iw
    const rx = tallPhoto ? (tall ? A * 0.251 : A * 0.437) : 0,
      hist = tallPhoto ? Math.min(1.09, z) : z
    if (!photo(c, src.plate, [rx, 0, A - rx, B], hist, n('focus', 0.5), tallPhoto ? 0.25 : 0.5)) {
      rect(c, rx, 0, A - rx, B, mix(ink, paper, 0.18))
      motif(j, s('object'), A * 0.78, B * 0.388, 1.5, p)
    }
    if (rx) rect(c, rx - 1, 0, A * 0.29, B, grad(c, rx, 0, rx + A * 0.29, 0, [ink, ink + '00']))
    rect(c, 0, 0, A, B, grad(c, 0, 0, A * 0.857, 0, [ink + 'F5', [0.35, ink + 'D6'], ink + '00']))
    rect(c, 0, 0, A, B, grad(c, 0, B * 0.4, 0, B, [ink + '00', ink + '39', ink]))
    alpha(c, shade, () => rect(c, 0, 0, A, B, grad(c, 0, 0, A * 0.804, B, [accent, accent + '00'])))
    alpha(c, am, () => {
      const common = tall ? A * 0.766 : A * 0.58
      const Y = tall ? B * 0.557 : B * 0.452,
        max = tall ? A * 0.86 : A * 0.684
      typeset(j, title, l, tall ? B * 0.216 : B * 0.198, common, (tall ? 122 : 118) * ts, paper, p)
      typeset(j, a, l, Y, common, (tall ? 62 : 56) * bs, paper, p, 'left', 'heavy')
      const yy = Y + (tall ? 152 : 138)
      const multi = /^\d.*[^\d,. ]\d/.test(b)
      const len = Math.min(max, Math.max(175, [...b].length * (multi ? 79 : tall ? 94 : 89) * bs + 85))
      mark(j, l, yy - 83, len, 168, q)
      alpha(c, q, () => {
        if (/^\d/.test(b))
          price(c, b, l + 25, yy + (multi ? 0 : 17), len - 64, Math.min(130, 119 * bs), paper, 'anton', 'heavy', 'left')
        else typeset(j, b, l + 21, yy, len - 61, (tall ? 94 : 86) * bs, paper, q)
      })
    })
  }
}
function columns(j: J) {
  const { c, k, A, B, tall, s, n, ink, paper, accent, font, p, q, r, ts, bs, weight, title, a, b, choice, badge } = j
  const x = A * 0.069,
    w = A - x * 2
  const yTitle = B * 0.164
  const hero = (tall ? 101 : 96) * ts
  if (k === 'file' || k === 'ruling') {
    const off = k === 'file' ? s('notice') : s('section')
    const page = A * (tall ? 0.855 : 0.797),
      l = (A - page) * 0.5,
      top = B * 0.094
    const h = B * 0.819
    stack(c, () => {
      c.translate(0, 37 * (1 - p))
      rect(c, l, top, page, h, paper)
      rect(c, l, top, page, h * 0.2, accent)
      text(c, off, l + page * 0.064, top + h * 0.099, page * 0.83, 43 * bs, paper)
      typeset(j, title, l + page * 0.064, top + h * 0.322, page * 0.86, hero * 0.84, ink, p)
      const left = l + page * 0.064
      line(c, left, top + h * 0.434, l + page * 0.924, top + h * 0.434, ink + 'BD', weight * 0.64)
      typeset(j, a, left, top + h * 0.535, page * 0.86, (tall ? 63 : 59) * bs, ink, p, 'left', 'serif')
      typeset(j, b, left, top + h * 0.681, page * 0.86, (tall ? 63 : 59) * bs, accent, q, 'left', 'serif')
      alpha(c, r, () => {
        const wt = page * 0.57
        mark(j, l + page * 0.927 - wt, top + h * 0.789, wt, h * 0.159, r)
        typeset(j, badge, l + page * 0.906 - wt * 0.5, top + h * 0.868, wt * 0.81, 72 * bs, paper, r, 'center')
      })
      stack(c, () => {
        c.translate(l, top)
        paperGrain(c, page, h, 0.045)
      })
    })
    return
  }
  typeset(j, title, x, yTitle, w, hero, paper, p)
  if (k === 'time') {
    const ratio = n('ratio', 0.5),
      total = n('ticks'),
      mid = Math.round(total * ratio)
    const thick = weight * 0.75
    for (let i = 0; i < 2; i++) {
      const y = B * (i ? 0.577 : 0.309),
        at = i ? q : p,
        count = i ? total - mid : mid
      alpha(c, at, () => {
        text(c, s(i ? 'endDate' : 'startDate'), x, y, w * 0.408, (tall ? 66 : 62) * bs, paper, 'anton')
        typeset(j, i ? b : a, A - x, y, w * 0.53, 76 * bs, paper, at, 'right')
        const length = w * (i ? 1 - ratio : ratio) * 1.24,
          dy = B * 0.063
        if (!count) mark(j, x, y + dy, length, 13 + weight * 8, at)
        else
          for (let z = 0; z < count; z++) {
            const spread = length / count
            const dx = x + z * spread
            const depth = Math.max(1, spread - thick * 2)
            rect(c, dx, y + dy, depth, B * 0.067 * ease((at * 1.39 - z / count) * 3), i ? accent : paper)
          }
      })
    }
    typeset(j, badge, A - x, B * 0.842, w, (tall ? 86 : 79) * bs, paper, r, 'right', 'serif')
  } else if (k === 'math') {
    const middle = B * 0.575,
      bh = B * 0.555,
      bw = A * 0.408
    alpha(c, q, () =>
      poly(
        c,
        [A - bw - 8, middle - bh / 2, A + 80, middle - bh / 2, A + 80, middle + bh / 2, A - bw - 85, middle + bh / 2],
        accent
      )
    )
    const leftMax = A - bw - x - 82
    typeset(j, a, x, B * 0.419, leftMax, 65 * bs, paper, p)
    typeset(j, b, x, B * 0.55, leftMax, 59 * bs, paper, q, 'left', 'serif')
    const units = n('units')
    if (!units) motif(j, 'coins', x + 123, B * 0.715, 0.7, q)
    if (q > 0) line(c, x, B * 0.788, x + leftMax * 0.8 * q, B * 0.788, accent, weight * 3)
    for (let i = 0; i < units; i++) {
      const step = Math.min(78, leftMax / units)
      const length = B * 0.106 * ease((q * 1.45 - i / units) * 2.8)
      if (length > 0) mark(j, x + 23 + i * step, B * 0.738 - length, step * (0.42 + 0.062 * weight), length, 1)
    }
    const val = badge.match(/^(\d+)(.+)$/)
    const right = A - bw * 0.546
    alpha(c, r, () => {
      if (val) {
        text(c, val[1]!, right, B * 0.519 + 18 * (1 - r), bw * 0.77, (tall ? 332 : 249) * bs, paper, 'anton', 'center')
        text(c, val[2]!, right, B * 0.758, bw * 0.767, 64 * bs, paper, font, 'center')
      } else text(c, badge, right, B * 0.564, bw * 0.8, 64 * bs, paper, font, 'center')
    })
  } else {
    const fork = k === 'fork',
      top = B * 0.296,
      bh = B * 0.537
    for (let i = 0; i < 2; i++) {
      const prog = i ? q : p,
        l = i ? A * 0.5 : x,
        ctr = i ? A * 0.716 : A * 0.284,
        ww = A * 0.5 - x
      const fg = i ? paper : ink,
        bg = i ? accent : paper
      const [left, sub] = forkText(i ? b : a)
      alpha(c, prog, () => {
        rect(c, l, top + 27 * (1 - prog), ww, bh, bg)
        if (fork) {
          motif(
            j,
            s(i ? 'rightIcon' : 'leftIcon'),
            ctr,
            top + bh * 0.266,
            tall ? 1.12 : 0.91,
            prog,
            bg,
            fg,
            i ? mix(paper, ink, 0.035) : accent
          )
          text(c, left, ctr, top + bh * 0.582, ww * 0.77, (tall ? 65 : 62) * bs, fg, font, 'center')
          text(c, sub, ctr, top + bh * 0.782, ww * 0.82, 52 * bs, fg, 'serif', 'center')
        } else {
          typeset(j, left, ctr, top + bh * 0.301, ww * 0.795, 55 * bs, fg, prog, 'center', 'serif')
          line(c, l + ww * 0.109, top + bh * 0.483, l + ww * 0.9, top + bh * 0.483, fg + '86', weight * 0.7)
          typeset(j, i ? choice : badge, ctr, top + bh * 0.683, ww * 0.81, 79 * bs, fg, i ? r : p, 'center')
        }
      })
    }
    if (fork)
      alpha(c, q, () => {
        oval(c, A / 2, top + bh * 0.501, 53, 53, ink)
        text(c, choice, A / 2, top + bh * 0.501, 86, 49 * bs, paper, 'heavy', 'center')
      })
  }
}
export function pressShot(j: J) {
  const { c, k, A, B, n, z, src, ink, am } = j
  rect(c, 0, 0, A, B, ink)
  if (k === 'lead' || k === 'scene') editorial(j)
  else {
    alpha(c, n('wash', 0.285), () => photo(c, src.plate, [0, 0, A, B], z, n('focus', 0.5), 0.35))
    rect(c, 0, 0, A, B, grad(c, 0, 0, 0, B, [ink + '24', ink + '35', ink]))
    alpha(c, am, () => scaled(c, A / 2, B / 2, n('scale', 1), () => columns(j), (n('angle') * Math.PI) / 180))
  }
}
export function pressSide(j: J) {
  const { c, tall, W, edge, sidebar, ink, paper, accent, s, n, right, bs, p, am } = j
  const u = n('windowSize', 1),
    w = tall ? 354 * u : sidebar - 50,
    h = tall ? 431 * u : 601 * u
  const x = tall ? (right ? W - 83 - w : 81) : edge + 25,
    y = tall ? 1577 - h / 2 : 39
  if (!tall) portrait(j, { x, y, w, h }, 'column')
  else portrait(j, { x, y, w, h }, 'mask')
  const X = tall ? (right ? 85 : x + w + 55) : x + 20,
    width = tall ? (right ? x - 123 : W - X - 78) : w - 41
  const Y = tall ? 1440 : 681
  alpha(c, am, () => {
    const pad = Math.min(width * 0.93, Math.max(172, [...s('section')].length * (tall ? 38 : 33) * bs + 48))
    rect(c, X, Y - 36, pad, 68, accent)
    text(c, s('section'), X + 15, Y - 4, pad - 33, (tall ? 39 : 36) * bs, paper)
    note(j, X, Y + (tall ? 99 : 86), width, tall ? 75 : 58)
    motif(
      j,
      s('object'),
      X + width * (tall ? 0.44 : 0.43),
      tall ? 1725 : 877,
      n('objectScale', 1) * (tall ? 0.941 : 0.547),
      p,
      ink,
      paper,
      mix(accent, paper, 0.61)
    )
  })
  paperGrain(c, W, j.H, n('grain', 0.041))
}
