import type { ClipAudioFx } from '@kb/composition-graph'
import { previewLog } from './previewLog'

/**
 * 预览里还会出声的最高倍率。和原来的夹紧上限（4）一致，≤ 4 的行为一点没变；
 * 超过它（只会来自变速曲线的「音频同步变速」）按静音处理，见 applyVoice。
 */
const AUDIO_RATE_AUDIBLE_MAX = 4

export type MixVoiceNeed = {
  key: string
  src: string
  time: number
  volume: number
  /** 音速：只改时长不改音调 */
  speed?: number
  /** 音调：半音，只改音调不改时长（granular 移调） */
  pitch?: number
  /** 音像：-1 全左 ~ 1 全右 */
  pan?: number
  /** 音频效果（修声工序）。不传 = 全关 */
  fx?: ClipAudioFx
}

/**
 * 一路声轨的效果链。
 *
 * 节点**一次建好、永不增删**，靠「关位等于旁路」的取值来开关：
 * highpass 10Hz、lowpass 20kHz、shelf/peaking 增益 0dB、压缩比 1 且阈值 0 都是听不出来的，
 * 而按需插拔节点意味着每帧都可能重连图 —— 重连会产生咔嗒声，而且和移调节点的插拔互相打架。
 *
 * 顺序和导出侧（`export-ffmpeg/audioMix.ts` 的 `fxChain`）保持一致：
 * 高通 → 低通 → 三段EQ → 去齿音 → 压缩 →（干/湿并联的混响）→ 链尾。
 * 降噪 / 噪声门 / 响度标准化不在这里：浏览器没有对应节点，只在导出生效。
 */
type VoiceFx = {
  hp: BiquadFilterNode
  lp: BiquadFilterNode
  eqLow: BiquadFilterNode
  eqMid: BiquadFilterNode
  eqHigh: BiquadFilterNode
  deEss: BiquadFilterNode
  comp: DynamicsCompressorNode
  reverb: ConvolverNode
  dry: GainNode
  wet: GainNode
  /** 链尾。移调节点插在它和 panner 之间 */
  tail: GainNode
}

type Voice = {
  el: HTMLAudioElement
  source: MediaElementAudioSourceNode
  gain: GainNode
  fx: VoiceFx
  panner: StereoPannerNode
  shifter: AudioWorkletNode | null
  src: string
}

/**
 * 混响用的脉冲响应：指数衰减噪声。
 *
 * 不用外部 IR 文件 —— 那要随包分发、要走文件协议、失败了还得兜底。
 * 口播要的「空间感」只是一点尾巴，程序化生成的衰减噪声完全够用，而且一个 AudioContext
 * 只算一次（2 秒立体声约 350KB）。
 */
function buildImpulseResponse(ctx: AudioContext): AudioBuffer {
  const seconds = 1.8
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds))
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate)
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel)
    for (let i = 0; i < length; i += 1) {
      const t = i / length
      // 前 8ms 留一点起始延迟，听起来才像一个房间而不是一层糊在人声上的噪声
      const preDelay = i < ctx.sampleRate * 0.008 ? 0 : 1
      data[i] = (Math.random() * 2 - 1) * (1 - t) ** 3.2 * preDelay
    }
  }
  return buffer
}

/**
 * 移调 worklet：双抽头颗粒（granular）+ 半窗互补交叉淡化。
 * 一个抽头以 2^(semi/12) 的速率扫过环形缓冲，另一个错开半周期，
 * 两个 Hann 窗之和恒为 1，所以音量不会周期性起伏。
 */
