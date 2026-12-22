/**
 * 排行榜截图（三维动效 风格21 的模型资料卡下面那张）：在隐藏的浏览器窗口里打开排行榜页面，找到这个模型那一行，
 * 滚到可见、描一圈高亮，截「表头 + 前后几行」那一块，同时读出这一行的名次和分数。
 *
 * 默认 Arena（原 LMArena）文本榜 https://lmarena.ai/leaderboard/text（会跳到 arena.ai）；也能给别的榜（SuperCLUE、Artificial Analysis 的页面），
 * 只要是表格（table 或 role=row）就能找。找不到这个模型时返回「未收录」和整张表头截图，由用户决定换榜还是写「未收录」。
 * 网站拦自动访问（人机验证）时返回 blocked，不硬闯。没指定网址时 Arena 被拦就换 Artificial Analysis 的模型榜
 * （2026-12-06 实测：arena.ai 对隐藏窗口一直停在 Cloudflare 验证页；Artificial Analysis 的表能直接读）。返回里 board 是榜名，资料卡照它写。
 */
import { BrowserWindow, session } from 'electron'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { mainLog } from '../fileLog'
import { handleLogged } from '../ipcLog'
import { cacheRoot, registerMediaFiles } from '../paths'

export const ARENA_TEXT_URL = 'https://lmarena.ai/leaderboard/text'
/** Arena 被人机验证拦住时换这个（用户 2026-12-06 同意换 SuperCLUE / Artificial Analysis）：表格默认按智能指数排，带上下文长度 */
export const AA_MODELS_URL = 'https://artificialanalysis.ai/leaderboards/models'

/** 资料卡上写的榜名 */
function boardName(url: string): string {
  if (/lmarena\.ai|arena\.ai/i.test(url)) return 'Arena 文本排行榜'
  if (/artificialanalysis\.ai/i.test(url)) return 'Artificial Analysis 智能指数榜'
  if (/superclue/i.test(url)) return 'SuperCLUE 排行榜'
  try {
    return `${new URL(url).hostname} 排行榜`
  } catch {
    return '排行榜'
  }
}

