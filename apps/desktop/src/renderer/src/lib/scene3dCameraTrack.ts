/**
 * 「摄像机跟踪」节点在界面这一侧的流程：找到接进来的素材（往上穿过抠像 / 调色 / 模糊，找到素材输入 → 那一层的视频片段），
 * 交给跟踪器，结果按子时间线逐帧烤好（preview-engine 的 bakeCameraSolve），写进节点参数 solve，一次一步撤销。
 *
 * 跟踪器两个：
 * - COLMAP（默认）：主进程跑 COLMAP 4（SIFT + 顺序匹配 + GLOMAP 全局重建 + 针孔精修，见 main/colmapService.ts），
 *   推拉、走动、航拍这种有平移的镜头都解得出来；引擎第一次用时下载（约 122 MB）。
 * - 内置：OpenCV Worker 里的光流 + 增量式重建（cv/sfm.ts），快，但只对摇镜头 / 固定机位靠谱 ——
 *   COLMAP 解不出来（三脚架摇镜头没有视差）时自动退到它。
 *
 * 状态（进度、提示）放在 useCameraTrackJobs 里，属性面板订阅；COLMAP 引擎装没装放在 useColmapEngine 里。
 * 视口里点云右键的三个动作（在这里放平面 / 设为地面 / 对焦到这里）也在这里，几何在 scene3dTrackFit.ts。
 */
import { getLayersAtFrame } from '@kb/composition-graph'
import { MediaHandle } from '@kb/frame-source'
import {
  CAMERA_TRACK_DEFAULTS,
  alignPoint,
  bakeCameraSolve,
  boolOf,
  cameraTrackDataOf,
  decodeTrackAlign,
  decodeUserPoints,
  encodeCameraTrack,
  encodeTrackAlign,
  encodeUserPoints,
  inputTrackOf,
  maskKeyOf,
  numAt,
  parseRotoRef,
  previewLog,
  rotationToEulerYXZ,
  strOf,
  trackAlignFrom,
  trackAlignMatrix,
  trackFocalAt,
  trackedPoseAt,
  userPointFrom,
  type CameraSolveRaw,
  type CameraTrackSolve,
  type TrackAlign
} from '@kb/preview-engine'
import { clipEndFrame, type Asset, type Clip, type Project, type Scene3d, type Scene3dNode, type Timeline } from '@kb/project-schema'
import { create } from 'zustand'
import { COLMAP_GPU_PACK_ID, COLMAP_PACK_ID, COLMAP_QUALITY, type ColmapEngineStatus, type ColmapQuality } from '../../../shared/colmapTrack'
import { toolEditor as useEditor } from '../store'
import { useScene3d } from '../store/scene3dStore'
import { CvCancelled, cvCameraSolve } from './cv/cvClient'
import { editGraph, scene3dTimeline } from './scene3dActions'
import {
  addNode,
  attachToScene,
  connect,
  followTrackGroupOf,
  footageInputOf,
  insertAtTop,
  linkInto,
  nodeLabel,
  setParam,
  wireCameraTrack,
  writeNumber
} from './scene3dGraph'
import { cardBasis, dot, fitLocalPlane, groundAlign, orientGroundNormal, unit, type V3 } from './scene3dTrackFit'
import { isUserTrackPoint } from './scene3dTrackPoint'

// 「加一个点」的几何（纯函数）在 scene3dTrackPoint.ts，界面这边从这里一起拿
export {
  isUserTrackPoint,
  projectTrackPoint,
  trackClicksNeeded,
  trackEpipolarLine,
  trackPixelRay,
  triangulateTrackPoint,
  type TrackClick,
  type TriangulateResult
} from './scene3dTrackPoint'

/** 新放的平面选中（属性面板跳过去、视口描边） */
function selectNode(nodeId: string): void {
  useScene3d.getState().select([nodeId], nodeId)
}

export type CameraTrackStatus = {
  busy: boolean
  /** 0..1 */
  progress: number
  stage: string
  message: string | null
  error: boolean
}

const EMPTY: CameraTrackStatus = { busy: false, progress: 0, stage: '', message: null, error: false }

type JobsState = {
  jobs: Record<string, CameraTrackStatus>
  patch: (key: string, patch: Partial<CameraTrackStatus>) => void
}

export const useCameraTrackJobs = create<JobsState>((set) => ({
  jobs: {},
  patch: (key, patch) => set((state) => ({ jobs: { ...state.jobs, [key]: { ...EMPTY, ...state.jobs[key], ...patch } } }))
}))

export function cameraTrackKey(timelineId: string, nodeId: string): string {
  return `${timelineId}#${nodeId}`
}

export function cameraTrackStatus(key: string): CameraTrackStatus {
  return useCameraTrackJobs.getState().jobs[key] ?? EMPTY
}

function patchStatus(key: string, patch: Partial<CameraTrackStatus>): void {
  useCameraTrackJobs.getState().patch(key, patch)
}

const cancels = new Map<string, () => void>()

// ---------------------------------------------------------------- COLMAP 引擎

type EngineState = {
  /** 能跟踪（CPU 版或 N 卡加速版装好了）；null = 还没查过 */
  installed: boolean | null
  /** 主进程算的完整状态（N 卡、加速版齐不齐、还要下多少）；null = 还没查过 */
  status: ColmapEngineStatus | null
  downloading: boolean
  /** 正在下的是哪一版 */
  downloadingKind: 'gpu' | 'cpu' | null
  /** 0..1 */
  progress: number
  message: string
  error: boolean
}

export const useColmapEngine = create<EngineState>(() => ({
  installed: null,
  status: null,
  downloading: false,
  downloadingKind: null,
  progress: 0,
  message: '',
  error: false
}))

/** 下哪一版：有 N 卡下加速版（连 cuDNN / CUDA 运行库一起），没有下 CPU 版 */
export function colmapEngineKind(status: ColmapEngineStatus | null = useColmapEngine.getState().status): 'gpu' | 'cpu' {
  return status?.nvidia.ok ? 'gpu' : 'cpu'
}

/** 要下载的那一版有多大（MB，已装的依赖不算；还没查过时按 CPU 版 122 MB 说） */
export function colmapEngineMb(kind: 'gpu' | 'cpu' = colmapEngineKind()): number {
  const status = useColmapEngine.getState().status
  const bytes = status ? (kind === 'gpu' ? status.gpuDownloadBytes : status.cpuDownloadBytes) : 127_731_595
  return Math.round(bytes / 1048576)
}

