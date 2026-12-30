/**
 * 跟踪 / 识别人脸 / 智能抠像在界面这一侧的流程：找作用目标、定参考帧和区域、交给 OpenCV Worker、
 * 把结果写回效果参数（一次写成一步撤销）。面板和预览编辑层都调这里，状态放在 useTrackJobs 里共享。
 */
import { useEffect } from 'react'
import { create } from 'zustand'
import { getLayersAtFrame } from '@kb/composition-graph'
import { clipEndFrame, type Asset, type Clip, type Project } from '@kb/project-schema'
import {
  decodeMask,
  defaultRegion,
  effectAssetById,
  encodeMask,
  encodeTrack,
  formatQuad,
  formatRotoRef,
  fxGeometryOf,
  mapQuad,
  mat3Invert,
  maskBounds,
  maskKeyOf,
  mergeEffectParams,
  numParam,
  parseQuad,
  quadValid,
  rectQuad,
  scaleQuad,
  strParam,
  trackMotionOf,
  boolParam,
  type MotionValues,
  type Quad
} from '@kb/preview-engine'
import { playheadOf, useEditor } from '../../store'
import { skipNextHistory } from '../history'
import { samPromptOf } from '../../../../shared/samModel'
import { CvCancelled, cvDetectFaces, cvGrabCut, cvTrack } from './cvClient'
import type { CvFace, CvTrackModel } from './cvProtocol'
import { refreshSamStatus, samReady, useSamModel } from './samClient'

export type TrackJobStatus = {
  busy: null | 'track' | 'faces' | 'smart'
  progress: { done: number; total: number; lost: number } | null
  message: string | null
  error: boolean
  /** 最近一次识别到的人脸（源画面归一化），预览编辑层里画出来让人点 */
  faces: CvFace[] | null
  /** 识别人脸那一帧的素材时间（脸框只在这一帧上对） */
  facesAt: number | null
}

const EMPTY: TrackJobStatus = { busy: null, progress: null, message: null, error: false, faces: null, facesAt: null }

type JobsState = {
  jobs: Record<string, TrackJobStatus>
  patch: (clipId: string, patch: Partial<TrackJobStatus>) => void
}

export const useTrackJobs = create<JobsState>((set) => ({
  jobs: {},
  patch: (clipId, patch) => set((state) => ({ jobs: { ...state.jobs, [clipId]: { ...EMPTY, ...state.jobs[clipId], ...patch } } }))
}))

export function trackStatusOf(clipId: string): TrackJobStatus {
  return useTrackJobs.getState().jobs[clipId] ?? EMPTY
}

function patchStatus(clipId: string, patch: Partial<TrackJobStatus>): void {
  useTrackJobs.getState().patch(clipId, patch)
}

const cancels = new Map<string, () => void>()

function findClip(project: Project, clipId: string): { clip: Clip; timelineId: string } | null {
  for (const timeline of project.timelines) {
    const clip = timeline.clips.find((item) => item.id === clipId)
    if (clip) return { clip, timelineId: timeline.id }
  }
  return null
}

/** 效果片段的参数（补齐默认值，和引擎拿到的一样） */
export function effectValuesOf(clip: Clip): MotionValues {
  const def = clip.effect ? effectAssetById(clip.effect.id) : undefined
  const stored = (clip.effect?.params ?? {}) as MotionValues
  return def ? mergeEffectParams(def, stored) : stored
}

export type TrackTarget = {
  effectClip: Clip
  epoch: number
  frame: number
  timelineId: string
  targetClip: Clip
  asset: Asset
  /** 解码用的地址（原始文件，不用代理：导出读的是原始文件，帧号要和它对上） */
  url: string
  /** 播放头这一帧，目标画面取的素材时间 */
  srcTime: number
  /** 效果条 ∩ 目标片段覆盖的素材时间范围 */
  startSec: number
  endSec: number
}

/**
 * 效果片段作用在哪段视频上、播放头这一帧对应素材的第几秒、要跟踪的素材时间范围。
 * 作用目标优先用引擎这一帧实际画的那个（fxGeometryOf），引擎还没画过就按「下面最近的一层视频」找。
 */
