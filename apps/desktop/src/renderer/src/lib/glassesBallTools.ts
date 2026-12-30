/**
 * 黑框眼镜球 · 风格1「白色办公室口播」：make_glasses_ball_style1（新建一条时间线一次做完）。
 *
 *   ① 配音：整篇一次 generate_voiceover（自带逐字时间和字幕）；也可以 audioAssetId 用现成的配音 / 带声音的视频（没有转写先转写）；
 *   ② 一整条是一个 3D合成（节点图见 glassesOfficeScene.ts）：白色无缝影棚 + 办公桌、椅子、笔记本、杯子、盆栽 + 黑框眼镜球坐在桌后，
 *      每句一个机位、表情和手势按内容配（hostPerformance.ts 的规则，AI 也能逐句点名），句与句之间停得久就低头敲两下键盘；
 *      WebGL2（three.js）实时渲染，预览、导出都走 3D合成；
 *   ③ 嘴型按口播生成（和 3D合成属性面板「按口播生成嘴型」同一套），字幕样式（白底上用深色字 + 白边），打字的地方配键盘声；
 *   ④ 做完直接打开这个 3D合成（open:false 留在剪辑页）：每个节点都能改（家具颜色、机位关键帧、表情 / 手势时间轴…）。
 */
import { loadModelAsset, previewLog, SCIENCE_DEMOS, type ScienceDemo, type ModelAsset } from '@kb/preview-engine'
import { getTimeline, type AssetTranscript } from '@kb/project-schema'
import { toolEditor as useEditor } from '../store'
import { useSettings } from '../store/settingsStore'
import type { AgentToolResult } from './agentTools'
import { planCharacterMouth } from './characterLipsync'
import { indexWords, locate, norm, type Word } from './transcriptMatch'
import { experimentalOffMessage, isExperimentalOn } from './experimental'
import {
  OFFICE_EMOTIONS,
  OFFICE_GESTURES,
  OFFICE_ITEM_FILE,
  OFFICE_SHOTS,
  buildGlassesOfficeGraph,
  officeTallness,
  type OfficeBeat,
  type OfficeEmotion,
  type OfficeGesture,
  type OfficeItem,
  type OfficeScreen,
  type OfficeShot
} from './glassesOfficeScene'
import { HOST_EMOTIONS, HOST_GESTURES, planCues, type HostCue, type HostEmotion, type HostGesture, type HostSentence } from './hostPerformance'
import { GLASSES_BALL_S1_TOOL, glassesHostName } from './glassesBallSkill'
import { isPreEditSwapping } from './preEdit/preEditFlag'
import { commitGraph, createEmptyScene3d, editGraph, openScene3dForClip, setScene3dLength, showEditPage } from './scene3dActions'
import { setParam } from './scene3dGraph'
import { clamp, fail, json, num, r2, str, type Raw } from './windowBeatKit'
import type { CharacterHostMood } from '../../../shared/characterHost'

export const GLASSES_BALL_TOOL_NAMES: ReadonlySet<string> = new Set([GLASSES_BALL_S1_TOOL])
export type GlassesBallDeps = { runTool: (name: string, rawArgs: string) => Promise<AgentToolResult> }

const obj = (v: unknown): Raw | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : null)
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const HEX = /^#[0-9a-f]{6}$/i
const parse = (res: AgentToolResult): Raw => {
  try {
    return JSON.parse(res.content) as Raw
  } catch {
    return { ok: false, message: res.content.slice(0, 300) }
  }
}
const pick = <T extends string>(v: unknown, list: readonly T[]): T | undefined => (list.includes(str(v) as T) ? (str(v) as T) : undefined)

/** 开场先打字多久（配音从这一秒开始） */
const VOICE_START = 1.3
/** 片长上限（秒）：一整条是一个 3D合成，太长的分几条做 */
const MAX_SEC = 600

/** 切到这条时间线，页签也跟着切过去（不然之后布局一变动，会从页签反推回别的时间线，见 editor7Style18Tools 的 focusTimeline） */
async function focusTimeline(timelineId: string): Promise<void> {
  const st = useEditor.getState()
  if (st.project.activeTimelineId !== timelineId) st.setActiveTimeline(timelineId)
  const tl = useEditor.getState().project.timelines.find((t) => t.id === timelineId)
  if (!tl || isPreEditSwapping()) return
  try {
    const { revealTimeline } = await import('../layout/flexLayout')
    revealTimeline({ id: tl.id, name: tl.name })
  } catch {
    // 没有布局模型（审核脚本里）就只切 store
  }
}

type Step = {
  say: string
  cam?: OfficeShot
  cut?: boolean
  emotion?: OfficeEmotion
  gesture?: OfficeGesture
  /** gesture:"none" = 这句不比划 */
  noGesture?: boolean
  type?: boolean
  /** 这句讲大屏幕上的教程内容：{} = 接着放 screen.media（没有就把这句当一页字）；media = 这句放哪个素材（from 秒起）；title / points = 一页字 */
  show?: StepShow | null
}
type StepShow = { media?: string; from?: number; title?: string; points?: string[]; demo?: ScienceDemo; distance?: number; startPct?: number; endPct?: number }

