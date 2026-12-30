import { isMattingEffectId } from '@kb/project-schema'
import {
  clipDurationFrames,
  clipEndFrame,
  clipIsPreviewHidden,
  clipVolumeAt,
  getTimeline,
  isEffectChainAsset,
  schemaWarnOnce,
  trackGroup,
  visualTrackKind,
  type Asset,
  type Clip,
  type CompoundRole,
  type Project,
  type Timeline,
  type Track,
  type TrackKind
} from '@kb/project-schema'
import { retimeMapping, type RetimeMapping } from './retime'
import { clipOpacityAt } from './picture'
export { clipOpacityAt, pictureAt } from './picture'
export { sliceRetimeSource } from './retime'
import {
  REVERSE_RATE_MAX,
  REVERSE_RATE_MIN,
  resolveSpeedCurve,
  speedAt,
  speedExtraFrames,
  type SpeedPoint
} from './speedCurve'

/**
 * 这个包里的函数**逐帧**跑（getLayersAtFrame 每帧一次，每帧遍历全部片段），
 * 所以只用 schemaWarnOnce：同一个片段的同一种问题只记一次，
 * 既能看出「谁没画出来」，又不会把日志冲掉。
 */
const CAT = 'graph:layers'
export {
  applyParamTracks,
  describeParamTracks,
  hasParamKeyframeAt,
  paramTrackAt,
  PARAM_EASES,
  shiftParamTracks,
  splitParamTracks,
  type ParamKeyframe,
  type ParamTracks
} from './paramTracks'

export type TimelineContext = {
  fps: number
  assets: Asset[]
  tracks: Timeline['tracks']
  clips: Clip[]
}

export type ResolvedLayer = {
  clip: Clip
  asset: Asset
  trackKind: TrackKind
  sourceTimeSec: number
  /**
   * 这一帧源素材的推进倍率（变速段里就是曲线上的速度值）。
   * 播放元素要按它设 playbackRate，否则元素按 1× 走、目标按 N× 走，画面会不停被拽回去。
   */
  speedRate: number
  /**
   * 这一层这一帧在**倒着**取源（被倒放效果压住）。
   *
   * 方向本身已经体现在 `sourceTimeSec` 里，这个标记是给取帧层用的：
   * 预热要往反方向预热（预热错方向 = 每帧白做两次解码还挤占串行队列），
   * 而且 `<video>` 路径靠 playbackRate 根本走不了倒放，需要能识别出来给提示。
   */
  reverse: boolean
  /** 音频流应处的源时间（已按音速/变速重定时） */
  audioTimeSec: number
  volume: number
  opacity: number
  audio: ClipAudioSettings
}

/**
 * 音频效果（修声工序）。全部「0 / 关位 = 不处理」，顺序固定，见 schema 里 `clip.audio` 的注释。
 * 预览与导出共用这一份钳制后的取值，避免两边各自解释参数。
 */
export type ClipAudioFx = {
  denoise: number
  gateDb: number
  highpassHz: number
  lowpassHz: number
  eqLowDb: number
  eqMidDb: number
  eqHighDb: number
  deEss: number
  compress: number
  reverb: number
  loudnessLufs: number
}

export type ClipAudioSettings = {
  /** 片段自身的音速（属性面板里的「音速」） */
  speed: number
  /** 音频流实际要用的播放倍率：变速段跟随时就是曲线上的速度 */
  rate: number
  pitch: number
  pan: number
  fadeInFrames: number
  fadeOutFrames: number
  fx: ClipAudioFx
}

/** 这条片段有没有任何音频效果要处理（全关时两条渲染链都直接跳过 FX） */
export function hasClipAudioFx(fx: ClipAudioFx): boolean {
  return (
    fx.denoise > 0.001 ||
    fx.gateDb > -99.5 ||
    fx.highpassHz > 0.5 ||
    (fx.lowpassHz > 0.5 && fx.lowpassHz < 19999) ||
    Math.abs(fx.eqLowDb) > 0.05 ||
    Math.abs(fx.eqMidDb) > 0.05 ||
    Math.abs(fx.eqHighDb) > 0.05 ||
    fx.deEss > 0.001 ||
    fx.compress > 0.001 ||
    fx.reverb > 0.001 ||
    fx.loudnessLufs < -0.5
  )
}

export function clipAudioSettings(clip: Clip): ClipAudioSettings {
  const audio = clip.audio
  const speed = Math.min(4, Math.max(0.25, audio?.speed ?? 1))
  const span = (value: number | undefined, lo: number, hi: number, fallback: number): number =>
    Math.min(hi, Math.max(lo, value ?? fallback))
  return {
    speed,
    rate: speed,
    pitch: Math.min(12, Math.max(-12, audio?.pitch ?? 0)),
    pan: Math.min(1, Math.max(-1, audio?.pan ?? 0)),
    fadeInFrames: Math.max(0, audio?.fadeInFrames ?? 0),
    fadeOutFrames: Math.max(0, audio?.fadeOutFrames ?? 0),
    fx: {
      denoise: span(audio?.denoise, 0, 1, 0),
      gateDb: span(audio?.gateDb, -100, 0, -100),
      highpassHz: span(audio?.highpassHz, 0, 400, 0),
      lowpassHz: span(audio?.lowpassHz, 0, 20000, 0),
      eqLowDb: span(audio?.eqLowDb, -18, 18, 0),
      eqMidDb: span(audio?.eqMidDb, -18, 18, 0),
      eqHighDb: span(audio?.eqHighDb, -18, 18, 0),
      deEss: span(audio?.deEss, 0, 1, 0),
      compress: span(audio?.compress, 0, 1, 0),
      reverb: span(audio?.reverb, 0, 1, 0),
      loudnessLufs: span(audio?.loudnessLufs, -40, 0, 0)
    }
  }
}

/** 片段淡入淡出的增益包络（1 表示不衰减）。 */
export function clipFadeGain(clip: Clip, frame: number): number {
  const audio = clip.audio
  if (!audio) return 1
  const duration = clipDurationFrames(clip)
  if (duration <= 0) return 1
  const elapsed = frame - clip.startFrame
  const fadeIn = Math.max(0, audio.fadeInFrames ?? 0)
  const fadeOut = Math.max(0, audio.fadeOutFrames ?? 0)
  let gain = 1
  const inTime = elapsed + (audio.fadeInOffsetFrames ?? 0)
  const outTime = duration - elapsed + (audio.fadeOutOffsetFrames ?? 0)
  if (fadeIn > 0 && inTime < fadeIn) gain = Math.min(gain, Math.max(0, inTime / fadeIn))
  if (fadeOut > 0 && outTime < fadeOut) gain = Math.min(gain, Math.max(0, outTime / fadeOut))
  return Math.min(1, gain)
}

