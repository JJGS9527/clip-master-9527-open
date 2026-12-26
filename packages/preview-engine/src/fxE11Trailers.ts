import { developLayer, sceneTone } from './fxE11Palette'
import { E11_TRAILERS, e11Effect, type E11Trailer } from '@kb/project-schema'
import { coverAt } from './fxAdHost'
import { effectFont, effectFontOptions } from './effectFonts'
import type { EffectAssetDef } from './effects'
import type { Eb3Painter } from './fxEb3'
import { pictOf, timeOf, type Ctx, type Pict, type Box } from './fxWgKit'
import { clamp, E, P } from './motionLib/kit'
import { numParam, strParam, type MotionValues } from './motionParams'

type Mode = E11Trailer['mode']
const options: Record<Mode, [string,string][]> = {
  postcard: [['type','字孔放大'], ['windows','三窗依次开']],
  foley: [['press','压入回弹'], ['release','拉开再收']],
  emulsion: [['right','向右扫'], ['left','向左扫']],
  keepsake: [['inset','缩入圆窗'], ['expand','从圆窗展开']],
  nightbus: [['label','三段街标'], ['right','向右过车'], ['left','向左过车']],
  projector: [['reel','三联银幕'], ['splice','走片换卷']],
  downword: []
}
const only = (...looks: string[]) => ({ when: [{ key: 'look', is: looks }] })
const fontOf = (m: Mode) => m === 'projector' ? 'serif' : m === 'nightbus' ? 'bebas' : 'anton'
const sizeOf = (m: Mode) => m === 'nightbus' ? .056 : m === 'projector' ? .123 : m === 'postcard' ? .17 : .2
const inkOf = (m: Mode) => m === 'projector' ? '#ffe29e' : m === 'postcard' ? '#ff3d28' : '#fff9ec'
const paperOf = (m: Mode) => m === 'postcard' ? '#fff3d6' : '#100f13'
const titleOf = (s: E11Trailer) => s.mode === 'downword' ? '城市' : s.text
export const TRAILER_ASSETS: EffectAssetDef[] = E11_TRAILERS.map(s => {
  const m = s.mode, o = options[m]
  const film = m === 'projector', card = m === 'postcard', bus = m === 'nightbus'
  const word = m === 'downword'
  const windows = only(film ? 'reel' : 'windows')
  const label: Partial<ReturnType<typeof only>> = film ? only('reel') : bus ? only('label') : {}
  const type = { when: [...(label.when ?? []), { key:'text', not:[''] }] }
  const sweep = only('left', 'right')
  return {
    id: e11Effect(m), name: s.component, category: 'editor11', durationFrames: 54,
    params: [
      sceneTone(),
      ...(o.length ? [P.pick('look','段落动作',o[0][0],o)] : []),
      ...(card || film ? [
        { ...P.image('img',film?'中窗或下一卷视频':'中窗视频'), ...(film?{}:windows) }, { ...P.image('img2','右窗视频'), ...windows },
        { ...P.num('gap','窗间距／短边',.009,0,.08,.001), ...windows },
        { ...P.num('stagger','相邻窗延迟／镜长',.14,0,.28,.01), ...windows }
      ] : []),
      ...(s.text ? [
        { ...P.text('text',bus ? '左标|中标|右标' : word ? '短词' : '主标题|副行',titleOf(s)), ...label },
        { ...P.pick('font','标题字体',fontOf(m),effectFontOptions()), ...type },
        { ...P.num('size','主字字号／短边',sizeOf(m),.024,.42,.002), ...type },
        { ...P.color('ink','标题颜色',inkOf(m)), ...type },
        { ...P.num('shade','字后阴影强度',.78,0,1,.01), ...type },
        { ...P.num('y','文字中心纵坐标',.5,.07,.93,.01), ...type },
        ...(!bus ? [{ ...P.num('x','文字中心横坐标',.5,.08,.92,.01), ...type }] :
          [{ ...P.num('spread','街标间距／画宽',.28,.16,.35,.01), ...type }]),
        ...(film || card ? [
          { ...P.num('sub','副行与主字比例',.31,.16,.7,.01), ...type },
          { ...P.num('space','行距／主字',.22,.05,.9,.01), ...type }
        ] : [])
      ] : []),
      ...(card || film || m === 'keepsake' ? [P.color('paper','片底颜色',paperOf(m))] : []),
      ...(film ? [
        P.num('gate','片门边宽／短边',.073,.02,.16,.001),
        P.num('round','片门圆角／短边',.027,0,.11,.001),
        P.color('leak','漏光色','#ff752b'), P.num('flare','漏光亮度',.46,0,1,.01),
        { ...P.num('holes','两侧齿孔数',12,5,20,1), ...only('splice') }
      ] : []),
      ...(card ? [{ ...P.num('zoom','字孔放大倍数',3.3,1,6,.1), ...only('type') }] : []),
      ...(m === 'keepsake' || m === 'foley' ? [
        P.num('cx','动作中心横坐标',.5,.12,.88,.01), P.num('cy','动作中心纵坐标',.5,.12,.88,.01)
      ] : []),
      ...(m === 'keepsake' ? [P.num('radius','最小半径／短边',.36,.13,.72,.01), P.num('rim','圆窗边线／短边',.007,0,.033,.001), P.color('edge','边线颜色','#f5e6c7')] : []),
      ...(m === 'foley' ? [P.num('punch','触点推近量',.14,0,.52,.01), P.num('echo','回弹重影',.16,0,.72,.01)] : []),
      ...(bus || m === 'emulsion' ? [
        { ...P.num('width','扫带宽度／画宽',bus ? .5 : .19,.06,bus ? .8 : .34,.01), ...sweep },
        { ...P.num('tilt','带边倾角',bus ? 3 : -14,-36,36,1,'°'), ...sweep },
        { ...P.num('strength',bus ? '拖影浓度' : '反相浓度',bus ? .88 : .64,0,1,.01), ...sweep },
        { ...P.color('tint',bus ? '车窗色' : '负片色', bus ? '#37e4d7' : '#ffead2'), ...sweep }
      ] : []),
      ...(word ? [P.num('lift','落字位移／短边',.055,0,.22,.005)] : []),
      { ...P.num('finish','完成动作位置／镜长',.8,.22,1,.01), ...(bus ? sweep : {}) }
    ]
  }
})

