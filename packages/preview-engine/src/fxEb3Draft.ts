/**
 * 视频效果「多层版式」：第四十六种剪辑风格「蓝线制图」（fx-eb3-draft）。
 *
 * 参考图是一张白底蓝字的毕业展海报：浅灰方格纸上，大字像在画图纸上搭出来的——
 * 每一笔外面都有细蓝构造线、线头一个小方点、箭头，部分笔画是浅蓝；几簇洋红放射线带着箭头（INSIDE / OUT），
 * 几只粗蓝箭头，网格下沿一排刻度数字，底部左边小字、右边一行大日期。
 *
 * 这里把这套「制图」语言用到口播上，**所有内容都是矩形**：
 * - 主画面、素材 / MG、重点词、字幕、标题字格，都是矩形；连装饰的节点、箭头也是用矩形拼的（箭头 = 一根粗杆 + 两根斜杆）。
 * - 每个矩形外面都有构造线：四条边各往外伸出一截，角上小方点，线头小箭头；外面再套一道错开的浅蓝框（参考图的双线笔画）。
 * - 矩形出场像画图：先从左上角拉出一条横线（宽度先到位），再往下拉开高度；收场倒过来。
 * - 版式随内容变（矩形先横着挪、再竖着挪，像沿着网格走）：
 *   平时：主画面占满中间整块；
 *   讲到素材：上面一整条拉出素材框，主画面挪到右下，左下空出一格放洋红放射线 + 粗蓝箭头指着素材；
 *   讲到重点词：主画面挪到右边一竖条，左边下方拉出重点词框（竖排大字、下半截浅蓝填充），上方空格放放射线 + 箭头；
 *   素材和重点词同时：重点词框占左下那一格。
 *   连着几张素材时素材框不收，一道洋红竖条从左往右扫过去换图。
 * - 字幕：主画面下面一条蓝底白字的长矩形，换句时一道洋红竖条从左往右扫出新的一句。
 * - 顶上标题一个字一格，格与格之间竖构造线；底部左边两行小字、右边一行撑满的蓝色大字（日期）。
 * 主画面按脸取景，不抠像；洋红射线画在所有矩形下面，不压脸不压字。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { trySubFx } from './fxEb3Subs'
import { strParam as wstr, numParam as wnum, boolParam, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, C, I, R, T, clamp, clamp01, frameOf, sec, timeOf, type Box, type Ctx, type FxItem } from './fxWgKit'
import {
  activeAt,
  autoLines,
  backOut,
  drawCover,
  drawFace,
  faceYOf,
  fillText,
  fitText,
  hash,
  hold3,
  inSecOf,
  isCjk,
  lerp,
  matSpans,
  outCubic,
  subOf,
  tag,
  wordSpans,
  type NordTools,
  type Span,
  type Word
} from './fxEb3Nord'

const BLUE = '#1f6fff'
const MAGENTA = '#ff36c8'
const PAPER = '#f7f8fa'
const GRID = '#dfe4ee'

export const EB3DRAFT_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-draft',
    name: '蓝线制图（整片：白色方格纸上的蓝色制图海报；主画面、素材 / MG、重点词、字幕、标题字格全是矩形，每个矩形带细蓝构造线、方点和浅蓝错位框，出场像画图一样先拉横线再拉开；讲到素材 / 重点词矩形沿网格挪位，空格里洋红放射线 + 粗蓝箭头指着它。加在口播片段上）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '顶上标题（一个字一格）', '色号研究所'),
      T('info', '右上角两行小字（| 分隔）', '多层版式 · 第 46 期|THIS IS A NEW PATHWAY'),
      T('note', '左下角两行小字（| 分隔）', '本期主题 · 色号研究|A NEW PATHWAY'),
      T('foot', '右下角撑满的大字', '11.11-11.16'),
      T('words', '重点词（「秒 文字」用 | 分隔，左边拉出重点词框，停 hold 秒；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      C('color', '主色（蓝）', BLUE),
      C('accent', '射线 / 扫描条颜色（洋红）', MAGENTA),
      R('faceY', '主画面里脸的高度位置（× 框高）', 'transform', 0.2, 0.6, 0.01, 0.38),
      B('subs', '收时间线上的字幕（主画面下面蓝底白字的长矩形）', 'look', true),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（按素材起点在上面拉出素材框）`)),
      R('rays', '洋红放射线根数', 'look', 0, 24, 1, 14),
      B('grid', '方格纸底', 'look', true),
      sec(R('hold', '一张素材 / 一个重点词停多久', 'anim', 0.8, 12, 0.01, 3)),
      sec(R('move', '矩形挪位 / 拉开用时', 'anim', 0.3, 1.5, 0.01, 0.7)),
      sec(R('inSec', '开场用时', 'anim', 0.2, 2, 0.01, 0.8))
    ]
  }
]

export const EB3DRAFT_IDS: ReadonlySet<string> = new Set(EB3DRAFT_EFFECT_ASSETS.map((item) => item.id))

// ── 小工具 ──────────────────────────────────────────────────────────

/** 两个 #rrggbb 按 k 混色 */
function mix(a: string, b: string, k: number): string {
  const p = (h: string): number[] => {
    const s = /^#?([0-9a-f]{6})$/i.exec(h.trim())?.[1] ?? '1f6fff'
    return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16))
  }
  const x = p(a)
  const y = p(b)
  return `#${x.map((v, i) => Math.round(lerp(v, y[i], k)).toString(16).padStart(2, '0')).join('')}`
}

