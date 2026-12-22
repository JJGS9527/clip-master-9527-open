/**
 * 脚本插件的宿主（渲染进程一侧；主进程那一半是 main/pluginHost.ts，方案见 方案/插件系统方案.md 第 5、7 节）。
 *
 * 插件代码**从不在这个窗口里执行**：
 * - 后台脚本（main）跑在隐藏的 iframe 里（kb-plugin://<id>/__kb/host.html），第一次用到它的命令时才创建，空闲 10 分钟回收；
 * - 面板页面跑在面板标签里的 iframe 里（kb-plugin://<id>/<page>）；
 * - iframe 都是 sandbox="allow-scripts"（不透明源：拿不到这个窗口、没有 window.desktop、没有 localStorage / cookie），
 *   页面和 CSP 由主进程的 kb-plugin 协议下发。
 *
 * 通信：iframe 里的运行时先 postMessage 打招呼，这里核对来源窗口和插件 id 后回一个 MessageChannel 端口，
 * 之后的 RPC 全走端口。插件能拿到端口、发任意消息，所以**每条消息都在这里按插件权限重新校验**，
 * 运行时（main/pluginRuntime/runtime.js）只是方便插件调用的封装。
 *
 * 规则：
 * - 同一个插件的命令一次只跑一个（排队），单次最多 10 分钟；加载 15 秒没好算失败；超时 / 加载失败累计 3 次自动停用；
 * - 用户手动触发（菜单、面板）时内置 AI 正在跑就拒绝；AI / MCP 调起的命令里的 kb.tools.call 算嵌套调用，照常执行；
 * - kb.tools.call 按权限分：只读工具要 project.read，联网 / 花钱的要 tools.openWorld 且每次都要用户点同意，其余要 tools.edit；
 *   导出、写盘、装模型这几个每次都要用户点同意；插件不能调插件工具、技能工具和 update_plan。
 */

import { previewLog } from '@kb/preview-engine'
import { sanitizeText, validateCommandArgs, type PluginManifest } from '@kb/plugin-sdk'
import { AGENT_TOOLS } from '../../../shared/agentChat'
import { OPEN_WORLD_TOOLS, READ_ONLY_TOOLS } from '../../../shared/mcp'
import { PLUGIN_HOST_PAGE, pluginPageUrl, type PluginSource } from '../../../shared/plugins'
import { closePluginPanelTab, openPluginPanelTab, selectPluginPanelTab } from '../layout/flexLayout'
import { usePluginWindows } from '../store/pluginWindowStore'
import { useEditor } from '../store'
import { runAgentTool } from './agentTools'
import { beginHistoryGroup, endHistoryGroup } from './history'

export type PluginCaller = 'user' | 'ai' | 'mcp'

/** 宿主需要知道的插件信息（plugins.ts 每次重载后整批同步过来） */
export type PluginHostView = {
  id: string
  name: string
  version: string
  source: PluginSource
  manifest: PluginManifest
  /** 插件内容变了就加 1：后台脚本要重启、面板要重新加载 */
  revision: number
}

export type PluginInvokeResult = { ok: true; value: Record<string, unknown> | null } | { ok: false; error: string }

const INVOKE_TIMEOUT_MS = 10 * 60_000
const LOAD_TIMEOUT_MS = 15_000
const EDIT_TIMEOUT_MS = 60_000
const IDLE_MS = 10 * 60_000
const MAX_FAILURES = 3
const PROJECT_EVENT_MS = 300

/** 插件不能调的工具：插件工具本身、技能、计划面板（防插件之间串联、防改 AI 的计划和技能库） */
const EXCLUDED_TOOLS: ReadonlySet<string> = new Set(['call_plugin_tool', 'update_plan', 'load_skill', 'search_skills', 'save_skill'])

/** 不管谁调、不管有没有污染，每次都要用户点同意的工具（导出、写盘、装东西） */
const ALWAYS_CONFIRM: ReadonlySet<string> = new Set(['export_video', 'export_cover', 'define_effect', 'remove_custom_effect', 'install_model'])

/**
 * 读 / 导入本地文件的工具：插件调用时每次都要用户点同意，并把路径列出来。
 *
 * 原来它们只要 tools.edit 权限就能静默调用：插件的后台脚本不需要任何用户操作，就能
 * read_document 读走用户磁盘上的任意文档（合同、表格…），再用 kb.net.fetch 发到它声明的域名 ——
 * 安装界面上用户只看到「能改工程」。
 */
const FILE_READ_TOOLS: ReadonlySet<string> = new Set(['read_document', 'import_media'])

