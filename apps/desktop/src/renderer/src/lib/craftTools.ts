/**
 * 口播精剪的两件确定性工具（规则来自 chengfeng-videocut 的语义删除 / 字幕校对方法，代码自写）：
 *
 * - `find_retakes`：按**播放顺序**（剪过之后的时间线）找口误重说——整句重录、句内重复、残句连缀、分叉重说、
 *   英文卡壳、连串语气词，标低 / 高风险，给出「删什么、留哪遍、剩下读作」和能直接交给 apply_cut_ranges 的范围；
 *   apply:true 直接把低风险的剪掉（高风险的列出来让模型读上下文复核）。
 * - `term_dictionary`：专名词典（ASR 老听错的固定写法：产品名、英文术语、人名）。增删查 + 套用到转写和字幕，
 *   先 dryRun 出改动清单。词典存在本机（跨工程通用），补一次以后每条片子都对。
 *
 * 为什么要程序做：能力弱一些的模型读长转写时很容易漏掉「同一句起了三次头」，也分不清哪一遍该留；
 * 专名错字则是每条片子都会重复犯的错。判断规则写死在这里，模型只需要复核高风险那几条。
 */
import { toolSession } from './toolSession'
import { clipEndFrame, createId, getTimeline, mapTimeline, type Asset, type Project } from '@kb/project-schema'
import type { AgentToolResult } from './agentTools'
import { historyGroup } from './history'
import { detectRetakes, type RetakeCandidate, type RetakeToken } from './retakeDetect'
import { formatTimecode } from './time'
import { toolEditor as useEditor } from '../store'

export const CRAFT_TOOL_NAMES = new Set(['find_retakes', 'term_dictionary'])

type Raw = Record<string, unknown>
const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string): AgentToolResult => json({ ok: false, message })
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

// ── 播放顺序的词流 ─────────────────────────────────────────────────────────

type StreamToken = RetakeToken & { tlEnd: number; assetId: string }

function speechStream(project: Project, clipId?: string): StreamToken[] {
  const timeline = getTimeline(project)
  const fps = project.fps
  const tokens: StreamToken[] = []
  const seen = new Set<string>()
  for (const clip of timeline.clips) {
    if (clipId && clip.id !== clipId) continue
    const asset = project.assets.find((a) => a.id === clip.assetId)
    if (!asset?.transcript?.words.length) continue
    if (asset.kind !== 'video' && asset.kind !== 'audio') continue
    if (!clip.hasAudio && !clip.hasVideo) continue
    const words = asset.transcript.words
    let prevEnd = -1
    words.forEach((w, index) => {
      const srcStart = Math.round((w.startMs / 1000) * fps)
      if (srcStart < clip.inFrame || srcStart >= clip.outFrame) {
        prevEnd = w.endMs
        return
      }
      const srcEnd = Math.min(clip.outFrame, Math.max(srcStart + 1, Math.round((w.endMs / 1000) * fps)))
      const tlStart = clip.startFrame + (srcStart - clip.inFrame)
      // 视频片段和分离出去的音频片段引用同一份转写：同一个词同一时刻只算一次
      const key = `${asset.id}:${index}:${tlStart}`
      if (seen.has(key)) return
      seen.add(key)
      tokens.push({
        text: w.word,
        startMs: w.startMs,
        endMs: w.endMs,
        clipId: clip.id,
        assetId: asset.id,
        tlStart,
        tlEnd: clip.startFrame + (srcEnd - clip.inFrame),
        gapMs: prevEnd < 0 ? 0 : Math.max(0, w.startMs - prevEnd)
      })
      prevEnd = w.endMs
    })
  }
  tokens.sort((a, b) => a.tlStart - b.tlStart || a.clipId.localeCompare(b.clipId))
  // 跨剪切点的停顿按播放出来的算（素材里隔了 40 秒，剪完可能紧挨着）
  for (let i = 1; i < tokens.length; i += 1) {
    if (tokens[i].clipId !== tokens[i - 1].clipId) tokens[i].gapMs = Math.max(0, ((tokens[i].tlStart - tokens[i - 1].tlEnd) / fps) * 1000)
  }
  return tokens
}

