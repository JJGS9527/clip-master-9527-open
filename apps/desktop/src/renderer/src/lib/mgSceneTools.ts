/**
 * 对话 agent 的 MG 场景工具：write / preview / render / list / read / reference。
 *
 * 场景是 AI 写的 HTML 动画（见 main/mgScene.ts 与 resources/mg/*）。这里负责把工具参数翻译成 IPC，
 * 把诊断整理成模型看得懂的话，并在渲染完成后把视频作为素材放上时间线（接在末尾 / 指定位置 / 替换旧片段）。
 *
 * 放轨相关的几个函数在 agentTools.ts 里（和 place_asset 共用一套规矩），通过 deps 传进来，
 * 不反向 import，避免两个模块互相引用。
 */
import { clipEndFrame, findDetachedAudioClips, getTimeline, type Asset, type Clip } from '@kb/project-schema'
import { recordNative } from './craft/native'
import { checkSceneContent, reusedExamples } from './craft/sceneContent'
import { previewLog } from '@kb/preview-engine'
import type { AgentImagePart } from '../../../shared/agentChat'
import type { MgAnimEvent, MgExampleEntry, MgFrameStat, MgFramesResult, MgRuntimeError, MgSceneInfo, MgSceneMeta, MgSoundDecl, MgStudioCatalog, MgStudioIssue } from '../../../shared/mgScene'
import { MG_KIT_NAMES, MG_LIBRARY_NAMES, MG_STUDIO_HTML } from '../../../shared/mgScene'
import { formatLintIssue, lintMgHtml, reviewMgFrames, type MgFrameReview } from '../../../shared/mgLint'
import { playheadOf, toolEditor as useEditor } from '../store'
import { completeAssets } from './completeAsset'
import { historyGroup } from './history'
import { prepareSceneReplacement,sceneGroups } from './sceneReplacement'
import { mgReference } from './mgSceneGuide'
import { checkSound, renderSceneSound, type SceneSoundReport } from './mgSound'
import { describeDesigned, designSound, soundSync, summarizeEvents } from './mgEvents'
import { makeLyricMotion } from './lyricMotionTools'
import type { AgentToolResult } from './agentTools'
import { pendingRenderCount, startRenderJob, waitRenderJobs } from './mgRenderJobs'

export const MG_TOOL_NAMES = new Set([
  'compose_mg_scene',
  'make_lyric_motion',
  'write_mg_scene',
  'preview_mg_scene',
  'render_mg_scene',
  'wait_mg_renders',
  'list_mg_scenes',
  'read_mg_scene',
  'mg_reference',
  'mg_data'
])

export type MgToolDeps = {
  placeAssetOnTrack: (
    assetId: string,
    trackId: string,
    startFrame: number,
    timelineId: string
  ) => { ok: true; clipId: string; startFrame: number; durationFrames: number } | { ok: false; message: string }
  resolveTargetTrack: (timelineId: string, asset: Asset, opts: { trackId?: string; trackIndex?: number }) => { trackId: string; created: boolean } | { error: string }
  trackTailFrame: (clips: Clip[], trackId: string) => number
}

type Raw = Record<string, unknown>

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined)
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

/** 运行时错误 → 一行一条，带时间点，给模型改代码用 */
function errorLines(errors: MgRuntimeError[] | undefined): string[] {
  return (errors ?? []).slice(0, 12).map((e) => `[${e.kind}${e.where ? ` ${e.where}` : ''}${typeof e.t === 'number' && e.t > 0 ? ` @${e.t}s` : ''}] ${e.message}`)
}

/** 加载诊断里值得提醒模型的地方 */
function diagnose(info: MgSceneInfo | undefined, meta: Pick<MgSceneMeta, 'duration' | 'width' | 'height' | 'designSize'>): string[] {
  if (!info) return []
  const notes: string[] = []
  const driven =
    info.seekables + info.onFrame + (info.onRender ?? 0) + info.animations + (info.registeredEnd > 0 ? 1 : 0) + (info.rafPending > 0 ? 1 : 0) + (info.timers > 0 ? 1 : 0)
  if (!driven) notes.push('没发现任何动画：GSAP 时间线要 paused 且 MG.add(tl)；或用 MG.onFrame / CSS 动画。现在渲染出来是一张静止画面')
  if (info.gsapEnd !== null && info.gsapEnd > meta.duration + 0.05) notes.push(`GSAP 动画到 ${info.gsapEnd}s 才结束，场景只有 ${meta.duration}s：后面的会被截掉（缩短动画或把 duration 调长）`)
  if (info.gsapEnd !== null && info.gsapEnd > 0 && info.gsapEnd < meta.duration * 0.45 && info.onFrame === 0 && info.animations === 0) {
    notes.push(`动画在 ${info.gsapEnd}s 就全部结束，后面 ${Math.round((meta.duration - info.gsapEnd) * 10) / 10}s 是静止画面：加停留期的微动（呼吸 / 漂浮 / 光效）或缩短 duration`)
  }
  const viewport = meta.designSize ?? meta
  if (info.viewport && (info.viewport[0] !== viewport.width || info.viewport[1] !== viewport.height)) notes.push(`页面视口 ${info.viewport[0]}×${info.viewport[1]} 和排版尺寸 ${viewport.width}×${viewport.height} 不一致（内部问题，请反馈）`)
  if (info.elements <= 1 && !info.libs.three && info.onFrame === 0) notes.push('页面几乎是空的')
  for (const w of info.warnings ?? []) notes.push(w)
  return notes
}

/** 风格模板（resources/mg/styles：_shared/bridge.js 在 window.__mgExtra.style 写下风格名）；不是风格模板返回 '' */
function styleTemplateOf(info: MgSceneInfo | undefined): string {
  const extra = info?.extra as Raw | null | undefined
  return extra && typeof extra.style === 'string' ? extra.style : ''
}

/**
 * 风格模板的「画面检查」：画面是原片逐帧画的成品，画外停着等入场的字、整屏色块转场、贴边的装饰都是原片设计，
 * DOM / 像素自检的经验规则（出框、重叠、空白、太小）只会误报，让模型去「修」原片。只留真出事的：控制台错误、图片没加载、每张都空白
 */
function styleReview(review: MgFrameReview, stats: Array<MgFrameStat | null> | undefined, labels: string[]): MgFrameReview {
  const checks = review.checks.filter((c) => /^控制台 \[error\]|图片没加载/.test(c))
  const severe = review.severe.filter((s) => /控制台|图片/.test(s))
  if (stats?.length && stats.every((s) => s?.blank)) {
    checks.unshift('每张图都是空白：原片没画出来——先看「脚本报错」「提醒」（字体 / 贴图 / 数据没加载、WebGL 用不了）')
    severe.unshift('画面全是空白')
  }
  return { checks, severe, perImage: labels.map(() => ''), visionHint: '', studio: false }
}

/** write_mg_scene 的检查时间点：开场后 ≈1 秒（短场景取 30%）+ 中段 60%（入场大多已经到位） */
function probeTimesOf(meta: Pick<MgSceneMeta, 'duration' | 'fps'>): number[] {
  const last = Math.max(0, meta.duration - 1 / meta.fps)
  const times = [Math.min(1, meta.duration * 0.3), meta.duration * 0.6].map((t) => Math.round(Math.min(last, t) * 100) / 100)
  return times.filter((t, i) => times.indexOf(t) === i)
}

function sceneSummary(meta: MgSceneMeta): Raw {
  return {
    sceneId: meta.id,
    名字: meta.name,
    版本: meta.version,
    尺寸: `${meta.width}×${meta.height}`,
    排版尺寸: meta.designSize ? `${meta.designSize.width}×${meta.designSize.height}` : undefined,
    帧率: meta.fps,
    时长秒: meta.duration,
    透明: meta.transparent || undefined
  }
}

/**
 * write / preview 返回里的「声音」一栏：声明查错 + 音效和画面动作对不对得上。
 * 一个音效都没写时，列出渲染时程序会按动作自动配哪些（模型可以直接接受，也可以照着自己写）。
 */
