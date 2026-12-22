/**
 * 模型资料联网取数（fetch_model_card，三维动效 风格21 的资料卡用）：输入价、输出价（每百万 tokens）、上下文长度，从官方价格页读。
 *
 * 在隐藏窗口里打开价格页（页面是脚本画出来的，直接下载 HTML 拿不到表），把每张表展开成格子交给 modelCardParse.ts 找这个模型那一行 / 一列。
 * 先找厂商自己的价格页，找不到再找火山方舟的价格页（方舟上也卖 DeepSeek、GLM、Kimi，价格和官方一样）；上下文还没有时查 OpenRouter 的公开模型表。
 * 读不到的项不填，资料卡上照旧是「—」，返回里写清哪一页读到了什么。
 */
import { BrowserWindow, net, session } from 'electron'
import { mainLog } from '../fileLog'
import { handleLogged } from '../ipcLog'
import { normModel, parseModelCard, type Grid } from './modelCardParse'

type Req = { provider?: string; model: string; aliases?: string[]; url?: string; timeoutSec?: number }
type Res = { ok: boolean; message: string; priceIn?: string; priceOut?: string; ctx?: string; source?: string; url?: string; date: string; row?: string; tried: string[] }

type Page = { name: string; url: string }
const ARK: Page = { name: '火山方舟', url: 'https://docs.volcengine.com/docs/82379/1544106' }
/** 厂商 → 官方价格页（按顺序找，最后都找方舟） */
const PAGES: Array<[RegExp, Page[]]> = [
  [/deepseek|深度求索/i, [{ name: 'DeepSeek 开放平台', url: 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing' }]],
  [/豆包|doubao|seed|字节|火山/i, []],
  [/qwen|通义|千问|阿里/i, [{ name: '阿里云百炼', url: 'https://help.aliyun.com/zh/model-studio/models' }]],
  [/kimi|moonshot|月之暗面/i, [{ name: 'Kimi 开放平台', url: 'https://platform.moonshot.cn/docs/pricing/chat' }]],
  [/glm|智谱|zhipu/i, [{ name: '智谱开放平台', url: 'https://open.bigmodel.cn/pricing' }]],
  [/minimax|海螺/i, [{ name: 'MiniMax 开放平台', url: 'https://platform.minimaxi.com/document/Price' }]]
]

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** 在页面里跑：每张 table 展开成格子（rowspan / colspan 拆开，每格一段文字） */
const GRID_JS = `(() => {
  const out = []
  for (const t of document.querySelectorAll('table')) {
    const grid = []
    ;[...t.rows].forEach((tr, r) => {
      grid[r] = grid[r] || []
      let c = 0
      for (const cell of tr.cells) {
        while (grid[r][c] !== undefined) c += 1
        const txt = (cell.innerText || '').replace(/[\\s\\u200b]+/g, ' ').trim()
        const rs = Math.max(1, cell.rowSpan || 1)
        const cs = Math.max(1, cell.colSpan || 1)
        for (let i = 0; i < rs; i += 1) for (let j = 0; j < cs; j += 1) (grid[r + i] = grid[r + i] || [])[c + j] = txt
        c += cs
      }
    })
    const g = grid.map((row) => Array.from(row, (x) => x ?? ''))
    if (g.length >= 2) out.push(g)
  }
  return out
})()`

async function tablesOf(url: string, timeoutSec: number): Promise<Grid[]> {
  const w = new BrowserWindow({ show: false, width: 1440, height: 1100, webPreferences: { session: session.fromPartition('aieval-model-card'), sandbox: true, contextIsolation: true, backgroundThrottling: false } })
  try {
    await w.loadURL(url, { userAgent: w.webContents.getUserAgent().replace(/Electron\/\S+\s*/, '') }).catch(() => undefined)
    const deadline = Date.now() + timeoutSec * 1000
    let last: Grid[] = []
    let same = 0
    while (Date.now() < deadline) {
      await sleep(1500)
      const g = ((await w.webContents.executeJavaScript(GRID_JS).catch(() => [])) as Grid[]) ?? []
      // 表画完了（连着两次一样多）就不等了
      if (g.length && g.length === last.length) same += 1
      else same = 0
      last = g
      if (same >= 1) break
    }
    return last
  } finally {
    w.destroy()
  }
}

/** OpenRouter 的公开模型表（不要 key）：只拿上下文长度 */
async function ctxFromOpenRouter(names: string[]): Promise<string | undefined> {
  try {
    const r = await net.fetch('https://openrouter.ai/api/v1/models')
    if (!r.ok) return undefined
    const j = (await r.json()) as { data?: Array<{ id: string; context_length?: number }> }
    const want = names.map((n) => normModel(n).replace(/^doubaoseed/, 'seed'))
    const hit = (j.data ?? []).find((m) => {
      const id = normModel(m.id.split('/').pop() ?? '').replace(/^doubaoseed/, 'seed')
      return want.some((w) => w.length >= 4 && id === w)
    })
    const n = hit?.context_length
    if (!n) return undefined
    return n >= 1_000_000 ? `${Math.round(n / 1048576 * 10) / 10}M` : `${Math.round(n / 1024)}K`
  } catch {
    return undefined
  }
}

async function fetchCard(req: Req): Promise<Res> {
  const date = new Date().toISOString().slice(0, 10)
  const model = (req.model ?? '').trim()
  if (!model) return { ok: false, message: '没给模型名', date, tried: [] }
  const names = [model, ...(req.aliases ?? [])].map((s) => s.trim()).filter(Boolean)
  const who = `${req.provider ?? ''} ${model}`
  const pages: Page[] = req.url ? [{ name: req.url, url: req.url }] : [...(PAGES.find(([re]) => re.test(who))?.[1] ?? []), ARK]
  const tried: string[] = []
  let got: Omit<Res, 'ok' | 'message' | 'date' | 'tried'> | null = null
  for (const p of pages) {
    try {
      const tables = await tablesOf(p.url, req.timeoutSec ?? 30)
      const card = parseModelCard(tables, names)
      tried.push(`${p.name}：${tables.length} 张表，${card ? `读到 输入 ${card.priceIn ?? '—'} / 输出 ${card.priceOut ?? '—'} / 上下文 ${card.ctx ?? '—'}` : '没有这个模型'}`)
      if (card && (card.priceIn || card.priceOut)) {
        got = { priceIn: card.priceIn, priceOut: card.priceOut, ctx: card.ctx, source: p.name, url: p.url, row: card.row }
        break
      }
    } catch (error) {
      tried.push(`${p.name}：打不开（${error instanceof Error ? error.message : String(error)}）`)
    }
  }
  if (got && !got.ctx) {
    const ctx = await ctxFromOpenRouter(names)
    if (ctx) {
      got.ctx = ctx
      tried.push(`OpenRouter 模型表：上下文 ${ctx}`)
    }
  }
  mainLog('aiEval', got ? 'info' : 'warn', '模型资料联网取数', { 模型: model, 结果: got, 过程: tried })
  if (!got) return { ok: false, message: `「${model}」在官方价格页上没找到（${tried.join('；')}）：价格、上下文让用户给，或者资料卡写「—」`, date, tried }
  return { ok: true, message: `「${model}」${got.source}：输入 ${got.priceIn ?? '—'}，输出 ${got.priceOut ?? '—'}（每百万 tokens），上下文 ${got.ctx ?? '—'}（${date}）`, ...got, date, tried }
}

export function registerModelCardIpc(): void {
  handleLogged('aiEval:modelCard', (_event, req: Req) => fetchCard(req ?? { model: '' }))
}
