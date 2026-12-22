/**
 * 联网视频的内容体检（纯计算部分，不碰文件和进程，方便单测 / 离线标定）。
 *
 * 为什么要有：录屏和下载回来的那一段里，经常混进根本不是这条视频的画面 ——
 * - YouTube 放完了：「下一个视频将在 N 秒后播放」卡片、片尾推荐墙（深色底 + 中间一张卡片，几乎不动）；
 * - 紧接着自动播放的下一条视频：库存片商的开头常是一张灰底色板，上面一行片号 + 时间码（「GSU 115 / 08:38:49:22」）；
 * - 黑场（淡出、换片、缓冲）、纯色空白（片头色板、过曝白场）；
 * - YouTube 字幕（深色底框 + 白字，画面下方居中）。
 * 实测（希特勒传记那次）：一段 8 秒的录屏只有前 0.5 秒是要的内容，后面 7 秒是推荐卡片和别人视频的色板，直接上了时间线。
 *
 * 输入是 ffmpeg 抽出来的灰度小图（逐帧 Uint8Array，行优先）。画面判断都在这么小的图上做：
 * 要认的是「整屏的样子」（暗底 + 中间卡片、整屏一个颜色），不需要细节，也不会被片子本身的颗粒、压缩噪点干扰。
 */

export type FrameFlags = {
  t: number
  black: boolean
  blank: boolean
  endscreen: boolean
  mean: number
  std: number
  diff: number
}

export type FootageScan = {
  fps: number
  durationSec: number
  frames: FrameFlags[]
}

/** 一帧的统计量（w×h 灰度） */
function frameStats(px: Uint8Array, w: number, h: number) {
  let sum = 0
  let sq = 0
  let ringSum = 0
  let ringSq = 0
  let ringN = 0
  let centerSum = 0
  let centerSq = 0
  let centerN = 0
  let detail = 0
  const rx = Math.max(1, Math.round(w * 0.15))
  const ry = Math.max(1, Math.round(h * 0.15))
  const cx0 = Math.round(w * 0.3)
  const cx1 = Math.round(w * 0.7)
  const cy0 = Math.round(h * 0.22)
  const cy1 = Math.round(h * 0.78)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const v = px[y * w + x] ?? 0
      sum += v
      sq += v * v
      if (x < rx || x >= w - rx || y < ry || y >= h - ry) {
        ringSum += v
        ringSq += v * v
        ringN += 1
      } else if (x >= cx0 && x < cx1 && y >= cy0 && y < cy1) {
        centerSum += v
        centerSq += v * v
        centerN += 1
      }
      if (x + 1 < w) detail += Math.abs((px[y * w + x + 1] ?? 0) - v)
      if (y + 1 < h) detail += Math.abs((px[(y + 1) * w + x] ?? 0) - v)
    }
  }
  const n = w * h
  const mean = sum / n
  const sd = (s: number, s2: number, k: number): number => Math.sqrt(Math.max(0, s2 / Math.max(1, k) - (s / Math.max(1, k)) ** 2))
  return {
    mean,
    std: sd(sum, sq, n),
    ring: ringSum / Math.max(1, ringN),
    ringStd: sd(ringSum, ringSq, ringN),
    centerStd: sd(centerSum, centerSq, centerN),
    detail: detail / (2 * n)
  }
}

/**
 * 逐帧打标记。
 * - black：整屏接近全黑；
 * - blank：整屏几乎一个颜色、没有细节（色板、白场、灰底片号卡）—— 不要求暗；
 * - endscreen：四周一圈是均匀的暗色、中间有东西（卡片 / 文字），整帧偏暗、而且几乎不动。
 *   「不动」要靠前后帧比，这里先记差值，连续几帧都满足才算（在 planKeep 里判）。
 */
export function scanGrayFrames(frames: Uint8Array[], w: number, h: number, fps: number): FootageScan {
  const out: FrameFlags[] = []
  let prev: Uint8Array | null = null
  for (const [index, px] of frames.entries()) {
    const s = frameStats(px, w, h)
    let diff = 0
    if (prev) {
      let total = 0
      for (let i = 0; i < px.length; i += 1) total += Math.abs((px[i] ?? 0) - (prev[i] ?? 0))
      diff = total / px.length
    }
    prev = px
    const black = s.mean < 16 && s.std < 7
    const blank = !black && s.std < 9 && s.detail < 2.2
    const endscreen = !black && s.ring < 26 && s.ringStd < 9 && s.centerStd > 14 && s.mean < 45
    out.push({ t: index / fps, black, blank, endscreen, mean: Math.round(s.mean), std: Math.round(s.std * 10) / 10, diff: Math.round(diff * 10) / 10 })
  }
  return { fps, durationSec: frames.length / fps, frames: out }
}

export type KeepPlan = {
  /** 留下的那一段（源文件里的秒）；null = 一段能用的都没有 */
  keep: { fromSec: number; toSec: number } | null
  /** 要不要裁（留下的比整条短） */
  trimmed: boolean
  /** 给模型 / 用户看的说明 */
  notes: string[]
  /** 片尾推荐从第几秒开始（没有就是 null） */
  endscreenAt: number | null
}

const sec = (value: number): string => value.toFixed(1)

/** 连续 ≥ minRun 帧的标记段 */
function runs(flags: boolean[], minRun: number): Array<[number, number]> {
  const out: Array<[number, number]> = []
  let start = -1
  for (let i = 0; i <= flags.length; i += 1) {
    if (i < flags.length && flags[i]) {
      if (start < 0) start = i
      continue
    }
    if (start >= 0 && i - start >= minRun) out.push([start, i - 1])
    start = -1
  }
  return out
}