export function resolveTrackTarget(effectClipId: string, atFrame?: number): TrackTarget | { error: string } {
  const state = useEditor.getState()
  const project = state.project
  const found = findClip(project, effectClipId)
  if (!found) return { error: '找不到这个效果片段' }
  const { clip: effectClip, timelineId } = found
  const frame = atFrame ?? playheadOf(state, timelineId)
  if(project.timelines.find(t=>t.id===timelineId)?.tracks.find(t=>t.id===effectClip.trackId)?.locked) {
    return {error:'跟踪效果的轨道已锁定'}
  }
  const start = effectClip.startFrame
  const end = clipEndFrame(effectClip)
  if (frame < start || frame >= end) return { error: '先把播放头移到这个效果片段上（停在要框选的那一帧）' }
  const layers = getLayersAtFrame(project, frame, timelineId)
  const geometry = fxGeometryOf(effectClipId)
  let target = geometry?.targetClipId ? layers.find((layer) => layer.clip.id === geometry.targetClipId) : undefined
  if (!target) {
    const timeline = project.timelines.find((item) => item.id === timelineId)
    const order = new Map((timeline?.tracks ?? []).map((track, index) => [track.id, index]))
    const own = order.get(effectClip.trackId) ?? 0
    // 轨道数组里越靠后越在下面：找效果条所在轨及以下、离它最近的视频
    target = layers
      .filter((layer) => layer.clip.id !== effectClip.id && (layer.asset.kind === 'video' || layer.asset.kind === 'image') && (order.get(layer.clip.trackId) ?? 0) >= own)
      .sort((a, b) => (order.get(a.clip.trackId) ?? 0) - (order.get(b.clip.trackId) ?? 0))[0]
  }
  if (!target) return { error: '效果片段下面没有视频画面' }
  if (target.asset.kind === 'image') return { error: '下面是一张图片，画面本身不会动，用不着跟踪' }
  if (target.asset.kind !== 'video') return { error: '下面这层不是普通视频（复合片段 / 动效），暂时跟踪不了' }
  const targetClip = target.clip
  const asset = target.asset
  // 跟踪范围：效果条 ∩ 目标片段，逐帧取素材时间的最小 / 最大（变速、倒放时不是线性的）
  const from = Math.max(start, targetClip.startFrame)
  const to = Math.min(end, clipEndFrame(targetClip))
  let lo = Infinity
  let hi = -Infinity
  const sample = (f: number): void => {
    const hit = getLayersAtFrame(project, f, timelineId).find((layer) => layer.clip.id === targetClip.id)
    if (!hit) return
    lo = Math.min(lo, hit.sourceTimeSec)
    hi = Math.max(hi, hit.sourceTimeSec)
  }
  const step = Math.max(1, Math.floor((to - from) / 1500))
  for (let f = from; f < to; f += step) sample(f)
  sample(to - 1)
  if (!Number.isFinite(lo)) {
    lo = target.sourceTimeSec
    hi = target.sourceTimeSec
  }
  return {
    effectClip,
    epoch:state.projectEpoch,
    frame,
    timelineId,
    targetClip,
    asset,
    url: window.desktop.toMediaUrl(asset.path),
    srcTime: target.sourceTimeSec,
    startSec: lo,
    endSec: hi
  }
}

/**
 * 素材画面的显示宽高比：优先用引擎这一帧真正画出来的比例（旋转过的手机素材 width/height 是反的），
 * 引擎还没画过就按素材记录的宽高。
 */
// A solve can outlive a cut, a track lock or reopening another version of
// the same file. Compare the actual input at the original frame. Merely moving
// the playhead or editing an unrelated clip doesn't invalidate the result.
export function assertTrackInput(target: TrackTarget, allowNewMask = false): void {
  const state=useEditor.getState()
  const moved='计算期间目标片段或跟踪选区已改变，已放弃过期结果'
  if(state.projectEpoch!==target.epoch)throw Error(moved)
  const next=resolveTrackTarget(target.effectClip.id,target.frame)
  if('error' in next)throw Error(next.error)
  const same=(a:Clip,b:Clip)=>a.id===b.id && a.assetId===b.assetId && a.trackId===b.trackId &&
    a.startFrame===b.startFrame && a.inFrame===b.inFrame && a.outFrame===b.outFrame
  if(next.timelineId!==target.timelineId || next.asset.path!==target.asset.path ||
    !same(next.effectClip,target.effectClip) || !same(next.targetClip,target.targetClip) ||
    next.effectClip.effect?.id!==target.effectClip.effect?.id || next.srcTime!==target.srcTime ||
    next.startSec!==target.startSec || next.endSec!==target.endSec)throw Error(moved)
  const a=effectValuesOf(target.effectClip), b=effectValuesOf(next.effectClip)
  const keys=['tracker','mode','region','face','refTime','track','trackAsset','roto','strokes','bgStrokes',
    'brush','useBox','boxX','boxY','boxW','boxH','smartMask']
  const mask = allowNewMask ? smartMatteInputs(b) : null
  const prepared = mask && maskKeyOf(strParam(b, 'smartMask', '')) === mask.key
  for (const key of keys) {
    if (a[key] === b[key]) continue
    // Preparing a mask may freeze the previously unset reference frame.
    // No other changes to the selected region or source belong to this job.
    if (prepared && key === 'smartMask') continue
    if (prepared && key === 'refTime' && numParam(a, 'refTime', -1) < 0 &&
        mask.refTime === Number(target.srcTime.toFixed(4))) continue
    throw Error(moved)
  }
}

