/**
 * 识别一条素材（或片段）之前，决定**怎么抽帧**：按句子（口播）还是按间隔。
 *
 * 镜头基本不切的口播，每秒抽一帧几十上百张几乎都是同一个人坐在同一个地方 —— 图片 token 全浪费在重复画面上。
 * 这种素材改成：本地转写（免费，不花 token）拿带时间戳的句子，每句抽 1–3 帧，台词一起交给画面理解模型。
 *
 * 判成口播要同时满足（「识别方式 = 自动」时）：
 * 1. 是有声音的视频，而且超过 3 秒；
 * 2. **画面基本不切**：只解关键帧量一遍画面变化（main/visualProbe.ts，1–2 秒、不花 token），
 *    关键帧 scene 分数中位数 ≤ 0.06，硬切每分钟不超过 2 个；
 * 3. **一直有人在说话**：转写出来的句子覆盖这一段 ≥ 35%。
 *    素材已经转写过就直接用；没转写过、而且 30 秒到 20 分钟之间的才自动转写
 *    （短素材多半是空镜，挨个转写只会拖慢批量识别；太长的转写要好几分钟，让模型先 transcribe_media）。
 *
 * 「识别方式 = 有人声就按句子」跳过第 2 条、不管多短都转写；「一律按间隔」不走这里的判断。
 * 判断结果按素材路径缓存在内存里（同一次启动里同一条素材不重复量、不重复转写）。
 */
import type { Asset } from '@kb/project-schema'
import { previewLog } from '@kb/preview-engine'
import { useEditor } from '../store'
import { transcribeOne } from './asrQueue'
import {
  SHORT_CLIP_SEC,
  planFrames,
  planSentenceFrames,
  planSingleFrame,
  speechCoverage,
  transcriptSentences,
  type FramePlan,
  type FrameSamplingSettings
} from './frameSampling'

/** 自动模式下，没转写过的素材至少这么长才自动转写去判断是不是口播 */
export const TALKING_AUTO_TRANSCRIBE_SEC = 30
/** 自动模式下，超过这么长的不在识别时顺手转写（本地转写一小时的素材要好几分钟，识别会被拖住）：先 transcribe_media 再识别 */
const TALKING_AUTO_TRANSCRIBE_MAX_SEC = 1200
/** 说话覆盖率到这个才算口播 */
const SPEECH_COVERAGE_MIN = 0.35
/** 画面变化：关键帧 scene 分数中位数上限 / 每分钟硬切上限 */
const STATIC_MEDIAN_MAX = 0.06
const STATIC_CUTS_PER_MIN_MAX = 2

type Visual = { static: boolean; note: string }
const visualCache = new Map<string, Visual>()
/** 转写过但没人声的素材（不重复转写） */
const silentAssets = new Set<string>()

async function visualOf(asset: Asset): Promise<Visual> {
  const key = asset.path
  const hit = visualCache.get(key)
  if (hit) return hit
  let visual: Visual
  try {
    const probe = await window.desktop.probeVisualChange({ path: asset.path, maxSec: 600 })
    if (!probe.ok || probe.keyframes < 2) {
      visual = { static: false, note: `量不出画面变化（${probe.message}），按间隔抽` }
    } else {
      const minutes = Math.max(0.5, probe.spanSec / 60)
      const cutsPerMin = probe.cuts.length / minutes
      const still = probe.median <= STATIC_MEDIAN_MAX && cutsPerMin <= STATIC_CUTS_PER_MIN_MAX
      visual = {
        static: still,
        note: still
          ? `画面基本不切（关键帧变化中位 ${probe.median.toFixed(3)}，硬切 ${probe.cuts.length} 个）`
          : `画面在变（关键帧变化中位 ${probe.median.toFixed(3)}，硬切 ${probe.cuts.length} 个 / ${probe.spanSec.toFixed(0)} 秒）`
      }
    }
  } catch (error) {
    visual = { static: false, note: `量不出画面变化（${error instanceof Error ? error.message : String(error)}），按间隔抽` }
  }
  visualCache.set(key, visual)
  return visual
}

export type SamplingDecision = FramePlan & {
  /** 为什么这样抽（给模型 / 日志看） */
  why: string
  /** 这一段的全文台词（按句子抽时才有，截到 600 字），一起交给画面理解模型 */
  transcriptText?: string
  /** 这次为了判断顺手转写了 */
  transcribed?: boolean
}

