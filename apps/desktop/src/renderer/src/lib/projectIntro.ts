import { createEmptyTimeline, createId, getTimeline, syncTimelineTracks, type Asset, type Clip } from '@kb/project-schema'
import { CURSOR_FLEET_ID, motionPath, type FleetClip } from '@kb/preview-engine'
import { addTimelineTab, bindUnboundTimelineTabs } from '../layout/flexLayout'
import { playheadOf, useEditor } from '../store'
import { projectDirFromFile } from './aiMatting'
import { isExperimentalOn } from './experimental'
import { homeTimeline } from './timelineNav'

type Area = { x: number; y: number; width: number; height: number }
type Target = FleetClip & { asset: string; frame: number; sourceIn: number; sourceOut: number }
// capturePage 取的是合成器最近提交的帧。高负载下第二次 rAF 可能仍早于合成提交。
const nextPaint = (): Promise<void> => new Promise(resolve =>
  requestAnimationFrame(() => requestAnimationFrame(() => window.setTimeout(resolve, 85))))

function visibleArea(el: HTMLElement): Area {
  const r = el.getBoundingClientRect()
  const x = Math.max(0, Math.ceil(r.left))
  const y = Math.max(0, Math.ceil(r.top))
  return { x, y, width: Math.min(innerWidth, Math.floor(r.right)) - x, height: Math.min(innerHeight, Math.floor(r.bottom)) - y }
}

/** 不从时间或轨道序号推算像素。量正在展示的时间线，保留滚动、折叠、窄片段最小宽度和裁边。 */
function readCut(timelineOnly: boolean) {
  const state = useEditor.getState()
  const { project } = state
  const timeline = getTimeline(project)
  const lanes = Array.from(document.querySelectorAll<HTMLElement>('.tl-lanes-scroll'))
    .find(e => e.dataset.timelineId === timeline.id && e.clientWidth > 0 && e.clientHeight > 0)
  const panel = lanes?.closest<HTMLElement>('.tl')
  if (!lanes || !panel) throw new Error('请先显示当前时间线面板')
  const area = timelineOnly ? visibleArea(panel) : { x: 0, y: 0, width: innerWidth, height: innerHeight }
  const bounds = lanes.getBoundingClientRect()
  const right = Math.min(bounds.left + lanes.clientWidth, area.x + area.width)
  const bottom = Math.min(bounds.top + lanes.clientHeight, area.y + area.height)
  const clips = new Map(timeline.clips.map(c => [c.id, c]))
  const assets = new Map(project.assets.map(a => [a.id, a.kind]))
  const entries: { el: HTMLElement; target: Target; thumb: boolean }[] = []
  let ready = 0
  for (const el of Array.from(lanes.querySelectorAll<HTMLElement>('.tl-lane .clip[data-clip-id]'))) {
    const clip = clips.get(el.dataset.clipId ?? '')
    if (!clip) continue
    const r = el.getBoundingClientRect()
    const left = Math.max(area.x, bounds.left, r.left)
    const top = Math.max(area.y, bounds.top, r.top)
    const w = Math.min(right, r.right) - left
    const h = Math.min(bottom, r.bottom) - top
    if (w <= 0 || h <= 0) continue
    const kind = assets.get(clip.assetId) ?? 'unknown'
    const thumb = clip.hasVideo && (kind === 'video' || kind === 'image')
    if (thumb && el.querySelector('.clip-thumb[data-filmstrip-ready="true"]')) ready++
    entries.push({
      el, thumb,
      target: {
        id: clip.id, track: clip.trackId, kind, asset: clip.assetId, frame: clip.startFrame,
        sourceIn: clip.inFrame, sourceOut: clip.outFrame, x: (left - area.x) / area.width, y: (top - area.y) / area.height,
        w: w / area.width, h: h / area.height
      }
    })
  }
  const media = entries.filter(e => e.thumb)
  const issue = !media.length ? '需要可见的视频或图片片段，请打开已剪辑的工程并显示素材轨。'
    : ready < media.length ? '等待实际缩略图加载。若一直为空，请检查源文件和代理是否在线。' : ''
  // 保留横贯画面的原始主轨。普通短镜头、单片工程则从真实空轨道开始。
  const base = entries.length > 1 ? media.filter(e => e.target.kind === 'video' && e.target.w >= 0.65)
    .sort((a, b) => b.target.w - a.target.w || b.target.y - a.target.y)[0] : undefined
  const targets = entries.filter(e => e !== base)
  const signature = JSON.stringify([area, innerWidth, innerHeight, devicePixelRatio, timeline.id, playheadOf(state), entries.map(e => e.target)])
  return { area, targets, signature, issue, ready, media: media.length, visible: entries.length, total: clips.size }
}

