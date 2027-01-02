import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ProgramUpdate, UpdateCommand, UpdatePhase } from '../../../shared/programUpdate'
import './programUpdates.css'

const openEvent = 'clip-master:show-update'
export function openProgramUpdates(): void {
  window.dispatchEvent(new Event(openEvent))
}
const heading: Record<UpdatePhase, string> = {
  idle: '管理软件更新',
  checking: '正在检查正式版本',
  current: '已是最新版本',
  available: '发现新版本',
  downloading: '正在下载增量包',
  paused: '下载已暂停',
  verifying: '正在校验更新包',
  ready: '更新已准备好',
  installing: '正在准备重启',
  error: '更新未完成',
  manual: '需要完整便携包'
}
function size(n: number) {
  if (n < 1024) return n + ' B'
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB'
  return (n / 1024 / 1024).toFixed(2) + ' MB'
}
export function ProgramUpdates() {
  const modal = useRef<HTMLDialogElement>(null)
  const [state, setState] = useState<ProgramUpdate>()
  const [visible, show] = useState(false)
  const [dismissed, dismiss] = useState('')
  const [failed, setFailed] = useState(false)
  function run(action: UpdateCommand) {
    setFailed(false)
    void window.desktop.programUpdate
      .command(action)
      .then(setState)
      .catch(() => setFailed(true))
  }
  useEffect(() => {
    const api = window.desktop?.programUpdate
    if (!api) return
    const reveal = () => {
      show(true)
      run('read')
    }
    window.addEventListener(openEvent, reveal)
    const off = api.subscribe(setState)
    run('read') // marks this renderer mounted for the external update helper
    return () => {
      off()
      window.removeEventListener(openEvent, reveal)
    }
  }, [])
  useEffect(() => {
    const node = modal.current
    if (!node) return
    if (visible && !node.open) node.showModal()
    if (!visible && node.open) node.close()
  }, [visible])
  const phase = state?.phase ?? 'idle'
  const busy = ['checking', 'verifying', 'installing', 'downloading'].includes(phase)
  const percent = state?.size ? Math.min(100, (state.downloaded / state.size) * 100) : 0
  const target = state?.target || state?.latest
  const notice = target + '-' + phase
  const hide = () => {
    show(false)
    dismiss(notice)
  }
  const notify =
    state?.online &&
    state.packaged &&
    !visible &&
    (phase === 'available' || phase === 'ready') &&
    dismissed !== notice
  return createPortal(
    <>
      {notify && (
        <div className="program-update-toast" role="status">
          <button onClick={() => show(true)}>
            {phase === 'ready' ? '更新已就绪' : '有新版本'} · {target}　查看
          </button>
          <button aria-label="稍后提醒" onClick={() => dismiss(notice)}>
            ×
          </button>
        </div>
      )}
      <dialog
        ref={modal}
        className="program-update"
        aria-labelledby="program-update-title"
        onCancel={(e) => {
          e.preventDefault()
          hide()
        }}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <header>
          <strong id="program-update-title">软件更新</strong>
          <button type="button" aria-label="关闭软件更新" onClick={hide}>
            ×
          </button>
        </header>
        {failed && <p role="alert">暂时无法连接更新工具，请重新打开此窗口。</p>}
        {state && (
          <>
            <section className="program-update-body">
              <div className="program-update-line">
                <div aria-live="polite">
                  <h3>
                    {!state.packaged
                      ? '当前为开发环境'
                      : !state.online && phase === 'idle'
                        ? '导入专业版增量包'
                        : heading[phase]}
                  </h3>
                  <div className="program-update-version">
                    当前版本 {state.current}
                    {target && target !== state.current && (
                      <>
                        　→　<b>{target}</b>
                      </>
                    )}
                    {state.size > 0 && <span>　·　增量包 {size(state.size)}</span>}
                  </div>
                </div>
                {state.online && (
                  <button className="btn" disabled={!state.packaged || busy} onClick={() => run('check')}>
                    检查更新
                  </button>
                )}
              </div>
              {!state.packaged && <p>请使用 Windows 64 位正式便携版更新。</p>}
              {state.packaged && phase === 'idle' && (
                <p>
                  {state.online
                    ? '通过 GitHub 获取正式版本，并在本地验证发布签名。'
                    : '选择与当前版本匹配的专业版 .kbu 文件。此版本暂未开启在线下载。'}
                </p>
              )}
              {state.target && state.latest && state.latest !== state.target && (
                <p>最新版本为 {state.latest}。请先完成当前步骤，重启后再检查后续更新。</p>
              )}
              {state.notes && <div className="program-update-notes">{state.notes}</div>}
              {state.size > 0 && (phase === 'downloading' || phase === 'paused' || phase === 'error') && (
                <div className="program-update-progress">
                  <progress value={percent} max={100} aria-label="更新包下载进度" />
                  <span>
                    {size(state.downloaded)} / {size(state.size)}　{Math.floor(percent)}%
                  </span>
                </div>
              )}
              {state.message && (
                <p className={phase === 'error' ? 'program-update-error' : ''} role="status">
                  {state.message}
                </p>
              )}
              {phase === 'ready' && <p>已通过签名和完整性校验。确认后会先保存工程，再重启安装。</p>}
              {state.online && state.packaged && (
                <div className="program-update-options">
                  <label>
                    <input
                      type="checkbox"
                      disabled={busy}
                      checked={state.autoCheck}
                      onChange={(e) => run({ autoCheck: e.target.checked })}
                    />
                    每天自动检查一次
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      disabled={busy || !state.autoCheck}
                      checked={state.autoDownload && state.autoCheck}
                      onChange={(e) => run({ autoDownload: e.target.checked })}
                    />
                    有更新时在后台下载，安装前询问我
                  </label>
                  {state.checkedAt && (
                    <small>上次检查　{new Date(state.checkedAt).toLocaleString('zh-CN', { hour12: false })}</small>
                  )}
                </div>
              )}
            </section>
            <footer>
              <button className="btn" disabled={!state.packaged || busy} onClick={() => run('import')}>
                导入增量包…
              </button>
              <span />
              {phase === 'downloading' && (
                <button className="btn" onClick={() => run('pause')}>
                  暂停下载
                </button>
              )}
              <button className="btn" onClick={hide}>
                {phase === 'downloading' ? '后台下载' : '稍后'}
              </button>
              {state.canResume && state.online && !busy && (
                <button className="btn program-update-primary" onClick={() => run('download')}>
                  {state.downloaded ? '继续下载' : '下载增量包'}
                </button>
              )}
              {phase === 'ready' && (
                <button className="btn program-update-primary" onClick={() => run('install')}>
                  保存并重启更新
                </button>
              )}
            </footer>
          </>
        )}
      </dialog>
    </>,
    document.body
  )
}
