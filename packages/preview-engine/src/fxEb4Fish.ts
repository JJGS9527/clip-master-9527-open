/**
 * 视频效果「插画叙事」第一种剪辑风格「说话的鱼」（fx-eb4-fish）—— 给不出镜的视频（只有配音 / 旁白）用。
 *
 * 照参考图（白色纹理纸上一条蓝色网点版画的三文鱼）程序画一条鱼：
 * - 鱼身、鱼鳍、尾巴、下颌分成几块，各自先画成「墨的浓淡」，再按浓淡撒成网点（像丝网 / riso 印出来的颗粒），蓝墨正片叠底印在纸上；
 * - 下颌绕着嘴角转：按字幕一个字一个音节地一张一合（标点处闭嘴，一句说完闭上），所以配音的字幕就是口型；
 * - 尾巴、胸鳍一直轻轻摆；鱼不在画面里游：换姿势时旧的往头朝的方向飞出画面、新的从尾巴那边飞进来停到位（片头飞进、片尾飞出），飞的时候尾巴摆得快。
 *
 * 版面：鱼、字幕、内容区（素材 / MG / 关键词 / 标题）各占一块，互不重叠。
 * - 横着（top / mid / midup / bottom）：字幕一行紧贴在鱼的上面或下面（鱼在顶部 → 字幕在下；鱼在底部 → 字幕在上；鱼在中间上下都行），其余空白是内容区；
 * - 竖着（arc / sides / left / right，鱼头朝上站在下方）：字幕是鱼头顶上的一道弧，或者在鱼的左右两侧（一句拆成左右两半，或只放一侧）；上方是内容区。
 * - tilt 斜着游：鱼斜着横过画面下部，字幕一行沿鱼背斜排；corner 角落小鱼：字幕在嘴前的对话气泡里，画面大半是内容区；
 *   peek 探头特写：很大的鱼只露前半身从一侧探进来；hang 倒挂：头朝下从顶上挂下来，字幕是头下面的一道弧（layoutMore）。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { boolParam, numParam as wnum, strParam as wstr, type MotionParamDef, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { easeBack, easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { rand } from './fxEb3c'
import { withCards } from './fxEb3Cards'
import { trySubFx } from './fxEb3Subs'
import { B, C, I, R, Sel, T, clamp, clamp01, frameOf, hash, markup, pictOf, sec, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

const SLOTS = 6
const slotKey = (k: number): string => (k ? `img${k + 1}` : 'img')
const POSES = ['top', 'mid', 'midup', 'bottom', 'arc', 'sides', 'left', 'right', 'tilt', 'corner', 'peek', 'hang'] as const
type PoseName = (typeof POSES)[number]
/** 只在用到某个姿势时才起作用的参数：姿势表或自动顺序里写了它才显示 */
const usesPose = (p: PoseName): Pick<MotionParamDef, 'whenAny'> => ({ whenAny: [{ key: 'poses', has: p }, { key: 'cycle', has: p }] })

export const EB4FISH_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb4-fish',
    name: '说话的鱼（整片，不出镜视频用：纸上一条蓝色网点版画的鱼，嘴巴跟着字幕一张一合；横着时字幕紧贴鱼的上 / 下，竖着时字幕在鱼头顶的弧上或鱼的两侧；其余空白放素材 / MG / 关键词 / 标题，互不重叠）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T(
        'poses',
        '姿势表（「秒 姿势」用 | 分隔；姿势：top 横在顶部 / mid 横在中间（字幕在下）/ midup 横在中间（字幕在上）/ bottom 横在底部 / arc 竖着、字幕在头顶弧上 / sides 竖着、字幕在两侧 / left / right 竖着、字幕只在一侧 / tilt 斜着游、字幕沿鱼背斜排 / corner 角落小鱼、字幕在对话气泡里 / peek 探头特写（只露前半身）/ hang 头朝下倒挂、字幕在头下的弧上。空 = 按 cycle 隔 every 秒换）',
        ''
      ),
      T('cycle', '自动换姿势的顺序（逗号分隔，姿势名同上）', 'bottom,arc,top,sides,mid'),
      sec(R('every', '自动换姿势的间隔', 'anim', 2, 30, 0.1, 6)),
      sec(R('swim', '换姿势用时（前一半旧姿势飞出画面，后一半新姿势飞进来）', 'anim', 0.3, 3, 0.01, 1.1)),
      T(
        'cards',
        '内容区（「秒 内容」用 | 分隔；@ / @2 = 素材，@1+2 = 几张素材并排，#文字 = 标题卡，其他文字 = 关键词卡（/ 换行）；信息卡：%93%/说明 大数字、>a/b/c 清单、"金句、=左/右 对比。没写 @ 时素材按起点自动出，起点相差 0.5 秒以内的几张并排）',
        ''
      ),
      T('title', '没有内容时内容区里的标题（/ 换行）', '鱼说'),
      T('label', '标题旁边的小字（像参考图的 After）', 'After'),
      Sel('face', '鱼头朝向（横着时）', 'look', 'left', [
        ['left', '朝左'],
        ['right', '朝右']
      ]),
      Sel('mtone', '素材怎么印', 'look', 'color', [
        ['color', '原色 + 蓝框'],
        ['duo', '蓝色单色（像 riso 印的）']
      ]),
      C('ink', '墨色（鱼、字）', '#2747a8'),
      C('accent', '强调色（**词**、关键词下划线）', '#e8573c'),
      C('paper', '纸色', '#f3f2ee'),
      R('grain', '纸纹', 'look', 0, 1, 0.01, 0.55),
      R('mouth', '嘴张多大', 'look', 0, 1.5, 0.01, 1),
      R('subSize', '字幕字号（占短边）', 'look', 0.03, 0.09, 0.001, 0.056),
      B('subs', '字幕跟着鱼排（收时间线上的字幕；嘴巴也按它动）', 'look', true),
      { ...R('tiltDeg', '斜游：鱼身倾斜角度', 'look', 5, 35, 1, 16, '°'), ...usesPose('tilt') },
      { ...R('cornerSize', '角落小鱼：鱼身长（占短边）', 'look', 0.35, 0.9, 0.01, 0.6), ...usesPose('corner') },
      {
        ...Sel('cornerAt', '角落小鱼：放在上角还是下角（左右按鱼头朝向，头朝画面里）', 'look', 'bottom', [
          ['bottom', '下角'],
          ['top', '上角']
        ]),
        ...usesPose('corner')
      },
      { ...C('bubbleFill', '对话气泡底色', '#fbfaf6'), ...usesPose('corner') },
      { ...R('bubbleLine', '对话气泡描边粗细（0 = 不描边）', 'look', 0, 3, 0.05, 1), ...usesPose('corner') },
      { ...R('bubbleRound', '对话气泡圆角', 'look', 0, 1, 0.01, 0.45), ...usesPose('corner') },
      { ...R('peekSize', '探头特写：鱼有多大（身长占短边）', 'look', 1.1, 2.4, 0.01, 1.6), ...usesPose('peek') },
      { ...R('peekShow', '探头特写：露出多少身长', 'look', 0.35, 0.8, 0.01, 0.55), ...usesPose('peek') },
      ...Array.from({ length: SLOTS }, (_, i) => I(slotKey(i), `素材 ${i + 1}（进内容区，按素材起点）`)),
      sec(R('hold', '一张素材 / 一个关键词最多停多久', 'anim', 0.8, 12, 0.01, 3)),
      sec(R('inSec', '开场：鱼从画外飞进来（片尾最后一小段飞出去）', 'anim', 0, 3, 0.01, 1.2))
    ]
  }
]

export const EB4FISH_IDS: ReadonlySet<string> = new Set(EB4FISH_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }
type Pt = { x: number; y: number }

// ── 鱼的形状（沿身长 u ∈ [0,1]，竖向 v 以身长为单位，负 = 上） ─────────────────

const TOP: Array<[number, number]> = [
  [0, 0.004], [0.015, -0.03], [0.05, -0.066], [0.1, -0.098], [0.17, -0.122], [0.26, -0.138], [0.38, -0.146],
  [0.5, -0.138], [0.62, -0.115], [0.72, -0.088], [0.8, -0.064], [0.86, -0.05], [0.89, -0.05]
]
const BOT: Array<[number, number]> = [
  [0, 0.012], [0.025, 0.045], [0.07, 0.07], [0.14, 0.094], [0.24, 0.113], [0.36, 0.123], [0.48, 0.12],
  [0.6, 0.104], [0.7, 0.084], [0.78, 0.064], [0.85, 0.048], [0.89, 0.047]
]
/** 折线上取一点，段内用 Catmull-Rom 平滑 */
function prof(pts: Array<[number, number]>, u: number): number {
  if (u <= pts[0][0]) return pts[0][1]
  for (let i = 0; i < pts.length - 1; i += 1) {
    const [u0, y1] = pts[i]
    const [u1, y2] = pts[i + 1]
    if (u > u1) continue
    const y0 = pts[Math.max(0, i - 1)][1]
    const y3 = pts[Math.min(pts.length - 1, i + 2)][1]
    const t = (u - u0) / Math.max(1e-6, u1 - u0)
    const t2 = t * t
    const t3 = t2 * t
    return 0.5 * (2 * y1 + (-y0 + y2) * t + (2 * y0 - 5 * y1 + 4 * y2 - y3) * t2 + (-y0 + 3 * y1 - 3 * y2 + y3) * t3)
  }
  return pts[pts.length - 1][1]
}

/** 精灵图的尺寸：身长 SL 像素，左右留 PAD，上下按鳍的范围 */
const SL = 1200
const PAD = 30
const V0 = 0.26 // 中线到画布顶（身长单位）
const SW = SL * 1.03 + PAD * 2
const SH = SL * 0.47 + PAD * 2
const X = (u: number): number => PAD + u * SL
const Y = (v: number): number => PAD + (V0 + v) * SL
/** 几个转轴（精灵图像素） */
const HINGE: Pt = { x: X(0.098), y: Y(0.03) }
const TAILP: Pt = { x: X(0.86), y: Y(0) }
const PECP: Pt = { x: X(0.17), y: Y(0.066) }
/** 鱼身中心（摆位置用） */
const CENTER: Pt = { x: X(0.5), y: Y(-0.03) }

