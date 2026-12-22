/**
 * 视频效果「多层版式」第六批：第九种剪辑风格「纸片拼贴」（fx-eb3-k*）。
 *
 * 照一张毕业展海报提炼：粉色细方格纸底，一块块玫红 / 藏青的纸片（带一角网点）上各贴一个字，大小、字体、歪的角度都不一样，
 * 像从杂志上剪下来拼成的字（剪报字）；中间一对藏青的花式钟表指针；几张带白色模切边的贴纸（22nd、KDU）；
 * 空白处散着粉色的小坐标数字，上面两角是小号信息字，下面一行粗日期。
 *
 * 一个做纸片动效的设计师会这样把它用进整条口播（纸只有三种动法：飘落、翻面、被撕开 / 抽走，所有动效都从这三种来）：
 * - fx-eb3-kframe   常驻：方格纸底，主画面是一张白边照片纸（微微歪着、轻轻呼吸），两角贴胶带；边上几片纸片、小坐标、上下信息字
 * - fx-eb3-kletters 剪报字：每个字一张纸片，一张张飘落翻正；排一行 / 绕着头排一圈弧（海报里 CHECK 那样）/ 散着
 * - fx-eb3-kphoto   纸片素材：素材印成白边照片纸，翻着面发到桌上（讲到下一个，新的一张压上来、旧的滑走）；角上一张剪报字小标签
 * - fx-eb3-ksticker 模切贴纸：白色粗模切边的贴纸，从一角揭开贴上（卷角慢慢压平），自动贴在脸旁边空着的地方
 * - fx-eb3-kclock   指针清单：一对花式指针，要点是排在表盘上的纸片，讲到第几条指针就转到第几条
 * - fx-eb3-kfold    纸张转场：几张撕边纸（方格纸 / 玫红网点纸 / 藏青纸）一张接一张抽过整屏，盖住剪切点
 * - fx-eb3-kcut     纸片人章节页：抠像后的人变成一张带白边的纸片人，身后是剪报大字、色块和慢慢转的指针（要抠像）
 *
 * 一条片子只用一组颜色（color 玫红、ink 藏青、paper 纸色）。纸片都有一点点纸的投影，不用发光、不用渐变色。
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { drawHostFramed } from './hostFraming'
import { boolParam, numParam as wnum, strParam as wstr, type MotionParamDef, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import { previewLog } from './previewLog'
import { cueIndex, cueTimes, easeBack, easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { rand } from './fxEb3c'
import { B, C, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, hash, isMatted, listOf, pictOf, sec, setFont, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

const TAU = Math.PI * 2
export const MAGENTA = '#d0175e'
export const NAVY = '#1d1f3f'
export const PAPER = '#fbf2f4'

const COLORS = (): MotionParamDef[] => [C('color', '纸片主色（玫红）', MAGENTA), C('ink', '墨色（藏青）', NAVY)]
const PAPER_C = (): MotionParamDef => C('paper', '纸色（方格纸底）', PAPER)
const IN = (def: number): MotionParamDef => sec(R('inSec', '入场用时', 'anim', 0.1, 3, 0.01, def))
const OUT = (def: number): MotionParamDef => sec(R('outSec', '结尾收走（0 = 直接消失）', 'anim', 0, 1.5, 0.01, def))
const IMGS = (n: number): MotionParamDef[] => Array.from({ length: n }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（素材位：图片 / 视频 / MG 渲染视频）`))
const POS = (def: string): MotionParamDef =>
  Sel('pos', '放哪', 'transform', def, [
    ['auto', '自动（避开人脸：竖屏在胸前，横屏在人旁边空的那边）'],
    ['top', '上方'],
    ['middle', '中间'],
    ['bottom', '下方'],
    ['left', '左边'],
    ['right', '右边']
  ])

export const EB3F_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-kframe',
    name: '纸片拼贴·纸页窗框（常驻：方格纸底 + 白边照片纸窗 + 胶带 + 纸片 + 小坐标）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      ...COLORS(),
      PAPER_C(),
      R('margin', '纸边宽', 'look', 0.03, 0.12, 0.001, 0.06),
      R('tilt', '照片纸歪多少（度）', 'look', -4, 4, 0.1, -1.2),
      R('sway', '照片纸轻轻呼吸', 'anim', 0, 1, 0.01, 0.5),
      T('top', '上面两角的小字（| 分左右，各自里面用 / 换行）', ''),
      T('bottom', '下面的信息（| 分行，最后一行最大）', ''),
      T('tag', '右下角小字块（| 分行）', ''),
      B('scraps', '边上散几片纸片', 'look', true),
      B('coords', '空白处的小坐标数字', 'look', true),
      IN(0.7)
    ]
  },
  {
    id: 'fx-eb3-kletters',
    name: '纸片拼贴·剪报字（每个字一张纸片，飘落翻正）',
    category: 'eb3',
    durationFrames: 90,
    params: [
      ...COLORS(),
      T('text', '字（| 分行；英文 / 数字最像剪报，中文也行）', 'CHECK|OUT'),
      Sel('layout', '怎么排', 'look', 'row', [
        ['row', '排成行'],
        ['arc', '绕着头排一圈弧（像海报里的 CHECK）'],
        ['scatter', '散着贴']
      ]),
      POS('auto'),
      R('size', '字号（占画面短边）', 'transform', 0.04, 0.25, 0.005, 0.12),
      B('mix', '每个字换一种字体', 'look', true),
      IN(0.7),
      OUT(0.45)
    ]
  },
  {
    id: 'fx-eb3-kphoto',
    name: '纸片拼贴·纸片素材（素材印成白边照片纸，翻着面发进来，讲到下一个压上新的一张）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      ...COLORS(),
      ...IMGS(4),
      T('items', '每张的剪报小标签（| 分隔，可空）', ''),
      T('times', '讲到第几个的秒数（逗号分隔；空 = 按素材在轨道上的起点）', ''),
      Sel('layout', '排法', 'look', 'single', [
        ['single', '单张（新的压上来，旧的滑走）'],
        ['stack', '叠放（旧的留在下面）'],
        ['pair', '两张并排']
      ]),
      POS('auto'),
      R('size', '照片区宽度（占画面）', 'transform', 0.4, 1, 0.01, 0.78),
      IN(0.6),
      OUT(0.35)
    ]
  },
  {
    id: 'fx-eb3-ksticker',
    name: '纸片拼贴·模切贴纸（白色粗模切边，从一角揭开贴上）',
    category: 'eb3',
    durationFrames: 120,
    params: [
      ...COLORS(),
      T('items', '贴纸上的字（| 分隔，1–4 张，每张 2–6 个字）', '22nd|干货'),
      T('times', '第几张什么时候贴（逗号分隔秒数；空 = 依次）', ''),
      Sel('shape', '贴纸形状', 'look', 'auto', [
        ['auto', '轮着来'],
        ['pill', '胶囊'],
        ['circle', '圆'],
        ['burst', '爆炸星'],
        ['tag', '标签']
      ]),
      Sel('pos', '贴哪', 'transform', 'auto', [
        ['auto', '自动（脸旁边空着的地方，不压脸）'],
        ['bottom', '胸前一排'],
        ['top', '头顶上方']
      ]),
      R('size', '贴纸大小（占画面短边）', 'transform', 0.08, 0.35, 0.005, 0.2),
      IN(0.5),
      OUT(0.3)
    ]
  },
  {
    id: 'fx-eb3-kclock',
    name: '纸片拼贴·指针清单（要点排在表盘上，讲到第几条指针转到第几条）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      ...COLORS(),
      T('items', '要点（| 分隔，2–6 条）', '肤色|唇色|场合'),
      T('times', '讲到第几条的秒数（逗号分隔；空 = 平均分）', ''),
      POS('auto'),
      B('numbered', '要点前面编号', 'look', true),
      IN(0.6),
      OUT(0.35)
    ]
  },
  {
    id: 'fx-eb3-kfold',
    name: '纸片拼贴·纸张转场（几张撕边纸一张接一张抽过整屏）',
    category: 'eb3',
    durationFrames: 24,
    params: [
      ...COLORS(),
      PAPER_C(),
      Sel('dir', '从哪边抽过来', 'anim', 'up', [
        ['up', '从下往上'],
        ['left', '从右往左'],
        ['right', '从左往右']
      ]),
      T('text', '盖满时中间的剪报字（可空，如章节名）', '')
    ]
  },
  {
    id: 'fx-eb3-kcut',
    name: '纸片拼贴·纸片人章节页（抠像的人变成白边纸片人，身后剪报大字 + 色块 + 指针）',
    category: 'eb3',
    durationFrames: 120,
    params: [
      ...COLORS(),
      PAPER_C(),
      T('big', '身后的剪报大字（绕着头排成弧）', 'CHECK'),
      T('info', '左下角信息（| 分行，最后一行最大）', ''),
      R('outline', '纸片人白边宽（占短边）', 'look', 0, 0.03, 0.001, 0.012),
      B('clock', '身后一对慢慢转的指针', 'look', true),
      R('wobble', '纸片人轻轻晃', 'anim', 0, 1, 0.01, 0.5),
      IN(0.8),
      OUT(0.4)
    ]
  }
]

export const EB3F_IDS: ReadonlySet<string> = new Set(EB3F_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }
export type RGB = [number, number, number]

/** 整层重画的纸页窗框 / 纸片人章节页先画 1 → 纸片事件 5 → 纸张转场最后 8 */
export const EB3F_ORDER: Readonly<Record<string, number>> = {
  'fx-eb3-kframe': 1,
  'fx-eb3-kcut': 1,
  'fx-eb3-kletters': 5,
  'fx-eb3-kphoto': 5,
  'fx-eb3-ksticker': 5,
  'fx-eb3-kclock': 5,
  'fx-eb3-kfold': 8
}

// ── 颜色 ────────────────────────────────────────────────────────────

