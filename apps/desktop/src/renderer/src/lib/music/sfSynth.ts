/**
 * SoundFont 发声：把 resolveVoices 解算出的参数翻成 WebAudio 节点。
 *
 * 一个声部（voice）= 采样源（循环 / 变调）→ 低通滤波 → 音量包络 → 声像 → 干声总线 + 混响发送。
 * 调制包络和两个 LFO 按规范接到音高（detune）、滤波截止和音量上。
 * 试听（AudioContext）和导出（OfflineAudioContext）用同一份代码，所以听到的就是导出的。
 */
import { Rng } from '../sfx/rng'
import { findPreset, resolveVoices, type LazyRenderOptions, type SfPreset, type SfSample, type SfVoice, type SoundFont } from './soundfont'

const dbToGain = (db: number): number => Math.pow(10, db / 20)

/** 循环至少这么多帧才按循环放（1 帧的「循环」没有意义；芯片音色库里 2–8 帧的方波循环很常见，必须认） */
const MIN_LOOP_FRAMES = 2
/** 互斥组掐断（踩镲闭掐开）：规范要求「尽快」结束，这里 4ms 时间常数，大约 25ms 听不见 */
const CUT_TAU = 0.004

// ── 采样缓冲 ────────────────────────────────────────────────────────────

const bufferCache = new WeakMap<SoundFont, Map<number, Promise<AudioBuffer | null>>>()
/**
 * sf3 解码用的离线上下文，按采样率各开一个：decodeAudioData 会把结果重采样到上下文的采样率，
 * 用采样自己的采样率解码就不重采样 —— 循环点落在原来的那个样本上，不会因为重采样错开而咔哒。
 */
const decoders = new Map<number, OfflineAudioContext>()

function decoder(rate: number): OfflineAudioContext {
  const r = Math.round(Math.min(384000, Math.max(3000, rate || 48000)))
  let ctx = decoders.get(r)
  if (!ctx) {
    ctx = new OfflineAudioContext(1, 128, r)
    decoders.set(r, ctx)
  }
  return ctx
}

const bufferRate = (rate: number): number => Math.min(384000, Math.max(3000, rate))

/** 已经有结果（成功或失败）的缓冲任务 */
const finished = new WeakSet<Promise<AudioBuffer | null>>()

/**
 * 一个采样的 AudioBuffer（sf2 直接从 16 位数据转，sf3 解 Ogg Vorbis，内置音色现场合成）。缓存到音色库卸载为止。
 * options 只对内置音色（程序合成）有意义：试听要的插队，预热要的换音色时可以撤掉。
 */
export function sampleBuffer(font: SoundFont, sample: SfSample, options: LazyRenderOptions = {}): Promise<AudioBuffer | null> {
  let map = bufferCache.get(font)
  if (!map) {
    map = new Map()
    bufferCache.set(font, map)
  }
  const hit = map.get(sample.index)
  if (hit) {
    // 还在排队 / 合成：记上这次是谁要（正经要的不能再被预热撤销，试听要的插队）
    if (sample.lazy && !finished.has(hit)) sample.lazy.claim?.(options)
    return hit
  }
  const task = (async (): Promise<AudioBuffer | null> => {
    try {
      if (sample.lazy) {
        const data = await sample.lazy.render(options)
        if (data.length < 2) return null
        const buffer = new AudioBuffer({ length: data.length, numberOfChannels: 1, sampleRate: bufferRate(sample.rate) })
        buffer.getChannelData(0).set(data)
        return buffer
      }
      if (sample.compressed) {
        const slice = font.bytes.slice(sample.start, sample.end)
        return await decoder(sample.rate).decodeAudioData(slice.buffer)
      }
      if (!font.pcm) return null
      const start = Math.max(0, Math.min(font.pcm.length, sample.start))
      const end = Math.max(start, Math.min(font.pcm.length, sample.end))
      const frames = end - start
      if (frames < 2) return null
      const data = new Float32Array(frames)
      for (let i = 0; i < frames; i += 1) data[i] = font.pcm[start + i] / 32768
      const buffer = new AudioBuffer({ length: frames, numberOfChannels: 1, sampleRate: bufferRate(sample.rate) })
      buffer.copyToChannel(data, 0)
      return buffer
    } catch {
      return null
    }
  })()
  map.set(sample.index, task)
  // 失败的不留（程序合成的采样可能只是这一次 Worker 出错、或者预热被撤了，下次还能重试）
  void task.then((value) => {
    finished.add(task)
    if (!value && sample.lazy && map?.get(sample.index) === task) map.delete(sample.index)
  })
  return task
}