type Req = { model: string; url?: string; aliases?: string[]; output?: string; timeoutSec?: number }
type Res = { ok: boolean; message: string; path?: string; rank?: string; score?: string; row?: string; ctx?: string; blocked?: boolean; listed?: boolean; url?: string; board?: string; tried?: string[] }

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** 在页面里跑：找表格行、匹配模型名、高亮、算截图区域 */
const FIND_JS = (names: string[]): string => `(() => {
  const want = ${JSON.stringify(names)}.map((s) => s.toLowerCase().replace(/[\\s_\\-.]+/g, ''))
  const body = document.body ? document.body.innerText : ''
  // Cloudflare 的验证页按系统语言出字：英文「Just a moment / Verify you are human」，中文「请稍候… / 正在进行安全验证」（2026-12-06：arena.ai 对隐藏窗口一直停在这页）
  if ((/verify you are human|checking your browser|just a moment|performing security verification|人机验证|安全验证|请稍候/i.test(body + ' ' + document.title)) && body.length < 3000) return { blocked: true }
  // 关掉「本页面提供中文版本 / No, thanks」这类浮层，免得盖在截图上
  for (const btn of document.querySelectorAll('button')) { if (/^(no,? thanks|不用了|暂不)$/i.test((btn.innerText || '').trim())) btn.click() }
  const rows = [...document.querySelectorAll('table tr, [role=row]')].filter((r) => r.innerText && r.innerText.trim())
  if (rows.length < 3) return { rows: rows.length }
  const norm = (s) => s.toLowerCase().replace(/[\\s_\\-.]+/g, '')
  let hit = null
  for (const w of want) { hit = rows.find((r) => norm(r.innerText).includes(w)); if (hit) break }
  const head = rows[0]
  if (!hit) { const b = head.getBoundingClientRect(); return { rows: rows.length, listed: false, rect: { x: Math.max(0, b.left), y: Math.max(0, b.top), w: Math.min(b.width, 960, window.innerWidth - Math.max(0, b.left)), h: Math.min(window.innerHeight - Math.max(0, b.top), b.height * 6) } } }
  // 页面开了平滑滚动时 scrollIntoView 默认慢慢滚，截图时那一行还在窗口外、截出来是空图（2026-12-06 Artificial Analysis 实测）：直接跳过去
  hit.scrollIntoView({ block: 'center', behavior: 'instant' })
  hit.style.outline = '3px solid #FF6A2B'
  hit.style.outlineOffset = '-2px'
  hit.style.background = 'rgba(255,106,43,0.14)'
  // 固定在左边的那几格自己有白底，盖住了整行的底色和描边：每一格也涂上
  for (const c of hit.querySelectorAll('td, th, [role=cell], [role=gridcell]')) c.style.background = '#FFEDE4'
  const cells = [...hit.querySelectorAll('td, [role=cell], [role=gridcell]')].map((c) => c.innerText.trim()).filter(Boolean)
  // 名次：表里有名次那一列（Arena）就用它；没有（Artificial Analysis 按智能指数排好、不写名次）就数它是第几行数据
  // 只认第一格：Artificial Analysis 第二格是智能指数（两位数），当成名次就错了（2026-12-06 实测把 32 分当成第 32 名）
  let rank = /^\\d{1,3}$/.test(cells[0] || '') ? cells[0] : ''
  let score = cells.find((c) => /^\\d{3,4}(\\.\\d+)?$/.test(c) && c !== rank) || ''
  if (!rank) {
    const data = rows.filter((r) => !r.querySelector('th'))
    const at = data.indexOf(hit)
    if (at >= 0) rank = String(at + 1)
    score = score || cells.slice(1).find((c) => /^\\d{1,4}(\\.\\d+)?$/.test(c)) || ''
  }
  const ctx = cells.find((c) => /^\\d+(\\.\\d+)?\\s*[kKmM]$/.test(c)) || ''
  return { rows: rows.length, listed: true, rank, score, ctx, row: cells.slice(0, 8).join(' | ') }
})()`

/** 等页面真画出两帧（最多 2 秒） */
const FRAMES_JS = `Promise.race([new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))), new Promise((r) => setTimeout(() => r(false), 2000))])`

const RECT_JS = `(() => {
  const hit = [...document.querySelectorAll('table tr, [role=row]')].find((r) => r.style.outline && r.style.outline.includes('3px'))
  if (!hit) return null
  let b = hit.getBoundingClientRect()
  if (b.top < 0 || b.bottom > window.innerHeight) { hit.scrollIntoView({ block: 'center', behavior: 'instant' }); b = hit.getBoundingClientRect() }
  const h = b.height
  // 截图区域卡在窗口里面（超出窗口的部分截不到，整块超出时 capturePage 给空图）
  const x = Math.max(0, b.left - 12)
  const y = Math.max(0, b.top - h * 2.2)
  // 宽表只截左边那几列（名次、模型名、分数）：整行一千七百多像素宽，缩进资料卡里字只剩几个像素（2026-12-06 Artificial Analysis 实测）
  return { x, y, w: Math.min(window.innerWidth - x, b.width + 24, 960), h: Math.min(window.innerHeight - y, h * 5.4) }
})()`

/** 没指定网址时先 Arena，被拦 / 没等到表格再换 Artificial Analysis；指定了就只截那一个 */
async function capture(req: Req): Promise<Res> {
  const urls = req.url ? [req.url] : [ARENA_TEXT_URL, AA_MODELS_URL]
  const tried: string[] = []
  let last: Res = { ok: false, message: '没截到' }
  for (const url of urls) {
    last = await captureOne({ ...req, url })
    tried.push(`${boardName(url)}：${last.ok ? '截到了' : last.message}`)
    if (last.ok) break
  }
  return { ...last, tried }
}