function sourceAspect(effectClipId: string, target: TrackTarget): number {
  const box = fxGeometryOf(effectClipId)?.map.box
  if (box && box.w > 1 && box.h > 1) return box.w / box.h
  const { width, height } = target.asset
  return width && height ? width / height : 16 / 9
}

/** 参考帧上选中的那张脸（参数 face 是 JSON {x,y,w,h}） */
function faceParam(values: MotionValues): { x: number; y: number; w: number; h: number } | null {
  const raw = strParam(values, 'face', '')
  if (!raw) return null
  try {
    const f = JSON.parse(raw) as { x?: number; y?: number; w?: number; h?: number }
    if ([f.x, f.y, f.w, f.h].every((v) => typeof v === 'number' && Number.isFinite(v)) && (f.w as number) > 0 && (f.h as number) > 0) {
      return { x: f.x as number, y: f.y as number, w: f.w as number, h: f.h as number }
    }
  } catch {
    // 坏了就当没选
  }
  return null
}

type Stroke = { points: Array<[number, number]> }

function parseStrokes(raw: string): Stroke[] {
  if (!raw) return []
  try {
    const list = JSON.parse(raw) as Stroke[]
    return Array.isArray(list) ? list.filter((s) => s && Array.isArray(s.points) && s.points.length >= 2) : []
  } catch {
    return []
  }
}

function boxOf(values: MotionValues): [number, number, number, number] | null {
  if (!boolParam(values, 'useBox', false)) return null
  const x = Math.min(1, Math.max(0, numParam(values, 'boxX', 0.2)))
  const y = Math.min(1, Math.max(0, numParam(values, 'boxY', 0.1)))
  return [x, y, Math.min(1, x + Math.max(0.02, numParam(values, 'boxW', 0.6))), Math.min(1, y + Math.max(0.02, numParam(values, 'boxH', 0.8)))]
}

/** 自定义抠像的主体外框（参考帧、源画面归一化）：智能遮罩 → 前景笔迹 → 框，拿第一个有的 */
export function matteBounds(values: MotionValues): { x0: number; y0: number; x1: number; y1: number } | null {
  if (strParam(values, 'mode', 'smart') === 'smart') {
    const mask = decodeMask(strParam(values, 'smartMask', ''))
    const b = mask ? maskBounds(mask) : null
    if (b) return b
  }
  const strokes = parseStrokes(strParam(values, 'strokes', '[]'))
  if (strokes.length) {
    const pad = numParam(values, 'brush', 0.03) * 2
    const xs = strokes.flatMap((s) => s.points.map((p) => p[0]))
    const ys = strokes.flatMap((s) => s.points.map((p) => p[1]))
    return { x0: Math.min(...xs) - pad, y0: Math.min(...ys) - pad, x1: Math.max(...xs) + pad, y1: Math.max(...ys) + pad }
  }
  const box = boxOf(values)
  return box ? { x0: box[0], y0: box[1], x1: box[2], y1: box[3] } : null
}

function clampQuad(q: Quad): Quad {
  return q.map((v) => Math.min(1.5, Math.max(-0.5, v))) as Quad
}

/**
 * 开始跟踪。
 * - 平面 / 人脸跟踪效果：区域 = 参数里框选的（没框就默认区域），参考帧 = 框选那一帧；
 *   `fromHere`：从播放头这一帧重新跟（区域换成这一帧上看到的样子）—— 跟丢之后在好的一帧上重来。
 * - 自定义抠像：区域 = 主体外框，参考帧 = 画遮罩那一帧；智能遮罩会一起送去，只在主体上挑特征点。
 */
