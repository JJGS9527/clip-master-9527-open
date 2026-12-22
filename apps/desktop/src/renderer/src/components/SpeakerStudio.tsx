import {useEffect,useRef,useState} from 'react'
import {modelSize,speakerParams,trainingHint} from '../lib/liveLipDefaults'
import {SpeakerChoice} from './SpeakerChoice'
import {useEditor} from '../store'
import type {StudioRequest,StudioResult} from '../../../shared/speakerStudio'

type Props={clip:string; timeline:string; current?:string; id:string}
export function SpeakerStudio({clip,timeline,current,id}:Props){
  const [state,set]=useState<StudioResult>({models:[],busy:false,message:'',progress:0})
  const [visualOnly,visual]=useState(false)
  const [useShared,setShared]=useState(true)
  const quick=!!state.sharedAvailable&&useShared
  const [useSequence,setSequence]=useState(true)
  const sequence=quick&&!!state.sequenceAvailable&&useSequence
  const [useParts,setParts]=useState(true)
  const parts=sequence&&!!state.partsAvailable&&useParts
  const [name,rename]=useState('')
  const [chosen,choose]=useState('')
  const [open,expand]=useState(false)
  const [error,setError]=useState('')
  const token=useRef(0)
  const video=chosen||current||''
  const ask=async(req:StudioRequest)=>{
    const seq=++token.current
    try{
      const result=await window.desktop.lipStudio(req)
      if(token.current!==seq)return
      if(result.picked)choose(result.picked)
      setError('')
      set(result)
    }catch(e){if(token.current===seq)setError(String(e))}
  }
  useEffect(()=>{
    void ask({action:'status'})
    return ()=>{token.current++}
  },[])
  useEffect(()=>{
    if(!state.busy||error)return
    const handle=setTimeout(()=>void ask({action:'status'}),750)
    return ()=>clearTimeout(handle)
  },[state,error])
  const apply=(speakerId:string)=>{
    const model=state.models.find(m=>m.id===speakerId)
    if(!model&&speakerId)return
    useEditor.getState().setEffectParams(clip,speakerParams(state,speakerId),'选择个人口型模型',timeline)
    expand(false)
  }
  return <>
    <label className="prop-group-title" htmlFor={'speaker-'+clip}>个人口型模型</label>
    <SpeakerChoice state={state} id={id} labelId={'speaker-'+clip} onChange={apply}/>
    <div className="track-actions">
      {!state.busy&&<button type="button" className="btn" data-speaker-open onClick={()=>expand(!open)}>{open?'收起训练':'训练个人模型'}</button>}
      {state.ready&&state.ready!==id&&!state.busy&&<button type="button" data-speaker-use className="btn btn--primary" onClick={()=>apply(state.ready!)}>应用刚训练的模型</button>}
    </div>
    {open&&!state.busy&&<>
      {state.sharedAvailable ? <label className="hint" style={{display:'flex',gap:6,alignItems:'center'}}>
        <input type="checkbox" data-speaker-quick checked={quick} onChange={e=>setShared(e.target.checked)}/>高清快速适配</label> :
        <p className="hint">本机未找到高清基础模型，使用独立训练。</p>}
      {quick&&state.sequenceAvailable&&<label className="hint" style={{display:'flex',gap:6,alignItems:'center'}}>
        <input type="checkbox" data-speaker-sequence checked={sequence} onChange={e=>setSequence(e.target.checked)}/>连续下半脸生成</label>}
      {sequence&&state.partsAvailable&&<label className="hint" style={{display:'flex',gap:6,alignItems:'center'}}>
        <input type="checkbox" data-speaker-parts checked={parts} onChange={e=>setParts(e.target.checked)}/>分区动作与纹理</label>}
      {parts&&state.referenceAvailable&&<p className="hint">从本人素材中选取 24 张口腔参考图，保存到本机。后续可在「使用本人发音参考图」切换对比。</p>}
      {state.resources&&quick&&<p className="hint">共享适配权重 {modelSize(state.resources.trainingBytes)}，可复用于不同人物。</p>}
      <p className="hint">{quick?'只用开头 10–12 秒。保留共享模型，适配本人的牙齿、唇纹和肌肉动作。':'独立训练取开头 10–42 秒，建议 20–40 秒。'}仅用本人或已授权的单人正面近景，开头就要说话，交替闭唇、露齿和大开口，避免切镜和遮挡。</p>
      <label className="hint" style={{display:'flex',gap:6,alignItems:'center'}}>
        <input type="checkbox" data-speaker-visual checked={visualOnly} onChange={e=>visual(e.target.checked)}/>只学画面（无声或原声太小）</label>
      <p className="hint">{visualOnly?'仍需画面中有张嘴变化。只学可见动作和纹理，发音由通用声音模型驱动。':'学习声音与嘴形的对应关系，需要同步原声。'}</p>
      {state.environment&&<p className="hint" data-speaker-environment>{trainingHint(state.environment)}</p>}
      <input className="prop-select" data-speaker-name aria-label="个人模型名称" placeholder="名称，例如 小林 · 正面" value={name}
        maxLength={40} onChange={e=>rename(e.target.value)} />
      <p className="hint" title={video} style={{overflowWrap:'anywhere'}}>{chosen?'已选择':current?'当前原片':'尚未选择'} {video.split(/[\\/]/).pop()}</p>
      <div className="track-actions">
        <button type="button" className="btn" onClick={()=>void ask({action:'pick'})}>选其他视频</button>
        {chosen&&current&&<button type="button" className="btn" onClick={()=>choose('')}>用当前原片</button>}
        <button type="button" className="btn btn--primary" data-speaker-start disabled={!video||!name.trim()}
          onClick={()=>void ask({action:'train',video,name,visualOnly,quick,sequence,parts})}>{quick?'开始适配':'开始训练'}</button>
      </div>
      <p className="hint">视频和个人模型仅保存在本机。每次训练生成新版本，工程仅记录编号。</p>
    </>}
    {state.busy&&<>
      <p className="hint">{state.preparing?'第 1 步 · 准备环境，完成后自动训练':'第 2 步 · 本机训练'}</p>
      <div className="track-progress" role="progressbar" aria-label={state.preparing?'准备训练环境':'训练个人模型'} aria-valuenow={state.progress}><span style={{width:state.progress+'%'}}/></div>
      <div className="track-actions"><button type="button" className="btn" data-speaker-cancel onClick={()=>void ask({action:'cancel'})}>{state.preparing?'取消准备':'取消训练'}</button></div>
    </>}
    {(error||state.problem||state.message)&&<p data-speaker-progress className={error||state.problem?'hint hint--warn':'hint'}>
      {error||state.problem||(state.busy?state.progress+'% '+state.message:state.ready===id?'已使用个人口型模型':state.message)}
    </p>}
  </>
}

