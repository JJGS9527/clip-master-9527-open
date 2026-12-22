/**
 * 简约演示 风格3「双色海报」（fx-er1-s3）：复古双色丝网印刷海报风的口播。一条效果条盖住整段口播。
 *
 * 画面语言（参考：奶油纸 + 玫红 / 钴蓝两种油墨的插画海报）：
 * - 整片铺一张奶油色纸（纸纹 + 印刷颗粒），角上一颗慢慢转的太阳、几道闪光短线，线条每秒抖 8 次像手翻动画；
 * - 人：抠了像 = 剪成贴纸（纸色厚白边 + 主色网点投影）站在纸上；没抠像 = 装进一个手绘边的贴纸画框（副色边 + 主色硬投影）；
 * - 节奏一直在动：每句换一种站位 / 景别（弹簧过去），每条字幕出来人轻轻一弹，重音处快推 + 闪白 + 冲击短线；
 * - 没有字幕轨那种字幕：每句话都用「字幕动画库」（fxR3Caps.ts，c01–c50）当一小块海报字来排来动，默认每句换一种；
 * - 关键词 / 标题用「文字入场库」（t01–t50），并列的几个词用「并列词库」（l01–l50），素材用「素材入场库」（m01–m50），
 *   点缀用「MG 动画库」（g01–g50）。这些零件也单独放在动效窗口「双色海报」五个分类里。
 *
 * 编排时间串 beats（「秒 内容」用 | 分隔）：
 * - `#标题/小字` 或 `t07 #标题/小字`        标题页（人缩小到下面，大字占上半屏）
 * - `t07 主字/小字`（不写编号用默认）         关键词大字（人往下让，字在上面）
 * - `l12 A、B、C/标题`                        并列词
 * - `m07 @2 说明` / `m07 @1+2+3` / `m07 @+`  单张 / 多张素材
 * - `g05 tr 字`（tr tl top l r bl br c）     MG 动画（叠在人头旁边，和别的同时出现；也可以写进 overlays）
 * - `p`                                       快推一下（叠加）
 * - `c12` / `cmix`                           从这里起字幕动画换成 c12 / 每句轮换（也可以写进 looks）
 */
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import type { Eb3EffectDef, Eb3Painter, Eb3Tools } from './fxEb3'
import { B, I, R, Sel, T, faceRect, frameOf, isMatted, pictOf, sec, timeOf } from './fxWgKit'
import { mkCanvas } from './fxCleanKit'
import {
  R3_PALETTES,
  backOut,
  c01,
  clamp,
  cubicInOut,
  dotPattern,
  env3,
  hash,
  itemsOf,
  lerp,
  pal3Of,
  paper,
  printGrain,
  prog,
  rgba,
  spring,
  stickerCard,
  sun,
  ticks,
  wobRect,
  type Box,
  type Env3,
  type Pict
} from './fxR3Kit'
import { CAP_DESIGNS, CAP_MIX, drawCap } from './fxR3Caps'
import { LIST_DESIGNS, drawList } from './fxR3Lists'
import { TEXT_DESIGNS, drawText } from './fxR3Texts'
import { MAT_DESIGNS, drawMat } from './fxR3Mats'
import { drawMg } from './fxR3Mg'

const ID = 'fx-er1-s3'
const SLOTS = 8
const slotKey = (k: number): string => (k ? `img${k + 1}` : 'img')
type Ctx = CanvasRenderingContext2D

const opts = (list: ReadonlyArray<{ id: string; name: string }>): Array<[string, string]> => list.map((d) => [d.id, `${d.id} ${d.name.split('（')[0]}`])

