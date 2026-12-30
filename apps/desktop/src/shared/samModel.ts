/**
 * 智能抠像（SAM 2.1 视频分割）主进程 ↔ 渲染进程共用的类型和模型清单。
 *
 * 模型：facebook/sam2.1-hiera-tiny 的视频版 ONNX 导出（square-zero-labs/sam2.1-tiny-video-onnx，
 * Apache-2.0），五个图 + 一份常量，共约 190 MB。地址钉在某次提交上、每个文件的字节数和 sha256 写死：
 * 下载完对不上就删掉重下，不会把镜像站的错误页 / 被换过的文件当模型加载。
 */

export const SAM_MODEL_ID = 'sam2.1-tiny-video'
export const SAM_MODEL_NAME = 'SAM 2.1 Tiny（视频分割）'
export const SAM_MODEL_REPO = 'square-zero-labs/sam2.1-tiny-video-onnx'
export const SAM_MODEL_REV = '3b2984dd865f6e9d2cc6aed0be6a5a5c2eb352ce'

export type SamModelFile = {
  /** 落到本地的文件名 */
  name: string
  /** 仓库里的路径 */
  remote: string
  bytes: number
  sha256: string
}

export const SAM_MODEL_FILES: readonly SamModelFile[] = [
  { name: 'vision_encoder.onnx', remote: 'onnx/vision_encoder.onnx', bytes: 134_335_567, sha256: 'aa7a8542942f042e235a993a1ab0ccf5f049918500577802a7f10ec1b39bb873' },
  { name: 'memory_attention.onnx', remote: 'onnx/memory_attention.onnx', bytes: 32_259_165, sha256: '791e648ce8f5ef91ad00ba06e83066ff261ae5a645f0b042b4f46a89fd054baf' },
  { name: 'mask_decoder.onnx', remote: 'onnx/mask_decoder.onnx', bytes: 17_794_355, sha256: '0461896de3db00936fe1643506f129d71cb6d5d2ae15754811756b7ea1b070c6' },
  { name: 'memory_encoder.onnx', remote: 'onnx/memory_encoder.onnx', bytes: 5_616_496, sha256: '580d246c109de88838f600ba7c1c0d03d1fe267f7641b06f8c88c5f0dc5834cd' },
  { name: 'pointer_tpos.onnx', remote: 'onnx/pointer_tpos.onnx', bytes: 67_289, sha256: '7e71df1d75dba09bc18dd4ae745c2a2cceebdd14d84eadea2fe65d0205f101fc' },
  { name: 'constants.json', remote: 'constants.json', bytes: 9_922, sha256: '172edc70e892aab0aef6caedf97b8e4091fbf6c5d26dac5fd9ea69d093d927d3' }
]

export const SAM_MODEL_BYTES = SAM_MODEL_FILES.reduce((sum, file) => sum + file.bytes, 0)

export function samFileUrls(file: SamModelFile): string[] {
  return [
    `https://hf-mirror.com/${SAM_MODEL_REPO}/resolve/${SAM_MODEL_REV}/${file.remote}`,
    `https://huggingface.co/${SAM_MODEL_REPO}/resolve/${SAM_MODEL_REV}/${file.remote}`
  ]
}

export type SamStatus = {
  installed: boolean
  /** 模型目录（抠像模型目录下的 sam2.1-tiny-video） */
  dir: string
  /** 缺哪些文件（大小不对也算缺） */
  missing: string[]
  /** 推理设备：dml = 显卡（DirectML）；cpu；null = 还没加载过 */
  provider: 'dml' | 'cpu' | null
  /** 正在下载 */
  downloading: boolean
}

export type SamDownloadProgress = {
  received: number
  total: number
  percent: number
  phase: 'download' | 'verify' | 'done' | 'error'
  message: string
}

export type SamDownloadResult = { ok: boolean; message: string; status: SamStatus }

/** 提示：源画面归一化坐标；label 1 = 前景点、0 = 背景点 */
export type SamPrompt = {
  box?: [number, number, number, number] | null
  points: Array<{ x: number; y: number; label: 0 | 1 }>
}

