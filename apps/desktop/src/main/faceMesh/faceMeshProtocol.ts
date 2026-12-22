/** 主线程 ↔ 五官识别推理线程（faceMeshWorker.ts）的消息。只有类型。 */

export type FaceMeshWorkerData = {
  /** 关键点网络、YuNet 两个模型文件的绝对路径（主线程按随包资源找好） */
  meshModel: string
  detModel: string
}

export type FaceTrackJob = {
  t: 'track'
  id: number
  ffmpeg: string
  file: string
  startSec: number
  endSec: number
  fps: number
  /** 分析画面的宽高（摆正之后，长边不超过 1280） */
  w: number
  h: number
  /** 图片素材：只解一帧 */
  image: boolean
  /**
   * 写到哪（主线程定，渲染进程不能指定写入路径）。
   * 多人模式下是不带扩展名的前缀：一张脸一个 `<out>-<n>.kbface`，外加清单 `<out>.json`
   */
  out: string
  asset: string
  source: string
  /** 多人模式：画面里所有的脸各跟一条（多人打码用） */
  multi?: boolean
}

/** 多人模式里的一张脸（一个 .kbface 文件，时间范围和整段一样，不在画面里的帧权重 0） */
export type FaceTrackFace = { path: string; count: number; lost: number; t0: number; t1: number }

export type FaceImageJob = {
  t: 'image'
  id: number
  ffmpeg: string
  file: string
  w: number
  h: number
}

export type FaceWorkerIn = FaceTrackJob | FaceImageJob | { t: 'cancel'; id: number } | { t: 'dispose' }

export type FaceWorkerOut =
  | { t: 'log'; level: 'info' | 'warn' | 'debug'; message: string; data?: Record<string, unknown> }
  | { t: 'ready'; ms: number }
  | { t: 'progress'; id: number; done: number; total: number; lost: number; phase: 'load' | 'track' | 'write' }
  | { t: 'tracked'; id: number; path: string; count: number; lost: number; t0: number; t1: number; fps: number; ms: number; faces?: FaceTrackFace[] }
  | { t: 'imaged'; id: number; pts: number[] | null; ms: number }
  | { t: 'error'; id: number; message: string; cancelled?: boolean }
