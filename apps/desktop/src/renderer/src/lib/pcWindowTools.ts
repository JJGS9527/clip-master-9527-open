/**
 * 电脑窗口（make_pc_window）：整段剪辑放进一个仿电脑窗口里 —— 整个画面是背景（模板底色 + 花纹，或剪辑画面虚化），
 * 中间一个窗口：标题栏（图标 / 标题文字 + 最小化 · 最大化 · 关闭）→ 画面框（剪辑画面）→ 字幕行 → 频道行（头像 + 名字 + 认证 | 视频标题）。
 *
 * 画面全在预览引擎里画（fx-split-pc-window，splitPcWindow.ts；几何在 pcWindowLayout.ts，40 套模板在 pcWindowTemplates.ts），
 * 预览和导出同一条管线。这里做的事：
 * ① 找剪辑画面（口播 / 主画面那条轨）和范围；
 * ② 字幕：时间线上这一段的字幕片段收进方案（文字和时间）后隐藏（还在时间线上，重做 / 撤掉时恢复）；没有字幕片段就按转写断句；
 * ③ 画面框比例和画面不一样时（比如 16:9 的画面框放竖屏素材），没标人脸的片段自动识别人脸（画面框按人脸取景）；
 * ④ 头像：素材 id / 本地图片 / AI 写的 SVG；
 * ⑤ 一次写进时间线（一步撤销）：一条效果条放在最上面那条剪辑画面轨的上面（下面所有画面轨都进窗口），
 *    效果条上面原有的画面（台标、贴纸）照常叠在最上层（结果里点名）。
 * 再调一次 = 整段重做（隐藏的字幕恢复后重新收；效果条上手调过的样式参数保留，这一次给了的覆盖）；mode:"remove" = 撤掉。
 */
import {
  clipEndFrame,
  getTimeline,
  isPassthroughAsset,
  mapTimeline,
  syncTimelineTracks,
  createId,
  type Asset,
  type Clip,
  type Project,
  type Timeline,
  type Track
} from '@kb/project-schema'
import {
  PC_ASPECT_OPTIONS,
  PC_BG_OPTIONS,
  PC_DEFAULT_TEMPLATE,
  PC_ENTER_OPTIONS,
  PC_EXIT_OPTIONS,
  PC_FONT_OPTIONS,
  PC_GROUPS,
  PC_SUB_ANIM_OPTIONS,
  PC_TEMPLATES,
  PC_WINDOW_ID,
  compactEffectParams,
  decodePcWindowPlan,
  effectAssetById,
  encodePcWindowPlan,
  pcAspectOf,
  pcGeomSummary,
  pcLayoutIssues,
  pcTemplate,
  previewLog,
  type PcCue,
  type PcTemplate,
  type PcWindowPlan
} from '@kb/preview-engine'
import { useEditor } from '../store'
import type { AgentToolResult } from './agentTools'
import { ensureEffectAsset, laneAbove } from './colorSplitTools'
import { completeAssets } from './completeAsset'
import { cvDetectFaces } from './cv/cvClient'
import { groupTranscriptPhrases } from './packaging'
import { hashString } from './sfx/rng'
import { clamp, fail, json, num, r2, str, type Raw } from './windowBeatKit'

export const PC_WINDOW_TOOL_NAMES: ReadonlySet<string> = new Set(['make_pc_window'])

/** 最多收几条字幕（再多的截掉，方案存在效果参数里） */
const MAX_CUES = 2000
/** 最多给几条片段识别人脸（一条一次，长工程别卡太久） */
const MAX_FACE_CLIPS = 12

// ── 工具函数 ─────────────────────────────────────────────────────────

const assetOf = (project: Project, clip: Clip): Asset | undefined => project.assets.find((a) => a.id === clip.assetId)
const overlaps = (c: Clip, from: number, to: number): boolean => c.startFrame < to && from < clipEndFrame(c)
const isVisualTrack = (t: Track | undefined): boolean => Boolean(t && t.kind !== 'audio' && t.kind !== 'subtitle')

/** 剪辑画面：视频 / 图片片段（不是效果、动效、贴纸、字幕、纯音频），没被用户隐藏 */
function isContent(project: Project, tl: Timeline, clip: Clip): boolean {
  if (clip.hidden || !clip.hasVideo || clip.effect || clip.motion || clip.sticker) return false
  if (!isVisualTrack(tl.tracks.find((t) => t.id === clip.trackId))) return false
  const asset = assetOf(project, clip)
  return Boolean(asset && !isPassthroughAsset(asset) && (asset.kind === 'video' || asset.kind === 'image'))
}