export function asContext(project: Project, timelineId?: string): TimelineContext {
  const timeline = getTimeline(project, timelineId)
  return {
    fps: project.fps,
    assets: project.assets,
    tracks: timeline.tracks,
    clips: timeline.clips
  }
}

export {
  REVERSE_RATE_MAX,
  REVERSE_RATE_MIN,
  SPEED_AMOUNT_MAX,
  SPEED_AMOUNT_MIN,
  SPEED_PRESETS,
  SPEED_V_MAX,
  SPEED_V_MIN,
  clampSpeedV,
  parseSpeedCurve,
  resolveSpeedCurve,
  resolveSpeedPoints,
  speedPresetSmooth,
  speedAt,
  speedExtraFrames,
  speedPresetPoints,
  type SpeedPoint
} from './speedCurve'

function resolve(ctx: TimelineContext | Project, timelineId?: string): TimelineContext {
  return 'timelines' in ctx ? asContext(ctx, timelineId) : ctx
}

/**
 * 时间线的**界面**长度：内容结束帧，但至少 8 秒 —— 给时间线标尺和预览播放头留出可拖的空间。
 *
 * 导出不能用它：一条 5 秒的 MG 片子按它导出来是 8 秒，末尾凭空多 3 秒黑屏。导出用 `getContentEndFrame`。
 */
export function getTimelineDurationFrames(ctx: TimelineContext | Project, timelineId?: string): number {
  return Math.max(resolve(ctx, timelineId).fps * 8, getContentEndFrame(ctx, timelineId))
}

/** 内容真正结束的帧：最后一个片段的末尾（空时间线是 0）。导出总长按它算 */
export function getContentEndFrame(ctx: TimelineContext | Project, timelineId?: string): number {
  const view = resolve(ctx, timelineId)
  let max = 0
  for (const clip of view.clips) {
    max = Math.max(max, clipEndFrame(clip))
  }
  return max
}

/**
 * 变速段里的音频怎么处理：
 * - mute：静音（默认，最保险）
 * - keep：保留原音频，按原速播放（可能音画不同步）
 * - follow：音频跟着变速曲线一起快慢（音画同步变速）
 */
export type SpeedAudioMode = 'mute' | 'keep' | 'follow'

/**
 * 时间重定位效果的两种模式。
 *
 * 「变速」和「倒放」是同一类效果：都不画像素，只改下层画面这一帧该取素材的第几帧。
 * 所以它们共用一套窗口解析（压住哪段画面、多个叠加谁生效），只在算源帧那一步分叉。
 */
export type RetimeMode = 'speed' | 'reverse'

type SpeedWindow = {
  clip: Clip
  mode: RetimeMode
  /** speed 模式的曲线；reverse 模式为空数组 */
  points: SpeedPoint[]
  smooth: number
  /** reverse 模式的倒放倍率（1 = 原速倒放）；speed 模式恒为 1 */
  rate: number
  audioMode: SpeedAudioMode
  mapping?: RetimeMapping
}

function speedAudioModeOf(params: Record<string, unknown>): SpeedAudioMode {
  const raw = params.audioMode
  if (raw === 'follow' || raw === 'keep' || raw === 'mute') return raw
  // 兼容旧数据：只存了 muteAudio 开关
  return params.muteAudio === false ? 'keep' : 'mute'
}

/** 倒放没有 follow：音频无法实时反向播放，落进来只能按 keep 处理 */
function reverseAudioModeOf(params: Record<string, unknown>): SpeedAudioMode {
  return speedAudioModeOf(params) === 'keep' ? 'keep' : 'mute'
}

/** 变速效果片段（精确匹配，'fx-speedlines' 之类的不会被当成变速） */
function isSpeedEffect(asset: Asset | undefined): boolean {
  return Boolean(asset && asset.kind === 'effect' && asset.path === 'kb-effect:fx-speed')
}

/** 倒放效果片段 */
function isReverseEffect(asset: Asset | undefined): boolean {
  return Boolean(asset && asset.kind === 'effect' && asset.path === 'kb-effect:fx-reverse')
}

/** 时间重定位类效果（变速 / 倒放）。它们共用窗口解析 */
function isRetimeEffect(asset: Asset | undefined): boolean {
  return isSpeedEffect(asset) || isReverseEffect(asset)
}

/** 真正有源帧、可以被变速的画面层（贴纸 / 动效 / 转场 / 字幕 / 效果链不算） */
function isPictureClip(clip: Clip, asset: Asset | undefined): boolean {
  if (!clip.hasVideo || !asset) return false
  if (isEffectChainAsset(asset)) return false
  return (
    asset.kind !== 'effect' &&
    asset.kind !== 'sticker' &&
    asset.kind !== 'motion' &&
    asset.kind !== 'transition' &&
    asset.kind !== 'subtitle'
  )
}

/**
 * 「变速」「倒放」和别的效果一样是挂在下层画面上的：
 * 按引擎的 stack 顺序（轨道索引降序；同一轨道上效果排在画面之后）找到每个效果片段
 * 前面最近的一层画面，让它重定时。这样拖到哪条轨、压住哪段画面，就作用于哪段。
 *
 * 两种效果共用这一整套解析，包括「找不到目标」「多个压同一段时后者覆盖前者」的规则 ——
 * 于是倒放的摆放语义和变速完全对等。
 */
