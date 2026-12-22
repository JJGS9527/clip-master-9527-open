/**
 * 三维动效「十万个不小心 · 二维 MG」的画法工具：主角（二维 MG 小人）、道具图标、分子球棍、放大镜里的器官。
 *
 * 坐标都是「世界单位」：地面 y = 0，往上是负；主角站着大约 210 单位高（脚底在原点）。
 * 调用方先把画布变换到世界坐标（1 单位 = 几个像素由镜头决定），这里只管按单位画。
 * 画风：扁平 MG —— 平涂色块、一档暗面、一圈细墨线（和屏幕上的卡通卡片同一个墨色），没有渐变和噪点。
 */
import { drawFace, faceExpressionOf, type FaceExpression } from './scene3d/faces'

export type G = CanvasRenderingContext2D

export const O2_INK = '#2a211c'

export const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v)
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
export const seg = (v: number, a: number, b: number): number => clamp((v - a) / (b - a || 1e-6))
export const smooth = (t: number): number => {
  const u = clamp(t)
  return u * u * (3 - 2 * u)
}
export const easeOut = (t: number): number => 1 - Math.pow(1 - clamp(t), 3)
export const easeIn = (t: number): number => Math.pow(clamp(t), 3)
/** 冲过头再回来（弹出） */
export const backOut = (t: number): number => {
  const u = clamp(t)
  const c = 1.9
  return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2)
}
export const hash = (i: number, s = 0): number => {
  const v = Math.sin(i * 12.9898 + s * 78.233 + 0.5) * 43758.5453
  return v - Math.floor(v)
}

/** 颜色加深 / 提亮（#rrggbb） */
export function shade(hex: string, amt: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return hex
  const n = parseInt(m[1] as string, 16)
  const ch = (v: number): number => Math.round(clamp(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt, 0, 255))
  const r = ch((n >> 16) & 255)
  const g = ch((n >> 8) & 255)
  const b = ch(n & 255)
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`
}

export function rgba(hex: string, a: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return hex
  const n = parseInt(m[1] as string, 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${clamp(a)})`
}

/** 圆角矩形路径 */
export function rr(g: G, x: number, y: number, w: number, h: number, r: number): void {
  const k = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2))
  g.beginPath()
  g.moveTo(x + k, y)
  g.arcTo(x + w, y, x + w, y + h, k)
  g.arcTo(x + w, y + h, x, y + h, k)
  g.arcTo(x, y + h, x, y, k)
  g.arcTo(x, y, x + w, y, k)
  g.closePath()
}

/** 填色 + 细墨线 */
export function paint(g: G, fill: string, lw = 3, ink = O2_INK): void {
  g.fillStyle = fill
  g.fill()
  if (lw > 0) {
    g.lineWidth = lw
    g.lineJoin = 'round'
    g.lineCap = 'round'
    g.strokeStyle = ink
    g.stroke()
  }
}

export function disc(g: G, x: number, y: number, r: number, fill: string, lw = 3): void {
  g.beginPath()
  g.arc(x, y, Math.max(0.1, r), 0, Math.PI * 2)
  paint(g, fill, lw)
}

// ── 一体的剪影（四肢、身体）─────────────────────────────────────────
//
// 原来每条腿、每只胳膊、鞋、手、腰带都各描一圈墨线再叠起来，关节和接缝处全是黑线，看着像零件拼的。
// 现在一组部件「先一起铺描边、再一起填色」：每块的墨边都被同组别的块的颜色盖掉，只剩整组外轮廓一圈墨线，
// 大腿和裤子、袖子和手、腿和鞋之间是颜色交界，没有黑线（MG 扁平角色的常见画法）。

type Piece = (g: G) => void
type Part = { pieces: Piece[]; fill: string }

/** 一段锥形肢体（两头圆）：a 处半径 ra，b 处半径 rb。拆成三块（两个圆 + 中间的梯形），各自单独填，免得绕向相反互相抠出洞 */
function taper(a: [number, number], b: [number, number], ra: number, rb: number): Piece[] {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const L = Math.hypot(dx, dy) || 1e-3
  const nx = -dy / L
  const ny = dx / L
  return [
    (g) => g.arc(a[0], a[1], ra, 0, Math.PI * 2),
    (g) => g.arc(b[0], b[1], rb, 0, Math.PI * 2),
    (g) => {
      g.moveTo(a[0] + nx * ra, a[1] + ny * ra)
      g.lineTo(b[0] + nx * rb, b[1] + ny * rb)
      g.lineTo(b[0] - nx * rb, b[1] - ny * rb)
      g.lineTo(a[0] - nx * ra, a[1] - ny * ra)
      g.closePath()
    }
  ]
}
const circlePiece = (x: number, y: number, r: number): Piece => (g) => g.arc(x, y, Math.max(0.1, r), 0, Math.PI * 2)
const ellipsePiece = (x: number, y: number, rx: number, ry: number, rot: number): Piece => (g) => g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2)
const rrPiece = (x: number, y: number, w: number, h: number, r: number): Piece => (g) => rrPath(g, x, y, w, h, r)
function rrPath(g: G, x: number, y: number, w: number, h: number, r: number): void {
  const k = Math.min(r, w / 2, h / 2)
  g.moveTo(x + k, y)
  g.arcTo(x + w, y, x + w, y + h, k)
  g.arcTo(x + w, y + h, x, y + h, k)
  g.arcTo(x, y + h, x, y, k)
  g.arcTo(x, y, x + w, y, k)
  g.closePath()
}

/**
 * 画一组：先所有块一起描墨边（填墨 + 粗描），再按顺序填本色。
 * skipInk = 不描边的圆形区域（前面那只胳膊的肩膀：袖子和身体同色，从身体里长出来，不要一圈线）
 */
function silhouette(g: G, parts: Part[], lw: number, skipInk?: { x: number; y: number; r: number }): void {
  g.save()
  if (skipInk) {
    g.beginPath()
    g.rect(-1e4, -1e4, 2e4, 2e4)
    g.arc(skipInk.x, skipInk.y, skipInk.r, 0, Math.PI * 2, true)
    g.clip('evenodd')
  }
  g.fillStyle = O2_INK
  g.strokeStyle = O2_INK
  g.lineWidth = lw * 2
  g.lineJoin = 'round'
  for (const part of parts)
    for (const pc of part.pieces) {
      g.beginPath()
      pc(g)
      g.fill()
      g.stroke()
    }
  g.restore()
  for (const part of parts) {
    g.fillStyle = part.fill
    for (const pc of part.pieces) {
      g.beginPath()
      pc(g)
      g.fill()
    }
  }
}

// ── 主角 ─────────────────────────────────────────────────────────────

