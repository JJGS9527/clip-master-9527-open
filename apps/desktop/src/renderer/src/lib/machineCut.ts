import { clipDurationFrames, type Asset, type Clip } from '@kb/project-schema'
import { toolEditor as useEditor } from '../store'
import { useSettings } from '../store/settingsStore'
import {
  DEFAULT_CUT_DOCTRINE,
  ampToDb,
  breathKindFromDuration,
  hasAudibleContent,
  noiseFloorDb,
  pickRoomTone,
  planCuts,
  scanSilenceSpans,
  silenceGates,
  type BreathKind,
  type CutDoctrine,
  type CutPlan,
  type SilenceSpan
} from './cutDoctrine'
import { desktopCall, uiAction, uiFail, uiWarn } from './uiLog'

/**
 * 机器剪气口：**不用 AI、不用转写**，直接看音频波形找静默段剪掉。
 * 和「AI 语境剪辑」（转写 + 理解气口/口误/重复）是两条独立的路子：
 * 机剪谁都能用、快；语境剪更聪明，但需要转写与模型判断。
 *
 * 判定规则全部在 `cutDoctrine.ts` 里，和转写粗剪那条路共用 —— 两条路算出来的
 * 气口长度必须一致，否则用户换一条路重剪会得到完全不同的节奏。
 */

export type SilenceRange = { startMs: number; endMs: number }

export type MachineCutOptions = {
  /** 连续静默超过这个秒数才算气口（默认取设置里的静默阈值） */
  minSilenceSec?: number
  /** 覆盖部分剪辑准则，其余取默认值 */
  doctrine?: Partial<CutDoctrine>
  /** 波形分辨率：每秒多少个采样点。默认由 `doctrine.windowSec` 推出 */
  bucketsPerSec?: number
  /**
   * 语义级别判定。给了转写就能按标点判气口级别，没给就按静默长度猜。
   * 返回 `null` = 这个气口受保护，不要剪。
   */
  classify?: (span: SilenceSpan) => BreathKind | null
  /** 拿到这次的判定结果（几刀、几处正常换气没动），工具回报用 */
  onPlan?: (plan: CutPlan) => void
}

/** 波形分析的中间结果，判定与诊断都要用 */
export type WaveformProbe = {
  /** 每桶电平（线性幅度）。优先用 RMS，没有就退回峰值 */
  levels: number[]
  /** 峰值序列，判「静默段里有没有笑声/叹气」要用它 */
  peaks: number[]
  bucketSec: number
  floorDb: number
  gates: { enterAmp: number; exitAmp: number; gateDb: number }
}

/**
 * 这条素材是**合成**出来的吗（TTS 配音 / AI 配乐 / AI 音效）？
 *
 * 合成音频不该跑机剪。理由不是「效果不好」，而是它**根本没有废气口**：
 * TTS 的停顿是模型按标点和语气标签演出来的，是内容的一部分。拿静默门限去剪它，
 * 剪掉的正是作者用 `[停顿]`、省略号写进文本里的那些设计。
 *
 * 真正要调 TTS 节奏的地方是**合成之前的文本**，不是合成之后的波形。
 */
export function isSynthesizedAsset(asset: Pick<Asset, 'synthesized'> | undefined): boolean {
  return Boolean(asset?.synthesized)
}

/** 合成音频被拒时给用户/模型看的原因。两处调用点共用同一句话 */
export function synthesizedSkipMessage(asset: Pick<Asset, 'synthesized' | 'name'>): string {
  const what =
    asset.synthesized === 'music' ? 'AI 配乐' : asset.synthesized === 'sfx' ? 'AI 音效' : 'TTS 配音'
  return `「${asset.name}」是${what}，不剪气口。合成音频里的停顿是按文本和语气标签演出来的，属于内容；要改节奏请改合成文本（用 [停顿] / [长停顿] / 省略号），重新生成。`
}

/**
 * 从波形算出判定所需的一切：每桶电平、噪底、双门限。
 *
 * 为什么优先用 RMS：噪底是**持续**的能量，而峰值受单个瞬态影响很大 ——
 * 一声桌子响就能把某个桶的峰值顶到很高，用峰值算低分位数会不稳。
 */