async function captureOne(req: Req & { url: string }): Promise<Res> {
  const url = req.url
  const names = [req.model, ...(req.aliases ?? [])].map((s) => s.trim()).filter(Boolean)
  if (!names.length) return { ok: false, message: '没给模型名' }
  const ses = session.fromPartition('aieval-leaderboard')
  const w = new BrowserWindow({ show: false, width: 1440, height: 1100, webPreferences: { session: ses, offscreen: false, sandbox: true, contextIsolation: true, javascript: true, backgroundThrottling: false } })
  try {
    await w.loadURL(url, { userAgent: w.webContents.getUserAgent().replace(/Electron\/\S+\s*/, '') }).catch(() => undefined)
    const deadline = Date.now() + (req.timeoutSec ?? 40) * 1000
    type Found = { blocked?: boolean; rows?: number; listed?: boolean; rank?: string; score?: string; ctx?: string; row?: string; rect?: { x: number; y: number; w: number; h: number } }
    let found: Found | null = null as Found | null
    // 验证页有时几秒后自己放行：连着 15 秒都是验证页才算被拦
    let blockedSince = 0
    while (Date.now() < deadline) {
      await sleep(1500)
      found = (await w.webContents.executeJavaScript(FIND_JS(names)).catch(() => null)) as Found | null
      if (found?.blocked) {
        blockedSince ||= Date.now()
        if (Date.now() - blockedSince > 15_000) return { ok: false, blocked: true, message: `${url} 要人机验证，自动打不开：换一个榜（SuperCLUE、Artificial Analysis），或者用户自己截图`, url }
        continue
      }
      blockedSince = 0
      if (found && (found.rows ?? 0) >= 3) break
    }
    if (!found || (found.rows ?? 0) < 3) return { ok: false, message: `${url} 里没等到排行表（${req.timeoutSec ?? 40} 秒）`, url }
    await sleep(600)
    // 隐藏窗口滚动以后不一定马上重画：不催一下，按区域截出来的是滚动前那一帧（2026-12-07 实测 DeepSeek 那一行截成了页面顶上的卡片）
    w.webContents.invalidate()
    await w.webContents.executeJavaScript(FRAMES_JS).catch(() => undefined)
    const rect = found.listed ? ((await w.webContents.executeJavaScript(RECT_JS).catch(() => null)) as { x: number; y: number; w: number; h: number } | null) : found.rect ?? null
    let img = await w.webContents.capturePage(rect && rect.w > 8 && rect.h > 8 ? { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.w), height: Math.round(rect.h) } : undefined)
    // 区域截成空图时退回截整个窗口（那一行已经滚到正中，整窗里也看得到）
    if (img.isEmpty()) img = await w.webContents.capturePage()
    if (img.isEmpty()) return { ok: false, message: `${url} 截图是空的`, url }
    const dir = join(cacheRoot(), 'AI测评', '排行截图')
    mkdirSync(dir, { recursive: true })
    const out = req.output || join(dir, `${names[0].replace(/[\\/:*?"<>|\s]+/g, '_')}-${new Date().toISOString().slice(0, 10)}.png`)
    writeFileSync(out, img.toPNG())
    registerMediaFiles([out])
    const board = boardName(url)
    mainLog('aiEval', 'info', '排行榜截图', { 模型: names[0], 榜: board, 收录: found.listed, 名次: found.rank, 分数: found.score, 网址: url })
    return {
      ok: true,
      message: found.listed ? `「${names[0]}」在${board}上：第 ${found.rank || '?'} 名${found.score ? `，${found.score} 分` : ''}` : `「${names[0]}」${board}上没有（截了表头那一块，资料卡写「未收录」或换一个榜）`,
      path: out,
      listed: Boolean(found.listed),
      rank: found.listed ? (found.rank ? `第 ${found.rank} 名` : '') : '未收录',
      score: found.score,
      ...(found.ctx ? { ctx: found.ctx } : {}),
      row: found.row,
      url,
      board
    }
  } catch (error) {
    return { ok: false, message: `截图失败：${error instanceof Error ? error.message : String(error)}`, url }
  } finally {
    w.destroy()
  }
}

export function registerLeaderboardIpc(): void {
  handleLogged('aiEval:leaderboard', (_event, req: Req) => capture(req ?? { model: '' }))
}
