/**
 * 对话窗口的「导出」：把一次 AI 剪辑会话整理成一份**剪辑记录**（Markdown），拿去反馈剪辑效果用。
 *
 * 以前导出的只是聊天文字 + 每个工具一行摘要，出了问题（素材盖住 MG、某一步做错）看不出 AI 当时传了什么、工具回了什么。
 * 现在每一步都写全：
 * 1. 概览：工程画幅 / 帧率、用的模型和技能、轮数、工具次数和失败数、用时、token、导出的成片；
 * 2. 问题与提醒：失败的工具、工具返回里的提醒 / 问题、时间线上同一时刻叠在一起的画面（谁压在谁上面）；
 * 3. 操作记录：完整入参、剪辑工具结果、耗时、成败、抓帧数和实际工程改动；只读长结果留摘要；
 * 4. 最终时间线：每条轨（上层在前）上的每个片段：时间、素材、效果和关键参数；
 * 5. 用到的素材：类型、时长、路径、是不是 AI 生成的。
 *
 * 纯函数：只读传进来的会话和工程，不碰 store / window（方便单测和在自检台里跑）。
 */
import { clipEndFrame, getTimeline, type Asset, type Clip, type Project, type Timeline } from '@kb/project-schema'
import { formatDuration, formatTokens, runStatsLine } from './agentRunStats'
import type { AgentChat, AgentMessage } from '../store/agentStore'

export type ChatReportOptions = {
  /** 软件版本 */
  appVersion?: string
  /** 技能 slug → 名字 */
  skillName?: (slug: string) => string | undefined
  /** 当前选中的技能（slug） */
  selectedSkill?: string
  /** 当前对话模型（厂商 / 模型） */
  model?: string
  /** 导出时间（测试用） */
  now?: Date
}

/** 只读查询的结果可能含整部转写或长目录，保留重点。剪辑写操作保留全部文本结果。 */
const READ_RESULT_MAX = 3000
const isReadOnly = (name: string | undefined): boolean => Boolean(name && (READ_ONLY.has(name) || READ_PREFIX.test(name)))
/** 结果里这些字段是给模型看的大块数据（转写全文、时间线快照、帧图），记录里只说有没有 */
const BULKY_KEYS = new Set(['transcript', 'words', 'segments', '转写', '全文', 'timeline', '时间线', 'clips', 'images', 'frames', 'snapshot', '参数', 'catalog'])
/** 这些工具只读、不改工程 */
const READ_ONLY = new Set([
  'read_timeline',
  'list_assets',
  'load_skill',
  'search_skills',
  'search_tools',
  'describe_capabilities',
  'check_environment',
  'get_transcript',
  'capture_preview',
  'review_video',
  'independent_review',
  'inspect_assets',
  'describe_effect',
  'describe_clip_timing',
  'mg_reference',
  'preview_mg_scene',
  'list_sfx',
  'list_music',
  'web_search',
  'search_web_media',
  'find_footage',
  'listen_audio',
  'update_plan',
  'blender_singer_status',
  'icecube_status'
])

/** 只读工具的名字前缀（和 agentLoopPolicy 的 READ_ONLY_TOOL 同一个口径） */
const READ_PREFIX = /^(read_|get_|list_|search_|describe_|check_|inspect_|preview_|plan_|learn_|research_)/

