// SPDX-License-Identifier: GPL-3.0-only
// 从 C# 源文件生成 .motion 模板使用的本地转接器，FFmpeg 主程序仍独立安装。
import { existsSync, mkdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
if (process.platform !== 'win32') process.exit(0)
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const temp = resolve(repo, '../临时文件/本地开发')
const folder = join(repo, 'apps/desktop/packaging/ffmpeg-shim')
const compiler = ['Framework64', 'Framework'].map(dir =>
  join(process.env.SystemRoot, 'Microsoft.NET', dir, 'v4.0.30319', 'csc.exe')
).find(existsSync)
if (!compiler) throw new Error('请安装 .NET Framework 的 C# 编译器')
mkdirSync(temp,{recursive:true})
const result = spawnSync(compiler, [
  '/nologo', '/optimize+', '/codepage:65001', '/utf8output', '/out:ffmpeg.exe', 'FfmpegShim.cs'
], { env:{...process.env,TEMP:temp,TMP:temp,TMPDIR:temp},windowsHide:true,cwd:folder,stdio:'inherit' })
if (result.error) throw result.error
if (result.status !== 0) process.exit(result.status ?? 1)