/** 二维版主角的几个样子（和 3D 版同名，多一个说唱歌手） */
export const O2_LOOKS: ReadonlyArray<{ id: string; cn: string; shirt: string; pants: string; skin: string; hat: 'straw' | 'helmet' | 'cap' | 'none'; mustache: boolean; extra?: 'stethoscope' | 'chain' }> = [
  { id: 'farmer', cn: '农夫（草帽 + 小胡子）', shirt: '#4f8fd8', pants: '#7a5232', skin: '#f5c9a0', hat: 'straw', mustache: true },
  { id: 'kid', cn: '小朋友（草帽，红衣服）', shirt: '#e8573a', pants: '#3f5f9a', skin: '#f8d2ad', hat: 'straw', mustache: false },
  { id: 'bald', cn: '不戴帽子（绿衣服）', shirt: '#5bb85c', pants: '#4a4a5a', skin: '#f5c9a0', hat: 'none', mustache: false },
  { id: 'worker', cn: '工人（黄衣服、安全帽）', shirt: '#f0b43a', pants: '#3f5f9a', skin: '#eebd92', hat: 'helmet', mustache: false },
  { id: 'doctor', cn: '医生（白大褂、听诊器）', shirt: '#f4f4f0', pants: '#4a5f7a', skin: '#f5c9a0', hat: 'none', mustache: false, extra: 'stethoscope' },
  { id: 'rapper', cn: '说唱歌手（反戴棒球帽、金链子）', shirt: '#8a5cf6', pants: '#2b2d42', skin: '#eebd92', hat: 'cap', mustache: false, extra: 'chain' }
]

export type O2HeroLook = {
  look: string
  shirt: string
  pants: string
  skin: string
  hatColor: string
  hat: boolean | null
  mustache: boolean | null
}

/** 一个姿势：手臂 / 腿相对「自然下垂」转过的角度（弧度，正 = 朝面向的方向抬），身体前后倾、上下起伏 */
export type O2Pose = { aB: number; aF: number; eB: number; eF: number; lB: number; lF: number; kB: number; kF: number; tilt: number; bob: number; head: number; crouch: number; hand: 'none' | 'chin' | 'nose' | 'mic' }

const BASE: O2Pose = { aB: 0.12, aF: 0.12, eB: 0.2, eF: 0.2, lB: 0, lF: 0, kB: 0, kF: 0, tilt: 0, bob: 0, head: 0, crouch: 0, hand: 'none' }

/** 内置动作（和 3D 版同名的 17 个 + 二维说唱用的 dance / rap） */
export const O2_ACTS = ['idle', 'talk', 'walk', 'run', 'panic', 'scared', 'wave', 'point', 'shrug', 'think', 'cheer', 'dizzy', 'coverNose', 'fallBack', 'flail', 'jump', 'sitGround', 'dance', 'rap'] as const

/**
 * 动作 → 这一刻的姿势。t = 这个动作开始以后的秒，beat = 说唱的拍子相位（0..1，每拍一圈；没有拍子时按 0.5 秒一拍）。
 */
export function poseOf(act: string, t: number, beat: number): O2Pose {
  const s = Math.sin
  const p: O2Pose = { ...BASE }
  switch (act) {
    case 'walk':
    case 'run': {
      const run = act === 'run'
      const ph = t * (run ? 13 : 8.4)
      const amp = run ? 0.75 : 0.5
      p.lF = s(ph) * amp
      p.lB = -s(ph) * amp
      p.kF = Math.max(0, -s(ph)) * (run ? 0.9 : 0.5)
      p.kB = Math.max(0, s(ph)) * (run ? 0.9 : 0.5)
      p.aF = -s(ph) * amp * 0.9 + 0.1
      p.aB = s(ph) * amp * 0.9 + 0.1
      p.eF = run ? 1.2 : 0.4
      p.eB = run ? 1.2 : 0.4
      p.bob = -Math.abs(s(ph)) * (run ? 9 : 5)
      p.tilt = run ? 0.16 : 0.04
      return p
    }
    case 'talk':
      p.aF = 0.5 + s(t * 5) * 0.35
      p.eF = 1.0 + s(t * 5 + 1) * 0.3
      p.aB = 0.2
      p.bob = s(t * 4) * 1.5
      p.head = s(t * 3) * 0.05
      return p
    case 'panic': {
      p.aF = 2.6 + s(t * 22) * 0.4
      p.aB = 2.6 + s(t * 22 + 2) * 0.4
      p.eF = 0.3
      p.eB = 0.3
      p.lF = s(t * 18) * 0.45
      p.lB = -s(t * 18) * 0.45
      p.bob = -Math.abs(s(t * 18)) * 6
      return p
    }
    case 'scared':
      p.aF = 1.3
      p.aB = 1.1
      p.eF = 1.9
      p.eB = 1.9
      p.kF = 0.35
      p.kB = 0.35
      p.crouch = 10
      p.tilt = -0.06 + s(t * 40) * 0.025
      p.head = -0.05
      return p
    case 'wave':
      p.aF = 2.7
      p.eF = 0.5 + s(t * 10) * 0.55
      p.aB = 0.15
      p.bob = s(t * 4) * 1.5
      return p
    case 'point':
      p.aF = 1.45 + s(t * 3) * 0.04
      p.eF = 0.05
      p.aB = 0.1
      p.tilt = 0.04
      return p
    case 'shrug':
      p.aF = 0.9
      p.aB = 0.9
      p.eF = 2.1
      p.eB = 2.1
      p.head = 0.14
      p.bob = -2 - Math.max(0, s(t * 3)) * 3
      return p
    case 'think':
      p.aF = 1.0
      p.eF = 2.45
      p.aB = 0.6
      p.eB = 1.9
      p.head = 0.1 + s(t * 1.6) * 0.04
      p.hand = 'chin'
      return p
    case 'cheer': {
      const up = Math.abs(s(t * 7))
      p.aF = 2.8
      p.aB = 2.8
      p.eF = 0.2
      p.eB = 0.2
      p.bob = -up * 22
      p.kF = (1 - up) * 0.5
      p.kB = (1 - up) * 0.5
      return p
    }
    case 'dizzy':
      p.tilt = s(t * 2.6) * 0.18
      p.aF = 0.45 + s(t * 2.6) * 0.3
      p.aB = 0.45 - s(t * 2.6) * 0.3
      p.head = s(t * 2.6 + 0.6) * 0.16
      p.kF = 0.2
      p.kB = 0.2
      return p
    case 'coverNose':
      p.aF = 1.2
      p.eF = 2.6
      p.aB = 0.3
      p.eB = 0.6
      p.tilt = -0.08
      p.head = -0.08
      p.hand = 'nose'
      return p
    case 'fallBack': {
      const k = easeOut(t / 0.45)
      p.tilt = -1.45 * k
      p.aF = lerp(0.2, 2.3, k) + s(t * 6) * 0.1 * k
      p.aB = lerp(0.2, 2.1, k)
      p.lF = lerp(0, 0.9, k)
      p.lB = lerp(0, 0.5, k)
      p.bob = -k * 18
      return p
    }
    case 'flail':
      p.aF = 2.3 + s(t * 14) * 0.6
      p.aB = 2.3 + s(t * 14 + 2.2) * 0.6
      p.eF = 0.5 + s(t * 14) * 0.4
      p.eB = 0.5 + s(t * 14 + 1) * 0.4
      p.lF = s(t * 10) * 0.4
      p.lB = -s(t * 10) * 0.4
      p.bob = s(t * 7) * 4
      return p
    case 'jump': {
      const k = clamp(t / 0.65)
      const up = s(k * Math.PI)
      p.aF = 1.2 + up * 1.6
      p.aB = 1.2 + up * 1.6
      p.kF = up * 0.9
      p.kB = up * 0.9
      p.lF = up * 0.3
      p.lB = -up * 0.2
      return p
    }
    case 'sitGround':
      p.lF = 1.5
      p.lB = 1.35
      p.kF = 0.2
      p.kB = 0.3
      p.crouch = 66
      p.aF = 0.5
      p.aB = -0.4
      p.tilt = -0.08
      return p
    case 'dance':
    case 'rap': {
      // 跟着拍子：每拍往下顿一下，两只手轮流往前推（rap 手里拿着麦克风）
      const hit = Math.pow(1 - beat, 3)
      const side = Math.floor(t * 2) % 2 === 0
      p.bob = hit * 9
      p.kF = hit * 0.45
      p.kB = hit * 0.45
      p.crouch = hit * 6
      p.head = (side ? 1 : -1) * 0.06 * hit
      if (act === 'rap') {
        p.aB = 1.05
        p.eB = 1.9
        p.hand = 'mic'
        p.aF = 1.25 + hit * 0.55 + s(t * 3) * 0.15
        p.eF = 0.5 - hit * 0.3
      } else {
        p.aF = side ? 2.4 - hit * 0.6 : 0.6
        p.aB = side ? 0.6 : 2.4 - hit * 0.6
        p.eF = 0.4
        p.eB = 0.4
        p.tilt = (side ? 1 : -1) * 0.06
      }
      return p
    }
    default:
      // idle：轻轻呼吸
      p.bob = s(t * 2.2) * 1.4
      p.aF = 0.12 + s(t * 2.2) * 0.03
      p.aB = 0.12 - s(t * 2.2) * 0.03
      return p
  }
}

