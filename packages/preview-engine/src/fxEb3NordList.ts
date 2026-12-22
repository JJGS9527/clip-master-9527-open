/**
 * 视频效果「多层版式」：第四十二种剪辑风格「红色名单」（fx-eb3-nord-list），霓虹海报九色系列的正红。
 *
 * 黑底 + 正红（参考图二月那张：名字一行行叠排，有的是红块黑字）：
 * - 顶上一块红色色块，黑色窄粗字标题撑满；最下面一行撑满的红色大字，上面一行小号信息字。
 * - 主画面在左边一条竖长矩形里（约屏宽 46%、屏高 60%，细红框 + 左上角小标签），按脸取景，不抠像。
 * - 右边一栏是一份不停往上滚的「名单」：每说一句字幕，它作为新的一行从栏底下推上来，
 *   成为**红底黑字的高亮行**，停在栏的中间偏下；之前的句子被往上推一行，变成黑底红字、字号变小、越往上越暗。
 *   还没说到那么多句时，名单上面用 names 参数里的名字垫着（一样的排法）。名单里的字都撑满行宽。
 * - 重点词：整屏红光一闪，一个巨大的红色空心描边大字横跨整屏（叠在一切上面，放在脸下方），停 hold 秒。
 * - 讲到素材：左边竖长框像百叶窗一样（竖向 5 条依次翻转）换成素材，讲完翻回主画面。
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
  activeAt,
  autoLines,
  backOut,
  drawCover,
  drawFace,
  faceYOf,
  fillText,
  hold3,
  inSecOf,
  infoText,
  isCjk,
  lerp,
  matSpans,
  outCubic,
  smooth,
  subOf,
  tag,
  wordSpans,
  type NordTools,
  type Span,
  type Word
} from './fxEb3Nord'

export const EB3NLIST_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-nord-list',
    name: '红色名单（整片：黑底正红海报；左边竖长框主画面，右边一份往上滚的名单，每句字幕推上来成为红底黑字高亮行，旧句子变小变暗；重点词出现时底部月份大字往上翻走，换成红色空心的重点词；素材像百叶窗一样翻进左边框。加在口播片段上）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '顶上红块里的标题', '今晚的名单'),
      T('foot', '最下面一行撑满的红色大字', 'FEBRUAR'),
      T('kicker', '主画面左上角小标签', 'LIVE · 02.14'),
      T('names', '名单里垫底的名字（句子还不够多时先用这些填满，用 | 分隔）', 'NORDSTERN|开场嘉宾|LATE NIGHT|B2B SET|本期好物|MAIN FLOOR|CLOSING|WARM UP'),
      T('words', '重点词（「秒 文字」用 | 分隔，底部大字翻走换成红色空心的它，停 hold 秒；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      C('color', '主色', NORD.red),
      R('faceY', '主画面里脸的高度位置（× 框高）', 'transform', 0.2, 0.6, 0.01, 0.34),
      // 只在选了字幕动画时把正在说的字幕画进最新那一行（参数体检 12-01：画法里 subs 只管 trySubFx 那一处）
      { ...B('subs', '收时间线上的字幕（变成右边名单里的一行行）', 'look', true), when: [{ key: 'subFx', not: ['native'] }] },
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（按素材起点像百叶窗一样翻进左边框）`)),
      sec(R('hold', '一张素材 / 一个重点词停多久', 'anim', 0.8, 12, 0.01, 3)),
      sec(R('push', '名单往上推一行用时', 'anim', 0.15, 1.2, 0.01, 0.45)),
      sec(R('flip', '百叶窗翻一次用时', 'anim', 0.3, 2, 0.01, 0.7)),
      sec(R('inSec', '开场用时', 'anim', 0.2, 2, 0.01, 0.8))
    ]
  }
]

export const EB3NLIST_IDS: ReadonlySet<string> = new Set(EB3NLIST_EFFECT_ASSETS.map((item) => item.id))

/** 主画面内容的切换点：k = -1 主画面，k ≥ 0 第 k 张素材 */
type Ev = { t: number; k: number }
function evsOf(mats: Span[]): Ev[] {
  const out: Ev[] = [{ t: -Infinity, k: -1 }]
  mats.forEach((m, i) => {
    out.push({ t: m.a, k: i })
    const nx = mats[i + 1]
    if (!nx || nx.a > m.b + 0.05) out.push({ t: m.b, k: -1 })
  })
  return out
}
function stateAt(evs: Ev[], t: number): { cur: number; prev: number; since: number } {
  let i = 0
  while (i + 1 < evs.length && evs[i + 1].t <= t) i += 1
  return { cur: evs[i].k, prev: i > 0 ? evs[i - 1].k : evs[i].k, since: t - evs[i].t }
}

