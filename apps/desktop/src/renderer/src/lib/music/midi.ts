/**
 * 标准 MIDI 文件（SMF）读写。按 MIDI 1.0 / RP-001 规范自己写，不引第三方库。
 *
 * 写：format 1，PPQ 480。第 0 轨放曲名 / 速度 / 拍号 / 调号，之后每条轨道一轨：
 *     轨名、音色（bank select + program change）、音量 CC7、声像 CC10、混响 CC91、音符。鼓轨走第 10 通道。
 * 读：format 0 / 1 / 2 都认；同一轨里混着几个通道的（format 0 就是这样）按通道拆成几条轨道。
 *     时间保持在「拍」上（tick / PPQ），速度取第一个；中途变速的只提示、不改音符位置（网格对得上最要紧）。
 */
import { HAND_COLORS, HAND_LABELS } from '../pianoVideo'
import { gmProgramName } from './gm'
import { presetKey } from './presetKey'
import { MAX_BARS, MAX_NOTES_PER_TRACK, MAX_TRACKS, MIN_DUR, beatsPerBar, newId, normalizeSong, songBeats, songEndBeats, tidy, type RollNote, type RollSong, type RollTrack, type SongKey } from './song'

export const PPQ = 480

// 标准 MIDI 不带轨道颜色。恢复扒谱页的大钢琴分手标记，避免导回卷帘后左右手颜色互换。
const pianoHandColors = new Map([
  [HAND_LABELS.L, HAND_COLORS.L],
  [HAND_LABELS.R, HAND_COLORS.R]
])

const clampByte = (v: number): number => Math.max(0, Math.min(127, Math.round(v)))

function vlq(value: number): number[] {
  if (!Number.isFinite(value) || value > 0x0fffffff) throw new MidiError('音符间隔超出标准 MIDI 可表示的范围')
  let v = Math.max(0, Math.floor(value))
  const out = [v & 0x7f]
  v >>= 7
  while (v > 0) {
    out.unshift((v & 0x7f) | 0x80)
    v >>= 7
  }
  return out
}

const utf8 = (text: string): number[] => Array.from(new TextEncoder().encode(text))

type Ev = { tick: number; order: number; bytes: number[] }

function encodeTrack(events: Ev[], endTick: number): number[] {
  events.sort((a, b) => a.tick - b.tick || a.order - b.order)
  const body: number[] = []
  let last = 0
  for (const e of events) {
    body.push(...vlq(e.tick - last), ...e.bytes)
    last = e.tick
  }
  body.push(...vlq(Math.max(0, endTick - last)), 0xff, 0x2f, 0x00)
  const len = body.length
  return [0x4d, 0x54, 0x72, 0x6b, (len >>> 24) & 255, (len >>> 16) & 255, (len >>> 8) & 255, len & 255, ...body]
}

const meta = (tick: number, type: number, data: number[]): Ev => ({ tick, order: 0, bytes: [0xff, type, ...vlq(data.length), ...data] })

/** 调 → 调号（五度圈上的升降号数 + 大小调） */
function keySignature(key: SongKey): [number, number] | null {
  if (key.scale !== 'major' && key.scale !== 'minor') return null
  const majorTonic = key.scale === 'minor' ? (key.tonic + 3) % 12 : key.tonic
  let sf = (majorTonic * 7) % 12
  if (sf > 6) sf -= 12
  return [sf, key.scale === 'minor' ? 1 : 0]
}

/** 同一通道同一音高的音重叠时，前一个在后一个起音处收掉（不然前一个的 note-off 会把后一个掐断） */
function trimOverlaps(notes: RollNote[]): Array<{ pitch: number; on: number; off: number; vel: number }> {
  const out: Array<{ pitch: number; on: number; off: number; vel: number }> = []
  const byPitch = new Map<number, RollNote[]>()
  for (const n of notes) {
    const list = byPitch.get(n.pitch) ?? []
    list.push(n)
    byPitch.set(n.pitch, list)
  }
  for (const list of byPitch.values()) {
    list.sort((a, b) => a.start - b.start)
    list.forEach((n, i) => {
      const on = Math.round(n.start * PPQ)
      let off = Math.round((n.start + n.dur) * PPQ)
      const next = list[i + 1]
      if (next) off = Math.min(off, Math.round(next.start * PPQ))
      if (off <= on) off = on + 1
      out.push({ pitch: n.pitch, on, off, vel: n.vel })
    })
  }
  return out
}

