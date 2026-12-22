import { GLASS_MG, glassMgItems } from '@kb/project-schema'
import type { Box } from './fxCleanKit'
import type { GlassCopy } from './fxGlassCards'
import { glassPlate, glassRows, glassType, projectBox, type GlassStage } from './fxGlassDrawing'
import { clamp, E, rgba } from './motionLib/kit'
import { center, connect, dot, label, link, node, revealAt, type Pt } from './fxGlassMgPrimitives'
import { drawGlassMgMore } from './fxGlassMgMore'

type Mode = (typeof GLASS_MG)[number]['mode']
type Row = ReturnType<typeof glassMgItems>[number]

function flow(s: GlassStage, b: Box, mode: Mode, rows: Row[], p: number): void {
  const values = rows.slice(0, mode === 'fork' ? 3 : mode === 'lanes' ? 2 : 5)
  const n = values.length
  const cell = 1 / n
  const mid = (i: number): number => (i + 0.5) * cell
  const boxes = values.map((_, i) => {
    if (mode === 'fork') return i === 0 ? projectBox(b, [.06,.36,.38,.28]) :
      projectBox(b, [.59,.08 + (i - 1) * .57,.36,.27])
    if (mode === 'lanes') return projectBox(b, [.01,.18 + i * .49,.24,.27])
    if (mode === 'funnel') {
      const width = .96 - i * .58 / Math.max(1, n - 1)
      return projectBox(b, [(1 - width) / 2, i * cell + cell * .08,width,cell * .82])
    }
    if (mode === 'cycle') {
      const angle = -Math.PI / 2 + i * Math.PI * 2 / n
      return projectBox(b, [.36 + Math.cos(angle) * .31,.38 + Math.sin(angle) * .30,.28,.23])
    }
    if (mode === 'timeline') return projectBox(b, [i * cell + cell * .07, i % 2 ? .62 : .05, cell * .86,.28])
    return projectBox(b, [i * cell + cell * .06,.34,cell * .88,.32])
  })
  if (mode === 'timeline') {
    link(s, [[b.x, b.y + b.h / 2], [b.x + b.w, b.y + b.h / 2]], p, true)
    boxes.forEach((q, i) => {
      const [x, y] = center(q)
      const d: Pt = [x, b.y + b.h / 2]
      const k = revealAt(p, i, n)
      link(s, [d, [x, y]], k)
      dot(s, d, b.h * .028, k)
    })
  } else if (mode === 'lanes') {
    boxes.forEach((q, i) => {
      const [, y] = center(q)
      link(s, [[q.x + q.w,y],[b.x + b.w * .98,y]], p, true)
      for (let j = 1; j <= 3; j += 1) {
        const stage = clamp(p * (3 + i * .5) - j + 1)
        dot(s, [b.x + b.w * (.28 + j * .18), y], b.h * .035, stage)
      }
    })
  } else {
    for (let i = 1; i < n; i += 1) {
      connect(s, boxes[mode === 'fork' ? 0 : i - 1]!, boxes[i]!, revealAt(p, i, n), mode !== 'funnel')
    }
    if (mode === 'cycle' && n > 2) connect(s, boxes[n - 1]!, boxes[0]!, p, true)
  }
  values.forEach(({name}, i) => {
    node(s, boxes[i]!, name, revealAt(p,i,n), i === n - 1)
    if (mode === 'steps') {
      label(s, String(i + 1).padStart(2, '0'), projectBox(b, [mid(i) - cell * .34,.65,cell * .68,.22]), .42, rgba(s.accent,revealAt(p,i,n)))
    }
  })
}

