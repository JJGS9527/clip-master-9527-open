/**
 * 实验功能「快捷工作流」的窗口入口（flow.html）。只带 React 和这一页，不加载编辑器包：
 * 工程、AI 都在主窗口里，这里只看状态、改工作流、发动作（见 shared/quickFlow.ts）。
 */
import { createRoot } from 'react-dom/client'
import { QuickFlowApp } from './QuickFlowApp'
import './flow.css'
const root = document.getElementById('root')
if (root) createRoot(root).render(<QuickFlowApp />)
