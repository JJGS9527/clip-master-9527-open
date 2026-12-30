/**
 * 小窗类卡点（蒙版快切片头 make_mask_cut_opener / 小窗卡点 make_pip_window_beats）共用的落地流程：
 * 挑素材 → 测拍点、换成时间线上的 1/4 拍网格 → 每段画面按「第几个 1/4 拍上轨 / 下轨、怎么摆」换成帧号 →
 * 同时在场的几段各占一条画面轨 → 挑入点 → 一次写进时间线（画面片段 + 一条效果条 + 配乐和拍点标记），一步撤销。
 *
 * 两个工具只管排「哪一拍放哪段、怎么摆」（模板），画面全在预览引擎里画（splitWindows.ts）。
 * 方案按片段 id 记着每段，所以同一刻开始的几段（三联排）也认得清。
 */
import {
  assetIdsInFolder,
  clipEndFrame,
  clipStreamsForAsset,
  createId,
  findAssetFolder,
  folderPathLabel,
  getTimeline,
  insertTrackOfKind,
  mapTimeline,
  syncTimelineTracks,
  type Asset,
  type Clip,
  type Project,
  type Timeline,
  type Track
} from '@kb/project-schema'
import {
  compactEffectParams,
  decodeWinPlan,
  effectAssetById,
  encodeWinPlan,
  previewLog,
  type WinOverlay,
  type WinPlan,
  type WinShot,
  type WinView
} from '@kb/preview-engine'
import { toolEditor as useEditor } from '../store'
import { resolveVideoMusicArg } from './audioSplit'
import type { AgentToolResult } from './agentTools'
import { ensureEffectAsset, freeOn, laneAbove, musicBeats, pickMusic } from './colorSplitTools'

export type Raw = Record<string, unknown>

export const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
export const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
export const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '')
export const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined
export const r2 = (v: number): number => Math.round(v * 100) / 100
export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))

const MARKER_COLOR = '#38BDF8'
const VIDEO_KINDS = new Set(['video', 'mixed'])

const isPicture = (a: Asset): boolean => a.kind === 'video' || a.kind === 'image'

function byRef(project: Project, ref: string): Asset | undefined {
  return project.assets.find((a) => a.id === ref) ?? project.assets.find((a) => a.name === ref) ?? project.assets.find((a) => a.path === ref)
}

export type PickedClip = { asset: Asset; inSec?: number }

/** 素材三种给法：clips 点名（可带入点）/ folder 一个文件夹 / 都不给 = 素材库里全部视频和图片（抠好的透明素材不算） */
export function pickMaterials(args: Raw): { ok: true; clips: PickedClip[]; from: string } | { ok: false; result: AgentToolResult } {
  const project = useEditor.getState().project
  const list = Array.isArray(args.clips) ? (args.clips as unknown[]) : Array.isArray(args.assetIds) ? (args.assetIds as unknown[]) : null
  if (list && list.length) {
    const errors: string[] = []
    const out: PickedClip[] = []
    list.forEach((item, k) => {
      const o = item && typeof item === 'object' && !Array.isArray(item) ? (item as Raw) : { asset: item }
      const ref = str(o.asset) || str(o.assetId) || str(o.id)
      if (!ref) {
        errors.push(`第 ${k + 1} 段：要给 asset（素材 id）`)
        return
      }
      const asset = byRef(project, ref)
      if (!asset) {
        errors.push(`第 ${k + 1} 段：素材库里没有「${ref}」（list_assets 查 id）`)
        return
      }
      if (!isPicture(asset)) {
        errors.push(`第 ${k + 1} 段：「${asset.name}」是${asset.kind === 'audio' ? '音频' : asset.kind}，这里要视频或图片`)
        return
      }
      const inSec = num(o.inSec ?? o.startSec)
      out.push({ asset, ...(inSec !== undefined ? { inSec: Math.max(0, inSec) } : {}) })
    })
    if (errors.length) return { ok: false, result: fail(`素材有 ${errors.length} 处问题，一段都没处理`, { 问题: errors.slice(0, 12) }) }
    return { ok: true, clips: out, from: `点名的 ${out.length} 段` }
  }
  const folderRef = str(args.folder)
  let pics = project.assets.filter((a) => isPicture(a) && !a.alpha)
  let from = `素材库里全部 ${pics.length} 个视频 / 图片`
  if (folderRef) {
    const folder = findAssetFolder(project.folders, folderRef)
    if (!folder) {
      return { ok: false, result: fail(`没有素材文件夹「${folderRef}」`, { 有这些: (project.folders ?? []).map((f) => folderPathLabel(project.folders, f.id)).slice(0, 30) }) }
    }
    const inside = new Set(assetIdsInFolder(project.assets, project.folders, folder.id))
    pics = pics.filter((a) => inside.has(a.id))
    from = `文件夹「${folderPathLabel(project.folders, folder.id)}」里的 ${pics.length} 个视频 / 图片`
  }
  if (!pics.length) {
    return { ok: false, result: fail(folderRef ? `文件夹「${folderRef}」里没有视频或图片` : '素材库里没有视频或图片：先导入（import_media），或者 clips 点名') }
  }
  return { ok: true, clips: pics.map((asset) => ({ asset })), from }
}