// ── 混响 ────────────────────────────────────────────────────────────────

const irCache = new WeakMap<BaseAudioContext, AudioBuffer>()

/** 生成一条确定性的房间脉冲响应（2.4 秒，越往后越暗） */
function reverbIR(ctx: BaseAudioContext): AudioBuffer {
  const hit = irCache.get(ctx)
  if (hit) return hit
  const rate = ctx.sampleRate
  const length = Math.round(rate * 2.4)
  const buffer = ctx.createBuffer(2, length, rate)
  for (let ch = 0; ch < 2; ch += 1) {
    const data = buffer.getChannelData(ch)
    const rng = new Rng(0x5eed + ch * 7919)
    let lp = 0
    for (let i = 0; i < length; i += 1) {
      const t = i / rate
      const pre = t < 0.012 ? 0 : 1
      const env = Math.exp(-t / 0.55) * pre
      // 低通系数随时间变大：尾巴越来越暗
      const a = Math.min(0.92, 0.12 + t * 0.35)
      lp = lp * a + rng.bi() * (1 - a)
      data[i] = lp * env * 1.6
    }
    // 几个早期反射
    for (const [ms, g] of [[13, 0.5], [19, 0.35], [27, 0.28], [37, 0.2], [53, 0.14]] as const) {
      const idx = Math.round(((ms + ch * 3) / 1000) * rate)
      if (idx < length) data[idx] += g * (ch ? -1 : 1)
    }
  }
  irCache.set(ctx, buffer)
  return buffer
}

// ── 播放器 ──────────────────────────────────────────────────────────────

export type VoiceHandle = {
  /** 从 when 开始进入释放段（松键） */
  release: (when: number) => void
  /** 从 when 开始尽快掐断（互斥组） */
  cut: (when: number) => void
  /** 实际起音时刻（秒，context 时间；实时试听等采样的话会比要求的晚） */
  start: number
  /** 大概在什么时候彻底没声（秒，context 时间） */
  end: number
}

export type NoteOptions = {
  /** 额外音量（线性，轨道音量） */
  gain?: number
  /** 额外声像（-1..1，轨道声像） */
  pan?: number
  /** 额外混响发送（0..1） */
  reverb?: number
  /** 同一轨内的互斥组（踩镲闭 / 开互相掐断）用这个区分轨 */
  channel?: string
}

const isOffline = (ctx: BaseAudioContext): ctx is OfflineAudioContext => typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext

export class SfPlayer {
  readonly dry: GainNode
  readonly wet: GainNode
  readonly out: GainNode
  private readonly exclusive = new Map<string, VoiceHandle[]>()
  private readonly live = new Set<VoiceHandle>()
  /** 离线渲染里「松键后放完采样尾」要在指定时刻关掉循环：先记下来，startRendering 前统一挂到 suspend 上 */
  private readonly unloops: Array<{ at: number; src: AudioBufferSourceNode }> = []

  constructor(
    readonly ctx: BaseAudioContext,
    output: AudioNode,
    options: { reverb?: number; limiter?: boolean } = {}
  ) {
    this.out = ctx.createGain()
    this.dry = ctx.createGain()
    this.wet = ctx.createGain()
    const convolver = ctx.createConvolver()
    convolver.buffer = reverbIR(ctx)
    const wetLevel = ctx.createGain()
    wetLevel.gain.value = options.reverb ?? 0.9
    this.dry.connect(this.out)
    this.wet.connect(convolver)
    convolver.connect(wetLevel)
    wetLevel.connect(this.out)
    if (options.limiter) {
      // 实时试听的安全网：只在明显过载时压一下，不改平时的动态
      const comp = ctx.createDynamicsCompressor()
      comp.threshold.value = -4
      comp.knee.value = 3
      comp.ratio.value = 12
      comp.attack.value = 0.002
      comp.release.value = 0.12
      this.out.connect(comp)
      comp.connect(output)
    } else this.out.connect(output)
  }

