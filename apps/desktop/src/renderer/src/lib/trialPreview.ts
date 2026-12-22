/**
 * 试改预览：把 trialEdit 算出来、还没写进 store 的工程直接交给剪辑页的预览引擎画（拖取色时的实时预览）。
 *
 * 只动预览引擎：store、面板、撤销都不知道。结束时（写进去了，或者放弃了）调 endTrialPreview，
 * 引擎换回 store 里的那份工程。中途 store 自己变了（别的地方改了工程）也没关系：Preview 的
 * `[project]` effect 会把引擎换回 store 的工程，下一次试改再换过来。
 */
import type { Project } from '@kb/project-schema'
import { playheadOf, useEditor } from '../store'
import { useScene3d } from '../store/scene3dStore'
import { currentPreviewEngine } from './perfProbe'
import { livePlayhead } from './playheadBus'

/** 预览引擎正在画试改的工程 */
let showing = false

function present(project: Project): boolean {
  const engine = currentPreviewEngine()
  // 3D合成页盖着剪辑页时剪辑页预览不画（显卡留给 3D 页，见 Preview.tsx）
  if (!engine || useScene3d.getState().page !== 'edit') return false
  const id = project.activeTimelineId
  engine.setProject(project, id)
  // 播放中引擎自己每帧都在画（用的就是刚换进去的工程），不用另外排一次
  if (!engine.clock.playing) engine.requestPresent(livePlayhead(id, playheadOf(useEditor.getState(), id)))
  return true
}

/** 预览里先画上试改出来的工程；画不了（预览没开、在 3D 页）返回 false */
export function showTrialProject(project: Project): boolean {
  const ok = present(project)
  if (ok) showing = true
  return ok
}

/** 试改结束：引擎换回 store 里的工程（真写进去了的话就是写好的那份） */
export function endTrialPreview(): void {
  if (!showing) return
  showing = false
  present(useEditor.getState().project)
}
