/**
 * find_footage：一次给一段 / 一整片的画面需求，批量找素材、挑好每条用哪一段。
 *
 * ## 为什么要它
 *
 * 以前是一句一搜：search_web_media → 看联系表想一轮 → inspect_web_video → 再想一轮 → fetch_web_media。
 * 2026-10-13 罗斯福第二次运行 82 分钟里，模型 42 分钟（23 次搜索后各想一轮、11 次想超时被截停），
 * 下载 30 分钟；第一次运行 14 段素材里 11 段没看时间轴就凭标题猜了区间。
 *
 * 这里把「想检索词 → 搜 → 看这条视频讲什么 → 挑哪几秒」在一次调用里做完：
 * - 每条需求的检索词 = 模型给的（人物 / 事件 / 地点的英文名）+ 联想词库补的（金融 → 交易所大厅、华尔街、美联储…），
 *   几条检索词并行搜、按视频合并（shared/footageLexicon.ts、main/webMedia.searchWebMedia）；
 * - 排在前面的 YouTube 候选读字幕 / 章节 / 回看热度，算出建议区间、切好那几秒的预览帧（main/youtubeProbe.ts）；
 * - 跨需求去重：同一条视频的同一段不给两句话用；
 * - 返回每条需求的前几个候选 + 一张「需求 × 候选」联系表 + 现成的 fetch_web_media items，下一轮一次下完。
 *
 * 不在这里下载、不碰时间线（fetch:true 时才顺手交给 fetch_web_media）。依赖都从 webMediaTools 传进来，不反向 import。
 */
import type { AgentImagePart } from '../../../shared/agentChat'
import { describeExpansion, expandFootageQuery } from '../../../shared/footageLexicon'
import { WEB_MEDIA_SOURCES, type WebFootageSection, type WebMediaCandidate, type WebMediaSearchRequest, type WebMediaSearchResult, type WebMediaSource } from '../../../shared/webMedia'
import type { AgentToolResult } from './agentTools'

type Raw = Record<string, unknown>

export type FootageNeed = {
  /** 第几条（从 1 数） */
  index: number
  text: string
  /** 落轨用的口播原话（不给就用 text） */
  quote?: string
  queries: string[]
  /** 强关键词：人名、事件名（字幕里找它们；年份不算强词，主进程会滤掉） */
  keywords: string[]
  kind: 'video' | 'image'
}

export type FinderDeps = {
  search: (req: WebMediaSearchRequest) => Promise<WebMediaSearchResult>
  remember: (list: WebMediaCandidate[]) => void
  seesImages: () => Promise<boolean>
  setStatus: (text: string) => void
  signal?: AbortSignal
  /** fetch:true 时把挑好的交给 fetch_web_media */
  fetch: (args: Raw) => Promise<AgentToolResult>
  /** 需求没写 kind 时找什么（默认 video；Vox2 图文片的会话传 image，见 reelSession.ts） */
  defaultKind?: 'video' | 'image'
  /** 预留的视频策略门：第五版起 Vox2 默认放行，只有未来的显式禁用设置才会传它 */
  blockVideo?: { message: string; 怎么办: string }
}

export type FootagePick = { candidate: WebMediaCandidate; section?: WebFootageSection; score: number }

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined
const cut = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max - 1)}…` : text)
const clock = (sec: number): string => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`

function list(value: unknown): string[] {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[,，、;；\n]+/) : []
  return [...new Set(raw.map((item) => String(item ?? '').trim()).filter(Boolean))]
}