export async function startTracking(effectClipId: string, opts: { fromHere?: boolean } = {}): Promise<void> {
  if (trackStatusOf(effectClipId).busy) return
  const target = resolveTrackTarget(effectClipId)
  if ('error' in target) {
    patchStatus(effectClipId, { error: true, message: target.error })
    return
  }
  const effectId = target.effectClip.effect?.id ?? ''
  const values = effectValuesOf(target.effectClip)
  const item = { id: effectId, params: values, srcTime: target.srcTime, targetAssetId: target.asset.id, face: target.targetClip.face }
  const matte = effectId === 'fx-brush-matte'
  // 自定义抠像 + 智能方式 + 装了 SAM：逐帧重新分割（不是把参考帧遮罩整块搬过去）
  if (matte && strParam(values, 'mode', 'smart') === 'smart' && samReady()) {
    await startSamTracking(effectClipId, target)
    return
  }
  let refTime = numParam(values, 'refTime', -1)
  let region: Quad | null
  let maskRaw: string | undefined
  if (matte) {
    const b = matteBounds(values)
    if (!b) {
      patchStatus(effectClipId, { error: true, message: '先在预览里框选或画出要抠的主体，再跟踪' })
      return
    }
    region = clampQuad(scaleQuad(rectQuad(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0), 1.06))
    if (strParam(values, 'mode', 'smart') === 'smart') maskRaw = strParam(values, 'smartMask', '') || undefined
    if (refTime < 0) refTime = target.srcTime
  } else {
    region = parseQuad(strParam(values, 'region', '')) ?? defaultRegion(item)
    if (opts.fromHere || refTime < 0) {
      const motion = trackMotionOf(item, values)
      if (motion.H) region = mapQuad(motion.H, region)
      refTime = target.srcTime
    }
  }
  if (!quadValid(region)) {
    patchStatus(effectClipId, { error: true, message: '区域不对（四个角折到一起了），重新框选一下' })
    return
  }
  const tracker = strParam(values, 'tracker', effectId === 'fx-face-track' ? 'face' : 'perspective')
  const kind = tracker === 'face' ? 'face' : 'plane'
  const model: CvTrackModel = kind === 'face' ? 'similarity' : (['perspective', 'affine', 'similarity', 'translation'].includes(tracker) ? tracker : 'perspective') as CvTrackModel
  patchStatus(effectClipId, { busy: 'track', progress: { done: 0, total: 0, lost: 0 }, message: '正在加载 OpenCV…', error: false })
  const job = cvTrack(
    target.url,
    {
      kind,
      model,
      refTime,
      startTime: target.startSec,
      endTime: target.endSec,
      region: [...region],
      face: faceParam(values),
      ...(maskRaw ? { maskRaw } : {})
    },
    (progress) => patchStatus(effectClipId, { progress, message: `跟踪中 ${progress.done} / ${progress.total} 帧${progress.lost ? `（${progress.lost} 帧没跟上）` : ''}` })
  )
  cancels.set(effectClipId, job.cancel)
  try {
    const result = await job.promise
    assertTrackInput(target)
    let lost = 0
    for (let i = 0; i < result.count; i += 1) lost += result.lost[i]
    useEditor.getState().setEffectParams(
      effectClipId,
      {
        track: encodeTrack({
          kind: result.kind,
          model: result.model,
          fps: result.fps,
          first: result.first,
          count: result.count,
          ref: result.ref,
          quads: result.quads,
          lost: result.lost
        }),
        trackAsset: target.asset.id,
        refTime: Number((result.ref / result.fps).toFixed(4)),
        region: formatQuad(region),
        ...(matte ? {roto:''} : {})
      },
      kind === 'face' ? '人脸跟踪' : '平面跟踪'
    )
    patchStatus(effectClipId, {
      busy: null,
      progress: null,
      error: false,
      message: `跟踪完成：${result.count} 帧${lost ? `，${lost} 帧没跟上（沿用相邻帧，橙色框）` : '，全程跟上'}`
    })
  } catch (error) {
    const cancelled = error instanceof CvCancelled
    patchStatus(effectClipId, {
      busy: null,
      progress: null,
      error: !cancelled,
      message: cancelled ? '已取消跟踪' : `跟踪失败：${error instanceof Error ? error.message : String(error)}`
    })
  } finally {
    cancels.delete(effectClipId)
  }
}

/**
 * 自定义抠像的智能跟踪（SAM 2.1 视频分割）：参考帧上的提示（框 / 前景点 / 背景点）往后、往前传播，
 * 每一帧都重新分割主体，逐帧遮罩写进工程缓存（.kbroto），参数 roto 记路径和提示签名。
 * 跑在主进程的推理线程里（显卡 DirectML，没有就 CPU），界面不卡，随时可取消。
 */