function data(s: GlassStage, b: Box, mode: Mode, input: Row[], unit: string, p: number): void {
  const { c, accent } = s
  const rows = input.filter((row) => row.value !== null).slice(0, mode === 'rings' ? 3 : 6)
  if (!rows.length) return
  const peak = Math.max(1, ...rows.map((r) => r.value!))
  const fmt = (value: number): string => `${Math.round(value * 100) / 100}${unit}`
  if (mode === 'counter') {
    label(s, fmt(rows[0]!.value! * E.out3(p)), projectBox(b, [.06,.02,.88,.69]), .94, accent)
    label(s, rows[0]!.name, projectBox(b, [.10,.69,.8,.26]))
    return
  }
  if (mode === 'rings' || mode === 'meter') {
    const list = mode === 'meter' ? rows.slice(0, 1) : rows
    list.forEach(({name,value}, i) => {
      const cell = 1 / list.length
      const [x,y] = center(projectBox(b,[i * cell,.04,cell,.68]))
      const radial = mode === 'meter' ? Math.min(b.w * .36, b.h * .40) : Math.min(b.w * cell * .36,b.h * .30)
      const start = mode === 'meter' ? Math.PI * .82 : -Math.PI / 2
      const sweep = mode === 'meter' ? Math.PI * 1.36 : Math.PI * 2
      for (const active of [false, true]) {
        c.beginPath()
        c.arc(x,y,radial,start,start + sweep * (active ? clamp(value! / 100) * E.out3(p) : 1))
        c.lineWidth = radial * .13 * s.edge
        c.strokeStyle = rgba(accent, active ? .95 : .25)
        c.stroke()
      }
      if (mode === 'meter') {
        for (let t = 0; t <= 10; t += 1) {
          const a = start + sweep * t / 10
          dot(s,[x + Math.cos(a) * radial * 1.18,y + Math.sin(a) * radial * 1.18],radial * .038, .66)
        }
      }
      label(s, `${Math.round(clamp(value!, 0, 100) * E.out3(p))}%`, {x:x-radial,y:y-radial*.38,w:radial*2,h:radial*.76}, .74, accent)
      label(s,name,projectBox(b,[i*cell,.72,cell,.25]))
    })
    return
  }
  if (mode === 'bars') {
    const band = 1 / rows.length
    rows.forEach(({name,value}, i) => {
      const k = revealAt(p,i,rows.length)
      const box = projectBox(b,[.32, i * band + band * .25,.46,band * .48])
      c.fillStyle = rgba(accent,.22)
      c.fillRect(box.x,box.y,box.w,box.h)
      c.fillStyle = rgba(accent,.87)
      c.fillRect(box.x,box.y,box.w * value! / peak * k,box.h)
      label(s,name,projectBox(b,[0,i*band,.31,band]))
      label(s,fmt(value!),projectBox(b,[.79,i*band,.21,band]), .45, rgba(accent,k))
    })
    return
  }
  const pts: Pt[] = []
  const width = 1 / rows.length
  rows.forEach(({name,value}, i) => {
    const x = i * width
    const k = revealAt(p,i,rows.length)
    const ratio = value! / peak
    label(s,name,projectBox(b,[x,.82,width,.18]),.49)
    const [px,py] = center(projectBox(b,[x + width / 2,.76 - .60 * ratio,0,0]))
    pts.push([px,py])
    if (mode === 'columns') {
      const q = projectBox(b, [x + width * .25,.77 - .58 * ratio * k,width * .5,.58 * ratio * k])
      if (q.h > 1) {
        c.fillStyle = rgba(accent,.84)
        c.fillRect(q.x, q.y, q.w, q.h)
      }
    } else dot(s,[px,py],b.h*.035,k)
    label(s,fmt(value!),projectBox(b,[x,.63 - .58 * ratio * (mode === 'columns' ? k : 1),width,.12]),.66,rgba(accent,k))
  })
  if (mode === 'slope' && pts.length > 1) link(s,pts,p)
  else link(s,[[b.x,b.y+b.h*.79],[b.x+b.w,b.y+b.h*.79]], 1)
}

