import { drawMotionAsset, drawStickerAsset, motionAssetById, motionControls, stickerAssetById, stickerControls } from '@kb/preview-engine'

/**
 * 包装自动避让人物。
 *
 * 日志里最常见的审片 P0 是「时间线卡 / 标题卡压住了人物」：组件默认都画在画面中间偏下，
 * 口播人物也站在中间。模型只能靠「抓帧 → 估坐标 → 改 x/y → 再抓帧」一轮轮试，
 * 一个卡片来回四五轮、每轮一两分钟，还经常和「字太小」的意见打架。
 *
 * 这里在落地时就把它摆对：把组件**真的画一遍**（小画布、取展示段的几个时刻），
 * 量出它实际占的区域，再和人物区域（人脸框往下扩到肩膀）比。压到了就在安全区里
 * 找一个最近的、不压人的位置，实在放不下才缩小一点。全程只是改 x / y / scale 三个外层参数，
 * 用户和模型之后照样能用 set_packaging_params 改。
 */

export type Box = { x0: number; y0: number; x1: number; y1: number }
export type Face = { x: number; y: number; w: number; h: number }
export type Placement = { x: number; y: number; scale: number }
export type AvoidResult = {
  placement: Placement
  /** 压住人物的比例（组件面积里有多少落在人物区域内），改之前 / 改之后 */
  before: number
  after: number
}

/** 量占位用的小画布短边（像素）。够分辨卡片边界，又快 */
const PROBE_SHORT = 108
/** 展示段里取样的时刻（入场结束到出场开始之间） */
const PROBE_TIMES = [0.4, 0.55, 0.7]
/** 压住人物不到这个比例就不动它（贴着肩膀边缘的一点点不算） */
const OVERLAP_OK = 0.06
/** 占满大半个画面的是边框 / 氛围层，本来就该铺满，不挪 */
const FULLSCREEN_AREA = 0.55

/** 人物区域：脸框左右各放宽 35%，往上 25%，往下到 2.6 个脸高（头 + 肩 + 上胸） */
export function personRegion(face: Face): Box {
  return {
    x0: Math.max(0, face.x - face.w * 0.35),
    x1: Math.min(1, face.x + face.w * 1.35),
    y0: Math.max(0, face.y - face.h * 0.25),
    y1: Math.min(1, face.y + face.h * 2.6)
  }
}

/** 包装可放的安全区：竖屏右侧是平台按钮、底部是标题和评论区；横屏留一圈边 */
export function safeArea(aspect: number): Box {
  return aspect < 1 ? { x0: 0.04, y0: 0.07, x1: 0.86, y1: 0.8 } : { x0: 0.03, y0: 0.05, x1: 0.97, y1: 0.9 }
}

function area(box: Box): number {
  return Math.max(0, box.x1 - box.x0) * Math.max(0, box.y1 - box.y0)
}

function intersect(a: Box, b: Box): number {
  return area({ x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) })
}

/** 组件面积里有多少落在 region 里（0..1） */
export function overlapRatio(box: Box, region: Box): number {
  const own = area(box)
  return own > 0 ? intersect(box, region) / own : 0
}

/** 外层变换：绕画面中心缩放，再平移 x·宽、y·高（和 drawMotionAsset 的 blit 一致） */
export function transformBox(box: Box, placement: Placement): Box {
  const map = (value: number, shift: number): number => 0.5 + shift + (value - 0.5) * placement.scale
  return { x0: map(box.x0, placement.x), x1: map(box.x1, placement.x), y0: map(box.y0, placement.y), y1: map(box.y1, placement.y) }
}

/**
 * 在安全区里找一个不压人物的摆法（纯计算，便于自检台直接验）。
 *
 * 代价 = 压人比例（最重）+ 出安全区比例 + 挪动距离 + 缩小幅度。先挪，后缩：
 * 缩小会让字变小（审片的另一类意见），只有挪哪儿都压人时才缩。
 */
