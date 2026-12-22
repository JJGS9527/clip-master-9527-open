/**
 * 「让你自己的 AI 工具自己接入剪辑高手9527开源版」：把 kb-clip-open（命令行方式，配置里不带令牌）写进各家 AI 工具的 MCP 配置文件。
 * 命令行入口是安装目录里的 kb-agent.cmd（main/agentCli.ts），AI 工具读了安装目录里的 AGENTS.md 会自己去跑它。
 *
 * 规矩和设置页的「一键写进配置」（clientConfigs.ts）一样：
 * - 只动 kb-clip-open 这一项，别的内容原样保留；改之前把原文件复制成 <文件名>.bak-<时间>；
 * - 文件里有注释、尾逗号（JSONC）就不改（免得弄丢用户的注释），给出要手动合并的那一段；
 * - 配置目录不存在（多半没装这个工具）就不建：不在用户目录里留空配置。
 * 只能在界面里加 MCP 的（豆包电脑版、Cherry Studio、Trae…）写不了文件，print 给出要填的内容。
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { MCP_SERVER_KEY, type McpStdioInfo, type McpWriteConfigResult } from '../../shared/mcp'
import { writeClientConfig } from './clientConfigs'

const KEY = MCP_SERVER_KEY

export type AgentTarget = {
  id: string
  label: string
  /** 认这个工具的几个叫法（--client 后面写哪个都行） */
  aliases: string[]
  /** 配置文件；dir 不存在 = 没装 */
  where: (home: string, env: NodeJS.ProcessEnv) => { dir: string; file: string }
  /** 写进去的那一项 */
  kind: 'json' | 'codex-toml' | 'kimiCode' | 'mimocode'
  section?: string
  entry?: (stdio: McpStdioInfo) => Record<string, unknown>
  /** 写完以后怎么生效 */
  after: string
}

const appData = (home: string, env: NodeJS.ProcessEnv): string => env.APPDATA?.trim() || join(home, 'AppData', 'Roaming')
const xdg = (home: string, env: NodeJS.ProcessEnv): string => env.XDG_CONFIG_HOME?.trim() || join(home, '.config')
const basic = (s: McpStdioInfo): Record<string, unknown> => ({ command: s.command, args: [...s.args] })

