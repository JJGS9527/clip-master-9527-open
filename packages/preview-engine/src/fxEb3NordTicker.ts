/**
 * 视频效果「多层版式」：第三十八种剪辑风格「粉色跑马灯」（fx-eb3-nord-ticker），霓虹海报九色系列的荧光粉。
 *
 * 黑底 + 荧光粉（参考图九月那张）：
 * - 整屏是十几条横向条带，粉底黑字 / 黑底粉字交替，每条速度、方向各不相同地横向滚动（跑马灯），
 *   粗条滚标题 / 底部大字 / 名字，细条滚日期 · 场地小字。
 * - 主画面嵌在中间一块宽矩形窗里（屏宽 88%、屏高约 37%），按脸取景，不抠像；窗上下各一条条带压边，左右两侧竖排小号信息字。
 * - 字幕在主画面下方一条加粗的粉色大条带里，不滚动，黑字撑满；换句时像翻牌一样从上往下翻（上半片折下、新的下半片翻出来）。
 *   没有字幕时这条显示标题。
 * - 重点词：所有条带同时急停，然后全部换成重点词重复排（「豆沙色 · 豆沙色 · …」），反色闪一下；停 hold 秒后换回原内容、
 *   再反色闪一下，恢复滚动。
 * - 讲到素材：主画面窗里的内容像跑马灯一样横向滑走、素材滑进来（方向和窗上方那条条带一致）；讲完素材接着往同一方向滑走、主画面滑回。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { strParam as wstr, numParam as wnum, boolParam, type MotionValues } from './motionParams'
import { trySubFx } from './fxEb3Subs'
import { effectFont } from './effectFonts'
import { type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, C, I, R, T, clamp, clamp01, frameOf, sec, timeOf, type Box, type Ctx, type FxItem } from './fxWgKit'
import {
  NORD,
  autoLines,
  drawCover,
  drawFace,
  faceIn,
  faceYOf,
  fillText,
  hash,
  hold3,
  inSecOf,
  infoText,
  isCjk,
  matSpans,
  outCubic,
  subOf,
  tag,
  wordSpans,
  type NordTools,
  type Span,
  type Word
} from './fxEb3Nord'

export const EB3NTICK_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-nord-ticker',
    name: '粉色跑马灯（整片：黑底荧光粉海报，整屏十几条粉黑交替的横向跑马灯；主画面在中间宽矩形窗里，下面一条粉色字幕条换句像翻牌；重点词时全部条带急停换成重点词、反色闪一下；讲到素材窗里内容横向滑走换素材。加在口播片段上）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '标题（跑马灯里滚、没字幕时字幕条显示它）', '九月不打烊'),
      T('foot', '底部大字（跑马灯里滚）', 'SEPTEMBER'),
      T('names', '跑马灯里循环的词（| 分隔）', '本期必看|真实测评|闭眼入|LIVE ON AIR'),
      T('words', '重点词（「秒 文字」用 | 分隔，全部条带急停换成它，停 hold 秒；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      C('color', '主色', NORD.pink),
      R('faceY', '主画面里脸的高度位置（× 框高）', 'transform', 0.2, 0.6, 0.01, 0.42),
      B('subs', '收时间线上的字幕（主画面下方粉色大条带里黑字撑满）', 'look', true),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（按素材起点在主画面窗里横向滑进来）`)),
      sec(R('hold', '一张素材 / 一个重点词停多久', 'anim', 0.8, 12, 0.01, 3)),
      R('speed', '跑马灯速度（倍数）', 'anim', 0.2, 3, 0.05, 1),
      sec(R('inSec', '开场用时', 'anim', 0.2, 2, 0.01, 0.8))
    ]
  }
]

export const EB3NTICK_IDS: ReadonlySet<string> = new Set(EB3NTICK_EFFECT_ASSETS.map((item) => item.id))

/** 一条跑马灯：y / h、粗条还是细条、底色风格（0 = 粉底黑字，1 = 黑底粉字）、速度（px / 秒，正 = 字往左走） */
type Row = { y: number; h: number; big: boolean; style: 0 | 1; speed: number; seed: number }
type Lay = { win: Box; edge: number; sub: Box; top: [number, number]; bot: [number, number]; unit: number }

