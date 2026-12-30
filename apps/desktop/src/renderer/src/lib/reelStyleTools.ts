/**
 * 「病毒式图文片」（Vox2，横屏竖屏都行）的三个工具：
 *
 * | 工具 | 做什么 |
 * | --- | --- |
 * | `reel_style_reference` | 查手册：四层结构、六套基调、全部手法各自的时长区间和落地效果 id |
 * | `plan_reel_style` | 逐段排画面（底 / 剪贴 / 大字 / 强调 / 运镜），只出方案不改工程 |
 * | `apply_reel_style` | 把方案一次落地（一步撤销） |
 *
 * 规划逻辑在 reelStylePlan.ts（纯计算）；这里负责读工程、拼素材库、把每个手法翻译成
 * 一次 `add_effect` —— 全部走 `runTool` 递归调已经验证过的工具，不另起一套写工程的代码
 * （和 visualEditTools / webMediaTools 同一个路子）。
 *
 * ## 落地对照表
 *
 * | 手法 | 落地 |
 * | --- | --- |
 * | monoBase 单色底 | fx-reel-mono（keep = 基调的强调色）+ fx-cornerburn 暗角 + fx-papergrain 纸纹 |
 * | radialBurst 放射条纹 | fx-reel-burst（color 跟基调） |
 * | paperRipple 剪纸波纹 | fx-reel-ripple |
 * | deskProps / paperDrift | fx-reel-mono + 运镜；素材本身要 place_asset 先摆好 |
 * | cutout 剪贴贴纸 | fx-reel-cutout（描边 + 硬投影）；只在抠像层上有效果，不透明层自动跳过 |
 * | blurRise 模糊升起 | fx-reel-blurrise（实测 0.47 秒） |
 * | wireEcho 线框重影 | fx-reel-wire |
 * | wordBlur 逐词大字 | fx-reel-engrave（关掉投影）：逐字 0.17 秒落定 |
 * | stackWords 词块堆叠 | fx-reel-engrave（text 用 \| 分行、左对齐） |
 * | engrave 墙面刻字 | fx-reel-engrave（带硬投影） |
 * | ghostWall 幽灵词墙 / textBehind | fx-reel-ghost |
 * | marker 马克笔高亮 | fx-reel-marker（hit = 要高亮的词，实测 0.33 秒擦满） |
 * | barWipe 底衬条 | fx-reel-barwipe（0.13 秒长满） |
 * | odometer 数字滚动 | fx-reel-odometer |
 * | crashCut 黑场爆点 | fx-crashzoom |
 * | focusPush 聚焦推近（默认运镜） | fx-reel-focus（焦点 = 段里写的 focus → 宿主的人脸框 → 大字的位置；段够长再推一档） |
 * | slowPush / panThrough / parallax / handheldDrift | fx-kenburns / fx-pan / fx-reel-parallax / fx-handheld（规划器只会排横移；手持晃要模型点名才加） |
 *
 * ## 两个刻意不做的事
 *
 * **一、不自动摆素材。** 这套风格的底常常要换七八条素材，哪条对得上只有模型知道（plan 里给了
 * assetId 和 candidates）。自动摆的话一旦配错，撤销要退一大串。所以素材交给 `place_asset`，
 * 这里只往**已经在时间线上的画面**叠图形层。
 *
 * **二、不自动抠像。** 抠像一段要十几秒到几十秒，而且会把片段换成透明素材。
 * 剪贴层那几个效果（fx-reel-cutout / wire）在不透明画面上会自己跳过并回报，
 * 要真的抠就走 `apply_visual_edit` 的 backdrop / text_behind（那边有「先复制再抠」的完整流程）。
 */

import { clipDurationFrames, getTimeline, type Clip, type Project } from '@kb/project-schema'
import { toolEditor as useEditor } from '../store'
import type { AgentToolResult } from './agentTools'
import { anchorContext } from './agentPlanTools'
import {
  REEL_LOOKS,
  REEL_MOVES,
  REEL_MOVE_GROUP_ZH,
  REEL_PACE,
  REEL_STYLE_GUIDE,
  reelLookOf,
  reelMoveOf,
  resolveReelLook,
  resolveReelMove,
  type ReelPace
} from '../../../shared/reelStyle'
import { focusParamsOf, planReelStyle, reelMediaOf, type ReelPlanSegment } from './reelStylePlan'
import { reelMediaPolicy, reelVideoRefusal } from './reelSession'
import { libraryMaterials } from './visualEditTools'

