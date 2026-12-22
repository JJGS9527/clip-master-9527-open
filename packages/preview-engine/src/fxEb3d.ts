/**
 * 视频效果「多层版式」第四批：第六种剪辑风格「花爆海报」的整套剪辑元件（贯穿整条片子，不只是片头）。
 *
 * 一条片子里，每种场合都用同一套海报语言（单色玫红、肌理花瓣、白色模切边、弹跳粗圆字、网点、放射短线、六角星）：
 * - fx-eb3-pframe  海报边框（常驻）：主画面收进白纸里的圆角窗，角上一簇模切小花，边上飞着短线和六角星，角上贴两张信息小标签
 * - fx-eb3-psticker 素材贴纸：插入的素材 / MG 演示做成模切贴纸（扇贝圆 / 圆角 / 椭圆），背后一朵肌理花托着，弹进来、讲到下一个换下一张
 * - fx-eb3-pword   重点字：弹跳粗圆大字 + 背后小花炸开 + 放射短线，避开人脸
 * - fx-eb3-plist   花瓣清单：几个要点做成肌理胶囊贴纸，一个个弹出来，正在讲的那条放大
 * - fx-eb3-pwipe   网点转场：主色半调网点从一点长满整屏再退掉，夹着花瓣碎屑，盖住剪切点
 * 开场 / 章节页用 fx-eb3-bloom（fxEb3c.ts）。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { boolParam, numParam as wnum, strParam as wstr, type MotionParamDef, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import { cueIndex, cueTimes, easeBack, easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { drawBloom, petalsOf, rand, rgbOf, tileOf, tint } from './fxEb3c'
import { B, C, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, listOf, pictOf, sec, setFont, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

const TAU = Math.PI * 2
const COLOR = (): MotionParamDef => C('color', '主色（一条片子只用一种）', '#ff1f8e')
const IN = (def: number): MotionParamDef => sec(R('inSec', '入场用时', 'anim', 0.1, 2, 0.01, def))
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

export const EB3D_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-pframe',
    name: '花爆海报·海报边框（常驻：白纸圆角窗 + 角上模切小花 + 短线星星）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      COLOR(),
      R('margin', '白纸边宽', 'look', 0, 0.08, 0.001, 0.03),
      R('round', '窗口圆角', 'look', 0, 0.08, 0.001, 0.035),
      Sel('corner', '小花在哪个角', 'look', 'auto', [
        ['auto', '自动（离人脸远的下角）'],
        ['bl', '左下'],
        ['br', '右下'],
        ['tl', '左上'],
        ['tr', '右上'],
        ['none', '不要']
      ]),
      R('flower', '小花大小', 'look', 0.1, 0.5, 0.005, 0.24),
      T('tags', '角上的信息小标签（| 分隔，左上 | 右上，空 = 不要）', ''),
      R('sparks', '短线 / 星星多少', 'look', 0, 1, 0.01, 0.6),
      R('seed', '花样', 'look', 1, 99, 1, 3),
      IN(0.5)
    ]
  },
  {
    id: 'fx-eb3-psticker',
    name: '花爆海报·素材贴纸（模切贴纸 + 背后肌理花，讲到下一个换下一张）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      COLOR(),
      ...IMGS(4),
      T('items', '每张的小标签（| 分隔，可空）', ''),
      T('times', '讲到第几个的秒数（逗号分隔；空 = 按素材在轨道上的起点）', ''),
      Sel('shape', '贴纸形状', 'look', 'blob', [
        ['blob', '扇贝圆角（最像海报）'],
        ['round', '圆角矩形'],
        ['circle', '椭圆']
      ]),
      POS('auto'),
      R('size', '贴纸宽度（占画面）', 'transform', 0.3, 1, 0.01, 0.62),
      R('tilt', '歪斜角度', 'transform', -20, 20, 0.5, -5, '°'),
      B('bloom', '背后托一朵肌理花', 'look', true),
      sec(R('slideSec', '换下一张的时长', 'anim', 0.15, 1.2, 0.01, 0.45)),
      R('seed', '花样', 'look', 1, 99, 1, 5),
      IN(0.5),
      OUT(0.3)
    ]
  },
  {
    id: 'fx-eb3-pword',
    name: '花爆海报·重点字（弹跳粗圆大字 + 背后小花炸开）',
    category: 'eb3',
    durationFrames: 90,
    params: [
      COLOR(),
      T('text', '重点字（| 分行，**词** 放大加网点影子）', '只看**三点**'),
      T('sub', '下面一行小字（可空）', ''),
      POS('auto'),
      R('size', '字号（占画面短边）', 'transform', 0.06, 0.3, 0.005, 0.15),
      B('burst', '背后小花炸开', 'look', true),
      R('seed', '花样', 'look', 1, 99, 1, 9),
      IN(0.45),
      OUT(0.25)
    ]
  },
  {
    id: 'fx-eb3-plist',
    name: '花爆海报·花瓣清单（要点做成肌理胶囊贴纸，一个个弹出来）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      COLOR(),
      T('items', '要点（| 分隔，2–6 条）', '肤色|唇色|场合'),
      T('times', '讲到第几条的秒数（逗号分隔；空 = 平均分）', ''),
      Sel('layout', '排法', 'look', 'stagger', [
        ['stagger', '左右错开往下排（竖屏胸前）'],
        ['column', '一列（横屏在人旁边）'],
        ['row', '一排']
      ]),
      POS('auto'),
      B('numbered', '带编号', 'look', true),
      IN(0.4),
      OUT(0.3)
    ]
  },
  {
    id: 'fx-eb3-pwipe',
    name: '花爆海报·网点转场（主色网点长满整屏再退掉，盖剪切点）',
    category: 'eb3',
    durationFrames: 18,
    params: [
      COLOR(),
      Sel('from', '从哪长出来', 'anim', 'face', [
        ['face', '人脸'],
        ['center', '画面中心'],
        ['left', '左边'],
        ['right', '右边'],
        ['bottom', '下边']
      ]),
      R('dot', '网点大小', 'look', 0.02, 0.1, 0.001, 0.045),
      B('confetti', '夹着花瓣碎屑', 'look', true)
    ]
  }
]

export const EB3D_IDS: ReadonlySet<string> = new Set(EB3D_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }
export type RGB = [number, number, number]

// ── 共用 ────────────────────────────────────────────────────────────

/** 入出场：k 从 0 到 1（带过冲），结尾 outSec 秒收回 */
export function lifeOf(
  v: MotionValues,
  item: FxItem,
  inDef: number,
  outDef: number
): { t: number; tin: number; dur: number; kIn: number; kOut: number } {
  const t = timeOf(item)
  const dur = Math.max(0.2, item.duration ?? 4)
  const inSec = clamp(wnum(v, 'inSec', inDef), 0.05, 3)
  const outSec = clamp(wnum(v, 'outSec', outDef), 0, 3)
  // 按「入场用时」伸缩过的时钟（同 fxEb3e.ts 的 lifeOf）：入场那段 [0, inSec] → [0, inDef]，之后照常走；默认值时 tin === t
  const tin = Math.abs(inSec - inDef) < 1e-9 ? t : t < inSec ? (t * inDef) / inSec : inDef + (t - inSec)
  return { t, tin, dur, kIn: easeBack(t / inSec, 1.5), kOut: outSec > 0.01 ? easeInOut((dur - t) / outSec) : 1 }
}

