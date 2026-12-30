import { getTimeline } from '@kb/project-schema'
import { toolEditor as useEditor } from '../store'
import type { AgentToolResult } from './agentTools'
import { completeAssets } from './completeAsset'
import { toolSignal } from './toolSignal'

type Data = Record<string, unknown>
type Cue = { start: number; end: number; text: string }

export async function runInteriorTool(name: string, args: Data, run: (tool: string, json: string) => Promise<AgentToolResult>): Promise<Data> {
  const initial = useEditor.getState().project
  const inspector = name === 'inspect_interior_cad'
  const source = initial.assets.find(a => a.id === args.renderAssetId)
  const voice = initial.assets.find(a => a.id === args.voiceAssetId)
  const plan = (args.plan ?? {}) as Data
  const mode = inspector ? 'inspect' : args.dryRun ? 'check' : args.sceneOnly || source ? 'build' : 'render'
  const seconds = Number(plan.seconds ?? (args.demo ? (args.evening === true ? 66 : 48) : 30))
  const error = (message: string) => ({ ok: false, message })
  if (!Number.isFinite(seconds) || seconds < 5 || seconds > 120) return error('方案总时长应在 5 至 120 秒之间')
  if (args.renderAssetId && source?.kind !== 'video') return error('请先导入同一方案的 Blender 渲染视频')
  if (args.voiceAssetId && voice?.kind !== 'audio') return error('旁白需要音频素材 ID')
  if (source && Math.abs(source.durationSec - seconds) > .12) return error('已有渲染片长与方案不符，请核对 seconds')
  if (voice && voice.durationSec > seconds + .1) return error('旁白超出镜头总长，请按实测时长调整方案')
  const cues = (args.captions ?? []) as Cue[]
  if (!Array.isArray(cues) || cues.length > 180 || cues.some((c, i) =>
    !c || typeof c.text !== 'string' || !c.text.trim() || !Number.isFinite(c.start) || !Number.isFinite(c.end)
    || c.start < (cues[i - 1]?.end ?? 0) || c.end > seconds || c.end <= c.start)) return error('字幕需按时间排序且不重叠，使用片内秒')
  const id = crypto.randomUUID()
  const signal = toolSignal()
  if (signal?.aborted) return error('已停止')
  const cancel = () => void window.desktop.interiorCancel(id)
  const unsubscribe = window.desktop.onInteriorProgress(p => {
    if (p.id === id) useEditor.getState().setStatus('室内设计 · ' + p.message)
  })
  signal?.addEventListener('abort', cancel, { once: true })
  let result: Data
  try {
    result = await window.desktop.interiorRun({ id, mode, demo: args.demo === true, evening: args.evening === true, dxfPath: args.dxfPath, plan })
  } finally {
    unsubscribe()
    signal?.removeEventListener('abort', cancel)
  }
  if (!result.ok || inspector || args.dryRun || args.sceneOnly) return { ...result, dryRun: mode === 'check' }
  const current = () => useEditor.getState().project
  const same = () => current().activeTimelineId === initial.activeTimelineId && current().fps === initial.fps && !signal?.aborted
  const changed = () => ({ ...result, ...error('任务已停止或时间线已切换，请检查生成的工程，不继续上轨') })
  if (!same()) return changed()
  let video = source
  if (!video && typeof result.video === 'string') {
    const media = await window.desktop.importMediaPaths([result.video], initial.fps)
    const [asset] = await completeAssets(media.assets, initial.fps)
    if (!asset) return { ...result, ...error(media.errors[0] || '渲染视频入库失败') }
    if (!same()) return changed()
    video = { ...asset, synthesized: 'video' as const }
    useEditor.getState().addAssets([video])
  }
  if (!video) return error('没有可编排的渲染结果')
  if (args.place === false) return { ...result, assetId: video.id }
  const call = async (tool: string, value: Data): Promise<Data> => {
    if (!same()) throw Error('时间线已切换或任务取消')
    const data = JSON.parse((await run(tool, JSON.stringify(value))).content)
    if (!data.ok) throw Error(data.message || tool + ' 失败')
    return data
  }
  const clips: string[] = []
  try {
    const placed = await call('place_asset', { assetId: video.id, mode: 'append' })
    const clipId = String(placed.clipId)
    clips.push(clipId)
    const videoClip = getTimeline(current()).clips.find(c => c.id === clipId)
    if (!videoClip) throw Error('没有找到已放置的视频片段')
    const startFrame = videoClip.startFrame
    if (voice) {
      const audio = await call('place_asset', { assetId: voice.id, audioRole: 'voice', mode: 'at', startFrame })
      clips.push(String(audio.clipId))
    }
    for (const c of cues) {
      const at = Math.round(c.start * initial.fps)
      await call('add_subtitle', { text: c.text, startFrame: startFrame + at, durationFrames: Math.max(1, Math.round(c.end * initial.fps) - at) })
    }
    useEditor.getState().setStatus('室内设计 · 俯视改造和人眼巡视已上轨')
    return { ...result, assetId: video.id, clipId, clips, captions: cues.length, reusedRender: Boolean(source), startFrame }
  } catch (e) {
    return { ...result, ...error(String(e)), clips, assetId: video.id }
  }
}