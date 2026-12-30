/**
 * 同词快切片头（intro-match-cut）：聚焦一个词（例如「剪辑」），从一页页代码模拟出来的书页、报纸、网页、搜索结果、
 * 聊天记录……里把带这个词的那一页「截」出来，每一页里的这个词都叠在画面同一个位置、同一个大小，
 * 页面越切越快，镜头一路缓缓推近，最后只留下这个词（或停在最后一页 / 冲进这个词闪白）。
 *
 * 每一页都是现画的矢量（不是截图）：排版时记下关键词那一块的位置，画的时候整页平移 / 缩放 / 微转，让它正好落在锚点上。
 * 一帧只画一页（看得见的那几行），页面排版按页缓存；时间轴（第几页从几秒开始）和 AI 工具配音效共用 schedule.ts。
 */
import type { MotionAssetDef } from '../../motion'
import { E, P, clamp, fam, hash, motion, rng, type Fam, type M } from '../kit'
import { drawFocusedPage, fontOf, hasPageAnchor, inkOf, pageText, lumaOf, syncFonts, textW, toneColor, type C, type View, type WordBox } from './layout'
import { markOver, markPlan, markUnder, type PageFit, type PageIn, type PageModel } from './pageKit'
import { bookPage, dictionaryPage, handPage, magazinePage, newspaperPage, paperPage, textbookPage } from './pagesPrint'
import { chatPage, codePage, ereaderPage, notesPage, searchPage, socialPage, webPage, wikiPage } from './pagesScreen'
import { articleParams, browserTitle, drawArticle } from './article'
import { articleLens } from './articleLens'
import { capturingPaint, paintSection, withPaintObjects } from '../../paintObjects'
import { drawArticleBrowser } from './articleBrowser'
import { makePool, type Pool } from './pool'
import {
  ARTICLE_MIXES,
  articleMix,
  pinnedMatchPage,
  MATCH_CUT_DEFAULTS,
  MATCH_CUT_END_BGS,
  MATCH_CUT_ENDINGS,
  MATCH_CUT_ID,
  MATCH_CUT_LOOKS,
  MATCH_CUT_MARKS,
  MATCH_CUT_MIXES,
  MATCH_CUT_RHYTHMS,
  matchCutPageAt,
  matchCutSequence,
  matchCutTimeline,
  type MatchCutTimeline
} from './schedule'

const BUILDERS: Record<string, (p: PageIn) => PageModel> = {
  book: bookPage,
  textbook: textbookPage,
  dictionary: dictionaryPage,
  newspaper: newspaperPage,
  magazine: magazinePage,
  paper: paperPage,
  handwritten: handPage,
  web: webPage,
  search: searchPage,
  wiki: wikiPage,
  chat: chatPage,
  social: socialPage,
  notes: notesPage,
  code: codePage,
  ereader: ereaderPage
}

const END_FONTS: Array<[Fam, string]> = [
  ['serif', '宋体'],
  ['sans', '黑体'],
  ['kai', '楷体'],
  ['round', '圆体']
]

const anim = <T extends { group: string }>(def: T): T => ({ ...def, group: 'anim' })

const DEFAULT_WORD = '剪辑'

// ── 排版缓存 ────────────────────────────────────────────────────────

/**
 * 取景（按短边 = 1 归一，和画布实际多大无关：预览和导出挑出来的是同一批页）。
 * 宽高比吸到常见画幅上（aspectOf），免得预览画布差一个像素就挑出不同的页。
 */
type Frame = { wn: number; hn: number; ax: number; ay: number; wordH: number; push: number; tilt: number; seed: number; D: number }

type State = { key: string; tl: MatchCutTimeline; seq: string[]; pool: Pool; frame: Frame; pages: Map<number, PageModel> }
let state: State | null = null
let measurer: C | null = null

/** 量字用的独立画布（不受正在画的那块画布的变换 / 状态影响） */
function measureCtx(fallback: C): C {
  if (!measurer && typeof document !== 'undefined') measurer = document.createElement('canvas').getContext('2d')
  return measurer ?? fallback
}

