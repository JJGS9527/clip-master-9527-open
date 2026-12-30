/**
 * 「细节展示口播」对话工具 make_detail_show：边讲边演示的口播（美妆 / 穿搭 / 美食 / 探店 / 测评 / 农业…），
 * 说到细节词就把对应素材用遮罩小窗叠到画面上（躲开人脸），连着说的几个词是一组，一组一种编排。
 *
 * 画面是预览引擎的 fx-split-detail-show（packages/preview-engine/src/splitDetailShow.ts，编排和几何在 detailShowLayout.ts，
 * 题材模板在 detailShowLooks.ts）。这里做的事：
 * ① 找口播（主画面）和范围 → ② 每个细节：对原话找时间（词级时间戳，比说到那个词早 0.12 秒出来）、在素材库里配素材
 * （素材名 / 画面理解结论 / 镜头切分的说明，带近义词）、猜部位 → ③ 分组（间隔超过 gapSec 另起一组）、
 * 每组量人脸（几次采样取并集，小窗只放在禁区外）、挑编排（模板优先、相邻两组换一类、地方不够的不挑）→
 * ④ 素材片段摆在口播和效果条之间的轨上（同时出现的各占一条轨，视频原声静音）→ ⑤ 一次写进时间线（一步撤销）。
 *
 * 展示类（没有口播、只有音乐）的穿搭：items 给 atSec，或者只给素材让工具按 everySec 依次排。
 */
import {
  clipDurationFrames,
  clipEndFrame,
  clipStreamsForAsset,
  createId,
  getTimeline,
  mapTimeline,
  syncTimelineTracks,
  type Asset,
  type Clip,
  type Project,
  type Timeline,
  type Track
} from '@kb/project-schema'
import {
  DETAIL_SHOW_BG_OPTIONS,
  DETAIL_SHOW_BORDER_OPTIONS,
  DETAIL_SHOW_ID,
  DS_DETAIL_ARRS,
  DS_FAMILIES,
  DS_OUTFIT_ARRS,
  DS_ROLES,
  DS_ROLE_NAMES,
  DS_SHAPES,
  DS_TEMPLATES,
  MOTION_TALK_THEMES,
  MT_LOOKS,
  compactEffectParams,
  decodeDetailShowPlan,
  dsArr,
  dsArrCode,
  dsCoverBox,
  dsExitEnd,
  dsGroupGeom,
  dsPickArrangements,
  dsTemplate,
  effectAssetById,
  encodeDetailShowPlan,
  previewLog,
  type DsArr,
  type DsBoard,
  type DsBox,
  type DsFamily,
  type DsGroup,
  type DsItem,
  type DsPlan,
  type DsRole,
  type DsShape
} from '@kb/preview-engine'
import { toolEditor as useEditor } from '../store'
import { sameHost } from './craft/portrait'
import type { AgentToolResult } from './agentTools'
import { anchorContext, anchorQuotes, normalizeForMatch, transcriptWords } from './agentPlanTools'
import { keywordsOf, savedVisual } from './assetAnalysis'
import { ensureEffectAsset, laneAbove } from './colorSplitTools'
import { cvDetectFaces } from './cv/cvClient'
import { lexEntryOf, lexiconFor } from './detailShowLexicon'
import { clamp, fail, json, num, r2, str, type Raw } from './windowBeatKit'

export const DETAIL_SHOW_TOOL_NAMES: ReadonlySet<string> = new Set(['make_detail_show'])

/** 小窗比说到细节词早多少秒出来（进场动画走完正好说到） */
const LEAD_SEC = 0.12
/** 主画面让位比这一组第一个细节早多少秒开始 */
const HOST_LEAD_SEC = 0.5
const GAP_SEC = 2.4
const HOLD_SEC = 1.8
const MIN_GROUP_SEC = 2.2
const EVERY_SEC = 1.3
const MAX_PER_GROUP = 8
/** 一组之间至少隔多久（上一组的小窗退完、主画面回去，下一组再开始让位） */
const GROUP_GAP_SEC = 0.12

const ROLE_ALIAS: Readonly<Record<string, DsRole>> = {
  嘴唇: 'lips',
  唇: 'lips',
  嘴: 'lips',
  眼睛: 'eyes',
  眼: 'eyes',
  眼妆: 'eyes',
  睫毛: 'lash',
  眉毛: 'brows',
  眉: 'brows',
  鼻子: 'nose',
  脸颊: 'cheek',
  腮: 'cheek',
  皮肤: 'skin',
  底妆: 'skin',
  脸: 'skin',
  头发: 'hair',
  发: 'hair',
  手: 'hand',
  指甲: 'hand',
  帽子: 'hat',
  头饰: 'hat',
  配饰: 'acc',
  首饰: 'acc',
  外套: 'outer',
  上衣: 'top',
  上身: 'top',
  连衣裙: 'dress',
  裙子: 'bottom',
  下装: 'bottom',
  裤子: 'bottom',
  下身: 'bottom',
  包: 'bag',
  鞋: 'shoes',
  鞋子: 'shoes'
}

/** style：只用哪几类编排（字符串或数组） */
const STYLE_GROUPS: Readonly<Record<string, readonly DsFamily[]>> = {
  all: [],
  overlay: ['row', 'belt', 'stack', 'swap', 'deck', 'ring', 'scatter', 'corner', 'callout'],
  mask: ['tiles', 'board'],
  ...Object.fromEntries(DS_FAMILIES.map(([k]) => [k, [k]]))
}

const isPicture = (a: Asset): boolean => a.kind === 'video' || a.kind === 'image'

function assetByRef(project: Project, ref: string): Asset | undefined {
  return project.assets.find((a) => a.id === ref) ?? project.assets.find((a) => a.name === ref) ?? project.assets.find((a) => a.path === ref)
}

const overlaps = (c: Clip, from: number, to: number): boolean => c.startFrame < to && from < clipEndFrame(c)

// ── 口播（主画面） ───────────────────────────────────────────────────

type Host = { trackId: string; clips: Clip[]; asset: Asset; talk: boolean }

