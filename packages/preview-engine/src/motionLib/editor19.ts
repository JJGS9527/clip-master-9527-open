import { E19_DATA } from './editor19Data'
import { E19_FILM_MOTIONS } from './editor19Film'
import { motionPicture } from '../motionImages'
import { MEDIA_MODES, paintMedia, type MediaMode } from '../editor19Media'
import { motion, P } from './kit'
import { FIGURES, figure } from '../editor19Art'
import { scenery, weather } from '../editor19Shot'
import { paintDirected19 } from '../editor19Stage'
import { C, T, R, Sel } from '../fxWgKit'
import { strParam, numParam } from '../motionParams'
import type { MotionAssetDef } from '../motion'

export const E19_MOTIONS: MotionAssetDef[] = FIGURES.map((name,k)=>{
  const defaultItems=k===18?'投入=100':k===16||k===17?'甲=30|乙=45|丙=60':k===19?'提出问题|验证答案':k===5||k===8||k===15?'投入|回报':'问题|证据|结论'
  return {
    ...motion({
      id:'e19-mg-'+(k+1),name:'高级口播2 · '+name,cat:'e19',sec:3.8,build:1.3,
      note:'透明 MG 演示，按讲述内容改标题和条目。数据用名称=数值，竖线分隔。',
      params:[T('headline','演示主题',name),T('entries','内容（用 | 分隔）',defaultItems),
        C('highlight','强调颜色','#ffdd65'),C('letter','文字颜色','#ffffff')],
      draw:m=>{
        const items=strParam(m.v,'entries',defaultItems).split('|').map(x=>x.trim()).filter(Boolean)
        const data=items.map(x=>Number(x.split('=')[1]))
        figure(m.c,k,{x:m.w*.05,y:m.h*.1,w:m.w*.9,h:m.h*.8},
          {title:strParam(m.v,'headline',name),items:items.map(x=>x.split('=')[0]!),...(data.every(Number.isFinite)?{nums:data}:{})},
          Math.min(1,m.t/1.24),m.t,strParam(m.v,'highlight','#ffdd65'),strParam(m.v,'letter','#ffffff'))
      }
    }),
    sounds:[{at:.12,sfx:k%2?'pop':'whoosh-soft',gain:-14}]
  }
})
;['星球视差','远山晨曦','都市夜色','前景雨幕','轻雪','晨光'].forEach((name,k)=>{
  E19_MOTIONS.push(motion({
    id:'e19-air-'+(k+1),name:'高级口播2 · '+name,cat:'e19',sec:5,build:.8,
    note:k<3?'放在抠像人物下层，景物随时间移动。':'放在画面上层，透明天气动效。',
    params:[R('pace','移动速度','anim',.2,3,.1,1)],
    draw:m=>{
      const t=m.t*numParam(m.v,'pace',1)
      if(k<3)scenery(m.c,m.w,m.h,t,k+1)
      else weather(m.c,m.w,m.h,t,k-2,1)
    }
  }))
})