function listOf(raw: string, max: number, maxLen: number): string[] {
  return raw
    .split(/\s*(?:\||\n)\s*/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, max)
    .map((s) => (Array.from(s).length > maxLen ? Array.from(s).slice(0, maxLen).join('') : s))
}

/** 关键词：去掉空白，最多 16 个字 */
export function matchCutWord(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : ''
  const chars = Array.from(s || DEFAULT_WORD)
  return chars.slice(0, 16).join('')
}

/** 常见画幅：画布宽高比离它们不到 1.2% 就按它们算 */
const NICE_ASPECTS = [16 / 9, 9 / 16, 1, 4 / 3, 3 / 4, 4 / 5, 5 / 4, 3 / 2, 2 / 3, 2, 1 / 2, 21 / 9, 9 / 21]

/**
 * 取景用的宽高比。预览会把动效画在按屏幕缩小的画布上（宽高各自四舍五入，比例差一点点，比如 4:5 的 405×506），
 * 导出是全分辨率：都吸到同一个常见画幅上，两边挑出来的页才一模一样。不常见的比例取两位小数。
 */
function aspectOf(w: number, h: number): number {
  const a = w / Math.max(1, h)
  for (const n of NICE_ASPECTS) if (Math.abs(a / n - 1) < 0.012) return n
  return Math.round(a * 100) / 100
}

function frameOf(m: M): Frame {
  const a = aspectOf(m.w, m.h)
  const wn = a >= 1 ? a : 1
  const hn = a >= 1 ? 1 : 1 / a
  return {
    wn,
    hn,
    ax: wn / 2,
    ay: hn * clamp(m.n('wordY', 0.5), 0.15, 0.85),
    wordH: clamp(m.n('wordH', MATCH_CUT_DEFAULTS.wordH), 0.02, 0.4),
    push: clamp(m.n('push', 0.22), 0, 2),
    tilt: clamp(m.n('tilt', 1.2), 0, 20),
    seed: Math.round(m.n('seed', 1)),
    D: m.D
  }
}

function stateFor(m: M): State {
  const v = m.v
  const word = matchCutWord(v.word)
  const frame = frameOf(m)
  // 取景参数也在键里：挑哪一版页面要看这一页在画面里露出多大
  const keyParts = [word, v.lines, v.filler, v.definition, v.pinyin, v.en, v.kinds, v.mix, v.mark, v.look, v.accent, v.first, v.fastest, v.minPageSec, v.rhythm, v.ending, v.endSec, frame]
  const key = JSON.stringify(keyParts)
  if (state && state.key === key) return state
  const tl = matchCutTimeline(v, m.D)
  const seq = matchCutSequence(v, tl.starts.length)
  const pool = makePool(word, listOf(m.s('lines'), 40, 60), listOf(m.s('filler'), 160, 60), m.s('definition').trim())
  state = { key, tl, seq, pool, frame, pages: new Map() }
  return state
}

// ── 取景：每一页都要盖满画面 ────────────────────────────────────────

/** 关键词墨迹高（量不准时夹在 0.55–1.3 个字号之间） */
const inkH = (wb: WordBox): number => clamp(wb.asc + wb.desc, wb.em * 0.55, wb.em * 1.3)

/** 页面 → 屏幕的基础缩放：关键词墨迹高 = wordPx；太长的词（十几个字）收到画面宽的 86% */
function baseScale(wb: WordBox, wordPx: number, w: number): number {
  let s = wordPx / inkH(wb)
  if (wb.w * s > w * 0.86) s *= (w * 0.86) / (wb.w * s)
  return s
}

/** 每页随机的小倾角（第一页停得久，转得更少） */
const rotOf = (idx: number, seed: number, tiltDeg: number): number => ((hash(idx, seed) - 0.5) * 2 * tiltDeg * (idx === 0 ? 0.4 : 1) * Math.PI) / 180

