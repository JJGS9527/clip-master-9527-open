/** Native composition of new lyrics. The only inputs are the sung cues and a new photo sheet.
 * No reference glyphs, lighting textures or video are sampled on this path. */
import { MV18_PRESETS, MV18_CUTS } from '@kb/project-schema'
import { effectFont } from './effectFonts'
import { numParam, strParam, type MotionValues } from './motionParams'
import type { Pict } from './fxWgKit'
import { artwork, composite, type Plane, type Shot } from './mv18WebGL'
import { collageScenes } from './mv18RecastScenes'
export const cap = (x: number) => Math.max(0, Math.min(1, x))
export const ease = (x: number) => cap(x) ** 2 * (3 - 2 * cap(x))
export const rnd = (i: number) => {
  const n = Math.sin(i * 31.157 + 1.72) * 14417.5
  return n - Math.floor(n)
}
type C = CanvasRenderingContext2D
type Word = { s: string; t: number; end: number; index: number; line: number }
export type Cue = {
  c: C
  n: number
  w: number
  h: number
  u: number
  t: number
  dur: number
  f: number
  beat: number
  live: number
  line: number
  word: Word
  lines: Word[][]
  words: Word[]
  pic?: Pict | null
  shot: Shot
  font: string
  size: number
  ink: (color: string) => string
}
export function fit(
  c: C,
  s: string,
  x: number,
  y: number,
  w: number,
  h: number,
  style: string,
  col: string,
  ang = 0,
  stretch = true
) {
  if (!s.trim() || w <= 0 || h <= 0) return
  c.save()
  c.translate(x, y)
  c.rotate(ang)
  c.font = style
  c.textAlign = 'left'
  c.textBaseline = 'alphabetic'
  const m = c.measureText(s),
    a = m.actualBoundingBoxAscent,
    b = m.actualBoundingBoxDescent,
    l = m.actualBoundingBoxLeft,
    r = m.actualBoundingBoxRight
  const sx = w / Math.max(l + r, 1),
    sy = h / Math.max(a + b, 1)
  c.scale(stretch ? sx : Math.min(sx, sy), stretch ? sy : Math.min(sx, sy))
  c.fillStyle = col
  c.fillText(s, (l - r) / 2, (a - b) / 2)
  c.restore()
}
export function grain(c: C, w: number, h: number, f: number, k: number) {
  c.save()
  c.globalAlpha *= k
  for (let i = 0; i < 18; i++) {
    const a = i + Math.floor(f / 7) * 173,
      x = (rnd(a) - 0.5) * w,
      y = (rnd(a + 13) - 0.5) * h
    c.fillStyle = i % 3 ? '#bbbbbb' : '#202020'
    c.fillRect(x, y, rnd(a + 81) * 1.8 + 0.5, 21 + rnd(a + 181) ** 4 * h * 0.69)
  }
  for (let i = 0; i < 345; i++) {
    const a = i + Math.floor(f / 3) * 347,
      x = (rnd(a) - 0.5) * w,
      y = (rnd(a + 23) - 0.5) * h
    c.fillStyle = i % 2 ? '#fcf8ed' : '#120d0b'
    const v = rnd(203 + a) ** 5 * 3.3 + 0.8
    c.fillRect(x, y, v, v * 0.75)
  }
  c.restore()
}
function plane(o: Cue, a: Word, x: number, y: number, w: number, h: number, col: string, opts: Partial<Plane> = {}) {
  o.shot.planes.push({ x, y, w, h, label: a.s, color: o.ink(col), font: o.font, stretch: true, ...opts })
}
function stack(o: Cue) {
  const { line, lines, t, live, f, shot, word, c } = o,
    group = lines[line]
  const hues = ['#a269ff', '#05adff', '#03ed37', '#ffec00', '#ff8e3c', '#ff2444', '#ff44bc', '#ac7dff']
  const color = hues[line % hues.length],
    idx = word.index - group[0].index
  shot.hot = color
  shot.glow *= 0.48
  const fold = (line % 8 === 5 || line % 8 === 4) && group.length >= 4
  const k = group.length
  const rowH = Math.min(266, 1120 / k, 925 / Math.max(...group.map((q) => q.s.length * 0.95)))
  const width = (s: string) => Math.min(855, Math.max(120, s.length * rowH * 0.97))
  for (let j = 0; j < k; j++) {
    const a = group[j],
      dt = t - a.t
    if (a.index > live) continue
    const v = 1 - 1.35 * Math.exp(-Math.max(0, dt) * 25) * 0.23 * Math.cos(dt * 27),
      rise = (1 - ease(dt / 0.108)) * 39
    const vertical = fold && (j === 0 || j === k - 1)
    const h = vertical ? 136 : rowH * 0.94,
      w = vertical ? Math.min(988, Math.max(447, a.s.length * 125)) : Math.min(fold ? 464 : 835, width(a.s))
    const y = vertical ? 0 : (j - (k - 1) * 0.5) * (rowH + 8)
    const x = vertical ? (j === 0 ? -377 : 377) : fold ? 0 : line % 3 === 2 ? -0.5 * (785 - w) : 0
    const top = j === 0 && !fold ? '#fff9ff' : j === 1 && !fold ? '#f9edff' : color
    plane(o, a, x, y + rise, w * v, h * v, top, {
      to: o.ink(j === 0 ? '#f9edf9' : color),
      spin: vertical ? ((j === 0 ? -1 : 1) * Math.PI) / 2 : 0,
      stroke: 0.009
    })
  }
  if (!fold && idx < k - 1 && Math.floor(t * 4) % 2 === 0) {
    c.fillStyle = color
    const y = (idx + 1 - (k - 1) * 0.5) * (rowH + 8)
    c.fillRect(-rowH * 0.23, y - rowH * 0.45, rowH * 0.46, rowH * 0.9)
  }
  shot.overlay = (g) => grain(g, 1000, o.h, f, 0.29)
}
function neon(o: Cue) {
  const { t, c, lines, line, live, shot, u, f } = o
  const row = lines[line],
    i = live - row[0].index
  const red = (Math.floor(u * 15) + (i === row.length - 1 ? 1 : 0)) % 2 === 0
  const rear = (line % 2 === 1 || i >= row.length - 2) && line !== 0
  const front = red ? '#fff8f6' : '#a42c3d'
  shot.phase = 0
  shot.base = '#040305'
  shot.hot = red ? '#750007' : '#020203'
  shot.vignette = 0.92
  shot.glow *= 0.57
  const r = c.createRadialGradient(0, 0, 1, 0, 0, 695)
  r.addColorStop(0, red ? '#8c0008' : '#000000')
  r.addColorStop(0.71, red ? '#520105' : '#000000')
  r.addColorStop(1, '#040102')
  c.fillStyle = r
  c.fillRect(-520, -520, 1040, 1040)
  const end = row[row.length - 1]
  if (rear) {
    const large = end.s.toUpperCase(),
      ins = ease((t - row[0].t + 0.05) / 0.25)
    c.save()
    c.shadowColor = red ? '#000000' : '#eddfdba0'
    c.shadowBlur = red ? 0 : 30
    fit(
      c,
      large,
      0,
      0,
      Math.min(897, large.length * 267 + 80) * (1.02 - ins * 0.02),
      large.length > 5 ? 357 : 505,
      '900 240px Georgia',
      o.ink(red ? '#090408' : '#efedeb')
    )
    c.restore()
    const active = row
      .slice(Math.max(0, i - 1), i + 1)
      .map((q) => q.s.toUpperCase())
      .join(' ')
    const w = Math.min(946, active.length * 73)
    c.save()
    c.shadowBlur = 31
    c.shadowColor = red ? '#ffe6e5' : '#cf1531'
    fit(c, active, 0, 0, w, 82, effectFont(o.font, 160), o.ink(front))
    c.restore()
  } else if (line % 3 === 2 || i >= 4) {
    const s = row
      .map((a) => a.s)
      .join(' ')
      .toUpperCase()
    fit(
      c,
      s,
      (0.44 - (t - row[0].t) / Math.max(0.1, end.end - row[0].t)) * 400,
      0,
      Math.min(1700, s.length * 72),
      82,
      effectFont(o.font, 150),
      o.ink(front)
    )
  } else {
    row.slice(0, Math.min(5, i + 1)).forEach((a, j) => {
      const s = a.s.toUpperCase(),
        y = (j - (Math.min(5, row.length) - 1) * 0.5) * 159
      c.save()
      c.shadowColor = red ? '#fff8f2' : '#de1934'
      c.shadowBlur = 37
      fit(
        c,
        s,
        0,
        y,
        Math.min(805, Math.max(65, s.length * 69)),
        75 + 6 * ease((t - a.t) / 0.12),
        effectFont(o.font, 180),
        o.ink(front)
      )
      c.restore()
    })
  }
  shot.overlay = (g) => grain(g, 1000, 1000, f, 0.245)
}
function billboard(o: Cue) {
  const { shot, lines, line, t, live, u, c } = o,
    row = lines[line],
    i = live - row[0].index
  const start = row[0].t,
    end = row.at(-1)!.end,
    p = cap((t - start) / (end - start + 0.02))
  const pan = 1 - ease((t - start) / 0.19),
    exit = ease((p - 0.88) / 0.12)
  const theta = -0.14 * Math.cos(line * 2.3) - 0.49 * pan + 0.21 * exit,
    zoom = 1 + pan * 1.72 + exit * 1.6
  shot.rot = theta
  shot.blur = (pan + exit) * 2.8
  shot.lens = 0.32
  shot.base = '#fafafa'
  shot.vignette = 0.03
  // A single moving grid under all the letters. Match its rotation to the type wall.
  c.save()
  c.fillStyle = '#faf9f8'
  c.fillRect(-540, -950, 1080, 1900)
  c.rotate(theta)
  c.strokeStyle = '#bdbab9'
  c.lineWidth = 1.45
  const gap = 203 * zoom
  for (let j = -7; j <= 7; j++) {
    c.beginPath()
    for (let m = -30; m <= 30; m++) {
      const q = m * 42,
        x = (j + 0.23 - Math.sin(u * 8.2) * 0.17) * gap
      c.lineTo(x * (1 - q * q * 0.00000022), q)
    }
    c.stroke()
    c.beginPath()
    for (let m = -30; m <= 30; m++) {
      const q = m * 42,
        y = (j - 0.25 + 0.43 * Math.sin(u * 6)) * gap
      c.lineTo(q, y * (1 - q * q * 0.00000025))
    }
    c.stroke()
  }
  c.restore()
  const levels = [
    { x: -70, y: -365, w: 501, h: 159 },
    { x: 145, y: -180, w: 538, h: 164 },
    { x: -238, y: 3, w: 321, h: 167 },
    { x: 116, y: 0, w: 363, h: 170 },
    { x: -59, y: 242, w: 645, h: 291 },
    { x: 85, y: 500, w: 490, h: 173 },
    { x: -108, y: 677, w: 532, h: 150 }
  ]
  const pal = ['#ecc41e', '#17131a', '#c12246', '#161619', '#c00039', '#efc722', '#1a181e']
  for (let j = 0; j <= i; j++) {
    const a = row[j],
      r = levels[j % 7],
      single = i === 0
    const hold = single && end - start > 1.8
    const h = single ? (hold ? 261 + 113 * Math.sin(p * 3.14) : 260) : r.h,
      w = single
        ? hold
          ? 423 + 262 * Math.sin(p * 3.14)
          : Math.min(793, Math.max(346, a.s.length * 167))
        : Math.min(r.w, Math.max(153, a.s.length * r.h * 0.71))
    const x = single ? 0 : r.x,
      y = single ? 0 : r.y - levels[Math.min(6, i)].y * 0.4 + 83
    const fly = 1 - ease((t - a.t) / 0.108)
    plane(
      o,
      a,
      (x + Math.cos(j * 3) * fly * 94 - pan * 215) * zoom,
      (y + pan * 155 + exit * 210) * zoom,
      w * zoom,
      h * zoom,
      single && line === 0 ? '#203b9d' : pal[(j + 2 * line) % 7],
      {
        label: j % 3 === 0 ? a.s.toUpperCase() : a.s,
        curve: 0.72,
        arc: 65 * (y < 0 ? -1 : 1),
        stroke: 0.012,
        skew: -0.06,
        orbit: [0, 0, theta]
      }
    )
  }
}
type V = [number, number, number]
function spin(v: V, r: V): V {
  let [x, y, z] = v
  const rot = (a: number, b: number, t: number) => [
    a * Math.cos(t) - b * Math.sin(t),
    a * Math.sin(t) + b * Math.cos(t)
  ]
  ;[y, z] = rot(y, z, r[0])
  ;[z, x] = rot(z, x, r[1])
  ;[x, y] = rot(x, y, r[2])
  return [x, y, z]
}
function sculpture(o: Cue) {
  const { shot, n, words, live, t, dur, u } = o,
    hot = n === 18
  const palette = hot
    ? ['#ffffff', '#85ff20', '#fcfcfb', '#28d9eb', '#fafafa', '#e60034', '#ffb100', '#fff9f8']
    : ['#f7f4ea', '#60cd44', '#f9f5eb', '#c91b12', '#f6f4ee', '#1d5ccc', '#cf7a54', '#e9e3da']
  // The two visible planes hinge at their common edge. Shift the local origin
  // to the next face as the orbit passes 45 degrees. Both transforms agree there.
  const slots = hot ? [0, 2, 4, 7, 9, 12, 15] : [0, 2, 5, 7, 10, 13, 15]
  const bounds = slots.filter((i) => i < words.length)
  for (let i = bounds.at(-1)! + 3; i < words.length; i += 3) bounds.push(i)
  const angle = Math.PI / 2,
    radius = 345
  const id = Math.max(0, bounds.filter((i) => i <= live).length - 1)
  const yaw0 = hot ? -0.06 : -0.013
  const tail = words[bounds[id + 1]]?.t ?? dur
  const span = tail - words[bounds[id]].t
  const p = cap((t - words[bounds[id]].t) / Math.max(0.045, span))
  const sweep = (v: number) => 0.48 * ease(v) + 0.52 * ease((v - 0.21) / 0.58)
  const from = id === 0 ? yaw0 : angle * 0.5,
    to = id === bounds.length - 1 ? -0.235 : -angle * 0.5
  const yaw = from + (to - from) * sweep(p)
  const roll = hot
    ? -0.24 * Math.sin(2 * Math.PI * u) - 0.085 * Math.sin(u * 13.7)
    : 0.42 * Math.sin(u * 11.8) - 0.35 * ease((u - 0.65) / 0.33)
  const pitch = (hot ? 0.28 : 0.34) * Math.sin(u * 13.6) - 0.106
  const zoom = (hot ? 0.881 : 0.89) + 0.068 * Math.sin(u * 12.2) - 0.088 * Math.abs(Math.sin(yaw * 2))
  const orbit: V = [pitch, yaw, roll]
  shot.blur = 0.31 * Math.abs(Math.sin(yaw * 2))
  shot.rgb = hot ? 0.78 : 1.6
  shot.grain = 0.019
  shot.vignette = 0.12
  for (let b = Math.max(0, id - 1); b <= Math.min(id + 1, bounds.length - 1); b++) {
    const face = (b - id) * angle
    if (Math.cos(face + yaw) < 0.054) continue
    const begin = bounds[b],
      stop = bounds[b + 1] ?? words.length
    const entries = words.slice(begin, stop)
    const count = entries.length
    const side = (b === 1 || b === 4) && count === 3
    const total = count < 3 ? 525 : 637
    for (let j = 0; j < count; j++) {
      const a = entries[j],
        early = a.index > live,
        dt = t - a.t
      if (early && dt < -0.295) continue
      const vertical = side && j === 0
      const text = a.index === 0 || (a.index === 1 && !hot) ? a.s : a.s.toUpperCase()
      const lh = vertical ? 157 : Math.min(345, total / (side ? count - 1 : count))
      const thick = hot ? 0.586 : 0.72
      const w = vertical
        ? 628
        : Math.min(side ? 472 : 655, Math.max(text.length === 1 ? lh * 0.36 : 310, text.length * lh * thick))
      const row = (j - (count - 1) * 0.5 - (side ? 0.5 : 0)) * lh
      const [x, y, z] = spin([vertical ? -243 : side ? 95 : 0, vertical ? 0 : row, radius], [0, face, 0])
      const col = palette[a.index % palette.length],
        alpha = early ? 0.24 * ease((dt + 0.295) / 0.295) : 1
      plane(o, a, x, y, w, lh * 0.94, col, {
        z,
        yaw: face,
        orbit,
        spin: vertical ? -angle : 0,
        label: text,
        zoom,
        stroke: hot ? 0.01 : 0.006,
        alpha
      })
    }
  }
}
function pulse(o: Cue) {
  const { c, word, t, shot, live } = o
  const len = Math.max(0.12, word.end - word.t),
    age = cap((t - word.t) / len)
  const flat = Math.min(ease(age * 4.4 + 0.23), ease((1 - age) * 5 + 0.08)),
    s = word.s.toUpperCase()
  const w = Math.min(863, 117 * s.length) * (1.08 - 0.12 * age),
    h = (68 + 22 * Math.sin(age * Math.PI)) * flat + 5
  shot.base = '#040204'
  shot.hot = '#d47777'
  shot.cold = '#733a32'
  shot.beat = flat * 0.64
  shot.blur = 0.62 * (1 - flat)
  shot.glow *= 0.94
  shot.vignette = 0.86
  shot.rgb = 1.5
  c.save()
  c.translate(0, -53)
  c.rotate((rnd(live) - 0.5) * 0.108)
  for (let j = 0; j < s.length; j++) {
    const x = w * ((j + 0.5) / s.length - 0.5),
      y = h * (rnd(live * 7 + j) - 0.5) * 0.25
    c.save()
    c.translate(x, y)
    c.rotate((rnd(j * 16 + live) - 0.5) * 0.19)
    c.shadowColor = '#ffb2a9'
    c.shadowBlur = 21
    fit(c, s[j], 0, 0, (w / s.length) * 0.79, h, effectFont(o.font, 175), o.ink('#fff6ee'))
    c.shadowBlur = 0
    for (let m = 0; m < 9; m++) {
      c.globalAlpha = 0.47
      c.fillStyle = '#5d332d'
      c.fillRect(
        (((rnd(m * 71 + j) - 0.5) * w) / s.length) * 0.71,
        (rnd(m * 52 + j) - 0.5) * h,
        1.3 + rnd(m) * 3,
        Math.min(h * 0.4, 5 + rnd(m) * 61)
      )
    }
    c.restore()
  }
  c.restore()
}
function velvet(o: Cue) {
  const { lines, line, shot, t, f } = o,
    row = lines[line],
    n = row.length
  shot.lens = 0.16
  shot.glow *= 0.73
  shot.vignette = 0.75
  shot.grain = 0.063
  shot.hot = '#ff76af'
  const next = lines[line + 1]?.[0].t ?? o.dur,
    fade = 1 - ease((t - next + 0.19) / 0.19)
  const parts = n <= 2 ? [row] : [row.slice(0, Math.min(2, n - 2)), row.slice(Math.min(2, n - 2), n - 1), row.slice(-1)]
  parts.forEach((part, k) => {
    const pink = line % 3 === 0 ? k > 0 : line % 3 === 1 ? k !== 1 : true
    const h = pink ? (k === 1 ? 249 : 191) : k === 1 ? 164 : 117
    const arc = k === 0 ? 228 : k === 1 ? 18 : -231
    const txt = part.map((q) => q.s).join(' '),
      w = Math.min(778, Math.max(392, txt.length * h * 0.55))
    const label = pink ? txt.toLowerCase() : txt.toUpperCase()
    const first = part[0],
      elapsed = t - first.t
    if (k > 0 && (elapsed < -0.98 || (elapsed < 0 && line === 0))) return
    const bright = part.filter((a) => a.index === 0 || a.t <= t + 0.015)
    const offset = bright.map((q) => q.s).join(' ').length
    const alpha = 0.105 + 0.895 * ease((elapsed + 0.06) / 0.16)
    const style = {
      font: pink ? 'fraunces' : o.font,
      label,
      arc,
      curve: 1.11,
      bulge: 28,
      skew: pink ? -0.075 : -0.014,
      stroke: 0.002
    }
    const y = parts.length > 1 ? [-271, -12, 242][k] : 0
    plane(o, first, 0, y, w, h, pink ? '#ff91c8' : '#fafafa', { ...style, alpha: 0.106 * fade })
    if (elapsed >= -0.03 || k === 0)
      plane(o, first, 0, y, w, h, pink ? '#ff69ac' : '#fffcf7', {
        ...style,
        alpha: fade * alpha,
        wipe: offset === txt.length ? 1.02 : offset / txt.length
      })
  })
  shot.overlay = (c) => {
    grain(c, 1000, 1000, f, 0.31)
    for (let j = 0; j < 730; j++) {
      const seed = j + Math.floor(f / 5) * 936
      const x = (rnd(seed * 13) - 0.5) * 787,
        y = (rnd(seed * 31) - 0.5) * 765
      if (1.6 * x * x + y * y > 188000) continue
      const s = 1 + 4 * rnd(seed * 11) ** 4
      c.fillStyle = rnd(seed * 21) > 0.56 ? '#10030f9e' : '#fff8f4a1'
      c.fillRect(x, y, s * 1.14, s)
    }
    for (let j = 0; j < 4; j++) {
      const x = (rnd(j * 18 + line) - 0.5) * 674,
        y = (rnd(j * 32 + line) - 0.5) * 629,
        r = 8 + 10 * rnd(j)
      c.save()
      c.globalAlpha = fade * (0.55 + 0.44 * Math.sin(t * 5 + j))
      c.translate(x, y)
      c.fillStyle = '#ffe1f8'
      c.beginPath()
      c.moveTo(-r, 0)
      c.quadraticCurveTo(0, -1, 0, -r * 1.5)
      c.quadraticCurveTo(0, -1, r, 0)
      c.quadraticCurveTo(0, 1, 0, r * 1.5)
      c.quadraticCurveTo(0, 1, -r, 0)
      c.fill()
      c.restore()
    }
  }
}
export function paintRecast(
  ctx: C,
  n: number,
  width: number,
  height: number,
  values: MotionValues,
  time: number,
  duration: number,
  pic?: Pict | null,
  collect?: (shot:Shot)=>void
) {
  const v = (key: string, d: number) => numParam(values, key, d)
  const shot=artwork(width,height,values,time,(c,t)=>makeRecast(c,n,width,height,values,t,duration,pic))
  if(!shot)return
  if(collect)return collect(shot)
  ctx.save()
  try {
    ctx.translate(width * v('x', 0.5), height * v('y', 0.5))
    ctx.rotate((v('angle', 0) * Math.PI) / 180)
    const size=v('size',1)
    ctx.scale(size,size)
    ctx.translate(-width / 2, -height / 2)
    composite(ctx,shot,values,time,(at,send)=>paintRecast(ctx,n,width,height,values,at,duration,pic,send))
  } finally {ctx.restore()}
}