/** 查一下 COLMAP 能不能用、用不用得上显卡（主进程 colmapEngineStatus） */
export async function refreshColmapEngine(): Promise<boolean> {
  try {
    const status = await window.desktop.colmapEngineStatus()
    useColmapEngine.setState({
      installed: status.ready,
      status,
      downloading: status.downloading.length > 0 || useColmapEngine.getState().downloading
    })
    return status.ready
  } catch (error) {
    previewLog.warn('scene3d', '查 COLMAP 引擎状态失败', { message: error instanceof Error ? error.message : String(error) })
    useColmapEngine.setState({ installed: false })
    return false
  }
}

let downloadRun: Promise<boolean> | null = null

/** 每一版要装的包（依赖的进度也转给界面：主进程按依赖包自己的 id 推进度） */
const PACKS_OF: Record<'gpu' | 'cpu', string[]> = {
  gpu: [COLMAP_GPU_PACK_ID, 'cudnn9-runtime', 'cuda12-runtime'],
  cpu: [COLMAP_PACK_ID]
}

/**
 * 下载并装好 COLMAP（主进程 engineDownload：多地址、断点续传、sha256 校验）；onProgress 给节点状态条用。
 * kind 不给：有 N 卡下加速版，没有下 CPU 版。
 */
export function downloadColmapEngine(onProgress?: (fraction: number, text: string) => void, kind: 'gpu' | 'cpu' = colmapEngineKind()): Promise<boolean> {
  const ids = new Set(PACKS_OF[kind])
  const listen = window.desktop.onEngineDownload((item) => {
    if (!ids.has(item.id)) return
    const fraction = item.total > 0 ? item.received / item.total : 0
    useColmapEngine.setState({ progress: fraction, message: item.message })
    onProgress?.(fraction, item.step ? `${item.step}：${item.message}` : item.message)
  })
  if (!downloadRun) {
    useColmapEngine.setState({ downloading: true, downloadingKind: kind, progress: 0, message: '正在连接…', error: false })
    downloadRun = (async () => {
      try {
        const result = await window.desktop.engineDownload(kind === 'gpu' ? COLMAP_GPU_PACK_ID : COLMAP_PACK_ID)
        const label = kind === 'gpu' ? 'COLMAP N 卡加速版已装好' : 'COLMAP 已装好'
        useColmapEngine.setState({ downloading: false, downloadingKind: null, message: result.ok ? label : result.message, error: !result.ok })
        if (!result.ok) previewLog.warn('scene3d', 'COLMAP 引擎下载失败', { kind, message: result.message })
        await refreshColmapEngine()
        return result.ok
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        useColmapEngine.setState({ downloading: false, downloadingKind: null, message, error: true })
        return false
      } finally {
        downloadRun = null
      }
    })()
  }
  return downloadRun.finally(listen)
}

// ---------------------------------------------------------------- 找素材

function footageInput(graph: Scene3d, nodeId: string): Scene3dNode | { error: string } {
  const input = footageInputOf(graph, nodeId)
  if (input) return input
  const link = linkInto(graph, nodeId, 'image')
  const direct = link ? graph.nodes.find((node) => node.id === link.from[0]) : undefined
  return {
    error: direct
      ? `「素材」口接的是「${nodeLabel(direct)}」：要接素材输入（中间隔着抠像 / 调色 / 模糊也行）`
      : '「素材」口还没接素材：点「一键接好」，或者把要跟踪的那层素材输入接到「素材」口'
  }
}

/** 「一键接好」用哪一层：素材口已经接着的；没接就挑内部时间线里最下面那层视频（主画面一般在最下面）的素材输入 */
export function footageCandidate(project: Project, timelineId: string, trackNodeId: string): Scene3dNode | null {
  const child = scene3dTimeline(project, timelineId)
  const graph = child?.scene3d
  if (!child || !graph) return null
  const current = footageInputOf(graph, trackNodeId)
  if (current) return current
  // 轨道数组里越靠后越在下面
  const order = new Map(child.tracks.map((track, index) => [track.id, index]))
  const hasVideo = (trackId: string): boolean =>
    child.clips.some((clip) => clip.trackId === trackId && project.assets.find((asset) => asset.id === clip.assetId)?.kind === 'video')
  let best: Scene3dNode | null = null
  let bestOrder = -1
  for (const node of graph.nodes) {
    const trackId = node.type === 'input' ? inputTrackOf(node) : null
    if (!trackId || !hasVideo(trackId)) continue
    const at = order.get(trackId) ?? -1
    if (at > bestOrder) {
      best = node
      bestOrder = at
    }
  }
  return best
}

/** 一键接好（见 scene3dGraph 的 wireCameraTrack），一步撤销；返回给用户看的一句话 */
export function autoWireCameraTrack(timelineId: string, nodeId: string): { ok: boolean; message: string } {
  const project = useEditor.getState().project
  const graph = scene3dTimeline(project, timelineId)?.scene3d
  if (!graph) return { ok: false, message: '找不到这个 3D合成' }
  const footage = footageCandidate(project, timelineId, nodeId)
  if (!footage) return { ok: false, message: '内部时间线里没有视频层：先从左边素材库把要跟踪的视频放进来' }
  const wired = wireCameraTrack(graph, nodeId, footage.id)
  if ('error' in wired) return { ok: false, message: wired.error }
  if (!wired.changes.length) return { ok: true, message: '已经接好了' }
  editGraph(timelineId, '接好摄像机跟踪', () => wired.graph)
  return { ok: true, message: `接好了：${wired.changes.join('；')}` }
}

export function autoWireCameraTrackWithStatus(timelineId: string, nodeId: string): void {
  const result = autoWireCameraTrack(timelineId, nodeId)
  patchStatus(cameraTrackKey(timelineId, nodeId), { message: result.message, error: !result.ok })
}

export type FootageTarget = {
  clip: Clip
  asset: Asset
  /** 解码用的地址（原始文件：导出读的是原始文件，帧号要和它对上） */
  url: string
  /** 片段第一帧（子时间线局部帧号）和帧数 */
  start: number
  count: number
  /** 签名：片段 id、素材、起点、帧数、首中尾三帧的素材时间 —— 片段挪了 / 裁了 / 变速了就对不上 */
  sig: string
}

function sourceTimeAt(project: Project, child: Timeline, clip: Clip, frame: number): number {
  const hit = getLayersAtFrame(project, frame, child.id).find((layer) => layer.clip.id === clip.id)
  return hit ? hit.sourceTimeSec : Number.NaN
}

