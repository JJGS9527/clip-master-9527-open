// SPDX-License-Identifier: GPL-3.0-only
// 从当前源码根目录运行。使用上游 cloc 2.12，结果只含分组计数。
import { existsSync, readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { basename } from 'node:path'

const bins = process.argv.slice(2)
if (!bins.length) bins.push('cloc')
const groups = [
  ['桌面应用', ['apps/desktop/src']],
  ['共享引擎与 SDK', readdirSync('packages').filter(s => s !== 'license-core').map(s => 'packages/' + s + '/src')],
  ['动效运行时与组件', ['apps/desktop/resources/mg/kit', 'apps/desktop/resources/mg/runtime.js', 'apps/desktop/resources/mg/worker.cjs']],
  ['内置插件', ['plugins']],
  ['授权组件与配套服务', ['apps/license-cloud/src', 'apps/license-console/src', 'packages/license-core/src']]
]
const options = [
  '--json', '--by-file', '--quiet', '--skip-uniqueness', '--max-file-size=100', '--timeout=0',
  '--exclude-dir=node_modules,dist,out,build,release,vendor,third_party,fixtures,tests,__tests__,__snapshots__,coverage',
  '--include-ext=ts,tsx,js,jsx,mjs,cjs,mts,cts,css,cs,html,frag,glsl,vert,py,rs,cpp,h,c',
  '--not-match-f=^(mv18TrackData|emojiAssets)[.]ts$|[.](test|spec|min)[.][a-z]+$'
]
const zero = () => ({ files: 0, code: 0, comment: 0, blank: 0 })
function merge(dst, src) {
  for (const k in dst) dst[k] += Number(src[k])
}
function byGroup(list) {
  const input = list.filter(d => existsSync(d))
  if (!input.length) return zero()
  const proc = spawnSync(bins[0], [...bins.slice(1), ...options, ...input], {
    env: { ...process.env, PERL_HASH_SEED: '0', PERL_PERTURB_KEYS: '0' }, windowsHide: true, encoding: 'utf8', maxBuffer: 67108864
  })
  if (proc.error) throw proc.error
  if (proc.status !== 0) throw new Error('cloc exit ' + proc.status + ' ' + proc.stderr.slice(0, 300))
  const stats = JSON.parse(proc.stdout)
  if (String(stats.header.cloc_version) !== '2.12') throw Error('Use cloc 2.12 for a comparable result.')
  const sum = zero()
  for (const [name, item] of Object.entries(stats)) {
    if (!item.language) continue
    if (['mv18TrackData.ts', 'emojiAssets.ts'].includes(basename(name))) throw Error('Unexpected embedded data')
    merge(sum, { ...item, files: 1 })
  }
  if (sum.code !== stats.SUM.code || sum.files !== stats.header.n_files) throw Error('Partial cloc output')
  return sum
}
const sections = Object.fromEntries(groups.map(([title, list]) => [title, byGroup(list)]))
const desktop = zero(), all = zero()
for (const [name, counts] of Object.entries(sections)) {
  if (name !== groups.at(-1)[0]) merge(desktop, counts)
  merge(all, counts)
}
console.log(JSON.stringify({ counter: 'cloc 2.12', sections, desktop, all }, null, 2))
