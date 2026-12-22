/**
 * 视频效果「多层版式」第十六批：第十九种剪辑风格「复古印刷海报」（fx-eb3-print）。
 *
 * 照五张海报提炼：米色画布纹理的纸上，两三种油墨（玫红 + 鼠尾草绿 / 奶黄 + 正红 / 薄荷绿 + 粉 / 黑 + 红 / 单色砖红）；
 * 顶上一行撑满整幅的大标题，下面一排「词 × 词 × 词」小字；中间一块棋盘格 / 网格当舞台，主体（花、猫、人）站在格子前面、
 * 压住格子和标题一截；素材是圆角矩形窗（一组拼成便当格），重点字是竖着的油墨色块里的大字（拉麺）或一大块撑满的字（SPIDER / LILY）；
 * 胶囊条、× 号、圆点、竖排小字、最底下一段两端对齐的小字。整张纸压着一层画布纹理，人和素材可以印成单色 / 双色。
 *
 * 整条片子：
 * - 背后层：大标题（逐字盖章盖下来，第二色错版一点）、小字排、竖排小字、底部小段落、棋盘格舞台（每次出新东西，格子从左上往右下翻一遍色）、
 *   讲到重点时脸旁边空的那侧长出一条竖的油墨色块，里面竖排大字（放不下就改到身前）；
 * - 中间层：抠像人形（纸色描边，像贴上去的；可印成双色 / 单色），近景自动往下挪给标题和格子留地方；没抠像 = 一扇圆角窗；
 * - 前面层：下巴以下（或脸旁边）的便当格：素材圆角窗（先是一块平的油墨，再网点一样一粒粒印出画面）+ 编号色块 / 上一张素材 / 小棋盘；
 *   撑满的大字；× × × 小记号；最底下胶囊字幕条（效果收走时间线上的字幕）。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { trySubFx } from './fxEb3Subs'
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { rrPath } from './fxZen'
import { easeBack, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, hash, isMatted, pictOf, sec, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

/** 一套油墨：bg 纸、ink 主墨、ink2 第二色、light 印在主墨上的字、check 格子、dark / hi 人和素材印成双色时的暗部 / 亮部 */
type Theme = { bg: string; ink: string; ink2: string; light: string; check: string; dark: string; hi: string; pattern: string; font: string; tone: string; ghost: boolean }
const THEMES: Record<string, Theme> = {
  rose: { bg: '#f1e8d4', ink: '#d43a50', ink2: '#7fae76', light: '#f8f1e1', check: '#a8c89c', dark: '#b82c44', hi: '#f7efdc', pattern: 'checker', font: 'luckiest', tone: 'color', ghost: true },
  neko: { bg: '#dc4544', ink: '#f3ecbc', ink2: '#f3ecbc', light: '#dc4544', check: '#f3ecbc', dark: '#cf3a3b', hi: '#f6efc6', pattern: 'checker', font: 'unbounded', tone: 'duo', ghost: false },
  tour: { bg: '#f0ebde', ink: '#25b487', ink2: '#ec5a9c', light: '#f7f3e9', check: '#ef7fb2', dark: '#262626', hi: '#f2ede2', pattern: 'checker', font: 'unbounded', tone: 'mono', ghost: false },
  lily: { bg: '#ece5d7', ink: '#252525', ink2: '#c4221f', light: '#f3eee4', check: '#d8cfbf', dark: '#1f1f1f', hi: '#efe8db', pattern: 'none', font: 'heavy', tone: 'color', ghost: false },
  ramen: { bg: '#f3dfb0', ink: '#b2281d', ink2: '#b2281d', light: '#f7e8c4', check: '#c2493d', dark: '#a3221a', hi: '#f8e9c4', pattern: 'grid', font: 'unbounded', tone: 'duo', ghost: false }
}