export const AGENT_TARGETS: readonly AgentTarget[] = [
  {
    id: 'claude-code',
    label: 'Claude Code',
    aliases: ['claude', 'claudecode', 'claude-cli'],
    where: (home) => ({ dir: home, file: join(home, '.claude.json') }),
    kind: 'json',
    section: 'mcpServers',
    entry: (s) => ({ type: 'stdio', ...basic(s), env: {} }),
    after: '重开 Claude Code（或新开一个会话），输入 /mcp 能看到 kb-clip-open。Claude Code 正开着时它可能把这个文件写回旧内容：不行就关掉 Claude Code 再跑一次 setup。'
  },
  {
    id: 'claude-desktop',
    label: 'Claude Desktop',
    aliases: ['claudedesktop', 'claude-app'],
    where: (home, env) => {
      const dir = join(appData(home, env), 'Claude')
      return { dir, file: join(dir, 'claude_desktop_config.json') }
    },
    kind: 'json',
    section: 'mcpServers',
    entry: basic,
    after: '完全退出 Claude Desktop（托盘里也退出）再打开。'
  },
  {
    id: 'codex',
    label: 'Codex（命令行 / IDE 插件 / ChatGPT 桌面版的 Codex）',
    aliases: ['openai-codex', 'codex-cli', 'chatgpt'],
    where: (home, env) => {
      const dir = env.CODEX_HOME?.trim() || join(home, '.codex')
      return { dir, file: join(dir, 'config.toml') }
    },
    kind: 'codex-toml',
    after: '新开一个 Codex 会话就能用；命令行里 /mcp 能看到 kb-clip-open。'
  },
  {
    id: 'cursor',
    label: 'Cursor',
    aliases: ['cursor-ide'],
    where: (home) => {
      const dir = join(home, '.cursor')
      return { dir, file: join(dir, 'mcp.json') }
    },
    kind: 'json',
    section: 'mcpServers',
    entry: basic,
    after: '到 Cursor 设置 → MCP 里看 kb-clip-open 亮绿灯（没亮点一下刷新）。'
  },
  {
    id: 'windsurf',
    label: 'Windsurf',
    aliases: ['codeium'],
    where: (home) => {
      const dir = join(home, '.codeium', 'windsurf')
      return { dir, file: join(dir, 'mcp_config.json') }
    },
    kind: 'json',
    section: 'mcpServers',
    entry: basic,
    after: 'Cascade 的 MCP 面板里点刷新。'
  },
  {
    id: 'kiro',
    label: 'Kiro',
    aliases: ['kiro-ide', 'kiro-cli'],
    where: (home) => ({ dir: join(home, '.kiro'), file: join(home, '.kiro', 'settings', 'mcp.json') }),
    kind: 'json',
    section: 'mcpServers',
    entry: basic,
    after: 'Kiro 会自己重新连接（MCP 面板里能看到 kb-clip-open）；没连上就在 MCP 面板里点重连。'
  },
  {
    id: 'vscode',
    label: 'VS Code / GitHub Copilot',
    aliases: ['code', 'copilot', 'github-copilot', 'vs-code'],
    where: (home, env) => {
      const dir = join(appData(home, env), 'Code', 'User')
      return { dir, file: join(dir, 'mcp.json') }
    },
    kind: 'json',
    section: 'servers',
    entry: (s) => ({ type: 'stdio', ...basic(s) }),
    after: 'VS Code 里打开 Copilot 聊天的「代理」模式，工具列表里能看到 kb-clip-open（第一次要点「启动」）。'
  },
  {
    id: 'cline',
    label: 'Cline（VS Code 插件）',
    aliases: ['claude-dev'],
    where: (home, env) => {
      const dir = join(appData(home, env), 'Code', 'User', 'globalStorage', 'saoudrizwan.claude-dev', 'settings')
      return { dir, file: join(dir, 'cline_mcp_settings.json') }
    },
    kind: 'json',
    section: 'mcpServers',
    entry: (s) => ({ ...basic(s), disabled: false }),
    after: 'Cline 面板 → MCP Servers 里能看到 kb-clip-open。'
  },
  {
    id: 'roo',
    label: 'Roo Code（VS Code 插件）',
    aliases: ['roo-code', 'roocode', 'roo-cline'],
    where: (home, env) => {
      const dir = join(appData(home, env), 'Code', 'User', 'globalStorage', 'rooveterinaryinc.roo-cline', 'settings')
      return { dir, file: join(dir, 'mcp_settings.json') }
    },
    kind: 'json',
    section: 'mcpServers',
    entry: basic,
    after: 'Roo Code 的 MCP 设置里能看到 kb-clip-open。'
  },
  {
    id: 'gemini',
    label: 'Gemini CLI',
    aliases: ['gemini-cli', 'google-gemini'],
    where: (home) => {
      const dir = join(home, '.gemini')
      return { dir, file: join(dir, 'settings.json') }
    },
    kind: 'json',
    section: 'mcpServers',
    entry: (s) => ({ ...basic(s), timeout: 3_600_000 }),
    after: '新开 Gemini CLI，输入 /mcp 能看到 kb-clip-open。'
  },
  {
    id: 'qwen-code',
    label: 'Qwen Code（千问）',
    aliases: ['qwen', 'qwencode', 'qwen-cli'],
    where: (home) => {
      const dir = join(home, '.qwen')
      return { dir, file: join(dir, 'settings.json') }
    },
    kind: 'json',
    section: 'mcpServers',
    entry: (s) => ({ ...basic(s), timeout: 3_600_000 }),
    after: '新开 Qwen Code，输入 /mcp 能看到 kb-clip-open。'
  },
  {
    id: 'opencode',
    label: 'OpenCode',
    aliases: ['open-code', 'sst-opencode'],
    where: (home, env) => {
      const dir = join(xdg(home, env), 'opencode')
      const file = ['opencode.json', 'opencode.jsonc'].map((f) => join(dir, f)).find((f) => existsSync(f)) ?? join(dir, 'opencode.json')
      return { dir, file }
    },
    kind: 'json',
    section: 'mcp',
    entry: (s) => ({ type: 'local', command: [s.command, ...s.args], enabled: true, timeout: 60_000 }),
    after: '重开 OpenCode，opencode mcp list 能看到 kb-clip-open。'
  },
  {
    id: 'kimi-code',
    label: 'Kimi Code（命令行 / 桌面版）',
    aliases: ['kimi', 'kimicode', 'kimi-cli'],
    where: (home, env) => {
      const dir = env.KIMI_CODE_HOME?.trim() || join(home, '.kimi-code')
      return { dir, file: join(dir, 'mcp.json') }
    },
    kind: 'kimiCode',
    after: '新开的会话就能用；命令行里输入 /mcp 能看到连接状态。'
  },
  {
    id: 'mimocode',
    label: 'MiMo Code / 小米 MiMo 电脑版',
    aliases: ['mimo', 'mimo-code', 'xiaomi-mimo'],
    where: (home, env) => {
      const dir = join(xdg(home, env), 'mimocode')
      return { dir, file: join(dir, 'mimocode.json') }
    },
    kind: 'mimocode',
    after: '重开 MiMo Code / MiMo 电脑版后生效。'
  }
]