/** 避开人脸的一块区域（竖屏：胸前 / 头顶上方；横屏：人旁边空的那边） */
export function zoneOf(pos: string, W: number, H: number, face: Box, land: boolean, hFrac: number): Box {
  const fcx = face.x + face.w / 2
  const chin = face.y + face.h
  if (land || pos === 'left' || pos === 'right') {
    const right = pos === 'right' || (pos !== 'left' && fcx < W / 2)
    const w = land ? W * 0.42 : W * 0.46
    const x = right ? Math.max(W * 0.5, face.x + face.w * 1.25) : Math.min(W * 0.5 - w, face.x - face.w * 0.25 - w)
    return { x: clamp(x, W * 0.03, W * 0.97 - w), y: H * 0.16, w, h: H * 0.68 }
  }
  const h = H * hFrac
  if (pos === 'top') return { x: W * 0.06, y: H * 0.06, w: W * 0.88, h: Math.max(H * 0.1, Math.min(h, face.y - H * 0.08)) }
  if (pos === 'middle') return { x: W * 0.06, y: H * 0.5 - h / 2, w: W * 0.88, h }
  if (pos === 'bottom') return { x: W * 0.06, y: H * 0.84 - h, w: W * 0.88, h }
  // auto：脸下面（胸前）和脸上面（头顶）哪边空得多放哪边，两边都不压脸；字幕带（0.83 以下）留出来。
  // 以前固定放胸前、没地方就往上挤，脸低的画面会压到下巴和手。
  const bottom = H * 0.83
  const belowY = Math.max(chin + face.h * 0.25, H * 0.42)
  const belowH = bottom - belowY
  // 顶上让开海报边框角上的两张小标签
  const aboveY = H * 0.095
  const aboveH = face.y - face.h * 0.12 - aboveY
  const minH = H * 0.13
  // 胸前够放（够 h 或够 0.2 屏）就优先胸前；不够就挑空得多的一边
  const useBelow = belowH >= minH && (belowH >= Math.min(h, H * 0.2) || belowH >= aboveH)
  if (useBelow) return { x: W * 0.06, y: belowY + Math.max(0, (belowH - h) * 0.25), w: W * 0.88, h: Math.min(h, belowH) }
  if (aboveH >= minH) {
    const hh = Math.min(h, aboveH)
    return { x: W * 0.06, y: aboveY + Math.max(0, aboveH - hh) * 0.6, w: W * 0.88, h: hh }
  }
  // 两边都不够：贴着字幕带上沿放一块最小的（会压到一点下巴，好过压脸）
  return { x: W * 0.06, y: bottom - minH, w: W * 0.88, h: minH }
}

