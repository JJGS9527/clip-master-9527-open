/** 对话里克隆音色：参考音频整理（main/voiceClone.ts 的 voice:prepareClone）的请求和结果 */
export type PrepareCloneRequest = {
  sourcePath: string
  /** 只用这一段（秒）；不给 = 从第一句开始 */
  startSec?: number
  endSec?: number
  /** 逐句对齐波峰（默认 true）；false = 整段统一调到目标峰值 */
  levelPhrases?: boolean
  /** 目标峰值 dBFS（默认 -3） */
  targetPeakDb?: number
  /** 最长留几秒（默认 12，最多 14） */
  maxSec?: number
  /** 用户给的原文（录音里念的话） */
  referenceText?: string
}

export type ClonePhrase = { start: number; end: number; peakDb: number; gainDb: number }

export type PrepareCloneResult = {
  ok: boolean
  message: string
  path?: string
  durationSec?: number
  /** 跟读文本（存音色时用） */
  text?: string
  /** 转写听到的 */
  heard?: string
  /** 跟读文本从哪来 */
  textFrom?: 'user' | 'user-trimmed' | 'asr'
  report?: {
    sourceSec: number
    used: { start: number; end: number }
    phrases: ClonePhrase[]
    clippedSamples: number
    noiseFloorDb: number
    outPeakDb: number
    outRmsDb: number
    bandwidthHz: number
    warnings: string[]
  }
}
