/**
 * 3D合成的工程改动：新建 3D合成、打开 3D 页、改节点图（一步撤销）、草稿（拖动中）、
 * 从素材库放进来（视频 / 图片 / 动效 / 贴纸一层画面，或一个文字预设）。
 *
 * 不进 store.ts（那边已经 6000 多行）：这里用 useEditor.setState 写工程，撤销靠 history 的标注 ——
 * bookTools / chatTools 都是这么做的。工程变了 history 自动记一步；拖动中的改动只写草稿（见 scene3dStore）。
 */
import { shiftParamTracks } from '@kb/composition-graph'
import { buildDefaultScene3d, motionAssetById, stickerAssetById } from '@kb/preview-engine'
import {
  clipEndFrame,
  compoundAssetOfTimeline,
  compoundChildIdOfAsset,
  compoundChildOfClip,
  compoundDescendants,
  compoundHostClips,
  compoundLocalFrame,
  compoundPath,
  createId,
  getTimeline,
  insertTrackOfKind,
  isEffectChainAsset,
  mapTimeline,
  syncTimelineTracks,
  type Asset,
  type Clip,
  type Project,
  type Scene3d,
  type Timeline
} from '@kb/project-schema'
import { playheadOf, toolEditor as useEditor } from '../store'
import { useScene3d, type NodeView } from '../store/scene3dStore'
import { historyGroup, historyStep, markHistory, skipNextHistory } from './history'
import { livePlayhead } from './playheadBus'
import { skipNextDirty } from './projectDirtyFlag'
import { useProjectFile } from './projectFile'
import { uiAction, uiFail, uiWarn } from './uiLog'
import { experimentalOffMessage, isExperimentalOn } from './experimental'
import { ASSET_DND, EXTERNAL_DND, MOTION_DND, readExternalDrag, readLibraryDrag, S3D_TEXT_DND, STICKER_DND } from './dnd'
import { captureImportTarget } from './ingestMedia'
import { ensureExternalAssets } from './externalAssets'
import { addNode, attachToScene, connect } from './scene3dGraph'
import { textPresetById, type TextPreset } from './scene3dText'

export type Scene3dResult = { ok: boolean; message: string; clipId?: string; timelineId?: string }

/** 带 scene3d 的子时间线 */
export function scene3dTimeline(project: Project, timelineId: string | null | undefined): Timeline | null {
  if (!timelineId) return null
  const timeline = project.timelines.find((item) => item.id === timelineId)
  return timeline?.scene3d ? timeline : null
}

/** 3D合成片段的长度（帧）：复合素材记的子时间线长度 */
export function scene3dLength(project: Project, timelineId: string): number {
  return Math.max(1, compoundAssetOfTimeline(project, timelineId)?.durationFrames ?? Math.round(project.fps * 5))
}

/** 片段是不是 3D合成（复合片段 + 子时间线带节点图） */
export function isScene3dClip(project: Project, clip: Clip): boolean {
  return Boolean(compoundChildOfClip(project, clip)?.scene3d)
}

function nextScene3dName(project: Project): string {
  const used = new Set(project.timelines.map((timeline) => timeline.name))
  let n = project.timelines.filter((timeline) => timeline.scene3d).length + 1
  while (used.has(`3D合成 ${n}`)) n += 1
  return `3D合成 ${n}`
}

/** 子时间线里挂上 / 摘掉了有声音的素材：复合素材和宿主片段的 hasAudio 跟着改（预览、导出按它收声音） */
function syncScene3dAudio(project: Project, timelineId: string): Project {
  const child = project.timelines.find((item) => item.id === timelineId)
  const asset = compoundAssetOfTimeline(project, timelineId)
  if (!child || !asset) return project
  const hasAudio = child.clips.some((clip) => clip.hasAudio || Boolean(clip.sound?.path))
  if (asset.hasAudio === hasAudio) return project
  return {
    ...project,
    assets: project.assets.map((item) => (item.id === asset.id ? { ...item, hasAudio } : item)),
    timelines: project.timelines.map((timeline) =>
      timeline.clips.some((clip) => clip.assetId === asset.id)
        ? { ...timeline, clips: timeline.clips.map((clip) => (clip.assetId === asset.id ? { ...clip, hasAudio } : clip)) }
        : timeline
    )
  }
}

// ── 打开 3D 页 ──

function pauseEditPlayback(): void {
  if (useEditor.getState().playing) useEditor.getState().setPlaying(false)
}

