import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, rmdirSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Plugin } from 'vite'

/** Windows 桌面包在构建期编译一次。每次任务启动独立 STA 进程，不复用账号或输入状态。 */
export function compileDouyinBridge(root: string): { sha: string; plugin?: Plugin } {
  if (process.platform !== 'win32') return { sha: '' }
  const system = process.env.SystemRoot
  if (!system) throw new Error('无法定位 Windows .NET Framework')
  const framework = ['Framework64', 'Framework'].map(d => join(system, 'Microsoft.NET', d, 'v4.0.30319'))
    .find(d => existsSync(join(d, 'csc.exe')))
  if (!framework) throw new Error('账号管理需要 Windows .NET Framework 4 编译器')
  const src = join(root, 'src', 'main', 'autoPublish', 'DouyinUi.cs')
  const name = 'ClipMaster.DouyinUi.exe'
  const dir = mkdtempSync(join(tmpdir(), 'kb-account-bridge-'))
  const dest = join(dir, name)
  try {
    // 没有 shell，也不接受用户路径、标题或网页内容作为编译参数。
    execFileSync(join(framework, 'csc.exe'), [
      '/nologo', '/noconfig', '/target:exe', '/platform:anycpu', '/codepage:65001', '/utf8output', '/optimize+',
      '/out:' + dest, ...['System', 'System.Core', 'System.Web.Extensions', 'Accessibility',
        'WPF/WindowsBase', 'WPF/UIAutomationTypes', 'WPF/UIAutomationClient']
        .map(lib => '/reference:' + join(framework, lib + '.dll')), src
    ], { cwd: dir, windowsHide: true, stdio: 'inherit', timeout: 120_000 })
    const bytes = readFileSync(dest)
    return {
      sha: createHash('sha256').update(bytes).digest('hex'),
      plugin: {
        name: 'kb-douyin-bridge',
        generateBundle() { this.emitFile({ type: 'asset', fileName: name, source: bytes }) }
      }
    }
  } finally {
    if (existsSync(dest)) unlinkSync(dest)
    rmdirSync(dir)
  }
}
