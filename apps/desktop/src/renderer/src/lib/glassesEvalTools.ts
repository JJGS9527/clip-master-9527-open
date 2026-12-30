/**
 * 黑框眼镜球 · 风格2「AI 剪辑大测评」：make_glasses_ball_style2（新建一条时间线一次做完，一整条是一个 3D合成）。
 *
 * 数据和原版式（三维动效「AI 剪辑大测评」）一样：测评目录（ai_eval_run 驱动豆包电脑版写出的 contestants.json）或者直接给的 contestants；
 * logo、价格、排行截图、录屏延时都使用测评采集器的数据（evalAssets.ts）。不一样的是：
 *   画面是白色办公室 3D合成（glassesEvalScene.ts），眼镜球当主持，左边立式竖屏放原片 / 成片，笔记本放剪辑录屏；
 *   眼镜球带主观点评：reviews 给每位的分数、一句话、优点、不足（AI 先看过成片再写），每条成片后点评、最后颁奖。
 *
 * 做的事：画幅 → 新时间线 → 分段配音 → 排分镜（glassesEvalPlan.ts）→ 录屏压成延时 → 3D合成（内部时间线放素材，只要画面）
 * → 配音挪到排好的时间、原片 / 成片的原声放主时间线 → 嘴型（原声段闭嘴）→ 字幕 → 配乐（原声段静音）→ 打开 3D合成。
 */
import { loadModelAsset, previewLog, type ModelAsset } from '@kb/preview-engine'
import { clipStreamsForAsset, createId, getTimeline, insertTrackOfKind, mapTimeline, syncTimelineTracks, type Asset, type Clip } from '@kb/project-schema'
import { toolEditor as useEditor } from '../store'
import { mediaSequence, placeRecording } from './recordedInputs'
import { useSettings } from '../store/settingsStore'
import type { AgentToolResult } from './agentTools'
import { aiClientInfo } from '../../../shared/aiClients'
import { aiEvalCancelled, useAiEvalProgress } from './aiEvalProgress'
import { planCharacterMouth } from './characterLipsync'
import { spokenDuration, type EvalTimingData } from './evalTiming'
import { CLIENT_LABEL, EVAL_ASPECTS, autoCollect, bundledLogoPng, importOrNull, loadEval, quietMusic, toolValues, type Contestant } from './evalAssets'
import { importPath, placeMusicBed } from './mediaPlacement'
import { experimentalOffMessage, isExperimentalOn } from './experimental'
import { defaultEvalScript, layoutEval, parseEvalScript, scoreText, type EvalLayout, type EvalPieceKey, type EvalReview } from './glassesEvalPlan'
import { buildEvalGraph, type EvalProp, type EvalTrack } from './glassesEvalScene'
import { OFFICE_ITEM_FILE, OFFICE_PROP_FILE, type OfficeItem } from './glassesOfficeScene'
import { GLASSES_BALL_S2_TOOL, glassesHostName } from './glassesBallSkill'
import { commitGraph, createEmptyScene3d, editGraph, openScene3dForClip, setScene3dLength, showEditPage } from './scene3dActions'
import { setParam } from './scene3dGraph'
import { clamp, fail, json, num, r2, str, type Raw } from './windowBeatKit'

export const GLASSES_BALL_S2_TOOL_NAMES: ReadonlySet<string> = new Set([GLASSES_BALL_S2_TOOL])
export type GlassesEvalDeps = { runTool: (name: string, rawArgs: string) => Promise<AgentToolResult> }

const parse = (res: AgentToolResult): Raw => {
  try {
    return JSON.parse(res.content) as Raw
  } catch {
    return { ok: false, message: res.content.slice(0, 300) }
  }
}
const normText = (s: string): string => s.toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '')
const normName = (v: unknown): string => str(v).toLowerCase().replace(/[\s\-_·.]/g, '')

