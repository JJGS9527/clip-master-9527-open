/**
 * 三维动效 风格17「火柴人故事」的元件：AI 场景插画讲故事时叠在插画上的天气 / 氛围特效、字卡和角标，外加挂在插画上的镜头效果。
 *
 * - 天气与氛围（动效，透明叠层，分类 story-fx）：飘雪、暴风雪、下雨、冰雹、闪电、雾、风沙、落叶、火星、烟、星空、冰霜边框、望远镜视野、危险红边；
 * - 字卡与角标（动效，分类 story-ui）：片名卡、章节卡、时间地点角标、指示条（噪音 / 体温 / 电量…）、信息卡；
 * - 视频效果 fx-eb7-storycam（挂在插画片段上）：推近 / 拉远 / 平移 / 摇镜，对准画面里的一点，可以先放大一截当特写（同一张图当近景用）。
 *
 * 所有粒子都按时间算出来（每颗按编号用哈希定好初始位置、大小、速度，位置 = f(t)），不存状态：预览随便拖、导出逐帧都一样。
 */
import type { MotionAssetDef, MotionCategory } from './motion'
import type { MotionParamDef, MotionValues } from './motionParams'
import type { Eb3EffectDef } from './fxEb3'
import { motion, type M } from './motionLib/kit'
import { B, C, R, Sel, T } from './fxWgKit'
import { fontFamilyOf, fontOptions } from './fontKit'

type Ctx = CanvasRenderingContext2D
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v)
const c01 = (v: number): number => clamp(v, 0, 1)
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
const easeOut = (t: number): number => 1 - Math.pow(1 - c01(t), 3)
const easeInOut = (t: number): number => {
  const x = c01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}
/** 第 i 颗粒子的第 k 个随机数（0..1，固定不变） */
const hash = (i: number, k: number): number => {
  const s = Math.sin(i * 127.1 + k * 311.7 + 74.7) * 43758.5453
  return s - Math.floor(s)
}
/** 0..1 循环 */
const wrap = (v: number): number => v - Math.floor(v)
const rad = (deg: number): number => (deg * Math.PI) / 180

function hexRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return [255, 255, 255]
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const rgba = (hex: string, a: number): string => {
  const [r, g, b] = hexRgb(hex)
  return `rgba(${r},${g},${b},${c01(a).toFixed(3)})`
}

export const STORY_FX_CAT: MotionCategory = 'story-fx'
export const STORY_UI_CAT: MotionCategory = 'story-ui'

// ── 通用：淡入淡出（天气是慢慢来、慢慢走的，不是一下子出现） ─────────────────

const P_IN = R('inSec', '淡入用时', 'anim', 0, 6, 0.1, 1.2, '秒')
const P_OUT = R('outSec', '淡出用时', 'anim', 0, 6, 0.1, 1.2, '秒')
/** 这一刻的强度包络 0..1：头 inSec 秒长出来、尾 outSec 秒收回去 */
function envOf(m: M): number {
  const a = m.n('inSec', 1.2)
  const b = m.n('outSec', 1.2)
  const up = a > 0 ? c01(m.t / a) : 1
  const down = b > 0 ? c01((m.D - m.t) / b) : 1
  return easeInOut(Math.min(up, down))
}
/** 画面越大粒子越多（按 1920×1080 的面积换算，竖屏少一点） */
const areaK = (m: M): number => clamp((m.w * m.h) / (1920 * 1080), 0.35, 1.6)

// ── 飘雪 ─────────────────────────────────────────────────────────────

function drawSnow(m: M): void {
  const env = envOf(m)
  if (env <= 0.002) return
  const c = m.c
  const W = m.w
  const H = m.h
  const n = Math.round(240 * m.n('amount', 1) * areaK(m))
  const base = m.n('size', 1) * H * 0.0052
  const fall = m.n('fall', 1)
  const wind = m.n('wind', 0.25)
  const sway = m.n('sway', 1)
  const depth = m.n('depth', 0.6)
  const tone = m.s('tone', '#ffffff')
  const alpha = m.n('alpha', 0.9) * env
  const t = m.t
  c.save()
  for (let i = 0; i < n; i++) {
    // 远近：z 小 = 远（小、慢、淡），z 大 = 近（大、快）；depth = 0 时全都一样大
    const z = hash(i, 1)
    const k = lerp(1, 0.35 + 1.9 * z * z, depth)
    const r = base * k
    const vy = (0.06 + 0.09 * k) * fall
    const y = wrap(hash(i, 2) + t * vy) * 1.1 - 0.05
    const sw = (sway * 0.014) / Math.sqrt(k)
    const x = wrap(hash(i, 3) + t * vy * wind * 0.7 + sw * Math.sin(t * (1.2 + hash(i, 4) * 1.4) + hash(i, 5) * 6.283))
    const a = alpha * lerp(1, 0.4 + 0.6 * z, depth)
    if (depth > 0 && z > 0.9) {
      // 镜头前的大雪片：虚的一团
      const g = c.createRadialGradient(x * W, y * H, 0, x * W, y * H, r * 2.4)
      g.addColorStop(0, rgba(tone, a * 0.7))
      g.addColorStop(1, rgba(tone, 0))
      c.fillStyle = g
      c.beginPath()
      c.arc(x * W, y * H, r * 2.4, 0, Math.PI * 2)
      c.fill()
    } else {
      c.fillStyle = rgba(tone, a)
      c.beginPath()
      c.arc(x * W, y * H, Math.max(0.6, r), 0, Math.PI * 2)
      c.fill()
    }
  }
  c.restore()
}

const SNOW_PARAMS: MotionParamDef[] = [
  R('amount', '雪量（密度）', 'look', 0.1, 3, 0.05, 1),
  R('size', '雪花大小', 'look', 0.3, 3, 0.05, 1),
  R('fall', '下落速度', 'anim', 0.1, 3, 0.05, 1),
  R('wind', '风（负 = 往左吹）', 'anim', -2, 2, 0.05, 0.25),
  R('sway', '左右飘摆', 'anim', 0, 2, 0.05, 1),
  R('depth', '远近层次（近处大雪片）', 'look', 0, 1, 0.05, 0.6),
  C('tone', '雪花颜色', '#ffffff'),
  R('alpha', '雪花不透明度', 'look', 0.1, 1, 0.05, 0.9),
  P_IN,
  P_OUT
]

// ── 暴风雪 / 风吹雪 ───────────────────────────────────────────────────

/** 阵风：0..1，慢慢起伏（两个不成倍数的正弦叠起来，不会一眼看出周期） */
const gustAt = (t: number, gust: number): number => 1 - gust + gust * (0.5 + 0.5 * Math.sin(t * 1.1) * Math.sin(t * 0.43 + 1.3))

function drawBlizzard(m: M): void {
  const env = envOf(m)
  if (env <= 0.002) return
  const c = m.c
  const W = m.w
  const H = m.h
  const t = m.t
  const gust = gustAt(t, m.n('gust', 0.5))
  const tone = m.s('tone', '#f3f7ff')
  const haze = m.n('haze', 0.35)
  const alpha = m.n('alpha', 0.85) * env
  c.save()
  if (haze > 0) {
    // 白茫茫：整片发白，阵风大的时候更白
    c.fillStyle = rgba(tone, haze * 0.55 * env * (0.55 + 0.45 * gust))
    c.fillRect(0, 0, W, H)
  }
  const n = Math.round(260 * m.n('amount', 1) * areaK(m))
  const a = rad(m.n('angle', 62))
  const dx = Math.sin(a)
  const dy = Math.cos(a)
  const fall = m.n('fall', 1)
  const streak = m.n('streak', 1)
  const size = m.n('size', 1) * H * 0.003
  c.lineCap = 'round'
  for (let i = 0; i < n; i++) {
    const z = hash(i, 1)
    const v = (0.35 + 0.55 * z) * fall * (0.7 + 0.6 * gust)
    // 位置按「沿风向走了多远」算（单位：画面高），横向换算成画面宽的比例
    const px = wrap(hash(i, 2) + (dx * v * t * H) / W) * 1.2 - 0.1
    const py = wrap(hash(i, 3) + dy * v * t) * 1.2 - 0.1
    const len = streak * H * (0.02 + 0.045 * z) * (0.6 + 0.6 * gust)
    c.strokeStyle = rgba(tone, alpha * (0.35 + 0.65 * z))
    c.lineWidth = Math.max(0.8, size * (0.6 + 1.4 * z))
    c.beginPath()
    c.moveTo(px * W, py * H)
    c.lineTo(px * W - dx * len, py * H - dy * len)
    c.stroke()
  }
  c.restore()
}

const BLIZZARD_PARAMS: MotionParamDef[] = [
  R('amount', '雪量', 'look', 0.2, 3, 0.05, 1),
  R('angle', '风向（0 = 竖着落，越大越横）', 'anim', -85, 85, 1, 62, '°'),
  R('fall', '风速', 'anim', 0.3, 3, 0.05, 1),
  R('gust', '阵风（一阵大一阵小）', 'anim', 0, 1, 0.05, 0.5),
  R('streak', '雪线长度', 'look', 0, 3, 0.05, 1),
  R('size', '雪粒粗细', 'look', 0.3, 3, 0.05, 1),
  R('haze', '白茫茫程度', 'look', 0, 1, 0.05, 0.35),
  C('tone', '雪的颜色', '#f3f7ff'),
  R('alpha', '雪线不透明度', 'look', 0.1, 1, 0.05, 0.85),
  P_IN,
  P_OUT
]
// ── 下雨 ─────────────────────────────────────────────────────────────