function layoutOf(W: number, H: number, land: boolean): Lay {
  const edge = land ? H * 0.05 : H * 0.034
  if (!land) {
    const win: Box = { x: W * 0.06, y: H * 0.3, w: W * 0.88, h: H * 0.37 }
    const subY = win.y + win.h + edge / 2 + H * 0.008
    const sub: Box = { x: 0, y: subY, w: W, h: H * 0.115 }
    return { win, edge, sub, top: [0, win.y - edge / 2], bot: [sub.y + sub.h + H * 0.008, H], unit: H }
  }
  const win: Box = { x: W * 0.06, y: H * 0.2, w: W * 0.88, h: H * 0.46 }
  const subY = win.y + win.h + edge / 2 + H * 0.012
  const sub: Box = { x: 0, y: subY, w: W, h: H * 0.13 }
  return { win, edge, sub, top: [0, win.y - edge / 2], bot: [sub.y + sub.h + H * 0.012, H], unit: H * 1.45 }
}

/** 条高的节奏：粗细交替（× unit） */
const PAT = [0.046, 0.024, 0.062, 0.03, 0.052, 0.022, 0.04]

function rowsOf(y0: number, y1: number, unit: number, S: number, seed: number, out: Row[]): void {
  let y = y0
  let i = 0
  while (y < y1 - 1) {
    let h = PAT[(i + seed) % PAT.length] * unit
    if (y1 - y - h < unit * 0.018) h = y1 - y
    const n = out.length
    out.push({ y, h, big: h > unit * 0.035, style: (n % 2) as 0 | 1, speed: (0.45 + hash(n * 3.7 + seed) * 1.3) * S * 0.14 * (n % 2 ? -1 : 1), seed: n * 17 + seed })
    y += h
    i += 1
  }
}

/** 跑马灯冻结：重点词开始后 DEC 秒内减速到停，结束后 ACC 秒内加速回来；返回因此「少走」的秒数 */
const DEC = 0.22
const ACC = 0.35
function lostOf(t: number, w: Word): number {
  const dur = Math.max(DEC, w.b - w.a)
  const x = clamp(t - w.a, 0, DEC)
  const y = clamp(t - (w.a + DEC), 0, dur - DEC)
  const z = clamp(t - (w.a + dur), 0, ACC)
  return (x * x) / (2 * DEC) + y + z - (z * z) / (2 * ACC)
}

/** 一条跑马灯：底色铺满，unit 横向重复排（窄粗字撑满条高，中文横向压窄） */
function drawRow(ctx: Ctx, W: number, r: Row, unit: string, bg: string, fg: string, off: number): void {
  ctx.fillStyle = bg
  ctx.fillRect(0, r.y, W, r.h)
  if (!unit || r.h < 3) return
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, r.y, W, r.h)
  ctx.clip()
  const F = 100
  ctx.font = effectFont(isCjk(unit) ? 'heavy' : 'anton', F)
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  ctx.fillStyle = fg
  const m = ctx.measureText(unit)
  const asc = m.actualBoundingBoxAscent || F * 0.78
  const desc = m.actualBoundingBoxDescent || F * 0.1
  const ky = (r.h * (r.big ? 0.78 : 0.66)) / Math.max(1, asc + desc)
  const kx = ky * (isCjk(unit) ? 0.8 : 1)
  const uw = m.width * kx
  if (uw < 4) {
    ctx.restore()
    return
  }
  const base = r.y + r.h / 2 + ((asc - desc) / 2) * ky
  let x = -(((off % uw) + uw) % uw)
  for (let n = 0; x < W && n < 200; n += 1, x += uw) {
    ctx.save()
    ctx.translate(x, base)
    ctx.scale(kx, ky)
    ctx.fillText(unit, 0, 0)
    ctx.restore()
  }
  ctx.restore()
}

const INFO_A = ['LIVE', 'DJ SET', 'ALL NIGHT', 'OPEN AIR', 'B2B', 'CLOSING', 'WARM UP']
const INFO_B = ['MAIN FLOOR', 'GARDEN', 'ROOFTOP', 'BASEMENT', 'TERRACE', 'HALL 2']
function infoUnit(seed: number): string {
  const out: string[] = []
  for (let i = 0; i < 3; i += 1) {
    const d = 1 + Math.floor(hash(seed + i) * 28)
    out.push(`${String(d).padStart(2, '0')}.09.26 · ${INFO_A[Math.floor(hash(seed + i * 7) * INFO_A.length)]} · ${INFO_B[Math.floor(hash(seed + i * 11) * INFO_B.length)]}`)
  }
  return `${out.join(' / ')} / `
}

