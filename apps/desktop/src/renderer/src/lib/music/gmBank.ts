/**
 * 内置音色库的「乐谱」：GM 1 的 128 个旋律音色 + 两套鼓组，每个音色用 gmVoices.ts 里的哪种发声方法、什么参数，
 * 采样怎么铺（根音间隔、力度分层、叠层失谐），SoundFont 包络 / 滤波 / LFO 怎么设。
 *
 * 全部参数和发声方法都是本项目自己写的，不含任何第三方采样或音色数据 —— 内置音色库的版权完全归本项目，可以随软件商用分发。
 *
 * 这里是纯数据 + 纯函数（synthLayout / renderSynth）：Worker 里合成、Node 里跑自检用的是同一份。
 * 改了任何一个参数或发声方法，都要把 BUILTIN_BANK_VERSION 加一：渲染出的 wav 按内容指纹复用，
 * 版本不变就会一直复用改之前的声音。
 */
import { renderPreset } from '../sfx/engine'
import type { SfxPreset } from '../sfx/types'
import { Rng, hashString } from '../sfx/rng'
import { G } from './soundfont'
import {
  SR,
  VOWELS,
  drawbars,
  fmFrames,
  isInt,
  modalFrames,
  normalizeRms,
  pluckFrames,
  pulse,
  renderFm,
  renderModal,
  renderPluck,
  renderStruck,
  renderSustain,
  saw,
  square,
  struckFrames,
  sustainLayout,
  table,
  tilt,
  type FmVoice,
  type Formant,
  type ModalVoice,
  type PluckVoice,
  type StruckVoice,
  type SustainVoice
} from './gmVoices'

/** 内置音色库版本（进渲染指纹；改了发声就加一） */
export const BUILTIN_BANK_VERSION = 3

export type SfxVoice = { type: 'sfx'; preset: SfxPreset; maxDur: number }
export type Voice = StruckVoice | ModalVoice | PluckVoice | FmVoice | SustainVoice | SfxVoice
export type Gens = ReadonlyArray<readonly [number, number]>

export type LayerDef = {
  voice: Voice
  /** 采样根音：lo..hi 每 step 半音一个（最低 / 最高的区域一直铺到 0 / 127） */
  lo: number
  hi: number
  step: number
  /** 力度分层：2 = 软（0–79）/ 硬（80–127），两层音色亮度不同，音量由力度曲线管 */
  layers: 1 | 2
  gens: Gens
  /** 叠层失谐合唱：每项 [音分, 声像 -1..1] 一个区域（同一个采样） */
  unison?: ReadonlyArray<readonly [number, number]>
  /** 音量微调（dB）：各音色之间平衡响度 */
  gain: number
}

export type InstrumentDef = {
  program: number
  main: LayerDef
  /** 叠在上面的第二层（风琴的打击音、新世纪铺底里的钟声…） */
  extra?: LayerDef
  /** 力度 → 亮度：力度 0 时比满力度暗多少音分（实现为一条负向线性调制器） */
  velBright?: number
  /** 没有力度层次（风笛）：取消默认的力度 → 音量调制器 */
  noVelocity?: boolean
}

export type DrumPiece = { name: string; preset: SfxPreset; gainDb: number; exclusive?: number; pan?: number; maxDur?: number }

// ── 生成器写法 ──────────────────────────────────────────────────────────

const tc = (sec: number): number => Math.round(1200 * Math.log2(Math.max(0.001, sec)))
const absCents = (hz: number): number => Math.round(1200 * Math.log2(hz / 8.176))
/** dB → initialAttenuation（厘贝；发声时按 E-mu 惯例 ×0.4，这里先除回去） */
export const attenuationOf = (db: number): number => Math.round((Math.max(0, db) * 10) / 0.4)

/** 自带衰减的一次性采样：包络不衰减，松键按 release 收 */
const oneShot = (release: number, extra: Gens = []): Gens => [[G.releaseVolEnv, tc(release)], ...extra]
/** 持续类：起音 / 释放（衰减段不用：循环段就是稳态） */
const env = (attack: number, release: number, extra: Gens = []): Gens => [[G.attackVolEnv, tc(attack)], [G.releaseVolEnv, tc(release)], ...extra]
const vib = (hz: number, cents: number, delay: number): Gens => [[G.freqVibLFO, absCents(hz)], [G.vibLfoToPitch, cents], [G.delayVibLFO, tc(delay)]]
const trem = (hz: number, db: number): Gens => [[G.freqModLFO, absCents(hz)], [G.modLfoToVolume, Math.round(db * 10)]]
const reverb = (percent: number): Gens => [[G.reverbEffectsSend, Math.round(percent * 10)]]
const lowpass = (hz: number, qDb = 0): Gens => [[G.initialFilterFc, absCents(hz)], [G.initialFilterQ, Math.round(qDb * 10)]]
/** 滤波包络（用调制包络）：cents 抬多少、起 / 衰时长、持续在峰值的多少 */
const filterEnv = (cents: number, attack: number, decay: number, sustainShare: number): Gens => [
  [G.modEnvToFilterFc, cents], [G.attackModEnv, tc(attack)], [G.decayModEnv, tc(decay)], [G.sustainModEnv, Math.round((1 - sustainShare) * 1000)]
]
/** 起音音高滑入（用调制包络）：从 cents 音分处在 time 秒内滑回正音（铜管、萨克斯、尺八的「找音」） */
const scoop = (cents: number, time: number): Gens => [[G.modEnvToPitch, cents], [G.attackModEnv, tc(0.001)], [G.decayModEnv, tc(time)], [G.sustainModEnv, 1000]]
/** 慢速滤波扫动（用调制 LFO） */
const lfoFilter = (hz: number, cents: number): Gens => [[G.freqModLFO, absCents(hz)], [G.modLfoToFilterFc, cents]]

const U2 = (cents: number, pan = 0.5): ReadonlyArray<readonly [number, number]> => [[-cents, -pan], [cents, pan]]
const U3 = (cents: number, pan = 0.55): ReadonlyArray<readonly [number, number]> => [[-cents, -pan], [0, 0], [cents * 0.9, pan]]

function L(voice: Voice, lo: number, hi: number, o: Partial<Omit<LayerDef, 'voice' | 'lo' | 'hi'>> = {}): LayerDef {
  const sustained = voice.type === 'sustain' || voice.type === 'sfx'
  return { voice, lo, hi, step: o.step ?? (sustained ? 12 : 6), layers: o.layers ?? (sustained ? 1 : 2), gens: o.gens ?? [], unison: o.unison, gain: o.gain ?? 0 }
}

// ── 发声方法的常用写法 ──────────────────────────────────────────────────

const grand: StruckVoice = { type: 'struck', strings: 3, detune: 0.9, inharm: 0.0004, strike: 0.12, tilt: 0.6, hammer: [1400, 5200], t60: 9, prompt: 0.7, promptScale: 0.28, noise: 0.04, maxDur: 12 }

const modal = (modes: ModalVoice['modes'], o: Partial<ModalVoice>): ModalVoice => ({
  type: 'modal', modes, t60: 1, keyTrack: 0.3, hardness: [0.5, 0.9], attack: 0.001, noise: 0.03, noiseTone: 4000, maxDur: 2, ...o
})

const pluck = (o: Partial<PluckVoice>): PluckVoice => ({ type: 'pluck', t60: 3, keyTrack: 0.5, bright: [0.5, 0.7], pick: 0.15, excite: [2500, 5000], maxDur: 3, ...o })

const organ = (setting: string, o: Partial<SustainVoice> = {}): SustainVoice => ({
  type: 'sustain', base: 2, spectrum: drawbars(setting), attack: 0.01, onsetNoise: 0.08, onsetTone: 3500, onsetDecay: 0.003, maxH: 200, ...o
})

const bowed = (formants: readonly Formant[], o: Partial<SustainVoice> = {}): SustainVoice => ({
  type: 'sustain', spectrum: tilt(1), formants, attack: 0.12, darkTilt: 1.2, onsetNoise: 0.12, onsetTone: 3000, onsetDecay: 0.05,
  loopNoise: 0.025, noiseTone: 3500, noiseQ: 0.7, maxH: 160, ...o
})

const brass = (formants: readonly Formant[], o: Partial<SustainVoice> = {}): SustainVoice => ({
  type: 'sustain', spectrum: tilt(0.75), formants, attack: 0.04, darkTilt: 2, onsetNoise: 0.06, onsetTone: 2000, onsetDecay: 0.015,
  loopNoise: 0.01, noiseTone: 2500, maxH: 100, ...o
})

const reed = (formants: readonly Formant[], o: Partial<SustainVoice> = {}): SustainVoice => ({
  type: 'sustain', spectrum: tilt(0.6), formants, attack: 0.03, darkTilt: 1.2, onsetNoise: 0.08, onsetTone: 2500, onsetDecay: 0.02,
  loopNoise: 0.04, noiseTone: 3000, noiseQ: 0.6, maxH: 90, ...o
})

const flute = (values: readonly number[], o: Partial<SustainVoice> = {}): SustainVoice => ({
  type: 'sustain', spectrum: table(values), attack: 0.06, darkTilt: 0.5, onsetNoise: 0.1, onsetTone: 2500, onsetDecay: 0.03,
  loopNoise: 0.06, noiseTone: 2000, noiseQ: 0.5, maxH: 24, ...o
})

