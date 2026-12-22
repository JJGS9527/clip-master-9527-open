/**
 * 界面端到端自检的自动化入口（tmp-audit/four-items-e2e.cjs 用）：封面、模板库、对话窗口这几个 store。
 *
 * 只有浏览器处在自动化控制下（带 --enable-automation 启动，navigator.webdriver 为真）才挂到 `window.__kbAuto`，
 * 平时启动不会有这个对象 —— 和预览测速探针 `__kbPreview`、钢琴卷帘 `__kbPianoRoll` 同一个约定。
 */
import { useAgent } from '../store/agentStore'
import { useCover } from '../store/coverStore'
import { useTemplates } from '../store/templateStore'

if (typeof navigator !== 'undefined' && navigator.webdriver) {
  ; (window as unknown as Record<string, unknown>).__kbAuto = {
    cover: () => useCover.getState(),
    templates: () => useTemplates.getState(),
    agent: () => useAgent.getState()
  }
}