// 在动效窗口独立使用时，图片位也能接真实视频、透明道具、网页录屏和模型的多角度渲染。
for(const mode of Object.keys(MEDIA_MODES) as MediaMode[]){
  const layered=['world','climate','vanish'].includes(mode)
  const slots=['case','gallery','cast','replay'].includes(mode)?3:layered||mode==='contrast'||mode==='screen'?2:1
  const cue=mode==='contrast'||mode==='screen'||mode==='vanish'
  const treatments:[string,string][]=[['classic','原版'],['directed','剧情版']]
  if(mode==='screen')treatments.push(['read','阅读原页'],['recorded','保留实录操作'])
  if(mode==='replay')treatments.push(['sequence','多画面接力'])
  if(mode==='gallery')treatments.push(['street','街景灯箱'])
  const sequenceOnly={when:[{key:'treatment',is:['sequence']}]}
  const clickOnly=mode==='screen'?{when:[{key:'treatment',is:['directed','classic']}]}:{}
  const pos=!['model'].includes(mode),tint=!['replay','world','climate','prop'].includes(mode)
  const title=mode==='prop'?'透明道具或实物':mode==='model'?'三维转台渲染':layered?'实景或结果':'画面 1'
  E19_MOTIONS.push(motion({
    id:'e19-show-'+mode,name:'高级口播2 · '+MEDIA_MODES[mode],cat:'e19',sec:4,build:.45,
    note:(mode==='replay'?'多画面接力可放两到三幅画面，按说话顺序切换主画面。':mode==='gallery'?'剧情版翻页展示。街景灯箱第一路使用实景，第二路放实际照片或透明商品。':layered?'第一位为背景，第二位用透明人物视频或抠像图。':mode==='model'?'用已经渲染的透明三维模型视频。':'按素材位顺序放图片、实拍、操作录屏或透明道具。')+'图片和视频放在独立画面轨，透明视频请绑定对应的片段。未选素材时保持透明。',
    params:[Sel('treatment','镜头处理','look','classic',treatments),
      ...Array.from({length:slots},(_,i)=>({...P.image(i?'img'+(i+1):'img',i?layered?'透明人物':'画面 '+(i+1):title),...(i?mode==='replay'?sequenceOnly:clickOnly:{}),...(mode==='gallery'&&i===2?{when:[{key:'treatment',not:['street']}]}:{})})),
      ...(mode==='contrast'?[{...Sel('balance','色温变化','look','warm',[['warm','冷转暖'],['cool','暖转冷'],['neutral','保持原色']]),when:[{key:'treatment',is:['directed']}]}]:[]),
      ...(pos?[P.num('focusX','目标横坐标',mode==='prop'?.78:.5,.05,.95,.01),P.num('focusY','目标纵坐标',mode==='gallery'?.48:mode==='prop'?.41:.5,.05,.95,.01)]:[]),
      ...(mode==='vanish'?[{...P.num('magnify','空场推近',1,1,1.45,.01),when:[{key:'treatment',is:['directed']}]}]:[P.num('magnify','画面倍率',mode==='screen'?1.12:1,['model','gallery','prop','world','climate'].includes(mode)?.55:1,mode==='gallery'?1.12:2.3,.01)]),
      ...(tint?[C('accent','强调色','#ffda51')]:[]),
      ...(cue?[{...P.num('actionSec','点击或揭开时刻（秒）',.65,.05,3,.01),...clickOnly}]:[]),
      ...(mode==='replay'?[{...P.num('selected','当前画面',1,1,3,1),...sequenceOnly}]:[]),
      ...(['case','cast','climate'].includes(mode)?[P.num('selected',mode==='climate'?'天气（雨、雪、晴）':'高亮对象',1,1,3,1)]:[]),
      {...P.num('pace','动作速度',1,.3,2,.01),...(mode==='screen'?{when:[{key:'treatment',not:['recorded']}]}:{})}],
    draw:m=>{
      const treatment=m.s('treatment','classic')
      const action=mode==='screen'&&(treatment==='read'||treatment==='recorded')?treatment:undefined
      const mount=mode==='gallery'&&treatment==='street'?'street':undefined
      const pics=Array.from({length:action||mode==='replay'&&treatment!=='sequence'?1:mount?2:slots},(_,i)=>motionPicture(m.s(i?'img'+(i+1):'img'))).flatMap(v=>v?[{img:v.image,iw:v.width,ih:v.height}]:[])
      if(!pics.length||mount&&pics.length!==2||treatment==='sequence'&&pics.length<2)return
      const actor=layered&&pics[1]?{raw:pics[1],cut:pics[1],face:{x:.4*m.w,y:.2*m.h,w:.2*m.w,h:.2*m.h}}:undefined
      const paint=treatment==='classic'?paintMedia:paintDirected19
      paint(m.c,m.w,m.h,m.t,m.D,{mode,action,mount,balance:m.s('balance','warm'),clean:true,x:m.n('focusX',.5),y:m.n('focusY',mode==='model'?.41:.5),
        scale:m.n('magnify',1),color:m.s('accent','#ffda51'),cue:m.n('actionSec',.65),phase:m.n('selected',1),tempo:m.n('pace',1)},pics,actor)
    }
  }))
}

E19_MOTIONS.push(...E19_DATA,...E19_FILM_MOTIONS)
