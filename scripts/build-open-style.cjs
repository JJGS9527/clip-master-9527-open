// SPDX-License-Identifier: GPL-3.0-only
// 复用应用的 GSmotion 读取器。发布时只打包明确列入清单的风格。
const { buildSync } = require('esbuild')
const { mkdirSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')
const { createHash } = require('node:crypto')
const { strict: assert } = require('node:assert')

const modulePath = join(__dirname, 'gsmotion/pack.ts')
const result = buildSync({
  entryPoints: [modulePath], write: false, bundle: true, platform: 'node',
  format: 'cjs', target: 'node22', packages: 'external'
})
const loaded = { exports: {} }
new Function('module', 'exports', 'require', result.outputFiles[0].text)(loaded, loaded.exports, require)
const { pack, decodeGsArchive } = loaded.exports
const src = join(__dirname, 'gsmotion/styles/bluepaper')
const bytes = pack(src)
const { manifest } = decodeGsArchive(bytes)
assert.equal(manifest.id, 'cn.clipmaster.blue-paper-studio')
assert.equal(manifest.name, '蓝纸片场')
assert.deepEqual(manifest.permissions, [])
assert.deepEqual(manifest.dependencies, [])
assert(manifest.preview?.cover && manifest.preview?.video)
const out = join(__dirname, '../apps/desktop/out/open-styles')
if (!process.argv.includes('--check')) {
  mkdirSync(out, { recursive: true })
  writeFileSync(join(out, '蓝纸片场.GSmotion'), bytes)
}
console.log(manifest.name, manifest.version, bytes.length, createHash('sha256').update(bytes).digest('hex'))
