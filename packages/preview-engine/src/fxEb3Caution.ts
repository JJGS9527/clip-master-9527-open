/**
 * 视频效果「多层版式」第二十六种剪辑风格「红底人像海报」（fx-eb3-caution）。
 *
 * 照参考图（白纸海报：细黑框，顶上三栏红色小字，一行撑满的细体大标题「小心人們的危險」，中间一大块红底，
 * 抠出来的人站在红底上，红块左下角两栏白色小字；下面右对齐两行黑色大字「you can never / be too careful」，左边一对红色四角星；
 * 最底下左边一条眼睛的裁切，右边红色页码胶囊和一行红色小字）提炼：
 * - **大图**：讲话时是抠像人形 + 正红底（人没有描边，要描边只给黑色的）；讲到素材 / MG 时整块换成素材原画（不抠、不铺红）；
 *   换的时候一块黑幕从左扫过去再从右退出来。
 * - **字幕**是红块下面右对齐的两行大字，逐行从下往上冒出来；左边空出来的地方放一对红色四角星（空不够就不画）。
 * - **标题**一行撑满；讲到重点词时整行往上翻走，换成红色的重点词，停 hold 秒再翻回。
 * - 底下一条眼睛的裁切（抠像人 + 红底），右边页码胶囊（大图每换一次翻一页）+ 署名。
 * - **元素不重叠**：所有块按版面一格一格往下排，各自裁在自己的格子里；红块里的白色小字只在压不到人的时候才出来。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { trySubFx } from './fxEb3Subs'
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, C, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, isMatted, pictOf, sec, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

export const EB3CAUTION_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-caution',
    name: '红底人像海报（整片：白纸细黑框，顶上三栏红色小字 + 一行撑满的细体大标题；中间一大块正红底，抠像人站在上面，讲到素材 / MG 时整块换成素材原画；下面右对齐两行大字字幕 + 红色四角星；底下眼睛裁切 + 页码胶囊。加在 matte_layer 抠好的人像层上）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '大标题（一行撑满）', '小心人們的危險'),
      T('words', '标题换成红色重点词（「秒 文字」用 | 分隔，停 hold 秒后换回标题；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      T('info', '顶上三栏红色小字（| 分隔）', 'be careful or you\'ll lose it.|there\'s a blade where your heart is|and you know how to use it'),
      T('note', '红块左下角两栏白色小字（| 分隔；压到人就不出）', 'the world is a beautiful but dangerous place.|always keep an eye out, because'),
      T('slogan', '没有字幕时下面那两行（/ 换行）', 'you can never/be too careful'),
      T('sign', '右下角红色署名', '& the design'),
      T('page', '页码胶囊左边的数字', '80'),
      C('red', '红底 / 点缀色', '#e0261b'),
      C('paper', '纸色', '#ffffff'),
      C('ink', '墨色（框、字）', '#141414'),
      Sel('tfont', '标题字体', 'look', 'thin', [
        ['thin', '细黑（系统雅黑 Light，默认）'],
        ['regular', '常规黑'],
        ['heavy', '中文粗黑'],
        ['serif', '宋体粗']
      ]),
      Sel('sfont', '字幕字体', 'look', 'regular', [
        ['regular', '常规黑（默认）'],
        ['thin', '细黑'],
        ['heavy', '中文粗黑'],
        ['poppins', '英文圆粗']
      ]),
      Sel('outline', '人像描边', 'look', 'none', [
        ['none', '不描边（默认）'],
        ['black', '黑色细描边']
      ]),
      Sel('pos', '人在红块里的位置', 'transform', 'center', [
        ['center', '居中'],
        ['left', '偏左'],
        ['right', '偏右']
      ]),
      R('faceFill', '红块里脸占多高', 'transform', 0.18, 0.6, 0.01, 0.34),
      R('heroH', '红块高度（竖屏，× 画面高）', 'look', 0.3, 0.55, 0.01, 0.43),
      B('frame', '外面一圈细黑框', 'look', true),
      B('border', '红块 / 眼睛条的细黑框', 'look', true),
      B('strip', '底下的眼睛裁切', 'look', true),
      B('sparkle', '字幕左边的红色四角星', 'look', true),
      B('subs', '收时间线上的字幕（画成下面两行大字）', 'look', true),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（换进大图，按素材起点出现，不抠像）`)),
      sec(R('hold', '一张素材 / 一个重点词最多停多久', 'anim', 0.8, 12, 0.01, 3)),
      sec(R('wipe', '大图换内容的黑幕用时', 'anim', 0.2, 1.2, 0.01, 0.45)),
      sec(R('inSec', '开场用时', 'anim', 0.2, 2, 0.01, 0.7))
    ]
  }
]

export const EB3CAUTION_IDS: ReadonlySet<string> = new Set(EB3CAUTION_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }

// ── 字 ──────────────────────────────────────────────────────────────

/** 字体串：thin / regular 用系统雅黑（细体随包没有），其余走随包字体 */
function fontOf(key: string, px: number): string {
  const size = Math.max(1, Math.round(px))
  if (key === 'thin') return `300 ${size}px "Microsoft YaHei Light", "Microsoft YaHei UI Light", "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif`
  if (key === 'regular') return `400 ${size}px "Microsoft YaHei", "PingFang SC", "Noto Sans SC", "Source Han Sans SC", sans-serif`
  return effectFont(key, size)
}

