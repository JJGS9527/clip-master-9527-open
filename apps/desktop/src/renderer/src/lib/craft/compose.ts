import { clipEndFrame, getTimeline, type Project } from '@kb/project-schema'
import { directFilm, filmArgs, width, type Input, type Plan } from './director'
import { recipeFor, type Recipe } from './recipe'
import { verifyEdit, type Edit } from './evidence'
import { withoutEdit } from './layers'
import { directNeeds, stageFilm } from './art'
import { nativePlan } from './nativePlan'

const sec = (f: number, fps: number) => Math.round(f / fps * 1000) / 1000
const round = (x: number) => Math.round(x * 1000) / 1000
type Reply = { result: Record<string, unknown>; project?: Project }

function entry(recipe: Recipe) {
  const { slug, signature, option, profile } = recipe
  const { tool, params, instruction, method } = signature
  return {
    skill: slug, style: option.id, name: option.name,
    native: { tool, params, method, instruction, ...(tool === 'apply_visual_edit' ? { technique: option.hint } : {}) },
    story: profile.acts
  }
}

function brief(plan: Plan, recipe: Recipe) {
  const fps = plan.frameRate
  const tasks = { open: recipe.profile.acts[0], body: recipe.profile.acts[1], close: recipe.profile.acts[2] }
  const shots = plan.shots.map(s => ({
    atSec: sec(s.a, fps), endSec: sec(s.b, fps), act: s.act, purpose: s.purpose,
    text: s.label, quote: s.quote, direction: tasks[s.act],
    ...(s.material ? { material: { assetId: s.material.id, fromSec: sec(s.material.from, fps),
      lengthSec: sec(s.material.length, fps), match: s.material.cause, speed: s.material.speed } } : {})
  }))
  return {
    ...entry(recipe), startSec: sec(plan.start, fps), endSec: sec(plan.end, fps),
    shotCount: shots.length, nativeClipIds: plan.native.map(c => c.id),
    issues: plan.notes, shots
  }
}

function findEdit(project: Project, recipe: Recipe, args: Input): Edit {
  const matches = getTimeline(project).filmEdits?.filter(e => e.skill === recipe.slug && e.style === recipe.option.id &&
    (!args.clipId || e.anchors.includes(args.clipId)) && (!args.runId || e.id === args.runId)) ?? []
  if (!matches.length) throw Error('当前时间线没有与所选技能、风格和范围相符的编排记录')
  if (matches.length > 1) throw Error('找到多次编排，请指定 runId：' + matches.map(e => e.id).join('、'))
  return matches[0]
}

/** Technical review plus targeted viewing positions. Do not claim to have watched or heard the film. */
export function reviewFilm(project: Project, edit: Edit) {
  const tl = getTimeline(project)
  const fps = project.fps
  const issues = verifyEdit(tl, edit, project)
  const clips = new Map(tl.clips.map(c => [c.id, c]))
  const assets = new Map(project.assets.map(a => [a.id, a]))
  const seen = new Set<string>()
  const warnings: string[] = []
  const changes = new Set<number>([edit.startFrame, edit.endFrame])
  const checkpoints = new Set<number>([edit.startFrame, edit.endFrame - 1])
  const media = new Set<string>()
  let prior = ''
  let slow = false
  for (const i of edit.items) {
    const c = clips.get(i.id)
    if (!c) continue
    const a = assets.get(c.assetId)
    if (!a) { issues.push('缺少资源 ' + c.id); continue }
    if (a.kind === 'video' || a.kind === 'image') media.add(a.id)
    if (c.effect?.id === 'fx-speed') slow = true
    if (i.act === 'bed') continue
    const p = c.motion?.params
    const t = String(p?.words ?? p?.line ?? p?.text ?? '').trim()
    if (t) {
      if (t === prior) warnings.push('相邻镜头重复文字「' + t + '」')
      if (width(t) / ((i.endFrame - i.startFrame) / fps) > 6.7) warnings.push(sec(i.startFrame, fps) + ' 秒的文字可能来不及读完')
      prior = t
    }
    if (i.startFrame < edit.startFrame || i.endFrame > edit.endFrame) issues.push('有图层越过选择范围')
    changes.add(i.startFrame)
    changes.add(i.endFrame)
    if (!seen.has(i.role)) {
      checkpoints.add(Math.floor((i.startFrame + i.endFrame) / 2))
      seen.add(i.role)
    }
  }
  for (const id of [...edit.anchors, ...edit.sources]) {
    const c = clips.get(id)
    if (c) { changes.add(c.startFrame); changes.add(clipEndFrame(c)) }
  }
  for (const act of ['open', 'body', 'close'] as const) {
    const i = edit.shots.findIndex(s => s.act === act)
    if (i < 0) issues.push('缺少完整段落 ' + act)
    else checkpoints.add(Math.floor((edit.shots[i].frame + (edit.shots[i + 1]?.frame ?? edit.endFrame)) / 2))
  }
  const times = [...changes].filter(f => f >= edit.startFrame && f <= edit.endFrame).sort((a, b) => a - b)
  let longest = 0
  for (let i = 1; i < times.length; i++) {
    const length = times[i] - times[i - 1]
    if (length > longest) longest = length
    if (length > 12 * fps) checkpoints.add(Math.floor((times[i] + times[i - 1]) / 2))
  }
  if (longest > 12 * fps) warnings.push('有超过 12 秒没有外部剪点的区间，检查原生场景内部动作是否足够')
  if (edit.skill === 'slowmo-vlog' && !slow) issues.push('缺少升格镜头')
  if (media.size < 2 && edit.endFrame - edit.startFrame > fps * 25 && edit.anchors.length < 3 && !edit.sources.length) {
    warnings.push('实拍与演示镜头偏少，请核对是否充分展示过程')
  }
  return {
    ok: issues.length === 0, runId: edit.id, skill: edit.skill, style: edit.style,
    durationSec: sec(edit.endFrame - edit.startFrame, fps), shotCount: edit.shots.length, addedClips: edit.items.length,
    nativeClips: edit.sources.length, supplementalAssets: media.size, longestUncutSec: round(longest / fps),
    layers: [...seen], issues, warnings, checkSec: [...checkpoints].sort((a, b) => a - b).map(f => sec(f, fps)),
    next: '按 checkSec 用 capture_preview 看主体、字距和剪接，review_video 核对音画。这里只验证工程结构。'
  }
}

