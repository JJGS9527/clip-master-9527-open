// 从开源版资源表建立预览索引。可选参数是已有预览媒体的目录，仅复制表中列出的文件。
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const dest = resolve(here, '../../素材/技能预览')
const source = process.argv[2] ? resolve(process.argv[2]) : dest
const SKILLS = JSON.parse(readFileSync(join(here, 'skill-previews.json'), 'utf8'))
const valid = /^[a-z0-9][a-z0-9-]{0,60}$/
const skills = {}
const names = new Set()

for (const [slug, { styles, overview }] of Object.entries(SKILLS)) {
  if (!valid.test(slug)) throw new Error('无效技能名 ' + slug)
  if (overview) names.add(slug)
  for (const style of styles) {
    const name = slug + '--' + style.id
    if (!valid.test(style.id) || names.has(name)) throw new Error('重复或无效的预览 ' + name)
    names.add(name)
  }
  if (styles.length) skills[slug] = styles
}

mkdirSync(dest, { recursive: true })
for (const base of names) {
  for (const ext of ['.webm', '.jpg']) {
    const file = base + ext
    const src = join(source, file)
    const dst = join(dest, file)
    if (!existsSync(src) || !statSync(src).size) throw new Error('缺少预览资源 ' + file)
    if (src !== dst) copyFileSync(src, dst)
  }
}
writeFileSync(join(dest, 'styles.json'), JSON.stringify({ version: 1, skills }, null, 2) + '\n')
console.log(Object.keys(SKILLS).length + ' 项技能，' + names.size + ' 组视频与封面')