function soundSection(decl: MgSoundDecl | undefined, events: MgAnimEvent[] | undefined, meta: MgSceneMeta, scope?: string): unknown {
  const check = checkSound(decl, meta.duration)
  const sync = soundSync(decl, events, meta.duration)
  // 风格模板的原片声音：配乐和音效早就按画面混在一起了，不用（也不该）再按动作配
  if (decl?.music?.track && !decl.cues.length) {
    return {
      ...(check ?? {}),
      状态: `风格模板的原片声音（${decl.music.track}）：配乐 + 音效已经按画面卡好点混好，渲染时原样铺进去，不会再自动配音效`,
      改法: '不要声音：params.audio = false；垫在旁白下面压低：params.audio = -10（dB）'
    }
  }
  if (!decl?.cues.length) {
    const auto = events?.length ? designSound(events, meta.duration) : null
    const plan = auto?.cues.length ? describeDesigned(auto, events).slice(0, 8) : null
    return {
      ...(check ?? {}),
      状态: decl?.music ? '只写了配乐，还没有音效点' : '还没设计声音（MG.sfx 音效点 / MG.music 配乐，见 mg_reference topic=sound）',
      ...(plan
        ? meta.transparent
          ? { 可以自动配: `透明叠加层默认不配；render_mg_scene 传 audio:"auto" 会按动作配：${plan.join('；')}` }
          : { 渲染时会自动配: `render_mg_scene 不传 audio 就按画面动作配这些（传 audio:"none" 不要声音）：${plan.join('；')}` }
        : {}),
      ...(scope ? { 范围: scope } : {})
    }
  }
  // 分镜场景的音效点是组件按自己的动作排的：「改成 at: …」这类手写场景的建议用不上（模型也改不了 at），只留统计
  if (meta.params && typeof meta.params === 'object' && (meta.params as Raw).studio) {
    return {
      ...check,
      ...(scope ? { 范围: scope } : {}),
      ...(sync ? { 对齐: sync.对上 } : {}),
      说明: '分镜模式的音效点由组件按动作自动排、主题选音色，不用手动改；嫌多 / 嫌少：spec.sound = "sparse" / "rich"，不要声音："none"'
    }
  }
  return { ...check, ...(scope ? { 范围: scope } : {}), ...(sync ? { 对齐: sync } : {}) }
}

/** 这个场景渲染出来的素材，以及时间线上引用它们的片段 */
function sceneUsage(sceneId: string): { assets: Asset[]; clips: Array<{ clip: Clip; timelineId: string; asset: Asset }> } {
  const project = useEditor.getState().project
  const assets = project.assets.filter((a) => a.mgScene?.id === sceneId)
  const ids = new Set(assets.map((a) => a.id))
  const clips: Array<{ clip: Clip; timelineId: string; asset: Asset }> = []
  for (const tl of project.timelines) {
    for (const clip of tl.clips) {
      if (!ids.has(clip.assetId)) continue
      const asset = assets.find((a) => a.id === clip.assetId)
      if (asset) clips.push({ clip, timelineId: tl.id, asset })
    }
  }
  return { assets, clips }
}

// ---------------------------------------------------------------------------
// write
// ---------------------------------------------------------------------------

/**
 * 模板模式：write_mg_scene({ template: '示例名', params }) 直接拿内置示例当模板出片，只换文案 / 数据 / 颜色。
 *
 * 为什么要有：示例是调好的成品（排版、节奏、缓动、声音都对过），能力弱一些的模型从零写 HTML 动画
 * 很难写到这个水平，但「挑一个模板、填参数」谁都能做对。参数没传的用示例自带的，传了不认识的键会提醒。
 */
async function loadTemplate(name: string): Promise<(MgExampleEntry & { html: string }) | string> {
  const res = await window.desktop.mgSceneExample(name)
  if (!res.ok) return `${res.message}（mg_reference topic=examples 看每个模板是什么样、多大、能改哪些参数）`
  if (!('html' in res)) return `没有叫「${name}」的模板（mg_reference topic=examples 查可用的 name）`
  return res
}

/** 文本特征：英文单词 + 汉字两两一组（中文不分词，比「像不像」用二元组足够） */
function textGrams(text: string): Set<string> {
  const out = new Set<string>()
  const lower = text.toLowerCase()
  for (const word of lower.match(/[a-z][a-z0-9]+/g) ?? []) out.add(word)
  for (const run of lower.match(/[\u4e00-\u9fff]+/g) ?? []) {
    if (run.length === 1) out.add(run)
    for (let i = 0; i + 1 < run.length; i += 1) out.add(run.slice(i, i + 2))
  }
  return out
}

/**
 * 和一个场景最像的内置模板：按名字 / 说明 / 页面文字和模板标题、说明、技法的字面重合度排，同方向、同是不是叠加层的优先。
 * 自己写的场景改了几版还报错时给模型一条退路（弱一些的模型容易在同一个脚本错误里反复改）。
 */
async function nearestTemplates(text: string, meta: Pick<MgSceneMeta, 'width' | 'height' | 'transparent'>, limit = 2): Promise<MgExampleEntry[]> {
  const res = await window.desktop.mgSceneExample().catch(() => null)
  if (!res?.ok || !('list' in res)) return []
  const want = textGrams(text)
  if (!want.size) return []
  const portrait = meta.height > meta.width
  return res.list
    .map((entry) => {
      const have = textGrams(`${entry.name.replace(/-/g, ' ')} ${entry.title} ${entry.summary} ${(entry.tags ?? []).join(' ')}`)
      let shared = 0
      for (const gram of want) if (have.has(gram)) shared += 1
      const score =
        (have.size ? shared / Math.sqrt(want.size * have.size) : 0) +
        ((entry.height > entry.width) === portrait ? 0.05 : 0) +
        (Boolean(entry.transparent) === Boolean(meta.transparent) ? 0.05 : -0.3)
      return { entry, shared, score }
    })
    .filter((item) => item.shared > 0 && item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.entry)
}

/** 模板参数的说明：键 → 示例值（太长的截短），有参数说明（风格模板）的带上「填什么 / 字数限制」，让模型知道能改什么 */
function templateParamGuide(params: Record<string, unknown> | undefined, docs?: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(params ?? {})) {
    const text = typeof value === 'string' ? value : JSON.stringify(value)
    const shown = text.length > 90 ? `${text.slice(0, 90)}…（${Array.isArray(value) ? `数组，${value.length} 项` : typeof value}）` : text
    out[key] = docs?.[key] ? `${shown} —— ${docs[key]}` : shown
  }
  return out
}

