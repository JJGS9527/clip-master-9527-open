import { P } from './motionLib/kit'
import { coverAt } from './fxAdHost'
import type { Pict } from './fxWgKit'

export const treatments:Record<string,[string,number,number,number,string,number]>={
 classic:['原版',1,1,1,'#000000',0],
 splitface:['冷影暖肤',1.19,1.08,.907,'#205956',.255],
 ride:['游园琥珀',1.105,1.145,1.044,'#da7438',.134],
 twilight:['夕阳玫瑰',1.13,1.095,1.007,'#c25c4e',.174],
 lagoon:['浅滩青蓝',1.085,1.094,1.036,'#24829b',.165],
 friends:['聚会奶油',1.047,1.025,1.06,'#ffc568',.19],
 mist:['雨后青灰',1.073,.806,1.029,'#657880',.165],
 metro:['车窗钨光',1.128,1.122,1.128,'#23645b',.232],
 duskfilm:['日暮负片',1.098,.943,1.035,'#c78964',.143],
 memory:['回忆暖褐',1.035,.869,1.041,'#c78451',.219],
 copper:['站台铜青',1.06,1.055,1.08,'#245850',.145],
 day:['日光印刷',1.046,1.105,1.02,'#f4c780',.10],
 honey:['早晨暖光',1.042,1.03,1.02,'#f2c099',.14],
 field:['旷野胶片',1.087,1.15,1.065,'#dbbb79',.15],
 post:['夏日明信片',1.057,1.08,1.045,'#ed9a66',.114],
 surf:['海水青蓝',1.062,1.13,1.025,'#16879b',.123],
 cyan:['霓虹夜行',1.06,1.21,1.17,'#11737c',.22],
 print:['琥珀正片',1.079,.94,1.05,'#df9358',.24],
 scope:['宽银幕铜调',1.097,.89,1.05,'#cc9061',.185],
 olive:['橄榄金',1.072,.924,1.036,'#a4a652',.202],
 blue:['雨夜靛蓝',1.066,1.24,1.165,'#225caa',.32],
 dusk:['暮色紫灰',1.041,.93,1.039,'#84608b',.085]
}

// 只在新编排中指定色调。缓存复用的是工作画布，每一帧都从各自轨道重画。
const buffers: HTMLCanvasElement[] = []
export const sceneTone=()=>P.pick('treatment','画面风格','classic',
  Object.entries(treatments).map(([key,row]):[string,string]=>[key,row[0]]))

export function developLayer(p:Pict,slot:number,w:number,h:number,tone:string,transparent=false):Pict {
  const recipe=treatments[tone]
  if(!recipe||recipe===treatments.classic)return p
  const canvas=buffers[slot]??=document.createElement('canvas')
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const g=canvas.getContext('2d')!
  const [,contrast,saturation,exposure,color,amount]=recipe
  g.clearRect(0,0,w,h)
  g.save()
  g.filter='contrast('+contrast+') saturate('+saturation+') brightness('+exposure+')'
  coverAt(g,p.img,p.iw,p.ih,0,0,w,h,.5,.5)
  // 柔光铺满全画幅时会给透明区染色。抠像即使借用普通机位输入，也应保持原始 alpha。
  if(slot<4&&!transparent){
    g.filter='none'
    g.globalCompositeOperation='soft-light'
    g.fillStyle=color
    g.globalAlpha=amount
    g.fillRect(0,0,w,h)
  }
  g.restore()
  return {img:canvas,iw:w,ih:h}
}