async function startSamTracking(effectClipId: string, target: TrackTarget): Promise<void> {
  let values = effectValuesOf(target.effectClip)
  let inputs = smartMatteInputs(values)
  if (!inputs) {
    patchStatus(effectClipId, { error: true, message: '先在预览里点一下主体（或框选 / 画前景笔），再跟踪' })
    return
  }
  // 逐帧遮罩靠「提示签名 = 参考帧智能遮罩的签名」判断有没有过期，所以先保证参考帧遮罩是按这组提示算的
  if (maskKeyOf(strParam(values, 'smartMask', '')) !== inputs.key) {
    await runSmartMatte(effectClipId)
    const fresh = findClip(useEditor.getState().project, effectClipId)
    if (!fresh || target.epoch!==useEditor.getState().projectEpoch) return
    if (trackStatusOf(effectClipId).error) return
    // Only the derived mask and an automatic reference time may have changed.
    try {
      assertTrackInput(target, true)
    } catch (error) {
      patchStatus(effectClipId, {error: true, message: error instanceof Error ? error.message : String(error)})
      return
    }
    target={...target,effectClip:fresh.clip}
    values = effectValuesOf(fresh.clip)
    inputs = smartMatteInputs(values)
    if (!inputs || maskKeyOf(strParam(values, 'smartMask', '')) !== inputs.key) {
      if (!trackStatusOf(effectClipId).error) patchStatus(effectClipId, { error: true, message: '参考帧上还没认出主体：在主体上点一下 / 画一笔前景，或者框得紧一点' })
      return
    }
  }
  const refTime = inputs.refTime >= 0 ? inputs.refTime : target.srcTime
  const aspect = sourceAspect(effectClipId, target)
  const long = Math.max(target.asset.width ?? 0, target.asset.height ?? 0)
  const jobId = `sam-${effectClipId}-${Date.now().toString(36)}`
  patchStatus(effectClipId, { busy: 'track', progress: { done: 0, total: 0, lost: 0 }, message: '正在准备智能跟踪…', error: false })
  const stop = window.desktop.onSamTrackProgress((p) => {
    if (p.jobId !== jobId) return
    patchStatus(effectClipId, { progress: { done: p.done, total: p.total, lost: p.lost }, message: p.message })
  })
  cancels.set(effectClipId, () => {
    void window.desktop.samCancel(jobId)
  })
  try {
    const res = await window.desktop.samTrack({
      jobId,
      path: target.asset.path,
      assetId: target.asset.id,
      key: inputs.key,
      refTime,
      startSec: target.startSec,
      endSec: target.endSec,
      fps: target.asset.nativeFps,
      aspect,
      prompt: samPromptOf(inputs.input, aspect),
      maskLong: long > 0 ? Math.min(1024, long) : 1024
    })
    if (!res.ok) {
      if (res.missingModel) void refreshSamStatus()
      patchStatus(effectClipId, {
        busy: null,
        progress: null,
        error: !res.cancelled,
        message: res.cancelled ? '已取消跟踪' : `智能跟踪失败：${res.message}`
      })
      return
    }
    assertTrackInput(target)
    useEditor.getState().setEffectParams(
      effectClipId,
      {
        roto: formatRotoRef({ v: 1, f: res.path, a: target.asset.id, k: inputs.key, n: res.count, t0: res.t0, t1: res.t1, lost: res.lost }),
        trackAsset: target.asset.id,
        // 逐帧遮罩不需要 OpenCV 的平面跟踪数据（两套同时在，面板上会显示两份统计）
        track: '',
        ...(inputs.refTime < 0 ? { refTime: Number(refTime.toFixed(4)) } : {})
      },
      '智能跟踪主体'
    )
    const secs = (res.ms / 1000).toFixed(1)
    patchStatus(effectClipId, {
      busy: null,
      progress: null,
      error: false,
      message: `跟踪完成：${res.count} 帧，用时 ${secs} 秒（${res.provider === 'dml' ? '显卡' : 'CPU'}）${res.lost ? `；${res.lost} 帧主体不在画面里（被挡住 / 出画），这几帧不抠出东西` : ''}`
    })
  } catch (error) {
    patchStatus(effectClipId, { busy: null, progress: null, error: true, message: `智能跟踪失败：${error instanceof Error ? error.message : String(error)}` })
  } finally {
    stop()
    cancels.delete(effectClipId)
  }
}

export function cancelTracking(effectClipId: string): void {
  cancels.get(effectClipId)?.()
}

/** 清掉跟踪数据（区域、参考帧上的遮罩留着） */
export function clearTracking(effectClipId: string): void {
  const before=useEditor.getState()
  const matte = findClip(before.project, effectClipId)?.clip.effect?.id === 'fx-brush-matte'
  before.setEffectParams(effectClipId, { track: '', trackAsset: '', ...(matte ? { roto: '' } : {}) }, '清除跟踪')
  if(useEditor.getState().project===before.project) {
    patchStatus(effectClipId, { message: useEditor.getState().status || '未能清除跟踪数据', error: true })
    return
  }
  patchStatus(effectClipId, { message: '已清除跟踪数据', error: false })
}

