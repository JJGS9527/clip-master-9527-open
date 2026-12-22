/**
 * 听音模型（CLAP）在渲染进程这一侧：装没装、中文查询翻英文、按声音排序、后台自动补索引、外部资产按声音归类。
 * 模型和向量索引在主进程（main/audioUnderstand.ts，CPU worker，不占显存）。
 *
 * - CLAP 的文字编码器只认英文：评测里中文直查 top-5 只有 14.6%，先翻成英文 68.8%。所以中文先翻译：
 *   用用户配的对话模型（同 smartPauseCut.ts 的 pickModel + agentChat），没配 / 失败时按 SFX_ROLES 的中文词拼同类英文词兜底。
 * - 排序 = CLAP 余弦 + 名称 / 描述里含查询词加 0.15（评测建议和文字匹配合起来用，不单靠 CLAP）。
 */
import { CLAP_NOT_INSTALLED, type AudioModelsStatus } from '../../../shared/audioUnderstand'
import { SFX_ROLES } from '../../../shared/sfxChannel'
import type { ApiSettings } from '../../../shared/apiSettings'
import { useSfx } from '../store/sfxStore'
import { preferredFor } from './capabilityPick'
import { pickModel } from './modelPick'
import { ensureChannelFiles, externalRoleDebug, onSfxChannelChange, setExternalClapRoles } from './sfxChannel'
import { uiFail, uiWarn } from './uiLog'

export { CLAP_NOT_INSTALLED }

// ── 装没装 ───────────────────────────────────────────────────────────

let status: AudioModelsStatus | null = null
let statusJob: Promise<boolean> | null = null
const statusListeners = new Set<() => void>()

/** 上次读到的状态里 CLAP 装好了没有（还没读过算没装；要准确的用 ensureClapStatus） */
export function clapReady(): boolean {
  return Boolean(status?.clap.installed)
}

/** 听音描述模型（Qwen3-Omni-Captioner）装好了、也找得到 llama-server：右键「用 AI 写描述」能用（还没读过状态算没装） */
export function captionReady(): boolean {
  return Boolean(status?.caption.installed && status.caption.engineOk)
}

/** 上次读到的状态（还没读过是 null） */
export function clapStatusNow(): AudioModelsStatus | null {
  return status
}

/** 重读一次状态，返回 CLAP 装好了没有；装没装变了就通知 */
export function refreshClapStatus(): Promise<boolean> {
  if (statusJob) return statusJob
  statusJob = (async (): Promise<boolean> => {
    const before = status ? `${status.clap.installed}|${status.clap.indexed}|${status.modelDir}|${status.caption.installed}|${status.caption.engineOk}` : ''
    try {
      status = await window.desktop.audioModelsStatus()
    } catch (error) {
      uiFail('sfxClap', '读听音模型状态失败', error)
    }
    const after = status ? `${status.clap.installed}|${status.clap.indexed}|${status.modelDir}|${status.caption.installed}|${status.caption.engineOk}` : ''
    if (after !== before) for (const listener of statusListeners) listener()
    return clapReady()
  })().finally(() => {
    statusJob = null
  })
  return statusJob
}

/** 读过就用读到的，没读过先读一次 */
export function ensureClapStatus(): Promise<boolean> {
  return status ? Promise.resolve(clapReady()) : refreshClapStatus()
}

/** 装没装 / 已索引条数 / 模型目录变了就通知（返回取消订阅） */
export function onClapStatusChange(listener: () => void): () => void {
  statusListeners.add(listener)
  return () => {
    statusListeners.delete(listener)
  }
}

// ── 中文查询 → 英文 ──────────────────────────────────────────────────

export type ClapQuery = { en: string; via: 'llm' | 'dict' | 'none' }

const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/
const QUERY_CACHE_KEY = 'kb.sfxClapQuery.v1'
/** 评测 clap_zh_translate.py 的 SYS 原文 */
const TRANSLATE_SYS = '把用户给的中文音效检索词翻译成简短的英文音效描述（3 到 8 个英文单词，描述声音本身），只输出英文，不要解释。'
const TRANSLATE_TIMEOUT_MS = 20_000

let queryCache: Record<string, string> | null = null
const queryInflight = new Map<string, Promise<ClapQuery>>()

function readQueryCache(): Record<string, string> {
  if (queryCache) return queryCache
  try {
    const raw = JSON.parse(localStorage.getItem(QUERY_CACHE_KEY) || '{}') as unknown
    queryCache = raw && typeof raw === 'object' ? (raw as Record<string, string>) : {}
  } catch {
    queryCache = {}
  }
  return queryCache
}

function writeQueryCache(q: string, en: string): void {
  const cache = readQueryCache()
  cache[q] = en
  const keys = Object.keys(cache)
  // 只留最近 500 条
  for (const key of keys.slice(0, Math.max(0, keys.length - 500))) delete cache[key]
  try {
    localStorage.setItem(QUERY_CACHE_KEY, JSON.stringify(cache))
  } catch {
    // 存不下就只留在内存里
  }
}

