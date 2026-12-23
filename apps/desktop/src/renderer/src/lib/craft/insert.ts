import type { Timeline } from '@kb/project-schema'

type Values = Record<string, unknown>

/** Preserve timings only when a complete edit moves together. Cutting inside
 * an edit or leaving an anchor behind requires the previous edit to be reviewed. */
export function shiftFilmEdits(tl: Timeline, at: number, delta: number, moved: ReadonlySet<string>) {
  return tl.filmEdits?.map(edit => {
    if (edit.startFrame < at || delta === 0) return edit
    const owned = [...edit.anchors, ...edit.sources, ...edit.items.map(item => item.id)]
    if (!owned.every(id => moved.has(id))) return edit
    return {
      ...edit, startFrame: edit.startFrame + delta, endFrame: edit.endFrame + delta,
      shots: edit.shots.map(s => ({ ...s, frame: s.frame + delta })),
      items: edit.items.map(i => ({ ...i, startFrame: i.startFrame + delta, endFrame: i.endFrame + delta })),
      bindings: edit.bindings?.map(b => ({ ...b, startFrame: b.startFrame + delta }))
    }
  })
}

/** Saving a scene doesn't mean the requested insertion succeeded. */
export function scenePlacementResult(saved: Values, placement: Values) {
  if (placement.ok !== true) return {
    ...saved, ok: false, 渲染: placement, sceneSaved: true,
    message: '已保存场景，渲染或放置未完成。' + String(placement.message ?? '请核对当前工程与时间线')
  }
  return { ...saved, 渲染: placement }
}
