/**
 * 脚本插件的面板：停靠在界面里的标签（flexlayout 组件 'plugin-panel'，config 是 { pluginId, panelId }），
 * 和插件窗口（浮窗，components/PluginWindows.tsx）里放的都是它。停靠着时上面多一条「弹出为窗口」（onFloat）。
 *
 * 面板页面跑在沙箱 iframe 里（见 lib/pluginHost.ts 的 mountPluginPanel），这里只负责挂载和占位：
 * 插件没装 / 已停用时显示说明（布局里存着的标签照样留着，装回插件就恢复）。
 * 插件内容变了（开发目录改了文件、升级了版本）就按 revision 重新加载页面。
 */

import { useEffect, useRef } from 'react'
import { useSettings } from '../store/settingsStore'
import { mountPluginPanel } from '../lib/pluginHost'
import { usePlugins } from '../lib/plugins'

export function PluginPanel({ pluginId, panelId, onFloat }: { pluginId: string; panelId: string; onFloat?: () => void }) {
  const hostRef = useRef<HTMLDivElement>(null)
  const view = usePlugins((state) => state.plugins.find((item) => item.active && item.id === pluginId))
  const loadedAt = usePlugins((state) => state.loadedAt)
  const panel = view?.manifest?.contributes.panels.find((item) => item.id === panelId)
  const allowed = Boolean(view?.manifest?.permissions.includes('ui.panel'))
  const revision = view?.revision ?? 0

  useEffect(() => {
    const host = hostRef.current
    if (!host || !panel || !allowed) return undefined
    // 宿主的插件表是在 usePlugins 更新之后才同步的：等一拍再挂
    let dispose: (() => void) | null = null
    const timer = window.setTimeout(() => {
      dispose = mountPluginPanel(host, pluginId, panelId)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      dispose?.()
    }
  }, [pluginId, panelId, panel?.page, allowed, revision])

  const openSettings = (): void => {
    const settings = useSettings.getState()
    settings.setSection('plugins')
    settings.setOpen(true)
  }

  if (!loadedAt) return <div className="plugin-panel-missing">正在加载插件…</div>
  if (!view || !panel || !allowed) {
    return (
      <div className="plugin-panel-missing">
        <p>
          {!view
            ? `插件「${pluginId}」没有安装或已经停用。`
            : !panel
              ? `插件「${view.manifest?.name ?? pluginId}」没有面板「${panelId}」（可能是新版本去掉了）。`
              : `插件「${view.manifest?.name ?? pluginId}」没有声明 ui.panel 权限，面板不能打开。`}
        </p>
        <button type="button" className="btn-link" onClick={openSettings}>
          打开插件管理
        </button>
      </div>
    )
  }
  if (!onFloat) return <div className="plugin-panel" ref={hostRef} />
  return (
    <div className="plugin-panel-docked">
      <div className="plugin-panel-bar">
        <span>{view.source === 'bundled' ? '插件' : '第三方插件'}「{view.manifest?.name ?? pluginId}」</span>
        <button type="button" className="btn-link" title="变回浮动的插件窗口" onClick={onFloat}>
          弹出为窗口
        </button>
      </div>
      <div className="plugin-panel" ref={hostRef} />
    </div>
  )
}
