/**
 * 宣传展示 风格47「软件教程」的后期引擎：录屏的镜头（放大 / 平移）、光标、点击波纹、按键、高亮框、壁纸画框都从一份「录屏轨迹」算出来。
 *
 * 录屏是原样录的（不在录的时候放大），录的同时把每一次鼠标移动、点击、按键、操作的目标框记下来（轨迹 TutTrack，JSON 存在效果 / 动效参数里）；
 * 后期再按轨迹出镜头：
 * - 镜头（fx-eb6-tutcam，挂在录屏片段上）：只改整层的缩放和位置（effects.ts 的 foldTransform），录屏从原始画面直接取样，放大后字照样清楚；
 * - 叠层（动效 eb6t-overlay，放在录屏上面一条轨）：画框外面铺壁纸（盖住录屏放大后露出来的边）、画框投影和圆角、
 *   平滑的矢量光标、点击波纹、按键提示、高亮框、左上角的课时标签。
 * 两层用同一套几何（{@link tutLayout}），所以光标、高亮框和录屏里的界面严丝合缝。
 *
 * 坐标约定：轨迹里的 x / y / w / h 都是录屏内容区里的比例（0..1，左上角是原点）；时间是录屏的秒。
 * 所有计算只看 t（任意一帧都能单独算出来，拖进度条、导出都一样）。
 */
import type { ObjectState } from './objectLayers'
import { fontFamilyOf } from './fontKit'

type Ctx = CanvasRenderingContext2D

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v)
const c01 = (v: number): number => clamp(v, 0, 1)
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
/** smootherstep：起步、收尾都很柔（镜头用） */
export const smoother = (t: number): number => {
  const x = c01(t)
  return x * x * x * (x * (x * 6 - 15) + 10)
}
const easeOut = (t: number): number => 1 - Math.pow(1 - c01(t), 3)
const easeInOut = (t: number): number => {
  const x = c01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}
/**
 * 手移鼠标的快慢：从 0 速起步、速度峰值靠前、慢慢停下（最小加加速度曲线往前偏一点，人手伸过去就是这样）。
 * 光标移动和跟着光标走的镜头用同一条，两样一起起步一起停，光标在画面上不会被镜头甩一下。
 */
export const handEase = (t: number): number => smoother(Math.pow(c01(t), 0.8))
const backOut = (t: number): number => {
  const x = c01(t) - 1
  return x * x * (2.6 * x + 1.6) + 1
}

// ── 轨迹 ─────────────────────────────────────────────────────────────

/**
 * 镜头的一次转场：t0 之前停在上一个状态，t0 → t1 缓动到 (cx, cy, z)。
 * e = 缓动：不写 = smootherstep；1 / 2 = 跟着一段光标移动走（和光标同一条缓动：1 先快后慢、2 拖动的缓入缓出）
 */
export type TutCamKey = { t0: number; t1: number; cx: number; cy: number; z: number; e?: number }
/** 光标的一段移动（二次贝塞尔：起点 → 控制点 → 终点），e = 缓动（0 = 先快后慢的移动，1 = 匀速拖动） */
export type TutCursorSeg = { t0: number; t1: number; x0: number; y0: number; x1: number; y1: number; bx: number; by: number; e?: number }
export type TutHighlight = { t0: number; t1: number; x: number; y: number; w: number; h: number; label?: string }
export type TutStep = { t0: number; t1: number; lesson: number; n: number; title: string }
/** 画框版式：top 上边距、bottom 下边距（给字幕留的）、side 最小左右边距（都是画面高 / 宽的比例），r 圆角（画框宽的比例） */
export type TutLook = { top: number; bottom: number; side: number; r: number }

export type TutTrack = {
  v: 1
  /** 录屏内容区的像素宽高（算 contain 框和比例用） */
  w: number
  h: number
  dur: number
  look?: Partial<TutLook>
  cam: TutCamKey[]
  /** AI 演示的光标（合成的，按段算） */
  cur?: TutCursorSeg[]
  /** 手动录屏的鼠标折线：[t, x, y, t, x, y, …]（光标本身录在画面里，叠层只画光圈） */
  pts?: number[]
  /** 点击：[t, x, y, 种类]（0 单击 / 1 双击 / 2 右键） */
  clk?: Array<[number, number, number, number]>
  /** 按住（拖动）：[t0, t1] */
  hold?: Array<[number, number]>
  /** 按键提示：[t, 「Ctrl+Z」] */
  keys?: Array<[number, string]>
  hl?: TutHighlight[]
  steps?: TutStep[]
  /** 被整屏卡片盖住的时段 [t0, t1]（光标不画、镜头拉回全景） */
  cards?: Array<[number, number]>
  /** 课名（左上角标签前缀用）：lessons[0] 是第 lesson0 课 */
  lessons?: string[]
  /** 这一集从第几课开始（系列的第二集是 4、7…；不写 = 1） */
  lesson0?: number
  /** 「选择文件」示意窗（导入素材那一步：系统对话框录不进窗口录屏，后期画一个）：锚在 (x, y)（导入按钮下面） */
  pick?: Array<{ t0: number; t1: number; x: number; y: number; files: string[]; sel?: number[] }>
  /** 拖动中的素材缩略卡（跟着光标走） */
  drag?: Array<{ t0: number; t1: number; label: string; kind?: string }>
}