export function mixPose(a: O2Pose, b: O2Pose, k: number): O2Pose {
  if (k >= 1) return b
  if (k <= 0) return a
  const m = (x: number, y: number): number => x + (y - x) * k
  return {
    aB: m(a.aB, b.aB),
    aF: m(a.aF, b.aF),
    eB: m(a.eB, b.eB),
    eF: m(a.eF, b.eF),
    lB: m(a.lB, b.lB),
    lF: m(a.lF, b.lF),
    kB: m(a.kB, b.kB),
    kF: m(a.kF, b.kF),
    tilt: m(a.tilt, b.tilt),
    bob: m(a.bob, b.bob),
    head: m(a.head, b.head),
    crouch: m(a.crouch, b.crouch),
    hand: k < 0.5 ? a.hand : b.hand
  }
}

export type O2HeroDraw = {
  pose: O2Pose
  face: FaceExpression
  /** 0..1 张嘴 */
  mouth: number
  blink: number
  look: O2HeroLook
  time: number
}

/** 画主角（世界坐标，原点 = 两脚中间、地面；朝 +x 看；调用方负责平移 / 翻转 / 缩放） */
export function drawHero(g: G, d: O2HeroDraw): void {
  const L = O2_LOOKS.find((l) => l.id === d.look.look) ?? (O2_LOOKS[0] as (typeof O2_LOOKS)[number])
  const shirt = d.look.shirt || L.shirt
  const pants = d.look.pants || L.pants
  const skin = d.look.skin || L.skin
  const hatKind = d.look.hat === false ? 'none' : d.look.hat === true && L.hat === 'none' ? 'straw' : L.hat
  const p = d.pose
  const lw = 3
  const LEG = 66
  const ARM = 54
  const hipY = -70 + p.crouch
  g.save()
  g.translate(0, p.bob)
  // 身体绕胯部倾斜（往后倒的时候绕着脚底转，看起来是整个人倒下去）
  if (Math.abs(p.tilt) > 0.6) {
    g.translate(0, -8)
    g.rotate(p.tilt)
    g.translate(0, 8)
  } else {
    g.translate(0, hipY)
    g.rotate(p.tilt)
    g.translate(0, -hipY)
  }
  const SHOE = '#3b2f2a'
  /** 一条腿（大腿粗、小腿细，膝盖圆着拐）+ 鞋，返回各块；鞋跟着小腿的方向转一半 */
  const legParts = (hx: number, a: number, knee: number, color: string): Part[] => {
    // 胯关节压在裤子里面（圆顶不冒出裤腰）
    const hip: [number, number] = [hx, hipY + 5]
    const kn: [number, number] = [hx + Math.sin(a) * LEG * 0.47, hipY + 5 + Math.cos(a) * LEG * 0.47]
    const fa = a - knee
    const an: [number, number] = [kn[0] + Math.sin(fa) * LEG * 0.49, kn[1] + Math.cos(fa) * LEG * 0.49]
    const rot = -fa * 0.6
    const c = Math.cos(rot)
    const s = Math.sin(rot)
    return [
      { pieces: [...taper(hip, kn, 11, 9.2), ...taper(kn, an, 9.2, 7.6)], fill: color },
      // 鞋：脚背从脚踝长出去（和小腿一体，只靠颜色分开）
      { pieces: [ellipsePiece(an[0] + c * 7 - s * 2, an[1] + s * 7 + c * 2, 15, 8, rot)], fill: SHOE }
    ]
  }
  const shoulderY = hipY - 58
  /** 前面那只胳膊的肩关节：靠身体前沿（身体半宽 27，肩头半径 8.6） */
  const FRONT_SHOULDER = 17
  /** 一只胳膊（上臂、小臂、手连成一体），返回各块和手的位置 */
  const armParts = (sx: number, a: number, elbow: number, color: string): { parts: Part[]; hand: [number, number]; ha: number } => {
    const sh: [number, number] = [sx, shoulderY + 8]
    const el: [number, number] = [sx + Math.sin(a) * ARM * 0.5, shoulderY + 8 + Math.cos(a) * ARM * 0.5]
    const ha = a + elbow
    const hd: [number, number] = [el[0] + Math.sin(ha) * ARM * 0.48, el[1] + Math.cos(ha) * ARM * 0.48]
    return { parts: [{ pieces: [...taper(sh, el, 8.6, 7.6), ...taper(el, hd, 7.6, 6.6)], fill: color }, { pieces: [circlePiece(hd[0], hd[1], 8.8)], fill: skin }], hand: hd, ha }
  }
  /** 手到某个点（托腮 / 捂鼻子）：肩 → 肘 → 手 三个点直接给 */
  const armTo = (el: [number, number], hd: [number, number]): Part[] => {
    const sh: [number, number] = [FRONT_SHOULDER, shoulderY + 8]
    return [{ pieces: [...taper(sh, el, 8.6, 7.6), ...taper(el, hd, 7.6, 6.6)], fill: shirt }, { pieces: [circlePiece(hd[0], hd[1], 9)], fill: skin }]
  }
  // 后面那只手（暗一档）：在身体后面，肩膀被身体挡住
  silhouette(g, armParts(-14, p.aB, p.eB, shade(shirt, -0.16)).parts, lw)
  // 身体一体：后腿 → 上衣 → 裤子（屁股一整块，两条腿从裤子里长出来）→ 前腿
  const torsoH = hipY - shoulderY + 6
  const torso = rrPiece(-27, shoulderY - 4, 54, torsoH, 19)
  silhouette(
    g,
    [
      ...legParts(-8, p.lB, p.kB, shade(pants, -0.18)),
      { pieces: [torso], fill: shirt },
      { pieces: [rrPiece(-26, hipY - 6, 52, 21, 10)], fill: pants },
      ...legParts(9, p.lF, p.kF, pants)
    ],
    lw
  )
  // 衣服背光的那一侧（只压在上衣上）
  g.save()
  g.beginPath()
  torso(g)
  g.clip()
  g.fillStyle = rgba(O2_INK, 0.1)
  g.fillRect(-27, shoulderY - 4, 14, hipY - 5 - (shoulderY - 4))
  g.restore()
  // 腰带：一道细线（上衣和裤子的交界）
  g.beginPath()
  g.moveTo(-25, hipY - 5)
  g.lineTo(25, hipY - 5)
  g.lineWidth = 2
  g.strokeStyle = rgba(O2_INK, 0.55)
  g.stroke()
  if (L.extra === 'stethoscope') {
    g.beginPath()
    g.moveTo(-12, shoulderY + 2)
    g.quadraticCurveTo(-14, shoulderY + 34, 2, shoulderY + 38)
    g.quadraticCurveTo(14, shoulderY + 34, 12, shoulderY + 2)
    g.lineWidth = 3
    g.strokeStyle = '#4a5f7a'
    g.stroke()
    disc(g, 2, shoulderY + 40, 5, '#c9ced6', 2)
  }
  if (L.extra === 'chain') {
    g.beginPath()
    g.moveTo(-14, shoulderY + 2)
    g.quadraticCurveTo(0, shoulderY + 30, 14, shoulderY + 2)
    g.lineWidth = 4.5
    g.strokeStyle = '#f2c14e'
    g.stroke()
    disc(g, 0, shoulderY + 24, 7, '#f2c14e', 2)
  }
  // 头
  const hy = shoulderY - 40
  g.save()
  g.translate(0, shoulderY)
  g.rotate(p.head)
  g.translate(0, -shoulderY)
  disc(g, 0, hy, 41, skin, lw)
  // 耳朵（朝后那一侧）
  disc(g, -30, hy + 4, 8, shade(skin, -0.08), lw)
  disc(g, -30, hy + 4, 3, shade(skin, -0.25), 0)
  // 脸：借 3D 版简笔脸的画法（不清画布）
  const F = 92
  g.save()
  g.translate(9 - F / 2, hy + 2 - F / 2)
  const clear = g.clearRect
  g.clearRect = () => undefined
  try {
    drawFace(g, F, d.face, { mouth: d.mouth, blink: d.blink, mustache: d.look.mustache ?? L.mustache, ink: O2_INK, time: d.time })
  } finally {
    g.clearRect = clear
  }
  g.restore()
  // 帽子
  const hatColor = d.look.hatColor || (hatKind === 'helmet' ? '#f6d24a' : hatKind === 'cap' ? '#e8573a' : '#e9c46a')
  if (hatKind === 'straw') {
    g.beginPath()
    g.ellipse(0, hy - 26, 62, 11, 0, 0, Math.PI * 2)
    paint(g, hatColor, lw)
    g.beginPath()
    g.moveTo(-31, hy - 28)
    g.quadraticCurveTo(-28, hy - 66, 0, hy - 66)
    g.quadraticCurveTo(28, hy - 66, 31, hy - 28)
    g.closePath()
    paint(g, hatColor, lw)
    rr(g, -30, hy - 38, 60, 9, 3)
    paint(g, '#c0392b', 2.2)
  } else if (hatKind === 'helmet') {
    g.beginPath()
    g.moveTo(-44, hy - 18)
    g.quadraticCurveTo(-44, hy - 66, 0, hy - 66)
    g.quadraticCurveTo(44, hy - 66, 44, hy - 18)
    g.closePath()
    paint(g, hatColor, lw)
    rr(g, -50, hy - 24, 108, 10, 5)
    paint(g, shade(hatColor, -0.12), lw)
    rr(g, -5, hy - 66, 10, 44, 4)
    paint(g, shade(hatColor, 0.2), 2)
  } else if (hatKind === 'cap') {
    // 反戴：帽檐朝后
    g.beginPath()
    g.moveTo(-40, hy - 14)
    g.quadraticCurveTo(-40, hy - 60, 0, hy - 60)
    g.quadraticCurveTo(40, hy - 60, 40, hy - 14)
    g.closePath()
    paint(g, hatColor, lw)
    g.beginPath()
    g.ellipse(-46, hy - 16, 22, 7, -0.15, 0, Math.PI * 2)
    paint(g, shade(hatColor, -0.2), lw)
    disc(g, 0, hy - 60, 5, shade(hatColor, -0.2), 2)
  }
  g.restore()
  // 前面那只手（最后画，挡在身体前面）：肩头的圆贴着身体的外轮廓（肩膀那一段线和身体的线重合），看着是袖子从肩膀长出来
  if (p.hand === 'chin') silhouette(g, armTo([31, shoulderY + 24], [24, hy + 34]), lw)
  else if (p.hand === 'nose') silhouette(g, armTo([35, shoulderY + 18], [34, hy + 10]), lw)
  else {
    const fa = armParts(FRONT_SHOULDER, p.aF, p.eF, shirt)
    silhouette(g, fa.parts, lw)
    if (p.hand === 'mic') {
      g.save()
      g.translate(fa.hand[0], fa.hand[1])
      g.rotate(-fa.ha + Math.PI)
      rr(g, -4, -26, 8, 24, 3)
      paint(g, '#2b2d42', 2.4)
      disc(g, 0, -30, 9, '#c9ced6', 2.4)
      g.restore()
    }
  }
  g.restore()
}