/** 前景覆盖脸、上衣和躯干，避免只点到脸时被模型当成头像。手工提示优先级最高。 */
export function personPrompt(faces: import('./faceDetect').FaceBox[]): SamPrompt {
  const clamp = (x: number): number => Math.max(0, Math.min(1, x))
  const face = faces.filter(f => f.score > 0.6 && f.w > 0.025 && f.h > 0.025)
    .sort((a, b) => b.w * b.h * b.score - a.w * a.h * a.score)[0]
  const x = face ? clamp(face.x + face.w * 0.5) : 0.5
  const y = face?.y ?? 0.225
  const fh = face?.h ?? 0.218
  const dx = Math.min(0.14, (face?.w ?? 0.34) * 0.22)
  const points: SamPrompt['points'] = [{ x, y: clamp(y + fh * 0.50), label: 1 }]
  if (y > 0.09) points.push({ x, y: clamp(y - fh * 0.09), label: 1 })
  const chest = y + fh * 1.88
  if (chest < 1.14) {
    points.push({ x: clamp(x - dx), y: Math.min(0.92, chest), label: 1 })
    points.push({ x: clamp(x + dx), y: Math.min(0.92, chest), label: 1 })
  }
  if (chest < 0.81) points.push({ x: clamp(x - dx * 0.45), y: Math.min(0.9, y + fh * 2.9), label: 1 })
  return { points }
}

type SamPoint = SamPrompt['points'][number]

/**
 * 笔迹 → 提示点。SAM 吃的是稀疏的点：整条笔迹几百个采样点全喂进去反而分得差，
 * 按弧长均匀取几个（一笔最多 6 个、相邻大约隔 4% 画面），点一下 / 很短的一笔就是一个点。
 * 距离按真实画面比例算（竖屏的 0.1 宽和 0.1 高不是一样长）。
 */
export function strokesToPoints(strokes: Array<Array<[number, number]>>, label: 0 | 1, aspect: number, maxPerStroke = 6): SamPoint[] {
  const out: SamPoint[] = []
  const ax = aspect >= 1 ? 1 : aspect
  const ay = aspect >= 1 ? 1 / aspect : 1
  const dist = (a: [number, number], b: [number, number]): number => Math.hypot((a[0] - b[0]) * ax, (a[1] - b[1]) * ay)
  for (const stroke of strokes) {
    if (!stroke.length) continue
    let length = 0
    for (let i = 1; i < stroke.length; i += 1) length += dist(stroke[i - 1], stroke[i])
    const n = length < 0.02 ? 1 : Math.max(2, Math.min(maxPerStroke, Math.round(length / 0.04) + 1))
    if (n === 1) {
      const mid = stroke[Math.floor(stroke.length / 2)]
      out.push({ x: mid[0], y: mid[1], label })
      continue
    }
    const step = length / (n - 1)
    out.push({ x: stroke[0][0], y: stroke[0][1], label })
    let acc = 0
    let next = step
    for (let i = 1; i < stroke.length; i += 1) {
      const seg = dist(stroke[i - 1], stroke[i])
      while (seg > 0 && acc + seg >= next - 1e-9 && next < length - 1e-6) {
        const k = (next - acc) / seg
        out.push({ x: stroke[i - 1][0] + (stroke[i][0] - stroke[i - 1][0]) * k, y: stroke[i - 1][1] + (stroke[i][1] - stroke[i - 1][1]) * k, label })
        next += step
      }
      acc += seg
    }
    const last = stroke[stroke.length - 1]
    out.push({ x: last[0], y: last[1], label })
  }
  return out
}

/** 均匀抽到最多 max 个（保留首尾） */
function thin(points: SamPoint[], max: number): SamPoint[] {
  if (points.length <= max) return points
  const picked: SamPoint[] = []
  for (let k = 0; k < max; k += 1) picked.push(points[Math.round((k * (points.length - 1)) / (max - 1))])
  return picked
}

/** 框 + 前景笔 + 背景笔 → SAM 提示（前景、背景各最多 16 个点） */
export function samPromptOf(
  input: { rect: [number, number, number, number] | null; fg: Array<Array<[number, number]>>; bg: Array<Array<[number, number]>> },
  aspect: number
): SamPrompt {
  return {
    box: input.rect,
    points: [...thin(strokesToPoints(input.fg, 1, aspect), 16), ...thin(strokesToPoints(input.bg, 0, aspect), 16)]
  }
}