function speedWindowsAtFrame(
  view: TimelineContext,
  frame: number,
  trackIndex: Map<string, number>,
  assets: ReadonlyMap<string, Asset>
): Map<string, SpeedWindow> {
  const entries: Array<{ clip: Clip; asset: Asset; passthrough: boolean }> = []
  for (const clip of view.clips) {
    const track = view.tracks[trackIndex.get(clip.trackId) ?? -1]
    const asset = assets.get(clip.assetId)
    if (!track || !asset) continue
    if (!isRetimeEffect(asset) && !isPictureClip(clip, asset)) continue
    if (track.kind === 'audio' || track.kind === 'subtitle') continue
    if (clipIsPreviewHidden(clip, track, asset)) continue
    const duration = clipDurationFrames(clip)
    if (duration <= 0) continue
    if (frame < clip.startFrame || frame >= clip.startFrame + duration) continue
    entries.push({ clip, asset, passthrough: asset.kind === 'effect' || isEffectChainAsset(asset) })
  }
  entries.sort((a, b) => {
    const diff = (trackIndex.get(b.clip.trackId) ?? 0) - (trackIndex.get(a.clip.trackId) ?? 0)
    if (diff !== 0) return diff
    // 同一条轨道上：效果排在画面之后，所以它往下找目标时先找到同轨画面
    return Number(a.passthrough) - Number(b.passthrough)
  })
  const findTarget = (
    entries: Array<{ clip: Clip; asset: Asset; passthrough: boolean }>,
    effectIndex: number
  ): { clip: Clip; asset: Asset; passthrough: boolean } | null => {
    // 先往下找（和其它效果一致：作用于它后面的画面层）
    for (let prev = effectIndex - 1; prev >= 0; prev -= 1) {
      const target = entries[prev] as { clip: Clip; asset: Asset; passthrough: boolean }
      if (target.passthrough) continue
      if (!isPictureClip(target.clip, target.asset)) continue
      return target
    }
    // 找不到就往上兜一层：用户把变速片段放到素材相邻的轨道时也该生效
    for (let next = effectIndex + 1; next < entries.length; next += 1) {
      const target = entries[next] as { clip: Clip; asset: Asset; passthrough: boolean }
      if (target.passthrough) continue
      if (!isPictureClip(target.clip, target.asset)) continue
      return target
    }
    return null
  }
  const windows = new Map<string, SpeedWindow>()
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i] as { clip: Clip; asset: Asset; passthrough: boolean }
    if (!isRetimeEffect(entry.asset)) continue
    const reverse = isReverseEffect(entry.asset)
    const label = reverse ? '倒放' : '变速'
    const target = findTarget(entries, i)
    if (!target) {
      // 「效果片段拖上去了但完全没效果」的唯一原因：这一帧它上下都没有可作用的画面层
      schemaWarnOnce(`speed-notarget:${entry.clip.id}`, 'graph:speed', `${label}片段找不到可作用的画面层`, {
        效果片段: entry.clip.id,
        模式: label,
        trackId: entry.clip.trackId,
        帧: frame,
        同帧可见层: entries.map(
          (item) => `${item.asset.name}(${item.asset.kind}${item.passthrough ? ',穿透' : ''})`
        ),
        说明: `${label}要压在真实画面（视频/图片/复合画面层）上；贴纸、动效、转场、字幕、效果链都不算`
      })
      continue
    }
    const params = (entry.clip.effect?.params ?? {}) as Record<string, unknown>
    if (windows.has(target.clip.id)) {
      /**
       * 同一段画面被多个重定时效果压住：后者覆盖前者。
       * 变速 + 倒放叠在一起也走这条 —— 两套时间映射没法同时成立，
       * 与其定义一个用户猜不到的复合语义，不如只留一个并说清楚。
       */
      schemaWarnOnce(
        `speed-dup:${target.clip.id}`,
        'graph:speed',
        '同一段画面被多个变速/倒放片段压住，只有最后一个生效',
        { 画面片段: target.clip.id, 本次效果片段: entry.clip.id, 模式: label, 帧: frame }
      )
    }
    if (reverse) {
      const raw = Number(params.rate)
      windows.set(target.clip.id, {
        clip: entry.clip,
        mode: 'reverse',
        mapping: retimeMapping(entry.clip),
        points: [],
        smooth: 0,
        // 范围和 effects.ts 里 fx-reverse 的 rate 滑块同一份（speedCurve.ts 的 REVERSE_RATE_*）
        rate: Number.isFinite(raw) && raw > 0 ? Math.min(REVERSE_RATE_MAX, Math.max(REVERSE_RATE_MIN, raw)) : 1,
        audioMode: reverseAudioModeOf(params)
      })
      continue
    }
    const curve = resolveSpeedCurve(params)
    windows.set(target.clip.id, {
      clip: entry.clip,
      mode: 'speed',
      mapping: retimeMapping(entry.clip),
      points: curve.points,
      smooth: curve.smooth,
      rate: 1,
      audioMode: speedAudioModeOf(params)
    })
  }
  return windows
}

/**
 * 压在某个画面片段上的重定时窗口（变速或倒放），含它在时间线上的位置。
 *
 * `speedExtraFrames` 的积分表是按「效果片段自身的长度」建的，而进度也是从效果片段的
 * 起点算的，所以这两个值必须一起带出来，不能只给曲线。
 * 倒放同样需要 `startFrame` / `frames`：时间轴镜像是在这个窗口内做的。
 */
export type ClipSpeedWindow = {
  /** 效果片段在时间线上的起始帧 */
  startFrame: number
  /** 效果片段的长度（帧） */
  frames: number
  mode: RetimeMode
  points: SpeedPoint[]
  smooth: number
  /** reverse 模式的倒放倍率；speed 模式恒为 1 */
  rate: number
  audioMode: SpeedAudioMode
  mapping?: RetimeMapping
  spans?: ClipSpeedSpan[]
}

/**
 * A continuous interval where a speed effect targets this exact picture.
 * Keep the full effect interval too, since its curve does not restart when a
 * higher layer cuts in, or when a second effect ends.
 */
export type ClipSpeedSpan = ClipSpeedWindow & { from: number; to: number }

/** Build the same stack used in getLayersAtFrame at visibility boundaries,
 * avoiding a timeline scan per pixel in the waveform or per audio sample.
 */
export function speedSpansForTimeline(
  ctx: TimelineContext | Project,
  timelineId?: string
): Map<string, ClipSpeedSpan[]> {
  const view = resolve(ctx, timelineId)
  const out = new Map<string, ClipSpeedSpan[]>()
  if (!view.assets.some(isRetimeEffect)) return out
  const assets = new Map(view.assets.map(a => [a.id, a]))
  const trackIndex = new Map(view.tracks.map((track, index) => [track.id, index]))
  const events = new Map<number, { add: Clip[]; remove: Clip[] }>()
  const order = new Map<Clip, number>()
  const at = (frame: number) => {
    let change = events.get(frame)
    if (!change) {
      change = { add: [], remove: [] }
      events.set(frame, change)
    }
    return change
  }
  const effects = new Set<Clip>()
  for (const clip of view.clips) {
    const asset = assets.get(clip.assetId)
    const track = view.tracks[trackIndex.get(clip.trackId) ?? -1]
    if (!track || !asset || track.kind === 'audio' || track.kind === 'subtitle') continue
    if (clipEndFrame(clip) <= clip.startFrame || clipIsPreviewHidden(clip, track, asset)) continue
    if (isRetimeEffect(asset)) effects.add(clip)
    else if (!isPictureClip(clip, asset)) continue
    at(clip.startFrame).add.push(clip)
    at(clipEndFrame(clip)).remove.push(clip)
    order.set(clip, order.size)
  }
  if (!effects.size) return out
  const times = [...events.keys()].sort((a, b) => a - b)
  const active = new Set<Clip>()
  const last = new Map<string, Clip>()
  let count = 0
  for (let i = 0; i + 1 < times.length; i++) {
    const from = times[i], to = times[i + 1]
    const event = events.get(from)!
    for (const clip of event.remove) {
      active.delete(clip)
      if (effects.has(clip)) count--
    }
    for (const clip of event.add) {
      active.add(clip)
      if (effects.has(clip)) count++
    }
    if (!count) continue
    const clips = [...active].sort((a,b) => order.get(a)! - order.get(b)!)
    const windows = speedWindowsAtFrame({ ...view, clips }, from, trackIndex, assets)
    for (const [id, window] of windows) {
      const list = out.get(id) ?? []
      const prev = list[list.length - 1]
      if (prev && prev.to === from && last.get(id) === window.clip) prev.to = to
      else {
        const { clip, ...curve } = window
        list.push({ from, to, startFrame: clip.startFrame, frames: clipDurationFrames(clip), ...curve })
      }
      last.set(id, window.clip)
      out.set(id, list)
    }
  }
  return out
}

