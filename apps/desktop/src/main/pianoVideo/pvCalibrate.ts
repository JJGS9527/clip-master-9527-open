/**
 * 视频扒谱的自动标定：判定线、琴键车道、音符块宽度。
 *
 * 1. 均匀抽 31 帧，下半部分逐像素取中位数 —— 手、击键发光、下落的音符都是一闪而过的，中位数把它们抹掉，剩一张干净键盘
 * 2. 判定线 = 从画面 1/4 往下第一处行亮度明显跳升（暗的下落区 → 亮的键盘顶）
 * 3. 在多个高度找黑键。按整个键盘的二、三分组和间距选带，排除两侧画框、反光和手指造成的缺口。
 * 4. 白键 = 用黑键位置回归出的均匀网格（黑键都落在两个白键交界附近）
 * 5. 再用抽到的帧里孤立的音符块校正：白键网格整体平移、每个黑键中心、两种块的半宽
 *    —— 下落音符是渲染器画的，键盘是实拍的，两者差一两个像素很常见
 *
 * 只用 Node 内置模块（跑在 worker 线程里）。
 */
import type { PianoVideoCalibration, PianoVideoLane } from '../../shared/pianoVideo'
import { PIANO_VIDEO_CALIBRATION_VERSION } from '../../shared/pianoVideo'
import { grabFrame } from './pvMedia'
import { BLACK_SEMITONES, PvCancelled, isBlack, runsOf, whiteIndex } from './pvShared'
import { inspectAppearance, type CapturedRows } from './pvAppearance'
import { estimateScrollPerFrame } from './pvScan'
import { fitWithGaps } from './pvKeyFit'

export type PvProbe = {
  width: number
  height: number
  fps: number
  duration: number
  frameCount: number
  hasAudio: boolean
}

export type CalibrateHooks = {
  isCancelled: () => boolean
  onProgress: (done: number, total: number, message: string) => void
  log: (message: string, data?: Record<string, unknown>) => void
}

/** 标定用的抽帧数（奇数，中位数取正中那个） */
const SAMPLE_FRAMES = 31
/** 同时开几个 ffmpeg 取帧 */
const GRAB_CONCURRENCY = 4
/** 默认的音符像素判据 */
export const DEFAULT_BRIGHTNESS = 160
export const DEFAULT_SATURATION = 35

class CalibrateError extends Error { }

