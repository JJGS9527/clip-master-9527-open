/**
 * 命令行模式：`ClipMaster9527Open.exe --kb-agent <命令> [参数]`（安装目录里的 kb-agent.cmd 就是这么调的，开发版是 `electron.exe <app> --kb-agent …`）。
 * 不开窗口，做完就退出。给用户自己的 AI 工具用：把安装目录（或「复制给 AI 的接入指令」）给它，它读 AGENTS.md、跑这几个命令就接上了。
 *
 *   setup --client <工具>   把 kb-clip-open 写进这个 AI 工具的 MCP 配置（--client auto = 这台电脑上找到的全部）；顺手打开 MCP 接口、写好命令行桥
 *   check                   按 AI 工具同样的方式（命令行桥）连一次：连上了报工具数，连不上说原因
 *   clients                 这台电脑上找到了哪些 AI 工具、各自的配置文件
 *   print --client <工具>   打印要手动填的配置（只能在界面里加 MCP 的工具用）
 *   start                   打开剪辑高手9527开源版
 *
 * 输出：标准输出，另外写一份到 --kb-agent-out 给的文件（GUI 程序在命令提示符里直接跑看不到输出，kb-agent.cmd 读这个文件打出来）。
 * --home <目录>：把这个目录当用户目录（只在自检时用，免得改到真的配置）。
 */
import { app, shell } from 'electron'
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { AGENT_TARGETS, agentSnippet, detectAgents, findAgentTarget, findUiOnlyAgent, installAgent, UI_ONLY_AGENTS } from './mcp/agentInstall'
import { handleLogged } from './ipcLog'
import { requestFullAccess } from './mcp/agentAccess'
import { readMcpConfig, writeMcpConfig } from './mcp/mcpSettings'
import { ensureStdioBridge, stdioInfo } from './mcp/stdioBridge'

export type AgentCliArgs = { command: string; client: string; out: string; home: string }

/** 命令行里有 --kb-agent 就是命令行模式 */
export function agentCliArgs(argv: string[]): AgentCliArgs | null {
  const at = argv.indexOf('--kb-agent')
  if (at < 0) return null
  const rest = argv.slice(at + 1)
  const out: AgentCliArgs = { command: '', client: '', out: '', home: '' }
  const VALUE: Record<string, keyof AgentCliArgs> = { '--client': 'client', '--kb-agent-out': 'out', '--home': 'home' }
  for (let i = 0; i < rest.length; i += 1) {
    const a = rest[i]
    const key = VALUE[a]
    if (key) {
      out[key] = rest[i + 1] ?? ''
      i += 1
    } else if (!a.startsWith('-') && !out.command) out.command = a.toLowerCase()
  }
  if (!out.command) out.command = 'help'
  return out
}

/** --home 给了就把用户目录整个换掉（自检用）：APPDATA、各家的 *_HOME 跟着换 */
function envFor(home: string): NodeJS.ProcessEnv {
  return home ? { ...process.env, APPDATA: join(home, 'AppData', 'Roaming'), CODEX_HOME: '', XDG_CONFIG_HOME: '', KIMI_CODE_HOME: '' } : process.env
}

const HELP = [
  '剪辑高手9527开源版 · 给 AI 工具用的命令（在安装目录里运行 kb-agent.cmd）',
  '',
  '  kb-agent.cmd setup --client <工具>   把剪辑高手9527开源版 接进这个 AI 工具（写它的 MCP 配置）',
  '  kb-agent.cmd setup --client auto     这台电脑上找到的 AI 工具全部接上',
  '  kb-agent.cmd enable                  开启 MCP 并选择全部工具，运行中立即生效',
  '  kb-agent.cmd check                   检查连不连得上（剪辑高手9527开源版 要开着）',
  '  kb-agent.cmd clients                 看这台电脑上找到了哪些 AI 工具',
  '  kb-agent.cmd print --client <工具>   打印要手动填的配置',
  '  kb-agent.cmd start                   打开剪辑高手9527开源版',
  '',
  `能自动写配置的：${AGENT_TARGETS.map((t) => t.id).join('、')}`,
  `只能在界面里加的（用 print）：${UI_ONLY_AGENTS.map((t) => t.id).join('、')}`
].join('\n')

