/**
 * 用剪辑风格时的「风格组件核对」：工具 review_style_components + export_video 前的闸门。
 *
 * 2026-12-14 用户反馈：外部 AI 用剪辑风格剪片时，不看风格里自带的 MG 演示 / 动效和这一句话对不对、合不合适，
 * 需要检查每个组件里的文案、数字和素材是否符合新工程。
 * 风格的 MG / 动效是按样片的示例字幕设计的，换了一期内容，有的意思对不上、有的字是示例的。
 * 先给外部 Agent（MCP）做了，同一天用户要求内置剪辑对话也一样：两路都走 runAgentTool（agentTools.ts），在那里接上。
 *
 * 只管 AI 会话里的调用（内置对话、外部 Agent，有 toolSession 的）：开发脚本直接调工具（__kbPreview.agentTool）不记，
 * 和「用户自己从菜单触发的插件改动不算 AI 的账」同一个道理。
 *
 * 做法：
 * 1. 风格编排工具真正落地后，从返回的「编排」行和这次新放的
 *    动效 / 贴纸 / MG 片段里列出要核对的组件（都没有就按返回的「抓帧」时间点），每处带那一刻的原话；
 * 2. review_style_components show：一次抓 6 处的合成画面（走 capture_preview，顺带算画面核对），连同原话、组件内容一起给；
 *    第一次还附这个风格的样片截图，不合适要自己设计时照它的字体、颜色、线条做；
 * 3. verdict：逐处 fit / unfit。unfit 的返回具体怎么改（换本风格更贴的组件、按原话改字，或删掉这一步用 motion_design 照风格设计一个）；
 *    判过 unfit 的要等工程改过、再 show 看过之后才能判 fit；
 * 4. export_video 前还有没判 fit 的就挡回去（用户明确说不用核对时传 skipComponentReview:true）。
 *
 * 重新落地（再调一次编排工具）时，和上次一模一样的组件（同一种、同样的内容、时间差不到 0.35 秒）沿用上次的结论；
 * 组件所在的片段被删了 / 撤销掉了，这一处就不再算。
 */
import { clipEndFrame, getTimeline, type Clip, type Project } from '@kb/project-schema'
import { motionAssetById, motionIdFromPath, previewLog, stickerAssetById, stickerIdFromPath } from '@kb/preview-engine'
import type { AgentImagePart } from '../../../shared/agentChat'
import { toolEditor as useEditor } from '../store'
import { anchorContext } from './agentPlanTools'
import type { AgentToolResult } from './agentTools'
import { isCaption, resolveHost } from './editContext'
import { styleReferenceForTool, type StyleReference } from './mcpCatalog'

type Args = Record<string, unknown>
type Verdict = 'fit' | 'unfit'

type Item = {
  id: string
  /** 组件出现的时间线秒数 */
  sec: number
  /** 建议抓帧的秒数（入场做完） */
  lookSec: number
  /** 到下一步为止（自己设计替换件时放多久） */
  untilSec: number
  source: 'plan' | 'clip' | 'shot'
  /** 给模型看的：是什么组件、写了什么 */
  what: string
  /** 沿用结论用：同一种组件、同样的内容 */
  key: string
  step?: number
  type?: string
  clipId?: string
  /** 那一刻的原话 */
  line: string
  shownAt?: number
  shownProject?: Project
  verdict?: Verdict
  note?: string
  unfitAt?: number
  unfitProject?: Project
}

type Landing = {
  tool: string
  timelineId: string
  /** 这次落地新放的片段（全没了 = 被重做 / 撤销掉了） */
  clipIds: string[]
  items: Item[]
  style: StyleReference | null
  styleShown: boolean
}

const MAX_ITEMS = 30
const SHOW_BATCH = 6
/** 编排里这些步骤是版式 / 状态 / 纯文字（关键词、并列词），不是「组件」，不列 */
const NOT_COMPONENT = new Set([
  'keyword', 'keywords', 'word', 'words', 'phrase', 'list', 'layout', 'main', 'window', 'win', 'mat', 'mats', 'go', 'head',
  'zoom', 'trans', 'look', 'looks', 'bg', 'broll', 'sub', 'subs', 'cut', 'music', 'sfx', 'state'
])