/** 口播：clipId 点名优先；否则带转写的视频片段最多的那条轨；都没转写（展示类）就取画面最长的那条轨 */
function resolveHost(args: Raw, project: Project, tl: Timeline, skip: Set<string>): Host | { error: string } {
  const assetOf = (c: Clip): Asset | undefined => project.assets.find((a) => a.id === c.assetId)
  const isMain = (c: Clip): boolean => {
    const a = assetOf(c)
    return Boolean(a && c.hasVideo && isPicture(a) && !a.alpha && !skip.has(c.id) && !c.effect && !c.motion && !c.sticker)
  }
  const ref = str(args.clipId)
  let seed: Clip | undefined
  if (ref) {
    seed = tl.clips.find((c) => c.id === ref)
    if (!seed) return { error: `时间线上没有片段「${ref}」（read_timeline 查 id）` }
    if (!isMain(seed)) return { error: `片段「${ref}」不是口播 / 主画面（要视频 / 图片片段）` }
  } else {
    const pick = (needTalk: boolean): string | undefined => {
      const byTrack = new Map<string, number>()
      for (const c of tl.clips) {
        if (!isMain(c)) continue
        if (needTalk && !(assetOf(c)?.transcript?.words?.length ?? 0)) continue
        byTrack.set(c.trackId, (byTrack.get(c.trackId) ?? 0) + clipDurationFrames(c))
      }
      return [...byTrack.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
    }
    const track = pick(true) ?? pick(false)
    seed = tl.clips.filter((c) => isMain(c) && c.trackId === track).sort((a, b) => a.startFrame - b.startFrame)[0]
    if (!seed) return { error: '时间线上没有口播 / 主画面：先把视频放上时间线（或者 clipId 点名）' }
  }
  const trackId = seed.trackId
  const clips = tl.clips.filter((c) => c.trackId === trackId && isMain(c)).sort((a, b) => a.startFrame - b.startFrame)
  const talk = clips.some((c) => (assetOf(c)?.transcript?.words?.length ?? 0) > 0)
  return { trackId, clips, asset: assetOf(seed) as Asset, talk }
}

type PrevRun = { fx: Clip; plan: DsPlan | null }
const detailRuns = (tl: Timeline): PrevRun[] => tl.clips.filter((c) => c.effect?.id === DETAIL_SHOW_ID).map((fx) => ({ fx, plan: decodeDetailShowPlan(fx.effect?.params?.plan) }))

// ── 原话里找词 ───────────────────────────────────────────────────────

type Stream = { joined: string; start: number[]; end: number[] }

/** 这一段口播的词流（时间线帧），按字展开，找细节词用 */
function wordStream(project: Project, F0: number, F1: number): Stream {
  const fps = Math.max(1, project.fps)
  const words = transcriptWords(project, F0 / fps, F1 / fps)
  let joined = ''
  const start: number[] = []
  const end: number[] = []
  for (const w of words) {
    const n = normalizeForMatch(w.text)
    joined += n
    for (let k = 0; k < n.length; k += 1) {
      start.push(Math.round(w.startSec * fps))
      end.push(Math.round(w.endSec * fps))
    }
  }
  return { joined, start, end }
}

/** 细节词在 afterFrame 之后第一次出现（精确匹配，忽略标点大小写） */
function findWord(s: Stream, word: string, afterFrame: number): { frame: number; end: number } | null {
  const q = normalizeForMatch(word)
  if (!q) return null
  for (let pos = s.joined.indexOf(q); pos >= 0; pos = s.joined.indexOf(q, pos + 1)) {
    const f = s.start[pos] as number
    if (f >= afterFrame) return { frame: f, end: s.end[pos + q.length - 1] ?? f }
  }
  return null
}

// ── 配素材 ───────────────────────────────────────────────────────────

type Match = { asset: Asset; inSec?: number; how: string; score: number }

/** 一个素材对一组词（细节词 + 近义词）的分：画面理解的关键词 > 素材名 / 镜头说明 > 画面描述；用过的扣分（尽量不重复） */
function scoreAsset(a: Asset, terms: string[]): { score: number; inSec?: number; how: string } {
  const visual = savedVisual(a)
  const desc = (visual?.description ?? '').toLowerCase()
  const kws = (visual?.keywords?.length ? visual.keywords : visual ? keywordsOf(visual.description) : []).map((k) => k.toLowerCase())
  const name = a.name.toLowerCase()
  const scenes = a.scenes?.scenes ?? []
  let score = 0
  let inSec: number | undefined
  const hows: string[] = []
  terms.forEach((raw, i) => {
    const t = raw.toLowerCase()
    if (!t) return
    const wgt = i === 0 ? 1 : 0.75
    if (kws.some((k) => k === t || k.includes(t) || (t.length >= 2 && t.includes(k) && k.length >= 2))) {
      score += 5 * wgt
      hows.push(`画面关键词有「${raw}」`)
    } else if (desc.includes(t)) {
      score += 3 * wgt
      hows.push(`画面描述里有「${raw}」`)
    }
    if (name.includes(t)) {
      score += 3 * wgt
      hows.push(`素材名有「${raw}」`)
    }
    if (inSec === undefined) {
      const sc = scenes.find((s) => s.summary.toLowerCase().includes(t))
      if (sc) {
        score += 3 * wgt
        inSec = sc.startMs / 1000
        hows.push(`镜头 ${r2(sc.startMs / 1000)} 秒处「${sc.summary.slice(0, 18)}」`)
      }
    }
  })
  return { score, ...(inSec !== undefined ? { inSec } : {}), how: [...new Set(hows)].slice(0, 2).join('，') }
}

function matchAsset(word: string, pool: Asset[], used: Map<string, number>): Match | null {
  const entry = lexEntryOf(word)
  const terms = [word, ...(entry && entry.w !== word ? [entry.w] : []), ...(entry?.alias ?? [])]
  let best: Match | null = null
  for (const a of pool) {
    const s = scoreAsset(a, terms)
    // 2.2：近义词对上素材名（3 × 0.75）也算；单靠画面描述里顺带提到一个近义词（3 × 0.75 也是 2.25）同样算
    if (s.score < 2.2) continue
    const adj = s.score - 1.6 * (used.get(a.id) ?? 0)
    if (!best || adj > best.score) best = { asset: a, ...(s.inSec !== undefined ? { inSec: s.inSec } : {}), how: s.how, score: adj }
  }
  return best
}

// ── 参数 ─────────────────────────────────────────────────────────────

type Spec = {
  no: number
  /** 时间线帧（小窗出现） */
  at?: number
  word?: string
  quote?: string
  asset?: Asset
  inSec?: number
  /** undefined = 用细节词；'' = 不要标签 */
  label?: string
  note?: string
  role?: DsRole
  fit?: 'cover' | 'contain'
  shape?: DsShape
  newGroup?: boolean
  group?: number
  arr?: string
  full?: Asset
  how?: string
  warn?: string
}

function roleOf(v: string): DsRole | undefined {
  const s = v.trim()
  if (!s) return undefined
  return DS_ROLES.find((r) => r === s.toLowerCase()) ?? ROLE_ALIAS[s]
}

function parseItems(list: unknown[], project: Project, fps: number, hostAssets: Set<string>, errors: string[]): Spec[] {
  const out: Spec[] = []
  list.forEach((raw, k) => {
    const no = k + 1
    const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Raw) : null
    if (!o) {
      errors.push(`第 ${no} 个细节：要是一个对象（{ word / quote / atSec, asset?, label?, role? … }）`)
      return
    }
    const bad = (m: string): void => {
      errors.push(`第 ${no} 个细节：${m}`)
    }
    const word = str(o.word ?? o.keyword ?? o.detail)
    const quote = str(o.quote)
    const atSec = num(o.atSec ?? o.startSec)
    const assetRef = str(o.asset ?? o.assetId ?? o.image)
    if (!word && !quote && atSec === undefined && !assetRef) return bad('要给 word（细节词）/ quote（原话）/ atSec（时间线秒）/ asset 里至少一个')
    const spec: Spec = { no }
    if (word) spec.word = word.slice(0, 16)
    if (quote) spec.quote = quote
    if (atSec !== undefined) spec.at = Math.max(0, Math.round(atSec * fps))
    if (assetRef) {
      const a = assetByRef(project, assetRef)
      if (!a) return bad(`素材库里没有「${assetRef}」（list_assets 查 id）`)
      if (!isPicture(a)) return bad(`「${a.name}」是${a.kind === 'audio' ? '音频' : a.kind}，素材要视频或图片`)
      if (hostAssets.has(a.id)) return bad(`「${a.name}」就是口播本身：素材放别的视频 / 图片`)
      spec.asset = a
    }
    const inSec = num(o.inSec)
    if (inSec !== undefined) spec.inSec = Math.max(0, inSec)
    if (typeof o.label === 'string') spec.label = o.label.trim().slice(0, 12)
    const note = str(o.note ?? o.price)
    if (note) spec.note = note.slice(0, 12)
    const roleRaw = str(o.role ?? o.part)
    if (roleRaw) {
      const r = roleOf(roleRaw)
      if (!r) return bad(`role「${roleRaw}」不认识（${DS_ROLES.join(' / ')}，或 嘴唇 / 眼睛 / 上衣 / 下装 / 鞋 …）`)
      spec.role = r
    }
    if (o.fit === 'contain' || o.fit === 'cover') spec.fit = o.fit
    const shape = str(o.shape).toLowerCase()
    if (shape) {
      const sh = DS_SHAPES.find((x) => x === shape)
      if (!sh) return bad(`shape「${shape}」不认识（${DS_SHAPES.join(' / ')}）`)
      spec.shape = sh
    }
    if (o.newGroup === true) spec.newGroup = true
    const g = num(o.group)
    if (g !== undefined) spec.group = Math.round(g)
    const arrRaw = str(o.arrangement ?? o.arr)
    if (arrRaw) {
      const a = dsArr(arrRaw)
      if (!a) return bad(`arrangement「${arrRaw}」不认识：给编排 id 或 D12 / O7 这种编号（mode:"arrangements" 列出全部）`)
      spec.arr = a.id
    }
    const fullRef = str(o.full ?? o.fullBody)
    if (fullRef) {
      const a = assetByRef(project, fullRef)
      if (!a || !isPicture(a)) return bad(`full「${fullRef}」不是素材库里的视频 / 图片`)
      spec.full = a
    }
    out.push(spec)
  })
  return out
}