/** 上一次做的那一段：工具落的这个效果条（plan 里记着放了哪些画面片段） */
export type Previous = { fx: Clip[]; shots: Clip[]; start: number; end: number; trackIds: string[] }

export function previousRun(timeline: Timeline, effectId: string): Previous | null {
  const fx = timeline.clips.filter((c) => c.effect?.id === effectId && (decodeWinPlan(c.effect.params?.plan)?.c?.length ?? 0) > 0)
  if (!fx.length) return null
  const ids = new Set(fx.flatMap((c) => decodeWinPlan(c.effect?.params?.plan)?.c ?? []))
  const shots = timeline.clips.filter((c) => ids.has(c.id))
  const idx = new Map(timeline.tracks.map((t, i) => [t.id, i]))
  // 从下往上（轨道表里序号大 = 在下面）
  const trackIds = [...new Set(shots.map((c) => c.trackId))].sort((a, b) => (idx.get(b) ?? 0) - (idx.get(a) ?? 0))
  return { fx, shots, start: Math.min(...fx.map((c) => c.startFrame)), end: Math.max(...fx.map(clipEndFrame)), trackIds }
}

/** 摆法（时间 q = 相对这段开始的第几个 1/4 拍；wipe / strip 的 dq = 用几个 1/4 拍走完） */
export type ViewSpec =
  | { q: number; k: 'full' }
  | { q: number; k: 'scale'; s: number }
  | { q: number; k: 'band'; y: number; h: number }
  | { q: number; k: 'box'; x: number; y: number; w: number; h: number; m?: 1 }
  | { q: number; k: 'wipe'; dir: 'l' | 'r' | 't' | 'b'; dq: number }
  | { q: number; k: 'strip'; dq: number; o?: 'h' }
  // 下面几种见 splitWindows.ts 的 WinView：多边形蒙版 / 圆形蒙版（dq = 0 定住）/ 百叶窗 / 开门 / 文字蒙版（dq = 0 不推近）
  | { q: number; k: 'poly'; p: number[][] }
  | { q: number; k: 'iris'; r0: number; r1: number; dq: number; x?: number; y?: number }
  | { q: number; k: 'bars'; n: number; dq: number; o?: 'h' }
  | { q: number; k: 'door'; dq: number; o?: 'h' }
  | { q: number; k: 'text'; dq: number }

/**
 * 模板里的一段：第 startQ 个 1/4 拍上轨、endQ 下轨（相对整段开头），z 层序，role 给报告看（「左窗」「三联排中」…）。
 * mat 不写 = 按顺序轮着取下一个素材。
 */
export type RoleSpec = { startQ: number; endQ: number; views: ViewSpec[]; z: number; role: string; sh?: boolean; bl?: boolean }
export type OverlaySpec = { k: WinOverlay['k']; startQ: number; endQ: number; c?: 'light' | 'dark'; frames?: number }

export type Template = { roles: RoleSpec[]; overlays: OverlaySpec[]; totalQ: number; tailQ: number }

