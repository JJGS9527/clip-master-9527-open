import { clipEndFrame, createId, createTrack, getTimeline, mapTimeline, syncTimelineTracks,
  type Asset, type Clip, type Project, type Track } from '@kb/project-schema'
import {
  compactEffectParams, compactMotionParams, compactStickerParams, effectAssetById, effectPath,
  motionAssetById, motionPath, stickerAssetById, stickerPath, type MotionValues
} from '@kb/preview-engine'
import type { Input, Plan, Shot } from './director'
import { audible, overlaps, type Edit } from './evidence'
import type { Recipe } from './recipe'

type Kind = 'effect' | 'motion' | 'sticker'
type Act = Edit['items'][number]['act']
export type Span = { a: number; b: number; act: Act }
const order = ['lettering', 'accent', 'finish', 'camera', 'tempo', 'material', 'music'] as const
type Lane = typeof order[number]

/** A staged edit is committed all at once. Never write into the user's clips or populate a locked lane. */
export class Layers {
  private readonly lanes = new Map<Lane, Track[]>()
  private readonly items: Edit['items'] = []
  private readonly clips: Clip[] = []
  private readonly assets: Asset[] = []
  private readonly names = new Map<string, Asset>()
  readonly fps: number
  readonly portrait: boolean

  constructor(readonly project: Project, readonly plan: Plan) {
    this.fps = project.fps
    this.portrait = project.height > project.width * 1.08
    for (const a of project.assets) this.names.set(a.path, a)
  }

  private place(lane: Lane, span: Span, role: string, asset: Asset, patch: Partial<Clip>) {
    const { a, b, act } = span
    if (!Number.isInteger(a) || !Number.isInteger(b) || b <= a || a < this.plan.start || b > this.plan.end) {
      throw Error('镜头超出编排范围：' + role)
    }
    const rows = this.lanes.get(lane) ?? []
    let track = rows.find(t => !this.clips.some(c => c.trackId === t.id && overlaps(c, a, b)))
    if (!track) {
      track = lane === 'music' ? createTrack('audio', '', 'music') : createTrack('video', '')
      rows.push(track)
      this.lanes.set(lane, rows)
    }
    const id = createId('clip')
    this.items.push({ id, assetId: asset.id, act, role, startFrame: a, endFrame: b })
    const clip: Clip = {
      id, trackId: track.id, assetId: asset.id, startFrame: a, inFrame: 0, outFrame: b - a,
      hasVideo: true, hasAudio: false, opacity: 1, volume: 1, ...patch
    }
    this.clips.push(clip)
    return clip
  }

  overlay(lane: Lane, span: Span, role: string, kind: Kind, id: string, values: MotionValues,
    tracks?: Clip['paramTracks']): Clip {
    const def = kind === 'effect' ? effectAssetById(id) : kind === 'motion' ? motionAssetById(id) : stickerAssetById(id)
    if (!def) throw Error('此版本缺少组件 ' + id)
    const path = kind === 'effect' ? effectPath(id) : kind === 'motion' ? motionPath(id) : stickerPath(id)
    let asset = this.names.get(path)
    if (!asset) {
      const frames = Math.max(Math.round(this.fps * 3600), span.b - span.a)
      asset = { id: createId('asset'), path, name: def.name, kind, durationSec: frames / this.fps, durationFrames: frames, hasAudio: false }
      this.assets.push(asset)
      this.names.set(path, asset)
    }
    const params = kind === 'effect' ? compactEffectParams(effectAssetById(id)!, values)
      : kind === 'motion' ? compactMotionParams(motionAssetById(id)!, values)
        : compactStickerParams(stickerAssetById(id)!, values)
    return this.place(lane, span, role, asset, {
      [kind]: { id, durationFrames: span.b - span.a, params },
      ...(tracks ? { paramTracks: tracks } : {})
    })
  }

  material(shot: Shot, transition: string | undefined, hard: boolean) {
    const m = shot.material
    if (!m) return
    const source = this.project.assets.find(a => a.id === m.id)
    if (!source) throw Error('补充素材已移除')
    const span = { act: shot.act, a: m.at, b: m.at + m.length }
    const prev = this.clips.find(c => clipEndFrame(c) === m.at && this.lanes.get('material')?.some(t => t.id === c.trackId))
    const length = Math.max(1, Math.min(Math.round(this.fps * 0.28), Math.floor(m.length / 5)))
    const item = this.place('material', span, m.speed === 1 ? '实物与证据' : '升格特写', source, {
      inFrame: m.from, outFrame: m.from + m.length, volume: 0
    })
    // One transition per join. Transparent fades expose the live host underneath on isolated inserts.
    if (!hard) {
      if (prev) {
        const len = Math.min(length, Math.floor((prev.outFrame - prev.inFrame) / 4))
        prev.transitionOut = { id: transition ?? 'tr-dissolve', durationFrames: Math.max(1, len), paired: true }
      } else if (m.at > this.plan.start) {
        item.transitionIn = { id: transition ?? 'tr-dissolve', durationFrames: length, align: 'start', paired: false }
      }
      if (span.b < this.plan.end) {
        item.transitionOut = { id: m.at === this.plan.start ? transition ?? 'tr-dissolve' : 'tr-dissolve', durationFrames: length, align: 'end', paired: false }
      }
    }
    if (m.speed === 0.5) {
      this.overlay('tempo', span, '真实半速', 'effect', 'fx-speed', { preset: 'const05', audioMode: 'mute' })
    }
  }