async function writeScene(args: Raw): Promise<AgentToolResult> {
  const state = useEditor.getState()
  const project = state.project
  const templateName = str(args.template)
  let template: (MgExampleEntry & { html: string }) | null = null
  if (templateName && !(typeof args.html === 'string' && args.html.trim())) {
    const loaded = await loadTemplate(templateName)
    if (typeof loaded === 'string') return fail(loaded)
    template = loaded
  }
  const html = template ? template.html : typeof args.html === 'string' ? args.html : ''
  if (!html.trim()) return fail('html 是空的：要写场景代码，或传 template 用内置模板（mg_reference topic=examples 查）')
  // 静态检查：保存前把代码过一遍（联网地址、库名、时间线没登记、顶层变量撞名…）。只提醒，照样保存；模板是调好的，不查。
  // 附带的 .js / .css 一起查联网地址和库名（当模块 / 样式并进来：它们的顶层声明不和页面里的混在一起比）
  const extraSources = (Array.isArray(args.files) ? (args.files as Raw[]) : [])
    .filter((f) => typeof f.text === 'string' && /\.(m?js|css)$/i.test(str(f.name)))
    .map((f) => (/\.css$/i.test(str(f.name)) ? `<style>${String(f.text)}</style>` : `<script type="module">${String(f.text)}</script>`))
  const lint = template ? [] : lintMgHtml([html, ...extraSources].join('\n'), { libs: MG_LIBRARY_NAMES, kits: MG_KIT_NAMES })
  const sceneId = str(args.sceneId) || undefined
  // 改场景时没传的 name / duration / params / assets 沿用上一版（只改代码是最常见的修改）
  let previous: MgSceneMeta | null = null
  if (sceneId) {
    const prev = await window.desktop.mgSceneRead(sceneId)
    if (!prev.ok) return fail(`${prev.message}（要新建就别传 sceneId）`)
    previous = prev.meta
  }
  const previousParams: Raw = (previous?.params ?? {}) as Raw
  const name = str(args.name) || previous?.name || template?.title || ''
  const duration = num(args.duration) ?? previous?.duration ?? template?.duration
  if (!name) return fail('要给场景起个名字（name）')
  if (duration === undefined || duration <= 0) return fail('要给场景时长 duration（秒）')
  const hasParams = Boolean(args.params && typeof args.params === 'object')
  const hasAssets = Boolean(args.assets && typeof args.assets === 'object')
  // 模板：示例自带的参数垫底，传了的覆盖（数组整体替换）
  const templateNotes: string[] = []
  let width = num(args.width)
  let height = num(args.height)
  if (template && width && !height) height = Math.round(width * template.height / template.width)
  if (template && height && !width) width = Math.round(height * template.width / template.height)
  if (template) {
    const known = new Set(Object.keys(template.params ?? {}))
    const unknown = hasParams ? Object.keys(args.params as Raw).filter((key) => !known.has(key)) : []
    if (unknown.length) templateNotes.push(`模板「${template.name}」不认识这些参数：${unknown.join('、')}（能改的：${[...known].join('、') || '没有'}），它们不会起作用`)
    const wantW = width ?? previous?.width
    const wantH = height ?? previous?.height
    if ((wantW && wantW !== template.width) || (wantH && wantH !== template.height)) {
      const same = wantW && wantH ? Math.abs(wantW / wantH - template.width / template.height) < 0.02 : true
      if (!same) templateNotes.push(`模板按 ${template.width}×${template.height} 排版，换成 ${wantW ?? template.width}×${wantH ?? template.height} 会错位：preview_mg_scene 看清楚，或换一个同方向的模板`)
    }
    if (!wantW && !wantH && Math.abs(project.width / project.height - template.width / template.height) > 0.02) {
      templateNotes.push(`模板是 ${template.width}×${template.height}，工程是 ${project.width}×${project.height}：放上时间线会留黑边。竖屏工程挑竖屏模板（mg_reference topic=examples 看尺寸）`)
    }
  }
  // 模板的参数永远垫在最底下（改的时候只传了几个键，其余的也不会丢成 undefined 把模板弄坏）
  const templateBase: Raw = template ? { ...((template.params ?? {}) as Raw), ...(sceneId ? previousParams : {}) } : {}
  const userParams: Raw = hasParams ? { ...templateBase, ...(args.params as Raw) } : template ? templateBase : { ...previousParams }
  // Keep template preview available. Inform the caller about untouched demo data
  // before it spends time rendering or attempts to complete a film.
  const contentIssues = template ? checkSceneContent(template.name, template.params ?? {}, userParams) : []
  const unchanged = template ? reusedExamples(template.name, template.params ?? {}, userParams) : []
  templateNotes.push(...contentIssues)
  if (unchanged.length) templateNotes.push('仍沿用模板值，请核对是否符合本期内容 ' + unchanged.join('、'))
  delete userParams.__assets
  delete userParams.__assetIds
  // 卡片库的槽位默认是英文示例字：还没换掉的点名提醒（中文片子里冒一行英文最显眼）
  if (template?.card) {
    const stale = template.card.slots
      // 写死的装饰小字（LIVE、VS、NOW 这类）不催；成句的英文才算没换
      .filter((s) => !s.fixed || /[A-Za-z]{2,}\s+[A-Za-z]{2,}|[A-Za-z]{8,}/.test(String(userParams[s.name] ?? '')))
      .map((s) => s.name)
      .filter((key) => {
        const value = userParams[key]
        return typeof value === 'string' && value === (template?.params ?? {})[key] && /[A-Za-z]{3}/.test(value) && !/[\u4e00-\u9fff]/.test(value)
      })
    if (stale.length) templateNotes.push(`卡片「${template.name}」这些槽位还是英文示例字：${stale.join('、')}——填中文，或传空串 "" 隐藏`)
  }
  // 素材：{ 名字: assetId } → 每次保存都按素材当前路径重新换成 kb-media 地址（素材搬过家也不会断）
  const assetIds: Record<string, string> = {}
  const rawAssets: Raw = hasAssets ? (args.assets as Raw) : ((previousParams.__assetIds as Raw | undefined) ?? {})
  for (const [key, value] of Object.entries(rawAssets)) assetIds[key] = str(value)
  const assetUrls: Record<string, string> = {}
  for (const [key, id] of Object.entries(assetIds)) {
    const asset = project.assets.find((a) => a.id === id)
    if (!asset) return fail(`assets.${key}：素材库里没有「${id}」（list_assets 查 id）`)
    if (asset.kind !== 'image' && asset.kind !== 'video') return fail(`assets.${key}：「${asset.name}」是 ${asset.kind}，场景里只能用图片或视频`)
    assetUrls[key] = window.desktop.toMediaUrl(asset.path)
  }
  const params: Raw = { ...userParams, ...(Object.keys(assetUrls).length ? { __assets: assetUrls, __assetIds: assetIds } : {}) }
  const files = Array.isArray(args.files)
    ? (args.files as Raw[]).map((f) => ({ name: str(f.name), text: typeof f.text === 'string' ? f.text : '' })).filter((f) => f.name)
    : []
  // 新建：没给的尺寸 / 帧率跟工程走（模板跟模板自己的尺寸，它的排版是按那个尺寸写的）；修改：没给的沿用上一版（主进程按 undefined 回落）
  const saved = await window.desktop.mgSceneSave({
    id: sceneId,
    name,
    html,
    duration,
    width: width ?? (sceneId ? undefined : template ? template.width : project.width),
    height: height ?? (sceneId ? undefined : template ? template.height : project.height),
    designSize: template ? { width: template.width, height: template.height } : undefined,
    fps: num(args.fps) ?? (sceneId ? undefined : project.fps),
    transparent: typeof args.transparent === 'boolean' ? args.transparent : sceneId ? undefined : Boolean(template?.transparent),
    seed: num(args.seed),
    params,
    notes: str(args.notes) || undefined,
    files
  })
  if (!saved.ok) return fail(saved.message)
  // 加载 + 推到两个时间点（开场后 ≈1s、中段 60%）做机器检查：脚本报错、控制台、DOM 自检、像素统计。
  // 小图 JPEG、不给模型看图——只把查出来的事实写进「画面检查」（弱一些的模型光看图常常发现不了「地图根本没画出来」）
  const probeTimes = probeTimesOf(saved.meta)
  const probe = await window.desktop.mgSceneFrames({ id: saved.meta.id, times: probeTimes, maxSide: 256, format: 'jpeg' })
  const lintLines = lint.map(formatLintIssue)
  if (!probe.ok) {
    return json({
      ok: false,
      ...sceneSummary(saved.meta),
      message: `场景已保存，但加载失败：${probe.message}。改好代码后用同一个 sceneId 再 write_mg_scene`,
      静态检查: lintLines.length ? lintLines : undefined
    })
  }
  const errors = errorLines(probe.errors)
  const probeLabels = probe.images.map((im) => `${im.t.toFixed(2)}s`)
  const fullReview = reviewMgFrames({
    labels: probeLabels,
    times: probe.images.map((im) => im.t),
    frames: probe.images.map((im) => im.frame),
    stats: probe.stats,
    audits: probe.audits,
    console: probe.console,
    errors: probe.errors,
    info: probe.info,
    meta: saved.meta
  })
  const style = styleTemplateOf(probe.info)
  const review = style ? styleReview(fullReview, probe.stats, probeLabels) : fullReview
  // 分镜层的问题已经整理进「画面检查」（带改法），提醒里同样的 [分镜] 行不再重复
  const notes = [...templateNotes, ...diagnose(probe.info, saved.meta)].filter((n) => !(review.studio && n.startsWith('[分镜]')))
  const lastShot = Math.max(0, ...probe.images.map((im) => im.t))
  const sound = soundSection(probe.sound, probe.events, saved.meta, lastShot < saved.meta.duration - 0.5 ? `回调里的音效点只统计到 ${lastShot.toFixed(2)}s（渲染时收齐）` : undefined)
  const lintErrors = lint.filter((x) => x.level === 'error').length
  const problems = [...(errors.length ? [`${errors.length} 个脚本错误`] : []), ...review.severe, ...(lintErrors ? [`静态检查 ${lintErrors} 个错误`] : [])]
  // 自己写的场景第二版起还有严重问题：给一条退路（新建一个模板场景，只填文案 / 数据），别在同一个坑里反复改
  let fallback: string | undefined
  if (problems.length && !template && saved.meta.version >= 2) {
    const near = await nearestTemplates(`${saved.meta.name} ${saved.meta.notes ?? ''} ${probe.info.textSample ?? ''}`, saved.meta)
    if (near.length) {
      fallback =
        `改到第 ${saved.meta.version} 版还有问题（${problems.slice(0, 3).join('、')}）。可以换成调好的模板新建一个场景，只填文案 / 数据：` +
        near.map((e) => `write_mg_scene({ template: "${e.name}", params: {…} })（${e.title}，${e.width}×${e.height}）`).join('；或 ') +
        '。模板能改的参数在 mg_reference topic=examples 里'
    }
  }
  const sections = [errors.length ? '「脚本报错」' : '', review.checks.length ? '「画面检查」' : '', lint.length ? '「静态检查」' : ''].filter(Boolean).join('')
  state.setStatus(`MG 场景「${saved.meta.name}」已${sceneId ? '更新' : '写好'}${problems.length ? `（${problems.slice(0, 2).join('、')}）` : ''}`)
  return json({
    ok: true,
    ...sceneSummary(saved.meta),
    message: problems.length
      ? `已保存，但${review.severe.length ? '画面' : ''}有问题（${problems.slice(0, 5).join('、')}）——先按${sections}改（read_mg_scene 取代码 → 改 → write_mg_scene 同一个 sceneId），改好再 preview_mg_scene 看图`
      : sections
        ? `已保存并加载成功，${sections}里有提醒，先看一眼；下一步 preview_mg_scene 抓几个时间点看图`
        : '已保存并加载成功。下一步 preview_mg_scene 抓几个时间点看图',
    脚本报错: errors.length ? errors : undefined,
    静态检查: lintLines.length ? lintLines : undefined,
    // 程序在 probeTimes 这几个时间点查出来的：空白 / 不动 / 文字出框重叠太小 / SVG NaN / 控制台报错 / 分镜问题
    画面检查: review.checks.length ? review.checks : undefined,
    换模板: fallback,
    提醒: notes.length ? notes : undefined,
    // 顶层写的 MG.sfx / MG.music 这里就能查到；写在回调里的要推进到那一帧才有（渲染时收齐）
    声音: sound,
    用到的库: [...Object.entries(probe.info.libs).filter(([, v]) => v).map(([k]) => k), ...(probe.info.kits ?? []).map((k) => `MGKit.${k}`)],
    动画: {
      gsap结束秒: probe.info.gsapEnd ?? undefined,
      登记的动画: probe.info.seekables,
      每帧回调: probe.info.onFrame,
      渲染回调: probe.info.onRender || undefined,
      CSS动画: probe.info.animations,
      // 运行时从 GSAP / CSS 读出来的关键动作（音效就对这些时间点）
      关键动作: probe.events?.length ? summarizeEvents(probe.events, 10) : undefined
    },
    页面文字: probe.info.textSample || undefined,
    ...(template
      ? {
        模板: {
          name: template.name,
          标题: template.title,
          能改的参数: templateParamGuide(template.params, template.paramDocs),
          contentReady: !contentIssues.length,
          ...(unchanged.length ? { 沿用模板字段: unchanged } : {}),
          ...(contentIssues.length ? { 内容检查: contentIssues } : {}),
          改法: style
            ? `write_mg_scene({ sceneId: "${saved.meta.id}", template: "${template.name}", params: { 要改的键: 新值 } }) —— 只传要改的，其余沿用。` +
            '风格模板的画面代码不在场景里（是原片），只能换参数里的文字和 audio；长度 / 字数不合适会用原片的字并写进「提醒」。时长和尺寸别改'
            : `write_mg_scene({ sceneId: "${saved.meta.id}", template: "${template.name}", params: { 要改的键: 新值 } }) —— 只传要改的，其余沿用；要大改排版再 read_mg_scene 取代码自己写`,
          ...(style ? { 画面检查: '风格模板是原片逐帧画的成品：出框 / 重叠 / 空白这类自检不适用，已略过（只报脚本错误、控制台错误、图片没加载）。换了文字就 preview_mg_scene 看一眼字有没有挤' } : {})
        }
      }
      : {})
  })
}

