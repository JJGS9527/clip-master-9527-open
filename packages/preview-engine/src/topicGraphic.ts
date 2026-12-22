import { TOPIC_GRAPHIC_KINDS, TOPIC_GRAPHIC_NAMES, TOPIC_GRAPHIC_NUMERIC, parseTopicGraphic, type TopicGraphic } from '@kb/project-schema'
import type { Box } from './fxWgKit'
import { motion, P, rgba } from './motionLib/kit'

type Canvas = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
export type TopicLook = { ink: string; accent: string; surface?: string; scale: number; treatment?: 'plain' | 'paper' | 'candy'; weight?: number; node?: number; trail?: number }

const font = '"Noto Sans SC", sans-serif'
const bound = (v: number): number => Math.min(1, Math.max(0, v))
const fade = (v: number): number => { const t = bound(v); return t * t * (3 - 2 * t) }
const numbers = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 12 })
const scientific = new Intl.NumberFormat('en-US', { notation: 'scientific', maximumSignificantDigits: 12 })
const valueText = (x: number): string => x !== 0 && Math.abs(x) < .0001 ? scientific.format(x) : numbers.format(x)
const sized = (b: Box, p: number): number => Math.min(b.w * p * 2.1, b.h * p)
const mix = (a: number, b: number, t: number): number => a + (b - a) * t

function label(g: Canvas, text: string, x: number, y: number, width: number, height: number, color: string, weight = 650, align: CanvasTextAlign = 'left'): void {
  if (!text || width < 1 || height < 1) return
  g.font = weight + ' ' + height + 'px ' + font
  const scale = Math.min(1, width / Math.max(1, g.measureText(text).width))
  g.font = weight + ' ' + height * scale + 'px ' + font
  g.textAlign = align
  g.textBaseline = 'middle'
  g.fillStyle = color
  g.fillText(text, x, y, width)
}

function panel(g: Canvas, b: Box, radius: number, fill: string): void {
  if (b.w <= .08 || b.h <= .08) return
  g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, Math.max(0, radius)); g.fillStyle = fill; g.fill()
}

function line(g: Canvas, x: number, y: number, X: number, Y: number, color: string, width: number): void {
  g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.lineWidth = width; g.strokeStyle = color; g.stroke()
}

function point(g: Canvas, x: number, y: number, radius: number, color: string): void {
  g.fillStyle = color
  g.beginPath(); g.arc(x, y, Math.max(.1, radius), 0, Math.PI * 2); g.fill()
}

const phase = (p: number, index: number, count: number): number =>
  fade((p - index * .43 / Math.max(1, count - 1)) / .57)

function detailLines(g: Canvas, text: string, available: number, size: number): string[] {
  g.font = '500 ' + size + 'px ' + font
  if (g.measureText(text).width <= available) return [text]
  const characters = Array.from(text)
  let end = Math.ceil(characters.length / 2)
  const aSpace = characters.lastIndexOf(' ', end + Math.ceil(end * .15))
  if (aSpace > end * .70) end = aSpace
  return [characters.slice(0, end).join('').trim(), characters.slice(end).join('').trim()]
}

function blockSize(g: Canvas, lines: string[], available: number, size: number, weight: number): number {
  g.font = weight + ' ' + size + 'px ' + font
  const width = Math.max(1, ...lines.map(text=>g.measureText(text).width))
  return size * Math.min(1, available / width)
}

