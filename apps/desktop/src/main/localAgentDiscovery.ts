import { execFile } from 'node:child_process'
import { constants } from 'node:fs'
import { access, readdir, readFile, realpath, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { agentProtocols, type AgentCatalog, type AgentProtocol, type AgentSource } from '../shared/localAgents'

type Spec = [command: string, name: string, protocol: Exclude<AgentProtocol, 'stdin'>, argv?: string[]]
// Static, versioned launch profiles. A scan must never run an agent, invoke
// package managers, open a GUI, or read a third-party account/config file.
// ACP launch arguments: https://cdn.agentclientprotocol.com/registry/v1/latest/registry.json
export const profiles: Spec[] = [
  ['codex', 'Codex', 'codex'],
  ['claude', 'Claude Code', 'claude'],
  ['kiro-cli', 'Kiro CLI', 'subcommand'],
  ['codebuddy', '腾讯 CodeBuddy', 'flag'],
  ['kimi', 'Kimi Code', 'subcommand'],
  ['kimi-code', 'Kimi Code CLI', 'subcommand'],
  ['qwen', 'Qwen Code · 千问', 'flag'],
  ['glm-acp-agent', 'GLM · 智谱 ACP', 'acp'],
  ['opencode', 'OpenCode', 'subcommand'],
  ['gemini', 'Gemini CLI', 'flag'],
  ['copilot', 'GitHub Copilot CLI', 'flag'],
  ['cursor-agent', 'Cursor Agent', 'subcommand'],
  ['qodercli', 'Qoder CLI', 'flag'],
  ['cline', 'Cline', 'flag'],
  ['auggie', 'Augment · Auggie', 'flag'],
  ['droid', 'Factory Droid', 'acp', ['exec', '--output-format', 'acp-daemon']],
  ['goose', 'Goose', 'subcommand'],
  ['junie', 'JetBrains Junie', 'acp', ['--acp=true']],
  ['vibe-acp', 'Mistral Vibe', 'acp'],
  ['grok', 'Grok Build', 'acp', ['agent', 'stdio']],
  ['kilo', 'Kilo Code', 'subcommand'],
  ['codex-acp', 'Codex ACP', 'acp'],
  ['claude-agent-acp', 'Claude ACP', 'acp'],
  ['amp-acp', 'Amp ACP', 'acp'],
  ['pi-acp', 'Pi ACP', 'acp'],
  ['deepagents-acp', 'Deep Agents', 'acp'],
  ['dirac-cli', 'Dirac', 'flag'],
  ['stakpak', 'Stakpak', 'subcommand'],
  ['vtcode', 'VT Code', 'subcommand'],
  ['devin', 'Devin', 'subcommand'],
  ['autohand', 'Autohand', 'flag'],
  ['crow-cli', 'Crow CLI', 'subcommand'],
  ['dimcode', 'DimCode', 'subcommand'],
  ['corust-agent-acp', 'Corust', 'acp']
]
export type SavedAgent = { name: string; path: string; protocol: AgentProtocol }
export type ResolvedAgent = AgentSource & { command: string; argv: string[]; node?: boolean }
export type ScanResult = { catalog: AgentCatalog; resolved: ResolvedAgent[] }
const win = process.platform === 'win32'
const key = (s: string) => win ? s.toLowerCase() : s
const isLocal = (s: string) => path.isAbsolute(s) && !/^[\\/]{2}/.test(s) && !s.includes('\0')
const identity = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 20)
const envDir = (variable: string, ...parts: string[]) => process.env[variable] ? path.join(process.env[variable]!, ...parts) : ''
export const defaultDirs = (): string[] => [
  ...(process.env.PATH ?? '').split(path.delimiter),
  path.join(homedir(), '.local', 'bin'), path.join(homedir(), '.bun', 'bin'),
  path.join(homedir(), '.opencode', 'bin'), path.join(homedir(), '.cargo', 'bin'),
  ...(win ? [envDir('APPDATA', 'npm'), envDir('LOCALAPPDATA', 'Programs', 'Kiro CLI'),
    envDir('LOCALAPPDATA', 'bin'), envDir('LOCALAPPDATA', 'bin', 'kiro-cli'), envDir('LOCALAPPDATA','Kiro-Cli'),
    envDir('LOCALAPPDATA', 'Microsoft', 'WindowsApps'),envDir('LOCALAPPDATA','pnpm'),
    envDir('LOCALAPPDATA','Microsoft','WinGet','Links'),envDir('LOCALAPPDATA','Volta','bin'),
    envDir('ProgramFiles','nodejs')] : ['/opt/homebrew/bin', '/usr/local/bin','/usr/bin'])
]
async function fileAt(file: string) {
  if (!isLocal(file)) return false
  try {
    const info = await stat(file)
    if (!info.isFile()) return false
    if (!win) await access(file, constants.X_OK)
    return true
  } catch { return false }
}
export async function resolveAgent(file: string, name: string, protocol: AgentProtocol, custom = false, argv?: string[]): Promise<ResolvedAgent | undefined> {
  if (!Object.hasOwn(agentProtocols, protocol) || !await fileAt(file)) return
  const entry = await realpath(file).catch(() => file)
  if (!isLocal(entry) || /[\\/]copilot-shim[\\/]/i.test(entry) || /[\\/]copilot-shim[\\/]/i.test(file)) return
  let command = entry
  let prefix: string[] = []
  // Never run a batch file via cmd.exe. Resolve the script of a standard npm
  // shim directly, with a bounded read and a verified relative path.
  if (win && /\.(cmd|ps1)$/i.test(file)) {
    if ((await stat(file)).size > 16384) return
    const shim = await readFile(file, 'utf8')
    const match = /(?:%~dp0|%dp0%|\$basedir)[\\/]?(node_modules[\\/][^"'$\r\n%<>|&]+?\.(?:[cm]?js|exe))["']/i.exec(shim)
    if (!match || match[1].split(/[\\/]/).includes('..')) return
    command = path.resolve(path.dirname(file),match[1])
    if (!await fileAt(command)) return
  }
  const node = win && /\.[cm]?js$/i.test(command)
  if (win && !node && !/\.exe$/i.test(command)) return
  const id = (custom ? 'manual-' : 'local-') + identity([key(entry), key(command), protocol, ...(argv ?? [])].join('\0'))
  if (node) {
    prefix = [command]
    // The desktop build disables Electron's runAsNode fuse. Resolve Node
    // directly for npm shims instead of opening a second copy of the editor.
    const nodeDirs = [path.dirname(entry), ...(process.env.PATH ?? '').split(path.delimiter)]
    let runtime = ''
    for (const raw of nodeDirs) {
      const dir = raw.trim().replace(/^"|"$/g, '')
      if (!isLocal(dir) || key(path.resolve(dir)) === key(process.cwd())) continue
      const candidate = path.join(dir, 'node.exe')
      if (await fileAt(candidate)) { runtime = candidate; break }
    }
    if (!runtime) return
    command = runtime
  }
  return {
    id, name, protocol, path: file, custom, available: true, note: '已找到命令，登录状态由工具管理',
    command, node, argv: [...prefix, ...(argv ?? (protocol === 'subcommand' ? ['acp'] : protocol === 'flag' ? ['--acp'] : []))]
  }
}

// Explorer-launched apps do not inherit the PATH set by a running Codex
// terminal. Read only the AppX installation directory and display names.
async function windowsInstalls(notices: Set<string>): Promise<string[]> {
  if (!win || !process.env.SystemRoot) return []
  const shell = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const source = [
    '[Console]::OutputEncoding=[Text.Encoding]::UTF8',
    "$root='HKCU:\\Software\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\CurrentVersion\\AppModel\\Repository\\Packages'",
    "Get-ChildItem -Path ($root+'\\OpenAI.Codex_*') -ErrorAction SilentlyContinue | Sort-Object PSChildName -Descending | ForEach-Object { $_.GetValue('PackageRootFolder') }",
    "Get-ChildItem -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' -ErrorAction SilentlyContinue | ForEach-Object { $_.GetValue('DisplayName') } | Where-Object { $_ -match '^(豆包|Doubao|WorkBuddy|CodeBuddy|Kimi|DeepSeek|Qwen|通义千问|智谱清言|Z\\.Code|TRAE)(\\s|$)' }"
  ].join(';')
  const lines = await new Promise<string[]>(resolve => {
    execFile(shell, ['-NoLogo','-NoProfile','-NonInteractive','-Command',source],
      { windowsHide:true,timeout:6000,maxBuffer:48*1024,encoding:'utf8' },
      (_error,stdout) => resolve(stdout.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)))
  })
  const dirs: string[] = []
  for (const line of lines) {
    if (isLocal(line) && /[\\/]OpenAI\.Codex_[^\\/]+$/i.test(line)) dirs.push(path.join(line,'app','resources'))
    else if (/^(豆包|Doubao)/i.test(line)) notices.add('已安装豆包桌面版。对话请在模型厂商里选豆包，配置火山方舟。')
    else if (/^WorkBuddy/i.test(line)) notices.add('检测到 WorkBuddy 客户端，可使用下方的本地助理授权。')
    else if (!isLocal(line)) notices.add('已安装 '+line.slice(0,60)+'。桌面版与命令行分别检测。')
  }
  return dirs
}

export async function discoverAgents(custom: SavedAgent[], workBuddyConfigured: boolean, search?: string[]): Promise<ScanResult> {
  const notices = new Set<string>()
  const resolved: ResolvedAgent[] = []
  const items: AgentSource[] = []
  const dirs = search ?? [...defaultDirs(), ...await windowsInstalls(notices)]
  const locations = [...new Set(dirs.map(d=>d.trim().replace(/^"|"$/g,'')).filter(d=>isLocal(d) && key(path.resolve(d))!==key(process.cwd())).map(key))]
  const available = new Map<string, string[]>()
  const known = new Set(profiles.map(p=>p[0]))
  const extensions = win ? ['.exe','.cmd','.ps1'] : ['']
  const listing = await Promise.all(locations.map(async dir => {
    try { return await readdir(dir) } catch { return [] }
  }))
  for (const [i, names] of listing.entries()) {
    const dir = locations[i]
    for (const file of names) {
      const stem = win ? file.toLowerCase().replace(/\.(exe|cmd|ps1)$/,'') : file
      if (known.has(stem) && extensions.includes(key(file).slice(stem.length))) {
        const files = available.get(stem) ?? []
        files.push(path.join(dir,file))
        available.set(stem, files)
      } else if (/^(deepseek(?:-cli)?|glm(?:-cli)?|doubao|traecli|workbuddy|workbuddy-cli|iflow|[\w-]+-acp)$/.test(stem)) {
        notices.add('检测到 '+file+'，需要确认它的命令行协议后手动添加。')
      }
    }
  }
  const add = (agent: ResolvedAgent) => {
    if (resolved.some(x=>x.id===agent.id)) return
    resolved.push(agent)
    const { id,name,protocol,path,custom,available,note } = agent
    items.push({ id,name,protocol,path,custom,available,note })
  }
  for (const [cmd, name, protocol, argv] of profiles) {
    for (const file of available.get(cmd) ?? []) {
      const agent = await resolveAgent(file,name,protocol,false,argv).catch(()=>undefined)
      if (agent) { add(agent); break }
    }
  }
  for (const entry of custom) {
    const agent = await resolveAgent(entry.path,entry.name,entry.protocol,true).catch(()=>undefined)
    if (agent) add(agent)
    else items.push({ ...entry, id:'missing-'+identity(entry.path),custom:true,available:false,note:'文件已失效，或启动脚本不受支持' })
  }
  items.push({ id:'workbuddy', name:'WorkBuddy · 本地助理', path:'https://www.workbuddy.cn/openapi/v2/localassistant',
    protocol:'workbuddy',available:workBuddyConfigured,note:workBuddyConfigured?'已存授权，发送时检查电脑端在线状态':'需要 WorkBuddy 开放平台授权' })
  return { catalog: {items,notices:[...notices],workBuddyConfigured}, resolved }
}
