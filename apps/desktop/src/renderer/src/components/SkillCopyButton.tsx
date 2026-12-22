/**
 * 「用这个技能 / 用这个风格」旁边的「复制」：把用法写成一段话放进剪贴板，拿去豆包等接了 MCP 连接器的 AI 工具里用（见 lib/skillCopy.ts）。
 * 点完按钮上显示「已复制」一会儿，状态栏另有一句说明。
 */
import { useEffect, useRef, useState, type ReactElement } from 'react'
import { copySkillText } from '../lib/skillCopy'
import { useEditor } from '../store'

const FLASH_MS = 1600

export function SkillCopyButton({
  text,
  what,
  className = 'btn btn--mini'
}: {
  /** 点的时候才生成（风格多的技能列表里不用每张卡都先拼一遍） */
  text: () => string
  /** 状态栏里怎么称呼它：「多层版式 · 上下分屏」 */
  what: string
  className?: string
}): ReactElement {
  const [done, setDone] = useState(false)
  const timer = useRef<number | null>(null)
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
    },
    []
  )
  return (
    <button
      type="button"
      className={`${className} skill-copy${done ? ' is-done' : ''}`}
      title={`复制「${what}」的用法：粘到豆包、千问办公、Kimi 等接了本软件 MCP 连接器的 AI 工具里，补上素材和要求就能照这个剪`}
      onClick={(event) => {
        // 卡片、列表行本身也能点（打开预览 / 选中技能）：复制不触发它们
        event.stopPropagation()
        void copySkillText(text(), what, (message) => useEditor.getState().setStatus(message)).then((ok) => {
          if (!ok) return
          setDone(true)
          if (timer.current !== null) window.clearTimeout(timer.current)
          timer.current = window.setTimeout(() => setDone(false), FLASH_MS)
        })
      }}
    >
      {done ? '已复制' : '复制'}
    </button>
  )
}
