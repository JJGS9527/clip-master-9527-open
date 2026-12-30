import {
  clipEndFrame,
  clipVolumeAt,
  sliceAudioFades,
  compoundChildIdOfAsset,
  getTimeline,
  schemaLog,
  audioSoloActive,
  trackPlaysAudio,
  type Clip,
  type Project,
  type Timeline
} from '@kb/project-schema'
import {
  SPEED_V_MAX,
  SPEED_V_MIN,
  clipAudioSettings,
  speedExtraFrames,
  speedSpansForTimeline,
  type ClipSpeedSpan,
  getLayersAtFrame,
  hasClipAudioFx,
  type ClipAudioFx
} from '@kb/composition-graph'
import type { ExportSettings } from './settings'

/**
 * 时间线音频混音计划。
 *
 * ## 为什么必须有这一层
 *
 * 原来的导出只把「主视频轨片段自带的那条音频流」重编码一遍。也就是说：配乐、配音、
 * 音效、分离出去的音频、音量包络、淡入淡出、声像、音调、变速 —— 全部只存在于预览里，
 * 成品是另一回事。这不是「效果差一点」，而是导出的音频和用户听到的压根不是同一个东西。
 *
 * ## 增益怎么算：直接拿预览那份逐帧函数采样
 *
 * 不重新实现一套「音量关键帧 + 淡入淡出 + 变速静音」的规则，而是**按时间采样
 * `getLayersAtFrame`**，把它算出的 `volume` 拿来当包络。好处很直接：
 * 预览听到的和导出写出的走的是同一份代码，不会出现「两边各对一半」的漂移。
 * 代价是每个片段要多跑几十次图层解析 —— 一次性开销，完全值得。
 *
 * 变速跟随按画面使用的源帧积分自适应分段。每段单独定位源时间，
 * 交界处用短交叠缓解声级断层。原速、静音区间继续用实际轨道边界。
 */

/** 音量包络最多留几个采样点。表达式太长会被 ffmpeg 的解析器拖慢，也不好排查。 */
const MAX_ENVELOPE_POINTS = 48

/** 包络采样的时间间隔上限（秒）。短片段会自动更密。 */
const ENVELOPE_STEP_SEC = 0.05

/** 复合片段展开的最大深度，和导出计划保持一致。 */
const MAX_COMPOUND_DEPTH = 6

/** 增益差小于这个值就认为「没变化」，可以把采样点合并掉。 */
const GAIN_EPSILON = 0.004

/**
 * 每段音频首尾的**接缝斜坡**长度（秒）。
 *
 * ## 为什么必须有
 *
 * 粗剪把一条口播切成 N 段之后，这 N 段在成品里是 N 个**硬切**。硬切处波形不连续
 * （上一段的最后一个采样和下一段的第一个采样之间有一个跳变），听起来就是一声咔嗒。
 * 段数越多越脏 —— 剪了 40 个气口就是 40 声咔嗒。
 *
 * 常规剪辑软件的办法是在剪切点加交叉淡化。但那需要两侧都有**真实的音频余量**
 * （handles）：片段被精确修到最后一个采样时，淡化没东西可混，
 * Resolve 会拿静音去填，反而变成更明显的电平跌落。
 *
 * 而且 ffmpeg 的 `acrossfade` 是**双输入**滤镜，对这里的 N 路 `amix` 拓扑很难套用
 * （而且两侧过短时它会把时长算成 0，整段变空）。
 *
 * 所以取一个不需要 handles、不改拓扑的办法：**每段自己的首尾各加一个极短的淡入淡出**。
 * 5ms 在 48kHz 下是 240 个采样，短到听不出是淡化，但足以把跳变磨平。
 *
 * ## 为什么是 qsin 而不是线性
 *
 * `qsin`（四分之一正弦）是等功率曲线，中点是 −3dB；线性曲线的中点是 −6dB。
 * 相邻两段各自淡化时，等功率曲线叠起来感知音量才是平的。用线性（或 ffmpeg 的
 * 默认 `tri`）会在每个接缝处留下一个可听的音量凹陷。
 */
const SEAM_RAMP_SEC = 0.005

export type AudioEnvelopePoint = {
  /** 相对**片段在成品时间轴上的起点**的秒数 */
  atSec: number
  gain: number
}

export type AudioMixClip = {
  /** 诊断用的可读名字 */
  label: string
  inputPath: string
  /** 从源文件第几秒开始读 */
  sourceStartSec: number
  /** 从源文件读多长 */
  sourceDurationSec: number
  /** 放到成品时间轴的第几秒 */
  timelineStartSec: number
  /** 在成品时间轴上占多长 */
  timelineDurationSec: number
  /** 增益包络（至少一个点）。只有一个点且 gain 恒定时会被编译成静态 volume */
  envelope: AudioEnvelopePoint[]
  /** 声像 -1（全左）~ 1（全右） */
  pan: number
  /** 音调偏移（半音） */
  pitch: number
  /** 时长倍率：2 = 快一倍。已合成音速与变速跟随 */
  tempo: number
  /** 音频效果（修声工序）。全关时不产生任何滤镜 */
  fx?: ClipAudioFx
  /**
   * 这一路从哪来。'clipSound' = 动效 / 贴纸自带的声音（缓存里合成的 wav，不是素材）：
   * 文件不在了主进程会跳过这一路并提醒（清了缓存就会这样），素材缺文件则照旧让导出失败、不能悄悄少一路声音。
   */
  origin?: 'clipSound'
  /** false = 首尾不加接缝斜坡（分组混音的一组：里面每一路已经各自加过了，再加一层会把接缝处压低一点） */
  seamRamp?: false
  overlap?: { fadeInSec: number; fadeOutSec: number }
}

export type AudioMixPlan = {
  clips: AudioMixClip[]
  sampleRate: number
  channels: 1 | 2
  /** 成品音频总长（秒） */
  totalSec: number
  /**
   * 整条混音在成品末尾淡出多少秒（0 / 不给 = 不淡出）。
   *
   * 导出截在画面结束处、而配乐其实还没完时用：不淡出的话最后一帧声音戛然而止，
   * 比黑屏配乐好一点，但听着像播放器卡了。
   */
  endFadeSec?: number
  /** 需要让用户知道的近似与取舍 */
  notes: string[]
}

function isPlayableAudioAsset(path: string): boolean {
  // 复合片段、字幕、内置效果/贴纸/转场/动效都不是磁盘上的音频文件
  return !path.startsWith('kb-')
}

/**
 * 轨道是否发声：和预览同一口径（project-schema trackPlaysAudio）。
 * 以前这里自己写一份：独一条音视频 / 画面轨就把配乐、配音全静音了，而且独了的轨点了静音照样出声 —— 和预览听到的不一样。
 */
function trackAudible(timeline: Timeline, trackId: string): boolean {
  return trackPlaysAudio(
    timeline.tracks.find((item) => item.id === trackId),
    audioSoloActive(timeline.tracks, timeline.clips)
  )
}