const LATIN = /[A-Za-z0-9]$/
function joinText(tokens: StreamToken[], a: number, b: number): string {
  let out = ''
  for (let k = Math.max(0, a); k <= Math.min(tokens.length - 1, b); k += 1) {
    const t = tokens[k].text
    out += out && LATIN.test(out) && /^[A-Za-z0-9]/.test(t) ? ` ${t}` : t
  }
  return out
}

/** 一条候选 → 每个片段要剪的素材时间范围（吃掉删除段到保留那遍之间的停顿，留 30ms 不切到下一个字） */
function rangesOf(tokens: StreamToken[], c: RetakeCandidate): Array<{ clipId: string; startMs: number; endMs: number }> {
  const byClip = new Map<string, { startMs: number; endMs: number }>()
  for (let k = c.from; k <= c.to; k += 1) {
    const t = tokens[k]
    const next = tokens[k + 1]
    const end = next && next.clipId === t.clipId ? Math.max(t.endMs, next.startMs - (k === c.to ? 30 : 0)) : t.endMs + 60
    const r = byClip.get(t.clipId)
    if (!r) byClip.set(t.clipId, { startMs: t.startMs, endMs: end })
    else {
      r.startMs = Math.min(r.startMs, t.startMs)
      r.endMs = Math.max(r.endMs, end)
    }
  }
  return [...byClip.entries()].map(([clipId, r]) => ({ clipId, startMs: Math.round(r.startMs), endMs: Math.round(Math.max(r.startMs + 20, r.endMs)) }))
}

const KIND_ZH: Record<RetakeCandidate['kind'], string> = {
  retake: '整句重录',
  'inline-repeat': '句内重复',
  fork: '分叉重说',
  stutter: '卡壳',
  'stutter-en': '英文卡壳',
  'filler-run': '连串语气词',
  filler: '迟疑音'
}

async function findRetakes(args: Raw): Promise<AgentToolResult> {
  const { project } = useEditor.getState()
  const fps = project.fps
  const clipId = str(args.clipId) || undefined
  const tokens = speechStream(project, clipId)
  if (!tokens.length) return fail(clipId ? '这个片段没有转写（先 transcribe_media）' : '时间线上的口播片段都还没有转写（先 transcribe_media）')
  const all = detectRetakes(tokens, { fps, fillers: args.fillers !== false })
  const limit = Math.max(1, Math.min(120, Number(args.limit) || 60))
  const includeHigh = args.includeHigh === true
  const pick = Array.isArray(args.include) ? new Set(args.include.map((n) => Number(n)).filter((n) => Number.isFinite(n))) : null
  const list = all.slice(0, limit).map((c, index) => {
    const before = joinText(tokens, c.from - 10, c.from - 1)
    const kept = joinText(tokens, c.keepFrom, c.keepFrom + 18)
    const ranges = rangesOf(tokens, c)
    return {
      序号: index + 1,
      类型: KIND_ZH[c.kind],
      风险: c.risk === 'low' ? '低' : '高',
      时间: formatTimecode(tokens[c.from].tlStart, fps),
      删: joinText(tokens, c.from, c.to),
      保留: kept,
      剩下读作: `…${before}｜${kept}…`,
      说了几遍: c.attempts > 1 ? c.attempts : undefined,
      理由: c.why,
      ranges,
      _risk: c.risk
    }
  })
  const chosen = list.filter((c) => (pick ? pick.has(c.序号) : c._risk === 'low' || includeHigh))
  const byClip = new Map<string, Array<{ startMs: number; endMs: number; reason: string }>>()
  for (const c of chosen) {
    for (const r of c.ranges) {
      const arr = byClip.get(r.clipId) ?? []
      arr.push({ startMs: r.startMs, endMs: r.endMs, reason: c.类型 === '迟疑音' || c.类型 === '连串语气词' ? 'breath' : c.类型.includes('重') || c.类型.includes('卡') ? 'repeat' : 'mistake' })
      byClip.set(r.clipId, arr)
    }
  }
  const apply = [...byClip.entries()].map(([id, ranges]) => ({ clipId: id, ranges: ranges.sort((a, b) => a.startMs - b.startMs) }))
  const low = list.filter((c) => c._risk === 'low').length
  const summary = `按播放顺序查了 ${tokens.length} 个词：找到 ${all.length} 处${all.length > list.length ? `（列前 ${list.length} 处）` : ''}，低风险 ${low} 处、高风险 ${list.length - low} 处`
  const shown = list.map(({ ranges: _r, _risk: _k, ...rest }) => rest)
  if (args.apply === true) {
    if (!apply.length) return json({ ok: true, message: `${summary}；没有要剪的（apply 只剪低风险的，高风险的要 include 指定序号）`, 候选: shown })
    let removedMs = 0
    const results: unknown[] = []
    for (const group of apply) {
      const res = await useEditor.getState().removeTalkingRanges(group.clipId, group.ranges)
      removedMs += res.removedMs ?? 0
      results.push({ clipId: group.clipId, 范围: group.ranges.length, ...res })
    }
    return json({
      ok: true,
      message: `${summary}；已剪掉 ${chosen.length} 处（共 ${(removedMs / 1000).toFixed(1)} 秒）`,
      已剪: chosen.map((c) => `${c.时间} ${c.类型}「${c.删}」`),
      未剪的高风险: shown.filter((c) => !chosen.some((x) => x.序号 === c.序号) && c.风险 === '高'),
      结果: results,
      下一步: '剪完再调一次 find_retakes（帧号已经全变了），确认没有漏的；高风险的读「剩下读作」通顺、没丢信息，再用 include:[序号] 剪；最后 check_timeline_health'
    })
  }
  return json({
    ok: true,
    message: summary,
    候选: shown,
    apply,
    用法:
      '低风险（前一截完整包含在后一句里、连串语气词、英文卡壳）可以直接剪：find_retakes({ apply: true })，或把 apply 里每一组交给 apply_cut_ranges（同一个 clipId 一次交完）。' +
      '高风险（整句重录、分叉重说、改了专名 / 数字、可能是故意强调）先读「剩下读作」：通顺、信息没丢才剪，用 find_retakes({ apply: true, include: [序号…] })；拿不准就不剪。' +
      '不要逐条问用户——你复核完直接剪，汇报时引用原话说剪了什么。保留的那一遍里如果还有听错的专名，用 term_dictionary 改（删词修不掉错字）。'
  })
}