export const REEL_STYLE_TOOL_NAMES: ReadonlySet<string> = new Set([
  'reel_style_reference',
  'plan_reel_style',
  'apply_reel_style'
])

export type ReelStyleToolDeps = {
  /** 递归调别的工具（落地全靠它） */
  runTool: (name: string, rawArgs: string) => Promise<AgentToolResult>
  /** 本机能用的抠像效果，一个都没装返回 null */
  mattingEffect: () => Promise<import('../../../shared/matting').AiMattingEffectId | null>
  /** inspect_assets 看过的素材画面描述 */
  inspectedDescriptions: () => Map<string, string>
}

type Raw = Record<string, unknown>

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value, null, 2) })
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const round2 = (v: number): number => Math.round(v * 100) / 100
/** 段里写的焦点：{ x, y } 或 [x, y]，画面比例；字符串数字也认，越界的不收 */
const focusOf = (v: unknown): { x: number; y: number } | null => {
  const pair = Array.isArray(v) ? v : v && typeof v === 'object' ? [(v as Raw).x, (v as Raw).y] : null
  if (!pair) return null
  const [x, y] = pair.map((p) => (typeof p === 'string' && p.trim() ? Number(p) : p))
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return null
  if (x < 0 || x > 1 || y < 0 || y > 1) return null
  return { x, y }
}

function parse(result: AgentToolResult): Raw {
  try {
    return JSON.parse(result.content) as Raw
  } catch {
    return { ok: false, message: result.content.slice(0, 200) }
  }
}

function strList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined
  const out = value.map((item) => resolveReelMove(item)).filter((item): item is string => Boolean(item))
  return out.length ? out : undefined
}

// ── ① 手册 ──────────────────────────────────────────────────────────

function referenceOf(args: Raw): AgentToolResult {
  const moveKey = resolveReelMove(args.move)
  if (moveKey) {
    const move = reelMoveOf(moveKey)!
    return json({
      ok: true,
      手法: move.name,
      key: move.key,
      组: REEL_MOVE_GROUP_ZH[move.group],
      什么时候用: move.use,
      前置: move.need === 'none' ? '无' : move.need === 'material' ? '要一条素材' : move.need === 'matting' ? '要抠像' : '要词级时间戳',
      一处多久: `${move.min}–${move.max} 秒`,
      落地效果: move.fx.length ? move.fx : undefined,
      另一条路: move.via,
      实测时间: move.timing
    })
  }
  const lookKey = resolveReelLook(args.look)
  if (lookKey) {
    const look = reelLookOf(lookKey)!
    return json({
      ok: true,
      基调: look.name,
      key: look.key,
      什么题材: look.use,
      底: look.base,
      强调色: look.accent,
      底色: look.bg,
      字色: look.ink,
      要不要去色: look.mono ? '要（整片只留强调色）' : '不要',
      标志手法: look.signature.map((key) => `${key}（${reelMoveOf(key)?.name ?? key}）`)
    })
  }
  const topic = str(args.topic) || 'guide'
  if (topic === 'looks') {
    return json({
      ok: true,
      基调: REEL_LOOKS.map((look) => ({ key: look.key, 名字: look.name, 什么题材: look.use, 强调色: look.accent, 去色: look.mono })),
      提示: 'reel_style_reference look=<key> 看一套的全部配色和标志手法'
    })
  }
  if (topic === 'moves') {
    const group = str(args.group)
    const list = REEL_MOVES.filter((move) => !group || move.group === group)
    return json({
      ok: true,
      手法: list.map((move) => ({
        key: move.key,
        名字: move.name,
        组: REEL_MOVE_GROUP_ZH[move.group],
        一处多久: `${move.min}–${move.max} 秒`,
        前置: move.need,
        落地: move.fx.length ? move.fx.join(' + ') : move.via
      })),
      提示: 'reel_style_reference move=<key> 看一个手法的实测时间参数'
    })
  }
  if (topic === 'pace') {
    return json({
      ok: true,
      节奏档: Object.entries(REEL_PACE).map(([key, value]) => ({
        key,
        名字: value.label,
        一个底活多久: `${value.baseSec[0]}–${value.baseSec[1]} 秒`,
        每秒几个词: value.wordsPerSec,
        每分钟高亮: value.markerPerMin,
        每分钟爆点: value.crashPerMin
      }))
    })
  }
  return json({
    ok: true,
    手册: REEL_STYLE_GUIDE,
    还能查: [
      'topic=looks 六套基调',
      `topic=moves ${REEL_MOVES.length} 个手法（可加 group=base|cutout|text|accent|camera）`,
      'topic=pace 节奏档',
      'look=<key>',
      'move=<key>'
    ],
    另一条路: '从零搭一段（有分层父子、前景遮挡、甩镜、一拍二）用 make_reel_scene，先 reel_scene_reference 看镜头语法'
  })
}