/**
 * 采样一个片段在成品时间轴上的增益包络。
 *
 * `outerGainAt` 是外层（复合片段宿主）的增益函数：嵌套时两层包络要相乘，
 * 否则给复合片段整体做的淡出在成品里不会生效。
 */
function sampleEnvelope(
  project: Project,
  timelineId: string,
  clip: Clip,
  startFrame: number,
  endFrame: number,
  frameOffset: number,
  outerGainAt: (timelineSec: number) => number
): AudioEnvelopePoint[] {
  const fps = Math.max(1, project.fps)
  const spanFrames = Math.max(1, endFrame - startFrame)
  const spanSec = spanFrames / fps
  const wanted = Math.min(
    MAX_ENVELOPE_POINTS,
    Math.max(2, Math.ceil(spanSec / ENVELOPE_STEP_SEC) + 1)
  )
  const raw: AudioEnvelopePoint[] = []
  for (let i = 0; i < wanted; i += 1) {
    // 末点取 endFrame-1：endFrame 已经是片段之外，采到的 volume 是 0，会让尾巴凭空多一段淡出
    const frame = startFrame + Math.min(spanFrames - 1, Math.round((i * (spanFrames - 1)) / (wanted - 1)))
    const layers = getLayersAtFrame(project, frame, timelineId)
    const hit = layers.find((layer) => layer.clip.id === clip.id)
    const outerSec = (frame + frameOffset) / fps
    const gain = (hit ? hit.volume : 0) * outerGainAt(outerSec)
    raw.push({ atSec: Number(((frame - startFrame) / fps).toFixed(4)), gain: Number(gain.toFixed(4)) })
  }
  // 压掉中间那些「和左右都一样」的点：静态音量的片段最后只剩一个点，编译成 volume=N
  const out: AudioEnvelopePoint[] = []
  for (let i = 0; i < raw.length; i += 1) {
    const prev = out[out.length - 1]
    const next = raw[i + 1]
    if (
      prev &&
      next &&
      Math.abs(raw[i].gain - prev.gain) < GAIN_EPSILON &&
      Math.abs(next.gain - raw[i].gain) < GAIN_EPSILON
    ) {
      continue
    }
    out.push(raw[i])
  }
  if (out.length === 1) return out
  // 首尾一定要留住，否则整段淡入会被压成静态值
  return out
}

/**
 * 音频倍率夹到变速曲线的范围（SPEED_V_MIN~SPEED_V_MAX，0.05~100）。NaN / 非正数按 1× 处理：
 * 那只可能是上游数据坏了，按原速导出比把整段读成 0 秒强。
 */
function clampTempo(rate: number): number {
  if (!Number.isFinite(rate) || rate <= 0) return 1
  return Math.min(SPEED_V_MAX, Math.max(SPEED_V_MIN, rate))
}

type AudioPiece = {
  from: number
  to: number
  source: number
  tempo: number
  rampIn: number
  rampOut: number
}

/**
 * Approximate the same cumulative source position used by the picture, not
 * the arithmetic mean of a few instantaneous rates. Each segment starts at
 * its own source position, so rounding or atempo latency cannot accumulate.
 */
function timePieces(
  clip: Clip, start: number, end: number, spans: ClipSpeedSpan[],
  fps: number, assetFrames: number
): AudioPiece[] {
  const pieces: AudioPiece[] = []
  const normalSpeed = clipAudioSettings(clip).speed
  const ordinary = (from: number, to: number) => {
    if (from >= to) return
    pieces.push({ from, to, source: clip.inFrame + (from - clip.startFrame) * normalSpeed,
      tempo: normalSpeed, rampIn: 0, rampOut: 0 })
  }
  let cursor = start
  for (const speed of spans) {
    if (speed.audioMode === 'keep' || speed.to <= start || speed.from >= end) continue
    const from = Math.max(start, speed.from), to = Math.min(end, speed.to)
    ordinary(cursor, from)
    cursor = to
    if (speed.audioMode !== 'follow' || speed.mode !== 'speed') continue
    const pos = (f: number): number => clip.inFrame + f - clip.startFrame +
      (speed.mapping?.extra(f - speed.startFrame)
        ?? speedExtraFrames(speed.points, f - speed.startFrame, speed.frames, speed.smooth))
    const divide = (a: number, b: number, x: number, y: number): void => {
      if (a >= b || assetFrames > 0 && x >= assetFrames) return
      const length = b - a
      const rate = (y - x) / length
      // Test every integer frame, including speed ramps shorter than 1/4
      // of the interval. Averages at the midpoint can miss symmetric waves.
      if (length >= 2) {
        const tolerance = Math.max(0.12, 0.008 * fps * Math.min(1, rate))
        for (let step = 1; step < length; step++) {
          const drift = Math.abs(pos(a + step) - (x + step * rate))
          if (drift > tolerance) {
            const mid = a + Math.floor(length / 2)
            const z = pos(mid)
            divide(a, mid, x, z)
            divide(mid, b, z, y)
            return
          }
        }
      }
      const tail = assetFrames > 0 && y > assetFrames ? a + (assetFrames - x) / rate : b
      if (tail > a) pieces.push({ from: a, to: tail, source: x,
        tempo: clampTempo(rate), rampIn: 0, rampOut: 0 })
    }
    divide(from, to, pos(from), pos(to))
  }
  ordinary(cursor, end)
  // Short overlapping handles prevent gaps at time-stretch boundaries.
  // A mute or a jump in source time is a hard boundary, never bleed across it.
  for (let i = 1; i < pieces.length; i++) {
    const a = pieces[i - 1], b = pieces[i]
    if (a.to !== b.from || Math.abs(a.source + (a.to - a.from) * a.tempo - b.source) > 0.001) continue
    const frames = Math.min(0.012 * fps, (a.to - a.from) / 4, (b.to - b.from) / 4, b.source / b.tempo)
    if (frames > 0) a.rampOut = b.rampIn = frames
  }
  return pieces
}

function emitTimedMix(
  ctx: CollectContext, timelineId: string, clip: Clip, label: string, path: string,
  from: number, to: number, frameOffset: number, outerGainAt: (time: number) => number,
  spans: ClipSpeedSpan[], assetFrames: number
): void {
  const { project } = ctx
  const fps = Math.max(1, project.fps)
  const settings = clipAudioSettings(clip)
  const pieces = timePieces(clip, from, to, spans, fps, assetFrames)
  for (const segment of pieces) {
    const { tempo, rampIn, rampOut } = segment
    const envelope = sampleEnvelope(project, timelineId, clip, segment.from, Math.ceil(segment.to), frameOffset, outerGainAt)
    if (envelope.every(p => p.gain <= GAIN_EPSILON)) continue
    const duration = (segment.to - segment.from + rampIn + rampOut) / fps
    const source = Math.max(0, (segment.source - rampIn * tempo) / fps)
    const left = rampIn / fps
    // atempo operates on overlapping windows. Feed a short trailing handle,
    // then trim exactly to the timeline sample count before mixing.
    const tail = Math.abs(tempo - 1) > 0.0001 ? Math.max(0.06, tempo * 0.06) : 0
    ctx.out.push({
      label, inputPath: path, sourceStartSec: source,
      sourceDurationSec: duration * tempo + tail,
      timelineStartSec: (segment.from + frameOffset - rampIn) / fps,
      timelineDurationSec: duration,
      tempo, pitch: settings.pitch, pan: settings.pan, fx: settings.fx,
      envelope: left && envelope.length > 1
        ? [{ atSec: 0, gain: envelope[0].gain }, ...envelope.map(p => ({ ...p, atSec: p.atSec + left }))]
        : envelope,
      overlap: { fadeInSec: 2 * left, fadeOutSec: 2 * rampOut / fps }
    })
  }
}