function sigOf(project: Project, child: Timeline, clip: Clip, start: number, count: number): string {
  const t = (frame: number): string => {
    const v = sourceTimeAt(project, child, clip, frame)
    return Number.isFinite(v) ? v.toFixed(3) : '-'
  }
  return [clip.id, clip.assetId, start, count, t(start), t(start + Math.floor(count / 2)), t(start + count - 1)].join('|')
}

/** 摄像机跟踪节点跟的是哪段视频（素材口往上找到素材输入，那一层上播放头处的视频片段，没有就取第一段） */
export function resolveFootage(project: Project, timelineId: string, nodeId: string, frame: number): FootageTarget | { error: string } {
  const child = scene3dTimeline(project, timelineId)
  const graph = child?.scene3d
  if (!child || !graph) return { error: '找不到这个 3D合成' }
  const input = footageInput(graph, nodeId)
  if ('error' in input) return input
  const trackId = inputTrackOf(input)
  if (!trackId) return { error: `素材输入「${nodeLabel(input)}」还没选画面层` }
  const clips = child.clips.filter((clip) => clip.trackId === trackId).sort((a, b) => a.startFrame - b.startFrame)
  const assetOf = (clip: Clip): Asset | undefined => project.assets.find((asset) => asset.id === clip.assetId)
  const isVideo = (clip: Clip): boolean => assetOf(clip)?.kind === 'video'
  const clip = clips.find((item) => isVideo(item) && frame >= item.startFrame && frame < clipEndFrame(item)) ?? clips.find(isVideo)
  if (!clip) {
    if (clips.some((item) => assetOf(item)?.kind === 'image')) return { error: '这一层是图片：画面本身不会动，用不着摄像机跟踪' }
    return { error: '这一层里没有视频（动效、字幕、复合片段跟踪不了）' }
  }
  const asset = assetOf(clip) as Asset
  const start = clip.startFrame
  const count = Math.max(1, clipEndFrame(clip) - start)
  return { clip, asset, url: window.desktop.toMediaUrl(asset.path), start, count, sig: sigOf(project, child, clip, start, count) }
}

/** 跟踪数据和现在的片段还对不对得上：对不上返回原因 */
export function cameraTrackStale(project: Project, timelineId: string, nodeId: string, data: CameraTrackSolve, frame: number): string | null {
  const target = resolveFootage(project, timelineId, nodeId, frame)
  if ('error' in target) return target.error
  if (target.asset.id !== data.assetId) return '素材口现在接的是另一段素材：重新跟踪'
  if (target.sig !== data.clipSig) return '这段素材在内部时间线里挪过位置 / 裁过 / 变过速：重新跟踪，摄像机才和画面对得上'
  return null
}

// ---------------------------------------------------------------- 跟踪

const MODE_LABEL: Record<string, string> = { full: '完整跟踪', rotation: '只转不移（原地摇）', static: '固定机位' }

export function cameraTrackModeLabel(mode: string): string {
  return MODE_LABEL[mode] ?? mode
}

function qualityOf(node: Scene3dNode): ColmapQuality {
  const value = strOf(node, 'quality', CAMERA_TRACK_DEFAULTS.quality)
  return value in COLMAP_QUALITY ? (value as ColmapQuality) : 'standard'
}

/** 内置跟踪器每帧跟多少个点（按精细度换算） */
const BUILTIN_FEATURES: Record<ColmapQuality, number> = { fast: 600, standard: 1000, fine: 1600 }

type Range = { lo: number; hi: number }

type Solved = { raw: CameraSolveRaw; engine: 'colmap' | 'builtin'; detail: Record<string, unknown>; k1?: number }

/**
 * 跟踪时遮住什么：人物（按人脸）、智能抠像的主体（遮罩文件路径；rotoOnly = 反过来只在主体上取点，跟踪这个物体）；
 * COLMAP 还有精确模式；变焦（每帧单独解焦距）两个跟踪器都认，内置的只在原地摇（只转不移）时解
 */
type TrackExtras = { people: boolean; roto: string[]; rotoOnly: boolean; accurate: boolean; zoom: boolean }

/**
 * 工程里给这段素材做过的智能抠像（「自定义抠像 · 智能」跟踪过主体，SAM 2.1）：遮罩文件路径。
 * 和引擎一样只认没过期的（提示改过、还没重新跟踪的不算），素材时间和跟踪范围有重叠的才要
 */
export function rotoMasksFor(project: Project, assetId: string, lo: number, hi: number): string[] {
  const out = new Set<string>()
  for (const timeline of project.timelines) {
    for (const clip of timeline.clips) {
      if (clip.effect?.id !== 'fx-brush-matte') continue
      const params = (clip.effect.params ?? {}) as Record<string, unknown>
      const ref = parseRotoRef(params.roto)
      if (!ref || ref.a !== assetId) continue
      if (ref.k !== maskKeyOf(params.smartMask)) continue
      if (ref.t1 < lo - 0.05 || ref.t0 > hi + 0.05) continue
      out.add(ref.f)
    }
  }
  return [...out]
}