export const TUT_LOOK: TutLook = { top: 0.068, bottom: 0.112, side: 0.06, r: 0.012 }

const EMPTY: TutTrack = { v: 1, w: 1920, h: 1080, dur: 1, cam: [] }
const parsed: Array<{ s: string; t: TutTrack }> = []

/** 参数里的 JSON → 轨迹（最近用过的几份缓存着；坏了返回空轨迹，画面照常出） */
export function parseTutTrack(raw: unknown): TutTrack {
  const s = typeof raw === 'string' ? raw : ''
  if (!s) return EMPTY
  for (const p of parsed) if (p.s === s) return p.t
  let t: TutTrack = EMPTY
  try {
    const j = JSON.parse(s) as Partial<TutTrack>
    if (j && typeof j === 'object' && Number(j.w) > 0 && Number(j.h) > 0) {
      t = { ...EMPTY, ...j, cam: Array.isArray(j.cam) ? j.cam : [] } as TutTrack
      t.cam = [...t.cam].sort((a, b) => a.t0 - b.t0)
      if (t.cur) t.cur = [...t.cur].sort((a, b) => a.t0 - b.t0)
    }
  } catch {
    t = EMPTY
  }
  parsed.unshift({ s, t })
  if (parsed.length > 6) parsed.pop()
  return t
}

export function lookOf(track: TutTrack): TutLook {
  return { ...TUT_LOOK, ...(track.look ?? {}) }
}

// ── 镜头 ─────────────────────────────────────────────────────────────

export type CamState = { cx: number; cy: number; z: number }
const CAM0: CamState = { cx: 0.5, cy: 0.5, z: 1 }

/** t 时刻的镜头（转场之间停住；转场里 smootherstep） */
export function camAt(track: TutTrack, t: number): CamState {
  let s: CamState = CAM0
  for (const k of track.cam) {
    if (t <= k.t0) break
    const to = { cx: k.cx, cy: k.cy, z: Math.max(1, k.z) }
    if (t >= k.t1 || k.t1 <= k.t0) {
      s = to
      continue
    }
    const u = camEase(k.e, (t - k.t0) / (k.t1 - k.t0))
    // 缩放按对数插值（推近、拉远的速度感一致），中心线性
    s = { cx: lerp(s.cx, to.cx, u), cy: lerp(s.cy, to.cy, u), z: Math.exp(lerp(Math.log(s.z), Math.log(to.z), u)) }
    break
  }
  return s
}

export type Rect = { x: number; y: number; w: number; h: number }

/** contain：w × h 的画面放进 W × H 的框（和预览引擎贴视频的框一致） */
export function containRect(w: number, h: number, W: number, H: number): Rect {
  const k = Math.min(W / Math.max(1, w), H / Math.max(1, h))
  const dw = w * k
  const dh = h * k
  return { x: (W - dw) / 2, y: (H - dh) / 2, w: dw, h: dh }
}

/** 全景（z = 1）时画框在画面里的位置：上下留出标签位和字幕位，按内容比例居中 */
export function homeFrame(track: TutTrack, W: number, H: number): Rect {
  const L = lookOf(track)
  const top = H * L.top
  const bottom = H * L.bottom
  const side = W * L.side
  const areaW = W - side * 2
  const areaH = H - top - bottom
  const k = Math.min(areaW / Math.max(1, track.w), areaH / Math.max(1, track.h))
  const w = track.w * k
  const h = track.h * k
  return { x: (W - w) / 2, y: top + (areaH - h) / 2, w, h }
}

export type TutLayout = {
  /** 录屏内容区（整个画框）在画面上的位置 */
  frame: Rect
  /** 镜头倍数（1 = 全景） */
  z: number
  /** 内容区比例坐标 → 画面坐标 */
  map: (x: number, y: number) => { x: number; y: number }
  /** 内容区的长度（比例）→ 画面像素（按宽） */
  scale: number
  /** 圆角半径（画面像素） */
  radius: number
}

/**
 * 镜头停在 cam 时的画框：全景时是 {@link homeFrame}；推近时以镜头中心为焦点放大，焦点挪到画面中间偏上（下面是字幕），
 * 画框比画面大以后不露出画框外的壁纸（夹住边）。
 */
function frameOf(W: number, H: number, cam: CamState, home: Rect, L: TutLook): Rect {
  const z = Math.max(1, cam.z)
  const fw = home.w * z
  const fh = home.h * z
  // 焦点在全景画框里的位置 → 推近后要放到的位置（画面中间、略偏上：底下有字幕）
  const fx = home.x + cam.cx * home.w
  const fy = home.y + cam.cy * home.h
  const zFull = Math.max(1.0001, Math.min(W / home.w, (H * (1 - L.bottom * 0.5)) / home.h))
  const a = smoother((z - 1) / (zFull - 1))
  const ax = lerp(fx, W / 2, a)
  const ay = lerp(fy, H * (0.5 - L.bottom * 0.28), a)
  let left = ax - cam.cx * fw
  let top = ay - cam.cy * fh
  // 画框比画面小：整块留在画面里；比画面大：不露出画框外面
  left = fw >= W ? clamp(left, W - fw, 0) : clamp(left, 0, W - fw)
  top = fh >= H ? clamp(top, H - fh, 0) : clamp(top, 0, H - fh)
  return { x: left, y: top, w: fw, h: fh }
}

