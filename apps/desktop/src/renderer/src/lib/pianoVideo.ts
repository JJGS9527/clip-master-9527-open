/**
 * 视频扒谱页的纯函数：帧号 ↔ 时间、卷帘坐标 → 画面位置、左右手 → 钢琴卷帘曲子。
 *
 * 时间约定：帧时间就是 ffmpeg 读出的真实 pts。实测 Electron 的 <video> 用的是同一套时间
 * （首帧 pts = 0.04 的 MP4，currentTime = 120.000 显示的正好是 pts 120.00 那一帧），
 * 所以 seek 到「这一帧的 pts + 四分之一帧」就稳稳落在这一帧上。
 */
import { rollToSec } from '../../../shared/pianoVideo'
import type { PianoVideoCalibration, PianoVideoLane, PianoVideoNote } from '../../../shared/pianoVideo'
import {
  DEFAULT_INSTRUMENT,
  MAX_BARS,
  newSong,
  newTrack,
  normalizeNote,
  pitchName,
  type NoteDraft,
  type RollNote,
  type RollSong,
  type RollTrack
} from './music/song'

export type PvHand = 'L' | 'R'
export type PvNote = PianoVideoNote & { hand: PvHand | null }

type ScanTiming = {
  cal: Pick<PianoVideoCalibration, 'hitY' | 'octaveShift'>
  scroll: number[]
  frameTimes: number[]
  pxPerSec: number
}

/** 重扫同一视频时，在同一条画面水平线上匹配音块。开关校时可能让输出时刻
 * 整体偏移上百毫秒，移动判定线也会平移所有卷帘坐标。先分配误差最小的配对，
 * 防止新识别出的快速连击抢走旁边音符的左右手标记。 */
export function carryHands(fresh: PvNote[], old: PvNote[], current: ScanTiming, previous: ScanTiming): number {
  const shift = 12 * (current.cal.octaveShift - previous.cal.octaveShift)
  const at = (n: PvNote, timing: ScanTiming): number => {
    if (n.rollStart === 0) return 0
    if (!timing.scroll.length || timing.scroll.length !== timing.frameTimes.length || !(timing.pxPerSec > 0)) return n.start
    const y = n.rollStart + current.cal.hitY - timing.cal.hitY
    return rollToSec(y, timing.scroll, timing.frameTimes, timing.pxPerSec)
  }
  const byMidi = new Map<number, { note: PvNote; time: number }[]>()
  for (const note of old) {
    if (!note.hand) continue
    const key = note.midi + shift
    const list = byMidi.get(key) ?? []
    list.push({ note, time: at(note, previous) })
    byMidi.set(key, list)
  }
  if (!byMidi.size) return 0
  for (const list of byMidi.values()) list.sort((a, b) => a.time - b.time)
  const pairs: { source: PvNote; target: PvNote; diff: number }[] = []
  for (const target of fresh) {
    const list = byMidi.get(target.midi)
    if (!list) continue
    const time = at(target, current)
    let lo = 0
    let hi = list.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (list[mid].time < time - 0.08) lo = mid + 1
      else hi = mid
    }
    for (let i = lo; i < list.length && list[i].time < time + 0.08; i++) {
      const diff = Math.abs(list[i].time - time)
      if (diff < 0.08) pairs.push({ source: list[i].note, target, diff })
    }
  }
  pairs.sort((a, b) => a.diff - b.diff)
  const used = new Set<PvNote>()
  for (const { source, target } of pairs) {
    if (target.hand || used.has(source)) continue
    target.hand = source.hand
    used.add(source)
  }
  return used.size
}

/** 左手蓝、右手粉、没标的浅灰（和钢琴卷帘里导出的轨道颜色一致） */
export const HAND_COLORS: Record<PvHand | 'none', string> = { L: '#38bdf8', R: '#f472b6', none: '#e2e8f0' }
export const HAND_LABELS: Record<PvHand | 'none', string> = { L: '左手', R: '右手', none: '未标记' }

/** 输出 MIDI 用的速度：固定 120 BPM，1 拍 = 0.5 秒，音符保留原视频的真实时间 */
export const PV_EXPORT_BPM = 120

/** 离 t 最近的那一帧（times 递增） */
export function frameAt(times: number[], t: number): number {
  const n = times.length
  if (!n) return 0
  if (t <= times[0]) return 0
  if (t >= times[n - 1]) return n - 1
  let lo = 0
  let hi = n - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (times[mid] <= t) lo = mid
    else hi = mid
  }
  return t - times[lo] <= times[hi] - t ? lo : hi
}

/** seek 到第 k 帧该给 video.currentTime 的值 */
export function seekTimeOf(times: number[], k: number, fps: number): number {
  const step = 1 / Math.max(1, fps)
  if (!times.length) return Math.max(0, k * step + step * 0.25)
  const i = Math.min(times.length - 1, Math.max(0, k))
  return Math.max(0, times[i] + step * 0.25)
}