/** 空心撑满字：和 fillText 一样横竖分开缩放塞满 b，只描边（线宽按缩放折回，粗细大致均匀） */
function strokeText(ctx: Ctx, text: string, b: Box, color: string, lw: number, o: { maxStretch?: number; minSqueeze?: number } = {}): void {
  if (!text || b.w < 3 || b.h < 3) return
  const font = isCjk(text) ? 'heavy' : 'anton'
  const F = 100
  ctx.save()
  ctx.font = effectFont(font, F)
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  const m = ctx.measureText(text)
  const asc = m.actualBoundingBoxAscent || F * 0.78
  const desc = m.actualBoundingBoxDescent || F * 0.1
  const left = m.actualBoundingBoxLeft || 0
  const inkW = (m.actualBoundingBoxRight || m.width) + left
  const ky = b.h / Math.max(1, asc + desc)
  const kx = clamp(b.w / Math.max(1, inkW), ky * (o.minSqueeze ?? 0.45), ky * (o.maxStretch ?? 1.6))
  const w = inkW * kx
  ctx.translate(b.x + (b.w - w) / 2 + left * kx, b.y + asc * ky)
  ctx.scale(kx, ky)
  ctx.lineWidth = lw / Math.sqrt(kx * ky)
  ctx.lineJoin = 'round'
  ctx.strokeStyle = color
  ctx.strokeText(text, 0, 0)
  ctx.restore()
}

type Lay = { title: Box; info0: Box; main: Box; list: Box; info: Box; foot: Box; word: Box }

function layoutOf(W: number, H: number, land: boolean): Lay {
  if (!land) {
    const m = W * 0.04
    const main: Box = { x: m, y: H * 0.165, w: W * 0.46, h: H * 0.6 }
    const lx = main.x + main.w + W * 0.03
    return {
      title: { x: m, y: H * 0.04, w: W - m * 2, h: H * 0.085 },
      info0: { x: m, y: H * 0.133, w: W - m * 2, h: H * 0.016 },
      main,
      list: { x: lx, y: main.y, w: W - m - lx, h: main.h },
      info: { x: m, y: H * 0.79, w: W - m * 2, h: H * 0.03 },
      foot: { x: m, y: H * 0.835, w: W - m * 2, h: H * 0.13 },
      word: { x: W * 0.02, y: H * 0.54, w: W * 0.96, h: H * 0.26 }
    }
  }
  const m = W * 0.035
  const main: Box = { x: m, y: H * 0.2, w: W * 0.3, h: H * 0.62 }
  const lx = main.x + main.w + W * 0.03
  return {
    title: { x: m, y: H * 0.045, w: W * 0.62, h: H * 0.12 },
    info0: { x: m + W * 0.64, y: H * 0.06, w: W - m * 2 - W * 0.64, h: H * 0.09 },
    main,
    list: { x: lx, y: main.y, w: W - m - lx, h: main.h },
    info: { x: m, y: H * 0.84, w: W * 0.5, h: H * 0.03 },
    foot: { x: m + W * 0.52, y: H * 0.84, w: W - m * 2 - W * 0.52, h: H * 0.12 },
    word: { x: W * 0.03, y: H * 0.5, w: W * 0.94, h: H * 0.34 }
  }
}

/** 每个效果条说过的句子（按出现顺序）；往回拖时间轴会把「还没说到」的句子去掉 */
const histMemo = new Map<string, Array<{ text: string; start: number }>>()

type Row = { text: string; no: string }