export { faceExpressionOf }
export type { FaceExpression }

// ── 道具（二维图标，原点 = 底部中间，大约 90 单位高） ───────────────

type PropDef = { id: string; cn: string; draw: (g: G, t: number) => void }

const PROPS: PropDef[] = [
  {
    id: 'sign',
    cn: '警示牌（三角 + 感叹号）',
    draw: (g) => {
      rr(g, -4, -60, 8, 60, 3)
      paint(g, '#8a8f98')
      g.beginPath()
      g.moveTo(0, -112)
      g.lineTo(38, -50)
      g.lineTo(-38, -50)
      g.closePath()
      paint(g, '#ffd23f', 3.5)
      rr(g, -3.5, -96, 7, 26, 3)
      paint(g, O2_INK, 0)
      disc(g, 0, -62, 4.5, O2_INK, 0)
    }
  },
  {
    id: 'rope',
    cn: '一卷绳子',
    draw: (g) => {
      for (let i = 0; i < 3; i += 1) {
        g.beginPath()
        g.ellipse(0, -22 - i * 9, 34 - i * 3, 14, 0, 0, Math.PI * 2)
        paint(g, i % 2 ? '#d9a35a' : '#c8913f', 3)
      }
      g.beginPath()
      g.moveTo(28, -26)
      g.quadraticCurveTo(52, -10, 46, 0)
      g.lineWidth = 7
      g.strokeStyle = '#c8913f'
      g.stroke()
    }
  },
  {
    id: 'pole',
    cn: '竹竿',
    draw: (g) => {
      g.save()
      g.rotate(-0.35)
      rr(g, -6, -170, 12, 170, 5)
      paint(g, '#9bc46a', 3)
      for (let y = -150; y < -10; y += 38) {
        g.beginPath()
        g.moveTo(-6, y)
        g.lineTo(6, y)
        g.lineWidth = 3
        g.strokeStyle = O2_INK
        g.stroke()
      }
      g.restore()
    }
  },
  {
    id: 'phone',
    cn: '手机（打 120）',
    draw: (g, t) => {
      g.save()
      g.translate(0, -60 + Math.sin(t * 20) * 1.5)
      g.rotate(Math.sin(t * 18) * 0.06)
      rr(g, -24, -42, 48, 84, 10)
      paint(g, '#2b2d42', 3.5)
      rr(g, -18, -34, 36, 62, 5)
      paint(g, '#5ed1a8', 0)
      g.fillStyle = '#ffffff'
      g.font = 'bold 18px sans-serif'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText('120', 0, -4)
      g.restore()
    }
  },
  {
    id: 'ambulance',
    cn: '救护车',
    draw: (g, t) => {
      rr(g, -70, -66, 140, 52, 10)
      paint(g, '#ffffff', 3.5)
      rr(g, 30, -88, 40, 26, 6)
      paint(g, '#ffffff', 3)
      rr(g, -40, -74, 30, 10, 3)
      paint(g, Math.floor(t * 4) % 2 ? '#e8573a' : '#4f8fd8', 2)
      rr(g, -12, -56, 8, 30, 1)
      paint(g, '#e8573a', 0)
      rr(g, -23, -45, 30, 8, 1)
      paint(g, '#e8573a', 0)
      disc(g, -40, -12, 13, '#2b2d42', 3)
      disc(g, 42, -12, 13, '#2b2d42', 3)
    }
  },
  {
    id: 'pill',
    cn: '药片 / 胶囊',
    draw: (g) => {
      g.save()
      g.translate(0, -30)
      g.rotate(-0.5)
      rr(g, -40, -16, 80, 32, 16)
      paint(g, '#ffffff', 3)
      g.save()
      rr(g, -40, -16, 80, 32, 16)
      g.clip()
      g.fillStyle = '#e8573a'
      g.fillRect(0, -16, 40, 32)
      g.restore()
      rr(g, -40, -16, 80, 32, 16)
      paint(g, 'rgba(0,0,0,0)', 3)
      g.restore()
    }
  },
  {
    id: 'ice',
    cn: '冰块 / 冰面',
    draw: (g) => {
      g.beginPath()
      g.moveTo(-40, -6)
      g.lineTo(-30, -66)
      g.lineTo(26, -76)
      g.lineTo(44, -18)
      g.closePath()
      paint(g, '#bfe6f7', 3)
      g.beginPath()
      g.moveTo(-18, -52)
      g.lineTo(6, -58)
      g.lineWidth = 5
      g.strokeStyle = '#ffffff'
      g.stroke()
    }
  },
  {
    id: 'fire',
    cn: '火苗',
    draw: (g, t) => {
      const f = (s: number, col: string, ph: number): void => {
        const w = Math.sin(t * 9 + ph) * 6
        g.beginPath()
        g.moveTo(0, 0)
        g.bezierCurveTo(-40 * s, -10 * s, -30 * s, -60 * s, w, -100 * s)
        g.bezierCurveTo(30 * s, -60 * s, 40 * s, -10 * s, 0, 0)
        paint(g, col, s > 0.7 ? 3 : 0)
      }
      f(1, '#f08a3a', 0)
      f(0.65, '#ffd23f', 1.4)
      f(0.32, '#fff6df', 2.6)
    }
  },
  {
    id: 'bee',
    cn: '马蜂 / 蜜蜂',
    draw: (g, t) => {
      g.save()
      g.translate(0, -70 + Math.sin(t * 6) * 8)
      const flap = Math.sin(t * 60) * 0.5
      g.save()
      g.rotate(-0.4 + flap)
      g.beginPath()
      g.ellipse(-4, -18, 10, 18, -0.3, 0, Math.PI * 2)
      paint(g, 'rgba(255,255,255,0.85)', 2.5)
      g.restore()
      g.beginPath()
      g.ellipse(0, 0, 28, 18, 0, 0, Math.PI * 2)
      paint(g, '#ffd23f', 3)
      g.save()
      g.beginPath()
      g.ellipse(0, 0, 28, 18, 0, 0, Math.PI * 2)
      g.clip()
      g.fillStyle = O2_INK
      g.fillRect(-12, -20, 7, 40)
      g.fillRect(4, -20, 7, 40)
      g.restore()
      g.beginPath()
      g.moveTo(-28, 0)
      g.lineTo(-40, 3)
      g.lineWidth = 3
      g.strokeStyle = O2_INK
      g.stroke()
      disc(g, 18, -4, 3.5, O2_INK, 0)
      g.restore()
    }
  },
  {
    id: 'hive',
    cn: '马蜂窝',
    draw: (g) => {
      rr(g, -4, -150, 8, 40, 2)
      paint(g, '#7a5232', 2)
      for (let i = 0; i < 4; i += 1) {
        g.beginPath()
        g.ellipse(0, -100 + i * 18, 34 - Math.abs(i - 1.5) * 6, 12, 0, 0, Math.PI * 2)
        paint(g, i % 2 ? '#d9b26a' : '#c99b4d', 2.6)
      }
      disc(g, 0, -40, 8, O2_INK, 0)
    }
  },
  {
    id: 'gum',
    cn: '口香糖',
    draw: (g) => {
      rr(g, -36, -40, 72, 28, 8)
      paint(g, '#ff8fb8', 3)
      rr(g, -30, -34, 26, 16, 4)
      paint(g, '#ffd1e3', 0)
    }
  },
  {
    id: 'battery',
    cn: '纽扣电池 / 电池',
    draw: (g) => {
      rr(g, -20, -86, 40, 80, 8)
      paint(g, '#4f8fd8', 3)
      rr(g, -9, -96, 18, 10, 3)
      paint(g, '#c9ced6', 2.5)
      g.fillStyle = '#ffffff'
      g.font = 'bold 30px sans-serif'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText('+', 0, -60)
    }
  },
  {
    id: 'plug',
    cn: '插头 / 插座（触电）',
    draw: (g, t) => {
      rr(g, -30, -80, 60, 60, 12)
      paint(g, '#f4f4f0', 3)
      disc(g, -11, -50, 6, O2_INK, 0)
      disc(g, 11, -50, 6, O2_INK, 0)
      if (Math.floor(t * 6) % 2 === 0) {
        g.beginPath()
        g.moveTo(34, -90)
        g.lineTo(48, -70)
        g.lineTo(38, -70)
        g.lineTo(54, -46)
        g.lineWidth = 4
        g.strokeStyle = '#ffd23f'
        g.stroke()
      }
    }
  },
  {
    id: 'bottle',
    cn: '瓶子（药水 / 农药 / 酒）',
    draw: (g) => {
      g.beginPath()
      g.moveTo(-10, -100)
      g.lineTo(10, -100)
      g.lineTo(10, -78)
      g.quadraticCurveTo(30, -70, 30, -50)
      g.lineTo(30, -6)
      g.lineTo(-30, -6)
      g.lineTo(-30, -50)
      g.quadraticCurveTo(-30, -70, -10, -78)
      g.closePath()
      paint(g, '#8fd3c7', 3)
      rr(g, -30, -50, 60, 26, 2)
      paint(g, '#fff6df', 2.5)
      rr(g, -12, -112, 24, 14, 3)
      paint(g, '#e8573a', 2.5)
    }
  },
  {
    id: 'mask',
    cn: '口罩 / 防毒面具',
    draw: (g) => {
      g.beginPath()
      g.moveTo(-40, -70)
      g.quadraticCurveTo(0, -84, 40, -70)
      g.quadraticCurveTo(44, -30, 0, -20)
      g.quadraticCurveTo(-44, -30, -40, -70)
      paint(g, '#cfe8ff', 3)
      for (const y of [-60, -48, -36]) {
        g.beginPath()
        g.moveTo(-30, y)
        g.lineTo(30, y)
        g.lineWidth = 2
        g.strokeStyle = '#8fb3d9'
        g.stroke()
      }
    }
  },
  {
    id: 'ladder',
    cn: '梯子',
    draw: (g) => {
      for (const x of [-22, 22]) {
        rr(g, x - 4, -170, 8, 170, 3)
        paint(g, '#c8913f', 2.5)
      }
      for (let y = -150; y < 0; y += 30) {
        rr(g, -22, y, 44, 6, 2)
        paint(g, '#d9a35a', 2)
      }
    }
  },
  {
    id: 'bucket',
    cn: '水桶',
    draw: (g) => {
      g.beginPath()
      g.moveTo(-34, -70)
      g.lineTo(34, -70)
      g.lineTo(26, 0)
      g.lineTo(-26, 0)
      g.closePath()
      paint(g, '#8a8f98', 3)
      g.beginPath()
      g.ellipse(0, -70, 34, 8, 0, 0, Math.PI * 2)
      paint(g, '#5aa8e0', 3)
      g.beginPath()
      g.arc(0, -70, 36, Math.PI, Math.PI * 2)
      g.lineWidth = 3
      g.strokeStyle = O2_INK
      g.stroke()
    }
  },
  {
    id: 'firstaid',
    cn: '急救箱',
    draw: (g) => {
      rr(g, -46, -70, 92, 64, 10)
      paint(g, '#ffffff', 3.5)
      rr(g, -16, -94, 32, 18, 6)
      paint(g, 'rgba(0,0,0,0)', 3.5)
      rr(g, -7, -58, 14, 40, 2)
      paint(g, '#e8573a', 0)
      rr(g, -20, -45, 40, 14, 2)
      paint(g, '#e8573a', 0)
    }
  },
  {
    id: 'mushroom',
    cn: '蘑菇（毒蘑菇）',
    draw: (g) => {
      rr(g, -13, -56, 26, 56, 10)
      paint(g, '#fff6df', 3)
      g.beginPath()
      g.moveTo(-50, -50)
      g.quadraticCurveTo(-46, -110, 0, -110)
      g.quadraticCurveTo(46, -110, 50, -50)
      g.closePath()
      paint(g, '#e8573a', 3)
      for (const [x, y, r] of [[-22, -78, 8], [12, -92, 7], [26, -66, 6]] as const) disc(g, x, y, r, '#ffffff', 0)
    }
  }
]

