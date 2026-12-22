/**
 * 视频扒谱标定和扫描共用的小工具：琴键音级、音符像素判据、一维连续段。
 * 只用 Node 内置能力（跑在 worker 线程里）。
 */

/** 一个八度里黑键的音级：C# D# F# G# A# */
export const BLACK_SEMITONES = [1, 3, 6, 8, 10]
export const WHITE_SEMITONES = [0, 2, 4, 5, 7, 9, 11]

export function isBlack(midi: number): boolean {
  return BLACK_SEMITONES.includes(((midi % 12) + 12) % 12)
}

/** 白键在整个键盘上的序号（C-1 = 0）。传黑键会返回它左边那个白键的序号 */
export function whiteIndex(midi: number): number {
  const octave = Math.floor(midi / 12)
  const pc = ((midi % 12) + 12) % 12
  let k = 0
  for (const s of WHITE_SEMITONES) if (s <= pc) k = WHITE_SEMITONES.indexOf(s)
  return octave * 7 + k
}

/**
 * 一行像素里的音符像素：最亮通道 > brightness 且 (最亮 − 最暗) / 最亮 > saturation%。
 * 白色的击键闪光、灰色参考线、白色标题字都不饱和，会被排除；渲染器画的音符块都是饱和色。
 */
export function noteMask(rgb: Uint8Array, offset: number, width: number, brightness: number, saturation: number, out: Uint8Array): void {
  for (let x = 0, p = offset; x < width; x += 1, p += 3) {
    const r = rgb[p]
    const g = rgb[p + 1]
    const b = rgb[p + 2]
    const mx = r > g ? (r > b ? r : b) : g > b ? g : b
    const mn = r < g ? (r < b ? r : b) : g < b ? g : b
    out[x] = mx > brightness && (saturation === 0 || (mx - mn) * 100 > saturation * mx) ? 1 : 0
  }
}

export class PvCancelled extends Error {
  constructor() {
    super('已取消')
  }
}

/** 连续为 1 的段 [起, 止)（止不含） */
export function runsOf(mask: ArrayLike<number>): Array<[number, number]> {
  const out: Array<[number, number]> = []
  let start = -1
  for (let i = 0; i < mask.length; i += 1) {
    if (mask[i]) {
      if (start < 0) start = i
    } else if (start >= 0) {
      out.push([start, i])
      start = -1
    }
  }
  if (start >= 0) out.push([start, mask.length])
  return out
}
