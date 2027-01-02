import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { tmpdir } from 'node:os'
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inflateRawSync } from 'node:zlib'
import { build } from 'esbuild'
import { validPath, plan } from '../apps/desktop/packaging/updater/delta.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const src = join(root, 'apps/desktop/src/main/updates')
const key = JSON.parse(await readFile(join(src, 'trust.json'), 'utf8'))
async function load(name) {
  const result = await build({
    entryPoints: [join(src, name + '.ts')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false
  })
  return import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64'))
}
const api = await load('protocol')
const source = await load('source')
const data = randomBytes(8192),
  hash = (buf) => createHash('sha256').update(buf).digest('hex')
const patch = (from, to) => ({
  from,
  to,
  file: `${key.product}-${from}-to-${to}.kbu`,
  size: data.length,
  sha256: hash(data)
})
const p = patch('0.1.8', '0.1.9')
const url = 'https://update.invalid/v' + p.to + '/' + p.file
const allowed = (h) => h === 'update.invalid'
const signal = new AbortController().signal
const scratch = async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'program-update-'))
  t.after(() => rm(folder, { recursive: true, force: true }))
  return { folder, ...api.cacheNames(folder, p) }
}
const get = (folder, request, sig = signal, progress = () => {}) =>
  api.download(request, url, allowed, folder, p, sig, progress)
const range = (offset, body = data.subarray(offset)) =>
  new Response(body, {
    status: 206,
    headers: { 'content-range': `bytes ${offset}-${data.length - 1}/${data.length}` }
  })
test('仅在发布目录里写入普通程序文件', () => {
  for (const name of ['resources/app.asar', 'resources/库/ffmpeg/bin/ffmpeg.exe', key.product + 'Updater.exe'])
    assert(validPath(name))
  for (const name of [
    '用户数据/config.json',
    '../file',
    'resources/../file',
    'resources/C:/a',
    'resources/a/b:stream',
    'resources//a',
    'resources/CON.txt',
    'resources/AUX',
    'resources/a.',
    'resources/AA~1/x',
    'resources/临时/用户数据/x',
    'resources/model.dpapi',
    'resources/.kb-resource-secret',
    'resources/a.jjgs9527',
    'resources\\foo',
    'cache/a',
    'evil.exe'
  ])
    assert.equal(validPath(name), false, name)
})
test('中间插入数据后仍可复用大部分旧文件，并且逐字节还原', () => {
  const old = randomBytes(4 * 1024 * 1024)
  const next = Buffer.concat([old.subarray(0, 123456), Buffer.from('新内容'), old.subarray(123456)])
  const payload = []
  const ops = plan(old, next, (buf) => payload.push(buf))
  assert(Buffer.concat(payload).length < next.length * 0.22)
  const output = ops.map(([type, n, offset]) =>
    type === 0 ? old.subarray(offset, offset + n) : inflateRawSync(payload.shift())
  )
  assert.equal(hash(Buffer.concat(output)), hash(next))
  assert.equal(payload.length, 0)
})
test('三段版本按数字比较，拒绝跨版本类型、降级或自定义下载名', () => {
  const q = patch('0.1.9', '0.1.10')
  const channel = { schema: 1, edition: key.edition, version: q.to, notes: '版本说明', patches: [p, q] }
  assert(api.compare(q.to, p.to) > 0)
  assert.equal(api.choosePatch(api.validateChannel(channel), p.from).to, p.to)
  assert.equal(api.choosePatch({ ...channel, patches: [p] }, p.from), undefined)
  assert.equal(api.choosePatch({ ...channel, patches: [p, q, patch(p.from, q.to)] }, p.from).to, q.to)
  assert.throws(() => api.validateChannel({ ...channel, edition: 'invalid' }))
  for (const bad of [
    patch('0.1.9', '0.1.8'),
    { ...q, file: '../program.exe' },
    { ...q, size: 2 ** 32 },
    { ...q, sha256: '-' },
    patch('0.1.08', '0.1.9')
  ])
    assert.throws(() => api.validateChannel({ ...channel, patches: [bad] }))
  assert.throws(
    () =>
      api.decodeChannel(
        JSON.stringify({ payload: Buffer.from(JSON.stringify(channel)).toString('base64'), signature: 'bogus' })
      ),
    /签名/
  )
})
test('下载中断后使用原有长度发起续传，完整缓存不重复下载', async (t) => {
  const { folder, partial } = await scratch(t)
  await assert.rejects(
    get(folder, async () => new Response(data.subarray(0, 1024))),
    /中断/
  )
  assert.equal(await api.fileSize(partial), 1024)
  const file = await get(folder, async (_url, init) => {
    assert.equal(init.headers.Range, 'bytes=1024-')
    assert.equal(init.credentials, 'omit')
    return range(1024)
  })
  assert.deepEqual(await readFile(file), data)
  assert.equal(await get(folder, async () => assert.fail('完整缓存时不应启动网络请求')), file)
})
test('暂停会保留断点，服务端不支持 Range 时从头覆盖', async (t) => {
  const { folder, partial } = await scratch(t)
  const stop = new AbortController()
  const body = new ReadableStream({
    start(c) {
      c.enqueue(data.subarray(0, 512))
      c.enqueue(data.subarray(512))
      c.close()
    }
  })
  await assert.rejects(
    get(
      folder,
      async () => new Response(body),
      stop.signal,
      (n) => {
        if (n > 0) stop.abort()
      }
    )
  )
  assert.equal(await api.fileSize(partial), 512)
  assert.equal(await api.sha256(await get(folder, async () => new Response(data))), p.sha256)
})
test('拒绝错误断点、超限数据、非可信重定向及过期响应，不污染已下载部分', async (t) => {
  const { folder, partial } = await scratch(t)
  await writeFile(partial, data.subarray(0, 100))
  await assert.rejects(
    get(folder, async () => range(101)),
    /续传/
  )
  await assert.rejects(
    get(folder, async () => range(100, data)),
    /大小/
  )
  for (const location of [
    'http://update.invalid/x',
    'https://bad.invalid/x',
    'https://key@update.invalid/x',
    'https://update.invalid:444/x'
  ])
    await assert.rejects(
      get(folder, async () => Response.redirect(location)),
      /可信/
    )
  await assert.rejects(
    get(folder, async () => new Response('no', { status: 403 })),
    /不可用/
  )
  assert.deepEqual(await readFile(partial), data.subarray(0, 100))
})
test('校验不符的内容会被丢弃，重试可重新下载', async (t) => {
  const { folder, partial } = await scratch(t)
  await assert.rejects(
    get(folder, async () => new Response(randomBytes(data.length))),
    /完整性/
  )
  assert.equal(await api.fileSize(partial), 0)
  assert.equal(await api.sha256(await get(folder, async () => new Response(data))), p.sha256)
})
test('无签名的本地包不能交给安装器', async (t) => {
  const { folder } = await scratch(t)
  const file = join(folder, 'bad.kbu'),
    fake = Buffer.alloc(401)
  fake.write('CM9527D1')
  fake.writeUInt32LE(5, 8)
  await writeFile(file, fake)
  await assert.rejects(api.readPackage(file, '0.1.8'), /签名/)
})
test('当前版使用专属渠道，安装包链接不可由清单任意指定', async () => {
  assert.equal(source.online, true)
  assert.equal(
    await source.patchUrl(p),
    'https://github.com/JJGS9527/clip-master-9527-open/releases/download/v' + p.to + '/' + p.file
  )
  assert(source.allowed('release-assets.githubusercontent.com'))
  assert(!source.allowed('github.com.evil.invalid'))
})
