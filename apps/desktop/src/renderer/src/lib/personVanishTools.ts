/**
 * 人物显隐（make_person_vanish）：把画面里的某几个人「变没」—— 整段消失，或者按拍在「多人 / 单人」之间来回切。
 *
 * 参考片（遮罩、抠像合集 30 条）：一群人站着，卡一拍只剩中间一个，再一拍全回来，来回几次；人凭空消失、背景还在动。
 * 素材里不需要有一条「空景」：空景是软件自己算的。
 *
 * 做法（自下而上）：
 *   ① 原画面不动；
 *   ② 空景图（一张静态图，透明度 = 消失程度，0.5 就是半透明的「鬼影」），身上抄一份原画面的变换 / 裁切 / 调色；
 *   ③ 原画面的一份复制，挂「逐帧遮罩」fx-roto-mask（反选 = 只挖掉要去掉的那几个人当前这一帧的轮廓），同样抄原画面的效果。
 *   结果：画面其余部分是活的原画面，只有被去掉的人那一块透出下面的空景 —— 人没了，背景照常在动。
 *
 * 每个人的逐帧轮廓：SAM 2.1 跟踪（每人一次，提示 = 脸中心 + 胸口两个点，或者给的点 / 框）；
 * removeAll 又没装 SAM 时用 MODNet 人像抠像出逐帧遮罩（所有人一起，这时做不了「留下谁」）。
 *
 * 空景：在这段前后各多看 1.5 秒，抽 8–24 帧，每个像素只取「这一帧这里没有要去掉的人」的那些帧，按亮度取中位数（人走动过的地方就补上了）；
 * 一直被人挡着、哪一帧都看不到的地方是「洞」：洞大（> 1.5%）走本地 SD 局部重绘补（白 = 重绘），没装 / 失败退回金字塔插值抹平。
 * 前提是机位不动：镜头在动 / 光线在变时提醒（空景是静止图，会对不上）。用户有自己拍的空景就给 plateAssetId，跳过这一步。
 *
 * 图片宿主（一张照片）：单帧 SAM / 人像抠图找到人，补洞后出一张「人没了」的图，直接盖上去，不需要复制层。
 */
import {
  clipEndFrame,
  createId,
  getTimeline,
  insertTrackRelative,
  mapTimeline,
  syncTimelineTracks,
  type Asset,
  type Clip,
  type Project,
  type Timeline,
  type Track
} from '@kb/project-schema'
import { ROTO_MASK_ID, compactEffectParams, effectAssetById, previewLog, rotoFrameAt, warmRoto } from '@kb/preview-engine'
import { toolEditor as useEditor } from '../store'
import type { AgentToolResult } from './agentTools'
import { projectDirFromFile } from './aiMatting'
import { ensureEffectAsset } from './colorSplitTools'
import { assetAspect, facesAt, grabFrames, readImagePixels, samAt, saveRgba, sourceSecAt, type Box, type GrabbedFrame } from './frameKit'
import { anchorTrack, halfGrid, isPicture, plainParams, staticEffectsOf, timelineBeats } from './mattePrerollTools'
import { dilate, lumaOf, medianPlate, pushPull, softMask } from './plateKit'

export const PERSON_VANISH_TOOL_NAMES: ReadonlySet<string> = new Set(['make_person_vanish'])

export type PersonVanishDeps = {
  /** 本机能用的人像抠像效果，一个都没装返回 null */
  mattingEffect: () => Promise<import('../../../shared/matting').AiMattingEffectId | null>
}

type Raw = Record<string, unknown>

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value, null, 2) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))
const r2 = (v: number): number => Math.round(v * 100) / 100
const r3 = (v: number): number => Math.round(v * 1000) / 1000
const pct = (v: number): string => `${Math.round(v * 1000) / 10}%`

const SAM_HINT = '没装智能抠像模型（SAM 2.1）：请用户在效果「自定义抠像」的面板里下载（约 190 MB）后重做；要去掉画面里所有人可以改 removeAll:true + method:"matting"（人像抠像）'

type Pt = { x: number; y: number; label: 0 | 1 }
type Person = { label: string; box: Box | null; points: Pt[]; face?: Box }

function pointList(value: unknown): Array<[number, number]> | undefined {
  if (!Array.isArray(value)) return undefined
  const list = value
    .filter((p): p is unknown[] => Array.isArray(p) && p.length >= 2)
    .map((p) => [clamp(Number(p[0]), 0, 1), clamp(Number(p[1]), 0, 1)] as [number, number])
    .filter((p) => p.every(Number.isFinite))
  return list.length ? list : undefined
}

function boxOf(value: unknown): Box | undefined {
  if (!Array.isArray(value) || value.length !== 4) return undefined
  const n = value.map(Number)
  if (n.some((v) => !Number.isFinite(v))) return undefined
  const b: Box = [clamp(Math.min(n[0], n[2]), 0, 1), clamp(Math.min(n[1], n[3]), 0, 1), clamp(Math.max(n[0], n[2]), 0, 1), clamp(Math.max(n[1], n[3]), 0, 1)]
  return b[2] - b[0] > 0.004 && b[3] - b[1] > 0.004 ? b : undefined
}

const centre = (b: Box): [number, number] => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]
const area = (b: Box): number => (b[2] - b[0]) * (b[3] - b[1])

/** 一张脸 → 这个人的 SAM 提示：脸中心 + 胸口（脸下面一个多脸高）两个前景点（只点脸，SAM 常常只分出一张脸） */
function personFromFace(face: Box, label: string): Person {
  const [cx, cy] = centre(face)
  const fh = face[3] - face[1]
  return { label, box: null, face, points: [{ x: cx, y: cy, label: 1 }, { x: cx, y: clamp(face[3] + fh * 1.1, 0, 0.98), label: 1 }] }
}