function bodyPath(): Path2D {
  const p = new Path2D()
  p.moveTo(X(0), Y(prof(TOP, 0)))
  for (let u = 0.005; u <= 0.89; u += 0.005) p.lineTo(X(u), Y(prof(TOP, u)))
  for (let u = 0.89; u >= 0; u -= 0.005) p.lineTo(X(u), Y(prof(BOT, u)))
  p.closePath()
  return p
}
/** 下颌：嘴线下面、贴着下巴轮廓的一块 */
function jawPath(): Path2D {
  const p = new Path2D()
  p.moveTo(X(0.004), Y(0.011))
  for (let u = 0.01; u <= 0.112; u += 0.004) p.lineTo(X(u), Y(prof(BOT, u) + 0.002))
  p.quadraticCurveTo(X(0.112), Y(0.05), HINGE.x, HINGE.y)
  p.quadraticCurveTo(X(0.05), Y(0.026), X(0.004), Y(0.011))
  p.closePath()
  return p
}
const poly = (pts: Array<[number, number]>): Path2D => {
  const p = new Path2D()
  pts.forEach(([u, v], i) => (i ? p.lineTo(X(u), Y(v)) : p.moveTo(X(u), Y(v))))
  p.closePath()
  return p
}
const TAIL: Array<[number, number]> = [[0.845, -0.05], [0.9, -0.1], [0.965, -0.175], [1.005, -0.17], [0.985, -0.1], [0.952, -0.012], [0.985, 0.09], [1.005, 0.17], [0.968, 0.18], [0.9, 0.11], [0.845, 0.048]]
const DORSAL: Array<[number, number]> = [[0.35, -0.144], [0.375, -0.2], [0.395, -0.245], [0.425, -0.24], [0.45, -0.19], [0.47, -0.138]]
const ADIPOSE: Array<[number, number]> = [[0.725, -0.085], [0.745, -0.112], [0.765, -0.112], [0.778, -0.078]]
const PELVIC: Array<[number, number]> = [[0.5, 0.118], [0.53, 0.155], [0.565, 0.175], [0.578, 0.15], [0.575, 0.108]]
const ANAL: Array<[number, number]> = [[0.67, 0.092], [0.695, 0.135], [0.725, 0.158], [0.765, 0.142], [0.775, 0.07]]
const PEC: Array<[number, number]> = [[0.16, 0.058], [0.2, 0.09], [0.25, 0.122], [0.285, 0.14], [0.27, 0.115], [0.22, 0.072], [0.185, 0.055]]

// ── 墨的浓淡 → 网点精灵 ─────────────────────────────────────────────

type Sprites = { body: HTMLCanvasElement; jaw: HTMLCanvasElement; tail: HTMLCanvasElement; pec: HTMLCanvasElement }
const spriteCache = new Map<string, Sprites>()

function canvasOf(): [HTMLCanvasElement, Ctx] {
  const cv = document.createElement('canvas')
  cv.width = Math.ceil(SW)
  cv.height = Math.ceil(SH)
  const g = cv.getContext('2d', { willReadFrequently: true }) as Ctx
  return [cv, g]
}
const ink = (g: Ctx, a: number): void => {
  g.fillStyle = `rgba(0,0,0,${clamp01(a)})`
  g.strokeStyle = `rgba(0,0,0,${clamp01(a)})`
}

/** 鳍：底色 + 从根部散开的鳍条 + 描边 */
function fin(g: Ctx, pts: Array<[number, number]>, root: [number, number], base: number, r: () => number): void {
  const p = poly(pts)
  ink(g, base)
  g.fill(p)
  g.save()
  g.clip(p)
  g.lineWidth = SL * 0.0022
  for (let i = 0; i < pts.length * 5; i += 1) {
    const tip = pts[Math.floor((i / (pts.length * 5)) * pts.length)]
    const nxt = pts[(Math.floor((i / (pts.length * 5)) * pts.length) + 1) % pts.length]
    const k = ((i % 5) + r()) / 5
    const tx = tip[0] + (nxt[0] - tip[0]) * k
    const ty = tip[1] + (nxt[1] - tip[1]) * k
    ink(g, 0.5 + r() * 0.3)
    g.beginPath()
    g.moveTo(X(root[0]), Y(root[1]))
    g.lineTo(X(tx), Y(ty))
    g.stroke()
  }
  g.restore()
  ink(g, 0.85)
  g.lineWidth = SL * 0.003
  g.stroke(p)
}

/** 浓淡（alpha）撒成网点：每个像素按浓度随机落一点墨，夹一点 3×3 的团块噪声（颗粒成簇，像丝网印） */
function stipple(src: HTMLCanvasElement, color: string, seed: number): HTMLCanvasElement {
  const [cv, g] = canvasOf()
  const w = cv.width
  const h = cv.height
  const sg = src.getContext('2d', { willReadFrequently: true }) as Ctx
  const d = sg.getImageData(0, 0, w, h).data
  const out = g.createImageData(w, h)
  const o = out.data
  const n = parseInt(color.replace('#', '').slice(0, 6), 16) || 0
  const cr = (n >> 16) & 255
  const cg = (n >> 8) & 255
  const cb = n & 255
  const r = rand(seed)
  const bw = Math.ceil(w / 3)
  const block = new Float32Array(bw * Math.ceil(h / 3))
  for (let i = 0; i < block.length; i += 1) block[i] = r()
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const p = (y * w + x) * 4
      const a = d[p + 3] / 255
      if (a <= 0.003) continue
      const nz = r() * 0.68 + block[Math.floor(y / 3) * bw + Math.floor(x / 3)] * 0.32
      // 浓度做一点伽马：中间调的网点更开（参考图的中间调颗粒感强）
      if (nz < Math.pow(a, 1.15)) {
        o[p] = cr
        o[p + 1] = cg
        o[p + 2] = cb
        o[p + 3] = 255
      }
    }
  }
  g.putImageData(out, 0, 0)
  return cv
}

function spritesOf(color: string): Sprites | null {
  if (typeof document === 'undefined') return null
  const hit = spriteCache.get(color)
  if (hit) return hit
  if (spriteCache.size > 3) spriteCache.clear()
  const r = rand(7)
  const body = bodyPath()
  const jaw = jawPath()

  // ── 鱼身（含背鳍 / 脂鳍 / 腹鳍 / 臀鳍，挖掉下颌） ──
  const [bc, bg] = canvasOf()
  fin(bg, DORSAL, [0.41, -0.13], 0.42, r)
  fin(bg, ADIPOSE, [0.75, -0.08], 0.5, r)
  fin(bg, PELVIC, [0.54, 0.11], 0.32, r)
  fin(bg, ANAL, [0.72, 0.085], 0.32, r)
  // 背深腹浅
  const gr = bg.createLinearGradient(0, Y(-0.15), 0, Y(0.125))
  gr.addColorStop(0, 'rgba(0,0,0,0.78)')
  gr.addColorStop(0.42, 'rgba(0,0,0,0.5)')
  gr.addColorStop(0.62, 'rgba(0,0,0,0.26)')
  gr.addColorStop(1, 'rgba(0,0,0,0.12)')
  bg.save()
  bg.clip(body)
  bg.fillStyle = 'rgba(255,255,255,1)'
  bg.globalCompositeOperation = 'destination-out'
  bg.fill(body) // 鳍压在身下的部分清掉（身子盖住鳍根）
  bg.globalCompositeOperation = 'source-over'
  bg.fillStyle = gr
  bg.fill(body)
  // 腮帮 / 腹侧亮一块
  bg.globalCompositeOperation = 'destination-out'
  const cheek = bg.createRadialGradient(X(0.1), Y(0.03), 0, X(0.1), Y(0.03), SL * 0.08)
  cheek.addColorStop(0, 'rgba(0,0,0,0.45)')
  cheek.addColorStop(1, 'rgba(0,0,0,0)')
  bg.fillStyle = cheek
  bg.fillRect(X(0), Y(-0.1), SL * 0.2, SL * 0.2)
  const belly = bg.createLinearGradient(0, Y(0.04), 0, Y(0.11))
  belly.addColorStop(0, 'rgba(0,0,0,0)')
  belly.addColorStop(1, 'rgba(0,0,0,0.25)')
  bg.fillStyle = belly
  bg.fillRect(X(0.15), Y(0.04), SL * 0.6, SL * 0.08)
  bg.globalCompositeOperation = 'source-over'
  // 鳞纹：很淡的斜交叉细线（版画的刻线感）
  bg.lineWidth = SL * 0.0012
  for (let i = -60; i < 120; i += 1) {
    ink(bg, 0.1)
    const x0 = X(i * 0.012)
    bg.beginPath()
    bg.moveTo(x0, Y(-0.16))
    bg.lineTo(x0 + SL * 0.18, Y(0.14))
    bg.stroke()
    bg.beginPath()
    bg.moveTo(x0 + SL * 0.18, Y(-0.16))
    bg.lineTo(x0, Y(0.14))
    bg.stroke()
  }
  // 斑点：上半身多、背上最多，头顶也有
  for (let i = 0; i < 230; i += 1) {
    const u = 0.06 + r() * 0.8
    const top = prof(TOP, u)
    const bot = prof(BOT, u)
    const k = Math.pow(r(), 1.7) * 0.8
    const v = top + (bot - top) * k
    const rr = SL * (0.0025 + r() * 0.0045)
    ink(bg, 0.85 + r() * 0.15)
    bg.beginPath()
    bg.ellipse(X(u), Y(v), rr * (1 + r() * 0.6), rr, r() * Math.PI, 0, Math.PI * 2)
    bg.fill()
  }
  // 侧线
  ink(bg, 0.42)
  bg.lineWidth = SL * 0.0022
  bg.beginPath()
  for (let u = 0.15; u <= 0.86; u += 0.01) {
    const v = prof(TOP, u) * 0.18 + Math.sin(u * 30) * 0.002
    if (u === 0.15) bg.moveTo(X(u), Y(v))
    else bg.lineTo(X(u), Y(v))
  }
  bg.stroke()
  // 鳃盖两道弧
  ink(bg, 0.85)
  bg.lineWidth = SL * 0.004
  bg.beginPath()
  bg.moveTo(X(0.118), Y(-0.085))
  bg.quadraticCurveTo(X(0.175), Y(-0.01), X(0.148), Y(0.09))
  bg.stroke()
  ink(bg, 0.55)
  bg.lineWidth = SL * 0.0025
  bg.beginPath()
  bg.moveTo(X(0.1), Y(-0.07))
  bg.quadraticCurveTo(X(0.148), Y(-0.005), X(0.125), Y(0.08))
  bg.stroke()
  // 身子边缘一圈暗（有圆鼓鼓的体积）
  ink(bg, 0.32)
  bg.lineWidth = SL * 0.03
  bg.stroke(body)
  bg.restore()
  // 嘴线（上颌下沿）、鼻孔、眼睛
  ink(bg, 0.9)
  bg.lineWidth = SL * 0.004
  bg.beginPath()
  bg.moveTo(X(0.004), Y(0.008))
  bg.quadraticCurveTo(X(0.05), Y(0.024), HINGE.x, HINGE.y)
  bg.stroke()
  ink(bg, 0.9)
  bg.beginPath()
  bg.ellipse(X(0.035), Y(-0.03), SL * 0.004, SL * 0.003, 0, 0, Math.PI * 2)
  bg.fill()
  const eye: Pt = { x: X(0.07), y: Y(-0.03) }
  ink(bg, 0.95)
  bg.lineWidth = SL * 0.0045
  bg.beginPath()
  bg.arc(eye.x, eye.y, SL * 0.017, 0, Math.PI * 2)
  bg.stroke()
  ink(bg, 0.55)
  bg.beginPath()
  bg.arc(eye.x, eye.y, SL * 0.013, 0, Math.PI * 2)
  bg.fill()
  ink(bg, 1)
  bg.beginPath()
  bg.arc(eye.x - SL * 0.002, eye.y, SL * 0.0075, 0, Math.PI * 2)
  bg.fill()
  bg.globalCompositeOperation = 'destination-out'
  bg.fillStyle = 'rgba(0,0,0,1)'
  bg.beginPath()
  bg.arc(eye.x - SL * 0.004, eye.y - SL * 0.004, SL * 0.0028, 0, Math.PI * 2)
  bg.fill()
  // 挖掉下颌（下颌单独一张，张嘴时露出嘴里）
  bg.fill(jaw)
  bg.globalCompositeOperation = 'source-over'
  // 外轮廓
  ink(bg, 0.88)
  bg.lineWidth = SL * 0.0035
  {
    // 只描上颌往后的轮廓（下颌那段由下颌自己描）
    const outline = new Path2D()
    outline.moveTo(X(0), Y(prof(TOP, 0)))
    for (let u = 0.005; u <= 0.89; u += 0.005) outline.lineTo(X(u), Y(prof(TOP, u)))
    outline.moveTo(X(0.89), Y(prof(BOT, 0.89)))
    for (let u = 0.89; u >= 0.11; u -= 0.005) outline.lineTo(X(u), Y(prof(BOT, u)))
    bg.stroke(outline)
  }

  // ── 下颌 ──
  const [jc, jg] = canvasOf()
  ink(jg, 0.3)
  jg.fill(jaw)
  jg.save()
  jg.clip(jaw)
  ink(jg, 0.5)
  jg.lineWidth = SL * 0.012
  jg.stroke(jaw)
  for (let i = 0; i < 14; i += 1) {
    ink(jg, 0.9)
    jg.beginPath()
    jg.arc(X(0.02 + r() * 0.08), Y(0.03 + r() * 0.03), SL * (0.002 + r() * 0.002), 0, Math.PI * 2)
    jg.fill()
  }
  jg.restore()
  // 下颌的轮廓只描在下颌里面：闭嘴时和上颌的嘴线 / 身子的轮廓不叠成两道
  jg.save()
  jg.clip(jaw)
  ink(jg, 0.9)
  jg.lineWidth = SL * 0.006
  jg.stroke(jaw)
  jg.restore()

  // ── 尾巴 ──
  const [tc, tg] = canvasOf()
  fin(tg, TAIL, [0.85, 0], 0.48, r)
  for (let i = 0; i < 22; i += 1) {
    ink(tg, 0.9)
    tg.beginPath()
    tg.arc(X(0.88 + r() * 0.09), Y((r() - 0.5) * 0.24), SL * (0.0025 + r() * 0.003), 0, Math.PI * 2)
    tg.fill()
  }
  // 尾柄接缝处身子盖住
  tg.save()
  tg.globalCompositeOperation = 'destination-out'
  tg.fillStyle = 'rgba(0,0,0,1)'
  tg.fill(body)
  tg.restore()

  // ── 胸鳍 ──
  const [pc, pg] = canvasOf()
  fin(pg, PEC, [0.175, 0.062], 0.4, r)

  const out: Sprites = { body: stipple(bc, color, 11), jaw: stipple(jc, color, 13), tail: stipple(tc, color, 17), pec: stipple(pc, color, 19) }
  spriteCache.set(color, out)
  return out
}

