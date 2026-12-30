export type InferenceKind = 'whisper' | 'sherpa' | 'llama' | 'image' | 'video' | 'upscale' | 'speech' |
  'caption' | 'audio' | 'matting' | 'algorithm' | 'sam' | 'depth' | 'lipsync' | 'ocr' | 'face' | 'piano' | 'speaker'

export type MemorySample = {
  at: number
  ram: { free: number; total: number }
  gpus: Array<{ index: number; free: number; total: number }>
}

export type InferenceJob = {
  id: string
  kind: InferenceKind
  name: string
  detail?: string
  ramMiB: number
  vramMiB: number
  gpu: number
  created: number
  started?: number
  waitingFor?: string
}
export type InferenceState = {
  waiting: InferenceJob[]
  running: InferenceJob[]
  resources?: MemorySample
}
