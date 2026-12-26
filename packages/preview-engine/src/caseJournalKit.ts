/** 横、竖屏共用的时间、图像和字形度量。每一款的引导、构图和演算分别实现。 */
import type { Ctx, Box, Pict } from './fxWgKit'
import type { MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { evidenceObject } from './caseObjects'
import { lineText, paperGrain } from './casePaper'
import { drawHostFramed, paintSpeaker } from './hostFraming'
export type { Ctx, Box, Pict }
export type Look = 'ink' | 'optic' | 'press'
export type Scene = 'lead' | 'scene' | 'talk' | 'file' | 'time' | 'math' | 'ruling' | 'compare' | 'fork'
export type Rect = [number, number, number, number]
export type Source = { snap: HTMLCanvasElement | null; box: Box; face: Box; plate: Pict | null; img: Pict | null }
export type Color = string | CanvasGradient | CanvasPattern
export const sat = (v: number) => Math.min(1, Math.max(0, v))
export const ease = (x: number) => 1 - (1 - sat(x)) ** 3
export const smooth = (x: number) => sat(x) ** 2 * (3 - 2 * sat(x))
export const mix = (a: string, b: string, p: number) => {
  const num = (q: string, i: number) => parseInt(q.substring(i, i + 2), 16)
  return (
    '#' +
    [1, 3, 5]
      .map((i) =>
        Math.round(num(a, i) * (1 - sat(p)) + num(b, i) * sat(p))
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  )
}
export function stack(c: Ctx, draw: () => void) {
  c.save()
  try {
    draw()
  } finally {
    c.restore()
  }
}
export function alpha(c: Ctx, value: number, draw: () => void) {
  if (value > 0)
    stack(c, () => {
      c.globalAlpha *= sat(value)
      draw()
    })
}
export function grad(c: Ctx, x: number, y: number, x2: number, y2: number, colors: (string | [number, string])[]) {
  const g = c.createLinearGradient(x, y, x2, y2)
  colors.forEach((v, i) => (Array.isArray(v) ? g.addColorStop(v[0], v[1]) : g.addColorStop(i / (colors.length - 1), v)))
  return g
}
export function rect(c: Ctx, x: number, y: number, w: number, h: number, fill: Color, r = 0) {
  c.fillStyle = fill
  if (!r) c.fillRect(x, y, w, h)
  else {
    c.beginPath()
    c.roundRect(x, y, w, h, r)
    c.fill()
  }
}
export function clip(c: Ctx, x: number, y: number, w: number, h: number, r = 0) {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.clip()
}
export function oval(c: Ctx, x: number, y: number, w: number, h: number, col: Color, line = 0) {
  c.beginPath()
  c.ellipse(x, y, w, h, 0, 0, Math.PI * 2)
  if (line) {
    c.strokeStyle = col
    c.lineWidth = line
    c.stroke()
  } else {
    c.fillStyle = col
    c.fill()
  }
}
export function line(c: Ctx, x: number, y: number, X: number, Y: number, color: Color, width = 2) {
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(X, Y)
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke()
}
export function poly(c: Ctx, xy: number[], color: Color, stroke?: Color, thick = 1) {
  c.beginPath()
  c.moveTo(xy[0]!, xy[1]!)
  for (let i = 2; i + 1 < xy.length; i += 2) c.lineTo(xy[i]!, xy[i + 1]!)
  c.closePath()
  c.fillStyle = color
  c.fill()
  if (stroke) {
    c.strokeStyle = stroke
    c.lineWidth = thick
    c.stroke()
  }
}
export function photo(c: Ctx, pic: Pict | null, box: Rect, z = 1, fx = 0.5, fy = 0.5) {
  if (!pic) return false
  const [x, y, w, h] = box
  const k = Math.max(w / pic.iw, h / pic.ih) * Math.max(1, z)
  c.drawImage(
    pic.img,
    Math.max(0, pic.iw - w / k) * sat(fx),
    Math.max(0, pic.ih - h / k) * sat(fy),
    Math.min(pic.iw, w / k),
    Math.min(pic.ih, h / k),
    x,
    y,
    w,
    h
  )
  return true
}
export function scaled(c: Ctx, x: number, y: number, s: number, draw: () => void, angle = 0) {
  stack(c, () => {
    c.translate(x, y)
    c.scale(s, s)
    if (angle) c.rotate(angle)
    c.translate(-x, -y)
    draw()
  })
}
export const text = lineText
export function price(
  c: Ctx,
  str: string,
  x: number,
  y: number,
  max: number,
  sz: number,
  col: string,
  numberFont = 'fraunces',
  unitFont = 'heavy',
  align: CanvasTextAlign = 'center'
) {
  const parts = str.match(/^([0-9][\d,.]*)(.*)$/)
  if (!parts) return text(c, str, x, y, max, sz * 0.63, col, unitFont, align)
  const value = parts[1]!,
    unit = parts[2]!.trim()
  // 多段数值（如年、月）等重排印，只放大单一金额或数量。
  if (/\d/.test(unit)) return text(c, str, x, y, max, sz * 0.634, col, unitFont, align)
  const measure = (f: string, t: string, s: number) => {
    c.font = effectFont(f, s)
    return c.measureText(t).width
  }
  const w = measure(numberFont, value, sz),
    u = unit ? measure(unitFont, unit, sz * 0.36) + sz * 0.076 : 0
  const k = Math.min(1, max / (w + u)),
    l = x - (align === 'left' ? 0 : align === 'right' ? 1 : 0.5) * (w + u) * k
  text(c, value, l, y, Math.min(max, w * k + 1), sz * k, col, numberFont)
  if (unit)
    text(
      c,
      unit,
      l + (w + 0.076 * sz) * k,
      y + sz * 0.151 * k,
      Math.max(1, (u - 0.076 * sz) * k),
      sz * 0.36 * k,
      col,
      unitFont
    )
  return (w + u) * k
}
export function forkText(s: string) {
  const [a, b] = s.split('/')
  return [a || '', b || ''] as const
}
export function frame(
  c: Ctx,
  style: Look,
  k: Scene,
  v: MotionValues,
  src: Source,
  w: number,
  h: number,
  t: number,
  duration: number,
  alone = false
) {
  const tall = h > w,
    W = tall ? 1080 : 1920,
    H = tall ? 1920 : 1080
  const n = (key: string, f = 0) => Number(v[key] ?? f),
    s = (key: string) => String(v[key] ?? '')
  const slide = style === 'press',
    glass = style === 'optic',
    full = k === 'talk'
  const ink = s('ink'),
    paper = s('paper'),
    accent = s('accent'),
    font = s('font')
  const a = s('first'),
    b = s('second'),
    title = s('title'),
    badge = s('badge'),
    choice = s('choice')
  const ts = n('titleSize', 1),
    bs = n('bodySize', 1),
    weight = n('weight', 3),
    drift = n('drift', 1)
  const T = sat(t / duration),
    motion = (T - 0.5) * drift,
    progress = s('push') === 'out' ? 1 - T : T
  const enter = Math.min(duration * 0.31, n('inSec', 0.5)),
    exit = Math.min(duration * 0.25, n('outSec', 0.28))
  const on = (delay: number, time = 0.36) => ease((t - Math.min(Math.max(0, duration - time - 0.08), delay)) / time)
  const join = s('join'),
    arrives = join === 'shrink' || join === 'both',
    leaves = join === 'expand' || join === 'both'
  // 现场镜头直接露出主体。正讲和分屏交接时分开计算两次淡变，防止中间抽成一帧空纸。
  const early = !arrives && (k === 'lead' || k === 'scene') ? 0.68 : 0
  const p = early + (1 - early) * ease(t / enter),
    leave = ease((duration - t) / exit)
  const q = on(n('delay', 0.58)),
    r = on(n('reveal', 1.04)),
    am = p * leave
  const bridge = full ? 1 : Math.max(arrives ? 1 - sat(t / enter) : 0, leaves ? 1 - sat((duration - t) / exit) : 0)
  const z = 1 + drift * 0.044 * progress
  const base = slide ? ink : paper,
    fg = slide ? paper : ink,
    minor = mix(base, fg, 0.77)
  const right = v.hostSide !== undefined ? s('hostSide') === 'right' : glass
  const sidebar = (slide ? 522 : glass ? 564 : 535) * n('windowSize', 1)
  const A = tall ? 1080 : alone ? W : W - sidebar,
    B = tall ? 1175 : 898
  const start = tall || alone || right ? 0 : sidebar,
    edge = right ? W - sidebar : 0
  return {
    c,
    k,
    v,
    src,
    w,
    h,
    t,
    duration,
    tall,
    W,
    H,
    A,
    B,
    n,
    s,
    slide,
    glass,
    style,
    full,
    ink,
    paper,
    accent,
    font,
    a,
    b,
    badge,
    choice,
    title,
    ts,
    bs,
    weight,
    drift,
    T,
    motion,
    progress,
    enter,
    exit,
    on,
    p,
    leave,
    q,
    r,
    am,
    bridge,
    z,
    base,
    fg,
    minor,
    right,
    sidebar,
    start,
    edge,
    alone
  }
}
export type J = ReturnType<typeof frame>
export function motif(
  j: J,
  name: string,
  x: number,
  y: number,
  size: number,
  p = 1,
  dark = j.base,
  fg = j.fg,
  marker = j.accent
) {
  evidenceObject(j.c, name, x, y, size, p, j.motion, dark, fg, marker, j.weight, true)
}
/** 演员只在正讲和固定小窗两个区域显隐。人像不穿过字幕，也不在换照片时取新景。 */
export function portrait(j: J, box: Box, kind: 'round' | 'paper' | 'mask' | 'full' | 'column') {
  const { c, src, w, h, n, tall, base } = j
  if (!src.snap) {
    rect(c, box.x, box.y, box.w, box.h, mix(base, j.fg, 0.105), kind === 'round' ? box.w * 0.5 : 0)
    return
  }
  stack(c, () => {
    const round = kind === 'round',
      big = kind === 'full',
      col = kind === 'column'
    const radius = round ? box.w / 2 : kind === 'paper' ? n('corner', 6) : 0
    clip(c, box.x, box.y, box.w, box.h, radius)
    if (round) paintSpeaker(c, src.snap!, src.box, src.face, box, 0.446, 0.563, n('zoom', 1), true)
    else
      drawHostFramed(
        c,
        src.snap!,
        src.box,
        w,
        h,
        src.face,
        box,
        big ? (tall ? 0.456 : 0.487) : col ? 0.456 : 0.575,
        big ? 0.123 : 0.118,
        n('zoom', 1)
      )
    if (big || col) {
      const xe = box.x,
        ye = box.y + box.h
      rect(
        c,
        xe,
        ye - box.h * (col ? 0.38 : 0.32),
        box.w,
        box.h * (col ? 0.38 : 0.32),
        grad(c, 0, ye - box.h * (col ? 0.38 : 0.32), 0, ye, [base + '00', base + '35', base])
      )
    }
  })
}
export function talkFrame(j: J) {
  const { c, tall, W, base, fg, accent, paper, ts, bs, font, am, s, title, src, z, glass, slide, drift, T } = j
  const fullWidth = glass ? 778 : 762
  const x = tall ? 0 : glass ? W - fullWidth : 0,
    start = tall ? 0 : glass ? 0 : fullWidth
  const room = tall ? 1080 : W - fullWidth
  rect(c, 0, 0, W, j.H, base)
  alpha(c, j.n('wash', 0.14), () => photo(c, src.plate, [start, tall ? 1330 : 0, room, tall ? 590 : 960], z))
  portrait(j, { x, y: 0, w: tall ? W : fullWidth, h: tall ? 1205 : 971 }, 'full')
  if (!tall) {
    const sx = glass ? x : x + fullWidth
    rect(c, sx - (glass ? 0 : 109), 0, 109, 980, grad(c, sx, 0, sx + (glass ? 109 : -109), 0, [base, base + '00']))
    rect(c, 0, 800, W, 205, grad(c, 0, 800, 0, 970, [base + '00', base]))
  } else rect(c, 0, 1145, W, 248, grad(c, 0, 1145, 0, 1210, [base + '00', base]))
  alpha(c, am, () => {
    const px = glass ? start + room * 0.5 : start + (tall ? 80 : 85),
      py = tall ? 1492 : 400,
      al = glass ? 'center' : 'left',
      max = room - (tall ? 160 : 170)
    text(
      c,
      s('section'),
      px,
      py + (1 - j.p) * 20,
      max,
      (tall ? 49 : 43) * bs,
      slide ? paper : accent,
      slide ? 'heavy' : glass ? 'heavy' : 'marker',
      al
    )
    const amount = smooth(j.t / j.enter)
    if (slide) rect(c, px - 14, py + 67, (max + 22) * amount, 150, accent)
    text(c, title, px, py + 139 + (1 - j.p) * 33, max, (tall ? 113 : 107) * ts * (1 + 0.023 * T * drift), fg, font, al)
  })
  if (!glass && !slide) paperGrain(c, W, j.H, 0.036)
}
export function note(j: J, x: number, y: number, w: number, size: number, align: CanvasTextAlign = 'left') {
  const { c, s, fg, font, n, on } = j
  const [a, b] = forkText(s('note')),
    p = on(n('noteDelay'), 0.335)
  const sz = size * n('noteSize', 1)
  alpha(c, p, () => {
    text(c, a, x, y + 13 * (1 - p) - (b ? 0.36 * sz : 0), w, b ? 0.7 * sz : sz, fg, font, align)
    if (b) text(c, b, x, y + 0.47 * sz, w, 0.7 * sz, fg, font, align)
  })
}