export function rgbOf(hex: string, fb: RGB): RGB {
  const m = hex.trim().match(/^#?([0-9a-f]{6})$/i)
  if (!m) return fb
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
export const css = (c: RGB, a = 1): string => `rgba(${c[0]},${c[1]},${c[2]},${a})`
/** k > 0 往白混，k < 0 往黑混 */
export function mixW(c: RGB, k: number, a = 1): string {
  const f = (v: number): number => Math.round(clamp(k >= 0 ? v + (255 - v) * k : v * (1 + k), 0, 255))
  return `rgba(${f(c[0])},${f(c[1])},${f(c[2])},${a})`
}

export type Pal = { mg: RGB; ink: RGB; paper: RGB }
export function palOf(v: MotionValues): Pal {
  return {
    mg: rgbOf(wstr(v, 'color', MAGENTA), [208, 23, 94]),
    ink: rgbOf(wstr(v, 'ink', NAVY), [29, 31, 63]),
    paper: rgbOf(wstr(v, 'paper', PAPER), [251, 242, 244])
  }
}

// ── 纸：方格纸底、网点、纸片投影、胶带、撕边 ───────────────────────────

const paperCache = new Map<string, HTMLCanvasElement>()
/** 粉色细方格纸（每 5 格一条深一点的线、很淡的纸纤维、四周一圈粉色晕边）；按尺寸和颜色缓存 */
export function gridPaper(W: number, H: number, pal: Pal): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const key = `${W}x${H}|${pal.paper.join(',')}|${pal.mg.join(',')}`
  const hit = paperCache.get(key)
  if (hit) return hit
  if (paperCache.size > 6) paperCache.clear()
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')
  if (!g) return null
  const S = Math.min(W, H)
  g.fillStyle = css(pal.paper)
  g.fillRect(0, 0, W, H)
  const r = rand(23)
  // 纸纤维：几百根很淡的短线
  g.lineCap = 'round'
  for (let i = 0; i < Math.round((W * H) / (S * S * 0.004)); i += 1) {
    const x = r() * W
    const y = r() * H
    const a = r() * TAU
    const len = S * (0.006 + r() * 0.02)
    g.strokeStyle = r() > 0.5 ? 'rgba(255,255,255,0.5)' : mixW(pal.mg, 0.6, 0.06)
    g.lineWidth = Math.max(1, S * 0.0012)
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len)
    g.stroke()
  }
  const step = S * 0.034
  for (let i = 0, x = (W % step) / 2; x < W; x += step, i += 1) {
    g.fillStyle = mixW(pal.mg, 0.55, i % 5 === 0 ? 0.32 : 0.16)
    g.fillRect(Math.round(x), 0, Math.max(1, Math.round(S * (i % 5 === 0 ? 0.0016 : 0.0011))), H)
  }
  for (let i = 0, y = (H % step) / 2; y < H; y += step, i += 1) {
    g.fillStyle = mixW(pal.mg, 0.55, i % 5 === 0 ? 0.32 : 0.16)
    g.fillRect(0, Math.round(y), W, Math.max(1, Math.round(S * (i % 5 === 0 ? 0.0016 : 0.0011))))
  }
  // 四周粉色晕边（海报外圈那层粉）
  const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.hypot(W, H) * 0.62)
  vg.addColorStop(0, mixW(pal.mg, 0.7, 0))
  vg.addColorStop(1, mixW(pal.mg, 0.45, 0.35))
  g.fillStyle = vg
  g.fillRect(0, 0, W, H)
  paperCache.set(key, c)
  return c
}

/** 一角网点（海报纸片上那种印刷网点）：从 (cx, cy) 那角往外点越来越小，只画在当前裁剪区里 */
export function halftone(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, corner: number, cell: number): void {
  const cx = corner % 2 === 0 ? x : x + w
  const cy = corner < 2 ? y + h : y
  const far = Math.hypot(w, h) * 0.75
  ctx.fillStyle = color
  for (let yy = y + cell / 2; yy < y + h; yy += cell) {
    for (let xx = x + cell / 2; xx < x + w; xx += cell) {
      const d = Math.hypot(xx - cx, yy - cy) / far
      const rr = cell * 0.48 * (1 - d)
      if (rr < cell * 0.06) continue
      ctx.beginPath()
      ctx.arc(xx, yy, rr, 0, TAU)
      ctx.fill()
    }
  }
}

/** 纸贴在纸上的投影（很近、很软、偏紫红的影子） */
export function paperShadow(ctx: Ctx, S: number, lift = 1): void {
  ctx.shadowColor = `rgba(70,10,35,${0.18 + 0.14 * lift})`
  ctx.shadowBlur = S * (0.008 + 0.022 * lift)
  ctx.shadowOffsetX = S * 0.002 * lift
  ctx.shadowOffsetY = S * (0.004 + 0.01 * lift)
}

/** 一条半透明胶带（以中心为原点画，调用前 translate / rotate 好） */
export function tape(ctx: Ctx, w: number, h: number, color: string): void {
  ctx.save()
  ctx.fillStyle = color
  ctx.beginPath()
  // 两头是撕出来的锯齿
  const teeth = 5
  ctx.moveTo(-w / 2, -h / 2)
  ctx.lineTo(w / 2, -h / 2)
  for (let i = 1; i <= teeth; i += 1) ctx.lineTo(w / 2 + (i % 2 ? h * 0.08 : 0), -h / 2 + (h * i) / teeth)
  ctx.lineTo(-w / 2, h / 2)
  for (let i = teeth - 1; i >= 0; i -= 1) ctx.lineTo(-w / 2 - (i % 2 ? h * 0.08 : 0), -h / 2 + (h * i) / teeth)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.25)'
  ctx.fillRect(-w / 2, -h / 2, w, h * 0.3)
  ctx.restore()
}

/** 撕边（一条边起伏）的多边形：dir 是撕边在哪一边；x0..x1 / y0..y1 是这张纸 */
export function tornSheet(x0: number, y0: number, x1: number, y1: number, edge: 'top' | 'left' | 'right', amp: number, seed: number): Path2D {
  const p = new Path2D()
  const r = rand(seed)
  const n = 26
  if (edge === 'top') {
    p.moveTo(x0, y1)
    for (let i = 0; i <= n; i += 1) p.lineTo(x0 + ((x1 - x0) * i) / n, y0 + (r() - 0.5) * amp * 2 + Math.sin(i * 1.7) * amp * 0.5)
    p.lineTo(x1, y1)
  } else if (edge === 'left') {
    p.moveTo(x1, y0)
    for (let i = 0; i <= n; i += 1) p.lineTo(x0 + (r() - 0.5) * amp * 2 + Math.sin(i * 1.7) * amp * 0.5, y0 + ((y1 - y0) * i) / n)
    p.lineTo(x1, y1)
  } else {
    p.moveTo(x0, y0)
    for (let i = 0; i <= n; i += 1) p.lineTo(x1 + (r() - 0.5) * amp * 2 + Math.sin(i * 1.7) * amp * 0.5, y0 + ((y1 - y0) * i) / n)
    p.lineTo(x0, y1)
  }
  p.closePath()
  return p
}

/**
 * 纸飘落翻正：k 0..1 →（往下落的距离、转的角度、横向缩放 = 翻面、离桌面的高度 = 投影）。
 * 前 60% 是翻着面从上面飘下来（左右摆两下），后面落到桌上轻轻弹一下压平。
 */
export function flutter(k: number, sign: number): { dy: number; rot: number; sx: number; lift: number } {
  const x = clamp01(k)
  const e = easeOut(x)
  const swing = Math.sin(x * Math.PI * 2.2) * (1 - x) * 0.32
  const flip = Math.cos((1 - easeBack(x, 1.4)) * Math.PI * 0.5)
  return { dy: -(1 - e), rot: sign * (0.6 * (1 - e) + swing), sx: clamp(flip, 0.04, 1.06), lift: 1 - easeInOut(x) * 0.8 }
}

/** 纸被吹走：k 0..1 →（往旁边飞的距离、转、透明） */
export function blowAway(k: number, sign: number): { dx: number; dy: number; rot: number; a: number } {
  const x = clamp01(k)
  // 往旁边吹出去（稍微往上飘一点），不往下掉：下面是字幕
  return { dx: sign * x * x * 0.8, dy: -x * 0.12, rot: sign * x * 2.4, a: 1 - x }
}

// ── 剪报字 ───────────────────────────────────────────────────────────

const MIX_FONTS = ['serif', 'anton', 'cormorant', 'unbounded', 'pixel', 'douyin', 'kuaile', 'sans']

export type TileLook = { tile: 'mg' | 'ink' | 'white' | 'none'; font: string; rot: number; ar: number; dy: number; corner: number; scale: number }

/** 第 i 个字的纸片样子（按字和位置定死，每一帧都一样） */
export function tileLook(ch: string, i: number, mix: boolean, seed: number): TileLook {
  const h = (k: number): number => hash(seed * 13.1 + i * 7.3 + ch.charCodeAt(0) * 0.37 + k * 101.7)
  const kinds: TileLook['tile'][] = ['mg', 'ink', 'white', 'mg', 'none', 'ink']
  return {
    tile: kinds[Math.floor(h(1) * kinds.length) % kinds.length],
    font: mix ? MIX_FONTS[Math.floor(h(2) * MIX_FONTS.length) % MIX_FONTS.length] : 'douyin',
    rot: (h(3) - 0.5) * 0.42,
    ar: 0.86 + h(4) * 0.3,
    dy: (h(5) - 0.5) * 0.16,
    corner: Math.floor(h(6) * 4) % 4,
    scale: 0.88 + h(7) * 0.26
  }
}

/** 一张字纸片，以中心为原点（size = 字号）；返回纸片宽 */
export function letterTile(ctx: Ctx, ch: string, size: number, look: TileLook, pal: Pal, S: number, lift: number): number {
  setFont(ctx, size, { family: look.font, weight: 900 })
  const gw = ctx.measureText(ch).width
  const w = Math.max(size * 0.78, gw + size * 0.3) * look.ar
  const h = size * 1.12
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  if (look.tile === 'none') {
    // 没有纸片：藏青字 + 白色粗模切边（海报里的 10、30 那样）
    ctx.save()
    paperShadow(ctx, S, lift * 0.6)
    ctx.lineJoin = 'round'
    ctx.lineWidth = size * 0.22
    ctx.strokeStyle = '#ffffff'
    ctx.strokeText(ch, 0, size * 0.04)
    ctx.restore()
    ctx.fillStyle = css(pal.ink)
    ctx.fillText(ch, 0, size * 0.04)
    return gw + size * 0.2
  }
  const fill = look.tile === 'mg' ? css(pal.mg) : look.tile === 'ink' ? css(pal.ink) : '#ffffff'
  ctx.save()
  paperShadow(ctx, S, lift)
  ctx.fillStyle = fill
  ctx.fillRect(-w / 2, -h / 2, w, h)
  ctx.restore()
  ctx.save()
  ctx.beginPath()
  ctx.rect(-w / 2, -h / 2, w, h)
  ctx.clip()
  if (look.tile !== 'white') halftone(ctx, -w / 2, -h / 2, w, h, look.tile === 'mg' ? mixW(pal.mg, -0.35, 0.55) : mixW(pal.ink, 0.25, 0.7), look.corner, size * 0.09)
  ctx.restore()
  if (look.tile === 'white') {
    ctx.strokeStyle = css(pal.ink, 0.85)
    ctx.lineWidth = Math.max(1, size * 0.02)
    ctx.strokeRect(-w / 2, -h / 2, w, h)
  }
  ctx.fillStyle = look.tile === 'mg' ? css(pal.ink) : look.tile === 'ink' ? '#ffffff' : css(pal.mg)
  ctx.fillText(ch, 0, size * 0.04)
  return w
}