function median(values: number[]): number {
  if (!values.length) return Number.NaN
  const s = values.slice().sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** 黑键中心可以比白键分界偏 1/5 键。沿整排拟合，避免一根假黑键把后半排音名全部挤偏。 */
function fitBlackKeys(runs: Array<[number, number]>): { centers: number[]; phase: number; score: number; error: number } | null {
  const centers = runs.map(([a, b]) => (a + b - 1) / 2)
  const count = centers.length
  if (count < 5 || count > 36) return null
  let best = null
  for (let phase = 0; phase < 5; phase += 1) {
    const pos = centers.map((_, i) => {
      const key = phase + i
      return 7 * Math.floor(key / 5) + whiteIndex(BLACK_SEMITONES[key % 5] + 1)
    })
    // 同一黑键在上下八度之间的距离，基本不受黑键偏心的影响。
    const step = count > 5
      ? median(centers.slice(5).map((x, i) => (x - centers[i]) / 7))
      : (centers[count - 1] - centers[0]) / (pos[count - 1] - pos[0])
    if (step <= 4) continue
    const x0 = median(centers.map((x, i) => x - step * pos[i]))
    let error = 0
    let score = 0
    for (let i = 0; i < count; i += 1) {
      const residual = Math.abs((centers[i] - x0) / step - pos[i])
      const width = (runs[i][1] - runs[i][0]) / step
      score += 1 - Math.min(3, 2.5 * residual ** 2)
      if (width < 0.32 || width > 0.95) score -= 1
      error = Math.max(error, residual)
    }
    if (!best || score > best.score) best = { centers, phase, score, error }
  }
  return best
}

export async function calibrateVideo(ffmpeg: string, file: string, probe: PvProbe, hooks: CalibrateHooks): Promise<PianoVideoCalibration> {
  const W = probe.width
  const H = probe.height
  if (W < 160 || H < 120) throw new CalibrateError(`画面太小（${W}×${H}），认不出键盘`)
  const duration = probe.duration > 0 ? probe.duration : 1
  const n = duration < 3 ? 5 : SAMPLE_FRAMES
  const times = Array.from({ length: n }, (_, i) => duration * (0.05 + (0.9 * i) / Math.max(1, n - 1)))
  // 中位数只算判定线可能在的下半部分（画面 1/5 往下）
  const top = Math.floor(H * 0.2)
  const rowsKept = H - top
  const grays: Uint8Array[] = new Array(n)
  const runRows: CapturedRows = []
  for (let y = Math.round(H * 0.01); y < Math.round(H * 0.9); y += Math.max(8, Math.round(H / 54))) {
    runRows.push({ y, samples: new Array(n) })
  }

  let done = 0
  const handle = (i: number, rgb: Uint8Array): void => {
    const gray = new Uint8Array(rowsKept * W)
    for (let y = top, o = 0; y < H; y += 1) {
      let p = y * W * 3
      for (let x = 0; x < W; x += 1, p += 3, o += 1) gray[o] = (rgb[p] * 299 + rgb[p + 1] * 587 + rgb[p + 2] * 114) / 1000
    }
    grays[i] = gray
    // 单独复制这些行，不能用 Buffer.slice() 把整帧引用到标定结束。
    for (const { y, samples } of runRows) samples[i] = new Uint8Array(rgb.subarray(y * W * 3, (y + 1) * W * 3))
  }

  let cursor = 0
  const worker = async (): Promise<void> => {
    for (; ;) {
      if (hooks.isCancelled()) throw new PvCancelled()
      const i = cursor
      cursor += 1
      if (i >= n) return
      const rgb = await grabFrame(ffmpeg, file, times[i], W, H)
      handle(i, rgb)
      done += 1
      hooks.onProgress(done, n + 1, `抽帧看键盘 ${done}/${n}`)
    }
  }
  await Promise.all(Array.from({ length: Math.min(GRAB_CONCURRENCY, n) }, () => worker()))
  if (hooks.isCancelled()) throw new PvCancelled()
  hooks.onProgress(n, n + 1, '找判定线和琴键')

  // ── 干净键盘：逐像素中位数 ──
  const med = new Uint8Array(rowsKept * W)
  const buf = new Uint8Array(n)
  for (let p = 0; p < med.length; p += 1) {
    if ((p & 65535) === 0 && hooks.isCancelled()) throw new PvCancelled()
    // 插入排序：n 只有 31，比通用排序快得多
    for (let i = 0; i < n; i += 1) {
      const v = grays[i][p]
      let j = i - 1
      while (j >= 0 && buf[j] > v) {
        buf[j + 1] = buf[j]
        j -= 1
      }
      buf[j + 1] = v
    }
    med[p] = buf[n >> 1]
  }
  const rowMean = new Float64Array(H)
  for (let y = top; y < H; y += 1) {
    let s = 0
    const o = (y - top) * W
    for (let x = 0; x < W; x += 1) s += med[o + x]
    rowMean[y] = s / W
  }

  // ── 判定线 ──
  const y0 = Math.max(top + 3, Math.floor(H * 0.25))
  const y1 = Math.floor(H * 0.9)
  let maxJump = 0
  for (let y = y0; y < y1; y += 1) maxJump = Math.max(maxJump, rowMean[y] - rowMean[y - 3])
  const need = Math.max(12, maxJump * 0.35)
  let hitY = -1
  for (let y = y0; y < y1; y += 1) {
    if (rowMean[y] - rowMean[y - 3] >= need) {
      hitY = y - 1
      break
    }
  }
  // ── 黑键带 ──
  const minRun = Math.max(3, Math.round(W * 0.006))
  const maxRun = Math.max(minRun + 4, Math.round(W * 0.03))
  const rowAt = (y: number): Uint8Array => med.subarray((y - top) * W, (y - top + 1) * W)
  const darkThreshold = (row: Uint8Array): number => {
    const hist = new Uint32Array(256)
    for (const v of row) hist[v] += 1
    let acc = 0
    let p90 = 255
    for (let v = 0; v < 256; v += 1) {
      acc += hist[v]
      if (acc >= row.length * 0.9) {
        p90 = v
        break
      }
    }
    return Math.max(18, Math.min(70, p90 * 0.45))
  }
  const darkRuns = (row: Uint8Array): Array<[number, number]> => {
    const thr = darkThreshold(row)
    const dark = new Uint8Array(row.length)
    for (let x = 0; x < row.length; x += 1) dark[x] = row[x] < thr ? 1 : 0
    return runsOf(dark).filter(([a, b]) => a > 0 && b < W && b - a >= minRun && b - a <= maxRun)
  }
  const bandH = Math.max(3, Math.round(H * 0.012))
  const band = new Uint8Array(W)
  const acc = new Float64Array(W)
  type Layout = ReturnType<typeof fitBlackKeys> | ReturnType<typeof fitWithGaps>
  let layout: Layout = null
  let keyRow = 0
  let maxCount = 0
  // 横幅、分隔线也会形成亮度突变。整段寻找黑键分组，再从键盘向上找触键线。
  for (let start = y0; start + bandH <= H; start += Math.ceil(bandH / 2)) {
    acc.fill(0)
    for (let y = start; y < start + bandH; y += 1) {
      const row = rowAt(y)
      for (let x = 0; x < W; x += 1) acc[x] += row[x]
    }
    for (let x = 0; x < W; x += 1) band[x] = Math.round(acc[x] / bandH)
    const runs = darkRuns(band)
    maxCount = Math.max(maxCount, runs.length)
    let candidate: Layout = fitBlackKeys(runs)
    if ((!candidate || candidate.error > 0.38 || candidate.score < runs.length * 0.85) && runs.length + 1 >= (layout?.score ?? 0)) {
      const repaired = fitWithGaps(runs)
      if (repaired && (!candidate || repaired.score > candidate.score || candidate.error > 0.45)) candidate = repaired
    }
    if (candidate && candidate.score >= candidate.centers.length * 0.62 && (!layout || candidate.score > layout.score)) {
      layout = candidate
      keyRow = start + (bandH >> 1)
    }
  }
  if (!layout || layout.score < layout.centers.length * 0.62) {
    throw new CalibrateError(`键盘上最多找到 ${maxCount} 个暗键，间距不符合钢琴的黑键分组。请检查键盘是否被遮住或切换了镜头`)
  }
  const { centers, phase: idx0 } = layout
  const contrastAt = (y: number): number => {
    const row = rowAt(y)
    let contrast = 0
    for (let i = 1; i < centers.length; i++) {
      const left = Math.round(centers[i - 1])
      const right = Math.round(centers[i])
      if (row[(left + right) >> 1] > 0.5 * (row[left] + row[right]) + 15) contrast++
    }
    return contrast / (centers.length - 1)
  }
  // 横带是多行平均。首个满分横带可能跨过触键线，正中那一行其实还没有琴键。
  // 逐帧检测只读一行，在边界处改选键内对比清楚、上下两行也稳定的位置。
  if (keyRow <= hitY + bandH / 2 || contrastAt(keyRow) < 0.35) {
    const target = keyRow + bandH
    let best = 0
    for (let y = Math.max(y0 + 1, keyRow - (bandH >> 1)); y <= Math.min(H - 2, target + bandH); y++) {
      const contrast = Math.min(contrastAt(y - 1), contrastAt(y), contrastAt(y + 1))
      if (contrast < 0.35) continue
      const score = contrast - Math.abs(y - target) / (bandH * 20)
      if (score > best) { best = score; keyRow = y }
    }
  }
  // 从已核实的黑键带向上回溯。允许两行压缩毛刺。若亮度跳变就在键盘边缘，仍用原有的精确位置。
  let upper = keyRow
  for (let y = keyRow; y >= y0 && upper - y <= 3; y--) {
    if (contrastAt(y) >= 0.35) upper = y
  }
  const edgeGap = Math.max(4, Math.round(H * 0.045))
  if (hitY < 0 || hitY < upper - edgeGap || hitY > upper + edgeGap || hitY >= keyRow) {
    hitY = upper - 1
    for (let y = Math.max(y0, upper - edgeGap); y <= upper; y++) {
      if (rowMean[y] - rowMean[y - 3] >= need) { hitY = y - 1; break }
    }
  }
  const anchor = (5 - idx0) % 5
  // 先按「第 0 个黑键所在八度 = 0」排出相对键号，再整体平移
  const rel: number[] = []
  {
    let idx = idx0
    let base = 0
    for (let i = 0; i < centers.length; i += 1) {
      rel.push(base + BLACK_SEMITONES[idx])
      idx += 1
      if (idx === 5) {
        idx = 0
        base += 12
      }
    }
  }
  const warnings: string[] = []
  if ('missing' in layout && (layout.missing || layout.extras)) {
    warnings.push(`按黑键间距补齐 ${layout.missing} 个被挡键位，排除 ${layout.extras} 条干扰，请在预览核对`)
  }
  if (layout.error > 0.45) warnings.push('部分黑键偏离规律位置，请在预览里核对键盘上方的竖线')
  let offset: number
  if (centers.length === 36 && idx0 === 4) {
    // 88 键：第一个黑键是 A#0（22）
    offset = 22 - rel[0]
  } else {
    // 键盘没露全：最靠近画面中心的那个 C# 当 C#4（61）
    let best = -1
    for (let i = anchor % 5; i < centers.length; i += 5) {
      if (best < 0 || Math.abs(centers[i] - W / 2) < Math.abs(centers[best] - W / 2)) best = i
    }
    offset = 61 - rel[best]
    warnings.push(`认出 ${centers.length} 个黑键，不是完整的 88 键，八度先按「画面中间那组是 C4」猜；识别时会用音轨核对，也可以手动移八度`)
  }
  const blackMidis = rel.map((r) => r + offset)

  // ── 白键均匀网格：黑键中心 ≈ 交界 x0 + w·m（m = 右邻白键的序号） ──
  let sx = 0
  let sy = 0
  let sxx = 0
  let sxy = 0
  for (let i = 0; i < centers.length; i += 1) {
    const m = whiteIndex(blackMidis[i] + 1)
    sx += m
    sy += centers[i]
    sxx += m * m
    sxy += m * centers[i]
  }
  const cnt = centers.length
  const ww = (cnt * sxy - sx * sy) / (cnt * sxx - sx * sx)
  let x0 = (sy - ww * sx) / cnt
  if (!Number.isFinite(ww) || ww <= 4) throw new CalibrateError('白键宽度算不出来')

  // ── 用孤立的音符块校正 ──
  const scanTop = Math.max(0, Math.round(H * 0.008))
  const scanBottom = Math.max(scanTop + 20, hitY - Math.round(H * 0.065))
  const visible: number[] = []
  for (let i = 0; i < n; i++) {
    const gray = grays[i]
    const base = (keyRow - top) * W
    let matches = 0
    for (let j = 1; j < centers.length; j++) {
      const a = Math.round(centers[j - 1])
      const b = Math.round(centers[j])
      if (gray[base + ((a + b) >> 1)] > (gray[base + a] + gray[base + b]) / 2 + 12) matches++
    }
    if (matches >= (centers.length - 1) * 0.32) visible.push(i)
  }
  grays.length = 0
  const { rowRuns, brightness, saturation, fixedColors } = inspectAppearance(
    runRows, W, visible, scanTop, scanBottom, hitY, ww, x0, centers, DEFAULT_BRIGHTNESS, DEFAULT_SATURATION
  )
  if (brightness !== DEFAULT_BRIGHTNESS || saturation !== DEFAULT_SATURATION) {
    warnings.push(`按音块颜色自动调整亮度阈值为 ${brightness}，饱和度阈值为 ${saturation}%`)
  }
  const whiteRes: number[] = []
  const whiteW: number[] = []
  const blackW: number[] = []
  const blackObs = new Map<number, number[]>()
  for (const runs of rowRuns) {
    for (const [y, a, b] of runs) {
      if (y < scanTop || y >= scanBottom) continue
      const wid = b - a
      const c = (a + b - 1) / 2
      const k = Math.round((c - x0) / ww - 0.5)
      const whiteOffset = c - (x0 + ww * (k + 0.5))
      // 有的卷帘白键音块留了较宽的缝，宽度和黑键接近。用它对齐的键心辅助判定。
      if (wid <= 1.25 * ww && (wid >= 0.9 * ww || (wid >= 0.55 * ww && Math.abs(whiteOffset) < 0.2 * ww))) {
        whiteRes.push(whiteOffset)
        whiteW.push(wid)
      } else if (wid >= 0.44 * ww && wid <= 0.88 * ww) {
        let near = -1
        for (let i = 0; i < centers.length; i += 1) if (near < 0 || Math.abs(centers[i] - c) < Math.abs(centers[near] - c)) near = i
        if (near >= 0 && Math.abs(centers[near] - c) < 0.3 * ww) {
          blackW.push(wid)
          const list = blackObs.get(near) ?? []
          list.push(c)
          blackObs.set(near, list)
        }
      }
    }
  }
  const shift = whiteRes.length >= 20 ? median(whiteRes) : 0
  x0 += shift
  let blackFixed = 0
  for (const [i, obs] of blackObs) {
    if (obs.length >= 5) {
      centers[i] = median(obs)
      blackFixed += 1
    }
  }
  const whiteHalf = whiteW.length >= 20 ? median(whiteW) / 2 : 0.56 * ww
  const blackHalf = blackW.length >= 20 ? median(blackW) / 2 : 0.39 * ww
  if (whiteRes.length < 20) warnings.push('抽到的帧里孤立音符块太少，车道没有用音符校正（可能和实际差一两个像素）')

  // ── 车道 ──
  const lanes: PianoVideoLane[] = []
  const blackCenter = new Map<number, number>()
  blackMidis.forEach((m, i) => blackCenter.set(m, centers[i]))
  // 边上只露出一半的白键也要（88 键视频的 A0 / C8 常常被画面边缘切掉一截），采样区会被裁到画面里
  const lowWhite = Math.ceil((-0.45 * ww - x0) / ww - 0.5)
  const highWhite = Math.floor((W - 1 + 0.45 * ww - x0) / ww - 0.5)
  for (let midi = 0; midi <= 127; midi += 1) {
    if (isBlack(midi)) {
      const c = blackCenter.get(midi)
      if (c !== undefined) lanes.push({ midi, black: true, cx: c })
      continue
    }
    const k = whiteIndex(midi)
    if (k < lowWhite || k > highWhite) continue
    lanes.push({ midi, black: false, cx: x0 + ww * (k + 0.5) })
  }

  // 优先选择多个车道里有清晰音头、音尾的画面。仅按亮色像素数选会挑到片尾背景、
  // 击键光带或长和弦中部，这些画面量不出落速。
  const scores = rowRuns.map(runs => {
    const counts = new Map<number, number>()
    const last = new Map<number, number>()
    let score = 0
    for (const [y, a, b] of runs) {
      if (y < scanTop || y >= scanBottom || b - a < 0.4 * ww || b - a > 1.35 * ww) continue
      const center = (a + b - 1) / 2
      const lane = lanes.find(l => Math.abs(l.cx - center) < 0.2 * ww && Math.abs(b - a - 2 * (l.black ? blackHalf : whiteHalf)) < 0.28 * ww)
      if (!lane) continue
      const prev = last.get(lane.midi)
      const count = counts.get(lane.midi) ?? 0
      if (prev === undefined || y - prev > Math.max(8, Math.round(H / 54))) score += 3
      if (count < 5) score += 1
      counts.set(lane.midi, count + 1)
      last.set(lane.midi, y)
    }
    return score
  })
  let bestFrame = 0
  for (let i = 1; i < n; i += 1) if (scores[i] > scores[bestFrame]) bestFrame = i

  const calibration: PianoVideoCalibration = {
    calibrationVersion: PIANO_VIDEO_CALIBRATION_VERSION,
    width: W,
    height: H,
    fps: probe.fps,
    duration: probe.duration,
    frameCount: probe.frameCount,
    hasAudio: probe.hasAudio,
    hitY,
    keyRow,
    scanTop,
    scanBottom,
    whiteWidth: ww,
    whiteHalf,
    blackHalf,
    blackKeys: centers.length,
    octaveShift: 0,
    brightness,
    saturation,
    fixedColors,
    lanes,
    previewSec: times[bestFrame] ?? 0,
    scrollPerFrame: 0,
    warnings
  }

  // 每帧滚动多少：从音符最多的那一刻起连取几帧量一下
  const fps = probe.fps > 0 ? probe.fps : 25
  const seq: Uint8Array[] = []
  for (let i = 0; i < 6; i += 1) {
    if (hooks.isCancelled()) throw new PvCancelled()
    try {
      seq.push(await grabFrame(ffmpeg, file, calibration.previewSec + (i + 0.25) / fps, W, H))
    } catch (error) {
      hooks.log('连续取帧失败，滚动速度留到扫描时再量', { detail: error instanceof Error ? error.message : String(error) })
      break
    }
  }
  calibration.scrollPerFrame = Math.round(estimateScrollPerFrame(seq, calibration) * 100) / 100
  if (!calibration.scrollPerFrame) warnings.push('没量出音符的下落速度（预览那一刻音符太少？），扫描时会边扫边量')

  hooks.log('标定完成', {
    判定线: hitY,
    黑键: centers.length,
    白键宽: Math.round(ww * 100) / 100,
    网格平移: Math.round(shift * 100) / 100,
    黑键实测校正: blackFixed,
    白块半宽: Math.round(whiteHalf * 10) / 10,
    黑块半宽: Math.round(blackHalf * 10) / 10,
    车道: lanes.length,
    音域: lanes.length ? `${lanes[0].midi}..${lanes[lanes.length - 1].midi}` : '-',
    每帧滚动: calibration.scrollPerFrame
  })
  hooks.onProgress(n + 1, n + 1, '标定完成')
  return calibration
}

export function isCalibrateError(error: unknown): error is Error {
  return error instanceof CalibrateError
}