// ── 纸 ──────────────────────────────────────────────────────────────

let paperCv: HTMLCanvasElement | null = null
function paperTile(): HTMLCanvasElement | null {
  if (paperCv || typeof document === 'undefined') return paperCv
  const N = 320
  const cv = document.createElement('canvas')
  cv.width = N
  cv.height = N
  const g = cv.getContext('2d')
  if (!g) return null
  const img = g.createImageData(N, N)
  const r = rand(23)
  // 起伏的纸面：低频起伏 + 颗粒
  for (let y = 0; y < N; y += 1) {
    for (let x = 0; x < N; x += 1) {
      const lo = Math.sin(x * 0.07 + Math.sin(y * 0.05) * 2) * Math.sin(y * 0.06 + Math.sin(x * 0.04)) * 10
      const v = 245 + lo - r() * 22
      const p = (y * N + x) * 4
      img.data[p] = v
      img.data[p + 1] = v
      img.data[p + 2] = v
      img.data[p + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  for (let i = 0; i < 420; i += 1) {
    g.strokeStyle = r() > 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(120,120,125,0.12)'
    g.lineWidth = 0.6 + r()
    const x = r() * N
    const y = r() * N
    const a = r() * Math.PI
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + Math.cos(a) * (3 + r() * 9), y + Math.sin(a) * (3 + r() * 9))
    g.stroke()
  }
  paperCv = cv
  return cv
}

// ── 时间表：姿势 / 内容 ──────────────────────────────────────────────

type Shot = { t: number; pose: PoseName }
function posesOf(v: MotionValues, dur: number): Shot[] {
  const own: Shot[] = []
  for (const part of wstr(v, 'poses', '').split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+([a-z]+)$/i)
    const p = m?.[2].toLowerCase() as PoseName | undefined
    if (m && p && POSES.includes(p)) own.push({ t: parseFloat(m[1]), pose: p })
  }
  if (own.length) return own.sort((a, b) => a.t - b.t)
  // 逗号、顿号、空格都能分隔：按英文单词取，认不出的跳过
  const list = (wstr(v, 'cycle', 'bottom,arc,top,sides,mid').toLowerCase().match(/[a-z]+/g) ?? []).map((s) => s as PoseName).filter((s) => POSES.includes(s))
  const names: PoseName[] = list.length ? list : ['bottom']
  const every = clamp(wnum(v, 'every', 6), 1, 120)
  const out: Shot[] = []
  for (let x = 0, i = 0; x < dur - 1 || i === 0; x += every, i += 1) out.push({ t: x, pose: names[i % names.length] })
  return out
}

/** mats：素材位下标；nos：角上的编号（按出现先后的第几张） */
type Card = { t: number; end: number; kind: 'mat'; mats: number[]; nos?: number[] } | { t: number; end: number; kind: 'word' | 'title'; text: string }
function cardsOf(v: MotionValues, dur: number, hold: number, slotsOn: boolean[]): Card[] {
  const out: Card[] = []
  let anyMat = false
  for (const part of wstr(v, 'cards', '').split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+(.+)$/)
    if (!m) continue
    const t = parseFloat(m[1])
    const body = m[2].trim()
    if (/^@[\d+\s]*$/.test(body)) {
      anyMat = true
      const ns = body.slice(1).split('+').map((s) => parseInt(s, 10)).filter((n) => Number.isFinite(n))
      out.push({ t, end: 0, kind: 'mat', mats: ns.length ? ns.map((n) => clamp(n - 1, 0, SLOTS - 1)) : [-1] })
    } else if (body.startsWith('#') || body.startsWith('＃')) out.push({ t, end: 0, kind: 'title', text: body.slice(1).trim() })
    else out.push({ t, end: 0, kind: 'word', text: body })
  }
  const matAt = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const order = Array.from({ length: SLOTS }, (_, k) => k).filter((k) => slotsOn[k] && Number.isFinite(matAt[k])).sort((a, b) => matAt[a] - matAt[b])
  // @N = 按出现先后的第 N 张素材
  const byTime = [...order, ...Array.from({ length: SLOTS }, (_, k) => k).filter((k) => slotsOn[k] && !order.includes(k))]
  let next = 0
  for (const cd of out) if (cd.kind === 'mat') cd.mats = cd.mats.map((n) => (n < 0 ? (order[next++ % Math.max(1, order.length)] ?? 0) : (byTime[n] ?? n)))
  if (!anyMat) {
    let grp: number[] = []
    let gt = 0
    const flush = (): void => {
      if (grp.length) out.push({ t: Math.max(0, gt), end: 0, kind: 'mat', mats: grp })
      grp = []
    }
    for (const k of order) {
      // 起点相差 0.5 秒以内的几张算一组并排（编排工具同一步的几张素材隔 0.2 秒放）
      if (grp.length && matAt[k] - gt > 0.5) flush()
      if (!grp.length) gt = matAt[k]
      grp.push(k)
    }
    flush()
  }
  out.sort((a, b) => a.t - b.t)
  for (const cd of out) if (cd.kind === 'mat') cd.nos = cd.mats.map((k) => (byTime.indexOf(k) >= 0 ? byTime.indexOf(k) : k) + 1)
  out.forEach((cd, i) => (cd.end = Math.min(cd.t + hold, out[i + 1]?.t ?? Infinity, dur + 1)))
  return out
}

// ── 版面 ──────────────────────────────────────────────────────────────

/**
 * 字幕的几种排法：line 一行；arc 绕着鱼头的弧（down = 鱼头朝下，弧在头下面）；cols 两侧竖排；
 * rot 斜着的一行（中心 c、宽高 w×h、转 ang）；bubble 对话气泡（框 box，尖角指到 tip）。
 */
type SubLay =
  | { kind: 'line'; box: Box }
  | { kind: 'arc'; c: Pt; r: number; box: Box; down?: boolean }
  | { kind: 'cols'; cols: Box[] }
  | { kind: 'rot'; c: Pt; w: number; h: number; ang: number }
  | { kind: 'bubble'; box: Box; tip: Pt }
