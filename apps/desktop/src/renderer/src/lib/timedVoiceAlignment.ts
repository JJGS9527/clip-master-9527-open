import type { AssetTranscript } from '@kb/project-schema'
import type { VoiceTiming } from '../../../shared/voiceTiming'
import { alignTextToWords, splitTextToCues, splitTranscriptToCues, type SplitWord, type SubtitleCue } from './subtitleSplit'

/** 按录音实测边界分别对齐。整段识别遇到长静音时可能产生重复词，不能让它们拖动下一句。 */
export function alignTimedVoice(timing: VoiceTiming, language: string, asr?: AssetTranscript) {
  const words: SplitWord[] = []
  const cues: SubtitleCue[] = []
  const fallbackLines: number[] = []
  const input = (asr?.words ?? []).filter((w) => w.endMs > w.startMs)
    .map((w) => ({ ...w, mid: (w.startMs + w.endMs) / 2 })).sort((a, b) => a.mid - b.mid)
  let cursor = 0
  const segments = timing.takes.map(({ line, text, speechStartMs: startMs, speechEndMs: endMs }) => {
    const row: SplitWord[] = []
    while (cursor < input.length && input[cursor].mid < endMs) {
      const w = input[cursor++]
      if (w.mid >= startMs) row.push({ word: w.word, startMs: Math.max(startMs, w.startMs), endMs: Math.min(endMs, w.endMs) })
    }
    const aligned = row.length ? alignTextToWords(text, row) : null
    if (aligned) {
      for (const w of aligned) {
        w.startMs = Math.max(startMs, Math.min(w.startMs, endMs))
        w.endMs = Math.max(w.startMs, Math.min(w.endMs, endMs))
        words.push(w)
      }
    } else {
      fallbackLines.push(line)
    }
    // 未识别出的句子用已知原文与句界分字幕，不把估算的字时刻写回转录。
    const parts = aligned ? splitTranscriptToCues(aligned) : splitTextToCues(text, startMs, endMs - startMs)
    for (const cue of parts) {
      const from = Math.max(startMs, cue.startMs)
      const to = Math.min(endMs, cue.endMs)
      if (to > from) cues.push({ text: cue.text, startMs: from, endMs: to })
    }
    return { text, startMs, endMs }
  })
  const transcript: AssetTranscript = {
    version: 1, language, provider: asr?.provider || 'tts', modelId: asr?.modelId || 'timed-voice',
    createdAt: new Date().toISOString(), words, segments
  }
  return { transcript, cues, fallbackLines, segments }
}

/** 只保留完整落在有声区间的帧，防止普通字幕的最短时长把字拖进留白。 */
export function timedCueFrames(cues: SubtitleCue[], clip: { startFrame: number; inFrame: number; outFrame: number }, fps: number) {
  const offset = clip.startFrame - clip.inFrame
  const end = offset + clip.outFrame
  let next = clip.startFrame
  return cues.flatMap((cue) => {
    const startFrame = Math.max(next, offset + Math.ceil(cue.startMs * fps / 1000))
    const until = Math.min(end, offset + Math.floor(cue.endMs * fps / 1000))
    if (until <= startFrame) return []
    next = until
    return [{ text: cue.text, startFrame, durationFrames: until - startFrame }]
  })
}
