import { useEffect } from 'react'
import { useShortcuts } from '../store/shortcutStore'
import { MaximizeButton, useMaximized } from './MaximizeButton'
import { ShortcutEditor } from './ShortcutEditor'

/**
 * 打开弹窗之前拿着焦点的元素。必须在 setOpen(true) 的那一刻记（zustand 的订阅是同步的）：
 * 等弹窗渲染出来，搜索框的 autoFocus 已经把焦点抢走了，effect 里读到的就是搜索框自己。
 */
let focusBeforeOpen: HTMLElement | null = null
useShortcuts.subscribe((state, prev) => {
  if (state.open && !prev.open) {
    focusBeforeOpen = document.activeElement instanceof HTMLElement ? document.activeElement : null
  }
})

/**
 * 「帮助 → 快捷键」弹窗（F1 / Ctrl+/ 也能开）。内容就是快捷键编辑器：查、搜、改都在这里。
 *
 * 开着的时候全局快捷键整体让开（分发器认 aria-modal），Esc / F1 关掉；
 * 关掉后焦点还给打开前的地方（比如时间线），接着按快捷键不用再点一下。
 */
export function ShortcutsDialog() {
  const open = useShortcuts((s) => s.open)
  const setOpen = useShortcuts((s) => s.setOpen)
  const [maximized, toggleMaximized] = useMaximized('dialog:shortcuts')

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent): void => {
      // 编辑器录制键位时在捕获阶段就拦掉了，到不了这里；搜索框里有字时 Esc 先清空（它会 preventDefault）
      if (event.defaultPrevented) return
      if (event.key === 'Escape' || event.key === 'F1') {
        event.preventDefault()
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      const back = focusBeforeOpen
      focusBeforeOpen = null
      // 这里执行时弹窗的 DOM 已经卸掉了（effect 清理在提交之后），直接还焦点
      if (back?.isConnected) back.focus({ preventScroll: true })
    }
  }, [open, setOpen])

  if (!open) return null
  return (
    <div
      className="music-dialog__backdrop"
      // 按下就落在背景上才关：在搜索框里拖选文字拖出了弹窗，不该算「点了背景」
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) setOpen(false)
      }}
    >
      <div
        className={`kbs-dialog${maximized ? ' is-max' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="kbs-dialog-title"
      >
        <header
          className="kbs-dialog__head"
          onDoubleClick={(event) => {
            if (!(event.target as HTMLElement).closest('button, input')) toggleMaximized()
          }}
        >
          <strong id="kbs-dialog-title">快捷键</strong>
          <span className="hint">点「＋」或已有的键位就能改；改动立即生效、自动保存</span>
          <MaximizeButton maximized={maximized} onToggle={toggleMaximized} />
          <button type="button" className="btn" onClick={() => setOpen(false)}>
            关闭
          </button>
        </header>
        <ShortcutEditor variant="dialog" />
      </div>
    </div>
  )
}