export const O2_PROPS: ReadonlyArray<{ id: string; cn: string }> = PROPS.map((p) => ({ id: p.id, cn: p.cn }))
const PROP_BY = new Map(PROPS.map((p) => [p.id, p]))

export function drawProp(g: G, id: string, t: number): boolean {
  const p = PROP_BY.get(id)
  if (!p) return false
  p.draw(g, t)
  return true
}

// ── 分子球棍（假 3D：原子坐标绕竖轴转，再投到平面上） ────────────────

type Atom = { e: 'C' | 'H' | 'O' | 'N' | 'S'; x: number; y: number; z: number }
const ATOM_COLOR: Record<Atom['e'], string> = { C: '#4a4f57', H: '#f4f4f0', O: '#e8573a', N: '#4f8fd8', S: '#ffd23f' }
const ATOM_R: Record<Atom['e'], number> = { C: 17, H: 11, O: 17, N: 17, S: 21 }

const MOLS: Record<string, { cn: string; formula: string; atoms: Atom[]; bonds: Array<[number, number, number?]> }> = {
  h2s: { cn: '硫化氢', formula: 'H₂S', atoms: [{ e: 'S', x: 0, y: 0, z: 0 }, { e: 'H', x: -30, y: 24, z: 6 }, { e: 'H', x: 30, y: 24, z: -6 }], bonds: [[0, 1], [0, 2]] },
  ch4: {
    cn: '甲烷',
    formula: 'CH₄',
    atoms: [{ e: 'C', x: 0, y: 0, z: 0 }, { e: 'H', x: 0, y: -38, z: 0 }, { e: 'H', x: 34, y: 13, z: 14 }, { e: 'H', x: -24, y: 13, z: 28 }, { e: 'H', x: -10, y: 13, z: -36 }],
    bonds: [[0, 1], [0, 2], [0, 3], [0, 4]]
  },
  nh3: {
    cn: '氨气',
    formula: 'NH₃',
    atoms: [{ e: 'N', x: 0, y: -6, z: 0 }, { e: 'H', x: 34, y: 18, z: 0 }, { e: 'H', x: -17, y: 18, z: 30 }, { e: 'H', x: -17, y: 18, z: -30 }],
    bonds: [[0, 1], [0, 2], [0, 3]]
  },
  co2: { cn: '二氧化碳', formula: 'CO₂', atoms: [{ e: 'C', x: 0, y: 0, z: 0 }, { e: 'O', x: -44, y: 0, z: 0 }, { e: 'O', x: 44, y: 0, z: 0 }], bonds: [[0, 1, 2], [0, 2, 2]] },
  co: { cn: '一氧化碳', formula: 'CO', atoms: [{ e: 'C', x: -22, y: 0, z: 0 }, { e: 'O', x: 22, y: 0, z: 0 }], bonds: [[0, 1, 3]] },
  o2: { cn: '氧气', formula: 'O₂', atoms: [{ e: 'O', x: -22, y: 0, z: 0 }, { e: 'O', x: 22, y: 0, z: 0 }], bonds: [[0, 1, 2]] },
  h2o: { cn: '水', formula: 'H₂O', atoms: [{ e: 'O', x: 0, y: 0, z: 0 }, { e: 'H', x: -32, y: 22, z: 0 }, { e: 'H', x: 32, y: 22, z: 0 }], bonds: [[0, 1], [0, 2]] }
}