// ── 人脸 ─────────────────────────────────────────────────────────────

type FaceBox = { x: number; y: number; w: number; h: number }
const r4 = (v: number): number => Math.round(v * 10000) / 10000
const mean = (xs: number[]): number => xs.reduce((sum, x) => sum + x, 0) / Math.max(1, xs.length)
const meanBox = (b: FaceBox[]): FaceBox => ({ x: r4(mean(b.map((v) => v.x))), y: r4(mean(b.map((v) => v.y))), w: r4(mean(b.map((v) => v.w))), h: r4(mean(b.map((v) => v.h))) })
const unionBox = (b: FaceBox[]): FaceBox => {
  const x0 = Math.min(...b.map((v) => v.x))
  const y0 = Math.min(...b.map((v) => v.y))
  const x1 = Math.max(...b.map((v) => v.x + v.w))
  const y1 = Math.max(...b.map((v) => v.y + v.h))
  return { x: r4(x0), y: r4(y0), w: r4(x1 - x0), h: r4(y1 - y0) }
}
const imageFaces = new Map<string, FaceBox | null>()

/** 主画面这一帧（时间线帧）的人脸：图片走主进程检测（按素材缓存），视频走 cv 线程；认不出返回 null */
async function faceAt(host: Host, project: Project, frame: number, fps: number): Promise<{ box: FaceBox; clipId: string } | null> {
  const clip = host.clips.find((c) => c.startFrame <= frame && frame < clipEndFrame(c))
  const a = clip ? project.assets.find((x) => x.id === clip.assetId) : undefined
  if (!clip || !a) return null
  try {
    if (a.kind === 'image') {
      if (!imageFaces.has(a.id)) {
        const r = await window.desktop.detectFaces(a.path)
        const f = r.ok ? [...r.faces].sort((p, q) => q.w * q.h - p.w * p.h)[0] : undefined
        imageFaces.set(a.id, f ? { x: r4(f.x), y: r4(f.y), w: r4(f.w), h: r4(f.h) } : null)
      }
      const box = imageFaces.get(a.id)
      return box ? { box, clipId: clip.id } : null
    }
    const faces = await cvDetectFaces(window.desktop.toMediaUrl(a.path), (clip.inFrame + (frame - clip.startFrame)) / fps).catch(() => [])
    const f = faces.filter((x) => x.score >= 0.6).sort((p, q) => q.w * q.h - p.w * p.h)[0]
    return f ? { box: { x: r4(f.x), y: r4(f.y), w: r4(f.w), h: r4(f.h) }, clipId: clip.id } : null
  } catch {
    return null
  }
}

// ── 素材片段 ─────────────────────────────────────────────────────────

type MatSeg = { start: number; end: number; inFrame: number; outFrame: number }
type MatPlace = { item: number; group: number; big: boolean; asset: Asset; start: number; end: number; segs: MatSeg[]; track: number; ids: string[] }

function matSegments(asset: Asset, start: number, end: number, inSec: number | undefined, fps: number): { segs: MatSeg[]; note?: string } {
  const len = Math.max(1, end - start)
  if (asset.kind === 'image') return { segs: [{ start, end, inFrame: 0, outFrame: len }] }
  const total = Math.max(1, asset.durationFrames || Math.round((asset.durationSec || 0) * fps))
  const inF = clamp(Math.round((inSec ?? 0) * fps), 0, Math.max(0, total - 1))
  const avail = Math.max(1, total - inF)
  if (avail >= len) return { segs: [{ start, end, inFrame: inF, outFrame: inF + len }] }
  const segs: MatSeg[] = []
  let at = start
  const cap = Math.min(64, Math.ceil(len / avail))
  while (at < end && segs.length < cap) {
    const piece = Math.min(avail, end - at)
    segs.push({ start: at, end: at + piece, inFrame: inF, outFrame: inF + piece })
    at += piece
  }
  return { segs, note: `「${asset.name}」从 ${r2(inF / fps)} 秒起只有 ${r2(avail / fps)} 秒，比要放的 ${r2(len / fps)} 秒短：接着从入点再放了一遍` }
}

function assignMatTracks(list: MatPlace[]): number {
  const busy: number[] = []
  for (const m of [...list].sort((a, b) => a.start - b.start)) {
    let t = busy.findIndex((until) => until <= m.start)
    if (t < 0) {
      busy.push(0)
      t = busy.length - 1
    }
    m.track = t
    busy[t] = m.end
  }
  return busy.length
}

// ── 列表模式 ─────────────────────────────────────────────────────────

const FAMILY_ZH: Readonly<Record<string, string>> = Object.fromEntries(DS_FAMILIES.map(([k, v]) => [k, v]))
const HOST_ZH: Readonly<Record<DsArr['host'], string>> = { full: '主画面整屏（地方不够时让一点）', push: '素材推进来、主画面被推到一边', tiles: '主画面遮罩窗 + 素材拼底', window: '主画面遮罩窗 + 主题底上的素材窗' }

function arrangementsTool(board: string): AgentToolResult {
  const row = (a: DsArr): Raw => ({ 编号: dsArrCode(a), id: a.id, 名字: a.name, 分组: FAMILY_ZH[a.family] ?? a.family, 主画面: HOST_ZH[a.host], 同时最多: a.cap, 画幅: a.orient === 'p' ? '竖屏优先' : a.orient === 'l' ? '横屏优先' : '横竖都行' })
  return json({
    ok: true,
    visualEdit: false,
    message: `细节展示口播共 ${DS_DETAIL_ARRS.length + DS_OUTFIT_ARRS.length} 种编排：美妆类细节叠窗 D1–D${DS_DETAIL_ARRS.length}，穿搭类全身展示 O1–O${DS_OUTFIT_ARRS.length}。items 里 arrangement / 参数 arrangement 写 id 或编号`,
    ...(board !== 'outfit' ? { 美妆类: DS_DETAIL_ARRS.map(row) } : {}),
    ...(board !== 'detail' ? { 穿搭类: DS_OUTFIT_ARRS.map(row) } : {})
  })
}

function templatesTool(): AgentToolResult {
  return json({
    ok: true,
    visualEdit: false,
    message: `细节展示口播共 ${DS_TEMPLATES.length} 套题材模板（template）：一套 = 用哪一类编排 + 样式 + 优先轮的编排；样式（look）可以单独换，24 种和运动口播通用`,
    模板: DS_TEMPLATES.map((t) => ({ id: t.id, 名字: t.name, 适合: t.scene, 类别: t.board === 'outfit' ? '穿搭类全身展示' : '美妆类细节叠窗', 样式: t.look, 优先编排: t.arrs.map((id) => { const a = dsArr(id); return a ? `${dsArrCode(a)} ${a.id}` : id }).join(' / ') })),
    样式: MT_LOOKS.map((l) => ({ id: l.id, 名字: l.name, 分组: l.group }))
  })
}