/** 这个点落不落在这张脸的人身上（脸框往两边、往下扩到上半身） */
function onPersonOf(face: Box, [x, y]: [number, number]): boolean {
  const fw = face[2] - face[0]
  const fh = face[3] - face[1]
  return x >= face[0] - fw * 0.8 && x <= face[2] + fw * 0.8 && y >= face[1] - fh * 0.5 && y <= face[3] + fh * 6
}

// ── 要处理的那段画面 ──────────────────────────────────────────────────

/** clipId，或者 atSec / startSec 那一刻最上面的那段实拍画面 */
function hostOf(args: Raw, project: Project, timeline: Timeline): Clip | string {
  const id = str(args.clipId)
  if (id) {
    const clip = timeline.clips.find((c) => c.id === id)
    if (!clip) return `找不到片段 ${id}`
    if (!isPicture(project, clip)) return `片段 ${id} 不是视频 / 图片画面`
    return clip
  }
  const fps = Math.max(1, project.fps)
  const sec = num(args.startSec) ?? num(args.atSec)
  if (sec === undefined) return '要给 clipId（哪段画面），或者 startSec（从这一刻最上面那段画面开始）'
  const frame = Math.round(sec * fps)
  const order = new Map(timeline.tracks.map((t, i) => [t.id, i]))
  const hits = timeline.clips
    .filter((c) => isPicture(project, c) && c.startFrame <= frame && frame < clipEndFrame(c))
    .sort((a, b) => (order.get(a.trackId) ?? 0) - (order.get(b.trackId) ?? 0))
  return hits[0] ?? `${r2(sec)} 秒没有实拍画面`
}

// ── 去掉谁 ────────────────────────────────────────────────────────────

type Picked = { people: Person[]; method: 'sam' | 'matting'; faces: Array<{ box: Box; role: '去掉' | '留下' | '' }>; notes: string[] }

async function pickPeople(args: Raw, asset: Asset, refSec: number, deps: PersonVanishDeps): Promise<Picked | string> {
  const removeRaw = Array.isArray(args.remove) ? (args.remove as unknown[]).filter((e): e is Raw => !!e && typeof e === 'object') : []
  const keepRaw = Array.isArray(args.keep) ? (args.keep as unknown[]).filter((e): e is Raw => !!e && typeof e === 'object') : []
  const removeAll = args.removeAll === true
  const asked = str(args.method)
  const notes: string[] = []
  if (!removeRaw.length && !keepRaw.length && !removeAll) {
    return '要说清楚去掉谁：remove（每人给 points / box，或 face 序号）、keep（留下谁，其余认出来的人都去掉）或 removeAll:true（所有人）'
  }
  if (asked === 'matting' && (removeRaw.length || keepRaw.length)) return 'method:"matting"（人像抠像）分不清谁是谁，只能 removeAll:true；要去掉指定的人请用 method:"sam"'
  const needFaces = removeAll || keepRaw.length > 0 || removeRaw.some((e) => num(e.face) !== undefined)
  let faces: Box[] = []
  if (needFaces && asked !== 'matting') {
    try {
      faces = (await facesAt(asset, refSec)).map((f) => f.box).sort((a, b) => area(b) - area(a))
    } catch (error) {
      notes.push(`人脸检测没做成：${error instanceof Error ? error.message : String(error)}`)
    }
  }
  const roles: Array<'去掉' | '留下' | ''> = faces.map(() => '')
  const report = (): Picked['faces'] => faces.map((box, i) => ({ box, role: roles[i] }))

  // removeAll：认出脸的人逐个跟（SAM），一张脸都没有就整体人像抠像
  if (removeAll && !keepRaw.length && !removeRaw.length) {
    if (asked === 'matting' || (!faces.length && asked !== 'sam')) {
      const fx = await deps.mattingEffect()
      if (!fx) return '本机没装人像抠像模型（install_model 装 modnet-preview，约 25 MB），也没在这一帧认出人脸；可以改用 remove 给每个人的 points / box（走 SAM）'
      if (!faces.length && asked !== 'matting') notes.push('这一帧没认出人脸，改用人像抠像一次把所有人抠掉')
      return { people: [], method: 'matting', faces: [], notes }
    }
    if (!faces.length) return '这一帧没认出人脸：给 atSec 换一帧，或者用 remove 给每个人的 points / box'
    roles.fill('去掉')
    return { people: faces.map((f, i) => personFromFace(f, `第 ${i + 1} 个人`)), method: 'sam', faces: report(), notes }
  }

  // keep：留下的人；其余认出来的人都去掉
  const keepIdx = new Set<number>()
  const negatives: Pt[] = []
  for (const e of keepRaw) {
    const fi = num(e.face)
    if (fi !== undefined) {
      const i = Math.round(fi)
      if (!faces[i]) return `keep 里的 face:${i} 不存在（这一帧认出 ${faces.length} 张脸，按面积从大到小 0、1、2…）`
      keepIdx.add(i)
      continue
    }
    const p = pointList(e.points)
    const b = boxOf(e.box)
    if (!p && !b) return 'keep 里每一项要给 face 序号、points 或 box'
    for (const pt of p ?? []) {
      negatives.push({ x: pt[0], y: pt[1], label: 0 })
      faces.forEach((f, i) => {
        if (onPersonOf(f, pt)) keepIdx.add(i)
      })
    }
    if (b) {
      const [cx, cy] = centre(b)
      negatives.push({ x: cx, y: cy, label: 0 })
      faces.forEach((f, i) => {
        const [fx, fy] = centre(f)
        if (fx >= b[0] && fx <= b[2] && fy >= b[1] && fy <= b[3]) keepIdx.add(i)
      })
    }
  }
  for (const i of keepIdx) {
    const [cx, cy] = centre(faces[i])
    negatives.push({ x: cx, y: cy, label: 0 })
    roles[i] = '留下'
  }
  const people: Person[] = []
  if (keepRaw.length && !removeRaw.length) {
    faces.forEach((f, i) => {
      if (!keepIdx.has(i)) {
        roles[i] = '去掉'
        people.push(personFromFace(f, `第 ${i + 1} 个人`))
      }
    })
    if (!people.length) return `这一帧认出 ${faces.length} 张脸，留下的就是全部，没有可去掉的人：换一帧（atSec），或者用 remove 直接点要去掉的人`
  }
  for (const e of removeRaw) {
    const fi = num(e.face)
    if (fi !== undefined) {
      const i = Math.round(fi)
      if (!faces[i]) return `remove 里的 face:${i} 不存在（这一帧认出 ${faces.length} 张脸，按面积从大到小 0、1、2…）`
      roles[i] = '去掉'
      people.push(personFromFace(faces[i], `第 ${i + 1} 个人`))
      continue
    }
    const p = pointList(e.points)
    const b = boxOf(e.box)
    if (!p && !b) return 'remove 里每一项要给 face 序号、points 或 box'
    const bg = pointList(e.bgPoints) ?? []
    people.push({
      label: str(e.label) || `第 ${people.length + 1} 个要去掉的`,
      box: b ?? null,
      points: [...(p ?? []).map(([x, y]) => ({ x, y, label: 1 as const })), ...bg.map(([x, y]) => ({ x, y, label: 0 as const }))]
    })
  }
  // 每个人的提示里加上「别的人」的反向点：几个人挨着站时不会被合成一个
  for (const person of people) {
    const others = people.filter((o) => o !== person && o.face).map((o) => centre(o.face as Box))
    person.points = [...person.points, ...negatives, ...others.map(([x, y]) => ({ x, y, label: 0 as const }))]
  }
  if (people.length > 8) return `一次最多去掉 8 个人（这次 ${people.length} 个）：分几次做，或者 removeAll:true + method:"matting"`
  return { people, method: 'sam', faces: report(), notes }
}