/**
 * 3D合成是实验功能（lib/experimental.ts）：没开启时这里统一拦住 —— 页签、右键菜单、属性面板、双击片段
 * 都走下面这几个函数，拦在这一处就不会漏掉哪个入口。已经在时间线上的 3D合成片段照常预览、导出。
 */
function scene3dBlocked(): Scene3dResult | null {
  if (isExperimentalOn('scene3d')) return null
  uiWarn('scene3d', '3D合成没开启（实验功能），入口已拦住')
  return { ok: false, message: experimentalOffMessage('scene3d') }
}

/** 双击 / 右键「进入 3D合成」：打开这个片段的 3D 页，播放头在片段里的话带过去 */
export function openScene3dForClip(clipId: string): Scene3dResult {
  const blocked = scene3dBlocked()
  if (blocked) return blocked
  const state = useEditor.getState()
  const { project } = state
  let host: { timelineId: string; clip: Clip } | null = null
  for (const timeline of project.timelines) {
    const clip = timeline.clips.find((item) => item.id === clipId)
    if (clip) host = { timelineId: timeline.id, clip }
  }
  if (!host) return { ok: false, message: '找不到这个片段' }
  const child = compoundChildOfClip(project, host.clip)
  if (!child?.scene3d) return { ok: false, message: '这不是 3D合成片段' }
  // 播放中 store 里的播放头是低频同步的，从总线取当前值
  const playhead = livePlayhead(host.timelineId, playheadOf(state, host.timelineId))
  const inside = playhead >= host.clip.startFrame && playhead < clipEndFrame(host.clip)
  const frame = inside ? compoundLocalFrame(host.clip, playhead) : host.clip.inFrame
  pauseEditPlayback()
  useScene3d.getState().open({ childTimelineId: child.id, hostClipId: host.clip.id }, frame)
  uiAction('scene3d', '进入 3D合成', { clipId, 子时间线: child.id, frame })
  return { ok: true, message: `已进入${child.name}`, clipId, timelineId: child.id }
}

/** 点顶部「3D合成」页签：回到上次的 3D合成；没有就找工程里第一个；一个都没有就显示「新建」 */
export function openScene3dTab(): void {
  const blocked = scene3dBlocked()
  if (blocked) {
    useEditor.getState().setStatus(blocked.message)
    return
  }
  const { project } = useEditor.getState()
  const ui = useScene3d.getState()
  pauseEditPlayback()
  const last = scene3dTimeline(project, ui.target?.childTimelineId)
  if (last) {
    ui.open({ childTimelineId: last.id, hostClipId: ui.target?.hostClipId ?? null })
    return
  }
  for (const timeline of project.timelines) {
    if (!timeline.scene3d) continue
    const host = compoundHostClips(project, timeline.id)[0]
    if (!host) continue
    ui.open({ childTimelineId: timeline.id, hostClipId: host.clip.id })
    return
  }
  ui.showPage('scene3d')
}

export function showEditPage(): void {
  useScene3d.getState().showPage('edit')
}

// ── 新建 ──

/**
 * 时间线右键「新建 3D合成」：选中的片段收进一个 3D合成片段，每层画面一个「素材输入 → 平面」，
 * 默认摄像机下画面和原来一样。建好后留在当前时间线上（不进子时间线），直接打开 3D 页。
 * 什么都没选 → 在播放头建一个空的（5 秒）。
 */
