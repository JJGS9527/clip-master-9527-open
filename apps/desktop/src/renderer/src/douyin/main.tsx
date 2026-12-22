/**
 * 实验功能「抖音助手」的窗口入口（douyin.html）。只带 React、抖音面板和对话，不加载编辑器包。
 */
import { createRoot } from 'react-dom/client'
import { DouyinApp } from './DouyinApp'
import './douyin.css'

const root = document.getElementById('root')
if (root) createRoot(root).render(<DouyinApp />)
