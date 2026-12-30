/**
 * 频闪循环（make_strobe_loop）+ 跨镜头物体对齐（align_match_cut）。
 *
 * 参考片（遮罩、抠像合集 30 条）：
 * - 38.Coachella 夜场：4 个镜头每个 3 帧闪切，再原样重复一轮；NYC x drizzy：行人信号灯在 6 个街景里始终在同一位置、同一大小，3–9 帧一切；
 *   光圈 → 钟面 → 拉花咖啡 → 镜头 一串圆形物体对位快切。
 * - 频闪循环只管「几段画面每段 N 帧轮着切」：一段新画面轨盖在原画面上面，段数 / 每段帧数 / 轮几遍 / 每遍是不是同一截都能调。
 * - 对齐只管「这几段画面里的同一类东西挪到同一个位置、同样大小」：每段找到那个东西（人脸 / 画面理解模型按名字找 / 给的点或框，
 *   装了 SAM 就收紧到主体的真实外框），算一个变换（缩放 + 位移）写进 fx-transform；默认不露黑边（要露边对得更准就 edges:"allow"）。
 * 两个是原子：先「make_strobe_loop」排出快切，再对返回的片段「align_match_cut」；也能单独对时间线上已有的一串镜头对齐。
 */
import {
  clipEndFrame,
  createId,
  getTimeline,
  insertTrackOfKind,
  insertTrackRelative,
  mapTimeline,
  syncTimelineTracks,
  type Asset,
  type Clip,
  type Project,
  type Timeline,
  type Track
} from '@kb/project-schema'
import { compactEffectParams, effectAssetById, previewLog } from '@kb/preview-engine'
import { toolEditor as useEditor } from '../store'
import type { AgentToolResult } from './agentTools'
import { ensureEffectAsset, freeOn, laneAbove } from './colorSplitTools'
import { assetAspect, facesAt, grabFrames, iou, locateByVision, samAt, sourceSecAt, type Box } from './frameKit'
import { isPicture, timelineBeats } from './mattePrerollTools'

export const STROBE_ALIGN_TOOL_NAMES: ReadonlySet<string> = new Set(['make_strobe_loop', 'align_match_cut'])

type Raw = Record<string, unknown>

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value, null, 2) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))
const r2 = (v: number): number => Math.round(v * 100) / 100
const r4 = (v: number): number => Math.round(v * 10000) / 10000

const assetOf = (project: Project, clip: Clip): Asset | undefined => project.assets.find((a) => a.id === clip.assetId)
const byRef = (project: Project, ref: string): Asset | undefined =>
  project.assets.find((a) => a.id === ref) ?? project.assets.find((a) => a.name === ref)

/** 素材在画面里按「完整放进去」摆的框占画布的比例（宽、高） */
function containFrac(aspect: number, W: number, H: number): { bw: number; bh: number } {
  const P = W / H
  return aspect >= P ? { bw: 1, bh: P / aspect } : { bw: aspect / P, bh: 1 }
}

/** 等比铺满整个画布要放大多少（比例一样就是 1） */
function coverScale(aspect: number, W: number, H: number): number {
  const { bw, bh } = containFrac(aspect, W, H)
  return Math.max(1 / bw, 1 / bh)
}

// ── make_strobe_loop ──────────────────────────────────────────────────

type Source = { asset: Asset; inFrame: number; label: string }

/** 一段时间里主画面那条轨上的画面片段（覆盖最多的那条轨） */
function mainClipsIn(project: Project, timeline: Timeline, from: number, to: number): Clip[] {
  const pics = timeline.clips.filter((c) => isPicture(project, c) && c.startFrame < to && from < clipEndFrame(c))
  if (!pics.length) return []
  const cover = new Map<string, number>()
  for (const c of pics) cover.set(c.trackId, (cover.get(c.trackId) ?? 0) + Math.min(to, clipEndFrame(c)) - Math.max(from, c.startFrame))
  const best = [...cover.entries()].sort((a, b) => b[1] - a[1])[0][0]
  return pics.filter((c) => c.trackId === best).sort((a, b) => a.startFrame - b.startFrame)
}

