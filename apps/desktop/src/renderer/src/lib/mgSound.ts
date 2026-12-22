/**
 * MG 场景的声音：把场景代码里 MG.sfx / MG.music 声明的东西合成、混好，得到一段和视频一样长的 wav。
 *
 * - 音效点：自研音效引擎现场合成（lib/sfx，确定性，试听 = 成片），按声明的时间 / 增益 / 声像 / 移调 / 拉伸叠上去；
 *   声明的时间是**重音点**（sfx/hitPoint.ts）：前面带铺垫的声音提前起声，最响那一下落在画面上；
 *   同一个音效用了好几次，没指定 seed 的自动带一点随机变体，听起来不像复读机。
 * - 配乐：mgMusic.ts 按风格编曲、钢琴卷帘引擎渲染，响度对齐到音效下面 3 dB；
 *   音效响起时配乐自动让开几 dB（侧链闪避），音效落下后再慢慢回来。
 * - 总线：前瞻限幅到 -1 dBFS，首尾各一小段淡入淡出防咔哒。
 *
 * 渲染 MG 场景时调用（mgSceneTools.ts）：整段画面渲染完拿到全部声明 → 这里出 wav → 主进程把它合进视频。
 */
import type { MgMusicSpec, MgSoundCue, MgSoundDecl } from '../../../shared/mgScene'
import { matchMusicStyle } from '../../../shared/mgMusicStyles'
import { useSfxPresets } from '../store/sfxPresetStore'
import { MUSIC_TARGET_LUFS, renderMusic, type MusicRender } from './mgMusic'
import { channelMusic, currentMusicChannel } from './musicChannel'
import { MUSIC_CHANNEL_SHORT, musicStyleIdOf, pickChannelTrack, type MusicChannel } from '../../../shared/musicChannel'
import { MG_COMMON_SFX, MG_SFX_ALIASES, MG_SFX_ALIGN } from './mgSfxGroups'
import { SFX_ASSETS, presetItem, type SfxEntry, type SfxItem } from './sfxCatalog'
import { findSfxEntry } from './sfxPlace'
import { channelGapText, currentSfxChannel, routeSfx, type SfxGap } from './sfxChannel'
import { SFX_CHANNEL_LABEL } from '../../../shared/sfxChannel'
import { decodeAudioFile, renderSfx } from './sfx/client'
import { SR, dbToGain, mixInto, peakOf, stereo, type Stereo } from './sfx/dsp'
import { encodeWav, isNumberParam, limitStereo, maxMomentary, toLufs } from './sfx/engine'
import { hitPoint } from './sfx/hitPoint'
import { SFX_PRESET_CATEGORIES } from './sfx/presets'
import { hashString } from './sfx/rng'
import { sfxModel } from './sfx/models'
import type { SfxPreset } from './sfx/types'

/** 一个场景最多合成这么多个音效点（再多基本是写错了循环） */
const MAX_RENDER_CUES = 240

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))
const r2 = (v: number): number => Math.round(v * 100) / 100

// ── 找音效 ──────────────────────────────────────────────────────────────

export type SfxResolution = { entry: SfxEntry; note?: string }

/** 一个词和一条音效有多像：名字 / id 完全一样 > 别名一样 > 名字里有（名字越短越像）> id 的一段 > 别名里有 > 分类 */
function wordScore(item: SfxItem, word: string): number {
  const name = item.name.toLowerCase()
  const id = item.id.toLowerCase()
  if (name === word || id === word) return 100
  const tags = item.tags.map((t) => t.toLowerCase())
  if (tags.includes(word)) return 85
  if (name.includes(word)) return 70 - Math.min(20, name.length - word.length) * 2
  if (id.split('-').includes(word)) return 60
  if (tags.some((t) => t.includes(word))) return 45
  if (id.includes(word)) return 40
  const category = SFX_PRESET_CATEGORIES.find((c) => c.id === item.category)?.label ?? ''
  return category && category.toLowerCase().includes(word) ? 10 : 0
}

/**
 * id → 音效。id 对不上时：先查常用说法（「叮」「砸下」「嗖」），再按名字 / 关键词打分找最像的
 * （所有词都对上的优先，同分优先 MG 常用的那些），并说明换成了哪个。找不到返回 null。
 */