  /** 提前解好这几个音要用到的采样（sf3 解码、内置音色合成都是异步的，不先准备会在第一声时卡顿 / 没声） */
  async prepare(font: SoundFont, preset: SfPreset, notes: Iterable<readonly [number, number]>): Promise<void> {
    await prepareSamples(font, preset, notes)
  }

  /**
   * 弹一个音。duration = null 表示按住不放（之后调返回值的 release 松开）。
   * 采样还没准备好的声部会被跳过（先调 prepare）。
   */
  async noteOn(font: SoundFont, preset: SfPreset, key: number, velocity: number, when: number, duration: number | null, options: NoteOptions = {}): Promise<VoiceHandle> {
    const voices = resolveVoices(font, preset, key, velocity)
    // 按键试听：人在等，内置音色的合成插到队首
    const buffers = await Promise.all(voices.map((v) => sampleBuffer(font, v.sample, { priority: true })))
    // 等采样的这段时间（内置音色第一次要合成、sf3 第一次要解码）可能已经过了排好的起点：
    // 起点和松键一起往后挪，音长不被吃掉，也不会松键落在过去、一声不响
    const shift = isOffline(this.ctx) ? 0 : Math.max(0, this.ctx.currentTime + 0.005 - when)
    return this.noteOnReady(voices, buffers, when + shift, duration, options)
  }

  /** 同步版：采样已经 prepare 过（导出时成千上万个音，不能每个都 await） */
  noteOnSync(font: SoundFont, preset: SfPreset, key: number, velocity: number, when: number, duration: number | null, options: NoteOptions = {}): VoiceHandle {
    const voices = resolveVoices(font, preset, key, velocity)
    const map = bufferCache.get(font)
    const buffers = voices.map((v) => peekResolved(map?.get(v.sample.index)))
    return this.noteOnReady(voices, buffers, when, duration, options)
  }

  private noteOnReady(voices: SfVoice[], buffers: Array<AudioBuffer | null>, when: number, duration: number | null, options: NoteOptions): VoiceHandle {
    const channel = options.channel ?? ''
    // 互斥组（踩镲闭掐开）：先掐掉之前排进来的、同组的别的音，再排这次的全部声部。
    // 这次按键自己的几个声部（立体声左右、力度分层）互不相掐 —— 规范掐的是「别的正在响的音」
    const classes = new Set<number>()
    voices.forEach((v, i) => {
      if (buffers[i] && v.exclusiveClass > 0) classes.add(v.exclusiveClass)
    })
    /** 各组里起点比这次晚的音（乱序排进来的）：不归这次掐，反过来到它起音时掐掉这次的 */
    const nextStart = new Map<number, number>()
    for (const c of classes) {
      const key = `${channel}#${c}`
      const keep: VoiceHandle[] = []
      for (const h of this.exclusive.get(key) ?? []) {
        if (h.start > when + 1e-6) {
          keep.push(h)
          nextStart.set(c, Math.min(nextStart.get(c) ?? Number.POSITIVE_INFINITY, h.start))
        } else h.cut(when)
      }
      this.exclusive.set(key, keep)
    }
    const handles: VoiceHandle[] = []
    voices.forEach((voice, i) => {
      const buffer = buffers[i]
      if (!buffer) return
      const h = this.scheduleVoice(voice, buffer, when, options)
      if (voice.exclusiveClass > 0) {
        this.exclusive.get(`${channel}#${voice.exclusiveClass}`)?.push(h)
        const next = nextStart.get(voice.exclusiveClass)
        if (next !== undefined) h.cut(next)
      }
      handles.push(h)
    })
    const group: VoiceHandle = {
      release: (t) => handles.forEach((h) => h.release(t)),
      cut: (t) => handles.forEach((h) => h.cut(t)),
      start: when,
      get end() {
        return handles.reduce((m, h) => Math.max(m, h.end), when)
      }
    }
    if (duration !== null) group.release(when + Math.max(0.01, duration))
    return group
  }

  /** 立刻松开所有正在响的（试听停止） */
  releaseAll(when = this.ctx.currentTime): void {
    for (const h of this.live) h.release(when)
    this.live.clear()
  }