let landings: Landing[] = []
let itemSeq = 0

const r2 = (v: number): number => Math.round(v * 100) / 100
const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Args): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })

export function isStyleTool(name: string, pickedTool?: string | null): boolean {
  return Boolean(pickedTool && pickedTool === name)
}

/** 落地前记下所有时间线上的片段 id（落地后比一比，知道这次新放了哪些） */
export function snapshotClipIds(): Set<string> {
  const ids = new Set<string>()
  for (const timeline of useEditor.getState().project.timelines) for (const clip of timeline.clips) ids.add(clip.id)
  return ids
}

// ── 列组件 ──────────────────────────────────────────────────────────────

type Token = { text: string; start: number; end: number }

function tokensOf(project: Project): Token[] {
  try {
    return anchorContext(project).stream.tokens.map((t) => ({ text: t.text, start: t.start, end: t.end }))
  } catch {
    return []
  }
}

/** 时间线上 from–to 秒说的话（英文词之间补空格），最多 80 字 */
function spoken(tokens: Token[], fps: number, fromSec: number, toSec: number): string {
  const a = fromSec * fps
  const b = toSec * fps
  let out = ''
  let prev = ''
  for (const token of tokens) {
    if (token.end < a || token.start > b) continue
    const sep = /[A-Za-z0-9,.!?]$/.test(prev) && /^[A-Za-z0-9]/.test(token.text) ? ' ' : ''
    out += sep + token.text
    prev = token.text
    if (out.length > 80) break
  }
  return out.trim()
}

/** 提取编排行里的时间和组件参数。 */
const ROW_RE = /^第\s*(\d+)\s*步\s*(\S+?)：\s*([\d.]+)s\s+(\S+)「([\s\S]*)」\s*$/

type Row = { step: number; type: string; sec: number; spec: string }

function planRowsOf(result: Args): Row[] {
  const raw = result['编排']
  if (!Array.isArray(raw)) return []
  const rows: Row[] = []
  for (const line of raw) {
    if (typeof line !== 'string') continue
    const m = ROW_RE.exec(line.trim())
    if (!m) continue
    rows.push({ step: Number(m[1]), type: m[2], sec: Number(m[3]), spec: m[5] })
  }
  return rows.filter((row) => Number.isFinite(row.sec)).sort((a, b) => a.sec - b.sec)
}

/** 换版式时跟着轮流的字段（转场、缩放、底、小窗）：删掉一步后后面几步会换一个，组件本身没变，沿用结论时不看它们 */
const VOLATILE_KEYS = new Set(['zoom', 'trans', 'bg', 'win', 'seed'])

/** 组件的「内容」：spec 是 JSON 对象就去掉轮流的字段、按键排序；不是就原样 */
function contentKey(spec: string): string {
  try {
    const value = JSON.parse(spec) as unknown
    if (!value || typeof value !== 'object' || Array.isArray(value)) return spec
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([key]) => !VOLATILE_KEYS.has(key))
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return JSON.stringify(Object.fromEntries(entries))
  } catch {
    return spec
  }
}

/** 返回里的「抓帧」：{ timesSec: [...] } 或直接一串秒数 */
function shotTimesOf(result: Args): number[] {
  const raw = result['抓帧']
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? (raw as Args).timesSec : null
  return Array.isArray(list) ? list.map(Number).filter((v) => Number.isFinite(v) && v >= 0) : []
}

