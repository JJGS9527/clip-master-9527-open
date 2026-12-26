// SPDX-License-Identifier: GPL-3.0-only
// 加载实际注册表并核对所有公开入口。默认只需要源码和 npm 依赖。
import { buildSync } from 'esbuild'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const source = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const desktop = join(source, 'apps/desktop')
const read = file => readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
const json = file => JSON.parse(read(file))
const sourcePkg = json(join(source, 'package.json'))
const desktopPkg = json(join(desktop, 'package.json'))
const locked = json(join(source, 'package-lock.json')).packages
assert.equal(sourcePkg.version, desktopPkg.version, '应用与源码版本不匹配')
assert.match(read(join(source, 'LICENSE')), /GNU GENERAL PUBLIC LICENSE\s+Version 3, 29 June 2007/)
for (const name of ['', 'apps/desktop', ...readdirSync(join(source, 'packages')).map(n => 'packages/' + n)]) {
  if (!existsSync(join(source, name, 'package.json'))) continue
  assert.equal(json(join(source, name, 'package.json')).license, 'GPL-3.0-only', name + ' license')
  assert.equal(locked[name]?.license, 'GPL-3.0-only', name + ' lock')
}
function registry(file) {
  const absolute = join(desktop, 'src', file)
  const result = buildSync({ entryPoints:[absolute], write:false, bundle:true, platform:'node',
    target:'node22', format:'cjs', tsconfig:join(desktop,'tsconfig.web.json') })
  const mod = { exports:{} }
  new Function('module', 'exports', 'require', result.outputFiles[0].text)(mod, mod.exports, createRequire(absolute))
  return mod.exports
}
const { BUILTIN_SKILLS: skills } = registry('renderer/src/lib/agentSkills.ts')
const { AGENT_TOOLS: tools } = registry('shared/agentChat.ts')
const skillsById = new Map(skills.map(row => [row.slug,row]))
const toolsById = new Set(tools.map(row => row.name))
const previews = json(join(source, 'scripts/skill-previews.json'))
assert.equal(skillsById.size, skills.length, '技能 ID 重复')
assert.equal(toolsById.size, tools.length, '工具 ID 重复')
assert.deepEqual([...skillsById.keys()].sort(), Object.keys(previews).sort(), '技能与预览表不一致')
assert(skills.length >= 53 && tools.length >= 256, '内置能力缺失，请核对变更')
const stale = /(?:editor-(?:style|remake)|blogger-style)-\d|koubo-(?:mv-90s|highlight)\b|make_(?:editor\d+|mv90s|compare_promo|promo\b|showreel\b|frenzy_beats|filter_(?:frame|beats)|beat_style)|剪辑师\s*(?:系列|技能|\d)|\bKB_LICENSE\w*|license:(?:status|verify|activate|unbind)|\b(?:[Vv]erifyLicense|[Ll]icenseGate|[Aa]ctivationDialog|[Ll]icenseService)\b/
function rejectObsolete(data, where) {
  const hit = stale.exec(data)
  if (hit) throw new Error(where + ' 有失效入口 ' + hit[0])
}
for (const skill of skills) {
  rejectObsolete(JSON.stringify(skill),skill.slug)
  for (const name of skill.tools ?? []) assert(toolsById.has(name) || name === 'save_project', skill.slug + ' 引用未知工具 ' + name)
}
for (const tool of tools) rejectObsolete(JSON.stringify(tool), tool.name)
rejectObsolete(JSON.stringify(previews), '预览目录')
for (const key of ['load_skill','read_timeline','import_media','place_asset','add_subtitle','add_effect','capture_preview','export_video','record_timeline']) {
  assert(toolsById.has(key), '缺少工具 ' + key)
}
// 新增工具时，核对应用源码、工作台与 MCP 的入口，避免只在界面上隐藏。
for (const sub of ['main','preload','renderer/src','shared']) {
  const base = join(desktop, 'src', sub)
  for (const part of readdirSync(base, {recursive:true})) {
    if (!/\.(?:[cm]?ts|tsx|[cm]?js|jsx|css)$/i.test(part)) continue
    const file = join(base, part)
    rejectObsolete(read(file), relative(source,file))
  }
}
assert(!existsSync(join(desktop,'src/main/license')), '开源版不包含授权模块')
const { buildMcpToolList, isMcpForwardable } = registry('shared/mcp.ts')
for (const tool of buildMcpToolList('all',false)) {
  assert(!tool.name.startsWith('account_'), '账号管理关闭时不应列出账号工具')
  rejectObsolete(JSON.stringify(tool),tool.name)
}
for (const name of ['account_list','account_request_review','account_publish']) {
  assert(!isMcpForwardable(name,false), name + ' 关闭后不应转发')
  assert(buildMcpToolList('all',true).some(t => t.name === name), name + ' 缺少独立实验开关')
}
assert(previews['koubo-gsmotion'].styles.some(item=>item.id==='bluepaper'))
const names = new Set(), styles = {}
const safe = /^[a-z0-9][a-z0-9-]{0,60}$/
for (const [slug, row] of Object.entries(previews)) {
  assert(safe.test(slug))
  if (row.overview) names.add(slug)
  if (row.styles.length) styles[slug] = row.styles
  for (const style of row.styles) {
    const name = slug + '--' + style.id
    assert(safe.test(style.id) && !names.has(name), name)
    names.add(name)
  }
}
for (const rel of ['apps/desktop/src/main/license','apps/license-server','packages/license-core','.kb-resource-secret']) {
  assert(!existsSync(join(source,rel)), '不应包含此目录或文件 ' + rel)
}
console.log('[功能] ' + skills.length + ' 项技能，' + tools.length + ' 个工具，' + names.size + ' 组预览引用')
if (process.argv.includes('--assets')) {
  const dir = resolve(source, '../素材/技能预览')
  assert.deepEqual(json(join(dir,'styles.json')), {version:1,skills:styles}, '请先重建预览索引')
  const expected = [...names].flatMap(n => [n+'.webm',n+'.jpg']).sort()
  assert.deepEqual(readdirSync(dir).filter(f => /\.(?:webm|jpg)$/i.test(f)).sort(), expected, '预览文件有遗漏或多余')
  for (const file of expected) assert(statSync(join(dir,file)).size > 0, '空文件 ' + file)
  console.log('[素材] ' + expected.length + ' 个视频与封面文件核对通过')
}
export function verifyBuild() {
  const out = join(desktop,'out')
  const meta = json(join(out,'main/build-info.json'))
  assert.equal(meta.edition,'open')
  assert.equal(meta.version,desktopPkg.version)
  assert(existsSync(join(out,'renderer/index.html')))
  assert(['index.js','index.mjs'].some(file=>existsSync(join(out,'preload',file))))
  const digest = createHash('sha256').update(readFileSync(join(desktop,'resources/mg/worker.cjs'))).digest('hex')
  const main = read(join(out,'main/index.js'))
  assert(main.includes(digest), 'MG 渲染进程与构建的版本不匹配')
  assert(main.includes('com.kb.clipmaster9527.open'), '未设置独立的应用标识')
  let checked = 0
  for (const sub of ['main','preload','renderer']) {
    const root = join(out,sub)
    for (const file of readdirSync(root,{recursive:true})) {
      if (!/\.(?:html|[cm]?js|json)$/i.test(file)) continue
      const path = join(root,file)
      rejectObsolete(read(path),relative(source,path))
      checked++
    }
  }
  console.log('[构建] ' + meta.versionLabel + ' · ' + checked + ' 个产物核对通过')
}
if (process.argv.includes('--built')) verifyBuild()

