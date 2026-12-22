/**
 * 视频效果「多层版式」：第二十二种剪辑风格「日历」（fx-eb3-calendar）。
 *
 * 照一张月历卡片提炼（白卡片 + 细黑圆角边，上面一块圆角大图，下面「JULY  &  WEEK 27 - 31」一行，
 * 再下面是 m t w t f s s 的星期行、左边一列灰色周数、粗黑的天号，空格子是灰点）：
 * - 整个画面就是这张日历卡片；上面那块大图是「显示区」，放当前讲的内容（主画面 / 素材 / MG / 关键词卡 / 标题卡）；
 * - 显示区正下方加一行字幕行（收时间线上的字幕）；
 * - 日历的天号格子里，有几格换成了缩略图小块：主画面、素材、动效 MG、关键词、标题各占一天；
 * - 一只鼠标光标在日历上移动、点击某一天，显示区就切到那一格的内容（缩略图从格子里放大到显示区）；
 * - 卡片最底下一行：左边标题，右边页码（当前这一天 / 本月天数，切换时翻一下）。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { cardZone, withCards } from './fxEb3Cards'
import { trySubFx } from './fxEb3Subs'
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { rrPath } from './fxZen'
import { easeBack, easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, C, I, R, T, clamp, clamp01, faceRect, frameOf, hash, markup, pictOf, sec, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

const SLOTS = 6
const slotKey = (k: number): string => (k ? `img${k + 1}` : 'img')

export const EB3S_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-calendar',
    name: '日历（整片：日历卡片，上面显示区放当前内容，下面天号格子里是主画面 / 素材 / MG / 关键词 / 标题的缩略图，光标点哪天切到哪天；显示区下面一行字幕，底部左标题右页码。加在口播片段上）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T(
        'clicks',
        '点击表（「秒 内容[=日]」用 | 分隔；内容：main = 主画面 / @ = 下一张素材 / @2 = 第 2 张素材 / #文字 = 标题卡 / 其他文字 = 关键词卡；=12 放在 12 号那格。空 = 按素材起点自动点，停 hold 秒点回主画面）',
        ''
      ),
      T('title', '底部左边的标题', 'DAILY NOTES'),
      T('month', '月份（显示区下面左边）', 'JULY'),
      R('week', '第一行的周数（右边显示 WEEK 起 - 止）', 'look', 1, 53, 1, 27),
      R('first', '1 号是星期几（0 = 一 … 6 = 日）', 'look', 0, 6, 1, 2),
      R('days', '本月天数', 'look', 28, 31, 1, 31),
      T('weekdays', '星期行（| 分隔 7 个）', 'm|t|w|t|f|s|s'),
      R('mainDay', '主画面在哪一天（0 = 自动）', 'look', 0, 31, 1, 0),
      C('accent', '关键词卡 / 字幕重点词的颜色', '#2f6bff'),
      C('bg', '卡片外面的底色', '#e9e8e4'),
      C('card', '卡片颜色', '#ffffff'),
      C('ink', '墨色（天号、边框、字）', '#111111'),
      R('picH', '显示区高度（竖屏，占卡片内宽）', 'look', 0.45, 1.1, 0.01, 0.74),
      B('subs', '字幕放进显示区下面的字幕行（收时间线上的字幕）', 'look', true),
      R('subSize', '字幕字号（占短边）', 'look', 0.025, 0.07, 0.001, 0.044),
      ...Array.from({ length: SLOTS }, (_, i) => I(slotKey(i), `素材 ${i + 1}（进日历缩略图，@${i + 1} 点开）`)),
      sec(R('moveSec', '光标挪过去用时', 'anim', 0.15, 1.5, 0.01, 0.5)),
      sec(R('zoomSec', '缩略图放大到显示区用时', 'anim', 0.15, 1.5, 0.01, 0.5)),
      sec(R('hold', '自动点击时一张素材停多久再点回主画面', 'anim', 0.8, 10, 0.01, 2.4)),
      sec(R('inSec', '开场：卡片入场 + 缩略图弹进格子', 'anim', 0, 2, 0.01, 0.7))
    ]
  }
]

export const EB3S_IDS: ReadonlySet<string> = new Set(EB3S_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }
type Pt = { x: number; y: number }

// ── 内容 + 点击表 ────────────────────────────────────────────────────

type Content = { kind: 'main' } | { kind: 'mat'; k: number } | { kind: 'word'; text: string } | { kind: 'title'; text: string }
type Entry = { c: Content; key: string; day: number }
type Click = { t: number; idx: number }

const keyOf = (c: Content): string => (c.kind === 'main' ? 'main' : c.kind === 'mat' ? `m${c.k}` : `${c.kind}:${c.text}`)

/**
 * 点击表 → 内容表（每样内容占一天）+ 按时间排好的点击。
 * 内容表：主画面第一个，然后是填了的素材位（没点到也放进日历当缩略图），再按点击先后放关键词卡 / 标题卡。
 */