/** COLMAP：抽帧、特征、匹配、重建、针孔精修都在主进程；这里只要素材帧率（和预览取帧同一个口径）和帧范围 */
async function solveWithColmap(
  key: string,
  target: FootageTarget,
  range: Range,
  quality: ColmapQuality,
  focal35: number | null,
  extras: TrackExtras
): Promise<Solved | { failed: string; missingEngine?: boolean } | { cancelled: true }> {
  // 帧率从真实时间戳推（@kb/frame-source，和预览取帧同一个函数）：帧号 = round(素材时间 × fps) 是跟踪数据的唯一坐标
  let fps = target.asset.nativeFps ?? 30
  let frameCount: number | null = null
  try {
    const handle = await MediaHandle.open(target.url)
    if (handle) {
      fps = handle.facts.fps
      frameCount = handle.facts.frameCount
      handle.dispose()
    }
  } catch (error) {
    previewLog.warn('scene3d', '探素材帧率失败，按素材信息里的帧率算', { message: error instanceof Error ? error.message : String(error) })
  }
  const first = Math.max(0, Math.round(range.lo * fps))
  let last = Math.max(first, Math.round(range.hi * fps))
  if (frameCount) last = Math.min(last, Math.max(first, frameCount - 1))
  const jobId = `camtrack-${Date.now().toString(36)}`
  const stop = window.desktop.onColmapTrackProgress((p) => {
    if (p.jobId === jobId) patchStatus(key, { progress: p.progress, stage: p.message })
  })
  cancels.set(key, () => {
    void window.desktop.colmapCancel(jobId)
  })
  try {
    const res = await window.desktop.colmapTrack({
      jobId,
      path: target.asset.path,
      fps,
      first,
      last,
      quality,
      focal35: extras.zoom ? null : focal35,
      masks: { people: extras.people, roto: extras.roto, rotoOnly: extras.rotoOnly },
      accurate: extras.accurate,
      zoom: extras.zoom
    })
    if (res.ok) {
      const s = res.solve
      const f35 = (s.focalPx / Math.hypot(s.width, s.height)) * 43.267
      // 镜头几乎不转（纯推拉 / 平移）时焦距和场景深度分不开，自动估出来的焦距只能当个大概（重投影误差照样小，贴的东西照样跟得住）
      let turned = 0
      const q0 = [s.cams[0], s.cams[1], s.cams[2], s.cams[3]] as number[]
      for (let k = 1; k < s.count; k += 1) {
        const o = k * 7
        const d = Math.abs((q0[0] as number) * (s.cams[o] as number) + (q0[1] as number) * (s.cams[o + 1] as number) + (q0[2] as number) * (s.cams[o + 2] as number) + (q0[3] as number) * (s.cams[o + 3] as number))
        if (Number.isFinite(d)) turned = Math.max(turned, (2 * Math.acos(Math.min(1, d)) * 180) / Math.PI)
      }
      // 变焦时一样：转得少，每帧变了多少倍是准的，绝对焦距定不住（同一段绕拍几次跑出来 25～38 mm、102～155 mm 都有）
      const focalNote =
        focal35 === null && turned < 6
          ? s.focalsPx
            ? `；镜头前后最多只转了 ${turned.toFixed(1)}°，绝对焦距估不准（每帧变了多少倍是准的）`
            : `；镜头前后最多只转了 ${turned.toFixed(1)}°，焦距估不准（这次估成 ${f35.toFixed(0)} mm），知道焦距就在「镜头焦距」里填上再跟踪一次`
          : ''
      return {
        raw: { ...s, message: `${s.message}；等效焦距${s.focalsPx ? '（中位数）' : ''} ${f35.toFixed(1)} mm${focalNote}` },
        engine: 'colmap',
        k1: res.stats.k1,
        detail: {
          重建: res.stats.mapper,
          解出: res.stats.registered,
          点: res.stats.points,
          精修前焦距px: Number(res.stats.focalBefore.toFixed(1)),
          k1: Number(res.stats.k1.toFixed(4)),
          遮罩: res.stats.masks ? { 帧: res.stats.masks.frames, 人物: res.stats.masks.people, 抠像: res.stats.masks.roto } : undefined,
          精确: res.stats.accurate,
          毫秒: res.stats.ms
        }
      }
    }
    if (res.cancelled) return { cancelled: true }
    return { failed: res.message, missingEngine: res.missingEngine }
  } finally {
    stop()
  }
}

/**
 * COLMAP 变焦（每帧一个相机）的结果靠不靠谱：焦距跳到长边的十几倍（等效几百毫米以上）、或者最长是最短的六倍以上 ——
 * 多半是推近和变焦搅在一起解坏了，当它没解出来（退到内置跟踪器）。返回原因，靠谱返回 null
 */
function zoomImplausible(raw: CameraSolveRaw): string | null {
  const focals = raw.focalsPx ? Array.from(raw.focalsPx).filter((v) => Number.isFinite(v) && v > 0) : []
  if (!focals.length) return null
  let lo = Infinity
  let hi = 0
  for (const v of focals) {
    lo = Math.min(lo, v)
    hi = Math.max(hi, v)
  }
  const long = Math.max(raw.width, raw.height)
  return hi > long * 12 || hi / lo > 6 ? `每帧焦距跳到 ${lo.toFixed(0)}–${hi.toFixed(0)} 像素` : null
}

/**
 * 内置跟踪器（OpenCV Worker）：避开人物在 Worker 里逐帧认人脸；智能抠像的遮罩文件读进来交给 Worker 按帧时间取。
 * rotationOnly：只试只转不移（核对 COLMAP 的变焦结果），对不上 Worker 就报失败；fromColmap：是 COLMAP 没解出来退过来的
 */
async function solveWithBuiltin(
  key: string,
  target: FootageTarget,
  range: Range,
  quality: ColmapQuality,
  focal35: number | null,
  extras: TrackExtras,
  opts: { rotationOnly?: boolean; fromColmap?: boolean } = {}
): Promise<Solved> {
  const rotationOnly = Boolean(opts.rotationOnly)
  patchStatus(key, { stage: '正在加载 OpenCV…' })
  const roto: ArrayBuffer[] = []
  for (const path of extras.roto) {
    try {
      const res = await fetch(window.desktop.toMediaUrl(path))
      if (res.ok) roto.push(await res.arrayBuffer())
      else previewLog.warn('scene3d', '智能抠像遮罩读不了，这次不遮', { path, status: res.status })
    } catch (error) {
      previewLog.warn('scene3d', '智能抠像遮罩读不了，这次不遮', { path, message: error instanceof Error ? error.message : String(error) })
    }
  }
  const job = cvCameraSolve(
    target.url,
    {
      startTime: range.lo,
      endTime: range.hi,
      maxSide: 960,
      maxFeatures: BUILTIN_FEATURES[quality],
      focal35: extras.zoom ? null : focal35,
      zoom: extras.zoom,
      rotationOnly,
      excludePeople: extras.people,
      roto,
      rotoOnly: extras.rotoOnly
    },
    (progress) => patchStatus(key, { progress: progress.total ? progress.done / progress.total : 0, stage: progress.stage ?? '' })
  )
  cancels.set(key, job.cancel)
  const raw = await job.promise
  // 只转 / 固定机位的说明自己就带着模式（「镜头只转不移…」），完整跟踪的没带
  const text = raw.mode === 'full' ? `${cameraTrackModeLabel(raw.mode)}：${raw.message}` : raw.message
  // 遮住了什么（和 COLMAP 的说明同一个说法）；要遮抠像主体却一帧都没对上时说一声
  const masked = raw.masked
  const parts: string[] = []
  if (masked?.people) parts.push(`画面里的人（${masked.people} 帧）`)
  if (masked?.roto && !extras.rotoOnly) parts.push(`抠像主体（${masked.roto} 帧）`)
  const maskNote =
    (extras.rotoOnly && masked?.roto ? `；只在抠像主体上取点（${masked.roto} 帧有主体）` : '') +
    (parts.length ? `；跟踪时避开了${parts.join('和')}` : '') +
    (extras.roto.length && !masked?.roto ? `；${masked?.rotoFiles ? '抠像遮罩没对上这段' : '抠像遮罩文件读不了'}，${extras.rotoOnly ? '没能只跟抠像主体' : '没有避开抠像主体'}` : '') +
    // 变焦：只转不移的结果自己带着每帧焦距（说明里有）；镜头在移动时内置跟踪器只解整段一个焦距（变焦会算成推拉）
    (extras.zoom && raw.mode === 'full'
      ? `；镜头在移动：内置跟踪器只在原地摇的镜头上解变焦，这次按整段一个焦距解的（变焦会算成推拉${opts.fromColmap ? '' : '；又移动又变焦的镜头换 COLMAP 跟踪器'}）`
      : '')
  return {
    raw: { ...raw, message: text + maskNote },
    engine: 'builtin',
    detail: { 轨迹: raw.tracks, 跟踪ms: raw.ms.track, 求解ms: raw.ms.solve, 遮罩: masked }
  }
}

