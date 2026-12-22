/**
 * 人脸类效果（美颜 / 人脸变形）的五官识别在界面这一侧：
 * 找出效果条下面实际用到的素材时间段、交给主进程推理线程逐帧识别 478 个点、
 * 把结果引用写回效果参数 mesh（派生数据，不进撤销历史）。
 *
 * 一条效果条下面常常是同一条长素材剪成的很多段（口播的跳剪）：按素材分组，挨得近的段并成一段，
 * 每段一个 .kbface 文件。主进程按「文件 + 素材时间段」缓存，同一段素材再叠一个人脸效果不重算。
 *
 * 属性面板（FacePanel）挂着时自动跑：效果刚加上、效果条拉长 / 挪到别的画面上，都会补识别缺的那几段。
 */
import { useEffect } from 'react'
import { create } from 'zustand'
import { getLayersAtFrame } from '@kb/composition-graph'
import { clipEndFrame, type Asset, type Clip, type Project } from '@kb/project-schema'
import {
  FACE_MESH_IDS,
  FACE_MULTI_IDS,
  LIVE_LIP_ID,
  faceMeshLoadState,
  forgetFaceMesh,
  formatFaceMeshRefs,
  onFaceMeshesChanged,
  parseFaceMeshRefs,
  strParam,
  type FaceMeshRef,
  type MotionValues
} from '@kb/preview-engine'
import { useEditor } from '../../store'
import { skipNextHistory } from '../history'
import { livePlayhead } from '../playheadBus'

export type FaceJobStatus = {
  busy: boolean
  progress: { done: number; total: number } | null
  message: string | null
  error: boolean
}

const IDLE: FaceJobStatus = { busy: false, progress: null, message: null, error: false }

type JobsState = {
  jobs: Record<string, FaceJobStatus>
  patch: (clipId: string, patch: Partial<FaceJobStatus>) => void
}

export const useFaceJobs = create<JobsState>((set) => ({
  jobs: {},
  patch: (clipId, patch) => set((state) => ({ jobs: { ...state.jobs, [clipId]: { ...IDLE, ...state.jobs[clipId], ...patch } } }))
}))

function patchStatus(clipId: string, patch: Partial<FaceJobStatus>): void {
  useFaceJobs.getState().patch(clipId, patch)
}

export function faceStatusOf(clipId: string): FaceJobStatus {
  return useFaceJobs.getState().jobs[clipId] ?? IDLE
}

function findClip(project: Project, clipId: string): { clip: Clip; timelineId: string } | null {
  for (const timeline of project.timelines) {
    const clip = timeline.clips.find((item) => item.id === clipId)
    if (clip) return { clip, timelineId: timeline.id }
  }
  return null
}

/** 要识别的一段：哪条素材、素材时间范围 */
export type FaceSpan = { asset: Asset; startSec: number; endSec: number; image: boolean }

/** 两段之间隔多少秒以内就并成一段（中间多识别几秒，比多开一个文件、多跑一次划算） */
const MERGE_GAP = 2

/**
 * 效果条下面实际作用到的画面：按时间轴上可能换目标的点（效果条两头 + 和它重叠的片段的入出点）切开，
 * 每一小段取几帧，找「效果条所在轨及以下、离它最近的视频 / 图片」（和跟踪效果找目标同一个规则），
 * 记下素材时间的最小 / 最大值（变速、倒放时不是线性的，所以多取几帧）。
 */