const fence = (body: string, lang = ''): string => {
  // 内容里有 ``` 就换成更长的围栏，免得把 Markdown 截断
  let length = 3
  for (const match of body.matchAll(/`+/g)) length = Math.max(length, match[0].length + 1)
  const ticks = '`'.repeat(length)
  return `${ticks}${lang}\n${body}\n${ticks}`
}
const cut = (s: string, max: number): string => (s.length > max ? `${s.slice(0, max)}\n…（后面还有 ${s.length - max} 字，没写进来）` : s)
const sec = (frames: number, fps: number): string => (frames / fps).toFixed(2)
const oneLine = (s: string, max = 120): string => {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > max ? `${t.slice(0, max)}…` : t
}
const parseJson = (s: string | undefined): unknown => {
  if (!s) return undefined
  try {
    return JSON.parse(s)
  } catch {
    return undefined
  }
}
const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v)

/** 工具入参：格式化成好读的 JSON；不是合法 JSON（模型写坏了）就原样贴出来 */
function argsBlock(raw: string | undefined): string {
  if (!raw || !raw.trim()) return '（无参数）'
  const parsed = parseJson(raw)
  if (parsed === undefined) return `${fence(raw)}\n（这段参数不是合法 JSON）`
  if (isObj(parsed) && !Object.keys(parsed).length) return '（无参数）'
  return fence(JSON.stringify(parsed, null, 2), 'json')
}

/** 工具结果：message 单独一行，其余字段去掉大块数据后贴出来 */
function resultBlock(content: string, compact = true): { message: string; body: string; notes: string[] } {
  const parsed = parseJson(content)
  if (!isObj(parsed)) return { message: '', body: content.trim() ? fence(compact ? cut(content.trim(), READ_RESULT_MAX) : content.trim()) : '', notes: [] }
  const message = typeof parsed.message === 'string' ? parsed.message : ''
  const slim: Record<string, unknown> = {}
  const omitted: string[] = []
  for (const [k, v] of Object.entries(parsed)) {
    if (k === 'message' || k === 'ok' || v === undefined) continue
    if (compact && BULKY_KEYS.has(k) && JSON.stringify(v).length > 400) {
      omitted.push(k)
      continue
    }
    slim[k] = v
  }
  const notes: string[] = []
  for (const key of ['提醒', '问题', '警告', 'warnings', 'notes', '注意']) {
    const v = parsed[key]
    if (Array.isArray(v)) notes.push(...v.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))))
    else if (typeof v === 'string' && v.trim()) notes.push(v)
  }
  const text = Object.keys(slim).length ? JSON.stringify(slim, null, 2) : ''
  const body = [text ? fence(compact ? cut(text, READ_RESULT_MAX) : text, 'json') : '', omitted.length ? `（结果里还有 ${omitted.join('、')}，是给模型看的大块数据，没写进来）` : '']
    .filter(Boolean)
    .join('\n')
  return { message, body, notes }
}

// ── 时间线 ─────────────────────────────────────────────────────────────

const isCaptionAsset = (a: Asset | undefined): boolean => Boolean(a && (a.kind === 'subtitle' || a.path.startsWith('kb-caption:')))
const isPicture = (a: Asset | undefined): boolean => Boolean(a && (a.kind === 'video' || a.kind === 'image' || a.kind === 'compound'))

/** 效果 / 动效 / 贴纸片段上的关键参数：长串（编排时间串）截短，图片路径只留文件名 */
function paramsBrief(params: Record<string, unknown> | undefined): string {
  if (!params) return ''
  const out: string[] = []
  for (const [k, v] of Object.entries(params)) {
    if (v === '' || v === undefined || k.startsWith('__')) continue
    let s = typeof v === 'string' ? v : JSON.stringify(v)
    if (/^[a-z]:[\\/]|^kb-|\.(png|jpe?g|webp|mp4|mov|webm)$/i.test(s)) s = s.split(/[\\/]/).pop() ?? s
    out.push(`${k}=${oneLine(s, k === 'beats' || k === 'moods' || k === 'looks' ? 400 : 60)}`)
  }
  return out.join('；')
}

function clipLine(c: Clip, a: Asset | undefined, fps: number): string {
  const range = `${sec(c.startFrame, fps)}–${sec(clipEndFrame(c), fps)}s`
  const kind = a?.kind ?? '?'
  const name = a?.name ?? c.assetId
  const payload = c.effect ?? c.motion ?? c.sticker ?? c.subtitle
  const parts = [`${range} ${kind}「${isCaptionAsset(a) ? name.replace(/\s+/g, ' ') : oneLine(name, 60)}」 [${c.id}]`]
  if (payload?.id) parts.push(`id=${payload.id}`)
  if (c.hidden) parts.push('隐藏')
  if (c.opacity !== undefined && c.opacity < 1) parts.push(`不透明度 ${c.opacity}`)
  if (c.hasAudio && c.volume !== 1) parts.push(`音量 ${c.volume}`)
  if (c.hasVideo || c.hasAudio) parts.push(`源入点 ${sec(c.inFrame, fps)}s`)
  if (a?.alpha) parts.push('透明')
  const p = paramsBrief(payload?.params as Record<string, unknown> | undefined)
  return `- ${parts.join(' · ')}${p ? `\n  - 参数：${p}` : ''}`
}