const PITCH_SHIFT_WORKLET = `
class KbPitchShift extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'pitch', defaultValue: 0, minValue: -24, maxValue: 24, automationRate: 'k-rate' }]
  }
  constructor() {
    super()
    this.len = Math.max(256, Math.round(sampleRate * 0.05))
    this.states = []
    this.phase = 0
  }
  state(index) {
    while (this.states.length <= index) {
      this.states.push({ buf: new Float32Array(this.len), w: 0 })
    }
    return this.states[index]
  }
  tap(buf, w, delay) {
    const len = buf.length
    let index = w - 1 - delay
    while (index < 0) index += len
    const base = Math.floor(index)
    const i0 = base % len
    const i1 = (i0 + 1) % len
    const frac = index - base
    return buf[i0] * (1 - frac) + buf[i1] * frac
  }
  process(inputs, outputs, params) {
    const input = inputs[0] || []
    const output = outputs[0] || []
    const channels = output.length
    if (!channels) return true
    const frames = output[0].length
    const semi = params.pitch && params.pitch.length ? params.pitch[0] : 0
    const ratio = Math.pow(2, semi / 12)
    const len = this.len
    let phase = this.phase
    for (let c = 0; c < channels; c++) {
      const out = output[c]
      const src = input[c] || input[0] || null
      const st = this.state(c)
      const buf = st.buf
      let w = st.w
      let p = phase
      for (let i = 0; i < frames; i++) {
        buf[w] = src ? src[i] || 0 : 0
        w = (w + 1) % len
        const pB = (p + 0.5) % 1
        const gA = 0.5 - 0.5 * Math.cos(6.283185307179586 * p)
        const gB = 0.5 - 0.5 * Math.cos(6.283185307179586 * pB)
        out[i] = this.tap(buf, w, p * (len - 2)) * gA + this.tap(buf, w, pB * (len - 2)) * gB
        p += (ratio - 1) / len
        if (p >= 1) p -= 1
        else if (p < 0) p += 1
      }
      st.w = w
      phase = p
    }
    this.phase = phase
    return true
  }
}
registerProcessor('kb-pitch-shift', KbPitchShift)
`

export class PreviewMixer {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private readonly voices = new Map<string, Voice>()
  private shifterReady = false
  private shifterFailed = false
  /** 正在注册移调 worklet：避免同一个 AudioContext 重复 addModule 导致处理器重名报错 */
  private shifterPending = false
  /** 上次汇总混音状态的时间：sync 每帧都跑，日志必须节流。 */
  private lastSyncLogAt = 0
  /** 混响脉冲响应：一个 AudioContext 只生成一次，所有声轨共用 */
  private impulse: AudioBuffer | null = null

  private ensure(): AudioContext {
    if (!this.ctx || !this.master) {
      this.ctx = new AudioContext()
      this.master = this.ctx.createGain()
      this.master.connect(this.ctx.destination)
      previewLog.info('mixer', 'AudioContext 已创建', {
        state: this.ctx.state,
        sampleRate: this.ctx.sampleRate,
        有audioWorklet: Boolean(this.ctx.audioWorklet)
      })
    }
    if (this.ctx.state === 'suspended') {
      // 「预览完全没声音」的头号原因：自动播放策略要求先有用户手势。
      // 每次 resume 都记（节流），能看出是一直被挂起还是偶发。
      previewLog.count('mixer.resume')
      const ctx = this.ctx
      void ctx.resume().then(
        () => {
          previewLog.debug('mixer', 'AudioContext 已恢复', { state: ctx.state })
        },
        (error: unknown) => {
          previewLog.error('mixer', 'AudioContext 恢复失败，预览不会有声音', error, {
            state: ctx.state
          })
        }
      )
    }
    this.ensureShifter(this.ctx)
    return this.ctx
  }