const synth = (spectrum: (k: number) => number, o: Partial<SustainVoice> = {}): SustainVoice => ({ type: 'sustain', spectrum, attack: 0.01, maxH: 140, ...o })

const fm = (pairs: FmVoice['pairs'], o: Partial<FmVoice> = {}): FmVoice => ({ type: 'fm', pairs, keyTrack: 0.5, attack: 0.001, maxDur: 4, ...o })

const sfxHit = (model: string, params: Record<string, number | string | boolean>, post: SfxPreset['post'] = {}): SfxPreset => ({
  id: `gm-${model}-${JSON.stringify(params)}`,
  name: model,
  category: 'impact',
  layers: [{ model, params }],
  post
})

const sfxVoice = (model: string, params: Record<string, number | string | boolean>, maxDur: number, post: SfxPreset['post'] = {}): SfxVoice => ({
  type: 'sfx', preset: sfxHit(model, params, post), maxDur
})

const VIOLIN: readonly Formant[] = [[290, 0.5, 6], [470, 0.4, 4], [1100, 0.6, 2], [2800, 0.8, 7]]
const ENSEMBLE: readonly Formant[] = [[300, 0.8, 4], [800, 0.8, 2], [2500, 1, 4]]

/** 管弦齐奏：一个和弦（根音、五度、八度、十度…）每个音 6 个谐波，一起衰减 */
function chordModes(intervals: readonly number[]): ModalVoice['modes'] {
  const modes: Array<readonly [number, number, number]> = []
  intervals.forEach((s, i) => {
    for (let h = 1; h <= 6; h += 1) modes.push([Math.pow(2, s / 12) * h, (1 / h) * (i === 0 ? 1 : 0.7), 1 / (1 + 0.15 * (h - 1))])
  })
  return modes
}

// ── GM 128 ──────────────────────────────────────────────────────────────