/** 同一时刻叠在一起的画面（不同轨）：上层会不会盖住下层，是最常见的「素材挡住 MG / 挡住人」 */
function overlaps(tl: Timeline, assets: Map<string, Asset>, fps: number): string[] {
  const order = new Map(tl.tracks.map((t, i) => [t.id, i]))
  const pics = tl.clips.filter((c) => !c.hidden && isPicture(assets.get(c.assetId)))
  if (!pics.length) return []
  // 最底下那条画面轨当主画面（口播），不算「叠」
  const bottom = Math.max(...pics.map((c) => order.get(c.trackId) ?? 0))
  const upper = pics.filter((c) => (order.get(c.trackId) ?? 0) !== bottom)
  const out: string[] = []
  for (let i = 0; i < upper.length; i += 1) {
    for (let j = i + 1; j < upper.length; j += 1) {
      const x = upper[i] as Clip
      const y = upper[j] as Clip
      if (x.trackId === y.trackId) continue
      const s = Math.max(x.startFrame, y.startFrame)
      const e = Math.min(clipEndFrame(x), clipEndFrame(y))
      if (e - s < fps * 0.2) continue
      const [top, low] = (order.get(x.trackId) ?? 0) < (order.get(y.trackId) ?? 0) ? [x, y] : [y, x]
      const nt = assets.get(top.assetId)?.name ?? top.assetId
      const nl = assets.get(low.assetId)?.name ?? low.assetId
      out.push(`${sec(s, fps)}–${sec(e, fps)}s：「${oneLine(nt, 40)}」压在「${oneLine(nl, 40)}」上面`)
      if (out.length >= 30) return out
    }
  }
  return out
}

function timelineSection(project: Project, tl: Timeline): string[] {
  const fps = Math.max(1, project.fps)
  const assets = new Map(project.assets.map((a) => [a.id, a]))
  const end = tl.clips.reduce((m, c) => Math.max(m, clipEndFrame(c)), 0)
  const lines = [`### 时间线「${tl.name}」（${sec(end, fps)} 秒，${tl.tracks.length} 条轨，${tl.clips.length} 个片段）`, '', '轨道从上到下（上面的轨压在下面的轨上）：', '']
  for (const track of tl.tracks) {
    const clips = tl.clips.filter((c) => c.trackId === track.id).sort((a, b) => a.startFrame - b.startFrame)
    const flags = [track.muted ? '静音' : '', track.solo ? '独奏' : '', track.locked ? '锁定' : ''].filter(Boolean).join('、')
    lines.push(`#### ${track.name}（${track.kind}${flags ? `，${flags}` : ''}，${clips.length} 个片段）`)
    for (const c of clips) lines.push(clipLine(c, assets.get(c.assetId), fps))
    lines.push('')
  }
  return lines
}

function assetsSection(project: Project, tls: Timeline[]): string[] {
  const used = new Set(tls.flatMap((t) => t.clips.map((c) => c.assetId)))
  const list = project.assets.filter((a) => used.has(a.id) && !isCaptionAsset(a) && a.kind !== 'effect' && a.kind !== 'motion')
  if (!list.length) return ['（时间线上没有素材）', '']
  const lines = ['| 素材 | 类型 | 时长 | 来源 | 路径 |', '|---|---|---|---|---|']
  for (const a of list) {
    const origin = a.mgScene ? `MG 场景「${a.mgScene.name ?? a.mgScene.id}」v${a.mgScene.version}` : a.synthesized ? `合成（${String(a.synthesized)}）` : ''
    const dur = a.durationSec ? `${a.durationSec.toFixed(1)}s` : ''
    lines.push(`| ${oneLine(a.name, 40).replace(/\|/g, '/')} | ${a.kind}${a.alpha ? '（透明）' : ''} | ${dur} | ${origin} | ${a.path.startsWith('kb-') ? a.path.split(':')[0] : a.path.replace(/\|/g, '/')} |`)
  }
  lines.push('')
  return lines
}

// ── 会话 ───────────────────────────────────────────────────────────────

type Turn = { user: AgentMessage | null; items: AgentMessage[] }

function turnsOf(messages: AgentMessage[]): Turn[] {
  const out: Turn[] = []
  let cur: Turn = { user: null, items: [] }
  for (const m of messages) {
    if (m.role === 'user') {
      if (cur.user || cur.items.length) out.push(cur)
      cur = { user: m, items: [] }
    } else cur.items.push(m)
  }
  if (cur.user || cur.items.length) out.push(cur)
  return out
}

const time = (iso: string): string => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString()
}

