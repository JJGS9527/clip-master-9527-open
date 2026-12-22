import { normalizeForMatch, plainChars } from '../shared/ttsMatch'

/** Ryan 普通话。连续读一篇中等长度的解说，只在明确的停顿或长度上限处重新起音。 */
export const RYAN_CHARS = 640
export function ryanOptions(text: string): Record<string, string> {
  // 12.5 帧/秒。旧上限 470 只够读 37.6 秒。为慢读、英文缩写和数字留余量。
  const units = Math.max(plainChars(text).length, normalizeForMatch(text).length)
  return {
    temperature: '0.64',
    subtalker_temperature: '0.72',
    max_tokens: String(Math.max(470, Math.min(2600, Math.ceil(units * 4.5 + 140))))
  }
}

export type Register = { hz: number; first: number; last: number; spread: number; windows: number[] }
const mid = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1]
const steps = (a: number, b: number) => Math.abs(12 * Math.log2(a / b))

/** 8 kHz 单声道。40 ms 窗、20 ms 步长，取归一化自相关的第一个可靠峰。
 * 只比较几秒钟的浊音中位数，跳过无声、清辅音及太短的句子，保留字调和自然重音。
 */
export function speechRegister(x: Float32Array): Register | null {
  const voiced: number[] = []
  const windows: number[] = []
  const frame = new Float64Array(320)
  const ac = new Float64Array(116)
  let energy = 0
  for (const v of x) energy += v * v
  const gate = Math.max(1e-8, energy / x.length * 0.08) * frame.length
  let group: number[] = []
  const flush = () => {
    if (group.length >= 24) windows.push(mid(group))
    group = []
  }
  for (let off = 0; off + frame.length <= x.length; off += 160) {
    if (off && off % 40000 === 0) flush()
    let dc = 0
    for (let j = 0; j < frame.length; j++) dc += x[off + j]
    dc /= frame.length
    let power = 0
    for (let j = 0; j < frame.length; j++) {
      const v = x[off + j] - dc
      frame[j] = v
      power += v * v
    }
    if (power < gate) continue
    let best = 0
    for (let lag = 25; lag < ac.length; lag++) {
      let a = 0, b = 0, c = 0
      for (let k = lag; k < frame.length; k++) {
        const u = frame[k], v = frame[k - lag]
        a += u * u
        b += v * v
        c += u * v
      }
      ac[lag] = c / Math.sqrt(a * b + 1e-20)
      best = Math.max(best, ac[lag])
    }
    if (best < 0.64) continue
    for (let lag = 26; lag <= 114; lag++) {
      const l = ac[lag - 1], m = ac[lag], r = ac[lag + 1]
      if (m < best * 0.91 || m <= l || m < r) continue
      const hz = 8000 / (lag + 0.5 * (l - r) / (l + r - 2 * m))
      voiced.push(hz)
      group.push(hz)
      break
    }
  }
  flush()
  if (!windows.length) return null
  const hz = mid(voiced)
  return { hz, first: windows[0], last: windows[windows.length - 1],
    spread: Math.max(...windows.map(v => steps(v, hz))), windows }
}

/** 锁定同一个稿件的起始音区，避免只跟上一段比导致逐段走高或走低。读稿过程中不改音高。 */
export function registerCost(now: Register, anchor?: Register, prev?: Register): number {
  // 单个窗允许强调。连续两窗同向偏移，或整段已经换了音区时才收紧。
  const sustained = now.windows.slice(1).map((v, i) => steps(Math.sqrt(v * now.windows[i]), now.hz))
  return Math.max(
    now.spread - 3.6,
    Math.max(0, ...sustained) - 2.5,
    // Ryan 普通话连续讲述的常用音区。首段也不能让异常尖细或低沉的读法成为后文基准。
    steps(now.hz, 140) - 2.45,
    anchor ? steps(now.hz, anchor.hz) - 1.55 : 0,
    prev ? steps(now.first, prev.last) - 2.25 : 0,
    0
  )
}

/** 长稿漏掉一个整句时，全稿比字分数仍可能很高。额外检查首尾和连续漏字。 */
export function intactRead(text: string, heard: string): boolean {
  const a = normalizeForMatch(text), b = normalizeForMatch(heard)
  if (a.length < 32) return true
  if (!b || b.length > a.length * 1.12) return false
  // 沿最短编辑路径回查连续缺字，允许同音字和识别错误。
  const row = b.length + 1
  const cost = new Uint16Array((a.length + 1) * row)
  for (let j = 0; j < row; j++) cost[j] = j
  for (let i = 1; i <= a.length; i++) {
    cost[i * row] = i
    for (let j = 1; j < row; j++) {
      const k = i * row + j
      cost[k] = Math.min(cost[k - 1] + 1, cost[k - row] + 1, cost[k - row - 1] + Number(a[i - 1] !== b[j - 1]))
    }
  }
  let i = a.length, j = b.length, missing = 0, added = 0
  while (i || j) {
    const k = i * row + j
    if (i && j && cost[k] === cost[k - row - 1] + Number(a[i - 1] !== b[j - 1])) {
      i--
      j--
      missing = added = 0
    } else if (i && cost[k] === cost[k - row] + 1) {
      if (++missing >= 6 || (j === b.length && missing >= 3)) return false
      i--
    } else {
      if (++added >= 7) return false
      j--
    }
  }
  return true
}