/** 小方点（实心 / 空心） */
function node(ctx: Ctx, x: number, y: number, s: number, fill: boolean): void {
  if (fill) ctx.fillRect(x - s / 2, y - s / 2, s, s)
  else ctx.strokeRect(x - s / 2, y - s / 2, s, s)
}

/** 线头小箭头（两笔），尖朝 ang */
function chevron(ctx: Ctx, x: number, y: number, ang: number, s: number): void {
  ctx.beginPath()
  ctx.moveTo(x + Math.cos(ang + 2.55) * s, y + Math.sin(ang + 2.55) * s)
  ctx.lineTo(x, y)
  ctx.lineTo(x + Math.cos(ang - 2.55) * s, y + Math.sin(ang - 2.55) * s)
  ctx.stroke()
}

/**
 * 构造线：矩形四条边各往两头伸出 ext，角上实心方点、线头空心方点，两个线头带小箭头。
 * 高度还没拉开（只有一条横线）时只画那条横线——这就是「画图」时先拉出来的那一笔。
 */
function guides(ctx: Ctx, r: Box, ext: number, col: string, lw: number, ns: number, seed: number): void {
  if (r.w < 2 && r.h < 2) return
  ctx.save()
  ctx.strokeStyle = col
  ctx.fillStyle = col
  ctx.lineWidth = lw
  const x0 = r.x
  const y0 = r.y
  const x1 = r.x + r.w
  const y1 = r.y + r.h
  const flat = r.h < 2
  ctx.beginPath()
  ctx.moveTo(x0 - ext, y0)
  ctx.lineTo(x1 + ext, y0)
  if (!flat) {
    ctx.moveTo(x0 - ext, y1)
    ctx.lineTo(x1 + ext, y1)
    ctx.moveTo(x0, y0 - ext)
    ctx.lineTo(x0, y1 + ext)
    ctx.moveTo(x1, y0 - ext)
    ctx.lineTo(x1, y1 + ext)
  }
  ctx.stroke()
  node(ctx, x0, y0, ns, true)
  node(ctx, x1, y0, ns, true)
  node(ctx, x0 - ext, y0, ns * 0.8, false)
  chevron(ctx, x1 + ext, y0, 0, ns * 1.2)
  if (!flat) {
    node(ctx, x0, y1, ns, true)
    node(ctx, x1, y1, ns, true)
    node(ctx, x1, y0 - ext, ns * 0.8, false)
    node(ctx, x1 + ext, y1, ns * 0.8, false)
    // 两个线头带箭头：左边往下、底边往左（每个矩形挑的方向不一样）
    if (hash(seed) > 0.5) chevron(ctx, x0, y1 + ext, Math.PI / 2, ns * 1.2)
    else chevron(ctx, x0, y0 - ext, -Math.PI / 2, ns * 1.2)
    chevron(ctx, x0 - ext, y1, Math.PI, ns * 1.2)
  }
  ctx.restore()
}

/** 粗蓝箭头：全用矩形拼——一根粗杆 + 箭头处两根斜杆 + 尖上一个方块 */
function bigArrow(ctx: Ctx, x: number, y: number, ang: number, len: number, th: number, col: string): void {
  if (len < 4) return
  ctx.save()
  ctx.fillStyle = col
  ctx.translate(x, y)
  ctx.rotate(ang)
  ctx.fillRect(0, -th / 2, len - th * 0.5, th)
  const hl = len * 0.42
  for (const s of [1, -1]) {
    ctx.save()
    ctx.translate(len, 0)
    ctx.rotate(s * (Math.PI * 0.75))
    ctx.fillRect(0, -th / 2, hl, th)
    ctx.restore()
  }
  ctx.save()
  ctx.translate(len, 0)
  ctx.rotate(Math.PI / 4)
  ctx.fillRect(-th / 2, -th / 2, th, th)
  ctx.restore()
  ctx.restore()
}