/** 扇贝圆角 / 圆角矩形 / 椭圆 的贴纸轮廓 */
export function stickerPath(shape: string, x: number, y: number, w: number, h: number, S: number): Path2D {
  if (shape === 'round') return rrPath(x, y, w, h, Math.min(w, h) * 0.12)
  const p = new Path2D()
  const cx = x + w / 2
  const cy = y + h / 2
  if (shape === 'circle') {
    p.ellipse(cx, cy, w / 2, h / 2, 0, 0, TAU)
    return p
  }
  // 扇贝：超椭圆（方中带圆）的边上一圈小波浪
  const N = 160
  const bumps = Math.max(10, Math.round((w + h) / (S * 0.07)))
  for (let i = 0; i <= N; i += 1) {
    const a = (i / N) * TAU
    const c = Math.cos(a)
    const s = Math.sin(a)
    const k = 1 + 0.03 * Math.sin(a * bumps)
    const px = cx + Math.sign(c) * Math.pow(Math.abs(c), 0.5) * (w / 2) * k
    const py = cy + Math.sign(s) * Math.pow(Math.abs(s), 0.5) * (h / 2) * k
    if (i === 0) p.moveTo(px, py)
    else p.lineTo(px, py)
  }
  p.closePath()
  return p
}

/** 一张模切贴纸：网点影子 → 白边 → 画面（没有画面时主色渐变 + 标签字） */
export function drawSticker(ctx: Ctx, rgb: RGB, shape: string, pict: Pict | null, x: number, y: number, w: number, h: number, S: number, label: string): void {
  const path = stickerPath(shape, x, y, w, h, S)
  const cut = Math.max(2, S * 0.012)
  // 网点影子（往右下错开）
  const tile = tileOf('halftone', tint(rgb, 1), S * 0.018)
  const pat = tile ? ctx.createPattern(tile, 'repeat') : null
  ctx.save()
  ctx.translate(S * 0.022, S * 0.028)
  ctx.fillStyle = pat ?? tint(rgb, 0.7)
  ctx.fill(path)
  ctx.restore()
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineWidth = cut * 2
  ctx.strokeStyle = '#ffffff'
  ctx.stroke(path)
  ctx.fillStyle = '#ffffff'
  ctx.fill(path)
  ctx.restore()
  ctx.save()
  ctx.clip(path)
  if (pict) {
    const s = Math.max(w / pict.iw, h / pict.ih)
    ctx.drawImage(pict.img, x + (w - pict.iw * s) / 2, y + (h - pict.ih * s) / 2, pict.iw * s, pict.ih * s)
  } else {
    const g = ctx.createLinearGradient(x, y, x + w, y + h)
    g.addColorStop(0, tint(rgb, 0.35))
    g.addColorStop(1, tint(rgb, 1))
    ctx.fillStyle = g
    ctx.fillRect(x, y, w, h)
    if (label) {
      setFont(ctx, Math.min(h * 0.28, (w / Math.max(2, label.length)) * 1.4), { family: 'douyin', weight: 900 })
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = '#ffffff'
      ctx.fillText(label, x + w / 2, y + h / 2, w * 0.86)
    }
  }
  ctx.restore()
}

/** 弹跳粗圆字（每个字歪一点、一个个弹出来），白色粗描边；**词** 放大 + 网点影子。返回占的宽高 */
export function bouncyLine(ctx: Ctx, rgb: RGB, raw: string, cx: number, cy: number, size: number, t0: number, idx0: number): number {
  const chars: Array<{ ch: string; on: boolean }> = []
  raw.split('**').forEach((seg, i) => {
    for (const ch of Array.from(seg)) chars.push({ ch, on: i % 2 === 1 })
  })
  const ws = chars.map((c) => {
    setFont(ctx, c.on ? size * 1.22 : size, { family: 'douyin', weight: 900 })
    return ctx.measureText(c.ch).width * 1.03
  })
  const total = ws.reduce((a, b) => a + b, 0)
  let x = cx - total / 2
  const tile = tileOf('halftone', tint(rgb, 1), size * 0.12)
  const pat = tile ? ctx.createPattern(tile, 'repeat') : null
  chars.forEach((c, i) => {
    const idx = idx0 + i
    const k = easeBack((t0 - idx * 0.05) / 0.4, 1.8)
    const s = c.on ? size * 1.22 : size
    if (k > 0.001) {
      ctx.save()
      ctx.translate(x + ws[i] / 2, cy + Math.sin(idx * 1.9) * size * 0.05)
      ctx.rotate(Math.sin(idx * 2.7) * 0.12)
      ctx.scale(clamp(k, 0.2, 1.2), clamp(k, 0.2, 1.2))
      setFont(ctx, s, { family: 'douyin', weight: 900 })
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.lineJoin = 'round'
      if (c.on && pat) {
        ctx.fillStyle = pat
        ctx.fillText(c.ch, s * 0.07, s * 0.08)
      }
      ctx.lineWidth = s * 0.16
      ctx.strokeStyle = '#ffffff'
      ctx.strokeText(c.ch, 0, 0)
      ctx.fillStyle = tint(rgb, 1)
      ctx.fillText(c.ch, 0, 0)
      ctx.restore()
    }
    x += ws[i]
  })
  return total
}

