import { COURT_OPEN, COURT_IN, COURT_OUT, COURT_END, clipEndFrame, compoundTimelineIdFromPath, type Project, type Timeline } from '@kb/project-schema'
import { P, clamp } from './motionLib/kit'
import { effectFont, effectFontOptions } from './effectFonts'
import { numParam, strParam, type MotionValues } from './motionParams'
import type { Pict, Ctx } from './fxWgKit'

const defaultNotes=(court:boolean)=>court?'按列裁切|缩入九格|中心闪光|隔格接景|点击|风吹树叶':'快门开窗|逐字显影|连拍十九镜|漏光转场|打字声|黄昏鸟鸣'
const shown=(key:string)=>[{key,not:['']}]
export function deskParams(court:boolean){
  return [
    P.text('heading','画面上方题注',court?'裁切、错帧与合拢':''),
    P.text('caption','画面下方主标题',court?'九宫格转场怎么剪':''),
    P.text('notes','轨道批注，按竖线分隔，最多六项',defaultNotes(court)),
    {...P.num('noteSize','批注字号（面板宽 1080）',court?34:35,18,44,1,'px'),when:shown('notes')},
    {...P.pick('noteFace','批注字体',court?'serif':'marker',effectFontOptions()),when:shown('notes')},
    {...P.num('arrows','批注箭头粗细',3,1,7,.5,'px'),when:shown('notes')},
    ...[P.pick('captionFace','题注与主标题字体','serif',effectFontOptions()),P.num('captionScale','题注与主标题倍率',1,.5,1.32,.02)].map(p=>({...p,whenAny:['heading','caption'].map(key=>({key,not:['']}))})),
    P.color('ink','文字与箭头颜色','#fffaf2'),P.color('paper','外框底色','#000000'),
    P.color('track','轨道底色',court?'#27252f':'#231f28'),P.color('cursor','播放头颜色','#ff4557'),
    P.num('needle','播放头宽度',3,1,8,.5,'px'),
    P.num('panelScale','时间线宽度比例',court?.9:1,.65,1,.01),
    P.num('videoScale','实景宽度比例',court?.9:1,.65,1,.01),
    P.num('separation','实景与轨道间距（画宽 1080）',court?102:25,8,120,1,'px'),
    P.num('density','轨道面板高度倍率',1,.72,1.16,.01),
    P.num('hue','轨道色相偏移',0,-150,150,1,'°'),
    P.flag('names','显示片段名称',true),
    {...P.num('nameSize','轨道内字号',16,11,23,1,'px'),when:[{key:'names',is:[true]}]},
    P.flag('ruler','显示时间刻度',true),
    ...(!court?[P.flag('outro','片尾切到全屏署名',true),{...P.num('outroAt','全屏署名起点比例',253/341,.55,.94,.001),when:[{key:'outro',is:[true]}]}]:[])
  ]
}