function drawRain(m: M): void {
  const env = envOf(m)
  if (env <= 0.002) return
  const c = m.c
  const W = m.w
  const H = m.h
  const t = m.t
  const tone = m.s('tone', '#cfe0f5')
  c.save()
  const darken = m.n('darken', 0.12)
  if (darken > 0) {
    c.fillStyle = `rgba(10,14,22,${(darken * env).toFixed(3)})`
    c.fillRect(0, 0, W, H)
  }
  const mist = m.n('mist', 0.18)
  if (mist > 0) {
    const g = c.createLinearGradient(0, H * 0.45, 0, H)
    g.addColorStop(0, rgba(tone, 0))
    g.addColorStop(1, rgba(tone, mist * 0.45 * env))
    c.fillStyle = g
    c.fillRect(0, H * 0.45, W, H * 0.55)
  }
  const n = Math.round(230 * m.n('amount', 1) * areaK(m))
  const a = rad(m.n('angle', 12))
  const dx = Math.sin(a)
  const dy = Math.cos(a)
  const fall = m.n('fall', 1)
  const len = m.n('len', 1)
  const width = m.n('width', 1) * Math.max(1.2, H / 650)
  const alpha = m.n('alpha', 0.65) * env
  c.lineCap = 'round'
  for (let i = 0; i < n; i++) {
    const z = hash(i, 1)
    const v = (1.5 + 1.6 * z) * fall
    const px = wrap(hash(i, 2) + (dx * v * t * H) / W) * 1.2 - 0.1
    const py = wrap(hash(i, 3) + dy * v * t) * 1.25 - 0.15
    const L = len * H * (0.03 + 0.06 * z)
    c.strokeStyle = rgba(tone, alpha * (0.35 + 0.65 * z))
    c.lineWidth = width * (0.5 + 0.9 * z)
    c.beginPath()
    c.moveTo(px * W, py * H)
    c.lineTo(px * W - dx * L, py * H - dy * L)
    c.stroke()
  }
  if (m.b('splash', true)) {
    // 地面水花：一圈扁扁的涟漪 + 两颗溅起的小水珠，越往下（越近）越大
    const g0 = m.n('ground', 0.94)
    const ns = Math.round(n * 0.22)
    for (let i = 0; i < ns; i++) {
      const per = 0.45 + 0.5 * hash(i, 7)
      const u = wrap(t / per + hash(i, 8))
      const gy = g0 + (1 - g0) * hash(i, 9)
      const near = 0.5 + (gy - g0) / Math.max(0.01, 1 - g0)
      const sx = hash(i, 10 + Math.floor(t / per + hash(i, 8))) * W
      const r = H * 0.006 * near * (0.3 + u * 1.4)
      c.strokeStyle = rgba(tone, alpha * (1 - u) * 0.9)
      c.lineWidth = Math.max(0.7, width * 0.7)
      c.beginPath()
      c.ellipse(sx, gy * H, r * 1.8, r * 0.45, 0, 0, Math.PI * 2)
      c.stroke()
      if (u < 0.5) {
        const hop = Math.sin(u * 2 * Math.PI) * H * 0.008 * near
        c.fillStyle = rgba(tone, alpha * (1 - u * 2))
        c.fillRect(sx - r * 1.2, gy * H - hop, width, width)
        c.fillRect(sx + r * 1.1, gy * H - hop * 0.8, width, width)
      }
    }
  }
  c.restore()
}

const RAIN_PARAMS: MotionParamDef[] = [
  R('amount', '雨量', 'look', 0.1, 3, 0.05, 1),
  R('angle', '雨丝倾斜', 'anim', -45, 45, 1, 12, '°'),
  R('fall', '下落速度', 'anim', 0.4, 3, 0.05, 1),
  R('len', '雨丝长度', 'look', 0.3, 3, 0.05, 1),
  R('width', '雨丝粗细', 'look', 0.5, 3, 0.05, 1),
  C('tone', '雨的颜色', '#cfe0f5'),
  R('alpha', '雨丝不透明度', 'look', 0.1, 1, 0.05, 0.65),
  R('darken', '天色压暗', 'look', 0, 0.6, 0.01, 0.12),
  R('mist', '地面雨雾', 'look', 0, 1, 0.05, 0.18),
  B('splash', '地面溅水花', 'look', true),
  { ...R('ground', '地面在多高（溅水花的位置）', 'look', 0.55, 1, 0.01, 0.94), when: [{ key: 'splash', is: [true] }] },
  P_IN,
  P_OUT
]

// ── 冰雹 ─────────────────────────────────────────────────────────────

function drawHail(m: M): void {
  const env = envOf(m)
  if (env <= 0.002) return
  const c = m.c
  const W = m.w
  const H = m.h
  const t = m.t
  const n = Math.round(110 * m.n('amount', 1) * areaK(m))
  const size = m.n('size', 1) * H * 0.0062
  const fall = m.n('fall', 1)
  const a = rad(m.n('angle', 8))
  const dx = Math.sin(a)
  const tone = m.s('tone', '#eef6ff')
  const shade = m.s('shade', '#93aac2')
  const alpha = m.n('alpha', 0.95) * env
  const bounce = m.b('bounce', true)
  const g0 = m.n('ground', 0.9)
  c.save()
  for (let i = 0; i < n; i++) {
    const z = hash(i, 1)
    const r = size * (0.55 + 0.9 * z)
    const v = (1.1 + 0.9 * z) * fall
    const gy = bounce ? g0 + (1 - g0) * hash(i, 9) : 1.08
    const fallT = (gy + 0.08) / v
    const hopT = bounce ? 0.42 + 0.2 * hash(i, 6) : 0
    const per = fallT + hopT
    const cyc = t / per + hash(i, 2)
    const u = wrap(cyc) * per
    const lane = Math.floor(cyc)
    const x0 = hash(i * 7 + lane, 3)
    let px: number
    let py: number
    let fade = 1
    if (u < fallT) {
      py = -0.08 + v * u
      px = x0 + (dx * v * u * H) / W
      // 下落时的拖影
      c.strokeStyle = rgba(tone, alpha * 0.25)
      c.lineWidth = r * 0.9
      c.beginPath()
      c.moveTo(px * W, py * H)
      c.lineTo(px * W - dx * r * 6, py * H - r * 6)
      c.stroke()
    } else {
      // 落地弹起：一小段抛物线，往外蹦一点，越来越淡
      const b = (u - fallT) / Math.max(0.01, hopT)
      const near = 0.6 + (gy - g0) / Math.max(0.01, 1 - g0)
      px = x0 + (dx * v * fallT * H) / W + (hash(i, 4) - 0.5) * 0.02 * b
      py = gy - (4 * b * (1 - b) * 0.028 * near * (0.6 + z))
      fade = 1 - b
    }
    const X = px * W
    const Y = py * H
    c.fillStyle = rgba(shade, alpha * fade)
    c.beginPath()
    c.arc(X, Y, r, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = rgba(tone, alpha * fade)
    c.beginPath()
    c.arc(X - r * 0.2, Y - r * 0.2, r * 0.78, 0, Math.PI * 2)
    c.fill()
  }
  c.restore()
}

const HAIL_PARAMS: MotionParamDef[] = [
  R('amount', '冰雹多少', 'look', 0.1, 3, 0.05, 1),
  R('size', '冰雹大小', 'look', 0.3, 3, 0.05, 1),
  R('fall', '下落速度', 'anim', 0.4, 3, 0.05, 1),
  R('angle', '倾斜', 'anim', -40, 40, 1, 8, '°'),
  C('tone', '冰雹亮面颜色', '#eef6ff'),
  C('shade', '冰雹暗面颜色', '#93aac2'),
  R('alpha', '不透明度', 'look', 0.1, 1, 0.05, 0.95),
  B('bounce', '落地弹起来', 'anim', true),
  { ...R('ground', '地面在多高（弹起的位置）', 'look', 0.55, 1, 0.01, 0.9), when: [{ key: 'bounce', is: [true] }] },
  P_IN,
  P_OUT
]
// ── 闪电 ─────────────────────────────────────────────────────────────

/** 第 k 道闪电在第几秒劈下（间隔前后错开一点，不是节拍器） */
const strikeAt = (k: number, first: number, every: number): number => first + k * every + (k > 0 ? (hash(k, 21) - 0.5) * every * 0.5 : 0)

/** 一段闪电（片段时长 dur 秒）里每一道劈下的时刻（片段里的秒）：工具按它放雷声 */
export function storyStrikeTimes(first: number, interval: number, dur: number): number[] {
  const every = Math.max(0.5, interval)
  const out: number[] = []
  for (let k = 0; k < 400; k++) {
    const t = strikeAt(k, first, every)
    if (t > dur) break
    if (t >= first) out.push(Math.round(t * 1000) / 1000)
  }
  return out
}

function boltPath(c: Ctx, W: number, H: number, k: number, x0: number, y1: number, seg: number, salt: number): Array<[number, number]> {
  const pts: Array<[number, number]> = []
  let x = x0
  for (let j = 0; j <= seg; j++) {
    const y = (j / seg) * y1
    pts.push([x * W, y * H])
    x += (hash(k * 31 + j, salt) - 0.5) * 0.06
  }
  c.beginPath()
  pts.forEach(([px, py], j) => (j ? c.lineTo(px, py) : c.moveTo(px, py)))
  return pts
}

function drawLightning(m: M): void {
  const env = envOf(m)
  const c = m.c
  const W = m.w
  const H = m.h
  const t = m.t
  const tone = m.s('tone', '#eef3ff')
  c.save()
  const darken = m.n('darken', 0.22)
  if (darken > 0 && env > 0.002) {
    c.fillStyle = `rgba(8,10,22,${(darken * env).toFixed(3)})`
    c.fillRect(0, 0, W, H)
  }
  const first = m.n('first', 0.6)
  const every = Math.max(0.5, m.n('interval', 6))
  if (t < first) return void c.restore()
  let k = Math.max(0, Math.floor((t - first) / every) + 1)
  while (k > 0 && strikeAt(k, first, every) > t) k--
  const age = t - strikeAt(k, first, every)
  const flicker = Math.round(m.n('flicker', 2))
  let b = 0
  for (let j = 0; j < flicker; j++) {
    const d = age - j * 0.13
    if (d >= 0) b = Math.max(b, Math.exp(-d / 0.07) * (j ? 0.75 : 1))
  }
  if (age > 1.2 || b < 0.01) return void c.restore()
  const flash = m.n('flash', 0.8)
  if (flash > 0) {
    c.fillStyle = rgba(tone, flash * b * 0.75)
    c.fillRect(0, 0, W, H)
  }
  if (m.b('bolt', true)) {
    const bx = clamp(m.n('boltX', 0.62) + (hash(k, 22) - 0.5) * 0.18, 0.05, 0.95)
    const y1 = 0.5 + 0.3 * hash(k, 23)
    const lw = m.n('width', 1) * Math.max(2, H * 0.0045)
    c.lineJoin = 'round'
    // 先一道宽的淡光，再一道亮芯
    c.strokeStyle = rgba(tone, b * 0.35)
    c.lineWidth = lw * 4
    const main = boltPath(c, W, H, k, bx, y1, 14, 24)
    c.stroke()
    c.strokeStyle = rgba(tone, b)
    c.shadowColor = rgba(tone, b)
    c.shadowBlur = H * 0.02
    c.lineWidth = lw
    c.stroke()
    const branches = Math.round(m.n('branches', 3))
    c.lineWidth = lw * 0.55
    for (let j = 0; j < branches; j++) {
      const from = main[2 + Math.floor(hash(k * 5 + j, 25) * (main.length - 5))]
      if (!from) continue
      const dir = hash(k * 5 + j, 26) < 0.5 ? -1 : 1
      c.beginPath()
      c.moveTo(from[0], from[1])
      let px = from[0]
      let py = from[1]
      for (let s = 0; s < 5; s++) {
        px += dir * W * (0.01 + 0.02 * hash(k * 9 + j * 5 + s, 27))
        py += H * (0.02 + 0.025 * hash(k * 9 + j * 5 + s, 28))
        c.lineTo(px, py)
      }
      c.stroke()
    }
  }
  c.restore()
}

const LIGHTNING_PARAMS: MotionParamDef[] = [
  R('first', '第一道闪电在第几秒', 'anim', 0, 10, 0.1, 0.6, '秒'),
  R('interval', '多久劈一次', 'anim', 0.5, 20, 0.1, 6, '秒'),
  R('flicker', '一次闪几下', 'anim', 1, 4, 1, 2),
  R('flash', '整屏闪白强度', 'look', 0, 1, 0.05, 0.8),
  B('bolt', '画出闪电', 'look', true),
  { ...R('boltX', '闪电落在哪（左右）', 'look', 0, 1, 0.01, 0.62), when: [{ key: 'bolt', is: [true] }] },
  { ...R('branches', '分叉数', 'look', 0, 6, 1, 3), when: [{ key: 'bolt', is: [true] }] },
  { ...R('width', '闪电粗细', 'look', 0.5, 3, 0.05, 1), when: [{ key: 'bolt', is: [true] }] },
  C('tone', '闪光颜色', '#eef3ff'),
  R('darken', '雷雨天压暗', 'look', 0, 0.7, 0.01, 0.22),
  P_IN,
  P_OUT
]

// ── 雾 ───────────────────────────────────────────────────────────────

function drawFog(m: M): void {
  const env = envOf(m)
  if (env <= 0.002) return
  const c = m.c
  const W = m.w
  const H = m.h
  const t = m.t
  const amount = m.n('amount', 0.5) * env
  const height = m.n('height', 0.6)
  const drift = m.n('drift', 1)
  const tone = m.s('tone', '#dde4ec')
  const layers = Math.round(m.n('layers', 3))
  const top = H * (1 - height)
  c.save()
  const g = c.createLinearGradient(0, top, 0, H)
  g.addColorStop(0, rgba(tone, 0))
  g.addColorStop(1, rgba(tone, amount * 0.62))
  c.fillStyle = g
  c.fillRect(0, top, W, H - top)
  // 一团团慢慢飘过去的雾（越前面的层飘得越快、越低、越浓）
  for (let l = 0; l < layers; l++) {
    const near = layers > 1 ? l / (layers - 1) : 0.5
    const v = drift * 0.012 * (0.5 + near)
    for (let j = 0; j < 5; j++) {
      const id = l * 11 + j
      const cx = (wrap(hash(id, 31) + t * v) * 1.6 - 0.3) * W
      const cy = top + (H - top) * (0.25 + 0.6 * lerp(hash(id, 32), 1, near * 0.5))
      const rx = W * (0.25 + 0.2 * hash(id, 33))
      const ry = (H - top) * (0.22 + 0.15 * hash(id, 34)) + H * 0.04
      const blob = c.createRadialGradient(cx, cy, 0, cx, cy, rx)
      blob.addColorStop(0, rgba(tone, amount * (0.22 + 0.2 * near)))
      blob.addColorStop(1, rgba(tone, 0))
      c.save()
      c.translate(cx, cy)
      c.scale(1, ry / rx)
      c.translate(-cx, -cy)
      c.fillStyle = blob
      c.fillRect(cx - rx, cy - rx, rx * 2, rx * 2)
      c.restore()
    }
  }
  c.restore()
}

const FOG_PARAMS: MotionParamDef[] = [
  R('amount', '雾的浓度', 'look', 0, 1, 0.01, 0.5),
  R('height', '雾有多高（1 = 满屏）', 'look', 0.15, 1, 0.01, 0.6),
  R('drift', '飘动速度', 'anim', 0, 3, 0.05, 1),
  R('layers', '雾的层数', 'look', 1, 5, 1, 3),
  C('tone', '雾的颜色', '#dde4ec'),
  P_IN,
  P_OUT
]

// ── 风沙 ─────────────────────────────────────────────────────────────

function drawSand(m: M): void {
  const env = envOf(m)
  if (env <= 0.002) return
  const c = m.c
  const W = m.w
  const H = m.h
  const t = m.t
  const gust = gustAt(t, m.n('gust', 0.5))
  const tone = m.s('tone', '#caa06a')
  const sky = m.s('tone2', '#a8703a')
  const haze = m.n('haze', 0.45) * env
  c.save()
  if (haze > 0) {
    const g = c.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, rgba(sky, haze * 0.55 * (0.6 + 0.4 * gust)))
    g.addColorStop(1, rgba(tone, haze * 0.75 * (0.6 + 0.4 * gust)))
    c.fillStyle = g
    c.fillRect(0, 0, W, H)
  }
  const a = rad(m.n('angle', 78))
  const dx = Math.sin(a)
  const dy = Math.cos(a)
  const fall = m.n('fall', 1)
  const grain = m.n('grain', 1) * Math.max(1, H / 700)
  const n = Math.round(320 * m.n('amount', 1) * areaK(m))
  for (let i = 0; i < n; i++) {
    const z = hash(i, 1)
    const v = (0.5 + 0.9 * z) * fall * (0.6 + 0.7 * gust)
    const px = wrap(hash(i, 2) + (dx * v * t * H) / W) * 1.2 - 0.1
    const py = wrap(hash(i, 3) + dy * v * t) * 1.2 - 0.1
    const len = H * 0.012 * (0.4 + z) * (0.6 + gust)
    c.strokeStyle = rgba(tone, env * (0.3 + 0.6 * z))
    c.lineWidth = grain * (0.5 + z)
    c.beginPath()
    c.moveTo(px * W, py * H)
    c.lineTo(px * W - dx * len, py * H - dy * len)
    c.stroke()
  }
  // 一大团一大团卷过去的沙尘
  for (let j = 0; j < 3; j++) {
    const cx = (wrap(hash(j, 41) + t * fall * 0.05 * Math.sign(dx || 1)) * 1.8 - 0.4) * W
    const cy = H * (0.45 + 0.4 * hash(j, 42))
    const r = W * (0.28 + 0.15 * hash(j, 43))
    const blob = c.createRadialGradient(cx, cy, 0, cx, cy, r)
    blob.addColorStop(0, rgba(tone, haze * 0.35 * gust))
    blob.addColorStop(1, rgba(tone, 0))
    c.fillStyle = blob
    c.fillRect(cx - r, cy - r, r * 2, r * 2)
  }
  c.restore()
}

