/**
 * 人物叙事 风格11「圆圈聚焦」（fx-e19-s11）：风格10 的整套规则（无描边字幕、低饱和黄重点词、B-roll / MG 硬切），
 * 主画面加圆形遮罩把头部圈出来，重点词沿圆弧排开。
 * 单独的视频效果「圆圈聚焦」（fx-e19-circle）用同一套画法，可以加在任意口播片段上。
 */
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { B, C, R, Sel, faceRect, frameOf, sec, timeOf } from './fxWgKit'
import { contentRect } from './hostFraming'
import { E, c01 } from './pushKit'
import {
  E19_RING_ACCENT, E19_RING_PARAMS, RING_ARC_LAYOUTS, makeRingPaint, paintRingSubtitle, paintRingWords, ringCrop, ringFont,
  ringMedianFace, ringPlan, ringSmoothFace, shade,
  type RingBox, type RingCircle, type RingFocus, type RingScene, type RingShotCtx, type RingWordLook
} from './editor19Ring'

export const E19_CIRCLE_ID = 'fx-e19-s11'
export const E19_CIRCLE_FX_ID = 'fx-e19-circle'
const SIZE = 0.36
const FILL = 0.62

// ── 几何 ─────────────────────────────────────────────────────────────
/** 画布坐标 = 快照坐标 × s + (x, y) */
type Affine = { s: number; x: number; y: number }
const IDENTITY: Affine = { s: 1, x: 0, y: 0 }
const clamp = (v: number, a: number, b: number): number => Math.min(Math.max(a, b), Math.max(a, v))
const fromCrop = (crop: RingBox | null, W: number): Affine => (crop ? { s: W / crop.w, x: -crop.x * (W / crop.w), y: -crop.y * (W / crop.w) } : IDENTITY)
const mixAffine = (a: Affine, b: Affine, k: number): Affine => ({ s: a.s + (b.s - a.s) * k, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k })
const mapBox = (f: RingBox, m: Affine): RingBox => ({ x: f.x * m.s + m.x, y: f.y * m.s + m.y, w: f.w * m.s, h: f.h * m.s })

/** 圆的版面位置：竖屏圆心在 41% 高，横屏 45.5%，下面留给字幕 */
export function ringCircle(W: number, H: number, size: number, dx: number, dy: number): RingCircle {
  const cy = H > W * 1.2 ? 0.41 : W > H * 1.2 ? 0.455 : 0.45
  return { cx: W * (0.5 + dx), cy: H * (cy + dy), r: Math.min(W, H) * size }
}
/** 整个头（头发到下巴）的框；软件的脸框上沿大约在额头 */
const headBox = (face: RingBox): RingBox => ({ x: face.x - face.w * 0.2, y: face.y - face.h * 0.42, w: face.w * 1.4, h: face.h * 1.44 })

/** 按头部重新取景：头高占圆直径的 fill，头心落在圆心略上；源画面永远盖满整个圆 */
export function circleFrame(content: RingBox, face: RingBox, g: RingCircle, fill: number, zoom: number): Affine {
  const head = headBox(face)
  const s = Math.max((2 * g.r) / Math.min(content.w, content.h), ((fill * 2 * g.r) / Math.max(1, head.h)) * zoom)
  const side = (2 * g.r) / s
  const x = clamp(head.x + head.w / 2 - side / 2, content.x, content.x + content.w - side)
  const y = clamp(head.y + head.h / 2 - side * 0.47, content.y, content.y + content.h - side)
  return { s, x: g.cx - g.r - x * s, y: g.cy - g.r - y * s }
}
/** 画面不动：圆套在现在的头上，「头在圈里占的高度」越大圈得越紧 */
function circleOnHead(W: number, H: number, face: RingBox, fill: number, dx: number, dy: number): RingCircle {
  const head = headBox(face)
  const S = Math.min(W, H)
  let r = clamp((head.h * 0.62 * FILL) / Math.max(0.1, fill), S * 0.12, S * 0.42)
  let cy = head.y + head.h / 2
  // 竖屏的字幕在下三分之一：圆的下沿收在字幕带上方，头发到下巴仍圈全
  const low = H > W * 1.2 ? H * 0.635 : H
  if (cy + r > low) {
    r = Math.max(S * 0.12, Math.min(r, (low - Math.max(0, head.y - S * 0.01)) / 2))
    cy = low - r
  }
  const edge = r + S * 0.025
  // 只把自动算的位置收进画面；手动左右 / 上下移动照实生效
  return { cx: clamp(head.x + head.w / 2, edge, W - edge) + W * dx, cy: clamp(cy, edge, H - edge) + H * dy, r }
}

