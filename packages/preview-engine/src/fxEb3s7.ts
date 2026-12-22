/**
 * 「多层版式」第七种剪辑风格（绿野光带）元件车间的补充元件。原有的六个元件（fx-eb3-gframe 草地窗框、fx-eb3-gribbon 光带、
 * fx-eb3-gtitle 背后大字 + 字标、fx-eb3-gcards 卡片、fx-eb3-gword 花字、fx-eb3-gcloud 云朵转场）在 fxEb3e.ts，
 * 这里补齐口播里常见、原来没有的几种场合，用的是同一套语言（规整白边圆角卡 + 细绿内线、圆体渐变粗字、发光光带、白云、光点）：
 *
 * - fx-eb3s7-list     光带清单：几条要点做成规整白卡排成一列，一条发光光带从上往下把它们串起来，讲到哪条哪条亮（叶子序号）
 * - fx-eb3s7-number   云上大数字：一朵白云托着圆体渐变大数字滚上去，外面一圈光带转满，旁边一行说明
 * - fx-eb3s7-compare  前后对比：两张规整卡片并排落下，中间一笔光带箭头从左划到右，讲到结论时右边（或左边）那张亮起来盖叶子勾
 * - fx-eb3s7-quote    云朵金句：一大朵云从底下飘上来停在画面里（避开脸），云上写两行圆体金句，四周光点
 * - fx-eb3s7-ending   片尾（不用抠像）：主画面收进草地上的规整圆角窗，底下一排白云，圆体标题 + 绿色关注按钮被点一下，光带绕一圈
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */
import { paintSpeaker } from './hostFraming'
import { numParam as wnum, strParam as wstr, type MotionParamDef } from './motionParams'
import { rrPath } from './fxZen'
import { easeBack, easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { card, cloud, cloudBand, glowStroke, grass, lifeOf, rgbOf, rings, roundLine, shade, sparkles, sunGreen, zoneOf, type RGB } from './fxEb3e'
import { C, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, lerp, sec, setFont, timeOf, type Ctx } from './fxWgKit'
import { picts } from './fxEb3s1Kit'
import { cursor } from './fxEb3s2Kit'
import { cuesFrom, curOf } from './fxEb3s4Kit'
import { fmtNum, numParts } from './fxEb3s5Kit'

const TAU = Math.PI * 2
const GREEN = (): MotionParamDef => C('color', '主绿色（一条片子只用一种，和草地窗框一致）', '#38a84a')
const IN = (def: number): MotionParamDef => sec(R('inSec', '入场用时', 'anim', 0.1, 3, 0.01, def))
const OUT = (def: number): MotionParamDef => sec(R('outSec', '结尾收走（0 = 直接消失）', 'anim', 0, 1.5, 0.01, def))
const POS = (): MotionParamDef =>
  Sel('pos', '放哪', 'transform', 'auto', [
    ['auto', '自动（脸上下哪边空放哪边，不压脸）'],
    ['top', '上方'],
    ['middle', '中间'],
    ['bottom', '下方'],
    ['left', '左边'],
    ['right', '右边']
  ])
const pipes = (raw: string): string[] => raw.split(/\s*[|\n]\s*/).map((x) => x.trim()).filter(Boolean)

// ── 元件表 ────────────────────────────────────────────────────────────

export const EB3S7_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3s7-list',
    name: '风格7·光带清单（要点白卡排成一列，一条光带从上往下串起来，讲到哪条亮哪条）',
    category: 'eb3',
    durationFrames: 150,
    params: [GREEN(), T('items', '要点（| 分隔，2–5 条）', '早睡|多走路|少吃糖'), T('times', '讲到第几条的秒数（逗号分隔；空 = 平均分）', ''), T('title', '清单上面的小标题（空 = 不要）', ''), POS(), IN(0.5), OUT(0.3)]
  },
  {
    id: 'fx-eb3s7-number',
    name: '风格7·云上大数字（白云托着圆体大数字滚上去，外面一圈光带转满）',
    category: 'eb3',
    durationFrames: 105,
    params: [
      GREEN(),
      T('value', '数字（可带前后缀：30天 / 85% / 1.5万）', '30天'),
      T('from', '从几开始滚', '0'),
      T('label', '下面一行说明', '坚持下来的变化'),
      POS(),
      sec(R('rollSec', '滚动用时', 'anim', 0.3, 3, 0.01, 1.1)),
      IN(0.5),
      OUT(0.3)
    ]
  },
  {
    id: 'fx-eb3s7-compare',
    name: '风格7·前后对比（两张规整卡片并排落下，中间光带箭头划过去，讲到结论亮一边）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      GREEN(),
      I('img', '左边素材（素材位）'),
      I('img2', '右边素材（素材位）'),
      T('left', '左边小标题', '之前'),
      T('right', '右边小标题', '之后'),
      Sel('win', '讲到结论亮哪边', 'look', 'right', [
        ['right', '右边（默认：之后更好）'],
        ['left', '左边'],
        ['none', '都不亮']
      ]),
      T('times', '讲到结论的秒数（效果条里第几秒；空 = 过半）', ''),
      POS(),
      IN(0.55),
      OUT(0.3)
    ]
  },
  {
    id: 'fx-eb3s7-quote',
    name: '风格7·云朵金句（一大朵云飘上来，云上两行圆体金句，四周光点）',
    category: 'eb3',
    durationFrames: 105,
    params: [GREEN(), T('text', '金句（| 分行，**词** 深绿）', '慢慢来|比较**快**'), T('by', '署名小字（空 = 不要）', ''), POS(), IN(0.7), OUT(0.35)]
  },
  {
    id: 'fx-eb3s7-ending',
    name: '风格7·片尾（主画面收进草地上的圆角窗，白云 + 圆体标题 + 绿色关注按钮被点一下；不用抠像）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      GREEN(),
      T('title', '标题（| 分行，**词** 深绿）', '我们|下期**见**'),
      T('cta', '按钮（| 分隔，第一个被点）', '关注|点赞|收藏'),
      T('done', '第一个按钮点完变成', '已关注'),
      T('top', '顶上一行小字（| 分左右两段）', ''),
      sec(R('clickAt', '鼠标点下去的时刻（0 = 自动）', 'anim', 0, 30, 0.05, 0)),
      sec(R('inSec', '收进窗口的用时', 'anim', 0.2, 2, 0.01, 0.7))
    ]
  }
]

