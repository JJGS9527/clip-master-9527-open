/**
 * 视频效果「多层版式」：第四十四种剪辑风格「紫色轮盘」（fx-eb3-nord-wheel），霓虹海报九色系列的紫色。
 *
 * 黑底 + 一种荧光紫（参考图十月那张）：
 * - 顶上一条紫色色块，里面窄粗黑字标题撑满；最下面一行撑满的紫色大字 + 小号信息字。
 * - 主画面是左边中间的一块矩形遮罩（细紫框 + 左上角小标签），按脸取景，不抠像；矩形下面一块紫底黑字字幕，字撑满色块。
 * - 右边露出一个大轮盘的左半边（圆心在画面外）：外圈刻度和编号跟着转，左边固定一个紫色指针。
 *   轮盘上一圈 3:4 的卡片，大小一样，素材 / MG / 重点词各占一张（第一张是封面卡）；
 *   每张卡的**左边框线垂直于半径**（贴着轮盘外沿，转到指针处正好竖直）。
 * - 讲到哪个素材 / 重点词，轮盘就转到那张卡（卡片在轮盘上左右交错排，所以有时顺时针、有时逆时针），
 *   停住时有一点回弹；讲完回到封面卡。正对指针的那张亮，其他的压暗。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { strParam as wstr, numParam as wnum, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, C, I, R, T, clamp, clamp01, frameOf, sec, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'
import {
  NORD,
  activeAt,
  autoLines,
  drawCover,
  drawFace,
  faceYOf,
  fillText,
  hold3,
  inSecOf,
  infoText,
  isCjk,
  matSpans,
  outCubic,
  spring,
  subOf,
  tag,
  wordSpans,
  type NordTools
} from './fxEb3Nord'
import { trySubFx } from './fxEb3Subs'

export const EB3NWHEEL_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-nord-wheel',
    name: '紫色轮盘（整片：黑底荧光紫海报；左边中间矩形主画面、下面紫底字幕；右边半个大轮盘，素材 / MG / 重点词都是一样大的 3:4 卡片，讲到哪个转到哪个，顺逆时针都有、停住带回弹。加在口播片段上）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '顶上色块里的标题', '本期好物清单'),
      T('foot', '最下面一行撑满的大字', 'OKTOBER'),
      T('kicker', '主画面左上角小标签', 'LIVE · 10.26'),
      T('cover', '封面卡（轮盘第一张）上的字', '转到哪 讲到哪'),
      T('words', '重点词卡（「秒 文字」用 | 分隔，停 hold 秒；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      C('color', '主色', NORD.purple),
      R('faceY', '主画面里脸的高度位置（× 框高）', 'transform', 0.2, 0.6, 0.01, 0.38),
      B('subs', '收时间线上的字幕（紫底黑字放在主画面下面）', 'look', true),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（轮盘上的一张卡，按素材起点转过来）`)),
      sec(R('hold', '一张素材 / 一个重点词停多久（之后转回封面卡）', 'anim', 0.8, 12, 0.01, 3)),
      sec(R('turn', '转一次用时', 'anim', 0.3, 1.5, 0.01, 0.7)),
      sec(R('inSec', '开场用时', 'anim', 0.2, 2, 0.01, 0.8))
    ]
  }
]

export const EB3NWHEEL_IDS: ReadonlySet<string> = new Set(EB3NWHEEL_EFFECT_ASSETS.map((item) => item.id))

type Card = { kind: 'cover' | 'mat' | 'word'; a: number; b: number; pict: Pict | null; text: string; no: number }

/** 第 i 张内容卡（1 起）放在哪个槽：+1, -1, +2, -2 … 左右交错，转过去的方向就有顺有逆 */
const slotOf = (i: number): number => (i % 2 ? (i + 1) / 2 : -i / 2)

type Lay = { title: Box; main: Box; sub: Box; foot: Box; info: Box; cx: number; cy: number; R: number; cw: number; ch: number; step: number }