async function enableMcp(): Promise<string> {
  ensureStdioBridge()
  if (await requestFullAccess(join(app.getPath('userData'),'mcp'),'open')) return '运行中已开启 MCP 全部工具。'
  const {settings,token} = readMcpConfig()
  if (!writeMcpConfig({settings:{...settings,enabled:true,toolMode:'all'},token})) throw Error('MCP 配置未写入，请检查用户数据目录。')
  return '已配置 MCP 全部工具，下次启动生效。'
}

type Conn = { enabled?: boolean; url?: string; token?: string; pid?: number }
function readConnection(): Conn | null {
  const file = join(app.getPath('userData'), 'mcp', 'connection.json')
  if (!existsSync(file)) return null
  try {
    return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) as Conn
  } catch {
    return null
  }
}
const alive = (pid: number | undefined): boolean => {
  if (!pid) return false
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/** 按 AI 工具同样的方式连一次：起命令行桥，发 initialize + tools/list，最多等 45 秒（桥第一次要编译一个小程序） */
function probeBridge(): Promise<{ ok: boolean; message: string }> {
  const s = stdioInfo()
  return new Promise((resolve) => {
    const p = spawn(s.command, s.args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
    let out = ''
    let err = ''
    let settled = false
    const done = (r: { ok: boolean; message: string }): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try {
        p.kill()
      } catch {
        /* 已经退了 */
      }
      resolve(r)
    }
    const timer = setTimeout(() => done({ ok: false, message: `45 秒没有回应${err ? `：${err.slice(0, 200)}` : ''}` }), 45_000)
    p.stdout.on('data', (d: Buffer) => {
      out += d.toString('utf8')
      for (const line of out.split('\n')) {
        let m: { id?: number; result?: { tools?: unknown[]; serverInfo?: { title?: string; name?: string } }; error?: { message?: string } }
        try {
          m = JSON.parse(line)
        } catch {
          continue
        }
        if (m.error) return done({ ok: false, message: m.error.message ?? '连接被拒绝' })
        if (m.id === 2 && Array.isArray(m.result?.tools)) return done({ ok: true, message: `连上了：${m.result.tools.length} 个工具` })
      }
    })
    p.stderr.on('data', (d: Buffer) => {
      err += d.toString('utf8')
    })
    p.on('error', (e) => done({ ok: false, message: `起不来：${e.message}` }))
    p.on('exit', (code) => done({ ok: false, message: `命令行桥退出了（${code}）${err ? `：${err.slice(0, 200)}` : ''}` }))
    p.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'kb-agent-check', version: '1' } } })}\n`)
    setTimeout(() => {
      if (!settled) p.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' })}\n`)
    }, 1500)
  })
}

async function check(): Promise<{ code: number; lines: string[] }> {
  const lines: string[] = []
  const conn = readConnection()
  if (!conn?.enabled || !conn.url) {
    lines.push('✗ 剪辑高手9527开源版 没开，或者 MCP 接口没开：先打开软件（kb-agent.cmd start），运行 kb-agent.cmd enable，再跑 check')
    return { code: 2, lines }
  }
  if (!alive(conn.pid)) {
    lines.push('✗ 剪辑高手9527开源版 没在运行：先打开软件（kb-agent.cmd start），等它启动好再跑 check')
    return { code: 2, lines }
  }
  ensureStdioBridge()
  const r = await probeBridge()
  lines.push(r.ok ? `✓ ${r.message}（${conn.url}，命令行桥 ${stdioInfo().script}）` : `✗ 连不上：${r.message}`)
  if (r.ok) lines.push('接下来：在你的 AI 工具里先调 app_status / editing_guide 看看软件现在的状态和剪辑流程，再开始剪。')
  return { code: r.ok ? 0 : 3, lines }
}