const DEFS: InstrumentDef[] = [
  // 钢琴
  { program: 0, main: L(grand, 21, 108, { gens: oneShot(0.4, reverb(12)) }) },
  { program: 1, main: L({ ...grand, tilt: 0.42, hammer: [2400, 8500], t60: 8 }, 21, 108, { gens: oneShot(0.4, reverb(12)) }) },
  { program: 2, main: L({ ...grand, strings: 2, detune: 1.6, inharm: 0.00022, tilt: 0.5, hammer: [2000, 6000], t60: 5, noise: 0.02, maxDur: 8 }, 21, 108, { gens: oneShot(0.3, reverb(10)), unison: U2(4, 0.3) }) },
  { program: 3, main: L({ ...grand, detune: 11, tilt: 0.55, hammer: [1800, 6000], t60: 7 }, 21, 108, { gens: oneShot(0.35, reverb(10)) }) },
  {
    program: 4,
    main: L(fm([{ c: 1, m: 1, index: [0.35, 1.7], indexDecay: 0.4, level: 1, t60: 4 }, { c: 1, m: 14, index: [0.2, 1], indexDecay: 0.05, level: 0.35, t60: 1.2 }], { maxDur: 5 }), 28, 103, { gens: oneShot(0.35, reverb(12)) })
  },
  {
    program: 5,
    main: L(
      fm([
        { c: 1, m: 1, index: [0.5, 1.4], indexDecay: 0.6, level: 1, t60: 3 },
        { c: 1, m: 14, index: [0.5, 2], indexDecay: 0.12, level: 0.55, t60: 1.6 },
        { c: 2, m: 1, index: [0.1, 0.4], indexDecay: 0.3, level: 0.15, t60: 2 }
      ], { maxDur: 4.5 }),
      28, 103, { gens: oneShot(0.35, reverb(15)), unison: U2(5, 0.35) }
    )
  },
  { program: 6, main: L(pluck({ t60: 3.2, keyTrack: 0.6, bright: [0.88, 0.94], pick: 0.12, excite: [7000, 10000], body: [[180, 1.5, 0.2], [420, 2, 0.15], [2200, 1.2, 0.1]], maxDur: 3.5 }), 29, 89, { gens: oneShot(0.15, reverb(15)), unison: [[-2.5, -0.15], [2.5, 0.15]] }) },
  { program: 7, main: L(pluck({ t60: 1.6, bright: [0.85, 0.95], pick: 0.07, excite: [4500, 9000], pickup: 0.11, maxDur: 2.2 }), 29, 89, { gens: oneShot(0.07) }) },

  // 半音阶打击乐
  { program: 8, main: L(modal([[1, 1, 1], [2, 0.1, 0.5], [2.76, 0.16, 0.35], [5.4, 0.05, 0.15]], { t60: 2.8, keyTrack: 0.4, hardness: [0.4, 0.8], noise: 0.03, noiseTone: 5000, maxDur: 3 }), 60, 108, { gens: oneShot(0.6, reverb(15)), gain: -2 }) },
  { program: 9, main: L(modal([[1, 1, 1], [2.756, 0.35, 0.45], [5.404, 0.18, 0.25], [8.933, 0.08, 0.12]], { t60: 3.5, hardness: [0.6, 1], attack: 0.0005, noise: 0.05, noiseTone: 7000, maxDur: 3.5 }), 72, 108, { gens: oneShot(0.8, reverb(15)), gain: -4 }) },
  { program: 10, main: L(modal([[1, 1, 1], [3.03, 0.08, 0.4], [5.97, 0.22, 0.25], [8.2, 0.06, 0.15]], { t60: 2.2, hardness: [0.7, 1], attack: 0.0003, noise: 0.08, noiseTone: 6000, maxDur: 2.5 }), 60, 108, { gens: oneShot(0.5, reverb(20)), gain: -3 }) },
  { program: 11, main: L(modal([[1, 1, 1], [4, 0.25, 0.35], [10, 0.05, 0.12]], { t60: 4.5, keyTrack: 0.35, hardness: [0.35, 0.75], attack: 0.002, noise: 0.02, noiseTone: 3000, maxDur: 4 }), 53, 89, { gens: oneShot(0.9, [...trem(5.5, 4), ...reverb(15)]), gain: -2 }) },
  { program: 12, main: L(modal([[1, 1, 1], [3.99, 0.22, 0.3], [9.2, 0.05, 0.12]], { t60: 1.1, keyTrack: 0.5, hardness: [0.3, 0.65], attack: 0.003, noise: 0.03, noiseTone: 2500, maxDur: 1.6 }), 36, 96, { gens: oneShot(0.3, reverb(10)) }) },
  { program: 13, main: L(modal([[1, 1, 1], [3, 0.3, 0.4], [6.2, 0.12, 0.2], [9.8, 0.05, 0.1]], { t60: 0.7, keyTrack: 0.4, hardness: [0.6, 1], attack: 0.0008, noise: 0.06, noiseTone: 4000, maxDur: 1.2 }), 65, 108, { gens: oneShot(0.2, reverb(10)), gain: -2 }) },
  { program: 14, main: L(modal([[1, 1, 1], [2, 0.45, 0.8], [3.01, 0.5, 0.6], [4.17, 0.35, 0.45], [5.43, 0.22, 0.35], [6.8, 0.12, 0.25]], { t60: 6, keyTrack: 0.25, attack: 0.0008, maxDur: 5 }), 60, 84, { gens: oneShot(1.5, reverb(20)), gain: -3 }) },
  { program: 15, main: L({ type: 'struck', strings: 2, detune: 3.5, inharm: 0.0003, strike: 0.1, tilt: 0.35, hammer: [3000, 7500], t60: 3.2, prompt: 0.6, promptScale: 0.35, noise: 0.06, maxDur: 3.5 }, 48, 96, { gens: oneShot(0.5, reverb(15)) }) },

  // 风琴
  { program: 16, main: L(organ('688600304'), 24, 96, { gens: env(0.004, 0.06, vib(6.2, 6, 0.05)), unison: U2(3, 0.3), gain: -3 }) },
  {
    program: 17,
    main: L(organ('878400000'), 24, 96, { gens: env(0.003, 0.05), gain: -3 }),
    extra: L(modal([[3, 1, 1]], { t60: 0.45, keyTrack: 0, hardness: [1, 1], attack: 0.0005, noise: 0, maxDur: 0.6 }), 24, 96, { step: 12, layers: 1, gens: oneShot(0.05), gain: -6 })
  },
  { program: 18, main: L(organ('888888888', { drive: 2.2 }), 24, 96, { gens: env(0.003, 0.06, vib(6.8, 10, 0)), unison: U2(7, 0.5), gain: -4 }) },
  {
    program: 19,
    main: L(organ('488765405', { spectrum: (k) => drawbars('488765405')(k) + (k === 10 || k === 12 || k === 16 ? 0.25 : 0), attack: 0.08, onsetNoise: 0.3, onsetTone: 3000, onsetDecay: 0.03, loopNoise: 0.015, noiseTone: 2000, maxH: 220 }), 24, 96, {
      gens: env(0.07, 0.6, reverb(35)),
      gain: -3
    })
  },
  { program: 20, main: L({ type: 'sustain', spectrum: tilt(0.8), formants: [[1200, 1.2, 6]], attack: 0.05, onsetNoise: 0.1, onsetTone: 2000, loopNoise: 0.03, noiseTone: 3000, maxH: 120 }, 36, 96, { gens: env(0.05, 0.15), unison: U2(3, 0.2), gain: -3 }) },
  { program: 21, main: L({ type: 'sustain', spectrum: tilt(0.9), formants: [[900, 1, 5], [2400, 1.2, 4]], attack: 0.03, onsetNoise: 0.05, loopNoise: 0.02, maxH: 120 }, 41, 96, { gens: env(0.03, 0.1, vib(5, 4, 0.1)), unison: [[-12, -0.35], [0, 0], [12, 0.35]], gain: -4 }) },
  { program: 22, velBright: 2400, main: L({ type: 'sustain', spectrum: tilt(0.7), formants: [[1500, 1, 8]], attack: 0.04, onsetNoise: 0.08, onsetTone: 2500, loopNoise: 0.05, noiseTone: 3000, maxH: 100 }, 60, 96, { gens: env(0.04, 0.1, vib(5.5, 12, 0.3)), gain: -2 }) },
  { program: 23, main: L({ type: 'sustain', spectrum: tilt(0.9), formants: [[700, 1, 5], [1800, 1.2, 3]], attack: 0.03, onsetNoise: 0.05, loopNoise: 0.02, maxH: 120 }, 41, 96, { gens: env(0.03, 0.1, vib(5, 3, 0.1)), unison: U2(5, 0.25), gain: -4 }) },

  // 吉他
  { program: 24, main: L(pluck({ t60: 3.6, bright: [0.35, 0.55], pick: 0.22, excite: [1800, 3800], body: [[105, 2, 0.5], [210, 2.5, 0.35], [420, 3, 0.2]], thump: 0.05, maxDur: 3.5 }), 40, 88, { gens: oneShot(0.3, reverb(10)) }) },
  { program: 25, main: L(pluck({ t60: 4.2, bright: [0.6, 0.8], pick: 0.14, excite: [3500, 7500], body: [[110, 2, 0.45], [220, 2.5, 0.3], [450, 3, 0.2]], click: 0.03, maxDur: 4 }), 40, 88, { gens: oneShot(0.3, reverb(10)) }) },
  { program: 26, main: L(pluck({ t60: 3.5, bright: [0.3, 0.45], pick: 0.25, excite: [1500, 3000], pickup: 0.24, maxDur: 3.5 }), 40, 88, { gens: oneShot(0.2, reverb(12)) }) },
  { program: 27, main: L(pluck({ t60: 4, bright: [0.6, 0.8], pick: 0.12, excite: [3000, 6500], pickup: 0.1, maxDur: 4 }), 40, 88, { gens: oneShot(0.2, reverb(12)), unison: U2(4, 0.3) }) },
  { program: 28, main: L(pluck({ t60: 0.35, bright: [0.4, 0.6], pick: 0.13, excite: [2500, 5000], pickup: 0.12, maxDur: 0.6 }), 40, 88, { gens: oneShot(0.06) }) },
  { program: 29, main: L(pluck({ t60: 5, bright: [0.7, 0.85], pick: 0.14, excite: [3000, 6000], pickup: 0.1, drive: 3.5, cab: 4200, maxDur: 4 }), 40, 88, { gens: oneShot(0.12), gain: -2 }) },
  { program: 30, main: L(pluck({ t60: 6, bright: [0.75, 0.9], pick: 0.12, excite: [3500, 6500], pickup: 0.1, drive: 9, cab: 3800, maxDur: 4.5 }), 40, 88, { gens: oneShot(0.12), unison: U2(6, 0.45), gain: -3 }) },
  { program: 31, main: L(modal([[1, 1, 1], [2, 0.08, 0.5], [3, 0.04, 0.3]], { t60: 3, keyTrack: 0.4, hardness: [0.8, 1], noise: 0.01, noiseTone: 3000, maxDur: 3 }), 52, 100, { gens: oneShot(0.4, reverb(15)), gain: -3 }) },

  // 贝斯
  { program: 32, main: L(pluck({ t60: 2.2, keyTrack: 0.4, bright: [0.2, 0.35], pick: 0.3, excite: [700, 1400], body: [[70, 2, 0.5], [140, 2.5, 0.3]], thump: 0.15, maxDur: 2.5 }), 28, 64, { gens: oneShot(0.12) }) },
  { program: 33, main: L(pluck({ t60: 3.2, keyTrack: 0.4, bright: [0.35, 0.5], pick: 0.2, excite: [1200, 2500], pickup: 0.12, thump: 0.08, maxDur: 3 }), 28, 67, { gens: oneShot(0.1) }) },
  { program: 34, main: L(pluck({ t60: 3, keyTrack: 0.4, bright: [0.55, 0.7], pick: 0.1, excite: [2200, 4500], pickup: 0.1, click: 0.08, maxDur: 3 }), 28, 67, { gens: oneShot(0.1) }) },
  { program: 35, main: L(pluck({ t60: 3.5, keyTrack: 0.4, bright: [0.3, 0.4], pick: 0.3, excite: [900, 1800], pickup: 0.2, maxDur: 3.5 }), 28, 67, { gens: oneShot(0.12, vib(5, 6, 0.4)) }) },
  { program: 36, main: L(pluck({ t60: 2.2, keyTrack: 0.4, bright: [0.75, 0.9], pick: 0.06, excite: [4000, 8000], pickup: 0.1, click: 0.35, thump: 0.2, maxDur: 2.4 }), 28, 67, { gens: oneShot(0.1) }) },
  { program: 37, main: L(pluck({ t60: 2, keyTrack: 0.4, bright: [0.85, 0.95], pick: 0.05, excite: [5000, 9000], pickup: 0.08, click: 0.45, thump: 0.15, maxDur: 2.2 }), 28, 67, { gens: oneShot(0.1) }) },
  { program: 38, main: L(synth(saw, { maxH: 120 }), 24, 60, { gens: [...env(0.002, 0.06), ...lowpass(420, 6), ...filterEnv(3600, 0.001, 0.3, 0.3)] }) },
  { program: 39, main: L(synth(square), 24, 60, { gens: [...env(0.002, 0.05), ...lowpass(600, 9), ...filterEnv(3000, 0.001, 0.2, 0.2)] }) },

  // 弦乐
  { program: 40, velBright: 2400, main: L(bowed(VIOLIN), 55, 103, { gens: env(0.08, 0.25, [...vib(5.6, 16, 0.3), ...reverb(15)]) }) },
  { program: 41, velBright: 2400, main: L(bowed([[230, 0.5, 6], [380, 0.4, 4], [900, 0.6, 2], [2200, 0.8, 6]]), 48, 91, { gens: env(0.08, 0.25, [...vib(5.4, 15, 0.3), ...reverb(15)]) }) },
  { program: 42, velBright: 2400, main: L(bowed([[110, 0.5, 4], [220, 0.4, 6], [450, 0.6, 4], [1000, 0.8, 2], [2000, 0.9, 4]]), 36, 79, { gens: env(0.1, 0.3, [...vib(5.2, 14, 0.35), ...reverb(15)]) }) },
  { program: 43, velBright: 2400, main: L(bowed([[70, 0.5, 4], [140, 0.5, 6], [300, 0.7, 3], [800, 0.9, 2]], { attack: 0.15 }), 28, 67, { gens: env(0.12, 0.3, [...vib(5, 10, 0.4), ...reverb(12)]) }) },
  { program: 44, main: L(bowed(ENSEMBLE, { onsetNoise: 0.05 }), 36, 96, { gens: env(0.06, 0.3, [...trem(11.5, 9), ...reverb(20)]), unison: U3(8), gain: -3 }) },
  { program: 45, main: L(pluck({ t60: 0.9, keyTrack: 0.4, bright: [0.35, 0.5], pick: 0.3, excite: [1500, 3000], body: [[290, 1.5, 0.5], [470, 1.5, 0.35], [1100, 2, 0.2]], maxDur: 1.2 }), 36, 96, { gens: oneShot(0.2, reverb(20)) }) },
  { program: 46, main: L(pluck({ t60: 5, bright: [0.4, 0.6], pick: 0.35, excite: [2000, 4500], body: [[180, 2, 0.35], [360, 2.5, 0.2]], maxDur: 4.5 }), 24, 103, { gens: oneShot(1.2, reverb(20)) }) },
  {
    program: 47,
    main: L(modal([[1, 1, 1], [1.5, 0.55, 0.8], [1.98, 0.35, 0.6], [2.44, 0.22, 0.45], [2.93, 0.12, 0.35]], { t60: 2.4, keyTrack: 0.2, hardness: [0.3, 0.7], attack: 0.004, noise: 0.15, noiseTone: 800, noiseDecay: 0.04, drop: 0.02, dropTime: 0.06, maxDur: 2.8 }), 36, 60, {
      gens: oneShot(0.8, reverb(20))
    })
  },

  // 合奏
  { program: 48, velBright: 3000, main: L(bowed(ENSEMBLE, { attack: 0.2, darkTilt: 1, onsetNoise: 0.04, loopNoise: 0.02 }), 36, 96, { gens: env(0.25, 0.5, [...vib(5.3, 10, 0.35), ...reverb(20)]), unison: U3(9), gain: -3 }) },
  { program: 49, velBright: 3600, main: L(bowed(ENSEMBLE, { attack: 0.3, darkTilt: 1, onsetNoise: 0.03, loopNoise: 0.02 }), 36, 96, { gens: env(0.6, 0.8, [...vib(5.2, 10, 0.4), ...reverb(25)]), unison: U3(9), gain: -3 }) },
  { program: 50, main: L(synth(saw, { attack: 0.05 }), 36, 96, { gens: [...env(0.35, 0.6), ...lowpass(3500, 1), ...reverb(20)], unison: U3(12, 0.6), gain: -4 }) },
  { program: 51, main: L(synth(pulse(0.3), { attack: 0.05 }), 36, 96, { gens: [...env(0.2, 0.5), ...lowpass(4500), ...reverb(20)], unison: U2(10, 0.6), gain: -4 }) },
  { program: 52, main: L({ type: 'sustain', spectrum: tilt(1.2), formants: VOWELS.a, attack: 0.18, darkTilt: 0.8, loopNoise: 0.03, noiseTone: 2500, maxH: 120 }, 36, 84, { gens: env(0.2, 0.5, [...vib(5, 14, 0.25), ...reverb(25)]), unison: U3(10), gain: -3 }) },
  { program: 53, main: L({ type: 'sustain', spectrum: tilt(1.3), formants: VOWELS.u, attack: 0.15, darkTilt: 0.6, loopNoise: 0.02, noiseTone: 2000, maxH: 120 }, 36, 84, { gens: env(0.15, 0.4, [...vib(5, 10, 0.25), ...reverb(25)]), unison: U2(8, 0.4), gain: -3 }) },
  { program: 54, main: L({ type: 'sustain', spectrum: tilt(1.4), formants: VOWELS.o, attack: 0.12, maxH: 120 }, 36, 84, { gens: env(0.12, 0.4, [...vib(5.5, 10, 0.2), ...reverb(25)]), unison: U2(7, 0.4), gain: -3 }) },
  { program: 55, main: L(modal(chordModes([0, 7, 12, 16, 19, 24]), { t60: 0.55, keyTrack: 0.1, hardness: [0.8, 1], attack: 0.002, noise: 0.35, noiseTone: 1500, noiseDecay: 0.03, maxDur: 1.2 }), 48, 84, { gens: oneShot(0.2, reverb(25)), gain: -2 }) },

  // 铜管
  { program: 56, velBright: 4200, main: L(brass([[1200, 0.7, 8], [2500, 0.8, 4]]), 52, 91, { gens: env(0.02, 0.12, [...vib(5.5, 10, 0.35), ...scoop(-30, 0.07), ...reverb(12)]) }) },
  { program: 57, velBright: 4200, main: L(brass([[600, 0.7, 7], [1400, 0.8, 4]], { attack: 0.05 }), 40, 77, { gens: env(0.03, 0.15, [...vib(5.2, 8, 0.4), ...scoop(-20, 0.08), ...reverb(12)]) }) },
  { program: 58, velBright: 3600, main: L(brass([[250, 0.7, 6], [600, 0.8, 3]], { spectrum: tilt(1), attack: 0.06 }), 28, 65, { gens: env(0.04, 0.15, [...scoop(-15, 0.08), ...reverb(10)]) }) },
  { program: 59, velBright: 2400, main: L(brass([[1800, 0.4, 12], [3200, 0.5, 6]], { spectrum: (k) => (isInt(k) ? (k === 1 ? 0.3 : Math.pow(k, -0.4)) : 0) }), 52, 91, { gens: env(0.02, 0.1, [...vib(5.5, 8, 0.35), ...reverb(12)]) }) },
  { program: 60, velBright: 3600, main: L(brass([[400, 0.8, 5], [900, 0.8, 2]], { spectrum: tilt(1.2), attack: 0.08, darkTilt: 1.5 }), 41, 77, { gens: env(0.05, 0.25, [...vib(5, 6, 0.4), ...reverb(20)]) }) },
  { program: 61, velBright: 4200, main: L(brass([[900, 0.8, 6], [2200, 0.9, 4]], { spectrum: tilt(0.8) }), 36, 91, { gens: env(0.03, 0.2, [...scoop(-20, 0.06), ...reverb(15)]), unison: U3(8), gain: -3 }) },
  { program: 62, velBright: 2400, main: L(synth(saw), 36, 96, { gens: [...env(0.02, 0.2), ...lowpass(900, 2), ...filterEnv(3600, 0.06, 0.5, 0.6)], unison: U2(9, 0.5), gain: -3 }) },
  { program: 63, main: L(synth((k) => saw(k) + 0.6 * square(k)), 36, 96, { gens: [...env(0.08, 0.3), ...lowpass(1200, 3), ...filterEnv(3000, 0.12, 0.6, 0.5)], unison: U2(7, 0.4), gain: -3 }) },

  // 簧管
  { program: 64, velBright: 3600, main: L(reed([[1100, 0.7, 6], [2700, 0.8, 6]]), 56, 88, { gens: env(0.03, 0.12, [...vib(5.2, 14, 0.3), ...scoop(-25, 0.06), ...reverb(12)]) }) },
  { program: 65, velBright: 3600, main: L(reed([[800, 0.7, 6], [2000, 0.8, 6]]), 49, 81, { gens: env(0.03, 0.12, [...vib(5.2, 14, 0.3), ...scoop(-25, 0.06), ...reverb(12)]) }) },
  { program: 66, velBright: 3600, main: L(reed([[550, 0.7, 6], [1500, 0.8, 6]]), 44, 76, { gens: env(0.03, 0.12, [...vib(5, 14, 0.3), ...scoop(-25, 0.06), ...reverb(12)]) }) },
  { program: 67, velBright: 3600, main: L(reed([[350, 0.7, 6], [1000, 0.8, 5]]), 36, 69, { gens: env(0.04, 0.15, [...vib(5, 12, 0.35), ...scoop(-20, 0.07), ...reverb(12)]) }) },
  {
    program: 68,
    velBright: 2400,
    main: L(reed([[1100, 0.5, 10], [2900, 0.6, 5]], { spectrum: (k) => (isInt(k) ? (k === 1 ? 0.35 : k === 2 ? 0.8 : Math.pow(k, -0.6)) : 0), darkTilt: 0.8, onsetNoise: 0.05, loopNoise: 0.015, maxH: 80 }), 58, 91, {
      gens: env(0.03, 0.1, [...vib(5.5, 8, 0.3), ...reverb(15)])
    })
  },
  {
    program: 69,
    velBright: 2400,
    main: L(reed([[900, 0.5, 9], [2300, 0.6, 4]], { spectrum: (k) => (isInt(k) ? (k === 1 ? 0.45 : k === 2 ? 0.8 : Math.pow(k, -0.7)) : 0), darkTilt: 0.8, onsetNoise: 0.05, loopNoise: 0.015, maxH: 80 }), 52, 81, {
      gens: env(0.03, 0.12, [...vib(5.2, 8, 0.3), ...reverb(15)])
    })
  },
  {
    program: 70,
    velBright: 2400,
    main: L(reed([[450, 0.5, 9], [1150, 0.6, 4]], { spectrum: (k) => (isInt(k) ? (k === 1 ? 0.5 : Math.pow(k, -0.7)) : 0), darkTilt: 0.8, onsetNoise: 0.05, loopNoise: 0.015, maxH: 80 }), 34, 72, {
      gens: env(0.04, 0.12, [...vib(5, 6, 0.35), ...reverb(15)])
    })
  },
  {
    program: 71,
    velBright: 3000,
    main: L(reed([[1500, 1, 3]], { spectrum: (k) => (isInt(k) ? (Math.round(k) % 2 === 1 ? 1 / k : 0.06 / k) : 0), darkTilt: 0.8, onsetNoise: 0.04, loopNoise: 0.012, maxH: 80 }), 50, 91, {
      gens: env(0.03, 0.1, [...vib(5, 3, 0.4), ...reverb(12)])
    })
  },

  // 笛
  { program: 72, velBright: 1800, main: L(flute([1, 0.4, 0.15, 0.05], { loopNoise: 0.05, onsetNoise: 0.15, noiseTone: 4000 }), 74, 108, { gens: env(0.04, 0.1, [...vib(5.5, 10, 0.25), ...reverb(15)]) }) },
  { program: 73, velBright: 1800, main: L(flute([1, 0.32, 0.12, 0.05, 0.02]), 60, 96, { gens: env(0.05, 0.12, [...vib(5, 12, 0.25), ...reverb(15)]) }) },
  { program: 74, main: L(flute([1, 0.15, 0.08, 0.03], { loopNoise: 0.03, onsetNoise: 0.2, onsetDecay: 0.02, attack: 0.03 }), 60, 96, { gens: env(0.03, 0.08, reverb(12)) }) },
  { program: 75, main: L(flute([1, 0.2, 0.06], { loopNoise: 0.12, onsetNoise: 0.35, onsetTone: 1500, onsetDecay: 0.05 }), 60, 96, { gens: env(0.05, 0.15, [...vib(5, 8, 0.3), ...reverb(20)]) }) },
  { program: 76, main: L(flute([1, 0.05], { loopNoise: 0.2, noiseTone: 800, onsetNoise: 0.25, attack: 0.08 }), 60, 96, { gens: env(0.08, 0.2, reverb(15)) }) },
  { program: 77, main: L(flute([1, 0.35, 0.15, 0.06], { loopNoise: 0.15, noiseTone: 1800, onsetNoise: 0.3, attack: 0.08 }), 55, 91, { gens: env(0.06, 0.2, [...vib(5, 10, 0.4), ...scoop(-60, 0.15), ...reverb(20)]) }) },
  { program: 78, main: L(flute([1, 0.03], { loopNoise: 0.04, noiseTone: 3000, onsetNoise: 0.05, attack: 0.04 }), 72, 108, { gens: env(0.03, 0.08, [...vib(6, 15, 0.2), ...reverb(10)]), gain: -3 }) },
  { program: 79, main: L(flute([1, 0.06, 0.08, 0.02], { loopNoise: 0.03, onsetNoise: 0.08, attack: 0.04 }), 64, 96, { gens: env(0.03, 0.1, [...vib(5, 6, 0.3), ...reverb(15)]) }) },

  // 合成主音
  { program: 80, main: L(synth(square, { attack: 0.005, maxH: 120 }), 36, 96, { gens: [...env(0.004, 0.08, vib(5.5, 8, 0.3)), ...lowpass(6000)], gain: -4 }) },
  { program: 81, main: L(synth(saw, { attack: 0.005 }), 36, 96, { gens: [...env(0.004, 0.1, vib(5.5, 8, 0.3)), ...lowpass(5000)], gain: -4 }) },
  { program: 82, main: L(synth(table([1, 0.4, 0.2, 0.1]), { attack: 0.03, onsetNoise: 0.1, loopNoise: 0.08, noiseTone: 2500 }), 48, 96, { gens: env(0.02, 0.1, vib(6, 10, 0.1)), gain: -3 }) },
  { program: 83, main: L(synth(table([1, 0.5, 0.25, 0.12, 0.06]), { attack: 0.05, onsetNoise: 0.5, onsetTone: 3000, onsetDecay: 0.03 }), 48, 96, { gens: env(0.01, 0.1), gain: -3 }) },
  { program: 84, main: L(synth(saw, { formants: [[1500, 1, 6]], drive: 3, maxH: 120 }), 36, 96, { gens: [...env(0.005, 0.1), ...lowpass(4500)], gain: -5 }) },
  { program: 85, main: L({ type: 'sustain', spectrum: tilt(1.1), formants: VOWELS.a, attack: 0.05, loopNoise: 0.02, maxH: 120 }, 48, 96, { gens: env(0.04, 0.15, [...vib(5.5, 14, 0.25), ...reverb(12)]), unison: U2(6, 0.3), gain: -3 }) },
  { program: 86, main: L(synth((k) => saw(k) + (isInt(k / 1.5) ? 0.7 / (k / 1.5) : 0), { base: 2, attack: 0.005 }), 36, 96, { gens: [...env(0.004, 0.1), ...lowpass(5000)], gain: -5 }) },
  { program: 87, main: L(synth((k) => saw(k) + (isInt(k * 2) && Math.round(k * 2) % 2 === 1 ? 0.8 / (k * 2) : 0), { base: 2, attack: 0.005 }), 36, 96, { gens: [...env(0.004, 0.08), ...lowpass(4000, 3)], gain: -4 }) },

  // 合成铺底
  {
    program: 88,
    main: L(synth(table([1, 0.3, 0.15, 0.08, 0.04]), { attack: 0.2 }), 36, 96, { gens: env(0.5, 1.2, reverb(35)), unison: U2(8, 0.5), gain: -4 }),
    extra: L(fm([{ c: 1, m: 3.5, index: [0.8, 1.4], indexDecay: 0.6, level: 1, t60: 3 }], { keyTrack: 0.4, attack: 0.002, maxDur: 3 }), 36, 96, { step: 12, layers: 1, gens: oneShot(1.2, reverb(35)), gain: -8 })
  },
  { program: 89, main: L(synth(tilt(1.6), { attack: 0.3 }), 36, 96, { gens: [...env(0.8, 1.5, reverb(35)), ...lowpass(2400)], unison: U3(10), gain: -5 }) },
  { program: 90, main: L(synth(saw), 36, 96, { gens: [...env(0.08, 0.5), ...lowpass(2000, 2), ...filterEnv(2400, 0.02, 0.8, 0.5), ...reverb(25)], unison: U2(10, 0.6), gain: -5 }) },
  { program: 91, main: L({ type: 'sustain', spectrum: tilt(1.3), formants: VOWELS.o, attack: 0.3, loopNoise: 0.03, maxH: 120 }, 36, 96, { gens: env(0.7, 1.5, [...vib(4.8, 8, 0.3), ...reverb(40)]), unison: U3(10), gain: -5 }) },
  { program: 92, main: L(synth(table([1, 0.5, 0.2, 0.25, 0.1, 0.12, 0.05]), { attack: 0.3, loopNoise: 0.02 }), 36, 96, { gens: env(0.9, 1.2, [...vib(4, 6, 0.3), ...reverb(35)]), unison: U2(7, 0.5), gain: -5 }) },
  {
    program: 93,
    main: L(synth((k) => (isInt(k) ? ([1, 3, 5, 7, 11, 13].includes(Math.round(k)) ? 1 / Math.sqrt(k) : 0.05 / k) : 0), { attack: 0.3 }), 36, 96, {
      gens: [...env(0.6, 1.5, reverb(35)), ...lowpass(4000), ...lfoFilter(0.2, 1200)],
      unison: U2(12, 0.6),
      gain: -6
    })
  },
  { program: 94, main: L({ type: 'sustain', spectrum: tilt(1.2), formants: VOWELS.i, attack: 0.4, loopNoise: 0.05, noiseTone: 4000, maxH: 120 }, 36, 96, { gens: env(1, 2, reverb(45)), unison: U3(9), gain: -5 }) },
  { program: 95, main: L(synth(saw, { attack: 0.2 }), 36, 96, { gens: [...env(0.6, 1.5, reverb(35)), ...lowpass(800, 8), ...lfoFilter(0.15, 2400)], unison: U2(8, 0.5), gain: -5 }) },

  // 合成效果
  {
    program: 96,
    main: L(synth(table([1, 0.2, 0.05]), { attack: 0.2 }), 36, 96, { gens: env(0.4, 1.2, reverb(35)), gain: -9 }),
    extra: L(modal([[1, 1, 1], [2.4, 0.3, 0.4], [5.3, 0.1, 0.2]], { t60: 1.2, hardness: [0.8, 1], attack: 0.0005, noise: 0.05, noiseTone: 6000, echo: [0.22, 0.45], maxDur: 2.5 }), 36, 96, { step: 12, layers: 1, gens: oneShot(1, reverb(35)), gain: -3 })
  },
  { program: 97, main: L(synth(saw, { attack: 0.3 }), 36, 96, { gens: [...env(1.2, 2, reverb(45)), ...lowpass(1200, 4), ...lfoFilter(0.1, 1800)], unison: U2(10, 0.6), gain: -5 }) },
  { program: 98, main: L(fm([{ c: 1, m: 3.5, index: [1.2, 2.4], indexDecay: 0.8, level: 1, t60: 3.5 }, { c: 1, m: 7.1, index: [0.4, 0.8], indexDecay: 0.3, level: 0.3, t60: 1.5 }], { keyTrack: 0.4 }), 48, 108, { gens: oneShot(1.5, reverb(35)), gain: -4 }) },
  {
    program: 99,
    main: L(synth(tilt(1.4), { attack: 0.3, loopNoise: 0.04, noiseTone: 3000 }), 36, 96, { gens: env(0.6, 1.5, reverb(40)), unison: U2(8, 0.5), gain: -8 }),
    extra: L(pluck({ t60: 3, bright: [0.5, 0.6], pick: 0.2, excite: [2500, 4000], maxDur: 3 }), 36, 96, { step: 12, layers: 1, gens: oneShot(0.8, reverb(40)), gain: -2 })
  },
  {
    program: 100,
    main: L(synth(tilt(0.8), { attack: 0.2, loopNoise: 0.02, noiseTone: 6000 }), 36, 96, { gens: env(0.3, 1.2, reverb(35)), unison: U3(10), gain: -6 }),
    extra: L(fm([{ c: 1, m: 3.5, index: [0.6, 1], indexDecay: 0.5, level: 1, t60: 2.5 }], { keyTrack: 0.4, maxDur: 2.5 }), 36, 96, { step: 12, layers: 1, gens: oneShot(1, reverb(35)), gain: -10 })
  },
  { program: 101, main: L({ type: 'sustain', spectrum: tilt(1.2), formants: VOWELS.o, attack: 0.5, maxH: 120 }, 36, 96, { gens: [...env(1.5, 2, reverb(40)), ...lowpass(1500, 12), ...lfoFilter(0.3, 2400)], unison: U2(9, 0.5), gain: -6 }) },
  {
    program: 102,
    main: L(synth(table([1, 0.3, 0.1]), { attack: 0.3 }), 36, 96, { gens: env(0.8, 1.5, reverb(40)), gain: -10 }),
    extra: L(modal([[1, 1, 1], [2, 0.4, 0.6], [3, 0.2, 0.4]], { t60: 1, hardness: [0.6, 0.9], noise: 0.02, echo: [0.3, 0.5], maxDur: 3.5 }), 36, 96, { step: 12, layers: 1, gens: oneShot(1.2, reverb(35)), gain: -3 })
  },
  {
    program: 103,
    main: L(synth((k) => (isInt(k) ? (Math.round(k) % 3 === 1 ? 1 / k : 0.3 / k) : 0), { attack: 0.2 }), 36, 96, { gens: [...env(0.4, 1.5, reverb(35)), ...vib(3.5, 25, 0.1)], gain: -7 }),
    extra: L(fm([{ c: 1, m: 2.71, index: [2, 3], indexDecay: 1.5, level: 1, t60: 3 }], { keyTrack: 0.3, attack: 0.01, maxDur: 3 }), 36, 96, { step: 12, layers: 1, gens: oneShot(1, reverb(35)), gain: -5 })
  },

  // 民族乐器
  { program: 104, main: L(pluck({ t60: 4, bright: [0.8, 0.95], pick: 0.1, excite: [4000, 8000], buzz: 0.45, body: [[300, 2, 0.3], [800, 2, 0.25]], maxDur: 4 }), 48, 84, { gens: oneShot(0.5, reverb(15)) }) },
  { program: 105, main: L(pluck({ t60: 1.6, bright: [0.8, 0.95], pick: 0.08, excite: [5000, 9000], body: [[400, 3, 0.4], [1200, 4, 0.3]], click: 0.08, maxDur: 2 }), 48, 84, { gens: oneShot(0.2) }) },
  { program: 106, main: L(pluck({ t60: 1.8, bright: [0.8, 0.95], pick: 0.07, excite: [4500, 9000], buzz: 0.25, body: [[300, 3, 0.4], [900, 3, 0.3]], click: 0.15, maxDur: 2 }), 50, 86, { gens: oneShot(0.25, reverb(12)) }) },
  { program: 107, main: L(pluck({ t60: 3.2, bright: [0.55, 0.75], pick: 0.15, excite: [3000, 6500], body: [[200, 2, 0.35], [500, 2.5, 0.3], [1200, 3, 0.15]], click: 0.06, maxDur: 3.2 }), 43, 91, { gens: oneShot(0.6, reverb(20)) }) },
  { program: 108, main: L(modal([[1, 1, 1], [5.95, 0.15, 0.2], [14.2, 0.04, 0.1]], { t60: 1.4, keyTrack: 0.4, hardness: [0.5, 0.9], noise: 0.06, noiseTone: 3000, maxDur: 1.8 }), 60, 96, { gens: oneShot(0.5, reverb(15)) }) },
  { program: 109, noVelocity: true, main: L({ type: 'sustain', spectrum: tilt(0.4), formants: [[1000, 0.6, 6], [2500, 0.8, 6]], attack: 0.02, loopNoise: 0.02, drive: 1.5, maxH: 80 }, 55, 79, { gens: env(0.02, 0.1, reverb(15)), gain: -5 }) },
  { program: 110, velBright: 2400, main: L(bowed([[300, 0.5, 5], [1200, 0.6, 3], [3000, 0.8, 8]]), 55, 96, { gens: env(0.06, 0.2, [...vib(5.8, 8, 0.2), ...reverb(12)]) }) },
  {
    program: 111,
    main: L({ type: 'sustain', spectrum: (k) => (isInt(k) ? (k === 1 ? 0.4 : Math.pow(k, -0.35)) : 0), formants: [[1400, 0.5, 12], [3000, 0.6, 6]], attack: 0.02, darkTilt: 1, onsetNoise: 0.06, loopNoise: 0.02, drive: 1.3, maxH: 70 }, 60, 91, {
      gens: env(0.02, 0.1, [...vib(5.5, 18, 0.2), ...scoop(-30, 0.06), ...reverb(12)]),
      gain: -4
    })
  },

  // 打击乐
  { program: 112, main: L(modal([[1, 1, 0.9], [1.59, 0.65, 0.65], [2.14, 0.5, 0.5], [2.87, 0.32, 0.35], [3.44, 0.25, 0.28]], { t60: 1.2, keyTrack: 0.2, hardness: [0.7, 1], attack: 0.0005, noise: 0.04, noiseTone: 7000, maxDur: 1.8 }), 72, 108, { gens: oneShot(0.6, reverb(20)), gain: -4 }) },
  { program: 113, main: L(modal([[1, 1, 1], [1.5, 0.7, 0.8], [2.02, 0.4, 0.55], [2.74, 0.25, 0.4]], { t60: 0.6, keyTrack: 0.2, hardness: [0.7, 1], attack: 0.0006, noise: 0.06, noiseTone: 5000, maxDur: 1 }), 60, 96, { gens: oneShot(0.3), gain: -3 }) },
  { program: 114, main: L(modal([[1, 1, 1], [2, 0.5, 0.6], [3, 0.25, 0.4], [4.1, 0.1, 0.25]], { t60: 1.5, hardness: [0.4, 0.8], attack: 0.002, noise: 0.02, noiseTone: 3000, maxDur: 2 }), 52, 88, { gens: oneShot(0.4, reverb(15)) }) },
  { program: 115, main: L(modal([[1, 1, 1], [2.43, 0.35, 0.5], [3.87, 0.2, 0.33], [5.6, 0.08, 0.25]], { t60: 0.12, keyTrack: 0.2, hardness: [0.8, 1], attack: 0.0004, noise: 0.08, noiseTone: 3000, maxDur: 0.35 }), 60, 96, { gens: oneShot(0.1), gain: -2 }) },
  { program: 116, main: L(modal([[1, 1, 1], [1.59, 0.5, 0.6], [2.14, 0.35, 0.4], [2.3, 0.25, 0.35]], { t60: 0.9, keyTrack: 0.1, hardness: [0.4, 0.8], attack: 0.003, noise: 0.25, noiseTone: 400, noiseDecay: 0.03, drop: 0.15, dropTime: 0.05, maxDur: 1.5 }), 36, 60, { gens: oneShot(0.4, reverb(20)) }) },
  { program: 117, main: L(modal([[1, 1, 1], [1.59, 0.4, 0.5], [2.14, 0.25, 0.35]], { t60: 0.6, keyTrack: 0.1, hardness: [0.5, 0.9], attack: 0.002, noise: 0.15, noiseTone: 900, noiseDecay: 0.02, drop: 0.08, dropTime: 0.04, maxDur: 1 }), 40, 72, { gens: oneShot(0.3, reverb(15)) }) },
  { program: 118, main: L(modal([[1, 1, 1]], { t60: 0.5, keyTrack: 0.1, hardness: [1, 1], noise: 0.05, noiseTone: 2000, drop: 0.8, dropTime: 0.08, maxDur: 0.8 }), 36, 72, { gens: oneShot(0.2) }) },
  { program: 119, main: L(sfxVoice('cymbal', { kind: 'reverse', dur: 1.6 }, 2), 60, 60, { gens: oneShot(0.3), gain: -4 }) },

  // 音效
  { program: 120, main: L({ type: 'sfx', preset: { id: 'gm-fret', name: 'fret', category: 'foley', layers: [{ model: 'tones', params: { notes: 'C6 E6', voice: 'sine', slide: 1, step: 0.05, gate: 0.07, decay: 0.05, echo: 0, spread: 0 } }, { model: 'foley', params: { mode: 'cloth', dur: 0.15 }, gain: -8 }] }, maxDur: 0.6 }, 60, 60, { gens: oneShot(0.1), gain: -6 }) },
  { program: 121, main: L(sfxVoice('foley', { mode: 'breath', dur: 1 }, 1.4), 60, 60, { gens: oneShot(0.2), gain: -4 }) },
  { program: 122, main: L(sfxVoice('waves', { dur: 4 }, 4.5), 60, 60, { gens: oneShot(1), gain: -4 }) },
  { program: 123, main: L(sfxVoice('bird', { kind: 'sparrow', dur: 1.5 }, 2), 60, 60, { gens: oneShot(0.3), gain: -4 }) },
  { program: 124, main: L(sfxVoice('modal', { material: 'school', notes: 'E6 C6', strikes: 2, burst: 16, burstRate: 22, interval: 0.9, decay: 0.5 }, 2.5), 60, 60, { gens: oneShot(0.3), gain: -6 }) },
  { program: 125, main: L(sfxVoice('aircraft', { kind: 'helicopter', dur: 3 }, 3.2), 60, 60, { gens: oneShot(0.5), gain: -4 }) },
  { program: 126, main: L(sfxVoice('crowd', { mode: 'applause', dur: 3 }, 3.2), 60, 60, { gens: oneShot(0.5), gain: -4 }) },
  { program: 127, main: L(sfxVoice('weapon', { mode: 'gun' }, 1.5), 60, 60, { gens: oneShot(0.3), gain: -4 }) }
]

