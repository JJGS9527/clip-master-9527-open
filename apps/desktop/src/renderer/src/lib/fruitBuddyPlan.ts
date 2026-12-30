/**
 * 水果助手「真的去做」的走位：一个 AI 工具改工程之前，角色先去哪（素材库里拿哪张素材、时间线上抓起哪段）、
 * 站在哪下手、落点先用什么标出来（新片段会出现的那一格虚线框 / 切的那一刀），下手前说什么。
 *
 * 只读：按工具参数 + 当前工程算位置，不改工程、不建轨道。落在哪条轨照着工具自己的规则预估
 * （字幕 → 第一条字幕轨，画面素材 → 最下面的视频轨，效果 / 动效 → 宿主片段上面那条），
 * 预估不准也不要紧：改完以后按真实的新片段再框亮、角色再跳过去。
 * 屏幕坐标每帧现算（时间线卷动、缩放、窗口拖动都跟得上）。
 */
import { clipDurationFrames, clipEndFrame, getTimeline, type Asset, type Clip, type Timeline, type Track } from '@kb/project-schema'
import { playheadOf, toolEditor as useEditor } from '../store'
import { livePlayhead } from './playheadBus'
import { clipIdsIn, isLookTool, sayFor, type BuddyPose } from './fruitBuddyMap'

export type Pt = { x: number; y: number }
export type Box = { left: number; top: number; width: number; height: number }

/** 时间线上的片段 / 素材库里的素材 */
export type PlanTarget = { kind: 'clip' | 'asset'; id: string }

export type BuddyPlan = {
  /** 下手前说的话（不带省略号） */
  say: string
  /** 只是看看（读时间线、列素材…）：不跳去目标、不预告落点 */
  look: boolean
  /** 先去抓起来的东西（素材库里那张素材 / 时间线上要挪的那段）；看不见就直接「带着」它走 */
  grab?: { target: PlanTarget; label: string }
  /** 没有出处、直接从角落里带出来的东西（导入的几个文件） */
  carry?: string
  /** 下手时站的地方（脚底）；null = 原地 */
  spot: (() => Pt | null) | null
  /** 落点预告：slot = 新片段会出现的那一格，cut = 刀口 */
  mark?: { kind: 'slot' | 'cut'; box: () => Box | null }
  /** 动手前先把时间线卷到这一帧（不在可视范围里时） */
  reveal?: { trackId: string | null; frame: number }
  /** 到了以后框亮的片段 / 素材（被切的、被改的那段） */
  focus: PlanTarget[]
  /** 下手前摆的架势 */
  windup: BuddyPose
  /** 下手前把这句话逐字打出来（字幕） */
  typing?: string
  /** 到位、摆好架势以后再停多久（毫秒） */
  hold: number
}

// ── 屏幕几何 ──

const esc = (s: string): string => (typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(s) : s.replace(/"/g, '\\"'))
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))

function onScreen(r: DOMRect | Box): boolean {
  return r.width >= 4 && r.height >= 4 && r.left + r.width > 0 && r.top + r.height > 0 && r.left < window.innerWidth && r.top < window.innerHeight
}

/** 正在显示的时间线卷动区（开了几条时间线页签取看得见、最大的那个） */
function lanesScroller(): HTMLElement | null {
  let best: HTMLElement | null = null
  let area = 0
  for (const el of document.querySelectorAll<HTMLElement>('.tl-lanes-scroll')) {
    const r = el.getBoundingClientRect()
    if (r.width < 60 || r.height < 30 || !onScreen(r)) continue
    if (r.width * r.height > area) {
      best = el
      area = r.width * r.height
    }
  }
  return best
}

/** 卷动区里真正看得见的那块（不含滚动条） */
function viewOf(scroller: HTMLElement): Box {
  const r = scroller.getBoundingClientRect()
  return { left: r.left, top: r.top, width: scroller.clientWidth, height: scroller.clientHeight }
}

function laneOf(scroller: HTMLElement, trackId: string): HTMLElement | null {
  return scroller.querySelector<HTMLElement>(`.tl-lane[data-track-id="${esc(trackId)}"]`)
}

const ppf = (): number => useEditor.getState().pixelsPerFrame

