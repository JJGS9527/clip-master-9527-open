import { clipDurationFrames, clipVolumeAt, type Clip } from '@kb/project-schema'
import {
  clipAudioSettings,
  clipAudioSourceFrame,
  clipFadeGain,
  speedMutesAudioAt,
  type ClipSpeedWindow
} from '@kb/composition-graph'
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { useEditor } from '../store'
import { uiFail } from '../lib/uiLog'
import { EMPTY_WAVEFORM, type WaveformData } from '../../../shared/waveform'

/**
 * 波形缓存。**键里必须带桶数** —— 桶数是按素材时长算的，
 * 只用 assetPath 做键会让「换了密度」和「素材被重新转码」都拿到旧数据。
 */
const waveCache = new Map<string, WaveformData>()
/** 同一素材的并发请求合并。一条素材被切成十几段时，这里省掉十几次重复 IPC。 */
const waveInflight = new Map<string, Promise<WaveformData>>()

/**
 * 每秒采样桶数。
 *
 * 25ms 一桶，刚好能看清字与字之间的气口 —— 这是波形「能用」的下限。
 * 原来是**固定 480 桶覆盖整条素材**，10 分钟口播每桶 1.25 秒，
 * 而 1.25 秒语音里的绝对峰值几乎必然贴近全片最大值，于是 480 个桶全是接近 1 的数，
 * 画出来就是一块近似实心的矩形。和 `lib/machineCut.ts` 的默认密度保持一致。
 */
const BUCKETS_PER_SEC = 40
const MIN_BUCKETS = 400
/** 和主进程 waveform.ts 的 MAX_BUCKETS 对齐，超了会被那边静默夹掉 */
const MAX_BUCKETS = 24_000

/** 波形竖直方向占图层半高的比例，留一点余量免得贴边 */
const WAVE_FILL = 0.92

export function bucketsFor(assetDurationSec: number): number {
  const wanted = Math.round(Math.max(1, assetDurationSec) * BUCKETS_PER_SEC)
  return Math.max(MIN_BUCKETS, Math.min(MAX_BUCKETS, wanted))
}

export function loadWaveform(assetPath: string, buckets: number): Promise<WaveformData> {
  const key = `${assetPath}|${buckets}`
  const cached = waveCache.get(key)
  if (cached) return Promise.resolve(cached)
  const running = waveInflight.get(key)
  if (running) return running
  const task = window.desktop
    .getWaveformDetail(assetPath, buckets)
    .then((data) => {
      const safe = data && Array.isArray(data.peaks) && Array.isArray(data.rms) ? data : EMPTY_WAVEFORM
      if (safe.peaks.length) waveCache.set(key, safe)
      return safe
    })
    .catch((error: unknown) => {
      // 波形拿不到 → 音频片段上是一条空轨。主进程 waveform 日志里有具体原因，
      // 这里补上是哪个素材。
      uiFail('waveform', '取音频波形失败，片段上不会显示波形', error, { assetPath, buckets })
      return EMPTY_WAVEFORM
    })
    .finally(() => {
      waveInflight.delete(key)
    })
  waveInflight.set(key, task)
  return task
}

type Props = {
  clip: Clip
  assetPath: string
  /**
   * 素材**完整**长度（帧）。
   *
   * 两个用处：决定向主进程请求多少个采样桶（波形覆盖的是整条素材而不是片段），
   * 以及变速跟随时把源帧夹在素材范围内（和画面一样，超出就停在最后一帧）。
   *
   * 注意波形的时间定位用的是主进程回传的 `durationSec`（真实解码时长），不是这个探测值 ——
   * 容器时长和音频流长度经常差几十毫秒，长素材上会累积成可见错位。
   */
  assetDurationFrames: number
  /** 工程帧率。片段的 in/out 是帧，要换算成素材里的秒才能在波形上定位 */
  fps: number
  /**
   * 压在这个片段上的变速窗口，没有就传 null。
   *
   * 由 `speedWindowsForTimeline` 按整条时间线一次算出来（解析「哪个变速压住哪段画面」
   * 要扫全部片段，不能每个波形层各算一遍）。
   */
  speed: ClipSpeedWindow | null
  style?: CSSProperties
}