function layoutOf(W: number, H: number, land: boolean): Lay {
  if (!land) {
    const main: Box = { x: W * 0.035, y: H * 0.27, w: W * 0.5, h: (W * 0.5) / 0.75 }
    const cw = W * 0.26
    return {
      title: { x: 0, y: H * 0.045, w: W, h: H * 0.085 },
      main,
      sub: { x: main.x, y: main.y + main.h + H * 0.018, w: main.w, h: H * 0.135 },
      foot: { x: W * 0.04, y: H * 0.875, w: W * 0.92, h: H * 0.085 },
      info: { x: W * 0.04, y: H * 0.845, w: W * 0.6, h: H * 0.022 },
      cx: W * 1.25,
      cy: main.y + main.h / 2,
      R: W * 0.66,
      cw,
      ch: cw / 0.75,
      step: (48 * Math.PI) / 180
    }
  }
  const main: Box = { x: W * 0.05, y: H * 0.2, w: W * 0.4, h: H * 0.5 }
  const ch = H * 0.46
  return {
    title: { x: 0, y: H * 0.035, w: W * 0.6, h: H * 0.11 },
    main,
    sub: { x: main.x, y: main.y + main.h + H * 0.025, w: main.w, h: H * 0.16 },
    foot: { x: W * 0.05, y: H * 0.9, w: W * 0.4, h: H * 0.075 },
    info: { x: W * 0.05, y: H * 0.165, w: W * 0.3, h: H * 0.022 },
    cx: W * 1.1,
    cy: H * 0.5,
    R: W * 0.48,
    cw: ch * 0.75,
    ch,
    step: (40 * Math.PI) / 180
  }
}