function drawCards(g: Canvas, b: Box, graphic: TopicGraphic, p: number, look: TopicLook): void {
  const items = graphic.items
  const metric = graphic.kind === 'metric'
  const compact = b.w / b.h < 1.22
  const columns = compact ? (items.length <= 3 ? 1 : 2) : (items.length === 4 ? 2 : items.length)
  const rows = Math.ceil(items.length / columns)
  const gap = Math.min(b.w, b.h) * .040
  const w = (b.w - (columns - 1) * gap) / columns
  const h = (b.h - (rows - 1) * gap) / rows
  items.forEach((item, i) => {
    const q = phase(p, i, items.length)
    const x = b.x + (i % columns) * (w + gap)
    const y = b.y + Math.floor(i / columns) * (h + gap) + (1 - q) * Math.min(h * .14, 20)
    const s = Math.min(w * .16, h * .22)
    g.save()
    g.globalAlpha *= q
    panel(g, { x, y, w, h }, Math.min(w, h) * (look.treatment === 'candy' ? .23 : .105), rgba(i % 2 === 0 ? look.accent : look.ink, .13))
    if (metric) {
      const side = compact && items.length > 1
      label(g, valueText(item.value!), side ? x + w * .96 : x + w * .50, y + h * (side ? .50 : .37),
        w * (side ? .43 : .85), s * (side ? 1.28 : 1.73) * look.scale, look.accent, 850, side ? 'right' : 'center')
      label(g, item.label, side ? x + w * .055 : x + w * .50, y + h * (side ? item.detail ? .33 : .50 : .66),
        w * (side ? .48 : .86), s * .92 * look.scale, look.ink, 740, side ? 'left' : 'center')
      if (item.detail) label(g, item.detail, side ? x + w * .055 : x + w * .50, y + h * (side ? .71 : .85),
        w * (side ? .48 : .86), s * .66 * look.scale, look.ink, 540, side ? 'left' : 'center')
    } else {
      label(g, item.label, x + w * .079, y + h * .29, w * .84, s * look.scale, look.accent, 820)
      const lines=detailLines(g,item.detail??'',w*.84,s*.78*look.scale)
      const bodySize=blockSize(g,lines,w*.84,s*.78*look.scale,560)
      lines.forEach((text,l)=>{
        label(g,text,x+w*.079,y+h*(lines.length===2?.62+l*.17:.65),w*.84,bodySize,look.ink,560)
      })
    }
    g.restore()
  })
}

function drawBars(g: Canvas, b: Box, graphic: TopicGraphic, p: number, look: TopicLook): void {
  const data = graphic.items
  const values = data.map(x => x.value!)
  const low = Math.min(0, ...values), high = Math.max(0, ...values)
  const scale = high === low ? 1 : high - low
  const width = b.w * .48, x = b.x + b.w * .29
  const zero = x + width * (-low / scale)
  const h = b.h / data.length
  const size = Math.min(h * .49, b.w * .060) * look.scale
  line(g, zero, b.y, zero, b.y + b.h, rgba(look.ink, .43 * (look.trail ?? .65)), Math.max(1, b.w * .002))
  for (const [i, row] of data.entries()) {
    const v = values[i]
    const q = phase(p, i, data.length)
    const y = b.y + h * (i + .5)
    const end = zero + (v / scale) * width * q
    const bar = { x: Math.min(zero, end), y: y - h * .25, w: Math.abs(end - zero), h: h * .50 }
    panel(g, bar, h * (look.treatment === 'candy' ? .25 : .15), v < 0 ? rgba(look.ink, .67) : look.accent)
    if (v===0) point(g, zero, y, h * .066 * q, look.accent)
    label(g, row.label, b.x, y, b.w * .26, size, look.ink)
    g.save(); g.globalAlpha *= q
    label(g, valueText(v), b.x + b.w, y, b.w * .20, size, look.ink, 800, 'right')
    g.restore()
  }
}

function axisValues(values: number[]): [number, number] {
  const low = Math.min(0, ...values), high = Math.max(0, ...values)
  return high === low ? [low, low + 1] : [low, high]
}