const SAND_PARAMS: MotionParamDef[] = [
  R('amount', '沙粒多少', 'look', 0.2, 3, 0.05, 1),
  R('angle', '风向（越大越横）', 'anim', -89, 89, 1, 78, '°'),
  R('fall', '风速', 'anim', 0.3, 3, 0.05, 1),
  R('gust', '阵风', 'anim', 0, 1, 0.05, 0.5),
  R('grain', '沙粒粗细', 'look', 0.3, 3, 0.05, 1),
  R('haze', '昏黄程度', 'look', 0, 1, 0.05, 0.45),
  C('tone', '沙的颜色', '#caa06a'),
  { ...C('tone2', '天的颜色', '#a8703a'), when: [{ key: 'haze', not: [0] }] },
  P_IN,
  P_OUT
]
// ── 落叶 / 花瓣 ───────────────────────────────────────────────────────

function mixHex(a: string, b: string, t: number): string {
  const p = hexRgb(a)
  const q = hexRgb(b)
  return `rgb(${Math.round(lerp(p[0], q[0], t))},${Math.round(lerp(p[1], q[1], t))},${Math.round(lerp(p[2], q[2], t))})`
}

function drawLeaves(m: M): void {
  const env = envOf(m)
  if (env <= 0.002) return
  const c = m.c
  const W = m.w
  const H = m.h
  const t = m.t
  const n = Math.round(m.n('count', 26) * Math.sqrt(areaK(m)))
  const size = m.n('size', 1) * H * 0.026
  const fall = m.n('fall', 1)
  const wind = m.n('wind', 0.4)
  const spin = m.n('spin', 1)
  const tone = m.s('tone', '#d98a2b')
  const tone2 = m.s('tone2', '#b8461f')
  const shape = m.s('shape', 'leaf')
  c.save()
  c.globalAlpha *= m.n('alpha', 0.95) * env
  for (let i = 0; i < n; i++) {
    const z = hash(i, 1)
    const k = 0.55 + 0.9 * z
    const vy = (0.05 + 0.06 * k) * fall
    const y = wrap(hash(i, 2) + t * vy) * 1.2 - 0.1
    const x = wrap(hash(i, 3) + t * vy * wind + 0.03 * Math.sin(t * (0.9 + hash(i, 4)) + hash(i, 5) * 6.283))
    const ang = hash(i, 6) * 6.283 + t * spin * (0.6 + hash(i, 7))
    const flip = Math.cos(t * spin * (1.2 + hash(i, 8)) + hash(i, 9) * 6.283)
    const L = size * k
    c.save()
    c.translate(x * W, y * H)
    c.rotate(ang)
    c.scale(1, Math.max(0.15, Math.abs(flip)))
    c.fillStyle = mixHex(tone, tone2, hash(i, 10))
    c.beginPath()
    if (shape === 'petal') {
      // 花瓣：圆头尖尾
      c.moveTo(-L * 0.6, 0)
      c.bezierCurveTo(-L * 0.2, -L * 0.55, L * 0.7, -L * 0.45, L * 0.6, 0)
      c.bezierCurveTo(L * 0.7, L * 0.45, -L * 0.2, L * 0.55, -L * 0.6, 0)
      c.fill()
    } else {
      c.moveTo(-L, 0)
      c.quadraticCurveTo(0, -L * 0.55, L, 0)
      c.quadraticCurveTo(0, L * 0.55, -L, 0)
      c.fill()
      c.strokeStyle = 'rgba(60,30,10,0.45)'
      c.lineWidth = Math.max(0.6, L * 0.07)
      c.beginPath()
      c.moveTo(-L * 0.95, 0)
      c.lineTo(L * 0.85, 0)
      c.stroke()
    }
    c.restore()
  }
  c.restore()
}

const LEAVES_PARAMS: MotionParamDef[] = [
  Sel('shape', '形状', 'look', 'leaf', [
    ['leaf', '树叶'],
    ['petal', '花瓣']
  ]),
  R('count', '数量', 'look', 4, 120, 1, 26),
  R('size', '大小', 'look', 0.3, 3, 0.05, 1),
  R('fall', '下落速度', 'anim', 0.2, 3, 0.05, 1),
  R('wind', '风（负 = 往左吹）', 'anim', -2, 2, 0.05, 0.4),
  R('spin', '翻转快慢', 'anim', 0, 3, 0.05, 1),
  C('tone', '颜色一', '#d98a2b'),
  C('tone2', '颜色二', '#b8461f'),
  R('alpha', '不透明度', 'look', 0.1, 1, 0.05, 0.95),
  P_IN,
  P_OUT
]

