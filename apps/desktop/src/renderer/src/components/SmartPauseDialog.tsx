import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import { useEditor } from '../store'
import {
  analyzeSmartPauses,
  applySmartPauses,
  loadSmartPauseOptions,
  savedSecOf,
  saveSmartPauseOptions,
  type SmartPauseAnalysis,
  type SmartPauseItem,
  type SmartPauseOptions
} from '../lib/smartPauseCut'
import { formatTimecode } from '../lib/time'

/**
 * 片段右键「AI 剪气口…」：选好方式 → 分析（不改时间线）→ 清单里逐条勾选 → 应用（一步撤销）。
 * 和「机剪气口」（纯波形、不用 AI、点了就剪）并列。
 */

type Filter = 'all' | 'pause' | 'filler' | 'retake'

const KIND_LABEL: Record<SmartPauseItem['kind'], string> = { pause: '停顿', filler: '语气词', retake: '说错重来' }
const ACTION_LABEL: Record<SmartPauseItem['action'], string> = { cut: '剪紧', loose: '留长一点', keep: 'AI 建议保留' }

export function SmartPauseDialog({ clipId, onClose }: { clipId: string; onClose: () => void }): ReactElement {
  const [opts, setOpts] = useState<SmartPauseOptions>(() => loadSmartPauseOptions())
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [result, setResult] = useState<SmartPauseAnalysis | null>(null)
  const [items, setItems] = useState<SmartPauseItem[]>([])
  const [stale, setStale] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const alive = useRef(true)
  const fps = useEditor((s) => s.project.fps)
  const clip = useEditor((s) => s.project.timelines.flatMap((t) => t.clips).find((c) => c.id === clipId))
  const assetName = useEditor((s) => (clip ? s.project.assets.find((a) => a.id === clip.assetId)?.name : undefined))

  useEffect(() => {
    alive.current = true
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      alive.current = false
      window.removeEventListener('keydown', onKey)
    }
  }, [busy, onClose])

  const patch = (p: Partial<SmartPauseOptions>): void => {
    setOpts((prev) => {
      const next = { ...prev, ...p }
      saveSmartPauseOptions(next)
      return next
    })
    if (result) setStale(true)
  }

  const analyze = async (): Promise<void> => {
    setBusy(true)
    setResult(null)
    setItems([])
    setStale(false)
    try {
      const res = await analyzeSmartPauses(clipId, opts, (text) => alive.current && setProgress(text))
      if (!alive.current) return
      setResult(res)
      setItems(res.items)
      setProgress(res.message)
    } finally {
      if (alive.current) setBusy(false)
    }
  }

  const apply = async (): Promise<void> => {
    setBusy(true)
    try {
      const res = await applySmartPauses(clipId, items)
      useEditor.getState().setStatus(res.message)
      if (!alive.current) return
      if (res.ok) onClose()
      else setProgress(res.message)
    } finally {
      if (alive.current) setBusy(false)
    }
  }

  const shown = useMemo(() => (filter === 'all' ? items : items.filter((i) => i.kind === filter)), [items, filter])
  const checked = items.filter((i) => i.checked)
  const toggle = (id: number, on: boolean): void => setItems((list) => list.map((i) => (i.id === id ? { ...i, checked: on } : i)))
  const setAll = (on: boolean): void => {
    const ids = new Set(shown.map((i) => i.id))
    setItems((list) => list.map((i) => (ids.has(i.id) ? { ...i, checked: on } : i)))
  }
  const seek = (item: SmartPauseItem): void => {
    if (!clip) return
    const src = Math.round(((item.spanMs?.from ?? item.startMs) / 1000) * fps)
    const frame = clip.startFrame + Math.max(0, src - clip.inFrame)
    const state = useEditor.getState()
    state.setPlayhead(Math.max(clip.startFrame, frame - Math.round(fps)))
  }
  const tlTime = (item: SmartPauseItem): string => {
    if (!clip) return ''
    const src = Math.round(((item.spanMs?.from ?? item.startMs) / 1000) * fps)
    return formatTimecode(clip.startFrame + Math.max(0, src - clip.inFrame), fps)
  }
  const counts = { pause: items.filter((i) => i.kind === 'pause').length, filler: items.filter((i) => i.kind === 'filler').length, retake: items.filter((i) => i.kind === 'retake').length }

  return (
    <div
      className="music-dialog__backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose()
      }}
    >
      <div className="settings-dialog smart-pause-dialog" role="dialog" aria-modal="true" aria-label="AI 剪气口">
        <header className="music-dialog__head settings-dialog__head">
          <strong>AI 剪气口{assetName ? ` · ${assetName}` : ''}</strong>
          <span className="dialog-spacer" />
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            关闭
          </button>
        </header>
        <div className="settings-page">
          <div className="story-grid">
            <label className="music-dialog__field">
              <span>找停顿</span>
              <select value={opts.detect} disabled={busy} onChange={(e) => patch({ detect: e.target.value as SmartPauseOptions['detect'] })}>
                <option value="waveform">看原声波形（快）</option>
                <option value="vocals">先分离人声再看（有背景音乐 / 噪音时用）</option>
              </select>
            </label>
            <label className="music-dialog__field">
              <span>判断方式</span>
              <select value={opts.judge} disabled={busy} onChange={(e) => patch({ judge: e.target.value as SmartPauseOptions['judge'] })}>
                <option value="ai">AI 大模型（读前后的话判断，要联网）</option>
                <option value="rules">本地规则（按标点和停顿长短，不联网）</option>
              </select>
            </label>
            <label className="music-dialog__field">
              <span>多长的停顿算拖长（不超过的是正常换气，不剪）</span>
              <select value={opts.pace} disabled={busy} onChange={(e) => patch({ pace: e.target.value as SmartPauseOptions['pace'] })}>
                <option value="natural">自然：句中 0.35 秒、逗号 0.45 秒、句间 0.7 秒（推荐）</option>
                <option value="tight">紧凑：句中 0.25 秒、逗号 0.3 秒、句间 0.45 秒（快节奏）</option>
                <option value="relaxed">舒缓：句中 0.5 秒、逗号 0.6 秒、句间 0.9 秒（访谈、故事）</option>
              </select>
            </label>
            <label className="music-dialog__field">
              <span>处理方式</span>
              <select value={opts.mode} disabled={busy} onChange={(e) => patch({ mode: e.target.value as SmartPauseOptions['mode'] })}>
                <option value="trim">剪到留一口气（按句中 / 逗号 / 句末 / 段落分级）</option>
                <option value="compress">统一压到固定时长（听起来更自然）</option>
              </select>
            </label>
            {opts.mode === 'trim' ? (
              <label className="music-dialog__field">
                <span>拖长的句末停顿剪完留几帧（逗号约七成、段落约一倍半）</span>
                <input type="number" min={1} max={20} step={1} value={opts.residualFrames} disabled={busy} onChange={(e) => patch({ residualFrames: Math.max(1, Math.min(20, Math.round(Number(e.target.value) || 10))) })} />
              </label>
            ) : (
              <label className="music-dialog__field">
                <span>停顿统一压到（秒）</span>
                <input type="number" min={0.1} max={1.5} step={0.05} value={opts.compressSec} disabled={busy} onChange={(e) => patch({ compressSec: Math.max(0.1, Math.min(1.5, Number(e.target.value) || 0.35)) })} />
              </label>
            )}
            <label className="music-dialog__field">
              <span>停顿超过多少秒才处理</span>
              <input type="number" min={0.15} max={3} step={0.05} value={opts.minPauseSec} disabled={busy} onChange={(e) => patch({ minPauseSec: Math.max(0.15, Math.min(3, Number(e.target.value) || 0.4)) })} />
            </label>
          </div>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', margin: '6px 0' }}>
            <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input type="checkbox" checked={opts.fillers} disabled={busy} onChange={(e) => patch({ fillers: e.target.checked })} />
              去语气词（嗯、呃、额）
            </label>
            <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input type="checkbox" checked={opts.retakes} disabled={busy} onChange={(e) => patch({ retakes: e.target.checked })} />
              去说错重来的那一遍
            </label>
            <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input type="checkbox" checked={opts.autoTranscribe} disabled={busy} onChange={(e) => patch({ autoTranscribe: e.target.checked })} />
              没转写时先转写
            </label>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button type="button" className="btn btn--primary" disabled={busy || !clip} onClick={() => void analyze()}>
              {result ? '重新分析' : '分析'}
            </button>
            <span className="hint">{busy ? progress || '分析中…' : stale ? '选项改了，点「重新分析」才生效' : progress}</span>
          </div>
          {result?.notes.length ? (
            <ul className="hint" style={{ margin: '6px 0', paddingLeft: 18 }}>
              {result.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          ) : null}
          {result?.ok && items.length ? (
            <>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', margin: '8px 0 4px' }}>
                {(['all', 'pause', 'filler', 'retake'] as Filter[]).map((f) => (
                  <button key={f} type="button" className={`btn${filter === f ? ' btn--primary' : ''}`} onClick={() => setFilter(f)}>
                    {f === 'all' ? `全部 ${items.length}` : `${KIND_LABEL[f]} ${counts[f]}`}
                  </button>
                ))}
                <span className="dialog-spacer" />
                <button type="button" className="btn" disabled={busy} onClick={() => setAll(true)}>
                  全选
                </button>
                <button type="button" className="btn" disabled={busy} onClick={() => setAll(false)}>
                  全不选
                </button>
              </div>
              <div className="smart-pause-list" style={{ maxHeight: 320, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 6 }}>
                {shown.map((item) => (
                  <label
                    key={item.id}
                    className="smart-pause-row"
                    style={{ display: 'flex', gap: 8, alignItems: 'flex-start', padding: '5px 8px', borderBottom: '1px solid var(--border)', opacity: item.checked ? 1 : 0.6, cursor: 'pointer' }}
                  >
                    <input type="checkbox" checked={item.checked} disabled={busy} onChange={(e) => toggle(item.id, e.target.checked)} />
                    <button type="button" className="btn" title="把播放头跳到这里前 1 秒" style={{ flex: 'none', fontVariantNumeric: 'tabular-nums' }} onClick={(e) => { e.preventDefault(); seek(item) }}>
                      {tlTime(item)}
                    </button>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ marginRight: 6, opacity: 0.8 }}>
                        [{KIND_LABEL[item.kind]}
                        {item.kind === 'pause' ? ` · ${ACTION_LABEL[item.action]}` : item.risk === 'high' ? ' · 高风险，先听一下' : ''}
                        {item.by === 'ai' ? ' · AI' : ''}]
                      </span>
                      {item.kind === 'pause' ? (
                        <span>
                          …{item.before}
                          <b style={{ color: '#fe2c55' }}> ⏸ </b>
                          {item.after}…
                        </span>
                      ) : (
                        <span>
                          …{item.before}
                          <s style={{ color: '#fe2c55' }}>{item.text}</s>
                          {item.after}…
                        </span>
                      )}
                      <span className="hint" style={{ display: 'block' }}>
                        {item.reason} · 剪 {((item.endMs - item.startMs) / 1000).toFixed(2)}s
                      </span>
                    </span>
                  </label>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}>
                <span>
                  勾了 {checked.length} 处，省 {savedSecOf(checked, clipId).toFixed(1)} 秒
                </span>
                <span className="dialog-spacer" />
                <button type="button" className="btn btn--primary" disabled={busy || stale || !checked.length} onClick={() => void apply()} title={stale ? '选项改了，先重新分析' : '一次剪掉，其它轨道跟着挪；可撤销'}>
                  应用（剪掉勾选的）
                </button>
              </div>
            </>
          ) : null}
          <p className="hint" style={{ marginTop: 8 }}>
            先分析出清单，不会改时间线；勾好再点「应用」，按一次撤销能全部还原。「机剪气口」是不用 AI、点了就剪的那条路。
          </p>
        </div>
      </div>
    </div>
  )
}