/** 工具参数 → 需求清单（最多 12 条；字符串数组也认，每条一句话）。没写 kind 的按 defaultKind */
export function parseNeeds(args: Raw, defaultKind: 'video' | 'image' = 'video'): FootageNeed[] {
  const raw = Array.isArray(args.needs) ? args.needs : Array.isArray(args.items) ? args.items : []
  const out: FootageNeed[] = []
  for (const entry of raw) {
    const record: Raw = typeof entry === 'string' ? { text: entry } : entry && typeof entry === 'object' ? (entry as Raw) : {}
    const text = str(record.text ?? record.need ?? record.line ?? record.quote)
    const queries = list(record.queries ?? record.query)
    if (!text && !queries.length) continue
    out.push({
      index: out.length + 1,
      text: text || (queries[0] ?? ''),
      ...(str(record.quote) ? { quote: str(record.quote) } : {}),
      queries: queries.slice(0, 5),
      keywords: list(record.keywords ?? record.strongKeywords).slice(0, 8),
      kind: record.kind === 'image' ? 'image' : record.kind === 'video' ? 'video' : defaultKind
    })
    if (out.length >= 12) break
  }
  return out
}

/**
 * 一条需求实际要搜的检索词，去重后最多 5 条：
 * - core：本题的 —— 相关度按它们算、字幕里找它们的词。模型写了就是模型写的；
 *   模型一条没写时拿联想的前两条，但跳过旁支（说黑洞不拿星系当本题，说口红不拿粉底当本题，见 FootageExpansion.sideQueries），
 *   再没有就拿原话；
 * - associated：联想词库补的 —— 一样去搜，多拿同题材的画面，但只当补充（见 main/webMedia.searchWebMedia）。
 */
export function needQueries(need: FootageNeed): {
  queries: string[]
  core: string[]
  associated: string[]
  /** associated 每条的中文说法（B 站用；不是联想出来的那条为空串） */
  associatedZh: string[]
  expansion: ReturnType<typeof expandFootageQuery>
} {
  const expansion = expandFootageQuery([need.text, ...need.keywords, ...need.queries].join(' '), { max: 4 })
  const zhOf = new Map(expansion.queries.map((query, index) => [query.toLowerCase(), expansion.zhQueries[index] ?? '']))
  const seen = new Set<string>()
  const queries: string[] = []
  for (const query of [...need.queries, ...expansion.queries]) {
    const key = query.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    queries.push(query)
    if (queries.length >= 5) break
  }
  if (!queries.length && need.text) queries.push(cut(need.text, 40))
  let core: string[]
  if (need.queries.length) core = queries.slice(0, Math.min(queries.length, new Set(need.queries.map((q) => q.toLowerCase())).size))
  else {
    const side = new Set(expansion.sideQueries.map((query) => query.toLowerCase()))
    const main = queries.filter((query) => !side.has(query.toLowerCase()))
    core = (main.length ? main : queries).slice(0, 2)
  }
  const coreKeys = new Set(core.map((query) => query.toLowerCase()))
  const associated = queries.filter((query) => !coreKeys.has(query.toLowerCase()))
  return {
    queries: [...core, ...associated],
    core,
    associated,
    associatedZh: associated.map((query) => zhOf.get(query.toLowerCase()) ?? ''),
    expansion
  }
}

const videoIdOf = (item: WebMediaCandidate): string => item.id

/** 同一段素材的重复上传（标题一样、视频号不同）：一条需求里只留一条 */
const titleKey = (item: WebMediaCandidate): string =>
  item.title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .slice(0, 48)

/**
 * 给一条需求挑候选：**对不对题为主**（相关度按本题检索词算，专名双份），再看出处（选材分）、被几条本题检索词搜到、
 * 建议区间的把握（字幕 / 章节命中 > 热度 > 猜的）。
 *
 * 区间分只占一小块：2026-10-13 实测，满篇口播的讲解视频字幕句句都说到 bank holiday，区间分很高，
 * 画面却是卡通配图；没有字幕的原始新闻片区间分低，画面才是要的。区间分用来在一条视频里挑哪几秒，不该决定挑哪条视频。
 * 已经给前面的需求用过的同一段（同一条视频、起点差不到 6 秒）跳过，换它的下一段。
 */