// ── ② 规划 ──────────────────────────────────────────────────────────

async function planTool(args: Raw, deps: ReelStyleToolDeps): Promise<AgentToolResult> {
  const state = useEditor.getState()
  const project = state.project
  const timeline = getTimeline(project)
  /**
   * 素材范围默认 any（图片、视频都配，同分图片先）；第五版起视频不再要用户点名（见 reelSession.ts 的 reelMediaPolicy）。
   * 策略那边以后要是又收紧，这里照样按它拦。
   */
  const media = reelMediaOf(args.media)
  if (media !== 'image') {
    const policy = reelMediaPolicy()
    if (policy.inSession && !policy.videoAllowed) {
      return json({ ok: false, ...reelVideoRefusal(`plan_reel_style 没按 media="${media}" 配素材`) })
    }
  }
  const mattingFx = args.matting === false ? null : await deps.mattingEffect()
  const pace: ReelPace = args.pace === 'calm' || args.pace === 'punchy' ? args.pace : 'normal'
  const plan = planReelStyle(anchorContext(project), {
    look: str(args.look) || 'inkDoc',
    pace,
    matting: Boolean(mattingFx),
    materials: libraryMaterials(project, timeline, deps.inspectedDescriptions()),
    media,
    allow: strList(args.moves),
    avoid: strList(args.avoid),
    fromSec: num(args.fromSec),
    toSec: num(args.toSec)
  })
  return json({
    ...plan,
    dryRun: true,
    下一步: plan.ok
      ? '按旁白内容改 segments（换手法、改 text / hit、给 need 的那几段配 assetId；缺的素材先 place_asset 摆上去），然后 apply_reel_style。'
      : undefined
  })
}

// ── ③ 落地 ──────────────────────────────────────────────────────────

/** 这个时间点上、画面轨最上面那条片段（图形层要叠在它上面） */
function hostAt(project: Project, sec: number): Clip | null {
  const fps = Math.max(1, project.fps)
  const frame = Math.round(sec * fps)
  const timeline = getTimeline(project)
  const order = new Map(timeline.tracks.map((track, index) => [track.id, index]))
  let best: Clip | null = null
  for (const clip of timeline.clips) {
    if (!clip.hasVideo) continue
    if (frame < clip.startFrame || frame >= clip.startFrame + clipDurationFrames(clip)) continue
    if (!best || (order.get(clip.trackId) ?? 0) > (order.get(best.trackId) ?? 0)) best = clip
  }
  return best
}

type Step = { effectId: string; params?: Record<string, unknown>; durationSec?: number }

