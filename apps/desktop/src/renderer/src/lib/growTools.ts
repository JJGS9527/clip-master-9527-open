/**
 * 万物生长（make_grow_beats）：一组照片 + 一首歌 → 每张照片从上一张上面「长出来」：
 * 近处的地面先从画面底边升上来，建筑、树一块块从近到远升起（远处的从近处后面冒出来），天空最后升上来盖满，
 * 长完停一下，下一拍再长下一张。第一张从黑场里长出来。
 *
 * 参考片（tmp-audit/beat-refs/C，112 BPM，前 10 秒逐帧量；分层和运动的口径见 preview-engine/src/growLayers.ts）：
 * - 每张约 1.4 秒（≈ 3 拍）：1.0–1.3 秒长完、停 0.25–0.5 秒；
 * - 每块的顶边从画面底边出发，三次缓出升到原位（地面约 0.3 秒、天空 0.6–0.7 秒），动的时候竖向动态模糊很重。
 *
 * 落时间线：照片两条画面轨交替放，每张从它开始长的那一拍上轨、到下一张长完下轨（下一张长的时候它在底下）；
 * 上面一条效果轨放一条 fx-split-grow 盖住整段，每张从第几秒开始长、长多久、深度图写进它的隐藏参数 plan。
 * 深度图在主进程算（Depth Anything V2 Small，window.desktop.depthMap，有缓存），分层在预览引擎里按深度图现算，
 * 预览和导出同一条管线。配乐裁到片尾淡出，每张开始长的拍点写成配乐上的标记。再调一次 = 整段重做（旧的先删掉），一步撤销。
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
  GROW_ID,
  compactEffectParams,
  decodeGrowPlan,
  effectAssetById,
  encodeGrowPlan,
  growLayersFromNearness,
  previewLog,
  type GrowLayers,
  syntheticNearness,
  type ObjectDescriptor,
  type GrowPhase
} from '@kb/preview-engine'
import { toolEditor as useEditor } from '../store'
import { resolveVideoMusicArg } from './audioSplit'
import { DEPTH_MODEL_ID } from '../../../shared/depthMap'
import type { AgentToolResult } from './agentTools'
import { ensureEffectAsset, freeOn, laneAbove, musicBeats, pickMusic } from './colorSplitTools'

type Raw = Record<string, unknown>

export const GROW_TOOL_NAMES: ReadonlySet<string> = new Set(['make_grow_beats'])

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '')
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined
const r2 = (v: number): number => Math.round(v * 100) / 100
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))

const MARKER_COLOR = '#84CC16'
const VIDEO_KINDS = new Set(['video', 'mixed'])
/** 参考片一张约 1.45 秒（112 BPM 的 3 拍；长 1.0–1.3 秒 + 停 0.25–0.5 秒） */
const REF_PERIOD_SEC = 1.45
/** 长完至少停这么久，看得清这一张 */
const MIN_HOLD_SEC = 0.15

function byRef(project: Project, ref: string): Asset | undefined {
  return project.assets.find((a) => a.id === ref) ?? project.assets.find((a) => a.name === ref) ?? project.assets.find((a) => a.path === ref)
}