/** 片段上写着的字（文案参数）：给模型对原话用 */
function textsOf(params: Record<string, unknown> | undefined): string[] {
  const out: string[] = []
  for (const [key, value] of Object.entries(params ?? {})) {
    if (key.startsWith('__') || typeof value !== 'string') continue
    const text = value.trim()
    if (!text || text.length > 60 || /^#[0-9a-f]{3,8}$/i.test(text) || /^(rgb|hsl)a?\(/i.test(text) || /^[a-z0-9_-]+$/i.test(text)) continue
    out.push(text)
    if (out.length >= 4) break
  }
  return out
}

/** 这次新放的片段里的组件：动效、贴纸、MG 场景（字幕、口播、素材、效果条不算） */
function clipComponent(project: Project, clip: Clip): { what: string; key: string } | null {
  if (isCaption(project, clip) || clip.subtitle) return null
  const asset = project.assets.find((item) => item.id === clip.assetId)
  const motionId = clip.motion?.id ?? (asset && !clip.effect && !clip.sticker ? motionIdFromPath(asset.path) : null)
  if (motionId) {
    const texts = textsOf(clip.motion?.params)
    const name = motionAssetById(motionId)?.name ?? motionId
    return { what: `动效「${name}」(${motionId})${texts.length ? `，上面的字：${texts.join(' / ')}` : ''}`, key: `motion|${motionId}|${texts.join('|')}` }
  }
  const stickerId = clip.sticker?.id ?? (asset && !clip.effect ? stickerIdFromPath(asset.path) : null)
  if (stickerId) {
    const texts = textsOf(clip.sticker?.params)
    const name = stickerAssetById(stickerId)?.name ?? stickerId
    return { what: `贴纸「${name}」(${stickerId})${texts.length ? `，上面的字：${texts.join(' / ')}` : ''}`, key: `sticker|${stickerId}|${texts.join('|')}` }
  }
  if (asset?.mgScene) {
    const name = asset.mgScene.name ?? asset.name
    return { what: `MG 场景「${name}」(${asset.mgScene.id})`, key: `mg|${asset.mgScene.id}|${asset.mgScene.version}` }
  }
  return null
}

function buildItems(project: Project, timelineId: string, result: Args, newClips: Clip[]): Item[] {
  const fps = Math.max(1, project.fps)
  const tokens = tokensOf(project)
  const timeline = project.timelines.find((item) => item.id === timelineId)
  const endSec = timeline ? timeline.clips.reduce((end, clip) => Math.max(end, clipEndFrame(clip)), 0) / fps : 0
  const rows = planRowsOf(result)
  const bounds = rows.map((row) => row.sec)
  const nextAfter = (sec: number): number => bounds.find((b) => b > sec + 0.3) ?? Math.min(endSec || sec + 4, sec + 6)
  const out: Item[] = []
  const push = (item: Omit<Item, 'id' | 'line' | 'lookSec'> & { lookSec?: number }): void => {
    const until = Math.max(item.sec + 0.8, item.untilSec)
    const lookSec = r2(Math.min(item.lookSec ?? item.sec + 0.9, until - 0.15, endSec ? endSec - 0.05 : Number.POSITIVE_INFINITY))
    out.push({ ...item, id: '', untilSec: r2(until), lookSec: Math.max(item.sec, lookSec), line: spoken(tokens, fps, item.sec - 0.2, Math.min(until, item.sec + 4)) })
  }
  const seenSteps = new Set<number>()
  for (const row of rows) {
    if (NOT_COMPONENT.has(row.type.toLowerCase())) continue
    // 一步重复出几行（kind.repeat）的只列第一行
    if (seenSteps.has(row.step)) continue
    seenSteps.add(row.step)
    const spec = row.spec.length > 160 ? `${row.spec.slice(0, 160)}…` : row.spec
    push({
      sec: row.sec,
      untilSec: nextAfter(row.sec),
      source: 'plan',
      what: `编排第 ${row.step} 步（${row.type}）：${spec}`,
      key: `plan|${row.type}|${contentKey(row.spec)}`,
      step: row.step,
      type: row.type
    })
  }
  for (const clip of newClips) {
    const comp = clipComponent(project, clip)
    if (!comp) continue
    const sec = clip.startFrame / fps
    const until = clipEndFrame(clip) / fps
    push({ sec: r2(sec), untilSec: until, lookSec: sec + Math.min(1, (until - sec) / 2), source: 'clip', what: comp.what, key: `clip|${comp.key}`, clipId: clip.id })
  }
  if (!out.length) {
    const times = [...new Set(shotTimesOf(result).map(r2))].sort((a, b) => a - b).slice(0, 12)
    times.forEach((sec, i) => {
      const next = times[i + 1] ?? sec + 4
      push({ sec, untilSec: Math.min(next, sec + 6), lookSec: sec, source: 'shot', what: '这一刻风格画面里的组件（编排工具没列出组件清单，看图判断）', key: `shot|${sec}` })
    })
  }
  return out.sort((a, b) => a.sec - b.sec).slice(0, MAX_ITEMS)
}

// ── 状态 ────────────────────────────────────────────────────────────────

function timelineOf(id: string): ReturnType<typeof getTimeline> | null {
  return useEditor.getState().project.timelines.find((item) => item.id === id) ?? null
}

function landingAlive(landing: Landing): boolean {
  const timeline = timelineOf(landing.timelineId)
  if (!timeline) return false
  if (!landing.clipIds.length) return true
  const ids = new Set(timeline.clips.map((clip) => clip.id))
  return landing.clipIds.some((id) => ids.has(id))
}

function itemAlive(item: Item, landing: Landing): boolean {
  if (!item.clipId) return true
  return Boolean(timelineOf(landing.timelineId)?.clips.some((clip) => clip.id === item.clipId))
}

/** 现在还在时间线上的组件（按时间排） */
function liveItems(): Array<{ item: Item; landing: Landing }> {
  const out: Array<{ item: Item; landing: Landing }> = []
  for (const landing of landings) {
    if (!landingAlive(landing)) continue
    for (const item of landing.items) if (itemAlive(item, landing)) out.push({ item, landing })
  }
  return out.sort((a, b) => a.item.sec - b.item.sec)
}

function pending(): Array<{ item: Item; landing: Landing }> {
  return liveItems().filter(({ item }) => item.verdict !== 'fit')
}

function brief(item: Item): Record<string, unknown> {
  return {
    id: item.id,
    秒: item.sec,
    看帧秒: item.lookSec,
    是什么: item.what,
    原话: item.line || '（这一刻没有转写到的话）',
    ...(item.verdict ? { 结论: item.verdict === 'fit' ? '合适' : '不合适（还没改好）' } : item.shownAt ? { 结论: '看过、还没判' } : { 结论: '还没看' }),
    ...(item.note ? { 理由: item.note } : {})
  }
}

/**
 * 风格编排工具落地之后调（dryRun、失败的不算）：列出这次放的组件，返回附在结果末尾的提示（没有组件返回空串）。
 */
export async function noteStyleLanding(tool: string, args: Args, content: string, before: Set<string>): Promise<string> {
  if (args.dryRun === true) return ''
  let result: Args
  try {
    result = JSON.parse(content) as Args
  } catch {
    return ''
  }
  if (!result || result.ok !== true || result.dryRun === true) return ''
  const project = useEditor.getState().project
  const timelineId = project.activeTimelineId
  const timeline = getTimeline(project)
  const newClips = timeline.clips.filter((clip) => !before.has(clip.id))
  const items = buildItems(project, timelineId, result, newClips)
  // 上一次核对过、这次一模一样的组件：沿用结论
  const old = landings.flatMap((landing) => (landing.timelineId === timelineId ? landing.items : []))
  let carried = 0
  for (const item of items) {
    itemSeq += 1
    item.id = `c${itemSeq}`
    const same = old.find((prev) => prev.key === item.key && Math.abs(prev.sec - item.sec) < 0.35 && prev.shownAt)
    if (same) {
      item.shownAt = same.shownAt
      item.shownProject = same.shownProject
      item.verdict = same.verdict
      item.note = same.note
      item.unfitAt = same.unfitAt
      item.unfitProject = same.unfitProject
      if (same.verdict === 'fit') carried += 1
    }
  }
  let style: StyleReference | null = null
  try {
    style = await styleReferenceForTool(tool)
  } catch {
    style = null
  }
  // 被重做 / 撤销掉的旧落地不再留着（沿用结论已经抄过来了）
  landings = landings.filter(landingAlive)
  if (!items.length) return ''
  landings.push({ tool, timelineId, clipIds: newClips.map((clip) => clip.id), items, style, styleShown: false })
  if (landings.length > 8) landings = landings.slice(-8)
  previewLog.log('mcp', 'info', '风格组件核对：列出组件', { tool, 组件: items.length, 沿用合适: carried, 风格: style?.name })
  const left = items.filter((item) => item.verdict !== 'fit').length
  if (!left) {
    return `（程序提示）这次风格编排的 ${items.length} 处组件和上次核对过的一样，都记为合适。改了内容的地方记得 capture_preview 看一眼。`
  }
  return (
    `（程序提示）这次风格编排放了 ${items.length} 处风格自带的 MG / 动效 / 演示组件${carried ? `（${carried} 处和上次核对过的一样，沿用「合适」）` : ''}。` +
    '它们是按这个风格样片的示例内容设计的，换了这期内容不一定贴：示例字、无关的数字、别的题材的图形都算不合适。' +
    `逐处核对：review_style_components({ "action": "show" }) 看每一处的合成画面和那一刻的原话（一次 ${SHOW_BATCH} 处）→ ` +
    'review_style_components({ "action": "verdict", "items": [{ "id": "c…", "verdict": "fit" | "unfit", "note": "一句理由" }] })。' +
    '不合适的：先换这个风格里意思更近的组件、或按原话改字；风格里没有贴的，删掉那一步，用 motion_design 照这个风格的样子设计一个放上去。' +
    `还有 ${left} 处没判「合适」时 export_video 会先挡回来。`
  )
}

// ── 风格样片截图 ────────────────────────────────────────────────────────

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const url = String(reader.result ?? '')
      resolve(url.slice(url.indexOf(',') + 1))
    }
    reader.onerror = () => reject(reader.error ?? new Error('读不出来'))
    reader.readAsDataURL(blob)
  })
}