export function createScene3dFromSelection(): Scene3dResult {
  const blocked = scene3dBlocked()
  if (blocked) return blocked
  const state = useEditor.getState()
  const { project } = state
  const timeline = getTimeline(project)
  const ids = state.selectedClipIds.length ? state.selectedClipIds : state.selectedClipId ? [state.selectedClipId] : []
  const picked = ids.map((id) => timeline.clips.find((clip) => clip.id === id)).filter((clip): clip is Clip => Boolean(clip))
  if (!picked.length) return createEmptyScene3d()
  const kinds = picked.map((clip) => project.assets.find((asset) => asset.id === clip.assetId)?.kind)
  if (kinds.every((kind) => kind === 'effect' || kind === 'audio')) {
    uiWarn('scene3d', '新建 3D合成：选中的片段里没有画面', { 种类: kinds })
    return { ok: false, message: '选中的片段里没有画面（全是视频效果或声音）：3D合成至少要有一段视频、图片、动效、贴纸或字幕' }
  }
  // 建复合片段（新子时间线 + 复合素材 + 改宿主时间线）和挂节点图、改名、退回原时间线合成一步撤销
  historyStep('新建 3D合成')
  const made = state.createCompoundFromSelection()
  if (!made.ok || !made.timelineId || !made.clipId) return { ok: false, message: made.message }
  const after = useEditor.getState().project
  const child = after.timelines.find((item) => item.id === made.timelineId)
  if (!child) return { ok: false, message: '复合片段建好了，但找不到它的子时间线' }
  const name = nextScene3dName(after)
  const scene3d = buildDefaultScene3d(child, after.assets)
  const layers = scene3d.nodes.filter((node) => node.type === 'input').length
  const renamed = mapTimeline(after, child.id, (item) => ({ ...item, name, scene3d }))
  const asset = compoundAssetOfTimeline(renamed, child.id)
  useEditor.setState({
    project: {
      ...renamed,
      assets: asset ? renamed.assets.map((item) => (item.id === asset.id ? { ...item, name } : item)) : renamed.assets,
      // 建复合片段会顺手进到子时间线里；3D合成不进，留在原来这条时间线上
      activeTimelineId: made.fromTimelineId ?? timeline.id
    },
    selectedClipId: made.clipId,
    selectedClipIds: [made.clipId],
    status: `已新建${name}（${layers} 层画面）· 双击片段可以回到 3D合成`
  })
  uiAction('scene3d', '新建 3D合成（从选中片段）', { 片段数: picked.length, 层数: layers, 子时间线: child.id })
  openScene3dForClip(made.clipId)
  return { ok: true, message: `已新建${name}（${layers} 层画面）`, clipId: made.clipId, timelineId: child.id }
}

/** 空白新建：在当前时间线的 atFrame（默认播放头）放一个 5 秒的空 3D合成，只有合并3D / 摄像机 / 渲染3D / 输出 */
export function createEmptyScene3d(atFrame?: number): Scene3dResult {
  const blocked = scene3dBlocked()
  if (blocked) return blocked
  const state = useEditor.getState()
  const { project } = state
  const timeline = getTimeline(project)
  const fps = Math.max(1, project.fps)
  const length = Math.round(fps * 5)
  const start = Math.max(0, Math.round(atFrame ?? livePlayhead(timeline.id, playheadOf(state, timeline.id))))
  const end = start + length
  const childId = createId('tl')
  const hostClipId = createId('clip')
  const name = nextScene3dName(project)
  let childTracks = insertTrackOfKind([], 'video').tracks
  childTracks = insertTrackOfKind(childTracks, 'audio').tracks
  const childBase: Timeline = { id: childId, name, tracks: childTracks, clips: [], isCompound: true, parentClipId: hostClipId }
  const child: Timeline = { ...childBase, scene3d: buildDefaultScene3d(childBase, project.assets) }

  // 落在这段时间里空着的画面轨上，都占着就新开一条
  const free = (trackId: string): boolean =>
    !timeline.clips.some((clip) => clip.trackId === trackId && clip.startFrame < end && clipEndFrame(clip) > start)
  let tracks = timeline.tracks
  let hostTrackId = tracks.find((track) => (track.kind === 'video' || track.kind === 'mixed') && !track.locked && free(track.id))?.id
  if (!hostTrackId) {
    const inserted = insertTrackOfKind(tracks, 'video')
    tracks = inserted.tracks
    hostTrackId = inserted.track.id
  }
  const asset: Asset = {
    id: createId('asset'),
    path: compoundPath(childId),
    name,
    kind: 'compound',
    durationSec: length / fps,
    durationFrames: length,
    width: project.width,
    height: project.height,
    hasAudio: false,
    compoundRole: 'composition'
  }
  const clip: Clip = {
    id: hostClipId,
    assetId: asset.id,
    trackId: hostTrackId,
    startFrame: start,
    inFrame: 0,
    outFrame: length,
    volume: 1,
    opacity: 1,
    hasVideo: true,
    hasAudio: false
  }
  markHistory('新建 3D合成')
  const mapped = mapTimeline(project, timeline.id, (item) => syncTimelineTracks({ ...item, tracks, clips: [...item.clips, clip] }))
  useEditor.setState({
    project: { ...mapped, assets: [...mapped.assets, asset], timelines: [...mapped.timelines, child] },
    selectedClipId: clip.id,
    selectedClipIds: [clip.id],
    status: `已新建${name}（空的，5 秒）· 从左边素材库把素材拖进 3D 视口`
  })
  uiAction('scene3d', '新建 3D合成（空白）', { start, length, 子时间线: childId })
  openScene3dForClip(clip.id)
  return { ok: true, message: `已新建${name}`, clipId: clip.id, timelineId: childId }
}

