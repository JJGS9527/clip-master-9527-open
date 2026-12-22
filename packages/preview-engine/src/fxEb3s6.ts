/**
 * 「多层版式」第六种剪辑风格（花爆海报）元件车间的补充元件。原有的六个元件（fx-eb3-pframe 海报边框、fx-eb3-psticker 素材贴纸、
 * fx-eb3-pword 重点字、fx-eb3-plist 花瓣清单、fx-eb3-pwipe 网点转场、fx-eb3-bloom 海报页 / 炸开）在 fxEb3d.ts / fxEb3c.ts，
 * 这里补齐口播里常见、原来没有的几种场合，用的是同一套海报语言（单色、肌理花瓣、白色模切边、网点影子、弹跳粗圆字、放射短线）：
 *
 * - fx-eb3s6-number   大数字花章：扇贝圆章里数字滚上去，背后一朵肌理花，落地时放射短线炸一下，旁边弹跳说明字
 * - fx-eb3s6-compare  双贴纸对比：两张模切贴纸从两边歪着弹进来，中间一颗爆炸星 VS，讲到结论时赢的一边盖勾、输的一边变淡
 * - fx-eb3s6-quote    金句斜带：一条白纸斜带从左边扫进来横穿画面（避开脸），网点镶边、大引号花瓣，弹跳粗圆字
 * - fx-eb3s6-stamp    盖章：一枚圆形橡皮章从大砸下来（带磨损和溅墨），角上盖「必看」「重点」「已验证」
 * - fx-eb3s6-ending   片尾海报（不用抠像）：主画面收进扇贝贴纸窗，背后大花转、四周飞短线，弹跳标题 + 关注按钮被鼠标点一下、盖上「已关注」章
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */
import { paintSpeaker } from './hostFraming'
import { numParam as wnum, strParam as wstr, type MotionParamDef } from './motionParams'
import { rrPath } from './fxZen'
import { easeBack, easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { drawBloom, petalsOf, rand, rgbOf, sparks, tileOf, tint } from './fxEb3c'
import { bouncyLine, burstLines, drawSticker, lifeOf, zoneOf, type RGB } from './fxEb3d'
import { C, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, lerp, sec, setFont, timeOf, type Ctx } from './fxWgKit'
import { picts } from './fxEb3s1Kit'
import { cursor } from './fxEb3s2Kit'
import { fmtNum, numParts } from './fxEb3s5Kit'

const TAU = Math.PI * 2
const COLOR = (): MotionParamDef => C('color', '主色（一条片子只用一种，和海报边框一致）', '#ff1f8e')
const IN = (def: number): MotionParamDef => sec(R('inSec', '入场用时', 'anim', 0.1, 2, 0.01, def))
const OUT = (def: number): MotionParamDef => sec(R('outSec', '结尾收走（0 = 直接消失）', 'anim', 0, 1.5, 0.01, def))
const SEED = (def: number): MotionParamDef => R('seed', '花样（换一个数换一种排法）', 'look', 1, 99, 1, def)
const POS = (): MotionParamDef =>
  Sel('pos', '放哪', 'transform', 'auto', [
    ['auto', '自动（避开人脸：竖屏在胸前，横屏在人旁边空的那边）'],
    ['top', '上方'],
    ['middle', '中间'],
    ['bottom', '下方'],
    ['left', '左边'],
    ['right', '右边']
  ])
const pipes = (raw: string): string[] => raw.split(/\s*[|\n]\s*/).map((x) => x.trim()).filter(Boolean)

// ── 元件表 ────────────────────────────────────────────────────────────

export const EB3S6_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3s6-number',
    name: '风格6·大数字花章（扇贝圆章里数字滚上去，背后肌理花，落地炸短线，旁边弹跳说明字）',
    category: 'eb3',
    durationFrames: 105,
    params: [
      COLOR(),
      T('value', '数字（可带前后缀：93% / 1.5万 / ¥299）', '93%'),
      T('from', '从几开始滚', '0'),
      T('label', '旁边的说明（| 分行，**词** 放大）', '的人|都**选错了**'),
      POS(),
      R('size', '圆章大小（占画面短边）', 'transform', 0.1, 0.4, 0.005, 0.22),
      sec(R('rollSec', '滚动用时', 'anim', 0.3, 3, 0.01, 1)),
      SEED(11),
      IN(0.45),
      OUT(0.3)
    ]
  },
  {
    id: 'fx-eb3s6-compare',
    name: '风格6·双贴纸对比（两张模切贴纸歪着弹进来，中间爆炸星 VS，讲到结论赢的一边盖勾）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      COLOR(),
      I('img', '左边素材（素材位：图片 / 视频）'),
      I('img2', '右边素材（素材位：图片 / 视频）'),
      T('left', '左边的名字（没素材时印在贴纸上）', '冷皮'),
      T('right', '右边的名字', '暖皮'),
      Sel('win', '谁赢', 'look', 'none', [
        ['none', '不分输赢（默认）'],
        ['left', '左边'],
        ['right', '右边']
      ]),
      // 不分输赢时没有结论那一刻（参数体检 12-01）
      { ...T('times', '讲到结论的秒数（效果条里第几秒；空 = 过半）', ''), when: [{ key: 'win', not: ['none'] }] },
      POS(),
      // 花样只管赢的一边炸开的短线（参数体检 12-01）
      { ...SEED(13), when: [{ key: 'win', not: ['none'] }] },
      IN(0.5),
      OUT(0.3)
    ]
  },
  {
    id: 'fx-eb3s6-quote',
    name: '风格6·金句斜带（白纸斜带从左扫进来横穿画面，网点镶边 + 大引号花瓣 + 弹跳粗圆字）',
    category: 'eb3',
    durationFrames: 105,
    params: [
      COLOR(),
      T('text', '金句（| 分行，**词** 放大加网点影子）', '适合你的/才是**好看的**'),
      T('by', '右下角署名小字（空 = 不要）', ''),
      Sel('pos', '放哪', 'transform', 'auto', [
        ['auto', '自动（脸在上半就放脸下面，否则放脸上面）'],
        ['top', '上方'],
        ['middle', '中间'],
        ['bottom', '下方']
      ]),
      R('tilt', '斜带角度', 'transform', -12, 12, 0.5, -4, '°'),
      // 「花样」不摆：金句斜带的画法里不读 seed（参数体检 12-01）
      IN(0.5),
      OUT(0.3)
    ]
  },
  {
    id: 'fx-eb3s6-stamp',
    name: '风格6·盖章（圆形橡皮章从大砸下来，带磨损和溅墨，盖在角上）',
    category: 'eb3',
    durationFrames: 75,
    params: [
      COLOR(),
      T('text', '章中间的字（2–4 个字）', '必看'),
      T('ring', '外圈一圈小字（空 = 不要）', 'MUST · SEE · 重点'),
      Sel('pos', '盖在哪', 'transform', 'auto', [
        ['auto', '自动（离脸远的上角）'],
        ['tl', '左上'],
        ['tr', '右上'],
        ['bl', '左下'],
        ['br', '右下'],
        ['center', '正中']
      ]),
      R('size', '章的大小（占画面短边）', 'transform', 0.08, 0.4, 0.005, 0.15),
      R('tiltDeg', '歪多少', 'transform', -30, 30, 0.5, -12, '°'),
      SEED(19),
      IN(0.25),
      OUT(0.3)
    ]
  },
  {
    id: 'fx-eb3s6-ending',
    name: '风格6·片尾海报（主画面收进扇贝贴纸窗，背后大花转，弹跳标题 + 点关注盖章；不用抠像）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      COLOR(),
      T('title', '标题（| 分行，**词** 放大）', '关注我|下期**见**'),
      T('cta', '按钮（| 分隔，第一个被点）', '关注|点赞|收藏'),
      T('done', '点完盖的章', '已关注'),
      sec(R('clickAt', '鼠标点下去的时刻（0 = 自动）', 'anim', 0, 30, 0.05, 0)),
      SEED(7),
      sec(R('inSec', '收进贴纸窗的用时', 'anim', 0.2, 2, 0.01, 0.7))
    ]
  }
]