const cjk = (s: string): boolean => /[\u3400-\u9fff]/.test(s)
type LS = Ctx & { letterSpacing?: string }
const spacing = (ctx: Ctx, px: number): void => {
  const g = ctx as LS
  if ('letterSpacing' in g) g.letterSpacing = `${px.toFixed(2)}px`
}

/** 一行字撑满 box（按实测墨迹上下沿竖直居中；横向拉伸 0.7–1.3 补齐宽度，再不够就缩字号） */
function fillLine(ctx: Ctx, text: string, font: string, b: Box, color: string, reveal = 1): void {
  if (!text || b.w < 2 || b.h < 2) return
  const F = 200
  ctx.save()
  ctx.font = fontOf(font, F)
  // 量之前先定基线：上沿 / 下沿是相对当前基线量的（前面画小字时设成了 top，量出来上沿是 0，字会画到格子上面去）
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  spacing(ctx, cjk(text) ? F * 0.02 : -F * 0.03)
  const m = ctx.measureText(text)
  const asc = m.actualBoundingBoxAscent || F * 0.8
  const desc = m.actualBoundingBoxDescent || F * 0.1
  const left = m.actualBoundingBoxLeft || 0
  const tw = Math.max(1, (m.actualBoundingBoxRight || m.width) + left)
  const th = asc + desc
  let k = b.h / th
  let sx = b.w / (tw * k)
  if (sx < 0.7) {
    k *= sx / 0.7
    sx = 0.7
  }
  sx = Math.min(sx, 1.3)
  const dw = tw * k * sx
  const dh = th * k
  const x = b.x + (b.w - dw) / 2
  const y = b.y + (b.h - dh) / 2
  ctx.beginPath()
  ctx.rect(x - 2, b.y - 2, (dw + 4) * clamp01(reveal), b.h + 4)
  ctx.clip()
  ctx.translate(x + left * k * sx, y + asc * k)
  ctx.scale(k * sx, k)
  ctx.fillStyle = color
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(text, 0, 0)
  ctx.restore()
}

/** 小字按栏宽折行（中文按字、英文按词），最多 maxLines 行，超出的截掉 */
function wrap(ctx: Ctx, text: string, w: number, maxLines: number): string[] {
  const out: string[] = []
  const tokens = cjk(text) ? Array.from(text) : text.split(/(\s+)/)
  let line = ''
  for (const tk of tokens) {
    const next = line + tk
    if (line && ctx.measureText(next.trimEnd()).width > w) {
      out.push(line.trim())
      line = tk.trimStart()
      if (out.length >= maxLines) return out
    } else line = next
  }
  if (line.trim() && out.length < maxLines) out.push(line.trim())
  return out
}

/** 一句字幕拆成两行：挑两行宽度最接近的断点（英文只在空格断，中文优先在标点后断） */
function twoLines(ctx: Ctx, text: string): string[] {
  const s = text.replace(/\s+/g, ' ').trim()
  if (!s) return []
  if (s.includes('/')) return s.split('/').map((x) => x.trim()).filter(Boolean).slice(0, 2)
  const latin = !cjk(s)
  const cand: number[] = []
  // 英文只在空格断；中文里本来带空格（转写按停顿分的词）也只在空格断
  const spaced = latin || s.includes(' ')
  for (let i = 1; i < s.length; i += 1) {
    if (spaced ? s[i] === ' ' : true) cand.push(i)
  }
  if (!cand.length || (!latin && s.length <= 4)) return [s]
  let best = -1
  let bd = Infinity
  for (const i of cand) {
    const a = s.slice(0, i).trim()
    const b = s.slice(i).trim()
    if (!a || !b) continue
    let d = Math.abs(ctx.measureText(a).width - ctx.measureText(b).width)
    if (!latin && /[，,、：:；;。！？!?…]/.test(s[i - 1])) d *= 0.4
    if (!latin && /[，,、：:；;。！？!?…]/.test(s[i])) d *= 2
    // 中文里本来就有空格（转写按停顿分的词）就在空格断；其次在「的 / 了 / 是」这类虚词后面断
    if (!latin && s[i] === ' ') d *= 0.3
    else if (!latin && s.includes(' ')) d *= 1.6
    else if (!latin && '的了是就都在把和让给也还'.includes(s[i - 1])) d *= 0.6
    if (d < bd) {
      bd = d
      best = i
    }
  }
  if (best < 0) return [s]
  const strip = (x: string): string => x.replace(/[，,、：:；;。！？!?…]+$/u, '').trim()
  return [strip(s.slice(0, best)), strip(s.slice(best))].filter(Boolean)
}

