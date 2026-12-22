/**
 * AI 工具 `smart_pause_cut`：「AI 剪气口」给对话里的 AI 用（界面入口是片段右键「AI 剪气口…」，算法在 smartPauseCut.ts）。
 *
 * 先不带 apply 调一次拿清单（不改时间线），再 apply:true 剪掉默认勾的（或 include 指定的序号）。
 * apply 用的是上一次同一片段、同一组选项分析出来的清单：AI 判断每次可能有出入，重新分析会让序号对不上。
 */
import type { AgentToolResult } from './agentTools'
import {
  analyzeSmartPauses,
  applySmartPauses,
  loadSmartPauseOptions,
  normalizeSmartPauseOptions,
  savedSecOf,
  type SmartPauseAnalysis,
  type SmartPauseOptions
} from './smartPauseCut'
import { formatTimecode } from './time'
import { useEditor } from '../store'

export const SMART_PAUSE_TOOL_NAMES = new Set(['smart_pause_cut'])

type Raw = Record<string, unknown>
const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })

const last = new Map<string, { key: string; analysis: SmartPauseAnalysis }>()

function optionsFrom(args: Raw): SmartPauseOptions {
  // 没传的项用用户在弹窗里上次选的（界面和 AI 共用一套偏好）
  const base = loadSmartPauseOptions()
  const pick = <K extends keyof SmartPauseOptions>(key: K): unknown => (args[key] === undefined ? base[key] : args[key])
  return normalizeSmartPauseOptions({
    detect: pick('detect'),
    judge: pick('judge'),
    mode: pick('mode'),
    compressSec: pick('compressSec'),
    minPauseSec: pick('minPauseSec'),
    residualFrames: pick('residualFrames'),
    pace: pick('pace'),
    fillers: pick('fillers'),
    retakes: pick('retakes'),
    autoTranscribe: pick('autoTranscribe')
  })
}

export async function runSmartPauseTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  if (name !== 'smart_pause_cut') return null
  const state = useEditor.getState()
  const clipId = typeof args.clipId === 'string' && args.clipId.trim() ? args.clipId.trim() : state.selectedClipId
  if (!clipId) return json({ ok: false, message: '没给 clipId，也没有选中的片段' })
  const options = optionsFrom(args)
  const key = JSON.stringify(options)
  const fps = state.project.fps
  const clip = state.project.timelines.flatMap((t) => t.clips).find((c) => c.id === clipId)

  let analysis = args.apply === true ? last.get(clipId) : undefined
  if (!analysis || analysis.key !== key || args.reanalyze === true) {
    const res = await analyzeSmartPauses(clipId, options, (text) => useEditor.getState().setStatus(text))
    analysis = { key, analysis: res }
    last.set(clipId, analysis)
  }
  const res = analysis.analysis
  if (!res.ok) return json({ ok: false, message: res.message, 说明: res.notes })

  // 已经流畅（停顿都在正常换气范围内、没有语气词和重来）：明确告诉调用方不用剪、别再重复调
  if (!res.items.length) {
    last.delete(clipId)
    return json({ ok: true, fluent: true, message: res.message, 正常换气: res.natural ?? 0, 说明: res.notes.length ? res.notes : undefined, 下一步: '不需要剪气口，也不要换参数再调一次；直接做下一步（字幕、包装、导出）。用户明确要求更紧凑时才传 pace:"tight"。' })
  }
  const include = Array.isArray(args.include) ? new Set(args.include.map((n) => Number(n)).filter(Number.isFinite)) : null
  const items = res.items.map((item) => ({ ...item, checked: include ? include.has(item.id) : item.checked }))
  const at = (ms: number): string => (clip ? formatTimecode(clip.startFrame + Math.max(0, Math.round((ms / 1000) * fps) - clip.inFrame), fps) : '')

  if (args.apply === true) {
    const applied = await applySmartPauses(clipId, items)
    last.delete(clipId)
    return json({
      ok: applied.ok,
      message: applied.message,
      下一步: '帧号已经全变了；要再剪先重新调一次（不带 apply）拿新清单。最后 check_timeline_health。'
    })
  }
  return json({
    ok: true,
    message: res.message,
    用了: { 找停顿: res.used.detect === 'vocals' ? '分离人声后看波形' : '原声波形', 判断: res.used.judge === 'ai' ? `AI（${res.used.model}）` : '本地规则', 处理: options.mode === 'compress' ? `统一压到 ${options.compressSec}s` : `剪到留几帧（句末 ${options.residualFrames} 帧）`, 有转写: res.used.transcript },
    说明: res.notes.length ? res.notes : undefined,
    默认勾选省秒: Number(savedSecOf(items.filter((i) => i.checked), clipId).toFixed(2)),
    清单: items.slice(0, 120).map((i) => ({
      序号: i.id,
      时间: at(i.spanMs?.from ?? i.startMs),
      类型: i.kind === 'pause' ? '停顿' : i.kind === 'filler' ? '语气词' : '说错重来',
      处理: i.kind === 'pause' ? (i.action === 'cut' ? '剪紧' : i.action === 'loose' ? '留长一点' : '建议保留') : '删',
      默认勾: i.checked,
      风险: i.risk === 'high' ? '高' : undefined,
      原话: i.kind === 'pause' ? `…${i.before}⏸${i.after}…` : `…${i.before}［${i.text}］${i.after}…`,
      剪秒: Number(((i.endMs - i.startMs) / 1000).toFixed(2)),
      理由: i.reason
    })),
    用法: '把清单和省多少秒报给用户；确认后 smart_pause_cut({ clipId, apply: true }) 剪默认勾的，或 include:[序号…] 只剪这些（可以加上复核过的「建议保留」或高风险项）。选项（judge/mode/detect…）要和这次一致。'
  })
}