export const EB3S7_IDS: ReadonlySet<string> = new Set(EB3S7_EFFECT_ASSETS.map((d) => d.id))
/** 草地窗框 / 片尾重画整层 1 → 卡片、花字、清单、数字、对比、金句 5 → 光带 7 → 云朵转场 8（同一档保持效果条先后） */
export const EB3S7_ORDER: Readonly<Record<string, number>> = {
  'fx-eb3-gframe': 1,
  'fx-eb3s7-ending': 1,
  'fx-eb3-gtitle': 1,
  'fx-eb3-gcards': 5,
  'fx-eb3-gword': 5,
  'fx-eb3s7-list': 5,
  'fx-eb3s7-number': 5,
  'fx-eb3s7-compare': 5,
  'fx-eb3s7-quote': 5,
  'fx-eb3-gribbon': 7,
  'fx-eb3-gcloud': 8
}

// ── 共用 ──────────────────────────────────────────────────────────────

/** 规整白边圆角卡（投影 + 白边 + 细绿内线），fill 填卡面 */
export function plate(ctx: Ctx, rgb: RGB, x: number, y: number, w: number, h: number, S: number, fill: string, lit = 0): void {
  const r = Math.min(w, h) * 0.18
  const bw = Math.max(2, S * 0.007)
  ctx.save()
  ctx.shadowColor = `rgba(20,60,10,${0.3 + 0.15 * lit})`
  ctx.shadowBlur = S * (0.03 + 0.02 * lit)
  ctx.shadowOffsetY = S * 0.01
  ctx.fillStyle = '#ffffff'
  ctx.fill(rrPath(x - bw, y - bw, w + bw * 2, h + bw * 2, r + bw))
  ctx.restore()
  ctx.fillStyle = fill
  ctx.fill(rrPath(x, y, w, h, r))
  ctx.strokeStyle = shade(rgb, -0.3, 0.9)
  ctx.lineWidth = Math.max(1, S * 0.0025)
  ctx.stroke(rrPath(x + bw * 0.8, y + bw * 0.8, w - bw * 1.6, h - bw * 1.6, Math.max(0, r - bw * 0.8)))
}

