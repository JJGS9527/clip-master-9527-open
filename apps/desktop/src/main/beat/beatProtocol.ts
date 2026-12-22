/** 主线程 ↔ 节拍推理线程（beatWorker.ts）的消息。只有类型。 */
import type { BeatGrid } from './beatDsp'

export type BeatWorkerData = { model: string; threads: number }

/** 一首曲子：22050 Hz 单声道 PCM（主线程用 ffmpeg 解好的） */
export type BeatJob = { t: 'beat'; id: number; pcm: Float32Array }

export type BeatWorkerIn = BeatJob | { t: 'dispose' }

export type BeatTiming = { melMs: number; netMs: number; postMs: number; chunks: number; frames: number }

export type BeatWorkerOut =
  | { t: 'ready'; ms: number; input: string; output: string }
  | { t: 'log'; level: 'info' | 'warn' | 'debug'; message: string; data?: Record<string, unknown> }
  | { t: 'done'; id: number; grid: BeatGrid; timing: BeatTiming }
  | { t: 'error'; id: number; message: string }
