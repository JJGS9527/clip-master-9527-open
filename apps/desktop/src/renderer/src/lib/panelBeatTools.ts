/**
 * 几何块遮罩卡点（make_shape_mask_beats）：一组视频 / 图片 + 一首歌 → 下一段画面一块一块地
 * 「淡白 → 纯白 → 露出画面」揭开，块外面是更早的画面，一段接一段。
 *
 * 参考片（tmp-audit/beat-refs/B，Coco 混剪，117.5 BPM，前 5 秒逐帧量；每块最后一帧纯白，白色区域 = 块的准确形状）：
 * - 每块占 1/4 拍（4 帧）：新画面蒙着 ~32% 的白出现两帧，第三帧 ~62%，第四帧纯白，下一帧露出画面；
 * - 前八段：中间框里 4 条竖条（四周一圈还是上一段）→ 内接菱形 4 个三角（四个角还是更早的）→ 4 条横带（整屏）
 *   → **人物剪影**（下一段里的人按自己的轮廓闪出来，1 块）→ 对角 4 个三角**从人后面**换掉背景
 *   → 菱形 4 个三角 → 菱形外 4 个角（这两组合起来才把人盖住）→ …；同一时间常有三段画面在场；
 * - 块一直踩在 1/4 拍的网格上（人物剪影只占 1 块，后面的段跟着往后错 1/4 拍）。
 *
 * 落时间线：每段画面从它第一块开始闪那一刻上轨，到后面的段把它整个盖住为止（按每组块的覆盖范围算），
 * 同时在场的几段各占一条画面轨（一般 3–4 条）；上面一条效果轨放一条 fx-split-panel-beat 盖住整段，
 * 每段用哪组块、每块什么时候闪写进它的隐藏参数 plan。人物剪影那段用 AI 抠像抠出带透明通道的视频（只抠在场的那一截）。
 * 视频原声默认静音；配乐裁到片尾淡出，每段开始的拍点写成配乐上的标记。
 *
 * 画面全在预览引擎里画（splitPanelBeat.ts），预览和导出同一条管线。再调一次 = 整段重做（旧的先删掉），一步撤销。
 */
import {
  assetIdsInFolder,
  clipEndFrame,
  clipStreamsForAsset,
  createId,
  findAssetFolder,
  folderPathLabel,
  getTimeline,
  insertTrackOfKind,
  mapTimeline,
  syncTimelineTracks,
  type Asset,
  type Clip,
  type Project,
  type Timeline,
  type Track
} from '@kb/project-schema'
import {
  PANEL_BEAT_ID,
  PANEL_BEAT_PATTERN_LABELS,
  compactEffectParams,
  decodePanelBeatPlan,
  effectAssetById,
  encodePanelBeatPlan,
  panelBeatPatternFull,
  panelBeatPatternMatte,
  panelBeatPatternSize,
  panelBeatPolys,
  previewLog,
  type PanelBeatPhase
} from '@kb/preview-engine'
import { useEditor } from '../store'
import { resolveVideoMusicArg } from './audioSplit'
import { installedModels } from '../../../shared/apiSettings'
import { applyMattingPreferPreset, withPresetMatteEffect } from './presetMatte'
import type { AgentToolResult } from './agentTools'
import { projectDirFromFile } from './aiMatting'
import { ensureEffectAsset, freeOn, laneAbove, musicBeats, pickMusic } from './colorSplitTools'
import { cvDetectFaces } from './cv/cvClient'

type Raw = Record<string, unknown>

export const PANEL_BEAT_TOOL_NAMES: ReadonlySet<string> = new Set(['make_shape_mask_beats'])

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '')
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined
const r2 = (v: number): number => Math.round(v * 100) / 100
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))

const MARKER_COLOR = '#F472B6'
const VIDEO_KINDS = new Set(['video', 'mixed'])
const PATTERN_ZH = new Map(PANEL_BEAT_PATTERN_LABELS)
/** 一块至少几帧：参考片 4 帧（前两帧淡白、第三帧更白、第四帧纯白），再少就只剩一闪 */
const MIN_BLOCK_FRAMES = 2
/** 人物剪影的位置：轮换表里写 *person 的那一格（这一段有人、能抠才用，不然换成竖条） */
const PERSON_SLOT = '*person'
/**
 * 默认轮换（参考片 B 的前八段，后面接整屏的几组）：
 * 中间框竖条 → 菱形三角 → 横带 → 人物剪影 → 对角三角（从人后面换背景）→ 菱形三角 → 四个角 → 斜条 → 扇形 → …
 */
const REF_CYCLE: readonly string[] = [
  'inset-v',
  'diamond-q',
  'bands-h',
  PERSON_SLOT,
  'diag-x',
  'diamond-q',
  'corners',
  'slant',
  'fan',
  'inset-v:x',
  'diamond-q:r',
  'bands-h:y',
  PERSON_SLOT,
  'diag-x:x',
  'diamond-q',
  'corners:r',
  'quads',
  'strips-v:x',
  'diamond',
  'slash'
]
/**
 * 「丰富」轮换（默认）：骨架和参考片一样 —— 先两组不盖满的（几段画面同时在场）、再一组整屏，
 * 人物剪影后面接一组整屏的从人后面换背景，再用两组互补的（圆里四块 + 圆外四角 / 菱形 + 四个角）把人盖住；
 * 中间换着用百叶窗、棋盘格、圆环、回字框、箭头条、碎片这些。大多 4 块一组，正好一拍。
 */
const RICH_CYCLE: readonly string[] = [
  'windows',
  'circle-q',
  'blinds-h',
  PERSON_SLOT,
  'pinwheel',
  'circle-q',
  'circle-out',
  'checker',
  'chevron',
  'iris',
  'inset-h',
  'frames',
  PERSON_SLOT,
  'diag-x:x',
  'diamond-q',
  'corners:r',
  'shards',
  'windows:r',
  'blinds-v',
  'zigzag',
  'cross',
  'mosaic',
  'diag-bands:x',
  'strips-mid',
  'circle-q:r',
  'iris:r',
  'bands-mid',
  'clock8',
  'chevron:x',
  'fan',
  'slant',
  'quads'
]
/** 「随机」：从这些整屏的里打乱挑（人物位、人后面换背景、把人盖住的那几格按丰富轮换的骨架不动） */
const RANDOM_POOL: readonly string[] = [
  'strips-v', 'bands-h', 'fan', 'slant', 'quads', 'diag-x', 'blinds-h', 'blinds-v', 'strips-mid', 'bands-mid', 'checker', 'mosaic',
  'pinwheel', 'clock8', 'iris', 'iris:r', 'frames', 'frames:r', 'chevron', 'chevron:x', 'zigzag', 'shards', 'cross', 'diag-bands', 'diag-bands:x'
]
type Look = 'ref' | 'rich' | 'random'
const LOOK_ZH: Record<Look, string> = { ref: '参考片原样', rich: '丰富（默认）', random: '随机' }