export function writeMidi(song: RollSong): Uint8Array {
  // 不用 Math.max(...几万个音)：参数个数有上限，大曲子会直接栈溢出
  // End of Track 保留手工设置的尾部空小节，往返导入后仍能与视频等长。
  const endTick = Math.round(songBeats(song) * PPQ)
  const chunks: number[][] = []

  const conductor: Ev[] = [meta(0, 0x03, utf8(song.title))]
  const uspq = Math.round(60_000_000 / song.bpm)
  conductor.push(meta(0, 0x51, [(uspq >> 16) & 255, (uspq >> 8) & 255, uspq & 255]))
  conductor.push(meta(0, 0x58, [song.timeSig[0], Math.round(Math.log2(song.timeSig[1])), 24, 8]))
  const ks = song.key ? keySignature(song.key) : null
  if (ks) conductor.push(meta(0, 0x59, [ks[0] & 255, ks[1]]))
  chunks.push(encodeTrack(conductor, endTick))

  const melodic = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15]
  let nextChannel = 0
  for (const track of song.tracks) {
    const ch = track.drums ? 9 : melodic[nextChannel++ % melodic.length]
    const events: Ev[] = [meta(0, 0x03, utf8(track.name))]
    const m = /\|(\d+):(\d+)$/.exec(track.instrument)
    const bank = m ? Number(m[1]) : 0
    const program = m ? Number(m[2]) : 0
    if (!track.drums) {
      events.push({ tick: 0, order: 0, bytes: [0xb0 | ch, 0, clampByte(bank)] }, { tick: 0, order: 0, bytes: [0xb0 | ch, 32, 0] })
    }
    events.push({ tick: 0, order: 0, bytes: [0xc0 | ch, clampByte(program)] })
    events.push({ tick: 0, order: 0, bytes: [0xb0 | ch, 7, clampByte(track.volume * 100)] })
    events.push({ tick: 0, order: 0, bytes: [0xb0 | ch, 10, clampByte(64 + track.pan * 63)] })
    events.push({ tick: 0, order: 0, bytes: [0xb0 | ch, 91, clampByte(track.reverb * 127)] })
    for (const n of trimOverlaps(track.notes)) {
      events.push({ tick: n.on, order: 2, bytes: [0x90 | ch, n.pitch, clampByte(Math.max(1, n.vel))] })
      events.push({ tick: n.off, order: 1, bytes: [0x80 | ch, n.pitch, 64] })
    }
    chunks.push(encodeTrack(events, endTick))
  }

  const header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, (chunks.length >> 8) & 255, chunks.length & 255, (PPQ >> 8) & 255, PPQ & 255]
  const total = header.length + chunks.reduce((n, c) => n + c.length, 0)
  const out = new Uint8Array(total)
  out.set(header, 0)
  let offset = header.length
  for (const c of chunks) {
    out.set(c, offset)
    offset += c.length
  }
  return out
}

// ── 读 ──────────────────────────────────────────────────────────────────

export class MidiError extends Error { }

type Group = {
  track: number
  channel: number
  notes: Array<{ pitch: number; on: number; off: number; vel: number }>
  program: Array<[number, number]>
  bankMsb: Array<[number, number]>
  volume?: number
  pan?: number
  reverb?: number
}

/** 某个 tick 时生效的值（事件列表按 tick 排好序） */
function valueAt(list: Array<[number, number]>, tick: number, fallback: number): number {
  let v = fallback
  for (const [t, value] of list) {
    if (t > tick) break
    v = value
  }
  return v
}