/** id / 名字 / 「组 · 名字」→ 模板；认不出 null */
function templateByRef(raw: string): PcTemplate | null {
  const text = raw.trim()
  if (!text) return null
  const low = text.toLowerCase()
  // 知识窗口组的名字带栏目名（「柔粉 · PHOTO.EDIT」），只说前半截也认
  const short = (t: PcTemplate): string => t.name.split(' · ')[0]
  return (
    PC_TEMPLATES.find((t) => t.id === low) ??
    PC_TEMPLATES.find((t) => t.name === text || short(t) === text || `${t.group} · ${t.name}` === text || `${t.group}·${t.name}` === text) ??
    PC_TEMPLATES.find((t) => text.includes(t.name) || text.includes(short(t))) ??
    null
  )
}

/** 选项值或中文名 → 选项值；认不出 null */
function optionOf(raw: string, options: ReadonlyArray<readonly [string, string]>): string | null {
  const text = raw.trim()
  if (!text) return null
  const low = text.toLowerCase()
  for (const [id, label] of options) if (id.toLowerCase() === low || label === text) return id
  return null
}

function emphasize(text: string, word: string | undefined): string {
  if (!word || !text.includes(word) || text.includes('**')) return text
  return text.replace(word, `**${word}**`)
}

// ── 上一次做的 ───────────────────────────────────────────────────────

type PrevRun = { fx: Clip; plan: PcWindowPlan | null }

function pcRuns(tl: Timeline): PrevRun[] {
  return tl.clips.filter((c) => c.effect?.id === PC_WINDOW_ID).map((fx) => ({ fx, plan: decodePcWindowPlan(fx.effect?.params?.plan) }))
}

// ── 剪辑画面和范围 ───────────────────────────────────────────────────

type Host = { trackId: string; clips: Clip[] }

/**
 * 主画面那条轨：clipId 点名 > 带转写的画面最多（按总时长）的那条轨 > 画面最多的那条轨。
 * 范围默认是这条轨上画面的头尾（跳剪过的一串片段也算）。
 */
