// SPDX-License-Identifier: GPL-3.0-only
import { existsSync, mkdirSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const source = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const root = dirname(source)
if (process.platform !== 'win32' || basename(source) !== '源码') {
  throw Error('本地启动器使用 Windows 工作目录布局。请把仓库放在独立工作目录的「源码」子目录，或使用 npm start。')
}
const scratch = join(root, '临时文件', '启动器')
mkdirSync(scratch, { recursive: true })
const env = { ...process.env, TEMP: scratch, TMP: scratch, TMPDIR: scratch }
const compiler = ['Framework64','Framework'].map(folder =>
  join(process.env.SystemRoot, 'Microsoft.NET', folder, 'v4.0.30319', 'csc.exe')
).find(existsSync)
if (!compiler) throw Error('未找到 .NET Framework C# 编译器。可以通过 npm start 启动。')
const launcher = join(root, '剪辑高手9527开源版.exe')
const build = spawnSync(compiler, [
  '/noconfig', '/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/utf8output', '/codepage:65001',
  '/reference:System.dll', '/reference:System.Windows.Forms.dll',
  '/win32icon:' + join(source, 'apps/desktop/build/icon.ico'),
  '/out:' + launcher, join(source, 'scripts/windows/OpenLauncher.cs')
], { windowsHide: true, cwd: source, env, stdio: 'inherit' })
if (build.error) throw build.error
if (build.status) process.exit(build.status)
console.log('已构建本地工作目录启动器', launcher)
