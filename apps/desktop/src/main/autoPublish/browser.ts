/**
 * 驱动电脑上装的 Microsoft Edge / Google Chrome（不是软件里的内嵌浏览器）。
 *
 * - 用一个**发布专用的浏览器资料夹**启动（userData\auto-publish\browser-edge / browser-chrome），带 --remote-debugging-port。
 *   Chrome 136 起，调试端口不能接到平时用的默认资料夹上（防止恶意程序偷 Cookie），所以第一次要在这个浏览器窗口里登录一次各平台，
 *   之后一直记着（和平时的浏览器资料互不影响）。不会去复制你平时浏览器的资料 —— 那正是这条安全限制要防的做法。
 * - 端口只在本机 127.0.0.1 上听；浏览器是独立进程，软件关了它也照常开着（你可以接着在里面登录、看结果）。
 * - 每次发布开一个新标签页，通过它的调试协议连接（WebSocket）发鼠标、键盘、选文件的命令，见 driver.ts。
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { join } from 'node:path'
import type { PublishBrowserInfo, PublishBrowserKind } from '../../shared/autoPublish'
import { mainLog } from '../fileLog'
import type { CdpTransport } from './driver'
import { publishDir } from './dir'

const BROWSER_NAME: Record<PublishBrowserKind, string> = { edge: 'Microsoft Edge', chrome: 'Google Chrome' }

function candidates(kind: PublishBrowserKind): string[] {
  const pf = process.env.ProgramFiles ?? 'C:\\Program Files'
  const pf86 = process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)'
  const local = process.env.LOCALAPPDATA ?? ''
  return kind === 'chrome'
    ? [join(pf, 'Google\\Chrome\\Application\\chrome.exe'), join(pf86, 'Google\\Chrome\\Application\\chrome.exe'), ...(local ? [join(local, 'Google\\Chrome\\Application\\chrome.exe')] : [])]
    : [join(pf86, 'Microsoft\\Edge\\Application\\msedge.exe'), join(pf, 'Microsoft\\Edge\\Application\\msedge.exe'), ...(local ? [join(local, 'Microsoft\\Edge\\Application\\msedge.exe')] : [])]
}

export function findBrowser(kind: PublishBrowserKind): string | null {
  return candidates(kind).find((path) => existsSync(path)) ?? null
}

export function browserInfos(): PublishBrowserInfo[] {
  return (['edge', 'chrome'] as const).map((kind) => {
    const path = findBrowser(kind)
    return { kind, name: BROWSER_NAME[kind], installed: Boolean(path), ...(path ? { path } : {}) }
  })
}

function profileDir(kind: PublishBrowserKind): string {
  const dir = join(publishDir(), `browser-${kind}`)
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

const portFile = (kind: PublishBrowserKind): string => join(profileDir(kind), 'kb-debug-port.txt')

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address ? address.port : 0
      server.close(() => resolve(port))
    })
  })
}

async function getJson<T>(url: string, method: 'GET' | 'PUT' = 'GET', timeoutMs = 3000): Promise<T | null> {
  try {
    const res = await fetch(url, { method, signal: AbortSignal.timeout(timeoutMs) })
    if (!res.ok) return null
    return (await res.json()) as T
  } catch {
    return null
  }
}

async function alive(port: number): Promise<boolean> {
  return Boolean(port && (await getJson<{ Browser?: string }>(`http://127.0.0.1:${port}/json/version`)))
}

const ports = new Map<PublishBrowserKind, number>()

/**
 * 确保这个浏览器开着（带调试端口），返回端口。已经开着就复用（上次启动的端口记在资料夹里）。
 * 发布专用资料夹被一个**没带调试端口**的浏览器窗口占着时（例如用户自己从快捷方式开了它）启动不起来，会如实报错。
 */
