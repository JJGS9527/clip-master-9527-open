import { BUILTIN_DOC_CATALOG } from '@kb/preview-engine'
import type { TranscriptWord } from '@kb/project-schema'
import { SUBTITLE_MAX_CHARS, SUBTITLE_MIN_CHARS, splitTranscriptToCues } from './subtitleSplit'
import { msToFrame } from './talkingCuts'

type CatalogEntry = { id: string; name: string; use?: string }

/** 内置包装组件（kb- 系列）→ 精选清单的一条：带上「什么时候用」，AI 不用再逐个查 */
function builtinEntries(kind: 'motion' | 'sticker'): CatalogEntry[] {
  return BUILTIN_DOC_CATALOG.filter((item) => item.kind === kind).map((item) => ({ id: item.id, name: item.name, use: item.note }))
}

/**
 * 口播常用包装的精选子集（`list_packaging` 不带 kind 时返回，给 AI 当起点）。
 *
 * 动效和贴纸两栏直接取内置组件库（preview-engine 的 builtinDocs，全部是 MotionDoc 写的 kb- 系列），
 * 用 getter 现取：组件库在 preview-engine 模块加载时装好，这里不复制一份，增删组件不用回头改。
 */
export const PACKAGING_CATALOG: { readonly motions: CatalogEntry[]; effects: CatalogEntry[]; readonly stickers: CatalogEntry[] } = {
  get motions() {
    return builtinEntries('motion')
  },
  get stickers() {
    return builtinEntries('sticker')
  },
  effects: [
    { id: 'fx-punchzoom', name: '卡点冲击' },
    { id: 'fx-beatzoom', name: '卡点缩放' },
    { id: 'fx-dynazoom', name: '动态推进' },
    { id: 'fx-focuslines', name: '集中线' },
    { id: 'fx-flashwhite', name: '闪白' },
    { id: 'fx-redflash', name: '警示红闪' },
    { id: 'fx-goldflash', name: '金句闪' },
    { id: 'fx-sidefade', name: '两侧压暗' },
    { id: 'fx-letterboxth', name: '口播宽银幕' },
    { id: 'fx-softpulse', name: '呼吸光晕' },
    { id: 'fx-scanbar', name: '扫描条' },
    { id: 'fx-nudgezoom', name: '轻推近' },
    { id: 'fx-snapzoom', name: '快推回' },
    { id: 'fx-cornerburn', name: '四角压暗' },
    { id: 'fx-impactflash', name: '冲击闪环' },
    { id: 'fx-rgbglitch', name: 'RGB故障闪' },
    { id: 'fx-splitwipe', name: '中缝开幕' },
    { id: 'fx-colwipe', name: '竖条擦开' },
    { id: 'fx-papergrain', name: '纸感颗粒' },
    { id: 'fx-softiris', name: '圆形压暗' },
    { id: 'fx-beatdim', name: '卡点压暗' },
    { id: 'fx-split-head-br', name: '右下圆头像' },
    { id: 'fx-split-head-bl', name: '左下圆头像' },
    { id: 'fx-split-head-tr', name: '右上圆头像' },
    { id: 'fx-split-head-tl', name: '左上圆头像' },
    { id: 'fx-split-head-left', name: '左侧圆头像' },
    { id: 'fx-split-head-right', name: '右侧圆头像' },
    { id: 'fx-split-head-bottom', name: '底中圆头像' },
    { id: 'fx-split-head-top', name: '顶中圆头像' },
    { id: 'fx-split-head-center', name: '中心圆头像' },
    { id: 'fx-split-head-duo', name: '头像双素材' },
    { id: 'fx-split-head-strip', name: '头像胶片条' },
    { id: 'fx-split-head-mag', name: '头像杂志页' },
    { id: 'fx-split-head-cap', name: '头像底栏' },
    { id: 'fx-split-head-rect-br', name: '右下方窗' },
    { id: 'fx-split-head-capsule', name: '胶囊头像' },
    { id: 'fx-split-head-diamond', name: '菱形头像' },
    { id: 'fx-split-head-fade-bottom', name: '底部渐隐' },
    { id: 'fx-split-head-grad-split', name: '上下柔分' },
    { id: 'fx-split-head-slide-down', name: '人物下滑' },
    { id: 'fx-split-head-push-down', name: '上插素材' },
    { id: 'fx-split-head-dock-bottom', name: '底栏滑入' },
    { id: 'fx-split-head-peek-in', name: '圆头滑入' },
    { id: 'fx-split-head-insert-bar', name: '顶条插入' },
    { id: 'fx-split-head-multi-top3', name: '顶三错开推入' },
    { id: 'fx-split-head-multi-side3', name: '右侧三卡错开' },
    { id: 'fx-split-head-multi-mag', name: '杂志三卡错开' },
    { id: 'fx-split-head-multi-quad', name: '四角错开推入' },
    { id: 'fx-split-head-multi-tiles', name: '四格顶栏错开' }
  ]
}

