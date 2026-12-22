import { randomUUID } from 'node:crypto'
import type { BrowserWindow, WebContents } from 'electron'
import { mainCount, mainLog } from '../fileLog'
import { onLogged } from '../ipcLog'
import {
  MCP_CALL_CHANNEL,
  MCP_CANCEL_CHANNEL,
  MCP_PROGRESS_CHANNEL,
  MCP_READY_CHANNEL,
  MCP_REPLY_CHANNEL,
  type McpCallReply,
  type McpCallRequest,
  type McpProgress
} from '../../shared/mcp'

/**
 * 主进程 → 渲染进程的「调一个工具、等它的结果」。
 *
 * 工具全在渲染进程里执行（它们读写的是界面那份 zustand 工程、要用 WebGL 抓合成帧），
 * 主进程只是转手。项目里原来只有关窗口前保存那一处握手（index.ts 的 askAndClose），
 * 这里照它的写法：按窗口过滤回包、超时一定摘掉，另外加了 requestId 让多个调用能同时挂着。
 */

/** 软件刚启动、界面还没加载完时，调用先等界面最多这么久 */
const READY_WAIT_MS = 30_000
/** 一次调用最长等多久：导出一条长片、渲染一组 MG 场景都可能要很久，这里只防泄漏 */
const CALL_TIMEOUT_MS = 3 * 60 * 60 * 1000

type Pending = {
  resolve: (reply: McpCallReply) => void
  timer: NodeJS.Timeout
  contents: WebContents
  onProgress?: (progress: McpProgress) => void
  release: () => void
}

let target: BrowserWindow | null = null
let ready = false
const readyWaiters = new Set<() => void>()
const pending = new Map<string, Pending>()
let changed: () => void = () => undefined

/** 桥的状态变了（就绪 / 断开 / 调用进出）时通知服务层刷新状态 */
export function onBridgeChange(listener: () => void): void {
  changed = listener
}

export function bridgeWindow(): BrowserWindow | null {
  return target && !target.isDestroyed() ? target : null
}

export function bridgeReady(): boolean {
  return ready && bridgeWindow() !== null
}

export function bridgeInFlight(): number {
  return pending.size
}

function settle(requestId: string, reply: McpCallReply): void {
  const entry = pending.get(requestId)
  if (!entry) return
  pending.delete(requestId)
  clearTimeout(entry.timer)
  entry.release()
  entry.resolve(reply)
  changed()
}

function failAllOf(contents: WebContents, message: string): void {
  for (const [requestId, entry] of [...pending]) {
    if (entry.contents === contents) settle(requestId, { requestId, ok: false, error: message })
  }
}

/** 主窗口建好后登记它：工具调用都发给这个窗口（MG 渲染、网页抓取那些隐藏窗口不接这个活） */
export function attachMcpWindow(window: BrowserWindow): void {
  target = window
  ready = false
  const contents = window.webContents
  contents.on('did-start-navigation', (details) => {
    if (!details.isMainFrame || details.isSameDocument) return
    // 页面重载：渲染进程里的执行队列没了，挂着的调用不会再有回包
    ready = false
    failAllOf(contents, '软件界面重新加载了，这次调用没有做完（工程可能停在中途，先 app_status / read_timeline 看一眼）')
    changed()
  })
  contents.on('render-process-gone', (_event, details) => {
    ready = false
    failAllOf(contents, `软件界面崩溃了（${details.reason}），这次调用没有做完`)
    changed()
  })
  window.on('closed', () => {
    if (target === window) {
      target = null
      ready = false
    }
    failAllOf(contents, '软件主窗口已关闭')
    changed()
  })
}

