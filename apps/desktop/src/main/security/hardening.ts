import { app } from 'electron'
import { mainLog } from '../fileLog'
import { IS_HARDENED_BUILD } from './buildFlags'

// 正式构建禁止调试端口及自动化入口，避免外部程序接管界面。
const DEBUG_SWITCHES = [
  'remote-debugging-port',
  'remote-debugging-pipe',
  'remote-debugging-address',
  'inspect',
  'inspect-brk',
  'inspect-port',
  'inspect-publish-uid',
  'enable-automation'
]

function debugArgument(): string {
  for (const name of DEBUG_SWITCHES) {
    if (app.commandLine.hasSwitch(name)) return `--${name}`
  }
  const argv = [...process.argv.slice(1), ...process.execArgv]
  const hit = argv.find((arg) =>
    /^--(inspect|inspect-brk|inspect-port|remote-debugging-port|remote-debugging-pipe|remote-debugging-address|enable-automation)(=|$)/i.test(arg)
  )
  return hit ?? ''
}

/**
 * 主进程最早的时候调用（ready 之前）。返回 false 表示已经在退出。
 *
 * 不弹框，直接退：弹框会卡住主线程，而 Chromium 的远程调试端口这时已经开着了，
 * 等用户点「确定」的这段时间里外部程序照样能连上来。原因写进日志（帮助 → 打开预览日志）。
 */
export function enforceDebugPolicy(): boolean {
  if (!IS_HARDENED_BUILD) return true
  const hit = debugArgument()
  if (!hit) return true
  mainLog('security', 'error', `带调试参数启动（${hit}），正式版直接退出`)
  app.exit(1)
  return false
}

/** 窗口的 webPreferences 补丁 */
export function hardenedWebPreferences(): { devTools: boolean } {
  return { devTools: !IS_HARDENED_BUILD }
}

/** 兜底：任何 webContents 打开开发者工具都立刻关掉 */
export function installDevToolsGuard(): void {
  if (!IS_HARDENED_BUILD) return
  app.on('web-contents-created', (_event, contents) => {
    contents.on('devtools-opened', () => contents.closeDevTools())
  })
}