/** mode:"remove"：删掉细节展示口播（效果条 + 工具放的素材片段）；给了 startSec / endSec 只删和这段重叠的 */
function removeTool(args: Raw): AgentToolResult {
  const project = useEditor.getState().project
  const timeline = getTimeline(project)
  const fps = Math.max(1, project.fps)
  const s = num(args.startSec)
  const e = num(args.endSec)
  const from = s !== undefined ? Math.round(s * fps) : -Infinity
  const to = e !== undefined ? Math.round(e * fps) : Infinity
  const runs = detailRuns(timeline).filter((r) => r.fx.startFrame < to && from < clipEndFrame(r.fx))
  if (!runs.length) return fail('这一段没有细节展示口播')
  const remove = new Set<string>()
  for (const r of runs) {
    remove.add(r.fx.id)
    for (const id of r.plan?.cl ?? []) remove.add(id)
  }
  const clips = timeline.clips.filter((c) => !remove.has(c.id))
  useEditor.setState({ project: mapTimeline(project, timeline.id, (item) => syncTimelineTracks({ ...item, clips })) })
  return json({ ok: true, message: `删掉了 ${runs.length} 条细节展示口播（连同 ${remove.size - runs.length} 个素材片段）` })
}

// ── 主流程 ───────────────────────────────────────────────────────────

const THEME_KEYS = Object.keys(MOTION_TALK_THEMES)
const keysOf = (list: ReadonlyArray<readonly [string, string]>): string[] => list.map(([k]) => k)

