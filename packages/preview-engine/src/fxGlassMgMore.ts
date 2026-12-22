import type { GlassMgExtension } from '@kb/project-schema'
import type { Box } from './fxCleanKit'
import { glassPlate, projectBox, type GlassStage } from './fxGlassDrawing'
import { center, connect, dot, edgeToward, label, link, node, revealAt, type Pt } from './fxGlassMgPrimitives'
import { clamp, E, hash, rgba, shade } from './motionLib/kit'

type Mode = GlassMgExtension['mode']
type Row = { name: string; value: number | null }

function flow(s: GlassStage, b: Box, mode: Mode, rows: Row[], p: number): void {
  const n = rows.length
  const boxes = rows.map((_, i) => {
    const x = (i + 0.07) / n
    const w = 0.86 / n
    switch (mode) {
      case 'merge': return projectBox(b, i === 2 ? [.62, .33, .36, .32] : [.03, .06 + i * .56, .36, .32])
      case 'join': return projectBox(b, i < 2 ? [.015, .1 + i * .52, .27, .28] : [.40 + (i - 2) * .31, .36, .27, .28])
      case 'gate': return projectBox(b, [x, i === 1 ? .26 : .39, w, i === 1 ? .48 : .23])
      case 'relay': return projectBox(b, [x, i % 2 ? .65 : .06, w, .28])
      case 'route': return projectBox(b, [x, .33 + Math.sin(i * 1.55) * .23, w, .25])
      default: return projectBox(b, [x, .78 - .72 * i / Math.max(1, n - 1), w, .21])
    }
  })
  if (mode === 'relay') {
    for (const lane of [.20, .79]) {
      const y = b.y + b.h * lane
      link(s, [[b.x, y], [b.x + b.w, y]], p)
    }
  }
  const edges = mode === 'merge' ? [[0, 2], [1, 2]] : mode === 'join' ? [[0, 2], [1, 2], [2, 3]] :
    boxes.slice(1).map((_, i) => [i, i + 1])
  edges.forEach(([from, to], i) => {
    const a = boxes[from!]!
    const z = boxes[to!]!
    if (!a || !z) return
    const k = revealAt(p, i, edges.length)
    if (mode === 'route' || mode === 'stages') {
      const start = edgeToward(a, center(z))
      const end = edgeToward(z, center(a))
      const bend: Pt[] = mode === 'route' ? [[(start[0] + end[0]) / 2, start[1]], [(start[0] + end[0]) / 2, end[1]]] :
        [[start[0], end[1]]]
      link(s, [start, ...bend, end], k, true)
    } else connect(s, a, z, k, true)
  })
  if (mode === 'gate') {
    const k = E.io2(clamp((p - .38) * 2.9))
    const x = b.x + b.w * .50
    link(s, [[x, b.y + b.h * .08], [x - b.w * .10 * k, b.y + b.h * .19]], p)
    link(s, [[x, b.y + b.h * .92], [x + b.w * .10 * k, b.y + b.h * .81]], p)
  }
  boxes.forEach((q, i) => node(s, q, rows[i]!.name, revealAt(p, i, n), i === n - 1))
}

function chartColor(accent: string, i: number): string {
  return shade(accent, [0.22, -0.12, 0.55, -0.28, 0.36][i % 5]!)
}