/** 洋红放射线：一圈带箭头的细线，有的箭头朝外（OUT）、有的朝里（INSIDE），慢慢转 */
function rays(ctx: Ctx, cx: number, cy: number, Rr: number, n: number, k: number, t: number, col: string, lw: number, S: number): void {
  if (k < 0.01 || n < 1 || Rr < 4) return
  ctx.save()
  ctx.strokeStyle = col
  ctx.fillStyle = col
  ctx.lineWidth = lw
  const r0 = S * 0.012
  let outAt: [number, number, number] | null = null
  let inAt: [number, number, number] | null = null
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2 + (hash(i * 3.1) - 0.5) * 0.35 + t * 0.06
    const len = Rr * (0.4 + 0.6 * hash(i + 7.7)) * k
    if (len <= r0) continue
    const ca = Math.cos(a)
    const sa = Math.sin(a)
    ctx.beginPath()
    ctx.moveTo(cx + ca * r0, cy + sa * r0)
    ctx.lineTo(cx + ca * len, cy + sa * len)
    ctx.stroke()
    if (hash(i + 2.3) > 0.35) {
      chevron(ctx, cx + ca * len, cy + sa * len, a, S * 0.012)
      if (!outAt || len > outAt[2]) outAt = [a, len, len]
    } else {
      const rr = Math.min(len, S * 0.05)
      chevron(ctx, cx + ca * rr, cy + sa * rr, a + Math.PI, S * 0.012)
      if (!inAt) inAt = [a, len, len]
    }
  }
  node(ctx, cx, cy, S * 0.012, true)
  // 两个小标签沿着射线排
  ctx.font = effectFont('poppins', S * 0.016)
  ctx.textBaseline = 'bottom'
  const label = (a: number, d: number, s: string): void => {
    ctx.save()
    ctx.translate(cx + Math.cos(a) * d, cy + Math.sin(a) * d)
    let r = a
    if (Math.cos(a) < 0) r += Math.PI
    ctx.rotate(r)
    ctx.textAlign = 'center'
    ctx.fillText(s, 0, -S * 0.004)
    ctx.restore()
  }
  if (outAt && k > 0.8) label(outAt[0], outAt[1] * 0.72, 'OUT')
  if (inAt && k > 0.8) label(inAt[0], Math.min(inAt[1], S * 0.05) + S * 0.05, 'INSIDE')
  ctx.restore()
}

// ── 版式 ────────────────────────────────────────────────────────────

type St = { mat: boolean; word: boolean }
type Key = 'main' | 'mat' | 'word' | 'deco'

type Lay = { title: Box; info: Box; area: Box; sub: Box; note: Box; foot: Box; gap: number; land: boolean }

function layoutOf(W: number, H: number, land: boolean): Lay {
  if (!land) {
    const m = W * 0.055
    return {
      title: { x: m, y: H * 0.05, w: W - m * 2, h: H * 0.1 },
      info: { x: W * 0.45, y: H * 0.012, w: W * 0.5, h: H * 0.03 },
      area: { x: m, y: H * 0.185, w: W - m * 2, h: H * 0.515 },
      sub: { x: m, y: H * 0.73, w: W - m * 2, h: H * 0.078 },
      note: { x: m, y: H * 0.865, w: W * 0.36, h: H * 0.06 },
      foot: { x: W * 0.43, y: H * 0.858, w: W * 0.57 - m, h: H * 0.07 },
      gap: W * 0.028,
      land
    }
  }
  const m = W * 0.04
  return {
    title: { x: m, y: H * 0.05, w: W * 0.56, h: H * 0.12 },
    info: { x: m, y: H * 0.925, w: W * 0.4, h: H * 0.045 },
    area: { x: m, y: H * 0.215, w: W - m * 2, h: H * 0.56 },
    sub: { x: m, y: H * 0.81, w: W - m * 2, h: H * 0.095 },
    note: { x: W * 0.5, y: H * 0.925, w: W * 0.46, h: H * 0.045 },
    foot: { x: W * 0.62, y: H * 0.05, w: W * 0.34, h: H * 0.12 },
    gap: W * 0.016,
    land
  }
}

/** 每种状态下每个矩形的位置；null = 收起来 */
function targetOf(L: Lay, st: St, key: Key): Box | null {
  const A = L.area
  const g = L.gap
  if (!L.land) {
    const col = A.w * 0.34
    const topH = A.h * 0.5
    const lowY = A.y + topH + g
    const lowH = A.h - topH - g
    const right: Box = { x: A.x + col + g, y: lowY, w: A.w - col - g, h: lowH }
    const slot: Box = { x: A.x, y: lowY, w: col, h: lowH }
    if (st.mat) {
      if (key === 'mat') return { x: A.x, y: A.y, w: A.w, h: topH }
      if (key === 'main') return right
      if (key === 'word') return st.word ? slot : null
      return st.word ? null : slot
    }
    if (st.word) {
      const wy = A.y + A.h * 0.34
      if (key === 'main') return { x: A.x + col + g, y: A.y, w: A.w - col - g, h: A.h }
      if (key === 'word') return { x: A.x, y: wy, w: col, h: A.y + A.h - wy }
      if (key === 'deco') return { x: A.x, y: A.y, w: col, h: wy - g - A.y }
      return null
    }
    return key === 'main' ? A : null
  }
  // 横屏：素材在左大块，主画面右上，右下一格
  const col = A.w * 0.36
  const leftW = A.w - col - g
  const topH = A.h * 0.6
  const rx = A.x + leftW + g
  const slot: Box = { x: rx, y: A.y + topH + g, w: col, h: A.h - topH - g }
  if (st.mat) {
    if (key === 'mat') return { x: A.x, y: A.y, w: leftW, h: A.h }
    if (key === 'main') return { x: rx, y: A.y, w: col, h: topH }
    if (key === 'word') return st.word ? slot : null
    return st.word ? null : slot
  }
  if (st.word) {
    if (key === 'main') return { x: A.x, y: A.y, w: leftW, h: A.h }
    if (key === 'word') return { x: rx, y: A.y + A.h * 0.4, w: col, h: A.h * 0.6 }
    if (key === 'deco') return { x: rx, y: A.y, w: col, h: A.h * 0.4 - g }
    return null
  }
  return key === 'main' ? A : null
}

