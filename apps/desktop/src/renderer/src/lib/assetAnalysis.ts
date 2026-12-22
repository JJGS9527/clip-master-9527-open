/**
 * 素材的理解结论（AI 看过画面 / 听过声音之后的那几句话）：读、写、判断还能不能用、老工程迁移。
 *
 * 数据存在 `asset.analysis` 上，跟着工程存盘（schema 和「为什么要落盘」见 project-schema 的 AssetAnalysisSchema）。
 *
 * ## 命中规则
 *
 * 只认素材 id + 时长指纹（sourceSec，见 {@link sameSource}），**不认**下面这些（以前的缓存键里都有，结果几乎每次都对不上）：
 * - 路径：保存时生成 / 下载的素材会被收进工程文件夹、去水印会换成副本，路径变了画面没变；
 * - 品类（categoryHint）：模型每次随手填，换个会话填的就不一样；
 * - 抽帧设置：改了疏密不等于画面变了。真要按新设置重看，由模型显式传 force。
 *
 * ## 为什么还有一层内存（{@link MEMO}）
 *
 * 只为兜一种情况：**撤销**。撤销是把整份工程换回旧快照（见 history.ts），旧快照里没有后来才写进去的结论 ——
 * 用户撤掉一刀，AI 刚花钱看完的几十条素材也跟着没了。内存层记着本次打开以来写过 / 读到的结论，
 * 素材上没有时拿它补；保存时还没补回素材上的，随工作区状态一起存（{@link exportInspectCache}），下次打开再迁回素材上。
 */
import { AssetAnalysisSchema, type Asset, type AssetAnalysis, type AssetAudioNote, type AssetVisualAnalysis, type Project } from '@kb/project-schema'
import { previewLog } from '@kb/preview-engine'
import { rebaseAssetsInHistory, useEditor } from '../store'
import { skipNextHistory } from './history'
import { skipNextDirty } from './projectDirtyFlag'

/** 素材 id → 本次打开以来写过 / 读到的结论（见文件头：兜撤销） */
const MEMO = new Map<string, AssetAnalysis>()

/** 每条素材最多存几段听感（同一段重听是替换，不累加） */
const AUDIO_NOTES_MAX = 8

/** 已经在日志里报过「换过文件、结论作废」的（每轮附在消息末尾的那行也会读结论，不能每轮记一遍） */
const reportedStale = new Set<string>()

/**
 * 素材现在的时长和当时看 / 听的时候对得上吗。对不上 = 重新链接到了另一个文件，结论作废。
 *
 * 只比视频和音频：图片的 durationSec 是放上轨的默认时长（打开老工程时还会被补成 5 秒），和画面内容无关。
 * 用时长不用帧数：改工程帧率会重算 durationFrames（见 fpsConform），秒数不变。
 */
function sameSource(asset: Asset, sourceSec: number | undefined): boolean {
  if (sourceSec === undefined || asset.kind === 'image') return true
  const now = asset.durationSec ?? 0
  if (!(now > 0) || !(sourceSec > 0.05)) return true
  const same = Math.abs(now - sourceSec) <= Math.max(0.5, now * 0.02)
  if (!same && !reportedStale.has(`${asset.id}|${sourceSec}`)) {
    reportedStale.add(`${asset.id}|${sourceSec}`)
    previewLog.log('agent', 'info', '素材时长和当时理解时对不上（换过文件了），存下来的结论不再用', {
      素材: asset.name,
      当时秒: sourceSec,
      现在秒: now
    })
  }
  return same
}

/**
 * 这条素材现在该用的结论：素材上的为主，素材上没有的部分（被撤销冲掉了）用内存里的补；
 * 两边都有画面结论时取后看的那份（撤销可能换回一份 force 重看之前的旧结论）。
 */
function analysisOf(asset: Asset): AssetAnalysis | undefined {
  const own = asset.analysis
  const memo = MEMO.get(asset.id)
  if (!memo || memo === own) return own
  if (!own) return memo
  const visual =
    own.visual && memo.visual ? (memo.visual.createdAt > own.visual.createdAt ? memo.visual : own.visual) : (own.visual ?? memo.visual)
  // 听感按「最近一条是什么时候听的」比：撤销换回来的旧列表少了后来听的那几段
  const audio =
    own.audio?.length && memo.audio?.length
      ? lastHeard(memo.audio) > lastHeard(own.audio)
        ? memo.audio
        : own.audio
      : own.audio?.length
        ? own.audio
        : memo.audio
  return { version: 1, ...(visual ? { visual } : {}), ...(audio?.length ? { audio } : {}) }
}

