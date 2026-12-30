import { aiMattingPreferences, matteSignature } from '../../../shared/matting'
/**
 * 3D合成里「AI 抠像」「自定义抠像」「平面跟踪」三个节点在界面这一侧的活：
 * 找它对着的那段素材（往上穿过调色 / 抠像找到素材输入，那一层上的视频片段）、算出要处理的素材时间范围，
 * 交给主进程（AI 抠像 = matting:apply 出逐帧遮罩；智能识别 / 跟踪主体 = SAM 2.1）或 OpenCV Worker（平面跟踪），
 * 结果写回节点参数（一步撤销）。状态放在 useFootageJobs 里，属性面板和视口编辑层共用。
 *
 * 算法和剪辑页那三个效果是同一套（lib/cv/trackJobs.ts、main/mattingService.ts、main/samService.ts），
 * 结果也是同一种格式：逐帧遮罩 .kbroto（按素材时间存）、跟踪数据 encodeTrack（按素材帧号存），
 * 所以片段在内部时间线上挪位置、变速都对得上，不用重算。
 */
import { getLayersAtFrame } from '@kb/composition-graph'
import {
  encodeMask,
  encodeTrack,
  formatQuad,
  formatRotoRef,
  inputTrackOf,
  mapQuad,
  mat3Invert,
  maskKeyOf,
  numAt,
  parseQuad,
  parseRotoRef,
  planarMotionAt,
  quadValid,
  strOf,
  type Quad,
  type RotoRef
} from '@kb/preview-engine'
import { clipEndFrame, type Asset, type Clip, type Project, type Scene3d, type Scene3dNode, type Timeline } from '@kb/project-schema'
import { useEffect } from 'react'
import { create } from 'zustand'
import type { SamPrompt } from '../../../shared/samModel'
import { toolEditor as useEditor } from '../store'
import { projectDirFromFile } from './aiMatting'
import { CvCancelled, cvTrack } from './cv/cvClient'
import type { CvTrackModel } from './cv/cvProtocol'
import { refreshSamStatus, useSamModel } from './cv/samClient'
import { skipNextHistory } from './history'
import { commitGraph, editGraph, scene3dTimeline } from './scene3dActions'
import { footageInputOf, linkInto, nodeLabel, setParam } from './scene3dGraph'
import { uiAction, uiWarn } from './uiLog'

// ---------------------------------------------------------------- 状态

export type FootageJobStatus = {
  /** matte = AI 抠像整段推理；segment = 智能识别参考帧；samTrack = 逐帧跟踪主体；track = 平面跟踪 */
  busy: null | 'matte' | 'segment' | 'samTrack' | 'track'
  /** 0..1 */
  progress: number
  message: string | null
  error: boolean
}

const EMPTY: FootageJobStatus = { busy: null, progress: 0, message: null, error: false }

type JobsState = {
  jobs: Record<string, FootageJobStatus>
  patch: (key: string, patch: Partial<FootageJobStatus>) => void
}

export const useFootageJobs = create<JobsState>((set) => ({
  jobs: {},
  patch: (key, patch) => set((state) => ({ jobs: { ...state.jobs, [key]: { ...EMPTY, ...state.jobs[key], ...patch } } }))
}))

export function footageJobKey(timelineId: string, nodeId: string): string {
  return `${timelineId}#${nodeId}`
}

export function footageJobOf(key: string): FootageJobStatus {
  return useFootageJobs.getState().jobs[key] ?? EMPTY
}

function patch(key: string, next: Partial<FootageJobStatus>): void {
  useFootageJobs.getState().patch(key, next)
}

const cancels = new Map<string, () => void>()

/** 停掉这个节点正在跑的活（抠像 / 跟踪）；没在跑就什么都不做 */
export function cancelFootageJob(timelineId: string, nodeId: string): void {
  cancels.get(footageJobKey(timelineId, nodeId))?.()
}

// ---------------------------------------------------------------- 找素材

export type FootageClip = {
  /** 素材输入节点 */
  input: Scene3dNode
  clip: Clip
  asset: Asset
  /** 片段第一帧（子时间线局部帧号）、帧数 */
  start: number
  count: number
  /** 片段覆盖的素材时间范围（秒，含两端；变速 / 倒放都算进去了） */
  lo: number
  hi: number
  /** 播放头这一帧的素材时间（片段外 = 离它最近的一端） */
  srcTime: number
  /** 素材画面宽高比（遮罩按它出原比例） */
  aspect: number
}