// ── 小件 ────────────────────────────────────────────────────────────

function sparkle(ctx: Ctx, cx: number, cy: number, r: number, color: string): void {
  if (r <= 0.5) return
  const k = 0.12
  ctx.beginPath()
  ctx.moveTo(cx, cy - r)
  ctx.quadraticCurveTo(cx + r * k, cy - r * k, cx + r, cy)
  ctx.quadraticCurveTo(cx + r * k, cy + r * k, cx, cy + r)
  ctx.quadraticCurveTo(cx - r * k, cy + r * k, cx - r, cy)
  ctx.quadraticCurveTo(cx - r * k, cy - r * k, cx, cy - r)
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
}

function strokeBox(ctx: Ctx, b: Box, color: string, lw: number): void {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = lw
  ctx.strokeRect(b.x + lw / 2, b.y + lw / 2, b.w - lw, b.h - lw)
  ctx.restore()
}

/** 胶囊 */
function pill(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  const r = h / 2
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2)
  ctx.lineTo(x + r, y + h)
  ctx.arc(x + r, y + r, r, Math.PI / 2, Math.PI * 1.5)
  ctx.closePath()
}

// ── 大图里的东西 ─────────────────────────────────────────────────────

let heroCv: HTMLCanvasElement | null = null
let edgeCv: HTMLCanvasElement | null = null

/** 抠像人（或没抠像时的整个画面）按变换画进 g；outline = 黑色细描边（人形外扩一圈涂黑） */
function drawPerson(g: Ctx, snap: HTMLCanvasElement, s: number, dx: number, dy: number, outline: boolean, S: number): void {
  if (outline) {
    const W = g.canvas.width
    const H = g.canvas.height
    edgeCv ??= document.createElement('canvas')
    if (edgeCv.width !== W) edgeCv.width = W
    if (edgeCv.height !== H) edgeCv.height = H
    const e = edgeCv.getContext('2d', { willReadFrequently: true })
    if (e) {
      e.setTransform(1, 0, 0, 1, 0, 0)
      e.globalCompositeOperation = 'source-over'
      e.clearRect(0, 0, W, H)
      const r = Math.max(1.5, S * 0.004)
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2
        e.setTransform(s, 0, 0, s, dx + Math.cos(a) * r, dy + Math.sin(a) * r)
        e.drawImage(snap, 0, 0)
      }
      e.setTransform(1, 0, 0, 1, 0, 0)
      e.globalCompositeOperation = 'source-in'
      e.fillStyle = '#111111'
      e.fillRect(0, 0, W, H)
      e.globalCompositeOperation = 'source-over'
      g.drawImage(edgeCv, 0, 0)
    }
  }
  // 人：先画进离屏，边缘往里收一两个像素（抠像边上常带一圈原背景的浅色毛边，放在纯红底上很显眼），再贴到 g 上
  const W = g.canvas.width
  const H = g.canvas.height
  personCv ??= document.createElement('canvas')
  if (personCv.width !== W) personCv.width = W
  if (personCv.height !== H) personCv.height = H
  const p = personCv.getContext('2d', { willReadFrequently: true })
  if (!p) return
  p.setTransform(1, 0, 0, 1, 0, 0)
  p.globalCompositeOperation = 'source-over'
  p.clearRect(0, 0, W, H)
  p.setTransform(s, 0, 0, s, dx, dy)
  p.drawImage(snap, 0, 0)
  const r = Math.max(1, S * 0.0018)
  p.setTransform(1, 0, 0, 1, 0, 0)
  chokeCv ??= document.createElement('canvas')
  if (chokeCv.width !== W) chokeCv.width = W
  if (chokeCv.height !== H) chokeCv.height = H
  const c = chokeCv.getContext('2d', { willReadFrequently: true })
  if (c) {
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.globalCompositeOperation = 'copy'
    c.drawImage(personCv, 0, 0)
    c.globalCompositeOperation = 'source-over'
    p.globalCompositeOperation = 'destination-in'
    for (const [ox, oy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) p.drawImage(chokeCv, ox, oy)
    p.globalCompositeOperation = 'source-over'
  }
  g.save()
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.drawImage(personCv, 0, 0)
  g.restore()
}
let personCv: HTMLCanvasElement | null = null
let chokeCv: HTMLCanvasElement | null = null

/** 大图的一段：main = 抠像人 + 红底；mat = 第 k 张素材原画 */
type Seg = { t: number; kind: 'main' | 'mat'; k: number }

