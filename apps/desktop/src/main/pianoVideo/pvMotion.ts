/**
 * 只跟踪有足够高度的音块上下沿，起音和收音分开匹配。
 * 在数帧的跨度上量位移。单帧只有几像素时，压缩、补帧以及不动的粒子都容易让配准锁到 0。
 */
type Edges = number[][]

export function noteEdges(occ: Uint8Array, rows: number, lanes: number, minHeight: number): Edges {
  const edges = Array.from({ length: lanes * 2 }, (): number[] => [])
  for (let l = 0; l < lanes; l += 1) {
    let start = -1
    for (let r = 0, p = l; r <= rows; r += 1, p += lanes) {
      if (r < rows && occ[p]) {
        if (start < 0) start = r
      } else if (start >= 0) {
        if (r - start >= minHeight) {
          if (start > 0) edges[2 * l].push(start)
          if (r < rows) edges[2 * l + 1].push(r)
        }
        start = -1
      }
    }
  }
  return edges
}

/** 边缘有锯齿或亚像素插值，合并相邻的位移票。找不到共同运动时交给历史速度。 */
function displacement(prev: Edges, curr: Edges, limit: number, expected: number): number | null {
  const votes = new Uint16Array(limit + 1)
  for (let i = 0; i < curr.length; i += 1) {
    if (!prev[i].length) continue
    // 固定字幕条或横线切过长音时会制造两个不随音块下移的边。
    // 它们与其他静止边交叉配对会凭空测出很大的位移。只在可分辨真实位移时排除。
    const moving = expected >= 4
    for (const y of curr[i]) {
      if (moving && prev[i].some(y0 => Math.abs(y0 - y) <= 1)) continue
      for (const y0 of prev[i]) {
        if (y0 >= y) break
        if (moving && curr[i].some(y1 => Math.abs(y1 - y0) <= 1)) continue
        if (y - y0 <= limit) votes[y - y0] += 1
      }
    }
  }
  const support = (i: number): number => votes[i - 1] + 2 * votes[i] + (votes[i + 1] ?? 0)
  let best = 1
  let peak = 0
  for (let i = 1; i <= limit; i += 1) {
    const s = support(i)
    if (s > peak || (s === peak && Math.abs(i - expected) < Math.abs(best - expected))) {
      best = i
      peak = s
    }
  }
  if (peak < 3) return null
  let second = 0
  for (let i = 1; i <= limit; i += 1) if (Math.abs(i - best) > 3) second = Math.max(second, support(i))
  if (second >= peak * 0.85 && (!expected || Math.abs(best - expected) > 2)) return null
  const lo = votes[best - 1]
  const hi = votes[best + 1] ?? 0
  return best + (hi - lo) / (lo + votes[best] + hi)
}

function median(values: number[]): number {
  const sorted = values.slice().sort((a, b) => a - b)
  const m = sorted.length >> 1
  return sorted.length ? (sorted[m] + sorted[(sorted.length - 1) >> 1]) / 2 : 0
}

export function initialSpeed(frames: Edges[], limit: number): number {
  const speeds: number[] = []
  for (let i = 0; i < frames.length; i += 1) {
    for (let j = i + Math.min(2, frames.length - 1); j < frames.length; j += 1) {
      const dy = displacement(frames[i], frames[j], limit, 0)
      if (dy !== null) speeds.push(dy / (j - i))
    }
  }
  return median(speeds)
}

type Observation = { time: number; scroll: number; edges: Edges }

export class ScrollTracker {
  private history: Observation[] = []
  private recent: number[] = []
  private speed: number
  registered = 0

  constructor(private fps: number, private rows: number, initial: number) {
    this.speed = initial > 0 ? initial : 0
    // 片头淡入时音符边缘也在变亮，第一组观测不能单独推翻标定值。
    if (this.speed) this.recent = Array<number>(15).fill(this.speed)
  }

  next(time: number, edges: Edges): number {
    const last = this.history.at(-1)
    let scroll = 0
    if (last) {
      const dt = Math.max(0, (time - last.time) * this.fps)
      const limit = Math.floor(this.rows * 0.65)
      // 首选约 1/6 秒的基线。对速度快、采样区短的视频缩短跨度，留出足够的上下帧重叠。
      const span = Math.max(1, Math.min(this.history.length, Math.round(this.fps / 6), Math.floor(this.rows * 0.42 / Math.max(1, this.speed))))
      const ref = this.history[this.history.length - span]
      const elapsed = (time - ref.time) * this.fps
      const target = this.speed * elapsed
      const dy = displacement(ref.edges, edges, limit, target)
      let correction = 0
      // 长和弦中间没有音头、音尾，光效/渐变的静止分界可能抖动一两像素；
      // 不能把这些静止边界当成超低速滚动，否则长音会被拉长甚至吞掉下一次起音。
      if (dy !== null && elapsed > 0 && (!target || dy >= Math.min(4, target * 0.4))) {
        // 整段改变下落速度时仍能从连续观测恢复。只有与局部中位数一致的帧才参与位置校正。
        this.recent.push(dy / elapsed)
        if (this.recent.length > 31) this.recent.shift()
        this.speed = median(this.recent)
      }
      if (dy !== null && elapsed > 0 && Math.abs(dy - this.speed * elapsed) <= Math.max(3, this.speed * elapsed * 0.2)) {
        this.registered += 1
        // 让当前帧对上观测到的边缘，但不把一次错误观测积累到后面所有帧。
        const delta = ref.scroll + dy - last.scroll - this.speed * dt
        correction = Math.max(-this.speed, Math.min(this.speed, delta * 0.55))
      }
      scroll = last.scroll + Math.max(0, Math.min(this.rows, this.speed * dt + correction))
    }
    this.history.push({ time, scroll, edges })
    if (this.history.length > 16) this.history.shift()
    return scroll
  }
}