export const GM_DEFS: readonly InstrumentDef[] = DEFS

// ── 鼓组（bank 128） ────────────────────────────────────────────────────

const drum = (name: string, model: string, params: Record<string, number | string | boolean>, gainDb = 0, o: Partial<DrumPiece> = {}): DrumPiece => ({ name, preset: sfxHit(model, params), gainDb, ...o })
const tom = (name: string, pitch: number, pan: number): DrumPiece =>
  drum(name, 'impact', { dur: 0.6, pitch, drop: 7, bodyDecay: 0.32, click: 0.35, noise: 0.2, noiseTone: 1200 + pitch * 6 }, 0, { pan })

/** 标准鼓组（GM 键位 27–87） */
const STANDARD: Record<number, DrumPiece> = {
  27: drum('高 Q', 'tones', { notes: 'C7', voice: 'sine', decay: 0.06, gate: 0.03, echo: 0, spread: 0 }, -8),
  28: drum('拍击', 'click', { kind: 'pop', tone: 0.8 }, -4),
  29: drum('搓碟（推）', 'tape', { mode: 'scratch', dur: 0.25 }, -6),
  30: drum('搓碟（拉）', 'tape', { mode: 'scratch', dur: 0.35, curve: 0.8 }, -6),
  31: drum('鼓棒互击', 'click', { kind: 'wood', tone: 1.8, double: 0 }, -5),
  32: drum('方波咔嗒', 'tones', { notes: 'C6', voice: 'square', gate: 0.02, decay: 0.02, echo: 0, spread: 0 }, -10),
  33: drum('节拍器', 'click', { kind: 'mech', tone: 1.2 }, -6),
  34: drum('节拍器铃', 'modal', { material: 'small', tune: 5, decay: 0.5 }, -8),
  35: drum('底鼓 2', 'impact', { dur: 0.55, pitch: 55, drop: 18, dropTime: 0.03, bodyDecay: 0.32, click: 0.35, clickTone: 2200, noise: 0.04, sub: 0.35 }),
  36: drum('底鼓', 'impact', { dur: 0.5, pitch: 62, drop: 22, dropTime: 0.025, bodyDecay: 0.28, click: 0.55, clickTone: 3000, noise: 0.05, sub: 0.3 }),
  37: drum('鼓边', 'click', { kind: 'wood', tone: 1.4, double: 0 }, -4),
  38: drum('军鼓', 'impact', { dur: 0.35, pitch: 190, drop: 5, bodyDecay: 0.07, click: 0.5, noise: 0.85, noiseDecay: 0.16, noiseTone: 4200 }, -2),
  39: drum('拍手', 'foley', { mode: 'clap', count: 1 }, -3),
  40: drum('电军鼓', 'impact', { dur: 0.3, pitch: 210, drop: 6, bodyDecay: 0.05, click: 0.6, noise: 0.95, noiseDecay: 0.12, noiseTone: 5200 }, -2),
  41: tom('落地嗵鼓 低', 75, -0.35),
  42: drum('闭镲', 'cymbal', { kind: 'closed', dur: 0.12 }, -9, { exclusive: 1 }),
  43: tom('落地嗵鼓 高', 88, -0.25),
  44: drum('踩镲（脚）', 'cymbal', { kind: 'closed', dur: 0.1, size: 0.4 }, -11, { exclusive: 1 }),
  45: tom('嗵鼓 低', 105, -0.12),
  46: drum('开镲', 'cymbal', { kind: 'open', dur: 0.9 }, -9, { exclusive: 1 }),
  47: tom('嗵鼓 中低', 122, 0),
  48: tom('嗵鼓 中高', 140, 0.12),
  49: drum('吊镲', 'cymbal', { kind: 'crash', dur: 2.6 }, -5, { pan: 0.3, maxDur: 3 }),
  50: tom('嗵鼓 高', 160, 0.25),
  51: drum('叮叮镲', 'cymbal', { kind: 'ride', dur: 2.2 }, -8, { pan: -0.25, maxDur: 2.6 }),
  52: drum('中国镲', 'cymbal', { kind: 'china', dur: 2 }, -6, { maxDur: 2.4 }),
  53: drum('叮叮镲（钟）', 'modal', { material: 'small', tune: -7, decay: 1.2 }, -9, { pan: -0.25 }),
  54: drum('铃鼓', 'rattle', { kind: 'jingle', dur: 0.5, shakes: 1, rate: 6 }, -6),
  55: drum('水镲', 'cymbal', { kind: 'splash', dur: 1.1 }, -6),
  56: drum('牛铃', 'modal', { material: 'cowbell' }, -6),
  57: drum('吊镲 2', 'cymbal', { kind: 'crash', dur: 2.4, size: 0.7 }, -5, { pan: -0.3, maxDur: 3 }),
  58: drum('颤击器', 'rattle', { kind: 'keys', dur: 1, shakes: 8, rate: 12 }, -8),
  59: drum('叮叮镲 2', 'cymbal', { kind: 'ride', dur: 2, size: 0.45 }, -8, { pan: 0.25, maxDur: 2.4 }),
  60: drum('邦戈 高', 'impact', { dur: 0.3, pitch: 420, drop: 3, bodyDecay: 0.09, click: 0.5, noise: 0.15, noiseTone: 3000, sub: 0 }, -3, { pan: 0.2 }),
  61: drum('邦戈 低', 'impact', { dur: 0.35, pitch: 300, drop: 3, bodyDecay: 0.12, click: 0.45, noise: 0.15, noiseTone: 2600, sub: 0 }, -3, { pan: 0.25 }),
  62: drum('康加 闷', 'impact', { dur: 0.2, pitch: 330, drop: 2, bodyDecay: 0.05, click: 0.5, noise: 0.2, noiseTone: 2500, sub: 0 }, -3, { pan: -0.2 }),
  63: drum('康加 高', 'impact', { dur: 0.5, pitch: 330, drop: 2, bodyDecay: 0.22, click: 0.4, noise: 0.12, noiseTone: 2200, sub: 0 }, -3, { pan: -0.2 }),
  64: drum('康加 低', 'impact', { dur: 0.6, pitch: 220, drop: 2, bodyDecay: 0.28, click: 0.35, noise: 0.12, noiseTone: 1800, sub: 0 }, -3, { pan: -0.3 }),
  65: drum('天巴鼓 高', 'impact', { dur: 0.5, pitch: 520, drop: 2, bodyDecay: 0.25, click: 0.6, noise: 0.2, noiseTone: 4000, material: 'metal', matPitch: 2400, matLevel: 0.35, sub: 0 }, -5, { pan: 0.3 }),
  66: drum('天巴鼓 低', 'impact', { dur: 0.6, pitch: 380, drop: 2, bodyDecay: 0.3, click: 0.55, noise: 0.2, noiseTone: 3500, material: 'metal', matPitch: 1800, matLevel: 0.35, sub: 0 }, -5, { pan: 0.35 }),
  67: drum('阿哥哥 高', 'modal', { material: 'cowbell', tune: 9 }, -7, { pan: 0.2 }),
  68: drum('阿哥哥 低', 'modal', { material: 'cowbell', tune: 4 }, -7, { pan: 0.2 }),
  69: drum('卡巴萨', 'rattle', { kind: 'shaker', dur: 0.18, shakes: 1, rate: 10 }, -10),
  70: drum('沙锤', 'rattle', { kind: 'shaker', dur: 0.25, shakes: 1, rate: 8 }, -9),
  71: drum('短哨', 'whistle', { kind: 'referee', blow: 0.12, blows: 1 }, -12, { exclusive: 2 }),
  72: drum('长哨', 'whistle', { kind: 'referee', blow: 0.6, blows: 1 }, -12, { exclusive: 2 }),
  73: drum('刮瓜 短', 'click', { kind: 'wood', count: 7, interval: 0.014, tone: 1.8, humanize: 0.1, double: 0 }, -8, { exclusive: 3 }),
  74: drum('刮瓜 长', 'click', { kind: 'wood', count: 16, interval: 0.02, tone: 1.6, humanize: 0.1, double: 0 }, -8, { exclusive: 3 }),
  75: drum('响棒', 'modal', { material: 'wood', tune: 12 }, -5),
  76: drum('木鱼 高', 'modal', { material: 'wood', tune: 5 }, -5),
  77: drum('木鱼 低', 'modal', { material: 'wood' }, -5),
  78: drum('奎卡 闷', 'tones', { notes: 'E5 A5', voice: 'sine', slide: 1, step: 0.05, gate: 0.06, decay: 0.05, echo: 0, spread: 0 }, -9, { exclusive: 4 }),
  79: drum('奎卡 开', 'tones', { notes: 'A5 D5', voice: 'sine', slide: 1, step: 0.09, gate: 0.12, decay: 0.08, echo: 0, spread: 0 }, -9, { exclusive: 4 }),
  80: drum('三角铁 闷', 'modal', { material: 'triangle', decay: 0.12 }, -8, { exclusive: 5 }),
  81: drum('三角铁 开', 'modal', { material: 'triangle' }, -8, { exclusive: 5 }),
  82: drum('沙筒', 'rattle', { kind: 'shaker', dur: 0.2, shakes: 1, rate: 9 }, -9),
  83: drum('雪橇铃', 'rattle', { kind: 'sleigh', dur: 0.5, shakes: 1, rate: 6 }, -9),
  84: drum('音树', 'tones', { notes: 'C7 B6 A6 G6 F6 E6 D6 C6', voice: 'glass', step: 0.03, decay: 0.6, echo: 0, spread: 0.4 }, -10),
  85: drum('响板', 'click', { kind: 'wood', double: 0.8, tone: 1.6 }, -6),
  86: drum('苏尔多 闷', 'impact', { dur: 0.3, pitch: 60, drop: 4, bodyDecay: 0.12, click: 0.3, noise: 0.05, sub: 0.3 }, -2, { exclusive: 6 }),
  87: drum('苏尔多 开', 'impact', { dur: 0.9, pitch: 60, drop: 4, bodyDecay: 0.5, click: 0.3, noise: 0.05, sub: 0.3 }, -2, { exclusive: 6 })
}