function sourceTimeOf(project: Project, child: Timeline, clip: Clip, frame: number): number {
  const hit = getLayersAtFrame(project, frame, child.id).find((layer) => layer.clip.id === clip.id)
  return hit ? hit.sourceTimeSec : Number.NaN
}

/**
 * 节点对着的是哪段素材：图像口往上（穿过调色 / 抠像 / 模糊…）找到素材输入，那一层上播放头处的片段（没有就取第一段）。
 * kinds：能处理哪些素材（AI 抠像、自定义抠像 = 视频和图片；平面跟踪 = 视频才有得跟）
 */
export function footageClipOf(
  project: Project,
  timelineId: string,
  nodeId: string,
  frame: number,
  kinds: ReadonlyArray<Asset['kind']> = ['video', 'image']
): FootageClip | { error: string } {
  const child = scene3dTimeline(project, timelineId)
  const graph = child?.scene3d
  if (!child || !graph) return { error: '找不到这个 3D合成' }
  const input = footageInputOf(graph, nodeId, 'image')
  if (!input) {
    const link = linkInto(graph, nodeId, 'image')
    const direct = link ? graph.nodes.find((node) => node.id === link.from[0]) : undefined
    return {
      error: direct
        ? `左边的图像口接的是「${nodeLabel(direct)}」：要接素材输入（中间隔着调色 / 抠像 / 模糊也行，不能隔着合并）`
        : '左边的图像口还没接素材：把素材输入的图像口接过来'
    }
  }
  const trackId = inputTrackOf(input)
  if (!trackId) return { error: `素材输入「${nodeLabel(input)}」还没选画面层` }
  const clips = child.clips.filter((clip) => clip.trackId === trackId).sort((a, b) => a.startFrame - b.startFrame)
  const assetOf = (clip: Clip): Asset | undefined => project.assets.find((asset) => asset.id === clip.assetId)
  const usable = (clip: Clip): boolean => {
    const kind = assetOf(clip)?.kind
    return Boolean(kind && kinds.includes(kind))
  }
  const clip = clips.find((item) => usable(item) && frame >= item.startFrame && frame < clipEndFrame(item)) ?? clips.find(usable)
  if (!clip) {
    if (!kinds.includes('image') && clips.some((item) => assetOf(item)?.kind === 'image')) return { error: '这一层是图片：画面不会动，用不着跟踪（框好四个角就能贴图）' }
    return { error: '这一层里没有视频 / 图片（动效、字幕、复合片段处理不了）' }
  }
  const asset = assetOf(clip) as Asset
  const start = clip.startFrame
  const count = Math.max(1, clipEndFrame(clip) - start)
  let lo = Number.POSITIVE_INFINITY
  let hi = Number.NEGATIVE_INFINITY
  // 片段很长时隔着取，最多一千五百帧（和剪辑页找跟踪范围一样）
  const step = Math.max(1, Math.floor(count / 1500))
  for (let f = start; f < start + count; f += step) {
    const t = sourceTimeOf(project, child, clip, f)
    if (!Number.isFinite(t)) continue
    lo = Math.min(lo, t)
    hi = Math.max(hi, t)
  }
  const last = sourceTimeOf(project, child, clip, start + count - 1)
  if (Number.isFinite(last)) {
    lo = Math.min(lo, last)
    hi = Math.max(hi, last)
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
    lo = clip.inFrame / project.fps
    hi = (clip.inFrame + count - 1) / project.fps
  }
  const here = sourceTimeOf(project, child, clip, Math.max(start, Math.min(start + count - 1, frame)))
  const aspect = asset.width && asset.height ? asset.width / asset.height : project.width / project.height
  return { input, clip, asset, start, count, lo, hi, srcTime: Number.isFinite(here) ? here : lo, aspect }
}

/** 节点现在的样子（工程里的，不是草稿） */
function nodeOf(timelineId: string, nodeId: string): Scene3dNode | null {
  return scene3dTimeline(useEditor.getState().project, timelineId)?.scene3d?.nodes.find((node) => node.id === nodeId) ?? null
}