type CollectContext = {
  project: Project
  settings: ExportSettings
  notes: string[]
  out: AudioMixClip[]
}

function collectFromTimeline(
  ctx: CollectContext,
  timelineId: string,
  /** 子时间线帧 → 成品时间轴帧 的平移量 */
  frameOffset: number,
  /** 只收这个成品时间轴范围内的内容（用于宿主片段的裁剪） */
  visibleFromFrame: number,
  visibleToFrame: number,
  outerGainAt: (timelineSec: number) => number,
  depth: number
): void {
  const { project } = ctx
  const timeline = getTimeline(project, timelineId)
  const fps = Math.max(1, project.fps)
  const speedSpans = speedSpansForTimeline(project, timelineId)

  for (const clip of timeline.clips) {
    // 动效 / 贴纸自带的声音（clip.sound）：它不是素材文件，是挂在片段上的一段 wav，单独收一路
    if (clip.sound?.path && clip.sound.durationSec > 0) {
      collectClipSound(ctx, timelineId, timeline, clip, frameOffset, visibleFromFrame, visibleToFrame, outerGainAt)
    }
    if (!clip.hasAudio) continue
    if (clip.hidden) continue
    if (!trackAudible(timeline, clip.trackId)) continue
    const asset = project.assets.find((item) => item.id === clip.assetId)
    if (!asset) continue

    // 片段在成品时间轴上的可见范围
    const absStart = Math.max(visibleFromFrame, clip.startFrame + frameOffset)
    const absEnd = Math.min(visibleToFrame, clipEndFrame(clip) + frameOffset)
    if (absEnd <= absStart) continue
    // 落回子时间线自身的帧号（采样 getLayersAtFrame 要用它）
    const localStart = absStart - frameOffset
    const localEnd = absEnd - frameOffset

    if (asset.kind === 'compound') {
      if (depth >= MAX_COMPOUND_DEPTH) {
        ctx.notes.push(`复合片段「${asset.name}」嵌套过深，其中的音频未导出`)
        continue
      }
      const childId = compoundChildIdOfAsset(asset)
      const child = childId ? project.timelines.find((item) => item.id === childId) : undefined
      if (!child) {
        ctx.notes.push(`复合片段「${asset.name}」的子时间线已丢失，其中的音频未导出`)
        continue
      }
      // 宿主片段自身的增益（含它的关键帧与淡入淡出）要传给子时间线的内容
      const hostEnvelope = sampleEnvelope(
        project,
        timelineId,
        clip,
        localStart,
        localEnd,
        frameOffset,
        outerGainAt
      )
      const hostStartSec = absStart / fps
      const hostGainAt = (timelineSec: number): number =>
        gainAtFromEnvelope(hostEnvelope, timelineSec - hostStartSec)
      /**
       * 子时间线始终从 0 帧开始，宿主片段的 in/out 就是它的可见窗口。
       * 所以子时间线帧 f 落在成品时间轴的 f + (clip.startFrame - clip.inFrame) + frameOffset。
       */
      collectFromTimeline(
        ctx,
        child.id,
        frameOffset + clip.startFrame - clip.inFrame,
        absStart,
        absEnd,
        hostGainAt,
        depth + 1
      )
      continue
    }

    if (!isPlayableAudioAsset(asset.path)) continue
    const spans = speedSpans.get(clip.id)
    if (spans?.some(s => s.audioMode !== 'keep' && s.from < localEnd && s.to > localStart)) {
      emitTimedMix(ctx, timelineId, clip, asset.name, asset.path, localStart, localEnd, frameOffset, outerGainAt,
        spans, asset.durationFrames)
      continue
    }

    const envelope = sampleEnvelope(project, timelineId, clip, localStart, localEnd, frameOffset, outerGainAt)
    // 整段都是静音（轨道被静音、变速设了静音、音量关键帧压到 0）就别往命令行里塞一路输入
    if (envelope.every((point) => point.gain <= GAIN_EPSILON)) {
      /**
       * 静音的声轨不进混音图，但必须留痕。
       *
       * 「导出后某条配乐没声音」的原因几乎都在这里：轨道静音图标忘了关、
       * solo 在别的轨道上、音量关键帧被拖到了 0、变速段设了「静音」。
       * 不记的话用户只能逐条试。
       */
      schemaLog('info', 'export:audio', `「${asset.name}」整段静音，不进混音`, {
        clipId: clip.id,
        trackId: clip.trackId,
        成品位置秒: Number((absStart / fps).toFixed(2)),
        片段音量: clip.volume,
        有音量关键帧: Boolean(clip.volumeKeyframes?.length),
        轨道静音: timeline.tracks.find((track) => track.id === clip.trackId)?.muted ?? false,
        有solo轨: timeline.tracks.some((track) => track.solo),
        可能原因: '轨道被静音 / solo 在别的轨道 / 音量关键帧压到 0 / 变速段设了静音'
      })
      ctx.notes.push(`「${asset.name}」整段是静音的，成品里听不到它`)
      continue
    }

    const audio = clipAudioSettings(clip)
    const tempo = audio.speed
    const headFrames = localStart - clip.startFrame
    /**
     * 源读取范围。
     *
     * 倍率要乘进去：成品上占 1 秒、倍率 2× 的段落，需要从源里读 2 秒。
     * 漏了这一步会出现「后半段没声音」—— 因为源读短了。
     */
    const timelineDurationSec = (absEnd - absStart) / fps
    const sourceStartSec = (clip.inFrame + headFrames * (audio?.speed ?? 1)) / fps
    const sourceDurationSec = timelineDurationSec * tempo

    ctx.out.push({
      label: asset.name,
      inputPath: asset.path,
      sourceStartSec: Math.max(0, sourceStartSec),
      sourceDurationSec: Math.max(0.01, sourceDurationSec),
      timelineStartSec: absStart / fps,
      timelineDurationSec: timelineDurationSec,
      envelope,
      pan: Math.min(1, Math.max(-1, audio?.pan ?? 0)),
      pitch: Math.min(12, Math.max(-12, audio?.pitch ?? 0)),
      // 源时长和时间伸缩沿用预览中同一条音速。
      tempo: Number(clampTempo(tempo).toFixed(4)),
      // 钳制口径只有一份（composition-graph），预览和导出都读它
      fx: clipAudioSettings(clip).fx
    })
  }
}

/**
 * 动效 / 贴纸自带的声音（clip.sound）。
 *
 * 和预览引擎同一套口径（engine.ts 的 clipSoundVoices）：从片段**起点**开始读这段 wav（不看 inFrame，
 * 动画时间也是这么算的），读到片段结束或声音结束为止；片段音量、音量关键帧、淡入淡出、声像、修声照常生效。
 */
