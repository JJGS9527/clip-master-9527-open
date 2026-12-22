/**
 * 视频效果「多层版式」第十四批：第十七种剪辑风格「线描波浪」（fx-eb3-hatch）。
 *
 * 照两张参考图提炼：黑白（带一点红）的排线画 —— 天空是一根根平行的竖线 / 横线，云、山坡就是排线里波浪形的空白和断口，
 * 水面是一排排断开的横线，近处的山是实心的黑剪影；线在形状边上断开，形状的轮廓就是线停下来的地方。
 *
 * 整条片子是一张纸上的排线画：
 * - 整个画面是纸：最外面一圈留白，里面一张有纤维纹理的米色纸，纸边一根细墨线；
 * - 每个元素都有自己的地盘、互不重叠：顶上标题、中间主画面（有素材时上下 / 左右分成主画面 + 素材框）、关键词、字幕、最底下的山坡水面；
 * - 每个元素外面都是一圈排线画的「光晕」：离开一点空白后排一圈平行短线，外轮廓一鼓一鼓的像波浪 ——
 *   主画面的圆角框、抠像人形、素材框（图片 / 视频 / MG）、标题、关键词、字幕都是；
 * - 天空一片竖排线，中间两道波浪形的空白是云（在标题四周让开）；最底下一条山坡 + 黑色小岛 + 断线水面，一只小帆船慢慢漂过；
 * - 线条每隔几帧重排一次（波浪轮廓、断口都挪一点），像手画的线在「沸腾」。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { trySubFx } from './fxEb3Subs'
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import { easeBack, easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { cached, fieldOf, haloSegs, hatchSegs, round2, sampleField, strokeSegs, type Field, type HaloOpt } from './fxEb3nHatch'
import { B, C, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, hash, isMatted, lerp, pictOf, sec, setFont, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

export const EB3N_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-hatch',
    name: '线描波浪（整片：纸上的排线画，每个元素外面一圈波浪轮廓的排线，主画面 / 抠像人形 / 素材框 / 标题 / 关键词 / 字幕各占一块不重叠，天空云线 + 山坡水面）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '顶上的标题（空 = 不要）', '线描日记'),
      T('words', '关键词（「秒 文字」用 | 分隔，/ 换行；出在字幕上面那一块；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      B('subs', '字幕画成排线字幕（收时间线上的字幕，字幕层不再单独画）', 'look', true),
      Sel('person', '主画面', 'look', 'auto', [
        ['auto', '自动（抠了像 = 人形外面一圈排线；没抠 = 圆角框）'],
        ['cutout', '抠像人形（人站在水里，外面一圈排线）'],
        ['window', '圆角框（框外一圈排线）']
      ]),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（素材框：出来时主画面让出一半地方，按素材起点）`)),
      // 三个颜色原来是文字框（填错了画法按 hexOk 退回默认）：改成取色器，默认值不变（参数体检 12-01）
      C('ink', '墨线颜色', '#171412'),
      C('accent', '红线颜色（标题、关键词外面那圈）', '#d8262c'),
      C('paper', '纸的颜色', '#f1ebde'),
      R('margin', '最外面留白（× 短边）', 'transform', 0, 0.12, 0.002, 0.05),
      R('line', '排线线距（× 短边）', 'look', 0.004, 0.02, 0.0005, 0.0085),
      R('halo', '外面那圈排线的宽', 'look', 0.4, 2, 0.01, 1),
      R('wave', '波浪起伏', 'look', 0, 1, 0.01, 0.7),
      R('every', '线条隔几帧重排一次（沸腾）', 'anim', 1, 12, 1, 4),
      B('sky', '天空排线 + 云', 'look', true),
      B('hills', '底下山坡 + 水面', 'look', true),
      B('boat', '水面上的小帆船', 'look', true),
      sec(R('hold', '一张素材 / 一个关键词最多停多久', 'anim', 0.8, 10, 0.01, 3))
    ]
  }
]

export const EB3N_IDS: ReadonlySet<string> = new Set(EB3N_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }

// ── 小工具 ──────────────────────────────────────────────────────────

const inset = (b: Box, d: number): Box => ({ x: b.x + d, y: b.y + d, w: Math.max(2, b.w - d * 2), h: Math.max(2, b.h - d * 2) })
const lerpBox = (a: Box, b: Box, k: number): Box => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k) })
const hexOk = (s: string, def: string): string => (/^#[0-9a-f]{6}$/i.test(s.trim()) ? s.trim() : def)

let paperTile: HTMLCanvasElement | null = null
/** 纸纹：一些淡淡的纤维和斑点 */
function paperPattern(): HTMLCanvasElement | null {
  if (paperTile || typeof document === 'undefined') return paperTile
  paperTile = document.createElement('canvas')
  paperTile.width = 256
  paperTile.height = 256
  const g = paperTile.getContext('2d')
  if (!g) return paperTile
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 1400; i += 1) {
    const v = 200 + Math.floor(hash(i * 3.3) * 50)
    g.fillStyle = `rgba(${v},${v - 6},${v - 16},0.5)`
    g.fillRect(hash(i * 1.1) * 256, hash(i * 2.3 + 4) * 256, 1 + hash(i * 5.1) * 1.5, 1 + hash(i * 6.7) * 1.5)
  }
  g.lineCap = 'round'
  for (let i = 0; i < 160; i += 1) {
    const x = hash(i * 7.7 + 1) * 256
    const y = hash(i * 8.9 + 2) * 256
    const a = hash(i * 9.1 + 3) * Math.PI
    const len = 4 + hash(i * 4.4) * 14
    g.strokeStyle = 'rgba(180,165,140,0.35)'
    g.lineWidth = 0.6
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x + Math.cos(a) * len * 0.5 + 2, y + Math.sin(a) * len * 0.5, x + Math.cos(a) * len, y + Math.sin(a) * len)
    g.stroke()
  }
  return paperTile
}

