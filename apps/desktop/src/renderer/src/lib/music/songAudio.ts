/**
 * 钢琴卷帘的发声：音色解析、离线渲染整首、实时走带播放、点键试听。
 *
 * 三条路都走 sfSynth 的同一套 SoundFont 发声链：卷帘里听到的 = 导出的 wav。
 * - 离线渲染：OfflineAudioContext 一次排完所有音；
 * - 实时播放：lookahead 调度（每 25ms 把接下来 120ms 里要起的音排进 AudioContext），
 *   每次都读 store 里最新的曲子 —— 播放中改音符、改音量、静音，下一拍就生效；
 * - 循环区：调度窗口跨过循环终点时把锚点挪回循环起点，拼接是按采样精度算的，不会漂。
 */
import { useSoundFonts, loadedFont } from '../../store/soundfontStore'
import { maxMomentary, toLufs } from '../sfx/engine'
import { sfxAudioContext, unlockAudio } from '../sfx/client'
import { BUILTIN_BANK_ID } from './builtinBank'
import { parsePresetKey, presetKey } from './presetKey'
import { finishLoop, finishRender } from './sfRender'
import { SfPlayer, prepareSamples, voiceSpan } from './sfSynth'
import { GM_FAMILIES, gmFamily, resolveVoices, type SfPreset, type SoundFont } from './soundfont'
import { gmProgramFor, matchScore, wantsDrumKit } from './instrumentMatch'
import { beatsPerBar, songBeats, type RollNote, type RollSong, type RollTrack } from './song'
import type { InstrumentList, ResolvedInstrument } from './rollTools'

const RATE = 48000
/** 导出上限（秒）：再长的 BGM 也够用，也不至于把内存吃光（10 分钟立体声 float ≈ 230MB） */
export const MAX_RENDER_SEC = 600
/** 一个音停下之后还要多留的：混响脉冲响应 2.4 秒（sfSynth reverbIR）+ 压限器的记忆 */
const REVERB_TAIL = 2.6
/** 循环段最多预滚这么长 / 这么多圈（余音比这还长的音极少，丢掉它最早的那一截也听不出来） */
const PREROLL_MAX = 60
const PREROLL_MAX_LAPS = 64
/** 整首的尾巴：至少 / 至多多渲这么长（之后再裁掉尾部静音） */
const TAIL_MIN = 1.5
const TAIL_MAX = 12

// ── 音色 ────────────────────────────────────────────────────────────────

export type Instrument = { font: SoundFont; preset: SfPreset; bankId: string; key: string; name: string; fallback?: string }

let listing: Promise<void> | null = null

/** 音色库清单至少拉过一次（引用 file: 库之前要先知道它在不在） */
export async function ensureBankList(force = false): Promise<void> {
  if (!listing || force) listing = useSoundFonts.getState().refresh().catch(() => undefined)
  await listing
}

const baseName = (path: string): string => path.split(/[\\/]/).pop()?.toLowerCase() ?? ''

/** 整首换库和试听共用。鼓组与旋律各有一套 program 编号，不能互换。 */
export function matchingPreset(font: SoundFont, bank: number, program: number): SfPreset | undefined {
  const exact = font.presets.find((p) => p.bank === bank && p.program === program)
  if (exact || bank === 128) return exact
  return font.presets.find((p) => p.bank === 0 && p.program === program)
    ?? font.presets.find((p) => p.bank !== 128 && p.program === program)
}

