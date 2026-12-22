/** Paper theatre. Each cell of the optional original art sheet is a separate moving layer. */
import { type Cue, fit, grain, rnd, cap, ease } from './mv18Recast'
import { effectFont } from './effectFonts'
import { MV18_CUTS } from '@kb/project-schema'
const TAU = Math.PI * 2,
  cream = '#fff3dc',
  red = '#cb1b25',
  blue = '#194fce',
  black = '#141214'
export function collageScenes(o: Cue) {
  const { c, n, f, t, u, h, w, shot, beat, pic, live, word, font, ink } = o
  const marks = MV18_CUTS[n],
    k = Math.max(0, marks.findIndex((a) => a > f) - 1),
    p = cap((f - marks[k]) / (marks[k + 1] - marks[k]))
  const enter = ease(p * 4),
    exit = ease(p * 4 - 3)
  const tick = Math.floor(t * 12),
    jitter = rnd(tick * 91) - 0.5,
    s = word.s,
    style = effectFont(font, 155),
    serif = 'italic 900 140px Georgia'
  const group = o.lines[o.line],
    phrase = group
      .slice(Math.max(0, live - group[0].index - 1), live - group[0].index + 1)
      .map((a) => a.s)
      .join(' ')
  function move(x: number, y: number, angle: number, z = 1) {
    c.save()
    c.translate(x, y)
    c.rotate(angle)
    c.scale(z, z)
  }
  function box(x: number, y: number, a: number, b: number, col: string) {
    c.fillStyle = col
    c.fillRect(x - a / 2, y - b / 2, a, b)
  }
  function disc(x: number, y: number, r: number, col: string, clip = false) {
    c.beginPath()
    c.arc(x, y, Math.max(1, r), 0, TAU)
    if (clip) c.clip()
    else {
      c.fillStyle = col
      c.fill()
    }
  }
  function line(x: number, y: number, x1: number, y1: number, col: string, d: number) {
    c.strokeStyle = col
    c.lineWidth = d
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x1, y1)
    c.stroke()
  }
  function star(x: number, y: number, r: number, fill: string, points = 4) {
    c.fillStyle = fill
    c.beginPath()
    for (let j = 0; j < points * 2; j++) {
      const a = (Math.PI * j) / points,
        l = j % 2 ? r * 0.27 : r
      c.lineTo(x + l * Math.cos(a), y + l * Math.sin(a))
    }
    c.fill()
  }
  function img(i: number, x: number, y: number, a: number, b: number, r = 0, shadow = 0) {
    if (!pic?.img) return
    move(x, y, r)
    if (shadow) {
      c.shadowBlur = shadow
      c.shadowOffsetX = shadow * 0.34
      c.shadowOffsetY = shadow * 0.55
      c.shadowColor = '#1307128a'
    }
    c.drawImage(
      pic.img,
      ((i % 3) * pic.iw) / 3,
      (Math.floor(i / 3) * pic.ih) / 3,
      pic.iw / 3,
      pic.ih / 3,
      -a / 2,
      -b / 2,
      a,
      b
    )
    c.restore()
  }
  function title(
    txt: string,
    x: number,
    y: number,
    width: number,
    height: number,
    color: string,
    face = style,
    angle = 0
  ) {
    fit(c, txt, x, y, width, height, face, ink(color), angle, false)
  }
  function strip(txt: string, x: number, y: number, len: number, hh: number, fg: string, bg: string, r = 0) {
    move(x, y, r)
    box(0, 0, len, hh, bg)
    title(txt, 0, 0, len * 0.9, hh * 0.74, fg)
    c.restore()
  }
  const swash = (x: number, y: number, l: number, color: string) => {
    c.beginPath()
    c.moveTo(x - l / 2, y)
    c.quadraticCurveTo(x + l * 0.09, y - 30, x + l / 2, y - 8)
    c.quadraticCurveTo(x + l * 0.2, y - 16, x - l * 0.31, y + 20)
    c.strokeStyle = color
    c.lineWidth = 6
    c.stroke()
  }
  if (n === 9) {
    const sky = '#121e40',
      night = k >= 4 && k < 8
    box(0, 0, w, h, k === 0 || k > 7 ? '#efe5ca' : sky)
    if (k === 0) {
      disc(0, 0, 363 + 95 * p, '#f79447')
      move(-20, 0, -0.28 + p * 0.35, 1 + p * 0.19)
      img(3, 0, 13, 810, 597, 0, 18)
      c.restore()
      title(phrase, -194, 302, 814, 144, black, serif, -0.09)
    } else if (k < 4) {
      const a = (u - 0.105) * 3.1
      img(0, 0, -80 + 153 * a, 1580, 1160)
      const x = 202 - 369 * a,
        y = 460 - 673 * a
      img(1, x, y, 465 + 230 * a, 614 + 240 * a, 0.09 * Math.sin(t * 1.8), 14)
      img(2, -96 + a * 120, 619 - 218 * a, 1900, 710, 0.04, 7)
      c.save()
      c.shadowColor = '#122613ef'
      c.shadowBlur = 9
      c.shadowOffsetY = 5
      title(
        phrase,
        k === 1 ? -130 : 180,
        k === 1 ? -222 : 243,
        927,
        150,
        k === 1 ? sky : cream,
        serif,
        k === 1 ? -0.05 : 0.04
      )
      c.restore()
    } else if (night) {
      move(0, 0, t * 0.088)
      for (let i = 0; i < 219; i++)
        star(
          w * 1.45 * (rnd(i * 33) - 0.5),
          1430 * (rnd(i * 77) - 0.5),
          2 + rnd(i * 61) ** 6 * (22 + 11 * beat),
          i % 3 ? '#fef2cc' : '#f9a950'
        )
      c.restore()
      const dia = k === 4 ? 520 * enter : k === 5 ? 603 + 120 * p : k === 6 ? 750 + 295 * p : 1100 * (1 - 0.62 * p)
      c.save()
      disc(0, 0, dia * 0.51, '#fef0dd')
      disc(0, 0, dia * 0.5, '', true)
      if (k >= 6) img(0, 0, 0, dia * 1.5, dia, -0.14 + p * 0.19)
      else img(4, 0, 0, dia * 1.19, dia * 1.19, t * 0.2)
      c.restore()
      if (k >= 6) img(1, 184 + 252 * Math.sin(t), -128, 215, 307, 0.13)
      img(2, 0, 463 - 75 * Math.sin(t * 0.9), 1725, 610, -0.04, 14)
      strip(phrase, 0, 239, Math.min(855, 126 + phrase.length * 59), 125, sky, cream, -0.057 + jitter * 0.016)
    } else {
      move(0, 0, -0.1 + p * 0.08, k === 8 ? 0.69 + 0.3 * p : 1 + 0.66 * p)
      box(0, 0, 1060, 816, cream)
      img(0, 0, -31, 1000, 676)
      img(1, 144, -135, 232, 315, t * 0.025)
      title(phrase, -26, 359, 897, 74, black, serif)
      c.restore()
      move(k === 8 ? 446 : 445 - 406 * ease(p), k === 8 ? 252 : 252 - 164 * ease(p), t, 1 + (k === 9 ? p * 1.2 : 0))
      for (let i = 0; i < 3; i++) disc(0, 0, 147 - 11 * i, [black, cream, '#ddbd80'][i])
      for (let i = 0; i < 40; i++) {
        c.rotate(TAU / 40)
        box(0, 114, 2, i % 5 === 0 ? 23 : 9, black)
      }
      star(0, 0, 119, black)
      c.rotate(0.77)
      star(0, 0, 88, red)
      c.restore()
    }
    shot.grain = 0.077 + shot.grain
    shot.vignette = 0.36
  } else if (n === 10) {
    const cutout = (txt: string, x: number, y: number, wide: number, high: number) => {
      const chars = [...txt],
        step = Math.min((wide * 0.94) / chars.length, high * 0.85)
      chars.forEach((a, i) => {
        if (a === ' ') return
        const q = i * 47 + live * 201
        move(
          x + (i - (chars.length - 1) / 2) * step,
          y + high * (rnd(q) - 0.5) * 0.17,
          (rnd(q + 5) - 0.5) * 0.35 + 0.037 * jitter,
          1 + 0.09 * beat
        )
        const rh = high * (0.89 + rnd(q + 2) * 0.24)
        box(4, 7, step * 1.04, rh, '#1106138c')
        box(0, 0, step * 1.04, rh, [black, cream, '#ffd73a', red][Math.floor(rnd(q + 88) * 4)])
        fit(
          c,
          a.toUpperCase() === 'I' ? 'I' : i % 3 === 1 ? a.toLowerCase() : a.toUpperCase(),
          0,
          0,
          step * 0.83,
          rh * 0.78,
          i % 3 && a.toUpperCase() !== 'I' ? style : serif,
          rnd(q + 88) < 0.25 || rnd(q + 88) >= 0.75 ? cream : black
        )
        c.restore()
      })
    }
    if (k < 5) {
      if (k === 2 || k === 4) {
        move(-178, 38, -0.2)
        box(0, 0, 604, 1236, '#0d1834')
        for (let j = -6; j <= 6; j++) box(-32, j * 116, 580, 4, cream)
        c.restore()
      }
      const side = k % 2 ? 1 : -1
      star(270 * side, -7, 543 + 64 * beat, '#fbde65', 16)
      img(k % 2, 223 * side, 126 + 104 * (1 - enter), k % 2 ? 767 : 780, 999, 0.086 * side + jitter * 0.019, 19)
      cutout(s, -side * 146, -216, 615, 141)
      if (k > 0) img(2, -side * 222, 196, 401, 289, side * 0.32 + jitter * 0.1, 12)
    } else if (k < 10) {
      move(0, 0, -0.54 + t * 0.03)
      box(0, 0, 1529, 1556, '#153261')
      for (let j = 0; j < 4; j++) {
        c.rotate(Math.PI * 0.5)
        box(0, -354, 175, 745, cream)
        box(0, -354, 105, 745, red)
        c.save()
        c.rotate(0.785)
        box(0, -354, 100, 810, cream)
        box(-21, -354, 39, 809, red)
        c.restore()
      }
      c.restore()
      img(k % 2 ? 2 : 3, 0, 0, k % 2 ? 767 : 722, k % 2 ? 553 : 877, 0.24 * Math.cos(t * 3), 27)
      cutout(phrase, 0, k % 2 ? -341 : 236, 854, 143)
      if (k % 2) img(1, 376, 310, 342, 384, -0.28 + jitter * 0.027, 17)
    } else {
      box(0, 0, 1050, 1050, '#eadbbd')
      move(0, 0, -0.072 + Math.sin(t * 2) * 0.04, 0.86 + 0.18 * enter)
      box(0, 0, 891, 693, black)
      box(-68, 0, 697, 587, '#a2b6a1')
      c.save()
      c.beginPath()
      c.roundRect(-387, -265, 634, 530, 76)
      c.clip()
      box(-81, 0, 636, 545, red)
      img(k % 2, -61, 136, 618, 779, 0.034 * jitter)
      for (let i = -40; i < 40; i++) box(-68, i * 8, 696, 2, '#00000052')
      c.restore()
      for (let j = 0; j < 2; j++) {
        disc(360, -177 + j * 144, 54, cream)
        disc(360, -177 + j * 144, 41, '#55535a')
        line(360, -177 + j * 144, 360 + 21 * Math.sin(t), -212 + j * 144, cream, 5)
      }
      for (let j = 0; j < 11; j++) box(360, 83 + j * 18, 105, 4, '#beb1a3')
      c.restore()
      img(3, -372, 293, 318, 414, -0.24, 12)
      cutout(phrase, 78, 290, 757, 136)
    }
    shot.grain += 0.076
    shot.rgb = 1.3
  } else if (n === 11) {
    const photo = (i: number, x: number, y: number, z: number, r: number) => {
      move(x, y, r, z)
      c.shadowBlur = 19
      c.shadowColor = '#230d0e80'
      box(0, 0, 738, 623, '#fffaed')
      c.shadowBlur = 0
      img(i, 0, -19, 697, 542)
      box(0, -301, 230, 56, '#d6b998b7')
      c.restore()
    }
    const discPlayer = (x: number, y: number, r: number) => {
      move(x, y, t * 3.49)
      disc(0, 0, r, '#100d12')
      for (let i = 0; i < 78; i++) {
        c.beginPath()
        c.arc(0, 0, r * (0.36 + i * 0.0081), 0, TAU)
        c.lineWidth = 0.8
        c.strokeStyle = i % 9 ? '#45403f' : '#918887'
        c.stroke()
      }
      disc(0, 0, r * 0.345, red)
      title('Side A', 0, -r * 0.15, r * 0.38, r * 0.11, cream, serif)
      disc(0, 0, 11, '#d4bb94')
      c.restore()
      move(x + r, y - r, Math.sin(t * 0.33) * 0.07)
      disc(0, 0, 43, '#bcbab5')
      line(0, 0, -r * 0.48, r * 1.02, black, 26)
      line(0, 0, -r * 0.48, r * 1.02, '#dbd5c4', 14)
      box(-r * 0.49, r * 1.04, 40, 80, red)
      c.restore()
    }
    if (k < 3) {
      shot.base = '#dfd5c1'
      shot.phase = 0
      photo(k === 0 ? 0 : 4, -52, -319 + 42 * p, 1.08, -0.13 + 0.05 * p)
      photo(k === 0 ? 1 : k === 1 ? 2 : 3, 78, 351 + 447 * (1 - enter), 1.03, 0.114 - 0.063 * p)
      for (let j = 0; j < 9; j++) {
        const a = j * 0.65
        line(-340, -286, -340 + 115 * Math.cos(a), -286 + 108 * Math.sin(a), cream, 5)
      }
      strip(phrase, 3, -11, Math.min(875, phrase.length * 63 + 165), 173, red, cream, -0.075)
      swash(0, 75, 547, red)
    } else if (k < 5) {
      shot.phase = 0.4
      move(0, -107 * p, 0.06 * Math.sin(t))
      for (let j = -2; j < 3; j++) {
        const y = j * 593
        box(0, y, 813, 600, black)
        img([0, 1, 4, 3, 5][(j + k + 3) % 5], 0, y, 671, 511)
        for (let i = -4; i <= 4; i++) for (const side of [-1, 1]) box(side * 372, y + i * 66, 39, 43, '#ffdcb0')
      }
      c.restore()
      strip(phrase, 13, 69, Math.min(927, phrase.length * 49 + 166), 157, black, cream, -0.066)
    } else if (k < 7) {
      shot.phase = 0.78
      title(group[Math.max(0, live - group[0].index - 1)].s, 0, -564, 714, 69, cream)
      fit(c, s, 0, -395, Math.min(876, s.length * 126), 221, serif, ink('#e4382d'))
      swash(0, -257, 479, cream)
      img(6, 0, 259, 730, 953, -0.13 + 0.12 * Math.sin(t), 29)
      for (let i = -19; i <= 19; i++) {
        const a = (1 + Math.sin(t * 12 + i * 0.6)) * 73 * beat + 17
        box(i * 24, 594, 9, a, cream)
      }
    } else if (k < 10) {
      const z = 1 + 0.13 * p
      img(k === 7 ? 5 : k === 8 ? 2 : 7, 97 * Math.sin(t), 0, 1450 * z, 1924 * z)
      if (k === 7) discPlayer(-166, 300, 397)
      if (k === 9)
        for (let i = 0; i < 3; i++) {
          c.beginPath()
          c.arc(0, 0, 157 + 204 * beat + i * 63, 0, TAU)
          c.strokeStyle = '#ffc957cc'
          c.lineWidth = 6
          c.stroke()
        }
      strip(phrase, 0, 496, Math.min(910, phrase.length * 53 + 110), 140, cream, red, 0.032 * jitter)
    } else if (k < 13) {
      box(0, 0, w, h, '#a71822')
      move(
        0,
        0,
        (k === 10 ? -0.3 * (1 - enter) : 0) + 0.046 * Math.sin(t * 1.35),
        k === 10 ? 0.73 + 0.22 * enter : k === 11 ? 0.96 + p * 0.58 : 1.54 - 0.59 * exit
      )
      c.fillStyle = black
      c.beginPath()
      c.roundRect(-385, -758, 770, 1516, 101)
      c.fill()
      c.fillStyle = '#2c2226'
      c.beginPath()
      c.roundRect(-355, -727, 710, 1454, 76)
      c.fill()
      box(0, -682, 173, 29, black)
      title('NOW   PLAYING', 0, -590, 288, 33, cream)
      img(3, 0, -218, 592, 592)
      title(phrase, 0, 177, 589, 134, cream, serif)
      box(0, 336, 577, 6, '#827373')
      box(-288 + u * 288, 336, u * 576, 6, '#faf1dd')
      disc(-288 + 576 * u, 336, 13, cream)
      disc(0, 484, 77, cream)
      for (const side of [-1, 1]) {
        box(16 * side, 484, 14, 58, black)
        title(side === 1 ? '▶▶' : '◀◀', 201 * side, 484, 84, 53, cream, '50px Arial')
      }
      c.restore()
    } else {
      img(4, 55, 0, 1500, 1863)
      discPlayer(0, -103, 421)
      title(phrase, 0, 438, 913, 172, cream, serif)
      swash(0, 568, 652, cream)
    }
    shot.grain += 0.054
    shot.vignette = 0.42
  } else if (n === 15) {
    const pixels = [
      ['01100110', '12211221', '12322221', '12222221', '01222210', '00122100', '00011000'],
      ['00011000', '00122100', '11122111', '12322221', '01222210', '01211210', '01000010'],
      ['00111100', '01222210', '12233221', '12311321', '12311321', '12233221', '01222210', '00111100'],
      ['111111111', '122222221', '123111321', '121333121', '122222221', '113333311'],
      ['00001111', '00001221', '00001001', '00111001', '01221001', '01221011', '00110121', '00000111']
    ]
    const pixel = (i: number, x: number, y: number, scale: number, r: number) => {
      move(x, y, r, scale)
      const art = pixels[i % 5]
      art.forEach((row, a) =>
        [...row].forEach((v, b) => {
          if (v !== '0')
            box(
              b - row.length * 0.5,
              a - art.length * 0.5,
              1.04,
              1.04,
              ['', black, ['#ff364e', '#ffbc1d', '#b566e9', '#409cfb', '#3ce997'][i % 5], cream][+v]
            )
        })
      )
      c.restore()
    }
    const white = k < 4 || k === 9 || k >= 14
    shot.base = white ? '#faf8f4' : '#040206'
    shot.rgb = 2 + beat * 3
    if (k < 4) {
      for (let i = 0; i < 9; i++) {
        const ang = (i * TAU) / 9 + Math.floor(t * 8) * 0.03
        move(0, 0, ang)
        const x = 306 + 57 * Math.sin(t * 4 + i)
        line(x, 0, x + 130, 0, black, 4)
        line(x, 0, x + 21, -13, black, 4)
        line(x, 0, x + 22, 18, black, 4)
        c.restore()
      }
      title(s.toUpperCase(), 0, 0, 701 * (1 + beat * 0.8), 192, black, style, -0.04)
    } else if (k < 8 || k === 10 || k === 12) {
      const z = 1 + 0.24 * p
      img(k === 4 || k === 10 ? 0 : k === 5 || k === 7 ? 1 : 2, 0, 33, 1440 * z, 1089 * z, 0.038 * Math.sin(t * 3))
      move(0, 0, 0)
      c.globalCompositeOperation = 'screen'
      const beam = c.createLinearGradient(-590, 440, 577, -327)
      const pos = (u * 4) % 1
      for (let j = 0; j < 7; j++)
        beam.addColorStop(
          cap(pos + (j - 3) * 0.047),
          ['#ff222200', '#fa462756', '#ffbb3566', '#fff9cb88', '#5bc3ff55', '#8b4cfe56', '#805dca00'][j]
        )
      c.fillStyle = beam
      c.fillRect(-700, -500, 1400, 1000)
      c.restore()
      title(phrase, 0, 287, 1116, 163, cream, serif, -0.046)
    } else {
      if (k < 15) {
        for (let i = 0; i < 7; i++) {
          const a = (i * TAU) / 7 + t * 1.28
          pixel((i + k) % 5, 457 * Math.cos(a), 315 * Math.sin(a), 15 + 6 * Math.sin(a), a * 0.3)
        }
        pixel((k + 1) % 5, 12, -38, 31 + beat * 7, 0.17 * jitter)
      } else {
        pixels[0].forEach((row, j) =>
          [...row].forEach((a, i) => {
            if (a === '0') return
            const r = 1 - ease(p * 2.4 - rnd(i * 6 + j) * 0.49)
            box(
              (i - 3.5) * 65 + (rnd(j * 12 + i) - 0.5) * 1480 * r,
              (j - 3.5) * 65 + (rnd(j * 23 + i) - 0.5) * 1350 * r,
              66,
              66,
              a === '1' ? black : a === '3' ? cream : '#fe244e'
            )
          })
        )
      }
      strip(
        phrase,
        0,
        273,
        Math.min(810, phrase.length * 59 + 152),
        113,
        white ? cream : black,
        white ? black : cream,
        0.026 * jitter
      )
    }
    for (let j = 0; j < 2; j++) {
      const x = j ? 649 : -649
      const g = c.createRadialGradient(x, 0, 35, x, 0, 343)
      g.addColorStop(0, j ? '#f19c7974' : '#67e4fe6d')
      g.addColorStop(0.51, '#c467ee41')
      g.addColorStop(1, '#fffed100')
      c.fillStyle = g
      c.fillRect(-670, -500, 1340, 1000)
    }
    shot.grain += 0.042
  } else if (n === 17) {
    shot.base = '#fffef9'
    shot.vignette = 0.02
    shot.grain *= 0.55
    const butterfly = (x: number, y: number, z: number, r: number, i: number) => {
      move(x, y, r, z)
      c.scale(0.41 + 0.59 * Math.abs(Math.sin(t * 8 + i)), 1)
      img(1, 0, 0, 247, 196)
      c.restore()
    }
    const N = 14
    if (k < 2) {
      const q = 1 - ease((u - 0.05) * 5.2)
      move(0, 0, p * 0.14)
      for (let j = -4; j <= 4; j++) {
        move(j * (113 + q * 76), 116 * q * Math.sin(j * 1.5 + t * 3), 0.12 * Math.sin(t * 4 + j) + q * 0.42 * j)
        box(0, 0, 105 + q * 50, 481 - 57 * Math.abs(j), j % 2 ? '#225ce4' : '#002fb7')
        c.restore()
      }
      c.restore()
      if (k === 0) strip(s, 0, 40, Math.min(838, 240 + 94 * s.length), 196, blue, '#fffef9', -0.06)
      else {
        box(0, 0, w, h, '#fffef9')
        move(0, 178 * (1 - enter) + 95, 0, 0.72 + 0.47 * p)
        disc(0, -203, 62, blue)
        c.lineWidth = 37
        c.lineCap = 'round'
        for (const side of [-1, 1]) {
          line(35 * side, 27, 35 * side, 225, blue, 53)
          line(99 * side, -94, side * (99 + 142 * exit), 105 - 282 * exit, blue, 41)
        }
        c.beginPath()
        c.roundRect(-119, -119, 238, 57, 23)
        c.fillStyle = blue
        c.fill()
        box(0, -31, 124, 160, blue)
        c.restore()
        title(phrase, 0, -335, 1081, 103, blue, serif)
      }
    } else if (k < 4) {
      move(0, 0, t * 1.25)
      for (let j = 0; j < N; j++) {
        c.rotate(TAU / N)
        c.fillStyle = j % 2 ? blue : '#0332aa'
        c.beginPath()
        const rad = k === 2 ? 95 * (1 - enter) : 296 * p
        c.moveTo(rad, 0)
        c.lineTo(1333, -239 + 94 * Math.cos(4 * t))
        c.lineTo(1011, 37)
        c.fill()
      }
      c.restore()
      disc(0, 0, 216 + 42 * beat, '#ffffff')
      title(s, 0, 0, 385, 147, blue, serif, -0.09)
    } else {
      const r = k === 4 ? 273 + 524 * p : k === 5 ? 799 + 275 * p : 1093 * (1 - ease(p * 1.53))
      c.save()
      disc(0, 0, r, '', true)
      img(0, 0, -90 + p * 69, 2070, 1339)
      c.restore()
      const scale = k === 6 ? 1 - ease(p * 1.93) : 1
      for (let j = 0; j < 16; j++) {
        const x = (rnd(j * 19) - 0.5) * 1639 + 114 * Math.sin(3 * t + j),
          y = 599 - ((rnd(j) * 1317 + t * 237) % 1294)
        butterfly(x, y, (0.32 + rnd(j * 17) * 0.91) * scale, 0.28 + Math.sin(j + t) * 0.64, j)
      }
      for (let j = 0; j < 97; j++) {
        const a = rnd(j) * TAU,
          v = (190 + 921 * rnd(j * 21)) * (k === 6 ? 0.3 + p : 1.32)
        move(Math.cos(a) * v, Math.sin(a) * v * 0.72, t * 6 + j)
        box(0, 0, 6 + rnd(j) * 10, 4 + rnd(j * 49) * 46, blue)
        c.restore()
      }
      if (k < 6) {
        c.save()
        c.shadowColor = '#ffffff'
        c.shadowBlur = 15
        title(phrase, 0, 0, 1200, 246, '#043dba', serif, -0.028)
        c.restore()
      } else title(phrase, 0, 0, 555, 92, blue, 'italic 104px Georgia', -0.048)
    }
  } else if (n === 19) {
    shot.base = '#000000'
    shot.cold = '#000000'
    shot.vignette = 0.35
    const last = k >= 11,
      green = '#295541',
      gold = '#fff6c5',
      dark = '#122f24'
    if (last) {
      box(0, 0, w, h, '#202023')
      for (let j = 0; j < 7; j++) {
        box(0, 465 + j * 52, 994, 48, '#333438')
        box(-312 + j * 15, 465 + j * 52, 218, 31, j % 2 ? '#917caa' : '#709f9d')
        box(194 - j * 39, 465 + j * 52, 271, 32, '#947153')
      }
      line(-317 + 673 * p, 434, -317 + 673 * p, 811, '#eb5640', 4)
      title('Meter Running', 0, -681, 732, 73, cream, serif)
    }
    const zoom = last ? 0.8 : 1
    move(0, last ? -117 : 0, 0, zoom)
    c.beginPath()
    c.rect(-500, -500, 1000, 1000)
    c.clip()
    const grad = c.createRadialGradient(40, -77, 60, 0, 0, 751)
    grad.addColorStop(0, '#81b381')
    grad.addColorStop(1, dark)
    c.fillStyle = grad
    c.fillRect(-500, -500, 1000, 1000)
    if (k < 4 || k === 10 || last) {
      img(1, -117 + 205 * Math.cos(t), 90, 1621, 762, 0)
      box(0, 385, 1100, 310, dark)
      const first = group[0].s.toUpperCase(),
        second = s.toUpperCase(),
        both = first !== second
      const glyph = (a: string, y: number, hh: number) => {
        for (let j = 18; j >= 0; j--)
          fit(c, a, -j * 2.7, y + j * 3.25, Math.min(865, 240 * a.length), hh, style, ink(j ? dark : gold))
      }
      if (both) glyph(first, -318, 146)
      glyph(second, both ? -63 : -137, 301 + beat * 26)
      for (let j = -4; j <= 4; j++) box(j * 210 - 210 * ((t * 2) % 1), 369, 142, 13, gold)
      img(
        0,
        k === 0 ? -842 + 861 * enter : k === 3 ? 990 * p : 97 * Math.sin(t * 2.7),
        259 + jitter * 6,
        781,
        376,
        -0.04,
        19
      )
    } else if (k < 7) {
      move(0, 0, -0.39 + 0.09 * t, 1.18 + 0.24 * p)
      box(0, 0, 1799, 1799, '#f1dfb4')
      for (let j = -10; j <= 10; j++)
        for (let i = -9; i <= 9; i++) box(i * 135, j * 101, 121, 89, rnd(i * 32 + j) > 0.74 ? '#9eb283' : '#d1be92')
      const trail = cap((u - 0.33) * 3)
      for (let i = 0; i < 220; i++) {
        const y = 700 - i * 7,
          x = 180 * Math.sin(i * 0.033)
        disc(x, y, 31, '#fff3d9')
        if (i < 220 * trail) disc(x, y, 13, red)
      }
      const x = 180 * Math.sin(220 * trail * 0.033),
        y = 700 - 1540 * trail
      disc(x, y - 23, 42, red)
      disc(x, y - 23, 19, cream)
      img(0, x, y + 79, 253, 125, -0.75)
      c.restore()
      strip(phrase, 0, 251, Math.min(819, 155 + phrase.length * 54), 131, gold, green, -0.08)
    } else {
      img(2, 168 * Math.sin(t), 0, 1838, 1091)
      box(0, 0, 1000, 1000, '#391e10a8')
      move(0, 0, k === 9 ? -exit * 1.52 : -0.09)
      for (let j = -2; j <= 2; j++) {
        const a = o.words[live + j]
        if (!a) continue
        c.save()
        if (j) {
          c.globalAlpha = 0.37
          c.filter = 'blur(3px)'
        }
        title(a.s.toUpperCase(), 0, j * 199 + 49 * beat, 852, 166, gold, j ? style : serif)
        c.restore()
      }
      c.restore()
    }
    grain(c, 1000, 1000, f, 0.72)
    c.restore()
  }
  if (n !== 19) grain(c, w, h, f, n === 17 ? 0.06 : 0.21)
}