function waitEvent(target: HTMLVideoElement, name: string, ms: number): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      target.removeEventListener(name, on)
      resolve(false)
    }, ms)
    const on = (): void => {
      window.clearTimeout(timer)
      target.removeEventListener(name, on)
      resolve(true)
    }
    target.addEventListener(name, on)
  })
}

/** 样片 webm 里均匀取几帧（480 宽的小样片，原尺寸就够看清字体和颜色） */
async function videoFrames(path: string, fractions: number[]): Promise<AgentImagePart[]> {
  const video = document.createElement('video')
  video.muted = true
  video.preload = 'auto'
  video.src = window.desktop.toMediaUrl(path)
  const out: AgentImagePart[] = []
  try {
    if (!(await waitEvent(video, 'loadeddata', 6000)) || !Number.isFinite(video.duration) || video.duration <= 0) return out
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(2, video.videoWidth)
    canvas.height = Math.max(2, video.videoHeight)
    const ctx = canvas.getContext('2d')
    if (!ctx) return out
    for (const f of fractions) {
      video.currentTime = Math.min(video.duration - 0.05, Math.max(0, video.duration * f))
      if (!(await waitEvent(video, 'seeked', 3000))) continue
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      const url = canvas.toDataURL('image/jpeg', 0.8)
      out.push({ mime: 'image/jpeg', data: url.slice(url.indexOf(',') + 1) })
    }
  } catch (error) {
    previewLog.warn('mcp', '风格样片取帧失败', { path, detail: error instanceof Error ? error.message : String(error) })
  } finally {
    video.removeAttribute('src')
    video.load()
  }
  return out
}