export function pickForNeed(candidates: WebMediaCandidate[], used: Map<string, number[]>, perNeed: number, core: string[] = []): FootagePick[] {
  const picks: FootagePick[] = []
  const coreKeys = new Set(core.map((query) => query.toLowerCase()))
  const scored = candidates.map((candidate) => {
    const sections = candidate.sections ?? []
    const free = sections.find((section) => !(used.get(videoIdOf(candidate)) ?? []).some((from) => Math.abs(from - section.fromSec) < 6))
    // 长片子里猜的那一段多半不对；两三分钟的单条新闻片，猜哪一段都还是这件事
    const guess = Boolean(free?.reasons.some((reason) => reason.includes('猜的'))) && (candidate.durationSec ?? 0) > 300
    const matched = candidate.matchedQueries ?? []
    const coreHits = coreKeys.size ? matched.filter((query) => coreKeys.has(query.toLowerCase())).length : Math.max(1, matched.length)
    const score =
      (candidate.relevance?.score ?? 0.5) * 6 +
      // 出处打六折：可信档案馆 +3 原样算的话，「1930s 英国办公室职员」会压过标题就是「New Deal - WPA」的那条
      (candidate.quality?.score ?? 0) * 0.6 +
      Math.min(3, free?.score ?? 0) * 0.4 +
      Math.min(2, Math.max(0, coreHits - 1)) * 0.4 -
      (guess ? 0.6 : 0) -
      // 这条视频的段落全被前面的需求用掉了
      (sections.length && !free ? 3 : 0) -
      // 探查认出整条是一张静图配音频：当不了 B-roll，排到会动的候选后面（2026-10-13 实测，一小时的「Soft Coffee Jazz」标题全中，排进了手冲咖啡的前三）
      (candidate.probe?.static ? 4 : 0)
    return { candidate, ...(free ? { section: free } : {}), score: Math.round(score * 100) / 100 }
  })
  const titles = new Set<string>()
  for (const item of scored.sort((a, b) => b.score - a.score)) {
    if (picks.length >= perNeed) break
    if (item.candidate.sections?.length && !item.section) continue
    // 没有建议区间的候选（档案馆直链、没读到字幕的）被前面的需求用过就不再给：区间都是默认的那一段，会重复
    if (!item.candidate.sections?.length && used.has(videoIdOf(item.candidate))) continue
    const key = titleKey(item.candidate)
    if (key && titles.has(key)) continue
    if (key) titles.add(key)
    picks.push(item)
  }
  return picks
}

/** 记下这条需求用掉了哪条视频的哪一段（没有区间的整条记上） */
export function markUsed(used: Map<string, number[]>, picks: FootagePick[]): void {
  for (const pick of picks.slice(0, 1)) {
    const key = videoIdOf(pick.candidate)
    used.set(key, [...(used.get(key) ?? []), pick.section ? pick.section.fromSec : -100])
  }
}

// ── 联系表：每行一条需求，格子是候选在建议区间里的画面 ──────────────────

const ROW_H = 132
const LABEL_W = 210
const CELL_W = 330
const GAP = 6
const FONT = '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif'

async function bitmapOf(data: string | undefined, mime = 'image/jpeg'): Promise<ImageBitmap | null> {
  if (!data) return null
  try {
    const binary = atob(data)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
    return await createImageBitmap(new Blob([bytes], { type: mime }))
  } catch {
    return null
  }
}

function fit(ctx: CanvasRenderingContext2D, bitmap: ImageBitmap, x: number, y: number, w: number, h: number): void {
  const scale = Math.min(w / bitmap.width, h / bitmap.height)
  const dw = bitmap.width * scale
  const dh = bitmap.height * scale
  ctx.drawImage(bitmap, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const ch of text.replace(/\s+/g, ' ')) {
    if (ctx.measureText(line + ch).width > maxWidth && line) {
      lines.push(line)
      line = ch.trim() ? ch : ''
      if (lines.length === maxLines) return lines
    } else line += ch
  }
  if (line && lines.length < maxLines) lines.push(line)
  return lines
}

