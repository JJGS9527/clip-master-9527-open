/**
 * 「剪辑前先出效果图」的效果预览窗口入口（preedit.html）。只带 React 和这一页，不加载编辑器包。
 */
import { createRoot } from 'react-dom/client'
import { PreEditApp } from './PreEditApp'
import './preedit.css'
const root = document.getElementById('root')
if (root) createRoot(root).render(<PreEditApp />)