/** 字幕条的字：1–2 行黑字撑满 */
function barText(ctx: Ctx, U: Box, text: string, color: string, land: boolean): void {
  if (!text) return
  const lines = autoLines(text, land ? 14 : 10, 2)
  const px = U.w * 0.04
  const py = U.h * 0.1
  const lh = (U.h - py * 2) / lines.length
  lines.forEach((ln, i) => fillText(ctx, ln, { x: U.x + px, y: U.y + py + i * lh + lh * 0.04, w: U.w - px * 2, h: lh * 0.92 }, color, { maxStretch: 1.5, minSqueeze: 0.42 }))
}

/** 上一句字幕（翻牌时旧的那半片用） */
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

function paintTicker(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: NordTools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb3-nord-ticker', work)
  if (!snap || typeof document === 'undefined') return
  const col = wstr(v, 'color', NORD.pink) || NORD.pink
  const ink = NORD.black
  const hold = hold3(v)
  const inSec = inSecOf(v)
  const speed = clamp(wnum(v, 'speed', 1), 0, 5)
  const L = layoutOf(W, H, land)
  const lw = Math.max(1.5, S * 0.003)
  const intro = (d: number, len = inSec): number => outCubic(clamp01((t - d) / len))

  const title = wstr(v, 'title', '九月不打烊').trim()
  const foot = wstr(v, 'foot', 'SEPTEMBER').trim()
  const names = wstr(v, 'names', '').split('|').map((s) => s.trim()).filter(Boolean)
  const pool = [title, foot, ...names].filter(Boolean)
  if (!pool.length) pool.push('NORD')

  // ── 条带 ──
  const rows: Row[] = []
  rowsOf(L.top[0], L.top[1], L.unit, S, 0, rows)
  const winTop: Row = { y: L.win.y - L.edge / 2, h: L.edge, big: true, style: 0, speed: S * 0.16, seed: 901 }
  const winBot: Row = { y: L.win.y + L.win.h - L.edge / 2, h: L.edge, big: true, style: 0, speed: -S * 0.12, seed: 907 }
  rowsOf(L.bot[0], L.bot[1], L.unit, S, 3, rows)

  // 重点词：跑马灯时间冻结 + 换字 + 反色闪
  const words = wordSpans(v, hold)
  let tau = t
  for (const w of words) if (t > w.a) tau -= lostOf(t, w)
  const wNow = words.find((w) => t >= w.a + DEC && t < w.b)
  const flash = words.some((w) => (t >= w.a + DEC && t < w.a + DEC + 0.1) || (t >= w.b && t < w.b + 0.1))
  const unitOf = (r: Row, i: number): string => {
    if (wNow) return `${wNow.text} · `
    if (!r.big) return infoUnit(r.seed)
    const a = pool[i % pool.length]
    const b = pool[(i + 1) % pool.length]
    return a === b ? `${a} · ` : `${a} · ${b} · `
  }
  const colorsOf = (r: Row): [string, string] => {
    const pinkBg = (r.style === 0) !== flash
    return pinkBg ? [col, ink] : [ink, col]
  }
  const paintRow = (r: Row, i: number, delay: number): void => {
    const k = intro(delay, inSec * 0.7)
    if (k <= 0.001) return
    const [bg, fg] = colorsOf(r)
    ctx.save()
    // 开场：每条顺着自己的滚动方向擦出来
    ctx.beginPath()
    if (r.speed > 0) ctx.rect(W * (1 - k), r.y, W * k, r.h)
    else ctx.rect(0, r.y, W * k, r.h)
    ctx.clip()
    drawRow(ctx, W, r, unitOf(r, i), bg, fg, tau * r.speed * speed + hash(r.seed) * 997)
    ctx.restore()
  }

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = ink
  ctx.fillRect(0, 0, W, H)

  rows.forEach((r, i) => paintRow(r, i, i * 0.025))

  // 信息卡放哪：竖屏放主画面窗上面那一大片跑马灯上（不压脸、不压字幕条）；
  // 横屏窗上面太矮，放窗里脸旁边空得多的那一侧
  if (clamp01(wnum(v, '__cardK', 0)) > 0) {
    if (!land) {
      const top = L.top[1] - L.edge * 0.2
      v.__cardSlot = `${W * 0.06},${H * 0.012},${W * 0.88},${Math.max(0, top - H * 0.012)}`
    } else {
      const fr = faceIn(item, box, L.win, faceYOf(v))
      const m = L.win
      const pad = S * 0.02
      const lw0 = fr.x - pad - m.x
      const rw0 = m.x + m.w - (fr.x + fr.w + pad)
      v.__cardSlot = rw0 >= lw0 ? `${fr.x + fr.w + pad},${m.y},${rw0},${m.h}` : `${m.x},${m.y},${lw0},${m.h}`
    }
  }

  // ── 主画面窗 ──
  const mats = matSpans(v, tools, hold)
  const TR = 0.45
  // 字往哪走，画面就往哪滑：-1 = 往左
  const dir = winTop.speed * speed >= 0 ? -1 : 1
  {
    const k = intro(0.1, inSec * 0.8)
    const m = L.win
    const hh = m.h * k
    const r: Box = { x: m.x, y: m.y + (m.h - hh) / 2, w: m.w, h: hh }
    if (hh > 2) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(r.x, r.y, r.w, r.h)
      ctx.clip()
      ctx.fillStyle = ink
      ctx.fillRect(r.x, r.y, r.w, r.h)
      const faceY = faceYOf(v)
      const drawMain = (dx: number): void => drawFace(ctx, snap, item, box, { x: m.x + dx, y: m.y, w: m.w, h: m.h }, faceY)
      const drawMat = (s: Span, dx: number): void => {
        const rr: Box = { x: m.x + dx, y: m.y, w: m.w, h: m.h }
        ctx.fillStyle = ink
        ctx.fillRect(rr.x, rr.y, rr.w, rr.h)
        if (s.pict) drawCover(ctx, s.pict, rr)
        else {
          ctx.fillStyle = col
          ctx.globalAlpha = 0.22
          ctx.fillRect(rr.x, rr.y, rr.w, rr.h)
          ctx.globalAlpha = 1
          // 素材画面还拿不到（片段刚开始那一两帧）时先垫主画面
          drawFace(ctx, snap, item, box, rr, faceY)
        }
      }
      const curI = mats.findIndex((s) => t >= s.a && t < s.b)
      if (curI >= 0) {
        const cur = mats[curI]
        const p = outCubic((t - cur.a) / TR)
        const prev = curI > 0 && mats[curI - 1].b >= cur.a - 0.05 ? mats[curI - 1] : null
        // 旧的（主画面或上一张素材）往 dir 滑走，新的从反方向跟进来
        if (p < 1) {
          if (prev) drawMat(prev, dir * p * m.w)
          else drawMain(dir * p * m.w)
        }
        drawMat(cur, dir * (p - 1) * m.w)
      } else {
        const last = [...mats].reverse().find((s) => t >= s.b && t < s.b + TR)
        if (last) {
          const p = outCubic((t - last.b) / TR)
          drawMat(last, dir * p * m.w)
          drawMain(dir * (p - 1) * m.w)
        } else drawMain(0)
      }
      ctx.restore()
      // 左右两条细粉线
      ctx.fillStyle = col
      ctx.fillRect(r.x - lw * 2, r.y, lw, r.h)
      ctx.fillRect(r.x + r.w + lw, r.y, lw, r.h)
      if (k > 0.9) tag(ctx, m.x + S * 0.015, m.y + m.h - L.edge / 2 - S * 0.045, S * 0.03, curI >= 0 ? `${String(mats[curI].k + 1).padStart(2, '0')} · CLIP` : 'ON AIR', col, ink)
    }
    // 两侧竖排小号信息字
    const ia = intro(0.4, inSec * 0.6)
    if (ia > 0.01 && m.x > S * 0.03) {
      const fh = Math.min(m.x * 0.5, S * 0.026)
      ctx.save()
      ctx.globalAlpha = ia
      ctx.translate(m.x * 0.5 - fh / 2, m.y + m.h * 0.92)
      ctx.rotate(-Math.PI / 2)
      infoText(ctx, { x: 0, y: 0, w: m.h * 0.84, h: fh }, col, 61, 1, `${title} · VOL.38 · NORD SERIES`)
      ctx.restore()
      ctx.save()
      ctx.globalAlpha = ia
      ctx.translate(W - m.x * 0.5 + fh / 2, m.y + m.h * 0.08)
      ctx.rotate(Math.PI / 2)
      infoText(ctx, { x: 0, y: 0, w: m.h * 0.84, h: fh }, col, 67, 1)
      ctx.restore()
    }
  }
  // 窗上下压边的两条
  paintRow(winTop, rows.length, 0.15)
  paintRow(winBot, rows.length + 1, 0.2)
  ctx.fillStyle = col
  ctx.fillRect(0, winBot.y - lw, W * intro(0.2, inSec * 0.7), lw)
  ctx.fillRect(0, winBot.y + winBot.h, W * intro(0.2, inSec * 0.7), lw)

  // ── 字幕条：粉色大条带、黑字撑满、不滚动；换句像翻牌一样从上往下翻 ──
  {
    const U = L.sub
    const k = intro(0.3, inSec * 0.6)
    if (k > 0.001) {
      const sub = subOf(v, item, t)
      const prevRaw = prevSubOf(item, sub.plain)
      const cur = sub.plain || title
      const prev = prevRaw || title
      const [bg, fg] = flash ? [ink, col] : [col, ink]
      const cy = U.y + U.h / 2
      ctx.save()
      ctx.beginPath()
      ctx.rect(U.x, cy - (U.h / 2) * k, U.w, U.h * k)
      ctx.clip()
      ctx.fillStyle = bg
      ctx.fillRect(U.x, U.y, U.w, U.h)
      // 选了字幕动画：粉条照旧，字幕照选的样子画在条里（没字幕时照旧放标题），不翻牌
      const fxDone = trySubFx(ctx, v, { x: U.x + U.w * 0.04, y: U.y, w: U.w * 0.92, h: U.h }, { fg, hl: '#ffffff', family: isCjk(sub.plain) ? 'heavy' : 'anton', size: U.h * 0.3 })
      if (fxDone) {
        if (!(boolParam(v, 'subs', true) && wstr(v, '__sub', '').trim())) barText(ctx, U, title, fg, land)
      } else {
        const FLIP = 0.32
        const p = sub.plain && sub.at < FLIP ? clamp01(sub.at / FLIP) : 1
        // 半片：half = 上 / 下，sy = 竖向缩放（绕中线），shade = 压暗
        const halfOf = (text: string, half: 'top' | 'bot', sy: number, shade: number): void => {
          if (sy <= 0.002) return
          ctx.save()
          ctx.translate(0, cy)
          ctx.scale(1, sy)
          ctx.translate(0, -cy)
          ctx.beginPath()
          if (half === 'top') ctx.rect(U.x, U.y, U.w, U.h / 2)
          else ctx.rect(U.x, cy, U.w, U.h / 2)
          ctx.clip()
          ctx.fillStyle = bg
          ctx.fillRect(U.x, U.y, U.w, U.h)
          barText(ctx, U, text, fg, land)
          if (shade > 0.001) {
            ctx.fillStyle = `rgba(11,11,12,${shade.toFixed(3)})`
            ctx.fillRect(U.x, U.y, U.w, U.h)
          }
          ctx.restore()
        }
        if (p >= 1) barText(ctx, U, cur, fg, land)
        else {
          halfOf(cur, 'top', 1, 0)
          halfOf(prev, 'bot', 1, 0)
          if (p < 0.5) halfOf(prev, 'top', Math.cos(p * Math.PI), p * 0.7)
          else halfOf(cur, 'bot', -Math.cos(p * Math.PI), (1 - p) * 0.7)
        }
        // 翻牌中缝
        ctx.fillStyle = 'rgba(11,11,12,0.55)'
        ctx.fillRect(U.x, cy - lw * 0.5, U.w, lw)
      }
      ctx.restore()
    }
  }
  ctx.restore()
}

