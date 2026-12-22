import { compoundChildOfClip, getTimeline, type Project, type Timeline } from '@kb/project-schema'
import { retargetTimelineTab } from '../layout/flexLayout'
import { useEditor, type CompoundResult } from '../store'
import { openScene3dForClip } from './scene3dActions'
import { uiAction, uiWarn } from './uiLog'

/** 顶层时间线：子时间线（复合片段内部）不算，用于页签兜底绑定。 */
export function homeTimeline(project: Project): Timeline {
  return (
    project.timelines.find((item) => item.id === project.activeTimelineId && !item.isCompound) ??
    project.timelines.find((item) => !item.isCompound) ??
    getTimeline(project)
  )
}

/**
 * 复合片段操作后把时间线面板切到应该显示的层级。
 * store 只改 activeTimelineId，页签是绑定到具体时间线的，必须在这里跟着重绑。
 */
/**
 * 复合片段四个操作的统一出口打点。
 *
 * store 里这四个 action 有十几个 `return { ok: false, message }` 的早退分支，
 * 逐个打点太碎；在这里统一记结果最省事也最完整 —— 失败原因就是那句 message，
 * 而它正是用户在状态栏看到的那句话，两边能对上。
 */
function follow(action: string, result: CompoundResult, input?: Record<string, unknown>): CompoundResult {
  if (!result.ok) {
    uiWarn('compound', `${action} 未生效：${result.message}`, input)
    return result
  }
  uiAction('compound', action, {
    ...(input ?? {}),
    message: result.message,
    目标时间线: result.timelineId,
    来源时间线: result.fromTimelineId
  })
  if (!result.timelineId) return result
  const project = useEditor.getState().project
  const target = project.timelines.find((item) => item.id === result.timelineId)
  if (!target) {
    // store 说成功了但时间线不在工程里 —— 页签会停在旧层级，界面看起来「没进去」
    uiWarn('compound', `${action} 成功但找不到目标时间线，面板不会切层级`, {
      timelineId: result.timelineId,
      工程内时间线数: project.timelines.length
    })
    return result
  }
  retargetTimelineTab(result.fromTimelineId, target)
  return result
}

/** 进入复合片段（时间线面板原地切到子时间线）。 */
export function enterCompoundClip(clipId: string): CompoundResult {
  return follow('enterCompound', useEditor.getState().enterCompound(clipId), { clipId })
}

/** 双击复合片段：3D合成片段打开 3D合成页，普通复合片段进子时间线。 */
export function openCompoundClip(clipId: string): CompoundResult {
  const { project } = useEditor.getState()
  for (const timeline of project.timelines) {
    const clip = timeline.clips.find((item) => item.id === clipId)
    if (clip && compoundChildOfClip(project, clip)?.scene3d) return openScene3dForClip(clipId)
  }
  return enterCompoundClip(clipId)
}

/** 返回上一级时间线。 */
export function exitCompoundTimeline(): CompoundResult {
  return follow('exitCompound', useEditor.getState().exitCompound())
}

/** 用当前选中的片段建立复合片段，并直接进入它。 */
export function createCompoundHere(): CompoundResult {
  return follow('createCompound', useEditor.getState().createCompoundFromSelection())
}

/** 解散复合片段（把内容放回当前时间线）。 */
export function dissolveCompoundClip(clipId: string): CompoundResult {
  return follow('dissolveCompound', useEditor.getState().dissolveCompound(clipId), { clipId })
}
