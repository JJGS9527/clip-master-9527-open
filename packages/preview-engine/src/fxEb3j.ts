/**
 * 视频效果「多层版式」第十批：第十三种剪辑风格「机械罗盘」（fx-eb3-clock）。
 *
 * 照一张工业设计毕业展海报提炼：一只斜躺着的立体机械罗盘 / 钟表 —— 一圈圈金属环（齿轮外圈、带刻度和数字的表圈、
 * 内盘、八角罗盘星、两只咬合的小齿轮）、一根红色菱形指针，外面一圈很大的细刻度环；红色粗体标题和日期压在纸上。
 * 没有 3D 库：每一圈、每个齿、每根刻度都是在罗盘那个平面上取点、按透视投到画面上画出来的；字和图按那一点的局部仿射贴进平面。
 *
 * 一个循环（节拍 beats 驱动，「秒 动作 [文字]」用 | 分隔）：
 * - fire：主画面飞回罗盘后面（如果在前面）→ 四个角长出「三角遮罩」（两条直边 + 一条往角里凹的圆弧），
 *         主画面被拆进四个角：两个角是两只眼睛、一个角是嘴、一个角是头顶；红色指针甩到指向左下角，
 *         在指针外端弹射出一张和指针同一平面的圆角卡片（鲜橙色描边），卡片里是素材（图片 / 视频 / MG）或带底的字
 * - main：卡片收回指针尖，四个角缩回去，完整的主画面（比窗口小、带圆角、没有描边）逆时针从罗盘后面绕到前面盖住罗盘
 * - over：主画面在前面的时候，再叠一张素材 / 字卡在主画面上（放大弹进来）
 * 然后下一个 fire：主画面继续逆时针绕到罗盘后面，指针再发射……反复。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { contentRect, drawHostCrop, solveHostCrop } from './hostFraming'
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import { infoCardAspect, isInfoCard } from './fxEb3Cards'
import { easeBack, easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, C, I, R, T, clamp, clamp01, faceRect, frameOf, pictOf, sec, setFont, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

const TAU = Math.PI * 2
const ORANGE = '#ff7a00'
const RED = '#e8251f'

export const EB3J_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-clock',
    name: '机械罗盘（整片：立体机械钟表，指针转到左下角弹射素材卡、四角拆开主画面，主画面逆时针从钟后飞到前面，再飞回去）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('beats', '节拍（「秒 动作 [文字]」用 | 分隔；动作 fire 指针发射素材 / main 主画面飞到前面 / over 主画面上再叠一张；fire / over 后面写字 = 这一张是带底的字卡；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡）', '0 fire|2.4 main|4 over|5.2 fire'),
      R('size', '罗盘大小（半径，占短边）', 'transform', 0.2, 0.6, 0.005, 0.34),
      R('tilt', '罗盘躺下去多少（度；越大越平、弹出来的卡片也越扁）', 'look', 20, 75, 1, 48),
      R('roll', '罗盘在画面里歪多少（度）', 'look', -40, 40, 1, -16),
      R('mainW', '主画面宽（占画面）', 'transform', 0.5, 0.96, 0.01, 0.84),
      R('mainH', '主画面高（占画面）', 'transform', 0.4, 0.92, 0.01, 0.7),
      B('corners', '发射时四角拆开主画面（眼睛 / 嘴 / 头顶）', 'look', true),
      C('stroke', '弹射卡片描边色', ORANGE),
      C('needle', '指针颜色', RED),
      T('title', '上面的红色大标题（空 = 不要）', ''),
      T('sub', '标题下面一行小字', ''),
      T('dateL', '左下角红字（| 分行，最后一行最大）', ''),
      T('dateR', '右下角红字（| 分行，最后一行最大）', ''),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（素材位：fire / over 按素材起点认）`)),
      sec(R('flySec', '主画面飞进 / 飞出用时', 'anim', 0.4, 2, 0.01, 0.9))
    ]
  }
]

export const EB3J_IDS: ReadonlySet<string> = new Set(EB3J_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }
type Pt = { x: number; y: number }

// ── 节拍 ────────────────────────────────────────────────────────────

type Beat = { t: number; kind: 'fire' | 'main' | 'over'; text: string; media: number }

function parseBeats(raw: string, rawAt: string, dur: number): Beat[] {
  const out: Beat[] = []
  for (const part of raw.split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+(fire|main|over)\s*(.*)$/i)
    if (!m) continue
    out.push({ t: parseFloat(m[1]), kind: m[2].toLowerCase() as Beat['kind'], text: m[3].trim(), media: -1 })
  }
  out.sort((a, b) => a.t - b.t)
  if (!out.length) out.push({ t: 0, kind: 'fire', text: '', media: -1 })
  // 素材归哪一拍：素材起点（引擎填的 __materialAt）落在这一拍里（拍前 0.3 秒到下一拍）的那一张；没有起点就按出现顺序
  const at = rawAt.split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const used = new Set<number>()
  let seq = 0
  out.forEach((b, i) => {
    if (b.kind === 'main' || b.text) return
    const end = i + 1 < out.length ? out[i + 1].t : dur
    const k = at.findIndex((x, j) => Number.isFinite(x) && !used.has(j) && x >= b.t - 0.3 && x < end - 0.05)
    if (k >= 0) {
      used.add(k)
      b.media = k
    } else if (!at.some((x) => Number.isFinite(x))) b.media = seq++
  })
  return out
}

/** 这一刻在第几拍、主画面在不在前面（over 跟着前一个 main 算「在前面」） */
function stateAt(beats: Beat[], t: number): { i: number; front: boolean } {
  let i = 0
  for (let j = 1; j < beats.length; j += 1) if (t >= beats[j].t) i = j
  let front = false
  for (let j = 0; j <= i; j += 1) {
    if (beats[j].kind === 'main') front = true
    else if (beats[j].kind === 'fire') front = false
  }
  return { i, front }
}

