import { useEffect, useRef, useState, type InputHTMLAttributes, type ReactElement } from 'react'
import { previewLog } from '@kb/preview-engine'
import { trialEdit } from '../store'
import { endTrialPreview, showTrialProject } from '../lib/trialPreview'

/** 两次预览之间至少空出的时间。预览很轻时约等于每帧一次 */
const MIN_GAP_MS = 16
/** 单次预览（含它引发的重渲染）超过这个耗时，会记到诊断报告的「超预算」里 */
const STEP_BUDGET_MS = 33

/**
 * 预览闸门：同一时刻只有一次在跑；跑完之后至少空出「这次的耗时」（且不少于 MIN_GAP_MS）再跑下一次，
 * 期间到来的值只留最新的一个。主线程至少有一半时间留给取色弹窗：预览轻时几乎每帧都更新，重时自动降频。
 */
function createGate(): {
  push: (value: string, run: (value: string) => void) => void
  cancel: () => void
} {
  let pending: { value: string; run: (value: string) => void } | null = null
  let timer: number | null = null
  let busy = false
  let readyAt = 0

  const schedule = (): void => {
    if (!pending || busy || timer !== null) return
    timer = window.setTimeout(step, Math.max(0, readyAt - performance.now()))
  }

  function step(): void {
    timer = null
    const job = pending
    if (!job) return
    pending = null
    busy = true
    const started = performance.now()
    try {
      job.run(job.value)
    } finally {
      // 写 store 引发的重渲染在微任务里冲刷：用一个宏任务把它也算进这一次的耗时
      window.setTimeout(() => {
        const now = performance.now()
        const cost = now - started
        previewLog.record('ui:color.step', cost, STEP_BUDGET_MS)
        busy = false
        readyAt = now + Math.max(MIN_GAP_MS, cost)
        schedule()
      }, 0)
    }
  }

  return {
    push: (value, run) => {
      pending = { value, run }
      schedule()
    },
    cancel: () => {
      pending = null
      if (timer !== null) window.clearTimeout(timer)
      timer = null
    }
  }
}

/**
 * 一次取色（弹窗打开 → 拖来拖去 → 关掉）：
 * - preview：调用方给了 onPreview（3D 页的草稿），拖动中走它；
 * - trial：在 editor store 上试改（trialEdit），试改出来的工程交给剪辑页预览画；
 * - commit：onChange 写的不是工程（封面、设置、组件自己的状态），拖动中节流直接写。
 */
type Session = {
  /** 打开时的值：最后和它一样就什么都不写 */
  start: string
  /** 最新回传的值 */
  last: string
  /** 最后一次真写进去的值（commit 模式） */
  written: string | null
  mode: 'preview' | 'trial' | 'commit' | null
  /** 打开时的写入 / 预览回调：取色期间换了选中片段，也只写回原来那个 */
  onChange: (value: string) => void
  onPreview?: (value: string) => void
  onPreviewCancel?: () => void
}

type ColorInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'defaultValue' | 'onChange'> & {
  /** 当前生效的颜色（#rrggbb），通常来自 store */
  value: string
  /** 写入一个新颜色：取色弹窗关掉（或失焦）时写一次；拖动中不写（预览见 onPreview） */
  onChange: (value: string) => void
  /**
   * 拖动中的实时预览（节流：预览轻时每帧一次，重时自动降频），不进撤销。
   * 不传 = 自动：onChange 是改工程的 editor action 时，拖动中在 store 上试改、只让剪辑页预览画；
   * onChange 改的是别的（封面、设置、组件自己的状态）时，拖动中节流直接写。
   */
  onPreview?: (value: string) => void
  /** 给了 onPreview 时：拖完值和打开时一样（不会调 onChange），预览该还原了 */
  onPreviewCancel?: () => void
}