/** 素材原始帧率（解码器给的；没有就按工程帧率） */
function nativeFpsOf(asset: Asset): number {
  return asset.nativeFps && asset.nativeFps > 0 ? asset.nativeFps : useEditor.getState().project.fps
}

/**
 * 逐帧遮罩够不够用：素材对得上、覆盖了现在片段用到的素材时间（片段拉长了 / 换了入点要重新抠）。
 * 返回给用户看的一句话；够用返回 null
 */
export function rotoCoverageProblem(roto: RotoRef, target: FootageClip): string | null {
  if (roto.a !== target.asset.id) return '素材换了：要重新抠'
  if (target.asset.kind === 'image') return null
  const tol = 1.5 / nativeFpsOf(target.asset)
  if (target.lo < roto.t0 - tol || target.hi > roto.t1 + tol) {
    return `片段现在用到素材的 ${target.lo.toFixed(2)}–${target.hi.toFixed(2)} 秒，抠过的是 ${roto.t0.toFixed(2)}–${roto.t1.toFixed(2)} 秒：超出的部分原样显示，要重新抠`
  }
  return null
}

// ---------------------------------------------------------------- AI 抠像

/** AI 抠像：使用底层统一入口，默认自定义抠像，逐帧遮罩写进工程缓存，参数 roto 记引用 */
export async function startAiMatte(timelineId: string, nodeId: string, frame: number): Promise<void> {
  const key = footageJobKey(timelineId, nodeId)
  if (footageJobOf(key).busy) return
  const project = useEditor.getState().project
  const target = footageClipOf(project, timelineId, nodeId, frame)
  if ('error' in target) {
    patch(key, { error: true, message: target.error })
    return
  }
  const node = nodeOf(timelineId, nodeId)
  if (!node) return
  const choice = strOf(node, 'model', 'auto')
  const prefs = aiMattingPreferences()
  const model = choice === 'modnet' || choice === 'birefnet' || choice === 'custom' || choice === 'algorithm' ? choice : prefs.aiMethod
  const image = target.asset.kind === 'image'
  const jobId = `aimatte-${nodeId}-${Date.now().toString(36)}`
  const signature = matteSignature(model, prefs.customQuality, prefs.algorithm)
  patch(key, { busy: 'matte', progress: 0, message: '正在准备抠像…', error: false })
  const stop = window.desktop.onMattingProgress((progress) => {
    if (progress.jobId !== jobId) return
    patch(key, { progress: Math.max(0, Math.min(1, progress.percent / 100)), message: progress.message })
  })
  cancels.set(key, () => {
    void window.desktop.cancelMatting(jobId)
  })
  uiAction('scene3d', 'AI 抠像开始', { 节点: nodeId, 模型: model, 素材: target.asset.name, 范围: [target.lo, target.hi] })
  try {
    const res = await window.desktop.applyMatting({
      explicitModel: choice === 'modnet' || choice === 'birefnet' || choice === 'custom' || choice === 'algorithm',
      aiMethod: model,
      customQuality: prefs.customQuality,
      algorithm: prefs.algorithm,
      effectId: model === 'algorithm' ? 'fx-algorithm-matte' : model === 'custom' ? 'fx-auto-matte' : model === 'birefnet' ? 'fx-birefnet' : 'fx-modnet',
      sourcePath: target.asset.path,
      startSec: image ? 0 : Math.max(0, target.lo),
      // 含两端：最后一帧也要抠到
      durationSec: image ? 1 / project.fps : Math.max(1 / nativeFpsOf(target.asset), target.hi - target.lo + 1 / nativeFpsOf(target.asset)),
      // 按素材自己的帧率取：每一帧素材抠一次（按工程帧率取，24 帧的素材会多抠两成重复的帧）
      fps: image ? project.fps : nativeFpsOf(target.asset),
      projectDir: projectDirFromFile(useEditor.getState().projectFilePath),
      sourceName: target.asset.name,
      hasAudio: false,
      output: 'roto',
      jobId,
      assetId: target.asset.id,
      key: signature
    })
    if (!res.ok || !res.roto) {
      patch(key, { busy: null, progress: 0, error: !res.cancelled, message: res.cancelled ? '已取消抠像' : `抠像失败：${res.message}` })
      return
    }
    if (!nodeOf(timelineId, nodeId)) return
    const roto = res.roto
    editGraph(timelineId, 'AI 抠像', (g) =>
      setParam(g, nodeId, 'roto', formatRotoRef({ v: 1, f: roto.path, a: target.asset.id, k: signature, n: roto.count, t0: roto.t0, t1: roto.t1, lost: roto.lost }))
    )
    patch(key, {
      busy: null,
      progress: 1,
      error: false,
      message: `${res.fallback ? res.fallback + '，已使用可用模型。' : ''}抠好了：${roto.count} 帧${roto.lost ? `，其中 ${roto.lost} 帧没认出主体（这几帧整帧透明）` : ''}`
    })
  } catch (error) {
    patch(key, { busy: null, progress: 0, error: true, message: `抠像失败：${error instanceof Error ? error.message : String(error)}` })
  } finally {
    stop()
    cancels.delete(key)
  }
}

