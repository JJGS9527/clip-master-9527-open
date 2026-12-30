import type { Asset,Project } from '@kb/project-schema'
import { parseAnimDoc } from './animDoc'
import { animDocById, animDocToAsset, embeddedAnimations } from './animRegistry'
import { customEffectDoc, effectDocTargetId, parseEffectDoc, attachProjectEffect } from './effectDoc'
import { attachGsMotion, motionAssetById } from './motion'
import { motionDocToAsset, motionDocToSticker, motionSourceOf, parseMotionDoc } from './motionDoc'
import { projectStickers, stickerAssetById } from './stickers'

type DocumentKind='sticker'|'effect'|'motion'
type Snapshot=NonNullable<Asset['embeddedDoc']>
const uid=/^(?:fx-split-u-)?project-[0-9a-f-]{36}$/
function serialise(type:Snapshot['type'],sourceId:string,data:object):Snapshot{
  const json=JSON.stringify(data)
  if(json.length>33554432)throw Error('单份绘图文档超过 32 MB，请分段制作')
  return {type,sourceId,json}
}
function source(sourceId:string,kind:DocumentKind):Snapshot|undefined {
  const anim=kind==='motion'?animDocById(sourceId):undefined
  if(anim)return serialise('animation',sourceId,anim)
  const effect=customEffectDoc(kind==='effect'?sourceId.replace(/^fx-split-u-/,''):sourceId)
  if(effect&&effectDocTargetId(effect)===sourceId&&
     (effect.kind==='split'?'effect':effect.kind==='fancyText'?'sticker':'motion')===kind)return serialise('effect',sourceId,effect)
  const asset=kind==='motion'?motionAssetById(sourceId):kind==='sticker'?stickerAssetById(sourceId):undefined
  if(asset?.category==='custom'&&asset.draw){
    const doc=motionSourceOf({draw:asset.draw})
    if(doc&&doc.id===sourceId&&doc.kind===kind)return serialise('motion',sourceId,doc)
  }
}

/** Pin data-only definitions when the clip is created. An edited template of the same
 * name creates a different asset without changing earlier uses of the template. */
export function bindGraphicDocument(project:Project,id:string,kind:DocumentKind):{id:string,embeddedDoc?:Snapshot}{
  if(uid.test(id))return {id}
  const embeddedDoc=source(id,kind)
  if(!embeddedDoc)return {id}
  const found=project.assets.find(a=>a.kind===kind&&a.embeddedDoc?.sourceId===id&&a.embeddedDoc.json===embeddedDoc.json)
  const name=found?.path.slice(('kb-'+kind+':').length)
  const mapped=name&&uid.test(name)?name:(kind==='effect'?'fx-split-u-':'')+'project-'+crypto.randomUUID()
  return {id:mapped,embeddedDoc}
}

const valid=new WeakSet<Asset>()
export function registerGraphicDocument(asset:Asset){
  if(!asset.embeddedDoc||valid.has(asset))return
  const id=asset.path.slice(('kb-'+asset.kind+':').length)
  if(!asset.path.startsWith('kb-'+asset.kind+':')||!uid.test(id))throw Error('无效的工程绘图标识')
  const {type,json}=asset.embeddedDoc
  const data=JSON.parse(json)
  if(type==='animation'){
    const result=parseAnimDoc(data)
    if(!result.ok)throw Error(result.message)
    if(asset.kind!=='motion')throw Error('动画类型不符')
    const doc=embeddedAnimations.attach(asset,id,()=>({...result.doc,id}))
    attachGsMotion(asset,id,()=>animDocToAsset(doc))
  }else if(type==='effect'){
    const result=parseEffectDoc(data)
    if(!result.ok)throw Error(result.message)
    const doc={...result.doc,id:id.replace(/^fx-split-u-/,'')}
    if(effectDocTargetId(doc)!==id)throw Error('自定义效果标识不符')
    attachProjectEffect(asset,doc)
  }else {
    const result=parseMotionDoc(data)
    if(!result.ok)throw Error(result.message)
    const doc={...result.doc,id}
    if(doc.kind!==asset.kind)throw Error('动效文档类型不符')
    if(doc.kind==='motion')attachGsMotion(asset,id,()=>motionDocToAsset(doc,{elements:true}))
    else projectStickers.attach(asset,id,()=>motionDocToSticker(doc,{elements:true}))
  }
  valid.add(asset)
}