export type LandOptions = {
  effectId: string
  /** 效果名（报告 / 日志用） */
  label: string
  args: Raw
  materials: PickedClip[]
  /** 按拍长出模板（拍长秒）：拍子快慢不同，模板可以换成半拍 / 两拍一档 */
  template: (beatSec: number) => Template
  /** 写进效果参数的额外值（标题、片尾字…） */
  values: Record<string, number | string | boolean>
  /** 抓帧：模板里值得看的几个时刻（相对整段开头的 1/4 拍） */
  captureQ: number[]
  /** 落地成功的一句话（拿到段数、总长） */
  summary: (info: { shots: number; totalSec: number; tracks: number }) => string
  /** dryRun 也给的段落说明（哪几段、什么顺序、随机种子…） */
  outline?: string
  check: string
  howTo: string
}

type Placed = RoleSpec & { mat: PickedClip; use: number; uses: number; first: boolean; start: number; end: number; track: number; inFrame: number; outFrame: number; note?: string }

/** 同时在场的几段各占一条轨：按开始先后，放进第一条已经空出来的轨，都占着就加一条 */
function assignTracks(shots: Placed[]): number {
  const busy: number[] = []
  const order = [...shots].sort((a, b) => a.start - b.start || a.z - b.z)
  for (const s of order) {
    let t = busy.findIndex((until) => until <= s.start)
    if (t < 0) {
      busy.push(0)
      t = busy.length - 1
    }
    s.track = t
    busy[t] = s.end
  }
  return busy.length
}