// ── 透视：罗盘平面 (u, v, h) → 画面 ───────────────────────────────────

type Cam = { cx: number; cy: number; cosT: number; sinT: number; f: number; cosR: number; sinR: number }

function camOf(cx: number, cy: number, R0: number, tiltDeg: number, rollDeg: number): Cam {
  const tl = (tiltDeg * Math.PI) / 180
  const rl = (rollDeg * Math.PI) / 180
  return { cx, cy, cosT: Math.cos(tl), sinT: Math.sin(tl), f: R0 * 3.2, cosR: Math.cos(rl), sinR: Math.sin(rl) }
}

/** 平面上 (u, v)（像素，原点在罗盘中心，v 往下 = 往近处）抬高 h（往镜头那边）后投到画面 */
function proj(c: Cam, u: number, v: number, h = 0): Pt {
  // 平面绕 X 轴躺下：v 方向一半往下、一半往远；法线朝镜头
  const X = u
  const Y = v * c.cosT - h * c.sinT
  const Z = -v * c.sinT - h * c.cosT
  const k = c.f / Math.max(c.f * 0.2, c.f + Z)
  const sx = X * k
  const sy = Y * k
  return { x: c.cx + sx * c.cosR - sy * c.sinR, y: c.cy + sx * c.sinR + sy * c.cosR }
}

/** 平面上一圈（半径 r、抬高 h）投到画面的路径 */
function ringPath(ctx: Ctx, c: Cam, r: number, h: number, n = 96, begin = true): void {
  if (begin) ctx.beginPath()
  for (let i = 0; i <= n; i += 1) {
    const a = (i / n) * TAU
    const p = proj(c, Math.cos(a) * r, Math.sin(a) * r, h)
    if (i === 0) ctx.moveTo(p.x, p.y)
    else ctx.lineTo(p.x, p.y)
  }
  ctx.closePath()
}

/** 平面上 (u, v, h) 这一点的局部仿射（沿平面里 ang 方向的单位向量和它的垂直方向），设成 ctx 的变换：之后按平面像素画 */
function planeAt(ctx: Ctx, c: Cam, u: number, v: number, h: number, ang: number): void {
  const o = proj(c, u, v, h)
  const ca = Math.cos(ang)
  const sa = Math.sin(ang)
  const e = 1
  const px = proj(c, u + ca * e, v + sa * e, h)
  const py = proj(c, u - sa * e, v + ca * e, h)
  ctx.setTransform(px.x - o.x, px.y - o.y, py.x - o.x, py.y - o.y, o.x, o.y)
}

/** 金属渐变（画面空间里斜着的一条）：亮 → 暗 → 亮，像车过的金属面 */
function metal(ctx: Ctx, c: Cam, r: number, tone: number): CanvasGradient {
  const a = proj(c, -r, -r)
  const b = proj(c, r, r)
  const g = ctx.createLinearGradient(a.x, a.y, b.x, b.y)
  const L = (x: number): string => {
    const v = Math.round(clamp(x * tone, 0, 255))
    return `rgb(${v},${v + 2},${v + 5})`
  }
  g.addColorStop(0, L(245))
  g.addColorStop(0.3, L(170))
  g.addColorStop(0.5, L(235))
  g.addColorStop(0.72, L(140))
  g.addColorStop(1, L(225))
  return g
}

/** 齿轮外缘（n 个齿，齿高 dh）的路径 */
function gearPath(ctx: Ctx, c: Cam, cu: number, cv: number, r: number, dh: number, n: number, rot: number, h: number): void {
  ctx.beginPath()
  const steps = n * 4
  for (let i = 0; i <= steps; i += 1) {
    const a = rot + (i / steps) * TAU
    const q = i % 4
    const rr = q === 1 || q === 2 ? r + dh : r
    const p = proj(c, cu + Math.cos(a) * rr, cv + Math.sin(a) * rr, h)
    if (i === 0) ctx.moveTo(p.x, p.y)
    else ctx.lineTo(p.x, p.y)
  }
  ctx.closePath()
}