/** 只能在界面里加 MCP 的工具：print 给出要填的内容，setup 说清楚去哪里点 */
export const UI_ONLY_AGENTS: ReadonlyArray<{ id: string; label: string; aliases: string[]; how: string }> = [
  { id: 'doubao', label: '豆包电脑版', aliases: ['doubao-desktop', '豆包'], how: '豆包电脑版 → 技能 → 新建自定义连接器：服务器名称 kb-clip-open，传输类型 STDIO，命令和参数按下面填（参数一行一个）' },
  { id: 'trae', label: 'Trae / Trae CN', aliases: ['trae-cn', 'marscode'], how: 'Trae 设置 → MCP → 添加 → 手动添加，粘贴下面的 JSON' },
  { id: 'cherry-studio', label: 'Cherry Studio', aliases: ['cherry', 'cherrystudio'], how: 'Cherry Studio 设置 → MCP 服务器 → 添加 → 从 JSON 导入，粘贴下面的 JSON' },
  { id: 'qwen-work', label: '千问办公 QwenWork', aliases: ['qwenwork', '千问办公'], how: '千问办公 → 扩展 → 连接器 → 添加 → 粘贴 JSON 配置，粘贴下面的 JSON（超时写 3600 秒）' },
  { id: 'kimi-work', label: 'Kimi Work', aliases: ['kimiwork'], how: '在剪辑高手9527开源版「设置 → MCP 接口 → 在 AI 工具里配置 → Kimi Work」复制发给 Plugin Builder 的那段话' }
]

export function findAgentTarget(name: string): AgentTarget | undefined {
  const key = name.trim().toLowerCase()
  return AGENT_TARGETS.find((t) => t.id === key || t.aliases.includes(key))
}
export function findUiOnlyAgent(name: string): (typeof UI_ONLY_AGENTS)[number] | undefined {
  const key = name.trim().toLowerCase()
  return UI_ONLY_AGENTS.find((t) => t.id === key || t.aliases.includes(key))
}