export const ER1S3_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: ID,
    name: '简约演示·双色海报（整片：奶油纸 + 两色油墨的复古印刷海报风，人剪成贴纸 / 装进手绘画框，每句换站位一直在动；字幕不是字幕条，是 50 种海报字动画；关键词 / 并列词 / 素材 / MG 各 50 种入场）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('beats', '编排（「秒 内容」| 分隔）：#标题/小字 标题页；t07 主字/小字 关键词；l12 A、B、C/标题 并列词；m07 @2 说明 / m07 @1+2 素材；g05 tr 字 MG；p 快推；c12 / cmix 换字幕动画', ''),
      T('overlays', '叠加（「秒 g05 tr 字」「秒 p」| 分隔，和 beats 里写一样，单独一条好排）', ''),
      T('looks', '换字幕动画（「秒 c12」「秒 cmix」| 分隔）', ''),
      T('title', '没写 #文字 时标题页用的字', ''),
      T('kicker', '标题页小字（栏目名 / 期数，英文更像海报）', ''),
      T('brand', '左上角的品牌小字（空 = 不显示）', ''),
      T('sents', '每句开头的秒数（| 分隔，工具按转写自动填；每句换一种站位 / 字幕动画）', ''),
      Sel('pal', '配色', 'look', 'riso', R3_PALETTES.map((p) => [p.id, p.name])),
      Sel('sub', '字幕动画（mix = 每句轮换）', 'look', 'mix', [['mix', 'mix 每句轮换一种'], ...opts(CAP_DESIGNS)]),
      Sel('text', '关键词入场（默认）', 'look', 't01', opts(TEXT_DESIGNS)),
      Sel('list', '并列词排法（默认）', 'look', 'l01', opts(LIST_DESIGNS)),
      Sel('mat', '素材入场（默认）', 'look', 'm01', opts(MAT_DESIGNS)),
      R('energy', '节奏（0 = 只在换场时动，1 = 每句换站位、每条字幕弹一下）', 'anim', 0, 1, 0.01, 1),
      R('subSize', '字幕区高度（占画面高）', 'look', 0.1, 0.3, 0.005, 0.2),
      R('grain', '印刷颗粒', 'look', 0, 1, 0.01, 0.5),
      B('subs', '字幕画进版面（收时间线上的字幕）', 'look', true),
      B('decor', '角上的太阳和闪光短线', 'look', true),
      sec(R('hold', '关键词最多停多久', 'anim', 1, 10, 0.1, 3.2)),
      sec(R('listHold', '并列词最多停多久', 'anim', 1.5, 12, 0.1, 4.6)),
      sec(R('matHold', '一组素材最多停多久', 'anim', 1, 15, 0.1, 4)),
      sec(R('titleHold', '标题页停多久', 'anim', 1, 8, 0.1, 2.8)),
      sec(R('mgHold', 'MG 停多久', 'anim', 0.8, 8, 0.1, 2.4)),
      ...Array.from({ length: SLOTS }, (_, i) => I(slotKey(i), `素材 ${i + 1}（按出现先后，配 m 行）`))
    ]
  }
]
export const ER1S3_IDS: ReadonlySet<string> = new Set([ID])

// ── 编排 ─────────────────────────────────────────────────────────────

type Row =
  | { t: number; kind: 'title'; look: string; text: string; note: string }
  | { t: number; kind: 'word'; look: string; text: string; note: string }
  | { t: number; kind: 'list'; look: string; items: string[]; title: string }
  | { t: number; kind: 'mat'; look: string; nums: number[]; multi: boolean; label: string }
  | { t: number; kind: 'mg'; look: string; where: string; text: string }
  | { t: number; kind: 'punch' }
  | { t: number; kind: 'cap'; look: string }

const split2 = (s: string): { text: string; note: string } => {
  const i = s.indexOf('/')
  return i < 0 ? { text: s.trim(), note: '' } : { text: s.slice(0, i).trim(), note: s.slice(i + 1).trim() }
}
const WHERE = new Set(['tr', 'tl', 'top', 'l', 'r', 'bl', 'br', 'c'])