// ── 改节点图 ──

/** 这个 3D合成现在的节点图：拖动中的草稿优先 */
export function currentGraph(timelineId: string): Scene3d | null {
  const draft = useScene3d.getState().draft
  if (draft?.timelineId === timelineId) return draft.graph
  return scene3dTimeline(useEditor.getState().project, timelineId)?.scene3d ?? null
}

/** 把一份节点图写进工程，算一步撤销（coalesceKey 相同的连续改动合成一步） */
export function commitGraph(timelineId: string, graph: Scene3d, label: string, coalesceKey?: string): boolean {
  const { project } = useEditor.getState()
  const timeline = scene3dTimeline(project, timelineId)
  if (!timeline) {
    uiWarn('scene3d', `${label} 没写进去：这个 3D合成已经不在了`, { timelineId })
    return false
  }
  if (timeline.scene3d === graph) return false
  markHistory(label, coalesceKey ? { coalesceKey } : undefined)
  useEditor.setState({ project: mapTimeline(project, timelineId, (item) => ({ ...item, scene3d: graph })) })
  return true
}

/** 一次就完的改动（点按钮、改选项、连线、加删节点）：在工程里的节点图上改，记一步撤销 */
export function editGraph(timelineId: string, label: string, update: (graph: Scene3d) => Scene3d, coalesceKey?: string): boolean {
  const base = scene3dTimeline(useEditor.getState().project, timelineId)?.scene3d
  if (!base) return false
  const next = update(base)
  return next !== base && commitGraph(timelineId, next, label, coalesceKey)
}

/** 开始拖动：拿工程里的节点图当草稿的底 */
export function beginDraft(timelineId: string): Scene3d | null {
  const graph = scene3dTimeline(useEditor.getState().project, timelineId)?.scene3d
  if (!graph) return null
  useScene3d.getState().setDraft({ timelineId, graph })
  return graph
}

/** 拖动中：只改草稿（3D 页的画面都认草稿），不碰工程 */
export function updateDraft(update: (graph: Scene3d) => Scene3d): void {
  const draft = useScene3d.getState().draft
  if (!draft) return
  const next = update(draft.graph)
  if (next !== draft.graph) useScene3d.getState().setDraft({ timelineId: draft.timelineId, graph: next })
}

/** 拖动结束：草稿写进工程，算一步撤销；什么都没改就不记 */
export function commitDraft(label: string): void {
  const draft = useScene3d.getState().draft
  if (!draft) return
  useScene3d.getState().setDraft(null)
  commitGraph(draft.timelineId, draft.graph, label)
}

/** 拖动取消（Esc / 右键）：草稿扔掉，画面回到工程里的样子 */
export function cancelDraft(): void {
  if (useScene3d.getState().draft) useScene3d.getState().setDraft(null)
}

// ── 从素材库加一层 ──

/** plane = 拖进视口（再摆一张平面）；input = 拖进节点区（group = 节点区当前进到的组） */
export type LayerPlacement = { kind: 'plane'; position: [number, number, number] } | { kind: 'input'; x: number; y: number; group?: string | null }
export type AddResult = Scene3dResult & { inputId?: string; planeId?: string }

/** 新放进来的节点放在哪一层：节点区里拖进来的按落点那一层，视口里的按节点区当前进到的组 */
function levelFor(place: LayerPlacement): string | null {
  return place.kind === 'input' ? (place.group ?? null) : useScene3d.getState().groupLevel
}

/** 新节点放在节点区哪儿：节点区里拖进来的放在落点；视口里拖进来的排在左边那一列（素材输入、文字、纯色）的最下面 */
function sourceSpot(graph: Scene3d, place: LayerPlacement): { x: number; y: number } {
  if (place.kind === 'input') return { x: place.x, y: place.y }
  const sources = graph.nodes.filter((node) => node.type === 'input' || node.type === 'text' || node.type === 'solid')
  return {
    x: sources.length ? Math.min(...sources.map((node) => node.x ?? 0)) : 0,
    y: sources.length ? Math.max(...sources.map((node) => node.y ?? 0)) + 80 : 0
  }
}