/** 一串剪报字的宽度（排版用，和 letterTile 量法一样） */
export function lettersWidth(ctx: Ctx, chars: string[], size: number, mix: boolean, seed: number): number[] {
  return chars.map((ch, i) => {
    if (ch === ' ') return size * 0.35
    const look = tileLook(ch, i, mix, seed)
    setFont(ctx, size * look.scale, { family: look.font, weight: 900 })
    const gw = ctx.measureText(ch).width
    return (look.tile === 'none' ? gw + size * look.scale * 0.2 : Math.max(size * look.scale * 0.78, gw + size * look.scale * 0.3) * look.ar) + size * 0.04
  })
}

// ── 排版区 ───────────────────────────────────────────────────────────

/** 避开人脸的一块区域（竖屏胸前，横屏人旁边） */
export function zoneOf(pos: string, W: number, H: number, face: Box, land: boolean, hFrac: number): Box {
  const fcx = face.x + face.w / 2
  const chin = face.y + face.h
  if (land || pos === 'left' || pos === 'right') {
    const right = pos === 'right' || (pos !== 'left' && fcx < W / 2)
    const w = land ? W * 0.42 : W * 0.46
    const x = right ? Math.max(W * 0.5, face.x + face.w * 1.25) : Math.min(W * 0.5 - w, face.x - face.w * 0.25 - w)
    return { x: clamp(x, W * 0.04, W * 0.96 - w), y: H * 0.16, w, h: H * 0.66 }
  }
  const h = H * hFrac
  // 下沿停在 0.75：字幕在 0.8 左右，纸片不压字幕
  const floor = H * 0.75
  if (pos === 'top') return { x: W * 0.07, y: H * 0.07, w: W * 0.86, h: Math.max(H * 0.1, Math.min(h, face.y - H * 0.09)) }
  if (pos === 'middle') return { x: W * 0.07, y: H * 0.5 - h / 2, w: W * 0.86, h }
  if (pos === 'bottom') return { x: W * 0.07, y: floor - h, w: W * 0.86, h }
  // 胸前：下巴往下再让 0.6 张脸（人脸框常常没框到下巴）
  // 人脸框是整段量的一个框，人一低头 / 前倾下巴就到框外了，所以多让一点（0.9 张脸）
  // 近景下巴往下没多少地方：区变矮（纸片跟着缩小），不往上挪去压下巴；最矮留 0.11 画面高
  const y = clamp(Math.max(chin + face.h * 0.9, H * 0.5), H * 0.3, floor - H * 0.11)
  return { x: W * 0.07, y, w: W * 0.86, h: Math.min(h, floor - y) }
}

export function lifeOf(v: MotionValues, item: FxItem, inDef: number, outDef: number): { t: number; dur: number; k: number; kOut: number; outK: number } {
  const t = timeOf(item)
  const dur = Math.max(0.2, item.duration ?? 4)
  const inSec = clamp(wnum(v, 'inSec', inDef), 0.05, 4)
  const outSec = clamp(wnum(v, 'outSec', outDef), 0, 3)
  const outK = outSec > 0.01 ? clamp01(1 - (dur - t) / outSec) : 0
  return { t, dur, k: clamp01(t / inSec), kOut: outSec > 0.01 ? easeInOut((dur - t) / outSec) : 1, outK }
}

export const overlap = (a: Box, b: Box, pad = 0): boolean => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad

// ── fx-eb3-kframe 纸页窗框（常驻） ───────────────────────────────────

/** 主画面按人脸取景画进 (x, y, w, h)：脸在 40% 高处，任何时候都铺满不露底 */
export function drawFramed(ctx: Ctx, snap: HTMLCanvasElement, box: Box, face: Box, x: number, y: number, w: number, h: number, W: number, H: number): void {
  drawHostFramed(ctx, snap, box, W, H, face, { x, y, w, h }, 0, .1, 1)
}

/** 小号信息字（左 / 右对齐，/ 换行），返回占的高度 */
export function infoLines(ctx: Ctx, raw: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign, boldFirst = true): number {
  const lines = raw.split('/').map((s) => s.trim()).filter(Boolean)
  ctx.textAlign = align
  ctx.textBaseline = 'top'
  ctx.fillStyle = color
  lines.forEach((line, i) => {
    setFont(ctx, size, { family: 'sans', weight: boldFirst && i === 0 ? 800 : 600 })
    ctx.fillText(line, x, y + i * size * 1.3)
  })
  return lines.length * size * 1.3
}

const COORDS = ['126.144.0005', '35.840N', '2.182.400M', '07.31.1129', '58.2E']

function paintFrame(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const { t, k } = lifeOf(v, item, 0.7, 0)
  const snap = tools.snapshot('eb3-kframe', work)
  if (!snap) return
  const pal = palOf(v)
  const m = clamp(wnum(v, 'margin', 0.06), 0.02, 0.15) * S
  const bottomRaw = wstr(v, 'bottom', '').trim()
  // 照片纸窗：上面留一条给两角小字，下面多留给信息字
  const topRoom = m * 1.5
  const botRoom = bottomRaw ? m * (land ? 2.6 : 3.4) : m * 1.4
  const win: Box = { x: m, y: topRoom, w: W - m * 2, h: H - topRoom - botRoom }
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const bg = gridPaper(W, H, pal)
  if (bg) ctx.drawImage(bg, 0, 0)
  else {
    ctx.fillStyle = css(pal.paper)
    ctx.fillRect(0, 0, W, H)
  }
  // 空白处的小坐标（粉色细字）
  if (boolParam(v, 'coords', true)) {
    ctx.save()
    ctx.globalAlpha = clamp01((t - 0.3) / 0.6)
    setFont(ctx, S * 0.016, { family: 'mono', weight: 500 })
    ctx.fillStyle = mixW(pal.mg, 0.25, 0.85)
    ctx.textBaseline = 'middle'
    const spots: Array<[number, number, number]> = [
      [m * 0.5, win.y + win.h * 0.28, -Math.PI / 2],
      [W - m * 0.5, win.y + win.h * 0.62, Math.PI / 2],
      [W - m * 0.5, win.y + win.h * 0.15, Math.PI / 2]
    ]
    spots.forEach(([x, y, a], i) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(a)
      ctx.textAlign = 'center'
      ctx.fillText(COORDS[i], 0, 0)
      ctx.restore()
    })
    ctx.restore()
  }
  // 窗后面露出一角的两片纸（左上玫红网点、右下藏青），在窗下面
  const scraps = boolParam(v, 'scraps', true)
  const bob = (i: number): number => Math.sin(t * 0.9 + i * 1.7) * S * 0.003
  if (scraps) {
    // 右边一片从窗后探出半张（避开右上角的小字），左下一片
    const pieces: Array<[number, number, number, number, 'mg' | 'ink']> = [
      [win.x + win.w + S * 0.01, win.y + win.h * 0.32, S * 0.12, 0.22, 'mg'],
      [win.x - S * 0.015, win.y + win.h * 0.9, S * 0.12, -0.18, 'ink']
    ]
    pieces.forEach(([x, y, s, rot, kind], i) => {
      const kk = flutter(clamp01((t - 0.15 - i * 0.12) / 0.8), i % 2 ? -1 : 1)
      if (t < 0.15 + i * 0.12) return
      ctx.save()
      ctx.translate(x, y + bob(i) + kk.dy * S * 0.12)
      ctx.rotate(rot + kk.rot)
      ctx.scale(kk.sx, 1)
      ctx.save()
      paperShadow(ctx, S, kk.lift)
      ctx.fillStyle = kind === 'mg' ? css(pal.mg) : css(pal.ink)
      ctx.fillRect(-s / 2, -s / 2, s, s)
      ctx.restore()
      ctx.beginPath()
      ctx.rect(-s / 2, -s / 2, s, s)
      ctx.clip()
      halftone(ctx, -s / 2, -s / 2, s, s, kind === 'mg' ? mixW(pal.mg, -0.35, 0.6) : mixW(pal.ink, 0.3, 0.7), i * 3, s * 0.07)
      ctx.restore()
    })
  }
  // 照片纸窗：从上面飘下来落正，之后轻轻呼吸
  const fl = flutter(k, 1)
  const sway = clamp01(wnum(v, 'sway', 0.5))
  const tilt = (clamp(wnum(v, 'tilt', -1.2), -6, 6) * Math.PI) / 180
  const rot = tilt + fl.rot * 0.25 + Math.sin(t * 0.55) * 0.004 * sway
  const lift = fl.lift * 0.8 + 0.25 + Math.sin(t * 0.7) * 0.06 * sway
  const bw = S * 0.013
  ctx.save()
  ctx.translate(win.x + win.w / 2, win.y + win.h / 2 + fl.dy * S * 0.18 + Math.sin(t * 0.8) * S * 0.0025 * sway)
  ctx.rotate(rot)
  ctx.scale(lerpN(0.96, 1, easeOut(k)), lerpN(0.96, 1, easeOut(k)))
  ctx.save()
  paperShadow(ctx, S, lift)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(-win.w / 2 - bw, -win.h / 2 - bw, win.w + bw * 2, win.h + bw * 2)
  ctx.restore()
  ctx.save()
  ctx.beginPath()
  ctx.rect(-win.w / 2, -win.h / 2, win.w, win.h)
  ctx.clip()
  ctx.translate(-(win.x + win.w / 2), -(win.y + win.h / 2))
  // 原位会在跨画幅或靠边人像中露出纸底。保留同画幅、头部已安全的人像位置。
  const face = faceRect(item, box, snap)
  const centered = Math.abs(face.x + face.w/2 - W/2) < win.w*.045
  if (centered && face.y - face.h*.55 >= win.y + win.h*.08 && face.y + face.h*1.09 <= win.y + win.h*.92 &&
      box.x <= win.x && box.y <= win.y && box.x+box.w >= win.x+win.w && box.y+box.h >= win.y+win.h) ctx.drawImage(snap, 0, 0)
  else drawHostFramed(ctx, snap, box, W, H, face, win, .47, .14, 1)
  ctx.restore()
  // 两角胶带
  const tw = S * 0.13
  const th = S * 0.036
  ctx.save()
  ctx.translate(-win.w / 2 + tw * 0.25, -win.h / 2 + th * 0.1)
  ctx.rotate(-0.7)
  tape(ctx, tw, th, mixW(pal.mg, 0.45, 0.62))
  ctx.restore()
  ctx.save()
  ctx.translate(win.w / 2 - tw * 0.25, -win.h / 2 + th * 0.1)
  ctx.rotate(0.7)
  tape(ctx, tw, th, 'rgba(255,255,255,0.7)')
  ctx.restore()
  ctx.restore()
  // 上面两角小字
  const top = wstr(v, 'top', '').split('|').map((s) => s.trim())
  const ka = clamp01((t - 0.2) / 0.5)
  if (ka > 0) {
    ctx.save()
    ctx.globalAlpha = ka
    const ts = S * 0.019
    if (top[0]) infoLines(ctx, top[0], m, topRoom * 0.18, ts, css(pal.ink), 'left')
    if (top[1]) infoLines(ctx, top[1], W - m, topRoom * 0.18, ts, css(pal.ink), 'right')
    ctx.restore()
  }
  // 下面信息：前几行小、最后一行粗大（海报底部的日期那样）；右下角小字块
  if (bottomRaw) {
    const lines = bottomRaw.split('|').map((s) => s.trim()).filter(Boolean)
    const big = S * (land ? 0.05 : 0.058)
    const small = big * 0.36
    let y = H - m * 0.7 - big
    ctx.save()
    ctx.globalAlpha = clamp01((t - 0.35) / 0.5)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillStyle = css(pal.ink)
    setFont(ctx, big, { family: 'sans', weight: 900 })
    const last = lines[lines.length - 1] ?? ''
    let bs = big
    const maxW = W * (wstr(v, 'tag', '').trim() ? 0.6 : 0.88)
    const lw = ctx.measureText(last).width
    if (lw > maxW) bs = (big * maxW) / lw
    setFont(ctx, bs, { family: 'sans', weight: 900 })
    ctx.fillText(last, m, y + (big - bs))
    for (let i = lines.length - 2; i >= 0; i -= 1) {
      y -= small * (i === lines.length - 2 ? 1.6 : 1.35)
      setFont(ctx, i === 0 && lines.length > 2 ? small * 1.35 : small, { family: 'sans', weight: i === 0 ? 900 : 600 })
      if (i === 0 && lines.length > 2) y -= small * 0.4
      ctx.fillText(lines[i], m, y)
    }
    ctx.restore()
  }
  const tag = wstr(v, 'tag', '').trim()
  if (tag) {
    const ts = S * 0.02
    const lines = tag.split('|').map((s) => s.trim()).filter(Boolean)
    ctx.save()
    ctx.globalAlpha = clamp01((t - 0.45) / 0.5)
    ctx.textAlign = 'right'
    ctx.textBaseline = 'bottom'
    ctx.fillStyle = css(pal.ink)
    lines.forEach((line, i) => {
      setFont(ctx, i === 0 ? ts * 1.35 : ts, { family: i === 0 ? 'anton' : 'sans', weight: i === 0 ? 400 : 700 })
      ctx.fillText(line, W - m, H - m * 0.7 - (lines.length - 1 - i) * ts * 1.45)
    })
    ctx.restore()
  }
  ctx.restore()
}