/** 没写轨名的轨道：用 GM 音色的中文名（「弦乐合奏」「指弹贝斯」…） */
function groupName(program: number, drums: boolean): string {
  if (drums) return '鼓'
  return gmProgramName(program) || '轨道'
}

export type MidiImport = { song: RollSong; warnings: string[]; noteCount: number }

export function readMidi(input: Uint8Array | ArrayBuffer, options: { title?: string; bankId: string }): MidiImport {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const tag = (at: number): string => String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3])
  // 用户可选择 .rmi。RIFF/RMID 把标准 SMF 包在小端 data 块中，块之间按偶数字节对齐。
  if (tag(0) === 'RIFF' && tag(8) === 'RMID') {
    const limit = Math.min(bytes.length, view.getUint32(4, true) + 8)
    for (let p = 12; p + 8 <= limit;) {
      const length = view.getUint32(p + 4, true)
      if (p + 8 + length > limit) break
      if (tag(p) === 'data' && tag(p + 8) === 'MThd') return readMidi(bytes.subarray(p + 8, p + 8 + length), options)
      p += 8 + length + (length & 1)
    }
    throw new MidiError('RMI 文件缺少完整的 MIDI 数据块')
  }
  if (bytes.length < 14 || tag(0) !== 'MThd') throw new MidiError('不是标准 MIDI 文件（开头不是 MThd）')
  const headerLen = view.getUint32(4)
  if (headerLen < 6 || headerLen > bytes.length - 8) throw new MidiError('MIDI 文件头长度不正确')
  const format = view.getUint16(8)
  if (format > 2) throw new MidiError(`暂不支持 MIDI 格式 ${format}`)
  const division = view.getUint16(12)
  const warnings: string[] = []
  // tick → 拍。SMPTE 计时（少见）按 120 BPM 换算
  let ticksPerBeat = division
  if (division & 0x8000) {
    const fps = 256 - (division >> 8)
    const perFrame = division & 0xff
    ticksPerBeat = (fps * perFrame) / 2
    warnings.push('这个文件用 SMPTE 计时，按 120 BPM 换算成拍')
  }
  if (!ticksPerBeat) throw new MidiError('MIDI 文件头里的时间精度是 0')

  const tempos: Array<[number, number]> = []
  let timeSig: [number, number] | null = null
  let keySig: [number, number] | null = null
  const trackNames = new Map<number, string>()
  const groups = new Map<string, Group>()
  let offset = 8 + headerLen
  let trackIndex = -1
  let lastTick = 0
  const decoder = new TextDecoder('utf-8', { fatal: false })

  while (offset + 8 <= bytes.length) {
    const id = tag(offset)
    const len = view.getUint32(offset + 4)
    const start = offset + 8
    const end = Math.min(bytes.length, start + len)
    offset = start + len
    if (id !== 'MTrk') continue
    if (start + len > bytes.length) throw new MidiError('MIDI 音轨不完整，请检查文件是否被截断')
    trackIndex += 1
    let p = start
    let tick = 0
    let running = 0
    const open = new Map<string, Array<{ tick: number; vel: number }>>()
    const readVlq = (): number => {
      let v = 0
      for (let i = 0; i < 4 && p < end; i += 1) {
        const b = bytes[p++]
        v = (v << 7) | (b & 0x7f)
        if (!(b & 0x80)) return v
      }
      throw new MidiError('MIDI 事件长度不正确')
    }
    const group = (channel: number): Group => {
      const key = `${trackIndex}:${channel}`
      let g = groups.get(key)
      if (!g) {
        g = { track: trackIndex, channel, notes: [], program: [], bankMsb: [] }
        groups.set(key, g)
      }
      return g
    }
    const close = (channel: number, pitch: number, at: number): void => {
      const list = open.get(`${channel}:${pitch}`)
      const on = list?.shift()
      if (!on) return
      group(channel).notes.push({ pitch, on: on.tick, off: Math.max(on.tick + 1, at), vel: on.vel })
    }
    while (p < end) {
      tick += readVlq()
      if (p >= end) break
      let status = bytes[p]
      if (status < 0x80) {
        if (!running) break
        status = running
      } else p += 1
      if (status === 0xff) {
        const type = bytes[p++]
        const n = readVlq()
        if (p + n > end) throw new MidiError('MIDI 元事件不完整')
        const data = bytes.subarray(p, p + n)
        p += n
        if (type === 0x2f) break
        if (type === 0x51 && data.length >= 3 && (data[0] || data[1] || data[2])) tempos.push([tick, (data[0] << 16) | (data[1] << 8) | data[2]])
        else if (type === 0x58 && data.length >= 2 && !timeSig) timeSig = [data[0], Math.pow(2, data[1])]
        else if (type === 0x59 && data.length >= 2 && !keySig) keySig = [(data[0] << 24) >> 24, data[1]]
        else if ((type === 0x03 || (type === 0x04 && !trackNames.has(trackIndex))) && data.length) {
          const name = decoder.decode(data).replace(/\0/g, '').trim()
          if (name && (type === 0x03 || !trackNames.has(trackIndex))) trackNames.set(trackIndex, name)
        }
        continue
      }
      if (status === 0xf0 || status === 0xf7) {
        // 规范说 sysex / meta 会取消 running status；但有些写出器照样沿用，宽松一点：不清
        const n = readVlq()
        p += n
        continue
      }
      if (status > 0xf0) {
        // 系统公共 / 实时消息本不该出现在文件里：按规范长度跳过
        p += status === 0xf2 ? 2 : status === 0xf1 || status === 0xf3 ? 1 : 0
        continue
      }
      running = status
      const kind = status & 0xf0
      const channel = status & 0x0f
      const single = kind === 0xc0 || kind === 0xd0
      if (p + (single ? 1 : 2) > end) throw new MidiError('MIDI 通道事件不完整')
      const a = bytes[p++]
      const b = single ? 0 : bytes[p++]
      if (a > 127 || b > 127) throw new MidiError('MIDI 通道事件数值无效')
      if (kind === 0x90 && b > 0) {
        const key = `${channel}:${a}`
        const list = open.get(key) ?? []
        list.push({ tick, vel: b })
        open.set(key, list)
      } else if (kind === 0x80 || (kind === 0x90 && b === 0)) close(channel, a, tick)
      else if (kind === 0xc0) group(channel).program.push([tick, a])
      else if (kind === 0xb0) {
        const g = group(channel)
        if (a === 0) g.bankMsb.push([tick, b])
        else if (a === 7 && g.volume === undefined) g.volume = b
        else if (a === 10 && g.pan === undefined) g.pan = b
        else if (a === 91 && g.reverb === undefined) g.reverb = b
      }
    }
    lastTick = Math.max(lastTick, tick)
    // 文件里没收尾的音：收在这一轨的最后一个 tick
    for (const [key, list] of open) {
      const [channel, pitch] = key.split(':').map(Number)
      for (const on of list) group(channel).notes.push({ pitch, on: on.tick, off: Math.max(on.tick + ticksPerBeat / 4, tick), vel: on.vel })
    }
  }
  if (trackIndex < 0) throw new MidiError('MIDI 文件里没有音轨（MTrk）')

  tempos.sort((a, b) => a[0] - b[0])
  const uspq = tempos[0]?.[1] ?? 500_000
  const bpm = Math.round((60_000_000 / uspq) * 100) / 100
  const distinct = new Set(tempos.map((t) => t[1]))
  if (distinct.size > 1) warnings.push(`文件里有 ${distinct.size} 个不同的速度，只保留了第一个（${bpm} BPM），音符位置按拍保持不变`)

  const withNotes = [...groups.values()].filter((g) => g.notes.length)
  withNotes.sort((a, b) => a.track - b.track || a.channel - b.channel)
  if (withNotes.length > MAX_TRACKS) {
    warnings.push(`有 ${withNotes.length} 条带音符的轨道，只导入音符最多的 ${MAX_TRACKS} 条`)
    withNotes.sort((a, b) => b.notes.length - a.notes.length)
    withNotes.length = MAX_TRACKS
    withNotes.sort((a, b) => a.track - b.track || a.channel - b.channel)
  }
  const channelsInTrack = new Map<number, number>()
  for (const g of withNotes) channelsInTrack.set(g.track, (channelsInTrack.get(g.track) ?? 0) + 1)

  let noteCount = 0
  const tracks: RollTrack[] = withNotes.map((g, index) => {
    g.program.sort((a, b) => a[0] - b[0])
    g.bankMsb.sort((a, b) => a[0] - b[0])
    const firstOn = g.notes.reduce((m, n) => Math.min(m, n.on), Number.POSITIVE_INFINITY)
    const drums = g.channel === 9
    const program = valueAt(g.program, firstOn, 0)
    const bank = drums ? 128 : valueAt(g.bankMsb, firstOn, 0)
    if (new Set(g.program.map((x) => x[1])).size > 1) warnings.push(`轨道 ${index + 1} 中途换了音色，只用了第一个音符时的音色`)
    // format 0 只有一轨，它的名字是曲名，不是乐器名
    const baseName = (format === 0 ? undefined : trackNames.get(g.track)) ?? groupName(program, drums)
    const name = (channelsInTrack.get(g.track) ?? 1) > 1 ? `${baseName} · ${g.channel + 1}` : baseName
    if (g.notes.length > MAX_NOTES_PER_TRACK) {
      warnings.push(`「${name}」有 ${g.notes.length} 个音，按时间顺序只保留前 ${MAX_NOTES_PER_TRACK} 个`)
      g.notes.sort((a, b) => a.on - b.on)
      g.notes.length = MAX_NOTES_PER_TRACK
    }
    const notes: RollNote[] = g.notes.map((n) => ({
      id: newId('n'),
      pitch: n.pitch,
      start: tidy(n.on / ticksPerBeat),
      dur: tidy(Math.max(MIN_DUR, (n.off - n.on) / ticksPerBeat)),
      vel: Math.max(1, Math.min(127, n.vel))
    }))
    noteCount += notes.length
    return {
      id: newId('t'),
      name,
      instrument: presetKey(options.bankId, bank, program),
      drums,
      volume: g.volume !== undefined ? Math.min(1.5, g.volume / 100) : 0.8,
      pan: g.pan !== undefined ? Math.max(-1, Math.min(1, (g.pan - 64) / 63)) : 0,
      reverb: g.reverb !== undefined ? g.reverb / 127 : 0.25,
      mute: false,
      solo: false,
      color: !drums && bank === 0 && program === 0 ? pianoHandColors.get(name) ?? '' : '',
      notes
    }
  })
  if (!tracks.length) throw new MidiError('MIDI 文件里没有音符')

  // format 1 的第 0 轨通常只有曲名 / 速度（没有音符），它的名字就是曲名
  const title = options.title?.trim() || (format === 1 ? trackNames.get(0) : undefined) || '导入的 MIDI'
  const ts: [number, number] = timeSig ?? [4, 4]
  const song = normalizeSong({
    title,
    bpm,
    timeSig: ts,
    key: keySig ? keyFromSignature(keySig[0], keySig[1]) : null,
    tracks,
    bars: 1
  })
  const length = Math.max(songEndBeats(song), lastTick / ticksPerBeat)
  const bars = Math.max(1, Math.ceil((length - 1.01e-6) / beatsPerBar(song)))
  song.bars = Math.min(MAX_BARS, bars)
  if (bars > MAX_BARS && length > songBeats(song)) warnings.push(`超出 ${MAX_BARS} 小节的尾部空白已缩短`)
  if (song.bpm !== bpm) warnings.push(`速度 ${bpm} BPM 超出范围，已调整为 ${song.bpm} BPM`)
  song.loop = { on: false, start: 0, end: songBeats(song) }
  return { song, warnings, noteCount }
}

function keyFromSignature(sf: number, minor: number): SongKey {
  const majorTonic = (((sf * 7) % 12) + 12) % 12
  return minor ? { tonic: (majorTonic + 9) % 12, scale: 'minor' } : { tonic: majorTonic, scale: 'major' }
}
