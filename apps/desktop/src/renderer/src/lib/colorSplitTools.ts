/**
 * 色彩分割遮罩卡点（analyze_color_split / make_color_split_beats）：一组图片 + 一首歌 → 每张图上几组遮罩，
 * 遮罩里原色、外面黑白，按拍点一组组切换，每张图最后一拍整张恢复原色，再切下一张。
 *
 * - analyze_color_split（只读）：本地分割每张图（colorSplit/regions.ts），候选区域编号画在拼图上回给模型挑；
 * - make_color_split_beats：拍点（musicFit.analyzeMusic，测不出稳定节拍退回起音检测）→ 每张图按
 *   「开头黑白 1 份 + 每组遮罩 1 份（成组逐个亮的那组 2–3 份）+ 最后 1 份原图」×「每份几个网格（整拍；≤ 100 BPM 时半拍）」占时间 →
 *   图片片段铺在一条画面轨上，紧贴上面一条效果轨放 fx-color-split（遮罩 + 切换时间 + 逐个点亮时间写进参数），
 *   画幅比例不同时再上面一条放 fx-transform 铺满（裁切窗口按遮罩位置挑，挑不出来就留黑边）；配乐裁到片尾淡出，拍点写成配乐上的标记。
 *
 * 默认口径来自参考片逐帧拆解（tmp-audit/color-split-reference/，484 帧）：
 * - 黑白底压暗：遮罩外的亮度约是原图的 0.3–0.5 倍（拟合 brightness≈0.42、contrast≈1.1），彩色那一处才跳出来；
 * - 7 张里 5 张开头先整张黑白一拍，下一拍才亮第一处；
 * - 一排灯笼 / 一排拱门 / 一丛叶子是一个一个亮的（约每 1/4 拍一个，踩音乐的起音），亮过的留着；
 * - 每组 0.2–0.45 秒（143 BPM 下一拍一组），一张图 1.4–2 秒；测出来 ≤ 100 BPM（快歌常被测成半速）就按半拍切，一组仍在 0.3–0.4 秒；
 *   逐个亮的那组 0.9–1.1 秒；最后一张用颜色从遮罩往外扩散收尾（0.3 秒铺满）。
 *
 * 遮罩的边：分析图只有长边 480，落地前按原图分辨率把每个候选区域的边贴到物体真实的边上（refineStates → colorSplit/refine.ts）。
 *
 * 画面全在预览引擎里画（fxColorSplit.ts），预览和导出同一条管线。再调一次 = 整段重做（旧的图片 / 效果条先删掉），一步撤销。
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
  insertTrackRelative,
  mapTimeline,
  syncTimelineTracks,
  type Asset,
  type Clip,
  type Project,
  type Timeline,
  type Track
} from '@kb/project-schema'
import {
  COLOR_SPLIT_BUILDS,
  COLOR_SPLIT_EDGES,
  COLOR_SPLIT_FINALE_ANIMS,
  COLOR_SPLIT_FINALES,
  COLOR_SPLIT_ID,
  COLOR_SPLIT_SWITCHES,
  compactEffectParams,
  effectAssetById,
  effectPath,
  encodeColorSplitBeats,
  encodeColorSplitMasks,
  encodeColorSplitReveal,
  previewLog,
  type ColorSplitShape
} from '@kb/preview-engine'
import { toolEditor as useEditor } from '../store'
import { resolveVideoMusicArg } from './audioSplit'
import { completeRegion, cutObjectInBox, recutObject, samAvailable, samObjectProposer } from './colorSplit/objectSeg'
import type { AgentImagePart } from '../../../shared/agentChat'
import type { AgentToolResult } from './agentTools'
import {
  analyzeColorSplitImage,
  refineColorSplitShapes,
  renderStatesSheet,
  suggestStates,
  type ColorSplitAnalysis,
  type RefineShapesResult,
  type RegionCandidate
} from './colorSplit/regions'
import { analyzeMusic } from './musicFit'
import { yieldToUi } from './uiYield'

type Raw = Record<string, unknown>

export const COLOR_SPLIT_TOOL_NAMES: ReadonlySet<string> = new Set(['analyze_color_split', 'make_color_split_beats'])

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '')
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined
const r2 = (v: number): number => Math.round(v * 100) / 100
const r4 = (v: number): number => Math.round(v * 10000) / 10000
const pct = (v: number): string => `${Math.round(v * 1000) / 10}%`
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))

/** 每页几张拼图（一次回给模型的图别太多） */
const PAGE = 6
/**
 * 一组遮罩至少停多久（秒）：短于这个看不清是哪里亮了。
 * 参考片里一组最短 0.17–0.23 秒、一般 0.4 秒（143 BPM 一拍一组）；原来的 0.42 会让 143 BPM 退成两拍一组，比参考片慢一倍。
 */
const MIN_STATE_SEC = 0.3
/**
 * 拍长到这个（秒，≈ 100 BPM 以下）就按半拍切：参考片一组 ≈ 0.42 秒（143 BPM 一拍一组）。
 * 节拍跟踪常把快歌测成半速（STAY 172 BPM 测成 86、一拍 0.7 秒），一拍一组就比参考片慢一倍多；半拍正好 0.3–0.4 秒。
 */
const HALF_BEAT_FROM_SEC = 0.6
/** 逐个点亮的那组：参考片 0.9–1.1 秒；两份不到这个就给三份（不然 8 波挤在 0.5 秒里） */
const CASCADE_GROUP_SEC = 0.8
const MARKER_COLOR = '#22D3EE'
/** 一组里至少几个形状才逐个点亮（两个就一起亮） */
const CASCADE_MIN = 3
/** 逐个点亮最多分几波（40 扇窗户也只亮 8 下，几个一起） */
const CASCADE_MAX_WAVES = 8

/**
 * 黑白底的样子。moody = 参考片口径（去色 + 提一点对比 + 压到原亮度的 0.45 倍，彩色那一处才跳出来）；
 * plain = 只去色、亮度不动（原来的默认）。
 */
const LOOKS: Record<'moody' | 'plain', { gray: number; dim: number; contrast: number }> = {
  moody: { gray: 1, dim: 0.55, contrast: 1.1 },
  plain: { gray: 1, dim: 0, contrast: 1 }
}

const BUILD_OPTIONS: Array<[string, string]> = [['auto', '自动'], ...COLOR_SPLIT_BUILDS]
/** 工具层的回原图方式：auto = 最后一张颜色从遮罩扩散出去，其余直接切回原图 */
const FINALE_OPTIONS: Array<[string, string]> = COLOR_SPLIT_FINALE_ANIMS
const FINALE_ZH: Record<string, string> = { cut: '直接切回原图', fade: '淡入原色', spread: '颜色从遮罩向外扩散', wipe: '斜向擦开' }

// ── 找素材 ────────────────────────────────────────────────────────────

const assetOf = (project: Project, clip: Clip): Asset | undefined => project.assets.find((a) => a.id === clip.assetId)

function byRef(project: Project, ref: string): Asset | undefined {
  return project.assets.find((a) => a.id === ref) ?? project.assets.find((a) => a.name === ref) ?? project.assets.find((a) => a.path === ref)
}

type PickedImage = { asset: Asset; spec?: unknown[]; build?: string; finale?: string }

/** 图片三种给法：images 点名（可带每张的 masks）/ folder 一个文件夹 / 都不给 = 素材库里全部图片。视频一律拒收 */
function pickImages(args: Raw): { ok: true; images: PickedImage[]; from: string } | { ok: false; result: AgentToolResult } {
  const project = useEditor.getState().project
  const list = Array.isArray(args.images) ? (args.images as unknown[]) : Array.isArray(args.assetIds) ? (args.assetIds as unknown[]) : null
  if (list && list.length) {
    const errors: string[] = []
    const out: PickedImage[] = []
    list.forEach((item, k) => {
      const o = item && typeof item === 'object' && !Array.isArray(item) ? (item as Raw) : { asset: item }
      const ref = str(o.asset) || str(o.assetId) || str(o.id)
      if (!ref) {
        errors.push(`第 ${k + 1} 张：要给 asset（素材 id）`)
        return
      }
      const asset = byRef(project, ref)
      if (!asset) {
        errors.push(`第 ${k + 1} 张：素材库里没有「${ref}」（list_assets 查 id）`)
        return
      }
      if (asset.kind !== 'image') {
        errors.push(`第 ${k + 1} 张：「${asset.name}」是${asset.kind === 'video' ? '视频' : asset.kind}，色彩分割卡点只收图片（视频先截一帧存成图片）`)
        return
      }
      const masks = o.masks ?? o.states
      out.push({
        asset,
        spec: Array.isArray(masks) ? masks : masks !== undefined && masks !== null && masks !== '' ? [masks] : undefined,
        ...(str(o.build) ? { build: str(o.build) } : {}),
        ...(str(o.finale ?? o.finaleAnim) ? { finale: str(o.finale ?? o.finaleAnim) } : {})
      })
    })
    if (errors.length) return { ok: false, result: fail(`图片有 ${errors.length} 处问题，一张都没处理`, { 问题: errors.slice(0, 12) }) }
    return { ok: true, images: out, from: `点名的 ${out.length} 张` }
  }
  const folderRef = str(args.folder)
  let images = project.assets.filter((a) => a.kind === 'image')
  let from = `素材库里全部 ${images.length} 张图片`
  if (folderRef) {
    const folder = findAssetFolder(project.folders, folderRef)
    if (!folder) {
      return {
        ok: false,
        result: fail(`没有素材文件夹「${folderRef}」`, { 有这些: (project.folders ?? []).map((f) => folderPathLabel(project.folders, f.id)).slice(0, 30) })
      }
    }
    const inside = new Set(assetIdsInFolder(project.assets, project.folders, folder.id))
    const videos = project.assets.filter((a) => inside.has(a.id) && a.kind === 'video').length
    images = images.filter((a) => inside.has(a.id))
    from = `文件夹「${folderPathLabel(project.folders, folder.id)}」里的 ${images.length} 张图片${videos ? `（另有 ${videos} 个视频，不支持，跳过）` : ''}`
  }
  if (!images.length) {
    return {
      ok: false,
      result: fail(folderRef ? `文件夹「${folderRef}」里没有图片` : '素材库里没有图片：先导入图片（import_media），或者 images 点名', {
        怎么办: 'images:["素材 id", …]；或 folder:"文件夹名"'
      })
    }
  }
  return { ok: true, images: images.map((asset) => ({ asset })), from }
}

