import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import source from './DouyinUi.cs?raw'
import { useConnection, type DesktopTransport } from './desktopConnection'

declare const __KB_DOUYIN_BRIDGE_SHA256__: string

function nativeBridge(): string | undefined {
  if (typeof __KB_DOUYIN_BRIDGE_SHA256__ === 'undefined' || !__KB_DOUYIN_BRIDGE_SHA256__) return
  const exe = join(__dirname, 'ClipMaster.DouyinUi.exe').replace(/([\\/])app\.asar([\\/])/i, '$1app.asar.unpacked$2')
  if (createHash('sha256').update(readFileSync(exe)).digest('hex') !== __KB_DOUYIN_BRIDGE_SHA256__)
    throw new Error('账号管理控件组件与当前软件版本不符，未启动')
  return exe
}

export type DesktopNode = {
  index: number
  name: string
  kind: string
  id?: string
  value?: string
  selected?: boolean | null
}
export type DesktopPage = { url: string; nodes: DesktopNode[]; binding?: string; documentKey?: string; creatorOwner?: string | null }
export type DesktopCommand = 'attach' | 'edgeSearch' | 'probeEdge' | 'creatorEdge' | 'attachEdge' | 'sessionEdge' | 'sessionDesktop' | 'hover' | 'resume' | 'checkClick' | 'probe' | 'click' | 'title' | 'description' | 'file'

export interface DesktopUi {
  scan(): Promise<DesktopPage>
  act(op: DesktopCommand, node?: DesktopNode, text?: string): Promise<void>
  onRecovery?(report: (message: string) => void): void
}

// 固定的引导代码。C# 源码来自构建包，视频路径、文案等始终是 stdin 的 JSON 数据。
const bootstrap = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
try {
  $source = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::ReadLine()))
  Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, WindowsBase, System.Web.Extensions
  $refs = @([Windows.Automation.AutomationElement], [Windows.Automation.ControlType], [Windows.Point], [Web.Script.Serialization.JavaScriptSerializer]) | ForEach-Object { $_.Assembly.Location }
  Add-Type -ReferencedAssemblies ($refs + 'System.Core.dll' + 'Accessibility.dll') -TypeDefinition $source
  [DouyinUi]::Run()
} catch {
  [Console]::WriteLine((ConvertTo-Json -Compress @{error=$_.Exception.Message}))
  exit 1
}
`

/** 一个任务一个进程，单请求串行，取消、超时或主进程退出后均不可再发点击指令。 */
let interacting = false
export async function withDesktopUi<T>(dir: string, signal: AbortSignal, run: (ui: DesktopUi) => Promise<T>): Promise<T> {
  if (interacting) throw new Error('另一个任务正在操作抖音窗口，请稍后再试')
  interacting = true
  try { return await useConnection(() => desktopSession(dir, signal), signal, run) }
  finally { interacting = false }
}

function desktopSession(dir: string, signal: AbortSignal): DesktopTransport {
  if (process.platform !== 'win32' || !process.env.SystemRoot) throw new Error('抖音桌面上传仅支持 Windows')
  signal.throwIfAborted()
  const bridge = nativeBridge()
  // 仅独立源码测试及没有 Windows 编译产物的构建使用兼容入口。组件存在但校验失败绝不降级。
  const exe = bridge ?? join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const child = spawn(exe, bridge ? [] : ['-NoProfile', '-NoLogo', '-NonInteractive', '-STA', '-Command', bootstrap], {
    windowsHide: true, cwd: dir, env: { ...process.env, TEMP: dir, TMP: dir, TMPDIR: dir }
  })
  const lines = createInterface({ input: child.stdout })
  const replies = lines[Symbol.asyncIterator]()
  let failure = ''
  child.stderr.setEncoding('utf8').on('data', data => { failure = (failure + data).slice(-500) })
  child.on('error', error => { failure = error.message; lines.close() })
  child.stdin.on('error', error => { failure ||= error.message; lines.close() })
  const stop = (): void => { child.kill() }
  signal.addEventListener('abort', stop, { once: true })
  if (!bridge) child.stdin.write(Buffer.from(source, 'utf8').toString('base64') + '\n')
  const call: DesktopTransport['call'] = async (op, node, text, binding) => {
    signal.throwIfAborted()
    if (!child.stdin.writable) throw Object.assign(new Error('抖音窗口连接已断开'), { disconnected: true })
    const limit = op === 'scan' || op === 'rebind' ? 22_000 : op === 'edgeSearch' || op.startsWith('session') ? 90_000 : 45_000
    const timer = setTimeout(() => { failure = '读取抖音窗口超时'; stop() }, limit)
    try {
      child.stdin.write(JSON.stringify({ op, index: node?.index, text, binding }) + '\n')
      const line = await replies.next()
      signal.throwIfAborted()
      if (line.done || failure === '读取抖音窗口超时')
        throw Object.assign(new Error(failure || '抖音窗口连接已断开'), { disconnected: true })
      const result = JSON.parse(line.value) as Partial<DesktopPage> & { error?: string; stale?: boolean; dispatched?: boolean }
      if (result.error) throw Object.assign(new Error(result.error), { stale: result.stale, dispatched: result.dispatched })
      return result
    } finally {
      clearTimeout(timer)
    }
  }
  return { call, close: () => {
    signal.removeEventListener('abort', stop)
    child.stdin.end()
    lines.close()
    stop()
  } }
}