/** 一圈放射短线 + 两三颗六角星（围着一个点，往外甩） */
export function burstLines(ctx: Ctx, rgb: RGB, cx: number, cy: number, r: number, k: number, t: number, S: number, seed: number): void {
  if (k <= 0.01) return
  const rr = rand(seed)
  ctx.save()
  ctx.strokeStyle = tint(rgb, 1)
  ctx.lineCap = 'round'
  ctx.lineWidth = Math.max(1.5, S * 0.006)
  ctx.globalAlpha *= clamp01(k)
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * TAU + rr() * 0.4
    const d0 = r * (1 + 0.1 * rr()) + easeOut(clamp01(k)) * S * 0.02
    const len = S * (0.025 + rr() * 0.03) * clamp01(k * 1.5)
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(a) * d0, cy + Math.sin(a) * d0)
    ctx.lineTo(cx + Math.cos(a) * (d0 + len), cy + Math.sin(a) * (d0 + len))
    ctx.stroke()
  }
  for (let i = 0; i < 3; i += 1) {
    const a = rr() * TAU
    const d = r * (1.25 + rr() * 0.3)
    const s = S * 0.016 * (0.7 + 0.3 * Math.sin(t * 4 + i))
    ctx.save()
    ctx.translate(cx + Math.cos(a) * d, cy + Math.sin(a) * d)
    ctx.rotate(t + i)
    for (let j = 0; j < 3; j += 1) {
      const b = (j / 3) * Math.PI
      ctx.beginPath()
      ctx.moveTo(Math.cos(b) * s, Math.sin(b) * s)
      ctx.lineTo(-Math.cos(b) * s, -Math.sin(b) * s)
      ctx.stroke()
    }
    ctx.restore()
  }
  ctx.restore()
}

// ── fx-eb3-pframe 海报边框（常驻） ────────────────────────────────────

function paintFrame(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb3-pframe', work)
  if (!snap) return
  const rgb = rgbOf(wstr(v, 'color', '#ff1f8e'))
  const k = clamp01(easeOut(t / clamp(wnum(v, 'inSec', 0.5), 0.05, 3)))
  const m = clamp(wnum(v, 'margin', 0.03), 0, 0.1) * S * k
  const face = faceRect(item, box, null)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  // 白纸 + 圆角窗（主画面等比缩进窗里，脸不变形）
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  const rx = m
  const ry = m
  const rw = W - m * 2
  const rh = H - m * 2
  const win = rrPath(rx, ry, rw, rh, clamp(wnum(v, 'round', 0.035), 0, 0.1) * S * k)
  ctx.save()
  ctx.clip(win)
  const s = Math.max(rw / W, rh / H)
  ctx.drawImage(snap, W / 2 - (W * s) / 2, H / 2 - (H * s) / 2, W * s, H * s)
  ctx.restore()
  ctx.save()
  ctx.strokeStyle = tint(rgb, 1, 0.9)
  ctx.lineWidth = Math.max(1.5, S * 0.004)
  ctx.stroke(win)
  ctx.restore()
  // 纸边上的短线和小圆点（只在边上，不进人脸那块）
  const spark = clamp01(wnum(v, 'sparks', 0.6))
  if (spark > 0.01) {
    const rr = rand(Math.round(wnum(v, 'seed', 3)) * 7 + 3)
    ctx.save()
    ctx.strokeStyle = tint(rgb, 1)
    ctx.fillStyle = tint(rgb, 1)
    ctx.lineCap = 'round'
    ctx.lineWidth = Math.max(1.5, S * 0.005)
    const n = Math.round(14 * spark)
    for (let i = 0; i < n; i += 1) {
      const side = Math.floor(rr() * 4)
      const u = rr()
      const tw = 0.5 + 0.5 * Math.sin(t * 2.4 + i * 1.7)
      const inset = m * 0.5 + S * 0.012
      const x = side === 0 ? u * W : side === 1 ? W - inset : side === 2 ? u * W : inset
      const y = side === 0 ? inset : side === 1 ? u * H : side === 2 ? H - inset : u * H
      if (Math.abs(x - (face.x + face.w / 2)) < face.w && y > face.y - face.h * 0.3 && y < face.y + face.h * 1.2) continue
      ctx.save()
      ctx.globalAlpha = k * (0.4 + 0.6 * tw)
      ctx.translate(x, y)
      ctx.rotate(rr() * TAU + t * 0.3)
      if (rr() > 0.5) {
        ctx.beginPath()
        ctx.moveTo(-S * 0.018, 0)
        ctx.lineTo(S * 0.018, 0)
        ctx.stroke()
      } else {
        ctx.beginPath()
        ctx.arc(0, 0, S * 0.006 * (0.6 + tw * 0.6), 0, TAU)
        ctx.fill()
      }
      ctx.restore()
    }
    ctx.restore()
  }
  // 角上的模切小花（离脸远的那个下角）
  let corner = wstr(v, 'corner', 'auto')
  if (corner === 'auto') corner = face.x + face.w / 2 > W / 2 ? 'bl' : 'br'
  if (corner !== 'none') {
    const R0 = clamp(wnum(v, 'flower', 0.24), 0.05, 0.6) * S
    const cx = corner.endsWith('l') ? rx + R0 * 0.15 : rx + rw - R0 * 0.15
    const cy = corner.startsWith('t') ? ry + R0 * 0.15 : ry + rh - R0 * 0.15
    drawBloom(ctx, cx, cy, R0, t * 0.12, petalsOf(9, Math.round(wnum(v, 'seed', 3))), rgb, k, 0, Math.max(2, S * 0.01), S, t, true)
  }
  // 角上的信息小标签
  const tags = wstr(v, 'tags', '').split('|').map((s0) => s0.trim())
  tags.slice(0, 2).forEach((tag, i) => {
    if (!tag) return
    const ts = S * 0.032
    setFont(ctx, ts, { family: 'douyin', weight: 900 })
    const tw = ctx.measureText(tag).width + ts * 1.2
    const th = ts * 1.7
    const x = i === 0 ? rx + S * 0.03 : rx + rw - S * 0.03 - tw
    const y = ry + S * 0.03
    const kk = easeBack((t - 0.2 - i * 0.12) / 0.4, 1.6)
    if (kk <= 0.001) return
    ctx.save()
    ctx.translate(x + tw / 2, y + th / 2)
    ctx.rotate(i === 0 ? -0.05 : 0.05)
    ctx.scale(clamp(kk, 0.2, 1.15), clamp(kk, 0.2, 1.15))
    const p = rrPath(-tw / 2, -th / 2, tw, th, th / 2)
    ctx.lineWidth = Math.max(2, S * 0.008)
    ctx.strokeStyle = '#ffffff'
    ctx.stroke(p)
    ctx.fillStyle = tint(rgb, 1)
    ctx.fill(p)
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(tag, 0, ts * 0.05)
    ctx.restore()
  })
  ctx.restore()
}