let cutPaper: HTMLCanvasElement | undefined
function paint(c: Ctx, w: number, h: number, hero: Pict, layers: (Pict|null)[], s: E11Trailer, v: MotionValues, t: number) {
  const n = (k: string, d: number) => numParam(v,k,d), str = (k: string, d: string) => strParam(v,k,d)
  const m = s.mode, look = str('look',options[m][0]?.[0] ?? 'word')
  const tone=str('treatment','classic'),modern=tone!=='classic'
  if(modern){
    hero=developLayer(hero,0,w,h,tone)
    layers=layers.map((a,i)=>a?developLayer(a,i+1,w,h,tone):null)
  }
  const p = clamp(t / n('finish',.8)), u = E.io2(p), short = Math.min(w,h)
  const paper = str('paper',paperOf(m))
  const x = w * n('cx',.5), y = h * n('cy',.5)
  const fill = (color:string, alpha = 1) => {
    c.save(); c.globalAlpha *= alpha; c.fillStyle = color; c.fillRect(0,0,w,h); c.restore()
  }
  const pic = (pic:Pict, x=0,y=0,width=w,height=h,zoom=1) =>
    coverAt(c,pic.img,pic.iw,pic.ih,x,y,width,height,n('cx',.5),n('cy',.5),zoom)
  const text = str('text',titleOf(s)).split(/[|｜]/)
  const font = str('font',fontOf(m)), size = n('size',sizeOf(m)) * short
  const ink = str('ink',inkOf(m)), tx = n('x',.5)*w, ty = n('y',.5)*h
  c.textAlign = 'center'; c.textBaseline = 'middle'
  const fit = (value:string, em:number, width:number) => {
    c.font = effectFont(font,em)
    return em * Math.min(1, width / Math.max(1,c.measureText(value).width))
  }
  const line = (value:string, em:number, x:number, y:number, width:number, shade=true) => {
    if (!value) return
    c.save()
    c.font = effectFont(font,fit(value,em,width))
    c.fillStyle = ink
    if (shade) {
      c.shadowColor = 'rgba(4,7,13,' + n('shade',.78) + ')'
      c.shadowBlur = short * .018; c.shadowOffsetY = short * .004
    }
    c.fillText(value,x,y); c.restore()
  }
  const title = (alpha:number, dy=0) => {
    const limit = Math.max(w*.22, Math.min(tx,w-tx)*1.78)
    const main = fit(text[0],size,limit)
    const sub = text[1] ? main*n('sub',.31) : 0, gap = sub ? main*n('space',.22) : 0
    const half = (main + gap + sub)*.5 + h*.05
    const y = clamp(ty+dy,half,h-half)
    const x = clamp(tx,limit*.5+w*.04,w-limit*.5-w*.04)
    c.save(); c.globalAlpha *= alpha
    line(text[0],main,x,y-(sub+gap)*.5,limit)
    if (sub) line(text[1],sub,x,y+(main+gap)*.5,limit)
    c.restore()
  }
  if(modern&&(m==='nightbus'||m==='downword'||m==='emulsion'||look==='type'))pic(hero)
  if (m === 'foley') {
    // 压入很快，回弹比按下慢。落桌时先从近景拉回，最后微小回弹。
    const k = modern ? (look==='press'?Math.sin(Math.PI*Math.sqrt(p))**1.6:
      (1-p)**3+.128*Math.sin(2*Math.PI*p)**2*(1-p)) :
      look === 'press' ? Math.sin(Math.PI * Math.sqrt(p)) : (1-p)**2
    const zoom = n('punch',.14) * k
    pic(hero,0,0,w,h,1+zoom)
    c.save(); c.globalAlpha = k*n('echo',.16)
    pic(hero,0,0,w,h,1+zoom+.075); c.restore()
  } else if (m === 'keepsake') {
    const radius = short*n('radius',.36)
    const r = radius + (Math.hypot(Math.max(x,w-x),Math.max(y,h-y))-radius) * (look === 'inset' ? 1-u : u)
    fill(paper)
    if(modern&&r<Math.hypot(w,h)*.65){
      // 关闭镜头仍保留一层可见的实拍轮廓，外圈暗部随入镜内容移动。
      c.save();c.globalAlpha=.18
      pic(hero,0,0,w,h,1.09);c.restore()
      c.save();c.strokeStyle=str('edge','#f5e6c7');c.globalAlpha=.35
      c.lineWidth=Math.max(short*.001,n('rim',.007)*short*.35)
      c.beginPath();c.arc(x,y,r+short*.015,0,Math.PI*2);c.stroke();c.restore()
    }
    c.save(); c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.clip(); pic(hero); c.restore()
    if (n('rim',.007)>0) { c.lineWidth=short*n('rim',.007); c.strokeStyle=str('edge','#f5e6c7'); c.stroke() }
  } else if (look === 'label') {
    const spread = n('spread',.28)
    if(modern){
      const light=c.createLinearGradient(0,ty-short*.175,0,ty+short*.175)
      light.addColorStop(0,'#05132100');light.addColorStop(.48,'#041321a0');light.addColorStop(1,'#05132100')
      c.fillStyle=light;c.fillRect(0,0,w,h)
    }
    for (let i=0; i<3; i++) line(text[i],size,w*(.5+(i-1)*spread),ty,Math.min(.85*spread,.9-2*spread)*w)
  } else if (m === 'nightbus' || m === 'emulsion') {
    const bus = m === 'nightbus', sign = look === 'left' ? -1 : 1
    const bw = w*n('width',bus ? .5 : .19), dx = Math.tan(n('tilt',bus ? 3 : -14)*Math.PI/180)*h*.5
    const left = (sign === 1 ? u : 1-u)*(w+bw+2*Math.abs(dx)) - bw-Math.abs(dx)
    c.save(); c.beginPath(); c.moveTo(left+dx,0); c.lineTo(left+bw+dx,0)
    c.lineTo(left+bw-dx,h); c.lineTo(left-dx,h); c.closePath(); c.clip()
    c.globalAlpha = n('strength',bus ? .88 : .64)
    if (bus) {
      for (let i=1; i<=8; i++) {
        c.save(); c.globalAlpha *= .32; pic(hero,sign*(i-4)*w*.027-w*.14,0,1.28*w,h); c.restore()
      }
      c.globalCompositeOperation='screen'
      const reflection = c.createLinearGradient(left,h*.5,left+bw,h*.5)
      const tint = str('tint','#37e4d7')
      reflection.addColorStop(0,'transparent'); reflection.addColorStop(.14,tint)
      reflection.addColorStop(.21,'transparent'); reflection.addColorStop(.8,tint); reflection.addColorStop(1,'transparent')
      c.globalAlpha *= .45; c.fillStyle=reflection; c.fillRect(0,0,w,h)
    } else {
      c.globalCompositeOperation='difference'; fill(str('tint','#ffead2'))
    }
    c.restore()
    if(modern&&p>0&&p<1){
      // 过车时车窗有明暗两道反光。冲印负片则保留窄窄的显影边和一条干净的间隙。
      c.save();c.globalCompositeOperation='screen'
      c.globalAlpha=Math.sin(Math.PI*p)*n('strength',bus?.88:.64)*.74
      c.strokeStyle=str('tint',bus?'#37e4d7':'#ffead2')
      for(const ratio of bus?[.23,.83]:[.016,.94,1.09]){
        const a=left+ratio*bw
        c.lineWidth=short*(ratio>1?.0028:bus?.013:.006)
        c.beginPath();c.moveTo(a+dx,0);c.lineTo(a-dx,h);c.stroke()
      }
      c.restore()
    }
  } else if (m === 'downword') {
    const limit = Math.min(w*.86,Math.max(w*.27,Math.min(tx,w-tx)*1.72))
    const em = fit(text[0],size,limit)
    const y = ty + short*n('lift',.055)*(1-p)**3
    const px=clamp(tx,limit/2+w*.045,w-limit/2-w*.045),py=clamp(y,em*.6+h*.04,h-em*.6-h*.04)
    if(modern){
      c.save();c.translate(px,py);c.scale(1.06,.64)
      const radius=Math.max(em*1.95,Math.min(limit,em*Array.from(text[0]).length)*.94)
      const light=c.createRadialGradient(0,0,0,0,0,radius)
      light.addColorStop(0,'#0b0f16a0');light.addColorStop(1,'#0b0f1600')
      c.fillStyle=light;c.fillRect(-radius,-radius,2*radius,2*radius)
      const zoom=1+.078*Math.sin(Math.PI*p)*(1-p)
      c.scale(zoom/1.06,zoom/.64);line(text[0],em,0,0,limit);c.restore()
    }else line(text[0],em,px,py,limit)
  } else if (look === 'type') {
    // 纸底挖字，孔内始终露出当前帧。尾段让标题接管同一位置。
    if (p < 1 && text[0]) {
      const scale = 1+(n('zoom',3.3)-1)*(modern?clamp((p-.38)/.62)**3:p**3)
      const mask = cutPaper ??= document.createElement('canvas')
      if (mask.width !== w) mask.width = w
      if (mask.height !== h) mask.height = h
      const g = mask.getContext('2d')!
      g.save()
      g.fillStyle = paper; g.fillRect(0,0,w,h)
      g.globalCompositeOperation = 'destination-out'
      g.font = effectFont(font,fit(text[0],size*(modern?2.42:1.7),w*.85)*scale)
      g.textAlign = 'center'; g.textBaseline = 'middle'
      g.fillText(text[0],tx,ty)
      g.restore()
      c.save(); c.globalAlpha=clamp((1-p)/.38); c.drawImage(mask,0,0); c.restore()
    }
    title(modern?clamp((p-.71)*4.1):clamp((p-.8)*5),modern?(1-u)*.035*short:0)
  } else {
    const film = m === 'projector', gate = film ? n('gate',.073)*short : 0
    const round = short*n('round',.027)
    fill(paper)
    if (look === 'splice') {
      const advance = h*u, holes = Math.round(n('holes',12))
      for (let i=0; i<2; i++) {
        const y = i*h-advance+gate*.42
        c.save(); c.beginPath(); c.roundRect(gate,y,w-2*gate,h-gate*.84,round); c.clip()
        const current=i===1&&layers[0]?layers[0]:hero
        pic(current,gate,y,w-2*gate,h-gate*.84); c.restore()
      }
      if(modern&&layers[0]&&t>.68){
        // 出片门到满幅的中心和素材时钟不变，下一镜从这一卷的实际出点接上。
        const pad=gate*(1-E.io2(clamp((t-.68)/.30)))
        c.save();c.beginPath();c.roundRect(pad,pad*.42,w-2*pad,h-pad*.84,round*pad/gate);c.clip()
        pic(layers[0],pad,pad*.42,w-2*pad,h-pad*.84);c.restore()
      }
      c.save(); c.fillStyle=str('leak','#ff752b'); c.globalAlpha=modern&&layers[0] ? .64*(1-clamp((t-.68)/.3)):.64
      for (let i=-1; i<=holes; i++) for (const x of [gate*.26,w-gate*.74]) {
        c.beginPath(); c.roundRect(x,(i+1-u*holes%1)*h/holes,gate*.48,h/holes*.43,gate*.08); c.fill()
      }
      c.restore()
    } else {
      const gap=n('gap',.009)*short, width=(w-2*gate-2*gap)/3, height=h-gate*2
      const delay=n('stagger',.14)
      if(modern&&h>w){
        // 竖版用三条横向视窗。三路仍是独立的动态镜头，避免将人脸挤成细条。
        const inner=w-2*gate
        const H=(height-2*gap)/3
        const top=E.io2(clamp(p/(1-delay))),bottom=E.io2(clamp((p-delay)/(1-delay)))
        const t0=gate+(H+gap)*top,b0=h-gate-(H+gap)*bottom
        const strip=(img:Pict,at:number,span:number,shift:number)=>{
          if(span<.1)return
          c.save()
          c.beginPath();c.roundRect(gate,at,inner,span,film?Math.min(round,span*.5):0);c.clip()
          const actual=Math.max(H,span)
          pic(img,gate,at-(actual-span)*shift,inner,actual,1+.062*(1-t))
          c.restore()
        }
        strip(hero,t0,b0-t0,.5)
        strip(layers[0]??hero,gate,H*top,1)
        strip(layers[1]??hero,h-gate-H*bottom,H*bottom,0)
      }else if(modern&&!film){
        // 主镜占满第一帧，再把左右两扇沿画边推入。三路分开走时钟，任何时刻只露出实有的间隙。
        const left=E.io2(clamp(p/(1-delay))),right=E.io2(clamp((p-delay)/(1-delay)))
        const l=left*(width+gap),r=right*(width+gap)
        const pane=(img:Pict,start:number,span:number,anchor:number,zoom:number)=>{
          if(span<.01)return
          c.save()
          c.beginPath();c.rect(start,0,span,h);c.clip()
          const W=Math.max(span,width)
          pic(img,start-(W-span)*anchor,0,W,h,zoom);c.restore()
        }
        pane(hero,l,w-l-r,.5,1+.055*(1-u))
        pane(layers[0]??hero,0,left*width,1,1+.12*(1-t))
        pane(layers[1]??hero,w-right*width,right*width,0,1+.067*(1-t))
      }else for (let i=0; i<3; i++) {
        const k = E.io2(clamp((p-i*delay)/(1-2*delay)))
        const opening = !i && !film ? (.28+.72*k) : k
        const a = gate+i*(width+gap), offset=film ? (1-k)*(i===1 ? -.34 : .34)*h : 0
        if (!film && !opening) continue
        c.save(); c.beginPath(); c.roundRect(a,gate+offset,film ? width : width*opening,height,film ? round : 0); c.clip()
        pic(layers[i-1] ?? hero,a,gate+offset,width,height,1+(modern?(i===1?.12:.067):.05)*(1-t)); c.restore()
      }
      title(clamp((p-(film ? .08 : .56))*3.8),short*.04*(1-u))
    }
    if (film) {
      const a = (look === 'splice' ? Math.sin(Math.PI*p) : (1-u)*.8) * n('flare',.46)
      c.save(); c.globalCompositeOperation='screen'; c.globalAlpha=a
      const gradient = c.createLinearGradient(0,0,w,h*.25)
      gradient.addColorStop(0,'transparent'); gradient.addColorStop(.08+.83*u,str('leak','#ff752b')); gradient.addColorStop(1,'transparent')
      c.fillStyle=gradient; c.fillRect(0,0,w,h); c.restore()
    }
  }
}