/** 读一句的 show：true / { media, from, title, points }；false / 没写 = 不上大屏幕（null = 明确说了不上） */
function readShow(v: unknown, where: string, errors: string[]): StepShow | null | undefined {
  if (v === undefined) return undefined
  if (v === false || v === null) return null
  if (v === true) return {}
  const o = obj(v)
  if (!o) {
    if (typeof v === 'string' && v.trim()) return { title: v.trim() }
    errors.push(`${where}：show 要 true 或 { media, from, title, points }`)
    return undefined
  }
  const points = arr(o.points)
    .map((p) => str(p))
    .filter(Boolean)
    .slice(0, 6)
  const from = num(o.from)
  const demo = SCIENCE_DEMOS.find(m => m.id === o.demo)?.id
  if (o.demo && !demo) errors.push(where + '：未知的科普演示，可用 ' + SCIENCE_DEMOS.map(m => m.id).join('、'))
  if (demo && (o.media || o.assetId || points.length > 2)) errors.push(where + '：演示不同时放素材，仅支持左右两个标注')
  const pct = (value: unknown, fallback: number): number => Math.max(0, Math.min(100, num(value) ?? fallback))
  return {
    ...(demo ? { demo, distance: Math.max(1, Math.min(999, Math.round(num(o.distance) ?? 10))), startPct: pct(o.startPct, 0), endPct: pct(o.endPct, 100) } : {}),
    ...(str(o.media ?? o.assetId) ? { media: str(o.media ?? o.assetId) } : {}),
    ...(from !== undefined && from >= 0 ? { from } : {}),
    ...(str(o.title) ? { title: str(o.title).slice(0, 40) } : {}),
    ...(points.length ? { points: points.map((p) => p.slice(0, 40)) } : {})
  }
}

const SENTENCE_END = /([。！？!?；;…\n]+)/

/** 文案按句号、问号、叹号、分号、换行断句（逗号不断：一句说完才换镜头） */
function splitScript(text: string): string[] {
  const parts = text.split(SENTENCE_END)
  const out: string[] = []
  for (let i = 0; i < parts.length; i += 2) {
    const s = ((parts[i] ?? '') + (parts[i + 1] ?? '')).replace(/\n+/g, '').trim()
    if (norm(s)) out.push(s)
  }
  return out
}

function readSteps(args: Raw, errors: string[], warns: string[]): Step[] {
  const plan = obj(args.plan)
  const list = Array.isArray(args.steps) ? args.steps : plan ? arr(plan.steps) : Array.isArray(args.plan) ? (args.plan as unknown[]) : []
  if (list.length) {
    return list.flatMap((x, i) => {
      const o = obj(x)
      const where = `第 ${i + 1} 句`
      if (!o) {
        errors.push(`${where}不是对象（要 { say, cam, emotion, gesture, type }）`)
        return []
      }
      const say = str(o.say ?? o.text)
      if (!say) errors.push(`${where}：say 是空的`)
      const cam = pick(o.cam ?? o.shot, OFFICE_SHOTS.map((s) => s.id))
      if (str(o.cam ?? o.shot) && !cam) errors.push(`${where}：cam「${str(o.cam ?? o.shot)}」不认识（有：${OFFICE_SHOTS.map((s) => s.id).join(' / ')}）`)
      const emotion = pick(o.emotion ?? o.face, OFFICE_EMOTIONS)
      if (str(o.emotion ?? o.face) && !emotion) warns.push(`${where}：emotion「${str(o.emotion ?? o.face)}」不认识，按内容自动配（有：${OFFICE_EMOTIONS.join(' / ')}）`)
      const gesture = pick(o.gesture, OFFICE_GESTURES)
      if (str(o.gesture) && !gesture && str(o.gesture) !== 'none') warns.push(`${where}：gesture「${str(o.gesture)}」不认识，按内容自动配（有：${OFFICE_GESTURES.join(' / ')} / none）`)
      const step: Step = {
        say,
        cam,
        cut: typeof o.cut === 'boolean' ? o.cut : undefined,
        emotion,
        gesture,
        noGesture: str(o.gesture) === 'none',
        type: typeof o.type === 'boolean' ? o.type : undefined,
        show: readShow(o.show, where, errors)
      }
      return [step]
    })
  }
  const text = str(args.text)
  return splitScript(text).map((say) => ({ say }))
}

/** 这句话里讲电脑上的事（打开、输入、搜索、代码、表格…）：边打字边说 */
const TYPING_RE = /(电脑|屏幕|键盘|打开|输入|搜索|搜一下|代码|程序|网页|网站|表格|文档|文件|软件|App|app|后台|数据|邮件|点一下|复制|粘贴|登录|注册)/

/** 自动机位：第一句中景，最后一句中景（挥手），中间轮着来，不连着两句同一个机位 */
const SHOT_CYCLE: OfficeShot[] = ['close', 'laptop', 'medium', 'side', 'close', 'low', 'medium', 'wide', 'close', 'top']

/** 这句话在讲教程（看屏幕、演示、第几步、点哪里…）：开了大屏幕又没逐句点名 show 时，按这个自动上大屏幕 */
const SHOW_RE = /(大屏幕|屏幕上|投屏|演示|教程|步骤|第[一二三四五六七八九十0-9]+步|跟着(我)?(做|操作)|如图|点击|点开|界面|菜单|面板|选项|设置里|快捷键|step\s*\d|let me show|on (the )?screen|tutorial)/i

