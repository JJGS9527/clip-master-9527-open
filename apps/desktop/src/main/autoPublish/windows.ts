/**
 * 自动发布的控制窗口（publish.html，和主窗口同一个 preload / 同源）：选视频、勾平台、写文案、定时、看进度。
 * 真正去平台网页上操作的是电脑上的 Edge / Chrome（见 browser.ts），不是软件里的窗口。
 */
import { app, BrowserWindow } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { hideMenuBar } from '../editMenu'
import { labelWebContents, mainError, mainLog } from '../fileLog'
import { IS_HARDENED_BUILD } from '../security/buildFlags'
import { hardenedWebPreferences } from '../security/hardening'
import { RENDERER_ORIGIN, rendererEntryUrl } from '../rendererOrigin'

let control: BrowserWindow | null = null

function publishUrl(): string {
  if (!IS_HARDENED_BUILD && process.env.ELECTRON_RENDERER_URL) return `${process.env.ELECTRON_RENDERER_URL.replace(/\/+$/, '')}/publish.html`
  rendererEntryUrl(join(__dirname, '../renderer'))
  return `${RENDERER_ORIGIN}/publish.html`
}

export function openControlWindow(): void {
  if (control && !control.isDestroyed()) {
    if (control.isMinimized()) control.restore()
    control.show()
    control.focus()
    return
  }
  const preloadMjs = join(__dirname, '../preload/index.mjs')
  const preload = existsSync(preloadMjs) ? preloadMjs : join(__dirname, '../preload/index.js')
  const w = new BrowserWindow({
    width: 1080,
    height: 760,
    minWidth: 720,
    minHeight: 520,
    title: '自动发布（实验功能）',
    backgroundColor: '#17181b',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload,
      contextIsolation: true,
      sandbox: false,
      additionalArguments: [`--kb-packaged=${app.isPackaged ? '1' : '0'}`],
      ...hardenedWebPreferences()
    }
  })
  labelWebContents(w.webContents, '自动发布')
  hideMenuBar(w)
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  w.webContents.on('will-navigate', (event) => event.preventDefault())
  w.once('ready-to-show', () => w.show())
  w.on('closed', () => {
    if (control === w) control = null
  })
  const url = publishUrl()
  void w.loadURL(url).catch((error: unknown) => mainError('autoPublish', '自动发布窗口加载失败', error, { url }))
  control = w
  mainLog('autoPublish', 'info', '打开自动发布窗口', { url })
}

/** 主窗口关了：控制窗口一起关（浏览器是独立进程，不动它） */
export function closeAllPublishWindows(): void {
  if (control && !control.isDestroyed()) control.close()
  control = null
}
