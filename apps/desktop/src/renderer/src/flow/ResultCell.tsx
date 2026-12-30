import { useEffect, useRef, useState, type ReactElement } from 'react'
import { Icon } from './FlowIcon'

export type Playback = { name: string; path: string; id: string }

export function ResultCell({ result, open, pending, article }: {
  result?: Playback
  open: (result: Playback, fullscreen: boolean) => void
  pending: string
  article?: boolean
}): ReactElement {
  const box = useRef<HTMLDivElement>(null)
  const [visible,setVisible] = useState(false)
  const [ready,setReady] = useState('')
  const [error,setError] = useState(false)
  useEffect(() => {
    setError(false)
    const el = box.current
    if (!result || !el) return
    let open = true
    // A persisted batch can be reopened after the process-local media grants expired.
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting)
      if (!entry.isIntersecting) return
      void window.desktop.grantMediaFiles([result.path]).then(n => {
        if (open && n) setReady(result.path)
        else if (open) setError(true)
      }).catch(()=>{if(open)setError(true)})
    })
    observer.observe(el)
    return () => {open=false;observer.disconnect()}
  }, [result?.path])
  return <div className={'wf-result' + (result ? ' ready' : '')} ref={box} title={result?.path || pending}>
    {result && visible && ready===result.path && !error && (
      <video key={result.path} src={window.desktop.toMediaUrl(result.path)} preload="metadata" muted playsInline
        onLoadedMetadata={e=>{ const el=e.currentTarget; if (el.duration>0) el.currentTime=Math.min(.12,el.duration/3) }}
        onError={()=>setError(true)} />
    )}
    <button type="button" disabled={!result} className="wf-play" onClick={() => result && open(result,false)}
      aria-label={result ? '预览 ' + result.name : pending}>
      <Icon name={article ? 'article' : 'preview'} size={19}/>
      <span>{article ? pending : result ? (error ? '检查文件' : '成片预览') : '成片预览'}</span>
      {!result && !article && <small>{pending}</small>}
    </button>
    {result && <button type="button" title="全屏预览" aria-label={'全屏预览 '+result.name}
      className="wf-enlarge" onClick={()=>open(result,true)}><Icon name="expand" size={16}/></button>}
  </div>
}

export function Player({ item, close }: { item: Playback; close: () => void }): ReactElement {
  const box = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const [error,setError] = useState('')
  const [fullscreen,setFullscreen] = useState(false)
  useEffect(() => {
    const el = video.current
    const changed = () => setFullscreen(Boolean(document.fullscreenElement))
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) close()
      if (e.code === 'Space' && e.target === document.body && el) {
        e.preventDefault()
        if (el.paused) void el.play().catch(()=>undefined)
        else el.pause()
      }
    }
    changed()
    document.addEventListener('fullscreenchange',changed)
    document.addEventListener('keydown',down)
    return () => {
      document.removeEventListener('fullscreenchange',changed)
      document.removeEventListener('keydown',down)
      if (el) { el.pause(); el.removeAttribute('src'); el.load() }
    }
  }, [item.path,close])
  const expand = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(()=>undefined)
    else void box.current?.requestFullscreen().catch(()=>setError('全屏不可用，可使用下方播放器控件'))
  }
  return <div className="wf-overlay player" onMouseDown={e=>{if(e.target===e.currentTarget) close()}}>
    <div className="wf-player" ref={box} role="dialog" aria-modal="true" aria-label="成片预览">
      <header><Icon name="film" size={19}/><strong>{item.name}</strong>
        <button type="button" onClick={expand}><Icon name="expand"/>{fullscreen?'退出全屏':'全屏预览'}</button>
        <button type="button" title="关闭预览" onClick={close}><Icon name="cancel" size={19}/></button>
      </header>
      <video key={item.path} ref={video} src={window.desktop.toMediaUrl(item.path)}
        autoPlay controls playsInline onDoubleClick={e=>{e.preventDefault();expand()}}
        onError={()=>setError('无法播放，请检查文件是否仍在原位置，或重新导出这条工作流。')} />
      <footer>{error && <strong>{error}</strong>}<span title={item.path}>{item.path}</span></footer>
    </div>
  </div>
}