/** 每句要不要上大屏幕：逐句写了 show 的按写的；都没写、开了大屏幕的按 SHOW_RE 认 */
function showFlags(steps: Step[], screenOn: boolean): boolean[] {
  if (!screenOn) return steps.map(() => false)
  const explicit = steps.some((s) => s.show !== undefined)
  return steps.map((s) => (explicit ? Boolean(s.show) : SHOW_RE.test(s.say)))
}

function autoShots(steps: Step[], sentences: Array<{ t0: number; t1: number }>, shows: boolean[] = []): Array<{ cam: OfficeShot; cut: boolean; type: boolean }> {
  let k = 0
  let typed = -9
  let last: OfficeShot | null = null
  return steps.map((s, i) => {
    const long = (sentences[i]?.t1 ?? 0) - (sentences[i]?.t0 ?? 0)
    // 讲教程的句子：镜头运镜（滑）到大屏幕，AI 点名了「同框」就用同框
    if (shows[i]) {
      const cam: OfficeShot = s.cam === 'presenter' ? 'presenter' : 'display'
      last = cam
      return { cam, cut: false, type: s.type ?? false }
    }
    const type = s.type ?? (i > 0 && i < steps.length - 1 && i - typed >= 3 && TYPING_RE.test(s.say))
    if (type) typed = i
    let cam: OfficeShot = s.cam ?? (i === 0 || i === steps.length - 1 ? 'medium' : type ? (i % 2 ? 'screen' : 'side') : (SHOT_CYCLE[k++ % SHOT_CYCLE.length] as OfficeShot))
    // 很短的句子（不到 1.6 秒）不单独换镜头（接着用上一个）
    if (!s.cam && last && last !== 'display' && last !== 'presenter' && long < 1.6 && i !== steps.length - 1) cam = last
    if (!s.cam && cam === last && i !== 0) cam = (SHOT_CYCLE[k++ % SHOT_CYCLE.length] as OfficeShot)
    // 「全景」只给长句子（太短看不清角色）
    if (!s.cam && cam === 'wide' && long < 2.4) cam = 'medium'
    // 相邻机位（中景 ↔ 特写 ↔ 仰拍）偶尔滑过去，别的硬切
    const near = last !== null && ['medium', 'close', 'low'].includes(cam) && ['medium', 'close', 'low'].includes(last)
    const cut = s.cut ?? !(near && i % 3 === 2)
    last = cam
    return { cam, cut, type }
  })
}

/**
 * 大屏幕上每段放什么（秒 = 3D合成里的时间）：讲教程的句子一段；一连几句放同一个素材的连成一段（素材接着往下放），
 * 每段从镜头开始运镜（开口前 0.5 秒）亮到这句说完再多 1 秒（镜头滑回去的路上还看得到），不压到下一段。
 * 素材段的片段放进 3D合成内部时间线的一条新画面轨，静音（声音只要口播）
 */
function placeScreenShows(
  childId: string,
  beats: OfficeBeat[],
  steps: Step[],
  fps: number,
  D: number,
  opts: { media: string; from: number; title: string; sub: string },
  notes: string[]
): OfficeScreen {
  type Plan = StepShow & { a: number; b: number; kind: 'media' | 'slide' }
  const plans: Plan[] = []
  beats.forEach((beat, i) => {
    if (!beat.show) return
    const s = steps[i]?.show ?? {}
    const media = s.media ?? (s.demo || s.title || s.points ? '' : opts.media)
    const a = Math.max(0, beat.t0 - 0.5)
    const prev = plans[plans.length - 1]
    if (media) {
      // 同一个素材、没另给起点、和上一段挨着：连成一段
      if (prev && prev.kind === 'media' && prev.media === media && s.from === undefined && a - prev.b < 1.6) {
        prev.b = beat.t1
        return
      }
      plans.push({ a, b: beat.t1, kind: 'media', media, ...(s.from !== undefined ? { from: s.from } : {}) })
    } else {
      const title = s.title ?? (s.points ? undefined : beat.text.replace(/[。！？!?；;…]+$/, '').slice(0, 30))
      plans.push({ ...s, a, b: beat.t1, kind: 'slide', ...(title ? { title } : {}) })
    }
  })
  plans.forEach((p, i) => {
    const next = plans[i + 1]
    p.b = Math.min(p.b + 1, D - 0.05, next ? next.a : Infinity)
  })
  // 素材片段
  const mediaPlans = plans.filter((p) => p.kind === 'media')
  let trackId: string | null = null
  if (mediaPlans.length) {
    trackId = useEditor.getState().addTrack('video', childId)
    const cursor = new Map<string, number>()
    const FADE = 0.35
    let lastEnd = 0
    mediaPlans.forEach((p, i) => {
      const asset = useEditor.getState().project.assets.find((x) => x.id === p.media)
      if (!asset || !trackId) return
      const next = mediaPlans[i + 1]
      const start = Math.max(lastEnd, p.a - FADE)
      const end = Math.min(D, p.b + FADE, next ? next.a - FADE : Infinity)
      if (end - start < 0.2) return
      let from = p.from ?? cursor.get(asset.id) ?? (asset.id === opts.media ? opts.from : 0)
      const len = asset.durationFrames / fps
      if (asset.kind === 'video' && from >= len - 0.5) {
        notes.push(`大屏幕素材「${asset.name}」放到头了（${r2(len)} 秒），从头再放`)
        from = 0
      }
      // 素材在 p.a 那一刻正好是 from（片段比亮起早 FADE 秒开始）
      const inSec = asset.kind === 'video' ? Math.max(0, from - (p.a - start)) : 0
      const startFrame = Math.round(start * fps)
      const frames = Math.max(1, Math.round((end - start) * fps))
      const before = new Set((getTimeline(useEditor.getState().project, childId).clips ?? []).map((c) => c.id))
      useEditor.getState().addAssetToTrack(asset.id, trackId, startFrame, childId, { durationFrames: frames, inFrame: Math.round(inSec * fps) })
      const clip = getTimeline(useEditor.getState().project, childId).clips.find((c) => !before.has(c.id))
      if (!clip) {
        notes.push(`大屏幕素材「${asset.name}」没放进 3D合成：${useEditor.getState().status || '没放进去'}`)
        return
      }
      // 图片：落轨时至少 5 秒，按这段的长度改回来；视频只要画面不要声音
      useEditor.getState().patchClip(clip.id, { hasAudio: false, volume: 0, ...(asset.kind === 'image' ? { outFrame: clip.inFrame + frames } : {}) }, childId)
      if (asset.kind === 'video' && inSec + (end - start) > len + 0.05) notes.push(`大屏幕素材「${asset.name}」不够长：第 ${r2(p.a)} 秒那段放到 ${r2(start + len - inSec)} 秒就没了`)
      cursor.set(asset.id, from + (p.b - p.a))
      lastEnd = (clip.startFrame + (clip.outFrame - clip.inFrame)) / fps
    })
  }
  return {
    shows: plans.map((p) => ({ t0: r2(p.a), t1: r2(p.b), kind: p.kind, ...(p.title ? { title: p.title } : {}), ...(p.points ? { points: p.points } : {}),
      ...(p.demo ? { demo: p.demo, distance: p.distance, startPct: p.startPct, endPct: p.endPct } : {}) })),
    trackId,
    idleTitle: opts.title,
    idleSub: opts.sub
  }
}