/** 808 电子鼓组：只列和标准鼓组不一样的鼓件，其余沿用标准鼓组 */
const TR808: Record<number, DrumPiece> = {
  35: drum('808 底鼓（长）', 'impact', { dur: 1.4, pitch: 48, drop: 26, dropTime: 0.035, bodyDecay: 0.95, click: 0.12, noise: 0, sub: 0.7 }, 0, { maxDur: 1.6 }),
  36: drum('808 底鼓', 'impact', { dur: 1, pitch: 52, drop: 30, dropTime: 0.03, bodyDecay: 0.6, click: 0.18, noise: 0, sub: 0.6 }),
  37: drum('808 鼓边', 'click', { kind: 'click', tone: 2.2, double: 0 }, -5),
  38: drum('808 军鼓', 'impact', { dur: 0.35, pitch: 180, drop: 2, bodyDecay: 0.1, click: 0.2, noise: 0.8, noiseTone: 6500, noiseDecay: 0.18 }, -3),
  39: drum('808 拍手', 'foley', { mode: 'clap', count: 1 }, -2),
  40: drum('808 军鼓 2', 'impact', { dur: 0.3, pitch: 230, drop: 2, bodyDecay: 0.06, click: 0.25, noise: 0.9, noiseTone: 7500, noiseDecay: 0.12 }, -3),
  41: drum('808 嗵鼓 低', 'impact', { dur: 0.7, pitch: 90, drop: 10, bodyDecay: 0.45, click: 0.1, noise: 0, sub: 0.2 }, -1, { pan: -0.3 }),
  42: drum('808 闭镲', 'cymbal', { kind: 'closed', dur: 0.08, size: 0.25 }, -10, { exclusive: 1 }),
  43: drum('808 嗵鼓 低 2', 'impact', { dur: 0.7, pitch: 105, drop: 10, bodyDecay: 0.42, click: 0.1, noise: 0, sub: 0.2 }, -1, { pan: -0.2 }),
  44: drum('808 踩镲（脚）', 'cymbal', { kind: 'closed', dur: 0.07, size: 0.2 }, -12, { exclusive: 1 }),
  45: drum('808 嗵鼓 中', 'impact', { dur: 0.6, pitch: 125, drop: 10, bodyDecay: 0.4, click: 0.1, noise: 0, sub: 0.1 }, -1, { pan: -0.1 }),
  46: drum('808 开镲', 'cymbal', { kind: 'open', dur: 0.6, size: 0.25 }, -10, { exclusive: 1 }),
  47: drum('808 嗵鼓 中 2', 'impact', { dur: 0.6, pitch: 145, drop: 10, bodyDecay: 0.38, click: 0.1, noise: 0, sub: 0.1 }, -1, { pan: 0.05 }),
  48: drum('808 嗵鼓 高', 'impact', { dur: 0.5, pitch: 170, drop: 10, bodyDecay: 0.35, click: 0.1, noise: 0, sub: 0 }, -1, { pan: 0.15 }),
  49: drum('808 吊镲', 'cymbal', { kind: 'crash', dur: 1.8, size: 0.4 }, -7, { maxDur: 2.2 }),
  50: drum('808 嗵鼓 高 2', 'impact', { dur: 0.5, pitch: 200, drop: 10, bodyDecay: 0.32, click: 0.1, noise: 0, sub: 0 }, -1, { pan: 0.25 }),
  56: drum('808 牛铃', 'modal', { material: 'cowbell', tune: 3, decay: 0.5 }, -7),
  75: drum('808 响棒', 'modal', { material: 'wood', tune: 14 }, -6)
}