export function parseEr1s3(raw: string): Row[] {
  const out: Row[] = []
  for (const part of raw.split('|')) {
    const m = /^\s*(\d+(?:\.\d+)?)\s*(.*)$/.exec(part)
    if (!m) continue
    const t = parseFloat(m[1] as string)
    const body = (m[2] as string).trim()
    if (!body) continue
    if (/^p$/i.test(body)) {
      out.push({ t, kind: 'punch' })
      continue
    }
    if (/^cmix$/i.test(body)) {
      out.push({ t, kind: 'cap', look: 'mix' })
      continue
    }
    const code = /^([tlmgc])(\d{2})\b\s*(.*)$/i.exec(body)
    const letter = code ? (code[1] as string).toLowerCase() : ''
    // 编号 00 = 这一类用效果的默认设计（外层 text / list / mat）
    const look = code && code[2] !== '00' ? `${letter}${code[2]}` : ''
    const rest = code ? (code[3] as string).trim() : body
    if (rest.startsWith('#')) {
      out.push({ t, kind: 'title', look: letter === 't' ? look : '', ...split2(rest.slice(1)) })
      continue
    }
    if (letter === 'c') out.push({ t, kind: 'cap', look })
    else if (letter === 'g') {
      const [w, ...txt] = rest.split(/\s+/)
      const where = WHERE.has((w ?? '').toLowerCase()) ? (w as string).toLowerCase() : 'tr'
      out.push({ t, kind: 'mg', look, where, text: (WHERE.has((w ?? '').toLowerCase()) ? txt : [w ?? '', ...txt]).join(' ').trim() })
    } else if (letter === 'l') {
      const { text, note } = split2(rest)
      const items = itemsOf(text)
      if (items.length >= 2) out.push({ t, kind: 'list', look, items, title: note })
    } else if (letter === 'm' || rest.startsWith('@')) {
      const at = /@\s*([\d+\s]*)(\+?)/.exec(rest)
      const nums = (at?.[1] ?? '')
        .split('+')
        .map((x) => parseInt(x, 10))
        .filter((x) => Number.isFinite(x) && x > 0)
      const multi = nums.length > 1 || /@\s*\+/.test(rest)
      const label = rest.replace(/@[\d+\s]*/, '').trim()
      out.push({ t, kind: 'mat', look: letter === 'm' ? look : '', nums, multi, label })
    } else if (rest) out.push({ t, kind: 'word', look: letter === 't' ? look : '', ...split2(rest) })
  }
  return out.sort((a, b) => a.t - b.t)
}

type SceneRow = Extract<Row, { kind: 'title' | 'word' | 'list' | 'mat' }>
type Scene = { row: SceneRow; t: number; end: number; slots: number[] }

function scenesOf(rows: Row[], dur: number, v: MotionValues, slotsOn: boolean[], at: number[]): Scene[] {
  const hold = clamp(wnum(v, 'hold', 3.2), 0.8, 30)
  const listHold = clamp(wnum(v, 'listHold', 4.6), 1, 30)
  const matHold = clamp(wnum(v, 'matHold', 4), 0.8, 30)
  const titleHold = clamp(wnum(v, 'titleHold', 2.8), 0.8, 30)
  const list = rows.filter((r): r is SceneRow => r.kind === 'title' || r.kind === 'word' || r.kind === 'list' || r.kind === 'mat')
  const used = new Set<number>()
  return list.map((r, i) => {
    const next = list[i + 1]?.t ?? dur
    const cap = r.kind === 'title' ? titleHold : r.kind === 'list' ? listHold : r.kind === 'mat' ? matHold : hold
    let slots: number[] = []
    if (r.kind === 'mat') {
      if (r.nums.length) slots = r.nums.map((n) => n - 1).filter((k) => k >= 0 && k < SLOTS && slotsOn[k])
      else {
        slots = at.map((s, k) => ({ s, k })).filter((x) => slotsOn[x.k] && Number.isFinite(x.s) && Math.abs(x.s - r.t) <= 0.7 && !used.has(x.k)).map((x) => x.k)
        if (!slots.length) {
          const k = slotsOn.findIndex((on, kk) => on && !used.has(kk))
          if (k >= 0) slots = [k]
        }
      }
      slots = slots.slice(0, r.multi ? 4 : 1)
      slots.forEach((k) => used.add(k))
    }
    return { row: r, t: r.t, end: Math.min(next, r.t + cap, dur), slots }
  })
}

// ── 素材画面（视频素材这一帧取不到时用上一张） ─────────────────────────

const lastFrame = new Map<string, HTMLCanvasElement>()
function pictAt(tools: Eb3Tools, path: string): Pict | null {
  if (!path) return null
  const live = pictOf(tools.image(path) ?? null)
  if (live) {
    const s = Math.min(1, 1280 / Math.max(live.iw, live.ih))
    let cv = lastFrame.get(path) ?? null
    if (!cv) {
      cv = mkCanvas(live.iw * s, live.ih * s)
      if (cv) {
        if (lastFrame.size > 24) lastFrame.clear()
        lastFrame.set(path, cv)
      }
    }
    if (cv) {
      cv.width = Math.max(2, Math.round(live.iw * s))
      cv.height = Math.max(2, Math.round(live.ih * s))
      cv.getContext('2d')?.drawImage(live.img, 0, 0, cv.width, cv.height)
    }
    return live
  }
  const hit = lastFrame.get(path)
  return hit ? { img: hit, iw: hit.width, ih: hit.height } : null
}