// ── 候选 → 形状 ───────────────────────────────────────────────────────

function whereOf(box: [number, number, number, number]): string {
  const cx = (box[0] + box[2]) / 2
  const cy = (box[1] + box[3]) / 2
  const h = cx < 0.36 ? '左' : cx > 0.64 ? '右' : '中'
  const v = cy < 0.36 ? '上' : cy > 0.64 ? '下' : '中'
  if (h === '中' && v === '中') return '正中'
  if (v === '中') return h === '左' ? '左侧' : '右侧'
  if (h === '中') return v === '上' ? '上方' : '下方'
  return `${h}${v}`
}

const KIND_ZH: Record<RegionCandidate['kind'], string> = {
  region: '区域',
  group: '一组相似小块（逐个点亮）',
  split: '沿画面主线切开的半边（几何遮罩，方块编号）',
  fallback: '居中补的形状'
}

function brief(c: RegionCandidate): Raw {
  return {
    编号: c.no,
    是:
      c.by === 'sam'
        ? c.kind === 'group'
          ? '一组相似小块（逐个点亮），每块都是智能抠像沿轮廓找出的完整物体'
          : '完整物体（智能抠像沿轮廓找出来的）'
        : KIND_ZH[c.kind],
    颜色: c.color,
    形状: c.shape,
    位置: c.kind === 'split' && c.at ? whereOf([c.at[0], c.at[1], c.at[0], c.at[1]]) : whereOf(c.box),
    占比: pct(c.area),
    框: c.box.map((v) => Math.round(v * 1000) / 10)
  }
}

/**
 * split = 这一组里有沿主线切开的半边；group = 来自一组相似小块；
 * objects = 模型「按物体切」框的那几个（shape 是先占位的椭圆，落地前换成智能抠像切出来的轮廓，见 objectStates）
 */
type State = {
  shapes: ColorSplitShape[]
  label: string
  box: [number, number, number, number]
  nos: number[]
  split?: boolean
  group?: boolean
  objects?: Array<{ box: [number, number, number, number]; shape: ColorSplitShape; name: string }>
}

/** asked 问了几次；cut = 模型框的物体切出来了；found = 分析时找到的物体在原图上重切了；completed = 颜色区域补全成了整个物体 */
type ObjectTally = { asked: number; cut: number; found: number; completed: number; sam: boolean }

/**
 * 按物体切（智能抠像 SAM，装了才有）：
 * - 模型框的物体（objects）：框 → 整个物体的轮廓；切不出来保留占位椭圆；
 * - 程序找的颜色区域：问 SAM 它属于哪个完整物体，补全被光影切开的局部（半个南瓜 → 整个南瓜）；补出来不合理就保留原区域。
 * 斜切半边、居中补的形状是几何遮罩，不动。返回新的几组和「SAM 切出来的形状」（这些不再修边：边已经贴着物体了）。
 */
async function objectStates(
  asset: Asset,
  an: ColorSplitAnalysis,
  states: State[],
  tally: ObjectTally
): Promise<{ states: State[]; samShapes: Set<ColorSplitShape> }> {
  const samShapes = new Set<ColorSplitShape>()
  if (!tally.sam) return { states, samShapes }
  const aspect = an.width / Math.max(1, an.height)
  const geometric = new Set(an.candidates.filter((c) => c.kind === 'split' || c.kind === 'fallback').flatMap((c) => c.shapes))
  const objectShapes = new Map<ColorSplitShape, [number, number, number, number]>()
  for (const st of states) for (const o of st.objects ?? []) objectShapes.set(o.shape, o.box)
  // 分析时智能抠像自己找到的物体：记着是在哪个点上问出来的，这里在原图上按同一个点再切一遍
  const samSeeds = new Map<ColorSplitShape, [number, number]>()
  for (const c of an.candidates) {
    if (c.by !== 'sam' || !c.seeds) continue
    c.shapes.forEach((sh, i) => {
      const seed = c.seeds?.[i]
      if (seed) samSeeds.set(sh, seed)
    })
  }
  const replaced = new Map<ColorSplitShape, ColorSplitShape>()
  // 一张图最多问 28 次（第一次要算整张图的特征，之后每次几十毫秒）
  let budget = 28
  for (const shape of [...new Set(states.flatMap((st) => st.shapes))]) {
    if (budget <= 0) break
    if (geometric.has(shape)) continue
    const box = objectShapes.get(shape)
    const seed = samSeeds.get(shape)
    budget -= 1
    tally.asked += 1
    const next = box
      ? await cutObjectInBox(asset.path, aspect, box)
      : seed
        ? await recutObject(asset.path, aspect, seed, shape)
        : await completeRegion(asset.path, aspect, shape)
    // 没切出来 / 没对上：分析时的轮廓照用（物体的是 SAM 在分析图上给的），后面照常修边
    if (!next) continue
    replaced.set(shape, next)
    samShapes.add(next)
    if (box) tally.cut += 1
    else if (seed) tally.found += 1
    else tally.completed += 1
  }
  if (!replaced.size) return { states, samShapes }
  return {
    samShapes,
    states: states.map((st) => {
      if (!st.shapes.some((sh) => replaced.has(sh))) return st
      const shapes = st.shapes.map((sh) => replaced.get(sh) ?? sh)
      return { ...st, shapes, box: shapesBox(shapes) }
    })
  }
}

function shapesBox(shapes: ColorSplitShape[]): [number, number, number, number] {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const sh of shapes) {
    if (sh.t === 'poly') {
      for (let i = 0; i + 1 < sh.p.length; i += 2) {
        x0 = Math.min(x0, sh.p[i])
        x1 = Math.max(x1, sh.p[i])
        y0 = Math.min(y0, sh.p[i + 1])
        y1 = Math.max(y1, sh.p[i + 1])
      }
    } else {
      x0 = Math.min(x0, sh.b[0])
      y0 = Math.min(y0, sh.b[1])
      x1 = Math.max(x1, sh.b[2])
      y1 = Math.max(y1, sh.b[3])
    }
  }
  return Number.isFinite(x0) ? [x0, y0, x1, y1] : [0, 0, 1, 1]
}

/** 候选编号 → 一组遮罩 */
function stateOfNos(nos: number[], cands: RegionCandidate[]): State | { error: string } {
  const shapes: ColorSplitShape[] = []
  const labels: string[] = []
  let split = false
  let group = false
  for (const no of nos) {
    const c = cands.find((x) => x.no === no)
    if (!c) return { error: `没有候选 ${no}（这张图的候选是 ${cands.map((x) => x.no).join('、') || '无'}）` }
    shapes.push(...c.shapes)
    if (c.kind === 'split') split = true
    if (c.kind === 'group') group = true
    labels.push(`${no} ${c.color}${c.kind === 'group' ? `${c.count ?? c.shapes.length}块` : c.shape}`)
  }
  if (!shapes.length) return { error: '空的一组' }
  return { shapes, label: labels.join(' + '), box: shapesBox(shapes), nos: [...nos], ...(split ? { split } : {}), ...(group ? { group } : {}) }
}

type EdgeTally = { polys: number; refined: number; ms: number; failed: number }

/**
 * 修边：候选区域的形状在原图分辨率上贴到真实的边（regions.ts 的 refineColorSplitShapes，算法见 colorSplit/refine.ts）。
 * 多边形和分析时拟合成矩形 / 椭圆的区域都修；斜切半边、补的居中形状是几何形状，自己框的矩形 / 椭圆没有原本的轮廓，都不动。
 * 颜色分不开的那几个保留原形状；读图失败就照用原形状（记一笔，不挡落地）。
 */
async function refineStates(
  path: string,
  an: ColorSplitAnalysis,
  states: State[],
  tally: EdgeTally,
  /** 智能抠像切出来的形状：边已经贴着物体了，不再修 */
  skip?: Set<ColorSplitShape>
): Promise<State[]> {
  const geometric = new Set(an.candidates.filter((c) => c.kind === 'split' || c.kind === 'fallback').flatMap((c) => c.shapes))
  const todo = [...new Set(states.flatMap((st) => st.shapes))].filter((sh) => !geometric.has(sh) && !skip?.has(sh))
  if (!todo.length) return states
  let r: RefineShapesResult
  try {
    r = await refineColorSplitShapes(path, todo)
  } catch {
    tally.failed += 1
    return states
  }
  tally.polys += r.polys
  tally.refined += r.refined
  tally.ms += r.ms
  if (!r.map.size) return states
  return states.map((st) => {
    if (!st.shapes.some((sh) => r.map.has(sh))) return st
    const shapes = st.shapes.map((sh) => r.map.get(sh) ?? sh)
    return { ...st, shapes, box: shapesBox(shapes) }
  })
}

/**
 * 模型给的一组遮罩：候选编号（3）、几个编号一起亮（[1,2] 或 "1+2"）、或者自己框（{box:[x0,y0,x1,y1], shape:"ellipse"|"rect"}，
 * 框按 0–100 的百分比或 0–1 都认）。
 */