function paintList(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: NordTools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb3-nord-list', work)
  if (!snap || typeof document === 'undefined') return
  const col = wstr(v, 'color', NORD.red) || NORD.red
  const ink = NORD.black
  const hold = hold3(v)
  const inSec = inSecOf(v)
  const push = clamp(wnum(v, 'push', 0.45), 0.1, 3)
  const flip = clamp(wnum(v, 'flip', 0.7), 0.2, 4)
  const fy = faceYOf(v)
  const L = layoutOf(W, H, land)
  const lw = Math.max(1.5, S * 0.003)
  const intro = (d: number, len = inSec): number => outCubic(clamp01((t - d) / len))
  // 弹信息卡时：左边竖长框的上半截让出来（框往下缩），名单上面的旧行也收掉，卡片放进这一整条横带（不压脸、不压高亮行字幕）
  const CUT = 0.45
  const cardK = smooth(clamp01(wnum(v, '__cardK', 0)))
  const cut = L.main.h * CUT * cardK
  if (cardK > 0) L.main = { ...L.main, y: L.main.y + cut, h: L.main.h - cut }
  {
    const m0 = layoutOf(W, H, land).main
    v.__cardSlot = `${m0.x},${m0.y},${W - m0.x * 2},${Math.max(10, m0.h * CUT - S * 0.02)}`
  }
  const mats = matSpans(v, tools, hold)
  const words = wordSpans(v, hold)
  const st = stateAt(evsOf(mats), t)

  // ── 名单：说过的句子（新的在前）+ 垫底名字 ──
  const sub = subOf(v, item, t)
  const mk = `${item.clipId ?? '?'}|${item.id}`
  let hist = histMemo.get(mk)
  if (!hist) {
    if (histMemo.size > 64) histMemo.clear()
    hist = []
    histMemo.set(mk, hist)
  }
  while (hist.length && hist[hist.length - 1].start > t + 1e-3) hist.pop()
  if (sub.plain) {
    const last = hist[hist.length - 1]
    if (!last || last.text !== sub.plain) hist.push({ text: sub.plain, start: t - sub.at })
    if (hist.length > 40) hist.splice(0, hist.length - 40)
  }
  const names = wstr(v, 'names', '')
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean)
  const NROW = 14
  const rows: Row[] = []
  for (let i = hist.length - 1; i >= 0 && rows.length < NROW; i -= 1) rows.push({ text: hist[i].text, no: String(i + 1).padStart(2, '0') })
  for (let i = 0; rows.length < NROW; i += 1) rows.push({ text: names.length ? names[i % names.length] : wstr(v, 'title', ''), no: '··' })
  const age = hist.length ? t - hist[hist.length - 1].start : 99
  const u = backOut(clamp01(age / push), 0.9)

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = ink
  ctx.fillRect(0, 0, W, H)

  // ── 顶上红色标题块（从左往右擦出来） ──
  {
    const k = intro(0, inSec * 0.6)
    const Tt = L.title
    ctx.save()
    ctx.beginPath()
    ctx.rect(Tt.x, Tt.y, Tt.w * k, Tt.h)
    ctx.clip()
    ctx.fillStyle = col
    ctx.fillRect(Tt.x, Tt.y, Tt.w, Tt.h)
    const pad = Tt.h * 0.12
    fillText(ctx, wstr(v, 'title', '今晚的名单').trim(), { x: Tt.x + pad, y: Tt.y + pad, w: Tt.w - pad * 2, h: Tt.h - pad * 2 }, ink, { maxStretch: 1.5 })
    ctx.restore()
    if (k > 0.3) infoText(ctx, L.info0, col, 42, land ? 3 : 1, `LINE-UP · ${String(hist.length).padStart(2, '0')} NAMES · DOORS 23:00 · NORD SERIES`)
  }

  // ── 左边竖长框：主画面 / 素材，百叶窗换 ──
  const M = L.main
  const drawContent = (k: number): void => {
    if (k < 0) {
      drawFace(ctx, snap, item, box, M, fy)
      return
    }
    const p = mats[k]?.pict
    if (p) drawCover(ctx, p, M)
    // 素材画面还拿不到（片段刚开始那一两帧）时先垫主画面
    else if (mats[k]) drawFace(ctx, snap, item, box, M, fy)
    else {
      ctx.fillStyle = ink
      ctx.fillRect(M.x, M.y, M.w, M.h)
      ctx.strokeStyle = col
      ctx.lineWidth = lw
      ctx.beginPath()
      for (let y = 0; y < M.h; y += S * 0.025) {
        ctx.moveTo(M.x, M.y + y)
        ctx.lineTo(M.x + M.w, M.y + y)
      }
      ctx.stroke()
      fillText(ctx, String(k + 1).padStart(2, '0'), { x: M.x + M.w * 0.2, y: M.y + M.h * 0.38, w: M.w * 0.6, h: M.h * 0.24 }, col)
    }
  }
  {
    const k = intro(0.1, inSec * 0.7)
    const hh = M.h * k
    ctx.save()
    ctx.beginPath()
    ctx.rect(M.x, M.y + (M.h - hh) / 2, M.w, hh)
    ctx.clip()
    const n = 5
    const stag = 0.12
    const flipping = st.since < flip && st.prev !== st.cur
    if (!flipping) drawContent(st.cur)
    else {
      const sw = M.w / n
      for (let i = 0; i < n; i += 1) {
        const pi = clamp01((st.since / flip - i * stag) / (1 - (n - 1) * stag))
        const c = Math.cos(smooth(pi) * Math.PI)
        const sx = Math.max(0.001, Math.abs(c))
        const cx = M.x + sw * (i + 0.5)
        ctx.save()
        ctx.beginPath()
        ctx.rect(cx - (sw / 2) * sx, M.y, sw * sx, M.h)
        ctx.clip()
        ctx.translate(cx, 0)
        ctx.scale(sx, 1)
        ctx.translate(-cx, 0)
        drawContent(c >= 0 ? st.prev : st.cur)
        ctx.restore()
        // 翻到侧面时压暗 + 一道红边
        if (sx < 0.999) {
          ctx.fillStyle = `rgba(11,11,12,${((1 - sx) * 0.7).toFixed(3)})`
          ctx.fillRect(cx - (sw / 2) * sx, M.y, sw * sx, M.h)
          ctx.fillStyle = col
          ctx.fillRect(cx - (sw / 2) * sx - lw / 2, M.y, lw, M.h)
          ctx.fillRect(cx + (sw / 2) * sx - lw / 2, M.y, lw, M.h)
        }
      }
    }
    ctx.restore()
    if (hh > 2) {
      ctx.strokeStyle = col
      ctx.lineWidth = lw
      ctx.strokeRect(M.x, M.y + (M.h - hh) / 2, M.w, hh)
    }
    const kick = wstr(v, 'kicker', '').trim()
    if (kick && k > 0.9) tag(ctx, M.x + lw * 2, M.y + lw * 2, S * 0.026, kick, col, ink)
    if (k > 0.9 && st.cur >= 0) tag(ctx, M.x + lw * 2, M.y + M.h - S * 0.026 - lw * 2, S * 0.026, `CLIP ${String(st.cur + 1).padStart(2, '0')}/${String(mats.length).padStart(2, '0')}`, col, ink)
  }

  // ── 右边名单 ──
  {
    const Cb = L.list
    const k = intro(0.25, inSec * 0.8)
    const headH = Cb.h * 0.04
    // 栏头：小号红字 + 一道红线（弹卡片时跟着主画面框一起下移 cut，上面的旧行收掉；行的位置不变）
    infoText(ctx, { x: Cb.x, y: Cb.y + cut, w: Cb.w, h: headH * 0.8 }, col, 9, 1, 'Nº · LINE-UP · TONIGHT')
    ctx.fillStyle = col
    ctx.fillRect(Cb.x, Cb.y + cut + headH, Cb.w * k, lw)
    const top = Cb.y + cut + headH + lw * 3
    const bot = Cb.y + Cb.h
    const hlH = Cb.h * 0.2
    const hlBot = Cb.y + Cb.h * 0.8
    const gap = Cb.h * 0.012
    // 第 i 行（0 = 高亮）停的位置；-1 = 栏底下（新句子从这里推上来）
    const tops: number[] = []
    const hs: number[] = []
    for (let i = 0; i <= NROW; i += 1) {
      const h = i === 0 ? hlH : Math.max(Cb.h * 0.035, hlH * 0.48 * 0.88 ** (i - 1))
      hs.push(h)
      tops.push(i === 0 ? hlBot - hlH : tops[i - 1] - gap - h)
    }
    const at = (f: number): { y: number; h: number } => {
      if (f < 0) {
        const e = clamp01(-f)
        return { y: lerp(tops[0], bot + gap, e), h: hlH }
      }
      const i = Math.min(NROW - 1, Math.floor(f))
      const e = f - i
      return { y: lerp(tops[i], tops[i + 1], e), h: lerp(hs[i], hs[i + 1], e) }
    }
    // 时间线上这会儿真有字幕（不是句间空档里留着的上一句）
    const liveSub = boolParam(v, 'subs', true) && !!wstr(v, '__sub', '').trim()
    ctx.save()
    ctx.beginPath()
    ctx.rect(Cb.x - lw, top, Cb.w + lw * 2, (bot - top) * k)
    ctx.clip()
    rows.forEach((row, i) => {
      const f = i - (1 - u)
      const p = at(f)
      if (p.y > bot || p.y + p.h < top) return
      const hi = f < 0.5
      const rb: Box = { x: Cb.x, y: p.y, w: Cb.w, h: p.h }
      ctx.save()
      ctx.globalAlpha = hi ? 1 : clamp(1 - (f - 1) * 0.12, 0.16, 0.92)
      ctx.beginPath()
      ctx.rect(rb.x, rb.y, rb.w, rb.h)
      ctx.clip()
      if (hi) {
        ctx.fillStyle = col
        ctx.fillRect(rb.x, rb.y, rb.w, rb.h)
      }
      const fg = hi ? ink : col
      // 左边一小格编号
      const numW = Math.min(rb.h * 0.55, rb.w * 0.14)
      const nb: Box = { x: rb.x + rb.h * 0.06, y: rb.y + rb.h * 0.1, w: numW, h: Math.min(rb.h * 0.32, numW * 0.7) }
      fillText(ctx, row.no, nb, fg, { maxStretch: 1.2 })
      const tx = nb.x + numW + rb.h * 0.08
      const pad = rb.h * (hi ? 0.08 : 0.1)
      // 最新一行就是正在说的字幕：选了字幕动画就照它画在这一行的字位里（红底、编号照旧）
      const fxDone = i === 0 && liveSub && trySubFx(ctx, v, { x: tx, y: rb.y, w: rb.x + rb.w - tx - pad, h: rb.h }, { fg: ink, hl: '#ffffff', family: isCjk(row.text) ? 'heavy' : 'anton', size: rb.h * 0.3 })
      if (!fxDone) {
        const lines = autoLines(row.text, hi ? 6 : 9, hi ? 3 : 2)
        const lh = (rb.h - pad * 2) / lines.length
        lines.forEach((ln, j) => fillText(ctx, ln, { x: tx, y: rb.y + pad + j * lh + lh * 0.04, w: rb.x + rb.w - tx - pad, h: lh * 0.9 }, fg, { maxStretch: 1.6, minSqueeze: 0.38 }))
      }
      ctx.restore()
      if (!hi) {
        ctx.save()
        ctx.globalAlpha = clamp(1 - (f - 1) * 0.12, 0.16, 0.8)
        ctx.fillStyle = col
        ctx.fillRect(rb.x, rb.y + rb.h + gap * 0.5 - lw * 0.25, rb.w, Math.max(1, lw * 0.5))
        ctx.restore()
      }
    })
    ctx.restore()
    // 高亮行下面：小号信息字（下一个名字从这里推上来）
    if (k > 0.5) infoText(ctx, { x: Cb.x, y: hlBot + Cb.h * 0.04, w: Cb.w, h: Cb.h * 0.09 }, col, 61, 3, `NOW · ${String(hist.length).padStart(2, '0')}`)
  }

  // 重点词出现时，底部大字往上翻走，空心重点词从下面翻进同一个位置（不压脸、不压名单）
  const wAct = activeAt(words, t)
  const swapOf = (w: Word | null | undefined): number => {
    if (!w) return 0
    const k = t - w.a
    return backOut(clamp01(k / 0.3)) * (1 - smooth(clamp01((k - (w.b - w.a - 0.25)) / 0.25)))
  }
  const swap = swapOf(wAct)

  // ── 底部：信息字 + 撑满红色大字 ──
  {
    const f = intro(0.3, inSec * 0.6)
    if (f > 0.01) {
      ctx.save()
      ctx.globalAlpha = f
      infoText(ctx, L.info, col, 29, 1)
      const Fb = L.foot
      ctx.beginPath()
      ctx.rect(Fb.x, Fb.y + Fb.h * (1 - f), Fb.w, Fb.h * f + 2)
      ctx.clip()
      fillText(ctx, wstr(v, 'foot', 'FEBRUAR').trim(), { ...Fb, y: Fb.y - Fb.h * 1.1 * swap }, col, { maxStretch: 1.7 })
      ctx.restore()
    }
  }

  // ── 重点词：一闪 + 顶替底部大字的红色空心字 ──
  if (wAct) {
    const k = t - wAct.a
    const dur = wAct.b - wAct.a
    if (k < 0.2) {
      ctx.fillStyle = col
      ctx.globalAlpha = 0.6 * (1 - k / 0.2) ** 2
      ctx.fillRect(0, 0, W, H)
      ctx.globalAlpha = 1
    }
    const ein = outCubic(k / 0.22)
    const eout = clamp01((k - (dur - 0.2)) / 0.2)
    if (swap > 0.01) {
      const Fb = L.foot
      const WB: Box = { ...Fb, y: Fb.y + Fb.h * 1.1 * (1 - swap) }
      ctx.save()
      ctx.beginPath()
      ctx.rect(Fb.x - S * 0.02, Fb.y - S * 0.01, Fb.w + S * 0.04, H - Fb.y + S * 0.01)
      ctx.clip()
      // 单行空心字，太长就压窄（strokeText 最多压到 0.45，再长就整行缩小）
      ctx.font = effectFont(isCjk(wAct.text) ? 'heavy' : 'anton', 100)
      const m = ctx.measureText(wAct.text)
      const ratio = (m.width / 100) / (WB.w / WB.h)
      const shrink = ratio > 1 / 0.45 ? (1 / 0.45) / ratio : 1
      const b: Box = { x: WB.x, y: WB.y + (WB.h * (1 - shrink)) / 2, w: WB.w, h: WB.h * shrink }
      strokeText(ctx, wAct.text, b, col, S * 0.006)
      // 一道错位的细描边余影，入场时收拢
      const off = (1 - ein) * S * 0.03 + S * 0.005
      ctx.globalAlpha = 0.55
      strokeText(ctx, wAct.text, { ...b, x: b.x + off, y: b.y - off * 0.5 }, col, S * 0.0018)
      ctx.restore()
      if (ein > 0.9 && eout < 1) {
        ctx.save()
        ctx.globalAlpha = 1 - eout
        tag(ctx, L.info.x + L.info.w - S * 0.2, L.info.y - S * 0.004, S * 0.026, `KEYWORD Nº ${String(words.indexOf(wAct) + 1).padStart(2, '0')}`, col, ink)
        ctx.restore()
      }
    }
  }
  ctx.restore()
}

