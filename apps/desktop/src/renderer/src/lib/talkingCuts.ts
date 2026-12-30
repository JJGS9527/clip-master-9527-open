/**
 * 「要删掉的时间范围」→「要保留的帧区间」的换算。
 *
 * 这个文件只干一件事，但它决定了每一刀**到底落在哪一帧**，所以取整方向很要紧。
 *
 * ## 取整为什么要内缩
 *
 * 改造前 in/out 各自独立 `Math.round`：30fps 下单帧 33.3ms，每个边界最多偏 ±16.7ms，
 * 而且**方向不定** —— 可能往里偏（少剪一点，无害），也可能往外偏（多剪一点，
 * 切进音节的起音或尾音里，听起来像咬字被吃掉）。
 *
 * 时间线没有亚帧精度，误差消不掉，能选的只有**误差的方向**。所以对「要剪掉的范围」
 * 一律内缩取整：起点 `ceil`、终点 `floor`。代价是最多少剪一帧（残留 33ms 静音，
 * 听不出来），换来的是永远不会多剪一帧切到字。
 */

export type MsRange = { startMs: number; endMs: number }

export type FrameRange = { inFrame: number; outFrame: number }

/** 最近帧。只用于「这个时间点大概在第几帧」这类展示场景，不要用来算切点 */
export function msToFrame(ms: number, fps: number): number {
  return Math.max(0, Math.round((ms / 1000) * fps))
}

/**
 * 切除范围的**起点**取整：往后（`ceil`）。
 * 往后一帧 = 少剪开头一帧 = 上一句的尾音多留一帧。宁可这样，也不要切进尾音。
 */
export function cutStartFrame(ms: number, fps: number): number {
  return Math.max(0, Math.ceil((ms / 1000) * fps - 1e-7))
}

/**
 * 切除范围的**终点**取整：往前（`floor`）。
 * 往前一帧 = 少剪结尾一帧 = 下一句的起音多留一帧。
 */
export function cutEndFrame(ms: number, fps: number): number {
  return Math.max(0, Math.floor((ms / 1000) * fps + 1e-7))
}

export function mergeRanges(ranges: MsRange[], bridgeMs = 20): MsRange[] {
  const sorted = ranges
    .map((item) => ({
      startMs: Math.min(item.startMs, item.endMs),
      endMs: Math.max(item.startMs, item.endMs)
    }))
    .filter((item) => item.endMs - item.startMs >= 40)
    .sort((a, b) => a.startMs - b.startMs)
  const merged: MsRange[] = []
  for (const item of sorted) {
    const last = merged.at(-1)
    if (!last || item.startMs > last.endMs + bridgeMs) {
      merged.push({ ...item })
    } else {
      last.endMs = Math.max(last.endMs, item.endMs)
    }
  }
  return merged
}

/**
 * 保留段短于这么多帧就不单独成段。
 *
 * 和 `cutDoctrine.ts` 的 `minClipFrames` 是同一个默认值，但这里必须有自己的兜底：
 * `keepRangesFromRemoves` 也会被「用户手动传进来的范围」调用（`apply_cut_ranges`），
 * 那条路没有经过 doctrine，一样不能产出 1 帧碎片。
 */
const DEFAULT_MIN_CLIP_FRAMES = 5

export type KeepRangeOptions = {
  bridgeMs?: number
  /** 保留段的最短帧数。短于它的段会被**丢弃这一刀**（与相邻段合并）而不是留成碎片 */
  minClipFrames?: number
}

/**
 * 按「要删掉的范围」把 `[inFrame, outFrame)` 切成若干要保留的区间。
 *
 * ## 碎片是怎么合并的
 *
 * 遇到一个短于 `minClipFrames` 的保留段时，**放弃它前面那一刀**：把这个短段
 * 和前一个保留段接起来（中间那段静默就留在成品里）。
 *
 * 为什么是「放弃一刀」而不是「丢掉这个段」：丢掉的话那部分**语音内容**就没了 ——
 * 「对。」「是的。」这种单字短句正好落在这个长度区间里。宁可多留一个气口，
 * 不能把话吃掉。旧代码的 `if (cutIn - cursor >= 1)` 允许 1 帧的保留段，
 * 33ms 的碎片在导出时就是一声咔嗒。
 */
export function keepRangesFromRemoves(
  inFrame: number,
  outFrame: number,
  removes: MsRange[],
  fps: number,
  options: KeepRangeOptions = {}
): FrameRange[] {
  const minClip = Math.max(1, Math.round(options.minClipFrames ?? DEFAULT_MIN_CLIP_FRAMES))
  const clipStartMs = (inFrame / fps) * 1000
  const clipEndMs = (outFrame / fps) * 1000
  const cuts = mergeRanges(removes,options.bridgeMs)
    .map((item) => ({
      startMs: Math.max(clipStartMs, item.startMs),
      endMs: Math.min(clipEndMs, item.endMs)
    }))
    .filter((item) => item.endMs > item.startMs + 20)

  const keeps: FrameRange[] = []
  let cursor = inFrame
  for (const cut of cuts) {
    // 内缩取整：起点往后、终点往前，保证永远不多剪（见文件头的说明）
    const cutIn = Math.max(inFrame, Math.min(outFrame, cutStartFrame(cut.startMs, fps)))
    const cutOut = Math.max(inFrame, Math.min(outFrame, cutEndFrame(cut.endMs, fps)))
    // 内缩之后这一刀可能已经不剩任何整帧了 —— 那就不剪，比剪掉半帧再凑整强
    if (cutOut <= cutIn) continue
    const keepFrames = cutIn - cursor
    if (keepFrames <= 0) {
      // 这一刀紧接着上一刀（中间没有保留内容），直接并进去
      cursor = Math.max(cursor, cutOut)
      continue
    }
    if (keepFrames < minClip) {
      /**
       * 保留段太短：放弃**这一刀**，让这个短段并进后面去。
       *
       * 关键是 `continue` 时**不推进 cursor** —— cursor 停在原处，于是下一个
       * 保留段的起点还是它，这个短段、以及本来要剪掉的那段静默，都被包进了
       * 下一个保留段里。内容一点没丢，只是多留了一个气口。
       *
       * 为什么不是「丢掉这个短段」：丢掉的话那部分**语音**就没了。
       * 「对。」「是的。」这种单字短句正好落在这个长度区间上。
       */
      continue
    }
    keeps.push({ inFrame: cursor, outFrame: cutIn })
    cursor = Math.max(cursor, cutOut)
  }

  // 尾段：短于 minClip 就并进上一段，而不是留成碎片
  const tailFrames = outFrame - cursor
  if (tailFrames >= minClip) {
    keeps.push({ inFrame: cursor, outFrame })
  } else if (tailFrames > 0) {
    const last = keeps.at(-1)
    if (last) last.outFrame = outFrame
    else keeps.push({ inFrame: cursor, outFrame })
  }
  return keeps
}