  /** 移调 worklet 需要异步注册；没就绪前音调先不生效，下一帧会自动补上。 */
  private ensureShifter(ctx: AudioContext): void {
    if (this.shifterReady || this.shifterFailed || this.shifterPending) return
    if (!ctx.audioWorklet) {
      // 没有 audioWorklet → 音调参数永远不生效，用户会觉得「调了没用」
      this.shifterFailed = true
      previewLog.warn('mixer', '当前环境没有 AudioWorklet，音调（半音）参数不会生效')
      return
    }
    this.shifterPending = true
    try {
      const url = URL.createObjectURL(new Blob([PITCH_SHIFT_WORKLET], { type: 'text/javascript' }))
      void ctx.audioWorklet
        .addModule(url)
        .then(() => {
          this.shifterReady = true
          previewLog.info('mixer', '移调 worklet 已注册，音调参数可用')
        })
        .catch((error: unknown) => {
          this.shifterFailed = true
          previewLog.error('mixer', '移调 worklet 注册失败，音调参数不会生效', error)
        })
        .finally(() => {
          this.shifterPending = false
          URL.revokeObjectURL(url)
        })
    } catch (error) {
      this.shifterPending = false
      this.shifterFailed = true
      previewLog.error('mixer', '构建移调 worklet 失败，音调参数不会生效', error)
    }
  }

  /** Optional post-fader tap. Never creates an audio device for a silent project. */
  get programAudio(): AudioNode | null {
    return this.master
  }

  setMasterVolume(volume: number): void {
    if (!this.master) return
    this.master.gain.value = Math.min(1, Math.max(0, volume))
  }

  private setVoiceGain(voice: Voice, volume: number): void {
    const next = Math.min(2, Math.max(0, volume))
    const ctx = this.ctx
    if (ctx) voice.gain.gain.setTargetAtTime(next, ctx.currentTime, 0.015)
    else voice.gain.gain.value = next
  }

  /**
   * 写这一路的增益 / 效果 / 倍率 / 声像 / 音调。
   *
   * 返回 false = 倍率超出预览能出声的范围（> AUDIO_RATE_AUDIBLE_MAX），这一路这一帧按静音处理，
   * 调用方要把元素停住、不做漂移纠偏（见 sync）。
   */
  private applyVoice(voice: Voice, need: MixVoiceNeed): boolean {
    const ctx = this.ctx
    const rawSpeed = need.speed ?? 1
    /**
     * 音速属性本身被夹在 0.25~4，所以 > 4 只可能来自变速曲线的「音频同步变速」（曲线能到 100×）。
     *
     * Chromium 的保音调变速（WSOLA）在 4× 以上公开资料和实测都是「直接静掉」（各版本不完全一致），
     * 而 playbackRate 超过 16 还会抛 NotSupportedError。与其让它时有时无地出怪声或抛错，不如在 > 4 时明确静音：
     * 增益压到 0、**不碰** playbackRate（元素由 sync 停住，倍率写多少都听不见，越界的值还会抛错），
     * 也不做漂移纠偏。回到 4× 以内时 sync 的常规纠偏会把它 seek 回正确位置再 play。
     * ≤ 4 的行为和原来完全一样（包括 0.25 的下限夹紧）。导出走 atempo 串联，高倍率照样有声音。
     */
    const audible = !(Number.isFinite(rawSpeed) && rawSpeed > AUDIO_RATE_AUDIBLE_MAX)
    this.setVoiceGain(voice, audible ? need.volume : 0)
    this.applyVoiceFx(voice, need.fx)
    if (audible) {
      const speed = Math.min(AUDIO_RATE_AUDIBLE_MAX, Math.max(0.25, Number.isFinite(rawSpeed) ? rawSpeed : 1))
      if (Math.abs(voice.el.playbackRate - speed) > 0.001) {
        try {
          voice.el.playbackRate = speed
          // 音速不改音调；音调交给 worklet，两者互不干扰
          voice.el.preservesPitch = true
        } catch (error) {
          // 0.25~4 本来都是合法值，走到这里说明环境异常；只记不抛，别打断整轮混音
          previewLog.count('mixer.rateRejected')
          previewLog.debug('mixer', '音频元素拒绝了这个倍率，按原倍率继续', {
            想设: speed,
            detail: error instanceof Error ? `${error.name}: ${error.message}` : String(error)
          })
        }
      }
    } else {
      previewLog.count('mixer.rateMuted')
      if (previewLog.counterOf('mixer.rateMuted') === 1) {
        previewLog.warn('mixer', `音频同步变速的倍率超过 ${AUDIO_RATE_AUDIBLE_MAX}×，预览里这段静音（导出正常变速）`, {
          key: voice.src.length > 120 ? `${voice.src.slice(0, 120)}…` : voice.src,
          倍率: Number(rawSpeed.toFixed(2)),
          说明: '浏览器的保音调变速在 4× 以上基本不出声，预览这段明确静音；导出用 atempo 串联，能到 100×'
        })
      }
    }
    if (ctx) {
      const pan = Math.min(1, Math.max(-1, need.pan ?? 0))
      if (Math.abs(voice.panner.pan.value - pan) > 0.01) voice.panner.pan.value = pan
    }
    this.setVoicePitch(voice, need.pitch ?? 0)
    return audible
  }