export type DrumKit = { program: number; name: string; pieces: Record<number, DrumPiece>; base?: number }

export const DRUM_KITS: readonly DrumKit[] = [
  // 名字和旋律音色一样「中文 · English」：AI 用英文查（standard / 808）也能对上
  { program: 0, name: '标准鼓组 · Standard', pieces: STANDARD },
  { program: 25, name: '808 电子鼓组 · TR-808', pieces: TR808, base: 0 }
]

/** 某套鼓组某个键的鼓件（808 没列的沿用标准鼓组） */
export function drumPiece(kit: number, key: number): { piece: DrumPiece; kit: number } | null {
  const def = DRUM_KITS.find((k) => k.program === kit)
  if (!def) return null
  const own = def.pieces[key]
  if (own) return { piece: own, kit }
  if (def.base !== undefined) return drumPiece(def.base, key)
  return null
}

// ── 采样描述：布局 + 合成 ────────────────────────────────────────────────

/** 一段内置采样的描述（发给 Worker 合成；也是缓存键） */
export type SynthSpec = { kind: 'gm'; program: number; part: 0 | 1; root: number; layer: number } | { kind: 'drum'; kit: number; key: number }

export type SynthLayout = { rate: number; frames: number; loopStart: number; loopEnd: number; pitchCorrection: number; looped: boolean }

