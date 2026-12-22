/**
 * 视频效果「多层版式」：第三十七种剪辑风格「绿色斜切」（fx-eb3-nord-slash），霓虹海报九色系列的荧光绿。
 *
 * 荧光绿底 + 黑字（参考图八月那张）：整张画面被几道约 -12° 的斜切线分成几块。
 * - 主画面在中上大半的一块平行四边形遮罩里（上下边水平、左右边斜），按脸取景，不抠像；
 *   四边一道细黑线，左右斜边往外多伸一截，右斜边外面沿线排一行小号信息字。
 * - 平行四边形外面是绿底，上面斜着排黑色撑满字：顶上标题、最下面一行大字（月份），中间一道细黑斜线 + 信息字。
 * - 字幕在下方一条斜着的黑色色带里，绿色撑满字；换句时新的一条沿色带自己的方向从左边「唰」地切进来，
 *   旧的一条被顶着从右边切出去（两条首尾相接，接缝处一道绿线）。
 * - 讲到素材：右边斜着切进第二块平行四边形装素材，主画面那块被挤窄到左边（两块之间一道斜缝）；
 *   连着的几张素材在右边那块里依次从右边切进；讲完素材那块切出去，主画面恢复。
 * - 重点词：一道整屏宽、反方向（+12°）的黑色斜带从左上切到右下停住，里面绿色撑满大字，停 hold 秒再往右下切走；
 *   斜带的高度按脸的位置算，放在脸下方，不压脸。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { strParam as wstr, numParam as wnum, boolParam, type MotionValues } from './motionParams'
import { type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, C, I, R, T, clamp, clamp01, frameOf, sec, timeOf, type Box, type Ctx, type FxItem } from './fxWgKit'
import { trySubFx } from './fxEb3Subs'
import {
  NORD,
  activeAt,
  autoLines,
  drawCover,
  drawFace,
  faceIn,
  faceYOf,
  fillText,
  hold3,
  inSecOf,
  infoText,
  isCjk,
  lerp,
  matSpans,
  outCubic,
  subOf,
  tag,
  wordSpans,
  type NordTools,
  type Span
} from './fxEb3Nord'

export const EB3NSLASH_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-nord-slash',
    name: '绿色斜切（整片：荧光绿底黑字海报，整屏被 -12° 斜切线分块；主画面在平行四边形里，字幕是下方黑色斜带、换句沿斜线切进；讲到素材右边斜切进第二块、主画面挤到左边；重点词一道反向黑斜带切进停住。加在口播片段上）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '顶上斜排的黑色标题', '八月夏日特辑'),
      T('foot', '最下面一行斜着撑满的大字', 'AUGUST'),
      T('kicker', '主画面左上角小标签', 'LIVE · 08.16'),
      T('words', '重点词（「秒 文字」用 | 分隔，黑色斜带里绿色大字，停 hold 秒；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      C('color', '主色（底色）', NORD.lime),
      R('faceY', '主画面里脸的高度位置（× 框高）', 'transform', 0.2, 0.6, 0.01, 0.4),
      B('subs', '收时间线上的字幕（下方黑色斜带里绿色撑满字）', 'look', true),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（按素材起点从右边斜切进来）`)),
      sec(R('hold', '一张素材 / 一个重点词停多久', 'anim', 0.8, 12, 0.01, 3)),
      R('tilt', '斜切角度（度）', 'look', 6, 20, 0.5, 12),
      sec(R('cut', '斜带切进 / 切出用时', 'anim', 0.15, 1, 0.01, 0.35)),
      sec(R('inSec', '开场用时', 'anim', 0.2, 2, 0.01, 0.8))
    ]
  }
]

export const EB3NSLASH_IDS: ReadonlySet<string> = new Set(EB3NSLASH_EFFECT_ASSETS.map((item) => item.id))

/** 一条斜排的字条：中心 (cx, cy)、条高 h、字宽 tw（沿斜线方向） */
type Strip = { cx: number; cy: number; h: number; tw: number }
type Lay = { x0: number; x1: number; y0: number; y1: number; title: Strip; sub: Strip; info: Strip; foot: Strip; wordH: number; wordTw: number }

