import { setTimeout as delay } from 'node:timers/promises'
import type { DesktopCommand, DesktopNode, DesktopPage, DesktopUi } from './douyinUi'

type Reply = Partial<DesktopPage>
export type DesktopTransport = {
  call(op: DesktopCommand | 'scan' | 'rebind', node?: DesktopNode, text?: string, binding?: string): Promise<Reply>
  close(): void
}

const transient = (e: unknown): boolean => (e as { disconnected?: boolean })?.disconnected === true
const stale = (error: string): Error => Object.assign(new Error(error), { stale: true, dispatched: false })

/** 进程断开只恢复原窗口及读取。命令即使没有返回也绝不在新进程里自动重放。 */
export async function useConnection<T>(
  connect: () => DesktopTransport, signal: AbortSignal, run: (ui: DesktopUi) => Promise<T>
): Promise<T> {
  signal.throwIfAborted()
  let host = connect()
  let binding = ''
  let dropped = false
  let restarts = 0
  let onRecovery: ((note: string) => void) | undefined
  let latest: DesktopNode[] = []
  async function scan(): Promise<DesktopPage> {
    latest = []
    for (;;) {
      signal.throwIfAborted()
      try {
        if (dropped) {
          if (!binding || restarts >= 2) throw new Error('原窗口读取中断，已停止，未重放操作')
          host.close()
          onRecovery?.('读取超时 · 仅重连原窗口 ' + (++restarts) + '/2')
          await delay(250 * restarts, undefined, { signal })
          host = connect()
          const result = await host.call('rebind', undefined, undefined, binding)
          if (result.binding !== binding) throw new Error('原工作窗口已变化，已停止')
          dropped = false
        }
        const p = await host.call('scan')
        if (binding && p.binding !== binding) throw new Error('抖音窗口与任务不一致，已停止')
        if (!Array.isArray(p.nodes) || !p.url) throw stale('抖音正在切换页面，请稍候')
        latest = p.nodes
        return p as DesktopPage
      } catch (e) {
        signal.throwIfAborted()
        if (!transient(e) || !binding || restarts >= 2) throw e
        dropped = true
      }
    }
  }
  async function act(op: DesktopCommand, node?: DesktopNode, text?: string): Promise<void> {
    signal.throwIfAborted()
    if (dropped || node && latest[node.index] !== node) throw stale('页面已重建，请重新定位控件')
    try {
      const answer = await host.call(op, node, text)
      if (answer.binding && binding !== answer.binding) {
        binding = answer.binding
        latest = []
      }
    } catch (e) {
      if (transient(e)) {
        dropped = true
        Object.assign(e as Error, { dispatched: true })
      }
      throw e
    }
  }
  try {
    return await run({ scan, act, onRecovery: cb => { onRecovery = cb } })
  } finally {
    host.close()
  }
}