function planOf(v: MotionValues, dur: number, slotsOn: boolean[]): { entries: Entry[]; clicks: Click[] } {
  const entries: Entry[] = []
  const wanted = new Map<string, number>()
  const add = (c: Content): number => {
    const key = keyOf(c)
    const at = entries.findIndex((e) => e.key === key)
    if (at >= 0) return at
    entries.push({ c, key, day: 0 })
    return entries.length - 1
  }
  add({ kind: 'main' })
  slotsOn.forEach((on, k) => on && add({ kind: 'mat', k }))
  const matAt = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  // 「@」不带序号：按素材起点的先后轮（没有起点按素材位顺序）
  const order = Array.from({ length: SLOTS }, (_, k) => k)
    .filter((k) => slotsOn[k])
    .sort((a, b) => (Number.isFinite(matAt[a]) ? matAt[a] : 1e9 + a) - (Number.isFinite(matAt[b]) ? matAt[b] : 1e9 + b))
  let nextMat = 0
  const clicks: Click[] = []
  const raw = wstr(v, 'clicks', '').trim()
  if (raw) {
    for (const part of raw.split('|')) {
      const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+(.+?)(?:\s*[=＝]\s*(\d{1,2}))?$/)
      if (!m) continue
      const t = parseFloat(m[1])
      const body = m[2].trim()
      let c: Content
      if (/^(main|主画面|主)$/i.test(body)) c = { kind: 'main' }
      else if (/^@\d*$/.test(body)) {
        const n = body.length > 1 ? clamp(parseInt(body.slice(1), 10) - 1, 0, SLOTS - 1) : (order[nextMat++ % Math.max(1, order.length)] ?? 0)
        c = { kind: 'mat', k: n }
      } else if (body.startsWith('#') || body.startsWith('＃')) c = { kind: 'title', text: body.slice(1).trim() || 'TITLE' }
      else c = { kind: 'word', text: body }
      const idx = add(c)
      if (m[3]) wanted.set(entries[idx].key, parseInt(m[3], 10))
      clicks.push({ t, idx })
    }
  } else {
    // 自动：素材起点点开那张素材，停 hold 秒（下一张更早就直接点下一张）点回主画面
    const hold = clamp(wnum(v, 'hold', 2.4), 0.5, 20)
    const mats = order.filter((k) => Number.isFinite(matAt[k])).map((k) => ({ k, t: matAt[k] }))
    mats.forEach((m, i) => {
      clicks.push({ t: Math.max(0.05, m.t), idx: add({ kind: 'mat', k: m.k }) })
      const back = m.t + hold
      const next = mats[i + 1]
      if ((!next || next.t > back + 0.4) && back < dur - 0.3) clicks.push({ t: back, idx: 0 })
    })
  }
  clicks.sort((a, b) => a.t - b.t)
  const mainDay = Math.round(wnum(v, 'mainDay', 0))
  if (mainDay > 0) wanted.set('main', mainDay)
  return { entries: placeDays(entries, wanted, clamp(Math.round(wnum(v, 'days', 31)), 28, 31), wnum(v, 'first', 2)), clicks }
}

/** 每样内容分到哪一天：写了 =日 的照写；其他的在整月里大致均匀地撒开（带一点错落，避开别人占了的天） */
function placeDays(entries: Entry[], wanted: Map<string, number>, days: number, first: number): Entry[] {
  const used = new Set<number>()
  for (const e of entries) {
    const d = wanted.get(e.key)
    if (d && d >= 1 && d <= days && !used.has(d)) {
      e.day = d
      used.add(d)
    }
  }
  const rest = entries.filter((e) => !e.day)
  const n = rest.length
  rest.forEach((e, i) => {
    const step = days / Math.max(1, n)
    const d0 = clamp(Math.round(1 + step * (i + 0.5) + (hash(i * 3.17 + first) - 0.5) * step * 0.6), 1, days)
    // 被占了就往两边找最近的空天
    let d = d0
    for (let k = 1; used.has(d) && k <= days; k += 1) {
      if (d0 + k <= days && !used.has(d0 + k)) d = d0 + k
      else if (d0 - k >= 1 && !used.has(d0 - k)) d = d0 - k
    }
    e.day = d
    used.add(d)
  })
  return entries
}