function drawTrend(g: Canvas, b: Box, graphic: TopicGraphic, p: number, look: TopicLook): void {
  const items = graphic.items
  const [lo, hi] = axisValues(items.map(x => x.value!))
  const frame = { x:b.x + b.w * .16, y:b.y + b.h * .066, w:b.w * .78, h:b.h * .77 }
  const yOf = (v: number): number => frame.y + frame.h * (1 - (v - lo) / (hi - lo))
  const X = (i: number): number => frame.x + frame.w * (i / Math.max(1, items.length - 1))
  const s = sized(b,.12) * look.scale
  const lw = Math.max(1.8, Math.min(b.h,b.w) * .018) * (look.weight ?? 1)
  for (const [i, v] of [hi, (hi + lo) / 2, lo].entries()) {
    const y = yOf(v)
    line(g, frame.x, y, frame.x + frame.w, y, rgba(look.ink, i === 2 ? .37 : .15 * (look.trail ?? .7)), 1)
    label(g, valueText(v), frame.x - b.w * .022, y, b.w * .125, s * .73, look.ink, 520, 'right')
  }
  if (lo < 0 && hi > 0) line(g, frame.x, yOf(0), frame.x + frame.w, yOf(0), rgba(look.ink,.48), 1.3)
  const until = p * (items.length - 1)
  for (const [i, item] of items.entries()) {
    const x = X(i), y = yOf(item.value!)
    if (i && until > i - 1) {
      const q = bound(until - (i - 1))
      const yy = yOf(items[i - 1].value!)
      line(g, X(i - 1), yy, mix(X(i - 1), x, q), mix(yy, y, q), look.accent, lw)
    }
    if (until >= i) point(g, x, y, lw * .88 * (look.node ?? 1), look.accent)
    const cap = items.length >= 6 && b.w < b.h * 1.8
    if (!cap || i === 0 || i === items.length - 1 || i % 2 === 0)
      label(g, item.label, x, b.y + b.h * .94, b.w * (cap ? .21 : .72 / items.length), s * .72, look.ink, 650, 'center')
  }
}

function drawShare(g: Canvas, b: Box, graphic: TopicGraphic, p: number, look: TopicLook): void {
  const items = graphic.items
  const total = items.reduce((s, x) => s + x.value!, 0)
  const providedPercent=graphic.unit==='%' || graphic.unit==='％'
  const h = b.h * .22
  panel(g, {x:b.x,y:b.y,w:b.w,h}, h * .43, rgba(look.ink, .15))
  g.save()
  g.beginPath(); g.roundRect(b.x,b.y,b.w,h,h*.43); g.clip()
  let start = 0
  const paint = [look.accent, rgba(look.ink,.83), rgba(look.accent,.61), rgba(look.ink,.57), rgba(look.accent,.38), rgba(look.ink,.29)]
  items.forEach((item, i) => {
    const part = item.value! / total
    const width = Math.max(0, Math.min(part,p - start))
    g.fillStyle = paint[i]; g.fillRect(b.x + b.w * start,b.y,b.w * width,h)
    start += part
  })
  g.restore()
  const cols = 2, rows = Math.ceil(items.length / cols)
  const rowH = b.h * .69 / rows
  const s = Math.min(rowH * .34, b.w * .044) * look.scale
  items.forEach((item, i) => {
    const x = b.x + (i % cols) * b.w / cols
    const y = b.y + b.h * .29 + (Math.floor(i / cols) + .5) * rowH
    g.save(); g.globalAlpha *= phase(p, i, items.length)
    point(g,x+b.w*.014,y,Math.min(b.w*.013,rowH*.13),paint[i])
    label(g,item.label,x+b.w*.039,y,b.w*.237,s,look.ink)
    const fraction = (item.value! / total) * 100
    const percent = providedPercent ? valueText(item.value!)+'%' : Number(fraction.toFixed(1))+'%'
    const caption = graphic.unit && !providedPercent ? valueText(item.value!)+' · '+percent : percent
    label(g,caption,x+b.w*.475,y,b.w*.172,s,look.ink,820,'right')
    g.restore()
  })
}