/** 播放头这一帧上的人脸（存进状态，预览编辑层画出来让人点选） */
export async function detectFacesHere(effectClipId: string): Promise<CvFace[] | null> {
  if (trackStatusOf(effectClipId).busy) return null
  const target = resolveTrackTarget(effectClipId)
  if ('error' in target) {
    patchStatus(effectClipId, { error: true, message: target.error })
    return null
  }
  patchStatus(effectClipId, { busy: 'faces', message: '正在识别人脸…', error: false, faces: null })
  try {
    const faces = await cvDetectFaces(target.url, target.srcTime)
    assertTrackInput(target)
    patchStatus(effectClipId, {
      busy: null,
      faces,
      facesAt: target.srcTime,
      error: faces.length === 0,
      message: faces.length ? `找到 ${faces.length} 张脸${faces.length > 1 ? '，在预览里点要跟的那张' : ''}` : '这一帧没找到人脸（换一帧脸更清楚的试试）'
    })
    return faces
  } catch (error) {
    patchStatus(effectClipId, { busy: null, error: true, message: `识别人脸失败：${error instanceof Error ? error.message : String(error)}` })
    return null
  }
}

/** 人脸框 → 打码区域：往上多留一点额头和头发，左右各扩一点 */
export function faceRegion(face: { x: number; y: number; w: number; h: number }): Quad {
  return rectQuad(face.x - face.w * 0.12, face.y - face.h * 0.22, face.w * 1.24, face.h * 1.36)
}

/**
 * 选定一张脸：
 * - 跟踪效果：区域 = 脸（扩一点），跟踪方式切到人脸，参考帧 = 识别那一帧；`track` 立刻开始跟；
 * - 自定义抠像：框 = 整个头部（脸往上下左右扩），交给智能分割抠出头发和脸。
 */
export function pickFace(effectClipId: string, face: CvFace, opts: { track?: boolean } = {}): void {
  const status = trackStatusOf(effectClipId)
  const found = findClip(useEditor.getState().project, effectClipId)
  if (!found) return
  const effectId = found.clip.effect?.id ?? ''
  const at = status.facesAt ?? 0
  const box = JSON.stringify({ x: Number(face.x.toFixed(5)), y: Number(face.y.toFixed(5)), w: Number(face.w.toFixed(5)), h: Number(face.h.toFixed(5)) })
  if (effectId === 'fx-brush-matte') {
    const x0 = Math.max(0, face.x - face.w * 0.5)
    const y0 = Math.max(0, face.y - face.h * 0.75)
    const x1 = Math.min(1, face.x + face.w * 1.5)
    const y1 = Math.min(1, face.y + face.h * 1.6)
    useEditor.getState().setEffectParams(
      effectClipId,
      {
        useBox: true,
        boxX: Number(x0.toFixed(4)),
        boxY: Number(y0.toFixed(4)),
        boxW: Number((x1 - x0).toFixed(4)),
        boxH: Number((y1 - y0).toFixed(4)),
        mode: 'smart',
        tracker: 'face',
        face: box,
        refTime: Number(at.toFixed(4)),
        track: '',
        trackAsset: ''
      },
      '识别人脸抠像'
    )
  } else {
    useEditor.getState().setEffectParams(
      effectClipId,
      { region: formatQuad(faceRegion(face)), face: box, tracker: 'face', refTime: Number(at.toFixed(4)), track: '', trackAsset: '' },
      '选定人脸'
    )
  }
  patchStatus(effectClipId, { faces: null, message: '已选定这张脸', error: false })
  if (opts.track) void startTracking(effectClipId)
}

/**
 * 预览里改了区域（源画面坐标，`atTime` 那一帧上看到的样子）。
 * 有对得上的跟踪数据：换回参考帧坐标存，跟踪不作废（跟踪的是平面，区域可以事后调）；
 * 没有：这一帧就是新的参考帧。
 */
