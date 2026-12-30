import { waitForProjectStorage } from './storageSync'
import type { Asset } from '@kb/project-schema'
import type { ObjectState, ObjectDescriptor } from '@kb/preview-engine'

type Scene=NonNullable<Asset['nativeScene']>
type Link=NonNullable<Asset['mgScene']>

/** The encoded original remains the playback source until an object is edited.
 * Only the sandboxed MG worker may open the versioned page and apply the edits. */
export async function inspectMgObjects(asset:Asset):Promise<Scene|undefined>{
  const ref=asset.mgScene
  if(!ref || asset.kind!=='video')return
  const {id,version}=ref
  await waitForProjectStorage()
  const result=await window.desktop.mgSceneObjects({id,version,session:crypto.randomUUID(),action:'inspect'})
  if(!result.ok)throw Error(result.message)
  if(result.truncated)throw Error('场景超过 20000 个对象，请按镜头拆段再展开')
  const list=result.nodes
  if(!Array.isArray(list)||list.length<2)return
  const seen=new Set<string>()
  const nodes:ObjectDescriptor[]=list.map(n=>{
    if(!n || typeof n.key!=='string'||!/^([A-Za-z0-9_-]+)\/[a-zA-Z0-9_-]{1,88}$/.test(n.key)||n.key.length>100||seen.has(n.key)||
      !['text','shape','box','image','surface','camera','light','model'].includes(n.kind))throw Error('场景对象表无效')
    seen.add(n.key)
    const obj:ObjectDescriptor={key:n.key,kind:n.kind,name:String(n.name).slice(0,100),children:[]}
    if(typeof n.text==='string')obj.text=n.text.slice(0,4096)
    if(typeof n.color==='string'&&/^#[0-9a-f]{6}$/i.test(n.color))obj.color=n.color
    return obj
  })
  return {
    params:JSON.stringify({family:'mg',kit:{id,version},media:[{key:'original'}]}),
    inputs:[{id:asset.id,from:0}],nodes
  }
}

function untouched(state:ObjectState|undefined,t:number){
  if(!state)return true
  const seen=new Set<string>()
  if(state.reordered||state.items.length!==state.keys.length)return false
  for(const v of state.items){
    if(seen.has(v.key)||Object.keys(v).length!==2||Math.abs(v.time-t)>.00001)return false
    seen.add(v.key)
  }
  return state.keys.every(k=>seen.has(k))
}

export function mountMgScene(ref:Link,options:{width:number;height:number;inputs:HTMLCanvasElement[]}){
  const {id,version}=ref
  const session=crypto.randomUUID()
  const canvas=document.createElement('canvas')
  const {width,height}=options
  canvas.width=width
  canvas.height=height
  const ctx=canvas.getContext('2d')!
  let disposed=false, started=false, revision=0
  let chain=Promise.resolve()
  const release=()=>{
    if(!started)return
    started=false
    void window.desktop.mgSceneObjects({id,version,session,action:'release'}).catch(e=>console.warn('MG 场景释放失败',e))
  }
  async function draw(serial:number,t:number,state?:ObjectState){
    if(disposed||serial!==revision)return
    if(untouched(state,t)){
      ctx.clearRect(0,0,width,height)
      ctx.drawImage(options.inputs[0],0,0,width,height)
      return
    }
    await waitForProjectStorage()
    if(disposed||serial!==revision)return
    started=true
    const result=await window.desktop.mgSceneObjects({id,version,session,action:'draw',seconds:t,maxSide:Math.max(width,height),state:JSON.stringify(state)})
    if(disposed||serial!==revision)return
    if(!result.ok)throw Error(result.message)
    if(!result.images?.length)throw Error('MG 未返回画面')
    const layers=await Promise.all(result.images.map(async png=>{
      const img=new Image()
      img.src='data:image/png;base64,'+png
      await img.decode()
      return img
    }))
    if(disposed||serial!==revision)return
    ctx.clearRect(0,0,width,height)
    for(const img of layers)ctx.drawImage(img,0,0,width,height)
  }
  return {
    canvas,objects:[],
    render(t:number,state?:ObjectState){
      const current=++revision
      const task=chain.then(()=>draw(current,t,state))
      chain=task.catch(()=>{})
      return task
    },
    dispose(){
      disposed=true
      release()
      canvas.width=canvas.height=0
    }
  }
}
