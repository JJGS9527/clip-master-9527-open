/**
 * 视频效果「多层版式」：第三十一种剪辑风格「波点框」（fx-eb3-halftone）。
 *
 * 照参考图（白纸上一只珊瑚红的网点龙虾：网点按 45° 网格排，颜色深的地方点大、浅的地方点小，边缘越往外越稀越小；
 * 上面压着宝蓝的窄粗体大字「HALFTONE」、手写「Color」和弧形小字）提炼：
 * - **所有东西都是框**：主画面是遮罩框（按脸取景，不抠像），素材 / MG 是框，标题、字幕、重点词也都是带边的字框；
 *   每个框占自己的一块，互相不重叠（版式按格子排好，换版式时旧框先缩没了新框才长出来）。
 * - **动画只有一种**：从零放大入场（带一点回弹），出场缩小到零。换内容 = 旧框缩没 → 新框从零长出来。
 * - **波点是动态背景**：45° 网格的珊瑚红网点，只长在框外面；离框越近点越大越密，越远越小越稀，
 *   紧贴框的一圈印成宝蓝（套色）；点阵慢慢漂移，从框边往外一圈圈荡开涟漪；框长出来 / 缩回去时周围的波点跟着长出来 / 退掉。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { trySubFx } from './fxEb3Subs'
import { easeInOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, C, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, pictOf, sec, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

export const EB3HT_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-halftone',
    name: '波点框（整片：主画面遮罩框、素材 / MG 框、标题 / 字幕 / 重点词字框各占一块不重叠，统一从零放大入场、缩小到零出场；框外面是动态的珊瑚红网点背景，离框越近点越大越密。加在口播片段上）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '标题框里的大字', 'HALFTONE'),
      T('kicker', '标题框里大字上面的一行小字', 'FEASTING ON LOBSTER DELIGHTS'),
      T('words', '重点词框（「秒 文字」用 | 分隔，停 hold 秒；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      C('dot', '网点颜色', '#ff4f5a'),
      C('ink', '框 / 字的颜色', '#0a58e0'),
      C('paper', '纸色', '#f3f3f1'),
      R('dotSize', '网点格子大小（× 短边）', 'look', 0.012, 0.05, 0.001, 0.024),
      R('reach', '波点从框边往外铺多远（× 短边）', 'look', 0.02, 0.4, 0.005, 0.07),
      R('ripple', '涟漪强弱', 'anim', 0, 1, 0.01, 0.35),
      R('drift', '点阵漂移速度', 'anim', 0, 1, 0.01, 0.3),
      B('halo', '紧贴框的一圈印成框色（套色）', 'look', false),
      R('round', '框的圆角（× 短边）', 'look', 0, 0.06, 0.001, 0.012),
      R('border', '框边粗细（× 短边）', 'look', 0, 0.012, 0.0005, 0.004),
      Sel('font', '标题字体', 'look', 'bebas', [
        ['bebas', '窄粗体（默认）'],
        ['anton', '窄高粗体'],
        ['heavy', '中文粗黑'],
        ['unbounded', '宽扁粗体']
      ]),
      R('faceY', '主画面框里脸的高度位置（× 框高）', 'transform', 0.2, 0.6, 0.01, 0.4),
      B('subs', '收时间线上的字幕（放进字幕框）', 'look', true),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（进素材框，按素材起点出现）`)),
      sec(R('hold', '一张素材 / 一个重点词最多停多久', 'anim', 0.8, 12, 0.01, 3)),
      sec(R('inSec', '放大入场用时', 'anim', 0.15, 1.2, 0.01, 0.38)),
      sec(R('outSec', '缩小出场用时', 'anim', 0.1, 1, 0.01, 0.24))
    ]
  }
]

export const EB3HT_IDS: ReadonlySet<string> = new Set(EB3HT_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }

// ── 版式（画面 0..1 的格子；每个版式里的框互不重叠，框之间留缝给波点） ─────────

type Role = 'title' | 'main' | 'mat' | 'word' | 'sub'
type Rect = { x: number; y: number; w: number; h: number }
const r = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h })

/** 竖屏：标题在上、字幕在下，中间放主画面 / 素材 / 重点词 */
const PORTRAIT: Record<string, Partial<Record<Role, Rect>>> = {
  soloA: { title: r(0.1, 0.05, 0.8, 0.12), main: r(0.1, 0.21, 0.8, 0.45), word: r(0.36, 0.7, 0.54, 0.075), sub: r(0.1, 0.81, 0.8, 0.1) },
  soloB: { title: r(0.1, 0.05, 0.8, 0.12), word: r(0.1, 0.21, 0.54, 0.075), main: r(0.1, 0.32, 0.8, 0.45), sub: r(0.1, 0.81, 0.8, 0.1) },
  matA: { title: r(0.1, 0.05, 0.8, 0.12), mat: r(0.1, 0.21, 0.8, 0.27), main: r(0.1, 0.52, 0.5, 0.25), word: r(0.64, 0.52, 0.26, 0.11), sub: r(0.1, 0.81, 0.8, 0.1) },
  matB: { title: r(0.1, 0.05, 0.8, 0.12), main: r(0.4, 0.21, 0.5, 0.23), word: r(0.1, 0.21, 0.26, 0.11), mat: r(0.1, 0.48, 0.8, 0.29), sub: r(0.1, 0.81, 0.8, 0.1) }
}
/** 横屏：左边主画面一大块，右边一列标题 / 素材 / 重点词，字幕在最下面一条 */
const LANDSCAPE: Record<string, Partial<Record<Role, Rect>>> = {
  soloA: { main: r(0.07, 0.1, 0.5, 0.64), title: r(0.62, 0.1, 0.31, 0.2), word: r(0.62, 0.36, 0.31, 0.13), sub: r(0.07, 0.8, 0.86, 0.12) },
  soloB: { title: r(0.07, 0.1, 0.31, 0.2), word: r(0.07, 0.36, 0.31, 0.13), main: r(0.43, 0.1, 0.5, 0.64), sub: r(0.07, 0.8, 0.86, 0.12) },
  matA: { main: r(0.07, 0.1, 0.36, 0.42), title: r(0.07, 0.58, 0.36, 0.16), mat: r(0.48, 0.1, 0.45, 0.48), word: r(0.48, 0.63, 0.45, 0.11), sub: r(0.07, 0.8, 0.86, 0.12) },
  matB: { mat: r(0.07, 0.1, 0.45, 0.48), word: r(0.07, 0.63, 0.45, 0.11), main: r(0.57, 0.1, 0.36, 0.42), title: r(0.57, 0.58, 0.36, 0.16), sub: r(0.07, 0.8, 0.86, 0.12) }
}