export type PhraseCue = {
  text: string
  startMs: number
  endMs: number
}

/**
 * 转写词 → 字幕 / 短语。
 *
 * 实现交给 `subtitleSplit`：按标点和停顿分句、在**词边界**上断行，每条默认 5–11 字，
 * 不会把「粉底液」切成「粉底｜液」。旧实现是逐词累加到 14 字就硬切，竖屏里一行放不下、
 * 渲染时折成两行，还经常把一个词从中间劈开。
 *
 * @param maxChars 每条最多几个字（按显示宽度算，英文字母约半个字）
 * @param minChars 每条尽量不少于几个字（碎句会和相邻句合并）
 */
import {semanticCues} from './visual/semanticRhythm'
import { spaceSpeech } from './speechWords'
import { splitEnglishTranscriptToCues } from './subtitleSplit'
export function groupTranscriptPhrases(
  words: TranscriptWord[],
  maxChars = SUBTITLE_MAX_CHARS,
  minChars = SUBTITLE_MIN_CHARS,
  segments?: ReadonlyArray<{ startMs: number }>
): PhraseCue[] {
  const starts=transcriptBreaks(segments)??[]
  if (words.some(t => /[a-z]{2,}/iu.test(t.word)) && !words.some(t => /[\p{Script=Han}\p{Script=Katakana}\p{Script=Hiragana}\p{Script=Hangul}]/u.test(t.word))) {
    return splitEnglishTranscriptToCues(words, Math.round(maxChars * 2))
  }
  const raw=splitTranscriptToCues(spaceSpeech(words),{maxChars,minChars:Math.min(minChars,maxChars),breaksMs:starts})
  return semanticCues(words,raw,starts,maxChars,minChars)
}

/**
 * 转写的分句边界（每句开始时间）。识别器的分句是一句一句的（「第一」「别自嗨」各一句），
 * 断字幕时按它切，比只靠停顿准（见 subtitleSplit 的 breaksMs）。
 */
export function transcriptBreaks(segments?: ReadonlyArray<{ startMs: number }>): number[] | undefined {
  if (!segments?.length) return undefined
  return segments.map((segment) => segment.startMs).filter((value) => Number.isFinite(value))
}

/**
 * 一个转写词在这个片段里还剩下的那截（素材毫秒），听不到就 null。
 *
 * 判定按**时长过半**：词有一半以上落在片段的素材范围 [inFrame, outFrame) 里才算这个片段的词，
 * 头尾修到片段边界。以前只看词的开头 —— 气口剪辑的剪点切到词中间时，开头留下、后半截被剪掉的词
 * 照样出字幕；开头被剪掉、后半截留下的词又整个消失。按过半判，同一个词被一刀切成两半时
 * 只会落进其中一段（正好一半一半时归开头那段），不会出两次。
 */
export function keptWordPart(
  word: { startMs: number; endMs: number },
  clip: { inFrame: number; outFrame: number },
  fps: number
): { startMs: number; endMs: number } | null {
  const inMs = (clip.inFrame / fps) * 1000
  const outMs = (clip.outFrame / fps) * 1000
  const start = word.startMs
  const end = Math.max(word.startMs, word.endMs)
  if (end - start < 1) return start >= inMs && start < outMs ? { startMs: start, endMs: end } : null
  const kept = Math.min(end, outMs) - Math.max(start, inMs)
  const dur = end - start
  if (kept * 2 < dur) return null
  // 正好一半：只归词开头所在的那段
  if (kept * 2 === dur && !(start >= inMs && start < outMs)) return null
  return { startMs: Math.max(start, inMs), endMs: Math.min(end, outMs) }
}

/** 片段里听得到的转写词（按 {@link keptWordPart} 判、头尾修到片段边界），保持原顺序 */
export function wordsInClip<W extends { startMs: number; endMs: number }>(
  words: readonly W[],
  clip: { inFrame: number; outFrame: number },
  fps: number
): W[] {
  const out: W[] = []
  for (const word of words) {
    const part = keptWordPart(word, clip, fps)
    if (part) out.push({ ...word, startMs: part.startMs, endMs: part.endMs })
  }
  return out
}

export function sourceMsToTimelineFrame(startMs: number, clipStart: number, clipIn: number, fps: number): number {
  return clipStart + Math.max(0, msToFrame(startMs, fps) - clipIn)
}