export function resolveSfx(id: string): SfxResolution | null {
  const hit = resolveSfxRaw(id)
  if (!hit) return null
  /**
   * 音效渠道（lib/sfxChannel.ts）：动效 / 贴纸 / MG 场景自带的音效也只用选中的渠道。
   * 内置 id 在外部资产 / 无版权音效渠道下换成同类文件；缺这一类、属于别的渠道的记缺口、不响；
   * 渠道清单还没读好的也先不响（motionSound 会等清单读好再合成一遍）。
   */
  const channel = currentSfxChannel()
  const route = routeSfx(hit.entry, channel)
  if ('entry' in route) {
    if (route.entry === hit.entry) return hit
    return { entry: route.entry, note: `按音效渠道「${SFX_CHANNEL_LABEL[channel]}」把「${hit.entry.name}」(${hit.entry.id}) 换成了「${route.entry.name}」` }
  }
  /**
   * 这里不 noteSfxGap：resolveSfx 也被算指纹（motionSoundKey）、自检（checkSound）反复调，
   * 后台给动效合成声音时又正好可能赶上别的 AI 工具在跑，记进去会把缺口挂到不相干的工具结果上、次数也不准。
   * 缺了什么写进合成报告的「问题」（renderSceneSound 接 channelMissingNote），add_motion / MG 场景工具照样报给模型。
   */
  return null
}

/** 渠道缺口说明：「没有这些音效」后面接上（只在渠道不是 builtin 时有） */
function channelMissingNote(ids: Iterable<string>): string {
  const channel = currentSfxChannel()
  if (channel === 'builtin') return ''
  const gaps: SfxGap[] = []
  for (const id of ids) {
    const hit = resolveSfxRaw(id)
    if (!hit) continue
    const route = routeSfx(hit.entry, channel)
    if ('missing' in route) gaps.push({ channel, ...route.missing })
    else if ('foreign' in route) gaps.push({ channel, role: null, label: `属于「${SFX_CHANNEL_LABEL[route.foreign]}」`, wanted: hit.entry.id })
    else if ('pending' in route) gaps.push({ channel, role: null, label: '渠道清单还没读好', wanted: hit.entry.id })
  }
  return gaps.length ? `。${channelGapText(gaps)}` : ''
}

/** 不看音效渠道的找法（id → 内置 / 我的音效 / 文件型 / 无版权音效） */
function resolveSfxRaw(id: string): SfxResolution | null {
  const exact = findSfxEntry(id)
  if (exact) return { entry: exact }
  const q = id.trim()
  if (!q) return null
  const note = (entry: SfxEntry): SfxResolution => ({ entry, note: `「${q}」不是音效 id，用了「${entry.name}」(${entry.id})` })
  const alias = MG_SFX_ALIASES[q] ?? MG_SFX_ALIASES[q.toLowerCase()]
  const aliased = alias ? findSfxEntry(alias) : null
  if (aliased) return note(aliased)
  const mine = useSfxPresets.getState().presets.map((p) => presetItem(p, false))
  const words = q.toLowerCase().split(/[\s,，、/|]+/).filter(Boolean)
  let best: SfxItem | null = null
  let bestScore = 0
  for (const item of [...mine, ...SFX_ASSETS]) {
    let total = 0
    let matched = 0
    let top = 0
    for (const word of words) {
      const s = wordScore(item, word)
      if (s > 0) {
        matched += 1
        total += s
        top = Math.max(top, s)
      }
    }
    if (!matched) continue
    const all = matched === words.length
    // 只对上一部分词、又没有哪个词是和名字 / id / 别名完全一样的（"drum roll" 只对上 roll）：宁可说找不到，也不乱换一个
    if (!all && top < 85) continue
    const score = total + (all ? 1000 : 0) + (MG_COMMON_SFX.has(item.id) ? 8 : 0)
    if (score > bestScore) {
      best = item
      bestScore = score
    }
  }
  return best ? note({ kind: 'synth', id: best.id, name: best.name, item: best }) : null
}

/**
 * 这个音效（标准版、按 pitch 移调后）要提前多少秒起声：at 是重音点，前面带铺垫的（气流、上升）最响处对在 at。
 * 动效元件从片段起点才有声音，at 比它小的话铺垫会被截掉 —— 动效设计窗口拿它提醒。找不到 / 合成失败返回 0。
 */
