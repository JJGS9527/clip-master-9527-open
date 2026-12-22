export type AudioCppTask = 'gen' | 'tts' | 'asr' | 'sep' | 'vc' | 's2s' | 'vad' | 'align'

/**
 * 一个词（中文是一个字）的对齐结果。
 *
 * 起止是**采样点**而不是秒 —— 引擎的 `--words-out` 就是这么写的
 * （见 audio.cpp 的 app/workflow/file_sink.cpp：
 * `{"start_sample":…,"end_sample":…,"word":…,"confidence":…}`），
 * 换成秒需要知道对应的采样率，所以结果里一并带上 sampleRate。
 */
export type AudioCppWord = {
  word: string
  startSample: number
  endSample: number
  confidence: number
}

export type AudioCppRequest = {
  task: AudioCppTask
  family?: string
  modelId?: string
  text?: string
  audioPath?: string
  voiceRef?: string
  referenceText?: string
  /** TTS 音色：CLI 的 --voice-id（如 Kokoro 的 zf_xiaoxiao） */
  voiceId?: string
  /** TTS 说话人：CLI 的 --speaker（多说话人模型用） */
  speaker?: string
  /** 音色描述：CLI 的 --instruct（Qwen3-TTS 之类） */
  instruct?: string
  /** 语速：CLI 的 --speaking-rate */
  speakingRate?: number
  /** 情感：CLI 的 --emotion */
  emotion?: string
  /** 语言：CLI 的 --language（zh/en/ja/yue…） */
  language?: string
  /** 音高（半音）：CLI 的 --pitch-shift */
  pitchShift?: number
  /** 能量：CLI 的 --energy-scale */
  energyScale?: number
  /** 风格标签：CLI 的 --style-tag key=value（可多条） */
  styleTags?: string[]
  style?: string
  cot?: 'off' | 'full' | 'melody'
  /** 歌词：CLI 的 --lyrics（heartmula / ace_step 用；yue2 的歌词走 text） */
  lyrics?: string
  /** 目标 / 最长秒数（heartmula 的 duration_sec、ace_step 的 --duration-seconds；yue2 换算成 token 走 requestOptions） */
  durationSec?: number
  seed?: number
  steps?: number
  requestOptions?: Record<string, string>
  sessionOptions?: Record<string, string>
}

export type AudioCppResult = {
  ok: boolean
  path?: string
  text?: string
  outputs?: string[]
  message: string
  /** task=align / 带 --words-out 的 asr 才有 */
  words?: AudioCppWord[]
}