async function style1(args: Raw, deps: GlassesBallDeps): Promise<AgentToolResult> {
  if (!isExperimentalOn('scene3d')) {
    if (args.enable3d === true) {
      useSettings.getState().setExperimental('scene3d', true)
    } else {
      return fail(`${experimentalOffMessage('scene3d')}（这个风格整条都在 3D合成里做）。用户同意的话，同样的参数加 enable3d:true 再调一次，会帮他打开 3D合成`)
    }
  }
  const errors: string[] = []
  const warns: string[] = []
  const steps = readSteps(args, errors, warns)
  const audioAssetId = str(args.audioAssetId)
  if (!steps.length && !audioAssetId) return fail('给 text（整篇口播稿）或 steps:[{ say, cam, emotion, gesture, type }]，或者 audioAssetId（现成的配音 / 带声音的视频）')
  if (errors.length) return fail(`有 ${errors.length} 处问题，工程没动`, { 问题: errors.slice(0, 20), ...(warns.length ? { 提醒: warns } : {}) })
  const notes: string[] = [...warns]
  const mood: CharacterHostMood = pick(args.mood, ['cheerful', 'calm', 'serious', 'excited'] as const) ?? 'cheerful'
  const gestures = pick(args.gestures, ['auto', 'few', 'none'] as const) ?? 'auto'
  const speed = clamp(num(args.speed) ?? 1, 0.6, 2)
  const subs = args.subtitles !== false
  const host = glassesHostName(args.hostName)
  const title = (str(args.title) || steps[0]?.say.replace(/[，。！？,.!?\s]+/g, ' ').trim().slice(0, 16) || `${host}办公室口播`).slice(0, 24)
  const script = steps.map((s) => s.say).join('')
  const palette = {
    desk: HEX.test(str(args.deskColor)) ? str(args.deskColor) : undefined,
    frame: HEX.test(str(args.frameColor)) ? str(args.frameColor) : undefined,
    chair: HEX.test(str(args.chairColor)) ? str(args.chairColor) : undefined,
    laptop: HEX.test(str(args.laptopColor)) ? str(args.laptopColor) : undefined,
    ball: HEX.test(str(args.ballColor)) ? str(args.ballColor) : undefined,
    background: HEX.test(str(args.background)) ? str(args.background) : undefined
  }
  const chars = norm(script).length
  // 教程扩展：桌子左边的投屏大屏幕（screen:true / { title, sub, media, from }，或者哪句写了 show）
  const screenArg = args.screen === true ? {} : obj(args.screen)
  const screenOn = Boolean(screenArg) || steps.some((s) => s.show)
  const screenMedia = str(screenArg?.media ?? screenArg?.assetId)
  const screenFrom = Math.max(0, num(screenArg?.from) ?? 0)
  const mediaIds = [...new Set([screenMedia, ...steps.map((s) => s.show?.media ?? '')].filter(Boolean))]
  for (const id of mediaIds) {
    const a = useEditor.getState().project.assets.find((x) => x.id === id)
    if (!a) errors.push(`大屏幕要放的素材 ${id} 不在素材库里（先 import_media，用返回的 assetId）`)
    else if (a.kind !== 'video' && a.kind !== 'image') errors.push(`大屏幕要放的素材「${a.name}」是 ${a.kind}，只能放视频或图片`)
  }
  if (errors.length) return fail(`有 ${errors.length} 处问题，工程没动`, { 问题: errors.slice(0, 20) })
  if (args.dryRun === true) {
    const est = r2(chars / (4.4 * speed) + steps.length * 0.35)
    const fake = steps.map((s, i) => ({ t0: i * 3, t1: i * 3 + Math.max(1.2, norm(s.say).length / 4.4) }))
    const flags = showFlags(steps, screenOn)
    const shots = autoShots(steps, fake, flags)
    const showWhat = (s: Step): string => {
      if (s.show?.demo) return '·科普演示 ' + s.show.demo + '「' + (s.show.title ?? s.say) + '」'
      const media = s.show?.media ?? (s.show?.title || s.show?.points ? '' : screenMedia)
      return media ? `·大屏幕放素材` : `·大屏幕一页字「${(s.show?.title ?? s.say).slice(0, 16)}」`
    }
    return json({
      ok: true,
      dryRun: true,
      message: '只是方案，工程没动',
      画幅: (() => {
        const { width: w, height: h } = useEditor.getState().project
        return `${w}×${h}${officeTallness(w, h) > 0 ? '（比 16:9 竖，机位焦距按这个比例收）' : ''}`
      })(),
      场景:
        '白色无缝影棚 · 办公桌、办公椅、笔记本电脑' +
        (args.props === false ? '' : '、咖啡杯、小盆栽') +
        (screenOn ? ' · 桌子左边一块投屏大屏幕' : '') +
        ` · 黑框眼镜球「${host}」坐在桌后`,
      主播: `${host}（稿子里自我介绍用这个名字；要改传 hostName）`,
      句: steps.map(
        (s, i) =>
          `${i + 1}. [${shots[i]?.cam}${shots[i]?.cut ? '' : '·滑过去'}${shots[i]?.type ? '·边打字边说' : ''}${flags[i] ? showWhat(s) : ''}${s.emotion ? `·${s.emotion}` : ''}${s.gesture ? `·${s.gesture}` : ''}] ${s.say.slice(0, 40)}`
      ),
      ...(screenOn ? { 大屏幕: `${flags.filter(Boolean).length} 句上大屏幕${steps.some((s) => s.show !== undefined) ? '（按 steps 的 show）' : '（按内容认的：看屏幕、演示、第几步、点击…）'}` } : {}),
      配音: audioAssetId ? `用现成的声音 ${audioAssetId}` : `${chars} 字，语速 ${speed}，估计 ${est} 秒`,
      ...(notes.length ? { 提醒: notes } : {})
    })
  }

  // ① 新建时间线 + 配音
  const project0 = useEditor.getState().project
  const fps = Math.max(1, project0.fps)
  const created = useEditor.getState().createTimeline(title)
  await focusTimeline(created.id)
  let voiceClipId = ''
  let assetId = audioAssetId
  let ttsModel: unknown
  if (!assetId) {
    const ttsArgs = (withStyle: boolean): string =>
      JSON.stringify({
        text: steps.map((s) => s.say).join('[停顿]'),
        ...(withStyle && speed !== 1 ? { speed } : {}),
        trackId: 'auto',
        startFrame: Math.round(VOICE_START * fps),
        subtitles: subs,
        align: true,
        ...(str(args.voice ?? args.voiceId) ? { voice: str(args.voice ?? args.voiceId) } : {}),
        ...(str(args.engine) ? { engine: str(args.engine) } : {}),
        ...(str(args.model) ? { model: str(args.model) } : {}),
        ...(withStyle && str(args.instruct) ? { instruct: str(args.instruct) } : {})
      })
    let vo = parse(await deps.runTool('generate_voiceover', ttsArgs(true)))
    if (vo.ok === false && /style condition|不支持.*(语速|风格)/i.test(str(vo.message)) && (speed !== 1 || str(args.instruct))) {
      vo = parse(await deps.runTool('generate_voiceover', ttsArgs(false)))
      if (vo.ok !== false) notes.push('这个配音模型不收语速 / 语气指令，按原速合成的')
    }
    if (vo.ok === false) return fail(`配音没做成：${str(vo.message)}`, { 配音的返回: vo, 时间线: created.id })
    voiceClipId = str(vo.clipId)
    assetId = str(vo.assetId)
    ttsModel = vo.用的模型
  } else {
    const placed = parse(await deps.runTool('place_asset', JSON.stringify({ assetId, mode: 'at', startSec: VOICE_START })))
    if (placed.ok === false) return fail(`现成的声音没放上时间线：${str(placed.message)}`, { 时间线: created.id })
    voiceClipId = str(placed.clipId)
  }
  await focusTimeline(created.id)
  const tl0 = getTimeline(useEditor.getState().project, created.id)
  const vc = tl0.clips.find((c) => c.id === voiceClipId) ?? tl0.clips.find((c) => c.assetId === assetId)
  const asset = useEditor.getState().project.assets.find((a) => a.id === assetId)
  if (!vc || !asset) return fail('声音生成了但没落上这条时间线（找不到那段片段）', { 时间线: created.id })
  if (asset.kind === 'video') {
    // 现成的视频只要它的声音：画面关掉（3D合成盖在上面，画面本来也看不见）
    useEditor.getState().patchClip(vc.id, { hasVideo: false })
  }
  let transcript: AssetTranscript | undefined = asset.transcript?.words?.length ? asset.transcript : undefined
  if (!transcript && asset.path) {
    useEditor.getState().setStatus('眼镜球办公室：转写声音（要逐字时间对口型、断句）…')
    const tr = await window.desktop.transcribeAsset({ assetId: asset.id, filePath: asset.path, force: false })
    if (tr.ok && tr.transcript?.words?.length) {
      useEditor.getState().patchAssetTranscript(asset.id, tr.transcript)
      transcript = tr.transcript
    }
  }
  const clipStart = vc.startFrame / fps - vc.inFrame / fps
  const voiceEnd = (vc.startFrame + (vc.outFrame - vc.inFrame)) / fps
  const words: Word[] = (transcript?.words ?? [])
    .map((w) => ({ word: String(w.word ?? ''), startMs: (clipStart * 1000) + (Number(w.startMs) || 0), endMs: (clipStart * 1000) + (Number(w.endMs) || 0) }))
    .filter((w) => w.endMs / 1000 > vc.startFrame / fps - 0.05 && w.startMs / 1000 < voiceEnd + 0.05)
  if (voiceEnd - VOICE_START > MAX_SEC) return fail(`声音有 ${Math.round(voiceEnd - VOICE_START)} 秒，一条最长 ${MAX_SEC / 60} 分钟：分几段做`, { 时间线: created.id })
  // 没给文案（用现成的声音）：按转写断句
  let say = steps
  if (!say.length) {
    const text = words.map((w) => w.word).join(/[a-z]/i.test(words.map((w) => w.word).join('')) ? ' ' : '')
    say = splitScript(text.replace(/([.!?])\s/g, '$1\n')).map((s) => ({ say: s }))
    if (!say.length) say = [{ say: text || '（没有转写）' }]
  }

  // ② 每句念的时间：在逐字时间里找这句的开头；找不到按字数比例估
  const ix = indexWords(words)
  const lens = say.map((s) => norm(s.say).length)
  const allLen = lens.reduce((a, b) => a + b, 0) || 1
  const spans: Array<{ t0: number; t1: number }> = []
  let cursor = 0
  let matched = 0
  let acc = 0
  const first = words[0] ? words[0].startMs / 1000 : VOICE_START
  const lastEnd = words.length ? (words[words.length - 1] as Word).endMs / 1000 : voiceEnd
  say.forEach((s, i) => {
    const key = norm(s.say)
    const at = words.length ? locate(ix, key, cursor) : -1
    const guess0 = first + ((lastEnd - first) * acc) / allLen
    const guess1 = first + ((lastEnd - first) * (acc + (lens[i] ?? 0))) / allLen
    if (at >= 0) {
      matched += 1
      const endPos = Math.min(ix.owner.length - 1, at + Math.max(0, key.length - 1))
      const w0 = ix.words[ix.owner[at] ?? 0] as Word
      const w1 = ix.words[ix.owner[endPos] ?? 0] as Word
      spans.push({ t0: w0.startMs / 1000, t1: Math.max(w0.startMs / 1000 + 0.4, w1.endMs / 1000) })
      cursor = at + Math.max(1, Math.floor(key.length * 0.8))
    } else spans.push({ t0: guess0, t1: guess1 })
    acc += lens[i] ?? 0
  })
  // 保证先后（找错位置的按前一句往后挪）
  for (let i = 1; i < spans.length; i += 1) {
    const a = spans[i - 1] as { t0: number; t1: number }
    const b = spans[i] as { t0: number; t1: number }
    if (b.t0 < a.t1 - 0.05) {
      b.t0 = a.t1 + 0.05
      b.t1 = Math.max(b.t1, b.t0 + 0.6)
    }
  }
  if (words.length && matched < say.length) notes.push(`${say.length - matched} 句没在逐字时间里对上，按字数比例估的时间`)
  if (!words.length) notes.push('声音没有逐字时间（转写没成功）：按字数估的每句时间，嘴型按音量开合')

  // ③ 表情、手势：按内容配（和角色主播同一套规则），AI 逐句点名的优先
  const D = r2(Math.max(voiceEnd + 2.2, VOICE_START + 4))
  const sentences: HostSentence[] = say.map((s, i) => ({ start: spans[i]?.t0 ?? 0, end: spans[i]?.t1 ?? 0, text: s.say }))
  const explicit = arr(args.cues)
    .map((c) => obj(c) ?? {})
    .map((c) => ({ sec: (num(c.sec) ?? NaN) + VOICE_START, emotion: pick(c.emotion, HOST_EMOTIONS) as HostEmotion | undefined, gesture: pick(c.gesture, HOST_GESTURES) as HostGesture | undefined, holdSec: num(c.holdSec) }))
    .filter((c) => Number.isFinite(c.sec) && (c.emotion || c.gesture))
  const cues: HostCue[] = planCues(sentences, D, { mood, gestures, explicit })
  const shows = showFlags(say, screenOn)
  const shots = autoShots(say, spans, shows)
  const beats: OfficeBeat[] = say.map((s, i) => {
    const span = spans[i] as { t0: number; t1: number }
    const inside = (c: HostCue): boolean => c.start >= span.t0 - 0.4 && c.start < span.t1
    const autoEmotion = cues.find((c) => c.emotion && inside(c))?.emotion ?? null
    const autoGestures = cues.filter((c) => c.gesture && inside(c))
    // 讲大屏幕的句子：没点名手势就指向大屏幕（场景里配），点名了 point 也指向大屏幕那边
    // （大屏幕在角色右手边 = 画面左边，left 那只手）
    const pointSec = Math.min(2.4, Math.max(1.2, (span.t1 - span.t0) * 0.6))
    const gestureList: OfficeBeat['gestures'] = s.gesture
      ? [{ at: span.t0 + 0.1, sec: Math.min(2.4, Math.max(1.1, span.t1 - span.t0)), gesture: s.gesture, side: shows[i] && s.gesture === 'point' ? 'left' : i % 2 ? 'left' : 'right' }]
      : s.noGesture
        ? []
        : shows[i]
          ? s.type
            ? []
            : [{ at: span.t0 + 0.1, sec: pointSec, gesture: 'point', side: 'left' }]
          : autoGestures.map((c) => ({ at: c.start, sec: c.end - c.start, gesture: c.gesture as OfficeGesture, side: c.side ?? 'right' }))
    return {
      t0: span.t0,
      t1: span.t1,
      text: s.say,
      cam: shots[i]?.cam ?? 'medium',
      cut: shots[i]?.cut ?? true,
      emotion: s.emotion ?? (autoEmotion as OfficeEmotion | null),
      gestures: gestureList,
      type: shots[i]?.type ?? false,
      show: shows[i] ?? false
    }
  })

  // ④ 3D合成：一整条一个
  const project = useEditor.getState().project
  const assets = {} as Record<OfficeItem, ModelAsset>
  for (const [item, file] of Object.entries(OFFICE_ITEM_FILE) as Array<[OfficeItem, string]>) {
    const a = await loadModelAsset(file)
    if (a) assets[item] = a
  }
  await focusTimeline(created.id)
  const made = createEmptyScene3d(0)
  if (!made.ok || !made.timelineId || !made.clipId) return fail(`3D合成没建出来：${made.message}`, { 时间线: created.id })
  setScene3dLength(made.timelineId, Math.round(D * fps))
  // 教程扩展：大屏幕上每段放什么；素材片段放进 3D合成内部时间线的一条画面轨（静音）
  const screen = screenOn
    ? placeScreenShows(made.timelineId, beats, say, fps, D, { media: screenMedia, from: screenFrom, title: str(screenArg?.title) || title, sub: str(screenArg?.sub) }, notes)
    : null
  const built = buildGlassesOfficeGraph({
    fps,
    width: project.width,
    height: project.height,
    duration: D,
    beats,
    assets,
    props: args.props !== false,
    palette,
    intro: args.intro === false ? 0 : VOICE_START,
    outroWave: args.wave !== false,
    screen
  })
  notes.push(...built.notes)
  commitGraph(made.timelineId, built.graph, '眼镜球白色办公室：整条的节点图')
  showEditPage()
  await focusTimeline(created.id)

  // ⑤ 嘴型：按这条时间线上同一时段的口播（有逐字时间一个字一张一合）
  let mouthNote = '没生成'
  const mouth = await planCharacterMouth(useEditor.getState().project, made.timelineId, made.clipId, Math.round(D * fps))
  if (mouth.ok) {
    const plan = mouth.plan
    editGraph(made.timelineId, '按口播生成嘴型', (g) => {
      let next = setParam(g, built.characterId, 'mouthOpen', { keys: plan.open })
      next = setParam(next, built.characterId, 'mouthWidth', plan.width.length ? { keys: plan.width } : undefined)
      return setParam(next, built.characterId, 'talk', 0)
    })
    mouthNote = plan.mode === 'transcript' ? `按逐字时间一个字一张一合（${plan.syllables} 个字）` : '按音量开合（没有逐字时间）'
  } else {
    notes.push(`嘴型没生成：${mouth.message}`)
    editGraph(made.timelineId, '说话时嘴一张一合', (g) => setParam(g, built.characterId, 'talk', 80))
    mouthNote = '没对上口播，改成自动一张一合'
  }

  // ⑥ 字幕样式、打字声、配乐
  const portrait = project.height > project.width * 1.08
  let subNote = subs ? '有字幕' : '不要字幕'
  if (subs && audioAssetId && words.length) {
    // 现成的声音没有随配音落字幕：按转写落
    await focusTimeline(created.id)
    const r = parse(await deps.runTool('add_subtitles_from_transcript', JSON.stringify({ clipId: vc.id, onlyClip: true })))
    if (r.ok === false) notes.push(`字幕没落上：${str(r.message)}`)
  }
  if (subs) {
    const r = parse(
      await deps.runTool(
        'style_subtitles',
        // 白底上、深色桌腿挡板上都要清楚：白字 + 深色圆角底
        JSON.stringify({ params: { style: 'pill', font: 'sans', color: '#ffffff', bgColor: '#1d2027', bgOpacity: 0.86, weight: 700, y: portrait ? 0.84 : 0.9, anim: 'pop', scale: portrait ? 1.1 : 1.05 } })
      )
    )
    subNote = r.ok === false ? `有字幕，样式没改成：${str(r.message)}` : '白字 + 深色圆角底（白底、深色家具上都清楚），弹出'
  }
  let sfxN = 0
  if (args.sfx !== false) {
    // 打字的地方配键盘声（每段最多两下，一段至少 0.8 秒才配）
    const track = String(built.graph.nodes.find((n) => n.id === built.characterId)?.params?.gestureTrack ?? '')
    const typing = track
      .split('|')
      .map((p) => /^\s*([\d.]+)\s+type/.exec(p)?.[1])
      .filter((x): x is string => Boolean(x))
      .map(Number)
    for (const at of typing.slice(0, 12)) {
      const r = parse(await deps.runTool('add_sfx', JSON.stringify({ sfxId: 'keyboard', startSec: r2(at + 0.15), volume: 0.35 })))
      if (r.ok !== false) sfxN += 1
    }
  }
  let musicNote = '不配乐'
  if (str(args.music) && args.music !== false) {
    const r = parse(
      await deps.runTool(
        'add_music_bed',
        JSON.stringify({ style: str(args.music), method: 'template', startSec: 0, durationSec: D, title: `${title.slice(0, 12)}-配乐`, volume: clamp(num(args.musicVolume) ?? 0.1, 0.02, 0.6) })
      )
    )
    musicNote = r.ok === false ? `配乐没做成：${str(r.message)}` : `${str(args.music)}（钢琴卷帘模板）`
  }

  // ⑦ 直接进 3D合成（open:false 留在剪辑页）
  const open = args.open !== false
  if (open) {
    const opened = openScene3dForClip(made.clipId)
    if (!opened.ok) notes.push(`3D合成没打开：${opened.message}（双击时间线上的 3D合成片段进去）`)
  }
  const grab = beats.map((b) => r2((b.t0 + b.t1) / 2))
  return json({
    ok: true,
    message: `做好了：${beats.length} 句，${r2(D)} 秒，一整条是一个 3D合成（WebGL2 实时渲染）${open ? '，已经打开 3D合成' : ''}`,
    timelineId: created.id,
    主播: host,
    '3D合成': { clipId: made.clipId, timelineId: made.timelineId, 节点: built.graph.nodes.length, 角色节点: built.characterId, 摄像机节点: built.cameraId, 影棚节点: built.studioId },
    配音: audioAssetId ? { 用的声音: audioAssetId, 对上: `${matched}/${beats.length}` } : { 用的模型: ttsModel, 语速: speed, 对上: `${matched}/${beats.length}` },
    嘴型: mouthNote,
    字幕: subNote,
    音效: `${sfxN} 处键盘声`,
    配乐: musicNote,
    机位: built.shots.map((s) => `${s.at}s ${s.cam}${s.cut ? '' : '（滑过去）'}`),
    ...(screen
      ? {
        大屏幕: {
          画面节点: built.displayImageId,
          段: screen.shows.map((x) => `${x.t0}–${x.t1}s ${x.demo ? `科普演示 ${x.demo}「${x.title ?? ''}」` : x.kind === 'media' ? '放素材' : `一页字「${(x.title ?? x.points?.[0] ?? '').slice(0, 16)}」`}`),
          ...(screen.shows.length ? {} : { 提醒: '没有哪句上大屏幕：steps 里给讲教程的句子写 show:true（或 { media, from, title, points }）' }),
          素材轨: screen.trackId ? '3D合成内部时间线上新开的一条画面轨（静音），右键 3D合成片段 →「打开内部时间线」细剪'
            : screen.shows.some((x) => x.demo) ? '在 3D 合成中编辑「科普演示」节点和进度关键帧' : '没有素材，只有文字页'
        }
      }
      : {}),
    句: beats.map((b, i) => `${i + 1}. ${r2(b.t0)}–${r2(b.t1)}s [${b.cam}${b.type ? '·打字' : ''}${b.emotion ? `·${b.emotion}` : ''}${b.gestures.length ? `·${b.gestures.map((g) => g.gesture).join('+')}` : ''}] ${b.text.slice(0, 24)}`),
    抓帧: {
      timesSec: grab,
      看什么:
        '角色有没有被笔记本 / 盆栽挡住脸、嘴是不是跟着说话、地上的投影在不在、机位换得顺不顺、字幕有没有压住角色的嘴' +
        (screen ? '；讲教程的句子镜头有没有到大屏幕、屏幕上的内容对不对、正不正' : '')
    },
    怎么改:
      '在 3D合成里：家具在各自的节点组里（双击进组改桌面、桌腿、椅子、电脑外壳的颜色）；白色影棚节点改底色、投影浓淡和柔和、主光方向；' +
      '黑框眼镜球节点改表情关键帧、「手势时间轴」（秒 手势）、朝向；摄像机节点的关键帧就是每句的机位。' +
      (screen ? '大屏幕上的画面是「大屏幕画面」图层节点（每页字是一个文字节点，素材是「大屏幕 · 教程素材」）。' : '') +
      '要整条重排（换文案、换机位、换上大屏幕的句子）就改 steps 再跑一次（会新建一条时间线）',
    ...(notes.length ? { 提醒: notes } : {})
  })
}

export async function runGlassesBallTool(name: string, args: Raw, deps: GlassesBallDeps): Promise<AgentToolResult | null> {
  if (!GLASSES_BALL_TOOL_NAMES.has(name)) return null
  try {
    return await style1(args ?? {}, deps)
  } catch (error) {
    previewLog.error('agent', `${name} 失败`, { message: error instanceof Error ? error.message : String(error) })
    return fail(`${name} 没做成：${error instanceof Error ? error.message : String(error)}`)
  }
}