/** 清掉抠好的遮罩（自定义抠像的提示留着） */
export function clearMatte(timelineId: string, nodeId: string): void {
  editGraph(timelineId, '清除抠像', (g) => setParam(g, nodeId, 'roto', undefined))
  // 不留「已清除」：撤销回来以后那句话就不对了（面板自己会显示还没抠）
  patch(footageJobKey(timelineId, nodeId), { message: null, error: false, progress: 0 })
}

// ---------------------------------------------------------------- 自定义抠像（SAM 2.1）

export type MattePoint = { x: number; y: number; label: 0 | 1 }

/** 自定义抠像的提示：框（源画面归一化 x0,y0,x1,y1）+ 要 / 不要的点 + 画在哪一帧上（素材时间、子时间线帧号） */
export type MattePrompt = { box: [number, number, number, number] | null; points: MattePoint[]; refTime: number; refFrame: number }

export function mattePromptOf(source: Scene3dNode | null | undefined): MattePrompt {
  const node = source ?? undefined
  let box: MattePrompt['box'] = null
  let points: MattePoint[] = []
  try {
    const raw = JSON.parse(strOf(node, 'box', '') || 'null') as unknown
    if (Array.isArray(raw) && raw.length === 4 && raw.every((v) => typeof v === 'number' && Number.isFinite(v))) {
      box = [Math.min(raw[0], raw[2]), Math.min(raw[1], raw[3]), Math.max(raw[0], raw[2]), Math.max(raw[1], raw[3])]
    }
  } catch {
    box = null
  }
  try {
    const raw = JSON.parse(strOf(node, 'points', '') || '[]') as unknown
    if (Array.isArray(raw)) {
      points = raw
        .filter((p): p is [number, number, number] => Array.isArray(p) && p.length === 3 && p.every((v) => typeof v === 'number' && Number.isFinite(v)))
        .map(([x, y, label]) => ({ x, y, label: label ? 1 : 0 }))
    }
  } catch {
    points = []
  }
  return { box, points, refTime: numAt(node, 'refTime', 0, -1), refFrame: Math.round(numAt(node, 'refFrame', 0, -1)) }
}

/** 提示写回参数（一步撤销）：画在哪一帧也一起记下 */
export function writeMattePrompt(graph: Scene3d, nodeId: string, prompt: MattePrompt): Scene3d {
  let g = setParam(graph, nodeId, 'box', prompt.box ? JSON.stringify(prompt.box.map((v) => Number(v.toFixed(5)))) : undefined)
  g = setParam(g, nodeId, 'points', prompt.points.length ? JSON.stringify(prompt.points.map((p) => [Number(p.x.toFixed(5)), Number(p.y.toFixed(5)), p.label])) : undefined)
  const empty = !prompt.box && !prompt.points.length
  g = setParam(g, nodeId, 'refTime', empty || prompt.refTime < 0 ? undefined : Number(prompt.refTime.toFixed(4)))
  g = setParam(g, nodeId, 'refFrame', empty || prompt.refFrame < 0 ? undefined : prompt.refFrame)
  return g
}

/** 重新选主体：提示、参考帧遮罩、逐帧遮罩一起清掉（一步撤销，撤销回来三样都在） */
export function clearMattePrompt(graph: Scene3d, nodeId: string): Scene3d {
  let g = writeMattePrompt(graph, nodeId, { box: null, points: [], refTime: -1, refFrame: -1 })
  g = setParam(g, nodeId, 'smartMask', undefined)
  return setParam(g, nodeId, 'roto', undefined)
}

