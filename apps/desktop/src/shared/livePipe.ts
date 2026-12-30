export type LivePipeState = {
  phase: 'off' | 'waiting' | 'connected' | 'sending' | 'error'
  video: number
  audio: number
  dropped: number
  message: string
}
export type LivePipeMedia = 'video' | 'audio' | 'clear'
export const idlePipe = (): LivePipeState => ({ phase: 'off', video: 0, audio: 0, dropped: 0, message: '' })
export const liveSizes = [360, 540, 720, 1080]
