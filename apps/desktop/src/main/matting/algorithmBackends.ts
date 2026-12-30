/** 图割和固定机位背景减除。每个任务独立持有学习状态，切镜后重新取样。 */
import type { AlgorithmMatting, MattingHints } from '../../shared/matting'

type Bytes = Uint8Array
type Mat = { data: Bytes; delete(): void }
type Background = { apply(input: Mat, output: Mat, rate: number): void; delete(): void }
type Cv = {
  Mat: new (rows?: number, cols?: number, type?: number) => Mat
  Rect: new (x: number, y: number, w: number, h: number) => object
  CV_8UC3: number
  CV_8UC1: number
  GC_INIT_WITH_MASK: number
  GC_EVAL: number
  grabCut(input: Mat, mask: Mat, rect: object, bg: Mat, fg: Mat, iterations: number, mode: number): void
  BackgroundSubtractorMOG2: new (history: number, threshold: number, shadows: boolean) => Background
}
export type AlgorithmBackend = {
  reset(): void
  mask(rgba: Bytes, marks: Int8Array, seed: () => Bytes): Bytes
  close(): void
}

// OpenCV.js 是 thenable，直接 await 会递归解析自身。只在需要时初始化本地 WASM。
const loadOpenCv = () =>
  new Promise<{ cv: Cv }>((resolve, reject) => {
    const cv = require('@techstark/opencv-js') as Cv & {
      then(onReady: (api: Cv) => void, onError: (e: unknown) => void): void
    }
    const ready = (api: Cv) => resolve({ cv: api })
    if (cv.Mat) ready(cv)
    else cv.then(ready, reject)
  })

const rgbInto = (out: Bytes, rgba: Bytes) => {
  for (let k = 0, i = 0; i < rgba.length; i += 4) {
    out[k++] = rgba[i]
    out[k++] = rgba[i + 1]
    out[k++] = rgba[i + 2]
  }
}

/** 3x3 多数滤波仅去除孤立噪点，不整块腐蚀细小运动区域。 */
function denoise(input: Bytes, w: number, h: number) {
  const out = input.slice()
  for (let y = 1; y < h - 1; y++)
    for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
      const total =
        input[i - w - 1] +
        input[i - w] +
        input[i - w + 1] +
        input[i - 1] +
        input[i + 1] +
        input[i + w - 1] +
        input[i + w] +
        input[i + w + 1]
      if (total <= 255) out[i] = 0
      if (total >= 7 * 255) out[i] = 255
    }
  return out
}

/** 内置 KNN 背景减除。每像素保存 12 个 RGB 样本；两个近邻匹配才算背景。
 *  轮换短、中、长期样本。前景持续静止一段时间后再纳入，不污染刚进入画面的物体。 */