// ── 专名词典 ──────────────────────────────────────────────────────────────

type TermEntry = { from: string[]; to: string; note?: string }
const DICT_KEY = 'kb.termDict.v1'

function loadDict(): TermEntry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(DICT_KEY) ?? '[]') as unknown
    if (!Array.isArray(raw)) return []
    return raw
      .map((e) => (e && typeof e === 'object' ? (e as Raw) : {}))
      .map((e) => ({ from: (Array.isArray(e.from) ? e.from : [e.from]).map((v) => str(v)).filter(Boolean), to: str(e.to), note: str(e.note) || undefined }))
      .filter((e) => e.from.length && e.to)
  } catch {
    return []
  }
}

function saveDict(entries: TermEntry[]): void {
  localStorage.setItem(DICT_KEY, JSON.stringify(entries))
}

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** 拉丁写法按整词、不分大小写匹配（Grok 不会改到 Groking 里）；中文按原样匹配 */
function compile(entries: TermEntry[]): Array<{ re: RegExp; to: string; from: string }> {
  const out: Array<{ re: RegExp; to: string; from: string }> = []
  for (const e of entries) {
    for (const v of e.from) {
      if (v === e.to) continue
      const latin = /^[\x20-\x7e]+$/.test(v)
      const body = escapeRe(v).replace(/\s+/g, '\\s*')
      out.push({ re: new RegExp(latin ? `(?<![A-Za-z0-9])${body}(?![A-Za-z0-9])` : body, latin ? 'gi' : 'g'), to: e.to, from: v })
    }
  }
  // 长的先换（「go kul」比「go」优先）
  return out.sort((a, b) => b.from.length - a.from.length)
}

type Change = { where: string; time?: string; before: string; after: string }

function replaceText(text: string, rules: ReturnType<typeof compile>): string {
  let next = text
  for (const r of rules) next = next.replace(r.re, r.to)
  return next
}

type TranscriptWords = NonNullable<Asset['transcript']>['words']

