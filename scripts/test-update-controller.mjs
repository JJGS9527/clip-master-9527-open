// Editor lifecycle integration test. All shell, network and dialog calls stay inside this test process.
import { test } from 'node:test'
import { EventEmitter } from 'node:events'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { mkdtemp, writeFile, readFile, mkdir, rm } from 'node:fs/promises'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import { build } from 'esbuild'

const src = resolve(dirname(fileURLToPath(import.meta.url)), '../apps/desktop/src/main/updates')
const trust = JSON.parse(await readFile(join(src, 'trust.json'), 'utf8'))
const digest = (b) => createHash('sha256').update(b).digest('hex')
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 3072 })
const signed = (b) => sign('sha256', b, privateKey)
const testKey = {
  ...trust,
  modulus: Buffer.from(publicKey.export({ format: 'jwk' }).n, 'base64url').toString('base64')
}
const prefix = Buffer.alloc(12),
  body = Buffer.from('A test payload, only used by this controller test.')
const prev = '0.1.9',
  next = '0.1.10',
  notes = '测试下一版本'
const json = Buffer.from(
  JSON.stringify({
    schema: 1,
    edition: trust.edition,
    from: prev,
    version: next,
    notes,
    bytes: body.length,
    body: digest(body)
  })
)
prefix.write('CM9527D1')
prefix.writeUInt32LE(json.length, 8)
const bytes = Buffer.concat([prefix, signed(json), json, body])
const file = trust.product + '-' + prev + '-to-' + next + '.kbu'
const patch = { from: prev, to: next, file, size: bytes.length, sha256: digest(bytes) }
const channel = Buffer.from(
  JSON.stringify({ schema: 1, edition: trust.edition, version: next, notes, patches: [patch] })
)
const index = JSON.stringify({ payload: channel.toString('base64'), signature: signed(channel).toString('base64') })

async function launch(t) {
  const folder = await mkdtemp(join(tmpdir(), 'clip-controller-'))
  const exe = join(folder, trust.product + '.exe'),
    profile = join(folder, 'profile'),
    input = join(folder, file)
  await mkdir(profile)
  await writeFile(join(folder, trust.product + 'Updater.exe'), 'fake helper')
  await writeFile(input, bytes)
  const calls = [],
    events = [],
    messages = []
  let handler,
    answer = 1
  const frame = { url: 'http://localhost:5123/index.html' }
  const win = Object.assign(new EventEmitter(), {
    webContents: { mainFrame: frame, isDestroyed: () => false, send: (_, s) => messages.push(s) },
    isDestroyed: () => false,
    close: () => events.push('close')
  })
  const app = Object.assign(new EventEmitter(), {
    isPackaged: true,
    getVersion: () => prev,
    getPath: () => profile,
    commandLine: { getSwitchValue: () => '' }
  })
  const mock = {
    app,
    ipcMain: {
      removeHandler() {},
      handle(channel, cb) {
        assert.equal(channel, 'program-update:command')
        handler = cb
      }
    },
    dialog: {
      showOpenDialog: async () => ({ canceled: false, filePaths: [input] }),
      showMessageBox: async () => ({ response: answer })
    },
    spawn: (...args) => {
      events.push('spawn')
      calls.push(args)
      return { on() {}, unref() {} }
    },
    fetch: async (url) => {
      calls.push(url)
      if (url.endsWith('-update.json')) return new Response(index)
      if (url.endsWith(file)) return new Response(bytes)
      throw new Error('Unexpected URL')
    }
  }
  globalThis.clipControllerTest = mock
  const bundle = await build({
    bundle: true,
    write: false,
    platform: 'node',
    format: 'esm',
    entryPoints: [join(src, 'controller.ts')],
    define: {
      'process.execPath': JSON.stringify(exe),
      'process.platform': '"win32"',
      'process.arch': '"x64"',
      fetch: 'globalThis.clipControllerTest.fetch'
    },
    plugins: [
      {
        name: 'test-context',
        setup(b) {
          b.onResolve({ filter: /^(?:electron|node:child_process|\.\.\/rendererOrigin|\.\/trust\.json)$/ }, (a) => ({
            path: a.path,
            namespace: 'qa'
          }))
          b.onLoad({ filter: /.*/, namespace: 'qa' }, (a) => ({
            contents:
              a.path === './trust.json'
                ? 'export default ' + JSON.stringify(testKey)
                : a.path === '../rendererOrigin'
                  ? 'export const RENDERER_ORIGIN="http://localhost:5123"'
                  : 'export const {app,ipcMain,dialog,spawn}=globalThis.clipControllerTest'
          }))
        }
      }
    ]
  })
  const entry = join(folder, 'bundle.mjs')
  await writeFile(entry, bundle.outputFiles[0].contents)
  const api = await import((await import('node:url')).pathToFileURL(entry).href)
  const lifecycle = api.registerProgramUpdates(win, () => false)
  const send = (cmd, senderFrame = frame) => handler({ senderFrame, sender: win.webContents }, cmd)
  t.after(async () => {
    win.emit('closed')
    delete globalThis.clipControllerTest
    await rm(folder, { recursive: true, force: true, maxRetries: 4 })
  })
  return {
    send,
    lifecycle,
    frame,
    win,
    app,
    calls,
    events,
    messages,
    answer: (v) => {
      answer = v
    }
  }
}
test('当前编辑器可查询，子框架和外站页面拒绝操作', async (t) => {
  const { send, frame, calls } = await launch(t)
  const state = await send('read')
  assert.equal(state.current, prev)
  assert.equal(state.packaged, true)
  assert.equal(state.autoDownload, false)
  await assert.rejects(send('import', { ...frame }), /主编辑器/)
  frame.url = 'https://untrusted.invalid/'
  await assert.rejects(send('check'), /来源无效/)
  assert.deepEqual(calls, [])
})
test('在线检查清单与签名下载，关闭的渠道无网络请求', async (t) => {
  const { send, calls } = await launch(t)
  await send('read')
  const checked = await send('check')
  if (trust.edition === 'open') {
    assert.equal(checked.phase, 'available')
    assert.equal(checked.size, bytes.length)
    assert.equal(checked.latest, next)
    assert.equal(calls.length, 1)
    const ready = await send('download')
    assert.equal(ready.phase, 'ready')
    assert.equal(calls.length, 2)
  } else {
    assert.equal(checked.online, false)
    assert.deepEqual(calls, [])
    assert.equal((await send('import')).phase, 'ready')
  }
})
test('取消重启、取消工程保存都不安装，编辑器真正退出才启动一次', async (t) => {
  const { send, app, events, calls, lifecycle, win, answer } = await launch(t)
  assert.equal((await send('import')).target, next)
  await send('install')
  assert.equal(lifecycle.installing, false)
  assert.deepEqual(events, [])
  answer(0)
  await send('install')
  assert(lifecycle.installing)
  assert.deepEqual(events, ['close'])
  lifecycle.cancelClose()
  assert.equal(lifecycle.installing, false)
  assert.equal((await send('read')).phase, 'ready')
  await send('install')
  assert.deepEqual(events, ['close', 'close'])
  win.emit('closed')
  assert.equal(calls.length, 0)
  app.emit('quit')
  app.emit('quit')
  assert.deepEqual(events, ['close', 'close', 'spawn'])
  assert.equal(calls[0][1][0], '--apply')
  assert.equal(calls[0][2].detached, true)
})