export function setRegionAt(effectClipId: string, quad: Quad, atTime: number): void {
  const found = findClip(useEditor.getState().project, effectClipId)
  if (!found || !quadValid(quad)) return
  const values = effectValuesOf(found.clip)
  const geometry = fxGeometryOf(effectClipId)
  const item = { id: found.clip.effect?.id ?? '', params: values, srcTime: atTime, targetAssetId: geometry?.targetAssetId }
  const motion = trackMotionOf(item, values)
  if (motion.H && (motion.state === 'tracked' || motion.state === 'lost' || motion.state === 'outside')) {
    const inv = mat3Invert(motion.H)
    if (inv) {
      useEditor.getState().setEffectParams(effectClipId, { region: formatQuad(mapQuad(inv, quad)) }, '调整跟踪区域')
      return
    }
  }
  useEditor.getState().setEffectParams(effectClipId, { region: formatQuad(quad), refTime: Number(atTime.toFixed(4)), track: '', trackAsset: '' }, '框选跟踪区域')
}

// ---------------------------------------------------------------- 智能抠像（SAM 2.1，没装模型时 GrabCut）

/**
 * 智能抠像这一组输入（框 + 前景 / 背景笔 + 参考帧）和它的签名。
 * 签名里带上用的是哪个分割器：装好 SAM 之后，原来 GrabCut 分的遮罩签名对不上，自动按 SAM 重算。
 */
export function smartMatteInputs(values: MotionValues): {
  input: { rect: [number, number, number, number] | null; fg: Array<Array<[number, number]>>; bg: Array<Array<[number, number]>>; brush: number }
  key: string
  refTime: number
  engine: 'sam' | 'cv'
} | null {
  if (strParam(values, 'mode', 'smart') !== 'smart') return null
  const fg = parseStrokes(strParam(values, 'strokes', '[]')).map((s) => s.points)
  const bg = parseStrokes(strParam(values, 'bgStrokes', '[]')).map((s) => s.points)
  const rect = boxOf(values)
  if (!rect && !fg.length) return null
  const brush = Math.min(0.3, Math.max(0.002, numParam(values, 'brush', 0.03)))
  const refTime = numParam(values, 'refTime', -1)
  const engine = samReady() ? 'sam' : 'cv'
  const input = { rect, fg, bg, brush }
  let h = 0x811c9dc5
  const text = `${JSON.stringify(input)}|${refTime.toFixed(4)}${engine === 'sam' ? '|sam' : ''}`
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return { input, key: `${text.length}-${(h >>> 0).toString(36)}`, refTime, engine }
}

/** SAM 分出来的 alpha → 智能遮罩参数（v2，带软边）。没认出主体返回空串 */
function samMaskParam(res: { w: number; h: number; alpha: Uint8Array; box: unknown }, key: string): string {
  if (!res.box) return ''
  const bits = new Uint8Array(res.w * res.h)
  for (let i = 0; i < bits.length; i += 1) bits[i] = res.alpha[i] >= 128 ? 1 : 0
  return encodeMask({ w: res.w, h: res.h, rect: [0, 0, 1, 1], bits, alpha: res.alpha }, key)
}

// Both the inspector and the AI can request the same segmentation. They
// must wait for the same result. A previous failure, undo or a new project
// with the same clip ID must never count as an existing mask.
type MatteJob={key:string;epoch:number;task:Promise<void>}
const smartInflight = new Map<string,MatteJob>()

/** 智能遮罩过期了就重算（输入签名和遮罩里记的 key 对不上） */
export async function runSmartMatte(effectClipId: string): Promise<void> {
  const found = findClip(useEditor.getState().project, effectClipId)
  if (!found || found.clip.effect?.id !== 'fx-brush-matte') return
  const values = effectValuesOf(found.clip)
  const inputs = smartMatteInputs(values)
  if (!inputs) return
  if (maskKeyOf(strParam(values, 'smartMask', '')) === inputs.key) return
  const pending=smartInflight.get(effectClipId)
  if(pending?.key===inputs.key && pending.epoch===useEditor.getState().projectEpoch)return pending.task
  const target = resolveTrackTarget(effectClipId)
  if ('error' in target) {
    patchStatus(effectClipId, { error: true, message: `智能抠像：${target.error}` })
    return
  }
  const job:MatteJob={key:inputs.key,epoch:target.epoch,task:Promise.resolve().then(
    ()=>computeSmartMatte(effectClipId,inputs,target,job))}
  smartInflight.set(effectClipId,job)
  return job.task
}