/** 叶子形序号牌（两头尖的椭圆，斜着放） */
export function leaf(ctx: Ctx, rgb: RGB, cx: number, cy: number, r: number, label: string, on: boolean): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(-0.6)
  const p = new Path2D()
  p.moveTo(-r, 0)
  p.quadraticCurveTo(0, -r * 0.95, r, 0)
  p.quadraticCurveTo(0, r * 0.95, -r, 0)
  p.closePath()
  ctx.lineWidth = Math.max(2, r * 0.16)
  ctx.strokeStyle = '#ffffff'
  ctx.stroke(p)
  const g = ctx.createLinearGradient(0, -r, 0, r)
  g.addColorStop(0, on ? sunGreen(rgb) : shade(rgb, -0.45))
  g.addColorStop(1, on ? shade(rgb, 0.25) : shade(rgb, -0.2))
  ctx.fillStyle = g
  ctx.fill(p)
  ctx.strokeStyle = on ? shade(rgb, 0.4, 0.5) : 'rgba(255,255,255,0.6)'
  ctx.lineWidth = Math.max(1, r * 0.06)
  ctx.beginPath()
  ctx.moveTo(-r * 0.75, 0)
  ctx.lineTo(r * 0.75, 0)
  ctx.stroke()
  ctx.rotate(0.6)
  setFont(ctx, r * 0.95, { family: 'round', weight: 900 })
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineWidth = r * 0.18
  ctx.strokeStyle = on ? shade(rgb, 0.45) : shade(rgb, 0.05)
  ctx.strokeText(label, 0, r * 0.05)
  ctx.fillStyle = '#ffffff'
  ctx.fillText(label, 0, r * 0.05)
  ctx.restore()
}

/** 几行圆体字缩到 maxW 放得下，画在 (cx, cy) 居中（k 入场系数，逐行错开） */
export function roundBlock(ctx: Ctx, rgb: RGB, lines: string[], cx: number, cy: number, size0: number, maxW: number, maxH: number, k: number): number {
  let size = size0
  for (const line of lines) {
    setFont(ctx, size, { family: 'round', weight: 900 })
    const w = ctx.measureText(line.replace(/\*\*/g, '')).width * 1.08
    if (w > maxW) size *= maxW / w
  }
  if (size * 1.2 * lines.length > maxH) size = maxH / (1.2 * lines.length)
  const lh = size * 1.2
  lines.forEach((line, i) => roundLine(ctx, rgb, line, cx, cy - (lh * (lines.length - 1)) / 2 + i * lh, size, clamp01(k * 1.6 - i * 0.3)))
  return size
}

// ── 光带清单 ──────────────────────────────────────────────────────────

const paintList: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, H, S, land } = frameOf(work)
  const { t, tin, dur, kOut } = lifeOf(v, item, 0.5, 0.3)
  // 「入场用时」：标题走伸缩过的时钟 tin，每张卡弹出来的用时按它和默认 0.5 秒的比例伸缩（默认时不变）
  const inK = clamp(wnum(v, 'inSec', 0.5), 0.05, 4) / 0.5
  if (kOut <= 0.001) return
  const rgb = rgbOf(wstr(v, 'color', '#38a84a'))
  const face = faceRect(item, box, null)
  const items = pipes(wstr(v, 'items', '')).slice(0, 5)
  const n = Math.max(1, items.length)
  const title = wstr(v, 'title', '').trim()
  const zone = zoneOf(wstr(v, 'pos', 'auto'), W, H, face, land, 0.34)
  const titleH = title ? Math.min(S * 0.075, zone.h * 0.2) : 0
  const rowH = Math.min((zone.h - titleH) / n, S * 0.12)
  const ch = rowH * 0.78
  const cw = Math.min(zone.w * 0.86, S * 0.8)
  const cx = zone.x + zone.w / 2
  const top = zone.y + titleH + (zone.h - titleH - rowH * n) / 2
  const cues = cuesFrom(v, n, dur).map((c) => Math.max(c, 0.2))
  const cur = t >= cues[0] ? curOf(cues, t) : -1
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kOut
  if (title) roundLine(ctx, rgb, title, cx, zone.y + titleH * 0.45, titleH * 0.7, clamp01(tin / 0.5))
  // 光带：从第一张卡左边一路往下，画到正在讲的那一条
  const lx = cx - cw / 2 + ch * 0.5
  const y0 = top + rowH / 2
  const y1 = top + rowH * (n - 0.5)
  if (cur >= 0) {
    const since = t - cues[cur]
    // 讲到第 cur 条：光带从上一条画到这一条（第一条时只画到第一张卡）
    const at = cur === 0 ? 0 : cur - 1 + easeInOut(clamp01(since / 0.4))
    const yy = n > 1 ? lerp(y0, y1, clamp01(at / (n - 1))) : y0
    const p = new Path2D()
    p.moveTo(lx, y0 - rowH * 0.45)
    for (let i = 0; i <= 24; i += 1) {
      const y = lerp(y0 - rowH * 0.45, yy, i / 24)
      p.lineTo(lx + Math.sin(i * 0.5) * S * 0.006, y)
    }
    glowStroke(ctx, p, Math.max(2, S * 0.008), '#f4ffe6', 0.9)
  }
  items.forEach((label, i) => {
    const k = clamp(easeBack((t - cues[i] + 0.05) / (0.45 * inK), 1.4), 0, 1.08)
    if (k <= 0.001) return
    const y = top + rowH * i + (rowH - ch) / 2
    const on = i === cur
    const done = i < cur
    ctx.save()
    ctx.globalAlpha *= clamp01(k * 2)
    ctx.translate((1 - clamp01(k)) * S * 0.1, 0)
    const sc = on ? 1.04 : 1
    ctx.translate(cx, y + ch / 2)
    ctx.scale(sc, sc)
    ctx.translate(-cx, -(y + ch / 2))
    plate(ctx, rgb, cx - cw / 2, y, cw, ch, S, on ? 'rgba(255,255,255,0.98)' : done ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.8)', on ? 1 : 0)
    leaf(ctx, rgb, cx - cw / 2 + ch * 0.5, y + ch / 2, ch * 0.4, String(i + 1), on || done)
    let fs = ch * 0.62
    setFont(ctx, fs, { family: 'round', weight: 900 })
    const tw = ctx.measureText(label).width
    if (tw > cw - ch * 1.4) fs *= (cw - ch * 1.4) / tw
    setFont(ctx, fs, { family: 'round', weight: 900 })
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = on ? shade(rgb, 0.45) : shade(rgb, 0.3, 0.75)
    ctx.fillText(label, cx - cw / 2 + ch * 1.1, y + ch / 2 + fs * 0.04)
    ctx.restore()
  })
  ctx.restore()
}