/** 不念出来的符号：换进转写时不占时间，只当断句点 */
const SILENT_CHAR = /[，。！？!?；;：:、,…—–~～“”"'‘’「」『』（）()【】\[\]《》·\s]/

/**
 * 一份转写套词典：在拼起来的全文里找，命中的那几个字换成正确写法，**逐字保留时间**。
 *
 * 原来是把命中跨过的几个词并成一个词（时间取首尾）：「第二许会抄作业」并成一个两秒多的「词」，
 * 里面的停顿没了，字幕断句只能在这个大块里按字数插值硬切 ——「全是现成的选题第二｜学会抄作业你领域」就是这么来的。
 * 现在换上去的每个字各占一段时间：字数和原来一样就一一对上原来那几个字的时间，不一样就在原来那段时间里均分；
 * 标点不占时间，只当断句点。没碰到的词原样保留。
 */
function patchWords(asset: Asset, rules: ReturnType<typeof compile>): { words: TranscriptWords; hits: Array<{ at: number; before: string; after: string }> } | null {
  const words = asset.transcript?.words ?? []
  if (!words.length) return null
  // 每个 UTF-16 单元（和正则下标一致）属于哪个词、落在什么时间：词内按字数均分
  let joined = ''
  const owner: number[] = []
  const times: Array<{ startMs: number; endMs: number }> = []
  const wordStart: number[] = []
  words.forEach((w, i) => {
    // Whisper 的英文词通常没有前导空格，正则需要词边界。虚拟空格不落入转写或时间戳。
    if (/[A-Za-z0-9]$/.test(joined) && /^[A-Za-z0-9]/.test(w.word)) {
      joined += ' '
      owner.push(-1)
      times.push({ startMs: w.startMs, endMs: w.startMs })
    }
    wordStart.push(joined.length)
    const n = w.word.length
    const step = n ? Math.max(0, w.endMs - w.startMs) / n : 0
    for (let k = 0; k < n; k += 1) {
      owner.push(i)
      times.push({ startMs: w.startMs + step * k, endMs: w.startMs + step * (k + 1) })
    }
    joined += w.word
  })
  const matches: Array<{ s: number; e: number; to: string; before: string }> = []
  for (const r of rules) {
    r.re.lastIndex = 0
    for (let m = r.re.exec(joined); m; m = r.re.exec(joined)) {
      if (!m[0]) {
        r.re.lastIndex += 1
        continue
      }
      const s = m.index
      const e = m.index + m[0].length
      if (matches.some((x) => s < x.e && e > x.s)) continue
      matches.push({ s, e, to: r.to, before: m[0] })
    }
  }
  if (!matches.length) return null
  const out: TranscriptWords = []
  const hits: Array<{ at: number; before: string; after: string }> = []
  /** 没命中的那几个字：按原来的词分组，整词没碰到就原样放回 */
  const keep = (from: number, to: number): void => {
    let k = from
    while (k < to) {
      const w = owner[k] as number
      if (w < 0) { k += 1; continue }
      let e = k
      while (e < to && owner[e] === w) e += 1
      const original = words[w] as TranscriptWords[number]
      if (k === wordStart[w] && e === (wordStart[w] as number) + original.word.length) out.push({ ...original })
      else {
        out.push({
          ...original,
          word: joined.slice(k, e),
          startMs: Math.round((times[k] as { startMs: number }).startMs),
          endMs: Math.round((times[e - 1] as { endMs: number }).endMs)
        })
      }
      k = e
    }
  }
  let cursor = 0
  for (const m of matches.sort((a, b) => a.s - b.s)) {
    keep(cursor, m.s)
    const source = times.slice(m.s, m.e).filter((_, i) => owner[m.s + i] !== -1)
    const spanStart = (source[0] as { startMs: number }).startMs
    const spanEnd = (source[source.length - 1] as { endMs: number }).endMs
    const chars = m.to.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*|[^A-Za-z0-9]/gu) ?? []
    const spoken = chars.filter((ch) => !SILENT_CHAR.test(ch)).length
    const step = spoken ? Math.max(0, spanEnd - spanStart) / spoken : 0
    let index = 0
    let lastEnd = spanStart
    for (const ch of chars) {
      if (SILENT_CHAR.test(ch)) {
        if (ch.trim()) out.push({ word: ch, startMs: Math.round(lastEnd), endMs: Math.round(lastEnd) })
        continue
      }
      const slot =
        spoken === source.length
          ? (source[index] as { startMs: number; endMs: number })
          : { startMs: spanStart + step * index, endMs: spanStart + step * (index + 1) }
      out.push({ word: ch, startMs: Math.round(slot.startMs), endMs: Math.round(slot.endMs) })
      lastEnd = slot.endMs
      index += 1
    }
    hits.push({ at: spanStart, before: m.before, after: m.to })
    cursor = m.e
  }
  keep(cursor, joined.length)
  return { words: out, hits }
}