export function bestPlacement(base: Box, region: Box, aspect: number, current: Placement): AvoidResult | null {
  const now = transformBox(base, current)
  const before = overlapRatio(now, region)
  if (before < OVERLAP_OK) return null
  if (area(now) > FULLSCREEN_AREA) return null
  const safe = safeArea(aspect)
  const cost = (box: Box, placement: Placement): number => {
    const own = Math.max(1e-6, area(box))
    const outside = 1 - intersect(box, safe) / own
    const moved = Math.hypot(placement.x - current.x, (placement.y - current.y) * (aspect < 1 ? 0.8 : 1))
    // 贴着肩膀边缘的 3% 以内不罚：为了躲最后一点点去缩小，字变小反而是审片的另一条意见
    const overlap = Math.max(0, overlapRatio(box, region) - 0.03)
    return overlap * 12 + outside * 6 + moved * 0.8 + (current.scale - placement.scale) * 3
  }
  let best: { placement: Placement; score: number; box: Box } | null = null
  for (const factor of [1, 0.88, 0.76, 0.66]) {
    const scale = current.scale * factor
    // 以「组件中心落在哪」为网格：x 0.12..0.88、y 0.1..0.88
    for (let cx = 0.12; cx <= 0.881; cx += 0.04) {
      for (let cy = 0.1; cy <= 0.881; cy += 0.03) {
        const c0x = (base.x0 + base.x1) / 2
        const c0y = (base.y0 + base.y1) / 2
        const placement: Placement = { x: cx - 0.5 - (c0x - 0.5) * scale, y: cy - 0.5 - (c0y - 0.5) * scale, scale }
        if (Math.abs(placement.x) > 0.5 || Math.abs(placement.y) > 0.5) continue
        const box = transformBox(base, placement)
        const score = cost(box, placement)
        if (!best || score < best.score) best = { placement, score, box }
      }
    }
  }
  if (!best) return null
  const after = overlapRatio(best.box, region)
  // 没有明显改善（人物占满画面、哪儿都放不下）就别乱挪
  if (after > before * 0.6) return null
  const round = (value: number): number => Math.round(value * 1000) / 1000
  return { placement: { x: round(best.placement.x), y: round(best.placement.y), scale: round(best.placement.scale) }, before, after }
}

/** 把组件在小画布上画几次，取不透明像素的外接框（归一化到画面）。画不出东西返回 null */
export function measureFootprint(
  kind: 'motion' | 'sticker',
  id: string,
  params: Record<string, unknown>,
  aspect: number
): Box | null {
  const width = aspect < 1 ? PROBE_SHORT : Math.round(PROBE_SHORT * aspect)
  const height = aspect < 1 ? Math.round(PROBE_SHORT / aspect) : PROBE_SHORT
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  const values = params as Record<string, number | string | boolean>
  let x0 = width
  let y0 = height
  let x1 = -1
  let y1 = -1
  for (const at of PROBE_TIMES) {
    ctx.clearRect(0, 0, width, height)
    try {
      if (kind === 'motion') drawMotionAsset(ctx, id, at, width, height, undefined, values)
      else drawStickerAsset(ctx, id, at, width, height, values)
    } catch {
      continue
    }
    const data = ctx.getImageData(0, 0, width, height).data
    for (let py = 0; py < height; py += 1) {
      for (let px = 0; px < width; px += 1) {
        if (data[(py * width + px) * 4 + 3] < 24) continue
        if (px < x0) x0 = px
        if (px > x1) x1 = px
        if (py < y0) y0 = py
        if (py > y1) y1 = py
      }
    }
  }
  if (x1 < 0) return null
  return { x0: x0 / width, y0: y0 / height, x1: (x1 + 1) / width, y1: (y1 + 1) / height }
}

/**
 * 把动效摆进画面里的一条横带（y0..y1，比如「下巴以下、字幕以上」）：量出实际占位，按带子高度缩小（不放大、最小 minScale），
 * 在带子里居中或贴底。占满大半个画面的（片头、整屏氛围）原样不动。只认 offset 口径的动效，别的返回 null（交给 avoidPerson）。
 */
