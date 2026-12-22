import { useEffect, useRef, useState } from 'react'
import { getTimeline } from '@kb/project-schema'
import type { Source, Tone } from '../../../shared/explainerAudio'
import type { VoiceTiming } from '../../../shared/voiceTiming'
import { useEditor } from '../store'
import { applySound, soundPlan, type Choice, type SoundPlan } from '../lib/explainerAudioTool'
import { sfxById } from '../lib/sfxCatalog'
import { encodeWav, renderPreset } from '../lib/sfx/engine'
import './explainerSound.css'

type Props = {
  text:string
  take?: {assetId:string;timing:VoiceTiming}
  onVoice:(code:string,speed:number)=>void
}
const stamp=(s:number)=>Math.floor(s/60)+':'+(s%60).toFixed(2).padStart(5,'0')
export function ExplainerSound({text,take,onVoice}:Props) {
  const [source,setSource]=useState<Source>('mixed')
  const [tone,setTone]=useState<Tone>('natural')
  const [origin,setOrigin]=useState('timeline')
  const [music,setMusic]=useState(12)
  const [sfx,setSfx]=useState(29)
  const [plan,setPlan]=useState<SoundPlan>()
  const [picks,setPicks]=useState(new Map<string,string>())
  const [busy,setBusy]=useState(false)
  const [note,setNote]=useState('')
  const [playing,setPlaying]=useState('')
  const audio=useRef<HTMLAudioElement | null>(null)
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined)
  const stop=()=>{
    clearTimeout(timer.current)
    const a=audio.current
    if(a){a.pause();if(a.src.startsWith('blob:'))URL.revokeObjectURL(a.src)}
    audio.current=null;setPlaying('')
  }
  useEffect(()=>()=>stop(),[])
  const reset=()=>{stop();setPlan(undefined);setNote('')}
  const audition=async (pick:Choice,len:number)=>{
    stop()
    if(pick.id===playing)return
    try{
      let src=pick.path?window.desktop.toMediaUrl(pick.path):''
      if(pick.synth){
        const preset=sfxById(pick.id)?.preset
        if(!preset)return
        const buf=renderPreset(preset)
        const wav=encodeWav(buf.l,buf.r,buf.sampleRate)
        src=URL.createObjectURL(new Blob([new Uint8Array(wav)],{type:'audio/wav'}))
      }
      if(!src)return
      const a=new Audio(src);audio.current=a;a.volume=.5;setPlaying(pick.id)
      const done=()=>{if(audio.current===a)stop()}
      a.onended=done
      await a.play()
      if(audio.current===a)timer.current=setTimeout(done,len*1000)
    }catch(e){if(!(e instanceof DOMException&&e.name==='AbortError')){stop();setNote('试听失败，请检查素材文件。')}}
  }
  const scan=async()=>{
    reset();setBusy(true)
    try{
      const options: Record<string,unknown>={source,tone,musicVolume:music/100,sfxVolume:sfx/100}
      if(source==='script'){
        if(!text.trim())throw Error('先在「文本」页输入讲解词。')
        options.script=text.replace(/^\s*\[[^\]]+\]\s*/gm,'')
      }else if(origin==='voice'&&take){
        const {project}=useEditor.getState()
        const clips=getTimeline(project).clips.filter(c=>c.assetId===take.assetId)
        if(clips.length!==1||clips[0].inFrame!==0||(clips[0].audio?.speed??1)!==1||
          Math.abs(clips[0].outFrame/project.fps-take.timing.durationMs/1000)>.1)throw Error('配音已剪开、变速或移除，请按时间线字幕分析。')
        const off=clips[0].startFrame/project.fps
        options.cues=take.timing.takes.map(t=>({text:t.text,start:off+t.speechStartMs/1000,end:off+t.speechEndMs/1000}))
      }
      const p=await soundPlan(options)
      setPlan(p)
      setPicks(new Map(p.rows.filter(r=>!r.skip&&r.choices.length).map(r=>[r.key,r.choices[0].id])))
    }catch(e){setNote(e instanceof Error?e.message:String(e))}finally{setBusy(false)}
  }
  const apply=async()=>{
    if (!plan||busy) return
    stop();setBusy(true);setNote('正在分轨放置…')
    try{
      const {runAgentTool}=await import('../lib/agentTools')
      const result=await applySound(plan,picks,runAgentTool)
      setNote(result.message);setPicks(new Map())
    }catch(e){setNote(e instanceof Error?e.message:String(e))}finally{setBusy(false)}
  }
  const preview=(v:Choice,duration:number)=>v.path||v.synth?
    <button type="button" onClick={()=>void audition(v,duration)}>{playing===v.id?'停止':'试听'}</button>:null
  return <section className="ex-sound">
    <fieldset disabled={busy}>
      <div className="ex-grid">
        <label>音源<select value={source} onChange={e=>{reset();setSource(e.target.value as Source)}}>
          <option value="mixed">成品或不确定 · 保护原声</option><option value="dry">纯人声 · 配乐和音效</option><option value="script">文稿 · 试选音色</option>
        </select></label>
        <label>语气<select value={tone} onChange={e=>{reset();setTone(e.target.value as Tone)}}>
          <option value="natural">自然讲解</option><option value="serious">沉稳纪实</option><option value="playful">轻松互动</option>
        </select></label>
      </div>
      {source!=='script'&&take&&<label>时间依据<select value={origin} onChange={e=>{reset();setOrigin(e.target.value)}}>
        <option value="timeline">时间线字幕</option><option value="voice">本次按时间配音的实测句界</option>
      </select></label>}
      {source==='mixed'?<p>原片已经有音乐、拟音，或尚未核听时，保留原混音。确认是纯人声后再切换音源。</p>:
        source==='script'?<p>使用「文本」页讲解词试选。时间仅供参考，配好人声后用实测句界或字幕排声音。</p>:
        <div className="ex-grid">
          <label>配乐 {music}%<input type="range" min="0" max="50" value={music} onChange={e=>{reset();setMusic(+e.target.value)}}/></label>
          <label>音效 {sfx}%<input type="range" min="0" max="80" value={sfx} onChange={e=>{reset();setSfx(+e.target.value)}}/></label>
        </div>}
      <div className="ex-actions">
        <button type="button" className="ex-main" onClick={()=>void scan()}>分析讲解</button>
        {source==='dry'&&plan&&<button type="button" disabled={!picks.size} onClick={()=>void apply()}>分轨添加 {picks.size} 段</button>}
      </div>
      {note&&<p role="status">{note}</p>}
      {plan&&<>
        <div className="ex-head">{plan.count} 句 · {stamp(plan.start)} – {stamp(plan.end)}</div>
        {plan.source!=='mixed'&&<>
          <p>{plan.direction} 建议语速 {plan.speed}×，提问后停 {plan.pause} 秒。选音色后可在音色页调整、合成。</p>
          {plan.voices.slice(0,3).map(v=><div className="ex-one" key={v.id}><span title={v.id}>{v.name}</span>{preview(v,6)}
            <button type="button" onClick={()=>onVoice(v.id,plan.speed)}>选用音色</button></div>)}
          <div className="ex-head">配乐与音效 · {plan.rows.length} 处</div>
          <p>点名称可换候选，选「留空」可跳过。试听时播放素材原声，添加时会压低过响的片段。分轨添加可一次撤销。</p>
        </>}
        {plan.rows.map(r=>{
          const value=picks.get(r.key)??''
          const picked=r.choices.find(c=>c.id===value)
          return <div className="ex-point" key={r.key}>
            <div className="ex-meta"><time>{stamp(r.start)} – {stamp(r.end)}</time><b>{r.type==='music'?'配乐 · ':r.type==='sfx'?'音效 · ':''}{r.label}</b></div>
            <p>{r.reason}{r.skip?' · '+r.skip:''}</p>
            {!r.skip&&r.choices.length>0&&<div className="ex-one">
              <select aria-label={r.label} title={picked?.name} value={value} onChange={e=>{stop();const m=new Map(picks);if(e.target.value)m.set(r.key,e.target.value);else m.delete(r.key);setPicks(m)}}>
                <option value="">留空</option>{r.choices.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}
              </select>{picked&&preview(picked,r.type==='music'?9:Math.max(.6,r.end-r.start))}
            </div>}
            {picked?.db!==undefined&&<small>实测 {picked.db} dBFS RMS · 起音 {Math.round((picked.onset??0)*1000)} 毫秒</small>}
          </div>
        })}
      </>}
    </fieldset>
  </section>
}
