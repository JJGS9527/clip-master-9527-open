/** 主线程 ↔ 深度图推理线程（depthWorker.ts）的消息。只有类型。 */
import type { SnapStats } from './depthNearness'

export type DepthWorkerData = { model: string; threads: number }

/** 一张图：RGBA（解码好的，宽高比和原图一样），出 outW × outH 的近度图 */
export type DepthJob = { t: 'depth'; id: number; rgba: Uint8Array; w: number; h: number; outW: number; outH: number }

export type DepthWorkerIn = DepthJob | { t: 'dispose' }

export type DepthWorkerOut =
  | { t: 'ready'; ms: number; input: string; output: string }
  | { t: 'log'; level: 'info' | 'warn' | 'debug'; message: string; data?: Record<string, unknown> }
  | {
    t: 'done'
    id: number
    near: Uint8Array
    /** 总用时 / 其中推理的用时 */
    ms: number
    inferMs: number
    modelW: number
    modelH: number
    /** 按照片里的线贴齐深度的统计（超像素、区域、换掉的比例、用时） */
    snap?: SnapStats
  }
  | { t: 'error'; id: number; message: string }