/** 先横着挪（x / 宽），再竖着挪（y / 高），两段有一点重叠，带一点回弹 */
function draftLerp(f: Box, to: Box, u: number): Box {
  const ux = backOut(clamp01(u / 0.6), 1.1)
  const uy = backOut(clamp01((u - 0.4) / 0.6), 1.1)
  return {
    x: lerp(f.x, to.x, ux),
    w: Math.max(0, lerp(f.w, to.w, ux)),
    y: lerp(f.y, to.y, uy),
    h: Math.max(0, lerp(f.h, to.h, uy))
  }
}

function paintDraft(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: NordTools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb3-draft', work)
  if (!snap || typeof document === 'undefined') return
  const col = wstr(v, 'color', BLUE) || BLUE
  const acc = wstr(v, 'accent', MAGENTA) || MAGENTA
  const light = mix(col, '#ffffff', 0.58)
  const pale = mix(col, '#ffffff', 0.86)
  const hold = hold3(v)
  const inSec = inSecOf(v)
  const move = clamp(wnum(v, 'move', 0.7), 0.2, 3)
  const fy = faceYOf(v)
  const nRays = Math.round(clamp(wnum(v, 'rays', 14), 0, 40))
  const L = layoutOf(W, H, land)
  const lw = Math.max(1, S * 0.0016)
  const ext = S * 0.035
  const ns = Math.max(3, S * 0.008)
  const intro = (d: number, len = inSec): number => outCubic(clamp01((t - d) / len))

  const mats = matSpans(v, tools, hold)
  const words = wordSpans(v, hold)

  // ── 版式事件：素材 / 重点词的开始和结束，状态变了才算 ──
  const stAt = (x: number): St => ({ mat: !!activeAt(mats, x + 1e-4), word: !!activeAt(words, x + 1e-4) })
  const times = [...new Set([...mats, ...words].flatMap((s) => [s.a, s.b]).filter((x) => Number.isFinite(x) && x > 0))].sort((a, b) => a - b)
  const evs: Array<{ t: number; st: St; dur: number }> = [{ t: 0, st: stAt(0), dur: inSec }]
  for (const x of times) {
    const st = stAt(x)
    const last = evs[evs.length - 1].st
    if (st.mat !== last.mat || st.word !== last.word) evs.push({ t: x, st, dur: move })
  }
  const boxAt = (key: Key): Box => {
    let from: Box = { x: 0, y: 0, w: 0, h: 0 }
    let to: Box | null = null
    let at0 = 0
    let dur = inSec
    for (const e of evs) {
      if (e.t > t) break
      const p: Box = to ? draftLerp(from, to, (e.t - at0) / dur) : from
      const nt = targetOf(L, e.st, key)
      // 从收起来的状态出场：从新位置的左上角拉开
      if (nt) from = !to || (p.w < 1 && p.h < 1) ? { x: nt.x, y: nt.y, w: 0, h: 0 } : p
      else from = p
      to = nt ?? { x: p.x, y: p.y, w: 0, h: 0 }
      at0 = e.t
      dur = e.dur
    }
    return to ? draftLerp(from, to, (t - at0) / dur) : from
  }
  let bMain = boxAt('main')
  const bMat = boxAt('mat')
  let bWord = boxAt('word')
  let bDeco = boxAt('deco')
  const vis = (r: Box): boolean => r.w > 2 && r.h > 2

  // ── 弹信息卡：和出素材一样沿网格挪位，主画面让出一整格给卡片（卡片画在 withCards 里） ──
  // 没素材：竖屏上半整条放卡片、主画面占下半；横屏右边一竖条放卡片、主画面占左边大块。
  // 有素材：主画面本来就在右下（横屏右上），卡片放进放射线那一格。重点词框 / 放射线格收起来。
  const cardK = clamp01(wnum(v, '__cardK', 0))
  if (cardK > 0) {
    const A = L.area
    const g = L.gap
    const matOn = stAt(t).mat
    let cMain: Box
    let cSlot: Box
    if (matOn) {
      cMain = targetOf(L, { mat: true, word: false }, 'main') ?? A
      cSlot = targetOf(L, { mat: true, word: false }, 'deco') ?? A
      // 竖屏放射线那格太窄（卡片字小）：这一排对半分，卡片占左半、主画面挪到右半
      if (!land && cSlot.x < cMain.x) {
        const x0 = cSlot.x
        const x1 = cMain.x + cMain.w
        const y0 = Math.min(cSlot.y, cMain.y)
        const y1 = Math.max(cSlot.y + cSlot.h, cMain.y + cMain.h)
        const half = (x1 - x0 - g) / 2
        cSlot = { x: x0, y: y0, w: half, h: y1 - y0 }
        cMain = { x: x0 + half + g, y: y0, w: half, h: y1 - y0 }
      }
    } else if (!land) {
      const topH = A.h * 0.5
      cSlot = { x: A.x, y: A.y, w: A.w, h: topH }
      cMain = { x: A.x, y: A.y + topH + g, w: A.w, h: A.h - topH - g }
    } else {
      const col = A.w * 0.36
      const leftW = A.w - col - g
      cMain = { x: A.x, y: A.y, w: leftW, h: A.h }
      cSlot = { x: A.x + leftW + g, y: A.y, w: col, h: A.h }
    }
    const shut = (r: Box): Box => draftLerp(r, { x: r.x, y: r.y, w: 0, h: 0 }, cardK)
    bMain = draftLerp(bMain, cMain, cardK)
    bWord = shut(bWord)
    bDeco = shut(bDeco)
    v.__cardSlot = `${cSlot.x},${cSlot.y},${cSlot.w},${cSlot.h}`
  }

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'

  // ── 方格纸 + 刻度数字 ──
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, W, H)
  const cell = (land ? H : W) / 14
  if (boolParam(v, 'grid', true)) {
    ctx.strokeStyle = GRID
    ctx.lineWidth = Math.max(1, S * 0.001)
    ctx.beginPath()
    for (let x = 0; x <= W + 1; x += cell) {
      ctx.moveTo(Math.round(x) + 0.5, 0)
      ctx.lineTo(Math.round(x) + 0.5, H)
    }
    for (let y = 0; y <= H + 1; y += cell) {
      ctx.moveTo(0, Math.round(y) + 0.5)
      ctx.lineTo(W, Math.round(y) + 0.5)
    }
    ctx.stroke()
    const nk = intro(0.4, 0.6)
    if (nk > 0.01) {
      ctx.save()
      ctx.globalAlpha = nk
      ctx.fillStyle = mix(col, PAPER, 0.55)
      ctx.font = effectFont('poppins', S * 0.016)
      ctx.textBaseline = 'top'
      ctx.textAlign = 'left'
      const ny = L.area.y + L.area.h + L.gap * 0.2
      for (let i = 1; i * cell < W - cell * 0.4; i += 1) ctx.fillText(String(i + 1), i * cell + S * 0.004, ny)
      ctx.restore()
    }
  }

  // ── 洋红放射线 + 粗蓝箭头：只在空出来的那一格（画在所有矩形下面） ──
  if (vis(bDeco)) {
    const A = L.area
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, A.y - L.gap * 0.5, W, A.h + L.gap)
    ctx.clip()
    const k = clamp01(Math.min(bDeco.w, bDeco.h) / (S * 0.15))
    const cx = bDeco.x + bDeco.w * 0.62
    const cy = bDeco.y + bDeco.h * 0.4
    rays(ctx, cx, cy, Math.max(bDeco.w, bDeco.h) * 0.85, nRays, k, t, acc, lw * 1.2, S)
    ctx.restore()
    // 箭头指着当前内容：素材框在上（横屏在左）、重点词框在下（横屏在下）；收起来时按最后一次空出这一格的状态
    let st: St = { mat: true, word: false }
    for (const e of evs) if (e.t <= t && targetOf(L, e.st, 'deco')) st = e.st
    const ang = st.mat ? (land ? Math.PI * 1.25 : -Math.PI / 4) : Math.PI / 2 - 0.0001
    const len = Math.min(bDeco.w, bDeco.h) * 0.42
    const ax = st.mat ? (land ? bDeco.x + bDeco.w * 0.72 : bDeco.x + bDeco.w * 0.14) : bDeco.x + bDeco.w * 0.22
    const ay = st.mat ? (land ? bDeco.y + bDeco.h * 0.8 : bDeco.y + bDeco.h * 0.86) : bDeco.y + bDeco.h * 0.12
    bigArrow(ctx, ax, ay, ang, len, Math.max(4, len * 0.17), col)
    if (k > 0.8) {
      ctx.save()
      ctx.fillStyle = acc
      ctx.font = effectFont('poppins', S * 0.018)
      ctx.textBaseline = 'top'
      ctx.textAlign = 'right'
      ctx.fillText('60°', bDeco.x + bDeco.w - S * 0.006, bDeco.y + bDeco.h - S * 0.03)
      ctx.restore()
    }
  }

  // ── 构造线（在内容下面） + 浅蓝错位框 ──
  const off = S * 0.011
  const frames: Array<[Box, number]> = [
    [bMain, 1],
    [bMat, 2],
    [bWord, 3]
  ]
  for (const [r, seed] of frames) guides(ctx, r, ext, mix(col, PAPER, 0.35), lw, ns, seed)
  ctx.strokeStyle = light
  ctx.lineWidth = lw * 2.2
  for (const [r] of frames) if (vis(r)) ctx.strokeRect(r.x + off, r.y + off, r.w, r.h)

  // ── 主画面 ──
  if (vis(bMain)) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(bMain.x, bMain.y, bMain.w, bMain.h)
    ctx.clip()
    ctx.fillStyle = '#fff'
    ctx.fillRect(bMain.x, bMain.y, bMain.w, bMain.h)
    drawFace(ctx, snap, item, box, bMain, fy)
    ctx.restore()
  }

  // ── 素材框：连着的素材用洋红竖条从左往右扫过去换图 ──
  if (vis(bMat)) {
    let cur: Span | undefined = activeAt(mats, t)
    if (!cur) cur = [...mats].reverse().find((m) => m.a <= t)
    const ci = cur ? mats.indexOf(cur) : -1
    const prev = ci > 0 && cur && cur.a - mats[ci - 1].b < 0.05 ? mats[ci - 1] : undefined
    const drawMat = (m: Span | undefined): void => {
      if (m?.pict) drawCover(ctx, m.pict, bMat)
      else drawFace(ctx, snap, item, box, bMat, fy)
    }
    ctx.save()
    ctx.beginPath()
    ctx.rect(bMat.x, bMat.y, bMat.w, bMat.h)
    ctx.clip()
    ctx.fillStyle = '#fff'
    ctx.fillRect(bMat.x, bMat.y, bMat.w, bMat.h)
    const sw = prev && cur ? outCubic((t - cur.a) / 0.5) : 1
    if (sw < 1) {
      drawMat(prev)
      ctx.save()
      ctx.beginPath()
      ctx.rect(bMat.x, bMat.y, bMat.w * sw, bMat.h)
      ctx.clip()
      drawMat(cur)
      ctx.restore()
      ctx.fillStyle = acc
      ctx.fillRect(bMat.x + bMat.w * sw - S * 0.004, bMat.y, S * 0.008, bMat.h)
    } else drawMat(cur)
    ctx.restore()
    if (bMat.h > S * 0.08) tag(ctx, bMat.x + lw * 3, bMat.y + lw * 3, S * 0.024, `A-02 · CLIP ${String(ci + 1).padStart(2, '0')}/${String(mats.length).padStart(2, '0')}`, col, '#fff')
  }

  // ── 重点词框：白底，下半截浅蓝填充，蓝色大字（竖条里竖排） ──
  if (vis(bWord)) {
    let w: Word | undefined = activeAt(words, t)
    if (!w) w = [...words].reverse().find((x) => x.a <= t)
    const r = bWord
    ctx.save()
    ctx.beginPath()
    ctx.rect(r.x, r.y, r.w, r.h)
    ctx.clip()
    ctx.fillStyle = '#fff'
    ctx.fillRect(r.x, r.y, r.w, r.h)
    const fk = w ? backOut(clamp01((t - w.a - 0.25) / 0.5), 1.4) : 1
    ctx.fillStyle = pale
    ctx.fillRect(r.x, r.y + r.h * (1 - 0.48 * fk), r.w, r.h * 0.48 * fk)
    ctx.fillStyle = light
    ctx.fillRect(r.x, r.y + r.h * (1 - 0.48 * fk), r.w, Math.max(1, lw * 2))
    if (w && r.w > 8 && r.h > 8) {
      const text = w.text.trim()
      const chars = Array.from(text.replace(/\s+/g, ''))
      const pad = Math.min(r.w, r.h) * 0.1
      const inner: Box = { x: r.x + pad, y: r.y + pad + S * 0.02, w: r.w - pad * 2, h: r.h - pad * 2 - S * 0.02 }
      if (isCjk(text) && r.h > r.w * 1.25 && chars.length <= 10) {
        // 竖排：一行一个字（字多就两列）
        const cols = chars.length > 5 ? 2 : 1
        const rows = Math.ceil(chars.length / cols)
        const cs = Math.min(inner.w / cols, inner.h / rows)
        const x0 = inner.x + (inner.w - cs * cols) / 2
        const y0 = inner.y + (inner.h - cs * rows) / 2
        chars.forEach((c, i) => {
          const cx = i % cols
          const cy = Math.floor(i / cols)
          fitText(ctx, c, { x: x0 + cx * cs + cs * 0.04, y: y0 + cy * cs + cs * 0.04, w: cs * 0.92, h: cs * 0.92 }, col, 'heavy')
        })
      } else {
        const lines = autoLines(text, 4, 3)
        const lh = inner.h / Math.max(lines.length, 2)
        const yy = inner.y + (inner.h - lh * lines.length) / 2
        lines.forEach((ln, i) => fillText(ctx, ln, { x: inner.x, y: yy + i * lh + lh * 0.06, w: inner.w, h: lh * 0.88 }, col, { font: isCjk(ln) ? 'heavy' : 'poppins', maxStretch: 1.1, minSqueeze: 0.6 }))
      }
    }
    ctx.restore()
    if (r.h > S * 0.06) tag(ctx, r.x + lw * 3, r.y + lw * 3, S * 0.022, `A-03 · KEY ${String(w ? words.indexOf(w) + 1 : 0).padStart(2, '0')}`, acc, '#fff')
  }

  // ── 三个内容矩形的边框 + 角上方点 ──
  ctx.strokeStyle = col
  ctx.fillStyle = col
  ctx.lineWidth = lw * 2.4
  for (const [r] of frames) {
    if (!vis(r)) continue
    ctx.strokeRect(r.x, r.y, r.w, r.h)
    for (const [x, y] of [
      [r.x, r.y],
      [r.x + r.w, r.y],
      [r.x, r.y + r.h],
      [r.x + r.w, r.y + r.h]
    ])
      node(ctx, x, y, ns * 1.3, true)
  }
  if (vis(bMain) && bMain.h > S * 0.08) tag(ctx, bMain.x + lw * 3, bMain.y + lw * 3, S * 0.024, 'A-01 · MAIN', col, '#fff')

  // ── 字幕：蓝底白字的长矩形，换句时洋红竖条从左往右扫出新的一句 ──
  {
    const U = L.sub
    const u = clamp01((t - 0.2) / inSec)
    const r = draftLerp({ x: U.x, y: U.y, w: 0, h: 0 }, U, u)
    guides(ctx, r, ext, mix(col, PAPER, 0.35), lw, ns, 5)
    if (vis(r)) {
      ctx.strokeStyle = light
      ctx.lineWidth = lw * 2.2
      ctx.strokeRect(r.x + off, r.y + off, r.w, r.h)
      ctx.fillStyle = col
      ctx.fillRect(r.x, r.y, r.w, r.h)
      const sub = subOf(v, item, t)
      // 选了别的字幕动画：蓝底矩形照画，里面的字照它来（白字，重点洋红）
      const fxDone = u >= 1 && trySubFx(ctx, v, r, { fg: '#fff', hl: acc, family: 'sans', size: r.h * 0.34 })
      if (!fxDone && sub.plain && u >= 1) {
        const p = outCubic(clamp01(sub.at / 0.35))
        ctx.save()
        ctx.beginPath()
        ctx.rect(r.x, r.y, r.w * p, r.h)
        ctx.clip()
        const lines = autoLines(sub.plain, 10, 2)
        const pad = r.h * 0.16
        const lh = (r.h - pad * 2) / lines.length
        lines.forEach((ln, i) => fillText(ctx, ln, { x: r.x + pad * 1.4, y: r.y + pad + i * lh + lh * 0.04, w: r.w - pad * 2.8, h: lh * 0.92 }, '#fff', { font: isCjk(ln) ? 'heavy' : 'poppins', maxStretch: 1.08, minSqueeze: 0.6, align: 'left' }))
        ctx.restore()
        if (p < 1) {
          ctx.fillStyle = acc
          ctx.fillRect(r.x + r.w * p - S * 0.004, r.y - S * 0.008, S * 0.008, r.h + S * 0.016)
        }
      }
      for (const [x, y] of [
        [r.x, r.y],
        [r.x + r.w, r.y],
        [r.x, r.y + r.h],
        [r.x + r.w, r.y + r.h]
      ]) {
        ctx.fillStyle = col
        node(ctx, x, y, ns * 1.3, true)
      }
    }
  }

  // ── 标题：一个字一格，格间竖构造线，浅蓝 / 蓝两色字 ──
  {
    const Tt = L.title
    const chars = Array.from(wstr(v, 'title', '色号研究所').trim()).slice(0, 12)
    const n = Math.max(1, chars.length)
    const cw = Tt.w / n
    const cs = Math.min(cw, Tt.h)
    const gy0 = Tt.y + (Tt.h - cs) / 2
    const gy1 = gy0 + cs
    const gk = intro(0.05, inSec * 0.8)
    ctx.save()
    ctx.strokeStyle = mix(col, PAPER, 0.35)
    ctx.fillStyle = col
    ctx.lineWidth = lw
    // 上下两道横构造线，从左往右拉出来
    const gx1 = Tt.x - ext + (Tt.w + ext * 2) * gk
    ctx.beginPath()
    ctx.moveTo(Tt.x - ext, gy0)
    ctx.lineTo(gx1, gy0)
    ctx.moveTo(Tt.x - ext, gy1)
    ctx.lineTo(gx1, gy1)
    ctx.stroke()
    if (gk > 0.98) {
      chevron(ctx, Tt.x + Tt.w + ext, gy0, 0, ns * 1.2)
      chevron(ctx, Tt.x - ext, gy1, Math.PI, ns * 1.2)
    }
    chars.forEach((c, i) => {
      const k1 = intro(0.1 + i * 0.06, 0.35)
      const k2 = intro(0.25 + i * 0.06, 0.4)
      const x = Tt.x + i * cw
      if (k1 > 0.01) {
        // 格线：竖着往上下伸出去，两头方点
        const yA = gy0 - ext * 0.7 * k1
        const yB = gy1 + ext * 0.7 * k1
        ctx.beginPath()
        ctx.moveTo(x, yA)
        ctx.lineTo(x, yB)
        if (i === n - 1) {
          ctx.moveTo(x + cw, yA)
          ctx.lineTo(x + cw, yB)
        }
        ctx.stroke()
        node(ctx, x, yA, ns * 0.9, hash(i + 1) > 0.5)
        node(ctx, x, gy1, ns, true)
        if (i === n - 1) node(ctx, x + cw, gy0, ns, true)
      }
      if (k2 > 0.01) {
        const cb: Box = { x: x + (cw - cs) / 2 + cs * 0.04, y: gy0 + cs * 0.04, w: cs * 0.92, h: cs * 0.92 }
        ctx.save()
        ctx.beginPath()
        ctx.rect(cb.x - cs, cb.y + cb.h * (1 - k2), cb.w + cs * 2, cb.h * k2 + 2)
        ctx.clip()
        const hi = hash(i * 5.3 + n) > 0.62
        if (!hi) {
          // 浅蓝错位影子（参考图的双线笔画）
          fitText(ctx, c, { ...cb, x: cb.x + off * 0.7, y: cb.y + off * 0.7 }, light, isCjk(c) ? 'heavy' : 'poppins')
        }
        fitText(ctx, c, cb, hi ? light : col, isCjk(c) ? 'heavy' : 'poppins')
        ctx.restore()
      }
    })
    ctx.restore()
  }

  // ── 右上 / 左下小字 + 右下撑满大字 ──
  {
    const f = intro(0.35, inSec * 0.7)
    if (f > 0.01) {
      ctx.save()
      ctx.globalAlpha = f
      const two = (b: Box, s: string, align: 'left' | 'right'): void => {
        const ls = s.split('|').map((x) => x.trim()).filter(Boolean).slice(0, 2)
        const lh = b.h / Math.max(2, ls.length)
        ls.forEach((ln, i) => fitText(ctx, ln, { x: b.x, y: b.y + i * lh + lh * 0.1, w: b.w, h: lh * 0.8 }, col, isCjk(ln) ? 'heavy' : 'poppins', align))
      }
      two(L.info, wstr(v, 'info', '多层版式 · 第 46 期|THIS IS A NEW PATHWAY'), land ? 'left' : 'right')
      two(L.note, wstr(v, 'note', '本期主题 · 色号研究|A NEW PATHWAY'), land ? 'right' : 'left')
      const foot = wstr(v, 'foot', '11.11-11.16').trim()
      if (foot) {
        const Fb = L.foot
        ctx.beginPath()
        ctx.rect(Fb.x - S * 0.02, Fb.y + Fb.h * (1 - f) - 2, Fb.w + S * 0.04, Fb.h * f + 4)
        ctx.clip()
        fillText(ctx, foot, Fb, col, { font: isCjk(foot) ? 'heavy' : 'poppins', maxStretch: 1.05, minSqueeze: 0.6, align: 'right' })
      }
      ctx.restore()
    }
  }
  ctx.restore()
}

