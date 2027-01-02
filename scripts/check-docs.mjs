// SPDX-License-Identifier: GPL-3.0-only
// Read-only checks for the public guide, local web pages and reproducible examples.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, resolve, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const file = name => resolve(root, name)
const read = name => readFileSync(file(name), 'utf8').replace(/^\uFEFF/, '').replaceAll('\r\n', '\n')
const json = name => JSON.parse(read(name))
const hash = name => createHash('sha256').update(readFileSync(file(name))).digest('hex')
const repo = json('package.json')
const blob = repo.repository.url.replace(/\.git$/, '') + '/blob/main/'
const pages = repo.homepage
const raw = blob.replace('github.com/', 'raw.githubusercontent.com/').replace('/blob/main/', '/main/')
const guides = ['README.md', 'README.en.md']
assert.ok(read('README.md').startsWith('<div lang="zh-CN"') && read('README.md').includes('href="README.en.md"'))
assert.ok(read('README.en.md').startsWith('<div lang="en"') && read('README.en.md').includes('href="README.md"'))
const sources = [
  ...guides, 'README.zh-CN.md', 'NOTICE.md', 'CONTRIBUTING.md', 'examples/README.md',
  'SECURITY.md', 'CODE_OF_CONDUCT.md', '.github/pull_request_template.md',
  ...readdirSync(file('docs'), {recursive:true}).filter(p => /\.(md|html)$/.test(p)).map(p => 'docs/' + p)
]
const showcase = read('docs/showcase-data.js')
const {groups} = JSON.parse(showcase.slice(showcase.indexOf('{'),showcase.lastIndexOf('}')+1))
const clips = new Set(groups.flatMap(g => g.samples.map(s => g.slug+'/'+s.id)))
const local = new Set()
let links = 0
function check(from, input) {
  if (!input) return
  let value = input.replaceAll('&amp;', '&')
  let base = dirname(file(from))
  if (value.startsWith(pages)) {
    value = value.slice(pages.length)
    if (!value || /^[?#]/.test(value)) value = 'index.html' + value
    base = file('docs')
  } else if (value.startsWith(blob) || value.startsWith(raw)) {
    value = value.slice(value.startsWith(blob) ? blob.length : raw.length)
    base = root
  } else if (/^https?:\/\//.test(value)) return
  const [route, fragment] = value.split('#')
  const name = decodeURIComponent(route.split('?')[0])
  const dst = name ? resolve(base, name) : file(from)
  const rel = relative(root, dst)
  assert.ok(!rel.startsWith('..' + sep) && dst.startsWith(root + sep), from + ' → ' + value)
  assert.ok(existsSync(dst), '找不到引用 ' + from + ' → ' + value)
  // Catch Windows-only case mistakes before serving the same tree on GitHub.
  if (!local.has(rel)) {
    let cur = root
    for (const part of rel.split(sep)) {
      assert.ok(readdirSync(cur).includes(part), '大小写不一致 ' + rel)
      cur = resolve(cur, part)
    }
    local.add(rel)
  }
  if (fragment && rel.split(sep).join('/') === 'docs/showcase.html' && fragment.includes('/')) {
    assert.ok(clips.has(fragment), from + ' 样片编号不存在 ' + fragment)
  }
  if (fragment && /^[a-zA-Z][\w-]*$/.test(fragment) && statSync(dst).isFile()) {
    assert.ok(read(rel).includes('id="' + fragment + '"'), '锚点不存在 ' + value)
  }
  links++
}

for (const from of sources) {
  const body = read(from).replace(/```[\s\S]*?```/g, '')
  for (const [,url] of body.matchAll(/\]\(([^)\s]+)\)/g)) check(from, url)
  for (const [,url] of body.matchAll(/\b(?:href|src|poster)="([^"]+)"/g)) check(from, url)
}
const main = read('docs/index.html')
const download = main.match(/href="([^"]+\/releases\/download\/v([\d.]+)\/ClipMaster9527Open-([\d.]+)-Windows-x64\.zip)"/)
assert.ok(download && download[2] === download[3], '主页下载地址与版本不一致')
for (const f of guides) {
  const links = read(f).match(/https:\/\/github\.com\/[^\s")]+\/ClipMaster9527Open-[\d.]+-Windows-x64\.zip/g)
  assert.deepEqual(links, [download[1], download[1]], f + ' 的按钮和正文应与主页下载相同的程序')
}
for (const [,name] of main.matchAll(/data-shot="([a-z]+)"/g)) check('docs/index.html','media/' + name + '.webp')
for (let i=0; i<6; i++) check('docs/index.html','media/face-' + i + '.jpg')
const intro = 'docs/media/tour.mp4'
const attribution = read('docs/media/SOURCES.md')
assert.ok(attribution.includes(hash(intro)), '介绍片校验码已变化')
assert.equal(hash('apps/desktop/build/icon.png'), hash('docs/media/icon.png'), '网站标志已过期')
const chapters = [...main.matchAll(/data-t="([\d.]+)"/g)].map(m => +m[1])
assert.equal(chapters.length, 15)
assert.equal(chapters[0], 0)
for (const t of chapters) {
  assert.ok(t < 626.875 && guides.every(f => read(f).includes('?t=' + t + ')')), '章节链接不同步 ' + t)
}
const cutList = read('docs/media/tour-shots.csv').trim().split(/\r?\n/).slice(1)
assert.equal(cutList.length, 97)
assert.equal(new Set(cutList.map(line => line.split(',')[2])).size, 38)
assert.equal(new Set(cutList.filter(line => line.split(',')[2] === '1').map(line => line.split(',')[5])).size, 8)
assert.ok(chapters.every((t, i) => !i || t > chapters[i - 1]))
const srt = read('docs/media/tour.zh-CN.srt').trim().split(/\n\n+/)
const vtt = read('docs/media/tour.zh-CN.vtt').trim().split(/\n\n+/)
assert.equal(vtt.shift(), 'WEBVTT')
assert.equal(srt.length, 206)
assert.equal(vtt.length, srt.length)
let stop = 0
for (const [i, block] of srt.entries()) {
  const [id, cue, ...lines] = block.split('\n')
  assert.equal(Number(id), i + 1)
  assert.equal([cue.replaceAll(',', '.'), ...lines].join('\n'), vtt[i])
  const [a, b] = cue.split(' --> ').map(t => t.replace(',','.').split(':').reduce((s,n) => s*60 + Number(n), 0))
  assert.ok(a >= stop && b > a && b <= 626.875 && lines.join('').trim(), '时间有误 ' + id)
  stop = b
}

const media = json('examples/media.json')
const csv = read('docs/media/sources.csv')
for (const [key, record] of Object.entries(media)) {
  if (record.bundled) assert.equal(hash('examples/' + key), record.sha256, key)
  else assert.ok(csv.split('\n').some(row => row.startsWith(key + ',') && row.includes(record.sha256)), key)
}
for (const [name, frames] of [['portrait',450],['tides',465],['depth',465]]) {
  const project = json('examples/' + name + '.json')
  const mainTrack = project.timelines.find(t => t.id === project.activeTimelineId)
  assert.ok(mainTrack)
  assert.equal(project.fps, 30)
  const end = Math.max(...mainTrack.clips.map(c => c.startFrame + c.outFrame - c.inFrame))
  assert.equal(end, frames)
  for (const a of project.assets) {
    if (['audio','video','image'].includes(a.kind)) assert.ok(Object.hasOwn(media, a.path), name + ' → ' + a.path)
    else assert.match(a.path, /^kb-/)
  }
  for (const timeline of project.timelines) {
    for (const clip of timeline.clips) {
      assert.ok(timeline.tracks.some(t => t.id === clip.trackId) && project.assets.some(a => a.id === clip.assetId))
    }
  }
}

const js = read('docs/catalog-data.js')
const catalog = JSON.parse(js.slice(js.indexOf('window.ClipMasterCatalog=') + 'window.ClipMasterCatalog='.length))
assert.equal(catalog.version, repo.version)
const catalogPage = readFileSync(resolve(root, 'docs/catalog.html'), 'utf8')
const expectedCount = catalog.rows.length.toLocaleString('en-US') + ' 条记录'
assert.equal(catalogPage.split(expectedCount).length - 1, 2, '目录介绍与实际条目数不同，请重新运行 npm run docs:catalog')
const counts = {}
for (const [kind, , title, id, , fields, guide] of catalog.rows) {
  assert.ok(kind && title && id)
  counts[kind] = (counts[kind] || 0) + 1
  for (const index of fields) assert.ok(catalog.pool[index], id + ' 参数引用有误')
}
assert.deepEqual(counts, catalog.counts)
for (const doc of new Set(catalog.rows.map(r => r[6]))) check('docs/catalog.html', doc)
const face = catalog.rows.filter(r => r[0] === '视频效果' && r[1] === '人脸')
const faceGuide = read('docs/reference/face.md')
assert.equal(face.length, 29)
for (const rec of face) assert.ok(faceGuide.includes(rec[3]) && faceGuide.includes(rec[4]), rec[3])
assert.equal(counts['窗口'], Object.keys(json('docs/reference/panels.json')).length)
assert.equal(counts.MCP, json('docs/reference/mcp-index.json').length)
for (const f of guides) assert.ok(read(f).includes(catalog.rows.length.toLocaleString('zh-CN')), f)
assert.ok(main.includes(catalog.rows.length.toLocaleString('zh-CN')))
console.log('文档通过', sources.length, '页', links, '条本地引用', local.size, '个目标')
console.log('媒体通过', chapters.length, '章', srt.length, '条字幕', '3 个工程模板')
console.log('目录通过', catalog.rows.length, '条记录', catalog.pool.length, '组参数')
