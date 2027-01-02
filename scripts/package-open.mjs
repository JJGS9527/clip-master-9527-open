// SPDX-License-Identifier: GPL-3.0-only
// 独立的公开版打包入口。资源的起点是公开仓库、锁文件和已核对的 FFmpeg 下载。
import { setTimeout as delay } from 'node:timers/promises'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const desktop = join(root, 'apps/desktop')
const req = createRequire(join(desktop, 'package.json'))
const { build, Platform, Arch } = req('electron-builder')
const { load } = req('js-yaml')
const read = f => readFileSync(f,'utf8').replace(/^\uFEFF/, '')
const version = JSON.parse(read(join(root, 'package.json'))).version
const config = load(read(join(desktop, 'electron-builder.yml')))
if (process.platform !== 'win32' || process.arch !== 'x64') throw Error('请在 Windows x64 上打包')
assert.match(version, /^\d+\.\d+\.\d+$/)
assert.equal(config.appId, 'com.kb.clipmaster9527.open')
assert.equal(config.executableName, 'ClipMaster9527Open')
assert.equal(config.electronVersion, req('electron/package.json').version)
const hash = data => createHash('sha256').update(data).digest('hex')
const ff = 'ffmpeg-n8.1.3-1018-g945159fc5b-win64-lgpl-shared-8.1'
const lib = resolve(process.env.KB_OPEN_LIB_ROOT || join(root, '../库'))
const ffDir = join(lib, ff)
const binaries = ['avcodec-62.dll','avdevice-62.dll','avfilter-11.dll','avformat-62.dll','avutil-60.dll','ffmpeg.exe','ffplay.exe','ffprobe.exe','swresample-6.dll','swscale-9.dll']
const ffFiles = ['LICENSE.txt', ...binaries.map(name => 'bin/' + name)]
if (!existsSync(join(ffDir, 'bin/ffmpeg.exe'))) throw Error('先运行 npm run setup:ffmpeg')
const check = hash(ffFiles.sort().map(name => {
  const f = join(ffDir, name)
  assert(lstatSync(f).isFile(), name)
  return name + '\t' + hash(readFileSync(f))
}).join('\n'))
assert.equal(check, '954ac6237509737af17e9d84ce738ee91f21ed28c18ceb4663583d60ccee2ae0', 'FFmpeg 文件与固定下载不符')
const run = (script, ...args) => execFileSync(process.execPath, [join(root,script), ...args], {cwd:root,stdio:'inherit',windowsHide:true})
run('scripts/verify-open.mjs', '--built')
run('apps/desktop/packaging/check-hardcoded-paths.mjs')
run('apps/desktop/packaging/updater/build.mjs')
run('scripts/clip-master-codex-tools.mjs', '--check')
run('scripts/stage-open-previews.mjs')
run('scripts/build-open-style.cjs')
const work = join(desktop, 'release')
if (existsSync(work)) assert(lstatSync(work).isDirectory() && !lstatSync(work).isSymbolicLink())
mkdirSync(work,{recursive:true})
const folder = mkdtempSync(join(work,'open-'))
const stage = join(folder, 'staging')
const dist = 'ClipMaster9527Open-' + version + '-Windows-x64'
const pkg = join(folder, dist)
const archive = pkg + '.zip'
process.env.KB_OPEN_PLUGINS_SRC = join(root, 'plugins')
process.env.KB_OPEN_PLUGINS_OUT = join(stage, 'plugins')
run('apps/desktop/packaging/stage-plugins.mjs')
const resource = (from,to,filter=['**/*']) => ({from, to, filter})
// 继承主程序入口、完整性保护、工作区依赖和图标。公开版不读取相邻工程、训练数据或本机素材目录。
delete config.afterPack
config.directories.output = join(folder,'build')
config.extraResources = [
  resource('resources/mg','mg',['**/*','!**/__pycache__/**','!**/*.pyc']),
  resource('resources/ball-visuals','ball-visuals',['*.py','*.bvl','*.json','*.frag']),
  resource('resources/interior','interior',['**/*','!**/__pycache__/**','!**/*.pyc']),
  resource('resources/visual','visual',['**/*.py','*.txt','*.md']),
  resource('resources/liveocr','liveocr',['**/*.ps1']),
  resource('resources/icecube','icecube',['**/*.py','**/*.json']),
  resource('resources/pig-gp','pig-gp',['*.py','dashan_2d/*.py','dashan_2d/*.toml','dashan_2d-1.3.0.zip']),
  resource('resources/podcast-balls','podcast-balls',['**/*.py','**/*.toml','**/*.md']),
  resource('out/open-previews','素材/技能预览',['*.mp4','*.webp','styles.json','素材说明.txt']),
  resource(process.env.KB_OPEN_PLUGINS_OUT,'plugins'),
  resource(ffDir,'库/'+ff,ffFiles),
  resource('../../LICENSE','LICENSE-GPL-3.0.txt'),
  resource('../../THIRD-PARTY-LICENSES.txt','licenses/THIRD-PARTY-LICENSES.txt')
]
config.win.target = [{ target:'dir', arch:['x64'] }]
config.npmRebuild = false
config.publish = null
process.env.CSC_IDENTITY_AUTO_DISCOVERY = 'false'
process.chdir(desktop)
// 明确传独立配置文件。传对象会与完整环境配置合并，额外读入仅本地存在的资源。
const buildFile = join(folder, 'open-builder.json')
writeFileSync(buildFile,JSON.stringify(config,null,2))
await build({projectDir:desktop, targets:Platform.WINDOWS.createTarget('dir', Arch.x64), config:buildFile, publish:'never'})
// Windows 在写完可执行文件后可能短暂占用输出目录。只重试源目录仍在且目标尚未创建的情况。
const unpacked = join(folder, 'build/win-unpacked')
for (let attempt = 0; ; attempt++) {
  try {
    renameSync(unpacked, pkg)
    break
  } catch (err) {
    if (attempt >= 12 || !['EPERM', 'EBUSY', 'EACCES'].includes(err.code) ||
        !existsSync(unpacked) || existsSync(pkg)) throw err
    await delay(Math.min(150 * (attempt + 1), 1000))
  }
}
// Electron 的本机运行日志有时会被一同复制。只清理本次生成的便携目录。
const debugLog = join(pkg, 'debug.log')
if (existsSync(debugLog)) {
  assert(lstatSync(debugLog).isFile())
  unlinkSync(debugLog)
}
for (const name of ['ClipMaster9527Open.exe','ClipMaster9527OpenUpdater.exe','resources/app.asar','resources/mg/worker.cjs','resources/mg/sceneObjects.js','resources/ball-visuals/index.json','resources/ball-visuals/render.py','resources/素材/技能预览/styles.json','kb-agent.cmd','AGENTS.md','resources/LICENSE-GPL-3.0.txt','resources/licenses/THIRD-PARTY-LICENSES.txt']) {
  assert(lstatSync(join(pkg,name)).size > 0, name)
}
for (const name of ffFiles) assert.equal(hash(readFileSync(join(pkg,'resources/库',ff,name))),hash(readFileSync(join(ffDir,name))),name)
const style = '蓝纸片场.GSmotion'
const styleFile = join(pkg, '风格包', style)
mkdirSync(dirname(styleFile), {recursive:true})
copyFileSync(join(desktop, 'out/open-styles', style), styleFile)
copyFileSync(join(root, 'scripts/gsmotion/styles/bluepaper/README.md'), join(dirname(styleFile), '使用说明.md'))
copyFileSync(join(root, 'scripts/gsmotion/styles/bluepaper/License/license.txt'), join(dirname(styleFile), '许可说明.txt'))
assert.equal(hash(readFileSync(styleFile)), hash(readFileSync(join(desktop, 'out/open-styles', style))))
// Keep the optional Codex integration separate from the editor's own extension
// directory. Only ship files on this list. Never include a local profile or token.
const codex = join(pkg, 'Codex')
const pluginName = 'codex-plugins/clip-master'
const pluginFiles = ['.agents/plugins/marketplace.json', 'LICENSE', ...[
  'mcp.json', 'plugin.json', 'assets/icon.svg', 'server/index.mjs', 'server/desktop.mjs',
  'server/tools.json', 'skills/clip-master/SKILL.md'
].map(f => pluginName + '/' + f)]
const market = JSON.parse(read(join(root, pluginFiles[0])))
assert.deepEqual(market.plugins.map(p => p.source.path), ['./' + pluginName])
for (const rel of pluginFiles) {
  const from = join(root, rel)
  const to = join(codex, rel)
  assert(lstatSync(from).isFile(), rel)
  mkdirSync(dirname(to), { recursive: true })
  copyFileSync(from, to)
  assert.equal(hash(readFileSync(to)), hash(readFileSync(from)), rel)
}
const docs = join(pkg,'说明')
mkdirSync(docs,{recursive:true})
const bundledDocs = ['LICENSE','NOTICE.md','THIRD-PARTY-LICENSES.txt','docs/portable.md','docs/updates.md','docs/editing-layers.md','docs/codex-plugin.md','docs/reference/mcp.md','docs/media/SHOWCASE-SOURCES.md','docs/media/showcase-index.csv','docs/media/showcase-sources.csv']
// 本地构建不假设已经发布了同名 Git 标签。随包文件直接使用相对路径。
const linked = new Map(bundledDocs.map(file => [resolve(root, file), basename(file)]))
for (const rel of [pluginName, ...pluginFiles.filter(n => n !== 'LICENSE')]) {
  linked.set(resolve(root, rel), '../Codex/' + rel)
}
linked.set(resolve(root, 'apps/desktop/build/icon-small.svg'), '../Codex/' + pluginName + '/assets/icon.svg')
linked.set(resolve(root, 'docs/media/skills/gsmotion/bluepaper.webp'), '../resources/素材/技能预览/koubo-gsmotion--bluepaper.webp')
linked.set(resolve(root, 'scripts/gsmotion/styles/bluepaper/README.md'), '../风格包/使用说明.md')
for (const file of bundledDocs) {
  const src = join(root, file)
  const dst = join(docs, basename(file))
  if (!file.endsWith('.md')) {
    copyFileSync(src, dst)
    continue
  }
  const body = read(src).replace(/\]\(([^()\s#]+)(#[^()\s]+)?\)/g, (all, href, anchor = '') => {
    if (/^(?:[a-z][a-z+.-]*:|\/\/)/i.test(href)) return all
    const target = resolve(dirname(src), decodeURIComponent(href))
    const local = linked.get(target)
    if (local) return '](' + local + anchor + ')'
    const rel = relative(root, target).split(sep)
    assert(!rel.includes('..') && existsSync(target), '文档链接不存在 ' + href)
    const kind = lstatSync(target).isDirectory() ? 'tree' : 'blob'
    const url = 'https://github.com/JJGS9527/clip-master-9527-open/' + kind + '/main/'
    return '](' + url + rel.map(encodeURIComponent).join('/') + anchor + ')'
  })
  writeFileSync(dst, body)
}
const first = read(join(docs, 'portable.md'))
  .replace(/\]\(([^:/()\s#]+\.md)(#[^()\s]+)?\)/g, '](说明/$1$2)')
  .replace(/\r?\n/g,'\r\n')
writeFileSync(join(pkg,'先读我.txt'),'\uFEFF'+first)
writeFileSync(join(docs,'源码与更新.txt'), [
  'ClipMaster9527 Open ' + version + ' · Windows x64',
  '对应源码与校验清单请见同版本发布页。自行构建的程序以本地源码为准。',
  'https://github.com/JJGS9527/clip-master-9527-open',
  'https://github.com/JJGS9527/clip-master-9527-open/releases/tag/v' + version,
  'FFmpeg ' + ff + ' · https://ffmpeg.org/',
  '下方是 FFmpeg 和构建脚本对应的上游版本。程序不修改独立的可执行文件及共享库。',
  'https://github.com/FFmpeg/FFmpeg/tree/945159fc5ba05803b630b64bfe62ace6d50b85ad',
  'https://github.com/FFmpeg-Builds/FFmpeg-Builds/tree/c749f2e6531ef8ff4b83c5babe7af739d5243aa6'
].join('\r\n'))
const all = readdirSync(pkg, {recursive:true})
const previewIndex = JSON.parse(read(join(pkg, 'resources/素材/技能预览/styles.json'))).skills
const sampleCount = Object.values(previewIndex).reduce((n, rows) => n + rows.length, 0)
assert.equal(Object.keys(previewIndex).length, 38)
assert(sampleCount >= 659 && previewIndex['koubo-gsmotion'].some(row => row.id === 'bluepaper'))
assert.equal(all.filter(n => n.startsWith(['resources','素材','技能预览',''].join(sep)) && n.endsWith('.mp4')).length,sampleCount)
for (const f of all) {
  assert(!/(?:^|[\\/])(?:用户数据|\.env(?:\..*)?|\.git|\.npmrc|\.kb-resource-secret)(?:$|[\\/])|\.(p12|pfx|key|pem|log)$/i.test(f),f)
  assert(!lstatSync(join(pkg,f)).isSymbolicLink(),f)
}
if (!process.argv.includes('--dir')) {
  // .NET 使用 UTF-8 文件名并保留顶层目录。打包过程不依赖全局安装的 7-Zip。
  const cmd = [
    "$ErrorActionPreference='Stop'",
    'Add-Type -AssemblyName System.IO.Compression.FileSystem',
    '[IO.Compression.ZipFile]::CreateFromDirectory($env:CM_PACKAGE_DIR,$env:CM_PACKAGE_ZIP,[IO.Compression.CompressionLevel]::Optimal,$true,[Text.Encoding]::UTF8)'
  ].join('\n')
  execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',cmd],{windowsHide:true,stdio:'inherit',
    env:{...process.env,CM_PACKAGE_DIR:pkg,CM_PACKAGE_ZIP:archive}})
  console.log('ZIP', relative(root,archive))
}
console.log('便携版目录',relative(root,pkg))
