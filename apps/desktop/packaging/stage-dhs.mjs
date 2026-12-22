/**
 * 打包前把实验功能「MetaHuman 数字人主播」要用的虚幻引擎插件「数字人演播室」（DigitalHumanStudio）暂存到 out/dhs，
 * electron-builder 再整个带进 resources\dhs。软件里「一键安装」把它复制进虚幻引擎（见 main/metahumanInstall.ts）。
 *
 * 只带插件本体（约 2 MB）：
 * - DigitalHumanStudio.uplugin、Config、Resources、Source（C++ 源码，别的引擎版本可以自己编）、Content\Python（脚本）、Extras；
 * - Binaries\Win64 里编好的 DLL 和 UnrealEditor.modules（UE 5.8 编的），**不带 .pdb 调试符号（约 136 MB）**；
 * - 不带 Intermediate（编译中间文件）、__pycache__，也不带任何 MetaHuman 角色 / 服装 / 场景资产（用户自己的工程里有）。
 *
 * 来源：
 * - 插件源码：环境变量 KB_OPEN_DHS_SRC，默认使用本版「扩展组件」中的 dhs；
 *   （插件工程的 Build.ps1 编译的宿主目录）。源码比 DLL 新时报错（DLL 没重编）。
 * 找不到就让打包失败（要打不带插件的包：设 KB_OPEN_DHS_SKIP=1）。
 * 另外写一份 dhs-bundle.json（版本、引擎版本、内容指纹）：程序据此判断引擎里装的那份是不是这一版。
 */
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const PLUGIN = 'DigitalHumanStudio'
import { stageLocalAddon } from './stage-addon.mjs'
if (!process.env.KB_OPEN_DHS_SRC?.trim() && process.env.KB_OPEN_DHS_SKIP !== '1' && stageLocalAddon('dhs', ['DigitalHumanStudio/DigitalHumanStudio.uplugin', 'DigitalHumanStudio/dhs-bundle.json', 'DigitalHumanStudio/Source'])) process.exit(0)

const appDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(appDir, 'out', 'dhs')
const src = process.env.KB_OPEN_DHS_SRC?.trim() || join(appDir, "../../../扩展组件/上游", "dhs")
const binSrc = process.env.KB_OPEN_DHS_BIN?.trim() || src

rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
if (process.env.KB_OPEN_DHS_SKIP === '1') {
  writeFileSync(join(out, 'README.txt'), '这一版打包时跳过了「数字人演播室」插件（KB_OPEN_DHS_SKIP=1）。\n', 'utf8')
  console.log('[stage-dhs] 跳过（KB_OPEN_DHS_SKIP=1）')
  process.exit(0)
}
const desc = join(src, `${PLUGIN}.uplugin`)
const win64 = join(binSrc, 'Binaries', 'Win64')
if (!existsSync(desc) || !existsSync(join(src, 'Source'))) {
  console.error(`[stage-dhs] 没找到「数字人演播室」插件源码：${src}\n  设 KB_OPEN_DHS_SRC 指到插件目录，或者设 KB_OPEN_DHS_SKIP=1 打不带插件的包`)
  process.exit(1)
}
const dlls = existsSync(win64) ? readdirSync(win64).filter((n) => n.toLowerCase().endsWith('.dll')) : []
if (!dlls.length || !existsSync(join(win64, 'UnrealEditor.modules'))) {
  console.error(`[stage-dhs] 没找到编好的插件 DLL：${win64}\n  先在插件工程里跑 Build.ps1 编译，或者设 KB_OPEN_DHS_BIN 指到编好的插件目录`)
  process.exit(1)
}
// 源码比 DLL 新：DLL 没重编，带进去的会和源码对不上
const newest = (dir) => {
  let t = 0
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name)
    t = Math.max(t, entry.isDirectory() ? newest(p) : statSync(p).mtimeMs)
  }
  return t
}
const srcTime = newest(join(src, 'Source'))
const dllTime = Math.min(...dlls.map((n) => statSync(join(win64, n)).mtimeMs))
if (srcTime > dllTime + 60_000) {
  console.error(`[stage-dhs] 插件 C++ 源码（${new Date(srcTime).toLocaleString()}）比编好的 DLL（${new Date(dllTime).toLocaleString()}）新：先跑 Build.ps1 重编`)
  process.exit(1)
}

const SKIP_NAMES = new Set(['__pycache__', '.git', '.vs', '.vscode', 'Intermediate', 'Binaries', 'Saved', 'dhs-bundle.json'])
const SKIP_EXT = ['.pyc', '.pyo', '.pdb', '.log']
const keep = (path) => {
  const name = path.split(sep).pop() ?? ''
  if (SKIP_NAMES.has(name)) return false
  return !SKIP_EXT.some((ext) => name.toLowerCase().endsWith(ext))
}
const plugin = join(out, PLUGIN)
cpSync(src, plugin, { recursive: true, filter: keep })
mkdirSync(join(plugin, 'Binaries', 'Win64'), { recursive: true })
for (const name of [...dlls, 'UnrealEditor.modules']) cpSync(join(win64, name), join(plugin, 'Binaries', 'Win64', name))

function fingerprint(root) {
  const files = []
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, entry.name)
      if (entry.isDirectory()) walk(p)
      else if (entry.name !== 'dhs-bundle.json') files.push(relative(root, p).split(sep).join('/'))
    }
  }
  walk(root)
  const hash = createHash('sha1')
  for (const rel of files.sort()) {
    hash.update(rel)
    hash.update('\0')
    let data = readFileSync(join(root, rel))
    // 装进引擎时 Installed 会改成 true：指纹里不算这一项
    if (rel === `${PLUGIN}.uplugin`) data = Buffer.from(data.toString('utf8').replace(/"Installed":\s*(true|false)/, '"Installed": false'), 'utf8')
    hash.update(data)
  }
  return { hash: hash.digest('hex'), files: files.length }
}
const info = JSON.parse(readFileSync(join(plugin, `${PLUGIN}.uplugin`), 'utf8').replace(/^\uFEFF/, ''))
const version = String(info.VersionName ?? info.Version ?? '?')
const engine = String(info.EngineVersion ?? '').split('.').slice(0, 2).join('.')
const fp = fingerprint(plugin)
writeFileSync(join(plugin, 'dhs-bundle.json'), JSON.stringify({ id: PLUGIN, version, engine, hash: fp.hash, files: fp.files, stagedAt: new Date().toISOString() }, null, 2), 'utf8')
const size = (dir) => {
  let total = 0
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name)
    total += entry.isDirectory() ? size(p) : statSync(p).size
  }
  return total
}
console.log(`[stage-dhs] 插件 ${version}（UE ${engine}，${fp.files} 个文件，${(size(plugin) / 1048576).toFixed(1)} MB，指纹 ${fp.hash.slice(0, 10)}）→ ${out}`)
