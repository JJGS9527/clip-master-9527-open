import { EffectMembers } from './effectMembers'
import type { ObjectChange } from './objectLayers'
import { numParam, strParam, type MotionValues } from './motionParams'
import { previewLog } from './previewLog'
import type { SplitBox, SplitPaintSource } from './split'
import { growLayersFromNearness, growOffsetAt, growSchedule, syntheticNearness, type GrowLayers, type GrowOrder, type GrowTiming } from './growLayers'

export { GROW_REF_SEC } from './growLayers'

/**
 * 万物生长（fx-split-grow）：每张照片从上一张上面「长出来」—— 近处的地面先从画面底边升上来，
 * 建筑、树一块块从近到远升起（远处的从近处后面冒出来），天空最后升上来盖满。
 * 分层和时间的算法在 growLayers.ts，这里只管画。参考片拆解见 growLayers.ts 开头。
 *
 * ## 怎么画
 *
 * 每张照片对应方案里的一段（plan.ph[i]：t = 这张从效果条第几秒开始长，g = 长多久，m = 深度图路径），
 * 按「这张照片从效果条第几秒开始」对上号（和几何块遮罩卡点同一个办法）。
 * 已经长完的最后一张整幅画在底下；后面正在长的那张，按远 → 近一块块叠上去：
 * 每块 = 照片 × 这块的遮罩，往下挪 offset（还没升到位的那一截在画面底边外面 / 被近处的块挡住），动的时候竖向动态模糊。
 * 落定的相邻几块合成一次画（遮罩并在一起，缓存），块与块之间的接缝靠遮罩往外扩 1 像素盖住
 * （落定的块画的都是照片原位的像素，多盖一点不会错）。
 *
 * 画在主画布上（GPU）：分屏效果直接画进目标画布，不经过效果链那张开了 willReadFrequently 的软件画布 ——
 * 一帧二三十次整幅 drawImage 在软件画布上要几十毫秒。
 *
 * 没有方案 / 对不上（手动加的效果条）：按开始先后，每张用面板上的「每张长多久」从示意深度图长出来。
 */

export const GROW_ID = 'fx-split-grow'

/** t = 这张开始长（秒，相对效果条起点），g = 长多久（秒，0 = 直接整张），m = 深度图（主进程 depthService 写的 PNG） */
export type GrowPhase = { t: number; g: number; m?: string }
/** c = 这一次落地放的照片片段 id（重做时按它删掉旧的） */
export type GrowPlan = { v: 1; ph: GrowPhase[]; c?: string[] }

export function encodeGrowPlan(plan: GrowPlan): string {
  const r = (v: number): number => Math.round(v * 10000) / 10000
  return JSON.stringify({
    v: 1,
    ph: plan.ph.map((ph) => ({ t: r(ph.t), g: r(ph.g), ...(ph.m ? { m: ph.m } : {}) })),
    ...(plan.c?.length ? { c: plan.c } : {})
  })
}

let planCacheRaw = ''
let planCache: GrowPlan | null = null

export function decodeGrowPlan(raw: unknown): GrowPlan | null {
  if (typeof raw !== 'string' || !raw.trim()) return null
  if (raw === planCacheRaw) return planCache
  let out: GrowPlan | null = null
  try {
    const parsed = JSON.parse(raw) as { ph?: unknown; c?: unknown }
    if (parsed && Array.isArray(parsed.ph)) {
      const ph: GrowPhase[] = []
      for (const item of parsed.ph) {
        if (!item || typeof item !== 'object') continue
        const o = item as Record<string, unknown>
        const t = Number(o.t)
        const g = Number(o.g)
        if (!Number.isFinite(t)) continue
        ph.push({ t, g: Number.isFinite(g) ? Math.max(0, g) : 1.1, ...(typeof o.m === 'string' && o.m ? { m: o.m } : {}) })
      }
      ph.sort((a, b) => a.t - b.t)
      out = { v: 1, ph, ...(Array.isArray(parsed.c) ? { c: parsed.c.filter((x): x is string => typeof x === 'string') } : {}) }
    }
  } catch {
    out = null
  }
  planCacheRaw = raw
  planCache = out
  return out
}

/** 方案里写着的深度图（引擎的准备遍按它预先解码，导出等它们落地） */
export function growPlanMaps(raw: unknown): string[] {
  const plan = decodeGrowPlan(raw)
  return plan ? [...new Set(plan.ph.map((ph) => ph.m).filter((m): m is string => Boolean(m)))] : []
}

