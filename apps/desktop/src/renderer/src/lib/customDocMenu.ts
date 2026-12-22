/**
 * 自制资产（动效 / 贴纸 / 自定义效果）在面板里的右键菜单项。
 *
 * 三个面板共用一份：保存为资产、从工程缓存删除、打开所在目录。
 * 资产只显示「已是资产」且不给删除 —— 资产只能到资产目录里手动删。
 */

import type { ContextMenuItem } from '../components/ContextMenu'
import { useMotionDesign } from '../store/motionDesignStore'
import { customDocInfo, customDocJson, customDocUsage, deleteCustomDoc, revealCustomDoc, saveCustomDocAsAsset } from './customAssets'
import { uiAction } from './uiLog'
import { openWindow } from './windowOpeners'

/** 面板条目 id → 自定义文档 id（自定义分屏的效果 id 带 fx-split-u- 前缀）。 */
export function customDocIdOf(itemId: string): string {
  return itemId.startsWith('fx-split-u-') ? itemId.slice('fx-split-u-'.length) : itemId
}

export function customDocMenuItems(itemId: string, name: string, notify: (message: string) => void): ContextMenuItem[] {
  const docId = customDocIdOf(itemId)
  const info = customDocInfo(docId)
  const items: ContextMenuItem[] = [{ kind: 'title', label: name }]
  if (!info) {
    items.push({ label: '还没落盘（本次会话临时装载）', disabled: true, onClick: () => undefined })
    return items
  }
  // 插件提供的文档是只读的：不能另存、不能删，也不打开目录（那是插件的安装目录）
  if (info.scope === 'plugin') {
    items.push({ label: '来自插件（到「设置 → 插件」里停用或卸载）', disabled: true, onClick: () => undefined })
    return items
  }
  // 动效 / 贴纸可以载回动效设计窗口接着改（自定义效果是分屏/花字等数据文档，不走那个编辑器）
  if (info.category !== 'effect' && customDocJson(docId)) {
    items.push({
      label: '在动效设计里编辑',
      title: '载入到动效设计窗口；改完可以「更新」这一份，或「保存为新的」另存',
      onClick: () => {
        uiAction('customDoc', '在动效设计里编辑', { id: docId })
        let result = useMotionDesign.getState().loadSavedDoc(docId)
        // 用户亲手点的：编辑区有没保存的设计就问一声，确认了再替换
        if (!result.ok && result.dirty && window.confirm('动效设计窗口里有还没保存的设计，载入这一份会把它替换掉。继续吗？')) {
          result = useMotionDesign.getState().loadSavedDoc(docId, { force: true })
        }
        if (!result.ok) {
          notify(result.message)
          return
        }
        if (!openWindow('motionDesign')) notify('动效设计窗口还没准备好，请从菜单栏打开')
        else notify(result.message)
      }
    })
  }
  if (info.scope === 'asset') {
    items.push({ label: '已是资产（所有工程通用）', disabled: true, onClick: () => undefined })
  } else {
    items.push({
      label: '保存为资产',
      title: '复制到资产目录，所有工程都能用；清理工程缓存也不会丢',
      onClick: () => {
        uiAction('customDoc', '保存为资产', { id: docId })
        void saveCustomDocAsAsset(docId).then((result) => notify(result.message))
      }
    })
    items.push({
      label: '从工程缓存删除',
      title: '只删当前工程缓存里的这份；资产不能在软件里删除',
      onClick: () => {
        const used = customDocUsage(docId)
        const ok = window.confirm(
          used
            ? `「${name}」在当前工程里被 ${used} 个片段用着，删除后这些片段会画不出来。确定删除吗？`
            : `从当前工程缓存删除「${name}」？`
        )
        if (!ok) return
        uiAction('customDoc', '从工程缓存删除', { id: docId, 引用: used })
        void deleteCustomDoc(docId).then((result) => notify(result.message))
      }
    })
  }
  items.push({ kind: 'sep' })
  items.push({ label: '打开所在目录', onClick: () => void revealCustomDoc(docId) })
  return items
}