function parseState(raw: unknown, cands: RegionCandidate[]): State | { error: string } {
  if (typeof raw === 'number') return stateOfNos([Math.round(raw)], cands)
  if (typeof raw === 'string') {
    const nos = raw
      .split(/[+＋,，、\s]+/)
      .map((s) => Number(s))
      .filter((n) => Number.isFinite(n))
    return nos.length ? stateOfNos(nos.map(Math.round), cands) : { error: `看不懂「${raw}」：写候选编号，比如 3 或 "1+2"` }
  }
  if (Array.isArray(raw)) {
    const shapes: ColorSplitShape[] = []
    const labels: string[] = []
    const nos: number[] = []
    const objects: NonNullable<State['objects']> = []
    let split = false
    let group = false
    for (const part of raw) {
      const one = parseState(part, cands)
      if ('error' in one) return one
      shapes.push(...one.shapes)
      labels.push(one.label)
      nos.push(...one.nos)
      objects.push(...(one.objects ?? []))
      split ||= Boolean(one.split)
      group ||= Boolean(one.group)
    }
    return shapes.length
      ? {
        shapes,
        label: labels.join(' + '),
        box: shapesBox(shapes),
        nos,
        ...(split ? { split } : {}),
        ...(group ? { group } : {}),
        ...(objects.length ? { objects } : {})
      }
      : { error: '空的一组' }
  }
  if (raw && typeof raw === 'object') {
    const o = raw as Raw
    const nos = o.candidates ?? o.no ?? o.nos
    if (nos !== undefined) return parseState(nos, cands)
    const box = Array.isArray(o.box) ? (o.box as unknown[]).map(num) : null
    if (!box || box.length !== 4 || box.some((v) => v === undefined)) return { error: '自己框的要写 box:[左, 上, 右, 下]（0–100 的百分比）' }
    let [a, b, c, d] = box as number[]
    if (Math.max(Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(d)) > 1.5) {
      a /= 100
      b /= 100
      c /= 100
      d /= 100
    }
    const bb: [number, number, number, number] = [clamp(Math.min(a, c), 0, 1), clamp(Math.min(b, d), 0, 1), clamp(Math.max(a, c), 0, 1), clamp(Math.max(b, d), 0, 1)]
    if (bb[2] - bb[0] < 0.01 || bb[3] - bb[1] < 0.01) return { error: 'box 太小了（至少 1% 宽高）' }
    // 按物体切：先占一个椭圆，落地前由智能抠像沿物体轮廓切（没装 SAM 就用这个椭圆）
    if (o.object !== undefined && o.object !== false && o.object !== null) {
      const name = typeof o.object === 'string' && o.object.trim() ? o.object.trim().slice(0, 20) : '物体'
      const shape: ColorSplitShape = { t: 'ellipse', b: bb.map(r4) as typeof bb }
      return { shapes: [shape], label: `按物体切的「${name}」`, box: bb, nos: [], objects: [{ box: bb, shape, name }] }
    }
    const kind = str(o.shape).toLowerCase()
    const rect = kind === 'rect' || kind === 'box' || kind === '矩形' || kind === 'square'
    const shape: ColorSplitShape = rect ? { t: 'rect', b: bb.map(r4) as typeof bb, r: clamp(num(o.round) ?? 0.06, 0, 0.5) } : { t: 'ellipse', b: bb.map(r4) as typeof bb }
    return { shapes: [shape], label: `自己框的${rect ? '矩形' : '椭圆'}`, box: bb, nos: [] }
  }
  return { error: `看不懂这一组：${JSON.stringify(raw)?.slice(0, 60)}` }
}

// ── 画幅：铺满时挑裁切窗口 ────────────────────────────────────────────

type Framing = { mode: 'cover' | 'contain'; scale: number; x: number; y: number; crop: number; kept: State[]; dropped: string[] }

/** 遮罩框在裁切窗口里露出多少（0..1） */
function visibleFrac(box: [number, number, number, number], win: [number, number, number, number]): number {
  const area = Math.max(1e-6, (box[2] - box[0]) * (box[3] - box[1]))
  const ix = Math.max(0, Math.min(box[2], win[2]) - Math.max(box[0], win[0]))
  const iy = Math.max(0, Math.min(box[3], win[3]) - Math.max(box[1], win[1]))
  return (ix * iy) / area
}

/**
 * 铺满（cover）：fx-transform 放大 max(a/p, p/a) 倍（contain → cover，见 project-schema/aspectFill.ts），
 * 裁切窗口沿多出来的那一边滑：挑让各组遮罩露得最全的位置（同分取居中）。露不到一半的那组丢掉；
 * 丢完不够 minKeep 组就退回留黑边（contain），不裁掉要亮的地方。
 */
function planFraming(iw: number, ih: number, W: number, H: number, states: State[], fit: 'cover' | 'contain', minKeep: number): Framing {
  const contain: Framing = { mode: 'contain', scale: 1, x: 0, y: 0, crop: 0, kept: states, dropped: [] }
  if (fit === 'contain' || iw <= 0 || ih <= 0) return contain
  const a = iw / ih
  const p = W / H
  if (Math.abs(a - p) / p < 0.01) return { ...contain, mode: 'cover' }
  const s = Math.max(a / p, p / a)
  const wide = a > p
  const span = 1 / s
  let best = 0.5
  let bestScore = -Infinity
  for (let i = 0; i <= 50; i += 1) {
    const c = span / 2 + ((1 - span) * i) / 50
    const win: [number, number, number, number] = wide ? [c - span / 2, 0, c + span / 2, 1] : [0, c - span / 2, 1, c + span / 2]
    const score = states.reduce((sum, st) => sum + Math.min(1, visibleFrac(st.box, win) / 0.85), 0) - Math.abs(c - 0.5) * 0.05
    if (score > bestScore + 1e-9) {
      bestScore = score
      best = c
    }
  }
  const win: [number, number, number, number] = wide ? [best - span / 2, 0, best + span / 2, 1] : [0, best - span / 2, 1, best + span / 2]
  const kept = states.filter((st) => visibleFrac(st.box, win) >= 0.5)
  const dropped = states.filter((st) => !kept.includes(st)).map((st) => st.label)
  if (kept.length < Math.min(minKeep, states.length)) return contain
  return {
    mode: 'cover',
    scale: r4(s),
    x: wide ? r4(-(best - 0.5) * s) : 0,
    y: wide ? 0 : r4(-(best - 0.5) * s),
    crop: r2((1 - 1 / s) * 100),
    kept,
    dropped
  }
}

// ── 配乐 / 拍点 ───────────────────────────────────────────────────────

export function isMusicLike(asset: Asset | undefined): boolean {
  // 合成的配音 / 音效不当配乐
  return Boolean(asset && asset.kind === 'audio' && asset.durationSec >= 12 && asset.synthesized !== 'tts' && asset.synthesized !== 'sfx')
}

export type MusicPick = { asset: Asset; clip: Clip | null; note?: string }

/** 配乐：music 点名 > 时间线上已有的配乐 > 素材库里唯一的一首 */
export function pickMusic(args: Raw, project: Project, timeline: Timeline): MusicPick | { error: string; extra?: Raw } {
  const audioAssets = project.assets.filter((a) => a.kind === 'audio')
  const ref = str(args.music)
  const clipOf = (asset: Asset): Clip | null =>
    timeline.clips.filter((c) => c.assetId === asset.id && c.hasAudio && !c.hasVideo).sort((x, y) => x.startFrame - y.startFrame)[0] ?? null
  if (ref) {
    // 点名的是时间线上的片段 id（日志里模型把 clip_25497e02 当 music 传过来）：用那段的素材和那一段本身
    const namedClip = timeline.clips.find((c) => c.id === ref)
    if (namedClip) {
      const clipAsset = assetOf(project, namedClip)
      if (clipAsset?.kind === 'audio') return { asset: clipAsset, clip: namedClip.hasAudio && !namedClip.hasVideo ? namedClip : clipOf(clipAsset) }
      return {
        error: clipAsset
          ? `「${ref}」是时间线上的${clipAsset.kind === 'video' ? '视频' : clipAsset.kind}片段（素材「${clipAsset.name}」）。歌在视频里就把 music 换成素材 id「${clipAsset.id}」，会自动把音轨分离成音频素材`
          : `「${ref}」是时间线上的片段，但它的素材已经不在素材库里`
      }
    }
    const asset = byRef(project, ref) ?? audioAssets.find((a) => a.name.includes(ref))
    if (!asset) return { error: `素材库里没有音乐「${ref}」（music 传音频素材的 id 或名字；歌在视频里就传那条视频的 id）`, extra: { 有这些音频: audioAssets.map((a) => `${a.id} ${a.name}`).slice(0, 12) } }
    if (asset.kind !== 'audio') return { error: `「${asset.name}」不是音频${asset.kind === 'video' ? '：它是视频，先 separate_audio 把音轨导出成音频素材再点名' : ''}` }
    return { asset, clip: clipOf(asset) }
  }
  const musicTracks = new Set(timeline.tracks.filter((t) => t.kind === 'audio' && t.role === 'music').map((t) => t.id))
  const onTimeline = timeline.clips
    .filter((c) => c.hasAudio && !c.hasVideo && isMusicLike(assetOf(project, c)))
    .sort((x, y) => Number(musicTracks.has(y.trackId)) - Number(musicTracks.has(x.trackId)) || y.outFrame - y.inFrame - (x.outFrame - x.inFrame))
  if (onTimeline.length) {
    const clip = onTimeline[0]
    const asset = assetOf(project, clip) as Asset
    return { asset, clip, note: `用的是时间线上已有的配乐「${asset.name}」` }
  }
  const songs = audioAssets.filter(isMusicLike)
  if (songs.length === 1) return { asset: songs[0], clip: null, note: `用的是素材库里唯一的一首「${songs[0].name}」` }
  if (!songs.length) {
    // 歌常常装在视频里（下载的 MV / 抖音原声）：把带声音的长视频列出来，让模型直接点名，工具会自动分离音轨
    const videoSongs = project.assets
      .filter((a) => a.kind === 'video' && a.hasAudio && a.durationSec >= 12)
      .sort((x, y) => y.durationSec - x.durationSec)
      .map((a) => `${a.id} ${a.name}（${r2(a.durationSec)} 秒）`)
      .slice(0, 8)
    return {
      error: audioAssets.length
        ? '自动选择只找至少 12 秒的非合成配音、非音效音频。要用短配乐，请给 music 传音频素材的 id 或名字'
        : videoSongs.length
          ? '只有带声音的视频，请先用 separate_audio 分离音轨，再给 music 传音频素材 id'
          : '没有音乐：先导入一首歌（import_media），或者用 music 点名',
      extra: { 有这些音频: audioAssets.map((a) => `${a.id} ${a.name}`).slice(0, 12), ...(videoSongs.length ? { 带声音的视频: videoSongs } : {}) }
    }
  }
  return { error: `素材库里有 ${songs.length} 首歌，用 music 点名用哪一首`, extra: { 有这些: songs.map((a) => `${a.id} ${a.name}（${r2(a.durationSec)} 秒）`).slice(0, 12) } }
}

