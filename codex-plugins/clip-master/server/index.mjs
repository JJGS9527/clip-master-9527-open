// SPDX-License-Identifier: GPL-3.0-only
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { attach, editions } from './desktop.mjs'

const load = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
const { name, version } = load('../plugin.json')
const tools = [{
  name: 'connect_editor',
  description: '连接正在运行的剪辑高手并核对工程。0.1.7 起会开启本机 MCP 并选择全部工具，保留付费和授权设置。只开一版时用 auto，两版同时打开时请用户选择 open（开源版）或 pro（专业版）。只读检查用 app_status。',
  inputSchema: { type: 'object', properties: { edition: { type: 'string', enum: ['auto', 'open', 'pro'] } }, additionalProperties: false },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }
}, ...load('./tools.json')]
const allowed = new Map(tools.map(tool => [tool.name, tool]))
const supported = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v)
const message = text => ({ type: 'text', text })
const fail = text => ({ isError: true, content: [message(text)] })
let session
let project
let busy = false

function validate(schema, args) {
  if (!isObject(args)) return false
  if (schema.required?.some(key => !Object.hasOwn(args, key))) return false
  for (const [key, value] of Object.entries(args)) {
    if (!Object.hasOwn(schema.properties, key)) return false
    const property = schema.properties[key]
    if (property.enum && !property.enum.includes(value)) return false
    if (property.type === 'integer' && !Number.isInteger(value)) return false
    if (typeof value === 'number' && (!Number.isFinite(value) || value < (property.minimum ?? -Infinity) || value > (property.maximum ?? Infinity))) return false
    if (property.type === 'array' && !Array.isArray(value)) return false
    if (property.type === 'object' && !isObject(value)) return false
    if (['number', 'boolean', 'string'].includes(property.type) && typeof value !== property.type) return false
    if (property.type === 'array') {
      if (value.length < (property.minItems ?? 0) || value.length > (property.maxItems ?? Infinity)) return false
      if (property.items?.additionalProperties === false && value.some(item => !validate(property.items, item))) return false
    }
    if (property.type === 'object' && property.additionalProperties === false && !validate(property, value)) return false
  }
  return true
}

function bindingKey(binding) {
  if (!binding || !Number.isSafeInteger(binding.epoch) || binding.epoch < 0 ||
    typeof binding.timelineId !== 'string' || !binding.timelineId ||
    !(binding.path === null || typeof binding.path === 'string')) return undefined
  return JSON.stringify([binding.timelineId, binding.path, binding.epoch])
}

async function status(client, signal) {
  const result = await client.call('app_status', {}, signal)
  let data
  try { data = JSON.parse(result.content[0]?.text) } catch { /* handled below */ }
  const timeline = data?.工程?.时间线?.find(t => t.当前)
  if (result.isError || data?.ok !== true || !timeline?.id) throw Error('未读到当前工程，请等待编辑器加载后重新连接。')
  data.剪辑高手版本 = editions[client.edition].name
  const key = bindingKey(data.binding)
  if (data.binding !== undefined && (!key || data.binding.timelineId !== timeline.id ||
      (data.binding.path != null && data.binding.path !== data.工程.存档路径))) {
    throw Error('当前工程与时间线标识不一致，请重新连接。')
  }
  return { key: key ?? JSON.stringify([timeline.id, data.工程.存档路径]),
    result: { content: [message(JSON.stringify(data))] } }
}

async function call(params, signal) {
  const tool = allowed.get(params?.name)
  if (!tool) return fail('此插件未开放该操作。')
  const args = params.arguments ?? {}
  if (!validate(tool.inputSchema, args)) return fail('请核对参数名称、类型和必填项。')
  if (tool.name === 'find_retakes') args.apply = false
  if (busy) return fail('正在操作编辑器，请等本次调用结束再继续。')
  busy = true
  try {
    if (tool.name === 'connect_editor' || tool.name === 'app_status') {
      const select = tool.name === 'connect_editor'
      if (select) session = undefined
      project = undefined
      const client = session ?? await attach(args.edition ?? 'auto', signal, version, select)
      const current = await status(client, signal)
      session = client
      project = current.key
      return current.result
    }
    if (!session || !project) return fail('请先使用 connect_editor 或 app_status 连接并核对当前工程。')
    if (!tool.annotations.readOnlyHint) {
      const current = await status(session, signal)
      if (current.key !== project) {
        project = undefined
        return fail('活动时间线或存档已切换，本次操作未执行。请用 app_status 重新核对。')
      }
    }
    const changesProject = ['open_project', 'new_project', 'save_project', 'ensure_timeline', 'place_cover_layers'].includes(tool.name) ||
      (tool.name === 'timeline_elements' && ['group', 'enter', 'exit'].includes(args.action))
    if (changesProject) project = undefined
    const result = await session.call(tool.name, args, signal)
    try {
      const data = JSON.parse(result.content[0]?.text)
      if (data?.ok === false) result.isError = true
      // Older builds omit a binding and continue to require an explicit app_status.
      if (changesProject && !result.isError && data?.ok === true) project = bindingKey(data.binding)
    } catch { /* Some tools return plain text or images. */ }
    return result
  } catch (err) {
    return fail(err.message)
  } finally {
    busy = false
  }
}

const pending = new Map()
const send = reply => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...reply }) + '\n')
function error(id, code, message) { send({ id, error: { code, message } }) }
async function handle(line) {
  let req
  try { req = JSON.parse(line) } catch { return error(null, -32700, 'Parse error') }
  if (!isObject(req) || req.jsonrpc !== '2.0' || typeof req.method !== 'string') return error(null, -32600, 'Invalid Request')
  const { id, method, params } = req
  if (id === undefined) {
    if (method === 'notifications/cancelled') pending.get(params?.requestId)?.abort()
    return
  }
  if (!['number', 'string'].includes(typeof id) || pending.has(id)) return error(null, -32600, 'Invalid ID')
  const controller = new AbortController()
  pending.set(id, controller)
  try {
    let result
    switch (method) {
      case 'initialize':
        result = { protocolVersion: supported.includes(params?.protocolVersion) ? params.protocolVersion : supported[0],
          serverInfo: { name, version }, capabilities: { tools: { listChanged: false } },
          instructions: 'Use connect_editor to enable all local MCP tools and confirm the project. Use app_status for a read-only check. If needed, look up missing local models with list_local_models and use install_model for task dependencies. Use wait_job before resuming. Never repeat an uncertain write.' }
        break
      case 'ping': result = {}; break
      case 'tools/list': result = { tools }; break
      case 'tools/call': result = await call(params, controller.signal); break
      default: return error(id, -32601, 'Method not found')
    }
    if (!controller.signal.aborted) send({ id, result })
  } catch {
    error(id, -32603, 'ClipMaster request failed')
  } finally {
    pending.delete(id)
  }
}

const lines = createInterface({ input: process.stdin, crlfDelay: Infinity })
lines.on('line', line => { if (line.trim()) void handle(line) })
lines.on('close', () => { for (const request of pending.values()) request.abort() })