function lastHeard(notes: AssetAudioNote[]): string {
  return notes.reduce((latest, note) => (note.createdAt > latest ? note.createdAt : latest), '')
}

/** 素材上那份和该用的那份不一样（被撤销冲掉 / 换回了旧的）：返回该用的那份，一样就是 undefined */
function driftOf(asset: Asset): AssetAnalysis | undefined {
  const merged = analysisOf(asset)
  if (!merged || merged === asset.analysis) return undefined
  if (!merged.visual && !merged.audio?.length) return undefined
  const own = asset.analysis
  return !own || merged.visual !== own.visual || merged.audio !== own.audio ? merged : undefined
}

/** 这条素材能直接用的画面结论；没看过、或换过文件了返回 undefined */
export function savedVisual(asset: Asset): AssetVisualAnalysis | undefined {
  const visual = analysisOf(asset)?.visual
  if (!visual?.description.trim()) return undefined
  return sameSource(asset, visual.sourceSec) ? visual : undefined
}

/** 这条素材存着的听感（换过文件的去掉） */
export function savedAudioNotes(asset: Asset): AssetAudioNote[] {
  return (analysisOf(asset)?.audio ?? []).filter((note) => note.note.trim() && sameSource(asset, note.sourceSec))
}

/**
 * 能拿来回答「[startSec, endSec] 这一段听起来怎样」的那条听感：当时听的那段把这段包住了就算（取最近听的）。
 * 包住就够：听感说的是整段的内容、情绪、音质，截其中一小段问，结论不会变。
 */
export function findAudioNote(asset: Asset, startSec: number, endSec: number): AssetAudioNote | undefined {
  return savedAudioNotes(asset)
    .filter((note) => note.startSec <= startSec + 0.25 && note.startSec + note.seconds >= endSec - 0.5)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
}

function write(assetId: string, next: AssetAnalysis): void {
  MEMO.set(assetId, next)
  useEditor.getState().patchAssetAnalysis(assetId, next)
}

function currentAsset(assetId: string): Asset | undefined {
  return useEditor.getState().project.assets.find((asset) => asset.id === assetId)
}

/** 看完画面：写进素材（同一条素材原有的听感保留） */
export function saveVisual(assetId: string, visual: AssetVisualAnalysis): void {
  const asset = currentAsset(assetId)
  if (!asset) return
  const audio = analysisOf(asset)?.audio
  write(assetId, { version: 1, visual, ...(audio?.length ? { audio } : {}) })
}

/** 听完一段：写进素材。同一段（起点、时长都差不多）重听替换旧的，其它段保留，最多留 {@link AUDIO_NOTES_MAX} 段 */
export function saveAudioNote(assetId: string, note: AssetAudioNote): void {
  const asset = currentAsset(assetId)
  if (!asset) return
  const base = analysisOf(asset)
  const others = (base?.audio ?? []).filter(
    (item) => !(Math.abs(item.startSec - note.startSec) < 0.25 && Math.abs(item.seconds - note.seconds) < 0.5)
  )
  write(assetId, { version: 1, ...(base?.visual ? { visual: base.visual } : {}), audio: [...others, note].slice(-AUDIO_NOTES_MAX) })
}

/** 结论只剩内存里那份（素材上的被撤销冲掉了）：补回素材上，下次保存跟着工程走 */
export function reattachAnalysis(asset: Asset): void {
  const drift = driftOf(asset)
  if (drift) write(asset.id, drift)
}

/** 末尾那行「关键词：…」的位置（没有返回 -1）。模型偶尔不换行直接接在句尾，所以取最后一次出现的位置 */
function keywordMark(description: string): number {
  return Math.max(description.lastIndexOf('关键词：'), description.lastIndexOf('关键词:'))
}

