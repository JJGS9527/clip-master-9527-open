import type { WaveformData } from './waveform'

export type PauseWave = WaveformData & { startSec: number; bucketSec: number }
export type PauseSamples = { rate: number; pcm: Float32Array }