// ── 火星 / 余烬 ───────────────────────────────────────────────────────

function drawEmbers(m: M): void {
  const env = envOf(m)
  if (env <= 0.002) return
  const c = m.c
  const W = m.w
  const H = m.h
  const t = m.t
  const n = Math.round(m.n('count', 60) * Math.sqrt(areaK(m)))
  const size = m.n('size', 1) * H * 0.0032
  const rise = m.n('rise', 1)
  const spread = m.n('spread', 1)
  const sx = m.n('cx', 0.5)
  const sy = m.n('cy', 1.02)
  const width = m.n('width', 0.35)
  const tone = m.s('tone', '#ffc56b')
  const glow = m.s('glow', '#ff5a1f')
  const glowAmt = m.n('glowAmt', 1)
  const flicker = m.n('flicker', 0.6)
  c.save()
  c.globalCompositeOperation = 'lighter'
  for (let i = 0; i < n; i++) {
    const life = (2 + 2.5 * hash(i, 1)) / rise
    const cyc = t / life + hash(i, 2)
    const u = wrap(cyc)
    const lane = Math.floor(cyc)
    const x0 = sx + (hash(i * 3 + lane, 3) - 0.5) * width
    const x = x0 + Math.sin(t * (1.5 + hash(i, 4) * 2) + hash(i, 5) * 6.283) * 0.02 * spread * u + (hash(i, 6) - 0.5) * 0.12 * spread * u
    const y = sy - u * (0.45 + 0.4 * hash(i, 7))
    const fl = 1 - flicker * (0.5 + 0.5 * Math.sin(t * (9 + hash(i, 8) * 7) + i))
    const a = env * (1 - u) * Math.min(1, u * 8) * fl
    if (a <= 0.01) continue
    const r = size * (0.6 + hash(i, 9))
    if (glowAmt > 0) {
      const g = c.createRadialGradient(x * W, y * H, 0, x * W, y * H, r * 5 * glowAmt)
      g.addColorStop(0, rgba(glow, a * 0.5))
      g.addColorStop(1, rgba(glow, 0))
      c.fillStyle = g
      c.fillRect(x * W - r * 5 * glowAmt, y * H - r * 5 * glowAmt, r * 10 * glowAmt, r * 10 * glowAmt)
    }
    c.fillStyle = rgba(tone, a)
    c.beginPath()
    c.arc(x * W, y * H, r, 0, Math.PI * 2)
    c.fill()
  }
  c.restore()
}

const EMBERS_PARAMS: MotionParamDef[] = [
  R('count', '火星数量', 'look', 5, 200, 1, 60),
  R('size', '火星大小', 'look', 0.3, 3, 0.05, 1),
  R('rise', '上升速度', 'anim', 0.2, 3, 0.05, 1),
  R('spread', '飘散程度', 'anim', 0, 2, 0.05, 1),
  R('cx', '火源位置（左右）', 'look', 0, 1, 0.01, 0.5),
  R('cy', '火源位置（上下）', 'look', 0.3, 1.1, 0.01, 1.02),
  R('width', '火源宽度', 'look', 0.02, 1, 0.01, 0.35),
  C('tone', '火星颜色', '#ffc56b'),
  R('glowAmt', '光晕大小', 'look', 0, 3, 0.05, 1),
  { ...C('glow', '光晕颜色', '#ff5a1f'), when: [{ key: 'glowAmt', not: [0] }] },
  R('flicker', '明灭闪烁', 'anim', 0, 1, 0.05, 0.6),
  P_IN,
  P_OUT
]

// ── 烟 ───────────────────────────────────────────────────────────────

function drawSmoke(m: M): void {
  const env = envOf(m)
  if (env <= 0.002) return
  const c = m.c
  const W = m.w
  const H = m.h
  const t = m.t
  const n = Math.round(m.n('count', 14))
  const sx = m.n('cx', 0.5)
  const sy = m.n('cy', 0.85)
  const size = m.n('size', 1) * H * 0.06
  const rise = m.n('rise', 1)
  const wind = m.n('wind', 0.3)
  const density = m.n('density', 0.45) * env
  const tone = m.s('tone', '#7d838c')
  c.save()
  for (let i = 0; i < n; i++) {
    const life = (4 + 3 * hash(i, 1)) / rise
    const u = wrap(t / life + i / n)
    const x = sx + wind * u * 0.18 + Math.sin(t * 0.7 + i) * 0.012 * u
    const y = sy - u * 0.5
    const r = size * (0.35 + 1.9 * u) * (0.8 + 0.4 * hash(i, 2))
    const a = density * Math.sin(Math.PI * u) * 0.75
    if (a <= 0.005) continue
    const g = c.createRadialGradient(x * W, y * H, 0, x * W, y * H, r)
    g.addColorStop(0, rgba(tone, a))
    g.addColorStop(1, rgba(tone, 0))
    c.fillStyle = g
    c.fillRect(x * W - r, y * H - r, r * 2, r * 2)
  }
  c.restore()
}

const SMOKE_PARAMS: MotionParamDef[] = [
  R('cx', '烟从哪冒（左右）', 'look', 0, 1, 0.01, 0.5),
  R('cy', '烟从哪冒（上下）', 'look', 0.2, 1.1, 0.01, 0.85),
  R('count', '烟团数', 'look', 3, 40, 1, 14),
  R('size', '烟团大小', 'look', 0.3, 3, 0.05, 1),
  R('rise', '上升速度', 'anim', 0.1, 3, 0.05, 1),
  R('wind', '往哪边飘（负 = 左）', 'anim', -2, 2, 0.05, 0.3),
  R('density', '烟的浓度', 'look', 0, 1, 0.01, 0.6),
  C('tone', '烟的颜色', '#7d838c'),
  P_IN,
  P_OUT
]
// ── 星空闪烁 ─────────────────────────────────────────────────────────

function drawStars(m: M): void {
  const env = envOf(m)
  if (env <= 0.002) return
  const c = m.c
  const W = m.w
  const H = m.h
  const t = m.t
  const n = Math.round(m.n('count', 140) * Math.sqrt(areaK(m)))
  const size = m.n('size', 1) * Math.max(0.8, H * 0.0016)
  const tw = m.n('twinkle', 1)
  const region = m.n('region', 0.5)
  const tone = m.s('tone', '#ffffff')
  c.save()
  for (let i = 0; i < n; i++) {
    const z = hash(i, 1)
    const x = hash(i, 2) * W
    const y = Math.pow(hash(i, 3), 1.4) * region * H
    const blink = 0.5 + 0.5 * Math.sin(t * tw * (1.5 + 3 * hash(i, 4)) + hash(i, 5) * 6.283)
    const a = env * (0.3 + 0.7 * z) * (1 - Math.min(1, tw) * 0.65 * blink) * (1 - (y / Math.max(1, region * H)) * 0.5)
    const r = size * (0.5 + 1.3 * z * z)
    c.fillStyle = rgba(tone, a)
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fill()
    if (z > 0.96) {
      // 最亮的几颗带十字光芒
      c.strokeStyle = rgba(tone, a * 0.6)
      c.lineWidth = Math.max(0.6, r * 0.35)
      c.beginPath()
      c.moveTo(x - r * 4, y)
      c.lineTo(x + r * 4, y)
      c.moveTo(x, y - r * 4)
      c.lineTo(x, y + r * 4)
      c.stroke()
    }
  }
  if (m.b('shooting', false)) {
    const every = Math.max(1, m.n('every', 8))
    const k = Math.floor(t / every)
    const age = t - k * every - hash(k, 51) * every * 0.4
    if (age >= 0 && age < 0.8) {
      const u = age / 0.8
      const x0 = (0.15 + 0.6 * hash(k, 52)) * W
      const y0 = (0.05 + 0.25 * hash(k, 53)) * region * H * 2
      const len = W * 0.18
      const hx = x0 + u * len
      const hy = y0 + u * len * 0.35
      const g = c.createLinearGradient(hx - len * 0.5, hy - len * 0.175, hx, hy)
      g.addColorStop(0, rgba(tone, 0))
      g.addColorStop(1, rgba(tone, env * Math.sin(Math.PI * u)))
      c.strokeStyle = g
      c.lineWidth = size * 1.6
      c.beginPath()
      c.moveTo(hx - len * 0.5, hy - len * 0.175)
      c.lineTo(hx, hy)
      c.stroke()
    }
  }
  c.restore()
}

const STARS_PARAMS: MotionParamDef[] = [
  R('count', '星星数量', 'look', 10, 400, 1, 140),
  R('size', '星星大小', 'look', 0.3, 3, 0.05, 1),
  R('twinkle', '闪烁快慢', 'anim', 0, 3, 0.05, 1),
  R('region', '星空占画面多高', 'look', 0.1, 1, 0.01, 0.5),
  C('tone', '星星颜色', '#ffffff'),
  B('shooting', '偶尔划过流星', 'anim', false),
  { ...R('every', '流星间隔', 'anim', 1, 30, 0.5, 8, '秒'), when: [{ key: 'shooting', is: [true] }] },
  P_IN,
  P_OUT
]

// ── 冰霜边框（冷到发抖的时候） ──────────────────────────────────────────