export const EB3S6_IDS: ReadonlySet<string> = new Set(EB3S6_EFFECT_ASSETS.map((d) => d.id))
/** 海报边框 / 片尾重画整层 1 → 贴纸、字、清单、数字、对比、金句 5 → 盖章 7 → 网点转场 8（同一档保持效果条先后） */
export const EB3S6_ORDER: Readonly<Record<string, number>> = {
  'fx-eb3-pframe': 1,
  'fx-eb3s6-ending': 1,
  'fx-eb3-psticker': 5,
  'fx-eb3-pword': 5,
  'fx-eb3-plist': 5,
  'fx-eb3s6-number': 5,
  'fx-eb3s6-compare': 5,
  'fx-eb3s6-quote': 5,
  'fx-eb3s6-stamp': 7,
  'fx-eb3-pwipe': 8
}

// ── 共用 ──────────────────────────────────────────────────────────────

/** 扇贝圆（圆周上一圈小波浪） */
export function scallopCircle(cx: number, cy: number, r: number, bumps: number, amp = 0.05): Path2D {
  const p = new Path2D()
  const N = 180
  for (let i = 0; i <= N; i += 1) {
    const a = (i / N) * TAU
    const rr = r * (1 + amp * Math.sin(a * bumps))
    const x = cx + Math.cos(a) * rr
    const y = cy + Math.sin(a) * rr
    if (i === 0) p.moveTo(x, y)
    else p.lineTo(x, y)
  }
  p.closePath()
  return p
}