function drawWaterfall(g: Canvas, b: Box, graphic: TopicGraphic, p: number, look: TopicLook): void {
  let total = 0
  const series = graphic.items.map(({label,value})=>{
    const from = total
    total += value!
    return {label,value:value!,from,to:total}
  })
  const endLabel=graphic.items.some(r=>/\p{Script=Han}/u.test(r.label))?'合计':'Total'
  series.push({label:endLabel,value:total,from:0,to:total})
  const [lo,hi] = axisValues(series.flatMap(r=>[r.from,r.to]))
  const y = (v: number): number => b.y + b.h * (.13 + .63 * (1-(v-lo)/(hi-lo)))
  const w = b.w / series.length
  const s = Math.min(b.h*.114,w*.26) * look.scale
  line(g,b.x,y(0),b.x+b.w,y(0),rgba(look.ink,.35),1.2)
  series.forEach((r,i)=>{
    const q=phase(p,i,series.length)
    const x=b.x+i*w
    const end=y(mix(r.from,r.to,q)), origin=y(r.from), finish=y(r.to)
    const box={x:x+w*.22,y:Math.min(end,origin),w:w*.56,h:Math.abs(end-origin)}
    panel(g,box,Math.min(w*.12,box.h*.25),r.value<0?rgba(look.ink,.65):look.accent)
    if(r.value===0) point(g,x+w*.50,origin,Math.min(w,b.h)*.055*q,look.accent)
    if(i<series.length-1&&q>.99)line(g,x+w*.78,finish,x+w*1.22,finish,rgba(look.ink,.55),1.1)
    label(g,r.label,x+w*.5,b.y+b.h*.92,w*.89,s,look.ink,670,'center')
    g.save();g.globalAlpha*=q
    const num=(i>0&&i<series.length-1&&r.value>0?'+':'')+valueText(r.value)
    label(g,num,x+w*.5,Math.max(b.y+b.h*.045,Math.min(y(r.to),origin)-s*.60),w*.9,s,look.ink,830,'center')
    g.restore()
  })
}

function drawSequence(g: Canvas, b: Box, graphic: TopicGraphic, p: number, look: TopicLook): void {
  const items = graphic.items
  const mechanism = graphic.kind === 'mechanism'
  const vertical = b.w / b.h < 1.5 || items.length >= 5
  const box = vertical ? {x:b.x+b.w*.08,y:b.y,w:b.w*.92,h:b.h} : b
  const h = box.h / items.length, w = box.w / items.length
  const s = (vertical ? Math.min(h*.41, box.w*.061) : Math.min(w*.17, box.h*.15)) * look.scale
  const radius = Math.max(2,Math.min(box.w,box.h)*.026)*(look.node??1)
  const axisX=box.x+radius
  const axisY=box.y+box.h*.30
  for(const [i,item] of items.entries()){
    const x=vertical?axisX:box.x+(i+.5)*w
    const y=vertical?box.y+(i+.43)*h:axisY
    const q=phase(p,i,items.length)
    if(i){
      const prevX=vertical?x:x-w, prevY=vertical?y-h:y
      line(g,prevX,prevY,x,y,rgba(look.ink,.17*(look.trail??.7)),Math.max(1,radius*.27))
      if(q>0)line(g,prevX,prevY,mix(prevX,x,q),mix(prevY,y,q),look.accent,Math.max(1,radius*.34)*(look.weight??1))
    }
    g.save();g.globalAlpha*=q
    if(mechanism) {
      const side=radius*2.2
      panel(g,{x:x-side*.5,y:y-side*.5,w:side,h:side},radius*.45,look.accent)
    } else point(g,x,y,radius,look.accent)
    const textX=vertical?x+radius*1.9:x
    const textY=vertical?y-(item.detail?s*.51:0):y+box.h*.22
    const span=vertical?box.w-radius*3.5:w*.88
    const align=vertical?'left':'center'
    label(g,item.label,textX,textY,span,s,look.ink,770,align)
    if(item.detail) {
      const detailSize = s * .78
      const lines = detailLines(g,item.detail,span,detailSize)
      const fitted = blockSize(g,lines,span,detailSize,540)
      const yDetail = vertical ? textY+s*1.14 : textY+box.h*(lines.length===1?.23:.19)
      const leading = vertical ? Math.min(h*.23,detailSize*1.12) : Math.min(box.h*.16,detailSize*1.14)
      lines.forEach((part,index)=>label(g,part,textX,yDetail+index*leading,span,fitted,look.ink,540,align))
    }
    g.restore()
  }
}

