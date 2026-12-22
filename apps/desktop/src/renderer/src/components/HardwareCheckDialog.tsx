import { useEffect, useRef, useState } from 'react'
import { HARDWARE_DEEP_ITEMS, type HardwareCheckItem, type HardwareCheckStatus, type HardwareDeepResult } from '../../../shared/hardwareCheck'
import './HardwareCheckDialog.css'

const LABEL: Record<HardwareCheckStatus, string> = {
  ready: '可用',
  limited: '部分可用',
  unavailable: '不可用',
  unverified: '待深度检测'
}

const DEEP_NAMES = new Set<string>(HARDWARE_DEEP_ITEMS)
const seconds = (ms: number): string => (ms / 1000).toFixed(1) + ' 秒'
const minutes = (ms: number): string => (ms >= 60_000 ? Math.floor(ms / 60_000) + ' 分 ' : '') + Math.round((ms % 60_000) / 1000) + ' 秒'

export function HardwareCheckDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [run, setRun] = useState(0)
  const [rows, setRows] = useState<HardwareCheckItem[] | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [copyMessage, setCopyMessage] = useState('')
  /** 深度检测：已出结果的项（按名字盖住普通检测的那一行）、正在跑的项、总结 */
  const [deep, setDeep] = useState<Map<string, HardwareCheckItem>>(new Map())
  const [deepRunning, setDeepRunning] = useState<string | null>(null)
  const [deepBusy, setDeepBusy] = useState(false)
  const [deepElapsed, setDeepElapsed] = useState(0)
  const [deepSummary, setDeepSummary] = useState<HardwareDeepResult | null>(null)
  const [cancelling, setCancelling] = useState(false)

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  useEffect(() => {
    let current = true
    setBusy(true)
    setError('')
    setCopyMessage('')
    setDeep(new Map())
    setDeepSummary(null)
    void window.desktop.hardwareCheck().then((result) => {
      if (current) setRows(result)
    }).catch((e: unknown) => {
      if (current) setError(e instanceof Error ? e.message : String(e))
    }).finally(() => {
      if (current) setBusy(false)
    })
    return () => { current = false }
  }, [run])

  useEffect(() => window.desktop.onHardwareDeepProgress((progress) => {
    setDeep(new Map(progress.items.map((entry) => [entry.name, entry])))
    setDeepRunning(progress.running)
    setDeepElapsed(progress.elapsedMs)
  }), [])

  const startDeep = (): void => {
    setDeepBusy(true)
    setCancelling(false)
    setDeep(new Map())
    setDeepSummary(null)
    setDeepElapsed(0)
    setCopyMessage('')
    setError('')
    void window.desktop.hardwareDeepCheck().then((result) => {
      setDeep(new Map(result.items.map((entry) => [entry.name, entry])))
      setDeepSummary(result)
    }).catch((e: unknown) => {
      setError(e instanceof Error ? e.message : String(e))
    }).finally(() => {
      setDeepBusy(false)
      setDeepRunning(null)
    })
  }

  const cancelDeep = (): void => {
    setCancelling(true)
    void window.desktop.hardwareDeepCancel()
  }

  const shown = rows?.map((row) => deep.get(row.name) ?? row) ?? null

  const copy = async (): Promise<void> => {
    if (!shown) return
    const report = ['剪辑高手9527 · 硬件自检' + (deepSummary ? `（含深度检测，用时 ${minutes(deepSummary.elapsedMs)}）` : ''), ...shown.map((row) =>
      [row.name + ' · ' + LABEL[row.status] + (row.ms != null ? ' · ' + seconds(row.ms) : ''), row.detail, row.action].filter(Boolean).join('\n')
    )].join('\n\n')
    try {
      await navigator.clipboard.writeText(report)
      setCopyMessage('已复制检查结果')
    } catch {
      setCopyMessage('复制失败，可以直接选择并复制表格内容。')
    }
  }

  const pendingDeep = shown?.some((row) => DEEP_NAMES.has(row.name) && !deep.has(row.name)) ?? false

  return (
    <dialog
      ref={dialog}
      className="hardware-check"
      aria-labelledby="hardware-check-title"
      onCancel={(event) => { event.preventDefault(); if (!deepBusy) onClose() }}
    >
      <header className="music-dialog__head">
        <strong id="hardware-check-title">硬件自检</strong>
        <button type="button" className="btn" autoFocus disabled={deepBusy} onClick={onClose}>关闭</button>
      </header>
      <div className="hardware-check__body">
        <p className="hint">
          普通检测只查引擎能否启动、模型文件在不在。「深度检测」让每项本地 AI 实际跑一次很短的推理（配音、转写、音乐、出图、抠像、对口型、听音、对话），
          逐项串行，大约要几分钟，跑完会关掉用过的模型服务、删掉测试文件。云端 API 在「API 配置」单独测试。
        </p>
        {busy && <p role="status">正在检测本机功能…</p>}
        {deepBusy && (
          <p role="status">
            {cancelling ? '正在取消，等当前这一项停下…' : `深度检测中：${deepRunning ?? '准备中'}…`}（已用 {minutes(deepElapsed)}，完成 {deep.size} / {HARDWARE_DEEP_ITEMS.length} 项）
          </p>
        )}
        {deepSummary && (
          <p className="hint" role="status">
            深度检测{deepSummary.cancelled ? '已取消' : '完成'}：{deepSummary.items.length} 项，用时 {minutes(deepSummary.elapsedMs)}。{deepSummary.cleanup}。
          </p>
        )}
        {error && <p role="alert">检查失败。{error}</p>}
        {shown && (
          <table className="hardware-check__table">
            <thead><tr><th scope="col">检查项目</th><th scope="col">结论</th><th scope="col">结果与处理办法</th></tr></thead>
            <tbody>
              {shown.map((row) => (
                <tr key={row.name}>
                  <th scope="row">{row.name}</th>
                  <td>
                    {deepRunning === row.name
                      ? <span className="hardware-check__result hardware-check__result--running">检测中…</span>
                      : <span className={'hardware-check__result hardware-check__result--' + row.status}>{LABEL[row.status]}</span>}
                    {row.ms != null && <div className="hint">{seconds(row.ms)}</div>}
                  </td>
                  <td>{row.detail}{row.action && <div className="hint">{row.action}</div>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <footer className="hardware-check__actions">
        <button type="button" className="btn" disabled={busy || deepBusy} onClick={() => setRun((current) => current + 1)}>重新检测</button>
        {deepBusy
          ? <button type="button" className="btn" disabled={cancelling} onClick={cancelDeep}>取消深度检测</button>
          : <button type="button" className="btn" disabled={busy || !rows} onClick={startDeep}>{deepSummary ? '再次深度检测' : '深度检测'}</button>}
        <button type="button" className="btn" disabled={!rows || busy || deepBusy} onClick={() => void copy()}>复制结果</button>
        <span className="hint" role="status">{copyMessage || (pendingDeep && !deepBusy && !busy ? '标着「待深度检测」的项点「深度检测」确认。' : '')}</span>
      </footer>
    </dialog>
  )
}
