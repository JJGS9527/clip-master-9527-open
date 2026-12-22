/**
 * 快捷工作流（实验功能）在主窗口里的横幅：正在跑第几条、哪一步；跑的时候盖一层透明遮罩锁住编辑（只能看、播放），
 * 横幅上能暂停 / 继续 / 打开工作流窗口。上次没跑完的一批，重开软件后在这里提示继续。
 */
import type { ReactElement } from 'react'
import { NODE_SPECS } from '../../../shared/quickFlow'
import { useQuickFlow } from '../store/quickFlowStore'
import { openQuickFlowWindow } from '../lib/quickFlow/bridge'
import { pauseBatch, resumeBatch } from '../lib/quickFlow/runner'
import { runCommand } from '../lib/shortcuts/dispatcher'

export function QuickFlowBanner(): ReactElement | null {
  const batch = useQuickFlow((s) => s.batch)
  const locked = useQuickFlow((s) => s.locked)
  // batch 是同一个对象，靠版本号重画
  useQuickFlow((s) => s.rev)
  if (!batch || batch.status === 'done' || batch.status === 'stopped') return null
  const order = batch.tasks.filter((t) => t.enabled !== false)
  const curTask = order.find((t) => t.id === batch.current?.taskId)
  const curNode = batch.flow.nodes.find((n) => n.id === batch.current?.nodeId)
  const index = curTask ? order.indexOf(curTask) + 1 : order.filter((t) => t.status === 'done' || t.status === 'failed').length
  const waiting = order.some((t) => t.status === 'waiting')
  const label =
    batch.status === 'paused'
      ? `快捷工作流「${batch.flow.name}」已暂停（${index}/${order.length}）`
      : waiting
        ? `快捷工作流「${batch.flow.name}」第 ${index}/${order.length} 条「${curTask?.name ?? ''}」做完「${curNode ? NODE_SPECS[curNode.kind].label : ''}」，等你确认`
        : `快捷工作流「${batch.flow.name}」正在跑第 ${index}/${order.length} 条「${curTask?.name ?? ''}」· ${curNode ? NODE_SPECS[curNode.kind].label : '准备中'}${batch.status === 'pausing' ? '（这一步做完就停）' : ''}`
  return (
    <>
      {locked ? <div className="qf-lock" title="快捷工作流正在跑：编辑操作暂时锁住，可以看、播放（空格），要改先点横幅上的「暂停」" /> : null}
      <div className={`qf-banner${locked ? ' qf-banner--locked' : ''}`}>
        <span className="qf-banner__text">{label}</span>
        <button type="button" className="btn" onClick={() => runCommand('play.toggle')}>
          播放 / 暂停
        </button>
        {batch.status === 'paused' ? (
          <button type="button" className="btn primary" onClick={() => resumeBatch()}>
            继续
          </button>
        ) : batch.status === 'running' && !waiting ? (
          <button type="button" className="btn" onClick={() => pauseBatch()}>
            暂停
          </button>
        ) : null}
        <button type="button" className="btn" onClick={() => openQuickFlowWindow()}>
          {waiting ? '去确认' : '打开工作流窗口'}
        </button>
      </div>
    </>
  )
}
