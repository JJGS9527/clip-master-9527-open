import { useEffect, useMemo, useRef, useState } from 'react'
import { useEditor } from '../store'
import {
  adjustPause, analyzeSmartPauses, applySmartPauses, DEFAULT_SMART_PAUSE_OPTIONS,
  loadSmartPauseOptions, normalizeSmartPauseOptions, pauseEdits, samePauseTarget, saveSmartPauseOptions,
  type SmartPauseAnalysis, type SmartPauseItem, type SmartPauseOptions
} from '../lib/smartPauseCut'
import { PauseAudition } from '../lib/pauseAudition'
import { formatTimecode } from '../lib/time'
import './SmartPauseDialog.css'

const labels={all:'全部',pause:'停顿',filler:'语气词',retake:'重说',review:'需试听'} as const
type Filter=keyof typeof labels
const paceOptions = [
  {id:'tight',label:'紧凑',threshold:.28,residual:7},
  {id:'natural',label:'自然',threshold:.40,residual:10},
  {id:'relaxed',label:'舒缓',threshold:.55,residual:14}
] as const

function Wave({item}:{item:SmartPauseItem}) {
  const bars=item.waveform??[]
  const from=(item.spanMs?.from??item.startMs)-360
  const to=(item.spanMs?.to??item.endMs)+360
  const start=(item.startMs-from)*100/(to-from)
  const stop=(item.endMs-from)*100/(to-from)
  return <svg className="sp-wave" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true">
    <rect x={start} width={Math.max(0,stop-start)} height="24" fill="currentColor" opacity=".16"/>
    <path d={bars.map((n,i)=>{
      const h=Math.max(.7,n*.108)
      return 'M'+((i+.5)*100/bars.length)+' '+(12-h)+'v'+(2*h)
    }).join('')} stroke="currentColor" strokeWidth=".64"/>
    <path d={'M'+start+' 0V24M'+stop+' 0V24'} stroke="currentColor" strokeWidth=".8" fill="none"/>
  </svg>
}

function Value({label,value,unit,min,max,step,onValue}:{
  label:string;value:number;unit:string;min:number;max:number;step:number;onValue:(value:number)=>void
}) {
  return <label className="sp-value">
    <span>{label}</span><output>{Number(value.toFixed(2))} {unit}</output>
    <input aria-label={label} type="range" min={min} max={max} step={step} value={value}
      onChange={event=>onValue(Number(event.currentTarget.value))}/>
  </label>
}

/** Keep partial numeric input local while typing. The final value drives
 * the waveform, audition and cut together. */
function KeepFrames({item,disabled,commit}:{
  item:SmartPauseItem; disabled:boolean; commit:(frames:number)=>void
}) {
  const [draft,setDraft]=useState<string>()
  const cancel=useRef(false)
  const maximum=item.originalFrames??0
  const minimum=Math.max(0,maximum-((item.safeEndFrame??maximum)-(item.safeStartFrame??0)))
  return <input type="number" min={minimum} max={maximum} step={1}
    aria-label={'第 '+item.id+' 处保留帧数'} title={'为保护发音，可保留 '+minimum+' 至 '+maximum+' 帧'}
    disabled={disabled} value={draft??item.keepFrames??''}
    onFocus={e=>{cancel.current=false;e.currentTarget.select()}}
    onChange={e=>setDraft(e.currentTarget.value)}
    onKeyDown={e=>{
      if (e.key!=='Enter'&&e.key!=='Escape') return
      e.preventDefault()
      e.stopPropagation()
      cancel.current=e.key==='Escape'
      e.currentTarget.blur()
    }}
    onBlur={e=>{
      const frames=e.currentTarget.valueAsNumber
      if (!disabled && draft!==undefined && !cancel.current && Number.isFinite(frames)) {
        const value=Math.max(minimum,Math.min(maximum,Math.round(frames)))
        if (value!==item.keepFrames) commit(value)
      }
      setDraft(undefined)
    }}/>
}