/**
 * 开始跟踪：整段片段都跟（片段在子时间线里的每一帧都要有摄像机）。
 * size = 3D合成画面尺寸（焦距、位置都按它换算）。
 */
export async function startCameraTrack(timelineId: string, nodeId: string, frame: number, size: { width: number; height: number }): Promise<void> {
  const key = cameraTrackKey(timelineId, nodeId)
  if (cameraTrackStatus(key).busy) return
  const project = useEditor.getState().project
  const child = scene3dTimeline(project, timelineId)
  const node = child?.scene3d?.nodes.find((item) => item.id === nodeId)
  if (!child || !node) return
  const target = resolveFootage(project, timelineId, nodeId, frame)
  if ('error' in target) {
    patchStatus(key, { error: true, message: target.error })
    return
  }
  // 片段每一帧取的素材时间（变速、倒放时不是线性的，逐帧取，和预览取帧同一个口径）
  const sourceTimes: number[] = []
  let lo = Infinity
  let hi = -Infinity
  for (let f = target.start; f < target.start + target.count; f += 1) {
    const t = sourceTimeAt(project, child, target.clip, f)
    sourceTimes.push(t)
    if (Number.isFinite(t)) {
      lo = Math.min(lo, t)
      hi = Math.max(hi, t)
    }
  }
  if (!Number.isFinite(lo)) {
    patchStatus(key, { error: true, message: '取不到这段素材的时间（片段被静音 / 隐藏了？）' })
    return
  }
  const focal35 = strOf(node, 'focalMode', CAMERA_TRACK_DEFAULTS.focalMode) === 'known' ? numAt(node, 'focal35', 0, CAMERA_TRACK_DEFAULTS.focal35) : null
  const quality = qualityOf(node)
  const solver = strOf(node, 'solver', CAMERA_TRACK_DEFAULTS.solver) === 'builtin' ? 'builtin' : 'colmap'
  const range = { lo, hi }
  const rotoOn = boolOf(node, 'rotoMask', CAMERA_TRACK_DEFAULTS.rotoMask)
  const extras: TrackExtras = {
    people: boolOf(node, 'excludePeople', CAMERA_TRACK_DEFAULTS.excludePeople),
    roto: rotoOn ? rotoMasksFor(project, target.asset.id, lo, hi) : [],
    rotoOnly: rotoOn && strOf(node, 'rotoMode', CAMERA_TRACK_DEFAULTS.rotoMode) === 'only',
    accurate: boolOf(node, 'accurate', CAMERA_TRACK_DEFAULTS.accurate),
    // 变焦：COLMAP 每帧单独一个相机；内置跟踪器（选它、或 COLMAP 没解出来退到它）只在原地摇时每帧解焦距
    zoom: boolOf(node, 'zoom', CAMERA_TRACK_DEFAULTS.zoom)
  }
  if (extras.rotoOnly && !extras.roto.length) {
    patchStatus(key, {
      error: true,
      message: '「抠像主体」选的是「只跟它」，但这段素材还没有智能抠像：先在内部时间线里给它加「自定义抠像 · 智能」、跟踪主体，再来跟踪'
    })
    return
  }
  patchStatus(key, { busy: true, progress: 0, stage: '准备中…', message: null, error: false })
  const began = Date.now()
  let fallbackNote = ''
  try {
    let solved: Solved | null = null
    if (solver === 'colmap') {
      let ready = useColmapEngine.getState().installed ?? (await refreshColmapEngine())
      if (!ready) {
        let aborted = false
        cancels.set(key, () => {
          aborted = true
        })
        const kind = colmapEngineKind()
        patchStatus(key, {
          stage: `正在下载 COLMAP ${kind === 'gpu' ? 'N 卡加速版（连 cuDNN / CUDA 运行库' : '引擎（'}约 ${colmapEngineMb(kind)} MB，只下这一次）…`
        })
        ready = await downloadColmapEngine((fraction, text) => patchStatus(key, { progress: fraction, stage: text }))
        if (aborted) {
          patchStatus(key, { busy: false, progress: 0, stage: '', error: false, message: '已取消跟踪（COLMAP 引擎在后台接着下载）' })
          return
        }
        if (!ready) {
          const why = useColmapEngine.getState().message
          patchStatus(key, {
            busy: false,
            progress: 0,
            stage: '',
            error: true,
            message: `COLMAP 引擎没下载好：${why}。再点一次会接着下；也可以把「跟踪器」换成内置（只适合摇镜头 / 固定机位）`
          })
          return
        }
        patchStatus(key, { progress: 0, stage: 'COLMAP 已装好，开始跟踪…' })
      }
      const got = await solveWithColmap(key, target, range, quality, focal35, extras)
      if ('cancelled' in got) throw new CvCancelled()
      const shaky = 'raw' in got && extras.zoom ? zoomImplausible(got.raw) : null
      if ('raw' in got && shaky) {
        // 变焦解坏了（焦距跳到离谱的值）：当 COLMAP 没解出来，退到内置跟踪器（它先试只转不移 + 变焦）
        previewLog.warn('scene3d', 'COLMAP 的变焦没解稳，改用内置跟踪器', { 原因: shaky })
        fallbackNote = `COLMAP 的变焦没解稳（${shaky}，推近和变焦搅在一起了），改用了内置跟踪器。`
        patchStatus(key, { progress: 0, stage: 'COLMAP 的变焦没解稳，改用内置跟踪器…' })
      } else if ('raw' in got) {
        solved = got
        // 变焦：画面整体放大用「往前推、场景是一面墙」也解释得通（误差一样小、摄像机路径全错 —— 每帧焦距各解各的时候
        // COLMAP 常这样解机位不动的变焦镜头）。拿内置跟踪器核一下：只转不移 + 每帧焦距就对得上（机位没动、或者只在原地摇），用它的
        if (extras.zoom) {
          patchStatus(key, { progress: 0, stage: '核对变焦：是不是机位没动、只在变焦…' })
          const probe = await solveWithBuiltin(key, target, range, quality, null, extras, { rotationOnly: true, fromColmap: true }).catch((error: unknown) => {
            if (error instanceof CvCancelled) throw error
            previewLog.info('scene3d', '核对变焦：只转不移对不上（镜头真的在移动），用 COLMAP 的', {
              message: error instanceof Error ? error.message : String(error)
            })
            return null
          })
          if (probe) {
            previewLog.info('scene3d', 'COLMAP 的变焦结果像是把变焦解成了往前推，内置跟踪器只转不移 + 变焦对得上，改用它的', { 模式: probe.raw.mode })
            solved = probe
            fallbackNote =
              'COLMAP 把画面整体放大解成了往前推（推近和变焦分不太开）；内置跟踪器核对下来只转不移 + 变焦就对得上（机位没动，或者只在原地摇），改用了内置跟踪器。'
          }
        }
      } else {
        if (got.missingEngine) void refreshColmapEngine()
        // 三脚架摇镜头、视差太小时 COLMAP 解不出来：退到内置跟踪器（它能解只转不移 / 固定机位）
        previewLog.warn('scene3d', 'COLMAP 跟踪失败，改用内置跟踪器', { message: got.failed })
        fallbackNote = `COLMAP 没解出来（${got.failed}），改用了内置跟踪器。`
        patchStatus(key, { progress: 0, stage: 'COLMAP 没解出来，改用内置跟踪器…' })
      }
    }
    solved ??= await solveWithBuiltin(key, target, range, quality, focal35, extras, { fromColmap: solver === 'colmap' })
    const { raw } = solved
    const baked = bakeCameraSolve(raw, {
      compWidth: size.width,
      compHeight: size.height,
      start: target.start,
      sourceTimes,
      assetId: target.asset.id,
      clipSig: target.sig,
      fps: project.fps,
      ...(solved.k1 !== undefined ? { k1: solved.k1 } : {})
    })
    // 换了跟踪数据，「设为地面」的对齐、手动加的点就对不上了（坐标系跟着数据走）：一起清掉
    editGraph(timelineId, '摄像机跟踪', (graph) => clearTrackDerived(setParam(graph, nodeId, 'solve', encodeCameraTrack(baked)), nodeId))
    const secs = ((Date.now() - began) / 1000).toFixed(1)
    patchStatus(key, {
      busy: false,
      progress: 1,
      stage: '',
      error: false,
      message: `${fallbackNote}${solved.engine === 'colmap' ? '' : '内置跟踪器 · '}${raw.message}（总用时 ${secs} 秒）`
    })
    previewLog.info('scene3d', '摄像机跟踪完成', {
      跟踪器: solved.engine,
      模式: raw.mode,
      帧数: raw.count,
      点: baked.points.length / 3,
      误差: Number(raw.rmsPx.toFixed(3)),
      焦距mm: Number(baked.focalMm.toFixed(2)),
      ...solved.detail
    })
  } catch (error) {
    const cancelled = error instanceof CvCancelled
    patchStatus(key, {
      busy: false,
      progress: 0,
      stage: '',
      error: !cancelled,
      message: cancelled ? '已取消跟踪' : `${fallbackNote}跟踪失败：${error instanceof Error ? error.message : String(error)}`
    })
    if (!cancelled) previewLog.warn('scene3d', '摄像机跟踪失败', { message: error instanceof Error ? error.message : String(error) })
  } finally {
    cancels.delete(key)
  }
}

