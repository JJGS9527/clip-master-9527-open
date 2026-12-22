/**
 * GIF 的帧时长表：直接读文件里每一帧「图形控制扩展块」写的 delay，不解码像素（几毫秒就读完）。
 *
 * 引擎的动图取帧（animatedImage.ts）和主进程导入时算 GIF 时长（main/media.ts）共用这一份，
 * 两边对「第几秒是第几帧」的口径才一致。纯函数，不依赖 DOM / Node。
 *
 * 帧时长口径和浏览器（Chromium / Firefox）、FFmpeg 一致：写的是 0 或 1（单位百分之一秒，也就是 ≤ 10 毫秒）
 * 的按 100 毫秒算 —— 不少 GIF 写 0 指望「尽快播」，真按 0 播会快得看不清。
 */

export type GifTiming = {
  /** 画布尺寸（逻辑屏幕描述符里写的） */
  width: number
  height: number
  /** 每帧显示多久（毫秒，已经按上面的口径修正过） */
  durations: number[]
  /** 每帧开始的时刻（毫秒，从 0 累加） */
  starts: number[]
  /** 播一遍多久（毫秒） */
  totalMs: number
}

/** 写 ≤ 10 毫秒的帧按多久算 */
export const GIF_DEFAULT_DELAY_MS = 100

/** GIF 里写的 delay（百分之一秒）→ 实际显示的毫秒数 */
export function gifDelayMs(centiseconds: number): number {
  const ms = Math.max(0, centiseconds) * 10
  return ms <= 10 ? GIF_DEFAULT_DELAY_MS : ms
}

export function timingFromDurations(durations: number[], width: number, height: number): GifTiming {
  const starts: number[] = []
  let at = 0
  for (const ms of durations) {
    starts.push(at)
    at += ms
  }
  return { width, height, durations, starts, totalMs: at }
}

/** 跳过一串数据子块（每块开头一个长度字节，0 结束），返回子块之后的位置；数据不完整返回 -1 */
function skipSubBlocks(bytes: Uint8Array, at: number): number {
  let p = at
  while (p < bytes.length) {
    const size = bytes[p]
    p += 1
    if (size === 0) return p
    p += size
  }
  return -1
}

/**
 * 读 GIF 的帧时长表。不是 GIF（文件头不对）返回 null；文件被截断时按已经读到的帧算（一帧都没读到返回 null）。
 */
export function parseGifTiming(bytes: Uint8Array): GifTiming | null {
  if (bytes.length < 13) return null
  const signature = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3], bytes[4], bytes[5])
  if (signature !== 'GIF87a' && signature !== 'GIF89a') return null
  const width = bytes[6] | (bytes[7] << 8)
  const height = bytes[8] | (bytes[9] << 8)
  const screenFlags = bytes[10]
  let p = 13
  // 全局颜色表
  if (screenFlags & 0x80) p += 3 * (1 << ((screenFlags & 0x07) + 1))
  const durations: number[] = []
  // 图形控制扩展块管的是紧跟在它后面的那一帧
  let delay = 0
  while (p < bytes.length) {
    const block = bytes[p]
    if (block === 0x3b) break
    if (block === 0x21) {
      if (p + 1 >= bytes.length) break
      const label = bytes[p + 1]
      p += 2
      // 图形控制扩展：块长 4，第 2、3 字节是 delay（小端）
      if (label === 0xf9 && p + 3 < bytes.length && bytes[p] >= 4) delay = bytes[p + 2] | (bytes[p + 3] << 8)
      const next = skipSubBlocks(bytes, p)
      if (next < 0) break
      p = next
      continue
    }
    if (block === 0x2c) {
      // 图像描述符：10 字节，最后一个是标志位（局部颜色表）
      if (p + 9 >= bytes.length) break
      const imageFlags = bytes[p + 9]
      p += 10
      if (imageFlags & 0x80) p += 3 * (1 << ((imageFlags & 0x07) + 1))
      // LZW 最小码长 1 字节，接着是图像数据子块
      p += 1
      const next = skipSubBlocks(bytes, p)
      // 最后一帧的数据不完整也算一帧（浏览器同样会显示能解出来的部分）
      durations.push(gifDelayMs(delay))
      delay = 0
      if (next < 0) break
      p = next
      continue
    }
    // 不认识的块：文件坏了，按已经读到的帧算
    break
  }
  if (!durations.length) return null
  return timingFromDurations(durations, width, height)
}

/**
 * 循环播放时 ms 这一刻显示第几帧。超过一遍的折回来循环，负数（倒放）同样按循环折。
 * 二分查找：几千帧的 GIF 每次也只比十几次。
 */
export function gifFrameAt(timing: GifTiming, ms: number): number {
  const count = timing.starts.length
  if (count <= 1 || timing.totalMs <= 0 || !Number.isFinite(ms)) return 0
  // 加一点点：时间线帧换算成毫秒有浮点误差（0.1 秒可能算成 99.999…），正好落在帧边界上时别退回上一帧
  const shifted = ms + 1e-3
  const t = ((shifted % timing.totalMs) + timing.totalMs) % timing.totalMs
  let lo = 0
  let hi = count - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (timing.starts[mid] <= t) lo = mid
    else hi = mid - 1
  }
  return lo
}