export const EB3NLIST_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-nord-list': withCards(paintList, { paper: '#ffffff', edge: '#e2231a', fg: '#111111', accent: '#e2231a', radius: 0 }, 'words')
}

/** 效果面板缩略图：黑底 + 红标题块 + 左边竖长红框 + 右边一行行名单（一行红块高亮） */
export function paintEb3NordListThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3NLIST_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const red = NORD.red
  ctx.save()
  ctx.fillStyle = NORD.black
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = red
  ctx.fillRect(W * 0.06, H * 0.06, W * 0.88, H * 0.12)
  ctx.strokeStyle = red
  ctx.lineWidth = Math.max(1, S * 0.018)
  ctx.strokeRect(W * 0.06, H * 0.24, W * 0.4, H * 0.56)
  const x = W * 0.52
  const w = W * 0.42
  let y = H * 0.6
  ctx.fillRect(x, y, w, H * 0.14)
  for (let i = 0; i < 6; i += 1) {
    const h = H * 0.07 * 0.85 ** i
    y -= h + H * 0.012
    if (y < H * 0.24) break
    ctx.globalAlpha = 1 - i * 0.14
    ctx.fillRect(x, y + h * 0.25, w * (0.6 + 0.4 * ((i * 37) % 10) / 10), h * 0.5)
  }
  ctx.globalAlpha = 1
  ctx.fillRect(W * 0.06, H * 0.86, W * 0.88, H * 0.08)
  ctx.restore()
  return true
}