/** 整段镜头缓推：t 秒时的放大倍数 */
const zoomAt = (t: number, D: number, push: number): number => 1 + push * E.ioSine(clamp(t / Math.max(0.01, D)))

/** 关键词墨迹的中心（对齐的就是这一点） */
const wordCenter = (wb: WordBox): [number, number] => [wb.x + wb.w / 2, wb.base - (wb.asc - wb.desc) / 2]

/**
 * 给排版的提示：画面在页面上露多大（以关键词墨迹高为 1），按这一页刚切进来、还没推近时算，
 * 倾角按最大的算（外接框变大一点）。只用来挑版式，最后以 missOf 的精确复核为准。
 */
function fitOf(fr: Frame, start: number): PageFit {
  const k = fr.wordH * zoomAt(start, fr.D, fr.push)
  const a = (fr.tilt * Math.PI) / 180
  const hw = fr.wn / 2 / k
  const up = fr.ay / k
  const down = (fr.hn - fr.ay) / k
  const sin = Math.abs(Math.sin(a))
  const cos = Math.cos(a)
  return { hw: hw * cos + Math.max(up, down) * sin, up: up * cos + hw * sin, down: down * cos + hw * sin }
}

/**
 * 这一页在它出现的那段时间里，画面有多少落在纸 / 屏幕外面（0 = 盖满）。
 * 按这一页最小的缩放算（刚切进来那一下的「顶」过去之后、镜头还没推近）：之后只会越推越近，盖满了就一直盖满。
 * 画面四个角反推到页面上取外接框，外接框在纸里面 ⇔ 四个角都在纸里面 ⇔ 整个画面都在纸上。
 */
function missOf(pg: PageModel, fr: Frame, idx: number, start: number): number {
  const wb = pg.word
  if (!wb) return 1
  const k = baseScale(wb, fr.wordH, fr.wn) * zoomAt(start, fr.D, fr.push)
  const [cx, cy] = wordCenter(wb)
  const v = viewOf(fr.wn, fr.hn, fr.ax, fr.ay, rotOf(idx, fr.seed, fr.tilt), k, cx, cy)
  const sh = pg.sheet
  const x1 = sh.x + sh.w
  const y1 = sh.y + sh.h
  // 四周各留 1.5%：实际画布的比例和吸附后的常见画幅差一点点（≤ 1.2%）时也不会在边上露一条缝
  const mx = (v.x1 - v.x0) * 0.015
  const my = (v.y1 - v.y0) * 0.015
  if (v.x0 - mx >= sh.x && v.y0 - my >= sh.y && v.x1 + mx <= x1 && v.y1 + my <= y1) return 0
  const ix = Math.max(0, Math.min(v.x1, x1) - Math.max(v.x0, sh.x))
  const iy = Math.max(0, Math.min(v.y1, y1) - Math.max(v.y0, sh.y))
  const area = Math.max(1e-6, (v.x1 - v.x0) * (v.y1 - v.y0))
  return Math.max(1e-6, 1 - (ix * iy) / area)
}

/** 简单的兜底页（某一页怎么都排不进关键词时）：一张纸，正中一行带关键词的话 */
function cardPage(p: PageIn): PageModel {
  const font = fontOf(48, 500, fam('serif'))
  const text = p.pool.statement(p.R)
  const at = Math.max(0, text.indexOf(p.word))
  const before = text.slice(0, at)
  const wb = textW(p.c, font, before)
  const ww = textW(p.c, font, p.word)
  const total = textW(p.c, font, text)
  const x0 = 600 - total / 2
  const ink = inkOf(p.c, font, p.word, 48)
  const word: WordBox = { x: x0 + wb, base: 420, w: ww, asc: ink.asc, desc: ink.desc, em: 48 }
  const paper = toneColor(p.look, '#F5F1E8')
  return {
    kind: 'card',
    word,
    sheet: { x: 0, y: 0, w: 1200, h: 800 },
    under: paper,
    dark: false,
    draw(cc) {
      cc.fillStyle = paper
      cc.fillRect(0, 0, 1200, 800)
      cc.font = font
      cc.fillStyle = toneColor(p.look, '#222')
      cc.textAlign = 'left'
      cc.textBaseline = 'alphabetic'
      if (hasPageAnchor(cc)) {
        if (before) cc.fillText(before, x0, 420)
        pageText(cc, p.word, x0 + wb, 420)
        const after = text.slice(at + p.word.length)
        if (after) cc.fillText(after, x0 + wb + ww, 420)
      } else cc.fillText(text, x0, 420)
    }
  }
}