/** 拖进视口时：再加一张平面摆在落点、接上这张图，接进主链合并3D 的输入 1（一样远时在最上面） */
function withPlane(graph: Scene3d, imageId: string, at: { x: number; y: number }, place: LayerPlacement): { graph: Scene3d; planeId?: string } {
  if (place.kind !== 'plane') return { graph }
  const count = graph.nodes.filter((node) => node.type === 'plane').length + 1
  const [px, py, pz] = place.position.map((value) => Math.round(value))
  const params: Record<string, number> = {}
  if (px) params.positionX = px
  if (py) params.positionY = py
  if (pz) params.positionZ = pz
  const plane = addNode(graph, 'plane', at.x + 180, at.y, { name: `平面 ${count}`, params, group: levelFor(place) })
  const next = connect(plane.graph, [imageId, 'image'], [plane.id, 'image'])
  return { graph: attachToScene(next, plane.id), planeId: plane.id }
}

type LayerSource = {
  /** 节点名、撤销记录、状态栏里的名字 */
  name: string
  /** 放之前查一下（素材种类不对之类），返回原因 */
  check?: () => string | null
  /** 往子时间线 trackId 这条新轨上放片段（视频 / 图片铺满片段长度；动效、贴纸按它自己的长度） */
  put: (trackId: string, length: number) => void
}

/**
 * 从素材库拖进来一层画面：子时间线顶上加一条画面轨放这一层，节点图里加一个「素材输入」；
 * 拖进视口的再加一张「平面」摆在落点、接进合并3D 的输入 1。整个算一步撤销。
 */
function placeLayer(timelineId: string, source: LayerSource, place: LayerPlacement): AddResult {
  const state = useEditor.getState()
  const { project } = state
  const child = scene3dTimeline(project, timelineId)
  if (!child) return { ok: false, message: '这个 3D合成已经不在了' }
  const problem = source.check?.()
  if (problem) return { ok: false, message: problem }
  const length = scene3dLength(project, timelineId)
  const keep = { selectedClipId: state.selectedClipId, selectedClipIds: state.selectedClipIds, selectedTrackId: state.selectedTrackId }
  const before = new Set(child.clips.map((clip) => clip.id))
  return historyGroup(`放入「${source.name}」`, () => {
    const trackId = useEditor.getState().addTrack('video', timelineId)
    source.put(trackId, length)
    const now = useEditor.getState().project
    const timeline = scene3dTimeline(now, timelineId)
    // 动效 / 贴纸的落点避让可能换一条轨：认新多出来的那个片段，不认轨道
    const placed = timeline?.clips.find((clip) => !before.has(clip.id))
    if (!timeline?.scene3d || !placed) {
      const reason = useEditor.getState().status || '没放进去'
      useEditor.setState({ project, ...keep })
      uiWarn('scene3d', '素材没放进 3D合成', { 素材: source.name, reason })
      return { ok: false, message: reason }
    }
    const at = sourceSpot(timeline.scene3d, place)
    const input = addNode(timeline.scene3d, 'input', at.x, at.y, { name: source.name, params: { trackId: placed.trackId }, group: levelFor(place) })
    const planted = withPlane(input.graph, input.id, at, place)
    const next = syncScene3dAudio(mapTimeline(now, timelineId, (item) => ({ ...item, scene3d: planted.graph })), timelineId)
    useEditor.setState({
      project: next,
      ...keep,
      status: place.kind === 'plane' ? `已放进 3D合成：${source.name}` : `已加素材输入：${source.name}（接到平面上才会出现在画面里）`
    })
    useScene3d.getState().select([planted.planeId ?? input.id])
    uiAction('scene3d', '素材放进 3D合成', { 素材: source.name, 方式: place.kind, trackId: placed.trackId })
    return { ok: true, message: source.name, inputId: input.id, planeId: planted.planeId }
  })
}

/**
 * 素材库里这个素材能不能放进这个 3D合成：能放返回 null，放不了返回原因（素材库卡片变暗时的提示、拖进来时的状态栏都用它）。
 * 视频、图片、复合片段是一层画面；音频进内部时间线只出声音；字幕文件、效果链、会套成环的复合片段放不了。
 */