export function fitIntoBand(
  id: string,
  params: Record<string, unknown>,
  aspect: number,
  band: { y0: number; y1: number },
  o: { minScale?: number; maxScale?: number; align?: 'bottom' | 'center' } = {}
): Placement | null {
  if (moveMode('motion', id)?.mode !== 'offset') return null
  const base = measureFootprint('motion', id, { ...params, x: 0, y: 0, scale: 1 }, aspect)
  if (!base) return null
  if (area(base) > FULLSCREEN_AREA) return { x: 0, y: 0, scale: 1 }
  const h = Math.max(0.01, base.y1 - base.y0)
  const w = Math.max(0.01, base.x1 - base.x0)
  const scale = Math.min(o.maxScale ?? 1, Math.max(o.minScale ?? 0.7, Math.min((band.y1 - band.y0) / h, 0.96 / w)))
  // 缩到最小还放不下：贴着带子上沿放（往下压字幕，不往上压脸）
  const tooTall = h * scale > band.y1 - band.y0 + 0.005
  const y =
    o.align === 'bottom'
      ? band.y1 - (0.5 + (base.y1 - 0.5) * scale)
      : tooTall
        ? band.y0 - (0.5 + (base.y0 - 0.5) * scale)
        : (band.y0 + band.y1) / 2 - (0.5 + ((base.y0 + base.y1) / 2 - 0.5) * scale)
  // 缩小是绕画面中心缩的：左右出画就拉回来
  let x = 0
  const bx0 = 0.5 + (base.x0 - 0.5) * scale
  const bx1 = 0.5 + (base.x1 - 0.5) * scale
  if (bx0 < 0.02) x = 0.02 - bx0
  else if (bx1 > 0.98) x = 0.98 - bx1
  const round = (value: number): number => Math.round(value * 1000) / 1000
  return { x: round(Math.max(-0.5, Math.min(0.5, x))), y: round(Math.max(-0.5, Math.min(0.5, y))), scale: round(scale) }
}
type AbsRange = { min: number; max: number; default: number }
type MoveMode = { mode: 'offset' } | { mode: 'absolute'; x: AbsRange; y: AbsRange }

/**
 * 这个组件能不能由外面来挪、按哪种口径挪。
 *
 * - 自带 faceX / faceY 的会自己绕开人脸，不用管；
 * - offset：和动效一样的外层口径（x / y 在 -0.5..0.5、默认 0，scale 默认 1），按外层变换直接算；
 * - absolute：贴纸自己的位置参数是「在画面里的位置」（x / y 在 0..1 之内，builtinDocs 的 pos()、贴纸包的 x / y）——
 *   画法各自解释，所以不套外层变换，挪多少参数、画面上挪多少当场量出来（见 avoidAbsolute）；
 * - 其余口径不认识，硬套上去会把它甩到角落里，宁可不动。
 */
export function moveMode(kind: 'motion' | 'sticker', id: string): MoveMode | null {
  const motion = motionAssetById(id)
  const sticker = stickerAssetById(id)
  const controls = kind === 'motion' && motion ? motionControls(motion) : sticker ? stickerControls(sticker) : []
  const byKey = new Map(controls.map((item) => [item.key, item]))
  if (byKey.has('faceX') || byKey.has('faceY')) return null
  const centered = (key: string): boolean => {
    const item = byKey.get(key)
    return Boolean(item && item.type === 'range' && item.min === -0.5 && item.max === 0.5 && item.default === 0)
  }
  const scale = byKey.get('scale')
  if (centered('x') && centered('y') && Boolean(scale && scale.type === 'range' && scale.default === 1)) return { mode: 'offset' }
  if (kind !== 'sticker') return null
  const absolute = (key: string): AbsRange | null => {
    const item = byKey.get(key)
    if (!item || item.type !== 'range' || typeof item.default !== 'number') return null
    const { min, max } = item
    if (typeof min !== 'number' || typeof max !== 'number') return null
    return min >= 0 && max <= 1 && max - min >= 0.5 ? { min, max, default: item.default } : null
  }
  const x = absolute('x')
  const y = absolute('y')
  return x && y ? { mode: 'absolute', x, y } : null
}

