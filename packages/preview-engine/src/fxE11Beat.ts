import { developLayer, sceneTone } from './fxE11Palette'
import { E11_BEAT_EFFECT, E11_BEAT_STYLE, E11_BEAT_VARIANTS, type E11BeatVariant } from '@kb/project-schema'
import { coverAt } from './fxAdHost'
import type { Eb3Painter } from './fxEb3'
import type { EffectAssetDef } from './effects'
import { clamp, E, P } from './motionLib/kit'
import { numParam, strParam, type MotionValues } from './motionParams'
import { pictOf, timeOf, type Ctx, type Pict } from './fxWgKit'

type Cell = { x: number; y: number; w: number; h: number; col: number; row: number; order: number }
type Point = readonly [number, number]
const TAU = 2 * Math.PI
const TILE = E11_BEAT_VARIANTS.slice(0, 12).map(([id]) => id)
const POLY = ['triangles', 'honeycomb', 'diamonds', 'radial-shards', 'diagonal-slats']
const centered = ['spiral-domino', 'ring-tiles', 'pinwheel', 'center-columns', 'honeycomb', 'radial-shards', 'fan-blades', 'twin-doors',
  'expanding-rings', 'shutter-iris', 'radial-clock', 'lens-eye', 'ripple', 'ink-drops', 'tunnel-zoom']
const gridDensity = TILE.filter(id => !['quadrant-hinges', 'rain-bars', 'center-columns', 'accordion'].includes(id))
const columnCounts = [...TILE.filter(id => !['quadrant-hinges', 'accordion'].includes(id)), 'triangles', 'honeycomb', 'diamonds', 'diagonal-slats']
const lineModes = ['spiral-domino', 'center-columns', 'accordion', 'quadrant-hinges', 'film-peel', 'prism-streak']
const whenVariant = (ids: readonly string[]) => ({ when: [{ key: 'variant', is: [...ids] }] })

export const E11_BEAT_ASSET: EffectAssetDef = {
  id: E11_BEAT_EFFECT, name: E11_BEAT_STYLE.component, category: 'editor11', durationFrames: 20,
  params: [
    P.image('img', '下一层画面'),
    sceneTone(),
    P.pick('variant', '变换方式', 'spiral-domino', E11_BEAT_VARIANTS.map(([id, label]) => [id, label])),
    P.pick('framing', '下一层取景方式', 'contain', [['contain', '保留全画面'], ['cover', '居中填满']]),
    P.num('finish', '完成位置／效果条', 1, .45, 1, .01),
    { ...P.num('columns', '横向格、条数量', 9, 3, 16, 1), ...whenVariant(columnCounts) },
    { ...P.num('rows', '纵向格、条数量', 7, 3, 16, 1), ...whenVariant([...gridDensity, 'accordion', 'triangles', 'diamonds']) },
    { ...P.num('centerX', '起点横向位置', .5, .08, .92, .01), ...whenVariant(centered) },
    { ...P.num('centerY', '起点纵向位置', .5, .08, .92, .01), ...whenVariant(centered.filter(id => !['center-columns', 'twin-doors'].includes(id))) },
    { ...P.num('cascade', '分片启动错开', .73, .1, .92, .01), ...whenVariant([...TILE, ...POLY]) },
    { ...P.num('hinge', '折边或棱影强度', .42, 0, .95, .01), ...whenVariant(lineModes) },
    { ...P.color('ink', '折边或棱影颜色', '#111525'), ...whenVariant(lineModes) },
  ],
}

const unitHash = (x: number, y: number) => ((Math.imul(x + 35, 1597334677) ^ Math.imul(y + 73, 3812015801)) >>> 0) / 4294967296
const range = (size: number) => Array.from({ length: size }, (_, i) => i)

function spiralOrder(cols: number, rows: number, x: number, y: number): Map<string, number> {
  const order = new Map<string, number>()
  const add = () => { if (x >= 0 && x < cols && y >= 0 && y < rows) order.set(`${x},${y}`, order.size) }
  add()
  let steps = 1
  while (order.size < cols * rows) {
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      for (let i = 0; i < steps; i++) { x += dx; y += dy; add() }
      if (!dx) steps++
    }
  }
  return order
}