async function setup(clientArg: string, home: string): Promise<{ code: number; lines: string[] }> {
  const lines: string[] = []
  const name = clientArg.trim()
  if (!name) {
    lines.push('要用 --client 说明是哪个 AI 工具，比如 setup --client claude-code；不知道就 setup --client auto（这台电脑上找到的全部接上）。')
    lines.push(`能自动写配置的：${AGENT_TARGETS.map((t) => t.id).join('、')}`)
    return { code: 1, lines }
  }
  const ui = findUiOnlyAgent(name)
  if (ui) {
    ensureStdioBridge()
    lines.push(`${ui.label} 只能在它的界面里加 MCP，没法自动写配置。${await enableMcp()}。按下面填：`)
    lines.push(agentSnippet(ui.id, stdioInfo()))
    return { code: 0, lines }
  }
  const targets = name.toLowerCase() === 'auto' ? detectAgents(home || undefined, envFor(home)).filter((d) => d.installed).map((d) => d.target) : [findAgentTarget(name)].filter((t): t is NonNullable<typeof t> => Boolean(t))
  if (!targets.length) {
    lines.push(name.toLowerCase() === 'auto' ? '这台电脑上没找到能自动写配置的 AI 工具（kb-agent.cmd clients 看看）。' : `不认识「${name}」。能自动写的：${AGENT_TARGETS.map((t) => t.id).join('、')}；只能在界面里加的：${UI_ONLY_AGENTS.map((t) => t.id).join('、')}`)
    lines.push('其他 AI 工具：用 kb-agent.cmd print --client stdio 拿通用写法，填进它的「添加 MCP 服务 → 命令（stdio）」。')
    return { code: 1, lines }
  }
  // 命令行桥（kb-mcp-stdio.ps1）和 MCP 接口：AI 工具起的就是这个桥，桥再连软件
  ensureStdioBridge()
  lines.push(await enableMcp())
  const stdio = stdioInfo()
  let ok = 0
  for (const t of targets) {
    const r = installAgent(t, stdio, home ? { home, env: envFor(home) } : {})
    lines.push(`${r.ok ? '✓' : '✗'} ${r.message}`)
    if (r.ok) ok += 1
  }
  lines.push('')
  lines.push(`配置里写的是命令行方式：${stdio.command} ${stdio.args.join(' ')}（不含令牌；软件换端口、换令牌都不用改）。`)
  lines.push('剪辑高手9527开源版 要开着才能用；接好以后跑 kb-agent.cmd check 确认连上。')
  return { code: ok ? 0 : 1, lines }
}

function clients(home: string): string[] {
  const found = detectAgents(home || undefined, envFor(home))
  return [
    '这台电脑上找到的 AI 工具（√ = 装了，setup 能直接写）：',
    ...found.map((d) => `  ${d.installed ? '√' : '·'} ${d.target.id.padEnd(15)} ${d.target.label}${d.installed ? `（${d.file}）` : ''}`),
    '',
    `只能在界面里加的（用 print --client …）：${UI_ONLY_AGENTS.map((t) => `${t.id}（${t.label}）`).join('、')}`
  ]
}

function start(): string {
  // 开发版：electron.exe <应用目录>；安装版：exe 自己
  const args = app.isPackaged ? [] : [app.getAppPath()]
  spawn(process.execPath, args, { detached: true, stdio: 'ignore' }).unref()
  return '正在打开剪辑高手9527开源版（第一次启动可能要十几秒）'
}

/**
 * 设置页「让你的 AI 工具自己接入」：安装目录、kb-agent 命令、AGENTS.md 在哪，和一段复制给 AI 工具的话（不含令牌）。
 * 安装版：安装目录 = exe 所在目录，里面有 kb-agent.cmd 和 AGENTS.md（electron-builder 的 extraFiles 放进去，源文件在 apps/desktop/agent/）；
 * 开发版：命令是 `electron.exe <应用目录> --kb-agent`，AGENTS.md 在应用目录的 agent\ 下（没有就不给）。
 */