export function scene3dAssetProblem(project: Project, timelineId: string, asset: Asset): string | null {
  if (asset.kind === 'video' || asset.kind === 'image' || asset.kind === 'audio') return null
  if (asset.kind === 'compound') {
    if (isEffectChainAsset(asset)) return '效果链是叠在下面画面上的效果，不是一层画面，放不进 3D合成（在剪辑页的时间线上用）'
    const childId = compoundChildIdOfAsset(asset)
    if (childId && (childId === timelineId || compoundDescendants(project, childId).has(timelineId))) {
      return '这个复合片段里面用到了这个 3D合成，放进来会套成环'
    }
    return null
  }
  if (asset.kind === 'subtitle') return '字幕文件要按时间码展开成一条条字幕，放不进 3D合成（在剪辑页拖到时间线上）'
  return '这种素材放不进 3D合成；动效、贴纸在旁边的页签里'
}

/** 音频：放在子时间线新开的一条音频轨上（从头开始，最长到 3D合成的长度），只出声音、不加节点。一步撤销 */
function addAudioToScene3d(timelineId: string, asset: Asset): AddResult {
  const state = useEditor.getState()
  const { project } = state
  const child = scene3dTimeline(project, timelineId)
  if (!child) return { ok: false, message: '这个 3D合成已经不在了' }
  const length = scene3dLength(project, timelineId)
  const keep = { selectedClipId: state.selectedClipId, selectedClipIds: state.selectedClipIds, selectedTrackId: state.selectedTrackId }
  const before = new Set(child.clips.map((clip) => clip.id))
  return historyGroup(`放入「${asset.name}」`, () => {
    const trackId = useEditor.getState().addTrack('audio', timelineId)
    useEditor.getState().addAssetToTrack(asset.id, trackId, 0, timelineId, { durationFrames: Math.max(1, Math.min(length, asset.durationFrames)) })
    const now = useEditor.getState().project
    const placed = scene3dTimeline(now, timelineId)?.clips.find((clip) => !before.has(clip.id))
    if (!placed) {
      const reason = useEditor.getState().status || '没放进去'
      useEditor.setState({ project, ...keep })
      uiWarn('scene3d', '音频没放进 3D合成', { 素材: asset.name, reason })
      return { ok: false, message: reason }
    }
    useEditor.setState({
      project: syncScene3dAudio(now, timelineId),
      ...keep,
      status: `已把「${asset.name}」放进 3D合成的内部时间线：只有声音，不加节点（位置、音量在「打开内部时间线」里调）`
    })
    uiAction('scene3d', '音频放进 3D合成', { 素材: asset.name, trackId })
    return { ok: true, message: asset.name }
  })
}

/**
 * 素材库里的素材：视频 / 图片 / 复合片段铺满 3D合成的长度（视频最多到它自己的长度），加一个素材输入（拖进视口的再加平面）；
 * 音频只进内部时间线出声音。放不了的（见 scene3dAssetProblem）返回原因。
 */
export function addLayerToScene3d(timelineId: string, assetId: string, place: LayerPlacement): AddResult {
  const { project } = useEditor.getState()
  const asset = project.assets.find((item) => item.id === assetId)
  if (!asset) return { ok: false, message: '找不到这个素材' }
  const problem = scene3dAssetProblem(project, timelineId, asset)
  if (problem) return { ok: false, message: problem }
  if (asset.kind === 'audio') return addAudioToScene3d(timelineId, asset)
  return placeLayer(
    timelineId,
    {
      name: asset.name,
      put: (trackId, length) => useEditor.getState().addAssetToTrack(asset.id, trackId, 0, timelineId, { durationFrames: length })
    },
    place
  )
}

/** 动效（自制动效、手绘动画）：按它自己的长度放在片段开头 */
export function addMotionToScene3d(timelineId: string, motionId: string, place: LayerPlacement): AddResult {
  const def = motionAssetById(motionId)
  if (!def) return { ok: false, message: '找不到这个动效' }
  return placeLayer(timelineId, { name: def.name, put: (trackId) => useEditor.getState().addMotionToTrack(def.id, trackId, 0, timelineId) }, place)
}

/** 贴纸：按它自己的长度放在片段开头 */
export function addStickerToScene3d(timelineId: string, stickerId: string, place: LayerPlacement): AddResult {
  const def = stickerAssetById(stickerId)
  if (!def) return { ok: false, message: '找不到这个贴纸' }
  return placeLayer(timelineId, { name: def.name, put: (trackId) => useEditor.getState().addStickerToTrack(def.id, trackId, 0, timelineId) }, place)
}

