/**
 * 视频扒谱（钢琴卷帘视频 → MIDI）共用的类型、标定版本和画面时间换算。
 *
 * 只认「音符往下落到键盘上」的视频（Rousseau / Synthesia 这一类）：主进程的 worker 线程用 ffmpeg 逐帧读出
 * 判定线上方的下落区，按琴键车道采样、相邻帧配准滚动量、把每帧的观测投到「卷帘坐标」上投票定音符；
 * 有音轨时再拿音轨对齐时间、估力度、核对八度。算法细节见 main/pianoVideo/pvScan.ts 和 pvAudio.ts。
 *
 * 坐标约定：
 * - 画面坐标 = 源视频摆正后的像素（左上角为原点，y 向下）。
 * - 卷帘坐标 Y = 第 k 帧的累计滚动量 S[k] + (判定线 y − 画面 y)。同一个音符在所有帧里的卷帘坐标不变；
 *   Y 越大越晚到判定线。第 k 帧里卷帘坐标 Y 的点画在 y = 判定线 − (Y − S[k])。
 */

/**
 * 卷帘坐标 → 秒（这个点到达判定线的素材时间）：在逐帧滚动量上插值。
 * 不按匀速换算：滚动量本身就是逐帧量出来的，帧时间的抖动已经在里面了。
 */
export function rollToSec(Y: number, scroll: number[], times: number[], pxPerSec: number): number {
  const n = scroll.length
  if (!n) return 0
  if (Y <= scroll[0]) return times[0] - (scroll[0] - Y) / Math.max(1e-6, pxPerSec)
  if (Y >= scroll[n - 1]) return times[n - 1] + (Y - scroll[n - 1]) / Math.max(1e-6, pxPerSec)
  let lo = 0
  let hi = n - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (scroll[mid] <= Y) lo = mid
    else hi = mid
  }
  const span = scroll[hi] - scroll[lo]
  const f = span > 0 ? (Y - scroll[lo]) / span : 0
  return times[lo] + f * (times[hi] - times[lo])
}

/** 一个琴键的下落车道 */
export type PianoVideoLane = {
  /** MIDI 键号（已含八度修正） */
  midi: number
  black: boolean
  /** 车道中心 x（画面像素） */
  cx: number
}

/** 固定图案的颜色和位置，坐标沿用原视频像素，右、下边界不含。 */
export type PianoVideoMaskBand = [top: number, bottom: number, left: number, right: number, r: number, g: number, b: number]
export const PIANO_VIDEO_CALIBRATION_VERSION = 2

export function needsPianoCalibration(cal: PianoVideoCalibration): boolean {
  return cal.keyRow === undefined || (cal.calibrationVersion ?? 0) < PIANO_VIDEO_CALIBRATION_VERSION
}

/** 自动标定结果。界面可以改判定线、采样区、八度、阈值后再拿去识别 */
export type PianoVideoCalibration = {
  /** 仅在用户主动重扫时迁移，读取旧谱不修改任何已有音符。 */
  calibrationVersion?: number
  /** 画面宽高（摆正后） */
  width: number
  height: number
  fps: number
  duration: number
  /** 估计帧数（时长 × 帧率；真实帧数以识别时解出来的为准） */
  frameCount: number
  hasAudio: boolean
  /** 判定线：键盘顶部的 y（音符块到这里就被键盘挡住） */
  hitY: number
  /** 实测黑键带中心行。逐帧检查键盘是否还在，避免把片头、片尾和转场当作音符。旧标定没有此值。 */
  keyRow?: number
  /** 采样区 [scanTop, scanBottom)：判定线上方留出击键闪光的高度 */
  scanTop: number
  scanBottom: number
  /** 白键宽（像素） */
  whiteWidth: number
  /** 音符块半宽（像素）：白键块比键距宽、相邻块会连成一片，黑键块被两侧白键块盖住 —— 采样区按它们算 */
  whiteHalf: number
  blackHalf: number
  /** 识别出的黑键数。36 = 88 键全露出，八度可信 */
  blackKeys: number
  /** 用户手动移的八度（-3..3）。lanes 里的 midi 已经加上了它 */
  octaveShift: number
  /** 抽样发现的固定图案。之前的标定没有这个值。 */
  fixedColors?: PianoVideoMaskBand[]
  /** 音符像素判据：最亮通道 > brightness 且饱和度 > saturation%，设为 0 时允许白色音块 */
  brightness: number
  saturation: number
  /** 按琴键从低到高 */
  lanes: PianoVideoLane[]
  /** 适合预览的时刻（画面里有音符） */
  previewSec: number
  /**
   * 标定时用几帧连续画面量到的每帧滚动像素（0 = 没量到）。扫描开头音符还少、配不上准的那几帧按它推算 ——
   * 不然片头那几个音的票会糊在一起。
   */
  scrollPerFrame: number
  /** 标定过程中的提示（比如键盘没露全、八度靠猜） */
  warnings: string[]
}

