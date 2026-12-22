import { compoundParentOf } from '@kb/project-schema'
import { useExperimental } from '../../lib/experimental'
import { openScene3dTab, scene3dTimeline, showEditPage } from '../../lib/scene3dActions'
import { useEditor } from '../../store'
import { useScene3d } from '../../store/scene3dStore'

/**
 * 顶栏的「剪辑 | 3D合成」页签；在 3D 页时后面跟着「时间线 1 › 3D合成 1」和「← 回到剪辑」。
 *
 * 3D合成是实验功能：页签上挂着「实验」的小标（用 CSS 画在 ::after 里，不进按钮文字）。
 * 没在「设置 → 实验功能」里打开时，整组页签都不显示 ——「剪辑」页签只是用来和 3D合成页来回切的，
 * 只剩它一个时没有可切的页面（关掉功能时 App 会先把页面切回剪辑页）。
 */
export function WorkspaceTabs() {
  const page = useScene3d((s) => s.page)
  const target = useScene3d((s) => s.target)
  const project = useEditor((s) => s.project)
  const enabled = useExperimental('scene3d')
  if (!enabled) return null
  const child = page === 'scene3d' ? scene3dTimeline(project, target?.childTimelineId) : null
  const parent = child ? compoundParentOf(project, child.id) : null
  return (
    <div className="ws-tabs">
      <button type="button" className={`ws-tab${page === 'edit' ? ' on' : ''}`} onClick={showEditPage}>
        剪辑
      </button>
      <button
        type="button"
        className={`ws-tab ws-tab--exp${page === 'scene3d' ? ' on' : ''}`}
        data-exp="实验"
        title="3D合成（实验功能）"
        onClick={openScene3dTab}
      >
        3D合成
      </button>
      {child ? (
        <span className="ws-crumb" title="这个 3D合成片段在哪条时间线上">
          {parent ? `${parent.timeline.name} › ` : ''}
          {child.name}
        </span>
      ) : null}
      {page === 'scene3d' ? (
        <button type="button" className="ws-back" onClick={showEditPage}>
          ← 回到剪辑
        </button>
      ) : null}
    </div>
  )
}
