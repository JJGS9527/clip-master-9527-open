export type BlockSkinPreset = 'female' | 'male'
export const BLOCK_EMOTIONS = ['neutral', 'happy', 'laugh', 'sad', 'surprised', 'angry', 'think', 'shy'] as const
export type BlockEmotion = (typeof BLOCK_EMOTIONS)[number]
export const BLOCK_GESTURES = ['wave', 'nod', 'shake', 'think', 'cheer', 'shrug', 'point', 'bow', 'clap', 'heart'] as const
export type BlockGesture = (typeof BLOCK_GESTURES)[number]
