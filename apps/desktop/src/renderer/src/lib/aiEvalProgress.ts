/**
 * AI 剪辑大测评的进度（测评进度面板 AiEvalProgressPanel 读它）：现在第几位、哪一步、用了多久、调用几次、日志最后几行、要不要停。
 * 写它的：渲染进程这一圈（aiEvalRun.ts：每位开始 / 存工程 / 录时间线回放 / 出测评片）和主进程推来的 aiEval:progress（每一步、每行日志、每 2 秒的计数）。
 * 只在内存里。
 */
import { create } from 'zustand'
import type { AiEvalProgressEvent } from '../../../shared/aiClients'

export type AiEvalLine = { at: number; text: string }

type State = {
  open: boolean
  running: boolean
  title: string
  client: string
  index: number
  total: number
  model: string
  phase: string
  startedAt: number
  contestantStartedAt: number
  elapsedSec: number
  calls: number
  failed: number
  asks: number
  ui: string
  lines: AiEvalLine[]
  cancelRequested: boolean
  summary: string
  ok: boolean
  /** 录时间线回放时先收起面板（它浮在时间线右下角，会被录进去，2026-12-11），录完再放出来 */
  hidden: boolean
  setHidden: (hidden: boolean) => void
  /** 一键任务「AI 剪辑大测评」的设置窗口开着 */
  setupOpen: boolean
  openSetup: () => void
  closeSetup: () => void
  /** 一次测评开始（ai_eval_run / make_glasses_ball_style2 auto 都走这里） */
  begin: (o: { title: string; total: number; client: string }) => void
  contestant: (index: number, model: string) => void
  setPhase: (phase: string) => void
  note: (text: string) => void
  fromMain: (event: AiEvalProgressEvent) => void
  requestCancel: () => void
  finish: (summary: string, ok: boolean) => void
  close: () => void
}

const MAX_LINES = 60

export const useAiEvalProgress = create<State>((set, get) => ({
  open: false,
  running: false,
  title: '',
  client: '',
  index: 0,
  total: 0,
  model: '',
  phase: '',
  startedAt: 0,
  contestantStartedAt: 0,
  elapsedSec: 0,
  calls: 0,
  failed: 0,
  asks: 0,
  ui: '',
  lines: [],
  cancelRequested: false,
  summary: '',
  ok: false,
  hidden: false,
  setHidden: (hidden) => set({ hidden }),
  setupOpen: false,
  openSetup: () => set({ setupOpen: true }),
  closeSetup: () => set({ setupOpen: false }),
  begin: (o) =>
    set({ open: true, running: true, title: o.title, client: o.client, total: o.total, index: 0, model: '', phase: '准备', startedAt: Date.now(), contestantStartedAt: 0, elapsedSec: 0, calls: 0, failed: 0, asks: 0, ui: '', lines: [], cancelRequested: false, summary: '', ok: false }),
  contestant: (index, model) => set({ index, model, phase: '准备', contestantStartedAt: Date.now(), elapsedSec: 0, calls: 0, failed: 0, asks: 0, ui: '' }),
  setPhase: (phase) => set({ phase }),
  note: (text) => set({ lines: [...get().lines, { at: Date.now(), text }].slice(-MAX_LINES) }),
  fromMain: (e) => {
    const patch: Partial<State> = {}
    if (e.phase) patch.phase = e.phase
    if (typeof e.elapsedSec === 'number') patch.elapsedSec = e.elapsedSec
    if (typeof e.calls === 'number') patch.calls = e.calls
    if (typeof e.failed === 'number') patch.failed = e.failed
    if (typeof e.asks === 'number') patch.asks = e.asks
    if (typeof e.ui === 'string') patch.ui = e.ui
    if (e.cancelRequested) patch.cancelRequested = true
    if (e.note) patch.lines = [...get().lines, { at: Date.now(), text: e.note }].slice(-MAX_LINES)
    set(patch)
  },
  requestCancel: () => {
    if (!get().running) return
    set({ cancelRequested: true, phase: '正在停止…' })
    void window.desktop.aiEvalCancel()
  },
  finish: (summary, ok) => set({ running: false, summary, ok, phase: ok ? '完成' : get().cancelRequested ? '已停止' : '没做完' }),
  close: () => {
    if (get().running) return
    set({ open: false })
  }
}))

/** 渲染进程这一圈每一步之前看一下：用户点了停止 / 按了快捷键就不再往下做 */
export function aiEvalCancelled(): boolean {
  return useAiEvalProgress.getState().cancelRequested
}

// 自检脚本（进度面板自检）从页面里读写进度用；只有进度数据，不涉及别的
if (typeof window !== 'undefined') (window as unknown as Record<string, unknown>).__kbAiEvalProgress = useAiEvalProgress