/** 整只罗盘（指针另画），t = 秒（齿轮在转） */
function drawClock(ctx: Ctx, c: Cam, R0: number, S: number, t: number): void {
  ctx.save()
  // 外面那圈很大的细刻度环（海报里铺出画面的那圈）
  ctx.strokeStyle = 'rgba(150,154,160,0.55)'
  ctx.lineWidth = Math.max(1, S * 0.002)
  ringPath(ctx, c, R0 * 1.42, 0, 160)
  ctx.stroke()
  ringPath(ctx, c, R0 * 1.5, 0, 160)
  ctx.stroke()
  ctx.beginPath()
  for (let i = 0; i < 120; i += 1) {
    const a = (i / 120) * TAU
    const r1 = R0 * 1.42
    const r2 = R0 * (i % 5 === 0 ? 1.5 : 1.46)
    const p1 = proj(c, Math.cos(a) * r1, Math.sin(a) * r1)
    const p2 = proj(c, Math.cos(a) * r2, Math.sin(a) * r2)
    ctx.moveTo(p1.x, p1.y)
    ctx.lineTo(p2.x, p2.y)
  }
  ctx.stroke()
  // 外环上的方位字 N E S W（贴在平面上）
  const cards: Array<[string, number]> = [
    ['N', -Math.PI / 2],
    ['E', 0],
    ['S', Math.PI / 2],
    ['W', Math.PI]
  ]
  for (const [ch, a] of cards) {
    ctx.save()
    planeAt(ctx, c, Math.cos(a) * R0 * 1.28, Math.sin(a) * R0 * 1.28, 0, a + Math.PI / 2)
    setFont(ctx, R0 * 0.2, { family: 'serif', weight: 700 })
    ctx.fillStyle = '#8b9097'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(ch, 0, 0)
    ctx.restore()
  }
  // 底盘的厚度：下面一圈深色（抬高 -0.1R）+ 齿轮外圈
  ctx.fillStyle = '#5d6168'
  gearPath(ctx, c, 0, 0, R0 * 1.0, R0 * 0.07, 72, t * 0.05, -R0 * 0.1)
  ctx.fill()
  ctx.fillStyle = metal(ctx, c, R0, 0.92)
  gearPath(ctx, c, 0, 0, R0 * 1.0, R0 * 0.07, 72, t * 0.05, 0)
  ctx.fill()
  ctx.strokeStyle = 'rgba(70,72,78,0.6)'
  ctx.lineWidth = Math.max(1, S * 0.0015)
  ctx.stroke()
  // 表圈（抬高 0.05R）：深色侧壁 + 金属面 + 刻度 + 数字
  ctx.fillStyle = '#6c7078'
  ringPath(ctx, c, R0 * 0.94, 0)
  ctx.fill()
  ctx.fillStyle = metal(ctx, c, R0, 1)
  ringPath(ctx, c, R0 * 0.94, R0 * 0.05)
  ctx.fill()
  ctx.strokeStyle = 'rgba(40,42,48,0.75)'
  ctx.lineWidth = Math.max(1, S * 0.0016)
  ctx.beginPath()
  for (let i = 0; i < 72; i += 1) {
    const a = (i / 72) * TAU
    const r1 = R0 * 0.94
    const r2 = R0 * (i % 4 === 0 ? 0.84 : 0.88)
    const p1 = proj(c, Math.cos(a) * r1, Math.sin(a) * r1, R0 * 0.05)
    const p2 = proj(c, Math.cos(a) * r2, Math.sin(a) * r2, R0 * 0.05)
    ctx.moveTo(p1.x, p1.y)
    ctx.lineTo(p2.x, p2.y)
  }
  ctx.stroke()
  for (let i = 1; i <= 18; i += 1) {
    const a = (i / 18) * TAU - Math.PI / 2
    ctx.save()
    planeAt(ctx, c, Math.cos(a) * R0 * 0.78, Math.sin(a) * R0 * 0.78, R0 * 0.05, a + Math.PI / 2)
    setFont(ctx, R0 * 0.075, { family: 'sans', weight: 700 })
    ctx.fillStyle = '#3a3d44'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(i * 20), 0, 0)
    ctx.restore()
  }
  // 内盘（凹下去一点：抬高 0.02R）+ 一圈细线
  ctx.fillStyle = '#e3e5e8'
  ringPath(ctx, c, R0 * 0.7, R0 * 0.02)
  ctx.fill()
  const g = ctx.createRadialGradient(c.cx, c.cy, 0, c.cx, c.cy, R0 * 0.8)
  g.addColorStop(0, 'rgba(255,255,255,0.8)')
  g.addColorStop(1, 'rgba(150,155,160,0.35)')
  ctx.fillStyle = g
  ringPath(ctx, c, R0 * 0.7, R0 * 0.02)
  ctx.fill()
  // 两只咬合的小齿轮（反着转）
  const gears: Array<[number, number, number, number, number]> = [
    [R0 * 0.3, R0 * 0.28, R0 * 0.17, 18, 1],
    [R0 * 0.3 + R0 * 0.17 + R0 * 0.1, R0 * 0.28 - R0 * 0.02, R0 * 0.1, 11, -1.64]
  ]
  for (const [gu, gv, gr, n, sp] of gears) {
    ctx.fillStyle = '#b9bdc3'
    gearPath(ctx, c, gu, gv, gr, gr * 0.16, n, t * 0.6 * sp, R0 * 0.025)
    ctx.fill()
    ctx.strokeStyle = 'rgba(60,62,68,0.7)'
    ctx.stroke()
    ctx.fillStyle = '#7d828a'
    ringPath(ctx, c, gr * 0.3, R0 * 0.03, 24, true)
    // 中心挪到齿轮心
    ctx.beginPath()
    for (let i = 0; i <= 24; i += 1) {
      const a = (i / 24) * TAU
      const p = proj(c, gu + Math.cos(a) * gr * 0.3, gv + Math.sin(a) * gr * 0.3, R0 * 0.03)
      if (i === 0) ctx.moveTo(p.x, p.y)
      else ctx.lineTo(p.x, p.y)
    }
    ctx.closePath()
    ctx.fill()
  }
  // 八角罗盘星（一半亮一半暗，像立体的棱）
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * TAU - Math.PI / 2
    const len = R0 * (i % 2 === 0 ? 0.62 : 0.36)
    const wid = R0 * 0.07
    const tip = proj(c, Math.cos(a) * len, Math.sin(a) * len, R0 * 0.04)
    const l = proj(c, Math.cos(a - Math.PI / 2) * wid, Math.sin(a - Math.PI / 2) * wid, R0 * 0.04)
    const r = proj(c, Math.cos(a + Math.PI / 2) * wid, Math.sin(a + Math.PI / 2) * wid, R0 * 0.04)
    const o = proj(c, 0, 0, R0 * 0.06)
    ctx.fillStyle = i % 2 === 0 ? '#2d3036' : '#8f949b'
    ctx.beginPath()
    ctx.moveTo(o.x, o.y)
    ctx.lineTo(l.x, l.y)
    ctx.lineTo(tip.x, tip.y)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = i % 2 === 0 ? '#6b7078' : '#c9ccd1'
    ctx.beginPath()
    ctx.moveTo(o.x, o.y)
    ctx.lineTo(r.x, r.y)
    ctx.lineTo(tip.x, tip.y)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