// ── 云上大数字 ────────────────────────────────────────────────────────

const paintNumber: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, H, S, land } = frameOf(work)
  const { tin: t, kOut } = lifeOf(v, item, 0.5, 0.3)
  if (kOut <= 0.001) return
  const rgb = rgbOf(wstr(v, 'color', '#38a84a'))
  const face = faceRect(item, box, null)
  const zone = zoneOf(wstr(v, 'pos', 'auto'), W, H, face, land, 0.3)
  const label = wstr(v, 'label', '').trim()
  const roll = clamp(wnum(v, 'rollSec', 1.1), 0.3, 3)
  const parts = numParts(wstr(v, 'value', '30天')) ?? { pre: '', n: 0, dec: 0, post: wstr(v, 'value', '') }
  const from = parseFloat(wstr(v, 'from', '0')) || 0
  const q = easeOut(clamp01((t - 0.2) / roll))
  const text = `${parts.pre}${fmtNum(lerp(from, parts.n, q), parts.dec)}${parts.post}`
  const cx = zone.x + zone.w / 2
  const numH = zone.h * (label ? 0.62 : 0.8)
  const cy = zone.y + numH * 0.55
  const rise = easeBack(clamp01(t / 0.6), 1.3)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kOut
  // 云托在数字下面
  const cw = Math.min(zone.w * 0.95, S * 0.9)
  ctx.save()
  ctx.globalAlpha *= clamp01(t / 0.4)
  cloud(ctx, cx, cy + numH * 0.42 + (1 - clamp01(rise)) * S * 0.1, cw, 17, rgb)
  ctx.restore()
  // 光环转满
  const rr = Math.min(numH * 0.62, cw * 0.36)
  const ring = new Path2D()
  ring.arc(cx, cy, rr, -Math.PI / 2, -Math.PI / 2 + TAU * easeInOut(clamp01((t - 0.1) / (roll + 0.3))))
  glowStroke(ctx, ring, Math.max(2, S * 0.007), '#f4ffe6', 0.85)
  let fs = numH * 0.62
  setFont(ctx, fs, { family: 'round', weight: 900 })
  const tw = ctx.measureText(text).width
  if (tw > rr * 1.75) fs *= (rr * 1.75) / tw
  const land0 = t - 0.2 - roll
  const pop = land0 > 0 && land0 < 0.3 ? 1 + 0.1 * Math.sin((land0 / 0.3) * Math.PI) : 1
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(pop * clamp(rise, 0.2, 1.1), pop * clamp(rise, 0.2, 1.1))
  roundLine(ctx, rgb, text, 0, 0, fs, 1)
  ctx.restore()
  if (land0 > 0 && land0 < 0.8) {
    // 落地时几颗光点往外飞
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * TAU + 0.3
      const d = rr * (1.05 + land0 * 0.6)
      const s = S * 0.01 * (1 - land0 / 0.8)
      const gx = cx + Math.cos(a) * d
      const gy = cy + Math.sin(a) * d
      const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, s * 3)
      g.addColorStop(0, 'rgba(255,255,240,0.95)')
      g.addColorStop(1, 'rgba(255,255,240,0)')
      ctx.fillStyle = g
      ctx.fillRect(gx - s * 3, gy - s * 3, s * 6, s * 6)
    }
  }
  if (label) {
    // 说明写在托着数字的云上：深绿字，白云当底才看得清
    const lk = clamp01((t - roll * 0.6) / 0.5)
    let ls = Math.min(S * 0.048, zone.h * 0.13)
    setFont(ctx, ls, { family: 'round', weight: 900 })
    const lw = ctx.measureText(label).width
    if (lw > cw * 0.7) ls *= (cw * 0.7) / lw
    setFont(ctx, ls, { family: 'round', weight: 900 })
    ctx.save()
    ctx.globalAlpha *= lk
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = shade(rgb, 0.45)
    ctx.fillText(label, cx, cy + numH * 0.36 + (1 - lk) * ls * 0.5)
    ctx.restore()
  }
  ctx.restore()
}

