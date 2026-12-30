import { useMemo, useState } from 'react'
import type { Asset, Clip } from '@kb/project-schema'
import { playheadOf, useEditor } from '../store'
import { motionAssetById, motionSourceOf, objectControls, objectValues } from '@kb/preview-engine'
import { scheduleRows, shotFields } from '../lib/elementPlans'
import { legacyBallTitle } from '../lib/ballLayers'
import { surfacePrefix } from '../lib/elementExpansion'
import { timelineElements } from '../lib/timelineElements'

const LABELS: Record<string,string> = {
  text:'文字', title:'标题', lead:'引导文字', shot:'镜头', scene:'场景', name:'名称', note:'注释', subject:'学科',
  sub:'副标题', head:'主标题', tail:'副标题', black:'黑字', orange:'橙字', badge:'角标', color:'颜色', big:'大字'
}

function MemberPicker({members,extract}:{members:{key:string;name:string}[];extract:(key:string)=>void}) {
  const [query,setQuery]=useState('')
  const [page,setPage]=useState(0)
  const pageSize=100
  const search=query.trim().toLocaleLowerCase()
  const found=useMemo(()=>search?members.filter(m=>(m.key+' '+m.name).toLocaleLowerCase().includes(search)):members,[members,search])
  const pages=Math.ceil(found.length/pageSize)
  const offset=page*pageSize
  return <>
    {members.length>20&&<input type="search" value={query} placeholder="搜索对象名称或编号" aria-label="搜索对象名称或编号"
      style={{width:'100%',boxSizing:'border-box',marginTop:5}} onChange={event=>{setQuery(event.target.value);setPage(0)}}/>}
    <select style={{maxWidth:'100%',margin:'4px 0'}} value="" aria-label="提取为独立片段"
      onChange={event=>{if(event.target.value)extract(event.target.value)}}>
      <option value="">{found.length?'提取为独立片段（'+found.length+'）':'没有匹配的对象'}</option>
      {found.slice(offset,offset+pageSize).map(m=><option key={m.key} value={m.key}>{m.name} · {m.key}</option>)}
    </select>
    {pages>1&&<div style={{display:'flex',alignItems:'center',gap:6}}>
      <button type="button" className="btn" disabled={page===0} onClick={()=>setPage(page-1)}>上一页</button>
      <span>{page+1} / {pages}</span>
      <button type="button" className="btn" disabled={page+1>=pages} onClick={()=>setPage(page+1)}>下一页</button>
    </div>}
  </>
}

export function ElementEdit({ clip, asset }: { clip: Clip; asset: Asset }) {
  const [error,setError] = useState('')
  const [list,setList]=useState<{source:Clip;members:{key:string;name:string}[]}>()
  const members=list?.source===clip?list.members:undefined
  const def=clip.motion && motionAssetById(clip.motion.id)
  const canExpand=!clip.element && (asset.gsDesign || (def && (motionSourceOf(def)?.layers.length ?? 0)>1)
    || (clip.motion?.id==='eb6t-frame' || clip.motion?.id==='eb6t-card') || (clip.motion?.id==='eb7o-episode' && clip.motion.params?.plan) || scheduleRows(clip).length>1)
  const at=useEditor(state=>playheadOf(state))
  const node=clip.element?.node
  const canInspect=clip.transitionStrip?false:node?node.kind==='batch'||!!surfacePrefix(clip)||asset.nativeScene?.nodes.some(n=>n.key===node.key&&n.children.length):
    !asset.graphic&&!asset.gsDesign&&(clip.motion||clip.effect||clip.sticker||asset.mgScene||asset.ballRig||legacyBallTitle(asset))
  if (!canExpand && !clip.element&&!canInspect) return null
  const params=objectValues(clip,Math.max(0,at-clip.startFrame))
  const run=async(args:Record<string,unknown>)=>{
    try {
      const result=await timelineElements({...args,clipId:clip.id})
      if(result.ok && 'members' in result && result.members)setList({source:clip,members:result.members})
      setError(!result.ok && 'message' in result ? (result.message ?? '') : '')
    } catch(e) { setError(String(e).slice(0,200)) }
  }
  return <div className="prop-group">
    {canExpand ? <button type="button" className="btn" onClick={()=>run({action:'expand'})}>展开为独立片段</button> : null}
    {clip.element && <div className="prop-group-title">{clip.element.label}</div>}
    {node?.kind==='batch'&&<>
      <button type="button" className="btn" onClick={()=>members?setList(undefined):run({action:'members'})}>{members?'收起对象':'从集合中提取'}</button>
      {members && <MemberPicker key={clip.id} members={members} extract={key=>void run({action:'extract',key})}/>}
    </>}
    {canInspect ? <button type="button" className="btn" onClick={()=>run({action:'objects'})}>展开内部对象</button> : null}
    {objectControls(clip).map(({key,label,type,step,min,max,options,default:fallback})=>{
      const value=params[key]??fallback
      const keyed=!!clip.paramTracks?.[key]?.length
      const apply=(value:string|number|boolean)=>run({action:'set_object',key,value})
      return <label key={clip.id+key} style={{display:'grid',gridTemplateColumns:'76px 1fr 26px',alignItems:'center',gap:4,margin:'5px 0'}}>
        {label}
        {type==='toggle'? <input type="checkbox" checked={!!value} onChange={e=>apply(e.target.checked)}/>:
          type==='select'?<select value={String(value)} onChange={e=>apply(e.target.value)}>{options?.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>:
          type==='range'? <input type="number" min={min} max={max} step={step} style={{minWidth:0}}
          key={String(value)} defaultValue={Number(Number(value).toFixed(4))}
          onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}
          onBlur={e=>{if(e.target.value!==''&&+e.target.value!==Number(value))void apply(+e.target.value)}}/>:
          <input type={type==='color'?'color':'text'} style={{minWidth:0}} value={String(value)} onChange={e=>apply(e.target.value)}/>}
        {type==='range'&&<button type="button" className="btn" title={keyed?'移除关键帧轨道':'开启关键帧'}
          onClick={()=>useEditor.getState().toggleParamKeyframe(clip.id,key,Number(value))}>{keyed?'◆':'◇'}</button>}
      </label>
    })}
    {node && <p className="hint">上方参数只改这个对象。下方的原效果参数由同组对象共用。</p>}
    {!node&&shotFields(clip).map(({key,value})=><label key={clip.id+key} style={{display:'grid',gridTemplateColumns:'76px 1fr',alignItems:'center',gap:6,margin:'5px 0'}}>
      {LABELS[key] ?? key.replace('items ','条目 ')}
      <input type="text" style={{minWidth:0}} value={value} onChange={e=>run({action:'set_field',key,value:e.target.value})}/>
    </label>)}
    {error && <div role="alert">{error}</div>}
  </div>
}
