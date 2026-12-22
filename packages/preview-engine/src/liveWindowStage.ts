import { lerp, lerpRect, rectPx, type DeckAt, type DeckState, type Rect } from './deckKit'
import { portraitHostSlots, readLiveCue } from './fxLiveEdit'
import { C, R, Sel, T, sec, type Box } from './fxWgKit'
import { drawTopicGraphic } from './topicGraphic'
import { drawLiveDiagram } from './liveDiagram'
import { rgba } from './motionLib/kit'
import { numParam as num, strParam as str, type MotionValues } from './motionParams'
import { editorCaptionRange, isShortVideoPortrait } from './subtitleLayout'

export type WindowStage = 'bench' | 'shutter'
export const WINDOW_STAGE = {
  bench: { paper: '#F4DFC4', ink: '#153746', accent: '#B34728', morph: .68, radius: .04, hostScale: .96, travel: 'up', push: .08, wireSec: 1.45 },
  shutter: { paper: '#292333', ink: '#F4EBF9', accent: '#9AC5B5', morph: .48, radius: .018, hostScale: .87, travel: 'right', push: .15, wireSec: 1.35 }
} as const

type Canvas = CanvasRenderingContext2D
type Draw = (area: Box, scale: number) => void
type Palette = { paper: string; ink: string; accent: string }
const full: Rect = [0, 0, 1, 1]
const unit = (p: number): number => Math.max(0, Math.min(1, p))
const smooth = (p: number): number => { const k = unit(p); return k * k * (3 - 2 * k) }
const quint = (p: number): number => { const k = unit(p); return k ** 3 * (10 + k * (-15 + 6 * k)) }

export function windowStageParams(style: WindowStage) {
  const o = WINDOW_STAGE[style]
  return [
    T('beats', '镜头编排', ''),
    T('keyword', '默认关键词', ''),
    sec(R('morphSec', '镜头过渡时长', 'anim', .20, 1.30, .01, o.morph)),
    Sel('entry', '默认入场方向', 'look', o.travel, [['up','从下往上'],['left','从左向右'],['right','从右向左']]),
    R('windowScale', '真人小窗尺寸', 'look', .76, 1.04, .01, o.hostScale),
    R('overlaySize', '叠加素材尺寸', 'look', .68, 1.13, .01, 1),
    R('windowRadius', '真人和素材窗圆角', 'look', 0, .08, .002, o.radius),
    R('materialPush', '素材镜头推进幅度', 'anim', 0, .24, .01, o.push),
    R('surface', '背景纹理与转场光色', 'look', 0, 1, .05, .70),
    C('paper', '背景色', o.paper),
    C('ink', '标题和标签颜色', o.ink),
    C('accent', '活动节点和点缀色', o.accent),
    R('wireWeight', '图解连线粗细', 'look', .55, 2.2, .05, 1),
    R('wireNode', '图解节点大小', 'look', .55, 1.9, .05, 1),
    R('wireTrail', '未画路径可见度', 'look', 0, 1, .05, .45),
    sec(R('wireSec', '图解连线展开时长', 'anim', .45, 3.2, .05, o.wireSec)),
    R('diagramScale', '图解和标签大小', 'look', .68, 1.20, .01, 1),
    Sel('matFit', '素材取景', 'look', 'cover', [['cover','铺满'],['contain','完整显示']])
  ]
}