export function speedWindowsForTimeline(
  ctx: TimelineContext | Project,
  timelineId?: string
): Map<string, ClipSpeedWindow> {
  const result = new Map<string, ClipSpeedWindow>()
  for (const [id, spans] of speedSpansForTimeline(ctx, timelineId)) {
    const { from, to, ...window } = spans[0]
    if (spans.length > 1 || from !== window.startFrame || to !== window.startFrame + window.frames) {
      window.spans = spans
    }
    result.set(id, window)
  }
  return result
}

function activeSpeed(speed: ClipSpeedWindow | null, frame: number): ClipSpeedWindow | null {
  if (!speed) return null
  if (!speed.spans) return frame >= speed.startFrame && frame < speed.startFrame + speed.frames ? speed : null
  let lo = 0, hi = speed.spans.length - 1
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1, span = speed.spans[mid]
    if (frame < span.from) hi = mid - 1
    else if (frame >= span.to) lo = mid + 1
    else return span
  }
  return null
}

/**
 * 片段在某个时间线帧处，音频该取素材的第几帧。
 *
 * 和 `getLayersAtFrame` 里算 `audioFrame` 的那几行是同一套规则，抽出来是为了让波形绘制
 * 能按像素列复用。**改这里要同时改那边。**
 *
 * - 没被变速压住、或变速的音频模式不是 follow：按片段自己的音速走，
 *   `inFrame + local × audio.speed`（音速只作用在音频流上，不影响画面）。
 * - follow（音画同步变速）：音频跟画面走同一条曲线，源帧是
 *   `inFrame + local + ∫(v-1)dt`，而不是 `local × 某个固定倍率` ——
 *   最后一帧内仍可取音频采样，波形区间的右端点可以到素材末尾。
 * - 倒放：音频**不**跟着倒（没有实时反向音频通路），所以按普通音速走。
 *   倒放段默认是静音的，波形会被 `speedMutesAudioAt` 压平。
 *
 * `audioSpeed` 必须来自 `clipAudioSettings(clip).speed`（那里有权威的 0.25~4 夹取）。
 * 做成参数是为了避免逐列调用时每列都新建一个 settings 对象。
 */
export function clipAudioSourceFrame(
  clip: Clip,
  frame: number,
  speed: ClipSpeedWindow | null,
  audioSpeed: number,
  assetDurationFrames: number
): number {
  const local = frame - clip.startFrame
  speed = activeSpeed(speed, frame)
  if (
    !speed ||
    speed.mode !== 'speed' ||
    speed.audioMode !== 'follow'
  ) {
    return clip.inFrame + local * audioSpeed
  }
  const extra = speed.mapping?.extra(frame - speed.startFrame)
    ?? speedExtraFrames(speed.points, frame - speed.startFrame, speed.frames, speed.smooth)
  const sourceFrame = clip.inFrame + local + extra
  return Math.max(0, assetDurationFrames > 0 ? Math.min(sourceFrame, assetDurationFrames) : sourceFrame)
}

/**
 * 变速/倒放窗口是否在这一帧把音频静音了。
 *
 * 注意 `audioMode` 的默认值就是 `mute`（`speedAudioModeOf` 里 `muteAudio !== false`
 * 一律返回 mute），所以「加了变速或倒放的片段默认没声音」是常态，波形必须跟着变平 ——
 * 否则用户看到满格波形却听不到声音。
 */
export function speedMutesAudioAt(speed: ClipSpeedWindow | null, frame: number): boolean {
  return activeSpeed(speed, frame)?.audioMode === 'mute'
}

// Applied MODNet / BiRefNet clips point to baked alpha video. Resolve the
// original only on frames where no matching matte strip is active. A shared
// imported video may occur elsewhere in the timeline and must stay untouched.
function matteFallback(
  view: TimelineContext, clip: Clip, frame: number, strips: readonly Clip[],
  trackIndex: ReadonlyMap<string, number>, assets: ReadonlyMap<string, Asset>
) {
  const mapping = clip.matteSource
  if (mapping && mapping.mattedAssetId !== clip.assetId) return
  let original = mapping?.sourceAssetId
  let offset = mapping?.sourceInFrame
  for (const strip of strips) {
    const params = strip.effect?.params
    if (!params?.applied || params.mattedAssetId !== clip.assetId) continue
    if (!mapping) {
      // Legacy projects stored the link exclusively on the effect.
      if (frame < strip.startFrame || frame >= clipEndFrame(strip)) continue
      original = String(params.sourceAssetId ?? '')
      offset = Number(params.sourceInFrame)
    }
    if (frame < strip.startFrame || frame >= clipEndFrame(strip)) continue
    const track = view.tracks[trackIndex.get(strip.trackId) ?? -1]
    if (track && !track.fxHidden && !strip.hidden) return
  }
  if (!original || offset === undefined || !Number.isFinite(offset)) return
  const source = assets.get(original)
  if (!source || source.id === clip.assetId || (source.kind !== 'video' && source.kind !== 'image')) return
  return { asset: source, offset }
}

