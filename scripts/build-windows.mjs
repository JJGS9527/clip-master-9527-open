// SPDX-License-Identifier: GPL-3.0-only
// Generate the searchable, static workflow guide from the same Markdown GitHub renders.
import fs from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = path => fs.readFileSync(resolve(root, path),'utf8').replaceAll('\r\n','\n')
const index = read('docs/index.html')
const pkg = JSON.parse(read('package.json'))
const repo = pkg.repository.url.replace(/\.git$/, '')
const doc = repo + '/blob/main/docs'
const guide = read('docs/windows.md')
const groups = []
const ids = new Set()
const seen = new Set()
function esc(v) {
  return String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
}
for (const input of guide.split('\n')) {
  if (input.startsWith('## ')) groups.push({name:input.slice(3), entries:[]})
  if (!input.startsWith('| [')) continue
  const columns = input.slice(1,-1).split('|').map(c=>c.trim())
  assert.equal(columns.length, 4, '需要四列 ' + columns[0])
  const [,name,source] = columns[0].match(/^\[([^\]]+)\]\(\.\.\/([a-zA-Z0-9_.\-\/]+)\)$/) || []
  assert.ok(name && source && !source.includes('..') && fs.existsSync(resolve(root,source)), '检查文件 ' + columns[0])
  const id = source.split('/').slice(-2).join('-').replace(/\.[a-z]+$/, '')
  assert.ok(!ids.has(id), '重复窗口 ID ' + id)
  ids.add(id)
  seen.add(source)
  const [,entry,steps,notes] = columns
  assert.ok(entry && steps && notes)
  groups.at(-1).entries.push({id,name,source,entry,steps,notes})
}
const app = 'apps/desktop/src/renderer/src/'
const editors = fs.readdirSync(resolve(root,app),{recursive:true})
  .filter(f=>/(Modal|Dialog|Panel|Sheet|Window|Drawer|Editor|Workspace|Manager|Wizard|Popover|Lab|Overlay|Page|Screen)\.tsx$/.test(f))
  .map(f=>app+f.replaceAll('\\','/'))
for (const editor of editors) assert.ok(seen.has(editor),'缺少窗口用法 ' + editor)
const total = ids.size
assert.ok(guide.includes('**'+total+' 条操作说明**'), '更新 windows.md 的条目数')
const style = index.match(/<link rel="icon"[^>]+>\s*<link rel="stylesheet"[^>]+>/)[0]
const nav = index.slice(index.indexOf('<a class="skip"'),index.indexOf('</header>')+9)
const foot = index.slice(index.indexOf('<footer>'))
const cards = groups.map(({name,entries},i)=>`<section class="workgroup" data-area="${i}">
<h2>${esc(name)} <small>${entries.length}</small></h2>
${entries.map(r=>`<details id="${r.id}" class="workrow">
<summary><strong>${esc(r.name)}</strong><span>${esc(r.entry)}</span></summary>
<div><p>${esc(r.steps)}</p><p class="watch">${esc(r.notes)}</p>
<div class="worklinks"><a href="${repo}/blob/main/${r.source}">查看实现 ↗</a><a href="#${r.id}">定位到此项</a></div></div>
</details>`).join('\n')}
</section>`).join('\n')
const page = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="theme-color" content="#0b1016">
<title>窗口与操作手册 · 剪辑高手9527 开源版</title>
<meta name="description" content="按任务查找 ${total} 条操作说明，包含窗口入口、操作方法、注意事项和对应源码。">
<meta property="og:image" content="${pkg.homepage}media/editor.webp">
${style}
<script defer src="windows.js"></script>
</head>
<body>
${nav}
<main class="frame directory handbook" id="main">
  <section class="hero">
    <div class="eyebrow">CLIPMASTER 9527　/　窗口指南</div>
    <div class="titlebar"><h1>从哪里<span>开始？</span></h1><a href="./index.html">← 回去看分章演示</a></div>
    <p>展开一项，查看入口、操作步骤和注意事项。想知道一个参数能调多大，请去<a href="catalog.html">功能与参数目录</a>。</p>
  </section>
  <form id="finder" role="search">
    <div class="filters">
      <label>搜窗口、操作或源码名称<input id="lookup" type="search" placeholder="例如　抠像、按时间配音、摄像机" maxlength="160" autocomplete="off" aria-controls="worklist"></label>
      <label>工作环节<select id="area" aria-controls="worklist"><option value="">全部环节</option>
      ${groups.map(({name},i)=>`<option value="${i}">${esc(name)}</option>`).join('\n')}
      </select></label><button class="reset" type="reset">重置</button>
    </div>
    <div class="try"><span>试试看</span>${['美颜','变脸','TTS','剪气口','AI 画布','3D','抠像','录屏','MIDI','插件'].map(t=>`<button type="button">${t}</button>`).join('')}</div>
  </form>
  <div class="resultHead"><strong id="summary" role="status">${total} 条操作说明</strong>
    <button id="expand" type="button">展开匹配项</button>
  </div>
  <div id="worklist">
${cards}
  </div>
  <aside class="fineprint"><h2>接下来读什么</h2>
    <p>本手册按使用场景归类，包含面板、窗口、插件和外部流程。具体入口随素材、布局和设置变化。开发版与打包版默认值也有区别。</p>
    <p><a href="${doc}/windows.md">在 GitHub 阅读</a>　·　<a href="${doc}/guide.md">21 个面板图解</a>　·　<a href="${doc}/experiments.md">实验开关</a>　·　<a href="${doc}/reference/face.md">人脸和口型</a>　·　<a href="${doc}/reference/voice.md">配音和转写</a>　·　<a href="#main">回到顶部 ↑</a></p>
  </aside>
</main>
${foot}`
const target = resolve(root,'docs/windows.html')
if (process.argv.includes('--check')) assert.equal(read('docs/windows.html') === page, true,'请运行 npm run docs:windows 更新窗口手册')
else fs.writeFileSync(target, page)
console.log('窗口指南',groups.length,'组',total,'项，已覆盖',editors.length,'个面板与编辑组件')