export const EB3P_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-print',
    name: '复古印刷海报（整片：画布纹理纸 + 两三色油墨，撑满的大标题、小字排、棋盘格舞台，抠像人形站在格子前；素材是圆角便当格、重点是竖排油墨色块，胶囊字幕。加在抠好的人像层上）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '顶上的大标题（/ 换行；空 = 不要）', 'ROUGE'),
      T('tags', '标题下面一排小字（| 分隔，中间自动加 × 或圆点）', '选色|试色|不踩雷'),
      T('words', '重点字（「秒 文字」用 | 分隔；「大字/小字」斜杠后面是色块底部的一小段说明；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      T('side', '格子两边的竖排小字（左|右，空 = 不要）', ''),
      T('note', '最底下一段两端对齐的小字（空 = 不要）', ''),
      Sel('theme', '油墨', 'look', 'rose', [
        ['rose', '玫红 + 鼠尾草绿（米色纸）'],
        ['neko', '正红底 + 奶黄（反白）'],
        ['tour', '薄荷绿 + 粉（照片印成黑白）'],
        ['lily', '黑 + 红（米色纸）'],
        ['ramen', '单色砖红（照片印成双色）']
      ]),
      Sel('font', '标题字体', 'look', 'auto', [
        ['auto', '跟着油墨'],
        ['luckiest', '圆滚滚的粗体'],
        ['unbounded', '宽扁粗体'],
        ['anton', '窄高粗体'],
        ['poppins', '圆粗无衬线'],
        ['heavy', '中文粗黑']
      ]),
      Sel('tone', '人印成什么样', 'look', 'auto', [
        ['auto', '跟着油墨'],
        ['color', '原色'],
        ['duo', '双色（主墨 + 纸色）'],
        ['mono', '黑白']
      ]),
      Sel('mtone', '素材印成什么样', 'look', 'auto', [
        ['auto', '跟着油墨'],
        ['color', '原色'],
        ['duo', '双色'],
        ['mono', '黑白']
      ]),
      Sel('pattern', '舞台花纹', 'look', 'auto', [
        ['auto', '跟着油墨'],
        ['checker', '棋盘格'],
        ['grid', '网格线'],
        ['dots', '圆点阵'],
        ['none', '不要']
      ]),
      R('cells', '棋盘格横着几格', 'look', 4, 16, 1, 8),
      Sel('mlayout', '素材便当格', 'look', 'auto', [
        ['auto', '一张一种轮着换'],
        ['pair', '大窗 + 编号色块'],
        ['strip', '一条胶囊长窗'],
        ['trio', '大窗 + 上一张 + 编号']
      ]),
      Sel('person', '主画面', 'look', 'auto', [
        ['auto', '自动（抠了像 = 人形，没抠 = 圆角窗）'],
        ['cutout', '抠像人形'],
        ['window', '圆角窗']
      ]),
      B('outline', '人形外面一圈纸色描边（像贴上去的）', 'look', true),
      B('frame', '最外面一圈细框', 'look', true),
      R('texture', '画布纹理浓淡', 'look', 0, 1, 0.01, 0.55),
      R('scale', '人物大小（< 1 按底边缩小；近景会自动往下挪给标题和格子留地方）', 'transform', 0.6, 1.1, 0.01, 1),
      B('subs', '字幕画成胶囊条（收时间线上的字幕）', 'look', true),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（圆角便当格，按素材起点出来）`)),
      sec(R('hold', '一个重点字 / 一张素材最多停多久', 'anim', 0.8, 10, 0.01, 3.2)),
      sec(R('inSec', '印出来用时', 'anim', 0.15, 1.5, 0.01, 0.45))
    ]
  }
]

export const EB3P_IDS: ReadonlySet<string> = new Set(EB3P_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }

// ── 小工具 ──────────────────────────────────────────────────────────

const hex = (c: string): [number, number, number] => {
  const n = parseInt(c.replace('#', '').slice(0, 6), 16) || 0
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const intersects = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const canvas = (cv: HTMLCanvasElement | null, w: number, h: number): HTMLCanvasElement => {
  const c = cv ?? document.createElement('canvas')
  w = Math.max(1, Math.round(w))
  h = Math.max(1, Math.round(h))
  if (c.width !== w) c.width = w
  if (c.height !== h) c.height = h
  return c
}

/** 印刷颗粒：128×128 的静止噪声（-0.5..0.5），同一位置每帧一样，像纸上的颗粒而不是闪 */
let grain: Float32Array | null = null
function grainOf(): Float32Array {
  if (grain) return grain
  const g = new Float32Array(128 * 128)
  for (let i = 0; i < g.length; i += 1) g[i] = (hash(i * 0.731 + 3.1) + hash(i * 1.37 + 9.2)) / 2 - 0.5
  grain = g
  return g
}

/** 把一块画布原地印成双色 / 黑白（按亮度在暗部色和亮部色之间插，加一点颗粒）；color 不动 */
export function toneInPlace(g: Ctx, x: number, y: number, w: number, h: number, mode: string, dark: string, light: string): void {
  if (mode !== 'duo' && mode !== 'mono') return
  x = Math.max(0, Math.floor(x))
  y = Math.max(0, Math.floor(y))
  w = Math.min(g.canvas.width - x, Math.ceil(w))
  h = Math.min(g.canvas.height - y, Math.ceil(h))
  if (w < 1 || h < 1) return
  const img = g.getImageData(x, y, w, h)
  const d = img.data
  const gr = grainOf()
  const [dr, dg, db] = hex(dark)
  const [lr, lg, lb] = hex(light)
  const k = mode === 'mono' ? 1.35 : 1.5
  for (let j = 0; j < h; j += 1) {
    const row = ((y + j) & 127) * 128
    for (let i = 0; i < w; i += 1) {
      const p = (j * w + i) * 4
      if (d[p + 3] === 0) continue
      const L = (0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]) / 255
      const u = clamp01((L - 0.5) * k + 0.56 + gr[row + ((x + i) & 127)] * 0.16)
      const s = u * u * (3 - 2 * u)
      d[p] = dr + (lr - dr) * s
      d[p + 1] = dg + (lg - dg) * s
      d[p + 2] = db + (lb - db) * s
    }
  }
  g.putImageData(img, x, y)
}

/** 网点一粒粒印出来的遮罩：64×64 的噪声阈值图（2 像素一粒），th 0..1 = 印出来多少 */
let maskCv: HTMLCanvasElement | null = null
function dissolve(g: Ctx, w: number, h: number, th: number): void {
  if (th >= 1) return
  maskCv = canvas(maskCv, 64, 64)
  const m = maskCv.getContext('2d')
  if (!m) return
  const img = m.createImageData(64, 64)
  const cut = th * 255
  for (let i = 0; i < 64 * 64; i += 1) img.data[i * 4 + 3] = hash(i * 0.917 + 5.3) * 255 < cut ? 255 : 0
  m.putImageData(img, 0, 0)
  const pat = g.createPattern(maskCv, 'repeat')
  if (!pat) return
  pat.setTransform(new DOMMatrix().scale(2))
  g.save()
  g.imageSmoothingEnabled = false
  g.globalCompositeOperation = 'destination-in'
  g.fillStyle = pat
  g.fillRect(0, 0, w, h)
  g.restore()
}

/** 画布纹理（经纬线 + 颗粒），灰度、接近白，正片叠底压在整张上 */
let weaveCv: HTMLCanvasElement | null = null
function weave(): HTMLCanvasElement | null {
  if (weaveCv || typeof document === 'undefined') return weaveCv
  const N = 192
  const c = canvas(null, N, N)
  const g = c.getContext('2d')
  if (!g) return null
  const img = g.createImageData(N, N)
  const rows = Array.from({ length: N }, (_, i) => hash(i * 3.7 + 1.1))
  const cols = Array.from({ length: N }, (_, i) => hash(i * 5.3 + 7.7))
  for (let y = 0; y < N; y += 1) {
    for (let x = 0; x < N; x += 1) {
      // 一上一下的织纹：奇偶格横纤维 / 竖纤维轮流在上
      const over = ((x >> 1) + (y >> 1)) & 1
      const fib = over ? rows[y] : cols[x]
      const v = 255 - fib * 26 - hash(x * 12.9 + y * 78.2) * 22 - (over ? (y & 1) * 8 : (x & 1) * 8)
      const p = (y * N + x) * 4
      img.data[p] = v
      img.data[p + 1] = v
      img.data[p + 2] = v - 3
      img.data[p + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  weaveCv = c
  return c
}

// ── 字 ──────────────────────────────────────────────────────────────

type Line = { chars: string[]; ws: number[]; F: number; sx: number; asc: number; desc: number; total: number }

/** 一行字撑满 w、字身高 h：先按高定字号，再横向拉伸到撑满（拉伸 0.68–1.3，再长就缩字号，太短就居中留白） */
function lineOf(g: Ctx, text: string, font: string, w: number, h: number): Line {
  g.font = effectFont(font, 100)
  const chars = Array.from(text)
  const m = g.measureText(text)
  const asc0 = m.actualBoundingBoxAscent || 72
  const desc0 = Math.max(0, m.actualBoundingBoxDescent || 0)
  const ws0 = chars.map((c) => g.measureText(c).width)
  const nat = Math.max(1, ws0.reduce((s, x) => s + x, 0))
  let F = (100 * h) / Math.max(1, asc0 + desc0)
  let sx = w / ((nat * F) / 100)
  if (sx > 1.3) sx = 1.3
  if (sx < 0.68) {
    F *= sx / 0.68
    sx = 0.68
  }
  const ws = ws0.map((x) => (x * F * sx) / 100)
  return { chars, ws, F, sx, asc: (asc0 * F) / 100, desc: (desc0 * F) / 100, total: ws.reduce((s, x) => s + x, 0) }
}

/** 画一行（逐字盖章：stamp(i) 返回这个字的放大系数和透明度）；box 内按 align 放、竖直居中 */
function drawLine(g: Ctx, L: Line, font: string, box: Box, align: number, color: string, stamp: (i: number) => { k: number; a: number }, ghost?: { color: string; d: number }): void {
  const x0 = align < 0 ? box.x : align > 0 ? box.x + box.w - L.total : box.x + (box.w - L.total) / 2
  const mid = box.y + box.h / 2
  g.font = effectFont(font, L.F)
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  const pass = (col: string, d: number): void => {
    let x = x0
    L.chars.forEach((ch, i) => {
      const s = stamp(i)
      const w = L.ws[i]
      if (s.a > 0.01) {
        g.save()
        g.globalAlpha *= s.a
        g.translate(x + w / 2 + d, mid + d)
        g.scale(L.sx * s.k, s.k)
        g.fillStyle = col
        g.fillText(ch, 0, (L.asc - L.desc) / 2)
        g.restore()
      }
      x += w
    })
  }
  if (ghost) pass(ghost.color, ghost.d)
  pass(color, 0)
}

/** 竖排：每个字一格，从上往下排进 box（字大小 = 格子） */
function drawColumn(g: Ctx, text: string, font: string, box: Box, color: string, stamp: (i: number) => { k: number; a: number }): void {
  const chars = Array.from(text.replace(/\s+/g, ''))
  if (!chars.length) return
  const cell = Math.min(box.w, box.h / chars.length)
  const F = cell * 0.9
  const y0 = box.y + (box.h - cell * chars.length) / 2
  g.font = effectFont(font, F)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  chars.forEach((ch, i) => {
    const s = stamp(i)
    if (s.a <= 0.01) return
    g.save()
    g.globalAlpha *= s.a
    g.translate(box.x + box.w / 2, y0 + cell * (i + 0.5))
    g.scale(s.k, s.k)
    g.fillStyle = color
    g.fillText(ch, 0, F * 0.04)
    g.restore()
  })
}

/** 两端对齐的小段落（最多 maxLines 行）：有空格按词，没空格按字 */
function justified(g: Ctx, text: string, box: Box, size: number, color: string, maxLines: number, reveal = 1): void {
  g.font = effectFont('poppins', size)
  const spaced = /\s/.test(text.trim())
  const toks = spaced ? text.trim().split(/\s+/) : Array.from(text.replace(/\s+/g, ''))
  const gapMin = spaced ? size * 0.35 : size * 0.05
  const lines: string[][] = []
  let cur: string[] = []
  let w = 0
  for (const tk of toks) {
    const tw = g.measureText(tk).width
    if (cur.length && w + gapMin + tw > box.w) {
      lines.push(cur)
      cur = []
      w = 0
    }
    w += (cur.length ? gapMin : 0) + tw
    cur.push(tk)
  }
  if (cur.length) lines.push(cur)
  const shown = lines.slice(0, maxLines)
  const lh = size * 1.3
  g.fillStyle = color
  g.textAlign = 'left'
  g.textBaseline = 'middle'
  const total = shown.reduce((s, l) => s + l.length, 0)
  let n = 0
  shown.forEach((l, li) => {
    const ws = l.map((tk) => g.measureText(tk).width)
    const sum = ws.reduce((s, x) => s + x, 0)
    const last = li === shown.length - 1 && lines.length <= maxLines
    const gap = l.length > 1 && !last ? (box.w - sum) / (l.length - 1) : gapMin
    let x = box.x
    l.forEach((tk, i) => {
      n += 1
      if (n / Math.max(1, total) <= reveal + 1e-6) g.fillText(tk, x, box.y + lh * (li + 0.5))
      x += ws[i] + gap
    })
  })
}

/** × 号 */
function cross(g: Ctx, x: number, y: number, r: number, color: string, rot = 0): void {
  g.save()
  g.translate(x, y)
  g.rotate(rot)
  g.strokeStyle = color
  g.lineWidth = Math.max(1.2, r * 0.55)
  g.lineCap = 'butt'
  g.beginPath()
  g.moveTo(-r, -r)
  g.lineTo(r, r)
  g.moveTo(r, -r)
  g.lineTo(-r, r)
  g.stroke()
  g.restore()
}

// ── 出场表 ──────────────────────────────────────────────────────────

type Show = { t: number; end: number; text: string; pict: Pict | null; slot: number; idx: number }

function timed(raw: string, hold: number): Show[] {
  const out: Show[] = []
  for (const part of raw.split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+(.+)$/)
    if (m) out.push({ t: parseFloat(m[1]), end: parseFloat(m[1]) + hold, text: m[2].trim(), pict: null, slot: -1, idx: 0 })
  }
  return out
}

/** 同一种一次只在一个：下一个出来，上一个就收走 */
function chain(list: Show[]): Show[] {
  list.sort((a, b) => a.t - b.t)
  list.forEach((s, i) => {
    s.idx = i
    const n = list[i + 1]
    if (n) s.end = Math.min(s.end, n.t)
  })
  return list
}

// ── fx-eb3-print ────────────────────────────────────────────────────

let personCv: HTMLCanvasElement | null = null
let edgeCv: HTMLCanvasElement | null = null
const cellCvs: HTMLCanvasElement[] = []

function paintPrint(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot('eb3-print', work)
  if (!snap || typeof document === 'undefined') return
  const th = THEMES[wstr(v, 'theme', 'rose')] ?? THEMES.rose
  const pick = (key: string, auto: string): string => {
    const s = wstr(v, key, 'auto')
    return s === 'auto' ? auto : s
  }
  const font = pick('font', th.font)
  const tone = pick('tone', th.tone)
  const mtone = pick('mtone', th.tone)
  const pattern = pick('pattern', th.pattern)
  const hold = clamp(wnum(v, 'hold', 3.2), 0.5, 20)
  const inSec = clamp(wnum(v, 'inSec', 0.45), 0.1, 2)
  const cutout = wstr(v, 'person', 'auto') === 'window' ? false : matted
  const stampAt = (t0: number, step: number) => (i: number) => {
    const e = clamp01((t - t0 - i * step) / 0.2)
    return { k: 1 + (1 - easeOut(e)) * 0.7, a: clamp01(e * 2.5) }
  }

  // ── 版面（从上往下：标题 → 小字排 → 舞台 → 字幕 → 小段落） ──
  const M = S * 0.045
  const title = wstr(v, 'title', 'ROUGE').trim()
  const tLines = title ? title.split('/').map((s) => s.trim()).filter(Boolean) : []
  const titleZ: Box = { x: M, y: H * (land ? 0.04 : 0.028), w: W - M * 2, h: tLines.length ? H * (land ? 0.17 : tLines.length > 1 ? 0.16 : 0.125) : 0 }
  const tags = wstr(v, 'tags', '选色|试色|不踩雷').split('|').map((s) => s.trim()).filter(Boolean)
  const tagSize = S * 0.03
  const tagY = titleZ.y + titleZ.h + (tLines.length ? H * 0.014 : 0)
  const tagsH = tags.length ? tagSize * 1.6 : 0
  const note = wstr(v, 'note', '').trim()
  const noteSize = S * 0.022
  const noteH = note ? noteSize * 1.3 * 2 + S * 0.02 : 0
  const subZ: Box = { x: M, y: H - M - noteH - S * 0.11, w: W - M * 2, h: S * 0.1 }
  const stage0: Box = land
    ? { x: W * 0.2, y: tagY + tagsH + H * 0.03, w: W * 0.6, h: 0 }
    : { x: W * 0.1, y: tagY + tagsH + H * 0.022, w: W * 0.8, h: 0 }
  stage0.h = Math.max(S * 0.2, subZ.y - S * 0.03 - stage0.y)
  const cols = Math.round(clamp(wnum(v, 'cells', 8), 3, 20))
  const cs = stage0.w / cols
  const rows = Math.max(2, Math.floor(stage0.h / cs))
  const stage: Box = { x: stage0.x, y: stage0.y + (stage0.h - rows * cs) / 2, w: stage0.w, h: rows * cs }

  // ── 人：scale < 1 按底边中点缩小；近景头顶太高时整个人往下挪，头顶落在舞台上沿往下一点 ──
  const face0 = faceRect(item, box, matted ? snap : null)
  const ps = cutout ? clamp(wnum(v, 'scale', 1), 0.5, 1.3) : 1
  const ax = W / 2
  const ay = H
  const headTop0 = ay + (face0.y - face0.h * 0.35 - ay) * ps
  const dy = cutout ? clamp(stage.y + S * 0.03 - headTop0, 0, H * (land ? 0.22 : 0.18)) : 0
  // 圆角窗（没抠像）：窗按脸取景
  const win: Box = { x: stage.x - S * 0.02, y: stage.y, w: stage.w + S * 0.04, h: Math.min(stage.h, H * (land ? 0.62 : 0.5)) }
  const wsc = Math.max(win.w / box.w, win.h / box.h) * (land ? 1 : 1.12)
  const wtx = clamp(win.x + win.w / 2 - (face0.x + face0.w / 2) * wsc, win.x + win.w - (box.x + box.w) * wsc, win.x - box.x * wsc)
  const wty = clamp(win.y + win.h * 0.38 - (face0.y + face0.h / 2) * wsc, win.y + win.h - (box.y + box.h) * wsc, win.y - box.y * wsc)
  const placePerson = (g: Ctx): void => {
    if (cutout) {
      g.translate(ax, ay + dy)
      g.scale(ps, ps)
      g.translate(-ax, -ay)
    } else g.setTransform(wsc, 0, 0, wsc, wtx, wty)
  }
  const face: Box = cutout
    ? { x: ax + (face0.x - ax) * ps, y: ay + (face0.y - ay) * ps + dy, w: face0.w * ps, h: face0.h * ps }
    : { x: face0.x * wsc + wtx, y: face0.y * wsc + wty, w: face0.w * wsc, h: face0.h * wsc }
  const fcx = face.x + face.w / 2
  const chin = face.y + face.h * 1.05
  const faceGuard: Box = { x: face.x - S * 0.03, y: face.y - face.h * 0.4, w: face.w + S * 0.06, h: face.h * 1.5 }
  const awaySide = fcx > W / 2 ? -1 : 1

  // 前面层：下巴以下那块；太矮就挪到脸旁边空得多的一侧
  const frontTop = Math.max(chin + S * 0.03, cutout ? H * (land ? 0.52 : 0.56) : win.y + win.h * 0.72)
  let frontZ: Box = { x: M + S * 0.01, y: frontTop, w: W - M * 2 - S * 0.02, h: Math.max(0, subZ.y - S * 0.025 - frontTop) }
  if (frontZ.h < H * 0.13) {
    const leftRoom = face.x - M - S * 0.03
    const rightRoom = W - M - (face.x + face.w) - S * 0.03
    const y = face.y + face.h * 0.3
    const h = Math.max(0, subZ.y - S * 0.025 - y)
    if (Math.max(leftRoom, rightRoom) > W * 0.22)
      frontZ = leftRoom >= rightRoom ? { x: M, y, w: leftRoom, h } : { x: face.x + face.w + S * 0.03, y, w: rightRoom, h }
  }

  // 素材 + 重点字
  const at = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const mats: Show[] = []
  // 素材片段结束后引擎就不再给画面了，所以按起点建表（没画面的也算一个，编号才不会从头数）
  at.forEach((x, k) => {
    const p = pictOf(tools.image(wstr(v, k ? `img${k + 1}` : 'img', '')) ?? null)
    if (Number.isFinite(x)) mats.push({ t: x, end: x + hold, text: '', pict: p, slot: k, idx: 0 })
  })
  chain(mats)
  const words = chain(timed(wstr(v, 'words', ''), hold))
  const showAt = (list: Show[], tail: number): Show | null => {
    let cur: Show | null = null
    for (const s of list) if (s.t <= t + 1e-6) cur = s
    return cur && t < cur.end + tail ? cur : null
  }
  const events = [...mats, ...words].map((s) => s.t).sort((a, b) => a - b)

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.fillStyle = th.bg
  ctx.fillRect(0, 0, W, H)

  // ── 背后层 ──
  if (boolParam(v, 'frame', true)) {
    const k = easeOut(clamp01(t / 0.6))
    const inset = S * 0.022
    ctx.save()
    ctx.strokeStyle = th.ink2
    ctx.lineWidth = Math.max(1.5, S * 0.006)
    const p = rrPath(inset, inset, W - inset * 2, H - inset * 2, S * 0.006)
    ctx.setLineDash([(W + H) * 2 * k, (W + H) * 2])
    ctx.stroke(p)
    ctx.restore()
  }

  // 大标题：逐字盖章，第二色错版一点
  if (tLines.length) {
    const lh = titleZ.h / tLines.length
    let n = 0
    tLines.forEach((s, li) => {
      const L = lineOf(ctx, s, font, titleZ.w, lh * 0.94)
      const base = n
      n += L.chars.length
      drawLine(ctx, L, font, { x: titleZ.x, y: titleZ.y + lh * li, w: titleZ.w, h: lh }, 0, th.ink, (i) => stampAt(0.05, 0.07)(base + i), th.ghost ? { color: th.ink2, d: S * 0.007 } : undefined)
    })
  }

  // 小字排：词 × 词 × 词（ink2 ≠ ink 时记号用第二色）
  if (tags.length) {
    const sepDot = th.pattern === 'grid'
    const toks: Array<{ s: string; sep: boolean }> = []
    if (sepDot) toks.push({ s: '', sep: true })
    tags.forEach((s, i) => {
      if (i) toks.push({ s: '', sep: true })
      toks.push({ s, sep: false })
    })
    if (sepDot) toks.push({ s: '', sep: true })
    ctx.font = effectFont('poppins', tagSize)
    const ws = toks.map((tk) => (tk.sep ? tagSize * 0.7 : ctx.measureText(tk.s).width))
    const span = W - M * 2 - S * 0.04
    const gap = Math.max(tagSize * 0.6, (span - ws.reduce((s, x) => s + x, 0)) / Math.max(1, toks.length - 1))
    let x = W / 2 - (ws.reduce((s, x2) => s + x2, 0) + gap * (toks.length - 1)) / 2
    const cy = tagY + tagsH / 2
    const k = clamp01((t - 0.35) / 0.5)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    toks.forEach((tk, i) => {
      if ((i + 1) / toks.length <= k + 1e-6) {
        if (tk.sep) {
          if (sepDot) {
            ctx.fillStyle = th.ink
            ctx.beginPath()
            ctx.arc(x + ws[i] / 2, cy, tagSize * 0.28, 0, Math.PI * 2)
            ctx.fill()
          } else cross(ctx, x + ws[i] / 2, cy, tagSize * 0.26, th.ink2 !== th.ink ? th.ink2 : th.ink)
        } else {
          ctx.fillStyle = th.ink
          ctx.fillText(tk.s, x, cy + tagSize * 0.05)
        }
      }
      x += ws[i] + gap
    })
  }

  // 舞台花纹（进场：从左上往右下一格格长出来；之后每出一个新东西，格子沿对角线翻一遍色）
  if (pattern !== 'none') {
    ctx.save()
    ctx.fillStyle = th.check
    ctx.strokeStyle = th.check
    const diag = cols + rows
    if (pattern === 'grid') {
      ctx.lineWidth = Math.max(1, S * 0.0035)
      for (let i = 0; i <= cols; i += 1) {
        const k = easeOut(clamp01((t - 0.15 - (i / cols) * 0.5) / 0.4))
        if (k <= 0) continue
        ctx.beginPath()
        ctx.moveTo(stage.x + i * cs, stage.y)
        ctx.lineTo(stage.x + i * cs, stage.y + stage.h * k)
        ctx.stroke()
      }
      for (let j = 0; j <= rows; j += 1) {
        const k = easeOut(clamp01((t - 0.15 - (j / rows) * 0.5) / 0.4))
        if (k <= 0) continue
        ctx.beginPath()
        ctx.moveTo(stage.x, stage.y + j * cs)
        ctx.lineTo(stage.x + stage.w * k, stage.y + j * cs)
        ctx.stroke()
      }
      // 网格上每次出新东西：一格实心块沿对角线扫过去
      for (const e of events) {
        const u = (t - e) / 0.55
        if (u < 0 || u > 1) continue
        const d = Math.floor(u * diag)
        for (let i = 0; i < cols; i += 1) {
          const j = d - i
          if (j >= 0 && j < rows && (i + j) % 3 === 0) ctx.fillRect(stage.x + i * cs, stage.y + j * cs, cs, cs)
        }
      }
    } else {
      for (let j = 0; j < rows; j += 1) {
        for (let i = 0; i < cols; i += 1) {
          const dd = (i + j) / diag
          const ein = easeBack(clamp01((t - 0.15 - dd * 0.7) / 0.22), 1.4)
          if (ein <= 0.01) continue
          let flips = 0
          let last = -1
          for (const e of events) {
            const at2 = e + dd * 0.45
            if (t >= at2) {
              flips += 1
              last = at2
            }
          }
          const on = (i + j + flips) % 2 === 0
          const p = last < 0 ? 1 : easeOut(clamp01((t - last) / 0.16))
          const k = (on ? p : 1 - p) * ein
          if (k <= 0.01) continue
          const cx = stage.x + (i + 0.5) * cs
          const cy = stage.y + (j + 0.5) * cs
          if (pattern === 'dots') {
            ctx.beginPath()
            ctx.arc(cx, cy, cs * 0.2 * k, 0, Math.PI * 2)
            ctx.fill()
          } else ctx.fillRect(cx - (cs * k) / 2, cy - (cs * k) / 2, cs * k + 0.5, cs * k + 0.5)
        }
      }
    }
    ctx.restore()
  }

  // 格子两边的竖排小字
  const side = wstr(v, 'side', '').split('|').map((s) => s.trim())
  side.slice(0, 2).forEach((s, i) => {
    if (!s) return
    const cw = Math.min(S * 0.04, (stage.x - S * 0.03) * 0.8)
    if (cw < S * 0.015) return
    const x = i === 0 ? stage.x - cw - S * 0.012 : stage.x + stage.w + S * 0.012
    const n = Array.from(s).length
    drawColumn(ctx, s, 'unbounded', { x, y: stage.y, w: cw, h: Math.min(stage.h * 0.5, n * cw * 1.25) }, th.ink, stampAt(0.5 + i * 0.2, 0.05))
  })

  // 重点字：脸旁边空的那侧一条竖的油墨色块，压在头发 / 肩膀上（不碰脸）；放不下就到身前变成撑满的大字
  const word = showAt(words, 0.3)
  // 闭包里赋值，初值写成断言免得 TS 把它收窄成 null
  let frontWord = null as Show | null
  const wordPanel = (): void => {
    if (!word) return
    const [big, small] = word.text.split('/').map((s) => s.trim())
    const left = awaySide < 0
    const room = left ? face.x - S * 0.03 - stage.x : stage.x + stage.w - (face.x + face.w) - S * 0.03
    const pw = Math.min(room, W * 0.24, S * 0.24)
    if (pw >= W * 0.14 && big) {
      const e = clamp01((t - word.t) / inSec)
      const out = clamp01((t - word.end) / 0.3)
      const n = Array.from(big).length
      // 色块按字数定高，下沿不碰前面层（便当格 / 字幕）
      const bottom = Math.min(stage.y + stage.h, (frontZ.h > H * 0.06 ? frontZ.y : subZ.y) - S * 0.03)
      const ph0 = Math.min(bottom - stage.y - S * 0.015, n * pw * 0.86 + pw * 0.3 + (small ? pw * 0.75 : 0))
      const ph = ph0 * easeOut(e) * (1 - easeOut(out))
      const px = left ? stage.x + S * 0.01 : stage.x + stage.w - pw - S * 0.01
      const py = stage.y + S * 0.015
      if (ph > 2) {
        ctx.save()
        const path = rrPath(px, py, pw, ph, pw * 0.22)
        ctx.fillStyle = th.ink
        ctx.fill(path)
        ctx.clip(path)
        const smallH = small ? Math.min(pw * 0.7, ph0 * 0.3) : 0
        drawColumn(ctx, big, font === 'luckiest' || font === 'anton' ? 'heavy' : font, { x: px + pw * 0.12, y: py + pw * 0.12, w: pw * 0.76, h: ph0 - pw * 0.24 - smallH }, th.light, stampAt(word.t + inSec * 0.6, 0.08))
        if (small) justified(ctx, small, { x: px + pw * 0.1, y: py + ph0 - smallH - pw * 0.06, w: pw * 0.8, h: smallH }, Math.max(6, pw * 0.1), th.light, 4, clamp01((t - word.t - inSec) / 0.6))
        ctx.restore()
      }
    } else frontWord = word
  }

  // ── 中间层：主画面 ──
  personCv = canvas(personCv, W, H)
  const pg = personCv.getContext('2d')
  if (pg) {
    pg.setTransform(1, 0, 0, 1, 0, 0)
    pg.clearRect(0, 0, W, H)
    pg.save()
    if (!cutout) {
      // 圆角窗：抠了像但选了窗就把原画垫在下面
      pg.beginPath()
      pg.rect(win.x, win.y, win.w, win.h)
      pg.clip()
      placePerson(pg)
      const op = matted ? pictOf(tools.image(wstr(v, '__orig', '')) ?? null) : null
      if (op) pg.drawImage(op.img, box.x, box.y, box.w, box.h)
      pg.drawImage(snap, 0, 0)
    } else {
      placePerson(pg)
      pg.drawImage(snap, 0, 0)
    }
    pg.restore()
    const zone = cutout ? { x: 0, y: Math.max(0, face.y - face.h), w: W, h: H } : win
    toneInPlace(pg, zone.x, zone.y, zone.w, zone.h, tone, th.dark, th.hi)
    const k = easeBack(clamp01((t - 0.05) / 0.5), 1.3)
    ctx.save()
    if (k < 1) {
      // 进场：人从底边往上弹一下
      ctx.translate(0, (1 - k) * H * 0.12)
    }
    ctx.globalAlpha = clamp01(t / 0.25)
    if (cutout) {
      if (boolParam(v, 'outline', true)) {
        edgeCv = canvas(edgeCv, W, H)
        const eg = edgeCv.getContext('2d')
        if (eg) {
          const r = Math.max(2, S * 0.007)
          eg.setTransform(1, 0, 0, 1, 0, 0)
          eg.globalCompositeOperation = 'source-over'
          eg.clearRect(0, 0, W, H)
          for (let a = 0; a < 12; a += 1) eg.drawImage(personCv, Math.cos((a / 12) * Math.PI * 2) * r, Math.sin((a / 12) * Math.PI * 2) * r)
          // 描边要硬边（发丝的半透明会糊成一圈雾）：alpha 过阈值就是实的
          const y0 = 0
          const img = eg.getImageData(0, y0, W, H - y0)
          const d = img.data
          const [hr, hg, hb] = hex(th.hi)
          for (let p = 0; p < d.length; p += 4) {
            const on = d[p + 3] > 110
            d[p] = hr
            d[p + 1] = hg
            d[p + 2] = hb
            d[p + 3] = on ? 255 : 0
          }
          eg.putImageData(img, 0, y0)
          ctx.drawImage(edgeCv, 0, 0)
        }
      }
      ctx.drawImage(personCv, 0, 0)
    } else {
      const path = rrPath(win.x, win.y, win.w, win.h, S * 0.05)
      ctx.save()
      ctx.clip(path)
      ctx.drawImage(personCv, 0, 0)
      ctx.restore()
    }
    ctx.restore()
  }

  wordPanel()
  // 底部小段落（压在身体上，印刷版面的一部分）
  if (note) justified(ctx, note, { x: M + S * 0.01, y: H - M - noteH + S * 0.01, w: W - M * 2 - S * 0.02, h: noteH }, noteSize, th.ink, 2, clamp01((t - 0.6) / 0.8))

  // ── 前面层：便当格素材 + 撑满的大字（只在下巴以下 / 脸旁边，碰到脸就不画那一格） ──
  const mat = showAt(mats, 0.35)
  if (frontZ.h > H * 0.06 && (mat || frontWord)) {
    let mz: Box | null = null
    let wz: Box | null = null
    const horiz = frontZ.w >= frontZ.h
    if (mat && frontWord) {
      if (horiz) {
        const ww = frontZ.w * 0.32
        const wordLeft = awaySide > 0
        wz = { x: wordLeft ? frontZ.x : frontZ.x + frontZ.w - ww, y: frontZ.y, w: ww, h: frontZ.h }
        mz = { x: wordLeft ? frontZ.x + ww + S * 0.02 : frontZ.x, y: frontZ.y, w: frontZ.w - ww - S * 0.02, h: frontZ.h }
      } else {
        const wh = frontZ.h * 0.3
        wz = { x: frontZ.x, y: frontZ.y + frontZ.h - wh, w: frontZ.w, h: wh }
        mz = { x: frontZ.x, y: frontZ.y, w: frontZ.w, h: frontZ.h - wh - S * 0.02 }
      }
    } else if (mat) mz = frontZ
    else wz = frontZ

    if (mat && mz) {
      const kinds = ['pair', 'strip', 'trio']
      const want = wstr(v, 'mlayout', 'auto')
      const kind = kinds.includes(want) ? want : kinds[mat.idx % 3]
      const prev = mat.idx > 0 ? mats[mat.idx - 1] : null
      type Cell = { b: Box; r: number; role: 'mat' | 'prev' | 'ink' | 'check' }
      const cells: Cell[] = []
      const g2 = S * 0.02
      const rr = S * 0.04
      const hz = mz.w >= mz.h
      if (kind === 'strip') {
        const h = Math.min(mz.h, mz.w * 0.42)
        cells.push({ b: { x: mz.x, y: mz.y + (mz.h - h) / 2, w: mz.w, h }, r: h / 2, role: 'mat' })
      } else {
        const big = kind === 'trio' ? 0.6 : 0.68
        const mainB: Box = hz ? { x: mz.x, y: mz.y, w: mz.w * big, h: mz.h } : { x: mz.x, y: mz.y, w: mz.w, h: mz.h * big }
        const rest: Box = hz ? { x: mz.x + mz.w * big + g2, y: mz.y, w: mz.w * (1 - big) - g2, h: mz.h } : { x: mz.x, y: mz.y + mz.h * big + g2, w: mz.w, h: mz.h * (1 - big) - g2 }
        // 大窗放离脸远的那一边
        const flip = hz && awaySide > 0 ? false : hz
        const A = flip ? { ...mainB, x: mz.x + mz.w - mainB.w } : mainB
        const Bx = flip ? { ...rest, x: mz.x } : rest
        cells.push({ b: A, r: rr, role: 'mat' })
        if (kind === 'pair') cells.push({ b: Bx, r: rr, role: 'ink' })
        else {
          const s1: Box = hz ? { ...Bx, h: (Bx.h - g2) * 0.58 } : { ...Bx, w: (Bx.w - g2) * 0.58 }
          const s2: Box = hz ? { ...Bx, y: Bx.y + s1.h + g2, h: Bx.h - s1.h - g2 } : { ...Bx, x: Bx.x + s1.w + g2, w: Bx.w - s1.w - g2 }
          cells.push({ b: s1, r: rr, role: prev?.pict ? 'prev' : 'check' })
          cells.push({ b: s2, r: rr, role: 'ink' })
        }
      }
      const out = clamp01((t - mat.end) / 0.35)
      cells.forEach((c, ci) => {
        if (intersects(c.b, faceGuard)) return
        const e = easeBack(clamp01((t - mat.t - ci * 0.08) / (inSec * 0.8)), 1.4)
        const o = easeOut(clamp01(out * 1.6 - (cells.length - 1 - ci) * 0.2))
        const k = e * (1 - o)
        if (k <= 0.01) return
        const b = c.b
        ctx.save()
        ctx.translate(b.x + b.w / 2, b.y + b.h / 2)
        ctx.scale(k, k)
        ctx.translate(-b.w / 2, -b.h / 2)
        const path = rrPath(0, 0, b.w, b.h, c.r)
        if (c.role === 'ink') {
          ctx.fillStyle = th.ink
          ctx.fill(path)
          // 编号：N°01 + 一排 × 号
          const L = lineOf(ctx, `N°${String(mat.idx + 1).padStart(2, '0')}`, 'unbounded', b.w * 0.78, Math.min(b.h * 0.26, b.w * 0.24))
          drawLine(ctx, L, 'unbounded', { x: b.w * 0.11, y: b.h * 0.18, w: b.w * 0.78, h: Math.min(b.h * 0.26, b.w * 0.24) }, 0, th.light, stampAt(mat.t + inSec * 0.5, 0.05))
          const cr = Math.min(b.w, b.h) * 0.045
          for (let i = 0; i < 3; i += 1) cross(ctx, b.w * (0.3 + i * 0.2), b.h * 0.72, cr * (1 - i * 0.22), th.light)
        } else if (c.role === 'check') {
          ctx.save()
          ctx.clip(path)
          ctx.fillStyle = th.bg
          ctx.fillRect(0, 0, b.w, b.h)
          ctx.fillStyle = th.ink2
          const q = Math.min(b.w, b.h) / 4
          for (let y = 0; y * q < b.h; y += 1) for (let x = 0; x * q < b.w; x += 1) if ((x + y) % 2 === 0) ctx.fillRect(x * q, y * q, q, q)
          ctx.restore()
          ctx.lineWidth = Math.max(1.5, S * 0.004)
          ctx.strokeStyle = th.ink2
          ctx.stroke(path)
        } else {
          const src = c.role === 'mat' ? mat : prev
          if (src?.pict) {
            const slot = c.role === 'mat' ? 0 : 1
            const cv = (cellCvs[slot] = canvas(cellCvs[slot] ?? null, b.w, b.h))
            const g = cv.getContext('2d')
            if (g) {
              const p = src.pict
              g.setTransform(1, 0, 0, 1, 0, 0)
              g.clearRect(0, 0, cv.width, cv.height)
              const sc = Math.max(cv.width / p.iw, cv.height / p.ih)
              g.drawImage(p.img, (cv.width - p.iw * sc) / 2, (cv.height - p.ih * sc) / 2, p.iw * sc, p.ih * sc)
              toneInPlace(g, 0, 0, cv.width, cv.height, c.role === 'prev' && mtone === 'color' ? 'mono' : mtone, th.dark, th.hi)
              const rev = clamp01((t - mat.t - inSec * 0.35 - ci * 0.08) / 0.4)
              dissolve(g, cv.width, cv.height, rev)
              ctx.save()
              ctx.clip(path)
              ctx.fillStyle = th.ink
              ctx.fillRect(0, 0, b.w, b.h)
              ctx.drawImage(cv, 0, 0, b.w, b.h)
              ctx.restore()
            }
          }
        }
        ctx.restore()
      })
      // 便当格外角上一串 × × ×
      const e = clamp01((t - mat.t - inSec) / 0.3) * (1 - out)
      if (e > 0.01 && cells.length) {
        const b0 = cells[0].b
        const cx0 = awaySide > 0 ? b0.x + S * 0.02 : b0.x + b0.w - S * 0.02
        const cy0 = b0.y - S * 0.028
        const guard = { x: cx0 - S * 0.12, y: cy0 - S * 0.02, w: S * 0.24, h: S * 0.04 }
        if (!intersects(guard, faceGuard) && cy0 > stage.y)
          for (let i = 0; i < 3; i += 1) cross(ctx, cx0 + awaySide * i * S * 0.04, cy0, S * 0.012 * (1 - i * 0.2) * e, th.ink2 !== th.ink ? th.ink2 : th.ink)
      }
    }

    if (frontWord && wz) {
      // 撑满的大字（SPIDER / LILY 那样）：横着放得下就分行横排，窄高就竖排
      const big = frontWord.text.split('/')[0].trim()
      const out = clamp01((t - frontWord.end) / 0.3)
      const a = 1 - easeOut(out)
      if (big && a > 0.01 && !intersects(wz, faceGuard)) {
        ctx.save()
        ctx.globalAlpha = a
        const wf = font === 'luckiest' ? 'heavy' : font
        if (wz.w >= wz.h * 0.8) {
          const L = lineOf(ctx, big, wf, wz.w, Math.min(wz.h * 0.8, S * 0.22))
          drawLine(ctx, L, wf, wz, awaySide > 0 ? -1 : 1, th.ink, stampAt(frontWord.t, 0.08), th.ghost ? { color: th.ink2, d: S * 0.006 } : undefined)
        } else drawColumn(ctx, big, wf, wz, th.ink, stampAt(frontWord.t, 0.08))
        ctx.restore()
      }
    }
  }

  // ── 字幕：胶囊条（每句从中间撑开，字逐个盖上去），两头一个 × 号 ──
  // 选了共享字幕动画（subFx）就画在字幕条那一块（高度撑到放得下两行），胶囊条不画
  const subFs = S * 0.05
  const fxH = Math.max(subZ.h, subFs * 3)
  const fxDone = trySubFx(ctx, v, { x: subZ.x, y: subZ.y + subZ.h / 2 - fxH / 2, w: subZ.w, h: fxH }, { fg: th.light, hl: th.ink2 !== th.ink ? th.ink2 : th.light, pill: th.ink, family: 'heavy', size: subFs })
  const sub = !fxDone && boolParam(v, 'subs', true) ? wstr(v, '__sub', '').replace(/\*\*/g, '').trim() : ''
  if (sub) {
    const subT = Math.max(0, wnum(v, '__subT', 0))
    const subD = Math.max(0.3, wnum(v, '__subD', 2))
    const chars = Array.from(sub)
    const two = chars.length > 14
    const lines = two ? [chars.slice(0, Math.ceil(chars.length / 2)).join(''), chars.slice(Math.ceil(chars.length / 2)).join('')] : [sub]
    const fs = S * (two ? 0.042 : 0.05)
    ctx.font = effectFont('heavy', fs)
    const tw = Math.max(...lines.map((s) => ctx.measureText(s).width))
    const h = fs * (two ? 2.75 : 1.65)
    const maxW = subZ.w - S * 0.12
    const scale = Math.min(1, maxW / (tw + h * 0.8))
    const w = (tw + h * (two ? 0.6 : 0.8)) * scale
    const e = easeBack(clamp01(subT / 0.22), 1.2)
    const out = clamp01((subT - (subD - 0.12)) / 0.12)
    const cy = subZ.y + subZ.h / 2
    const ww = w * Math.max(0.15, e)
    ctx.save()
    ctx.globalAlpha = 1 - out
    ctx.fillStyle = th.ink
    ctx.fill(rrPath(W / 2 - ww / 2, cy - (h * scale) / 2, ww, h * scale, two ? S * 0.03 : (h * scale) / 2))
    if (e > 0.6) {
      ctx.font = effectFont('heavy', fs * scale)
      ctx.fillStyle = th.light
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      const n = Math.ceil(chars.length * clamp01((subT - 0.1) / 0.25))
      let left = n
      lines.forEach((s, i) => {
        const part = Array.from(s)
        const show = part.slice(0, Math.max(0, left)).join('')
        left -= part.length
        if (!show) return
        // 按整行宽度居中，逐字露出（没露的字先占位）
        const full = ctx.measureText(s).width
        const x0 = W / 2 - full / 2
        ctx.fillText(show, x0, cy + (two ? (i - 0.5) * fs * scale * 1.18 : 0) + fs * scale * 0.04)
      })
      const crossC = th.ink2 !== th.ink ? th.ink2 : th.ink
      cross(ctx, W / 2 - ww / 2 - S * 0.035, cy, S * 0.012, crossC)
      cross(ctx, W / 2 + ww / 2 + S * 0.035, cy, S * 0.012, crossC)
    }
    ctx.restore()
  }

  // ── 整张纸压一层画布纹理 ──
  const tex = clamp01(wnum(v, 'texture', 0.55))
  const wv = tex > 0.01 ? weave() : null
  if (wv) {
    const pat = ctx.createPattern(wv, 'repeat')
    if (pat) {
      ctx.save()
      ctx.globalCompositeOperation = 'multiply'
      ctx.globalAlpha = tex
      ctx.fillStyle = pat
      ctx.fillRect(0, 0, W, H)
      ctx.restore()
    }
  }
  ctx.restore()
}

export const EB3P_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-print': withCards(paintPrint, { paper: '#f3ead8', edge: '#1d1d1b', fg: '#1d1d1b', accent: '#e2462c', radius: 0 }, 'words')
}

/** 效果面板缩略图：米色纸 + 玫红大字条 + 绿棋盘格 */
export function paintEb3pThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3P_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const th = THEMES.rose
  ctx.save()
  ctx.fillStyle = th.bg
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = th.ink
  ctx.fill(rrPath(W * 0.08, H * 0.08, W * 0.84, H * 0.2, S * 0.08))
  const q = W * 0.84 / 7
  ctx.fillStyle = th.check
  for (let y = 0; y < 4; y += 1) for (let x = 0; x < 7; x += 1) if ((x + y) % 2 === 0) ctx.fillRect(W * 0.08 + x * q, H * 0.36 + y * q, q, q)
  ctx.fillStyle = th.ink
  ctx.beginPath()
  ctx.arc(W * 0.5, H * 0.62, S * 0.2, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  return true
}