/** 一张图最多 6 行需求；格子编号「需求-候选」（2-1 = 第 2 条需求的第 1 个候选） */
async function findSheet(rows: Array<{ need: FootageNeed; picks: FootagePick[] }>): Promise<AgentImagePart | null> {
  const withAny = rows.filter((row) => row.picks.length)
  if (!withAny.length) return null
  const cols = Math.max(1, ...withAny.map((row) => row.picks.length))
  const canvas = document.createElement('canvas')
  canvas.width = LABEL_W + cols * (CELL_W + GAP) + GAP
  canvas.height = withAny.length * (ROW_H + GAP) + GAP
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#0d0f14'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  for (const [rowIndex, row] of withAny.entries()) {
    const y = GAP + rowIndex * (ROW_H + GAP)
    // 左边：需求编号 + 那句话
    ctx.fillStyle = '#1b1f27'
    ctx.fillRect(GAP, y, LABEL_W - GAP * 2, ROW_H)
    ctx.textBaseline = 'top'
    ctx.font = `800 20px ${FONT}`
    ctx.fillStyle = '#facc15'
    ctx.fillText(`需求 ${row.need.index}`, GAP + 8, y + 8)
    ctx.font = `500 14px ${FONT}`
    ctx.fillStyle = '#e5e7eb'
    wrap(ctx, row.need.text, LABEL_W - GAP * 2 - 16, 4).forEach((line, i) => ctx.fillText(line, GAP + 8, y + 38 + i * 21))
    for (const [col, pick] of row.picks.entries()) {
      const x = LABEL_W + col * (CELL_W + GAP)
      ctx.fillStyle = '#1b1f27'
      ctx.fillRect(x, y, CELL_W, ROW_H)
      const frames = (pick.section?.frames ?? []).slice(0, 2)
      const imgH = ROW_H - 26
      if (frames.length) {
        const w = (CELL_W - GAP) / 2
        for (const [i, frame] of frames.entries()) {
          const bitmap = await bitmapOf(frame.data)
          if (!bitmap) continue
          ctx.fillStyle = '#000000'
          ctx.fillRect(x + i * (w + GAP), y, w, imgH)
          fit(ctx, bitmap, x + i * (w + GAP), y, w, imgH)
          bitmap.close()
          ctx.font = `700 12px ${FONT}`
          const label = clock(frame.t)
          const lw = ctx.measureText(label).width + 8
          ctx.fillStyle = 'rgba(0,0,0,0.75)'
          ctx.fillRect(x + i * (w + GAP), y + imgH - 18, lw, 18)
          ctx.fillStyle = '#facc15'
          ctx.textBaseline = 'middle'
          ctx.fillText(label, x + i * (w + GAP) + 4, y + imgH - 9)
        }
      } else {
        const bitmap = await bitmapOf(pick.candidate.thumbData, pick.candidate.thumbMime || 'image/jpeg')
        if (bitmap) {
          fit(ctx, bitmap, x, y, CELL_W, imgH)
          bitmap.close()
        }
      }
      // 编号（左上）+ 说明条
      const tag = `${row.need.index}-${col + 1}`
      ctx.font = `800 18px ${FONT}`
      const tw = ctx.measureText(tag).width + 14
      ctx.fillStyle = 'rgba(0,0,0,0.8)'
      ctx.fillRect(x, y, tw, 26)
      ctx.fillStyle = '#ffffff'
      ctx.textBaseline = 'middle'
      ctx.fillText(tag, x + 7, y + 13)
      ctx.font = `500 12px ${FONT}`
      ctx.fillStyle = '#d1d5db'
      ctx.textBaseline = 'top'
      const span = pick.section ? `${clock(pick.section.fromSec)}–${clock(pick.section.toSec)} · ` : ''
      ctx.fillText(wrap(ctx, `${span}${pick.candidate.author ?? ''} · ${pick.candidate.title}`, CELL_W - 12, 1)[0] ?? '', x + 6, y + imgH + 6)
    }
  }
  const url = canvas.toDataURL('image/jpeg', 0.8)
  const comma = url.indexOf(',')
  return comma > 0 ? { mime: 'image/jpeg', data: url.slice(comma + 1) } : null
}

// ── 工具本体 ─────────────────────────────────────────────────────────────