export function drawTopicGraphic(g: Canvas,b: Box,title: string,data: TopicGraphic,progress: number,look: TopicLook): void {
  if(b.w<8||b.h<8) return
  const p=bound(progress)
  const pad=b.w*.058, x=b.x+pad, width=b.w-pad*2
  const h=b.h, head=sized(b,.139)*look.scale
  const source=data.source
  g.save()
  g.beginPath();g.rect(b.x,b.y,b.w,b.h);g.clip()
  if(look.surface) panel(g,b,Math.min(b.w,b.h)*(look.treatment==='candy'?.067:.035),look.surface)
  const reserve=data.unit?width*.27:0
  label(g,title,x,b.y+h*.122,width-reserve,head,look.ink,850)
  if(data.unit) label(g,data.unit,x+width,b.y+h*.124,reserve*.80,head*.60,look.ink,700,'right')
  const body={x,y:b.y+h*.244,w:width,h:h*(source?.62:.70)}
  g.lineCap='round'
  switch(data.kind){
    case 'metric': case 'evidence': drawCards(g,body,data,p,look); break
    case 'bars': drawBars(g,body,data,p,look); break
    case 'trend': drawTrend(g,body,data,p,look); break
    case 'share': drawShare(g,body,data,p,look); break
    case 'waterfall': drawWaterfall(g,body,data,p,look); break
    case 'mechanism': case 'timeline': drawSequence(g,body,data,p,look); break
  }
  if(source) label(g,source,x,b.y+h*.940,width,head*.52,look.ink,500)
  g.restore()
}

const sample = {
  metric:[{label:'指标 A',value:42,detail:'原始读数'}],
  numeric:[{label:'第一组',value:32},{label:'第二组',value:24},{label:'第三组',value:44}],
  stages:[{label:'输入',detail:'给定初始条件'},{label:'观察',detail:'记录变化'},{label:'结果',detail:'核对解释'}]
}

export const TOPIC_GRAPHIC_MOTIONS = TOPIC_GRAPHIC_KINDS.map(kind=>motion({
  id:'eb1-topic-'+kind, name:'跨题材 MG · '+TOPIC_GRAPHIC_NAMES[kind], cat:'eb1', sec:4.2, build:.48,
  note:'填写 JSON 数据项、单位与来源，可用于科普、金融或产品讲解。初始内容为示例。',
  params:[
    P.text('heading','标题',TOPIC_GRAPHIC_NAMES[kind]),
    P.text('items','数据项 JSON',JSON.stringify(kind==='metric'?sample.metric:
      kind==='timeline'||kind==='mechanism'||kind==='evidence'?sample.stages:sample.numeric)),
    ...(TOPIC_GRAPHIC_NUMERIC.has(kind)?[P.text('unit','单位','')]:[]), P.text('source','来源或口径','示例数据'),
    P.color('ink','文字颜色','#1B2940'), P.color('highlight','活动图形颜色','#4665CD'), P.color('surface','图卡底色','#F4F6FE'),
    P.num('labelSize','整体字号',1,.70,1.30,.02,'倍'), P.num('reveal','展开时长',1.25,.48,3.2,.04,'秒','anim')
  ],
  draw(m){
    let items: unknown
    try { items=JSON.parse(m.s('items')) } catch { return }
    const {graphic}=parseTopicGraphic({kind,items,unit:m.s('unit'),source:m.s('source')})
    if(graphic)drawTopicGraphic(m.c,{x:m.w*.05,y:m.h*.05,w:m.w*.90,h:m.h*.90},m.s('heading'),graphic,
      fade(m.t/m.n('reveal')),{ink:m.s('ink'),accent:m.s('highlight'),surface:m.s('surface'),scale:m.n('labelSize')})
  }
}))