/** tracked = 节拍跟踪测出来的（只有它可能测成半速、可以按半拍切；bpm 网格和起音点不切） */
export type Beats = { beats: number[]; bars: number[]; bpm: number; beatSec: number; soundStart: number; source: string; duration: number; tracked: boolean }

export async function musicBeats(asset: Asset, bpmArg: number | undefined): Promise<Beats | { error: string }> {
  let an: Awaited<ReturnType<typeof analyzeMusic>>
  try {
    an = await analyzeMusic(asset.path)
  } catch (error) {
    return { error: `音乐读不出来：${error instanceof Error ? error.message : String(error)}` }
  }
  const soundStart = Math.max(0, an.soundStartSec)
  if (bpmArg && bpmArg >= 40 && bpmArg <= 240) {
    const step = 60 / bpmArg
    const beats: number[] = []
    for (let t = an.beats[0] ?? soundStart; t < an.durationSec; t += step) beats.push(t)
    return { beats, bars: beats.filter((_, i) => i % 4 === 0), bpm: bpmArg, beatSec: step, soundStart, source: `按 ${bpmArg} BPM 的网格`, duration: an.durationSec, tracked: false }
  }
  if (an.beats.length >= 8 && an.beatSec > 0) {
    const source =
      an.beatSource === 'ai'
        ? `AI 节拍（Beat This!，${an.bpm} BPM，每小节 ${an.beatsPerBar} 拍，把握 ${an.beatConfidence}）`
        : `节拍跟踪（${an.bpm} BPM，置信度 ${an.beatConfidence}）`
    return { beats: an.beats, bars: an.bars, bpm: an.bpm, beatSec: an.beatSec, soundStart, source, duration: an.durationSec, tracked: true }
  }
  // 测不出稳定节拍（散板 / 氛围乐）：退回起音检测，太密的并掉
  const { detectBeats } = await import('./beatDetect')
  const hit = await detectBeats(window.desktop.toMediaUrl(asset.path), { method: 'hybrid', sensitivity: 1, minInterval: 0.3, bpm: 120 })
  if (!hit.ok || hit.times.length < 4) return { error: `「${asset.name}」测不出拍点（${hit.message}）：传 bpm 按网格切，或者换一首节奏清楚的歌` }
  const times = hit.times.filter((t, i, all) => i === 0 || t - all[i - 1] >= 0.3)
  const gaps = times.slice(1).map((t, i) => t - times[i]).sort((x, y) => x - y)
  const med = gaps[gaps.length >> 1] ?? 0.5
  return { beats: times, bars: [], bpm: Math.round(60 / med), beatSec: med, soundStart, source: `起音检测（没有稳定节拍，${times.length} 个起音点）`, duration: an.durationSec, tracked: false }
}

/** 每两拍中间插一个半拍 */
function withHalfBeats(beats: number[]): number[] {
  const out: number[] = []
  for (let i = 0; i < beats.length; i += 1) {
    out.push(beats[i])
    if (i + 1 < beats.length) out.push((beats[i] + beats[i + 1]) / 2)
  }
  return out
}

// ── 成组逐个点亮（参考片：灯笼由近到远、拱门从左到右，一个个亮，踩音乐的起音） ──

/** 一组里的形状按点亮顺序排：横着一排 → 从左到右；竖着一列 → 从上到下；散的 → 从大到小（近 → 远） */
function cascadeOrder(shapes: ColorSplitShape[]): ColorSplitShape[] {
  const info = shapes.map((sh) => {
    const b = shapesBox([sh])
    return { sh, cx: (b[0] + b[2]) / 2, cy: (b[1] + b[3]) / 2, area: (b[2] - b[0]) * (b[3] - b[1]) }
  })
  const xs = info.map((i) => i.cx)
  const ys = info.map((i) => i.cy)
  const sx = Math.max(...xs) - Math.min(...xs)
  const sy = Math.max(...ys) - Math.min(...ys)
  if (sx >= 1.4 * sy) info.sort((a, b) => a.cx - b.cx || a.cy - b.cy)
  else if (sy >= 1.4 * sx) info.sort((a, b) => a.cy - b.cy || a.cx - b.cx)
  else info.sort((a, b) => b.area - a.area)
  return info.map((i) => i.sh)
}

/** 起音点（秒，歌里的时间），按歌缓存；读不出来就空（逐个点亮退回 1/4 拍的网格） */
const onsetCache = new Map<string, number[]>()

async function musicOnsets(asset: Asset): Promise<number[]> {
  const hit = onsetCache.get(asset.path)
  if (hit) return hit
  let times: number[] = []
  try {
    const { detectBeats } = await import('./beatDetect')
    const r = await detectBeats(window.desktop.toMediaUrl(asset.path), { method: 'flux', sensitivity: 1.3, minInterval: 0.07, bpm: 120 })
    if (r.ok) times = r.times.filter((t) => Number.isFinite(t)).sort((a, b) => a - b)
  } catch {
    times = []
  }
  onsetCache.set(asset.path, times)
  while (onsetCache.size > 8) onsetCache.delete(onsetCache.keys().next().value as string)
  return times
}

/**
 * 一组逐个点亮的时间（秒，相对这一组开始）：n 个形状分 m ≤ 8 波，波与波隔 1/4 拍（放不下就压到这一组的 72% 以内），
 * 每一波吸附到附近的起音点（歌里那一下）上；按帧取整、严格递增。返回每个形状的点亮时间。
 */
function cascadeTimes(n: number, stateStart: number, stateEnd: number, beatSec: number, onsets: number[], fps: number): number[] {
  const m = Math.min(n, CASCADE_MAX_WAVES)
  const dur = Math.max(0.05, stateEnd - stateStart)
  const span = 0.72 * dur
  let q = beatSec / 4
  if ((m - 1) * q > span) q = span / Math.max(1, m - 1)
  const frame = 1 / Math.max(1, fps)
  const waves: number[] = [0]
  let j = 0
  for (let w = 1; w < m; w += 1) {
    const target = w * q
    let at = target
    // 附近的起音点：±0.45 份以内、晚于上一波、不超出这一组
    while (j < onsets.length && onsets[j] - stateStart < target - q * 0.45) j += 1
    let best = -1
    for (let i = j; i < onsets.length && onsets[i] - stateStart <= target + q * 0.45; i += 1) {
      const rel = onsets[i] - stateStart
      if (rel <= waves[w - 1] + frame * 1.5 || rel > span + q * 0.25) continue
      if (best < 0 || Math.abs(rel - target) < Math.abs(onsets[best] - stateStart - target)) best = i
    }
    if (best >= 0) at = onsets[best] - stateStart
    at = Math.round(at / frame) * frame
    if (at <= waves[w - 1] + frame * 0.5) at = waves[w - 1] + frame
    waves.push(Math.min(at, dur - frame))
  }
  const out: number[] = []
  for (let i = 0; i < n; i += 1) out.push(Math.round(waves[Math.min(m - 1, Math.floor((i * m) / n))] * 1000) / 1000)
  return out
}

/** 斜向擦开的方向：垂直于画面主线、朝上走（参考片茶园：顺着茶垄从左下推到右上） */
function wipeAngleOf(lineAngle: number): number {
  const a = lineAngle - 90
  const b = lineAngle + 90
  const up = (d: number): number => Math.sin((d * Math.PI) / 180)
  const pick = up(a) < up(b) ? a : b
  return Math.round(Math.abs(up(pick)) < 0.05 ? 0 : pick)
}

// ── 时间线：上一次做的、轨道 ──────────────────────────────────────────

type Previous = { strips: Clip[]; images: Clip[]; transforms: Clip[]; start: number; end: number; imageTrackId: string | null }

/** 上一次做的那一段：fx-color-split 效果条 + 它下面同起止的图片 + 同起止的变换条 */
function previousRun(project: Project, timeline: Timeline): Previous | null {
  const all = timeline.clips.filter((c) => c.effect?.id === COLOR_SPLIT_ID)
  // Only compare parent spans. A moving/timed child can have the same bounds
  // as an unrelated cutaway on another track.
  const tagged = all.some(c=>c.effect?.params?.__pictureClipId)
  const strips = all.filter(c => tagged ? c.effect?.params?.__pictureClipId :
    (c.effect?.params?.masks && c.effect?.params?.beats))
  if (!strips.length) return null
  const idx = new Map(timeline.tracks.map((t, i) => [t.id, i]))
  const clips = new Map(timeline.clips.map(c=>[c.id,c]))
  const images = new Set<Clip>()
  const transforms = new Set<Clip>()
  for (const s of strips) {
    const params = s.effect?.params
    if (params?.__pictureClipId) {
      const image = clips.get(String(params.__pictureClipId))
      const framing = clips.get(String(params.__framingClipId))
      if (image && assetOf(project,image)?.kind === 'image') images.add(image)
      if (framing?.effect?.id === 'fx-transform') transforms.add(framing)
      continue
    }
    if (s.element?.node && s.element.node.key !== 'cs-base') continue
    const sameSpan = timeline.clips.filter(c => c.startFrame === s.startFrame &&
      clipEndFrame(c) === clipEndFrame(s) && (idx.get(c.trackId) ?? 0) > (idx.get(s.trackId) ?? 0))
    const below = sameSpan.filter(c => assetOf(project,c)?.kind === 'image')
    // Legacy clips have no link. Leave ambiguous user material untouched.
    if (below.length !== 1) continue
    images.add(below[0])
    const framing = sameSpan.filter(c=>c.effect?.id === 'fx-transform' &&
      (idx.get(c.trackId) ?? 0) < (idx.get(below[0].trackId) ?? 0))
    if (framing.length === 1) transforms.add(framing[0])
  }
  const counts = new Map<string, number>()
  for (const c of images) counts.set(c.trackId, (counts.get(c.trackId) ?? 0) + 1)
  const imageTrackId = [...counts.entries()].sort((a,b)=>b[1]-a[1])[0]?.[0] ?? null
  return {
    strips, images:[...images], transforms:[...transforms],
    start: Math.min(...strips.map((c) => c.startFrame)),
    end: Math.max(...strips.map(clipEndFrame)),
    imageTrackId
  }
}