export async function findFootageTool(args: Raw, deps: FinderDeps): Promise<AgentToolResult> {
  const rawNeeds = Array.isArray(args.needs) ? args.needs : Array.isArray(args.items) ? args.items : []
  const askedVideo = rawNeeds.some((entry) => Boolean(entry && typeof entry === 'object' && (entry as Raw).kind === 'video'))
  if (deps.blockVideo && askedVideo) {
    return { content: JSON.stringify({ ok: false, ...deps.blockVideo }) }
  }
  const needs = parseNeeds(args, deps.defaultKind ?? 'video')
  if (!needs.length) {
    return {
      content: JSON.stringify({
        ok: false,
        message: '缺少 needs：每条一个画面需求 { text:"这句旁白 / 要什么画面", queries:["英文检索词",…], keywords:["人名 / 事件名"] }'
      })
    }
  }
  const perNeed = Math.round(Math.min(4, Math.max(1, num(args.perNeed) ?? 3)))
  const sources = list(args.sources).filter((item): item is WebMediaSource => (WEB_MEDIA_SOURCES as readonly string[]).includes(item))
  const wantSheet = args.sheet !== false && (await deps.seesImages())
  const started = Date.now()
  const used = new Map<string, number[]>()
  const rows: Array<{ need: FootageNeed; core: string[]; associated: string[]; expansion: string[]; picks: FootagePick[]; message: string }> = []
  let done = 0
  /**
   * 两条需求同时搜（每次搜索里几个检索词、几个源本来就是并行的；再多开会被 YouTube 限速）。
   * 去重要按需求顺序：先把搜索都跑完，再按顺序挑。
   */
  const results: Array<{ need: FootageNeed; core: string[]; associated: string[]; expansion: string[]; result: WebMediaSearchResult | null }> = new Array(needs.length)
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < needs.length) {
      if (deps.signal?.aborted) return
      const position = next
      next += 1
      const need = needs[position] as FootageNeed
      const { core, associated, associatedZh, expansion } = needQueries(need)
      let result: WebMediaSearchResult | null = null
      try {
        result = await deps.search({
          query: core[0] ?? need.text,
          ...(core.length > 1 ? { queries: core.slice(1) } : {}),
          // 联想已经在这里做过了（主进程不用再扩一遍）：联想词单独传，只当补充
          ...(associated.length ? { associated, associatedZh } : {}),
          expand: false,
          kind: need.kind,
          count: 10,
          ...(sources.length ? { sources } : {}),
          withThumbs: wantSheet,
          probe: need.kind === 'video' ? 5 : 0,
          // 字幕里只找模型给的人名 / 事件名（联想画面的词 crowd、building 在哪条解说里都有）
          ...(need.keywords.length ? { keywords: need.keywords, strongKeywords: need.keywords } : {})
        })
      } catch (error) {
        result = { ok: false, message: error instanceof Error ? error.message : String(error), candidates: [], sources: [] }
      }
      results[position] = { need, core, associated, expansion: describeExpansion(expansion, 4), result }
      done += 1
      deps.setStatus(`找素材：${done}/${needs.length} 条画面需求（每条读几条视频的字幕 / 章节，约 20 秒）`)
    }
  }
  deps.setStatus(`找素材：0/${needs.length} 条画面需求`)
  try {
    await Promise.all([worker(), worker()])
  } finally {
    deps.setStatus('')
  }
  if (deps.signal?.aborted) return { content: JSON.stringify({ ok: false, message: '已停止' }) }
  for (const entry of results) {
    if (!entry) continue
    const candidates = entry.result?.candidates ?? []
    deps.remember(candidates)
    const picks = pickForNeed(candidates, used, perNeed, entry.core)
    // 只把每条需求的首选记成「用掉了」：备选可能根本不会用，记上会把后面需求的好段落挡掉
    markUsed(used, picks)
    rows.push({ need: entry.need, core: entry.core, associated: entry.associated, expansion: entry.expansion, picks, message: entry.result?.message ?? '' })
  }
  const fetchItems = rows
    .map((row) => {
      const best = row.picks[0]
      if (!best) return null
      return {
        candidateId: best.candidate.id,
        ...(best.section ? { fromSec: best.section.fromSec, toSec: best.section.toSec } : {}),
        quote: row.need.quote ?? row.need.text
      }
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
  const missing = rows.filter((row) => !row.picks.length)
  const content = {
    ok: fetchItems.length > 0,
    message: `${needs.length} 条画面需求，${rows.length - missing.length} 条找到了候选（${Math.round((Date.now() - started) / 1000)} 秒）`,
    需求: rows.map((row) => ({
      编号: row.need.index,
      需求: cut(row.need.text, 60),
      检索词: row.core,
      ...(row.associated.length ? { 联想补搜: row.associated } : {}),
      ...(row.expansion.length ? { 联想: row.expansion.slice(0, 3) } : {}),
      ...(row.picks.length
        ? {
          候选: row.picks.map((pick, index) => ({
            格子: `${row.need.index}-${index + 1}`,
            candidateId: pick.candidate.id,
            标题: cut(pick.candidate.title, 50),
            ...(pick.candidate.author ? { 频道: cut(pick.candidate.author, 28) } : {}),
            ...(pick.candidate.durationSec ? { 时长秒: Math.round(pick.candidate.durationSec) } : {}),
            ...(pick.section ? { 区间: `${pick.section.fromSec}–${pick.section.toSec}s`, 理由: pick.section.reasons.join('；') } : { 区间: '没有建议区间（先 inspect_web_video 看时间轴）' }),
            ...(pick.section?.quote ? { 字幕: cut(pick.section.quote, 60) } : {}),
            ...(pick.candidate.quality?.notes.length ? { 选材: pick.candidate.quality.notes.slice(0, 2).join('；') } : {}),
            相关度: `${Math.round((pick.candidate.relevance?.score ?? 0) * 100)}%`
          }))
        }
        : { 没找到: cut(row.message || '一条都没搜到', 80) })
    })),
    fetchItems,
    下一步:
      (fetchItems.length
        ? '看联系表（每行一条需求，格子是候选在建议区间里的两帧画面，左上角是「需求-候选」编号）：' +
        '对题的直接把 fetchItems 交给 fetch_web_media（一次最多 10 条，可以按需把某条换成同一行的其它候选：用它的 candidateId 和区间）；' +
        '理由里写着「猜的」或画面不对题的，换那一行的其它候选，或者只给那条需求换 queries 再 find_footage 一次。'
        : '') +
      (missing.length
        ? `需求 ${missing.map((row) => row.need.index).join('、')} 没找到：换检索词（人名 / 事件用英文全名、加年代、换个画面角度），或 sources 换 ["archive","wikimedia"]，或 browse_web_channel 进可信档案频道搜。` +
        '换过还是没有，那一处才 generate_asset 生成（searchedQuery 写那条需求的检索词，whyNotReal="not_found"）。'
        : '')
  }
  if (args.fetch === true && fetchItems.length) {
    const fetched = await deps.fetch({ items: fetchItems.slice(0, 10).map((item) => ({ ...item, present: 'broll' })) })
    return { ...fetched, content: JSON.stringify({ 找素材: content, 下载落轨: safeParse(fetched.content) }) }
  }
  const sheets: AgentImagePart[] = []
  if (wantSheet) {
    for (let i = 0; i < rows.length; i += 6) {
      const sheet = await findSheet(rows.slice(i, i + 6))
      if (sheet) sheets.push(sheet)
    }
  }
  return {
    content: JSON.stringify(content),
    ...(sheets.length
      ? {
        images: sheets,
        visionPrompt:
          '这是批量找到的素材：每行一条画面需求（左边是那句话），格子是候选在建议区间里的两帧画面（黄字是视频里的时刻），左上角是「需求-候选」编号。' +
          '逐行看：画面和那句话对得上的留下；不对题的（讲解员出镜、字幕卡、片头、年代 / 地点不对、现代画面配历史事件）换同一行的其它候选。' +
          '然后一次调 fetch_web_media，把每条需求选中的 candidateId + fromSec / toSec + quote 放进 items。'
      }
      : {})
  }
}

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}
