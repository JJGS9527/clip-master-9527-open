/**
 * 手绘动画的自动表演：按配音对口型、自动眨眼。结果写进文档的表演轨（AnimTrack），和帧无关 ——
 * 一张画停两秒，嘴照样一张一合、眼睛照样眨。
 *
 * 对口型的依据是时间线上那段口播：字级时间戳（ASR 转写，一个字 = 一个音节）+ 那段声音的音量包络。
 * - 嘴型按韵母挑（A / E / O / U，b p m 开头的字先闭一下嘴）。AI 给了拼音就按拼音；没给就按音量和字挑（同一个字总是同一个嘴型）
 * - 字和字之间的短停顿闭嘴（M），长停顿把嘴「交还」给画面里实例自己的表情（空变体 = 不覆盖）
 * - 嘴型最短停 2 拍（24fps 下每秒最多换 12 次，和一拍二的画一个节奏）
 */
import { clipEndFrame, getTimeline, type Asset, type Clip, type Project } from '@kb/project-schema'
import type { AnimPart } from '@kb/preview-engine'
import { anchorContext } from './agentPlanTools'

export type Syllable = { text: string; start: number; end: number }
export type TrackKey = { tick: number; v: string }

function strHash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** 一个词拆成音节：汉字一字一个；拉丁字母按元音组数；数字一位一个；标点不算 */
function splitUnits(text: string): string[] {
  const out: string[] = []
  for (const m of text.matchAll(/[\u3400-\u9fff\uf900-\ufaff]|[A-Za-z]+|\d/g)) {
    const t = m[0]
    if (/^[A-Za-z]+$/.test(t)) {
      const n = Math.max(1, (t.toLowerCase().match(/[aeiouy]+/g) ?? []).length)
      for (let i = 0; i < n; i += 1) out.push(t)
    } else out.push(t)
  }
  return out
}

/** 时间线上 [t0, t1) 秒里说的每个音节（时间线秒；一个词的时间平均分给它的字） */
export function timelineSyllables(project: Project, t0: number, t1: number): Syllable[] {
  const fps = Math.max(1, project.fps)
  const out: Syllable[] = []
  for (const tok of anchorContext(project).stream.tokens) {
    const s = tok.start / fps
    const e = Math.max(tok.end / fps, s + 0.05)
    if (e <= t0 || s >= t1) continue
    const units = splitUnits(tok.text)
    const step = (e - s) / Math.max(1, units.length)
    units.forEach((u, i) => out.push({ text: u, start: s + i * step, end: s + (i + 1) * step }))
  }
  return out.filter((x) => x.end > t0 && x.start < t1).sort((a, b) => a.start - b.start)
}

/** 时间线上哪些片段算「说话的声音」：有转写的；没有的话退到人声轨（role=voice），再退到所有带声音的（音乐、音效轨除外） */
function speechClips(project: Project): Array<{ clip: Clip; asset: Asset }> {
  const tl = getTimeline(project)
  const muted = new Set(tl.tracks.filter((t) => t.muted).map((t) => t.id))
  const role = new Map(tl.tracks.map((t) => [t.id, t.role]))
  const all = tl.clips
    .filter((c) => c.hasAudio && !muted.has(c.trackId))
    .map((clip) => ({ clip, asset: project.assets.find((a) => a.id === clip.assetId) }))
    .filter((x): x is { clip: Clip; asset: Asset } => Boolean(x.asset && (x.asset.kind === 'video' || x.asset.kind === 'audio')))
  const spoken = all.filter((x) => x.asset.transcript?.words.length)
  if (spoken.length) return spoken
  const voice = all.filter((x) => role.get(x.clip.trackId) === 'voice')
  return voice.length ? voice : all.filter((x) => role.get(x.clip.trackId) !== 'music' && role.get(x.clip.trackId) !== 'sfx')
}