// ── 前后对比 ──────────────────────────────────────────────────────────

const paintCompare: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  // 入场（两张卡落下、光带箭头划过去）走按「入场用时」伸缩的时钟 tin；结论时刻照常按 t
  const { t, tin, dur, kOut } = lifeOf(v, item, 0.55, 0.3)
  if (kOut <= 0.001) return
  const rgb = rgbOf(wstr(v, 'color', '#38a84a'))
  const face = faceRect(item, box, null)
  const zone = zoneOf(wstr(v, 'pos', 'auto'), W, H, face, land, 0.32)
  const [pl, pr] = picts(v, tools.image, 2)
  const win = wstr(v, 'win', 'right')
  const at0 = parseFloat(wstr(v, 'times', '').split(',')[0])
  const verdictAt = Number.isFinite(at0) ? at0 : dur * 0.55
  const vk = win === 'none' ? 0 : clamp(easeBack((t - verdictAt) / 0.35, 1.8), 0, 1.15)
  const gap = zone.w * 0.14
  const cw = Math.min((zone.w - gap) / 2, ((zone.h * 0.82) * 4) / 3)
  const chh = (cw * 3) / 4
  const cy = zone.y + zone.h * 0.46
  const lx = zone.x + zone.w / 2 - gap / 2 - cw
  const rx = zone.x + zone.w / 2 + gap / 2
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kOut
  const one = (isL: boolean): void => {
    const k = clamp(easeBack((tin - (isL ? 0 : 0.12)) / 0.5, 1.4), 0, 1.08)
    if (k <= 0.001) return
    const x = isL ? lx : rx
    const winner = (win === 'left' && isL) || (win === 'right' && !isL)
    const loser = win !== 'none' && !winner
    ctx.save()
    ctx.globalAlpha *= clamp01(k * 2) * (loser ? 1 - 0.35 * clamp01(vk) : 1)
    const drop = (1 - clamp01(k)) * -S * 0.15
    const sc = winner ? 1 + 0.05 * clamp01(vk) : 1
    ctx.translate(x + cw / 2, cy + drop)
    ctx.rotate((isL ? -1 : 1) * 0.03 * (1 - clamp01(vk)))
    ctx.scale(sc, sc)
    card(ctx, rgb, isL ? pl : pr, -cw / 2, -chh / 2, cw, chh, S, wstr(v, isL ? 'left' : 'right', ''))
    if (winner && vk > 0.01) {
      ctx.save()
      ctx.globalAlpha *= clamp01(vk)
      const glow = rrPath(-cw / 2 - S * 0.012, -chh / 2 - S * 0.012, cw + S * 0.024, chh + S * 0.024, Math.min(cw, chh) * 0.09)
      glowStroke(ctx, glow, Math.max(2, S * 0.006), '#f4ffe6', 0.9)
      ctx.restore()
      ctx.save()
      ctx.translate(cw / 2 - S * 0.02, -chh / 2 + S * 0.02)
      ctx.scale(vk, vk)
      leaf(ctx, rgb, 0, 0, S * 0.045, '✓', true)
      ctx.restore()
    }
    ctx.restore()
  }
  one(true)
  one(false)
  // 中间一笔光带箭头，从左卡划到右卡
  const ak = easeInOut(clamp01((tin - 0.45) / 0.6))
  if (ak > 0.001) {
    const ax0 = lx + cw + S * 0.01
    const ax1 = rx - S * 0.01
    const p = new Path2D()
    const N = 20
    for (let i = 0; i <= N * ak; i += 1) {
      const u = i / N
      const x = lerp(ax0, ax1, u)
      const y = cy - Math.sin(u * Math.PI) * S * 0.04
      if (i === 0) p.moveTo(x, y)
      else p.lineTo(x, y)
    }
    if (ak > 0.95) {
      p.moveTo(ax1 - S * 0.022, cy - S * 0.02)
      p.lineTo(ax1, cy)
      p.lineTo(ax1 - S * 0.024, cy + S * 0.014)
    }
    glowStroke(ctx, p, Math.max(2, S * 0.007), '#f4ffe6', 0.95)
  }
  ctx.restore()
}