  music(args: Input) {
    if (!args.musicId) return
    const tl = getTimeline(this.project)
    const { start: a, end: b } = this.plan
    const music = this.project.assets.find(item => item.id === args.musicId)
    if (!music || music.kind !== 'audio') throw Error('请使用已导入的音频文件作为配乐')
    if (tl.clips.some(c => c.hasAudio && c.assetId === music.id && audible(tl, c) && c.startFrame <= a && clipEndFrame(c) >= b)) {
      this.plan.notes.push('保留时间线上的同一首配乐，没有重复叠加。')
      return
    }
    if (tl.clips.some(c => c.hasAudio && audible(tl, c) && overlaps(c, a, b) &&
      (c.assetId === music.id || tl.tracks.some(t => t.id === c.trackId && t.role === 'music')))) {
      throw Error('目标区间已有配乐，请保留原声或先移除原有配乐，避免重复混音')
    }
    const duration = Math.min(b - a, music.durationFrames)
    if (duration < this.fps) throw Error('配乐需至少 1 秒')
    if (duration < b - a) this.plan.notes.push('配乐短于本片，已在素材结束前淡出，没有重复拼接')
    const fadeInFrames = Math.min(Math.round(this.fps * 0.6), Math.floor(duration / 3))
    const fadeOutFrames = Math.min(Math.round(this.fps * 1.1), Math.floor(duration / 3))
    this.place('music', { act: 'bed', a, b: a + duration }, '配乐', music, {
      hasVideo: false, hasAudio: true, volume: args.musicGain,
      audio: { speed: 1, pitch: 0, pan: 0, fadeInFrames, fadeOutFrames }
    })
  }

  commit(recipe: Recipe): { project: Project; edit: Edit } {
    const tl = getTimeline(this.project)
    const rows = order.flatMap(lane => this.lanes.get(lane) ?? [])
    const edit: Edit = {
      id: createId('film'), skill: recipe.slug, style: recipe.option.id,
      startFrame: this.plan.start, endFrame: this.plan.end, anchors: this.plan.host.map(c => c.id),
      sources: this.plan.native.map(c => c.id), tracks: rows.map(t => t.id),
      bindings: [...new Map([...this.plan.host, ...this.plan.native].map(c => [c.id, c])).values()].map(
        c => ({ id: c.id, assetId: c.assetId, startFrame: c.startFrame, inFrame: c.inFrame, outFrame: c.outFrame,
          hasVideo: c.hasVideo, hasAudio: c.hasAudio, audible: audible(tl, c) })
      ),
      items: this.items, assets: this.assets.map(a => a.id),
      shots: this.plan.shots.map(s => ({ frame: s.a, act: s.act, purpose: s.purpose }))
    }
    if (!edit.items.length && !edit.sources.length) throw Error('没有有效内容可以落轨，请补充原片、文案或主体素材')
    const v = rows.filter(t => t.kind === 'video')
    const audio = rows.filter(t => t.kind === 'audio')
    let insert = tl.tracks.findIndex(t => t.kind !== 'subtitle')
    const card = recipe.slug === 'koubo-visual-edit' && recipe.option.id === 'card'
    if (recipe.slug === 'koubo-pc-window' || card) {
      const frames = new Set(this.plan.native.filter(c => card ? c.motion || c.sticker : c.effect).map(c => c.trackId))
      const below = Math.max(-1, ...tl.tracks.map((t,i) => frames.has(t.id) ? i : -1))
      if (below >= 0) insert = below + 1
    }
    const tracks = tl.tracks.slice()
    tracks.splice(insert < 0 ? tracks.length : insert, 0, ...v)
    const ambience = tracks.findIndex(t => t.role === 'ambience')
    tracks.splice(ambience < 0 ? tracks.length : ambience, 0, ...audio)
    const project = mapTimeline(this.project, tl.id, view => syncTimelineTracks({
      ...view, tracks, clips: [...view.clips, ...this.clips], filmEdits: [...(view.filmEdits ?? []), edit]
    }))
    return { project: { ...project, assets: [...project.assets, ...this.assets] }, edit }
  }
}

/** Remove only the layers created by this run. Original native scenes may be shared with other edits. */
export function withoutEdit(project: Project, edit: Edit): Project {
  const tl = getTimeline(project)
  const tracks = new Set(edit.tracks)
  const ids = new Set(edit.items.map(i => i.id))
  if (tl.tracks.some(t => t.locked && (tracks.has(t.id) || tl.clips.some(c => ids.has(c.id) && c.trackId === t.id)))) {
    throw Error('本次编排包含已锁定轨道，未修改工程')
  }
  const owned = new Map(edit.items.map(i => [i.id, i.assetId]))
  if (tl.clips.some(c => ids.has(c.id) && c.assetId !== owned.get(c.id))) throw Error('生成片段已被替换，请先保留或移出手工修改的内容')
  const next = mapTimeline(project, tl.id, view => {
    const clips = view.clips.filter(c => !ids.has(c.id))
    return syncTimelineTracks({
      ...view, clips,
      tracks: view.tracks.filter(t => !tracks.has(t.id) || clips.some(c => c.trackId === t.id)),
      filmEdits: view.filmEdits?.filter(e => e.id !== edit.id)
    })
  })
  const assets = new Set(edit.assets)
  const used = new Set(next.timelines.flatMap(t => t.clips.map(c => c.assetId)))
  return { ...next, assets: next.assets.filter(a => !assets.has(a.id) || used.has(a.id)) }
}