function sourcesOf(args: Raw, project: Project, timeline: Timeline): { ok: true; sources: Source[]; at?: number; from: string } | { ok: false; message: string } {
  const fps = Math.max(1, project.fps)
  const ids = Array.isArray(args.clipIds) ? (args.clipIds as unknown[]).map(str).filter(Boolean) : []
  if (ids.length) {
    const out: Source[] = []
    let at = Number.POSITIVE_INFINITY
    for (const id of ids) {
      const clip = timeline.clips.find((c) => c.id === id)
      if (!clip) return { ok: false, message: `找不到片段 ${id}` }
      const asset = assetOf(project, clip)
      if (!asset || !isPicture(project, clip)) return { ok: false, message: `片段 ${id} 不是视频 / 图片画面` }
      out.push({ asset, inFrame: clip.inFrame, label: asset.name })
      at = Math.min(at, clip.startFrame)
    }
    return { ok: true, sources: out, at, from: `${out.length} 段时间线上的画面（各自从片段开头取）` }
  }
  const fromSec = num(args.fromSec)
  const toSec = num(args.toSec)
  if (fromSec !== undefined && toSec !== undefined && toSec > fromSec) {
    const from = Math.round(fromSec * fps)
    const to = Math.round(toSec * fps)
    const clips = mainClipsIn(project, timeline, from, to)
    if (!clips.length) return { ok: false, message: `${r2(fromSec)}–${r2(toSec)} 秒没有画面片段` }
    const out = clips.map((c) => {
      const lead = Math.max(0, from - c.startFrame)
      return { asset: assetOf(project, c) as Asset, inFrame: c.inFrame + lead, label: (assetOf(project, c) as Asset).name }
    })
    return { ok: true, sources: out, at: from, from: `${r2(fromSec)}–${r2(toSec)} 秒主画面上的 ${out.length} 段（各自从这一段里第一次露面的地方取）` }
  }
  const raw = Array.isArray(args.sources) ? (args.sources as unknown[]) : []
  if (!raw.length) return { ok: false, message: '要给素材：clipIds（时间线上的几段）/ fromSec + toSec（这一段主画面上的几段）/ sources（素材库里的素材）' }
  const out: Source[] = []
  for (const entry of raw) {
    const ref = typeof entry === 'string' ? entry : entry && typeof entry === 'object' ? str((entry as Raw).assetId ?? (entry as Raw).asset) : ''
    const asset = byRef(project, ref)
    if (!asset) return { ok: false, message: `素材库里没有「${ref}」` }
    if (asset.kind !== 'video' && asset.kind !== 'image') return { ok: false, message: `「${asset.name}」不是视频 / 图片` }
    const inSec = entry && typeof entry === 'object' ? num((entry as Raw).inSec) : undefined
    const total = Math.max(1, asset.durationFrames)
    const inFrame = asset.kind === 'image' ? 0 : inSec !== undefined ? Math.round(inSec * fps) : Math.round(total * 0.2)
    out.push({ asset, inFrame: clamp(inFrame, 0, Math.max(0, total - 1)), label: asset.name })
  }
  return { ok: true, sources: out, from: `素材库里的 ${out.length} 条` }
}

function shuffled<T>(list: T[], seed: number): T[] {
  const out = [...list]
  let s = seed >>> 0 || 1
  const rnd = (): number => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 4294967296
  }
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1))
      ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