export function getLayersAtFrame(
  ctx: TimelineContext | Project,
  frame: number,
  timelineId?: string
): ResolvedLayer[] {
  const view = resolve(ctx, timelineId)
  const layers: ResolvedLayer[] = []
  const trackIndex = new Map(view.tracks.map((track, index) => [track.id, index]))
  // 先算这一帧每个「变速」效果压在谁身上（和别的效果一样作用于下层画面）
  const assets = new Map(view.assets.map(asset => [asset.id, asset]))
  // 同一帧只索引一次。拆成笔画后，一个可见画面就可能包含上万个片段。
  const audioTracks = new Set<string>()
  const matteStrips: Clip[] = []
  for (const current of view.clips) {
    if (current.hasAudio) audioTracks.add(current.trackId)
    const fx = current.effect?.id
    if (isMattingEffectId(fx)) matteStrips.push(current)
  }
  const speedWindows = view.assets.some(isRetimeEffect)
    ? speedWindowsAtFrame(view, frame, trackIndex, assets)
    : new Map<string, SpeedWindow>()
  for (const clip of view.clips) {
    if(clip.transitionStrip)continue // Composited once by the transition pass.
    const duration = clipDurationFrames(clip)
    if (duration <= 0) {
      // 长度为 0 的片段在时间线上看得见却永远画不出来（inFrame >= outFrame）
      schemaWarnOnce(`layer-zero:${clip.id}`, CAT, '片段长度为 0，永远不会出现在画面里', {
        clipId: clip.id,
        trackId: clip.trackId,
        in: clip.inFrame,
        out: clip.outFrame
      })
      continue
    }
    if (frame < clip.startFrame || frame >= clip.startFrame + duration) continue
    const track = view.tracks[trackIndex.get(clip.trackId) ?? -1]
    const asset = assets.get(clip.assetId)
    if (!track || !asset) {
      // 「时间线上有片段，预览里就是不出来」最常见的落点
      schemaWarnOnce(`layer-orphan:${clip.id}`, CAT, '片段的轨道或素材找不到，这一层被丢弃', {
        clipId: clip.id,
        缺失: [!track ? `轨道 ${clip.trackId}` : null, !asset ? `素材 ${clip.assetId}` : null].filter(Boolean),
        帧: frame,
        轨道数: view.tracks.length,
        素材数: view.assets.length
      })
      continue
    }
    if (clipIsPreviewHidden(clip, track, asset)) {
      // 不是故障，但「明明有片段却不显示」经常是这两个开关被点了，要能查到
      schemaWarnOnce(`layer-hidden:${clip.id}`, CAT, '片段被隐藏，不参与画面', {
        clipId: clip.id,
        素材: asset.name,
        原因: clip.hidden
          ? '片段自身被设为隐藏'
          : track.kind === 'subtitle'
            ? `字幕轨 ${track.name} 点了「隐藏」`
            : `轨道 ${track.name} 开了「隐藏效果」`,
        取消办法: clip.hidden ? '右键片段取消隐藏' : track.kind === 'subtitle' ? '再点一下轨道头的眼睛按钮' : '关掉轨道头的「隐藏效果」开关'
      })
      continue
    }
    const speed = speedWindows.get(clip.id) ?? null
    const reversing = speed?.mode === 'reverse'
    const speedFrames = speed ? clipDurationFrames(speed.clip) : 0
    const speedProgress = speed
      ? Math.min(1, Math.max(0, (frame - speed.clip.startFrame) / Math.max(1, speedFrames)))
      : 0
    const extraFrames = speed && !speed.mapping && !reversing
      ? speedExtraFrames(speed.points, frame - speed.clip.startFrame, speedFrames, speed.smooth)
      : 0
    let sourceFrame: number
    if (speed?.mapping) {
      const local = frame - speed.clip.startFrame
      // Align to source zero, which stays fixed when the underlying picture
      // is split or trimmed. Counting its new start alone applies the cut twice.
      const sourceZero = clip.startFrame - clip.inFrame
      const overlap = reversing ? Math.max(0, sourceZero - speed.clip.startFrame + speed.mapping.offset) : 0
      sourceFrame = clip.inFrame + frame - clip.startFrame + speed.mapping.extra(local) + overlap
    } else if (speed && reversing) {
      /**
       * 倒放：把效果窗口覆盖的那一段时间轴**镜像**过来。
       *
       * `headLocal` = 窗口起点落在宿主片段里的位置（效果片段可能比宿主更早开始，夹到 0）。
       * 于是窗口第一帧取这一段的最后一帧、最后一帧取第一帧：
       *   source = inFrame + headLocal + (窗口帧数 - 1 - 已过帧数) × rate
       * 不用负速度曲线来表达，理由见 effects.ts 里 fx-reverse 的说明。
       */
      const headLocal = Math.max(0, speed.clip.startFrame - clip.startFrame)
      const span = Math.max(1, speedFrames)
      const elapsed = Math.max(0, Math.min(span - 1, frame - speed.clip.startFrame))
      sourceFrame = clip.inFrame + headLocal + (span - 1 - elapsed) * speed.rate
    } else {
      sourceFrame = clip.inFrame + (frame - clip.startFrame) + extraFrames
    }
    /**
     * 变速/倒放把源用光了就停在边界帧，别让播放元素去 seek 一个不存在的帧。
     * 图片不夹：静帧不看源时间，动图（GIF）按源时间循环播放 —— 夹住的话变速段后半截动图就定住了。
     */
    // Video needs a frame index. The audio clock retains fractional samples
    // throughout the last frame, up to the exclusive end of the source.
    const followFrame = Math.max(0, asset.durationFrames > 0 ? Math.min(sourceFrame, asset.durationFrames) : sourceFrame)
    const stillKind = asset.kind === 'image'
    if (speed && !stillKind && asset.durationFrames > 0 && sourceFrame > asset.durationFrames - 1) {
      // 「快进变速的后半段画面定住不动了」= 素材帧被快进吃完了，只能停在最后一帧
      if (sourceFrame >= asset.durationFrames) {
        schemaWarnOnce(`speed-exhausted:${clip.id}`, 'graph:speed', '变速/倒放把素材帧用完了，画面停在最后一帧', {
          clipId: clip.id,
          素材: asset.name,
          模式: reversing ? '倒放' : '变速',
          素材总帧: asset.durationFrames,
          本该取帧: Math.round(sourceFrame),
          超出帧: Math.round(sourceFrame - (asset.durationFrames - 1)),
          效果片段: speed.clip.id,
          提示: '把效果片段缩短，或者给宿主片段留更长的源素材'
        })
      }
      sourceFrame = asset.durationFrames - 1
    }
    /**
     * 下界也要夹。
     *
     * 变速只会往前吃素材，所以原来只夹了上界；倒放是往 `inFrame` 方向走的，
     * 倒放片段比宿主前面留的余量长时会走到负帧 —— 取帧层的 `clampIndex` 会静默
     * 按第 0 帧返回，表现是「倒放前半段画面定住不动」，完全查不出原因。
     */
    if (speed && !stillKind && sourceFrame < 0) {
      schemaWarnOnce(`retime-underflow:${clip.id}`, 'graph:speed', '倒放走到了素材开头之前，画面停在第一帧', {
        clipId: clip.id,
        素材: asset.name,
        本该取帧: Math.round(sourceFrame),
        效果片段: speed.clip.id,
        提示: '把倒放片段缩短，或者把宿主片段的入点往后挪'
      })
      sourceFrame = 0
    }
    /**
     * `speedRate` 给播放元素的 playbackRate 用，必须是正数
     * （`applyRate` 会把非正值兜成 1）。倒放的方向不靠它表达，靠上面的 sourceFrame ——
     * 所以这里给倒放倍率的绝对值，让元素以相同的速度推进，画面方向由取帧决定。
     *
     * 这里**不夹**到浏览器的 playbackRate 范围（0.0625~16）：曲线可以到 SPEED_V_MAX（100×），
     * 超出元素能力的部分由预览引擎自己处理（applyRate 夹紧 + 超过 16× 改逐帧 seek），
     * 导出音频的 atempo 也要拿到真实倍率才能和画面对齐。
     */
    const speedRate = speed
      ? speed.mapping?.rate(frame - speed.clip.startFrame) ?? (reversing ? speed.rate : speedAt(speed.points, speedProgress, speed.smooth))
      : 1
    const audio = clipAudioSettings(clip)
    const followAudio = Boolean(speed) && speed?.audioMode === 'follow'
    /**
     * 音速只作用在音频流上：播放元素按 rate 前进，取帧目标也要按同一倍率推算。
     *
     * follow 时直接用上面已经算好（并已夹过素材边界）的 `sourceFrame`，不重新积分 ——
     * 这一帧的窗口判定已经由 `speedWindows.get(clip.id)` 做过了。
     * 时间线上按列画波形走的是 `clipAudioSourceFrame`，那边是同一套规则的另一种入口，
     * **两处要一起改**。
     */
    const audioFrame = followAudio
      ? followFrame
      : clip.inFrame + (frame - clip.startFrame) * audio.speed
    const bypass = clip.hasVideo && (clip.matteSource || asset.alpha)
      ? matteFallback(view, clip, frame, matteStrips, trackIndex, assets)
      : undefined
    const shift = bypass?.offset ?? 0
    layers.push({
      clip: bypass ? { ...clip, assetId: bypass.asset.id, inFrame: clip.inFrame + shift, outFrame: clip.outFrame + shift } : clip,
      asset: bypass?.asset ?? asset,
      trackKind: visualTrackKind(track, audioTracks),
      sourceTimeSec: (sourceFrame + shift) / view.fps,
      speedRate,
      reverse: reversing,
      audioTimeSec: (audioFrame + shift) / view.fps,
      volume:
        clipVolumeAt(clip, frame) *
        (speed && speed.audioMode === 'mute' ? 0 : 1) *
        clipFadeGain(clip, frame),
      opacity: clipOpacityAt(clip, frame),
      audio: { ...audio, rate: followAudio ? speedRate : audio.speed }
    })
  }
  layers.sort((a, b) => (trackIndex.get(b.clip.trackId) ?? 0) - (trackIndex.get(a.clip.trackId) ?? 0))
  return layers
}