export function cancelCameraTrack(timelineId: string, nodeId: string): void {
  cancels.get(cameraTrackKey(timelineId, nodeId))?.()
}

/** 跟着跟踪数据走的东西（「设为地面」的对齐、手动三角化的点）：换了 / 清了跟踪数据就一起清掉 */
function clearTrackDerived(graph: Scene3d, nodeId: string): Scene3d {
  return setParam(setParam(graph, nodeId, 'align', undefined), nodeId, 'userPoints', undefined)
}

export function clearCameraTrack(timelineId: string, nodeId: string): void {
  editGraph(timelineId, '清除摄像机跟踪', (graph) => clearTrackDerived(setParam(graph, nodeId, 'solve', undefined), nodeId))
  patchStatus(cameraTrackKey(timelineId, nodeId), { message: '已清除跟踪数据', error: false })
}

/**
 * 节点里存的跟踪数据，按节点参数处理过（平滑摄像机、清理点云、接上手动加的点；没有 / 坏了返回 null）。
 * 视口的点云和右键取点、属性面板、渲染用的是同一份（preview-engine 的 cameraTrackDataOf）
 */
export function cameraTrackOf(node: Scene3dNode | undefined): CameraTrackSolve | null {
  return node ? cameraTrackDataOf(node) : null
}

/** 节点里存的「设为地面」对齐（没有返回 null） */
export function cameraTrackAlignOf(node: Scene3dNode | undefined): TrackAlign | null {
  return node ? decodeTrackAlign(strOf(node, 'align', '')) : null
}

// ---------------------------------------------------------------- 点云上右键：放平面 / 设为地面 / 对焦

type PickCtx = { node: Scene3dNode; graph: Scene3d; data: CameraTrackSolve; align: TrackAlign | null; point: V3 }

function pickCtx(timelineId: string, nodeId: string, index: number): PickCtx | { error: string } {
  const graph = scene3dTimeline(useEditor.getState().project, timelineId)?.scene3d
  const node = graph?.nodes.find((item) => item.id === nodeId)
  const data = cameraTrackOf(node)
  if (!graph || !node || !data) return { error: '这个摄像机跟踪还没有跟踪数据' }
  if (index < 0 || index * 3 + 2 >= data.points.length) return { error: '点不在了（跟踪数据换过）' }
  const point: V3 = [data.points[index * 3] as number, data.points[index * 3 + 1] as number, data.points[index * 3 + 2] as number]
  return { node, graph, data, align: cameraTrackAlignOf(node), point }
}