const lerpN = (a: number, b: number, t: number): number => a + (b - a) * t

// ── fx-eb3-kletters 剪报字 ──────────────────────────────────────────

export type Placed = { ch: string; x: number; y: number; rot: number; size: number; look: TileLook; i: number }

/**
 * 绕着头排一圈弧：一个椭圆的上半圈（-160°..-20°），椭圆横向让开脸 + 头发、纵向让开头顶；
 * 每张字纸片都不能压到脸（脸框往外扩一圈当头发），也不能出画。放不下（字号缩到 0.6 倍还不行）返回 null。
 * behind = 字在抠像的人身后（章节页）：被头挡住一截正是要的样子，只管不出画。
 */
export function arcLetters(ctx: Ctx, lines: string[], face: Box, size0: number, mix: boolean, W: number, H: number, seed: number, behind = false): Placed[] | null {
  const chars = Array.from(lines.join(' ')).filter((c) => c !== ' ')
  if (!chars.length) return null
  const cx = face.x + face.w / 2
  const cy = face.y + face.h * 0.5
  const head: Box = { x: face.x - face.w * 0.28, y: face.y - face.h * 0.42, w: face.w * 1.56, h: face.h * 1.5 }
  const margin = Math.min(W, H) * 0.025
  for (const shrink of [1, 0.85, 0.72, 0.6]) {
    const size = size0 * shrink
    const rx = face.w * 0.78 + size * 0.95
    const ry = face.h * 0.92 + size * 0.75
    const ws = lettersWidth(ctx, chars, size, mix, seed)
    const total = ws.reduce((a, b) => a + b, 0)
    // 椭圆上半圈的弧长（近似）；字排在中间那段，按弧长等距
    const a0 = (-160 * Math.PI) / 180
    const a1 = (-20 * Math.PI) / 180
    const N = 120
    const pts: Array<{ x: number; y: number; a: number; s: number }> = []
    let acc = 0
    for (let j = 0; j <= N; j += 1) {
      const a = a0 + ((a1 - a0) * j) / N
      const x = cx + Math.cos(a) * rx
      const y = cy + Math.sin(a) * ry
      if (j) acc += Math.hypot(x - pts[j - 1].x, y - pts[j - 1].y)
      pts.push({ x, y, a, s: acc })
    }
    if (total > acc) continue
    const start = (acc - total) / 2
    const out: Placed[] = []
    let s = start
    let ok = true
    chars.forEach((ch, i) => {
      if (!ok) return
      const look = tileLook(ch, i, mix, seed)
      const at = s + ws[i] / 2
      const p = pts.find((q) => q.s >= at) ?? pts[pts.length - 1]
      const sz = size * look.scale
      const box: Box = { x: p.x - sz * 0.55, y: p.y - sz * 0.6, w: sz * 1.1, h: sz * 1.2 }
      if (box.x < margin || box.y < margin || box.x + box.w > W - margin || box.y + box.h > H - margin || (!behind && overlap(box, head))) ok = false
      // 切线方向：沿着椭圆转
      const tan = Math.atan2(Math.cos(p.a) * ry, -Math.sin(p.a) * rx)
      out.push({ ch, x: p.x, y: p.y + look.dy * size * 0.5, rot: tan + look.rot * 0.5, size: sz, look, i })
      s += ws[i]
    })
    if (ok) return out
  }
  return null
}

/** 排剪报字：row 一行行居中；arc 绕着头的上半圈（放不下退回 row）；scatter 在区里错落 */
export function placeLetters(ctx: Ctx, lines: string[], layout: string, zone: Box, face: Box, size0: number, mix: boolean, W: number, H: number, seed: number): Placed[] {
  if (layout === 'arc') {
    const arc = arcLetters(ctx, lines, face, size0, mix, W, H, seed)
    if (arc) return arc
    // 头上方 / 两侧放不下一圈弧（近景脸太大、头顶贴着画面上沿）：退回成一行，排在 zone 里
    layout = 'row'
  }
  const out: Placed[] = []
  let idx = 0
  // 行 / 散：先按区宽定字号
  let size = size0
  for (const line of lines) {
    const w = lettersWidth(ctx, Array.from(line), size, mix, seed).reduce((p, q) => p + q, 0)
    if (w > zone.w) size *= zone.w / w
  }
  const lh = size * (layout === 'scatter' ? 1.5 : 1.28)
  if (lh * lines.length > zone.h) size *= zone.h / (lh * lines.length)
  const lineH = size * (layout === 'scatter' ? 1.5 : 1.28)
  let y = zone.y + zone.h / 2 - (lineH * (lines.length - 1)) / 2
  lines.forEach((line, li) => {
    const chars = Array.from(line)
    const ws = lettersWidth(ctx, chars, size, mix, seed + li)
    const total = ws.reduce((a, b) => a + b, 0)
    let x = zone.x + zone.w / 2 - total / 2 + (layout === 'scatter' ? (li % 2 ? 1 : -1) * size * 0.4 : 0)
    chars.forEach((ch, ci) => {
      if (ch !== ' ') {
        const look = tileLook(ch, idx, mix, seed)
        const jy = layout === 'scatter' ? (hash(idx * 3.7 + seed) - 0.5) * size * 0.5 : look.dy * size
        out.push({ ch, x: x + ws[ci] / 2, y: y + jy, rot: look.rot * (layout === 'scatter' ? 1.6 : 1), size: size * look.scale, look, i: idx })
      }
      x += ws[ci]
      idx += 1
    })
    y += lineH
  })
  return out
}

/** 画一组剪报字：每个字依次飘落翻正（stagger 秒一个），之后轻轻摆；结尾依次被吹走 */
export function drawLetters(ctx: Ctx, placed: Placed[], t: number, inSec: number, outK: number, pal: Pal, S: number, stagger: number): void {
  const n = placed.length
  placed.forEach((p, j) => {
    const sign = j % 2 ? -1 : 1
    const kin = clamp01((t - j * stagger) / inSec)
    if (kin <= 0) return
    const f = flutter(kin, sign)
    const ko = clamp01(outK * 1.6 - ((n - 1 - j) / Math.max(1, n)) * 0.6)
    const bl = blowAway(ko, sign)
    if (bl.a <= 0.01) return
    ctx.save()
    ctx.globalAlpha *= clamp01(kin * 4) * bl.a
    ctx.translate(p.x + bl.dx * S, p.y + f.dy * S * 0.2 + bl.dy * S)
    ctx.rotate(p.rot + f.rot + bl.rot + (kin >= 1 ? Math.sin(t * 1.4 + j) * 0.025 : 0))
    ctx.scale(f.sx, 1)
    letterTile(ctx, p.ch, p.size, p.look, pal, S, Math.max(f.lift, ko))
    ctx.restore()
  })
}

function paintLetters(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues): void {
  const { W, H, S, land } = frameOf(work)
  const { t, outK, kOut } = lifeOf(v, item, 0.7, 0.45)
  if (kOut <= 0.001 && outK >= 1) return
  const pal = palOf(v)
  const lines = wstr(v, 'text', '').split('|').map((s) => s.trim()).filter(Boolean)
  if (!lines.length) return
  const face = faceRect(item, box, null)
  const layout = wstr(v, 'layout', 'row')
  const zone = zoneOf(wstr(v, 'pos', 'auto'), W, H, face, land, 0.26)
  const size = clamp(wnum(v, 'size', 0.12), 0.02, 0.4) * S
  const mix = boolParam(v, 'mix', true)
  const placed = placeLetters(ctx, lines, layout, zone, face, size, mix, W, H, 5)
  const inSec = clamp(wnum(v, 'inSec', 0.7), 0.1, 3)
  const stagger = Math.min(0.09, (inSec * 0.9) / Math.max(1, placed.length))
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  drawLetters(ctx, placed, t, Math.max(0.25, inSec * 0.6), outK, pal, S, stagger)
  ctx.restore()
}

