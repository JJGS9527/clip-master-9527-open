/**
 * 「设置 → 扩展」：鼠标悬停在「扩展」上，右边展开插件列表，点一个插件就打开它（插件窗口，见 store/pluginWindowStore.ts）。
 *
 * 插件不再自己出现在主界面上（以前装了插件菜单栏就多一个「插件」菜单、面板停靠进左上的标签组），都从这里打开：
 * - 有面板的插件：点它打开面板窗口；有好几个面板的，悬停再展开一层，挑一个；
 * - 没有面板、只有菜单命令的：悬停展开它的命令；
 * - 什么都没有的（只带效果 / LUT / 转场 / 版式 / 技能的）：点它打开插件管理器。
 * 最后一项是「管理插件…」（设置 → 插件）。
 */
import type { MenuItem } from '../components/MenuBar'
import { menuDivider } from '../components/MenuBar'
import { useSettings } from '../store/settingsStore'
import { openPluginPanel, runPluginCommandFromMenu } from './pluginHost'
import { usePlugins, type PluginView } from './plugins'

function openManager(): void {
  const settings = useSettings.getState()
  settings.setSection('plugins')
  settings.setOpen(true)
}

function sourceNote(view: PluginView): string {
  if (!view.manifest) return ''
  return view.source === 'bundled' ? `随软件自带 · ${view.manifest.version}` : `第三方插件 · ${view.manifest.id} ${view.manifest.version}`
}

/** 一个插件在列表里的那一项 */
function pluginEntry(view: PluginView): MenuItem | null {
  const manifest = view.manifest
  if (!view.active || !manifest) return null
  const note = sourceNote(view)
  const describe = (text?: string): string => [text || manifest.description || manifest.name, note].filter(Boolean).join('（') + (note ? '）' : '')
  const panels = manifest.permissions.includes('ui.panel') ? manifest.contributes.panels : []
  const badge = view.source === 'bundled' ? undefined : view.source === 'dev' ? '开发' : undefined
  if (panels.length === 1) {
    const panel = panels[0]
    return { label: manifest.name, badge, title: describe(), action: () => void openPluginPanel(manifest.id, panel.id) }
  }
  if (panels.length > 1) {
    return {
      label: manifest.name,
      badge,
      title: describe(),
      action: () => void openPluginPanel(manifest.id, panels[0].id),
      submenu: panels.map((panel) => ({ label: panel.title, title: describe(), action: () => void openPluginPanel(manifest.id, panel.id) }))
    }
  }
  const commands = manifest.contributes.commands.filter((command) => command.menu)
  if (commands.length) {
    return {
      label: manifest.name,
      badge,
      title: describe(),
      submenu: commands.map((command) => ({ label: command.title, title: describe(command.summary), action: () => void runPluginCommandFromMenu(manifest.id, command.id) }))
    }
  }
  return { label: manifest.name, badge, title: `${describe()}。这个插件没有窗口，点开插件管理器看它带了什么`, action: openManager }
}

/** 「设置」菜单里的「扩展」那一项（悬停展开插件列表） */
export function usePluginExtensions(): MenuItem {
  const plugins = usePlugins((state) => state.plugins)
  const loadedAt = usePlugins((state) => state.loadedAt)
  const entries = plugins
    .map(pluginEntry)
    .filter((item): item is MenuItem => item !== null)
    .sort((a, b) => a.label.localeCompare(b.label, 'zh-CN'))
  const submenu: MenuItem[] = entries.length
    ? [...entries, menuDivider, { label: '管理插件…', action: openManager }]
    : [{ label: loadedAt ? '还没有可用的插件' : '正在加载插件…', disabled: true }, menuDivider, { label: '管理插件…', action: openManager }]
  return { label: '扩展', title: '插件列表：点一个插件打开它', submenu }
}
