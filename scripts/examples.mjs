// SPDX-License-Identifier: GPL-3.0-only
import { createHash } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = dirname(dirname(fileURLToPath(import.meta.url)))
const samples = join(repo, 'examples')
const [which = 'portrait', input] = process.argv.slice(2)
const titles = { portrait: '人像实验室', tides: '潮汐与星河', depth: '海岸推镜' }
if (!Object.hasOwn(titles, which)) throw Error('请选择 portrait、tides 或 depth')
const name = titles[which]
const source = JSON.parse(readFileSync(join(samples, which + '.json'), 'utf8'))
const provenance = JSON.parse(readFileSync(join(samples, 'media.json'), 'utf8'))
const dir = resolve(input || join(samples, 'media'))
const targetDir = resolve(repo, '..', '示例工程')
for (const asset of source.assets) {
  if (!['video', 'audio', 'image'].includes(asset.kind)) continue
  const key = asset.path
  if (key !== basename(key) || !Object.hasOwn(provenance, key)) throw Error('模板引用无效')
  const record = provenance[key]
  const file = join(record.bundled ? samples : dir, key)
  if (!existsSync(file)) {
    console.error('缺少', file, '\n下载与命名方法见 docs/media/SOURCES.md。')
    process.exit(1)
  }
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  if (hash.digest('hex') !== record.sha256) throw Error('文件与实拍用的版本不同，请对照素材清单核实分辨率和版本。' + key)
  asset.path = file
}
mkdirSync(targetDir, { recursive: true })
const output = join(targetDir, name + '.jjgs9527')
if (existsSync(output)) {
  console.log('已保留现有示例，未覆盖。重建前可把它另存为其他名字。', output)
} else {
  writeFileSync(output, JSON.stringify(source, null, 2) + '\n', { flag: 'wx' })
  console.log('已生成', output)
}
console.log('在剪辑高手9527 开源版中按 Ctrl+O 打开。工程通过路径引用素材，请保留素材目录。')

