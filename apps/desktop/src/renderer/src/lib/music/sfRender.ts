/**
 * 用 SoundFont 音色离线渲一段音（OfflineAudioContext，和试听同一套 sfSynth 发声链）。
 * 音效窗口「音色音效」页的「音色做音效」和钢琴卷帘的导出都走这里。
 */
import { SfPlayer, prepareSamples, voiceSpan } from './sfSynth'
import { BUILTIN_BANK_VERSION } from './gmBank'
import { resolveVoices, type SfPreset, type SoundFont } from './soundfont'

export type SfNoteEvent = { key: number; vel: number; start: number; dur: number }

const RATE = 48000

/**
 * 发声链版本：解析 / 解算 / 发声的算法改了（调制器、循环方式、互斥组、循环段预滚、尾巴长度…）就加一。
 * 渲染出的 wav 按内容指纹同名复用（main/generatedFiles.ts），指纹里不带版本的话改完还会一直复用旧声音。
 */
export const SF_ENGINE_VERSION = 3

/** 渲染文件名里的版本段：发声链 + 内置音色库 */
export function renderVersionTag(): string {
  return `e${SF_ENGINE_VERSION}b${BUILTIN_BANK_VERSION}`
}

/**
 * 收尾：去掉尾部静音（至少留 minFrames —— 曲子要保住整小节，循环才接得上），
 * 峰值超过 -1dB 时整体压下来；normalizePeak 时把峰值提到 -1dB。末尾 10ms 淡出防爆音。
 */
export function finishRender(buffer: AudioBuffer, normalizePeak: boolean, minFrames = 64): { l: Float32Array; r: Float32Array; peak: number } {
  const l = buffer.getChannelData(0)
  const r = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : l
  let last = l.length - 1
  while (last > minFrames && Math.abs(l[last]) < 2.5e-4 && Math.abs(r[last]) < 2.5e-4) last -= 1
  const end = Math.min(l.length, Math.max(minFrames, last + Math.round(0.02 * RATE)))
  const outL = l.slice(0, Math.max(64, end))
  const outR = r.slice(0, Math.max(64, end))
  let peak = 0
  for (let i = 0; i < outL.length; i += 1) peak = Math.max(peak, Math.abs(outL[i]), Math.abs(outR[i]))
  const target = 0.891
  const gain = peak > target ? target / peak : normalizePeak && peak > 1e-4 ? target / peak : 1
  const fade = Math.min(outL.length, Math.round(0.01 * RATE))
  for (let i = 0; i < outL.length; i += 1) {
    const g = i >= outL.length - fade ? gain * ((outL.length - i) / fade) : gain
    outL[i] *= g
    outR[i] *= g
  }
  // 返回的是处理前的原始峰值（报告「混音有没有过载」用）
  return { l: outL, r: outR, peak }
}

/**
 * 循环段收尾：渲染时前面预滚过（上一圈的余音、混响、互斥组、压限器都是真的），这里只截出留下的那一圈
 * [start, start + loopFrames)，首尾接缝就是循环播放时的样子。不做末尾淡出（淡出会在每次回绕时凹一下），
 * 峰值归一到 -1dB。
 */
export function finishLoop(buffer: AudioBuffer, start: number, loopFrames: number): { l: Float32Array; r: Float32Array; peak: number } {
  const from = Math.max(0, Math.min(buffer.length - 64, Math.round(start)))
  const L = Math.max(64, Math.min(buffer.length - from, Math.round(loopFrames)))
  const srcL = buffer.getChannelData(0)
  const srcR = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : srcL
  const l = srcL.slice(from, from + L)
  const r = srcR.slice(from, from + L)
  let peak = 0
  for (let i = 0; i < L; i += 1) peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]))
  const target = 0.891
  const gain = peak > 1e-4 ? target / peak : 1
  for (let i = 0; i < L; i += 1) {
    l[i] *= gain
    r[i] *= gain
  }
  return { l, r, peak }
}

export async function renderSoundFontNotes(
  font: SoundFont,
  preset: SfPreset,
  events: SfNoteEvent[],
  options: { reverb?: number; normalize?: boolean; tail?: number } = {}
): Promise<{ l: Float32Array; r: Float32Array; duration: number }> {
  if (!events.length) throw new Error('没有要渲染的音')
  const failed = await prepareSamples(font, preset, events.map((e) => [e.key, e.vel] as const))
  if (failed.length) {
    const names = failed.slice(0, 3).map((s) => s.name).join('、')
    throw new Error(failed.some((s) => s.lazy) ? `有 ${failed.length} 段内置音色没合成出来（${names}），请再试一次` : `音色库里有 ${failed.length} 段采样解不出来（${names}），换个音色试试`)
  }
  const end = events.reduce((max, e) => Math.max(max, e.start + e.dur), 0)
  // 尾巴按内容留：最晚停下的那个音（松键 + 释放段）+ 混响，渲完再裁掉尾部静音
  let latest = end
  for (const e of events) for (const v of resolveVoices(font, preset, e.key, e.vel)) latest = Math.max(latest, e.start + voiceSpan(font, v, e.dur))
  const tail = options.tail ?? Math.min(12, Math.max(1.5, latest - end + 2.6))
  const frames = Math.ceil(Math.min(600, end + tail) * RATE)
  const ctx = new OfflineAudioContext(2, frames, RATE)
  const player = new SfPlayer(ctx, ctx.destination, { reverb: options.reverb ?? 0.5 })
  // 按时间分批接进图里（一次全接上，长的渲染慢成平方，见 SfPlayer.scheduleOffline）
  player.scheduleOffline(events.map((e) => ({ at: e.start, run: () => void player.noteOnSync(font, preset, e.key, e.vel, e.start, e.dur) })))
  player.installOfflineUnloops()
  const buffer = await ctx.startRendering()
  const { l, r } = finishRender(buffer, options.normalize ?? true)
  return { l, r, duration: l.length / RATE }
}