// ── fx-eb3-kphoto 纸片素材 ─────────────────────────────────────────

/** 一张白边照片纸，以中心为原点：投影 → 白边（下边厚一点）→ 画面 → 顶上一条胶带 → 左下角一枚剪报小标签 */
export function photoPaper(ctx: Ctx, pict: Pict | null, w: number, h: number, S: number, pal: Pal, labelText: string, lift: number, seed: number): void {
  const bw = Math.max(3, S * 0.012)
  ctx.save()
  paperShadow(ctx, S, lift)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(-w / 2 - bw, -h / 2 - bw, w + bw * 2, h + bw * 3.2)
  ctx.restore()
  ctx.save()
  ctx.beginPath()
  ctx.rect(-w / 2, -h / 2, w, h)
  ctx.clip()
  if (pict) {
    const s = Math.max(w / pict.iw, h / pict.ih)
    ctx.drawImage(pict.img, -pict.iw * s * 0.5, -pict.ih * s * 0.5, pict.iw * s, pict.ih * s)
  } else {
    ctx.fillStyle = mixW(pal.mg, 0.55)
    ctx.fillRect(-w / 2, -h / 2, w, h)
    halftone(ctx, -w / 2, -h / 2, w, h, mixW(pal.mg, 0.1, 0.5), 1, S * 0.022)
  }
  ctx.restore()
  ctx.save()
  ctx.translate(0, -h / 2 - bw * 0.4)
  ctx.rotate((hash(seed) - 0.5) * 0.25)
  tape(ctx, Math.min(w * 0.36, S * 0.16), S * 0.034, mixW(pal.mg, 0.5, 0.6))
  ctx.restore()
  if (labelText) {
    const size = clamp(Math.min(w, h) * 0.2, S * 0.042, S * 0.07)
    const chars = Array.from(labelText).slice(0, 8)
    const ws = lettersWidth(ctx, chars, size, true, seed)
    const total = ws.reduce((a, b) => a + b, 0)
    let x = -w / 2 + bw - total * 0.05
    const y = h / 2 + bw * 0.6
    chars.forEach((ch, i) => {
      if (ch !== ' ') {
        const look = tileLook(ch, i, true, seed)
        ctx.save()
        ctx.translate(x + ws[i] / 2, y + look.dy * size)
        ctx.rotate(look.rot * 0.7)
        letterTile(ctx, ch, size * look.scale, look, pal, S, 0.3)
        ctx.restore()
      }
      x += ws[i]
    })
  }
}

function paintPhoto(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const { t, dur, outK, kOut } = lifeOf(v, item, 0.6, 0.35)
  if (kOut <= 0.001 && outK >= 1) return
  const pal = palOf(v)
  const face = faceRect(item, box, null)
  const list = Array.from({ length: 4 }, (_, i) => pictOf(tools.image(wstr(v, i ? `img${i + 1}` : 'img', '')) ?? null))
  const labels = listOf(wstr(v, 'items', ''))
  let last = -1
  list.forEach((p, i) => {
    if (p) last = i
  })
  const layout = wstr(v, 'layout', 'single')
  const n = clamp(Math.max(last + 1, labels.length, layout === 'pair' ? 2 : 1), 1, 4)
  const cues = cueTimes(v, n, dur, false)
  const c = cueIndex(cues, t)
  const inSec = clamp(wnum(v, 'inSec', 0.6), 0.1, 2)
  const zone0 = zoneOf(wstr(v, 'pos', 'auto'), W, H, face, land, 0.36)
  const zw = Math.min(zone0.w, W * clamp(wnum(v, 'size', 0.78), 0.3, 1))
  const zone: Box = { x: zone0.x + (zone0.w - zw) / 2, y: zone0.y, w: zw, h: zone0.h * 0.86 }
  const sizeOf = (p: Pict | null, maxW: number, maxH: number): { w: number; h: number } => {
    const ar = clamp(p ? p.iw / Math.max(1, p.ih) : 1.3, 0.62, 1.9)
    let w = maxW
    let h = w / ar
    if (h > maxH) {
      h = maxH
      w = h * ar
    }
    return { w, h }
  }
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  // 一张照片纸：k 0..1 翻着面飘进来；push 0..1 被下一张推开（往左下滑、淡出）
  const deal = (i: number, k: number, cx: number, cy: number, w: number, h: number, push = 0, under = 0): void => {
    if (k <= 0) return
    const sign = i % 2 === 0 ? 1 : -1
    const f = flutter(k, sign)
    const bl = blowAway(clamp01(outK * 1.5 - i * 0.12), -sign)
    const a = clamp01(k * 4) * (1 - push) * bl.a
    if (a <= 0.01) return
    const restRot = (hash(i * 5.3 + 1) - 0.5) * 0.09 + under * sign * 0.05
    ctx.save()
    ctx.globalAlpha *= a
    ctx.translate(cx - push * W * 0.25 + f.dy * -sign * S * 0.12 + bl.dx * S + under * sign * S * 0.025, cy + f.dy * S * 0.25 + push * S * 0.06 + bl.dy * S - under * S * 0.015)
    ctx.rotate(restRot + f.rot * 0.7 - push * 0.25 + bl.rot)
    ctx.scale(f.sx, 1)
    photoPaper(ctx, list[i] ?? null, w, h, S, pal, labels[i] ?? '', Math.max(f.lift, push), i * 11 + 3)
    ctx.restore()
  }
  if (layout === 'pair') {
    const gap = S * 0.035
    for (let i = 0; i < Math.min(2, n); i += 1) {
      const { w, h } = sizeOf(list[i] ?? null, (zone.w - gap) / 2, zone.h)
      deal(i, (t - cues[i]) / inSec, zone.x + (i ? zone.w * 0.75 + gap / 4 : zone.w * 0.25 - gap / 4), zone.y + zone.h / 2, w, h)
    }
  } else {
    const cx = zone.x + zone.w / 2
    const cy = zone.y + zone.h / 2
    for (let i = 0; i <= c; i += 1) {
      const { w, h } = sizeOf(list[i] ?? null, zone.w, zone.h)
      const k = (t - cues[i]) / inSec
      if (layout === 'stack') deal(i, k, cx, cy, w, h, 0, c - i)
      else {
        // 单张：被下一张压上来时滑走（下一张落下的前一半时间里）
        const push = i < c ? clamp01((t - cues[i + 1]) / (inSec * 0.7)) : 0
        if (push >= 1) continue
        deal(i, k, cx, cy, w, h, easeInOut(push))
      }
    }
  }
  ctx.restore()
}

// ── fx-eb3-ksticker 模切贴纸 ───────────────────────────────────────

export type StickerShape = 'pill' | 'circle' | 'burst' | 'tag'

export function stickerPath(shape: StickerShape, w: number, h: number): Path2D {
  const p = new Path2D()
  if (shape === 'circle') {
    p.arc(0, 0, Math.max(w, h) / 2, 0, TAU)
    return p
  }
  if (shape === 'burst') {
    const n = 14
    const R0 = Math.max(w, h) / 2
    for (let i = 0; i < n * 2; i += 1) {
      const rr = i % 2 === 0 ? R0 : R0 * 0.8
      const a = (i / (n * 2)) * TAU - Math.PI / 2
      if (i === 0) p.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
      else p.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
    }
    p.closePath()
    return p
  }
  if (shape === 'tag') {
    const r = h * 0.18
    p.moveTo(-w / 2 + h * 0.4, -h / 2)
    p.lineTo(w / 2 - r, -h / 2)
    p.arcTo(w / 2, -h / 2, w / 2, h / 2, r)
    p.arcTo(w / 2, h / 2, -w / 2, h / 2, r)
    p.lineTo(-w / 2 + h * 0.4, h / 2)
    p.lineTo(-w / 2, 0)
    p.closePath()
    p.moveTo(-w / 2 + h * 0.42 + h * 0.09, 0)
    p.arc(-w / 2 + h * 0.42, 0, h * 0.09, 0, TAU)
    return p
  }
  p.addPath(rrPath(-w / 2, -h / 2, w, h, h / 2))
  return p
}

/** 贴纸尺寸：圆 / 爆炸星是正的，胶囊 / 标签按字宽 */
export function stickerSize(ctx: Ctx, text: string, shape: StickerShape, size: number): { w: number; h: number; fs: number } {
  const fs = size * 0.36
  setFont(ctx, fs, { family: 'douyin', weight: 900 })
  const tw = ctx.measureText(text).width
  if (shape === 'circle' || shape === 'burst') {
    const d = Math.max(size * 0.8, tw + fs * (shape === 'burst' ? 1.6 : 1.1))
    return { w: d, h: d, fs: Math.min(fs, (d * 0.62) / Math.max(1, tw / fs)) }
  }
  return { w: tw + fs * (shape === 'tag' ? 2.1 : 1.5), h: fs * 1.9, fs }
}

/**
 * 一张模切贴纸，以中心为原点。peel 0..1：右上角卷起来的那块从大到小（压平），卷起来的背面是白纸 + 一点灰的阴影。
 */
