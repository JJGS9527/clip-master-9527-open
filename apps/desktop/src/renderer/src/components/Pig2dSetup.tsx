import { useEffect, useMemo, useState } from 'react'
import { pigMotions, pigScenes, type PigRequest } from '../../../shared/pig2d'
import { presenterPlan, roles, type PresenterFormat } from '../../../shared/presenter'
import { runPig2d } from '../lib/pig2d'
import { presenterCatalog, showcaseScript } from '../lib/presenterCatalog'

const demo = [
  '晚了？|猪大山来了！这三个字，怎么晚了一步？',
  '只动字幕|把字幕往前挪，其他画面都不动。', '时间线|先看屏幕上这条蓝色的字幕。',
  '哪一帧|锅盖抬起的时候，字幕在哪儿？','对齐|把字幕开头拖到开盖的那一帧。',
  '前后对照|看同一帧，只有字幕变了。','看成品|','开饭喽|这回对上了，开饭喽！'
].join('\n')
export function parseBoard(input: string, format: PresenterFormat, showcase: boolean) {
  const source = input.trim()
  if (source.startsWith('{')) return presenterPlan({ ...JSON.parse(source), format })
  const lines = source.split(/\r?\n/).map(line=>line.trim()).filter(Boolean)
  const shots = lines.map((line,i)=>{
    const parts = /^(?:\[(\d+(?:\.\d+)?)\]\s*)?(?:([^|]*)\|)?(.*)$/.exec(line)!
    const raw = (parts[2] ?? '').trim()
    const example = showcase && /^案例[:：]/.test(raw)
    const keyword = example ? raw.slice(3).trim() : raw
    const role = !i ? 'hook' : i===lines.length-1?'outro': i===1?'promise':example?(keyword.includes('对照')?'compare':'step'):'proof'
    return { ...(parts[1] ? { frames: Math.round(Number(parts[1])*24) } : {}), keyword, script: parts[3],
      ...(showcase ? {role, example, feature: i>2 && i<lines.length-1 && !example ? keyword : '',
        view: !parts[3] ? 'clear' : i>2 && i%3===0 ? 'walk' : 'front'} : {}) }
  })
  return presenterPlan({ purpose:showcase?'showcase':'tutorial', format, shots })
}

