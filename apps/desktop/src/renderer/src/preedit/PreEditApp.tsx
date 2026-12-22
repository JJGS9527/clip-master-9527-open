/**
 * 效果预览窗口：AI 试剪出的真实效果图按时间顺序排成网格，每张标出时间点、效果、对应计划里的哪一步和那句原话，
 * 下面写修改意见；底栏一起提交给 AI，或确认方案 / 放弃。数据由主窗口经主进程推过来（见 main/preEditWindow.ts），
 * 这里不碰编辑器的 store。
 */
import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import type { PreEditAction, PreEditActionKind, PreEditShot, PreEditState, PreEditStatus } from '../../../shared/preEdit'

const STATUS_TEXT: Record<PreEditStatus, string> = {
  rendering: '正在出图…',
  ready: '效果图已出完，可以写意见或确认',
  revising: 'AI 正在按意见修改…',
  done: '已确认，正在落到时间线',
  cancelled: '已放弃这个方案'
}

function ShotCard({
  shot,
  ratio,
  note,
  disabled,
  onNote
}: {
  shot: PreEditShot
  ratio: string
  note: string
  disabled: boolean
  onNote: (text: string) => void
}): ReactElement {
  const effects = shot.effects.join('、')
  const steps = shot.steps.map((s) => `第 ${s.step} 步 · ${s.tool}`)
  return (
    <div className="preedit-card" data-shot-id={shot.id}>
      <div className="preedit-card__head">
        <span className="preedit-card__index">{shot.index}</span>
        <span className="preedit-card__time">{shot.timecode}</span>
        <span className="preedit-card__effects" title={effects}>
          {effects || '（未标注效果）'}
        </span>
      </div>
      <div className="preedit-card__frame" style={{ aspectRatio: ratio }}>
        {shot.image ? (
          <img src={shot.image} alt={`第 ${shot.index} 张效果图`} />
        ) : shot.error ? (
          <div className="preedit-card__placeholder preedit-card__placeholder--error">出图失败：{shot.error}</div>
        ) : (
          <div className="preedit-card__placeholder">正在出图…</div>
        )}
      </div>
      {steps.length > 0 && (
        <div className="preedit-card__steps" title={steps.join('；')}>
          {steps.join('；')}
        </div>
      )}
      <div className="preedit-card__quote">{shot.quote ? `「${shot.quote}」` : '（这一帧没有字幕或原话）'}</div>
      <textarea
        data-shot-id={shot.id}
        value={note}
        disabled={disabled}
        placeholder="这张的修改意见（换个效果、改颜色、这里不要加……）"
        onChange={(e) => onNote(e.target.value)}
      />
    </div>
  )
}

export function PreEditApp(): ReactElement {
  const [state, setState] = useState<PreEditState | null>(null)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [general, setGeneral] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const roundRef = useRef<string>('')

  useEffect(() => {
    let alive = true
    void window.desktop.preEditState().then((s) => {
      if (alive && s) setState((cur) => cur ?? s)
    })
    const off = window.desktop.onPreEditState((s) => setState(s))
    return () => {
      alive = false
      off()
    }
  }, [])

  // 新一轮的图到了（或换了一个方案）：上一轮写的意见已经交给 AI 了，清空输入框
  useEffect(() => {
    if (!state) return
    const key = `${state.sessionId}#${state.round}`
    if (roundRef.current && roundRef.current !== key) {
      setNotes({})
      setGeneral('')
    }
    roundRef.current = key
  }, [state])

  const shots = useMemo(() => (state ? [...state.shots].sort((a, b) => a.timeSec - b.timeSec) : []), [state])
  const ratio = state && state.width > 0 && state.height > 0 ? `${state.width} / ${state.height}` : '16 / 9'
  const portrait = state ? state.height > state.width : false
  const busy = !state || state.status === 'rendering' || state.status === 'revising'
  const closed = state?.status === 'done' || state?.status === 'cancelled'
  const locked = busy || closed || sending
  const hasNote = Object.values(notes).some((t) => t.trim()) || general.trim().length > 0

  const act = async (kind: PreEditActionKind): Promise<void> => {
    if (!state || locked) return
    const action: PreEditAction = {
      sessionId: state.sessionId,
      kind,
      notes: kind === 'feedback' ? Object.entries(notes).map(([shotId, text]) => ({ shotId, text: text.trim() })).filter((n) => n.text) : [],
      ...(kind === 'feedback' && general.trim() ? { general: general.trim() } : {})
    }
    setSending(true)
    setError('')
    try {
      const ok = await window.desktop.preEditAct(action)
      if (!ok) setError('没有送到主窗口（主窗口可能已经关了），请回到对话窗口重试')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setSending(false)
    }
  }

  if (!state) {
    return (
      <div className="preedit">
        <div className="preedit-empty">还没有效果图。AI 想好怎么剪以后，会在这里出图。</div>
      </div>
    )
  }

  return (
    <div className="preedit">
      <header className="preedit-top">
        <span className="preedit-top__round">第 {state.round} 轮</span>
        <span className="preedit-top__progress">
          已出 {state.rendered} / {state.total} 张
        </span>
        <span className="preedit-status" data-status={state.status}>
          {STATUS_TEXT[state.status]}
        </span>
        {state.message && <span className="preedit-top__message">{state.message}</span>}
      </header>
      <main className="preedit-main">
        {shots.length === 0 ? (
          <div className="preedit-empty">这一轮没有要出图的画面效果。</div>
        ) : (
          <div className={`preedit-grid${portrait ? ' preedit-grid--portrait' : ''}`}>
            {shots.map((shot) => (
              <ShotCard
                key={shot.id}
                shot={shot}
                ratio={ratio}
                note={notes[shot.id] ?? ''}
                disabled={locked}
                onNote={(text) => setNotes((cur) => ({ ...cur, [shot.id]: text }))}
              />
            ))}
          </div>
        )}
        {state.edits.length > 0 && (
          <section className="preedit-edits">
            <h3>其他改动（没有画面效果）</h3>
            <ul>
              {state.edits.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </section>
        )}
      </main>
      <footer className="preedit-bottom">
        <textarea
          className="preedit-bottom__general"
          value={general}
          disabled={locked}
          placeholder="总体意见（可不写）"
          onChange={(e) => setGeneral(e.target.value)}
        />
        <div className="preedit-bottom__actions">
          {error && <span className="preedit-bottom__error">{error}</span>}
          <button type="button" data-act="feedback" disabled={locked || !hasNote} onClick={() => void act('feedback')}>
            提交修改意见
          </button>
          <button type="button" data-act="confirm" className="primary" disabled={locked} onClick={() => void act('confirm')}>
            确认，开始正式剪辑
          </button>
          <button type="button" data-act="cancel" className="danger" disabled={locked} onClick={() => void act('cancel')}>
            放弃这个方案
          </button>
        </div>
      </footer>
    </div>
  )
}