function drawFrost(m: M): void {
  const env = envOf(m)
  if (env <= 0.002) return
  const c = m.c
  const W = m.w
  const H = m.h
  const t = m.t
  const tone = m.s('tone', '#e6f4ff')
  const grow = m.b('creep', true) ? easeOut(t / Math.max(1.5, m.n('inSec', 1.2) * 2.5)) : 1
  const amount = m.n('amount', 0.22) * grow
  const alpha = m.n('alpha', 0.9) * env
  const S = Math.min(W, H)
  c.save()
  // 四边往里一圈白霜（四角最厚）
  const edge = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number): void => {
    const g = c.createLinearGradient(x0, y0, x1, y1)
    g.addColorStop(0, rgba(tone, alpha * 0.85))
    g.addColorStop(1, rgba(tone, 0))
    c.fillStyle = g
    c.fillRect(rx, ry, rw, rh)
  }
  const d = S * amount
  edge(0, 0, 0, d, 0, 0, W, d)
  edge(0, H, 0, H - d, 0, H - d, W, d)
  edge(0, 0, d, 0, 0, 0, d, H)
  edge(W, 0, W - d, 0, W - d, 0, d, H)
  for (const [cx, cy] of [
    [0, 0],
    [W, 0],
    [0, H],
    [W, H]
  ]) {
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, d * 2.2)
    g.addColorStop(0, rgba(tone, alpha * 0.7))
    g.addColorStop(1, rgba(tone, 0))
    c.fillStyle = g
    c.fillRect(cx - d * 2.2, cy - d * 2.2, d * 4.4, d * 4.4)
  }
  if (m.b('crystals', true)) {
    // 冰纹：从边上往里长的细枝（每条主枝上两侧斜出小枝）
    const lines = Math.round(m.n('lines', 30))
    c.strokeStyle = rgba('#ffffff', alpha * 0.75)
    c.lineCap = 'round'
    for (let i = 0; i < lines; i++) {
      const side = Math.floor(hash(i, 61) * 4)
      const p = hash(i, 62)
      const [x0, y0, nx, ny] = side === 0 ? [p * W, 0, 0, 1] : side === 1 ? [p * W, H, 0, -1] : side === 2 ? [0, p * H, 1, 0] : [W, p * H, -1, 0]
      const tilt = (hash(i, 63) - 0.5) * 0.9
      const ux = nx + (ny !== 0 ? tilt : 0)
      const uy = ny + (nx !== 0 ? tilt : 0)
      const L = d * (0.7 + 1.1 * hash(i, 64))
      c.lineWidth = Math.max(0.7, S * 0.0016)
      c.beginPath()
      c.moveTo(x0, y0)
      c.lineTo(x0 + ux * L, y0 + uy * L)
      for (let b = 1; b <= 4; b++) {
        const bx = x0 + ux * L * (b / 5)
        const by = y0 + uy * L * (b / 5)
        const bl = L * 0.28 * (1 - b / 6)
        c.moveTo(bx, by)
        c.lineTo(bx + (ux * 0.6 - uy * 0.8) * bl, by + (uy * 0.6 + ux * 0.8) * bl)
        c.moveTo(bx, by)
        c.lineTo(bx + (ux * 0.6 + uy * 0.8) * bl, by + (uy * 0.6 - ux * 0.8) * bl)
      }
      c.stroke()
    }
  }
  c.restore()
}

const FROST_PARAMS: MotionParamDef[] = [
  R('amount', '冰霜往里多深', 'look', 0.05, 0.6, 0.01, 0.22),
  C('tone', '霜的颜色', '#e6f4ff'),
  R('alpha', '不透明度', 'look', 0.1, 1, 0.05, 0.9),
  B('crystals', '冰纹', 'look', true),
  { ...R('lines', '冰纹条数', 'look', 5, 80, 1, 30), when: [{ key: 'crystals', is: [true] }] },
  B('creep', '慢慢冻上来', 'anim', true),
  P_IN,
  P_OUT
]

// ── 望远镜 / 瞄准镜视野 ───────────────────────────────────────────────

function drawScope(m: M): void {
  const env = envOf(m)
  if (env <= 0.002) return
  const c = m.c
  const W = m.w
  const H = m.h
  const t = m.t
  const shape = m.s('shape', 'binocular')
  const sway = m.n('sway', 0.25)
  const cx = (m.n('cx', 0.5) + sway * 0.012 * Math.sin(t * 0.9) + sway * 0.006 * Math.sin(t * 2.3)) * W
  const cy = (m.n('cy', 0.5) + sway * 0.012 * Math.cos(t * 0.7 + 1)) * H
  const open = m.n('inSec', 1.2) > 0 ? easeOut(m.t / m.n('inSec', 1.2)) : 1
  const R0 = Math.min(W, H) * 0.5 * m.n('size', 0.62) * lerp(0.15, 1, open)
  const circles: Array<[number, number, number]> =
    shape === 'binocular'
      ? [
        [cx - R0 * 0.78, cy, R0],
        [cx + R0 * 0.78, cy, R0]
      ]
      : [[cx, cy, R0 * 1.05]]
  const tone = m.s('tone', '#000000')
  const soft = m.n('soft', 0.05)
  c.save()
  c.globalAlpha *= env
  // 外面一圈涂满（evenodd：整个画面减去镜筒里的圆）
  c.beginPath()
  c.rect(0, 0, W, H)
  for (const [x, y, r] of circles) {
    c.moveTo(x + r, y)
    c.arc(x, y, r, 0, Math.PI * 2, true)
  }
  c.fillStyle = tone
  c.fill('evenodd')
  // 镜筒边缘的暗角（只画在这个圆里、别的圆外面，免得两个圆重叠的地方被压暗）
  if (soft > 0) {
    circles.forEach(([x, y, r], i) => {
      c.save()
      c.beginPath()
      c.rect(0, 0, W, H)
      circles.forEach(([ox, oy, or], j) => {
        if (j === i) return
        c.moveTo(ox + or, oy)
        c.arc(ox, oy, or, 0, Math.PI * 2, true)
      })
      c.clip('evenodd')
      const g = c.createRadialGradient(x, y, r * Math.max(0, 1 - soft * 3), x, y, r)
      g.addColorStop(0, rgba(tone, 0))
      g.addColorStop(1, rgba(tone, 0.92))
      c.fillStyle = g
      c.beginPath()
      c.arc(x, y, r, 0, Math.PI * 2)
      c.fill()
      c.restore()
    })
  }
  if (shape === 'scope' && m.b('cross', true)) {
    const r = circles[0][2]
    c.strokeStyle = rgba(m.s('crossTone', '#111111'), 0.85)
    c.lineWidth = Math.max(1, H * 0.0018)
    c.beginPath()
    c.moveTo(cx - r, cy)
    c.lineTo(cx - r * 0.08, cy)
    c.moveTo(cx + r * 0.08, cy)
    c.lineTo(cx + r, cy)
    c.moveTo(cx, cy - r)
    c.lineTo(cx, cy - r * 0.08)
    c.moveTo(cx, cy + r * 0.08)
    c.lineTo(cx, cy + r)
    c.stroke()
  }
  c.restore()
}

const SCOPE_PARAMS: MotionParamDef[] = [
  Sel('shape', '形状', 'look', 'binocular', [
    ['binocular', '双筒望远镜'],
    ['spy', '单筒望远镜'],
    ['scope', '瞄准镜（带十字线）']
  ]),
  R('size', '视野大小', 'look', 0.3, 1.2, 0.01, 0.82),
  R('cx', '视野中心（左右）', 'look', 0.2, 0.8, 0.01, 0.5),
  R('cy', '视野中心（上下）', 'look', 0.2, 0.8, 0.01, 0.5),
  R('soft', '镜筒边缘暗角', 'look', 0, 0.25, 0.01, 0.05),
  R('sway', '手抖晃动', 'anim', 0, 1, 0.05, 0.25),
  C('tone', '镜筒外的颜色', '#000000'),
  { ...B('cross', '十字线', 'look', true), when: [{ key: 'shape', is: ['scope'] }] },
  { ...C('crossTone', '十字线颜色', '#111111'), when: [{ key: 'shape', is: ['scope'] }, { key: 'cross', is: [true] }] },
  { ...R('inSec', '镜筒打开用时', 'anim', 0, 6, 0.1, 1.2, '秒') },
  P_OUT
]

// ── 危险红边（心跳） ───────────────────────────────────────────────────

function drawDanger(m: M): void {
  const env = envOf(m)
  if (env <= 0.002) return
  const c = m.c
  const W = m.w
  const H = m.h
  const t = m.t
  const bpm = m.n('bpm', 96)
  const ph = wrap((t * bpm) / 60)
  // 心跳：「咚—咚」两下，第二下轻一点
  const beat = Math.max(Math.exp(-Math.pow((ph - 0.05) / 0.06, 2)), 0.65 * Math.exp(-Math.pow((ph - 0.25) / 0.06, 2)))
  const pulse = m.n('pulse', 0.6)
  const a = m.n('amount', 0.55) * env * (1 - pulse + pulse * beat)
  const width = m.n('size', 0.3)
  const tone = m.s('tone', '#c4161c')
  // 椭圆的一圈（横屏竖屏都贴着四边），中间留出来
  const r = (W / 2) * Math.SQRT2
  const g = c.createRadialGradient(W / 2, H / 2, r * (1 - width), W / 2, H / 2, r)
  g.addColorStop(0, rgba(tone, 0))
  g.addColorStop(1, rgba(tone, a))
  c.save()
  c.translate(W / 2, H / 2)
  c.scale(1, H / W)
  c.translate(-W / 2, -H / 2)
  c.fillStyle = g
  c.fillRect(0, (H - W) / 2 - W, W, W * 3)
  c.restore()
}

const DANGER_PARAMS: MotionParamDef[] = [
  R('amount', '红边浓度', 'look', 0, 1, 0.01, 0.55),
  R('size', '红边宽度', 'look', 0.1, 0.7, 0.01, 0.4),
  C('tone', '颜色', '#c4161c'),
  R('bpm', '心跳快慢', 'anim', 40, 180, 1, 96, '次/分'),
  R('pulse', '跟着心跳一跳一跳', 'anim', 0, 1, 0.05, 0.6),
  P_IN,
  P_OUT
]

const fx = (id: string, name: string, note: string, params: MotionParamDef[], draw: (m: M) => void, sec = 10): MotionAssetDef =>
  motion({ id, name, cat: STORY_FX_CAT, sec, note, params, build: 0.01, exit: 0.01, exitMode: 'self', draw })

/** 天气与氛围（叠在插画上面的透明层） */
export const STORY_FX_MOTIONS: MotionAssetDef[] = [
  fx('eb7s-snow', '飘雪', '一层层远近不同的雪花慢慢飘下来，风向、飘摆、近处的虚雪片都能调', SNOW_PARAMS, drawSnow),
  fx('eb7s-blizzard', '暴风雪', '横着刮的雪线 + 白茫茫，阵风一阵大一阵小（风吹雪、白毛风）', BLIZZARD_PARAMS, drawBlizzard),
  fx('eb7s-rain', '下雨', '斜斜的雨丝，地面溅起水花、贴地的雨雾，天色压暗一点', RAIN_PARAMS, drawRain),
  fx('eb7s-hail', '冰雹', '一颗颗冰雹砸下来，落地弹起再消失', HAIL_PARAMS, drawHail),
  fx('eb7s-lightning', '闪电', '隔几秒一道闪电：整屏闪白、闪电劈下带分叉，雷雨天整体压暗（和下雨叠着用）', LIGHTNING_PARAMS, drawLightning),
  fx('eb7s-fog', '雾', '贴地的雾一团团飘过去，雾的高度和浓度能调（满屏就是大雾）', FOG_PARAMS, drawFog),
  fx('eb7s-sand', '风沙', '黄沙横着刮、天色昏黄，一团团沙尘卷过去', SAND_PARAMS, drawSand),
  fx('eb7s-leaves', '落叶 / 花瓣', '树叶或花瓣边翻边飘落', LEAVES_PARAMS, drawLeaves),
  fx('eb7s-embers', '火星', '火堆、火灾上方飘起的火星，带光晕、一明一灭', EMBERS_PARAMS, drawEmbers),
  fx('eb7s-smoke', '烟', '从一点冒出来、越飘越大越淡的烟', SMOKE_PARAMS, drawSmoke),
  fx('eb7s-stars', '星空闪烁', '夜空里的星星一闪一闪，可以偶尔划过流星', STARS_PARAMS, drawStars),
  fx('eb7s-frost', '冰霜边框', '画面四边冻上一圈白霜和冰纹（冷到极点的时候）', FROST_PARAMS, drawFrost),
  fx('eb7s-scope', '望远镜视野', '双筒 / 单筒望远镜、瞄准镜里看出去：镜筒外全黑，手微微抖', SCOPE_PARAMS, drawScope),
  fx('eb7s-danger', '危险红边', '画面四周一圈红，跟着心跳一跳一跳（紧张、受伤、危险逼近）', DANGER_PARAMS, drawDanger)
]
// ── 字卡共用 ─────────────────────────────────────────────────────────