/** `volumeKeyframeAt` 需要的那几个字段。DOMRect 能直接传进来。 */
export type EnvelopeRect = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>

/**
 * 「屏幕上的一个点」→「音量关键帧 (frame, value)」。
 *
 * 这是整个音量曲线**唯一**的反向换算，和下面绘制用的 `xOf` / `yOf` 严格互逆。
 * 导出出去是为了让 Timeline 里的 Alt+点击新增也走这一份 ——
 * 两边各写一份就是「刚加完节点、还没拖它就已经上下偏移」的成因：
 * 新增那边按整个 `.clip` 的高度反推 value，而绘制按 `.clip-audio-layer` 的高度算 y，
 * 而音视频联动片段的音频图层只有片段的一半高、还整体下移了一半
 * （`.clip-audio-layer` 是 `inset: 0`，被内联 `top: 50%` 覆盖了 top、`bottom: 0` 仍生效），
 * 于是节点被画到比光标低「音频区高度一半」的地方。
 *
 * 传进来的 rect 必须是 `.clip-audio-layer` 的，不能是 `.clip` 的。
 */
export function volumeKeyframeAt(
  rect: EnvelopeRect,
  clientX: number,
  clientY: number,
  durationFrames: number
): { frame: number; value: number } {
  const width = Math.max(1, rect.width)
  const height = Math.max(1, rect.height)
  const frame = Math.round(((clientX - rect.left) / width) * durationFrames)
  const value = (1 - (clientY - rect.top) / height) * 2
  return {
    // 夹在片段内：越界的关键帧会被画到片段之外（.clip-envelope 是 overflow: visible），
    // 而且 clipVolumeAt 在片段外取不到它，等于一个看得见却不起作用的点
    frame: Math.min(durationFrames, Math.max(0, frame)),
    value: Math.min(2, Math.max(0, value))
  }
}

