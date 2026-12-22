import type { PianoVideoMaskBand } from '../../shared/pianoVideo'
import { noteMask, runsOf } from './pvShared'

export type RowRun = [number, number, number]
export type CapturedRows = { y: number; samples: Uint8Array[] }[]

/** 比较同一个画面坐标在多帧中的颜色。只屏蔽长期不动且颜色相同的像素，
 * 悬浮标志前面经过的其他颜色音符仍能参与投票。只在抽样行上统计，不保留整帧。 */
function fixedColorBands(rows: CapturedRows, width: number, visible: number[], top: number, hit: number): PianoVideoMaskBand[] {
  if (visible.length < 8 || rows.length < 2) return []
  const half = (rows[1].y - rows[0].y) / 2
  const bands: PianoVideoMaskBand[] = []
  for (const { y, samples } of rows) {
    if (y + half < top || y >= hit) continue
    let begin = -1
    let cr = 0, cg = 0, cb = 0
    const close = (x: number): void => {
      if (begin >= 0 && x - begin >= 3) {
        // 标志边界位于两条抽样行之间，向相邻行延伸到一个采样间距，仍要求颜色相符。
        bands.push([Math.max(0, y - 2 * half + 1), Math.min(hit, y + 2 * half), begin, x, cr, cg, cb])
      }
      begin = -1
    }
    for (let x = 0; x < width; x++) {
      const p = x * 3
      let r = 0, g = 0, b = 0, n = 0
      let misses = 0
      const allowed = Math.floor(visible.length * 0.08)
      for (const i of visible) {
        const s = samples[i]
        const a = s[p], d = s[p + 1], e = s[p + 2]
        if (Math.max(a, d, e) < 76 || (n && Math.max(Math.abs(a - r / n), Math.abs(d - g / n), Math.abs(e - b / n)) > 35)) {
          if (++misses > allowed) break
        } else {
          r += a
          g += d
          b += e
          n++
        }
      }
      if (misses > allowed || n < 1) { close(x); continue }
      r = Math.round(r / n)
      g = Math.round(g / n)
      b = Math.round(b / n)
      if (begin >= 0 && Math.max(Math.abs(cr - r), Math.abs(cg - g), Math.abs(cb - b)) > 17) close(x)
      if (begin < 0) { begin = x; cr = r; cg = g; cb = b }
    }
    close(width)
    // 避免给静态彩色照片或复杂底纹保存庞大的掩码。
    if (bands.length > 768) return []
  }
  return bands
}

export function maskFixedColors(rgb: Uint8Array, W: number, top: number, height: number, bands?: PianoVideoMaskBand[], scale = 1): void {
  if (!bands) return
  for (const [y0, y1, a, b, r, g, blue] of bands) {
    if (y0 >= top + height || y1 <= top) continue
    const left = Math.max(0, Math.round(a * scale))
    const right = Math.min(W, Math.round(b * scale))
    for (let y = Math.max(top, y0); y < Math.min(top + height, y1); y++) {
      for (let x = left, p = ((y - top) * W + x) * 3; x < right; x++, p += 3) {
        if (Math.abs(rgb[p] - r) <= 36 && Math.abs(rgb[p + 1] - g) <= 36 && Math.abs(rgb[p + 2] - blue) <= 36) {
          rgb[p] = rgb[p + 1] = rgb[p + 2] = 0
        }
      }
    }
  }
}

/** 先尝试原阈值。只有更宽松的阈值能找到多帧、多个位置吻合琴键的音块时才降低。 */
export function inspectAppearance(
  rows: CapturedRows, width: number, visible: number[], top: number, bottom: number, hit: number,
  whiteWidth: number, origin: number, blackCenters: number[], defaultBrightness: number, defaultSaturation: number
) {
  const fixedColors = fixedColorBands(rows, width, visible, top, hit)
  const mask = new Uint8Array(width)
  const visibleSet = new Set(visible)
  if (fixedColors.length) {
    for (const { y, samples } of rows) {
      for (const rgb of samples) maskFixedColors(rgb, width, y, 1, fixedColors)
    }
  }
  const inspect = (brightness: number, saturation: number) => {
    const rowRuns: RowRun[][] = rows[0].samples.map(() => [])
    const frames = new Set<number>()
    const columns = new Set<number>()
    let valid = 0
    let other = 0
    for (const { y, samples } of rows) {
      if (y < top || y >= bottom) continue
      for (let i = 0; i < samples.length; i++) {
        if (visible.length >= 3 && !visibleSet.has(i)) continue
        noteMask(samples[i], 0, width, brightness, saturation, mask)
        for (const [a, b] of runsOf(mask)) {
          const size = (b - a) / whiteWidth
          if (size < 0.38) continue
          if (size > 1.35) { other++; continue }
          rowRuns[i].push([y, a, b])
          const c = (a + b - 1) / 2
          const w = (c - origin) / whiteWidth - 0.5
          if ((size >= 0.55 && Math.abs(w - Math.round(w)) <= 0.19) ||
            (size <= 0.91 && blackCenters.some(x => Math.abs(c - x) < 0.18 * whiteWidth))) {
            valid++
            frames.add(i)
            columns.add(Math.round(w * 2))
          } else other++
        }
      }
    }
    return { brightness, saturation, rowRuns, valid, other, frames: frames.size, columns: columns.size }
  }
  let chosen = inspect(defaultBrightness, defaultSaturation)
  const need = Math.max(30, visible.length * 3)
  if (chosen.valid < need || chosen.frames < visible.length * 0.22) {
    for (const [b, s] of [[112, defaultSaturation], [80, defaultSaturation], [120, 12], [164, 0]]) {
      const row = inspect(b, s)
      if (row.valid >= Math.max(20, chosen.valid * 2.5) && row.valid > row.other * 1.4 &&
        row.frames >= 3 && row.columns >= 2) chosen = row
    }
  }
  return { ...chosen, fixedColors: fixedColors.length ? fixedColors : undefined }
}