// ── 云朵金句 ──────────────────────────────────────────────────────────

const paintQuote: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, H, S, land } = frameOf(work)
  const { t, kOut } = lifeOf(v, item, 0.7, 0.35)
  if (kOut <= 0.001) return
  const rgb = rgbOf(wstr(v, 'color', '#38a84a'))
  const face = faceRect(item, box, null)
  const lines = pipes(wstr(v, 'text', '').replace(/\//g, '|'))
  if (!lines.length) return
  const zone = zoneOf(wstr(v, 'pos', 'auto'), W, H, face, land, 0.3)
  const inSec = clamp(wnum(v, 'inSec', 0.7), 0.1, 3)
  const e = easeOut(clamp01(t / inSec))
  const cx = zone.x + zone.w / 2
  const cy = zone.y + zone.h / 2 + (1 - e) * H * 0.25 + Math.sin(t * 1.2) * S * 0.004
  const cw = Math.min(zone.w * 1.05, S * 1.05)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kOut * clamp01(t / (inSec * 0.6))
  // 一大朵云：主云 + 两朵小云垫在后面
  cloud(ctx, cx - cw * 0.28, cy + zone.h * 0.18, cw * 0.55, 23, rgb)
  cloud(ctx, cx + cw * 0.3, cy + zone.h * 0.2, cw * 0.5, 29, rgb)
  const bh = Math.min(zone.h * 0.8, S * 0.3)
  ctx.save()
  ctx.shadowColor = 'rgba(20,60,10,0.22)'
  ctx.shadowBlur = S * 0.03
  ctx.fillStyle = '#ffffff'
  ctx.fill(rrPath(cx - cw * 0.42, cy - bh / 2, cw * 0.84, bh, bh / 2))
  ctx.restore()
  cloud(ctx, cx, cy + bh * 0.42, cw * 0.95, 31, rgb)
  ctx.restore()
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kOut
  roundBlock(ctx, rgb, lines, cx, cy - bh * 0.02, S * 0.095, cw * 0.74, bh * 0.82, clamp01((t - inSec * 0.6) / 0.6))
  const by = wstr(v, 'by', '').trim()
  if (by) {
    setFont(ctx, S * 0.028, { family: 'round', weight: 800 })
    ctx.globalAlpha *= clamp01((t - inSec - 0.3) / 0.4)
    ctx.fillStyle = shade(rgb, 0.3)
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.fillText(by, cx + cw * 0.36, cy + bh * 0.42)
  }
  sparkles(ctx, W, H, S, t, 14, 41, { x: face.x - face.w * 0.3, y: face.y - face.h * 0.3, w: face.w * 1.6, h: face.h * 1.6 })
  ctx.restore()
}

// ── 片尾 ──────────────────────────────────────────────────────────────

const paintEnding: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(1, item.duration ?? 5)
  const snap = tools.snapshot('eb3s7-ending', work)
  if (!snap) return
  const rgb = rgbOf(wstr(v, 'color', '#38a84a'))
  const face = faceRect(item, box, null)
  const inSec = clamp(wnum(v, 'inSec', 0.7), 0.2, 2)
  const e = easeInOut(t / inSec)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  const g = grass(W, H, rgb)
  if (g) ctx.drawImage(g, 0, 0, W, H)
  else {
    ctx.fillStyle = shade(rgb, 0)
    ctx.fillRect(0, 0, W, H)
  }
  rings(ctx, -S * 0.12, H * 0.48, S * 0.38, S, e, t, -1.2, 1.2)
  rings(ctx, W + S * 0.12, H * 0.78, S * 0.32, S, e, t, Math.PI - 1.1, Math.PI + 1.1)
  // 窗口：整屏收成上面一扇规整的圆角窗
  const tw = land ? H * 0.62 : W * 0.72
  const th = land ? H * 0.62 : tw * 1.05
  const tx = land ? W * 0.08 : (W - tw) / 2
  const ty = land ? H * 0.16 : H * 0.1
  const wx = lerp(0, tx, e)
  const wy = lerp(0, ty, e)
  const ww = lerp(W, tw, e)
  const wh = lerp(H, th, e)
  const r = S * 0.04 * e
  const bw = S * 0.008 * e
  ctx.save()
  ctx.shadowColor = 'rgba(20,60,10,0.35)'
  ctx.shadowBlur = S * 0.04 * e
  ctx.shadowOffsetY = S * 0.012 * e
  ctx.fillStyle = '#ffffff'
  ctx.fill(rrPath(wx - bw, wy - bw, ww + bw * 2, wh + bw * 2, r + bw))
  ctx.restore()
  ctx.save()
  ctx.clip(rrPath(wx, wy, ww, wh, r))
  paintSpeaker(ctx, snap, box, face, { x:wx, y:wy, w:ww, h:wh }, .42, 0)
  ctx.restore()
  if (e > 0.5) {
    ctx.strokeStyle = shade(rgb, -0.3, 0.9 * clamp01((e - 0.5) * 2))
    ctx.lineWidth = Math.max(1, S * 0.0025)
    ctx.stroke(rrPath(wx + S * 0.012, wy + S * 0.012, ww - S * 0.024, wh - S * 0.024, Math.max(0, r - S * 0.012)))
  }
  // 光带绕窗口一圈
  const rk = easeInOut(clamp01((t - inSec * 0.7) / 1.2))
  if (rk > 0.001) {
    const p = new Path2D()
    const N = 60
    for (let i = 0; i <= N * rk; i += 1) {
      const a = -Math.PI * 0.8 + (i / N) * TAU * 0.92
      const x = tx + tw / 2 + Math.cos(a) * (tw * 0.6)
      const y = ty + th / 2 + Math.sin(a) * (th * 0.56)
      if (i === 0) p.moveTo(x, y)
      else p.lineTo(x, y)
    }
    glowStroke(ctx, p, Math.max(2, S * 0.008), '#f4ffe6', 0.85)
  }
  cloudBand(ctx, W, H * 0.98, S, rgb, t, e)
  const top = wstr(v, 'top', '').split('|').map((s) => s.trim())
  if (top.some(Boolean)) {
    const ts = S * 0.022
    setFont(ctx, ts, { family: 'sans', weight: 600 })
    ctx.fillStyle = '#ffffff'
    ctx.textBaseline = 'middle'
    ctx.globalAlpha = e
    ctx.textAlign = 'left'
    if (top[0]) ctx.fillText(top[0], S * 0.05, S * 0.04)
    ctx.textAlign = 'right'
    if (top[1]) ctx.fillText(top[1], W - S * 0.05, S * 0.04)
    ctx.globalAlpha = 1
  }
  const after = t - inSec * 0.7
  const lines = pipes(wstr(v, 'title', '我们|下期**见**'))
  const tcx = land ? W * 0.7 : W / 2
  const tcy = land ? H * 0.4 : ty + th + H * 0.1
  if (after > 0 && lines.length) roundBlock(ctx, rgb, lines, tcx, tcy, S * 0.12, land ? W * 0.4 : W * 0.86, land ? H * 0.3 : H * 0.14, clamp01(after / 0.6))
  const cta = pipes(wstr(v, 'cta', '关注|点赞|收藏')).slice(0, 3)
  if (cta.length) {
    const clickAt0 = clamp(wnum(v, 'clickAt', 0), 0, 60)
    const clickAt = clickAt0 > 0.01 ? clickAt0 : Math.min(dur - 0.9, inSec + 1.6)
    const clicked = t >= clickAt
    const bs = S * 0.055
    const by = land ? H * 0.66 : Math.min(H * 0.84, tcy + H * 0.12)
    const labels = cta.map((c, i) => (i === 0 && clicked ? wstr(v, 'done', '已关注') : c))
    setFont(ctx, bs, { family: 'round', weight: 900 })
    const ws = labels.map((c) => ctx.measureText(c).width + bs * 1.4)
    const gap = bs * 0.7
    const total = ws.reduce((a, b) => a + b, 0) + gap * (ws.length - 1)
    let x = tcx - total / 2
    let first: [number, number] = [x, by]
    labels.forEach((c, i) => {
      const k = clamp(easeBack((after - 0.5 - i * 0.12) / 0.35, 1.6), 0, 1.15)
      const bx = x + ws[i] / 2
      if (i === 0) first = [bx, by]
      if (k > 0.001) {
        const press = i === 0 && t >= clickAt && t < clickAt + 0.15 ? 0.9 : 1
        const hgt = bs * 1.8
        ctx.save()
        ctx.translate(bx, by)
        ctx.scale(k * press, k * press)
        const p = rrPath(-ws[i] / 2, -hgt / 2, ws[i], hgt, hgt / 2)
        ctx.shadowColor = 'rgba(20,60,10,0.3)'
        ctx.shadowBlur = bs * 0.5
        ctx.fillStyle = '#ffffff'
        ctx.fill(rrPath(-ws[i] / 2 - bs * 0.12, -hgt / 2 - bs * 0.12, ws[i] + bs * 0.24, hgt + bs * 0.24, hgt / 2 + bs * 0.12))
        ctx.shadowColor = 'transparent'
        const gg = ctx.createLinearGradient(0, -hgt / 2, 0, hgt / 2)
        if (i === 0 && !clicked) {
          gg.addColorStop(0, sunGreen(rgb))
          gg.addColorStop(1, shade(rgb, 0.2))
        } else {
          gg.addColorStop(0, '#ffffff')
          gg.addColorStop(1, shade(rgb, -0.8))
        }
        ctx.fillStyle = gg
        ctx.fill(p)
        setFont(ctx, bs, { family: 'round', weight: 900 })
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = i === 0 && !clicked ? '#ffffff' : shade(rgb, 0.35)
        ctx.fillText(c, 0, bs * 0.05)
        ctx.restore()
      }
      x += ws[i] + gap
    })
    const mStart = clickAt - 0.7
    if (t > mStart && t < clickAt + 0.9) {
      const p = easeInOut(clamp01((t - mStart) / 0.6))
      const leave = easeInOut(clamp01((t - clickAt - 0.3) / 0.5))
      cursor(ctx, lerp(W * 0.92, first[0] + bs * 0.4, p) + leave * W * 0.2, lerp(H * 1.02, first[1] + bs * 0.2, p) + leave * H * 0.05, S * 0.055, t >= clickAt && t < clickAt + 0.15 ? 1 : 0)
    }
    if (clicked && t < clickAt + 0.9) {
      const p = (t - clickAt) / 0.9
      for (let i = 0; i < 10; i += 1) {
        const a = (i / 10) * TAU
        const d = bs * (1.2 + p * 1.6)
        const s = S * 0.012 * (1 - p)
        const gx = first[0] + Math.cos(a) * d
        const gy = first[1] + Math.sin(a) * d * 0.7
        const gr = ctx.createRadialGradient(gx, gy, 0, gx, gy, s * 3)
        gr.addColorStop(0, 'rgba(255,255,230,0.95)')
        gr.addColorStop(1, 'rgba(255,255,230,0)')
        ctx.fillStyle = gr
        ctx.fillRect(gx - s * 3, gy - s * 3, s * 6, s * 6)
      }
    }
  }
  sparkles(ctx, W, H, S, t, 18, 9, { x: tx, y: ty, w: tw, h: th })
  ctx.restore()
}

// ── 工作入口 / 缩略图 ─────────────────────────────────────────────────

export const EB3S7_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3s7-list': paintList,
  'fx-eb3s7-number': paintNumber,
  'fx-eb3s7-compare': paintCompare,
  'fx-eb3s7-quote': paintQuote,
  'fx-eb3s7-ending': paintEnding
}

const THUMB: Record<string, string> = {
  'fx-eb3s7-list': '清单',
  'fx-eb3s7-number': '30天',
  'fx-eb3s7-compare': '对比',
  'fx-eb3s7-quote': '金句',
  'fx-eb3s7-ending': '关注'
}

/** 面板缩略图：草绿底、一朵白云、圆体白字 */
export function paintEb3s7Thumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3S7_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const rgb: RGB = [56, 168, 74]
  const g = ctx.createLinearGradient(0, 0, W * 0.6, H)
  g.addColorStop(0, sunGreen(rgb))
  g.addColorStop(1, shade(rgb, 0.3))
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  cloud(ctx, W * 0.5, H * 0.82, W * 0.9, 7, rgb)
  roundLine(ctx, rgb, THUMB[id] ?? '风格7', W / 2, H * 0.42, S * 0.24, 1)
  return true
}