const FONT_OPTS: Array<[string, string]> = fontOptions().map((o) => [o.value, o.label])
const fontOf = (key: string, px: number, weight = 700): string => `${weight} ${Math.max(1, Math.round(px))}px ${fontFamilyOf(key)}`
/** 字距（Chromium 的 letterSpacing；不支持时就不加） */
function spacing(c: Ctx, px: number): void {
  try {
    ; (c as unknown as { letterSpacing: string }).letterSpacing = `${px.toFixed(1)}px`
  } catch {
    // 老内核没有 letterSpacing
  }
}
/** 入场：rise 往上浮现 / fade 淡入 / type 逐字打出来 —— 返回 [透明度, 往下偏多少(0..1), 显示到第几个字(0..1)] */
function revealOf(anim: string, k: number): [number, number, number] {
  if (anim === 'type') return [Math.min(1, k * 4), 0, k]
  if (anim === 'fade') return [k, 0, 1]
  return [k, 1 - easeOut(k), 1]
}
const cut = (s: string, k: number): string => {
  const ch = Array.from(s)
  return ch.slice(0, Math.ceil(ch.length * c01(k))).join('')
}
/** 整屏底：底色 + 暗角 + 一点颗粒（像印出来的） */
function paintCardBg(m: M, bg: string, vignette: number, grain: number): void {
  const c = m.c
  const W = m.w
  const H = m.h
  c.fillStyle = bg
  c.fillRect(0, 0, W, H)
  if (vignette > 0) {
    const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.hypot(W, H) / 2)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(1, `rgba(0,0,0,${(vignette * 0.6).toFixed(3)})`)
    c.fillStyle = g
    c.fillRect(0, 0, W, H)
  }
  if (grain > 0) {
    // 颗粒按 0.08 秒换一帧（胶片那样跳，不是每一帧都换，看着不晃眼）
    const f = Math.floor(m.t / 0.08)
    const n = Math.round(900 * grain * areaK(m))
    const s = Math.max(1, Math.min(W, H) / 540)
    for (let i = 0; i < n; i++) {
      const v = hash(i + f * 977, 71)
      c.fillStyle = v > 0.5 ? `rgba(255,255,255,${(0.05 * grain).toFixed(3)})` : `rgba(0,0,0,${(0.07 * grain).toFixed(3)})`
      c.fillRect(hash(i + f * 977, 72) * W, hash(i + f * 977, 73) * H, s, s)
    }
  }
}
/** 出场：整张卡在最后 outSec 秒淡掉 */
const outOf = (m: M): number => {
  const o = m.n('outSec', 0.5)
  return o > 0 ? c01((m.D - m.t) / o) : 1
}

// ── 片名卡 / 章节卡 ───────────────────────────────────────────────────

function drawTitleCard(m: M, layout: 'title' | 'chapter'): void {
  const c = m.c
  const W = m.w
  const H = m.h
  const S = Math.min(W, H)
  const fade = outOf(m)
  if (fade <= 0.002) return
  c.save()
  c.globalAlpha *= fade
  paintCardBg(m, m.s('bg', '#16171a'), m.n('vignette', 0.4), m.n('grain', 0.25))
  const ink = m.s('ink', '#f1ede4')
  const accent = m.s('accent', '#d9a93f')
  const anim = m.s('anim', 'rise')
  const inSec = Math.max(0.05, m.n('inSec', 0.9))
  const title = m.s(layout === 'title' ? 'title' : 'text', layout === 'title' ? '那条老路' : '第 238 天')
  const sub = m.s('sub', layout === 'title' ? '火柴人求生 · 雪山 · 第 4 集' : '夜')
  const kicker = layout === 'title' ? m.s('kicker', '') : ''
  const big = S * (layout === 'title' ? 0.16 : 0.14) * m.n('titleSize', 1)
  const cx = W / 2
  const cy = layout === 'title' ? H * 0.42 : H * 0.46
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  // 片名
  const [a1, d1, k1] = revealOf(anim, c01(m.t / inSec))
  c.font = fontOf(m.s('font', 'anton'), big, 700)
  spacing(c, big * 0.02)
  let tw = c.measureText(title).width
  const maxW = W * 0.86
  let size = big
  if (tw > maxW) {
    size = (big * maxW) / tw
    c.font = fontOf(m.s('font', 'anton'), size, 700)
    tw = maxW
  }
  c.save()
  c.fillStyle = ink
  c.globalAlpha *= a1
  c.fillText(cut(title, k1), cx, cy + d1 * size * 0.35)
  if (kicker) {
    c.font = fontOf('sans', S * 0.024, 700)
    spacing(c, S * 0.024 * m.n('subSpacing', 0.28))
    c.fillStyle = accent
    c.fillText(kicker, cx, cy - size * 0.85)
  }
  c.restore()
  // 短横线 + 副标题（比片名晚一点出来）
  const k2 = c01((m.t - inSec * 0.55) / inSec)
  const lineY = cy + size * 0.72
  if (m.b('line', true) && k2 > 0) {
    const lw = S * 0.05 * easeOut(k2)
    c.strokeStyle = accent
    c.lineWidth = Math.max(1.5, S * 0.003)
    c.beginPath()
    c.moveTo(cx - lw / 2, lineY)
    c.lineTo(cx + lw / 2, lineY)
    c.stroke()
  }
  if (sub && k2 > 0) {
    const ss = S * (layout === 'title' ? 0.028 : 0.03) * m.n('subSize', 1)
    c.font = fontOf('sans', ss, layout === 'title' ? 600 : 700)
    spacing(c, ss * m.n('subSpacing', 0.28))
    c.fillStyle = layout === 'title' ? rgba(ink, 0.62) : ink
    c.globalAlpha *= easeOut(k2)
    c.fillText(sub, cx, lineY + ss * 2.1)
  }
  c.restore()
}

const cardLookParams = (layout: 'title' | 'chapter'): MotionParamDef[] => [
  ...(layout === 'title'
    ? [T('title', '片名', '那条老路'), T('sub', '副标题（系列 · 第几集，空 = 不要）', '火柴人求生 · 雪山 · 第 4 集'), T('kicker', '片名上面的小字（空 = 不要）', '')]
    : [T('text', '大字（第几天 / 章节名）', '第 238 天'), T('sub', '下面的小字（时间、地点，空 = 不要）', '夜')]),
  Sel('font', '大字字体', 'look', 'anton', FONT_OPTS),
  R('titleSize', '大字字号', 'look', 0.4, 2, 0.05, 1),
  { ...R('subSize', '小字字号', 'look', 0.5, 2, 0.05, 1), when: [{ key: 'sub', not: [''] }] },
  { ...R('subSpacing', '小字字距', 'look', 0, 0.8, 0.02, 0.28), whenAny: [{ key: 'sub', not: [''] }, ...(layout === 'title' ? [{ key: 'kicker', not: [''] }] : [])] },
  C('bg', '底色', '#16171a'),
  C('ink', '字的颜色', '#f1ede4'),
  B('line', '中间的短横线', 'look', true),
  { ...C('accent', '短横线 / 小字强调色', '#d9a93f'), whenAny: [{ key: 'line', is: [true] }, ...(layout === 'title' ? [{ key: 'kicker', not: [''] }] : [])] },
  R('vignette', '暗角', 'look', 0, 1, 0.05, 0.4),
  R('grain', '颗粒', 'look', 0, 1, 0.05, 0.25),
  Sel('anim', '入场', 'anim', 'rise', [
    ['rise', '往上浮现'],
    ['fade', '淡入'],
    ['type', '逐字打出']
  ]),
  R('inSec', '入场用时', 'anim', 0.05, 3, 0.05, 0.9, '秒'),
  R('outSec', '出场淡出', 'anim', 0, 2, 0.05, 0.5, '秒')
]
// ── 时间地点角标 ─────────────────────────────────────────────────────

const CORNERS: Array<[string, string]> = [
  ['tl', '左上'],
  ['tr', '右上'],
  ['bl', '左下'],
  ['br', '右下'],
  ['tc', '上方正中']
]
/** 角标的锚点：返回 [x, y, 对齐] */
function cornerOf(pos: string, W: number, H: number, mx: number, my: number): [number, number, CanvasTextAlign] {
  if (pos === 'tr') return [W - mx, my, 'right']
  if (pos === 'bl') return [mx, H - my, 'left']
  if (pos === 'br') return [W - mx, H - my, 'right']
  if (pos === 'tc') return [W / 2, my, 'center']
  return [mx, my, 'left']
}

function drawStamp(m: M): void {
  const c = m.c
  const W = m.w
  const H = m.h
  const S = Math.min(W, H)
  const text = m.s('text', '第 238 天 · 黄昏 · 41 号路牌')
  if (!text) return
  const inSec = Math.max(0.05, m.n('inSec', 0.8))
  const k = c01(m.t / inSec)
  const fade = outOf(m)
  const [a, d, show] = revealOf(m.s('anim', 'type'), k)
  if (a * fade <= 0.002) return
  const fs = S * 0.026 * m.n('size', 1)
  const [x, y, align] = cornerOf(m.s('pos', 'tl'), W, H, W * m.n('margin', 0.03), H * m.n('margin', 0.03) * (W / H) * 0.62 + fs * 0.6)
  c.save()
  c.globalAlpha *= m.n('alpha', 0.9) * a * fade
  c.font = fontOf(m.s('font', 'sans'), fs, 700)
  spacing(c, fs * m.n('spacing', 0.22))
  c.textAlign = align
  c.textBaseline = 'middle'
  if (m.b('shadow', true)) {
    c.shadowColor = 'rgba(0,0,0,0.55)'
    c.shadowBlur = fs * 0.5
    c.shadowOffsetY = fs * 0.06
  }
  c.fillStyle = m.s('ink', '#ffffff')
  c.fillText(cut(text, show), x, y + d * fs * 0.4)
  c.restore()
}