/** 文字预设：不进子时间线，只加一个文字节点（拖进视口的再加一张平面） */
export function addTextToScene3d(timelineId: string, preset: TextPreset, place: LayerPlacement): AddResult & { textId?: string } {
  let textId = ''
  let planeId: string | undefined
  const ok = editGraph(timelineId, `放入文字「${preset.name}」`, (graph) => {
    const at = sourceSpot(graph, place)
    const text = addNode(graph, 'text', at.x, at.y, { params: { ...preset.params }, group: levelFor(place) })
    textId = text.id
    const planted = withPlane(text.graph, text.id, at, place)
    planeId = planted.planeId
    return planted.graph
  })
  if (!ok) return { ok: false, message: '这个 3D合成已经不在了' }
  useScene3d.getState().select([planeId ?? textId])
  useEditor
    .getState()
    .setStatus(place.kind === 'plane' ? `已放进 3D合成：文字「${preset.name}」` : `已加文字「${preset.name}」（接到平面或「合并」上才会出现在画面里）`)
  uiAction('scene3d', '文字放进 3D合成', { 预设: preset.id, 方式: place.kind })
  return { ok: true, message: preset.name, textId, planeId }
}

const DROP_TYPES = [S3D_TEXT_DND, MOTION_DND, STICKER_DND, ASSET_DND, EXTERNAL_DND]

/**
 * 外部资产拖进来：和剪辑页拖上时间线一样，先作为项目素材导入（原地引用，同一路径导入过的直接复用），
 * 再按素材库素材的规则放（视频 / 图片一层画面，音频进内部时间线）。导入是异步的，放完的结果写状态栏。
 */
async function dropExternalIntoScene3d(timelineId: string, paths: string[], place: LayerPlacement): Promise<void> {
  try {
    const current = captureImportTarget(timelineId)
    const assets = await ensureExternalAssets(paths, current)
    if (!current()) return
    // 导入失败的原因 ensureExternalAssets 已经写到状态栏
    if (!assets.length) return
    const results = assets.map((asset, index) =>
      addLayerToScene3d(timelineId, asset.id, place.kind === 'input' ? { ...place, y: place.y + index * 80 } : place)
    )
    const failed = results.find((item) => !item.ok)
    if (failed) useEditor.getState().setStatus(failed.message)
  } catch (error) {
    useEditor.getState().setStatus(uiFail('scene3d', '外部资产放进 3D合成失败', error, { paths }))
  }
}

/** 拖着的是不是 3D 页能接的东西（dragover 里读不到数据，只看类型；从资源管理器拖进来的模型文件也算） */
export function isScene3dDrag(data: DataTransfer): boolean {
  return Array.from(data.types).some((type) => DROP_TYPES.includes(type) || type === 'Files')
}

/** 从素材库拖进视口 / 节点区：按拖的是什么分给上面几个；不是 3D 页认的东西返回 null */
export function dropIntoScene3d(timelineId: string, data: DataTransfer, place: LayerPlacement): AddResult | null {
  const textId = data.getData(S3D_TEXT_DND).trim()
  if (textId) {
    const preset = textPresetById(textId)
    return preset ? addTextToScene3d(timelineId, preset, place) : { ok: false, message: '找不到这个文字预设' }
  }
  const motionId = data.getData(MOTION_DND).trim()
  if (motionId) return addMotionToScene3d(timelineId, motionId, place)
  const stickerId = data.getData(STICKER_DND).trim()
  if (stickerId) return addStickerToScene3d(timelineId, stickerId, place)
  // 素材库里多选一起拖过来：按卡片顺序一个个放（一步撤销）；节点区里往下错开，免得叠成一个
  const library = readLibraryDrag(data)
  if (library && library.assets.length > 1) {
    return historyGroup(`放入 ${library.assets.length} 个素材`, () => {
      const results = library.assets.map((id, index) =>
        addLayerToScene3d(timelineId, id, place.kind === 'input' ? { ...place, y: place.y + index * 80 } : place)
      )
      const done = results.filter((item) => item.ok)
      const failed = results.filter((item) => !item.ok)
      const message = `已放进 3D合成 ${done.length} 个素材${failed.length ? `，${failed.length} 个没放进去（${failed[0].message}）` : ''}`
      useEditor.getState().setStatus(message)
      return { ok: done.length > 0, message }
    })
  }
  const assetId = data.getData(ASSET_DND).trim()
  if (assetId) return addLayerToScene3d(timelineId, assetId, place)
  const external = readExternalDrag(data)
  if (external.length) {
    void dropExternalIntoScene3d(timelineId, external, place)
    return { ok: true, message: '正在导入外部资产…' }
  }
  return null
}