function collectClipSound(
  ctx: CollectContext,
  timelineId: string,
  timeline: Timeline,
  clip: Clip,
  frameOffset: number,
  visibleFromFrame: number,
  visibleToFrame: number,
  outerGainAt: (timelineSec: number) => number
): void {
  const sound = clip.sound
  if (!sound?.path || clip.hidden || !trackAudible(timeline, clip.trackId)) return
  const { project } = ctx
  const fps = Math.max(1, project.fps)
  const soundEnd = clip.startFrame + Math.floor(sound.durationSec * fps)
  const absStart = Math.max(visibleFromFrame, clip.startFrame + frameOffset)
  const absEnd = Math.min(visibleToFrame, Math.min(clipEndFrame(clip), soundEnd) + frameOffset)
  if (absEnd <= absStart) return
  const localStart = absStart - frameOffset
  const localEnd = absEnd - frameOffset
  const name = `${project.assets.find((item) => item.id === clip.assetId)?.name ?? '动效'}的声音`
  const envelope = sampleEnvelope(project, timelineId, clip, localStart, localEnd, frameOffset, outerGainAt)
  if (envelope.every((point) => point.gain <= GAIN_EPSILON)) {
    ctx.notes.push(`「${name}」整段是静音的，成品里听不到它`)
    return
  }
  const timelineDurationSec = (absEnd - absStart) / fps
  ctx.out.push({
    label: name,
    inputPath: sound.path,
    sourceStartSec: Math.max(0, (localStart - clip.startFrame) / fps),
    sourceDurationSec: Math.max(0.01, timelineDurationSec),
    timelineStartSec: absStart / fps,
    timelineDurationSec: timelineDurationSec,
    envelope,
    pan: Math.min(1, Math.max(-1, clip.audio?.pan ?? 0)),
    pitch: 0,
    tempo: 1,
    fx: clipAudioSettings(clip).fx,
    origin: 'clipSound'
  })
}

/** 从采样包络里线性插值取某个时刻的增益。 */
function gainAtFromEnvelope(envelope: AudioEnvelopePoint[], atSec: number): number {
  if (!envelope.length) return 0
  if (envelope.length === 1) return envelope[0].gain
  if (atSec <= envelope[0].atSec) return envelope[0].gain
  const last = envelope[envelope.length - 1]
  if (atSec >= last.atSec) return last.gain
  for (let i = 1; i < envelope.length; i += 1) {
    const a = envelope[i - 1]
    const b = envelope[i]
    if (atSec <= b.atSec) {
      const span = b.atSec - a.atSec
      if (span <= 0) return b.gain
      return a.gain + ((b.gain - a.gain) * (atSec - a.atSec)) / span
    }
  }
  return last.gain
}

/**
 * Audio-only planning view. Connecting unchanged, adjacent slices of one
 * recording lets FFmpeg keep one decoder, gain sampler and filter history.
 * Starting a new decoder on a transparent picture cut would insert two
 * anti-click ramps and re-quantize the local gain curve.
 */
function joinedRecording(left:Clip,right:Clip):Clip|undefined {
  if(left.assetId!==right.assetId||left.trackId!==right.trackId||
    clipEndFrame(left)!==right.startFrame||left.outFrame!==right.inFrame||
    left.volume!==right.volume||left.hasVideo!==right.hasVideo||
    left.transitionOut||right.transitionIn||left.transition||right.transition||
    left.audio?.speed&&left.audio.speed!==1||right.audio?.speed&&right.audio.speed!==1)return
  const a=clipAudioSettings(left),b=clipAudioSettings(right)
  if(a.pan!==b.pan||a.pitch!==b.pitch||JSON.stringify(a.fx)!==JSON.stringify(b.fx))return
  const at=clipEndFrame(left)
  if(Math.abs(clipVolumeAt(left,at)-clipVolumeAt(right,at))>1e-8)return
  if(!!left.volumeKeyframes?.length!==!!right.volumeKeyframes?.length)return
  const audio=left.audio||right.audio?{
    ...(left.audio??right.audio!),fadeInFrames:a.fadeInFrames,fadeOutFrames:b.fadeOutFrames,
    fadeInOffsetFrames:left.audio?.fadeInOffsetFrames,fadeOutOffsetFrames:right.audio?.fadeOutOffsetFrames
  }:undefined
  const merged={...left,outFrame:right.outFrame,transitionOut:right.transitionOut,audio}
  const len=at-left.startFrame
  // Reject a manually added ramp or fade on either side of the seam.
  for(const clip of [left,right]){
    const expected=sliceAudioFades(merged,clip.startFrame-left.startFrame,clipEndFrame(clip)-clip.startFrame)
    for(const k of ['fadeInFrames','fadeOutFrames','fadeInOffsetFrames','fadeOutOffsetFrames'] as const)
      if((clip.audio?.[k]??0)!==(expected?.[k]??0))return
  }
  if(left.volumeKeyframes?.length&&right.volumeKeyframes?.length){
    merged.volumeKeyframes=[
      ...left.volumeKeyframes.filter(k=>k.frame<len),
      {frame:len,value:clipVolumeAt(right,at)},
      ...right.volumeKeyframes.filter(k=>k.frame>0).map(k=>({...k,frame:k.frame+len}))
    ]
  }
  return merged
}

function continuousRecordings(project:Project):Project {
  const eligible=new Set(project.assets.filter(asset=>asset.kind==='video'||asset.kind==='audio').map(asset=>asset.id))
  const timing=new Set(project.assets.filter(a=>a.path==='kb-effect:fx-speed'||a.path==='kb-effect:fx-reverse').map(a=>a.id))
  const timelines=project.timelines.map(tl=>{
    if(tl.clips.some(c=>timing.has(c.assetId)))return tl
    const runs=new Map<string,Clip[]>()
    for(const c of tl.clips){
      if(!c.splitOrigin||!c.hasAudio||c.hidden||!eligible.has(c.assetId)||c.sound?.path)continue
      const k=c.trackId+'|'+c.splitOrigin
      const group=runs.get(k)??[]
      group.push(c)
      runs.set(k,group)
    }
    const map=new Map<string,Clip|null>()
    for(const run of runs.values()){
      if(run.length<2)continue
      run.sort((a,b)=>a.startFrame-b.startFrame)
      let previous=run[0]
      for(const current of run.slice(1)){
        const merged=joinedRecording(previous,current)
        if(!merged){previous=current;continue}
        map.set(merged.id,merged)
        map.set(current.id,null)
        previous=merged
      }
    }
    if(!map.size)return tl
    return {...tl,clips:tl.clips.flatMap(c=>map.has(c.id)?map.get(c.id)??[]:c)}
  })
  return timelines.some((tl,i)=>tl!==project.timelines[i])?{...project,timelines}:project
}