class NeighbourBackground implements AlgorithmBackend {
  private readonly history: Uint8Array[]
  private readonly age: Uint16Array
  private frame = 0
  constructor(
    private w: number,
    private h: number,
    private prefs: AlgorithmMatting
  ) {
    this.history = Array.from({ length: 12 }, () => new Uint8Array(3 * w * h))
    this.age = new Uint16Array(w * h)
  }
  reset() {
    this.frame = 0
    this.age.fill(0)
  }
  close() {
    this.history.length = 0
  }
  mask(rgba: Bytes) {
    const { w, h, history, age, prefs } = this
    const result = new Uint8Array(w * h)
    const t = this.frame++
    if (t === 0) {
      rgbInto(history[0], rgba)
      for (let j = 1; j < history.length; j++) history[j].set(history[0])
      return result
    }
    const d2 = 3 * (5 + prefs.tolerance * 63) ** 2
    const absorb = Math.round(30 + 210 * prefs.stability)
    for (let i = 0, k = 0, p = 0; i < result.length; i++, k += 4, p += 3) {
      const r = rgba[k],
        g = rgba[k + 1],
        b = rgba[k + 2]
      let matches = 0
      for (const sample of history) {
        const dr = r - sample[p],
          dg = g - sample[p + 1],
          db = b - sample[p + 2]
        if (dr * dr + dg * dg + db * db < d2 && ++matches === 2) break
      }
      if (matches < 2) {
        result[i] = 255
        if (++age[i] < absorb) continue
      } else age[i] = 0
      const slot = t % 17 === 0 ? 8 + (Math.floor(t / 17) % 4) : t % 5 === 0 ? 4 + (Math.floor(t / 5) % 4) : t % 4
      const sample = history[slot]
      sample[p] = r
      sample[p + 1] = g
      sample[p + 2] = b
    }
    return denoise(result, w, h)
  }
}
class GaussianBackground implements AlgorithmBackend {
  private readonly rgb: Mat
  private readonly labels: Mat
  private model?: Background
  private frame = 0
  constructor(
    private cv: Cv,
    private w: number,
    private h: number,
    private prefs: AlgorithmMatting
  ) {
    this.rgb = new cv.Mat(h, w, cv.CV_8UC3)
    this.labels = new cv.Mat()
  }
  reset() {
    this.model?.delete()
    this.model = undefined
    this.frame = 0
  }
  close() {
    this.reset()
    this.rgb.delete()
    this.labels.delete()
  }
  mask(rgba: Bytes) {
    const { cv, prefs, rgb, labels, w, h } = this
    const history = Math.round(120 + 760 * prefs.stability)
    this.model ??= new cv.BackgroundSubtractorMOG2(history, 3 + 75 * prefs.tolerance, false)
    rgbInto(rgb.data, rgba)
    const first = this.frame++ === 0
    this.model.apply(rgb, labels, first ? 1 : 1 / history)
    // MOG2 对刚开始学习的第一帧输出全白。第一帧代表背景，禁止让它闪现。
    return first ? new Uint8Array(w * h) : denoise(labels.data, w, h)
  }
}

