/**
 * 打包前把随软件自带的插件暂存到 out/bundled-plugins，electron-builder 再整个带进 resources\plugins
 * （主进程 main/pluginFiles.ts 的 bundledPluginsRoot 从那里装载：装好软件就有，不能卸载、可以停用）。
 *
 * 带哪些：仓库 plugins 目录下每个有 plugin.json 的子目录（现在是 score-writer「AI 乐谱」）。
 * 没有 plugin.json 的（score-writer-dev 这类开发自检脚本）不带。
 * 每个插件先用 SDK 的 kb-plugin validate 校验，没通过就让打包失败。
 * 不带的文件：README.md（写给开发者的，里面有开发机上的自检命令）、.git / node_modules 这类。
 *
 * 环境变量：KB_OPEN_PLUGINS_SRC 换插件来源目录（默认仓库的 plugins），KB_OPEN_PLUGINS_OUT 换暂存目录（默认 out/bundled-plugins；
 * 单独拷出去的测试构建用它把插件暂存到那份构建的 out 下）。
 */
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import { basename, dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const appDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const repo = join(appDir, '..', '..')
const src = resolve(process.env.KB_OPEN_PLUGINS_SRC?.trim() || join(repo, 'plugins'))
const out = resolve(process.env.KB_OPEN_PLUGINS_OUT?.trim() || join(appDir, 'out', 'bundled-plugins'))
const cli = join(repo, 'packages', 'plugin-sdk', 'dist', 'kb-plugin.mjs')

rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
if (!existsSync(src)) {
  console.log(`[stage-plugins] 没有插件目录 ${src}，这一版不带自带插件`)
  process.exit(0)
}
if (!existsSync(cli)) {
  console.log('[stage-plugins] 先构建插件命令行工具（packages/plugin-sdk/scripts/build.mjs）')
  execFileSync(process.execPath, [join(repo, 'packages', 'plugin-sdk', 'scripts', 'build.mjs')], { stdio: 'inherit', cwd: repo })
}

const SKIP_NAMES = new Set(['.git', 'node_modules', '.vscode', '.DS_Store', 'Thumbs.db', '.kb-install.json'])
/** 插件根目录下不带的文件（子目录里的同名文件照带，比如 vendor/README.md 是第三方库的许可说明） */
const SKIP_ROOT_FILES = new Set(['README.md'])

const staged = []
for (const name of readdirSync(src)) {
  const dir = join(src, name)
  if (name.startsWith('.') || !statSync(dir).isDirectory() || !existsSync(join(dir, 'plugin.json'))) continue
  try {
    execFileSync(process.execPath, [cli, 'validate', dir], { stdio: 'pipe', encoding: 'utf8' })
  } catch (error) {
    console.error(`[stage-plugins] 插件 ${name} 校验没通过：\n${String(error.stdout ?? '')}${String(error.stderr ?? '')}`)
    process.exit(1)
  }
  const target = join(out, name)
  cpSync(dir, target, {
    recursive: true,
    filter: (path) => {
      const base = basename(path)
      if (SKIP_NAMES.has(base)) return false
      return !(SKIP_ROOT_FILES.has(base) && dirname(path) === dir)
    }
  })
  staged.push(name)
}
let files = 0
let bytes = 0
const walk = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name)
    if (entry.isDirectory()) walk(p)
    else {
      files += 1
      bytes += statSync(p).size
    }
  }
}
walk(out)
console.log(`[stage-plugins] 暂存了 ${staged.length} 个自带插件（${staged.join('、') || '无'}）：${files} 个文件，${(bytes / 1024 / 1024).toFixed(1)} MB → ${out.split(sep).slice(-3).join('/')}`)