export async function ensureBrowser(kind: PublishBrowserKind): Promise<number> {
  const known = ports.get(kind) ?? Number(existsSync(portFile(kind)) ? readFileSync(portFile(kind), 'utf8').trim() : 0)
  if (known && (await alive(known))) {
    ports.set(kind, known)
    return known
  }
  const exe = findBrowser(kind)
  if (!exe) throw new Error(`这台电脑上没找到 ${BROWSER_NAME[kind]}：装一个，或者在发布窗口里换成另一个浏览器`)
  const port = await freePort()
  const args = [
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profileDir(kind)}`,
    '--no-first-run',
    '--no-default-browser-check',
    // 窗口被挡住 / 最小化时页面照常跑（上传进度、按钮状态要一直更新）
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    'about:blank'
  ]
  const child = spawn(exe, args, { detached: true, stdio: 'ignore', windowsHide: false })
  child.unref()
  mainLog('autoPublish', 'info', '启动浏览器', { kind, exe, port, profile: profileDir(kind) })
  const until = Date.now() + 25_000
  while (Date.now() < until) {
    if (await alive(port)) {
      ports.set(kind, port)
      writeFileSync(portFile(kind), String(port), 'utf8')
      return port
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error(
    `${BROWSER_NAME[kind]} 启动了但连不上调试端口：多半是「发布专用」的那个浏览器窗口已经开着（不是本软件开的）。把那个窗口关掉再试`
  )
}

type TabInfo = { id: string; webSocketDebuggerUrl?: string; url?: string; type?: string }

/** 开一个新标签页 */
export async function openTab(kind: PublishBrowserKind, url: string): Promise<{ port: number; tab: TabInfo }> {
  const port = await ensureBrowser(kind)
  // 新版 Chrome / Edge 要求用 PUT 建标签页
  const tab = (await getJson<TabInfo>(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`, 'PUT')) ?? (await getJson<TabInfo>(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`))
  if (!tab?.webSocketDebuggerUrl) throw new Error(`${BROWSER_NAME[kind]} 没能开新标签页`)
  return { port, tab }
}

export async function closeTab(kind: PublishBrowserKind, id: string): Promise<void> {
  const port = ports.get(kind)
  if (port) await getJson(`http://127.0.0.1:${port}/json/close/${id}`, 'GET', 2000)
}

/** 最小的 WebSocket 接口（Node 22 自带全局 WebSocket；主进程的类型里没有 DOM 库，自己声明一份） */
type Ws = {
  readyState: number
  send: (data: string) => void
  close: () => void
  addEventListener: (type: 'open' | 'message' | 'close' | 'error', listener: (event: { data?: unknown }) => void) => void
}

/** 连上某个标签页的调试协议 */
export async function connectTab(wsUrl: string): Promise<CdpTransport> {
  const WsCtor = (globalThis as unknown as { WebSocket?: new (url: string) => Ws }).WebSocket
  if (!WsCtor) throw new Error('当前运行环境没有 WebSocket，连不上浏览器')
  const ws = new WsCtor(wsUrl)
  let closed = false
  let seq = 0
  const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>()
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('连浏览器标签页超时')), 10_000)
    ws.addEventListener('open', () => {
      clearTimeout(timer)
      resolve()
    })
    ws.addEventListener('error', () => {
      clearTimeout(timer)
      reject(new Error('连不上浏览器标签页'))
    })
  })
  ws.addEventListener('message', (event) => {
    try {
      const msg = JSON.parse(String(event.data)) as { id?: number; result?: unknown; error?: { message?: string } }
      if (typeof msg.id !== 'number') return
      const p = pending.get(msg.id)
      if (!p) return
      pending.delete(msg.id)
      if (msg.error) p.reject(new Error(msg.error.message ?? '浏览器返回错误'))
      else p.resolve(msg.result ?? {})
    } catch {
      // 不是 JSON 的消息不管
    }
  })
  ws.addEventListener('close', () => {
    closed = true
    for (const p of pending.values()) p.reject(new Error('浏览器标签页被关掉了'))
    pending.clear()
  })
  return {
    send: (method, params) =>
      new Promise((resolve, reject) => {
        if (closed) {
          reject(new Error('浏览器标签页被关掉了'))
          return
        }
        seq += 1
        pending.set(seq, { resolve, reject })
        ws.send(JSON.stringify({ id: seq, method, params: params ?? {} }))
      }),
    closed: () => closed,
    close: () => {
      if (!closed) ws.close()
      closed = true
    }
  }
}