/**
 * 改 3D合成的长度（传输条上点总时长）。复合素材的长度跟着改；时间线上用满整段的宿主片段一起伸缩
 * （同轨右边有片段就停在它前面），裁剪过的只收进新长度。一步撤销。
 *
 * 为什么要这个入口：复合片段在时间线上最多只能拉到素材长度，3D合成又不按内容定长度，
 * 没有它的话空白新建的 5 秒就永远是 5 秒。
 */
export function setScene3dLength(timelineId: string, frames: number): Scene3dResult {
  const { project } = useEditor.getState()
  const child = scene3dTimeline(project, timelineId)
  const asset = compoundAssetOfTimeline(project, timelineId)
  if (!child || !asset) return { ok: false, message: '这个 3D合成已经不在了' }
  const fps = Math.max(1, project.fps)
  const length = Math.max(1, Math.min(Math.round(fps * 600), Math.round(frames)))
  const previous = Math.max(1, asset.durationFrames)
  if (!Number.isFinite(frames) || length === previous) return { ok: true, message: '长度没变' }
  let hosts = 0
  let blocked = 0
  const timelines = project.timelines.map((timeline) => {
    let touched = false
    const clips = timeline.clips.map((clip) => {
      if (clip.assetId !== asset.id) return clip
      let inFrame = clip.inFrame
      let outFrame: number
      if (clip.inFrame === 0 && clip.outFrame === previous) {
        const next = timeline.clips
          .filter((other) => other.id !== clip.id && other.trackId === clip.trackId && other.startFrame >= clipEndFrame(clip))
          .reduce((min, other) => Math.min(min, other.startFrame), Number.POSITIVE_INFINITY)
        const room = Number.isFinite(next) ? Math.max(1, next - clip.startFrame) : length
        outFrame = Math.min(length, room)
        if (outFrame < length) blocked += 1
      } else {
        inFrame = Math.min(clip.inFrame, length - 1)
        outFrame = Math.min(Math.max(inFrame + 1, clip.outFrame), length)
      }
      if (inFrame === clip.inFrame && outFrame === clip.outFrame) return clip
      touched = true
      hosts += 1
      const duration = outFrame - inFrame
      // 片段变短：片段上超出新长度的标记、参数关键帧收掉（和剪辑页右裁一样；片段起点没动，不用平移）
      const markers = clip.markers?.filter((marker) => marker.frame < duration)
      return {
        ...clip,
        inFrame,
        outFrame,
        markers: markers?.length ? markers : undefined,
        paramTracks: shiftParamTracks(clip.paramTracks, 0, duration)
      }
    })
    return touched ? { ...timeline, clips } : timeline
  })
  markHistory('改 3D合成的长度')
  useEditor.setState({
    project: {
      ...project,
      assets: project.assets.map((item) => (item.id === asset.id ? { ...item, durationFrames: length, durationSec: length / fps } : item)),
      timelines
    },
    status: `${child.name} 的长度改成 ${(length / fps).toFixed(2)} 秒${blocked ? '（时间线上右边有片段挡着，那个片段只拉到邻居前面）' : ''}`
  })
  uiAction('scene3d', '改 3D合成长度', { timelineId, 从: previous, 到: length, 宿主片段: hosts, 被挡住: blocked })
  return { ok: true, message: `长度改成 ${(length / fps).toFixed(2)} 秒` }
}

/** 离开 3D 页 / 换 3D合成时把节点区视图写回工程（不进撤销、不标脏），下次打开还是原样 */
export function saveNodeView(timelineId: string, view: NodeView): void {
  const { project } = useEditor.getState()
  const timeline = scene3dTimeline(project, timelineId)
  if (!timeline?.scene3d) return
  const next = { x: Math.round(view.x), y: Math.round(view.y), zoom: Math.round(view.zoom * 1000) / 1000 }
  const old = timeline.scene3d.view
  if (old && old.x === next.x && old.y === next.y && old.zoom === next.zoom) return
  skipNextHistory()
  if (!useProjectFile.getState().dirty) skipNextDirty()
  useEditor.setState({
    project: mapTimeline(project, timelineId, (item) => (item.scene3d ? { ...item, scene3d: { ...item.scene3d, view: next } } : item))
  })
}