/** 一段文字的排版：按区块宽高定字号，最多 2 行（/ 强制换行，长句对半折） */
function textLayout(ctx: Ctx, text: string, zone: Box, maxSize: number, family: string, reserve: number): { lines: string[]; size: number } {
  let lines = text.split('/').map((s) => s.trim()).filter(Boolean)
  const flat = lines.join('')
  let size = Math.min(maxSize, (zone.h - reserve * 2) / (lines.length > 1 ? 2.2 : 1.15))
  setFont(ctx, size, { family, weight: 900 })
  const fits = (ls: string[]): boolean => Math.max(...ls.map((l) => ctx.measureText(l).width)) <= zone.w - reserve * 2
  if (lines.length === 1 && !fits(lines) && Array.from(flat).length >= 8) {
    const ch = Array.from(flat)
    const half = Math.ceil(ch.length / 2)
    lines = [ch.slice(0, half).join(''), ch.slice(half).join('')]
    size = Math.min(maxSize, (zone.h - reserve * 2) / 2.2)
    setFont(ctx, size, { family, weight: 900 })
  }
  const wide = Math.max(1, ...lines.map((l) => ctx.measureText(l).width))
  if (wide > zone.w - reserve * 2) size *= (zone.w - reserve * 2) / wide
  return { lines, size: Math.max(4, size) }
}

/** fat > 0：画遮罩用，字再描一圈粗边（字里的空洞、字和字之间的缝都填上，排线贴着整个词的外轮廓走，不钻进字里） */
function fillLines(g: Ctx, lines: string[], cx: number, cy: number, size: number, family: string, fat = 0): void {
  setFont(g, size, { family, weight: 900 })
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  lines.forEach((l, i) => {
    const y = cy + (i - (lines.length - 1) / 2) * size * 1.12
    if (fat > 0) {
      g.lineJoin = 'round'
      g.lineWidth = size * fat
      g.strokeText(l, cx, y)
    }
    g.fillText(l, cx, y)
  })
}

// ── 出场表 ──────────────────────────────────────────────────────────

type Show = { t: number; end: number; pict: Pict | null; text: string }

function materialsOf(v: MotionValues, tools: Tools, hold: number): Show[] {
  const at = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const out: Show[] = []
  at.forEach((x, k) => {
    const p = pictOf(tools.image(wstr(v, k ? `img${k + 1}` : 'img', '')) ?? null)
    if (Number.isFinite(x) && p) out.push({ t: x, end: x + hold, pict: p, text: '' })
  })
  if (!out.length) {
    const p = pictOf(tools.image(wstr(v, 'img', '')) ?? null)
    if (p) out.push({ t: 0.3, end: 0.3 + hold, pict: p, text: '' })
  }
  out.sort((a, b) => a.t - b.t)
  out.forEach((s, i) => {
    const n = out[i + 1]
    if (n) s.end = Math.min(s.end, n.t)
  })
  return out
}