/**
 * 位置参数是「在画面里的位置」的贴纸：先各挪一点量出参数和画面位移的比例（横屏卡片区是 3:4，不一定 1:1），
 * 在安全区里按同一套代价找不压人的位置（只挪不缩：这类贴纸没有统一的缩放参数），换算回参数后真画一遍核对。
 */
function avoidAbsolute(
  kind: 'motion' | 'sticker',
  id: string,
  params: Record<string, unknown>,
  region: Box,
  aspect: number,
  range: { x: AbsRange; y: AbsRange }
): AvoidResult | null {
  const px = typeof params.x === 'number' ? params.x : range.x.default
  const py = typeof params.y === 'number' ? params.y : range.y.default
  const now = measureFootprint(kind, id, { ...params, x: px, y: py }, aspect)
  if (!now) return null
  const before = overlapRatio(now, region)
  if (before < OVERLAP_OK || area(now) > FULLSCREEN_AREA) return null
  const center = (box: Box): { x: number; y: number } => ({ x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 })
  const c0 = center(now)
  const step = 0.1
  const sx = px + step <= range.x.max ? step : -step
  const sy = py + step <= range.y.max ? step : -step
  const movedX = measureFootprint(kind, id, { ...params, x: px + sx, y: py }, aspect)
  const movedY = measureFootprint(kind, id, { ...params, x: px, y: py + sy }, aspect)
  if (!movedX || !movedY) return null
  const kx = (center(movedX).x - c0.x) / sx
  const ky = (center(movedY).y - c0.y) / sy
  // 参数动了画面不跟着动（位置不是这两个参数管的）：不认识，不动
  if (Math.abs(kx) < 0.2 || Math.abs(ky) < 0.2) return null
  const safe = safeArea(aspect)
  const clampTo = (value: number, r: AbsRange): number => Math.min(r.max, Math.max(r.min, value))
  let best: { x: number; y: number; score: number; box: Box } | null = null
  for (let cx = 0.12; cx <= 0.881; cx += 0.02) {
    for (let cy = 0.1; cy <= 0.881; cy += 0.02) {
      const x = clampTo(px + (cx - c0.x) / kx, range.x)
      const y = clampTo(py + (cy - c0.y) / ky, range.y)
      const dx = (x - px) * kx
      const dy = (y - py) * ky
      const box = { x0: now.x0 + dx, x1: now.x1 + dx, y0: now.y0 + dy, y1: now.y1 + dy }
      const own = Math.max(1e-6, area(box))
      const outside = 1 - intersect(box, safe) / own
      const overlap = Math.max(0, overlapRatio(box, region) - 0.03)
      const score = overlap * 12 + outside * 6 + Math.hypot(dx, dy * (aspect < 1 ? 0.8 : 1)) * 0.8
      if (!best || score < best.score) best = { x, y, score, box }
    }
  }
  if (!best) return null
  const round = (value: number): number => Math.round(value * 1000) / 1000
  const placement: Placement = { x: round(best.x), y: round(best.y), scale: typeof params.scale === 'number' ? params.scale : 1 }
  const check = measureFootprint(kind, id, { ...params, x: placement.x, y: placement.y }, aspect)
  if (!check) return null
  const after = overlapRatio(check, region)
  return after < before * 0.6 ? { placement, before, after } : null
}

/**
 * 落地之后调：算出不压人物的 x / y / scale。不需要挪、挪不动、组件自己会避让时返回 null。
 *
 * 动效的外层变换是已知的（绕中心缩放 + 平移），按量出的占位直接算；
 * 贴纸的位置参数由各自画法解释，算完再真画一遍核对，压人没变少就不改。
 */