/** t 时刻在哪一段镜头里：从 from 到 to、缓动后的进度 u（不在转场里时 from = to、u = 1） */
function camSpan(track: TutTrack, t: number): { from: CamState; to: CamState; u: number } {
  let s: CamState = CAM0
  for (const k of track.cam) {
    if (t <= k.t0) break
    const to = { cx: k.cx, cy: k.cy, z: Math.max(1, k.z) }
    if (t >= k.t1 || k.t1 <= k.t0) {
      s = to
      continue
    }
    return { from: s, to, u: camEase(k.e, (t - k.t0) / (k.t1 - k.t0)) }
  }
  return { from: s, to: s, u: 1 }
}

/** 镜头段的缓动（e 见 {@link TutCamKey}；跟光标的那两种和 segEase 一模一样，光标在画面上才不会一会儿快一会儿往回走） */
function camEase(e: number | undefined, u: number): number {
  if (e === 1) return handEase(u)
  if (e === 2) return easeInOut(u)
  return smoother(u)
}

/**
 * 两个画框之间按「绕一个不动点缩放」插值：画面里每一点都走直线、不来回，倍数匀速（按对数）变，两头正好落在 a、b。
 * 原来是先插镜头参数（中心、倍数）再换算画框：推近的头一小段焦点就整个甩到画面中间，再撞上画面边被夹住、突然停下 ——
 * 画框边先往一边鼓一下、再一顿，看着就是在抖。
 */
function rectLerp(a: Rect, b: Rect, u: number): Rect {
  const r = b.w / Math.max(1e-6, a.w)
  if (Math.abs(r - 1) < 1e-3) return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), w: lerp(a.w, b.w, u), h: lerp(a.h, b.h, u) }
  // 不动点 P：b = P + (a − P)·r
  const px = (b.x - a.x * r) / (1 - r)
  const py = (b.y - a.y * r) / (1 - r)
  const k = Math.pow(r, u)
  return { x: px + (a.x - px) * k, y: py + (a.y - py) * k, w: a.w * k, h: a.h * k }
}

/** t 时刻的画框（两段镜头之间按 {@link rectLerp} 走） */
export function tutLayout(track: TutTrack, W: number, H: number, t: number, raw='', offset=0): TutLayout {
  const L = lookOf(track)
  const home = homeFrame(track, W, H)
  const view=raw ? (JSON.parse(raw) as ObjectState) : undefined
  const isTimeline=view?.keys.includes('tc-home')
  const move=view && isTimeline ? view.items.find(e=>e.key.startsWith('tc-move/')) : undefined
  const clock=isTimeline ? (move ? offset+move.time : -Infinity) : t
  const sp = camSpan(track,clock)
  const end = frameOf(W,H,sp.to,home,L)
  let frame = sp.u >= 1 ? end : rectLerp(frameOf(W,H,sp.from,home,L),end,sp.u)
  if(view && isTimeline) for(const e of view.items){
    if (!e.x && !e.y && e.size==null)continue
    const w=frame.w*(e.size ?? 1),h=frame.h*(e.size ?? 1)
    frame={x:frame.x+(frame.w-w)/2+W*(e.x ?? 0),y:frame.y+(frame.h-h)/2+H*(e.y ?? 0),w,h}
  }
  const fw = frame.w
  const fh = frame.h
  const z = Math.max(1, fw / Math.max(1, home.w))
  return {
    frame,
    z,
    scale: fw,
    radius: home.w * L.r * Math.min(z, 1.6),
    map: (x, y) => ({ x: frame.x + x * fw, y: frame.y + y * fh })
  }
}

/** 录屏这一层要做的整层变换（effects.ts 的 foldTransform 用）：box 是引擎贴录屏的 contain 框 */
export function tutLayerTransform(track: TutTrack, W: number, H: number, box: Rect, t: number, raw='', offset=0): { x: number; y: number; scale: number } {
  const lay = tutLayout(track, W, H, t, raw, offset)
  const scale = lay.frame.w / Math.max(1, box.w)
  const cx = box.x + box.w / 2
  const cy = box.y + box.h / 2
  return { x: (lay.frame.x + lay.frame.w / 2 - cx) / Math.max(1, W), y: (lay.frame.y + lay.frame.h / 2 - cy) / Math.max(1, H), scale }
}

// ── 镜头规划（录完以后按操作排镜头；渲染端不跑，录屏工具调用） ─────────────

/** 一次操作要看的地方：t0 光标开始挪过去，t1 操作做完；z 指定倍数（'out' = 拉回全景） */
export type TutFocus = { t0: number; t1: number; x: number; y: number; w: number; h: number; z?: number | 'out' }

export type TutCamOpts = {
  /** 内容区宽高（像素） */
  w: number
  h: number
  dur: number
  cards?: Array<[number, number]>
  /** 最大倍数（默认 2） */
  maxZoom?: number
  output?: { width: number; height: number }
  /** 放大强度（0 = 不放大，1 = 默认，1.4 = 更近） */
  strength?: number
  look?: Partial<TutLook>
  /** 光标轨迹（AI 演示时合成的光标）：镜头的转场按光标移动排，见 planTutCamera */
  cur?: TutCursorSeg[]
}