const STAMP_PARAMS: MotionParamDef[] = [
  T('text', '角标文字（第几天 · 什么时候 · 在哪）', '第 238 天 · 黄昏 · 41 号路牌'),
  Sel('pos', '位置', 'look', 'tl', CORNERS),
  R('margin', '离边多远', 'look', 0.01, 0.12, 0.005, 0.03),
  R('size', '字号', 'look', 0.5, 2.5, 0.05, 1),
  R('spacing', '字距', 'look', 0, 0.6, 0.02, 0.22),
  Sel('font', '字体', 'look', 'sans', FONT_OPTS),
  C('ink', '字的颜色', '#ffffff'),
  R('alpha', '不透明度', 'look', 0.1, 1, 0.05, 0.9),
  B('shadow', '字的阴影', 'look', true),
  Sel('anim', '入场', 'anim', 'type', [
    ['type', '逐字打出'],
    ['fade', '淡入'],
    ['rise', '往上浮现']
  ]),
  R('inSec', '入场用时', 'anim', 0.05, 3, 0.05, 0.8, '秒'),
  R('outSec', '出场淡出', 'anim', 0, 2, 0.05, 0.5, '秒')
]

// ── 指示条（噪音 / 体温 / 电量 / 危险程度…） ───────────────────────────

function drawMeter(m: M): void {
  const c = m.c
  const W = m.w
  const H = m.h
  const S = Math.min(W, H)
  const inSec = Math.max(0.05, m.n('inSec', 0.8))
  const fade = outOf(m) * easeOut(m.t / Math.min(0.35, inSec))
  if (fade <= 0.002) return
  const segs = Math.round(m.n('segs', 12))
  const from = m.n('from', 0)
  const to = m.n('level', 40)
  const level = lerp(from, to, easeOut(m.t / inSec)) / 100
  const scale = m.n('size', 1)
  const pw = S * 0.42 * scale
  const ph = S * (m.s('note', '') ? 0.12 : 0.086) * scale
  const [ax, ay, align] = cornerOf(m.s('pos', 'tr'), W, H, W * 0.03, H * 0.045)
  const x = align === 'right' ? ax - pw : align === 'center' ? ax - pw / 2 : ax
  const y = m.s('pos', 'tr').startsWith('b') ? ay - ph : ay
  const lo = m.s('low', '#e8e2d0')
  const mid = m.s('mid', '#e0b33c')
  const hi = m.s('high', '#d64534')
  c.save()
  c.globalAlpha *= fade
  c.fillStyle = rgba(m.s('panel', '#141518'), m.n('panelAlpha', 0.82))
  const r = ph * 0.14
  c.beginPath()
  c.moveTo(x + r, y)
  c.arcTo(x + pw, y, x + pw, y + ph, r)
  c.arcTo(x + pw, y + ph, x, y + ph, r)
  c.arcTo(x, y + ph, x, y, r)
  c.arcTo(x, y, x + pw, y, r)
  c.fill()
  const pad = ph * 0.16
  const fs = S * 0.02 * scale
  c.font = fontOf('sans', fs, 800)
  spacing(c, fs * 0.2)
  c.textBaseline = 'middle'
  c.textAlign = 'left'
  c.fillStyle = rgba(lo, 0.8)
  c.fillText(m.s('label', '噪音'), x + pad, y + pad + fs * 0.5)
  // 一格一格：低的那头是浅色，往上变黄、变红；满格时最后几格一闪一闪
  const gap = pw * 0.008
  const sw = (pw - pad * 2 - gap * (segs - 1)) / segs
  const sh = ph * 0.26
  const sy = y + pad + fs * 1.25
  const lit = level * segs
  // 闪烁：指到的那一格一直一闪一闪（看得出「现在在这」），快满（≥ 80%）时红格全闪
  const blink = m.b('alarm', true) ? 0.55 + 0.45 * Math.sin(m.t * 12) : 1
  const head = Math.max(0, Math.ceil(lit) - 1)
  for (let i = 0; i < segs; i++) {
    const p = (i + 0.5) / segs
    const col = p < 0.5 ? lo : p < 0.78 ? mid : hi
    const on = c01(lit - i)
    c.fillStyle = rgba(col, 0.16)
    c.fillRect(x + pad + i * (sw + gap), sy, sw, sh)
    if (on > 0) {
      c.fillStyle = rgba(col, on * (i === head || (level >= 0.8 && p >= 0.78) ? blink : 1))
      c.fillRect(x + pad + i * (sw + gap), sy, sw * Math.min(1, on), sh)
    }
  }
  const note = m.s('note', '')
  if (note) {
    c.font = fontOf('sans', fs * 0.95, 800)
    c.fillStyle = level >= 0.78 ? hi : level >= 0.5 ? mid : lo
    c.fillText(note, x + pad, sy + sh + fs * 0.95)
  }
  c.restore()
}

const METER_PARAMS: MotionParamDef[] = [
  T('label', '指示条名字', '噪音'),
  R('level', '指到多少', 'look', 0, 100, 1, 40, '%'),
  R('from', '从多少涨上来', 'anim', 0, 100, 1, 0, '%'),
  T('note', '下面一行小字（空 = 不要）', ''),
  R('segs', '格数', 'look', 5, 20, 1, 12),
  Sel('pos', '位置', 'look', 'tr', CORNERS),
  R('size', '大小', 'look', 0.5, 2.5, 0.05, 1),
  C('low', '低的颜色', '#e8e2d0'),
  C('mid', '中间的颜色', '#e0b33c'),
  C('high', '高的颜色', '#d64534'),
  C('panel', '底板颜色', '#141518'),
  R('panelAlpha', '底板不透明度', 'look', 0, 1, 0.05, 0.82),
  B('alarm', '指到的那格闪烁（快满时红格全闪）', 'anim', true),
  R('inSec', '涨上来用时', 'anim', 0.05, 4, 0.05, 0.8, '秒'),
  R('outSec', '出场淡出', 'anim', 0, 2, 0.05, 0.5, '秒')
]
// ── 信息卡（整屏：把一个知识点 / 规则 / 几个数字讲清楚） ────────────────

function drawInfoCard(m: M): void {
  const c = m.c
  const W = m.w
  const H = m.h
  const S = Math.min(W, H)
  const fade = outOf(m)
  if (fade <= 0.002) return
  const paper = m.s('theme', 'dark') === 'paper'
  const bg = paper ? m.s('bgPaper', '#efe9dc') : m.s('bgDark', '#17181b')
  const ink = paper ? '#1d1c1a' : '#f1ede4'
  const value = paper ? m.s('valuePaper', '#b8392b') : m.s('valueDark', '#e2ae3e')
  const inSec = Math.max(0.05, m.n('inSec', 0.6))
  const stagger = m.n('stagger', 0.35)
  c.save()
  const A0 = c.globalAlpha
  c.globalAlpha *= fade
  paintCardBg(m, bg, m.n('vignette', 0.35), m.n('grain', 0.2))
  const center = m.s('align', 'left') === 'center'
  const left = center ? W / 2 : W * m.n('left', 0.2)
  const colW = W * (center ? 0.7 : 0.62)
  let y = H * m.n('top', 0.2)
  c.textBaseline = 'alphabetic'
  c.textAlign = center ? 'center' : 'left'
  const kicker = m.s('kicker', '第 239 天 · 黄昏')
  const k0 = easeOut(m.t / inSec)
  if (kicker) {
    const fs = S * 0.02
    c.font = fontOf('sans', fs, 800)
    spacing(c, fs * 0.25)
    c.fillStyle = value
    c.globalAlpha = A0 * fade * k0
    c.fillText(kicker, left, y)
    y += fs * 1.9
  }
  const title = m.s('title', '雪洞')
  const ts = S * 0.07 * m.n('titleSize', 1)
  c.font = fontOf(m.s('font', 'anton'), ts, 700)
  spacing(c, ts * 0.01)
  c.fillStyle = ink
  c.globalAlpha = A0 * fade * k0
  c.fillText(title, left, y + ts * 0.8 + (1 - k0) * ts * 0.2)
  y += ts * 1.35
  // 标题下一条细线
  c.strokeStyle = paper ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.14)'
  c.lineWidth = Math.max(1, S * 0.0016)
  c.beginPath()
  c.moveTo(center ? left - colW / 2 : left, y)
  c.lineTo((center ? left - colW / 2 : left) + colW * easeOut(m.t / (inSec * 1.5)), y)
  c.stroke()
  y += S * 0.05
  // 一行一条：左边小字（是什么），右边大一点的强调色（多少 / 怎么样）
  const rows = m
    .s('rows', '外面|零下 23℃\n洞里|接近冰点 · 没风\n顶上的洞|你的空气')
    .split(/\n|；/)
    .map((r) => r.split(/[|｜]/).map((s) => s.trim()))
    .filter((r) => r[0] || r[1])
    .slice(0, 6)
  const ls = S * 0.026 * m.n('rowSize', 1)
  const vs = S * 0.04 * m.n('rowSize', 1)
  const rowH = Math.max(ls, vs) * 2.4
  rows.forEach(([label, val], i) => {
    const k = easeOut((m.t - inSec * 0.6 - i * stagger) / inSec)
    if (k <= 0) return
    c.globalAlpha = A0 * fade * k
    const ry = y + i * rowH + (1 - k) * rowH * 0.25
    if (center) {
      c.textAlign = 'center'
      c.font = fontOf('sans', ls, 700)
      spacing(c, ls * 0.2)
      c.fillStyle = rgba(ink, 0.58)
      c.fillText(label ?? '', left, ry)
      c.font = fontOf(m.s('valueFont', 'sans'), vs, 800)
      spacing(c, 0)
      c.fillStyle = value
      c.fillText(val ?? '', left, ry + vs * 1.15)
      return
    }
    c.textAlign = 'left'
    c.font = fontOf('sans', ls, 700)
    spacing(c, ls * 0.2)
    c.fillStyle = rgba(ink, 0.58)
    c.fillText(label ?? '', left, ry)
    c.textAlign = 'right'
    c.font = fontOf(m.s('valueFont', 'sans'), vs, 800)
    spacing(c, 0)
    c.fillStyle = value
    c.fillText(val ?? '', left + colW, ry)
  })
  const note = m.s('note', '')
  if (note) {
    const k = easeOut((m.t - inSec * 0.6 - rows.length * stagger) / inSec)
    c.globalAlpha = A0 * fade * k
    c.textAlign = center ? 'center' : 'left'
    c.font = fontOf('sans', S * 0.018, 700)
    spacing(c, S * 0.018 * 0.2)
    c.fillStyle = rgba(ink, 0.5)
    c.fillText(note, left, y + rows.length * rowH + S * 0.02)
  }
  c.restore()
}

