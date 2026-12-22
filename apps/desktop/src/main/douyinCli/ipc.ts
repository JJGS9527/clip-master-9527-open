/**
 * 抖音官方组件的 IPC（自动发布窗口、抖音助手窗口、主窗口共用）：装 / 升级、查版本、登录状态、扫码登录、退出、换路径。
 * 退出登录要删掉这台电脑上保存的抖音登录：确认框在主进程弹，界面和 AI 都绕不过去。
 */
import { BrowserWindow, dialog } from 'electron'
import { basename } from 'node:path'
import { handleLogged } from '../ipcLog'
import { mainLog } from '../fileLog'
import { scriptedConfirmAnswer } from '../scriptedConfirm'
import { readCliSettings, writeCliSettings } from './paths'
import { broadcastCliState, checkLatest, cliState, installOrUpdate, loginBegin, loginComplete, logout, refreshAccount } from './service'

let registered = false

export function registerDouyinCliIpc(): void {
  if (registered) return
  registered = true
  handleLogged('douyinCli:state', () => cliState())
  handleLogged('douyinCli:install', () => installOrUpdate())
  handleLogged('douyinCli:checkUpdate', () => checkLatest(true))
  handleLogged('douyinCli:refresh', () => refreshAccount(true))
  handleLogged('douyinCli:loginBegin', (_event, force: unknown) => loginBegin(force === true))
  handleLogged('douyinCli:loginComplete', () => loginComplete())
  handleLogged('douyinCli:logout', async (event) => {
    const message = '退出抖音登录？'
    const detail = '会删除这台电脑上保存的抖音登录（自动发布和抖音助手共用这一份），之后要重新扫码。已经排好的抖音发布任务到点时会停在「要登录」。'
    const scripted = scriptedConfirmAnswer(message)
    const win = BrowserWindow.fromWebContents(event.sender)
    const options: Electron.MessageBoxOptions = { type: 'warning', title: '退出登录', message, detail, buttons: ['退出登录', '取消'], defaultId: 1, cancelId: 1, noLink: true }
    const choice = scripted ?? (win ? await dialog.showMessageBox(win, options) : await dialog.showMessageBox(options)).response
    if (choice !== 0) return { ok: false, message: '没有退出' }
    return logout()
  })
  // 设置里指定一份官方组件（已经用官方安装脚本装过、或者放在别处的）
  handleLogged('douyinCli:pickExe', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const options: Electron.OpenDialogOptions = { title: '选 douyin-open-cli.exe（官方组件）', properties: ['openFile'], filters: [{ name: '官方组件', extensions: ['exe'] }] }
    const picked = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    const path = picked.canceled ? '' : picked.filePaths[0] ?? ''
    if (!path) return cliState()
    if (!/^douyin-open-cli\.exe$/i.test(basename(path))) {
      mainLog('douyinCli', 'warn', '选的文件不是 douyin-open-cli.exe，没用', { name: basename(path) })
      return cliState()
    }
    writeCliSettings({ ...readCliSettings(), customExe: path })
    broadcastCliState()
    void refreshAccount(true)
    return cliState()
  })
  handleLogged('douyinCli:clearExe', () => {
    writeCliSettings({})
    broadcastCliState()
    return cliState()
  })
  // 启动后稍等：读一次本地登录状态（不联网），再查一次官方最新版本
  // 没装过官方组件的电脑上什么都不做（不联网）
  setTimeout(() => {
    if (!cliState().install.installed) return
    void refreshAccount(true).catch(() => undefined)
    void checkLatest(false).catch(() => undefined)
  }, 15_000)
}