/** 卷帘坐标 → 第 k 帧画面上的 y */
export function rollToScreenY(Y: number, scrollK: number, hitY: number): number {
  return hitY - (Y - scrollK)
}

export type NoteBox = { note: PvNote; x0: number; x1: number; y0: number; y1: number }

/**
 * 第 k 帧画面里能看到的音符框（画面坐标）。判定线以下被键盘挡住的部分不画。
 * notes 要按 rollStart 递增排好（识别结果本来就是）。
 */
export function visibleBoxes(notes: PvNote[], lanes: Map<number, PianoVideoLane>, cal: PianoVideoCalibration, scrollK: number): NoteBox[] {
  const out: NoteBox[] = []
  // 画面里能看到的卷帘坐标范围：判定线（Y = S）到画面顶（Y = S + hitY）
  const yMin = scrollK
  const yMax = scrollK + cal.hitY
  for (const note of notes) {
    if (note.rollStart > yMax) break
    if (note.rollEnd < yMin) continue
    const lane = lanes.get(note.midi)
    if (!lane) continue
    const half = lane.black ? cal.blackHalf : cal.whiteHalf
    const y1 = Math.min(cal.hitY, rollToScreenY(note.rollStart, scrollK, cal.hitY))
    const y0 = Math.max(0, rollToScreenY(note.rollEnd, scrollK, cal.hitY))
    if (y1 <= y0) continue
    out.push({ note, x0: lane.cx - half, x1: lane.cx + half, y0, y1 })
  }
  return out
}

export function noteLabel(midi: number): string {
  return pitchName(midi)
}

/** 帧时间压缩存档：恒定帧率时只存起点、步长、帧数 */
export type PackedTimes = number[] | { start: number; step: number; count: number }

export function packTimes(times: number[]): PackedTimes {
  if (times.length < 3) return times
  const step = (times[times.length - 1] - times[0]) / (times.length - 1)
  for (let i = 0; i < times.length; i += 1) if (Math.abs(times[0] + step * i - times[i]) > 2e-4) return times
  return { start: times[0], step, count: times.length }
}

export function unpackTimes(packed: PackedTimes | undefined): number[] {
  if (!packed) return []
  if (Array.isArray(packed)) return packed.filter((t) => typeof t === 'number' && Number.isFinite(t))
  const out: number[] = []
  const count = Math.min(2_000_000, Math.max(0, Math.round(packed.count)))
  for (let i = 0; i < count; i += 1) out.push(Math.round((packed.start + packed.step * i) * 1e6) / 1e6)
  return out
}

/**
 * 左右手 → 钢琴卷帘曲子：右手 / 左手 / 未标记各一条钢琴轨（空的不建），120 BPM，秒数原样换成拍。
 * 返回 null = 没有音。
 */
export function buildSong(notes: PvNote[], title: string, useSustain = false): RollSong | null {
  if (!notes.length) return null
  const beatsPerSec = PV_EXPORT_BPM / 60
  const groups: Array<{ hand: PvHand | null; name: string; color: string }> = [
    { hand: 'R', name: HAND_LABELS.R, color: HAND_COLORS.R },
    { hand: 'L', name: HAND_LABELS.L, color: HAND_COLORS.L },
    { hand: null, name: HAND_LABELS.none, color: '#a3a3a3' }
  ]
  const holder: { tracks: RollTrack[] } = { tracks: [] }
  let lastBeat = 0
  for (const group of groups) {
    const drafts: NoteDraft[] = notes
      .filter((n) => n.hand === group.hand)
      .map((n) => {
        const start = Math.max(0, n.start) * beatsPerSec
        const end = useSustain && n.sustainEnd !== undefined && Number.isFinite(n.sustainEnd) ? Math.max(n.end, n.sustainEnd) : n.end
        const dur = Math.max(0.02, end - Math.max(0, n.start)) * beatsPerSec
        lastBeat = Math.max(lastBeat, start + dur)
        return { pitch: n.midi, start, dur, vel: n.velocity }
      })
    const rollNotes = drafts.map((d) => normalizeNote(d)).filter((n): n is RollNote => n !== null)
    if (!rollNotes.length) continue
    holder.tracks.push(newTrack(holder, { name: group.name, instrument: DEFAULT_INSTRUMENT, color: group.color, notes: rollNotes }))
  }
  const bars = Math.min(MAX_BARS, Math.max(1, Math.ceil(lastBeat / 4) + 1))
  const label = useSustain && notes.some(n => (n.sustainEnd ?? 0) > n.end) ? title + ' · 估算延音' : title
  return newSong({ title: label, bpm: PV_EXPORT_BPM, timeSig: [4, 4], key: null, bars, tracks: holder.tracks })
}