/** 有没有画过提示（框或者至少一个「要」的点） */
export function hasMattePrompt(prompt: MattePrompt): boolean {
  return Boolean(prompt.box) || prompt.points.some((p) => p.label === 1)
}

/** 这组提示的签名：参考帧遮罩、逐帧遮罩都记着它，提示一改就知道过期了 */
export function mattePromptKey(prompt: MattePrompt): string {
  const text = `${JSON.stringify({ b: prompt.box, p: prompt.points })}|${prompt.refTime.toFixed(4)}|sam`
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return `${text.length}-${(h >>> 0).toString(36)}`
}

function samPromptFrom(prompt: MattePrompt): SamPrompt {
  return { box: prompt.box, points: prompt.points.slice(0, 64).map((p) => ({ x: p.x, y: p.y, label: p.label })) }
}

/** 已经按这组提示识别过（成功或者没认出东西）的，别反复重算 */
const segmentDone = new Map<string, string>()
const segmentInflight = new Map<string, string>()

/** 参考帧上按提示识别主体（SAM 改提示只跑解码器，几十毫秒）：结果是派生数据，不进撤销 */
export async function segmentCustomMatte(timelineId: string, nodeId: string): Promise<void> {
  const key = footageJobKey(timelineId, nodeId)
  const node = nodeOf(timelineId, nodeId)
  if (!node || node.type !== 'customMatte') return
  const prompt = mattePromptOf(node)
  if (!hasMattePrompt(prompt)) return
  const signature = mattePromptKey(prompt)
  if (maskKeyOf(strOf(node, 'smartMask', '')) === signature) return
  if (segmentDone.get(key) === signature || segmentInflight.get(key) === signature) return
  if (useSamModel.getState().status?.installed !== true) {
    patch(key, { error: true, message: '智能识别要先下载 SAM 模型（属性面板里点「下载」）' })
    return
  }
  const project = useEditor.getState().project
  const target = footageClipOf(project, timelineId, nodeId, prompt.refFrame >= 0 ? prompt.refFrame : 0)
  if ('error' in target) {
    patch(key, { error: true, message: target.error })
    return
  }
  segmentInflight.set(key, signature)
  patch(key, { busy: footageJobOf(key).busy ?? 'segment', message: useSamModel.getState().status?.provider ? '智能识别中…' : '正在加载智能抠像模型（第一次要几秒）…', error: false })
  try {
    const res = await window.desktop.samSegment({
      path: target.asset.path,
      time: target.asset.kind === 'image' ? 0 : Math.max(0, prompt.refTime),
      fps: target.asset.nativeFps,
      aspect: target.aspect,
      prompt: samPromptFrom(prompt),
      maskLong: 768
    })
    if (!res.ok) {
      if (res.missingModel) void refreshSamStatus()
      throw new Error(res.message)
    }
    if (!useSamModel.getState().status?.provider) void refreshSamStatus()
    segmentDone.set(key, signature)
    const now = nodeOf(timelineId, nodeId)
    // 算的这段时间里提示又改了：结果作废（同步钩子按新提示再算）
    if (!now || mattePromptKey(mattePromptOf(now)) !== signature) return
    const found = res.score > 0 && res.box
    if (found) {
      const bits = new Uint8Array(res.w * res.h)
      for (let i = 0; i < bits.length; i += 1) bits[i] = res.alpha[i] >= 128 ? 1 : 0
      const mask = encodeMask({ w: res.w, h: res.h, rect: [0, 0, 1, 1], bits, alpha: res.alpha }, signature)
      const graph = scene3dTimeline(useEditor.getState().project, timelineId)?.scene3d
      // 派生数据，不算一步编辑：进了撤销栈的话，撤销一个点之后自动重算会把「重做」作废
      if (graph) {
        skipNextHistory()
        commitGraph(timelineId, setParam(graph, nodeId, 'smartMask', mask), '智能识别主体')
      }
    }
    patch(key, {
      busy: footageJobOf(key).busy === 'segment' ? null : footageJobOf(key).busy,
      error: !found,
      message: found
        ? `认出来了：主体约占画面 ${Math.round(res.coverage * 100)}%（${res.provider === 'dml' ? '显卡' : 'CPU'} ${res.ms} ms）`
        : '没认出主体：在主体上点一下，或者框得紧一点'
    })
  } catch (error) {
    patch(key, { busy: footageJobOf(key).busy === 'segment' ? null : footageJobOf(key).busy, error: true, message: `智能识别失败：${error instanceof Error ? error.message : String(error)}` })
  } finally {
    if (segmentInflight.get(key) === signature) segmentInflight.delete(key)
  }
}