/** 时间线 [t0, t1) 秒的音量包络（每 1/rate 秒一个 rms，0..1） */
export async function timelineEnvelope(project: Project, t0: number, t1: number, rate = 100): Promise<Float32Array> {
  const fps = Math.max(1, project.fps)
  const n = Math.max(1, Math.ceil((t1 - t0) * rate))
  const env = new Float32Array(n)
  for (const { clip, asset } of speechClips(project)) {
    const cs = clip.startFrame / fps
    const ce = clipEndFrame(clip) / fps
    if (ce <= t0 || cs >= t1) continue
    const dur = Math.max(1, asset.durationSec ?? (asset.durationFrames ?? 0) / fps)
    let wave: { rms: number[]; durationSec: number }
    try {
      wave = await window.desktop.getWaveformDetail(asset.proxyPath ?? asset.path, Math.min(24000, Math.max(400, Math.round(dur * 50))))
    } catch {
      continue
    }
    if (!wave.rms.length || !(wave.durationSec > 0)) continue
    const bucketSec = wave.durationSec / wave.rms.length
    const speed = Math.min(4, Math.max(0.25, clip.audio?.speed ?? 1))
    for (let i = 0; i < n; i += 1) {
      const t = t0 + i / rate
      if (t < cs || t >= ce) continue
      const src = clip.inFrame / fps + (t - cs) * speed
      env[i] = Math.max(env[i], wave.rms[Math.floor(src / bucketSec)] ?? 0)
    }
  }
  return env
}

export type Viseme = 'A' | 'E' | 'O' | 'U' | 'M' | 'rest' | 'talk'

/** 嘴型名 → 部件里实际的变体名（部件不一定画全了，按相近的顺次退） */
function variantPicker(part: AnimPart): (v: Viseme) => string {
  const names = part.variants.map((x) => x.name)
  const lower = new Map(names.map((n) => [n.toLowerCase(), n]))
  const find = (...cands: string[]): string | undefined => {
    for (const c of cands) {
      const hit = lower.get(c.toLowerCase())
      if (hit) return hit
    }
    return undefined
  }
  const table: Record<Viseme, string[]> = {
    A: ['A', '啊', 'open', 'talk', 'E', 'O'],
    E: ['E', 'I', '一', 'talk', 'A'],
    O: ['O', '哦', 'U', 'talk', 'A'],
    U: ['U', '乌', 'O', 'talk', 'E'],
    M: ['M', 'B', 'P', 'closed', 'rest', '默认'],
    rest: ['rest', '默认', 'M', 'closed'],
    talk: ['talk', 'A', 'E', 'O']
  }
  return (v) => find(...table[v]) ?? names[0]
}

/** 拼音 → 嘴型（声调、ü 都能认：zhang→A、shi→E、luo→O、wu→U；b p m 开头的先闭一下嘴） */
export function visemeOfPinyin(raw: string): { open: Viseme; close: boolean } | null {
  const s = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zv]/g, '')
  if (!s) return null
  const initial = /^(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])/.exec(s)?.[0] ?? ''
  const fin = s.slice(initial.length)
  const close = /^[bpm]$/.test(initial)
  if (!fin) return { open: initial === 'm' ? 'M' : 'E', close: false }
  // ian（yan / tian）、üan（juan / yuan）读起来是「诶」口，不是「啊」口
  const ianLike = fin === 'ian' || fin === 'van' || (initial === 'y' && fin === 'an') || (/^[jqxy]$/.test(initial) && fin === 'uan')
  let open: Viseme = 'E'
  if (/^(i?ong|o|ou|uo|iou|io)$/.test(fin)) open = 'O'
  else if (/^(u|v|iu|un|vn)$/.test(fin)) open = 'U'
  else if (/a/.test(fin) && !ianLike) open = 'A'
  return { open, close }
}

/** 没有拼音时按音量和字挑嘴型（同一个字总是同一个嘴型） */
export function heuristicViseme(text: string, loud: number): Viseme {
  const h = strHash(text)
  if (loud > 0.72) return h % 3 === 0 ? 'E' : 'A'
  if (loud > 0.4) return (['E', 'talk', 'O', 'A'] as const)[h % 4]
  return (['U', 'talk', 'E'] as const)[h % 3]
}

/**
 * 排嘴型关键点（拍 = 动画帧率下的帧，0 = 动画开头 = 时间线 t0 秒）。
 * pinyin：和 syllables 一一对应的拼音（AI 给的），给了就按韵母挑
 */
