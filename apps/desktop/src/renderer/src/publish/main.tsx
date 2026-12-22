/**
 * 实验功能「自动发布」的控制窗口入口（publish.html）。只带 React 和发布表单，不加载编辑器包。
 */
import { createRoot } from 'react-dom/client'
import { PublishApp } from './PublishApp'
import './publish.css'

const root = document.getElementById('root')
if (root) createRoot(root).render(<PublishApp />)