/** 按 look 出轮换表（随机：丰富轮换里整屏的那些格子打乱换成池子里的，其余骨架不动） */
function cycleFor(look: Look): string[] {
  if (look === 'ref') return [...REF_CYCLE]
  if (look === 'rich') return [...RICH_CYCLE]
  const pool = [...RANDOM_POOL]
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
      ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  let n = 0
  return RICH_CYCLE.map((p, i) => {
    // 人物位、人后面那格、不盖满的几格（几段同时在场 / 把人盖住）都留着
    if (p === PERSON_SLOT || RICH_CYCLE[i - 1] === PERSON_SLOT || !panelBeatPatternFull(p)) return p
    const pick = pool[n % pool.length]
    n += 1
    return pick
  })
}
/** 人物剪影：脸至少这么宽（占画面宽）才算「画面里有个人」；人太小剪影看不出是人 */
const PERSON_FACE_MIN_W = 0.09
/** 一次最多做几段人物剪影（每段要抠像，CPU 上十几秒） */
const PERSON_MAX = 2

const assetOf = (project: Project, clip: Clip): Asset | undefined => project.assets.find((a) => a.id === clip.assetId)

function byRef(project: Project, ref: string): Asset | undefined {
  return project.assets.find((a) => a.id === ref) ?? project.assets.find((a) => a.name === ref) ?? project.assets.find((a) => a.path === ref)
}

const isPicture = (a: Asset): boolean => a.kind === 'video' || a.kind === 'image'

type PickedClip = { asset: Asset; inSec?: number; pattern?: string }

/** 素材三种给法：clips 点名（可带入点 / 块的样子）/ folder 一个文件夹 / 都不给 = 素材库里全部视频和图片（抠好的透明素材不算） */
function pickClips(args: Raw): { ok: true; clips: PickedClip[]; from: string } | { ok: false; result: AgentToolResult } {
  const project = useEditor.getState().project
  const list = Array.isArray(args.clips) ? (args.clips as unknown[]) : Array.isArray(args.assetIds) ? (args.assetIds as unknown[]) : null
  if (list && list.length) {
    const errors: string[] = []
    const out: PickedClip[] = []
    list.forEach((item, k) => {
      const o = item && typeof item === 'object' && !Array.isArray(item) ? (item as Raw) : { asset: item }
      const ref = str(o.asset) || str(o.assetId) || str(o.id)
      if (!ref) {
        errors.push(`第 ${k + 1} 段：要给 asset（素材 id）`)
        return
      }
      const asset = byRef(project, ref)
      if (!asset) {
        errors.push(`第 ${k + 1} 段：素材库里没有「${ref}」（list_assets 查 id）`)
        return
      }
      if (!isPicture(asset)) {
        errors.push(`第 ${k + 1} 段：「${asset.name}」是${asset.kind === 'audio' ? '音频' : asset.kind}，这里要视频或图片`)
        return
      }
      const pattern = str(o.pattern)
      if (pattern && pattern !== 'person' && !panelBeatPatternSize(pattern)) {
        errors.push(`第 ${k + 1} 段：没有「${pattern}」这种块（可选 ${PANEL_BEAT_PATTERN_LABELS.map(([v]) => v).join(' / ')}）`)
        return
      }
      const inSec = num(o.inSec ?? o.startSec)
      out.push({ asset, ...(inSec !== undefined ? { inSec: Math.max(0, inSec) } : {}), ...(pattern ? { pattern } : {}) })
    })
    if (errors.length) return { ok: false, result: fail(`素材有 ${errors.length} 处问题，一段都没处理`, { 问题: errors.slice(0, 12) }) }
    return { ok: true, clips: out, from: `点名的 ${out.length} 段` }
  }
  const folderRef = str(args.folder)
  let pics = project.assets.filter((a) => isPicture(a) && !a.alpha)
  let from = `素材库里全部 ${pics.length} 个视频 / 图片`
  if (folderRef) {
    const folder = findAssetFolder(project.folders, folderRef)
    if (!folder) {
      return { ok: false, result: fail(`没有素材文件夹「${folderRef}」`, { 有这些: (project.folders ?? []).map((f) => folderPathLabel(project.folders, f.id)).slice(0, 30) }) }
    }
    const inside = new Set(assetIdsInFolder(project.assets, project.folders, folder.id))
    pics = pics.filter((a) => inside.has(a.id))
    from = `文件夹「${folderPathLabel(project.folders, folder.id)}」里的 ${pics.length} 个视频 / 图片`
  }
  if (!pics.length) {
    return { ok: false, result: fail(folderRef ? `文件夹「${folderRef}」里没有视频或图片` : '素材库里没有视频或图片：先导入（import_media），或者 clips 点名') }
  }
  return { ok: true, clips: pics.map((asset) => ({ asset })), from }
}

/** 上一次做的那一段：工具落的 fx-split-panel-beat 效果条（plan 里记着放了哪些画面片段） */
type Previous = { fx: Clip[]; shots: Clip[]; start: number; end: number; trackIds: string[] }

function previousRun(timeline: Timeline): Previous | null {
  const fx = timeline.clips.filter((c) => c.effect?.id === PANEL_BEAT_ID && (decodePanelBeatPlan(c.effect.params?.plan)?.c?.length ?? 0) > 0)
  if (!fx.length) return null
  const ids = new Set(fx.flatMap((c) => decodePanelBeatPlan(c.effect?.params?.plan)?.c ?? []))
  const shots = timeline.clips.filter((c) => ids.has(c.id))
  const idx = new Map(timeline.tracks.map((t, i) => [t.id, i]))
  // 从下往上（轨道表里序号大 = 在下面）
  const trackIds = [...new Set(shots.map((c) => c.trackId))].sort((a, b) => (idx.get(b) ?? 0) - (idx.get(a) ?? 0))
  return { fx, shots, start: Math.min(...fx.map((c) => c.startFrame)), end: Math.max(...fx.map(clipEndFrame)), trackIds }
}