// ── fx-eb3-psticker 素材贴纸 ─────────────────────────────────────────

function paintSticker(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const { t, dur, kOut } = lifeOf(v, item, 0.5, 0.3)
  if (kOut <= 0.001) return
  const rgb = rgbOf(wstr(v, 'color', '#ff1f8e'))
  const face = faceRect(item, box, null)
  const list = Array.from({ length: 4 }, (_, i) => pictOf(tools.image(wstr(v, i ? `img${i + 1}` : 'img', '')) ?? null))
  const labels = listOf(wstr(v, 'items', ''))
  let last = -1
  list.forEach((p, i) => {
    if (p) last = i
  })
  const n = clamp(Math.max(last + 1, labels.length, 1), 1, 4)
  const cues = cueTimes(v, n, dur, false)
  const c = cueIndex(cues, t)
  const slideSec = clamp(wnum(v, 'slideSec', 0.45), 0.15, 1.2)
  const inSec = clamp(wnum(v, 'inSec', 0.5), 0.05, 2)
  const zone = zoneOf(wstr(v, 'pos', 'auto'), W, H, face, land, 0.4)
  const shape = wstr(v, 'shape', 'blob')
  const tilt = (wnum(v, 'tilt', -5) * Math.PI) / 180
  const seed = Math.round(wnum(v, 'seed', 5))
  const sizeOf = (p: Pict | null): [number, number] => {
    const aspect = p ? clamp(p.iw / Math.max(1, p.ih), 0.6, 2) : 1.3
    let w = Math.min(zone.w, W * clamp(wnum(v, 'size', 0.62), 0.2, 1))
    let h = w / aspect
    if (h > zone.h * 0.92) {
      h = zone.h * 0.92
      w = h * aspect
    }
    return [w, h]
  }
  const cx = zone.x + zone.w / 2
  const cy = zone.y + zone.h / 2
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kOut
  // 背后托着的肌理花（跟着第一张弹出来，之后慢慢转）
  if (boolParam(v, 'bloom', true)) {
    const [w0, h0] = sizeOf(list[c] ?? null)
    // 花瓣不往上伸到脸上：半径夹在「花心到下巴」的距离以内（竖屏胸前时）
    // 贴纸在头顶上方时同理：夹在「花心到额头」的距离以内
    const toFace = cy < face.y ? face.y - cy : cy - (face.y + face.h)
    const reach = land ? Infinity : Math.max(h0 * 0.55, toFace / 1.2)
    drawBloom(ctx, cx, cy, Math.min(Math.max(w0, h0) * 0.5, reach), t * 0.15, petalsOf(10, seed), rgb, clamp01(t / (inSec * 1.3)), c > 0 ? Math.max(0, 0.15 - (t - cues[c]) * 0.3) : 0, Math.max(2, S * 0.01), S, t, false)
  }
  const one = (i: number, k: number, spin: number): void => {
    if (k <= 0.001) return
    const [w, h] = sizeOf(list[i] ?? null)
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(tilt + spin)
    ctx.scale(clamp(k, 0.1, 1.15), clamp(k, 0.1, 1.15))
    drawSticker(ctx, rgb, shape, list[i] ?? null, -w / 2, -h / 2, w, h, S, list[i] ? '' : (labels[i] ?? ''))
    // 小标签：贴在贴纸左上角，歪一点
    const label = list[i] ? labels[i] : ''
    if (label) {
      const ts = S * 0.036
      setFont(ctx, ts, { family: 'douyin', weight: 900 })
      const tw = ctx.measureText(label).width + ts * 1.2
      const th = ts * 1.7
      ctx.save()
      ctx.translate(-w / 2 + tw * 0.35, -h / 2 + th * 0.1)
      ctx.rotate(-0.12)
      const p = rrPath(-tw / 2, -th / 2, tw, th, th / 2)
      ctx.lineWidth = Math.max(2, S * 0.008)
      ctx.strokeStyle = '#ffffff'
      ctx.stroke(p)
      ctx.fillStyle = tint(rgb, 1)
      ctx.fill(p)
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(label, 0, ts * 0.05)
      ctx.restore()
    }
    ctx.restore()
  }
  const since = t - cues[c]
  if (c > 0 && since < slideSec) {
    const p = since / slideSec
    one(c - 1, 1 - easeInOut(p), easeInOut(p) * 0.5)
    one(c, easeBack(p, 1.6), (1 - clamp01(p)) * -0.4)
  } else one(c, c === 0 ? easeBack(t / inSec, 1.6) : 1, c === 0 ? (1 - clamp01(t / inSec)) * -0.35 : 0)
  if (since < 0.6) burstLines(ctx, rgb, cx, cy, Math.max(...sizeOf(list[c] ?? null)) * 0.55, 1 - since / 0.6, t, S, seed + c)
  ctx.restore()
}