function layoutOf(W: number, H: number, land: boolean): Lay {
  if (!land) {
    return {
      x0: W * 0.1,
      x1: W * 0.86,
      y0: H * 0.165,
      y1: H * 0.59,
      title: { cx: W * 0.5, cy: H * 0.08, h: H * 0.06, tw: W * 0.8 },
      sub: { cx: W * 0.5, cy: H * 0.705, h: H * 0.095, tw: W * 0.84 },
      info: { cx: W * 0.5, cy: H * 0.79, h: H * 0.018, tw: W * 0.8 },
      foot: { cx: W * 0.5, cy: H * 0.885, h: H * 0.09, tw: W * 0.94 },
      wordH: H * 0.125,
      wordTw: W * 0.86
    }
  }
  return {
    x0: W * 0.08,
    x1: W * 0.6,
    y0: H * 0.08,
    y1: H * 0.7,
    title: { cx: W * 0.81, cy: H * 0.2, h: H * 0.1, tw: W * 0.33 },
    sub: { cx: W * 0.5, cy: H * 0.83, h: H * 0.12, tw: W * 0.6 },
    info: { cx: W * 0.81, cy: H * 0.34, h: H * 0.03, tw: W * 0.3 },
    foot: { cx: W * 0.81, cy: H * 0.5, h: H * 0.14, tw: W * 0.34 },
    wordH: H * 0.19,
    wordTw: W * 0.6
  }
}

/** 在斜条坐标系里画：原点在条中心，x 沿斜线方向，along 是沿斜线的位移 */
function inStrip(ctx: Ctx, s: Strip, ang: number, along: number, fn: () => void): void {
  ctx.save()
  ctx.translate(s.cx, s.cy)
  ctx.rotate(ang)
  ctx.translate(along, 0)
  fn()
  ctx.restore()
}

/** 平行四边形路径：上下边水平，左右边斜（上边往右偏 d、下边往左偏 d） */
function paraPath(ctx: Ctx, x0: number, x1: number, y0: number, y1: number, d: number): void {
  ctx.beginPath()
  ctx.moveTo(x0 + d, y0)
  ctx.lineTo(x1 + d, y0)
  ctx.lineTo(x1 - d, y1)
  ctx.lineTo(x0 - d, y1)
  ctx.closePath()
}

/** 斜带里的撑满字：1–2 行，绿字 */
function bandText(ctx: Ctx, text: string, h: number, tw: number, color: string, per: number): void {
  const lines = autoLines(text, per, 2)
  const pad = h * 0.12
  const lh = (h - pad * 2) / lines.length
  lines.forEach((ln, i) => fillText(ctx, ln, { x: -tw / 2, y: -h / 2 + pad + i * lh + lh * 0.04, w: tw, h: lh * 0.92 }, color, { maxStretch: 1.5, minSqueeze: 0.45 }))
}

/** 上一句字幕（换句时旧的一条从另一头切出去用） */
const prevMemo = new Map<string, { cur: string; prev: string }>()
function prevSubOf(item: FxItem, text: string): string {
  const k = `${item.clipId ?? '?'}|${item.id}`
  const m = prevMemo.get(k)
  if (!m) {
    if (prevMemo.size > 64) prevMemo.clear()
    prevMemo.set(k, { cur: text, prev: '' })
    return ''
  }
  if (m.cur !== text) {
    m.prev = m.cur
    m.cur = text
  }
  return m.prev
}

/** 连着的素材并成一组（组内不收回第二块，只换图） */
function groupsOf(mats: Span[]): Array<{ a: number; b: number; list: Span[] }> {
  const out: Array<{ a: number; b: number; list: Span[] }> = []
  for (const m of mats) {
    const g = out[out.length - 1]
    if (g && m.a <= g.b + 0.05) {
      g.b = Math.max(g.b, m.b)
      g.list.push(m)
    } else out.push({ a: m.a, b: m.b, list: [m] })
  }
  return out
}

