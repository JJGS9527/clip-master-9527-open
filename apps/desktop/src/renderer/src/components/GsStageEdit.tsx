import { useState } from 'react'
import { createPortal } from 'react-dom'
import { checkGsCamera, clipDurationFrames, createId, getTimeline, gsSnapshot, gsStage, mapTimeline, type Asset, type Clip } from '@kb/project-schema'
import { registerGsDesigns } from '@kb/preview-engine'
import { useEditor } from '../store'
import { markHistory } from '../lib/history'

/** Always fork the scene, even if another clip or undo snapshot still points at the old id. */
export function GsStageEdit({asset,clip}:{asset:Asset;clip:Clip}){
  const [value,setValue]=useState('')
  const [error,setError]=useState('')
  const [open,setOpen]=useState(false)
  if(!asset.gsDesign?.includes('"stage":'))return null
  const show=()=>{
    try{
      const shot=gsSnapshot.parse(JSON.parse(asset.gsDesign!))
      if(!shot.stage)return
      setValue(JSON.stringify(shot.stage,null,2));setError('');setOpen(true)
    }catch{setError('无法读取镜头')}
  }
  const save=()=>{
    try{
      const {project}=useEditor.getState(), tl=getTimeline(project)
      const found=tl.clips.find(c=>c.id===clip.id)
      if(!found?.motion||found.assetId!==asset.id||tl.tracks.find(t=>t.id===found.trackId)?.locked)throw Error('片段已改变或锁定')
      const shot=gsSnapshot.parse(JSON.parse(asset.gsDesign!))
      const stage=gsStage.parse(JSON.parse(value))
      checkGsCamera(stage,clipDurationFrames(found)/project.fps)
      if(!shot.bindings||stage.subject!==shot.stage?.subject)throw Error('更换人物模式需要重新分析')
      for(const o of stage.objects){
        if(o.anchor&&!shot.bindings[o.anchor])throw Error('缺少跟踪数据，请重新编排')
        for(const a of o.draw)if(a.op==='media'&&!shot.bindings.slots.some(s=>s.slot===a.slot))throw Error('素材槽尚未绑定')
      }
      if(/"\$(ink|paper|signal|accent)"/.test(JSON.stringify(stage)))throw Error('工程里请填写 #RRGGBB 颜色')
      const id='gs1-'+crypto.randomUUID()
      const fresh={...asset,id:createId('asset'),path:'kb-motion:'+id,gsDesign:JSON.stringify({...shot,stage})}
      if(fresh.gsDesign.length>131072)throw Error('镜头过大')
      const copy=mapTimeline(project,tl.id,t=>({...t,clips:t.clips.map(c=>c.id===clip.id?{...c,assetId:fresh.id,motion:{...found.motion!,id}}:c)}))
      const used=copy.timelines.some(t=>t.clips.some(c=>c.assetId===asset.id))
      const next={...copy,assets:[...project.assets.filter(a=>used||a.id!==asset.id),fresh]}
      registerGsDesigns(next);markHistory('编辑空间镜头')
      useEditor.setState({project:next,status:'已更新空间镜头'});setOpen(false)
    }catch(e){setError(String(e).slice(0,350))}
  }
  return <><button className="btn" type="button" onClick={show}>编辑空间镜头</button>
    {!open&&error}
    {open&&createPortal(<div className="music-dialog__backdrop" onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape')setOpen(false)}}>
      <section className="music-dialog gs-dialog" role="dialog" aria-label="空间镜头编辑">
        <strong>空间镜头 · {asset.name}</strong>
        <p>可改路径、运镜、绘制指令和声音事件。属性面板手动设置的参数和关键帧优先。人物跟踪和素材绑定保持不变。</p>
        <textarea aria-label="镜头 JSON" spellCheck={false} style={{flex:1,minHeight:200,font:'14px/1.5 Consolas,monospace',background:'#12161b',color:'#dde9f3',padding:14}} value={value} onChange={e=>setValue(e.target.value)}/>
        <div className="gs-note">{error}</div><footer><button className="btn" onClick={()=>setOpen(false)}>取消</button><button className="btn btn--primary" onClick={save}>校验并应用</button></footer>
      </section></div>,document.body)}
  </>
}