type Lay = { fish: { c: Pt; ang: number; s: number }; sub: SubLay; regions: Box[] }
/** 新姿势自己的参数（tilt / corner / peek） */
type PoseOpts = { tiltDeg: number; cornerSize: number; cornerTop: boolean; peekSize: number; peekShow: number }
const POSE_OPTS: PoseOpts = { tiltDeg: 16, cornerSize: 0.6, cornerTop: false, peekSize: 1.6, peekShow: 0.55 }

/** 鱼精灵里实际有画的那一块（身长方向 1.03 SL，高 0.45 SL） */
const FL = SL * 1.03
const FK = 0.45
/** 嘴（精灵图里的下颌尖，对话气泡的尖角 / 探头时的字幕对着它） */
const MOUTH: Pt = { x: X(0.01), y: Y(0.012) }
/** 精灵图上一点在屏幕上的位置（鱼不转时） */
const onScreen = (f: Lay['fish'], p: Pt, flip: boolean): Pt => ({ x: f.c.x + (p.x - CENTER.x) * f.s * (flip ? -1 : 1), y: f.c.y + (p.y - CENTER.y) * f.s })

/** 斜游 / 角落 / 探头 / 倒挂的版面；不是这几种返回 null */
function layoutMore(pose: PoseName, W: number, H: number, S: number, land: boolean, flip: boolean, subFs: number, lineK: number, o: PoseOpts): Lay | null {
  const M = S * 0.055
  const G = S * 0.03
  const lineH = subFs * lineK
  const keep = (rs: Box[]): Box[] => rs.filter((b) => b.w > S * 0.12 && b.h > S * 0.12)
  if (pose === 'tilt') {
    // 鱼斜着横过画面，头朝上方；字幕一行沿着鱼背、和鱼平行
    const th = (clamp(o.tiltDeg, 0, 60) * Math.PI) / 180
    const ang = flip ? -th : th
    const cos = Math.cos(th)
    const sin = Math.sin(th)
    const wb = land ? W * 0.52 : W - M * 2
    const hb = land ? H - M * 2 : H * 0.46
    // 鱼 + 字幕整块（L × (fh + lineH)）转过去以后的外框要放得进 wb × hb
    const L = Math.max(S * 0.3, Math.min((wb - lineH * sin) / (cos + FK * sin), (hb - lineH * cos) / (sin + FK * cos)))
    const fh = L * FK
    const bw = L * cos + (fh + lineH) * sin
    const bh = L * sin + (fh + lineH) * cos
    // 整块的中心：竖屏贴底、横屏贴左
    const gc: Pt = land ? { x: M + bw / 2, y: H / 2 } : { x: W / 2, y: H - M - bh / 2 }
    // 鱼背的方向（鱼自己的「上」转过去）
    const n: Pt = { x: Math.sin(ang), y: -Math.cos(ang) }
    const fc: Pt = { x: gc.x - n.x * lineH * 0.5, y: gc.y - n.y * lineH * 0.5 }
    const sc: Pt = { x: fc.x + n.x * (fh + lineH) * 0.5, y: fc.y + n.y * (fh + lineH) * 0.5 }
    const regions = land
      ? [{ x: gc.x + bw / 2 + G * 1.5, y: M, w: W - M - (gc.x + bw / 2 + G * 1.5), h: H - M * 2 }]
      : [{ x: M, y: M, w: W - M * 2, h: gc.y - bh / 2 - G - M }]
    return { fish: { c: fc, ang, s: L / FL }, sub: { kind: 'rot', c: sc, w: L * 0.92, h: lineH, ang }, regions: keep(regions) }
  }
  if (pose === 'corner') {
    // 鱼缩到一角，头朝画面里；字幕放进嘴前冒出来的对话气泡，其余大半是内容区
    const L = S * clamp(o.cornerSize, 0.2, 1.2)
    const fh = L * FK
    const s = L / FL
    const fy = o.cornerTop ? M + fh / 2 : H - M - fh / 2
    // 鱼头朝左（flip=false）就放右边角
    const fx = flip ? M + L / 2 : W - M - L / 2
    const fish = { c: { x: fx, y: fy }, ang: 0, s }
    const mouth = onScreen(fish, MOUTH, flip)
    const bh = Math.max(lineH * 2.3, S * 0.15)
    let box: Box
    let regions: Box[]
    if (!land) {
      // 竖屏：气泡在鱼的上面（鱼在上角时在下面），横着几乎占满一行，靠鱼头那边留出鱼尾巴的位置
      const bw = W - M * 2 - L * 0.28
      const bx = flip ? M + L * 0.28 : M
      const by = o.cornerTop ? fy + fh / 2 + G * 0.6 : fy - fh / 2 - G * 0.6 - bh
      box = { x: bx, y: by, w: bw, h: bh }
      regions = o.cornerTop ? [{ x: M, y: by + bh + G, w: W - M * 2, h: H - M - (by + bh + G) }] : [{ x: M, y: M, w: W - M * 2, h: by - G - M }]
    } else {
      // 横屏：气泡在鱼头前面（同一高度），内容区在上面（鱼在上角时在下面）
      const headX = flip ? fx + L / 2 : fx - L / 2
      const bx = flip ? headX + G : M
      const bw = flip ? W - M - bx : headX - G - M
      const by = clamp(mouth.y - bh * 0.55, M, H - M - bh)
      box = { x: bx, y: by, w: bw, h: bh }
      const top = Math.min(by, fy - fh / 2)
      const bot = Math.max(by + bh, fy + fh / 2)
      regions = o.cornerTop ? [{ x: M, y: bot + G, w: W - M * 2, h: H - M - (bot + G) }] : [{ x: M, y: M, w: W - M * 2, h: top - G - M }]
    }
    return { fish, sub: { kind: 'bubble', box, tip: mouth }, regions: keep(regions) }
  }
  if (pose === 'peek') {
    // 探头特写：一条很大的鱼只露前半身，从画面一侧探进来（头朝画面里）
    const L = S * clamp(o.peekSize, 0.8, 3)
    const s = L / FL
    const fh = L * FK
    const show = Math.min(L * clamp(o.peekShow, 0.2, 1), W - M)
    // 头尖的横坐标：鱼头朝左时身子伸出右边
    const hx = flip ? show : W - show
    const headOff = (CENTER.x - PAD) * s
    const cx = flip ? hx - headOff : hx + headOff
    if (!land) {
      const fy = H - M - fh
      const fish = { c: { x: cx, y: fy + fh / 2 }, ang: 0, s }
      const sy = fy - lineH
      return { fish, sub: { kind: 'line', box: { x: M, y: sy, w: W - M * 2, h: lineH } }, regions: keep([{ x: M, y: M, w: W - M * 2, h: sy - G - M }]) }
    }
    const fish = { c: { x: cx, y: H / 2 + H * 0.04 }, ang: 0, s }
    const mouth = onScreen(fish, MOUTH, flip)
    // 嘴前那一栏：字幕对着嘴，上下是内容区
    const x0 = flip ? hx + G * 1.5 : M
    const colW = flip ? W - M - x0 : hx - G * 1.5 - M
    const sub: Box = { x: x0, y: clamp(mouth.y - lineH / 2, M, H - M - lineH), w: colW, h: lineH }
    return {
      fish,
      sub: { kind: 'line', box: sub },
      regions: keep([
        { x: x0, y: M, w: colW, h: sub.y - G - M },
        { x: x0, y: sub.y + lineH + G, w: colW, h: H - M - (sub.y + lineH + G) }
      ])
    }
  }
  if (pose === 'hang') {
    // 头朝下从顶上倒挂下来，字幕是鱼头下面的一道弧，内容区在弧下面（横屏在右边）
    const ang = flip ? Math.PI / 2 : -Math.PI / 2
    if (land && lineK > 1.7) {
      // 选了字幕动画：弧太窄，改成鱼右边整块最下面一行（和竖着的姿势一样）
      const L = H * 0.86
      const fw = L * FK
      const x0 = M + fw + G * 1.5
      const sub: Box = { x: x0, y: H - M - lineH, w: W - M - x0, h: lineH }
      return { fish: { c: { x: M + fw / 2, y: M + L / 2 }, ang, s: L / FL }, sub: { kind: 'line', box: sub }, regions: keep([{ x: x0, y: M, w: W - M - x0, h: sub.y - G - M }]) }
    }
    const L = land ? H * 0.62 : Math.min(H * 0.46, (W - M * 2) / FK)
    const fw = L * FK
    const r = Math.max(fw * 0.62, S * (land ? 0.16 : 0.2))
    // 横屏：鱼往里挪一点，弧两头的字不出左边
    const cx = land ? Math.max(M + fw / 2, r + subFs * 2 + M * 0.5) : W / 2
    const top = M * 0.4
    const head = top + L
    const c: Pt = { x: cx, y: head - r * 0.62 }
    const arcBot = Math.min(H - M, c.y + r + subFs * 1.5)
    const left = cx - r - subFs * 2
    const box: Box = { x: left, y: c.y, w: (r + subFs * 2) * 2, h: arcBot - c.y }
    const fish = { c: { x: cx, y: top + L / 2 }, ang, s: L / FL }
    if (land) {
      const right = Math.max(cx + r + subFs * 2, M + fw)
      return { fish, sub: { kind: 'arc', c, r, box: { ...box, x: Math.max(0, left) }, down: true }, regions: keep([{ x: right + G, y: M, w: W - M - right - G, h: H - M * 2 }]) }
    }
    return { fish, sub: { kind: 'arc', c, r, box, down: true }, regions: keep([{ x: M, y: arcBot + G, w: W - M * 2, h: H - M - (arcBot + G) }]) }
  }
  return null
}

