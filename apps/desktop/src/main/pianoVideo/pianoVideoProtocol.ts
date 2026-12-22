/**
 * 视频扒谱：主线程 ↔ worker 线程的消息。只有类型。
 *
 * ffmpeg 路径放在每个任务里传进去：worker 里碰不到 Electron，resolveBinaries 只能在主线程调。
 */
import type { PianoVideoCalibration, PianoVideoProgress, PianoVideoTranscribeResult } from '../../shared/pianoVideo'
import type { PvProbe } from './pvCalibrate'

/** 同步频谱计算期间 worker 不能收普通消息，主线程可直接翻转这一位。 */
type Cancellable = { cancelFlag?: Int32Array }

export type PvCalibrateJob = Cancellable & { t: 'calibrate'; id: number; ffmpeg: string; file: string; probe: PvProbe }

export type PvTranscribeJob = Cancellable & {
  t: 'transcribe'
  id: number
  ffmpeg: string
  file: string
  calibration: PianoVideoCalibration
  useAudio: boolean
}

export type PvWorkerIn = PvCalibrateJob | PvTranscribeJob | { t: 'cancel'; id: number } | { t: 'dispose' }

export type PvProgressPayload = Omit<PianoVideoProgress, 'jobId'>

export type PvTranscribed = Extract<PianoVideoTranscribeResult, { ok: true }>

export type PvWorkerOut =
  | { t: 'log'; level: 'info' | 'warn' | 'debug'; message: string; data?: Record<string, unknown> }
  | { t: 'progress'; id: number; progress: PvProgressPayload }
  | { t: 'calibrated'; id: number; calibration: PianoVideoCalibration; ms: number }
  | { t: 'transcribed'; id: number; result: PvTranscribed }
  | { t: 'error'; id: number; message: string; cancelled?: boolean }