export function faceSpansOf(project: Project, effectClipId: string): FaceSpan[] {
  const found = findClip(project, effectClipId)
  if (!found) return []
  const { clip: effectClip, timelineId } = found
  const timeline = project.timelines.find((item) => item.id === timelineId)
  const order = new Map((timeline?.tracks ?? []).map((track, index) => [track.id, index]))
  const own = order.get(effectClip.trackId) ?? 0
  const start = effectClip.startFrame
  const end = clipEndFrame(effectClip)
  if (end <= start) return []
  const bounds = new Set<number>([start, end])
  for (const clip of timeline?.clips ?? []) {
    const cs = clip.startFrame
    const ce = clipEndFrame(clip)
    if (ce <= start || cs >= end) continue
    if (cs > start) bounds.add(cs)
    if (ce < end) bounds.add(ce)
  }
  const cuts = [...bounds].sort((a, b) => a - b)
  const acc = new Map<string, { asset: Asset; lo: number; hi: number }>()
  const sampleAt = (frame: number): void => {
    const layers = getLayersAtFrame(project, frame, timelineId)
    const target = layers
      .filter(
        (layer) =>
          layer.clip.id !== effectClip.id &&
          (layer.asset.kind === 'video' || layer.asset.kind === 'image') &&
          (order.get(layer.clip.trackId) ?? 0) >= own
      )
      .sort((a, b) => (order.get(a.clip.trackId) ?? 0) - (order.get(b.clip.trackId) ?? 0))[0]
    if (!target) return
    const t = Number(target.sourceTimeSec)
    if (!Number.isFinite(t)) return
    const prev = acc.get(target.clip.id)
    if (prev) {
      prev.lo = Math.min(prev.lo, t)
      prev.hi = Math.max(prev.hi, t)
    } else {
      acc.set(target.clip.id, { asset: target.asset, lo: t, hi: t })
    }
  }
  let samples = 0
  for (let k = 0; k + 1 < cuts.length && samples < 1200; k += 1) {
    const a = cuts[k]
    const b = cuts[k + 1]
    if (b <= a) continue
    const n = Math.min(6, Math.max(2, Math.ceil((b - a) / 150)))
    for (let i = 0; i < n; i += 1) {
      sampleAt(Math.min(b - 1, Math.round(a + ((b - 1 - a) * i) / Math.max(1, n - 1))))
      samples += 1
    }
  }
  // 按素材分组，挨得近的并起来
  const byAsset = new Map<string, Array<{ asset: Asset; lo: number; hi: number }>>()
  for (const item of acc.values()) {
    const list = byAsset.get(item.asset.id) ?? []
    list.push(item)
    byAsset.set(item.asset.id, list)
  }
  const spans: FaceSpan[] = []
  for (const list of byAsset.values()) {
    const image = list[0].asset.kind === 'image'
    if (image) {
      spans.push({ asset: list[0].asset, startSec: 0, endSec: 0, image: true })
      continue
    }
    list.sort((a, b) => a.lo - b.lo)
    let cur = { ...list[0] }
    for (let i = 1; i < list.length; i += 1) {
      const next = list[i]
      if (next.lo - cur.hi <= MERGE_GAP) cur.hi = Math.max(cur.hi, next.hi)
      else {
        spans.push({ asset: cur.asset, startSec: cur.lo, endSec: cur.hi, image: false })
        cur = { ...next }
      }
    }
    spans.push({ asset: cur.asset, startSec: cur.lo, endSec: cur.hi, image: false })
  }
  if (effectClip.effect?.id !== LIVE_LIP_ID) return spans
  // 第一块短一些，尽早看到画面。拉长效果只补缺的块，主进程会在交界处多识别几帧。
  return spans.flatMap(span => {
    if (span.image) return [span]
    const chunks: FaceSpan[] = []
    let startSec = span.startSec
    do {
      const limit = startSec + (chunks.length ? 4 : 1.2)
      const endSec = limit + 0.25 >= span.endSec ? span.endSec : limit
      chunks.push({ ...span, startSec, endSec })
      startSec = endSec
    } while (startSec < span.endSec)
    return chunks
  })
}

const spanKey = (span: FaceSpan): string => `${span.asset.id}|${span.image ? 'img' : `${span.startSec.toFixed(2)}-${span.endSec.toFixed(2)}`}`

