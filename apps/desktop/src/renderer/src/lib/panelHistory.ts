import { previewLog } from '@kb/preview-engine'
import { currentPointerGesture, type HistoryResult } from './history'

/**
 * 面板自己的撤销栈（AI 画布…）：不在工程里的编辑对象用它，和时间线的全局历史互不干扰。
 *
 * 和 history.ts 的区别：那边订阅 editor store、自动压栈；这里由 action 在**改之前**显式调 checkpoint ——
 * 面板 store 里混着大量后台写入（出图进度、生成结果、轮询状态），自动订阅会把它们全记成「编辑」。
 *
 * 合并规则与全局历史一致：同键的连续变更在 600ms 内合成一步；鼠标一直按着（同一次拖动）不受时间限制，
 * 换了一次按下就另起一步。
 */
export type PanelHistory<S> = {
  /** 改之前调：把当前状态记成「这一步之前」 */
  checkpoint: (label: string, current: S, options?: { coalesceKey?: string; coalesceMs?: number }) => void
  /** 撤销：返回要恢复的状态（调用方负责写回）；没得撤返回 null */
  undo: (current: S) => { label: string; state: S } | null
  redo: (current: S) => { label: string; state: S } | null
  clear: () => void
  depth: () => { past: number; future: number }
}

type Entry<S> = { label: string; state: S; at: number; key?: string; gesture?: number }

export function createPanelHistory<S>(name: string, max = 60): PanelHistory<S> {
  let past: Array<Entry<S>> = []
  let future: Array<Entry<S>> = []
  return {
    checkpoint(label, current, options) {
      const now = performance.now()
      const gesture = currentPointerGesture()
      const top = past[past.length - 1]
      const key = options?.coalesceKey
      if (top && key && top.key === key) {
        const sameDrag = gesture !== undefined && top.gesture === gesture
        const otherDrag = gesture !== undefined && top.gesture !== undefined && top.gesture !== gesture
        if (!otherDrag && (sameDrag || now - top.at <= (options?.coalesceMs ?? 600))) {
          top.at = now
          if (gesture !== undefined) top.gesture = gesture
          future = []
          return
        }
      }
      past.push({ label, state: current, at: now, key, gesture })
      if (past.length > max) past.splice(0, past.length - max)
      if (future.length) future = []
      previewLog.debug(`history:${name}`, `记一步：${label}`, { 栈深: past.length })
    },
    undo(current) {
      const entry = past.pop()
      if (!entry) return null
      future.push({ label: entry.label, state: current, at: performance.now() })
      previewLog.info(`history:${name}`, `撤销：${entry.label}`, { 剩余可撤销: past.length })
      return { label: entry.label, state: entry.state }
    },
    redo(current) {
      const entry = future.pop()
      if (!entry) return null
      past.push({ label: entry.label, state: current, at: performance.now() })
      previewLog.info(`history:${name}`, `重做：${entry.label}`, { 剩余可重做: future.length })
      return { label: entry.label, state: entry.state }
    },
    clear() {
      past = []
      future = []
    },
    depth() {
      return { past: past.length, future: future.length }
    }
  }
}

// ---------------------------------------------------------------------------
// 撤销域：Ctrl+Z 按用户所在的面板分派
// ---------------------------------------------------------------------------

export type UndoDomain = { undo: () => HistoryResult; redo: () => HistoryResult }

const domains = new Map<string, UndoDomain>()

/**
 * 自带撤销的面板在根元素上标 `data-undo-domain="名字"`，并在这里登记。
 *
 * 原来 Ctrl+Z 是全局命令：焦点在 AI 画布里按，撤掉的是时间线上一步用户看不见的编辑，
 * 画布里刚删的节点却回不来。现在先看用户在哪个面板（快捷键分发器给的 target），落在登记过的域里就交给它。
 */
export function registerUndoDomain(name: string, domain: UndoDomain): () => void {
  domains.set(name, domain)
  return () => {
    if (domains.get(name) === domain) domains.delete(name)
  }
}

export function undoDomainOf(target: Element | null | undefined): UndoDomain | null {
  const name = target?.closest?.('[data-undo-domain]')?.getAttribute('data-undo-domain')
  return name ? (domains.get(name) ?? null) : null
}
