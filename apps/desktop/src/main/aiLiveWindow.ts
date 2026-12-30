import { app, BrowserWindow, ipcMain, shell, type IpcMainInvokeEvent, type WebContents } from 'electron'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { hideMenuBar } from './editMenu'
import { labelWebContents, mainError } from './fileLog'
import { IS_HARDENED_BUILD } from './security/buildFlags'
import { hardenedWebPreferences } from './security/hardening'
import { RENDERER_ORIGIN, rendererEntryUrl } from './rendererOrigin'

import { LivePipe } from './livePipe'
import { liveSizes, type LivePipeMedia } from '../shared/livePipe'

const editors = new WeakSet<WebContents>()
type Studio = { owner: WebContents; desk: BrowserWindow; output?: BrowserWindow; key: string; pipe: LivePipe }
let studio: Studio | undefined

export function bindAiLiveEditor(wc: WebContents): void {
  editors.add(wc)
  wc.on('did-start-navigation', (_ev, _url, inPlace, main) => {
    if (main && !inPlace) closeAiLive(wc)
  })
  wc.on('render-process-gone', () => closeAiLive(wc))
}

export function closeAiLive(owner: WebContents): void {
  const s = studio
  if (!s || s.owner !== owner) return
  studio = undefined
  s.pipe.stop()
  if (s.output && !s.output.isDestroyed()) s.output.destroy()
  if (!s.desk.isDestroyed()) s.desk.destroy()
  if (!owner.isDestroyed()) owner.send('aiLive:closed')
}

function createWindow(width?: number): BrowserWindow {
  const title = width ? 'AI 剪辑直播' : 'AI 剪辑直播 · 导播台'
  const mjs = join(__dirname, '../preload/index.mjs')
  const w = new BrowserWindow({
    title,
    useContentSize: true,
    width: width ?? 1040,
    height: width ? (width * 16) / 9 : 780,
    ...(width ? { resizable: false, maximizable: false } : { minWidth: 800, minHeight: 600 }),
    backgroundColor: '#0b1119',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: existsSync(mjs) ? mjs : join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: false,
      backgroundThrottling: false,
      autoplayPolicy: 'no-user-gesture-required',
      additionalArguments: [`--kb-packaged=${app.isPackaged ? '1' : '0'}`],
      ...hardenedWebPreferences()
    }
  })
  labelWebContents(w.webContents, title)
  hideMenuBar(w)
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  w.webContents.on('will-navigate', (event) => event.preventDefault())
  w.webContents.on('render-process-gone', () => {
    if (!w.isDestroyed()) w.destroy()
  })
  w.once('ready-to-show', () => {
    if (!w.isDestroyed()) w.show()
  })
  const dev = !IS_HARDENED_BUILD && process.env.ELECTRON_RENDERER_URL
  if (!dev) rendererEntryUrl(join(__dirname, '../renderer'))
  const url = (dev ? dev.replace(/\/+$/, '') : RENDERER_ORIGIN) + '/live.html' + (width ? '?output' : '')
  void w.loadURL(url).catch((error) => {
    mainError('aiLive', '直播窗口加载失败', error)
    if (!w.isDestroyed()) w.destroy()
  })
  return w
}

function desk(event: IpcMainInvokeEvent): Studio {
  if (!studio || event.sender !== studio.desk.webContents || event.senderFrame !== event.sender.mainFrame) {
    throw new Error('请从导播台操作')
  }
  return studio
}

export function registerAiLiveIpc(): void {
  ipcMain.handle('aiLive:open', (e) => {
    if (!editors.has(e.sender) || e.senderFrame !== e.sender.mainFrame) throw new Error('请从剪辑窗口打开')
    if (studio && studio.owner !== e.sender) throw new Error('另一个剪辑窗口正在导播')
    if (!studio) {
      const w = createWindow()
      const base = app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'out')
      const pipe = new LivePipe(join(base, 'pipe-sdk', 'ClipMasterLive.exe'))
      studio = { owner: e.sender, desk: w, key: randomUUID(), pipe }
      w.webContents.on('did-start-navigation', (_event, _url, inPlace, main) => {
        if (main && !inPlace) pipe.stop()
      })
      w.on('closed', () => {
        if (studio?.desk === w) closeAiLive(e.sender)
      })
    } else {
      studio.desk.restore()
      studio.desk.show()
      studio.desk.focus()
    }
    return studio.key
  })
  ipcMain.handle('aiLive:stop', (e) => {
    if (e.senderFrame === e.sender.mainFrame) closeAiLive(e.sender)
  })
  ipcMain.handle('aiLive:session', (e) => {
    if (studio?.output?.webContents === e.sender && e.senderFrame === e.sender.mainFrame) return studio.key
    return desk(e).key
  })
  // 只签发这个编辑页到对应导播台的标签页采集权限，不向输出页提供桌面或其他工程的画面。
  ipcMain.handle('aiLive:editorSource', (e) => desk(e).owner.getMediaSourceId(e.sender))
  ipcMain.handle('aiLive:snapshot', async (e) => {
    const owner = desk(e).owner
    const image = await owner.capturePage(undefined, { stayHidden: true })
    if (image.isEmpty()) throw new Error('请恢复剪辑窗口')
    return (image.getSize().width > 2160 ? image.resize({ width: 2160 }) : image).toJPEG(90)
  })
  ipcMain.handle('aiLive:pipe', (event, action: string) => {
    const { pipe } = desk(event)
    if (action === 'start') return pipe.start()
    if (action === 'stop') return pipe.stop()
    if (action === 'locate' && existsSync(pipe.executable)) shell.showItemInFolder(pipe.executable)
    return pipe.state()
  })
  ipcMain.handle('aiLive:media', (event, kind: LivePipeMedia, n: number, bytes: Uint8Array) =>
    desk(event).pipe.send(kind, n, bytes)
  )
  ipcMain.handle('aiLive:output', (event, width: number) => {
    const s = desk(event)
    if (!width) {
      s.output?.destroy()
      return false
    }
    if (!liveSizes.includes(width)) throw new Error('不支持的画面尺寸')
    if (!s.output) {
      const out = createWindow(width)
      s.output = out
      out.on('closed', () => {
        if (s.output === out) s.output = undefined
      })
    } else {
      s.output.setContentSize(width, (width * 16) / 9)
      s.output.restore()
      s.output.show()
    }
    return true
  })
}