/** 一段时间（帧）在某条轨上的框，裁到可视范围里；看不见 → null */
function spanBox(trackId: string, start: number, end: number): Box | null {
  const sc = lanesScroller()
  const lane = sc ? laneOf(sc, trackId) : null
  if (!sc || !lane) return null
  const lr = lane.getBoundingClientRect()
  const v = viewOf(sc)
  const p = ppf()
  const x0 = lr.left + start * p
  const x1 = Math.max(lr.left + end * p, x0 + 16)
  const left = Math.max(x0, v.left)
  const right = Math.min(x1, v.left + v.width)
  const top = Math.max(lr.top + 3, v.top)
  const bottom = Math.min(lr.bottom - 3, v.top + v.height)
  if (right - left < 4 || bottom - top < 4) return null
  return { left, top, width: right - left, height: bottom - top }
}

/** 某一帧的刀口线（竖着一条，上下各探出一点） */
function cutBox(trackId: string, frame: number): Box | null {
  const sc = lanesScroller()
  const lane = sc ? laneOf(sc, trackId) : null
  if (!sc || !lane) return null
  const lr = lane.getBoundingClientRect()
  const v = viewOf(sc)
  const x = lr.left + frame * ppf()
  if (x < v.left || x > v.left + v.width) return null
  const top = Math.max(lr.top - 6, v.top)
  const bottom = Math.min(lr.bottom + 6, v.top + v.height)
  if (bottom - top < 4) return null
  return { left: x - 1, top, width: 2, height: bottom - top }
}

/** 时间线上某条轨、某一帧上站人的点（脚踩在轨道中间偏下；横向夹在可视范围里） */
function laneSpot(trackId: string, frame: number): Pt | null {
  const sc = lanesScroller()
  const lane = sc ? laneOf(sc, trackId) : null
  if (!sc || !lane) return null
  const lr = lane.getBoundingClientRect()
  const v = viewOf(sc)
  const y = lr.top + lr.height * 0.62
  if (y < v.top || y > v.top + v.height) return null
  return { x: clamp(lr.left + frame * ppf(), v.left + 26, v.left + v.width - 26), y }
}

/** 一格里站人的点：左边往里一点（宽的格子站在开头附近，看得出从哪开始） */
function slotSpot(box: Box | null): Pt | null {
  if (!box) return null
  return { x: box.left + Math.min(box.width / 2, 70), y: box.top + box.height * 0.62 }
}

/** 时间线最上沿（新建的轨会出现在那）：某一帧的位置 */
function topEdgeSpot(frame: number): Pt | null {
  const sc = lanesScroller()
  if (!sc) return null
  const v = viewOf(sc)
  const any = sc.querySelector<HTMLElement>('.tl-lane')
  const x = any ? any.getBoundingClientRect().left + frame * ppf() : v.left + 60
  return { x: clamp(x, v.left + 26, v.left + v.width - 26), y: v.top + 30 }
}

/** 这个点在时间线的轨道区里（站在这儿会挡住片段） */
export function onTimelineLanes(p: Pt): boolean {
  const sc = lanesScroller()
  if (!sc) return false
  const v = viewOf(sc)
  return p.x >= v.left && p.x <= v.left + v.width && p.y >= v.top && p.y <= v.top + v.height + 4
}

/**
 * 一批活干到一半、等下一步时站哪：时间线轨道下面的空地上（同一个横向位置，离下一步近，又不挡片段）；
 * 轨道把可视区占满了就站在可视区最下沿。
 */
export function standbySpot(x: number): Pt | null {
  const sc = lanesScroller()
  if (!sc) return null
  const v = viewOf(sc)
  const lanes = sc.querySelector('.tl-lanes')
  const lanesBottom = lanes ? lanes.getBoundingClientRect().bottom : v.top + v.height
  return { x: clamp(x, v.left + 30, v.left + v.width - 30), y: Math.min(lanesBottom + 34, v.top + v.height - 6) }
}

/** 片段在屏幕上的框：画出来了用 DOM，被裁掉没画（离可视范围太远）按工程算 */
export function clipBox(clipId: string): Box | null {
  const el = document.querySelector(`.clip[data-clip-id="${esc(clipId)}"]`)
  if (el) {
    const r = el.getBoundingClientRect()
    const sc = lanesScroller()
    if (!sc) return onScreen(r) ? r : null
    const v = viewOf(sc)
    const left = Math.max(r.left, v.left)
    const right = Math.min(r.right, v.left + v.width)
    const top = Math.max(r.top, v.top)
    const bottom = Math.min(r.bottom, v.top + v.height)
    return right - left >= 4 && bottom - top >= 4 ? { left, top, width: right - left, height: bottom - top } : null
  }
  const clip = activeClips().find((c) => c.id === clipId)
  return clip ? spanBox(clip.trackId, clip.startFrame, clipEndFrame(clip)) : null
}

