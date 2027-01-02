// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { createInterface } from 'node:readline'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const json = path => JSON.parse(readFileSync(path, 'utf8'))
const market = json(join(root, '.agents/plugins/marketplace.json'))
const plugin = market.plugins.find(t => t.name === 'clip-master')
const base = resolve(root, plugin.source.path)
const manifest = json(join(base, 'plugin.json'))
const launch = json(join(base, 'mcp.json')).mcpServers['clip-master']
const entry = join(base, 'server/index.mjs')

test('marketplace paths, icons and skill resolve inside the plugin', () => {
  assert.equal(market.name, 'jjgs9527')
  assert.equal(plugin.name, manifest.name)
  assert.equal(launch.command, 'node')
  assert.equal(resolve(base, launch.args[0].replace('$' + '{PLUGIN_ROOT}/', '')), entry)
  for (const field of ['logo','composerIcon']) {
    const icon = join(base, manifest.extensions['com.openai'].interface[field])
    const svg = file => readFileSync(file, 'utf8').replace(/[ \t]+$/gm, '').replaceAll('\r\n', '\n')
    assert.equal(svg(icon), svg(join(root, 'apps/desktop/build/icon-small.svg')))
  }
  assert.match(readFileSync(join(base, 'skills/clip-master/SKILL.md'), 'utf8'), /^---\r?\nname: clip-master\r?\n/)
})

async function harness(t) {
  const work = mkdtempSync(join(tmpdir(), 'clip-master-test-'))
  const dirs = { open: join(work, '开源 版'), pro: join(work, 'Pro') }
  const tokens = { open: randomBytes(24).toString('base64url'), pro: randomBytes(24).toString('base64url') }
  const state = { id: 'first', calls: [], wrong: false }
  const http = createServer(async (req, res) => {
    const edition = Object.keys(tokens).find(key => req.headers.authorization === 'Bearer ' + tokens[key])
    if (!edition || req.url !== '/mcp') { res.writeHead(401).end(); return }
    let data = ''
    for await (const chunk of req) data += chunk
    const { id, method, params } = JSON.parse(data)
    let result
    if (method === 'initialize') {
      const name = state.wrong ? 'other' : edition === 'open' ? 'kb-clip-open-master' : 'kb-clip-master'
      result = { serverInfo: { name, version: '0.1.5' } }
    } else {
      state.calls.push({ edition, ...params })
      const binding = () => state.epoch == null ? {} : { binding: { timelineId: state.id, path: state.file ?? null, epoch: state.epoch } }
      if (params.name === 'new_project' && state.epoch != null) {
        state.epoch++
        state.id = 'created'
      }
      if (params.name === 'place_cover_layers') state.id = 'cover'
      if (params.name === 'ensure_timeline') state.id = params.arguments.name
      if (params.name === 'timeline_elements') {
        const action = params.arguments.action
        if (action === 'group' || action === 'enter') state.id = 'inside'
        if (action === 'exit') state.id = 'outside'
      }
      if (params.name === 'save_project') state.file = params.arguments.path
      const data = params.name === 'app_status'
        ? { ok: true, ...binding(), 工程: { 存档路径: state.file, 时间线: [{ 当前: true, id: state.id }] } }
        : { ok: true, edition, ...binding() }
      result = { content: [{ type: 'text', text: JSON.stringify(data) }] }
    }
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ jsonrpc: '2.0', id, result }))
  })
  await new Promise(resolve => http.listen(0, '127.0.0.1', resolve))
  const child = spawn(process.execPath, [entry], { cwd: base, windowsHide: true,
    env: { ...process.env, CLIPMASTER_OPEN_USER_DATA: dirs.open, CLIPMASTER_PRO_USER_DATA: dirs.pro } })
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
  t.after(async () => {
    const done = new Promise(resolve => child.once('exit', resolve))
    child.stdin.end()
    if (child.exitCode === null && child.signalCode === null) {
      child.kill()
      await done
    }
    http.close()
    http.closeAllConnections()
    rmSync(work, { recursive: true, force: true })
  })
  let serial = 0
  async function rpc(method, params = {}) {
    const id = ++serial
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
    const raw = (await lines.next()).value
    for (const secret of Object.values(tokens)) assert.ok(!raw.includes(secret))
    const reply = JSON.parse(raw)
    assert.equal(reply.id, id)
    assert.equal(reply.error, undefined)
    return reply.result
  }
  function profile(edition, changes = {}) {
    const dir = join(dirs[edition], 'mcp')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'connection.json'), JSON.stringify({ enabled: true, token: tokens[edition],
      pid: process.pid, url: 'http://127.0.0.1:' + http.address().port + '/mcp', ...changes }))
  }
  const call = (name, args = {}) => rpc('tools/call', { name, arguments: args })
  const result = await rpc('initialize', { protocolVersion: '2025-11-25' })
  assert.equal(result.serverInfo.version, manifest.version)
  return { state, call, rpc, profile, dirs }
}