function relation(s: GlassStage, b: Box, mode: Mode, rows: Row[], p: number): void {
  if (mode === 'overlap') {
    const {c,accent} = s
    const r = Math.min(b.w * .27,b.h * .43)
    const [x,y] = center(b)
    for (const sign of [-1,1]) {
      c.beginPath()
      c.arc(x + sign * r * .57 * (2 - p), y, r, 0, Math.PI * 2)
      c.fillStyle = rgba(accent, sign === -1 ? .27 : .40)
      c.strokeStyle = rgba(accent,.76)
      c.lineWidth = Math.max(0.8,r*.026*s.edge)
      c.fill()
      c.stroke()
    }
    label(s,rows[0]?.name ?? '', {x:x-r*1.47,y:y-r*.33,w:r*.93,h:r*.66})
    label(s,rows[1]?.name ?? '', {x:x+r*.54,y:y-r*.33,w:r*.93,h:r*.66})
    label(s,rows[2]?.name ?? '', {x:x-r*.45,y:y-r*.33,w:r*.90,h:r*.66}, .46, rgba(accent,E.out3(p)))
    return
  }
  if (mode === 'quadrant') {
    const [x,y] = center(b)
    link(s,[[b.x,y],[b.x+b.w,y]],p)
    link(s,[[x,b.y+b.h],[x,b.y]],p)
    rows.slice(0,4).forEach(({name},i) => node(s,projectBox(b,[i%2*.52+.025,Math.floor(i/2)*.53+.055,.43,.35]),name,revealAt(p,i,4),i===0))
    return
  }
  const values = rows.slice(0,5)
  const n = values.length
  const boxes = values.map((_,i) => {
    if (mode === 'tree') return i === 0 ? projectBox(b,[.29,.04,.42,.27]) :
      projectBox(b,[(i-.94)/Math.max(1,n-1),.65,.87/Math.max(1,n-1),.27])
    if (mode === 'chain') return projectBox(b,[i/n+.03,.11 + (i % 2) * .46,.88/n,.33])
    if (i === 0) return projectBox(b,[.34,.37,.32,.26])
    const angle = (i - 1) / Math.max(1,n-1) * Math.PI * 2 - Math.PI / 2 + (mode === 'orbit' ? p * .64 : Math.PI / 4)
    return projectBox(b,[.37+Math.cos(angle)*.35,.39+Math.sin(angle)*.34,.26,.22])
  })
  if (mode === 'orbit') {
    const [x,y] = center(b)
    s.c.beginPath()
    s.c.ellipse(x,y,b.w*.36,b.h*.35,0,-Math.PI/2,-Math.PI/2+Math.PI*2*p)
    s.c.lineWidth = s.edge * Math.max(.6,b.h*.012)
    s.c.strokeStyle = rgba(s.accent,.5)
    s.c.stroke()
  }
  for (let i=1;i<n;i+=1) {
    const a = center(boxes[mode === 'chain' ? i-1 : 0]!)
    const z = center(boxes[i]!)
    const path: Pt[] = mode === 'tree' ? [a,[a[0],(a[1]+z[1])/2],[z[0],(a[1]+z[1])/2],z] : [a,z]
    link(s,path,revealAt(p,i,n), mode === 'chain')
  }
  values.forEach(({name},i) => node(s,boxes[i]!,name,revealAt(p,i,n),i===0))
}

