import { E7_DOCUMENTARY_REMAKE_PARTS, e7DocEffectId, parseE7DocSeries, type E7DocRemakePart } from '@kb/project-schema'
import { coverAt } from './fxAdHost'
import { effectFont, effectFontOptions } from './effectFonts'
import type { EffectAssetDef } from './effects'
import type { Eb3Painter } from './fxEb3'
import { sourcePicture } from './fxEditor7Doc'
import { pictOf, timeOf, type Box, type Ctx, type Pict } from './fxWgKit'
import { clamp, E, P } from './motionLib/kit'
import { numParam, strParam, type MotionValues } from './motionParams'

type Key = E7DocRemakePart['key']
const parts = new Map(E7_DOCUMENTARY_REMAKE_PARTS.map(p => [e7DocEffectId(p.key), p]))
const cream = '#efe9d9'
const isDark = (k: Key): boolean => ['price-show', 'stone-wipe', 'ground-drop', 'room-reveal'].includes(k)
const bgOf = (k: Key): string => k === 'price-chart' ? '#77513e' : isDark(k) ? '#191714' : cream
const colorOf = (k: Key): string => k === 'ground-drop' ? '#8ee6dd' : k === 'price-chart' ? '#3343ac' :
  k === 'desk-props' || k === 'road-flip' ? '#eac73d' : '#a01e25'
const inkOf = (k: Key): string => isDark(k) ? '#fff6de' : '#24221d'
const timeOfKey = (k: Key): number => k === 'road-flip' ? 3.4 : k === 'stone-wipe' ? 3.1 : ['price-chart', 'price-tick'].includes(k) ? 4.6 : 3.8
const isData = (k: Key): boolean => k === 'price-chart' || k === 'price-tick'

export const E7_REMAKE_IDS = new Set(parts.keys())
export const E7_REMAKE_ASSETS: EffectAssetDef[] = [...parts].map(([id, p]) => ({
  id, name: '原片镜头 · ' + p.name, category: 'editor7doc', durationFrames: 150,
  params: [
    P.text('text', '每行文案用 | 分隔', p.copy),
    P.pick('font', '字体', 'heavy', effectFontOptions()),
    P.num('textSize', '字号比例', 1, .6, 1.45, .025),
    P.color('bg', '舞台 / 纸面底色', bgOf(p.key)),
    P.color('ink', '文字颜色', inkOf(p.key)),
    P.color('accent', '重点色', colorOf(p.key)),
    P.num('enterSec', '阶段推进用时', timeOfKey(p.key), .5, 10, .05, '秒', 'anim'),
    ...(p.alt ? [P.image('img', '独立前景 / 第二素材')] : []),
    ...(p.third ? [P.image('img2', '证据纸 / 下一场')] : []),
    ...(isData(p.key) ? [P.text('series', '标签与数值', '初期:5800|后期:10200')] : []),
    ...(p.key === 'road-flip' ? [P.num('travel', '主体移动跨度', .72, .22, 1.05, .02)] : []),
    ...(p.key === 'desk-props' ? [
      P.num('tilt', '档案纸倾角', 8, -18, 18, 1, '°'), P.num('ringX', '圈注横向位置', .54, .18, .82, .01),
      P.num('ringY', '圈注纵向位置', .47, .18, .82, .01), P.num('ringSize', '圈注大小', .18, .08, .24, .01)
    ] : []),
    ...(p.key === 'price-chart' ? [P.num('lineWidth', '数据线粗细', .005, .002, .02, .001)] : []),
    ...(p.key === 'price-tick' ? [P.text('unit', '前缀单位', '$')] : []),
    ...(p.key === 'stone-wipe' ? [
      P.num('occluder', '石墙遮挡宽度', 1.16, 1, 1.7, .02),
      P.pick('wipeDirection', '石墙运动方向', 'left', [['left', '从右向左'], ['right', '从左向右']])
    ] : []),
    ...(p.key === 'ground-drop' ? [
      P.num('seam', '剖面终点高度', .52, .34, .67, .01), P.num('beamX', '射线落点横向位置', .65, .19, .84, .01)
    ] : []),
    ...(p.key === 'room-reveal' ? [P.num('depth', '门洞退镜深度', .62, .31, .86, .02)] : [])
  ]
}))

const box = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h })
type Pt = [number, number]