/** 照片三种给法：images 点名 / folder 一个文件夹 / 都不给 = 素材库里全部图片（抠好的透明图不算）。视频不收 */
function pickImages(args: Raw): { ok: true; images: Asset[]; from: string } | { ok: false; result: AgentToolResult } {
  const project = useEditor.getState().project
  const list = Array.isArray(args.images) ? (args.images as unknown[]) : Array.isArray(args.assetIds) ? (args.assetIds as unknown[]) : null
  if (list && list.length) {
    const errors: string[] = []
    const out: Asset[] = []
    list.forEach((item, k) => {
      const o = item && typeof item === 'object' && !Array.isArray(item) ? (item as Raw) : { asset: item }
      const ref = str(o.asset) || str(o.assetId) || str(o.id)
      if (!ref) {
        errors.push(`第 ${k + 1} 张：要给 asset（素材 id）`)
        return
      }
      const asset = byRef(project, ref)
      if (!asset) {
        errors.push(`第 ${k + 1} 张：素材库里没有「${ref}」（list_assets 查 id）`)
        return
      }
      if (asset.kind !== 'image') {
        errors.push(`第 ${k + 1} 张：「${asset.name}」是${asset.kind === 'video' ? '视频' : asset.kind}，万物生长只收照片（视频先截一帧存成图片）`)
        return
      }
      out.push(asset)
    })
    if (errors.length) return { ok: false, result: fail(`照片有 ${errors.length} 处问题，一张都没处理`, { 问题: errors.slice(0, 12) }) }
    return { ok: true, images: out, from: `点名的 ${out.length} 张` }
  }
  const folderRef = str(args.folder)
  let images = project.assets.filter((a) => a.kind === 'image' && !a.alpha)
  let from = `素材库里全部 ${images.length} 张照片`
  if (folderRef) {
    const folder = findAssetFolder(project.folders, folderRef)
    if (!folder) {
      return { ok: false, result: fail(`没有素材文件夹「${folderRef}」`, { 有这些: (project.folders ?? []).map((f) => folderPathLabel(project.folders, f.id)).slice(0, 30) }) }
    }
    const inside = new Set(assetIdsInFolder(project.assets, project.folders, folder.id))
    images = images.filter((a) => inside.has(a.id))
    from = `文件夹「${folderPathLabel(project.folders, folder.id)}」里的 ${images.length} 张照片`
  }
  if (!images.length) {
    return { ok: false, result: fail(folderRef ? `文件夹「${folderRef}」里没有照片` : '素材库里没有照片：先导入（import_media），或者 images 点名') }
  }
  return { ok: true, images, from }
}

/** 上一次做的那一段：工具落的 fx-split-grow 效果条（plan 里记着放了哪些照片片段） */
type Previous = { fx: Clip[]; shots: Clip[]; start: number; end: number; trackIds: string[] }

function previousRun(timeline: Timeline): Previous | null {
  const fx = timeline.clips.filter((c) => c.effect?.id === GROW_ID && (decodeGrowPlan(c.effect.params?.plan)?.c?.length ?? 0) > 0)
  if (!fx.length) return null
  const ids = new Set(fx.flatMap((c) => decodeGrowPlan(c.effect?.params?.plan)?.c ?? []))
  const shots = timeline.clips.filter((c) => ids.has(c.id))
  const idx = new Map(timeline.tracks.map((t, i) => [t.id, i]))
  // 从下往上（轨道表里序号大 = 在下面）
  const trackIds = [...new Set(shots.map((c) => c.trackId))].sort((a, b) => (idx.get(b) ?? 0) - (idx.get(a) ?? 0))
  return { fx, shots, start: Math.min(...fx.map((c) => c.startFrame)), end: Math.max(...fx.map(clipEndFrame)), trackIds }
}

// ── 深度图 → 分层（汇报用；画的时候预览引擎按同一份算法现算） ─────────────────

/** 深度图 PNG 的近度（R 通道） */
async function readNearness(path: string): Promise<{ near: Uint8Array; w: number; h: number } | null> {
  try {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    img.src = window.desktop.toMediaUrl(path)
    await img.decode()
    const w = img.naturalWidth
    const h = img.naturalHeight
    if (w < 2 || h < 2) return null
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const ctx = c.getContext('2d', { willReadFrequently: true })
    if (!ctx) return null
    ctx.drawImage(img, 0, 0)
    const data = ctx.getImageData(0, 0, w, h).data
    const near = new Uint8Array(w * h)
    for (let p = 0, i = 0; p < near.length; p += 1, i += 4) near[p] = data[i]
    return { near, w, h }
  } catch {
    return null
  }
}

/** 一块在画面哪里（说给人听） */
function whereOf(e: GrowLayers['elems'][number], w: number, h: number): string {
  const cx = (e.x0 + e.x1) / 2 / w
  const cy = (e.y0 + e.y1) / 2 / h
  const wide = (e.x1 - e.x0) / w > 0.7
  const v = cy < 0.34 ? '上' : cy > 0.66 ? '下' : '中'
  if (wide) return v === '下' ? '底下一整片' : v === '上' ? '上面一整片' : '中间一整排'
  const hpos = cx < 0.36 ? '左' : cx > 0.64 ? '右' : '中'
  return hpos === '中' && v === '中' ? '正中' : `${hpos}${v}`
}