export function planAudioMix(
  project: Project,
  settings: ExportSettings,
  timelineId: string | undefined,
  totalFrames: number
): AudioMixPlan {
  project=continuousRecordings(project)
  const timeline = getTimeline(project, timelineId)
  const fps = Math.max(1, project.fps)
  const ctx: CollectContext = { project, settings, notes: [], out: [] }
  collectFromTimeline(ctx, timeline.id, 0, 0, Math.max(1, totalFrames), () => 1, 0)
  ctx.out.sort((a, b) => a.timelineStartSec - b.timelineStartSec)

  const plan: AudioMixPlan = {
    clips: ctx.out,
    sampleRate: settings.audioSampleRate,
    channels: settings.audioChannels,
    totalSec: totalFrames / fps,
    notes: [...new Set(ctx.notes)]
  }
  schemaLog('info', 'export:audio', '音频混音计划已生成', {
    时间线: timeline.name,
    声轨数: plan.clips.length,
    总长秒: plan.totalSec,
    采样率: plan.sampleRate,
    声道: plan.channels,
    有包络的声轨: plan.clips.filter((item) => item.envelope.length > 1).length,
    变速声轨: plan.clips.filter((item) => Math.abs(item.tempo - 1) > 0.01).length,
    移调声轨: plan.clips.filter((item) => item.pitch !== 0).length,
    声像偏移声轨: plan.clips.filter((item) => Math.abs(item.pan) > 0.001).length,
    提示: plan.notes
  })
  /**
   * 逐条声轨的明细。
   *
   * 混音是一张 filter_complex 大图，出问题时（某条声音没了、位置不对、音量不对）
   * 光看那一长串滤镜是没法读的。这里把每一路的「从源的哪一段读、放到成品的哪一段、
   * 增益怎么变」摊平记一遍，和 ffmpeg 命令行能一一对上。
   */
  for (const [index, item] of plan.clips.entries()) {
    schemaLog('debug', 'export:audio', `声轨 ${index}：${item.label}`, {
      源: item.inputPath,
      源区间秒: `${item.sourceStartSec} + ${item.sourceDurationSec}`,
      成品区间秒: `${item.timelineStartSec} + ${item.timelineDurationSec}`,
      增益:
        item.envelope.length === 1
          ? item.envelope[0].gain
          : `包络 ${item.envelope.length} 点（${item.envelope[0].gain} → ${item.envelope[item.envelope.length - 1].gain}）`,
      倍率: item.tempo,
      移调半音: item.pitch || undefined,
      声像: item.pan || undefined
    })
  }
  if (!plan.clips.length) {
    schemaLog('warn', 'export:audio', '这条时间线没有可导出的音频，成品会是无声的', {
      时间线: timeline.name,
      有音频流的片段数: timeline.clips.filter((clip) => clip.hasAudio).length,
      说明: '可能是轨道被静音、solo 在别的轨道上，或者音量被关键帧压到了 0'
    })
  }
  return plan
}

// ---------------------------------------------------------------------------
// 编译成 ffmpeg 参数
// ---------------------------------------------------------------------------

/** '0.5' 这种小数在 ffmpeg 表达式里要用点号，locale 无关地格式化。 */
function num(value: number, digits = 4): string {
  return Number(value.toFixed(digits)).toString()
}

/**
 * 把采样包络编译成 `volume` 滤镜的表达式。
 *
 * ffmpeg 的表达式没有 lerp，只能嵌 if：
 * `if(lt(t,T1), g0+(g1-g0)*(t-T0)/(T1-T0), if(lt(t,T2), ..., gN))`
 *
 * ## `tempo` 这个参数为什么必须有
 *
 * 包络的 `atSec` 是按**成品时间轴**采的（0 ~ timelineDurationSec），
 * 而 `volume` 排在 `atempo` **之前** —— 那时滤镜链上的 `t` 还是**源时间轴**的，
 * 跨度是 `timelineDurationSec × tempo`。
 *
 * 所以 2× 快放的片段，如果直接用成品时间轴的断点，听到的会是 `envelope(2τ)`：
 * 1 秒的淡入变成半秒、后面每个关键帧都整体前移。把断点乘上 tempo 换算到源时间轴，
 * 经过 atempo 压缩后才会落回正确的成品时刻。
 *
 * （为什么不把 volume 放到 atempo 之后？那样 `t` 就是成品时间轴，看着更简单 ——
 * 但 atempo 会引入自己的延迟与重采样，`eval=frame` 的表达式在它后面求值的时间基准
 * 没有明确保证。乘一个常数换算是确定的。）
 */
function envelopeExpr(envelope: AudioEnvelopePoint[], tempo: number): string | null {
  if (envelope.length <= 1) return null
  const scale = Math.max(0.0001, tempo)
  const at = (point: AudioEnvelopePoint): number => point.atSec * scale
  let expr = num(envelope[envelope.length - 1].gain)
  for (let i = envelope.length - 1; i >= 1; i -= 1) {
    const a = envelope[i - 1]
    const b = envelope[i]
    const span = Math.max(0.0001, at(b) - at(a))
    const segment = `${num(a.gain)}+(${num(b.gain - a.gain)})*(t-${num(at(a))})/${num(span)}`
    expr = `if(lt(t,${num(at(b))}),${segment},${expr})`
  }
  return expr
}

/**
 * atempo 每级只用 0.5~2，串联到目标倍率。例如 3× = atempo=2 → atempo=1.5，
 * 100× = 6 级 atempo=2（64×）→ atempo=1.5625，0.05× = 4 级 atempo=0.5 → atempo=0.8。
 *
 * 为什么不直接写一级 atempo=100：随包的 FFmpeg（n8.1.2）单级确实接受 0.5~100（老版本只到 2），
 * 但官方文档写明 tempo > 2 时是**跳过**采样而不是混合，语音会断断续续；下限 0.5 则所有版本都一样。
 * 每级不超过 2 在任何版本上都合法、音质也最好，代价只是多几个滤镜节点。
 *
 * 级数按 |log2(tempo)| 现算。原来写死最多 6 级：64× 以上剩下的倍率被静默丢掉，
 * 音频读了 100× 的源时长却只压缩 64×，成品里这段音频比画面长、后面整体错位。
 */
function tempoChain(tempo: number): string[] {
  const out: string[] = []
  if (!Number.isFinite(tempo) || tempo <= 0) return out
  // 每级至少把剩余倍率的 log2 缩小 1（最后一级收尾），+2 是给浮点误差留的余量
  const maxStages = Math.ceil(Math.abs(Math.log2(tempo))) + 2
  let remain = tempo
  let guard = 0
  while (Math.abs(remain - 1) > 0.001 && guard < maxStages) {
    const step = remain > 1 ? Math.min(2, remain) : Math.max(0.5, remain)
    out.push(`atempo=${num(step)}`)
    remain /= step
    guard += 1
  }
  if (Math.abs(remain - 1) > 0.001) {
    // 按上面的级数算法不会走到这里；真走到了说明倍率数据异常，记下来而不是悄悄少压一截
    schemaLog('warn', 'export:audio', 'atempo 串联没能收敛到目标倍率，这段音频会和画面错位', {
      目标倍率: tempo,
      已串联: out.length,
      剩余倍率: Number(remain.toFixed(4))
    })
  }
  return out
}