export function sticker(ctx: Ctx, text: string, shape: StickerShape, w: number, h: number, fs: number, look: number, pal: Pal, S: number, peel: number): void {
  const body = stickerPath(shape, w, h)
  const edge = Math.max(3, S * 0.011)
  const fill = look % 2 === 0 ? css(pal.mg) : css(pal.ink)
  const ink = look % 2 === 0 ? css(pal.ink) : '#ffffff'
  const L = Math.max(w, h) * 3
  const fold = (1 - easeOut(peel)) * Math.min(w, h) * 0.85
  // 卷角：沿一条 45° 折线 x − y = d 把右上角折回来。d 越小折得越多；peel = 1 时 d 超出贴纸，等于没折
  const d = w / 2 + h / 2 + edge * 2 - fold
  /** 折线这一边（x − y ≤ d，贴纸留下的部分） */
  const keep = (): void => {
    ctx.beginPath()
    ctx.moveTo(-L, -L)
    ctx.lineTo(d - L, -L)
    ctx.lineTo(L, L - d)
    ctx.lineTo(L, L)
    ctx.lineTo(-L, L)
    ctx.closePath()
  }
  /** 折线另一边（x − y ≥ d，卷起来的那块） */
  const flap = (): void => {
    ctx.beginPath()
    ctx.moveTo(d - L, -L)
    ctx.lineTo(L, -L)
    ctx.lineTo(L, L - d)
    ctx.closePath()
  }
  ctx.save()
  if (fold > 0.5) {
    keep()
    ctx.clip()
  }
  ctx.save()
  paperShadow(ctx, S, 0.35 + (1 - peel) * 0.5)
  ctx.lineJoin = 'round'
  ctx.lineWidth = edge * 2
  ctx.strokeStyle = '#ffffff'
  ctx.stroke(body)
  ctx.fillStyle = '#ffffff'
  ctx.fill(body)
  ctx.restore()
  ctx.fillStyle = fill
  ctx.fill(body)
  ctx.save()
  ctx.clip(body)
  halftone(ctx, -w / 2, -h / 2, w, h, look % 2 === 0 ? mixW(pal.mg, -0.3, 0.45) : mixW(pal.ink, 0.25, 0.6), 2, fs * 0.22)
  ctx.restore()
  setFont(ctx, fs, { family: 'douyin', weight: 900 })
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = fs * 0.16
  ctx.strokeStyle = look % 2 === 0 ? '#ffffff' : css(pal.mg)
  const tx = shape === 'tag' ? h * 0.18 : 0
  ctx.strokeText(text, tx, fs * 0.05)
  ctx.fillStyle = ink
  ctx.fillText(text, tx, fs * 0.05)
  ctx.restore()
  if (fold > 0.5) {
    // 卷起来的那块翻到折线这一边：沿折线镜像（(x, y) → (y + d, x − d)），画成贴纸的白色背面（连白边一起）
    ctx.save()
    ctx.transform(0, 1, 1, 0, d, -d)
    flap()
    ctx.clip()
    ctx.shadowColor = 'rgba(60,10,30,0.28)'
    ctx.shadowBlur = S * 0.01
    ctx.shadowOffsetX = S * 0.004
    ctx.shadowOffsetY = -S * 0.003
    const g = ctx.createLinearGradient(w / 2, -h / 2, w / 2 - fold, -h / 2 + fold)
    g.addColorStop(0, '#e6dfe3')
    g.addColorStop(1, '#ffffff')
    ctx.fillStyle = g
    ctx.lineJoin = 'round'
    ctx.lineWidth = edge * 2
    ctx.strokeStyle = g
    ctx.stroke(body)
    ctx.fill(body)
    ctx.restore()
  }
}

/** 贴纸的位置：脸两侧肩膀上方 → 下巴下面左右 → 头顶两侧，挑不压脸、不出画、互相不压的 */
function stickerSpots(W: number, H: number, face: Box, sizes: Array<{ w: number; h: number }>, pos: string): Array<{ x: number; y: number }> {
  const fcx = face.x + face.w / 2
  // 不能贴的地方：脸 + 头发 + 下巴往下一截（人脸框是整段一个框，人一动下巴就到框外）
  const safe: Box = { x: face.x - face.w * 0.3, y: face.y - face.h * 0.4, w: face.w * 1.6, h: face.h * 2.3 }
  const cands: Array<[number, number]> =
    pos === 'bottom'
      ? [
        [fcx - W * 0.24, face.y + face.h * 1.75],
        [fcx + W * 0.24, face.y + face.h * 1.85],
        [fcx, face.y + face.h * 2.15],
        [fcx - W * 0.3, face.y + face.h * 2.3]
      ]
      : pos === 'top'
        ? [
          [fcx - face.w * 0.9, face.y - face.h * 0.45],
          [fcx + face.w * 0.9, face.y - face.h * 0.5],
          [fcx - face.w * 1.6, face.y + face.h * 0.1],
          [fcx + face.w * 1.6, face.y + face.h * 0.05]
        ]
        : [
          [face.x - face.w * 0.75, face.y + face.h * 0.35],
          [face.x + face.w * 1.75, face.y + face.h * 0.65],
          [face.x - face.w * 0.55, face.y + face.h * 1.55],
          [face.x + face.w * 1.6, face.y + face.h * 1.7],
          [face.x - face.w * 0.6, face.y - face.h * 0.3],
          [face.x + face.w * 1.6, face.y - face.h * 0.25]
        ]
  const used: Box[] = []
  return sizes.map((s) => {
    const margin = Math.min(W, H) * 0.03
    let best: { x: number; y: number } | null = null
    for (const [x0, y0] of cands) {
      const x = clamp(x0, margin + s.w / 2, W - margin - s.w / 2)
      const y = clamp(y0, margin + s.h / 2, H * 0.75 - s.h / 2)
      const r: Box = { x: x - s.w / 2, y: y - s.h / 2, w: s.w, h: s.h }
      if (overlap(r, safe) || used.some((u) => overlap(u, r, margin * 0.5))) continue
      best = { x, y }
      used.push(r)
      break
    }
    if (best) return best
    // 都挤满了：贴在不能贴的那块下面（胸前），左右错开
    const side = used.length % 2 ? 1 : -1
    const x = clamp(W / 2 + side * W * 0.2, margin + s.w / 2, W - margin - s.w / 2)
    const y = clamp(safe.y + safe.h + s.h / 2 + margin, s.h / 2 + margin, H * 0.75 - s.h / 2)
    used.push({ x: x - s.w / 2, y: y - s.h / 2, w: s.w, h: s.h })
    return { x, y }
  })
}

function paintSticker(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues): void {
  const { W, H, S } = frameOf(work)
  const { t, dur, outK, kOut } = lifeOf(v, item, 0.5, 0.3)
  if (kOut <= 0.001 && outK >= 1) return
  const pal = palOf(v)
  const items = listOf(wstr(v, 'items', '')).slice(0, 4)
  if (!items.length) return
  const face = faceRect(item, box, null)
  const size = clamp(wnum(v, 'size', 0.2), 0.05, 0.4) * S
  const shapeRaw = wstr(v, 'shape', 'auto')
  const order: StickerShape[] = ['burst', 'pill', 'circle', 'tag']
  const shapes = items.map((_, i) => (order.includes(shapeRaw as StickerShape) ? (shapeRaw as StickerShape) : order[i % order.length]))
  const sizes = items.map((txt, i) => stickerSize(ctx, txt, shapes[i], size))
  const spots = stickerSpots(W, H, face, sizes, wstr(v, 'pos', 'auto'))
  const own = wstr(v, 'times', '').trim()
  const cues = own ? cueTimes(v, items.length, dur, false) : items.map((_, i) => i * Math.min(0.45, dur / Math.max(2, items.length + 1)))
  const inSec = clamp(wnum(v, 'inSec', 0.5), 0.1, 2)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  items.forEach((txt, i) => {
    const k = clamp01((t - cues[i]) / inSec)
    if (k <= 0) return
    const sign = i % 2 ? -1 : 1
    const bl = blowAway(clamp01(outK * 1.5 - i * 0.15), sign)
    if (bl.a <= 0.01) return
    const pop = easeBack(k, 1.6)
    const rot = sign * (0.12 + hash(i * 3.3) * 0.1)
    ctx.save()
    ctx.globalAlpha *= clamp01(k * 5) * bl.a
    ctx.translate(spots[i].x + bl.dx * S, spots[i].y + bl.dy * S)
    ctx.rotate(rot * (0.4 + 0.6 * clamp01(pop)) + bl.rot + Math.sin(t * 1.2 + i) * 0.015)
    const sc = lerpN(0.55, 1, clamp(pop, 0, 1.08))
    ctx.scale(sc, sc)
    sticker(ctx, txt, shapes[i], sizes[i].w, sizes[i].h, sizes[i].fs, i, pal, S, clamp01(k * 1.15))
    ctx.restore()
  })
  ctx.restore()
}

// ── fx-eb3-kclock 指针清单 ─────────────────────────────────────────

/** 花式长针（海报里那根：细杆 + 菱形尖 + 中间一个镂空花饰），从原点指向 -y，长 len */
export function ornateHand(ctx: Ctx, len: number, wid: number, color: string): void {
  ctx.save()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(-wid * 0.25, len * 0.12)
  ctx.lineTo(wid * 0.25, len * 0.12)
  ctx.lineTo(wid * 0.18, -len * 0.82)
  ctx.lineTo(wid * 0.75, -len * 0.86)
  ctx.lineTo(0, -len)
  ctx.lineTo(-wid * 0.75, -len * 0.86)
  ctx.lineTo(-wid * 0.18, -len * 0.82)
  ctx.closePath()
  ctx.fill()
  // 花饰：杆中间两片叶 + 一个圆
  // 杆中间一个镂空的花饰：画成一圈（不能用 destination-out，会把底下的画面也挖掉）
  ctx.lineWidth = wid * 0.55
  ctx.strokeStyle = color
  ctx.beginPath()
  ctx.ellipse(0, -len * 0.45, wid * 0.7, wid * 1.65, 0, 0, TAU)
  ctx.stroke()
  ctx.restore()
}

/** 短针：粗一点、尖头像钥匙孔 */
export function shortHand(ctx: Ctx, len: number, wid: number, color: string): void {
  ctx.save()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(-wid * 0.4, len * 0.18)
  ctx.lineTo(wid * 0.4, len * 0.18)
  ctx.lineTo(wid * 0.3, -len * 0.7)
  ctx.quadraticCurveTo(wid * 1.4, -len * 0.84, 0, -len)
  ctx.quadraticCurveTo(-wid * 1.4, -len * 0.84, -wid * 0.3, -len * 0.7)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

export function hub(ctx: Ctx, r: number, pal: Pal): void {
  ctx.fillStyle = css(pal.ink)
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, TAU)
  ctx.fill()
  ctx.fillStyle = css(pal.mg)
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.55, 0, TAU)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.arc(-r * 0.15, -r * 0.15, r * 0.16, 0, TAU)
  ctx.fill()
}

