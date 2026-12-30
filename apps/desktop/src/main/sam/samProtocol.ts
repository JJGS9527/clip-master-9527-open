/** 主线程 ↔ SAM 推理线程（samWorker.ts）的消息。只有类型。 */
import type { CustomMattingQuality, MattingRefine } from '../../shared/matting'
import type { SamPrompt, SamProposal, SamProposeStats } from '../../shared/samModel'

export type SamWorkerData = { dir: string; gpu: boolean; deviceId?: number }

export type SegmentJob = {
  t: 'segment'
  id: number
  ffmpeg: string
  file: string
  time: number
  fps: number
  aspect: number
  prompt: SamPrompt
  maskLong: number
}

export type TrackJob = {
  t: 'track'
  id: number
  ffmpeg: string
  file: string
  refTime: number
  startSec: number
  endSec: number
  fps: number
  /** 隔几帧分析一帧（60fps 素材按 2） */
  step: number
  adaptive?: boolean
  aspect: number
  prompt: SamPrompt
  maskLong: number
  /** 写到哪（主线程定，渲染进程不能指定写入路径） */
  out: string
  asset: string
  key: string
  source: string
}

/** 自动找物体（色彩分割的候选区域）：一帧 + 一批前景点 → 一个个完整物体的遮罩（见 samPropose.ts） */
export type ProposeJob = {
  t: 'propose'
  id: number
  ffmpeg: string
  file: string
  time: number
  fps: number
  /** 遮罩尺寸（像素，和渲染进程的分析图一样大） */
  w: number
  h: number
  points: Array<[number, number]>
  budgetMs: number
}

/** AI 自动抠视频和手动自定义抠像共用模型、跟踪记忆和取消通道。 */
export type VideoJob = {
  t: 'video'
  id: number
  ffmpeg: string
  file: string
  startSec: number
  count: number
  fps: number
  w: number
  h: number
  prompt: SamPrompt
  quality: CustomMattingQuality
  refine?: MattingRefine
  faceModel?: Uint8Array
  audio: boolean
  still?: boolean
  roto?: { asset?: string; key?: string }
  out: string
}

export type WorkerIn = VideoJob | SegmentJob | TrackJob | ProposeJob | { t: 'cancel'; id: number } | { t: 'dispose' }

export type WorkerOut =
  | { t: 'log'; level: 'info' | 'warn' | 'debug'; message: string; data?: Record<string, unknown> }
  | { t: 'ready'; provider: 'dml' | 'cpu'; ms: number }
  | { t: 'progress'; id: number; done: number; total: number; lost: number; phase: 'load' | 'forward' | 'backward' | 'write' }
  | {
    t: 'segmented'
    id: number
    w: number
    h: number
    alpha: Uint8Array
    box: [number, number, number, number] | null
    coverage: number
    score: number
    provider: 'dml' | 'cpu'
    ms: number
    cached: boolean
  }
  | { t: 'videoDone'; id: number; count: number; inferred: number; cuts: number; ms: number; provider: 'dml' | 'cpu' }
  | { t: 'tracked'; id: number; path: string; count: number; lost: number; t0: number; t1: number; fps: number; ms: number; provider: 'dml' | 'cpu' }
  | {
    t: 'proposed'
    id: number
    w: number
    h: number
    /** 每个物体的裁剪遮罩在 data 里从 offset 起、cw×ch 个字节 */
    proposals: SamProposal[]
    data: Uint8Array
    stats: SamProposeStats
    provider: 'dml' | 'cpu'
    ms: number
    cached: boolean
  }
  | { t: 'error'; id: number; message: string; cancelled?: boolean }
