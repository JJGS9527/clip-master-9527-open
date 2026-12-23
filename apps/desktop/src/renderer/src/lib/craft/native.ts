import { getTimeline, mapTimeline, type Project } from '@kb/project-schema'
import { films } from './profiles'
import { optionsOf, recipeFor, type Recipe } from './recipe'
import { live, type Receipt } from './evidence'

type Dict = Record<string, unknown>
let byTool: Map<string, Recipe[]> | undefined
function routes() {
  if (byTool) return byTool
  byTool = new Map()
  for (const skill of Object.keys(films)) {
    for (const opt of optionsOf(skill)) {
      const recipe = recipeFor(skill, opt.id)
      if (!recipe || recipe.signature.method === 'builtIn') continue
      const name = recipe.signature.tool
      const list = byTool.get(name) ?? []
      list.push(recipe)
      byTool.set(name, list)
    }
  }
  return byTool
}

const drafts = new Map<string, { recipes: Recipe[]; version?: number }>()
const json = (s: string): Dict | undefined => {
  try {
    const result = JSON.parse(s)
    if (result && typeof result === 'object') return result
  } catch { /* Text, malformed output and empty receipts prove nothing. */ }
}

function equivalent(a: unknown, b: unknown) {
  if (typeof b === 'number' && typeof a === 'string' && a.trim()) return Number(a) === b
  return a === b
}

function accepts(r: Recipe, args: Dict, result: Dict) {
  const { method, tool, params } = r.signature
  if (method === 'lookup') return result.filmPackageName === r.option.name
  if (tool === 'apply_visual_edit') {
    return Array.isArray(args.items) && args.items.some(i => i?.technique === r.option.hint) &&
      Array.isArray(result.结果) && result.结果.some(x => x?.ok === true && x.technique === r.option.hint &&
        Array.isArray(x.clipIds) && x.clipIds.length)
  }
  if (tool === 'make_pip_window_beats' && r.option.id === 'mix') return !args.moves
  if (tool === 'make_meme_edit') return (args.mode ?? 'make') === 'make'
  if (tool === 'make_detail_show' && args.board === undefined) return args.template === r.option.id
  if (tool === 'write_mg_scene') {
    const record = result.模板 as Dict | undefined
    if (record?.name !== params.template || record?.contentReady === false || !args.params || !Object.keys(args.params).length) return false
  }
  return Object.entries(params).every(([key, v]) => equivalent(args[key], v))
}

/** Track the actual renderer result, not a tool name in chat. Only metadata is persisted.
 * No render is launched here and no native scene is silently regenerated on retry. */
export function recordNative(before: Project, after: Project, tool: string, args: Dict, raw: string): Project {
  if (!/^(?:make_|apply_visual_edit$|write_mg_scene$|render_mg_scene$|matte_|gsmotion_apply$)/.test(tool)) return after
  const result = json(raw)
  if (!result || result.ok !== true || (Array.isArray(result.运行时报错) && result.运行时报错.length) ||
    (result.渲染 as Dict | undefined)?.ok === false || result.dryRun || result.后台任务 || result.落点被避让 || args.dryRun === true || args.dryRun === 'true' ||
    ['remove', 'templates', 'arrangements', 'sentences', 'plan', 'list', 'preview'].includes(String(args.mode))) return after
  // These tools deliberately make a new parent timeline (and may then open
  // the nested 3D scene). Only accept the exact, newly created parent ID.
  // A manual tab switch or a stale result can never claim an existing cut.
  const created = /^make_glasses_ball_style[1-9]$/.test(tool) && typeof result.timelineId === 'string'
  const parent = created ? after.timelines.find(t => t.id === result.timelineId) : undefined
  if (created && (!parent || before.timelines.some(t => t.id === parent.id) ||
    !after.timelines.some(t => t.id === before.activeTimelineId))) return after
  if (!parent && before.activeTimelineId !== after.activeTimelineId) return after
  const tl = parent ?? getTimeline(after)
  const sceneId = String(result.sceneId ?? args.sceneId ?? '')
  const key = tl.id + '/' + sceneId
  const version = result.版本 ?? result.version
  let hits: Recipe[]
  if (tool === 'render_mg_scene') {
    const draft = drafts.get(key)
    if (!draft || (draft.version !== undefined && version !== undefined && draft.version !== version)) return after
    hits = draft.recipes
  } else {
    hits = (routes().get(tool) ?? []).filter(r => accepts(r, args, result))
  }
  if (sceneId && (tool === 'write_mg_scene' || tool.endsWith('_scene') && tool.startsWith('make_'))) {
    drafts.delete(key)
    if (drafts.size >= 120) drafts.delete(drafts.keys().next().value as string)
    if (hits.length) drafts.set(key, { recipes: hits, version: typeof version === 'number' ? version : undefined })
  }
  if (!hits.length || after === before || args.place === 'none') return after
  const old = new Map(before.timelines.find(t => t.id === tl.id)?.clips.map(c => [c.id, c]))
  const existing = new Set(tl.clips.map(c => c.id))
  const next = (tl.filmSources ?? []).filter(s => s.clips.some(c => existing.has(c.id)))
  const assets = new Map(after.assets.map(a => [a.id, a]))
  const changed = tl.clips.filter(c => {
    if (!live(tl, c, assets.get(c.assetId)) || !c.hasVideo || !assets.has(c.assetId) || assets.get(c.assetId)?.kind === 'subtitle') return false
    const prev = old.get(c.id)
    // Shifting a host to make space for an opener must not make the host proof of that opener.
    if (prev && prev.assetId === c.assetId && prev.effect === c.effect && prev.motion === c.motion &&
      prev.sticker === c.sticker && prev.transitionIn === c.transitionIn && prev.transitionOut === c.transitionOut) return false
    if (tool === 'render_mg_scene') return assets.get(c.assetId)?.mgScene?.id === sceneId || result.assetId === c.assetId
    return true
  })
  // Partial success must not grant a receipt to a skipped technique in the same batch.
  let recorded = false
  for (const hit of hits) {
    let refs = changed
    if (tool === 'apply_visual_edit') {
      const outcomes = Array.isArray(result.结果) ? result.结果 : []
      const ids = new Set(outcomes.flatMap(x => x?.ok === true && x.technique === hit.option.hint &&
        Array.isArray(x.clipIds) ? x.clipIds : []))
      refs = changed.filter(c => ids.has(c.id))
    }
    if (!refs.length) continue
    recorded = true
    const receipt: Receipt = {
      skill: hit.slug, style: hit.option.id, tool,
      clips: refs.map(c => ({ id: c.id, assetId: c.assetId }))
    }
    const prev = next.find(s => s.skill === receipt.skill && s.style === receipt.style)
    if (prev) {
      const ids = new Set(refs.map(c => c.id))
      receipt.clips.push(...prev.clips.filter(p => !ids.has(p.id) && existing.has(p.id)))
      next.splice(next.indexOf(prev), 1)
    }
    next.push(receipt)
  }
  return recorded ? mapTimeline(after, tl.id, t => ({ ...t, filmSources: next })) : after
}