function perform(project: Project, args: Input, recipe: Recipe): Reply {
  const tl = getTimeline(project)
  const mode = args.dryRun && args.mode === 'apply' ? 'plan' : args.mode
  if (mode === 'review' || mode === 'remove') {
    const edit = findEdit(project, recipe, args)
    if (mode === 'review') return { result: reviewFilm(project, edit) }
    if (args.dryRun) return { result: { ok: true, dryRun: true, runId: edit.id, removable: edit.items.length } }
    return { project: withoutEdit(project, edit),
      result: { ok: true, runId: edit.id, removed: edit.items.length, message: '已移除本次补充图层。原有素材和原生工具生成的主体保留。' } }
  }
  if (args.list) for (const item of args.list) {
    if (item.assetId && !project.assets.some(a => a.id === item.assetId && a.kind === 'image' && a.webSource?.rights !== 'restricted')) {
      throw Error('清单中有不可用的配图，请检查 ' + item.assetId)
    }
  }
  if (!tl.clips.length && mode === 'plan') return { result: {
    ok: true, dryRun: true, ...entry(recipe), shotCount: 0,
    next: '时间线尚为空。按本期输入导入口播或用原生工具完成主体，取得实际时长后再规划。'
  } }
  const plan = directFilm(project, recipe, args)
  if (mode === 'plan') {
    const native = nativePlan(project, recipe, plan, args)
    const missing = native?.state === 'needsInput' && 'missing' in native
      ? native.missing ?? [] : directNeeds(plan, recipe, args)
    const needsInput = native?.state === 'needsInput' || missing.length > 0
    return { result: {
      ok: true, dryRun: true, needsInput, missing,
      next: needsInput
        ? '请先补齐输入再预排。' + (missing[0] ?? '请查看原生工具的说明。')
        : recipe.signature.method !== 'builtIn' && !plan.native.length
          ? '先完成 native 所列工具的真实编排，必要时渲染并等待上轨，再按新时间线重新 plan。'
          : '核对镜头、素材与画面位置后，用本次输入和 mode=apply 实际编排。',
      ...brief(plan, recipe), nativePlan: native
    } }
  }
  const overlapping = (tl.filmEdits ?? []).filter(e => e.startFrame < plan.end && e.endFrame > plan.start)
  let base = project
  if (overlapping.length) {
    const prev = overlapping[0]
    const same = prev.skill === recipe.slug && prev.style === recipe.option.id &&
      prev.startFrame === plan.start && prev.endFrame === plan.end && prev.anchors.join() === plan.host.map(c => c.id).join()
    if (!same || overlapping.length > 1 || (args.runId && prev.id !== args.runId)) {
      throw Error('该范围已有编排，为保护现有图层，请先核对原记录 ' + overlapping.map(e => e.id).join('、'))
    }
    if (!args.replace) return { result: { ...reviewFilm(project, prev), reused: true,
      message: '这段已编排，未重复落轨。需要重排时传 replace=true 和相同范围。' } }
    base = withoutEdit(project, prev)
  } else if (args.runId) throw Error('找不到目标编排记录')
  const { project: next, edit } = stageFilm(base, plan, recipe, args)
  const review = reviewFilm(next, edit)
  if (!review.ok) return { result: { ...review, message: '写入前检查未通过，工程未改动' } }
  return { project: next, result: { ...review, applied: true, warnings: [...plan.notes, ...review.warnings] } }
}

export function editFilm(project: Project, args: Record<string, unknown>): Reply {
  const parsed = filmArgs.safeParse(args)
  if (!parsed.success) return { result: { ok: false, message: '请检查编排参数',
    fields: parsed.error.issues.slice(0, 8).map(p => [p.path.join('.'), p.message]) } }
  const input = parsed.data
  const recipe = recipeFor(input.skill, input.style)
  if (!recipe) return { result: { ok: false, message: '无法唯一确定该剪辑风格，请用 list_styles 查技能和精确编号' } }
  try {
    return perform(project, input, recipe)
  } catch (e) {
    return { result: { ok: false, message: e instanceof Error ? e.message : String(e), ...entry(recipe) } }
  }
}