/** 这台电脑上装了哪些（配置目录在） */
export function detectAgents(home = homedir(), env: NodeJS.ProcessEnv = process.env): Array<{ target: AgentTarget; file: string; installed: boolean }> {
  return AGENT_TARGETS.map((target) => {
    const { dir, file } = target.where(home, env)
    const installed = target.id === 'claude-code' ? existsSync(join(home, '.claude.json')) || existsSync(join(home, '.claude')) : existsSync(dir)
    return { target, file, installed }
  })
}

const pad = (n: number): string => String(n).padStart(2, '0')
const stamp = (at: Date): string => `${at.getFullYear()}${pad(at.getMonth() + 1)}${pad(at.getDate())}-${pad(at.getHours())}${pad(at.getMinutes())}${pad(at.getSeconds())}`
const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error))
const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v)

/** 写文件：先备份原文件，写临时文件再改名（写到一半断电不会把原文件弄坏） */
function safeWrite(file: string, text: string, existed: boolean, now: Date): { ok: true; backup?: string } | { ok: false; message: string } {
  const temp = `${file}.${KEY}-${process.pid}.tmp`
  let backup: string | undefined
  try {
    mkdirSync(dirname(file), { recursive: true })
    if (existed) {
      backup = `${file}.bak-${stamp(now)}`
      copyFileSync(file, backup)
    }
    writeFileSync(temp, text, 'utf8')
    renameSync(temp, file)
    return { ok: true, ...(backup ? { backup } : {}) }
  } catch (error) {
    rmSync(temp, { force: true })
    return { ok: false, message: `写不进 ${file}：${errorText(error)}` }
  }
}

function writeJson(target: AgentTarget, file: string, stdio: McpStdioInfo, now: Date): McpWriteConfigResult {
  const section = target.section ?? 'mcpServers'
  const entry = target.entry ? target.entry(stdio) : basic(stdio)
  const existed = existsSync(file)
  let data: Record<string, unknown> = {}
  if (existed) {
    let text: string
    try {
      text = readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
    } catch (error) {
      return { ok: false, path: file, message: `读不了 ${file}：${errorText(error)}` }
    }
    if (text.trim()) {
      let parsed: unknown
      try {
        parsed = JSON.parse(text)
      } catch {
        return { ok: false, path: file, message: `${file} 里有注释或尾逗号（不是纯 JSON），没有自动改，免得弄丢你写的注释：把这一段手动合并进 ${section}：${JSON.stringify({ [KEY]: entry })}` }
      }
      if (!isObj(parsed)) return { ok: false, path: file, message: `${file} 的内容不是 JSON 对象，没有改` }
      data = parsed
    }
  }
  const current = data[section]
  if (current !== undefined && !isObj(current)) return { ok: false, path: file, message: `${file} 里的 ${section} 不是对象，没有改` }
  const servers: Record<string, unknown> = { ...(current ?? {}) }
  if (JSON.stringify(servers[KEY]) === JSON.stringify(entry)) return { ok: true, path: file, message: `${target.label}：配置里已经有这一项（${file}），不用再写。${target.after}` }
  const replaced = servers[KEY] !== undefined
  servers[KEY] = entry
  const w = safeWrite(file, `${JSON.stringify({ ...data, [section]: servers }, null, 2)}\n`, existed, now)
  if (!w.ok) return { ok: false, path: file, message: w.message }
  return { ok: true, path: file, ...(w.backup ? { backup: w.backup } : {}), message: `${target.label}：已${replaced ? '更新' : '写进'} ${file}${w.backup ? `（原文件备份成 ${basename(w.backup)}）` : ''}。${target.after}` }
}

/** TOML 字符串：没有单引号用字面量字符串（反斜杠不用转义），有就用基本字符串 */
const tomlStr = (s: string): string => (s.includes("'") ? `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"` : `'${s}'`)