/** 网点影子 → 白色模切边 → 主色实心：一块海报贴纸的底 */
export function stickerBase(ctx: Ctx, path: Path2D, rgb: RGB, S: number, fill: string): void {
  const tile = tileOf('halftone', tint(rgb, 1), S * 0.018)
  const pat = tile ? ctx.createPattern(tile, 'repeat') : null
  ctx.save()
  ctx.translate(S * 0.02, S * 0.026)
  ctx.fillStyle = pat ?? tint(rgb, 0.6)
  ctx.fill(path)
  ctx.restore()
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineWidth = Math.max(4, S * 0.022)
  ctx.strokeStyle = '#ffffff'
  ctx.stroke(path)
  ctx.fillStyle = fill
  ctx.fill(path)
  ctx.restore()
}

/** 爆炸星（尖角 n 个） */
export function starburst(cx: number, cy: number, r: number, n: number, inner = 0.72): Path2D {
  const p = new Path2D()
  for (let i = 0; i < n * 2; i += 1) {
    const a = (i / (n * 2)) * TAU - Math.PI / 2
    const rr = i % 2 ? r * inner : r
    const x = cx + Math.cos(a) * rr
    const y = cy + Math.sin(a) * rr
    if (i === 0) p.moveTo(x, y)
    else p.lineTo(x, y)
  }
  p.closePath()
  return p
}

/** 主色胶囊 + 白字（标签） */
export function capsule(ctx: Ctx, rgb: RGB, text: string, cx: number, cy: number, size: number, k: number, fill?: string, ink = '#ffffff'): number {
  setFont(ctx, size, { family: 'douyin', weight: 900 })
  const w = ctx.measureText(text).width + size * 1.3
  const h = size * 1.75
  if (k <= 0.001 || !text) return w
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(clamp(k, 0.1, 1.2), clamp(k, 0.1, 1.2))
  const p = rrPath(-w / 2, -h / 2, w, h, h / 2)
  ctx.lineWidth = Math.max(2, size * 0.22)
  ctx.strokeStyle = '#ffffff'
  ctx.stroke(p)
  ctx.fillStyle = fill ?? tint(rgb, 1)
  ctx.fill(p)
  ctx.fillStyle = ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 0, size * 0.05)
  ctx.restore()
  return w
}

/** 几行弹跳字自动缩到 maxW / maxH 放得下，画在 (cx, cy) 居中；返回字号 */
export function bouncyBlock(ctx: Ctx, rgb: RGB, lines: string[], cx: number, cy: number, size0: number, maxW: number, maxH: number, t: number): number {
  let size = size0
  for (const line of lines) {
    setFont(ctx, size * 1.1, { family: 'douyin', weight: 900 })
    const w = ctx.measureText(line.replace(/\*\*/g, '')).width * 1.15
    if (w > maxW) size *= maxW / w
  }
  if (size * 1.15 * lines.length > maxH) size = maxH / (1.15 * lines.length)
  const lh = size * 1.15
  let y = cy - (lh * (lines.length - 1)) / 2
  let idx = 0
  for (const line of lines) {
    bouncyLine(ctx, rgb, line, cx, y, size, t, idx)
    idx += Array.from(line.replace(/\*\*/g, '')).length
    y += lh
  }
  return size
}

// ── 大数字花章 ────────────────────────────────────────────────────────