// ── 视频素材的缩略图：放过的那一帧存一份（视频片段没在播的时候也有画面） ─────────

const thumbCache = new Map<string, { cv: HTMLCanvasElement; t: number }>()
function remember(path: string, p: Pict, t: number): void {
  if (typeof document === 'undefined' || !path) return
  const hit = thumbCache.get(path)
  if (hit && Math.abs(hit.t - t) < 0.25) return
  if (!hit && thumbCache.size > 24) thumbCache.clear()
  const s = Math.min(1, 360 / Math.max(p.iw, p.ih))
  const cv = hit?.cv ?? document.createElement('canvas')
  cv.width = Math.max(2, Math.round(p.iw * s))
  cv.height = Math.max(2, Math.round(p.ih * s))
  const g = cv.getContext('2d')
  if (!g) return
  g.drawImage(p.img, 0, 0, cv.width, cv.height)
  thumbCache.set(path, { cv, t })
}

// ── 画法小件 ──────────────────────────────────────────────────────────

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k
const lerpBox = (a: Box, b: Box, k: number): Box => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k) })
const hasCjk = (s: string): boolean => /[\u3400-\u9fff\uff00-\uffef]/.test(s)
const fontFor = (s: string, px: number): string => effectFont(hasCjk(s) ? 'heavy' : 'poppins', px)
const thin = (px: number): string => `400 ${Math.max(1, Math.round(px))}px "Helvetica Neue", "Segoe UI", Arial, "Microsoft YaHei", sans-serif`

function coverPict(ctx: Ctx, p: { img: CanvasImageSource; iw: number; ih: number }, r: Box): void {
  const s = Math.max(r.w / p.iw, r.h / p.ih)
  ctx.drawImage(p.img, r.x + (r.w - p.iw * s) / 2, r.y + (r.h - p.ih * s) / 2, p.iw * s, p.ih * s)
}

/** 一段字放进 r（太长拆两行，按宽高取最大字号） */
function fitText(ctx: Ctx, text: string, r: Box, maxFrac: number, color: string): void {
  const chars = Array.from(text)
  const lines = chars.length > (hasCjk(text) ? 6 : 12) ? [chars.slice(0, Math.ceil(chars.length / 2)).join(''), chars.slice(Math.ceil(chars.length / 2)).join('')] : [text]
  let fs = (r.h * maxFrac) / lines.length
  ctx.font = fontFor(text, fs)
  const widest = Math.max(...lines.map((l) => ctx.measureText(l).width))
  if (widest > r.w * 0.86) fs *= (r.w * 0.86) / widest
  ctx.font = fontFor(text, fs)
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const lh = fs * 1.12
  lines.forEach((l, i) => ctx.fillText(l, r.x + r.w / 2, r.y + r.h / 2 + (i - (lines.length - 1) / 2) * lh))
}

/** 正常朝向的鼠标箭头：白芯黑边，尖在 tip；press 0..1 按下去缩一点 */
function cursorIcon(ctx: Ctx, tip: Pt, size: number, press: number, ink: string): void {
  const s = (size * (1 - press * 0.14)) / 20
  const pts: Array<[number, number]> = [
    [0, 0],
    [0, 17],
    [4.4, 12.9],
    [7.3, 19.6],
    [10.2, 18.4],
    [7.4, 11.8],
    [13, 11.8]
  ]
  ctx.save()
  ctx.translate(tip.x, tip.y)
  ctx.beginPath()
  pts.forEach(([u, w], i) => (i ? ctx.lineTo(u * s, w * s) : ctx.moveTo(u * s, w * s)))
  ctx.closePath()
  ctx.shadowColor = 'rgba(0,0,0,0.3)'
  ctx.shadowBlur = size * 0.18
  ctx.shadowOffsetY = size * 0.06
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.lineJoin = 'round'
  ctx.lineWidth = Math.max(1.5, s * 1.5)
  ctx.strokeStyle = ink
  ctx.stroke()
  ctx.restore()
}

// ── fx-eb3-calendar ──────────────────────────────────────────────────

type Layout = { card: Box; pic: Box; subRow: Box; head: Box; wd: Box; grid: Box; foot: Box; colW: number; rowH: number; weekW: number }