  private setVoicePitch(voice: Voice, semitones: number): void {
    const ctx = this.ctx
    if (!ctx) return
    const wanted = Math.abs(semitones) > 0.05
    if (wanted && !voice.shifter && this.shifterReady) {
      try {
        const node = new AudioWorkletNode(ctx, 'kb-pitch-shift')
        // 插在**效果链尾**和 panner 之间（以前插在 gain 之后，现在 gain 之后是效果链）。
        // 移调放最后：颗粒移调会带一点颗粒感，让它去处理已经修好的声音，而不是让
        // 压缩/EQ 去追一段被移调过的信号。
        voice.fx.tail.disconnect()
        voice.fx.tail.connect(node)
        node.connect(voice.panner)
        voice.shifter = node
        previewLog.debug('mixer', '已为该声轨接入移调节点', { semitones })
      } catch (error) {
        this.shifterFailed = true
        previewLog.error('mixer', '接入移调节点失败，音调不会生效', error, { semitones })
      }
    }
    if (wanted && !voice.shifter && this.shifterFailed) {
      // 用户设了音调但移调链路不可用：只记一次，避免逐帧刷屏
      previewLog.count('mixer.pitchUnavailable')
      if (previewLog.counterOf('mixer.pitchUnavailable') === 1) {
        previewLog.warn('mixer', '设置了音调但移调链路不可用，声音音调不会改变', { semitones })
      }
    }
    if (!wanted && voice.shifter) {
      try {
        voice.shifter.disconnect()
      } catch (error) {
        previewLog.debug('mixer', '断开移调节点失败（通常无害）', {
          detail: error instanceof Error ? error.message : String(error)
        })
      }
      voice.fx.tail.disconnect()
      voice.fx.tail.connect(voice.panner)
      voice.shifter = null
    }
    if (voice.shifter) {
      const param = voice.shifter.parameters.get('pitch')
      if (param && Math.abs(param.value - semitones) > 0.01) param.value = semitones
    }
  }

  pauseAll(): void {
    for (const voice of this.voices.values()) {
      if (!voice.el.paused) voice.el.pause()
    }
  }