function paintSlash(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: NordTools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb3-nord-slash', work)
  if (!snap || typeof document === 'undefined') return
  const col = wstr(v, 'color', NORD.lime) || NORD.lime
  const ink = NORD.black
  const hold = hold3(v)
  const inSec = inSecOf(v)
  const faceY = faceYOf(v)
  const cut = clamp(wnum(v, 'cut', 0.35), 0.1, 2)
  const tilt = (clamp(wnum(v, 'tilt', 12), 0, 30) * Math.PI) / 180
  const tn = Math.tan(tilt)
  const ang = -tilt
  const L = layoutOf(W, H, land)
  const lw = Math.max(1.5, S * 0.004)
  const far = Math.max(W, H) * 1.8
  const intro = (d: number, len = inSec): number => outCubic(clamp01((t - d) / len))

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = col
  ctx.fillRect(0, 0, W, H)

  // ── 绿底上的黑字条：标题（左边切进）、信息线、底部大字（右边切进） ──
  {
    const k = intro(0.05, inSec * 0.7)
    inStrip(ctx, L.title, ang, -(1 - k) * far, () => {
      fillText(ctx, wstr(v, 'title', '八月夏日特辑').trim(), { x: -L.title.tw / 2, y: -L.title.h / 2, w: L.title.tw, h: L.title.h }, ink, { maxStretch: 1.6 })
    })
    const ki = intro(0.2, inSec * 0.7)
    inStrip(ctx, L.info, ang, (1 - ki) * far, () => {
      ctx.fillStyle = ink
      ctx.fillRect(-far / 2, -lw / 2 - L.info.h * 0.15, far, lw)
      infoText(ctx, { x: -L.info.tw / 2, y: -L.info.h * 1.1, w: L.info.tw, h: L.info.h * 0.9 }, ink, 81, 1)
      infoText(ctx, { x: -L.info.tw / 2, y: L.info.h * 0.2, w: L.info.tw * 0.7, h: L.info.h * 0.8 }, ink, 37, 1, 'NORD SERIES · VOL.37 · CUT ALONG THE LINE')
    })
    const kf = intro(0.25, inSec * 0.7)
    inStrip(ctx, L.foot, ang, (1 - kf) * far, () => {
      fillText(ctx, wstr(v, 'foot', 'AUGUST').trim(), { x: -L.foot.tw / 2, y: -L.foot.h / 2, w: L.foot.tw, h: L.foot.h }, ink, { maxStretch: 1.8 })
    })
  }

  // ── 主画面 + 素材：两块平行四边形 ──
  const mats = matSpans(v, tools, hold)
  const groups = groupsOf(mats)
  const TR = cut * 1.3
  let split = 0
  let grp: (typeof groups)[number] | undefined
  for (const g of groups) {
    if (t < g.a || t >= g.b + TR) continue
    const kin = outCubic((t - g.a) / TR)
    const kout = t >= g.b ? 1 - outCubic((t - g.b) / TR) : 1
    const k = Math.min(kin, kout)
    if (k > split) {
      split = k
      grp = g
    }
  }
  // 弹信息卡时和出素材一样：右边切进第二块、主画面挤到左边，卡片放进右边那块（不压脸、不压字幕）
  const cardK = clamp01(wnum(v, '__cardK', 0))
  if (cardK > 0) split = Math.max(split, outCubic(cardK))
  const { x0, x1, y0, y1 } = L
  const d = (tn * (y1 - y0)) / 2
  const gap = W * 0.028
  const mid = x0 + (x1 - x0) * 0.5
  const ko = intro(0.1, inSec * 0.8)
  const mainX1 = lerp(x0, lerp(x1, mid - gap / 2, split), ko)
  if (mainX1 - x0 > 2) {
    const r: Box = { x: x0 - d, y: y0, w: mainX1 - x0 + d * 2, h: y1 - y0 }
    ctx.save()
    paraPath(ctx, x0, mainX1, y0, y1, d)
    ctx.clip()
    ctx.fillStyle = ink
    ctx.fillRect(r.x, r.y, r.w, r.h)
    drawFace(ctx, snap, item, box, r, faceY)
    ctx.restore()
    ctx.strokeStyle = ink
    ctx.lineWidth = lw
    paraPath(ctx, x0, mainX1, y0, y1, d)
    ctx.stroke()
    // 左右斜边往外多伸一截
    const e = H * 0.025
    ctx.beginPath()
    ctx.moveTo(x0 + d + tn * e, y0 - e)
    ctx.lineTo(x0 - d - tn * e, y1 + e)
    ctx.moveTo(mainX1 + d + tn * e, y0 - e)
    ctx.lineTo(mainX1 - d - tn * e, y1 + e)
    ctx.stroke()
    const kick = wstr(v, 'kicker', '').trim()
    if (kick && ko > 0.9) tag(ctx, x0 + d + S * 0.018, y0 + S * 0.018, S * 0.03, kick, ink, col)
    // 右斜边外面沿线排小号信息字（第二块切进来时淡掉）
    const ia = clamp01(1 - split * 2) * ko
    if (ia > 0.01) {
      ctx.save()
      ctx.globalAlpha = ia
      ctx.translate(mainX1 - d, y1)
      ctx.rotate(Math.atan2(-(y1 - y0), d * 2))
      const len = Math.hypot(y1 - y0, d * 2)
      infoText(ctx, { x: len * 0.04, y: S * 0.012, w: len * 0.8, h: S * 0.024 }, ink, 53, 1, `${wstr(v, 'kicker', '').trim() || 'LIVE'} · SLASH CUT · ${mats.length} CLIPS`)
      ctx.restore()
    }
  }
  const mw = x1 - (mid + gap / 2)
  // 卡片位置按右边那块停住的位置算（不跟着切进的动画跑）；左右各多占半个斜边，正好盖住这块平行四边形
  if (cardK > 0) v.__cardSlot = `${mid + gap / 2 - d * 0.5},${y0},${mw + d},${y1 - y0}`
  if (!grp && split > 0.001) {
    // 只有卡片、没有素材：右边那块是空的黑块，卡片盖在上面
    const mx0 = lerp(W + d * 2 + S * 0.02, mid + gap / 2, split)
    ctx.fillStyle = ink
    paraPath(ctx, mx0, mx0 + mw, y0, y1, d)
    ctx.fill()
    ctx.strokeStyle = ink
    ctx.lineWidth = lw
    ctx.stroke()
  }
  if (grp && split > 0.001) {
    const mx0 = lerp(W + d * 2 + S * 0.02, mid + gap / 2, split)
    const mx1 = mx0 + mw
    const r: Box = { x: mx0 - d, y: y0, w: mw + d * 2, h: y1 - y0 }
    // 当前这张：正在讲的，没在讲（收回途中）就是组里最后开始的那张
    const cur = activeAt(grp.list, t) ?? [...grp.list].reverse().find((m) => m.a <= t) ?? grp.list[0]
    const ci = grp.list.indexOf(cur)
    const drawMat = (m: Span, dx: number): void => {
      const rr: Box = { x: r.x + dx, y: r.y, w: r.w, h: r.h }
      ctx.fillStyle = ink
      ctx.fillRect(rr.x, rr.y, rr.w, rr.h)
      if (m.pict) drawCover(ctx, m.pict, rr)
      // 素材画面还拿不到（片段刚开始那一两帧）时先垫主画面
      else drawFace(ctx, snap, item, box, rr, faceY)
    }
    ctx.save()
    paraPath(ctx, mx0, mx1, y0, y1, d)
    ctx.clip()
    if (ci > 0 && t - cur.a < TR) {
      // 组里换下一张：新的从右边斜切进来盖住旧的
      drawMat(grp.list[ci - 1], 0)
      drawMat(cur, (1 - outCubic((t - cur.a) / TR)) * r.w)
    } else drawMat(cur, 0)
    ctx.restore()
    ctx.strokeStyle = ink
    ctx.lineWidth = lw
    paraPath(ctx, mx0, mx1, y0, y1, d)
    ctx.stroke()
    tag(ctx, mx0 + d + S * 0.018, y0 + S * 0.018, S * 0.026, `${String(cur.k + 1).padStart(2, '0')} · CLIP`, ink, col)
  }

  // ── 字幕：下方黑色斜带，换句沿斜线从左边切进，旧的被顶着从右边切出去 ──
  {
    const sub = subOf(v, item, t)
    const prev = prevSubOf(item, sub.plain)
    const ks = intro(0.3, inSec * 0.6)
    const s = L.sub
    const band = far
    const drawBand = (text: string, along: number): void => {
      inStrip(ctx, s, ang, along, () => {
        ctx.fillStyle = ink
        ctx.fillRect(-band / 2, -s.h / 2, band, s.h)
        if (text) bandText(ctx, text, s.h, s.tw, col, land ? 12 : 9)
        else infoText(ctx, { x: -s.tw / 2, y: -s.h * 0.12, w: s.tw * 0.6, h: s.h * 0.24 }, col, 19, 1, 'NOW SPEAKING · STAY TUNED')
      })
    }
    if ((wstr(v, 'subFx', 'native') || 'native') !== 'native') {
      // 选了字幕动画：黑斜带照旧（开场照旧切进来），字幕照选的样子画在斜带里，换句不再切带子
      inStrip(ctx, s, ang, ks < 1 ? -(1 - ks) * band : 0, () => {
        ctx.fillStyle = ink
        ctx.fillRect(-band / 2, -s.h / 2, band, s.h)
        trySubFx(ctx, v, { x: -s.tw / 2, y: -s.h / 2, w: s.tw, h: s.h }, { fg: col, hl: '#ffffff', family: isCjk(sub.plain) ? 'heavy' : 'anton', size: s.h * 0.32 })
        if (!(boolParam(v, 'subs', true) && wstr(v, '__sub', '').trim())) infoText(ctx, { x: -s.tw / 2, y: -s.h * 0.12, w: s.tw * 0.6, h: s.h * 0.24 }, col, 19, 1, 'NOW SPEAKING · STAY TUNED')
      })
    } else if (ks < 1) drawBand(sub.plain, -(1 - ks) * band)
    else {
      const p = outCubic(clamp01(sub.at / cut))
      if (p < 1 && sub.at < cut) {
        drawBand(prev, p * band)
        drawBand(sub.plain, -(1 - p) * band)
        // 接缝：一道绿线
        inStrip(ctx, s, ang, p * band - band / 2, () => {
          ctx.fillStyle = col
          ctx.fillRect(-lw, -s.h / 2, lw * 2, s.h)
        })
      } else drawBand(sub.plain, 0)
    }
  }

  // ── 重点词：反方向（+tilt）整屏黑斜带，左上切进、停住、右下切走；放在脸下方 ──
  {
    const words = wordSpans(v, hold)
    const w = words.find((x) => t >= x.a && t < x.b + cut)
    if (w) {
      const kin = outCubic((t - w.a) / cut)
      const kout = t >= w.b ? outCubic((t - w.b) / cut) : 0
      const along = -(1 - kin) * far + kout * far
      const h = L.wordH
      // 脸大概在主画面（挤窄后）的中间、faceY 处；斜带在脸的那一列上沿要低过脸下沿
      const fr = faceIn(item, box, { x: x0 - d, y: y0, w: mainX1 - x0 + d * 2, h: y1 - y0 }, faceY)
      const fx = fr.x + fr.w / 2
      // 斜带往左上翘：脸左边那一侧带子上沿更高，再让出半张脸宽 × 斜率
      const faceBot = fr.y + fr.h * 1.06 + fr.w * 0.5 * tn
      const cx = W / 2
      // 先放脸上方（盖住标题和头顶，不挡字幕）：脸右上角那一点在带子下沿上面
      const above = fr.y - S * 0.015 - h / 2 - (fr.x + fr.w - cx) * tn
      let cy = above >= h * 0.45 ? above : faceBot + h / 2 - (fx - cx) * tn
      cy = clamp(cy, h * 0.45, H - h / 2 - H * 0.02)
      const s: Strip = { cx, cy, h, tw: L.wordTw }
      inStrip(ctx, s, tilt, along, () => {
        ctx.fillStyle = ink
        ctx.fillRect(-far / 2, -h / 2, far, h)
        ctx.fillStyle = col
        ctx.fillRect(-far / 2, -h / 2 + h * 0.06, far, lw)
        ctx.fillRect(-far / 2, h / 2 - h * 0.06 - lw, far, lw)
        bandText(ctx, w.text, h * 0.86, s.tw, col, 6)
        tag(ctx, -s.tw / 2, -h / 2 - S * 0.032, S * 0.03, `KEY WORD · ${String(words.indexOf(w) + 1).padStart(2, '0')}`, ink, col)
      })
    }
  }
  ctx.restore()
}