async function strobeTool(args: Raw): Promise<AgentToolResult> {
  const project = useEditor.getState().project
  const timelineId = project.activeTimelineId
  const timeline = getTimeline(project, timelineId)
  const fps = Math.max(1, project.fps)
  const W = project.width
  const H = project.height
  const picked = sourcesOf(args, project, timeline)
  if (!picked.ok) return fail(picked.message)
  const sources = picked.sources
  if (sources.length < 2) return fail('频闪循环至少要 2 段画面')
  const pattern = Array.isArray(args.pattern)
    ? (args.pattern as unknown[]).map((v) => Math.round(Number(v))).filter((v) => Number.isFinite(v) && v >= 1 && v <= 96)
    : []
  const per = Math.round(clamp(num(args.framesPer) ?? 3, 1, 96))
  const lens = pattern.length ? pattern : [per]
  const order = str(args.order) || 'cycle'
  const motion = str(args.motion) === 'advance' ? 'advance' : 'repeat'
  // 一遍的顺序
  let round: number[] = sources.map((_, i) => i)
  if (order === 'pingpong' && sources.length > 2) round = [...round, ...round.slice(1, -1).reverse()]
  const seed = Math.round(num(args.seed) ?? 7)
  // 起点
  let F0: number
  const atSec = num(args.atSec)
  if (atSec !== undefined) F0 = Math.round(atSec * fps)
  else if (picked.at !== undefined && Number.isFinite(picked.at)) F0 = picked.at
  else F0 = Math.max(0, ...timeline.clips.filter((c) => isPicture(project, c)).map((c) => clipEndFrame(c)))
  const notes: string[] = []
  if (args.snap === true) {
    const grid = await timelineBeats(args, project, timeline)
    if (grid) {
      const t = F0 / fps
      const best = grid.beats.reduce((b, v) => (Math.abs(v - t) < Math.abs(b - t) ? v : b), grid.beats[0])
      F0 = Math.round(best * fps)
      notes.push(`起点吸到最近的拍点 ${r2(best)} 秒（${grid.source}）`)
    } else notes.push('时间线上没有配乐（或测不出拍点），起点没吸附')
  }
  // 总长：durationSec > rounds
  const durSec = num(args.durationSec)
  const rounds = Math.round(clamp(num(args.rounds) ?? 2, 1, 40))
  const target = durSec !== undefined ? Math.max(1, Math.round(durSec * fps)) : Number.POSITIVE_INFINITY
  type Seg = { src: number; start: number; frames: number; inFrame: number; round: number }
  const segs: Seg[] = []
  const used = new Map<number, number>()
  let t = F0
  let k = 0
  for (let r = 0; r < (durSec !== undefined ? 400 : rounds); r += 1) {
    const seq = order === 'shuffle' ? shuffled(round, seed + r * 101) : round
    for (const src of seq) {
      if (t - F0 >= target) break
      const frames = Math.min(lens[k % lens.length], Number.isFinite(target) ? target - (t - F0) : Number.POSITIVE_INFINITY)
      k += 1
      const s = sources[src]
      const total = s.asset.kind === 'image' ? Number.POSITIVE_INFINITY : Math.max(1, s.asset.durationFrames)
      let inFrame = motion === 'advance' ? s.inFrame + (used.get(src) ?? 0) : s.inFrame
      if (inFrame + frames > total) inFrame = Math.max(0, Math.min(s.inFrame, total - frames))
      used.set(src, (used.get(src) ?? 0) + frames)
      segs.push({ src, start: t, frames, inFrame, round: r })
      t += frames
    }
    if (t - F0 >= target) break
  }
  const F1 = t
  const fillOn = args.fill !== false
  const fillOf = new Map<number, number>()
  sources.forEach((s, i) => {
    const sc = coverScale(assetAspect(s.asset), W, H)
    if (fillOn && sc > 1.003) fillOf.set(i, sc)
  })
  const plan = {
    起点: `${r2(F0 / fps)} 秒`,
    总长: `${r2((F1 - F0) / fps)} 秒（${F1 - F0} 帧，${segs.length} 段）`,
    每段: lens.length > 1 ? `${lens.join(' / ')} 帧轮着` : `${lens[0]} 帧`,
    顺序: order === 'pingpong' ? '来回（1→N→1）' : order === 'shuffle' ? '每遍打乱' : '按顺序轮',
    每遍: motion === 'repeat' ? '同一截（原样重复，参考片口径）' : '接着往后播',
    素材: picked.from,
    ...(fillOf.size ? { 铺满: `${fillOf.size} 段素材比例和画面不一样，每段加了等比放大铺满` } : {})
  }
  if (args.dryRun === true) return json({ ok: true, dryRun: true, ...plan, 段: segs.slice(0, 48).map((s) => ({ 第几段: sources[s.src].label, 时间: `${r2(s.start / fps)}s`, 帧: s.frames })), ...(notes.length ? { 说明: notes } : {}) })

  // 落地：一条新画面轨盖在这段时间里最上面的画面上；要铺满的再在上面一条效果轨
  const now = useEditor.getState().project
  const tl = getTimeline(now, timelineId)
  let tracks: Track[] = tl.tracks
  let clips = tl.clips
  const covered = tracks.findIndex((track) => clips.some((c) => c.trackId === track.id && isPicture(now, c) && c.startFrame < F1 && F0 < clipEndFrame(c)))
  let stripTrack: string
  if (covered >= 0) {
    const ins = insertTrackRelative(tracks, tracks[covered].id, 'above')
    if (!ins) return fail('画面轨建不出来')
    tracks = ins.tracks
    stripTrack = ins.track.id
  } else {
    const lanes = [...tracks].reverse().filter((tr) => tr.kind === 'video' && !tr.locked)
    const free = lanes.find((tr) => freeOn(clips, tr.id, F0, F1))
    if (free) stripTrack = free.id
    else {
      const ins = insertTrackOfKind(tracks, 'video')
      tracks = ins.tracks
      stripTrack = ins.track.id
    }
  }
  let assets = now.assets
  const added: Clip[] = []
  const segIds: string[] = []
  for (const s of segs) {
    const src = sources[s.src]
    const id = createId('clip')
    segIds.push(id)
    added.push({
      id,
      assetId: src.asset.id,
      trackId: stripTrack,
      startFrame: s.start,
      inFrame: s.inFrame,
      outFrame: s.inFrame + s.frames,
      volume: 0,
      opacity: 1,
      hasVideo: true,
      hasAudio: false
    })
  }
  if (fillOf.size) {
    const lane = laneAbove(tracks, [...clips, ...added], stripTrack, F0, F1)
    if (!lane) return fail('铺满用的效果轨建不出来')
    tracks = lane.tracks
    const fx = ensureEffectAsset(assets, 'fx-transform', fps)
    if (!fx) return fail('预览引擎里没有变换效果')
    assets = fx.assets
    const def = effectAssetById('fx-transform')
    segs.forEach((s) => {
      const scale = fillOf.get(s.src)
      if (!scale) return
      const values = { scale: r4(scale) }
      added.push({
        id: createId('clip'),
        assetId: fx.asset.id,
        trackId: lane.trackId,
        startFrame: s.start,
        inFrame: 0,
        outFrame: s.frames,
        volume: 1,
        opacity: 1,
        hasVideo: true,
        hasAudio: false,
        effect: { id: 'fx-transform', durationFrames: s.frames, params: def ? compactEffectParams(def, values) : values }
      })
    })
  }
  clips = [...clips, ...added]
  useEditor.setState({ project: { ...mapTimeline(now, timelineId, (item) => syncTimelineTracks({ ...item, tracks, clips })), assets } })
  previewLog.info('agent', '频闪循环', { segments: segs.length, sources: sources.length, frames: F1 - F0 })
  return json({
    ok: true,
    message: `频闪循环做好了：${r2(F0 / fps)}–${r2(F1 / fps)} 秒，${sources.length} 段画面 ${segs.length} 次切换`,
    ...plan,
    片段: segIds,
    画面轨: stripTrack,
    ...(notes.length ? { 说明: notes } : {}),
    抓帧: segs.slice(0, Math.min(6, segs.length)).map((s) => r2((s.start + 0.5) / fps)),
    下一步: '要让每段里的同一个东西（行人灯、人脸、圆形物体）停在同一个位置：align_match_cut clipIds:「片段」；整段想卡在拍上：snap:true 重做，或先挪 atSec'
  })
}