function paintClock(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues): void {
  const { W, H, S, land } = frameOf(work)
  const { t, dur, k, outK, kOut } = lifeOf(v, item, 0.6, 0.35)
  if (kOut <= 0.001 && outK >= 1) return
  const pal = palOf(v)
  const items = listOf(wstr(v, 'items', '')).slice(0, 6)
  if (!items.length) return
  const face = faceRect(item, box, null)
  const zone = zoneOf(wstr(v, 'pos', 'auto'), W, H, face, land, 0.3)
  const n = items.length
  const cues = cueTimes(v, n, dur, false)
  const c = cueIndex(cues, t)
  // 表盘：一张半圆的白纸（轴在区的下沿中间），要点排在纸上的上半圈，整张纸都在区里
  const R0 = Math.min(zone.w * 0.5, zone.h * 0.96)
  const cx = zone.x + zone.w / 2
  const cy = zone.y + R0
  const a0 = Math.PI * 1.13
  const a1 = Math.PI * 1.87
  const angOf = (i: number): number => (n === 1 ? (a0 + a1) / 2 : a0 + ((a1 - a0) * i) / (n - 1))
  const numbered = boolParam(v, 'numbered', true)
  const fs = clamp((((a1 - a0) * R0 * 0.66) / Math.max(1, n)) * 0.2, S * 0.024, S * 0.044)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const bl = blowAway(outK, 1)
  ctx.globalAlpha *= bl.a
  // 半圆纸：飘落翻正进来，结尾和要点一起被吹走
  const df = flutter(clamp01(k * 1.3), 1)
  ctx.save()
  ctx.translate(cx + bl.dx * S, cy + df.dy * S * 0.15 + bl.dy * S)
  ctx.rotate(df.rot * 0.5 + bl.rot * 0.3)
  ctx.scale(df.sx, 1)
  const dial = new Path2D()
  dial.moveTo(-R0, 0)
  dial.arc(0, 0, R0, Math.PI, TAU)
  dial.closePath()
  ctx.save()
  paperShadow(ctx, S, df.lift * 0.8 + 0.2)
  ctx.fillStyle = '#ffffff'
  ctx.fill(dial)
  ctx.restore()
  ctx.save()
  ctx.clip(dial)
  halftone(ctx, -R0, -R0, R0 * 2, R0, mixW(pal.mg, 0.55, 0.55), 0, S * 0.02)
  ctx.restore()
  ctx.strokeStyle = css(pal.ink, 0.85)
  ctx.lineWidth = Math.max(1, S * 0.0022)
  ctx.stroke(dial)
  // 刻度：贴着纸边一圈（画出来）
  const draw = easeOut(clamp01((k - 0.25) / 0.75))
  ctx.strokeStyle = css(pal.mg, 0.85)
  ctx.lineWidth = Math.max(1, S * 0.0022)
  for (let j = 0; j <= 24; j += 1) {
    if (j / 24 > draw) break
    const a = Math.PI + (Math.PI * j) / 24
    const long = j % 4 === 0
    ctx.beginPath()
    ctx.moveTo(Math.cos(a) * R0 * 0.92, Math.sin(a) * R0 * 0.92)
    ctx.lineTo(Math.cos(a) * R0 * (long ? 0.8 : 0.86), Math.sin(a) * R0 * (long ? 0.8 : 0.86))
    ctx.stroke()
  }
  ctx.restore()
  // 要点纸片：到了才飘进来；当前那条玫红放大，讲过的白纸藏青字
  items.forEach((txt, i) => {
    const kin = clamp01((t - cues[i]) / 0.5)
    if (kin <= 0) return
    const a = angOf(i)
    const rr = R0 * 0.62
    const x = cx + Math.cos(a) * rr
    const y = cy + Math.sin(a) * rr
    const f = flutter(kin, i % 2 ? -1 : 1)
    const cur = i === c
    const label = numbered ? `${i + 1} ${txt}` : txt
    setFont(ctx, fs, { family: 'douyin', weight: 900 })
    const tw = ctx.measureText(label).width
    const w = tw + fs * 1.1
    const h = fs * 1.75
    const grow = cur ? easeBack(clamp01((t - cues[i]) / 0.4), 1.4) : 1
    ctx.save()
    ctx.translate(x + bl.dx * S, y + f.dy * S * 0.1 + bl.dy * S)
    ctx.rotate((hash(i * 7.1) - 0.5) * 0.16 + f.rot * 0.6)
    ctx.scale(f.sx * (cur ? lerpN(1, 1.12, clamp01(grow)) : 1), cur ? lerpN(1, 1.12, clamp01(grow)) : 1)
    ctx.save()
    paperShadow(ctx, S, cur ? 0.7 : f.lift * 0.6 + 0.15)
    ctx.fillStyle = cur ? css(pal.mg) : '#ffffff'
    ctx.fillRect(-w / 2, -h / 2, w, h)
    ctx.restore()
    if (cur) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(-w / 2, -h / 2, w, h)
      ctx.clip()
      halftone(ctx, -w / 2, -h / 2, w, h, mixW(pal.mg, -0.3, 0.5), 3, fs * 0.2)
      ctx.restore()
    } else {
      ctx.strokeStyle = css(pal.ink, 0.8)
      ctx.lineWidth = Math.max(1, S * 0.0018)
      ctx.strokeRect(-w / 2, -h / 2, w, h)
    }
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = cur ? '#ffffff' : css(pal.ink, i < c ? 0.75 : 1)
    ctx.fillText(label, 0, fs * 0.05)
    ctx.restore()
  })
  // 指针：长针转到当前那条（弹簧），短针慢慢走
  const prev = c > 0 ? angOf(c - 1) : a0 - 0.5
  const turn = easeBack(clamp01((t - cues[c]) / 0.55), 1.5)
  const ang = lerpN(prev, angOf(c), clamp(turn, 0, 1.15)) + Math.PI / 2
  const len = R0 * 0.48
  ctx.save()
  ctx.translate(cx + bl.dx * S, cy + bl.dy * S)
  ctx.globalAlpha *= clamp01(k * 3)
  ctx.save()
  ctx.rotate(-0.9 + t * 0.12)
  shortHand(ctx, len * 0.55, S * 0.012, css(pal.ink))
  ctx.restore()
  ctx.save()
  ctx.shadowColor = 'rgba(70,10,35,0.25)'
  ctx.shadowBlur = S * 0.01
  ctx.shadowOffsetY = S * 0.005
  ctx.rotate(ang * clamp01(k * 1.4))
  ornateHand(ctx, len * lerpN(0.6, 1, easeOut(k)), S * 0.008, css(pal.ink))
  ctx.restore()
  hub(ctx, S * 0.02, pal)
  ctx.restore()
  ctx.restore()
}

// ── fx-eb3-kfold 纸张转场 ─────────────────────────────────────────

function paintFold(work: HTMLCanvasElement, ctx: Ctx, _box: Box, item: FxItem, v: MotionValues): void {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.2, item.duration ?? 0.8)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  paperSweep(ctx, W, H, S, palOf(v), clamp01(t / dur), wstr(v, 'dir', 'up'), wstr(v, 'text', '').trim())
  ctx.restore()
}

/** 撕边纸抽过整屏（纸张转场的画法）：p 0..1，p ≈ 0.5 时最后一张盖满整屏；text = 盖满时中间的剪报字 */
export function paperSweep(ctx: Ctx, W: number, H: number, S: number, pal: Pal, p: number, dir: string, text: string): void {
  const bg = gridPaper(W, H, pal)
  // 三张纸依次抽过：每张从屏幕外进来，p=0.5 附近最后一张盖满，之后都继续往前走、露出下一段
  const sheets: Array<'grid' | 'mg' | 'ink'> = ['mg', 'ink', 'grid']
  const along = dir === 'up' ? H : W
  const amp = S * 0.03
  ctx.save()
  sheets.forEach((kind, i) => {
    const delay = i * 0.1
    const u = easeInOut(clamp01((p - delay) / (1 - 0.2)))
    // 前沿位置：从 along + amp（屏外）走到 -along（完全过去）；纸本身长 along * 1.15
    const lead = along + amp * 2 - u * (along * 2.35 + amp * 2)
    const tail = lead + along * 1.2
    if (tail < -amp || lead > along + amp * 2) return
    const seed = 31 + i * 7
    let path: Path2D
    if (dir === 'up') path = tornSheet(-S * 0.05, lead, W + S * 0.05, tail, 'top', amp, seed)
    else if (dir === 'left') path = tornSheet(lead, -S * 0.05, tail, H + S * 0.05, 'left', amp, seed)
    else {
      const x1 = W - lead
      path = tornSheet(W - tail, -S * 0.05, x1, H + S * 0.05, 'right', amp, seed)
    }
    ctx.save()
    ctx.shadowColor = 'rgba(60,10,30,0.35)'
    ctx.shadowBlur = S * 0.03
    ctx.shadowOffsetY = dir === 'up' ? -S * 0.012 : 0
    ctx.shadowOffsetX = dir === 'left' ? -S * 0.012 : dir === 'right' ? S * 0.012 : 0
    ctx.fillStyle = kind === 'mg' ? css(pal.mg) : kind === 'ink' ? css(pal.ink) : css(pal.paper)
    ctx.fill(path)
    ctx.restore()
    ctx.save()
    ctx.clip(path)
    if (kind === 'grid' && bg) ctx.drawImage(bg, 0, 0)
    else if (kind === 'mg') halftone(ctx, 0, 0, W, H, mixW(pal.mg, -0.3, 0.45), 0, S * 0.03)
    else halftone(ctx, 0, 0, W, H, mixW(pal.ink, 0.22, 0.6), 3, S * 0.03)
    // 撕边那一圈露出来的白色纸芯
    ctx.restore()
    ctx.save()
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'
    ctx.lineWidth = Math.max(2, S * 0.006)
    ctx.clip(path)
    ctx.stroke(path)
    ctx.restore()
  })
  // 盖满时中间一行剪报字
  if (text) {
    const a = clamp01(1 - Math.abs(p - 0.55) / 0.2)
    if (a > 0) {
      const size = S * 0.11
      const chars = Array.from(text).slice(0, 10)
      const ws = lettersWidth(ctx, chars, size, true, 9)
      let sc = 1
      const total = ws.reduce((x, y) => x + y, 0)
      if (total > W * 0.86) sc = (W * 0.86) / total
      let x = W / 2 - (total * sc) / 2
      ctx.save()
      ctx.globalAlpha *= a
      chars.forEach((ch, i) => {
        if (ch !== ' ') {
          const look = tileLook(ch, i, true, 9)
          ctx.save()
          ctx.translate(x + (ws[i] * sc) / 2, H / 2 + look.dy * size * sc + (1 - a) * S * 0.03 * (i % 2 ? 1 : -1))
          ctx.rotate(look.rot)
          letterTile(ctx, ch, size * sc * look.scale, look, pal, S, 0.4)
          ctx.restore()
        }
        x += ws[i] * sc
      })
      ctx.restore()
    }
  }
  ctx.restore()
}

// ── fx-eb3-kcut 纸片人章节页 ─────────────────────────────────────────

let outlineCanvas: HTMLCanvasElement | null = null
let warnedCut = false

/** 抠好的人像外面一圈白边（把人像轮廓往外扩 width：绕一圈画 12 次再染白），画进 ctx */
export function cutoutOutline(ctx: Ctx, snap: HTMLCanvasElement, W: number, H: number, width: number): void {
  if (width < 0.5 || typeof document === 'undefined') return
  outlineCanvas ??= document.createElement('canvas')
  if (outlineCanvas.width !== W || outlineCanvas.height !== H) {
    outlineCanvas.width = W
    outlineCanvas.height = H
  }
  const o = outlineCanvas.getContext('2d')
  if (!o) return
  o.setTransform(1, 0, 0, 1, 0, 0)
  o.globalCompositeOperation = 'source-over'
  o.clearRect(0, 0, W, H)
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * TAU
    o.drawImage(snap, Math.cos(a) * width, Math.sin(a) * width)
  }
  o.globalCompositeOperation = 'source-in'
  o.fillStyle = '#ffffff'
  o.fillRect(0, 0, W, H)
  o.globalCompositeOperation = 'source-over'
  ctx.drawImage(outlineCanvas, 0, 0)
}