export async function sfxLeadSec(id: string, align?: 'start' | 'peak', pitch = 0): Promise<number> {
  const hit = resolveSfx(id)
  if (!hit) return 0
  try {
    const mode = align ?? MG_SFX_ALIGN[hit.entry.id] ?? 'auto'
    if (hit.entry.kind === 'file') {
      const file = await fileSound(hit.entry.item.path, pitch)
      return file ? hitPoint(file, mode) : 0
    }
    const preset = pitch ? { ...hit.entry.item.preset, post: { ...(hit.entry.item.preset.post ?? {}), pitch: (hit.entry.item.preset.post?.pitch ?? 0) + pitch } } : hit.entry.item.preset
    const res = await renderSfx(preset, {})
    return hitPoint({ l: res.l, r: res.r }, mode)
  } catch {
    return 0
  }
}

// ── 预设改动：移调 / 拉伸 ────────────────────────────────────────────────

/** 把一个合成预设整体拉伸到 dur 秒（各层的起点和时长按同一比例缩放）。没有时长参数的预设返回 null */
function stretchPreset(preset: SfxPreset, dur: number): SfxPreset | null {
  let nominal = 0
  let stretchable = false
  const info = preset.layers.map((layer) => {
    const model = sfxModel(layer.model)
    const def = model?.params.find((p) => p.key === 'dur')
    const range = def && isNumberParam(def) ? def : undefined
    const d = typeof layer.params?.dur === 'number' ? layer.params.dur : range ? range.default : 0
    if (range) stretchable = true
    nominal = Math.max(nominal, (layer.at ?? 0) + d)
    return { layer, range, d }
  })
  if (!stretchable || nominal <= 0) return null
  const k = dur / nominal
  return {
    ...preset,
    layers: info.map(({ layer, range, d }) => ({
      ...layer,
      at: (layer.at ?? 0) * k,
      params: range ? { ...(layer.params ?? {}), dur: clamp(d * k, range.min, range.max) } : layer.params
    }))
  }
}

function presetFor(entry: Extract<SfxEntry, { kind: 'synth' }>, cue: MgSoundCue, notes: string[]): SfxPreset {
  let preset = entry.item.preset
  if (cue.dur !== undefined) {
    const stretched = stretchPreset(preset, cue.dur)
    if (stretched) preset = stretched
    else notes.push(`「${entry.name}」没有时长可调，dur 没生效`)
  }
  if (cue.pitch) preset = { ...preset, post: { ...(preset.post ?? {}), pitch: (preset.post?.pitch ?? 0) + cue.pitch } }
  return preset
}

// ── 文件型音效（AI 生成 / SoundFont 渲出来的 wav） ─────────────────────────

async function fileSound(path: string, pitch: number): Promise<Stereo | null> {
  const buffer = await decodeAudioFile(path)
  if (!buffer) return null
  const rate = Math.pow(2, pitch / 12)
  const frames = Math.max(1, Math.ceil((buffer.duration / rate) * SR))
  // 解码结果是设备采样率：一律经离线上下文重采样到 48k（顺带移调）
  const ctx = new OfflineAudioContext(2, frames, SR)
  const src = ctx.createBufferSource()
  src.buffer = buffer
  src.playbackRate.value = rate
  src.connect(ctx.destination)
  src.start(0)
  const out = await ctx.startRendering()
  return { l: out.getChannelData(0).slice(), r: (out.numberOfChannels > 1 ? out.getChannelData(1) : out.getChannelData(0)).slice() }
}

// ── 风格模板的原片声音（MG.music({ track })） ──────────────────────────────

const styleTrackCache = new Map<string, Promise<Stereo | null>>()

/** 主进程读 resources/mg/styles/<名>/audio.m4a，解码成 48k 立体声（解码按上下文采样率重采样）。读不到返回 null */
function styleTrack(name: string): Promise<Stereo | null> {
  const hit = styleTrackCache.get(name)
  if (hit) return hit
  const task = (async (): Promise<Stereo | null> => {
    const res = await window.desktop.mgStyleAudio(name)
    if (!res.ok) return null
    const bytes = res.data
    const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
    const decoded = await new OfflineAudioContext(2, 1, SR).decodeAudioData(copy)
    return { l: decoded.getChannelData(0).slice(), r: (decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : decoded.getChannelData(0)).slice() }
  })().catch(() => null)
  styleTrackCache.set(name, task)
  void task.then((v) => {
    if (!v) styleTrackCache.delete(name)
  })
  return task
}

