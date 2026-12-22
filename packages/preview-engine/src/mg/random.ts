/**
 * 确定性随机（无状态哈希 RNG）。
 *
 * 动效/贴纸的绘制必须是 (p, params) 的纯函数：同一帧画两次、倒着拖、随机跳帧，像素都要一样。
 * 所以这里**没有任何全局状态**：`rand(seed, i, k)` 由三个整数直接哈希出 [0,1) 的值，
 * 第 i 个粒子 / 第 i 个字 / 第 k 个属性各拿各的，互不影响。
 *
 * 需要「一串」随机数的场景（洗牌、泊松采样）用 `stream(seed)`：生成器状态只活在
 * 一次编译期调用里，绝不跨帧保存。
 *
 * 来源：mulberry32（three / anime / Remotion 都用它）+ murmur3 finalizer 做键混合。
 */

/** 一次 mulberry32 步进（纯函数）：整数 → [0,1) */
export function mb32(a: number): number {
  let t = (a + 0x6d2b79f5) | 0
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

/** murmur3 finalizer：把相邻整数打散，避免 seed/i/k 相邻时结果相关 */
export function fmix(h: number): number {
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  return (h ^ (h >>> 16)) >>> 0
}

/** 字符串 → 32 位整数（Java hashCode，与 Remotion random(string) 一致） */
export function hashStr(text: string): number {
  let h = 0
  for (let i = 0; i < text.length; i += 1) h = (Math.imul(31, h) + text.charCodeAt(i)) | 0
  return h
}

/** 任意种子（数字 / 字符串 / 缺省）→ 32 位整数。小数种子乘 1e4 后取整，避免 0.1 与 0.2 撞成同一个 */
export function seedOf(seed: unknown): number {
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    return Number.isInteger(seed) ? seed | 0 : Math.round(seed * 1e4) | 0
  }
  if (typeof seed === 'string') return hashStr(seed)
  return 0
}

/**
 * 核心：`rand(seed, i, k)` ∈ [0,1)。
 * - seed：文档/图层种子（可以是字符串，会先哈希）
 * - i：第几个元素（粒子、字、子图层）
 * - k：属性键（同一个元素的不同属性用不同 k，互相独立）
 */
export function rand(seed: number | string, i = 0, k = 0): number {
  const s = typeof seed === 'number' ? seed | 0 : hashStr(seed)
  return mb32(fmix(fmix(s ^ Math.imul((i | 0) + 1, 0x9e3779b1)) ^ Math.imul((k | 0) + 1, 0x85ebca77)))
}

/** 两个种子合成一个（例如 文档种子 ⊕ 图层 id） */
export function mixSeed(a: number | string, b: number | string): number {
  const x = typeof a === 'number' ? a | 0 : hashStr(a)
  const y = typeof b === 'number' ? b | 0 : hashStr(b)
  return fmix(x ^ Math.imul(y + 0x632be5ab, 0x9e3779b1)) | 0
}