/**
 * 颜色框。属性面板、字幕面板、3D 页节点属性里的 `<input type="color">` 都用它。
 *
 * 为什么不直接 `<input type="color" onChange={写 store}>`：
 * Electron 用的是 Chromium 自带的取色弹窗，拖动色板 / 色相条时**每个 pointermove 都派发一次 input**，
 * 而弹窗和编辑器页面跑在同一个渲染进程主线程上，input 是在弹窗的指针事件里同步派发的。
 * 每写一次 store，订阅整份工程的面板（时间线、属性面板、3D 页的节点属性…）都要同步整体重渲染，
 * 这一串跑完之前弹窗处理不了下一个 pointermove、也画不出光标，表现就是拖着取色一顿一顿的
 * （开发模式实测：时间线 80 条字幕时拖 2 秒有 1 秒多的长任务；3D 页每一下 40ms 上下）。
 * 数值滑杆走的是同一条写入路径，但值按 step 量化，变的次数少得多；色板是二维的，几乎每移一个像素都是新颜色。
 *
 * 做法：
 * - 弹窗回传的值先进本地草稿，输入框受控于草稿，直到这次取色结束 —— 别的重渲染拿 store 里的旧值也拽不回弹窗；
 * - 拖动中只做预览（见 Session 的三种模式），走 createGate 节流；
 * - 弹窗关掉（原生 change）、失焦或组件卸载时结束这次取色：值变了才调一次 onChange —— 一次取色一步撤销，
 *   撤销回到打开弹窗之前；
 * - 每次预览的耗时记在 `ui:color.step`（诊断报告可见）。
 */
export function ColorInput({ value, onChange, onPreview, onPreviewCancel, ...rest }: ColorInputProps): ReactElement {
  const [draft, setDraft] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [gate] = useState(createGate)
  const sessionRef = useRef<Session | null>(null)
  const valueRef = useRef(value)
  valueRef.current = value

  const step = (next: string): void => {
    const session = sessionRef.current
    if (!session) return
    if (session.onPreview) {
      session.mode = 'preview'
      session.onPreview(next)
      return
    }
    if (session.mode === 'commit') {
      session.onChange(next)
      session.written = next
      return
    }
    const trial = trialEdit(() => session.onChange(next))
    if (trial.leaked || !trial.project) {
      // 试改没改出工程（写的是别的 store / 组件状态，已经真写了），或者绕过试改直接写进了 store：以后都直接写
      session.mode = 'commit'
      session.written = next
      if (!trial.leaked && !trial.project) previewLog.debug('ui', '取色：onChange 不改工程，拖动中改为节流直接写', {})
      return
    }
    session.mode = 'trial'
    showTrialProject(trial.project)
  }

  /** 结束这次取色：值变了就真写一次，预览收回去 */
  const finish = (): void => {
    const session = sessionRef.current
    if (!session) return
    sessionRef.current = null
    gate.cancel()
    const final = session.last
    const changed = final !== session.start
    try {
      if (session.mode === 'commit') {
        if (session.written !== final) session.onChange(final)
      } else if (changed) {
        session.onChange(final)
      } else if (session.mode === 'preview') {
        session.onPreviewCancel?.()
      }
    } finally {
      if (session.mode === 'trial') endTrialPreview()
      setDraft(null)
    }
  }
  const finishRef = useRef(finish)
  finishRef.current = finish

  useEffect(() => {
    const input = inputRef.current
    if (!input) return
    // React 的 onChange 对 color 框监听的是 input 事件；弹窗关闭时那次原生 change、失焦得自己挂
    const end = (): void => finishRef.current()
    input.addEventListener('change', end)
    input.addEventListener('blur', end)
    return () => {
      input.removeEventListener('change', end)
      input.removeEventListener('blur', end)
      finishRef.current()
    }
  }, [])

  return (
    <input
      {...rest}
      ref={inputRef}
      type="color"
      value={draft ?? value}
      onChange={(event) => {
        const next = event.target.value
        let session = sessionRef.current
        if (!session) {
          session = { start: valueRef.current, last: next, written: null, mode: null, onChange, onPreview, onPreviewCancel }
          sessionRef.current = session
        }
        session.last = next
        setDraft(next)
        gate.push(next, step)
      }}
    />
  )
}