/** 同一种页面最多排几版（每版换一个随机数：版式、关键词落在哪一行哪个字都会变） */
const TRIES = 8

function pageOf(st: State, m: M, i: number): PageModel {
  const hit = st.pages.get(i)
  if (hit) return hit
  const kind = st.seq[i] ?? 'book'
  const fr = st.frame
  const start = st.tl.starts[i] ?? 0
  const base = {
    kind,
    i,
    pool: st.pool,
    word: st.pool.word,
    look: m.s('look', 'natural'),
    mark: m.s('mark', 'auto'),
    accent: m.col('accent', '#FFD84A'),
    extra: { pinyin: m.s('pinyin').trim(), en: m.s('en').trim(), title: m.s('title').trim() },
    fit: fitOf(fr, start),
    c: measureCtx(m.c)
  }
  const pick: { page: PageModel | null; miss: number } = { page: null, miss: Infinity }
  const attempt = (k: string, n: number): void => {
    const R = rng(fr.seed * 1009 + i * 7919 + n * 104729)
    try {
      const made = (BUILDERS[k] ?? bookPage)({ ...base, kind: k, R })
      if (!made.word || made.word.w <= 0) return
      const miss = missOf(made, fr, i, start)
      if (miss < pick.miss) {
        pick.page = made
        pick.miss = miss
      }
    } catch {
      // 这一版排不出来：换个随机数再排
    }
  }
  // 关键词离纸边太近（画面会露出纸外面）就换个随机数重排，直到整个画面都落在纸 / 屏幕上；
  // 排了 TRIES 版都盖不满，用露得最少的那版（外面铺的是垫在下面的纸 / 界面底色，不会是黑的）。
  for (let n = 0; n < TRIES && pick.miss > 0; n += 1) attempt(kind, n)
  // 这种页面怎么都排不进关键词：换书页，再不行用兜底卡片
  for (let n = TRIES; n < TRIES + 2 && !pick.page; n += 1) attempt('book', n)
  const page = pick.page ?? cardPage({ ...base, R: rng(fr.seed + i) })
  if (st.pages.size > 160) st.pages.clear()
  st.pages.set(i, page)
  return page
}

/**
 * 顺手把后面几页先排好（每帧最多花 8ms）：前面慢的那几刀一页停好几帧，有空；
 * 到了一帧一页的最快段，页面早就排好了，只剩画。排版按页确定，先排后排结果一样。
 */
function prefetch(st: State, m: M, idx: number): void {
  if (typeof performance === 'undefined') return
  const t0 = performance.now()
  for (let j = idx + 1; j < Math.min(st.seq.length, idx + 10); j += 1) {
    if (st.pages.has(j)) continue
    pageOf(st, m, j)
    if (performance.now() - t0 > 8) break
  }
}

// ── 每帧 ────────────────────────────────────────────────────────────

/** 屏幕四个角反推到页面坐标（转了个小角度，取外接框）：只画落在这里面的行 */
function viewOf(w: number, h: number, ax: number, ay: number, rot: number, s: number, cx: number, cy: number): View {
  const cos = Math.cos(-rot)
  const sin = Math.sin(-rot)
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const [sx, sy] of [
    [0, 0],
    [w, 0],
    [0, h],
    [w, h]
  ]) {
    const dx = sx - ax
    const dy = sy - ay
    const px = (dx * cos - dy * sin) / s + cx
    const py = (dx * sin + dy * cos) / s + cy
    x0 = Math.min(x0, px)
    y0 = Math.min(y0, py)
    x1 = Math.max(x1, px)
    y1 = Math.max(y1, py)
  }
  return { x0, y0, x1, y1 }
}