export function buildChatReport(chat: AgentChat, project: Project, options: ChatReportOptions = {}): string {
  const now = options.now ?? new Date()
  const fps = Math.max(1, project.fps)
  const tools = chat.messages.filter((m) => m.role === 'tool')
  const failed = tools.filter((m) => m.toolOk === false)
  const edits = tools.filter((m) => m.toolEdits?.length || (m.toolEdits === undefined && m.toolOk !== false && m.toolName && !isReadOnly(m.toolName)))
  const stats = chat.messages.filter((m) => m.runStats).map((m) => m.runStats as NonNullable<AgentMessage['runStats']>)
  const totalMs = stats.reduce((s, x) => s + x.ms, 0)
  const tokIn = stats.reduce((s, x) => s + x.inputTokens, 0)
  const tokOut = stats.reduce((s, x) => s + x.outputTokens, 0)
  const models = [...new Set(stats.map((x) => x.model).filter((x): x is string => Boolean(x)))]
  if (!models.length && options.model) models.push(`${options.model}（导出时选的模型，老记录没存每轮用的是哪个）`)
  const skills = new Set<string>()
  for (const m of tools) {
    if (m.toolName !== 'load_skill') continue
    const a = parseJson(m.toolArgs)
    const slug = isObj(a) ? String(a.slug ?? a.name ?? a.skill ?? '') : ''
    if (slug) skills.add(slug)
  }
  for (const x of stats) if (x.skill) skills.add(x.skill)
  if (options.selectedSkill) skills.add(options.selectedSkill)
  const skillText = [...skills].map((s) => options.skillName?.(s) ?? s).join('、') || '（没用技能）'
  const exports = tools
    .filter((m) => m.toolName === 'export_video' && m.toolOk !== false)
    .flatMap((m) => {
      const r = parseJson(m.content)
      if (!isObj(r)) return []
      const files = Array.isArray(r.outputs) ? r.outputs.filter((x): x is string => typeof x === 'string') : []
      return files.length ? files : [String(r.path ?? r.输出 ?? r.outputPath ?? r.message ?? '')]
    })
    .filter(Boolean)
  const tl = getTimeline(project)
  const toolCount = new Map<string, number>()
  for (const m of tools) toolCount.set(m.toolName ?? '?', (toolCount.get(m.toolName ?? '?') ?? 0) + 1)

  const lines: string[] = [
    `# 剪辑记录：${chat.title || '对话'}`,
    '',
    `> 导出时间 ${now.toLocaleString()}${options.appVersion ? ` · 剪辑高手9527 ${options.appVersion}` : ''} · 会话 ${chat.id}`,
    '> 按轮次记录 AI 工具的参数、结果和实际工程变化。时间线与素材清单反映导出报告时的工程状态。旧会话只包含当时保存的记录。',
    '',
    '## 一、概览',
    '',
    `- 工程：${project.name || '未命名'} · ${project.width}×${project.height}（${ratioOf(project.width, project.height)}）· ${project.fps} fps · ${project.timelines.length} 条时间线 · 当前「${tl.name}」`,
    `- 模式：${chat.mode === 'learn' ? '学习复刻' : '剪辑'}${chat.genre ? ` · 题材 ${chat.genre}` : ''}`,
    `- 对话模型：${models.join('、') || '（没记录）'}`,
    `- 技能：${skillText}`,
    `- ${turnsOf(chat.messages).filter((t) => t.user).length} 轮对话 · 调用工具 ${tools.length} 次（改动工程 ${edits.length} 次，失败 ${failed.length} 次）${totalMs ? ` · 用时 ${formatDuration(totalMs)}` : ''}${tokIn + tokOut ? ` · token 输入 ${formatTokens(tokIn)} / 输出 ${formatTokens(tokOut)}` : ''}`,
    `- 工具用了哪些：${[...toolCount.entries()].sort((a, b) => b[1] - a[1]).map(([n, k]) => `${n}×${k}`).join('、') || '（没有）'}`,
    ...(exports.length ? [`- 导出的成片：${exports.map((x) => oneLine(x, 200)).join('；')}`] : []),
    ''
  ]

  // 二、问题与提醒
  // 同一条提醒（同一个工具、同样的话）只列一次，后面标调了几次都报：dryRun + 落地 + 重做常常是一模一样的几条
  const seen = new Map<string, { line: string; times: string[] }>()
  const note = (key: string, line: string, at = ''): void => {
    const hit = seen.get(key)
    if (hit) hit.times.push(at)
    else seen.set(key, { line, times: [at] })
  }
  for (const m of failed) {
    const why = oneLine(m.toolBrief || resultBlock(m.content).message || m.content, 300)
    note(`x\u0000${m.toolName}\u0000${why}`, `- ❌ ${m.toolName}：${why}`, time(m.createdAt))
  }
  for (const m of tools) {
    if (m.toolOk === false) continue
    const { notes } = resultBlock(m.content)
    for (const n of notes.slice(0, 8)) note(`w\u0000${m.toolName}\u0000${n}`, `- ⚠ ${m.toolName}：${oneLine(n, 300)}`)
  }
  for (const m of chat.messages) if (m.role === 'system' && m.noteKind === 'error') note(`s\u0000${m.content}`, `- ❌ ${oneLine(m.content, 300)}`)
  const problems = [...seen.values()].map(({ line, times }) => {
    const at = times.filter(Boolean)
    const when = at.length ? `（${at.join('、')}）` : ''
    return times.length > 1 ? `${line}（${times.length} 次${when ? `：${at.join('、')}` : ''}）` : `${line}${when}`
  })
  const ov = overlaps(tl, new Map(project.assets.map((a) => [a.id, a])), fps)
  lines.push('## 二、问题与提醒（反馈先看这里）', '')
  if (problems.length) lines.push('### 工具报的', '', ...problems.slice(0, 80), '')
  if (ov.length) lines.push('### 时间线上叠在一起的画面（上层会不会盖住下层，看一下是不是想要的）', '', ...ov.map((x) => `- ${x}`), '')
  if (!problems.length && !ov.length) lines.push('（没有工具失败，也没有提醒）', '')

  // 三、操作记录
  lines.push('## 三、操作记录', '')
  let step = 0
  turnsOf(chat.messages).forEach((turn, ti) => {
    if (turn.user) {
      lines.push(`### 第 ${ti + 1} 轮 · ${time(turn.user.createdAt)}${turn.user.origin === 'workflow' ? '（一键任务）' : ''}`, '', '**你说：**', '', turn.user.content.trim() || '（继续）', '')
    } else lines.push(`### 第 ${ti + 1} 轮（接着上一轮）`, '')
    for (const m of turn.items) {
      if (m.role === 'assistant') {
        if (m.content.trim()) lines.push('**AI：**', '', m.content.trim(), '')
        if (m.runStats) lines.push(`> ${runStatsLine(m.runStats)}${m.runStats.model ? ` · 模型 ${m.runStats.model}` : ''}`, '')
      } else if (m.role === 'tool') {
        step += 1
        const ok = m.toolOk === false ? '❌' : '✅'
        const { message, body } = resultBlock(m.content, isReadOnly(m.toolName))
        lines.push(`#### ${step}. ${ok} ${m.toolName ?? '工具'}${typeof m.toolMs === 'number' ? `（${m.toolMs >= 1000 ? `${(m.toolMs / 1000).toFixed(1)} 秒` : `${m.toolMs} ms`}）` : ''} · ${time(m.createdAt)}`, '')
        lines.push('参数：', '', argsBlock(m.toolArgs), '')
        if (message || m.toolBrief) lines.push(`结果：${message || m.toolBrief}`, '')
        if (body) lines.push(body, '')
        if (m.toolImages) lines.push(`抓帧 ${m.toolImages} 张`, '')
        if (m.toolEdits?.length) lines.push('工程变化', '', ...m.toolEdits.map((edit) => `- ${edit}`), '')
      } else if (m.role === 'system') {
        if (m.noteKind === 'continue') lines.push(`> 轮数用完（${m.content} 轮），点了「继续」`, '')
        else if (m.noteKind) lines.push(`> ${m.noteKind === 'error' ? '⚠ ' : ''}${oneLine(m.content, 400)}${m.images?.length ? `（${m.images.length} 张图）` : ''}`, '')
      }
    }
  })

  // 四、最终时间线
  lines.push('## 四、最终时间线（导出时的样子）', '')
  const others = project.timelines.filter((t) => t.id !== tl.id && t.clips.length)
  lines.push(...timelineSection(project, tl))
  for (const t of others) lines.push(...timelineSection(project, t))

  // 五、素材
  lines.push('## 五、时间线上用到的素材', '', ...assetsSection(project, [tl, ...others]))
  return lines.join('\n')
}

function ratioOf(w: number, h: number): string {
  const g = (a: number, b: number): number => (b ? g(b, a % b) : a)
  const k = g(w, h) || 1
  const rw = w / k
  const rh = h / k
  const known: Record<string, string> = { '16:9': '16:9 横屏', '9:16': '9:16 竖屏', '1:1': '1:1 方形', '3:4': '3:4', '4:3': '4:3', '4:5': '4:5' }
  return known[`${rw}:${rh}`] ?? `${(w / h).toFixed(3)}:1`
}