function wordsOf(v: MotionValues, hold: number): Show[] {
  const out: Show[] = []
  for (const part of wstr(v, 'words', '').split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+(.+)$/)
    if (m) out.push({ t: parseFloat(m[1]), end: parseFloat(m[1]) + hold, pict: null, text: m[2].trim() })
  }
  out.sort((a, b) => a.t - b.t)
  out.forEach((s, i) => {
    const n = out[i + 1]
    if (n) s.end = Math.min(s.end, n.t)
  })
  return out
}

/** 有素材的时段（挨着的几张连成一段）：主画面让出一半地方的进度 0..1 */
function splitK(shows: Show[], t: number): number {
  let k = 0
  let i = 0
  while (i < shows.length) {
    const s0 = shows[i].t
    let e = shows[i].end
    while (i + 1 < shows.length && shows[i + 1].t - e < 0.35) e = Math.max(e, shows[++i].end)
    i += 1
    const inK = easeInOut(clamp01((t - s0 + 0.05) / 0.45))
    const outK = easeInOut(clamp01((t - e - 0.15) / 0.45))
    k = Math.max(k, inK * (1 - outK))
  }
  return k
}

// ── fx-eb3-hatch ────────────────────────────────────────────────────

let srcCv: HTMLCanvasElement | null = null