export function getTopVideoLayer(
  ctx: TimelineContext | Project,
  frame: number,
  timelineId?: string
): ResolvedLayer | null {
  const layers = getLayersAtFrame(ctx, frame, timelineId).filter(
    (layer) =>
      layer.clip.hasVideo &&
      layer.trackKind !== 'audio' &&
      layer.asset.kind !== 'motion' &&
      layer.asset.kind !== 'effect' &&
      layer.asset.kind !== 'sticker' &&
      layer.asset.kind !== 'transition' &&
      layer.asset.kind !== 'subtitle' &&
      layer.trackKind !== 'subtitle'
  )
  return layers.at(-1) ?? null
}

export function getMotionLayers(
  ctx: TimelineContext | Project,
  frame: number,
  timelineId?: string
): ResolvedLayer[] {
  return getLayersAtFrame(ctx, frame, timelineId).filter((layer) => layer.asset.kind === 'motion')
}

export function getAudioLayers(
  ctx: TimelineContext | Project,
  frame: number,
  timelineId?: string
): ResolvedLayer[] {
  return getLayersAtFrame(ctx, frame, timelineId).filter((layer) => layer.clip.hasAudio)
}

export function sortedTrackClips(ctx: TimelineContext | Project, trackId: string, timelineId?: string): Clip[] {
  const view = resolve(ctx, timelineId)
  return view.clips.filter((clip) => clip.trackId === trackId).sort((a, b) => a.startFrame - b.startFrame)
}

// ── 素材位 ────────────────────────────────────────────────────────────

/** 能当素材的画面：图片、视频、复合片段（效果链复合片段是效果，不算） */
export function isMaterialAsset(asset: { kind: string; compoundRole?: CompoundRole }): boolean {
  return asset.kind === 'video' || asset.kind === 'image' || (asset.kind === 'compound' && !isEffectChainAsset(asset))
}

export type MaterialPick = { clip: Clip; asset: Asset; track: Track }

/**
 * 素材位的素材从哪来：和多轨分屏一样，素材就是时间线上的片段，不在属性面板里选图。
 *
 * 带素材位（image 参数）的视频效果 / 动效 / 贴纸，收的是**和它时间上重叠**的图片 / 视频 / 复合片段
 * （画面轨上、没被隐藏、没被 solo 挡掉），按轨道从下到上、同一条轨按先后排。
 * 口播主画面不算素材：最底下那条有画面的轨上的片段、有声音的最低一层画面，
 * 以及和它们同一个素材的片段；透明视频（抠像人像、透明 MG 场景）是叠加层也不算 ——
 * 抠像三明治复制到上层的那份换成了新的抠像素材，不排除就会被当成第 1 个素材位。
 *
 * 只看时间线、和当前帧无关：同一个包装从头到尾拿到的素材顺序不变，
 * 所以素材片段可以一段接一段地排在同一条轨上（每个词一段），第 N 段就进第 N 个素材位。
 */