const pool = new Map<string, HTMLCanvasElement>()
function scratch(name: string, w: number, h: number): { cv: HTMLCanvasElement; g: Ctx } | null {
  let cv = pool.get(name) ?? null
  if (!cv) {
    cv = mkCanvas(w, h)
    if (!cv) return null
    pool.set(name, cv)
  }
  if (cv.width !== Math.round(w) || cv.height !== Math.round(h)) {
    cv.width = Math.max(1, Math.round(w))
    cv.height = Math.max(1, Math.round(h))
  }
  const g = cv.getContext('2d')
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
  g.filter = 'none'
  g.clearRect(0, 0, cv.width, cv.height)
  return { cv, g }
}

// ── 人放在哪 ─────────────────────────────────────────────────────────

/**
 * 抠了像：整幅人像层绕「脸的正下方、画面底边」缩放 s、再平移 (dx, dy)；
 * 没抠像：口播装进 card 框（圆角 r，转 rot），框里按脸取景放大 z。
 */
type Place = { s: number; dx: number; dy: number; card: Box; r: number; rot: number; z: number; fy: number }
const lerpBox = (a: Box, b: Box, k: number): Box => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k) })
const lerpPlace = (a: Place, b: Place, k: number): Place => ({
  s: lerp(a.s, b.s, k),
  dx: lerp(a.dx, b.dx, k),
  dy: lerp(a.dy, b.dy, k),
  card: lerpBox(a.card, b.card, k),
  r: lerp(a.r, b.r, k),
  rot: lerp(a.rot, b.rot, k),
  z: lerp(a.z, b.z, k),
  fy: lerp(a.fy, b.fy, k)
})

type Mode = 'main' | 'top' | 'mat' | 'title'

/** 各种版式下人在哪、内容区在哪（竖屏 / 横屏） */
function layoutOf(mode: Mode, variant: number, W: number, H: number, S: number, land: boolean, face: Box): { place: Place; zone: Box } {
  const m = S * 0.045
  const full: Box = { x: m, y: m, w: W - m * 2, h: H - m * 2 }
  const fcx = face.x + face.w / 2
  // 每句换一种站位（只在 main 里用）：0 正常，1 推近，2 偏左，3 偏右
  const v = variant % 4
  const mainPlace = (): Place => {
    const s = v === 1 ? 1.1 : v === 0 ? 1 : 0.95
    const dx = v === 2 ? -W * 0.05 : v === 3 ? W * 0.05 : 0
    const rot = v === 2 ? -0.018 : v === 3 ? 0.018 : 0
    const z = v === 1 ? 1.18 : 1.02
    return { s, dx, dy: 0, card: full, r: S * 0.05, rot, z, fy: 0.42 }
  }
  if (mode === 'main') return { place: mainPlace(), zone: full }
  if (land) {
    // 横屏：人在一边、内容在另一边
    const left = fcx > W / 2
    const half: Box = left ? { x: m, y: m, w: W * 0.5 - m * 1.5, h: H - m * 2 } : { x: W * 0.5 + m * 0.5, y: m, w: W * 0.5 - m * 1.5, h: H - m * 2 }
    const other: Box = left ? { x: W * 0.5 + m * 0.5, y: m * 2, w: W * 0.5 - m * 2.5, h: H * 0.7 } : { x: m * 2, y: m * 2, w: W * 0.5 - m * 2.5, h: H * 0.7 }
    const s = mode === 'title' ? 0.8 : 0.9
    const tx = half.x + half.w / 2
    return {
      place: { s, dx: tx - fcx, dy: 0, card: mode === 'title' ? circleAt(tx, H * 0.6, H * 0.3) : half, r: mode === 'title' ? H * 0.3 : S * 0.05, rot: 0, z: mode === 'title' ? 1.5 : 1.1, fy: mode === 'title' ? 0.5 : 0.42 },
      zone: other
    }
  }
  if (mode === 'top')
    return {
      place: { s: 0.8, dx: 0, dy: H * 0.06, card: { x: m, y: H * 0.42, w: W - m * 2, h: H * 0.58 - m }, r: S * 0.05, rot: 0, z: 1.12, fy: 0.3 },
      zone: { x: m, y: H * 0.065, w: W - m * 2, h: H * 0.32 }
    }
  if (mode === 'mat')
    return {
      place: { s: 0.7, dx: W * 0.12, dy: H * 0.1, card: { x: m, y: H * 0.56, w: W - m * 2, h: H * 0.44 - m }, r: S * 0.05, rot: 0.012, z: 1.3, fy: 0.28 },
      zone: { x: m, y: H * 0.06, w: W - m * 2, h: H * 0.46 }
    }
  return {
    place: { s: 0.62, dx: 0, dy: H * 0.08, card: circleAt(W / 2, H * 0.72, S * 0.27), r: S * 0.27, rot: 0, z: 1.55, fy: 0.5 },
    zone: { x: m, y: H * 0.1, w: W - m * 2, h: H * 0.4 }
  }
}
const circleAt = (cx: number, cy: number, r: number): Box => ({ x: cx - r, y: cy - r, w: r * 2, h: r * 2 })