/**
 * 给素材（或片段对应的那一截）定抽帧方案。
 *
 * @param range 片段在素材里的起止秒；不传 = 整条素材
 * @param options.maxFrames 这次调用另给的上限（比设置更小时生效）
 * @param options.allowTranscribe 允许为了判断去跑转写（默认 true）
 */
export async function planAssetFrames(
  asset: Asset,
  settings: FrameSamplingSettings,
  range?: { startSec: number; endSec: number },
  options: { maxFrames?: number; allowTranscribe?: boolean } = {}
): Promise<SamplingDecision> {
  const startSec = Math.max(0, range?.startSec ?? 0)
  const endSec = Math.max(startSec + 0.04, range?.endSec ?? Math.max(0.04, asset.durationSec ?? 0))
  const duration = endSec - startSec
  if (asset.kind === 'image') return { ...planSingleFrame(duration, { still: true }), why: '图片' }
  if (duration <= SHORT_CLIP_SEC) return { ...planSingleFrame(duration, { startSec }), why: `不超过 ${SHORT_CLIP_SEC} 秒` }
  const interval = (why: string): SamplingDecision => ({ ...planFrames(duration, settings, { startSec, maxFrames: options.maxFrames }), why })
  const mode = settings.analysisMode
  if (mode === 'interval') return interval('设置是一律按间隔抽')
  if (asset.kind !== 'video' || !asset.hasAudio) return interval('没有声音，不可能是口播')

  // ① 画面切不切（只有自动模式看）
  let visualNote = ''
  if (mode === 'auto') {
    const visual = await visualOf(asset)
    visualNote = visual.note
    if (!visual.static) return interval(visual.note)
  }

  // ② 有没有人在说话：要转写
  let current = useEditor.getState().project.assets.find((item) => item.id === asset.id) ?? asset
  let transcribed = false
  if (!current.transcript?.words.length) {
    const total = asset.durationSec ?? 0
    const longEnough = total >= TALKING_AUTO_TRANSCRIBE_SEC
    const tooLong = total > TALKING_AUTO_TRANSCRIBE_MAX_SEC
    const allowed =
      options.allowTranscribe !== false && !silentAssets.has(asset.path) && (mode === 'sentence' || (longEnough && !tooLong))
    if (!allowed) {
      return interval(
        silentAssets.has(asset.path)
          ? '之前转写过，没有人声'
          : mode === 'auto' && !longEnough
            ? `${visualNote ? `${visualNote}，但` : ''}没转写过、不到 ${TALKING_AUTO_TRANSCRIBE_SEC} 秒，按空镜处理`
            : mode === 'auto' && tooLong
              ? `${visualNote ? `${visualNote}，但` : ''}素材超过 ${TALKING_AUTO_TRANSCRIBE_MAX_SEC / 60} 分钟、还没转写：先 transcribe_media，再识别就会按句子抽`
              : '没有转写'
      )
    }
    const message = await transcribeOne(current)
    current = useEditor.getState().project.assets.find((item) => item.id === asset.id) ?? current
    transcribed = true
    if (!current.transcript?.words.length) {
      silentAssets.add(asset.path)
      previewLog.log('agent', 'info', '识别前转写：没有人声或转写失败，按间隔抽帧', { 素材: asset.name, 结果: message.slice(0, 120) })
      return interval(`转写后没有人声（${message.slice(0, 60)}）`)
    }
  }
  const transcript = current.transcript
  if (!transcript) return interval('没有转写')
  const fromMs = startSec * 1000
  const toMs = endSec * 1000
  const sentences = transcriptSentences(transcript, fromMs, toMs)
  const coverage = speechCoverage(sentences, fromMs, toMs)
  if (!sentences.length || coverage < SPEECH_COVERAGE_MIN) {
    return interval(`说话只占 ${Math.round(coverage * 100)}%（不到 ${Math.round(SPEECH_COVERAGE_MIN * 100)}%），不算口播`)
  }
  const plan = planSentenceFrames(sentences, { startSec, endSec }, settings, { maxFrames: options.maxFrames })
  const fullText = sentences.map((item) => item.text).join('')
  return {
    ...plan,
    why: `${visualNote ? `${visualNote}，` : ''}说话占 ${Math.round(coverage * 100)}%，按口播处理${transcribed ? '（为此在本地转写了一遍，没花 token）' : ''}`,
    transcriptText: [...fullText].length > 600 ? `${[...fullText].slice(0, 600).join('')}…` : fullText,
    transcribed
  }
}