function paintCut(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const { t, k, outK, kOut } = lifeOf(v, item, 0.8, 0.4)
  if (kOut <= 0.001 && outK >= 1) return
  const pal = palOf(v)
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot('eb3-kcut', work)
  if (!snap) return
  if (!matted && !warnedCut) {
    warnedCut = true
    previewLog.warnOnce('eb3-kcut-nomatte', 'effects', '纸片拼贴·纸片人要抠像：先用 matte_layer 抠出一层，效果加在抠好的那层上。没抠像时只能把整个画面当一张照片纸贴上去')
  }
  const face = faceRect(item, box, matted ? snap : null)
  const fcx = face.x + face.w / 2
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  const bg = gridPaper(W, H, pal)
  if (bg) ctx.drawImage(bg, 0, 0)
  else {
    ctx.fillStyle = css(pal.paper)
    ctx.fillRect(0, 0, W, H)
  }
  const fade = 1 - easeInOut(outK)
  ctx.globalAlpha = fade
  // 身后两块色块（玫红网点方块 + 藏青圆），飘落进来，之后慢慢转
  const blocks: Array<[number, number, number, 'mg' | 'ink', number]> = [
    [fcx + face.w * 0.9, face.y + face.h * 0.2, S * (land ? 0.3 : 0.38), 'mg', 0.18],
    [fcx - face.w * 1.1, face.y + face.h * 1.6, S * (land ? 0.18 : 0.22), 'ink', -0.3]
  ]
  blocks.forEach(([x, y, s, kind, rot], i) => {
    const kin = clamp01((t - i * 0.12) / 0.8)
    if (kin <= 0) return
    const f = flutter(kin, i ? -1 : 1)
    ctx.save()
    ctx.translate(x, y + f.dy * S * 0.2)
    ctx.rotate(rot + f.rot + t * 0.03 * (i ? -1 : 1))
    ctx.scale(f.sx, 1)
    ctx.save()
    paperShadow(ctx, S, f.lift)
    ctx.fillStyle = kind === 'mg' ? css(pal.mg) : css(pal.ink)
    if (kind === 'mg') ctx.fillRect(-s / 2, -s / 2, s, s)
    else {
      ctx.beginPath()
      ctx.arc(0, 0, s / 2, 0, TAU)
      ctx.fill()
    }
    ctx.restore()
    ctx.save()
    if (kind === 'mg') {
      ctx.beginPath()
      ctx.rect(-s / 2, -s / 2, s, s)
    } else {
      ctx.beginPath()
      ctx.arc(0, 0, s / 2, 0, TAU)
    }
    ctx.clip()
    halftone(ctx, -s / 2, -s / 2, s, s, kind === 'mg' ? mixW(pal.mg, -0.35, 0.55) : mixW(pal.ink, 0.3, 0.6), 1, s * 0.05)
    ctx.restore()
    ctx.restore()
  })
  // 身后一对指针（轴在胸口），长针一直走、短针慢慢走
  if (boolParam(v, 'clock', true)) {
    const hx = fcx
    const hy = Math.min(H * 0.82, face.y + face.h * 2.1)
    const len = Math.min(W, H) * 0.42
    ctx.save()
    ctx.translate(hx, hy)
    ctx.globalAlpha *= clamp01((t - 0.2) / 0.5)
    ctx.save()
    ctx.rotate(-2.3 + t * 0.5)
    ornateHand(ctx, len, S * 0.009, css(pal.ink))
    ctx.restore()
    ctx.save()
    ctx.rotate(2.2 + t * 0.06)
    shortHand(ctx, len * 0.5, S * 0.014, css(pal.ink))
    ctx.restore()
    ctx.restore()
  }
  // 身后的剪报大字：绕着头一圈弧
  const big = wstr(v, 'big', '').trim()
  if (big) {
    // 字在人身后：头挡住中间一截没关系（海报里就是这样），弧排不下就在头顶上方排一行
    const placed =
      arcLetters(ctx, [big], face, S * (land ? 0.13 : 0.15), true, W, H, 2, true) ??
      placeLetters(ctx, [big], 'row', { x: W * 0.06, y: S * 0.04, w: W * 0.88, h: Math.max(S * 0.12, face.y - S * 0.06) }, face, S * 0.15, true, W, H, 2)
    drawLetters(ctx, placed, t - 0.25, 0.5, outK, pal, S, 0.07)
  }
  // 纸片人：白边 + 纸投影；从下往上「立」起来（以脚为轴压扁再弹直），之后轻轻晃
  const wob = clamp01(wnum(v, 'wobble', 0.5))
  const stand = easeBack(clamp01(k * 1.1), 1.5)
  const pivotY = box.y + box.h
  ctx.save()
  ctx.translate(fcx, pivotY)
  ctx.rotate(Math.sin(t * 1.3) * 0.012 * wob + (1 - clamp01(stand)) * 0.06)
  ctx.scale(lerpN(1.04, 1, clamp01(stand)), lerpN(0.82, 1, clamp(stand, 0, 1.06)))
  ctx.translate(-fcx, -pivotY)
  if (matted) {
    ctx.save()
    paperShadow(ctx, S, 0.8)
    cutoutOutline(ctx, snap, W, H, clamp(wnum(v, 'outline', 0.012), 0, 0.05) * S)
    ctx.restore()
    ctx.drawImage(snap, 0, 0)
  } else {
    // 没抠像：整个画面当一张白边照片纸，缩小贴在中间
    const w = W * 0.78
    const h = H * 0.62
    ctx.save()
    paperShadow(ctx, S, 0.8)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(W / 2 - w / 2 - S * 0.012, H * 0.42 - h / 2 - S * 0.012, w + S * 0.024, h + S * 0.024)
    ctx.restore()
    ctx.save()
    ctx.beginPath()
    ctx.rect(W / 2 - w / 2, H * 0.42 - h / 2, w, h)
    ctx.clip()
    drawFramed(ctx, snap, box, face, W / 2 - w / 2, H * 0.42 - h / 2, w, h, W, H)
    ctx.restore()
  }
  ctx.restore()
  // 左下角信息（海报底部那样：前几行小，最后一行粗大）
  const info = wstr(v, 'info', '').split('|').map((s) => s.trim()).filter(Boolean)
  if (info.length) {
    const big2 = S * (land ? 0.05 : 0.06)
    const small = big2 * 0.38
    const m = S * 0.06
    let y = H - m - big2
    ctx.save()
    ctx.globalAlpha *= clamp01((t - 0.5) / 0.5)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.lineJoin = 'round'
    const put = (txt: string, size: number, yy: number, weight: number): void => {
      setFont(ctx, size, { family: 'sans', weight })
      ctx.lineWidth = size * 0.22
      ctx.strokeStyle = css(pal.paper)
      ctx.strokeText(txt, m, yy)
      ctx.fillStyle = css(pal.ink)
      ctx.fillText(txt, m, yy)
    }
    put(info[info.length - 1], big2, y, 900)
    for (let i = info.length - 2; i >= 0; i -= 1) {
      y -= small * 1.5
      put(info[i], small, y, i === 0 ? 900 : 600)
    }
    ctx.restore()
  }
  ctx.restore()
}

export const EB3F_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-kframe': paintFrame,
  'fx-eb3-kletters': (work, ctx, box, item, v) => paintLetters(work, ctx, box, item, v),
  'fx-eb3-kphoto': paintPhoto,
  'fx-eb3-ksticker': (work, ctx, box, item, v) => paintSticker(work, ctx, box, item, v),
  'fx-eb3-kclock': (work, ctx, box, item, v) => paintClock(work, ctx, box, item, v),
  'fx-eb3-kfold': (work, ctx, box, item, v) => paintFold(work, ctx, box, item, v),
  'fx-eb3-kcut': paintCut
}

/** 效果面板缩略图：方格纸底 + 这个元件最有代表性的那一块 */
export function paintEb3fThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3F_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const pal: Pal = { mg: [208, 23, 94], ink: [29, 31, 63], paper: [251, 242, 244] }
  const bg = gridPaper(W, H, pal)
  if (bg) ctx.drawImage(bg, 0, 0)
  else {
    ctx.fillStyle = PAPER
    ctx.fillRect(0, 0, W, H)
  }
  ctx.save()
  if (id === 'fx-eb3-kframe' || id === 'fx-eb3-kphoto' || id === 'fx-eb3-kcut') {
    ctx.translate(W / 2, H * 0.48)
    ctx.rotate(-0.04)
    photoPaper(ctx, null, W * 0.62, H * 0.56, S, pal, id === 'fx-eb3-kphoto' ? 'NEW' : '', 0.6, 3)
  } else if (id === 'fx-eb3-ksticker') {
    ctx.translate(W / 2, H / 2)
    ctx.rotate(-0.15)
    const s = stickerSize(ctx, '22nd', 'burst', S * 0.6)
    sticker(ctx, '22nd', 'burst', s.w, s.h, s.fs, 0, pal, S, 0.7)
  } else if (id === 'fx-eb3-kclock') {
    ctx.translate(W / 2, H * 0.72)
    ctx.rotate(0.5)
    ornateHand(ctx, S * 0.55, S * 0.02, NAVY)
    ctx.rotate(-1.4)
    shortHand(ctx, S * 0.3, S * 0.03, NAVY)
    hub(ctx, S * 0.05, pal)
  } else if (id === 'fx-eb3-kfold') {
    ctx.fillStyle = MAGENTA
    ctx.fill(tornSheet(-2, H * 0.35, W + 2, H + 2, 'top', S * 0.04, 3))
    ctx.fillStyle = NAVY
    ctx.fill(tornSheet(-2, H * 0.68, W + 2, H + 2, 'top', S * 0.04, 9))
  } else {
    const chars = ['C', 'H', 'E', 'C', 'K']
    const size = S * 0.2
    const ws = lettersWidth(ctx, chars, size, true, 5)
    const total = ws.reduce((a, b) => a + b, 0)
    let x = W / 2 - total / 2
    chars.forEach((ch, i) => {
      const look = tileLook(ch, i, true, 5)
      ctx.save()
      ctx.translate(x + ws[i] / 2, H / 2 + look.dy * size)
      ctx.rotate(look.rot)
      letterTile(ctx, ch, size * look.scale, look, pal, S, 0.4)
      ctx.restore()
      x += ws[i]
    })
  }
  ctx.restore()
  return true
}
