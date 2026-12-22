/** 歌词影像。所有声部和口型共用这个以秒为单位的谱，不依赖播放历史或导出帧率。 */
export const CHOIR_PARTS = ['lead', 'echo', 'bass', 'harmony'] as const
export type ChoirPart = (typeof CHOIR_PARTS)[number]
export type ChoirSample = 'call' | 'cluck' | 'chuck' | 'crowing' | 'reply'
export interface ChoirNote {
  part: ChoirPart
  at: number
  len: number
  midi: number
  sample: ChoirSample
  gain: number
  rate: number
}
// 每小节八格。0 休止，- 延音，8、9 为高音 1、2。
const hook = ['335-6300', '0000352-', '446-8650', '0054322-', '335-8653', '221-356-', '468-7652', '30101---']
const echo = ['00000053', '55320000', '00000064', '32000055', '00350058', '00100353', '40608075', '50103---']
export const choirLength = (bpm: number) => 4 + (32 * 60) / bpm + 0.5
// 采样原音高 (Hz) 与可用时长。高音播放更快，按实际声音长度收嘴。
const source: Record<ChoirSample, [number, number]> = {
  call: [0, 0.543],
  cluck: [978, 0.127],
  chuck: [912, 0.16],
  crowing: [706, 1.557],
  reply: [662, 0.791]
}
export function choirScore(bpm: number, melody = '', transpose = 0): ChoirNote[] {
  const beat = 60 / bpm
  const notes: ChoirNote[] = []
  const add = (part: ChoirPart, at: number, len: number, midi: number, sample: ChoirSample, gain: number) => {
    const [frequency, seconds] = source[sample]
    const rate = frequency ? (440 * 2 ** ((midi + transpose - 69) / 12)) / frequency : 1
    notes.push({ part, at, len: Math.min(len, seconds / rate), midi, sample, gain, rate })
  }
  // 两句旁白中间只让领唱原声回答，第二句结束后由外围逐组接话。
  add('lead', 1.27, 0.54, 0, 'call', 0.62)
  add('bass', 3.18, 0.23, 47, 'cluck', 0.62)
  add('echo', 3.42, 0.13, 79, 'chuck', 0.5)
  add('echo', 3.59, 0.12, 76, 'cluck', 0.47)
  add('harmony', 3.76, 0.17, 72, 'reply', 0.36)
  // 在留白处穿插完整的母鸡三连叫，保留气口。
  for (const b of [3, 6, 15, 29]) add('echo', 4 + b * beat, 0.54, 0, 'call', b === 3 ? 0.37 : 0.31)
  const custom = melody.replace(/\s|\|/g, '')
  const lead = /^(?:[0-9][0-9-]{7}){8}$/.test(custom) ? custom.match(/.{8}/g)! : hook
  const pitches = [0, 72, 74, 76, 77, 79, 81, 83, 84, 86]
  for (let bar = 0; bar < 8; bar++) {
    const start = 4 + 4 * bar * beat
    for (const part of ['lead', 'echo'] as const) {
      const cells = (part === 'lead' ? lead : echo)[bar]
      for (let j = 0; j < 8; j++) {
        const pitch = pitches[Number(cells[j])]
        if (!pitch) continue
        let n = 1
        while (cells[j + n] === '-') n++
        const held = n > 1
        const at = start + (j * 0.5 + (j % 2) * 0.043) * beat
        const len = (n * 0.5 - 0.073) * beat
        const sample = part === 'lead' ? (held ? 'crowing' : 'reply') : held ? 'reply' : j % 2 ? 'chuck' : 'cluck'
        add(part, at, len, pitch, sample, part === 'lead' ? (held ? 0.37 : 0.42) : bar === 1 || bar === 3 ? 0.52 : 0.35)
      }
    }
    // I – V – IV – V，复唱后用半小节属和弦收回主和弦。
    const roots = [48, 43, 41, 43, 48, 45, 41, 48]
    const root = roots[bar]
    for (const [pos, step] of [
      [0, 0],
      [1.5, 7],
      [2, 0],
      [3.5, 7]
    ]) {
      if (bar === 7 && pos > 0 && pos !== 2) continue
      if (bar === 0 && pos === 1.5) continue
      add(
        'bass',
        start + pos * beat,
        0.53 * beat,
        bar === 6 && pos >= 2 ? 43 + step : root + step,
        pos % 1 ? 'chuck' : 'cluck',
        pos % 1 ? 0.36 : 0.59
      )
    }
    if (bar < 2) continue
    const chords = [
      [60, 64],
      [59, 62],
      [57, 60],
      [55, 59],
      [60, 64],
      [57, 60],
      [57, 60],
      [60, 64]
    ]
    for (const pos of [0, 2]) {
      if (bar === 3 && pos === 2) continue
      const chord = bar === 6 && pos === 2 ? [59, 62] : chords[bar]
      for (const [i, midi] of chord.entries()) {
        add(
          'harmony',
          start + pos * beat + i * 0.014,
          beat * (bar === 7 && pos === 2 ? 1.91 : pos ? 1.41 : 0.87),
          midi,
          'crowing',
          bar < 4 ? 0.094 : 0.124
        )
      }
    }
  }
  return notes.sort((a, b) => a.at - b.at)
}