export function probeWaveform(
  detail: { peaks: number[]; rms: number[]; durationSec: number },
  clip: Clip,
  fps: number,
  doctrine: CutDoctrine
): WaveformProbe | null {
  const peaks = detail.peaks
  if (peaks.length < 4) return null
  const levels = detail.rms.length === peaks.length ? detail.rms : peaks
  // 用波形自报的音频时长，而不是素材容器时长：两者不一致时（容器里有片头静音、
  // 或者视频比音频长）按容器时长算每桶秒数会让所有切点整体漂移
  const totalSec = detail.durationSec > 0 ? detail.durationSec : 0
  if (totalSec <= 0) return null
  const bucketSec = totalSec / peaks.length

  /**
   * 噪底只在**片段自己的范围**内测。
   *
   * 整条素材测出来的噪底对这一段不一定有代表性：一条 20 分钟的录像里可能有
   * 安静的口播段和嘈杂的现场段，用全局噪底去剪安静段会剪不动。
   */
  const from = Math.max(0, Math.floor(clip.inFrame / fps / bucketSec))
  const to = Math.min(levels.length, Math.ceil(clip.outFrame / fps / bucketSec))
  const window = levels.slice(from, to)
  const floorDb = noiseFloorDb(window.length >= 8 ? window : levels)
  return { levels, peaks, bucketSec, floorDb, gates: silenceGates(floorDb, doctrine) }
}

/**
 * 从波形里找出要剪掉的静默段（返回的是**源素材时间**毫秒）。
 *
 * 三步：噪底 → 带 hysteresis 扫出静默段 → 按语义级别留白算切点。
 */
export function silenceRangesFromWaveform(
  detail: { peaks: number[]; rms: number[]; durationSec: number },
  clip: Clip,
  fps: number,
  options: MachineCutOptions = {}
): SilenceRange[] {
  const doctrine: CutDoctrine = {
    ...DEFAULT_CUT_DOCTRINE,
    ...options.doctrine,
    minSilenceSec: Math.max(
      0.08,
      options.minSilenceSec ??
      options.doctrine?.minSilenceSec ??
      useSettings.getState().ai.silenceSec ??
      DEFAULT_CUT_DOCTRINE.minSilenceSec
    )
  }
  const inSec = clip.inFrame / fps
  const outSec = clip.outFrame / fps
  if (outSec <= inSec) {
    uiWarn('machineCut', '片段区间非法，不做剪辑', { inSec, outSec, clipId: clip.id })
    return []
  }
  const probe = probeWaveform(detail, clip, fps, doctrine)
  if (!probe) {
    uiWarn('machineCut', '波形点数不足或音频时长为 0，不做剪辑', {
      波形点数: detail.peaks.length,
      音频秒: detail.durationSec,
      clipId: clip.id
    })
    return []
  }
  if (probe.floorDb <= -119) {
    // 整段数字绝对静音：不是「没气口」，是这条音频没内容
    uiWarn('machineCut', '整段静音，无法判定气口', { clipId: clip.id })
    return []
  }

  const spans = scanSilenceSpans(probe.levels, probe.bucketSec, probe.gates)

  /**
   * 默认的语义判定：按静默长度猜级别，但**先排除有可闻内容的段**。
   *
   * 笑声、叹气、吸气的电平高于噪底但低于说话，会被门限判成「静默」。
   * 剪掉它们听起来像被掐了一下 —— 那是表达，不是废料。
   */
  const classify =
    options.classify ??
    ((span: SilenceSpan): BreathKind | null => {
      if (hasAudibleContent(probe.peaks, probe.bucketSec, span, probe.floorDb)) return null
      return breathKindFromDuration(span.toSec - span.fromSec, doctrine)
    })

  const plan = planCuts({ silences: spans, inSec, outSec, fps, doctrine, classify })
  options.onPlan?.(plan)

  // 判定参数 + 结果一起记：「为什么没剪掉 / 剪太多」都要靠这几个数字调
  uiAction('machineCut', '静默段判定完成', {
    clipId: clip.id,
    噪底dB: Number(probe.floorDb.toFixed(1)),
    门限dB: Number(probe.gates.gateDb.toFixed(1)),
    退出门限dB: Number((probe.gates.gateDb - doctrine.hysteresisDb).toFixed(1)),
    最短静默秒: doctrine.minSilenceSec,
    留白帧: doctrine.residualFrames,
    最小下刀帧: doctrine.minCutFrames,
    波形点数: probe.levels.length,
    每点毫秒: Number((probe.bucketSec * 1000).toFixed(1)),
    候选静默段: spans.length,
    最终段数: plan.cuts.length,
    正常换气没动: plan.natural,
    合计剪掉秒: plan.savedSec,
    // 没剪的原因只留前几条，否则长素材会把日志刷爆
    没剪的: plan.skipped.slice(0, 8)
  })
  return plan.cuts.map((cut) => ({ startMs: cut.startMs, endMs: cut.endMs }))
}

/**
 * 读波形 → 算出静默段（不改时间线），给按钮和 AI 工具共用。
 *
 * @param asset 传了就会挡掉合成音频（TTS / AI 配乐 / AI 音效不剪气口）
 */
