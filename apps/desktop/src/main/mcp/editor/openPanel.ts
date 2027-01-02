import { dialog, ipcMain, type BrowserWindow } from 'electron'
import { createSession, type EditorPanel, type PanelState } from './session.mjs'
import html from './panel.html?raw'
import js from './client.js?raw'
import css from './panel.css?raw'

let current: EditorPanel | undefined
let owner: BrowserWindow | undefined
let opening: Promise<EditorPanel> | undefined
let generation = 0

export function disconnectPanel(): void {
  ++generation
  current?.stop()
  current = undefined
  opening = undefined
  owner = undefined
}

ipcMain.on('mcp:panel-stop', e => {
  if (owner && !owner.isDestroyed() && owner.webContents === e.sender) disconnectPanel()
})

function inactive(message: string, ok = true): PanelState {
  return {ok, running:false, displayed:false, connected:false, message}
}

export async function editorPanel(win: BrowserWindow | null, args: Record<string, unknown>): Promise<PanelState> {
  const action = args.action ?? 'open'
  if (!['open', 'status', 'close'].includes(String(action)) || typeof action !== 'string' ||
    Object.keys(args).some(key => key !== 'action')) return inactive('仅支持 open、status、close。', false)
  if (action === 'close') {
    disconnectPanel()
    return inactive('已断开工作台，桌面工程保持打开。')
  }
  if (action === 'status') return current?.status() ?? inactive('当前没有联动工作台。')
  if (!win || win.isDestroyed() || win.webContents.isLoadingMainFrame()) return inactive('请先打开剪辑高手编辑器。', false)
  if (owner && owner !== win) disconnectPanel()
  if (current) return current.status()
  if (opening) return (await opening).status()
  owner = win
  const epoch = ++generation
  const pending = createSession(win, {html, js, css}, async (code: string) => {
    if (win.isDestroyed() || generation !== epoch) return false
    const answer = await dialog.showMessageBox(win, {
      type: 'question',
      title: '剪辑高手9527 · 本机工作台',
      message: '工作台配对码  ' + code,
      detail: '确认是你刚刚发起的连接，并核对右侧面板上显示的数字。允许后，对方能看到当前剪辑窗口并用鼠标操作编辑区。请先关闭敏感内容。只在本机联动，关闭工作台标签、点击窗口右上角「断开」或关闭 MCP 即可停止。不要确认陌生请求。',
      buttons: ['取消', '数字一致，允许本次连接'], defaultId: 0, cancelId: 0, noLink: true
    })
    return answer.response === 1 && generation === epoch
  }, () => {
    if (generation === epoch) {
      current = undefined
      owner = undefined
      ++generation
    }
  })
  opening = pending
  try {
    const panel = await pending
    if (generation !== epoch) { panel.stop(); return inactive('工作台连接已取消。') }
    current = panel
    return panel.status()
  } finally {
    if (opening === pending) opening = undefined
  }
}
