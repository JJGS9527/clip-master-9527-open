/** 主线程 ↔ 对口型推理线程（lipSyncWorker.ts）的消息。只有类型。 */

export type LipSyncWorkerData = {
  /** MuseTalk 模型目录（unet_int8.onnx 等） */
  dir: string
  gpu: boolean
  deviceId: number
  /** 随包的 478 点 FaceMesh 模型（region = 'lips' 时在生成的脸上找嘴唇轮廓） */
  meshModel?: string
}

export type LipSyncJob = {
  t: 'run'
  id: number
  ffmpeg: string
  video: string
  /** 素材时间（秒） */
  startSec: number
  durationSec: number
  fps: number
  /** 输出 = 素材摆正后的尺寸 */
  W: number
  H: number
  /** 16 kHz 单声道 float32 小端裸数据，长度已经对齐成片时长 */
  pcmPath: string
  /** 工程里五官识别的结果（.kbface，按素材时间） */
  meshPath: string
  out: string
  /** 视频编码参数（主线程按本机 ffmpeg 有哪些编码器挑好） */
  encoderArgs: string[]
  region: 'lips' | 'mouth' | 'jaw'
  texture: boolean
  colorMatch: boolean
  batch: number
}

/**
 * 外部引擎（TBDub）出的脸部方块视频按五官点遮罩贴回原片：只换嘴周（或下半张脸），边缘羽化。
 * 不用 MuseTalk 模型，线程里只跑解码 → 贴回 → 编码。
 */
export type LipSyncCompositeJob = {
  t: 'composite'
  id: number
  ffmpeg: string
  video: string
  startSec: number
  durationSec: number
  fps: number
  W: number
  H: number
  /** 外部引擎的结果：原画面 crop 那块方形区域（任意帧率、任意边长，读的时候换成工程帧率、缩放到 crop.side） */
  gen: string
  crop: { x: number; y: number; side: number }
  meshPath: string
  out: string
  encoderArgs: string[]
  region: 'lips' | 'mouth' | 'jaw'
  colorMatch: boolean
}

export type LipSyncWorkerIn = LipSyncJob | LipSyncCompositeJob | { t: 'cancel'; id: number } | { t: 'dispose' }

export type LipSyncWorkerOut =
  | { t: 'log'; level: 'info' | 'warn' | 'debug'; message: string; data?: Record<string, unknown> }
  | { t: 'ready'; provider: 'dml' | 'cpu'; ms: number }
  | { t: 'progress'; id: number; phase: 'load' | 'audio' | 'render' | 'encode'; done: number; total: number }
  | { t: 'done'; id: number; frames: number; noFace: number; ms: number; fps: number; refFrame: number; provider: 'dml' | 'cpu' | 'none' }
  | { t: 'error'; id: number; message: string; cancelled?: boolean }