/** 音色键 → 能发声的音色。库不在了（文件移走、换了资产目录）按文件名找同名库，再不行退回内置 */
export async function loadInstrument(key: string, drums: boolean): Promise<Instrument> {
  const parsed = parsePresetKey(key) ?? { bankId: BUILTIN_BANK_ID, bank: drums ? 128 : 0, program: 0 }
  await ensureBankList()
  const store = useSoundFonts.getState()
  let bankId = parsed.bankId
  let fallback: string | undefined
  if (!store.banks.some((b) => b.id === bankId)) {
    const wanted = bankId.startsWith('file:') ? baseName(bankId.slice(5)) : ''
    const same = wanted ? store.banks.find((b) => b.path && baseName(b.path) === wanted) : undefined
    if (same) bankId = same.id
    else {
      fallback = `音色库「${wanted || bankId}」不在了，这条轨道先用内置音色`
      bankId = BUILTIN_BANK_ID
    }
  }
  let font: SoundFont
  try {
    font = await store.load(bankId)
  } catch (error) {
    if (bankId === BUILTIN_BANK_ID) throw error
    fallback = `音色库加载失败（${error instanceof Error ? error.message : String(error)}），这条轨道先用内置音色`
    bankId = BUILTIN_BANK_ID
    font = await store.load(bankId)
  }
  const bank = drums ? 128 : parsed.bank
  let preset = matchingPreset(font, bank, parsed.program)
  // 旧曲子或导入的 MIDI 可能指定单件采样库里不存在的音色。保留轨道类型，
  // 例如大钢琴库里没有 128:0 时用内置鼓组，不能把所有鼓点弹成低音钢琴。
  if (!preset && bankId !== BUILTIN_BANK_ID) {
    bankId = BUILTIN_BANK_ID
    font = await store.load(bankId)
    fallback = `所选音色库没有 ${bank}:${parsed.program}，已用内置${bank === 128 ? '鼓组' : '音色'}`
    preset = matchingPreset(font, bank, parsed.program)
  }
  preset ??= font.presets.find((p) => (p.bank === 128) === (bank === 128))
  if (!preset) throw new Error(bank === 128 ? '没有可用的鼓组音色' : '没有可用的旋律音色')
  return { font, preset, bankId, key: presetKey(bankId, preset.bank, preset.program), name: preset.name || `${preset.bank}:${preset.program}`, fallback }
}

/** 音色键 → 名字（只查已经加载的库，不触发加载；界面和 AI 提示词每次重绘都会调） */
export function instrumentName(key: string): string {
  const parsed = parsePresetKey(key)
  if (!parsed) return key
  const font = loadedFont(parsed.bankId)
  if (font) {
    const p = font.presets.find((x) => x.bank === parsed.bank && x.program === parsed.program)
    if (p) return p.name || `${p.bank}:${p.program}`
  }
  const bank = useSoundFonts.getState().banks.find((b) => b.id === parsed.bankId)
  return `${bank ? `${bank.name} ` : ''}${parsed.bank}:${parsed.program}`
}

/** 在这个音色上发不出声的音高（键区没覆盖到 / 采样不可用） */
export async function silentPitches(key: string, pitches: number[]): Promise<number[]> {
  const parsed = parsePresetKey(key)
  const inst = await loadInstrument(key, parsed?.bank === 128)
  return pitches.filter((p) => resolveVoices(inst.font, inst.preset, p, 100).length === 0)
}

type Entry = InstrumentList['presets'][number] & { imported: boolean }

async function catalog(bankId?: string): Promise<{ entries: Entry[]; banks: InstrumentList['banks']; skipped: string[] }> {
  await ensureBankList()
  const store = useSoundFonts.getState()
  const entries: Entry[] = []
  const banks: InstrumentList['banks'] = []
  const skipped: string[] = []
  // 没加载过的库在这里最多顺手加载 256 MB（整个库都读进内存，免费音色库全下齐有六百多 MB）：
  // 超出的列出来，要用时传 bankId 再加载
  let budget = 256 * 1024 * 1024
  for (const bank of store.banks) {
    if (bankId && bank.id !== bankId) continue
    const already = loadedFont(bank.id)
    const size = bank.size ?? 0
    if (!already && !bankId && bank.kind !== 'builtin' && size > budget) {
      skipped.push(bank.name)
      banks.push({ bankId: bank.id, name: bank.name, status: '未加载（list_instruments 传 bankId 就会加载）' })
      continue
    }
    let font: SoundFont
    try {
      font = already ?? (await store.load(bank.id))
    } catch (error) {
      banks.push({ bankId: bank.id, name: bank.name, status: `加载失败：${error instanceof Error ? error.message : String(error)}` })
      continue
    }
    if (!already && bank.kind !== 'builtin') budget -= size
    banks.push({
      bankId: bank.id,
      name: bank.name,
      status: '可用',
      presets: font.presets.length,
      license: bank.license.commercial ? `${bank.license.name}（可商用）` : `${bank.license.name}（商用前要用户确认许可）`,
      ...(bank.license.attribution ? { attribution: bank.license.attribution } : {})
    })
    for (const p of font.presets) {
      entries.push({
        instrument: presetKey(bank.id, p.bank, p.program),
        name: p.name || `${p.bank}:${p.program}`,
        bank: p.bank,
        program: p.program,
        family: p.bank === 128 ? '鼓组' : gmFamily(p.program),
        bankName: bank.name,
        imported: bank.kind !== 'builtin'
      })
    }
  }
  return { entries, banks, skipped }
}