/** 没有对话模型时的兜底：查询里含某类的文件夹名或任一中文词，就拼上这一类的英文词 */
function dictQuery(q: string): string {
  const words: string[] = []
  for (const role of SFX_ROLES) {
    const hit = q.includes(role.label) || role.words.some((word) => CJK.test(word) && q.includes(word))
    if (!hit) continue
    for (const word of role.words) if (!CJK.test(word) && !words.includes(word)) words.push(word)
  }
  // 查询里本来就有的英文词也带上（「科技感 whoosh」）
  for (const word of q.toLowerCase().match(/[a-z][a-z0-9-]*/g) ?? []) if (!words.includes(word)) words.push(word)
  return words.join(' ')
}

/** 对话模型的回复：取第一行，去掉引号；里面还有中文、或者没有英文字母就不算 */
function cleanTranslation(reply: string): string {
  const line = (reply.split(/\r?\n/).map((s) => s.trim()).find(Boolean) ?? '').replace(/^["'“”‘’`]+|["'“”‘’`.。]+$/g, '').trim()
  if (!line || CJK.test(line) || !/[a-z]/i.test(line) || line.length > 160) return ''
  return line
}

async function llmTranslate(q: string): Promise<string> {
  let settings: ApiSettings | null = null
  try {
    settings = await window.desktop.getApiSettings()
  } catch (error) {
    uiFail('sfxClap', '读不到 API 配置', error)
    return ''
  }
  const pick = pickModel(settings, { prefer: preferredFor('chat') })
  if (!pick) return ''
  const timeout = new Promise<null>((resolve) => window.setTimeout(() => resolve(null), TRANSLATE_TIMEOUT_MS))
  const reply = await Promise.race([
    window.desktop.agentChat({
      providerId: pick.providerId,
      modelId: pick.modelId,
      messages: [
        { role: 'system', content: TRANSLATE_SYS },
        { role: 'user', content: q }
      ],
      thinking: false
    }),
    timeout
  ]).catch((error: unknown) => {
    uiWarn('sfxClap', '翻译查询失败，改用词表', { q, message: error instanceof Error ? error.message : String(error) })
    return null
  })
  if (!reply) return ''
  if (!reply.ok) {
    uiWarn('sfxClap', '翻译查询失败，改用词表', { q, message: reply.message })
    return ''
  }
  return cleanTranslation(reply.content ?? '')
}

/** 查询变成 CLAP 认的英文：没有中日韩字符原样用；有的先查缓存，再问对话模型，最后按词表兜底 */
export function toClapQuery(query: string): Promise<ClapQuery> {
  const q = query.trim()
  if (!q) return Promise.resolve({ en: '', via: 'none' })
  if (!CJK.test(q)) return Promise.resolve({ en: q, via: 'none' })
  const cached = readQueryCache()[q]
  if (cached) return Promise.resolve({ en: cached, via: 'llm' })
  const running = queryInflight.get(q)
  if (running) return running
  const job = (async (): Promise<ClapQuery> => {
    const en = await llmTranslate(q)
    if (en) {
      writeQueryCache(q, en)
      return { en, via: 'llm' }
    }
    const dict = dictQuery(q)
    return dict ? { en: dict, via: 'dict' } : { en: '', via: 'none' }
  })().finally(() => {
    queryInflight.delete(q)
  })
  queryInflight.set(q, job)
  return job
}

// ── 按声音排序 ───────────────────────────────────────────────────────

export type ClapCandidate = { path: string; name: string; description: string }
export type ClapRank = {
  ok: boolean
  message?: string
  /** 降序；score = cos + 文字命中加分。没走 CLAP（en 为空）时 cos = 0、只有文字命中的 */
  hits: Array<{ path: string; score: number; cos: number }>
  notIndexed: number
  /** 实际拿去比的英文（空 = 只按文字） */
  en: string
  /** 英文是怎么来的：llm = 对话模型翻的，dict = 词表兜底，none = 原本就是英文 / 翻不出 */
  via: ClapQuery['via']
}

const TEXT_BONUS = 0.15

/**
 * 按声音给这些文件排序：score = CLAP 余弦 + 名称或描述含查询任一词加 0.15。
 * 没建索引的不出现在 hits 里（个数在 notIndexed）。CLAP 出错时 ok:false，调用方退回文字匹配。
 */
export async function rankByClap(query: string, files: ClapCandidate[], topK = files.length): Promise<ClapRank> {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const bonusOf = (file: ClapCandidate): number => {
    const hay = `${file.name} ${file.description}`.toLowerCase()
    return terms.some((term) => hay.includes(term)) ? TEXT_BONUS : 0
  }
  const { en, via } = await toClapQuery(query)
  if (!en) {
    const hits = files.filter((file) => bonusOf(file) > 0).map((file) => ({ path: file.path, score: TEXT_BONUS, cos: 0 }))
    return { ok: true, hits: hits.slice(0, topK), notIndexed: 0, en: '', via }
  }
  const byPath = new Map<string, ClapCandidate>()
  for (const file of files) if (file.path && !byPath.has(file.path.toLowerCase())) byPath.set(file.path.toLowerCase(), file)
  const paths = [...byPath.values()].map((file) => file.path)
  if (!paths.length) return { ok: true, hits: [], notIndexed: 0, en, via }
  let result
  try {
    result = await window.desktop.clapSearch({ query: en, paths, topK: paths.length })
  } catch (error) {
    return { ok: false, message: uiFail('sfxClap', '按声音搜索失败', error), hits: [], notIndexed: paths.length, en, via }
  }
  if (!result.ok) return { ok: false, message: result.message, hits: [], notIndexed: result.notIndexed, en, via }
  const hits = result.hits
    .map((hit) => {
      const file = byPath.get(hit.path.toLowerCase())
      return { path: hit.path, cos: hit.score, score: hit.score + (file ? bonusOf(file) : 0) }
    })
    .sort((a, b) => b.score - a.score)
  return { ok: true, hits: hits.slice(0, topK), notIndexed: result.notIndexed, en, via }
}

// ── 后台自动补索引 + 外部资产按声音归类 ───────────────────────────────

const AUTO_DELAY_MS = 3000
let autoRunning = false
let autoAgain = false
let lastIndexed = { total: 0, indexed: 0, at: 0 }

/** 最近一次自动补索引：这批多少个、已有向量的多少个 */
export function clapIndexNow(): { total: number; indexed: number; at: number } {
  return lastIndexed
}

async function autoIndexOnce(): Promise<void> {
  if (!(await refreshClapStatus())) {
    // 没装（或者模型目录换成了空的）：外部资产退回关键词规则
    setExternalClapRoles(new Map())
    return
  }
  const [free, external] = await Promise.all([ensureChannelFiles('free'), ensureChannelFiles('external')])
  const custom = useSfx
    .getState()
    .items.map((item) => item.path)
    .filter(Boolean)
  const seen = new Set<string>()
  const paths: string[] = []
  for (const path of [...free.map((file) => file.path), ...external.map((file) => file.path), ...custom]) {
    const key = path.toLowerCase()
    if (!path || seen.has(key)) continue
    seen.add(key)
    paths.push(path)
  }
  if (!paths.length) return
  const indexed = await window.desktop.clapIndex(paths)
  lastIndexed = { total: paths.length, indexed: indexed.indexed, at: Date.now() }
  if (!indexed.ok) uiWarn('sfxClap', '自动补 CLAP 索引失败', { message: indexed.message })
  else if (indexed.failed.length) uiWarn('sfxClap', '有音效建不了 CLAP 索引', { 个数: indexed.failed.length, 例: indexed.failed.slice(0, 3) })
  const extPaths = external.map((file) => file.path)
  if (extPaths.length) {
    const classified = await window.desktop.clapClassify(extPaths)
    if (classified.ok) setExternalClapRoles(new Map(classified.results.map((item) => [item.path, item.ranked])))
  } else {
    setExternalClapRoles(new Map())
  }
  await refreshClapStatus()
}

async function autoIndexLoop(): Promise<void> {
  if (autoRunning) {
    autoAgain = true
    return
  }
  autoRunning = true
  try {
    do {
      autoAgain = false
      await autoIndexOnce().catch((error: unknown) => uiFail('sfxClap', '自动补 CLAP 索引出错', error))
    } while (autoAgain)
  } finally {
    autoRunning = false
  }
}

/**
 * App 启动时调一次：CLAP 装好时，把无版权音效、外部资产音效和「AI 生成 / 音色音效」文件补进索引（后台，不挡界面），
 * 再给外部资产按声音归类。渠道清单重读（外部资产页重读、改标签）、自定义音效变了、模型装好 / 换目录，都防抖 3 秒再补。
 */
export function installClapAutoIndex(): () => void {
  let timer = 0
  const schedule = (): void => {
    window.clearTimeout(timer)
    timer = window.setTimeout(() => void autoIndexLoop(), AUTO_DELAY_MS)
  }
  schedule()
  const offChannel = onSfxChannelChange(schedule)
  const offItems = useSfx.subscribe((state, prev) => {
    if (state.items !== prev.items) schedule()
  })
  const offDownload =
    window.desktop.onAudioModelsDownloadProgress?.((progress) => {
      if (progress.which === 'clap' && progress.phase !== 'download') schedule()
    }) ?? (() => undefined)
  // API 配置里改了模型目录
  const offSettings = window.desktop.onApiSettingsChanged?.(() => schedule()) ?? (() => undefined)
  return () => {
    window.clearTimeout(timer)
    offChannel()
    offItems()
    offDownload()
    offSettings()
  }
}

// 自检钩子（只在自动化控制下挂，约定同 perfProbe.ts 的 __kbPreview）
if (typeof navigator !== 'undefined' && navigator.webdriver) {
  ; (window as unknown as Record<string, unknown>).__kbSfxClap = {
    status: () => status,
    refresh: () => refreshClapStatus(),
    toClapQuery,
    rankByClap,
    externalRoleDebug,
    indexNow: () => lastIndexed,
    autoIndex: () => autoIndexLoop()
  }
}