// ── align_match_cut ───────────────────────────────────────────────────

/** 这一段身上的静态变换（fx-transform，不带关键帧）：合起来的缩放 / 位移，以及正好盖住这一段的那条（可以直接改它） */
function transformsOn(project: Project, timeline: Timeline, clip: Clip, frame: number): { s: number; x: number; y: number; own: Clip | null; dynamic: string[] } {
  const tracks = timeline.tracks
  const hostIndex = tracks.findIndex((t) => t.id === clip.trackId)
  let s = 1
  let x = 0
  let y = 0
  let own: Clip | null = null
  const dynamic: string[] = []
  for (let i = hostIndex - 1; i >= 0; i -= 1) {
    const here = timeline.clips.filter((c) => c.trackId === tracks[i].id && !c.hidden && c.startFrame <= frame && frame < clipEndFrame(c))
    if (here.some((c) => isPicture(project, c))) break
    for (const fxClip of here) {
      const id = fxClip.effect?.id
      if (!id) continue
      if (id === 'fx-transform') {
        const p = (fxClip.effect?.params ?? {}) as Raw
        if (fxClip.paramTracks && Object.keys(fxClip.paramTracks).length) dynamic.push('带关键帧的变换')
        s *= num(p.scale) ?? 1
        x += num(p.x) ?? 0
        y += num(p.y) ?? 0
        if (!own && fxClip.startFrame === clip.startFrame && clipEndFrame(fxClip) === clipEndFrame(clip) && !fxClip.paramTracks) own = fxClip
      } else if (['fx-kenburns', 'fx-dynazoom', 'fx-punchzoom', 'fx-shake', 'fx-track-stabilize', 'fx-track-lock', 'fx-tk-framing', 'fx-tk-reframe'].includes(id)) {
        dynamic.push(id)
      }
    }
  }
  return { s, x, y, own, dynamic }
}