  sync(needs: MixVoiceNeed[], playing: boolean, scrubbing: boolean, userVolume: number, forceSync: boolean, liveReview = false): void {
    const ctx = this.ensure()
    this.setMasterVolume(userVolume)
    const keep = new Set(needs.map((need) => need.key))
    for (const key of [...this.voices.keys()]) {
      if (keep.has(key)) continue
      this.disposeVoice(key)
    }
    if (userVolume <= 0 || scrubbing || !playing) {
      this.pauseAll()
      if (!playing || scrubbing) {
        for (const need of needs) {
          const voice = this.ensureVoice(ctx, need)
          if (!voice) continue
          this.applyVoice(voice, need)
          if (forceSync && !voice.el.seeking) {
            try {
              voice.el.currentTime = Math.max(0, need.time)
            } catch {
              /* ignore */
            }
          }
        }
      }
      return
    }
    let maxDrift = 0
    let notReady = 0
    for (const need of needs) {
      const voice = this.ensureVoice(ctx, need)
      if (!voice) continue
      if (!this.applyVoice(voice, need)) {
        /**
         * 倍率超出可出声范围（> 4×，见 applyVoice）：增益已经压到 0，这里把元素停住、不纠偏。
         * 不停的话它按旧倍率继续播、目标却以几十倍前进，每帧都超 0.4s 容差 → 每帧一次 seek，
         * 白白占着解码；不出声也不算进最大偏移，免得日志里报出吓人的「音画偏移」。
         */
        if (!voice.el.paused) voice.el.pause()
        continue
      }
      const drift = Math.abs(voice.el.currentTime - need.time)
      const correcting = (forceSync || drift > 0.4) && !voice.el.seeking
      /**
       * 只统计「这一轮之后仍然存在」的偏移。
       *
       * 起播那一下所有声轨都还停在暂停时的位置，强制对齐（forceSync）马上就把它们拉回来了；
       * 原来把对齐之前的差值也算进去，日志里每次按播放都会出现「音频与画面最大偏移 20641ms」
       * 这种吓人的警告，真正的漂移反而被淹没。正在对齐的这一路按 0 记，下一轮再看它对上了没有。
       */
      if (!correcting && drift > maxDrift) maxDrift = drift
      if (correcting) {
        try {
          voice.el.currentTime = Math.max(0, need.time)
        } catch (error) {
          // seek 失败 → 这一路音频会和画面越错越远
          previewLog.count('mixer.seekFailed')
          previewLog.debug('mixer', '音频 seek 失败，该声轨会和画面错开', {
            key: need.key,
            目标: Number(need.time.toFixed(3)),
            当前: Number(voice.el.currentTime.toFixed(3)),
            detail: error instanceof Error ? error.message : String(error)
          })
        }
      }
      // 独立直播回看可能受窗口采集拖慢。如果每次画面到达都已偏移超过 0.4 秒，
      // 反复 seek 会使“等下一帧再 play”一直没有机会执行。让浏览器在 seek 完成时
      // 直接起播。暂停、静音或切镜仍由 pauseAll / disposeVoice 同步取消。
      if (voice.el.paused && (liveReview || (!voice.el.seeking && voice.el.readyState >= 2))) {
        void voice.el.play().catch((error: unknown) => {
          // 播放被拒（自动播放策略 / 解码失败）→ 这一路完全没声音
          previewLog.count('mixer.playRejected')
          previewLog.debug('mixer', '音频播放被拒，该声轨不会出声', {
            key: need.key,
            readyState: voice.el.readyState,
            mediaError: voice.el.error?.code,
            detail: error instanceof Error ? `${error.name}: ${error.message}` : String(error)
          })
        })
      }
      if (voice.el.readyState < 2) notReady += 1
    }
    // 每 2 秒汇总一次混音状态：声轨数、最大偏移、未就绪数。
    // 「有的音频没声/不同步」时先看这一行，再决定往 seek 还是 play 方向查。
    const now = performance.now()
    if (now - this.lastSyncLogAt > 2000) {
      this.lastSyncLogAt = now
      previewLog.debug('mixer', '混音状态', {
        声轨数: needs.length,
        最大偏移ms: Math.round(maxDrift * 1000),
        未就绪: notReady,
        主音量: Number(userVolume.toFixed(2)),
        ctx状态: ctx.state,
        seek失败累计: previewLog.counterOf('mixer.seekFailed'),
        播放被拒累计: previewLog.counterOf('mixer.playRejected')
      })
      if (maxDrift > 0.4) {
        previewLog.warn('mixer', `音频与画面最大偏移 ${Math.round(maxDrift * 1000)}ms`, {
          声轨数: needs.length
        })
      }
      if (notReady > 0) {
        previewLog.warn('mixer', `有 ${notReady} 路音频还没就绪（readyState<2），这些声轨暂时没声音`)
      }
    }
  }