/** 红色菱形指针（ang = 平面里的角度，tip 那头长 0.92R），抬高 0.12R，下面一层影子 */
function drawNeedle(ctx: Ctx, c: Cam, R0: number, ang: number, color: string): void {
  const h = R0 * 0.12
  const shape = (hh: number, du: number, dv: number): Pt[] => {
    const ca = Math.cos(ang)
    const sa = Math.sin(ang)
    const pt = (along: number, side: number): Pt => proj(c, du + ca * along - sa * side, dv + sa * along + ca * side, hh)
    return [pt(R0 * 0.92, 0), pt(0, R0 * 0.075), pt(-R0 * 0.36, 0), pt(0, -R0 * 0.075)]
  }
  ctx.save()
  // 影子：落在内盘上，往下偏一点
  const sh = shape(R0 * 0.02, R0 * 0.03, R0 * 0.05)
  ctx.fillStyle = 'rgba(30,20,20,0.22)'
  ctx.beginPath()
  sh.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
  ctx.closePath()
  ctx.fill()
  const [tip, l, tail, r] = shape(h, 0, 0)
  const o = proj(c, 0, 0, h * 1.15)
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(tip.x, tip.y)
  ctx.lineTo(l.x, l.y)
  ctx.lineTo(o.x, o.y)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = 'rgba(120,10,10,0.9)'
  ctx.beginPath()
  ctx.moveTo(tip.x, tip.y)
  ctx.lineTo(r.x, r.y)
  ctx.lineTo(o.x, o.y)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#d7d9dc'
  ctx.beginPath()
  ctx.moveTo(tail.x, tail.y)
  ctx.lineTo(l.x, l.y)
  ctx.lineTo(o.x, o.y)
  ctx.lineTo(r.x, r.y)
  ctx.closePath()
  ctx.fill()
  // 中心帽
  ctx.fillStyle = metal(ctx, c, R0 * 0.1, 1)
  ringPath(ctx, c, R0 * 0.06, h * 1.2, 32)
  ctx.fill()
  ctx.strokeStyle = 'rgba(40,40,46,0.7)'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.restore()
}

/** 平面里哪个角度的指针在画面上指向左下角（在 0..2π 里取样找最接近的） */
function lowerLeftAngle(c: Cam, R0: number): number {
  const o = proj(c, 0, 0)
  let best = 0
  let score = -2
  for (let i = 0; i < 360; i += 1) {
    const a = (i / 360) * TAU
    const p = proj(c, Math.cos(a) * R0, Math.sin(a) * R0)
    const dx = p.x - o.x
    const dy = p.y - o.y
    const d = Math.hypot(dx, dy) || 1
    const s = (-dx + dy) / (d * Math.SQRT2)
    if (s > score) {
      score = s
      best = a
    }
  }
  return best
}

/** 指针这一刻的角度：平时慢慢转；fire 时甩到左下角（弹一下）停住，等下一个 main 再接着转 */
function needleAt(beats: Beat[], t: number, target: number, delayOf: (i: number) => number): number {
  const w = 0.55
  let a = 0
  let at = 0
  for (let i = 0; i < beats.length; i += 1) {
    const b = beats[i]
    if (b.t > t) break
    if (b.kind === 'fire') {
      const s0 = b.t + delayOf(i)
      const end = i + 1 < beats.length ? beats[i + 1].t : Infinity
      const startA = a + w * (Math.min(t, s0) - at)
      // 往前转到最近的那个目标（至少再转半圈，甩出去才有劲）
      let tg = target
      while (tg < startA + Math.PI * 0.6) tg += TAU
      if (t < s0) return startA
      const k = (t - s0) / 0.55
      const ang = startA + (tg - startA) * clamp(easeBack(clamp01(k), 1.4), 0, 1.06)
      if (t < end) return ang
      a = tg
      at = end
      // 下一拍不是 fire 的话从 tg 接着转
    } else {
      a = a + w * (b.t - at)
      at = b.t
    }
  }
  return a + w * (t - at)
}

// ── 四个角：主画面拆成眼睛 / 眼睛 / 头顶 / 嘴 ─────────────────────────

/**
 * 一个角的三角遮罩：角点 + 横边上量出 legX 的点 A + 竖边上量出 legY 的点 B；底边 AB 是一段往角里凹的圆弧
 * （弧的中点从 AB 中点往角那边拱进去 bow × |AB|），所以是个「底边被挖掉一块弧」的三角形。
 */
function cornerGeom(W: number, H: number, corner: number, legX: number, legY: number): { sx: number; sy: number; a: Pt; b: Pt; c: Pt; r: number } {
  const sx = corner % 2 === 0 ? 0 : W
  const sy = corner < 2 ? 0 : H
  const a: Pt = { x: sx + (sx === 0 ? 1 : -1) * legX, y: sy }
  const b: Pt = { x: sx, y: sy + (sy === 0 ? 1 : -1) * legY }
  const mx = (a.x + b.x) / 2
  const my = (a.y + b.y) / 2
  const chord = Math.hypot(a.x - b.x, a.y - b.y)
  // 弧中点：从弦中点往角点方向拱 0.22 弦长（弦的法线方向）
  const nx = -(b.y - a.y) / chord
  const ny = (b.x - a.x) / chord
  const toward = (sx - mx) * nx + (sy - my) * ny > 0 ? 1 : -1
  const sag = chord * 0.16
  // 过 A、B、弧中点的圆：圆心在弦的法线上、离弦中点 d（往远离角的那边）
  const r = (sag * sag + (chord / 2) * (chord / 2)) / (2 * sag)
  const d = r - sag
  const c: Pt = { x: mx - nx * toward * d, y: my - ny * toward * d }
  return { sx, sy, a, b, c, r }
}

