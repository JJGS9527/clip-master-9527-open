import { getTimeline } from '@kb/project-schema'
import { useState } from 'react'
import {
  addTimelineTab,
  bindUnboundTimelineTabs,
  retargetTimelineTab,
  revealTimeline,
  syncTimelineTabNames
} from '../layout/flexLayout'
import { homeTimeline } from '../lib/timelineNav'
import { useEditor } from '../store'
import { MediaLibrary } from './MediaLibrary'
import { CoverTemplatesPage, VideoTemplatesPage } from './TemplatePages'

export function createTimelineInWindow(): void {
  bindUnboundTimelineTabs(homeTimeline(useEditor.getState().project))
  const created = useEditor.getState().createTimeline()
  addTimelineTab(created)
  useEditor.getState().setProjectPage('timelines')
}

export function ProjectPanel() {
  const project = useEditor((s) => s.project)
  const page = useEditor((s) => s.projectPage)
  const setProjectPage = useEditor((s) => s.setProjectPage)
  const deleteTimeline = useEditor((s) => s.deleteTimeline)
  const renameTimeline = useEditor((s) => s.renameTimeline)
  const setActiveTimeline = useEditor((s) => s.setActiveTimeline)
  const [editingId, setEditingId] = useState<string | null>(null)

  const selectTimeline = (id: string): void => {
    const previous = useEditor.getState().project
    const wasInsideCompound = Boolean(
      previous.timelines.find((item) => item.id === previous.activeTimelineId)?.isCompound
    )
    setActiveTimeline(id)
    const target = getTimeline(useEditor.getState().project, id)
    // 正在复合片段里面时，直接把当前页签切回目标时间线，别再多开一个
    if (wasInsideCompound) retargetTimelineTab(previous.activeTimelineId, target)
    else revealTimeline(target)
  }

  const removeTimeline = (id: string): void => {
    if (!deleteTimeline(id)) return
    revealTimeline(homeTimeline(useEditor.getState().project))
  }

  const commitRename = (id: string, name: string): void => {
    renameTimeline(id, name)
    setEditingId(null)
    syncTimelineTabNames(useEditor.getState().project.timelines)
  }

  return (
    <div className="asset-library">
      <div className="page-tabs">
        <button
          type="button"
          className={`page-tab${page === 'media' ? ' page-tab--active' : ''}`}
          onClick={() => setProjectPage('media')}
        >
          素材
        </button>
        <button
          type="button"
          className={`page-tab${page === 'timelines' ? ' page-tab--active' : ''}`}
          onClick={() => setProjectPage('timelines')}
        >
          时间线
        </button>
        <button
          type="button"
          className={`page-tab${page === 'templates' ? ' page-tab--active' : ''}`}
          onClick={() => setProjectPage('templates')}
        >
          视频模板
        </button>
        <button
          type="button"
          className={`page-tab${page === 'covers' ? ' page-tab--active' : ''}`}
          onClick={() => setProjectPage('covers')}
        >
          封面预设
        </button>
      </div>
      {page === 'templates' ? (
        <VideoTemplatesPage />
      ) : page === 'covers' ? (
        <CoverTemplatesPage />
      ) : page === 'media' ? (
        <MediaLibrary />
      ) : (
        <>
          <div className="asset-header">
            <div className="asset-bar">
              <span className="asset-page-hint">{project.timelines.length} 条时间线</span>
              <button type="button" className="btn btn--primary" onClick={createTimelineInWindow}>
                新建
              </button>
            </div>
          </div>
          <div className="asset-scroll">
            <div className="seq-list">
              {project.timelines
                .filter((timeline) => !timeline.isCompound)
                .map((timeline) => (
                  <div
                    key={timeline.id}
                    className={`seq-item${timeline.id === project.activeTimelineId ? ' seq-item--active' : ''}`}
                    onClick={() => editingId !== timeline.id && selectTimeline(timeline.id)}
                    onDoubleClick={() => setEditingId(timeline.id)}
                    title="单击切换 · 双击重命名"
                  >
                    {editingId === timeline.id ? (
                      <input
                        className="seq-item-edit"
                        defaultValue={timeline.name}
                        autoFocus
                        onClick={(event) => event.stopPropagation()}
                        onBlur={(event) => commitRename(timeline.id, event.currentTarget.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') event.currentTarget.blur()
                          if (event.key === 'Escape') setEditingId(null)
                        }}
                      />
                    ) : (
                      <span className="seq-item-name">{timeline.name}</span>
                    )}
                    <span className="seq-item-meta">{timeline.clips.length} 段</span>
                    {project.timelines.length > 1 ? (
                      <button
                        type="button"
                        className="seq-item-del"
                        title="删除时间线"
                        onClick={(event) => {
                          event.stopPropagation()
                          removeTimeline(timeline.id)
                        }}
                      >
                        ×
                      </button>
                    ) : null}
                  </div>
                ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