// ── 人物剪影：找人、抠像 ─────────────────────────────────────────────

/** 本机能用的视频抠像：MODNet 优先（剪影只要轮廓，快得多），没有再用 BiRefNet；现扫一遍模型目录 */
async function mattingEffect(): Promise<'fx-modnet' | 'fx-birefnet' | null> {
  const listed = await window.desktop.listApiModels('matting').catch(() => null)
  const settings = listed?.models?.length ? null : await window.desktop.getApiSettings().catch(() => null)
  const models = listed?.models?.length ? listed.models : settings?.providers.matting?.models ?? []
  const ids = installedModels(models).map((m) => m.id.toLowerCase())
  if (ids.some((id) => id.includes('modnet'))) return 'fx-modnet'
  if (ids.some((id) => id.includes('birefnet'))) return 'fx-birefnet'
  // 没装模型：时间线上的角色主播自带透明版，照样能「抠」（见 presetMatte.ts）
  return withPresetMatteEffect(null)
}

/** 这一刻（素材时间）画面里最大那张脸的宽（占画面宽），没有人脸 0 */
async function faceWidthAt(asset: Asset, sec: number): Promise<number> {
  try {
    if (asset.kind === 'image') {
      const r = await window.desktop.detectFaces(asset.path)
      return r.ok && r.faces.length ? Math.max(...r.faces.map((f) => f.w)) : 0
    }
    const faces = await cvDetectFaces(window.desktop.toMediaUrl(asset.path), sec)
    const good = faces.filter((f) => f.score >= 0.6)
    return good.length ? Math.max(...good.map((f) => f.w)) : 0
  } catch {
    return 0
  }
}

/** 抠好的（按素材 + 入出点缓存）：同一次会话里重做不重抠 */
const matteCache = new Map<string, Asset>()

type MatteResult = { asset: Asset; ms: number; cached: boolean } | { error: string }

/** 抠一段：视频用 AI 抠像出带透明通道的 WebM（只抠 inFrame 起 frames 帧）；图片用人像抠图出透明 PNG */
async function cutPerson(effectId: 'fx-modnet' | 'fx-birefnet', asset: Asset, inFrame: number, frames: number, fps: number): Promise<MatteResult> {
  const key = `${effectId}|${asset.path}|${asset.kind === 'image' ? 0 : inFrame}|${asset.kind === 'image' ? 0 : frames}|${fps}`
  const hit = matteCache.get(key)
  if (hit) return { asset: hit, ms: 0, cached: true }
  const t0 = performance.now()
  if (asset.kind === 'image') {
    const r = await window.desktop.cutoutCoverImage({ path: asset.path, mode: 'person' }).catch((e: unknown) => ({ ok: false as const, message: String(e) }))
    if (!r.ok) return { error: 'message' in r ? String(r.message) : '人像抠图没做成' }
    const out: Asset = {
      id: createId('asset'),
      path: r.path,
      name: `${asset.name} 人物剪影`,
      kind: 'image',
      durationSec: asset.durationSec,
      durationFrames: asset.durationFrames,
      width: r.width,
      height: r.height,
      hasAudio: false,
      alpha: true
    }
    matteCache.set(key, out)
    return { asset: out, ms: performance.now() - t0, cached: false }
  }
  // 角色主播自带透明版的直接用透明版（人像模型认不出水果 / 方块人），其余照常跑模型（见 presetMatte.ts）
  const res = await applyMattingPreferPreset({
    effectId,
    sourcePath: asset.path,
    startSec: inFrame / fps,
    durationSec: frames / fps,
    fps,
    projectDir: projectDirFromFile(useEditor.getState().projectFilePath),
    sourceName: asset.name,
    hasAudio: false
  })
    .catch((e: unknown) => ({ ok: false, message: e instanceof Error ? e.message : String(e), asset: undefined }))
  if (!res.ok || !res.asset) return { error: res.message || '抠像没做成' }
  const a = res.asset
  const out: Asset = {
    id: createId('asset'),
    path: a.path,
    name: `${asset.name} 人物剪影`,
    kind: 'video',
    durationSec: a.durationSec,
    // 抠像按工程帧率出片；按秒折成工程帧数，免得帧率钳制（8–30）带来的出入
    durationFrames: Math.max(1, Math.round(a.durationSec * fps)),
    ...(a.width ? { width: a.width } : {}),
    ...(a.height ? { height: a.height } : {}),
    ...(a.nativeFps ? { nativeFps: a.nativeFps } : {}),
    hasAudio: false,
    alpha: true
  }
  matteCache.set(key, out)
  while (matteCache.size > 24) matteCache.delete(matteCache.keys().next().value as string)
  return { asset: out, ms: performance.now() - t0, cached: false }
}

// ── 排时间、算覆盖、分轨 ───────────────────────────────────────────

type Shot = {
  picked: PickedClip
  /** 第几次用这个素材（同一条视频用几次，入点就往后挪几次） */
  use: number
  uses: number
  /** clips 里这一项第一次出场（点名的 inSec 只管这一次；shots 比素材多、轮回来的那几次自动挑入点） */
  first: boolean
  pattern: string
  /** 画在上一段下面（人后面换背景） */
  under: boolean
  /** 在 1/4 拍网格上第几格开始（第一段是 0） */
  slot: number
  /** 帧号（时间线绝对帧）：开始闪 / 每块开始闪 / 揭完 / 被后面盖住（片段结束） */
  start: number
  blocks: number[]
  reveal: number
  end: number
  track: number
  inFrame: number
  outFrame: number
  /** 人物剪影：抠好的透明素材（落地时换上） */
  matte?: Asset
  note?: string
}

/** 覆盖网格：32 × 18 格，按格心判断在不在块里（格心错开一点点，免得正好落在两块的公共边上谁都不算） */
const GX = 32
const GY = 18
const maskCache = new Map<string, Uint8Array>()