// ── fx-eb3-pword 重点字 ─────────────────────────────────────────────

function paintWord(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues): void {
  const { W, H, S, land } = frameOf(work)
  // 入场走按「入场用时」伸缩的时钟（默认时 tin === t）（参数体检 12-01）
  const { tin: t, kOut } = lifeOf(v, item, 0.45, 0.25)
  if (kOut <= 0.001) return
  const rgb = rgbOf(wstr(v, 'color', '#ff1f8e'))
  const face = faceRect(item, box, null)
  const lines = wstr(v, 'text', '').split('|').map((s0) => s0.trim()).filter(Boolean)
  if (!lines.length) return
  const sub = wstr(v, 'sub', '').trim()
  const zone = zoneOf(wstr(v, 'pos', 'auto'), W, H, face, land, 0.26)
  let size = clamp(wnum(v, 'size', 0.15), 0.03, 0.4) * S
  for (const line of lines) {
    setFont(ctx, size * 1.1, { family: 'douyin', weight: 900 })
    const w = ctx.measureText(line.replace(/\*\*/g, '')).width * 1.15
    if (w > zone.w) size *= zone.w / w
  }
  const lh = size * 1.12
  const total = lh * lines.length + (sub ? size * 0.55 : 0)
  if (total > zone.h) size *= zone.h / total
  const cx = zone.x + zone.w / 2
  const cy = zone.y + zone.h / 2
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kOut
  const seed = Math.round(wnum(v, 'seed', 9))
  if (boolParam(v, 'burst', true)) {
    const kb = clamp01(t / 0.5)
    drawBloom(ctx, cx, cy, size * Math.max(1.4, lines.length * 1.1), t * 0.4, petalsOf(8, seed), rgb, kb, 0, Math.max(2, S * 0.008), S, t, false)
    burstLines(ctx, rgb, cx, cy, size * Math.max(1.6, lines.length * 1.2), 1 - clamp01((t - 0.3) / 1.2) * 0.4, t, S, seed)
  }
  let y = cy - (lh * (lines.length - 1)) / 2 - (sub ? size * 0.25 : 0)
  let idx = 0
  for (const line of lines) {
    bouncyLine(ctx, rgb, line, cx, y, size, t, idx)
    idx += Array.from(line.replace(/\*\*/g, '')).length
    y += lh
  }
  if (sub) {
    const ss = size * 0.32
    ctx.save()
    ctx.globalAlpha *= clamp01((t - 0.35) / 0.3)
    setFont(ctx, ss, { family: 'douyin', weight: 900 })
    const tw = ctx.measureText(sub).width + ss * 1.2
    const p = rrPath(cx - tw / 2, y - lh / 2 + size * 0.15, tw, ss * 1.6, ss * 0.8)
    ctx.fillStyle = tint(rgb, 1)
    ctx.fill(p)
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(sub, cx, y - lh / 2 + size * 0.15 + ss * 0.82)
    ctx.restore()
  }
  ctx.restore()
}