export function windowStageGeometry(style: WindowStage, state: DeckState, aspect: number,
  hostScale: number = WINDOW_STAGE[style].hostScale, overlaySize = 1,nativeReading=false) {
  const tall = aspect < 1, dock = isShortVideoPortrait(aspect)
  const bench = style === 'bench'
  const [top,bottom] = editorCaptionRange(aspect)
  const caption: Rect = [0, top, 1, bottom]
  const camera: Rect = dock && bench ? [.145,.068,.855,.545]
    : dock ? [.47,.066,.936,.282]
    : tall && bench ? [.12,.065,.88,.373]
    : tall ? [.55,.078,.94,.319]
    : bench ? [.065,.085,.395,.447] : [.68,.115,.94,.531]
  const lower: Rect = dock && bench ? [.072,bottom+.024,.928,.957]
    : dock ? [.056,.297,.944,top-.028]
    : tall && bench ? [.071,.397,.929,top-.052]
    : tall ? [.058,.35,.942,top-.046]
    : bench ? [.435,.193,.942,.824] : [.076,.215,.636,.796]
  const overlay: Rect = dock ? [.60,.721,.927,.925]
    : tall ? [.573,.558,.925,.803]
    : bench ? [.637,.435,.94,.799] : [.058,.139,.34,.622]
  const shrink = (r: Rect, k: number): Rect => {
    const dx = (r[2] - r[0]) * (1 - k) / 2, dy = (r[3] - r[1]) * (1 - k) / 2
    return [r[0] + dx,r[1] + dy,r[2] - dx,r[3] - dy]
  }
  if(dock&&nativeReading&&(state==='pair'||state==='title')){
    const host=shrink(bench?[.559,.71,.928,.943]:[.068,.698,.467,.949],hostScale)
    const mat:Rect=bench?[.067,.058,.933,top-.024]:[.037,.042,.963,top-.018]
    const column:Rect=bench?[.079,.722,.519,.921]:[.51,.715,.927,.932]
    return {host,mat,column,subBand:caption,chrome:[] as Rect[]}
  }
  const host = shrink(camera, hostScale)
  const insert = shrink(overlay, overlaySize)
  const column: Rect = dock ? [.075,.071,.89,.148] : [.067,.098,.55,.208]
  const chrome: Rect[] = []
  if (state === 'pair' || state === 'title') return { host, mat: lower, column, subBand: caption, chrome }
  if (state === 'mat') return { host: full, mat: insert, column, subBand: caption, chrome }
  return { host: full, mat: undefined, column, subBand: caption, chrome }
}

function plate(g: Canvas, b: Box, radius: number, content: () => void): void {
  g.save()
  g.beginPath()
  g.roundRect(b.x,b.y,b.w,b.h,Math.max(0, radius))
  g.clip()
  content()
  g.restore()
}

function clearCaptionLane(g: Canvas, W: number, H: number, band: Rect): void {
  g.beginPath()
  g.rect(0, 0, W, H * band[1])
  g.rect(0, H * band[3], W, H * (1 - band[3]))
  g.clip()
}

function paintSurface(g: Canvas, W: number, H: number, stage: WindowStage, pal: Palette, strength: number, age: number): void {
  const bench = stage === 'bench'
  g.fillStyle = pal.paper
  g.fillRect(0,0,W,H)
  if (!strength) return
  const light = g.createLinearGradient(0,0,W,H)
  light.addColorStop(0, rgba(bench ? '#FFFDF8' : pal.accent, strength * (bench ? .72 : .135)))
  light.addColorStop(1, rgba(pal.accent, strength * (bench ? .18 : .02)))
  g.fillStyle = light
  g.fillRect(0,0,W,H)
  const drift = Math.sin(age * .9)
  g.save()
  g.translate(W * (bench ? .12 : .84), H * (bench ? .92 : .79))
  if (bench) {
    for (let n = 3; n >= 0; n--) {
      const a = .60 + n * .17
      g.beginPath()
      g.ellipse(W * drift * .025, H * n * .028, W * a * .54, H * a * .46, -.32,0,Math.PI*2)
      g.fillStyle = rgba(pal.accent, strength * (n === 0 ? .09 : .047))
      g.fill()
    }
  } else {
    g.rotate(-.35)
    for (let n = 4; n >= 0; n--) {
      const s = Math.min(W,H) * (.38+n*.11)
      const gradient = g.createLinearGradient(-s, -s, s, s)
      gradient.addColorStop(0, rgba(pal.accent, 0))
      gradient.addColorStop(.64, rgba(pal.accent, strength * .09))
      gradient.addColorStop(1, rgba(pal.ink, 0))
      g.fillStyle=gradient
      g.fillRect(-s+W*.018*drift,n*s*.016-s,s*2,s*2)
    }
  }
  g.restore()
}

function movement(entry: string, W: number, H: number): [number,number] {
  return entry === 'left' ? [-W,0] : entry === 'right' ? [W,0] : [0,H]
}

// Leave the heading inside the actual chart. Use the lower lane for
// a small exact ratio only when lengths or rotation angles share units.
export function captionForWindow(cue:ReturnType<typeof readLiveCue>){
  const chart=cue.graphic
  if(!chart||chart.items.length!==2||!['bars','metric'].includes(chart.kind))return cue.label
  const [a,b]=chart.items
  const x=a.value??0,y=b.value??0
  const length=/^(?:毫米|厘米|米|千米|公里)$/.test(chart.unit||'')
  const rotation=chart.unit==='度'&&/转动|转角/.test(cue.label)
  if((length||rotation)&&x>0&&y>0&&x<=999&&y<=999&&Number.isInteger(x)&&Number.isInteger(y)){
    let u=x,v=y
    while(v){const r=u%v;u=v;v=r}
    return (rotation?'转角比 ':'长度比 ')+(x/u)+'∶'+(y/u)
  }
  const pair=a.label+'与'+b.label
  return pair.length<=10&&pair!==cue.label?pair:cue.label
}