/**
 * 按标记决定留哪一段。
 *
 * - 片尾推荐（连续 ≥ 0.6 秒、几乎不动）：录屏里一旦出现，后面就全是推荐卡片 / 别人的视频，从它前 0.4 秒起整条尾巴都不要；
 * - 黑场 / 纯色空白（连续 ≥ 0.4 秒）：裁掉那一段；
 * - 剩下的取最长的一段连续可用画面。
 */
export function planKeep(scan: FootageScan, options: { recording: boolean }): KeepPlan {
  const { fps, frames } = scan
  const n = frames.length
  const notes: string[] = []
  if (!n) return { keep: null, trimmed: false, notes: ['视频里抽不出画面'], endscreenAt: null }
  const bad = new Array<boolean>(n).fill(false)
  const minStatic = Math.max(2, Math.round(fps * 0.6))
  const quiet = frames.map((frame, index) => frame.endscreen && (index === 0 || frame.diff < 2.5))
  const endRuns = runs(quiet, minStatic)
  let endscreenAt: number | null = null
  if (endRuns.length) {
    const [first] = endRuns[0]!
    endscreenAt = first / fps
    const from = options.recording ? Math.max(0, first - Math.round(fps * 0.4)) : first
    const to = options.recording ? n - 1 : endRuns[0]![1]
    for (let i = from; i <= to; i += 1) bad[i] = true
    notes.push(
      options.recording
        ? `第 ${sec(endscreenAt)} 秒起是 YouTube 片尾推荐（视频已经放完，后面是推荐卡片 / 自动播放的下一条），这之后全部裁掉`
        : `第 ${sec(endscreenAt)}–${sec((endRuns[0]![1] + 1) / fps)} 秒像是片尾卡（深色底 + 中间一块，几乎不动），已裁掉`
    )
  }
  const minFlat = Math.max(2, Math.round(fps * 0.4))
  for (const [kind, label] of [
    ['black', '黑场'],
    ['blank', '纯色空白画面（色板 / 片号卡 / 白场）']
  ] as const) {
    for (const [a, b] of runs(frames.map((frame) => frame[kind]), minFlat)) {
      for (let i = a; i <= b; i += 1) bad[i] = true
      notes.push(`第 ${sec(a / fps)}–${sec((b + 1) / fps)} 秒是${label}，已裁掉`)
    }
  }
  // 最长的一段连续可用
  let best: [number, number] | null = null
  for (const [a, b] of runs(bad.map((value) => !value), 1)) {
    if (!best || b - a > best[1] - best[0]) best = [a, b]
  }
  if (!best) return { keep: null, trimmed: true, notes: [...notes, '整段都不能用'], endscreenAt }
  const duration = scan.durationSec
  // 段首段尾各收一点：抽样是 1/fps 一帧，异常画面可能比标记早 / 晚出现几帧
  const fromSec = best[0] === 0 ? 0 : Math.min(duration, best[0] / fps + 0.1)
  const toSec = best[1] === n - 1 ? duration : Math.max(fromSec, (best[1] + 1) / fps - 0.15)
  const trimmed = fromSec > 0.05 || toSec < duration - 0.05
  return { keep: toSec - fromSec >= 0.2 ? { fromSec, toSec } : null, trimmed, notes, endscreenAt }
}

/**
 * 字幕（YouTube 样式：半透明黑底框 + 白字，在画面下方；位置跟着字幕轨走，自动翻译的常在左下角，不一定居中）。
 *
 * 输入是画面最下面一条带子（ffmpeg 裁出来缩小到 1/3 左右的灰度图，笔画还在）。每一行用一个小窗口横着扫：
 * 窗口里暗的占一半左右以上（底框）、有一些很亮的（字）、中间调不多，而且暗 / 亮来回切换好几次（是笔画，不是
 * 黑边旁边一块亮天空那种一次性的明暗交界）—— 这一处像字。上下连着 3 行以上、位置对得上，这帧就有字幕。
 * 胶片上的灰尘划痕也是暗底上的亮点，但它们零散、连不成几行；判「有字幕」还要看整段里多少帧都有（captionShare）。
 */
export function captionLikeFrame(px: Uint8Array, w: number, h: number): boolean {
  const ww = Math.max(10, Math.round(w * 0.06))
  const step = Math.max(2, ww >> 2)
  let prevHits: number[] = []
  let streak = 0
  for (let y = 0; y < h; y += 1) {
    const row = px.subarray(y * w, (y + 1) * w)
    const hits: number[] = []
    for (let x0 = 0; x0 + ww <= w; x0 += step) {
      let d = 0
      let b = 0
      let m = 0
      let flips = 0
      let last = -1
      for (let x = x0; x < x0 + ww; x += 1) {
        const v = row[x] ?? 0
        const cls = v <= 60 ? 0 : v >= 190 ? 2 : 1
        if (cls === 0) d += 1
        else if (cls === 2) b += 1
        else m += 1
        if (cls !== 1) {
          if (last >= 0 && last !== cls) flips += 1
          last = cls
        }
      }
      if (m / ww <= 0.32 && d / ww >= 0.4 && b / ww >= 0.06 && flips >= 4) hits.push(x0)
    }
    // 和上一行的命中位置要挨着（同一块字幕框），不能是这一行左边一个点、下一行右边一个点
    const linked = hits.some((x) => prevHits.some((p) => Math.abs(p - x) <= ww))
    streak = hits.length ? (linked ? streak + 1 : 1) : 0
    if (streak >= 3) return true
    prevHits = hits
  }
  return false
}