const paintNumber: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, H, S, land } = frameOf(work)
  const { t, kIn, kOut } = lifeOf(v, item, 0.45, 0.3)
  if (kOut <= 0.001) return
  const rgb = rgbOf(wstr(v, 'color', '#ff1f8e'))
  const face = faceRect(item, box, null)
  const zone = zoneOf(wstr(v, 'pos', 'auto'), W, H, face, land, 0.28)
  const label = pipes(wstr(v, 'label', ''))
  // 有说明时圆章小一点、靠左，右边留够地方给弹跳说明字
  const R0 = Math.min(clamp(wnum(v, 'size', 0.22), 0.05, 0.5) * S, zone.h * 0.46, label.length ? zone.w * 0.2 : zone.w * 0.4)
  const cx = label.length ? zone.x + R0 * 1.15 : zone.x + zone.w / 2
  const cy = zone.y + zone.h / 2
  const seed = Math.round(wnum(v, 'seed', 11))
  const roll = clamp(wnum(v, 'rollSec', 1), 0.3, 3)
  const parts = numParts(wstr(v, 'value', '93%')) ?? { pre: '', n: 0, dec: 0, post: wstr(v, 'value', '') }
  const from = parseFloat(wstr(v, 'from', '0')) || 0
  const q = easeOut(clamp01((t - 0.15) / roll))
  const landT = t - 0.15 - roll
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kOut
  drawBloom(ctx, cx, cy, R0 * 1.45, t * 0.35, petalsOf(9, seed), rgb, clamp01(t / 0.6), landT > 0 && landT < 0.4 ? 1 - landT / 0.4 : 0, Math.max(2, S * 0.008), S, t, false)
  // 圆章：弹进来，落地时再鼓一下
  const pulse = landT > 0 && landT < 0.3 ? 1 + 0.08 * Math.sin((landT / 0.3) * Math.PI) : 1
  const k = clamp(kIn, 0, 1.2) * pulse
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(-0.08 + Math.sin(t * 1.3) * 0.02)
  ctx.scale(k, k)
  stickerBase(ctx, scallopCircle(0, 0, R0, 16, 0.045), rgb, S, tint(rgb, 1))
  // 内圈细虚线
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'
  ctx.lineWidth = Math.max(1.5, R0 * 0.025)
  ctx.setLineDash([R0 * 0.06, R0 * 0.05])
  ctx.beginPath()
  ctx.arc(0, 0, R0 * 0.82, 0, TAU)
  ctx.stroke()
  ctx.setLineDash([])
  const text = `${parts.pre}${fmtNum(lerp(from, parts.n, q), parts.dec)}${parts.post}`
  let fs = R0 * 0.72
  setFont(ctx, fs, { family: 'douyin', weight: 900 })
  const tw = ctx.measureText(text).width
  if (tw > R0 * 1.5) fs *= (R0 * 1.5) / tw
  setFont(ctx, fs, { family: 'douyin', weight: 900 })
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#ffffff'
  ctx.fillText(text, 0, fs * 0.05)
  ctx.restore()
  if (landT > 0) burstLines(ctx, rgb, cx, cy, R0 * 1.12, 1 - clamp01((landT - 0.3) / 0.8), t, S, seed)
  if (label.length) {
    const lx0 = cx + R0 * 1.5
    const lw = zone.x + zone.w - lx0
    bouncyBlock(ctx, rgb, label, lx0 + lw / 2, cy, S * 0.11, lw * 0.98, zone.h * 0.85, t - 0.35)
  }
  ctx.restore()
}

// ── 双贴纸对比 ────────────────────────────────────────────────────────

const paintCompare: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  // 入场（两张贴纸弹进来、名字胶囊、VS）走按「入场用时」伸缩的时钟 tin；结论时刻照常按 t
  const { t, tin, dur, kOut } = lifeOf(v, item, 0.5, 0.3)
  if (kOut <= 0.001) return
  const rgb = rgbOf(wstr(v, 'color', '#ff1f8e'))
  const face = faceRect(item, box, null)
  const zone = zoneOf(wstr(v, 'pos', 'auto'), W, H, face, land, 0.3)
  const [pl, pr] = picts(v, tools.image, 2)
  const win = wstr(v, 'win', 'none')
  const at0 = parseFloat(wstr(v, 'times', '').split(',')[0])
  const verdictAt = Number.isFinite(at0) ? at0 : dur * 0.55
  const vk = win === 'none' ? 0 : clamp(easeBack((t - verdictAt) / 0.35, 2), 0, 1.2)
  const sw = Math.min(zone.w * 0.4, (zone.h * 0.8) / 0.82)
  const sh = sw * 0.82
  const cy = zone.y + zone.h * 0.44
  const seed = Math.round(wnum(v, 'seed', 13))
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kOut
  const side = (s: -1 | 1): void => {
    const isL = s < 0
    const k = clamp(easeBack((tin - (isL ? 0 : 0.1)) / 0.5, 1.5), 0, 1.15)
    if (k <= 0.001) return
    const cx = zone.x + zone.w * (isL ? 0.25 : 0.75)
    const winner = (win === 'left' && isL) || (win === 'right' && !isL)
    const loser = win !== 'none' && !winner
    ctx.save()
    ctx.globalAlpha *= clamp01(k * 2) * (loser ? 1 - 0.5 * clamp01(vk) : 1)
    ctx.translate(cx + (1 - clamp01(k)) * s * W * 0.5, cy)
    ctx.rotate(s * (0.07 + (1 - clamp01(k)) * 0.3))
    const sc = winner ? 1 + 0.06 * clamp01(vk) : 1
    ctx.scale(sc, sc)
    drawSticker(ctx, rgb, 'blob', isL ? pl : pr, -sw / 2, -sh / 2, sw, sh, S, wstr(v, isL ? 'left' : 'right', ''))
    if (loser && vk > 0.01) {
      ctx.strokeStyle = 'rgba(40,40,40,0.75)'
      ctx.lineWidth = Math.max(4, S * 0.014)
      ctx.lineCap = 'round'
      const d = sh * 0.28 * clamp01(vk)
      ctx.beginPath()
      ctx.moveTo(-d, -d)
      ctx.lineTo(d, d)
      ctx.moveTo(d, -d)
      ctx.lineTo(-d, d)
      ctx.stroke()
    }
    ctx.restore()
    // 名字胶囊（有素材时才单独挂，没素材名字已经印在贴纸上）
    const name = wstr(v, isL ? 'left' : 'right', '')
    if ((isL ? pl : pr) && name) capsule(ctx, rgb, name, cx, cy + sh / 2 + S * 0.035, S * 0.034, clamp(easeBack((tin - 0.35 - (isL ? 0 : 0.08)) / 0.35, 1.6), 0, 1.2))
    if (winner && vk > 0.01) {
      // 盖勾：右上角一枚小圆章
      const r = S * 0.05
      ctx.save()
      ctx.translate(cx + sw * 0.38, cy - sh * 0.42)
      ctx.rotate(-0.2)
      ctx.scale(vk, vk)
      stickerBase(ctx, scallopCircle(0, 0, r, 12, 0.06), rgb, S, tint(rgb, 1))
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = Math.max(3, r * 0.2)
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.beginPath()
      ctx.moveTo(-r * 0.42, 0)
      ctx.lineTo(-r * 0.1, r * 0.32)
      ctx.lineTo(r * 0.45, -r * 0.35)
      ctx.stroke()
      ctx.restore()
      burstLines(ctx, rgb, cx, cy, sw * 0.6, 1 - clamp01((t - verdictAt - 0.3) / 0.8), t, S, seed + 3)
    }
  }
  side(-1)
  side(1)
  // 中间的爆炸星 VS
  const kv = clamp(easeBack((tin - 0.35) / 0.35, 2.2), 0, 1.3)
  if (kv > 0.001) {
    const r = Math.min(zone.w * 0.1, S * 0.075)
    const vx = zone.x + zone.w / 2
    ctx.save()
    ctx.translate(vx, cy)
    ctx.rotate(Math.sin(t * 2.5) * 0.08)
    ctx.scale(kv, kv)
    stickerBase(ctx, starburst(0, 0, r, 11, 0.74), rgb, S, tint(rgb, 1))
    setFont(ctx, r * 0.72, { family: 'douyin', weight: 900 })
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('VS', 0, r * 0.05)
    ctx.restore()
  }
  ctx.restore()
}

