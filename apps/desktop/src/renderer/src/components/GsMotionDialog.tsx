import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import type { GsInfo, GsLoaded } from '@kb/project-schema'
import { useEditor } from '../store'
import { applyGs } from '../lib/gsTools'
import { gsSources } from '../lib/gsPlan'
import { hasGsProgress } from '../lib/gsDecoration'
import './gsMotion.css'

export function GsMotionDialog({ initial, onClose }: { initial: string[]; onClose: () => void }) {
  const project = useEditor(s => s.project)
  const selected = useEditor(s => s.selectedClipId)
  const sources = useMemo(() => gsSources(project), [project])
  const [source, setSource] = useState(sources.find(s => s.id === selected)?.id ?? sources[0]?.id ?? '')
  const [items, setItems] = useState<GsInfo[]>([])
  const [pack, setPack] = useState<GsLoaded>()
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [progress,setProgress]=useState('')
  const [slots,setSlots]=useState<Record<string,string>>({})
  useEffect(()=>busy?window.desktop.onMattingProgress(p=>setProgress(p.message)):undefined,[busy])
  const [accent, setAccent] = useState('#52eeef')
  const [interval, setIntervalSec] = useState(0)
  const [captions, setCaptions] = useState(false)
  const [sounds, setSounds] = useState(true)
  const [includeProgress,setIncludeProgress]=useState(false)
  const [animation,setAnimation]=useState(false)
  const [plan, setPlan] = useState<Awaited<ReturnType<typeof applyGs>>>()
  const [remove, setRemove] = useState(false)
  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setProgress('')
    setNote('')
    setRemove(false)
    try { await fn() } catch (e) { setNote(e instanceof Error ? e.message : String(e)) }
    finally { setBusy(false) }
  }
  const choose = async (key?: string) => {
    setSlots({})
    setPack(undefined)
    if (!key) return
    const gs = await window.desktop.gsLoad(key, true)
    setPack(gs)
    setAccent(gs.data.theme.accent)
    setIntervalSec(gs.data.rules.interval)
    setCaptions(gs.data.theme.captions.enabled)
    setSounds(true)
    setIncludeProgress(false)
    setAnimation(false)
  }
  const refresh = async (paths: string[] = []) => {
    let key = ''
    const messages: string[] = []
    for (const path of paths) {
      try {
        const info = await window.desktop.gsInstall(path)
        key = info.key
        messages.push('已导入 ' + info.manifest.name)
      } catch (e) { messages.push(String(e)) }
    }
    const list = await window.desktop.gsList()
    setItems(list.items)
    await choose(key || list.items[0]?.key)
    setNote([...messages, ...list.errors].join(' · '))
  }
  useEffect(() => { void run(() => refresh(initial)) }, [initial])
  useEffect(() => { setPlan(undefined) }, [pack, project, source, accent, interval, captions, sounds, includeProgress, animation])
  const apply = (dryRun: boolean) => run(async () => {
    const report = await applyGs({ key: pack!.key, sourceClipId: source, dryRun, accent, interval, captions, sounds,includeProgress,
      mode:animation?'animation':'auto',
      slots:Object.entries(slots).filter(([,asset])=>!!asset).map(([slot,asset])=>({slot,asset})),
      replace: !dryRun && !!plan?.existing },setProgress)
    if (dryRun) {
      setPlan(report)
      if (report.locked) setNote('已有编排位于锁定轨道，请先解锁。')
      else if (!report.shots.length) setNote('未命中可用的镜头，请检查规则或更换口播。')
      else if (report.existing) setNote('重新编排将替换先前生成的 ' + report.existing + ' 个片段，包括手动调整。')
      else if (report.otherCaptions) setNote('保留已有字幕，不重复生成。')
    } else onClose()
  })
  return createPortal(<div className="music-dialog__backdrop" onPointerDown={e => { if (!busy && e.target === e.currentTarget) onClose() }}>
    <section className="music-dialog gs-dialog" role="dialog" aria-modal="true" aria-label="AI 剪辑风格"
      onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape' && !busy) onClose() }}>
      <header className="music-dialog__head"><strong>AI 剪辑风格　·　GSmotion</strong>
        <span className="win-head-tools">
          <button className="btn btn--primary" disabled={busy} onClick={() => void run(async () => {
            const path = await window.desktop.gsPick()
            if (path) await refresh([path])
          })}>导入 .GSmotion</button>
          <button className="btn" disabled={busy} onClick={onClose}>关闭</button>
        </span>
      </header>
      <div className="gs-main">
        <nav>{items.map(p => <button key={p.key} disabled={busy} title={p.key}
          aria-pressed={p.key === pack?.key} onClick={() => void run(() => choose(p.key))}>
          {p.manifest.name}<small>v{p.manifest.version}　{p.manifest.author}</small>
        </button>)}{!items.length && <p>尚未导入风格</p>}</nav>
        {!pack ? <p>导入风格包，或将文件拖到素材库。已有工程会保留应用过的动画。</p> :
          <article>
            <strong>{pack.manifest.name}</strong>
            <p>{pack.manifest.description}</p>
            {pack.program&&<p>独立风格包 · GSmotion 2.0　包含 {pack.manifest.entry.program?.length} 个受限编排模块</p>}
            {pack.data.rules.director?.atelier&&<p>预演时用本机对话模型构思动作，用 FLUX.2 klein 4B 绘制新图形。首次绘图需要加载模型。应用时复用预演结果。</p>}
            {pack.video ? <video controls muted playsInline src={pack.video} poster={pack.cover} preload="metadata" /> : <p>此包未附预览视频</p>}
            <p>{pack.manifest.aspectRatios.join('　')}　·　{pack.data.scenes.length} 个场景　·　{pack.data.rules.rules.length} 条规则</p>
            <fieldset disabled={busy}>
              <label>编排依据<select value={source} onChange={e => setSource(e.target.value)}>
                {!sources.length && <option value="">请先转录时间线口播或添加字幕</option>}
                {sources.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select></label>
              <div className="gs-options">
                {JSON.stringify(pack.data).includes('$accent') && <label>主色<input type="color" value={accent} onChange={e => setAccent(e.target.value)}/></label>}
                {pack.data.rules.director?<label><input type="checkbox" checked={animation} onChange={e=>setAnimation(e.target.checked)}/>全演示动画（仅保留原声）</label>:
                <label>间隔 <input type="number" min={0} max={60} step={0.05} value={interval} onChange={e => setIntervalSec(Number(e.target.value))}/> 秒</label>}
                {source !== 'captions' && <label><input type="checkbox" checked={captions} onChange={e => setCaptions(e.target.checked)}/>生成字幕</label>}
                {pack.data.scenes.some(s => s.sounds?.length||s.stage?.events.some(e=>e.sound)) && <label><input type="checkbox" checked={sounds} onChange={e => setSounds(e.target.checked)}/>音效</label>}
                {hasGsProgress(pack.data)&&<label><input type="checkbox" checked={includeProgress} onChange={e=>setIncludeProgress(e.target.checked)}/>本次加入进度条</label>}
              </div>
              {plan && <div className="gs-shots">
                <b>{plan.shots.length} 个镜头　·　新增 {plan.captions} 条字幕</b>
                {plan.model&&<div>{plan.warning||'本机 AI · '+plan.model}</div>}
                {plan.drawings&&<div>本次新绘　{plan.drawings.filter(a=>a.origin==='generated').map(a=>a.name).join('、')||'无'}</div>}
                {plan.spatial.some(s=>s.subject==='cutout') && <div>将按镜头抠像，使用原视频重新取景。请保持工程不变，等待分析完成。</div>}
                {plan.spatial.some(s=>s.needsHand) && <div>需要在 AI 编排中指定手部参考框。</div>}
                {[...new Set(plan.spatial.flatMap(s=>s.slots))].filter(k=>k!=='presenter'||!pack.data.rules.director).map(slot=><label key={slot}>素材 · {slot}
                  <select value={slots[slot]??''} onChange={e=>setSlots({...slots,[slot]:e.target.value})}>
                    <option value="">选择工程素材</option>
                    {project.assets.filter(a=>a.kind==='video'||a.kind==='image').map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
                  </select></label>)}
                {plan.shots.map(s => <div key={s.start}>{(s.start/plan.fps).toFixed(2)}s　{pack.data.scenes.find(v => v.id === s.scene)?.name}　{s.focus}</div>)}
              </div>}
            </fieldset>
          </article>}
      </div>
      <div className="gs-note" role="status">{busy ? progress||'处理中…' : note}</div>
      {pack && <footer>
        <button className="btn" disabled={busy} onClick={() => void run(async () => {
          if (await window.desktop.gsExport(pack.key)) setNote('已导出原始风格包')
        })}>导出</button>
        <button className="btn" disabled={busy} onClick={() => {
          if (!remove) { setRemove(true); setNote('仅从风格库移除此版本，保留已生成的工程片段。'); return }
          void run(async () => { await window.desktop.gsRemove(pack.key); await refresh() })
        }}>{remove ? '确认移除' : '移除'}</button>
        <button className="btn" style={{ marginLeft: 'auto' }} disabled={busy || !source} onClick={() => void apply(true)}>预演编排</button>
        <button className="btn btn--primary" disabled={busy || !plan?.shots.length || plan.locked || plan.spatial.some(s=>s.needsHand||s.missing.some(k=>!slots[k]))} onClick={() => void apply(false)}>
          {plan?.existing ? '替换上次编排' : '应用到时间线'}
        </button>
      </footer>}
    </section>
  </div>, document.body)
}
