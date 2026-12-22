import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { channelNames, channelOf, deskEpisode, deskLabels, deskPlatforms, type DeskAccount, type DeskCommand, type DeskDraft, type DeskNotice,
  type DeskSeries, type DeskStatus, type DeskVideo, type DeskView } from '../../../shared/accountDesk'
import './desk.css'

const api = window.desktop.accountDesk
const media = (path: string, rev: number) => window.desktop.toMediaUrl(path) + '&rev=' + rev
const stamp = (n?: number) => n ? new Date(n).toLocaleString('zh-CN', { hour12: false }) : ''
const basename = (p: string) => p.split(/[\\/]/).pop() || p
const episode = (v: DeskVideo) => deskEpisode(v.path)
const refOf = (v: DeskVideo) => ({ id: v.id, revision: v.revision })
const blank: DeskView = { version: 1, accounts: [], series: [], videos: [], warnings: [] }
const readable = (e: unknown) => String(e).replace(/^.*?Error invoking remote method '.*?': (Error: )?/, '')
const statusList = Object.keys(deskLabels) as DeskStatus[]
const initialAccount: DeskAccount = { id: '', name: '', platform: '抖音', channel: 'edge', note: '' }
const emptySeries: DeskSeries = { id: '', name: '', accountId: '', folder: '', remote: '' }
const localTime = () => {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
type Modal = 'batch' | 'help' | 'account' | 'series' | 'edit' | 'record' | 'review' | 'return' | 'history'
type Submit = (c: DeskCommand) => Promise<void>

function Status({ value }: { value: DeskStatus }) {
  return <span className={'tag ' + value}>{deskLabels[value]}</span>
}
function Sheet({ title, children, close, wide = false }: { title: string; children: ReactNode; close: () => void; wide?: boolean }) {
  return <div className="shade"><section role="dialog" aria-modal="true" aria-label={title} className={'sheet' + (wide ? ' wide' : '')}>
    <header><b>{title}</b><button className="plain close" aria-label="关闭" onClick={close}>×</button></header>
    {children}
  </section></div>
}
function Player({ v, onReady }: { v: DeskVideo; onReady?: (ready: boolean) => void }) {
  const [failed, setFailed] = useState(false)
  return <div className="screen">
    {v.missing || failed ? <div className="empty">{v.missing ? '原视频缺失或已被替换，历史记录保留' : '预览未能加载，请核对视频编码或刷新目录'}</div>
      : <video controls preload="auto" playsInline src={media(v.path, v.revision)}
        onLoadedData={() => onReady?.(true)} onError={() => { setFailed(true); onReady?.(false) }} />}
  </div>
}
function Covers({ v, onError }: { v: DeskVideo; onError?: () => void }) {
  return <div className="covers">{(['landscape', 'portrait'] as const).map((field, i) =>
    <div className={'cover ' + field} key={field} title={v[field] || '尚未选择封面'}>
      {v[field] ? <img src={media(v[field], v.revision)} alt="封面" onError={onError} /> : <span>未选</span>}
      <small>{i ? '3:4' : '4:3'}</small>
    </div>)}</div>
}
function Details({ v, a, s, onError }: { v: DeskVideo; a?: DeskAccount; s?: DeskSeries; onError?: () => void }) {
  return <div className="details">
    <div className="line"><Status value={v.status} /><strong>{a ? (a.platform === '抖音' ? channelNames[v.publishedVia || a.channel] : a.platform) + ' · ' + a.name : '待归类'}</strong>{s && <span> / {s.name}</span>}</div>
    <h3>{v.title}</h3>
    <p className="copy">{v.description || '未填写简介和话题'}</p>
    <div className="line material"><Covers v={v} onError={onError} />
      <div className="small">{v.ai ? '声明 AI 生成' : '无 AI 声明'}<br/>{a?.platform === '抖音' && a.channel !== 'manual' ? <>公开 · 立即发布 · 禁止下载<br/>{s?.remote ? '平台合集 · ' + s.remote : '不加入平台合集'}</> : '由用户在平台发布'}</div>
    </div>
    <div className="file" title={v.path}>{v.path}</div>
    {v.published ? <p className="notice">{stamp(v.published)}　{v.receipt || '已核实发布'}</p> : v.message && <p className="notice">{v.message}</p>}
  </div>
}
function BatchReview({ rows, account, series, submit, close, busy }: {
  rows: DeskVideo[]; account: DeskAccount; series: DeskSeries; submit: Submit; close: () => void; busy: boolean
}) {
  const [checked, setChecked] = useState(false)
  const [ready, setReady] = useState<Set<string>>(new Set())
  const [failed, setFailed] = useState(false)
  const mark = (id: string) => setReady(old => new Set([...old, id]))
  const loaded = !failed && ready.size === rows.length * 3
  return <Sheet title={'批量审批 · ' + account.name + ' / ' + series.remote + ' · ' + rows.length + ' 条'} wide close={close}>
    <div className="scroll" style={{padding:'0 22px'}}>
      {rows.map((v, i) => <article key={v.id} style={{display:'grid', gridTemplateColumns:'136px 1fr', gap:20, padding:'16px 0',borderBottom:'1px solid #383e48'}}>
        <video style={{width:'100%', maxHeight:240,background:'#08090a'}} controls playsInline preload="auto" src={media(v.path,v.revision)}
          onLoadedData={() => mark(v.id)} onError={() => setFailed(true)}/>
        <div><b>{i+1}　{v.title}</b><p className="copy" style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{v.description}</p>
          <div className="line">{[v.landscape,v.portrait].map((path,j) => <img key={j} src={media(path,v.revision)} style={{height:90}}
            alt={j?'竖封面':'横封面'} onLoad={() => mark(v.id+'-'+j)} onError={() => setFailed(true)}/>)}<small>{v.ai?'声明 AI 生成':'无 AI 声明'}</small></div>
          <small>{basename(v.path)}</small></div>
      </article>)}
    </div>
    <footer><label className="check"><input type="checkbox" disabled={!loaded || busy} checked={checked} onChange={e => setChecked(e.target.checked)}/>
      {failed?'预览加载失败，请检查成片和双封面':loaded?'已核对本批成片、双封面、文案、账号和合集':'正在加载预览…'}</label>
      <button className="primary" disabled={!checked || !loaded || busy}
        onClick={() => void submit({type:'batch', items:rows.map(refOf)})}>确认发布设置</button></footer>
  </Sheet>
}
function Review({ v, a, s, submit, reject }: { v: DeskVideo; a?: DeskAccount; s?: DeskSeries; submit: Submit; reject: () => void }) {
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [checked, setChecked] = useState(false)
  return <>
    <div className="reviewGrid">
      <Player v={v} onReady={setReady}/>
      <div className="scroll"><Details v={v} a={a} s={s} onError={() => setFailed(true)} />
        {failed && <p className="error">封面无法加载，请退回修改</p>}
        <label className="check"><input type="checkbox" checked={checked} disabled={!ready || failed} onChange={e => setChecked(e.target.checked)} />已预览并核对账号、成片与发布资料</label>
      </div>
    </div>
    <footer><span className="small">批准只记录决定，不会上传。</span><button onClick={reject}>退回修改</button>
      <button className="primary" disabled={!checked || !ready || failed} onClick={() => void submit({ type: 'approve', ...refOf(v) })}>批准此条</button></footer>
  </>
}
function App() {
  const [data, setData] = useState<DeskView>(blank)
  const sessionAccount = useRef('')
  const [scope, setScope] = useState('all')
  const [status, setStatus] = useState<DeskStatus | ''>('')
  const [query, setQuery] = useState('')
  const [id, setId] = useState('')
  const [modal, setModal] = useState<Modal>()
  const [batch, setBatch] = useState<DeskVideo[]>([])
  const [account, setAccount] = useState(initialAccount)
  const [series, setSeries] = useState(emptySeries)
  const [draft, setDraft] = useState<DeskDraft>({ title: '', description: '', ai: true, portrait: '', landscape: '' })
  const [target, setTarget] = useState('')
  const [when, setWhen] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [locked, setLocked] = useState<DeskVideo>()
  const active = useRef(false)
  const pending = useRef<DeskNotice[]>([])
  const [waiting, setWaiting] = useState(0)
  const { accounts, videos, series: groups } = data
  const group = (sid: string) => groups.find(s => s.id === sid)
  const owner = (sid: string) => accounts.find(a => a.id === group(sid)?.accountId)
  const currentSeries = group(scope)
  const currentAccount = owner(scope) || accounts.find(a => a.id === scope)
  const scoped = videos.filter(v => scope === 'all' || (scope === 'inbox' ? !v.seriesId : v.seriesId === scope || group(v.seriesId)?.accountId === scope))
  const visible = scoped.filter(v => (!status || status === v.status) && (v.title + basename(v.path)).toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => {
      const order = ['review', 'verify', 'approved', 'ready', 'returned', 'published']
      return order.indexOf(a.status) - order.indexOf(b.status) || Number(!!a.missing) - Number(!!b.missing)
        || (a.published && b.published ? b.published - a.published : basename(a.path).localeCompare(basename(b.path), 'zh-CN', { numeric: true }))
    })
  const video = visible.find(v => v.id === id) || visible[0]
  const working = data.working
  const badge = (sid: string) => videos.filter(v => v.seriesId === sid && v.status !== 'published' && !v.missing).length
  function go(next: string, selected = '') {
    setId(selected); setScope(next); setQuery(''); setStatus('')
  }
  function show(mode: Modal, v?: DeskVideo) {
    setLocked(v); setModal(mode); setNote(''); setError(''); active.current = true
    if (mode === 'record') setWhen(localTime())
  }
  function close() {
    active.current = false; setModal(undefined); setLocked(undefined); setError('')
  }
  function follow(next: DeskView, n: DeskNotice) {
    if (!n.focus) return
    if (active.current) {
      pending.current = pending.current.filter(p => p.focus !== n.focus)
      pending.current.push(n); setWaiting(pending.current.length); return
    }
    const v = next.videos.find(x => x.id === n.focus)
    go(v ? v.seriesId || 'inbox' : n.focus, v?.id)
    if (v && v.status === 'review' && n.prompt) show('review', v)
  }
  async function sync(type: 'read' | 'scan', n?: DeskNotice) {
    try {
      const next = await api.run({ type })
      setData(next)
      follow(next, next.focus ? next : n || {})
    } catch (e) { setError(readable(e)) }
  }
  useEffect(() => {
    const off = api.onChanged(n => void sync('read', n))
    setBusy(true)
    void sync('read').then(() => sync('scan')).finally(() => setBusy(false))
    return off
  }, [])
  useEffect(() => {
    document.querySelector('.row.selected')?.scrollIntoView({ block: 'nearest' })
  }, [video?.id])
  useEffect(() => {
    if (modal || busy || !waiting) return
    const n = pending.current.shift()
    setWaiting(pending.current.length)
    if (n) follow(data, n)
  }, [modal, busy, waiting, data])
  const submit: Submit = async c => {
    if (busy) return
    setBusy(true); setError('')
    try {
      const next = await api.run(c)
      sessionAccount.current = c.type === 'session' ? c.id : ''
      setData(next)
      if (c.type === 'session') return
      if (c.type !== 'show') close()
      if (c.type === 'remove') go('all')
      else if (next.focus) follow(next, next)
      else if ('id' in c) { setId(c.id); setStatus('') }
    } catch (e) { setError(readable(e)) }
    finally { setBusy(false) }
  }
  function editAccount(a = initialAccount) { setAccount(a); show('account') }
  function editSeries(aid: string, s?: DeskSeries) { setSeries(s || { ...emptySeries, accountId: aid }); show('series') }
  function edit(v: DeskVideo) {
    setDraft({ title: v.title, description: v.description, ai: v.ai, landscape: v.landscape, portrait: v.portrait })
    setTarget(v.seriesId); show('edit', v)
  }
  async function pick(field: 'folder' | 'portrait' | 'landscape') {
    try {
      const path = await api.pick(field === 'folder' ? 'folder' : 'cover')
      if (path && field === 'folder') setSeries({ ...series, folder: path })
      else if (path) setDraft({ ...draft, [field]: path })
    } catch (e) { setError(readable(e)) }
  }
  const candidates = visible.filter(v => !v.missing && !!v.landscape && !!v.portrait &&
    ['approved','review','ready'].includes(v.status)).slice(0,10)
  const summary = scope === 'inbox' ? '待归类' : currentSeries?.name || currentAccount?.name || '全部成片'
  const channel = owner(video?.seriesId || '')?.channel
  const editable = video && ['ready', 'returned'].includes(video.status)
  const openGroup = () => currentSeries ? editSeries(currentSeries.accountId, currentSeries) : currentAccount && editAccount(currentAccount)
  return <div className="app">
    <header className="bar" inert={!!modal}>
      <span className="logo"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="4" width="18" height="16" rx="4"/><path d="M10 9l5 3-5 3z" fill="currentColor"/></svg></span>
      <b>账号管理</b><span className="beta">实验</span>
      <span className="spacer"/><span className="connected">AI 成片接收已开启</span>
      {currentAccount?.channel === 'desktop' && currentSeries?.remote && candidates.length > 0 &&
        <button disabled={busy || !!working} onClick={() => { setBatch(candidates); show('batch') }}>批量预览与审批 · {candidates.length} 条</button>}
      <button className="plain" onClick={() => show('help')}>Codex 接入</button>
      <button disabled={busy} onClick={() => void submit({ type: 'import' })}>导入合集清单</button>
      <button className="primary" disabled={busy} onClick={() => void submit({ type: 'pickVideo' })}>＋ 添加成片</button>
    </header>
    <main inert={!!modal}>
      <nav className="scroll">
        <button className={scope === 'all' ? 'here' : ''} onClick={() => go('all')}>全部成片<span>{videos.length}</span></button>
        <button className={scope === 'inbox' ? 'here' : ''} onClick={() => go('inbox')}>待归类<span>{badge('')}</span></button>
        <div className="divider"/>
        <div className="line muted">我的账号 · {accounts.length}<button className="plain add" onClick={() => editAccount()} title="新建账号">＋</button></div>
        {!accounts.length && <button className="outline" onClick={() => editAccount()}>＋ 新建账号</button>}
        {accounts.map((a, i) => <section className="group" key={a.id}>
          <button className={'account ' + (scope === a.id ? 'here' : '')} onClick={() => go(a.id)} title={a.note || a.name}>
            <i style={{ filter: 'hue-rotate(' + (i * 72) + 'deg)' }}>{a.name.slice(0, 1)}</i>
            <div><b>{a.name}</b><small title={channelNames[a.channel]}>{a.channel === 'manual' ? a.platform + ' · 手动' : channelNames[a.channel]}</small></div>
          </button>
          {groups.filter(s => s.accountId === a.id).map(s => <button key={s.id} title={s.folder} onClick={() => go(s.id)}
            className={'series ' + (scope === s.id ? 'here' : '')}><em>{s.name}</em><span>{badge(s.id)}</span></button>)}
          <button className="plain newGroup" onClick={() => editSeries(a.id)}>＋ 新建合集</button>
        </section>)}
        <div className="bottomText">网页和桌面版均可单条直发<br/>合集数字为未发布的可用成片</div>
      </nav>
      <section className="library">
        <div className="heading">
          <div className="line"><h2>{summary}</h2><small>{scoped.length} 条</small><span className="spacer"/>
            {currentAccount && <button onClick={openGroup}>{currentSeries ? '合集设置' : '账号设置'}</button>}
            <button onClick={() => void submit({ type: 'scan' })} disabled={busy}>{busy ? '处理中…' : '刷新目录'}</button></div>
          <p className="folder" title={currentSeries?.folder || currentAccount?.note}>
            {currentSeries?.folder || currentAccount?.note || (scope === 'inbox' ? '选择成片后，为它指定目标账号和合集' : '按发布进度和集数排序 · 仅登记已核实的发布结果')}</p>
          {currentAccount && currentAccount.channel !== 'manual' && <div style={{marginBottom:8}}>
            <div className="line" style={{flexWrap:'wrap',gap:5}}>
              {([['check', '核对登录'], ['login', '登录'], ['switch', '切换到此账号'], ['logout', '退出登录']] as const).map(([action, label]) =>
                <button key={action} disabled={busy || !!working} onClick={() => void submit({ type:'session', action, id:currentAccount.id })}>{action === 'switch' ? '从主页切换到此账号' : label}</button>)}
            </div>
            <small role="status">{sessionAccount.current === currentAccount.id && data.sessionNote ? data.sessionNote : channelNames[currentAccount.channel] + ' · ' + currentAccount.name + ' · 优先复用已登录窗口，切号从「我的」进入'}</small>
          </div>}
          <div className="line filters"><input placeholder="搜索标题或文件名" value={query} onChange={e => setQuery(e.target.value)}/>
            <select value={status} onChange={e => { setStatus(e.target.value as DeskStatus); setId('') }}>
              <option value="">全部状态</option>
              {statusList.map(k => <option key={k} value={k}>{deskLabels[k]} · {scoped.filter(v => v.status === k).length}</option>)}
            </select></div>
          <div className="metrics">
            {(['ready', 'review', 'published'] as const).map(k => <button key={k} className={status === k ? 'here' : ''} onClick={() => setStatus(status === k ? '' : k)}>
              <small>{deskLabels[k]}</small><b>{scoped.filter(v => v.status === k && !(v.missing && k === 'ready')).length}</b>
            </button>)}
          </div>
        </div>
        {data.warnings.length > 0 && <details className="warn"><summary>{data.warnings.length} 项需要检查</summary>{data.warnings.map((w, i) => <p key={i}>{w}</p>)}</details>}
        <div className="rows scroll">
          {visible.map(v => <button key={v.id} onClick={() => setId(v.id)} className={'row ' + (v.id === video?.id ? 'selected' : '')} title={v.path}>
            <div className="thumb">{v.landscape ? <img src={media(v.landscape, v.revision)} loading="lazy" alt=""/> : '▷'}
              {episode(v) && <span>{episode(v)}</span>}</div>
            <div className="meta"><b>{v.title}</b><small>{v.missing ? '原文件缺失或已替换' : (episode(v) ? '第 ' + episode(v) + ' 集 · ' : '') +
              (scope === 'all' ? owner(v.seriesId)?.name || '待归类' : group(v.seriesId)?.name || v.source)}</small></div>
            <Status value={v.status}/></button>)}
          {!visible.length && <div className="empty">{busy ? '正在读取成片…' : videos.length ? '这里暂时没有符合条件的成片' : '还没有成片，可添加视频或导入合集清单'}</div>}
        </div>
      </section>
      <section className="inspector">
        {video ? <>
          <div className="line previewTitle"><b>成片预览</b><span className="small">{video.source}</span>
            <span className="spacer"/><button className="plain" onClick={() => void submit({ type: 'show', ...refOf(video) })}>定位文件</button>
            <button className="plain" onClick={() => show('history', video)}>记录</button></div>
          {!modal && <Player v={video} key={video.id + video.revision}/>}
          <div className="scroll"><Details v={video} a={owner(video.seriesId)} s={group(video.seriesId)}/></div>
          <footer>
            {working?.id === video.id ? <><p className="notice">{working.step}</p>
              <button onClick={() => void submit({ type: 'stop', ...refOf(video) })}>停止填写</button></> : <>
              {editable && <button onClick={() => edit(video)} className={!video.seriesId ? 'primary' : ''}>{video.seriesId ? '编辑资料' : '选择账号与合集'}</button>}
              {video.seriesId && !['review', 'published'].includes(video.status) &&
                <button disabled={busy} onClick={() => show('record', video)}>登记已发布</button>}
              {(channel === 'desktop' || channel === 'edge') && ['ready','review','approved'].includes(video.status) &&
                <button className="primary" disabled={busy || !!working || video.missing || !video.portrait || !video.landscape}
                  title={video.portrait && video.landscape ? '立即公开 · 禁止下载 · 检测通过后自动提交并核对回执' : '请先补齐横竖双封面'}
                  onClick={() => void submit({ type:'publish', channel, videoId:video.id, revision:video.revision, seriesId:video.seriesId,
                    accountId:group(video.seriesId)!.accountId, accountName:owner(video.seriesId)!.name,
                    collection:group(video.seriesId)!.remote, title:video.title })}>直接公开发布</button>}
              {editable && video.seriesId && <button disabled={busy || video.missing} className={channel === 'desktop' ? 'plain' : 'primary'} onClick={() => void submit({ type: 'request', ...refOf(video) })}>预览并送审</button>}
              {video.status === 'review' && <button className="primary" onClick={() => show('review', video)}>打开审批</button>}
              {video.status === 'approved' && <>
                <button onClick={() => show('return', video)}>撤回批准</button>
                {channel === 'edge' && video.history.some(h => h.what.startsWith('填写中止，请核对Edge')) &&
                  <button disabled={busy || !!working || video.missing} onClick={() => void submit({type:'resume', ...refOf(video)})}>续填 Edge 原稿</button>}
                {channel && channel !== 'manual' && <button disabled={busy || video.missing} className="primary"
                  onClick={() => void submit({ type: 'fill', ...refOf(video) })}>{channel === 'edge' ? '交给 Edge 网页版填写' : '交给抖音桌面版填写'}</button>}
              </>}
              {video.status === 'verify' && video.submissionPending && channel && channel !== 'manual' &&
                <button className="primary" disabled={busy || !!working} title="只核对当前账号的作品列表，绝不再次上传或提交"
                  onClick={() => void submit({type:'receipt', ...refOf(video)})}>仅核对回执</button>}
              {video.status === 'verify' && channel === 'desktop' && video.resumable && !video.submissionPending &&
                <button className="primary" disabled={busy || !!working} onClick={() => void submit({type:'resume', ...refOf(video)})}>继续填写当前稿件</button>}
              {video.status === 'verify' && <button disabled={busy} onClick={() => void submit({ type: 'reset', ...refOf(video), message: '允许重新送审' })}>已核实未发</button>}
              {video.status === 'published' && <span className="connected">已登记 · 已禁止重复送审</span>}
            </>}
          </footer>
        </> : <div className="welcome">
          <div className="art">▷</div><h2>{accounts.length ? '选择一条成片预览' : '把成片和发布进度放在一起'}</h2>
          <p>添加账号，为每个合集选择成片目录。<br/>AI 导出会自动收录，未匹配的成片放入待归类。<br/>Codex 发起送审后，你可以在这里预览、批准或退回。</p>
          {!accounts.length && <button className="primary" onClick={() => editAccount()}>创建第一个账号</button>}
        </div>}
      </section>
    </main>
    {modal === 'account' && <Sheet title={account.id ? '账号设置' : '新建账号'} close={close}>
      <div className="form"><label>发布平台<select value={account.platform} onChange={e => setAccount({ ...account, platform: e.target.value, channel: e.target.value === '抖音' ? 'edge' : 'manual' })}>
        {deskPlatforms.map(p => <option key={p}>{p}</option>)}</select></label>
        <label>发布通道<select value={account.channel} disabled={account.platform !== '抖音'}
          onChange={e => setAccount({ ...account, channel: channelOf(account.platform, e.target.value) })}>
          {account.platform === '抖音' && <option value="edge">网页版 · Microsoft Edge（当前窗口）</option>}
          {account.platform === '抖音' && <option value="desktop">桌面版 · 抖音客户端</option>}
          <option value="manual">手动发布 · 仅登记</option>
        </select></label>
        <small>{account.channel === 'edge' ? '保留一个 Edge 主窗口。软件将最大化窗口，搜索「抖音」进入官网，或沿用当前已核实的官网页面。切号从「我的」进入。'
          : account.channel === 'desktop' ? '使用抖音桌面客户端的创作者中心，不会切换到浏览器。' : '由你在平台发布，回到这里登记结果。'}</small>
        <label>账号昵称<input value={account.name} onChange={e => setAccount({ ...account, name: e.target.value })} placeholder="与平台显示的昵称一致"/></label>
        <label>运营备注<textarea value={account.note} onChange={e => setAccount({ ...account, note: e.target.value })} placeholder="内容方向、更新频率、发布注意事项。请勿填写密码。"/></label>
        <small>保存后选中账号可登录、切换、退出和核对昵称。验证由抖音处理，软件不保存密码。</small>
      </div>
      <footer>{account.id && !groups.some(s => s.accountId === account.id) && <button onClick={() => void submit({ type: 'remove', kind: 'account', id: account.id })}>移除空账号</button>}
        <button disabled={busy || !account.name.trim()} className="primary" onClick={() => void submit({ type: 'account', value: account })}>保存账号</button></footer>
    </Sheet>}
    {modal === 'series' && <Sheet title={series.id ? '合集设置' : '新建合集'} close={close}>
      <div className="form"><b>{accounts.find(a => a.id === series.accountId)?.name}</b>
        <label>本地合集名称<input value={series.name} onChange={e => setSeries({ ...series, name: e.target.value })} placeholder="例如 黑框眼镜球玩法"/></label>
        <label>成片文件夹<div className="line"><input readOnly title={series.folder} value={series.folder} placeholder="选择存放待发视频的位置"/>
          <button onClick={() => void pick('folder')}>浏览</button></div></label>
        <small>刷新只读取本层视频。子目录成片可用合集清单指定。改路径后保留已有记录，不移动原片。</small>
        {accounts.find(a => a.id === series.accountId)?.platform === '抖音' &&
          <label>抖音平台合集（选填）<input value={series.remote} onChange={e => setSeries({ ...series, remote: e.target.value })} placeholder="准确填写平台合集名，留空则不加入"/></label>}
      </div>
      <footer>{series.id && !videos.some(v => v.seriesId === series.id) && <button onClick={() => void submit({ type: 'remove', kind: 'series', id: series.id })}>移除空合集</button>}
        <button className="primary" disabled={busy || !series.name.trim() || !series.folder}
          onClick={() => void submit({ type: 'series', value: series })}>{busy ? '正在读取目录…' : '保存并扫描'}</button></footer>
    </Sheet>}
    {modal === 'edit' && locked && <Sheet title="发布资料" close={close}>
      <div className="form">
        <label>目标账号与合集<select value={target} onChange={e => setTarget(e.target.value)}>
          <option value="">待归类</option>{groups.map(s => <option key={s.id} value={s.id}>{owner(s.id)?.platform} · {owner(s.id)?.name}（{channelNames[owner(s.id)?.channel || 'manual']}） / {s.name}</option>)}</select></label>
        {!groups.length && <small>请先从左侧创建账号和合集。</small>}
        <label>作品标题<input value={draft.title} maxLength={120} onChange={e => setDraft({ ...draft, title: e.target.value })}/></label>
        <label>简介和话题<textarea value={draft.description} onChange={e => setDraft({ ...draft, description: e.target.value })} placeholder="简介和 #话题"/></label>
        {(['landscape', 'portrait'] as const).map(field => <div key={field} className="line"><button onClick={() => void pick(field)}>{field === 'landscape' ? '横封面 4:3' : '竖封面 3:4'}</button>
          <small className="clip" title={draft[field]}>{basename(draft[field]) || '未选择'}</small>
          {draft[field] && <button className="plain" onClick={() => setDraft({ ...draft, [field]: '' })}>移除</button>}</div>)}
        <label className="check"><input type="checkbox" checked={draft.ai} onChange={e => setDraft({ ...draft, ai: e.target.checked })}/>声明内容由 AI 生成</label>
        <small>只更改归属与资料，不移动原片。{owner(target)?.channel === 'edge' ? '网页版两张都留空时，填写后请在抖音用平台 AI 制作封面。' : owner(target)?.channel === 'desktop' ? '桌面版填写需要两张封面。' : ''}</small>
      </div>
      <footer><button disabled={busy} className="primary" onClick={() => void submit({ type: 'edit', ...refOf(locked), draft, seriesId: target })}>保存资料</button></footer>
    </Sheet>}
    {modal === 'review' && locked && <Sheet title={'发布审批 · ' + (episode(locked) ? '第 ' + episode(locked) + ' 集' : locked.title)} close={close} wide>
      <Review v={locked} key={locked.id} a={owner(locked.seriesId)} s={group(locked.seriesId)} submit={submit} reject={() => show('return', locked)} />
    </Sheet>}
    {(modal === 'record' || modal === 'return') && locked && <Sheet title={modal === 'record' ? '登记已发布' : '退回修改'} close={close}>
      <div className="form"><small>{owner(locked.seriesId)?.name} / {group(locked.seriesId)?.name}</small><b>{locked.title}</b>
        {modal === 'record' && <label>实际发布时间<input type="datetime-local" value={when} onChange={e => setWhen(e.target.value)}/></label>}
        <label>{modal === 'record' ? '作品链接、作品编号或核对说明' : '修改意见（Agent 可查看）'}<textarea value={note} onChange={e => setNote(e.target.value)} maxLength={500}/></label>
      </div>
      <footer><button disabled={busy} className="primary" onClick={() => void submit(modal === 'record'
        ? { type: 'record', ...refOf(locked), when: new Date(when).getTime(), receipt: note }
        : { type: 'return', ...refOf(locked), message: note })}>{modal === 'record' ? '仅登记结果' : '确认退回'}</button></footer>
    </Sheet>}
    {modal === 'history' && locked && <Sheet title="操作记录" close={close}><div className="form">
      <b>{locked.title}</b><small>SHA-256　{locked.hash}</small>
      {locked.history.slice().reverse().map((h, i) => <div key={i}><small>{stamp(h.when)}</small><p>{h.what}</p></div>)}
    </div></Sheet>}
    {modal === 'batch' && currentAccount && currentSeries && <BatchReview rows={batch} account={currentAccount} series={currentSeries}
      busy={busy} submit={submit} close={close}/>}
    {modal === 'help' && <Sheet title="用 Codex 管理发布" close={close}><div className="form">
      <b>1　连接剪辑高手的 MCP 服务</b><p>在剪辑高手中配置 Codex，连接后刷新工具列表。只需保持软件运行和账号管理开启。</p>
      <b>2　复制下面这段给 Codex</b>
      <pre>{'先用 account_list({refresh:true}) 查' + (currentAccount?.name || '目标账号') + (currentSeries ? '的「' + currentSeries.name + '」' : '和合集') + '，按集数找下一条未发成片。确认没有重复后，用 account_request_review 送审一次，等我在窗口里决定。'}</pre>
      <b>3　直接发布或送审</b><p>指定抖音桌面版或 Edge 网页版账号、合集和成片并明确要求直发时，Codex 可用 account_publish 直接公开投稿。按 videoId 查询回执，待核实不要重复投稿。</p><b>可选审批流程</b><p>通过后可自行发布，或按账号设置交给 Edge 网页版或抖音桌面版填写。直接发布会核对账号、文案、封面和检测结果，提交后必须核实作品列表。仅送审或填写不会触发直发。</p>
    </div></Sheet>}
    {error && <div className="toast" role="alert">{error}<button className="plain" onClick={() => setError('')}>×</button></div>}
  </div>
}
createRoot(document.getElementById('root')!).render(<App />)