/** 这个引用的范围盖不盖得住这一段（主进程会往外放一点、取到半秒，留 0.3 秒余量） */
function refCovers(ref: FaceMeshRef, span: FaceSpan): boolean {
  if (ref.a !== span.asset.id) return false
  if (span.image) return ref.n <= 1
  return ref.t0 <= span.startSec + 0.3 && ref.t1 >= span.endSec - 0.3
}

/** 这一段有没有现成、读得出来的结果（文件读失败的不算：缓存被清了 / 工程拷到了别的电脑上） */
function covered(refs: FaceMeshRef[], span: FaceSpan): FaceMeshRef | null {
  return refs.find((ref) => faceMeshLoadState(ref.f) !== 'failed' && refCovers(ref, span)) ?? null
}

/** 这一段原来有结果、但文件读不出来 */
function brokenRef(refs: FaceMeshRef[], span: FaceSpan): FaceMeshRef | null {
  return refs.find((ref) => faceMeshLoadState(ref.f) === 'failed' && refCovers(ref, span)) ?? null
}

/** 效果参数里现有的五官点引用 */
export function faceRefsOf(clip: Clip): FaceMeshRef[] {
  return parseFaceMeshRefs(strParam((clip.effect?.params ?? {}) as MotionValues, 'mesh', ''))
}

/** 还缺哪几段（效果刚加上 / 效果条拉长 / 挪到别的画面上 / 文件丢了） */
export function missingSpans(clip: Clip, list: FaceSpan[]): FaceSpan[] {
  const refs = faceRefsOf(clip)
  return list.filter((span) => !covered(refs, span))
}

/** 识别失败过的段（同一段这次会话里不再自动重试，面板上点「重新识别」才再跑） */
const failed = new Map<string, string>()
/** 读失败、已经自动重算过一次的文件（重算出来还是读不了就不再自动跑，等面板上点「重新识别」） */
const retried = new Set<string>()
const cancels = new Map<string, () => void>()
const pausedLips = new Set<string>()

/** 自动模式下这一段该不该跑 */
function autoWants(refs: FaceMeshRef[], span: FaceSpan): boolean {
  if (failed.has(spanKey(span))) return false
  const broken = brokenRef(refs, span)
  return !broken || !retried.has(broken.f)
}

export function cancelFaceMesh(effectClipId: string): void {
  cancels.get(effectClipId)?.()
}

/**
 * 识别缺的几段（force = 全部重算，不用缓存）。一段一段跑，完了把引用列表整个写回参数：
 * 留下还用得上的旧引用（别的段）、换掉这次算的，效果条已经不覆盖的段丢掉。
 */