/** 一个框要放大多少：框在画面里占宽 ~46%、高 ~52%（看得清又带一点上下文） */
function zoomFor(f: TutFocus, o: TutCamOpts, home: Rect, W: number, H: number): number {
  if (f.z === 'out') return 1
  const strength = o.strength ?? 1
  if (typeof f.z === 'number') return clamp(1 + (f.z - 1) * Math.max(0, strength), 1, o.maxZoom ?? 2.4)
  const rw = Math.max(0.02, f.w) * home.w
  const rh = Math.max(0.02, f.h) * home.h
  let z = Math.min((W * 0.46) / rw, (H * 0.52) / rh)
  z = clamp(z, 1, o.maxZoom ?? 2)
  z = Math.min(o.maxZoom ?? 2, 1 + (z - 1) * Math.max(0, strength))
  return z < 1.16 ? 1 : z
}

/**
 * 按操作排镜头：
 * - 挨得近（时间上间隔不到 1.6 秒）的操作算一组：组内保持推近，镜头从一处平移到下一处（光标开始挪的前 0.3 秒就开始跟）；
 * - 一组做完停 0.8 秒再拉回全景；下一组 1.6 秒内就来的话直接挪过去，不拉回；
 * - 两处离得太远（推近后一个画面装不下两处）而且中间有空档：先拉回再推过去；
 * - 整屏卡片的时段一律全景；
 * - 有光标轨迹时，镜头跟光标错开或者合拍，免得两个动作叠在一起、光标在画面上一会儿冲过去一会儿往回甩：
 *   光标要去的地方在画面里、到了以后一时半会儿不再动 → 光标先挪过去（镜头不动），到了再推近；
 *   光标要去的地方在画面外，或者到了马上又要挪 → 镜头和光标同一段时间、同一条缓动一起走。
 */
export function planTutCamera(focuses: TutFocus[], o: TutCamOpts): TutCamKey[] {
  const W = o.output?.width || 1920
  const H = o.output?.height || 1080
  const track = { ...EMPTY, w: o.w, h: o.h, look: o.look }
  const home = homeFrame(track, W, H)
  const cards = (o.cards ?? []).slice().sort((a, b) => a[0] - b[0])
  const inCard = (t: number): boolean => cards.some(([a, b]) => t >= a - 0.05 && t <= b + 0.05)
  const list = focuses
    .filter((f) => Number.isFinite(f.t0) && Number.isFinite(f.t1) && !inCard((f.t0 + f.t1) / 2))
    .map((f) => ({ ...f, t1: Math.max(f.t1, f.t0 + 0.05), zz: zoomFor(f, o, home, W, H) }))
    .sort((a, b) => a.t0 - b.t0)
  const keys: TutCamKey[] = []
  let cur: CamState = { ...CAM0 }
  let busyUntil = 0
  const push = (t0: number, dur: number, to: CamState, e?: number): void => {
    const a = Math.max(t0, busyUntil)
    const b = a + Math.max(0.05, dur)
    keys.push({ t0: round3(a), t1: round3(b), cx: round4(to.cx), cy: round4(to.cy), z: Math.min(round3(to.z), o.maxZoom ?? Infinity), ...(e ? { e } : {}) })
    busyUntil = b
    cur = to
  }
  const moveDur = (to: CamState): number => {
    const d = Math.hypot((to.cx - cur.cx) * home.w, (to.cy - cur.cy) * home.h) / home.w
    const dz = Math.abs(Math.log(to.z) - Math.log(cur.z))
    return clamp(0.5 + d * 0.9 + dz * 0.45, 0.5, 1.05)
  }
  const L = lookOf(track)
  const segs = (o.cur ?? []).slice().sort((a, b) => a.t0 - b.t0)
  /** 这次操作里光标的第一段移动（开始挪 → 到了） */
  const travelOf = (f: TutFocus): TutCursorSeg | undefined => segs.find((s) => s.t0 >= f.t0 - 0.06 && s.t0 < f.t1)
  /** 镜头停在 st 时，内容区里 (x, y) 这一点在不在画面里（上面不压标签、下面不压字幕） */
  const inView = (st: CamState, x: number, y: number): boolean => {
    const fr = frameOf(W, H, st, home, L)
    const sx = fr.x + x * fr.w
    const sy = fr.y + y * fr.h
    return sx > W * 0.05 && sx < W * 0.95 && sy > H * 0.07 && sy < H * (1 - L.bottom)
  }
  // 卡片盖满以后拉回全景（卡片 0.2 秒淡入：等它不透明了再瞬间拉回，不然淡入那几帧看得见画面一跳）
  const cardKeys = cards.map(([a]) => a + 0.25)
  let ci = 0
  for (let i = 0; i < list.length; i += 1) {
    const f = list[i]
    while (ci < cardKeys.length && cardKeys[ci] <= f.t0) {
      if (cur.z > 1.001) push(cardKeys[ci], 0.05, { ...CAM0 })
      ci += 1
    }
    const target: CamState = f.zz <= 1.001 ? { ...CAM0 } : { cx: f.x + f.w / 2, cy: f.y + f.h / 2, z: f.zz }
    // 推近时焦点别太靠边（夹到推近后画面装得下的范围）
    if (target.z > 1.001) {
      const half = 0.5 / target.z
      target.cx = clamp(target.cx, Math.min(0.5, half * 0.9), Math.max(0.5, 1 - half * 0.9))
      target.cy = clamp(target.cy, Math.min(0.5, half * 0.9), Math.max(0.5, 1 - half * 0.9))
    }
    const prev = i > 0 ? list[i - 1] : null
    const gap = prev ? f.t0 - prev.t1 : Infinity
    const far = cur.z > 1.001 && target.z > 1.001 && (Math.abs(target.cx - cur.cx) > 0.62 / Math.min(cur.z, target.z) || Math.abs(target.cy - cur.cy) > 0.62 / Math.min(cur.z, target.z))
    if (cur.z > 1.001 && (gap > 1.6 || (far && gap > 0.7))) {
      // 上一组收尾：停一会儿再拉回全景
      const outAt = Math.max(busyUntil, (prev?.t1 ?? 0) + 0.8)
      if (outAt + 0.75 < f.t0 - 0.2) push(outAt, 0.8, { ...CAM0 })
    }
    const same = Math.abs(target.cx - cur.cx) < 0.004 && Math.abs(target.cy - cur.cy) < 0.004 && Math.abs(target.z - cur.z) < 0.01
    if (!same) {
      const dur = moveDur(target)
      const floor = Math.max(0, prev ? prev.t1 - 0.1 : 0)
      const tr = travelOf(f)
      if (tr) {
        const next = segs.find((s) => s.t0 > tr.t0 + 0.01)
        const soon = next !== undefined && next.t0 < f.t1 && next.t0 < tr.t1 + dur + 0.05
        // 一起走：和这段光标同起点、同时长、同一条缓动（两样一起停，光标在画面上不会冲过头再往回甩）
        // 往外拉（看得更多）：光标先在画面里挪到要去的地方（镜头不动），接下来那一段（多半是拖动）镜头和它一起拉开；
        // 后面没有动作了就等光标停下再拉。光标第一段就要出画面：和这一段一起拉
        if (target.z < cur.z - 0.05) {
          const next = segs.find((s) => s.t0 > tr.t0 + 0.01 && s.t0 < f.t1 + 0.05)
          const here = inView(cur, tr.x1, tr.y1)
          if (here && next && next.t0 < tr.t1 + 0.6) push(Math.max(floor, next.t0), Math.max(0.45, next.t1 - next.t0), target, next.e === 1 ? 2 : 1)
          else if (here) push(Math.max(floor, tr.t1 + 0.04), dur, target)
          else push(Math.max(floor, tr.t0), Math.max(0.45, tr.t1 - tr.t0), target, tr.e === 1 ? 2 : 1)
        }
        else if (!inView(cur, tr.x1, tr.y1) || soon) push(Math.max(floor, tr.t0), Math.max(0.45, tr.t1 - tr.t0), target, tr.e === 1 ? 2 : 1)
        // 错开：光标到了（点下去）再推近
        else push(Math.max(floor, tr.t1 + 0.04), dur, target)
      } else push(Math.max(floor, f.t0), dur, target)
    }
  }
  const last = list[list.length - 1]
  if (last && cur.z > 1.001) push(Math.max(busyUntil, last.t1 + 0.9), 0.85, { ...CAM0 })
  return keys
}