async function posterImage(path: string): Promise<AgentImagePart[]> {
  try {
    const response = await fetch(window.desktop.toMediaUrl(path))
    if (!response.ok) return []
    const blob = await response.blob()
    return [{ mime: blob.type === 'image/png' ? 'image/png' : 'image/jpeg', data: await blobToBase64(blob) }]
  } catch {
    return []
  }
}

async function styleImages(style: StyleReference): Promise<AgentImagePart[]> {
  const frames = style.video ? await videoFrames(style.video, [0.2, 0.5, 0.8]) : []
  return frames.length ? frames : style.poster ? posterImage(style.poster) : []
}

// ── 工具 ────────────────────────────────────────────────────────────────

type Capture = (timesSec: number[]) => Promise<AgentToolResult>

async function show(args: Args, capture: Capture): Promise<AgentToolResult> {
  const live = liveItems()
  if (!live.length) {
    return json({ ok: true, message: '现在没有要核对的风格组件（没用风格编排工具，或者组件都已经删掉 / 重做了）', 组件: [] })
  }
  const asked = Array.isArray(args.ids) ? args.ids.map(String) : typeof args.ids === 'string' ? [args.ids] : []
  let picked: Array<{ item: Item; landing: Landing }>
  if (asked.length) {
    picked = live.filter(({ item }) => asked.includes(item.id))
    const missing = asked.filter((id) => !live.some(({ item }) => item.id === id))
    if (!picked.length) return fail(`没有这几处：${missing.join('、')}（组件被重做后编号会变，不传 ids 就给还没看的）`, { 现在的组件: live.slice(0, 12).map(({ item }) => brief(item)) })
  } else {
    // 先给判过「不合适」、改过之后还没再看的，再给没看过的
    const recheck = live.filter(({ item }) => item.verdict === 'unfit' && (!item.shownAt || (item.unfitAt ?? 0) >= item.shownAt))
    const fresh = live.filter(({ item }) => !item.shownAt)
    picked = [...recheck, ...fresh.filter((entry) => !recheck.includes(entry))]
    if (!picked.length) {
      const left = pending()
      return json({
        ok: true,
        message: left.length
          ? `每一处都看过了，还有 ${left.length} 处没判「合适」：action:"verdict" 给结论；想再看某几处传 ids`
          : '每一处都看过、判过「合适」了，可以导出',
        组件: live.map(({ item }) => brief(item))
      })
    }
  }
  picked = picked.slice(0, SHOW_BATCH)
  const times = [...new Set(picked.map(({ item }) => item.lookSec))]
  const shot = await capture(times)
  let shots: Array<{ timeSec?: number }> = []
  try {
    const parsed = JSON.parse(shot.content) as { ok?: boolean; shots?: Array<{ timeSec?: number }>; message?: string }
    shots = parsed.ok ? (parsed.shots ?? []) : []
  } catch {
    shots = []
  }
  const imageAt = new Map<number, AgentImagePart>()
  shots.forEach((entry, index) => {
    const image = shot.images?.[index]
    if (image && typeof entry.timeSec === 'number') imageAt.set(r2(entry.timeSec), image)
  })
  const images: AgentImagePart[] = []
  const order: string[] = []
  const now = Date.now()
  const project = useEditor.getState().project
  for (const time of times) {
    const image = imageAt.get(r2(time))
    const ids = picked.filter(({ item }) => item.lookSec === time).map(({ item }) => item.id)
    if (image) {
      images.push(image)
      order.push(`第 ${images.length} 张 = ${ids.join('、')}（${time}s）`)
    }
  }
  for (const { item } of picked) {
    item.shownAt = now
    item.shownProject = project
  }
  // 第一次看这次落地的组件时，附上这个风格的样片截图（自己设计替换件时照它做）
  const landingsShown = [...new Set(picked.map(({ landing }) => landing))]
  let styleNote: Record<string, unknown> | undefined
  for (const landing of landingsShown) {
    if (landing.styleShown || !landing.style) continue
    landing.styleShown = true
    const refImages = await styleImages(landing.style).catch(() => [] as AgentImagePart[])
    const from = images.length + 1
    images.push(...refImages)
    styleNote = {
      技能: landing.style.skill,
      风格: `${landing.style.styleId} ${landing.style.name}`,
      ...(landing.style.desc ? { 一句话: landing.style.desc } : {}),
      ...(landing.style.recipeHead ? { 配方开头: landing.style.recipeHead } : {}),
      ...(refImages.length ? { 样片截图: `第 ${from}–${images.length} 张是这个风格的样片：自己设计替换件时照它的字体气质、颜色、线条粗细和有没有底板` } : {}),
      配方全文: `load_skill({ name: "${landing.style.skill}", ref: "${landing.style.styleId}" })`
    }
    break
  }
  const left = liveItems().filter(({ item }) => !item.shownAt).length
  previewLog.log('mcp', 'info', '风格组件核对：给外部 Agent 看', { 处: picked.length, 图: images.length, 还没看: left })
  return {
    content: JSON.stringify({
      ok: true,
      message:
        `这次看 ${picked.length} 处${left ? `（还有 ${left} 处没看，看完这批再 show）` : ''}。逐张看：画面上这个组件画的、写的，和这一刻的原话对不对得上` +
        '（讲的是 A 就该是 A；示例字、无关的数字、别的题材的图形、和这句话意思不沾边的演示都算不合适），字读不读得清、挡没挡脸。' +
        '看完 action:"verdict" 逐处给结论 fit / unfit，note 写一句理由。',
      这次看的: picked.map(({ item }) => brief(item)),
      ...(order.length ? { 图片顺序: order } : { 抓帧: '这次没抓到画面（离屏合成失败），按「是什么」和「原话」判断' }),
      ...(styleNote ? { 风格参照: styleNote } : {})
    }),
    images,
    visionPrompt: '逐张对照「这次看的」里同一处的原话：组件画的、写的和这句话意思对不对得上，有没有示例内容残留，字清不清楚、挡没挡脸。'
  }
}