export async function runFaceMesh(effectClipId: string, opts: { force?: boolean; auto?: boolean } = {}): Promise<void> {
  if (faceStatusOf(effectClipId).busy) return
  if (!opts.auto) pausedLips.delete(effectClipId)
  const project = useEditor.getState().project
  const found = findClip(project, effectClipId)
  if (!found) return
  const spans = faceSpansOf(project, effectClipId)
  if (!spans.length) {
    patchStatus(effectClipId, { error: true, message: '效果条下面没有视频或图片画面，没东西可识别' })
    return
  }
  const refsNow = faceRefsOf(found.clip)
  const todo = (opts.force ? spans : missingSpans(found.clip, spans)).filter((span) => opts.force || !opts.auto || autoWants(refsNow, span))
  if (!todo.length) return
  if (opts.force) for (const span of spans) failed.delete(spanKey(span))
  let cancelled = false
  let currentJob = ''
  cancels.set(effectClipId, () => {
    cancelled = true
    if (currentJob) void window.desktop.faceMeshCancel(currentJob)
  })
  const fresh: FaceMeshRef[] = []
  const errors: string[] = []
  const multi = FACE_MULTI_IDS.has(found.clip.effect?.id ?? '')
  const live = found.clip.effect?.id === LIVE_LIP_ID
  const publish = (): void => {
    const latest = findClip(useEditor.getState().project, effectClipId)
    if (!latest || latest.clip.effect?.id !== found.clip.effect?.id || !fresh.length) return
    const keep = faceRefsOf(latest.clip).filter(ref =>
      spans.some(span => covered([ref], span)) && !fresh.some(item =>
        item.a === ref.a && (live ? item.f === ref.f || (item.t0 <= ref.t0 && item.t1 >= ref.t1) : item.t0 <= ref.t1 && item.t1 >= ref.t0)
      )
    )
    // 相邻口型块有重叠，不能像整段识别一样把相邻块也替换掉。按素材时间排序，乱序识别也一致。
    const refs = [...keep, ...fresh]
    if (live) refs.sort((a, b) => a.t0 - b.t0)
    skipNextHistory()
    useEditor.getState().setEffectParams(effectClipId, { mesh: formatFaceMeshRefs(refs) }, '识别五官', latest.timelineId)
    fresh.length = 0
  }
  let lostTotal = 0
  let framesTotal = 0
  let facesTotal = 0
  patchStatus(effectClipId, { busy: true, progress: { done: 0, total: 0 }, message: '正在准备五官识别…', error: false })
  try {
    for (let i = 0; i < todo.length && !cancelled; i += 1) {
      if (live) {
        const state = useEditor.getState()
        const now = findClip(state.project, effectClipId)?.clip
        if (!now || now.effect?.id !== LIVE_LIP_ID) return
        if (now.startFrame !== found.clip.startFrame || now.outFrame !== found.clip.outFrame || now.inFrame !== found.clip.inFrame || now.trackId !== found.clip.trackId) {
          patchStatus(effectClipId, { busy: false, progress: null, message: null })
          queueMicrotask(() => void runFaceMesh(effectClipId, { auto: true }))
          return
        }
        // 用户拖到另一段时，下一块就先算眼前这段。
        const at = livePlayhead(found.timelineId, state.playheads[found.timelineId])
        const layers = getLayersAtFrame(state.project, at, found.timelineId)
        const next = todo.findIndex((s, j) => j >= i && layers.some(l =>
          l.asset.id === s.asset.id && l.sourceTimeSec >= s.startSec && l.sourceTimeSec <= s.endSec
        ))
        if (next > i) todo.splice(i, 0, ...todo.splice(next, 1))
      }
      const span = todo[i]
      const jobId = `face-${effectClipId}-${Date.now().toString(36)}-${i}`
      currentJob = jobId
      const part = todo.length > 1 ? `（第 ${i + 1} / ${todo.length} 段）` : ''
      const stop = window.desktop.onFaceMeshProgress((p) => {
        if (p.jobId !== jobId) return
        patchStatus(effectClipId, { progress: { done: p.done, total: p.total }, message: `${p.message}${part}` })
      })
      // 原来的文件读不出来：重算一份（不用缓存，缓存里那份可能就是坏的）
      const broken = brokenRef(refsNow, span)
      if (broken) retried.add(broken.f)
      try {
        const res = await window.desktop.faceMeshTrack({
          jobId,
          path: span.asset.path,
          assetId: span.asset.id,
          startSec: span.startSec,
          endSec: span.endSec,
          fps: span.asset.nativeFps,
          image: span.image,
          force: opts.force || Boolean(broken),
          // 多人打码：画面里所有的脸各跟一条（时间上不重叠的几条共用一个文件，文件数 = 同时最多几张脸）
          ...(multi ? { multi: true } : {})
        })
        if (res.ok) {
          const faces = multi && res.faces?.length ? res.faces : [{ path: res.path, count: res.count, lost: res.lost, t0: res.t0, t1: res.t1 }]
          for (const face of faces) {
            // 同一路径重新写过（或者以前读失败过）：让引擎忘掉旧的，下一帧重新读
            if (!res.cached || faceMeshLoadState(face.path) === 'failed') forgetFaceMesh(face.path)
            fresh.push({ v: 1, f: face.path, a: span.asset.id, n: face.count, t0: face.t0, t1: face.t1, lost: face.lost })
          }
          lostTotal += res.lost
          framesTotal += res.count
          facesTotal = Math.max(facesTotal, faces.length)
          failed.delete(spanKey(span))
          if (live) publish()
        } else if (res.cancelled) {
          cancelled = true
        } else {
          failed.set(spanKey(span), res.message)
          errors.push(res.message)
        }
      } finally {
        stop()
      }
    }
    const latest = findClip(useEditor.getState().project, effectClipId)
    if (!latest) return
    publish()
    if (cancelled) {
      if (live) pausedLips.add(effectClipId)
      patchStatus(effectClipId, { busy: false, progress: null, error: false, message: '已取消五官识别' })
    } else if (errors.length) {
      patchStatus(effectClipId, { busy: false, progress: null, error: true, message: `五官识别失败：${errors[0]}` })
    } else {
      patchStatus(effectClipId, {
        busy: false,
        progress: null,
        error: false,
        message: multi
          ? `多人识别完成：${framesTotal} 帧，画面里同时最多 ${facesTotal} 张脸`
          : `五官识别完成：${framesTotal} 帧${lostTotal ? `，${lostTotal} 帧没找到脸（这几帧不做）` : ''}`
      })
    }
  } catch (error) {
    patchStatus(effectClipId, { busy: false, progress: null, error: true, message: `五官识别失败：${error instanceof Error ? error.message : String(error)}` })
  } finally {
    cancels.delete(effectClipId)
    if (live && faceStatusOf(effectClipId).busy) patchStatus(effectClipId, { busy: false, progress: null, message: null })
  }
}