// ── 切换点（按拍交替） ─────────────────────────────────────────────────

type Seg = { a: number; b: number; removed: boolean }

async function segmentsOf(args: Raw, project: Project, timeline: Timeline, F0: number, F1: number): Promise<{ segs: Seg[]; note?: string }> {
  const fps = Math.max(1, project.fps)
  const switchSec = Array.isArray(args.switchSec) ? (args.switchSec as unknown[]).map(num).filter((v): v is number => v !== undefined) : []
  const alternate = str(args.pattern) === 'alternate' || switchSec.length > 0 || args.every !== undefined
  if (!alternate) return { segs: [{ a: F0, b: F1, removed: true }] }
  let cuts: number[] = []
  let note: string | undefined
  if (switchSec.length) {
    cuts = switchSec.map((t) => Math.round(t * fps))
    note = `按给的 ${switchSec.length} 个切换点`
  } else {
    const every = args.every
    const step = num(every)
    if (step !== undefined && step > 0) {
      for (let t = F0 + step * fps; t < F1; t += step * fps) cuts.push(Math.round(t))
      note = `每 ${r2(step)} 秒切换一次`
    } else {
      const grid = await timelineBeats(args, project, timeline)
      if (grid) {
        const kind = str(every)
        const list = kind === 'half' ? halfGrid(grid.beats) : kind === '2beats' ? grid.beats.filter((_, i) => i % 2 === 0) : grid.beats
        cuts = list.map((t) => Math.round(t * fps))
        note = `按配乐 ${grid.source} 的${kind === 'half' ? '半拍' : kind === '2beats' ? '每两拍' : '每一拍'}切换`
      } else {
        for (let t = F0 + 0.5 * fps; t < F1; t += 0.5 * fps) cuts.push(Math.round(t))
        note = '时间线上没有配乐（或测不出拍点），按每 0.5 秒切换'
      }
    }
  }
  const inner = [...new Set(cuts.filter((f) => f > F0 && f < F1))].sort((a, b) => a - b)
  const bounds = [F0, ...inner, F1]
  const startRemoved = str(args.startWith) !== 'original'
  const segs: Seg[] = []
  for (let i = 0; i + 1 < bounds.length; i += 1) segs.push({ a: bounds[i], b: bounds[i + 1], removed: (i % 2 === 0) === startRemoved })
  return { segs, note }
}

// ── 逐帧轮廓（SAM 跟踪 / 人像抠像） ────────────────────────────────────

type Rotos = { paths: string[]; t0: number; t1: number; lost: string[] }

async function trackPeople(asset: Asset, people: Person[], refSec: number, s0: number, s1: number): Promise<Rotos | { missing: true } | string> {
  const long = Math.max(asset.width ?? 0, asset.height ?? 0)
  const out: Rotos = { paths: [], t0: s0, t1: s1, lost: [] }
  for (const person of people) {
    const jobId = `vanish-${createId('job')}`
    const key = `vanish:${asset.id}:${person.points.map((p) => `${r3(p.x)},${r3(p.y)},${p.label}`).join(';')}:${person.box?.map(r3).join(',') ?? ''}`
    const started = Date.now()
    previewLog.info('agent', '人物显隐：开始跟踪', { 人: person.label, 素材: asset.name, 范围: [r2(s0), r2(s1)] })
    const res = await window.desktop.samTrack({
      jobId,
      path: asset.path,
      assetId: asset.id,
      key,
      refTime: refSec,
      startSec: s0,
      endSec: s1,
      fps: asset.nativeFps,
      aspect: assetAspect(asset),
      prompt: { box: person.box, points: person.points },
      maskLong: long > 0 ? Math.min(1024, long) : 1024
    })
    if (!res.ok) {
      if (res.missingModel) return { missing: true }
      return `跟踪「${person.label}」没做成：${res.message}`
    }
    previewLog.info('agent', '人物显隐：跟踪完成', { 人: person.label, 帧数: res.count, 丢失: res.lost, 毫秒: Date.now() - started })
    out.paths.push(res.path)
    out.t0 = Math.max(out.t0, res.t0)
    out.t1 = Math.min(out.t1, res.t1)
    if (res.lost) out.lost.push(`${person.label}有 ${res.lost} 帧没跟上（出画 / 被挡住），这几帧不挖`)
  }
  return out
}

