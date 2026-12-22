// 把命令行工具打成独立的 dist/kb-plugin.mjs（带上 zod，开发者机器上不用装依赖）。
// 版式描述的校验（连着软件的动效库，约 11 MB）另打一份 dist/kb-plugin-layouts.mjs，validate 用到时才加载。
import { build } from 'esbuild'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
await build({
  entryPoints: [resolve(root, 'src/cli.ts')],
  outfile: resolve(root, 'dist/kb-plugin.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node18',
  banner: { js: '#!/usr/bin/env node' },
  logLevel: 'info'
})
await build({
  entryPoints: [resolve(root, 'scripts/layoutCheck.ts')],
  outfile: resolve(root, 'dist/kb-plugin-layouts.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node18',
  logLevel: 'warning'
})
// 顺手生成版式描述参考手册（docs/layout-reference.md）：动效库装载时会往控制台打自检日志，生成期间静音
const quiet = { log: console.log, warn: console.warn }
console.log = console.warn = () => undefined
let reference
try {
  const mod = await import(pathToFileURL(resolve(root, 'dist/kb-plugin-layouts.mjs')).href)
  reference = mod.layoutReference()
} finally {
  Object.assign(console, quiet)
}
await mkdir(resolve(root, 'docs'), { recursive: true })
await writeFile(resolve(root, 'docs/layout-reference.md'), reference, 'utf8')
console.log(`  docs/layout-reference.md  ${(Buffer.byteLength(reference) / 1024).toFixed(1)}kb`)