const round3 = (v: number): number => Math.round(v * 1000) / 1000
const round4 = (v: number): number => Math.round(v * 10000) / 10000

// ── 光标 ─────────────────────────────────────────────────────────────

export type CursorAt = { x: number; y: number; visible: boolean; press: number; moving: number }

/** 移动段的缓动：手移鼠标（见 handEase），拖动是匀速偏柔 */
function segEase(seg: TutCursorSeg, u: number): number {
  return seg.e === 1 ? easeInOut(u) : handEase(u)
}

function bez(a: number, b: number, c: number, u: number): number {
  return (1 - u) * (1 - u) * a + 2 * (1 - u) * u * b + u * u * c
}

/** t 时刻光标在哪（内容区比例坐标）、按没按下 */
export function cursorAt(track: TutTrack, t: number): CursorAt {
  let x = 0.5
  let y = 0.5
  let visible = false
  let moving = 0
  const segs = track.cur
  if (segs?.length) {
    visible = true
    // 二分找最后一段 t0 <= t
    let lo = 0
    let hi = segs.length - 1
    let idx = -1
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      if (segs[mid].t0 <= t) {
        idx = mid
        lo = mid + 1
      } else hi = mid - 1
    }
    if (idx < 0) {
      x = segs[0].x0
      y = segs[0].y0
    } else {
      const s = segs[idx]
      if (t >= s.t1) {
        x = s.x1
        y = s.y1
      } else {
        const u = segEase(s, (t - s.t0) / Math.max(1e-3, s.t1 - s.t0))
        x = bez(s.x0, s.bx, s.x1, u)
        y = bez(s.y0, s.by, s.y1, u)
        moving = 1
      }
    }
  } else if (track.pts && track.pts.length >= 3) {
    const p = track.pts
    const n = Math.floor(p.length / 3)
    let lo = 0
    let hi = n - 1
    let idx = 0
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      if (p[mid * 3] <= t) {
        idx = mid
        lo = mid + 1
      } else hi = mid - 1
    }
    const j = Math.min(n - 1, idx + 1)
    const ta = p[idx * 3]
    const tb = p[j * 3]
    const u = tb > ta ? c01((t - ta) / (tb - ta)) : 0
    x = lerp(p[idx * 3 + 1], p[j * 3 + 1], u)
    y = lerp(p[idx * 3 + 2], p[j * 3 + 2], u)
    visible = true
  }
  if (track.cards?.some(([a, b]) => t >= a && t <= b)) visible = false
  // 按下：点击前后各一小下；拖动按住期间一直按着
  let press = 0
  for (const c of track.clk ?? []) {
    const d = t - c[0]
    if (d > -0.09 && d < 0.16) press = Math.max(press, d < 0 ? 1 + d / 0.09 : 1 - d / 0.16)
  }
  for (const [a, b] of track.hold ?? []) if (t >= a && t <= b) press = 1
  return { x, y, visible, press: c01(press), moving }
}

