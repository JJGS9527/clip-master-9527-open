// SPDX-License-Identifier: GPL-3.0-only
// 将网站上的剪辑技能样片装到编辑器的本地预览目录。只复制清单中的文件。
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const docs = join(root, 'docs')
const globalData = readFileSync(join(docs, 'showcase-data.js'), 'utf8').trim()
const { groups } = JSON.parse(globalData.slice(globalData.indexOf('{'), globalData.lastIndexOf('}') + 1))
const registry = JSON.parse(readFileSync(join(root, 'scripts/skill-previews.json'), 'utf8'))
const dest = join(root, 'apps/desktop/out/open-previews')
const samples = new Set()
const styles = {}
const allowed = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const digest = b => createHash('sha256').update(b).digest('hex')
const files = []
const hashes = new Map()
for (const row of readFileSync(join(docs, 'media/showcase-index.csv'), 'utf8').trim().split(/\r?\n/).slice(1)) {
  // 仅从稳定的相对路径和两列 SHA-256 读取字段，不依赖带标点的中文名称。
  const match = /,(media\/skills\/[a-z0-9-]+\/[a-z0-9-]+\.mp4),([0-9a-f]{64}),([0-9a-f]{64}),/.exec(row)
  assert(match && !hashes.has(match[1]), '样片校验清单缺项或重复')
  hashes.set(match[1], match.slice(2))
}
assert.equal(groups.length, 38)
for (const { skill, slug, samples: items } of groups) {
  assert(allowed.test(skill) && allowed.test(slug) && registry[skill] && !styles[skill], skill)
  const official = registry[skill].styles.map(s => s.id)
  assert.deepEqual(items.map(s => s.id), official, skill + ' 样式或顺序不匹配')
  styles[skill] = items.map(({ id, title, description, portrait, hint, group }) => {
    const key = skill + '--' + id
    assert(allowed.test(id) && !samples.has(key), key)
    samples.add(key)
    const url = 'media/skills/' + slug + '/' + id
    const pair = hashes.get(url + '.mp4')
    assert(pair, key + ' 缺校验信息')
    for (const [i, ext] of ['.mp4','.webp'].entries()) {
      const src = join(docs, url + ext)
      assert(lstatSync(src).isFile() && digest(readFileSync(src)) === pair[i], src)
      files.push([src, key + ext])
    }
    return { id, name: title, desc: description, portrait, hint, group }
  })
}
assert.equal(samples.size, groups.reduce((count, group) => count + registry[group.skill].styles.length, 0))
assert(samples.size >= 659, '剪辑技能预览有缺失')
const avatars = styles['character-host'].filter(item => item.id.startsWith('avatar-'))
assert.equal(avatars.length, 19)
for (const item of avatars) {
  const def = registry['character-host'].styles.find(row => row.id === item.id)
  assert.equal(item.name, def.name)
  assert.equal(item.group, def.group)
  assert.equal(item.hint, 'make_avatar_host character: ' + item.id.slice(7))
}
for (const column of [0, 1]) {
  const digests = avatars.map(item => hashes.get('media/skills/character-host/' + item.id + '.mp4')[column])
  assert.equal(new Set(digests).size, avatars.length, '每位二维角色都需要独立视频和封面')
}
assert.equal(hashes.size, samples.size)
if (!process.argv.includes('--check')) {
  for (const dir of [dirname(dest), dest]) {
    if (existsSync(dir)) assert(lstatSync(dir).isDirectory() && !lstatSync(dir).isSymbolicLink(), dir)
  }
  mkdirSync(dest, {recursive:true})
  const valid = new Set(['styles.json', '素材说明.txt', ...files.map(pair => pair[1])])
  for (const entry of readdirSync(dest)) {
    const p = join(dest, entry)
    assert(valid.has(entry) && lstatSync(p).isFile() && lstatSync(p).nlink === 1, '请检查已有输出文件 ' + entry)
  }
  for (const [src, file] of files) copyFileSync(src, join(dest, file))
  writeFileSync(join(dest, 'styles.json'), JSON.stringify({version:1, skills:styles}, null, 2))
  writeFileSync(join(dest, '素材说明.txt'), [
    '剪辑高手9527 开源版 · ' + groups.length + ' 个剪辑技能，' + samples.size + ' 条样片。',
    '视频使用本次下载的 Pexels 镜头、软件自带的角色、图形和原创配音。三维与 AI 功能使用时需另配相应插件或模型。',
    '部分样片含快速切换和闪光。卡点配乐 Funkorama © Kevin MacLeod (incompetech.com)，CC BY 4.0，节选、裁切和混音。',
    'https://creativecommons.org/licenses/by/4.0/',
    '逐条素材、作者和其他署名见便携版的说明文件夹，以及 https://github.com/JJGS9527/clip-master-9527-open/blob/main/docs/media/SOURCES.md'
  ].join('\r\n'))
}
console.log('[样片] %d 个技能，%d 条视频，%d 个文件通过 SHA-256 核验', groups.length, samples.size, files.length)