/** 参数里出现的本地绝对路径（任意字段、最多 4 层）：带路径的工具调用一律要用户确认 */
function localPathsIn(value: unknown, depth = 0, out: string[] = []): string[] {
  if (out.length >= 8 || depth > 4 || value === null || value === undefined) return out
  if (typeof value === 'string') {
    if (/^(?:[A-Za-z]:[\\/]|\\\\|file:)/.test(value.trim())) out.push(value.trim())
    return out
  }
  if (Array.isArray(value)) {
    for (const item of value) localPathsIn(item, depth + 1, out)
    return out
  }
  if (typeof value === 'object') for (const item of Object.values(value as Record<string, unknown>)) localPathsIn(item, depth + 1, out)
  return out
}

const AGENT_TOOL_BY_NAME = new Map(AGENT_TOOLS.map((tool) => [tool.name, tool]))

export type ToolPermission = 'project.read' | 'tools.edit' | 'tools.openWorld'

export function toolPermission(name: string): ToolPermission {
  if (READ_ONLY_TOOLS.has(name)) return 'project.read'
  if (OPEN_WORLD_TOOLS.has(name)) return 'tools.openWorld'
  return 'tools.edit'
}

type Deferred<T> = { promise: Promise<T>; resolve: (value: T) => void; reject: (error: Error) => void }

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  // 没人等的 reject 不要变成未处理拒绝
  promise.catch(() => undefined)
  return { promise, resolve, reject }
}

type FrameRecord = {
  pluginId: string
  role: 'main' | 'panel'
  panelId?: string
  revision: number
  iframe: HTMLIFrameElement
  port: MessagePort | null
  /** main 脚本注册了的命令 */
  commands: Set<string>
  ready: Deferred<void>
  readyDone: boolean
  subscribed: boolean
  /** kb.edit 开着的撤销组：token → 超时计时器 */
  edits: Map<number, number>
  invokes: Map<number, Deferred<PluginInvokeResult>>
  lastUsed: number
  disposed: boolean
}

const views = new Map<string, PluginHostView>()
const mains = new Map<string, FrameRecord>()
const panels = new Set<FrameRecord>()
/** 每个插件的命令队列 */
const queues = new Map<string, Promise<unknown>>()
/** 正在执行的命令（每个插件最多一个，因为排队） */
const running = new Map<string, { caller: PluginCaller; commandId: string }>()
const failures = new Map<string, number>()
let seq = 0
let container: HTMLDivElement | null = null
let listening = false
let idleTimer = 0

function logCat(): string {
  return 'plugin'
}

function frames(): FrameRecord[] {
  return [...mains.values(), ...panels]
}

function ensureListener(): void {
  if (listening) return
  listening = true
  window.addEventListener('message', onWindowMessage)
}

function ensureContainer(): HTMLDivElement {
  if (container && container.isConnected) return container
  const div = document.createElement('div')
  div.className = 'plugin-host-frames'
  div.setAttribute('aria-hidden', 'true')
  // 不用 display:none / visibility:hidden：有的浏览器会暂停这类 iframe 里的脚本
  div.style.cssText = 'position:fixed;left:-10000px;top:0;width:1px;height:1px;overflow:hidden;pointer-events:none;'
  document.body.appendChild(div)
  container = div
  return div
}

function createFrame(view: PluginHostView, role: 'main' | 'panel', rel: string, parent: HTMLElement, panelId?: string): FrameRecord {
  ensureListener()
  const iframe = document.createElement('iframe')
  // 只给脚本：不同源（拿不到这个窗口和 window.desktop）、不能弹窗、不能提交表单、不能改顶层地址
  iframe.setAttribute('sandbox', 'allow-scripts')
  iframe.title = `插件「${view.name}」`
  iframe.className = role === 'main' ? 'plugin-host-frame' : 'plugin-panel-frame'
  iframe.src = pluginPageUrl(view.id, rel)
  const record: FrameRecord = {
    pluginId: view.id,
    role,
    ...(panelId ? { panelId } : {}),
    revision: view.revision,
    iframe,
    port: null,
    commands: new Set(),
    ready: deferred<void>(),
    readyDone: false,
    subscribed: false,
    edits: new Map(),
    invokes: new Map(),
    lastUsed: Date.now(),
    disposed: false
  }
  parent.appendChild(iframe)
  return record
}