function draw(c: Ctx, w: number, h: number, p: E7DocRemakePart, values: MotionValues, elapsed: number, duration: number,
  main: Pict | null, layer: Pict | null, third: Pict | null): void {
  const k = p.key, S = Math.min(w, h), tall = h > w
  const n = (key: string, fallback: number) => numParam(values, key, fallback)
  const s = (key: string, fallback: string) => strParam(values, key, fallback)
  const bg = s('bg', bgOf(k)), accent = s('accent', colorOf(k)), ink = s('ink', inkOf(k))
  const words = s('text', p.copy).split('|').map(word => word.trim())
  const [headline, copy, detail] = words
  const t = clamp(elapsed / Math.min(duration * .96, n('enterSec', timeOfKey(k))))
  const phase = (start: number, end: number): number => E.io2(clamp((t - start) / (end - start)))
  const all = box(0, 0, w, h)
  const fade = (v: number, paint: () => void): void => { c.save(); c.globalAlpha *= clamp(v); paint(); c.restore() }
  const rect = (b: Box, color: string, radius = 0): void => {
    if (b.w <= 0 || b.h <= 0) return
    c.beginPath()
    c.roundRect(b.x,b.y,b.w,b.h,Math.min(radius,b.w/2,b.h/2))
    c.fillStyle=color
    c.fill()
  }
  const line = (q: Pt[], color: string, width: number): void => {
    if(!q.length)return
    c.beginPath()
    q.forEach(([x,y],i) => i ? c.lineTo(x,y) : c.moveTo(x,y))
    c.strokeStyle=color
    c.lineWidth=width
    c.lineCap='round'
    c.stroke()
  }
  const text = (v: string | undefined, x: number, y: number, fs: number, max: number, color = ink): void => {
    if (!v) return
    c.textAlign='center'
    c.textBaseline='middle'
    c.font=effectFont(s('font','heavy'),S*fs*n('textSize',1))
    c.fillStyle=color
    c.fillText(v,x,y,max)
  }
  const image = (a: Pict|null, b: Box, contain = false, fx = .5, fy = .5, zoom = 1): void => {
    if (!a || b.w < 1 || b.h < 1) return
    c.save()
    c.beginPath()
    c.rect(b.x,b.y,b.w,b.h)
    c.clip()
    coverAt(c,a.img,a.iw,a.ih,b.x,b.y,b.w,b.h,fx,fy,zoom,contain)
    c.restore()
  }
  const shade = (a: number): void => {
    const g=c.createRadialGradient(w/2,h*.42,S*.13,w/2,h*.50,Math.max(w,h)*.69)
    g.addColorStop(0,'#0000')
    g.addColorStop(1,'#100c0b')
    fade(a,()=>{c.fillStyle=g;c.fillRect(0,0,w,h)})
  }
  const dashedCard = (b: Box): void => {
    rect(b,'#191715',S*.049)
    c.save()
    c.beginPath()
    c.roundRect(b.x+S*.008,b.y+S*.008,b.w-S*.016,b.h-S*.016,S*.04)
    c.setLineDash([S*.014,S*.008])
    c.strokeStyle='#e7d9bd'
    c.lineWidth=S*.0024
    c.stroke()
    c.restore()
  }
  rect(all,bg)

  if(k==='road-flip'){
    const horizon=h*.58
    const lift=(1-phase(.03,.57))*h*.21
    const travel=n('travel',.72)
    const reveal=phase(.39,.64)
    const flip=phase(.06,.55)
    c.save()
    c.beginPath()
    c.rect(w*(1-reveal),0,w*reveal,horizon)
    c.clip()
    image(main,box(0,0,w,h*.73),false,.75-.55*phase(.44,1),.32,1.14)
    c.restore()
    rect(box(0,horizon+lift,w,h*.123),'#242526')
    rect(box(0,horizon+lift+h*.12,w,S*.009),'#a18456')
    for(let j=-1;j<12;j++) {
      const x=w*j*.125-w*phase(0,1)*travel
      line([[x,horizon+lift+h*.059],[x+w*.068,horizon+lift+h*.059]],'#9d9a84',S*.0034)
    }
    const cx=w*(.5+travel*(phase(0,.45)-.67)*.46)
    const cy=horizon+lift-h*.025-Math.sin(Math.PI*flip)*h*.046
    c.save()
    c.translate(cx,cy)
    c.rotate(Math.PI*2*flip)
    image(layer,box(-S*.43,-S*.19,S*.86,S*.38),true)
    c.restore()
    fade(phase(.63,.79),()=>text(headline,w*.5,h*.264,.100,w*.88))
    fade(phase(.72,.95),()=>{
      text(copy,w*.5,h*.784,.051,w*.82)
      const end=phase(.82,1)
      c.beginPath()
      c.ellipse(w*.5,h*.264,w*.34,S*.078,-.12,2.2,2.2+Math.PI*2*end)
      c.strokeStyle=accent;c.lineWidth=S*.006;c.stroke()
    })
    return
  }

  if(k==='desk-props'){
    if(main) image(main,all)
    fade(.72,()=>rect(all,bg))
    for(let i=1;i<19;i++)fade(.10,()=>line([[0,h*i/19],[w,h*i/19]],ink,S*.001))
    const pose=phase(0,.20), q=phase(.34,.66)
    c.save(); c.translate(w*.49,h*.38+S*.29*(1-pose));c.rotate(-.28)
    fade(pose,()=>image(layer,box(-S*.3,-S*.15,S*.60,S*.30),true))
    c.restore()
    fade(phase(.16,.31),()=>{
      rect(box(w*.32,h*.195,w*.36,S*.093),'#7d2024',S*.011)
      text(headline,w*.5,h*.195+S*.049,.043,w*.32,'#fff3d7')
    })
    if(t>.33){
      c.save()
      c.translate(w*.49,h*.61+h*.48*(1-q))
      c.rotate(n('tilt',8)*Math.PI/180)
      const frame=box(-S*.35,-S*.43,S*.70,S*.86)
      c.shadowColor='#4b332b80';c.shadowOffsetY=S*.018;c.shadowBlur=S*.047
      rect(frame,'#fbf6df')
      c.shadowColor='transparent'
      for(let j=0;j<11;j++)fade(.18,()=>line([[-S*.32,-S*.38+j*S*.068],[S*.32,-S*.38+j*S*.068]],ink,S*.0015))
      const a=box(-S*.28,-S*.32,S*.56,S*.492)
      rect(box(a.x-S*.01,a.y-S*.01,a.w+S*.02,a.h+S*.02),'#a73731')
      c.save()
      c.filter='blur('+(Math.sin(Math.PI*q)*S*.014).toFixed(2)+'px)'
      image(third,a)
      c.restore()
      rect(box(-S*.26,S*.22,S*.52,S*.11),accent,S*.011)
      text(copy,0,S*.28,.060,S*.47,ink)
      c.beginPath()
      const ring=n('ringSize',.18)*S
      c.ellipse(a.x+a.w*n('ringX',.54),a.y+a.h*n('ringY',.47),ring,ring*.84,-.32,-2.3,-2.3+Math.PI*2*phase(.68,.91))
      c.lineWidth=S*.008
      c.strokeStyle=ink
      c.stroke()
      c.restore()
    }
    return
  }

  if(k==='price-show'){
    const change=t>.55
    if(!change){
      const inProd=phase(.17,.43)
      image(main,all,false,.5,.44,1+.075*phase(0,.5))
      shade(.82)
      rect(box(w*.2,h*.24,w*.6,S*.139),bg)
      text(headline,w*.5,h*.24+S*.07,.111,w*.53)
      fade(inProd,()=>{
        const foot=h*.64+h*.17*(1-inProd)
        const g=c.createLinearGradient(w*.3,0,w*.71,0)
        g.addColorStop(0,'#654018');g.addColorStop(.58,'#c9a04a');g.addColorStop(1,'#5a3715')
        c.fillStyle=g;c.beginPath();c.moveTo(w*.26,foot+S*.011);c.lineTo(w*.43,foot+S*.18);c.lineTo(w*.38,foot+S*.24);c.lineTo(w*.62,foot+S*.24);c.lineTo(w*.58,foot+S*.18);c.lineTo(w*.74,foot+S*.011);c.fill()
        c.beginPath();c.ellipse(w*.5,foot,w*.25,S*.035,0,0,Math.PI*2);c.fillStyle='#ebd181';c.fill()
        image(layer,box(w*.17,foot-S*.54,w*.66,S*.55),true)
        text(detail,w*.5,foot+S*.274,.040,w*.8)
        fade(.6+.4*Math.sin(t*30),()=>{const x=w*.73,y=foot-S*.19;line([[x-S*.035,y],[x+S*.035,y]],accent,S*.004);line([[x,y-S*.035],[x,y+S*.035]],accent,S*.004)})
      })
    }else{
      rect(all,'#072923')
      const g=c.createRadialGradient(w*.48,h*.48,0,w*.48,h*.48,S*.53)
      g.addColorStop(0,'#157765');g.addColorStop(1,'#10272700')
      c.fillStyle=g;c.fillRect(0,0,w,h)
      for(let j=1;j<18;j++){
        fade(.34,()=>line([[w*j/18,0],[w*j/18,h]],'#477d6d',S*.0015))
        fade(.34,()=>line([[0,h*j/18],[w,h*j/18]],'#477d6d',S*.0015))
      }
      const q=phase(.56,.84)
      image(layer,box(-S*.13-S*.075*q,h*.33,w*.67,h*.32),true)
      fade(phase(.67,.88),()=>{
        c.save();c.shadowColor='#57d6b0';c.shadowBlur=S*.07
        rect(box(w*.55,h*.46,w*.36,S*.142),'#176047',S*.06);c.restore()
        text(copy,w*.73,h*.46+S*.071,.056,w*.30)
      })
    }
    return
  }

  if(k==='price-chart'){
    image(main,all)
    fade(.7,()=>rect(all,bg))
    const sheet=box(w*.06,h*.23,w*.88,h*.52)
    rect(sheet,'#fbf8f1',S*.010)
    text(headline,w*.5,h*.27,.060,w*.78)
    const pts=parseE7DocSeries(s('series','初期:5800|后期:10200'))
    const lo=Math.min(0,...pts.map(x=>x.value)), hi=Math.max(1,...pts.map(x=>x.value))
    const x0=w*.20, w0=w*.65, y0=h*.625,h0=h*.27
    for(let i=0;i<=4;i++){
      const y=y0-h0*i/4
      fade(.25,()=>line([[x0,y],[x0+w0,y]],ink,S*.0014))
      text(String(Math.round(lo+(hi-lo)*i/4)),w*.12,y,.026,w*.11)
    }
    const coords=pts.map((a,i):Pt=>[x0+w0*i/Math.max(1,pts.length-1),y0-h0*(a.value-lo)/(hi-lo)])
    coords.forEach(([x],i)=>text(pts[i]?.label,x,h*.66,.027,w*.58/Math.max(2,pts.length)))
    const cursor=Math.max(0,coords.length-1)*phase(.10,.75), num=Math.floor(cursor)
    const shown=coords.slice(0,num+1)
    const a=coords[num], b=coords[num+1]
    if(a&&b) shown.push([a[0]+(b[0]-a[0])*(cursor-num),a[1]+(b[1]-a[1])*(cursor-num)])
    if(shown.length>1) line(shown,accent,S*n('lineWidth',.005))
    text(copy,w*.5,h*.71,.032,w*.80)
    const tag=phase(.72,.95)
    fade(tag,()=>{
      dashedCard(box(w*(.44+.31*(1-tag)),h*.49,w*.42,S*.11))
      text(detail,w*(.65+.31*(1-tag)),h*.49+S*.056,.036,w*.36,'#fff7df')
    })
    return
  }

  if(k==='price-tick'){
    const points=parseE7DocSeries(s('series','初期:5800|后期:10200'))
    const cursor=Math.min(points.length-1,Math.floor(phase(.09,.84)*points.length))
    const point=points[cursor]
    const q=phase(.45,.77)
    rect(box(0,h*.55,w,h*.45),'#282526')
    fade(q,()=>image(layer,box(w*.34,h*.49+S*.16*(1-q),w*.32,h*.36),true))
    text(headline,w*.5,h*.24,.081,w*.87)
    const y=h*.37,x=w*(.19+.62*Math.max(0,cursor)/Math.max(1,points.length-1))
    line([[w*.18,y],[w*.82,y]],ink,S*.0022)
    c.beginPath();c.moveTo(x-S*.018,y-S*.036);c.lineTo(x+S*.018,y-S*.036);c.lineTo(x,y+S*.003);c.closePath();c.fillStyle=accent;c.fill()
    if(point) text(s('unit','$')+Intl.NumberFormat('en-US').format(point.value),w*.5,h*.435,.071,w*.8)
    fade(phase(.62,.90),()=>text(copy,w*.5,h*.89,.054,w*.82,'#fff5dc'))
    return
  }

  if(k==='stone-wipe'){
    const frame=t<.8985?main:third
    const q=phase(.797,1)
    image(frame,all,false,t<.8985?.28+q*.51:.5,.58,t<.8985?1+.32*phase(.18,.82):1.05)
    shade(.66)
    const width=w*n('occluder',1.16)
    const towardLeft=s('wipeDirection','left')==='left'
    const travel=(w+width+w*.28)*q
    const left=towardLeft?w*1.14-travel:-(width+w*.14)+travel
    const shutter=box(left,0,width,h)
    if(layer) image(layer,shutter,false,.45,.5,1.2)
    else rect(shutter,bg)
    const g=c.createLinearGradient(left,0,left+width,0)
    g.addColorStop(0,'#1c100fc5');g.addColorStop(.22,'#1c100f00');g.addColorStop(.83,'#1c100f00');g.addColorStop(1,'#1c100f80')
    c.fillStyle=g;c.fillRect(left,0,width,h)
    fade(1-phase(.09,.3),()=>text(headline,w*.5,h*.79,.058,w*.83))
    fade(phase(.916,1),()=>{
      rect(box(w*.12,h*.79,w*.76,S*.103),bg)
      line([[w*.14,h*.79],[w*.14,h*.79+S*.103]],accent,S*.008)
      text(copy,w*.5,h*.79+S*.055,.068,w*.67)
    })
    return
  }

  if(k==='ground-drop'){
    const reveal=phase(.58,.72), seam=h*(1-reveal*(1-n('seam',.52)))
    image(main,box(0,-h*.1*reveal,w,h),false,.49,.44,1.18-.18*reveal)
    if(reveal>0) image(layer,box(0,seam,w,h-seam),false,.5,.42)
    shade(.77)
    fade(phase(.17,.36)*(1-phase(.55,.67)),()=>{
      text(headline,w*(tall?.65:.64),h*.28,.102,w*.52,accent)
      text(copy,w*(tall?.67:.64),h*.38,.075,w*.56,ink)
    })
    const r=phase(.66,.91), ex=w*n('beamX',.65), ey=h*.86
    fade(reveal,()=>line([[0,seam],[w,seam]],'#d8be91',S*.0046))
    if(r){
      const sx=ex-w*.24, sy=h*.06
      c.save();c.shadowColor=accent;c.shadowBlur=S*.034
      line([[sx,sy],[sx+(ex-sx)*r,sy+(ey-sy)*r]],accent,S*.0041)
      c.restore()
    }
    return
  }

  const q=phase(.17,.91), depth=n('depth',.62)
  image(main,all,false,.5,.51,1.09)
  const pull=Math.max(.13,1-q*depth), ww=w*pull, hh=h*pull
  if(q>0.01){
    image(layer,all,false,.51,.46,1+(1-q)*.33)
    const opening = box((w-ww)/2, (h-hh)/2, ww, hh)
    const arch: Pt[] = [
      [opening.x, opening.y+hh*.20], [w/2, opening.y], [opening.x+ww, opening.y+hh*.20],
      [opening.x+ww, opening.y+hh], [opening.x, opening.y+hh]
    ]
    fade(1-phase(.68,.99),()=>{
      c.save()
      c.beginPath()
      arch.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y))
      c.closePath()
      c.clip()
      image(main,opening)
      c.restore()
      line([...arch,arch[0]!],'#483122',S*.017)
    })
  }
  shade(.84)
  for(const [i,word] of words.slice(0,3).entries()){
    fade(phase(.77+i*.062,.875+i*.053),()=>text(word,w*.50,h*(.58+i*.088),i===2?.095:.079,w*.82,i===2?accent:ink))
  }
}