/** reviews：按序号或模型名对上每一位；score 0–10 */
function readReviews(raw: unknown, C: Contestant[], problems: string[]): EvalReview[] {
  const list = Array.isArray(raw) ? (raw as unknown[]) : []
  const out: Array<EvalReview | null> = C.map(() => null)
  list.forEach((x, k) => {
    const o = x && typeof x === 'object' ? (x as Raw) : null
    if (!o) return
    const byName = str(o.model) ? C.findIndex((c, j) => !out[j] && normName(c.model) === normName(o.model)) : -1
    const j = byName >= 0 ? byName : k < C.length && !out[k] ? k : -1
    if (j < 0) {
      problems.push(`reviews 第 ${k + 1} 条对不上参赛模型（model 写参赛的模型名）`)
      return
    }
    const score = num(o.score)
    if (score === undefined || score < 0 || score > 10) {
      problems.push(`${C[j]?.model} 的 score 要 0–10 的数`)
      return
    }
    const arr = (v: unknown): string[] => (Array.isArray(v) ? v.map(str).filter(Boolean).slice(0, 3) : str(v) ? [str(v)] : [])
    out[j] = { score: Math.round(score * 10) / 10, verdict: str(o.verdict).slice(0, 14), good: arr(o.good), bad: arr(o.bad), say: str(o.say) }
  })
  return out.map((r, j) => {
    if (!r) problems.push(`缺 ${C[j]?.model} 的点评（reviews 里给 { model, score, verdict, good, bad }）`)
    return r ?? { score: 0, verdict: '', good: [], bad: [], say: '' }
  })
}

/** 每段单独配一条音（不带字幕），先从 0 秒起首尾接着放，排完时间再挪过去 */
async function ttsPieces(
  pieces: Array<{ key: EvalPieceKey; text: string }>,
  args: Raw,
  deps: GlassesEvalDeps,
  timelineId: string,
  recordings?: string[]
): Promise<{ dur: Partial<Record<EvalPieceKey, number>>; clips: Partial<Record<EvalPieceKey, string>>; model: unknown } | string> {
  const fps = Math.max(1, useEditor.getState().project.fps)
  const out = { dur: {} as Partial<Record<EvalPieceKey, number>>, clips: {} as Partial<Record<EvalPieceKey, string>>, model: undefined as unknown }
  let at = 0
  for (const [index, p] of pieces.entries()) {
    const call = (withStyle: boolean): Promise<AgentToolResult> =>
      deps.runTool(
        'generate_voiceover',
        JSON.stringify({
          text: p.text,
          trackId: 'auto',
          startFrame: Math.round(at * fps),
          subtitles: false,
          ...(withStyle && num(args.speed) ? { speed: num(args.speed) } : {}),
          ...(str(args.voice) ? { voice: str(args.voice) } : {}),
          ...(str(args.engine) ? { engine: str(args.engine) } : {}),
          ...(str(args.model) ? { model: str(args.model) } : {})
        })
      )
    let r = recordings ? await placeRecording(deps.runTool, recordings[index], Math.round(at * fps)) : parse(await call(true))
    if (!recordings && r.ok === false && /style condition|不支持.*语速/i.test(str(r.message)) && num(args.speed)) r = parse(await call(false))
    if (r.ok === false) return `「${p.key}」这段配音没做成：${str(r.message)}`
    out.model = r.用的模型
    const clip = getTimeline(useEditor.getState().project, timelineId).clips.find((c) => c.id === str(r.clipId))
    if (!clip) return `「${p.key}」的配音没落上时间线`
    const dur = (clip.outFrame - clip.inFrame) / fps
    out.dur[p.key] = dur
    out.clips[p.key] = clip.id
    at += dur + 0.5
  }
  return out
}

/** 一条片子的宽 / 高（ffprobe 转正后的；没有按素材表） */
const aspectOf = (info: { width?: number; height?: number } | null | undefined, a?: Asset | null): number => {
  if (info?.width && info.height) return info.width / info.height
  if (a?.width && a.height) return a.width / a.height
  return 9 / 16
}