// ── 画法 ─────────────────────────────────────────────────────────────
export type CircleLook = {
  outside: 'blur' | 'mono' | 'dim' | 'solid' | 'paper' | 'none'
  blur: number; dim: number; sat: number; color: string; shadow: number
  ring: 'solid' | 'double' | 'dash' | 'hand' | 'none'
  ringColor: string; ringW: number; ringGap: number
}
const circleLook = (v: MotionValues): CircleLook => ({
  outside: strParam(v, 'outside', 'blur') as CircleLook['outside'],
  blur: numParam(v, 'outBlur', 0.026),
  dim: numParam(v, 'outDim', 0.5),
  sat: numParam(v, 'outSat', 0.55),
  color: strParam(v, 'outColor', '#17191E'),
  shadow: numParam(v, 'circleShadow', 0.5),
  ring: strParam(v, 'ringStyle', 'solid') as CircleLook['ring'],
  ringColor: strParam(v, 'ringColor', E19_RING_ACCENT),
  ringW: numParam(v, 'ringW', 0.007),
  ringGap: numParam(v, 'ringGap', 0.012)
})
/** 圆加圈线一共占多大 */
const outerRadius = (g: RingCircle, S: number, look: CircleLook): number => g.r + (look.ring === 'none' ? 0 : S * (look.ringGap + look.ringW))

