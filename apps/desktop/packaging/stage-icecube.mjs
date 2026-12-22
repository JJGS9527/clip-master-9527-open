/**
 * 打包前把实验功能「方块人口播」要用的 Blender 插件暂存到 out/icecube，electron-builder 再整个带进 resources\icecube。
 *
 * 带什么：
 * - ice_cube_rig/  Ice Cube 插件本体（Blender 扩展：角色模型、面板、Studio 场景 / 渲染代码、studio_gui 里的表演规划代码）。
 *   软件里「一键安装」就是把这份复制进 Blender 的扩展目录（extensions\user_default\ice_cube_rig）。
 * - pylib/pypinyin  表演规划算口型要用的拼音库（纯 Python）。规划用 Blender 自带的 Python 跑（自带 numpy），
 *   再借这份 pypinyin，用户机器上就不用另装 Python。
 *
 * 不带什么：插件工作台自己的推理库 —— 配音 / 识别引擎和模型（blender插件\库：audio.cpp、whisper、sherpa-onnx、models）、
 * 工作台界面要的 PySide6。剪辑软件出片时配音和转写都用自己的，表演规划只用规则版，这些一样都用不上。
 * 插件目录里的缓存、下载、备份（.gitignore 里那些）和开发用的双击启动脚本也不带。
 *
 * 插件来源：环境变量 KB_OPEN_ICECUBE_SRC，默认使用本版「扩展组件」中的 icecube。
 * 找不到就让打包失败（要打不带插件的包：设 KB_OPEN_ICECUBE_SKIP=1，程序里这个功能会提示插件没随包带）。
 *
 * 另外写一份 ice_cube_rig/kb-bundle.json（插件版本 + 内容指纹）：装进 Blender 的那份带着它，
 * 程序据此判断 Blender 里的插件是不是这一版（内容变了就自动更新）。
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

import { stageLocalAddon } from './stage-addon.mjs'
if (!process.env.KB_OPEN_ICECUBE_SRC?.trim() && process.env.KB_OPEN_ICECUBE_SKIP !== '1' && stageLocalAddon('icecube', ['ice_cube_rig/blender_manifest.toml', 'ice_cube_rig/Studio/api.py', 'ice_cube_rig/LICENSE.txt', 'pylib/pypinyin-LICENSE.txt'])) process.exit(0)

const appDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(appDir, 'out', 'icecube')
const src = process.env.KB_OPEN_ICECUBE_SRC?.trim() || join(appDir, "../../../扩展组件/上游", "icecube")

rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })

if (process.env.KB_OPEN_ICECUBE_SKIP === '1') {
  writeFileSync(join(out, 'README.txt'), '这一版打包时跳过了 Ice Cube 插件（KB_OPEN_ICECUBE_SKIP=1）。\n', 'utf8')
  console.log('[stage-icecube] 跳过（KB_OPEN_ICECUBE_SKIP=1）')
  process.exit(0)
}
if (!existsSync(join(src, 'blender_manifest.toml')) || !existsSync(join(src, 'Studio', 'api.py'))) {
  console.error(`[stage-icecube] 没找到 Ice Cube 插件：${src}\n  设 KB_OPEN_ICECUBE_SRC 指到插件目录，或者设 KB_OPEN_ICECUBE_SKIP=1 打不带插件的包`)
  process.exit(1)
}

// ── 插件本体 ────────────────────────────────────────────────────────
/** 不带的目录 / 文件（按名字，任意层级）：缓存、插件工作台的下载 / 备份、开发杂物 */
const SKIP_NAMES = new Set(['__pycache__', '.git', '.vscode', 'fda', 'downloads', 'backups', 'cache', 'Changelogs', 'ui_revamp.txt', '.gitignore', 'kb-bundle.json'])
const SKIP_EXT = ['.pyc', '.pyo', '.bat', '.log']
const keep = (path) => {
  const name = path.split(sep).pop() ?? ''
  if (SKIP_NAMES.has(name)) return false
  return !SKIP_EXT.some((ext) => name.toLowerCase().endsWith(ext))
}
const addon = join(out, 'ice_cube_rig')
cpSync(src, addon, { recursive: true, filter: keep })
// GPL-3.0：随分发带许可全文，并写明改过哪些地方
copyFileSync(join(appDir, 'packaging', 'licenses-extra', 'GPL-3.0-or-later.txt'), join(addon, 'LICENSE.txt'))
writeFileSync(
  join(addon, 'NOTICE.txt'),
  [
    'Ice Cube Rig（Blender 插件）',
    '原作者：DarthLilo 及贡献者，https://github.com/DarthLilo/ice_cube ，许可：GPL-3.0-or-later（全文见 LICENSE.txt）。',
    '',
    '这一份是剪辑高手9527 随安装包分发的修改版：',
    '- 新增 Studio/（口播工作台的场景 / 时间线 / 运镜 / 渲染代码）和 studio_gui/（表演与运镜规划、工作台界面）；',
    '- 固定机位可调构图（远近 / 左右 / 上下 / 俯仰）、透明背景渲染；',
    '- 不带工作台的配音 / 识别引擎和模型（剪辑高手9527 用自己的配音和转写）。',
    '源代码就是本目录里的 .py 文件本身。',
    ''
  ].join('\n'),
  'utf8'
)