function cells(mode: E11BeatVariant, w: number, h: number, cols: number, rows: number, fx: number, fy: number): Cell[] {
  const ww = w / cols, hh = h / rows
  const posX = Math.min(cols - 1, Math.floor(fx * cols)), posY = Math.min(rows - 1, Math.floor(fy * rows))
  const spiral = mode === 'spiral-domino' ? spiralOrder(cols, rows, posX, posY) : null
  const bricks = mode === 'brick-zip'
  const output: Cell[] = []
  for (let row = 0; row < rows; row++) for (let col = bricks && row % 2 ? -1 : 0; col < cols; col++) {
    const left = (col + (bricks && row % 2 ? .5 : 0)) * ww
    const x = Math.max(0, Math.floor(left)), y = Math.floor(row * hh)
    const right = Math.min(w, Math.floor(left + ww + .00001)), bottom = Math.floor((row + 1) * hh + .00001)
    if (right <= x || bottom <= y) continue
    const nx = (col + .5) / cols, ny = (row + .5) / rows
    let order: number
    switch (mode) {
      case 'spiral-domino': order = spiral!.get(`${col},${row}`)!; break
      case 'ring-tiles': order = Math.max(Math.abs(col - posX), Math.abs(row - posY)); break
      case 'brick-zip': order = row + (row % 2 ? 1 - nx : nx) * 1.2; break
      case 'checker-lock': order = ((col + row) % 2) * .67 + (nx + ny) * .16; break
      case 'pinwheel': order = (Math.atan2(ny - fy, nx - fx) + Math.PI) / TAU * .71 + Math.hypot(ny - fy, nx - fx) * .29; break
      case 'pixel-cloud': order = unitHash(col, row); break
      case 'diagonal-zip': order = nx * .45 + ny * .55; break
      case 'center-columns': order = Math.abs(nx - fx); break
      case 'rain-bars': order = unitHash(col, 3); break
      case 'accordion': order = row; break
      case 'quadrant-hinges': order = row ? (col ? 1 : 2) : (col ? 3 : 0); break
      default: order = Math.min(nx, ny, 1 - nx, 1 - ny)
    }
    output.push({ x, y, w: right - x, h: bottom - y, col, row, order })
  }
  const high = Math.max(...output.map(cell => cell.order)), low = Math.min(...output.map(cell => cell.order))
  for (const cell of output) cell.order = (cell.order - low) / Math.max(.0001, high - low)
  return output
}

function polygon(c: Ctx, points: readonly Point[]): void {
  c.moveTo(...points[0])
  for (const pt of points.slice(1)) c.lineTo(...pt)
  c.closePath()
}

function sector(c: Ctx, x: number, y: number, r: number, a: number, b: number): void {
  c.moveTo(x, y)
  c.arc(x, y, r, a, b)
  c.closePath()
}

function iris(c: Ctx, x: number, y: number, radius: number, sides: number, angle: number): void {
  polygon(c, range(sides).map(i => [x + Math.cos(angle + i * TAU / sides) * radius, y + Math.sin(angle + i * TAU / sides) * radius]))
}

let incomingCanvas: HTMLCanvasElement | undefined