function drawSnap(c: CanvasRenderingContext2D, snap: CanvasImageSource, content: RingBox, m: Affine): void {
  c.drawImage(snap, content.x, content.y, content.w, content.h, content.x * m.s + m.x, content.y * m.s + m.y, content.w * m.s, content.h * m.s)
}
function paintOutside(c: CanvasRenderingContext2D, snap: CanvasImageSource, content: RingBox, full: Affine, W: number, H: number, look: CircleLook, lift?: Lift): void {
  if (look.outside === 'solid' || look.outside === 'paper') {
    c.fillStyle = look.outside === 'paper' ? '#F3F0E8' : look.color
    c.fillRect(0, 0, W, H)
    return
  }
  if (look.outside === 'none') {
    drawSnap(c, snap, content, full)
    return
  }
  const S = Math.min(W, H)
  const blur = look.outside === 'dim' ? 0 : S * look.blur
  const tone = look.outside === 'mono' ? 'grayscale(1)' : look.outside === 'blur' ? `saturate(${look.sat.toFixed(3)})` : ''
  let at = mapBox(content, full)
  if (at.x > 0.5 || at.y > 0.5 || at.x + at.w < W - 0.5 || at.y + at.h < H - 0.5) {
    const k = Math.max(W / at.w, H / at.h)
    at = { x: (W - at.w * k) / 2, y: (H - at.h * k) / 2, w: at.w * k, h: at.h * k }
  }
  // 略放大铺满，模糊时画面边缘不会透出暗边
  let grow = 1 + (blur * 2.5) / S
  // 底下那张虚化画面的头比圆大时，头发会从圆上方露出来像一团影子：整张往下让一点，藏到圆后面
  let down = 0
  if (lift && lift.head > 1 && H / 2 + (lift.head - H / 2) * grow < lift.top) {
    down = Math.min(H * 0.08, lift.top - (H / 2 + (lift.head - H / 2) * grow))
    if (down > (grow - 1) * (H / 2) - 2) {
      down = Math.min(H * 0.08, ((lift.top - lift.head) * H) / (2 * lift.head))
      grow = Math.max(grow, 1 + (2 * down) / H + 0.002)
    }
  }
  c.save()
  c.filter = [blur > 0.5 ? `blur(${blur.toFixed(1)}px)` : '', `brightness(${(1 - look.dim).toFixed(3)})`, tone].filter(Boolean).join(' ')
  c.drawImage(snap, content.x, content.y, content.w, content.h, W / 2 + (at.x - W / 2) * grow, H / 2 + (at.y - H / 2) * grow + down, at.w * grow, at.h * grow)
  c.restore()
}
function paintLine(c: CanvasRenderingContext2D, g: RingCircle, radius: number, S: number, look: CircleLook, t: number, progress: number): void {
  const p = c01(progress)
  if (look.ring === 'none' || p <= 0) return
  const w = S * look.ringW
  const R0 = radius + S * look.ringGap + w / 2
  const from = -Math.PI / 2
  c.save()
  c.strokeStyle = look.ringColor
  c.lineWidth = w
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.shadowColor = 'rgba(0,0,0,0.35)'
  c.shadowBlur = S * 0.012
  c.beginPath()
  if (look.ring === 'hand') {
    // 马克笔画圈：半径略抖，收笔越过起点一点
    const sweep = Math.PI * 2 * 1.06 * p
    const steps = Math.max(2, Math.ceil(sweep / 0.05))
    for (let i = 0; i <= steps; i++) {
      const d = (sweep * i) / steps
      const a = from - 0.25 + d
      const rr = R0 * (1 + 0.012 * Math.sin(a * 3 + 0.8) + 0.007 * Math.sin(a * 7)) + (d / (Math.PI * 2)) * w * 1.2
      const x = g.cx + rr * Math.cos(a)
      const y = g.cy + rr * Math.sin(a)
      if (i) c.lineTo(x, y)
      else c.moveTo(x, y)
    }
    c.lineWidth = w * 1.25
    c.stroke()
  } else {
    if (look.ring === 'dash') {
      c.setLineDash([S * 0.022, S * 0.018])
      c.lineDashOffset = -t * S * 0.03
    }
    c.arc(g.cx, g.cy, R0, from, from + Math.PI * 2 * p)
    c.stroke()
    if (look.ring === 'double') {
      c.beginPath()
      c.lineWidth = w * 0.45
      c.arc(g.cx, g.cy, R0 + w * 2.2, from, from + Math.PI * 2 * p)
      c.stroke()
    }
  }
  c.restore()
}
export type CircleEnter = { mode: 'iris' | 'pop' | 'cut'; p: number }
/** head = 圈外那张画面里头发上沿的画布高度，top = 圆（含圈线）的上沿 */
type Lift = { head: number; top: number }
type Focus = { W: number; H: number; content: RingBox; full: Affine; inner: Affine; g: RingCircle; look: CircleLook; enter: CircleEnter; t: number; draw: number; back?: Affine; lift?: Lift }
/** 收拢途中插值出来的取景可能盖不住圆（露黑边）：缩放和位置夹到盖得住圆在画面里的部分 */
function cover(m: Affine, content: RingBox, g: RingCircle, r: number, W: number, H: number): Affine {
  const x0 = Math.max(0, g.cx - r)
  const y0 = Math.max(0, g.cy - r)
  const x1 = Math.min(W, g.cx + r)
  const y1 = Math.min(H, g.cy + r)
  const s = Math.max(m.s, (x1 - x0) / content.w, (y1 - y0) / content.h)
  return { s, x: clamp(m.x, x1 - (content.x + content.w) * s, x0 - content.x * s), y: clamp(m.y, y1 - (content.y + content.h) * s, y0 - content.y * s) }
}
/** 一帧：圈外处理 → 圆里重新取景的画面 → 圈线。p < 1 时做出现动画（从全画面收拢 / 弹一下） */
function paintCircleFocus(c: CanvasRenderingContext2D, snap: CanvasImageSource, o: Focus): void {
  const { W, H, g, look } = o
  const S = Math.min(W, H)
  const far = Math.hypot(Math.max(g.cx, W - g.cx), Math.max(g.cy, H - g.cy)) + 2
  const p = c01(o.enter.p)
  let radius = g.r
  let inner = o.inner
  if (o.enter.mode === 'iris' && p < 1) {
    const k = E.inOut(p)
    radius = far + (g.r - far) * k
    inner = cover(mixAffine(o.full, o.inner, k), o.content, g, radius, W, H)
  } else if (o.enter.mode === 'pop' && p < 1) {
    const k = 0.84 + 0.16 * E.back(p)
    radius = g.r * k
    inner = { s: o.inner.s * k, x: g.cx + (o.inner.x - g.cx) * k, y: g.cy + (o.inner.y - g.cy) * k }
  }
  c.clearRect(0, 0, W, H)
  paintOutside(c, snap, o.content, o.back ?? o.full, W, H, look, o.lift)
  if (look.outside !== 'none') {
    if (look.shadow > 0 && radius < far - 4) {
      c.save()
      c.shadowColor = `rgba(0,0,0,${(0.65 * look.shadow).toFixed(3)})`
      c.shadowBlur = S * 0.07 * look.shadow
      c.fillStyle = '#000000'
      c.beginPath()
      c.arc(g.cx, g.cy, Math.max(1, radius), 0, Math.PI * 2)
      c.fill()
      c.restore()
    }
    c.save()
    c.beginPath()
    c.arc(g.cx, g.cy, Math.max(1, radius), 0, Math.PI * 2)
    c.clip()
    drawSnap(c, snap, o.content, inner)
    c.restore()
  }
  // 浅色纸面上浅黄圈线看不清，压深一档
  paintLine(c, g, radius, S, look.outside === 'paper' ? { ...look, ringColor: shade(look.ringColor, 0.72) } : look, o.t, o.draw)
}