/**
 * 选中 / 编辑自定义抠像时挂着：提示一变（点一下、框一下、撤销），停一下就重新识别参考帧。
 * 订阅模型状态：装好之后自动按 SAM 识别
 */
export function useCustomMatteSync(timelineId: string, node: Scene3dNode | null | undefined): void {
  const installed = useSamModel((state) => state.status?.installed === true)
  const known = useSamModel((state) => state.status !== null)
  const id = node?.type === 'customMatte' ? node.id : null
  const prompt = id ? mattePromptOf(node) : null
  const signature = prompt && hasMattePrompt(prompt) ? mattePromptKey(prompt) : ''
  const fresh = id ? maskKeyOf(strOf(node ?? undefined, 'smartMask', '')) === signature : true
  useEffect(() => {
    if (id && !known) void refreshSamStatus()
  }, [id, known])
  useEffect(() => {
    if (!id || !signature || fresh || !installed) return
    const timer = window.setTimeout(() => void segmentCustomMatte(timelineId, id), 150)
    return () => window.clearTimeout(timer)
  }, [timelineId, id, signature, fresh, installed])
}

/** 自定义抠像：参考帧上的提示往前、往后传播，每一帧重新分割主体（SAM 2.1 视频分割），逐帧遮罩写进工程缓存 */
export async function startCustomMatteTrack(timelineId: string, nodeId: string): Promise<void> {
  const key = footageJobKey(timelineId, nodeId)
  if (footageJobOf(key).busy && footageJobOf(key).busy !== 'segment') return
  let node = nodeOf(timelineId, nodeId)
  if (!node) return
  let prompt = mattePromptOf(node)
  if (!hasMattePrompt(prompt)) {
    patch(key, { error: true, message: '先点「在视口里选主体」，框一下或者在主体上点一下' })
    return
  }
  const signature = mattePromptKey(prompt)
  // 逐帧遮罩靠「提示签名 = 参考帧遮罩的签名」判断过没过期：先保证参考帧上是按这组提示识别的
  if (maskKeyOf(strOf(node, 'smartMask', '')) !== signature) {
    segmentDone.delete(key)
    await segmentCustomMatte(timelineId, nodeId)
    node = nodeOf(timelineId, nodeId)
    if (!node) return
    prompt = mattePromptOf(node)
    if (maskKeyOf(strOf(node, 'smartMask', '')) !== mattePromptKey(prompt)) {
      if (!footageJobOf(key).error) patch(key, { error: true, message: '参考帧上还没认出主体：在主体上点一下，或者框得紧一点' })
      return
    }
  }
  const project = useEditor.getState().project
  const target = footageClipOf(project, timelineId, nodeId, prompt.refFrame >= 0 ? prompt.refFrame : 0, ['video'])
  if ('error' in target) {
    patch(key, { error: true, message: target.error })
    return
  }
  const jobId = `s3dsam-${nodeId}-${Date.now().toString(36)}`
  const long = Math.max(target.asset.width ?? 0, target.asset.height ?? 0)
  patch(key, { busy: 'samTrack', progress: 0, message: '正在准备逐帧跟踪…', error: false })
  const stop = window.desktop.onSamTrackProgress((progress) => {
    if (progress.jobId !== jobId) return
    patch(key, { progress: progress.total > 0 ? progress.done / progress.total : 0, message: progress.message })
  })
  cancels.set(key, () => {
    void window.desktop.samCancel(jobId)
  })
  uiAction('scene3d', '自定义抠像跟踪开始', { 节点: nodeId, 素材: target.asset.name, 范围: [target.lo, target.hi] })
  try {
    const res = await window.desktop.samTrack({
      jobId,
      path: target.asset.path,
      assetId: target.asset.id,
      key: signature,
      refTime: Math.max(0, prompt.refTime),
      startSec: Math.max(0, target.lo),
      endSec: target.hi,
      fps: target.asset.nativeFps,
      aspect: target.aspect,
      prompt: samPromptFrom(prompt),
      maskLong: long > 0 ? Math.min(1024, long) : 1024
    })
    if (!res.ok) {
      if (res.missingModel) void refreshSamStatus()
      patch(key, { busy: null, progress: 0, error: !res.cancelled, message: res.cancelled ? '已取消跟踪' : `跟踪失败：${res.message}` })
      return
    }
    if (!nodeOf(timelineId, nodeId)) return
    editGraph(timelineId, '跟踪主体', (g) =>
      setParam(g, nodeId, 'roto', formatRotoRef({ v: 1, f: res.path, a: target.asset.id, k: signature, n: res.count, t0: res.t0, t1: res.t1, lost: res.lost }))
    )
    patch(key, {
      busy: null,
      progress: 1,
      error: false,
      message: `跟踪完成：${res.count} 帧，用时 ${(res.ms / 1000).toFixed(1)} 秒（${res.provider === 'dml' ? '显卡' : 'CPU'}）${res.lost ? `；${res.lost} 帧主体不在画面里（被挡住 / 出画），这几帧不抠出东西` : ''}`
    })
  } catch (error) {
    patch(key, { busy: null, progress: 0, error: true, message: `跟踪失败：${error instanceof Error ? error.message : String(error)}` })
  } finally {
    stop()
    cancels.delete(key)
  }
}