// ── 「音色做音效」的几种手法 ────────────────────────────────────────────

export type SfxRecipeMode = 'note' | 'chord' | 'arpUp' | 'arpDown' | 'glissUp' | 'glissDown' | 'roll' | 'cluster' | 'octaves' | 'hit'

export const SFX_RECIPES: ReadonlyArray<{ id: SfxRecipeMode; label: string; note: string }> = [
  { id: 'note', label: '单音', note: '一个音，按音长松开' },
  { id: 'hit', label: '重音', note: '同一个音叠三个八度，力度满格 —— 做「咚」「当」式的强调' },
  { id: 'chord', label: '和弦', note: '按和弦类型同时按下' },
  { id: 'arpUp', label: '上行琶音', note: '和弦音从低到高依次弹（提示音、出现、成功）' },
  { id: 'arpDown', label: '下行琶音', note: '从高到低（消失、失败、收尾）' },
  { id: 'glissUp', label: '上行刮奏', note: '一串快速上行的音（竖琴刮奏、升级、魔法）' },
  { id: 'glissDown', label: '下行刮奏', note: '快速下行（坠落、泄气）' },
  { id: 'roll', label: '滚奏', note: '同一个音快速反复（悬念、定音鼓滚奏、颤音）' },
  { id: 'cluster', label: '音簇', note: '相邻几个半音一起按（不协和、紧张、恐怖）' },
  { id: 'octaves', label: '八度', note: '根音 + 高八度 + 低八度' }
]

export const CHORDS: Record<string, number[]> = {
  major: [0, 4, 7],
  minor: [0, 3, 7],
  sus4: [0, 5, 7],
  power: [0, 7, 12],
  dim: [0, 3, 6],
  aug: [0, 4, 8],
  maj7: [0, 4, 7, 11],
  min7: [0, 3, 7, 10],
  dom7: [0, 4, 7, 10],
  add9: [0, 4, 7, 14]
}

export const CHORD_LABELS: Record<string, string> = {
  major: '大三', minor: '小三', sus4: '挂四', power: '强力（五度）', dim: '减', aug: '增', maj7: '大七', min7: '小七', dom7: '属七', add9: '加九'
}

export type SfxRecipe = {
  mode: SfxRecipeMode
  key: number
  vel: number
  /** 每个音按住多久（秒） */
  length: number
  chord: string
  /** 琶音 / 刮奏 / 滚奏的间隔（秒） */
  step: number
  /** 刮奏 / 滚奏的音数 */
  count: number
}

export function recipeEvents(recipe: SfxRecipe): SfNoteEvent[] {
  const clampKey = (k: number): number => Math.max(0, Math.min(127, Math.round(k)))
  const { key, vel, length, step } = recipe
  const chord = (CHORDS[recipe.chord] ?? CHORDS.major).map((i) => clampKey(key + i))
  const count = Math.max(2, Math.min(64, Math.round(recipe.count)))
  switch (recipe.mode) {
    case 'hit':
      return [key - 12, key, key + 12].map((k) => ({ key: clampKey(k), vel: Math.min(127, vel + 15), start: 0, dur: length }))
    case 'chord':
      return chord.map((k) => ({ key: k, vel, start: 0, dur: length }))
    case 'arpUp':
    case 'arpDown': {
      const notes = [...chord, clampKey(chord[0] + 12)]
      if (recipe.mode === 'arpDown') notes.reverse()
      return notes.map((k, i) => ({ key: k, vel, start: i * step, dur: length }))
    }
    case 'glissUp':
    case 'glissDown': {
      const scale = [0, 2, 4, 5, 7, 9, 11]
      const notes = Array.from({ length: count }, (_, i) => clampKey(key + scale[i % 7] + Math.floor(i / 7) * 12))
      if (recipe.mode === 'glissDown') notes.reverse()
      return notes.map((k, i) => ({ key: k, vel: Math.max(1, Math.round(vel * (0.75 + 0.25 * (i / count)))), start: i * step, dur: Math.max(length, step * 2) }))
    }
    case 'roll':
      return Array.from({ length: count }, (_, i) => ({ key, vel: Math.max(1, Math.round(vel * (0.55 + 0.45 * (i / count)))), start: i * step, dur: step * 1.1 }))
    case 'cluster':
      return [0, 1, 2, 3, 5, 6].map((i) => ({ key: clampKey(key + i), vel, start: 0, dur: length }))
    case 'octaves':
      return [key - 12, key, key + 12].map((k) => ({ key: clampKey(k), vel, start: 0, dur: length }))
    default:
      return [{ key, vel, start: 0, dur: length }]
  }
}

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

export function keyName(key: number): string {
  return `${NAMES[((key % 12) + 12) % 12]}${Math.floor(key / 12) - 1}`
}