// ── 画 ───────────────────────────────────────────────────────────────

export type Wallpaper = 'aurora' | 'sunrise' | 'mint' | 'graphite' | 'paper'
export const WALLPAPERS: Array<[Wallpaper, string]> = [
  ['aurora', '极光（深蓝 + 紫，默认）'],
  ['sunrise', '晨光（暖粉橙）'],
  ['mint', '薄荷（清新蓝绿）'],
  ['graphite', '石墨（深灰）'],
  ['paper', '纸白（浅色）']
]
const WALL: Record<Wallpaper, { base: [string, string]; blobs: string[]; ink: string; sub: string; dark: boolean }> = {
  aurora: { base: ['#0b1024', '#151a3a'], blobs: ['#3b5bff', '#8b5cf6', '#06b6d4'], ink: '#f4f6ff', sub: 'rgba(222,228,255,0.72)', dark: true },
  sunrise: { base: ['#ffe9de', '#ffd6e0'], blobs: ['#ff9f7a', '#ff7eb3', '#ffd27a'], ink: '#2a1b24', sub: 'rgba(60,35,45,0.66)', dark: false },
  mint: { base: ['#dff7f1', '#d9ecff'], blobs: ['#5eead4', '#60a5fa', '#a7f3d0'], ink: '#10302c', sub: 'rgba(20,60,56,0.66)', dark: false },
  graphite: { base: ['#121316', '#1d1f24'], blobs: ['#3a3f4a', '#2b5fd9', '#4b5563'], ink: '#f3f4f6', sub: 'rgba(230,232,238,0.66)', dark: true },
  paper: { base: ['#f6f5f2', '#eceae4'], blobs: ['#ffffff', '#dfe7ff', '#f1e7da'], ink: '#1f2328', sub: 'rgba(40,44,52,0.62)', dark: false }
}
export function wallTone(w: string): { ink: string; sub: string; dark: boolean } {
  const p = WALL[(w as Wallpaper) in WALL ? (w as Wallpaper) : 'aurora']
  return { ink: p.ink, sub: p.sub, dark: p.dark }
}

/** 壁纸：两色斜向渐变 + 三团很大的柔光（慢慢漂）+ 很淡的颗粒 */
export function paintWallpaper(c: Ctx, W: number, H: number, kind: string, t: number): void {
  const p = WALL[(kind as Wallpaper) in WALL ? (kind as Wallpaper) : 'aurora']
  const g = c.createLinearGradient(0, 0, W, H)
  g.addColorStop(0, p.base[0])
  g.addColorStop(1, p.base[1])
  c.fillStyle = g
  c.fillRect(0, 0, W, H)
  const S = Math.max(W, H)
  const spots: Array<[number, number, number]> = [
    [0.18 + 0.03 * Math.sin(t * 0.11), 0.2 + 0.03 * Math.cos(t * 0.09), 0.62],
    [0.86 + 0.03 * Math.cos(t * 0.08), 0.32 + 0.04 * Math.sin(t * 0.1), 0.55],
    [0.52 + 0.04 * Math.sin(t * 0.07 + 1), 1.02 + 0.03 * Math.cos(t * 0.12), 0.7]
  ]
  spots.forEach(([x, y, r], i) => {
    const rg = c.createRadialGradient(x * W, y * H, 0, x * W, y * H, r * S)
    rg.addColorStop(0, hexA(p.blobs[i], p.dark ? 0.42 : 0.55))
    rg.addColorStop(1, hexA(p.blobs[i], 0))
    c.fillStyle = rg
    c.fillRect(0, 0, W, H)
  })
}