export const O2_MOLS: ReadonlyArray<{ id: string; cn: string; formula: string }> = Object.entries(MOLS).map(([id, m]) => ({ id, cn: m.cn, formula: m.formula }))

/** 画一个分子（原点 = 分子中心，大约 100 单位宽）；ang = 绕竖轴转的角度 */
export function drawMol(g: G, id: string, ang: number, font: string): void {
  const m = MOLS[id]
  if (!m) return
  const c = Math.cos(ang)
  const s = Math.sin(ang)
  const pts = m.atoms.map((a) => ({ e: a.e, x: a.x * c + a.z * s, y: a.y, z: -a.x * s + a.z * c }))
  // 键先画（在原子后面）
  for (const [a, b, n] of m.bonds) {
    const A = pts[a]
    const B = pts[b]
    if (!A || !B) continue
    const k = n ?? 1
    const dx = B.x - A.x
    const dy = B.y - A.y
    const len = Math.hypot(dx, dy) || 1
    const nx = -dy / len
    const ny = dx / len
    for (let i = 0; i < k; i += 1) {
      const off = (i - (k - 1) / 2) * 7
      g.beginPath()
      g.moveTo(A.x + nx * off, A.y + ny * off)
      g.lineTo(B.x + nx * off, B.y + ny * off)
      g.lineCap = 'round'
      g.lineWidth = 9
      g.strokeStyle = O2_INK
      g.stroke()
      g.lineWidth = 4.5
      g.strokeStyle = '#d8d2c4'
      g.stroke()
    }
  }
  // 远的原子先画
  for (const a of [...pts].sort((p, q) => p.z - q.z)) {
    const r = ATOM_R[a.e] * (1 + a.z / 400)
    disc(g, a.x, a.y, r, ATOM_COLOR[a.e], 3)
    disc(g, a.x - r * 0.32, a.y - r * 0.34, r * 0.28, 'rgba(255,255,255,0.55)', 0)
  }
  g.font = font
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.lineWidth = 6
  g.lineJoin = 'round'
  g.strokeStyle = O2_INK
  g.strokeText(m.formula, 0, 62)
  g.fillStyle = '#ffffff'
  g.fillText(m.formula, 0, 62)
}

