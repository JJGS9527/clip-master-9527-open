import type { Box } from './fxWgKit'
import { rgba } from './motionLib/kit'

export const LIVE_DIAGRAMS = ['flow', 'compare', 'loop', 'ladder', 'fan'] as const
export type LiveDiagram = typeof LIVE_DIAGRAMS[number]
type Point = readonly [number, number]
type Curve = readonly [Point, Point, Point, Point]
type Link = { curve: Curve; start: number; end: number }
type Node = { point: Point; at: number; align: CanvasTextAlign; textY: number; span: number }
type Layout = { links: Link[]; nodes: Node[] }
const unit = (t: number): number => Math.max(0, Math.min(1, t))
const ease = (t: number): number => { const v = unit(t); return v * v * (3 - 2 * v) }
const between = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

/** Exact subcurve from De Casteljau, with an arc-length lookup for a steadily moving leading tip. */
export function liveCurvePrefix(curve: Curve, amount: number): Curve {
  const prefix = (t: number): Curve => {
    const [a, b, c, d] = curve
    const ab = between(a, b, t), bc = between(b, c, t), cd = between(c, d, t)
    const left = between(ab, bc, t), right = between(bc, cd, t)
    return [a, ab, left, between(left, right, t)]
  }
  if (amount <= 0) return prefix(0)
  if (amount >= 1) return curve
  const distances = [0]
  let previous = curve[0]
  for (let i = 1; i <= 28; i++) {
    const p = prefix(i / 28)[3]
    distances[i] = distances[i - 1] + Math.hypot(p[0] - previous[0], p[1] - previous[1])
    previous = p
  }
  const wanted = distances[28] * amount
  const upper = distances.findIndex((d) => d >= wanted)
  const lower = Math.max(0, upper - 1)
  const fraction = (wanted - distances[lower]) / Math.max(.00001, distances[upper] - distances[lower])
  return prefix((lower + fraction) / 28)
}

function arc(from: Point, to: Point, tall: boolean, bend: number): Curve {
  if (tall) return [from,[from[0]+bend, between(from,to,.36)[1]],[to[0]+bend,between(from,to,.66)[1]],to]
  return [from,[between(from,to,.38)[0],from[1]+bend],[between(from,to,.69)[0],to[1]+bend],to]
}