export async function instrumentCatalog(query: { query?: string; family?: string; bankId?: string; limit?: number }): Promise<InstrumentList> {
  const { entries, banks, skipped } = await catalog(query.bankId)
  const limit = Math.max(1, Math.min(200, Math.round(query.limit ?? 60)))
  const family = query.family?.trim()
  const scored = entries
    .filter((e) => !family || e.family === family || (family === '鼓组' && e.bank === 128) || (GM_FAMILIES.includes(family) === false && e.family.includes(family)))
    .map((e) => ({ e, s: matchScore(e, query.query ?? '') }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || Number(b.e.imported) - Number(a.e.imported) || a.e.bank - b.e.bank || a.e.program - b.e.program)
  return {
    banks,
    total: scored.length,
    presets: scored.slice(0, limit).map(({ e }) => ({ instrument: e.instrument, name: e.name, bank: e.bank, program: e.program, family: e.family, bankName: e.bankName })),
    note: skipped.length
      ? `这几个大音色库还没加载：${skipped.join('、')}`
      : banks.length <= 1
        ? '只有内置音色库（自研合成，GM 全部 128 个音色 + 鼓组，可商用）。想要真实乐器的采样音色：让用户在卷帘的音色菜单或「音效 → 音色音效」里点「免费音色库」下载（GM 全套的 FluidR3 / MuseScore General / GeneralUser GS，还有单件的钢琴、电吉他、贝斯、手碟、管钟、定音鼓、合成铺底和音效，许可都允许商用）'
        : undefined
  }
}

/** 音色键或一段描述 → 音色（AI 的 add_track / update_track 用；也给界面的「按名字换音色」用） */
export async function resolveInstrumentText(text: string, drums: boolean): Promise<ResolvedInstrument | null> {
  const raw = text.trim()
  const parsed = parsePresetKey(raw)
  if (parsed) {
    const inst = await loadInstrument(raw, drums || parsed.bank === 128)
    return { key: inst.key, name: inst.name, drums: inst.preset.bank === 128, note: inst.fallback ?? (inst.key !== raw ? `没有 ${raw}，用了最接近的 ${inst.name}` : undefined) }
  }
  const { entries } = await catalog()
  const wantDrums = drums || wantsDrumKit(raw)
  const pool = wantDrums ? entries.filter((e) => e.bank === 128) : entries.filter((e) => e.bank !== 128)
  const best = pool
    .map((e) => ({ e, s: matchScore(e, raw) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || Number(b.e.imported) - Number(a.e.imported) || a.e.bank - b.e.bank || a.e.program - b.e.program)[0]
  if (best) return { key: best.e.instrument, name: best.e.name, drums: best.e.bank === 128 }
  // 描述没对上任何预设名：按 GM 编号在内置库里找最接近的
  const program = gmProgramFor(raw)
  if (program === undefined && !wantDrums) return null
  const inst = await loadInstrument(presetKey(BUILTIN_BANK_ID, wantDrums ? 128 : 0, program ?? 0), wantDrums)
  return { key: inst.key, name: inst.name, drums: wantDrums, note: `没找到「${raw}」，用了内置的 ${inst.name}` }
}

// ── 离线渲染 ────────────────────────────────────────────────────────────

export type SongRender = {
  l: Float32Array
  r: Float32Array
  duration: number
  /** 混音的原始峰值（dBFS，归一化之前） */
  peakDb: number
  /** 最大瞬时响度（LUFS，归一化之后） */
  lufs: number
  /** 在音色上发不出声的音符数（按轨道） */
  silent: Array<{ track: string; count: number }>
  fallbacks: string[]
  /** 实际发声的音色，用于生成曲库说明及缓存文件名。 */
  instruments: Map<string, Pick<Instrument, 'key' | 'name'>>
  /** 用到的音色库里要求署名的（CC BY 等）：发布作品时要写上的署名文字 */
  credits: string[]
}

/** 这些音色库里要求署名的，署名文字去重 */
function creditsOf(bankIds: Iterable<string>): string[] {
  const banks = useSoundFonts.getState().banks
  const out = new Set<string>()
  for (const id of bankIds) {
    const credit = banks.find((b) => b.id === id)?.license.attribution
    if (credit) out.add(credit)
  }
  return [...out]
}

export function audibleTracks(song: RollSong): RollTrack[] {
  const solo = song.tracks.some((t) => t.solo)
  return song.tracks.filter((t) => !t.mute && t.volume > 0 && (!solo || t.solo) && t.notes.length)
}

const noteOptions = (track: RollTrack) => ({ gain: track.volume, pan: track.pan, reverb: track.reverb, channel: track.id })

/**
 * 整首（或循环区）渲成立体声 48k。
 *
 * 同一首曲子每次渲出来**听感上完全一样**，但不保证逐比特一致：WebAudio 在混音节点上累加各路输入的顺序
 * 不固定，浮点误差会让极少数样本在 16 位量化后差 1 级（实测 4 轨 23 秒：最大差 3.6e-7 ≈ -129 dBFS，
 * 0.12% 的样本差 1 级）。缓存复用按曲子内容的指纹走（songAudioKey），不依赖渲染结果逐比特相同。
 */
export async function renderSong(song: RollSong, options: { range?: 'song' | 'loop'; onProgress?: (text: string) => void } = {}): Promise<SongRender> {
  const spb = 60 / song.bpm
  const loop = options.range === 'loop' && song.loop.end > song.loop.start + 1e-6 ? song.loop : null
  const from = loop ? loop.start : 0
  const to = loop ? loop.end : songBeats(song)
  const musicalSec = (to - from) * spb
  if (musicalSec > MAX_RENDER_SEC) throw new Error(`曲子太长（${Math.round(musicalSec)} 秒），导出上限 ${MAX_RENDER_SEC} 秒`)
  const tracks = audibleTracks(song)
  if (!tracks.length) throw new Error('没有能出声的轨道，请检查音符、音量、静音和独奏')
  if (loop && !tracks.some((t) => t.notes.some((n) => n.start >= from - 1e-9 && n.start < to - 1e-9))) {
    throw new Error('循环段里没有能起音的音符，请调整循环区或检查静音和独奏')
  }

  // 1. 每条轨：音色、要渲的音、采样准备好；顺带算出每个音从起音到彻底停下有多长（松键 + 释放段）
  const prepared: Array<{ track: RollTrack; inst: Instrument; notes: RollNote[]; spans: number[] }> = []
  const silent: SongRender['silent'] = []
  const fallbacks: string[] = []
  for (const [i, track] of tracks.entries()) {
    options.onProgress?.(`准备音色 ${i + 1}/${tracks.length}：${track.name}`)
    const inst = await loadInstrument(track.instrument, track.drums)
    if (inst.fallback) fallbacks.push(`「${track.name}」：${inst.fallback}`)
    const notes = track.notes.filter((n) => n.start >= from - 1e-9 && n.start < to - 1e-9)
    const failed = await prepareSamples(inst.font, inst.preset, notes.map((n) => [n.pitch, n.vel] as const))
    // 内置音色没合成出来是偶发的（Worker 出错）：缺音的结果不能落盘 —— 文件按曲子指纹命名，之后会一直复用
    const synthFailed = failed.filter((s) => s.lazy)
    if (synthFailed.length) {
      throw new Error(`「${track.name}」有 ${synthFailed.length} 段内置音色没合成出来（${synthFailed.slice(0, 3).map((s) => s.name).join('、')}），这次没有导出，请再试一次`)
    }
    let mute = 0
    const spans = notes.map((n) => {
      let span = 0
      for (const v of resolveVoices(inst.font, inst.preset, n.pitch, n.vel)) span = Math.max(span, voiceSpan(inst.font, v, n.dur * spb))
      // 解算不出声部（键区没覆盖）或采样解不出来（音色库本身坏了）：发不出声
      if (span <= 0) mute += 1
      return span
    })
    if (mute) silent.push({ track: track.name, count: mute })
    prepared.push({ track, inst, notes, spans })
  }

  // 2. 渲染窗口。
  //    整首：后面按内容多留一段（最晚停下的那个音 + 混响），最后再裁掉尾部静音。
  //    循环段：「预滚」—— 把上一圈（上上圈…）里余音能伸进这一圈的音也排进去，从它们的起点开始渲，只留这一圈。
  //    回绕处的余音、混响、互斥组（上一圈末尾的开镲被第一拍的闭镲掐断）、压限器状态都和循环播放时一样，首尾真的无缝
  const loopFrames = Math.round(musicalSec * RATE)
  let prerollFrames = 0
  let tail = 0
  if (loop) {
    let earliest = 0
    for (const p of prepared) {
      p.notes.forEach((n, j) => {
        const t0 = (n.start - from) * spb
        const reach = t0 + p.spans[j] + REVERB_TAIL
        // 往前第 k 圈的同一个音影响到 reach - k·L：还 > 0 就伸进了留下的这一圈。最远的是第 ceil(reach / L) - 1 圈
        const k = Math.ceil(reach / musicalSec - 1e-9) - 1
        if (k >= 1) earliest = Math.min(earliest, t0 - k * musicalSec)
      })
    }
    // 极短的循环（不到一拍）配长余音要预滚很多圈：圈数封顶，更早的余音已经低到听不出来
    prerollFrames = Math.ceil(Math.min(PREROLL_MAX, PREROLL_MAX_LAPS * musicalSec, -earliest) * RATE)
  } else {
    let latest = musicalSec
    for (const p of prepared) p.notes.forEach((n, j) => (latest = Math.max(latest, (n.start - from) * spb + p.spans[j])))
    tail = Math.min(TAIL_MAX, Math.max(TAIL_MIN, latest - musicalSec + REVERB_TAIL))
  }
  const preroll = prerollFrames / RATE
  const frames = loop ? Math.max(RATE / 10, prerollFrames + loopFrames) : Math.max(RATE / 10, Math.ceil((musicalSec + tail) * RATE))
  const ctx = new OfflineAudioContext(2, frames, RATE)
  const player = new SfPlayer(ctx, ctx.destination, { reverb: 0.55, limiter: true })
  // 按时间先后排（互斥组按排进来的先后掐）：先往前第 k 圈 … 第 1 圈，再留下的这一圈。越过终点的长音不截。
  // 不一次全接进图里：scheduleOffline 按时间分批接（全接上的话长曲子渲染慢成平方，见它的说明）
  const events: Array<{ at: number; run: () => void }> = []
  for (const p of prepared) {
    const opts = noteOptions(p.track)
    const laps = loop && prerollFrames > 0 ? Math.ceil(preroll / musicalSec) : 0
    for (let k = laps; k >= 0; k -= 1) {
      for (const n of p.notes) {
        const at = preroll + (n.start - from) * spb - k * musicalSec
        // 比预滚窗口还早的：余音伸不进这一圈（或超过预滚上限），不用排
        if (at < -1e-6) continue
        const when = Math.max(0, at)
        events.push({ at: when, run: () => void player.noteOnSync(p.inst.font, p.inst.preset, n.pitch, n.vel, when, n.dur * spb, opts) })
      }
    }
  }
  player.scheduleOffline(events)
  options.onProgress?.('混音中…')
  player.installOfflineUnloops()
  const buffer = await ctx.startRendering()
  const out = loop ? finishLoop(buffer, prerollFrames, loopFrames) : finishRender(buffer, true, Math.min(buffer.length, loopFrames))
  if (!(out.peak > 0)) throw new Error('渲染结果没有声音，请检查音色、音域和音量')
  const l = out.l
  const r = out.r
  return {
    l,
    r,
    duration: l.length / RATE,
    peakDb: Math.round(20 * Math.log10(Math.max(1e-9, out.peak)) * 10) / 10,
    lufs: Math.round(toLufs(maxMomentary({ l, r })) * 10) / 10,
    silent,
    fallbacks,
    instruments: new Map(prepared.map(({ track, inst }) => [track.id, { key: inst.key, name: inst.name }])),
    credits: creditsOf(prepared.map((p) => p.inst.bankId))
  }
}

// ── 试听 ────────────────────────────────────────────────────────────────

let auditionPlayer: SfPlayer | null = null

function audition(): SfPlayer {
  const ctx = sfxAudioContext()
  if (!auditionPlayer || auditionPlayer.ctx !== ctx) auditionPlayer = new SfPlayer(ctx, ctx.destination, { reverb: 0.5, limiter: true })
  return auditionPlayer
}

/** 点琴键 / 画音符时响一下（轨道的音色、音量、声像） */
export async function auditionNote(track: RollTrack, pitch: number, vel = 100, seconds = 0.4): Promise<void> {
  await unlockAudio()
  const inst = await loadInstrument(track.instrument, track.drums)
  const ctx = sfxAudioContext()
  await audition().noteOn(inst.font, inst.preset, pitch, vel, ctx.currentTime + 0.005, seconds, noteOptions(track))
}

// ── 实时走带 ────────────────────────────────────────────────────────────

const LOOKAHEAD = 0.12
const TICK_MS = 25

type Session = {
  ctx: AudioContext
  master: GainNode
  player: SfPlayer
  /** anchor 这一拍对应的 context 时间 */
  t0: number
  anchor: number
  spb: number
  /** 走带起点独立于提前排音的锚点，极短循环在一个调度窗口内可能回绕多次。 */
  startTime: number
  loop: RollSong['loop'] | null
  /** 已经排到哪一拍（不含） */
  cursor: number
  timer: number
  /** 轨道 id → 音色（requested = 当时轨道上写的音色键，用来发现「播放中换了音色」） */
  instruments: Map<string, { inst: Instrument; requested: string }>
  pending: Set<string>
  startBeat: number
}

export type TransportState = { playing: boolean; preparing: boolean; message?: string }

/** 第一个起点 ≥ beat 的音（音符按起点排好序） */
function lowerBound(notes: RollNote[], beat: number): number {
  let lo = 0
  let hi = notes.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (notes[mid].start < beat - 1e-9) lo = mid + 1
    else hi = mid
  }
  return lo
}

export class RollTransport {
  private session: Session | null = null
  private token = 0

  constructor(
    private readonly getSong: () => RollSong,
    private readonly onState: (state: TransportState) => void
  ) { }

  get playing(): boolean {
    return this.session !== null
  }

  /** 当前播到第几拍（没在播返回 null） */
  position(): number | null {
    const s = this.session
    if (!s) return null
    const beat = s.startBeat + Math.max(0, s.ctx.currentTime - s.startTime) / s.spb
    if (!s.loop || beat < s.loop.end) return beat
    return s.loop.start + (beat - s.loop.start) % (s.loop.end - s.loop.start)
  }

  /** 视频对照试听要等音色解码完成，再按视频此时的位置计算起拍。 */
  async play(fromBeat: number | ((leadSeconds: number) => number)): Promise<string> {
    this.stop(false)
    const token = ++this.token
    this.onState({ playing: false, preparing: true })
    try {
      await unlockAudio()
      if (token !== this.token) return '已停止'
      const song = this.getSong()
      const tracks = audibleTracks(song)
      if (!tracks.length) throw new Error('没有能出声的轨道，请检查音符、音量、静音和独奏')
      if (song.loop.on && !tracks.some((t) => t.notes.some((n) => n.start >= song.loop.start - 1e-9 && n.start < song.loop.end - 1e-9))) {
        throw new Error('循环段里没有能起音的音符，请调整循环区或检查静音和独奏')
      }
      const instruments: Session['instruments'] = new Map()
      const notes: string[] = []
      for (const track of tracks) {
        const inst = await loadInstrument(track.instrument, track.drums)
        if (token !== this.token) return '已停止'
        if (inst.fallback) notes.push(`「${track.name}」${inst.fallback}`)
        await prepareSamples(inst.font, inst.preset, track.notes.map((n) => [n.pitch, n.vel] as const))
        instruments.set(track.id, { inst, requested: track.instrument })
      }
      if (token !== this.token) return '已停止'
      const ctx = sfxAudioContext()
      const master = ctx.createGain()
      master.connect(ctx.destination)
      const player = new SfPlayer(ctx, master, { reverb: 0.55, limiter: true })
      const latest = this.getSong()
      const loop = latest.loop.on && latest.loop.end > latest.loop.start + 1e-6 ? latest.loop : null
      // 从循环区外面开始播、而循环是开着的：直接跳到循环起点（和大多数宿主软件一致）
      const lead = 0.06
      const beat = typeof fromBeat === 'function' ? fromBeat(lead) : fromBeat
      const start = loop && (beat < loop.start - 1e-9 || beat >= loop.end - 1e-9) ? loop.start : Math.max(0, beat)
      const startTime = ctx.currentTime + lead
      const session: Session = {
        ctx,
        master,
        player,
        t0: startTime,
        anchor: start,
        spb: 60 / latest.bpm,
        startTime,
        loop,
        cursor: start,
        timer: 0,
        instruments,
        pending: new Set(),
        startBeat: start
      }
      session.timer = window.setInterval(() => this.pump(), TICK_MS)
      this.session = session
      // 从中间开始或暂停后续播：补回跨过播放头的长音，只播剩余拍数。
      if (start > 0) {
        for (const track of audibleTracks(latest)) {
          const inst = instruments.get(track.id)?.inst
          if (!inst || track.drums) continue
          for (const n of track.notes) {
            if (n.start >= start - 1e-9) break
            if (loop && n.start < loop.start - 1e-9) continue
            const remaining = n.start + n.dur - start
            if (remaining > 1e-6) player.noteOnSync(inst.font, inst.preset, n.pitch, n.vel, startTime, remaining * session.spb, noteOptions(track))
          }
        }
      }
      this.pump()
      this.onState({ playing: true, preparing: false, message: notes.join('；') || undefined })
      return notes.length ? `开始播放（${notes.join('；')}）` : '开始播放'
    } catch (error) {
      if (token !== this.token) return '已停止'
      this.stop(false)
      this.onState({ playing: false, preparing: false, message: error instanceof Error ? error.message : String(error) })
      throw error
    }
  }

  /** 停：总线 30ms 内淡到零再断开（排进去但还没响的音也一起没了） */
  stop(notify = true): void {
    this.token += 1
    const s = this.session
    this.session = null
    if (s) {
      window.clearInterval(s.timer)
      const now = s.ctx.currentTime
      s.master.gain.cancelScheduledValues(now)
      s.master.gain.setValueAtTime(s.master.gain.value, now)
      s.master.gain.setTargetAtTime(0, now, 0.012)
      window.setTimeout(() => {
        try {
          s.master.disconnect()
        } catch {
          // 已经断开
        }
      }, 200)
    }
    if (notify) this.onState({ playing: false, preparing: false })
  }

  /** 曲子改了（播放中）：新写的音高先解码好、新轨道 / 换了的音色先加载好，下一轮调度就能用 */
  songChanged(previous?: RollSong): void {
    const s = this.session
    if (!s) return
    for (const track of this.getSong().tracks) {
      const entry = s.instruments.get(track.id)
      if (entry && entry.requested === track.instrument) {
        if (previous?.tracks.find((t) => t.id === track.id)?.notes === track.notes) continue
        void prepareSamples(entry.inst.font, entry.inst.preset, track.notes.map((n) => [n.pitch, n.vel] as const))
        continue
      }
      this.loadTrack(s, track)
    }
  }

  /** 异步加载一条轨道的音色（播放中新加的轨道、换了音色的轨道）；加载期间这条轨道沿用旧音色或先不响 */
  private loadTrack(s: Session, track: RollTrack): void {
    if (s.pending.has(track.id)) return
    s.pending.add(track.id)
    const requested = track.instrument
    void loadInstrument(requested, track.drums)
      .then(async (inst) => {
        await prepareSamples(inst.font, inst.preset, track.notes.map((n) => [n.pitch, n.vel] as const))
        if (this.session === s) s.instruments.set(track.id, { inst, requested })
      })
      .catch(() => undefined)
      .finally(() => s.pending.delete(track.id))
  }

  private pump(): void {
    const s = this.session
    if (!s) return
    const song = this.getSong()
    const now = s.ctx.currentTime
    const spb = 60 / song.bpm
    const loop = song.loop.on && song.loop.end > song.loop.start + 1e-6 ? song.loop : null
    if (Math.abs(spb - s.spb) > 1e-9 || loop?.start !== s.loop?.start || loop?.end !== s.loop?.end) {
      // 已排入 WebAudio 的音不能重复排；从已排完的时刻换拍速和循环区。
      const scheduledUntil = s.t0 + (s.cursor - s.anchor) * s.spb
      const beat = this.position() ?? 0
      const start = loop && (beat < loop.start || beat >= loop.end) ? loop.start : beat
      s.startBeat = start
      // 跳到另一个循环段时，旧队列的时长不能算进新段，否则第一拍会被跳过。
      s.startTime = Math.max(now, start === beat ? s.startTime : scheduledUntil)
      s.spb = spb
      s.loop = loop
      s.t0 = s.startTime
      s.anchor = start
      s.cursor = start + Math.max(0, scheduledUntil - s.t0) / spb
      if (loop && s.cursor >= loop.end) {
        const span = loop.end - loop.start
        const laps = Math.floor((s.cursor - loop.start) / span)
        s.cursor -= laps * span
        s.t0 += (loop.start - start + laps * span) * spb
        s.anchor = loop.start
      }
    }
    const horizon = now + LOOKAHEAD
    for (let guard = 0; guard < 16; guard += 1) {
      const horizonBeat = s.anchor + (horizon - s.t0) / s.spb
      if (s.cursor >= horizonBeat - 1e-9) break
      const wrapAt = loop && s.cursor < loop.end - 1e-9 ? loop.end : Number.POSITIVE_INFINITY
      const segEnd = Math.min(horizonBeat, wrapAt)
      this.schedule(s, song, s.cursor, segEnd)
      s.cursor = segEnd
      if (loop && segEnd >= wrapAt - 1e-9) {
        s.t0 += (wrapAt - s.anchor) * s.spb
        s.anchor = loop.start
        s.cursor = loop.start
      }
    }
    if (!loop) {
      const end = songBeats(song)
      if (s.cursor >= end) {
        const endTime = s.t0 + (end - s.anchor) * s.spb
        if (now > endTime + 0.3) this.stop()
      }
    }
  }

  private schedule(s: Session, song: RollSong, from: number, to: number): void {
    const now = s.ctx.currentTime
    for (const track of audibleTracks(song)) {
      const entry = s.instruments.get(track.id)
      if (!entry || entry.requested !== track.instrument) {
        // 播放中新加的轨道 / 换了音色：异步准备；换音色的先沿用旧音色，新轨道这一轮先不响
        this.loadTrack(s, track)
        if (!entry) continue
      }
      const inst = entry.inst
      const notes = track.notes
      for (let i = lowerBound(notes, from); i < notes.length; i += 1) {
        const n = notes[i]
        if (n.start >= to - 1e-9) break
        const when = s.t0 + (n.start - s.anchor) * s.spb
        if (when < now - 0.03) continue
        s.player.noteOnSync(inst.font, inst.preset, n.pitch, n.vel, Math.max(when, now), n.dur * s.spb, noteOptions(track))
      }
    }
  }
}

/** 一小节的长度（秒）：界面显示用 */
export function barSeconds(song: RollSong): number {
  return beatsPerBar(song) * (60 / song.bpm)
}