/** 这一帧摄像机（对齐之后）的中心、朝前、朝上（画面宽为单位） */
function cameraAxes(ctx: PickCtx, frame: number): { center: V3; forward: V3; up: V3 } {
  const pose = trackedPoseAt(ctx.data, frame, ctx.align)
  const M = pose.M
  return {
    center: pose.center,
    forward: [-(M[2] as number), -(M[5] as number), -(M[8] as number)],
    up: [M[1] as number, M[4] as number, M[7] as number]
  }
}

/** 对齐的旋转作用在一个方向上 */
function rotate(R: number[], v: V3): V3 {
  return [
    (R[0] as number) * v[0] + (R[1] as number) * v[1] + (R[2] as number) * v[2],
    (R[3] as number) * v[0] + (R[4] as number) * v[1] + (R[5] as number) * v[2],
    (R[6] as number) * v[0] + (R[7] as number) * v[1] + (R[8] as number) * v[2]
  ]
}

const roundTo = (v: number, d: number): number => {
  const s = 10 ** d
  return Math.round(v * s) / s
}

/**
 * 在这里放平面：一张纯色卡片 + 平面，摆在点中的那一点上。周围的点成面（路面、墙面）就贴着那片面放，
 * 不成面就正对这一帧的摄像机；大小按这一帧离摄像机的距离定（屏幕上大约占画面短边的三成）。
 */
export function placePlaneAtTrackPoint(timelineId: string, nodeId: string, index: number, frame: number, size: { width: number; height: number }): { ok: boolean; message: string } {
  const ctx = pickCtx(timelineId, nodeId, index)
  if ('error' in ctx) return { ok: false, message: ctx.error }
  const fit = fitLocalPlane(ctx.data.points, index)
  const R = trackAlignMatrix(ctx.align)
  const cam = cameraAxes(ctx, frame)
  const at = alignPoint(ctx.align, fit ? fit.point : ctx.point)
  const toCamera = unit([cam.center[0] - at[0], cam.center[1] - at[1], cam.center[2] - at[2]])
  let normal: V3 = fit ? unit(rotate(R, fit.normal)) : toCamera
  if (dot(normal, toCamera) < 0) normal = [-normal[0], -normal[1], -normal[2]]
  // 「上」：设过地面就是 +Y；没设过用参考帧摄像机的上方（跟踪数据里参考帧摄像机就是默认摄像机，上方 = +Y）
  const basis = cardBasis(normal, toCamera, [0, 1, 0])
  const rotation = rotationToEulerYXZ(basis)
  // 大小：沿视线的距离 × 画面短边的三成 ÷ 焦距（像素）
  const depth = Math.max(1e-6, dot([at[0] - cam.center[0], at[1] - cam.center[1], at[2] - cam.center[2]], cam.forward))
  const focalPx = (trackFocalAt(ctx.data, frame) / 36) * size.width
  const sidePx = Math.round(Math.min(8192, Math.max(16, (0.3 * Math.min(size.width, size.height) * depth * size.width) / focalPx)))
  const W = size.width
  const graph = ctx.graph
  const sources = graph.nodes.filter((node) => node.type === 'input' || node.type === 'text' || node.type === 'solid')
  const x = sources.length ? Math.min(...sources.map((node) => node.x ?? 0)) : 0
  const y = sources.length ? Math.max(...sources.map((node) => node.y ?? 0)) + 80 : 0
  const count = graph.nodes.filter((node) => node.type === 'plane').length + 1
  // 反转运动（跟踪物体）：点云在物体上，卡片要跟着物体走 —— 放进「跟着跟踪的物体动」的变换3D（没有就新建一个接进场景）。
  // 卡片的位置、朝向照样按跟踪数据坐标算：组的变换就是物体的运动，组里的坐标就是物体坐标
  const inverted = boolOf(ctx.node, 'invert', CAMERA_TRACK_DEFAULTS.invert)
  // 已经有的组自己挪过 / 转过的话，组里的坐标不再是物体坐标：另建一个
  const existingGroup = inverted ? followTrackGroupOf(graph, true) : undefined
  let planeId = ''
  editGraph(timelineId, '在跟踪点上放平面', (g) => {
    const solid = addNode(g, 'solid', x, y, { name: `卡片 ${count}`, params: { colorA: '#4c9bff', width: sidePx, height: sidePx } })
    const plane = addNode(solid.graph, 'plane', x + 180, y, {
      name: `跟踪平面 ${count}`,
      params: {
        positionX: roundTo(at[0] * W, 1),
        positionY: roundTo(at[1] * W, 1),
        positionZ: roundTo(at[2] * W, 1),
        rotationX: roundTo(rotation[0], 2),
        rotationY: roundTo(rotation[1], 2),
        rotationZ: roundTo(rotation[2], 2),
        opacity: 85
      }
    })
    planeId = plane.id
    const wired = connect(plane.graph, [solid.id, 'image'], [plane.id, 'image'])
    if (!inverted) return attachToScene(wired, plane.id)
    if (existingGroup) return insertAtTop(wired, existingGroup.id, [plane.id, 'scene'])
    const group = addNode(wired, 'transform3d', x + 360, y, { name: '跟着物体', params: { followTrack: true } })
    return attachToScene(insertAtTop(group.graph, group.id, [plane.id, 'scene']), group.id)
  })
  if (planeId) selectNode(planeId)
  const where = inverted ? `（反转运动：放进了${existingGroup ? `「${nodeLabel(existingGroup)}」` : '新加的变换3D「跟着物体」'}，跟着物体走）` : ''
  return {
    ok: true,
    message: fit
      ? `放好了「跟踪平面 ${count}」${where}：贴着点中的那片表面（周围 ${fit.total} 个点里 ${fit.inliers} 个在面上）；换成自己的图：把图接到它的「图像」口`
      : `放好了「跟踪平面 ${count}」${where}：点中的地方周围不成面，卡片正对着这一帧的摄像机`
  }
}

/**
 * 设为地面：点中那一点周围的面当地面 —— 整个跟踪（摄像机、点云、路线）转一下，让这片面变成 y=0、法线朝上，
 * 参考帧摄像机还是往前（−Z）看，点中的那一点放到原点。存在节点参数 align 里，一步撤销。
 */
