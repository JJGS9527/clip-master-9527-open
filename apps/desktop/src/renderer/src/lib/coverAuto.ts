/**
 * AI 剪辑时自动设计封面（设置 → AI 剪辑 → 封面）。
 *
 * 开着时，AI 剪完、导出前按设置里勾的比例（默认 4:3、3:4）各做一张封面，存成封面的「比例版本」
 * （coverStore.variants，随工程保存）；导出视频时每个版本写一张 `视频名-4x3.png` 放在视频旁边。
 *
 * 模板从哪来：先从项目窗口「封面预设 → ★ 收藏」里挑（内置预设记 `preset:<id>`，自己的模板记 `tpl:<id>`）；
 * 一个都没收藏时，给出每个比例下原稿就是这个比例的内置预设清单，让模型按这条视频的内容挑一款。
 * 填空（换图、改字、抠图）照旧用 edit_cover —— 套用后的返回里就带着 get_cover 的「模板」逐格清单。
 *
 * 弱模型也走得通：一条 `auto_cover` 工具分四步（plan → apply → 填空 → save），每一步的返回都写明下一步做什么；
 * export_video 在比例版本没做齐时拦一次（用户说不要封面时传 skipCover:true）。
 */
import { useEditor } from '../store'
import { COVER_VARIANT_RATIOS, hasVisibleCoverContent, isCoverVariantRatio, savedCoverVariants, useCover, type CoverVariantRatio } from '../store/coverStore'
import { parseCoverFavoriteId, useFavorites } from '../store/favoriteStore'
import { useSettings } from '../store/settingsStore'
import { useTemplates } from '../store/templateStore'
import type { AgentToolResult } from './agentTools'
import { COVER_ASPECTS } from './coverDraw'
import { exportCoverSidecars, exportVariantSidecars } from './coverExport'
import { COVER_PRESETS, COVER_PRESET_TAGS, nativeRatio, type CoverPresetDef } from './coverPresets'
import { applyCoverPreset } from './coverPresetUse'
import { applyCoverTemplate } from './coverTemplates'
import { coverPlaceholderGate, runCoverTool } from './coverTools'
import { uiAction } from './uiLog'

export const AUTO_COVER_TOOL_NAMES: ReadonlySet<string> = new Set(['auto_cover'])

/** 自动封面开着时，每次请求都带上的工具（做封面要用的那几个） */
export const AUTO_COVER_REQUEST_TOOLS: readonly string[] = ['auto_cover', 'get_cover', 'edit_cover', 'render_cover', 'place_cover_layers']

/** 开着且至少勾了一个比例时，要做的比例（按固定顺序）；没开返回空数组 */
export function autoCoverRatios(): CoverVariantRatio[] {
  const ai = useSettings.getState().ai
  if (!ai.autoCover) return []
  return COVER_VARIANT_RATIOS.filter((ratio) => ai.autoCoverRatios.includes(ratio))
}

/** 还没做的比例版本 */
function missingRatios(): CoverVariantRatio[] {
  const variants = savedCoverVariants(useCover.getState().variants)
  return autoCoverRatios().filter((ratio) => !variants[ratio])
}

function reply(payload: Record<string, unknown>): AgentToolResult {
  return { content: JSON.stringify(payload) }
}

const TAG_LABEL = new Map(COVER_PRESET_TAGS.map((item) => [item.id, item.label] as const))

function presetLine(def: CoverPresetDef): string {
  return `${def.id} ${def.name} · ${def.style} · 原稿 ${nativeRatio(def)}${def.tags.length ? ` · ${def.tags.map((tag) => TAG_LABEL.get(tag) ?? tag).join('/')}` : ''}`
}

/** 自己的封面模板是按哪个比例排的：列表上那句说明以「3:4 · 2 张图…」开头 */
function templateRatio(info: string): string {
  const m = /^(\d+:\d+|自动[^·]*)/.exec(info.trim())
  return m ? m[1].trim() : '未知'
}

type FavoriteCover =
  | { fav: string; kind: 'preset'; def: CoverPresetDef }
  | { fav: string; kind: 'template'; id: string; name: string; ratio: string }