function label(g: Canvas, area: Box, caption: string, size: number, color: string, serif: boolean): void {
  g.textAlign = 'left'
  g.textBaseline = 'middle'
  g.font = (serif ? 'italic 720 ' : '790 ') + size + 'px ' + (serif ? 'Georgia, "Noto Sans SC", serif' : '"Noto Sans SC", sans-serif')
  g.fillStyle = color
  g.fillText(caption, area.x, area.y + area.h * .5, area.w)
}

export function paintWindowStage(g: Canvas, W: number, H: number, t: number, duration: number, st: DeckAt,
  v: MotionValues, present: boolean, drawHost: Draw, drawMaterial: Draw, stage: WindowStage): void {
  const preset = WINDOW_STAGE[stage], bench = stage === 'bench'
  const pal = { paper: str(v,'paper',preset.paper), ink: str(v,'ink',preset.ink), accent: str(v,'accent',preset.accent) }
  const cue = readLiveCue(st.beat?.arg, str(v,'keyword',''))
  const visual = cue.demo || cue.graphic
  const active = !!visual || present
  const mode = cue.view ?? (visual ? (bench ? 'small' : 'full') : st.to === 'pair' ? 'small' : 'overlay')
  const direction = cue.enter ?? str(v,'entry',preset.travel)
  const hostScale = num(v,'windowScale',preset.hostScale)
  const overlaySize = num(v,'overlaySize',1)
  const reading=v.nativeReading===true&&isShortVideoPortrait(W/H)
  const { host: small, mat: lower, subBand, column } = windowStageGeometry(stage, 'pair', W/H, hostScale, overlaySize,reading&&mode==='small')
  const { mat: overlay } = windowStageGeometry(stage,'mat',W/H,hostScale,overlaySize)
  const m = Math.min(W,H)
  const radius = m * num(v,'windowRadius',preset.radius)
  const morph = Math.max(.16,num(v,'morphSec',preset.morph))
  const hold = (Number.isFinite(st.next) ? st.next : duration) - t
  const easing = bench ? smooth : quint
  const entering = st.beat?.t === 0 ? 1 : easing(st.age / morph)
  const leaving = easing(1 - hold / morph)
  const visible = Math.max(0, Math.min(entering,1-leaving))
  const footprint = rectPx(full,W,H)
  const strength = num(v,'surface',.70)
  const zoom = 1 + num(v,'materialPush',preset.push) * smooth((st.age-morph*.40)/2.4)
  const [dx,dy] = movement(direction,W,H)
  g.save()
  g.setTransform(1,0,0,1,0,0)
  g.globalAlpha=1
  const stageContent = (b: Box, fullScene: boolean): void => {
    if (visual) {
      const inset = fullScene ? { x:b.x+b.w*.078,y:b.y+b.h*.13,w:b.w*.844,h:b.h*(subBand[1]-.16) } : b
      const progress=smooth((st.age-morph*.30)/Math.max(.1,num(v,'wireSec',preset.wireSec)))
      const look={...pal,scale:num(v,'diagramScale',1),weight:num(v,'wireWeight',1),node:num(v,'wireNode',1),trail:num(v,'wireTrail',.45)}
      if(cue.graphic) drawTopicGraphic(g,inset,cue.label,cue.graphic,progress,{...look,treatment:bench?'paper':'plain'})
      else if(cue.demo) drawLiveDiagram(g,inset,cue.demo,cue.label,cue.points,progress,{...look,treatment:bench?'focus':'direct',titleIn:visible,decoration:strength})
    } else if (present) drawMaterial(b,zoom)
  }
  if (active && visible > .001 && mode === 'full') {
    // Both frames share the same translating edge, including the exit.
    const signed=leaving>0 ? -leaving : 1-entering
    const incoming={...footprint,x:dx*signed,y:dy*signed}
    const outgoing={...footprint,x:dx*(signed+(signed>=0?-1:1)),y:dy*(signed+(signed>=0?-1:1))}
    g.fillStyle=pal.paper
    g.fillRect(0,0,W,H)
    plate(g,outgoing,0,()=>drawHost(outgoing,1.025))
    plate(g,incoming,0,()=>{
      g.save()
      g.translate(incoming.x,incoming.y)
      if (visual) paintSurface(g,W,H,stage,pal,strength,st.age)
      g.restore()
      stageContent(incoming,true)
    })
  } else if (active && visible > .001 && mode === 'small' && lower) {
    paintSurface(g,W,H,stage,pal,strength,st.age)
    const data = rectPx(lower,W,H)
    const offset = (1-visible) * (bench ? .20 : .62)
    const moving = { ...data, x:data.x+dx*offset,y:data.y+dy*offset }
    g.save()
    g.globalAlpha *= visible
    clearCaptionLane(g,W,H,subBand)
    plate(g,moving,radius*.65,()=>stageContent(moving,false))
    g.restore()
    const k = bench ? visible : 1-(1-visible)**1.40
    if(reading&&cue.label&&visible>.48){
      g.save()
      g.globalAlpha*=smooth((visible-.48)/.52)
      const tag=rectPx(column,W,H)
      if(visual)g.globalAlpha*=smooth((st.age-.53)/.65)
      label(g,tag,captionForWindow(cue),m*.058,pal.ink,bench)
      g.restore()
    }
    if(reading){
      const slots=portraitHostSlots(W,H,rectPx(small,W,H),k)
      if(slots.upper>.001){
        g.save();g.globalAlpha*=slots.upper
        plate(g,slots.large,radius*visible,()=>drawHost(slots.large,1.025))
        g.restore()
      }
      if(slots.lower>.001){
        g.save();g.globalAlpha*=slots.lower
        plate(g,slots.inset,radius,()=>drawHost(slots.inset,1.06))
        g.restore()
      }
    }else{
      const inset = rectPx(lerpRect(full,small,k),W,H)
      plate(g,inset,radius*visible,()=>drawHost(inset,lerp(1.025,1.06,visible)))
    }
  } else {
    drawHost(footprint,1.025)
    if (active && mode === 'overlay' && overlay && visible > .001) {
      const b=rectPx(overlay,W,H)
      const travel=1-visible
      const offsetX=dx===0 ? 0 : travel*(dx>0 ? W-b.x : -b.x-b.w)
      const offsetY=dy===0 ? 0 : travel*(H-b.y)
      const moving={ ...b,x:b.x+offsetX,y:b.y+offsetY }
      g.save()
      g.globalAlpha *= visible
      clearCaptionLane(g,W,H,subBand)
      const rim=m*(bench?.012:.008)
      const moat={x:moving.x-rim,y:moving.y-rim,w:moving.w+rim*2,h:moving.h+rim*2}
      plate(g,moat,radius+rim,()=>{ g.fillStyle=pal.paper;g.fillRect(moat.x,moat.y,moat.w,moat.h) })
      plate(g,moving,radius,()=>{
        if(visual) { g.fillStyle=pal.paper;g.fillRect(moving.x,moving.y,moving.w,moving.h) }
        stageContent(moving,false)
      })
      g.restore()
    } else if (cue.label && visible > .001) {
      const b=rectPx(column,W,H)
      const f=m*.046
      g.save()
      g.globalAlpha*=visible
      g.font=(bench?'italic 720 ':'790 ')+f+'px '+(bench?'Georgia, "Noto Sans SC", serif':'"Noto Sans SC", sans-serif')
      const w=Math.min(b.w,g.measureText(cue.label).width) + m*.046
      const pane={...b,w,h:f*1.75,y:b.y + (1-visible)*m*.05}
      plate(g,pane,bench?m*.035:m*.012,()=>{
        g.fillStyle=pal.paper;g.fillRect(pane.x,pane.y,pane.w,pane.h)
        label(g,{...pane,x:pane.x+m*.023,w:pane.w-m*.046},cue.label,f,pal.ink,bench)
      })
      g.restore()
    }
  }
  if(reading){g.restore();return}
  const center=(subBand[1]+subBand[3])/2
  g.translate(W*.5,H*center)
  g.scale(W*.5,H*.062)
  const shade=g.createRadialGradient(0,0,0,0,0,1)
  shade.addColorStop(0,rgba('#141323',.72))
  shade.addColorStop(.56,rgba('#141323',.54))
  shade.addColorStop(1,rgba('#141323',0))
  g.fillStyle=shade
  g.fillRect(-1,-1,2,2)
  g.restore()
}

