/**
 * 人脸检测（YuNet，OpenCV Zoo 的 face_detection_yunet_2023mar.onnx，MIT 许可，模型在 resources/mg/models/yunet）的前后处理，纯函数。
 *
 * 为什么要有：Vox2 的排版检查要知道「字有没有压在人脸上」（用户：「人像被压着」「切字、压脸直接退回」）。
 * 贴纸是抠好的人像 / 物件，照片底里也可能有大脸；只按贴纸的外框判，字压在肩膀上和压在脸上分不出来。
 *
 * YuNet 2023mar 的输出（输入 1×3×H×W，BGR、0–255，不做归一化；H / W 是 32 的倍数）：
 * 每个步长（8 / 16 / 32）一组 cls_s / obj_s（[1, N, 1]）、bbox_s（[1, N, 4]）、kps_s（[1, N, 10]），N = (H/s)·(W/s)，
 * 第 i 个格子在第 r = ⌊i / 列数⌋ 行、第 c = i mod 列数 列：
 *   分数 = √(cls · obj)，中心 = ((c + bx), (r + by)) · s，宽高 = exp(bw) · s、exp(bh) · s。
 * 主进程（main/faceDetect.ts）只管解码图片和跑模型，其余都在这里（自检直接测）。
 */

export type FaceBox = {
  /** 左上角和宽高，图片坐标的比例（0–1） */
  x: number
  y: number
  w: number
  h: number
  /** 置信度 0–1 */
  score: number
  /** 仅连续视频检测时保留双眼中心，图片与其他模型的结果不变。 */
  eyes?: [number, number]
}

/** 连续区间用时间线帧号指定，避免把长片每一帧的时间数组传过 IPC。 */
export type EyeTrackRequest = { jobId: string; path: string; startFrame: number; count: number; fps: number }
export type EyeTrackProgress = { jobId: string; done: number; total: number; lost: number }

/** 主进程 media:detectFaces 的返回 */
export type FaceDetectResult =
  | { ok: true; faces: FaceBox[]; width: number; height: number; ms?: number; cached?: boolean }
  | { ok: false; message: string }

/** 模型输入的边长（正方形、32 的倍数）：贴纸 / 照片里要找的脸都不小，640 足够，CPU 上 5–10 毫秒 */
export const FACE_INPUT = 640
/** 分数下限：0.6 以下多半是认错（纹理、logo） */
export const FACE_MIN_SCORE = 0.6
/** 非极大值抑制的重叠阈值 */
export const FACE_NMS_IOU = 0.3

/**
 * RGBA（width × height）→ 模型输入：等比缩进 size × size（左上对齐，其余补白），BGR、0–255，NCHW。
 * 透明的地方垫白（抠好的贴纸外面一圈是透明的）。返回缩放比 k（原图像素 × k = 输入像素）。
 * channels = 3：输入是 RGB24（ffmpeg 解出来的视频帧，五官识别用），没有透明通道。
 */
export function facePreprocess(
  rgba: Uint8Array | Buffer,
  width: number,
  height: number,
  size = FACE_INPUT,
  channels: 3 | 4 = 4
): { data: Float32Array; k: number } {
  const k = Math.min(size / Math.max(1, width), size / Math.max(1, height))
  const w = Math.max(1, Math.round(width * k))
  const h = Math.max(1, Math.round(height * k))
  const plane = size * size
  const data = new Float32Array(3 * plane).fill(255)
  for (let y = 0; y < h; y += 1) {
    const sy = Math.min(height - 1, Math.floor(y / k))
    for (let x = 0; x < w; x += 1) {
      const sx = Math.min(width - 1, Math.floor(x / k))
      const i = (sy * width + sx) * channels
      const a = channels === 4 ? (rgba[i + 3] as number) / 255 : 1
      const r = (rgba[i] as number) * a + 255 * (1 - a)
      const g = (rgba[i + 1] as number) * a + 255 * (1 - a)
      const b = (rgba[i + 2] as number) * a + 255 * (1 - a)
      const o = y * size + x
      data[o] = b
      data[plane + o] = g
      data[plane * 2 + o] = r
    }
  }
  return { data, k }
}

type Tensor = { data: Float32Array | ArrayLike<number> }

/** 两个框的交并比 */
export function iou(a: FaceBox, b: FaceBox): number {
  const x0 = Math.max(a.x, b.x)
  const y0 = Math.max(a.y, b.y)
  const x1 = Math.min(a.x + a.w, b.x + b.w)
  const y1 = Math.min(a.y + a.h, b.y + b.h)
  const inter = Math.max(0, x1 - x0) * Math.max(0, y1 - y0)
  const union = a.w * a.h + b.w * b.h - inter
  return union > 0 ? inter / union : 0
}

