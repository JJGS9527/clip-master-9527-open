import { useEffect, useMemo, useState, type CSSProperties, type ReactElement } from 'react'
import { getTimeline } from '@kb/project-schema'
import { useEditor } from '../store'
import {
  cancelNarration,
  closeNarrationPanel,
  loadNarrationOptions,
  narrationBusy,
  saveNarrationOptions,
  startNarration,
  stopNarration,
  useNarration,
  type NarrationOptions
} from '../lib/narration'

/**
 * 时间线工具栏「旁白」的录音控制面板：浮在主窗口右上角，不挡预览和时间线。
 *
 * 从那条时间线的播放头开始录，录完放到它的音频轨上（默认自动找一条空着的配音轨），素材库里也会多出这条录音。
 * 录的过程中可以把面板收起来，录音不停；再点工具栏的「旁白」回到这里停止。
 */

const box: CSSProperties = {
  position: 'fixed',
  right: 14,
  top: 64,
  width: 340,
  zIndex: 900,
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  padding: '10px 12px 12px',
  background: '#14161b',
  color: 'var(--text, #e4e4e4)',
  border: '1px solid var(--border, rgba(255,255,255,0.12))',
  borderRadius: 10,
  boxShadow: '0 12px 40px rgba(0,0,0,0.45)',
  fontSize: 13
}
const row: CSSProperties = { display: 'flex', gap: 6, alignItems: 'center' }
const label: CSSProperties = { width: 52, flex: 'none', opacity: 0.75 }
const select: CSSProperties = {
  flex: 1,
  minWidth: 0,
  background: '#0f1116',
  color: '#e8eef6',
  border: '1px solid var(--border, rgba(255,255,255,0.12))',
  borderRadius: 5,
  padding: '3px 4px',
  fontSize: 12
}
const check: CSSProperties = { display: 'flex', gap: 6, alignItems: 'flex-start', cursor: 'pointer' }