export function materialClipsFor(ctx: TimelineContext | Project, pack: Clip, timelineId?: string): MaterialPick[] {
  const view = resolve(ctx, timelineId)
  // A shot still references the original numbered media slots, including earlier B-roll.
  const start = pack.startFrame - (pack.element ? pack.inFrame : 0)
  const end = pack.element ? start + pack.element.totalFrames : clipEndFrame(pack)
  const order = new Map(view.tracks.map((track, index) => [track.id, index]))
  const tracks = new Map(view.tracks.map((track) => [track.id, track]))
  const assets = new Map(view.assets.map((asset) => [asset.id, asset]))
  const solo = view.tracks.some((track) => track.solo && trackGroup(track.kind) === 'video')
  const picks: MaterialPick[] = []
  for (const clip of view.clips) {
    if (clip.id === pack.id || !clip.hasVideo || clip.startFrame >= end || clipEndFrame(clip) <= start) continue
    const track = tracks.get(clip.trackId)
    const asset = assets.get(clip.assetId)
    if (!track || !asset || trackGroup(track.kind) !== 'video' || (solo && !track.solo)) continue
    if (!isMaterialAsset(asset) || clipIsPreviewHidden(clip, track, asset)) continue
    picks.push({ clip, asset, track })
  }
  // 轨道数组里越靠后越在下面
  picks.sort((a, b) => (order.get(b.clip.trackId) ?? 0) - (order.get(a.clip.trackId) ?? 0) || a.clip.startFrame - b.clip.startFrame)
  // 讲解板、白卡讲解：素材按时间顺序进素材位，静音的 B-roll 不当口播
  // The screen replacement is fitted to a target below its strip. The
  // carrier can be an exactly matching silent clip and is never a source
  // for its own insert, even when the replacement contains dialogue.
  if(pack.effect?.id==='fx-track-screen'){
    const layer=order.get(pack.trackId)
    if(layer===undefined)return []
    return picks.filter(item=>(order.get(item.clip.trackId)??Infinity)<layer)
  }
  const board = pack.effect?.id === 'fx-er2-s3' || pack.effect?.id === 'fx-er2-s5' || pack.effect?.id === 'fx-er2-s6' || pack.effect?.id === 'fx-er2-s7' || pack.effect?.id === 'fx-er2-s8' || /^fx-er2-s(9|1[0-3])$/.test(pack.effect?.id ?? '') || /^fx-er1-s1[1-5]$/.test(pack.effect?.id ?? '') || pack.effect?.id === 'fx-er1-px-layout'
  const clean = pack.effect?.id === 'fx-er2-s1' || board
  /**
   * 哪一段是口播主画面（不当素材）。
   *
   * 原来的口径：最底下那条画面轨一律是口播；再加上「第一个有声的画面」。两处都会把真素材吞掉
   * （2026-11-28 用户反馈「明明有足够的视频和轨道，画面里却缺了视频」，tmp-audit/split-tracks/material-test.mjs 复现）：
   * - 口播的声音分离到了音频轨（视频片段自己没声了）：第一个有声的画面变成了某段 B-roll —— 它整段被当成口播剔掉；
   * - 效果只压在几条素材上、下面没有口播：最底下那条素材被当成口播剔掉，N 条素材只进 N−1 个位。
   *
   * 现在按「这段画面在说话」认口播：片段自己有声、声音分离出去了（有 detachedFromClipId 指着它的音频片段）、
   * 或者素材做过转写（有字幕的就是口播）；最底下那条还可以是「从效果条底下一直铺过去」的整段底片。
   * 最底轨认出是口播，就不再拿别的有声画面当口播（B-roll 大多自带环境声）；最底轨不是口播时，
   * 才去上面找口播（底下垫的是背景图 / 色块那种摆法），而那一段只凭「自带声音」的话还得盖满整个效果条。
   */
  const detachedFrom = new Set(view.clips.filter((clip) => clip.detachedFromClipId && clip.hasAudio && !clip.hasVideo).map((clip) => clip.detachedFromClipId as string))
  const audible = (item: MaterialPick): boolean => item.clip.hasAudio && (!board || (item.clip.volume > 0 && !item.asset.mgScene))
  const speaks = (item: MaterialPick): boolean =>
    detachedFrom.has(item.clip.id) || Boolean(item.asset.transcript?.words?.length) || audible(item)
  const covers = (item: MaterialPick): boolean => item.clip.startFrame <= start && clipEndFrame(item.clip) >= end
  const runsUnder = (item: MaterialPick): boolean => covers(item) && (item.clip.startFrame < start || clipEndFrame(item.clip) > end)
  const bottomTrack = picks[0]?.clip.trackId
  const onBottom = picks.filter((item) => item.clip.trackId === bottomTrack)
  /**
   * 插画叙事 说话的鱼（不出镜，整屏纸面）：效果条挂在一段「承载画面」上，承载画面正好盖住效果条、没有声音。
   * 按上面的口径它会被当成素材收进素材位，效果就找不到作用目标、整片黑屏（2026-12-01 审核图复现）。
   * 这个效果最底轨上盖满整条效果的那段就是承载画面，不当素材。
   */
  // 三维动效 风格21「AI 剪辑大测评」的整片舞台同理：最底下一条是盖满整片的纯黑承载画面（原片、成片都在上面的轨，带声音也不是口播）
  // 天际色卡的 matte 是可选项。没有透明层时，不要把正好铺满效果的静音底片当作 matte 收走。
  // A comparison layout uses a silent, full-length bottom image exactly as long as its effect.
  // Consuming it as slot 1 would leave every layer of the presentation without a target.
  const promoBase = pack.effect?.id.startsWith('fx-eb6-') && onBottom.some(item =>
    item.asset.kind === 'image' && /^promo-carrier(?:[-_.]|$)/i.test(item.asset.name) && covers(item))
  const carrierFx = promoBase || pack.effect?.id === 'fx-eb4-fish' || pack.effect?.id === 'fx-eb7-arena' || pack.effect?.id === 'fx-e11-grade' || pack.effect?.id.startsWith('fx-e10-vlog-') || pack.effect?.id.startsWith('fx-e10-ref-')
  // 手绘讲解台：最底轨上盖满整条效果的那段就是主画面（静音真人视频 + AI 配音，或没有真人时编排工具铺的垫底图），
  // 它没声音也没转写，按上面的口径会被当成素材收走，效果没有作用目标、整片黑屏（2026-12-08 效果图复现）
  const handMg = pack.effect?.id === 'fx-er2-s6'
  /**
   * 旅行影像 半长篇幅（fx-e10h-*）：口播常是静音真人素材 + AI 配音，素材比配音短时一段接一段重复铺。
   * 最底轨上这几段拼起来盖满效果条（允许两段之间留 2 帧缝）就是主画面；否则每一段都不「盖满」，会被当成素材收走、效果黑屏（2026-12-08 e2e 复现）
   */
  const halfLong = Boolean(pack.effect?.id.startsWith('fx-e10h-') || pack.effect?.id.startsWith('fx-e2t-') || pack.effect?.id.startsWith('fx-e2s-') || pack.effect?.id.startsWith('fx-e15-') || pack.effect?.id.startsWith('fx-e19-'))
  const bottomChained = (): boolean => {
    const spans = onBottom.map((item) => [item.clip.startFrame, clipEndFrame(item.clip)] as const).sort((a, b) => a[0] - b[0])
    let reach = start
    for (const [a, b] of spans) {
      if (a > reach + 2) return false
      reach = Math.max(reach, b)
      if (reach >= end) return true
    }
    return reach >= end
  }
  // 静音真人视频比配音短、循环铺了几段时，最底轨几段首尾相接一起盖满效果条也算
  const bottomCovers = (): boolean => {
    let reach = start
    for (const item of [...onBottom].sort((x, y) => x.clip.startFrame - y.clip.startFrame)) {
      if (item.clip.startFrame > reach + 1) break
      reach = Math.max(reach, clipEndFrame(item.clip))
    }
    return reach >= end - 1
  }
  /**
   * 静音真人视频 + AI 配音（通用）：配音是另一条带转写的音频，和效果条重叠；最底轨上的画面（可以几段首尾相接）盖满效果条，
   * 那就是口播主画面。素材自己没声、没转写，按「在说话」的口径会被当成素材收进素材位，效果找不到作用目标、整片黑屏
   * （2026-12-08 人物聚焦 / 2 风格套件用 pexels 无音频真人素材复现；上面几种效果原来是一个个单独补的）。
   */
  const voiceOver = view.clips.some((clip) => {
    if (clip.hasVideo || !clip.hasAudio || clip.startFrame >= end || clipEndFrame(clip) <= start) return false
    const asset = assets.get(clip.assetId)
    return Boolean(asset && asset.kind === 'audio' && asset.transcript?.words?.length)
  })
  // 剪辑前后对比的底轨就是原片；同一文件的另一个片段也可当成片，
  // 必须按轨道区分，否则时间线录屏会被挤到成片卡里。
  // Showreels loop the first work on the bottom lane. A silent video or image
  // is still the host. A second use of the same file in the gallery stays a slot.
  const reel = pack.effect?.id.startsWith('fx-eb6-') && typeof pack.effect.params?.heroes==='string'
  const compareBase = (pack.effect?.id === 'fx-eb6-compare' || reel) && onBottom.length > 0 && bottomChained()
  // These style decks use the lowest visible picture as their host. It may be a silent
  // video, a still, or consecutive edits. Reserving it keeps material selection from
  // consuming the only input, including when its length exactly matches the deck.
  const hostDeck = /^fx-eb(?:[12]-s\d+|[127]-kit)$/.test(pack.effect?.id ?? '')
  const deckBottom = hostDeck && bottomTrack !== undefined &&
    (order.get(bottomTrack) ?? -1) >= (order.get(pack.trackId) ?? Infinity) &&
    onBottom.some(item => !item.asset.alpha)
  // A generated B-roll sequence can fill its lane after gap packing. Explicit
  // story inputs must stay in the material list even when that lane now spans
  // the whole scene. Find the speaking clip on the remaining tracks instead.
  const story = (pack.effect?.id.startsWith('fx-e19-s'))
    ? String(pack.effect.params?.beats ?? '') : ''
  const storyInput = (item: MaterialPick): boolean => !!story && story.includes(JSON.stringify(item.asset.id))
  const bottomIsMain = !onBottom.some(storyInput) && (deckBottom || compareBase || onBottom.some((item) => speaks(item) || runsUnder(item) || ((carrierFx || handMg) && covers(item))) || (handMg && onBottom.length > 0 && bottomCovers()) || (halfLong && onBottom.length > 0 && bottomChained())
    || (voiceOver && onBottom.length > 0 && onBottom.every((item) => item.asset.kind === 'video' && !item.asset.alpha) && bottomCovers()))
  const bottom = bottomIsMain ? bottomTrack : undefined
  const main = new Set(bottomIsMain && !compareBase ? onBottom.map((item) => item.asset.id) : [])
  if (!bottomIsMain) {
    const voiced = picks.find(
      (item) => !storyInput(item) && (detachedFrom.has(item.clip.id) || Boolean(item.asset.transcript?.words?.length) || (audible(item) && covers(item)))
    )
    if (voiced) main.add(voiced.asset.id)
  }
  // 节奏预告 的镜内视频可能自带环境声，透明前景也可能是视频。明确绑定的片段优先于口播推断。
  const usesExplicitSlots = pack.effect?.id.startsWith('fx-e11-') || pack.effect?.id === 'fx-eb7-arena' || pack.effect?.id.startsWith('fx-er1-s8-') || pack.effect?.id.startsWith('fx-er1-s10-') || pack.effect?.id.startsWith('fx-e10-vlog-') || pack.effect?.id.startsWith('fx-e10-ref-')
  // 口播2 的独立动效也可以逐路指定片段，尤其是透明三维转台和抠像视频。
  // 限定到实际绑定的片段，没被选中的透明前景继续走独立叠加。
  const slotParams = pack.motion && /^e19-(show|film)-/.test(pack.motion.id) ? pack.motion.params : usesExplicitSlots ? pack.effect?.params : undefined
  const bound = slotParams ? new Set(Object.values(slotParams).flatMap((value) => {
    const id = materialClipIdOf(value)
    return id ? [id] : []
  })) : null
  // The frenzy tool lays down an original plate and a second copy carrying
  // the matte. Consuming either as optional B-roll removes the actual subject
  // from the effect stack (the entire frame used to turn black).
  if (pack.effect?.id === 'fx-eb5-frenzy') {
    const linked = new Set(String(pack.effect.params?.__frenzyClips ?? '').split(',').filter(Boolean))
    if (!picks.some(p=>linked.has(p.clip.id))) {
      // Legacy/manual strips may have no links. Keep the nearest underlying
      // picture and its matching original, including an alpha-over-photo pair.
      const below = picks.filter(p=>(order.get(p.track.id) ?? -1) > (order.get(pack.trackId) ?? -1))
      const host = below.at(-1)
      if (host) {
        linked.add(host.clip.id)
        const under = below.at(-2)
        if (under && (host.asset.alpha || host.asset.id === under.asset.id)) linked.add(under.clip.id)
      }
    }
    return picks.filter(p=>!linked.has(p.clip.id) && p.asset.alpha !== true)
  }
  // 透明视频最后才剔：口播本身是透明视频（预先抠好的人像）时，最底轨的判定不能被它带偏
  const materials = picks.filter((item) => {
    // 口播2 的透明道具和渲染转台按显式素材 ID 收入画面。其他透明层仍走普通叠加轨。
    if (storyInput(item)) return true
    const overlay = item.asset.kind === 'video' && item.asset.alpha && !(clean && item.asset.mgScene)
    return bound?.has(item.clip.id) || ((bottom === undefined || item.clip.trackId !== bottom) && !main.has(item.asset.id) && !overlay)
  })
  // 规整律动的 @N 按时间顺序编号，与临时分配的素材轨无关。
  return clean ? materials.sort((a, b) => a.clip.startFrame - b.clip.startFrame) : materials
}

