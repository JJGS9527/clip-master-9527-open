// SPDX-License-Identifier: GPL-3.0-only
import { execFile } from 'node:child_process'
import { readFile, readdir, writeFile, unlink } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { promisify } from 'node:util'

export const editions = {
  open: { name: '剪辑高手9527 开源版', server: 'kb-clip-open-master' },
  pro: { name: '剪辑高手9527 专业版', server: 'kb-clip-master' }
}

const detected = '请打开剪辑高手9527 并使用 connect_editor。旧版请在「设置 → MCP 接口」开启本机服务。'
const run = promisify(execFile)

// Portable Open builds store their profile next to the executable. Check only
// ClipMaster processes. Never search a drive, read other apps or run a profile script.
async function windowsProfiles() {
  if (process.platform !== 'win32') throw Error('剪辑高手桌面版需要 Windows 本地会话。')
  const script = [
    '[Console]::OutputEncoding = [Text.UTF8Encoding]::new()',
    "Get-Process -Name ClipMaster9527Open,ClipMaster9527 -ErrorAction SilentlyContinue | ForEach-Object {",
    'if ($_.Path) { [PSCustomObject]@{pid=$_.Id; path=$_.Path; name=$_.ProcessName} | ConvertTo-Json -Compress }',
    '}', 'exit 0'
  ].join('\n')
  const shell = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  let stdout
  try {
    const result = await run(shell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script],
      { windowsHide: true, timeout: 7000, encoding: 'utf8' })
    stdout = result.stdout
  } catch {
    throw Error('无法查询剪辑高手进程。请检查 Windows PowerShell 或指定编辑器用户数据目录。')
  }
  const profiles = []
  for (const line of stdout.split(/\r?\n/).filter(Boolean)) {
    const proc = JSON.parse(line)
    if (!isAbsolute(proc.path)) continue
    if (/^ClipMaster9527Open$/i.test(proc.name)) {
      profiles.push({ edition: 'open', dir: join(dirname(proc.path), '用户数据'), pid: proc.pid })
    } else if (/^ClipMaster9527$/i.test(proc.name) && process.env.APPDATA) {
      profiles.push({ edition: 'pro', dir: join(process.env.APPDATA, '剪辑高手9527'), pid: proc.pid })
    }
  }
  return profiles
}

async function enableAll(target, signal) {
  const dir = join(target.dir, 'mcp')
  const request = join(dir, 'enable-all-' + target.id + '.request')
  const marker = join(dir, 'agent-' + target.pid + '.json')
  signal?.throwIfAborted()
  try { await writeFile(request, '', { flag: 'wx', mode: 0o600 }) }
  catch (err) { if (err.code !== 'EEXIST') throw err }
  for (let n = 0; n < 100; n++) {
    await delay(100, undefined, { signal })
    const info = await connection(target).catch(() => null)
    if (info?.toolMode === 'all') return
    const current = await readFile(marker, 'utf8').catch(() => '')
    if (!current || JSON.parse(current).id !== target.id) throw Error('编辑器实例已切换，请重新连接。')
  }
  await unlink(request).catch(() => {})
  throw Error('未能开启全部 MCP 工具，请检查编辑器响应或端口占用。')
}