/** 专名的写法里不会有的标点：加了标点改不了断句（字幕本来就不上屏标点），还会被套到别的片子上 */
const TERM_PUNCT = /[，。！？；：、…—]|[!?;]/
/** 专名最长几个字：再长就是一整句改写了 */
const TERM_MAX_CHARS = 8

const cjkCount = (text: string): number => [...text].filter((ch) => /[\u3400-\u9fff]/.test(ch)).length

/**
 * 这个词条是不是「专名写法」。不是的话说出原因。
 *
 * 日志里模型把这条片子的整句听错往词典里塞：「平台成是选题 → 平台，其实是选题」「第二许会抄作业 → 第二，学会抄作业」
 * ——带标点、整句改写，还改错了原话（说的是「八成是」）。词典是本机所有工程通用的，这些会一直套到以后的片子上。
 */
function termProblem(from: string[], to: string): string | null {
  if (TERM_PUNCT.test(to) || from.some((value) => TERM_PUNCT.test(value))) return '带标点'
  const longest = Math.max(cjkCount(to), ...from.map(cjkCount))
  if (longest > TERM_MAX_CHARS) return `是一整句（${longest} 个字）`
  return null
}

const FIX_HINT =
  '只是这条片子里听错的话（不是以后每条片子都会错的专名），用 term_dictionary({ action: "fix", entries: [{ from: ["许会抄作业"], to: "学会抄作业" }] })：' +
  '只改当前工程的转写和字幕、不进词典，每个字的时间保留。只纠错不补话：视频里没说的字不要加，标点也不用加（字幕不上屏标点）。'

/** entries 参数 → 词条（from 可以是数组，也可以是「a|b」） */
function parseEntries(args: Raw): TermEntry[] {
  const items = Array.isArray(args.entries) ? args.entries : [args]
  const out: TermEntry[] = []
  for (const item of items) {
    const rec = item && typeof item === 'object' ? (item as Raw) : {}
    const to = str(rec.to)
    const from = (Array.isArray(rec.from) ? rec.from : str(rec.from).split(/[|｜]/)).map((v) => str(v)).filter(Boolean)
    if (!to || !from.length) continue
    out.push({ from, to, note: str(rec.note) || undefined })
  }
  return out
}