const CARD_PARAMS: MotionParamDef[] = [
  Sel('theme', '底色风格', 'look', 'dark', [
    ['dark', '深色'],
    ['paper', '米色纸面']
  ]),
  T('kicker', '顶上小字（第几天 · 什么时候，空 = 不要）', '第 239 天 · 黄昏'),
  T('title', '标题', '雪洞'),
  T('rows', '一行一条「名字|数值」（换行分开，最多 6 行）', '外面|零下 23℃\n洞里|接近冰点 · 没风\n顶上的洞|你的空气'),
  T('note', '最下面一行小字（空 = 不要）', ''),
  Sel('align', '排版', 'look', 'left', [
    ['left', '左边一列（名字左、数值右）'],
    ['center', '居中（名字在上、数值在下）']
  ]),
  { ...R('left', '左边距', 'look', 0.05, 0.4, 0.01, 0.2), when: [{ key: 'align', is: ['left'] }] },
  R('top', '从多高开始', 'look', 0.05, 0.45, 0.01, 0.2),
  Sel('font', '标题字体', 'look', 'anton', FONT_OPTS),
  R('titleSize', '标题字号', 'look', 0.4, 2, 0.05, 1),
  Sel('valueFont', '数值字体', 'look', 'sans', FONT_OPTS),
  R('rowSize', '每行字号', 'look', 0.5, 2, 0.05, 1),
  { ...C('bgDark', '深色底', '#17181b'), when: [{ key: 'theme', is: ['dark'] }] },
  { ...C('valueDark', '数值颜色', '#e2ae3e'), when: [{ key: 'theme', is: ['dark'] }] },
  { ...C('bgPaper', '纸面底', '#efe9dc'), when: [{ key: 'theme', is: ['paper'] }] },
  { ...C('valuePaper', '数值颜色', '#b8392b'), when: [{ key: 'theme', is: ['paper'] }] },
  R('vignette', '暗角', 'look', 0, 1, 0.05, 0.35),
  R('grain', '颗粒', 'look', 0, 1, 0.05, 0.2),
  R('stagger', '一行一行出来的间隔', 'anim', 0, 1.5, 0.05, 0.35, '秒'),
  R('inSec', '入场用时', 'anim', 0.05, 3, 0.05, 0.6, '秒'),
  R('outSec', '出场淡出', 'anim', 0, 2, 0.05, 0.5, '秒')
]

const ui = (id: string, name: string, note: string, params: MotionParamDef[], draw: (m: M) => void, sec: number): MotionAssetDef =>
  motion({ id, name, cat: STORY_UI_CAT, sec, note, params, build: 0.6, exit: 0.01, exitMode: 'self', draw })

/** 字卡与角标 */
export const STORY_UI_MOTIONS: MotionAssetDef[] = [
  ui('eb7s-title', '片名卡', '整屏深色底：窄粗大字片名、金色短横线、下面一行系列 · 第几集（钩子之后亮出来）', cardLookParams('title'), (m) => drawTitleCard(m, 'title'), 4),
  ui('eb7s-chapter', '章节卡', '整屏：「第 238 天」大字 + 短横线 + 「夜」（换天、换地方的时候）', cardLookParams('chapter'), (m) => drawTitleCard(m, 'chapter'), 3),
  ui('eb7s-stamp', '时间地点角标', '画面一角一行小字：第几天 · 什么时候 · 在哪，逐字打出来', STAMP_PARAMS, drawStamp, 8),
  ui('eb7s-meter', '指示条', '一角的小面板：一格一格的指示条（噪音、体温、电量、危险程度…），快满时红格闪', METER_PARAMS, drawMeter, 5),
  ui('eb7s-card', '信息卡', '整屏：小字 + 标题 + 几行「名字 — 数值」，把一个知识点 / 规则讲清楚', CARD_PARAMS, drawInfoCard, 6)
]
// ── 镜头效果 fx-eb7-storycam（挂在插画片段上） ──────────────────────────

export const STORYCAM_ID = 'fx-eb7-storycam'

const CAM_PARAMS: MotionParamDef[] = [
  Sel('move', '镜头怎么动', 'anim', 'in', [
    ['in', '慢慢推近'],
    ['out', '慢慢拉远'],
    ['left', '往左摇'],
    ['right', '往右摇'],
    ['up', '往上摇'],
    ['down', '往下摇'],
    ['still', '不动']
  ]),
  { ...R('amount', '动多少', 'anim', 0, 0.5, 0.01, 0.08), when: [{ key: 'move', not: ['still'] }] },
  R('zoom', '先放大一截（当特写用）', 'look', 1, 2.5, 0.01, 1),
  { ...R('fx', '对准哪（左右）', 'look', 0, 1, 0.01, 0.5), whenAny: [{ key: 'move', is: ['in', 'out'] }, { key: 'zoom', not: [1] }] },
  { ...R('fy', '对准哪（上下）', 'look', 0, 1, 0.01, 0.5), whenAny: [{ key: 'move', is: ['in', 'out'] }, { key: 'zoom', not: [1] }] },
  {
    ...Sel('ease', '快慢', 'anim', 'linear', [
      ['linear', '匀速（纪录片那样一直在动）'],
      ['smooth', '缓起缓停'],
      ['out', '先快后慢']
    ]),
    when: [{ key: 'move', not: ['still'] }]
  },
  R('shake', '手持轻晃', 'anim', 0, 1, 0.01, 0)
]

export const STORY_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: STORYCAM_ID,
    name: '三维动效·故事镜头（插画慢慢推近 / 拉远 / 摇镜，对准画里一点，先放大一截就是特写）',
    category: 'eb3',
    durationFrames: 150,
    params: CAM_PARAMS
  }
]

type CamItem = { id: string; time?: number; duration?: number }
type CamFrame = { box: { x: number; y: number; w: number; h: number }; width: number; height: number }
const numOf = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : d)

/** effects.ts 的 foldTransform 调：这一帧插画这一层挪多少（画布宽高的比例）、放多大（绕绘制框中心） */
export function storyCamTransform(item: CamItem, values: MotionValues, frame: CamFrame | undefined): { x: number; y: number; scale: number } | null {
  if (item.id !== STORYCAM_ID) return null
  const move = typeof values.move === 'string' ? values.move : 'in'
  const amount = clamp(numOf(values.amount, 0.08), 0, 0.5)
  const zoom = clamp(numOf(values.zoom, 1), 1, 2.5)
  const fx = clamp(numOf(values.fx, 0.5), 0, 1)
  const fy = clamp(numOf(values.fy, 0.5), 0, 1)
  const ease = typeof values.ease === 'string' ? values.ease : 'linear'
  const shake = clamp(numOf(values.shake, 0), 0, 1)
  const t = Math.max(0, item.time ?? 0)
  const p = c01(t / Math.max(0.05, item.duration ?? 5))
  const e = ease === 'smooth' ? easeInOut(p) : ease === 'out' ? easeOut(p) : p
  let s = zoom
  if (move === 'in') s = zoom * (1 + amount * e)
  else if (move === 'out') s = zoom * (1 + amount * (1 - e))
  else if (move !== 'still') s = zoom * (1 + amount)
  // 放大时对准的那一点不动（绕框中心缩放后再挪回来）
  let ox = (fx - 0.5) * (1 - s)
  let oy = (fy - 0.5) * (1 - s)
  // 摇镜：画面往反方向滑（「往左摇」= 看的地方往左走 = 画往右挪），走满留出来的余量
  const room = (s - 1) / 2
  if (move === 'left') ox = room * (2 * e - 1)
  else if (move === 'right') ox = -room * (2 * e - 1)
  else if (move === 'up') oy = room * (2 * e - 1)
  else if (move === 'down') oy = -room * (2 * e - 1)
  if (shake > 0) {
    s *= 1 + shake * 0.02
    ox += shake * 0.006 * (Math.sin(t * 1.3) + 0.5 * Math.sin(t * 3.1 + 1))
    oy += shake * 0.005 * (Math.cos(t * 1.1 + 2) + 0.5 * Math.sin(t * 2.7))
  }
  // 不露出插画外面（余量按最后的放大算）
  const lim = (s - 1) / 2
  ox = clamp(ox, -lim, lim)
  oy = clamp(oy, -lim, lim)
  const bw = frame && frame.width > 0 ? frame.box.w / frame.width : 1
  const bh = frame && frame.height > 0 ? frame.box.h / frame.height : 1
  return { x: ox * bw, y: oy * bh, scale: s }
}

/** 效果面板缩略图：一张小插画（山、月亮、火柴人）+ 推近的取景框 */
export function paintStoryThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (id !== STORYCAM_ID) return false
  const W = width
  const H = height
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#2c4a7a')
  g.addColorStop(0.6, '#e9a07a')
  g.addColorStop(1, '#dfe8f2')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#8aa3bf'
  ctx.beginPath()
  ctx.moveTo(0, H * 0.75)
  ctx.lineTo(W * 0.3, H * 0.38)
  ctx.lineTo(W * 0.55, H * 0.7)
  ctx.lineTo(W * 0.78, H * 0.42)
  ctx.lineTo(W, H * 0.72)
  ctx.lineTo(W, H)
  ctx.lineTo(0, H)
  ctx.fill()
  ctx.fillStyle = '#f4f8fc'
  ctx.fillRect(0, H * 0.82, W, H * 0.18)
  // 火柴人
  const hx = W * 0.5
  const hy = H * 0.66
  const r = H * 0.06
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = '#111'
  ctx.lineWidth = Math.max(1, H * 0.012)
  ctx.beginPath()
  ctx.arc(hx, hy, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(hx, hy + r)
  ctx.lineTo(hx, hy + r * 2.6)
  ctx.moveTo(hx, hy + r * 2.6)
  ctx.lineTo(hx - r * 0.7, hy + r * 3.6)
  ctx.moveTo(hx, hy + r * 2.6)
  ctx.lineTo(hx + r * 0.7, hy + r * 3.6)
  ctx.stroke()
  // 推近的取景框
  ctx.strokeStyle = '#ffd34d'
  ctx.lineWidth = Math.max(1, H * 0.014)
  ctx.setLineDash([H * 0.05, H * 0.03])
  ctx.strokeRect(W * 0.3, H * 0.42, W * 0.4, H * 0.46)
  ctx.setLineDash([])
  return true
}