export function liveDiagramLayout(b: Box, kind: LiveDiagram, count: number, tall: boolean): Layout {
  const links: Link[] = []
  const nodes: Node[] = []
  const xy = (x:number,y:number):Point => [b.x+b.w*x,b.y+b.h*y]
  const bridge = (curve: Curve, start: number, end: number) => links.push({ curve, start, end })
  if (count < 2) {
    if (count === 1) nodes.push({ point:xy(.50,.50),at:0,align:'center',textY:b.y+b.h*.73,span:b.w*.86 })
    return { links,nodes }
  }
  const columns = tall && count > 2 && kind !== 'loop'
  if (kind === 'fan') {
    const source=xy(.12,.51)
    const fork=xy(.26,.51)
    bridge([source,xy(.17,.51),xy(.22,.51),fork],0,.22)
    for(let i=0;i<count;i++) {
      const f=count===1?.5:i/(count-1)
      const p=xy(.63+(1-Math.abs(.5-f)*2)*.07,.09+f*.82)
      const y=p[1]
      bridge([fork,[b.x+b.w*.43,fork[1]],[b.x+b.w*.48,y],p],.22+i*.035,.78+i*.048)
      nodes.push({point:p,at:.75+i*.047,align:'left',textY:y,span:b.w*.27})
    }
    return {links,nodes}
  }
  if (kind === 'compare' && !columns) {
    const origin = xy(.50, .10)
    const junction = xy(.50, .36)
    bridge([origin,xy(.50,.19),xy(.50,.28),junction],0,.27)
    for (let i=0;i<count;i++) {
      const dest = xy((i+.5)/count,.65)
      bridge([junction,[junction[0],b.y+b.h*.55],[dest[0],b.y+b.h*.42],dest],.27+i*.045,.86+i*.025)
      nodes.push({ point:dest,at:.83+i*.024,align:'center',textY:dest[1]+b.h*.15,span:b.w/count*.88 })
    }
    return { links,nodes }
  }
  if (kind === 'loop') {
    const step = Math.PI*2/count
    const rx = b.w*(tall?.29:.34), ry = b.h*.32
    const center = xy(.50,.46)
    const theta = -Math.PI*.5 - (count === 2 ? .45 : 0)
    const position = (a:number):Point => [center[0]+rx*Math.cos(a),center[1]+ry*Math.sin(a)]
    const tangent = (a:number):Point => [-rx*Math.sin(a), ry*Math.cos(a)]
    const handle = 4/3*Math.tan(step/4)
    for(let i=0;i<count;i++) {
      const a=theta+i*step, z=a+step
      const p=position(a), q=position(z), t0=tangent(a), t1=tangent(z)
      bridge([p,[p[0]+handle*t0[0],p[1]+handle*t0[1]],[q[0]-handle*t1[0],q[1]-handle*t1[1]],q],i/count,(i+1)/count)
      nodes.push({ point:p, at:i/count, align:'center', textY:p[1]+(p[1] < center[1] ? -1 : 1)*b.h*.12, span:b.w*(count>3?.22:.28) })
    }
    return {links,nodes}
  }
  for (let i=0;i<count;i++) {
    const f=count===1?.5:i/(count-1)
    const stair=kind==='ladder' ? (.5-f)*.38 : 0
    const p=columns ? xy(.13+(kind==='ladder'? f*.19:0),.10+f*.79) : xy((i+.5)/count,.50+stair)
    const at=count>1 ? i/(count-1) : 0
    const previous=nodes[i-1]
    if (previous) bridge(arc(previous.point,p,columns,(i%2 ? 1 : -1)*Math.min(b.w,b.h)*.14),previous.at,at)
    nodes.push({ point:p,at,align:columns?'left':'center',textY:columns?p[1]:p[1]+b.h*.19,span:columns?b.w*.56:b.w/count*.85 })
  }
  return {links,nodes}
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
export type DiagramLook = { ink:string; accent:string; scale:number; weight:number; node:number; trail:number; treatment?: 'direct' | 'focus' | 'notes'; titleIn?: number; decoration?: number }
const typeface='"Noto Sans SC", sans-serif'

export function drawLiveDiagram(g: Ctx, b: Box, kind: LiveDiagram, title: string, labels: string[], p: number, look: DiagramLook): void {
  const { ink,accent,scale,weight,node,trail }=look
  const compact=b.w/b.h<1.12
  const limited=Math.min(b.w,b.h)
  g.save()
  g.beginPath()
  g.rect(b.x,b.y,b.w,b.h)
  g.clip()
  g.fillStyle=ink
  g.textAlign='left'
  g.textBaseline='middle'
  const modern = look.treatment
  const inTitle = look.titleIn ?? 1
  const decoration = look.decoration ?? 0
  const headline = Math.min(b.h*(modern === 'focus' ? .188 : .16),b.w*.093)*scale
  const titleAt = b.y+b.h*.135
  g.font=(modern === 'focus' ? 'italic 760 ' : '760 ')+headline+'px '+(modern === 'focus' ? 'Georgia, serif' : typeface)
  if (modern) {
    g.save()
    g.globalAlpha *= inTitle
    if (decoration && modern !== 'direct') {
      const measure = Math.min(g.measureText(title).width,b.w*.91)
      const width = measure * ease(p*2)
      if (width > 1) {
        g.beginPath()
        g.roundRect(b.x+b.w*.04,titleAt+headline*.50,width,headline*.14,headline*.07)
        g.fillStyle=rgba(accent,decoration*(modern==='focus'?.45:.55))
        g.fill()
      }
    }
    g.fillStyle=ink
    g.fillText(title,b.x+b.w*.04,titleAt+headline*(1-inTitle)*.34,b.w*.91)
    g.restore()
  } else g.fillText(title,b.x+b.w*.04,titleAt,b.w*.91)
  if (!labels.length) {g.restore();return}
  const graph={ x:b.x+b.w*.04,y:b.y+b.h*.28,w:b.w*.92,h:b.h*.62 }
  const plan=liveDiagramLayout(graph,kind,labels.length,compact)
  const line=Math.max(1,limited*.008*weight)
  const radius=Math.max(1.8,limited*.021*node)
  g.lineCap='round'
  g.lineJoin='round'
  for(const link of plan.links) {
    const trace=(curve:Curve) => {
      const [a,v,c,z]=curve
      g.beginPath();g.moveTo(a[0],a[1]);g.bezierCurveTo(v[0],v[1],c[0],c[1],z[0],z[1]);g.stroke()
    }
    g.lineWidth=line
    g.strokeStyle=rgba(ink,.19*trail)
    if(trail>0) trace(link.curve)
    if(p<=link.start) continue
    const f=unit((p-link.start)/Math.max(.001,link.end-link.start))
    const partial=liveCurvePrefix(link.curve,f)
    g.strokeStyle=accent
    trace(partial)
    if(f<1 && (modern || trail>0)) {
      const [, , c,z]=partial
      const theta=Math.atan2(z[1]-c[1],z[0]-c[0])
      const arrow=line*3.1
      g.beginPath()
      g.moveTo(z[0]-Math.cos(theta-.53)*arrow,z[1]-Math.sin(theta-.53)*arrow)
      g.lineTo(z[0],z[1])
      g.lineTo(z[0]-Math.cos(theta+.53)*arrow,z[1]-Math.sin(theta+.53)*arrow)
      g.stroke()
    }
  }
  for(const [index,item] of plan.nodes.entries()) {
    const k=item.at===0 ? ease(p*7.4) : ease((p+.08-item.at)/.11)
    if(k<=0) continue
    g.save()
    g.globalAlpha*=k
    g.strokeStyle=rgba(ink,.50)
    g.lineWidth=Math.max(1,line*.7)
    g.fillStyle=accent
    const [x,y]=item.point
    const r=radius*(.78+.22*k)
    g.beginPath()
    if (modern === 'focus') g.roundRect(x-r,y-r,r*2,r*2,r*.32)
    else g.arc(x,y,r,0,Math.PI*2)
    g.fill();g.stroke()
    if (modern && decoration) {
      const wave = ease((p-item.at+.055)/.13)
      g.beginPath()
      g.arc(x,y,r*(1.14+wave*.84),0,Math.PI*2)
      g.lineWidth=Math.max(1,line*.64)
      g.strokeStyle=rgba(accent,(1-wave)*decoration*.8)
      g.stroke()
    }
    g.fillStyle=ink
    g.textAlign=item.align
    const size=Math.min(b.h*(compact?.10:.086),limited*(compact?.093:.082))*scale
    g.font=(modern === 'notes' ? '700 ' : '630 ')+size+'px '+typeface
    const textX=x+(item.align==='left'?radius*2.1:0)
    const textY=item.textY+size*(modern ? .53 : .25)*(1-k)
    if (modern === 'notes' && decoration) {
      const width=Math.min(item.span,g.measureText(labels[index]).width)
      g.fillStyle=rgba(accent,decoration*.21)
      g.fillRect(textX-(item.align==='center'?width/2:0),textY+size*.15,width*k,size*.41)
      g.fillStyle=ink
    }
    g.fillText(labels[index],textX,textY,item.span)
    g.restore()
  }
  g.restore()
}