function disposeFrame(record: FrameRecord, reason: string): void {
  if (record.disposed) return
  record.disposed = true
  for (const timer of record.edits.values()) {
    window.clearTimeout(timer)
    endHistoryGroup()
  }
  record.edits.clear()
  for (const pending of record.invokes.values()) pending.resolve({ ok: false, error: `插件页面已关闭（${reason}）` })
  record.invokes.clear()
  record.ready.reject(new Error(reason))
  try {
    record.port?.close()
  } catch {
    // 端口已经关了
  }
  record.port = null
  record.iframe.remove()
  if (record.role === 'main' && mains.get(record.pluginId) === record) mains.delete(record.pluginId)
  panels.delete(record)
  previewLog.log(logCat(), 'debug', '插件页面已关闭', { 插件: record.pluginId, 角色: record.role, 原因: reason })
}

function onWindowMessage(event: MessageEvent): void {
  const data = event.data as { __kb?: unknown; id?: unknown } | null
  if (!data || typeof data !== 'object' || data.__kb !== 'hello') return
  const record = frames().find((item) => !item.disposed && item.iframe.contentWindow === event.source)
  if (!record) return
  if (data.id !== record.pluginId) {
    // 页面跳到了别的插件那里（主进程会拦，这里再挡一道）：不接
    previewLog.log(logCat(), 'warn', '插件页面自称是别的插件，已关闭', { 插件: record.pluginId, 自称: String(data.id).slice(0, 80) })
    disposeFrame(record, '页面不属于这个插件')
    return
  }
  connect(record)
}

function connect(record: FrameRecord): void {
  try {
    record.port?.close()
  } catch {
    // 旧端口已经关了
  }
  const channel = new MessageChannel()
  record.port = channel.port1
  record.port.onmessage = (event) => void onPortMessage(record, event.data)
  if (record.role === 'main') record.commands.clear()
  record.iframe.contentWindow?.postMessage({ __kb: 'connect' }, '*', [channel.port2])
}

function reply(record: FrameRecord, message: Record<string, unknown>): void {
  if (record.disposed || !record.port) return
  try {
    record.port.postMessage(message)
  } catch (error) {
    record.port.postMessage({ t: 'result', id: message.id, ok: false, error: `结果传不过去：${error instanceof Error ? error.message : String(error)}` })
  }
}

async function onPortMessage(record: FrameRecord, message: unknown): Promise<void> {
  if (!message || typeof message !== 'object' || record.disposed) return
  const msg = message as Record<string, unknown>
  record.lastUsed = Date.now()
  const view = views.get(record.pluginId)
  switch (msg.t) {
    case 'ready':
      if (record.role === 'main' && Array.isArray(msg.commands)) {
        for (const id of msg.commands) if (typeof id === 'string') record.commands.add(id)
      }
      record.readyDone = true
      record.ready.resolve()
      return
    case 'register':
      if (record.role === 'main' && typeof msg.command === 'string') record.commands.add(msg.command)
      return
    case 'log': {
      const level = msg.level === 'warn' || msg.level === 'error' ? msg.level : 'info'
      previewLog.log(logCat(), level, `[${record.pluginId}] ${sanitizeText(String(msg.message ?? ''), 300).text}`, {
        插件: record.pluginId,
        ...(msg.data !== undefined ? { data: msg.data } : {})
      })
      return
    }
    case 'error':
      previewLog.log(logCat(), 'warn', '插件脚本报错', {
        插件: record.pluginId,
        角色: record.role,
        message: sanitizeText(String(msg.message ?? ''), 300).text,
        stack: typeof msg.stack === 'string' ? msg.stack.slice(0, 1200) : undefined
      })
      previewLog.count('plugin.scriptError')
      return
    case 'invokeResult': {
      const pending = typeof msg.id === 'number' ? record.invokes.get(msg.id) : undefined
      if (!pending) return
      record.invokes.delete(msg.id as number)
      if (msg.ok === true) {
        const value = msg.value
        if (value !== null && (typeof value !== 'object' || Array.isArray(value))) {
          pending.resolve({ ok: false, error: '命令只能返回对象（或什么都不返回）' })
        } else pending.resolve({ ok: true, value: (value as Record<string, unknown> | null) ?? null })
      } else pending.resolve({ ok: false, error: sanitizeText(String(msg.error ?? '命令失败'), 500).text || '命令失败' })
      return
    }
    case 'call': {
      const id = msg.id
      if (typeof id !== 'number' || typeof msg.method !== 'string') return
      if (!view) {
        reply(record, { t: 'result', id, ok: false, error: '插件已经停用或卸载' })
        return
      }
      try {
        const value = await handleCall(record, view, msg.method, Array.isArray(msg.args) ? msg.args : [])
        reply(record, { t: 'result', id, ok: true, value })
      } catch (error) {
        reply(record, { t: 'result', id, ok: false, error: error instanceof Error ? error.message : String(error) })
      }
      return
    }
    default:
      return
  }
}