/**
 * 移调：改音调不改时长。
 *
 * 做法是「改采样率把音调抬上去 → 重采样回目标采样率 → 用 atempo 把时长拉回来」。
 * 不用 rubberband：那是可选组件，本项目的 LGPL 构建里没有，硬写会 Unknown filter。
 */
function pitchChain(semitones: number, sampleRate: number): string[] {
  if (!semitones) return []
  const ratio = Math.pow(2, semitones / 12)
  return [
    `asetrate=${Math.round(sampleRate * ratio)}`,
    `aresample=${sampleRate}`,
    ...tempoChain(1 / ratio)
  ]
}

/**
 * 音频效果（修声工序）编译成 ffmpeg 滤镜。
 *
 * 顺序固定，和预览侧（`preview-engine/mixer.ts` 的 `applyVoiceFx`）保持一致，
 * 并且按「先清噪、再整形、最后控动态」的常规修声顺序排：
 *   降噪 → 噪声门 → 高通 → 低通 → 三段EQ → 去齿音 → 压缩 → 混响 → 响度标准化
 *
 * 几个选型理由：
 * - 降噪用 `afftdn` 而不是 `arnndn`：arnndn 必须外挂 `.rnnn` 模型文件，本项目没有随包
 *   分发这类模型，写上去就是 `Unable to load model` 直接导出失败。afftdn 是频域减噪，
 *   不需要任何外部文件，对口播底噪足够。
 * - 混响用 `aecho` 多抽头近似：这个 LGPL 构建里没有专门的 reverb 滤镜，
 *   真卷积混响要 `afir` + IR 文件（同样是外部文件问题）。
 * - 参数一律走 `num()` 格式化：某些 locale 下 `toString()` 会输出逗号小数点，
 *   ffmpeg 会把它当成参数分隔符然后解析失败。
 */
function fxChain(fx: ClipAudioFx | undefined, sampleRate: number): string[] {
  if (!fx || !hasClipAudioFx(fx)) return []
  const steps: string[] = []
  if (fx.denoise > 0.001) {
    // nr 是减噪量(dB)，nf 是噪声底(dB)。口播上 12~24dB 已经很明显，再往上会有水声感
    const nr = 6 + fx.denoise * 18
    const nf = -20 - fx.denoise * 30
    steps.push(`afftdn=nr=${num(nr, 2)}:nf=${num(nf, 2)}:tn=1`)
  }
  if (fx.gateDb > -99.5) {
    // agate 的 threshold 是线性幅度，不是 dB
    const threshold = Math.min(1, Math.max(0, 10 ** (fx.gateDb / 20)))
    steps.push(`agate=threshold=${num(threshold, 6)}:ratio=4:attack=6:release=180:makeup=1`)
  }
  if (fx.highpassHz > 0.5) steps.push(`highpass=f=${num(fx.highpassHz, 1)}`)
  if (fx.lowpassHz > 0.5 && fx.lowpassHz < 19999) steps.push(`lowpass=f=${num(fx.lowpassHz, 1)}`)
  // 三段的频点/带宽要和预览的 Biquad 对齐（lowshelf 180 / peaking 1.2k Q0.9 / highshelf 5k）
  if (Math.abs(fx.eqLowDb) > 0.05) {
    steps.push(`equalizer=f=180:t=q:w=0.7:g=${num(fx.eqLowDb, 2)}`)
  }
  if (Math.abs(fx.eqMidDb) > 0.05) {
    steps.push(`equalizer=f=1200:t=q:w=0.9:g=${num(fx.eqMidDb, 2)}`)
  }
  if (Math.abs(fx.eqHighDb) > 0.05) {
    steps.push(`equalizer=f=5000:t=q:w=0.7:g=${num(fx.eqHighDb, 2)}`)
  }
  if (fx.deEss > 0.001) {
    // deesser 的 i 是强度 0~1；同时按预览那样在 6.5kHz 压一刀，两边听感才对得上
    steps.push(`deesser=i=${num(fx.deEss, 3)}:m=0.5:f=0.5`)
    steps.push(`equalizer=f=6500:t=q:w=3.2:g=${num(-fx.deEss * 14, 2)}`)
  }
  if (fx.compress > 0.001) {
    const threshold = 10 ** ((-6 - fx.compress * 24) / 20)
    const ratio = 1 + fx.compress * 7
    steps.push(
      `acompressor=threshold=${num(threshold, 6)}:ratio=${num(ratio, 2)}:attack=5:release=180:makeup=${num(10 ** ((fx.compress * 6) / 20), 3)}`
    )
  }
  if (fx.reverb > 0.001) {
    // 两个抽头（47ms / 113ms），衰减跟强度走。out_gain 补回一点被分摊掉的干声
    const decay = 0.18 + fx.reverb * 0.32
    steps.push(`aecho=${num(1 - fx.reverb * 0.35, 3)}:${num(0.45 + fx.reverb * 0.3, 3)}:47|113:${num(decay, 3)}|${num(decay * 0.6, 3)}`)
  }
  if (fx.loudnessLufs < -0.5) {
    // 单趟 loudnorm 只能近似（两趟才准），但导出是单趟管道，够用且不会把电平搞爆
    steps.push(`loudnorm=I=${num(fx.loudnessLufs, 1)}:TP=-1.5:LRA=11`)
    /**
     * loudnorm 的动态模式会把输出升到 192kHz（它内部 4 倍过采样测真峰值）。
     * 后面的 `atrim=end_sample` / `adelay=NS` 全是按 plan.sampleRate 数采样的，
     * 不降回去的话这一段会被截成原长的 1/4、落点也错位。
     */
    steps.push(`aresample=${sampleRate}`)
  }
  return steps
}

/** 声像。-1 全左、1 全右，中间按等功率分配。 */
function panFilter(pan: number, channels: 1 | 2): string | null {
  if (channels === 1 || Math.abs(pan) < 0.001) return null
  // 等功率：左右增益平方和恒定，扫过中间时音量不会凹下去
  const angle = ((pan + 1) / 2) * (Math.PI / 2)
  const left = Math.cos(angle)
  const right = Math.sin(angle)
  return `pan=stereo|c0=${num(left)}*c0|c1=${num(right)}*c1`
}

export type AudioMixArgs = {
  /** ffmpeg 的输入参数（按 plan.clips 顺序） */
  inputs: string[]
  /** filter_complex 的内容 */
  filterComplex: string
  /** 混音结果的输出标签 */
  outLabel: string
}