  /**
   * 离线渲染开始前调：把「松键后放完采样尾」（循环方式 3）的关循环时刻挂到 OfflineAudioContext.suspend 上。
   * suspend 按渲染块（128 帧）对齐，同一块里的合并成一次。
   */
  installOfflineUnloops(): void {
    const ctx = this.ctx
    if (!isOffline(ctx) || !this.unloops.length) return
    for (const { at, src } of this.unloops.splice(0)) {
      if (this.offlineAt(at, () => (src.loop = false)) === 'past') src.loop = false
    }
  }

  /** 离线渲染里按渲染块（128 帧）挂的暂停点：同一块的任务合并成一次 suspend（同一时刻不能 suspend 两次） */
  private readonly offlineTasks = new Map<number, Array<() => void>>()

  /** 离线渲染走到 at 这一刻时做 fn（渲染前、暂停回调里都能挂）。at 已经渲过了返回 'past'，超出长度返回 'skip' */
  private offlineAt(at: number, fn: () => void): 'ok' | 'past' | 'skip' {
    const ctx = this.ctx
    if (!isOffline(ctx)) return 'skip'
    const q = Math.floor((at * ctx.sampleRate) / 128)
    if (q * 128 >= ctx.length) return 'skip'
    const nowQ = Math.floor((ctx.currentTime * ctx.sampleRate) / 128)
    if (q <= nowQ) return 'past'
    let list = this.offlineTasks.get(q)
    if (!list) {
      const tasks: Array<() => void> = []
      list = tasks
      this.offlineTasks.set(q, tasks)
      ctx
        .suspend((q * 128) / ctx.sampleRate)
        .then(() => {
          this.offlineTasks.delete(q)
          // 一个任务出错也要接着渲（不 resume 的话 startRendering 永远不回来）
          for (const task of tasks) {
            try {
              task()
            } catch (error) {
              console.warn('[sfSynth] 离线渲染暂停点的任务出错', error)
            }
          }
          return ctx.resume()
        })
        .catch(() => undefined)
    }
    list.push(fn)
    return 'ok'
  }

  /**
   * 离线渲染一长串音：按时间分批排进图里（每到一批的前 step 秒暂停一下，把下一批的音接上）。
   *
   * 一次把几千个音全接进 OfflineAudioContext，渲染每一块（128 帧）都要把还没开始的那些节点过一遍：
   * 耗时跟「音数 × 曲长」走，曲子长一倍慢四倍（实测 60 秒 24 秒、150 秒 202 秒、300 秒 1491 秒）。
   * 分批以后图里只有前后十来秒的音，耗时跟曲长成正比。
   * events 里每一项的 run 在它的 at 之前至少 step 秒执行（排的顺序 = at 的先后，互斥组掐音照旧）；startRendering 之前调。
   */
  scheduleOffline(events: Array<{ at: number; run: () => void }>, step = 4): void {
    const ctx = this.ctx
    const list = [...events].sort((a, b) => a.at - b.at)
    let next = 0
    const runUntil = (limit: number): void => {
      while (next < list.length && list[next].at < limit) {
        list[next].run()
        next += 1
      }
      this.installOfflineUnloops()
    }
    if (!isOffline(ctx)) {
      runUntil(Number.POSITIVE_INFINITY)
      return
    }
    runUntil(step * 2)
    if (next >= list.length) return
    // 第 k 个暂停点（k·step 秒）排 [(k+1)·step, (k+2)·step) 里起音的；最后一个暂停点的 limit 已经超过曲长
    const lengthSec = ctx.length / ctx.sampleRate
    for (let k = 1; k * step < lengthSec; k += 1) {
      const limit = (k + 2) * step
      this.offlineAt(k * step, () => runUntil(limit))
    }
  }