let grainTile: HTMLCanvasElement | null = null
const grainPats = new WeakMap<C, CanvasPattern>()

function grainPattern(c: C): CanvasPattern | null {
  const hit = grainPats.get(c)
  if (hit) return hit
  if (typeof document === 'undefined') return null
  if (!grainTile) {
    grainTile = document.createElement('canvas')
    grainTile.width = 256
    grainTile.height = 256
    const g = grainTile.getContext('2d')
    if (!g) return null
    const img = g.createImageData(256, 256)
    const R = rng(4242)
    for (let i = 0; i < img.data.length; i += 4) {
      const n = R()
      const light = n > 0.5
      const v = light ? 255 : 0
      img.data[i] = v
      img.data[i + 1] = v
      img.data[i + 2] = v
      img.data[i + 3] = Math.round(Math.abs(n - 0.5) * 2 * 46)
    }
    g.putImageData(img, 0, 0)
  }
  const pat = c.createPattern(grainTile, 'repeat')
  if (pat) grainPats.set(c, pat)
  return pat
}

/** 四周压暗（聚光在关键词上）+ 胶片颗粒 */
function post(m: M, ax: number, ay: number, wordW: number, dim: number, grain: number): void {
  const { c, w, h, S, t } = m
  if (dim > 0.001) {
    const r0 = Math.max(wordW * 0.62, S * 0.14)
    const r1 = Math.hypot(w, h) * 0.62
    const g = c.createRadialGradient(ax, ay, r0, ax, ay, r1)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(0.55, `rgba(0,0,0,${(dim * 0.42).toFixed(3)})`)
    g.addColorStop(1, `rgba(0,0,0,${(dim * 0.88).toFixed(3)})`)
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
  }
  if (grain > 0.001) {
    const pat = grainPattern(c)
    if (pat) {
      const f = Math.floor(t * 30)
      c.save()
      c.globalAlpha *= clamp(grain)
      c.translate(Math.floor(hash(f, 1) * 256), Math.floor(hash(f, 2) * 256))
      c.fillStyle = pat
      c.fillRect(-256, -256, w + 512, h + 512)
      c.restore()
    }
  }
}

function endBgColor(m: M): string {
  const bg = m.s('endBg', 'paper')
  if (bg === 'black') return '#0C0C0E'
  if (bg === 'accent') return m.col('accent', '#FFD84A')
  return toneColor(m.s('look', 'natural'), '#F2EEE6')
}

