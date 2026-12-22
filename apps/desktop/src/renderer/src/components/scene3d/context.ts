import type { Scene3d, Timeline } from '@kb/project-schema'
import { createContext, useContext } from 'react'
import type { PortType } from '../../lib/scene3dGraph'
import type { Scene3dSession } from './session'

/**
 * 打开「添加节点」菜单：from = 谁打开的（节点区的「+」/ Shift+A / 拖线落空，视口的 Shift+A）。
 * port = 从插口拖线落到空白处：只列能接上这个插口的节点，选了就接上。
 */
export type AddMenuRequest = {
  clientX: number
  clientY: number
  from: 'nodes' | 'viewport' | 'button'
  /** 新节点放在节点区的哪儿（节点坐标）；不给就放在节点区视图中间 */
  at?: { x: number; y: number }
  port?: { node: string; port: string; dir: 'in' | 'out'; type: PortType }
}

/** 3D合成页里各块共用的东西：正在编辑哪一个、它现在的节点图（草稿优先）、画面尺寸、片段长度、输出引擎 */
export type Scene3dCtx = {
  timelineId: string
  hostClipId: string | null
  graph: Scene3d
  child: Timeline
  /** 画面尺寸；fps 给求值用（云飘、雨雪下落按秒算） */
  size: { width: number; height: number; fps?: number }
  /** 片段长度（帧） */
  length: number
  fps: number
  session: Scene3dSession | null
  openAddMenu: (request: AddMenuRequest) => void
}

export const Scene3dContext = createContext<Scene3dCtx | null>(null)

export function useScene3dCtx(): Scene3dCtx {
  const ctx = useContext(Scene3dContext)
  if (!ctx) throw new Error('3D合成页的组件要放在 Scene3dPage 里')
  return ctx
}

/** 不随节点图变的那部分（拖数值、取色时草稿一直在变，节点图跟着变；这些不变） */
export type Scene3dStatic = Omit<Scene3dCtx, 'graph'>

export const Scene3dStaticContext = createContext<Scene3dStatic | null>(null)

/**
 * 只要正在编辑哪一个、画面尺寸、长度这些（不要节点图）的组件用这个：节点图变了它不跟着重渲染。
 * 属性面板的参数行用它 —— 拖数值、拖取色时草稿每一下都换节点图，水果角色五六十行原来每一下都整体重渲染
 * （行本身按 memo 只在自己画的东西变了时重渲染，见 NodeProps 的 ParamRow）。
 */
export function useScene3dStatic(): Scene3dStatic {
  const ctx = useContext(Scene3dStaticContext)
  if (!ctx) throw new Error('3D合成页的组件要放在 Scene3dPage 里')
  return ctx
}

/**
 * 鼠标移进哪一块，按键就归哪一块（Blender 的习惯：鼠标在节点区按 Shift+A 是加节点，在视口里是加对象）。
 * 正在输入框里打字时不抢焦点。
 */
export function focusArea(el: HTMLElement): void {
  const active = document.activeElement as HTMLElement | null
  if (active && el.contains(active)) return
  if (active && (active.isContentEditable || active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT')) return
  el.focus({ preventScroll: true })
}

/** 按键是不是打在输入框里（这种不当快捷键） */
export function typingInField(event: { target: EventTarget | null }): boolean {
  const el = event.target as HTMLElement | null
  if (!el) return false
  if (el.isContentEditable) return true
  if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true
  if (el.tagName !== 'INPUT') return false
  const type = (el as HTMLInputElement).type
  return !['checkbox', 'radio', 'button', 'range', 'color'].includes(type)
}

/** 片段内时间：00:02.10（分:秒.帧） */
export function formatClipTime(frame: number, fps: number): string {
  const rate = Math.max(1, Math.round(fps))
  const f = Math.max(0, Math.round(frame))
  const totalSec = Math.floor(f / rate)
  const mm = Math.floor(totalSec / 60)
  const ss = totalSec % 60
  const ff = f % rate
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}.${String(ff).padStart(2, '0')}`
}