export function agentInstallInfo(): { installDir: string; cli: string; agentsMd: string; agentsMdExists: boolean; packaged: boolean; prompt: string } {
  const packaged = app.isPackaged
  const installDir = packaged ? dirname(process.execPath) : app.getAppPath()
  const cli = packaged ? `"${join(installDir, 'kb-agent.cmd')}"` : `"${process.execPath}" "${app.getAppPath()}" --kb-agent`
  const agentsMd = packaged ? join(installDir, 'AGENTS.md') : join(app.getAppPath(), 'agent', 'AGENTS.md')
  const agentsMdExists = existsSync(agentsMd)
  const ids = AGENT_TARGETS.map((t) => t.id).join(' / ')
  const prompt = [
    '请帮我把我电脑上的「剪辑高手9527开源版」（视频剪辑软件）接到你这里（MCP），接好以后用它帮我剪视频。',
    `软件装在：${installDir}`,
    agentsMdExists ? `1. 先读 ${agentsMd}，按里面的步骤做。` : '1. 按下面两步做。',
    '2. 在终端里运行下面这条（--client 后面写你自己是哪个 AI 工具；不确定就写 auto，会把这台电脑上找到的都接上）：',
    `   ${cli} setup --client <${ids} / auto>`,
    '   然后重新加载你的 MCP 配置（或者新开一个会话），让 kb-clip-open 生效。',
    `3. 再运行 ${cli} check，看到「连上了」就可以开始剪了（剪辑高手9527开源版 要开着；没开就运行 ${cli} start）。`,
    '若软件正开着但连接未启用，运行 kb-agent.cmd enable，无需重启。使用 list_local_models 查缺项，再用 install_model 直接补齐本次任务需要的本地包。',
    '4. 剪之前先调 app_status 和 editing_guide，看软件当前的状态和剪辑流程。'
  ].join('\n')
  return { installDir, cli, agentsMd, agentsMdExists, packaged, prompt }
}

export function registerAgentInstallIpc(): void {
  handleLogged('mcp:agentInstallInfo', () => agentInstallInfo())
  handleLogged('mcp:openAgentsMd', async () => {
    const info = agentInstallInfo()
    if (!info.agentsMdExists) return { ok: false, message: `没找到 ${info.agentsMd}` }
    const error = await shell.openPath(info.agentsMd)
    return error ? { ok: false, message: error } : { ok: true, message: '' }
  })
}

/** 跑一条命令，返回退出码 */
export async function runAgentCli(a: AgentCliArgs): Promise<number> {
  let code = 0
  let lines: string[] = []
  try {
    if (a.command === 'setup') ({ code, lines } = await setup(a.client, a.home))
    else if (a.command === 'enable') lines = [await enableMcp()]
    else if (a.command === 'check') ({ code, lines } = await check())
    else if (a.command === 'clients' || a.command === 'list') lines = clients(a.home)
    else if (a.command === 'print') {
      ensureStdioBridge()
      lines = [agentSnippet(a.client || 'stdio', stdioInfo())]
    } else if (a.command === 'start') {
      const status = await enableMcp()
      lines = readConnection()?.enabled && alive(readConnection()?.pid) ? [status] : [status,start()]
    }
    else lines = [HELP]
  } catch (error) {
    code = 1
    lines = [`出错了：${error instanceof Error ? error.message : String(error)}`]
  }
  const text = `${lines.join('\n')}\n`
  try {
    process.stdout.write(text)
  } catch {
    /* 没有标准输出（GUI 程序在命令提示符里直接跑） */
  }
  if (a.out) {
    try {
      writeFileSync(a.out, text, 'utf8')
    } catch {
      /* 写不了就算了 */
    }
  }
  return code
}