/** 这一刻在哪条口播片段上、相对它起点几秒（给 add_motion 的写法） */
function placeAt(sec: number, until: number): string {
  const project = useEditor.getState().project
  const timeline = getTimeline(project)
  const fps = Math.max(1, project.fps)
  const host = resolveHost(project, timeline, '')
  const frame = Math.round(sec * fps)
  const clip = 'error' in host ? undefined : host.clips.find((c) => c.startFrame <= frame && clipEndFrame(c) > frame)
  const dur = r2(Math.max(1, until - sec))
  return clip
    ? `add_motion({ "motionId": 存下来的 id, "clipId": "${clip.id}", "startOffsetSeconds": ${r2(sec - clip.startFrame / fps)}, "durationSeconds": ${dur} })`
    : `add_motion({ "motionId": 存下来的 id, "clipId": 这一刻的口播片段（read_timeline 查）, "startOffsetSeconds": 相对它起点的秒数, "durationSeconds": ${dur} })`
}

function fixSteps(item: Item, landing: Landing): string {
  const design =
    `用 motion_design 照这个风格的样子设计一个（action:"guide" 读写法 → "write" 写透明底的动效，内容照原话「${item.line.slice(0, 30)}」，` +
    '字体气质、颜色、线条粗细照 show 给的帧和风格样片 → "render" 看图，background:"video" 再看一次 → "save" 拿 id）→ ' +
    `${placeAt(item.sec, item.untilSec)} → capture_preview 看`
  if (item.source === 'plan') {
    return (
      `${item.id}（编排第 ${item.step} 步 ${item.type}，${item.sec}s）：① 这个风格里有意思更贴的组件，就在 plan 里换掉第 ${item.step} 步的组件 / 按原话改字段，` +
      `再调一次 ${landing.tool} 落地（整段重做，其它步骤照旧写上）；② 风格里没有贴的，把第 ${item.step} 步从 plan 里删掉（或换成 keyword）重新落地，再${design}。` +
      '重新落地后组件编号会变，show 新的那一处再判'
    )
  }
  if (item.source === 'clip') {
    return (
      `${item.id}（片段 ${item.clipId}，${item.sec}s）：只是字不对就 set_packaging_params({ clipId: "${item.clipId}", params }) 按原话改；` +
      `整个不贴就 delete_clip 删掉它，再${design}。改完 show 这一处再判`
    )
  }
  return `${item.id}（${item.sec}s）：先认出是哪个组件（read_timeline 看这一刻的片段，或对照编排），改字、换组件，或删掉后${design}。改完 show 这一处再判`
}