export function setGroundAtTrackPoint(timelineId: string, nodeId: string, index: number): { ok: boolean; message: string } {
  const ctx = pickCtx(timelineId, nodeId, index)
  if ('error' in ctx) return { ok: false, message: ctx.error }
  // 地面用大一点的一片（最近的 160 个点）：片越大法线越稳，RANSAC 把边上的树、车挑出去
  const fit = fitLocalPlane(ctx.data.points, index, 160) ?? fitLocalPlane(ctx.data.points, index, 64)
  if (!fit) return { ok: false, message: '点中的地方周围的点不成面（是树、杆子这种）：点在路面、地板、桌面这种平的地方上' }
  // 法线翻到摄像机那一侧（摄像机在地面上方）：问离这一点最近的那些帧的摄像机
  const normal = orientGroundNormal(fit.point, fit.normal, ctx.data.cams, 7, 4)
  // 参考帧摄像机（跟踪数据的第一帧）往前看的方向
  const M0 = trackedPoseAt(ctx.data, ctx.data.start, null).M
  const forward: V3 = [-(M0[2] as number), -(M0[5] as number), -(M0[8] as number)]
  const { R, t } = groundAlign(fit.point, normal, forward)
  const align = trackAlignFrom(R, t)
  editGraph(timelineId, '设为地面', (g) => setParam(g, nodeId, 'align', encodeTrackAlign(align)))
  const tilt = (Math.acos(Math.min(1, Math.abs(normal[1]))) * 180) / Math.PI
  // 参考帧摄像机基本是正着拍的：选中的面和画面的水平方向差得太多，多半点到了墙、树、坡上
  const steep = tilt > 35 ? `那片面和画面的水平方向差了 ${tilt.toFixed(0)}°，不太像地面（墙、树、斜坡？），不对就 Ctrl+Z 撤销，再右键路面 / 地板上的点。` : ''
  return {
    ok: true,
    message:
      `地面设好了：那片面现在是 z=0（原来斜 ${tilt.toFixed(1)}°），点中的那一点在原点。${steep}` +
      '之前摆的平面要重新摆；在节点属性里点「取消地面对齐」能回到原来的坐标'
  }
}

/** 对焦到这里：打开景深，对焦距离 = 这一帧摄像机沿视线到这一点的距离（打了关键帧的在当前帧记一个） */
export function focusAtTrackPoint(timelineId: string, nodeId: string, index: number, frame: number, size: { width: number; height: number }): { ok: boolean; message: string } {
  const ctx = pickCtx(timelineId, nodeId, index)
  if ('error' in ctx) return { ok: false, message: ctx.error }
  const cam = cameraAxes(ctx, frame)
  const at = alignPoint(ctx.align, ctx.point)
  const depth = dot([at[0] - cam.center[0], at[1] - cam.center[1], at[2] - cam.center[2]], cam.forward) * size.width
  if (!(depth > 1)) return { ok: false, message: '这个点在这一帧摄像机的背后，对不了焦' }
  // 对焦距离打了关键帧的在这一帧记一个，没打的直接改（不自动开关键帧）
  editGraph(timelineId, '对焦到跟踪点', (g) => writeNumber(setParam(g, nodeId, 'dof', true), nodeId, 'focusDistance', roundTo(depth, 1), frame, false))
  return { ok: true, message: `景深已打开，对焦距离 ${depth.toFixed(0)} mm（第 ${frame} 帧摄像机到那一点沿视线的距离）` }
}

/** 取消地面对齐 */
export function clearTrackGround(timelineId: string, nodeId: string): void {
  editGraph(timelineId, '取消地面对齐', (g) => setParam(g, nodeId, 'align', undefined))
}

// ---------------------------------------------------------------- 加一个点：两帧上各点一下同一个东西，三角化出一个三维点

/** 手动加的点最多几个（存在节点参数里，太多了撑大工程） */
export const MAX_USER_POINTS = 200

/** 加一个点（跟踪数据坐标），一步撤销 */
export function addTrackUserPoint(timelineId: string, nodeId: string, point: V3): { ok: boolean; message: string } {
  const graph = scene3dTimeline(useEditor.getState().project, timelineId)?.scene3d
  const node = graph?.nodes.find((item) => item.id === nodeId)
  if (!graph || !node || !cameraTrackOf(node)) return { ok: false, message: '这个摄像机跟踪还没有跟踪数据' }
  if (!point.every(Number.isFinite)) return { ok: false, message: '算出来的点不对（不是有限数）' }
  const list = decodeUserPoints(strOf(node, 'userPoints', ''))
  if (list.length / 3 >= MAX_USER_POINTS) {
    return { ok: false, message: `手动加的点最多 ${MAX_USER_POINTS} 个：先删掉几个（视口里右键橙色的点 →「删掉这个点」）` }
  }
  editGraph(timelineId, '加一个跟踪点', (g) => setParam(g, nodeId, 'userPoints', encodeUserPoints([...list, ...point])))
  return { ok: true, message: `加好了第 ${list.length / 3 + 1} 个手动点（橙色）` }
}

/** 删掉一个手动加的点（index 是处理过的数据里的序号），一步撤销 */
export function removeTrackUserPoint(timelineId: string, nodeId: string, index: number): { ok: boolean; message: string } {
  const graph = scene3dTimeline(useEditor.getState().project, timelineId)?.scene3d
  const node = graph?.nodes.find((item) => item.id === nodeId)
  const data = cameraTrackOf(node)
  if (!graph || !node || !data) return { ok: false, message: '这个摄像机跟踪还没有跟踪数据' }
  if (!isUserTrackPoint(data, index)) return { ok: false, message: '这个点是跟踪出来的，不是手动加的（想去掉飘着的点：打开「清理离群点」）' }
  const k = index - userPointFrom(data)
  const list = decodeUserPoints(strOf(node, 'userPoints', ''))
  if (k * 3 + 2 >= list.length) return { ok: false, message: '点不在了（跟踪数据换过）' }
  const next = [...list.slice(0, k * 3), ...list.slice(k * 3 + 3)]
  editGraph(timelineId, '删掉跟踪点', (g) => setParam(g, nodeId, 'userPoints', next.length ? encodeUserPoints(next) : undefined))
  return { ok: true, message: `删掉了这个手动点（还剩 ${next.length / 3} 个）` }
}

/** 删掉所有手动加的点，一步撤销 */
export function clearTrackUserPoints(timelineId: string, nodeId: string): void {
  editGraph(timelineId, '删掉手动加的点', (g) => setParam(g, nodeId, 'userPoints', undefined))
}
