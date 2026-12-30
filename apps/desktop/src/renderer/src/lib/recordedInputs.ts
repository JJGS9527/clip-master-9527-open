import type { Asset } from '@kb/project-schema'
import type { AgentToolResult } from './agentTools'

type Result = { ids?: string[]; error?: string }
type Run = (name: string, args: string) => Promise<AgentToolResult>

/**
 * A supplied list is an explicit alternative to synthesis. Validate every entry
 * before creating any tracks. Never quietly fall back to a billable call.
 * Repeated IDs are valid (e.g. a recurring character or a repeated phrase).
 */
export function mediaSequence(
  assets: readonly Asset[], args: Record<string, unknown>, name: 'narrationAssetIds' | 'narrationAssetId' | 'imageAssetIds',
  count: number, requireTranscript = false
): Result {
  if (args[name] === undefined) return {}
  const values = name === 'narrationAssetId' ? [args[name]] : args[name]
  const kind = name === 'imageAssetIds' ? 'image' : 'audio'
  if (!Array.isArray(values) || values.length !== count)
    return { error: `${name} 需要按顺序提供 ${count} 个素材 ID` }
  const byId = new Map(assets.map((a) => [a.id, a]))
  const ids: string[] = []
  for (const [index, value] of values.entries()) {
    const id = typeof value === 'string' ? value.trim() : ''
    const a = byId.get(id)
    const entry = name === 'narrationAssetId' ? name : `${name} 第 ${index + 1} 项`
    if (!a || a.kind !== kind || (kind === 'audio' && !(Number.isFinite(a.durationSec) && a.durationSec > 0))) {
      return { error: `${entry} 要用当前工程已导入的${kind === 'audio' ? '有效音频' : '图片'}素材 ID` }
    }
    if (requireTranscript && !a.transcript?.words?.some((w) => w.word.trim() && w.startMs >= 0 && w.endMs > w.startMs))
      return { error: `${entry} 缺少词级时间戳，请先对录音执行 transcribe_media` }
    ids.push(id)
  }
  return { ids }
}

export async function placeRecording(run: Run, assetId: string, startFrame: number): Promise<Record<string, unknown>> {
  const placed = await run('place_asset', JSON.stringify({ assetId, startFrame, mode: 'at', audioRole: 'voice' }))
  let data: Record<string, unknown> | null = null
  try {
    data = JSON.parse(placed.content)
  } catch {
    return { ok: false, message: placed.content.slice(0, 200) || '放置录音时返回内容为空' }
  }
  if (!data?.clipId || data.ok === false) return { ok: false, message: data?.message || '录音片段放置失败' }
  return { ...data, assetId, 用的模型: '工程内录音' }
}