async function computeSmartMatte(effectClipId:string,inputs:NonNullable<ReturnType<typeof smartMatteInputs>>,target:TrackTarget,job:MatteJob) {
  const current=()=>smartInflight.get(effectClipId)===job
  if(!current())return
  const sam = inputs.engine === 'sam'
  patchStatus(effectClipId, {
    busy: 'smart',
    message: sam ? (useSamModel.getState().status?.provider ? '智能识别中…' : '正在加载智能抠像模型（第一次要几秒）…') : '智能分割中（OpenCV）…',
    error: false
  })
  try {
    const time = inputs.refTime >= 0 ? inputs.refTime : target.srcTime
    const storedTime = Number(time.toFixed(4))
    const maskKey = inputs.refTime >= 0 ? inputs.key :
      smartMatteInputs({ ...effectValuesOf(target.effectClip), refTime: storedTime })?.key ?? inputs.key
    let mask = ''
    let done = ''
    let failed = ''
    if (sam) {
      const aspect = sourceAspect(effectClipId, target)
      const res = await window.desktop.samSegment({
        path: target.asset.path,
        time,
        fps: target.asset.nativeFps,
        aspect,
        prompt: samPromptOf(inputs.input, aspect),
        maskLong: 768
      })
      if (!res.ok) {
        // 模型被删了 / 下载到一半：刷新状态，签名会换回 GrabCut 那套，下一轮自动按 OpenCV 分
        if (res.missingModel) void refreshSamStatus()
        throw new Error(res.message)
      }
      if (!useSamModel.getState().status?.provider) void refreshSamStatus()
      mask = res.score > 0 ? samMaskParam(res, maskKey) : ''
      done = `智能识别完成：主体约占画面 ${Math.round(res.coverage * 100)}%（${res.provider === 'dml' ? '显卡' : 'CPU'} ${res.ms} ms）`
      failed = '没认出主体：在主体上点一下 / 画一笔前景，或者框得紧一点'
    } else {
      const res = await cvGrabCut(target.url, time, inputs.input, maskKey)
      mask = res.mask ?? ''
      done = `智能分割完成（主体约占选区 ${Math.round(res.coverage * 100)}%）`
      failed = '没分出主体：框大一点，或者在主体上画一笔前景'
    }
    if(!current())return
    assertTrackInput(target)
    const latest = findClip(useEditor.getState().project, effectClipId)
    const now = latest ? smartMatteInputs(effectValuesOf(latest.clip)) : null
    // 算的这段时间里输入又变了：结果作废（同步钩子会按新输入再算一次）。
    // 后面没有更新的一轮在算（比如签名又变回了遮罩现成的那组）时，要把「分割中」收掉，不然一直挂着
    if (!now || now.key !== inputs.key) {
      patchStatus(effectClipId, { busy: null, message: null, error: false })
      return
    }
    if (mask) {
      // 智能遮罩是从框 / 笔迹派生出来的数据，不算一步编辑：进了历史栈的话，
      // 撤销一笔之后自动重算会把「重做」作废（用户按 Ctrl+Y 回不去）
      skipNextHistory()
      useEditor.getState().setEffectParams(
        effectClipId,
        { smartMask: mask, ...(inputs.refTime < 0 ? { refTime: Number(time.toFixed(4)) } : {}) },
        '智能抠像'
      )
    }
    patchStatus(effectClipId, { busy: null, error: !mask, message: mask ? done : failed })
  } catch (error) {
    if(current())patchStatus(effectClipId, { busy: null, error: true, message: `智能分割失败：${error instanceof Error ? error.message : String(error)}` })
  } finally {
    if(current())smartInflight.delete(effectClipId)
  }
}

/**
 * 选中自定义抠像时挂着：输入一变（点一下、画笔、框、撤销），停一下就重算智能遮罩。
 * SAM 改提示只跑解码器（几十毫秒），停 150ms 就算；GrabCut 一次要大半秒，停 300ms。
 * 订阅模型状态：下载装好之后签名变了，自动按 SAM 重算。
 */
export function useSmartMatteSync(clip: Clip | null | undefined): void {
  const samOn = useSamModel((state) => state.status?.installed === true)
  const known = useSamModel((state) => state.status !== null)
  const id = clip?.effect?.id === 'fx-brush-matte' ? clip.id : null
  const values = clip && id ? effectValuesOf(clip) : null
  const inputs = values ? smartMatteInputs(values) : null
  const key = inputs?.key ?? ''
  const fresh = values ? maskKeyOf(strParam(values, 'smartMask', '')) === key : true
  useEffect(() => {
    if (id && !known) void refreshSamStatus()
  }, [id, known])
  useEffect(() => {
    // 模型状态还没查回来：先别算（不然先按 GrabCut 算一遍，查回来又按 SAM 算一遍）
    if (!id || !key || fresh || !known) return
    const timer = window.setTimeout(() => void runSmartMatte(id), samOn ? 150 : 300)
    return () => window.clearTimeout(timer)
  }, [id, key, fresh, known, samOn])
}