// ---------------------------------------------------------------------------
// RPC：插件 → 宿主
// ---------------------------------------------------------------------------

function has(view: PluginHostView, permission: string): boolean {
  return view.manifest.permissions.includes(permission)
}

function need(view: PluginHostView, permission: string, what: string): void {
  if (!has(view, permission)) throw new Error(`插件没有声明 ${permission} 权限，不能${what}`)
}

/** 这次调用算谁的：AI / MCP 调起的命令里算嵌套（不受「内置 AI 在跑就拒绝」约束） */
function callContext(record: FrameRecord): { caller: PluginCaller | 'background'; nested: boolean } {
  if (record.role === 'main') {
    const current = running.get(record.pluginId)
    if (current) return { caller: current.caller, nested: current.caller !== 'user' }
    return { caller: 'background', nested: false }
  }
  return { caller: 'user', nested: false }
}

async function agentRunning(): Promise<boolean> {
  try {
    // 动态取：agentStore → agentRun → agentTools 这条链静态 import 回来会成环
    const { useAgent } = await import('../store/agentStore')
    return useAgent.getState().run.running
  } catch {
    return false
  }
}

const AI_BUSY = '软件里的内置 AI 正在执行任务，两边同时改一个工程会互相打架。等它结束（或在 AI 对话窗口里点停止）再试。'

function short(text: unknown, max: number): string {
  return sanitizeText(String(text ?? ''), max).text
}

async function confirmFor(view: PluginHostView, message: string, detail: string): Promise<boolean> {
  try {
    const choice = await window.desktop.confirmDialog({
      title: '需要你确认',
      message: `插件「${view.name}」${message}`,
      detail: `${detail}\n\n这是第三方插件（${view.id} ${view.version}，未经验证）发起的操作。`,
      buttons: ['允许', '拒绝'],
      defaultId: 1,
      cancelId: 1,
      type: 'warning'
    })
    return choice === 0
  } catch (error) {
    previewLog.error(logCat(), '确认框弹不出来，按拒绝处理', error, { 插件: view.id })
    return false
  }
}

function toArrayBuffer(data: Uint8Array): ArrayBuffer {
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer
}

async function callTool(record: FrameRecord, view: PluginHostView, name: unknown, args: unknown): Promise<Record<string, unknown>> {
  if (typeof name !== 'string' || !name) throw new Error('kb.tools.call(name, args)：name 要是工具名')
  if (EXCLUDED_TOOLS.has(name) || name.startsWith('plugin_') || !AGENT_TOOL_BY_NAME.has(name)) {
    throw new Error(`插件不能调用「${name}」（没有这个工具，或它不对插件开放）`)
  }
  if (args !== undefined && (args === null || typeof args !== 'object' || Array.isArray(args))) throw new Error('工具参数要是对象')
  const permission = toolPermission(name)
  need(view, permission, `调用 ${name}`)
  const ctx = callContext(record)
  if (!ctx.nested && (await agentRunning())) throw new Error(AI_BUSY)
  const rawArgs = JSON.stringify(args ?? {})
  if (rawArgs.length > 1_000_000) throw new Error('工具参数太大（超过 1 MB）')
  let confirmed = false
  const paths = localPathsIn(args)
  const touchesFiles = FILE_READ_TOOLS.has(name) || paths.length > 0
  if (permission === 'tools.openWorld' || ALWAYS_CONFIRM.has(name) || touchesFiles) {
    const why =
      permission === 'tools.openWorld'
        ? '这个工具会联网、调云端模型或可能花钱。'
        : ALWAYS_CONFIRM.has(name)
          ? '这个工具会导出 / 写入文件或安装东西。'
          : `这个工具会读取你电脑上的文件${paths.length ? `：\n${paths.slice(0, 5).join('\n')}${paths.length > 5 ? '\n…' : ''}` : '。'}\n插件拿到内容后可能把它发到它声明的网站。`
    const preview = rawArgs.length > 400 ? `${rawArgs.slice(0, 400)}…` : rawArgs
    if (touchesFiles) previewLog.count('plugins.fileToolConfirm')
    if (!(await confirmFor(view, `想调用「${name}」，允许吗？`, `${why}\n\n参数：${preview}`))) {
      previewLog.log(logCat(), 'warn', '用户拒绝了插件的工具调用', { 插件: view.id, tool: name })
      return { ok: false, denied: true, message: `用户拒绝了这次 ${name} 调用` }
    }
    confirmed = true
  }
  const started = performance.now()
  const result = await runAgentTool(name, rawArgs, {
    ...(ctx.caller === 'mcp' ? { channel: 'mcp' as const } : {}),
    source: { kind: 'plugin', label: `插件 · ${view.name} · ${name}`, nested: ctx.nested }
  })
  let parsed: unknown
  try {
    parsed = JSON.parse(result.content)
  } catch {
    parsed = { ok: true, text: result.content }
  }
  const out: Record<string, unknown> =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : { ok: true, value: parsed }
  if (result.images?.length) out.images = result.images.map((image) => ({ mime: image.mime, data: image.data }))
  previewLog.log(logCat(), 'info', '插件调用了软件工具', {
    插件: view.id,
    tool: name,
    调用方: ctx.caller,
    确认过: confirmed || undefined,
    ok: out.ok !== false,
    ms: Math.round(performance.now() - started)
  })
  return out
}