async function style2(args: Raw, deps: GlassesEvalDeps, autoNotes?: unknown): Promise<AgentToolResult> {
  if (!isExperimentalOn('scene3d')) {
    if (args.enable3d === true) useSettings.getState().setExperimental('scene3d', true)
    else return fail(`${experimentalOffMessage('scene3d')}（这个风格整条都在 3D合成里做）。用户同意的话，同样的参数加 enable3d:true 再调一次，会帮他打开 3D合成`)
  }
  const data = await loadEval(args)
  if (typeof data === 'string') return fail(data)
  const C = data.contestants
  const notes: string[] = []
  const problems: string[] = []
  if (!C.length)
    return fail('没有参赛模型', {
      怎么给: 'evalDir 给测评采集器（ai_eval_run）写出的测评目录；或者 contestants:[{ provider, model, result: 成片路径, editorRec, clientRec, timelineRec, time, calls, … }]，再给 source:{ path, topic }、prompt'
    })
  const aspect = str(args.aspect) || '3:4'
  const size = EVAL_ASPECTS[aspect]
  if (!size) return fail(`aspect 只能是 ${Object.keys(EVAL_ASPECTS).join(' / ')}`)
  const srcInfo = data.source.path ? await window.desktop.aiEvalProbe(data.source.path) : null
  if (!srcInfo?.ok) problems.push(`原片打不开：${srcInfo?.message ?? '没给 source.path'}`)
  const resInfo = await Promise.all(C.map((c) => (c.result ? window.desktop.aiEvalProbe(c.result) : Promise.resolve({ ok: false, message: '没给成片路径' } as Awaited<ReturnType<typeof window.desktop.aiEvalProbe>>))))
  resInfo.forEach((r, i) => {
    if (!r.ok) problems.push(`${C[i]?.model} 的成片打不开：${r.message}`)
  })
  const dryRun = args.dryRun === true
  const reviewProblems: string[] = []
  const reviews = readReviews(args.reviews, C, reviewProblems)
  if (!dryRun) problems.push(...reviewProblems)
  const srcSec = srcInfo?.durationSec ?? 0
  const srcAspectText = srcInfo?.width && srcInfo.height ? (srcInfo.height > srcInfo.width ? '竖屏' : srcInfo.height === srcInfo.width ? '方屏' : '横屏') : '—'
  // 价格 / 上下文、排行截图：使用测评数据（没填的去官方价格页 / 排行榜取）
  if (args.fetchCards !== false && !dryRun) {
    for (const c of C) {
      const lack = (v: string): boolean => !v || v === '—'
      if (!lack(c.priceIn) && !lack(c.priceOut) && !lack(c.ctx)) continue
      const r = await window.desktop.aiEvalModelCard({ provider: c.provider, model: c.model })
      if (!r.ok) {
        notes.push(`${c.model} 的价格没取到：${r.message}`)
        continue
      }
      if (lack(c.priceIn) && r.priceIn) c.priceIn = r.priceIn
      if (lack(c.priceOut) && r.priceOut) c.priceOut = r.priceOut
      if (lack(c.ctx) && r.ctx) c.ctx = r.ctx
    }
  }
  let boardGot = ''
  if (args.fetchBoard !== false && !dryRun) {
    for (const c of C) {
      if (c.shot) continue
      const r = await window.desktop.aiEvalLeaderboard({ model: c.model })
      if (!r.ok || !r.path) {
        notes.push(`${c.model} 的排行截图没截到：${r.message}`)
        continue
      }
      c.shot = r.path
      if (!c.rank) c.rank = r.listed && r.rank ? `第 ${r.rank} 名` : '未收录'
      if ((!c.ctx || c.ctx === '—') && r.ctx) c.ctx = r.ctx
      if (r.board) boardGot = boardGot || r.board
    }
  }
  for (const c of C) if (!c.rank) c.rank = '未收录'
  if (!data.board) data.board = boardGot || 'Arena 文本排行榜'
  const models: EvalTimingData[] = C.map((c) => ({ ...c }))
  const client = CLIENT_LABEL[C[0]?.client ?? ''] ?? '豆包电脑版'
  const host = glassesHostName(args.hostName)
  // 每位自己的提示词：测评目录里每位记了 prompt（一位不指定风格、一位指定风格时不一样）；参数 contestants 里写了的优先
  const prompts: string[] = C.map(() => '')
  {
    const given = Array.isArray(args.contestants) ? (args.contestants as Raw[]) : []
    let file: Raw[] = []
    if (data.dir) {
      const r = await window.desktop.aiEvalReadJson(`${data.dir.replace(/[\\/]+$/, '')}\\contestants.json`)
      if (r.ok && r.data && Array.isArray((r.data as Raw).contestants)) file = (r.data as Raw).contestants as Raw[]
    }
    C.forEach((c, i) => {
      const hit = [...given, ...file].find((x) => x && normName(x.model) === normName(c.model) && str(x.prompt))
      prompts[i] = hit ? str(hit.prompt) : ''
    })
  }
  const differ = new Set(prompts.filter(Boolean)).size >= 2
  const promptText = differ ? C.map((_, i) => `${'ABCDEFGH'[i]}：${prompts[i] || data.prompt}`).join('\n') : prompts.find(Boolean) || data.prompt || '（提示词）'
  const topic = data.source.topic || '一段口播'
  const durationText = spokenDuration(srcSec)
  const aspectText = data.source.aspect || srcAspectText
  const script =
    str(args.script) ||
    defaultEvalScript({ models, reviews, topic, duration: durationText, aspect: aspectText, prompt: data.prompt || '（提示词）', board: data.board, client, prompts, host })
  const parsed = parseEvalScript(script, C.length)
  const recordings = mediaSequence(useEditor.getState().project.assets, args, 'narrationAssetIds', parsed.pieces.length)
  if (recordings.error) return fail(recordings.error)
  problems.push(...parsed.problems)
  notes.push(...parsed.notes)
  const resultSec = resInfo.map((r) => Number((r as { durationSec?: number }).durationSec ?? 0))
  const playSec = clamp(num(args.playSec) ?? 12, 3, 60)
  const turnSec = clamp(num(args.turnSec) ?? 5, 2, 30)
  if (problems.length && !dryRun) return fail(`有 ${problems.length} 处问题，工程没动`, { 问题: problems, ...(notes.length ? { 提醒: notes } : {}) })
  if (dryRun) {
    const voice = Object.fromEntries(parsed.pieces.map((p) => [p.key, normText(p.text).length / 4.6])) as Partial<Record<EvalPieceKey, number>>
    const L = layoutEval({ n: C.length, voice, resultSec, sourceSec: srcSec, playSec, turnSec })
    return json({
      ok: true,
      dryRun: true,
      message: '只是方案，工程没动',
      画幅: `${aspect}（${size[0]}×${size[1]}）`,
      参赛: C.map((c, i) => `${i + 1}. ${c.provider} · ${c.model}：成片 ${r2(resultSec[i] ?? 0)} 秒，用时 ${c.time}，调用 ${c.calls} 次，费用 ${c.cost}`),
      看片: {
        成片: C.map((c) => c.result),
        怎么看: '正式落地前要有 reviews（眼镜球的主观打分）：先 import_media 导入这几条成片，用 extract_clip_frames / inspect_assets 看画面（字幕、包装、节奏），再写 reviews:[{ model, score: 0–10, verdict: 评分牌上的一句话（12 字内）, good:[优点], bad:[不足] }]'
      },
      ...(reviewProblems.length ? { 点评还缺: reviewProblems } : {}),
      稿子: parsed.pieces.map((p) => `${p.key}：${p.text.slice(0, 40)}${p.text.length > 40 ? '…' : ''}`),
      分镜: L.segs.map((s) => `${r2(s.t0)}–${r2(s.t1)}s ${s.k}${['intro', 'run', 'result', 'review', 'wall'].includes(s.k) ? ` ${s.i + 1}` : ''}`),
      估计总长: `${r2(L.total)} 秒`,
      ...(problems.length ? { 问题: problems } : {}),
      ...(notes.length ? { 提醒: notes } : {})
    })
  }

  // 每一步用了几秒（返回给 AI / 用户看慢在哪）
  const took: Record<string, number> = {}
  let lapAt = Date.now()
  const lap = (name: string): void => {
    const now = Date.now()
    took[name] = Math.round((now - lapAt) / 100) / 10
    lapAt = now
  }
  // ① 画幅、新时间线
  const fmt = parse(await deps.runTool('set_project_format', JSON.stringify({ width: size[0], height: size[1] })))
  if (fmt.ok === false) notes.push(`画幅没改成 ${aspect}：${str(fmt.message)}`)
  const title = str(args.name) || 'AI 剪辑大测评'
  const created = useEditor.getState().createTimeline(title)
  useEditor.getState().setActiveTimeline(created.id)
  const fps = Math.max(1, useEditor.getState().project.fps)
  const F = (sec: number): number => Math.max(0, Math.round(sec * fps))

  // ② 素材
  const source = await importPath(data.source.path)
  if (typeof source === 'string') return fail(`原片没导进来：${source}`)
  const results: Asset[] = []
  for (const c of C) {
    const a = await importPath(c.result)
    if (typeof a === 'string') return fail(`${c.model} 的成片没导进来：${a}`)
    results.push(a)
  }
  const tlRecs = await Promise.all(C.map((c) => importOrNull(c.timelineRec, `${c.model} 的时间线回放录屏`, notes)))
  const shots = await Promise.all(C.map((c) => importOrNull(c.shot, `${c.model} 的排行截图`, notes)))
  const logoPaths = await Promise.all(C.map(async (c) => c.logo || (await bundledLogoPng(c.provider, c.model))))
  const logos = await Promise.all(logoPaths.map((p, i) => importOrNull(p, `${C[i]?.model} 的 logo`, notes)))
  const tv = await toolValues([...new Set(C.map((c) => c.client))], Array.isArray(args.tools) ? (args.tools as unknown[]).filter((t): t is Raw => !!t && typeof t === 'object') : [])
  const tools = String(tv.tools ?? '')
    .split('\n')
    .filter(Boolean)
    .slice(0, 2)
    .map((line) => {
      const [name = '', desc = '', pts = ''] = line.split('|')
      return { name: name.trim(), desc: desc.trim(), points: pts.split('/').map((p) => p.trim()).filter(Boolean) }
    })
  const toolIcons = await Promise.all([0, 1].map((k) => importOrNull(String(tv[`toolIcon${k + 1}`] ?? ''), '工具图标', notes)))
  // AI 客户端的样子：第一位的客户端录屏第 2 秒截一张
  let clientStill: Asset | null = null
  if (C[0]?.clientRec) {
    const fr = await window.desktop.aiEvalFrame({ input: C[0].clientRec, atSec: 2 })
    if (fr.ok && fr.path) clientStill = await importOrNull(fr.path, 'AI 客户端截图', notes)
  }

  lap('导入素材')
  // ③ 配音
  const nar = await ttsPieces(parsed.pieces, args, deps, created.id, recordings.ids)
  if (typeof nar === 'string') return fail(nar, { 时间线: created.id })

  lap('配音')
  // ④ 排时间
  const L: EvalLayout = layoutEval({ n: C.length, voice: nar.dur, resultSec, sourceSec: srcSec, playSec, turnSec })
  // 录屏压成这一段那么长的延时视频（进度条走满整段）
  const recA: Array<Asset | null> = []
  const recB: Array<Asset | null> = []
  for (const [i, c] of C.entries()) {
    const run = L.segs.find((s) => s.k === 'run' && s.i === i)
    const lapse = async (input: string, what: string): Promise<Asset | null> => {
      if (!input || !run) return null
      const len = run.t1 - run.t0
      const r = await window.desktop.aiEvalTimelapse({ input, durationSec: len, barStartSec: 0.3, barEndSec: Math.max(0.6, len - 0.4), mode: 'whole', height: 1080 })
      if (!r.ok || !r.path) {
        notes.push(`${what}的延时视频没做成：${r.message}`)
        return null
      }
      return importOrNull(r.path, what, notes)
    }
    recA.push(await lapse(c.editorRec, `${c.model} 剪辑高手9527 录屏`))
    recB.push(await lapse(c.clientRec, `${c.model} AI 客户端录屏`))
  }

  lap('录屏延时')
  // ⑤ 3D合成：内部时间线放素材（只要画面）
  const made = createEmptyScene3d(0)
  if (!made.ok || !made.timelineId || !made.clipId) return fail(`3D合成没建出来：${made.message}`, { 时间线: created.id })
  const child = made.timelineId
  setScene3dLength(child, F(L.total))
  const lane = (items: Array<{ asset: Asset | null; t0: number; t1: number; from?: number }>): EvalTrack | null => {
    const list = items.filter((x) => x.asset && x.t1 - x.t0 > 0.05)
    if (!list.length) return null
    const trackId = useEditor.getState().addTrack('video', child)
    let lastEnd = 0
    for (const x of list) {
      const a = x.asset as Asset
      const start = Math.max(lastEnd, F(x.t0))
      const frames = Math.max(1, F(x.t1) - start)
      const before = new Set(getTimeline(useEditor.getState().project, child).clips.map((c) => c.id))
      const still = a.kind === 'image'
      useEditor.getState().addAssetToTrack(a.id, trackId, start, child, { durationFrames: frames, ...(still ? {} : { inFrame: F(x.from ?? 0) }) })
      const clip = getTimeline(useEditor.getState().project, child).clips.find((c) => !before.has(c.id))
      if (!clip) {
        notes.push(`「${a.name}」没放进 3D合成：${useEditor.getState().status || '没放进去'}`)
        continue
      }
      useEditor.getState().patchClip(clip.id, { hasAudio: false, volume: 0, ...(still ? { outFrame: clip.inFrame + frames } : {}) }, child)
      lastEnd = clip.startFrame + (clip.outFrame - clip.inFrame)
    }
    const first = list[0]?.asset as Asset
    return { id: trackId, aspect: first.width && first.height ? first.width / first.height : 1 }
  }
  const segs = L.segs
  const of = (k: string): typeof segs => segs.filter((s) => s.k === k)
  const srcSegs = [...of('source'), ...of('sourcePlay')]
  const srcStart = srcSegs[0]?.t0 ?? 0
  const srcEnd = srcSegs[srcSegs.length - 1]?.t1 ?? 0
  const sourceTrack = lane([{ asset: source, t0: srcStart, t1: srcEnd, from: 0 }])
  if (sourceTrack) sourceTrack.aspect = aspectOf(srcInfo, source)
  // 成片：每位整条一段 + 轮流回看一段（画面和主时间线上的原声对齐）
  const quietOf = (t0: number): [number, number] | undefined => L.quiet.find(([a]) => a >= t0 - 1e-3 && a <= t0 + 0.6)
  /** 成片画面从素材第几秒放：出声那一刻（q0）正好放到 play.from（放不到就从 0 秒起，声音跟着往后挪） */
  const visualFromOf = (s: (typeof segs)[number]): number => {
    const q = quietOf(s.t0)
    return Math.max(0, (s.play?.from ?? 0) - ((q?.[0] ?? s.t0) - s.t0))
  }
  const resultItems = [...of('result'), ...of('wall')]
    .sort((a, b) => a.t0 - b.t0)
    .map((s) => ({ asset: results[s.i] ?? null, t0: s.t0, t1: s.t1, from: visualFromOf(s) }))
  const resultTrack = lane(resultItems)
  if (resultTrack) resultTrack.aspect = aspectOf(resInfo[0] as { width?: number; height?: number }, results[0])
  const recATrack = lane(of('run').map((s) => ({ asset: recA[s.i] ?? null, t0: s.t0, t1: s.t1 })))
  const recBTrack = lane(of('run').map((s) => ({ asset: recB[s.i] ?? null, t0: s.t0, t1: s.t1 })))
  const tlTrack = lane(of('result').map((s) => ({ asset: tlRecs[s.i] ?? null, t0: s.t0, t1: s.t1, from: C[s.i]?.timelineOffsetSec ?? 0 })))
  const shotTrack = lane(of('intro').map((s) => ({ asset: shots[s.i] ?? null, t0: s.t0, t1: s.t1 })))
  const tools0 = of('tools')[0]
  const stillTrack = tools0 ? lane([{ asset: clientStill, t0: tools0.t0, t1: tools0.t1 }]) : null
  const logoTracks = logos.map((a) => lane([{ asset: a, t0: 0, t1: L.total }]))
  const iconTracks = toolIcons.map((a) => (tools0 ? lane([{ asset: a, t0: tools0.t0, t1: tools0.t1 }]) : null))

  // ⑥ 节点图
  const assets = {} as Record<OfficeItem, ModelAsset>
  for (const [item, file] of Object.entries(OFFICE_ITEM_FILE) as Array<[OfficeItem, string]>) {
    if (item === 'display') continue
    const a = await loadModelAsset(file)
    if (a) assets[item] = a
  }
  const props: Partial<Record<EvalProp, ModelAsset>> = {}
  for (const [item, file] of Object.entries(OFFICE_PROP_FILE) as Array<[EvalProp, string]>) {
    const a = await loadModelAsset(file)
    if (a) props[item] = a
  }
  const project = useEditor.getState().project
  const built = buildEvalGraph({
    fps,
    width: project.width,
    height: project.height,
    layout: L,
    assets,
    props,
    models,
    reviews,
    texts: { title: str(args.title) || 'AI 剪辑大测评', topic, duration: durationText, aspect: aspectText, prompt: promptText, board: data.board, client, tools, host },
    tracks: { source: sourceTrack, result: resultTrack, recA: recATrack, recB: recBTrack, tl: tlTrack, shot: shotTrack, clientStill: stillTrack, logos: logoTracks, toolIcons: iconTracks },
    ...(str(args.accent) ? { accent: str(args.accent) } : {})
  })
  notes.push(...built.notes)
  commitGraph(child, built.graph, '眼镜球 AI 剪辑大测评：整条的节点图')
  showEditPage()
  useEditor.getState().setActiveTimeline(created.id)

  lap('3D合成')
  // ⑦ 主时间线：配音挪到排好的时间；原片 / 成片的原声（只要声音）放一条音频轨
  const voiceClipIds: string[] = []
  {
    const p = useEditor.getState().project
    const tl = getTimeline(p, created.id)
    let tracks = tl.tracks
    const clips: Clip[] = tl.clips.map((c) => {
      for (const s of segs) {
        if (s.voice && nar.clips[s.voice.key] === c.id) {
          voiceClipIds.push(c.id)
          return { ...c, startFrame: F(s.voice.at) }
        }
      }
      return c
    })
    const ins = insertTrackOfKind(tracks, 'audio')
    tracks = ins.tracks
    for (const s of segs) {
      if (!s.play) continue
      const q = quietOf(s.t0)
      if (!q) continue
      const a = s.play.what === 'source' ? source : results[s.play.i]
      if (!a || !a.hasAudio) continue
      const srcFrames = Math.max(1, a.durationFrames || F(a.durationSec || 0))
      // 声音和 3D合成里的画面对齐：画面从 visualStart 起、从素材的 visualFrom 秒放，到 q0 时正放到 visualFrom + (q0 - visualStart)
      const visualStart = s.play.what === 'source' ? srcStart : s.t0
      const visualFrom = s.play.what === 'source' ? 0 : visualFromOf(s)
      const inF = F(visualFrom + (q[0] - visualStart))
      const len = Math.max(1, Math.min(F(q[1]) - F(q[0]), srcFrames - inF))
      clips.push({ id: createId('clip'), assetId: a.id, trackId: ins.track.id, startFrame: F(q[0]), inFrame: inF, outFrame: inF + len, volume: 1, opacity: 1, ...clipStreamsForAsset(a), hasVideo: false })
    }
    useEditor.setState({ project: mapTimeline(useEditor.getState().project, created.id, (item) => syncTimelineTracks({ ...item, tracks, clips })) })
  }

  // ⑧ 嘴型：按口播；原声段闭嘴
  let mouthNote = '没生成'
  const mouth = await planCharacterMouth(useEditor.getState().project, child, made.clipId, F(L.total))
  if (mouth.ok) {
    const quiet = L.quiet.map(([a, b]) => [F(a) - 2, F(b) + 2] as const)
    const inQuiet = (frame: number): boolean => quiet.some(([a, b]) => frame >= a && frame <= b)
    const open = mouth.plan.open.map((k) => (inQuiet(k.frame) ? { ...k, value: 0 } : k))
    // 原声段两头各补一个闭嘴的帧，嘴不会从上一个字一路张着滑进去
    for (const [a, b] of quiet) open.push({ frame: Math.max(0, a), value: 0 }, { frame: b, value: 0 })
    open.sort((x, y) => x.frame - y.frame)
    const dedup = open.filter((k, i) => i === 0 || k.frame !== open[i - 1]?.frame)
    editGraph(child, '按口播生成嘴型', (g) => {
      let next = setParam(g, built.characterId, 'mouthOpen', { keys: dedup })
      next = setParam(next, built.characterId, 'mouthWidth', mouth.plan.width.length ? { keys: mouth.plan.width } : undefined)
      return setParam(next, built.characterId, 'talk', 0)
    })
    mouthNote = mouth.plan.mode === 'transcript' ? `按逐字时间一个字一张一合（${mouth.plan.syllables} 个字），原声段闭嘴` : '按音量开合（没有逐字时间）'
  } else notes.push(`嘴型没生成：${mouth.message}`)

  lap('嘴型')
  // ⑨ 字幕（只给配音段）、配乐（原声段静音）
  const portrait = project.height > project.width * 1.08
  if (args.subtitles !== false) {
    for (const id of voiceClipIds) {
      const r = parse(await deps.runTool('add_subtitles_from_transcript', JSON.stringify({ clipId: id, onlyClip: true, maxChars: portrait ? 12 : 16 })))
      if (r.ok === false) notes.push(`字幕没落上：${str(r.message)}`)
    }
    const st = parse(
      await deps.runTool(
        'style_subtitles',
        JSON.stringify({ params: { style: 'pill', font: 'sans', color: '#ffffff', bgColor: '#1d2027', bgOpacity: 0.86, weight: 700, y: portrait ? 0.86 : 0.9, anim: 'pop', scale: portrait ? 1.05 : 1 } })
      )
    )
    if (st.ok === false) notes.push(`字幕样式没套上：${str(st.message)}`)
  }
  let music: Raw | string = '没加配乐（music:false）'
  if (args.music !== false) {
    const before = new Set(getTimeline(useEditor.getState().project, created.id).clips.map((c) => c.id))
    music = await placeMusicBed(created.id, L.total, str(args.music) || '轻电子 科技 弱存在感', clamp(num(args.musicVolume) ?? 0.14, 0, 1), 1.2, 2.4, notes)
    const added = new Set(getTimeline(useEditor.getState().project, created.id).clips.filter((c) => !before.has(c.id) && c.hasAudio && !c.hasVideo).map((c) => c.id))
    const cuts = quietMusic(created.id, added, L.quiet)
    if (cuts) notes.push(`配乐在 ${L.quiet.length} 段原声里静音（切了 ${cuts} 刀）`)
  }

  lap('字幕和配乐')
  // ⑩ 直接进 3D合成（open:false 留在剪辑页）
  const open = args.open !== false
  if (open) {
    const opened = openScene3dForClip(made.clipId)
    if (!opened.ok) notes.push(`3D合成没打开：${opened.message}（双击时间线上的 3D合成片段进去）`)
  }
  previewLog.info('agent', '眼镜球 风格2 落地', { 模型: C.length, 秒: L.total, 节点: built.graph.nodes.length })
  const grabAt = (s: (typeof segs)[number]): number => r2(s.voice ? Math.min(s.voice.at + s.voice.dur * 0.65, s.t1 - 0.3) : s.t0 + Math.min((s.t1 - s.t0) * 0.5, 4))
  return json({
    ok: true,
    message: `AI 剪辑大测评做好了：新建时间线「${title}」（${r2(L.total)} 秒，${aspect}），${C.length} 位选手、${segs.length} 个分镜，一整条是一个 3D合成${open ? '，已经打开 3D合成' : ''}`,
    timelineId: created.id,
    '3D合成': { clipId: made.clipId, timelineId: child, 节点: built.graph.nodes.length, 角色节点: built.characterId, 摄像机节点: built.cameraId, 竖屏画面节点: built.displayImageId, 笔记本画面节点: built.laptopImageId },
    ...(autoNotes ? { 自动采集: { 测评目录: str(args.evalDir), 结果: autoNotes } } : {}),
    配音: { 用的模型: nar.model, 段数: parsed.pieces.length },
    嘴型: mouthNote,
    打分: C.map((c, i) => `${c.model}：${scoreText(reviews[i]?.score ?? 0)} 分「${reviews[i]?.verdict ?? ''}」`),
    分镜: segs.map((s) => `${r2(s.t0)}–${r2(s.t1)}s ${s.k}${['intro', 'run', 'result', 'review', 'wall'].includes(s.k) ? ` ${s.i + 1}` : ''}`),
    配乐: music,
    耗时秒: took,
    抓帧: {
      timesSec: segs.filter((s) => s.k !== 'wall' || s.i === 0).map(grabAt).slice(0, 24),
      看什么: '每个分镜一帧：3D 物件（标题、工具卡、选手卡、奖牌、评分牌、数据柱、领奖台）有没有出来、字有没有出框；竖屏 / 笔记本上有没有画面；镜头有没有框住；字幕有没有压住角色的嘴'
    },
    怎么改: '在 3D合成里：「投屏画面」「笔记本屏幕」是两个图层节点（每页的字是文字节点，素材是素材输入）；选手卡、奖牌、评分牌、数据柱、领奖台、奖杯各是一个节点组（根节点的缩放关键帧就是弹出 / 收起）；摄像机节点的关键帧是每个分镜的机位。要整条重排就改参数再跑一次（会新建一条时间线）',
    ...(notes.length ? { 提醒: notes } : {})
  })
}

