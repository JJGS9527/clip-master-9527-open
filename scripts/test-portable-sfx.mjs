// Run from the repository with node scripts/test-portable-sfx.mjs. No Electron or real sound files needed.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const repo = fileURLToPath(new URL('../', import.meta.url))
const desktop = join(repo, 'apps/desktop')
const { zipSync } = createRequire(join(desktop, 'package.json'))('fflate')
const base = resolve(process.env.KB_TEST_TMP || resolve(repo, '../临时文件'), '便携版音效回归')
mkdirSync(base, { recursive: true })
const run = mkdtempSync(join(base, 'check-'))
const prefix = '素材/无版权音效/'
const path = '开关/灯光 01.ogg'
const sound = Buffer.alloc(550000, 37) // Cross the streaming reader's first chunk boundary.
const contents = {
  [prefix + path]: sound,
  [prefix + '环境/开门.ogg']: Buffer.from('door'),
  [prefix + 'catalog.json']: Buffer.from('{"sounds":[]}'),
  [prefix + 'README.md']: Buffer.from('test'),
  [prefix + 'LICENSES.md']: Buffer.from('test'),
  '怎么装.txt': Buffer.from('help')
}
const fileName = '测试音效.zip'
const manifest = bytes => ({
  fileName, bytes: bytes.length, count: 2,
  sha256: createHash('sha256').update(bytes).digest('hex')
})
try {
  const code = join(run, 'portable.cjs')
  await build({
    entryPoints: [join(desktop, 'src/main/portableSfx.ts')],
    bundle: true, platform: 'node', format: 'cjs', outfile: code
  })
  const { installPortableSfx: install, readPortableSfxPack: readPack } = createRequire(import.meta.url)(code)
  const home = join(run, '新程序 (1) & 中文')
  const lib = join(home, prefix)
  const zip = join(run, fileName)
  const bytes = zipSync(contents, { level: 0 })
  const pack = manifest(bytes)
  mkdirSync(join(home, 'out/main'), { recursive: true })
  assert.equal(readPack(home), undefined)
  writeFileSync(join(home, 'out/main/portable-sfx.json'), JSON.stringify(pack))
  assert.deepEqual(readPack(home), pack)
  assert.equal(await install(home, pack), undefined)

  writeFileSync(zip, bytes.subarray(0, 99))
  await assert.rejects(install(home, pack), /大小/)
  writeFileSync(zip, bytes)
  await assert.rejects(install(home, { ...pack, sha256: '0'.repeat(64) }), /校验/)
  await assert.rejects(install(home, { ...pack, count: 3 }), /不完整/)
  assert.ok(!existsSync(lib))
  assert.deepEqual(readdirSync(join(home, '素材')), [])

  const invalid = zipSync({ ...contents, [prefix + '../escape.ogg']: Buffer.from('unexpected') }, { level: 0 })
  writeFileSync(zip, invalid)
  await assert.rejects(install(home, manifest(invalid)), /结构/)
  assert.deepEqual(readdirSync(join(home, '素材')), [])

  writeFileSync(zip, bytes)
  const target = resolve(lib)
  assert.deepEqual(await Promise.all([install(home, pack), install(home, pack)]), [target, target])
  assert.deepEqual(readFileSync(join(lib, path)), sound)
  writeFileSync(join(lib, path), '已编辑')
  assert.equal(await install(home, pack), target)
  assert.equal(readFileSync(join(lib, path), 'utf8'), '已编辑')

  const other = join(run, '未装好')
  mkdirSync(join(other, prefix), { recursive: true })
  await assert.rejects(install(other, pack), /保留原文件/)
  const split = join(run, '测试音效', prefix)
  mkdirSync(split, { recursive: true })
  writeFileSync(join(split, 'catalog.json'), contents[prefix + 'catalog.json'])
  assert.equal(await install(join(run, '单独解压'), pack), resolve(split))
  console.log('便携版音效测试通过，已验证校验、解压、并发、重复启动及独立目录。')
} finally {
  if (dirname(run) === base) rmSync(run, { recursive: true, force: true })
}