function paintBeat(c: Ctx, w: number, h: number, hero: CanvasImageSource | null, next: Pict, v: MotionValues, p: number): void {
  if (p <= 0) return
  if (p >= 1) {
    const contain=strParam(v,'treatment','classic')!=='classic'&&strParam(v,'framing','contain')==='contain'
    if(contain){c.fillStyle='#000';c.fillRect(0,0,w,h)}
    coverAt(c, next.img, next.iw, next.ih, 0, 0, w, h, .5, .5,1,contain)
    return
  }
  const mode = strParam(v, 'variant', 'spiral-domino') as E11BeatVariant
  const fx = clamp(numParam(v, 'centerX', .5), .08, .92), fy = clamp(numParam(v, 'centerY', .5), .08, .92)
  const x = w * fx, y = h * fy
  const longest = Math.hypot(Math.max(x, w - x), Math.max(y, h - y))
  const short = Math.min(w, h)
  const spread = clamp(numParam(v, 'cascade', .73), .1, .92)
  const hinge = clamp(numParam(v, 'hinge', .42), 0, 1)
  const ink = strParam(v, 'ink', '#111525')
  const cols = Math.round(clamp(numParam(v, 'columns', 9), 3, 16))
  const rows = Math.round(clamp(numParam(v, 'rows', 7), 3, 16))
  const f = E.io2(p)
  const contain = strParam(v, 'framing', 'contain') === 'contain'
  const phase = (order: number) => clamp((p - order * spread) / (1 - spread))
  const draw = (zoom = 1, dx = 0, dy = 0): void => {
    if (contain) { c.fillStyle = '#000'; c.fillRect(dx, dy, w, h) }
    coverAt(c, next.img, next.iw, next.ih, dx, dy, w, h, .5, .5, zoom, contain)
  }
  const clip = (path: () => void, render = () => draw(), rule: CanvasFillRule = 'nonzero'): void => {
    c.save(); c.beginPath(); path(); c.clip(rule); render(); c.restore()
  }
  const shade = (alpha: number, left: number, top: number, width: number, height: number): void => {
    c.save(); c.globalAlpha *= clamp(alpha); c.fillStyle = ink; c.fillRect(left, top, width, height); c.restore()
  }
  if (TILE.includes(mode)) {
    const surface = incomingCanvas ??= document.createElement('canvas')
    if (surface.width !== w || surface.height !== h) { surface.width = w; surface.height = h }
    const g = surface.getContext('2d')!
    g.clearRect(0, 0, w, h)
    if (contain) { g.fillStyle = '#000'; g.fillRect(0, 0, w, h) }
    coverAt(g, next.img, next.iw, next.ih, 0, 0, w, h, .5, .5, 1, contain)
    const quad = mode === 'quadrant-hinges'
    const tiles = cells(mode, w, h, quad ? 2 : mode === 'accordion' ? 1 : cols,
      quad ? 2 : ['center-columns', 'rain-bars'].includes(mode) ? 1 : rows, fx, fy)
    for (const tile of tiles) {
      const { x: l, y: t, w: ww, h: hh, col, row, order } = tile
      const u = phase(order)
      if (u <= 0) continue
      if (u >= 1) { c.drawImage(surface, l, t, ww, hh, l, t, ww, hh); continue }
      const e = E.io2(u), rest = 1 - e, sign = (row + col) % 2 ? -1 : 1
      const chip = (source: CanvasImageSource, sx = 1, sy = 1, dx = 0, dy = 0) => {
        c.drawImage(source, l, t, ww, hh, l + ww * (1 - sx) / 2 + dx, t + hh * (1 - sy) / 2 + dy, ww * sx, hh * sy)
      }
      clip(() => c.rect(l, t, ww, hh), () => {
        if (lineModes.includes(mode) && hero) {
          const horizontal = mode === 'center-columns' || (mode === 'quadrant-hinges' && sign === 1) || (mode === 'spiral-domino' && (col + row) % 3 === 0)
          const fold = Math.max(.025, Math.abs(Math.cos(Math.PI * u)))
          const push = mode === 'spiral-domino' ? (horizontal ? ww : hh) * .23 * Math.sin(u * Math.PI) : 0
          shade(Math.sin(u * Math.PI) * hinge, l, t, ww, hh)
          c.save()
          if (u > .39 && u < .61) {
            // The next layer shows through the turning cell across the hinge.
            c.globalAlpha *= (u - .39) / .22 * .66
            chip(surface)
            c.globalAlpha = 1
          }
          chip(u < .5 ? hero : surface, horizontal ? fold : 1, horizontal ? 1 : fold,
            horizontal ? push * sign : 0, horizontal ? 0 : push * sign)
          c.restore()
          return
        }
        switch (mode) {
          case 'ring-tiles': chip(surface, e, e); break
          case 'brick-zip': chip(surface, 1, 1, ww * rest * (row % 2 ? 1 : -1)); break
          case 'checker-lock': chip(surface, Math.min(1, e * 1.6), e); break
          case 'pinwheel':
            c.translate(l + ww / 2, t + hh / 2); c.rotate(sign * rest * Math.PI * .57); c.translate(-(l + ww / 2), -(t + hh / 2))
            chip(surface, e, e); break
          case 'pixel-cloud': c.globalAlpha *= e; chip(surface, .38 + e * .62, .38 + e * .62, sign * ww * .17 * rest, -hh * rest * .18); break
          case 'diagonal-zip': chip(surface, 1, 1, -ww * rest, hh * rest); break
          case 'rain-bars': chip(surface, 1, 1, 0, sign * hh * rest); break
          case 'edge-magnets': {
            const px = (l + ww / 2) / w - .5, py = (t + hh / 2) / h - .5
            chip(surface, 1, 1, Math.abs(px) >= Math.abs(py) ? Math.sign(px) * ww * rest : 0,
              Math.abs(px) < Math.abs(py) ? Math.sign(py) * hh * rest : 0)
            break
          }
          default: chip(surface, e, e)
        }
      })
    }
    return
  }
  const shaped: { pts: Point[]; order: number }[] = []
  const ww = w / cols
  if (mode === 'triangles' || mode === 'diamonds' || mode === 'honeycomb') {
    const rowCount = mode === 'honeycomb' ? Math.ceil(h / (ww * .78)) : rows
    const pitch = h / rowCount
    for (let j = -1; j <= rowCount; j++) for (let i = -1; i <= cols; i++) {
      const a = i * ww, b = j * pitch, u = clamp((i + .5) / cols), z = clamp((j + .5) / rowCount)
      if (mode === 'triangles') {
        shaped.push({ pts: [[a, b], [a + ww + 1, b], [a, b + pitch + 1]], order: .42 * (u + z) },
          { pts: [[a + ww, b], [a + ww, b + pitch + 1], [a, b + pitch]], order: .15 + .42 * (u + z) })
      } else {
        const cc = a + ww * (j % 2 ? .5 : 0), cy = b
        if (mode === 'diamonds') {
          shaped.push({ pts: [[cc, cy - pitch * 1.01], [cc + ww * .51, cy], [cc, cy + pitch * 1.01], [cc - ww * .51, cy]], order: (u + 1 - z) * .5 })
        } else {
          shaped.push({
            pts: [[cc, cy - pitch * .68], [cc + ww * .51, cy - pitch * .34], [cc + ww * .51, cy + pitch * .34],
            [cc, cy + pitch * .68], [cc - ww * .51, cy + pitch * .34], [cc - ww * .51, cy - pitch * .34]],
            order: Math.min(1, Math.hypot(cc - x, cy - y) / longest)
          })
        }
      }
    }
  } else if (mode === 'radial-shards') {
    const angles = range(11).map(i => i * TAU / 11 + .40 * unitHash(i, 11)).concat(TAU + .40 * unitHash(0, 11))
    for (let i = 0; i < angles.length - 1; i++) {
      const a = angles[i], b = angles[i + 1], r = longest * 2.3
      shaped.push({ order: unitHash(i, 7), pts: [[x, y], [x + Math.cos(a) * r, y + Math.sin(a) * r], [x + Math.cos(b) * r, y + Math.sin(b) * r]] })
    }
  } else if (mode === 'diagonal-slats') {
    for (let i = -cols; i < 2 * cols; i++) {
      const start = i * ww, skew = w * .68
      shaped.push({ order: clamp((i + cols * .67) / (cols * 1.67)), pts: [[start + skew, 0], [start + skew + ww + 1, 0], [start + ww + 1, h], [start, h]] })
    }
  }
  if (shaped.length) {
    clip(() => {
      for (const { pts, order } of shaped) {
        const u = E.io2(phase(order))
        if (!u) continue
        if (mode === 'radial-shards') {
          const a = pts[1], b = pts[2]
          polygon(c, [pts[0], a, [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]])
        } else {
          const cx = pts.reduce((sum, pt) => sum + pt[0], 0) / pts.length
          const cy = pts.reduce((sum, pt) => sum + pt[1], 0) / pts.length
          polygon(c, pts.map(([sx, sy]) => [cx + (sx - cx) * (mode === 'diagonal-slats' ? u : u * u), cy + (sy - cy) * (mode === 'diagonal-slats' ? 1 : u)]))
        }
      }
    })
    return
  }
  switch (mode) {
    case 'strip-braid': clip(() => {
      for (let i = 0; i < 5; i++) c.rect(i * w / 5, 0, w / 5 * E.io2(clamp(p * 1.7)) * .49, h)
      for (let i = 0; i < 7; i++) c.rect(0, i * h / 7, w, h / 7 * E.io2(clamp((p - .24) / .76)))
    }); break
    case 'twin-doors': clip(() => c.rect(x - x * f, 0, w * f, h)); break
    case 'four-panel': {
      draw()
      if (!hero) break
      for (const row of [0, 1]) for (const col of [0, 1]) {
        const ww = w / 2, hh = h / 2, l = col * ww, t = row * hh
        c.drawImage(hero, l, t, ww, hh, l + (col ? 1 : -1) * ww * f, t + (row ? 1 : -1) * hh * f, ww, hh)
      }
      break
    }
    case 'split-shear':
      clip(() => c.rect(0, 0, w * f, h * .5), () => draw(1, -w * (1 - f)))
      clip(() => c.rect(w * (1 - f), h * .5, w * f, h * .5), () => draw(1, w * (1 - f)))
      break
    case 'expanding-rings':
      for (let i = 0; i < 4; i++) {
        const r1 = i * longest / 4, r2 = r1 + longest / 4 * E.io2(clamp((p - i * .12) / .64))
        if (r2 <= r1) continue
        clip(() => { c.moveTo(x + r2, y); c.arc(x, y, r2, 0, TAU); c.closePath(); if (r1 > 0) { c.moveTo(x + r1, y); c.arc(x, y, r1, 0, TAU); c.closePath() } }, () => draw(), 'evenodd')
      }
      break
    case 'shutter-iris': clip(() => iris(c, x, y, longest * 1.085 * f, 8, .52 * (1 - f))); break
    case 'fan-blades': clip(() => { for (let i = 0; i < 6; i++) sector(c, x, y, longest, i * TAU / 6 + .36 * f, (i + f) * TAU / 6 + .36 * f) }); break
    case 'radial-clock': clip(() => sector(c, x, y, longest, -Math.PI / 2, -Math.PI / 2 + TAU * f)); break
    case 'lens-eye': clip(() => {
      const radius = Math.max(x, w - x) * 1.8, height = Math.max(y, h - y) * 1.8 * f
      c.moveTo(x - radius, y); c.quadraticCurveTo(x, y - height * 2, x + radius, y)
      c.quadraticCurveTo(x, y + height * 2, x - radius, y); c.closePath()
    }); break
    case 'wave-front': case 'film-peel': {
      const amp = w * (mode === 'wave-front' ? .16 : .23)
      const front = (v: number) => w * f + amp * (mode === 'wave-front' ? Math.sin(v * TAU * 1.55 - p * TAU) : 4 * (v - .5) ** 2 - .5) * Math.sin(Math.PI * p)
      const line = () => { for (let i = 0; i <= 40; i++) c.lineTo(front(i / 40), h * i / 40) }
      clip(() => { c.moveTo(0, 0); line(); c.lineTo(0, h); c.closePath() })
      if (mode === 'film-peel') {
        c.save(); c.beginPath(); c.moveTo(front(0), 0); line(); c.strokeStyle = ink; c.lineWidth = short * .014
        c.globalAlpha *= hinge * Math.sin(Math.PI * p); c.stroke(); c.restore()
      }
      break
    }
    case 'ripple': {
      const a = longest * f, b = Math.max(0, a - short * .27 * Math.sin(Math.PI * p))
      clip(() => { c.moveTo(x + a, y); c.arc(x, y, a, 0, TAU); c.closePath(); if (b) { c.moveTo(x + b, y); c.arc(x, y, b, 0, TAU); c.closePath() } }, () => draw(1 + .08 * (1 - f)), 'evenodd')
      const inner = longest * E.io2(clamp((p - .22) / .78))
      if (inner) clip(() => c.arc(x, y, inner, 0, TAU))
      break
    }
    case 'ink-drops':
      for (const [index, [sx, sy]] of ([[fx, fy], [.21, .31], [.76, .22], [.31, .75], [.81, .73]] as const).entries()) {
        const r = longest * E.io2(clamp((p - index * .075) / .7))
        if (r <= 0) continue
        clip(() => c.arc(w * sx, h * sy, r, 0, TAU), () => { c.globalAlpha *= Math.min(1, r / (short * .29)); draw() })
      }
      break
    case 'tunnel-zoom': {
      const r = E.out3(p)
      clip(() => c.roundRect(x - x * r, y - y * r, w * r, h * r, short * .18 * (1 - r)), () => draw(1 + (1 - r) * .75))
      break
    }
    case 'prism-streak':
      for (let i = 0; i < 6; i++) {
        const hh = h / 6, reveal = w * E.io2(clamp((p - i * .055) / .725)), dx = Math.sin(Math.PI * p) * short * .12 * (i % 2 ? -1 : 1)
        if (reveal <= 0) continue
        clip(() => c.rect(0, i * hh, reveal, hh + 1), () => draw(1 + Math.abs(dx) * 2 / w, dx))
        shade(hinge * Math.sin(Math.PI * p) * .52, reveal - short * .014, i * hh, short * .028, hh + 1)
      }
      break
  }
}

