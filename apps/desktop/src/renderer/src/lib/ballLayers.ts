import { type Clip, type Asset, type Project } from '@kb/project-schema'
import type { ObjectDescriptor } from '@kb/preview-engine'

export type BallKit={
  title:string;version:string;wide:boolean;rate:number;style:number
  shot:number;shader:number;sourceStart:number;sourceEnd:number;spans:Record<string,[number,number]>
}
type NodeSpec=ObjectDescriptor & {start:number;end:number}
type Data={title:string;style:number;shader:number;shots:{first:number;end:number;nodes:NodeSpec[]}[]}

export function legacyBallTitle(asset:Asset){
  if(asset.kind!=='video')return
  if(asset.ballTemplate)return asset.ballTemplate.title
  if(!/[/\\]黑框眼镜球[/\\]表演-[^/\\]+[/\\][^/\\]+\.mp4$/i.test(asset.path))return
  const title=asset.path.split(/[/\\]/).at(-1)?.replace(/\.mp4$/i,'')
  return title==='表情球口播'||title==='一开口就合拍'?undefined:title
}
export const headings:Record<number,[string,string]>={
  3:['互动猜谜','#63f2d4'],4:['反转小剧场','#ffb961'],5:['创意卡点','#ff91a6'],6:['追踪挑战','#72d6fc']
}

export async function ballLayerSpecs(project:Project,asset:Asset,clips:Clip[]){
  const title=legacyBallTitle(asset)
  if(!title)return new Map<string,NonNullable<Asset['nativeScene']>>()
  const result=await window.desktop.readBallVisual(title,0)
  const data:Data=JSON.parse(new TextDecoder().decode(result.data))
  const wide=asset.ballTemplate?.wide??Number(asset.width)>Number(asset.height)
  const rate=asset.ballTemplate?.rate??Math.min(1.25,Math.max(.8,data.shots.at(-1)!.end/(asset.durationSec*30)))
  const frame=(t:number)=>Math.round(Math.round(t/rate)*project.fps/30)
  const specs=new Map<string,NonNullable<Asset['nativeScene']>>()
  for(const c of clips){
    const i=data.shots.findIndex((shot,j)=>c.inFrame>=frame(shot.first)&&c.inFrame<(j===data.shots.length-1?asset.durationFrames:frame(shot.end)))
    const part=data.shots[i]
    if(!part||c.outFrame>frame(part.end)+1)throw Error('请先按原动画的切点分镜')
    const kit:BallKit={title,version:result.version,wide,rate,style:data.style,shot:i,
      shader:data.shader,spans:{},sourceStart:part.first,sourceEnd:part.end}
    const nodes:ObjectDescriptor[]=[]
    for(const {start,end,...node} of part.nodes){
      const startFrame=Math.max(c.inFrame,frame(start))
      const endFrame=Math.min(c.outFrame,end===part.end?c.outFrame:Math.max(frame(start)+1,frame(end)))
      if(endFrame>startFrame){
        nodes.push({...node,startFrame,endFrame})
        if(startFrame!==c.inFrame||endFrame!==c.outFrame)kit.spans[node.key]=[startFrame,endFrame]
      }
    }
    const retained=new Set(nodes.map(n=>n.key))
    for(const n of nodes)if(n.children.length)n.children=n.children.filter(k=>retained.has(k))
    if(wide){
      const [category,color]=headings[data.style]
      nodes.push({key:'ball-detail',kind:'image',name:'左侧特写',children:[]},
        {key:'ball-story',kind:'image',name:'右侧全景',children:[]},
        {key:'ball-banner',kind:'shape',name:'标题背景',color:'#101a2b',children:[]},
        {key:'ball-stripe',kind:'shape',name:'标题色条',color,children:[]},
        {key:'ball-title',kind:'text',name:'片名 · '+title,text:title,color:'#fffdf0',children:[]},
        {key:'ball-category',kind:'text',name:'类别 · '+category,text:category,color,children:[]})
    }
    const params=JSON.stringify({family:'ballMotion',kit,media:[{key:'picture',from:0}]})
    specs.set(c.id,{params,inputs:[{id:asset.id,from:0}],nodes})
  }
  return specs
}
