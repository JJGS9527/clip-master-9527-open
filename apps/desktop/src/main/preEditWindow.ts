/**
 * 「剪辑前先出效果图」的「效果预览」窗口（preedit.html，和主窗口同一个 preload / 同源）。
 * 主窗口里的 AI 试剪出完图，把 PreEditState 推过来；用户在这里写意见 / 确认 / 放弃，动作转回主窗口。
 * 写法照 autoPublish/windows.ts。
 */
import { app, BrowserWindow, type WebContents } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { PRE_EDIT_ACTION_CHANNEL, PRE_EDIT_STATE_CHANNEL, sanitizePreEditAction, type PreEditState } from '../shared/preEdit'
import { hideMenuBar } from './editMenu'
import { labelWebContents, mainError, mainLog } from './fileLog'
import { handleLogged } from './ipcLog'
import { IS_HARDENED_BUILD } from './security/buildFlags'
import { hardenedWebPreferences } from './security/hardening'
import { RENDERER_ORIGIN, rendererEntryUrl } from './rendererOrigin'

let win: BrowserWindow | null = null
/** 发起试剪的那个主窗口：只收它推的 state，用户的动作也只转给它 */
let owner: WebContents | null = null
/** 最新一份 state：窗口刚打开（或重开）时读它 */
const plans = new Map<string, PreEditState>()

function preEditUrl(): string {
  if (!IS_HARDENED_BUILD && process.env.ELECTRON_RENDERER_URL) return `${process.env.ELECTRON_RENDERER_URL.replace(/\/+$/, '')}/preedit.html`
  rendererEntryUrl(join(__dirname, '../renderer'))
  return `${RENDERER_ORIGIN}/preedit.html`
}

function liveWindow(): BrowserWindow | null {
  return win && !win.isDestroyed() ? win : null
}

function openPreEditWindow(): void {
  const existing = liveWindow()
  if (existing) {
    if (existing.isMinimized()) existing.restore()
    existing.show()
    existing.focus()
    return
  }
  const preloadMjs = join(__dirname, '../preload/index.mjs')
  const preload = existsSync(preloadMjs) ? preloadMjs : join(__dirname, '../preload/index.js')
  const w = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    title: '效果预览',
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
  labelWebContents(w.webContents, '效果预览')
  hideMenuBar(w)
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  w.webContents.on('will-navigate', (event) => event.preventDefault())
  w.once('ready-to-show', () => w.show())
  w.on('closed', () => {
    if (win === w) win = null
  })
  const url = preEditUrl()
  void w.loadURL(url).catch((error: unknown) => mainError('preEdit', '效果预览窗口加载失败', error, { url }))
  win = w
  mainLog('preEdit', 'info', '打开效果预览窗口', { url })
}

function isOwner(sender: WebContents): boolean {
  return owner !== null && !owner.isDestroyed() && owner === sender
}

export function registerPreEditIpc(): void {
  handleLogged('preEdit:open', (event) => {
    if (!isOwner(event.sender)) plans.clear()
    owner = event.sender
    openPreEditWindow()
    return true
  })
  handleLogged('preEdit:push', (event, next: unknown) => {
    if (!isOwner(event.sender)) return false
    if (!next || typeof next !== 'object') return false
    const state = next as PreEditState
    if (!state.sessionId || !state.chatId) return false
    if (state.status === 'done' || state.status === 'cancelled') plans.delete(state.sessionId)
    else plans.set(state.sessionId, state)
    const w = liveWindow()
    if (w) w.webContents.send(PRE_EDIT_STATE_CHANNEL, state)
    return true
  })
  handleLogged('preEdit:state', () => Array.from(plans.values()).at(-1) ?? null)
  handleLogged('preEdit:list', event => event.sender === liveWindow()?.webContents || isOwner(event.sender) ? [...plans.values()] : [])
  handleLogged('preEdit:act', (event, raw: unknown) => {
    // 只认效果预览窗口发来的动作：别的窗口不能冒充用户确认方案
    const w = liveWindow()
    if (!w || event.sender !== w.webContents) return false
    const action = sanitizePreEditAction(raw)
    if (!action) {
      mainLog('preEdit', 'warn', '效果预览窗口发来的动作不合法，已丢弃')
      return false
    }
    const plan = plans.get(action.sessionId)
    if (!plan || plan.status !== 'ready' || action.round !== plan.round) return false
    if (!owner || owner.isDestroyed()) return false
    owner.send(PRE_EDIT_ACTION_CHANNEL, action)
    return true
  })
  handleLogged('preEdit:close', (event) => {
    if (!isOwner(event.sender) || plans.size) return false
    closePreEditWindow()
    return true
  })
}

/** 主窗口关了：效果预览窗口一起关（不然程序退不掉） */
export function closePreEditWindow(): void {
  plans.clear()
  const w = liveWindow()
  if (w) w.close()
  win = null
}