export const paintE11Beat: Eb3Painter = (work, c, _box, item, v, tools) => {
  const token = strParam(v, 'img', '')
  if (!token) return
  const next = pictOf(tools.image(token))
  if (!next) return
  const frameSec = item.frameSec ?? 0
  const progress = clamp((item.time ?? timeOf(item)) /
    (Math.max(1 / 240, (item.duration ?? .65) - frameSec) * clamp(numParam(v, 'finish', 1), .45, 1)))
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  const raw=tools.snapshot('e11-beat-outgoing',work)
  const tone=strParam(v,'treatment','classic')
  let outgoing:CanvasImageSource|null=raw,incoming=next
  if(tone!=='classic'){
    const p=pictOf(raw)
    if(p){
      outgoing=developLayer(p,0,work.width,work.height,tone).img
      c.drawImage(outgoing,0,0,work.width,work.height)
    }
    const scale=Math.min(work.width/next.iw,work.height/next.ih)
    const keep=strParam(v,'framing','contain')==='contain'
    incoming=developLayer(next,1,keep?Math.max(1,Math.round(next.iw*scale)):work.width,
      keep?Math.max(1,Math.round(next.ih*scale)):work.height,tone)
  }
  paintBeat(c,work.width,work.height,outgoing,incoming,v,progress)
  c.restore()
}

export function paintE11BeatThumb(c: Ctx, w: number, h: number): void {
  const incoming = document.createElement('canvas')
  incoming.width = w; incoming.height = h
  const inCtx = incoming.getContext('2d')!
  inCtx.fillStyle = '#158a80'; inCtx.fillRect(0, 0, w, h)
  inCtx.fillStyle = '#f4c479'; inCtx.beginPath(); inCtx.arc(w * .37, h * .49, h * .36, 0, TAU); inCtx.fill()
  const outgoing = document.createElement('canvas')
  outgoing.width = w; outgoing.height = h
  const outCtx = outgoing.getContext('2d')!
  outCtx.fillStyle = '#24395b'; outCtx.fillRect(0, 0, w, h)
  outCtx.fillStyle = '#e46548'; outCtx.fillRect(w * .42, 0, w * .4, h)
  c.drawImage(outgoing, 0, 0)
  paintBeat(c, w, h, outgoing, { img: incoming, iw: w, ih: h }, {}, .49)
}