// ---------------------------------------------------------------- 平面跟踪（OpenCV）

/** 平面跟踪的区域（参考帧上的四角，源画面归一化）和它画在哪个素材时间上 */
export function planarRegionOf(source: Scene3dNode | null | undefined): { region: Quad | null; refTime: number } {
  const node = source ?? undefined
  return { region: parseQuad(strOf(node, 'region', '')), refTime: numAt(node, 'refTime', 0, -1) }
}

/** 平面跟踪的「前后几帧平均」（和合成里一样取整、夹住） */
export function planarSmoothOf(node: Scene3dNode | null | undefined): number {
  return Math.max(0, Math.min(30, Math.round(numAt(node ?? undefined, 'smooth', 0, 0))))
}

/** 这一帧区域在哪（源画面归一化）和状态：视口编辑层按它画框（素材时间不知道 = 参考帧上那四个角） */
export function planarQuadAt(node: Scene3dNode | null | undefined, srcTime: number | null, assetId: string | null): ReturnType<typeof planarMotionAt> {
  const { region } = planarRegionOf(node)
  return planarMotionAt(region, strOf(node ?? undefined, 'track', ''), strOf(node ?? undefined, 'trackAsset', ''), srcTime, assetId, planarSmoothOf(node))
}

/**
 * 在某一帧上改区域（视口里拖四个角）：跟踪过、这一帧算得出单应时，改的是平面上的「表面」—— 按单应的逆换回参考帧存，跟踪数据留着；
 * 没跟踪过（或者素材换了）、fresh（重新框一个）：这一帧当新的参考帧，旧的跟踪数据清掉
 */
export function setPlanarRegion(graph: Scene3d, nodeId: string, quad: Quad, srcTime: number, assetId: string | null, opts: { fresh?: boolean } = {}): Scene3d {
  const node = graph.nodes.find((item) => item.id === nodeId)
  if (!node || !quadValid(quad)) return graph
  const track = strOf(node, 'track', '')
  const motion = planarQuadAt(node, srcTime, assetId)
  const inverse = motion.H ? mat3Invert(motion.H) : null
  if (!opts.fresh && track && inverse && (motion.state === 'tracked' || motion.state === 'lost')) {
    const back = mapQuad(inverse, quad)
    if (quadValid(back)) return setParam(graph, nodeId, 'region', formatQuad(back))
  }
  let g = setParam(graph, nodeId, 'region', formatQuad(quad))
  g = setParam(g, nodeId, 'refTime', Number(srcTime.toFixed(4)))
  g = setParam(g, nodeId, 'track', undefined)
  g = setParam(g, nodeId, 'trackAsset', undefined)
  return g
}

function clampQuad(q: Quad): Quad {
  return q.map((v) => Math.max(-0.25, Math.min(1.25, v))) as Quad
}

/**
 * 平面跟踪：参考帧上的区域往前、往后逐帧跟（OpenCV Worker：特征点光流 + 单应，和剪辑页一样），结果写回参数（一步撤销）。
 * fromHere = 用播放头这一帧（区域先换到这一帧）当新的参考帧重跟
 */