/** 口播画面按脸取景铺进框（cover + 额外放大 z，脸尽量在框中间偏上） */
function hostInto(g: Ctx, img: CanvasImageSource, W: number, H: number, b: Box, z: number, fcx: number, fcy: number, fy: number): void {
  const s = Math.max(b.w / W, b.h / H) * z
  const w = W * s
  const h = H * s
  let x = b.x + b.w / 2 - fcx * s
  let y = b.y + b.h * fy - fcy * s
  x = clamp(x, b.x + b.w - w, b.x)
  y = clamp(y, b.y + b.h - h, b.y)
  g.drawImage(img, x, y, w, h)
}

// ── 主画法 ───────────────────────────────────────────────────────────

const paintEr1s3: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const pal = pal3Of(wstr(v, 'pal', 'riso'))
  const energy = c01(wnum(v, 'energy', 1))
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot('er1s3', work)
  if (!snap) return
  const face = faceRect(item, box, matted ? snap : null)
  const fcx = face.x + face.w / 2
  const fcy = face.y + face.h / 2

  const rows = parseEr1s3([wstr(v, 'beats', ''), wstr(v, 'overlays', ''), wstr(v, 'looks', '')].filter(Boolean).join('|'))
  const slotsOn = Array.from({ length: SLOTS }, (_, k) => !!wstr(v, slotKey(k), '').trim())
  const at = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const scenes = scenesOf(rows, dur, v, slotsOn, at)
  const cur = [...scenes].reverse().find((s) => s.t <= t + 1e-6 && t < s.end + 1e-3) ?? null
  const sents = wstr(v, 'sents', '')
    .split('|')
    .map((s) => parseFloat(s))
    .filter((x) => Number.isFinite(x))
    .sort((a, b) => a - b)
  const sentIdx = sents.length ? Math.max(0, sents.filter((s) => s <= t + 1e-6).length - 1) : Math.floor(t / 4)
  const sentStart = sents.length ? (sents[sentIdx] ?? 0) : sentIdx * 4

  // ① 版式：main（每句换站位）↔ 场景版式，弹簧过去、缓缓回来
  const modeOf = (r: SceneRow): Mode => (r.kind === 'title' ? 'title' : r.kind === 'mat' ? 'mat' : 'top')
  const variant = energy > 0.3 ? sentIdx : 0
  const prevVariant = energy > 0.3 ? Math.max(0, sentIdx - 1) : 0
  const vk = sentIdx === 0 ? 1 : spring(prog(t, sentStart, 0.6) * 1.1, 0.8)
  const mainNow = lerpPlace(layoutOf('main', prevVariant, W, H, S, land, face).place, layoutOf('main', variant, W, H, S, land, face).place, vk)
  let place = mainNow
  let zone: Box = layoutOf('main', 0, W, H, S, land, face).zone
  let wScene = 0
  if (cur) {
    const L = layoutOf(modeOf(cur.row), 0, W, H, S, land, face)
    zone = L.zone
    const age = t - cur.t
    const span = cur.end - cur.t
    const inK = c01(spring(c01(age / 0.55) * 1.2))
    const outK = cubicInOut(prog(age, span - 0.45, 0.45))
    wScene = Math.min(inK, 1 - outK)
    place = lerpPlace(mainNow, L.place, Math.max(0, wScene))
  }
  // 快推 + 每条字幕出来人轻轻一弹
  let punch = 0
  let flash = 0
  for (const r of rows) {
    if (r.kind !== 'punch' || t < r.t || t > r.t + 1.4) continue
    const a = t - r.t
    punch = Math.max(punch, backOut(c01(a / 0.22), 2) * (1 - cubicInOut(c01((a - 0.7) / 0.6))))
    flash = Math.max(flash, 1 - c01(a / 0.16))
  }
  const subT = Math.max(0, wnum(v, '__subT', 9))
  const bop = energy * 0.025 * Math.sin(c01(subT / 0.3) * Math.PI)
  const zMul = 1 + punch * 0.14 + bop

  const e = env3(ctx, W, H, t, pal)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.filter = 'none'

  // ② 纸 + 背景点缀（太阳、闪光短线、一块网点）
  paper(e)
  const decor = boolParam(v, 'decor', true)
  if (decor) {
    const sk = c01(t / 0.8)
    const sr = S * 0.11
    const sx = W - S * 0.13
    const sy = S * 0.14
    sun(e, sx, sy, sr, sk, pal.a, t * 0.35, 14, true)
    ticks(e, S * 0.1, H * 0.2, S * 0.02, S * 0.035, 3, -Math.PI * 0.9, -Math.PI * 0.4, (t * 0.7) % 1, pal.b, Math.max(2, S * 0.006))
    // 每句换一块网点的位置（背景也在变）
    const hx = hash(sentIdx * 3.1) > 0.5 ? W * 0.18 : W * 0.82
    const hy = H * (0.3 + hash(sentIdx * 7.7) * 0.25)
    const hr = S * 0.22 * backOut(prog(t, sentStart, 0.5), 1.4)
    if (hr > 1) {
      ctx.save()
      ctx.beginPath()
      ctx.arc(hx, hy, hr, 0, Math.PI * 2)
      ctx.clip()
      const pat = dotPattern(ctx, rgba(pal.a, 0.35), S * 0.016, 0.38)
      ctx.fillStyle = pat ?? rgba(pal.a, 0.2)
      ctx.fillRect(hx - hr, hy - hr, hr * 2, hr * 2)
      ctx.restore()
    }
  }

  // ③ 人
  const anchorX = fcx
  const anchorY = H
  const mapPt = (x: number, y: number): [number, number] => {
    if (matted) {
      const s = place.s * zMul
      return [anchorX + (x - anchorX) * s + place.dx, anchorY + (y - anchorY) * s + place.dy]
    }
    const b = place.card
    const s = Math.max(b.w / W, b.h / H) * place.z * zMul
    let ox = b.x + b.w / 2 - fcx * s
    let oy = b.y + b.h * place.fy - fcy * s
    ox = clamp(ox, b.x + b.w - W * s, b.x)
    oy = clamp(oy, b.y + b.h - H * s, b.y)
    return [ox + x * s, oy + y * s]
  }
  if (matted) {
    const sil = scratch('er1s3-sil', W, H)
    if (sil) {
      const s = place.s * zMul
      sil.g.save()
      sil.g.translate(anchorX + place.dx, anchorY + place.dy)
      sil.g.rotate(place.rot)
      sil.g.scale(s, s)
      sil.g.translate(-anchorX, -anchorY)
      sil.g.drawImage(snap, 0, 0)
      sil.g.restore()
      const tint = scratch('er1s3-tint', W, H)
      if (tint) {
        // 主色网点投影
        tint.g.drawImage(sil.cv, 0, 0)
        tint.g.globalCompositeOperation = 'source-in'
        tint.g.fillStyle = dotPattern(tint.g, pal.a, S * 0.013, 0.4) ?? pal.a
        tint.g.fillRect(0, 0, W, H)
        ctx.drawImage(tint.cv, S * 0.03, S * 0.024)
        // 纸色厚边（八个方向各挪一点）
        tint.g.globalCompositeOperation = 'source-over'
        tint.g.clearRect(0, 0, W, H)
        tint.g.drawImage(sil.cv, 0, 0)
        tint.g.globalCompositeOperation = 'source-in'
        tint.g.fillStyle = '#fffaf0'
        tint.g.fillRect(0, 0, W, H)
        // 外圈一道副色细边（先画、再盖纸色厚边，露出来的就是贴纸外缘那条线）
        const r = S * 0.015
        const edge = scratch('er1s3-edge', W, H)
        if (edge) {
          edge.g.drawImage(sil.cv, 0, 0)
          edge.g.globalCompositeOperation = 'source-in'
          edge.g.fillStyle = pal.b
          edge.g.fillRect(0, 0, W, H)
          const r2 = r + S * 0.004
          for (let i = 0; i < 12; i += 1) {
            const a = (i / 12) * Math.PI * 2
            ctx.drawImage(edge.cv, Math.cos(a) * r2, Math.sin(a) * r2)
          }
        }
        for (let i = 0; i < 12; i += 1) {
          const a = (i / 12) * Math.PI * 2
          ctx.drawImage(tint.cv, Math.cos(a) * r, Math.sin(a) * r)
        }
      }
      ctx.drawImage(sil.cv, 0, 0)
    }
  } else {
    const b = place.card
    const cx = b.x + b.w / 2
    const cy = b.y + b.h / 2
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(place.rot)
    ctx.translate(-cx, -cy)
    ctx.fillStyle = pal.a
    wobRect(e, { x: b.x + S * 0.018, y: b.y + S * 0.022, w: b.w, h: b.h }, place.r, 0.0015, 40)
    ctx.fill()
    ctx.save()
    wobRect(e, b, place.r, 0.0015, 1)
    ctx.clip()
    ctx.fillStyle = pal.soft
    ctx.fillRect(b.x, b.y, b.w, b.h)
    hostInto(ctx, snap, W, H, b, place.z * zMul, fcx, fcy, place.fy)
    ctx.restore()
    ctx.strokeStyle = pal.b
    ctx.lineWidth = S * 0.007
    ctx.lineJoin = 'round'
    wobRect(e, b, place.r, 0.0015, 1)
    ctx.stroke()
    ctx.restore()
  }
  // 快推：脸周围一圈冲击短线
  if (punch > 0.05) {
    const [px, py] = mapPt(fcx, fcy)
    const k = c01(punch)
    ticks(e, px, py, face.h * 0.9 * place.s, S * 0.05, 9, -Math.PI * 1.05, Math.PI * 0.05, k, pal.b, Math.max(3, S * 0.007))
  }

  // ④ 场景（标题页 / 关键词 / 并列词 / 素材）
  if (cur) {
    const age = t - cur.t
    const life = cur.end - cur.t
    const row = cur.row
    if (row.kind === 'title') {
      const look = row.look || 't01'
      drawText(e, look, { text: row.text || wstr(v, 'title', ''), note: row.note || wstr(v, 'kicker', ''), age: age - 0.15, life: life - 0.15, zone, idx: 0 })
    } else if (row.kind === 'word') {
      drawText(e, row.look || wstr(v, 'text', 't01'), { text: row.text, note: row.note, age: age - 0.12, life: life - 0.12, zone, idx: 0 })
    } else if (row.kind === 'list') {
      drawList(e, row.look || wstr(v, 'list', 'l01'), { items: row.items, title: row.title, age: age - 0.15, life: life - 0.15, zone, idx: 0 })
    } else {
      const picts = cur.slots.map((k) => pictAt(tools, wstr(v, slotKey(k), '')))
      const look = row.look || wstr(v, 'mat', 'm01')
      const n = Math.max(1, picts.length)
      const cells = n === 1 ? [zone] : gridCells(zone, n, land)
      cells.forEach((c, i) => drawMat(e, look, { pict: picts[i] ?? null, age: age - 0.12 - i * 0.14, life: life - 0.12 - i * 0.14, zone: c, idx: i, label: i === 0 ? row.label : '' }))
    }
  }

  // ⑤ 字幕（每句话一块海报字）
  const sub = boolParam(v, 'subs', true) ? wstr(v, '__sub', '').trim() : ''
  if (sub && !(cur && cur.row.kind === 'title' && wScene > 0.5)) {
    const looks = rows.filter((r): r is Extract<Row, { kind: 'cap' }> => r.kind === 'cap' && r.t <= t + 1e-6)
    const mode = looks.length ? (looks[looks.length - 1] as { look: string }).look : wstr(v, 'sub', 'mix')
    const id = mode === 'mix' || !mode ? (CAP_MIX[sentIdx % CAP_MIX.length] as string) : mode
    const zh = clamp(wnum(v, 'subSize', 0.2), 0.08, 0.3) * (land ? 1.3 : 1)
    // 关键词 / 素材场景里人让到下面了（脸在画面下半）：字幕跟着沉到最底下一条，不压脸
    const low = !land && cur && cur.row.kind !== 'title' ? c01(wScene) : 0
    const zhh = zh * (1 - 0.3 * low)
    const zoneSub: Box = land ? { x: W * 0.14, y: H * (0.93 - zh), w: W * 0.72, h: H * zh } : { x: W * 0.04, y: H * (0.9 + 0.075 * low - zhh), w: W * 0.92, h: H * zhh }
    drawCap(e, id, { text: sub, t: subT, d: Math.max(0.3, wnum(v, '__subD', 2)), zone: zoneSub, idx: sentIdx })
  }

  // ⑥ MG（跟着人头走）
  const mgHold = clamp(wnum(v, 'mgHold', 2.4), 0.5, 20)
  for (const r of rows) {
    if (r.kind !== 'mg' || t < r.t || t > r.t + mgHold) continue
    const [hx, hy] = mapPt(fcx, fcy)
    const sc = matted ? place.s * zMul : Math.max(place.card.w / W, place.card.h / H) * place.z * zMul
    const fw = face.w * sc
    const fh = face.h * sc
    const size = Math.max(S * 0.18, Math.min(S * 0.3, fw * 1.1))
    const pos: Record<string, [number, number]> = {
      tr: [hx + fw * 0.95, hy - fh * 0.75],
      tl: [hx - fw * 0.95, hy - fh * 0.75],
      top: [hx, hy - fh * 1.15],
      r: [hx + fw * 1.15, hy],
      l: [hx - fw * 1.15, hy],
      br: [hx + fw * 1.05, hy + fh * 0.9],
      bl: [hx - fw * 1.05, hy + fh * 0.9],
      c: [W / 2, H * 0.45]
    }
    const [px, py] = pos[r.where] ?? (pos.tr as [number, number])
    const bx = clamp(px, size / 2, W - size / 2)
    const by = clamp(py, size / 2, H - size / 2)
    drawMg(e, r.look, { age: t - r.t, life: mgHold, box: { x: bx - size / 2, y: by - size / 2, w: size, h: size }, text: r.text, idx: 0 })
  }

  // ⑦ 品牌小字（左上角）
  const brand = wstr(v, 'brand', '').trim()
  if (brand) {
    const bh = S * 0.042
    ctx.save()
    ctx.font = `400 ${Math.round(bh * 0.62)}px "KB Anton", "KB Heavy SC", sans-serif`
    const tw = ctx.measureText(brand.toUpperCase()).width
    stickerCard(e, { x: S * 0.05, y: S * 0.05, w: tw + bh * 0.9, h: bh }, { fill: pal.b, shadow: pal.a, r: bh * 0.2, sd: 0.005, salt: 70 })
    ctx.fillStyle = pal.paper
    ctx.textBaseline = 'middle'
    ctx.fillText(brand.toUpperCase(), S * 0.05 + bh * 0.45, S * 0.05 + bh / 2)
    ctx.restore()
  }

  // ⑧ 闪白 + 印刷颗粒
  if (flash > 0) {
    ctx.fillStyle = rgba('#ffffff', flash * 0.55)
    ctx.fillRect(0, 0, W, H)
  }
  printGrain(e, 0.18 * c01(wnum(v, 'grain', 0.5)) * 2)
  ctx.restore()
}