  /** 建一路效果链并接好线（节点固定，见 VoiceFx 的注释） */
  private buildVoiceFx(ctx: AudioContext): VoiceFx {
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 10
    hp.Q.value = 0.707
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 20000
    lp.Q.value = 0.707
    const eqLow = ctx.createBiquadFilter()
    eqLow.type = 'lowshelf'
    eqLow.frequency.value = 180
    const eqMid = ctx.createBiquadFilter()
    eqMid.type = 'peaking'
    eqMid.frequency.value = 1200
    eqMid.Q.value = 0.9
    const eqHigh = ctx.createBiquadFilter()
    eqHigh.type = 'highshelf'
    eqHigh.frequency.value = 5000
    const deEss = ctx.createBiquadFilter()
    deEss.type = 'peaking'
    deEss.frequency.value = 6500
    deEss.Q.value = 3.2
    const comp = ctx.createDynamicsCompressor()
    // ratio 的合法下限就是 1，配上 threshold 0 等于旁路
    comp.threshold.value = 0
    comp.knee.value = 6
    comp.ratio.value = 1
    comp.attack.value = 0.005
    comp.release.value = 0.18
    const reverb = ctx.createConvolver()
    if (!this.impulse) this.impulse = buildImpulseResponse(ctx)
    reverb.buffer = this.impulse
    const dry = ctx.createGain()
    dry.gain.value = 1
    const wet = ctx.createGain()
    wet.gain.value = 0
    const tail = ctx.createGain()
    tail.gain.value = 1
    hp.connect(lp)
    lp.connect(eqLow)
    eqLow.connect(eqMid)
    eqMid.connect(eqHigh)
    eqHigh.connect(deEss)
    deEss.connect(comp)
    comp.connect(dry)
    dry.connect(tail)
    comp.connect(reverb)
    reverb.connect(wet)
    wet.connect(tail)
    return { hp, lp, eqLow, eqMid, eqHigh, deEss, comp, reverb, dry, wet, tail }
  }

  /**
   * 把音频效果写进节点。
   *
   * 每帧都会调，所以只在值真的变了才写（AudioParam 每次赋值都会排一个自动化事件）。
   * 映射关系同时也是导出侧 ffmpeg 参数的依据，两边必须一致，改这里记得一起改
   * `export-ffmpeg/audioMix.ts` 的 `fxChain`。
   */
  private applyVoiceFx(voice: Voice, fx?: ClipAudioFx): void {
    const node = voice.fx
    const set = (param: AudioParam, value: number, eps = 0.01): void => {
      if (Math.abs(param.value - value) > eps) param.value = value
    }
    if (!fx) {
      set(node.hp.frequency, 10, 0.5)
      set(node.lp.frequency, 20000, 0.5)
      set(node.eqLow.gain, 0)
      set(node.eqMid.gain, 0)
      set(node.eqHigh.gain, 0)
      set(node.deEss.gain, 0)
      set(node.comp.threshold, 0)
      set(node.comp.ratio, 1)
      set(node.dry.gain, 1)
      set(node.wet.gain, 0)
      set(node.tail.gain, 1)
      return
    }
    set(node.hp.frequency, fx.highpassHz > 0.5 ? fx.highpassHz : 10, 0.5)
    set(node.lp.frequency, fx.lowpassHz > 0.5 ? fx.lowpassHz : 20000, 0.5)
    set(node.eqLow.gain, fx.eqLowDb)
    set(node.eqMid.gain, fx.eqMidDb)
    set(node.eqHigh.gain, fx.eqHighDb)
    // 去齿音：6.5kHz 钟形最多压 14dB
    set(node.deEss.gain, -fx.deEss * 14)
    if (fx.compress > 0.001) {
      set(node.comp.threshold, -6 - fx.compress * 24)
      set(node.comp.ratio, 1 + fx.compress * 7)
      // 压缩会把整体音量拉低，补一点增益回去（最多 +6dB），否则用户以为「压缩就是变小声」
      set(node.tail.gain, 10 ** ((fx.compress * 6) / 20))
    } else {
      set(node.comp.threshold, 0)
      set(node.comp.ratio, 1)
      set(node.tail.gain, 1)
    }
    set(node.dry.gain, 1 - fx.reverb * 0.35)
    set(node.wet.gain, fx.reverb * 0.45)
  }