/** ar = 画面宽高比（圆、四扇窗、马赛克这些块按比例出形状，覆盖要按工程的比例算） */
function coverMask(spec: string, ar = 16 / 9): Uint8Array {
  const key = `${spec}|${ar.toFixed(3)}`
  const hit = maskCache.get(key)
  if (hit) return hit
  const m = new Uint8Array(GX * GY)
  if (spec === 'full') m.fill(1)
  else if (!panelBeatPatternMatte(spec)) {
    const polys = panelBeatPolys(spec, ar, 1)
    for (let j = 0; j < GY; j += 1) {
      for (let i = 0; i < GX; i += 1) {
        const x = ((i + 0.5) / GX + 0.0013) * ar
        const y = (j + 0.5) / GY + 0.0017
        if (polys.some((poly) => inPoly(x, y, poly))) m[j * GX + i] = 1
      }
    }
  }
  maskCache.set(key, m)
  return m
}

function inPoly(x: number, y: number, poly: Array<[number, number]>): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi) inside = !inside
  }
  return inside
}

/** 层序：第 i 段在 i；画在上一段下面的在 i − 1.5（夹在 i − 2 和 i − 1 之间） */
const zOf = (s: Shot, i: number): number => (s.under ? i - 1.5 : i)

/**
 * 每段什么时候被后面完全盖住：按揭完的先后，把它上面（层序更高）的各组块的覆盖范围叠起来，
 * 盖满它自己露出来的那块（人物剪影按整屏算，抠出来的轮廓事先不知道）就是它下轨的时刻。
 * 一直没盖满的就到片尾。
 */
function coverEnds(shots: Shot[], fend: number, ar: number): void {
  for (let i = 0; i < shots.length; i += 1) {
    const s = shots[i]
    const own = panelBeatPatternMatte(s.pattern) ? coverMask('full') : coverMask(s.pattern, ar)
    const covered = new Uint8Array(GX * GY)
    let end = fend
    for (let j = i + 1; j < shots.length; j += 1) {
      if (zOf(shots[j], j) <= zOf(s, i)) continue
      const m = coverMask(shots[j].pattern, ar)
      for (let c = 0; c < m.length; c += 1) if (m[c]) covered[c] = 1
      let all = true
      for (let c = 0; c < own.length; c += 1) {
        if (own[c] && !covered[c]) {
          all = false
          break
        }
      }
      if (all) {
        end = shots[j].reveal
        break
      }
    }
    s.end = Math.max(s.reveal + 1, s.start + 1, end)
  }
}

/** 同时在场的几段各占一条轨：按开始先后，放进第一条已经空出来的轨，都占着就加一条 */
function assignTracks(shots: Shot[]): number {
  const busy: number[] = []
  for (const s of shots) {
    let t = busy.findIndex((until) => until <= s.start)
    if (t < 0) {
      busy.push(0)
      t = busy.length - 1
    }
    s.track = t
    busy[t] = s.end
  }
  return busy.length
}

/** 「名字:标记」说成人话 */
function nameOfPattern(spec: string): string {
  if (spec === 'full') return '直接整屏'
  const [name, flags = ''] = spec.split(':')
  const dir = [flags.includes('x') ? '左右翻' : '', flags.includes('y') ? '上下翻' : '', flags.includes('r') ? '倒序' : ''].filter(Boolean).join('、')
  return `${PATTERN_ZH.get(name) ?? name}${dir ? `（${dir}）` : ''}`
}