/** lineK：横着时字幕那一行的高（字号的几倍）；选了字幕动画（subFx）时要放得下两行，传大一点 */
function layoutOf(pose: PoseName, W: number, H: number, S: number, land: boolean, flip: boolean, subFs: number, lineK = 1.7, o: PoseOpts = POSE_OPTS): Lay {
  const more = layoutMore(pose, W, H, S, land, flip, subFs, lineK, o)
  if (more) return more
  const M = S * 0.055
  const G = S * 0.03
  const lineH = subFs * lineK
  const horiz = pose === 'top' || pose === 'mid' || pose === 'midup' || pose === 'bottom'
  if (horiz) {
    const L = Math.min(W - M * 2, (H * (land ? 0.42 : 0.25)) / FK)
    const fh = L * FK
    const s = L / FL
    /**
     * 横屏：鱼 + 字幕靠左一栏（宽 = 鱼长），右边整高一栏是主内容区 —— 鱼横在正中时上下只剩两条扁带，
     * 素材 / 信息卡放进去被压成一条。上下两条只在鱼那一栏里，当小内容区。
     */
    const colW = land ? L : W - M * 2
    const cx = land ? M + L / 2 : W / 2
    const side: Box[] = land ? [{ x: M + L + G * 1.5, y: M, w: W - M * 2 - L - G * 1.5, h: H - M * 2 }] : []
    const put = (fy: number, sy: number, regions: Box[]): Lay => ({
      fish: { c: { x: cx, y: fy + fh / 2 }, ang: 0, s },
      sub: { kind: 'line', box: { x: M, y: sy, w: colW, h: lineH } },
      regions: [...side, ...regions.map((b) => ({ ...b, w: Math.min(b.w, colW) })).filter((b) => b.h > S * 0.12)]
    })
    if (pose === 'top') {
      const fy = M
      const sy = fy + fh
      return put(fy, sy, [{ x: M, y: sy + lineH + G, w: W - M * 2, h: H - M - (sy + lineH + G) }])
    }
    if (pose === 'bottom') {
      const fy = H - M - fh
      const sy = fy - lineH
      return put(fy, sy, [{ x: M, y: M, w: W - M * 2, h: sy - G - M }])
    }
    // 中间：鱼 + 字幕一块居中，上下各一块内容区
    const total = fh + lineH
    const y0 = (H - total) / 2
    const fy = pose === 'midup' ? y0 + lineH : y0
    const sy = pose === 'midup' ? y0 : y0 + fh
    return put(fy, sy, [
      { x: M, y: M, w: W - M * 2, h: y0 - G - M },
      { x: M, y: y0 + total + G, w: W - M * 2, h: H - M - (y0 + total + G) }
    ])
  }
  // 竖着：鱼头朝上
  const ang = flip ? -Math.PI / 2 : Math.PI / 2
  if (!land) {
    const arc = pose === 'arc'
    const L = Math.min(H * (arc ? 0.5 : 0.56), (W - M * 2) / FK)
    const fw = L * FK
    const s = L / FL
    const cx = W / 2
    const bottom = H - M
    const top = bottom - L
    const fish = { c: { x: cx, y: (top + bottom) / 2 }, ang, s }
    if (arc) {
      const r = Math.max(fw * 0.62, S * 0.2)
      const c: Pt = { x: cx, y: top + r * 0.62 }
      const arcTop = c.y - r - subFs * 1.5
      return { fish, sub: { kind: 'arc', c, r, box: { x: cx - r - subFs * 2, y: arcTop, w: (r + subFs * 2) * 2, h: c.y - arcTop } }, regions: [{ x: M, y: M, w: W - M * 2, h: arcTop - G - M }] }
    }
    const colW = (W - fw) / 2 - M - G * 0.6
    const cy0 = top + L * 0.04
    const ch = L * 0.62
    const left: Box = { x: M, y: cy0, w: colW, h: ch }
    const right: Box = { x: W - M - colW, y: cy0, w: colW, h: ch }
    const cols = pose === 'left' ? [left] : pose === 'right' ? [right] : [left, right]
    return { fish, sub: { kind: 'cols', cols }, regions: [{ x: M, y: M, w: W - M * 2, h: top - G - M }] }
  }
  // 横屏竖着：鱼站在左边，字幕在它右边一栏（arc 在头顶），内容区在右边
  const arc = pose === 'arc'
  if (lineK > 1.7) {
    // 选了字幕动画：头顶的弧 / 竖排栏都太窄放不下动画字幕，改成鱼右边整块的最下面一行（上面是内容区）
    const L = H * 0.86
    const fw = L * FK
    const cx = M + fw / 2
    const top = H - M - L
    const x0 = M + fw + G * 1.5
    const sub: Box = { x: x0, y: H - M - lineH, w: W - M - x0, h: lineH }
    return { fish: { c: { x: cx, y: top + L / 2 }, ang, s: L / FL }, sub: { kind: 'line', box: sub }, regions: [{ x: x0, y: M, w: W - M - x0, h: sub.y - G - M }] }
  }
  const L = H * (arc ? 0.66 : 0.86)
  const fw = L * FK
  const s = L / FL
  const cx = M + fw / 2
  const bottom = H - M
  const top = bottom - L
  const fish = { c: { x: cx, y: (top + bottom) / 2 }, ang, s }
  if (arc) {
    const r = Math.max(fw * 0.62, S * 0.16)
    const c: Pt = { x: cx, y: top + r * 0.62 }
    const arcTop = Math.max(M, c.y - r - subFs * 1.5)
    const right = Math.max(cx + r + subFs * 2, M + fw)
    return { fish, sub: { kind: 'arc', c, r, box: { x: cx - r - subFs * 2, y: arcTop, w: right - (cx - r - subFs * 2), h: c.y - arcTop } }, regions: [{ x: right + G, y: M, w: W - M - right - G, h: H - M * 2 }] }
  }
  const colW = W * 0.2
  const col: Box = { x: M + fw + G, y: top + L * 0.06, w: colW, h: L * 0.6 }
  return { fish, sub: { kind: 'cols', cols: [col] }, regions: [{ x: col.x + colW + G, y: M, w: W - M - (col.x + colW + G), h: H - M * 2 }] }
}

// ── 嘴：按字幕的字一个音节一张一合 ───────────────────────────────────