function share(s: GlassStage, b: Box, rows: Row[], unit: string, p: number, ring: boolean): void {
  const total = rows.reduce((sum, row) => sum + row.value!, 0)
  if (!total) return
  const { c, accent } = s
  const [x, y] = center(projectBox(b, [.02, .02, .45, .93]))
  const r = Math.min(b.w * .18, b.h * .40)
  let offset = 0
  const legend = 1 / rows.length
  rows.forEach(({ name, value }, i) => {
    const fraction = value! / total
    const end = Math.min(offset + fraction, E.io2(p))
    const color = chartColor(accent, i)
    if (ring) {
      const start = -Math.PI / 2
      c.beginPath()
      c.arc(x, y, r, start + 2 * Math.PI * offset, start + 2 * Math.PI * Math.max(offset, end))
      c.lineWidth = r * .25 * s.edge
      c.strokeStyle = rgba(color, .92)
      c.stroke()
      label(s, name, projectBox(b, [.51, legend * i, .28, legend]), .44)
      label(s, `${Math.round(fraction * 100)}%`, projectBox(b, [.81, legend * i, .19, legend]), .48, color)
    } else {
      const q = projectBox(b, [offset, .14, Math.max(0, end - offset), .43])
      c.fillStyle = rgba(color, .81)
      c.fillRect(q.x, q.y, q.w, q.h)
      if (q.w >= 6) label(s, `${Math.round(fraction * 100)}%`, q, .55)
      label(s, name, projectBox(b, [i * legend, .69, legend, .29]), .48, color)
    }
    offset += fraction
  })
  if (ring) label(s, `${Math.round(total * 100) / 100}${unit}`, { x: x - r, y: y - r / 2, w: r * 2, h: r }, .62, accent)
  else label(s, `${Math.round(total * 100) / 100}${unit}`, projectBox(b, [.30, .0, .40, .14]), .83, accent)
}

function data(s: GlassStage, b: Box, mode: Mode, input: Row[], unit: string, p: number): void {
  const rows = input.filter((r) => r.value !== null)
  if (!rows.length) return
  if (mode === 'donut' || mode === 'blocks') {
    share(s, b, rows, unit, p, mode === 'donut')
    return
  }
  const { c, accent } = s
  const peak = Math.max(1, ...rows.map((row) => row.value!))
  const fmt = (value: number) => `${Math.round(value * 100) / 100}${unit}`
  if (mode === 'bullets') {
    const actual = rows[0]!
    const goal = rows[1]
    const q = projectBox(b, [.05, .37, .90, .22])
    const x = q.x + q.w * (goal?.value ?? 0) / peak
    c.fillStyle = rgba(accent, .25)
    c.fillRect(q.x, q.y, q.w, q.h)
    c.fillStyle = rgba(accent, .9)
    c.fillRect(q.x, q.y + q.h * .23, q.w * actual.value! / peak * E.out3(p), q.h * .54)
    link(s, [[x, q.y - q.h * .2], [x, q.y + q.h * 1.2]], p)
    label(s, `${actual.name} ${fmt(actual.value!)}`, projectBox(b, [.0, .08, .5, .24]), .58, accent)
    if (goal) label(s, `${goal.name} ${fmt(goal.value!)}`, projectBox(b, [.51, .66, .48, .25]), .50)
    return
  }
  const n = rows.length
  if (mode === 'lollipop') {
    rows.forEach(({ name, value }, i) => {
      const k = revealAt(p, i, n)
      const y = b.y + b.h * (i + .5) / n
      const x = b.x + b.w * .31
      const end = x + b.w * (.49 * k * value! / peak)
      link(s, [[x, y], [end, y]], k)
      dot(s, [end, y], b.h * .045, k)
      label(s, name, projectBox(b, [0, i / n, .29, 1 / n]))
      label(s, fmt(value!), projectBox(b, [.83, i / n, .17, 1 / n]), .46, rgba(accent, k))
    })
    return
  }
  if (mode === 'rank') {
    const ranked = [...rows].sort((a, b) => b.value! - a.value!)
    const podium = [ranked[1], ranked[0], ranked[2]].filter((row): row is Row => Boolean(row))
    podium.forEach(({ name, value }, i) => {
      const k = revealAt(p, i, podium.length)
      const level = (.28 + .44 * (value! / peak)) * k
      if (level < .01) return
      const q = projectBox(b, [(i + .06) / podium.length, .77 - level, .88 / podium.length, level])
      glassPlate(s, q)
      label(s, fmt(value!), q, .56, i === 1 ? accent : undefined)
      label(s, name, projectBox(b, [i / podium.length, .80, 1 / podium.length, .20]))
    })
    return
  }
  const floor = b.y + b.h * .76
  const points: Pt[] = rows.map((row, i) => [b.x + b.w * (i + .5) / n, floor - (row.value! / peak) * b.h * .62])
  const line: Pt[] = [[b.x, points[0]![1]]]
  points.forEach(([x, y], i) => {
    if (i) line.push([x, points[i - 1]![1]])
    line.push([x, y])
  })
  line.push([b.x + b.w, points[n - 1]![1]])
  c.save()
  c.beginPath()
  c.rect(b.x, b.y, b.w * E.io2(p), b.h)
  c.clip()
  c.beginPath()
  c.moveTo(b.x, floor)
  line.forEach(([x, y]) => c.lineTo(x, y))
  c.lineTo(b.x + b.w, floor)
  c.closePath()
  c.fillStyle = rgba(accent, .30)
  c.fill()
  link(s, line, 1)
  c.restore()
  rows.forEach(({ name, value }, i) => {
    const k = revealAt(p, i, n)
    const [x,y] = points[i]!
    label(s, name, projectBox(b, [i / n, .79, 1 / n, .21]))
    label(s, fmt(value!), { x: x - b.w * .4 / n, y: y - b.h * .13, w: b.w * .8 / n, h: b.h * .12 }, .76, rgba(accent, k))
  })
}