/** 原片声音按 from / to 截一段，带增益和淡入淡出（秒） */
function trackPart(track: Stereo, seconds: number, gainDb: number, fadeIn: number, fadeOut: number): Stereo {
  const n = Math.max(1, Math.min(track.l.length, Math.round(seconds * SR)))
  const g = dbToGain(clamp(gainDb, -40, 12))
  const l = track.l.slice(0, n)
  const r = track.r.slice(0, n)
  const fi = Math.min(n, Math.round(fadeIn * SR))
  const fo = Math.min(n, Math.round(fadeOut * SR))
  for (let i = 0; i < n; i += 1) {
    let k = g
    if (i < fi) k *= i / fi
    if (n - 1 - i < fo) k *= (n - 1 - i) / fo
    l[i] *= k
    r[i] *= k
  }
  return { l, r }
}

// ── 检查（写入 / 预览时给 AI 看，不合成） ──────────────────────────────────

export type SoundCheck = {
  音效点: number
  配乐?: string
  问题?: string[]
  提醒?: string[]
}

/**
 * 声明有没有问题：音效 id 找不找得到、有没有超出场景、太密、配乐风格认不认识。
 * lookupHint = 找不到音效时告诉模型去哪查（MG 场景和动效设计窗口的工具不一样）。
 */
export function checkSound(
  decl: MgSoundDecl | null | undefined,
  duration: number,
  lookupHint = 'mg_reference topic=sound 看常用的，list_sfx 查全部'
): SoundCheck | undefined {
  if (!decl || (!decl.cues.length && !decl.music)) return undefined
  const problems: string[] = []
  const hints: string[] = []
  const missing = new Set<string>()
  for (const cue of decl.cues) {
    const hit = resolveSfx(cue.id)
    if (!hit) missing.add(cue.id)
    else if (hit.note) hints.push(hit.note)
    if (cue.at > duration) problems.push(`音效「${cue.id}」在 ${cue.at}s，超出了总长（${duration}s），不会响`)
  }
  if (missing.size) problems.push(`没有这些音效：${[...missing].slice(0, 8).join('、')}（${lookupHint}）`)
  const sorted = [...decl.cues].sort((a, b) => a.at - b.at)
  for (let i = 2; i < sorted.length; i += 1) {
    if (sorted[i].at - sorted[i - 2].at < 0.12) {
      hints.push(`${sorted[i - 2].at}s 附近 0.12 秒里叠了 3 个音效，会糊成一团（留一个主音效，其余错开或删掉）`)
      break
    }
  }
  if (duration > 0 && decl.cues.length / duration > 3) hints.push(`平均每秒 ${r2(decl.cues.length / duration)} 个音效，太密了：只给关键动作配音效（入场、砸下、定格、转场），细碎的动作不用每个都响`)
  let music: string | undefined
  if (decl.music) {
    const m = decl.music
    if (m.track) music = `风格模板原片声音《${m.track}》（配乐 + 音效已混好）`
    else if (m.song) music = `钢琴卷帘曲子《${m.song}》`
    else {
      const style = matchMusicStyle(m.style)
      if (m.style && !style) problems.push(`配乐风格「${m.style}」不认识（mg_reference topic=sound 看风格清单）`)
      music = `${style ? style.label : '自动'} · ${m.bpm ?? style?.bpm ?? 120} BPM${m.chords ? ` · ${m.chords}` : ''}`
    }
  }
  return {
    音效点: decl.cues.length,
    配乐: music,
    问题: problems.length ? problems : undefined,
    提醒: hints.length ? [...new Set(hints)].slice(0, 6) : undefined
  }
}

// ── 合成 ────────────────────────────────────────────────────────────────

export type SceneSoundReport = {
  /** 秒 = 重音点（声明的 at）；起 = 实际开始响的时间（前面带铺垫、提前起声的才有） */
  音效点: Array<{ 秒: number; 音效: string; 起?: number; dB?: number }>
  配乐?: MusicRender['info']
  响度LUFS: number
  峰值dBFS: number
  问题?: string[]
  说明?: string[]
}