// ── 风格11 的主画面 ──────────────────────────────────────────────────
/** 这一镜圈不圈头：编排写了按编排，没写看 circleWhen */
const circleOn = (v: MotionValues, s: RingScene): boolean => (s.k === 'host' || s.k === 'words') && (s.circle ?? (strParam(v, 'circleWhen', 'all') !== 'words' || s.k === 'words'))
/** 连续圈着头、景别相同的几镜共用一个取景，换词不跳画 */
function runFace(o: RingShotCtx): RingBox {
  if (boolParam(o.v, 'circleFollow', false)) return o.pick(ringSmoothFace(o.samples, o.base + o.t))
  const close = Boolean(o.scenes[o.i]!.close)
  const same = (s: RingScene | undefined): boolean => s !== undefined && circleOn(o.v, s) && Boolean(s.close) === close
  let a = o.i
  let b = o.i
  while (same(o.scenes[a - 1])) a--
  while (same(o.scenes[b + 1])) b++
  return o.pick(ringMedianFace(o.samples, o.base + o.scenes[a]!.t, o.base + (o.scenes[b + 1]?.t ?? o.dur)))
}
const zoomOf = (o: RingShotCtx, close: boolean): number => numParam(o.v, 'hostZoom', 1) * (close ? numParam(o.v, 'closeZoom', 1.14) : 1)
// 只压暗（聚光灯）和只画圈时圈里圈外是同一张清楚的画面，不能重新取景
const keepPicture = (v: MotionValues, look: CircleLook): boolean => strParam(v, 'circleFrame', 'head') === 'keep' || look.outside === 'none' || look.outside === 'dim'
function shotGeometry(o: RingShotCtx, face: RingBox, zoom: number, look: CircleLook): { g: RingCircle; inner: Affine; full: Affine; content: RingBox; back?: Affine; lift?: Lift } {
  const content = contentRect(o.box, o.W, o.H)
  const size = numParam(o.v, 'circleSize', SIZE)
  const dx = numParam(o.v, 'circleX', 0)
  const dy = numParam(o.v, 'circleY', 0)
  const full = fromCrop(ringCrop(o.box, o.W, o.H, face, zoom), o.W)
  if (keepPicture(o.v, look)) return { g: circleOnHead(o.W, o.H, mapBox(face, full), numParam(o.v, 'headFill', FILL), dx, dy), inner: full, full, content }
  const g = ringCircle(o.W, o.H, size, dx, dy)
  // 圈外画面不跟着近景放大：近景只放大圈里，底图一直不动
  const back = fromCrop(ringCrop(o.box, o.W, o.H, face, zoomOf(o, false)), o.W)
  const lift = { head: headBox(mapBox(face, back)).y, top: g.cy - outerRadius(g, Math.min(o.W, o.H), look) }
  return { g, inner: circleFrame(content, face, g, numParam(o.v, 'headFill', FILL), zoom), full, content, back, lift }
}
const FOCUS: RingFocus = {
  anchor: (o) => {
    const look = circleLook(o.v)
    const whole = o.pick(ringMedianFace(o.samples, o.base, o.base + o.dur))
    const { g } = shotGeometry(o, whole, zoomOf(o, false), look)
    const R1 = outerRadius(g, Math.min(o.W, o.H), look)
    return { x: g.cx - R1, y: g.cy - R1, w: 2 * R1, h: (2 * R1) / 1.05 }
  },
  host: (o) => {
    const { c, W, H, snap, v, t, scenes, i } = o
    const s = scenes[i]!
    if (!snap) return { words: null, paper: false }
    if (!circleOn(v, s)) {
      // 这一镜不圈：和风格10 一样的全画面取景
      if (o.crop) {
        c.clearRect(0, 0, W, H)
        c.drawImage(snap, o.crop.x, o.crop.y, o.crop.w, o.crop.h, 0, 0, W, H)
      }
      return { words: null, paper: false }
    }
    const look = circleLook(v)
    const face = runFace(o)
    const shot = shotGeometry(o, face, zoomOf(o, Boolean(s.close)), look)
    const prev = scenes[i - 1]
    const fresh = !prev || !circleOn(v, prev)
    // 从素材 / MG 硬切回来圆直接在位；口播里从全画面到圈头才做出现动画
    const cutBack = prev !== undefined && (prev.k === 'broll' || prev.k === 'mg')
    const mode = fresh && !cutBack ? (strParam(v, 'circleIn', 'iris') as CircleEnter['mode']) : 'cut'
    const inSec = Math.max(0.01, numParam(v, 'circleInSec', 0.36))
    const since = t - s.t
    const draw = fresh && boolParam(v, 'ringDraw', true) ? c01((since - (mode === 'cut' ? 0 : inSec * 0.7)) / Math.max(0.01, numParam(v, 'ringDrawSec', 0.4))) : 1
    paintCircleFocus(c, snap, { W, H, ...shot, look, enter: { mode, p: since / inSec }, t, draw })
    // 头顶一排放不下时最多压到头发上沿
    const hair = mapBox(headBox(face), shot.inner).y - Math.min(W, H) * 0.01
    const R1 = outerRadius(shot.g, Math.min(W, H), look)
    const fw = R1 / 0.7
    const fh = R1 / 0.82
    return {
      words: { face: { x: shot.g.cx - R1 + fw * 0.2, y: shot.g.cy - fh * 0.4, w: fw, h: fh }, circle: { cx: shot.g.cx, cy: shot.g.cy, r: R1 }, keep: hair },
      paper: look.outside === 'paper'
    }
  }
}