  private scheduleVoice(v: SfVoice, buffer: AudioBuffer, when: number, options: NoteOptions): VoiceHandle {
    const ctx = this.ctx
    const rate = v.sample.rate
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.detune.value = v.pitchCents
    const loopLen = v.loopEnd - v.loopStart
    const loop = (v.loopMode === 1 || v.loopMode === 3) && loopLen >= MIN_LOOP_FRAMES && v.loopStart >= 0 && v.loopEnd / rate <= buffer.duration + 0.001
    if (loop) {
      src.loop = true
      src.loopStart = Math.max(0, v.loopStart / rate)
      src.loopEnd = Math.min(buffer.duration, v.loopEnd / rate)
    }
    let head: AudioNode = src
    const needFilter = v.filterHz < 12500 || v.filterQDb > 0.5 || v.modEnvToFilter !== 0 || v.modLfo.toFilter !== 0
    let filter: BiquadFilterNode | null = null
    if (needFilter) {
      filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = Math.min(v.filterHz, ctx.sampleRate * 0.45)
      filter.Q.value = v.filterQDb
      head.connect(filter)
      head = filter
    }
    const amp = ctx.createGain()
    amp.gain.value = 0
    head.connect(amp)
    let tail: AudioNode = amp
    let trem: GainNode | null = null
    if (v.modLfo.toVolumeDb !== 0) {
      trem = ctx.createGain()
      tail.connect(trem)
      tail = trem
    }
    const pan = ctx.createStereoPanner()
    pan.pan.value = Math.max(-1, Math.min(1, v.pan + (options.pan ?? 0)))
    tail.connect(pan)
    pan.connect(this.dry)
    const send = Math.min(1, v.reverb + (options.reverb ?? 0))
    if (send > 0.001) {
      const g = ctx.createGain()
      g.gain.value = send
      pan.connect(g)
      g.connect(this.wet)
    }

    // 音量包络：延迟 → 线性起音 → 保持 → 按分贝线性衰减到持续电平（setTarget 的时间常数 = 规范时长 / 11.513）
    const peak = dbToGain(-v.attenuationDb) * (options.gain ?? 1)
    const e = v.volEnv
    const tA = when + e.delay
    const attack = Math.max(0.0015, e.attack)
    const tH = tA + attack + e.hold
    const sustain = e.sustainDb >= 96 ? 0 : peak * dbToGain(-e.sustainDb)
    amp.gain.setValueAtTime(0, when)
    if (e.delay > 0) amp.gain.setValueAtTime(0, tA)
    amp.gain.linearRampToValueAtTime(peak, tA + attack)
    amp.gain.setValueAtTime(peak, tH)
    if (sustain < peak) amp.gain.setTargetAtTime(sustain, tH, Math.max(0.002, e.decay / 11.513))

    const extras: Array<AudioScheduledSourceNode> = []
    // 调制包络 → 音高 / 滤波
    let modEnv: ConstantSourceNode | null = null
    if (v.modEnvToPitch !== 0 || (filter && v.modEnvToFilter !== 0)) {
      modEnv = ctx.createConstantSource()
      const m = v.modEnv
      const mA = when + m.delay
      const mAtt = Math.max(0.0015, m.attack)
      const mH = mA + mAtt + m.hold
      modEnv.offset.setValueAtTime(0, when)
      if (m.delay > 0) modEnv.offset.setValueAtTime(0, mA)
      modEnv.offset.linearRampToValueAtTime(1, mA + mAtt)
      modEnv.offset.setValueAtTime(1, mH)
      if (m.sustain < 1) modEnv.offset.setTargetAtTime(m.sustain, mH, Math.max(0.002, m.decay / 11.513))
      if (v.modEnvToPitch !== 0) {
        const g = ctx.createGain()
        g.gain.value = v.modEnvToPitch
        modEnv.connect(g)
        g.connect(src.detune)
      }
      if (filter && v.modEnvToFilter !== 0) {
        const g = ctx.createGain()
        g.gain.value = v.modEnvToFilter
        modEnv.connect(g)
        g.connect(filter.detune)
      }
      modEnv.start(when)
      extras.push(modEnv)
    }
    // 调制 LFO（三角波）→ 音高 / 滤波 / 音量
    if (v.modLfo.toPitch !== 0 || (filter && v.modLfo.toFilter !== 0) || trem) {
      const lfo = ctx.createOscillator()
      lfo.type = 'triangle'
      lfo.frequency.value = v.modLfo.hz
      if (v.modLfo.toPitch !== 0) {
        const g = ctx.createGain()
        g.gain.value = v.modLfo.toPitch
        lfo.connect(g)
        g.connect(src.detune)
      }
      if (filter && v.modLfo.toFilter !== 0) {
        const g = ctx.createGain()
        g.gain.value = v.modLfo.toFilter
        lfo.connect(g)
        g.connect(filter.detune)
      }
      if (trem) {
        const depth = 1 - dbToGain(-Math.abs(v.modLfo.toVolumeDb))
        trem.gain.value = 1 - depth / 2
        const g = ctx.createGain()
        g.gain.value = depth / 2
        lfo.connect(g)
        g.connect(trem.gain)
      }
      lfo.start(when + v.modLfo.delay)
      extras.push(lfo)
    }
    // 颤音 LFO → 音高
    if (v.vibLfo.toPitch !== 0) {
      const lfo = ctx.createOscillator()
      lfo.type = 'triangle'
      lfo.frequency.value = v.vibLfo.hz
      const g = ctx.createGain()
      g.gain.value = v.vibLfo.toPitch
      lfo.connect(g)
      g.connect(src.detune)
      lfo.start(when + v.vibLfo.delay)
      extras.push(lfo)
    }

    const offset = Math.max(0, Math.min(buffer.duration - 0.001, v.startOffset / rate))
    const endSec = Number.isFinite(v.endOffset) ? Math.min(buffer.duration, v.endOffset / rate) : buffer.duration
    // 采样时间轴的推进速度（缓冲自己的采样率 WebAudio 会换算好，这里只剩变调的倍数）
    const speed = Math.pow(2, v.pitchCents / 1200)
    if (loop) src.start(when, offset)
    else src.start(when, offset, Math.max(0.001, endSec - offset))
    const naturalEnd = loop ? Number.POSITIVE_INFINITY : when + (endSec - offset) / Math.max(0.01, speed)
    let released = false
    let stopped = Number.POSITIVE_INFINITY
    const stopAt = (at: number): void => {
      if (at >= stopped) return
      stopped = at
      try {
        src.stop(at)
        for (const node of extras) node.stop(at)
      } catch {
        // 已经停了
      }
      handle.end = at
    }
    const handle: VoiceHandle = {
      start: when,
      end: loop ? when + 3600 : naturalEnd,
      release: (tr) => {
        if (released) return
        released = true
        const t = Math.max(when, tr)
        const r = Math.max(0.012, Math.min(20, v.volEnv.release))
        amp.gain.cancelAndHoldAtTime(t)
        amp.gain.setTargetAtTime(0, t, r / 11.513)
        if (modEnv) {
          modEnv.offset.cancelAndHoldAtTime(t)
          modEnv.offset.setTargetAtTime(0, t, Math.max(0.005, v.modEnv.release / 11.513))
        }
        // 循环方式 3：按住时循环，松开后把采样剩下的部分（琴槌 / 制音器声之类）放完
        if (loop && v.loopMode === 3) this.unloopAt(src, t)
        stopAt(Math.min(naturalEnd, t + r + 0.05))
        this.live.delete(handle)
      },
      cut: (tc) => {
        const t = Math.max(when, tc)
        released = true
        amp.gain.cancelAndHoldAtTime(t)
        amp.gain.setTargetAtTime(0, t, CUT_TAU)
        stopAt(Math.min(naturalEnd, t + CUT_TAU * 8))
        this.live.delete(handle)
      }
    }
    this.live.add(handle)
    src.onended = () => this.live.delete(handle)
    return handle
  }