function paintWheel(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: NordTools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb3-nord-wheel', work)
  if (!snap || typeof document === 'undefined') return
  const col = wstr(v, 'color', NORD.purple) || NORD.purple
  const ink = NORD.black
  const hold = hold3(v)
  const inSec = inSecOf(v)
  const turn = clamp(wnum(v, 'turn', 0.7), 0.2, 3)
  const L = layoutOf(W, H, land)
  const intro = (d: number, len = inSec): number => outCubic(clamp01((t - d) / len))

  // ── 弹信息卡时给它让位 ──
  // 竖屏：左边主画面框以左下角为准缩到 0.6（字幕块不动），上面空出来的一整条横带放卡片（轮盘只是装饰，可以压）；
  // 横屏：右半边轮盘那块本来就空着人脸和字幕，卡片直接放进去，主画面不动。
  {
    const ck = clamp01(wnum(v, '__cardK', 0))
    const e = ck * ck * (3 - 2 * ck)
    const SM = 0.6
    const m = L.main
    if (land) v.__cardSlot = `${W * 0.5},${H * 0.17},${W * 0.47},${H * 0.7}`
    else {
      const y0 = L.title.y + L.title.h + S * 0.02
      const y1 = m.y + m.h * (1 - SM) - S * 0.045
      v.__cardSlot = `${W * 0.035},${y0},${W * 0.93},${Math.max(10, y1 - y0)}`
      if (e > 0) {
        const k = 1 - (1 - SM) * e
        L.main = { x: m.x, y: m.y + m.h * (1 - k), w: m.w * k, h: m.h * k }
      }
    }
  }

  // ── 卡片：封面 + 素材 / 重点词按开始时间排 ──
  const cards: Card[] = [{ kind: 'cover', a: -Infinity, b: -Infinity, pict: null, text: wstr(v, 'cover', '').trim(), no: 0 }]
  const items: Card[] = [
    ...matSpans(v, tools, hold).map((m) => ({ kind: 'mat' as const, a: m.a, b: m.b, pict: m.pict, text: '', no: 0 })),
    ...wordSpans(v, hold).map((w) => ({ kind: 'word' as const, a: w.a, b: w.b, pict: null, text: w.text, no: 0 }))
  ].sort((x, y) => x.a - y.a)
  items.forEach((c, i) => {
    c.no = i + 1
    // 素材和重点词撞时间时：后开始的那个截住前一个
    const nx = items[i + 1]
    if (nx && nx.a < c.b) c.b = nx.a
  })
  cards.push(...items)
  // 槽数：一圈放得下几张就几张，超过的按槽循环（同一槽上显示离现在最近的那张）
  const nSlot = Math.max(3, Math.floor((Math.PI * 2) / L.step))
  const half = Math.floor((nSlot - 1) / 2)
  const slotIdx = (i: number): number => {
    if (i === 0) return 0
    const k = ((i - 1) % (half * 2)) + 1
    return slotOf(k)
  }
  // 当前要正对指针的卡：正在讲的那张，没有就封面
  const act = activeAt(items, t)
  // 转动事件：每张卡开始 → 转过去；结束（且下一张没接上）→ 转回封面
  type Ev = { t: number; slot: number }
  const evs: Ev[] = [{ t: -Infinity, slot: 0 }]
  items.forEach((c, i) => {
    evs.push({ t: c.a, slot: slotIdx(i + 1) })
    const nx = items[i + 1]
    if (!nx || nx.a > c.b + 0.05) evs.push({ t: c.b, slot: 0 })
  })
  // 角度：每次从上一个停的位置弹簧转到新位置（上一个没停稳就从当时的位置接着转）
  let ang = -1.1 // 开场从这里转进来
  let from = ang
  let at0 = 0
  let to = 0
  for (const e of evs) {
    if (e.t > t) break
    const st = Number.isFinite(e.t) ? e.t : 0
    // 上一段在 st 时刻的位置
    from = from + (to - from) * spring((st - at0) / turn)
    at0 = st
    to = e.slot * L.step
  }
  ang = from + (to - from) * spring((t - at0) / turn)

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = ink
  ctx.fillRect(0, 0, W, H)

  // ── 轮盘 ──
  const wheelK = intro(0, inSec * 0.9)
  const lw = Math.max(1.5, S * 0.003)
  ctx.save()
  ctx.globalAlpha = wheelK
  ctx.translate(L.cx + (1 - wheelK) * W * 0.25, L.cy)
  // 外沿一道粗环贴着卡片左框线；里圈一道环，刻度和编号刻在里圈内侧（跟着转）
  const rimR = L.R - L.cw - S * 0.02
  ctx.strokeStyle = col
  ctx.lineWidth = lw * 1.4
  ctx.beginPath()
  ctx.arc(0, 0, L.R + S * 0.01, 0, Math.PI * 2)
  ctx.stroke()
  ctx.lineWidth = lw
  ctx.beginPath()
  ctx.arc(0, 0, rimR, 0, Math.PI * 2)
  ctx.stroke()
  ctx.save()
  ctx.rotate(-ang)
  for (let i = 0; i < 120; i += 1) {
    const a = (i / 120) * Math.PI * 2
    const big = i % 5 === 0
    ctx.beginPath()
    ctx.moveTo(Math.cos(a) * (rimR - S * 0.006), Math.sin(a) * (rimR - S * 0.006))
    ctx.lineTo(Math.cos(a) * (rimR - S * (big ? 0.03 : 0.016)), Math.sin(a) * (rimR - S * (big ? 0.03 : 0.016)))
    ctx.lineWidth = big ? lw * 1.2 : lw * 0.7
    ctx.stroke()
    if (i % 10 === 0) {
      ctx.save()
      ctx.rotate(a)
      ctx.translate(rimR - S * 0.052, 0)
      ctx.rotate(-Math.PI / 2)
      ctx.font = effectFont('anton', S * 0.022)
      ctx.fillStyle = col
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(i / 10 + 1).padStart(2, '0'), 0, 0)
      ctx.restore()
    }
  }
  // 卡与卡之间的辐条
  for (let s = 0; s < nSlot; s += 1) {
    const a = Math.PI + (s + 0.5) * L.step
    ctx.beginPath()
    ctx.moveTo(Math.cos(a) * (L.R - L.cw - S * 0.02), Math.sin(a) * (L.R - L.cw - S * 0.02))
    ctx.lineTo(Math.cos(a) * (L.R + S * 0.008), Math.sin(a) * (L.R + S * 0.008))
    ctx.lineWidth = lw * 0.7
    ctx.stroke()
  }
  ctx.restore()
  // 卡片：每个槽一张（同槽多张时显示离现在最近的那张）
  const bySlot = new Map<number, Card>()
  cards.forEach((c, i) => {
    const s = slotIdx(i)
    const cur = bySlot.get(s)
    if (!cur) {
      bySlot.set(s, c)
      return
    }
    // 已开始的里面取最近开始的；都没开始取最早要开始的
    const started = (x: Card): boolean => x.kind === 'cover' || x.a <= t
    if (started(c) && (!started(cur) || c.a >= cur.a)) bySlot.set(s, c)
    else if (!started(c) && !started(cur) && c.a < cur.a) bySlot.set(s, c)
  })
  const focusSlot = act ? slotIdx(items.indexOf(act) + 1) : 0
  for (const [s, c] of bySlot) {
    const phi = Math.PI + s * L.step - ang
    // 只画转到画面左半边附近的卡
    const cosp = Math.cos(phi)
    if (cosp > 0.35) continue
    ctx.save()
    ctx.rotate(phi - Math.PI)
    const cb: Box = { x: -L.R, y: -L.ch / 2, w: L.cw, h: L.ch }
    // 卡底 + 内容
    ctx.save()
    ctx.beginPath()
    ctx.rect(cb.x, cb.y, cb.w, cb.h)
    ctx.clip()
    ctx.fillStyle = ink
    ctx.fillRect(cb.x, cb.y, cb.w, cb.h)
    if (c.kind === 'mat' && c.pict) drawCover(ctx, c.pict, cb)
    else if (c.kind === 'mat') {
      ctx.fillStyle = col
      ctx.globalAlpha = 0.25
      ctx.fillRect(cb.x, cb.y, cb.w, cb.h)
      ctx.globalAlpha = 1
    } else {
      // 重点词卡 / 封面卡：紫底黑字撑满（封面卡反过来：黑底紫字）
      const cover = c.kind === 'cover'
      if (!cover) {
        ctx.fillStyle = col
        ctx.fillRect(cb.x, cb.y, cb.w, cb.h)
      }
      const text = c.text || (cover ? wstr(v, 'title', '') : '')
      const lines = autoLines(text, cover ? 3 : 2, 4)
      const pad = cb.w * 0.08
      const top = cb.y + cb.h * 0.16
      const lh = (cb.h * 0.72) / Math.max(lines.length, 2)
      const y0 = top + (cb.h * 0.72 - lh * lines.length) / 2
      lines.forEach((ln, i) => fillText(ctx, ln, { x: cb.x + pad, y: y0 + i * lh + lh * 0.06, w: cb.w - pad * 2, h: lh * 0.88 }, cover ? col : ink, { maxStretch: 1.25, minSqueeze: 0.5 }))
      infoText(ctx, { x: cb.x + pad, y: cb.y + cb.h - cb.h * 0.09, w: cb.w - pad * 2, h: cb.h * 0.05 }, cover ? col : ink, c.no * 13 + 3, 1)
    }
    // 不正对指针的压暗
    if (s !== focusSlot || Math.abs(Math.sin(phi)) > 0.05) {
      const d = clamp01(Math.abs(Math.sin(phi)) * 3)
      ctx.fillStyle = `rgba(11,11,12,${(0.25 + 0.4 * d).toFixed(3)})`
      ctx.fillRect(cb.x, cb.y, cb.w, cb.h)
    }
    ctx.restore()
    // 框线：左边框线（贴着轮盘外沿、垂直于半径）加粗
    ctx.strokeStyle = col
    ctx.lineWidth = lw
    ctx.strokeRect(cb.x, cb.y, cb.w, cb.h)
    ctx.fillStyle = col
    ctx.fillRect(cb.x - lw * 1.5, cb.y, lw * 3, cb.h)
    // 左上角编号标签
    const label = c.kind === 'cover' ? 'COVER' : `${String(c.no).padStart(2, '0')} · ${c.kind === 'mat' ? 'CLIP' : 'WORD'}`
    tag(ctx, cb.x + lw * 2, cb.y + lw * 2, S * 0.022, label, col, ink)
    ctx.restore()
  }
  ctx.restore()

  // 指针：轮盘左边固定的紫色三角（尖朝右，指着正对的那张卡的左框线中点）
  {
    const k = intro(0.35, 0.4)
    const px = L.cx - L.R - S * 0.014
    const py = L.cy
    const ps = S * 0.02 * k
    ctx.fillStyle = col
    ctx.beginPath()
    ctx.moveTo(px - ps * 1.5, py - ps)
    ctx.lineTo(px, py)
    ctx.lineTo(px - ps * 1.5, py + ps)
    ctx.closePath()
    ctx.fill()
  }

  // ── 主画面：左边中间的矩形遮罩 ──
  {
    const k = intro(0.1, inSec * 0.7)
    const m = L.main
    const hh = m.h * k
    const r: Box = { x: m.x, y: m.y + (m.h - hh) / 2, w: m.w, h: hh }
    if (hh > 2) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(r.x, r.y, r.w, r.h)
      ctx.clip()
      drawFace(ctx, snap, item, box, m, faceYOf(v))
      ctx.restore()
      ctx.strokeStyle = col
      ctx.lineWidth = lw
      ctx.strokeRect(r.x, r.y, r.w, r.h)
      const kick = wstr(v, 'kicker', '').trim()
      if (kick && k > 0.9) tag(ctx, m.x, m.y - S * 0.03, S * 0.026, kick, col, ink)
    }
  }

  // ── 字幕：主画面下面的紫底黑字色块，换句时从左往右擦出来 ──
  {
    const sub = subOf(v, item, t)
    const U = L.sub
    const k = intro(0.3, 0.4)
    if (k > 0.01) {
      ctx.save()
      ctx.globalAlpha = k
      ctx.strokeStyle = col
      ctx.lineWidth = lw
      ctx.strokeRect(U.x, U.y, U.w, U.h)
      // 选了字幕动画：照它画在字幕框里（每行一块紫底），原来擦出来的色块字幕不画
      const fxDone = trySubFx(ctx, v, { x: U.x + U.h * 0.1, y: U.y, w: U.w - U.h * 0.2, h: U.h }, { fg: ink, hl: '#ffffff', pill: col, family: isCjk(sub.plain) ? 'heavy' : 'anton', size: U.h * (land ? 0.4 : 0.26) })
      if (!fxDone && sub.plain) {
        const wipe = outCubic(clamp01(sub.at / 0.25))
        ctx.beginPath()
        ctx.rect(U.x, U.y, U.w * wipe, U.h)
        ctx.clip()
        ctx.fillStyle = col
        ctx.fillRect(U.x, U.y, U.w, U.h)
        const lines = autoLines(sub.plain, 7, 3)
        const pad = U.h * 0.1
        const lh = (U.h - pad * 2) / Math.max(lines.length, 2)
        const y0 = U.y + pad + (U.h - pad * 2 - lh * lines.length) / 2
        lines.forEach((ln, i) => fillText(ctx, ln, { x: U.x + pad, y: y0 + i * lh + lh * 0.05, w: U.w - pad * 2, h: lh * 0.9 }, ink, { maxStretch: 1.3, minSqueeze: 0.45 }))
      }
      ctx.restore()
    }
  }

  // ── 顶上标题色块 + 底下大字 ──
  {
    const k = intro(0.05, inSec * 0.6)
    const Tt = L.title
    ctx.fillStyle = col
    ctx.fillRect(Tt.x, Tt.y, Tt.w * k, Tt.h)
    if (k > 0.5) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(Tt.x, Tt.y, Tt.w * k, Tt.h)
      ctx.clip()
      fillText(ctx, wstr(v, 'title', '本期好物清单').trim(), { x: Tt.x + S * 0.03, y: Tt.y + Tt.h * 0.1, w: Tt.w - S * 0.06, h: Tt.h * 0.8 }, ink, { maxStretch: 1.4 })
      ctx.restore()
    }
    const f = intro(0.25, inSec * 0.6)
    if (f > 0.01) {
      ctx.save()
      ctx.globalAlpha = f
      // 底部大字后面垫一条黑，压住轮盘（横屏的信息小字在顶上，黑条只垫大字那一行，不然会盖住主画面和字幕）
      ctx.fillStyle = ink
      const by = land ? L.foot.y - S * 0.01 : L.info.y - S * 0.01
      ctx.fillRect(0, by, land ? L.foot.x + L.foot.w + S * 0.02 : W, L.foot.y + L.foot.h - by + S * 0.03)
      infoText(ctx, L.info, col, 41, 1, `${String(items.length).padStart(2, '0')} ITEMS · SPIN TO TALK · NORD SERIES`)
      fillText(ctx, wstr(v, 'foot', 'OKTOBER').trim(), L.foot, col, { maxStretch: 1.6 })
      ctx.restore()
    }
  }
  ctx.restore()
}

export const EB3NWHEEL_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-nord-wheel': withCards(paintWheel, { paper: '#2a1745', fg: '#ffffff', accent: '#b884ff' }, 'words')
}

/** 效果面板缩略图：黑底 + 左边紫框 + 右边半个轮盘 */
export function paintEb3NordWheelThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3NWHEEL_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  ctx.fillStyle = NORD.black
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = NORD.purple
  ctx.lineWidth = Math.max(1, S * 0.02)
  ctx.strokeRect(W * 0.08, H * 0.25, W * 0.36, H * 0.42)
  ctx.fillStyle = NORD.purple
  ctx.fillRect(W * 0.08, H * 0.72, W * 0.36, H * 0.12)
  ctx.beginPath()
  ctx.arc(W * 1.15, H * 0.46, W * 0.6, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillRect(W * 0.58, H * 0.3, W * 0.2, H * 0.32)
  ctx.restore()
  return true
}