export function Pig2dSetup() {
  const [story, setStory] = useState(true)
  const [format, setFormat] = useState<PresenterFormat>('orange43')
  const [showcase,setShowcase] = useState(true)
  const [drafts,setDrafts] = useState(()=>({ tutorial: demo, showcase: showcaseScript() }))
  const key = showcase?'showcase':'tutorial'
  const script = drafts[key]
  const catalog = useMemo(presenterCatalog,[])
  const [motion, setMotion] = useState<PigRequest['motion']>('TALK')
  const [background, setBackground] = useState<PigRequest['background']>('PAPER')
  const [speed, setSpeed] = useState(1)
  const [voice, setVoice] = useState('')
  const [strength, setStrength] = useState(1)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [path, setPath] = useState('正在查找 Blender…')
  const parsed = useMemo(()=>{
    if (!story) return {}
    try { return {plan:parseBoard(script,format,showcase)} }
    catch (err) { return {error:err instanceof SyntaxError ? '请检查粘贴的分镜 JSON' : String(err).replace(/^Error: /,'')} }
  },[story,format,script,showcase])
  const plan=parsed.plan
  useEffect(() => {
    void window.desktop.scene3dBlenderStatus().then(s => setPath(s.message)).catch(() => setPath('请指定 Blender 程序'))
  }, [])
  const run = async (action: PigRequest['action'] | 'select' | 'voice') => {
    setBusy(true)
    setNote(action === 'render' ? '正在渲染，完成后会导入当前素材库…' : '正在准备…')
    try {
      if (action === 'voice') {
        const file = await window.desktop.pickPath({ type: 'file', title: '选择一条清晰的人声', filters: [{ name: '配音', extensions: ['wav', 'mp3', 'flac', 'm4a', 'ogg'] }] })
        if (file) setVoice(file)
        setNote('')
      } else if (action === 'select') {
        const exe = await window.desktop.pickPath({ type: 'file', title: '指定 Blender 5.3 或更高版本', filters: [{ name: 'Blender', extensions: ['exe'] }] })
        if (exe) setPath((await window.desktop.scene3dSetBlenderPath(exe)).message)
        setNote('')
      } else {
        const result = await runPig2d({ action, motion, background, speed, voicePath: voice || undefined, strength, story: plan })
        setNote(result.message)
      }
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  const row = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 8 } as const
  const blocked = busy || (story && !plan)
  const alpha = story ? format==='alpha' : background==='ALPHA'
  return <div style={{ overflowWrap: 'anywhere' }}>
    <div style={row}>
      <label>制作 <select className="btn" disabled={busy} value={story?'story':'clip'}
        onChange={e=>{setStory(e.target.value==='story');setNote('')}}>
        <option value="story">讲解片 · 双机位分镜</option><option value="clip">单段动作</option>
      </select></label>
      {story ? <label>画面 <select className="btn" value={format} disabled={busy} onChange={e=>setFormat(e.target.value as PresenterFormat)}>
        <option value="orange43">橙底 4:3</option><option value="orange169">橙底 16:9</option><option value="alpha">透明方形</option>
      </select></label> : <>
        <label>动作 <select className="btn" disabled={busy} value={motion} onChange={e => setMotion(e.target.value as PigRequest['motion'])}>
          {Object.entries(pigMotions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <label>画面 <select className="btn" disabled={busy} value={background} onChange={e => setBackground(e.target.value as PigRequest['background'])}>
          {Object.entries(pigScenes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
      </>}
      <label>步速 <select className="btn" disabled={busy} value={speed} onChange={e => setSpeed(Number(e.target.value))}>
        {[0.5,0.75,1,1.25,1.5,2].map(k => <option key={k} value={k}>{k}×</option>)}
      </select></label>
    </div>
    {story && <>
      <div style={row}>
        <label>脚本 <select className="btn" value={key} disabled={busy} onChange={e=>{setShowcase(e.target.value==='showcase');setNote('')}}>
          <option value="showcase">功能介绍</option><option value="tutorial">操作教程</option>
        </select></label>
        {showcase && <span className="hint">用「案例：」标注案例镜头，例如「[3] 案例：调字幕|字幕提前十八帧。」</span>}
      </div>
      <p className="hint">每行一镜，可写「[5.75] 关键词|台词」指定秒数，也可粘贴完整分镜 JSON。实录和字幕在时间线上单独叠加。</p>
      {plan?.purpose==='showcase' && <p className="hint">
        {plan.coverage.features.length} 个功能 · 案例 {(plan.coverage.exampleFrames/24).toFixed(2)} 秒（{plan.coverage.examplePercent}%）
        {plan.coverage.exampleFrames*10>plan.frames && <strong>　超过 10%，可缩为一次操作和一次对照</strong>}
        <br/>内置目录　效果 {catalog.effects} · 动效 {catalog.motions}（面板 {catalog.inMotionPanel}）
        · 贴纸 {catalog.stickers} · 转场 {catalog.transitions} · 封面预设 {catalog.coverPresets} · 剪辑风格 {catalog.skillGroups.style} 组
      </p>}
      <textarea style={{width:'100%',minHeight:105,boxSizing:'border-box',background:'var(--bg)',color:'var(--text)',border:'1px solid var(--border)',borderRadius:6,padding:8,resize:'vertical'}}
        aria-label="讲解片台词与分镜" value={script} disabled={busy} rows={5}
        onKeyDown={e=>e.stopPropagation()} onChange={e=>{setDrafts({...drafts,[key]:e.target.value});setNote('')}} />
      {plan ? <details>
        <summary style={{cursor:'pointer'}}>{plan.shots.length} 镜 · {(plan.frames/24).toFixed(2)} 秒 · 展开检查节奏和实录</summary>
        <div style={{maxHeight:180,overflow:'auto'}}>{plan.shots.map((s,i)=><div key={i}>
          {i+1}　{(s.start/24).toFixed(2)} 秒　{roles[s.role]}　{s.title}　{s.unitsPerSec} 字/秒
        </div>)}{plan.checks.map((s,i)=><p className="hint" key={i}>{s}</p>)}</div>
      </details> : <p role="alert">{parsed.error}</p>}
    </>}
    <div style={row}>
      <button type="button" className="btn" disabled={busy} onClick={() => void run('voice')}>{voice ? '更换配音' : '选择配音驱动口型'}</button>
      {voice && <>
        <span title={voice}>{voice.split(/[\\/]/).pop()}</span>
        <label>开口 {strength.toFixed(2)} <input type="range" min="0.15" max="2" step="0.05" value={strength} disabled={busy} onChange={e => setStrength(Number(e.target.value))} /></label>
        <button type="button" className="btn" disabled={busy} onClick={() => {setVoice('');setNote('')}}>移除配音</button>
      </>}
    </div>
    <div style={row}>
      {story && <button className="btn" type="button" disabled={blocked} onClick={()=>void run('plan')}>{voice?'保存分镜并检查人声':'保存分镜'}</button>}
      <button type="button" className="btn" disabled={blocked} onClick={() => void run('open')}>新建并打开工程</button>
      <button type="button" className="btn" disabled={blocked} onClick={() => void run('render')}>渲染并导入 {alpha ? 'MOV' : 'MP4'}</button>
      <button type="button" className="btn" disabled={busy} onClick={() => void run('addon')}>定位插件包</button>
      <button type="button" className="btn" disabled={busy} onClick={() => void run('select')}>指定 Blender…</button>
    </div>
    <p className="hint">{path}</p>
    <p className="hint" role="status" style={{userSelect:'text'}}>{note || '使用同一条参考音。先核对每镜时长和配音，再做口型。每次生成独立工程。'}</p>
  </div>
}