  private ensureVoice(ctx: AudioContext, need: MixVoiceNeed): Voice | null {
    const existing = this.voices.get(need.key)
    if (existing && existing.src === need.src) return existing
    if (existing) this.disposeVoice(need.key)
    const el = document.createElement('audio')
    el.preload = 'auto'
    el.crossOrigin = 'anonymous'
    el.src = need.src
    el.load()
    // 文件不存在/编码不支持时 media 元素会报 error，这一路就永远没声音
    el.addEventListener(
      'error',
      () => {
        previewLog.count('mixer.mediaError')
        previewLog.error('mixer', '音频元素加载失败，该声轨不会出声', undefined, {
          key: need.key,
          src: need.src.length > 200 ? `${need.src.slice(0, 200)}…` : need.src,
          mediaErrorCode: el.error?.code,
          mediaErrorMessage: el.error?.message
        })
      },
      { once: true }
    )
    let source: MediaElementAudioSourceNode
    try {
      source = ctx.createMediaElementSource(el)
    } catch (error) {
      // 同一个 media 元素被接过两次就会抛；结果是这一路彻底静音
      previewLog.count('mixer.createSourceFailed')
      previewLog.error('mixer', '创建音频源节点失败，该声轨完全静音', error, {
        key: need.key,
        src: need.src.length > 200 ? `${need.src.slice(0, 200)}…` : need.src
      })
      return null
    }
    const gain = ctx.createGain()
    gain.gain.value = need.volume
    const panner = ctx.createStereoPanner()
    const fx = this.buildVoiceFx(ctx)
    source.connect(gain)
    gain.connect(fx.hp)
    fx.tail.connect(panner)
    panner.connect(this.master!)
    const voice: Voice = { el, source, gain, fx, panner, shifter: null, src: need.src }
    this.voices.set(need.key, voice)
    previewLog.debug('mixer', '新建声轨', {
      key: need.key,
      当前声轨数: this.voices.size,
      volume: need.volume,
      speed: need.speed,
      pitch: need.pitch,
      pan: need.pan
    })
    return voice
  }

  private disposeVoice(key: string): void {
    const voice = this.voices.get(key)
    if (!voice) return
    voice.el.pause()
    voice.el.removeAttribute('src')
    voice.el.load()
    try {
      voice.source.disconnect()
      voice.gain.disconnect()
      // 效果链的每个节点都要断：漏掉一个就会留下悬挂节点，长时间编辑后表现为叠音/越来越糊
      for (const node of [
        voice.fx.hp,
        voice.fx.lp,
        voice.fx.eqLow,
        voice.fx.eqMid,
        voice.fx.eqHigh,
        voice.fx.deEss,
        voice.fx.comp,
        voice.fx.reverb,
        voice.fx.dry,
        voice.fx.wet,
        voice.fx.tail
      ]) {
        node.disconnect()
      }
      voice.panner.disconnect()
      voice.shifter?.disconnect()
    } catch (error) {
      // 断连失败会留下悬挂节点，长时间编辑后可能表现为「声音越来越糊/叠音」
      previewLog.count('mixer.disposeFailed')
      previewLog.debug('mixer', '声轨断连失败，可能留下悬挂音频节点', {
        key,
        detail: error instanceof Error ? error.message : String(error)
      })
    }
    this.voices.delete(key)
  }

  dispose(): void {
    previewLog.info('mixer', '释放混音器', { 声轨数: this.voices.size })
    for (const key of [...this.voices.keys()]) this.disposeVoice(key)
    if (this.ctx) {
      void this.ctx.close().catch((error: unknown) => {
        previewLog.debug('mixer', '关闭 AudioContext 失败', {
          detail: error instanceof Error ? error.message : String(error)
        })
      })
      this.ctx = null
      this.master = null
    }
  }
}
