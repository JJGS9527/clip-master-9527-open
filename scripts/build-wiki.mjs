// SPDX-License-Identifier: GPL-3.0-only
// Convert the browsable documentation to GitHub Wiki links. No network or Git writes.
import assert from 'node:assert/strict'
import {existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {dirname, join, posix, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = file => readFileSync(join(root,file),'utf8').replaceAll('\r\n','\n')
const {repository, homepage} = JSON.parse(read('package.json'))
const url = repository.url.replace(/\.git$/, '')
const raw = url.replace('github.com/', 'raw.githubusercontent.com/')+'/main/'
const folder = 'docs/wiki'
const files = readdirSync(join(root,folder)).filter(f => f.endsWith('.md'))
const pages = new Map()
const wiki = file => url+'/wiki/'+encodeURIComponent(file.slice(0,-3))
const links = []
const home = 'Home.md'
assert(files.includes(home))

for (const file of files) {
  const source = read(folder+'/'+file)
  const title = source.match(/^# (.+)\n/)?.[1]
  assert(title, file+' 缺少标题')
  const body = file === home ? source : source.slice(source.indexOf('\n')).trimStart()
  const markdown = body.replace(/(!\[[^\]\n]*\]\(|\]\()([^\s()]+)\)/g, (_,prefix,target) => {
    if (/^https:\/\//.test(target) || target.startsWith('#')) return prefix+target+')'
    const [local, hash] = target.split('#')
    const path = posix.normalize(posix.join(folder,local))
    assert(!path.startsWith('../') && existsSync(join(root,path)), file+' → '+target)
    const anchor = hash ? '#'+hash : ''
    if (path.startsWith(folder+'/')) {
      const dest = posix.basename(path)
      assert(files.includes(dest), target)
      if (file === home && dest !== home && !links.includes(dest)) links.push(dest)
      return prefix+wiki(dest)+anchor+')'
    }
    const address = prefix.startsWith('!') ? raw : url+'/blob/main/'
    return prefix+address+encodeURI(path)+anchor+')'
  })
  pages.set(file, {title,markdown})
}
assert.equal(links.length,files.length-1,'每一页都需要在首页提供入口')
const nav = links.map(file => '- ['+pages.get(file).title+']('+wiki(file)+')')
pages.set('_Sidebar.md',{markdown:[
  '**[剪辑高手9527 · 首页]('+url+'/wiki)**', '', ...nav, '',
  '---', '', '- [剪辑风格明细]('+url+'/blob/main/docs/style-counts.md)',
  '- [下载便携版]('+url+'/releases/latest)', '- [在线样片]('+homepage+'showcase.html)', ''
].join('\n')})
pages.set('_Footer.md',{markdown:'[使用手册首页]('+url+'/wiki)　·　[开源仓库]('+url+')　·　[更新记录]('+url+'/releases)　·　[反馈问题]('+url+'/issues/new/choose)\n'})

if (!process.argv.includes('--check')) {
  const args = process.argv.slice(2)
  assert(args.length === 2 && args[0] === '--output', '请用 --output 指定一个空的导出目录')
  const out = resolve(args[1])
  mkdirSync(out,{recursive:true})
  assert.equal(readdirSync(out).length,0,'请使用空目录，避免覆盖已有文档')
  for (const [file,{markdown}] of pages) writeFileSync(join(out,file),markdown,{flag:'wx'})
}
console.log('Wiki', files.length, '页，已检查首页入口、侧栏和页脚')