function interfaceDemo(s: GlassStage, b: Box, mode: Mode, rows: Row[], p: number): void {
  const {c,accent} = s
  if (mode === 'slider') {
    const div = .15 + E.io2(p) * .70
    const x = b.x + b.w * div
    node(s,projectBox(b,[.01,.10,.98,.80]),'',1)
    c.fillStyle = rgba(accent,.20)
    c.fillRect(b.x+b.w*.03,b.y+b.h*.14,b.w*(div-.03),b.h*.72)
    link(s,[[x,b.y+b.h*.09],[x,b.y+b.h*.91]],1)
    dot(s,[x,b.y+b.h*.5],b.h*.06,1)
    label(s, rows[0]?.name ?? '', projectBox(b,[.02,.24,.44,.21]))
    label(s, rows[1]?.name ?? '', projectBox(b,[.53,.56,.44,.21]))
    return
  }
  if (mode === 'pipeline') {
    const n = Math.min(rows.length,5)
    const y = b.y + b.h*.52
    link(s,[[b.x+b.w*.08,y],[b.x+b.w*.92,y]],1)
    for (let i=0;i<n;i+=1) {
      const f = (i + .5) / n
      dot(s,[b.x+b.w*f,y],b.h*.042,revealAt(p,i,n))
      label(s,rows[i]!.name,projectBox(b,[i/n,i%2?.64:.12,1/n,.23]))
    }
    dot(s,[b.x+b.w*(.08+.84*p),y],b.h*.066,1)
    return
  }
  const count = Math.min(rows.length, mode === 'deck' ? 4 : 5)
  for (let i=0;i<count;i+=1) {
    const k = revealAt(p,i,count)
    const height = mode === 'deck' ? .36 : .86/count
    const x = mode === 'deck' ? i * .105 : .03
    const y = mode === 'deck' ? i*.19 : i/count+.03
    const q = projectBox(b,[x,y + (1-k)*.07,mode === 'deck' ? .68 : .94,height])
    if (mode === 'typing') {
      const chars = Array.from(rows[i]!.name)
      node(s,q,`› ${chars.slice(0, Math.ceil(k * chars.length)).join('')}${k < .98 ? '▏' : ''}`,k)
    } else {
      node(s,q,rows[i]!.name,k,mode === 'queue' && k>.97)
      if (mode === 'queue' && k > .97) label(s,'✓', projectBox(q,[.81,0,.16,1]),.56,accent)
    }
  }
  if (mode === 'scan') {
    const y = b.y + b.h * E.io2(p)
    c.fillStyle = rgba(accent,.19)
    c.fillRect(b.x,y-b.h*.07,b.w,b.h*.07)
    link(s,[[b.x,y],[b.x+b.w,y]],1)
  }
}

export function drawGlassMg(s: GlassStage, def: (typeof GLASS_MG)[number], copy: GlassCopy, unit: string, progress: number): void {
  const {c,w,h} = s
  const k = E.out3(clamp(s.entry))
  if (k < 0.003) return
  const short = Math.min(w,h)
  const wide = w > h * 1.12
  const b = { x:w * (wide ? .55 : .045), y:h*.085, w:w * (wide ? .40 : .91), h:Math.min(h*.49,short*.80) }
  const rows = def.numeric ? glassMgItems(copy.items) : glassRows(copy.items).map((name) => ({ name, value: null }))
  c.save()
  c.globalAlpha *= k
  c.translate(0,(1-k)*h*.024)
  glassPlate(s,b)
  glassType(c,copy.title,b.x+b.w*.5,b.y+b.h*.16,Math.min(b.h*.125,b.w*.087)*s.titleScale,b.w*.87,{font:s.font,weight:760})
  if (copy.note) label(s,copy.note,projectBox(b,[.075,.86,.85,.11]),.53,'#d1deec')
  if (rows.length) {
    const chart = projectBox(b,[.075, .28, .85, copy.note ? .54 : .62])
    if (def.family !== 'original') drawGlassMgMore(s, chart, def, rows, unit, progress)
    else if (def.numeric) data(s,chart,def.mode,rows,unit,progress)
    else if (['steps','timeline','cycle','funnel','fork','lanes'].includes(def.mode)) flow(s,chart,def.mode,rows,progress)
    else if (['hub','tree','overlap','orbit','chain','quadrant'].includes(def.mode)) relation(s,chart,def.mode,rows,progress)
    else interfaceDemo(s,chart,def.mode,rows,progress)
  }
  c.restore()
}