/** Codex 的 config.toml：删掉旧的 [mcp_servers.kb-clip-open]（连同它的子表），在文件末尾写新的一段 */
export function codexBlock(stdio: McpStdioInfo): string {
  return [`[mcp_servers.${KEY}]`, `command = ${tomlStr(stdio.command)}`, `args = [${stdio.args.map(tomlStr).join(', ')}]`, 'startup_timeout_sec = 60', 'tool_timeout_sec = 3600', ''].join('\n')
}
function writeCodex(target: AgentTarget, file: string, stdio: McpStdioInfo, now: Date): McpWriteConfigResult {
  const existed = existsSync(file)
  let text = ''
  if (existed) {
    try {
      text = readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
    } catch (error) {
      return { ok: false, path: file, message: `读不了 ${file}：${errorText(error)}` }
    }
  }
  const block = codexBlock(stdio)
  const lines = text.split(/\r?\n/)
  const own = (line: string): boolean => new RegExp(`^\\s*\\[\\s*mcp_servers\\.(${KEY}|"${KEY}")(\\.[^\\]]*)?\\s*\\]`).test(line)
  const kept: string[] = []
  let skipping = false
  for (const line of lines) {
    if (/^\s*\[/.test(line)) skipping = own(line)
    if (!skipping) kept.push(line)
  }
  const before = kept.join('\n').replace(/\s+$/, '')
  const next = `${before ? `${before}\n\n` : ''}${block}`
  if (text.replace(/\r\n/g, '\n').replace(/\s+$/, '') === next.replace(/\s+$/, '')) {
    return { ok: true, path: file, message: `${target.label}：配置里已经有这一项（${file}），不用再写。${target.after}` }
  }
  const replaced = kept.length !== lines.length
  const w = safeWrite(file, next, existed, now)
  if (!w.ok) return { ok: false, path: file, message: w.message }
  return { ok: true, path: file, ...(w.backup ? { backup: w.backup } : {}), message: `${target.label}：已${replaced ? '更新' : '写进'} ${file}${w.backup ? `（原文件备份成 ${basename(w.backup)}）` : ''}。${target.after}` }
}

/** 写进一个工具的配置（目录不存在就不写，说明没装） */
export function installAgent(target: AgentTarget, stdio: McpStdioInfo, options: { home?: string; env?: NodeJS.ProcessEnv; now?: Date } = {}): McpWriteConfigResult {
  const home = options.home ?? homedir()
  const env = options.env ?? process.env
  const now = options.now ?? new Date()
  const { dir, file } = target.where(home, env)
  const installed = target.id === 'claude-code' ? existsSync(join(home, '.claude.json')) || existsSync(join(home, '.claude')) : existsSync(dir)
  if (!installed) return { ok: false, path: file, message: `没找到 ${target.label} 的配置目录（${dir}）：装好 ${target.label}、打开一次以后再跑` }
  if (target.kind === 'kimiCode' || target.kind === 'mimocode') return writeClientConfig(target.kind, stdio, { home, env, now })
  if (target.kind === 'codex-toml') return writeCodex(target, file, stdio, now)
  return writeJson(target, file, stdio, now)
}

/** 手动填的写法（界面里加 MCP 的工具、或者自动写不了的时候） */
export function agentSnippet(name: string, stdio: McpStdioInfo): string {
  const t = findAgentTarget(name)
  if (t?.kind === 'codex-toml') return codexBlock(stdio)
  if (t && t.kind === 'json') return JSON.stringify({ [t.section ?? 'mcpServers']: { [KEY]: t.entry ? t.entry(stdio) : basic(stdio) } }, null, 2)
  const ui = findUiOnlyAgent(name)
  if (ui?.id === 'doubao') return [ui.how, `命令：${stdio.command}`, '参数（一行一个）：', ...stdio.args.map((a) => `  ${a}`)].join('\n')
  return [ui ? ui.how : '通用写法（命令行方式 stdio，大多数 AI 工具都认）：', JSON.stringify({ mcpServers: { [KEY]: basic(stdio) } }, null, 2)].join('\n')
}