function hexA(hex: string, a: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  if (!m) return hex
  const n = parseInt(m[1], 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a.toFixed(3)})`
}

/** 圆角矩形路径；begin=false 时接在当前路径后面（和外框一起做 evenodd 镂空用） */
export function rrect(c: Ctx, x: number, y: number, w: number, h: number, r: number, begin = true): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  if (begin) c.beginPath()
  c.moveTo(x + rr, y)
  c.arcTo(x + w, y, x + w, y + h, rr)
  c.arcTo(x + w, y + h, x, y + h, rr)
  c.arcTo(x, y + h, x, y, rr)
  c.arcTo(x, y, x + w, y, rr)
  c.closePath()
}

/** 画框外面铺壁纸（盖住录屏放大后伸出画框的部分）、画框投影、细描边 */
export function paintFrameSurround(c: Ctx, W: number, H: number, lay: TutLayout, wall: string, t: number, shadow: boolean): void {
  const f = lay.frame
  const r = lay.radius
  c.save()
  // 外面一圈（整个画面减去圆角画框）
  c.beginPath()
  c.rect(0, 0, W, H)
  rrect(c, f.x, f.y, f.w, f.h, r, false)
  c.clip('evenodd')
  paintWallpaper(c, W, H, wall, t)
  if (shadow) {
    // 投影：把画框画在画面外很远的地方，只让影子偏回来（画框本身不盖住录屏）
    const off = W * 3
    c.shadowColor = 'rgba(0,0,0,0.38)'
    c.shadowBlur = Math.max(8, H * 0.045)
    c.shadowOffsetX = off
    c.shadowOffsetY = off + H * 0.012
    rrect(c, f.x - off, f.y - off, f.w, f.h, r)
    c.fillStyle = '#000'
    c.fill()
  }
  c.restore()
  // 细描边：画框像一块屏幕
  c.save()
  rrect(c, f.x + 0.5, f.y + 0.5, f.w - 1, f.h - 1, r)
  c.lineWidth = Math.max(1, H * 0.0012)
  c.strokeStyle = wallTone(wall).dark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.12)'
  c.stroke()
  c.restore()
}

/** 箭头光标（白底黑边，带一点投影），尖端在 (x, y)；size = 箭头高度 */
export function paintCursor(c: Ctx, x: number, y: number, size: number, press: number): void {
  const k = (size / 24) * (1 - press * 0.12)
  c.save()
  c.translate(x, y)
  c.scale(k, k)
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(0, 21)
  c.lineTo(5.2, 16.3)
  c.lineTo(8.9, 24.4)
  c.lineTo(12.2, 22.9)
  c.lineTo(8.6, 15.1)
  c.lineTo(15.2, 15.1)
  c.closePath()
  c.shadowColor = 'rgba(0,0,0,0.35)'
  c.shadowBlur = 3.2
  c.shadowOffsetY = 1.4
  c.fillStyle = '#ffffff'
  c.fill()
  c.shadowColor = 'rgba(0,0,0,0)'
  c.lineJoin = 'round'
  c.lineWidth = 1.5
  c.strokeStyle = '#111317'
  c.stroke()
  c.restore()
}

/** 点击波纹：一圈往外扩、一下实心光点 */
export function paintRipple(c: Ctx, x: number, y: number, size: number, age: number, accent: string, kind: number): void {
  const dur = 0.5
  if (age < 0 || age > dur) return
  const u = age / dur
  const r = size * (0.35 + 1.15 * easeOut(u))
  c.save()
  c.globalAlpha *= 1 - u
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.lineWidth = Math.max(1.5, size * 0.09 * (1 - u * 0.5))
  c.strokeStyle = kind === 2 ? '#f59e0b' : accent
  c.stroke()
  if (kind === 1 && u > 0.18) {
    c.beginPath()
    c.arc(x, y, r * 0.62, 0, Math.PI * 2)
    c.stroke()
  }
  c.globalAlpha *= 0.45
  c.beginPath()
  c.arc(x, y, size * 0.32 * (1 - u), 0, Math.PI * 2)
  c.fillStyle = kind === 2 ? '#f59e0b' : accent
  c.fill()
  c.restore()
}

/** 光标光圈（手动录屏：真光标在画面里，只在它周围加一圈淡黄光） */
export function paintHalo(c: Ctx, x: number, y: number, size: number): void {
  c.save()
  c.beginPath()
  c.arc(x, y, size * 0.75, 0, Math.PI * 2)
  c.fillStyle = 'rgba(255,214,10,0.2)'
  c.fill()
  c.lineWidth = Math.max(1.2, size * 0.06)
  c.strokeStyle = 'rgba(255,214,10,0.7)'
  c.stroke()
  c.restore()
}

export function uiFont(size: number, weight = 600): string {
  return `${weight} ${Math.max(1, Math.round(size))}px ${fontFamilyOf('sans')}`
}

/** 按键提示：一排键帽（Ctrl ＋ Z），从下面弹出来 */
export function paintKeycaps(c: Ctx, label: string, cx: number, y: number, H: number, age: number, life: number): void {
  if (age < 0 || age > life) return
  const kin = backOut(age / 0.22)
  const kout = 1 - c01((age - (life - 0.25)) / 0.25)
  const a = c01(age / 0.12) * kout
  if (a <= 0.01) return
  const keys = label.split('+').map((s) => s.trim()).filter(Boolean)
  const fs = H * 0.03
  const padX = fs * 0.62
  const kh = fs * 1.95
  c.save()
  c.font = uiFont(fs, 700)
  const ws = keys.map((k) => Math.max(kh, c.measureText(k).width + padX * 2))
  const plus = fs * 1.05
  const total = ws.reduce((s, w) => s + w, 0) + plus * (keys.length - 1)
  let x = cx - total / 2
  c.globalAlpha *= a
  c.translate(0, (1 - kin) * H * 0.03)
  keys.forEach((k, i) => {
    const w = ws[i]
    rrect(c, x, y - kh / 2 + kh * 0.08, w, kh, kh * 0.2)
    c.fillStyle = 'rgba(0,0,0,0.45)'
    c.fill()
    rrect(c, x, y - kh / 2, w, kh, kh * 0.2)
    c.fillStyle = 'rgba(28,30,36,0.92)'
    c.fill()
    c.lineWidth = Math.max(1, H * 0.0011)
    c.strokeStyle = 'rgba(255,255,255,0.22)'
    c.stroke()
    c.fillStyle = '#ffffff'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(k, x + w / 2, y + fs * 0.04)
    x += w
    if (i < keys.length - 1) {
      c.fillStyle = 'rgba(255,255,255,0.85)'
      c.fillText('+', x + plus / 2, y)
      x += plus
    }
  })
  c.restore()
}

/** 高亮框：框外压暗一点、框一圈强调色描边（微微呼吸）、旁边一枚标签 */
export function paintHighlight(c: Ctx, W: number, H: number, r: Rect, age: number, life: number, accent: string, label: string, t: number): void {
  const a = c01(age / 0.25) * (1 - c01((age - (life - 0.3)) / 0.3))
  if (a <= 0.01) return
  const pad = H * 0.008
  const x = r.x - pad
  const y = r.y - pad
  const w = r.w + pad * 2
  const h = r.h + pad * 2
  const rad = Math.min(H * 0.012, w / 3, h / 3)
  c.save()
  c.globalAlpha *= a
  c.beginPath()
  c.rect(0, 0, W, H)
  rrect(c, x, y, w, h, rad, false)
  c.fillStyle = 'rgba(6,8,14,0.34)'
  c.fill('evenodd')
  const breathe = 0.6 + 0.4 * Math.sin(t * 5)
  rrect(c, x, y, w, h, rad)
  c.shadowColor = hexA(accent, 0.75)
  c.shadowBlur = H * 0.014 * breathe
  c.lineWidth = Math.max(2, H * 0.0028)
  c.strokeStyle = accent
  c.stroke()
  c.shadowBlur = 0
  if (label) {
    const fs = H * 0.024
    c.font = uiFont(fs, 700)
    const tw = c.measureText(label).width
    const bw = tw + fs * 1.4
    const bh = fs * 1.9
    const below = y - bh - H * 0.012 < H * 0.06
    const bx = clamp(x, H * 0.02, W - bw - H * 0.02)
    const by = below ? y + h + H * 0.012 : y - bh - H * 0.012
    rrect(c, bx, by, bw, bh, bh / 2)
    c.fillStyle = accent
    c.fill()
    c.fillStyle = '#ffffff'
    c.textAlign = 'left'
    c.textBaseline = 'middle'
    c.fillText(label, bx + fs * 0.7, by + bh / 2 + fs * 0.03)
  }
  c.restore()
}

/** 一句话截短到宽度以内 */
export function fitText(c: Ctx, s: string, maxW: number): string {
  if (c.measureText(s).width <= maxW) return s
  const ch = Array.from(s)
  while (ch.length > 1 && c.measureText(`${ch.join('')}…`).width > maxW) ch.pop()
  return `${ch.join('')}…`
}

/** 全景时画框上方：左边课时标签（强调色小块 + 「第 2 课 · 分割视频」），右边步骤进度；推近后淡掉 */
export function paintBadge(c: Ctx, W: number, H: number, track: TutTrack, lay: TutLayout, t: number, wall: string, accent: string): void {
  const steps = track.steps ?? []
  const cur = steps.find((s) => t >= s.t0 && t < s.t1)
  if (!cur) return
  const a = c01(1 - (lay.z - 1) / 0.14) * c01((t - cur.t0) / 0.3 + (steps.indexOf(cur) > 0 ? 1 : 0))
  if (a <= 0.01) return
  const home = homeFrame(track, W, H)
  const tone = wallTone(wall)
  const y = home.y * 0.5
  const fs = H * 0.022
  c.save()
  c.globalAlpha *= a
  c.font = uiFont(fs, 700)
  const lessonName = track.lessons?.[cur.lesson - (track.lesson0 ?? 1)] ?? ''
  const tag = `第 ${cur.lesson} 课`
  const tagW = c.measureText(tag).width + fs * 1.2
  const bh = fs * 1.7
  rrect(c, home.x, y - bh / 2, tagW, bh, bh * 0.28)
  c.fillStyle = accent
  c.fill()
  c.fillStyle = '#fff'
  c.textAlign = 'left'
  c.textBaseline = 'middle'
  c.fillText(tag, home.x + fs * 0.6, y + fs * 0.03)
  c.fillStyle = tone.ink
  c.font = uiFont(fs, 600)
  const title = fitText(c, `${lessonName ? `${lessonName} · ` : ''}${cur.title}`, home.w * 0.62)
  c.fillText(title, home.x + tagW + fs * 0.7, y + fs * 0.03)
  // 右边：这一课里第几步（小圆点）
  const sameLesson = steps.filter((s) => s.lesson === cur.lesson)
  const idx = sameLesson.indexOf(cur)
  const n = sameLesson.length
  if (n > 1) {
    const dot = fs * 0.34
    const gap = fs * 0.95
    let x = home.x + home.w - (n - 1) * gap
    for (let i = 0; i < n; i += 1) {
      c.beginPath()
      c.arc(x, y, i === idx ? dot * 1.25 : dot, 0, Math.PI * 2)
      c.fillStyle = i <= idx ? accent : tone.dark ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.2)'
      c.fill()
      x += gap
    }
  }
  c.restore()
}