function relation(s: GlassStage, b: Box, mode: Mode, rows: Row[], p: number): void {
  const { c, accent } = s
  const n = rows.length
  const [x, y] = center(b)
  if (mode === 'nest' || mode === 'tiers' || mode === 'matrix') {
    if (mode === 'matrix') {
      link(s, [[x, b.y], [x, b.y + b.h]], p)
      link(s, [[b.x, y], [b.x + b.w, y]], p)
    }
    rows.forEach(({ name }, i) => {
      const k = revealAt(p, i, n)
      if (mode === 'nest') {
        const inset = 0.105 * i
        const q = projectBox(b, [inset, inset, 1 - 2 * inset, 1 - 2 * inset])
        glassPlate(s, q, k, null, false)
        label(s, name, projectBox(q, [.13,.02,.74,.16]), .86, rgba(accent, k))
      } else if (mode === 'tiers') {
        const spread = (n - 1 - i) * .14
        const w = .83 - spread
        const q = projectBox(b, [(1 - w) / 2, (i + (1 - k) * .4) / n, w, .77 / n])
        node(s, q, name, k, i === 0)
      } else {
        const cell = projectBox(b, [i % 2 * .5, Math.floor(i / 2) * .5, .5, .5])
        c.fillStyle = rgba(accent, (i === 3 ? .27 : .12) * k)
        c.fillRect(cell.x, cell.y, cell.w, cell.h)
        label(s, name, cell, .47, rgba(accent, k))
        dot(s, [cell.x + cell.w * .12, cell.y + cell.h * .16], cell.h * .038, k)
      }
    })
    return
  }
  if (mode === 'balance') {
    const dip = Math.sin(p * Math.PI * 2.4) * (1 - p) * b.h * .15
    const a: Pt = [b.x + b.w * .19, y - dip]
    const z: Pt = [b.x + b.w * .81, y + dip]
    link(s, [a, z], E.out3(p))
    link(s, [[x - b.w * .1,y + b.h * .39],[x,y],[x + b.w * .1,y + b.h * .39]], p)
    rows.forEach(({ name }, i) => {
      const [cx, cy] = i === 0 ? a : z
      node(s, {x:cx - b.w*.18,y:cy - b.h*.33,w:b.w*.36,h:b.h*.27}, name, revealAt(p,i,2))
    })
    return
  }
  const ends = [projectBox(b, [.01,.53,.28,.28]), projectBox(b, [.71,.53,.28,.28])]
  const start = edgeToward(ends[0]!, center(ends[1]!))
  const end = edgeToward(ends[1]!, center(ends[0]!))
  if (mode === 'exchange') {
    link(s, [start,[start[0] + b.w * .08,y - b.h * .21],[end[0] - b.w * .08,y - b.h*.21],end], E.out3(p), true)
    link(s, [end,[end[0] - b.w*.09,y + b.h*.43],[start[0] + b.w*.09,y + b.h*.43],start], clamp(p * 2 - 1), true)
  } else {
    const bridge = projectBox(b,[.31,.08,.38,.30])
    link(s, [start,edgeToward(bridge,start),edgeToward(bridge,end),end], p)
    node(s, bridge, rows[1]?.name ?? '', revealAt(p,1,3), true)
  }
  ends.forEach((q,i) => node(s,q,rows[i ? n - 1 : 0]?.name ?? '',revealAt(p,i,2)))
}

