import type { AlgorithmMatting, MattingHints, MattingRefine } from '../../shared/matting'
import type { AlphaInput } from './alphaEncoder'

export type AlgorithmJob = AlphaInput & {
  temp: string
  kind: 'video' | 'roto' | 'image' | 'sticker'
  settings: AlgorithmMatting
  hints: MattingHints
  object?: boolean
  refine?: MattingRefine
  still: boolean
  vp9Alpha?: boolean
  raw?: boolean
  asset?: string
  key?: string
}
export type AlgorithmStats = {
  count: number
  w: number
  h: number
  lost: number
  cuts: number
  share: number
  route: string
  ms: number
}
export type AlgorithmReply =
  | { t: 'progress'; done: number; total: number }
  | { t: 'done'; stats: AlgorithmStats }
  | { t: 'error'; message: string; cancelled: boolean }