export function avoidPerson(
  kind: 'motion' | 'sticker',
  id: string,
  params: Record<string, unknown>,
  face: Face,
  aspect: number
): AvoidResult | null {
  const how = moveMode(kind, id)
  if (!how) return null
  if (how.mode === 'absolute') return avoidAbsolute(kind, id, params, personRegion(face), aspect, how)
  const current: Placement = {
    x: typeof params.x === 'number' ? params.x : 0,
    y: typeof params.y === 'number' ? params.y : 0,
    scale: typeof params.scale === 'number' ? params.scale : 1
  }
  const neutral = { ...params, x: 0, y: 0, scale: 1 }
  const base = measureFootprint(kind, id, neutral, aspect)
  if (!base) return null
  const region = personRegion(face)
  const result = bestPlacement(base, region, aspect, current)
  if (!result || kind === 'motion') return result
  const check = measureFootprint(kind, id, { ...params, ...result.placement }, aspect)
  if (!check) return null
  const after = overlapRatio(check, region)
  return after < result.before * 0.6 ? { ...result, after } : null
}

// ── 出画检测 ──────────────────────────────────────────────────────────────
//
// 日志里的另一类「动效没显示」：风险条 y=-0.22、标题卡 y=-0.26，整张卡跑到了画面上方外面。
// 模型以为 y 是「从画面中心算」，其实是「在组件默认位置上再平移」—— 这两张卡默认就在画面上部，
// 再往上挪就出去了；scale 绕画面中心缩放，放大也会把偏上的卡往上推。
// 改完位置量一下实际占位，出画太多就拉回来，并把默认位置告诉模型。

/** 组件面积有这么多落在画面外就拉回（贴边露出去一点不算） */
export const OFFSCREEN_MAX = 0.15
const FRAME: Box = { x0: 0, y0: 0, x1: 1, y1: 1 }

/** 组件面积里有多少落在画面外（0..1） */
export function outsideRatio(box: Box): number {
  return 1 - overlapRatio(box, FRAME)
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000
}

/**
 * 把出画的组件拉回来（纯计算，便于自检台直接验）。出画不多、铺满画面的氛围层、拉了也没改善时返回 null。
 *
 * - 只动出了画面的那个方向：超出的一边对齐到安全区边上（贴着画面边缘会被平台按钮 / 标题区挡住）；
 * - 组件在当前缩放下比目标区还大就先缩到放得下（设计上就比安全区大的，放进画面内即可），只缩不放；
 * - x / y 仍在 -0.5..0.5 里。
 */
export function pullIntoFrame(
  base: Box,
  aspect: number,
  current: Placement
): { placement: Placement; outside: number; after: number } | null {
  const outside = outsideRatio(transformBox(base, current))
  if (outside <= OFFSCREEN_MAX) return null
  if (area(base) > FULLSCREEN_AREA) return null
  const safe = safeArea(aspect)
  const width = Math.max(1e-6, base.x1 - base.x0)
  const height = Math.max(1e-6, base.y1 - base.y0)
  const fitsSafe = width <= safe.x1 - safe.x0 && height <= safe.y1 - safe.y0
  const target: Box = fitsSafe ? safe : { x0: 0.01, y0: 0.01, x1: 0.99, y1: 0.99 }
  const fit = Math.min((target.x1 - target.x0) / width, (target.y1 - target.y0) / height)
  const scale = Math.min(current.scale, fit)
  const scaled = transformBox(base, { ...current, scale })
  const shift = (lo: number, hi: number, min: number, max: number): number => {
    if (lo >= 0 && hi <= 1) return 0
    if (lo < min) return min - lo
    if (hi > max) return max - hi
    return 0
  }
  const clamp = (value: number): number => Math.min(0.5, Math.max(-0.5, value))
  const placement: Placement = {
    x: round3(clamp(current.x + shift(scaled.x0, scaled.x1, target.x0, target.x1))),
    y: round3(clamp(current.y + shift(scaled.y0, scaled.y1, target.y0, target.y1))),
    scale: round3(scale)
  }
  const after = outsideRatio(transformBox(base, placement))
  if (after >= outside - 0.02) return null
  return { placement, outside, after }
}