export function fleetSummary() {
  try {
    const { issue, ready, media, visible, total } = readCut(false)
    return { issue, ready, media, visible, total }
  } catch (err) {
    return { issue: err instanceof Error ? err.message : String(err), ready: 0, media: 0, visible: 0, total: 0 }
  }
}

let capturing = false

export async function createProjectIntro(timelineOnly: boolean): Promise<void> {
  if (capturing || !isExperimentalOn('cursorFleet')) return
  capturing = true
  try {
    await nextPaint()
    const { project, projectFilePath } = useEditor.getState()
    const source = getTimeline(project)
    const sample = readCut(timelineOnly)
    if (sample.issue) throw new Error(sample.issue)
    const verify = (): void => {
      const current = useEditor.getState()
      const now = readCut(timelineOnly)
      if (!isExperimentalOn('cursorFleet') || current.project !== project || current.playing ||
          current.projectFilePath !== projectFilePath || now.signature !== sample.signature || now.issue) {
        throw new Error('画面有变化，请保持时间线静止后再生成片头')
      }
    }
    const rect = timelineOnly ? sample.area : undefined
    verify()
    const after = await window.desktop.captureEditorFrame(rect)
    verify()
    const restore = sample.targets.map(({ el }) => ({ el, original: el.style.visibility }))
    let before: string
    try {
      for (const { el } of restore) el.style.visibility = 'hidden'
      await nextPaint()
      before = await window.desktop.captureEditorFrame(rect)
      if (before === after) {
        await nextPaint()
        before = await window.desktop.captureEditorFrame(rect)
      }
      verify()
    } finally {
      for (const { el, original } of restore) el.style.visibility = original
    }
    if (before === after) throw new Error('片段被其他面板遮住，请完整显示时间线后重试')
    const save = async (name: string, dataBase64: string): Promise<string> => {
      const result = await window.desktop.saveFrame({
        name, dataBase64, projectDir: projectDirFromFile(projectFilePath), category: 'compositeFrame', ext: '.png'
      })
      if (!result.ok || !result.path) throw new Error(result.message || '无法保存片头画面')
      return result.path
    }
    const [fleetBefore, fleetAfter] = await Promise.all([save('鼠标片头-底图', before), save('鼠标片头-原工程', after)])
    verify()
    const stem = '鼠标片头 · ' + source.name
    let name = stem
    for (let i = 2; project.timelines.some(t => t.name === name); i++) name = stem + ' ' + i
    const timeline = createEmptyTimeline(name)
    const frames = Math.max(1, Math.round(project.fps * 6))
    const timing = { durationSec: frames / project.fps, durationFrames: frames, hasAudio: false }
    const asset: Asset = {
      id: createId('asset'), name, path: motionPath(CURSOR_FLEET_ID), kind: 'motion', ...timing
    }
    const captures: Asset[] = [fleetBefore, fleetAfter].map((path, i) => ({
      id: createId('asset'), name: i ? '片头 · 原工程' : '片头 · 底图', path, kind: 'image', ...timing
    }))
    const params = { fleetBefore, fleetAfter, fleetMap: JSON.stringify(sample.targets.map(e => e.target)) }
    const clip: Clip = {
      id: createId('clip'), assetId: asset.id, trackId: timeline.tracks.find(t => t.kind === 'video')!.id,
      startFrame: 0, inFrame: 0, outFrame: frames, volume: 1, opacity: 1, hasVideo: true, hasAudio: false,
      motion: { id: CURSOR_FLEET_ID, durationFrames: frames, params }
    }
    bindUnboundTimelineTabs(homeTimeline(project))
    const state = useEditor.getState()
    state.insertTemplateContent({
      assets: [...captures, asset], timelines: [syncTimelineTracks({ ...timeline, clips: [clip] })],
      mainTimelineId: timeline.id, folderName: name, historyLabel: '从当前工程生成鼠标片头',
      status: `已生成 6 秒片头，采用 ${sample.visible} 个可见片段。原时间线未改动。源工程改变后可重新生成。`
    })
    addTimelineTab({ id: timeline.id, name })
    state.selectClip(clip.id)
  } catch (err) {
    useEditor.getState().setStatus('片头未生成 · ' + (err instanceof Error ? err.message : String(err)))
  } finally {
    capturing = false
  }
}