/** lay = 这个框来自哪个版式（弹信息卡时按它找换到哪） */
type Slot = { rect: Rect; key: string; lay?: string }
type State = Partial<Record<Role, Slot>>
const ROLES: Role[] = ['title', 'main', 'mat', 'word', 'sub']
const same = (a?: Slot, b?: Slot): boolean => !!a && !!b && a.key === b.key && a.rect.x === b.rect.x && a.rect.y === b.rect.y && a.rect.w === b.rect.w && a.rect.h === b.rect.h

// ── 小工具 ──────────────────────────────────────────────────────────

/** 带回弹的放大 0 → 1 */
function popIn(u: number): number {
  if (u <= 0) return 0
  if (u >= 1) return 1
  const c = 1.4
  return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2
}
const shrinkOut = (u: number): number => 1 - easeInOut(clamp01(u))

function rrect(ctx: Ctx, x: number, y: number, w: number, h: number, rad: number): void {
  const rr = Math.max(0, Math.min(rad, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

/** 点到框的距离（框外为正，框内为 0） */
function distOut(px: number, py: number, b: Box): number {
  const dx = Math.max(b.x - px, 0, px - (b.x + b.w))
  const dy = Math.max(b.y - py, 0, py - (b.y + b.h))
  return Math.hypot(dx, dy)
}

const cjk = (s: string): boolean => /[\u3400-\u9fff]/.test(s)

/** 一行或两行字缩到 box 里（居中）；scale 是字自己的放大入场 */
function fitText(ctx: Ctx, text: string, b: Box, font: string, color: string, maxLines: number, scale = 1, sizeCap = Infinity): void {
  if (!text || scale <= 0.01 || b.w < 4 || b.h < 4) return
  const lines = splitLines(ctx, text, font, b, maxLines)
  const F = 100
  ctx.font = effectFont(font, F)
  const mw = Math.max(...lines.map((l) => ctx.measureText(l).width), 1)
  const lh = 1.08
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  if (lines.length === 1) {
    // 一行：按实际墨迹高度撑（英文大写字只有字号的七成高，按字号算会显得小一圈）
    const m = ctx.measureText(lines[0])
    const asc = m.actualBoundingBoxAscent || F * 0.75
    const desc = m.actualBoundingBoxDescent || F * 0.1
    const size = Math.min((b.w * 0.88 * F) / mw, (b.h * 0.74 * F) / (asc + desc), sizeCap)
    ctx.save()
    ctx.translate(b.x + b.w / 2, b.y + b.h / 2)
    ctx.scale(scale, scale)
    ctx.font = effectFont(font, size)
    ctx.fillStyle = color
    ctx.fillText(lines[0], 0, ((asc - desc) / 2) * (size / F))
    ctx.restore()
    return
  }
  const size = Math.min((b.w * 0.88 * F) / mw, (b.h * 0.8) / (lines.length * lh), sizeCap)
  ctx.save()
  ctx.translate(b.x + b.w / 2, b.y + b.h / 2)
  ctx.scale(scale, scale)
  ctx.font = effectFont(font, size)
  ctx.fillStyle = color
  ctx.textBaseline = 'middle'
  const h0 = -((lines.length - 1) * size * lh) / 2
  lines.forEach((l, i) => ctx.fillText(l, 0, h0 + i * size * lh + size * 0.04))
  ctx.restore()
}

/** 太长就折成两行（英文按空格、中文对半，优先标点） */
function splitLines(ctx: Ctx, text: string, font: string, b: Box, maxLines: number): string[] {
  const s = text.replace(/\s+/g, ' ').trim()
  if (maxLines < 2) return [s]
  ctx.font = effectFont(font, 100)
  const w = ctx.measureText(s).width
  // 一行时字号能到框高的 60% 就不折
  if ((b.w * 0.88 * 100) / w >= b.h * 0.6 * 0.8 * 0.95 || s.length < 6) return [s]
  const latin = !cjk(s)
  let best = -1
  let bd = Infinity
  for (let i = 1; i < s.length; i += 1) {
    if (latin && s[i] !== ' ') continue
    const a = s.slice(0, i).trim()
    const c = s.slice(i).trim()
    if (!a || !c) continue
    let d = Math.abs(ctx.measureText(a).width - ctx.measureText(c).width)
    if (!latin && /[，,、：:；;。！？!?…\s]/.test(s[i - 1])) d *= 0.4
    if (d < bd) {
      bd = d
      best = i
    }
  }
  if (best < 0) return [s]
  return [s.slice(0, best).replace(/[，,、；;\s]+$/u, ''), s.slice(best).trim()]
}

// ── fx-eb3-halftone ─────────────────────────────────────────────────

const subMemo = new Map<string, { text: string; at: number }>()

function paintHalftone(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb3-halftone', work)
  if (!snap || typeof document === 'undefined') return
  const dotC = wstr(v, 'dot', '#ff4f5a')
  const ink = wstr(v, 'ink', '#0a58e0')
  const paper = wstr(v, 'paper', '#f3f3f1')
  const hold = clamp(wnum(v, 'hold', 3), 0.5, 30)
  const inSec = clamp(wnum(v, 'inSec', 0.38), 0.08, 3)
  const outSec = clamp(wnum(v, 'outSec', 0.24), 0.05, 3)
  const lays = land ? LANDSCAPE : PORTRAIT

  // ── 时间表：素材起点换带素材的版式（A / B 轮着），停 hold 秒换回一格主画面（soloA / soloB 轮着）；重点词在场时多一个字框 ──
  const matAt = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const pictAt = (k: number): Pict | null => (k < 0 ? null : pictOf(tools.image(wstr(v, k ? `img${k + 1}` : 'img', '')) ?? null))
  const mats = matAt.map((at, k) => ({ at, k })).filter((m) => Number.isFinite(m.at)).sort((a, b) => a.at - b.at)
  type Seg = { t: number; lay: string; k: number }
  const segs: Seg[] = [{ t: 0, lay: 'soloA', k: -1 }]
  let solo = 0
  mats.forEach((m, i) => {
    const start = Math.max(m.at, segs[segs.length - 1].t)
    if (segs[segs.length - 1].t >= start - 1e-6) segs.pop()
    segs.push({ t: start, lay: i % 2 ? 'matB' : 'matA', k: m.k })
    const next = mats[i + 1]
    if (!next || next.at > m.at + hold + 0.05) {
      solo += 1
      segs.push({ t: m.at + hold, lay: solo % 2 ? 'soloB' : 'soloA', k: -1 })
    }
  })
  if (!segs.length) segs.push({ t: 0, lay: 'soloA', k: -1 })
  const words: Array<{ t: number; text: string; end: number }> = []
  for (const part of wstr(v, 'words', '').split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+(.+)$/)
    if (m) words.push({ t: parseFloat(m[1]), text: m[2].trim(), end: 0 })
  }
  words.sort((a, b) => a.t - b.t)
  words.forEach((w2, i) => (w2.end = Math.min(w2.t + hold, words[i + 1]?.t ?? Infinity)))
  const title = wstr(v, 'title', 'HALFTONE').trim()
  const kicker = wstr(v, 'kicker', '').trim()
  const subOn = boolParam(v, 'subs', true)

  /** 某一时刻每个框在哪、装的什么（key 变了 = 换内容，要缩没再长出来） */
  const stateAt = (tt: number): State => {
    let seg = segs[0]
    for (const s of segs) if (s.t <= tt + 1e-6) seg = s
    // 素材这一刻没画面（视频片段没在播）：退回一格主画面的版式
    const k = seg.k >= 0 && pictAt(seg.k) ? seg.k : -1
    const want = k >= 0 ? seg.lay : seg.lay.startsWith('solo') ? seg.lay : 'soloA'
    const lay = lays[want] ? want : 'soloA'
    const L = lays[lay]
    const st: State = {}
    if (L.title && (title || kicker)) st.title = { rect: L.title, key: 'title', lay }
    if (L.main) st.main = { rect: L.main, key: 'main', lay }
    if (k >= 0 && L.mat) st.mat = { rect: L.mat, key: `mat${k}`, lay }
    const w = words.find((x) => tt >= x.t && tt < x.end)
    if (w && L.word) st.word = { rect: L.word, key: `w:${w.t}:${w.text}`, lay }
    if (subOn && L.sub) st.sub = { rect: L.sub, key: 'sub', lay }
    return st
  }
  // 所有可能变的时刻（版式切换、重点词进出）
  const events = [...segs.map((s) => s.t), ...words.flatMap((w2) => [w2.t, w2.end])].filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b)
  const now = stateAt(t)

  /** 一个框这一帧的大小比例：入场 0 → 1（回弹），出场 1 → 0；返回在场的（新的 + 正在缩没的旧的） */
  type Live = { role: Role; slot: Slot; k: number; text?: string }
  const live: Live[] = []
  const intro = (role: Role): number => 0.08 + ROLES.indexOf(role) * 0.09
  for (const role of ROLES) {
    const cur = now[role]
    // 往回找这个框最近一次变的时刻
    let te = -1
    let before: Slot | undefined
    for (let i = events.length - 1; i >= 0; i -= 1) {
      const e = events[i]
      if (e > t + 1e-6) continue
      const a = stateAt(e - 1e-3)[role]
      const b = stateAt(e)[role]
      if (!same(a, b)) {
        te = e
        before = a
        break
      }
    }
    if (te < 0) {
      if (cur) live.push({ role, slot: cur, k: popIn((t - intro(role)) / inSec) })
      continue
    }
    const since = t - te
    // 旧框先缩没（outSec），新框随后从零长出来；同一时刻别的框也在换时，新框都等旧框缩没了才长，免得半路叠在一起
    if (before && since < outSec) live.push({ role, slot: before, k: shrinkOut(since / outSec) })
    if (cur) live.push({ role, slot: cur, k: popIn((since - outSec * 0.9) / inSec) })
  }

  // ── 弹信息卡（withCards 给的 __cardK 0..1）：卡片也当一个框，占素材框那一格 ──
  // 一格主画面的版式 → 换成 matA 的排法（主画面缩到下面一格，卡片进素材那格）；
  // 带素材的版式 → 竖屏卡片占「主画面 + 重点词」那一排（这两个框先缩没），横屏卡片占主画面那格。
  // 照本风格唯一的动画：前一半旧框缩没，后一半新框从零长出来；__cardK = 0 时什么都不动。
  const ck = clamp01(wnum(v, '__cardK', 0))
  let cardRect: Rect | null = null
  if (ck > 0) {
    const cardMap = (lay: string | undefined): { slot: Rect; to: Partial<Record<Role, Rect | null>> } => {
      const L = lays[lay ?? 'soloA'] ?? lays.soloA
      if (!(lay ?? '').startsWith('mat') || !L.main) {
        const A = lays.matA
        return { slot: A.mat as Rect, to: { title: A.title, main: A.main, word: A.word, sub: A.sub } }
      }
      if (land || !L.word) return { slot: L.main, to: { main: null } }
      // 竖屏带素材：人别藏起来。重点词让位，「主画面 / 素材」里更宽的那排对半分，卡片占右半格
      if (lay === 'matA') return { slot: r(0.52, 0.52, 0.38, 0.25), to: { main: r(0.1, 0.52, 0.38, 0.25), word: null } }
      if (lay === 'matB') return { slot: r(0.52, 0.48, 0.38, 0.29), to: { mat: r(0.1, 0.48, 0.38, 0.29), word: null } }
      const a = L.main
      const b = L.word
      const x = Math.min(a.x, b.x)
      const y = Math.min(a.y, b.y)
      return { slot: r(x, y, Math.max(a.x + a.w, b.x + b.w) - x, Math.max(a.y + a.h, b.y + b.h) - y), to: { main: null, word: null } }
    }
    cardRect = cardMap(now.main?.lay ?? now.title?.lay ?? now.sub?.lay).slot
    const swap = ck < 0.5 ? shrinkOut(ck / 0.5) : popIn((ck - 0.5) / 0.5)
    for (const l of live) {
      const to = cardMap(l.slot.lay).to
      if (!(l.role in to)) continue
      const dst = to[l.role]
      const R0 = l.slot.rect
      if (dst && dst.x === R0.x && dst.y === R0.y && dst.w === R0.w && dst.h === R0.h) continue
      if (ck < 0.5) l.k *= swap
      else if (dst) {
        l.slot = { ...l.slot, rect: dst }
        l.k *= swap
      } else l.k = 0
    }
    // 卡片画在这一格里（withCards 按卡片比例缩放居中）
    const cr = cardRect
    v.__cardSlot = `${cr.x * W},${cr.y * H},${cr.w * W},${cr.h * H}`
  }

  // ── 屏幕上的框（按 k 绕中心缩放） ──
  const boxOf = (l: Live): Box => {
    const R0 = l.slot.rect
    const w = R0.w * W * l.k
    const h = R0.h * H * l.k
    return { x: (R0.x + R0.w / 2) * W - w / 2, y: (R0.y + R0.h / 2) * H - h / 2, w, h }
  }
  const shown = live.filter((l) => l.k > 0.002).map((l) => ({ ...l, b: boxOf(l) }))

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, W, H)

  // ── 波点：45° 网格，只在框外；离框越近越大越密，紧贴框一圈是框色 ──
  const cell = S * clamp(wnum(v, 'dotSize', 0.024), 0.006, 0.1)
  const reach = S * clamp(wnum(v, 'reach', 0.07), 0.01, 0.6) * (1 + 0.08 * Math.sin(t * 0.9))
  const ripple = clamp01(wnum(v, 'ripple', 0.35))
  const drift = clamp01(wnum(v, 'drift', 0.3))
  const halo = boolParam(v, 'halo', false)
  const clear = cell * 0.55
  const ang = Math.PI / 4
  const ca = Math.cos(ang)
  const sa = Math.sin(ang)
  const off = t * cell * 0.35 * drift
  const span = Math.hypot(W, H) / 2 + cell * 2
  const cx0 = W / 2
  const cy0 = H / 2
  const n = Math.ceil(span / cell)
  const red = new Path2D()
  const blue = new Path2D()
  const bs = shown.map((s) => s.b)
  // 卡片那格也当一个框：波点围着它长（跟着卡片后一半长出来）
  if (cardRect && ck > 0.5) {
    const kc = popIn((ck - 0.5) / 0.5)
    const cw = cardRect.w * W * kc
    const chh = cardRect.h * H * kc
    if (kc > 0.002) bs.push({ x: (cardRect.x + cardRect.w / 2) * W - cw / 2, y: (cardRect.y + cardRect.h / 2) * H - chh / 2, w: cw, h: chh })
  }
  if (bs.length) {
    for (let j = -n; j <= n; j += 1) {
      for (let i = -n; i <= n; i += 1) {
        const u = i * cell + (off % cell)
        const w2 = j * cell
        const px = cx0 + u * ca - w2 * sa
        const py = cy0 + u * sa + w2 * ca
        if (px < -cell || py < -cell || px > W + cell || py > H + cell) continue
        let d = Infinity
        for (const b of bs) {
          const dd = distOut(px, py, b)
          if (dd < d) d = dd
        }
        if (d < clear) continue
        const near = Math.exp(-(d - clear) / reach)
        // 越远越稀：远处随机丢掉一部分（每个格点自己的随机数，不闪）
        const keep = clamp01(near * 1.4 + 0.03)
        const hsh = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453
        if (hsh - Math.floor(hsh) > keep) continue
        const wave = 1 - ripple * 0.3 + ripple * 0.3 * Math.sin(d / (S * 0.035) - t * 3.2)
        const rad = cell * 0.52 * near ** 0.9 * wave
        if (rad < 0.45) continue
        const p = halo && d < clear + cell * 1.05 ? blue : red
        p.moveTo(px + rad, py)
        p.arc(px, py, rad, 0, Math.PI * 2)
      }
    }
    ctx.fillStyle = dotC
    ctx.fill(red)
    ctx.fillStyle = ink
    ctx.fill(blue)
  }

  // ── 框 ──
  const face = faceRect(item, box, null)
  const faceY = clamp(wnum(v, 'faceY', 0.4), 0.1, 0.8)
  const rad = S * clamp(wnum(v, 'round', 0.012), 0, 0.2)
  const lw = S * clamp(wnum(v, 'border', 0.004), 0, 0.05)
  const font = wstr(v, 'font', 'bebas')
  let sub = subOn ? wstr(v, '__sub', '').replace(/\*\*/g, '').trim() : ''
  let subT = Math.max(0, wnum(v, '__subT', 0))
  // 两句字幕之间的空当（< 3 秒）继续显示上一句，字幕框不空着
  const mk = `${item.clipId ?? '?'}|${item.id}`
  const memo = subMemo.get(mk)
  if (sub) {
    if (subMemo.size > 32) subMemo.clear()
    subMemo.set(mk, { text: sub, at: t })
  } else if (memo && t >= memo.at && t - memo.at < 3) {
    sub = memo.text
    subT = 10
  }
  for (const s of shown) {
    const b = s.b
    if (b.w < 2 || b.h < 2) continue
    const rr = rad * s.k
    ctx.save()
    rrect(ctx, b.x, b.y, b.w, b.h, rr)
    ctx.clip()
    if (s.role === 'main') {
      // 主画面：遮罩框，内容按「长到最后的框」取景、跟着框一起缩放（不是框变了重新裁）
      const R0 = { x: s.slot.rect.x * W, y: s.slot.rect.y * H, w: s.slot.rect.w * W, h: s.slot.rect.h * H }
      const sc = Math.max(R0.w / box.w, R0.h / box.h, (R0.h * 0.28) / Math.max(1, face.h))
      let dx = R0.x + R0.w / 2 - (face.x + face.w / 2) * sc
      let dy = R0.y + R0.h * faceY - (face.y + face.h / 2) * sc
      dx = clamp(dx, R0.x + R0.w - (box.x + box.w) * sc, R0.x - box.x * sc)
      dy = clamp(dy, R0.y + R0.h - (box.y + box.h) * sc, R0.y - box.y * sc)
      const ccx = R0.x + R0.w / 2
      const ccy = R0.y + R0.h / 2
      ctx.translate(ccx, ccy)
      ctx.scale(s.k, s.k)
      ctx.translate(-ccx, -ccy)
      ctx.setTransform(ctx.getTransform().multiply(new DOMMatrix([sc, 0, 0, sc, dx, dy])))
      ctx.drawImage(snap, 0, 0)
    } else if (s.role === 'mat') {
      const pict = pictAt(parseInt(s.slot.key.slice(3), 10))
      if (pict) {
        const sc = Math.max(b.w / pict.iw, b.h / pict.ih)
        ctx.drawImage(pict.img, b.x + (b.w - pict.iw * sc) / 2, b.y + (b.h - pict.ih * sc) / 2, pict.iw * sc, pict.ih * sc)
      } else {
        ctx.fillStyle = ink
        ctx.fillRect(b.x, b.y, b.w, b.h)
      }
    } else if (s.role === 'word') {
      // 重点词：实心框色底 + 纸色字
      ctx.fillStyle = ink
      ctx.fillRect(b.x, b.y, b.w, b.h)
      const text = s.slot.key.split(':').slice(2).join(':')
      fitText(ctx, text, b, cjk(text) ? 'heavy' : font, paper, 1)
    } else if (s.role === 'title') {
      ctx.fillStyle = paper
      ctx.fillRect(b.x, b.y, b.w, b.h)
      // 标题：上面一行小字（字距拉开），下面一行撑满的大字
      const inner: Box = { x: b.x + b.w * 0.04, y: b.y + b.h * 0.08, w: b.w * 0.92, h: b.h * 0.84 }
      const kh = kicker ? inner.h * 0.24 : 0
      if (kicker) {
        ctx.save()
        const ks = kh * 0.78
        ctx.font = effectFont(cjk(kicker) ? 'heavy' : font, ks)
        const g = ctx as Ctx & { letterSpacing?: string }
        if ('letterSpacing' in g) g.letterSpacing = `${(ks * 0.12).toFixed(1)}px`
        const kw = ctx.measureText(kicker).width
        const sx = Math.min(1, inner.w / Math.max(1, kw))
        ctx.translate(b.x + b.w / 2, inner.y + kh / 2)
        ctx.scale(sx, 1)
        ctx.fillStyle = ink
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(kicker, 0, 0)
        ctx.restore()
      }
      fitText(ctx, title, { x: inner.x, y: inner.y + kh, w: inner.w, h: inner.h - kh }, cjk(title) ? 'heavy' : font, ink, 1)
    } else if (s.role === 'sub') {
      ctx.fillStyle = paper
      ctx.fillRect(b.x, b.y, b.w, b.h)
      // 字幕：框色字，每句自己也从零放大出来（选了别的字幕动画就照它画在字幕框里）
      const fxDone = trySubFx(ctx, v, b, { fg: ink, hl: dotC, family: 'sans', weight: 900, size: Math.min(S * 0.075, b.h * 0.32) })
      if (sub && !fxDone) fitText(ctx, sub, b, 'heavy', ink, 2, popIn(subT / 0.28), S * 0.075)
    }
    ctx.restore()
    if (lw > 0.3) {
      ctx.save()
      ctx.lineWidth = lw * Math.max(0.3, s.k)
      ctx.strokeStyle = ink
      rrect(ctx, b.x + ctx.lineWidth / 2, b.y + ctx.lineWidth / 2, b.w - ctx.lineWidth, b.h - ctx.lineWidth, Math.max(0, rr - ctx.lineWidth / 2))
      ctx.stroke()
      ctx.restore()
    }
  }
  ctx.restore()
}