// ── fx-eb3-plist 花瓣清单 ───────────────────────────────────────────

function paintList(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues): void {
  const { W, H, S, land } = frameOf(work)
  const { t, dur, kOut } = lifeOf(v, item, 0.4, 0.3)
  // 「入场用时」：每片花瓣弹出来的用时按它和默认 0.4 秒的比例伸缩（默认时不变）（参数体检 12-01）
  const inK = clamp(wnum(v, 'inSec', 0.4), 0.05, 3) / 0.4
  if (kOut <= 0.001) return
  const rgb = rgbOf(wstr(v, 'color', '#ff1f8e'))
  const face = faceRect(item, box, null)
  const items = listOf(wstr(v, 'items', '')).slice(0, 6)
  const n = items.length
  if (!n) return
  const cues = cueTimes(v, n, dur, false)
  const c = cueIndex(cues, t)
  const layout = wstr(v, 'layout', land ? 'column' : 'stagger')
  const zone = zoneOf(wstr(v, 'pos', 'auto'), W, H, face, land, 0.36)
  const numbered = boolParam(v, 'numbered', true)
  const rows = layout === 'row' ? 1 : n
  const chipH = Math.min(zone.h / (rows * 1.25), S * 0.11)
  const size = chipH * 0.48
  const tile = tileOf('halftone', tint(rgb, 1), S * 0.016)
  const pat = tile ? ctx.createPattern(tile, 'repeat') : null
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kOut
  items.forEach((label, i) => {
    const k = easeBack((t - cues[i]) / (0.42 * inK), 1.7)
    if (k <= 0.001) return
    setFont(ctx, size, { family: 'douyin', weight: 900 })
    const tw = ctx.measureText(label).width
    const cw = Math.min(zone.w * (layout === 'row' ? 1 / n - 0.02 : 0.9), tw + chipH * (numbered ? 1.7 : 0.9))
    let x: number
    let y: number
    if (layout === 'row') {
      x = zone.x + (zone.w / n) * (i + 0.5) - cw / 2
      y = zone.y + zone.h / 2 - chipH / 2
    } else if (layout === 'column') {
      x = zone.x + zone.w / 2 - cw / 2
      y = zone.y + (zone.h - rows * chipH * 1.25) / 2 + i * chipH * 1.25
    } else {
      // 左右错开往下排，像花瓣一片片落下来
      x = zone.x + zone.w / 2 - cw / 2 + (i % 2 === 0 ? -1 : 1) * zone.w * 0.12
      y = zone.y + (zone.h - rows * chipH * 1.25) / 2 + i * chipH * 1.25
    }
    const active = i === c
    const sc = clamp(k, 0.2, 1.2) * (active ? 1.08 : 1)
    const rot = (i % 2 === 0 ? -1 : 1) * 0.05
    ctx.save()
    ctx.translate(x + cw / 2, y + chipH / 2)
    ctx.rotate(rot)
    ctx.scale(sc, sc)
    const p = rrPath(-cw / 2, -chipH / 2, cw, chipH, chipH / 2)
    ctx.lineJoin = 'round'
    ctx.lineWidth = Math.max(2, S * 0.01)
    ctx.strokeStyle = '#ffffff'
    ctx.stroke(p)
    const g = ctx.createLinearGradient(-cw / 2, 0, cw / 2, 0)
    g.addColorStop(0, tint(rgb, active ? 1 : 0.75))
    g.addColorStop(1, tint(rgb, active ? 0.8 : 0.45))
    ctx.fillStyle = g
    ctx.fill(p)
    if (pat) {
      ctx.save()
      ctx.clip(p)
      ctx.globalAlpha *= 0.35
      ctx.fillStyle = pat
      ctx.fillRect(cw * 0.1, -chipH / 2, cw * 0.4, chipH)
      ctx.restore()
    }
    let tx = -cw / 2 + chipH * 0.45
    if (numbered) {
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(-cw / 2 + chipH * 0.5, 0, chipH * 0.34, 0, TAU)
      ctx.fill()
      setFont(ctx, chipH * 0.42, { family: 'douyin', weight: 900 })
      ctx.fillStyle = tint(rgb, 1)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(i + 1), -cw / 2 + chipH * 0.5, chipH * 0.03)
      tx = -cw / 2 + chipH * 1.0
    }
    setFont(ctx, size, { family: 'douyin', weight: 900 })
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#ffffff'
    ctx.fillText(label, tx, size * 0.05, cw - (tx + cw / 2) - chipH * 0.3)
    ctx.restore()
    if (active && t - cues[i] < 0.5) burstLines(ctx, rgb, x + cw / 2, y + chipH / 2, cw * 0.55, 1 - (t - cues[i]) / 0.5, t, S, i + 3)
  })
  ctx.restore()
}

// ── fx-eb3-pwipe 网点转场 ───────────────────────────────────────────

