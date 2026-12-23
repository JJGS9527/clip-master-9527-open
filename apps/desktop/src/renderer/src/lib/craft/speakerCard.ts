import { clipEndFrame, type Project } from '@kb/project-schema'
import { width, type Plan, type Shot } from './director'

/** A point of emphasis is not an attributed quotation. Avoid the centered quotation
 * placard over a speaking face. Lock placement once per shot, preferring mean3 marks. */
export function speakerCard(project: Project, plan: Plan, shot: Shot, accent = '#B5E0FF') {
  const c = plan.host.find(k => k.startFrame <= shot.a && shot.a < clipEndFrame(k))
  const src = c ? (shot.a - c.startFrame + c.inFrame) / plan.frameRate : 0
  const face = c?.faceSpans?.find(b => b.sampleMode === 'mean3' && b.from <= src && src < b.to) ?? c?.face
  const left = face?.x ?? 0.39
  const right = face ? 1 - face.x - face.w : 0.39
  const room = Math.max(left, right)
  const rightSide = right > left + 0.025
  const vertical = project.height > project.width * 1.08
  const side = !vertical && room >= 0.34
  const quote = shot.label.trim()
  const title = shot.act === 'open'
  const clearance = Math.max(0.1, Math.min(0.5, room - 0.075))
  const y = face && face.y + face.h > 0.61 && face.y > 0.26 ? 0.14
    : Math.min(plan.hasSubtitles ? 0.69 : 0.77, Math.max(vertical ? 0.585 : 0.65, (face?.y ?? 0) + (face?.h ?? 0) + 0.13))

  if (!title && width(quote) <= 7.5 && (side || vertical)) {
    // The sticker width is relative to the short edge. Account for its scale
    // before placing the center, so it stays inside both title safety and face clearance.
    const x = side ? 0.049 + clearance / 2 : 0.5
    const size = vertical ? 1.55 : 1.58
    const fraction = side ? Math.min(0.31, clearance - 0.025) : 0.68
    const stickerWidth = Math.min(0.54,fraction * Math.max(1, project.width / project.height) / size)
    return {
      role: 'tag', component: 'kb-tag-pill',
      params: { text: quote, x: side && rightSide ? 1 - x : x, y: side ? 0.51 : y, size,
        width: stickerWidth, accent: '#FFDC75', ink: '#191A1E' }
    }
  }
  return {
    role: title ? 'hook' : 'tag', component: 'cm-film-voice',
    params: {
      words: quote, support: '', stress: '', accent, ink: '#FBFAF1',
      entrance: side ? 'slide' : 'rise', weight: title ? 810 : 720,
      sizePct: title ? 9.6 : 7.4, measure: side ? Math.max(0.22, clearance - 0.04) : 0.8,
      side: side ? rightSide ? 'right' : 'left' : 'center',
      px: side ? rightSide ? 0.945 : 0.055 : 0.5, py: side ? 0.49 : y,
      dim: 0.48, edge: 0.02, riseSec: 0.38, leaveSec: 0.24
    }
  }
}