/** 一段的手法 → 一串 add_effect */
function stepsFor(
  item: ReelPlanSegment,
  look: NonNullable<ReturnType<typeof reelLookOf>>,
  host: Clip | null = null,
  /** 画幅高 / 宽：估大字有多宽（推近时别把字推出画）要用 */
  aspect = 16 / 9
): Step[] {
  const steps: Step[] = []
  const dur = Math.max(0.3, item.endSec - item.startSec)
  const accent = look.accent
  const seen = new Set<string>()
  const push = (step: Step): void => {
    if (seen.has(step.effectId)) return
    seen.add(step.effectId)
    steps.push(step)
  }

  // 底
  if (item.base === 'monoBase' || item.base === 'deskProps' || item.base === 'paperDrift') {
    /**
     * 去色一律**全去**（keep 空）。
     *
     * 填强调色会连肤色一起保留 —— 肤色色相和朱红只差 0.02–0.05，真实帧一渲就看出来了
     * （见 fxReel.ts 里 keep 参数的注释）。这一种彩色由上层图形提供，不从素材里捞。
     */
    if (look.mono || item.base === 'monoBase') push({ effectId: 'fx-reel-mono', params: { amount: 0.95, keep: '', contrast: 0.2, lift: 0.05 } })
    push({ effectId: 'fx-cornerburn', params: { amount: 0.78 } })
    if (item.base !== 'deskProps') push({ effectId: 'fx-papergrain', params: { amount: 0.26 } })
  } else if (item.base === 'radialBurst') {
    push({ effectId: 'fx-reel-burst', params: { color: '#000000', strength: 0.1, count: 11, spin: 4 } })
    push({ effectId: 'fx-cornerburn', params: { amount: 0.7 } })
  } else if (item.base === 'paperRipple') {
    push({ effectId: 'fx-reel-ripple', params: { color: accent, base: look.bg, rings: 7, behind: false } })
  }

  // 剪贴层（不透明画面上效果会自己跳过并回报，不会画出一团东西）
  if (item.cutout === 'cutout' || item.cutout === 'blurRise') {
    push({ effectId: 'fx-reel-cutout', params: { stroke: '#ffffff', strokeWidth: 14, shadowOpacity: 0.5, shadowX: 18, shadowY: 20, tilt: -3 } })
    if (item.cutout === 'blurRise') push({ effectId: 'fx-reel-blurrise', params: { inSec: 0.47, rise: 0.18, from: 0.86, blur: 14 }, durationSec: Math.min(dur, 1.2) })
  } else if (item.cutout === 'wireEcho') {
    push({ effectId: 'fx-reel-wire', params: { color: '#ffffff', layers: 4, gap: 0.018, alpha: 0.42 } })
  } else if (item.cutout === 'stampGrid') {
    push({ effectId: 'fx-reel-stamps', params: { cols: 3, rows: 2, stagger: 0.2, inSec: 0.26 } })
  }

  // 大字
  const text = item.text.trim()
  if (text) {
    if (item.textMove === 'ghostWall' || item.textMove === 'textBehind') {
      push({
        effectId: 'fx-reel-ghost',
        params:
          item.textMove === 'textBehind'
            ? { text, size: 0.26, rows: 1, color: look.ink, alpha: 0.32, behind: false }
            : { text, size: 0.16, rows: 5, color: look.ink, alpha: 0.09, behind: false }
      })
    } else if (item.textMove === 'stackWords') {
      // 词块堆叠：按词分行（中文按三字一段切），每行一个 \|
      const lines = text.includes(' ') ? text.split(/\s+/) : (text.match(/.{1,3}/g) ?? [text])
      push({
        effectId: 'fx-reel-engrave',
        params: {
          text: lines.join('|'),
          size: 0.1,
          align: 'left',
          x: 0.12,
          color: look.ink,
          shadowOpacity: 0.35,
          lead: 1.05,
          stagger: 0.07,
          inSec: 0.17
        }
      })
    } else {
      // wordBlur 逐词大字 / engrave 墙面刻字：同一个效果，差别只在要不要硬投影和字色
      const carve = item.textMove === 'engrave'
      push({
        effectId: 'fx-reel-engrave',
        params: {
          text,
          size: 0.12,
          color: carve ? (look.mono ? '#6e6a63' : look.ink) : look.ink,
          shadowOpacity: carve ? 0.5 : 0,
          stagger: 0.03,
          inSec: 0.17
        }
      })
    }
  }

  // 强调
  if (item.accent === 'marker') {
    push({
      effectId: 'fx-reel-marker',
      params: { text, hit: item.hit || '', mark: accent, color: look.ink, knockout: '#ffffff', dir: 'rtl', inSec: 0.33, delay: 0.2 }
    })
  } else if (item.accent === 'barWipe') {
    push({ effectId: 'fx-reel-barwipe', params: { color: look.ink, text, textColor: look.bg, inSec: 0.13 } })
  } else if (item.accent === 'odometer') {
    const pair = (item.hit || '').split(/→|->|~|－|-/).map((part) => part.trim()).filter(Boolean)
    push({
      effectId: 'fx-reel-odometer',
      params: { from: pair[0] || '0', to: pair[1] || pair[0] || '0', mark: accent, color: look.ink, step: 0.25 }
    })
  } else if (item.accent === 'crashCut') {
    push({ effectId: 'fx-crashzoom', durationSec: Math.min(dur, 0.6) })
  } else if (item.accent === 'flickerCut') {
    // 规划器不会排它（参考片里没有）；模型手动点名时照样能落地
    push({ effectId: 'fx-reel-flicker', params: { every: 4, times: 4 }, durationSec: Math.min(dur, 0.6) })
  }

  /**
   * 运镜：放在底、字、高亮之后 —— 聚焦推近是对整层（已经叠好的底 + 字 + 高亮）做的，
   * 相当于 AE 里所有层都挂在同一串 Null 上，镜头一推大家一起推。
   * 默认（包括认不出的运镜名）都是聚焦推近；手持晃只有模型点名才加（参考片和教程里都没有）。
   */
  if (item.camera === 'panThrough') push({ effectId: 'fx-pan', params: { amount: 0.1 } })
  else if (item.camera === 'handheldDrift') push({ effectId: 'fx-handheld', params: { amount: 0.1 } })
  // 视差：按轨道层序自动分远近（底 ×0.35 / 中景 ×1 / 前景 ×1.7），三层都要加才看得出来
  else if (item.camera === 'parallax') push({ effectId: 'fx-reel-parallax', params: { depth: 'auto', push: 0.05, panY: -0.012 } })
  else if (item.camera === 'slowPush') push({ effectId: 'fx-kenburns', params: { amount: 0.05 } })
  else push({ effectId: 'fx-reel-focus', params: focusParamsOf(item, host, dur, aspect) })

  /**
   * 衔接：甩进来放在最后加 —— 它要带着这一段已经叠好的字和底一起甩，叠在最上面才对。
   * 上一段对应的「甩出去」在 applyTool 里补（要知道下一段是不是甩镜）。
   */
  if (item.trans === 'whip') push({ effectId: 'fx-reel-whip', params: { mode: 'in', dir: 'up', inSec: 0.8 }, durationSec: Math.min(dur, 1.2) })

  return steps
}

