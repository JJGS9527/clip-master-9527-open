/**
 * 插件窗口（见 store/pluginWindowStore.ts）：每个打开的插件面板一个浮窗，外壳用 FloatFrame（拖标题栏移动、八向缩放、最大化），
 * 里面放 PluginPanel（和以前停靠标签里的是同一个组件：沙箱 iframe、插件停用时的说明、插件更新后按 revision 重载）。
 *
 * 浮窗挂在停靠区（dock-root）里，和对话 / AI 画布这些浮窗一样被限制在停靠区范围内。
 */
import { useEffect } from 'react'
import { dockPluginPanel } from '../lib/pluginHost'
import { usePlugins } from '../lib/plugins'
import { hasPluginPanelTab } from '../layout/flexLayout'
import { usePluginWindows, type PluginWindow } from '../store/pluginWindowStore'
import { FloatFrame, type FloatRect } from './FloatFrame'
import { PluginPanel } from './PluginPanel'

/** 第一次打开时的位置：停靠区中间偏上，宽 780、高 600 左右（停靠区小就按比例缩），多个窗口错开一点 */
function defaultRect(host: HTMLElement | null, index: number): FloatRect {
  const w = host?.clientWidth || window.innerWidth
  const h = host?.clientHeight || window.innerHeight
  const width = Math.round(Math.max(420, Math.min(780, w * 0.6)))
  const height = Math.round(Math.max(320, Math.min(600, h * 0.8)))
  const offset = (index % 5) * 28
  return {
    x: Math.max(0, Math.round((w - width) / 2) + offset),
    y: Math.max(0, Math.round((h - height) / 4) + offset),
    width,
    height
  }
}

/** 记着的位置比现在的停靠区大（换了小显示器）：收进来 */
function fitRect(rect: FloatRect, host: HTMLElement | null): FloatRect {
  const w = host?.clientWidth || window.innerWidth
  const h = host?.clientHeight || window.innerHeight
  const width = Math.min(rect.width, w)
  const height = Math.min(rect.height, h)
  return { width, height, x: Math.min(Math.max(0, rect.x), Math.max(0, w - width)), y: Math.min(Math.max(0, rect.y), Math.max(0, h - height)) }
}

function PluginWindowFrame({ win, index, host }: { win: PluginWindow; index: number; host: HTMLElement | null }) {
  const setRect = usePluginWindows((state) => state.setRect)
  const close = usePluginWindows((state) => state.close)
  const focus = usePluginWindows((state) => state.focus)
  useEffect(() => {
    if (!win.rect) setRect(win.key, defaultRect(host, index))
    else {
      const fitted = fitRect(win.rect, host)
      if (fitted.x !== win.rect.x || fitted.y !== win.rect.y || fitted.width !== win.rect.width || fitted.height !== win.rect.height) setRect(win.key, fitted)
    }
    // 只在打开时摆一次位置；之后的拖动由 FloatFrame 自己管
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [win.key])
  return (
    <FloatFrame
      host={host}
      rect={win.rect}
      setRect={(rect) => setRect(win.key, rect)}
      title={win.title}
      minWidth={360}
      minHeight={260}
      className="plugin-float"
      bodyClassName="plugin-float__body"
      zIndex={win.z}
      onActivate={() => focus(win.key)}
      onClose={() => close(win.key)}
      onDock={() => void dockPluginPanel(win.pluginId, win.panelId)}
    >
      <PluginPanel pluginId={win.pluginId} panelId={win.panelId} />
    </FloatFrame>
  )
}

export function PluginWindows({ host }: { host: HTMLElement | null }) {
  const windows = usePluginWindows((state) => state.windows)
  const focus = usePluginWindows((state) => state.focus)
  const restore = usePluginWindows((state) => state.restore)
  const plugins = usePlugins((state) => state.plugins)
  const loadedAt = usePlugins((state) => state.loadedAt)
  // 插件第一次装载好以后：把上次关软件时开着的插件窗口再打开（插件还在、启用着、没有停靠在界面里的才开）
  useEffect(() => {
    if (!loadedAt) return
    // 等布局和插件宿主这一拍都就绪（PluginPanel 挂载时自己也会等插件表同步）
    const timer = window.setTimeout(() => {
      restore((record) => {
        const view = plugins.find((item) => item.active && item.id === record.pluginId)
        const panel = view?.manifest?.permissions.includes('ui.panel') ? view.manifest.contributes.panels.find((item) => item.id === record.panelId) : undefined
        if (!view?.manifest || !panel) return null
        if (hasPluginPanelTab({ pluginId: record.pluginId, panelId: record.panelId })) return null
        return `${view.manifest.name} · ${panel.title}`
      })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [loadedAt, plugins, restore])
  // 点进插件页面（iframe）里时主窗口收不到 pointerdown：主窗口失焦、焦点落在哪个插件窗口的 iframe 上，就把那个窗口提到最前
  useEffect(() => {
    if (!windows.length) return undefined
    const onBlur = (): void => {
      window.setTimeout(() => {
        const active = document.activeElement
        if (!(active instanceof HTMLIFrameElement)) return
        const key = active.closest<HTMLElement>('[data-plugin-window]')?.dataset.pluginWindow
        if (key) focus(key)
      }, 0)
    }
    window.addEventListener('blur', onBlur)
    return () => window.removeEventListener('blur', onBlur)
  }, [windows.length, focus])
  if (!windows.length) return null
  return (
    <>
      {windows.map((win, index) => (
        <div key={win.key} data-plugin-window={win.key} className="plugin-float-slot">
          <PluginWindowFrame win={win} index={index} host={host} />
        </div>
      ))}
    </>
  )
}