import { contentRect, solveHostCrop, drawHostCrop } from './hostFraming'
function paintHatch(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const frameSec = Math.max(1 / 120, item.frameSec ?? 1 / 30)
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot('eb3-hatch', work)
  if (!snap) return
  const face = faceRect(item, box, matted ? snap : null)
  const ink = hexOk(wstr(v, 'ink', '#171412'), '#171412')
  const accent = hexOk(wstr(v, 'accent', '#d8262c'), '#d8262c')
  const paper = hexOk(wstr(v, 'paper', '#f1ebde'), '#f1ebde')
  const every = clamp(Math.round(wnum(v, 'every', 4)), 1, 24)
  const boil = Math.floor(Math.floor(t / frameSec + 1e-6) / every)
  const step = Math.max(1.6, S * clamp(wnum(v, 'line', 0.0085), 0.002, 0.03))
  const lw = step * 0.42
  const haloK = clamp(wnum(v, 'halo', 1), 0.2, 3)
  const wave = clamp01(wnum(v, 'wave', 0.7))
  const gap = Math.max(2, S * 0.009)
  const frameHalo = S * 0.03 * haloK
  const q = 1 / Math.max(1, step * 0.55)
  const hold = clamp(wnum(v, 'hold', 3), 0.5, 20)
  const ckey = `${item.clipId ?? '?'}|${W}x${H}|${step.toFixed(2)}|${haloK}|${wave}|${boil}`
  const phase = boil * 0.42
  const mode = wstr(v, 'person', 'auto')
  const cutout = mode === 'cutout' ? matted : mode === 'window' ? false : matted

  // ── 版面：每块各占一块 ──
  const M = S * clamp(wnum(v, 'margin', 0.05), 0, 0.2)
  const panel: Box = { x: M, y: M, w: W - M * 2, h: H - M * 2 }
  const pad = S * 0.03
  const px0 = panel.x + pad
  const pw = panel.w - pad * 2
  const showSky = boolParam(v, 'sky', true)
  const showHills = boolParam(v, 'hills', true)
  const hillH = showHills ? H * (land ? 0.11 : 0.085) : 0
  const hillZ: Box = { x: panel.x, y: panel.y + panel.h - hillH, w: panel.w, h: hillH }
  const subH = H * (land ? 0.1 : 0.08)
  const subZ: Box = { x: px0, y: hillZ.y - subH - pad * 0.2, w: pw, h: subH }
  const kwH = H * (land ? 0.1 : 0.075)
  const kwZ: Box = { x: px0, y: subZ.y - kwH - pad * 0.2, w: pw, h: kwH }
  const title = wstr(v, 'title', '线描日记').trim()
  const titleH = title ? H * (land ? 0.12 : 0.085) : 0
  const titleZ: Box = { x: land ? px0 : px0, y: panel.y + pad * 0.7, w: land ? pw * 0.62 : pw, h: titleH }
  const skyZ: Box = { x: panel.x, y: panel.y, w: panel.w, h: titleZ.y + titleH - panel.y + pad * 0.6 }
  const Rz: Box = { x: px0, y: skyZ.y + skyZ.h + pad * 0.3, w: pw, h: kwZ.y - pad * 0.3 - (skyZ.y + skyZ.h + pad * 0.3) }

  // ── 背景：留白 + 纸 ──
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.fillStyle = '#fbfaf6'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = paper
  ctx.fillRect(panel.x, panel.y, panel.w, panel.h)
  const tile = paperPattern()
  if (tile) {
    const pat = ctx.createPattern(tile, 'repeat')
    if (pat) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(panel.x, panel.y, panel.w, panel.h)
      ctx.clip()
      ctx.globalCompositeOperation = 'multiply'
      ctx.globalAlpha = 0.55
      ctx.fillStyle = pat
      ctx.fillRect(panel.x, panel.y, panel.w, panel.h)
      ctx.restore()
    }
  }
  ctx.strokeStyle = ink
  ctx.lineWidth = Math.max(1, S * 0.0022)
  ctx.strokeRect(panel.x, panel.y, panel.w, panel.h)

  const haloOf = (key: string, f: () => Field | null, o: Partial<HaloOpt> & { width: number }): number[] =>
    cached(`${ckey}|${key}`, () => {
      const fld = f()
      if (!fld) return null
      return haloSegs(fld, { dir: 'v', step, sample: Math.max(0.8, step * 0.35), dash: 9, seed: boil + key.length, gap, wave, waveLen: S * 0.09, phase, ...o })
    })

  // ── 标题 ──
  let titleField: Field | null = null
  const titleFont = 'serif'
  const titleLay = title ? textLayout(ctx, title, titleZ, S * 0.11, titleFont, gap + S * 0.02 * haloK) : null
  const getTitleField = (): Field | null => {
    if (!titleLay || titleField) return titleField
    const th = Math.max(S * 0.012, titleLay.size * 0.26) * haloK
    titleField = fieldOf(titleZ, gap + th * 1.6, q, (g) => fillLines(g, titleLay.lines, titleZ.x + titleZ.w / 2, titleZ.y + titleZ.h / 2, titleLay.size, titleFont, 0.42))
    return titleField
  }

  // ── 天空：竖排线，两道波浪空白是云，标题四周让开 ──
  if (showSky && skyZ.h > 4) {
    const segs = cached(`${ckey}|sky|${round2(skyZ)}|${title}`, () => {
      const tf = getTitleField()
      const th = titleLay ? Math.max(S * 0.012, titleLay.size * 0.26) * haloK : 0
      const keep = gap + th * 1.5 + step * 2
      const f = (Math.PI * 2) / (panel.w * 0.55)
      const ph = boil * 0.05
      return hatchSegs(
        skyZ,
        (x, y) => {
          // 下沿波浪：天空的线在一道起伏的线上停下
          const bottom = skyZ.y + skyZ.h * (0.82 + 0.12 * Math.sin(x * f * 1.3 + 0.7 + ph))
          if (y > bottom) return false
          for (let k = 0; k < 2; k += 1) {
            const yc = skyZ.y + skyZ.h * (0.3 + 0.32 * k) + skyZ.h * 0.1 * Math.sin(x * f * (1 + k * 0.6) + k * 2.1 + ph)
            const th2 = skyZ.h * 0.055 * (0.55 + 0.45 * Math.sin(x * f * 2.2 + k * 4.4 + ph * 2))
            if (Math.abs(y - yc) < th2) return false
          }
          if (tf && sampleField(tf, x, y) < keep) return false
          return true
        },
        { dir: 'v', step: step * 1.25, sample: Math.max(0.8, step * 0.4), dash: 14, seed: boil }
      )
    })
    strokeSegs(ctx, segs, lw * 0.75, ink)
  }

  // ── 底下：山坡 + 小岛 + 水面 ──
  if (showHills && hillZ.h > 4) {
    const f = (Math.PI * 2) / (panel.w * 0.7)
    const ridge = (x: number): number => hillZ.y + hillZ.h * (0.22 + 0.1 * Math.sin(x * f + 1) + 0.05 * Math.sin(x * f * 2.6 + 2.2))
    const waterY = hillZ.y + hillZ.h * 0.52
    const segs = cached(`${ckey}|hill|${round2(hillZ)}`, () => [
      ...hatchSegs(hillZ, (x, y) => y > ridge(x) + step * 0.6 && y < waterY, { dir: 'v', step: step * 0.9, sample: Math.max(0.8, step * 0.4), dash: 0, seed: boil }),
      ...hatchSegs({ x: hillZ.x, y: waterY + step * 0.8, w: hillZ.w, h: hillZ.y + hillZ.h - waterY - step * 0.8 }, () => true, { dir: 'h', step: step * 1.15, sample: Math.max(0.8, step * 0.5), dash: 6, seed: boil + 3 })
    ])
    ctx.save()
    ctx.beginPath()
    ctx.rect(hillZ.x, hillZ.y, hillZ.w, hillZ.h)
    ctx.clip()
    strokeSegs(ctx, segs, lw, ink)
    // 山脊线
    ctx.strokeStyle = ink
    ctx.lineWidth = lw * 1.2
    ctx.beginPath()
    for (let x = hillZ.x; x <= hillZ.x + hillZ.w; x += step) {
      const y = ridge(x)
      if (x === hillZ.x) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
    // 黑色小岛：水线上几块实心剪影
    ctx.fillStyle = ink
    for (let k = 0; k < 4; k += 1) {
      const cx = hillZ.x + hillZ.w * (0.12 + k * 0.26 + (hash(k * 3.1) - 0.5) * 0.08)
      const iw = hillZ.w * (0.1 + hash(k * 5.7) * 0.1)
      const ih = hillZ.h * (0.06 + hash(k * 2.3) * 0.06)
      ctx.beginPath()
      ctx.moveTo(cx - iw / 2, waterY)
      for (let i = 0; i <= 10; i += 1) {
        const u = i / 10
        ctx.lineTo(cx - iw / 2 + iw * u, waterY - ih * Math.sin(u * Math.PI) * (0.75 + 0.25 * Math.sin(u * 9 + k)))
      }
      ctx.closePath()
      ctx.fill()
    }
    ctx.fillRect(hillZ.x, waterY - lw * 0.6, hillZ.w, lw * 1.2)
    if (boolParam(v, 'boat', true)) {
      // 小帆船：慢慢从左往右漂
      const bx = hillZ.x + hillZ.w * ((0.18 + t * 0.018) % 1)
      const by = waterY + hillZ.h * 0.2
      const bs = hillZ.h * 0.16
      ctx.save()
      ctx.fillStyle = paper
      ctx.fillRect(bx - bs * 1.4, by - bs * 0.1, bs * 2.8, bs * 0.55)
      ctx.fillStyle = ink
      ctx.beginPath()
      ctx.moveTo(bx - bs * 1.2, by)
      ctx.lineTo(bx + bs * 1.3, by)
      ctx.lineTo(bx + bs * 0.9, by + bs * 0.4)
      ctx.lineTo(bx - bs * 0.9, by + bs * 0.4)
      ctx.closePath()
      ctx.fill()
      ctx.fillRect(bx - lw * 0.7, by - bs * 2.2, lw * 1.4, bs * 2.2)
      ctx.lineWidth = lw * 0.8
      ctx.strokeStyle = ink
      ctx.beginPath()
      ctx.moveTo(bx, by - bs * 2.1)
      ctx.lineTo(bx + bs * 1.1, by - bs * 0.05)
      ctx.stroke()
      ctx.restore()
    }
    ctx.restore()
  }

  // ── 标题：粗宋体 + 外面一圈红色横排线 ──
  if (titleLay) {
    const th = Math.max(S * 0.012, titleLay.size * 0.26) * haloK
    const segs = haloOf(`title|${title}|${round2(titleZ)}`, getTitleField, { dir: 'h', width: th, clip: titleZ, waveLen: S * 0.06 })
    strokeSegs(ctx, segs, lw, accent, easeOut(clamp01(t / 0.9)), 'x', titleZ)
    const k = easeOut(clamp01((t - 0.1) / 0.5))
    ctx.save()
    ctx.globalAlpha = k
    ctx.fillStyle = ink
    fillLines(ctx, titleLay.lines, titleZ.x + titleZ.w / 2, titleZ.y + titleZ.h / 2 + (1 - k) * S * 0.02, titleLay.size, titleFont)
    ctx.restore()
  }

  // ── 主画面 + 素材框：有素材时分成两块 ──
  const mats = materialsOf(v, tools, hold)
  // 弹信息卡（withCards 给的 __cardK）也和素材一样分成两块：卡片放进素材框那块，人缩到下半
  const sk = Math.max(splitK(mats, t), clamp01(wnum(v, '__cardK', 0)))
  const g2 = pad * 0.25
  const splitMain: Box = land ? { x: Rz.x, y: Rz.y, w: Rz.w * 0.5 - g2, h: Rz.h } : { x: Rz.x, y: Rz.y + Rz.h * 0.48 + g2, w: Rz.w, h: Rz.h * 0.52 - g2 }
  const matZone: Box = land ? { x: Rz.x + Rz.w * 0.5 + g2, y: Rz.y, w: Rz.w * 0.5 - g2, h: Rz.h } : { x: Rz.x, y: Rz.y, w: Rz.w, h: Rz.h * 0.48 - g2 }
  v.__cardSlot = `${matZone.x},${matZone.y},${matZone.w},${matZone.h}`
  const mainZ = lerpBox(Rz, splitMain, sk)
  const ins = gap + frameHalo * 1.35
  const inner = inset(mainZ, ins)
  // 视频源：没抠像 = 本层；抠像 + 圆角框 = 原画（引擎给的 __orig）垫在人下面
  let src: CanvasImageSource = snap
  if (matted && !cutout) {
    const op = pictOf(tools.image(wstr(v, '__orig', '')) ?? null)
    if (op && typeof document !== 'undefined') {
      srcCv ??= document.createElement('canvas')
      if (srcCv.width !== W) srcCv.width = W
      if (srcCv.height !== H) srcCv.height = H
      const g = srcCv.getContext('2d')
      if (g) {
        g.setTransform(1, 0, 0, 1, 0, 0)
        g.clearRect(0, 0, W, H)
        g.fillStyle = paper
        g.fillRect(0, 0, W, H)
        g.drawImage(op.img, box.x, box.y, box.w, box.h)
        g.drawImage(snap, 0, 0)
        src = srcCv
      }
    }
  }
  // 横向长条不能用铺满的比例截掉头部。先留出头顶空间，再补两侧背景。
  const source = contentRect(box, W, H)
  const crop = solveHostCrop(source, inner, face, {headroom:.1,headFrac:.58})
  const sc = inner.w / crop.w
  const tx = inner.x - crop.x * sc
  const ty = inner.y - crop.y * sc
  const mainIn = easeOut(clamp01(t / 0.8))
  if (cutout) {
    // 抠像人形：人站在水里（底下一条横排线水面盖住下沿），人形外面一圈排线
    const groundH = inner.h * 0.11
    const personClip: Box = { x: inner.x, y: mainZ.y + ins * 0.4, w: inner.w, h: inner.y + inner.h - groundH * 0.4 - (mainZ.y + ins * 0.4) }
    const drawPerson = (g: Ctx): void => {
      g.save()
      g.beginPath()
      g.rect(personClip.x, personClip.y, personClip.w, personClip.h)
      g.clip()
      g.transform(sc, 0, 0, sc, tx, ty)
      g.drawImage(snap, 0, 0)
      g.restore()
    }
    const ph = Math.max(S * 0.012, frameHalo * 0.8)
    const segs = haloOf(`person|${round2(personClip)}|${Math.round(tx)}|${Math.round(ty)}`, () => fieldOf(personClip, gap + ph * 1.6, q, drawPerson), {
      width: ph,
      clip: { x: mainZ.x, y: mainZ.y, w: mainZ.w, h: personClip.y + personClip.h - mainZ.y - groundH * 0.3 }
    })
    strokeSegs(ctx, segs, lw, ink, mainIn, 'out')
    drawPerson(ctx)
    // 水面：纸色盖住人的下沿（上沿是一道波浪）+ 断开的横线，越往下断得越碎
    const gy = inner.y + inner.h - groundH
    const wf = (Math.PI * 2) / Math.max(20, mainZ.w * 0.35)
    const waterTop = (x: number): number => gy + groundH * 0.18 * Math.sin(x * wf + boil * 0.3) + groundH * 0.08 * Math.sin(x * wf * 2.7 + 1.3)
    const zb = mainZ.y + mainZ.h
    ctx.fillStyle = paper
    ctx.beginPath()
    ctx.moveTo(mainZ.x, zb)
    for (let x = mainZ.x; x <= mainZ.x + mainZ.w + 1; x += Math.max(2, step)) ctx.lineTo(x, waterTop(x) - lw)
    ctx.lineTo(mainZ.x + mainZ.w, zb)
    ctx.closePath()
    ctx.fill()
    const ground = cached(`${ckey}|ground|${round2(mainZ)}|${Math.round(gy)}`, () =>
      hatchSegs(
        { x: mainZ.x + step, y: gy - groundH * 0.3, w: mainZ.w - step * 2, h: zb - gy + groundH * 0.3 - step },
        (x, y) => y > waterTop(x) + step * 0.4 && hash(Math.floor(x / (step * 3)) * 7.1 + Math.floor(y / step) * 3.3 + boil) > ((y - gy) / Math.max(1, zb - gy)) * 0.55,
        { dir: 'h', step: step * 1.25, sample: Math.max(0.8, step * 0.5), dash: 5, seed: boil + 11 }
      )
    )
    strokeSegs(ctx, ground, lw, ink, mainIn, 'x', mainZ)
  } else {
    const rad = S * 0.028
    const segs = haloOf(`win|${round2(inner)}`, () => fieldOf(inner, gap + frameHalo * 1.6, q, (g) => g.fill(rrPath(inner.x, inner.y, inner.w, inner.h, rad))), { width: frameHalo, clip: mainZ })
    strokeSegs(ctx, segs, lw, ink, mainIn, 'out')
    ctx.save()
    ctx.clip(rrPath(inner.x, inner.y, inner.w, inner.h, rad))
    ctx.fillStyle = paper
    ctx.fillRect(inner.x, inner.y, inner.w, inner.h)
    drawHostCrop(ctx,src,source,crop,inner)
    ctx.restore()
    ctx.strokeStyle = ink
    ctx.lineWidth = lw * 1.3
    ctx.stroke(rrPath(inner.x, inner.y, inner.w, inner.h, rad))
  }

  // 素材框：最新开始的一张；换下一张时旧的先缩走、新的再弹出来
  const drawMat = (s: Show, k: number): void => {
    if (!s.pict || k <= 0.01) return
    const zi = inset(matZone, ins)
    const ar = clamp(s.pict.iw / s.pict.ih, 0.6, 2.2)
    let w = zi.w
    let h = w / ar
    if (h > zi.h) {
      h = zi.h
      w = h * ar
    }
    const r: Box = { x: zi.x + (zi.w - w) / 2, y: zi.y + (zi.h - h) / 2, w, h }
    const rad = S * 0.022
    const segs = haloOf(`mat|${round2(r)}`, () => fieldOf(r, gap + frameHalo * 1.6, q, (g) => g.fill(rrPath(r.x, r.y, r.w, r.h, rad))), { width: frameHalo, clip: matZone })
    const cx = r.x + r.w / 2
    const cy = r.y + r.h / 2
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(k, k)
    ctx.translate(-cx, -cy)
    strokeSegs(ctx, segs, lw, ink, clamp01(k * 1.2), 'out')
    const p = s.pict
    ctx.save()
    ctx.clip(rrPath(r.x, r.y, r.w, r.h, rad))
    const c = Math.max(r.w / p.iw, r.h / p.ih)
    ctx.drawImage(p.img, cx - (p.iw * c) / 2, cy - (p.ih * c) / 2, p.iw * c, p.ih * c)
    ctx.restore()
    ctx.strokeStyle = ink
    ctx.lineWidth = lw * 1.3
    ctx.stroke(rrPath(r.x, r.y, r.w, r.h, rad))
    ctx.restore()
  }
  let mi = -1
  for (let i = 0; i < mats.length; i += 1) if (mats[i].t <= t) mi = i
  if (mi >= 0) {
    const s = mats[mi]
    const prev = mats[mi - 1]
    const u = t - s.t
    if (prev && prev.end >= s.t - 0.05 && u < 0.3) drawMat(prev, 1 - easeInOut(u / 0.3))
    const delay = prev && prev.end >= s.t - 0.05 ? 0.25 : 0.3
    const kin = clamp(easeBack(clamp01((u - delay) / 0.45), 1.6), 0, 1.08)
    const kout = 1 - easeInOut(clamp01((t - s.end) / 0.3))
    drawMat(s, kin * kout)
  }

  // ── 关键词：粗黑字 + 外面一圈红色竖排线 ──
  const words = wordsOf(v, hold)
  let wi = -1
  for (let i = 0; i < words.length; i += 1) if (words[i].t <= t) wi = i
  if (wi >= 0 && t < words[wi].end + 0.3) {
    const s = words[wi]
    const lay = textLayout(ctx, s.text, kwZ, S * 0.08, 'sans', gap + S * 0.026 * haloK)
    const th = Math.max(S * 0.014, lay.size * 0.3) * haloK
    const cx = kwZ.x + kwZ.w / 2
    const cy = kwZ.y + kwZ.h / 2
    const segs = haloOf(`kw|${s.text}|${round2(kwZ)}`, () => fieldOf(kwZ, gap + th * 1.6, q, (g) => fillLines(g, lay.lines, cx, cy, lay.size, 'sans', 0.42)), { width: th, clip: kwZ, waveLen: S * 0.05 })
    const u = t - s.t
    const k = clamp(easeBack(clamp01(u / 0.4), 1.8), 0, 1.1) * (1 - easeInOut(clamp01((t - s.end) / 0.3)))
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(Math.max(0.01, k), Math.max(0.01, k))
    ctx.translate(-cx, -cy)
    strokeSegs(ctx, segs, lw, accent, clamp01(u / 0.55), 'out')
    ctx.fillStyle = ink
    fillLines(ctx, lay.lines, cx, cy, lay.size, 'sans')
    ctx.restore()
  }

  // ── 字幕：黑字 + 外面一圈横排线 ──
  // 选了别的字幕动画：照它画在字幕区里（没有横排线，字描一圈纸色边，压在排线上也看得清）
  const fxDone = trySubFx(ctx, v, subZ, { fg: ink, hl: accent, stroke: paper, family: 'sans', weight: 900, size: Math.min(S * 0.058, subZ.h / 2.9) })
  const sub = !fxDone && boolParam(v, 'subs', true) ? wstr(v, '__sub', '').replace(/\*\*/g, '').trim() : ''
  if (sub) {
    const subT = Math.max(0, wnum(v, '__subT', 0))
    const lay = textLayout(ctx, sub, subZ, S * 0.058, 'sans', gap + S * 0.014 * haloK)
    const th = Math.max(S * 0.009, lay.size * 0.26) * haloK
    const cx = subZ.x + subZ.w / 2
    const cy = subZ.y + subZ.h / 2
    const segs = haloOf(`sub|${sub}|${round2(subZ)}`, () => fieldOf(subZ, gap + th * 1.6, q, (g) => fillLines(g, lay.lines, cx, cy, lay.size, 'sans', 0.42)), { dir: 'h', width: th, clip: subZ, waveLen: S * 0.045 })
    strokeSegs(ctx, segs, lw * 0.9, ink, easeOut(clamp01(subT / 0.3)), 'x', subZ)
    ctx.fillStyle = ink
    fillLines(ctx, lay.lines, cx, cy, lay.size, 'sans')
  }
  ctx.restore()
}