const VIDEO_KINDS = new Set(['video', 'mixed'])

export function freeOn(clips: Clip[], trackId: string, from: number, to: number): boolean {
  return !clips.some((c) => c.trackId === trackId && c.startFrame < to && from < clipEndFrame(c))
}

/** 紧贴在 below 上面那条空着的画面轨（这段时间没东西、没锁），没有就插一条 */
export function laneAbove(tracks: Track[], clips: Clip[], belowId: string, from: number, to: number): { tracks: Track[]; trackId: string } | null {
  const i = tracks.findIndex((t) => t.id === belowId)
  const up = i > 0 ? tracks[i - 1] : undefined
  if (up && VIDEO_KINDS.has(up.kind) && !up.locked && freeOn(clips, up.id, from, to)) return { tracks, trackId: up.id }
  const inserted = insertTrackRelative(tracks, belowId, 'above')
  return inserted ? { tracks: inserted.tracks, trackId: inserted.track.id } : null
}

export function ensureEffectAsset(assets: Asset[], id: string, fps: number): { assets: Asset[]; asset: Asset } | null {
  const def = effectAssetById(id)
  if (!def) return null
  const path = effectPath(id)
  const had = assets.find((a) => a.path === path)
  if (had) return { assets, asset: had }
  const frames = Math.max(Math.round(fps * 5), Math.round(fps * 3600))
  const asset: Asset = { id: createId('asset'), path, name: def.name, kind: 'effect', durationSec: frames / fps, durationFrames: frames, hasAudio: false }
  return { assets: [...assets, asset], asset }
}

// ── analyze_color_split ───────────────────────────────────────────────

async function analyzeTool(args: Raw): Promise<AgentToolResult> {
  const picked = pickImages(args)
  if (!picked.ok) return picked.result
  const all = picked.images
  const pages = Math.max(1, Math.ceil(all.length / PAGE))
  const page = clamp(Math.round(num(args.page) ?? 1), 1, pages)
  const slice = all.slice((page - 1) * PAGE, page * PAGE)
  const maxStates = clamp(Math.round(num(args.maxMasks) ?? 3), 2, 4)
  const images: AgentImagePart[] = []
  const rows: Raw[] = []
  const errors: string[] = []
  const sam = await samAvailable()
  const objectNote = sam
    ? '智能抠像已装：候选里标着「完整物体」的是它沿轮廓找出来的；程序找的颜色区域落地时也会补全成整个物体'
    : '没装智能抠像模型，object 会退成椭圆；在「设置 → AI 抠像」下载智能抠像后，候选里会多出一个个完整物体，也能按物体轮廓切'
  for (let k = 0; k < slice.length; k += 1) {
    const { asset } = slice[k]
    const order = (page - 1) * PAGE + k + 1
    try {
      const an = await analyzeColorSplitImage(asset.path, asset.name, sam ? { propose: samObjectProposer(asset.path) } : {})
      const suggested = suggestStates(an.candidates, maxStates)
      if (an.sheet) images.push(an.sheet)
      const splits = an.candidates.filter((c) => c.kind === 'split').map((c) => c.no)
      rows.push({
        第几张: order,
        拼图: an.sheet ? `第 ${images.length} 张图` : '（拼图没画出来）',
        assetId: asset.id,
        名字: asset.name,
        尺寸: `${an.width}×${an.height}`,
        候选: an.candidates.map(brief),
        ...(splits.length === 2
          ? {
            斜切: `${splits[0]} / ${splits[1]} 是沿${an.lineReal ? `画面里的一条线（地平线 / 路边 / 茶垄这种，${an.lineAngle}°）` : an.coherence >= 0.1 ? `画面主方向过中心（${an.lineAngle}°，明显程度 ${an.coherence}）` : '一条过中心的斜线'}切开的两半（拼图上的白色虚线），适合茶园、道路、光束、水面这种没有单独物件的图：一拍亮一半、下一拍换另一半`
          }
          : {}),
        推荐masks: suggested,
        推荐: `${suggested.map((s) => s.join('+')).join(' → ')} → 原图`
      })
    } catch (error) {
      errors.push(`第 ${order} 张「${asset.name}」：${error instanceof Error ? error.message : String(error)}`)
    }
    await yieldToUi()
  }
  if (!rows.length) return fail('一张图都没分析出来', { 问题: errors })
  return {
    content: JSON.stringify({
      ok: true,
      message: `看了第 ${page}/${pages} 页的 ${rows.length} 张图（${picked.from}）。拼图上的彩色轮廓 + 数字是程序找出来的候选区域，网格是 10% 一格`,
      图: rows,
      ...(page < pages ? { 下一页: `analyze_color_split 同样的参数加 page:${page + 1}（还有 ${all.length - page * PAGE} 张）` } : {}),
      怎么用:
        '每张挑 2–3 组（每组一个编号，或几个编号一起亮 [1,2]；也可以自己框 {box:[左,上,右,下], shape:"ellipse"}，按网格的百分比），' +
        '从小到大、颜色和位置错开，最后一拍原图不用写；交给 make_color_split_beats images:[{asset:"id", masks:[3,1,[5,6]]}]。都用推荐的就只传 asset（或不传 images）。' +
        '「一组相似小块」（一排窗户 / 灯笼 / 拱门）会一个个亮（从左到右或由近到远，踩音乐的起音），最有卡点感；' +
        '方块编号是沿画面主线切开的两半，没有单独物件的图（茶园、水面、道路）用它们：先亮一半，下一拍换另一半。' +
        '「是」写着「完整物体」的候选是智能抠像沿轮廓找出来的一整个东西（一个苹果、一扇窗、一盏灯笼），要亮单个物体时优先用它们；' +
        '候选只框到物体的一部分（半个南瓜、车身的一小片）时别选它，改用 {object:"南瓜", box:[左,上,右,下]} 框住整个物体，落地时用智能抠像沿轮廓切出整个物体' +
        `（${objectNote}）`,
      ...(errors.length ? { 没分析出来: errors } : {})
    }),
    images,
    visionPrompt:
      '这是色彩分割卡点的候选区域拼图（彩色轮廓 + 编号，网格每格 10%）。逐张先想清楚三件事：' +
      '①主体：这张图要突出的是什么（一堆南瓜、一辆车、一扇窗…）；②目标：每一拍亮哪一个**完整**的东西（整个南瓜、整辆车，近景特写里是一整块车窗、一整扇车门）；' +
      '③范围：整个物体还是物体上的一整块部件，不要半个物体、物体上的一小片、乱七八糟的碎块和大片背景。' +
      '候选正好框住完整的东西就用编号；只框到局部或者没框到，就自己写 {object:"南瓜", box:[左,上,右,下]}（按网格百分比框住整个物体），程序用智能抠像沿轮廓切。' +
      '画面里一样的东西有好几个（几个南瓜、一排车）可以每拍亮一个，或者几个 object 写成一组一起亮。每张挑 2–3 组、从小到大、颜色和位置错开。'
  }
}

// ── make_color_split_beats ────────────────────────────────────────────

type ImagePlan = {
  asset: Asset
  states: State[]
  framing: Framing
  notes: string[]
  /** switch = 每拍换一处；stack = 亮过的留着 */
  build: 'switch' | 'stack'
  /** 回原图的方式（工具已经按「最后一张扩散、其余直接切」定好） */
  finale: 'cut' | 'fade' | 'spread' | 'wipe'
  finaleSec: number
  wipeAngle: number
  /** 每组是不是逐个点亮；每组占几份（逐个点亮的那组 2–3 份，给它时间一个个亮） */
  cascade: boolean[]
  units: number[]
  /** 每组里每个形状的点亮时间（秒，相对这一组开始） */
  reveal: number[][]
  /** 时间线帧：图片起点、开头黑白结束（= 第一组开始）、每次切换（最后一个切到原图）、终点 */
  start: number
  introEnd: number
  switches: number[]
  end: number
}

function pickOption(raw: unknown, options: Array<[string, string]>, fallback: string): string {
  const s = str(raw).toLowerCase()
  if (!s) return fallback
  return options.find(([id, label]) => id === s || label.includes(s))?.[0] ?? fallback
}