function resolveHost(args: Raw, project: Project, tl: Timeline): Host | { error: string } {
  const ref = str(args.clipId)
  let trackId = ''
  if (ref) {
    const seed = tl.clips.find((c) => c.id === ref)
    if (!seed) return { error: `时间线上没有片段「${ref}」（read_timeline 查 id）` }
    if (!isContent(project, tl, seed)) return { error: `片段「${ref}」不是画面片段（要视频 / 图片片段，没隐藏）` }
    trackId = seed.trackId
  } else {
    const talk = new Map<string, number>()
    const any = new Map<string, number>()
    for (const c of tl.clips) {
      if (!isContent(project, tl, c)) continue
      const d = clipEndFrame(c) - c.startFrame
      any.set(c.trackId, (any.get(c.trackId) ?? 0) + d)
      if (assetOf(project, c)?.transcript?.words?.length) talk.set(c.trackId, (talk.get(c.trackId) ?? 0) + d)
    }
    const best = (m: Map<string, number>): string | undefined => [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
    trackId = best(talk) ?? best(any) ?? ''
    if (!trackId) return { error: '时间线上没有画面片段：先把要放进窗口的视频 / 图片放上时间线' }
  }
  const clips = tl.clips.filter((c) => c.trackId === trackId && isContent(project, tl, c)).sort((a, b) => a.startFrame - b.startFrame)
  return { trackId, clips }
}

// ── 字幕 ─────────────────────────────────────────────────────────────

type CueSet = { cues: PcCue[]; hide: string[]; from: 'subtitles' | 'transcript' | 'none'; track?: string }

/**
 * 字幕：时间线上这一段的字幕片段（字幕最多的那条字幕轨；中点落在这一段里的；用户自己隐藏的不算，上一次这个工具隐藏的照算）优先；
 * 没有就按主画面的转写断句（和 add_subtitles_from_transcript 同一套断句）。时间都换成相对效果条起点的秒数。
 */
function collectCues(project: Project, tl: Timeline, host: Host, F0: number, F1: number, fps: number, prevHidden: Set<string>): CueSet {
  const inRange = (c: Clip): boolean => {
    const mid = (c.startFrame + clipEndFrame(c)) / 2
    return mid >= F0 && mid < F1
  }
  let best: { track: Track; clips: Clip[] } | null = null
  for (const track of tl.tracks.filter((t) => t.kind === 'subtitle')) {
    const clips = tl.clips.filter((c) => c.trackId === track.id && (!c.hidden || prevHidden.has(c.id)) && assetOf(project, c)?.kind === 'subtitle' && inRange(c))
    if (clips.length && (!best || clips.length > best.clips.length)) best = { track, clips }
  }
  if (best) {
    const sorted = [...best.clips].sort((a, b) => a.startFrame - b.startFrame)
    const cues: PcCue[] = []
    for (const c of sorted) {
      let text = (assetOf(project, c)?.name ?? '').replace(/\s+/g, ' ').trim()
      if (!text) continue
      const kw = c.subtitle?.params?.keyword
      if (typeof kw === 'string' && kw.trim()) text = emphasize(text, kw.trim())
      const a = Math.max(0, (c.startFrame - F0) / fps)
      const b = Math.min((F1 - F0) / fps, (clipEndFrame(c) - F0) / fps)
      if (b - a > 0.05) cues.push([a, b, text])
    }
    return { cues: cues.slice(0, MAX_CUES), hide: sorted.map((c) => c.id), from: 'subtitles', track: best.track.name }
  }
  const out: PcCue[] = []
  for (const clip of host.clips) {
    const asset = assetOf(project, clip)
    const words = asset?.transcript?.words ?? []
    if (!words.length) continue
    const inside = words.filter((w) => {
      const f = (w.startMs / 1000) * fps
      return f >= clip.inFrame && f < clip.outFrame
    })
    if (!inside.length) continue
    for (const p of groupTranscriptPhrases(inside, undefined, undefined, asset?.transcript?.segments)) {
      const a = clip.startFrame + (p.startMs / 1000) * fps - clip.inFrame
      const b = clip.startFrame + (p.endMs / 1000) * fps - clip.inFrame
      const lo = Math.max(a, F0, clip.startFrame)
      const hi = Math.min(b, F1, clipEndFrame(clip))
      if (hi - lo < 2 || !p.text.trim()) continue
      out.push([(lo - F0) / fps, (hi - F0) / fps, p.text.trim()])
    }
  }
  out.sort((x, y) => x[0] - y[0])
  // 两条之间的缝不到 0.3 秒就接上（字幕行不闪）
  for (let i = 0; i + 1 < out.length; i += 1) {
    const gap = out[i + 1][0] - out[i][1]
    if (gap > 0 && gap < 0.3) out[i][1] = out[i + 1][0]
  }
  return { cues: out.slice(0, MAX_CUES), hide: [], from: out.length ? 'transcript' : 'none' }
}

// ── 人脸 ─────────────────────────────────────────────────────────────

type FaceBox = { x: number; y: number; w: number; h: number }
const r4 = (v: number): number => Math.round(v * 10000) / 10000

/** 这条片段中间那一刻人脸在哪（源画面 0–1）；没认出来 null */
async function detectFace(asset: Asset, clip: Clip, fps: number): Promise<FaceBox | null> {
  try {
    if (asset.kind === 'image') {
      const r = await window.desktop.detectFaces(asset.path)
      if (!r.ok || !r.faces.length) return null
      const f = [...r.faces].sort((a, b) => b.w * b.h - a.w * a.h)[0]
      return { x: r4(f.x), y: r4(f.y), w: r4(f.w), h: r4(f.h) }
    }
    const url = window.desktop.toMediaUrl(asset.path)
    const mid = clip.inFrame + Math.max(1, clip.outFrame - clip.inFrame) * 0.5
    const faces = await cvDetectFaces(url, mid / fps).catch(() => [])
    const f = faces.find((x) => x.score >= 0.6)
    return f ? { x: r4(f.x), y: r4(f.y), w: r4(f.w), h: r4(f.h) } : null
  } catch {
    return null
  }
}

// ── 头像 ─────────────────────────────────────────────────────────────

const IMAGE_EXT = /\.(png|jpe?g|webp|gif|bmp)$/i

/** 本地图片文件 → 图片素材（已经在素材库里的直接用） */
async function importImage(path: string, fps: number): Promise<{ path?: string; error?: string }> {
  const have = useEditor.getState().project.assets.find((a) => a.kind === 'image' && a.path === path)
  if (have) return { path: have.path }
  const raw = await window.desktop.importMediaPaths([path], fps)
  const assets = await completeAssets(raw.assets, fps)
  const image = assets.find((a) => a.kind === 'image')
  if (!image) return { error: `导入不了这张图：${raw.errors[0] ?? path}` }
  useEditor.getState().addAssets([image])
  return { path: image.path }
}

/** AI 写的 SVG 头像 → 512×512 PNG（img 里解 SVG 不会跑脚本），写进工程缓存 → 导入成图片素材 */
async function svgAvatar(svg: string, fps: number): Promise<{ path?: string; error?: string }> {
  let markup = svg.trim()
  if (!/^<svg[\s>]/i.test(markup)) return { error: 'SVG 要以 <svg 开头' }
  if (markup.length > 200_000) return { error: 'SVG 太大（超过 200KB）' }
  if (!/xmlns\s*=/.test(markup)) markup = markup.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"')
  const img = new Image()
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`
  try {
    await img.decode()
  } catch {
    return { error: 'SVG 解析不了（检查标签有没有闭合、有没有 viewBox）' }
  }
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return { error: '画布不可用' }
  const w = img.naturalWidth || size
  const h = img.naturalHeight || size
  const s = Math.max(size / w, size / h)
  ctx.drawImage(img, (size - w * s) / 2, (size - h * s) / 2, w * s, h * s)
  const dataBase64 = canvas.toDataURL('image/png').split(',')[1] ?? ''
  const stem = `频道头像-${hashString(markup).toString(36)}`
  // 同一个 SVG 已经转过、在素材库里了：直接用
  const have = useEditor.getState().project.assets.find((a) => a.kind === 'image' && a.path.replace(/\\/g, '/').split('/').pop()?.startsWith(stem))
  if (have) return { path: have.path }
  const written = await window.desktop.storageWriteFile({ category: 'aiImage', name: `${stem}.png`, dataBase64 })
  if (!written.ok || !written.path) return { error: `头像落盘失败：${written.message}` }
  return importImage(written.path, fps)
}

/** avatar：素材 id / 本地图片路径 / "none"（换回默认卡通头像）；avatarSvg：AI 写的 SVG。都没给 = null（不动） */
async function resolveAvatar(raw: unknown, svg: unknown, fps: number): Promise<{ path?: string; clear?: boolean; error?: string } | null> {
  const svgText = typeof svg === 'string' ? svg.trim() : ''
  if (svgText) return svgAvatar(svgText, fps)
  const text = str(raw)
  if (!text) return null
  if (/^(none|无|不要|默认|清除)$/i.test(text)) return { clear: true }
  const project = useEditor.getState().project
  const byId = project.assets.find((a) => a.id === text) ?? project.assets.find((a) => a.kind === 'image' && a.name === text)
  if (byId) return byId.kind === 'image' ? { path: byId.path } : { error: `素材 ${text} 不是图片` }
  if (!IMAGE_EXT.test(text)) return { error: `「${text}」不是图片文件（png / jpg / webp），也不是图片素材 id` }
  return importImage(text, fps)
}

// ── 撤掉 ─────────────────────────────────────────────────────────────

/** mode:"remove"：删掉电脑窗口效果条，隐藏的字幕恢复显示；给了 startSec / endSec 只删和这段重叠的 */
function removeTool(args: Raw): AgentToolResult {
  const project = useEditor.getState().project
  const timeline = getTimeline(project)
  const fps = Math.max(1, project.fps)
  const a = num(args.startSec)
  const b = num(args.endSec)
  const from = a !== undefined ? Math.round(a * fps) : -Infinity
  const to = b !== undefined ? Math.round(b * fps) : Infinity
  const runs = pcRuns(timeline).filter((r) => r.fx.startFrame < to && from < clipEndFrame(r.fx))
  if (!runs.length) return fail('时间线上没有电脑窗口（make_pc_window 做的效果条）')
  const removeIds = new Set(runs.map((r) => r.fx.id))
  const restoreIds = new Set(runs.flatMap((r) => r.plan?.hs ?? []))
  let restored = 0
  const clips = timeline.clips
    .filter((c) => !removeIds.has(c.id))
    .map((c) => {
      if (!restoreIds.has(c.id) || !c.hidden) return c
      restored += 1
      const { hidden: _hidden, ...rest } = c
      return rest as Clip
    })
  useEditor.setState({ project: mapTimeline(project, timeline.id, (item) => syncTimelineTracks({ ...item, clips })) })
  useEditor.getState().selectClip(null)
  previewLog.info('agent', '电脑窗口撤掉', { runs: runs.length, restored })
  return json({
    ok: true,
    message: `撤掉了 ${runs.length} 条电脑窗口，${restored} 条字幕恢复显示`,
    抓帧: { timesSec: runs.map((r) => r2(r.fx.startFrame / fps + 1)), 看什么: '画面恢复整屏、字幕回到原来的位置' }
  })
}

// ── 主流程 ───────────────────────────────────────────────────────────

const FONT_KEYS = PC_FONT_OPTIONS.map(([v]) => v)
const TEMPLATE_LIST = PC_GROUPS.map((g) => `${g}：${PC_TEMPLATES.filter((t) => t.group === g).map((t) => `${t.id} ${t.name}`).join(' / ')}`).join('；')

async function makeTool(args: Raw): Promise<AgentToolResult> {
  if (str(args.mode) === 'remove') return removeTool(args)
  const project0 = useEditor.getState().project
  const tl0 = getTimeline(project0)
  const fps = Math.max(1, project0.fps)
  const W = Math.max(16, project0.width)
  const H = Math.max(16, project0.height)
  const dryRun = args.dryRun === true
  const notes: string[] = []

  // ① 主画面和范围
  const host0 = resolveHost(args, project0, tl0)
  if ('error' in host0) return fail(host0.error)
  const allContent = tl0.clips.filter((c) => isContent(project0, tl0, c))
  const hostStart = host0.clips.length ? Math.min(...host0.clips.map((c) => c.startFrame)) : 0
  const hostEnd = host0.clips.length ? Math.max(...host0.clips.map(clipEndFrame)) : 0
  const contentEnd = Math.max(hostEnd, ...allContent.map(clipEndFrame))
  const startArg = num(args.startSec)
  const endArg = num(args.endSec)
  const F0 = startArg !== undefined ? clamp(Math.round(startArg * fps), 0, Math.max(0, contentEnd - 1)) : hostStart
  const F1 = endArg !== undefined ? clamp(Math.round(endArg * fps), F0 + 1, Math.max(F0 + 1, contentEnd)) : Math.max(F0 + 1, hostEnd)
  if (F1 - F0 < fps) return fail(`这一段太短（${r2((F1 - F0) / fps)} 秒），电脑窗口至少 1 秒`)
  const host: Host = { ...host0, clips: host0.clips.filter((c) => overlaps(c, F0, F1)) }
  const runs = pcRuns(tl0).filter((r) => overlaps(r.fx, F0, F1))
  const prevParams = (runs[0]?.fx.effect?.params ?? {}) as Record<string, unknown>
  const prevHidden = new Set(runs.flatMap((r) => r.plan?.hs ?? []))

  // ② 样式参数（这一次给的 > 效果条上的 > 默认）
  const tplArg = str(args.template)
  const tpl = tplArg ? templateByRef(tplArg) : pcTemplate(typeof prevParams.template === 'string' ? prevParams.template : PC_DEFAULT_TEMPLATE)
  if (!tpl) return fail(`没有模板「${tplArg}」。可选：${TEMPLATE_LIST}`)
  const aspectArg = str(args.aspect)
  let aspect = typeof prevParams.aspect === 'string' ? prevParams.aspect : 'auto'
  if (aspectArg) {
    const hit = optionOf(aspectArg, PC_ASPECT_OPTIONS)
    const m = /^(\d+(?:\.\d+)?)\s*[:/x×]\s*(\d+(?:\.\d+)?)$/.exec(aspectArg)
    if (hit) aspect = hit
    else if (m && Number(m[1]) / Number(m[2]) > 0.2 && Number(m[1]) / Number(m[2]) < 5) aspect = `${m[1]}:${m[2]}`
    else return fail(`画面框比例「${aspectArg}」认不出：${PC_ASPECT_OPTIONS.map(([v, l]) => `${v}（${l}）`).join(' / ')}，或者写 "宽:高"`)
  }
  const pickOpt = (key: string, options: ReadonlyArray<readonly [string, string]>, what: string): string | null | { error: string } => {
    const raw = str(args[key])
    if (!raw) return null
    return optionOf(raw, options) ?? { error: `${what}「${raw}」认不出：${options.map(([v, l]) => `${v} ${l}`).join(' / ')}` }
  }
  const picks: Record<string, string> = {}
  for (const [key, options, what] of [
    ['font', PC_FONT_OPTIONS, '字体'],
    ['subAnim', PC_SUB_ANIM_OPTIONS, '字幕换句动画'],
    ['bg', PC_BG_OPTIONS, '背景'],
    ['enter', PC_ENTER_OPTIONS, '开场动画'],
    ['exit', PC_EXIT_OPTIONS, '结尾动画']
  ] as const) {
    const v = pickOpt(key, options, what)
    if (v && typeof v === 'object') return fail(v.error)
    if (typeof v === 'string') picks[key] = v
  }
  if (picks.font && !FONT_KEYS.includes(picks.font)) delete picks.font
  // 字幕行：这一次点名的 > 上一次点名不要的（so）> 面板上手动关掉的（关的时候有字幕可画）> 画。
  // 上一次只是因为没字幕才没画的，这次重新收一遍
  const prevPlan = runs[0]?.plan ?? null
  const panelOff = prevParams.subtitles === false && Boolean(prevPlan?.c?.length)
  const drawSubs = typeof args.subtitles === 'boolean' ? args.subtitles : !(prevPlan?.so || panelOff)

  // ③ 画面框比例和画面差得多：没标人脸的片段识别人脸（画面框按人脸取景）
  const frameAspect = pcAspectOf(aspect, W, H)
  const faceFor = new Map<string, FaceBox>()
  if (!dryRun) {
    const need = allContent.filter((c) => {
      if (c.face || !overlaps(c, F0, F1)) return false
      const a = assetOf(project0, c)
      if (!a?.width || !a?.height) return false
      if (frameAspect === null) return true
      return Math.abs(a.width / a.height - frameAspect) / frameAspect > 0.04
    })
    const list = need.slice(0, MAX_FACE_CLIPS)
    for (let i = 0; i < list.length; i += 1) {
      const c = list[i]
      const a = assetOf(project0, c) as Asset
      useEditor.getState().setStatus(`电脑窗口：识别人脸 ${i + 1}/${list.length}…`)
      const f = await detectFace(a, c, fps)
      if (f) faceFor.set(c.id, f)
    }
    if (need.length > list.length) notes.push(`有 ${need.length - list.length} 段画面没识别人脸（一次最多 ${MAX_FACE_CLIPS} 段）：画面框按画面中间取景，要准的话「set_clip_face」标一下`)
  }

  // ④ 头像
  let avatarValue: string | undefined
  const av = await resolveAvatar(args.avatar, args.avatarSvg, fps)
  if (av?.error) return fail(`头像：${av.error}`)
  if (av?.clear) avatarValue = ''
  else if (av?.path) avatarValue = av.path

  // ⑤ 落时间线前再取一次（识别人脸 / 导入头像期间工程可能变了）
  const project = useEditor.getState().project
  const timeline = getTimeline(project, tl0.id)
  const runsNow = pcRuns(timeline).filter((r) => overlaps(r.fx, F0, F1))
  const removeIds = new Set(runsNow.map((r) => r.fx.id))
  const restoreIds = new Set([...prevHidden, ...runsNow.flatMap((r) => r.plan?.hs ?? [])])
  const hostNow: Host = { ...host, clips: host.clips.filter((c) => timeline.clips.some((x) => x.id === c.id)) }
  const cues: CueSet = drawSubs ? collectCues(project, timeline, hostNow, F0, F1, fps, restoreIds) : { cues: [], hide: [], from: 'none' }
  const subText = typeof args.subText === 'string' ? args.subText.trim() : typeof prevParams.subText === 'string' ? prevParams.subText : ''
  // 没字幕也没写固定的字：字幕行空着不好看，先不画（用户点名要画的照画）
  const showSubs = drawSubs && (cues.cues.length > 0 || Boolean(subText) || args.subtitles === true)
  if (drawSubs && !showSubs) notes.push('这一段没有字幕片段也没有转写：字幕行先不画（加了字幕后再调一次，或者 subText 写一句固定的字）')

  // 效果条放在哪：最上面那条有剪辑画面的轨上面（下面所有画面轨都进窗口）；layer:"host" = 紧贴主画面那条轨
  const trackIdx = (id: string): number => timeline.tracks.findIndex((t) => t.id === id)
  const contentNow = timeline.clips.filter((c) => !removeIds.has(c.id) && isContent(project, timeline, c) && overlaps(c, F0, F1))
  const topContent = str(args.layer) === 'host' ? host.trackId : [...new Set(contentNow.map((c) => c.trackId))].sort((a, b) => trackIdx(a) - trackIdx(b))[0] ?? host.trackId
  if (trackIdx(topContent) < 0) return fail('主画面那条轨在处理期间被删掉了，没改工程')

  const geom = pcGeomSummary(W, H, tpl.id, aspect, {
    scale: num(args.scale) ?? (typeof prevParams.scale === 'number' ? prevParams.scale : 1),
    offsetY: num(args.offsetY) ?? (typeof prevParams.offsetY === 'number' ? prevParams.offsetY : 0),
    chrome: num(args.chrome) ?? (typeof prevParams.chrome === 'number' ? prevParams.chrome : 1),
    showSub: showSubs,
    showChan: typeof args.showChannel === 'boolean' ? args.showChannel : prevParams.showChannel !== false
  })
  const issues = pcLayoutIssues(W, H, [aspect]).filter((i) => i.template === tpl.id)
  const channelNow = str(args.channel) || (typeof prevParams.channel === 'string' ? prevParams.channel : '')
  const subLine =
    cues.from === 'subtitles'
      ? `收了字幕轨「${cues.track}」的 ${cues.cues.length} 条字幕进字幕行（原字幕片段会隐藏）`
      : cues.from === 'transcript'
        ? `没有字幕片段，按转写断成 ${cues.cues.length} 条字幕`
        : drawSubs
          ? subText
            ? `没有字幕，字幕行写固定的「${subText}」`
            : '没有字幕'
          : '不画字幕行（subtitles:false）'

  if (dryRun) {
    return json({
      ok: true,
      dryRun: true,
      message: `只是方案，工程没动：电脑窗口 ${r2((F1 - F0) / fps)} 秒（${r2(F0 / fps)}–${r2(F1 / fps)}），模板 ${tpl.id} ${tpl.name}`,
      模板: `${tpl.group} · ${tpl.name}（${tpl.id}）：${tpl.desc}`,
      画幅: `${W}×${H}`,
      画面框比例: `${aspect}${aspect === 'auto' ? `（跟画幅一样 ${r2(W / H)}，画面不裁）` : ''}`,
      几何: geom,
      ...(issues.length ? { 排版问题: issues.map((i) => i.what) } : {}),
      字幕: subLine,
      前几条字幕: cues.cues.slice(0, 6).map(([a, b, t]) => `${r2(F0 / fps + a)}–${r2(F0 / fps + b)}s ${t}`),
      效果条放在: `轨道「${timeline.tracks[trackIdx(topContent)]?.name ?? topContent}」上面`,
      ...(notes.length ? { 提醒: notes } : {})
    })
  }

  const hideIds = new Set(cues.hide)
  let clips: Clip[] = timeline.clips
    .filter((c) => !removeIds.has(c.id))
    .map((c) => {
      let next = c
      if (restoreIds.has(c.id) && next.hidden && !hideIds.has(c.id)) {
        const { hidden: _hidden, ...rest } = next
        next = rest as Clip
      }
      const face = faceFor.get(c.id)
      if (face && !next.face) next = { ...next, face }
      if (hideIds.has(c.id)) next = { ...next, hidden: true }
      return next
    })
  let tracks: Track[] = timeline.tracks
  const fxLane = laneAbove(tracks, clips, topContent, F0, F1)
  if (!fxLane) return fail('电脑窗口效果轨建不出来')
  tracks = fxLane.tracks
  const fxAsset = ensureEffectAsset(project.assets, PC_WINDOW_ID, fps)
  if (!fxAsset) return fail('预览引擎里没有电脑窗口效果（fx-split-pc-window）')
  const plan: PcWindowPlan = {
    v: 1,
    ...(cues.cues.length ? { c: cues.cues } : {}),
    ...(hideIds.size ? { hs: [...hideIds] } : {}),
    ...(!drawSubs && (args.subtitles === false || prevPlan?.so) ? { so: 1 as const } : {})
  }

  // 效果条上手调过的样式参数保留（重做只换方案），这一次给了的覆盖
  const base: Record<string, string | number | boolean> = { ...(prevParams as Record<string, string | number | boolean>) }
  delete base.plan
  const texts: Array<[string, string]> = []
  for (const key of ['channel', 'title', 'winTitle'] as const) {
    if (typeof args[key] === 'string') texts.push([key, (args[key] as string).trim().slice(0, 60)])
  }
  const nums: Array<[string, number, number]> = [
    ['scale', 0.5, 1],
    ['offsetY', -0.3, 0.3],
    ['chrome', 0.6, 1.6],
    ['subScale', 0.6, 1.5],
    ['shadow', 0, 1],
    ['zoom', 1, 3]
  ]
  const values: Record<string, string | number | boolean> = {
    ...base,
    plan: encodePcWindowPlan(plan),
    template: tpl.id,
    aspect,
    subtitles: showSubs,
    ...Object.fromEntries(texts),
    ...picks,
    ...(typeof args.subText === 'string' ? { subText: args.subText.trim().slice(0, 80) } : {}),
    ...(avatarValue !== undefined ? { avatar: avatarValue } : {}),
    ...Object.fromEntries((['verified', 'showChannel', 'ambient', 'decor'] as const).filter((k) => typeof args[k] === 'boolean').map((k) => [k, args[k] as boolean])),
    ...Object.fromEntries(nums.filter(([k]) => num(args[k]) !== undefined).map(([k, lo, hi]) => [k, clamp(num(args[k]) as number, lo, hi)]))
  }
  const fxDef = effectAssetById(PC_WINDOW_ID)
  const fxClip: Clip = {
    id: createId('clip'),
    assetId: fxAsset.asset.id,
    trackId: fxLane.trackId,
    startFrame: F0,
    inFrame: 0,
    outFrame: F1 - F0,
    volume: 1,
    opacity: 1,
    hasVideo: true,
    hasAudio: false,
    effect: { id: PC_WINDOW_ID, durationFrames: F1 - F0, params: fxDef ? compactEffectParams(fxDef, values) : values }
  }
  clips = [...clips, fxClip]
  useEditor.setState({
    project: { ...mapTimeline(project, timeline.id, (item) => syncTimelineTracks({ ...item, tracks, clips })), assets: fxAsset.assets }
  })
  useEditor.getState().selectClip(fxClip.id)
  useEditor.getState().setStatus(`电脑窗口：${tpl.name} 已落到时间线`)

  // ⑥ 报告：轨道、上面会叠着的片段、别的分屏效果、抓帧时刻
  const finalTl = getTimeline(useEditor.getState().project, timeline.id)
  const idxOf = (id: string): number => finalTl.tracks.findIndex((t) => t.id === id)
  const trackName = (id: string): string => finalTl.tracks.find((t) => t.id === id)?.name ?? id
  const fxIdx = idxOf(fxLane.trackId)
  const nameOf = (c: Clip): string => useEditor.getState().project.assets.find((a) => a.id === c.assetId)?.name ?? c.id
  const above = finalTl.clips.filter((c) => !c.hidden && c.hasVideo && c.id !== fxClip.id && overlaps(c, F0, F1) && isVisualTrack(finalTl.tracks.find((t) => t.id === c.trackId)) && idxOf(c.trackId) >= 0 && idxOf(c.trackId) < fxIdx)
  const pictureAbove = above.filter((c) => !c.effect)
  if (pictureAbove.length)
    notes.push(`效果条上面还有 ${pictureAbove.length} 段画面（${pictureAbove.slice(0, 4).map(nameOf).join('、')}${pictureAbove.length > 4 ? '…' : ''}）：叠在窗口上面、不进画面框；想放进窗口就挪到效果条下面的轨`)
  const otherSplits = finalTl.clips.filter((c) => c.id !== fxClip.id && c.effect?.id?.startsWith('fx-split-') && overlaps(c, F0, F1))
  if (otherSplits.length) notes.push(`这一段还有 ${otherSplits.length} 条别的分屏类效果（${otherSplits.slice(0, 3).map(nameOf).join('、')}）：一个时间只认最上面那条分屏效果，重叠的地方电脑窗口可能不出来`)
  const leftSubs = showSubs ? finalTl.clips.filter((c) => !c.hidden && finalTl.tracks.find((t) => t.id === c.trackId)?.kind === 'subtitle' && overlaps(c, F0, F1)).length : 0
  if (leftSubs) notes.push(`还有 ${leftSubs} 条字幕片段跨在这一段的边上没隐藏，会压在窗口上（挪一下或删掉）`)
  if (!channelNow) notes.push('频道名还是默认的「我的频道」：给 channel 改成用户的频道名')
  const D = (F1 - F0) / fps
  const caps = [0.15, 0.45, Math.min(1.4, D * 0.5)]
  const firstSwitch = cues.cues.find((c, i) => i > 0 && c[0] > 1.2)
  if (firstSwitch) caps.push(firstSwitch[0] + 0.12)
  caps.push(D * 0.6)
  if (str(values.exit) && values.exit !== 'none') caps.push(D - 0.2)
  const timesSec = [...new Set(caps.map((t) => r2(F0 / fps + clamp(t, 0, D - 0.5 / fps) + 0.5 / fps)))].sort((a, b) => a - b).slice(0, 8)
  previewLog.info('agent', '电脑窗口落地', { template: tpl.id, aspect, cues: cues.cues.length, hidden: hideIds.size, faces: faceFor.size, replaced: runsNow.length, sec: r2(D) })
  return json({
    ok: true,
    message: `电脑窗口做好了：${tpl.group} · ${tpl.name}（${tpl.id}），${r2(D)} 秒（${r2(F0 / fps)}–${r2(F1 / fps)}）${runsNow.length ? '（替换了上一次做的）' : ''}`,
    模板: `${tpl.desc}`,
    画幅: `${W}×${H}`,
    画面框比例: `${aspect}${aspect === 'auto' ? '（跟画幅一样，剪辑画面不裁）' : aspect === 'fill' ? '（铺满窗口剩下的地方，画面按人脸裁）' : '（画面按人脸取景裁进画面框）'}`,
    几何: geom,
    ...(issues.length ? { 排版问题: issues.map((i) => i.what) } : {}),
    字幕: subLine.replace('会隐藏', `已隐藏 ${hideIds.size} 条`),
    ...(faceFor.size ? { 人脸: `${faceFor.size} 段画面自动标了人脸框（画面框按它取景）` } : {}),
    轨道: {
      主画面: trackName(host.trackId),
      电脑窗口效果: trackName(fxLane.trackId),
      说明: '效果条下面所有画面轨（这一刻有的画面按层叠好）都放进窗口的画面框；效果条上面轨道的东西照常叠在最上层'
    },
    抓帧: {
      timesSec,
      看什么: '窗口有没有出画、四周留白是否均匀；最小化 / 最大化 / 关闭三个按钮有没有图标；画面框里的画面有没有被拉伸（人脸在不在画面框里）；字幕在不在字幕行里没出格；频道头像 / 名字 / 标题对不对；开场那几帧窗口是不是在弹出'
    },
    怎么改:
      `换模板：再调 make_pc_window 给 template（${TEMPLATE_LIST}）；画面框比例：aspect（${PC_ASPECT_OPTIONS.map(([v]) => v).join(' / ')}，或 "宽:高"）；` +
      '频道：channel / title / winTitle / avatar（素材 id / 图片路径 / avatarSvg 写 SVG / "none" 默认头像）/ verified / showChannel；' +
      '字幕：subtitles / subScale / font / subAnim / subText；窗口：scale / offsetY / chrome / shadow / zoom / bg / decor；动画：enter / exit / ambient。' +
      '也可以 set_packaging_params 改这条效果条（plan 是工具写的字幕，别手改；改了时间线上的字幕要再调一次才会进窗口）',
    ...(notes.length ? { 提醒: notes } : {})
  })
}

/** agentTools 分派进来：不是这组工具返回 null */
export async function runPcWindowTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  if (!PC_WINDOW_TOOL_NAMES.has(name)) return null
  try {
    return await makeTool(args)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    previewLog.warn('agent', '电脑窗口失败', { tool: name, message })
    return fail(`电脑窗口没做成：${message}`)
  }
}