// ---------------------------------------------------------------------------
// compose：分镜模式（MGStudio）。模型只写 JSON 分镜，页面代码固定，排版 / 动效 / 转场 / 音效由分镜层完成
// ---------------------------------------------------------------------------

function issueLine(is: MgStudioIssue): string {
  return `${is.path ? is.path + '：' : ''}${is.msg}${is.fix ? `（${is.fix}）` : ''}`
}

type StudioTheme = MgStudioCatalog['themes'][number]
let studioThemes: Promise<StudioTheme[]> | null = null
/** 分镜主题的声音设置（配乐风格 / bpm、自动补音效的风格）：目录在主进程沙箱里算，取一次缓存住 */
async function studioTheme(name: unknown): Promise<StudioTheme | undefined> {
  if (!studioThemes) {
    studioThemes = window.desktop
      .mgStudio({ action: 'catalog' })
      .then((r) => (r.ok && r.catalog ? r.catalog.themes : []))
      .catch(() => [])
  }
  const list = await studioThemes
  if (!list.length) studioThemes = null
  return list.find((t) => t.name === (typeof name === 'string' && name ? name : 'clean'))
}

async function composeScene(args: Raw): Promise<AgentToolResult> {
  // 允许把 spec 的字段直接平铺在参数里（弱模型常这么写）
  let spec: unknown = args.spec
  if (typeof spec === 'string') {
    try {
      spec = JSON.parse(spec)
    } catch {
      return fail('spec 不是合法 JSON（直接传对象：{ theme, shots:[…] }）')
    }
  }
  if (!spec && Array.isArray(args.shots)) spec = { theme: args.theme, palette: args.palette, sound: args.sound, outro: args.outro, seed: args.seed, shots: args.shots }
  if (!spec || typeof spec !== 'object') return fail('缺 spec（分镜）：{ theme, shots:[{ dur, items:[…] }] }。写法：mg_reference topic=studio')
  const checked = await window.desktop.mgStudio({ action: 'validate', spec })
  if (!checked.ok || !checked.validation) return fail(checked.ok ? '分镜校验没有结果' : checked.message)
  const v = checked.validation
  const errs = v.issues.filter((i) => i.level === 'error')
  const warns = v.issues.filter((i) => i.level === 'warn')
  const infos = v.issues.filter((i) => i.level === 'info')
  if (!v.shots.length || v.duration <= 0) return fail('分镜里没有可用的镜头', { 分镜问题: v.issues.map(issueLine) })
  const specObj = spec as Raw
  // 新建时没起名字：拿第一个标题 / 章节 / 金句的字当名字（弱模型常忘了 name，别为这个打回去）
  const autoName = (): string => {
    for (const sh of Array.isArray(specObj.shots) ? (specObj.shots as Raw[]) : []) {
      for (const it of Array.isArray(sh?.items) ? (sh.items as Raw[]) : []) {
        const t = str(it?.text) || str(it?.title)
        if (t && ['title', 'chapter', 'keyword', 'quote', 'end'].includes(String(it?.type))) return '分镜·' + t.replace(/\*\*|==|\\n|\n/g, '').slice(0, 16)
      }
    }
    return '分镜场景'
  }
  const name = str(args.name) || str(specObj.name) || str(specObj.title) || (args.sceneId ? '' : autoName())
  const result = await writeScene({
    sceneId: args.sceneId,
    name: name || undefined,
    html: MG_STUDIO_HTML,
    duration: v.duration,
    width: args.width,
    height: args.height,
    fps: args.fps,
    transparent: args.transparent,
    seed: args.seed,
    notes: str(args.notes) || str(specObj.notes) || undefined,
    params: { studio: spec },
    assets: args.assets
  })
  let data: Raw
  try {
    data = JSON.parse(result.content) as Raw
  } catch {
    return result
  }
  if (data.ok === false) return json({ ...data, 分镜问题: v.issues.length ? v.issues.map(issueLine) : undefined })
  const shotsBrief = v.shots.map((s) => `镜头${s.index + 1} ${s.start.toFixed(2)}–${s.end.toFixed(2)}s${s.index > 0 ? `（${s.transition} 转场 ${s.transitionDur.toFixed(2)}s）` : ''}`)
  const hasErr = errs.length > 0

  // 音效点主题已经配好（每个入场 / 转场 / 计数都有）；配乐不在场景里放：上时间线后整片铺一条，接缝处才不会断
  const theme = await studioTheme((v.spec as Raw | null)?.theme)
  const music = theme?.music?.style
    ? `音效已按主题「${theme.title}」配在每个动作上，渲染自动带声。配乐别写进场景：render_mg_scene 放上时间线后，用 add_music_bed({ style: "${theme.music.style}"${theme.music.bpm ? `, bpm: ${theme.music.bpm}` : ''} }) 给整片铺一条（多个场景拼片只铺一次）`
    : undefined
  return json({
    ...data,
    // 静态检查是给手写代码用的，分镜模式的页面代码是固定的，不给模型看（免得它以为要改代码）
    静态检查: undefined,
    message:
      (hasErr ? `分镜有 ${errs.length} 处错误（那几个元素没画）——按「分镜问题」改 spec 后用同一个 sceneId 再 compose_mg_scene。` : '') +
      String(data.message ?? '').replace(/read_mg_scene 取代码 → 改 → write_mg_scene 同一个 sceneId/g, '改 spec → compose_mg_scene 同一个 sceneId'),
    分镜: { 总长秒: v.duration, 镜头: shotsBrief },
    分镜问题: errs.length || warns.length ? [...errs, ...warns].map(issueLine) : undefined,
    分镜提示: infos.length ? infos.slice(0, 8).map(issueLine) : undefined,
    配乐: music,
    改法: `compose_mg_scene({ sceneId: "${String(data.sceneId ?? '')}", spec: 完整的新分镜 })；时间、文字、元素都在 spec 里改，不用碰代码`
  })
}