export type PianoVideoCalibrateRequest = {
  /** 渲染进程给的任务号（取消用） */
  jobId: string
  path: string
}

export type PianoVideoCalibrateResult = { ok: true; calibration: PianoVideoCalibration; ms: number } | { ok: false; message: string; cancelled?: boolean }

export type PianoVideoTranscribeRequest = {
  jobId: string
  path: string
  calibration: PianoVideoCalibration
  /** 用音轨对齐时间、估力度、核对八度（视频没有音轨时自动跳过） */
  useAudio: boolean
}

/** 识别出的一个音 */
export type PianoVideoNote = {
  /** 本次识别内唯一 */
  id: number
  midi: number
  /** 卷帘坐标：下沿（先到判定线）/ 上沿 */
  rollStart: number
  rollEnd: number
  /** 秒（已含音轨对齐偏移；识别中途推过来的还没换算，是 NaN） */
  start: number
  end: number
  /** 音轨中仍可测到本音时，供用户选用的延音终点。保留 end 表示原来的松键时间。 */
  sustainEnd?: number
  /** 1..127；没有音轨时是固定值 */
  velocity: number
  /** 投票置信度 0..1 */
  conf: number
}

export type PianoVideoProgress = {
  jobId: string
  phase: 'calibrate' | 'scan' | 'audio'
  done: number
  total: number
  message: string
  /** scan 阶段：最近处理的那一帧 */
  frame?: number
  /** 那一帧的素材时间（秒） */
  time?: number
  /** 那一帧的累计滚动量 S[k] */
  scroll?: number
  /** 那一帧里各车道亮着的段：扁平 [midi, 卷帘下沿, 卷帘上沿, …] */
  live?: number[]
  /** 自上次进度以来定稿的音（卷帘坐标有效，秒数还没换算） */
  notes?: PianoVideoNote[]
}

export type PianoVideoAudioInfo = {
  /** 用了音轨 */
  used: boolean
  /** 画面 → 声音的全局偏移（秒，正数 = 声音比判定线晚） */
  offsetSec: number
  /** 有可靠局部起音峰时的实测对齐点。原始卷帘坐标不动，只校正 MIDI 时间。 */
  anchors?: Array<{ time: number; lag: number }>
  /** 对齐峰值锐度（峰值 / 中位数）；低于 2 视为没对上，偏移按 0 */
  sharpness: number
  /** 音轨建议的八度修正（-2..2）和是否已经采用 */
  octaveVote: number
  octaveApplied: boolean
  /** 力度来自音轨估计（false = 固定力度） */
  velocityEstimated: boolean
  /** 有独立触键证据、从连续音块里恢复的再次击键数 */
  repeatedAttacks?: number
  /** 本音能量高于上下半音的音符占比（0..1），音高核对 */
  pitchAgree: number
  message: string
}

export type PianoVideoTranscribeResult =
  | {
    ok: true
    notes: PianoVideoNote[]
    /** 每帧的素材时间（秒，ffmpeg 读出的真实 pts） */
    frameTimes: number[]
    /** 每帧的累计滚动量 S[k]（像素） */
    scroll: number[]
    audio: PianoVideoAudioInfo
    /** 配准成功的帧数（其余帧按近期速度推算） */
    registered: number
    /** 标定处未见键盘、跳过投票的帧数 */
    hidden?: number
    /** 平均滚动速度（像素 / 秒） */
    pxPerSec: number
    ms: number
  }
  | { ok: false; message: string; cancelled?: boolean }

/** 识别中途推给渲染进程的定稿音符，力度先给这个 */
export const PIANO_VIDEO_DEFAULT_VELOCITY = 80