test('only explicit connect wakes the selected editor and upgrades core mode', async t => {
  const { call, profile, dirs } = await harness(t)
  const requests = {}
  for (const edition of ['open','pro']) {
    profile(edition, { enabled: edition === 'pro', toolMode:'core' })
    const dir = join(dirs[edition], 'mcp')
    const id = randomBytes(16).toString('hex')
    writeFileSync(join(dir, 'agent-' + process.pid + '.json'), JSON.stringify({ pid:process.pid, id, edition }))
    requests[edition] = join(dir, 'enable-all-' + id + '.request')
  }
  assert.ok(!(await call('app_status')).isError)
  assert.ok((await call('connect_editor')).isError)
  assert.ok(!Object.values(requests).some(path => existsSync(path)))
  for (const edition of ['open','pro']) {
    const timer = setInterval(() => {
      if (!existsSync(requests[edition])) return
      unlinkSync(requests[edition])
      profile(edition, { enabled:true, toolMode:'all' })
    }, 10)
    try { assert.ok(!(await call('connect_editor', {edition})).isError) }
    finally { clearInterval(timer) }
    assert.ok(!Object.values(requests).some(path => existsSync(path)))
  }
})

test('offline tools are discoverable and the public contract is enforced at call time', async t => {
  const { call, profile, rpc, state } = await harness(t)
  const { tools } = await rpc('tools/list')
  assert.equal(new Set(tools.map(x => x.name)).size, 63)
  for (const name of ['add_sticker','open_editor_panel','plan_dashan_film','make_dashan_2d']) {
    const tool = tools.find(x=>x.name===name)
    assert.equal(tool.annotations.readOnlyHint, false)
    assert.ok(!('voicePath' in tool.inputSchema.properties))
  }
  const shot = tools.find(x=>x.name==='plan_dashan_film').inputSchema.properties.shots
  assert.equal(shot.items.additionalProperties, false)
  assert.equal(shot.maxItems, 180)
  for (const args of [{shots:[]},{shots:[{frames:0}]},{shots:[{sourceFile:'private'}]},{shots:[{example:'true'}]}]) {
    assert.equal((await call('plan_dashan_film', args)).isError, true)
  }
  assert.equal(tools.find(x => x.name === 'get_agent_access').annotations.readOnlyHint, true)
  assert.equal(tools.find(x => x.name === 'set_agent_access').annotations.readOnlyHint, false)
  assert.equal(tools.find(x => x.name === 'connect_editor').annotations.readOnlyHint, false)
  assert.equal(tools.find(x => x.name === 'list_local_models').annotations.readOnlyHint, true)
  assert.equal(tools.find(x => x.name === 'install_model').annotations.openWorldHint, true)
  for (const tool of tools) {
    assert.doesNotMatch(tool.name, /^(account_|plugin_|call_tool|search_tools)/)
    for (const key of ['openWorldHint','destructiveHint','readOnlyHint']) assert.equal(typeof tool.annotations[key], 'boolean')
  }
  assert.ok((await call('app_status')).isError)
  profile('open')
  assert.ok(!(await call('app_status')).isError)
  for (const [name, args] of [
    ['call_tool', { name: 'app_status' }], ['account_publish', {}], ['find_retakes', { apply: true }],
    ['edit_cover', { ops: [{ op: 'update', key: 'background', patch: { source: 'generate' } }] }],
    ['export_video', { skipVerify: true }], ['move_clip', {}]
  ]) assert.ok((await call(name, args)).isError)
  assert.deepEqual(state.calls.map(c => c.name), ['app_status'])
  await call('find_retakes')
  assert.equal(state.calls.at(-1).arguments.apply, false)
})