// ── 深度图 → 分层（按图片对象缓存） ─────────────────────────────────

/** 解码好的图；'pending' = 正在解码（这一帧先不画那张）；null = 读不到（用示意分层） */
export type GrowImageLookup = (path: string) => CanvasImageSource | 'pending' | null
let imageLookup: GrowImageLookup = () => null

/** 引擎每轮合成前装上（预览、导出、复合片段子引擎各用各的静帧缓存） */
export function setGrowImageLookup(lookup: GrowImageLookup): void {
  imageLookup = lookup
}

type Mask = { canvas: HTMLCanvasElement; x0: number; y0: number; w: number; h: number }

type Prepared = {
  layers: GrowLayers
  masks: Array<Mask | null>
  /** 落定的一段（相邻几块）并在一起的遮罩，键 = 块号 */
  unions: Map<string, HTMLCanvasElement>
  synthetic: boolean
}

const prepared = new WeakMap<object, Map<string, Prepared>>()
const syntheticPrepared = new Map<string, Prepared>()
let readCanvas: HTMLCanvasElement | null = null
const warnedMissing = new Set<string>()

function canvasOf(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = Math.max(1, w)
  c.height = Math.max(1, h)
  return c
}

function sizeOf(img: CanvasImageSource): { w: number; h: number } {
  const anyImg = img as { naturalWidth?: number; naturalHeight?: number; videoWidth?: number; videoHeight?: number; width?: number; height?: number }
  const w = anyImg.naturalWidth || anyImg.videoWidth || Number(anyImg.width) || 0
  const h = anyImg.naturalHeight || anyImg.videoHeight || Number(anyImg.height) || 0
  return { w, h }
}

/** 深度图的近度（R 通道）。读不了（没解完、跨域被污染）返回 null */
function readNearness(img: CanvasImageSource): { near: Uint8Array; w: number; h: number } | null {
  const { w, h } = sizeOf(img)
  if (w < 2 || h < 2 || typeof document === 'undefined') return null
  if (!readCanvas) readCanvas = document.createElement('canvas')
  readCanvas.width = w
  readCanvas.height = h
  const ctx = readCanvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  try {
    ctx.clearRect(0, 0, w, h)
    ctx.drawImage(img, 0, 0, w, h)
    const data = ctx.getImageData(0, 0, w, h).data
    const near = new Uint8Array(w * h)
    for (let p = 0, i = 0; p < near.length; p += 1, i += 4) near[p] = data[i]
    return { near, w, h }
  } catch {
    return null
  }
}

function prepare(layers: GrowLayers, synthetic: boolean): Prepared {
  return { layers, masks: layers.elems.map(() => null), unions: new Map(), synthetic }
}

/**
 * 遮罩只给最近用过的几张照片留着：一张照片的遮罩 + 并起来的遮罩最多几十 MB，几十张照片都留着就是上 GB。
 * 分层（labels）很小，一直留着；被挤掉的照片再用到时遮罩重做一遍（一张十几毫秒）。
 */
const KEEP_MASKS = 3
const recentMasks: Prepared[] = []

function touchMasks(prep: Prepared): void {
  const at = recentMasks.indexOf(prep)
  if (at === recentMasks.length - 1 && at >= 0) return
  if (at >= 0) recentMasks.splice(at, 1)
  recentMasks.push(prep)
  while (recentMasks.length > KEEP_MASKS) {
    const old = recentMasks.shift()
    if (!old) break
    old.masks.fill(null)
    old.unions.clear()
  }
}

/**
 * 这张照片的分层。方案里写着深度图、但这个引擎还没解码好（预览刚开始的头一两帧）返回 null：
 * 这一帧先不画它（和「还没开始长」一样），解码好引擎会补画 —— 不先拿示意分层顶着，免得长到一半换了一套块。
 * 导出的准备遍会等深度图落地（stillPending），不会走到这里。没写深度图（手动加的效果条、缩略图）用示意分层。
 */
