import './lib/nativeSceneFactory'
import { installGlobalErrorHooks, previewLog, setHandGlyphProvider, setLipAudioReader, setLiveLipReader } from '@kb/preview-engine'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { hookPreviewFileLog } from './lib/appLog'
// 自动化自检入口（只在 --enable-automation 下挂 window.__kbAuto）
import './lib/automationProbe'
import './styles.css'

// 顺序很重要：先把日志桥到文件、再装错误钩子，
// 这样启动阶段（含 App 首次渲染）抛的异常也能落盘。
hookPreviewFileLog()
installGlobalErrorHooks()
if (window.desktop?.getLipBands) setLipAudioReader(window.desktop.getLipBands)
if (window.desktop?.readLiveLip) setLiveLipReader(window.desktop.readLiveLip)

// 笔画艺术字（handText）的汉字笔画数据：同步 IPC 读 hanzi-writer-data。预览、导出、动效设计窗口共用
if (typeof window.desktop?.hanziStrokesSync === 'function') {
  setHandGlyphProvider((chars) => window.desktop.hanziStrokesSync(chars))
} else {
  previewLog.warn('boot', '宿主没有提供汉字笔画数据接口，笔画艺术字的汉字会用字库兜底')
}

previewLog.info('boot', 'renderer-start', {
  ua: navigator.userAgent,
  dpr: window.devicePixelRatio,
  screen: `${window.screen.width}x${window.screen.height}`,
  lang: navigator.language
})

/**
 * 开发模式（start.bat → npm run dev）下定期清掉 performance 里的 measure 条目。
 *
 * React 19.2 的开发版会给每一次「props 变了」的组件渲染记一条 `performance.measure`
 * （带一份 props 差异明细，给 DevTools 的性能轨道用），而浏览器对这类条目**不设上限**。
 * 测速台实测：只是播放 / 拖动几分钟，条目就涨到 10 万条，用上几个小时就是几百万条常驻内存，
 * 垃圾回收越来越频繁 —— 表现是「开着越久越卡」。生产构建没有这段 React 代码，不受影响。
 * 我们自己的代码不用 performance.measure（计时走 previewLog），清掉没有副作用；
 * 开着 DevTools 录性能时，录制本身走 trace，不读这个缓冲区。
 */
if (import.meta.env.DEV && typeof performance.clearMeasures === 'function') {
  window.setInterval(() => performance.clearMeasures(), 10_000)
}

const rootEl = document.getElementById('root')
if (!rootEl) {
  previewLog.error('boot', '找不到 #root 挂载点')
  throw new Error('找不到 #root 挂载点')
}

createRoot(rootEl).render(
  <StrictMode>
    <ErrorBoundary label="应用根">
      <App />
    </ErrorBoundary>
  </StrictMode>
)