/** 这条效果条有没有要补识别的段（失败过的段不算，免得一直转圈；面板上有「重新识别」） */
function needsRun(project: Project, clip: Clip): boolean {
  if (faceStatusOf(clip.id).busy || pausedLips.has(clip.id)) return false
  const refs = faceRefsOf(clip)
  return missingSpans(clip, faceSpansOf(project, clip.id)).some((span) => autoWants(refs, span))
}

/**
 * 属性面板挂着时：效果条下面的画面变了（刚加上 / 拉长 / 挪动），停一下就补识别缺的段。
 * （没选中的效果条由 installFaceMeshWatch 管，这里只是让选中的那条反应快一点。）
 */
export function useFaceMeshSync(clip: Clip): void {
  const project = useEditor((state) => state.project)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (needsRun(project, clip)) void runFaceMesh(clip.id, { auto: true })
    }, clip.effect?.id === LIVE_LIP_ID ? 150 : 500)
    return () => window.clearTimeout(timer)
  }, [project, clip])
}

let watchTimer: ReturnType<typeof setTimeout> | null = null

/**
 * 由 App 挂载时调一次：工程一变（拖进 / AI 加了人脸效果、效果条拉长挪动），停 800 毫秒就看一遍，
 * 所有人脸效果条缺识别的段自动补上 —— 不用先选中效果条。返回清理函数。
 */
export function installFaceMeshWatch(): () => void {
  const scan = (): void => {
    watchTimer = null
    const project = useEditor.getState().project
    for (const timeline of project.timelines) {
      for (const clip of timeline.clips) {
        if (!clip.effect || !FACE_MESH_IDS.has(clip.effect.id)) continue
        if (needsRun(project, clip)) void runFaceMesh(clip.id, { auto: true })
      }
    }
  }
  const schedule = (): void => {
    if (watchTimer) clearTimeout(watchTimer)
    watchTimer = setTimeout(scan, 800)
  }
  schedule()
  const unsubscribe = useEditor.subscribe((state, prev) => {
    if (state.project !== prev.project) schedule()
  })
  // 五官点文件读失败（缓存被清了 / 工程拷到了别的电脑上）也看一遍：缺的段自动重算一次
  const stopFiles = onFaceMeshesChanged(schedule)
  return () => {
    unsubscribe()
    stopFiles()
    if (watchTimer) clearTimeout(watchTimer)
    watchTimer = null
  }
}