/** 素材库里那一格（只有当前打开的文件夹里的素材有格子） */
export function assetBox(assetId: string): Box | null {
  const el = document.querySelector(`[data-sel-key="a:${esc(assetId)}"]`)
  if (!el) return null
  const r = el.getBoundingClientRect()
  return onScreen(r) ? r : null
}

export function targetBox(t: PlanTarget): Box | null {
  return t.kind === 'clip' ? clipBox(t.id) : assetBox(t.id)
}

export function targetEl(t: PlanTarget): Element | null {
  return t.kind === 'clip' ? document.querySelector(`.clip[data-clip-id="${esc(t.id)}"]`) : document.querySelector(`[data-sel-key="a:${esc(t.id)}"]`)
}

/** 站在目标旁边哪个点（脚底）：片段 = 站在片段上开头附近；素材 = 那一格右下角 */
export function standAt(t: PlanTarget): Pt | null {
  const r = targetBox(t)
  if (!r) return null
  if (t.kind === 'clip') return { x: clamp(r.left + Math.min(r.width / 2, 70), 20, window.innerWidth - 20), y: r.top + r.height * 0.62 }
  return { x: clamp(r.left + r.width - Math.min(18, r.width * 0.2), 20, window.innerWidth - 20), y: r.top + r.height - 4 }
}

/**
 * 目标不在可视范围里：把时间线卷过去（人剪的时候也是先拖滚动条找到那一段）。
 * 只动时间线自己的卷动位置，不改工程。
 */
export function revealOnTimeline(trackId: string | null, frame: number): void {
  const sc = lanesScroller()
  if (!sc) return
  const v = viewOf(sc)
  const lane = trackId ? laneOf(sc, trackId) : null
  const ref = lane ?? sc.querySelector<HTMLElement>('.tl-lane')
  if (!ref) return
  const x = ref.getBoundingClientRect().left + frame * ppf()
  let left = sc.scrollLeft
  if (x < v.left + 40 || x > v.left + v.width - 60) left = Math.max(0, sc.scrollLeft + (x - (v.left + v.width * 0.35)))
  let top = sc.scrollTop
  if (lane) {
    const lr = lane.getBoundingClientRect()
    if (lr.top < v.top || lr.bottom > v.top + v.height) top = Math.max(0, sc.scrollTop + (lr.top - (v.top + v.height * 0.3)))
  }
  if (Math.abs(left - sc.scrollLeft) > 1 || Math.abs(top - sc.scrollTop) > 1) sc.scrollTo({ left, top, behavior: 'smooth' })
}

/** 属性面板里某个参数那一行（按行名找；属性面板没显示这段片段时不算） */
function inspectorRow(label: string): Box | null {
  const root = document.querySelector('[data-fruit-station="inspector"]')
  if (!root) return null
  for (const el of root.querySelectorAll('.param-name, .field > label')) {
    if (el.textContent?.trim() !== label) continue
    const row = el.closest('.param-row, .field') ?? el
    const r = row.getBoundingClientRect()
    const pr = root.getBoundingClientRect()
    if (onScreen(r) && r.top >= pr.top && r.bottom <= pr.bottom) return r
  }
  return null
}

/** 素材库里新素材会出现的地方：最后一格后面（没有格子就是格子区左上角） */
function librarySpot(): Pt | null {
  const root = document.querySelector('[data-fruit-station="assets"]')
  if (!root) return null
  const pr = root.getBoundingClientRect()
  if (!onScreen(pr)) return null
  const tiles = root.querySelectorAll('[data-sel-key^="a:"]')
  const last = tiles[tiles.length - 1]
  if (last) {
    const r = last.getBoundingClientRect()
    const x = r.right + 34 < pr.right - 30 ? r.right + 34 : r.left + r.width / 2
    const y = r.right + 34 < pr.right - 30 ? r.bottom - 4 : r.bottom + r.height * 0.7
    if (y < pr.bottom - 6) return { x, y }
  }
  const grid = root.querySelector('.asset-scroll, .media-lib__scroll')
  const gr = grid ? grid.getBoundingClientRect() : pr
  return { x: gr.left + 60, y: Math.min(gr.top + 90, pr.bottom - 10) }
}