/** 结尾：页面都撤掉，只剩这个词（同一个位置、同一个大小接上，再轻轻顶一下），下面一行小标题 */
function drawEnding(m: M, st: State, ax: number, ay: number, wordPx: number, zoom: number): void {
  const { c, w, h, t, S } = m
  const tl = st.tl
  const dt = t - tl.cutEnd
  const bg = endBgColor(m)
  const dark = lumaOf(bg) < 0.45
  c.fillStyle = bg
  c.fillRect(0, 0, w, h)
  const vg = c.createRadialGradient(ax, ay, S * 0.2, ax, ay, Math.hypot(w, h) * 0.65)
  vg.addColorStop(0, 'rgba(0,0,0,0)')
  vg.addColorStop(1, dark ? 'rgba(0,0,0,0.55)' : toneColor(m.s('look', 'natural'), 'rgba(60,45,30,0.16)'))
  c.fillStyle = vg
  c.fillRect(0, 0, w, h)
  const word = st.pool.word
  const kind = (END_FONTS.find(([k]) => k === m.s('endFont', 'serif'))?.[0] ?? 'serif') as Fam
  const em = 100
  const font = fontOf(em, 800, fam(kind))
  const mc = measureCtx(c)
  const ink = inkOf(mc, font, word, em)
  const ww = textW(mc, font, word)
  const href = clamp(ink.asc + ink.desc, em * 0.55, em * 1.3)
  let k = (wordPx / href) * zoom
  if (ww * k > w * 0.86) k *= (w * 0.86) / (ww * k)
  // 切到结尾那一下先大一点再落回（和重音一起），之后慢慢再放大一点点
  const endDur = Math.max(0.2, m.D - tl.cutEnd)
  const pop = (1 + 0.08 * (1 - E.out3(clamp(dt / 0.24)))) * (1 + 0.06 * E.outSine(clamp(dt / endDur)))
  const accent = m.col('accent', '#FFD84A')
  const markRaw = m.s('mark', 'auto')
  const style = markRaw === 'auto' ? 'marker' : markRaw
  const box: WordBox = { x: -ww / 2, base: (ink.asc - ink.desc) / 2, w: ww, asc: ink.asc, desc: ink.desc, em }
  const plan = markPlan({ mark: style }, style, dark)
  const sweep = E.out3(clamp((dt - 0.06) / 0.32))
  const inkColor = style === 'ink' ? (dark ? '#FF8A65' : '#D23A2E') : dark ? '#F4F1EA' : '#151515'
  c.save()
  c.translate(ax, ay)
  c.scale(k * pop, k * pop)
  if (style === 'marker' && bg !== accent) markUnder(c, plan, box, accent, false, 3.1, sweep)
  c.font = font
  c.textAlign = 'left'
  c.textBaseline = 'alphabetic'
  // 荧光笔压在黑底上：字换深色才看得清（划过去的那一段）
  c.fillStyle = style === 'marker' && dark && sweep > 0.5 ? '#151515' : inkColor
  c.fillText(word, box.x, box.base)
  if (style !== 'marker') markOver(c, plan, box, accent, dark, 3.1, sweep)
  c.restore()
  const title = m.s('title').trim()
  if (title) {
    const a = E.out2(clamp((dt - 0.18) / 0.3))
    if (a > 0.01) {
      const size = Math.max(12, wordPx * zoom * 0.3)
      c.save()
      c.globalAlpha *= a
      c.font = fontOf(size, 500, fam('sans'))
      c.fillStyle = dark ? 'rgba(244,241,234,0.82)' : 'rgba(21,21,21,0.72)'
      c.textAlign = 'center'
      c.textBaseline = 'alphabetic'
      const ls = c as C & { letterSpacing?: string }
      if (typeof ls.letterSpacing === 'string') ls.letterSpacing = `${(size * 0.18).toFixed(2)}px`
      c.fillText(title, ax, ay + (wordPx * zoom * pop) / 2 + size * 2.1 + (1 - a) * size * 0.6)
      if (typeof ls.letterSpacing === 'string') ls.letterSpacing = '0px'
      c.restore()
    }
  }
}