/**
 * 编译整张混音图。
 *
 * 顺序很关键：`volume`（包络）→ `pan` → 移调 → `atempo` → `atrim` → `afade` → `adelay`。
 * - volume 必须在 atempo 之前：atempo 会压缩滤镜链上的 t。代价是包络的断点要先按
 *   tempo 换算到源时间轴（见 envelopeExpr），否则变速片段的淡入淡出位置会错；
 * - atrim 在 atempo 之后：那时时间轴已经是成品时间轴，采样数才能直接用成品时长算；
 * - afade（接缝斜坡）在 atrim 之后、adelay 之前：要贴着**这一段自己**的首尾，
 *   adelay 会在前面塞静音，放到它后面淡入就落在静音上了。见 SEAM_RAMP_SEC；
 * - adelay 必须在最后：它给的是成品时间轴上的起始位置。
 *
 * 位置与长度一律用**采样数**（`adelay=NS` / `atrim=end_sample=N`）而不是秒/毫秒：
 * 毫秒只有 1ms 分辨率，而 30fps 的帧位置是 33.333ms 的倍数，两处独立取整会让
 * 相邻两段在接缝上重叠或空出最多 1ms —— 每个粗剪接缝一声杂音。
 *
 * 每一路只 `atrim` 不 `apad`：总长由最后 `[mix]` 上的 `apad,atrim` 统一兜住，
 * 而 amix 默认 `duration=longest`，不会因为某一路先结束就提前收尾。
 */
/**
 * master=false：分组混音的一组（见 splitAudioMixPlan）—— 不限幅、不整体淡出，只补齐到这一组的总长；
 * 限幅和淡出留给最后把几组再混一次的那一步，不然每组各自限一次幅，叠起来的电平和一次混完不一样。
 */
export function buildAudioMixArgs(plan: AudioMixPlan, opts: { master?: boolean } = {}): AudioMixArgs | null {
  const master = opts.master !== false
  if (!plan.clips.length) return null
  const inputs: string[] = []
  const chains: string[] = []
  const labels: string[] = []

  plan.clips.forEach((clip, index) => {
    inputs.push(
      '-ss',
      num(clip.sourceStartSec, 7),
      '-t',
      num(clip.sourceDurationSec, 7),
      '-i',
      clip.inputPath
    )
    const steps: string[] = []
    // 统一成目标采样率与声道数，后面所有滤镜的行为才是可预期的
    steps.push(`aformat=sample_fmts=fltp:sample_rates=${plan.sampleRate}:channel_layouts=${plan.channels === 1 ? 'mono' : 'stereo'}`)
    /**
     * 先把时间戳归零。
     *
     * 输入级 `-ss` 一般已经把 PTS 归零了，但这取决于容器与解复用器 —— 不显式归零的话，
     * 下面 `volume` 表达式里的 `t` 有可能从素材的原始时间开始算，
     * 于是整条音量包络会整体偏移（听起来像「淡入淡出的位置不对」）。
     */
    steps.push('asetpts=PTS-STARTPTS')
    /**
     * 音频效果排在音量包络**之前**：降噪、噪声门、压缩都是按信号电平判决的，
     * 放在包络之后会让它们去追一段已经被淡入淡出改过电平的信号 ——
     * 淡入的头几百毫秒会被门限判成静音直接掐掉。
     */
    steps.push(...fxChain(clip.fx, plan.sampleRate))
    // 断点要按 tempo 换算到源时间轴：volume 排在 atempo 之前，那时 t 还没被压缩
    const expr = envelopeExpr(clip.envelope, clip.tempo)
    if (expr) {
      // eval=frame：让表达式每帧求值，否则 ffmpeg 只在初始化时算一次（包络失效）
      steps.push(`volume=volume='${expr}':eval=frame`)
    } else {
      const gain = clip.envelope[0]?.gain ?? 1
      if (Math.abs(gain - 1) > 0.001) steps.push(`volume=${num(gain)}`)
    }
    const pan = panFilter(clip.pan, plan.channels)
    if (pan) steps.push(pan)
    steps.push(...pitchChain(clip.pitch, plan.sampleRate))
    steps.push(...tempoChain(clip.tempo))
    /**
     * 截到成品时长。用 `end_sample` 而不是 `duration=秒`：
     * 秒值只有 1ms 分辨率，和下面 `adelay` 的采样级定位不匹配，
     * 「本段有多长」和「下段从哪开始」两个数会在接缝上差出最多 1ms。
     *
     * `end_sample` 是「第一个要丢掉的采样的序号」，所以传 N 就是保留 N 个采样。
     * 计数基于这一级的输入，而链首的 `aformat` 已经把采样率统一成 plan.sampleRate，
     * 且 atempo 排在前面（变速后的采样数才是成品采样数），所以这里数得准。
     */
    const keepSamples = Math.max(1, Math.round(clip.timelineDurationSec * plan.sampleRate))
    steps.push(`atrim=end_sample=${keepSamples}`)
    steps.push('asetpts=PTS-STARTPTS')
    /**
     * 接缝斜坡：磨掉硬切处的波形跳变（见 SEAM_RAMP_SEC 的说明）。
     *
     * 排在 `atrim` **之后**：那时时间轴已经是成品时间轴，`st` 可以直接用成品时长算。
     * 排在 `adelay` **之前**：adelay 会在前面塞静音，淡入的位置就不再是这一段的开头了。
     *
     * 跳过两种情况：
     * - 片段自己已经设了淡入/淡出（`audio.fadeInFrames`）→ 包络里已经有斜坡，
     *   再叠一个 5ms 的没意义，还会让用户设的淡化头部多一个小台阶
     * - 片段短到放不下两个斜坡 → 与其把一段 8ms 的音频整个变成淡入淡出，不如不加
     */
    const rampable = clip.timelineDurationSec > SEAM_RAMP_SEC * 4
    const envelopeHasRamp =
      clip.envelope.length > 1 &&
      (Math.abs((clip.envelope[0]?.gain ?? 1) - (clip.envelope[1]?.gain ?? 1)) > GAIN_EPSILON ||
        Math.abs((clip.envelope.at(-1)?.gain ?? 1) - (clip.envelope.at(-2)?.gain ?? 1)) > GAIN_EPSILON)
    if (clip.overlap) {
      const { fadeInSec, fadeOutSec } = clip.overlap
      const into = fadeInSec || (rampable && !envelopeHasRamp ? SEAM_RAMP_SEC : 0)
      const out = fadeOutSec || (rampable && !envelopeHasRamp ? SEAM_RAMP_SEC : 0)
      if (into > 0) steps.push(`afade=t=in:st=0:d=${num(into,7)}:curve=qsin`)
      if (out > 0) steps.push(`afade=t=out:st=${num(clip.timelineDurationSec - out,7)}:d=${num(out,7)}:curve=qsin`)
    } else if (rampable && !envelopeHasRamp && clip.seamRamp !== false) {
      const ramp = num(SEAM_RAMP_SEC, 4)
      steps.push(`afade=t=in:st=0:d=${ramp}:curve=qsin`)
      steps.push(`afade=t=out:st=${num(clip.timelineDurationSec - SEAM_RAMP_SEC, 4)}:d=${ramp}:curve=qsin`)
    }
    /**
     * 位置用**采样数**给，不用毫秒。
     *
     * `adelay` 的值默认是毫秒，值后面加 `S` 就是采样数。毫秒有两个问题：
     * - 30fps 下帧位置是 33.333ms 的倍数，`Math.round(x * 1000)` 之后相邻两段
     *   在混音里会差出最多 1ms —— 要么重叠 1ms，要么空 1ms，都是接缝上的杂音
     * - 上面 `atrim=duration=` 用的是 3 位小数（也是 1ms 分辨率），两处独立取整，
     *   误差会在「本段结束位置」和「下段起始位置」之间打架
     *
     * 换成采样数之后误差是 1/sampleRate（48kHz 下约 0.02ms），听觉上等于零。
     * `all=1` 表示这一个值作用到所有声道 —— 比按声道数拼 `|` 更不容易漏
     * （声道数变了就得改拼接逻辑）。
     */
    if (clip.timelineStartSec > 0) {
      const delaySamples = Math.round(clip.timelineStartSec * plan.sampleRate)
      if (delaySamples > 0) steps.push(`adelay=${delaySamples}S:all=1`)
    }
    const label = `a${index}`
    chains.push(`[${index}:a]${steps.join(',')}[${label}]`)
    labels.push(`[${label}]`)
  })

  /**
   * normalize=0 不能省。
   *
   * amix 默认会把每一路除以输入数量做归一化 —— 8 条音轨的工程导出后整体音量只有
   * 预览的 1/8，听起来就是「导出后声音变得很小」。预览侧的混音是直接相加的，
   * 这里必须对齐。dropout_transition=0 同理：默认值会在某一路结束时给其余路加一段
   * 渐变补偿，表现为「配乐结束后人声忽然变大」。
   */
  const mix =
    plan.clips.length === 1
      ? `${labels[0]}anull[mix]`
      : `${labels.join('')}amix=inputs=${plan.clips.length}:normalize=0:dropout_transition=0[mix]`
  /**
   * 收尾三件事：限幅 → 补静音 → 截到总长。
   *
   * - `alimiter`：`normalize=0` 让多轨直接相加（这是为了和预览一致），
   *   但相加会越界 —— 片段音量上限是 2，几条人声叠在一起轻松超过 0 dBFS，
   *   结果是成品里刺耳的硬削波。限到 0.98 是透明的，只在真的要削时才起作用。
   * - `apad`：所有声音都在时间线中段结束时，音轨比画面短，而合流用的是 `-shortest`，
   *   于是**成品视频被音频长度截断**，最后一段画面凭空消失。补静音让两条流一样长。
   * - `atrim`：某一路因为倍率取整误差超出一点点，不该把成品拉长。
   */
  // level=0 一定要写：alimiter 默认开自动电平，那会把整体音量归一化 —— 正是我们不要的
  // 总长也用采样数：1ms 的误差落在成品末尾，会让音轨比画面短或长出小半帧
  const totalSamples = Math.max(1, Math.round(plan.totalSec * plan.sampleRate))
  // 末尾整体淡出（导出截在画面结束处时）：放在限幅之后、补静音之前，淡到 0 之后的部分由 apad 补成静音
  const endFade = master ? Math.min(plan.totalSec, Math.max(0, plan.endFadeSec ?? 0)) : 0
  const fadeStep = endFade >= 0.05 ? `afade=t=out:st=${num(plan.totalSec - endFade, 4)}:d=${num(endFade, 4)}:curve=qsin,` : ''
  // Account for limiter look-ahead. Otherwise every mix starts ~5 ms late and loses its tail.
  const limitStep = master ? 'alimiter=limit=0.98:level=0:latency=1,' : ''
  // adelay and limiter frames can retain overlapping source timestamps.
  // The mixed samples are contiguous after trim/pad, including the planned
  // silence. Derive presentation time from the exact output sample count.
  const tail = `[mix]${limitStep}${fadeStep}apad,atrim=end_sample=${totalSamples},asettb=1/${plan.sampleRate},asetpts=N[aout]`

  return {
    inputs,
    filterComplex: [...chains, mix, tail].join(';'),
    outLabel: '[aout]'
  }
}