async function mattePeople(effectId: import('../../../shared/matting').AiMattingEffectId, asset: Asset, s0: number, s1: number, fps: number): Promise<Rotos | string> {
  const res = await window.desktop.applyMatting({
    effectId,
    sourcePath: asset.path,
    startSec: s0,
    durationSec: Math.max(0.04, s1 - s0),
    fps,
    projectDir: projectDirFromFile(useEditor.getState().projectFilePath),
    sourceName: asset.name,
    hasAudio: false,
    output: 'roto',
    jobId: `vanish-${createId('job')}`,
    assetId: asset.id,
    key: `vanish-matting:${asset.id}:${r2(s0)}-${r2(s1)}`
  })
  if (!res.ok || !res.roto) return `人像抠像没做成：${res.message}`
  return { paths: [res.roto.path], t0: res.roto.t0, t1: res.roto.t1, lost: res.roto.lost ? [`${res.roto.lost} 帧没认出人`] : [] }
}

/** 这几个逐帧遮罩在素材时间 sec 合起来（w×h，1 = 有要去掉的人）；跟踪范围外返回 null（不知道人在哪） */
function unionMaskAt(paths: string[], sec: number, w: number, h: number, choke: number): Uint8Array | null {
  const out = new Uint8Array(w * h)
  for (const path of paths) {
    const f = rotoFrameAt(path, sec, choke)
    if (f === 'pending' || f === null) return null
    if (!f.present) continue
    const xs = new Int32Array(w)
    for (let x = 0; x < w; x += 1) xs[x] = Math.min(f.w - 1, Math.floor(((x + 0.5) * f.w) / w))
    for (let y = 0; y < h; y += 1) {
      const row = Math.min(f.h - 1, Math.floor(((y + 0.5) * f.h) / h)) * f.w
      const o = y * w
      for (let x = 0; x < w; x += 1) if (f.alpha[row + xs[x]] > 24) out[o + x] = 1
    }
  }
  return out
}

/** 一张遮罩（任意尺寸，0..255）缩放到 w×h 并入 mask */
function addAlpha(mask: Uint8Array, w: number, h: number, alpha: ArrayLike<number>, aw: number, ah: number, stride = 1, offset = 0): void {
  for (let y = 0; y < h; y += 1) {
    const sy = Math.min(ah - 1, Math.floor(((y + 0.5) * ah) / h))
    for (let x = 0; x < w; x += 1) {
      const sx = Math.min(aw - 1, Math.floor(((x + 0.5) * aw) / w))
      if (alpha[(sy * aw + sx) * stride + offset] > 24) mask[y * w + x] = 1
    }
  }
}

// ── 空景：按亮度取中位数 → 补洞 ───────────────────────────────────────

function resizeRgba(data: Uint8ClampedArray, w: number, h: number, nw: number, nh: number): Uint8ClampedArray {
  if (nw === w && nh === h) return data
  const a = document.createElement('canvas')
  a.width = w
  a.height = h
  const actx = a.getContext('2d')
  const b = document.createElement('canvas')
  b.width = nw
  b.height = nh
  const bctx = b.getContext('2d', { willReadFrequently: true })
  if (!actx || !bctx) throw new Error('画布建不出来')
  const img = actx.createImageData(w, h)
  img.data.set(data)
  actx.putImageData(img, 0, 0)
  bctx.imageSmoothingQuality = 'high'
  bctx.drawImage(a, 0, 0, nw, nh)
  return bctx.getImageData(0, 0, nw, nh).data
}

const SD_PROMPT = 'empty background, the same scene with nobody in it, seamless continuation of the surrounding background, same lighting and perspective, photorealistic, natural texture'
const SD_NEGATIVE = 'person, people, human, man, woman, child, body, face, head, hands, crowd, silhouette, shadow of a person, text, watermark, logo, blurry, smudge'