function editDemo(s: GlassStage, b: Box, mode: Mode, rows: Row[], p: number): void {
  const { c, accent } = s
  const n = rows.length
  if (mode === 'keyframes' || mode === 'wave') {
    const y = b.y + b.h * .48
    if (mode === 'wave') {
      for (let i = 0; i < 45; i += 1) {
        const h = b.h * (.08 + hash(i, 13) * .49)
        const x = b.x + b.w * (i + .5) / 45
        c.fillStyle = rgba(accent, i / 45 <= p ? .87 : .28)
        c.fillRect(x, y - h / 2, b.w * .012, h)
      }
    } else link(s, [[b.x, y], [b.x + b.w, y]], 1)
    rows.forEach(({ name }, i) => {
      const f = (i + .5) / n
      const x = b.x + b.w * f
      const k = revealAt(p,i,n)
      if (mode === 'keyframes') {
        c.save()
        c.translate(x,y)
        c.rotate(Math.PI / 4)
        c.fillStyle = rgba(accent,k)
        const d = Math.min(b.h * .12, b.w * .04)
        c.fillRect(-d / 2,-d / 2,d,d)
        c.restore()
      } else link(s, [[x,y-b.h*.31],[x,y]],k)
      label(s, name, projectBox(b,[i/n,.72,1/n,.26]),.46,rgba(accent,k))
    })
    const playhead = b.x + b.w * E.io2(p)
    link(s, [[playhead,b.y],[playhead,b.y+b.h*.71]],1)
    return
  }
  if (mode === 'aim') {
    const hit = Math.min(n - 1, Math.floor(p * n))
    rows.forEach(({ name }, i) => {
      const q = projectBox(b,[.06 + i % 2 * .49, .08 + Math.floor(i / 2) * .49, .40, .37])
      node(s, q, name, revealAt(p,i,n), hit === i)
      if (hit === i) {
        c.fillStyle = accent
        const [x,y] = [q.x + q.w*.79,q.y + q.h*.76]
        const r = Math.min(q.w,q.h)*.25
        c.beginPath()
        c.moveTo(x,y-r)
        c.lineTo(x+r*.78,y+r*.56)
        c.lineTo(x+r*.25,y+r*.42)
        c.lineTo(x,y+r*.74)
        c.closePath()
        c.fill()
      }
    })
    return
  }
  const rollback = clamp((p - .52) / .48)
  const active = Math.min(n - 1, Math.floor((1 - rollback) * n))
  rows.forEach(({ name }, i) => {
    const k = revealAt(mode === 'undo' ? clamp(p * 2) : p, i, n)
    const row = projectBox(b, [.01,(i + .09) / n,.98,.82 / n])
    if (mode === 'tracks') {
      node(s, projectBox(row,[.02,.06,.29,.88]), name, k)
      const trackStart = .38 + i * .06
      const clip = projectBox(row,[trackStart,.19,(.55 - i * .07) * k,.63])
      c.fillStyle = rgba(chartColor(accent,i),.57)
      c.fillRect(clip.x,clip.y,clip.w,clip.h)
    } else if (mode === 'inputs') {
      const field = /^([^:：]+)[:：](.*)$/.exec(name)
      label(s, field?.[1] ?? name, projectBox(row, [.0, .04, .33, .92]), .47, rgba(accent, k))
      node(s, projectBox(row, [.34, .04, .48, .92]), field?.[2] ?? '', k)
      if (k > .90) label(s, '✓', projectBox(row, [.86, .05, .13, .90]), .58, accent)
    } else node(s, row, name, k, i === active)
  })
}

export function drawGlassMgMore(s: GlassStage, b: Box, def: GlassMgExtension, rows: Row[], unit: string, progress: number): void {
  const selected = rows.slice(0, def.max)
  switch (def.family) {
    case 'flow': flow(s, b, def.mode, selected, progress); break
    case 'data': data(s, b, def.mode, selected, unit, progress); break
    case 'relation': relation(s, b, def.mode, selected, progress); break
    case 'interface': editDemo(s, b, def.mode, selected, progress); break
  }
}