// ── 工程里的东西 ──

function activeTimeline(): Timeline | null {
  try {
    return getTimeline(useEditor.getState().project)
  } catch {
    return null
  }
}

function activeClips(): Clip[] {
  return activeTimeline()?.clips ?? []
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)
const numOf = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null)

/** 参数里的时刻：给了帧用帧，给了秒换成帧 */
function frameArg(args: Record<string, unknown>, fps: number, frameKeys: string[], secKeys: string[]): number | null {
  for (const key of frameKeys) {
    const n = numOf(args[key])
    if (n !== null) return Math.max(0, Math.round(n))
  }
  for (const key of secKeys) {
    const n = numOf(args[key])
    if (n !== null) return Math.max(0, Math.round(n * fps))
  }
  return null
}

function clock(frame: number, fps: number): string {
  const sec = Math.max(0, frame / fps)
  const m = Math.floor(sec / 60)
  const s = sec - m * 60
  const whole = Math.abs(s - Math.round(s)) < 0.05
  return `${m}:${whole ? String(Math.round(s)).padStart(2, '0') : s.toFixed(1).padStart(4, '0')}`
}

function trackAbove(tl: Timeline, trackId: string): Track | null {
  const at = tl.tracks.findIndex((t) => t.id === trackId)
  const up = at > 0 ? tl.tracks[at - 1] : undefined
  return up && (up.kind === 'video' || up.kind === 'mixed') ? up : null
}

function tailFrame(tl: Timeline, trackId: string): number {
  let end = 0
  for (const c of tl.clips) if (c.trackId === trackId) end = Math.max(end, clipEndFrame(c))
  return end
}

/** place_asset 会落到哪条轨（照着 resolveTargetTrack 的规则，只读） */
function placeTrack(tl: Timeline, asset: Asset, args: Record<string, unknown>): Track | null {
  const explicit = str(args.trackId)
  if (explicit && explicit !== 'new' && explicit !== '__new__') return tl.tracks.find((t) => t.id === explicit) ?? null
  const index = numOf(args.trackIndex)
  if (!explicit && index !== null) return tl.tracks[Math.floor(index)] ?? null
  if (explicit) return null
  if (asset.kind === 'audio') return tl.tracks.find((t) => t.kind === 'audio') ?? null
  if (asset.kind === 'subtitle') return tl.tracks.find((t) => t.kind === 'subtitle') ?? null
  return [...tl.tracks].reverse().find((t) => t.kind === 'mixed' || t.kind === 'video') ?? null
}

/** 调属性那句话：不透明度 → 90% 这种 */
const PROP_SAY: Array<{ key: string; label: string; fmt: (v: number) => string }> = [
  { key: 'opacity', label: '不透明度', fmt: (v) => `${Math.round((v <= 1 ? v * 100 : v) * 10) / 10}%` },
  { key: 'volume', label: '音量', fmt: (v) => `${Math.round(v * 100) / 100}` },
  { key: 'speed', label: '音速', fmt: (v) => `${v}×` },
  { key: 'fadeInSeconds', label: '淡入', fmt: (v) => `${v} 秒` },
  { key: 'fadeOutSeconds', label: '淡出', fmt: (v) => `${v} 秒` }
]

function propsPlan(args: Record<string, unknown>): { say: string; label: string | null } {
  const parts: string[] = []
  let label: string | null = null
  for (const p of PROP_SAY) {
    const v = numOf(args[p.key])
    if (v === null) continue
    parts.push(`${p.label} → ${p.fmt(v)}`)
    label ??= p.label
  }
  if (args.hidden === true) parts.push('先藏起来')
  if (args.hidden === false) parts.push('显示出来')
  return { say: parts.length ? `调属性：${parts.slice(0, 2).join('，')}` : sayFor('set_clip_props', false), label }
}

// ── 每个工具的走位 ──