export async function collectSilenceRanges(
  clip: Clip,
  assetPath: string,
  assetDurationSec: number,
  options: MachineCutOptions = {},
  asset?: Pick<Asset, 'synthesized' | 'name'>
): Promise<{ ok: boolean; message: string; ranges: SilenceRange[]; skipped?: 'synthesized' }> {
  if (asset && isSynthesizedAsset(asset)) {
    const message = synthesizedSkipMessage(asset)
    uiAction('machineCut', '合成音频跳过机剪', { clipId: clip.id, 来源: asset.synthesized })
    return { ok: false, message, ranges: [], skipped: 'synthesized' }
  }
  const fps = Math.max(1, useEditor.getState().project.fps)
  const doctrine = { ...DEFAULT_CUT_DOCTRINE, ...options.doctrine }
  /**
   * 桶数由窗长推出，而不是写死 40/秒。
   *
   * 25ms 一个桶对语音太粗：一个气口只有 8–12 个桶，边界量化误差就有半个桶。
   * 语音 VAD 的常规窗长是 10–20ms，这里默认 12ms（约 83 桶/秒）。
   * 主进程侧有 MAX_BUCKETS = 24000 的硬上限，长素材会自动退化到更粗的分辨率。
   */
  const perSec = Math.max(8, options.bucketsPerSec ?? Math.round(1 / Math.max(0.004, doctrine.windowSec)))
  const buckets = Math.max(400, Math.min(24_000, Math.round(Math.max(1, assetDurationSec) * perSec)))
  let detail: { peaks: number[]; rms: number[]; durationSec: number }
  try {
    detail = await desktopCall('machineCut', 'getWaveformDetail', () =>
      window.desktop.getWaveformDetail(assetPath, buckets)
    )
  } catch (error) {
    const message = uiFail('machineCut', '读音频波形失败', error, { assetPath, buckets })
    return { ok: false, message: `读音频波形失败：${message}`, ranges: [] }
  }
  if (!detail.peaks.length) {
    // 主进程侧已记了具体原因（没 ffmpeg / 没音轨 / 超时），这里补上是哪个素材
    uiWarn('machineCut', '波形为空，无法机剪', { assetPath, buckets, clipId: clip.id })
    return { ok: false, message: '读不到波形（这段可能是纯画面）', ranges: [] }
  }
  if (detail.peaks.length < buckets * 0.5) {
    // 分辨率被硬上限压掉一半以上：切点精度会下降，用户该知道
    uiWarn('machineCut', '波形分辨率被夹低，气口边界精度下降', {
      请求桶数: buckets,
      实际桶数: detail.peaks.length,
      每点毫秒: Number(((detail.durationSec / detail.peaks.length) * 1000).toFixed(1))
    })
  }
  return { ok: true, message: '', ranges: silenceRangesFromWaveform(detail, clip, fps, options) }
}

/**
 * 对某个片段跑机剪气口（读波形 → 剪掉静默段）。返回可直接展示的结果对象。
 * assetPath = 用来读波形的文件（一般是素材本体或代理）。
 */
export async function machineCutClip(
  clip: Clip,
  assetPath: string,
  assetDurationSec: number,
  options: MachineCutOptions = {},
  asset?: Pick<Asset, 'synthesized' | 'name'>
): Promise<{ ok: boolean; message: string; cutCount: number; removedSec: number }> {
  const fps = Math.max(1, useEditor.getState().project.fps)
  let natural = 0
  const collected = await collectSilenceRanges(clip, assetPath, assetDurationSec, { ...options, onPlan: (p) => { natural = p.natural; options.onPlan?.(p) } }, asset)
  if (!collected.ok) return { ok: false, message: collected.message, cutCount: 0, removedSec: 0 }
  const ranges = collected.ranges
  if (!ranges.length) {
    // 「点了机剪没动静」：确实没有够剪的气口。上面那条判定日志里有具体数字
    uiWarn('machineCut', '没有够剪的气口，不做改动', {
      clipId: clip.id,
      静默阈值秒: options.minSilenceSec ?? useSettings.getState().ai.silenceSec
    })
    return { ok: true, message: `这段说话已经流畅：${natural} 处停顿都在正常换气范围内（或是受保护的表演停顿），不需要剪气口`, cutCount: 0, removedSec: 0 }
  }
  const removedSec = ranges.reduce((sum, range) => sum + (range.endMs - range.startMs) / 1000, 0)
  const result = await useEditor.getState().removeTalkingRanges(clip.id, ranges)
  if (!result.ok) {
    // 判定出了段但 store 拒绝执行（轨道锁定 / 范围不在片段内）
    uiWarn('machineCut', `判定出 ${ranges.length} 段但没能应用：${result.message}`, {
      clipId: clip.id,
      段数: ranges.length
    })
  } else {
    uiAction('machineCut', '机剪已应用', {
      clipId: clip.id,
      段数: ranges.length,
      剪掉秒: Number(removedSec.toFixed(2)),
      保留片段数: result.keptClips
    })
  }
  return {
    ok: result.ok,
    message: result.ok
      ? `机剪气口：${ranges.length} 处拖长的停顿剪到自然换气长度，${natural} 处正常换气没动（短了 ${removedSec.toFixed(1)}s，原长 ${(clipDurationFrames(clip) / fps).toFixed(1)}s）`
      : result.message,
    cutCount: ranges.length,
    removedSec: Number(removedSec.toFixed(2))
  }
}