/** 内容指纹：相对路径 + 文件内容，按路径排序 */
function fingerprint(root) {
  const files = []
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, entry.name)
      if (entry.isDirectory()) walk(p)
      else if (entry.name !== 'kb-bundle.json') files.push(p)
    }
  }
  walk(root)
  const hash = createHash('sha1')
  for (const p of files.map((f) => relative(root, f).split(sep).join('/')).sort()) {
    hash.update(p)
    hash.update('\0')
    hash.update(readFileSync(join(root, p)))
  }
  return { hash: hash.digest('hex'), files: files.length }
}
const manifest = readFileSync(join(addon, 'blender_manifest.toml'), 'utf8')
const version = /^version\s*=\s*"([^"]+)"/m.exec(manifest)?.[1] ?? '?'
const fp = fingerprint(addon)
writeFileSync(join(addon, 'kb-bundle.json'), JSON.stringify({ id: 'ice_cube_rig', version, hash: fp.hash, files: fp.files, stagedAt: new Date().toISOString() }, null, 2), 'utf8')

// ── pypinyin ───────────────────────────────────────────────────────
/** 从本机能 import pypinyin 的 Python 里取包目录 */
function findPypinyin() {
  const fromEnv = process.env.KB_OPEN_ICECUBE_PYPINYIN?.trim()
  if (fromEnv && existsSync(join(fromEnv, '__init__.py'))) return fromEnv
  const cands = [['py', ['-3']], ['python', []]]
  const local = join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Python')
  try {
    for (const name of readdirSync(local).sort().reverse()) cands.push([join(local, name, 'python.exe'), []])
  } catch {
    // 没有
  }
  for (const [exe, pre] of cands) {
    try {
      const dir = execFileSync(exe, [...pre, '-c', 'import os, pypinyin; print(os.path.dirname(pypinyin.__file__))'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 30_000 }).trim()
      if (dir && existsSync(join(dir, '__init__.py'))) return dir
    } catch {
      // 换下一个
    }
  }
  return null
}
const pinyin = findPypinyin()
if (!pinyin) {
  console.error('[stage-icecube] 本机 Python 里没有 pypinyin（pip install pypinyin），或者用 KB_OPEN_ICECUBE_PYPINYIN 指到包目录')
  process.exit(1)
}
const pylib = join(out, 'pylib')
cpSync(pinyin, join(pylib, 'pypinyin'), { recursive: true, filter: keep })
// MIT：带上许可正文（在 dist-info 里）
const site = dirname(pinyin)
const distInfo = readdirSync(site).find((n) => /^pypinyin-[\d.]+\.dist-info$/i.test(n))
let licenseCopied = false
if (distInfo) {
  for (const rel of [['licenses', 'LICENSE.txt'], ['licenses', 'LICENSE'], ['LICENSE.txt'], ['LICENSE']]) {
    const p = join(site, distInfo, ...rel)
    if (existsSync(p)) {
      copyFileSync(p, join(pylib, 'pypinyin-LICENSE.txt'))
      licenseCopied = true
      break
    }
  }
}
if (!licenseCopied) {
  console.error(`[stage-icecube] 没找到 pypinyin 的许可文件（${site}）`)
  process.exit(1)
}

const size = (dir) => {
  let total = 0
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name)
    total += entry.isDirectory() ? size(p) : statSync(p).size
  }
  return total
}
console.log(`[stage-icecube] 插件 ${version}（${fp.files} 个文件，${(size(addon) / 1048576).toFixed(1)} MB，指纹 ${fp.hash.slice(0, 10)}）+ pypinyin（${(size(pylib) / 1048576).toFixed(1)} MB）→ ${out}`)