/** 音效响起时配乐让开：峰值包络（起 5ms、回 220ms），-42 dBFS 以下不动，-18 dBFS 以上让满 depthDb */
function duckMusic(music: Stereo, sfx: Stereo, depthDb: number): void {
  const n = Math.min(music.l.length, sfx.l.length)
  const att = 1 - Math.exp(-1 / (0.005 * SR))
  const rel = 1 - Math.exp(-1 / (0.22 * SR))
  let env = 0
  for (let i = 0; i < n; i += 1) {
    const a = Math.max(Math.abs(sfx.l[i]), Math.abs(sfx.r[i]))
    env += (a > env ? att : rel) * (a - env)
    if (env < 0.0079) continue // -42 dBFS
    const amount = clamp((20 * Math.log10(env) + 42) / 24, 0, 1)
    const g = dbToGain(-depthDb * amount)
    music.l[i] *= g
    music.r[i] *= g
  }
}

/**
 * 按声明合成整段声音（duration 秒，48k 立体声）。
 * 没有任何能响的东西（音效都找不到、没配乐）返回 wav = null。
 */
export async function renderSceneSound(
  decl: MgSoundDecl,
  duration: number,
  onProgress?: (text: string) => void
): Promise<{ wav: Uint8Array | null; report: SceneSoundReport }> {
  const frames = Math.max(1, Math.round(duration * SR))
  const problems: string[] = []
  const notes: string[] = []
  const placed: SceneSoundReport['音效点'] = []

  // 1. 音效点
  const sfxBus = stereo(frames)
  const cues = [...decl.cues].filter((c) => c.at < duration).sort((a, b) => a.at - b.at)
  if (decl.cues.length > cues.length) notes.push(`${decl.cues.length - cues.length} 个音效点在场景结束之后，没有合成`)
  if (cues.length > MAX_RENDER_CUES) problems.push(`音效点有 ${cues.length} 个，只合成了前 ${MAX_RENDER_CUES} 个`)
  const uses = new Map<string, number>()
  const missing = new Set<string>()
  let done = 0
  let leads = 0
  for (const cue of cues.slice(0, MAX_RENDER_CUES)) {
    done += 1
    if (done % 8 === 1) onProgress?.(`合成音效 ${done}/${Math.min(cues.length, MAX_RENDER_CUES)}`)
    const hit = resolveSfx(cue.id)
    if (!hit) {
      missing.add(cue.id)
      continue
    }
    if (hit.note) notes.push(hit.note)
    const gain = dbToGain(clamp(cue.gain ?? 0, -60, 12))
    const pan = clamp(cue.pan ?? 0, -1, 1)
    try {
      let sound: Stereo
      /** 判定重音点用的那一版：标准版（不带变体） */
      let leadSource: Stereo
      if (hit.entry.kind === 'file') {
        const file = await fileSound(hit.entry.item.path, cue.pitch ?? 0)
        if (!file) {
          problems.push(`音效「${hit.entry.name}」的文件读不出来（被清理了？）`)
          continue
        }
        sound = file
        leadSource = file
      } else {
        // 同一个音效第 2 次起自动带一点变体（不同的 seed），连响几次不像复读机
        const count = (uses.get(hit.entry.id) ?? 0) + 1
        uses.set(hit.entry.id, count)
        const auto = count > 1 && cue.variation === undefined && cue.seed === undefined
        const variation = cue.variation ?? (auto ? 0.2 : 0)
        const seed = cue.seed ?? (auto ? (hashString(hit.entry.id) + count * 7919) >>> 0 : undefined)
        const preset = presetFor(hit.entry, cue, notes)
        const res = await renderSfx(preset, { seed, variation })
        // 渲染结果和面板试听共用缓存：只读，增益在混的时候乘
        sound = { l: res.l, r: res.r }
        /**
         * 重音点按**标准版**判定，变体复用这个结果：变体的开头电平会上下浮动几 dB，
         * 每一版各判一次的话，同一个音效在同一个 at 上时而提前起声、时而不提前（逐行文字各配一声时就对不齐了）。
         * 标准版走同一份渲染缓存，第一次用过之后不再重新合成。
         */
        const standard = variation > 0 || seed !== undefined ? await renderSfx(preset, {}) : res
        leadSource = { l: standard.l, r: standard.r }
      }
      // at 是重音点：前面带铺垫的（气流、上升、标题砸入的吸气）提前起声，最响那一下落在 at 上
      const lead = hitPoint(leadSource, cue.align ?? MG_SFX_ALIGN[hit.entry.id] ?? 'auto')
      let offset = Math.round((cue.at - lead) * SR)
      if (offset < 0) {
        notes.push(`「${hit.entry.name}」要提前 ${r2(lead)}s 起声，场景开头不够，前 ${r2(-offset / SR)}s 截掉了`)
        sound = { l: sound.l.subarray(-offset), r: sound.r.subarray(-offset) }
        offset = 0
      }
      mixInto(sfxBus, sound, offset, gain, pan)
      if (lead >= 0.03) leads += 1
      placed.push({
        秒: cue.at,
        音效: `${hit.entry.name}(${hit.entry.id})`,
        ...(lead >= 0.03 ? { 起: r2(offset / SR) } : {}),
        ...(cue.gain ? { dB: cue.gain } : {})
      })
    } catch (error) {
      problems.push(`音效「${hit.entry.name}」合成失败：${error instanceof Error ? error.message : String(error)}`)
    }
  }
  if (missing.size) problems.push(`没有这些音效，没响：${[...missing].slice(0, 8).join('、')}（list_sfx 查 id）${channelMissingNote(missing)}`)
  if (leads) notes.unshift('带「起」的音效前面有铺垫（气流、上升、标题砸入的吸气）：在「起」开始响，最响那一下落在「秒」上')

  // 2. 配乐
  let musicInfo: MusicRender['info'] | undefined
  let musicBus: Stereo | null = null
  const music: MgMusicSpec | null = decl.music
  if (music) {
    const from = clamp(music.from ?? 0, 0, duration)
    const to = clamp(music.to ?? duration, from, duration)
    if (to - from >= 0.25 && music.track) {
      onProgress?.('原片声音')
      const track = await styleTrack(music.track)
      if (!track) problems.push(`风格模板「${music.track}」的原片声音读不出来（resources/mg/styles/${music.track}/audio.m4a）`)
      else {
        const part = trackPart(track, to - from, music.gain ?? 0, music.fadeIn ?? 0, music.fadeOut ?? 0)
        musicBus = stereo(frames)
        mixInto(musicBus, part, Math.round(from * SR), 1, 0)
        const peak = peakOf(part)
        musicInfo = {
          来源: `风格模板原片声音（${music.track}，配乐 + 音效已混好）`,
          BPM: music.bpm ?? 120,
          音色库: '原片',
          响度LUFS: Math.round(toLufs(maxMomentary(part)) * 10) / 10,
          说明: [`${r2(part.l.length / SR)} 秒，峰值 ${Math.round(20 * Math.log10(Math.max(1e-9, peak)) * 10) / 10} dBFS`, ...(from > 0 || to < duration ? [`从 ${r2(from)}s 到 ${r2(to)}s`] : [])]
        }
      }
    } else if (to - from >= 0.25 && currentMusicChannel() !== 'ai' && !music.song) {
      // 配乐渠道（lib/musicChannel.ts）选的是外部资产音乐 / 无版权音乐：不编曲，从那个渠道里按风格挑一首，截这一段混进来
      const channel = currentMusicChannel() as Exclude<MusicChannel, 'ai'>
      onProgress?.('挑配乐')
      const listing = await channelMusic(channel)
      const pick = pickChannelTrack(listing.tracks, { style: musicStyleIdOf(music.style) || undefined, durationSec: to - from, seed: `mg|${music.style ?? ''}|${r2(to - from)}` })
      const sound = pick ? await fileSound(pick.track.path, 0).catch(() => null) : null
      if (!pick || !sound) {
        problems.push(
          !pick
            ? `配乐渠道「${MUSIC_CHANNEL_SHORT[channel]}」里没有曲子，场景配乐没做（不会去别的渠道拿）`
            : `配乐「${pick.track.name}」读不出来（${pick.track.path}）`
        )
      } else {
        const part = trackPart(sound, to - from, 0, music.fadeIn ?? 0.3, music.fadeOut ?? Math.min(1.5, (to - from) / 4))
        // 响度对齐编曲配乐的标准响度（MUSIC_TARGET_LUFS + gain），垫在音效下面
        const ms = maxMomentary(part)
        const target = Math.pow(10, (MUSIC_TARGET_LUFS + clamp(music.gain ?? 0, -40, 12) + 0.691) / 10)
        const k = ms > 1e-10 ? Math.sqrt(target / ms) : 1
        for (let i = 0; i < part.l.length; i += 1) {
          part.l[i] *= k
          part.r[i] *= k
        }
        musicBus = stereo(frames)
        mixInto(musicBus, part, Math.round(from * SR), 1, 0)
        musicInfo = {
          来源: `${MUSIC_CHANNEL_SHORT[channel]}「${pick.track.name}」`,
          BPM: music.bpm ?? 0,
          音色库: '现成曲子',
          响度LUFS: Math.round(toLufs(maxMomentary(part)) * 10) / 10,
          说明: [
            `按配乐渠道「${MUSIC_CHANNEL_SHORT[channel]}」挑的曲子，截了开头 ${r2(part.l.length / SR)} 秒`,
            ...(music.style && !pick.styleMatched ? [`渠道里没有标成「${music.style}」风格的曲子，挑了风格最接近的一首`] : []),
            ...(from > 0 || to < duration ? [`从 ${r2(from)}s 到 ${r2(to)}s`] : [])
          ]
        }
      }
    } else if (to - from >= 0.25) {
      onProgress?.('编配乐')
      try {
        const rendered = await renderMusic(music, to - from, onProgress)
        musicInfo = { ...rendered.info, ...(from > 0 || to < duration ? { 说明: [...(rendered.info.说明 ?? []), `从 ${r2(from)}s 到 ${r2(to)}s`] } : {}) }
        musicBus = stereo(frames)
        mixInto(musicBus, { l: rendered.l, r: rendered.r }, Math.round(from * SR), 1, 0)
      } catch (error) {
        problems.push(`配乐没做出来：${error instanceof Error ? error.message : String(error)}`)
      }
    } else problems.push('配乐的 from / to 之间不到 0.25 秒，没做')
  }

  const sfxPeak = peakOf(sfxBus)
  if (!musicBus && sfxPeak < 1e-5) {
    return { wav: null, report: { 音效点: placed, 响度LUFS: -70, 峰值dBFS: -120, 问题: problems.length ? problems : ['没有能响的声音'], 说明: notes.length ? [...new Set(notes)] : undefined } }
  }

  // 3. 混音：配乐给音效让路 → 相加 → 限幅 → 首尾防咔哒
  onProgress?.('混音')
  const mix = stereo(frames)
  if (musicBus) {
    if (sfxPeak > 1e-5) duckMusic(musicBus, sfxBus, 4.5)
    mixInto(mix, musicBus, 0, 1, 0)
  }
  mixInto(mix, sfxBus, 0, 1, 0)
  limitStereo(mix)
  const fadeIn = Math.min(frames, Math.round(0.0015 * SR))
  for (let i = 0; i < fadeIn; i += 1) {
    mix.l[i] *= i / fadeIn
    mix.r[i] *= i / fadeIn
  }
  // 场景结束时还有音效在响（尾音被截断）：淡出放长到 80ms，听着是收住而不是被剪断；本来就静了的 12ms 防咔哒就够
  let tailPower = 0
  const tailN = Math.min(frames, Math.round(0.05 * SR))
  for (let i = frames - tailN; i < frames; i += 1) tailPower += mix.l[i] * mix.l[i] + mix.r[i] * mix.r[i]
  const tailDb = 10 * Math.log10(tailPower / Math.max(1, 2 * tailN) + 1e-12)
  const fadeOut = Math.min(frames, Math.round((tailDb > -45 ? 0.08 : 0.012) * SR))
  for (let i = 0; i < fadeOut; i += 1) {
    const g = i / fadeOut
    mix.l[frames - 1 - i] *= g
    mix.r[frames - 1 - i] *= g
  }
  const peak = peakOf(mix)
  const report: SceneSoundReport = {
    音效点: placed,
    配乐: musicInfo,
    响度LUFS: Math.round(toLufs(maxMomentary(mix)) * 10) / 10,
    峰值dBFS: Math.round(20 * Math.log10(Math.max(1e-9, peak)) * 10) / 10,
    问题: problems.length ? problems : undefined,
    说明: notes.length ? [...new Set(notes)].slice(0, 8) : undefined
  }
  return { wav: encodeWav(mix.l, mix.r, SR), report }
}