function termDictionary(args: Raw): AgentToolResult {
  const action = str(args.action) || 'list'
  const entries = loadDict()
  if (action === 'list') {
    return json({
      ok: true,
      共: entries.length,
      词条: entries.map((e) => {
        const problem = termProblem(e.from, e.to)
        return { 错写: e.from.join(' / '), 正确: e.to, 备注: e.note, ...(problem ? { 不会套用: `${problem}，不是专名写法；remove 删掉` } : {}) }
      }),
      用法: 'add 加词条（错写可以给多个），apply 套用到转写和字幕（默认 dryRun 先看改动），remove 删词条，fix 只改当前工程的听错（不进词典）'
    })
  }
  if (action === 'add') {
    const added: string[] = []
    const warnings: string[] = []
    const rejected: Array<{ 词条: string; 原因: string }> = []
    for (const entry of parseEntries(args)) {
      const { from, to } = entry
      const problem = termProblem(from, to)
      if (problem) {
        rejected.push({ 词条: `${from.join(' / ')} → ${to}`, 原因: `${problem}，不是专名写法` })
        continue
      }
      for (const v of from) if (/^[\u3400-\u9fff]$/.test(v)) warnings.push(`「${v}」只有一个汉字，套用时会改到所有含这个字的词里（如「叉」会改到「叉子」）——最好写成带上下文的两三个字`)
      const hit = entries.find((e) => e.to === to)
      if (hit) hit.from = [...new Set([...hit.from, ...from])]
      else entries.push(entry)
      added.push(`${from.join(' / ')} → ${to}`)
    }
    if (!added.length) {
      return json({
        ok: false,
        message: rejected.length
          ? `一条都没加：这些是整句 / 带标点的改写，不是专名（词典本机所有工程通用，会套到以后的片子上）`
          : '没有有效词条：每条要有 from（听错的写法，可多个）和 to（正确写法）',
        ...(rejected.length ? { 没加: rejected, 改法: FIX_HINT } : {})
      })
    }
    saveDict(entries)
    return json({
      ok: true,
      message: `加了 ${added.length} 条（词典共 ${entries.length} 条，存在本机，所有工程通用）${rejected.length ? `，${rejected.length} 条不是专名没加` : ''}`,
      加入: added,
      提醒: warnings.length ? warnings : undefined,
      ...(rejected.length ? { 没加: rejected, 改法: FIX_HINT } : {}),
      下一步: 'term_dictionary({ action: "apply" }) 先看改动清单，确认后 dryRun:false 落地'
    })
  }
  if (action === 'remove') {
    const key = str(args.to) || str(args.from)
    const left = entries.filter((e) => e.to !== key && !e.from.includes(key))
    if (left.length === entries.length) return fail(`词典里没有「${key}」`)
    saveDict(left)
    return json({ ok: true, message: `删掉了「${key}」相关的 ${entries.length - left.length} 条` })
  }
  const scope = str(args.scope) || 'all'
  const assetId = str(args.assetId)
  if (action === 'fix') {
    const fixes = parseEntries(args)
    if (!fixes.length) return fail('没有有效改动：每条要有 from（转写里的错写，可多个）和 to（视频里真说的话）')
    // 一次性的改动：直接落地（可撤销），要先看清单传 dryRun:true
    return applyRules(compile(fixes), { assetId, scope, dryRun: args.dryRun === true, label: '改正听错（只改这个工程）', emptyHint: '转写和字幕里都没找到这些错写（可能已经改过了）' })
  }
  if (action !== 'apply') return fail('action 只能是 list / add / remove / apply / fix')
  if (!entries.length) return fail('词典是空的：先 term_dictionary({ action: "add", entries: [{ from: ["Gokul"], to: "Grok" }] })')
  // 以前塞进词典的整句 / 带标点改写不套：它们是某一条片子的听错，套到别的片子上只会改坏原话、打乱字的时间
  const skipped = entries.filter((e) => termProblem(e.from, e.to))
  const usable = entries.filter((e) => !termProblem(e.from, e.to))
  const skippedInfo = skipped.length
    ? {
      跳过的词条: skipped.slice(0, 12).map((e) => `${e.from.join(' / ')} → ${e.to}（${termProblem(e.from, e.to)}）`),
      跳过说明: `这 ${skipped.length} 条是整句 / 带标点的改写，不是专名，不再套用；用 term_dictionary({ action: "remove", to: "…" }) 删掉。只是这条片子的听错用 action:"fix"`
    }
    : {}
  if (!usable.length) return json({ ok: true, message: '词典里没有能套用的专名词条', ...skippedInfo })
  return applyRules(compile(usable), { assetId, scope, dryRun: args.dryRun !== false, label: '套用专名词典', extra: skippedInfo, emptyHint: '没有要改的：转写和字幕里都没出现词典里的错写' })
}