function closeEdit(record: FrameRecord, token: number, timedOut = false): void {
  const timer = record.edits.get(token)
  if (timer === undefined) return
  window.clearTimeout(timer)
  record.edits.delete(token)
  endHistoryGroup()
  if (timedOut) previewLog.log(logCat(), 'warn', '插件的 kb.edit 超过 60 秒没结束，已自动关组', { 插件: record.pluginId })
}

let editSeq = 0

async function handleCall(record: FrameRecord, view: PluginHostView, method: string, args: unknown[]): Promise<unknown> {
  const desktop = window.desktop
  switch (method) {
    case 'project.get':
      need(view, 'project.read', '读工程')
      // 结构化克隆在 postMessage 时做：插件拿到的是副本，改了也影响不到工程
      return useEditor.getState().project
    case 'project.subscribe':
      need(view, 'project.read', '订阅工程变化')
      record.subscribed = args[0] === true
      syncProjectWatch()
      return true
    case 'tools.list':
      return AGENT_TOOLS.filter((tool) => !EXCLUDED_TOOLS.has(tool.name) && has(view, toolPermission(tool.name))).map((tool) => ({
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
        readOnly: READ_ONLY_TOOLS.has(tool.name),
        permission: toolPermission(tool.name)
      }))
    case 'tools.call':
      return callTool(record, view, args[0], args[1])
    case 'edit.begin': {
      const ctx = callContext(record)
      if (!ctx.nested && (await agentRunning())) throw new Error(AI_BUSY)
      editSeq += 1
      const token = editSeq
      beginHistoryGroup(`插件 · ${view.name} · ${short(args[0], 30) || '编辑'}`)
      record.edits.set(
        token,
        window.setTimeout(() => closeEdit(record, token, true), EDIT_TIMEOUT_MS)
      )
      return token
    }
    case 'edit.end':
      if (typeof args[0] === 'number') closeEdit(record, args[0])
      return true
    case 'commands.run': {
      if (record.role === 'main') throw new Error('main 脚本里直接调用自己的函数就行，kb.commands.run 是给面板用的')
      const result = await invokePluginCommand(view.id, String(args[0] ?? ''), args[1], 'user')
      if (!result.ok) throw new Error(result.error)
      return result.value
    }
    case 'ui.toast': {
      const text = short(args[0], 200)
      if (text) useEditor.getState().setStatus(`插件「${view.name}」：${text}`)
      return true
    }
    case 'ui.confirm':
      return confirmFor(view, short(args[0], 200) || '想让你确认一件事', short(args[1], 1000))
    case 'ui.openPanel':
      need(view, 'ui.panel', '打开面板')
      return openPluginPanel(view.id, String(args[0] ?? ''))
    case 'files.open': {
      need(view, 'files.dialog', '弹文件对话框')
      const options = args[0] && typeof args[0] === 'object' ? (args[0] as Record<string, unknown>) : {}
      const result = await desktop.pluginsOpenFile(view.id, {
        ...(typeof options.title === 'string' ? { title: options.title } : {}),
        ...(Array.isArray(options.filters) ? { filters: options.filters as Array<{ name: string; extensions: string[] }> } : {})
      })
      if (!result.ok) throw new Error(result.message)
      if (result.canceled || !result.data) return null
      return { name: result.name ?? '', data: toArrayBuffer(result.data) }
    }
    case 'files.saveAs': {
      need(view, 'files.dialog', '弹文件对话框')
      const data = args[0]
      if (typeof data !== 'string' && !(data instanceof ArrayBuffer)) throw new Error('要保存的内容只能是字符串或 ArrayBuffer')
      const options = args[1] && typeof args[1] === 'object' ? (args[1] as Record<string, unknown>) : {}
      const result = await desktop.pluginsSaveFile(view.id, data, {
        defaultName: typeof options.defaultName === 'string' ? options.defaultName : 'untitled',
        ...(typeof options.title === 'string' ? { title: options.title } : {}),
        ...(Array.isArray(options.filters) ? { filters: options.filters as Array<{ name: string; extensions: string[] }> } : {})
      })
      if (!result.ok) throw new Error(result.message)
      return !result.canceled
    }
    case 'storage.get': {
      const result = await desktop.pluginsStorageGet(view.id, String(args[0] ?? ''))
      if (!result.ok) throw new Error(result.message)
      return result.value ?? null
    }
    case 'storage.set': {
      const result = await desktop.pluginsStorageSet(view.id, String(args[0] ?? ''), args[1])
      if (!result.ok) throw new Error(result.message)
      return true
    }
    case 'secrets.get': {
      const result = await desktop.pluginsSecretGet(view.id, String(args[0] ?? ''))
      if (!result.ok) throw new Error(result.message)
      return result.value ?? null
    }
    case 'secrets.set': {
      const value = args[1]
      const result = await desktop.pluginsSecretSet(view.id, String(args[0] ?? ''), typeof value === 'string' ? value : null)
      if (!result.ok) throw new Error(result.message)
      return true
    }
    case 'net.fetch': {
      const init = args[1] && typeof args[1] === 'object' ? (args[1] as Record<string, unknown>) : {}
      const body = init.body
      const result = await desktop.pluginsNetFetch(view.id, {
        url: String(args[0] ?? ''),
        ...(typeof init.method === 'string' ? { method: init.method } : {}),
        ...(init.headers && typeof init.headers === 'object' ? { headers: init.headers as Record<string, string> } : {}),
        ...(typeof body === 'string' || body instanceof ArrayBuffer ? { body } : {})
      })
      if (!result.ok) throw new Error(result.message)
      return {
        status: result.status ?? 0,
        statusText: result.statusText ?? '',
        headers: result.headers ?? [],
        body: result.body ? toArrayBuffer(result.body) : new ArrayBuffer(0),
        url: result.url ?? ''
      }
    }
    default:
      throw new Error(`宿主不认识 ${method}`)
  }
}