function fmt(ms: number): string {
  const s = Math.floor(ms / 1000)
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

export function NarrationPanel(): ReactElement | null {
  const [opts, setOpts] = useState<NarrationOptions>(() => loadNarrationOptions())
  const [mics, setMics] = useState<MediaDeviceInfo[]>([])
  const st = useNarration()
  const open = st.panelOpen
  const onClose = closeNarrationPanel
  const busy = narrationBusy()
  // 选择器只取 tracks 本身（引用稳定），过滤放到 useMemo 里：选择器每次返回新数组会让 zustand 反复重渲染
  const tracks = useEditor((state) => {
    const id = state.project.timelines.some((item) => item.id === st.timelineId) ? st.timelineId : undefined
    return getTimeline(state.project, id).tracks
  })
  const audioTracks = useMemo(() => tracks.filter((track) => track.kind === 'audio'), [tracks])

  const patch = (p: Partial<NarrationOptions>): void => {
    setOpts((prev) => {
      const next = { ...prev, ...p }
      saveNarrationOptions(next)
      return next
    })
  }

  // 麦克风列表。录过一次之后才有名字（没授权过时名字是空的），所以录完再刷一遍
  useEffect(() => {
    if (!open) return
    let alive = true
    const refresh = (): void => {
      void navigator.mediaDevices
        ?.enumerateDevices()
        .then((list) => {
          if (alive) setMics(list.filter((d) => d.kind === 'audioinput' && d.deviceId !== 'default' && d.deviceId !== 'communications'))
        })
        .catch(() => undefined)
    }
    refresh()
    navigator.mediaDevices?.addEventListener('devicechange', refresh)
    return () => {
      alive = false
      navigator.mediaDevices?.removeEventListener('devicechange', refresh)
    }
  }, [open, st.phase === 'done'])

  // 选过的轨被删了就回到自动
  useEffect(() => {
    if (opts.trackId && !audioTracks.some((track) => track.id === opts.trackId)) patch({ trackId: '' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioTracks, opts.trackId])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const recording = st.phase === 'recording'
  const statusText =
    st.phase === 'starting'
      ? st.message
      : st.phase === 'countdown'
        ? `${st.countdownLeft} 秒后开始录音…`
        : recording
          ? `正在录音 ${fmt(st.elapsedMs)}`
          : st.phase === 'saving'
            ? '正在保存…'
            : st.message
  const statusColor = recording || st.phase === 'countdown' ? '#fe2c55' : st.phase === 'error' ? '#f59e0b' : 'inherit'

  return (
    <div style={box} role="dialog" aria-label="旁白录音">
      <div style={{ ...row, justifyContent: 'space-between' }}>
        <strong>旁白录音</strong>
        <button type="button" className="btn" onClick={onClose} title={busy ? '收起面板（录音不停）' : '关闭'}>
          {busy ? '收起' : '关闭'}
        </button>
      </div>

      <div style={row}>
        <span style={label}>麦克风</span>
        <select
          style={select}
          value={opts.deviceId}
          disabled={busy}
          onChange={(event) => patch({ deviceId: event.target.value })}
        >
          <option value="">系统默认</option>
          {mics.map((mic, i) => (
            <option key={mic.deviceId} value={mic.deviceId}>
              {mic.label || `麦克风 ${i + 1}`}
            </option>
          ))}
        </select>
      </div>

      <div style={row}>
        <span style={label}>录到</span>
        <select style={select} value={opts.trackId} disabled={busy} onChange={(event) => patch({ trackId: event.target.value })}>
          <option value="">自动（空着的配音轨，没有就新建）</option>
          {audioTracks.map((track) => (
            <option key={track.id} value={track.id} disabled={track.locked}>
              {track.name}
              {track.locked ? '（已锁定）' : ''}
            </option>
          ))}
        </select>
      </div>

      <label style={check}>
        <input type="checkbox" checked={opts.countdown} disabled={busy} onChange={(event) => patch({ countdown: event.target.checked })} />
        <span>开始前倒数 3 秒</span>
      </label>
      <label style={check}>
        <input
          type="checkbox"
          checked={opts.playTimeline}
          disabled={busy}
          onChange={(event) => patch({ playTimeline: event.target.checked })}
        />
        <span>录音时从播放头播放时间线（边看画面边说）</span>
      </label>
      <label style={{ ...check, paddingLeft: 20, opacity: opts.playTimeline ? 1 : 0.45 }}>
        <input
          type="checkbox"
          checked={opts.muteWhilePlaying}
          disabled={busy || !opts.playTimeline}
          onChange={(event) => patch({ muteWhilePlaying: event.target.checked })}
        />
        <span>播放时静音（没戴耳机时勾上，免得时间线的声音被录进去）</span>
      </label>
      <label style={check}>
        <input
          type="checkbox"
          checked={opts.noiseSuppression}
          disabled={busy}
          onChange={(event) => patch({ noiseSuppression: event.target.checked })}
        />
        <span>降噪</span>
      </label>

      {statusText ? <div style={{ color: statusColor }}>{statusText}</div> : null}
      {recording ? (
        <div style={{ height: 6, borderRadius: 3, background: '#0f1116', overflow: 'hidden' }} title="麦克风电平">
          <div
            style={{
              height: '100%',
              width: `${Math.round(Math.min(1, st.level) * 100)}%`,
              background: st.level > 0.95 ? '#fe2c55' : st.level > 0.7 ? '#f59e0b' : '#34d399',
              transition: 'width 90ms linear'
            }}
          />
        </div>
      ) : null}

      <div style={{ ...row, justifyContent: 'flex-end' }}>
        {busy && st.phase !== 'saving' ? (
          <>
            <button type="button" className="btn" onClick={cancelNarration} title="停止并丢掉这一段">
              放弃
            </button>
            <button type="button" className="btn btn--primary" onClick={() => void stopNarration()} disabled={!recording}>
              停止并保存
            </button>
          </>
        ) : (
          <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void startNarration(opts)}>
            ● 开始录音
          </button>
        )}
      </div>
      <p className="hint" style={{ margin: 0 }}>
        从播放头的位置开始录，录完放到音频轨上、素材库里也会多出这条录音；文件存在资产目录「旁白录音」里。
      </p>
    </div>
  )
}