export function planFor(name: string, args: Record<string, unknown>): BuddyPlan {
  const look = isLookTool(name)
  const base: BuddyPlan = { say: sayFor(name, false), look, spot: null, focus: [], windup: look ? 'think' : 'work', hold: look ? 450 : 320 }
  const st = useEditor.getState()
  const tl = activeTimeline()
  if (!tl) return base
  const fps = st.project.fps || 30
  const playhead = (): number => livePlayhead(tl.id, playheadOf(st, tl.id))
  const clipOf = (id: unknown): Clip | null => {
    const want = str(id) ?? st.selectedClipId
    return want ? (tl.clips.find((c) => c.id === want) ?? null) : null
  }
  const clipTarget = (c: Clip): PlanTarget => ({ kind: 'clip', id: c.id })

  switch (name) {
    case 'split_clip': {
      const clip = clipOf(args.clipId)
      if (!clip) break
      const frame = frameArg(args, fps, ['frame'], ['seconds', 'sec', 'timeSec']) ?? playhead()
      return {
        ...base,
        say: `在 ${clock(frame, fps)} 切一刀`,
        spot: () => laneSpot(clip.trackId, frame),
        mark: { kind: 'cut', box: () => cutBox(clip.trackId, frame) },
        reveal: { trackId: clip.trackId, frame },
        focus: [clipTarget(clip)],
        windup: 'point',
        hold: 380
      }
    }
    case 'trim_clip': {
      const clip = clipOf(args.clipId)
      if (!clip) break
      const head = args.edge === 'in'
      const frame = frameArg(args, fps, ['frame'], ['seconds', 'sec', 'timeSec']) ?? (head ? clip.startFrame : clipEndFrame(clip))
      return {
        ...base,
        say: `把${head ? '开头' : '结尾'}修到 ${clock(frame, fps)}`,
        spot: () => laneSpot(clip.trackId, frame),
        mark: { kind: 'cut', box: () => cutBox(clip.trackId, frame) },
        reveal: { trackId: clip.trackId, frame },
        focus: [clipTarget(clip)],
        windup: 'point'
      }
    }
    case 'move_clip': {
      const clip = clipOf(args.clipId)
      if (!clip) break
      const start = frameArg(args, fps, ['startFrame'], ['startSeconds', 'startSec']) ?? clip.startFrame
      const want = str(args.trackId)
      const track = want && want !== 'new' ? (tl.tracks.find((t) => t.id === want) ?? null) : want === 'new' ? null : (tl.tracks.find((t) => t.id === clip.trackId) ?? null)
      const end = start + clipDurationFrames(clip)
      const box = (): Box | null => (track ? spanBox(track.id, start, end) : null)
      return {
        ...base,
        say: `把这段挪到 ${track ? `${track.name} ` : '新轨 '}${clock(start, fps)}`,
        grab: { target: clipTarget(clip), label: '这一段' },
        spot: () => slotSpot(box()) ?? topEdgeSpot(start),
        mark: { kind: 'slot', box },
        reveal: { trackId: track?.id ?? clip.trackId, frame: start },
        focus: [],
        windup: 'point'
      }
    }
    case 'delete_clip': {
      const clip = clipOf(args.clipId)
      if (!clip) break
      return { ...base, spot: () => standAt(clipTarget(clip)), reveal: { trackId: clip.trackId, frame: clip.startFrame }, focus: [clipTarget(clip)], windup: 'point', hold: 420 }
    }
    case 'place_asset': {
      const asset = st.project.assets.find((a) => a.id === str(args.assetId))
      if (!asset) break
      const named = str(args.timelineName)
      if (named && named !== tl.name) return { ...base, grab: { target: { kind: 'asset', id: asset.id }, label: asset.name } }
      const track = placeTrack(tl, asset, args)
      const given = frameArg(args, fps, ['startFrame'], ['startSec', 'startSeconds'])
      const mode = str(args.mode) ?? (given !== null ? 'at' : 'append')
      const start = mode === 'playhead' ? playhead() : mode === 'append' ? (track ? tailFrame(tl, track.id) : 0) : (given ?? 0)
      const dur = frameArg(args, fps, ['durationFrames'], ['durationSec', 'durationSeconds']) ?? Math.max(1, Math.round((asset.durationSec || 5) * fps))
      const box = (): Box | null => (track ? spanBox(track.id, start, start + dur) : null)
      return {
        ...base,
        say: `把「${asset.name}」放到 ${track ? `${track.name} ` : ''}${clock(start, fps)}`,
        grab: { target: { kind: 'asset', id: asset.id }, label: asset.name },
        spot: () => slotSpot(box()) ?? topEdgeSpot(start),
        mark: { kind: 'slot', box },
        reveal: { trackId: track?.id ?? null, frame: start },
        windup: 'point'
      }
    }
    case 'add_subtitle': {
      const text = str(args.text)
      if (!text) break
      const start = frameArg(args, fps, ['startFrame'], ['startSeconds', 'startSec']) ?? playhead()
      const dur = frameArg(args, fps, ['durationFrames'], ['durationSeconds', 'durationSec']) ?? 3 * fps
      const track = tl.tracks.find((t) => t.kind === 'subtitle') ?? null
      const box = (): Box | null => (track ? spanBox(track.id, start, start + dur) : null)
      return {
        ...base,
        say: `在 ${clock(start, fps)} 写字幕`,
        spot: () => slotSpot(box()) ?? topEdgeSpot(start),
        mark: { kind: 'slot', box },
        reveal: { trackId: track?.id ?? null, frame: start },
        typing: text,
        windup: 'work',
        hold: 200
      }
    }
    case 'add_effect':
    case 'add_motion':
    case 'add_sticker': {
      const host = clipOf(args.clipId)
      if (!host) break
      const offset = numOf(args.startOffsetSeconds) ?? 0
      const start = host.startFrame + Math.max(0, Math.round(offset * fps))
      const durSec = numOf(args.durationSeconds)
      const dur = durSec !== null ? Math.max(1, Math.round(durSec * fps)) : clipDurationFrames(host)
      const up = trackAbove(tl, host.trackId)
      // 上面没有空轨：工具会在宿主上面新建一条，先标在宿主这条的上半截
      const box = (): Box | null => {
        if (up) return spanBox(up.id, start, start + dur)
        const b = spanBox(host.trackId, start, start + dur)
        return b ? { ...b, height: Math.max(8, b.height * 0.45) } : null
      }
      return {
        ...base,
        spot: () => slotSpot(box()),
        mark: { kind: 'slot', box },
        reveal: { trackId: up?.id ?? host.trackId, frame: start },
        focus: [clipTarget(host)],
        windup: 'point'
      }
    }
    case 'add_transition': {
      const host = clipOf(args.clipId)
      if (!host) break
      const frame = frameArg(args, fps, ['startFrame'], ['startSeconds', 'startSec']) ?? clipEndFrame(host)
      return {
        ...base,
        say: `在 ${clock(frame, fps)} 的接口加转场`,
        spot: () => laneSpot(host.trackId, frame),
        mark: { kind: 'cut', box: () => cutBox(host.trackId, frame) },
        reveal: { trackId: host.trackId, frame },
        focus: [clipTarget(host)],
        windup: 'point'
      }
    }
    case 'set_clip_props': {
      const clip = clipOf(args.clipId)
      if (!clip) break
      const props = propsPlan(args)
      // 属性面板正显示着这段：站到要调的那一行上；不然就站在片段上调
      const inInspector = (): Pt | null => {
        if (useEditor.getState().selectedClipId !== clip.id || !props.label) return null
        const row = inspectorRow(props.label)
        return row ? { x: row.left + row.width - 40, y: row.top + row.height - 2 } : null
      }
      return {
        ...base,
        say: props.say,
        spot: () => inInspector() ?? standAt(clipTarget(clip)),
        reveal: { trackId: clip.trackId, frame: clip.startFrame },
        focus: [clipTarget(clip)],
        windup: 'work',
        hold: 420
      }
    }
    case 'import_media': {
      const paths = Array.isArray(args.paths) ? args.paths.length : 0
      return { ...base, say: paths ? `把 ${paths} 个文件搬进素材库` : base.say, carry: paths ? `${paths} 个文件` : '文件', spot: librarySpot, windup: 'point' }
    }
    default:
      break
  }
  // 其他工具：参数里点名了片段就过去（只看的工具原地想），没点名就在自己角落里干
  if (!look) {
    const clips = clipIdsIn(args)
      .map((id) => tl.clips.find((c) => c.id === id))
      .filter((c): c is Clip => Boolean(c))
    const first = clips[0]
    if (first) return { ...base, spot: () => standAt(clipTarget(first)), reveal: { trackId: first.trackId, frame: first.startFrame }, focus: clips.slice(0, 8).map(clipTarget), windup: 'point' }
  }
  return base
}
