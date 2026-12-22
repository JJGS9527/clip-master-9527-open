/**
 * 快捷工作流（实验功能）主窗口这边的状态：我的工作流（跟着电脑存）、正在跑的这一批（跟着工程存，重开能续跑）、
 * 输入拆出来等确认的任务表。执行在 lib/quickFlow/runner.ts，和窗口来回传在 lib/quickFlow/bridge.ts。
 */
import { create } from 'zustand'
import { BUILTIN_FLOWS, sanitizeFlow, type QfBatch, type QfFlow, type QfWindowState } from '../../../shared/quickFlow'
import { persistRead, persistWrite } from '../lib/storeLog'

const FLOWS_KEY = 'kb.quickFlow.flows.v1'
const BATCH_KEY = 'kb.quickFlow.batch.v1'

type QuickFlowState = {
  /** 我的工作流（内置的不存，每次从 BUILTIN_FLOWS 来） */
  userFlows: QfFlow[]
  batch: QfBatch | null
  /** batch 是同一个对象、执行队列直接改它：每改一次加 1，订阅者靠它知道变了 */
  rev: number
  draft: QfWindowState['draft'] | null
  message: string
  /** 正在跑（没暂停）：主窗口锁住只能看和播放 */
  locked: boolean
  allFlows: () => QfFlow[]
  saveFlow: (flow: QfFlow) => void
  deleteFlow: (id: string) => void
  setBatch: (batch: QfBatch | null) => void
  /** 改了 batch 里的任务 / 步骤后调：存盘 + 通知窗口 */
  touchBatch: () => void
  setDraft: (draft: QfWindowState['draft'] | null) => void
  setMessage: (message: string) => void
  setLocked: (locked: boolean) => void
}

function loadFlows(): QfFlow[] {
  const raw = persistRead<unknown[]>('quickFlow', FLOWS_KEY, [])
  return Array.isArray(raw) ? raw.map(sanitizeFlow).filter((f): f is QfFlow => Boolean(f)) : []
}

function loadBatch(): QfBatch | null {
  const raw = persistRead<QfBatch | null>('quickFlow', BATCH_KEY, null)
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.tasks) || !raw.flow) return null
  // 上次关软件时还在跑：重开后停在「暂停」，等用户点继续（不自己接着跑）
  if (raw.status === 'running' || raw.status === 'pausing') return { ...raw, status: 'paused', current: undefined }
  return raw
}

let saveTimer: ReturnType<typeof setTimeout> | null = null

export const useQuickFlow = create<QuickFlowState>((set, get) => ({
  userFlows: loadFlows(),
  batch: loadBatch(),
  rev: 0,
  draft: null,
  message: '',
  locked: false,
  allFlows: () => [...BUILTIN_FLOWS, ...get().userFlows],
  saveFlow: (flow) => {
    const clean = sanitizeFlow(flow)
    if (!clean) return
    const list = get().userFlows.filter((f) => f.id !== clean.id)
    const next = [...list, clean]
    set({ userFlows: next })
    persistWrite('quickFlow', FLOWS_KEY, JSON.stringify(next))
  },
  deleteFlow: (id) => {
    const next = get().userFlows.filter((f) => f.id !== id)
    set({ userFlows: next })
    persistWrite('quickFlow', FLOWS_KEY, JSON.stringify(next))
  },
  setBatch: (batch) => {
    set({ batch, rev: get().rev + 1 })
    persistWrite('quickFlow', BATCH_KEY, JSON.stringify(batch))
  },
  touchBatch: () => {
    // 不换对象（执行队列手里拿的就是这一个），只加版本号；存盘节流（一步里会改好几次）
    set({ rev: get().rev + 1 })
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(() => persistWrite('quickFlow', BATCH_KEY, JSON.stringify(get().batch)), 400)
  },
  setDraft: (draft) => set({ draft }),
  setMessage: (message) => set({ message }),
  setLocked: (locked) => set({ locked })
}))