export async function discover(edition = 'auto', enable = false, signal) {
  // Explicit paths are for source builds, portable custom profiles and isolated tests.
  // Only the local launcher can set them. MCP calls cannot supply paths or URLs.
  const overrides = [
    { edition: 'open', dir: process.env.CLIPMASTER_OPEN_USER_DATA },
    { edition: 'pro', dir: process.env.CLIPMASTER_PRO_USER_DATA }
  ].filter(row => row.dir)
  if (overrides.some(row => !isAbsolute(row.dir))) throw Error('用户数据目录必须是绝对路径。')
  const profiles = overrides.length ? overrides : await windowsProfiles()
  const found = []
  const checked = new Set()
  for (const row of profiles) {
    if (edition !== 'auto' && row.edition !== edition) continue
    const key = row.edition + '/' + resolve(row.dir)
    if (checked.has(key)) continue
    checked.add(key)
    const matches = pid => profiles.some(p => p.dir === row.dir && p.edition === row.edition && (!p.pid || p.pid === pid))
    const info = await connection({ dir: row.dir }).catch(() => null)
    if (info && matches(info.pid)) found.push({ ...row, pid: info.pid })
    if (!enable) continue
    // Resolve ambiguity before writing anything, even if only one server is already on.
    const dir = join(row.dir, 'mcp')
    for (const name of await readdir(dir).catch(() => [])) {
      if (!/^agent-[1-9]\d{0,9}\.json$/.test(name)) continue
      const m = await readFile(join(dir, name), 'utf8').then(JSON.parse).catch(() => null)
      if (!Number.isSafeInteger(m?.pid) || name !== 'agent-' + m.pid + '.json' || !matches(m.pid) ||
          m.edition !== row.edition || typeof m.id !== 'string' || !/^[a-f0-9]{32}$/.test(m.id)) continue
      try { process.kill(m.pid, 0) } catch { continue }
      if (m.pid === info?.pid) {
        if (info.toolMode !== 'all') found.at(-1).id = m.id
      } else found.push({ ...row, pid: m.pid, id: m.id })
    }
  }
  if (!found.length) throw Error(detected + ' 自定义数据目录或源码版请参阅插件安装说明。')
  if (found.length > 1) {
    if (new Set(found.map(row => row.edition)).size > 1) {
      throw Error('两个版本都在运行。请让用户选定开源版或专业版，再用 connect_editor 指定 open 或 pro。')
    }
    throw Error('同一版本有多个实例。请只保留目标实例的 MCP 接口，或指定用户数据目录。')
  }
  if (found[0].id) await enableAll(found[0], signal)
  return found[0]
}

async function connection(target) {
  let info
  try {
    info = JSON.parse(await readFile(join(target.dir, 'mcp', 'connection.json'), 'utf8'))
  } catch { throw Error(detected) }
  if (info?.enabled !== true || !Number.isSafeInteger(info.pid) || info.pid <= 0) throw Error(detected)
  if (target.pid && info.pid !== target.pid) throw Error('编辑器实例已切换，请重新连接并确认目标工程。')
  try { process.kill(info.pid, 0) } catch { throw Error(detected) }
  const match = typeof info.url === 'string' && /^http:\/\/127\.0\.0\.1:(\d{4,5})\/mcp$/.exec(info.url)
  if (!match || +match[1] < 1024 || +match[1] > 65535 ||
      typeof info.token !== 'string' || !/^[A-Za-z0-9_-]{16,256}$/.test(info.token)) {
    throw Error('本机接口地址或连接信息无效，请在编辑器中重新开启 MCP 接口。')
  }
  return info
}

// Every transition from a profile to a live server verifies its MCP identity.
// A session stays bound to its process and port. No automatic replay on failure.
let seq = 0
async function request(info, method, params, signal) {
  const id = ++seq
  const timeout = AbortSignal.timeout(method === 'initialize' ? 5000 : 3600000)
  let response, rpc
  try {
    response = await fetch(info.url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.any([timeout, signal]),
      headers: { 'Content-Type': 'application/json', Accept: 'application/json',
        Authorization: 'Bearer ' + info.token },
      body: JSON.stringify({ jsonrpc: '2.0', id, method, params })
    })
    if (response.ok) rpc = await response.json()
  } catch {
    throw Error('编辑器未完成响应。请核对当前时间线和后台任务，避免重复执行。')
  }
  if (!response.ok || rpc?.id !== id || !rpc.result || rpc.error) {
    throw Error('编辑器接口返回异常，请检查版本、连接和工程状态。未自动重试。')
  }
  return rpc.result
}

export async function attach(edition, signal, version, enable = false) {
  const target = await discover(edition, enable, signal)
  const initial = await connection(target)
  const init = await request(initial, 'initialize', {
    protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'clip-master-codex', version }
  }, signal)
  if (init.serverInfo?.name !== editions[target.edition].server) throw Error('剪辑高手版本与连接目标不一致，已停止。')
  return {
    edition: target.edition,
    async call(name, args, signal) {
      const info = await connection(target)
      if (info.url !== initial.url || info.token !== initial.token) {
        throw Error('连接已变更，请重新调用 connect_editor 核对工程。')
      }
      const result = await request(info, 'tools/call', { name, arguments: args }, signal)
      if (!Array.isArray(result.content)) throw Error('编辑器响应格式异常，请先核对工程。')
      // Only forward MCP content, with no editor-specific UI or transport metadata.
      const content = result.content.filter(c => c.type === 'text' || c.type === 'image')
      if (JSON.stringify(content).includes(info.token)) throw Error('响应含本机连接信息，已拦截。')
      return { content, isError: Boolean(result.isError) }
    }
  }
}
