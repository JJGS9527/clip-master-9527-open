import { toolSession } from '../toolSession'
/**
 * 文章重制版 / 快捷工作流的三个 AI 工具（说明在 shared/quickFlowToolDefs.ts）：tidy_transcript、save_article、finish_flow_step。
 * agentTools.ts 的 runAgentTool 按名字转到这里。
 */
import { toolEditor as useEditor } from '../../store'
import type { ApiProviderId } from '../../../../shared/apiSettings'
import { QUICK_FLOW_TOOL_NAMES } from '../../../../shared/quickFlowToolDefs'
import type { AgentToolResult } from '../agentTools'
import { currentAgentModel } from '../agentModelRef'
import { bytesToBase64, markdownToDocx } from './docx'

export const QUICK_FLOW_TOOL_SET: ReadonlySet<string> = new Set(QUICK_FLOW_TOOL_NAMES)

type Raw = Record<string, unknown>
const json = (v: unknown): AgentToolResult => ({ content: JSON.stringify(v) }) as AgentToolResult
const fail = (message: string, extra: Raw = {}): AgentToolResult => json({ ok: false, message, ...extra })
const s = (v: unknown): string => (typeof v === 'string' ? v : '')

// ── finish_flow_step：工作流一步的结果 ─────────────────────────────────

export type FlowStepResult = { ok: boolean; summary: string; text?: string }
type FlowData = {
  source?: FlowSource | null
  saved?: SavedArticle | null
  tidy?: TidyResult | null
  expecting?: boolean
  result?: FlowStepResult | null
}
const work = new Map<string, FlowData>()
function flowData(taskId?: string): FlowData {
  const session = toolSession()
  const key = taskId ?? session?.workflowId
  const id = key ? 'task:' + key : 'dialog:' + (session?.sessionId ?? 'default')
  let data = work.get(id)
  if (!data) {
    data = {}
    work.set(id, data)
  }
  return data
}

export function releaseFlowData(taskId: string): void {
  work.delete('task:' + taskId)
}

export function forgetArticleDialogs(chatId?: string): void {
  if (chatId !== undefined) work.delete('dialog:' + chatId)
  else work.clear()
}

export function beginFlowStep(taskId: string): void {
  const data = flowData(taskId)
  data.expecting = true
  data.result = null
}

export function takeFlowStepResult(taskId: string): FlowStepResult | null {
  const data = flowData(taskId)
  data.expecting = false
  const result = data.result ?? null
  data.result = null
  return result
}

// ── tidy_transcript：长转写稿分段校对 ──────────────────────────────────

export type TidyResult = { text: string; changes: Array<{ from: string; to: string; why?: string }>; unsure: string[] }
export function lastTidyResult(): TidyResult | null {
  return flowData().tidy ?? null
}

/** 转写稿按句 / 段装成不超过 limit 字的几块 */
function chunksOf(text: string, limit = 1400): string[] {
  const units = text
    .replace(/\r\n/g, '\n')
    .split(/(?<=[。！？!?；;\n])/)
    .map((u) => u.trim())
    .filter(Boolean)
  const out: string[] = []
  let cur = ''
  for (const u of units) {
    if (cur && cur.length + u.length > limit) {
      out.push(cur)
      cur = ''
    }
    // 没有标点的长句（有的转写一整段没断句）按长度硬切
    if (u.length > limit) {
      for (let i = 0; i < u.length; i += limit) out.push(u.slice(i, i + limit))
      continue
    }
    cur += (cur && !/[\n]$/.test(cur) ? '' : '') + u
  }
  if (cur) out.push(cur)
  return out
}

function parseJsonLoose(raw: string): Raw | null {
  const a = raw.indexOf('{')
  const b = raw.lastIndexOf('}')
  if (a < 0 || b <= a) return null
  try {
    return JSON.parse(raw.slice(a, b + 1)) as Raw
  } catch {
    return null
  }
}

function transcriptTextOf(assetId: string): string {
  const asset = useEditor.getState().project.assets.find((a) => a.id === assetId)
  const t = asset?.transcript
  if (!t) return ''
  const segs = (t.segments ?? []).map((seg) => seg.text.trim()).filter(Boolean)
  if (segs.length) return segs.join('\n')
  return (t.words ?? []).map((w) => w.word).join('')
}

/** 快捷工作流「取文字」取好的原文：tidy_transcript 不传 text / assetId 时用它（不用让 AI 把几万字原样抄进参数） */
export type FlowSource = { text: string; title?: string; author?: string; url?: string; assetId?: string }
export function setFlowSource(taskId: string, src: FlowSource | null): void {
  flowData(taskId).source = src
}