async function applyTool(args: Raw, deps: ReelStyleToolDeps): Promise<AgentToolResult> {
  const raw = Array.isArray(args.segments) ? (args.segments as Raw[]) : []
  if (!raw.length) return json({ ok: false, message: 'segments 是空的：先 plan_reel_style，把返回的 segments 改好再传过来' })
  const lookKey = resolveReelLook(args.look) ?? 'inkDoc'
  const look = reelLookOf(lookKey)!
  const dryRun = args.dryRun === true

  // 先把每一段翻成一串 add_effect（校验在落地之前做完，不要改了一半才发现第三段的参数不对）
  const jobs: Array<{ item: ReelPlanSegment; host: Clip | null; steps: Step[]; offsetSec: number; durSec: number }> = []
  const project0 = useEditor.getState().project
  const fps = Math.max(1, project0.fps)
  for (const entry of raw) {
    const startSec = num(entry.startSec) ?? 0
    const endSec = num(entry.endSec) ?? startSec + 2.5
    const item: ReelPlanSegment = {
      n: num(entry.n) ?? jobs.length + 1,
      startSec,
      endSec,
      quote: str(entry.quote),
      base: resolveReelMove(entry.base) ?? 'monoBase',
      baseLabel: '',
      textMove: resolveReelMove(entry.textMove) ?? 'wordBlur',
      text: str(entry.text),
      camera: resolveReelMove(entry.camera) ?? 'focusPush',
      ...(focusOf(entry.focus) ? { focus: focusOf(entry.focus)! } : {}),
      ...(entry.cutout ? { cutout: resolveReelMove(entry.cutout) ?? undefined } : {}),
      ...(entry.accent ? { accent: resolveReelMove(entry.accent) ?? undefined } : {}),
      ...(entry.hit ? { hit: str(entry.hit) } : {}),
      ...(entry.assetId ? { assetId: str(entry.assetId) } : {}),
      // 认 'whip' 和手法名（whipCut / 甩镜衔接）；其它一律硬切
      ...(str(entry.trans) === 'whip' || resolveReelMove(entry.trans) === 'whipCut' ? { trans: 'whip' as const } : {}),
      why: ''
    }
    const host = hostAt(project0, startSec + 0.05)
    jobs.push({
      item,
      host,
      steps: stepsFor(item, look, host, project0.height / Math.max(1, project0.width)),
      offsetSec: host ? round2(startSec - host.startFrame / fps) : 0,
      durSec: round2(Math.max(0.3, endSec - startSec))
    })
  }

  /**
   * 甩镜的另一半：下一段从下面甩进来，这一段最后 0.3 秒就同方向往上甩出去 ——
   * 只甩进不甩出的话，切点那一刀是「静止的画面 → 突然从下面冲上来」，接不上。
   * 只在两段落在不同的画面片段上时加；同一条片段上，下一段的甩进本身已经把画面带走了。
   */
  for (let i = 0; i + 1 < jobs.length; i += 1) {
    const cur = jobs[i]!
    const next = jobs[i + 1]!
    if (next.item.trans !== 'whip' || !cur.host) continue
    if (next.host && next.host.id === cur.host.id) continue
    cur.steps.push({ effectId: 'fx-reel-whip', params: { mode: 'out', dir: 'up', outSec: 0.3 } })
  }

  const report: Array<Record<string, unknown>> = []
  if (dryRun) {
    for (const job of jobs) {
      report.push({
        段: job.item.n,
        时间: `${job.item.startSec}–${job.item.endSec}s`,
        宿主: job.host?.id ?? '（这个时间点上没有画面片段）',
        要加的效果: job.steps.map((step) => step.effectId)
      })
    }
    return json({ ok: true, dryRun: true, look: lookKey, 段数: jobs.length, 明细: report })
  }

  let done = 0
  let failed = 0
  for (const job of jobs) {
    if (!job.host) {
      failed += 1
      report.push({
        段: job.item.n,
        ok: false,
        message: `${job.item.startSec} 秒这个时间点上没有画面片段：这套风格的图形层要叠在画面上，先 place_asset 摆一条底（plan 里给了 assetId / candidates）`
      })
      continue
    }
    const made: string[] = []
    const bad: string[] = []
    for (const step of job.steps) {
      const result = parse(
        await deps.runTool(
          'add_effect',
          JSON.stringify({
            effectId: step.effectId,
            clipId: job.host.id,
            startOffsetSeconds: job.offsetSec,
            durationSeconds: step.durationSec ?? job.durSec,
            ...(step.params ? { params: step.params } : {})
          })
        )
      )
      if (result.ok === false) bad.push(`${step.effectId}：${str(result.message) || '没加上'}`)
      else made.push(step.effectId)
    }
    if (made.length) done += 1
    if (bad.length) failed += 1
    report.push({
      段: job.item.n,
      ok: made.length > 0,
      时间: `${job.item.startSec}–${job.item.endSec}s`,
      宿主: job.host.id,
      加上了: made,
      ...(bad.length ? { 没加上: bad } : {})
    })
  }

  const hints: string[] = [
    `落地完必须 capture_preview 抓几帧核对（建议抓每段的中点：${jobs.slice(0, 4).map((job) => round2((job.item.startSec + job.item.endSec) / 2)).join('、')} 秒）。`
  ]
  if (jobs.some((job) => job.item.cutout)) {
    hints.push(
      '剪贴层（fx-reel-cutout / fx-reel-wire）只在**带透明通道的抠像层**上有效果，叠在不透明画面上会自己跳过。' +
      '要真的把人 / 物抠出来当贴纸，走 apply_visual_edit 的 backdrop / text_behind（那边有「先复制再抠」的完整流程），抠完再叠这两个。'
    )
  }
  if (look.mono) hints.push(`整片只留一种彩色 ${look.accent}：再加别的颜色就把这套风格的力量抵消掉了。`)
  return json({ ok: done > 0, look: lookKey, 做成: done, 有问题: failed, 明细: report, 核对: hints })
}

// ── 入口 ────────────────────────────────────────────────────────────

export async function runReelStyleTool(name: string, args: Raw, deps: ReelStyleToolDeps): Promise<AgentToolResult | null> {
  if (name === 'reel_style_reference') return referenceOf(args)
  if (name === 'plan_reel_style') return planTool(args, deps)
  if (name === 'apply_reel_style') return applyTool(args, deps)
  return null
}