// ---------------------------------------------------------------------------
// preview
// ---------------------------------------------------------------------------

async function previewScene(args: Raw): Promise<AgentToolResult> {
  const id = str(args.sceneId)
  if (!id) return fail('要给 sceneId')
  const read = await window.desktop.mgSceneRead(id)
  if (!read.ok) return fail(read.message)
  const meta = read.meta
  const last = Math.max(0, meta.duration - 1 / meta.fps)
  const asked = Array.isArray(args.timesSec) ? args.timesSec : []
  const times = asked
    .map((t) => num(t))
    .filter((t): t is number => t !== undefined)
    .map((t) => Math.min(last, Math.max(0, t)))
    .slice(0, 8)
  if (!times.length) return fail('timesSec 里没有有效的时间点（场景内秒数）')
  const size = Math.round(Math.min(1600, Math.max(256, num(args.size) ?? 768)))
  const started = performance.now()
  const result: MgFramesResult = await window.desktop.mgSceneFrames({ id, times, maxSide: size, format: 'jpeg' })
  if (!result.ok) return fail(`渲染预览失败：${result.message}`)
  const images: AgentImagePart[] = result.images.map((im) => ({ mime: im.mime === 'image/png' ? 'image/png' : 'image/jpeg', data: im.data }))
  const errors = errorLines(result.errors)
  // 程序对每张图的检查（像素统计 + DOM 自检 + 控制台 + 分镜报告）：看图的模型能力弱时，至少知道该盯哪儿
  const labels = result.images.map((_, i) => `图${i + 1}`)
  const fullReview = reviewMgFrames({
    labels,
    times: result.images.map((im) => im.t),
    frames: result.images.map((im) => im.frame),
    stats: result.stats,
    audits: result.audits,
    console: result.console,
    errors: result.errors,
    info: result.info,
    meta
  })
  // 风格模板是原片逐帧：自检的经验规则只会误报（见 styleReview），看图也只核对换上去的字
  const style = styleTemplateOf(result.info)
  const review = style ? styleReview(fullReview, result.stats, labels) : fullReview
  const notes = diagnose(result.info, meta).filter((n) => !(review.studio && n.startsWith('[分镜]')))
  const lastShot = Math.max(...result.images.map((im) => im.t), 0)
  const sound = soundSection(result.sound, result.events, meta, lastShot < meta.duration - 0.5 ? `回调里的音效点只统计到 ${lastShot.toFixed(2)}s（渲染时收齐）` : undefined)
  previewLog.log('agent', 'info', 'MG 场景预览', { id, 张数: images.length, ms: Math.round(performance.now() - started), 报错: errors.length, 画面检查: review.checks.length })
  return {
    content: JSON.stringify({
      ok: true,
      ...sceneSummary(meta),
      message: `抓了 ${images.length} 张（和成片逐帧一致）：${result.images.map((im, i) => `图${i + 1}=${im.t.toFixed(2)}s${review.perImage[i] ? `：${review.perImage[i]}` : ''}`).join('；')}${review.severe.length ? `。程序查出问题：${review.severe.slice(0, 4).join('、')}（见「画面检查」）` : ''}`,
      透明场景: meta.transparent ? '图里的中性灰 = 透明区域（成片是真透明，叠在下层画面上）。深色字要有描边或底板，否则叠到暗画面上看不清' : undefined,
      脚本报错: errors.length ? errors : undefined,
      画面检查: review.checks.length ? review.checks : undefined,
      提醒: notes.length ? notes : undefined,
      声音: sound
    }),
    images,
    visionPrompt: style
      ? `这是风格模板「style-${style}」：画面、镜头、节奏都是原片（转场里整屏一个颜色、元素停在画外等入场都是原片设计，不用管）。` +
      '只核对换上去的文字：有没有超出画面、被挤压 / 截断、和周围排版不协调、中英文写错。' +
      '要改就用同一个 sceneId 再 write_mg_scene({ sceneId, template, params: { 只传要改的键 } })（画面代码不在场景里，read_mg_scene 改不了）；没问题就 render_mg_scene。'
      : (review.visionHint ? `${review.visionHint}。\n` : '') +
      '逐张核对这个 MG 场景：① 排版与层次（主体是否突出、留白、对齐）② 文字有没有出框、被裁、重叠、太小看不清 ③ 配色与对比度 ④ 这个时间点的动画进度是否符合设计（入场有没有到位、停留是不是死图）⑤ 有没有空白、穿帮、元素跑出画面。' +
      '有问题就 read_mg_scene 取代码、改完用同一个 sceneId 再 write_mg_scene，然后再看图；没问题再 render_mg_scene。'
  }
}

// ---------------------------------------------------------------------------
// render + 落位
// ---------------------------------------------------------------------------

function mainVideoTrack(timelineId: string): string | null {
  const tl = getTimeline(useEditor.getState().project, timelineId)
  const track = [...tl.tracks].reverse().find((t) => t.kind === 'video' || t.kind === 'mixed')
  return track?.id ?? null
}

/** 指定时刻的场景保留主片原声与入点。已有字幕和包装仍在主画面上方。 */
function overlayTrack(timelineId: string, from: number, to: number): string | null {
  const editor = useEditor.getState()
  const main = mainVideoTrack(timelineId)
  if (!main) return null
  const tl = getTimeline(editor.project, timelineId)
  const mainIndex = tl.tracks.findIndex((t) => t.id === main)
  for (let i = mainIndex - 1; i >= 0; i -= 1) {
    const t = tl.tracks[i]
    if (t.kind !== 'video' && t.kind !== 'mixed') continue
    if (t.locked || t.muted || t.fxHidden || !t.solo && tl.tracks.some(other => other.kind === t.kind && other.solo)) continue
    const busy = tl.clips.some((c) => c.trackId === t.id && c.startFrame < to && clipEndFrame(c) > from)
    if (!busy) return t.id
  }
  const before = new Set(tl.tracks.map((t) => t.id))
  editor.insertTrackBeside(main, 'above', timelineId)
  const after = getTimeline(useEditor.getState().project, timelineId)
  return after.tracks.find((t) => !before.has(t.id))?.id ?? null
}

/** 渲染出来的视频导入成素材（带上场景链接） */
async function importRender(path: string, meta: MgSceneMeta, timelineId: string): Promise<Asset | null> {
  const fps = useEditor.getState().project.fps
  const imported = await window.desktop.importMediaPaths([path], fps)
  const [asset] = await completeAssets(imported.assets, fps)
  if (!asset) return null
  const linked: Asset = {
    ...asset,
    name: `MG·${meta.name} v${meta.version}`,
    synthesized: 'video',
    mgScene: { id: meta.id, version: meta.version, name: meta.name },
    // 透明场景：导入探测也会认出来（alpha_mode 标签），这里再明确标一次——没有这个标记会被做成不透明的代理
    ...(meta.transparent || asset.alpha ? { alpha: true } : {})
  }
  if (useEditor.getState().project.activeTimelineId !== timelineId) return null
  useEditor.getState().addAssets([linked])
  return linked
}