// ---------------------------------------------------------------------------
// 工程变化 → 订阅了的插件页面
// ---------------------------------------------------------------------------

let unwatchProject: (() => void) | null = null
let projectTimer = 0

function syncProjectWatch(): void {
  const wanted = frames().some((item) => item.subscribed && !item.disposed)
  if (wanted && !unwatchProject) {
    unwatchProject = useEditor.subscribe((state, prev) => {
      if (state.project === prev.project) return
      window.clearTimeout(projectTimer)
      projectTimer = window.setTimeout(() => {
        for (const record of frames()) if (record.subscribed && !record.disposed) reply(record, { t: 'event', name: 'project.changed' })
      }, PROJECT_EVENT_MS)
    })
  } else if (!wanted && unwatchProject) {
    unwatchProject()
    unwatchProject = null
    window.clearTimeout(projectTimer)
  }
}

// ---------------------------------------------------------------------------
// 命令：宿主 → 插件
// ---------------------------------------------------------------------------

function noteFailure(view: PluginHostView, why: string): void {
  const count = (failures.get(view.id) ?? 0) + 1
  failures.set(view.id, count)
  previewLog.log(logCat(), 'warn', '插件出故障', { 插件: view.id, 原因: why, 累计: count })
  previewLog.count('plugin.failure')
  if (count < MAX_FAILURES) return
  failures.delete(view.id)
  useEditor.getState().setStatus(`插件「${view.name}」连续 ${MAX_FAILURES} 次超时或加载失败，已自动停用（设置 → 插件 里可以重新启用）`)
  previewLog.log(logCat(), 'error', '插件故障太多，已自动停用', { 插件: view.id })
  void window.desktop.pluginsSetEnabled(view.id, false).catch(() => undefined)
}

function scheduleIdleSweep(): void {
  if (idleTimer) return
  idleTimer = window.setInterval(() => {
    const now = Date.now()
    for (const record of [...mains.values()]) {
      if (running.has(record.pluginId) || record.subscribed || record.edits.size) continue
      if (now - record.lastUsed > IDLE_MS) disposeFrame(record, '空闲回收')
    }
    if (!mains.size) {
      window.clearInterval(idleTimer)
      idleTimer = 0
    }
  }, 60_000)
}