// ── 金句斜带 ──────────────────────────────────────────────────────────

const paintQuote: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, H, S, land } = frameOf(work)
  const { tin: t, kOut } = lifeOf(v, item, 0.5, 0.3)
  if (kOut <= 0.001) return
  const rgb = rgbOf(wstr(v, 'color', '#ff1f8e'))
  const face = faceRect(item, box, null)
  const lines = pipes(wstr(v, 'text', '').replace(/\//g, '|'))
  if (!lines.length) return
  const pos = wstr(v, 'pos', 'auto')
  const fcy = face.y + face.h / 2
  const bandH = Math.min(H * (land ? 0.34 : 0.2), S * 0.14 * lines.length + S * 0.1)
  let cy: number
  if (pos === 'top') cy = H * 0.2
  else if (pos === 'middle') cy = H * 0.5
  else if (pos === 'bottom') cy = H * 0.7
  else cy = fcy < H * 0.45 ? clamp(face.y + face.h * 1.9 + bandH / 2, H * 0.45, H * 0.76 - bandH / 2) : clamp(face.y - face.h * 0.6 - bandH / 2, H * 0.12 + bandH / 2, H * 0.5)
  const tilt = (clamp(wnum(v, 'tilt', -4), -20, 20) * Math.PI) / 180
  const sweep = easeOut(clamp01(t / 0.45))
  const L = Math.hypot(W, H)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kOut
  ctx.translate(W / 2, cy)
  ctx.rotate(tilt)
  // 斜带从左边扫进来
  const x0 = -L / 2
  const bw = L * sweep
  const tile = tileOf('halftone', tint(rgb, 1), S * 0.016)
  const pat = tile ? ctx.createPattern(tile, 'repeat') : null
  ctx.fillStyle = pat ?? tint(rgb, 0.5)
  ctx.fillRect(x0 + S * 0.015, -bandH / 2 + S * 0.022, bw, bandH)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(x0, -bandH / 2, bw, bandH)
  const edge = Math.max(4, S * 0.012)
  ctx.fillStyle = tint(rgb, 1)
  ctx.fillRect(x0, -bandH / 2, bw, edge)
  ctx.fillRect(x0, bandH / 2 - edge, bw, edge)
  // 大引号：两片主色花瓣
  const qk = clamp(easeBack((t - 0.25) / 0.35, 1.8), 0, 1.2)
  if (qk > 0.001) {
    // 大引号压在斜带左上角、一半探出带子
    const qx = -W * 0.4
    const qy = -bandH / 2 + S * 0.03
    ctx.save()
    ctx.translate(qx, qy)
    ctx.scale(qk, qk)
    setFont(ctx, S * 0.16, { family: 'douyin', weight: 900 })
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineWidth = S * 0.02
    ctx.strokeStyle = '#ffffff'
    ctx.strokeText('“', 0, S * 0.03)
    ctx.fillStyle = tint(rgb, 1)
    ctx.fillText('“', 0, S * 0.03)
    ctx.restore()
  }
  if (sweep > 0.5) bouncyBlock(ctx, rgb, lines, 0, 0, S * 0.1, W * 0.78, bandH * 0.78, t - 0.3)
  const by = wstr(v, 'by', '').trim()
  if (by) capsule(ctx, rgb, by, W * 0.3, bandH / 2 + S * 0.01, S * 0.03, clamp(easeBack((t - 0.7) / 0.35, 1.6), 0, 1.2))
  ctx.restore()
}

// ── 盖章 ──────────────────────────────────────────────────────────────

let stampCanvas: HTMLCanvasElement | null = null

const paintStamp: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, H, S } = frameOf(work)
  const { t, kOut } = lifeOf(v, item, 0.25, 0.3)
  if (kOut <= 0.001 || typeof document === 'undefined') return
  const rgb = rgbOf(wstr(v, 'color', '#ff1f8e'))
  const face = faceRect(item, box, null)
  const r = clamp(wnum(v, 'size', 0.15), 0.04, 0.5) * S
  let pos = wstr(v, 'pos', 'auto')
  if (pos === 'auto') pos = face.x + face.w / 2 > W / 2 ? 'tl' : 'tr'
  const pad = S * 0.06 + r
  const cx = pos === 'center' ? W / 2 : pos.endsWith('l') ? pad : W - pad
  const cy = pos === 'center' ? H / 2 : pos.startsWith('t') ? Math.max(pad + S * 0.05, H * 0.12) : H * 0.76 - r
  const inSec = clamp(wnum(v, 'inSec', 0.25), 0.05, 1)
  const slam = clamp01(t / inSec)
  const sc = lerp(2.4, 1, easeOut(slam))
  const seed = Math.round(wnum(v, 'seed', 19))
  // 先画进一张小画布：章的磨损只在章上抠，不碰下面的画面
  const size = Math.ceil(r * 2.6)
  stampCanvas ??= document.createElement('canvas')
  if (stampCanvas.width !== size || stampCanvas.height !== size) {
    stampCanvas.width = size
    stampCanvas.height = size
  }
  const g = stampCanvas.getContext('2d')
  if (!g) return
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, size, size)
  g.translate(size / 2, size / 2)
  const ink = tint(rgb, 1)
  g.strokeStyle = ink
  g.fillStyle = ink
  g.lineWidth = r * 0.09
  g.beginPath()
  g.arc(0, 0, r, 0, TAU)
  g.stroke()
  g.lineWidth = r * 0.035
  g.beginPath()
  g.arc(0, 0, r * 0.78, 0, TAU)
  g.stroke()
  const ring = wstr(v, 'ring', '').trim()
  if (ring) {
    const chars = Array.from(ring)
    const fs = r * 0.16
    setFont(g, fs, { family: 'douyin', weight: 900 })
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const span = Math.min(TAU * 0.92, chars.length * ((fs * 1.05) / (r * 0.89)))
    chars.forEach((ch, i) => {
      const a = -Math.PI / 2 - span / 2 + (span * (i + 0.5)) / chars.length
      g.save()
      g.rotate(a + Math.PI / 2)
      g.fillText(ch, 0, -r * 0.89)
      g.restore()
    })
  }
  const text = wstr(v, 'text', '必看').trim()
  let fs = r * 0.62
  setFont(g, fs, { family: 'douyin', weight: 900 })
  const tw = g.measureText(text).width
  if (tw > r * 1.3) fs *= (r * 1.3) / tw
  setFont(g, fs, { family: 'douyin', weight: 900 })
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, 0, fs * 0.05)
  // 两颗小星
  for (const sx of [-1, 1]) {
    g.save()
    g.translate(sx * r * 0.55, r * 0.42)
    g.beginPath()
    for (let i = 0; i < 10; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5
      const rr = i % 2 ? r * 0.035 : r * 0.08
      if (i === 0) g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
      else g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
    }
    g.closePath()
    g.fill()
    g.restore()
  }
  // 磨损：随机抠掉一些小点
  const rr = rand(seed)
  g.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 90; i += 1) {
    const a = rr() * TAU
    const d = Math.sqrt(rr()) * r * 1.05
    g.beginPath()
    g.arc(Math.cos(a) * d, Math.sin(a) * d, r * (0.008 + rr() * 0.025), 0, TAU)
    g.fill()
  }
  g.globalCompositeOperation = 'source-over'
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kOut * clamp01(slam * 1.6) * 0.92
  // 溅墨：落地那一下周围甩出几滴
  if (slam >= 1 && t < inSec + 0.5) {
    const sp = rand(seed + 5)
    const p = (t - inSec) / 0.5
    ctx.fillStyle = ink
    for (let i = 0; i < 9; i += 1) {
      const a = sp() * TAU
      const d = r * (1.1 + sp() * 0.35 + p * 0.25)
      ctx.globalAlpha = kOut * (1 - p) * 0.85
      ctx.beginPath()
      ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, r * (0.025 + sp() * 0.04), 0, TAU)
      ctx.fill()
    }
    ctx.globalAlpha = kOut * 0.92
  }
  ctx.translate(cx, cy)
  ctx.rotate((clamp(wnum(v, 'tiltDeg', -12), -45, 45) * Math.PI) / 180)
  ctx.scale(sc, sc)
  ctx.drawImage(stampCanvas, -size / 2, -size / 2)
  ctx.restore()
}

