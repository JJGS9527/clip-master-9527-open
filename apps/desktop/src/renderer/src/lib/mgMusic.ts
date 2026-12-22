/**
 * MG 配乐：按风格（shared/mgMusicStyles.ts）把一段描述展开成一首钢琴卷帘曲子，再用钢琴卷帘的引擎渲染。
 *
 * 用在两处：
 * - MG 场景里的 MG.music({ style, … })：渲染完和音效点一起混进场景视频（mgSound.ts）；
 * - 对话工具 add_music_bed：给整条片子铺一段配乐到配乐轨（曲子同时存进钢琴卷帘，用户能打开接着改）。
 *
 * 编曲规则（为了「刚好这么长、收得住」）：
 * - 和弦一个一小节，循环铺满；最后留一小节做收尾：hit = 主和弦重音 + 镲片，ring = 主和弦轻轻延长，fade = 照常演奏再淡出；
 * - 开头一小节鼓先轻一点（段落够长时），力度 intensity 越大越满；
 * - 乐器全是内置自研 GM 音色（不用下载）；bank: 'auto' 时换成装好了的 GM 全套音色库。
 */
import { MG_MUSIC_STYLES, matchMusicStyle, type MgMusicPart, type MgMusicStyle, type MgPartRole } from '../../../shared/mgMusicStyles'
import type { MgMusicSpec } from '../../../shared/mgScene'
import { useSoundFonts } from '../store/soundfontStore'
import { maxMomentary, toLufs } from './sfx/engine'
import { BUILTIN_BANK_ID } from './music/builtinBank'
import { gmProgramFor } from './music/instrumentMatch'
import { presetKey } from './music/presetKey'
import {
  DRUM_INSTRUMENT,
  drumPatternNotes,
  newSong,
  newTrack,
  parseKey,
  parseProgression,
  progressionNotes,
  type ChordSpan,
  type NoteDraft,
  type RollNote,
  type RollSong,
  type RollTrack
} from './music/song'
import { renderSong } from './music/songAudio'

const RATE = 48000
/** 配乐的标准响度（最大瞬时，LUFS）：比音效（-16）低 3 dB，垫在下面 */
export const MUSIC_TARGET_LUFS = -19