export const EB3N_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-hatch': withCards(paintHatch, { paper: '#ffffff', edge: '#1a1a1a', fg: '#1a1a1a', accent: '#2f5bff' }, 'words')
}

/** 效果面板缩略图：纸 + 竖排线天空里两道云 + 中间圆角框外一圈排线 */
export function paintEb3nThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3N_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  ctx.fillStyle = '#fbfaf6'
  ctx.fillRect(0, 0, W, H)
  const m = S * 0.06
  ctx.fillStyle = '#f1ebde'
  ctx.fillRect(m, m, W - m * 2, H - m * 2)
  ctx.strokeStyle = '#171412'
  ctx.lineWidth = Math.max(0.8, S * 0.012)
  const step = Math.max(2.5, S * 0.035)
  const win = { x: W * 0.28, y: H * 0.34, w: W * 0.44, h: H * 0.42 }
  for (let x = m + step / 2; x < W - m; x += step)
    for (let y = m; y < H - m; y += 1.5) {
      const inWin = x > win.x - S * 0.1 && x < win.x + win.w + S * 0.1 && y > win.y - S * 0.1 && y < win.y + win.h + S * 0.1
      const near = x > win.x - S * 0.03 && x < win.x + win.w + S * 0.03 && y > win.y - S * 0.03 && y < win.y + win.h + S * 0.03
      const cloud = Math.abs(y - (H * 0.2 + Math.sin(x * 0.08) * H * 0.04)) < H * 0.03
      if (cloud || near || (inWin && Math.sin(x * 0.3 + y * 0.2) > 0.6) || y > H * 0.8) continue
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x, y + 1.5)
      ctx.stroke()
    }
  ctx.fillStyle = '#9a9a9a'
  ctx.fillRect(win.x, win.y, win.w, win.h)
  ctx.strokeRect(win.x, win.y, win.w, win.h)
  ctx.restore()
  return true
}