export const E7_REMAKE_PAINTERS: Record<string,Eb3Painter> = Object.fromEntries([...parts].map(([id,p])=>[id,
  ((work,c,sourceBox,item,v,tools)=>{
    const inSlot=(key:string)=>{
      const src=strParam(v,key,'')
      return src?pictOf(tools.image(src)):null
    }
    const main=sourcePicture(tools.snapshot('eb7-remake-main',work),sourceBox)
    c.setTransform(1,0,0,1,0,0)
    draw(c,work.width,work.height,p,v,timeOf(item),item.duration??5,main,inSlot('img'),inSlot('img2'))
  }) satisfies Eb3Painter
]))

export function paintE7RemakeThumb(c:Ctx,id:string,w:number,h:number):boolean{
  const part=parts.get(id)
  if(!part)return false
  const sample=document.createElement('canvas')
  sample.width=w;sample.height=h
  const g=sample.getContext('2d')!
  g.fillStyle='#564139';g.fillRect(0,0,w,h)
  g.fillStyle='#9b7352';g.fillRect(w*.18,h*.12,w*.64,h*.69)
  g.fillStyle='#31241d';g.fillRect(w*.36,h*.29,w*.28,h*.59)
  const image={img:sample,iw:w,ih:h}
  c.save();draw(c,w,h,part,{},2.5,5,image,image,image);c.restore()
  return true
}