/** auto:true 一条龙：先让测评采集器操作豆包电脑版把每个模型剪一遍（使用测评数据），再做眼镜球的测评片 */
async function style2Entry(args0: Raw, deps: GlassesEvalDeps): Promise<AgentToolResult> {
  if (args0.auto !== true) return style2(args0, deps)
  if (args0.dryRun === true) return fail('auto 和 dryRun 不能一起用：dryRun 只看方案，auto 会真的去操作豆包')
  const progress = useAiEvalProgress.getState()
  const n = Array.isArray(args0.contestants) ? (args0.contestants as unknown[]).length : 0
  const owned = !progress.running
  if (owned) progress.begin({ title: '眼镜球 AI 剪辑大测评 · 一条龙', total: n, client: aiClientInfo(str(args0.client))?.label ?? '豆包电脑版' })
  let out: AgentToolResult = fail('没做完')
  try {
    const got = await autoCollect(args0)
    if ('content' in got) {
      out = got
      return out
    }
    if (aiEvalCancelled()) {
      out = fail('用户停止了', { 测评目录: got.evalDir })
      return out
    }
    progress.contestant(n, '测评片')
    progress.setPhase('出测评片：3D 办公室、配音、排版落地')
    out = await style2({ ...args0, auto: false, evalDir: got.evalDir }, deps, got.notes)
    return out
  } finally {
    const r = parse(out)
    if (owned) useAiEvalProgress.getState().finish(str(r.message) || '没做完', r.ok === true)
    else useAiEvalProgress.getState().note(str(r.message) || '没做完')
  }
}

export async function runGlassesEvalTool(name: string, args: Raw, deps: GlassesEvalDeps): Promise<AgentToolResult | null> {
  if (!GLASSES_BALL_S2_TOOL_NAMES.has(name)) return null
  try {
    return await style2Entry(args ?? {}, deps)
  } catch (error) {
    previewLog.error('agent', `${name} 失败`, { message: error instanceof Error ? error.message : String(error) })
    return fail(`${name} 没做成：${error instanceof Error ? error.message : String(error)}`)
  }
}