function cornerPath(ctx: Ctx, W: number, H: number, corner: number, legX: number, legY: number): void {
  const g = cornerGeom(W, H, corner, legX, legY)
  ctx.beginPath()
  ctx.moveTo(g.sx, g.sy)
  ctx.lineTo(g.a.x, g.a.y)
  const a0 = Math.atan2(g.a.y - g.c.y, g.a.x - g.c.x)
  const a1 = Math.atan2(g.b.y - g.c.y, g.b.x - g.c.x)
  let da = a1 - a0
  while (da > Math.PI) da -= TAU
  while (da < -Math.PI) da += TAU
  ctx.arc(g.c.x, g.c.y, g.r, a0, a0 + da, da < 0)
  ctx.closePath()
}

/** 四个角各放主画面的哪一块：0 左上 = 左眼、1 右上 = 右眼、2 左下 = 头顶、3 右下 = 嘴（脸框里的位置） */
function featureOf(face: Box, corner: number): { x: number; y: number; w: number } {
  const fw = face.w
  switch (corner) {
    case 0:
      return { x: face.x + fw * 0.3, y: face.y + face.h * 0.42, w: fw * 0.42 }
    case 1:
      return { x: face.x + fw * 0.7, y: face.y + face.h * 0.42, w: fw * 0.42 }
    case 2:
      return { x: face.x + fw * 0.5, y: face.y - face.h * 0.05, w: fw * 0.95 }
    default:
      return { x: face.x + fw * 0.5, y: face.y + face.h * 0.8, w: fw * 0.55 }
  }
}

function drawCorners(ctx: Ctx, snap: HTMLCanvasElement, face: Box, W: number, H: number, S: number, k: number): void {
  if (k <= 0.01) return
  const e = easeOut(k)
  // 竖屏：横边量 0.62 宽、竖边量 0.27 高；横屏：横边 0.4 宽、竖边 0.42 高
  const land = W > H
  const legX = W * (land ? 0.34 : 0.5) * e
  const legY = H * (land ? 0.36 : 0.22) * e
  for (let corner = 0; corner < 4; corner += 1) {
    const f = featureOf(face, corner)
    const g = cornerGeom(W, H, corner, legX, legY)
    // 五官放在三角形靠角的那块（角点往两条腿各走 0.33）
    const cxp = g.sx + (g.a.x - g.sx) * 0.36
    const cyp = g.sy + (g.b.y - g.sy) * 0.36
    const zoom = (Math.min(legX, legY * 1.4) * 0.7) / Math.max(1, f.w)
    ctx.save()
    cornerPath(ctx, W, H, corner, legX, legY)
    ctx.clip()
    ctx.fillStyle = '#1a1a1a'
    ctx.fillRect(0, 0, W, H)
    ctx.drawImage(snap, cxp - f.x * zoom, cyp - f.y * zoom, W * zoom, H * zoom)
    ctx.restore()
    ctx.save()
    cornerPath(ctx, W, H, corner, legX, legY)
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'
    ctx.lineWidth = Math.max(2, S * 0.004)
    ctx.stroke()
    ctx.restore()
  }
}

// ── 卡片：素材 / 带底的字，圆角 ───────────────────────────────────────