export type ArrangedMusic = {
  song: RollSong
  style: MgMusicStyle
  bpm: number
  key: string
  chords: string
  bars: number
  ending: 'hit' | 'fade' | 'ring'
  bankId: string
  /** 给人看的：换了什么、没认出什么 */
  notes: string[]
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

/** 装好了的 GM 全套音色库（按音质排）；都没装返回内置 */
function autoBank(): { id: string; note?: string } {
  const banks = useSoundFonts.getState().banks
  for (const catalogId of ['fluidr3-gm', 'musescore-general', 'generaluser-gs', 'fluidr3-mono']) {
    const hit = banks.find((b) => b.catalogId === catalogId)
    if (hit) return { id: hit.id }
  }
  return { id: BUILTIN_BANK_ID, note: '没装 GM 全套音色库，用内置音色' }
}

function bankFor(spec: MgMusicSpec): { id: string; note?: string } {
  const want = String(spec.bank ?? '').trim()
  if (!want || want === 'builtin' || want === '内置') return { id: BUILTIN_BANK_ID }
  if (want === 'auto' || want === '自动') return autoBank()
  const banks = useSoundFonts.getState().banks
  const q = want.toLowerCase()
  const hit = banks.find((b) => b.id === want || b.catalogId === want) ?? banks.find((b) => b.name.toLowerCase().includes(q))
  if (hit) return { id: hit.id }
  return { id: BUILTIN_BANK_ID, note: `没有叫「${want}」的音色库，用内置音色` }
}

/** 声部换乐器：instruments 按用途（chords / bass / pad / arp）或声部名字给中文 / 英文描述 */
function partProgram(part: MgMusicPart, spec: MgMusicSpec, notes: string[]): number {
  const table = spec.instruments ?? {}
  const text = table[part.role as MgPartRole] ?? table[part.name]
  if (!text) return part.program
  const program = gmProgramFor(String(text))
  if (program === undefined) {
    notes.push(`「${text}」对不上 GM 乐器，${part.name}还用原来的`)
    return part.program
  }
  return program
}

/** 把一串和弦段循环铺到 [0, beats) 拍 */
function cycleSpans(spans: ChordSpan[], beats: number): ChordSpan[] {
  const out: ChordSpan[] = []
  if (!spans.length || beats <= 0) return out
  let at = 0
  for (let i = 0; at < beats - 1e-6 && i < 4096; i += 1) {
    const span = spans[i % spans.length]
    const len = Math.min(span.beats, beats - at)
    out.push({ symbol: span.symbol, beats: len })
    at += len
  }
  return out
}

const drumLane = (pattern: Record<string, string> | undefined): Record<string, string> =>
  pattern && typeof pattern === 'object' ? Object.fromEntries(Object.entries(pattern).filter(([, v]) => typeof v === 'string')) : {}

const CHORD_ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
const MINOR_SCALES = new Set(['minor', 'dorian', 'harmonicMinor', 'minorPentatonic', 'blues'])

/** 调的主和弦：大调 / 五声 / 混合利底亚 → 大三和弦，小调一类 → 小三和弦；爵士加七音。认不出调就用 fallback */
function tonicChord(key: ReturnType<typeof parseKey>, seventh: boolean, fallback: string): string {
  if (!key) return fallback
  const minor = MINOR_SCALES.has(key.scale)
  return `${CHORD_ROOTS[key.tonic]}${minor ? (seventh ? 'm7' : 'm') : seventh ? 'maj7' : ''}`
}

/**
 * 描述 → 一首刚好铺满 spanSec 秒的曲子（4/4）。
 * spanSec 是要用的长度；ending 为 hit / ring 时最后一个和弦从最后一个完整小节开始，一直延长到结尾。
 */
export function arrangeMusic(spec: MgMusicSpec, spanSec: number): ArrangedMusic {
  const notes: string[] = []
  let style = matchMusicStyle(spec.style)
  if (!style) {
    if (spec.style) notes.push(`风格「${spec.style}」不认识，按「流行轻快」编`)
    style = MG_MUSIC_STYLES.find((s) => s.id === 'pop') ?? MG_MUSIC_STYLES[0]
  }
  const bpm = clamp(Number(spec.bpm) || style.bpm, 40, 220)
  const beatSec = 60 / bpm
  const barSec = beatSec * 4
  const span = Math.max(barSec * 0.5, spanSec)
  const ending = spec.ending ?? style.ending
  const intensity = clamp(spec.intensity ?? 0.7, 0, 1)
  const velScale = 0.82 + 0.28 * intensity
  const bank = bankFor(spec)
  if (bank.note) notes.push(bank.note)

  // 小节数：hit / ring 的收尾和弦至少留 minRing 秒
  const minRing = Math.min(1.4, barSec * 0.75)
  const hold = ending !== 'fade'
  const endBar = hold ? Math.max(0, Math.floor((span - minRing) / barSec + 1e-6)) : Math.ceil(span / barSec - 1e-6)
  const bodyBeats = endBar * 4
  const ringBeats = hold ? Math.max(1, (span - endBar * barSec) / beatSec) : 0
  const bars = hold ? endBar + Math.ceil(ringBeats / 4 - 1e-6) : Math.max(1, endBar)

  const chords = String(spec.chords ?? style.chords).trim() || style.chords
  const spans = parseProgression(chords, 4, 4)
  if (!spans.length) notes.push(`和弦「${chords}」一个都没认出来`)
  const body = cycleSpans(spans, bodyBeats)
  const key = String(spec.key ?? style.key)
  const parsedKey = parseKey(key)
  /**
   * 收尾的主和弦按**调**取，不是和弦进行的第一个：corporate 的进行从 F 开始（C 大调的 IV）、jazz 从 Dm7 开始（ii），
   * 拿第一个当主和弦就会停在不稳定的和弦上。只有用户自己给了和弦、又没给调时，才用他那段进行的第一个和弦（多半就是主和弦）。
   */
  const userChords = spec.chords !== undefined && String(spec.chords).trim() !== ''
  const tonic = userChords && spec.key === undefined ? spans[0]?.symbol ?? 'C' : tonicChord(parsedKey, style.id === 'jazz', spans[0]?.symbol ?? 'C')

  const acc: { tracks: RollTrack[] } = { tracks: [] }
  for (const part of style.parts) {
    const program = partProgram(part, spec, notes)
    const bass = part.style.startsWith('bass-')
    const vel = Math.round(clamp((part.vel ?? 80) * velScale, 1, 127))
    const drafts: NoteDraft[] = []
    if (body.length) {
      const res = progressionNotes(body, { startBeat: 0, style: part.style, octave: part.octave, vel, step: part.step })
      drafts.push(...res.notes)
      for (const e of res.errors.slice(0, 2)) notes.push(`${part.name}：${e}`)
    }
    if (hold) {
      // 收尾：主和弦按住到结尾（贝斯按根音）
      const res = progressionNotes([{ symbol: tonic, beats: ringBeats }], {
        startBeat: bodyBeats,
        style: bass ? 'bass-root' : part.style === 'pad' ? 'pad' : 'block',
        octave: part.octave,
        vel: Math.round(clamp(vel * (ending === 'hit' ? 1.08 : 0.82), 1, 127))
      })
      drafts.push(...res.notes)
    }
    acc.tracks.push(
      newTrack(acc, {
        name: part.name,
        instrument: presetKey(bank.id, 0, program),
        volume: part.volume ?? 0.8,
        reverb: part.reverb ?? 0.25,
        pan: part.pan ?? 0,
        // newTrack 会逐个 normalizeNote（补 id、夹范围），草稿直接给它就行
        notes: drafts as RollNote[]
      })
    )
  }

  // 鼓：style 没有鼓 / drums: 'none' 就不加
  const drumsSpec = spec.drums
  const custom = drumsSpec && typeof drumsSpec === 'object' ? drumLane(drumsSpec) : null
  const wantDrums = drumsSpec !== 'none' && drumsSpec !== '无' && (custom || style.drums)
  if (wantDrums) {
    const full = custom ?? (style.drums ? style.drums.full : {})
    const light = custom ?? (style.drums ? style.drums.light : {})
    const main = drumsSpec === 'light' || (!custom && intensity < 0.45) ? light : full
    const drumVel = Math.round(100 * velScale)
    const drafts: NoteDraft[] = []
    const errors: string[] = []
    const lay = (pattern: Record<string, string>, fromBar: number, count: number): void => {
      if (count <= 0 || !Object.keys(pattern).length) return
      const res = drumPatternNotes(pattern, { startBeat: fromBar * 4, bars: count, stepsPerBar: 16, beatsPerBar: 4, swing: spec.swing ?? style.swing ?? 0, vel: drumVel })
      drafts.push(...res.notes)
      errors.push(...res.errors)
    }
    const bodyBars = hold ? endBar : bars
    // 段落够长时第一小节先轻一点，进得不突兀
    if (bodyBars >= 4 && main === full && !custom) {
      lay(light, 0, 1)
      lay(main, 1, bodyBars - 1)
    } else lay(main, 0, bodyBars)
    if (intensity >= 0.75 && bodyBars > 0) lay({ crash: 'x' + '.'.repeat(15) }, 0, 1)
    if (hold && ending === 'hit') lay({ kick: 'X' + '.'.repeat(15), crash: 'X' + '.'.repeat(15) }, endBar, 1)
    for (const e of [...new Set(errors)].slice(0, 2)) notes.push(`鼓：${e}`)
    if (drafts.length) {
      acc.tracks.push(
        newTrack(acc, {
          name: '鼓',
          drums: true,
          instrument: bank.id === BUILTIN_BANK_ID ? DRUM_INSTRUMENT : presetKey(bank.id, 128, 0),
          volume: 0.72 + 0.18 * intensity,
          reverb: 0.1,
          notes: drafts as RollNote[]
        })
      )
    }
  }

  if (parsedKey === undefined) notes.push(`调「${key}」没认出来，按 C 大调记（不影响声音，只影响卷帘里的调号）`)
  const song = newSong({
    title: `MG 配乐 · ${style.label}`,
    bpm,
    timeSig: [4, 4],
    ...(parsedKey !== undefined ? { key: parsedKey } : {}),
    bars: Math.max(1, bars),
    tracks: acc.tracks
  })
  return { song, style, bpm, key, chords, bars: song.bars, ending, bankId: bank.id, notes }
}

export type MusicRender = {
  l: Float32Array
  r: Float32Array
  /** 给人看的说明 */
  info: {
    来源: string
    风格?: string
    BPM: number
    调?: string
    和弦?: string
    小节?: number
    收尾?: string
    音色库: string
    响度LUFS: number
    说明?: string[]
    需要署名?: string[]
  }
  /** 编出来的曲子（add_music_bed 存进钢琴卷帘用） */
  song: RollSong
}

/** 钢琴卷帘里按 id / 曲名找一首 */
async function findRollSong(text: string): Promise<RollSong | null> {
  const { usePianoRoll } = await import('../store/pianoRollStore')
  const songs = usePianoRoll.getState().songs
  const q = text.trim()
  return songs.find((s) => s.id === q) ?? songs.find((s) => s.title === q) ?? songs.find((s) => s.title.includes(q)) ?? null
}

/** 渲染结果 → 刚好 frames 帧：短了循环接上（交叉淡化 40ms），长了截掉 */
function fitLength(l: Float32Array, r: Float32Array, frames: number, loop: boolean): { l: Float32Array; r: Float32Array } {
  const outL = new Float32Array(frames)
  const outR = new Float32Array(frames)
  if (!l.length) return { l: outL, r: outR }
  if (!loop || l.length >= frames) {
    outL.set(l.subarray(0, Math.min(frames, l.length)))
    outR.set(r.subarray(0, Math.min(frames, r.length)))
    return { l: outL, r: outR }
  }
  const fade = Math.min(Math.round(0.04 * RATE), Math.floor(l.length / 4))
  let at = 0
  while (at < frames) {
    for (let i = 0; i < l.length && at + i < frames; i += 1) {
      const g = at > 0 && i < fade ? i / fade : 1
      outL[at + i] = outL[at + i] * (1 - g) + l[i] * g
      outR[at + i] = outR[at + i] * (1 - g) + r[i] * g
    }
    at += l.length - fade
  }
  return { l: outL, r: outR }
}

/** 淡入淡出（等功率曲线） */
function applyFades(l: Float32Array, r: Float32Array, fadeIn: number, fadeOut: number): void {
  const n = l.length
  const fi = Math.min(n, Math.round(fadeIn * RATE))
  for (let i = 0; i < fi; i += 1) {
    const g = Math.sin(((i / fi) * Math.PI) / 2)
    l[i] *= g
    r[i] *= g
  }
  const fo = Math.min(n, Math.round(fadeOut * RATE))
  for (let i = 0; i < fo; i += 1) {
    const g = Math.sin(((i / fo) * Math.PI) / 2)
    l[n - 1 - i] *= g
    r[n - 1 - i] *= g
  }
}

/**
 * 渲染一段配乐，正好 spanSec 秒，响度归一到 MUSIC_TARGET_LUFS + gain。
 * 要在渲染进程主线程跑（钢琴卷帘的离线渲染用 OfflineAudioContext）。
 */
export async function renderMusic(spec: MgMusicSpec, spanSec: number, onProgress?: (text: string) => void): Promise<MusicRender> {
  const frames = Math.max(1, Math.round(spanSec * RATE))
  let song: RollSong
  let info: MusicRender['info']
  let loop = false
  let ending: 'hit' | 'fade' | 'ring' = spec.ending ?? 'hit'
  if (spec.song) {
    const found = await findRollSong(spec.song)
    if (!found) throw new Error(`钢琴卷帘里没有叫「${spec.song}」的曲子（打开 AI 音乐 → 钢琴卷帘看曲名）`)
    song = found
    loop = true
    ending = spec.ending ?? 'fade'
    info = { 来源: `钢琴卷帘《${found.title}》`, BPM: found.bpm, 音色库: '按曲子里的设置', 响度LUFS: 0 }
  } else {
    const arranged = arrangeMusic(spec, spanSec)
    song = arranged.song
    ending = arranged.ending
    info = {
      来源: '按风格自动编曲（钢琴卷帘引擎）',
      风格: `${arranged.style.label}（${arranged.style.id}）`,
      BPM: arranged.bpm,
      调: arranged.key,
      和弦: arranged.chords,
      小节: arranged.bars,
      收尾: ending === 'hit' ? '主和弦重音收住' : ending === 'ring' ? '主和弦延长' : '淡出',
      音色库: arranged.bankId === BUILTIN_BANK_ID ? '内置自研 GM 音色' : arranged.bankId,
      响度LUFS: 0,
      说明: arranged.notes.length ? arranged.notes : undefined
    }
  }
  const res = await renderSong(song, { onProgress })
  const fitted = fitLength(res.l, res.r, frames, loop)
  const ms = maxMomentary(fitted)
  const gainDb = clamp(Number(spec.gain) || 0, -40, 12)
  const target = Math.pow(10, (MUSIC_TARGET_LUFS + gainDb + 0.691) / 10)
  const gain = ms > 1e-10 ? Math.sqrt(target / ms) : 1
  for (let i = 0; i < frames; i += 1) {
    fitted.l[i] *= gain
    fitted.r[i] *= gain
  }
  const fadeOut = spec.fadeOut ?? (ending === 'fade' ? Math.min(2.5, spanSec * 0.3) : Math.min(0.35, spanSec * 0.12))
  applyFades(fitted.l, fitted.r, spec.fadeIn ?? 0.02, fadeOut)
  info.响度LUFS = Math.round(toLufs(maxMomentary(fitted)) * 10) / 10
  if (res.credits.length) info.需要署名 = res.credits
  if (res.fallbacks.length) info.说明 = [...(info.说明 ?? []), ...res.fallbacks]
  return { l: fitted.l, r: fitted.r, info, song }
}