export function specKey(spec: SynthSpec): string {
  return spec.kind === 'gm' ? `gm:${spec.program}:${spec.part}:${spec.root}:${spec.layer}` : `drum:${spec.kit}:${spec.key}`
}

function layerOf(spec: Extract<SynthSpec, { kind: 'gm' }>): LayerDef | undefined {
  const def = GM_DEFS[spec.program]
  return spec.part === 1 ? def?.extra : def?.main
}

function voiceLayout(voice: Voice, root: number): SynthLayout {
  switch (voice.type) {
    case 'struck':
      return { rate: SR, frames: struckFrames(voice, root), loopStart: 0, loopEnd: 0, pitchCorrection: 0, looped: false }
    case 'modal':
      return { rate: SR, frames: modalFrames(voice, root), loopStart: 0, loopEnd: 0, pitchCorrection: 0, looped: false }
    case 'pluck':
      return { rate: SR, frames: pluckFrames(voice, root), loopStart: 0, loopEnd: 0, pitchCorrection: 0, looped: false }
    case 'fm':
      return { rate: SR, frames: fmFrames(voice, root), loopStart: 0, loopEnd: 0, pitchCorrection: 0, looped: false }
    case 'sustain': {
      const l = sustainLayout(voice, root)
      return { rate: l.rate, frames: l.attackFrames + l.loopFrames, loopStart: l.attackFrames, loopEnd: l.attackFrames + l.loopFrames, pitchCorrection: l.pitchCorrection, looped: true }
    }
    case 'sfx':
      // 音效模型渲出来多长事先不知道：给上限，真实长度以合成结果为准（发声时按缓冲的实际时长）
      return { rate: SR, frames: Math.round(voice.maxDur * SR), loopStart: 0, loopEnd: 0, pitchCorrection: 0, looped: false }
  }
}