function segmentsOf(matAt: number[], hold: number): Seg[] {
  const mats = matAt.map((t, k) => ({ t, k })).filter((m) => Number.isFinite(m.t)).sort((a, b) => a.t - b.t)
  const out: Seg[] = [{ t: 0, kind: 'main', k: -1 }]
  mats.forEach((m, i) => {
    const next = mats[i + 1]
    const start = Math.max(m.t, out.length ? out[out.length - 1].t : 0)
    // 和上一段同一时刻开始：上一段一帧都没露，直接换掉
    if (out.length && out[out.length - 1].t >= start - 1e-6) out.pop()
    out.push({ t: start, kind: 'mat', k: m.k })
    const end = m.t + hold
    if (!next || next.t > end + 0.05) out.push({ t: end, kind: 'main', k: -1 })
  })
  return out
}

// ── fx-eb3-caution ──────────────────────────────────────────────────

function paintCaution(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot('eb3-caution', work)
  if (!snap || typeof document === 'undefined') return
  const red = wstr(v, 'red', '#e0261b')
  const paper = wstr(v, 'paper', '#ffffff')
  const ink = wstr(v, 'ink', '#141414')
  const hold = clamp(wnum(v, 'hold', 3), 0.5, 30)
  const wipe = clamp(wnum(v, 'wipe', 0.45), 0.1, 3)
  const inSec = clamp(wnum(v, 'inSec', 0.7), 0.1, 4)
  const intro = (d: number, len = inSec): number => easeOut(clamp01((t - d) / len))
  const lwThin = Math.max(1, S * 0.0022)
  const lwBox = boolParam(v, 'border', true) ? Math.max(1.2, S * 0.003) : 0

  // ── 版面：从上往下一格一格排，格子之间留 gap，谁也不压谁 ──
  const M = S * 0.06
  const gap = S * 0.022
  const inner: Box = { x: M, y: M, w: W - M * 2, h: H - M * 2 }
  let infoZ: Box
  let titleZ: Box
  let heroZ: Box
  let subZ: Box
  let botZ: Box
  if (!land) {
    const infoH = S * 0.055
    const titleH = Math.min(S * 0.15, inner.w / 7.2)
    const botH = H * 0.1
    const subH = H * 0.13
    infoZ = { x: inner.x, y: inner.y, w: inner.w, h: infoH }
    titleZ = { x: inner.x, y: infoZ.y + infoH + gap * 0.6, w: inner.w, h: titleH }
    botZ = { x: inner.x, y: inner.y + inner.h - botH, w: inner.w, h: botH }
    const top = titleZ.y + titleH + gap
    const heroH = Math.min(H * clamp(wnum(v, 'heroH', 0.43), 0.2, 0.7), botZ.y - gap * 2 - subH - top)
    heroZ = { x: inner.x, y: top, w: inner.w, h: heroH }
    subZ = { x: inner.x, y: heroZ.y + heroH + gap, w: inner.w, h: botZ.y - gap - (heroZ.y + heroH + gap) }
  } else {
    // 横屏：左边一整列红块，右边一列从上到下：小字、标题、字幕、底栏
    const hw = inner.w * 0.5
    heroZ = { x: inner.x, y: inner.y, w: hw, h: inner.h }
    const rx = inner.x + hw + gap * 1.5
    const rw = inner.x + inner.w - rx
    infoZ = { x: rx, y: inner.y, w: rw, h: S * 0.07 }
    titleZ = { x: rx, y: infoZ.y + infoZ.h + gap * 0.6, w: rw, h: Math.min(S * 0.17, rw / 7.2) }
    botZ = { x: rx, y: inner.y + inner.h - S * 0.16, w: rw, h: S * 0.16 }
    subZ = { x: rx, y: titleZ.y + titleZ.h + gap * 2, w: rw, h: botZ.y - gap * 2 - (titleZ.y + titleZ.h + gap * 2) }
  }

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, W, H)

  // 外框：从左上角顺时针画出来
  if (boolParam(v, 'frame', true)) {
    const fm = M * 0.42
    const u = intro(0, inSec * 0.9)
    const fw = W - fm * 2
    const fh = H - fm * 2
    ctx.save()
    ctx.strokeStyle = ink
    ctx.lineWidth = lwThin
    ctx.setLineDash([(fw + fh) * 2 * u, (fw + fh) * 2])
    ctx.strokeRect(fm, fm, fw, fh)
    ctx.restore()
  }

  // ── 顶上三栏红色小字 ──
  const info = wstr(v, 'info', '')
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3)
  if (info.length) {
    const fs = S * (land ? 0.02 : 0.019)
    const colW = (infoZ.w - gap * (info.length - 1)) / info.length
    ctx.font = fontOf('regular', fs)
    ctx.fillStyle = red
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    const maxLines = Math.max(1, Math.floor(infoZ.h / (fs * 1.3)))
    info.forEach((s, i) => {
      const a = intro(0.1 + i * 0.08, 0.35)
      if (a <= 0) return
      ctx.globalAlpha = a
      wrap(ctx, s, colW, maxLines).forEach((ln, j) => ctx.fillText(ln, infoZ.x + i * (colW + gap), infoZ.y + j * fs * 1.3 + (1 - a) * fs * 0.6))
    })
    ctx.globalAlpha = 1
  }

  // ── 标题 / 重点词：整行往上翻 ──
  const title = wstr(v, 'title', '小心人們的危險').trim()
  const tfont = wstr(v, 'tfont', 'thin')
  const words: Array<{ t: number; text: string }> = []
  for (const part of wstr(v, 'words', '').split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+(.+)$/)
    if (m) words.push({ t: parseFloat(m[1]), text: m[2].trim() })
  }
  words.sort((a, b) => a.t - b.t)
  const slots: Array<{ t: number; text: string; key: boolean }> = [{ t: 0, text: title, key: false }]
  words.forEach((w2, i) => {
    slots.push({ t: w2.t, text: w2.text, key: true })
    const nx = words[i + 1]
    if (!nx || nx.t > w2.t + hold) slots.push({ t: w2.t + hold, text: title, key: false })
  })
  let ti = 0
  slots.forEach((s, i) => {
    if (s.t <= t + 1e-6) ti = i
  })
  ctx.save()
  ctx.beginPath()
  ctx.rect(titleZ.x - 2, titleZ.y - 2, titleZ.w + 4, titleZ.h + 4)
  ctx.clip()
  if (ti === 0) fillLine(ctx, title, tfont, titleZ, ink, intro(0.15, inSec))
  else {
    const tk = easeInOut(clamp01((t - slots[ti].t) / 0.4))
    const old = slots[ti - 1]
    const cur = slots[ti]
    if (tk < 1) fillLine(ctx, old.text, tfont, { ...titleZ, y: titleZ.y - titleZ.h * 1.1 * tk }, old.key ? red : ink)
    fillLine(ctx, cur.text, tfont, { ...titleZ, y: titleZ.y + titleZ.h * 1.1 * (1 - tk) }, cur.key ? red : ink)
  }
  ctx.restore()

  // ── 大图 ──
  const matAt = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const pictAt = (k: number): Pict | null => (k < 0 ? null : pictOf(tools.image(wstr(v, k ? `img${k + 1}` : 'img', '')) ?? null))
  const segs = segmentsOf(matAt, hold)
  let si = 0
  segs.forEach((s, i) => {
    if (s.t <= t + 1e-6) si = i
  })
  const face = faceRect(item, box, matted ? snap : null)
  const outline = wstr(v, 'outline', 'none') === 'black'
  const pos = wstr(v, 'pos', 'center')
  heroCv ??= document.createElement('canvas')
  if (heroCv.width !== W) heroCv.width = W
  if (heroCv.height !== H) heroCv.height = H
  const hg = heroCv.getContext('2d', { willReadFrequently: true })
  /** 把一段画进 hero 画布（只画在 heroZ 里）；返回人形压在红块左下角那片的比例（白色小字要躲） */
  const paintSeg = (seg: Seg, tSeg: number): { kind: 'main' | 'mat'; ok: boolean } => {
    if (!hg) return { kind: 'main', ok: false }
    // Start from the same empty clip and path on a seek and on initial paint.
    hg.reset()
    hg.save()
    hg.beginPath()
    const left=Math.round(heroZ.x),topEdge=Math.round(heroZ.y)
    hg.rect(left,topEdge,Math.round(heroZ.x+heroZ.w)-left,Math.round(heroZ.y+heroZ.h)-topEdge)
    hg.clip()
    const pict = seg.kind === 'mat' ? pictAt(seg.k) : null
    if (pict) {
      // 素材 / MG：原画 cover 进红块，不抠不铺红；进来时慢慢推近一点
      const z = 1.04 - 0.04 * easeOut(clamp01(tSeg / 1.2))
      const s = Math.max(heroZ.w / pict.iw, heroZ.h / pict.ih) * z
      hg.drawImage(pict.img, heroZ.x + (heroZ.w - pict.iw * s) / 2, heroZ.y + (heroZ.h - pict.ih * s) / 2, pict.iw * s, pict.ih * s)
      hg.restore()
      return { kind: 'mat', ok: true }
    }
    hg.fillStyle = red
    hg.fillRect(heroZ.x, heroZ.y, heroZ.w, heroZ.h)
    // 人：脸高占红块 faceFill，脸顶在红块上沿往下 14%；人的下沿不够到红块底就整个往下挪（不在红块里悬空）
    const ff = clamp(wnum(v, 'faceFill', 0.34), 0.1, 0.8)
    const push = 1 + 0.035 * easeInOut(clamp01(tSeg / 6))
    const s = ((heroZ.h * ff) / Math.max(1, face.h)) * push
    const fx = pos === 'left' ? 0.34 : pos === 'right' ? 0.66 : 0.5
    const dx = heroZ.x + heroZ.w * fx - (face.x + face.w / 2) * s
    let dy = heroZ.y + heroZ.h * 0.14 - face.y * s
    const bottom = (box.y + box.h) * s + dy
    if (bottom < heroZ.y + heroZ.h) dy += heroZ.y + heroZ.h - bottom
    // 开场：人从红块下面升上来
    dy += (1 - intro(0.25, inSec)) * heroZ.h * 0.35
    if (!matted) {
      // 没抠像：只能整幅画面放进来（看得到原背景）—— 风格要求先 matte_layer
      const cs = Math.max(heroZ.w / box.w, heroZ.h / box.h)
      const cx = clamp(face.x + face.w / 2, box.x + heroZ.w / cs / 2, box.x + box.w - heroZ.w / cs / 2)
      const cy = clamp(face.y + face.h * 0.8, box.y + heroZ.h / cs / 2, box.y + box.h - heroZ.h / cs / 2)
      hg.translate(heroZ.x + heroZ.w / 2, heroZ.y + heroZ.h / 2)
      hg.scale(cs, cs)
      hg.translate(-cx, -cy)
      hg.drawImage(snap, 0, 0)
    } else drawPerson(hg, snap, s, dx, dy, outline, S)
    hg.restore()
    return { kind: 'main', ok: true }
  }

  const cur = segs[si]
  const prev = si > 0 ? segs[si - 1] : null
  const kx = prev ? clamp01((t - cur.t) / wipe) : 1
  const heroIn = intro(0.05, inSec * 0.8)
  // 红块开场：从上往下拉开
  const heroVis: Box = { ...heroZ, h: heroZ.h * heroIn }
  // 信息卡（withCards）放在红块下半截（人头在红块上半，卡片压胸口），不压下面的大字幕
  v.__cardSlot = `${heroZ.x},${heroZ.y + heroZ.h * 0.45},${heroZ.w},${heroZ.h * 0.55}`
  let shown: Seg = cur
  let curtain = 0 // 黑幕：负数 = 从左盖进来的宽度比例，正数 = 往右退出时剩下的宽度比例
  if (prev && kx < 1) {
    if (kx < 0.5) {
      shown = prev
      curtain = -easeInOut(kx * 2)
    } else curtain = 1 - easeInOut((kx - 0.5) * 2)
  }
  const r = paintSeg(shown, Math.max(0, t - shown.t))
  if (heroVis.h > 1) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(heroVis.x, heroVis.y, heroVis.w, heroVis.h)
    ctx.clip()
    if (r.ok && heroCv) ctx.drawImage(heroCv, heroZ.x, heroZ.y, heroZ.w, heroZ.h, heroZ.x, heroZ.y, heroZ.w, heroZ.h)
    else {
      ctx.fillStyle = red
      ctx.fillRect(heroZ.x, heroZ.y, heroZ.w, heroZ.h)
    }
    // 红块左下角两栏白色小字：只在讲话的红底上、而且压不到人的时候出
    const note = wstr(v, 'note', '')
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 2)
    if (note.length && r.kind === 'main' && curtain === 0 && hg) {
      const fs = S * 0.019
      const pad = S * 0.025
      const colW = Math.min(heroZ.w * 0.22, S * 0.2)
      ctx.font = fontOf('regular', fs)
      const rr = parseInt(red.slice(1, 3), 16)
      const gg = parseInt(red.slice(3, 5), 16)
      const bb = parseInt(red.slice(5, 7), 16)
      /** 这一片里人形占了多少（人画在红底上，看和红色差得多不多） */
      const covered = (b: Box): number => {
        const img = hg.getImageData(Math.floor(b.x), Math.floor(b.y), Math.max(1, Math.ceil(b.w)), Math.max(1, Math.ceil(b.h))).data
        let hit = 0
        let n = 0
        for (let p = 0; p < img.length; p += 4 * 7) {
          n += 1
          if (Math.abs(img[p] - rr) + Math.abs(img[p + 1] - gg) + Math.abs(img[p + 2] - bb) > 60) hit += 1
        }
        return n ? hit / n : 1
      }
      // 依次试：左下两栏 → 右下两栏 → 左下一栏 → 右下一栏，挑第一个压不到人的
      let lines: string[][] = []
      let nb: Box | null = null
      for (const [cols, right] of [[2, false], [2, true], [1, false], [1, true]] as Array<[number, boolean]>) {
        const use = note.slice(0, cols)
        const ls = use.map((s) => wrap(ctx, s, colW, 3))
        const nh = Math.max(...ls.map((l) => l.length)) * fs * 1.3
        const w = colW * use.length + gap * (use.length - 1)
        const b: Box = { x: right ? heroZ.x + heroZ.w - pad - w : heroZ.x + pad, y: heroZ.y + heroZ.h - pad - nh, w, h: nh }
        if (covered({ x: b.x - fs * 0.5, y: b.y - fs * 0.5, w: b.w + fs, h: b.h + fs }) < 0.02) {
          lines = ls
          nb = b
          break
        }
      }
      if (nb) {
        const a = intro(inSec * 0.8, 0.4)
        ctx.globalAlpha = a
        ctx.fillStyle = '#ffffff'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'top'
        lines.forEach((ls, i) => ls.forEach((ln, j) => ctx.fillText(ln, nb.x + i * (colW + gap), nb.y + j * fs * 1.3)))
        ctx.globalAlpha = 1
      }
    }
    if (curtain < 0) {
      ctx.fillStyle = ink
      ctx.fillRect(heroZ.x, heroZ.y, heroZ.w * -curtain, heroZ.h)
    } else if (curtain > 0) {
      ctx.fillStyle = ink
      ctx.fillRect(heroZ.x + heroZ.w * (1 - curtain), heroZ.y, heroZ.w * curtain, heroZ.h)
    }
    ctx.restore()
    if (lwBox) strokeBox(ctx, heroVis, ink, lwBox)
  }

  // ── 字幕：右对齐两行大字，逐行从下往上冒出来；左边空的地方放红色四角星 ──
  const sub = boolParam(v, 'subs', true) ? wstr(v, '__sub', '').replace(/\*\*/g, '').trim() : ''
  const subT = sub ? Math.max(0, wnum(v, '__subT', 0)) : t - inSec * 0.6
  const text = sub || wstr(v, 'slogan', '')
  const sfont = wstr(v, 'sfont', 'regular')
  let freeW = 0
  // 选了别的字幕动画：照它画在字幕区里（居中，左边的四角星就不放了，免得压字）；没字幕时的标语照原样
  const fxDone = sub
    ? trySubFx(ctx, v, subZ, {
      fg: ink,
      hl: red,
      family: sfont === 'regular' || sfont === 'thin' ? 'sans' : sfont,
      weight: sfont === 'thin' ? 300 : sfont === 'regular' ? 400 : undefined,
      size: Math.min(subZ.h / 3, S * 0.09)
    })
    : false
  if (fxDone) freeW = 0
  else if (text && subZ.h > S * 0.04) {
    const F = 100
    ctx.font = fontOf(sfont, F)
    const latin = !cjk(text)
    spacing(ctx, latin ? -F * 0.055 : -F * 0.02)
    const lines = twoLines(ctx, text)
    const maxW = Math.max(...lines.map((l) => ctx.measureText(l).width), 1)
    const lh = 1.02
    const size = Math.min((subZ.h * 0.94) / (lines.length * lh), (subZ.w * 0.86 * F) / maxW, S * 0.13)
    ctx.font = fontOf(sfont, size)
    spacing(ctx, latin ? -size * 0.055 : -size * 0.02)
    ctx.fillStyle = ink
    ctx.textAlign = 'right'
    ctx.textBaseline = 'alphabetic'
    const blockH = lines.length * size * lh
    const y0 = subZ.y + (subZ.h - blockH) / 2
    const xr = subZ.x + subZ.w
    lines.forEach((ln, i) => {
      const u = easeOut(clamp01((subT - i * 0.1) / 0.28))
      const top = y0 + i * size * lh
      ctx.save()
      ctx.beginPath()
      ctx.rect(subZ.x, top - size * 0.08, subZ.w, size * lh + size * 0.16)
      ctx.clip()
      ctx.fillText(ln, xr, top + size * 0.86 + (1 - u) * size * lh)
      ctx.restore()
    })
    freeW = subZ.w - (maxW * size) / F - S * 0.04
  } else freeW = subZ.w * 0.5
  spacing(ctx, 0)
  if (boolParam(v, 'sparkle', true) && freeW > S * 0.1) {
    const rr = Math.min(freeW * 0.16, S * 0.032, subZ.h * 0.22)
    const tw = (ph: number): number => 0.85 + 0.15 * Math.sin(t * 3.6 + ph)
    const a = intro(inSec * 0.7, 0.4)
    const cx = subZ.x + rr * 1.2
    const cy = subZ.y + subZ.h / 2
    sparkle(ctx, cx, cy, rr * a * tw(0), red)
    sparkle(ctx, cx + rr * 2.1, cy, rr * 0.82 * a * tw(1.7), red)
  }

  // ── 底栏：左边眼睛裁切（抠像人 + 红底），右边页码胶囊 + 署名 ──
  const stripOn = boolParam(v, 'strip', true)
  const pillH = Math.min(botZ.h * 0.24, S * 0.04)
  const pillW = pillH * 1.9
  const page = wstr(v, 'page', '80').trim()
  const sign = wstr(v, 'sign', '').trim()
  ctx.font = fontOf('regular', pillH * 0.7)
  const signW = sign ? ctx.measureText(sign).width : 0
  const rightW = pillW * 2 + S * 0.01 + (sign ? S * 0.03 + signW : 0)
  const stripW = Math.max(0, Math.min(botZ.w * 0.58, botZ.w - rightW - gap * 2))
  if (stripOn && stripW > S * 0.15 && hg) {
    const sb: Box = { x: botZ.x, y: botZ.y, w: stripW, h: botZ.h }
    const u = intro(inSec * 0.5, 0.5)
    const vis: Box = { ...sb, w: sb.w * u }
    if (vis.w > 2) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(vis.x, vis.y, vis.w, vis.h)
      ctx.clip()
      ctx.fillStyle = red
      ctx.fillRect(sb.x, sb.y, sb.w, sb.h)
      const s = Math.max((sb.w * 0.92) / Math.max(1, face.w), (sb.h * 1.7) / Math.max(1, face.h))
      const cx = face.x + face.w / 2
      const cy = face.y + face.h * 0.43
      const dx = sb.x + sb.w / 2 - cx * s
      const dy = sb.y + sb.h / 2 - cy * s
      if (matted) {
        // 和红块用同一份抠像：先画进 hero 画布再拷过来（描边设置一致）
        hg.setTransform(1, 0, 0, 1, 0, 0)
        hg.clearRect(0, 0, W, H)
        drawPerson(hg, snap, s, dx, dy, outline, S)
        if (heroCv) ctx.drawImage(heroCv, sb.x, sb.y, sb.w, sb.h, sb.x, sb.y, sb.w, sb.h)
      } else {
        ctx.setTransform(s, 0, 0, s, dx, dy)
        ctx.drawImage(snap, 0, 0)
        ctx.setTransform(1, 0, 0, 1, 0, 0)
      }
      ctx.restore()
      if (lwBox) strokeBox(ctx, vis, ink, lwBox)
    }
  }
  // 页码：左边描边胶囊写 page，右边红胶囊写大图翻到第几页（每换一次 +1，翻的时候数字往上滚）
  {
    const a = intro(inSec * 0.6, 0.4)
    ctx.globalAlpha = a
    const yb = botZ.y + botZ.h - pillH
    let x = botZ.x + botZ.w - rightW
    ctx.lineWidth = Math.max(1, S * 0.0022)
    ctx.strokeStyle = red
    pill(ctx, x, yb, pillW, pillH)
    ctx.stroke()
    ctx.fillStyle = red
    ctx.font = fontOf('regular', pillH * 0.62)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(page, x + pillW / 2, yb + pillH / 2 + pillH * 0.03)
    x += pillW + S * 0.01
    pill(ctx, x, yb, pillW, pillH)
    ctx.fill()
    ctx.save()
    pill(ctx, x, yb, pillW, pillH)
    ctx.clip()
    ctx.fillStyle = paper
    const roll = easeInOut(clamp01((t - cur.t) / 0.35))
    const num = (i: number): string => String(i + 1).padStart(2, '0')
    if (si > 0 && roll < 1) ctx.fillText(num(si - 1), x + pillW / 2, yb + pillH / 2 - pillH * roll)
    ctx.fillText(num(si), x + pillW / 2, yb + pillH / 2 + (si > 0 ? pillH * (1 - roll) : 0))
    ctx.restore()
    if (sign) {
      ctx.fillStyle = red
      ctx.font = fontOf('regular', pillH * 0.7)
      ctx.textAlign = 'left'
      ctx.fillText(sign, x + pillW + S * 0.03, yb + pillH / 2)
    }
    ctx.globalAlpha = 1
  }
  ctx.restore()
}

export const EB3CAUTION_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-caution': withCards(paintCaution, { paper: '#ffffff', fg: '#111111', accent: '#e60012', radius: 0 }, 'words')
}

/** 效果面板缩略图：白纸细框 + 一条细黑字 + 红块 + 右下两行黑字 */
export function paintEb3CautionThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3CAUTION_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const m = S * 0.1
  ctx.save()
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = '#141414'
  ctx.lineWidth = Math.max(1, S * 0.012)
  ctx.strokeRect(m * 0.5, m * 0.5, W - m, H - m)
  ctx.fillStyle = '#141414'
  ctx.fillRect(m, m * 1.2, W - m * 2, H * 0.06)
  ctx.fillStyle = '#e0261b'
  ctx.fillRect(m, m * 1.2 + H * 0.1, W - m * 2, H * 0.42)
  ctx.fillStyle = '#141414'
  ctx.fillRect(W * 0.42, H * 0.7, W * 0.48, H * 0.06)
  ctx.fillRect(W * 0.38, H * 0.78, W * 0.52, H * 0.06)
  ctx.restore()
  return true
}