/** 从描述末尾的「关键词：」拆出词（顿号 / 逗号 / 分号分隔） */
export function keywordsOf(description: string): string[] {
  const at = keywordMark(description)
  if (at < 0) return []
  const line = description.slice(at + 4).split(/\r?\n/)[0] ?? ''
  const words = line
    .split(/[、,，;；/]+/)
    .map((word) => word.replace(/[。.！!「」"'\s]+$/g, '').trim())
    .filter(Boolean)
  return [...new Set(words)].slice(0, 12)
}

/** 给模型看的一句话摘要（list_assets 用，画面结论和听感都走它）：去掉关键词那行、压成一行、截到 max 字 */
export function gistOf(description: string, max = 70): string {
  const at = keywordMark(description)
  const body = (at < 0 ? description : description.slice(0, at)).replace(/\s+/g, ' ').trim()
  const chars = [...body]
  return chars.length > max ? `${chars.slice(0, max).join('')}…` : body
}

/** 有画面结论的素材：assetId → 描述（画面设计、B-roll 规划、短视频风格按它给台词配素材） */
export function inspectedDescriptions(): Map<string, string> {
  const out = new Map<string, string>()
  for (const asset of useEditor.getState().project.assets) {
    const visual = savedVisual(asset)
    if (visual) out.set(asset.id, visual.description)
  }
  return out
}

/**
 * 每轮附在消息末尾的一行（见 agentRun 的 tailContext）：素材库里多少条画面素材已经有结论。
 *
 * 只在**有**结论时才说：目的是让模型别把看过的再看一遍。一条都没看过时不出这一行 ——
 * 「还有 68 条没看过」会把只想改字幕的模型也推去花钱看素材。
 */
export function libraryUnderstandingLine(project: Project = useEditor.getState().project): string {
  let pictures = 0
  let seen = 0
  for (const asset of project.assets) {
    if (asset.kind !== 'video' && asset.kind !== 'image') continue
    pictures += 1
    if (savedVisual(asset)) seen += 1
  }
  if (!seen) return ''
  return (
    `素材库：${pictures} 条画面素材里 ${seen} 条已有画面理解结论（存在工程里，list_assets 看摘要，直接用，不要再 inspect_assets 重看）` +
    (seen < pictures ? `，其余 ${pictures - seen} 条没看过` : '')
  )
}

// ── 随工作区状态存的那份 + 老工程迁移（projectSessionParts.ts 的 'inspect' 部分）──

type SessionData = { version: 2; analyses: Record<string, AssetAnalysis> }

/**
 * 保存时随工作区状态写的：只剩「内存里有、素材上没有」的结论（被撤销冲掉、还没补回素材上的）。
 * 正常情况下结论都在 asset.analysis 上，这里返回 undefined，存档里就没有这一块。
 */
export function exportInspectCache(project: Project): SessionData | undefined {
  const analyses: Record<string, AssetAnalysis> = {}
  for (const asset of project.assets) {
    const drift = driftOf(asset)
    if (drift) analyses[asset.id] = drift
  }
  return Object.keys(analyses).length ? { version: 2, analyses } : undefined
}

/**
 * 老版本（结论还没存进 asset.analysis 时）随工作区状态存的 inspect_assets 缓存条目 → 画面结论。
 *
 * 老格式是 `{ key, path, entry }`，键是「assetId|路径|抽帧签名|品类」。拆出当时的抽帧签名和品类只做记录；
 * 老版本还原时把「抽帧间隔秒」「抽帧方式」丢了，存过一次的工程里就没有这两项，这里有就带上，没有就不写。
 */
function legacyVisual(item: unknown): { assetId: string; visual: AssetVisualAnalysis } | null {
  if (!item || typeof item !== 'object') return null
  const { key, path, entry } = item as { key?: unknown; path?: unknown; entry?: Record<string, unknown> }
  if (!entry || typeof entry !== 'object') return null
  const assetId = entry.assetId
  const description = typeof entry.描述 === 'string' ? entry.描述.trim() : ''
  if (typeof assetId !== 'string' || !assetId || !description) return null
  let sig: string | undefined
  let hint: string | undefined
  if (typeof key === 'string' && typeof path === 'string' && key.startsWith(`${assetId}|${path}|`)) {
    const rest = key.slice(`${assetId}|${path}|`.length)
    const bar = rest.indexOf('|')
    sig = (bar < 0 ? rest : rest.slice(0, bar)) || undefined
    hint = bar < 0 ? undefined : rest.slice(bar + 1) || undefined
  }
  const every = Number(entry.抽帧间隔秒)
  const way = typeof entry.抽帧方式 === 'string' ? entry.抽帧方式 : ''
  const mode = way.includes('句') ? 'sentence' : every > 0 ? 'interval' : sig === '1' ? 'single' : undefined
  const sourceSec = Number(entry.时长秒)
  const keywords = keywordsOf(description)
  return {
    assetId,
    visual: {
      // 老缓存没记是哪个模型看的
      provider: 'unknown',
      modelId: 'unknown',
      ...(mode ? { mode } : {}),
      frames: Math.max(0, Math.round(Number(entry.抽帧数) || 0)),
      ...(every > 0 ? { everySec: every } : {}),
      ...(sig ? { samplingSig: sig === '1' ? 'single' : sig } : {}),
      ...(hint ? { hint } : {}),
      ...(sourceSec > 0 ? { sourceSec } : {}),
      description,
      ...(keywords.length ? { keywords } : {}),
      // 老缓存没记时间：空串 = 不知道（返回给模型时不写「看的时间」）
      createdAt: ''
    }
  }
}

/** 存档里工作区状态的 'inspect' 那块 → assetId → 结论（新老两种格式都认，认不出的条目跳过） */
function parseStored(raw: unknown): Map<string, AssetAnalysis> {
  const out = new Map<string, AssetAnalysis>()
  if (Array.isArray(raw)) {
    // 老格式：同一条素材可能有好几条（品类、抽帧设置不同），后写进去的在后面，取最后一条
    for (const item of raw) {
      const found = legacyVisual(item)
      if (found) out.set(found.assetId, { version: 1, visual: found.visual })
    }
    return out
  }
  if (!raw || typeof raw !== 'object') return out
  const data = raw as Partial<SessionData>
  if (data.version !== 2 || !data.analyses || typeof data.analyses !== 'object') return out
  for (const [assetId, value] of Object.entries(data.analyses)) {
    const parsed = AssetAnalysisSchema.safeParse(value)
    if (parsed.success && (parsed.data.visual || parsed.data.audio?.length)) out.set(assetId, parsed.data)
  }
  return out
}

/**
 * 打开 / 新建工程时调（projectSessionParts.ts 的 'inspect' 部分）：换工程了，内存层清空重来；
 * 存档的工作区状态里有结论（老版本的 inspect 缓存、或被撤销冲掉没补回的），迁进对应素材的 asset.analysis ——
 * **只补素材上还没有的那部分**；素材上已有画面结论的，除非存档里那份是后看的，否则以素材上的为准。返回迁进去的素材条数。
 *
 * 迁移不算用户修改（不进撤销、不标脏）：打开工程后什么都没做，关窗口不该问要不要保存。
 * 不存的话下次打开再迁一遍，存档里那块还在，不会丢。
 */
export function restoreInspectCache(raw: unknown, project: Project): number {
  MEMO.clear()
  reportedStale.clear()
  const stored = parseStored(raw)
  const byId = new Map(project.assets.map((asset) => [asset.id, asset]))
  const patches = new Map<string, AssetAnalysis>()
  let dropped = 0
  for (const [assetId, incoming] of stored) {
    const asset = byId.get(assetId)
    if (!asset) {
      dropped += 1
      continue
    }
    const own = asset.analysis
    const candidate = incoming.visual && sameSource(asset, incoming.visual.sourceSec) ? incoming.visual : undefined
    // 和 analysisOf 同一个规则：两边都有取后看 / 后听的（老缓存没有时间，素材上有就用素材上的）
    const visual =
      own?.visual && candidate ? (candidate.createdAt > own.visual.createdAt ? candidate : own.visual) : (own?.visual ?? candidate)
    const heard = incoming.audio?.filter((note) => sameSource(asset, note.sourceSec)) ?? []
    const audio =
      own?.audio?.length && heard.length
        ? lastHeard(heard) > lastHeard(own.audio)
          ? heard
          : own.audio
        : own?.audio?.length
          ? own.audio
          : heard
    if (visual === own?.visual && (audio === own?.audio || !audio.length)) continue
    patches.set(assetId, { version: 1, ...(visual ? { visual } : {}), ...(audio.length ? { audio } : {}) })
  }
  if (patches.size) {
    // 历史里更早的快照也补上：撤销一步不该把迁进来的素材理解又弄丢（见 history.ts rebaseHistory）
    rebaseAssetsInHistory('素材理解迁入', (asset) => {
      const next = patches.get(asset.id)
      return next && asset.analysis !== next ? { analysis: next } : null
    })
    skipNextHistory()
    skipNextDirty()
    useEditor.setState((state) => ({
      project: {
        ...state.project,
        assets: state.project.assets.map((asset) => {
          const next = patches.get(asset.id)
          return next ? { ...asset, analysis: next } : asset
        })
      }
    }))
    previewLog.log('agent', 'info', '存档里的素材理解结论已迁进素材（以后跟着工程存，不用再看）', {
      迁入: patches.size,
      存档里: stored.size,
      素材已不在: dropped || undefined,
      格式: Array.isArray(raw) ? '老版本 inspect 缓存' : '工作区状态'
    })
  }
  // 从存档里读到的结论也进内存层：撤销冲掉素材上那份时照样能补回来
  for (const asset of useEditor.getState().project.assets) if (asset.analysis) MEMO.set(asset.id, asset.analysis)
  return patches.size
}