type Target = { clip: Clip; points?: Array<[number, number]>; box?: Box; bgPoints?: Array<[number, number]> }

function pointList(value: unknown): Array<[number, number]> | undefined {
  if (!Array.isArray(value)) return undefined
  const list = value
    .filter((p): p is unknown[] => Array.isArray(p) && p.length >= 2)
    .map((p) => [clamp(Number(p[0]), 0, 1), clamp(Number(p[1]), 0, 1)] as [number, number])
    .filter((p) => p.every(Number.isFinite))
  return list.length ? list : undefined
}

function boxOf(value: unknown): Box | undefined {
  if (!Array.isArray(value) || value.length !== 4) return undefined
  const n = value.map(Number)
  if (n.some((v) => !Number.isFinite(v))) return undefined
  return [clamp(Math.min(n[0], n[2]), 0, 1), clamp(Math.min(n[1], n[3]), 0, 1), clamp(Math.max(n[0], n[2]), 0, 1), clamp(Math.max(n[1], n[3]), 0, 1)]
}

function clipsToAlign(args: Raw, project: Project, timeline: Timeline): Clip[] | string {
  const fps = Math.max(1, project.fps)
  const ids = Array.isArray(args.clipIds) ? (args.clipIds as unknown[]).map(str).filter(Boolean) : []
  if (ids.length) {
    const out: Clip[] = []
    for (const id of ids) {
      const c = timeline.clips.find((x) => x.id === id)
      if (!c) return `找不到片段 ${id}`
      if (!isPicture(project, c)) return `片段 ${id} 不是视频 / 图片画面`
      out.push(c)
    }
    return out.sort((a, b) => a.startFrame - b.startFrame)
  }
  const fromSec = num(args.fromSec)
  const toSec = num(args.toSec)
  if (fromSec === undefined || toSec === undefined || toSec <= fromSec) return '要给 clipIds（几段画面），或 fromSec + toSec（这一段主画面上的几段）'
  const trackId = str(args.trackId)
  const from = Math.round(fromSec * fps)
  const to = Math.round(toSec * fps)
  if (trackId) return timeline.clips.filter((c) => c.trackId === trackId && isPicture(project, c) && c.startFrame >= from - 1 && c.startFrame < to).sort((a, b) => a.startFrame - b.startFrame)
  return mainClipsIn(project, timeline, from, to).filter((c) => c.startFrame >= from - 1)
}