function layoutOf(W: number, H: number, S: number, land: boolean, picH: number, subSize: number): Layout {
  const M = S * 0.035
  const card: Box = { x: M, y: M, w: W - M * 2, h: H - M * 2 }
  const P = Math.min(card.w, card.h) * 0.06
  const footH = S * 0.08
  const subH = subSize * S * 1.9
  const headH = S * 0.07
  const wdH = S * 0.055
  const foot: Box = { x: card.x + P, y: card.y + card.h - P * 0.55 - footH, w: card.w - P * 2, h: footH }
  if (land) {
    // 横屏：左边显示区 + 字幕行，右边日历；底部一行通栏
    const iw = card.w - P * 2
    const leftW = iw * 0.52
    const gap = P * 0.8
    const top = card.y + P
    const bottom = foot.y - P * 0.25
    const pic: Box = { x: card.x + P, y: top, w: leftW, h: bottom - top - subH }
    const subRow: Box = { x: pic.x, y: pic.y + pic.h, w: leftW, h: subH }
    const rx = pic.x + leftW + gap
    const rw = iw - leftW - gap
    const head: Box = { x: rx, y: top, w: rw, h: headH }
    const wd: Box = { x: rx, y: top + headH, w: rw, h: wdH }
    const grid: Box = { x: rx, y: wd.y + wdH, w: rw, h: bottom - wd.y - wdH }
    return { card, pic, subRow, head, wd, grid, foot, colW: rw / 8, rowH: grid.h / 6, weekW: rw / 8 }
  }
  const iw = card.w - P * 2
  const top = card.y + P
  // 显示区高：照参数；日历格子太扁（行高 < 列宽 0.7）就让显示区矮一点
  const fixed = subH + headH + wdH
  const minGrid = (iw / 8) * 0.7 * 6
  const ph = Math.max(iw * 0.3, Math.min(iw * picH, foot.y - top - fixed - minGrid))
  const pic: Box = { x: card.x + P, y: top, w: iw, h: ph }
  const subRow: Box = { x: pic.x, y: pic.y + ph, w: iw, h: subH }
  const head: Box = { x: pic.x, y: subRow.y + subH, w: iw, h: headH }
  const wd: Box = { x: pic.x, y: head.y + headH, w: iw, h: wdH }
  const grid: Box = { x: pic.x, y: wd.y + wdH, w: iw, h: foot.y - P * 0.2 - wd.y - wdH }
  return { card, pic, subRow, head, wd, grid, foot, colW: iw / 8, rowH: grid.h / 6, weekW: iw / 8 }
}