/** A still may have many more than the requested number of depth bands.
 * Resolve connected regions before committing any timeline edits. Never use
 * the loading frame or infer a count from a union of already landed masks. */
export async function growElements(clip: Clip, fps: number): Promise<ObjectDescriptor[] | undefined> {
  const params = clip.effect?.params ?? {}
  const plan = decodeGrowPlan(params.plan)
  if (!plan?.ph.length || clip.element?.node) return
  const bands = Math.round(clamp(Number(params.bands ?? 4), 2, 6))
  const out: ObjectDescriptor[] = [{
    key:'grow-bg', name:'生长背景', kind:'shape', color:String(params.bgColor ?? '#000000'), children:[]
  }]
  for (const [i,ph] of plan.ph.entries()) {
    const startFrame = Math.max(clip.inFrame, Math.ceil(ph.t * fps - .0001))
    const endFrame = Math.min(clip.outFrame, plan.ph[i+1] ? Math.ceil(plan.ph[i+1].t * fps - .0001) : clip.outFrame)
    if (endFrame <= startFrame) continue
    const picture = ph.m ? await readNearness(ph.m) : null
    if (ph.m && !picture) throw Error('第 '+(i+1)+' 张照片的深度图不可用，请重新计算深度')
    const {elems,w,h} = picture ? growLayersFromNearness(picture.near,picture.w,picture.h,{bands})
      : growLayersFromNearness(syntheticNearness(320,180),320,180,{bands})
    if (!ph.g || !elems.length) {
      out.push({key:'grow-'+i+'/0', name:'照片 '+(i+1), kind:'image', children:[], startFrame,endFrame})
      continue
    }
    for (let k = elems.length-1; k >= 0; k--) {
      const region = elems[k]
      out.push({key:'grow-'+i+'/'+k,kind:'image',startFrame,endFrame,children:[],
        name:'照片 '+(i+1)+' · '+(region.sky?'天空':whereOf(region,w,h))+' · 景深 '+(k+1)})
    }
  }
  return out
}

function describeLayers(layers: GrowLayers): { 块数: number; 天空: string; 顺序: string } {
  const { elems, w, h } = layers
  const sky = elems.filter((e) => e.sky)
  const ground = elems.filter((e) => !e.sky)
  const parts = ground.slice(0, 5).map((e) => `${whereOf(e, w, h)}${Math.round(e.area * 100)}%`)
  return {
    块数: elems.length,
    天空: sky.length ? `有（${Math.round(sky.reduce((s, e) => s + e.area, 0) * 100)}%，最后升上来）` : '没有（照片里没有天空 / 远景）',
    顺序: `${parts.join(' → ')}${ground.length > 5 ? ` → …（共 ${ground.length} 块）` : ''}${sky.length ? ' → 天空' : ''}`
  }
}