// ── 片尾海报 ──────────────────────────────────────────────────────────

const paintEnding: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(1, item.duration ?? 5)
  const snap = tools.snapshot('eb3s6-ending', work)
  if (!snap) return
  const rgb = rgbOf(wstr(v, 'color', '#ff1f8e'))
  const face = faceRect(item, box, null)
  const inSec = clamp(wnum(v, 'inSec', 0.7), 0.2, 2)
  const e = easeInOut(t / inSec)
  const seed = Math.round(wnum(v, 'seed', 7))
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  // 窗口：从整屏收成扇贝贴纸窗
  const tw = land ? H * 0.62 : W * 0.6
  const th = tw * 1.08
  const tcx = land ? W * 0.3 : W / 2
  const tcy = land ? H * 0.5 : H * 0.33
  const ww = lerp(W, tw, e)
  const wh = lerp(H, th, e)
  const wcx = lerp(W / 2, tcx, e)
  const wcy = lerp(H / 2, tcy, e)
  const bloomK = clamp01((t - inSec * 0.5) / 0.8)
  drawBloom(ctx, tcx, tcy, Math.max(tw, th) * 0.78, t * 0.15, petalsOf(12, seed), rgb, bloomK, 0, Math.max(2, S * 0.012), S, t, false)
  sparks(ctx, tcx, tcy, Math.max(tw, th) * 0.62, rgb, bloomK, t, S, seed, W, H)
  const shape = (x: number, y: number, w: number, h: number): Path2D => {
    if (e < 0.999) return rrPath(x, y, w, h, Math.min(w, h) * 0.12 * e)
    return scallopCircleRect(x, y, w, h, S)
  }
  const path = shape(wcx - ww / 2, wcy - wh / 2, ww, wh)
  if (e > 0.02) stickerBase(ctx, path, rgb, S * e, '#ffffff')
  ctx.save()
  ctx.clip(path)
  // 取景：脸放在窗口中间偏上，铺满
  paintSpeaker(ctx, snap, box, face, { x:wcx-ww/2, y:wcy-wh/2, w:ww, h:wh }, .42, 0, lerp(1,1.15,e))
  ctx.restore()
  const after = t - inSec * 0.7
  const lines = pipes(wstr(v, 'title', '关注我|下期**见**'))
  const titleCy = land ? H * 0.38 : H * 0.66
  const titleCx = land ? W * 0.72 : W / 2
  if (after > 0 && lines.length) bouncyBlock(ctx, rgb, lines, titleCx, titleCy, S * 0.12, land ? W * 0.4 : W * 0.86, land ? H * 0.34 : H * 0.15, after)
  const cta = pipes(wstr(v, 'cta', '关注|点赞|收藏')).slice(0, 3)
  if (cta.length) {
    const clickAt0 = clamp(wnum(v, 'clickAt', 0), 0, 60)
    const clickAt = clickAt0 > 0.01 ? clickAt0 : Math.min(dur - 0.9, inSec + 1.6)
    const bs = S * 0.062
    const by = land ? H * 0.68 : H * 0.79
    setFont(ctx, bs, { family: 'douyin', weight: 900 })
    const ws = cta.map((c) => ctx.measureText(c).width + bs * 1.3)
    const gap = bs * 0.8
    const total = ws.reduce((a, b) => a + b, 0) + gap * (ws.length - 1)
    let x = titleCx - total / 2
    let first: [number, number] = [x, by]
    cta.forEach((c, i) => {
      const k = clamp(easeBack((after - 0.5 - i * 0.12) / 0.35, 1.6), 0, 1.2)
      const bx = x + ws[i] / 2
      if (i === 0) first = [bx, by]
      const press = i === 0 && t >= clickAt && t < clickAt + 0.15 ? 0.9 : 1
      capsule(ctx, rgb, c, bx, by, bs, k * press, i === 0 ? tint(rgb, 1) : tint(rgb, 0.14), i === 0 ? '#ffffff' : tint(rgb, 1))
      x += ws[i] + gap
    })
    const mStart = clickAt - 0.7
    if (t > mStart && t < clickAt + 0.9) {
      const p = easeInOut(clamp01((t - mStart) / 0.6))
      const leave = easeInOut(clamp01((t - clickAt - 0.3) / 0.5))
      cursor(ctx, lerp(W * 0.92, first[0] + bs * 0.4, p) + leave * W * 0.2, lerp(H * 1.02, first[1] + bs * 0.2, p) + leave * H * 0.05, S * 0.055, t >= clickAt && t < clickAt + 0.15 ? 1 : 0)
    }
    // 点下去：按钮上盖一枚「已关注」章
    if (t >= clickAt) {
      const sk = clamp01((t - clickAt) / 0.22)
      // 章正好盖住第一个按钮（白底不透明，下面的「关注」不会透出来）
      const r = Math.max(ws[0] * 0.56, bs * 1.25)
      ctx.save()
      ctx.translate(first[0], first[1])
      ctx.rotate(-0.22)
      const sc = lerp(2.2, 1, easeOut(sk))
      ctx.scale(sc, sc)
      ctx.globalAlpha *= clamp01(sk * 1.6) * 0.95
      ctx.strokeStyle = tint(rgb, 1)
      ctx.lineWidth = r * 0.1
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, TAU)
      ctx.stroke()
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(0, 0, r * 0.94, 0, TAU)
      ctx.fill()
      const done = wstr(v, 'done', '已关注')
      let fs = r * 0.5
      setFont(ctx, fs, { family: 'douyin', weight: 900 })
      const dw = ctx.measureText(done).width
      if (dw > r * 1.6) fs *= (r * 1.6) / dw
      setFont(ctx, fs, { family: 'douyin', weight: 900 })
      ctx.fillStyle = tint(rgb, 1)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(done, 0, fs * 0.05)
      ctx.restore()
      if (t < clickAt + 0.9) burstLines(ctx, rgb, first[0], first[1], bs * 2.2, 1 - clamp01((t - clickAt - 0.3) / 0.6), t, S, seed + 9)
    }
  }
  ctx.restore()
}

