/**
 * 可复现的随机数（mulberry32）。
 *
 * 音效里所有「随机」都从这里取：同一个 seed 永远渲出同一段波形。
 * 于是试听过的那一版能原样放到时间线上，自检也能逐样本比对 ——
 * 旧引擎用 Math.random，试听和落轨永远是两个声音。
 */
export class Rng {
  private state: number

  constructor(seed: number) {
    this.state = seed >>> 0 || 0x9e3779b9
  }

  /** [0, 1) */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0
    let t = this.state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  /** [-1, 1) */
  bi(): number {
    return this.next() * 2 - 1
  }

  range(lo: number, hi: number): number {
    return lo + (hi - lo) * this.next()
  }

  /** 闭区间整数 */
  int(lo: number, hi: number): number {
    return lo + Math.floor(this.next() * (hi - lo + 1))
  }

  chance(p: number): boolean {
    return this.next() < p
  }

  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length) % items.length]
  }

  /** 近似标准正态（6 个均匀数之和），没有 log / sqrt，够音效用 */
  gauss(): number {
    let sum = 0
    for (let i = 0; i < 6; i += 1) sum += this.next()
    return (sum - 3) / 0.7071
  }

  /** 派生一条独立的随机序列（各层、各声道各用各的，互不牵连） */
  fork(salt: number): Rng {
    return new Rng(mix32(this.state ^ Math.imul(salt + 1, 0x85ebca6b)))
  }
}

export function mix32(value: number): number {
  let x = value >>> 0
  x ^= x >>> 16
  x = Math.imul(x, 0x7feb352d)
  x ^= x >>> 15
  x = Math.imul(x, 0x846ca68b)
  x ^= x >>> 16
  return x >>> 0
}

/** FNV-1a：音效 id → 默认 seed（每条音效有自己固定的「随机」） */
export function hashString(text: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

/** 给「随机一个」用的新 seed（唯一允许用 Math.random 的地方：它只决定挑哪个 seed） */
export function freshSeed(): number {
  return (Math.floor(Math.random() * 0xfffffffe) + 1) >>> 0
}
