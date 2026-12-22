/**
 * 检测已经压在画面里的固定「抖音」角标。先看跨帧都在的亮边，再核对开头
 * 的图标和两个字。普通固定标题、底部字幕、画面中间的动画都不视为角标。
 */
export type CornerBounds = { x: number; y: number; width: number; height: number }
export type CornerPatch = CornerBounds & { mask: Buffer; template: Buffer }
export type CornerMatch = CornerBounds & { makePatch: () => CornerPatch }

// 图标和「抖音」二字的 24×8 亮度特征，0–9。只用来识别。
const signature = [
  '000781000130013000320000', '002755000170637045686524',
  '025605871685367006307202', '384634980173737156766544',
  '724649980481347017446502', '818549981575568518556605',
  '551189980170027018224603', '057888850530015016344400'
].join('').split('').map(Number)
const mean = signature.reduce((sum, x) => sum + x, 0) / signature.length
const pattern = signature.map((v) => v - mean)
const power = pattern.reduce((sum, x) => sum + x * x, 0)

// 归一化相关系数。允许分辨率、亮度和边缘抗锯齿不同。
function similarity(frame: Uint8Array, stride: number, left: number, top: number, h: number): number {
  if (left < 0 || top < 0 || left + 3 * h > stride || (top + h) * stride > frame.length) return 0
  let sum = 0, squares = 0, cross = 0
  for (let row = 0; row < 8; row++) {
    const y0 = top + Math.round(row * h / 8), y1 = top + Math.round((row + 1) * h / 8)
    for (let col = 0; col < 24; col++) {
      const x0 = left + Math.round(col * h / 8), x1 = left + Math.round((col + 1) * h / 8)
      let v = 0
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) v += frame[y * stride + x]
      v /= (y1 - y0) * (x1 - x0)
      sum += v
      squares += v * v
      cross += v * pattern[row * 24 + col]
    }
  }
  return cross / Math.sqrt(power * Math.max(1, squares - sum * sum / pattern.length))
}

function spans(counts: Uint16Array, min: number, gap: number): Array<[number, number]> {
  const spans: Array<[number, number]> = []
  for (let i = 0; i < counts.length; i++) {
    if (counts[i] < min) continue
    const last = spans.at(-1)
    if (last && i - last[1] <= gap) last[1] = i + 1
    else spans.push([i, i + 1])
  }
  return spans
}

export function detectDouyinMark(frames: Uint8Array[], w: number, h: number): CornerMatch | null {
  if (frames.length < 5 || w < 240 || h < 16 || frames.some((frame) => frame.length !== w * h)) return null
  // 取较暗分位，排掉短暂飘过角标的粒子和文字。像素值取自视频本身。
  const base = new Uint8Array(w * h)
  const values = new Uint8Array(frames.length)
  const rank = Math.floor(frames.length / 4)
  for (let i = 0; i < base.length; i++) {
    for (let k = 0; k < frames.length; k++) values[k] = frames[k][i]
    base[i] = values.sort()[rank]
  }
  const d = Math.max(2, Math.round(w / 280))
  const edge = (i: number) => base[i] - Math.min(base[i - d], base[i + d]) > 30
  const rows = new Uint16Array(h)
  for (let y = 0; y < h; y++) for (let x = d; x < w - d; x++) if (edge(y * w + x)) rows[y]++

  for (const [top, bottom] of spans(rows, w * 0.015, 1)) {
    const height = bottom - top
    if (height < 12 || height > w * 0.09) continue
    const columns = new Uint16Array(w)
    for (let y = top; y < bottom; y++) for (let x = d; x < w - d; x++) if (edge(y * w + x)) columns[x]++
    for (const [left, right] of spans(columns, 2, height * 0.55)) {
      if (right - left < height * 3 || (left > w * 0.2 && right < w * 0.8)) continue
      let best = { score: 0, x: 0, y: 0, size: 0 }
      for (let size = Math.max(12, Math.floor(height * 0.78)); size <= height * 1.18; size++) {
        for (let y = top - d; y <= top + d; y++) for (let x = left - d; x <= left + d; x++) {
          const score = similarity(base, w, x, y, size)
          if (score > best.score) best = { score, x, y, size }
        }
      }
      if (best.score < 0.76) continue
      const hits = frames.filter((frame) => similarity(frame, w, best.x, best.y, best.size) >= 0.6)
      if (hits.length < frames.length * 0.75) continue

      const bounds = { x: left, y: top, width: right - left, height }
      return { ...bounds, makePatch: () => makePatch(base, w, h, bounds, best.size, d) }
    }
  }
  return null
}

// 只有用户手动选择修复才生成蒙版。留出周边采样区，按笔画扩展抗锯齿边缘。
function makePatch(base: Uint8Array, w: number, h: number, bounds: CornerBounds, size: number, d: number): CornerPatch {
  const pad = Math.max(8, Math.ceil(bounds.height * 0.35))
  const { x: left, y: top } = bounds
  const right = left + bounds.width, bottom = top + bounds.height
  const x = Math.max(0, left - pad) & ~1
  const y = Math.max(0, top - pad) & ~1
  const width = (Math.min(w, right + pad) - x) & ~1
  const height = (Math.min(h, bottom + pad) - y) & ~1
  const mask = Buffer.alloc(width * height)
  const template = Buffer.alloc(mask.length)
  for (let row = 0; row < height; row++) {
    const start = (y + row) * w + x
    template.set(base.subarray(start, start + width), row * width)
  }
  const radius = Math.max(2, Math.round(size / 14))
  const floor = Math.min(...template.subarray(0, width))
  for (let j = top - d; j < bottom + d; j++) for (let i = left - d; i < right + d; i++) {
    if (j < 0 || i < 0 || i >= w || j >= h || base[j * w + i] < floor + 12) continue
    const start = Math.max(4, i - x - radius), end = Math.min(width - 4, i - x + radius + 1)
    if (start >= end) continue
    for (let v = Math.max(4, j - y - radius); v <= Math.min(height - 5, j - y + radius); v++) {
      mask.fill(255, v * width + start, v * width + end)
    }
  }
  if (!mask.includes(255)) throw new Error('无法确定角标笔画，未执行修复')
  return { x, y, width, height, mask, template }
}