/**
 * 从素材里挑一段最干净的气口，用来当底噪取样。
 *
 * 不改时间线，只返回「取哪一段」。铺设由 `store.addRoomToneLayer` 做。
 *
 * 为什么不需要单独录空场音：被剪掉的那些气口**本身就是完美匹配的底噪** ——
 * 同一支麦、同一个房间、同一个增益。比任何素材库的「环境音」都准。
 */
export async function findRoomTone(
  clip: Clip,
  assetPath: string,
  assetDurationSec: number,
  options: MachineCutOptions & { minToneSec?: number } = {}
): Promise<
  | { ok: true; fromSec: number; toSec: number; peakDb: number; crestDb: number; floorDb: number }
  | { ok: false; message: string }
> {
  const fps = Math.max(1, useEditor.getState().project.fps)
  const doctrine: CutDoctrine = { ...DEFAULT_CUT_DOCTRINE, ...options.doctrine }
  const perSec = Math.max(8, options.bucketsPerSec ?? Math.round(1 / Math.max(0.004, doctrine.windowSec)))
  const buckets = Math.max(400, Math.min(24_000, Math.round(Math.max(1, assetDurationSec) * perSec)))
  let detail: { peaks: number[]; rms: number[]; durationSec: number }
  try {
    detail = await desktopCall('machineCut', 'getWaveformDetail', () =>
      window.desktop.getWaveformDetail(assetPath, buckets)
    )
  } catch (error) {
    const message = uiFail('machineCut', '读音频波形失败', error, { assetPath, buckets })
    return { ok: false, message: `读音频波形失败：${message}` }
  }
  if (!detail.peaks.length) return { ok: false, message: '读不到波形（这段可能是纯画面）' }
  const probe = probeWaveform(detail, clip, fps, doctrine)
  if (!probe) return { ok: false, message: '波形点数不足，取不到底噪' }
  /**
   * 取样**不限制在片段范围内**：片段头尾之外的静默往往更长更干净
   * （录制开始前、结束后的空场），正是最理想的底噪来源。
   */
  const spans = scanSilenceSpans(probe.levels, probe.bucketSec, probe.gates)
  const picked = pickRoomTone(
    probe.levels,
    probe.peaks,
    probe.bucketSec,
    spans,
    options.minToneSec ?? 0.35
  )
  if (!picked) {
    return {
      ok: false,
      message: `这条素材里找不到够长够干净的静默段（至少 ${options.minToneSec ?? 0.35}s）。可以让用户单独录 10 秒空场音再导入。`
    }
  }
  uiAction('machineCut', '底噪取样已选定', {
    clipId: clip.id,
    区间: `${picked.fromSec.toFixed(2)}–${picked.toSec.toFixed(2)}s`,
    时长秒: Number((picked.toSec - picked.fromSec).toFixed(2)),
    峰值dB: picked.peakDb,
    波峰因数dB: picked.crestDb,
    噪底dB: Number(probe.floorDb.toFixed(1)),
    候选数: spans.length
  })
  return {
    ok: true,
    fromSec: picked.fromSec,
    toSec: picked.toSec,
    peakDb: picked.peakDb,
    crestDb: picked.crestDb,
    floorDb: Number(probe.floorDb.toFixed(1))
  }
}

/** 诊断用：把噪底与门限算出来给 UI / 日志看，不做任何剪辑 */
export function describeGates(
  detail: { peaks: number[]; rms: number[]; durationSec: number },
  clip: Clip,
  fps: number,
  doctrine: CutDoctrine = DEFAULT_CUT_DOCTRINE
): { floorDb: number; gateDb: number; peakDb: number } | null {
  const probe = probeWaveform(detail, clip, fps, doctrine)
  if (!probe) return null
  const peak = probe.peaks.reduce((max, value) => Math.max(max, value), 0)
  return {
    floorDb: Number(probe.floorDb.toFixed(1)),
    gateDb: Number(probe.gates.gateDb.toFixed(1)),
    peakDb: Number(ampToDb(peak).toFixed(1))
  }
}
