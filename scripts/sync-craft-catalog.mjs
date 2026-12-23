// A code-only installation can still choose every style by stable ID before any media is staged.
// Read the maintained option list. Never inspect sample frames or rely on a shared name across skills.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dest = resolve(root, 'apps/desktop/src/renderer/src/lib/craft')
const require = createRequire(import.meta.url)
const bundled = require('esbuild').buildSync({
  entryPoints: [resolve(dest, 'profiles.ts')], bundle: true, write: false, platform: 'node', format: 'cjs'
})
const mod = { exports: {} }
new Function('module', 'exports', bundled.outputFiles[0].text)(mod, mod.exports)
const { films, utilities } = mod.exports
const read = p => readFileSync(resolve(root, p), 'utf8').replace(/^\uFEFF/, '')
const options = Object.fromEntries(Object.entries(JSON.parse(read('scripts/skill-previews.json'))).map(([k, v]) => [k, v.styles]))
const lines = [
  '// Generated with node scripts/sync-craft-catalog.mjs. The source of truth is the style registry.',
  'export type Option = { id: string; name: string; desc?: string; hint?: string; group?: string }',
  'export const catalog: Record<string, Option[]> = {'
]
for (const slug of Object.keys({ ...films, ...utilities })) {
  const rows = options[slug] || []
  if (!rows.length && films[slug]) throw Error('风格目录缺少 ' + slug)
  const seen = new Set()
  lines.push("  '" + slug + "': [")
  for (const { id, name, desc, hint, group } of rows) {
    if (!id || !name || seen.has(id) || !/^[a-z0-9][a-z0-9-]*$/.test(id)) throw Error(slug + '/' + id)
    seen.add(id)
    lines.push('    ' + JSON.stringify({ id, name, desc: desc || undefined, hint: hint || undefined, group: group || undefined }) + ',')
  }
  lines.push('  ],')
}
lines.push('}', '')
const path = resolve(dest, 'catalog.ts')
if (process.argv.includes('--check')) {
  if (read(path).replace(/\r\n/g, '\n') !== lines.join('\n')) throw Error('技能选项有更新，请重建风格目录')
} else writeFileSync(path, lines.join('\n'))