export type OffscreenCheck = {
  /** x / y / scale 都是默认值时组件占的框：x / y 参数就是在这个位置上再平移 */
  base: Box
  /** 当前摆法下组件面积有多少落在画面外（0..1） */
  outside: number
  /** 出画太多时拉回的新摆法；没出画 / 拉不回是 null */
  placement: Placement | null
  /** 按 placement 摆之后还在画面外的比例（没有 placement 时等于 outside） */
  after: number
  /** 占满大半个画面的边框 / 氛围层：放大溢出画面是正常的，不算出画 */
  fullscreen: boolean
}

/** 按现在的位置出画多到要提醒（不管拉不拉得回来；铺满画面的氛围层不算） */
export function isOffscreen(check: OffscreenCheck | null | undefined): check is OffscreenCheck {
  return Boolean(check && !check.fullscreen && check.outside > OFFSCREEN_MAX)
}

function placementOf(params: Record<string, unknown>): Placement {
  return {
    x: typeof params.x === 'number' ? params.x : 0,
    y: typeof params.y === 'number' ? params.y : 0,
    scale: typeof params.scale === 'number' ? params.scale : 1
  }
}

/**
 * 量动效在当前参数下有多少出了画面，出得多就给出拉回的摆法。
 * 只管外层位置口径标准的动效（和 avoidPerson 的 offset 口径同一套判断）；量不出占位时返回 null。
 */
export function checkOffscreen(id: string, params: Record<string, unknown>, aspect: number): OffscreenCheck | null {
  if (moveMode('motion', id)?.mode !== 'offset') return null
  const base = measureFootprint('motion', id, { ...params, x: 0, y: 0, scale: 1 }, aspect)
  if (!base) return null
  const current = placementOf(params)
  const fullscreen = area(base) > FULLSCREEN_AREA
  const pulled = pullIntoFrame(base, aspect, current)
  if (pulled) return { base, outside: pulled.outside, placement: pulled.placement, after: pulled.after, fullscreen }
  const outside = outsideRatio(transformBox(base, current))
  return { base, outside, placement: null, after: outside, fullscreen }
}

/** 给模型看的默认位置：组件中心和宽高（画面比例，左上角 0,0） */
export function describeDefaultPlacement(base: Box): string {
  const r = (value: number): string => (Math.round(value * 100) / 100).toFixed(2)
  return (
    `x/y/scale 都是默认值时，组件中心在画面 (${r((base.x0 + base.x1) / 2)}, ${r((base.y0 + base.y1) / 2)})、` +
    `宽 ${r(base.x1 - base.x0)}、高 ${r(base.y1 - base.y0)}（画面比例，左上角是 0,0）。` +
    'x / y 是在这个位置上再平移画面宽 / 高的多少（负数往左 / 往上），不是从画面中心算；scale 绕画面中心缩放，放大会把偏上 / 偏下的组件往外推'
  )
}

/** 出画修正的说明（add_motion / set_packaging_params 回话用） */
export function describeOffscreenFix(check: OffscreenCheck, scaleBefore: number, applied: boolean): string {
  const pct = (value: number): number => Math.round(value * 100)
  const placement = check.placement
  const head = `这个组件有 ${pct(check.outside)}% 在画面外（画面上看不全或看不到）`
  if (!placement) return `按现在的位置，${head}。请参照「默认位置」重新算 x / y / scale。`
  const scaleChanged = Math.abs(placement.scale - scaleBefore) > 1e-3
  const target = `x=${placement.x}、y=${placement.y}${scaleChanged ? `、scale=${placement.scale}` : ''}`
  if (!applied) return `按现在的位置，${head}。改成 ${target} 就能回到画面里（出画降到 ${pct(check.after)}%）。`
  return `按给的位置，${head}，已拉回到 ${target}（出画降到 ${pct(check.after)}%）。想换位置请参照「默认位置」重新算 x / y。`
}