  /** 在 at 这一刻关掉循环：实时播放用定时器（误差十几毫秒，释放段里听不出来），离线渲染记下来等 installOfflineUnloops */
  private unloopAt(src: AudioBufferSourceNode, at: number): void {
    const ctx = this.ctx
    if (isOffline(ctx)) {
      this.unloops.push({ at, src })
      return
    }
    const delay = Math.max(0, (at - ctx.currentTime) * 1000)
    globalThis.setTimeout(() => {
      src.loop = false
    }, delay)
  }
}

/** 拿一个已经 resolve 的 promise 的值（没好就是 null）。导出前 prepare 过，所以都是好的 */
const settled = new WeakMap<Promise<AudioBuffer | null>, AudioBuffer | null>()

function peekResolved(task: Promise<AudioBuffer | null> | undefined): AudioBuffer | null {
  if (!task) return null
  if (settled.has(task)) return settled.get(task) ?? null
  void task.then((value) => settled.set(task, value))
  return null
}

/**
 * 准备好这些音要用的采样，并登记到同步表里（之后 noteOnSync 能直接拿到）。
 * 导出一首曲子前按「每条轨 × 用到的键位 / 力度」调一次。
 *
 * 返回没准备好的采样（空数组 = 全好了）。内置音色的合成失败只是这一次（Worker 出错、正好碰上预热被撤），
 * 先自动再要一次；还不行的交给调用方决定 —— 导出不能把缺音的结果按曲子指纹落盘（之后会一直复用）。
 */