function verdict(args: Args): AgentToolResult {
  const raw = Array.isArray(args.items) ? args.items : typeof args.id === 'string' ? [{ id: args.id, verdict: args.verdict, note: args.note }] : []
  if (!raw.length) return fail('items 写 [{ id, verdict: "fit" | "unfit", note }]（id 是 show 返回的 c…）')
  const live = liveItems()
  const project = useEditor.getState().project
  const done: string[] = []
  const errors: string[] = []
  const fixes: string[] = []
  for (const entry of raw) {
    const one = (entry ?? {}) as Args
    const id = typeof one.id === 'string' ? one.id.trim() : ''
    const v = one.verdict === 'fit' || one.verdict === 'unfit' ? one.verdict : null
    const note = typeof one.note === 'string' ? one.note.trim().slice(0, 200) : ''
    const hit = live.find(({ item }) => item.id === id)
    if (!hit) {
      errors.push(`${id || '（没写 id）'}：没有这一处（组件被重做后编号会变，show 看现在的）`)
      continue
    }
    if (!v) {
      errors.push(`${id}：verdict 写 fit 或 unfit`)
      continue
    }
    const { item, landing } = hit
    if (!item.shownAt) {
      errors.push(`${id}：还没看过这一处，先 show（传 ids: ["${id}"]）`)
      continue
    }
    if (v === 'fit' && item.verdict === 'unfit') {
      const changed = item.unfitProject !== undefined && item.shownProject !== item.unfitProject && (item.shownAt ?? 0) > (item.unfitAt ?? 0)
      if (!changed) {
        errors.push(`${id}：之前判了不合适，要改过之后再 show 看一次才能判合适`)
        continue
      }
    }
    item.verdict = v
    item.note = note || undefined
    if (v === 'unfit') {
      item.unfitAt = Date.now()
      item.unfitProject = project
      fixes.push(fixSteps(item, landing))
    }
    done.push(`${id} ${v === 'fit' ? '合适' : '不合适'}`)
  }
  const left = pending()
  const unseen = left.filter(({ item }) => !item.shownAt).length
  previewLog.log('mcp', 'info', '风格组件核对：结论', { 记下: done.length, 出错: errors.length, 还没合适: left.length })
  return json({
    ok: errors.length === 0 || done.length > 0,
    记下了: done,
    ...(errors.length ? { 没记上: errors } : {}),
    ...(fixes.length ? { 怎么改: fixes } : {}),
    还没合适: left.length,
    message: left.length
      ? `还有 ${left.length} 处没判「合适」${unseen ? `（其中 ${unseen} 处还没看，接着 show）` : ''}：不合适的按「怎么改」改完，show 再看、再判`
      : '风格组件都核对完了，可以导出'
  })
}

