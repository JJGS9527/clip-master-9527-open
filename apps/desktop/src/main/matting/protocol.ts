export type MatteRequest =
  | { task: 'init'; modelPath: string; occlusion: boolean }
  | { task: 'run'; rgb: Float32Array; side: number }
  | { task: 'release' }

export type MatteReply =
  | { task: 'init'; inputNames: string[]; outputNames: string[]; shape: (number | string)[] }
  | { task: 'run'; alpha: Float32Array }
  | { task: 'release' }
  | { task: 'error'; message: string }