// ── 参数与效果 ───────────────────────────────────────────────────────
const onLine = [{ key: 'ringStyle', not: ['none'] }]
const manual = [{ key: 'headMode', is: ['manual'] }]
const CIRCLE_PARAMS: MotionParamDef[] = [
  { ...R('circleSize', '圆圈半径（占画面短边）', 'transform', 0.2, 0.48, 0.005, SIZE), when: [{ key: 'circleFrame', is: ['head'] }, { key: 'outside', not: ['none', 'dim'] }] },
  R('circleX', '圆圈左右移动（画面比例）', 'transform', -0.3, 0.3, 0.005, 0),
  R('circleY', '圆圈上下移动（画面比例）', 'transform', -0.3, 0.3, 0.005, 0),
  { ...Sel('circleFrame', '圈里怎么取景', 'transform', 'head', [['head', '按头部重新取景'], ['keep', '画面不动，圈住原来的头']]), when: [{ key: 'outside', not: ['none', 'dim'] }] },
  R('headFill', '头在圈里占的高度', 'transform', 0.4, 0.85, 0.01, FILL),
  Sel('outside', '圈外画面', 'look', 'blur', [['blur', '虚化压暗'], ['mono', '黑白虚化'], ['dim', '只压暗（聚光灯，画面不动）'], ['solid', '纯色底'], ['paper', '浅色纸面'], ['none', '不遮，只画圈']]),
  { ...R('outBlur', '圈外模糊（占画面短边）', 'look', 0, 0.08, 0.002, 0.026), when: [{ key: 'outside', is: ['blur', 'mono'] }] },
  { ...R('outDim', '圈外压暗', 'look', 0, 0.9, 0.01, 0.5), when: [{ key: 'outside', is: ['blur', 'mono', 'dim'] }] },
  { ...R('outSat', '圈外色彩饱和度', 'look', 0, 1, 0.01, 0.55), when: [{ key: 'outside', is: ['blur'] }] },
  { ...C('outColor', '圈外底色', '#17191E'), when: [{ key: 'outside', is: ['solid'] }] },
  { ...R('circleShadow', '圆圈投影', 'look', 0, 1, 0.01, 0.5), when: [{ key: 'outside', not: ['none'] }] },
  Sel('ringStyle', '圈线样式', 'look', 'solid', [['solid', '细线'], ['double', '双线'], ['dash', '转动虚线'], ['hand', '手绘圈'], ['none', '不要圈线']]),
  { ...C('ringColor', '圈线颜色', E19_RING_ACCENT), when: onLine },
  { ...R('ringW', '圈线粗细（占画面短边）', 'look', 0.002, 0.03, 0.001, 0.007), when: onLine },
  { ...R('ringGap', '圈线离圆里画面的距离（占画面短边）', 'look', 0, 0.04, 0.001, 0.012), when: onLine },
  { ...B('ringDraw', '圈线一笔画出来', 'anim', true), when: onLine },
  { ...sec(R('ringDrawSec', '圈线画完用时', 'anim', 0.1, 1.2, 0.05, 0.4)), when: [...onLine, { key: 'ringDraw', is: [true] }] },
  Sel('circleIn', '圆圈出现', 'anim', 'iris', [['iris', '从全画面收拢'], ['pop', '弹一下'], ['cut', '直接出现']]),
  { ...sec(R('circleInSec', '圆圈出现用时', 'anim', 0.1, 1, 0.02, 0.36)), when: [{ key: 'circleIn', not: ['cut'] }] }
]
const STYLE_ONLY: MotionParamDef[] = [
  // 单独使用时填了重点词就是出词镜头，这个选项只对整片编排或清空重点词后有用
  { ...Sel('circleWhen', '哪些口播镜头圈头', 'look', 'all', [['all', '所有口播镜头'], ['words', '只在出重点词时']]), whenAny: [{ key: 'planned', is: [true] }, { key: 'words', is: [''] }] },
  // 跟头数据由编排工具写入
  { ...B('circleFollow', '圈里跟着头移动取景', 'transform', false), when: [{ key: 'planned', is: [true] }] }
]
function styleParams(): MotionParamDef[] {
  const base = E19_RING_PARAMS.map((p) =>
    p.key === 'beats' ? { ...p, label: '分段参数（秒和 JSON，以 | 分隔）' }
      : p.key === 'kwLayout' ? Sel('kwLayout', '重点词排法', 'look', 'auto', RING_ARC_LAYOUTS)
        : p.key === 'headGap' ? { ...p, label: '重点词离圆圈的距离（画面比例）' } : p)
  const at = base.findIndex((p) => p.key === 'img')
  return [...base.slice(0, at), ...STYLE_ONLY, ...CIRCLE_PARAMS, ...base.slice(at)]
}
export const E19_CIRCLE_EFFECT: Eb3EffectDef = {
  id: E19_CIRCLE_ID,
  name: '人物叙事 · 圆圈聚焦（整片：圆形遮罩圈住头部、重点词沿圆弧排开、简洁字幕、B-roll / MG 硬切）',
  category: 'eb3',
  durationFrames: 600,
  params: styleParams()
}
export const E19_CIRCLE_FX: Eb3EffectDef = {
  id: E19_CIRCLE_FX_ID,
  name: '高级口播2 · 圆圈聚焦（圆形遮罩圈住头部）',
  category: 'eb3',
  durationFrames: 150,
  params: [
    Sel('headMode', '头的位置', 'transform', 'auto', [['auto', '自动找脸'], ['manual', '手动指定']]),
    { ...R('headX', '脸部中心（横向）', 'transform', 0, 1, 0.005, 0.5), when: manual },
    { ...R('headY', '脸部中心（纵向）', 'transform', 0.05, 0.95, 0.005, 0.42), when: manual },
    { ...R('headSize', '脸高占画面高', 'transform', 0.05, 0.7, 0.005, 0.26), when: manual },
    ...CIRCLE_PARAMS,
    sec(R('circleOutSec', '结尾放开用时（0 = 不放开）', 'anim', 0, 1, 0.02, 0))
  ]
}
export const E19_CIRCLE_PAINTER: Eb3Painter = makeRingPaint(FOCUS)