export const EB3DRAFT_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-draft': withCards(paintDraft, { paper: '#0d2a6b', edge: '#cfe0ff', fg: '#eaf2ff', accent: '#7fb2ff', radius: 0 }, 'words')
}

/** 效果面板缩略图：方格纸 + 蓝框主画面（带构造线）+ 蓝色字幕条 + 洋红射线 + 粗蓝箭头 */
export function paintEb3DraftThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3DRAFT_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = GRID
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let x = 0; x <= W; x += W / 8) {
    ctx.moveTo(x, 0)
    ctx.lineTo(x, H)
  }
  for (let y = 0; y <= H; y += W / 8) {
    ctx.moveTo(0, y)
    ctx.lineTo(W, y)
  }
  ctx.stroke()
  rays(ctx, W * 0.24, H * 0.62, S * 0.3, 12, 1, 0, MAGENTA, Math.max(1, S * 0.012), S)
  const r: Box = { x: W * 0.42, y: H * 0.2, w: W * 0.48, h: H * 0.56 }
  guides(ctx, r, S * 0.08, mix(BLUE, PAPER, 0.35), Math.max(1, S * 0.01), Math.max(2, S * 0.035), 1)
  ctx.fillStyle = '#fff'
  ctx.fillRect(r.x, r.y, r.w, r.h)
  ctx.strokeStyle = BLUE
  ctx.lineWidth = Math.max(1, S * 0.02)
  ctx.strokeRect(r.x, r.y, r.w, r.h)
  ctx.fillStyle = BLUE
  ctx.fillRect(W * 0.1, H * 0.82, W * 0.8, H * 0.1)
  bigArrow(ctx, W * 0.1, H * 0.3, Math.PI / 4, S * 0.22, S * 0.05, BLUE)
  ctx.restore()
  return true
}