export function SmartPauseDialog({ clipId, onClose }: { clipId:string; onClose:()=>void }) {
  const [timelineId]=useState(()=>useEditor.getState().project.activeTimelineId)
  const [epoch]=useState(()=>useEditor.getState().projectEpoch)
  const project=useEditor(s=>s.project)
  const projectEpoch=useEditor(s=>s.projectEpoch)
  const timeline=project.timelines.find(t=>t.id===timelineId)
  const clip=timeline?.clips.find(c=>c.id===clipId)
  const asset=clip&&project.assets.find(a=>a.id===clip.assetId)
  const fps=project.fps
  const [opts,setOpts]=useState<SmartPauseOptions>(loadSmartPauseOptions)
  const [result,setResult]=useState<SmartPauseAnalysis>()
  const [items,setItems]=useState<SmartPauseItem[]>([])
  const [filter,setFilter]=useState<Filter>('all')
  const [pending,setPending]=useState<'scan'|'commit'>()
  const [progress,setProgress]=useState('')
  const [stale,setStale]=useState(false)
  const [listening,setListening]=useState('')
  const [notice,setNotice]=useState('')
  const [pinned,setPinned]=useState<number>()
  const [limit,setLimit]=useState(80)
  const sound=useRef(new PauseAudition())
  const abort=useRef<AbortController | undefined>(undefined)
  const turn=useRef(0)
  const closeRef=useRef(onClose)
  closeRef.current=onClose
  const changed=useMemo(()=>epoch!==projectEpoch || !asset || !clip || !!(result?.target&&!samePauseTarget(result.target)),
    [epoch,projectEpoch,asset,clip,result,project])
  const busy=!!pending
  const canScan=!!asset && epoch===projectEpoch && !busy
  const ready=!stale && !changed && !busy && !!result?.ok
  const selected=useMemo(()=>items.filter(i=>i.checked),[items])
  const plan=useMemo(()=>pauseEdits(items,clipId,timelineId),[items,clipId,timelineId,project])
  const totalSec=clip?(clip.outFrame-clip.inFrame)/fps:0
  const matches=(item:SmartPauseItem,f:Filter)=>f==='all'||f===item.kind||(f==='review'&&item.risk==='high')
  const shown=items.filter(i=>matches(i,filter))
  const stop=()=>{
    turn.current++
    sound.current.stop()
    setListening('')
  }
  const cancel=()=>{
    abort.current?.abort()
    abort.current=undefined
    setPending(undefined)
    setProgress('已停止分析，时间线没有改动')
  }
  useEffect(()=>{
    const audio=sound.current
    return ()=>{abort.current?.abort(); turn.current++;audio.dispose()}
  },[])
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(e.key!=='Escape'&&e.key!==' ')return
      if(e.key==='Escape' && (e.target as HTMLElement)?.closest('.sp-listen input[type=number]'))return
      if (e.key===' ' && (e.target as HTMLElement)?.closest('button,input,select')) return
      e.stopPropagation()
      e.preventDefault()
      if (e.key==='Escape' && pending!=='commit') {
        if (listening) stop()
        else if (pending==='scan') cancel()
        else closeRef.current()
      }
    }
    window.addEventListener('keydown',key,true)
    return ()=>window.removeEventListener('keydown',key,true)
  },[pending,listening])
  const change=(patch:Partial<SmartPauseOptions>)=>{
    stop()
    const next=normalizeSmartPauseOptions({...opts,...patch})
    setOpts(next)
    saveSmartPauseOptions(next)
    if(result)setStale(true)
  }
  async function scan() {
    if(!canScan)return
    stop();setNotice('')
    const controller=new AbortController()
    abort.current=controller
    setPending('scan');setProgress('正在读取原声…')
    setItems([]);setResult(undefined);setStale(false);setFilter('all');setLimit(80)
    try{
      const res=await analyzeSmartPauses(clipId,opts,text=>{
        if(!controller.signal.aborted)setProgress(text)
      },timelineId,controller.signal)
      if(controller.signal.aborted)return
      setResult(res);setItems(res.items);setProgress(res.message);setPinned(undefined)
    }catch(error) {
      if(!controller.signal.aborted)setProgress(error instanceof Error?error.message:String(error))
    }finally{
      if(abort.current===controller){setPending(undefined);abort.current=undefined}
    }
  }
  async function commit() {
    if(!ready||!plan.ranges.length)return
    stop();setPending('commit')
    try{
      const r=await applySmartPauses(clipId,items,result?.target)
      useEditor.getState().setStatus(r.message)
      if(r.ok)onClose()
      else setNotice(r.message)
    }catch(error){setNotice(error instanceof Error?error.message:String(error))}
    finally{setPending(undefined)}
  }
  function update(id:number,fn:(item:SmartPauseItem)=>SmartPauseItem){
    stop();setNotice('');setPinned(id)
    setItems(prev=>prev.map(i=>i.id===id?fn(i):i))
  }
  function select(mode:'safe'|'clear'|'reset') {
    stop();setNotice('')
    setItems(prev=>prev.map(i=>{
      if(!matches(i,filter))return i
      if(mode==='reset')return result?.items[i.id-1]??i
      return {...i,checked:mode==='safe' && i.risk!=='high' && i.action!=='keep' && i.endMs>i.startMs}
    }))
  }
  const frameAt=(ms:number)=>clip?clip.startFrame+Math.max(0,Math.round(ms*fps/1000)-clip.inFrame):0
  async function audition(item:SmartPauseItem,after:boolean) {
    if(!asset||!clip||!ready)return
    const id=item.id+(after?'-after':'-before')
    stop();setNotice('');setPinned(item.id)
    if(listening===id)return
    const serial=turn.current
    const from=Math.max(clip.inFrame/fps,item.startMs/1000-1.25)
    const to=Math.min(clip.outFrame/fps,item.endMs/1000+1.25)
    const cuts=after?pauseEdits([{...item,checked:true}],clipId,timelineId).ranges:[]
    if(after&&!cuts.length){setNotice('这处剪切会留下过短片段，已保留原声');return}
    if(!after&&to-from>25)setNotice('这处停顿超过 25 秒，原声试听前 20 秒')
    useEditor.getState().setPlaying(false)
    setListening(id)
    try {
      await sound.current.play({path:asset.path,from,to,cuts},()=>{if(serial===turn.current)setListening('')})
    }catch(error){
      if(serial===turn.current){setListening('');setNotice('试听失败，'+(error instanceof Error?error.message:String(error)))}
    }
  }
  return <div className="music-dialog__backdrop sp-overlay" onPointerDown={e=>{
    if(e.target===e.currentTarget&&!busy)onClose()
  }}>
    <section className="smart-pause-dialog sp-dialog" role="dialog" aria-modal="true" aria-label="AI 剪气口">
      <header className="sp-head">
        <svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M2 9v4m4-9v14m4-11v8m4-12v16m4-10v4"/>
        </svg>
        <strong>AI 剪气口</strong>
        <span className="sp-file" title={asset?.name}>{timeline?.name}　/　{asset?.name}</span>
        <span className="sp-time">{totalSec.toFixed(2)} 秒 · {fps} fps</span>
        <button type="button" className="sp-close" disabled={pending==='commit'} aria-label="关闭" onClick={onClose}>×</button>
      </header>
      <div className="sp-body">
        <fieldset disabled={busy} className="sp-controls">
          <div className="sp-caption"><strong>剪辑节奏</strong><button type="button" onClick={()=>change(DEFAULT_SMART_PAUSE_OPTIONS)}>恢复默认</button></div>
          <div className="sp-paces">
            {paceOptions.map(pace=><button type="button" key={pace.id} aria-pressed={opts.pace===pace.id}
              onClick={()=>change({pace:pace.id,minPauseSec:pace.threshold,residualFrames:pace.residual})}>{pace.label}</button>)}
          </div>
          <label className="sp-field">处理方式
            <select aria-label="处理方式" value={opts.mode} onChange={e=>change({mode:e.target.value as SmartPauseOptions['mode']})}>
              <option value="trim">按断句留帧</option>
              <option value="compress">统一保留时长</option>
            </select>
          </label>
          <Value label="最短停顿" value={opts.minPauseSec} min={.15} max={3} step={.01} unit="秒" onValue={minPauseSec=>change({minPauseSec})}/>
          {opts.mode==='trim'?
            <Value label="句末保留" value={opts.residualFrames} min={1} max={20} step={1} unit="帧" onValue={residualFrames=>change({residualFrames})}/>:
            <Value label="停顿保留" value={opts.compressSec} min={.1} max={1.5} step={.01} unit="秒" onValue={compressSec=>change({compressSec})}/>}
          <Value label="音节保护" value={opts.guardMs} min={20} max={250} step={5} unit="毫秒 / 侧" onValue={guardMs=>change({guardMs})}/>
          <div className="sp-rule"/>
          <div className="sp-caption"><strong>识别选项</strong></div>
          <label className="sp-field">音频来源
            <select value={opts.detect} onChange={e=>change({detect:e.target.value as SmartPauseOptions['detect']})}>
              <option value="waveform">原声波形</option><option value="vocals">分离人声</option>
            </select>
          </label>
          <label className="sp-field">语义判断
            <select value={opts.judge} onChange={e=>change({judge:e.target.value as SmartPauseOptions['judge']})}>
              <option value="ai">AI 辅助</option><option value="rules">本地规则</option>
            </select>
          </label>
          {([['keepExpression','保留强调与转折停顿'],['trimEdges','清理片头和片尾空白'],
            ['fillers','识别语气词'],['retakes','识别重复和口误'],['autoTranscribe','缺少逐字稿时自动转录']] as const).map(([key,label])=>
            <label className="sp-check" key={key}><input type="checkbox" checked={opts[key]} onChange={e=>change({[key]:e.target.checked})}/>{label}</label>)}
        </fieldset>
        <div className="sp-review">
          <div className="sp-caption sp-summary">
            <strong>切点清单</strong>
            {result?.ok&&<small>{result.used.detect==='vocals'?'分离人声':'原声'} · {result.used.judge==='ai'?'AI 辅助':'本地规则'} · 保留 {result.natural??0} 处自然换气</small>}
          </div>
          {!!items.length&&<nav className="sp-filters">
            {(Object.keys(labels) as Filter[]).map(f=><button type="button" key={f} aria-pressed={filter===f}
              onClick={()=>{setFilter(f);setLimit(80)}}>{labels[f]} <span>{items.filter(i=>matches(i,f)).length}</span></button>)}
          </nav>}
          {!!items.length&&<div className="sp-actions">
            <button type="button" disabled={!ready} onClick={()=>select('safe')}>选中低风险项</button>
            <button type="button" disabled={!ready} onClick={()=>select('clear')}>清空当前筛选</button>
            <button type="button" disabled={!ready} onClick={()=>select('reset')}>还原建议</button>
          </div>}
          {(changed||stale||notice||!!items.length&&!!result?.notes.length)&&<div className="sp-message" role="status">
            {changed?'工程、片段或转写已改变，请重新分析':stale?'设置已改变，请重新分析':notice||result?.notes.join(' · ')}
          </div>}
          <div className="smart-pause-list" key={filter}>
            {!items.length?<div className="sp-empty" role="status">
              <svg viewBox="0 0 220 54" width="220" height="54" aria-hidden="true" className={pending?'scanning':''}>
                {[4,8,16,6,25,35,17,9,43,26,12,21,10,5,3,3,3,3,3,3,3,9,26,39,22,42,17,8,18,31,19,9,15,7,4].map((height,i)=>
                  <path key={i} d={'M'+(8+i*6)+' '+(27-height/2)+'v'+height} stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>)}
                <path d="M87 9V45M127 9V45" stroke="var(--accent)" strokeWidth="1.5"/>
              </svg>
              <strong>{pending?'正在分析':result?.ok?'已完成分析':result?'请检查素材':'先听，再剪'}</strong>
              <p>{progress||'分析讲话中的空白和重复，逐处对比原声与剪后效果。应用前不会改动时间线。'}</p>
              {result?.notes.map((note,i)=><small key={i}>{note}</small>)}
              {!busy&&<button className="sp-primary" type="button" disabled={!canScan} onClick={()=>void scan()}>{result?'重新分析':'开始分析'}</button>}
            </div>:!shown.length?<div className="sp-empty">这个分类没有切点</div>:shown.slice(0,limit).map(item=>{
              const playRaw=listening===item.id+'-before',playCut=listening===item.id+'-after'
              const time=frameAt(item.spanMs?.from??item.startMs)
              return <article key={item.id} className={'smart-pause-row sp-item'+(pinned===item.id?' is-pinned':'')+(item.checked?' is-chosen':'')}>
                <div className="sp-marker">
                  <input type="checkbox" aria-label={'选中第 '+item.id+' 处'} disabled={!ready||item.endMs<=item.startMs} checked={item.checked}
                    onChange={e=>{const checked=e.target.checked;update(item.id,i=>({...i,checked}))}}/>
                  <button type="button" className="sp-jump" title="播放头跳到切点前一秒" onClick={()=>{
                    if(!clip || !ready)return
                    stop();setPinned(item.id);useEditor.getState().setPlayhead(Math.max(clip.startFrame,time-Math.round(fps)),timelineId)
                  }}>{formatTimecode(time,fps)}</button>
                  <span>{labels[item.kind]}</span>
                  {item.risk==='high'?<em>需试听</em>:item.action==='keep'?<em>建议保留</em>:null}
                  <span className="sp-delta">{item.checked?'−'+((item.endMs-item.startMs)/1000).toFixed(2)+' 秒':'保留原声'}</span>
                </div>
                <div className="sp-words">{item.before||'片头'} <mark>{item.text||'…'}</mark> {item.after||'片尾'}</div>
                <small>{item.reason}</small>
                <div className="sp-listen">
                  <Wave item={item}/>
                  {item.originalFrames!==undefined && <label>留
                    <KeepFrames item={item} disabled={!ready} commit={value=>update(item.id,i=>adjustPause(i,value,fps))}/> 帧
                  </label>}
                  <button type="button" disabled={!ready} aria-pressed={playRaw} onClick={()=>void audition(item,false)}>{playRaw?'■ 停止':'▷ 原声'}</button>
                  <button type="button" disabled={!ready||item.endMs<=item.startMs} aria-pressed={playCut} onClick={()=>void audition(item,true)}>{playCut?'■ 停止':'▷ 剪后'}</button>
                </div>
              </article>
            })}
            {shown.length>limit && <button type="button" onClick={()=>setLimit(n=>n+80)}>继续显示 {Math.min(80,shown.length-limit)} 处</button>}
          </div>
        </div>
      </div>
      <footer className="sp-footer">
        {pending==='scan'?<button type="button" onClick={cancel}>停止分析</button>:
          <button type="button" disabled={!canScan} onClick={()=>void scan()}>{result?'重新分析':'分析片段'}</button>}
        <div className="sp-impact" aria-live="polite">
          <strong>{selected.length} 处已选 · 缩短 {plan.savedSec.toFixed(2)} 秒</strong>
          <small>剪后 {Math.max(0,totalSec-plan.savedSec).toFixed(2)} 秒 · 同步关联音画 · 可一步撤销</small>
        </div>
        <button type="button" disabled={!ready||!plan.ranges.length} onClick={()=>void commit()} className="sp-primary">应用剪切{plan.ranges.length?' ('+plan.ranges.length+')':''}</button>
      </footer>
    </section>
  </div>
}