export const E19_CIRCLE_FX_PAINTER: Eb3Painter = (work, c, box, item, v, tools) => {
  const { W, H } = frameOf(work)
  const snap = tools.snapshot('e19circle', work)
  if (!snap) return
  const t = timeOf(item)
  const dur = Math.max(0.1, item.duration ?? 5)
  const look = circleLook(v)
  let face = faceRect(item, box, snap)
  if (strParam(v, 'headMode', 'auto') === 'manual') {
    const h = H * numParam(v, 'headSize', 0.26)
    face = { x: W * numParam(v, 'headX', 0.5) - h * 0.385, y: H * numParam(v, 'headY', 0.42) - h / 2, w: h * 0.77, h }
  }
  const content = contentRect(box, W, H)
  const size = numParam(v, 'circleSize', SIZE)
  const dx = numParam(v, 'circleX', 0)
  const dy = numParam(v, 'circleY', 0)
  const keep = keepPicture(v, look)
  const g = keep ? circleOnHead(W, H, face, numParam(v, 'headFill', FILL), dx, dy) : ringCircle(W, H, size, dx, dy)
  const inner = keep ? IDENTITY : circleFrame(content, face, g, numParam(v, 'headFill', FILL), 1)
  const mode = strParam(v, 'circleIn', 'iris') as CircleEnter['mode']
  const inSec = Math.max(0.01, numParam(v, 'circleInSec', 0.36))
  const outSec = numParam(v, 'circleOutSec', 0)
  const leaving = outSec > 0 && t > dur - outSec
  const left = leaving ? c01((dur - t) / outSec) : 1
  const enter: CircleEnter = leaving ? { mode: 'iris', p: left } : { mode, p: t / inSec }
  const draw = boolParam(v, 'ringDraw', true) ? c01((t - (mode === 'cut' ? 0 : inSec * 0.7)) / Math.max(0.01, numParam(v, 'ringDrawSec', 0.4))) * left : left
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  c.filter = 'none'
  paintCircleFocus(c, snap, { W, H, content, full: IDENTITY, inner, g, look, enter, t, draw, ...(keep ? {} : { lift: { head: headBox(face).y, top: g.cy - outerRadius(g, Math.min(W, H), look) } }) })
  c.restore()
}