export async function reviewStyleComponentsTool(args: Args, capture: Capture): Promise<AgentToolResult> {
  const action = typeof args.action === 'string' ? args.action.trim() : 'list'
  if (action === 'show') return show(args, capture)
  if (action === 'verdict') return verdict(args)
  if (action === 'list') {
    const live = liveItems()
    return json({
      ok: true,
      组件: live.map(({ item }) => brief(item)),
      还没合适: pending().length,
      message: live.length ? '还没看的先 show，看过的 verdict 给结论' : '现在没有要核对的风格组件'
    })
  }
  return fail('action 写 show / verdict / list')
}

/** export_video 之前：还有风格组件没判「合适」就挡回去（返回挡回去的结果 JSON；放行返回 null） */
export function componentReviewBlock(skip: boolean): string | null {
  const left = pending()
  if (!left.length) return null
  if (skip) {
    previewLog.log('mcp', 'info', '风格组件核对：外部 Agent 传了 skipComponentReview，放行导出', { 还没合适: left.length })
    return null
  }
  previewLog.count('mcp.guard.styleComponents')
  const unseen = left.filter(({ item }) => !item.shownAt).length
  return JSON.stringify({
    ok: false,
    blocked: true,
    message:
      `还没导出：剪辑风格自带的组件还有 ${left.length} 处没核对成「合适」${unseen ? `（${unseen} 处还没看）` : ''}。` +
      '风格的 MG / 动效是按样片的示例内容做的，直接用常常和这期说的话对不上。先 review_style_components({ "action": "show" }) 看，' +
      'verdict 给结论，不合适的改掉（换本风格更贴的组件、按原话改字，或用 motion_design 照风格设计一个）再导出。' +
      '用户明确说过不用核对、就这样导时，export_video 传 skipComponentReview:true。',
    还没合适: left.slice(0, 8).map(({ item }) => brief(item))
  })
}

/** app_status 里的一节（没有要核对的组件返回 null） */
export function componentReviewStatus(): Record<string, unknown> | null {
  const live = liveItems()
  if (!live.length) return null
  const fit = live.filter(({ item }) => item.verdict === 'fit').length
  const unfit = live.filter(({ item }) => item.verdict === 'unfit').length
  const unseen = live.filter(({ item }) => !item.shownAt).length
  return {
    组件: live.length,
    合适: fit,
    不合适: unfit,
    还没看: unseen,
    ...(fit < live.length ? { 下一步: 'review_style_components show 看、verdict 判；没判完 export_video 会挡回来' } : {})
  }
}

/** 换工程时清掉（组件清单跟着工程走） */
export function resetStyleReview(): void {
  landings = []
}