class ForegroundCut implements AlgorithmBackend {
  private readonly pixels: Mat
  private readonly labels: Mat
  private readonly fg: Mat
  private readonly bg: Mat
  private readonly rect: object
  private frame = 0
  private previous?: Bytes
  private maskPrev?: Bytes
  constructor(
    private cv: Cv,
    private w: number,
    private h: number,
    private prefs: AlgorithmMatting,
    private box: MattingHints['box'],
    private still: boolean
  ) {
    this.pixels = new cv.Mat(h, w, cv.CV_8UC3)
    this.labels = new cv.Mat(h, w, cv.CV_8UC1)
    this.fg = new cv.Mat()
    this.bg = new cv.Mat()
    this.rect = new cv.Rect(0, 0, w, h)
  }
  reset() {
    this.frame = 0
    this.previous = undefined
    this.maskPrev = undefined
  }
  close() {
    this.reset()
    this.fg.delete()
    this.bg.delete()
    this.pixels.delete()
    this.labels.delete()
  }
  mask(rgba: Bytes, marks: Int8Array, seed: () => Bytes) {
    const { cv, prefs, pixels, labels, w, h, previous, maskPrev, box } = this
    const n = w * h
    rgbInto(pixels.data, rgba)
    const current = pixels.data
    const data = labels.data
    const manual = marks.includes(1)
    // 每逢切镜和定期校正时重算前景提示。其它帧由上一帧分割结果开始，运动区降低历史影响。
    const refresh = !previous || !maskPrev || this.frame % 10 === 0
    const init = refresh ? seed() : undefined
    const x0 = box ? Math.floor(box.x * w) : 0,
      y0 = box ? Math.floor(box.y * h) : 0
    const x1 = box ? Math.ceil((box.x + box.w) * w) : w,
      y1 = box ? Math.ceil((box.y + box.h) * h) : h
    const low = 0.01 + prefs.tolerance * 0.15
    let fgPixels = 0,
      bgPixels = 0
    for (let y = 0, i = 0; y < h; y++)
      for (let x = 0; x < w; x++, i++) {
        const outside = x < x0 || y < y0 || x >= x1 || y >= y1
        const border = y === 0 || x === 0 || x === w - 1
        const j = 3 * i
        const delta = previous
          ? Math.abs(current[j] - previous[j]) +
            Math.abs(current[j + 1] - previous[j + 1]) +
            Math.abs(current[j + 2] - previous[j + 2])
          : 255
        const steady = maskPrev && delta < 3 + 48 * prefs.stability
        const a = init?.[i] ?? maskPrev?.[i] ?? 0
        const inside = a > 127
        // GC_BGD=0，GC_FGD=1，GC_PR_BGD=2，GC_PR_FGD=3。
        if (outside || marks[i] < 0 || rgba[4 * i + 3] === 0) data[i] = 0
        else if (marks[i] > 0) data[i] = 1
        else if (border && !inside) data[i] = 0
        else if (
          steady &&
          maskPrev &&
          !refresh &&
          !inside &&
          x > 1 &&
          y > 1 &&
          x < w - 2 &&
          y < h - 2 &&
          !maskPrev[i - 2] &&
          !maskPrev[i + 2] &&
          !maskPrev[i - 2 * w] &&
          !maskPrev[i + 2 * w]
        )
          data[i] = 0
        else if (
          init &&
          inside &&
          x > 1 &&
          y > 1 &&
          x < w - 2 &&
          y < h - 2 &&
          init[i - 2] &&
          init[i + 2] &&
          init[i - 2 * w] &&
          init[i + 2 * w]
        )
          data[i] = 1
        else if (
          steady &&
          !refresh &&
          maskPrev &&
          maskPrev[i] &&
          x > 1 &&
          y > 1 &&
          x < w - 2 &&
          y < h - 2 &&
          maskPrev[i - 2] &&
          maskPrev[i + 2] &&
          maskPrev[i - 2 * w] &&
          maskPrev[i + 2 * w]
        )
          data[i] = 1
        else if (inside || (steady && maskPrev?.[i])) data[i] = 3
        else if ((x < x0 + low * (x1 - x0) || y < y0 + low * (y1 - y0) || x >= x1 - low * (x1 - x0)) && !manual)
          data[i] = 0
        else if (
          init &&
          !inside &&
          x > 3 &&
          x < w - 4 &&
          y > 3 &&
          y < h - 4 &&
          !init[i - 3] &&
          !init[i + 3] &&
          !init[i - 3 * w] &&
          !init[i + 3 * w] &&
          !manual
        )
          data[i] = 0
        else data[i] = 2
        if (data[i] & 1) fgPixels++
        else bgPixels++
      }
    if (fgPixels < 5 || bgPixels < 5)
      throw Error('GrabCut 找不到足够的前景或背景。请扩大选框、指定前景点，或改用指定背景色。')
    try {
      cv.grabCut(
        pixels,
        labels,
        this.rect,
        this.bg,
        this.fg,
        this.still ? 4 : refresh ? 2 : 1,
        refresh ? cv.GC_INIT_WITH_MASK : cv.GC_EVAL
      )
    } catch (e) {
      throw Error('OpenCV GrabCut 分离失败，请检查前景和背景选区。' + (e instanceof Error ? e.message : String(e)))
    }
    // WASM 内存增长后重新取视图，不能跨帧保留 cv.Mat 的 data。
    const out = new Uint8Array(n)
    const result = labels.data
    for (let i = 0; i < n; i++) out[i] = result[i] & 1 ? 255 : 0
    this.previous = pixels.data.slice()
    this.maskPrev = out
    this.frame++
    return out
  }
}

export async function createAlgorithmBackend(
  w: number,
  h: number,
  settings: AlgorithmMatting,
  hints?: MattingHints,
  still = false
): Promise<AlgorithmBackend | undefined> {
  const { mode } = settings
  if (still && (mode === 'knn' || mode === 'mog2')) {
    throw Error('运动前景需要固定机位视频和首帧空景。单张图请用 GrabCut、自动分离或指定背景色。')
  }
  if (mode === 'knn') return new NeighbourBackground(w, h, settings)
  if (mode !== 'grabcut' && mode !== 'mog2') return undefined
  if (Math.min(w, h) < 6) throw Error('图像太小，无法使用 OpenCV 抠像。')
  const { cv } = await loadOpenCv()
  return mode === 'grabcut'
    ? new ForegroundCut(cv, w, h, settings, hints?.box, still)
    : new GaussianBackground(cv, w, h, settings)
}
