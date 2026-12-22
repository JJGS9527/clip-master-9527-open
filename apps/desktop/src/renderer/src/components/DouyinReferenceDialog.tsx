import { useEffect, useRef, useState } from 'react'
import { DOUYIN_VERSIONS, douyinLinks, douyinProfileLinks, type DouyinDownloadMode, type DouyinDownloadProgress, type DouyinReference } from '../../../shared/douyinDownload'
import { DouyinBatch } from './DouyinBatch'
import { useAgent } from '../store/agentStore'
import './DouyinReferenceDialog.css'

type SavedReference = DouyinReference & { duration?: number; width?: number; height?: number }
const size = (bytes: number) => (bytes / 1048576).toFixed(1) + ' MiB'
const clock = (seconds: number) => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
const describe = (e: unknown) => e instanceof Error ? e.message : String(e)

export function DouyinReferenceDialog({ open, onClose, onLearn }: { open: boolean; onClose: () => void; onLearn: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const [text, setText] = useState('')
  const [directory, setDirectory] = useState('')
  const [progress, setProgress] = useState<DouyinDownloadProgress | null>(null)
  const [saved, setSaved] = useState<SavedReference | null>(null)
  const [recent, setRecent] = useState<DouyinReference[]>([])
  const [error, setError] = useState('')
  const [canceling, setCanceling] = useState(false)
  const [batch, setBatch] = useState(false)
  const [batchBusy, setBatchBusy] = useState(false)
  const [initialProfile, setInitialProfile] = useState('')
  const busy = !!progress
  const links = douyinLinks(text)

  useEffect(() => {
    if (!open) return
    const el = dialog.current
    el?.showModal()
    input.current?.focus()
    let alive = true
    void window.desktop.douyinReferenceDir().then((path) => {
      if (alive) setDirectory(path)
    }).catch((e) => { if (alive) setError(describe(e)) })
    return () => {
      alive = false
      el?.close()
    }
  }, [open])

  useEffect(() => {
    if (!batch && open) return window.desktop.onDouyinDownload(setProgress)
  }, [open, batch])

  useEffect(() => {
    if (!open || saved || !directory || batch) return
    let alive = true
    setRecent([])
    void window.desktop.recentDouyinReferences().then((items) => {
      if (alive) setRecent(items)
    }).catch((e) => { if (alive) setError(describe(e)) })
    return () => { alive = false }
  }, [open, directory, saved?.path, batch])

  const pickDirectory = async () => {
    setError('')
    try {
      setDirectory(await window.desktop.douyinReferenceDir(true))
    } catch (e) {
      setError(describe(e))
    }
  }

  const download = async (mode: DouyinDownloadMode) => {
    if (busy || !directory || !links.length) return
    setError('')
    setCanceling(false)
    setProgress({ stage: 'resolve' })
    try {
      const result = await window.desktop.douyinDownload({ links, directory, mode })
      if (result.ok) {
        setSaved(result)
        setText('')
      } else if (!result.canceled) setError(result.message)
    } catch (e) {
      setError(describe(e))
    } finally {
      setProgress(null)
      setCanceling(false)
    }
  }

  const cancel = () => {
    setCanceling(true)
    void window.desktop.cancelDouyinDownload().catch((e) => {
      setError(describe(e))
      setCanceling(false)
    })
  }

  const learn = (file: SavedReference) => {
    const agent = useAgent.getState()
    if (agent.run.running) return setError('对话正在运行，请等本轮结束再添加参考片')
    const attached = agent.attachDraftFile({ path: file.path, name: file.path.split(/[\\/]/).pop()!, kind: 'video' })
    if (!attached.ok) return setError(attached.message)
    agent.setChatMode('learn')
    onClose()
    onLearn()
  }

  if (!open && !batch) return null
  const invalid = !!text.trim() && (!links.length || links.length > 4)
  const status = canceling ? '正在取消…' : progress?.stage === 'verify' ? '正在核对视频轨道和时长…'
    : progress?.stage === 'repair' ? '正在局部修复固定角标，保留原声…'
    : progress?.stage === 'scan' ? '正在检查固定抖音角标…' +
      ((progress.candidates ?? 0) > 1 ? '（' + progress.candidate + '/' + progress.candidates + '）' : '')
    : progress?.stage === 'download' ? '正在下载' : '正在解析分享链接…'
  const fraction = progress?.total ? (progress.bytes ?? 0) / progress.total : progress?.fraction
  return (
    <dialog ref={dialog} aria-labelledby="dy-ref-heading" className={'dy-ref' + (batch && !saved ? ' dy-ref--batch' : '')}
      onKeyDown={(event) => event.stopPropagation()}
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose() }}>
      <header>
        <h2 id="dy-ref-heading">抖音参考视频</h2>
        <span className="dy-ref__badge">实验</span>
        <button type="button" aria-label={batchBusy ? '收起并继续' : '关闭'} className="dy-ref__close" disabled={busy} onClick={onClose}>×</button>
      </header>
      {!saved && <div className="dy-ref__tabs">
        <button type="button" aria-pressed={!batch} disabled={batchBusy} onClick={() => { setBatch(false); setError(''); setInitialProfile('') }}>单条下载</button>
        <button type="button" aria-pressed={batch} disabled={busy} onClick={() => {
          if (!batch) setInitialProfile(douyinProfileLinks(text).length ? text : '')
          setBatch(true); setError('')
        }}>主页批量</button>
      </div>}
      {batch && <div hidden={!!saved}>
        <DouyinBatch directory={directory} pick={pickDirectory} initial={initialProfile} onBusy={setBatchBusy}
          preview={item => { setSaved(item); setError('') }} close={onClose} />
      </div>}
      {saved ? (
        <>
          <video key={saved.path} src={window.desktop.toMediaUrl(saved.path)} controls preload="metadata"
            onLoadedMetadata={({ currentTarget: video }) => {
              if (!saved.duration) setSaved({ ...saved, duration: video.duration, width: video.videoWidth, height: video.videoHeight })
            }}
            onError={() => setError('无法在这里预览，请在保存目录检查文件')} />
          <section>
            <div className="dy-ref__title">{saved.title}</div>
            <div className="dy-ref__metadata">
              {saved.author && <strong>{saved.author}</strong>}
              <span className="dy-ref__badge">{DOUYIN_VERSIONS[saved.version]}</span>
              {saved.duration && <span>{clock(saved.duration)}</span>}
              {saved.width && <span>{saved.width} × {saved.height}</span>}
              <span>{size(saved.bytes)}</span>
              <button type="button" className="btn" onClick={() => void window.desktop.openExternal('https://www.douyin.com/video/' + saved.id)
                .catch((e) => setError(describe(e)))}>原作品 ↗</button>
            </div>
            {saved.version === 'playback' && <div className="dy-ref__note">未识别到固定抖音角标，已保留公开播放版。请回看确认是否仍有其他水印。</div>}
            {saved.version === 'direct' && <div className="dy-ref__note">已原样保存公开播放文件，未修复、未转码。抽样未检出固定抖音角标，请回看确认是否还有其他水印。</div>}
            {saved.version === 'repaired' && <div className="dy-ref__note">已局部修复固定抖音角标，原声保留。视频经过重新编码，修复处可能略显模糊。</div>}
            <div className="dy-ref__path">{saved.path}</div>
            {saved.warning && <div role="alert">{saved.warning}</div>}
          </section>
        </>
      ) : batch ? null : (
        <section>
          <label htmlFor="dy-ref-text">分享文案或链接</label>
          <textarea id="dy-ref-text" ref={input} rows={4} maxLength={16384} value={text} spellCheck={false} disabled={busy}
            placeholder="粘贴完整分享文案、抖音短链或精选页链接"
            onChange={(event) => {
              const value = event.target.value
              setText(value); setError('')
              if (!douyinLinks(value).length && douyinProfileLinks(value).length === 1) {
                setInitialProfile(value); setBatch(true); setText('')
              }
            }}
            onKeyDown={(event) => { if (event.key === 'Enter' && event.ctrlKey && !invalid) void download('direct') }} />
          {invalid && <div role="alert">请粘贴单条抖音视频的链接，搜索页需包含作品号 modal_id。</div>}
          <div className="dy-ref__directory">
            <span>保存到</span>
            <div className="dy-ref__path">{directory || '首次使用请选择独立的参考视频目录'}</div>
            <button type="button" className="btn" disabled={busy} onClick={() => void pickDirectory()}>{directory ? '更改…' : '选择目录…'}</button>
          </div>
          {progress ? (
            <div role="status">
              {progress.title && <div className="dy-ref__title">{progress.author && progress.author + ' · '}{progress.title}</div>}
              <progress max={1} value={fraction} />
              {status} {progress.bytes ? size(progress.bytes) : ''}{progress.total ? ' / ' + size(progress.total) : ''}
              {fraction != null && ' · ' + Math.floor(fraction * 100) + '%'}
            </div>
          ) : <div className="dy-ref__note">无水印直下遇到固定角标会跳过，不转码。只有选择「局部修复去水印」才会处理检测到的固定角标，重新编码后局部可能模糊。仅供参考，不导入素材库。单条最大 2 GB。</div>}
          {!busy && !text.trim() && recent.length > 0 && (
            <div className="dy-ref__recent">
              <strong>最近下载</strong>
              {recent.map((item) => (
                <button key={item.path} type="button" title={item.path} onClick={() => { setSaved(item); setError('') }}>
                  <span>▶</span>
                  <span>{item.title.split('#')[0].trim() || item.id}</span>
                  <span className="dy-ref__badge">{DOUYIN_VERSIONS[item.version]}</span>
                  <span>{item.author}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}
      {error && <div role="alert" className="dy-ref__error">{error}</div>}
      {(!batch || saved) && <footer>
        {saved ? (
          <>
            <button className="btn" type="button" onClick={() => { setSaved(null); setError(''); requestAnimationFrame(() => input.current?.focus()) }}>返回下载</button>
            <button className="btn" type="button" onClick={() => void window.desktop.revealProjectFile(saved.path).then((ok) => {
              if (!ok) setError('文件不存在，可能已被移动')
            }).catch((e) => setError(describe(e)))}>定位文件</button>
            <button className="btn btn--primary" type="button" title="只附到对话草稿，手动发送后才分析" onClick={() => learn(saved)}>附到学习复刻</button>
          </>
        ) : busy ? (
          <button type="button" className="btn" disabled={canceling} onClick={cancel}>取消下载</button>
        ) : (
          <>
            <button type="button" className="btn" onClick={onClose}>关闭</button>
            <button type="button" className="btn" disabled={!links.length || invalid || !directory} onClick={() => void download('share')}>下载分享版</button>
            <button type="button" className="btn" title="修复固定抖音角标，重新编码视频并保留原声" disabled={!links.length || invalid || !directory} onClick={() => void download('repair')}>局部修复去水印</button>
            <button type="button" className="btn btn--primary" title="Ctrl + Enter" disabled={!links.length || invalid || !directory} onClick={() => void download('direct')}>无水印直下</button>
          </>
        )}
      </footer>}
    </dialog>
  )
}
