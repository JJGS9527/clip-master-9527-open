import { registerSceneFactory, inspectPaintNodes, withPaintObjects, type ObjectDescriptor } from '@kb/preview-engine'

type Paint=Parameters<typeof withPaintObjects>[2]
type Surface=CanvasRenderingContext2D
type SceneKit={
  mount:(params:unknown,opts:Record<string,unknown>)=>{
    canvas:HTMLCanvasElement
    ready:Promise<unknown>
    dispose():void
    paint(t:number,run:(ctx:Surface,paint:Paint)=>void):void
  }
}

async function loadKit(family:string):Promise<SceneKit>{
  const kits=window as unknown as Record<string,SceneKit>
  if(family==='kinetic'){await import('../../../../resources/mg/kit/kinetic.js');return kits.MGKinetic}
  if(family==='memoir'){await import('../../../../resources/mg/kit/memoir.js');return kits.MGMemoir}
  if(family==='reel'){await import('../../../../resources/mg/kit/reel.js');return kits.MGReel}
  throw Error('没有对应的内置场景')
}
export async function mountKit(params:Record<string,unknown>,options:Parameters<Parameters<typeof registerSceneFactory>[0]>[1]){
  const kit=await loadKit(String(params.family))
  const duration=Number(params.duration)
  if(!Number.isFinite(duration)||duration<=0)throw Error('图文场景无有效时长')
  const media=params.media as Array<{key:string}>
  const images=new Map(media.map((m,i)=>[m.key,options.inputs[i]]))
  const rt=kit.mount(params.kit,{...options,duration,images})
  try{
    await rt.ready
    const draw=(t:number,state?:unknown)=>rt.paint(t,(ctx,paint)=>withPaintObjects(ctx,state?{__objectState:JSON.stringify(state)}:{},paint,t))
    let nodes:ObjectDescriptor[]|undefined
    return {
      canvas:rt.canvas,dispose:()=>rt.dispose(),render:draw,
      get objects(){
        if(!nodes)nodes=inspectPaintNodes(()=>{
          const steps=Math.min(48,Math.max(8,Math.ceil(duration*2)))
          for(let i=0;i<steps;i++)draw(i*duration/steps)
        })
        return nodes
      }
    }
  }catch(e){rt.dispose();throw e}
}
registerSceneFactory(async(params,options)=>{
  if(params.family==='ballRig'){
    const {mountBlenderRig}=await import('./ballBlender')
    return mountBlenderRig(params.kit,options)
  }
  if(params.family==='ballMotion'){
    const {mountBallMotion}=await import('./ballMotion')
    return mountBallMotion(params.kit,options)
  }
  if(params.family==='cover'){
    const {mountCoverLayers}=await import('./coverTimeline')
    return mountCoverLayers(params.kit,options)
  }
  if(params.family==='mg'){
    const {mountMgScene}=await import('./mgObjectScene')
    return mountMgScene(params.kit as {id:string;version:number},options)
  }
  if(params.family==='avatar'){
    const {mountAvatar}=await import('./avatarLayers')
    return mountAvatar(params.kit,options.width,options.height)
  }
  if(['kinetic','memoir','reel'].includes(String(params.family)))return mountKit(params,options)
  const { mountIntro }=await import('../../../../resources/mg/kit/intro3d.js')
  return mountIntro(params,options)
})