async function renderScene(args: Raw, deps: MgToolDeps, targetId = useEditor.getState().project.activeTimelineId): Promise<AgentToolResult> {
  const changed = () => useEditor.getState().project.activeTimelineId !== targetId
  const switched = () => fail('渲染期间已切换工程或时间线。为避免串片，本次未在其他时间线上落位。请回到原时间线检查场景。')
  if (changed()) return switched()
  const id = str(args.sceneId)
  if (!id) return fail('要给 sceneId')
  const read = await window.desktop.mgSceneRead(id)
  if (!read.ok) return fail(read.message)
  const meta = read.meta
  /**
   * wait:false —— 排进后台就返回，见 mgRenderJobs.ts。渲染完照样配声音、导入、按 place 放上时间线；
   * 结果由 wait_mg_renders 取回。返回里不带 visualEdit:false：放上去的画面还是要 capture_preview 核对。
   */
  if (args.wait === false) {
    const ahead = pendingRenderCount()
    const job = startRenderJob(id, meta.name, async () => {
      const before = useEditor.getState().project
      const reply = await renderScene({ ...args, wait: true }, deps, targetId)
      const current = useEditor.getState().project
      const next = recordNative(before, current, 'render_mg_scene', args, reply.content)
      if (next !== current) useEditor.setState({ project: next })
      if(meta.params?.intro||meta.params?.kinetic||meta.params?.reel||meta.params?.memoir){
        const info=JSON.parse(reply.content)
        if(info.ok&&info.clipId){
          const {expandNewElements}=await import('./timelineElements')
          const changes=await expandNewElements(before,new Set([info.clipId]))
          if(changes.length)reply.content=JSON.stringify({...info,timelineElements:changes})
        }
      }
      return reply
    })
    return json({
      ok: true,
      message: `「${meta.name}」已排进后台渲染${ahead ? `（前面还有 ${ahead} 个）` : ''}：渲染完会自动${args.place === 'none' ? '导入素材库' : '放上时间线'}`,
      后台任务: job.id,
      预计秒: Math.round(meta.duration * meta.fps * 0.05 + 8),
      下一步: '不用等：接着写下一个场景、找素材、排包装。要看这些画面（capture_preview）、或者交片 / 汇报之前，先调 wait_mg_renders 拿到每一个的落点'
    })
  }
  const editor = useEditor.getState()
  /**
   * 歌词动效场景（make_lyric_motion）：画面要对着那首歌，所以默认落回歌曲在时间线上的起点（place=at），
   * 声音也默认不配 —— 声音就是时间线上那首歌，再配一层音效只会糊。模型显式传了 place / audio 就按它的。
   */
  const lyric = (meta.params as Raw | undefined)?.lyricMotion as { timelineStartSec?: number } | undefined
  const lyricStart = lyric && typeof lyric.timelineStartSec === 'number' ? lyric.timelineStartSec : undefined
  /**
   * Vox2 图文片（make_reel_scene）带了 startSec：元件是按旁白的词时间（say）排的，画面要落回那一秒（place=at）；
   * 声音照常用场景里声明的音效（reel.js 按入场 / 过渡自动登记的），不像歌词动效那样默认无声。
   */
  const reelSpec = (meta.params as Raw | undefined)?.reel as { timelineStartSec?: number } | undefined
  const reelStart = reelSpec && typeof reelSpec.timelineStartSec === 'number' ? reelSpec.timelineStartSec : undefined
  /**
   * 动态文字（make_kinetic_scene）：词是按口播 / 字幕的时间排的，画面落回那一秒；
   * 声音只用场景里声明的（镜头大动时的风声，歌词 MV 是 sfx:"off" 一声都没有）—— 不按动作再补，口播 / 歌就在时间线上。
   */
  const kineticSpec = (meta.params as Raw | undefined)?.kinetic as { timelineStartSec?: number } | undefined
  const kineticStart = kineticSpec && typeof kineticSpec.timelineStartSec === 'number' ? kineticSpec.timelineStartSec : undefined
  /**
   * 回忆录（make_memoir_scene）：给了 startSec 就落回那一秒，不给接在最后；
   * 声音只用场景里声明的（配乐 MG.music + 转场那一声）—— 不按动作再补（照片幻灯片没有 GSAP 动作可读，补出来的也不对）。
   */
  const memoirSpec = (meta.params as Raw | undefined)?.memoir as { timelineStartSec?: number } | undefined
  const memoirStart = memoirSpec && typeof memoirSpec.timelineStartSec === 'number' ? memoirSpec.timelineStartSec : undefined
  /** 音乐场景 表情包 MV（编排工具）：和歌词动效一样，画面落回歌的起点、默认无声（声音就是那首歌） */
  const mvSpec = (meta.params as Raw | undefined)?.memeMV as { timelineStartSec?: number } | undefined
  const mvStart = mvSpec && typeof mvSpec.timelineStartSec === 'number' ? mvSpec.timelineStartSec : undefined
  const sceneStart = lyricStart ?? mvStart ?? reelStart ?? kineticStart ?? memoirStart
  const place = args.place === 'at' || args.place === 'replace' || args.place === 'none' ? args.place : args.place === 'append' ? 'append' : sceneStart !== undefined ? 'at' : 'append'
  const totalFrames = Math.max(1, Math.round(meta.duration * meta.fps))
  editor.setStatus(`正在渲染 MG 场景「${meta.name}」：0 / ${totalFrames} 帧`)
  const stop = window.desktop.onMgSceneProgress((p) => {
    useEditor.getState().setStatus(`正在渲染 MG 场景「${meta.name}」：${p.done} / ${p.total} 帧（${Math.round((p.done / Math.max(1, p.total)) * 100)}%）`)
  })
  let result
  try {
    result = await window.desktop.mgSceneRender({ id })
  } finally {
    stop()
  }
  if (!result.ok) {
    useEditor.getState().setStatus(`MG 场景「${meta.name}」渲染失败`)
    return fail(result.cancelled ? '渲染已取消' : `渲染失败：${result.message}`)
  }
  // 声音：整段推进完拿到全部 MG.sfx / MG.music → 合成混音 → 合进视频（画面不重新编码）
  let videoPath = result.path
  let videoMeta = result.meta
  let soundInfo: SceneSoundReport | string | Raw | undefined
  const declared: MgSoundDecl = result.sound ?? { cues: [], music: null }
  /**
   * 声音模式。不传时：写了音效点 → 只用写的（尊重作者）；一个都没写的全屏场景 → auto（程序按动作补）；
   * 透明叠加层没写 → 无声（叠在口播画面上的标题条，默认不去抢人声）。
   */
  const audioMode: 'auto' | 'declared' | 'none' =
    args.audio === 'none' || args.audio === 'declared' || args.audio === 'auto'
      ? args.audio
      : lyricStart !== undefined || mvStart !== undefined
        ? 'none'
        : // 风格模板的原片声音（MG.music({ track })）里音效早就混好了：再按动作补一层就重复了
        // 片头（make_intro_scene）：声音只用场景里排好的音效点，sfx:"off" 就是无声
        declared.cues.length || meta.transparent || kineticSpec || memoirSpec || (meta.params as Raw | undefined)?.intro || declared.music?.track
          ? 'declared'
          : 'auto'
  let decl: MgSoundDecl = declared
  let autoSound: Raw | undefined
  if (audioMode === 'auto') {
    // 没指定风格时，分镜场景跟着主题走（国潮 / 纪录 → cinematic，科技 → tech，卡通 → playful）
    const studio = meta.params && typeof meta.params === 'object' ? (meta.params as Raw).studio : undefined
    const themeStyle = !args.soundStyle && studio && typeof studio === 'object' ? (await studioTheme((studio as Raw).theme))?.sfxStyle : undefined
    const want = args.soundStyle ?? themeStyle
    const palette = want === 'tech' || want === 'playful' || want === 'cinematic' ? want : 'clean'
    const density = args.soundDensity === 'sparse' || args.soundDensity === 'rich' ? args.soundDensity : 'normal'
    const designed = designSound(result.events, result.duration, { palette, density, existing: declared.cues })
    if (designed.cues.length) decl = { ...declared, cues: [...declared.cues, ...designed.cues] }
    autoSound = {
      按动作补的音效: designed.cues.length ? describeDesigned(designed, result.events) : '没有要补的',
      ...(designed.notes.length ? { 说明: designed.notes } : {}),
      ...(declared.cues.length ? { 场景里写的: `${declared.cues.length} 个（照用）` } : {})
    }
  }
  const wantsSound = audioMode !== 'none' && Boolean(decl.cues.length || decl.music)
  if (wantsSound) {
    useEditor.getState().setStatus(`正在给 MG 场景「${meta.name}」配声音…`)
    try {
      const sound = await renderSceneSound(decl, result.duration, (text) => useEditor.getState().setStatus(`MG 场景「${meta.name}」：${text}`))
      soundInfo = sound.report
      if (sound.wav) {
        const attached = await window.desktop.mgSceneAttachAudio({ id, video: result.path, wav: sound.wav })
        if (attached.ok) {
          videoPath = attached.path
          videoMeta = attached.meta
        } else soundInfo = { ...sound.report, 问题: [...(sound.report.问题 ?? []), `声音没合进视频（视频是无声的）：${attached.message}`] }
      }
    } catch (error) {
      soundInfo = `声音合成失败，视频是无声的：${error instanceof Error ? error.message : String(error)}`
    }
  } else if (audioMode === 'none') soundInfo = lyricStart !== undefined && args.audio !== 'none' ? '无声（歌词动效的声音就是时间线上那首歌；要给它自己配音效传 audio:"auto"）' : '按 audio=none 渲染成无声视频'
  else if (audioMode === 'auto') soundInfo = '场景里没声明声音，也没读到能配声音的动作（不是 GSAP / CSS 动画，或只有淡入变色这类细碎变化），视频是无声的'
  else soundInfo = `场景里没声明声音（MG.sfx / MG.music），视频是无声的${meta.transparent ? '（透明叠加层默认不自动配；要配就传 audio:"auto"）' : ''}`
  if (autoSound && soundInfo && typeof soundInfo === 'object') soundInfo = { ...soundInfo, 自动配音效: autoSound }
  if (changed()) return switched()
  const asset = await importRender(videoPath, videoMeta, targetId)
  if (changed()) return switched()
  if (!asset) return fail('渲染成功了，但导入素材库失败（文件读不出来）', { 文件: videoPath })
  const renderInfo = {
    渲染: `${result.frames} 帧，${Math.round(result.ms / 100) / 10}s，编码 ${result.codec}${asset.hasAudio ? '，带声音' : ''}`,
    脚本报错: result.errors.length ? errorLines(result.errors) : undefined,
    声音: soundInfo
  }
  if (place === 'none') {
    useEditor.getState().setStatus(`MG 场景「${meta.name}」已渲染进素材库`)
    return json({ ok: true, message: '已渲染并导入素材库（没放上时间线，要放用 place_asset）', assetId: asset.id, ...sceneSummary(result.meta), ...renderInfo })
  }
  const state = useEditor.getState()
  const timelineId = state.project.activeTimelineId
  const fps = state.project.fps
  const durationFrames = Math.max(1, asset.durationFrames || Math.round(result.duration * fps))

  // replace：时间线上用着这个场景旧版本的片段，换成新渲染的
  if (place === 'replace') {
    const usage = sceneUsage(id).clips.filter((u) => u.asset.id !== asset.id)
    let apply:Awaited<ReturnType<typeof prepareSceneReplacement>>
    try {
      apply=await prepareSceneReplacement(id,asset)
    }catch(error){
      return fail('已保留原始可编辑片段。'+String(error)+'。新版已加入素材库，可单独放到新轨道。',{assetId:asset.id})
    }
    if (usage.length || apply) {
      const replaced: Raw[] = []
      const removed: Raw[] = []
      // 整次替换算一步撤销（片段逐个改，不合并的话要按好几下 Ctrl+Z）
      historyGroup(`替换 MG 场景「${meta.name}」`, () => {
        if(apply)replaced.push(...apply())
        for (const u of usage) {
          const tl = getTimeline(useEditor.getState().project, u.timelineId)
          const current = tl.clips.find((c) => c.id === u.clip.id)
          if (!current) continue
          /**
           * 声音按片段原来的状态决定，不是一律跟着新素材走：
           * - 分离出去的那条纯音频（Ctrl+U 之后在音效轨上）：新版本有声音就换成新的声音，没有就删掉（留着是一条不出画也不出声的空片段）；
           * - 画面那条已经把声音分离出去了（还连着分离出的音频）、或者用户分离后把音频删了（旧素材有声、片段却是静音的）：保持静音，
           *   不然替换之后两边一起响 / 用户静音掉的声音又回来了；
           * - 其余跟着新素材走：旧版本无声、新版本有声就打开；新版本无声就关掉。
           */
          const audioOnly = !current.hasVideo && current.hasAudio
          if (audioOnly && !asset.hasAudio) {
            useEditor.getState().deleteClip(current.id)
            removed.push({ clipId: current.id, 时间线: tl.name, 原因: '这是分离出去的声音，新版本没有声音了' })
            continue
          }
          const detached = !audioOnly && findDetachedAudioClips(current, tl.clips).some((c) => c.id !== current.id)
          const mutedByUser = !audioOnly && !current.hasAudio && u.asset.hasAudio
          const hasAudio = audioOnly ? true : detached || mutedByUser ? false : asset.hasAudio
          const oldLen = current.outFrame - current.inFrame
          const coveredWhole = current.inFrame === 0 && oldLen >= u.asset.durationFrames - 1
          const nextStart = tl.clips
            .filter((c) => c.trackId === current.trackId && c.id !== current.id && c.startFrame >= current.startFrame + 1)
            .reduce((min, c) => Math.min(min, c.startFrame), Number.POSITIVE_INFINITY)
          const room = Number.isFinite(nextStart) ? nextStart - current.startFrame : Number.POSITIVE_INFINITY
          const want = coveredWhole ? durationFrames : Math.min(current.outFrame, durationFrames) - Math.min(current.inFrame, durationFrames - 1)
          const len = Math.max(1, Math.min(want, room))
          const inFrame = coveredWhole ? 0 : Math.min(current.inFrame, durationFrames - 1)
          useEditor.getState().patchClip(current.id, { assetId: asset.id, inFrame, outFrame: inFrame + len, hasAudio }, u.timelineId)
          replaced.push({
            clipId: current.id,
            时间线: tl.name,
            起点秒: Number((current.startFrame / fps).toFixed(2)),
            时长秒: Number((len / fps).toFixed(2)),
            被后面片段挡住: len < want || undefined,
            声音: audioOnly ? '分离出去的声音，换成新版本的' : detached ? '声音已分离到别的轨，这条保持静音' : mutedByUser ? '用户静音过，保持静音' : undefined
          })
        }
        // 片段带不带声音变了：轨道类型（视频 / 混合）跟着刷新
        useEditor.getState().ensureTracks()
      })
      useEditor.getState().setStatus(`MG 场景「${meta.name}」已重渲染并替换 ${replaced.length} 处`)
      return json({
        ok: true,
        message: `已替换时间线上 ${replaced.length} 个旧片段${removed.length ? `，删掉 ${removed.length} 条分离出去、新版本已经没有的声音` : ''}`,
        assetId: asset.id,
        替换: replaced,
        ...(removed.length ? { 删除: removed } : {}),
        ...sceneSummary(result.meta),
        ...renderInfo
      })
    }
  }

  let trackId = str(args.trackId)
  const explicitStart = num(args.startSec) ?? sceneStart
  const at = place === 'at' && explicitStart !== undefined ? Math.max(0, Math.round(explicitStart * fps)) : null
  if (!trackId) {
    // A requested time is a sync point. A non-transparent insert also needs its own
    // lane when V1 is occupied, otherwise automatic collision avoidance moves it to the tail.
    const main = mainVideoTrack(timelineId)
    const overlap = at !== null && main && getTimeline(state.project, timelineId).clips.some(c =>
      c.trackId === main && c.startFrame < at + durationFrames && clipEndFrame(c) > at)
    if (meta.transparent || overlap) {
      const from = at ?? playheadOf(useEditor.getState(), timelineId)
      trackId = overlayTrack(timelineId, from, from + durationFrames) ?? ''
    } else {
      const target = deps.resolveTargetTrack(timelineId, asset, {})
      if ('error' in target) return fail(target.error)
      trackId = target.trackId
    }
  }
  if (!trackId) return fail('找不到能放的视频轨（时间线上没有视频轨？）')
  const clips = getTimeline(useEditor.getState().project, timelineId).clips
  const startFrame = at ?? (meta.transparent ? playheadOf(useEditor.getState(), timelineId) : deps.trackTailFrame(clips, trackId))
  const placed = deps.placeAssetOnTrack(asset.id, trackId, startFrame, timelineId)
  if (!placed.ok) return fail(placed.message, { assetId: asset.id })
  const tl = getTimeline(useEditor.getState().project, timelineId)
  useEditor.getState().setStatus(`MG 场景「${meta.name}」已放到 ${tl.tracks.find((t) => t.id === trackId)?.name ?? trackId}`)
  return json({
    ok: true,
    message: `已渲染并放到「${tl.tracks.find((t) => t.id === trackId)?.name ?? trackId}」的 ${(placed.startFrame / fps).toFixed(2)}s`,
    clipId: placed.clipId,
    assetId: asset.id,
    trackId,
    startSec: Number((placed.startFrame / fps).toFixed(2)),
    durationSec: Number((placed.durationFrames / fps).toFixed(2)),
    endSec: Number(((placed.startFrame + placed.durationFrames) / fps).toFixed(2)),
    落点被避让: at !== null && placed.startFrame !== at ? `请求 ${(at / fps).toFixed(2)}s 被占用，实际落在 ${(placed.startFrame / fps).toFixed(2)}s` : undefined,
    ...sceneSummary(result.meta),
    ...renderInfo
  })
}