export async function startPlanarTrack(timelineId: string, nodeId: string, frame: number, opts: { fromHere?: boolean } = {}): Promise<void> {
  const key = footageJobKey(timelineId, nodeId)
  if (footageJobOf(key).busy) return
  const project = useEditor.getState().project
  const target = footageClipOf(project, timelineId, nodeId, frame, ['video'])
  if ('error' in target) {
    patch(key, { error: true, message: target.error })
    return
  }
  const node = nodeOf(timelineId, nodeId)
  if (!node) return
  let { region, refTime } = planarRegionOf(node)
  if (!region) {
    patch(key, { error: true, message: '先点「在视口里框平面」，把四个角拖到平面的四个角上' })
    return
  }
  if (opts.fromHere || refTime < 0) {
    const motion = planarQuadAt(node, target.srcTime, target.asset.id)
    if (motion.quad) region = motion.quad
    refTime = target.srcTime
  }
  region = clampQuad(region)
  if (!quadValid(region)) {
    patch(key, { error: true, message: '区域不对（四个角折到一起了），重新框一下' })
    return
  }
  const tracker = strOf(node, 'tracker', 'perspective')
  const model = (['perspective', 'affine', 'similarity', 'translation'].includes(tracker) ? tracker : 'perspective') as CvTrackModel
  patch(key, { busy: 'track', progress: 0, message: '正在加载 OpenCV…', error: false })
  const job = cvTrack(
    window.desktop.toMediaUrl(target.asset.path),
    { kind: 'plane', model, refTime, startTime: Math.max(0, target.lo), endTime: target.hi, region: [...region] },
    (progress) =>
      patch(key, {
        progress: progress.total > 0 ? progress.done / progress.total : 0,
        message: `跟踪中 ${progress.done} / ${progress.total} 帧${progress.lost ? `（${progress.lost} 帧没跟上）` : ''}`
      })
  )
  cancels.set(key, job.cancel)
  uiAction('scene3d', '平面跟踪开始', { 节点: nodeId, 素材: target.asset.name, 范围: [target.lo, target.hi], 方式: model })
  try {
    const result = await job.promise
    if (!nodeOf(timelineId, nodeId)) return
    let lost = 0
    for (let i = 0; i < result.count; i += 1) lost += result.lost[i] ?? 0
    const finalRegion = region
    editGraph(timelineId, '平面跟踪', (g) => {
      let next = setParam(
        g,
        nodeId,
        'track',
        encodeTrack({ kind: 'plane', model: result.model, fps: result.fps, first: result.first, count: result.count, ref: result.ref, quads: result.quads, lost: result.lost })
      )
      next = setParam(next, nodeId, 'trackAsset', target.asset.id)
      next = setParam(next, nodeId, 'refTime', Number((result.ref / result.fps).toFixed(4)))
      return setParam(next, nodeId, 'region', formatQuad(finalRegion))
    })
    patch(key, {
      busy: null,
      progress: 1,
      error: false,
      message: `跟踪完成：${result.count} 帧${lost ? `，${lost} 帧没跟上（沿用相邻帧，框变橙色）` : '，全程跟上'}`
    })
  } catch (error) {
    const cancelled = error instanceof CvCancelled
    if (!cancelled) uiWarn('scene3d', '平面跟踪失败', { 节点: nodeId, detail: error instanceof Error ? error.message : String(error) })
    patch(key, { busy: null, progress: 0, error: !cancelled, message: cancelled ? '已取消跟踪' : `跟踪失败：${error instanceof Error ? error.message : String(error)}` })
  } finally {
    cancels.delete(key)
  }
}

/** 清掉跟踪数据（区域留着，回到参考帧上那四个角不动） */
export function clearPlanarTrack(timelineId: string, nodeId: string): void {
  editGraph(timelineId, '清除平面跟踪', (g) => setParam(setParam(g, nodeId, 'track', undefined), nodeId, 'trackAsset', undefined))
  patch(footageJobKey(timelineId, nodeId), { message: null, error: false, progress: 0 })
}

/** 逐帧遮罩引用（AI 抠像、自定义抠像跟踪过的） */
export function rotoOf(node: Scene3dNode | null | undefined): RotoRef | null {
  return parseRotoRef(strOf(node ?? undefined, 'roto', ''))
}