/** 扇贝圆角矩形（片尾贴纸窗：方中带圆、边上一圈小波浪） */
export function scallopCircleRect(x: number, y: number, w: number, h: number, S: number): Path2D {
  const p = new Path2D()
  const cx = x + w / 2
  const cy = y + h / 2
  const N = 200
  const bumps = Math.max(12, Math.round((w + h) / (S * 0.07)))
  for (let i = 0; i <= N; i += 1) {
    const a = (i / N) * TAU
    const c = Math.cos(a)
    const s = Math.sin(a)
    const k = 1 + 0.025 * Math.sin(a * bumps)
    const px = cx + Math.sign(c) * Math.pow(Math.abs(c), 0.55) * (w / 2) * k
    const py = cy + Math.sign(s) * Math.pow(Math.abs(s), 0.55) * (h / 2) * k
    if (i === 0) p.moveTo(px, py)
    else p.lineTo(px, py)
  }
  p.closePath()
  return p
}

// ── 工作入口 / 缩略图 ─────────────────────────────────────────────────

export const EB3S6_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3s6-number': paintNumber,
  'fx-eb3s6-compare': paintCompare,
  'fx-eb3s6-quote': paintQuote,
  'fx-eb3s6-stamp': paintStamp,
  'fx-eb3s6-ending': paintEnding
}

const THUMB: Record<string, string> = {
  'fx-eb3s6-number': '93%',
  'fx-eb3s6-compare': 'VS',
  'fx-eb3s6-quote': '金句',
  'fx-eb3s6-stamp': '必看',
  'fx-eb3s6-ending': '关注'
}

/** 面板缩略图：白纸、一朵玫红扇贝章、白字 */
export function paintEb3s6Thumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3S6_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const rgb: RGB = [255, 31, 142]
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = tint(rgb, 0.3)
  ctx.fill(starburst(W * 0.5, H * 0.5, S * 0.46, 10, 0.6))
  ctx.fillStyle = tint(rgb, 1)
  ctx.fill(scallopCircle(W * 0.5, H * 0.5, S * 0.3, 14, 0.06))
  setFont(ctx, S * 0.17, { family: 'douyin', weight: 900 })
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#ffffff'
  ctx.fillText(THUMB[id] ?? '风格6', W * 0.5, H * 0.5, S * 0.52)
  return true
}