// ---------------------------------------------------------------------------
// list / read / reference
// ---------------------------------------------------------------------------

async function listScenes(): Promise<AgentToolResult> {
  const list = await window.desktop.mgSceneList()
  const fps = useEditor.getState().project.fps
  return json({
    ok: true,
    message: list.length ? `这个工程有 ${list.length} 个 MG 场景` : '还没有 MG 场景（write_mg_scene 新建）',
    场景: list.map((s) => {
      const usage = sceneUsage(s.id)
      return {
        sceneId: s.id,
        名字: s.name,
        版本: s.version,
        尺寸: `${s.width}×${s.height}`,
        时长秒: s.duration,
        透明: s.transparent || undefined,
        说明: s.notes || undefined,
        渲染过: s.lastRender ? `v${s.lastRender.version}${s.lastRender.version < s.version ? '（代码改过，时间线上是旧版，render_mg_scene place=replace 更新）' : ''}` : '否',
        已展开场景: sceneGroups(useEditor.getState().project,s.id).map(g=>({时间线:g.timelineId,对象数:g.clipIds.length,首个片段:g.clipIds[0]})),
        时间线片段: usage.clips.length
          ? usage.clips.map((u) => ({ clipId: u.clip.id, 起点秒: Number((u.clip.startFrame / fps).toFixed(2)), 版本: u.asset.mgScene?.version }))
          : undefined
      }
    })
  })
}