export function registerMcpBridgeIpc(): void {
  onLogged(MCP_READY_CHANNEL, (event) => {
    if (!target || event.sender !== target.webContents) return
    ready = true
    mainLog('mcp', 'info', '界面侧执行桥已就绪')
    for (const wake of [...readyWaiters]) wake()
    readyWaiters.clear()
    changed()
  })
  onLogged(MCP_REPLY_CHANNEL, (event, reply: McpCallReply) => {
    const requestId = typeof reply?.requestId === 'string' ? reply.requestId : ''
    const entry = pending.get(requestId)
    // 只认发给它的那个窗口回的包（和 askAndClose 一样：多窗口时别被别人的回包放行）
    if (!entry || event.sender !== entry.contents) return
    settle(requestId, reply)
  })
  onLogged(MCP_PROGRESS_CHANNEL, (event, progress: McpProgress) => {
    const entry = pending.get(typeof progress?.requestId === 'string' ? progress.requestId : '')
    if (!entry || event.sender !== entry.contents) return
    entry.onProgress?.(progress)
  })
}

function waitReady(signal: AbortSignal): Promise<boolean> {
  if (bridgeReady()) return Promise.resolve(true)
  if (!bridgeWindow()) return Promise.resolve(false)
  return new Promise((resolve) => {
    const done = (value: boolean): void => {
      clearTimeout(timer)
      readyWaiters.delete(wake)
      signal.removeEventListener('abort', onAbort)
      resolve(value)
    }
    const wake = (): void => done(bridgeReady())
    const onAbort = (): void => done(false)
    const timer = setTimeout(() => done(false), READY_WAIT_MS)
    readyWaiters.add(wake)
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

/**
 * 让界面执行一个工具，等结果。永远 resolve（失败也是一份 ok:false 的回包），调用方不用 try。
 *
 * 客户端取消（断开 / notifications/cancelled）时立刻交回「已取消」，同时通知界面停下；
 * 停不停得住看具体工具（和内置 AI 点停止一样，有的工具会在后台把活干完）。
 */
export async function callRenderer(
  name: string,
  args: Record<string, unknown>,
  options: {
    signal: AbortSignal
    onProgress?: (progress: McpProgress) => void
    client?: string
    /** 设置里的「自动执行」：界面那边按它补提示、导出同名时自动改名 */
    policy?: { autoRun: boolean; autoSpend: boolean }
  }
): Promise<McpCallReply> {
  const { signal } = options
  if (!(await waitReady(signal))) {
    if (signal.aborted) return { requestId: '', ok: false, error: '客户端取消了这次调用' }
    mainCount('mcp.bridgeNotReady')
    return {
      requestId: '',
      ok: false,
      error: bridgeWindow() ? '软件界面还没加载完成（等了 30 秒），稍后再试' : '软件主窗口没有打开'
    }
  }
  const window = bridgeWindow()
  if (!window) return { requestId: '', ok: false, error: '软件主窗口没有打开' }
  const contents = window.webContents
  const requestId = randomUUID()
  return new Promise<McpCallReply>((resolve) => {
    const onAbort = (): void => {
      if (!contents.isDestroyed()) contents.send(MCP_CANCEL_CHANNEL, { requestId })
      mainCount('mcp.call.cancelled')
      settle(requestId, { requestId, ok: false, error: '客户端取消了这次调用（工具可能仍在软件里跑完，之后先 app_status 看一眼）' })
    }
    const timer = setTimeout(() => {
      mainLog('mcp', 'warn', '工具调用超时，不再等界面回包', { tool: name, 小时: CALL_TIMEOUT_MS / 3_600_000 })
      if (!contents.isDestroyed()) contents.send(MCP_CANCEL_CHANNEL, { requestId })
      settle(requestId, { requestId, ok: false, error: `执行超过 ${CALL_TIMEOUT_MS / 3_600_000} 小时，不再等待` })
    }, CALL_TIMEOUT_MS)
    pending.set(requestId, {
      resolve,
      timer,
      contents,
      onProgress: options.onProgress,
      release: () => signal.removeEventListener('abort', onAbort)
    })
    if (signal.aborted) {
      onAbort()
      return
    }
    signal.addEventListener('abort', onAbort, { once: true })
    const request: McpCallRequest = {
      requestId,
      name,
      arguments: args,
      ...(options.client ? { client: options.client } : {}),
      ...(options.policy ? { autoRun: options.policy.autoRun, autoSpend: options.policy.autoSpend } : {})
    }
    contents.send(MCP_CALL_CHANNEL, request)
    changed()
  })
}