function paintCalendar(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const snap = tools.snapshot('eb3-calendar', work)
  if (!snap) return
  const face = faceRect(item, box, null)
  const ink = wstr(v, 'ink', '#111111')
  const cardColor = wstr(v, 'card', '#ffffff')
  const accent = wstr(v, 'accent', '#2f6bff')
  const days = clamp(Math.round(wnum(v, 'days', 31)), 28, 31)
  const first = clamp(Math.round(wnum(v, 'first', 2)), 0, 6)
  const week0 = Math.round(wnum(v, 'week', 27))
  const moveSec = clamp(wnum(v, 'moveSec', 0.5), 0.1, 3)
  const zoomSec = clamp(wnum(v, 'zoomSec', 0.5), 0.1, 3)
  const inSec = clamp(wnum(v, 'inSec', 0.7), 0, 4)
  const subSize = clamp(wnum(v, 'subSize', 0.044), 0.02, 0.08)
  const L = layoutOf(W, H, S, land, clamp(wnum(v, 'picH', 0.74), 0.3, 1.3), subSize)

  // 素材：在播的取这一帧（顺手存一份缩略），没在播的用存下来的那帧
  const slotPath = (k: number): string => wstr(v, slotKey(k), '')
  const slotsOn = Array.from({ length: SLOTS }, (_, k) => !!slotPath(k).trim())
  const matPict = (k: number): Pict | null => {
    const path = slotPath(k)
    const live = pictOf(tools.image(path) ?? null)
    if (live) {
      remember(path, live, t)
      return live
    }
    const hit = thumbCache.get(path)
    return hit ? { img: hit.cv, iw: hit.cv.width, ih: hit.cv.height } : null
  }
  const { entries, clicks } = planOf(v, dur, slotsOn)

  // 天号 → 格子
  const cellOf = (day: number): Box => {
    const i = first + day - 1
    const r = Math.floor(i / 7)
    const c = i % 7
    return { x: L.grid.x + L.weekW + c * L.colW, y: L.grid.y + r * L.rowH, w: L.colW, h: L.rowH }
  }
  const tileOf = (day: number): Box => {
    const b = cellOf(day)
    const s = Math.min(b.w, b.h) * 0.86
    return { x: b.x + (b.w - s) / 2, y: b.y + (b.h - s) / 2, w: s, h: s }
  }
  const dayOfEntry = new Map(entries.map((e) => [e.day, e]))

  // 当前在显示区的是哪个、上一个是哪个、切过来多久
  let cur = 0
  let prev = -1
  let clickT = -99
  for (const ck of clicks) {
    if (ck.t > t) break
    if (ck.idx !== cur) {
      prev = cur
      cur = ck.idx
    }
    clickT = ck.t
  }
  const zk = easeInOut((t - clickT - 0.06) / zoomSec)
  const press = t - clickT < 0.18 && clickT > -90 ? Math.sin(((t - clickT) / 0.18) * Math.PI) : 0

  // 光标：每一下点击之前 moveSec 秒从上一格滑过去，正好在点的那一刻到
  const tipOn = (idx: number): Pt => {
    const b = tileOf(entries[idx]?.day ?? 1)
    return { x: b.x + b.w * 0.62, y: b.y + b.h * 0.6 }
  }
  let tip = tipOn(0)
  {
    let lastT = -99
    for (const ck of clicks) {
      const to = tipOn(ck.idx)
      const st = Math.max(lastT + 0.05, ck.t - moveSec)
      if (t < st) break
      const k = easeInOut((t - st) / Math.max(0.05, ck.t - st))
      tip = { x: lerp(tip.x, to.x, k), y: lerp(tip.y, to.y, k) }
      if (t < ck.t) break
      lastT = ck.t
      tip = to
    }
  }
  // 光标停着的时候轻轻飘一点（手没完全停）
  tip = { x: tip.x + Math.sin(t * 1.7) * S * 0.003, y: tip.y + Math.cos(t * 1.3) * S * 0.002 }

  const inK = inSec > 0 ? easeOut(t / inSec) : 1

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.fillStyle = wstr(v, 'bg', '#e9e8e4')
  ctx.fillRect(0, 0, W, H)

  // 开场：卡片从下面一点升上来、淡入
  ctx.save()
  ctx.globalAlpha = clamp01(inK * 1.4)
  ctx.translate(0, (1 - inK) * S * 0.05)

  // ① 卡片
  const cardR = Math.min(L.card.w, L.card.h) * 0.045
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.12)'
  ctx.shadowBlur = S * 0.03
  ctx.shadowOffsetY = S * 0.008
  ctx.fillStyle = cardColor
  ctx.fill(rrPath(L.card.x, L.card.y, L.card.w, L.card.h, cardR))
  ctx.restore()
  ctx.lineWidth = Math.max(1.5, S * 0.0022)
  ctx.strokeStyle = ink
  ctx.stroke(rrPath(L.card.x, L.card.y, L.card.w, L.card.h, cardR))

  // 内容画法（显示区大图 / 格子缩略图共用）
  const picR = Math.min(L.pic.w, L.pic.h) * 0.035
  const drawMain = (r: Box, tile: boolean): void => {
    const cover = Math.max(r.w / box.w, r.h / box.h)
    const s = tile ? Math.max(cover, (r.h * 0.55) / Math.max(1, face.h)) : Math.max(cover, (r.h * 0.3) / Math.max(1, face.h))
    const hw = r.w / s / 2
    const hh = r.h / s / 2
    const cx = clamp(face.x + face.w / 2, box.x + hw, box.x + box.w - hw)
    const cy = clamp(face.y + face.h * (tile ? 0.55 : 0.95), box.y + hh, box.y + box.h - hh)
    ctx.drawImage(snap, r.x + r.w / 2 - cx * s, r.y + r.h / 2 - cy * s, W * s, H * s)
  }
  const drawContent = (e: Entry, r: Box, rad: number, tile: boolean): void => {
    ctx.save()
    ctx.clip(rrPath(r.x, r.y, r.w, r.h, rad))
    const c = e.c
    if (c.kind === 'main') {
      ctx.fillStyle = '#202022'
      ctx.fillRect(r.x, r.y, r.w, r.h)
      drawMain(r, tile)
    } else if (c.kind === 'mat') {
      const p = matPict(c.k)
      ctx.fillStyle = '#2a2b2f'
      ctx.fillRect(r.x, r.y, r.w, r.h)
      if (p) coverPict(ctx, p, r)
      else {
        // 视频素材还没播到：一块深灰 + 播放三角
        const s = Math.min(r.w, r.h) * 0.18
        ctx.fillStyle = 'rgba(255,255,255,0.8)'
        ctx.beginPath()
        ctx.moveTo(r.x + r.w / 2 - s * 0.4, r.y + r.h / 2 - s * 0.5)
        ctx.lineTo(r.x + r.w / 2 + s * 0.55, r.y + r.h / 2)
        ctx.lineTo(r.x + r.w / 2 - s * 0.4, r.y + r.h / 2 + s * 0.5)
        ctx.closePath()
        ctx.fill()
      }
    } else if (c.kind === 'word') {
      ctx.fillStyle = accent
      ctx.fillRect(r.x, r.y, r.w, r.h)
      fitText(ctx, c.text, { x: r.x, y: r.y, w: r.w, h: r.h }, tile ? 0.42 : 0.34, '#ffffff')
    } else {
      ctx.fillStyle = ink
      ctx.fillRect(r.x, r.y, r.w, r.h)
      fitText(ctx, c.text, { x: r.x, y: r.y, w: r.w, h: r.h }, tile ? 0.42 : 0.3, '#ffffff')
      if (!tile) {
        // 标题卡：下面一道细线 + 月份小字
        ctx.fillStyle = 'rgba(255,255,255,0.7)'
        ctx.fillRect(r.x + r.w * 0.42, r.y + r.h * 0.78, r.w * 0.16, Math.max(1, S * 0.003))
        ctx.font = thin(S * 0.026)
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(`${wstr(v, 'month', 'JULY')} · ${String(e.day).padStart(2, '0')}`, r.x + r.w / 2, r.y + r.h * 0.86)
      }
    }
    ctx.restore()
  }

  // ② 显示区：上一个铺满，新的一个从它那格放大过来
  const curE = entries[cur]
  const prevE = prev >= 0 ? entries[prev] : null
  if (prevE && zk < 1) drawContent(prevE, L.pic, picR, false)
  if (curE) {
    if (prevE && zk < 1) {
      const r = lerpBox(tileOf(curE.day), L.pic, zk)
      ctx.save()
      ctx.globalAlpha *= clamp01(zk * 4)
      ctx.shadowColor = 'rgba(0,0,0,0.25)'
      ctx.shadowBlur = S * 0.03 * (1 - zk)
      drawContent(curE, r, lerp(Math.min(r.w, r.h) * 0.18, picR, zk), false)
      ctx.restore()
    } else drawContent(curE, L.pic, picR, false)
  }

  // ③ 字幕行（显示区正下方一行）
  // 选了别的字幕动画就照它画在字幕行里
  const fxDone = trySubFx(ctx, v, L.subRow, { fg: ink, hl: accent, family: 'sans', weight: 900, size: subSize * S })
  const subRaw = !fxDone && boolParam(v, 'subs', true) ? wstr(v, '__sub', '').trim() : ''
  if (subRaw) {
    const subT = Math.max(0, wnum(v, '__subT', 0))
    const subD = Math.max(0.2, wnum(v, '__subD', 2))
    const kIn = easeOut(subT / 0.28)
    const kOut = clamp01((subT - (subD - 0.12)) / 0.12)
    const runs = markup(subRaw)
    const text = runs.map((c) => c.ch).join('')
    let fs = subSize * S
    ctx.font = fontFor(text, fs)
    const tw = ctx.measureText(text).width
    if (tw > L.subRow.w * 0.96) fs *= (L.subRow.w * 0.96) / tw
    ctx.font = fontFor(text, fs)
    const ws = runs.map((c) => ctx.measureText(c.ch).width)
    const total = ws.reduce((a, b) => a + b, 0)
    ctx.save()
    ctx.beginPath()
    ctx.rect(L.subRow.x, L.subRow.y, L.subRow.w, L.subRow.h)
    ctx.clip()
    ctx.globalAlpha *= (1 - kOut) * clamp01(kIn * 2)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    let x = L.subRow.x + (L.subRow.w - total) / 2
    const y = L.subRow.y + L.subRow.h / 2 + (1 - kIn) * L.subRow.h * 0.6
    runs.forEach((c, i) => {
      ctx.fillStyle = c.accent ? accent : ink
      ctx.fillText(c.ch, x, y)
      x += ws[i]
    })
    ctx.restore()
  }

  // ④ 月份行：左月份、中间 &、右周数
  const usedRows = Math.ceil((first + days) / 7)
  {
    const y = L.head.y + L.head.h / 2
    ctx.textBaseline = 'middle'
    ctx.fillStyle = ink
    ctx.font = effectFont('poppins', L.head.h * 0.36)
    ctx.textAlign = 'left'
    ctx.fillText(wstr(v, 'month', 'JULY'), L.head.x, y)
    ctx.textAlign = 'right'
    ctx.fillText(`WEEK ${week0} - ${week0 + usedRows - 1}`, L.head.x + L.head.w, y)
    ctx.textAlign = 'center'
    ctx.font = `italic 400 ${Math.round(L.head.h * 0.62)}px Georgia, "Times New Roman", serif`
    ctx.fillText('&', L.head.x + L.head.w / 2, y)
  }
  // ⑤ 星期行
  {
    const names = wstr(v, 'weekdays', 'm|t|w|t|f|s|s').split('|').map((s) => s.trim())
    ctx.font = thin(Math.min(L.wd.h * 0.5, L.colW * 0.32))
    ctx.fillStyle = '#a3a3a3'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (let c = 0; c < 7; c += 1) ctx.fillText(names[c] ?? '', L.grid.x + L.weekW + c * L.colW + L.colW / 2, L.wd.y + L.wd.h / 2)
  }
  // ⑥ 日历格子：周数、天号、空格子的灰点、内容缩略图
  const numFs = Math.min(L.rowH * 0.34, L.colW * 0.34)
  for (let r = 0; r < 6; r += 1) {
    const cy = L.grid.y + r * L.rowH + L.rowH / 2
    ctx.font = thin(numFs * 0.95)
    ctx.fillStyle = '#b3b3b3'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(week0 + r), L.grid.x, cy)
    for (let c = 0; c < 7; c += 1) {
      const day = r * 7 + c - first + 1
      const cx = L.grid.x + L.weekW + c * L.colW + L.colW / 2
      if (day < 1 || day > days) {
        ctx.fillStyle = '#c4c4c4'
        ctx.beginPath()
        ctx.arc(cx, cy, Math.max(1.2, S * 0.0028), 0, Math.PI * 2)
        ctx.fill()
        continue
      }
      const e = dayOfEntry.get(day)
      // 有缩略图的那天：开场时一张张弹进来（之前先是天号）
      const idx = e ? entries.indexOf(e) : -1
      const pop = e ? clamp01((t - inSec * 0.45 - idx * 0.06) / 0.35) : 0
      if (pop < 1) {
        ctx.save()
        ctx.globalAlpha *= 1 - pop
        ctx.font = effectFont('poppins', numFs)
        ctx.fillStyle = ink
        ctx.textAlign = 'center'
        ctx.fillText(String(day), cx, cy)
        ctx.restore()
      }
      if (!e || pop <= 0) continue
      const tb = tileOf(day)
      const active = idx === cur
      // 光标停在上面时稍微大一点；按下去缩一下
      const hover = Math.hypot(tip.x - (tb.x + tb.w / 2), tip.y - (tb.y + tb.h / 2)) < tb.w * 0.5 ? 1 : 0
      const sc = clamp(easeBack(pop, 1.6), 0, 1.2) * (1 + hover * 0.05) * (active ? 1 - press * 0.08 : 1)
      const r2: Box = { x: tb.x + (tb.w * (1 - sc)) / 2, y: tb.y + (tb.h * (1 - sc)) / 2, w: tb.w * sc, h: tb.h * sc }
      drawContent(e, r2, r2.w * 0.18, true)
      // 天号小字压在缩略图左上角
      ctx.save()
      ctx.font = effectFont('poppins', r2.w * 0.2)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      ctx.shadowColor = 'rgba(0,0,0,0.45)'
      ctx.shadowBlur = r2.w * 0.06
      ctx.fillStyle = '#ffffff'
      ctx.fillText(String(day), r2.x + r2.w * 0.1, r2.y + r2.w * 0.07)
      ctx.restore()
      if (active) {
        // 选中的那天：外面一圈墨色细框
        const o = Math.max(2, S * 0.005)
        ctx.lineWidth = Math.max(1.5, S * 0.0035)
        ctx.strokeStyle = ink
        ctx.stroke(rrPath(r2.x - o, r2.y - o, r2.w + o * 2, r2.h + o * 2, r2.w * 0.18 + o))
      }
    }
  }
  // 点击波纹
  if (clickT > -90 && t - clickT < 0.4) {
    const k = (t - clickT) / 0.4
    ctx.save()
    ctx.strokeStyle = ink
    ctx.globalAlpha *= 0.55 * (1 - k)
    ctx.lineWidth = Math.max(1.5, S * 0.004)
    ctx.beginPath()
    ctx.arc(tip.x, tip.y, S * (0.012 + 0.045 * easeOut(k)), 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }

  // ⑦ 底部：左标题、右页码（当前这一天 / 本月天数，切换时往上翻）
  {
    const y = L.foot.y + L.foot.h / 2
    ctx.fillStyle = 'rgba(0,0,0,0.12)'
    ctx.fillRect(L.foot.x, L.foot.y, L.foot.w, Math.max(1, S * 0.0018))
    const title = wstr(v, 'title', 'DAILY NOTES')
    ctx.font = fontFor(title, L.foot.h * 0.36)
    ctx.fillStyle = ink
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(title, L.foot.x, y, L.foot.w * 0.62)
    const page = (e: Entry | null | undefined): string => `${String(e?.day ?? 1).padStart(2, '0')} / ${days}`
    ctx.save()
    ctx.beginPath()
    ctx.rect(L.foot.x + L.foot.w * 0.6, L.foot.y + 1, L.foot.w * 0.4, L.foot.h)
    ctx.clip()
    ctx.font = effectFont('poppins', L.foot.h * 0.34)
    ctx.textAlign = 'right'
    const fk = prevE ? easeInOut((t - clickT) / 0.3) : 1
    const xr = L.foot.x + L.foot.w
    if (fk < 1 && prevE) {
      ctx.globalAlpha = 1 - fk
      ctx.fillText(page(prevE), xr, y - fk * L.foot.h * 0.6)
    }
    ctx.globalAlpha = fk
    ctx.fillText(page(curE), xr, y + (1 - fk) * L.foot.h * 0.6)
    ctx.restore()
  }

  // ⑧ 光标（开场后才出来）
  const ck = clamp01((t - inSec * 0.6) / 0.25)
  if (ck > 0) {
    ctx.save()
    ctx.globalAlpha *= ck
    cursorIcon(ctx, tip, S * 0.06, press, ink)
    ctx.restore()
  }
  ctx.restore()
  ctx.restore()
}

