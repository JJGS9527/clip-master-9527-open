/**
 * 豆包电脑版的驱动（界面操作在 ../doubaoDesktop.ts）。
 *
 * 连接器检查（2026-12-10 起）：豆包的连接器 kb-clip-open 启动失败以后不会自己重试（12-09 17:10 起一直「运行失败」，测评 3 分钟 0 次调用才发现）。
 * 开跑前先看命令行桥（豆包起的 powershell … kb-mcp-stdio.ps1）在不在、指的是不是这一份剪辑高手9527：
 * - 在、而且是这一份：直接开跑；
 * - 在、但指向另一份（安装版 / 开发版装错了）：重启也没用，说清楚改哪里；
 * - 不在：去豆包设置里看 kb-clip-open 那一行，「运行失败」就点「重新启动」，等 initialize / tools/list 进到这一份剪辑高手9527（最多 waitSec 秒）。
 */
import { onMcpRequest } from '../../mcp/mcpServer'
import { win } from '../winHelper'
import {
  doubaoConnectorRow,
  doubaoCurrentModel,
  doubaoDeny,
  doubaoLaunch,
  doubaoModelOptions,
  doubaoNewTask,
  doubaoSend,
  doubaoSetModel,
  doubaoSideKey,
  doubaoState,
  doubaoWindow
} from '../doubaoDesktop'
import type { AiClientDriver, EnsureConnectorOptions } from './types'

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const norm = (p: string): string => p.toLowerCase().replace(/\//g, '\\')

type BridgeProc = { pid: number; ppid: number; parent: string; cmd: string }
async function doubaoBridges(): Promise<BridgeProc[]> {
  const r = await win('proc_find', { match: 'kb-mcp-stdio' }, 30000)
  const items = Array.isArray(r.items) ? (r.items as BridgeProc[]) : []
  return items.filter((p) => /doubao|dola/i.test(p.parent))
}

async function ensureConnector(hwnd: number, o: EnsureConnectorOptions): Promise<{ ok: boolean; message: string; warn?: boolean }> {
  const ours = norm(o.bridgeScript)
  const bridges = await doubaoBridges()
  if (bridges.some((p) => norm(p.cmd).includes(ours))) return { ok: true, message: `连接器 ${o.connectorName} 在跑，连的是这一份剪辑高手9527` }
  const other = bridges.map((p) => /-File\s+"?([^"]+?kb-mcp-stdio\.ps1)/i.exec(p.cmd)?.[1] ?? '').find(Boolean)
  if (other) {
    return {
      ok: false,
      message:
        `豆包的连接器连的是另一份剪辑高手9527（${other}），不是现在开着的这一份（${o.bridgeScript}）：` +
        `打开豆包「设置 → 插件·技能·连接器 → 连接器」，把 ${o.connectorName} 参数里的脚本路径改成 ${o.bridgeScript}；或者关掉这一份、用另一份来跑`
    }
  }
  // 命令行桥不在：去设置里看，失败就重启，再等它连上这一份
  let seen = 0
  const off = onMcpRequest((e) => {
    if (e.method === 'initialize' || e.method === 'tools/list') seen = e.at
  })
  try {
    const started = Date.now()
    const row = await doubaoConnectorRow(hwnd, o.connectorName, true)
    o.note(`检查连接器：${row.message}`)
    if (!row.found) return { ok: true, warn: true, message: `${row.message}，没法检查连接器；接着跑（3 分钟里一次都没调用会自动停）` }
    if (!row.restarted && !row.status) return { ok: true, message: `连接器 ${o.connectorName} 没报错（可能是服务器地址方式连的）` }
    for (let i = 0; i < o.waitSec; i += 1) {
      if (seen >= started) return { ok: true, message: `重新启动了 ${o.connectorName}，已经连上这一份剪辑高手9527` }
      if (i % 3 === 2 && (await doubaoBridges()).some((p) => norm(p.cmd).includes(ours))) return { ok: true, message: `重新启动了 ${o.connectorName}，命令行桥起来了` }
      await sleep(1000)
    }
    return {
      ok: false,
      message:
        `${row.restarted ? `重新启动了 ${o.connectorName}，` : `${o.connectorName} 显示「${row.status}」，`}${o.waitSec} 秒还没连上这一份剪辑高手9527：` +
        `看看剪辑高手9527「设置 → MCP 接口」开着没有、端口有没有被占；连接器的参数是不是 ${o.bridgeScript}`
    }
  } finally {
    off()
  }
}

export const doubaoDriver: AiClientDriver = {
  id: 'doubao-desktop',
  label: '豆包电脑版',
  findWindow: () => doubaoWindow(),
  launch: (exe) => doubaoLaunch(exe),
  ensureConnector,
  newTask: (hwnd) => doubaoNewTask(hwnd),
  currentModel: (hwnd) => doubaoCurrentModel(hwnd),
  modelOptions: (hwnd) => doubaoModelOptions(hwnd),
  setModel: (hwnd, want) => doubaoSetModel(hwnd, want),
  send: (hwnd, text) => doubaoSend(hwnd, text),
  state: (hwnd) => doubaoState(hwnd),
  deny: (hwnd) => doubaoDeny(hwnd),
  stop: async (hwnd) => {
    const r = await doubaoSideKey(hwnd, true)
    return { ok: r.ok, message: r.ok ? '点了输入框右下的停止键' : r.message }
  },
  inspectConnector: async (hwnd, name) => {
    const r = await doubaoConnectorRow(hwnd, name, false)
    return { ok: r.found && !r.status, found: r.found, status: r.status, message: r.message }
  }
}