async function makeTool(args: Raw): Promise<AgentToolResult> {
  const picked = pickImages(args)
  if (!picked.ok) return picked.result
  // music 点名的是一条带声音的视频：先把它的音轨分成音频素材（必须在读工程快照之前，新素材才在快照里）
  const videoMusic = await resolveVideoMusicArg(args)
  if (videoMusic.error) return fail(videoMusic.error)
  const project0 = useEditor.getState().project
  const timeline0 = getTimeline(project0)
  const fps = Math.max(1, project0.fps)
  const W = project0.width
  const H = project0.height
  const notes: string[] = []
  if (videoMusic.note) notes.push(videoMusic.note)
  const minMasks = clamp(Math.round(num(args.minMasks) ?? 2), 2, 4)
  const maxMasks = clamp(Math.round(num(args.maxMasks) ?? 3), minMasks, 5)
  const fit = str(args.fit) === 'contain' ? 'contain' : 'cover'
  const dryRun = args.dryRun === true
  // 参考片口径（见文件头）：暗调黑白、每张先黑白一拍、成组的一个个亮、最后一张颜色扩散收尾
  const lookName: 'moody' | 'plain' = str(args.look).toLowerCase() === 'plain' ? 'plain' : 'moody'
  const intro = str(args.intro).toLowerCase() !== 'none'
  const buildArg = pickOption(args.build, BUILD_OPTIONS, 'auto')
  const cascadeOn = str(args.cascade).toLowerCase() !== 'none'
  const finaleArg = pickOption(args.finaleAnim, FINALE_OPTIONS, 'auto')

  // ① 配乐和拍点
  const music = pickMusic(args, project0, timeline0)
  if ('error' in music) return fail(music.error, music.extra)
  if (music.note) notes.push(music.note)
  const beats = await musicBeats(music.asset, num(args.bpm))
  if ('error' in beats) return fail(beats.error)
  // 一份多长：参考片一组 ≈ 0.4 秒。测出来的拍 ≥ 0.6 秒（≤ 100 BPM，多半是快歌测成了半速）时按半拍切；
  // 点名了 beatsPerMask（按整拍算）或给了 bpm 网格就不切
  const beatSec = beats.beatSec > 0 ? beats.beatSec : 0.5
  const kArg = num(args.beatsPerMask)
  const half = !kArg && beats.tracked && beatSec >= HALF_BEAT_FROM_SEC
  const stepSec = half ? beatSec / 2 : beatSec
  let k = kArg ? clamp(Math.round(kArg), 1, 16) : Math.max(1, Math.ceil(MIN_STATE_SEC / stepSec - 1e-6))
  const cascadeUnits = 2 * k * stepSec >= CASCADE_GROUP_SEC ? 2 : 3
  const songGrid = half ? withHalfBeats(beats.beats) : beats.beats
  /** n 个网格说成几拍（按半拍切时 1 个 = 半拍） */
  const beatsText = (n: number): string => (half ? (n === 1 ? '半拍' : `${r2(n / 2)} 拍`) : `${n} 拍`)

  // ② 每张图的几组遮罩
  const plans: ImagePlan[] = []
  const problems: string[] = []
  const edgeTally: EdgeTally = { polys: 0, refined: 0, ms: 0, failed: 0 }
  const objectTally: ObjectTally = { asked: 0, cut: 0, found: 0, completed: 0, sam: await samAvailable() }
  for (let k = 0; k < picked.images.length; k += 1) {
    const { asset, spec, build: buildOwn, finale: finaleOwn } = picked.images[k]
    let an: ColorSplitAnalysis
    try {
      an = await analyzeColorSplitImage(asset.path, asset.name, objectTally.sam ? { propose: samObjectProposer(asset.path) } : {})
    } catch (error) {
      problems.push(`第 ${k + 1} 张「${asset.name}」读不出来：${error instanceof Error ? error.message : String(error)}`)
      continue
    }
    const own: string[] = []
    let states: State[] = []
    if (spec && spec.length) {
      for (const one of spec) {
        const st = parseState(one, an.candidates)
        if ('error' in st) {
          problems.push(`第 ${k + 1} 张「${asset.name}」：${st.error}`)
          states = []
          break
        }
        states.push(st)
      }
      if (!states.length) continue
      if (states.length > maxMasks) {
        own.push(`给了 ${states.length} 组，只用前 ${maxMasks} 组（maxMasks）`)
        states = states.slice(0, maxMasks)
      }
    }
    // 没给 = 全用推荐；给了但不够 minMasks 组 = 从推荐里补（同一个候选不用两次）
    const given = states.length
    const want = given ? minMasks : maxMasks
    if (states.length < want) {
      const used = new Set(states.flatMap((s) => s.nos))
      for (const nos of suggestStates(an.candidates, Math.max(maxMasks, minMasks))) {
        if (states.length >= want) break
        if (nos.some((n) => used.has(n))) continue
        const st = stateOfNos(nos, an.candidates)
        if ('error' in st) continue
        states.push(st)
        for (const n of nos) used.add(n)
      }
      if (given && states.length > given) own.push(`只给了 ${given} 组，按推荐补到 ${states.length} 组（至少 ${minMasks} 组）`)
    }
    // 按物体切（装了智能抠像才有）：模型框的物体切出整个轮廓，颜色区域补全成它所属的整个物体
    const byObject = await objectStates(asset, an, states, objectTally)
    states = byObject.states
    // 修边：候选区域的形状在原图分辨率上贴到真实的边，再按修好的形状取景、排点亮顺序
    states = await refineStates(asset.path, an, states, edgeTally, byObject.samShapes)
    const framing = planFraming(an.width, an.height, W, H, states, fit, minMasks)
    if (framing.dropped.length) own.push(`铺满画面会裁掉「${framing.dropped.join('」「')}」，这几组没用`)
    if (fit === 'cover' && framing.mode === 'contain') own.push('铺满会把要亮的地方裁掉，这张留黑边（contain）')
    // 成组的（≥ 3 个形状）一个个亮：按「横排从左到右 / 竖排从上到下 / 散的由大到小」排好，这一组占 2–3 份时间（约 1 秒）
    const kept = framing.kept.map((st) => (cascadeOn && st.shapes.length >= CASCADE_MIN ? { ...st, shapes: cascadeOrder(st.shapes) } : st))
    const cascade = kept.map((st) => cascadeOn && st.shapes.length >= CASCADE_MIN)
    // 推进方式：点名的 > 整段给的 > 自动（有斜切半边 → 切换，两半累加就是整张了；有逐个点亮 → 累加；其余切换）
    const ownBuild = buildOwn ? pickOption(buildOwn, BUILD_OPTIONS, 'auto') : 'auto'
    const wantBuild = ownBuild !== 'auto' ? ownBuild : buildArg
    const build: 'switch' | 'stack' =
      wantBuild === 'stack' || wantBuild === 'switch' ? wantBuild : kept.some((st) => st.split) ? 'switch' : cascade.some(Boolean) ? 'stack' : 'switch'
    if (build === 'stack' && kept.some((st) => st.split) && kept.filter((st) => st.split).length >= 2) own.push('累加两个斜切半边 = 最后一组已经是整张，最后一拍看不出变化；斜切建议用切换（build:"switch"）')
    const ownFinale = finaleOwn ? pickOption(finaleOwn, FINALE_OPTIONS, 'auto') : 'auto'
    plans.push({
      asset,
      states: kept,
      framing,
      notes: own,
      build,
      // 'auto' 先占位，排完时间再按「最后一张扩散、其余直接切」定
      finale: (ownFinale !== 'auto' ? ownFinale : finaleArg !== 'auto' ? finaleArg : 'auto') as ImagePlan['finale'],
      finaleSec: 0,
      wipeAngle: wipeAngleOf(an.lineAngle),
      cascade,
      units: cascade.map((c) => (c ? cascadeUnits : 1)),
      reveal: [],
      start: 0,
      introEnd: 0,
      switches: [],
      end: 0
    })
    await yieldToUi()
  }
  if (problems.length) return fail(`有 ${problems.length} 处问题，一张都没落地`, { 问题: problems.slice(0, 12), 候选怎么看: '先 analyze_color_split 看拼图上的编号' })
  if (!plans.length) return fail('没有能用的图片')

  // ③ 排时间：每份 k 个网格（整拍或半拍）；每张 = 开头黑白 1 份 + 每组 1 份（逐个点亮的 2–3 份）+ 原图 1 份
  const prev = previousRun(project0, timeline0)
  const startArg = num(args.startSec)
  const pictureEnd = timeline0.clips
    .filter((c) => {
      const a = assetOf(project0, c)
      return Boolean(a && c.hasVideo && (a.kind === 'image' || a.kind === 'video') && !(prev?.images.some((p) => p.id === c.id)))
    })
    .reduce((m, c) => Math.max(m, clipEndFrame(c)), 0)
  const frameT = (t: number): number => Math.max(0, Math.round(t * fps)) / fps
  let T0: number
  let musicIn: number
  let grid: number[]
  /** 歌里的秒 → 时间线秒（拍点、起音点同一个换算） */
  let toTl: (t: number) => number
  if (music.clip) {
    // 时间线上已有这首歌：顺着它的位置排（拍点换算成时间线秒）
    const c = music.clip
    const cStart = c.startFrame / fps
    const cIn = c.inFrame / fps
    T0 = frameT(startArg ?? (prev ? prev.start / fps : cStart))
    musicIn = cIn
    toTl = (t) => cStart + (t - cIn)
    grid = songGrid.filter((b) => b >= cIn).map(toTl)
  } else {
    // 新放：入点对在声音开始后的第一个强拍上，画面和第一拍一起出来
    const skip = num(args.musicStartSec) ?? Math.max(0, beats.soundStart - 0.02)
    const downbeat = beats.bars.find((b) => b >= skip - 0.01) ?? beats.beats.find((b) => b >= skip - 0.01) ?? skip
    musicIn = frameT(downbeat)
    T0 = frameT(startArg ?? (prev ? prev.start / fps : pictureEnd / fps))
    const base = T0
    const mIn = musicIn
    toTl = (t) => base + (t - mIn)
    grid = songGrid.filter((b) => b >= musicIn - 1e-3).map(toTl)
  }
  const steps = [T0, ...grid.filter((t) => t > T0 + 0.12)]
  const unitsOf = (p: ImagePlan): number => (intro ? 1 : 0) + p.units.reduce((s, u) => s + u, 0) + 1
  const need = (kk: number, list: ImagePlan[] = plans): number => list.reduce((s, p) => s + unitsOf(p) * kk, 0)
  if (!kArg) while (k > 1 && need(k) > steps.length - 1) k -= 1
  let usable = plans.length
  while (usable > 0 && need(k, plans.slice(0, usable)) > steps.length - 1) usable -= 1
  if (!usable) return fail(`「${music.asset.name}」的拍点不够：一张图都排不下（每组 ${beatsText(k)}）`)
  if (usable < plans.length) {
    notes.push(`音乐只够前 ${usable} 张（每组 ${beatsText(k)}），后面 ${plans.length - usable} 张没放：少放几张、beatsPerMask 调小、intro:"none"，或者换一首长一点的歌`)
    plans.length = usable
  }
  const frameOf = (t: number): number => Math.max(0, Math.round(t * fps))
  let g = 0
  let lastFrame = -1
  const bump = (f: number): number => {
    const out = Math.max(f, lastFrame + 1)
    lastFrame = out
    return out
  }
  for (const p of plans) {
    p.start = bump(frameOf(steps[g]))
    let u = g
    if (intro) {
      u += k
      p.introEnd = bump(frameOf(steps[u]))
    } else p.introEnd = p.start
    p.switches = []
    for (const units of p.units) {
      u += units * k
      p.switches.push(bump(frameOf(steps[u])))
    }
    u += k
    p.end = Math.max(p.switches[p.switches.length - 1] + 1, frameOf(steps[u]))
    lastFrame = p.end - 1
    g = u
  }
  // 最后一张的原图多停一会儿（至少 2 秒，按网格取整），配乐在这里淡出
  const last = plans[plans.length - 1]
  const lastFull = (last.end - last.switches[last.switches.length - 1]) / fps
  if (lastFull < 2) {
    const extra = Math.ceil((2 - lastFull) / stepSec)
    const target = steps[Math.min(steps.length - 1, g + extra)]
    last.end = Math.max(last.end, frameOf(target ?? last.end / fps + extra * stepSec))
  }
  const F0 = plans[0].start
  const Fend = last.end
  const totalSec = (Fend - F0) / fps

  // 回原图：auto = 最后一张颜色从遮罩扩散出去（参考片月亮门收尾），其余直接切；动画最多占原图那一拍的 45%，原图要停得住
  plans.forEach((p, i) => {
    const finalSec = (p.end - p.switches[p.switches.length - 1]) / fps
    if ((p.finale as string) === 'auto') p.finale = i === plans.length - 1 ? 'spread' : 'cut'
    if (p.finale !== 'cut') {
      p.finaleSec = Math.round(Math.min(0.32, 0.45 * finalSec) * 1000) / 1000
      if (p.finaleSec < 0.12) p.finale = 'cut'
    }
  })

  // 逐个点亮的时间：每一波吸附到附近的起音点（歌里那一下）
  const onsetsTl = plans.some((p) => p.cascade.some(Boolean)) ? (await musicOnsets(music.asset)).map(toTl) : []
  for (const p of plans) {
    p.reveal = p.states.map((st, j) => {
      if (!p.cascade[j]) return st.shapes.map(() => 0)
      const s0 = (j === 0 ? p.introEnd : p.switches[j - 1]) / fps
      const s1 = p.switches[j] / fps
      return cascadeTimes(st.shapes.length, s0, s1, stepSec, onsetsTl, fps)
    })
  }

  const switchAnim = pickOption(args.switchAnim, COLOR_SPLIT_SWITCHES, 'none')
  // 这个对话技能的成片规则固定：每张最后一次卡点必须回到完整原图。
  // 即使旧对话或外部调用仍传了 finale:"hold"，也不能破坏这条硬约束。
  const requestedFinale = pickOption(args.finale, COLOR_SPLIT_FINALES, 'full')
  const finale = 'full'
  if (args.finale !== undefined && requestedFinale !== finale) notes.push('已忽略 finale:hold：每张最后一次卡点固定为完整彩色原图')
  const edge = pickOption(args.edge, COLOR_SPLIT_EDGES, 'none')
  const preset = LOOKS[lookName]
  const tone = {
    gray: num(args.gray) !== undefined ? clamp(num(args.gray) as number, 0, 1) : preset.gray,
    dim: num(args.dim) !== undefined ? clamp(num(args.dim) as number, 0, 0.8) : preset.dim,
    contrast: num(args.contrast) !== undefined ? clamp(num(args.contrast) as number, 0.5, 2) : preset.contrast
  }
  const look: Raw = {
    ...(args.switchAnim !== undefined ? { switchAnim } : {}),
    finale,
    ...(args.edge !== undefined ? { edge } : {}),
    ...tone,
    ...(num(args.feather) !== undefined ? { feather: clamp(num(args.feather) as number, 0, 40) } : {}),
    ...(num(args.animSec) !== undefined ? { animSec: clamp(num(args.animSec) as number, 0.04, 0.6) } : {}),
    ...(str(args.edgeColor) ? { edgeColor: str(args.edgeColor) } : {}),
    ...(num(args.edgeWidth) !== undefined ? { edgeWidth: clamp(num(args.edgeWidth) as number, 0.5, 12) } : {})
  }
  const grayFilter = [`grayscale(${tone.gray})`, tone.contrast !== 1 ? `contrast(${tone.contrast})` : '', tone.dim > 0 ? `brightness(${r2(1 - tone.dim)})` : ''].filter(Boolean).join(' ')
  const stateNote = (p: ImagePlan, j: number): string => (p.cascade[j] ? `${p.states[j].shapes.length} 个逐个亮` : '')
  const perImage = plans.map((p, i) => ({
    第几张: i + 1,
    图: p.asset.name,
    开始秒: r2(p.start / fps),
    遮罩: p.states.map((s, j) => (p.cascade[j] ? `${s.label}（${s.shapes.length} 个逐个亮）` : s.label)),
    节奏: [
      ...(intro ? [`黑白 ${r2((p.introEnd - p.start) / fps)}s`] : []),
      ...p.states.map((_, j) => `第${j + 1}组 ${r2((p.switches[j] - (j ? p.switches[j - 1] : p.introEnd)) / fps)}s`),
      `原图 ${r2((p.end - p.switches[p.switches.length - 1]) / fps)}s（${FINALE_ZH[p.finale]}）`
    ].join(' → '),
    推进: p.build === 'stack' ? '累加（亮过的留着）' : '切换（上一处变回黑白）',
    取景: p.framing.mode === 'cover' ? (p.framing.scale > 1.001 ? `铺满（裁掉 ${p.framing.crop}%）` : '铺满') : '留黑边',
    ...(p.notes.length ? { 提醒: p.notes } : {})
  }))
  const summary = {
    音乐: `${music.asset.name}（${beats.source}，${music.clip ? '用时间线上那一段' : `从 ${r2(musicIn)} 秒的强拍进`}）`,
    节奏:
      `一拍 ≈ ${r2(beatSec)} 秒${half ? `（${Math.round(60 / beatSec)} BPM 偏慢，多半是快歌测成了半速：按半拍切，一份 ≈ ${r2(stepSec)} 秒，接近参考片一组 0.4 秒）` : ''}；` +
      `每组遮罩 ${beatsText(k)}（成组逐个亮的那组 ${beatsText(cascadeUnits * k)}），每张 = ${intro ? '开头整张黑白 + ' : ''}几组遮罩 + 最后一份原图`,
    总长: `${r2(totalSec)} 秒（${r2(F0 / fps)}–${r2(Fend / fps)}）`,
    样子: {
      黑白底: lookName === 'moody' ? `暗调黑白（压到原亮度的 ${r2(1 - tone.dim)} 倍、对比 ${tone.contrast}，参考片口径）` : '普通黑白（亮度不变）',
      切换: COLOR_SPLIT_SWITCHES.find((o) => o[0] === switchAnim)?.[1],
      最后一拍: COLOR_SPLIT_FINALES.find((o) => o[0] === finale)?.[1],
      回原图: [...new Set(plans.map((p) => FINALE_ZH[p.finale]))].join(' / '),
      遮罩边: COLOR_SPLIT_EDGES.find((o) => o[0] === edge)?.[1],
      ...(edgeTally.polys || edgeTally.failed
        ? {
          修边:
            `${edgeTally.refined}/${edgeTally.polys} 个区域在原图分辨率上贴了边（其余里外颜色分不开，保留原形状）` +
            (edgeTally.failed ? `；${edgeTally.failed} 张读图失败，用的原形状` : '')
        }
        : {}),
      ...(objectTally.sam
        ? objectTally.asked
          ? {
            按物体切:
              `智能抠像问了 ${objectTally.asked} 处：${objectTally.cut} 个框住的物体切出了完整轮廓，` +
              `${objectTally.found} 个分析时找到的完整物体在原图上重新沿轮廓切了一遍，` +
              `${objectTally.completed} 个颜色区域补全成了它所属的整个物体（其余本来就完整或补得不合理，保留原形状）`
          }
          : {}
        : {
          按物体切:
            '没装智能抠像模型（SAM），遮罩按颜色区域切；在「设置 → AI 抠像」下载智能抠像后，会沿物体真实轮廓切出整个物体（{object, box} 也会按物体轮廓切，现在是椭圆）'
        })
    }
  }
  const captures = (() => {
    const out: number[] = []
    const mid = (a: number, b: number): number => r2((a + b) / 2 / fps)
    const pickIdx = [...new Set([0, Math.floor(plans.length / 2), plans.length - 1])]
    for (const i of pickIdx) {
      const p = plans[i]
      const cuts = [p.start, ...(intro ? [p.introEnd] : []), ...p.switches, p.end]
      for (let j = 0; j < cuts.length - 1 && out.length < 6; j += i === 0 ? 1 : 2) out.push(mid(cuts[j], cuts[j + 1]))
    }
    return [...new Set(out)].slice(0, 6)
  })()

  if (dryRun) {
    const sheets: AgentImagePart[] = []
    for (const p of plans.slice(0, 6)) {
      const sheet = await renderStatesSheet(
        p.asset.path,
        p.states.map((s) => s.shapes),
        p.asset.name,
        { intro, stack: p.build === 'stack', grayFilter, notes: p.states.map((_, j) => stateNote(p, j)) }
      ).catch(() => null)
      if (sheet) sheets.push(sheet)
    }
    return {
      content: JSON.stringify({ ok: true, dryRun: true, message: `只是方案，工程没动：${plans.length} 张图，${summary.总长}`, ...summary, 每张: perImage.slice(0, 40), ...(notes.length ? { 提醒: notes } : {}) }),
      images: sheets,
      visionPrompt: '每一行是一张图的几拍：第一格是开头整张黑白，接着每格是那一组遮罩亮起来的样子（累加的那张每格包含前面几组），最后一格是原图。看亮起来的是不是画面里有意义的东西、几组之间有没有错开。'
    }
  }

  // ④ 改时间线（一次写进去，一步撤销）
  // 配乐轨先拿好（可能新建一条，store 自己写一次；同一个历史分组里）
  const musicLane = music.clip ? '' : useEditor.getState().ensureAudioTrack('music', F0, Fend, timeline0.id)
  const project = useEditor.getState().project
  const timeline = getTimeline(project, timeline0.id)
  const prevNow = previousRun(project, timeline)
  const removed = new Set([...(prevNow?.strips ?? []), ...(prevNow?.images ?? []), ...(prevNow?.transforms ?? [])].map((c) => c.id))
  const locked = new Set(timeline.tracks.filter(t=>t.locked).map(t=>t.id))
  if (timeline.clips.some(c=>removed.has(c.id) && locked.has(c.trackId))) return fail('旧分色片段所在轨道已锁定，请先解锁再替换')
  let clips = timeline.clips.filter((c) => !removed.has(c.id))
  let tracks = timeline.tracks
  // 图片轨：上次那条（还在、没锁、这段空着）> 最下面一条这段空着的画面轨 > 新建
  let imageTrackId =
    prevNow?.imageTrackId && tracks.some((t) => t.id === prevNow.imageTrackId && !t.locked) && freeOn(clips, prevNow.imageTrackId, F0, Fend) ? prevNow.imageTrackId : ''
  if (!imageTrackId) {
    const lanes = [...tracks].reverse().filter((t) => VIDEO_KINDS.has(t.kind) && !t.locked)
    imageTrackId = lanes.find((t) => freeOn(clips, t.id, F0, Fend))?.id ?? ''
  }
  if (!imageTrackId) {
    const inserted = insertTrackOfKind(tracks, 'video')
    tracks = inserted.tracks
    imageTrackId = inserted.track.id
  }
  const fxLane = laneAbove(tracks, clips, imageTrackId, F0, Fend)
  if (!fxLane) return fail('效果轨建不出来')
  tracks = fxLane.tracks
  const needXf = plans.some((p) => p.framing.mode === 'cover' && p.framing.scale > 1.001)
  let xfLaneId = ''
  if (needXf) {
    const xl = laneAbove(tracks, clips, fxLane.trackId, F0, Fend)
    if (!xl) return fail('变换轨建不出来')
    tracks = xl.tracks
    xfLaneId = xl.trackId
  }
  let assets = project.assets
  const splitAsset = ensureEffectAsset(assets, COLOR_SPLIT_ID, fps)
  if (!splitAsset) return fail('预览引擎里没有色彩分割卡点效果（fx-color-split）')
  assets = splitAsset.assets
  const xfAsset = needXf ? ensureEffectAsset(assets, 'fx-transform', fps) : null
  if (xfAsset) assets = xfAsset.assets
  const splitDef = effectAssetById(COLOR_SPLIT_ID)
  const xfDef = effectAssetById('fx-transform')
  const added: Clip[] = []
  let firstImageId = ''
  for (const p of plans) {
    const frames = p.end - p.start
    const image: Clip = {
      id: createId('clip'),
      assetId: p.asset.id,
      trackId: imageTrackId,
      startFrame: p.start,
      inFrame: 0,
      outFrame: frames,
      volume: 1,
      opacity: 1,
      ...clipStreamsForAsset(p.asset)
    }
    if (!firstImageId) firstImageId = image.id
    const framingId = xfAsset && p.framing.mode === 'cover' && p.framing.scale > 1.001 ? createId('clip') : ''
    const values = {
      ...look,
      __pictureClipId:image.id,
      __framingClipId:framingId,
      build: p.build,
      finaleAnim: p.finale,
      ...(p.finale !== 'cut' ? { finaleSec: p.finaleSec } : {}),
      ...(p.finale === 'wipe' ? { wipeAngle: p.wipeAngle } : {}),
      introSec: Math.round(((p.introEnd - p.start) / fps) * 1000) / 1000,
      masks: encodeColorSplitMasks(p.states.map((s) => s.shapes)),
      beats: encodeColorSplitBeats(p.switches.map((f) => (f - p.start) / fps)),
      reveal: encodeColorSplitReveal(p.reveal)
    } as Record<string, number | string | boolean>
    const params = splitDef ? compactEffectParams(splitDef, values) : values
    added.push(image, {
      id: createId('clip'),
      assetId: splitAsset.asset.id,
      trackId: fxLane.trackId,
      startFrame: p.start,
      inFrame: 0,
      outFrame: frames,
      volume: 1,
      opacity: 1,
      hasVideo: true,
      hasAudio: false,
      effect: { id: COLOR_SPLIT_ID, durationFrames: frames, params }
    })
    if (xfAsset && framingId) {
      const xv = { scale: p.framing.scale, x: p.framing.x, y: p.framing.y }
      added.push({
        id: framingId,
        assetId: xfAsset.asset.id,
        trackId: xfLaneId,
        startFrame: p.start,
        inFrame: 0,
        outFrame: frames,
        volume: 1,
        opacity: 1,
        hasVideo: true,
        hasAudio: false,
        effect: { id: 'fx-transform', durationFrames: frames, params: xfDef ? compactEffectParams(xfDef, xv) : xv }
      })
    }
  }
  clips = [...clips, ...added]

  // 配乐：裁到片尾、淡出；拍点（每张图的起点 + 第一组亮起 + 每次切换）写成配乐上的标记
  const cuts = plans.flatMap((p) => [p.start, ...(intro ? [p.introEnd] : []), ...p.switches])
  const fadeFrames = Math.max(2, Math.round(Math.min(1.5, (last.end - last.switches[last.switches.length - 1]) / fps) * fps))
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
    const laneId = musicLane
    const inFrame = Math.round(musicIn * fps)
    const outFrame = Math.min(music.asset.durationFrames || Number.MAX_SAFE_INTEGER, inFrame + (Fend - F0))
    const markers = cuts.filter((f) => f >= F0 && f < F0 + (outFrame - inFrame)).map((f) => ({ frame: f - F0, color: MARKER_COLOR }))
    clips = [
      ...clips,
      {
        id: createId('clip'),
        assetId: music.asset.id,
        trackId: laneId,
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
  if (firstImageId) useEditor.getState().selectClip(firstImageId)
  const finalTl = getTimeline(useEditor.getState().project, timeline.id)
  const nameOf = (id: string): string => finalTl.tracks.find((t) => t.id === id)?.name ?? id
  const cascades = plans.reduce((n, p) => n + p.cascade.filter(Boolean).length, 0)
  previewLog.info('agent', '色彩分割卡点落地', {
    images: plans.length,
    k,
    half,
    stepSec: r2(stepSec),
    cascadeUnits,
    totalSec: r2(totalSec),
    removed: removed.size,
    bpm: beats.bpm,
    cascades,
    onsets: onsetsTl.length,
    edges: edgeTally
  })
  return json({
    ok: true,
    message:
      `色彩分割卡点做好了：${plans.length} 张图，每张${intro ? '先整张黑白一拍，再' : ''} ${[...new Set(plans.map((p) => p.states.length))].sort().join(' / ')} 组遮罩 + 最后一拍原图` +
      `${cascades ? `，其中 ${cascades} 组是一个个亮的` : ''}，${summary.总长}${prevNow ? `（替换了上一次做的 ${prevNow.images.length} 张）` : ''}`,
    ...summary,
    配乐: musicNote,
    轨道: { 图片: nameOf(imageTrackId), 色彩分割效果: nameOf(fxLane.trackId), ...(xfLaneId ? { 铺满变换: nameOf(xfLaneId) } : {}) },
    每张: perImage.slice(0, 40),
    抓帧: {
      timesSec: captures,
      看什么: '开头是不是整张黑白、亮起来的是不是那几处（窗户 / 花 / 伞…）、成组的是不是一个个亮、遮罩外是不是压暗的黑白、边缘贴不贴、最后一拍是不是整张原色、切换是不是踩在拍子上'
    },
    怎么改:
      '整段重做：再调 make_color_split_beats（旧的会先删掉）。某张换遮罩：images 里给那张的 masks（候选编号见 analyze_color_split）；某张换推进方式 / 回原图方式：images 里给那张 build / finale。' +
      '黑白底太暗：look:"plain" 或 dim 调小；不要开头黑白：intro:"none"；成组的一起亮：cascade:"none"。只改某一条的样子也可以 set_packaging_params',
    ...(notes.length ? { 提醒: notes } : {})
  })
}

/** agentTools 分派进来：不是这组工具返回 null */
export async function runColorSplitTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  if (!COLOR_SPLIT_TOOL_NAMES.has(name)) return null
  try {
    if (name === 'analyze_color_split') return await analyzeTool(args)
    return await makeTool(args)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    previewLog.warn('agent', '色彩分割卡点失败', { tool: name, message })
    return fail(`色彩分割卡点没做成：${message}`)
  }
}