// ── 放大镜里的器官（原点 = 圆心，半径 100 单位以内） ──────────────────

type OrganDef = { id: string; cn: string; bg: string; draw: (g: G, t: number) => void }

const ORGANS: OrganDef[] = [
  {
    id: 'lung',
    cn: '肺',
    bg: '#ffe1dc',
    draw: (g, t) => {
      const b = 1 + Math.sin(t * 2.4) * 0.05
      rr(g, -8, -78, 16, 50, 6)
      paint(g, '#f4f4f0', 3)
      for (const side of [-1, 1]) {
        g.save()
        g.scale(side * b, b)
        g.beginPath()
        g.moveTo(10, -36)
        g.bezierCurveTo(70, -70, 74, 40, 62, 62)
        g.quadraticCurveTo(30, 74, 12, 50)
        g.closePath()
        paint(g, '#f28b8b', 3)
        g.beginPath()
        g.moveTo(10, -30)
        g.quadraticCurveTo(30, 0, 40, 30)
        g.moveTo(24, 0)
        g.lineTo(50, 4)
        g.lineWidth = 2.5
        g.strokeStyle = '#c4503f'
        g.stroke()
        g.restore()
      }
    }
  },
  {
    id: 'heart',
    cn: '心脏',
    bg: '#ffe1dc',
    draw: (g, t) => {
      const beat = Math.pow(Math.max(0, Math.sin(t * 7.5)), 6)
      const s = 1 + beat * 0.12
      g.save()
      g.scale(s, s)
      g.beginPath()
      g.moveTo(0, 62)
      g.bezierCurveTo(-90, 0, -50, -70, 0, -34)
      g.bezierCurveTo(50, -70, 90, 0, 0, 62)
      paint(g, '#e8573a', 3.5)
      g.beginPath()
      g.ellipse(-24, -18, 12, 18, -0.5, 0, Math.PI * 2)
      paint(g, 'rgba(255,255,255,0.35)', 0)
      g.restore()
    }
  },
  {
    id: 'brain',
    cn: '大脑',
    bg: '#efe3ff',
    draw: (g, t) => {
      g.beginPath()
      g.ellipse(0, 0, 72, 54, 0, 0, Math.PI * 2)
      paint(g, '#f6a5c0', 3.5)
      g.lineWidth = 3
      g.strokeStyle = '#c45a84'
      for (let i = 0; i < 5; i += 1) {
        g.beginPath()
        const y = -36 + i * 18
        g.moveTo(-56, y)
        for (let x = -56; x <= 56; x += 14) g.quadraticCurveTo(x + 7, y + (i % 2 ? 8 : -8), x + 14, y)
        g.stroke()
      }
      g.beginPath()
      g.moveTo(0, -54)
      g.lineTo(0, 54)
      g.stroke()
      // 晕：头顶转圈的小星星
      for (let i = 0; i < 3; i += 1) {
        const a = t * 3 + (i * Math.PI * 2) / 3
        disc(g, Math.cos(a) * 60, -70 + Math.sin(a) * 10, 6, '#ffd23f', 2)
      }
    }
  },
  {
    id: 'stomach',
    cn: '胃',
    bg: '#fff1d6',
    draw: (g, t) => {
      g.beginPath()
      g.moveTo(-30, -70)
      g.bezierCurveTo(-34, -20, 70, -60, 62, 20)
      g.bezierCurveTo(56, 74, -50, 70, -46, 30)
      g.bezierCurveTo(-44, 0, -6, 10, -10, -70)
      g.closePath()
      paint(g, '#f6a07a', 3.5)
      // 胃里的东西：晃一晃
      for (let i = 0; i < 4; i += 1) disc(g, -10 + i * 16, 30 + Math.sin(t * 3 + i) * 4, 7, i % 2 ? '#ff8fb8' : '#bfe08a', 2)
    }
  },
  {
    id: 'blood',
    cn: '血液（红细胞）',
    bg: '#ffe1dc',
    draw: (g, t) => {
      for (let i = 0; i < 7; i += 1) {
        const x = (((hash(i, 1) * 220 + t * 40) % 220) - 110) * 0.9
        const y = (hash(i, 2) - 0.5) * 140
        g.save()
        g.translate(x, y)
        g.rotate(hash(i, 3) * 3 + t * 0.6)
        g.beginPath()
        g.ellipse(0, 0, 26, 18, 0, 0, Math.PI * 2)
        paint(g, '#e8573a', 3)
        g.beginPath()
        g.ellipse(0, 0, 11, 7, 0, 0, Math.PI * 2)
        paint(g, '#c4503f', 0)
        g.restore()
      }
    }
  },
  {
    id: 'skin',
    cn: '皮肤（红肿）',
    bg: '#fff1d6',
    draw: (g, t) => {
      rr(g, -100, -10, 200, 110, 0)
      paint(g, '#f5c9a0', 0)
      rr(g, -100, 30, 200, 70, 0)
      paint(g, '#f2a38a', 0)
      const s = 1 + Math.sin(t * 3) * 0.06
      g.beginPath()
      g.ellipse(0, -10, 54 * s, 30 * s, 0, Math.PI, Math.PI * 2)
      paint(g, '#f28b8b', 3)
      disc(g, 0, -30, 6, '#c4503f', 0)
    }
  },
  {
    id: 'nose',
    cn: '鼻子（闻到）',
    bg: '#eaf6ff',
    draw: (g, t) => {
      g.beginPath()
      g.moveTo(-20, -70)
      g.quadraticCurveTo(-16, 10, -46, 36)
      g.quadraticCurveTo(-10, 60, 30, 40)
      g.quadraticCurveTo(12, 20, 14, -70)
      paint(g, '#f5c9a0', 3.5)
      for (let i = 0; i < 3; i += 1) {
        const y = 70 - ((t * 50 + i * 24) % 70)
        g.beginPath()
        g.moveTo(40 + i * 14, y + 20)
        g.quadraticCurveTo(52 + i * 14, y + 10, 40 + i * 14, y)
        g.lineWidth = 4
        g.strokeStyle = '#7fb85a'
        g.stroke()
      }
    }
  },
  {
    id: 'cell',
    cn: '细胞',
    bg: '#e4f6e4',
    draw: (g, t) => {
      g.beginPath()
      for (let i = 0; i <= 40; i += 1) {
        const a = (i / 40) * Math.PI * 2
        const r = 72 + Math.sin(a * 5 + t * 2) * 5
        if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r)
        else g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      }
      g.closePath()
      paint(g, '#bfe08a', 3.5)
      disc(g, 8, -6, 24, '#9a6fd8', 3)
      disc(g, -36, 26, 8, '#5bb85c', 2)
      disc(g, 34, 34, 6, '#5bb85c', 2)
    }
  }
]