async function favoriteCovers(): Promise<{ list: FavoriteCover[]; stale: number }> {
  const ids = useFavorites.getState().lists.cover
  if (!ids.length) return { list: [], stale: 0 }
  const templates = useTemplates.getState().loaded.cover ? useTemplates.getState().cover : await useTemplates.getState().refresh('cover')
  const presets = new Map(COVER_PRESETS.map((def) => [def.id, def] as const))
  const tpls = new Map(templates.map((item) => [item.id, item] as const))
  const list: FavoriteCover[] = []
  let stale = 0
  for (const fav of ids) {
    const parsed = parseCoverFavoriteId(fav)
    if (parsed?.kind === 'preset' && presets.has(parsed.id)) list.push({ fav, kind: 'preset', def: presets.get(parsed.id) as CoverPresetDef })
    else if (parsed?.kind === 'template' && tpls.has(parsed.id)) {
      const item = tpls.get(parsed.id)
      if (item) list.push({ fav, kind: 'template', id: item.id, name: item.name, ratio: templateRatio(item.info) })
    } else stale += 1
  }
  return { list, stale }
}

/** 没有收藏时，每个比例给一份候选：原稿就是这个比例的内置预设（4:3 没有原稿款，用横版 16:9 的，换算时上下铺底） */
function candidatePresets(ratio: CoverVariantRatio): string[] {
  const want = ratio === '4:3' ? '16:9' : ratio
  return COVER_PRESETS.filter((def) => nativeRatio(def) === want).map(presetLine)
}

const CANDIDATES_PER_RATIO = 40

async function plan(): Promise<AgentToolResult> {
  const ratios = autoCoverRatios()
  if (!ratios.length) {
    return reply({
      ok: false,
      message: '自动封面没开（设置 → AI 剪辑 → 封面），或者一个比例都没勾。用户这次明确要做封面的话，用 get_cover / edit_cover 照常做一张即可'
    })
  }
  const { list, stale } = await favoriteCovers()
  const variants = savedCoverVariants(useCover.getState().variants)
  const done = ratios.filter((ratio) => variants[ratio])
  const favorites = list.map((item) =>
    item.kind === 'preset'
      ? { template: item.fav, 类型: '内置预设（四种比例都能出）', 说明: presetLine(item.def) }
      : { template: item.fav, 类型: '自己的封面模板', 名字: item.name, 原稿比例: item.ratio }
  )
  const perRatio = ratios.map((ratio) => {
    const native = list.filter((item) => (item.kind === 'preset' ? nativeRatio(item.def) === ratio : item.ratio === ratio))
    const anyPreset = list.filter((item) => item.kind === 'preset')
    return {
      比例: ratio,
      状态: variants[ratio] ? '已做（要重做就再 apply + save）' : '还没做',
      ...(list.length
        ? {
          收藏里最合适的: (native.length ? native : anyPreset.length ? anyPreset : list).slice(0, 6).map((item) => item.fav),
          ...(native.length || anyPreset.length ? {} : { 注意: '收藏里只有别的比例的自己的模板：换成这个比例版面会被拉伸，套用后 render_cover 仔细看，不行就改用内置预设' })
        }
        : { 候选内置预设: candidatePresets(ratio).slice(0, CANDIDATES_PER_RATIO) })
    }
  })
  return reply({
    ok: true,
    要做的比例: ratios,
    已做: done,
    还缺: ratios.filter((ratio) => !variants[ratio]),
    ...(list.length
      ? { 收藏的模板: favorites, 挑法: '只从收藏里挑：先挑和这条视频题材、气质对得上的；同一款内置预设可以出多个比例，用同一款出齐各比例风格最统一' }
      : {
        收藏的模板: [],
        挑法:
          '用户一个封面模板都没收藏：按这条视频的题材和气质，从每个比例的「候选内置预设」里挑一款（template 写预设 id，例如 cv-xxx）。' +
          '各比例尽量用同一款或同一组（标签相同）的预设。汇报时提醒用户可以在「封面预设」页点 ☆ 收藏常用的模板。'
      }),
    ...(stale ? { 提醒: `有 ${stale} 个收藏的模板已经不在了（被删除或改了版本），已跳过` } : {}),
    每个比例的步骤: perRatio,
    下一步:
      '对每个还缺的比例：1) auto_cover {action:"apply", ratio, template} 套模板（返回里带逐格填空清单）；' +
      '2) 一次 edit_cover 按清单里每格的「填法」换图（人像 / 底图 / 照片格 source:"clip" 取表情好、眼睛睁开的帧，各格用不同时刻；图标格、界面截图格没有合适的图就留着示意图）、抠图格 cutout、文字格改成这条视频的标题（贴着原文的行数和字数）；' +
      'MG / 地图 / 图文类片子的画面里本身带着字（大数字、标注、年份），底图要挑画面上字最少的那一帧（开场、纯地图推进的镜头），不然片子里的字会和封面标题抢；' +
      '3) render_cover 看一眼（字读得清、不挡脸）；4) auto_cover {action:"save", ratio}。自动封面不用先问标题候选，直接按内容定，汇报里列出来'
  })
}