/** 有状态的 mulberry32 生成器 —— 只能在一次调用内部用（洗牌、采样），不要跨帧保存 */
export function stream(seed: number | string): () => number {
  let a = (typeof seed === 'number' ? seed : hashStr(seed)) | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Remotion `random(seed)` 的等价实现（导入 Remotion 写法时用） */
export function remotionRandom(seed: number | string | null): number {
  if (seed === null) return 0
  if (typeof seed === 'string') return mb32(hashStr(seed))
  return mb32(Math.floor(seed * 1e10))
}

// ── 分布 ────────────────────────────────────────────────────────────

/** [min,max] 区间；给了 decimals 时按 anime 的规则含上界并对齐小数位 */
export function randRange(u: number, min: number, max: number, decimals?: number): number {
  if (decimals === undefined) return min + u * (max - min)
  const m = Math.pow(10, decimals)
  return Math.floor((u * (max - min + 1 / m) + min) * m) / m
}

/** [a,b] 闭区间整数 */
export function randInt(u: number, a: number, b: number): number {
  return a + Math.floor(u * (b - a + 1 - 1e-9))
}

/** ±1 */
export function randSign(u: number): number {
  return u < 0.5 ? -1 : 1
}

/** [−r/2, r/2] */
export function randSpread(u: number, r: number): number {
  return r * (u - 0.5)
}

/** 正态分布（Box–Muller，两个均匀数 → 一个高斯数） */
export function randGauss(u1: number, u2: number, mu = 0, sigma = 1): number {
  return mu + sigma * Math.sqrt(-2 * Math.log(Math.max(u1, 1e-12))) * Math.cos(2 * Math.PI * u2)
}

/** 偏置分布：bias>0 偏向 1，bias<0 偏向 0（Graphite scale bias） */
export function randBiased(u: number, bias: number): number {
  if (Math.abs(bias) < 1e-9) return u
  return Math.log2(1 - u * (1 - Math.pow(2, bias))) / bias
}

/** 单位圆盘内均匀分布 */
export function randInDisc(u1: number, u2: number): { x: number; y: number } {
  const r = Math.sqrt(u1)
  const a = 2 * Math.PI * u2
  return { x: r * Math.cos(a), y: r * Math.sin(a) }
}

/** 单位圆周上均匀分布 */
export function randOnCircle(u: number): { x: number; y: number } {
  const a = 2 * Math.PI * u
  return { x: Math.cos(a), y: Math.sin(a) }
}

export function randPick<T>(arr: readonly T[], u: number): T {
  return arr[Math.min(arr.length - 1, Math.floor(u * arr.length))]
}

/** 按权重挑一个下标 */
export function randWeighted(weights: readonly number[], u: number): number {
  let total = 0
  for (const w of weights) total += Math.max(0, w)
  if (total <= 0) return 0
  let acc = 0
  const target = u * total
  for (let i = 0; i < weights.length; i += 1) {
    acc += Math.max(0, weights[i])
    if (target < acc) return i
  }
  return weights.length - 1
}

const shuffleCache = new Map<string, number[]>()

/** 确定性洗牌：返回 0..n−1 的一个排列（按 seed 缓存） */
export function shuffle(n: number, seed: number | string): number[] {
  const key = `${n}|${seed}`
  const hit = shuffleCache.get(key)
  if (hit) return hit
  const out = Array.from({ length: n }, (_, i) => i)
  const next = stream(mixSeed(seed, 0x5eed))
  for (let i = n - 1; i > 0; i -= 1) {
    const j = Math.floor(next() * (i + 1))
    const tmp = out[i]
    out[i] = out[j]
    out[j] = tmp
  }
  if (shuffleCache.size > 256) shuffleCache.clear()
  shuffleCache.set(key, out)
  return out
}

/** 第 i 个元素的抖动量 ∈ [−amp, amp] */
export function jitter(seed: number | string, i: number, amp: number, k = 7): number {
  return amp * (2 * rand(seed, i, k) - 1)
}

/**
 * 泊松盘采样（Bridson，k=30）：矩形 [0,w]×[0,h] 内两两距离 ≥ d 的点。
 * 输出顺序 = 插入顺序（按下标逐个出现就是「从种子点向外长」）。按参数缓存。
 */
const poissonCache = new Map<string, Array<{ x: number; y: number }>>()
export function poissonDisk(
  w: number,
  h: number,
  d: number,
  seed: number | string = 0,
  maxPoints = 4000
): Array<{ x: number; y: number }> {
  const key = `${w}|${h}|${d}|${seed}|${maxPoints}`
  const hit = poissonCache.get(key)
  if (hit) return hit
  const out: Array<{ x: number; y: number }> = []
  if (!(w > 0 && h > 0 && d > 0)) return out
  const cell = d / Math.SQRT2
  const cols = Math.ceil(w / cell)
  const rows = Math.ceil(h / cell)
  if (cols * rows > 4_000_000) return out
  const grid = new Int32Array(cols * rows).fill(-1)
  const next = stream(mixSeed(seed, 0x9015))
  const active: number[] = []
  const add = (x: number, y: number): void => {
    const idx = out.length
    out.push({ x, y })
    active.push(idx)
    grid[Math.floor(y / cell) * cols + Math.floor(x / cell)] = idx
  }
  add(next() * w, next() * h)
  const d2 = d * d
  while (active.length && out.length < maxPoints) {
    const ai = Math.floor(next() * active.length)
    const base = out[active[ai]]
    let placed = false
    for (let k = 0; k < 30; k += 1) {
      const a = next() * Math.PI * 2
      const r = d * (1 + next())
      const x = base.x + Math.cos(a) * r
      const y = base.y + Math.sin(a) * r
      if (x < 0 || y < 0 || x >= w || y >= h) continue
      const gx = Math.floor(x / cell)
      const gy = Math.floor(y / cell)
      let ok = true
      for (let yy = Math.max(0, gy - 2); ok && yy <= Math.min(rows - 1, gy + 2); yy += 1) {
        for (let xx = Math.max(0, gx - 2); xx <= Math.min(cols - 1, gx + 2); xx += 1) {
          const j = grid[yy * cols + xx]
          if (j >= 0) {
            const dx = out[j].x - x
            const dy = out[j].y - y
            if (dx * dx + dy * dy < d2) {
              ok = false
              break
            }
          }
        }
      }
      if (ok) {
        add(x, y)
        placed = true
        break
      }
    }
    if (!placed) active.splice(ai, 1)
  }
  if (poissonCache.size > 64) poissonCache.clear()
  poissonCache.set(key, out)
  return out
}