/**
 * 一条 ffmpeg 命令行最多多长（字符）。Windows 的 CreateProcess 上限是 32767，超了 spawn 直接报 ENAMETOOLONG；
 * 留出输出路径、编码参数和引号的余量。
 */
export const MIX_CMD_LIMIT = 24000

/** 混音命令大概多长（每个参数算上引号和空格） */
export function mixCmdLength(mix: AudioMixArgs): number {
  return mix.inputs.reduce((sum, arg) => sum + arg.length + 3, 0) + mix.filterComplex.length + 64
}

/**
 * 声音太多、一条命令放不下时分组混。
 *
 * 2026-11-24：一条 23 分钟的 MG 长片有几百路声音（分段配音 + 每个零件自带的音效），整张混音图一条命令有十几万字符，
 * 画面已经编码完了，最后混音时 spawn ENAMETOOLONG，整次导出白做。
 *
 * 按成品时间轴的先后排好、切成几组（每组的命令都放得下），每组只占它自己那一段时间（不是整条那么长，临时文件小）；
 * 返回 null = 一条命令就放得下，不用分组。分组后的混音和一次混完是同一个结果：每一路的滤镜链不变，
 * 组内直接相加（normalize=0），组和组之间也直接相加，限幅 / 整体淡出只在最后做一次。
 */
export function splitAudioMixPlan(plan: AudioMixPlan, limit = MIX_CMD_LIMIT): Array<{ plan: AudioMixPlan; startSec: number }> | null {
  const whole = buildAudioMixArgs(plan)
  if (!whole || mixCmdLength(whole) <= limit) return null
  const perClip = mixCmdLength(whole) / plan.clips.length
  const size = Math.max(4, Math.floor((limit * 0.85) / perClip))
  const sorted = [...plan.clips].sort((a, b) => a.timelineStartSec - b.timelineStartSec)
  const groups: Array<{ plan: AudioMixPlan; startSec: number }> = []
  for (let i = 0; i < sorted.length; i += size) {
    const part = sorted.slice(i, i + size)
    const startSec = Math.min(...part.map((c) => c.timelineStartSec))
    const endSec = Math.min(plan.totalSec, Math.max(...part.map((c) => c.timelineStartSec + c.timelineDurationSec)))
    groups.push({
      startSec,
      plan: {
        ...plan,
        endFadeSec: 0,
        totalSec: Math.max(0.01, endSec - startSec),
        // 包络是相对片段自己的起点，挪起点不影响
        clips: part.map((c) => ({ ...c, timelineStartSec: c.timelineStartSec - startSec }))
      }
    })
  }
  return groups
}

/**
 * 把分组混出来的几条（32 位浮点 WAV）当成普通片段再混一次：放回各自的起点，增益 1，不变调不变速，
 * 限幅、整体淡出、补齐总长照原来的 plan 做。
 */
export function mergeAudioMixParts(plan: AudioMixPlan, parts: Array<{ path: string; startSec: number; durationSec: number }>): AudioMixPlan {
  return {
    ...plan,
    clips: parts.map((p, i) => ({
      label: `分组混音 ${i + 1}`,
      inputPath: p.path,
      sourceStartSec: 0,
      sourceDurationSec: p.durationSec,
      timelineStartSec: p.startSec,
      timelineDurationSec: p.durationSec,
      envelope: [{ atSec: 0, gain: 1 }],
      pan: 0,
      pitch: 0,
      tempo: 1,
      seamRamp: false as const
    }))
  }
}