async function tidyTranscript(args: Raw): Promise<AgentToolResult> {
  const data = flowData()
  const flowSource = data.source
  const text = s(args.text).trim() || (s(args.assetId) ? transcriptTextOf(s(args.assetId)) : '') || flowSource?.text || ''
  if (!s(args.title) && flowSource?.title) args = { ...args, title: flowSource.title }
  if (!text) return fail(s(args.assetId) ? '这个素材还没有转写：先 transcribe_media' : '没给 text 也没给 assetId')
  const ref = currentAgentModel()
  if (!ref?.providerId || !ref.modelId) return fail('不知道用哪个模型：在 AI 对话里先选好厂商和模型')
  const glossary = new Set(s(args.glossary).split(/\n+/).map((x) => x.trim()).filter(Boolean))
  // 视频作者（频道名）也当已知写法：转写常把它听成同音字（「剪辑高手」→「紧急高手」）
  if (flowSource?.author && flowSource.author.length <= 30) glossary.add(flowSource.author)
  const parts = chunksOf(text)
  const done: string[] = []
  const changes: TidyResult['changes'] = []
  const unsure: string[] = []
  for (let i = 0; i < parts.length; i += 1) {
    const sys =
      '你是中文稿件校对编辑。把一段语音转写整理成干净的书面原话（校对稿），规则：\n' +
      '1. 改同音错字、专有名词、数字写法（阿拉伯数字、单位统一），补全标点；\n' +
      '2. 去掉口头禅（嗯、啊、那个、就是说）、无意义的重复和说一半重来的残句；\n' +
      '3. 不改观点、不加内容、不改写成别的说法，原话能留就留；\n' +
      '4. 按意思分段；这一段讲到一个新话题时可以加一行「## 小标题」；\n' +
      '5. 拿不准的人名、术语、数字不猜，原样保留并放进 unsure；\n' +
      `6. 专名按这张表写（全篇统一）：${[...glossary].join('、') || '（暂无）'}；表里的写法和转写里读音相近的词（同音、近音的错字）一律改成表里的写法。\n` +
      '只输出一个 JSON：{"text":"校对后的这一段","changes":[{"from":"原文","to":"改成","why":"为什么"}],"unsure":["拿不准的地方"],"terms":["这一段新确定的专名写法"]}。changes 只列改字、改专名、改数字这类实质改动，不列标点和去口头禅。'
    const user = `${s(args.title) ? `视频标题：${s(args.title)}\n` : ''}第 ${i + 1} / ${parts.length} 段转写：\n${parts[i]}`
    const reply = await window.desktop.agentChat({
      providerId: ref.providerId as ApiProviderId,
      modelId: ref.modelId,
      thinking: false,
      messages: [
        { role: 'system', content: sys },
        { role: 'user', content: user }
      ]
    })
    if (!reply.ok) return fail(`第 ${i + 1} 段校对失败：${reply.message}`, { 已完成段数: i })
    const parsed = parseJsonLoose(reply.content ?? '')
    const cleaned = parsed && typeof parsed.text === 'string' && parsed.text.trim() ? parsed.text.trim() : (reply.content ?? '').trim() || parts[i]
    // 校对后比原文短太多：多半是模型偷懒删了内容，退回原文并记一条待核
    if (cleaned.replace(/\s/g, '').length < parts[i].replace(/\s/g, '').length * 0.55) {
      done.push(parts[i])
      unsure.push(`第 ${i + 1} 段校对后少了一半以上，已保留原文，需要人工看一下`)
    } else done.push(cleaned)
    if (parsed && Array.isArray(parsed.changes)) {
      for (const c of parsed.changes.slice(0, 40)) {
        const o = c as Raw
        if (s(o.from) && s(o.to) && s(o.from) !== s(o.to)) changes.push({ from: s(o.from).slice(0, 80), to: s(o.to).slice(0, 80), ...(s(o.why) ? { why: s(o.why).slice(0, 120) } : {}) })
      }
    }
    if (parsed && Array.isArray(parsed.unsure)) for (const u of parsed.unsure.slice(0, 20)) if (s(u)) unsure.push(`第 ${i + 1} 段：${s(u).slice(0, 160)}`)
    if (parsed && Array.isArray(parsed.terms)) for (const t of parsed.terms.slice(0, 20)) if (s(t)) glossary.add(s(t).slice(0, 40))
  }
  const full = done.join('\n\n')
  data.tidy = { text: full, changes, unsure }
  const MAX = 30_000
  return json({
    ok: true,
    message: `校对好了：${parts.length} 段，原文 ${text.length} 字 → 校对稿 ${full.length} 字，改动 ${changes.length} 处，待核 ${unsure.length} 处`,
    校对稿: full.length > MAX ? `${full.slice(0, MAX)}…（后面还有 ${full.length - MAX} 字，save_article 会存全文）` : full,
    改动清单: changes.slice(0, 120).map((c) => `${c.from} → ${c.to}${c.why ? `（${c.why}）` : ''}`),
    待核: unsure,
    专名表: [...glossary]
  })
}

// ── save_article：存成文件 ───────────────────────────────────────────