test('ambiguous editors, changed projects and restarted instances cannot receive an unintended write', async t => {
  const { call, profile, state } = await harness(t)
  profile('open')
  profile('pro')
  assert.ok((await call('connect_editor')).isError)
  assert.ok((await call('add_subtitle', { text: 'Test' })).isError)
  assert.ok(!(await call('connect_editor', { edition: 'pro' })).isError)
  assert.ok(!(await call('add_subtitle', { text: '字幕' })).isError)
  assert.equal(state.calls.at(-1).edition, 'pro')
  state.id = 'second'
  assert.ok((await call('add_subtitle', { text: 'No' })).isError)
  await call('app_status')
  profile('pro', { pid: process.pid + 1 })
  assert.ok((await call('add_subtitle', { text: 'No' })).isError)
  assert.equal(state.calls.filter(c => c.name === 'add_subtitle').length, 1)
  assert.ok(!(await call('connect_editor', { edition: 'open' })).isError)
  assert.equal(state.calls.at(-1).edition, 'open')
})

test('only loopback editor endpoints with the matching identity are accepted', async t => {
  const { call, profile, state } = await harness(t)
  for (const url of ['https://example.invalid/mcp', 'http://127.0.0.1:39528/other', 'http://127.0.0.1:39528/mcp?query=1']) {
    profile('open', { url })
    assert.ok((await call('connect_editor')).isError)
  }
  profile('open')
  state.wrong = true
  assert.ok((await call('app_status')).isError)
  assert.equal(state.calls.length, 0)
})

test('only a matching receipt lets a fresh project continue without a redundant reconnect', async t => {
  const { call, profile, state } = await harness(t)
  profile('open')
  state.epoch = 7
  assert.ok(!(await call('connect_editor')).isError)
  assert.ok(!(await call('new_project', { name: '练习' })).isError)
  assert.ok(!(await call('add_subtitle', { text: '第一句' })).isError)
  assert.ok(!(await call('save_project', { path: 'C:/example/lesson.jjgs9527' })).isError)
  assert.ok(!(await call('add_subtitle', { text: '第二句' })).isError)
  state.epoch++
  assert.ok((await call('add_subtitle', { text: '换工程后不能写入' })).isError)
  assert.equal(state.calls.filter(c => c.name === 'add_subtitle').length, 2)
})

test('legacy editors still need an explicit target check after starting a new project', async t => {
  const { call, profile } = await harness(t)
  profile('open')
  assert.ok(!(await call('connect_editor')).isError)
  assert.ok(!(await call('new_project', { name: '练习' })).isError)
  assert.ok((await call('add_subtitle', { text: '未核对' })).isError)
  assert.ok(!(await call('app_status')).isError)
  assert.ok(!(await call('add_subtitle', { text: '已核对' })).isError)
})

test('explicit timeline changes and nested edits use only the returned target', async t => {
  const { call, profile, state } = await harness(t)
  profile('open')
  state.epoch = 1
  assert.ok(!(await call('connect_editor')).isError)
  assert.ok(!(await call('ensure_timeline', { name: 'outside' })).isError)
  for (const action of ['group', 'exit', 'enter', 'exit']) {
    assert.ok(!(await call('timeline_elements', { action, clipId: 'sample' })).isError)
    assert.ok(!(await call('add_subtitle', { text: action })).isError)
  }
  assert.ok(!(await call('place_cover_layers', { place: 'new' })).isError)
  assert.ok(!(await call('add_subtitle', { text: '封面字幕' })).isError)
  state.id = 'switched-by-user'
  assert.ok((await call('timeline_elements', { action: 'group', clipId: 'sample' })).isError)
  assert.equal(state.calls.filter(c => c.name === 'timeline_elements').length, 4)
})