/** 效果窗口缩略图：虚化的示意画面里圈着一个人像，风格版再带弧形重点词和字幕 */
export function paintCircleThumb(c: CanvasRenderingContext2D, id: string, w: number, h: number): boolean {
  if ((id !== E19_CIRCLE_ID && id !== E19_CIRCLE_FX_ID) || typeof document === 'undefined') return false
  const S = Math.min(w, h)
  const pic = document.createElement('canvas')
  pic.width = w
  pic.height = h
  const p = pic.getContext('2d')!
  const bg = p.createLinearGradient(0, 0, w, h)
  bg.addColorStop(0, '#8f9aa6')
  bg.addColorStop(1, '#5a6069')
  p.fillStyle = bg
  p.fillRect(0, 0, w, h)
  p.fillStyle = '#a5765a'
  for (let i = 0; i < 9; i++) p.fillRect(w * (0.03 + i * 0.115), h * (i % 2 ? 0.12 : 0.2), w * 0.05, h * 0.55)
  const face = { x: w / 2 - S * 0.1, y: h * 0.3, w: S * 0.2, h: S * 0.26 }
  p.fillStyle = '#2f3540'
  p.beginPath()
  p.ellipse(w / 2, h * 1.02, S * 0.42, S * 0.42, 0, Math.PI, 0)
  p.fill()
  p.fillStyle = '#c9a78e'
  p.beginPath()
  p.ellipse(w / 2, face.y + face.h * 0.5, face.w * 0.6, face.h * 0.6, 0, 0, Math.PI * 2)
  p.fill()
  p.fillStyle = '#3a2b22'
  p.beginPath()
  p.ellipse(w / 2, face.y + face.h * 0.08, face.w * 0.68, face.h * 0.38, 0, 0, Math.PI * 2)
  p.fill()
  const g = { cx: w / 2, cy: face.y + face.h * 0.45, r: S * 0.29 }
  const look = circleLook({ ringGap: 0.016, ringW: 0.014, outBlur: 0.02 } as unknown as MotionValues)
  const all = { x: 0, y: 0, w, h }
  c.save()
  paintCircleFocus(c, pic, { W: w, H: h, content: all, full: IDENTITY, inner: IDENTITY, g, look, enter: { mode: 'cut', p: 1 }, t: 1, draw: 1 })
  if (id === E19_CIRCLE_ID) {
    const font = ringFont('', 'word')
    const word: RingWordLook = { ink: '#FFFFFF', accent: E19_RING_ACCENT, family: font.family, weight: font.weight, shadow: 0.6, color: 'accent', enter: 'cut', enterSec: 0.2, leave: 'cut', leaveSec: 0.2 }
    const R1 = outerRadius(g, S, look)
    const words = ['重点', '并列', '环绕']
    const plan = ringPlan((text, size) => {
      c.font = `900 ${size}px ${word.family}`
      return c.measureText(text).width
    }, words, '', 'arc', { W: w, H: h, face, size: 1.7, gap: 1, headGap: 0.012, dx: 0, dy: 0, floor: h * 0.82, circle: { cx: g.cx, cy: g.cy, r: R1 } })
    paintRingWords(c, plan, words.map((text) => ({ text, at: 0 })), '', 1, 2, word)
    const sub = ringFont('', 'sub')
    paintRingSubtitle(c, w, h, '字幕里的**重点词**', [], 1, { ink: '#FFFFFF', accent: E19_RING_ACCENT, family: sub.family, weight: 700, keyWeight: 900, shadow: 0.6, size: 1.6, shift: -0.02, maxW: 0.9, keyScale: 1.1, punct: 'trim', enter: 'cut' })
  }
  c.restore()
  return true
}