/**
 * 模型输出 → 人脸框（原图比例坐标，按分数从高到低，做过非极大值抑制）。
 * outputs 按名字取（cls_8 / obj_8 / bbox_8 …）；size 是输入边长，k 是 facePreprocess 给的缩放比。
 */
export function faceDecode(
  outputs: Record<string, Tensor | undefined>,
  width: number,
  height: number,
  k: number,
  size = FACE_INPUT,
  minScore = FACE_MIN_SCORE,
  /** 最多留几张（多人打码给 30：人群里脸多） */
  maxFaces = 12,
  withEyes = false
): FaceBox[] {
  const raw: FaceBox[] = []
  for (const stride of [8, 16, 32]) {
    const cls = outputs[`cls_${stride}`]?.data
    const obj = outputs[`obj_${stride}`]?.data
    const bb = outputs[`bbox_${stride}`]?.data
    if (!cls || !obj || !bb) continue
    const kp = withEyes ? outputs[`kps_${stride}`]?.data : undefined
    const cols = Math.round(size / stride)
    for (let i = 0; i < cls.length; i += 1) {
      const c0 = Math.min(1, Math.max(0, Number(cls[i])))
      const o0 = Math.min(1, Math.max(0, Number(obj[i])))
      const score = Math.sqrt(c0 * o0)
      if (score < minScore) continue
      const r = Math.floor(i / cols)
      const c = i % cols
      const cx = (c + Number(bb[i * 4])) * stride
      const cy = (r + Number(bb[i * 4 + 1])) * stride
      const w = Math.exp(Number(bb[i * 4 + 2])) * stride
      const h = Math.exp(Number(bb[i * 4 + 3])) * stride
      // 输入像素 → 原图比例
      const x0 = Math.max(0, (cx - w / 2) / k / width)
      const y0 = Math.max(0, (cy - h / 2) / k / height)
      const x1 = Math.min(1, (cx + w / 2) / k / width)
      const y1 = Math.min(1, (cy + h / 2) / k / height)
      if (x1 - x0 <= 0.002 || y1 - y0 <= 0.002) continue
      if (withEyes) {
        if (!kp || kp.length < i * 10 + 4) continue
        const j = i * 10
        const ex = (c + (Number(kp[j]) + Number(kp[j + 2])) / 2) * stride / k / width
        const ey = (r + (Number(kp[j + 1]) + Number(kp[j + 3])) / 2) * stride / k / height
        if (!Number.isFinite(ex + ey) || ex < 0 || ex > 1 || ey < 0 || ey > 1) continue
        // 保留未取整的框，靠边时不截短头部。
        raw.push({ x: (cx - w / 2) / k / width, y: (cy - h / 2) / k / height, w: w / k / width, h: h / k / height, score, eyes: [ex, ey] })
      } else raw.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0, score })
    }
  }
  raw.sort((a, b) => b.score - a.score)
  const kept: FaceBox[] = []
  for (const f of raw) {
    if (kept.some((g) => iou(f, g) > FACE_NMS_IOU)) continue
    kept.push(f)
    if (kept.length >= maxFaces) break
  }
  if (withEyes) return kept
  const r3 = (v: number): number => Math.round(v * 1000) / 1000
  return kept.map((f) => ({ x: r3(f.x), y: r3(f.y), w: r3(f.w), h: r3(f.h), score: Math.round(f.score * 100) / 100 }))
}

/** 以像素比较同一张脸，供 OpenCV 和本机推理共用。 */
export function followFace<T extends FaceBox>(faces: T[], last: T): T | null {
  let best: T | null = null
  let bestScore = -Infinity
  const size = Math.max(last.w, last.h)
  for (const f of faces) {
    const overlap = iou(f, last)
    const dc = Math.hypot(f.x + f.w / 2 - (last.x + last.w / 2), f.y + f.h / 2 - (last.y + last.h / 2)) / size
    const ratio = (f.w * f.h) / Math.max(1, last.w * last.h)
    if (overlap < 0.1 && (dc > 0.8 || ratio < 0.45 || ratio > 2.2)) continue
    const score = overlap + (1 - Math.min(1, dc)) * 0.5 + f.score * 0.1
    if (score > bestScore) {
      bestScore = score
      best = f
    }
  }
  return best
}