async function alignTool(args: Raw): Promise<AgentToolResult> {
  const project = useEditor.getState().project
  const timelineId = project.activeTimelineId
  const timeline = getTimeline(project, timelineId)
  const fps = Math.max(1, project.fps)
  const W = project.width
  const H = project.height
  const list = clipsToAlign(args, project, timeline)
  if (typeof list === 'string') return fail(list)
  if (list.length < 2) return fail('至少要 2 段画面才谈得上对齐')
  if (list.length > 40) return fail('一次最多对齐 40 段（分几次做）')
  const query = str(args.query)
  const rawTargets = Array.isArray(args.targets) ? (args.targets as unknown[]) : []
  const method = str(args.method) || (rawTargets.length ? 'prompts' : query ? 'query' : 'face')
  if (method === 'query' && !query) return fail('method:"query" 要给 query（要对齐的东西叫什么，比如「行人信号灯」「圆形的东西」）')
  const targets = new Map<string, Target>()
  for (const entry of rawTargets) {
    if (!entry || typeof entry !== 'object') continue
    const e = entry as Raw
    const clip = list.find((c) => c.id === str(e.clipId))
    if (!clip) continue
    targets.set(clip.id, { clip, points: pointList(e.points), box: boxOf(e.box), bgPoints: pointList(e.bgPoints) })
  }
  if (method === 'prompts') {
    const missing = list.filter((c) => !targets.has(c.id))
    if (missing.length) return fail(`method:"prompts" 每段都要给 points 或 box：缺 ${missing.map((c) => c.id).join('、')}`)
  }
  const at = str(args.at) === 'middle' ? 'middle' : 'start'
  const faceIndex = Math.max(0, Math.round(num(args.faceIndex) ?? 0))
  const refine = args.refine !== false

  // ① 每段找到那个东西（源画面归一化外框）
  type Found = { clip: Clip; asset: Asset; box: Box; via: string }
  const found: Found[] = []
  const misses: string[] = []
  let samMissing = false
  for (const clip of list) {
    const asset = assetOf(project, clip) as Asset
    const len = Math.max(1, clipEndFrame(clip) - clip.startFrame)
    const local = at === 'middle' ? Math.floor(len / 2) : Math.min(1, len - 1)
    const sec = sourceSecAt(clip, local, fps)
    try {
      if (method === 'face') {
        const faces = await facesAt(asset, sec)
        const face = faces[Math.min(faces.length - 1, faceIndex)]
        if (!face) {
          misses.push(`${r2(clip.startFrame / fps)}s「${asset.name}」这一帧没找到人脸`)
          continue
        }
        found.push({ clip, asset, box: face.box, via: '人脸' })
        continue
      }
      let box: Box | null = null
      let via = ''
      const t = targets.get(clip.id)
      if (method === 'prompts' && t) {
        box = t.box ?? null
        via = '给的框'
        if ((t.points?.length || t.box) && refine && !samMissing) {
          const sam = await samAt(asset, sec, { box: t.box ?? null, points: t.points, bgPoints: t.bgPoints })
          if (sam && 'missing' in sam) samMissing = true
          else if (sam) {
            box = sam.box
            via = 'SAM 收紧'
          }
        }
        if (!box && t.points?.length) {
          misses.push(`${r2(clip.startFrame / fps)}s「${asset.name}」只给了点、没装智能抠像模型（SAM）算不出外框：改给 box`)
          continue
        }
      } else {
        const [frame] = await grabFrames(asset, [sec], 1280, 768)
        if (!frame) {
          misses.push(`${r2(clip.startFrame / fps)}s「${asset.name}」抽不出画面`)
          continue
        }
        const hit = await locateByVision(frame, query)
        if (!hit) {
          misses.push(`${r2(clip.startFrame / fps)}s「${asset.name}」画面理解模型没找到「${query}」`)
          continue
        }
        box = hit.box
        via = `画面理解（${hit.what}）`
        if (refine && !samMissing) {
          const cx = (hit.box[0] + hit.box[2]) / 2
          const cy = (hit.box[1] + hit.box[3]) / 2
          const sam = await samAt(asset, sec, { box: hit.box, points: [[cx, cy]] })
          if (sam && 'missing' in sam) samMissing = true
          else if (sam && iou(sam.box, hit.box) > 0.25) {
            box = sam.box
            via += ' + SAM 收紧'
          }
        }
      }
      if (box) found.push({ clip, asset, box, via })
    } catch (error) {
      misses.push(`${r2(clip.startFrame / fps)}s「${asset.name}」：${error instanceof Error ? error.message : String(error)}`)
    }
  }
  if (found.length < 2) return fail(`只在 ${found.length} 段里找到了目标，对不了齐`, { 没找到: misses })

  // ② 换算成画布坐标，定目标位置和大小
  const edges = str(args.edges) === 'allow' ? 'allow' : 'cover'
  const matchSize = args.matchSize !== false
  const place = found.map((f) => {
    const { bw, bh } = containFrac(assetAspect(f.asset), W, H)
    const len = Math.max(1, clipEndFrame(f.clip) - f.clip.startFrame)
    const frame = f.clip.startFrame + (at === 'middle' ? Math.floor(len / 2) : Math.min(1, len - 1))
    const base = transformsOn(project, timeline, f.clip, frame)
    const cu = (f.box[0] + f.box[2]) / 2
    const cv = (f.box[1] + f.box[3]) / 2
    const px = 0.5 + (cu - 0.5) * bw
    const py = 0.5 + (cv - 0.5) * bh
    // 大小：外框宽高的几何平均（按画布高算），细长的东西（灯杆）不会因为宽度抖一下就猛缩放
    const size = Math.sqrt((f.box[2] - f.box[0]) * bw * W * ((f.box[3] - f.box[1]) * bh * H)) / H
    return { ...f, bw, bh, base, px, py, size }
  })
  const ref = args.referenceAt && typeof args.referenceAt === 'object' ? args.referenceAt : args.reference
  let T: { x: number; y: number; size: number }
  const first = place[0]
  if (ref && typeof ref === 'object' && !Array.isArray(ref)) {
    const o = ref as Raw
    T = { x: clamp(num(o.x) ?? 0.5, 0, 1), y: clamp(num(o.y) ?? 0.5, 0, 1), size: clamp(num(o.size) ?? first.size * first.base.s, 0.01, 2) }
  } else if (str(ref) === 'center') {
    T = { x: 0.5, y: 0.5, size: first.size * first.base.s }
  } else {
    T = { x: 0.5 + (first.px - 0.5) * first.base.s + first.base.x, y: 0.5 + (first.py - 0.5) * first.base.s + first.base.y, size: first.size * first.base.s }
  }

  // ③ 每段要的总变换 → 写成 fx-transform
  type Plan = { f: (typeof place)[number]; S: number; X: number; Y: number; err: number; note?: string }
  const plans: Plan[] = place.map((f) => {
    let S = matchSize ? T.size / Math.max(1e-4, f.size) : f.base.s
    let note: string | undefined
    if (edges === 'cover') {
      const minS = Math.max(1 / f.bw, 1 / f.bh)
      if (S < minS - 1e-4) {
        note = `要缩到 ${r2(S)} 倍才一样大，会露黑边，停在 ${r2(minS)} 倍（这一段的东西会偏大）`
        S = minS
      }
    }
    S = clamp(S, 0.2, 3)
    let X = T.x - 0.5 - (f.px - 0.5) * S
    let Y = T.y - 0.5 - (f.py - 0.5) * S
    if (edges === 'cover') {
      const mx = Math.max(0, (S * f.bw - 1) / 2)
      const my = Math.max(0, (S * f.bh - 1) / 2)
      const cx = clamp(X, -mx, mx)
      const cy = clamp(Y, -my, my)
      if (Math.abs(cx - X) > 0.004 || Math.abs(cy - Y) > 0.004) note = `${note ? `${note}；` : ''}再挪就露边了，位置差了 ${Math.round(Math.hypot((cx - X) * W, (cy - Y) * H))} 像素`
      X = cx
      Y = cy
    }
    X = clamp(X, -1, 1)
    Y = clamp(Y, -1, 1)
    const ax = 0.5 + (f.px - 0.5) * S + X
    const ay = 0.5 + (f.py - 0.5) * S + Y
    return { f, S, X, Y, err: Math.hypot((ax - T.x) * W, (ay - T.y) * H), ...(note ? { note } : {}) }
  })
  const report = plans.map((p) => ({
    片段: p.f.clip.id,
    时间: `${r2(p.f.clip.startFrame / fps)}s`,
    素材: p.f.asset.name,
    找到: p.f.via,
    外框: p.f.box.map((v) => r2(v)),
    变换: `放大 ${r2(p.S)} 倍，位移 ${r2(p.X * 100)}% / ${r2(p.Y * 100)}%`,
    偏差: `${Math.round(p.err)} 像素`,
    ...(p.f.base.dynamic.length ? { 注意: `这段上还有 ${[...new Set(p.f.base.dynamic)].join('、')}，对齐只按静态变换算，动起来会偏` } : {}),
    ...(p.note ? { 说明: p.note } : {})
  }))
  const target = { 位置: `${r2(T.x * 100)}% / ${r2(T.y * 100)}%`, 大小: `画面高的 ${r2(T.size * 100)}%` }
  if (args.dryRun === true) return json({ ok: true, dryRun: true, 对齐到: target, 每段: report, ...(misses.length ? { 没找到: misses } : {}), ...(samMissing ? { 提醒: '没装智能抠像模型（SAM），外框没收紧' } : {}) })

  const now = useEditor.getState().project
  const tl = getTimeline(now, timelineId)
  let tracks = tl.tracks
  let clips = tl.clips
  let assets = now.assets
  const fx = ensureEffectAsset(assets, 'fx-transform', fps)
  if (!fx) return fail('预览引擎里没有变换效果')
  assets = fx.assets
  const def = effectAssetById('fx-transform')
  const written: string[] = []
  for (const p of plans) {
    const { base } = p.f
    const clip = p.f.clip
    if (base.own) {
      const op = (base.own.effect?.params ?? {}) as Raw
      const sd = num(op.scale) ?? 1
      const xd = num(op.x) ?? 0
      const yd = num(op.y) ?? 0
      const sOther = base.s / sd
      const values = { ...op, scale: r4(clamp(p.S / sOther, 0.2, 3)), x: r4(clamp(p.X - (base.x - xd), -1, 1)), y: r4(clamp(p.Y - (base.y - yd), -1, 1)) }
      const ownId = base.own.id
      clips = clips.map((c) => (c.id === ownId && c.effect ? { ...c, effect: { ...c.effect, params: def ? compactEffectParams(def, values as Record<string, number | string | boolean>) : values } } : c))
      written.push(ownId)
      continue
    }
    const k = p.S / base.s
    const dx = p.X - base.x
    const dy = p.Y - base.y
    if (Math.abs(k - 1) < 0.002 && Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) continue
    const start = clip.startFrame
    const end = clipEndFrame(clip)
    const lane = laneAbove(tracks, clips, clip.trackId, start, end)
    if (!lane) return fail('变换效果轨建不出来')
    tracks = lane.tracks
    const values = { scale: r4(clamp(k, 0.2, 3)), x: r4(clamp(dx, -1, 1)), y: r4(clamp(dy, -1, 1)) }
    const id = createId('clip')
    clips = [
      ...clips,
      {
        id,
        assetId: fx.asset.id,
        trackId: lane.trackId,
        startFrame: start,
        inFrame: 0,
        outFrame: end - start,
        volume: 1,
        opacity: 1,
        hasVideo: true,
        hasAudio: false,
        effect: { id: 'fx-transform', durationFrames: end - start, params: def ? compactEffectParams(def, values) : values }
      }
    ]
    written.push(id)
  }
  useEditor.setState({ project: { ...mapTimeline(now, timelineId, (item) => syncTimelineTracks({ ...item, tracks, clips })), assets } })
  previewLog.info('agent', '跨镜头对齐', { method, clips: plans.length, misses: misses.length })
  return json({
    ok: true,
    message: `对齐好了：${plans.length} 段里的「${method === 'face' ? '人脸' : query || '目标'}」都挪到 ${target.位置}、${target.大小}`,
    对齐到: target,
    每段: report,
    变换效果: written,
    ...(misses.length ? { 没找到: misses } : {}),
    ...(samMissing ? { 提醒: '没装智能抠像模型（SAM 2.1），外框是画面理解模型 / 给的框，没收紧；要更准请用户在「自定义抠像」面板下载模型（约 190 MB）后重做' } : {}),
    抓帧: plans.slice(0, 6).map((p) => r2((p.f.clip.startFrame + Math.min(1, clipEndFrame(p.f.clip) - p.f.clip.startFrame - 1) + 0.5) / fps)),
    检查: '抓帧连着看：那个东西是不是在同一个位置、差不多大；某一段偏了就给它单独 targets（points / box）重做，或者 set_packaging_params 微调那条变换'
  })
}

export async function runStrobeAlignTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  if (!STROBE_ALIGN_TOOL_NAMES.has(name)) return null
  try {
    return name === 'make_strobe_loop' ? await strobeTool(args) : await alignTool(args)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    previewLog.warn('agent', '频闪 / 对齐工具失败', { tool: name, message })
    return fail(`没做成：${message}`)
  }
}