/** 采样布局（不用合成就能算：音色库的采样头要先建好） */
export function synthLayout(spec: SynthSpec): SynthLayout {
  if (spec.kind === 'drum') {
    const hit = drumPiece(spec.kit, spec.key)
    const maxDur = hit?.piece.maxDur ?? 2
    return { rate: SR, frames: Math.round(maxDur * SR), loopStart: 0, loopEnd: 0, pitchCorrection: 0, looped: false }
  }
  const layer = layerOf(spec)
  if (!layer) throw new Error(`内置音色库里没有 ${specKey(spec)}`)
  return voiceLayout(layer.voice, spec.root)
}

function renderSfxVoice(preset: SfxPreset, maxDur: number): Float32Array {
  const res = renderPreset(preset, {})
  const frames = Math.min(res.l.length, Math.round(maxDur * SR))
  const out = new Float32Array(frames)
  for (let i = 0; i < frames; i += 1) out[i] = (res.l[i] + res.r[i]) * 0.5
  // 被截断了：末尾 30ms 淡出
  if (frames < res.l.length) {
    const fade = Math.min(frames, Math.round(0.03 * SR))
    for (let i = 0; i < fade; i += 1) out[frames - 1 - i] *= i / fade
  }
  return out
}

/** 合成一段内置采样（确定性：同一个描述每次逐样本一致） */
export function renderSynth(spec: SynthSpec): Float32Array {
  const rng = new Rng(hashString(`${BUILTIN_BANK_VERSION}:${specKey(spec)}`))
  if (spec.kind === 'drum') {
    const hit = drumPiece(spec.kit, spec.key)
    if (!hit) return new Float32Array(0)
    return renderSfxVoice(hit.piece.preset, hit.piece.maxDur ?? 2)
  }
  const layer = layerOf(spec)
  if (!layer) throw new Error(`内置音色库里没有 ${specKey(spec)}`)
  const voice = layer.voice
  switch (voice.type) {
    case 'struck':
      return renderStruck(voice, spec.root, spec.layer, rng)
    case 'modal':
      return renderModal(voice, spec.root, spec.layer, rng)
    case 'pluck':
      return renderPluck(voice, spec.root, spec.layer, rng)
    case 'fm':
      return renderFm(voice, spec.root, spec.layer, rng)
    case 'sustain':
      return renderSustain(voice, spec.root, rng)
    case 'sfx': {
      const out = renderSfxVoice(voice.preset, voice.maxDur)
      normalizeRms(out, 0, Math.min(out.length, Math.round(0.4 * SR)))
      return out
    }
  }
}

/** 一层的根音 */
export function layerRoots(layer: LayerDef): number[] {
  const out: number[] = []
  for (let r = layer.lo; r <= layer.hi; r += layer.step) out.push(r)
  if (out[out.length - 1] !== layer.hi && layer.hi - out[out.length - 1] > layer.step / 2) out.push(layer.hi)
  return out
}