export const EB3S_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-calendar': withCards(paintCalendar, {
    paper: '#ffffff', edge: '#222222', fg: '#222222', accent: '#e84a3a', radius: 0.02,
    // 横屏主画面缩在左边那格里（人脸坐标对不上缩过的画面）：卡片固定放到右边日历那块，不压人
    zone: (W, H, S, face, land, aspect) => {
      if (!land) return cardZone(W, H, S, face, land, aspect)
      const w = W * 0.4
      const h = Math.min(H * 0.6, w * aspect)
      return { x: W * 0.55, y: H * 0.45 - h / 2, w, h }
    }
  }, 'clicks')
}

/** 效果面板缩略图：白卡片 + 上面一块天蓝大图 + 下面一格格天号，几格是缩略图，一个光标 */
export function paintEb3sThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3S_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  ctx.fillStyle = '#e9e8e4'
  ctx.fillRect(0, 0, W, H)
  const cw = Math.min(W * 0.62, H * 0.66)
  const ch = cw * 1.36
  const x0 = (W - cw) / 2
  const y0 = (H - ch) / 2
  ctx.fillStyle = '#ffffff'
  ctx.fill(rrPath(x0, y0, cw, ch, cw * 0.05))
  ctx.strokeStyle = '#111'
  ctx.lineWidth = Math.max(1, S * 0.01)
  ctx.stroke(rrPath(x0, y0, cw, ch, cw * 0.05))
  const p = cw * 0.08
  const g = ctx.createLinearGradient(0, y0 + p, 0, y0 + p + cw * 0.5)
  g.addColorStop(0, '#3d7fd9')
  g.addColorStop(1, '#b9d6f2')
  ctx.fillStyle = g
  ctx.fill(rrPath(x0 + p, y0 + p, cw - p * 2, cw * 0.5, cw * 0.03))
  const gx = x0 + p
  const gy = y0 + p + cw * 0.62
  const cs = (cw - p * 2) / 7
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 7; c += 1) {
      const x = gx + c * cs + cs / 2
      const y = gy + r * cs * 0.9 + cs / 2
      const tile = (r === 1 && c === 2) || (r === 2 && c === 5) || (r === 3 && c === 1)
      if (tile) {
        ctx.fillStyle = r === 2 ? '#2f6bff' : '#555'
        ctx.fill(rrPath(x - cs * 0.42, y - cs * 0.42, cs * 0.84, cs * 0.84, cs * 0.15))
      } else {
        ctx.fillStyle = '#111'
        ctx.beginPath()
        ctx.arc(x, y, Math.max(1, cs * 0.12), 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }
  cursorIcon(ctx, { x: gx + 2.6 * cs, y: gy + 1.6 * cs * 0.9 }, S * 0.12, 0, '#111')
  ctx.restore()
  return true
}
