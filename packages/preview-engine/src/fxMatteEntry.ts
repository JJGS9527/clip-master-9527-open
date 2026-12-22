/**
 * 抠像入场的两块原子画面（参考片：B 站 / 抖音旅行混剪 30 条逐帧拆解，结论在技能「抠像入场」koubo-matte-preroll 里）。
 *
 * 两个效果都作用在**有透明区的层**上（apply_matting 烧出来的透明人像、fx-brush-matte 抠出来的物体、透明贴纸），
 * 在 work 阶段改写这一层自己：
 *
 * - fx-matte-enter「抠像入场动画」：这一层主体怎么进来 / 怎么走。
 *   参考片里抠出来的主体几乎都是硬出现（第 1 帧就在 B 镜头里的位置），其余几种：
 *   从画边只探出一截、卡拍一下跳到位（两段式）；按子拍分三四档往上升；沿 B 镜头的运动方向从画边驶入；
 *   第 1–2 帧先是纯白剪影再变实景；放大弹出；淡入。离场：硬切 / 淡出 / 最后几帧变纯色剪影。
 *   位移按主体自己的外框算（每帧在一张小画布上量透明通道），所以「探出三成」就是主体露出三成，和画幅无关。
 * - fx-silhouette-flash「剪影闪色」：把这一层的剪影整块填成一个颜色，在给定的时间点闪几帧（卡点闪白），
 *   或一直填着（白剪影 / 彩色剪影）。不透明的整屏画面上用它 = 整屏闪白。
 *
 * 描边（白色贴纸边）用现成的 fx-outline，发光用 fx-glow —— 它们沿这一层改写后的剪影画，顺序天然对。
 * id / 参数名 / 选项值会存进工程，发布后不能改。
 */
import { numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { B, C, R, Sel, T, clamp, clamp01, easeOutBack, easeOutCubic, sec, timeOf, type Ctx, type FxItem } from './fxWgKit'

export const MATTE_ENTER_ID = 'fx-matte-enter'
export const SILHOUETTE_FLASH_ID = 'fx-silhouette-flash'
export const MATTE_CLONES_ID = 'fx-matte-clones'
export const MATTE_ENTRY_IDS: ReadonlySet<string> = new Set([MATTE_ENTER_ID, SILHOUETTE_FLASH_ID, MATTE_CLONES_ID])

export type MatteEntryEffectDef = { id: string; name: string; category: 'key'; durationFrames: number; params: MotionParamDef[] }

export const MATTE_ENTER_MODES: Array<[string, string]> = [
  ['pop', '硬出现（第 1 帧就在原位，参考片最常见）'],
  ['peek', '边缘探出一截，到点一下跳到位'],
  ['steps', '分几档往上升（卡子拍）'],
  ['slide', '从画边驶入（顺着主体的运动方向）'],
  ['scale', '放大弹出'],
  ['fade', '淡入']
]
export const MATTE_ENTER_FROM: Array<[string, string]> = [
  ['bottom', '从下边'],
  ['left', '从左边'],
  ['right', '从右边'],
  ['top', '从上边']
]
export const MATTE_EXIT_MODES: Array<[string, string]> = [
  ['cut', '硬切（参考片都是这样：到剪切点直接换成整幅下一段）'],
  ['fade', '淡出'],
  ['slide', '往来的方向退出']
]
export const MATTE_CLONE_LAYOUTS: Array<[string, string]> = [
  ['row', '横排（一份挨一份往旁边排）'],
  ['stair', '斜梯队（往旁边、往上错开）'],
  ['ring', '环形（绕着主体转）'],
  ['scatter', '散开（铺满画面）']
]
export const MATTE_CLONE_BUILDS: Array<[string, string]> = [
  ['growShrink', '一份份加上去，再一份份收回来（参考片）'],
  ['grow', '一份份加上去，留着'],
  ['all', '一开始就全在']
]
export const MATTE_CLONE_SIDES: Array<[string, string]> = [
  ['right', '往右'],
  ['left', '往左'],
  ['both', '两边交替']
]

export const SILHOUETTE_FLASH_MODES: Array<[string, string]> = [
  ['times', '按时间点闪（times 里的秒数）'],
  ['start', '开头闪'],
  ['end', '结尾闪'],
  ['hold', '一直填色（纯色剪影）']
]

const MATTE_ENTER_PARAMS: MotionParamDef[] = [
  Sel('enter', '怎么进来', 'anim', 'pop', MATTE_ENTER_MODES),
  { ...Sel('from', '从哪边进', 'anim', 'bottom', MATTE_ENTER_FROM), when: [{ key: 'enter', is: ['peek', 'steps', 'slide'] }] },
  // 硬出现第 1 帧就在原位，没有进场用时
  { ...sec(R('enterSec', '进场用时（探出：多久后跳到位）', 'anim', 0.04, 3, 0.01, 0.3)), when: [{ key: 'enter', not: ['pop'] }] },
  { ...R('peek', '探出时露出多少（主体高 / 宽的比例）', 'anim', 0.05, 0.95, 0.01, 0.35), when: [{ key: 'enter', is: ['peek'] }] },
  { ...R('steps', '分几档（分档上升）', 'anim', 2, 6, 1, 3), when: [{ key: 'enter', is: ['steps'] }] },
  R('flashIn', '开头几帧是纯色剪影', 'anim', 0, 8, 1, 0),
  R('flashOut', '最后几帧是纯色剪影', 'anim', 0, 8, 1, 0),
  { ...C('flashColor', '剪影颜色', '#FFFFFF'), whenAny: [{ key: 'flashIn', not: [0] }, { key: 'flashOut', not: [0] }] },
  Sel('exit', '怎么离开', 'anim', 'cut', MATTE_EXIT_MODES),
  { ...sec(R('exitSec', '离开用时', 'anim', 0.04, 2, 0.01, 0.2)), when: [{ key: 'exit', not: ['cut'] }] }
]

const SILHOUETTE_FLASH_PARAMS: MotionParamDef[] = [
  Sel('mode', '什么时候闪', 'anim', 'times', SILHOUETTE_FLASH_MODES),
  { ...T('times', '闪的时间点（秒，相对效果条起点，逗号分开）', '0'), group: 'anim', when: [{ key: 'mode', is: ['times'] }] },
  { ...R('frames', '每次闪几帧', 'anim', 1, 12, 1, 2), when: [{ key: 'mode', not: ['hold'] }] },
  C('color', '剪影颜色', '#FFFFFF'),
  R('opacity', '不透明度', 'look', 0, 1, 0.01, 1),
  { ...B('decay', '闪的那几帧逐渐褪掉（关 = 实心一闪）', 'anim', false), when: [{ key: 'mode', not: ['hold'] }] }
]

const MATTE_CLONES_PARAMS: MotionParamDef[] = [
  Sel('layout', '怎么排', 'look', 'row', MATTE_CLONE_LAYOUTS),
  R('count', '复制几份（不算原来那个）', 'look', 1, 12, 1, 4),
  { ...Sel('side', '往哪边排（横排 / 梯队）', 'look', 'right', MATTE_CLONE_SIDES), when: [{ key: 'layout', is: ['row', 'stair'] }] },
  R('spacing', '间距（主体宽度的几倍）', 'look', 0.2, 2.5, 0.01, 0.85),
  { ...R('rise', '每份往上错开（主体高度的比例，梯队用）', 'look', -1, 1, 0.01, 0.22), when: [{ key: 'layout', is: ['stair'] }] },
  R('scaleStep', '每份缩放（1 = 一样大）', 'look', 0.5, 1.3, 0.01, 0.94),
  R('fade', '每份变淡多少', 'look', 0, 0.3, 0.01, 0.06),
  { ...R('radius', '环形半径（画面短边的比例）', 'look', 0.05, 0.6, 0.01, 0.26), when: [{ key: 'layout', is: ['ring'] }] },
  { ...R('spin', '环形转速（度 / 秒）', 'anim', -180, 180, 1, 40), when: [{ key: 'layout', is: ['ring'] }] },
  Sel('build', '份数怎么变', 'anim', 'growShrink', MATTE_CLONE_BUILDS),
  { ...sec(R('stepSec', '每多一份隔多久（times 没写时用）', 'anim', 0.04, 2, 0.01, 0.25)), when: [{ key: 'build', not: ['all'] }, { key: 'times', is: [''] }] },
  { ...T('times', '每份出现的时间点（秒，相对效果条起点，逗号分开；空 = 按间隔）', ''), group: 'anim' }
]

export const MATTE_ENTRY_ASSETS: MatteEntryEffectDef[] = [
  { id: MATTE_ENTER_ID, name: '抠像入场动画（硬出现 / 探出跳到位 / 分档上升 / 驶入 / 白剪影先行）', category: 'key', durationFrames: 12, params: MATTE_ENTER_PARAMS },
  { id: SILHOUETTE_FLASH_ID, name: '剪影闪色（主体卡点闪白 / 纯色剪影）', category: 'key', durationFrames: 30, params: SILHOUETTE_FLASH_PARAMS },
  { id: MATTE_CLONES_ID, name: '抠像克隆阵列（主体复制成一排 / 梯队 / 环形，按拍一份份加减）', category: 'key', durationFrames: 120, params: MATTE_CLONES_PARAMS }
]

// ── 小工具 ────────────────────────────────────────────────────────────

export type MatteEntryTools = {
  values: (item: FxItem) => MotionValues
  snapshot: (slot: string, work: HTMLCanvasElement) => HTMLCanvasElement | null
  scratch: (slot: string, width: number, height: number) => { canvas: HTMLCanvasElement; ctx: Ctx } | null
}

type Bounds = { x0: number; y0: number; x1: number; y1: number }

/** 这一层主体的外框（work 像素）：缩到一张小图上量透明通道。整层不透明 / 全透明返回 null */
function alphaBounds(work: HTMLCanvasElement, tools: MatteEntryTools): { box: Bounds; opaque: boolean } | null {
  const W = work.width
  const H = work.height
  const sw = 96
  const sh = Math.max(8, Math.round((sw * H) / Math.max(1, W)))
  const small = tools.scratch('matte-entry-bounds', sw, sh)
  if (!small) return null
  small.ctx.drawImage(work, 0, 0, sw, sh)
  let data: Uint8ClampedArray
  try {
    data = small.ctx.getImageData(0, 0, sw, sh).data
  } catch {
    return null
  }
  let x0 = sw
  let y0 = sh
  let x1 = -1
  let y1 = -1
  let solid = 0
  for (let y = 0; y < sh; y += 1) {
    for (let x = 0; x < sw; x += 1) {
      const a = data[(y * sw + x) * 4 + 3]
      if (a > 24) {
        if (x < x0) x0 = x
        if (y < y0) y0 = y
        if (x > x1) x1 = x
        if (y > y1) y1 = y
      }
      if (a > 250) solid += 1
    }
  }
  if (x1 < 0) return null
  const kx = W / sw
  const ky = H / sh
  return {
    box: { x0: x0 * kx, y0: y0 * ky, x1: (x1 + 1) * kx, y1: (y1 + 1) * ky },
    opaque: solid >= sw * sh * 0.985
  }
}

/** 露出比例 v（0 = 完全在画外，1 = 原位）→ 位移（work 像素） */
function offsetFor(from: string, v: number, b: Bounds, W: number, H: number): { dx: number; dy: number } {
  const hide = 1 - clamp01(v)
  if (from === 'top') return { dx: 0, dy: -hide * Math.max(0, b.y1) }
  if (from === 'left') return { dx: -hide * Math.max(0, b.x1), dy: 0 }
  if (from === 'right') return { dx: hide * Math.max(0, W - b.x0), dy: 0 }
  return { dx: 0, dy: hide * Math.max(0, H - b.y0) }
}

function fillSilhouette(ctx: Ctx, W: number, H: number, color: string, alpha: number): void {
  if (alpha <= 0.002) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'source-atop'
  ctx.globalAlpha = clamp01(alpha)
  ctx.fillStyle = color
  ctx.fillRect(0, 0, W, H)
  ctx.restore()
}

function lastOf(effects: FxItem[], id: string): FxItem | undefined {
  let found: FxItem | undefined
  for (const item of effects) if (item.id === id) found = item
  return found
}

/** 「0, 0.5；1.2」→ 秒数（升序、去掉坏值） */
export function parseFlashTimes(raw: string): number[] {
  return raw
    .split(/[\s,，;；、]+/)
    .map((part) => Number(part))
    .filter((value) => Number.isFinite(value) && value >= 0)
    .sort((a, b) => a - b)
}

// ── 抠像入场动画 ──────────────────────────────────────────────────────

function applyMatteEnter(work: HTMLCanvasElement, ctx: Ctx, item: FxItem, tools: MatteEntryTools): void {
  const W = work.width
  const H = work.height
  const v = tools.values(item)
  const t = timeOf(item)
  const total = Math.max(0, item.duration ?? 0)
  const frameSec = item.frameSec && item.frameSec > 0 ? item.frameSec : 1 / 30
  const mode = strParam(v, 'enter', 'pop')
  const from = strParam(v, 'from', 'bottom')
  const enterSec = clamp(numParam(v, 'enterSec', 0.3), 0.01, 10)
  const exit = strParam(v, 'exit', 'cut')
  const exitSec = clamp(numParam(v, 'exitSec', 0.2), 0.01, 10)
  const flashIn = Math.round(clamp(numParam(v, 'flashIn', 0), 0, 30))
  const flashOut = Math.round(clamp(numParam(v, 'flashOut', 0), 0, 30))
  const flashColor = strParam(v, 'flashColor', '#FFFFFF')
  const frameIndex = Math.floor((item.time ?? 0) / frameSec + 1e-6)
  const left = total > 0 ? total - (item.time ?? 0) : Number.POSITIVE_INFINITY
  const framesLeft = Number.isFinite(left) ? Math.ceil(left / frameSec - 1e-6) : Number.POSITIVE_INFINITY
  const flash = (flashIn > 0 && frameIndex < flashIn) || (flashOut > 0 && framesLeft <= flashOut)

  // 进场：露出比例 / 缩放 / 透明度
  let reveal = 1
  let scale = 1
  let alpha = 1
  if (mode === 'peek') {
    const peek = clamp(numParam(v, 'peek', 0.35), 0.02, 0.98)
    // 探出那一截慢慢往外顶一点（参考片 8 帧里露出的部分在慢慢变多），到点一下跳到原位
    if (t < enterSec) reveal = peek * (0.7 + 0.3 * clamp01(t / enterSec))
  } else if (mode === 'steps') {
    const steps = Math.round(clamp(numParam(v, 'steps', 3), 2, 8))
    if (t < enterSec) reveal = (Math.floor(clamp01(t / enterSec) * steps) + 1) / (steps + 1)
  } else if (mode === 'slide') {
    reveal = easeOutCubic(clamp01(t / enterSec))
  } else if (mode === 'scale') {
    const p = clamp01(t / enterSec)
    scale = 0.55 + 0.45 * easeOutBack(p)
    alpha = clamp01(p * 3)
  } else if (mode === 'fade') {
    alpha = clamp01(t / enterSec)
  }
  // 离场（只在效果条最后 exitSec 秒）
  let exitReveal = 1
  if (Number.isFinite(left) && left < exitSec) {
    const q = clamp01(left / exitSec)
    if (exit === 'fade') alpha *= q
    else if (exit === 'slide') exitReveal = easeOutCubic(q)
  }
  const visible = Math.min(reveal, exitReveal)
  const moving = visible < 0.999 || Math.abs(scale - 1) > 0.001
  if (!moving && alpha >= 0.999 && !flash) return

  const measured = moving ? alphaBounds(work, tools) : null
  const b = measured?.box ?? { x0: 0, y0: 0, x1: W, y1: H }
  const snap = moving || alpha < 0.999 ? tools.snapshot('matte-enter', work) : null
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  if (snap) {
    ctx.clearRect(0, 0, W, H)
    const { dx, dy } = offsetFor(from, visible, b, W, H)
    ctx.globalAlpha = clamp01(alpha)
    if (Math.abs(scale - 1) > 0.001) {
      const cx = (b.x0 + b.x1) / 2
      const cy = (b.y0 + b.y1) / 2
      ctx.translate(cx + dx, cy + dy)
      ctx.scale(scale, scale)
      ctx.translate(-cx, -cy)
    } else {
      ctx.translate(dx, dy)
    }
    ctx.drawImage(snap, 0, 0)
  }
  ctx.restore()
  if (flash) fillSilhouette(ctx, W, H, flashColor, 1)
}

// ── 剪影闪色 ──────────────────────────────────────────────────────────

function applySilhouetteFlash(work: HTMLCanvasElement, ctx: Ctx, item: FxItem, tools: MatteEntryTools): void {
  const v = tools.values(item)
  const mode = strParam(v, 'mode', 'times')
  const color = strParam(v, 'color', '#FFFFFF')
  const opacity = clamp01(numParam(v, 'opacity', 1))
  const frames = Math.round(clamp(numParam(v, 'frames', 2), 1, 30))
  const decay = v.decay === true
  const frameSec = item.frameSec && item.frameSec > 0 ? item.frameSec : 1 / 30
  const now = item.time ?? 0
  const total = Math.max(0, item.duration ?? 0)
  let strength = 0
  if (mode === 'hold') {
    strength = 1
  } else {
    const starts = mode === 'start' ? [0] : mode === 'end' ? [Math.max(0, total - frames * frameSec)] : parseFlashTimes(strParam(v, 'times', '0'))
    for (const start of starts) {
      const k = (now - start) / frameSec
      if (k < -1e-6 || k >= frames - 1e-6) continue
      strength = Math.max(strength, decay ? 1 - Math.floor(k + 1e-6) / frames : 1)
    }
  }
  if (strength <= 0) return
  fillSilhouette(ctx, work.width, work.height, color, opacity * strength)
}

// ── 克隆阵列 ──────────────────────────────────────────────────────────

/** 这一刻有几份复制在场：times 点名 > 按 stepSec 间隔；growShrink 前一半一份份加、后一半一份份收 */
function cloneCountAt(v: MotionValues, t: number, total: number): number {
  const count = Math.round(clamp(numParam(v, 'count', 4), 1, 12))
  const build = strParam(v, 'build', 'growShrink')
  if (build === 'all') return count
  const times = parseFlashTimes(strParam(v, 'times', '')).slice(0, count)
  const step = clamp(numParam(v, 'stepSec', 0.25), 0.02, 10)
  const appear = (k: number): number => (times.length ? (times[k] ?? times[times.length - 1] + step * (k - times.length + 1)) : step * (k + 1))
  let shown = 0
  for (let k = 0; k < count; k += 1) if (t >= appear(k) - 1e-6) shown = k + 1
  if (build === 'growShrink' && total > 0) {
    // 后一半倒着收：离结尾还剩多少时间，就按同样的节奏一份份收掉
    const left = total - t
    let keep = 0
    for (let k = 0; k < count; k += 1) if (left >= appear(k) - 1e-6) keep = k + 1
    shown = Math.min(shown, keep)
  }
  return shown
}

function applyMatteClones(work: HTMLCanvasElement, ctx: Ctx, item: FxItem, tools: MatteEntryTools): void {
  const W = work.width
  const H = work.height
  const v = tools.values(item)
  const t = timeOf(item)
  const shown = cloneCountAt(v, t, Math.max(0, item.duration ?? 0))
  if (shown <= 0) return
  const measured = alphaBounds(work, tools)
  if (!measured) return
  const b = measured.box
  const bw = Math.max(1, b.x1 - b.x0)
  const bh = Math.max(1, b.y1 - b.y0)
  const cx = (b.x0 + b.x1) / 2
  const cy = (b.y0 + b.y1) / 2
  const layout = strParam(v, 'layout', 'row')
  const side = strParam(v, 'side', 'right')
  const spacing = clamp(numParam(v, 'spacing', 0.85), 0.05, 4) * bw
  const rise = clamp(numParam(v, 'rise', 0.22), -2, 2) * bh
  const scaleStep = clamp(numParam(v, 'scaleStep', 0.94), 0.3, 1.5)
  const fade = clamp(numParam(v, 'fade', 0.06), 0, 0.5)
  const count = Math.round(clamp(numParam(v, 'count', 4), 1, 12))
  const radius = clamp(numParam(v, 'radius', 0.26), 0.02, 1) * Math.min(W, H)
  const spin = (numParam(v, 'spin', 40) * Math.PI) / 180
  const snap = tools.snapshot('matte-clones', work)
  if (!snap) return
  const place = (k: number): { dx: number; dy: number } => {
    const n = k + 1
    if (layout === 'ring') {
      const a = (2 * Math.PI * k) / Math.max(1, count) + spin * t - Math.PI / 2
      return { dx: Math.cos(a) * radius, dy: Math.sin(a) * radius }
    }
    if (layout === 'scatter') {
      const hx = Math.sin(n * 127.1 + 311.7) * 43758.5453
      const hy = Math.sin(n * 269.5 + 183.3) * 43758.5453
      return { dx: (hx - Math.floor(hx) - 0.5) * W * 0.8, dy: (hy - Math.floor(hy) - 0.5) * H * 0.5 }
    }
    const dir = side === 'left' ? -1 : side === 'both' ? (k % 2 === 0 ? 1 : -1) : 1
    const step = side === 'both' ? Math.ceil(n / 2) : n
    return { dx: dir * step * spacing, dy: layout === 'stair' ? -step * rise : 0 }
  }
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  ctx.clearRect(0, 0, W, H)
  // 远的先画、原来那个最后画（压在最上面）
  for (let k = shown - 1; k >= 0; k -= 1) {
    const { dx, dy } = place(k)
    const s = Math.pow(scaleStep, k + 1)
    ctx.save()
    ctx.globalAlpha = clamp01(1 - fade * (k + 1))
    ctx.translate(cx + dx, cy + dy)
    ctx.scale(s, s)
    ctx.translate(-cx, -cy)
    ctx.drawImage(snap, 0, 0)
    ctx.restore()
  }
  ctx.globalAlpha = 1
  ctx.drawImage(snap, 0, 0)
  ctx.restore()
}

/** 抠像入场 / 克隆阵列 / 剪影闪色：入场动画先做，再复制（复制的是动完的主体），最后填色（复制出来的也一起闪），同一层各取最后一个 */
export function applyMatteEntryWork(work: HTMLCanvasElement, ctx: Ctx, effects: FxItem[], tools: MatteEntryTools): void {
  if (work.width < 2 || work.height < 2) return
  const enter = lastOf(effects, MATTE_ENTER_ID)
  if (enter) applyMatteEnter(work, ctx, enter, tools)
  const clones = lastOf(effects, MATTE_CLONES_ID)
  if (clones) applyMatteClones(work, ctx, clones, tools)
  const flash = lastOf(effects, SILHOUETTE_FLASH_ID)
  if (flash) applySilhouetteFlash(work, ctx, flash, tools)
}

// ── 缩略图 ────────────────────────────────────────────────────────────

function figure(ctx: Ctx, cx: number, base: number, h: number): Path2D {
  const p = new Path2D()
  const head = h * 0.13
  p.arc(cx, base - h + head, head, 0, Math.PI * 2)
  p.moveTo(cx - h * 0.2, base)
  p.quadraticCurveTo(cx - h * 0.22, base - h * 0.62, cx, base - h * 0.7)
  p.quadraticCurveTo(cx + h * 0.22, base - h * 0.62, cx + h * 0.2, base)
  p.closePath()
  void ctx
  return p
}

export function paintMatteEntryThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!MATTE_ENTRY_IDS.has(id)) return false
  ctx.save()
  const sky = ctx.createLinearGradient(0, 0, 0, height)
  sky.addColorStop(0, '#7FB6E8')
  sky.addColorStop(1, '#E9C98F')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = '#5E7F55'
  ctx.fillRect(0, height * 0.78, width, height * 0.22)
  const h = height * 0.62
  if (id === MATTE_ENTER_ID) {
    // 下一镜头的人先站进来：白剪影 + 实景各一个，箭头表示从下边冒出
    ctx.fillStyle = '#FFFFFF'
    ctx.fill(figure(ctx, width * 0.36, height * 1.02, h))
    ctx.fillStyle = '#26303B'
    ctx.fill(figure(ctx, width * 0.66, height, h))
    ctx.strokeStyle = '#FFFFFF'
    ctx.lineWidth = Math.max(1.5, height * 0.025)
    ctx.stroke(figure(ctx, width * 0.66, height, h))
  } else if (id === MATTE_CLONES_ID) {
    // 一排越来越小、越来越淡的分身
    for (let k = 3; k >= 0; k -= 1) {
      ctx.globalAlpha = 1 - k * 0.18
      ctx.fillStyle = '#26303B'
      ctx.fill(figure(ctx, width * (0.2 + k * 0.2), height * (1 - k * 0.04), h * Math.pow(0.9, k)))
    }
    ctx.globalAlpha = 1
  } else {
    ctx.fillStyle = '#26303B'
    ctx.fill(figure(ctx, width * 0.32, height, h * 0.9))
    ctx.fillStyle = '#FFFFFF'
    ctx.shadowColor = 'rgba(255,255,255,0.9)'
    ctx.shadowBlur = height * 0.08
    ctx.fill(figure(ctx, width * 0.66, height, h))
  }
  ctx.restore()
  return true
}
