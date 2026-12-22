/**
 * AI 剪辑大测评的进度面板（右下角）：第几位、哪一步、这一位用了多久、调用几次（失败几次）、追问几次、客户端忙不忙、最近几行日志；
 * 跑着时有「停止」（等当前这一位收尾：点客户端的停止键、停录屏、存工程），也可以按 Ctrl+Alt+Q（客户端铺满在前面时用）。
 * 跑完留着结果，点「关闭」收起。数据在 lib/aiEvalProgress.ts。
 */
import { useEffect, useState, type ReactElement } from 'react'
import { AI_EVAL_STOP_KEYS_LABEL } from '../../../shared/aiClients'
import { useAiEvalProgress } from '../lib/aiEvalProgress'
import './AiEvalPanel.css'

const clock = (sec: number): string => {
  const s = Math.max(0, Math.round(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = s % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`
}
const UI_LABEL: Record<string, string> = { busy: '在干活', idle: '停着', permission: '在等人点权限框', unknown: '看不出' }

export function AiEvalProgressPanel(): ReactElement | null {
  const p = useAiEvalProgress()
  const [, tick] = useState(0)
  // 主进程推来的进度（每一步、日志、计数；按了停止快捷键）：整个应用只订阅这一处
  useEffect(() => window.desktop.onAiEvalProgress((event) => useAiEvalProgress.getState().fromMain(event)), [])
  useEffect(() => {
    if (!p.running) return
    const t = window.setInterval(() => tick((n) => n + 1), 1000)
    return () => window.clearInterval(t)
  }, [p.running])
  if (!p.open || p.hidden) return null
  const now = Date.now()
  const totalSec = p.startedAt ? (now - p.startedAt) / 1000 : 0
  const pct = p.total ? Math.min(100, Math.round(((Math.max(0, p.index - (p.running ? 1 : 0))) / p.total) * 100)) : 0
  return (
    <div className="ai-eval-panel" role="status" aria-live="polite">
      <div className="ai-eval-panel__head">
        <strong>{p.title || 'AI 剪辑大测评'}</strong>
        {p.running ? (
          <button type="button" className="btn is-danger" disabled={p.cancelRequested} onClick={() => useAiEvalProgress.getState().requestCancel()}>
            {p.cancelRequested ? '正在停止…' : '停止'}
          </button>
        ) : (
          <button type="button" className="btn" onClick={() => useAiEvalProgress.getState().close()}>
            关闭
          </button>
        )}
      </div>
      <div className="ai-eval-panel__who">
        {p.client}
        {p.total ? ` · 第 ${Math.max(1, p.index)} / ${p.total} 位` : ''}
        {p.model ? `「${p.model}」` : ''}
      </div>
      <div className="ai-eval-panel__bar" aria-hidden="true">
        <i style={{ width: `${pct}%` }} />
      </div>
      <div className="ai-eval-panel__phase">{p.phase}</div>
      <div className="ai-eval-panel__stats">
        <span>这一位剪了 {clock(p.elapsedSec)}</span>
        <span>总用时 {clock(totalSec)}</span>
        <span>
          调用 {p.calls} 次{p.failed ? `（失败 ${p.failed}）` : ''}
        </span>
        {p.asks ? <span>追问 {p.asks} 次</span> : null}
        {p.ui ? <span>客户端{UI_LABEL[p.ui] ?? p.ui}</span> : null}
      </div>
      {p.lines.length ? (
        <ul className="ai-eval-panel__log">
          {p.lines.slice(-8).map((line, i) => (
            <li key={`${line.at}-${i}`}>
              {new Date(line.at).toLocaleTimeString('zh-CN', { hour12: false })} {line.text}
            </li>
          ))}
        </ul>
      ) : null}
      {p.running ? (
        <div className="ai-eval-panel__hint">跑的时候会抢键盘鼠标，先别动电脑；按 {AI_EVAL_STOP_KEYS_LABEL} 随时停止。</div>
      ) : (
        <div className={`ai-eval-panel__summary ${p.ok ? 'is-ok' : 'is-bad'}`}>{p.summary}</div>
      )}
    </div>
  )
}