export function trailerPainters(layer:(source:HTMLCanvasElement|null, box:Box)=>Pict|null): Record<string,Eb3Painter> {
  return Object.fromEntries(E11_TRAILERS.map(s => [e11Effect(s.mode), ((work,c,box,item,v,tools) => {
    const hero = layer(tools.snapshot('e11-trailer',work),box)
    if (!hero) return
    const layers = ['img','img2'].map(k => {
      const token=strParam(v,k,'')
      return token ? pictOf(tools.image(token)) : null
    })
    c.save(); c.setTransform(1,0,0,1,0,0)
    paint(c,work.width,work.height,hero,layers,s,v,clamp(timeOf(item)/Math.max(.001,item.duration ?? 1.8)))
    c.restore()
  }) satisfies Eb3Painter]))
}

export function trailerThumb(c:Ctx,id:string,w:number,h:number) {
  const s=E11_TRAILERS.find(s=>e11Effect(s.mode)===id)
  if (!s) return false
  const canvas=document.createElement('canvas')
  canvas.width=w; canvas.height=h
  const g=canvas.getContext('2d')!
  const grad=g.createLinearGradient(0,0,w,h)
  grad.addColorStop(0,'#153956'); grad.addColorStop(1,'#ed8761')
  g.fillStyle=grad; g.fillRect(0,0,w,h)
  g.fillStyle='#ffdc99'; g.beginPath(); g.arc(w*.67,h*.38,h*.23,0,Math.PI*2); g.fill()
  g.fillStyle='#11253a'
  for (let i=0;i<15;i++) g.fillRect(i*w/15,(.43+(i*7%9)*.045)*h,w/15+1,h)
  c.save(); c.drawImage(canvas,0,0)
  paint(c,w,h,pictOf(canvas)!,[],s,{},s.mode==='projector' ? .68 : .4)
  c.restore()
  return true
}