/** template 参数：`preset:<id>` / `tpl:<id>` / 直接写预设 id / 自己的模板名字 */
async function resolveTemplate(raw: string): Promise<FavoriteCover | null> {
  const text = raw.trim()
  if (!text) return null
  const parsed = parseCoverFavoriteId(text)
  const presetId = parsed?.kind === 'preset' ? parsed.id : !parsed ? text : ''
  const def = presetId ? COVER_PRESETS.find((item) => item.id === presetId || item.name === presetId) : undefined
  if (def) return { fav: `preset:${def.id}`, kind: 'preset', def }
  const templates = useTemplates.getState().loaded.cover ? useTemplates.getState().cover : await useTemplates.getState().refresh('cover')
  const tplId = parsed?.kind === 'template' ? parsed.id : text
  const item = templates.find((entry) => entry.id === tplId || entry.name === tplId)
  return item ? { fav: `tpl:${item.id}`, kind: 'template', id: item.id, name: item.name, ratio: templateRatio(item.info) } : null
}

async function apply(args: Record<string, unknown>): Promise<AgentToolResult> {
  const ratio = args.ratio
  if (!isCoverVariantRatio(ratio)) return reply({ ok: false, message: `ratio 写 ${COVER_VARIANT_RATIOS.join(' / ')} 之一` })
  const picked = await resolveTemplate(typeof args.template === 'string' ? args.template : '')
  if (!picked) {
    return reply({
      ok: false,
      message: '没找到这个模板：template 写 auto_cover plan 返回里的 template 值（preset:cv-… / tpl:…），或者内置预设的 id。先 auto_cover {action:"plan"} 看清单'
    })
  }
  let message: string
  const notes: string[] = []
  // 先和已存的版本脱钩：不然重做同一个比例时，套上去的空模板会立刻同步盖掉已经做好的那张（存了之后才重新挂钩）
  useCover.setState({ activeVariant: null })
  if (picked.kind === 'preset') {
    message = await applyCoverPreset(picked.def, ratio)
    // 预设和工程画面同比例时会记成「自动（跟随项目）」：这里是按比例做版本，定成这个比例
    if (useCover.getState().aspect !== ratio) useCover.getState().setAspect(ratio)
  } else {
    const result = await applyCoverTemplate({ id: picked.id, name: picked.name })
    if (!result.ok) return reply({ ok: false, message: result.message })
    message = result.message
    if (useCover.getState().aspect !== ratio) {
      useCover.getState().setAspect(ratio)
      notes.push(`这款模板原本是 ${picked.ratio} 排的，换成 ${ratio} 后版面会被拉伸：render_cover 仔细看，字和格子变形明显就改用内置预设`)
    }
  }
  uiAction('cover', '自动封面：套模板', { ratio, template: picked.fav })
  const overview = await runCoverTool('get_cover', {})
  let cover: unknown = null
  try {
    cover = overview ? JSON.parse(overview.content) : null
  } catch {
    cover = null
  }
  return reply({
    ok: true,
    message: `${message}。下一步：一次 edit_cover 按下面「封面.模板」的清单换图、抠图、改字 → render_cover 看 → auto_cover {action:"save", ratio:"${ratio}"}`,
    比例: ratio,
    ...(notes.length ? { 提醒: notes } : {}),
    封面: cover
  })
}

