import { useEffect, useMemo, useRef, useState } from 'react'
import {
  douyinProfileLinks, savedForMode, type DouyinDownloadMode, type DouyinDownloadProgress,
  type DouyinProfile, type DouyinProfileProgress, type DouyinReference
} from '../../../shared/douyinDownload'
import { runDouyinBatch } from '../lib/douyinBatch'

type Props = {
  directory: string
  pick: () => Promise<void>
  initial: string
  onBusy: (value: boolean) => void
  preview: (item: DouyinReference) => void
  close: () => void
}

const message = (e: unknown) => e instanceof Error ? e.message : String(e)
const labels = { resolve: '核对作品', download: '下载中', verify: '检查文件', scan: '检查角标', repair: '局部修复' }

export function DouyinBatch({ directory, pick, initial, onBusy, preview, close }: Props) {
  const [text, setText] = useState(initial)
  const [profile, setProfile] = useState<DouyinProfile>()
  const [reading, setReading] = useState<DouyinProfileProgress>()
  const [mode, setMode] = useState<DouyinDownloadMode>('direct')
  const [query, setQuery] = useState('')
  const [marked, setMarked] = useState<Set<string>>(new Set())
  const [files, setFiles] = useState<DouyinReference[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [summary, setSummary] = useState('')
  const [error, setError] = useState('')
  const [offerWindow, setOfferWindow] = useState(false)
  const [checking, setChecking] = useState(false)
  const [current, setCurrent] = useState<{id: string; index: number; total: number}>()
  const [progress, setProgress] = useState<DouyinDownloadProgress>()
  const [stopping, setStopping] = useState(false)
  const ctrl = useRef<AbortController | null>(null)
  const busy = !!reading || !!current
  const links = douyinProfileLinks(text)
  const posts = profile?.posts ?? []
  const existing = useMemo(() => {
    const seen = new Map<string, DouyinReference>()
    for (const file of files) if (!seen.has(file.id) && savedForMode(file.version, mode)) seen.set(file.id, file)
    return seen
  }, [files, mode])
  const selected = posts.filter(p => marked.has(p.id) && !existing.has(p.id))
  const visible = posts.filter(p => (p.title + ' ' + p.id).toLowerCase().includes(query.trim().toLowerCase()))
  const selectable = visible.filter(p => !existing.has(p.id))
  const all = !!selectable.length && selectable.every(p => marked.has(p.id))
  const failed = posts.filter(p => errors[p.id] && !existing.has(p.id))
  const fraction = progress?.total ? (progress.bytes ?? 0) / progress.total : progress?.fraction

  useEffect(() => () => {
    if (!ctrl.current) return
    ctrl.current.abort()
    void window.desktop.cancelDouyinDownload().catch(() => {})
  }, [])

  useEffect(() => {
    let alive = true
    setFiles([])
    setErrors({})
    setSummary('')
    if (!directory || !profile?.posts.length) { setChecking(false); return }
    setChecking(true)
    void window.desktop.existingDouyinReferences(directory, profile.posts.map(p => p.id)).then(items => {
      if (alive) setFiles(items)
    }).catch(e => { if (alive) setError(message(e)) }).finally(() => { if (alive) setChecking(false) })
    return () => { alive = false }
  }, [directory, profile])

  const finish = () => {
    ctrl.current = null
    setCurrent(undefined)
    setReading(undefined)
    setProgress(undefined)
    setStopping(false)
    onBusy(false)
  }
  const read = async (interactive: boolean) => {
    if (ctrl.current || links.length !== 1) return
    const control = new AbortController()
    ctrl.current = control
    onBusy(true)
    setReading({ count: 0 })
    setError('')
    setOfferWindow(false)
    const off = window.desktop.onDouyinProfile(setReading)
    try {
      const r = await window.desktop.douyinProfile(links[0], interactive)
      if (control.signal.aborted) return
      if (!r.ok) {
        if (!r.canceled) { setError(r.message); setOfferWindow(!interactive && !profile?.login) }
        return
      }
      setQuery('')
      setProfile(r.profile)
      setMarked(new Set(r.profile.posts.map(p => p.id)))
    } catch (e) { setError(message(e)) }
    finally { off(); finish() }
  }

  const start = async (ids: string[]) => {
    if (!profile || !ids.length || !directory || ctrl.current || checking) return
    const control = new AbortController()
    ctrl.current = control
    onBusy(true)
    setError('')
    setSummary('')
    setErrors(prev => Object.fromEntries(Object.entries(prev).filter(([id]) => !ids.includes(id))))
    const off = window.desktop.onDouyinDownload(setProgress)
    try {
      const result = await runDouyinBatch({ ids, directory, mode, profileId: profile.profileId },
        control.signal, request => window.desktop.douyinDownload(request), step => {
          const r = step.result
          if (!r) { setCurrent(step); setProgress({ stage: 'resolve' }); return }
          if (r.ok) setFiles(prev => [r, ...prev])
          else setErrors(prev => ({ ...prev, [step.id]: r.message }))
        })
      setSummary('本批已保存 ' + result.completed + ' 条，失败 ' + result.failed + ' 条' +
        (result.pending ? '，剩余 ' + result.pending + ' 条未下载' : '') + (result.stop ? '。' + result.stop : ''))
    } catch (e) { setError(message(e)) }
    finally { off(); finish() }
  }

  const stop = () => {
    ctrl.current?.abort()
    setStopping(true)
    void window.desktop.cancelDouyinDownload().catch(e => { setError(message(e)); setStopping(false) })
  }
  const toggle = (ids: string[], checked: boolean) => setMarked(prev => {
    const next = new Set(prev)
    for (const id of ids) { if (checked) next.add(id); else next.delete(id) }
    return next
  })

  return <>
    <section className="dy-batch">
      <label htmlFor="dy-profile">博主主页链接或分享文案</label>
      <div className="dy-batch__line">
        <input id="dy-profile" disabled={busy} value={text} maxLength={16384} placeholder="粘贴抖音主页链接或「分享主页」复制的短链"
          onChange={e => { setText(e.target.value); setError(''); setOfferWindow(false); setProfile(undefined); setQuery('') }}
          onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) void read(false) }}/>
        <button type="button" className="btn" disabled={busy || links.length !== 1} onClick={() => void read(false)}>读取作品</button>
      </div>
      {text.trim() && links.length !== 1 && <div role="alert">请只粘贴一位博主的主页链接。单条视频请切换到「单条下载」。</div>}
      {reading ? <div role="status">
        <progress />
        {reading.waiting ? '请在抖音官网窗口完成登录或验证，完成后自动继续' : '正在读取博主的作品…'}
        {' · 已读到 ' + reading.count + ' 条视频'}
      </div> : profile && <>
        <div className="dy-batch__line">
          <strong className="dy-batch__author" title={profile.author}>{profile.author}</strong>
          <span className="dy-ref__note">{profile.total != null ? '主页标注 ' + profile.total + ' 个作品 · ' : ''}读到 {posts.length} 条视频</span>
          <span className="dy-ref__badge">{checking ? '核对本地文件…' : '已有 ' + existing.size + ' 条'}</span>
        </div>
        {profile.note && <div className="dy-batch__line dy-ref__note"><span>{profile.note}</span>
          {profile.login && <button type="button" className="btn" disabled={busy} title="打开独立的抖音官网窗口，自行登录或验证，关闭编辑器后清空登录状态" onClick={() => void read(true)}>登录后读取更多</button>}
        </div>}
        {!!posts.length && <>
          <div className="dy-batch__line">
            <label><input type="checkbox" disabled={busy || !selectable.length || checking} checked={all}
              ref={el => { if (el) el.indeterminate = !all && selectable.some(p => marked.has(p.id)) }}
              onChange={e => toggle(selectable.map(p => p.id), e.target.checked)} />{query ? '全选筛选结果' : '全选'}</label>
            <button type="button" className="btn" disabled={busy || !selected.length} onClick={() => setMarked(new Set())}>清空选择</button>
            <input type="search" aria-label="筛选作品" placeholder="筛选标题或作品号" value={query} onChange={e => setQuery(e.target.value)} />
          </div>
          <div className="dy-batch__list">
            {!visible.length && <div className="dy-ref__note">没有匹配的作品</div>}
            {visible.map(p => {
              const file = existing.get(p.id)
              const active = current?.id === p.id
              const detail = file?.warning || (!file && errors[p.id])
              return <div key={p.id} className={'dy-batch__row' + (active ? ' is-current' : '')}>
                <label title={(p.title || '抖音视频') + ' · ' + p.id}>
                  <input type="checkbox" checked={!file && marked.has(p.id)} disabled={!!file || busy || checking}
                    onChange={e => toggle([p.id], e.target.checked)} />
                  {p.pinned && <span className="dy-ref__badge">置顶</span>}
                  <span className="dy-batch__name">{p.title || '作品 ' + p.id}</span>
                </label>
                {file ? <button type="button" disabled={busy} className="btn" title={file.path} onClick={() => preview(file)}>▶ 回看</button> :
                  <span className="dy-ref__note">{active ? labels[progress?.stage ?? 'resolve'] : errors[p.id] ? '失败' : current && marked.has(p.id) ? '等待中' : ''}</span>}
                {detail && <div className="dy-batch__detail">{detail}</div>}
              </div>
            })}
          </div>
        </>}
      </>}
      {error && <div role="alert" className="dy-batch__line"><span>{error}</span>
        {offerWindow && <button type="button" className="btn" disabled={busy} onClick={() => void read(true)}>打开抖音官网读取</button>}
      </div>}
      <div className="dy-ref__directory">
        <span>保存到</span><div className="dy-ref__path">{directory || '请先选择参考视频目录'}</div>
        <button type="button" className="btn" disabled={busy} onClick={() => void pick()}>{directory ? '更改…' : '选择目录…'}</button>
      </div>
      <div className="dy-batch__line">
        <label htmlFor="dy-batch-mode">下载方式</label>
        <select id="dy-batch-mode" value={mode} disabled={busy} onChange={e => { setMode(e.target.value as DouyinDownloadMode); setErrors({}); setSummary('') }}>
          <option value="direct">无水印直下</option>
          <option value="share">下载分享版</option>
          <option value="repair">局部修复去水印</option>
        </select>
        <span className="dy-ref__note">{mode === 'direct' ? '检测到固定角标会跳过，不修复、不转码。' : mode === 'repair' ? '检测到固定角标时会局部修复并重新编码。' : '原样保存分享文件，可能带有水印。'}</span>
      </div>
      {current ? <div role="status" className="dy-batch__status">
        <span>第 {current.index + 1} / {current.total} 条 · {labels[progress?.stage ?? 'resolve']}{fraction != null ? ' ' + Math.floor(fraction * 100) + '%' : ''}</span>
        <span className="dy-batch__name">{progress?.title || posts.find(p => p.id === current.id)?.title}</span>
        <progress max={current.total} value={current.index + (fraction ?? 0)} />
      </div> : <div className="dy-ref__note" role="status">{summary || '仅下载可公开获取的视频，自动跳过目录中已有的同版作品。仅供参考，不导入素材库。'}</div>}
    </section>
    <footer>
      {busy ? <>
        <button type="button" className="btn" onClick={close}>收起并继续</button>
        <button type="button" className="btn" disabled={stopping} onClick={stop}>{stopping ? '正在停止…' : reading ? '取消读取' : '停止批量下载'}</button>
      </> : <>
        <span className="dy-ref__note">已选 {selected.length} 条{query && '（含筛选外）'}</span>
        {!!failed.length && <button type="button" className="btn" disabled={checking || !directory} onClick={() => void start(failed.map(p => p.id))}>重试失败项（{failed.length}）</button>}
        <button type="button" className="btn btn--primary" disabled={checking || !directory || !selected.length}
          onClick={() => void start(selected.map(p => p.id))}>批量下载 {selected.length || ''}{selected.length ? ' 条' : ''}</button>
      </>}
    </footer>
  </>
}