/** 本地 SD 局部重绘补洞（白 = 重绘）；底稿先用金字塔插值抹过，SD 只在蒙版里改，蒙版外原样保留 */
async function sdInpaint(base: Uint8ClampedArray, hole: Uint8Array, w: number, h: number, label: string, projectDir: string | undefined): Promise<Uint8ClampedArray | string> {
  const k = Math.min(1, 1024 / Math.max(w, h))
  const sw = Math.max(256, Math.round((w * k) / 64) * 64)
  const sh = Math.max(256, Math.round((h * k) / 64) * 64)
  const r = Math.max(2, Math.round(Math.max(w, h) * 0.008))
  const soft = softMask(hole, w, h, r)
  const maskRgba = new Uint8ClampedArray(w * h * 4)
  for (let p = 0; p < w * h; p += 1) {
    const v = Math.round(soft[p] * 255)
    maskRgba[p * 4] = v
    maskRgba[p * 4 + 1] = v
    maskRgba[p * 4 + 2] = v
    maskRgba[p * 4 + 3] = 255
  }
  const initPath = await saveRgba(resizeRgba(base, w, h, sw, sh), sw, sh, `${label} 空景底稿`, projectDir, '.png')
  const maskPath = await saveRgba(resizeRgba(maskRgba, w, h, sw, sh), sw, sh, `${label} 空景蒙版`, projectDir, '.png')
  const started = Date.now()
  const res = await window.desktop.generateImage({
    prompt: SD_PROMPT,
    negative: SD_NEGATIVE,
    initImage: initPath,
    maskImage: maskPath,
    strength: 0.95,
    width: sw,
    height: sh,
    requestId: `vanish-${createId('sd')}`
  })
  if (!res.ok || !res.path) return `${res.message || '没出图'}${res.hint ? `（${res.hint}）` : ''}`
  previewLog.info('agent', '人物显隐：SD 补洞完成', { 毫秒: Date.now() - started, 模型: res.used?.modelId, 方式: res.used?.mode })
  const sd = await readImagePixels(res.path, w, h)
  const out = new Uint8ClampedArray(base)
  for (let p = 0; p < w * h; p += 1) {
    const m = soft[p]
    if (m <= 0) continue
    const i = p * 4
    out[i] = base[i] * (1 - m) + sd[i] * m
    out[i + 1] = base[i + 1] * (1 - m) + sd[i + 1] * m
    out[i + 2] = base[i + 2] * (1 - m) + sd[i + 2] * m
  }
  return out
}

type Filled = { data: Uint8ClampedArray; how: string; notes: string[] }

/** 补洞：fill = sd（一定试 SD）/ blur（只抹平）/ auto（洞大于 1.5% 才试 SD） */
async function fillHoles(data: Uint8ClampedArray, hole: Uint8Array, holes: number, w: number, h: number, fill: string, label: string, projectDir: string | undefined): Promise<Filled> {
  const frac = holes / Math.max(1, w * h)
  if (!holes) return { data, how: '不用补（每个地方都有一帧没被挡住）', notes: [] }
  if (frac > 0.985) throw new Error('要去掉的人把整个画面都挡住了，算不出空景')
  const smooth = pushPull(data, hole, w, h)
  const wantSd = fill === 'sd' || (fill !== 'blur' && frac > 0.015)
  if (!wantSd) return { data: smooth, how: `${pct(frac)} 的地方一直被挡着，用周围的颜色抹平`, notes: [] }
  try {
    const sd = await sdInpaint(smooth, hole, w, h, label, projectDir)
    if (typeof sd === 'string') {
      return {
        data: smooth,
        how: `${pct(frac)} 的地方一直被挡着，用周围的颜色抹平（SD 局部重绘没做成）`,
        notes: [`SD 补洞没做成：${sd}。抹平的地方是一块糊，人原来站的位置看得出来；可以在「API 配置」里装一个本地出图模型后 fill:"sd" 重做，或者给 plateAssetId 用自己拍的空景`]
      }
    }
    return { data: sd, how: `${pct(frac)} 的地方一直被挡着，用本地 SD 局部重绘补上`, notes: [] }
  } catch (error) {
    return { data: smooth, how: `${pct(frac)} 的地方一直被挡着，用周围的颜色抹平`, notes: [`SD 补洞出错：${error instanceof Error ? error.message : String(error)}`] }
  }
}

type PlateOut = { asset: Asset; w: number; h: number; samples: number; how: string; holeFrac: number; notes: string[] }

function plateSize(asset: Asset): { w: number; h: number } {
  const long = clamp(Math.max(asset.width ?? 0, asset.height ?? 0) || 1280, 256, 1280)
  const aspect = assetAspect(asset)
  return aspect >= 1 ? { w: long, h: Math.max(2, Math.round(long / aspect)) } : { w: Math.max(2, Math.round(long * aspect)), h: long }
}

function plateAssetOf(path: string, source: Asset, w: number, h: number, frames: number, fps: number): Asset {
  return {
    id: createId('asset'),
    path,
    name: `${source.name} 空景`,
    kind: 'image',
    durationSec: Math.max(source.durationSec, frames / fps),
    durationFrames: Math.max(source.durationFrames, frames),
    width: w,
    height: h,
    hasAudio: false
  }
}

async function videoPlate(asset: Asset, rotos: Rotos, fill: string, frames: number, fps: number): Promise<PlateOut> {
  const notes: string[] = []
  const lo = rotos.t0
  const hi = rotos.t1
  const span = Math.max(0, hi - lo)
  const n = clamp(Math.round(span * 4), 8, 24)
  const secs = Array.from({ length: n }, (_, i) => r3(lo + (span * (i + 0.5)) / n))
  const { w: tw } = plateSize(asset)
  const grabbed = await grabFrames(asset, secs, tw, 256)
  if (!grabbed.length) throw new Error('抽不出画面，空景算不了')
  const w = grabbed[0].w
  const h = grabbed[0].h
  const frames2 = grabbed.filter((f) => f.w === w && f.h === h)
  const valid: Uint8Array[] = []
  const used: GrabbedFrame[] = []
  for (const f of frames2) {
    const mask = unionMaskAt(rotos.paths, f.sec, w, h, 0.6)
    if (!mask) continue
    const v = new Uint8Array(w * h)
    for (let p = 0; p < w * h; p += 1) v[p] = mask[p] ? 0 : 1
    valid.push(v)
    used.push(f)
  }
  if (used.length < 2) throw new Error('抽到的帧都不在跟踪范围里，空景算不了')
  const med = medianPlate(used, valid, w, h)
  // 机位：第一帧和最后一帧都没被挡的地方，亮度平均差多少
  let diff = 0
  let cnt = 0
  const first = used[0].data
  const last = used[used.length - 1].data
  for (let p = 0; p < w * h; p += 7) {
    if (!valid[0][p] || !valid[used.length - 1][p]) continue
    diff += Math.abs(lumaOf(first, p * 4) - lumaOf(last, p * 4))
    cnt += 1
  }
  const moving = cnt ? diff / cnt / 255 : 0
  if (moving > 0.08) notes.push(`镜头在动或光线在变（前后两帧背景平均差 ${pct(moving)}）：空景是一张静止图，人消失的那块背景会和周围对不上；这种镜头更适合用自己拍的空景（plateAssetId），或者换一段机位固定的`)
  const projectDir = projectDirFromFile(useEditor.getState().projectFilePath)
  const filled = await fillHoles(med.data, med.hole, med.holes, w, h, fill, asset.name, projectDir)
  notes.push(...filled.notes)
  const path = await saveRgba(filled.data, w, h, `${asset.name} 空景`, projectDir, '.jpg')
  return { asset: plateAssetOf(path, asset, w, h, frames, fps), w, h, samples: used.length, how: filled.how, holeFrac: med.holes / (w * h), notes }
}