export function AudioClipLayers({ clip, assetPath, assetDurationFrames, fps, speed, style }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [wave, setWave] = useState<WaveformData>(EMPTY_WAVEFORM)

  const buckets = bucketsFor(assetDurationFrames / Math.max(1, fps))

  useEffect(() => {
    let alive = true
    if (!assetPath) {
      setWave(EMPTY_WAVEFORM)
      return
    }
    void loadWaveform(assetPath, buckets).then((data) => {
      if (alive) setWave(data)
    })
    return () => {
      alive = false
    }
  }, [assetPath, buckets])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const update = (): void => {
      const w = el.clientWidth
      const h = el.clientHeight
      // 尺寸没变就不要 setState：ResizeObserver 在缩放时会连续触发，
      // 每次都换一个新对象会让整条时间线的音频片段全量重绘（重设 canvas.width 等于清屏）
      setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }))
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const duration = Math.max(1, clipDurationFrames(clip))
  const volumeKeys = clip.volumeKeyframes
  const clipAudio = clip.audio
  const { startFrame, volume } = clip

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || size.w <= 0 || size.h <= 0) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    /**
     * 直接按**物理像素**画，一列一个像素，不做 dpr 变换。
     *
     * 原来是「把全部采样桶铺满片段宽度」+ `fillRect(..., Math.max(1, per * 0.85), ...)`：
     * 片段缩窄时每桶不足一个 CSS 像素，那个 `max(1, …)` 让几百个半透明矩形层层叠加，
     * alpha 累积之后整条波形变成一根发亮的实心条。按列聚合就没有重叠可言。
     */
    const cols = Math.max(1, Math.floor(size.w * dpr))
    const height = Math.max(1, Math.floor(size.h * dpr))
    canvas.width = cols
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, cols, height)
    if (!wave.peaks.length || wave.durationSec <= 0) return

    const bucketSec = wave.durationSec / wave.peaks.length
    /**
     * 音频取样位置和静音判定都走 composition-graph 的权威函数，口径和预览/导出一致：
     * - 普通情况按片段音速走；
     * - 被 follow 模式的变速压住时，源帧是 `local + ∫(v-1)dt`（曲线变速下速度逐帧变化，
     *   只有积分才对），所以这两个必须逐列算，不能在循环外乘一个固定倍率。
     * `speedExtraFrames` 内部有积分表缓存，逐列调用只是查表 + 插值。
     */
    const audioSpeed = clipAudioSettings(clip).speed
    const mid = height / 2
    const half = mid * WAVE_FILL

    /**
     * 增益：音量曲线 + 淡入淡出，和预览/导出用的是同一组函数
     * （`clipVolumeAt` 来自 schema，`clipFadeGain` 来自 composition-graph）。
     * 原来绘制完全不读这些，所以「拉了音量曲线波形却一动不动」。
     * 没有关键帧时增益是常数，算一次就够 —— `clipVolumeAt` 内部会排序拷贝数组，
     * 逐列调用在这种情况下纯属浪费。
     */
    const hasCurve = Boolean(volumeKeys && volumeKeys.length)
    const flatGain = Math.min(2, Math.max(0, volume))

    /**
     * -1 = 这一列压根不在音频范围内（片段区间超出了音频流长度，
     * 视频比它自己的音轨长、或者被拉伸过的片段都会这样）。
     * 和「范围内但是静音」要分开：后者该画一条中线，前者什么都不该有 ——
     * 夹到最后一个桶会让尾部重复一段根本不存在的声音。
     */
    const peakH = new Float32Array(cols).fill(-1)
    const rmsH = new Float32Array(cols)
    for (let x = 0; x < cols; x += 1) {
      const t0 = (x / cols) * duration
      const t1 = ((x + 1) / cols) * duration
      const frame = startFrame + t0
      // 这一列覆盖的素材时间区间 → 采样桶区间
      const f0 = clipAudioSourceFrame(clip, frame, speed, audioSpeed, assetDurationFrames)
      const f1 = clipAudioSourceFrame(clip, startFrame + t1, speed, audioSpeed, assetDurationFrames)
      /**
       * 正常情况下 f1 >= f0（速度被夹在 SPEED_V_MIN~SPEED_V_MAX 即 0.05~100、音速 0.25~4，都是正数，源帧单调不减）。
       * 但**变速窗口的边界会让映射切换**：窗口在片段中间结束时，同一列的两端可能一端按
       * follow 的积分算、另一端按音速算，顺序就反了。按大小排一下，别取出一个空区间。
       */
      const s0 = Math.min(f0, f1) / fps
      const s1 = Math.max(f0, f1) / fps
      if (s1 <= 0 || s0 >= wave.durationSec) continue
      const from = Math.max(0, Math.min(wave.peaks.length - 1, Math.floor(s0 / bucketSec)))
      const to = Math.max(from + 1, Math.min(wave.peaks.length, Math.ceil(s1 / bucketSec)))
      let peak = 0
      let sumSquares = 0
      for (let b = from; b < to; b += 1) {
        const p = wave.peaks[b]
        if (p > peak) peak = p
        const r = wave.rms[b] ?? 0
        sumSquares += r * r
      }
      // RMS 的正确聚合是「平方的均值再开方」，不是取最大值
      const level = Math.sqrt(sumSquares / (to - from))
      /**
       * 增益三项相乘，和预览 `getLayersAtFrame` 的 volume 完全同构：
       * 音量曲线 × 变速静音 × 淡入淡出。
       * 变速的 audioMode 默认就是 mute，漏掉它会出现「满格波形但没声音」。
       */
      const curve = hasCurve ? clipVolumeAt(clip, frame) : flatGain
      const gain = speedMutesAudioAt(speed, frame) ? 0 : curve * clipFadeGain(clip, frame)
      // 增益最大 2，不夹住会画到图层外面去
      peakH[x] = Math.min(half, peak * gain * half)
      rmsH[x] = Math.min(peakH[x], level * gain * half)
    }

    /**
     * 两遍画：峰值当轮廓，RMS 当实心主体。
     * 只画峰值的话长素材上就是一块实心矩形（每桶的绝对峰值都贴近全片最大值），看不出层次。
     *
     * 颜色是**这里唯一的浓淡控制点** —— `.clip-wave` 上刻意没有 opacity，
     * 否则两个系数相乘，改一个看不出效果。波形要压在缩略图和轨道底色上，
     * 所以用接近纯白、alpha 拉高，偏青的浅色在洋红底上会直接糊掉。
     */
    ctx.fillStyle = 'rgba(255,255,255,0.55)'
    for (let x = 0; x < cols; x += 1) {
      const raw = peakH[x]
      if (raw < 0) continue
      // 范围内的静音也画一条中线，这是「这里有音轨但没声音」的视觉表达
      const h = Math.max(0.5, raw)
      ctx.fillRect(x, mid - h, 1, h * 2)
    }
    ctx.fillStyle = '#ffffff'
    for (let x = 0; x < cols; x += 1) {
      const h = rmsH[x]
      if (h <= 0) continue
      ctx.fillRect(x, mid - h, 1, h * 2)
    }
  }, [
    wave,
    size,
    clip,
    duration,
    startFrame,
    volume,
    volumeKeys,
    clipAudio,
    fps,
    speed,
    assetDurationFrames
  ])

  const keys = [...(clip.volumeKeyframes ?? [])].sort((a, b) => a.frame - b.frame)
  const yOf = (value: number): number => size.h - (Math.min(2, Math.max(0, value)) / 2) * size.h
  const xOf = (frame: number): number => (frame / duration) * size.w
  const linePts: Array<[number, number]> = []
  if (size.w > 0 && size.h > 0) {
    if (!keys.length) {
      linePts.push([0, yOf(clip.volume)], [size.w, yOf(clip.volume)])
    } else {
      linePts.push([0, yOf(keys[0].value)])
      for (const key of keys) linePts.push([xOf(key.frame), yOf(key.value)])
      linePts.push([size.w, yOf(keys[keys.length - 1].value)])
    }
  }

  const beginPointDrag = (event: ReactPointerEvent<SVGCircleElement>, index: number): void => {
    /**
     * 只有选择工具下才拖关键帧。
     *
     * 这几个圆点浮在片段上、还吃掉了事件，非选择工具下不让开就会「漏模式」：
     * 切到剃刀之后点在圆点上（半径 4.5px，播放头附近很容易压上），拖走的是音量关键帧，
     * 而用户以为自己在切片段 —— 而且因为下面 stopPropagation 了，剃刀连一刀都不会落。
     * 提前退出（**在 stopPropagation 之前**）让事件照常冒泡到 .clip，由当前工具接手。
     */
    if (useEditor.getState().timelineTool !== 'select') return
    event.stopPropagation()
    event.preventDefault()
    // Alt 点击用于「新增关键帧」，不要在这里启动拖动，避免抖动/误触发
    if (event.altKey) return
    const container = containerRef.current
    if (!container) return
    const rect = container.getBoundingClientRect()
    const move = (e: PointerEvent): void => {
      const point = volumeKeyframeAt(rect, e.clientX, e.clientY, duration)
      useEditor.getState().moveVolumeKeyframe(clip.id, index, point.frame, point.value)
    }
    const up = (): void => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  return (
    <div ref={containerRef} className="clip-audio-layer" style={style}>
      {wave.peaks.length ? <canvas ref={canvasRef} className="clip-wave" /> : null}
      {size.w > 0 ? (
        <svg className="clip-envelope" width={size.w} height={size.h}>
          <polyline points={linePts.map(([px, py]) => `${px},${py}`).join(' ')} />
          {keys.map((key, index) => (
            <circle
              key={`${key.frame}-${index}`}
              cx={xOf(key.frame)}
              cy={yOf(key.value)}
              r={4.5}
              onPointerDown={(event) => beginPointDrag(event, index)}
              onMouseDown={(event) => {
                // 同 beginPointDrag：非选择工具下要放事件过去，否则剃刀点在圆点上不落刀
                if (useEditor.getState().timelineTool !== 'select') return
                event.stopPropagation()
              }}
              onContextMenu={(event) => {
                event.preventDefault()
                event.stopPropagation()
                useEditor.getState().removeVolumeKeyframe(clip.id, index)
              }}
            />
          ))}
        </svg>
      ) : null}
    </div>
  )
}
