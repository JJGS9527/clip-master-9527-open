// Integration tests for the actual production transaction code, with a fresh disposable key and a simulated editor.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, existsSync, renameSync, rmSync, cpSync } from 'node:fs'
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { resolve, join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as wait } from 'node:timers/promises'
import { plan } from '../apps/desktop/packaging/updater/delta.mjs'

const dir = resolve(dirname(fileURLToPath(import.meta.url)), '../apps/desktop/packaging/updater')
const read = readFileSync,
  hash = (b) => createHash('sha256').update(b).digest('hex')
function put(p, b) {
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, b)
}

test('Windows 更新工具跨进程验收', { skip: process.platform !== 'win32' }, async (t) => {
  const tmp = mkdtempSync(join(tmpdir(), 'clip-updater-'))
  t.after(() => rmSync(tmp, { recursive: true, force: true, maxRetries: 4, retryDelay: 600 }))
  const product = 'UpdateQA' + randomBytes(4).toString('hex'),
    edition = 'test'
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 3072 })
  const n = Buffer.from(publicKey.export({ format: 'jwk' }).n, 'base64url').toString('base64')
  const key = join(tmp, 'Key.cs')
  put(
    key,
    `internal static class ReleaseKey {public const string Product="${product}",Edition="test",Modulus="${n}";}`
  )
  const csc = join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe')
  function compile(file, params) {
    const result = spawnSync(
      csc,
      ['/nologo', '/codepage:65001', '/optimize+', '/platform:x64', '/out:' + file, ...params],
      { windowsHide: true }
    )
    assert.equal(result.status, 0, String(result.stdout) + String(result.stderr))
  }
  const runner = join(tmp, 'test.exe'),
    base = join(tmp, 'base')
  compile(runner, [
    '/r:System.Web.Extensions.dll',
    key,
    join(dir, 'Package.cs'),
    join(dir, 'Transaction.cs'),
    join(dir, 'test/Runner.cs')
  ])
  mkdirSync(base)
  const exe = product + '.exe'
  compile(join(base, exe), ['/target:winexe', join(dir, 'test/Editor.cs')])
  const program = read(join(base, exe)),
    old = randomBytes(4 * 1024 * 1024)
  const next = Buffer.concat([
    Buffer.from('updated'),
    old.subarray(0, 2000000),
    randomBytes(14000),
    old.subarray(2000000)
  ])
  const paths = ['resources/app.asar', 'resources/目录/部分.bin', 'locales/removed.pak', 'resources/empty.bin']
  const files = [
    [old, next],
    [null, randomBytes(2500000)],
    [Buffer.from('obsolete'), null],
    [null, Buffer.alloc(0)]
  ]
  const protectedPaths = [
    '用户数据/license.json',
    '模型/model.bin',
    '素材/音效/demo.wav',
    '我的工程.jjgs9527',
    'resources/mg/my-file.mp4'
  ]
  protectedPaths.forEach((f, i) => put(join(base, f), Buffer.from('keep-' + i)))
  const literals = []
  const entries = files.map(([a, b], i) => {
    if (a) put(join(base, paths[i]), a)
    return {
      path: paths[i],
      before: a ? hash(a) : null,
      after: b ? hash(b) : null,
      size: b?.length ?? 0,
      ops: b ? plan(a, b, (buf) => literals.push(buf)) : []
    }
  })
  const body = Buffer.concat(literals)
  const manifest = {
    schema: 1,
    edition,
    from: '0.1.8',
    version: '0.1.9',
    notes: '测试',
    files: entries,
    baseExe: hash(program),
    nextExe: hash(program),
    baseAsar: hash(old),
    nextAsar: hash(next),
    bytes: body.length,
    body: hash(body)
  }
  function header(m) {
    const buf = Buffer.from(JSON.stringify(m)),
      prefix = Buffer.alloc(12)
    prefix.write('CM9527D1')
    prefix.writeUInt32LE(buf.length, 8)
    return Buffer.concat([prefix, sign('sha256', buf, privateKey), buf])
  }
  const pkg = Buffer.concat([header(manifest), body])
  function fixture() {
    const folder = mkdtempSync(join(tmp, '程序 副本-'))
    cpSync(base, folder, { recursive: true })
    return folder
  }
  function run(folder, bytes, ok) {
    const file = join(tmp, 'update.kbu')
    if (bytes) put(file, bytes)
    const result = spawnSync(runner, [folder, bytes ? file : 'recover'], {
      windowsHide: true,
      timeout: 30000,
      encoding: 'utf8'
    })
    assert.equal(result.status, ok ? 0 : 1, result.stdout + result.stderr)
    for (const f of protectedPaths) assert.deepEqual(read(join(base, f)), read(join(folder, f)))
    assert(!existsSync(join(folder, '.clipmaster-update')))
  }
  function check(folder, side) {
    for (const [i, f] of paths.entries()) {
      const expected = files[i][side],
        file = join(folder, f)
      if (expected) assert.equal(hash(read(file)), hash(expected))
      else assert(!existsSync(file))
    }
  }
  await t.test('损坏、签名篡改、目录穿越、重复路径、跨版和降级全部拒绝', () => {
    const bad = Buffer.from(pkg)
    bad[12] ^= 1
    const corrupt = Buffer.from(pkg)
    corrupt[corrupt.length - 1] ^= 1
    const malformed = [
      { edition: 'wrong' },
      { version: '0.1.8' },
      { files: [...entries, entries[0]] },
      ...['../out', 'resources/../x', '用户数据/license.json', 'resources/COM1.dll', 'resources/file:ads'].map(
        (path) => ({
          files: [entries[0], { ...entries[1], path }, ...entries.slice(2)]
        })
      )
    ].map((change) => Buffer.concat([header({ ...manifest, ...change }), body]))
    const f = fixture()
    for (const badPkg of [bad, corrupt, pkg.subarray(0, 100), ...malformed]) {
      run(f, badPkg, false)
      check(f, 0)
    }
  })
  await t.test('本地改动不覆盖，重建校验失败不切换', () => {
    const f = fixture(),
      local = join(f, paths[2])
    put(local, 'personal')
    run(f, pkg, false)
    assert.equal(read(local, 'utf8'), 'personal')
    const dir = fixture(),
      files = structuredClone(entries)
    files[1].after = hash(Buffer.from('wrong'))
    run(dir, Buffer.concat([header({ ...manifest, files }), body]), false)
    check(dir, 0)
  })
  await t.test('换到一半断电，重跑可恢复旧文件并撤回新增文件', () => {
    const f = fixture(),
      w = join(f, '.clipmaster-update')
    put(join(w, 'plan.bin'), header(manifest))
    put(join(w, 'pending'), '1')
    for (let i = 0; i < 3; i++) {
      const dst = join(f, paths[i])
      if (files[i][0]) renameSync(dst, join(w, i + '.old'))
      if (files[i][1]) put(dst, files[i][1])
    }
    run(f, null, true)
    check(f, 0)
  })
  await t.test('新版启动失败自动回滚', () => {
    const f = fixture()
    put(join(f, 'start-fails'), '1')
    run(f, pkg, false)
    check(f, 0)
  })
  await t.test('重建、删除、空文件和启动回执成功，用户文件保留', async () => {
    const f = fixture()
    run(f, pkg, true)
    check(f, 1)
    await wait(1000)
  })
})