const safeStem = (name: string): string => name.replace(/[\\/:*?"<>|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) || '文章'
const pad = (n: number): string => String(n).padStart(2, '0')

export type SavedArticle = { dir: string; paths: string[]; title: string; script?: string; body: string }
export function lastSavedArticle(taskId: string): SavedArticle | null {
  return flowData(taskId).saved ?? null
}
/** 快捷工作流每条任务的文章重制版开始前清掉：上一条的校对稿、存下的文章不能串过来 */
export function resetArticleState(taskId: string): void {
  const data = flowData(taskId)
  data.saved = null
  data.tidy = null
}

function creditLine(src: Raw | null): string {
  if (!src || src.own === true) return ''
  const bits = [s(src.title) ? `《${s(src.title)}》` : '原视频', s(src.author) ? `作者 ${s(src.author)}` : '', s(src.url)].filter(Boolean)
  return `本文根据${bits.join('，')}的内容整理改写，事实与观点归原作者所有。`
}

async function saveArticle(args: Raw): Promise<AgentToolResult> {
  const title = s(args.title).trim()
  const body = s(args.body).trim()
  if (!title || !body) return fail('title 和 body 都要给')
  const info = await window.desktop.storageInfo()
  const root = info.projectDir || info.assetRoot
  if (!root) return fail('找不到工程目录和资产目录：先保存工程')
  const d = new Date()
  const dir = `${root.replace(/[\\/]+$/, '')}\\文章\\${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}-${safeStem(title)}`
  const src = args.source && typeof args.source === 'object' ? (args.source as Raw) : null
  const credit = creditLine(src)
  const titles = Array.isArray(args.titles) ? args.titles.map(s).filter(Boolean).slice(0, 5) : []
  const lead = s(args.lead).trim()
  const md = [`# ${title}`, lead ? `> ${lead}` : '', body, credit ? `---\n${credit}` : ''].filter(Boolean).join('\n\n')
  const refs = Array.isArray(args.references) ? args.references.map(s).filter(Boolean).slice(0, 60) : []
  const data = flowData()
  const tidy = data.tidy
  const proofread = s(args.proofread).trim() || tidy?.text || ''
  const changes =
    s(args.changes).trim() ||
    (tidy
      ? [
        ...tidy.changes.map((c) => `- ${c.from} → ${c.to}${c.why ? `（${c.why}）` : ''}`),
        ...(tidy.unsure.length ? ['', '## 待核', ...tidy.unsure.map((u) => `- ${u}`)] : [])
      ].join('\n')
      : '')
  const files: Array<{ name: string; text?: string; base64?: string }> = [{ name: '新文章.md', text: `${titles.length > 1 ? `<!-- 标题候选：${titles.join(' ｜ ')} -->\n\n` : ''}${md}\n` }]
  if (args.docx !== false) files.push({ name: '新文章.docx', base64: bytesToBase64(markdownToDocx(md, title)) })
  const script = s(args.script).trim()
  if (script) files.push({ name: '口播稿.txt', text: `${script}\n` })
  if (proofread) files.push({ name: '校对稿.md', text: `# 校对稿\n\n${proofread}\n` })
  if (changes) files.push({ name: '改动清单.md', text: `# 改动清单\n\n${changes}\n` })
  const refLines = [
    ...(src && src.own !== true ? [`- 原视频：${[s(src.title), s(src.author), s(src.url)].filter(Boolean).join(' / ')}`] : []),
    ...refs.map((r) => `- ${r}`)
  ]
  if (refLines.length || titles.length) {
    files.push({ name: '参考资料.md', text: `# 参考资料\n\n${refLines.join('\n') || '（没有）'}\n${titles.length ? `\n# 标题候选\n\n${titles.map((t) => `- ${t}`).join('\n')}\n` : ''}` })
  }
  const res = await window.desktop.quickFlowWriteFiles({ dir, files })
  if (!res.ok) return fail(res.message)
  data.saved = { dir: res.dir ?? dir, paths: res.paths ?? [], title, ...(script ? { script } : {}), body }
  return json({ ok: true, message: `文章存好了：${res.paths?.length ?? 0} 个文件`, 文件夹: res.dir, 文件: res.paths, 出处: credit || '（原视频是用户自己的，没写出处）' })
}

export async function runQuickFlowTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  if (name === 'tidy_transcript') return tidyTranscript(args)
  if (name === 'save_article') return saveArticle(args)
  if (name === 'finish_flow_step') {
    const data = flowData()
    if (!toolSession()?.workflowId || !data.expecting) return fail('现在没有快捷工作流在等结果（只有消息开头写着「【快捷工作流】」时才调它）')
    data.result = { ok: args.ok === true, summary: s(args.summary).slice(0, 600) || (args.ok === true ? '做完了' : '没做成'), ...(s(args.text).trim() ? { text: s(args.text).trim().slice(0, 60_000) } : {}) }
    return json({ ok: true, message: '已交回给快捷工作流。这一步到此为止：不要再做别的，直接用一两句话收尾。' })
  }
  return null
}