async function imagePlate(asset: Asset, picked: Picked, choke: number, fill: string, frames: number, fps: number): Promise<PlateOut> {
  const notes: string[] = []
  const { w, h } = plateSize(asset)
  const data = await readImagePixels(asset.path, w, h)
  let mask: Uint8Array = new Uint8Array(w * h)
  if (picked.method === 'matting') {
    const cut = await window.desktop.cutoutCoverImage({ path: asset.path, mode: 'person', raw: true })
    if (!cut.ok) throw new Error(`人像抠图没做成：${'message' in cut ? String(cut.message) : ''}`)
    const px = await readImagePixels(cut.path, w, h)
    addAlpha(mask, w, h, px, w, h, 4, 3)
  } else {
    for (const person of picked.people) {
      const fg = person.points.filter((p) => p.label === 1).map((p) => [p.x, p.y] as [number, number])
      const bg = person.points.filter((p) => p.label === 0).map((p) => [p.x, p.y] as [number, number])
      const sam = await samAt(asset, 0, { box: person.box, points: fg, bgPoints: bg }, 1024)
      if (sam && 'missing' in sam) throw new Error(SAM_HINT)
      if (!sam) {
        notes.push(`${person.label}没分出来（给的点 / 框再准一点）`)
        continue
      }
      addAlpha(mask, w, h, sam.alpha, sam.w, sam.h)
    }
  }
  mask = dilate(mask, w, h, Math.max(2, Math.round(Math.max(w, h) * 0.006 * (1 + Math.max(0, choke)))))
  let holes = 0
  for (let p = 0; p < w * h; p += 1) holes += mask[p]
  if (!holes) throw new Error('一个人都没分出来，图没改')
  const projectDir = projectDirFromFile(useEditor.getState().projectFilePath)
  const filled = await fillHoles(data, mask, holes, w, h, fill === 'blur' ? 'blur' : 'sd', asset.name, projectDir)
  notes.push(...filled.notes)
  const path = await saveRgba(filled.data, w, h, `${asset.name} 去人`, projectDir, '.jpg')
  return { asset: plateAssetOf(path, asset, w, h, frames, fps), w, h, samples: 1, how: filled.how, holeFrac: holes / (w * h), notes }
}

// ── 主流程 ────────────────────────────────────────────────────────────