export const EB3NTICK_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-nord-ticker': withCards(paintTicker, { paper: '#ff5fa2', edge: '#111111', fg: '#111111', accent: '#111111', onAccent: '#ff5fa2', radius: 0 }, 'words')
}

/** 效果面板缩略图：粉黑交替横条 + 中间一块宽窗 + 下面粉色大条 */
export function paintEb3NordTickerThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3NTICK_IDS.has(id)) return false
  const W = width
  const H = height
  ctx.save()
  ctx.fillStyle = NORD.black
  ctx.fillRect(0, 0, W, H)
  const hs = [0.07, 0.04, 0.09, 0.05, 0.06]
  let y = 0
  for (let i = 0; y < H * 0.28; i += 1) {
    const h = hs[i % hs.length] * H
    if (i % 2 === 0) {
      ctx.fillStyle = NORD.pink
      ctx.fillRect(0, y, W, h)
    }
    y += h
  }
  ctx.strokeStyle = NORD.pink
  ctx.lineWidth = Math.max(1, Math.min(W, H) * 0.02)
  ctx.strokeRect(W * 0.06, H * 0.3, W * 0.88, H * 0.36)
  ctx.fillStyle = NORD.pink
  ctx.fillRect(0, H * 0.7, W, H * 0.13)
  ctx.fillRect(0, H * 0.87, W, H * 0.05)
  ctx.restore()
  return true
}