/** 在当前变换里（原点 = 卡片中心）画一张 w × h 的圆角卡片；stroke 空 = 不描边 */
function card(ctx: Ctx, p: Pict | null, text: string, w: number, h: number, r: number, stroke: string, lw: number): void {
  const path = rrPath(-w / 2, -h / 2, w, h, r)
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.28)'
  ctx.shadowBlur = lw * 3
  ctx.shadowOffsetY = lw
  ctx.fillStyle = '#ffffff'
  ctx.fill(path)
  ctx.restore()
  ctx.save()
  ctx.clip(path)
  if (p) {
    const s = Math.max(w / p.iw, h / p.ih)
    ctx.drawImage(p.img, -p.iw * s * 0.5, -p.ih * s * 0.5, p.iw * s, p.ih * s)
  } else if (text && /^[%>"]/.test(text)) {
    // 第二批字卡：% 大数字卡（数字/说明）、> 清单卡（a/b/c，编号圆点）、" 金句卡（大引号 + 几行）
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(-w / 2, -h / 2, w, h)
    const kind = text[0]
    const parts = text.slice(1).split('/').map((s) => s.trim()).filter(Boolean)
    const fit = (s: string, size: number, maxW: number, weight = 900): number => {
      setFont(ctx, size, { family: 'sans', weight })
      const tw = ctx.measureText(s).width
      return tw > maxW ? (size * maxW) / tw : size
    }
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    if (kind === '%') {
      const num = parts[0] ?? ''
      const ns = fit(num, h * 0.5, w * 0.86)
      setFont(ctx, ns, { family: 'sans', weight: 900 })
      ctx.fillStyle = '#c8102e'
      ctx.fillText(num, 0, parts[1] ? -h * 0.1 : 0)
      if (parts[1]) {
        const ls = fit(parts[1], h * 0.13, w * 0.86, 800)
        setFont(ctx, ls, { family: 'sans', weight: 800 })
        ctx.fillStyle = '#141414'
        ctx.fillText(parts[1], 0, h * 0.28)
        ctx.fillStyle = '#c8102e'
        ctx.fillRect(-w * 0.3, h * 0.18, w * 0.6, Math.max(2, h * 0.012))
      }
    } else if (kind === '>') {
      const n = Math.max(1, Math.min(5, parts.length))
      const rh = (h * 0.84) / n
      const size = Math.min(rh * 0.46, ...parts.slice(0, n).map((p) => fit(p, rh * 0.46, w * 0.6, 800)))
      parts.slice(0, n).forEach((p, i) => {
        const y = -h * 0.42 + rh * (i + 0.5)
        const r = rh * 0.28
        ctx.fillStyle = '#c8102e'
        ctx.beginPath()
        ctx.arc(-w * 0.32, y, r, 0, Math.PI * 2)
        ctx.fill()
        setFont(ctx, r * 1.2, { family: 'sans', weight: 900 })
        ctx.fillStyle = '#ffffff'
        ctx.fillText(String(i + 1), -w * 0.32, y + r * 0.05)
        setFont(ctx, size, { family: 'sans', weight: 800 })
        ctx.fillStyle = '#141414'
        ctx.textAlign = 'left'
        ctx.fillText(p, -w * 0.32 + r * 1.8, y)
        ctx.textAlign = 'center'
        if (i < n - 1) {
          ctx.fillStyle = 'rgba(20,20,20,0.12)'
          ctx.fillRect(-w * 0.4, y + rh / 2, w * 0.8, 1)
        }
      })
    } else {
      setFont(ctx, h * 0.42, { family: 'serif', weight: 900 })
      ctx.fillStyle = '#c8102e'
      ctx.textAlign = 'left'
      ctx.fillText('“', -w * 0.44, -h * 0.3)
      ctx.textAlign = 'center'
      const n = Math.max(1, Math.min(3, parts.length))
      const size = Math.min(h * 0.2, ...parts.slice(0, n).map((p) => fit(p, h * 0.2, w * 0.8)))
      setFont(ctx, size, { family: 'sans', weight: 900 })
      ctx.fillStyle = '#141414'
      parts.slice(0, n).forEach((l, i) => ctx.fillText(l, 0, h * 0.05 + (i - (n - 1) / 2) * size * 1.3))
    }
  } else if (text) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(-w / 2, -h / 2, w, h)
    const lines = text.split('/').map((s) => s.trim()).filter(Boolean)
    let size = h * (lines.length > 1 ? 0.3 : 0.4)
    setFont(ctx, size, { family: 'sans', weight: 900 })
    const wide = Math.max(1, ...lines.map((l) => ctx.measureText(l).width))
    if (wide > w * 0.86) size *= (w * 0.86) / wide
    setFont(ctx, size, { family: 'sans', weight: 900 })
    ctx.fillStyle = '#141414'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    lines.forEach((l, i) => ctx.fillText(l, 0, (i - (lines.length - 1) / 2) * size * 1.2))
  } else {
    ctx.fillStyle = '#c9ccd1'
    ctx.fillRect(-w / 2, -h / 2, w, h)
  }
  ctx.restore()
  if (stroke) {
    ctx.save()
    ctx.lineWidth = lw
    ctx.strokeStyle = stroke
    ctx.stroke(path)
    ctx.restore()
  }
}

// ── fx-eb3-clock ────────────────────────────────────────────────────

