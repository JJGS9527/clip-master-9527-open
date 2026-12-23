import { audioSoloActive, clipEndFrame, clipIsPreviewHidden, isEffectChainAsset, trackPlaysAudio,
  type Asset, type Clip, type Timeline, type Project } from '@kb/project-schema'
import { MATCH_CUT_ID, CHAT_ID } from '@kb/preview-engine'
import type { Recipe } from './recipe'

export type Edit = NonNullable<Timeline['filmEdits']>[number]
export type Receipt = NonNullable<Timeline['filmSources']>[number]
export const overlaps = (c: Clip, a: number, b: number) => c.startFrame < b && clipEndFrame(c) > a

export function audible(tl: Timeline, c: Clip): boolean {
  if (!c.hasAudio || c.hidden || c.volume <= 0) return false
  return trackPlaysAudio(tl.tracks.find(t => t.id === c.trackId), audioSoloActive(tl.tracks, tl.clips))
}

// Muting sound does not blank video. Picture and subtitle solos are independent,
// and hiding effects leaves ordinary footage on the same lane visible.
export function live(tl: Timeline, c?: Clip, asset?: Asset): c is Clip {
  if (!c) return false
  if (!c.hasVideo) return audible(tl, c)
  const t = tl.tracks.find(track => track.id === c.trackId)
  if (!t || t.kind === 'audio' || c.opacity <= 0 || clipIsPreviewHidden(c, t, asset)) return false
  return !!t.solo || !tl.tracks.some(k => k.solo && (t.kind === 'subtitle'
    ? k.kind === 'subtitle' : k.kind === 'mixed' || k.kind === 'video'))
}

/** Only picture carriers fill a hole in the video. A caption or grade by itself
 * cannot. Merge intervals across lanes so an intentional cutaway counts too. */
function uncovered(tl: Timeline, edit: Edit, assets: Map<string, Asset>, fps: number) {
  const fullPage = new Set([MATCH_CUT_ID, CHAT_ID] as string[])
  const spans = tl.clips.filter(c => {
    if (!c.hasVideo || !overlaps(c, edit.startFrame, edit.endFrame)) return false
    const a = assets.get(c.assetId)
    // These two native renderers clear and repaint the entire canvas. Other
    // title, text and color layers still need a real picture underneath them.
    return a && (a.kind === 'video' || a.kind === 'image' || a.kind === 'compound' && !isEffectChainAsset(a) ||
      a.kind === 'motion' && c.motion && fullPage.has(c.motion.id)) && live(tl, c, a)
  }).sort((a,b) => a.startFrame - b.startFrame)
  let cursor = edit.startFrame
  const gaps: string[] = []
  const check = (until: number) => {
    if (until - cursor >= Math.ceil(fps * 0.4) && gaps.length < 3) {
      gaps.push((cursor / fps).toFixed(2) + '–' + (until / fps).toFixed(2) + ' 秒')
    }
  }
  for (const c of spans) {
    check(c.startFrame)
    cursor = Math.max(cursor, clipEndFrame(c))
    if (cursor >= edit.endFrame) break
  }
  check(edit.endFrame)
  return gaps
}

export function verifyEdit(tl: Timeline, edit: Edit, project?: Project): string[] {
  const issues: string[] = []
  const byId = new Map(tl.clips.map(c => [c.id, c]))
  const bound = new Set([...edit.anchors, ...edit.sources])
  const available = project && new Map(project.assets.map(a => [a.id, a]))
  const visible = (c?: Clip): c is Clip => live(tl, c, c && available?.get(c.assetId))
  if (project && available) {
    const gaps = uncovered(tl, edit, available, project.fps)
    if (gaps.length) issues.push('这些时段缺少可见视频或图片，请补齐画面 ' + gaps.join('、'))
  }
  if (available && [...bound, ...edit.items.map(i => i.id)].some(id => {
    const c = byId.get(id)
    return c && !available.has(c.assetId)
  })) issues.push('当前时间线引用了缺失的工程资源')
  if (edit.bindings?.some(b => {
    const c = byId.get(b.id)
    return !c || !bound.has(b.id) || c.assetId !== b.assetId || c.startFrame !== b.startFrame ||
      c.inFrame !== b.inFrame || c.outFrame !== b.outFrame ||
      b.hasVideo !== c.hasVideo || b.hasAudio !== c.hasAudio || (b.audible && !audible(tl, c))
  })) issues.push('原片或原生镜头的素材、入出点或声画已变化，请重新规划')
  if (edit.anchors.some(id => !visible(byId.get(id)))) issues.push('主片段缺失或已隐藏')
  if (edit.sources.length && !tl.filmSources?.some(source =>
    source.skill === edit.skill && source.style === edit.style && edit.sources.every(id => {
      const clip = byId.get(id)
      return visible(clip) && clip.hasVideo && source.clips.some(p => p.id === id && p.assetId === clip.assetId)
    })
  )) issues.push('原生风格镜头已移除、替换或不可见')
  let missing = 0
  let shifted = 0
  for (const item of edit.items) {
    const c = byId.get(item.id)
    if (!visible(c) || c.assetId !== item.assetId) missing++
    else if (item.startFrame !== c.startFrame || item.endFrame !== clipEndFrame(c)) shifted++
  }
  if (missing) issues.push(missing + ' 处编排已删除、替换或隐藏')
  if (shifted) issues.push(shifted + ' 处剪点已改动，请重新核对节奏')
  if (!edit.items.length && !edit.sources.length) issues.push('未找到落轨内容')
  return issues
}

export function filmExportWarning(recipe: Recipe, project?: Project): string | null {
  if (recipe.scope !== 'film') return null
  const tl = project?.timelines.find(t => t.id === project.activeTimelineId)
  const edits = tl?.filmEdits?.filter(e => e.skill === recipe.slug && e.style === recipe.option.id)
  if (tl && edits?.length) {
    const issues = edits.flatMap(e => verifyEdit(tl, e, project))
    if (issues.length === 0) return null
    return JSON.stringify({ ok: false, message: '请先核对当前时间线上的成片。', issues })
  }
  return JSON.stringify({ ok: false, message: '当前时间线未找到「' + recipe.option.name +
    '」的完整编排。请先运行 compose_skill_film 的 apply 并审片。仅预排、单个效果或其他风格不能代替本次成片。' })
}