export function planLipsync(
  syllables: Syllable[],
  env: Float32Array,
  t0: number,
  rate: number,
  fps: number,
  part: AnimPart,
  pinyin?: string[]
): { keys: TrackKey[]; shapes: Record<string, number>; usedPinyin: number } {
  const pick = variantPicker(part)
  const loudOf = (s: Syllable): number => {
    let m = 0
    for (let i = Math.max(0, Math.floor((s.start - t0) * rate)); i < Math.min(env.length, Math.ceil((s.end - t0) * rate)); i += 1) m = Math.max(m, env[i])
    return m
  }
  const levels = syllables.map(loudOf)
  const sorted = levels.filter((v) => v > 0).sort((a, b) => a - b)
  const ref = sorted.length ? sorted[Math.floor(sorted.length * 0.9)] || sorted[sorted.length - 1] : 0
  const tickOf = (sec: number): number => Math.max(0, Math.round((sec - t0) * fps))
  const raw: TrackKey[] = []
  let usedPinyin = 0
  syllables.forEach((s, i) => {
    const a = tickOf(s.start)
    const b = Math.max(a + 1, tickOf(s.end))
    const loud = ref > 0 ? Math.min(1, levels[i] / ref) : 0.6
    const py = pinyin?.[i] ? visemeOfPinyin(pinyin[i]) : null
    if (py) usedPinyin += 1
    const open: Viseme = py ? py.open : heuristicViseme(s.text, loud)
    // 很轻的字（音量不到两成）嘴张得小一点
    const shape: Viseme = loud < 0.2 && open === 'A' ? 'talk' : open
    if (py?.close && b - a >= 5) {
      raw.push({ tick: a, v: pick('M') })
      raw.push({ tick: a + 2, v: pick(shape) })
    } else raw.push({ tick: a, v: pick(shape) })
    const next = syllables[i + 1]
    const gap = next ? next.start - s.end : Infinity
    if (gap >= 0.35) raw.push({ tick: b, v: '' })
    else if (gap >= 0.08) raw.push({ tick: b, v: pick('M') })
  })
  // 同一拍只留最后一个；短于 2 拍的嘴型（最后一个除外）让给下一个；相邻相同的合并
  const byTick = new Map<number, string>()
  for (const k of raw) byTick.set(k.tick, k.v)
  let keys = [...byTick.entries()].map(([tick, v]) => ({ tick, v })).sort((x, y) => x.tick - y.tick)
  keys = keys.filter((k, i) => i === keys.length - 1 || keys[i + 1].tick - k.tick >= 2 || k.v === '')
  const merged: TrackKey[] = []
  for (const k of keys) if (!merged.length || merged[merged.length - 1].v !== k.v) merged.push(k)
  const shapes: Record<string, number> = {}
  for (const k of merged) shapes[k.v || '（交还表情）'] = (shapes[k.v || '（交还表情）'] ?? 0) + 1
  return { keys: merged, shapes, usedPinyin }
}

/** 自动眨眼：每隔 min~max 秒眨一次（半闭 1 拍 → 闭 2 拍 → 半闭 1 拍），偶尔连眨两下 */
export function planBlinks(totalTicks: number, fps: number, part: AnimPart, opts: { min?: number; max?: number; seed?: number } = {}): { keys: TrackKey[]; blinks: number } | { error: string } {
  const lower = new Map(part.variants.map((v) => [v.name.toLowerCase(), v.name]))
  const closed = lower.get('closed') ?? lower.get('闭眼') ?? lower.get('blink')
  if (!closed) return { error: `部件「${part.name}」没有闭眼的变体（名字叫 closed / 闭眼）：先画一个闭眼变体` }
  const half = lower.get('half') ?? lower.get('半闭')
  const min = Math.max(0.8, opts.min ?? 2.2)
  const max = Math.max(min, opts.max ?? 4.8)
  let seed = (opts.seed ?? 7) >>> 0
  const rand = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const keys: TrackKey[] = []
  let t = Math.round(fps * (0.6 + rand() * 1.4))
  let blinks = 0
  const blink = (at: number): number => {
    let k = at
    if (half) keys.push({ tick: k++, v: half })
    keys.push({ tick: k, v: closed })
    k += 2
    if (half) keys.push({ tick: k++, v: half })
    keys.push({ tick: k, v: '' })
    blinks += 1
    return k
  }
  while (t < totalTicks - 3) {
    let end = blink(t)
    if (rand() < 0.15 && end + 6 < totalTicks) end = blink(end + 2)
    t = end + Math.round(fps * (min + rand() * (max - min)))
  }
  return { keys, blinks }
}

/** 时间线上这一秒在说话的那段声音（预览时放出来对口型） */
export function timelineVoiceAt(project: Project, sec: number): { url: string; sourceSec: number; clipEndSec: number } | null {
  const fps = Math.max(1, project.fps)
  for (const { clip, asset } of speechClips(project)) {
    const cs = clip.startFrame / fps
    const ce = clipEndFrame(clip) / fps
    if (sec < cs || sec >= ce) continue
    return { url: window.desktop.toMediaUrl(asset.proxyPath ?? asset.path), sourceSec: clip.inFrame / fps + (sec - cs) * (clip.audio?.speed ?? 1), clipEndSec: ce }
  }
  return null
}