function paintClock(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = item.duration ?? 99
  const snap = tools.snapshot('eb3-clock', work)
  if (!snap) return
  const face = faceRect(item, box, null)
  const beats = parseBeats(wstr(v, 'beats', ''), wstr(v, '__materialAt', ''), dur)
  const { i: bi, front } = stateAt(beats, t)
  const beat = beats[bi]
  const since = t - beat.t
  const fly = clamp(wnum(v, 'flySec', 0.9), 0.3, 3)
  const R0 = clamp(wnum(v, 'size', 0.34), 0.1, 0.8) * S
  // 罗盘中心往右上挪一点：指针朝左下角发射，卡片要有地方展开
  const cam = camOf(W * 0.6, H * 0.42, R0, wnum(v, 'tilt', 48), wnum(v, 'roll', -16))
  const stroke = wstr(v, 'stroke', ORANGE)
  const pick = (b: Beat | undefined): Pict | null => (b && b.media >= 0 ? pictOf(tools.image(wstr(v, b.media ? `img${b.media + 1}` : 'img', '')) ?? null) : null)
  // 主画面这一拍之前在不在前面（fire 先要把它送回去）
  const wasFront = bi > 0 && stateAt(beats, beat.t - 1e-3).front
  const backDelay = (i: number): number => (i > 0 && stateAt(beats, beats[i].t - 1e-3).front ? fly * 0.75 : 0.15)
  const target = lowerLeftAngle(cam, R0)
  const ang = needleAt(beats, t, target, backDelay)

  // 主画面的位置：front 状态 = 飞进来（main 那一拍开头）/ 停着；fire 那一拍开头 = 飞回去
  const mw = W * clamp(wnum(v, 'mainW', 0.84), 0.3, 1)
  const mh = H * clamp(wnum(v, 'mainH', 0.7), 0.3, 1)
  type MainPose = { p: number; dir: 'in' | 'out' } | null
  let pose: MainPose = null
  if (front) {
    const mainBeat = [...beats.slice(0, bi + 1)].reverse().find((b) => b.kind === 'main')
    const sm = mainBeat ? t - mainBeat.t : 99
    pose = { p: clamp01(sm / fly), dir: 'in' }
  } else if (beat.kind === 'fire' && wasFront && since < fly * 0.75) pose = { p: clamp01(since / (fly * 0.75)), dir: 'out' }
  /** 飞行：绕罗盘中心逆时针走；in 从右边罗盘后面（小）绕到前面正中（满），out 接着逆时针从正中绕到左边罗盘后面（变小） */
  const mainXf = (): { x: number; y: number; s: number; rot: number; behind: boolean; a: number } => {
    if (!pose) return { x: 0, y: 0, s: 0, rot: 0, behind: true, a: 0 }
    const e = easeInOut(pose.p)
    const r0 = Math.min(W, H) * 0.55
    if (pose.dir === 'in') {
      const a = -0.25 - e * Math.PI * 1.1
      const r = r0 * Math.pow(1 - e, 1.15)
      return { x: W / 2 + Math.cos(a) * r, y: H * 0.5 + Math.sin(a) * r * 0.75, s: 0.28 + 0.72 * easeOut(pose.p), rot: (1 - e) * 0.5, behind: pose.p < 0.5, a: 1 }
    }
    const a = -0.25 - Math.PI * 1.1 - e * Math.PI * 1.0
    const r = r0 * Math.pow(e, 0.85)
    return { x: W / 2 + Math.cos(a) * r, y: H * 0.5 + Math.sin(a) * r * 0.75, s: 1 - 0.72 * e, rot: -e * 0.5, behind: pose.p > 0.5, a: 1 - clamp01((pose.p - 0.85) / 0.15) }
  }
  const mx = mainXf()
  const drawMain = (): void => {
    if (!pose || mx.s <= 0.01 || mx.a <= 0.01) return
    ctx.save()
    ctx.globalAlpha *= mx.a
    ctx.translate(mx.x, mx.y)
    ctx.rotate(mx.rot)
    // 飞的时候侧过来一点（横向压扁 = 绕竖轴转）
    const turn = pose.dir === 'in' ? 1 - easeOut(pose.p) : easeInOut(pose.p)
    ctx.scale(mx.s * (1 - 0.35 * turn), mx.s)
    const path = rrPath(-mw / 2, -mh / 2, mw, mh, S * 0.045)
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = S * 0.05
    ctx.shadowOffsetY = S * 0.015
    ctx.fillStyle = '#202022'
    ctx.fill(path)
    ctx.restore()
    ctx.clip(path)
    // 按人脸取景铺满（脸放在 40% 高处）
    const win = { x:-mw/2, y:-mh/2, w:mw, h:mh }
    const src = contentRect(box,W,H)
    const crop = solveHostCrop(src,win,face,{faceAt:.4,headFrac:0})
    drawHostCrop(ctx,snap,src,crop,win)
    // 叠在主画面上的那张（over 拍）：主画面下半块放大弹进来
    if (front && beat.kind === 'over' && pose.p >= 1) {
      const p = pick(beat)
      const k = clamp(easeBack(clamp01(since / 0.45), 1.6), 0, 1.06)
      if (k > 0.01) {
        const ar = clamp(p ? p.iw / p.ih : 1.6, 0.7, 2)
        // 横屏主画面很宽：卡片小一点、放到脸的另一边（不压脸）
        const wide = mw > mh * 1.3
        let cw = mw * (wide ? 0.38 : 0.62)
        let ch = cw / ar
        if (ch > mh * 0.36) {
          ch = mh * 0.36
          cw = ch * ar
        }
        ctx.save()
        // 放在主画面中下部（下沿留 0.2 给字幕，不压字幕）
        const faceX = win.x + (face.x + face.w/2 - crop.x) / crop.w * mw
        const ox = wide ? (faceX > 0 ? -1 : 1) * (mw / 2 - cw / 2 - mw * 0.05) : 0
        ctx.translate(ox, wide ? 0 : mh / 2 - ch / 2 - mh * 0.22)
        ctx.scale(k, k)
        card(ctx, p, beat.text, cw, ch, S * 0.03, '#ffffff', Math.max(2, S * 0.005))
        ctx.restore()
      }
    }
    ctx.restore()
  }

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  // 纸：浅灰白 + 很淡的点阵
  ctx.fillStyle = '#eceded'
  ctx.fillRect(0, 0, W, H)
  const bgG = ctx.createRadialGradient(W / 2, H * 0.48, S * 0.1, W / 2, H / 2, Math.hypot(W, H) * 0.6)
  bgG.addColorStop(0, 'rgba(255,255,255,0.9)')
  bgG.addColorStop(1, 'rgba(200,203,207,0.6)')
  ctx.fillStyle = bgG
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = 'rgba(120,125,130,0.12)'
  const step = S * 0.03
  for (let y = step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) ctx.fillRect(x, y, S * 0.003, S * 0.003)
  // 红色标题 / 日期（纸上的字，在最底下）
  const title = wstr(v, 'title', '').trim()
  if (title) {
    let fs = S * 0.16
    setFont(ctx, fs, { family: 'sans', weight: 900 })
    const tw = ctx.measureText(title).width
    if (tw > W * 0.92) fs *= (W * 0.92) / tw
    setFont(ctx, fs, { family: 'sans', weight: 900 })
    ctx.fillStyle = RED
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.fillText(title, W / 2, H * 0.035)
    const sub = wstr(v, 'sub', '').trim()
    if (sub) {
      setFont(ctx, fs * 0.22, { family: 'sans', weight: 700 })
      ctx.fillText(sub, W / 2, H * 0.035 + fs * 1.02)
    }
  }
  const dateBlock = (raw: string, right: boolean): void => {
    const lines = raw.split('|').map((s) => s.trim()).filter(Boolean)
    if (!lines.length) return
    ctx.fillStyle = RED
    ctx.textAlign = right ? 'right' : 'left'
    ctx.textBaseline = 'bottom'
    let y = H * 0.965
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      const big = i === lines.length - 1
      const fs = S * (big ? 0.085 : 0.03)
      setFont(ctx, fs, { family: 'sans', weight: big ? 900 : 700 })
      ctx.fillText(lines[i], right ? W * 0.95 : W * 0.05, y)
      y -= fs * 1.15
    }
  }
  dateBlock(wstr(v, 'dateL', ''), false)
  dateBlock(wstr(v, 'dateR', ''), true)

  // 四个角（fire 拍：主画面飞回去之后长出来；main 拍开头缩回去）
  if (boolParam(v, 'corners', true)) {
    let ck = 0
    if (!front && beat.kind === 'fire') ck = clamp01((since - backDelay(bi) * 0.6) / 0.5)
    else if (front && beat.kind === 'main') ck = 1 - clamp01(since / 0.4)
    drawCorners(ctx, snap, face, W, H, S, ck)
  }
  if (mx.behind) drawMain()
  drawClock(ctx, cam, R0, S, t)
  // 弹射卡片：指针甩到位后从指针尖弹出来，和指针同一平面；main 拍开头收回指针尖
  const fireBeat = beat.kind === 'fire' ? beat : beat.kind === 'main' && bi > 0 && beats[bi - 1].kind === 'fire' ? beats[bi - 1] : null
  if (fireBeat) {
    const fi = beats.indexOf(fireBeat)
    const shot = fireBeat.t + backDelay(fi) + 0.5
    let k = clamp01((t - shot) / 0.45)
    if (beat.kind === 'main') k *= 1 - clamp01(since / 0.3)
    if (k > 0.001) {
      const p = pick(fireBeat)
      const ar = clamp(p ? p.iw / p.ih : 1.5, 0.7, 2)
      const e = clamp(easeBack(k, 1.5), 0, 1.08)
      const ca = Math.cos(ang)
      const sa = Math.sin(ang)
      // 卡片中心沿着指针方向：从指针尖（0.92R）推出去半张卡；投到画面上四个角都要在画面里，出画就把卡片缩小
      let cw = R0 * 1.5
      const inFrame = (w: number): boolean => {
        const h = w / ar
        const al = R0 * 0.92 + w * 0.5 + R0 * 0.05
        const m = S * 0.03
        for (const [x, y] of [
          [-w / 2, -h / 2],
          [w / 2, -h / 2],
          [w / 2, h / 2],
          [-w / 2, h / 2]
        ]) {
          const pu = ca * (al + x) - sa * y
          const pv = sa * (al + x) + ca * y
          const q = proj(cam, pu, pv, R0 * 0.12)
          if (q.x < m || q.x > W - m || q.y < m || q.y > H - m) return false
        }
        return true
      }
      // 出画就缩小，但最小留 0.8R（再小就看不清素材了，宁可贴着画面边）
      for (let n = 0; n < 10 && !inFrame(cw) && cw > R0 * 0.9; n += 1) cw *= 0.93
      const ch = cw / ar
      const along = R0 * 0.92 + (cw * 0.5 + R0 * 0.05) * e
      ctx.save()
      if (!p && fireBeat.text) {
        // 纯字卡（字 / 数字 / 清单 / 金句）：跟着指针尖飞出去，但卡片立正朝向观众（贴在斜躺的罗盘平面上字会倒过来、看不清）
        const tw = Math.min(W * 0.84, R0 * 2)
        const th = Math.min(H * 0.32, tw * (isInfoCard(fireBeat.text) ? infoCardAspect(fireBeat.text) : 0.42))
        const tip = proj(cam, ca * along, sa * along, R0 * 0.12)
        const m = S * 0.03
        const cx = clamp(tip.x, tw / 2 + m, W - tw / 2 - m)
        const cy = clamp(tip.y, th / 2 + H * 0.2, H * 0.78 - th / 2)
        ctx.translate(cx, cy)
        ctx.rotate(-0.05 * e)
        ctx.scale(e, e)
        card(ctx, null, fireBeat.text, tw, th, S * 0.03, stroke, Math.max(3, S * 0.008))
      } else {
        planeAt(ctx, cam, ca * along, sa * along, R0 * 0.12, ang)
        ctx.scale(e, e)
        card(ctx, p, fireBeat.text, cw, ch, R0 * 0.07, stroke, R0 * 0.03)
      }
      ctx.restore()
      // 发射那一下：指针尖一圈橙色的冲击环
      if (k < 1) {
        const tip = proj(cam, ca * R0 * 0.92, sa * R0 * 0.92, R0 * 0.12)
        ctx.save()
        ctx.strokeStyle = stroke
        ctx.globalAlpha = 1 - k
        ctx.lineWidth = Math.max(2, S * 0.005)
        ctx.beginPath()
        ctx.arc(tip.x, tip.y, R0 * 0.25 * k, 0, TAU)
        ctx.stroke()
        ctx.restore()
      }
    }
  }
  drawNeedle(ctx, cam, R0, ang, wstr(v, 'needle', RED))
  if (!mx.behind) drawMain()
  ctx.restore()
}

export const EB3J_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-clock': paintClock
}

/** 效果面板缩略图：一只斜躺的罗盘 + 一张橙边卡片 */
export function paintEb3jThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3J_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  ctx.fillStyle = '#eceded'
  ctx.fillRect(0, 0, W, H)
  const R0 = S * 0.36
  const cam = camOf(W / 2, H / 2, R0, 58, -16)
  drawClock(ctx, cam, R0, S, 0)
  const a = lowerLeftAngle(cam, R0)
  drawNeedle(ctx, cam, R0, a, RED)
  ctx.save()
  planeAt(ctx, cam, Math.cos(a) * R0 * 1.45, Math.sin(a) * R0 * 1.45, R0 * 0.12, a)
  card(ctx, null, 'IMG', R0 * 0.9, R0 * 0.6, R0 * 0.07, ORANGE, R0 * 0.03)
  ctx.restore()
  ctx.restore()
  return true
}