async function makeTool(args: Raw): Promise<AgentToolResult> {
  const mode = str(args.mode)
  if (mode === 'remove') return removeTool(args)
  if (mode === 'arrangements') return arrangementsTool(str(args.board))
  if (mode === 'templates' || mode === 'styles') return templatesTool()
  const project0 = useEditor.getState().project
  const tl0 = getTimeline(project0)
  const fps = Math.max(1, project0.fps)
  const W = Math.max(16, project0.width)
  const H = Math.max(16, project0.height)
  const dryRun = args.dryRun === true
  const notes: string[] = []
  const errors: string[] = []

  // ① 上一次放的（不当口播、重做时删掉）
  const runs0 = detailRuns(tl0)
  const placedBefore = new Set(runs0.flatMap((r) => r.plan?.cl ?? []))
  const host0 = resolveHost(args, project0, tl0, placedBefore)
  if ('error' in host0) return fail(host0.error)
  const hostStart = Math.min(...host0.clips.map((c) => c.startFrame))
  const hostEnd = Math.max(...host0.clips.map(clipEndFrame))
  const startArg = num(args.startSec)
  const endArg = num(args.endSec)
  const F0 = startArg !== undefined ? clamp(Math.round(startArg * fps), hostStart, hostEnd - 1) : hostStart
  const F1 = endArg !== undefined ? clamp(Math.round(endArg * fps), F0 + 1, hostEnd) : hostEnd
  if (F1 - F0 < Math.round(1.5 * fps)) return fail(`这一段太短（${r2((F1 - F0) / fps)} 秒），至少 1.5 秒`)
  const host: Host = { ...host0, clips: host0.clips.filter((c) => overlaps(c, F0, F1)) }
  if (!host.clips.length) return fail(`${r2(F0 / fps)}–${r2(F1 / fps)} 秒这一段主画面轨上没有片段，换个范围`)
  const hostAssets = new Set(host.clips.map((c) => c.assetId))
  const runs = runs0.filter((r) => overlaps(r.fx, F0, F1))

  // ② 样式参数
  const check = (key: string, allowed: string[], what: string): string => {
    const v = str(args[key])
    if (v && !allowed.includes(v)) errors.push(`${key}「${v}」不认识（${what}：${allowed.join(' / ')}）`)
    return allowed.includes(v) ? v : ''
  }
  const templateArg = check('template', ['none', ...DS_TEMPLATES.map((t) => t.id)], '题材模板')
  const lookArg = check('look', ['classic', ...MT_LOOKS.map((l) => l.id)], '样式')
  const theme = check('theme', THEME_KEYS, '配色')
  const bg = check('bg', keysOf(DETAIL_SHOW_BG_OPTIONS), '底')
  const borderColor = check('borderColor', keysOf(DETAIL_SHOW_BORDER_OPTIONS), '描边颜色')
  const boardArg = check('board', ['detail', 'outfit'], '类别')
  const prevParams = (runs[0]?.fx.effect?.params ?? {}) as Record<string, unknown>
  const prevTemplate = typeof prevParams.template === 'string' ? prevParams.template : ''
  const tpl = templateArg === 'none' ? undefined : dsTemplate(templateArg || prevTemplate)
  const board: DsBoard = (boardArg as DsBoard) || tpl?.board || 'detail'
  const styleList = (Array.isArray(args.style) ? (args.style as unknown[]).map(str) : str(args.style) ? str(args.style).split(/[,，、|\s]+/) : []).filter(Boolean)
  const families = new Set<DsFamily>()
  for (const s of styleList) {
    const g = STYLE_GROUPS[s]
    if (!g) errors.push(`style「${s}」不认识（${Object.keys(STYLE_GROUPS).join(' / ')}）`)
    else g.forEach((f) => families.add(f))
  }
  const arrangementArg = str(args.arrangement)
  if (arrangementArg && !dsArr(arrangementArg, board)) errors.push(`arrangement「${arrangementArg}」不认识（mode:"arrangements" 列出全部）`)
  const arrList = (Array.isArray(args.arrangements) ? (args.arrangements as unknown[]).map(str) : []).filter(Boolean)
  for (const a of arrList) if (!dsArr(a, board)) errors.push(`arrangements 里的「${a}」不认识`)
  const gapSec = clamp(num(args.gapSec) ?? GAP_SEC, 0.6, 8)
  const holdSec = clamp(num(args.holdSec) ?? HOLD_SEC, 0.6, 8)
  const everySec = clamp(num(args.everySec) ?? EVERY_SEC, 0.4, 6)
  const transArg = num(args.transSec)
  const trans = clamp(transArg ?? (num(prevParams.trans) ?? 0.5), 0.2, 1.2)

  // ③ 素材池：materials 限定，否则整个素材库（不含口播本身、透明素材、效果）
  const matRefs = Array.isArray(args.materials) ? (args.materials as unknown[]).map(str).filter(Boolean) : []
  const pool: Asset[] = []
  for (const ref of matRefs) {
    const a = assetByRef(project0, ref)
    if (!a) errors.push(`materials 里的「${ref}」素材库里没有（list_assets 查 id）`)
    else if (!isPicture(a) || hostAssets.has(a.id)) errors.push(`materials 里的「${a.name}」不能当素材（要别的视频 / 图片）`)
    else pool.push(a)
  }
  const library = matRefs.length ? pool : project0.assets.filter((a) => isPicture(a) && !hostAssets.has(a.id) && !placedBefore.has(a.id))

  // ④ 每个细节：给了 items / words，否则按题材词库扫原话；展示类（没口播）按素材依次排
  const stream = wordStream(project0, F0, F1)
  let specs: Spec[] = []
  const itemsArg = Array.isArray(args.items) ? (args.items as unknown[]) : null
  const wordsArg = Array.isArray(args.words) ? (args.words as unknown[]).map(str).filter(Boolean) : []
  let how = ''
  if (itemsArg?.length) {
    specs = parseItems(itemsArg, project0, fps, hostAssets, errors)
    how = `按 items 的 ${specs.length} 个细节`
  } else if (wordsArg.length) {
    specs = wordsArg.slice(0, 40).map((w, k) => ({ no: k + 1, word: w.slice(0, 16) }))
    how = `按 words 的 ${specs.length} 个细节词（每个词取这一段里第一次说到的地方）`
  } else if (stream.joined.length) {
    const lex = lexiconFor(tpl?.id)
    const hits: Array<{ word: string; frame: number }> = []
    const lastAt = new Map<string, number>()
    for (let pos = 0; pos < stream.joined.length;) {
      const e = lex.find((x) => stream.joined.startsWith(normalizeForMatch(x.w), pos))
      if (!e) {
        pos += 1
        continue
      }
      const f = stream.start[pos] as number
      const prev = lastAt.get(e.w)
      if (prev === undefined || f - prev > 10 * fps) {
        hits.push({ word: e.w, frame: f })
        lastAt.set(e.w, f)
      }
      pos += normalizeForMatch(e.w).length
    }
    specs = hits.slice(0, 40).map((h, k) => ({ no: k + 1, word: h.word, at: h.frame }))
    how = `没给 items / words：按${tpl ? `「${tpl.name}」` : '全部赛道'}的细节词库在原话里扫出 ${hits.length} 个细节词`
    if (!hits.length) return fail(`原话里没扫到${tpl ? `「${tpl.name}」` : ''}常见的细节词：用 items 指定（{ word:"口红", asset:"素材 id" } …），或者 words:["口红","眼影"]`, { 原话开头: stream.joined.slice(0, 80) })
  } else if (library.length && matRefs.length) {
    // 展示类：没有口播，素材按 everySec 依次出来
    specs = pool.slice(0, 30).map((a, k) => ({ no: k + 1, asset: a, at: F0 + Math.round((0.6 + k * everySec) * fps), label: '' }))
    how = `没有口播：materials 的 ${specs.length} 个素材每隔 ${everySec} 秒出来一个`
  } else {
    return fail('这一段没有转写，也没给 items：说话的口播先 transcribe_media；展示类（只有音乐）用 items + atSec，或者给 materials 让工具依次排')
  }
  if (errors.length) return fail(`有 ${errors.length} 处问题，工程没动`, { 问题: errors.slice(0, 16) })

  // ⑤ 对时间（按说话顺序往后找）+ 配素材 + 部位
  const actx = anchorContext(project0)
  const used = new Map<string, number>()
  for (const s of specs) if (s.asset) used.set(s.asset.id, (used.get(s.asset.id) ?? 0) + 1)
  let floor = F0
  let paced = F0 + Math.round(0.6 * fps)
  const unmatched: string[] = []
  const unplaced: string[] = []
  const kept: Spec[] = []
  let orderIdx = 0
  for (const s of specs) {
    if (s.at === undefined && (s.word || s.quote)) {
      let hit: { frame: number } | null = null
      if (s.quote) {
        const q = findWord(stream, s.quote, floor) ?? findWord(stream, s.quote, F0)
        if (q) hit = q
        else if (normalizeForMatch(s.quote).length >= 3) {
          const [a] = anchorQuotes(actx, [s.quote], { afterSec: floor / fps - 0.05 })
          if (a && !('error' in a) && a.startFrame >= F0 - 1 && a.startFrame < F1) {
            hit = { frame: a.startFrame }
            if (a.score < 0.85) s.warn = `原话是近似对上的（${Math.round(a.score * 100)}%）：「${a.matched}」`
          }
        }
        if (hit && s.word) {
          const w = findWord(stream, s.word, hit.frame)
          if (w && w.frame - hit.frame < 8 * fps) hit = w
        }
      } else if (s.word) {
        hit = findWord(stream, s.word, floor)
        if (!hit) {
          hit = findWord(stream, s.word, F0)
          if (hit) s.warn = `「${s.word}」在前一个细节之前就说了（${r2(hit.frame / fps)} 秒），按它说的时间放`
        }
      }
      if (!hit) {
        unplaced.push(`${s.word ?? s.quote}：原话里没找到${stream.joined ? '' : '（这一段没有转写）'}`)
        continue
      }
      s.at = Math.max(F0, hit.frame - Math.round(LEAD_SEC * fps))
      floor = Math.max(floor, hit.frame)
    }
    if (s.at === undefined) {
      // 只给了素材：接着上一个往后排
      s.at = paced
    }
    paced = s.at + Math.round(everySec * fps)
    if (s.at < F0 || s.at > F1 - Math.round(0.6 * fps)) {
      unplaced.push(`${s.word ?? s.label ?? s.asset?.name ?? `第 ${s.no} 个`}：在 ${r2(s.at / fps)} 秒，不在这一段里（或太靠近结尾）`)
      continue
    }
    const key = s.word ?? s.label ?? ''
    if (!s.asset) {
      const m = key ? matchAsset(key, library, used) : null
      if (m) {
        s.asset = m.asset
        if (s.inSec === undefined && m.inSec !== undefined) s.inSec = m.inSec
        s.how = m.how
      } else if (matRefs.length) {
        // 给了 materials 但画面对不上：按 materials 的顺序配（提醒没核对画面）
        const next = pool.find((a) => !used.has(a.id)) ?? pool[orderIdx % pool.length]
        orderIdx += 1
        if (next) {
          s.asset = next
          s.how = '画面对不上这个词，按 materials 的顺序配的（没核对画面）'
        }
      }
      if (!s.asset) {
        unmatched.push(key || `第 ${s.no} 个`)
        continue
      }
    } else s.how = s.how ?? '点名的素材'
    used.set(s.asset.id, (used.get(s.asset.id) ?? 0) + 1)
    if (!s.role && key) s.role = lexEntryOf(key)?.role
    kept.push(s)
  }
  specs = kept.sort((a, b) => (a.at as number) - (b.at as number) || a.no - b.no)
  if (!specs.length) {
    const picturesSeen = project0.assets.filter((a) => isPicture(a) && savedVisual(a)).length
    const pictures = project0.assets.filter(isPicture).length
    return fail('一个细节都没落下来：' + (unmatched.length ? `「${unmatched.slice(0, 6).join('」「')}」在素材库里没找到对得上的素材` : '原话里没找到这些词'), {
      没配上: unmatched.slice(0, 12),
      没对上时间: unplaced.slice(0, 12),
      提示: `素材库 ${pictures} 条画面素材里 ${picturesSeen} 条有画面理解结论：没看过的先 inspect_assets（看完才知道哪条是涂口红的画面），或者 items 里直接给 asset`
    })
  }

  // ⑥ 分组：间隔超过 gapSec / 点名另起一组 / 手动分组号变了 / 一组满 8 个
  type GroupSpec = { items: Spec[]; t: number; e: number; arr?: string; full?: Asset }
  const groups: GroupSpec[] = []
  for (const s of specs) {
    const cur = groups[groups.length - 1]
    const last = cur?.items[cur.items.length - 1]
    const split =
      !cur ||
      !last ||
      s.newGroup ||
      (s.group !== undefined && last.group !== undefined && s.group !== last.group) ||
      (s.group === undefined && (s.at as number) - (last.at as number) > gapSec * fps) ||
      cur.items.length >= MAX_PER_GROUP ||
      Boolean(s.arr && cur.arr && s.arr !== cur.arr)
    if (split) groups.push({ items: [s], t: 0, e: 0, ...(s.arr ? { arr: s.arr } : {}), ...(s.full ? { full: s.full } : {}) })
    else {
      cur.items.push(s)
      if (s.arr && !cur.arr) cur.arr = s.arr
      if (s.full && !cur.full) cur.full = s.full
    }
  }
  // 组的时间：主画面比第一个细节早 HOST_LEAD 开始让位；最后一个出来后再停 holdSec；组和组之间留出退场的时间
  const T = trans
  const exitSec = (n: number): number => dsExitEnd({ e: 0, i: Array.from({ length: n }, (_, k) => k) })
  groups.forEach((g, gi) => {
    const first = g.items[0]?.at as number
    const last = g.items[g.items.length - 1]?.at as number
    g.t = Math.max(F0, first - Math.round(Math.max(HOST_LEAD_SEC, T) * fps))
    g.e = Math.max(last + Math.round(holdSec * fps), first + Math.round(MIN_GROUP_SEC * fps))
    const prev = groups[gi - 1]
    if (prev) {
      const prevOut = prev.e + Math.round((exitSec(prev.items.length) + GROUP_GAP_SEC) * fps)
      if (g.t < prevOut) {
        // 上一组收早一点（至少看完它最后一个细节 0.8 秒），这一组的让位往后挪也不能晚于它第一个细节
        const prevLast = prev.items[prev.items.length - 1]?.at as number
        const want = g.t - Math.round((exitSec(prev.items.length) + GROUP_GAP_SEC) * fps)
        prev.e = Math.max(prevLast + Math.round(0.8 * fps), want)
        const out2 = prev.e + Math.round((exitSec(prev.items.length) + GROUP_GAP_SEC) * fps)
        g.t = Math.min(first, Math.max(g.t, out2))
      }
    }
  })
  const lastG = groups[groups.length - 1]
  if (lastG) lastG.e = Math.min(lastG.e, F1 - Math.round((exitSec(lastG.items.length) + 0.05) * fps))
  for (const g of groups) if (g.e <= g.t + Math.round(0.5 * fps)) g.e = g.t + Math.round(0.5 * fps)

  // ⑦ 人脸：口播片段没标的识别一次（图片 / 视频三处取平均值）；每组在它的时间里采几次取并集（小窗躲的是这一组里脸到过的所有位置）
  const faceFor = new Map<string, FaceBox>()
  const groupFaces: Array<{ box: FaceBox; crop: FaceBox; clipId?: string } | null> = groups.map(() => null)
  if (!dryRun) {
    const missing = host.clips.filter((c) => !(c.face && c.face.w > 0 && c.face.h > 0)).slice(0, 24)
    if (missing.length) {
      useEditor.getState().setStatus(`细节展示口播：识别人脸（${missing.length} 段）…`)
      for (const c of missing) {
        const boxes: FaceBox[] = []
        for (const p of [0.25, 0.5, 0.75]) {
          const f = await faceAt({ ...host, clips: [c] }, project0, Math.round(c.startFrame + (clipEndFrame(c) - c.startFrame) * p), fps)
          if (f) boxes.push(f.box)
        }
        if (boxes.length) faceFor.set(c.id, meanBox(boxes))
      }
      const nofaces = missing.filter((c) => !faceFor.has(c.id)).length
      if (nofaces) notes.push(`${nofaces} 段主画面没认出人脸：小窗按默认人脸位置（画面上部居中）避让，要准就 set_clip_face 标一下再重做`)
    }
    useEditor.getState().setStatus(`细节展示口播：每组量人脸（${groups.length} 组）…`)
    for (let gi = 0; gi < groups.length; gi += 1) {
      const g = groups[gi] as GroupSpec
      const span = Math.max(1, g.e - g.t)
      const boxes: FaceBox[] = []
      const clipIds = new Set<string>()
      // The union protects the whole area from overlays. The fixed three-frame
      // mean, not that union, drives the small presenter window.
      for (const pos of [0.25, 0.5, 0.75]) {
        const f = await faceAt(host, project0, Math.min(g.e - 1, Math.round(g.t + span * pos)), fps)
        if (f) {
          boxes.push(f.box)
          clipIds.add(f.clipId)
        }
      }
      if (boxes.length) groupFaces[gi] = { box: unionBox(boxes), crop: meanBox(boxes), ...(clipIds.size === 1 ? { clipId: [...clipIds][0] as string } : {}) }
    }
  }
  const faceOfGroup = (gi: number): DsBox | undefined => {
    const gf = groupFaces[gi]
    if (gf) return gf.box
    const g = groups[gi] as GroupSpec
    const mid = Math.round((g.t + g.e) / 2)
    const clip = host.clips.find((c) => c.startFrame <= mid && mid < clipEndFrame(c)) ?? host.clips[0]
    return (clip && (faceFor.get(clip.id) ?? clip.face)) || undefined
  }

  // ⑧ 编排
  const hostSrc = host.asset
  const sw = Math.max(1, hostSrc.width || W)
  const sh = Math.max(1, hostSrc.height || H)
  const subClips = tl0.clips.filter((c) => !c.hidden && tl0.tracks.find((t) => t.id === c.trackId)?.kind === 'subtitle' && overlaps(c, F0, F1)).length
  const sbArg = num(args.subReserve)
  const sb = clamp(sbArg ?? (subClips ? (W / H > 1.25 ? 0.15 : 0.17) : 0.05), 0, 0.35)
  const sizeK = clamp(num(args.size) ?? num(prevParams.size) ?? 1, 0.6, 1.5)
  const labels = typeof args.labels === 'boolean' ? args.labels : prevParams.labels !== false
  const ctx = { W, H, sw, sh, sb, sizeK, labels }
  const hints = groups.map((g, gi) => ({
    n: g.items.length,
    ...(g.arr || arrangementArg || arrList.length ? { want: g.arr ?? (arrList.length ? (arrList[gi % arrList.length] as string) : arrangementArg) } : {}),
    face: faceOfGroup(gi)
  }))
  // strictWant：点名的编排在这一组的人脸位置下放不下（小窗会小到看不清）就换一个放得下的，报告里说清楚
  const picks = dsPickArrangements(hints, ctx, board, { ...(families.size ? { families: [...families] } : {}), ...(tpl ? { prefer: tpl.arrs } : {}), strictWant: true })
  const report: Raw[] = []
  groups.forEach((g, gi) => {
    const pick = picks[gi]
    const a = pick ? dsArr(pick.id) : undefined
    if (!a) return
    const G = dsGroupGeom(a, ctx, faceOfGroup(gi), g.items.length)
    const cover = dsCoverBox(W, H, sw, sh)
    const dx = Math.round(G.host.img.x - cover.x)
    const dy = Math.round(G.host.img.y - cover.y)
    const hostLine =
      a.host === 'tiles' || a.host === 'window'
        ? `变成${a.win?.shape === 'circle' ? '圆窗' : a.win?.shape === 'arch' ? '拱门窗' : a.win?.shape === 'oval' ? '椭圆窗' : a.win?.shape === 'capsule' ? '胶囊窗' : '圆角窗'}（${Math.round(G.host.clip.w)}×${Math.round(G.host.clip.h)}px，${a.win?.fit === 'body' ? '全身取景' : '按人脸取景'}）`
        : dx || dy
          ? `${a.host === 'push' ? '被推开' : '让了一点'}：${dy > 0 ? `下移 ${dy}` : dy < 0 ? `上移 ${-dy}` : dx > 0 ? `右移 ${dx}` : `左移 ${-dx}`} px（被推出去的那一侧裁掉，人脸留在画面里）`
          : '整屏不动'
    const warn: string[] = []
    if (pick?.replaced) {
      const was = dsArr(pick.replaced)
      warn.push(`点名的「${was ? `${dsArrCode(was)} ${was.name}` : pick.replaced}」在这一组的人脸位置下放不下（小窗只能做到 ${pick.wantSide ?? 0}px，手机上看不清），换成了「${dsArrCode(a)} ${a.name}」`)
    }
    if (pick?.cramped || G.cramped) warn.push(pick?.picked === 'want' ? `点名的编排在这张脸的位置下地方太挤${G.arr.zone !== a.zone ? '，改成在人脸外面散落摆放' : `，小窗缩到 ${Math.round(G.scale * 100)}%`}：换一个（mode:"arrangements"）` : '这一组哪个编排都挤，挑了最接近的')
    if (g.full && a.host !== 'window' && a.host !== 'tiles') warn.push(`full（全身素材）只在大窗类编排（主画面是遮罩窗）里用得上，这一组的「${a.name}」用不上`)
    if (g.items.length > a.cap && (a.flow === 'fill' || a.flow === 'center' || a.zone === 'slots')) warn.push(`这一组 ${g.items.length} 个，编排同时只放 ${a.cap} 个：后来的会把最早的换下去`)
    report.push({
      第几组: gi + 1,
      时间: `${r2(g.t / fps)}–${r2(g.e / fps)} 秒`,
      编排: `${dsArrCode(a)} ${a.id}：${a.name}`,
      主画面: hostLine,
      小窗: `${g.items.length} 个，每个约 ${Math.round(G.w)}×${Math.round(G.h)}px`,
      细节: g.items.map((s) => ({ 词: s.label !== undefined ? s.label || '（不要标签）' : s.word ?? '', 秒: r2((s.at as number) / fps), 素材: s.asset?.name ?? '', ...(s.how ? { 怎么配的: s.how } : {}), ...(s.role ? { 部位: DS_ROLE_NAMES[s.role] } : {}), ...(s.warn ? { 提醒: s.warn } : {}) })),
      ...(warn.length ? { 提醒: warn } : {})
    })
  })
  const totalSec = (F1 - F0) / fps
  const subLine = sb >= 0.1 ? `这一段有 ${subClips} 条字幕：底部 ${Math.round(sb * 100)}% 留给字幕，小窗不进去、主画面让位时脸也不挪进去` : '这一段没有字幕：小窗可以放到底部（加了字幕再调一次，或者 subReserve 指定）'
  if (unmatched.length) notes.push(`没配上素材、没放的：${unmatched.slice(0, 8).join('、')}（素材库里素材名 / 画面描述都没有这个词：先 inspect_assets 看画面，或者 items 里直接给 asset）`)
  if (unplaced.length) notes.push(`没对上时间、没放的：${unplaced.slice(0, 6).join('；')}`)
  const unseen = library.filter((a) => !savedVisual(a)).length
  if (!itemsArg?.length && unseen) notes.push(`素材库里 ${unseen} 条画面素材还没看过画面：只按素材名配的，准一点就先 inspect_assets 再重做`)
  if (dryRun) {
    return json({
      ok: true,
      dryRun: true,
      visualEdit: false,
      message: `方案：${groups.length} 组、${specs.length} 个细节，${r2(totalSec)} 秒（${how}）。人脸按片段上标的 / 默认位置估的，真做时每组会重新量`,
      画幅: `${W}×${H}`,
      字幕: subLine,
      每组: report,
      ...(notes.length ? { 提醒: notes } : {})
    })
  }

  // ⑨ 素材片段（比这一组的退场多留一点）
  const mats: MatPlace[] = []
  const items: DsItem[] = []
  const planGroups: DsGroup[] = []
  groups.forEach((g, gi) => {
    const id = picks[gi]?.id ?? (DS_DETAIL_ARRS[0] as DsArr).id
    const exitEnd = g.e + Math.round((exitSec(g.items.length) + 0.15) * fps)
    const idx: number[] = []
    g.items.forEach((s) => {
      const it: DsItem = {
        t: ((s.at as number) - F0) / fps,
        ...((s.label !== undefined ? s.label : s.word) ? { lb: (s.label !== undefined ? s.label : (s.word as string)).slice(0, 10) } : {}),
        ...(s.note ? { n: s.note } : {}),
        ...(s.fit ? { fit: s.fit } : {}),
        ...(s.role ? { sl: s.role } : {}),
        ...(s.shape ? { sh: s.shape } : {})
      }
      idx.push(items.length)
      items.push(it)
      const start = s.at as number
      const end = Math.min(F1, Math.max(start + 1, exitEnd))
      const placed = matSegments(s.asset as Asset, start, end, s.inSec, fps)
      mats.push({ item: items.length - 1, group: gi, big: false, asset: s.asset as Asset, start, end, segs: placed.segs, track: 0, ids: [] })
      if (placed.note) notes.push(placed.note)
    })
    const gf = groupFaces[gi]
    planGroups.push({ t: (g.t - F0) / fps, e: (g.e - F0) / fps, ar: id, i: idx, ...(gf?.clipId ? { fb: [gf.crop.x, gf.crop.y, gf.crop.w, gf.crop.h] as [number, number, number, number], fc: gf.clipId } : {}) })
    const a = dsArr(id)
    if (g.full && a && (a.host === 'window' || a.host === 'tiles')) {
      const end = Math.min(F1, exitEnd + Math.round(T * fps))
      const placed = matSegments(g.full, g.t, end, undefined, fps)
      mats.push({ item: -1, group: gi, big: true, asset: g.full, start: g.t, end, segs: placed.segs, track: 0, ids: [] })
    }
  })
  const matTracks = assignMatTracks(mats)
  if (matTracks > 8) notes.push(`同一时间最多 ${matTracks} 个素材在场，素材轨有 ${matTracks} 条：一组细节少一点（gapSec 调小会分成更多组）会清爽些`)

  // ⑩ 改时间线（一次写进去，一步撤销）
  const project = useEditor.getState().project
  if (!sameHost(project0, project, host.clips)) return fail('取景期间工程、主片段或时间线有变化，未写入。请按当前片段重新规划')
  const timeline = getTimeline(project, tl0.id)
  const runsNow = detailRuns(timeline).filter((r) => overlaps(r.fx, F0, F1))
  const removeIds = new Set<string>()
  for (const r of runsNow) {
    removeIds.add(r.fx.id)
    for (const id of r.plan?.cl ?? []) removeIds.add(id)
  }
  const hostNow = host.clips.filter((c) => timeline.clips.some((x) => x.id === c.id))
  if (!hostNow.length) return fail('主画面片段在处理期间被删掉了，没改工程')
  const missingAsset = mats.find((m) => !project.assets.some((a) => a.id === m.asset.id))
  if (missingAsset) return fail(`处理期间素材「${missingAsset.asset.name}」被删掉了，没改工程：再调一次 make_detail_show`)
  const shifted = host.clips.some((c) => {
    const now = timeline.clips.find((x) => x.id === c.id)
    return Boolean(now && (now.startFrame !== c.startFrame || now.inFrame !== c.inFrame || now.outFrame !== c.outFrame))
  })
  if (shifted) return fail('处理期间主画面片段被移动或裁剪过，方案的时间对不上了，没改工程：再调一次 make_detail_show')
  let clips: Clip[] = timeline.clips
    .filter((c) => !removeIds.has(c.id))
    .map((c) => {
      const face = faceFor.get(c.id)
      return face ? { ...c, face } : c
    })
  let tracks: Track[] = timeline.tracks
  if (!tracks.some((t) => t.id === host.trackId)) return fail('主画面那条轨在处理期间被删掉了，没改工程')
  let below = host.trackId
  const matTrackIds: string[] = []
  for (let i = 0; i < matTracks; i += 1) {
    const up = laneAbove(tracks, clips, below, F0, F1)
    if (!up) return fail(`第 ${i + 1} 条素材轨建不出来`)
    tracks = up.tracks
    matTrackIds.push(up.trackId)
    below = up.trackId
  }
  const fxLane = laneAbove(tracks, clips, below, F0, F1)
  if (!fxLane) return fail('细节展示效果轨建不出来')
  tracks = fxLane.tracks
  const fxAsset = ensureEffectAsset(project.assets, DETAIL_SHOW_ID, fps)
  if (!fxAsset) return fail('预览引擎里没有细节展示效果（fx-split-detail-show）')
  const added: Clip[] = []
  for (const m of mats) {
    for (const seg of m.segs) {
      const id = createId('clip')
      m.ids.push(id)
      added.push({
        id,
        assetId: m.asset.id,
        trackId: matTrackIds[m.track] as string,
        startFrame: seg.start,
        inFrame: seg.inFrame,
        outFrame: Math.max(seg.inFrame + 1, seg.outFrame),
        volume: 0,
        opacity: 1,
        ...clipStreamsForAsset(m.asset)
      })
    }
    if (m.big) {
      const g = planGroups[m.group] as DsGroup
      planGroups[m.group] = { ...g, bm: m.ids[0] as string, ...(m.ids.length > 1 ? { bmx: m.ids.slice(1) } : {}) }
    } else {
      const it = items[m.item] as DsItem
      items[m.item] = { ...it, m: m.ids[0] as string, ...(m.ids.length > 1 ? { mx: m.ids.slice(1) } : {}) }
    }
  }
  const plan: DsPlan = { v: 1, it: items, g: planGroups, h: hostNow.map((c) => c.id), ...(added.length ? { cl: added.map((c) => c.id) } : {}), sb }
  // 效果条上手调过的样式参数保留（重做只换方案），这一次给了的覆盖；换了模板时视觉让给新模板
  const base: Record<string, string | number | boolean> = { ...((runsNow[0]?.fx.effect?.params ?? {}) as Record<string, string | number | boolean>) }
  delete base.plan
  if (templateArg) for (const k of ['template', 'look', 'theme', 'bg', 'borderColor']) delete base[k]
  if (lookArg) for (const k of ['theme', 'borderColor']) delete base[k]
  const nums: Array<[string, number, number]> = [
    ['size', 0.6, 1.5],
    ['border', 0, 1],
    ['round', 0, 2.5],
    ['shadow', 0, 1],
    ['zoom', 0.5, 3],
    ['decor', 0, 1]
  ]
  const values: Record<string, string | number | boolean> = {
    ...base,
    plan: encodeDetailShowPlan(plan),
    ...(templateArg && templateArg !== 'none' ? { template: templateArg } : templateArg === 'none' ? { template: '' } : {}),
    ...(lookArg ? { look: lookArg } : {}),
    ...(theme ? { theme } : {}),
    ...(bg ? { bg } : {}),
    ...(borderColor ? { borderColor } : {}),
    ...(typeof args.labels === 'boolean' ? { labels: args.labels } : {}),
    ...(typeof args.lines === 'boolean' ? { lines: args.lines } : {}),
    ...(typeof args.float === 'boolean' ? { float: args.float } : {}),
    ...(typeof args.push === 'boolean' ? { push: args.push } : {}),
    ...(typeof args.filmFx === 'boolean' ? { filmFx: args.filmFx } : {}),
    ...(typeof args.tone === 'boolean' ? { tone: args.tone } : {}),
    ...(transArg !== undefined ? { trans } : {}),
    ...Object.fromEntries(nums.filter(([k]) => num(args[k]) !== undefined).map(([k, lo, hi]) => [k, clamp(num(args[k]) as number, lo, hi)]))
  }
  const fxDef = effectAssetById(DETAIL_SHOW_ID)
  const fxClip: Clip = {
    id: createId('clip'),
    assetId: fxAsset.asset.id,
    trackId: fxLane.trackId,
    startFrame: F0,
    inFrame: 0,
    outFrame: F1 - F0,
    volume: 1,
    opacity: 1,
    hasVideo: true,
    hasAudio: false,
    effect: { id: DETAIL_SHOW_ID, durationFrames: F1 - F0, params: fxDef ? compactEffectParams(fxDef, values) : values }
  }
  clips = [...clips, ...added, fxClip]
  useEditor.setState({ project: { ...mapTimeline(project, timeline.id, (item) => syncTimelineTracks({ ...item, tracks, clips })), assets: fxAsset.assets } })
  useEditor.getState().selectClip(fxClip.id)
  useEditor.getState().setStatus(`细节展示口播：${groups.length} 组、${items.length} 个细节已落到时间线`)

  // ⑪ 报告：轨道、上面会叠住的、抓帧时刻
  const finalTl = getTimeline(useEditor.getState().project, timeline.id)
  const trackName = (id: string): string => finalTl.tracks.find((t) => t.id === id)?.name ?? id
  const fxIdx = finalTl.tracks.findIndex((t) => t.id === fxLane.trackId)
  const isPicTrack = (id: string): boolean => {
    const t = finalTl.tracks.find((x) => x.id === id)
    return Boolean(t && t.kind !== 'audio' && t.kind !== 'subtitle')
  }
  const nameOf = (c: Clip): string => useEditor.getState().project.assets.find((a) => a.id === c.assetId)?.name ?? c.id
  const aboveClips = finalTl.clips.filter((c) => !c.hidden && c.hasVideo && overlaps(c, F0, F1) && isPicTrack(c.trackId) && finalTl.tracks.findIndex((t) => t.id === c.trackId) < fxIdx && finalTl.tracks.findIndex((t) => t.id === c.trackId) >= 0)
  if (aboveClips.length) notes.push(`效果条上面还有 ${aboveClips.length} 段画面（${aboveClips.slice(0, 4).map(nameOf).join('、')}）：会叠在最上层`)
  const caps: number[] = []
  planGroups.slice(0, 8).forEach((g, gi) => {
    const its = g.i.map((i) => items[i] as DsItem)
    const last = its[its.length - 1]?.t ?? g.t
    caps.push(F0 / fps + Math.min(g.e - 0.1, last + 0.9))
    if (gi < 2 && its[0]) caps.push(F0 / fps + its[0].t + 0.22)
  })
  const timesSec = [...new Set(caps.map((t) => r2(Math.min(F1 / fps - 0.05, Math.max(F0 / fps, t)))))].sort((a, b) => a - b).slice(0, 12)
  previewLog.info('agent', '细节展示口播落地', { groups: groups.length, items: items.length, mats: mats.length, tracks: matTracks, replaced: runsNow.length, sec: r2(totalSec) })
  return json({
    ok: true,
    message: `细节展示口播做好了：${groups.length} 组、${items.length} 个细节，${r2(totalSec)} 秒（${r2(F0 / fps)}–${r2(F1 / fps)}；${how}）${runsNow.length ? '，替换了上一次做的' : ''}`,
    样式: `${tpl ? `模板「${tpl.name}」` : '不用模板'}${lookArg ? ` · 样式 ${lookArg}` : tpl ? ` · 样式 ${tpl.look}` : ''}`,
    画幅: `${W}×${H}`,
    字幕: subLine,
    每组: report,
    轨道: {
      主画面: trackName(host.trackId),
      ...(matTrackIds.length ? { 素材: matTrackIds.map(trackName).join(' / ') } : {}),
      细节展示效果: trackName(fxLane.trackId),
      说明: '素材片段是工具按每个细节的时间摆的（同时在场的各占一条轨），别手动挪；视频原声静音'
    },
    抓帧: {
      timesSec,
      看什么: '小窗有没有压到人脸（脸、额头、下巴都不能盖）、人脸是不是还在画面里、小窗里是不是讲到的那个东西、标签字清不清楚、推移 / 遮罩的那一帧主画面是不是在挪'
    },
    怎么改: [
      '换编排：items 里那一组第一个写 arrangement（D12 / O7 / id），或者 arrangement 全部用一个、arrangements 按组轮着用；只要某几类：style:["push","tiles"]',
      '素材不对：items 里给这个细节 asset（list_assets 查 id）；视频从哪一秒开始放给 inSec',
      '分组不对：gapSec 调小（分得更碎）/ 调大（并成一组），或者某个细节写 newGroup:true 另起一组',
      '只改视觉：template / look / theme / size / labels / lines，再调一次（方案会重算），或者 set_packaging_params 改效果条',
      '不要了：mode:"remove"'
    ],
    ...(notes.length ? { 提醒: notes } : {})
  })
}

export async function runDetailShowTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  if (!DETAIL_SHOW_TOOL_NAMES.has(name)) return null
  try {
    return await makeTool(args)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    previewLog.warn('agent', '细节展示口播失败', { tool: name, message })
    return fail(`细节展示口播没做成：${message}`)
  }
}