export async function prepareSamples(font: SoundFont, preset: SfPreset, notes: Iterable<readonly [number, number]>): Promise<SfSample[]> {
  const need = new Set<SfSample>()
  for (const [key, vel] of notes) for (const v of resolveVoices(font, preset, key, vel)) need.add(v.sample)
  const failed: SfSample[] = []
  await Promise.all(
    [...need].map(async (s) => {
      let task = sampleBuffer(font, s)
      let value = await task
      // 失败的内置采样在 await 回来之前就已经从缓存里拿掉了，再要一次会重新排
      if (!value && s.lazy) {
        task = sampleBuffer(font, s)
        value = await task
      }
      settled.set(task, value)
      if (!value) failed.push(s)
    })
  )
  return failed
}

/**
 * 预热：选中一个音色时把 [keyLo, keyHi] 这段键区（两个力度层都要）的采样先准备好，之后在小键盘上按不用等。
 * 只预热看得见的键区 —— 整个预设全合成 / 全解码的话，连着浏览几十个音色内存会一路涨。
 * 返回撤销函数：换音色 / 换八度时调，内置音色还没开始合成的那些从队列里拿掉（别人也在等的不动）。
 */
export function prewarmPreset(font: SoundFont, preset: SfPreset, keyLo = 0, keyHi = 127): () => void {
  const token = Symbol('prewarm')
  const need = new Set<SfSample>()
  for (const pz of preset.zones) {
    const inst = font.instruments[pz.instrument]
    if (!inst) continue
    for (const iz of inst.zones) {
      const s = font.samples[iz.sample]
      const lo = Math.max(keyLo, pz.keyLo, iz.keyLo)
      const hi = Math.min(keyHi, pz.keyHi, iz.keyHi)
      if (s?.playable && lo <= hi) need.add(s)
    }
  }
  const tasks = new Map<SfSample, Promise<AudioBuffer | null>>()
  for (const s of need) {
    const task = sampleBuffer(font, s, { prewarm: token })
    tasks.set(s, task)
    void task.then((value) => settled.set(task, value))
  }
  return () => {
    const map = bufferCache.get(font)
    for (const [s, task] of tasks) {
      // 撤掉的任务马上从缓存里拿掉（不等它的失败结果回来），紧接着再要同一段采样的会重新排
      if (s.lazy?.cancel?.(token) && map?.get(s.index) === task) map.delete(s.index)
    }
  }
}

/**
 * 这个声部按住 holdSec 秒再松开，从起音算多久之后彻底停下（秒）—— 和 scheduleVoice 的停源时刻一致。
 * 采样得先准备好（拿不到缓冲返回 0）。导出循环段时用它算要预滚多长。
 */
export function voiceSpan(font: SoundFont, v: SfVoice, holdSec: number): number {
  const buffer = peekResolved(bufferCache.get(font)?.get(v.sample.index))
  if (!buffer) return 0
  const rate = v.sample.rate
  const loopLen = v.loopEnd - v.loopStart
  const loop = (v.loopMode === 1 || v.loopMode === 3) && loopLen >= MIN_LOOP_FRAMES && v.loopStart >= 0 && v.loopEnd / rate <= buffer.duration + 0.001
  const offset = Math.max(0, Math.min(buffer.duration - 0.001, v.startOffset / rate))
  const endSec = Number.isFinite(v.endOffset) ? Math.min(buffer.duration, v.endOffset / rate) : buffer.duration
  const speed = Math.pow(2, v.pitchCents / 1200)
  const natural = loop ? Number.POSITIVE_INFINITY : (endSec - offset) / Math.max(0.01, speed)
  const release = Math.max(0.012, Math.min(20, v.volEnv.release))
  return Math.min(natural, Math.max(0.01, holdSec) + release + 0.05)
}

export { findPreset }
