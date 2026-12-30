/** 主进程 ↔ CLAP 推理进程（clapWorker.ts）的消息。只有类型。 */
export type ClapWorkerData = { audioModel: string; textModel: string; vocab: string; merges: string; threads: number }

/** 一段音频：已经算好的 input_features（1001 × 64） */
export type ClapAudioJob = { t: 'audio'; id: number; features: Float32Array }
/** 一批文字 */
export type ClapTextJob = { t: 'text'; id: number; texts: string[] }

export type ClapWorkerIn = { t: 'init'; config: ClapWorkerData } | ClapAudioJob | ClapTextJob | { t: 'dispose' }

export type ClapWorkerOut =
  | { t: 'ready'; which: 'audio' | 'text'; ms: number; input: string; output: string }
  | { t: 'log'; level: 'info' | 'warn' | 'debug'; message: string; data?: Record<string, unknown> }
  /** 音频：一条 512 维；文字：texts.length 条首尾相接。都已 L2 归一 */
  | { t: 'done'; id: number; embeds: Float32Array; dim: number; ms: number }
  | { t: 'error'; id: number; message: string }