function save(args: Record<string, unknown>): AgentToolResult {
  const cover = useCover.getState()
  let ratio: CoverVariantRatio | null = isCoverVariantRatio(args.ratio) ? args.ratio : isCoverVariantRatio(cover.aspect) ? cover.aspect : null
  if (!ratio && cover.aspect === 'auto') {
    // 跟随项目：工程画面正好是四种比例之一才认
    const project = useEditor.getState().project
    const ar = project.width / Math.max(1, project.height)
    ratio = COVER_VARIANT_RATIOS.find((item) => Math.abs((COVER_ASPECTS.find((a) => a.id === item)?.ratio ?? 0) - ar) < 0.01) ?? null
  }
  if (!ratio) return reply({ ok: false, message: `当前封面的比例是「${cover.aspect}」，不是 ${COVER_VARIANT_RATIOS.join(' / ')} 之一：传 ratio 指定存成哪个比例` })
  if (!hasVisibleCoverContent(cover)) return reply({ ok: false, message: '封面还是空的，先 apply 套模板、edit_cover 填好再存' })
  // 模板自带的示意图（剪影 / 示意插画）还没换就存，导出视频时会原样写进「视频名-4x3.png」
  const gate = coverPlaceholderGate(args.keepPlaceholders === true, `存成 ${ratio} 版本`)
  if (gate) {
    uiAction('cover', '自动封面：存版本被拦（还有示意图）', { ratio, 格子: gate.还是示意图 })
    return reply(gate)
  }
  if (cover.aspect !== ratio && cover.aspect !== 'auto') {
    return reply({ ok: false, message: `编辑器里的封面是 ${cover.aspect}，不是 ${ratio}：先 auto_cover {action:"apply", ratio:"${ratio}", template} 再存` })
  }
  cover.saveVariant(ratio)
  const missing = missingRatios()
  uiAction('cover', '自动封面：存比例版本', { ratio, 还缺: missing })
  return reply({
    ok: true,
    message:
      `已存成 ${ratio} 的封面版本（随工程保存；导出视频时写成「视频名-${ratio.replace(':', 'x')}.png」）。` +
      (missing.length ? `还缺 ${missing.join('、')}：接着 apply 下一个比例` : '要求的比例都做齐了，可以 export_video'),
    已做: COVER_VARIANT_RATIOS.filter((item) => hasVisibleCoverContent(useCover.getState().variants[item])),
    还缺: missing
  })
}

function list(): AgentToolResult {
  const variants = savedCoverVariants(useCover.getState().variants)
  return reply({
    ok: true,
    要做的比例: autoCoverRatios(),
    已做: COVER_VARIANT_RATIOS.filter((ratio) => variants[ratio]).map((ratio) => ({
      比例: ratio,
      模板: variants[ratio]?.origin?.name ?? '（自己排的）',
      图层数: variants[ratio]?.layers.length ?? 0
    })),
    还缺: missingRatios(),
    编辑器里打开的版本: useCover.getState().activeVariant
  })
}