export const EB3HT_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-halftone': withCards(paintHalftone, { paper: '#ffffff', edge: '#111111', fg: '#111111', accent: '#ff3b3b' }, 'words')
}

/** 效果面板缩略图：白纸 + 两个蓝框，框外一圈红网点 */
export function paintEb3HtThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3HT_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  ctx.fillStyle = '#f3f3f1'
  ctx.fillRect(0, 0, W, H)
  const bs: Box[] = [
    { x: W * 0.18, y: H * 0.14, w: W * 0.64, h: H * 0.42 },
    { x: W * 0.18, y: H * 0.66, w: W * 0.64, h: H * 0.16 }
  ]
  const cell = S * 0.06
  ctx.fillStyle = '#ff4f5a'
  for (let y = cell / 2; y < H; y += cell) {
    for (let x = cell / 2 + ((y / cell) % 2) * cell * 0.5; x < W; x += cell) {
      const d = Math.min(...bs.map((b) => distOut(x, y, b)))
      if (d < cell * 0.5) continue
      const rr = cell * 0.48 * Math.exp(-d / (S * 0.14))
      if (rr < 0.5) continue
      ctx.beginPath()
      ctx.arc(x, y, rr, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.strokeStyle = '#0a58e0'
  ctx.lineWidth = Math.max(1, S * 0.02)
  ctx.fillStyle = '#c9d8f5'
  for (const b of bs) {
    ctx.fillRect(b.x, b.y, b.w, b.h)
    ctx.strokeRect(b.x, b.y, b.w, b.h)
  }
  ctx.restore()
  return true
}