/**
 * 素材分给哪个素材位：空着的位按定义顺序依次拿素材。
 * 参数里已经写了图片路径的位（旧工程、AI 直接填的图）照用那张图，不占素材。
 */
const MATERIAL_TOKEN_PREFIX = 'kb-material:'

export function materialClipIdOf(value: unknown): string | undefined {
  return typeof value === 'string' && value.startsWith(MATERIAL_TOKEN_PREFIX) ? value.slice(MATERIAL_TOKEN_PREFIX.length) : undefined
}

export function assignMaterialSlots(
  keys: readonly string[],
  stored: Record<string, unknown> | undefined,
  picks: readonly MaterialPick[]
): Map<string, MaterialPick> {
  const out = new Map<string, MaterialPick>()
  const bound = new Set(keys.map((key) => materialClipIdOf(stored?.[key])).filter(Boolean))
  const available = picks.filter((pick) => !bound.has(pick.clip.id))
  let next = 0
  for (const key of keys) {
    const raw = stored?.[key]
    const boundId = materialClipIdOf(raw)
    if (boundId) {
      const pick = picks.find((item) => item.clip.id === boundId)
      if (pick) out.set(key, pick)
      continue
    }
    if (typeof raw === 'string' && raw.trim()) continue
    const pick = available[next]
    // 自动填充的素材用完了，后面的素材位仍可能已经手动绑定。
    if (!pick) continue
    out.set(key, pick)
    next += 1
  }
  return out
}