export const EB3NSLASH_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-nord-slash': withCards(paintSlash, { paper: '#111111', fg: '#ffffff', accent: '#3ddc84', radius: 0, tilt: -0.05 }, 'words')
}

/** 效果面板缩略图：绿底 + 黑框平行四边形 + 下方一道黑斜带 */
export function paintEb3NordSlashThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3NSLASH_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const tn = Math.tan((12 * Math.PI) / 180)
  ctx.save()
  ctx.fillStyle = NORD.lime
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = NORD.black
  const y0 = H * 0.14
  const y1 = H * 0.6
  const d = (tn * (y1 - y0)) / 2
  paraPath(ctx, W * 0.16, W * 0.82, y0, y1, d)
  ctx.fill()
  ctx.save()
  ctx.translate(W / 2, H * 0.76)
  ctx.rotate((-12 * Math.PI) / 180)
  ctx.fillRect(-W, -H * 0.07, W * 2, H * 0.14)
  ctx.fillStyle = NORD.lime
  ctx.fillRect(-W * 0.3, -H * 0.025, W * 0.6, H * 0.05)
  ctx.restore()
  ctx.fillStyle = NORD.black
  ctx.fillRect(W * 0.1, H * 0.04, W * 0.5, Math.max(1, S * 0.05))
  ctx.restore()
  return true
}