export const O2_ORGANS: ReadonlyArray<{ id: string; cn: string }> = ORGANS.map((o) => ({ id: o.id, cn: o.cn }))
const ORGAN_BY = new Map(ORGANS.map((o) => [o.id, o]))

export function organBg(id: string): string {
  return ORGAN_BY.get(id)?.bg ?? '#fff6df'
}

export function drawOrgan(g: G, id: string, t: number): boolean {
  const o = ORGAN_BY.get(id)
  if (!o) return false
  o.draw(g, t)
  return true
}

/** 细菌（原点 = 中心，半径 ~22） */
export function drawGerm(g: G, t: number, i: number): void {
  const col = ['#7fbf4d', '#9a6fd8', '#5bb8a8'][i % 3] as string
  g.beginPath()
  for (let k = 0; k <= 24; k += 1) {
    const a = (k / 24) * Math.PI * 2
    const r = 20 + Math.sin(a * 6 + t * 5 + i) * 3
    if (k === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  g.closePath()
  paint(g, col, 2.6)
  for (let k = 0; k < 6; k += 1) {
    const a = (k / 6) * Math.PI * 2 + t
    g.beginPath()
    g.moveTo(Math.cos(a) * 22, Math.sin(a) * 22)
    g.lineTo(Math.cos(a) * 30, Math.sin(a) * 30)
    g.lineWidth = 2.6
    g.strokeStyle = O2_INK
    g.stroke()
  }
  disc(g, -6, -3, 5, '#ffffff', 2)
  disc(g, 7, -3, 5, '#ffffff', 2)
  disc(g, -5, -2, 2, O2_INK, 0)
  disc(g, 8, -2, 2, O2_INK, 0)
}

/** 苍蝇（原点 = 中心） */
export function drawFly(g: G, t: number): void {
  const flap = Math.sin(t * 70) * 0.6
  g.save()
  g.rotate(-0.5 + flap)
  g.beginPath()
  g.ellipse(-2, -9, 6, 10, 0, 0, Math.PI * 2)
  paint(g, 'rgba(220,235,255,0.85)', 1.8)
  g.restore()
  g.beginPath()
  g.ellipse(0, 0, 11, 7, 0, 0, Math.PI * 2)
  paint(g, '#3b3f4a', 2)
  disc(g, 9, -2, 3.5, '#c4503f', 0)
}