function gridCells(z: Box, n: number, land: boolean): Box[] {
  const cols = n <= 2 ? (land ? n : 1) : 2
  const rows = Math.ceil(n / cols)
  const gap = Math.min(z.w, z.h) * 0.04
  const w = (z.w - gap * (cols - 1)) / cols
  const h = (z.h - gap * (rows - 1)) / rows
  return Array.from({ length: n }, (_, i) => ({ x: z.x + (i % cols) * (w + gap), y: z.y + Math.floor(i / cols) * (h + gap), w, h }))
}

export const ER1S3_PAINTERS: Record<string, Eb3Painter> = { [ID]: paintEr1s3 }

/** 效果面板缩略图：奶油纸 + 太阳 + 贴纸画框 + 一行海报字 */
export function paintEr1s3Thumb(ctx: CanvasRenderingContext2D, id: string, width: number, height: number): boolean {
  if (id !== ID) return false
  const e: Env3 = env3(ctx, width, height, 0.9, pal3Of('riso'))
  const S = e.S
  ctx.save()
  paper(e)
  sun(e, width * 0.8, height * 0.2, S * 0.12, 1, e.pal.a, 0.3, 12, true)
  stickerCard(e, { x: width * 0.14, y: height * 0.3, w: width * 0.5, h: height * 0.5 }, { fill: e.pal.soft, edge: e.pal.b, shadow: e.pal.a, r: S * 0.05, lw: 0.012, sd: 0.03 })
  ctx.font = `700 ${Math.round(S * 0.16)}px "KB Douyin", "KB Heavy SC", sans-serif`
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = S * 0.035
  ctx.strokeStyle = e.pal.paper
  ctx.strokeText('双色海报', width * 0.12, height * 0.86)
  ctx.fillStyle = e.pal.a
  ctx.fillText('双色海报', width * 0.12, height * 0.86)
  ctx.restore()
  return true
}