export type SamSegmentRequest = {
  /** 素材原始文件（不用代理：导出读的是原文件） */
  path: string
  /** 素材时间（秒） */
  time: number
  /** 素材帧率（不知道就不传，主进程去探） */
  fps?: number
  /** 素材显示宽高比（遮罩按它出原比例） */
  aspect: number
  prompt: SamPrompt
  /** 遮罩长边像素，默认 768 */
  maskLong?: number
}

export type SamSegmentResult =
  | {
    ok: true
    w: number
    h: number
    /** 软边 alpha（w×h，0~255） */
    alpha: Uint8Array
    box: [number, number, number, number] | null
    coverage: number
    /** 主体在不在（>0 在） */
    score: number
    provider: 'dml' | 'cpu'
    ms: number
    /** 这一帧的特征是现成的（只跑了解码器） */
    cached: boolean
  }
  | { ok: false; message: string; missingModel?: boolean }

/**
 * 自动找物体（色彩分割的候选区域用）：一张图 + 一批前景点（按优先级排）→ 一个个完整物体的遮罩。
 * 每个点单独问一次解码器（显卡十几毫秒、CPU 四五十毫秒），按时间预算跑，到了就停。
 */
export type SamProposeRequest = {
  path: string
  /** 素材时间（秒，图片给 0） */
  time?: number
  fps?: number
  /** 遮罩尺寸（像素）：和调用方的分析图一样大，坐标直接对得上 */
  w: number
  h: number
  /** 前景点（源画面归一化），最多 160 个 */
  points: Array<[number, number]>
  /** 解码的时间预算（毫秒，默认 1200，100–5000） */
  budgetMs?: number
}

export type SamProposal = {
  /** 裁剪遮罩的左上角和尺寸（遮罩像素）；data[offset .. offset + cw×ch) 是它的 0/1 */
  ox: number
  oy: number
  cw: number
  ch: number
  offset: number
  /** 占整张图的比例 */
  area: number
  /** 模型估的 IoU、稳定度（阈值挪一挪遮罩不变形）、物体分 */
  iou: number
  stability: number
  score: number
  /** 问出它的那个点（归一化） */
  point: [number, number]
}

export type SamProposeStats = { tried: number; skipped: number; rejected: number; unasked: number; kept: number; ms: number }

export type SamProposeResult =
  | {
    ok: true
    w: number
    h: number
    proposals: SamProposal[]
    data: Uint8Array
    stats: SamProposeStats
    provider: 'dml' | 'cpu'
    ms: number
    cached: boolean
  }
  | { ok: false; message: string; missingModel?: boolean }

export type SamTrackRequest = {
  /** 渲染进程给的任务号（取消用） */
  jobId: string
  path: string
  assetId: string
  /** 提示签名（和智能遮罩同一套），写进遮罩文件头 */
  key: string
  /** 画提示的那一帧（素材时间） */
  refTime: number
  /** 要跟的素材时间范围 */
  startSec: number
  endSec: number
  fps?: number
  aspect: number
  prompt: SamPrompt
  /** 遮罩长边像素（默认 1024，不超过素材本身的长边） */
  maskLong?: number
  /** 隔帧分析：auto = 50/60fps 素材隔一帧（按 30 分析），其余逐帧；1 = 强制逐帧 */
  step?: 'auto' | 1 | 2
  quality?: 'adaptive' | 'precise'
}

export type SamTrackProgress = {
  jobId: string
  done: number
  total: number
  lost: number
  phase: 'load' | 'forward' | 'backward' | 'write'
  message: string
}

export type SamTrackResult =
  | {
    ok: true
    /** .kbroto 文件（工程缓存的抠像目录里） */
    path: string
    count: number
    lost: number
    t0: number
    t1: number
    /** 分析帧率（60fps 素材按 30 分析） */
    fps: number
    ms: number
    provider: 'dml' | 'cpu'
  }
  | { ok: false; message: string; cancelled?: boolean; missingModel?: boolean }