function paintWipe(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues): void {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.2, item.duration ?? 0.6)
  const p = clamp01(t / dur)
  const a = p < 0.5 ? easeInOut(p / 0.5) : 1 - easeInOut((p - 0.5) / 0.5)
  if (a <= 0.001) return
  const rgb = rgbOf(wstr(v, 'color', '#ff1f8e'))
  const face = faceRect(item, box, null)
  const from = wstr(v, 'from', 'face')
  const [ox, oy] =
    from === 'center' ? [W / 2, H / 2] : from === 'left' ? [0, H / 2] : from === 'right' ? [W, H / 2] : from === 'bottom' ? [W / 2, H] : [face.x + face.w / 2, face.y + face.h / 2]
  const far = Math.max(Math.hypot(ox, oy), Math.hypot(W - ox, oy), Math.hypot(ox, H - oy), Math.hypot(W - ox, H - oy))
  const step = clamp(wnum(v, 'dot', 0.045), 0.01, 0.15) * S
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = tint(rgb, 1)
  if (a > 0.97) ctx.fillRect(0, 0, W, H)
  else {
    for (let y = step / 2; y < H + step; y += step) {
      for (let x = step / 2; x < W + step; x += step) {
        const d = Math.hypot(x - ox, y - oy) / far
        const r = clamp01(a * 1.6 - d * 0.6) * step * 0.74
        if (r < 0.5) continue
        ctx.beginPath()
        ctx.arc(x, y, r, 0, TAU)
        ctx.fill()
      }
    }
  }
  // 花瓣碎屑：从中心往外甩
  if (boolParam(v, 'confetti', true)) {
    const rr = rand(13)
    for (let i = 0; i < 14; i += 1) {
      const ang = rr() * TAU
      const d = (0.2 + p * 0.9) * far * (0.5 + rr() * 0.5)
      const s = S * (0.02 + rr() * 0.03)
      ctx.save()
      ctx.globalAlpha = clamp01(1 - Math.abs(p - 0.5) * 1.6)
      ctx.translate(ox + Math.cos(ang) * d, oy + Math.sin(ang) * d)
      ctx.rotate(ang + p * 4)
      ctx.fillStyle = i % 3 === 0 ? '#ffffff' : tint(rgb, 0.45)
      ctx.beginPath()
      ctx.ellipse(0, 0, s, s * 0.45, 0, 0, TAU)
      ctx.fill()
      ctx.restore()
    }
  }
  ctx.restore()
}

export const EB3D_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-pframe': paintFrame,
  'fx-eb3-psticker': paintSticker,
  'fx-eb3-pword': (work, ctx, box, item, v) => paintWord(work, ctx, box, item, v),
  'fx-eb3-plist': (work, ctx, box, item, v) => paintList(work, ctx, box, item, v),
  'fx-eb3-pwipe': (work, ctx, box, item, v) => paintWipe(work, ctx, box, item, v)
}

export function paintEb3dThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3D_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const rgb = rgbOf('#ff1f8e')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#5b6274'
  ctx.fill(rrPath(W * 0.05, H * 0.05, W * 0.9, H * 0.9, S * 0.04))
  ctx.fillStyle = '#e8c4a8'
  ctx.beginPath()
  ctx.ellipse(W / 2, H * 0.32, S * 0.1, S * 0.13, 0, 0, TAU)
  ctx.fill()
  if (id === 'fx-eb3-pframe') drawBloom(ctx, W * 0.1, H * 0.9, S * 0.3, 0.3, petalsOf(9, 3), rgb, 1, 0, S * 0.01, S, 0, true)
  else if (id === 'fx-eb3-psticker') {
    drawBloom(ctx, W / 2, H * 0.7, S * 0.36, 0.2, petalsOf(10, 5), rgb, 1, 0, S * 0.01, S, 0, false)
    drawSticker(ctx, rgb, 'blob', null, W * 0.3, H * 0.56, W * 0.4, H * 0.28, S, 'B-ROLL')
  } else if (id === 'fx-eb3-pword') bouncyLine(ctx, rgb, '只看**三点**', W / 2, H * 0.72, S * 0.16, 9, 0)
  else if (id === 'fx-eb3-plist') {
    ;['肤色', '唇色', '场合'].forEach((s0, i) => {
      const y = H * (0.56 + i * 0.13)
      ctx.fillStyle = tint(rgb, 1 - i * 0.15)
      ctx.fill(rrPath(W * 0.3 + (i % 2) * W * 0.06, y, W * 0.36, H * 0.1, H * 0.05))
      setFont(ctx, H * 0.06, { family: 'douyin', weight: 900 })
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(s0, W * 0.48 + (i % 2) * W * 0.06, y + H * 0.05)
    })
  } else {
    ctx.fillStyle = tint(rgb, 1)
    const step = S * 0.07
    for (let y = step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) {
      const r = clamp01(1.3 - (x / W) * 1.2) * step * 0.7
      if (r > 0.5) {
        ctx.beginPath()
        ctx.arc(x, y, r, 0, TAU)
        ctx.fill()
      }
    }
  }
  return true
}