async function makeTool(args: Raw): Promise<AgentToolResult> {
  const picked = pickImages(args)
  if (!picked.ok) return picked.result
  // music 点名的是一条带声音的视频：先把它的音轨分成音频素材（必须在读工程快照之前，新素材才在快照里）
  const videoMusic = await resolveVideoMusicArg(args)
  if (videoMusic.error) return fail(videoMusic.error)
  const project0 = useEditor.getState().project
  const timeline0 = getTimeline(project0)
  const fps = Math.max(1, project0.fps)
  const notes: string[] = []
  if (videoMusic.note) notes.push(videoMusic.note)
  const dryRun = args.dryRun === true

  // ① 配乐和拍点
  const music = pickMusic(args, project0, timeline0)
  if ('error' in music) return fail(music.error, music.extra)
  if (music.note) notes.push(music.note)
  const beats = await musicBeats(music.asset, num(args.bpm))
  if ('error' in beats) return fail(beats.error)
  const beatSec = beats.beatSec > 0 ? beats.beatSec : 0.5
  // 每张几拍：给了就用，不给就挑最接近参考片 1.45 秒的拍数（2–6 拍）
  let B = Math.round(num(args.beatsPerPhoto) ?? 0)
  if (!(B >= 1)) {
    B = 3
    for (let k = 2; k <= 6; k += 1) if (Math.abs(k * beatSec - REF_PERIOD_SEC) < Math.abs(B * beatSec - REF_PERIOD_SEC)) B = k
  }
  B = clamp(B, 1, 16)
  const period = B * beatSec
  const growMax = Math.max(0.3, period - MIN_HOLD_SEC)
  const growArg = num(args.growSec)
  let growSec = growArg !== undefined ? clamp(growArg, 0.3, 6) : clamp(period - 0.3, 0.6, 1.4)
  if (growSec > growMax) {
    if (growArg !== undefined) notes.push(`growSec ${r2(growArg)} 秒比一张的时长（${B} 拍 ≈ ${r2(period)} 秒）还长，压到 ${r2(growMax)} 秒（长完至少停 ${MIN_HOLD_SEC} 秒）`)
    growSec = growMax
  }
  const tailSec = clamp(num(args.tailSec) ?? 1.5, 0.3, 10)
  const order = str(args.order) === 'far' ? 'far' : 'near'
  const bands = Math.round(clamp(num(args.bands) ?? 4, 2, 6))

  // ② 时间：第一张从第一个强拍开始长，之后每 B 拍一张
  const prev = previousRun(timeline0)
  const startArg = num(args.startSec)
  const prevIds = new Set(prev?.shots.map((c) => c.id) ?? [])
  const pictureEnd = timeline0.clips
    .filter((c) => {
      const a = project0.assets.find((x) => x.id === c.assetId)
      return Boolean(a && c.hasVideo && (a.kind === 'video' || a.kind === 'image') && !prevIds.has(c.id))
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
  const frameOf = (t: number): number => Math.max(0, Math.round(t * fps))
  const musicEndTl = music.clip ? Infinity : T0 + Math.max(0, beats.duration - musicIn)
  const growFrames = Math.max(1, Math.round(growSec * fps))

  type Shot = { asset: Asset; start: number; end: number; track: number }
  const layout = (count: number): { shots: Shot[]; fend: number } => {
    const shots: Shot[] = []
    for (let k = 0; k < count; k += 1) {
      const start = Math.max(frameOf(stepAt(k * B)), k ? shots[k - 1].start + growFrames + 1 : 0)
      shots.push({ asset: picked.images[k], start, end: 0, track: k % 2 })
    }
    const last = shots[count - 1]
    const fend = last.start + growFrames + Math.max(1, Math.round(tailSec * fps))
    shots.forEach((s, k) => {
      s.end = k + 1 < count ? shots[k + 1].start + growFrames : fend
    })
    return { shots, fend }
  }
  let count = picked.images.length
  let plan = layout(count)
  while (count > 1 && plan.fend / fps > musicEndTl + 0.05) {
    count -= 1
    plan = layout(count)
  }
  if (count < picked.images.length) {
    notes.push(`歌只够 ${count} 张，后面 ${picked.images.length - count} 张没放：beatsPerPhoto 调小，或者换一首长一点的歌`)
  }
  const shots = plan.shots
  const F0 = shots[0].start
  const Fend = plan.fend
  const totalSec = (Fend - F0) / fps

  // ③ 深度图（主进程 worker 里算，有缓存）。dryRun 不算，只说要算几张
  const maps = new Map<string, { path: string; layers: GrowLayers | null; ms?: number; cached?: boolean }>()
  let depthMs = 0
  let depthNew = 0
  if (!dryRun) {
    for (const s of shots) {
      if (maps.has(s.asset.path)) continue
      const r = await window.desktop.depthMap({ path: s.asset.path }).catch((e: unknown) => ({ ok: false as const, reason: 'error' as const, message: String(e) }))
      if (!r.ok) {
        if (r.reason === 'nomodel') {
          return fail('本机还没有深度模型，万物生长要靠它把照片按远近拆成一块块景物', {
            怎么办: `先跟用户说一声，再 install_model provider:"matting" modelId:"${DEPTH_MODEL_ID}"（约 26 MB），装好重调 make_grow_beats`,
            详情: r.message
          })
        }
        notes.push(`「${s.asset.name}」的深度图没算成（${r.message}），这张按示意的远近长出来`)
        continue
      }
      const read = await readNearness(r.path)
      maps.set(s.asset.path, {
        path: r.path,
        layers: read ? growLayersFromNearness(read.near, read.w, read.h, { bands }) : null,
        ms: r.ms,
        cached: r.cached
      })
      if (!r.cached) {
        depthNew += 1
        depthMs += r.ms ?? 0
      }
    }
  }
  const perShot = shots.map((s, k) => {
    const m = maps.get(s.asset.path)
    const info = m?.layers ? describeLayers(m.layers) : null
    if (info && info.块数 < 3) notes.push(`第 ${k + 1} 张「${s.asset.name}」远近分不开（只拆出 ${info.块数} 块，多半是平拍的墙面 / 特写），长出来像几条横带`)
    return {
      第几张: k + 1,
      照片: s.asset.name,
      开始长秒: r2(s.start / fps),
      长完秒: r2((s.start + growFrames) / fps),
      ...(info ?? (dryRun ? { 分层: '落地时算深度图' } : { 分层: '没有深度图（按示意的远近）' }))
    }
  })
  const summary = {
    音乐: `${music.asset.name}（${beats.source}，${music.clip ? '用时间线上那一段' : `从 ${r2(musicIn)} 秒的强拍进`}）`,
    节奏: `一拍 ≈ ${r2(beatSec)} 秒，每张 ${B} 拍 ≈ ${r2(period)} 秒：${r2(growSec)} 秒长完（近处先、${order === 'near' ? '天空最后' : '天空先、近处最后'}），停 ${r2(period - growSec)} 秒`,
    总长: `${r2(totalSec)} 秒（${r2(F0 / fps)}–${r2(Fend / fps)}），${shots.length} 张，第一张从黑场里长出来`,
    ...(!dryRun ? { 深度图: depthNew ? `新算 ${depthNew} 张，用时 ${r2(depthMs / 1000)} 秒（其余命中缓存）` : '全部命中缓存' } : {})
  }
  // 抓帧：第一张刚冒地面、第二张近处升到一半 / 中景在升 / 天空在升、最后一张长完
  const captures = (() => {
    const out: number[] = []
    const at = (f: number): number => r2(f / fps)
    out.push(at(shots[0].start + Math.round(0.15 * fps)))
    const s1 = shots[1] ?? shots[0]
    for (const k of [0.12, 0.45, 0.85]) out.push(at(s1.start + Math.round(k * growSec * fps)))
    const lastShot = shots[shots.length - 1]
    out.push(at(lastShot.start + growFrames + 2))
    return [...new Set(out)]
  })()

  if (dryRun) {
    return json({
      ok: true,
      dryRun: true,
      message: `只是方案，工程没动：${summary.总长}；落地时先给 ${new Set(shots.map((s) => s.asset.path)).size} 张照片算深度图（CPU 上一张一两秒，算过的有缓存）`,
      ...summary,
      每张: perShot.slice(0, 60),
      ...(notes.length ? { 提醒: notes } : {})
    })
  }

  // ④ 改时间线（一次写进去，一步撤销）
  const musicLane = music.clip ? '' : useEditor.getState().ensureAudioTrack('music', F0, Fend, timeline0.id)
  const project = useEditor.getState().project
  const timeline = getTimeline(project, timeline0.id)
  const prevNow = previousRun(timeline)
  const removed = new Set([...(prevNow?.fx ?? []), ...(prevNow?.shots ?? [])].map((c) => c.id))
  let clips = timeline.clips.filter((c) => !removed.has(c.id))
  let tracks: Track[] = timeline.tracks
  // 下面那条画面轨：上次那条（还在、没锁、这段空着）> 最下面一条这段空着的画面轨 > 新建；上面再接一条照片轨、一条效果轨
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
  const upper = laneAbove(tracks, clips, lowerId, F0, Fend)
  if (!upper) return fail('第二条照片轨建不出来')
  tracks = upper.tracks
  const laneIds = [lowerId, upper.trackId]
  const fxLane = laneAbove(tracks, clips, upper.trackId, F0, Fend)
  if (!fxLane) return fail('效果轨建不出来')
  tracks = fxLane.tracks
  let assets = project.assets
  const fxAsset = ensureEffectAsset(assets, GROW_ID, fps)
  if (!fxAsset) return fail('预览引擎里没有万物生长效果（fx-split-grow）')
  assets = fxAsset.assets
  const added: Clip[] = []
  const shotIds: string[] = []
  for (const s of shots) {
    const id = createId('clip')
    shotIds.push(id)
    added.push({
      id,
      assetId: s.asset.id,
      trackId: laneIds[s.track],
      startFrame: s.start,
      inFrame: 0,
      outFrame: Math.max(1, s.end - s.start),
      volume: 0,
      opacity: 1,
      ...clipStreamsForAsset(s.asset)
    })
  }
  const phases: GrowPhase[] = shots.map((s) => {
    const m = maps.get(s.asset.path)
    return { t: (s.start - F0) / fps, g: growFrames / fps, ...(m ? { m: m.path } : {}) }
  })
  const fxDef = effectAssetById(GROW_ID)
  const blur = num(args.blur)
  const speed = num(args.speed)
  const fit = str(args.fit) === 'contain' ? 'contain' : ''
  const values = {
    plan: encodeGrowPlan({ v: 1, ph: phases, c: shotIds }),
    growSec: r2(growSec),
    ...(order === 'far' ? { order } : {}),
    ...(bands !== 4 ? { bands } : {}),
    ...(blur !== undefined ? { blur: clamp(blur, 0, 2.5) } : {}),
    ...(speed !== undefined ? { speed: clamp(speed, 0.5, 2) } : {}),
    ...(fit ? { fit } : {})
  } as Record<string, number | string | boolean>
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
    effect: { id: GROW_ID, durationFrames: Fend - F0, params: fxDef ? compactEffectParams(fxDef, values) : values }
  }
  clips = [...clips, ...added, fxClip]

  // 配乐：裁到片尾、淡出；每张开始长的拍点写成配乐上的标记
  const cuts = shots.map((s) => s.start)
  const fadeFrames = Math.max(2, Math.round(Math.min(1.5, tailSec) * fps))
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
      if (wantOut > maxOut) notes.push('配乐比画面短：最后一张没有音乐')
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
  previewLog.info('agent', '万物生长落地', {
    shots: shots.length,
    B,
    growSec: r2(growSec),
    bpm: beats.bpm,
    totalSec: r2(totalSec),
    depthNew,
    depthMs: Math.round(depthMs),
    removed: removed.size
  })
  return json({
    ok: true,
    message:
      `万物生长做好了：${shots.length} 张照片，第一张从黑场里长出来，之后每 ${B} 拍长出下一张（近处先升起、${order === 'near' ? '天空最后' : '天空先'}），${summary.总长}` +
      `${prevNow ? `（替换了上一次做的 ${prevNow.shots.length} 张）` : ''}`,
    ...summary,
    配乐: musicNote,
    轨道: {
      照片: `${laneIds.map(trackName).join(' / ')}（两条交替：下一张长的时候上一张在底下）`,
      万物生长效果: trackName(fxLane.trackId),
      说明: '效果条上面轨道的图片 / 视频（台标、角标）照常叠在最上层，不会被收进万物生长'
    },
    每张: perShot.slice(0, 60),
    抓帧: {
      timesSec: captures,
      看什么: '近处是不是先从画面底边升上来、远处的是不是从近处后面冒出来、天空是不是最后盖满、块和块之间有没有缝、长完是不是就是原照片'
    },
    怎么改:
      '整段重做：再调 make_grow_beats（旧的会先删掉，深度图有缓存不重算）。慢一点：beatsPerPhoto 调大或 growSec 调长；天空先长：order:"far"；' +
      '分得更碎 / 更整：bands（2–6）；模糊淡一点：blur（0–2.5）；竖屏照片不想裁：fit:"contain"。效果条上也能直接改升起速度 / 动态模糊 / 分几层（set_packaging_params）',
    ...(notes.length ? { 提醒: notes } : {})
  })
}

/** agentTools 分派进来：不是这组工具返回 null */
export async function runGrowTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  if (!GROW_TOOL_NAMES.has(name)) return null
  try {
    return await makeTool(args)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    previewLog.warn('agent', '万物生长失败', { tool: name, message })
    return fail(`万物生长没做成：${message}`)
  }
}