function makeRecast(c:C,n:number,width:number,height:number,values:MotionValues,time:number,duration:number,pic?:Pict|null) {
  const v = (key: string, d: number) => numParam(values, key, d)
  const end = MV18_CUTS[n].at(-1)!,
    first = v('first', 0),
    last = v('last', end - 1)
  const u = cap((first + cap(time / duration) * (Math.max(0, last - first) + 1)) / end),
    f = Math.min(end - 1, Math.floor(u * end + 0.0001))
  const raw = strParam(values, 'text', '')
      .split('|')
      .filter((s) => s.trim()),
    times = strParam(values, 'wordTimes', '').split('|').map(Number)
  if (!raw.length) return
  const at = (i: number) =>
    times.length === raw.length && Number.isFinite(times[i]) ? times[i] : (duration * i) / raw.length
  const words: Word[] = [],
    lines: Word[][] = [[]]
  let live = 0
  for (let i = 0; i < raw.length; i++) {
    if (i && (/\/$/.test(raw[i - 1]) || lines.at(-1)!.length >= (n === 7 ? 5 : n === 16 ? 6 : 7))) lines.push([])
    const a = {
      s: raw[i].replace(/\/$/, '').trim(),
      t: at(i),
      end: i === raw.length - 1 ? duration : at(i + 1),
      index: i,
      line: lines.length - 1
    }
    words.push(a)
    lines.at(-1)!.push(a)
    if (time >= a.t - 0.018) live = i
  }
  const word = words[live],
    beat = Math.exp(-Math.max(0, time - word.t) * 8),
    s = Math.min(width, height),
    w = (1000 * width) / s,
    h = (1000 * height) / s
  const [, , , bg, , hot, cold, key] = MV18_PRESETS[n - 1]
  const font = strParam(values, 'font', key),
    size = v('size', 1)
  const tint = parseInt(strParam(values, 'tint', '#ffffff').slice(1), 16)
  const ink = (col: string) => {
    const a = parseInt(col.slice(1), 16)
    return (
      '#' +
      [16, 8, 0]
        .map((b) =>
          Math.round((((a >> b) & 255) * ((tint >> b) & 255)) / 255)
            .toString(16)
            .padStart(2, '0')
        )
        .join('')
    )
  }
  const shot: Shot = {
    n,
    width,
    height,
    base: [7, 8, 13, 14, 16].includes(n) ? '#020102' : bg,
    hot,
    cold,
    t: time,
    beat,
    phase: u,
    rot: 0,
    blur: 0,
    lens: 0,
    glow: [7, 8, 14, 16].includes(n) ? v('glow', 1) : 0,
    grain: 0.026 + v('grain', [7, 8, 14, 16].includes(n) ? 0.83 : 0) * 0.045,
    rgb: 0.39,
    vignette: 0.22,
    opacity: v('backgroundOpacity', 1),
    planes: []
  }
  const o: Cue = {
    c,
    n,
    w,
    h,
    u,
    t: time,
    dur: duration,
    f,
    beat,
    live,
    line: word.line,
    word,
    lines,
    words,
    pic,
    shot,
    font,
    size,
    ink
  }
  if (n === 7) stack(o)
  else if (n === 8) neon(o)
  else if (n === 12) billboard(o)
  else if (n === 13 || n === 18) sculpture(o)
  else if (n === 14) pulse(o)
  else if (n === 16) velvet(o)
  else collageScenes(o)
  return shot
}