export async function runAutoCoverTool(name: string, args: Record<string, unknown>): Promise<AgentToolResult | null> {
  if (name !== 'auto_cover') return null
  const action = typeof args.action === 'string' ? args.action : 'plan'
  if (action === 'plan') return plan()
  if (action === 'apply') return apply(args)
  if (action === 'save') return save(args)
  if (action === 'list') return list()
  if (action === 'open') {
    if (!isCoverVariantRatio(args.ratio)) return reply({ ok: false, message: `ratio 写 ${COVER_VARIANT_RATIOS.join(' / ')} 之一` })
    const ok = useCover.getState().loadVariant(args.ratio)
    return reply(
      ok
        ? { ok: true, message: `已把 ${args.ratio} 版本打开到封面编辑器：接着 edit_cover 改会同步写回这个版本`, 比例: args.ratio }
        : { ok: false, message: `还没有 ${args.ratio} 版本` }
    )
  }
  if (action === 'remove') {
    if (!isCoverVariantRatio(args.ratio)) return reply({ ok: false, message: `ratio 写 ${COVER_VARIANT_RATIOS.join(' / ')} 之一` })
    useCover.getState().removeVariant(args.ratio)
    return reply({ ok: true, message: `已删掉 ${args.ratio} 版本` })
  }
  return reply({ ok: false, message: 'action 写 plan / apply / save / list / open / remove' })
}

/**
 * 外部 Agent（MCP）看的自动封面状态：app_status、editing_guide 里带着。
 * 内置 AI 每轮有 autoCoverTailLine，外部 Agent 没有每轮附言，只能每次读状态时告诉它。
 */
export function autoCoverStatus(): Record<string, unknown> {
  const ratios = autoCoverRatios()
  if (!ratios.length) {
    return { 开着: false, 说明: '设置 → AI 剪辑 → 封面 里关着（或一个比例都没勾）：不自动设计新封面。导出会优先使用工程封面，没有设计稿时从成片选帧。明确不要封面时传 skipCover:true' }
  }
  const missing = missingRatios()
  return {
    开着: true,
    比例: ratios,
    已做: ratios.filter((ratio) => !missing.includes(ratio)),
    还缺: missing,
    怎么做: missing.length
      ? '这次要出成片的话，export_video 之前做：auto_cover {action:"plan"} 看模板和步骤 → 每个比例 auto_cover {action:"apply", ratio, template} → ' +
      'edit_cover 按清单填空（换成这条视频的画面、改成这条视频的标题）→ render_cover 看一眼 → auto_cover {action:"save", ratio}。' +
      '没做齐时 export_video 会先挡回来；只有用户明确说这次不要封面才给 export_video 传 skipCover:true'
      : '要求的比例都做好了，export_video 会把它们写在视频旁边（视频名-4x3.png…）'
  }
}

/** 附在每轮消息末尾的一行（自动封面开着时）：要做哪些比例、做了哪些、怎么做 */
export function autoCoverTailLine(): string {
  const ratios = autoCoverRatios()
  if (!ratios.length) return ''
  const missing = missingRatios()
  return (
    `<auto_cover>设置要求 AI 剪辑时自动设计封面，比例 ${ratios.join('、')}` +
    (missing.length
      ? `（还缺 ${missing.join('、')}）。这次要出成片的话，剪完、export_video 之前做：auto_cover {action:"plan"} 看收藏的模板和步骤 → 每个比例 apply → edit_cover 填空 → render_cover → save。` +
      '只是聊天、答疑、没有出片时不用做。'
      : '（都做好了，export_video 会把它们写在视频旁边）。') +
    '</auto_cover>'
  )
}

/**
 * export_video 前的闸门：自动封面开着、比例版本没做齐时拦一次。
 * 用户明确说这次不要封面，模型传 skipCover:true 放行。
 */
export function autoCoverExportBlock(): string | null {
  const missing = missingRatios()
  if (!missing.length) return null
  return (
    `设置里开着「AI 剪辑时自动设计封面」，还缺 ${missing.join('、')} 的封面：先 auto_cover {action:"plan"}，按步骤每个比例做一张再导出` +
    '（导出时会写成视频旁边的同名封面）。用户明确说这次不要封面时传 skipCover:true。'
  )
}

/** 优先交付工程里已设计的封面。关闭自动设计时也保留用户自己制作的封面。 */
export async function exportAutoCoverSidecars(outputs: string[]): Promise<string> {
  if (autoCoverRatios().length && Object.values(useCover.getState().variants).some(hasVisibleCoverContent)) {
    return exportVariantSidecars(outputs, 'png')
  }
  return exportCoverSidecars(outputs, 'png')
}