async function vanishTool(args: Raw, deps: PersonVanishDeps): Promise<AgentToolResult> {
  const project = useEditor.getState().project
  const timelineId = project.activeTimelineId
  const timeline = getTimeline(project, timelineId)
  const fps = Math.max(1, project.fps)
  const host = hostOf(args, project, timeline)
  if (typeof host === 'string') return fail(host)
  const asset = project.assets.find((a) => a.id === host.assetId)
  if (!asset) return fail('这段画面的素材不在素材库里')
  const isImage = asset.kind === 'image'
  const hs = host.startFrame
  const he = clipEndFrame(host)
  const startSec = num(args.startSec)
  const endSec = num(args.endSec)
  const F0 = clamp(startSec !== undefined ? Math.round(startSec * fps) : hs, hs, he - 1)
  const F1 = clamp(endSec !== undefined ? Math.round(endSec * fps) : he, F0 + 1, he)
  const opacity = clamp(num(args.opacity) ?? 1, 0.05, 1)
  const choke = clamp(num(args.choke) ?? 0.45, -1, 1)
  const fillRaw = str(args.fill)
  const fill = fillRaw === 'sd' || fillRaw === 'blur' ? fillRaw : 'auto'
  const atSec = num(args.atSec)
  const refFrame = clamp(atSec !== undefined ? Math.round(atSec * fps) : F0 + Math.min(2, F1 - F0 - 1), F0, F1 - 1)
  const refSec = isImage ? 0 : sourceSecAt(host, refFrame - hs, fps)
  const srcA = sourceSecAt(host, F0 - hs, fps)
  const srcB = sourceSecAt(host, F1 - hs, fps)
  const search = clamp(num(args.searchSec) ?? 1.5, 0, 8)
  const s0 = Math.max(0, srcA - search)
  const s1 = Math.min(Math.max(srcB, asset.durationSec || srcB), srcB + search)

  // 用户自己的空景
  const plateRef = str(args.plateAssetId)
  const userPlate = plateRef ? project.assets.find((a) => a.id === plateRef || a.name === plateRef) : undefined
  if (plateRef && !userPlate) return fail(`素材库里没有空景「${plateRef}」`)
  if (userPlate && userPlate.kind !== 'image' && userPlate.kind !== 'video') return fail(`「${userPlate.name}」不是图片 / 视频`)
  if (userPlate && isImage) return fail('图片宿主不用空景：直接去掉人出一张新图（不传 plateAssetId）')

  const picked = await pickPeople(args, asset, refSec, deps)
  if (typeof picked === 'string') return fail(picked)
  const { segs, note: segNote } = await segmentsOf(args, project, timeline, F0, F1)
  const removed = segs.filter((s) => s.removed)
  if (!removed.length) return fail('切换点排下来没有一段是「人消失」的（startWith / switchSec 再看看）')
  const longest = Math.max(...removed.map((s) => s.b - s.a))
  if (userPlate?.kind === 'video' && userPlate.durationFrames < longest) {
    return fail(`空景视频「${userPlate.name}」只有 ${r2(userPlate.durationFrames / fps)} 秒，比要消失的那一段（${r2(longest / fps)} 秒）短`)
  }
  const notes: string[] = [...picked.notes]
  if (segNote) notes.push(segNote)
  const plan = {
    画面: `${r2(F0 / fps)}–${r2(F1 / fps)} 秒「${asset.name}」${isImage ? '（图片）' : ''}`,
    去掉: picked.method === 'matting' ? '画面里所有人（人像抠像）' : picked.people.map((p) => p.label).join('、'),
    ...(picked.faces.length ? { 认出的脸: picked.faces.map((f, i) => ({ 序号: i, 外框: f.box.map(r3), ...(f.role ? { 处理: f.role } : {}) })) } : {}),
    方式: picked.method === 'matting' ? '人像抠像出逐帧遮罩' : `SAM 2.1 逐个跟踪（${picked.people.length} 人）`,
    空景: userPlate ? `用素材「${userPlate.name}」` : isImage ? '这张图去掉人后补洞' : `前后多看 ${r2(search)} 秒，按亮度取中位数 + 补洞（${fill}）`,
    消失程度: opacity >= 0.999 ? '完全消失' : `透出 ${Math.round(opacity * 100)}%（半透明鬼影）`,
    段: segs.map((s) => ({ 时间: `${r2(s.a / fps)}–${r2(s.b / fps)}s`, 人: s.removed ? '消失' : '原样' }))
  }
  if (args.dryRun === true) return json({ ok: true, dryRun: true, ...plan, 参考帧: `${r2(refFrame / fps)} 秒`, ...(notes.length ? { 说明: notes } : {}) })

  // ① 逐帧轮廓（视频）
  let rotos: Rotos | null = null
  if (!isImage) {
    if (picked.method === 'matting') {
      const fx = await deps.mattingEffect()
      if (!fx) return fail('本机没装人像抠像模型（install_model 装 modnet-preview，约 25 MB）')
      const r = await mattePeople(fx, asset, s0, s1, fps)
      if (typeof r === 'string') return fail(r)
      rotos = r
    } else {
      const r = await trackPeople(asset, picked.people, clamp(refSec, s0, s1), s0, s1)
      if (typeof r === 'string') return fail(r)
      if ('missing' in r) return fail(SAM_HINT)
      rotos = r
    }
    notes.push(...rotos.lost)
    const loads = await Promise.all(rotos.paths.map((p) => warmRoto(p, window.desktop.toMediaUrl) ?? Promise.resolve(true)))
    if (loads.some((ok) => !ok)) return fail('逐帧遮罩文件读不回来（工程缓存目录不可写？）')
    if (rotos.t0 > srcA + 0.05 || rotos.t1 < srcB - 0.05) notes.push(`跟踪只覆盖到素材 ${r2(rotos.t0)}–${r2(rotos.t1)} 秒（这段要 ${r2(srcA)}–${r2(srcB)} 秒），超出的部分人不会消失`)
  }

  // ② 空景
  let plate: PlateOut | null = null
  if (!userPlate) {
    try {
      plate = isImage ? await imagePlate(asset, picked, choke, fill, F1 - F0, fps) : await videoPlate(asset, rotos as Rotos, fill, F1 - F0, fps)
    } catch (error) {
      return fail(`空景没算出来：${error instanceof Error ? error.message : String(error)}`)
    }
    notes.push(...plate.notes)
  } else if (Math.abs(assetAspect(userPlate) - assetAspect(asset)) / assetAspect(asset) > 0.02) {
    notes.push(`空景「${userPlate.name}」的画面比例和原画面不一样，摆出来对不齐；最好用同一机位、同一分辨率拍的`)
  }
  const plateAsset = plate ? plate.asset : (userPlate as Asset)

  // ③ 落地：锚点轨上方依次 —— 空景、空景的效果、复制、逐帧遮罩、复制的效果
  const now = useEditor.getState().project
  const tl = getTimeline(now, timelineId)
  const hostNow = tl.clips.find((c) => c.id === host.id)
  if (!hostNow) return fail('这段画面在处理过程中被删了')
  let tracks: Track[] = tl.tracks
  let assets = plate ? [...now.assets, plate.asset] : now.assets
  if (userPlate?.kind === 'image' && userPlate.durationFrames < longest) {
    // 静图没有长度可言：把素材时长拉到够用（图片默认只记 5 秒）
    assets = assets.map((a) => (a.id === userPlate.id ? { ...a, durationFrames: longest, durationSec: Math.max(a.durationSec, longest / fps) } : a))
  }
  const mirrors = removed.map((s) => staticEffectsOf(now, tl, hostNow, s.a))
  const lanes = Math.max(0, ...mirrors.map((list) => list.length))
  if (mirrors.flat().some((c) => c.paramTracks && Object.keys(c.paramTracks).length)) notes.push('原画面上有带关键帧的效果，抄过来的是静态值，动起来人消失的那块会错位')
  let below = anchorTrack(now, tl, hostNow.trackId, F0, F1)
  const stack = (): string => {
    const ins = insertTrackRelative(tracks, below, 'above')
    if (!ins) throw new Error('新轨道建不出来')
    tracks = ins.tracks
    below = ins.track.id
    return ins.track.id
  }
  const fxClip = (effectId: string, trackId: string, a: number, b: number, values: Raw): Clip => {
    const ens = ensureEffectAsset(assets, effectId, fps)
    if (!ens) throw new Error(`预览引擎里没有效果 ${effectId}`)
    assets = ens.assets
    const def = effectAssetById(effectId)
    const v = values as Record<string, number | string | boolean>
    return {
      id: createId('clip'),
      assetId: ens.asset.id,
      trackId,
      startFrame: a,
      inFrame: 0,
      outFrame: b - a,
      volume: 1,
      opacity: 1,
      hasVideo: true,
      hasAudio: false,
      effect: { id: effectId, durationFrames: b - a, params: def ? compactEffectParams(def, v) : v }
    }
  }
  const added: Clip[] = []
  const layers: Raw = {}
  try {
    const plateTrack = stack()
    const plateFx = Array.from({ length: lanes }, () => stack())
    const copyTrack = isImage ? '' : stack()
    const maskTrack = isImage ? '' : stack()
    const copyFx = isImage ? [] : Array.from({ length: lanes }, () => stack())
    const speed = hostNow.audio?.speed && hostNow.audio.speed > 0 ? hostNow.audio.speed : 1
    const plateIsVideo = plateAsset.kind === 'video'
    removed.forEach((s, i) => {
      const len = s.b - s.a
      // 自己拍的空景视频：从头接着往后播（和原画面的时间无关）
      const plateIn = plateIsVideo ? clamp(s.a - F0, 0, Math.max(0, plateAsset.durationFrames - len)) : 0
      added.push({
        id: createId('clip'),
        assetId: plateAsset.id,
        trackId: plateTrack,
        startFrame: s.a,
        inFrame: plateIn,
        outFrame: plateIn + len,
        volume: 0,
        opacity,
        hasVideo: true,
        hasAudio: false,
        ...(hostNow.face ? { face: { ...hostNow.face } } : {})
      })
      mirrors[i].forEach((e, j) => added.push(fxClip(e.effect?.id as string, plateFx[j], s.a, s.b, plainParams(e.effect?.params))))
      if (isImage) return
      const srcIn = Math.max(0, Math.round(hostNow.inFrame + (s.a - hs) * speed))
      added.push({
        id: createId('clip'),
        assetId: hostNow.assetId,
        trackId: copyTrack,
        startFrame: s.a,
        inFrame: srcIn,
        outFrame: srcIn + len,
        volume: 0,
        opacity: 1,
        hasVideo: true,
        hasAudio: false,
        ...(hostNow.face ? { face: { ...hostNow.face } } : {}),
        ...(speed !== 1 && hostNow.audio ? { audio: { ...hostNow.audio } } : {})
      })
      added.push(fxClip(ROTO_MASK_ID, maskTrack, s.a, s.b, { rotos: (rotos as Rotos).paths.join('|'), asset: hostNow.assetId, invert: true, choke: r2(choke), soften: 0.5 }))
      mirrors[i].forEach((e, j) => added.push(fxClip(e.effect?.id as string, copyFx[j], s.a, s.b, plainParams(e.effect?.params))))
    })
    layers.空景轨 = plateTrack
    if (!isImage) {
      layers.复制轨 = copyTrack
      layers.遮罩轨 = maskTrack
    }
    if (lanes) layers.抄过来的效果 = `${lanes} 条（${[...new Set(mirrors.flat().map((c) => c.effect?.id))].join('、')}）`
  } catch (error) {
    return fail(`没落地：${error instanceof Error ? error.message : String(error)}`)
  }
  const clips = [...tl.clips, ...added]
  useEditor.setState({ project: { ...mapTimeline(now, timelineId, (item) => syncTimelineTracks({ ...item, tracks, clips })), assets } })
  previewLog.info('agent', '人物显隐', { 素材: asset.name, 方式: picked.method, 人数: picked.people.length, 段: removed.length, 空景: plate?.how ?? 'user' })
  const grab = [...removed.slice(0, 2).map((s) => r2((s.a + (s.b - s.a) / 2) / fps))]
  const orig = segs.find((s) => !s.removed)
  if (orig) grab.push(r2((orig.a + (orig.b - orig.a) / 2) / fps))
  return json({
    ok: true,
    message: `人物显隐做好了：${plan.画面}，${removed.length} 段里「${plan.去掉}」${opacity >= 0.999 ? '消失' : '变成半透明'}`,
    ...plan,
    空景图: { 素材: plateAsset.id, ...(plate ? { 路径: plate.asset.path, 尺寸: `${plate.w}×${plate.h}`, 取样: `${plate.samples} 帧`, 补洞: plate.how } : {}) },
    层: layers,
    片段: added.filter((c) => !c.effect).map((c) => c.id),
    ...(notes.length ? { 说明: notes } : {}),
    抓帧: grab,
    检查: '抓帧看：人消失的那块有没有残影 / 鬼边（choke 调大一点再挖宽些）、背景对不对得上（镜头动了就会错位）、补洞的地方糊不糊（fill:"sd" 或者给 plateAssetId）；影子和倒影不会跟着消失'
  })
}

export async function runPersonVanishTool(name: string, args: Raw, deps: PersonVanishDeps): Promise<AgentToolResult | null> {
  if (!PERSON_VANISH_TOOL_NAMES.has(name)) return null
  try {
    return await vanishTool(args, deps)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    previewLog.warn('agent', '人物显隐失败', { message })
    return fail(`没做成：${message}`)
  }
}