async function readScene(args: Raw): Promise<AgentToolResult> {
  const id = str(args.sceneId)
  if (!id) return fail('要给 sceneId')
  const read = await window.desktop.mgSceneRead(id)
  if (!read.ok) return fail(read.message)
  const params = { ...(read.meta.params ?? {}) } as Raw
  const assetIds = params.__assetIds as Record<string, string> | undefined
  delete params.__assets
  delete params.__assetIds
  return json({
    ok: true,
    ...sceneSummary(read.meta),
    说明: read.meta.notes || undefined,
    params: Object.keys(params).length ? params : undefined,
    assets: assetIds && Object.keys(assetIds).length ? assetIds : undefined,
    提示: '改的时候 params / assets 不传就沿用这一版；要改就整组重传',
    附带文件: read.files.length ? read.files : undefined,
    html: read.html
  })
}

// ---------------------------------------------------------------------------
// 地图数据包
// ---------------------------------------------------------------------------

const mb = (bytes: number): string => `${Math.round((bytes / 1048576) * 10) / 10} MB`

async function dataTool(args: Raw): Promise<AgentToolResult> {
  const action = str(args.action)
  if (action === 'list' || !action) {
    const list = await window.desktop.mgDataList()
    return json({
      ok: true,
      message: '世界各国边界已内置（不用下载）。下面是需要下载的数据包：',
      数据包: list.map((s) => ({
        pack: s.id,
        名字: s.name,
        说明: s.summary,
        大小: s.id === 'earth-hd' ? `装包约 ${mb(s.bytes)}，之后按需补瓦片（每块 15–60 KB）` : mb(s.bytes),
        许可: s.license,
        来源: s.source,
        已安装:
          s.id === 'history'
            ? s.years?.length
              ? `已下 ${s.years.length} 个年份：${s.years.join('、')}`
              : '否'
            : s.id === 'earth-hd'
              ? s.installed
                ? '是（渲染时按需补瓦片）'
                : '否'
              : s.installed
                ? '是'
                : '否',
        可选年份: s.availableYears?.join('、'),
        用法: s.usage,
        注意: s.notes
      })),
      提醒: '要下载先跟用户说清包名、大小、来源和许可，用户同意了再 action=install'
    })
  }
  if (action !== 'install') return fail('action 只能是 list 或 install')
  const pack = str(args.pack)
  if (!pack) return fail('install 要给 pack（china / china-city / history / earth-hd）')
  const years = Array.isArray(args.years) ? (args.years as unknown[]).map((y) => num(y)).filter((y): y is number => y !== undefined) : undefined
  const state = useEditor.getState()
  state.setStatus(`正在下载地图数据包「${pack}」…`)
  const stop = window.desktop.onMgDataProgress((p) => {
    const pct = p.total > 0 ? Math.round((p.received / p.total) * 100) : 0
    useEditor.getState().setStatus(`正在下载地图数据包「${pack}」：第 ${p.index + 1}/${p.count} 个文件 ${pct}%`)
  })
  let result
  try {
    result = await window.desktop.mgDataInstall({ pack, years })
  } finally {
    stop()
  }
  if (!result.ok) {
    useEditor.getState().setStatus(`地图数据包「${pack}」下载失败`)
    return fail(result.message)
  }
  useEditor.getState().setStatus(`地图数据包「${pack}」已就绪`)
  const status = (await window.desktop.mgDataList()).find((s) => s.id === result.pack)
  return json({
    ok: true,
    message: result.files ? `已下载 ${result.files} 个文件（${mb(result.bytes)}）${result.skipped ? `，${result.skipped} 个之前就有` : ''}` : '要的文件之前都下好了',
    年份: result.years,
    用法: status?.usage,
    注意: status?.notes
  })
}

/** wait_mg_renders：等后台渲染全部做完，逐个交回结果（落点、声音、脚本报错） */
async function waitRenders(args: Raw): Promise<AgentToolResult> {
  const timeoutSec = Math.max(5, Math.min(1800, num(args.timeoutSec) ?? 600))
  const { finished, pending } = await waitRenderJobs(timeoutSec * 1000, (done, total) => {
    useEditor.getState().setStatus(`等后台渲染：${done} / ${total} 个场景已完成`)
  })
  useEditor.getState().setStatus('')
  if (!finished.length && !pending.length) return json({ ok: true, message: '没有在后台渲染的场景', visualEdit: false })
  const results: Raw[] = finished.map((job) => {
    let parsed: Raw = {}
    try {
      parsed = JSON.parse(job.result?.content ?? '{}') as Raw
    } catch {
      parsed = { ok: false, message: job.result?.content ?? '' }
    }
    return { 场景: job.name, sceneId: job.sceneId, 用时秒: Math.round(((job.finishedAt ?? Date.now()) - job.startedAt) / 1000), ...parsed }
  })
  const failed = results.filter((item) => item.ok === false).length
  return json({
    ok: failed === 0,
    message:
      `${finished.length} 个后台渲染已完成${failed ? `（${failed} 个失败）` : ''}` +
      `${pending.length ? `，还有 ${pending.length} 个没做完（${timeoutSec} 秒没等到，接着在后台跑，之后再调一次 wait_mg_renders）` : ''}`,
    结果: results,
    ...(pending.length ? { 还在渲染: pending.map((job) => job.name) } : {}),
    下一步: failed
      ? '失败的看 message 改场景（read_mg_scene → write_mg_scene），再 render_mg_scene'
      : 'capture_preview 抽这几段的画面核对（文字出框、遮挡、和口播对不对得上）；整片配乐 add_music_bed 要等全部场景都落位之后再铺（它按整片长度编）'
  })
}

export async function runMgSceneTool(name: string, args: Raw, deps: MgToolDeps): Promise<AgentToolResult | null> {
  if (!MG_TOOL_NAMES.has(name)) return null
  switch (name) {
    case 'compose_mg_scene':
      return composeScene(args)
    case 'make_lyric_motion':
      return makeLyricMotion(args, { render: (a) => renderScene(a, deps) })
    case 'write_mg_scene':
      return writeScene(args)
    case 'preview_mg_scene':
      return previewScene(args)
    case 'render_mg_scene':
      return renderScene(args, deps)
    case 'wait_mg_renders':
      return waitRenders(args)
    case 'list_mg_scenes':
      return listScenes()
    case 'read_mg_scene':
      return readScene(args)
    case 'mg_reference':
      return json(await mgReference(str(args.topic), str(args.name), str(args.query)))
    case 'mg_data':
      return dataTool(args)
    default:
      return null
  }
}
