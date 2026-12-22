import { previewLog } from '@kb/preview-engine'
import type { AgentToolResult } from './agentTools'
import { cancelTimelineRecording, lastTimelineRecording, recordScreenArea, recordTimelinePlayback, startTimelineRecording, stopTimelineRecording, timelineRecordingActive, type TimelineRecording } from './timelineRecorder'

type Raw = Record<string, unknown>

function captureOptions(args: Raw) {
  const q = str(args.quality) || 'source'
  if (q !== 'source' && q !== '1080' && q !== '720') throw Error('录屏清晰度请用 source、1080 或 720')
  const fps = num(args.fps) ?? 30
  if (fps !== 30 && fps !== 60) throw Error('录屏帧率请选择 30 或 60')
  return { quality: q as 'source' | '1080' | '720', fps }
}

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })

const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined)

const r2 = (v: number): number => Math.round(v * 100) / 100

async function recordTool(args: Raw): Promise<AgentToolResult> {
  const action = str(args.action) || 'status'
  if (action === 'start') {
    const r = await startTimelineRecording({ fit: args.fit !== false, ...captureOptions(args) })
    return json({
      ok: r.ok,
      capture: r.capture,
      message: r.ok
        ? `${r.message}。现在开始剪辑（按任务选择合适的工具或技能），剪完调 record_timeline action:"stop"；时间线会一直自动缩放到铺满面板`
        : r.message
    })
  }
  if (action === 'stop') {
    const r = await stopTimelineRecording({ sweepSec: num(args.sweepSec) ?? 3 })
    if (!r.ok) return fail(r.message)
    return json({
      ok: true,
      message: `时间线录屏已保存并导入素材库：「${r.recording.name}」（${r.recording.durationSec.toFixed(1)} 秒）。可将返回的 recording 作为 assetId，调用 place_asset 放到指定时间线`,
      recording: r.recording.assetId,
      capture: r.recording.capture,
      剪的那条时间线: r.recording.timelineId
    })
  }
  if (action === 'playback') {
    const r = await recordTimelinePlayback(str(args.timelineId) || undefined, captureOptions(args))
    if (!r.ok) return fail(r.message)
    return json({
      ok: true,
      message: `回放录制好了（同步模式）：「${r.recording.name}」，录屏第 ${r.recording.offsetSec.toFixed(2)} 秒 = 时间线 0 秒。可用 place_asset 添加录屏，按上述时间差对齐`,
      recording: r.recording.assetId,
      capture: r.recording.capture,
      剪的那条时间线: r.recording.timelineId
    })
  }
  if (action === 'cancel') return json({ ok: await cancelTimelineRecording(), message: '已取消，这一段录屏没保存' })
  const on = timelineRecordingActive()
  const brief = (r: TimelineRecording | null): Raw | undefined => (r ? { assetId: r.assetId, name: r.name, capture: r.capture, 秒: r2(r.durationSec), 剪的那条时间线: r.timelineId } : undefined)
  return json({
    ok: true,
    capture: on?.capture,
    录制中: on ? `是，已录 ${on.elapsedSec.toFixed(1)} 秒` : '否',
    同步模式录屏: brief(lastTimelineRecording('sync')) ?? '没有',
    过程模式录屏: brief(lastTimelineRecording('process')) ?? '没有'
  })
}

async function screenTool(args: Raw): Promise<AgentToolResult> {
  const area = str(args.area)
  const action = str(args.action)
  const r = await recordScreenArea({
    ...captureOptions(args),
    area: area === 'timeline' || area === 'preview' || area === 'window' ? area : undefined,
    action: action === 'play' || action === 'sweep' || action === 'still' ? action : undefined,
    seconds: num(args.seconds),
    fromSec: num(args.fromSec),
    toSec: num(args.toSec),
    timelineId: str(args.timelineId) || undefined
  })
  if (!r.ok) return fail(r.message)
  return json({
    ok: true,
    message: `软件录屏好了，进了素材库：「${r.recording.name}」（${r.recording.durationSec.toFixed(1)} 秒）。当 B-roll 用：便利签风格的 rec 步骤 materials:[这个 id]`,
    assetId: r.recording.assetId,
    capture: r.recording.capture,
    秒: r2(r.recording.durationSec)
  })
}

export const RECORD_TOOL_NAMES: ReadonlySet<string> = new Set(['record_timeline', 'record_screen'])

export async function runRecordTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  try {
    if (name === 'record_timeline') return await recordTool(args)
    if (name === 'record_screen') return await screenTool(args)
    return null
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    previewLog.error('agent', name + ' 失败', { message })
    return fail(name + ' 失败，' + message)
  }
}