function preparedFor(map: string | undefined, bands: number): Prepared | null {
  const found = map ? imageLookup(map) : null
  if (found === 'pending') return null
  const img = found
  if (map && !img && !warnedMissing.has(map)) {
    // 读不到的深度图（缓存被清了 / 文件坏了）：这张按示意的远近长，不让它一直不出来
    warnedMissing.add(map)
    previewLog.warnOnce(`grow-map:${map}`, 'effect', '万物生长的深度图读不到（缓存被清了？），这张按示意的远近长；重调 make_grow_beats 会重算', { map })
  }
  if (img) {
    let byBands = prepared.get(img as object)
    const hit = byBands?.get(String(bands))
    if (hit) return hit
    const read = readNearness(img)
    if (read) {
      const made = prepare(growLayersFromNearness(read.near, read.w, read.h, { bands }), false)
      if (!byBands) {
        byBands = new Map()
        prepared.set(img as object, byBands)
      }
      byBands.set(String(bands), made)
      return made
    }
  }
  const key = String(bands)
  const hit = syntheticPrepared.get(key)
  if (hit) return hit
  const made = prepare(growLayersFromNearness(syntheticNearness(320, 180), 320, 180, { bands }), true)
  syntheticPrepared.set(key, made)
  return made
}

/** 这块的遮罩（外接框那么大，往外扩 1 像素盖住和邻块的接缝） */
function maskOf(prep: Prepared, k: number): Mask | null {
  const cached = prep.masks[k]
  if (cached) return cached
  const { w, h, labels, elems } = prep.layers
  const e = elems[k]
  if (!e) return null
  const x0 = Math.max(0, e.x0 - 1)
  const y0 = Math.max(0, e.y0 - 1)
  const x1 = Math.min(w - 1, e.x1 + 1)
  const y1 = Math.min(h - 1, e.y1 + 1)
  const mw = x1 - x0 + 1
  const mh = y1 - y0 + 1
  const canvas = canvasOf(mw, mh)
  const ctx = canvas?.getContext('2d')
  if (!canvas || !ctx) return null
  const img = ctx.createImageData(mw, mh)
  const d = img.data
  for (let y = y0; y <= y1; y += 1) {
    const row = y * w
    for (let x = x0; x <= x1; x += 1) {
      const p = row + x
      const on =
        labels[p] === k ||
        (x > 0 && labels[p - 1] === k) ||
        (x + 1 < w && labels[p + 1] === k) ||
        (y > 0 && labels[p - w] === k) ||
        (y + 1 < h && labels[p + w] === k)
      if (!on) continue
      const i = ((y - y0) * mw + (x - x0)) * 4
      d[i] = 255
      d[i + 1] = 255
      d[i + 2] = 255
      d[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const mask: Mask = { canvas, x0, y0, w: mw, h: mh }
  prep.masks[k] = mask
  return mask
}

/** 几块并在一起的遮罩（整张深度图那么大） */
function unionOf(prep: Prepared, ids: number[]): HTMLCanvasElement | null {
  const key = ids.join(',')
  const hit = prep.unions.get(key)
  if (hit) return hit
  const { w, h } = prep.layers
  const canvas = canvasOf(w, h)
  const ctx = canvas?.getContext('2d')
  if (!canvas || !ctx) return null
  for (const k of ids) {
    const m = maskOf(prep, k)
    if (m) ctx.drawImage(m.canvas, m.x0, m.y0)
  }
  prep.unions.set(key, canvas)
  // 一张照片长的过程里不同的组合有限（十几种）；超过就丢最早的
  if (prep.unions.size > 24) prep.unions.delete(prep.unions.keys().next().value as string)
  return canvas
}

/** 下一张的分层和遮罩趁空闲先做好，免得它开始长的那一帧卡一下 */
const warming = new Set<string>()
function prefetch(map: string | undefined, bands: number): void {
  if (!map || typeof setTimeout === 'undefined') return
  const key = `${map}|${bands}`
  if (warming.has(key)) return
  const img = imageLookup(map)
  if (!img || img === 'pending' || prepared.get(img as object)?.has(String(bands))) return
  warming.add(key)
  setTimeout(() => {
    try {
      const prep = preparedFor(map, bands)
      if (prep) {
        touchMasks(prep)
        for (let k = 0; k < prep.layers.elems.length; k += 1) maskOf(prep, k)
      }
    } finally {
      warming.delete(key)
    }
  }, 0)
}

// ── 画 ───────────────────────────────────────────────────────────────

type Style = { controls?: EffectMembers; clock: number; contain: boolean; bands: number; order: GrowOrder; speed: number; blur: number; frameSec: number }

function clamp(v: number, a: number, b: number): number {
  return Math.min(b, Math.max(a, v))
}

function boxOf(src: SplitPaintSource, width: number, height: number, contain: boolean): SplitBox {
  const srcW = Math.max(1, src.srcW ?? width)
  const srcH = Math.max(1, src.srcH ?? height)
  const s = contain ? Math.min(width / srcW, height / srcH) : Math.max(width / srcW, height / srcH)
  return { x: (width - srcW * s) / 2, y: (height - srcH * s) / 2, w: srcW * s, h: srcH * s }
}

/** 三张复用的离屏画布：照片整幅 / 照片 × 遮罩 / 动态模糊的累加 */
const scratch: Record<'src' | 'tmp' | 'acc', HTMLCanvasElement | null> = { src: null, tmp: null, acc: null }

function scratchCtx(name: 'src' | 'tmp' | 'acc', w: number, h: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null
  let c = scratch[name]
  if (!c) {
    c = document.createElement('canvas')
    scratch[name] = c
  }
  if (c.width !== w || c.height !== h) {
    c.width = w
    c.height = h
  }
  const ctx = c.getContext('2d')
  if (!ctx) return null
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.filter = 'none'
  return ctx
}

function paintFull(dest: CanvasRenderingContext2D, src: SplitPaintSource, box: SplitBox): void {
  dest.globalAlpha = clamp(src.opacity, 0, 1)
  src.paint(dest, box)
  dest.globalAlpha = 1
}

type Item = { src: SplitPaintSource; age: number; g: number; map?: string; phase?: number }

function regionPresent(st: Style, item: Item): boolean {
  if (!st.controls || item.phase == null) return false
  const prefix = 'grow-' + item.phase + '/'
  return st.controls.keys.has(prefix + '0')
}

function regionTransform(dest: CanvasRenderingContext2D, e: ObjectChange, cx: number, cy: number,
  width: number, height: number): void {
  dest.translate(cx + width * (e.x ?? 0), cy + height * (e.y ?? 0))
  if (e.angle) dest.rotate(e.angle * Math.PI / 180)
  if (e.size != null) dest.scale(e.size,e.size)
  dest.translate(-cx,-cy)
  if (e.alpha != null) dest.globalAlpha *= clamp(e.alpha,0,1)
}

function fullPhoto(dest: CanvasRenderingContext2D, item: Item, box: SplitBox, st: Style, W:number, H:number) {
  if (!regionPresent(st,item)) return paintFull(dest,item.src,box)
  for (const edit of st.controls!.at('grow-'+item.phase+'/0')) {
    dest.save()
    regionTransform(dest,edit,W/2,H/2,W,H)
    item.src.paint(dest,box)
    dest.restore()
  }
}

/**
 * 一张正在长的照片：远 → 近一块块画（还没开始的不画、落定的相邻几块一次画、动着的单画 + 动态模糊）。
 * 全部落定了直接整幅画。
 */
function paintGrowing(dest: CanvasRenderingContext2D, width: number, height: number, item: Item, st: Style): void {
  const box = boxOf(item.src, width, height, st.contain)
  if (item.g <= 0) {
    fullPhoto(dest,item,box,st,width,height)
    return
  }
  const prep = preparedFor(item.map, st.bands)
  if (!prep) return
  touchMasks(prep)
  const { w: mw, h: mh, elems } = prep.layers
  const n = elems.length
  if (!n) {
    fullPhoto(dest,item,box,st,width,height)
    return
  }
  const sx = box.w / mw
  const sy = box.h / mh
  const tops = elems.map((e) => box.y + e.y0 * sy)
  const timing: GrowTiming[] = growSchedule(tops, height, item.g, { order: st.order, speed: st.speed })
  const offsets = timing.map((t) => growOffsetAt(t, item.age))
  const custom = regionPresent(st,item)
  if (!custom && offsets.every((o) => o === 0)) {
    paintFull(dest, item.src, box)
    return
  }
  if (!custom && offsets.every((o) => o === null)) return
  const srcCtx = scratchCtx('src', width, height)
  const tmpCtx = scratchCtx('tmp', width, height)
  if (!srcCtx || !tmpCtx) return
  // 照片的重采样和直接画进目标时一样（落定的块和长完整幅画的像素一致，长完那一下不跳）
  srcCtx.imageSmoothingEnabled = dest.imageSmoothingEnabled
  srcCtx.imageSmoothingQuality = dest.imageSmoothingQuality
  srcCtx.clearRect(0, 0, width, height)
  srcCtx.globalAlpha = clamp(item.src.opacity, 0, 1)
  item.src.paint(srcCtx, box)
  srcCtx.globalAlpha = 1
  const srcCanvas = srcCtx.canvas
  /** tmp = 照片 × 遮罩（遮罩按深度图像素摆到照片的框里） */
  const masked = (mask: CanvasImageSource, mx: number, my: number, mW: number, mH: number): HTMLCanvasElement => {
    tmpCtx.globalCompositeOperation = 'copy'
    tmpCtx.drawImage(srcCanvas, 0, 0)
    tmpCtx.globalCompositeOperation = 'destination-in'
    tmpCtx.drawImage(mask, box.x + mx * sx, box.y + my * sy, mW * sx, mH * sy)
    tmpCtx.globalCompositeOperation = 'source-over'
    return tmpCtx.canvas
  }
  let run: number[] = []
  const flush = (): void => {
    if (!run.length) return
    const ids = [...run].sort((a, b) => a - b)
    run = []
    const union = unionOf(prep, ids)
    if (!union) return
    dest.drawImage(masked(union, 0, 0, mw, mh), 0, 0)
  }
  const shutter = st.blur * (st.frameSec > 0 ? st.frameSec : 1 / 30)
  const pxStep = Math.max(2, height / 360)
  const drawRegion = (k: number, age: number, edit?: ObjectChange): void => {
    const off = edit ? growOffsetAt(timing[k], age) : offsets[k]
    if (off === null || edit?.alpha === 0) return
    if (!edit && off === 0) {
      run.push(k)
      return
    }
    flush()
    const m = maskOf(prep,k)
    if (!m) return
    const layer = masked(m.canvas, m.x0, m.y0, m.w, m.h)
    const t = timing[k]
    const a = growOffsetAt(t, age - shutter / 2) ?? t.travel
    const b = growOffsetAt(t, age + shutter / 2) ?? t.travel
    const span = Math.abs(a - b)
    const samples = shutter > 0 ? Math.round(clamp(Math.ceil(span / pxStep), 1, 16)) : 1
    const accCtx = samples > 1 ? scratchCtx('acc', width, height) : null
    if (edit) {
      dest.save()
      regionTransform(dest,edit,box.x+(m.x0+m.w/2)*sx,box.y+(m.y0+m.h/2)*sy+off,width,height)
    }
    try {
      if (!accCtx) {
        dest.drawImage(layer,0,off)
        return
      }
      accCtx.clearRect(0, 0, width, height)
      accCtx.globalCompositeOperation = 'lighter'
      accCtx.globalAlpha = 1 / samples
      for (let s = 0; s < samples; s++) {
        const at = age - shutter / 2 + (shutter * (s + 0.5)) / samples
        accCtx.drawImage(layer, 0, growOffsetAt(t, at) ?? t.travel)
      }
      accCtx.globalAlpha = 1
      accCtx.globalCompositeOperation = 'source-over'
      dest.drawImage(accCtx.canvas,0,0)
    } finally {
      if (edit) dest.restore()
    }
  }
  if (custom) {
    const prefix = 'grow-' + item.phase + '/'
    for (const edit of st.controls!.state!.items) {
      if (!edit.key.startsWith(prefix)) continue
      const k = Number(edit.key.slice(prefix.length))
      if (!elems[k]) continue
      const age = item.age + (edit.time - st.clock)
      const original = Math.abs(edit.time-st.clock)<1e-5 && Object.keys(edit).length === 2
      drawRegion(k,age,original ? undefined : edit)
    }
  } else {
    for (let k = n-1; k >= 0; k--) drawRegion(k,item.age)
  }
  flush()
}

/** 方案里开始时间和 t 对得上的那一段（片段起点按帧取整过，误差远小于半帧），没有返回 -1 */
function findPhase(plan: GrowPlan | null, t: number, frameSec: number): number {
  if (!plan || !plan.ph.length) return -1
  const tol = Math.max(0.02, frameSec * 0.5)
  let best = -1
  for (let i = 0; i < plan.ph.length; i += 1) {
    const d = Math.abs(plan.ph[i].t - t)
    if (d <= tol && (best < 0 || d < Math.abs(plan.ph[best].t - t))) best = i
  }
  return best
}

export function paintGrow(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  sources: SplitPaintSource[],
  values: MotionValues,
  time: number,
  frameSec = 0
): void {
  const parts = new EffectMembers(values)
  // Preserve the native full-photo and merged-mask fast paths until an
  // individual region is edited, trimmed, reordered or copied.
  const edited = parts.state && (parts.state.reordered || [...parts.keys].some(key => {
    if (!key.startsWith('grow-') || key === 'grow-bg') return false
    const edits = parts.at(key)
    return edits.length !== 1 || Object.keys(edits[0]).length !== 2 || Math.abs(edits[0].time-time)>1e-5
  }))
  const st: Style = {
    clock: time, controls: edited ? parts : undefined,
    contain: strParam(values, 'fit', 'cover') === 'contain',
    bands: Math.round(clamp(numParam(values, 'bands', 4), 2, 6)),
    order: strParam(values, 'order', 'near') === 'far' ? 'far' : 'near',
    speed: clamp(numParam(values, 'speed', 1), 0.25, 4),
    blur: clamp(numParam(values, 'blur', 1), 0, 3),
    frameSec
  }
  const bgColor = strParam(values, 'bgColor', '#000000')
  const fallbackG = clamp(numParam(values, 'growSec', 1.1), 0.2, 6)
  dest.save()
  dest.globalCompositeOperation = 'source-over'
  dest.globalAlpha = 1
  dest.filter = 'none'
  for (const edit of parts.at('grow-bg',time)) {
    dest.globalAlpha = clamp(edit.alpha ?? 1,0,1)
    dest.fillStyle = edit.tint ?? bgColor
    dest.fillRect(0,0,width,height)
  }
  dest.globalAlpha = 1
  try {
    if (!sources.length) return
    /**
     * 面板缩略图：几路素材是同一刻开始的（localSec 一样），没有先后 —— 一轮轮换着长：
     * 每轮 0.75 秒长完、停 0.24 秒；封面取在 2.4 秒缩略图的 0.62 处（1.49 秒），正好是第二轮长到一半。
     */
    const demo = sources.length > 1 && sources.every((s) => Math.abs((s.localSec ?? time) - (sources[0].localSec ?? time)) < 1e-3)
    if (demo) {
      const grow = 0.75
      const cycle = grow + 0.24
      const idx = Math.max(0, Math.floor(time / cycle))
      const ring = [...sources].sort((a, b) => (a.lane ?? 1) - (b.lane ?? 1))
      const base = ring[idx % ring.length]
      const top = ring[(idx + 1) % ring.length]
      paintFull(dest, base, boxOf(base, width, height, st.contain))
      paintGrowing(dest, width, height, { src: top, age: time - idx * cycle, g: grow }, { ...st, frameSec: frameSec || 1 / 30 })
      return
    }
    const plan = decodeGrowPlan(values.plan)
    let items: Item[] = []
    if (plan) {
      for (const src of sources) {
        const age = src.localSec ?? time
        const i = findPhase(plan, time - age, frameSec)
        if (i < 0) continue
        items.push({ src, age, g: plan.ph[i].g, map: plan.ph[i].m, phase:i })
        // 下一张的分层先在空闲里做好
        prefetch(plan.ph[i + 1]?.m, st.bands)
      }
    }
    if (!items.length) {
      // 对不上方案：按开始先后，每张用面板上的时长从示意深度图长出来
      items = sources.map((src) => ({ src, age: src.localSec ?? time, g: fallbackG }))
    }
    items.sort((a, b) => (a.src.startSec ?? time - a.age) - (b.src.startSec ?? time - b.age) || (a.src.lane ?? 1) - (b.src.lane ?? 1))
    // 最后一张已经长完的整幅画在底下，它之前的都被盖住了
    let base = -1
    for (let i = items.length - 1; i >= 0; i -= 1) {
      if (items[i].age >= items[i].g - 1e-3 && !regionPresent(st,items[i])) {
        base = i
        break
      }
    }
    if (base >= 0) paintFull(dest, items[base].src, boxOf(items[base].src, width, height, st.contain))
    for (let i = base + 1; i < items.length; i += 1) paintGrowing(dest, width, height, items[i], st)
  } finally {
    dest.restore()
  }
}