export async function landWindowBeats(opts: LandOptions): Promise<AgentToolResult> {
  const { args } = opts
  // music 点名的是一条带声音的视频：先把它的音轨分成音频素材（必须在读工程快照之前，新素材才在快照里）
  const videoMusic = await resolveVideoMusicArg(args)
  if (videoMusic.error) return fail(videoMusic.error)
  const project0 = useEditor.getState().project
  const timeline0 = getTimeline(project0)
  const fps = Math.max(1, project0.fps)
  const notes: string[] = []
  if (videoMusic.note) notes.push(videoMusic.note)
  const dryRun = args.dryRun === true
  const keepAudio = args.keepAudio === true

  // ① 配乐和拍点
  const music = pickMusic(args, project0, timeline0)
  if ('error' in music) return fail(music.error, music.extra)
  if (music.note) notes.push(music.note)
  const beats = await musicBeats(music.asset, num(args.bpm))
  if ('error' in beats) return fail(beats.error)
  const beatSec = beats.beatSec > 0 ? beats.beatSec : 0.5
  const tpl = opts.template(beatSec)
  if (!tpl.roles.length) return fail('模板里一段画面都没有（sections / moves 给得不对）')

  // ② 时间：拍点换到时间线上，再细分成 1/4 拍
  const prev = previousRun(timeline0, opts.effectId)
  const startArg = num(args.startSec)
  const prevIds = new Set([...(prev?.shots ?? []), ...(prev?.fx ?? [])].map((c) => c.id))
  const assetOf = (c: Clip): Asset | undefined => project0.assets.find((a) => a.id === c.assetId)
  /**
   * 接在已有画面后面：画面片段 + 分屏类效果条（片头的标题卡、片尾字卡下面没有画面片段，效果条比画面长），
   * 这一次要替换掉的上一次那几条不算。
   */
  const pictureEnd = timeline0.clips
    .filter((c) => {
      if (prevIds.has(c.id)) return false
      if (c.effect?.id?.startsWith('fx-split-')) return true
      const a = assetOf(c)
      return Boolean(a && c.hasVideo && isPicture(a))
    })
    .reduce((m, c) => Math.max(m, clipEndFrame(c)), 0)
  const frameT = (t: number): number => Math.max(0, Math.round(t * fps)) / fps
  let T0: number
  let musicIn: number
  let grid: number[]
  if (music.clip) {
    const c = music.clip
    const cStart = c.startFrame / fps
    const cIn = c.inFrame / fps
    T0 = frameT(startArg ?? (prev ? prev.start / fps : cStart))
    musicIn = cIn
    grid = beats.beats.filter((b) => b >= cIn).map((t) => cStart + (t - cIn))
  } else {
    // 新放：入点对在声音开始后的第一个强拍上，第一段画面和第一拍一起出来
    const skip = num(args.musicStartSec) ?? Math.max(0, beats.soundStart - 0.02)
    const downbeat = beats.bars.find((b) => b >= skip - 0.01) ?? beats.beats.find((b) => b >= skip - 0.01) ?? skip
    musicIn = frameT(downbeat)
    T0 = frameT(startArg ?? (prev ? prev.start / fps : pictureEnd / fps))
    const base = T0
    const mIn = musicIn
    grid = beats.beats.filter((b) => b >= mIn - 1e-3).map((t) => base + (t - mIn))
  }
  const steps = [T0, ...grid.filter((t) => t > T0 + 0.12)]
  const stepAt = (i: number): number => (i < steps.length ? steps[i] : steps[steps.length - 1] + (i - steps.length + 1) * beatSec)
  /** 第 pos 拍（可以是小数）在时间线上的秒：相邻两拍之间线性插 */
  const beatAt = (pos: number): number => {
    const i = Math.floor(pos)
    const a = stepAt(i)
    return a + (stepAt(i + 1) - a) * (pos - i)
  }
  const qTime = (q: number): number => beatAt(q / 4)
  const frameOf = (t: number): number => Math.max(0, Math.round(t * fps))
  const qFrame = (q: number): number => frameOf(qTime(q))
  const musicEndTl = music.clip ? Infinity : T0 + Math.max(0, beats.duration - musicIn)

  // ③ 歌放不下整个模板：从后面砍掉放不下的段（片尾字卡、标题卡这些层跟着砍）
  let roles = tpl.roles
  let overlays = tpl.overlays
  let totalQ = tpl.totalQ
  const endLimit = musicEndTl + 0.05
  if (qTime(totalQ + tpl.tailQ) > endLimit) {
    let q = totalQ
    while (q > 4 && qTime(q + tpl.tailQ) > endLimit) q -= 1
    const cut = q
    const before = roles.length
    roles = roles.filter((r) => r.startQ < cut).map((r) => ({ ...r, endQ: Math.min(r.endQ, cut + tpl.tailQ) }))
    overlays = overlays.filter((o) => o.startQ < cut).map((o) => ({ ...o, endQ: Math.min(o.endQ, cut + tpl.tailQ) }))
    totalQ = cut
    notes.push(`歌只够放到第 ${r2(cut / 4)} 拍，后面 ${before - roles.length} 段没放：换一首长一点的歌，或者少放几段`)
    if (!roles.length) return fail('歌太短，一段画面都放不下')
  }

  // ④ 素材按出场顺序轮着取；同一条视频用几次，入点就在整条里错开取几次
  const mats = opts.materials
  const usesOf = new Map<string, number>()
  roles.forEach((_, k) => {
    const m = mats[k % mats.length]
    usesOf.set(m.asset.id, (usesOf.get(m.asset.id) ?? 0) + 1)
  })
  if (roles.length > mats.length) {
    notes.push(`模板要 ${roles.length} 段画面，素材只有 ${mats.length} 个：素材轮着用（同一条视频每次取后面一截），素材多一点更好看`)
  }
  const useCount = new Map<string, number>()
  const seen = new Set<PickedClip>()
  const placed: Placed[] = roles.map((r, k) => {
    const mat = mats[k % mats.length]
    const use = useCount.get(mat.asset.id) ?? 0
    useCount.set(mat.asset.id, use + 1)
    const first = !seen.has(mat)
    seen.add(mat)
    const start = qFrame(r.startQ)
    const end = Math.max(start + 1, qFrame(r.endQ))
    return { ...r, mat, use, uses: usesOf.get(mat.asset.id) ?? 1, first, start, end, track: 0, inFrame: 0, outFrame: 0 }
  })
  const F0 = qFrame(0)
  const Fend = Math.max(...placed.map((s) => s.end), qFrame(totalQ + tpl.tailQ))
  for (const s of placed) {
    const len = s.end - s.start
    const a = s.mat.asset
    if (a.kind === 'image') {
      s.inFrame = 0
      s.outFrame = len
      continue
    }
    const total = Math.max(1, a.durationFrames || Math.round((a.durationSec || 0) * fps))
    if (total <= len) {
      s.inFrame = 0
      s.outFrame = total
      s.note = `「${a.name}」只有 ${r2(total / fps)} 秒，比这一段在场的时间（${r2(len / fps)} 秒）短：放到底，后面露底色`
      continue
    }
    const room = total - len
    let inF: number
    if (s.mat.inSec !== undefined && s.first) inF = Math.round(s.mat.inSec * fps)
    else if (s.uses <= 1) inF = Math.round(room * 0.3)
    else inF = Math.round(room * (0.08 + (0.84 * s.use) / Math.max(1, s.uses - 1)))
    s.inFrame = clamp(inF, 0, room)
    s.outFrame = s.inFrame + len
  }
  const trackCount = assignTracks(placed)
  const totalSec = (Fend - F0) / fps
  const perShot = placed.map((s, k) => ({
    第几段: k + 1,
    摆法: s.role,
    素材: s.mat.asset.name,
    ...(s.mat.asset.kind === 'video' ? { 入点秒: r2(s.inFrame / fps) } : {}),
    开始秒: r2(s.start / fps),
    在场秒: r2((s.end - s.start) / fps),
    ...(s.note ? { 提醒: s.note } : {})
  }))
  for (const s of placed) if (s.note) notes.push(s.note)
  const summary = {
    音乐: `${music.asset.name}（${beats.source}，${music.clip ? '用时间线上那一段' : `从 ${r2(musicIn)} 秒的强拍进`}）`,
    节奏: `一拍 ≈ ${r2(beatSec)} 秒，1/4 拍 ≈ ${r2(beatSec / 4)} 秒（小窗都踩在 1/4 拍上）`,
    总长: `${r2(totalSec)} 秒（${r2(F0 / fps)}–${r2(Fend / fps)}），${placed.length} 段画面，同时在场最多 ${trackCount} 段`
  }
  const captures = [...new Set(opts.captureQ.filter((q) => q < totalQ + tpl.tailQ).map((q) => r2(qFrame(q) / fps + 0.5 / fps)))].slice(0, 10)

  if (dryRun) {
    return json({
      ok: true,
      dryRun: true,
      message: `只是方案，工程没动：${summary.总长}`,
      ...summary,
      ...(opts.outline ? { 段落: opts.outline } : {}),
      每段: perShot.slice(0, 80),
      ...(notes.length ? { 提醒: notes } : {})
    })
  }

  // ⑤ 改时间线（一次写进去，一步撤销）
  const musicLane = music.clip ? '' : useEditor.getState().ensureAudioTrack('music', F0, Fend, timeline0.id)
  const project = useEditor.getState().project
  const timeline = getTimeline(project, timeline0.id)
  const prevNow = previousRun(timeline, opts.effectId)
  const removed = new Set([...(prevNow?.fx ?? []), ...(prevNow?.shots ?? [])].map((c) => c.id))
  let clips = timeline.clips.filter((c) => !removed.has(c.id))
  let tracks: Track[] = timeline.tracks
  // 最下面那条画面轨：上次那条（还在、没锁、这段空着）> 最下面一条这段空着的画面轨 > 新建；往上一条条接
  const lowestPrev = prevNow?.trackIds[0]
  let lowerId = lowestPrev && tracks.some((t) => t.id === lowestPrev && !t.locked) && freeOn(clips, lowestPrev, F0, Fend) ? lowestPrev : ''
  if (!lowerId) {
    const lanes = [...tracks].reverse().filter((t) => VIDEO_KINDS.has(t.kind) && !t.locked)
    lowerId = lanes.find((t) => freeOn(clips, t.id, F0, Fend))?.id ?? ''
  }
  if (!lowerId) {
    const inserted = insertTrackOfKind(tracks, 'video')
    tracks = inserted.tracks
    lowerId = inserted.track.id
  }
  const laneIds = [lowerId]
  for (let t = 1; t < trackCount; t += 1) {
    const up = laneAbove(tracks, clips, laneIds[t - 1], F0, Fend)
    if (!up) return fail(`第 ${t + 1} 条画面轨建不出来`)
    tracks = up.tracks
    laneIds.push(up.trackId)
  }
  const fxLane = laneAbove(tracks, clips, laneIds[laneIds.length - 1], F0, Fend)
  if (!fxLane) return fail('效果轨建不出来')
  tracks = fxLane.tracks
  let assets = project.assets
  const fxAsset = ensureEffectAsset(assets, opts.effectId, fps)
  if (!fxAsset) return fail(`预览引擎里没有${opts.label}效果（${opts.effectId}）`)
  assets = fxAsset.assets
  const added: Clip[] = []
  const ids: string[] = []
  for (const s of placed) {
    const a = s.mat.asset
    const id = createId('clip')
    ids.push(id)
    added.push({
      id,
      assetId: a.id,
      trackId: laneIds[s.track],
      startFrame: s.start,
      inFrame: s.inFrame,
      outFrame: Math.max(s.inFrame + 1, s.outFrame),
      // 混剪只听配乐：视频原声默认静音（keepAudio:true 保留）
      volume: keepAudio ? 1 : 0,
      opacity: 1,
      ...clipStreamsForAsset(a)
    })
  }
  // 同一刻开始的几段按轨道从下往上记个序号（片段 id 对不上时按它认）
  const sameStart = new Map<number, Placed[]>()
  for (const s of placed) sameStart.set(s.start, [...(sameStart.get(s.start) ?? []), s])
  const lOf = new Map<Placed, number>()
  for (const group of sameStart.values()) {
    if (group.length < 2) continue
      ;[...group].sort((a, b) => a.track - b.track).forEach((s, i) => lOf.set(s, i))
  }
  const secOf = (s: Placed, q: number): number => (qFrame(s.startQ + q) - s.start) / fps
  const durOf = (s: Placed, q: number, dq: number): number => Math.max(1 / fps, qTime(s.startQ + q + dq) - qTime(s.startQ + q))
  const shots: WinShot[] = placed.map((s, k) => {
    const v: WinView[] = s.views.map((spec): WinView => {
      const a = Math.max(0, secOf(s, spec.q))
      switch (spec.k) {
        case 'full':
          return { a, k: 'full' }
        case 'scale':
          return { a, k: 'scale', s: spec.s }
        case 'band':
          return { a, k: 'band', y: spec.y, h: spec.h }
        case 'box':
          return { a, k: 'box', x: spec.x, y: spec.y, w: spec.w, h: spec.h, ...(spec.m ? { m: 1 as const } : {}) }
        case 'wipe':
          return { a, k: 'wipe', dir: spec.dir, d: durOf(s, spec.q, spec.dq) }
        case 'strip':
          return { a, k: 'strip', d: durOf(s, spec.q, spec.dq), ...(spec.o ? { o: spec.o } : {}) }
        case 'poly':
          return { a, k: 'poly', p: spec.p }
        case 'iris':
          return {
            a,
            k: 'iris',
            r0: spec.r0,
            r1: spec.r1,
            d: spec.dq > 0 ? durOf(s, spec.q, spec.dq) : 0,
            ...(spec.x !== undefined ? { x: spec.x } : {}),
            ...(spec.y !== undefined ? { y: spec.y } : {})
          }
        case 'bars':
          return { a, k: 'bars', n: spec.n, d: durOf(s, spec.q, spec.dq), ...(spec.o ? { o: spec.o } : {}) }
        case 'door':
          return { a, k: 'door', d: durOf(s, spec.q, spec.dq), ...(spec.o ? { o: spec.o } : {}) }
        case 'text':
          return { a, k: 'text', d: spec.dq > 0 ? durOf(s, spec.q, spec.dq) : 0 }
      }
    })
    return {
      t: (s.start - F0) / fps,
      id: ids[k],
      ...(lOf.has(s) ? { l: lOf.get(s) } : {}),
      z: s.z,
      v,
      ...(s.sh ? { sh: 1 as const } : {}),
      ...(s.bl ? { bl: 1 as const } : {})
    }
  })
  const winOverlays: WinOverlay[] = overlays.map((o) => {
    const t0 = (qFrame(o.startQ) - F0) / fps
    const d = o.frames ? o.frames / fps : Math.max(1 / fps, (qFrame(o.endQ) - qFrame(o.startQ)) / fps)
    return { k: o.k, t: t0, d, ...(o.c ? { c: o.c } : {}) }
  })
  const plan: WinPlan = { v: 1, s: shots, ...(winOverlays.length ? { o: winOverlays } : {}), c: ids }
  const fxDef = effectAssetById(opts.effectId)
  const values = { plan: encodeWinPlan(plan), ...opts.values } as Record<string, number | string | boolean>
  const fxClip: Clip = {
    id: createId('clip'),
    assetId: fxAsset.asset.id,
    trackId: fxLane.trackId,
    startFrame: F0,
    inFrame: 0,
    outFrame: Fend - F0,
    volume: 1,
    opacity: 1,
    hasVideo: true,
    hasAudio: false,
    effect: { id: opts.effectId, durationFrames: Fend - F0, params: fxDef ? compactEffectParams(fxDef, values) : values }
  }
  clips = [...clips, ...added, fxClip]

  // 配乐：裁到片尾、淡出；每段上轨的拍点写成配乐上的标记
  const cuts = [...new Set(placed.map((s) => s.start))].sort((a, b) => a - b)
  const fadeFrames = Math.max(2, Math.round(Math.min(1.5, Math.max(0.3, tpl.tailQ * (beatSec / 4))) * fps))
  let musicNote = ''
  if (music.clip) {
    const c = clips.find((x) => x.id === music.clip?.id)
    const track = tracks.find((t) => t.id === c?.trackId)
    if (c && track && !track.locked) {
      const wantOut = c.inFrame + (Fend - c.startFrame)
      const maxOut = Math.max(c.outFrame, music.asset.durationFrames || c.outFrame)
      const outFrame = clamp(wantOut, c.inFrame + 1, maxOut)
      const markers = cuts.filter((f) => f >= c.startFrame && f < c.startFrame + (outFrame - c.inFrame)).map((f) => ({ frame: f - c.startFrame, color: MARKER_COLOR }))
      const audio = { speed: 1, pitch: 0, pan: 0, fadeInFrames: 0, ...(c.audio ?? {}), fadeOutFrames: fadeFrames }
      clips = clips.map((x) => (x.id === c.id ? { ...x, outFrame, markers, audio } : x))
      musicNote = outFrame < c.outFrame ? '时间线上的配乐裁到片尾、淡出' : outFrame > c.outFrame ? '时间线上的配乐拉长到片尾、淡出' : '配乐正好到片尾、淡出'
      if (wantOut > maxOut) notes.push('配乐比画面短：最后一段没有音乐')
    } else musicNote = '配乐那条轨锁着，没动它（拍点照样按它算）'
  } else {
    const inFrame = Math.round(musicIn * fps)
    const outFrame = Math.min(music.asset.durationFrames || Number.MAX_SAFE_INTEGER, inFrame + (Fend - F0))
    const markers = cuts.filter((f) => f >= F0 && f < F0 + (outFrame - inFrame)).map((f) => ({ frame: f - F0, color: MARKER_COLOR }))
    clips = [
      ...clips,
      {
        id: createId('clip'),
        assetId: music.asset.id,
        trackId: musicLane,
        startFrame: F0,
        inFrame,
        outFrame,
        volume: 1,
        opacity: 1,
        hasVideo: false,
        hasAudio: true,
        markers,
        audio: { speed: 1, pitch: 0, pan: 0, fadeInFrames: 0, fadeOutFrames: fadeFrames }
      }
    ]
    musicNote = `配乐放在 ${r2(F0 / fps)} 秒，从歌的第 ${r2(musicIn)} 秒（强拍）进，片尾淡出`
  }
  useEditor.setState({
    project: { ...mapTimeline(project, timeline.id, (item) => syncTimelineTracks({ ...item, tracks, clips })), assets }
  })
  useEditor.getState().selectClip(fxClip.id)
  const finalTl = getTimeline(useEditor.getState().project, timeline.id)
  const trackName = (id: string): string => finalTl.tracks.find((t) => t.id === id)?.name ?? id
  previewLog.info('agent', `${opts.label}落地`, { shots: placed.length, tracks: trackCount, bpm: beats.bpm, totalSec: r2(totalSec), removed: removed.size })
  return json({
    ok: true,
    message: `${opts.summary({ shots: placed.length, totalSec, tracks: trackCount })}${prevNow ? `（替换了上一次做的 ${prevNow.shots.length} 段）` : ''}`,
    ...summary,
    配乐: musicNote,
    原声: keepAudio ? '视频原声保留' : '视频原声静音（混剪只听配乐；keepAudio:true 保留）',
    轨道: {
      画面: `${laneIds.map(trackName).join(' / ')}（同时在场的几段各占一条）`,
      [`${opts.label}效果`]: trackName(fxLane.trackId),
      说明: '效果条上面轨道的图片 / 视频（台标、角标）照常叠在最上层，不会被收进来'
    },
    每段: perShot.slice(0, 80),
    抓帧: { timesSec: captures, 看什么: opts.check },
    怎么改: opts.howTo,
    ...(notes.length ? { 提醒: notes } : {})
  })
}