type Bar = [number,number,number,string,string]
type Graph={bars:Bar[];tracks:number;video:number;duration:number;fps:number;story:boolean;offset:number}
const charts=new WeakMap<Timeline,Map<string,string>>()
/** 只在渲染时给宣传层附加数据。子时间线被修改后对象变更，重新读取实际剪辑。 */
export function deskGraph(project:Project,tl:Timeline,frame:number){
  const carrier=tl.clips.find(c=>c.hasVideo&&c.startFrame<=frame&&clipEndFrame(c)>frame&&
    project.assets.some(a=>a.id===c.assetId&&a.kind==='compound'))
  const path=project.assets.find(a=>a.id===carrier?.assetId)?.path
  const child=project.timelines.find(t=>t.id===compoundTimelineIdFromPath(path||''))??tl
  const offset=carrier?carrier.inFrame-carrier.startFrame:0
  const cache=charts.get(child)??new Map<string,string>()
  const key=project.fps+'-'+offset
  if(cache.has(key))return cache.get(key)!
  const tracks=child.tracks.filter(t=>child.clips.some(c=>c.trackId===t.id&&!c.effect?.id.endsWith('-desk')))
  const video=tracks.filter(t=>t.kind!=='audio').length
  const assets=new Map(project.assets.map(a=>[a.id,a]))
  const bars:Bar[]=[]
  const phases:Record<string,string>={strips:'四窗合幕',rush:'连拍',dusk:'漏光与远景',sign:'署名',pond:'水榭',tiles:'九景',hall:'回廊',lamp:'悬灯',window:'花窗',path:'门径',checker:'隔格',gate:'月门'}
  // 将效果层实际遮罩的可见区间展开在对应的格位上，方便读出同一画面分九次出现的时刻。
  const pond=child.clips.find(c=>c.effect?.id==='fx-e11-court'&&c.effect.params?.phase==='pond')
  const strips=child.clips.find(c=>c.effect?.id==='fx-e11-vows'&&c.effect.params?.phase==='strips')
  const cells=child.clips.find(c=>c.effect?.id==='fx-e11-court'&&c.effect.params?.phase==='tiles')
  const cellIds=Array.from({length:9},(_,i)=>String(cells?.effect?.params?.[i?'img'+(i+1):'img']??'').slice(12))
  const cellLanes=cellIds.map(id=>tracks.findIndex(t=>t.id===child.clips.find(c=>c.id===id)?.trackId))
  const grid=!!pond&&!!cells&&cellLanes.every(l=>l>=0)&&new Set(cellLanes).size===9
  const names=new Map(child.clips.map(c=>[c.id,(assets.get(c.assetId)?.name??'').replace(/\.[a-zA-Z0-9]{2,5}$/,'').replace(/^\d+-\d+-/,'').replace(/^(动物|氛围)-/,'').split('-')[0].slice(0,28)]))
  const boundName=(value:unknown)=>names.get(String(value).slice(12))??''
  if(strips){
    const params=strips.effect?.params
    const end=clipEndFrame(strips),span=end-strips.startFrame
    const at=strips.startFrame+Math.round(Number(params?.typeAt??60)*span/126)
    if(params?.title!=='')bars.push([0,at,end,'type',String(params?.title??'WEDDING DAY')])
    for(const [i,key] of ['img','img2','img3'].entries()){
      const cam=child.clips.find(c=>c.id===String(params?.[key]).slice(12))
      if(cam)bars.push([0,cam.startFrame,cam.startFrame+Math.max(1,Math.round(span/126)),'flash',String(i+2)])
    }
  }
  for(const clip of child.clips){
    const lane=tracks.findIndex(t=>t.id===clip.trackId)
    if(lane<0||clip.effect?.id.endsWith('-desk'))continue
    const phase=String(clip.effect?.params?.phase??'')
    const start=clip.startFrame, end=clipEndFrame(clip), len=end-start
    const kind=tracks[lane].role??(clip.effect?'fx':'video')
    const label=phases[phase]??names.get(clip.id)??''
    const row=lane+Number(!!strips)
    bars.push([row,start,end,kind,label])
    if(!grid||!clip.effect||!['pond','tiles','hall','checker','gate'].includes(phase))continue
    const params=clip.effect.params
    const at=(f:number,span:number)=>start+Math.round(f*len/span)
    for(const [i,k] of cellLanes.entries()){
      const cell=child.clips.find(c=>c.id===cellIds[i])!
      if(phase==='pond'){
        const cut=at(66+i%3*Number(params?.interval??4),112)
        bars.push([k,at(COURT_OPEN[i],112),cut,'mask',label])
        if(i!==0)bars.push([k,cut,end,'column',boundName(params?.img)])
      }else if(phase==='tiles'){
        if(cell.startFrame>start)bars.push([k,start,Math.min(at(COURT_IN[i]-112,79),cell.startFrame),'column',boundName(pond?.effect?.params?.img)])
        const inside=Math.max(clipEndFrame(cell),at(COURT_OUT[i]-112,79))
        if(inside<end)bars.push([k,inside,end,'join',boundName(params?.img10)])
      }else if(phase==='hall')bars.push([k,start,end,'join',label])
      else if(phase==='checker'&&i%2===0&&i!==0)bars.push([k,start,end,'mask',boundName(params?.img)])
      else if(phase==='gate')bars.push([k,start,at(COURT_END[i]-318-Number(params?.exit??0),45),'mask',label])
    }
  }
  const graph:Graph={bars,tracks:tracks.length+Number(!!strips),video:video+Number(!!strips),duration:bars.reduce((m,b)=>Math.max(m,b[2]),1),fps:project.fps,offset,
    story:!!pond||!!strips}
  const result=JSON.stringify(graph)
  cache.set(key,result);charts.set(child,cache)
  return result
}
function arrow(c:Ctx,x:number,y:number,X:number,Y:number,lw:number){
  const dx=X-x,dy=Y-y,dist=Math.max(1,Math.hypot(dx,dy))
  const u=(x+X)/2-18*dy/dist, v=(y+Y)/2+18*dx/dist
  c.lineWidth=lw;c.lineCap='round';c.lineJoin='round'
  c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(u,v,X,Y);c.stroke()
  const a=Math.atan2(Y-v,X-u)
  c.beginPath();c.moveTo(X-14*Math.cos(a-.46),Y-14*Math.sin(a-.46));c.lineTo(X,Y)
  c.lineTo(X-14*Math.cos(a+.46),Y-14*Math.sin(a+.46));c.stroke()
}
export function paintDesk(c:Ctx,w:number,h:number,main:Pict,court:boolean,v:MotionValues,p:number){
  const n=(k:string,d:number)=>numParam(v,k,d),s=(k:string,d:string)=>strParam(v,k,d)
  const raw=s('__storyDesk','')
  const graph:Graph=raw?JSON.parse(raw):{bars:[],tracks:0,video:0,duration:court?363:341,fps:25,story:false,offset:0}
  const {bars,video,duration,fps}=graph, f=n('__storyFrame',Math.floor(p*duration))+graph.offset
  const end=n('outroAt',253/341), finish=!court&&v.outro!==false
  if(finish&&p+1e-6>=end){c.drawImage(main.img,0,0,w,h);return}
  const wide=w>h, size=wide?w/2:w,scale=size/1080
  const gap=n('separation',court?102:25)*scale, sw=size*n('videoScale',court?.9:1)-(wide?gap/2:0)
  const panel=size*n('panelScale',court?.9:1)-(wide?gap/2:0)
  const height=panel*(court?.55:.555)*n('density',1), vh=sw*9/16
  const vx=wide?(size-sw)/2:w/2-sw/2, vy=wide?(h-vh)/2:h*.5-(vh+gap+height)/2-(court?.077*h:0)
  const px=wide?size+(size-panel)/2:(w-panel)/2, py=wide?(h-height)/2:vy+vh+gap
  const ink=s('ink','#fffaf2'), track=s('track','#27252f'), cursor=s('cursor','#ff4557')
  c.fillStyle=s('paper','#000000');c.fillRect(0,0,w,h)
  c.textAlign='center';c.textBaseline='middle'
  const srcH=graph.story?Math.min(main.ih,main.iw*9/16):main.ih
  const fit=Math.min(sw/main.iw,vh/srcH)
  c.drawImage(main.img,0,(main.ih-srcH)/2,main.iw,srcH,vx+(sw-main.iw*fit)/2,vy+(vh-srcH*fit)/2,main.iw*fit,srcH*fit)
  const face=s('captionFace','serif'), z=n('captionScale',1)*scale
  const title=s('caption',court?'九宫格转场怎么剪':''),heading=s('heading',court?'裁切、错帧与合拢':'')
  c.fillStyle=ink;c.font=effectFont(face,wide?52*z:58*z)
  c.fillText(title,wide?vx+sw/2:w/2,wide?vy+vh+93*scale:py+height+86*scale,sw*.98)
  c.font=effectFont(face,wide?32*z:28*z)
  c.fillText(heading,px+panel/2,wide?py-64*scale:py-Math.max(19*scale,gap*.36),panel*.84)
  c.save()
  if(finish)c.globalAlpha*=clamp((end-p)*duration/17)
  c.translate(px,py);c.scale(panel/1080,height/600)
  c.fillStyle=track;c.fillRect(0,0,1080,600)
  const L=court?22:89, R=1055
  const x=(at:number)=>L+(R-L)*at/duration
  const cy=128, by=474, step=(by-cy)/Math.max(1,graph.tracks)
  const y=(lane:number)=>cy+step*lane
  c.textBaseline='middle';c.font='15px Consolas, monospace'
  if(v.ruler!==false){
    const tick=Math.max(1,Math.ceil(duration/fps/10))
    for(let j=0;j*tick*fps/5<duration;j++){
      const u=x(j*tick*fps/5)
      c.fillStyle=j%5?'#ffffff17':'#ffffff48';c.fillRect(u,0,1,j%5?7:14)
      if(j%5===0){
        c.fillStyle='#ffffff14';c.fillRect(u,24,1,by-24)
        c.fillStyle=ink;c.fillText(String(j*tick/5)+'s',u+14,23)
      }
    }
  }
  if(!court){
    c.fillStyle=ink;c.font='bold 15px Consolas,monospace'
    c.fillText([Math.floor(f/fps),Math.floor(f%fps)].map(a=>String(a).padStart(2,'0')).join(':'),42,22)
  }
  for(let i=0;i<graph.tracks;i++){
    c.fillStyle=i===video?'#ffffff65':'#ffffff19';c.fillRect(0,y(i),1080,1)
    if(!court){
      c.fillStyle=i<video?'#365a71':'#572f43';c.fillRect(10,y(i)+3,52,step-6)
      c.fillStyle=ink;c.font='bold '+Math.min(17,step*.6)+'px Consolas,monospace'
      c.fillText(i<video?'V'+(video-i):'A'+(i-video+1),36,y(i)+step/2)
    }
  }
  for(const [lane,a,b,kind,label] of bars){
    if(b<=a)continue
    const left=x(a), width=Math.max(1,x(b)-left-1), top=y(lane)+1
    const at=a*25/fps
    const hue=kind==='type'?44:kind==='flash'?26:kind==='column'?25:kind==='mask'?198:kind==='join'?76:kind==='music'?168:kind==='sfx'?(court?158:at>166?22:at>=59&&at<112?28:330):
      court?(at>=289?204:at>=235?193:at>=167?74:at>=112?331:at>=66?24:201):kind==='fx'?42:at>=126&&at<162?31:203
    const active=f>=a&&f<b
    c.fillStyle='hsl('+(hue+n('hue',0))+' 47% '+(active?54:39)+'%)'
    c.fillRect(left,top,width,step-2)
    c.fillStyle=active?'#ffffffac':'#ffffff30';c.fillRect(left,top,width,active?2:1)
    if(v.names!==false&&width>48){
      c.fillStyle='#ffffff';c.textAlign='left';const fs=Math.min(n('nameSize',16),step*.7)
      c.font='500 '+fs+'px "Microsoft YaHei",sans-serif'
      c.fillText(label.slice(0,Math.max(2,Math.floor((width-8)/fs))),left+4,top+step*.51,width-8)
    }
  }
  const head=x(clamp(f,0,duration)), needle=n('needle',3)
  c.fillStyle=cursor;c.fillRect(head-needle/2,0,needle,600)
  c.beginPath();c.moveTo(head-8,0);c.lineTo(head+8,0);c.lineTo(head,14);c.closePath();c.fill()
  const notes=s('notes',defaultNotes(court)).split(/[|｜]/).slice(0,6)
  const points=court?[.18,.33,.46,.8,.195,.765]:[.09,.24,.417,.48,.23,.5]
  const targets=court?[.12,.35,.6,.85,.23,.75]:[.12,.35,.59,.845,.235,.735]
  c.fillStyle=c.strokeStyle=ink;c.textAlign='center'
  for(const [i,note] of notes.entries()){
    if(!note)continue
    const up=i<4, X=1080*targets[i],Y=up?64:558
    const at=duration*points[i]
    const candidates=bars.filter(b=>up?b[0]<video:b[0]>=video)
    if(!candidates.length&&raw)continue
    const anchor=court?['column','video','join','mask','sfx','sfx']:['flash','type','fx','fx','sfx','sfx']
    const matching=graph.story?candidates.filter(b=>b[3]===anchor[i]&&(i!==4||b[2]-b[1]<.25*fps)):[]
    const best=(matching.length?matching:candidates).sort((a,b)=>Math.abs(a[1]-at)-Math.abs(b[1]-at)||a[0]-b[0])[0]
    const dx=best?x(best[1]+Math.min((best[2]-best[1])*.5,.033*duration)):x(at)
    const dy=best?y(best[0])+(up?4:step-4):up?cy:by
    c.font=effectFont(s('noteFace',court?'serif':'marker'),n('noteSize',34))
    c.fillText(note,X,Y,up?234:425)
    arrow(c,X,Y+(up?24:-25),dx,dy,n('arrows',3))
  }
  c.restore()
}