function drawMatchCut(m: M): void {
  const { c, w, h, t, D, S } = m
  if (syncFonts()) state = null
  const st = stateFor(m)
  const tl = st.tl
  const ax = w / 2
  const ay = h * clamp(m.n('wordY', 0.5), 0.15, 0.85)
  const wordPx = clamp(m.n('wordH', MATCH_CUT_DEFAULTS.wordH), 0.02, 0.4) * S
  const zoom = zoomAt(t, D, st.frame.push)
  const pinned = pinnedMatchPage(m.v)
  const idx = pinned === undefined ? matchCutPageAt(tl, t) : Math.min(pinned, tl.starts.length - 1)
  c.save()
  c.globalCompositeOperation = 'source-over'
  if (idx >= 0 && articleMix(m.v)) {
    const web = m.s('mix') === 'browser'
    const tilt = rotOf(idx, st.frame.seed, st.frame.tilt) * (web ? 0.24 : 1)
    const span = articleLens(m, page =>
      drawArticle(page, st.pool, idx, tl, zoomAt(page.t, D, st.frame.push), tilt))
    const finish = (view: M) => {
      post(view, ax, ay, span, clamp(m.n('dim', 0.45)) * (web ? 0.55 : 1), clamp(m.n('grain', 0.3)) * (web ? 0.18 : 1))
      if (web) drawArticleBrowser(view, idx, st.pool.word, browserTitle(view, st.pool, idx))
    }
    if (pinned === undefined) finish(m)
    else withPaintObjects(c, m.v, (ctx, at) =>
      paintSection(ctx, { id:'mcpost', name:'镜头与界面' }, dest =>
        finish({ ...m, c:dest, t:at ?? t, p:(at ?? t) / D })), t)
    c.restore()
    return
  }
  if (idx < 0) {
    drawEnding(m, st, ax, ay, wordPx, zoom)
    post(m, ax, ay, w * 0.3, clamp(m.n('dim', 0.45)) * 0.35, clamp(m.n('grain', 0.3)))
    c.restore()
    return
  }
  const pg = pageOf(st, m, idx)
  const wb = pg.word as WordBox
  const s = baseScale(wb, wordPx, w)
  const rot = rotOf(idx, st.frame.seed, st.frame.tilt)
  const start = tl.starts[idx] ?? 0
  const end = tl.starts[idx + 1] ?? tl.cutEnd
  const dur = end - start
  // 停得够久的页（慢的那几刀）切进来时轻轻顶一下，像镜头被拍了一下
  const punch = dur > 0.09 ? 1 + 0.035 * (1 - E.out3(clamp((t - start) / 0.14))) : 1
  let zoomEnd = 1
  let flash = 0
  if (tl.ending === 'zoom' && t >= tl.cutEnd) {
    const u = clamp((t - tl.cutEnd) / Math.max(0.05, D - tl.cutEnd))
    zoomEnd = 1 + 13 * E.in4(u)
    flash = E.in2(clamp((u - 0.7) / 0.3))
  }
  const k = s * zoom * punch * zoomEnd
  const [cx, cy] = wordCenter(wb)
  // 纸 / 屏幕外面：垫着的另一页 / 界面底色（挑页时已经让画面整个落在纸上，这一层几乎露不出来）
  c.fillStyle = pg.under
  c.fillRect(0, 0, w, h)
  c.save()
  c.translate(ax, ay)
  c.rotate(rot)
  c.scale(k, k)
  c.translate(-cx, -cy)
  const view = viewOf(w, h, ax, ay, rot, k, cx, cy)
  // The push-in changes the viewport but should never renumber a text run.
  // Keep row culling fixed for the whole page. Background geometry still uses
  // the actual, animated viewport.
  const layered = pinned !== undefined && capturingPaint(c)
  if (layered) view.rows = viewOf(w, h, ax, ay, rot, s, cx, cy)
  // 第一页停得最久：标记是一笔划上去的；后面的页一出来就标好了
  const phase = idx === 0 && dur > 0.2 ? E.out3(clamp((t - 0.05) / Math.min(0.3, dur * 0.6))) : 1
  if (layered) drawFocusedPage(c, wb, () => pg.draw(c, view, k, phase))
  else pg.draw(c, view, k, phase)
  c.restore()
  prefetch(st, m, idx)
  post(m, ax, ay, wb.w * k, clamp(m.n('dim', 0.45)), clamp(m.n('grain', 0.3)))
  if (flash > 0.001) {
    c.fillStyle = `rgba(255,255,255,${flash.toFixed(3)})`
    c.fillRect(0, 0, w, h)
  }
  c.restore()
}

