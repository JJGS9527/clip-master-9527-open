/**
 * 抖音助手窗口（douyin.html，和主窗口同一个 preload / 同源；写法照 autoPublish/windows.ts）。
 * 窗口里有自己的 AI 对话框；它要调剪辑功能时由主进程转给主窗口（见 relay.ts）。
 */
import { app, BrowserWindow } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { hideMenuBar } from '../editMenu'
import { labelWebContents, mainError, mainLog } from '../fileLog'
import { IS_HARDENED_BUILD } from '../security/buildFlags'
import { hardenedWebPreferences } from '../security/hardening'
import { RENDERER_ORIGIN, rendererEntryUrl } from '../rendererOrigin'

let win: BrowserWindow | null = null
let ready = false
let readyWaiters: Array<(ok: boolean) => void> = []
let onClosed: (() => void) | null = null

function pageUrl(): string {
  if (!IS_HARDENED_BUILD && process.env.ELECTRON_RENDERER_URL) return `${process.env.ELECTRON_RENDERER_URL.replace(/\/+$/, '')}/douyin.html`
  rendererEntryUrl(join(__dirname, '../renderer'))
  return `${RENDERER_ORIGIN}/douyin.html`
}

export function daWindow(): BrowserWindow | null {
  return win && !win.isDestroyed() ? win : null
}

export function setDaWindowClosedListener(fn: () => void): void {
  onClosed = fn
}

/** 窗口里的页面挂好了（能收任务了） */
export function markDaWindowReady(): void {
  ready = true
  const list = readyWaiters
  readyWaiters = []
  for (const fn of list) fn(true)
}

export function openDaWindow(): BrowserWindow {
  const existing = daWindow()
  if (existing) {
    if (existing.isMinimized()) existing.restore()
    existing.show()
    existing.focus()
    return existing
  }
  ready = false
  const preloadMjs = join(__dirname, '../preload/index.mjs')
  const preload = existsSync(preloadMjs) ? preloadMjs : join(__dirname, '../preload/index.js')
  const w = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 980,
    minHeight: 600,
    title: '抖音助手（实验功能）',
    backgroundColor: '#16171a',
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
  labelWebContents(w.webContents, '抖音助手')
  hideMenuBar(w)
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  w.webContents.on('will-navigate', (event) => event.preventDefault())
  w.once('ready-to-show', () => w.show())
  w.on('closed', () => {
    if (win === w) {
      win = null
      ready = false
      const list = readyWaiters
      readyWaiters = []
      for (const fn of list) fn(false)
      onClosed?.()
    }
  })
  const url = pageUrl()
  void w.loadURL(url).catch((error: unknown) => mainError('douyinAssistant', '抖音助手窗口加载失败', error, { url }))
  win = w
  mainLog('douyinAssistant', 'info', '打开抖音助手窗口', { url })
  return w
}

/** 打开窗口并等页面挂好（最多 30 秒） */
export function openDaWindowReady(): Promise<BrowserWindow | null> {
  const w = openDaWindow()
  if (ready) return Promise.resolve(w)
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 30_000)
    readyWaiters.push((ok) => {
      clearTimeout(timer)
      resolve(ok ? daWindow() : null)
    })
  })
}

export function closeDaWindow(): void {
  const w = daWindow()
  if (w) w.close()
  win = null
}