async function ensureMain(view: PluginHostView): Promise<FrameRecord> {
  const existing = mains.get(view.id)
  if (existing && !existing.disposed && existing.revision === view.revision) {
    await existing.ready.promise
    return existing
  }
  if (existing) disposeFrame(existing, '插件已更新')
  if (!view.manifest.main) throw new Error('这个插件没有 main 脚本')
  const record = createFrame(view, 'main', PLUGIN_HOST_PAGE, ensureContainer())
  mains.set(view.id, record)
  scheduleIdleSweep()
  const timer = window.setTimeout(() => record.ready.reject(new Error('插件 15 秒内没加载好')), LOAD_TIMEOUT_MS)
  try {
    await record.ready.promise
  } catch (error) {
    noteFailure(view, error instanceof Error ? error.message : String(error))
    disposeFrame(record, '加载失败')
    throw error
  } finally {
    window.clearTimeout(timer)
  }
  previewLog.log(logCat(), 'info', '插件后台脚本已启动', { 插件: view.id, 版本: view.version, 命令: [...record.commands] })
  return record
}

function enqueue<T>(pluginId: string, run: () => Promise<T>): Promise<T> {
  const next = (queues.get(pluginId) ?? Promise.resolve()).then(run, run)
  queues.set(
    pluginId,
    next.catch(() => undefined)
  )
  return next
}

/**
 * 运行插件的一个命令。参数先按清单里的 params 校验（插件拿到的一定合格）。
 * 返回值：插件命令的返回对象（没返回就是 null）。
 */
export function invokePluginCommand(pluginId: string, commandId: string, rawArgs: unknown, caller: PluginCaller): Promise<PluginInvokeResult> {
  const view = views.get(pluginId)
  if (!view) return Promise.resolve({ ok: false, error: `插件 ${pluginId} 没有启用或不存在` })
  const command = view.manifest.contributes.commands.find((item) => item.id === commandId)
  if (!command) return Promise.resolve({ ok: false, error: `插件「${view.name}」没有命令「${commandId}」` })
  const checked = validateCommandArgs(command.params, rawArgs ?? {})
  if (!checked.ok) return Promise.resolve({ ok: false, error: `参数不对：${checked.errors.slice(0, 6).join('；')}` })
  return enqueue(pluginId, async (): Promise<PluginInvokeResult> => {
    if (caller === 'user' && (await agentRunning())) return { ok: false, error: AI_BUSY }
    const current = views.get(pluginId)
    if (!current || current.revision !== view.revision) return { ok: false, error: '插件刚刚被更新或停用了，再试一次' }
    let record: FrameRecord
    try {
      record = await ensureMain(current)
    } catch (error) {
      return { ok: false, error: `插件没加载起来：${error instanceof Error ? error.message : String(error)}` }
    }
    if (!record.commands.has(commandId)) {
      return { ok: false, error: `插件的 main 脚本没有注册命令「${commandId}」（kb.commands.register）` }
    }
    seq += 1
    const id = seq
    const pending = deferred<PluginInvokeResult>()
    record.invokes.set(id, pending)
    running.set(pluginId, { caller, commandId })
    record.lastUsed = Date.now()
    const started = performance.now()
    beginHistoryGroup(`插件 · ${current.name} · ${command.title}`)
    const timer = window.setTimeout(() => {
      pending.resolve({ ok: false, error: '插件命令超过 10 分钟没结束，已停掉' })
      noteFailure(current, '命令超时')
      disposeFrame(record, '命令超时')
    }, INVOKE_TIMEOUT_MS)
    try {
      reply(record, { t: 'invoke', id, command: commandId, args: checked.value, caller })
      const result = await pending.promise
      previewLog.log(logCat(), result.ok ? 'info' : 'warn', result.ok ? '插件命令完成' : '插件命令失败', {
        插件: pluginId,
        命令: commandId,
        调用方: caller,
        ms: Math.round(performance.now() - started),
        ...(result.ok ? {} : { 原因: result.error })
      })
      previewLog.count(`plugin.invoke.${caller}${result.ok ? '' : '.failed'}`)
      return result
    } finally {
      window.clearTimeout(timer)
      record.invokes.delete(id)
      running.delete(pluginId)
      endHistoryGroup()
      record.lastUsed = Date.now()
    }
  })
}

/** 用户从「插件」菜单点的命令：结果写状态栏 */
export async function runPluginCommandFromMenu(pluginId: string, commandId: string): Promise<void> {
  const view = views.get(pluginId)
  const command = view?.manifest.contributes.commands.find((item) => item.id === commandId)
  if (!view || !command) return
  useEditor.getState().setStatus(`插件「${view.name}」：${command.title}…`)
  const result = await invokePluginCommand(pluginId, commandId, {}, 'user')
  if (!result.ok) {
    useEditor.getState().setStatus(`插件「${view.name}」的「${command.title}」没做成：${result.error}`)
    return
  }
  const message = result.value && typeof result.value.message === 'string' ? short(result.value.message, 200) : ''
  const failed = result.value?.ok === false
  useEditor.getState().setStatus(`插件「${view.name}」：${command.title}${failed ? '没做成' : '完成'}${message ? `（${message}）` : ''}`)
}

