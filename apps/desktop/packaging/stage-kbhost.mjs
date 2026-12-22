/**
 * 打包前把实验功能「Blender 角色唱歌」要用的 Blender 插件「角色主播」（kb_character_host）暂存到 out/kbhost，
 * electron-builder 再整个带进 resources\kbhost。
 *
 * 带什么：插件本体（Blender 扩展：表情 / 口型 / 律动 / 手势 / 视线 / 运镜 / 舞台代码、侧边栏面板、后台入口 app_runner.py、
 * vendor/ 里的 pypinyin）。出片时主进程直接用这份代码跑后台 Blender；「一键安装」/ 第一次出片时把它复制进
 * Blender 的扩展目录（extensions\user_default\kb_character_host），用户在 Blender 侧边栏「角色主播」里就能用。
 * 不带角色文件（Main.blend，在 blender-singer.json 里指定 / 开发机默认路径）。
 *
 * 插件来源：环境变量 KB_OPEN_SINGER_SRC，默认使用本版「扩展组件」中的 kbhost。
 * 找不到就让打包失败（要打不带插件的包：设 KB_OPEN_SINGER_SKIP=1）。
 * 另外写一份 kb-bundle.json（版本 + 内容指纹）：程序据此判断 Blender 里装的那份是不是这一版。
 */
import { createHash } from 'node:crypto'
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

import { stageLocalAddon } from './stage-addon.mjs'
if (!process.env.KB_OPEN_SINGER_SRC?.trim() && process.env.KB_OPEN_SINGER_SKIP !== '1' && stageLocalAddon('kbhost', ['kb_character_host/blender_manifest.toml', 'kb_character_host/app_runner.py', 'kb_character_host/LICENSE.txt'])) process.exit(0)

const appDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(appDir, 'out', 'kbhost')
const src = process.env.KB_OPEN_SINGER_SRC?.trim() || join(appDir, "../../../扩展组件/上游", "kbhost")
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
if (process.env.KB_OPEN_SINGER_SKIP === '1') {
  writeFileSync(join(out, 'README.txt'), '这一版打包时跳过了「角色主播」插件（KB_OPEN_SINGER_SKIP=1）。\n', 'utf8')
  console.log('[stage-kbhost] 跳过（KB_OPEN_SINGER_SKIP=1）')
  process.exit(0)
}
if (!existsSync(join(src, 'blender_manifest.toml')) || !existsSync(join(src, 'app_runner.py')) || !existsSync(join(src, 'core', 'perform.py'))) {
  console.error(`[stage-kbhost] 没找到「角色主播」插件：${src}\n  设 KB_OPEN_SINGER_SRC 指到插件目录，或者设 KB_OPEN_SINGER_SKIP=1 打不带插件的包`)
  process.exit(1)
}
const SKIP_NAMES = new Set(['__pycache__', '.git', '.vscode', 'kb-bundle.json'])
const SKIP_EXT = ['.pyc', '.pyo', '.log', '.blend1']
const keep = (path) => {
  const name = path.split(sep).pop() ?? ''
  if (SKIP_NAMES.has(name)) return false
  return !SKIP_EXT.some((ext) => name.toLowerCase().endsWith(ext))
}
const addon = join(out, 'kb_character_host')
cpSync(src, addon, { recursive: true, filter: keep })
// GPL-3.0（Blender 插件）：随分发带许可全文
copyFileSync(join(appDir, 'packaging', 'licenses-extra', 'GPL-3.0-or-later.txt'), join(addon, 'LICENSE.txt'))
if (!existsSync(join(addon, 'vendor', 'pypinyin-LICENSE.txt'))) {
  console.error('[stage-kbhost] vendor/pypinyin 缺许可文件 pypinyin-LICENSE.txt')
  process.exit(1)
}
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
writeFileSync(join(addon, 'kb-bundle.json'), JSON.stringify({ id: 'kb_character_host', version, hash: fp.hash, files: fp.files, stagedAt: new Date().toISOString() }, null, 2), 'utf8')
const size = (dir) => {
  let total = 0
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name)
    total += entry.isDirectory() ? size(p) : statSync(p).size
  }
  return total
}
console.log(`[stage-kbhost] 插件 ${version}（${fp.files} 个文件，${(size(addon) / 1048576).toFixed(1)} MB，指纹 ${fp.hash.slice(0, 10)}）→ ${out}`)