/** 把一组替换规则套到当前工程的转写和字幕上（apply 和 fix 共用） */
function applyRules(
  rules: ReturnType<typeof compile>,
  options: { assetId?: string; scope: string; dryRun: boolean; label: string; emptyHint: string; extra?: Record<string, unknown> }
): AgentToolResult {
  const { scope, dryRun, label } = options
  const extra = options.extra ?? {}
  const { project } = useEditor.getState()
  const fps = project.fps
  const timeline = getTimeline(project)
  const session = toolSession()
  const bound = !!session?.timelineId
  const active = new Set(timeline.clips.map(c => c.assetId))
  if (options.assetId && bound && !active.has(options.assetId)) return fail('要纠错的素材不在当前时间线上')
  const replacements: Record<string, string> = Object.create(null)
  const changes: Change[] = []
  const subtitlePatches: Array<{ clipId: string; text: string }> = []
  const transcriptPatches = new Map<string, NonNullable<Asset['transcript']>>()
  if (scope === 'all' || scope === 'subtitles') {
    for (const clip of timeline.clips) {
      const asset = project.assets.find((a) => a.id === clip.assetId)
      if (asset?.kind !== 'subtitle') continue
      // 字幕不上屏标点（断句器去掉的逗号处是一个空格）：改正时带进来的标点照这个规矩换掉
      const corrected = replaceText(asset.name, rules)
      if (corrected === asset.name) continue
      const after = corrected.replace(/[，。！？；：、]/g, ' ').replace(/\s+/g, ' ').trim()
      if (after === asset.name) continue
      subtitlePatches.push({ clipId: clip.id, text: after })
      changes.push({ where: '字幕', time: formatTimecode(clip.startFrame, fps), before: asset.name, after })
    }
  }
  if (scope === 'all' || scope === 'transcripts') {
    for (const asset of project.assets) {
      if (bound && !active.has(asset.id)) continue
      if (options.assetId && asset.id !== options.assetId) continue
      if (!asset.transcript?.words.length) continue
      const patched = patchWords(asset, rules)
      if (!patched) continue
      const clip = timeline.clips.find((c) => c.assetId === asset.id)
      transcriptPatches.set(asset.id, {
        ...asset.transcript,
        words: patched.words,
        segments: asset.transcript.segments?.map((s) => ({ ...s, text: replaceText(s.text, rules) }))
      })
      for (const h of patched.hits) {
        const tl = clip ? clip.startFrame + Math.round((h.at / 1000) * fps) - clip.inFrame : undefined
        changes.push({
          where: `转写 · ${asset.name}`,
          time: tl !== undefined && clip && tl >= clip.startFrame && tl < clipEndFrame(clip) ? formatTimecode(tl, fps) : `素材 ${(h.at / 1000).toFixed(1)}s`,
          before: h.before,
          after: h.after
        })
      }
    }
  }
  if (!changes.length) return json({ ok: true, message: options.emptyHint, ...extra })
  if (dryRun) {
    return json({
      ok: true,
      dryRun: true,
      message: `会改 ${changes.length} 处（字幕 ${subtitlePatches.length} 条、转写 ${transcriptPatches.size} 份）`,
      改动: changes.slice(0, 60),
      提醒: '不看上下文：清单里有改错的（说话人真说的就是那个词），先把那条改窄或删掉再套用。确认后 dryRun:false 落地（可撤销）',
      ...extra
    })
  }
  historyGroup(label, () => {
    if (transcriptPatches.size) {
      useEditor.setState((state) => {
        // 同一文件可以在几条时间线里使用。只复制转写和素材元数据，复用源文件。
        const localAssets: Asset[] = []
        const assets = state.project.assets.map((a) => {
          const transcript = transcriptPatches.get(a.id)
          if (!transcript) return a
          const shared = bound && (session?.workflowId || state.project.timelines.some(t =>
            t.id !== timeline.id && t.clips.some(c => c.assetId === a.id)))
          if (!shared) return { ...a, transcript }
          const id = createId('asset')
          replacements[a.id] = id
          localAssets.push({ ...a, id, name: a.name + ' · ' + timeline.name, transcript })
          return a
        })
        const next = { ...state.project, assets: assets.concat(localAssets) }
        if (!localAssets.length) return { project: next }
        return { project: mapTimeline(next, timeline.id, t => ({
          ...t,
          clips: t.clips.map(c => replacements[c.assetId] ? { ...c, assetId: replacements[c.assetId]! } : c),
          filmEdits: t.filmEdits?.map(edit => ({
            ...edit,
            assets: edit.assets.map(id => replacements[id] ?? id),
            items: edit.items.map(item => replacements[item.assetId] ? { ...item, assetId: replacements[item.assetId]! } : item)
          }))
        })) }
      })
    }
    for (const p of subtitlePatches) useEditor.getState().setSubtitleText(p.clipId, p.text)
  })
  return json({
    ok: true,
    message: `已${label}：改了 ${changes.length} 处（字幕 ${subtitlePatches.length} 条、转写 ${transcriptPatches.size} 份），可撤销`,
    改动: changes.slice(0, 30),
    replacements,
    下一步: subtitlePatches.length ? undefined : '字幕还没生成的话，现在 add_subtitles_from_transcript 出来的就是改好的字',
    ...extra
  })
}

export async function runCraftTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  if (name === 'find_retakes') return findRetakes(args)
  if (name === 'term_dictionary') return termDictionary(args)
  return null
}