// ---------------------------------------------------------------------------
// 面板
// ---------------------------------------------------------------------------

export function openPluginPanel(pluginId: string, panelId: string): boolean {
  const view = views.get(pluginId)
  const panel = view?.manifest.contributes.panels.find((item) => item.id === panelId)
  if (!view || !panel) {
    useEditor.getState().setStatus(`插件面板打不开：${pluginId} 没有面板「${panelId}」（插件没启用？）`)
    return false
  }
  // 已经停靠在界面里：切到那个标签；没停靠就开在插件窗口（浮窗）里（见 store/pluginWindowStore.ts）
  if (selectPluginPanelTab({ pluginId, panelId })) return true
  usePluginWindows.getState().open(pluginId, panelId, pluginPanelTitle(view, panel))
  return true
}

function pluginPanelTitle(view: PluginHostView, panel: { title: string }): string {
  return `${view.name} · ${panel.title}`
}

/** 插件窗口停靠进界面：关掉浮窗，在布局里开（或切到）这个插件面板的标签 */
export function dockPluginPanel(pluginId: string, panelId: string): boolean {
  const view = views.get(pluginId)
  const panel = view?.manifest.contributes.panels.find((item) => item.id === panelId)
  const title = view && panel ? pluginPanelTitle(view, panel) : usePluginWindows.getState().windows.find((w) => w.key === `${pluginId}/${panelId}`)?.title ?? panelId
  if (!openPluginPanelTab(title, { pluginId, panelId })) return false
  usePluginWindows.getState().close(`${pluginId}/${panelId}`)
  return true
}

/** 停靠着的插件面板弹出为插件窗口（浮窗） */
export function floatPluginPanel(pluginId: string, panelId: string, title: string): void {
  closePluginPanelTab({ pluginId, panelId })
  const view = views.get(pluginId)
  const panel = view?.manifest.contributes.panels.find((item) => item.id === panelId)
  usePluginWindows.getState().open(pluginId, panelId, view && panel ? pluginPanelTitle(view, panel) : title)
}

/** 面板标签挂载时调：在 host 里放一个插件页面的 iframe，返回卸载函数 */
export function mountPluginPanel(host: HTMLElement, pluginId: string, panelId: string): (() => void) | null {
  const view = views.get(pluginId)
  const panel = view?.manifest.contributes.panels.find((item) => item.id === panelId)
  if (!view || !panel || !has(view, 'ui.panel')) return null
  const record = createFrame(view, 'panel', panel.page, host, panelId)
  panels.add(record)
  previewLog.log(logCat(), 'debug', '插件面板已打开', { 插件: pluginId, 面板: panelId })
  return () => {
    disposeFrame(record, '面板关闭')
    syncProjectWatch()
  }
}

// ---------------------------------------------------------------------------
// 和插件列表同步
// ---------------------------------------------------------------------------

/** plugins.ts 每次重载后调：停用 / 更新了的插件，后台脚本立刻关掉（面板按 revision 自己重载） */
export function syncPluginHost(list: PluginHostView[]): void {
  views.clear()
  for (const view of list) views.set(view.id, view)
  for (const record of [...mains.values()]) {
    const view = views.get(record.pluginId)
    if (!view) disposeFrame(record, '插件已停用或卸载')
    else if (view.revision !== record.revision && !running.has(record.pluginId)) disposeFrame(record, '插件已更新')
  }
  for (const record of [...panels]) {
    if (!views.has(record.pluginId)) disposeFrame(record, '插件已停用或卸载')
  }
  syncProjectWatch()
}

export function pluginHostView(pluginId: string): PluginHostView | undefined {
  return views.get(pluginId)
}

/** 诊断用 */
export function pluginHostSnapshot(): Record<string, unknown> {
  return {
    插件: [...views.keys()],
    后台脚本: [...mains.values()].map((record) => ({
      插件: record.pluginId,
      已就绪: record.readyDone,
      命令: [...record.commands],
      订阅工程: record.subscribed,
      空闲秒: Math.round((Date.now() - record.lastUsed) / 1000)
    })),
    面板: [...panels].map((record) => ({ 插件: record.pluginId, 面板: record.panelId, 已连接: Boolean(record.port) })),
    正在执行: Object.fromEntries(running),
    故障计数: Object.fromEntries(failures)
  }
}