async function makeTool(args: Raw): Promise<AgentToolResult> {
  const picked = pickClips(args)
  if (!picked.ok) return picked.result
  // music 点名的是一条带声音的视频：先把它的音轨分成音频素材（必须在读工程快照之前，新素材才在快照里）
  const videoMusic = await resolveVideoMusicArg(args)
  if (videoMusic.error) return fail(videoMusic.error)
  const project0 = useEditor.getState().project
  const timeline0 = getTimeline(project0)
  const fps = Math.max(1, project0.fps)
  const ar = Math.max(1, project0.width) / Math.max(1, project0.height)
  const notes: string[] = []
  if (videoMusic.note) notes.push(videoMusic.note)
  const dryRun = args.dryRun === true
  const keepAudio = args.keepAudio === true

  // ① 配乐和拍点
  const music = pickMusic(args, project0, timeline0)
  if ('error' in music) return fail(music.error, music.extra)
  if (music.note) notes.push(music.note)
  const beats = await musicBeats(music.asset, num(args.bpm))
  if ('error' in beats) return fail(beats.error)
  const beatSec = beats.beatSec > 0 ? beats.beatSec : 0.5
  // 每块多长：参考片 1/4 拍（117.5 BPM 下 4 帧）；拍子快到一拍不到 0.33 秒（多半测成了倍速）就按两拍算一组（每块 1/2 拍）
  const L = clamp(Math.round(num(args.beatsPerShot) ?? (beatSec < 0.33 ? 2 : 1)), 1, 8)
  const slotsPerBeat = 4 / L
  const H = clamp(Math.round(num(args.holdBeats) ?? 0), 0, 8)
  const holdSlots = Math.round(H * slotsPerBeat)
  const introBeats = clamp(num(args.introBeats) ?? 1, 0.25, 32)
  const introSlots = Math.max(1, Math.round(introBeats * slotsPerBeat))
  const tailSec = clamp(num(args.tailSec) ?? 2, 0.5, 10)
  const cycleArg = Array.isArray(args.patterns)
    ? (args.patterns as unknown[]).map(str).filter((p) => p === 'person' || p === PERSON_SLOT || panelBeatPatternSize(p) > 0)
    : []
  if (Array.isArray(args.patterns) && cycleArg.length < (args.patterns as unknown[]).length) {
    notes.push(`patterns 里有不认识的块，已跳过（可选 ${PANEL_BEAT_PATTERN_LABELS.map(([v]) => v).join(' / ')}）`)
  }
  const lookArg = str(args.look)
  const look: Look = lookArg === 'ref' || lookArg === 'random' ? lookArg : 'rich'
  if (lookArg && lookArg !== look) notes.push(`look 只有 ref / rich / random，「${lookArg}」按 rich 做了`)
  const cycle = (cycleArg.length ? cycleArg : cycleFor(look)).map((p) => (p === 'person' ? PERSON_SLOT : p))
  const personsArg = args.persons === false ? 0 : num(args.persons)
  const personMax = personsArg !== undefined ? clamp(Math.round(personsArg), 0, 8) : PERSON_MAX

  // ② 一共几段：默认一个素材一段；shots 比素材多就轮着用（同一条视频每次取后面一截）
  const wantShots = clamp(Math.round(num(args.shots) ?? picked.clips.length), 2, 400)
  const seq: PickedClip[] = Array.from({ length: wantShots }, (_, i) => picked.clips[i % picked.clips.length])

  // ③ 时间：拍点换到时间线上，再细分成 1/4 拍的网格
  const prev = previousRun(timeline0)
  const startArg = num(args.startSec)
  const prevIds = new Set(prev?.shots.map((c) => c.id) ?? [])
  const pictureEnd = timeline0.clips
    .filter((c) => {
      const a = assetOf(project0, c)
      return Boolean(a && c.hasVideo && isPicture(a) && !prevIds.has(c.id))
    })
    .reduce((m, c) => Math.max(m, clipEndFrame(c)), 0)
  const frameT = (t: number): number => Math.max(0, Math.round(t * fps)) / fps
  let T0: number
  let musicIn: number
  let grid: number[]
  if (music.clip) {
    const c = music.clip
    const cStart = c.startFrame / fps
    const cIn = c.inFrame / fps
    T0 = frameT(startArg ?? (prev ? prev.start / fps : cStart))
    musicIn = cIn
    grid = beats.beats.filter((b) => b >= cIn).map((t) => cStart + (t - cIn))
  } else {
    // 新放：入点对在声音开始后的第一个强拍上，第一段画面和第一拍一起出来
    const skip = num(args.musicStartSec) ?? Math.max(0, beats.soundStart - 0.02)
    const downbeat = beats.bars.find((b) => b >= skip - 0.01) ?? beats.beats.find((b) => b >= skip - 0.01) ?? skip
    musicIn = frameT(downbeat)
    T0 = frameT(startArg ?? (prev ? prev.start / fps : pictureEnd / fps))
    const base = T0
    const mIn = musicIn
    grid = beats.beats.filter((b) => b >= mIn - 1e-3).map((t) => base + (t - mIn))
  }
  const steps = [T0, ...grid.filter((t) => t > T0 + 0.12)]
  // 拍点不够长：往后按平均拍长补（歌比画面短的那一截没有音乐，会提醒）
  const stepAt = (i: number): number => (i < steps.length ? steps[i] : steps[steps.length - 1] + (i - steps.length + 1) * beatSec)
  /** 第 pos 拍（可以是小数）在时间线上的秒：相邻两拍之间线性插 */
  const beatAt = (pos: number): number => {
    const i = Math.floor(pos)
    const a = stepAt(i)
    return a + (stepAt(i + 1) - a) * (pos - i)
  }
  const slotTime = (s: number): number => beatAt(s / slotsPerBeat)
  const frameOf = (t: number): number => Math.max(0, Math.round(t * fps))
  const musicEndTl = music.clip ? Infinity : T0 + Math.max(0, beats.duration - musicIn)
  const effect = personMax > 0 ? await mattingEffect() : null

  /**
   * 排一遍：块的样子 → 每段在网格上的位置 → 帧号 → 被盖住的时刻 → 分轨 → 入点。
   * persons = 定成人物剪影的那几段（第几段）；其余的人物位换成竖条。
   */
  const plan = (persons: ReadonlySet<number>): { shots: Shot[]; tracks: number; fend: number; personSlots: number[] } => {
    const shots: Shot[] = []
    const personSlots: number[] = []
    const useCount = new Map<string, number>()
    const usesOf = new Map<string, number>()
    for (const p of seq) usesOf.set(p.asset.id, (usesOf.get(p.asset.id) ?? 0) + 1)
    const seen = new Set<PickedClip>()
    let ci = 0
    let underNext = false
    let slot = 0
    for (let k = 0; k < seq.length; k += 1) {
      const p = seq[k]
      const use = useCount.get(p.asset.id) ?? 0
      useCount.set(p.asset.id, use + 1)
      const first = !seen.has(p)
      seen.add(p)
      let pattern: string
      let under = false
      if (k === 0) pattern = 'full'
      else if (p.pattern === 'person') {
        // 点名要人物剪影的那段：和轮换表里的人物位一样，有人、能抠才做
        personSlots.push(k)
        pattern = persons.has(k) ? 'person' : 'strips-v'
      } else if (p.pattern) pattern = p.pattern
      else {
        const want = cycle[ci % cycle.length]
        ci += 1
        if (want === PERSON_SLOT) {
          personSlots.push(k)
          pattern = persons.has(k) ? 'person' : 'strips-v'
        } else pattern = want
      }
      if (underNext && pattern !== 'person') {
        // 人后面换背景：要整屏的一组（轮换表里接在人物后面的就是对角三角）
        if (!panelBeatPatternFull(pattern)) pattern = 'diag-x'
        under = true
      }
      underNext = pattern === 'person'
      // 最后一段要整屏收尾：不留半截上一段，也不让人物剪影悬在最后
      if (k === seq.length - 1 && k > 0 && (!panelBeatPatternFull(pattern) || pattern === 'person')) pattern = 'bands-h'
      const n = pattern === 'full' ? 0 : panelBeatPatternSize(pattern)
      const start = Math.max(frameOf(slotTime(slot)), k ? shots[k - 1].start + 1 : 0)
      const blocks: number[] = []
      for (let j = 0; j < n; j += 1) {
        const f = frameOf(slotTime(slot + j))
        blocks.push(Math.max(f, j ? blocks[j - 1] + MIN_BLOCK_FRAMES : start))
      }
      const reveal = n ? Math.max(blocks[n - 1] + MIN_BLOCK_FRAMES, frameOf(slotTime(slot + n))) : start
      shots.push({ picked: p, use, uses: usesOf.get(p.asset.id) ?? 1, first, pattern, under, slot, start, blocks, reveal, end: 0, track: 0, inFrame: 0, outFrame: 0 })
      slot += k === 0 ? introSlots : n + holdSlots
    }
    // 片尾：最后一段揭完再停 tailSec（取整到拍）
    const last = shots[shots.length - 1]
    const lastPos = (last.slot + (shots.length > 1 ? panelBeatPatternSize(last.pattern) : introSlots)) / slotsPerBeat
    const fend = Math.max(last.reveal + 1, frameOf(beatAt(Math.ceil(lastPos - 1e-6) + Math.max(1, Math.ceil(tailSec / beatSec - 1e-6)))))
    coverEnds(shots, fend, ar)
    last.end = fend
    const tracks = assignTracks(shots)
    // 入点：视频按「这是第几次用它」在整条里错开取（点名了 inSec 就从那里起）；不够长的从头放到底
    for (const s of shots) {
      const len = s.end - s.start
      const a = s.picked.asset
      if (a.kind === 'image') {
        s.inFrame = 0
        s.outFrame = len
        continue
      }
      const total = Math.max(1, a.durationFrames || Math.round((a.durationSec || 0) * fps))
      if (total <= len) {
        s.inFrame = 0
        s.outFrame = total
        s.note = `「${a.name}」只有 ${r2(total / fps)} 秒，比这一段在场的时间（${r2(len / fps)} 秒）短：放到底，后面露底色`
        continue
      }
      const room = total - len
      let inF: number
      // 点名的入点：clips 里每一项第一次出场都按它给的（同一条视频点名几次、各给各的入点也行）
      if (s.picked.inSec !== undefined && s.first) inF = Math.round(s.picked.inSec * fps)
      else if (s.uses <= 1) inF = Math.round(room * 0.3)
      else inF = Math.round(room * (0.08 + (0.84 * s.use) / Math.max(1, s.uses - 1)))
      s.inFrame = clamp(inF, 0, room)
      s.outFrame = s.inFrame + len
    }
    return { shots, tracks, fend, personSlots }
  }

  // 歌能放下几段
  let draft = plan(new Set())
  while (seq.length > 2 && draft.fend / fps > musicEndTl + 0.05) {
    seq.length -= 1
    draft = plan(new Set())
  }
  if (seq.length < wantShots) {
    notes.push(`歌只够 ${seq.length} 段，后面 ${wantShots - seq.length} 段没放：少放几段、beatsPerShot 调小，或者换一首长一点的歌`)
  }

  // ④ 人物剪影：轮到人物位的那几段，画面里有人（脸够大）、本机能抠，才做剪影；最多 PERSON_MAX 段
  const persons = new Set<number>()
  const personNotes: string[] = []
  if (personMax > 0 && !effect && draft.personSlots.length) {
    notes.push('本机没装 AI 抠像模型，人物剪影那几段换成了竖条（install_model provider:"matting" modelId:"modnet-preview"，约 25 MB）')
  }
  if (effect) {
    for (const k of draft.personSlots) {
      if (persons.size >= personMax) break
      const s = draft.shots[k]
      const a = s.picked.asset
      // 后面还要有「人后面换背景 + 两组把人盖住」的位置
      if (k > seq.length - 4) {
        if (seq[k].pattern === 'person') personNotes.push(`第 ${k + 1} 段离片尾太近（后面要留三段：换背景、再把人盖住），人物剪影换成竖条`)
        continue
      }
      if (a.kind === 'image' && effect !== 'fx-birefnet') {
        personNotes.push(`第 ${k + 1} 段是图片：图片的人像抠图要 BiRefNet Portrait 模型，没装，换成竖条`)
        continue
      }
      const mid = a.kind === 'image' ? 0 : (s.inFrame + Math.min(s.outFrame - s.inFrame, Math.round(0.6 * fps)) / 2) / fps
      const w = await faceWidthAt(a, mid)
      if (w >= PERSON_FACE_MIN_W) persons.add(k)
      else personNotes.push(`第 ${k + 1} 段「${a.name}」${w > 0 ? `人脸太小（宽 ${Math.round(w * 100)}%）` : '没认出人脸'}，人物剪影换成竖条`)
    }
  }
  let final = persons.size ? plan(persons) : draft
  // 抠像（只抠这一段在场的那一截）；抠不出来的换成整屏一块，节奏不变
  let mattingMs = 0
  const matted: Asset[] = []
  if (persons.size && !dryRun && effect) {
    for (const k of persons) {
      const s = final.shots[k]
      const r = await cutPerson(effect, s.picked.asset, s.inFrame, s.outFrame - s.inFrame, fps)
      if ('error' in r) {
        s.pattern = 'flash'
        personNotes.push(`第 ${k + 1} 段抠像没做成（${r.error}），换成整屏一块闪白`)
        const next = final.shots[k + 1]
        if (next) next.under = false
        continue
      }
      mattingMs += r.ms
      s.matte = r.asset
      if (!r.cached) matted.push(r.asset)
      else if (!useEditor.getState().project.assets.some((x) => x.id === r.asset.id)) matted.push(r.asset)
    }
    // 换成整屏一块的那几段：覆盖关系变了，重算下轨时刻和分轨（帧号不变）
    if (final.shots.some((s) => s.pattern === 'flash')) {
      coverEnds(final.shots, final.fend, ar)
      final.shots[final.shots.length - 1].end = final.fend
      final = { ...final, tracks: assignTracks(final.shots) }
    }
  }
  notes.push(...personNotes)
  const shots = final.shots
  const F0 = shots[0].start
  const Fend = final.fend
  const totalSec = (Fend - F0) / fps
  const perShot = shots.map((s, k) => ({
    第几段: k + 1,
    素材: s.picked.asset.name,
    ...(s.picked.asset.kind === 'video' ? { 入点秒: r2(s.inFrame / fps) } : {}),
    开始秒: r2(s.start / fps),
    在场秒: r2((s.end - s.start) / fps),
    块: `${nameOfPattern(s.pattern)}${s.under ? '，画在上一段人物后面' : ''}`,
    ...(s.blocks.length ? { 每块: `${s.blocks.length} 块 × ${r2((s.reveal - s.start) / s.blocks.length / fps)} 秒` } : {}),
    ...(s.matte ? { 抠像: s.matte.name } : {}),
    ...(s.note ? { 提醒: s.note } : {})
  }))
  for (const s of shots) if (s.note) notes.push(s.note)
  const personCount = shots.filter((s) => s.pattern === 'person').length
  const summary = {
    音乐: `${music.asset.name}（${beats.source}，${music.clip ? '用时间线上那一段' : `从 ${r2(musicIn)} 秒的强拍进`}）`,
    节奏:
      `一拍 ≈ ${r2(beatSec)} 秒，每块 ${L === 1 ? '1/4' : `${L}/4`} 拍 ≈ ${r2((L * beatSec) / 4)} 秒：淡白 → 纯白 → 露出画面；` +
      `第一段整屏 ${r2(introSlots / slotsPerBeat)} 拍，之后一组块（多半 4 块）一段${H ? `，揭完停 ${H} 拍` : ''}`,
    总长: `${r2(totalSec)} 秒（${r2(F0 / fps)}–${r2(Fend / fps)}），${shots.length} 段，同时在场最多 ${final.tracks} 段`,
    块的轮换: cycleArg.length ? `按 patterns 给的 ${cycleArg.length} 组轮` : LOOK_ZH[look],
    人物剪影: personCount ? `${personCount} 段（${effect === 'fx-modnet' ? 'MODNet' : 'BiRefNet'} 抠像${mattingMs ? `，用时 ${r2(mattingMs / 1000)} 秒` : ''}）` : '没有'
  }
  // 抓帧：前几段正在闪（第一块刚出来、第三块淡白、最后一块纯白）+ 人物剪影纯白那一帧 + 人后面换背景的中间
  const captures = (() => {
    const out: number[] = []
    const at = (f: number): number => r2(f / fps)
    for (const s of shots.slice(1, 4)) {
      if (!s.blocks.length) continue
      out.push(at(s.blocks[0] + 1))
      if (s.blocks.length >= 3) out.push(at(s.blocks[2] + 1))
    }
    const pk = shots.findIndex((s) => s.pattern === 'person')
    if (pk > 0) {
      out.push(at(shots[pk].reveal - 1))
      const u = shots[pk + 1]
      if (u?.blocks.length >= 3) out.push(at(u.blocks[2] + 1))
      const after = shots[pk + 2]
      if (after?.blocks.length) out.push(at(after.reveal - 1))
    }
    return [...new Set(out)].slice(0, 8)
  })()

  if (dryRun) {
    return json({
      ok: true,
      dryRun: true,
      message: `只是方案，工程没动：${summary.总长}${persons.size ? `；人物剪影 ${persons.size} 段（落地时才抠像）` : ''}`,
      ...summary,
      每段: perShot.slice(0, 60),
      ...(notes.length ? { 提醒: notes } : {})
    })
  }

  // ⑤ 改时间线（一次写进去，一步撤销）
  const musicLane = music.clip ? '' : useEditor.getState().ensureAudioTrack('music', F0, Fend, timeline0.id)
  const project = useEditor.getState().project
  const timeline = getTimeline(project, timeline0.id)
  const prevNow = previousRun(timeline)
  const removed = new Set([...(prevNow?.fx ?? []), ...(prevNow?.shots ?? [])].map((c) => c.id))
  let clips = timeline.clips.filter((c) => !removed.has(c.id))
  let tracks: Track[] = timeline.tracks
  // 最下面那条画面轨：上次那条（还在、没锁、这段空着）> 最下面一条这段空着的画面轨 > 新建；往上一条条接（需要几条接几条）
  const lowestPrev = prevNow?.trackIds[0]
  let lowerId =
    lowestPrev && tracks.some((t) => t.id === lowestPrev && !t.locked) && freeOn(clips, lowestPrev, F0, Fend) ? lowestPrev : ''
  if (!lowerId) {
    const lanes = [...tracks].reverse().filter((t) => VIDEO_KINDS.has(t.kind) && !t.locked)
    lowerId = lanes.find((t) => freeOn(clips, t.id, F0, Fend))?.id ?? ''
  }
  if (!lowerId) {
    const inserted = insertTrackOfKind(tracks, 'video')
    tracks = inserted.tracks
    lowerId = inserted.track.id
  }
  const laneIds = [lowerId]
  for (let t = 1; t < final.tracks; t += 1) {
    const up = laneAbove(tracks, clips, laneIds[t - 1], F0, Fend)
    if (!up) return fail(`第 ${t + 1} 条画面轨建不出来`)
    tracks = up.tracks
    laneIds.push(up.trackId)
  }
  const fxLane = laneAbove(tracks, clips, laneIds[laneIds.length - 1], F0, Fend)
  if (!fxLane) return fail('效果轨建不出来')
  tracks = fxLane.tracks
  let assets = project.assets
  const fxAsset = ensureEffectAsset(assets, PANEL_BEAT_ID, fps)
  if (!fxAsset) return fail('预览引擎里没有几何块遮罩卡点效果（fx-split-panel-beat）')
  assets = fxAsset.assets
  for (const m of matted) if (!assets.some((a) => a.id === m.id)) assets = [...assets, m]
  const added: Clip[] = []
  const shotIds: string[] = []
  for (const s of shots) {
    const a = s.matte ?? s.picked.asset
    const id = createId('clip')
    shotIds.push(id)
    // 人物剪影换成抠好的那一截（从它自己的第 0 帧起）
    const inFrame = s.matte ? 0 : s.inFrame
    const outFrame = s.matte ? Math.min(s.end - s.start, s.matte.kind === 'image' ? s.end - s.start : s.matte.durationFrames) : s.outFrame
    added.push({
      id,
      assetId: a.id,
      trackId: laneIds[s.track],
      startFrame: s.start,
      inFrame,
      outFrame: Math.max(inFrame + 1, outFrame),
      // 混剪只听配乐：视频原声默认静音（keepAudio:true 保留）
      volume: keepAudio && !s.matte ? 1 : 0,
      opacity: 1,
      ...clipStreamsForAsset(a)
    })
  }
  const phases: PanelBeatPhase[] = shots.map((s) => {
    const t = (s.start - F0) / fps
    if (!s.blocks.length) return { t, p: 'full' }
    return { t, p: s.pattern, k: s.blocks.map((f) => (f - s.start) / fps), e: (s.reveal - s.start) / fps, ...(s.under ? { u: true } : {}) }
  })
  const fxDef = effectAssetById(PANEL_BEAT_ID)
  const flash = num(args.flash)
  const fit = str(args.fit) === 'contain' ? 'contain' : ''
  const values = {
    plan: encodePanelBeatPlan({ v: 2, ph: phases, c: shotIds }),
    ...(flash !== undefined ? { flash: clamp(flash, 0, 1) } : {}),
    ...(fit ? { fit } : {})
  } as Record<string, number | string | boolean>
  const fxClip: Clip = {
    id: createId('clip'),
    assetId: fxAsset.asset.id,
    trackId: fxLane.trackId,
    startFrame: F0,
    inFrame: 0,
    outFrame: Fend - F0,
    volume: 1,
    opacity: 1,
    hasVideo: true,
    hasAudio: false,
    effect: { id: PANEL_BEAT_ID, durationFrames: Fend - F0, params: fxDef ? compactEffectParams(fxDef, values) : values }
  }
  clips = [...clips, ...added, fxClip]

  // 配乐：裁到片尾、淡出；每段开始的拍点写成配乐上的标记
  const cuts = shots.map((s) => s.start)
  const lastShot = shots[shots.length - 1]
  const fadeFrames = Math.max(2, Math.round(Math.min(1.5, (Fend - lastShot.reveal) / fps) * fps))
  let musicNote = ''
  if (music.clip) {
    const c = clips.find((x) => x.id === music.clip?.id)
    const track = tracks.find((t) => t.id === c?.trackId)
    if (c && track && !track.locked) {
      const wantOut = c.inFrame + (Fend - c.startFrame)
      const maxOut = Math.max(c.outFrame, music.asset.durationFrames || c.outFrame)
      const outFrame = clamp(wantOut, c.inFrame + 1, maxOut)
      const markers = cuts.filter((f) => f >= c.startFrame && f < c.startFrame + (outFrame - c.inFrame)).map((f) => ({ frame: f - c.startFrame, color: MARKER_COLOR }))
      const audio = { speed: 1, pitch: 0, pan: 0, fadeInFrames: 0, ...(c.audio ?? {}), fadeOutFrames: fadeFrames }
      clips = clips.map((x) => (x.id === c.id ? { ...x, outFrame, markers, audio } : x))
      musicNote = outFrame < c.outFrame ? '时间线上的配乐裁到片尾、淡出' : outFrame > c.outFrame ? '时间线上的配乐拉长到片尾、淡出' : '配乐正好到片尾、淡出'
      if (wantOut > maxOut) notes.push('配乐比画面短：最后一段没有音乐')
    } else musicNote = '配乐那条轨锁着，没动它（拍点照样按它算）'
  } else {
    const inFrame = Math.round(musicIn * fps)
    const outFrame = Math.min(music.asset.durationFrames || Number.MAX_SAFE_INTEGER, inFrame + (Fend - F0))
    const markers = cuts.filter((f) => f >= F0 && f < F0 + (outFrame - inFrame)).map((f) => ({ frame: f - F0, color: MARKER_COLOR }))
    clips = [
      ...clips,
      {
        id: createId('clip'),
        assetId: music.asset.id,
        trackId: musicLane,
        startFrame: F0,
        inFrame,
        outFrame,
        volume: 1,
        opacity: 1,
        hasVideo: false,
        hasAudio: true,
        markers,
        audio: { speed: 1, pitch: 0, pan: 0, fadeInFrames: 0, fadeOutFrames: fadeFrames }
      }
    ]
    musicNote = `配乐放在 ${r2(F0 / fps)} 秒，从歌的第 ${r2(musicIn)} 秒（强拍）进，片尾淡出`
  }
  useEditor.setState({
    project: { ...mapTimeline(project, timeline.id, (item) => syncTimelineTracks({ ...item, tracks, clips })), assets }
  })
  useEditor.getState().selectClip(fxClip.id)
  const finalTl = getTimeline(useEditor.getState().project, timeline.id)
  const trackName = (id: string): string => finalTl.tracks.find((t) => t.id === id)?.name ?? id
  previewLog.info('agent', '几何块遮罩卡点落地', {
    shots: shots.length,
    L,
    H,
    tracks: final.tracks,
    persons: personCount,
    mattingMs: Math.round(mattingMs),
    bpm: beats.bpm,
    totalSec: r2(totalSec),
    removed: removed.size
  })
  return json({
    ok: true,
    message:
      `几何块遮罩卡点做好了：${shots.length} 段画面，第一段整屏出来，之后每段用一组几何块闪白揭开（块外面是更早的画面）` +
      `${personCount ? `，其中 ${personCount} 段是人物剪影（人站在前面，下一段从人后面换背景）` : ''}，${summary.总长}` +
      `${prevNow ? `（替换了上一次做的 ${prevNow.shots.length} 段）` : ''}`,
    ...summary,
    配乐: musicNote,
    原声: keepAudio ? '视频原声保留' : '视频原声静音（混剪只听配乐；keepAudio:true 保留）',
    轨道: {
      画面: `${laneIds.map(trackName).join(' / ')}（同时在场的几段各占一条，按覆盖情况上下轨）`,
      遮罩卡点效果: trackName(fxLane.trackId),
      说明: '效果条上面轨道的图片 / 视频（台标、角标）照常叠在最上层，不会被收进遮罩卡点'
    },
    每段: perShot.slice(0, 60),
    抓帧: {
      timesSec: captures,
      看什么:
        '块是不是一块块闪出来（淡白 → 纯白 → 露出画面）、中间框 / 菱形外面是不是更早的画面、人物剪影是不是人的轮廓、换背景时人是不是站在最前面、块的边干不干净、主体有没有被裁掉'
    },
    怎么改:
      '整段重做：再调 make_shape_mask_beats（旧的会先删掉）。换某段的块：clips 里给那段 pattern（"person" = 人物剪影）；换轮换顺序：patterns；不要人物剪影：persons:0；' +
      '慢一点：beatsPerShot:2 或 holdBeats:1；某段换入点：clips 里给那段 inSec；闪白淡一点：flash（0–1）；竖屏素材不想裁：fit:"contain"。效果条上也能直接改闪白强度 / 闪光颜色 / 适配（set_packaging_params）',
    ...(notes.length ? { 提醒: notes } : {})
  })
}

/** agentTools 分派进来：不是这组工具返回 null */
export async function runPanelBeatTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  if (!PANEL_BEAT_TOOL_NAMES.has(name)) return null
  try {
    return await makeTool(args)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    previewLog.warn('agent', '几何块遮罩卡点失败', { tool: name, message })
    return fail(`几何块遮罩卡点没做成：${message}`)
  }
}