const PUNCT = /[\s，,。.！!？?、；;：:…“”"'‘’（）()《》—\-]/
function mouthOf(sub: string, subT: number, subD: number): number {
  if (!sub) return 0
  const chars = Array.from(sub)
  // 英文按元音组算音节，中文一个字一个音节
  const syl: boolean[] = []
  let word = ''
  const flushWord = (): void => {
    if (!word) return
    const n = Math.max(1, (word.toLowerCase().match(/[aeiouy]+/g) || []).length)
    for (let i = 0; i < n; i += 1) syl.push(true)
    word = ''
  }
  for (const ch of chars) {
    if (/[a-z0-9]/i.test(ch)) {
      word += ch
      continue
    }
    flushWord()
    syl.push(!PUNCT.test(ch))
  }
  flushWord()
  if (!syl.length) return 0
  const talk = subD * 0.92
  if (subT >= talk) return 0
  const per = talk / syl.length
  const i = Math.min(syl.length - 1, Math.floor(subT / per))
  if (!syl[i]) return 0
  const ph = (subT - i * per) / per
  const amp = 0.55 + hash(i * 7.3 + syl.length) * 0.45
  return Math.pow(Math.sin(Math.PI * clamp01(ph)), 0.8) * amp
}

// ── 小件 ──────────────────────────────────────────────────────────────

const hasCjk = (s: string): boolean => /[\u3400-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(s)
const fontOf = (s: string, px: number, latin = 'poppins'): string => effectFont(hasCjk(s) ? 'heavy' : latin, px)

/** 一句拆成左右两半：优先在中间附近的标点处断 */
function halves(s: string): [string, string] {
  const chars = Array.from(s)
  if (chars.length < 4) return [s, '']
  const mid = chars.length / 2
  let best = -1
  let bd = Infinity
  chars.forEach((ch, i) => {
    if (i > 0 && i < chars.length - 1 && PUNCT.test(ch) && Math.abs(i - mid) < bd) {
      bd = Math.abs(i - mid)
      best = i
    }
  })
  const cut = best >= 0 && bd < chars.length * 0.3 ? best + 1 : Math.ceil(mid)
  return [chars.slice(0, cut).join('').trim(), chars.slice(cut).join('').trim()]
}

/** 气泡里拆两行的位置（字的下标）：中间附近的标点后面，没有就正中间 */
function cutNear(s: string): number {
  const chars = Array.from(s)
  const mid = chars.length / 2
  let best = -1
  let bd = Infinity
  chars.forEach((ch, i) => {
    if (i > 0 && i < chars.length - 1 && PUNCT.test(ch) && Math.abs(i - mid) < bd) {
      bd = Math.abs(i - mid)
      best = i
    }
  })
  return best >= 0 && bd < chars.length * 0.3 ? best + 1 : Math.ceil(mid)
}

/**
 * 对话气泡：圆角框 + 指向嘴的尖角，返回框里放字的那一块。
 * 气泡宽不超过短边的 0.92（横屏不拉成一长条），靠嘴那边对齐；先描粗边再填底色，尖角和框接成一体。
 */
function drawBubble(
  ctx: Ctx,
  sl: { box: Box; tip: Pt },
  S: number,
  alpha: number,
  o: { fill: string; edge: string; line: number; round: number; dots: number }
): Box {
  const w = Math.min(sl.box.w, S * 0.92)
  const h = sl.box.h
  const x = clamp(sl.tip.x - w / 2, sl.box.x, sl.box.x + sl.box.w - w)
  const y = clamp(sl.tip.y - h / 2, sl.box.y, sl.box.y + sl.box.h - h)
  const rad = Math.min(w, h) * 0.5 * o.round
  // 尖角：从框边上离嘴最近的一点伸到嘴前面一点（不戳到鱼脸上）
  const bx = clamp(sl.tip.x, x + rad + S * 0.03, x + w - rad - S * 0.03)
  const by = clamp(sl.tip.y, y + rad + S * 0.02, y + h - rad - S * 0.02)
  const dx = sl.tip.x - bx
  const dy = sl.tip.y - by
  const len = Math.max(1, Math.hypot(dx, dy))
  const reach = Math.min(len * 0.82, S * 0.16)
  const tipP: Pt = { x: bx + (dx / len) * reach, y: by + (dy / len) * reach }
  // 尖角根部在框里面一点，两边各张开一点
  const nx = -dy / len
  const ny = dx / len
  const half = S * 0.024
  const inset = S * 0.012
  const root: Pt = { x: bx - (dx / len) * inset, y: by - (dy / len) * inset }
  const tail = new Path2D()
  tail.moveTo(root.x + nx * half, root.y + ny * half)
  tail.lineTo(tipP.x, tipP.y)
  tail.lineTo(root.x - nx * half, root.y - ny * half)
  tail.closePath()
  const body = new Path2D()
  if (typeof body.roundRect === 'function') body.roundRect(x, y, w, h, rad)
  else body.rect(x, y, w, h)
  ctx.save()
  // 从嘴那边弹出来一点点
  const k = 0.92 + 0.08 * alpha
  ctx.translate(tipP.x, tipP.y)
  ctx.scale(k, k)
  ctx.translate(-tipP.x, -tipP.y)
  ctx.globalAlpha = alpha
  ctx.lineJoin = 'round'
  if (o.line > 0.01) {
    ctx.strokeStyle = o.edge
    ctx.lineWidth = o.line * 2
    ctx.stroke(body)
    ctx.stroke(tail)
  }
  ctx.fillStyle = o.fill
  ctx.fill(body)
  ctx.fill(tail)
  if (o.dots > 0) {
    // 没在说话：三个点
    ctx.fillStyle = o.edge
    for (let i = 0; i < 3; i += 1) {
      ctx.globalAlpha = alpha * (0.35 + 0.65 * clamp01(o.dots * 1.4 - i * 0.2))
      ctx.beginPath()
      ctx.arc(x + w / 2 + (i - 1) * S * 0.045, y + h / 2, S * 0.011, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()
  const px = Math.max(rad * 0.45, S * 0.03)
  const py = Math.max(h * 0.14, S * 0.012)
  return { x: x + px, y: y + py, w: w - px * 2, h: h - py * 2 }
}

let frameCache = new Map<string, { cv: HTMLCanvasElement; t: number }>()
function remember(path: string, p: Pict, t: number): void {
  if (typeof document === 'undefined' || !path) return
  const hit = frameCache.get(path)
  if (hit && Math.abs(hit.t - t) < 0.2) return
  if (!hit && frameCache.size > 24) frameCache = new Map()
  const s = Math.min(1, 720 / Math.max(p.iw, p.ih))
  const cv = hit?.cv ?? document.createElement('canvas')
  cv.width = Math.max(2, Math.round(p.iw * s))
  cv.height = Math.max(2, Math.round(p.ih * s))
  cv.getContext('2d')?.drawImage(p.img, 0, 0, cv.width, cv.height)
  frameCache.set(path, { cv, t })
}

// ── fx-eb4-fish ──────────────────────────────────────────────────────

function paintFish(work: HTMLCanvasElement, ctx: Ctx, _box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const inkC = wstr(v, 'ink', '#2747a8')
  const accent = wstr(v, 'accent', '#e8573c')
  const sprites = spritesOf(inkC)
  if (!sprites) return
  const flip = wstr(v, 'face', 'left') === 'right'
  const subFs = clamp(wnum(v, 'subSize', 0.056), 0.02, 0.1) * S
  const swim = clamp(wnum(v, 'swim', 1.1), 0.2, 4)
  const hold = clamp(wnum(v, 'hold', 3), 0.5, 30)
  const inSec = clamp(wnum(v, 'inSec', 1.2), 0, 5)
  const slotsOn = Array.from({ length: SLOTS }, (_, k) => !!wstr(v, slotKey(k), '').trim())
  const pictAt = (k: number): Pict | null => {
    if (k < 0) return null
    const path = wstr(v, slotKey(k), '')
    const live = pictOf(tools.image(path) ?? null)
    if (live) {
      remember(path, live, t)
      return live
    }
    const hit = frameCache.get(path)
    return hit ? { img: hit.cv, iw: hit.cv.width, ih: hit.cv.height } : null
  }

  // 姿势：当前 / 上一个
  const shots = posesOf(v, dur)
  let si = 0
  shots.forEach((s, i) => {
    if (s.t <= t + 1e-6) si = i
  })
  const cur = shots[si]
  const prev = si > 0 ? shots[si - 1] : null
  /**
   * 换姿势不在画面里游：旧姿势的鱼往头朝的方向飞出画面（前半 swim），新姿势的鱼从尾巴那边飞进来停到位（后半 swim）。
   * 片头飞进来（inSec），片尾最后一段飞出去。
   */
  const half = swim / 2
  const since = prev ? t - cur.t : Infinity
  const outPhase = since < half
  // 选了字幕动画（fxEb3Subs.ts）：横着时字幕那一行留到放得下两行
  const fxMode = wstr(v, 'subFx', 'native')
  const fxOn = !!fxMode && fxMode !== 'native'
  const lineK = fxOn ? 2.9 : 1.7
  const po: PoseOpts = {
    tiltDeg: wnum(v, 'tiltDeg', POSE_OPTS.tiltDeg),
    cornerSize: wnum(v, 'cornerSize', POSE_OPTS.cornerSize),
    cornerTop: wstr(v, 'cornerAt', 'bottom') === 'top',
    peekSize: wnum(v, 'peekSize', POSE_OPTS.peekSize),
    peekShow: wnum(v, 'peekShow', POSE_OPTS.peekShow)
  }
  const L1 = layoutOf(cur.pose, W, H, S, land, flip, subFs, lineK, po)
  const L0 = prev ? layoutOf(prev.pose, W, H, S, land, flip, subFs, lineK, po) : L1
  // 飞出的那一半还是旧版面（旧的字幕 / 内容区收掉），飞进来的那一半是新版面
  const lay = outPhase ? L0 : L1
  const outSec = Math.min(0.6, Math.max(0.3, dur * 0.1))
  const endK = clamp01((t - (dur - outSec)) / outSec)
  const ik = inSec > 0 ? clamp01(t / inSec) : 1
  // 鱼不在位的时候字幕 / 内容区不出现：飞出前先收，飞进来快停稳了再出
  let layA = 1
  if (prev && since < swim) layA = outPhase ? clamp01(1 - since / (half * 0.35)) : clamp01((since - half) / half - 0.7) / 0.3
  layA *= clamp01((ik - 0.7) / 0.3)
  layA *= 1 - clamp01(endK / 0.35)

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1

  // ① 纸
  ctx.fillStyle = wstr(v, 'paper', '#f3f2ee')
  ctx.fillRect(0, 0, W, H)
  const grain = clamp01(wnum(v, 'grain', 0.55))
  const pt = grain > 0 ? paperTile() : null
  if (pt) {
    const pat = ctx.createPattern(pt, 'repeat')
    if (pat) {
      pat.setTransform(new DOMMatrix().scale(Math.max(0.6, S / 700)))
      ctx.save()
      ctx.globalCompositeOperation = 'multiply'
      ctx.globalAlpha = grain
      ctx.fillStyle = pat
      ctx.fillRect(0, 0, W, H)
      ctx.restore()
    }
  }

  // ② 鱼：只在位上待着；换姿势 = 旧的飞出去、新的飞进来（不在画面中间游）
  const F = outPhase ? L0.fish : L1.fish
  /** 头朝的方向（屏幕上的单位向量）：精灵里头在左边，翻转时在右边 */
  const headDir = (a: number): Pt => {
    const sx = flip ? 1 : -1
    return { x: Math.cos(a) * sx, y: Math.sin(a) * sx }
  }
  const hd = headDir(F.ang)
  const away = Math.hypot(W, H) * 0.75 + SL * F.s * 0.55
  // fly：0 = 在位，>0 往头那边飞出去，<0 还在尾巴那边没飞进来
  let fly = 0
  if (prev && since < swim) fly = outPhase ? Math.pow(since / half, 2.2) : -Math.pow(1 - clamp01((since - half) / half), 2.2)
  else if (!prev && ik < 1) fly = -Math.pow(1 - ik, 2.2)
  if (endK > 0) fly = Math.max(fly, Math.pow(endK, 2.2))
  let fc: Pt = { x: F.c.x + hd.x * fly * away, y: F.c.y + hd.y * fly * away }
  let ang = F.ang
  const fs = F.s
  const moving = Math.min(1, Math.abs(fly) * 3)
  // 平时浮一浮
  fc = { x: fc.x, y: fc.y + Math.sin(t * 1.3) * S * 0.006 }
  ang += Math.sin(t * 0.9) * 0.015
  const sub = boolParam(v, 'subs', true) ? wstr(v, '__sub', '').trim() : ''
  const subT = Math.max(0, wnum(v, '__subT', 0))
  const subD = Math.max(0.2, wnum(v, '__subD', 2))
  const open = mouthOf(sub.replace(/\*\*/g, ''), subT, subD) * clamp(wnum(v, 'mouth', 1), 0, 2)
  const swing = 1 + moving * 2.5
  const tailA = Math.sin(t * Math.PI * 2 * (0.75 + moving * 0.9)) * 0.07 * swing
  const pecA = Math.sin(t * Math.PI * 2 * 0.6 + 1) * 0.12
  ctx.save()
  ctx.translate(fc.x, fc.y)
  ctx.rotate(ang)
  ctx.scale(fs * (flip ? -1 : 1), fs)
  ctx.translate(-CENTER.x, -CENTER.y)
  ctx.globalCompositeOperation = 'multiply'
  const around = (p: Pt, a: number, img: HTMLCanvasElement): void => {
    ctx.save()
    ctx.translate(p.x, p.y)
    ctx.rotate(a)
    ctx.translate(-p.x, -p.y)
    ctx.drawImage(img, 0, 0)
    ctx.restore()
  }
  around(TAILP, tailA, sprites.tail)
  const jawA = -open * 0.36
  const rest = jawPath()
  // 转过去的下颌（嘴里只露它没盖住的那一块）
  const turned = new Path2D()
  turned.addPath(rest, new DOMMatrix().translate(HINGE.x, HINGE.y).rotate((jawA * 180) / Math.PI).translate(-HINGE.x, -HINGE.y))
  // 嘴里：下颌原来的位置减去转过去的下颌 —— 只画露出来的那块，不和下颌叠在一起（叠了正片叠底会发黑）
  if (open > 0.005) {
    ctx.save()
    ctx.clip(rest)
    const outside = new Path2D()
    outside.rect(-SW, -SH, SW * 3, SH * 3)
    outside.addPath(turned)
    ctx.clip(outside, 'evenodd')
    ctx.fillStyle = inkC
    ctx.globalAlpha = 0.85 * clamp01(open * 12)
    ctx.fill(rest)
    ctx.restore()
  }
  ctx.drawImage(sprites.body, 0, 0)
  // 下颌只画在嘴角左边、上颌嘴线下面：往下转时靠近嘴角的那截不会钻进腮帮子和身子叠在一起
  {
    const lim = new Path2D()
    lim.moveTo(X(-0.08), Y(0.008))
    lim.lineTo(X(0.004), Y(0.008))
    lim.quadraticCurveTo(X(0.05), Y(0.024), HINGE.x, HINGE.y)
    // 下颌后沿在 u≈0.112，竖边放在它外面一点（下颌本身不被裁）
    lim.lineTo(X(0.116), HINGE.y)
    lim.lineTo(X(0.116), Y(0.4))
    lim.lineTo(X(-0.08), Y(0.4))
    lim.closePath()
    ctx.save()
    ctx.clip(lim)
    around(HINGE, jawA, sprites.jaw)
    ctx.restore()
  }
  around(PECP, pecA, sprites.pec)
  ctx.restore()

  // ③ 字幕：横着一行紧贴鱼；竖着头顶一道弧 / 两侧竖排
  // 选了字幕动画：横着的那一行、头顶弧上面那一块（不压鱼头）照字幕动画画；两侧竖排的栏太窄，仍按原样竖排
  let fxDone = false
  const subLook = { fg: inkC, hl: accent, family: 'heavy' as const, weight: 900, size: subFs }
  // 对话气泡（corner）：鱼在位就一直在（不随每句字幕一闪一闪），没在说话时里面是三个点
  let bubbleIn: Box | null = null
  if (lay.sub.kind === 'bubble' && layA > 0.01) {
    bubbleIn = drawBubble(ctx, lay.sub, S, layA, {
      fill: wstr(v, 'bubbleFill', '#fbfaf6'),
      edge: inkC,
      line: clamp(wnum(v, 'bubbleLine', 1), 0, 6) * Math.max(1, S * 0.003),
      round: clamp01(wnum(v, 'bubbleRound', 0.45)),
      dots: sub ? 0 : 0.5 + 0.5 * Math.sin(t * 4)
    })
  }
  if (fxOn && sub && layA > 0.01) {
    const sl = lay.sub
    ctx.save()
    ctx.globalAlpha = layA
    if (sl.kind === 'rot') {
      // 斜着的那一行：转到鱼的角度里照字幕动画画
      ctx.translate(sl.c.x, sl.c.y)
      ctx.rotate(sl.ang)
      fxDone = trySubFx(ctx, v, { x: -sl.w / 2, y: -sl.h / 2, w: sl.w, h: sl.h }, subLook)
    } else {
      const zone: Box | null =
        sl.kind === 'line'
          ? sl.box
          : sl.kind === 'arc'
            ? sl.down
              ? // 鱼头朝下：弧下面那一块（不压鱼头）
              { x: sl.box.x, y: sl.box.y + sl.box.h - Math.max(subFs * 1.6, sl.box.h - sl.r * 0.62), w: sl.box.w, h: Math.max(subFs * 1.6, sl.box.h - sl.r * 0.62) }
              : { x: sl.box.x, y: sl.box.y, w: sl.box.w, h: Math.max(subFs * 1.6, sl.box.h - sl.r * 0.62) }
            : sl.kind === 'bubble'
              ? bubbleIn
              : null
      if (zone) fxDone = trySubFx(ctx, v, zone, subLook)
    }
    ctx.restore()
  }
  if (sub && layA > 0.01 && !fxDone) {
    const kIn = easeOut(subT / 0.3)
    const kOut = clamp01((subT - (subD - 0.12)) / 0.12)
    const alpha = layA * (1 - kOut)
    const runs = markup(sub)
    const text = runs.map((c) => c.ch).join('')
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.textBaseline = 'middle'
    const sl = lay.sub
    /** 一行（或几行）字一个字一个字往上冒；rows = 每行的起止下标 */
    const riseRows = (box: Box, rows: Array<[number, number]>, f0: number): void => {
      let f = f0
      ctx.font = fontOf(text, f)
      const rowW = (r: [number, number]): number => ctx.measureText(runs.slice(r[0], r[1]).map((c) => c.ch).join('')).width
      const tw = Math.max(1, ...rows.map(rowW))
      if (tw > box.w) f *= box.w / tw
      if (rows.length > 1 && rows.length * f * 1.2 > box.h) f *= box.h / (rows.length * f * 1.2)
      ctx.font = fontOf(text, f)
      ctx.textAlign = 'left'
      rows.forEach((r, ri) => {
        const ws = runs.slice(r[0], r[1]).map((c) => ctx.measureText(c.ch).width)
        let x = box.x + (box.w - ws.reduce((a, b) => a + b, 0)) / 2
        const y = box.y + box.h / 2 + (ri - (rows.length - 1) / 2) * f * 1.2
        runs.slice(r[0], r[1]).forEach((c, k) => {
          const i = r[0] + k
          const kk = easeBack(clamp01((subT - i * 0.025) / 0.22), 1.6)
          ctx.globalAlpha = alpha * clamp01(kk * 2)
          ctx.fillStyle = c.accent ? accent : inkC
          ctx.fillText(c.ch, x, y + (1 - clamp(kk, 0, 1.2)) * f * 0.5)
          x += ws[k]
        })
      })
    }
    if (sl.kind === 'line') {
      riseRows(sl.box, [[0, runs.length]], subFs)
    } else if (sl.kind === 'rot') {
      // 斜着的一行：和鱼一个角度，贴着鱼背
      ctx.save()
      ctx.translate(sl.c.x, sl.c.y)
      ctx.rotate(sl.ang)
      riseRows({ x: -sl.w / 2, y: -sl.h / 2, w: sl.w, h: sl.h }, [[0, runs.length]], subFs)
      ctx.restore()
    } else if (sl.kind === 'bubble') {
      // 气泡里：一行放不下就在中间附近的标点处拆成两行
      const box = bubbleIn ?? sl.box
      ctx.font = fontOf(text, subFs)
      const one = ctx.measureText(text).width
      const cut = one > box.w && runs.length >= 6 ? cutNear(text) : 0
      riseRows(box, cut ? [[0, cut], [cut, runs.length]] : [[0, runs.length]], subFs)
    } else if (sl.kind === 'arc') {
      // 头顶的弧：字沿着圆排、字头朝外，整段不超过 150°；鱼头朝下时弧在头下面，字头朝里（从左往右读）
      let f = subFs
      ctx.font = fontOf(text, f)
      let total = runs.reduce((a, c) => a + ctx.measureText(c.ch).width, 0)
      const rr = sl.r + f * 0.7
      const maxA = (150 / 180) * Math.PI
      if (total / rr > maxA) {
        f *= (maxA * rr) / total
        ctx.font = fontOf(text, f)
        total = runs.reduce((a, c) => a + ctx.measureText(c.ch).width, 0)
      }
      const dn = sl.down === true
      let a = dn ? Math.PI / 2 + total / rr / 2 : -Math.PI / 2 - total / rr / 2
      ctx.textAlign = 'center'
      runs.forEach((c, i) => {
        const w = ctx.measureText(c.ch).width
        const am = dn ? a - w / rr / 2 : a + w / rr / 2
        const k = clamp01((subT - i * 0.03) / 0.2) * kIn
        ctx.save()
        ctx.globalAlpha = alpha * k
        ctx.translate(sl.c.x + Math.cos(am) * rr, sl.c.y + Math.sin(am) * rr)
        ctx.rotate(dn ? am - Math.PI / 2 : am + Math.PI / 2)
        ctx.scale(0.6 + 0.4 * k, 0.6 + 0.4 * k)
        ctx.fillStyle = c.accent ? accent : inkC
        ctx.fillText(c.ch, 0, 0)
        ctx.restore()
        a += dn ? -w / rr : w / rr
      })
    } else {
      // 两侧：一句拆成左右两半（只有一栏就整句放进去）；中文竖排一个字一行，英文按词折行
      const parts = sl.cols.length > 1 ? halves(text) : [text]
      sl.cols.forEach((col, ci) => {
        const part = parts[ci] ?? ''
        if (!part) return
        const chars = Array.from(part)
        let f = subFs * 1.05
        const cjk = hasCjk(part)
        let lines: string[] = []
        for (let it = 0; it < 8; it += 1) {
          ctx.font = fontOf(part, f)
          if (cjk) {
            // 竖排：一列放不下就排成几列（从右往左读，像竖版书）
            const per = Math.max(1, Math.floor(col.h / (f * 1.12)))
            lines = []
            for (let i = 0; i < chars.length; i += per) lines.push(chars.slice(i, i + per).join(''))
            if (lines.length * f * 1.15 <= col.w) break
          } else {
            lines = []
            let curL = ''
            for (const wd of part.split(/\s+/)) {
              if (curL && ctx.measureText(`${curL} ${wd}`).width > col.w) {
                lines.push(curL)
                curL = wd
              } else curL = curL ? `${curL} ${wd}` : wd
            }
            if (curL) lines.push(curL)
            if (lines.length * f * 1.2 <= col.h && Math.max(...lines.map((l) => ctx.measureText(l).width)) <= col.w) break
          }
          f *= 0.88
        }
        ctx.font = fontOf(part, f)
        ctx.fillStyle = inkC
        const base = ci === 0 && sl.cols.length > 1 ? 0 : (parts[0] ? Array.from(parts[0]).length : 0) * (sl.cols.length > 1 ? 1 : 0)
        if (cjk) {
          ctx.textAlign = 'center'
          const colsN = lines.length
          const cw = f * 1.15
          // 靠鱼那边对齐：左栏贴右、右栏贴左
          const x0 = col.x + (col.x < W / 2 ? col.w - cw * colsN : 0)
          lines.forEach((ln, li) => {
            // 从右往左
            const x = x0 + (colsN - 1 - li) * cw + cw / 2
            Array.from(ln).forEach((ch, k) => {
              const idx = base + li * Math.max(1, Array.from(lines[0]).length) + k
              const kk = clamp01((subT - idx * 0.03) / 0.2) * kIn
              ctx.globalAlpha = alpha * kk
              ctx.fillText(ch, x, col.y + f * 0.6 + k * f * 1.12 - (1 - kk) * f * 0.3)
            })
          })
        } else {
          ctx.textAlign = col.x < W / 2 ? 'right' : 'left'
          const ax = col.x < W / 2 ? col.x + col.w : col.x
          lines.forEach((ln, li) => {
            ctx.globalAlpha = alpha * kIn
            ctx.fillText(ln, ax, col.y + f * 0.6 + li * f * 1.2)
          })
        }
      })
    }
    ctx.restore()
  }

  // ④ 内容区：素材 / 关键词 / 标题；没有内容时放标题
  const cards = cardsOf(v, dur, hold, slotsOn)
  let curC: Card | null = null
  for (const cd of cards) if (cd.t <= t && t < cd.end + 0.3) curC = cd
  const regions = [...lay.regions].sort((a, b) => b.w * b.h - a.w * a.h)
  const big = regions[0]
  const ink2 = (text: string, r: Box, maxFs: number, lines0?: string[]): number => {
    // 一段字（/ 换行）放进 r，返回字号
    const ls = lines0 ?? text.split('/').map((s) => s.trim()).filter(Boolean)
    let f = Math.min(maxFs, (r.h * 0.8) / (ls.length * 1.1))
    ctx.font = fontOf(text, f)
    const tw = Math.max(...ls.map((l) => ctx.measureText(l).width), 1)
    if (tw > r.w * 0.92) f *= (r.w * 0.92) / tw
    return f
  }
  const titleBlock = (r: Box, a: number): void => {
    const title = wstr(v, 'title', '鱼说')
    const lines = title.split('/').map((s) => s.trim()).filter(Boolean)
    const f = ink2(title, r, S * 0.16, lines)
    ctx.save()
    ctx.globalAlpha *= a
    ctx.font = effectFont(hasCjk(title) ? 'serif' : 'poppins', f)
    ctx.fillStyle = inkC
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    lines.forEach((l, i) => ctx.fillText(l, r.x + r.w / 2, r.y + r.h / 2 + (i - (lines.length - 1) / 2) * f * 1.1))
    const label = wstr(v, 'label', 'After')
    if (label) {
      ctx.font = effectFont('poppins', Math.max(10, f * 0.2))
      ctx.textAlign = 'left'
      ctx.globalAlpha *= 0.85
      ctx.fillText(label, r.x + r.w * 0.04, r.y + r.h * 0.12)
    }
    ctx.restore()
  }
  // 信息卡（fxEb3Cards.ts 的 withCards：%数字、>清单、"金句、=对比）出在最大那块内容区里；卡片在的时候这块里原来的标题 / 素材 / 关键词让开
  const cardK = easeInOut(clamp01(wnum(v, '__cardK', 0)))
  // 鱼飞出 / 飞进的那一下信息卡也让开（和内容区、字幕一样，鱼不在位时不出现）
  v.__cardHide = 1 - layA
  if (big) {
    // 内容区又宽又矮（横屏鱼横着时）：卡片按内容区原样放会被压成一条，宽度收到高的 1.9 倍以内、居中
    const sw = Math.min(big.w, big.h * 1.9)
    v.__cardSlot = `${big.x + (big.w - sw) / 2},${big.y},${sw},${big.h}`
  }
  if (big && layA > 0.01 && cardK < 0.99) {
    ctx.save()
    ctx.globalAlpha = layA * (1 - cardK)
    const cA = curC ? clamp01((t - curC.t) / 0.35) * (1 - clamp01((t - curC.end) / 0.3)) : 0
    // 没有内容（或内容刚收走）时是标题
    // 标题先收干净，内容再出来（同一块地方，不叠着）
    if (cA < 0.34) titleBlock(big, 1 - cA * 3)
    // 第二块内容区（鱼横在中间时有）：放小标签 + 一行小字，不空着
    if (regions[1]) {
      const r2 = regions[1]
      const label = wstr(v, 'label', 'After')
      ctx.save()
      ctx.font = effectFont('poppins', Math.min(r2.h * 0.18, S * 0.035))
      ctx.fillStyle = inkC
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.globalAlpha *= 0.8
      ctx.fillText(label, r2.x + r2.w * 0.04, r2.y + r2.h * 0.5)
      ctx.fillRect(r2.x + r2.w * 0.04, r2.y + r2.h * 0.5 + S * 0.03, r2.w * 0.3, Math.max(1, S * 0.003))
      ctx.restore()
    }
    if (curC && cA > 0.3) {
      const enter = easeOut(clamp01((cA - 0.3) / 0.7))
      const r = big
      ctx.save()
      ctx.globalAlpha *= enter
      ctx.translate(0, (1 - enter) * S * 0.03)
      if (curC.kind === 'mat') {
        const ps = curC.mats.map(pictAt)
        const n = ps.length
        const rowMode = r.w / Math.max(1, r.h) > 1.1 || n === 1
        const gp = S * 0.02
        const cells = ps.map((_, i) =>
          rowMode
            ? { x: r.x + i * ((r.w - gp * (n - 1)) / n + gp), y: r.y, w: (r.w - gp * (n - 1)) / n, h: r.h }
            : { x: r.x, y: r.y + i * ((r.h - gp * (n - 1)) / n + gp), w: r.w, h: (r.h - gp * (n - 1)) / n }
        )
        ps.forEach((p, i) => {
          const c = cells[i]
          const ar = p ? clamp(p.iw / p.ih, 0.5, 2.2) : 1.5
          let w = Math.min(c.w, c.h * ar)
          let h = w / ar
          if (h > c.h) {
            h = c.h
            w = h * ar
          }
          const b = { x: c.x + (c.w - w) / 2, y: c.y + (c.h - h) / 2, w, h }
          // 印出来：从左往右揭开
          const rev = easeInOut(clamp01((t - curC!.t - i * 0.08) / 0.45))
          ctx.save()
          ctx.beginPath()
          ctx.rect(b.x, b.y, b.w * rev, b.h)
          ctx.clip()
          ctx.fillStyle = '#d9d8d4'
          ctx.fillRect(b.x, b.y, b.w, b.h)
          if (p) {
            const s = Math.max(b.w / p.iw, b.h / p.ih)
            ctx.filter = wstr(v, 'mtone', 'color') === 'duo' ? 'grayscale(1) contrast(1.15) brightness(1.05)' : 'saturate(0.92) contrast(0.96)'
            ctx.drawImage(p.img, b.x + (b.w - p.iw * s) / 2, b.y + (b.h - p.ih * s) / 2, p.iw * s, p.ih * s)
            ctx.filter = 'none'
            if (wstr(v, 'mtone', 'color') === 'duo') {
              // 蓝色单色：暗的地方变成墨色、亮的地方留纸色
              ctx.globalCompositeOperation = 'lighten'
              ctx.fillStyle = inkC
              ctx.fillRect(b.x, b.y, b.w, b.h)
              ctx.globalCompositeOperation = 'multiply'
              ctx.fillStyle = wstr(v, 'paper', '#f3f2ee')
              ctx.fillRect(b.x, b.y, b.w, b.h)
              ctx.globalCompositeOperation = 'source-over'
            }
          }
          ctx.restore()
          ctx.strokeStyle = inkC
          ctx.lineWidth = Math.max(1.5, S * 0.004)
          ctx.strokeRect(b.x, b.y, b.w * rev, b.h)
          // 角上一枚小编号
          ctx.font = effectFont('poppins', S * 0.026)
          ctx.fillStyle = inkC
          ctx.textAlign = 'left'
          ctx.textBaseline = 'bottom'
          ctx.fillText(`Nº ${String(curC!.nos?.[i] ?? curC!.mats[i] + 1).padStart(2, '0')}`, b.x, b.y - S * 0.008)
        })
      } else {
        const text = curC.text
        const lines = text.split('/').map((s) => s.trim()).filter(Boolean)
        const f = ink2(text, r, curC.kind === 'title' ? S * 0.15 : S * 0.2, lines)
        ctx.font = curC.kind === 'title' ? effectFont(hasCjk(text) ? 'serif' : 'poppins', f) : fontOf(text, f)
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        const total = lines.length
        lines.forEach((l, li) => {
          const chars = Array.from(l)
          const lw = ctx.measureText(l).width
          let x = r.x + r.w / 2 - lw / 2
          const y = r.y + r.h / 2 + (li - (total - 1) / 2) * f * 1.1
          ctx.textAlign = 'left'
          chars.forEach((ch, k) => {
            const kk = clamp(easeBack(clamp01((t - curC!.t - (li * chars.length + k) * 0.05) / 0.3), 1.8), 0, 1.15)
            const w = ctx.measureText(ch).width
            ctx.save()
            ctx.globalAlpha *= clamp01(kk * 2)
            ctx.translate(x + w / 2, y)
            ctx.scale(kk, kk)
            ctx.fillStyle = inkC
            ctx.fillText(ch, -w / 2, 0)
            ctx.restore()
            x += w
          })
          if (curC!.kind === 'word' && li === total - 1) {
            // 关键词：强调色的一道波浪下划线
            ctx.save()
            ctx.strokeStyle = accent
            ctx.lineWidth = Math.max(2, f * 0.07)
            ctx.lineCap = 'round'
            const u0 = r.x + r.w / 2 - lw / 2
            const k = easeInOut(clamp01((t - curC!.t - 0.3) / 0.4))
            ctx.beginPath()
            for (let q = 0; q <= 40 * k; q += 1) {
              const xx = u0 + (lw * q) / 40
              const yy = y + f * 0.62 + Math.sin(q * 0.9) * f * 0.05
              if (q === 0) ctx.moveTo(xx, yy)
              else ctx.lineTo(xx, yy)
            }
            ctx.stroke()
            ctx.restore()
          }
        })
      }
      ctx.restore()
    }
    ctx.restore()
  }
  ctx.restore()
}

export const EB4FISH_PAINTERS: Record<string, Eb3Painter> = {
  // 信息卡：白纸蓝墨，橙红强调（和鱼、字幕同一套颜色）；卡片放进内容区（__cardSlot）
  'fx-eb4-fish': withCards(paintFish, { paper: '#fbfaf6', edge: '#2747a8', fg: '#2747a8', accent: '#e8573c', onAccent: '#ffffff', radius: 0.006, shadow: 'rgba(39,71,168,0.16)' }, 'cards', { endAtAny: true })
}

/** 效果面板缩略图：纸上一条蓝色网点鱼 */
export function paintEb4FishThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB4FISH_IDS.has(id)) return false
  const W = width
  const H = height
  ctx.save()
  ctx.fillStyle = '#f3f2ee'
  ctx.fillRect(0, 0, W, H)
  const sp = spritesOf('#2747a8')
  if (sp) {
    const s = Math.min((W * 0.92) / SW, (H * 0.9) / SH)
    ctx.translate(W / 2, H / 2)
    ctx.scale(s, s)
    ctx.translate(-SW / 2, -SH / 2)
    ctx.globalCompositeOperation = 'multiply'
    ctx.drawImage(sp.tail, 0, 0)
    ctx.drawImage(sp.body, 0, 0)
    ctx.drawImage(sp.jaw, 0, 0)
    ctx.drawImage(sp.pec, 0, 0)
  }
  ctx.restore()
  return true
}