export const MATCH_CUT: MotionAssetDef[] = [
  motion({
    id: MATCH_CUT_ID,
    name: '同词快切片头',
    cat: 'title',
    sec: MATCH_CUT_DEFAULTS.sec,
    build: 0.3,
    exitMode: 'self',
    note:
      '文章可选报刊特写、杂志批注、暗房检索、浏览器文章，支持鱼眼与边缘虚化。片头：聚焦一个词（例如「剪辑」），从一页页书、报纸、杂志、词典、论文、手写笔记、网页、搜索结果、百科、聊天记录、社交动态、备忘录、代码里截出带这个词的那一页，' +
      '每一页里的这个词都叠在画面同一个位置、同一个大小，页面越切越快、镜头缓缓推近，结尾可停在最后一页或单独收字。全是代码画的，不是真截图。整屏不透明，放在正片前面当片头',
    params: [
      // 关键词是这个片头的内容本身：和默认值一样也要存进工程（omitDefault），以后默认词变了老工程不跟着变
      { ...P.text('word', '聚焦的词', DEFAULT_WORD), omitDefault: true },
      P.text('lines', '带这个词的句子（| 分隔，不填用内置句式）', ''),
      { ...P.text('title', '结尾小标题（只留下这个词时显示在下面）', ''), when: [{ key: 'ending', is: ['word'] }] },
      { ...P.text('definition', '词典页的释义（不填用通用说明）', ''), when: [{ key: 'mix', not: ARTICLE_MIXES }] },
      { ...P.text('pinyin', '拼音（词典页）', ''), when: [{ key: 'mix', not: ARTICLE_MIXES }] },
      { ...P.text('en', '外文名（百科 / 词典页）', ''), when: [{ key: 'mix', not: ARTICLE_MIXES }] },
      { key: 'filler', label: '页面上的其它文字（口播原话，| 分隔）', type: 'text', group: 'text', default: '', hidden: true },
      { key: 'kinds', label: '只用这几种页面（| 分隔的 id）', type: 'text', group: 'look', default: '', hidden: true },
      P.pick('mix', '页面来源', 'all', MATCH_CUT_MIXES),
      ...articleParams,
      P.pick('mark', '关键词标记', 'auto', MATCH_CUT_MARKS),
      P.accent('#FFD84A', '荧光笔颜色'),
      P.pick('look', '调色', 'natural', MATCH_CUT_LOOKS),
      P.num('wordH', '关键词大小（占短边）', MATCH_CUT_DEFAULTS.wordH, 0.04, 0.3, 0.005),
      P.num('wordY', '关键词纵向位置', 0.5, 0.2, 0.8, 0.01),
      P.num('dim', '四周压暗', 0.45, 0, 1, 0.01),
      P.num('grain', '胶片颗粒', 0.3, 0, 1, 0.01),
      P.num('tilt', '每页随机倾斜', 1.2, 0, 8, 0.1, '°'),
      P.num('seed', '随机种子（换一批页面）', 1, 1, 999, 1),
      anim(P.pick('rhythm', '切换节奏', 'accel', MATCH_CUT_RHYTHMS)),
      P.num('first', '第一页停留', MATCH_CUT_DEFAULTS.first, 0.05, 1.5, 0.01, '秒', 'anim'),
      { ...P.num('fastest', '最快一页', MATCH_CUT_DEFAULTS.fastest, 0.02, 0.3, 0.002, '秒', 'anim'), when: [{ key: 'rhythm', not: ['steady'] }] },
      P.num('push', '镜头推近', 0.22, 0, 1, 0.01, undefined, 'anim'),
      anim(P.pick('ending', '结尾', 'word', MATCH_CUT_ENDINGS)),
      P.num('endSec', '结尾停留', MATCH_CUT_DEFAULTS.endSec, 0, 4, 0.05, '秒', 'anim'),
      { ...P.pick('endBg', '结尾底色', 'paper', MATCH_CUT_END_BGS), when: [{ key: 'ending', is: ['word'] }] },
      { ...P.pick('endFont', '结尾字体', 'serif', END_FONTS), when: [{ key: 'ending', is: ['word'] }] }
    ],
    draw: drawMatchCut
  })
]

export { MATCH_CUT_ID }
export { MATCH_CUT_LOOKS, MATCH_CUT_MARKS, MATCH_CUT_MIXES, MATCH_CUT_RHYTHMS, MATCH_CUT_ENDINGS, MATCH_CUT_END_BGS }
