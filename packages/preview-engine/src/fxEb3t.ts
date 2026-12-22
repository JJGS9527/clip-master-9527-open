/**
 * 视频效果「多层版式」：第二十四种剪辑风格「漫画海报」（fx-eb3-mposter）。
 *
 * 照一张漫画 / 条漫海报提炼：白纸上一格格细黑框的矩形画面**错落地**排着（有的靠右、有的靠左、有的横贯，
 * 格子之间留大片白），顶上一行小字页眉（黑色小标签 + 「& the design」+ 右边两行小字），
 * 留白里竖着几行小字署名（story / art），右下角一行很粗的大标题，旁边竖着两个小字。
 *
 * 整条片子都长在这张海报上：
 * - 每一格是主画面的不同裁切（整幅 / 脸 / 眼睛一条 / 嘴和手），平时是**原色**；
 * - **黑白网点只在入场和转场用**：片头格子一格格出来、每次换海报版式（格子挪位变形）、素材 / MG 进出主格的那一下，
 *   那几格先印成黑白漫画网点，然后从上往下显影回原色；
 * - 字幕内嵌在留白里的「署名栏」：一个小标签（says）下面一行行打出来；
 * - 素材 / MG 内嵌进最大的那一格（主格）；关键词是压在格子角上的手写拟声字（像海报上的「Click」）；
 * - 标题是右下角的粗大字，讲到新段落可以换（heads），旁边竖着两个小字（kicker）。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { trySubFx } from './fxEb3Subs'
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { easeBack, easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, C, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, hash, pictOf, sec, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

const SLOTS = 6
const slotKey = (k: number): string => (k ? `img${k + 1}` : 'img')

export const EB3T_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-mposter',
    name: '漫画海报（整片：白纸上错落的细黑框画面格（主画面裁切 / 素材 / MG），平时原色、入场和换版式时先黑白网点再显影；字幕打在留白的署名栏里，关键词是压在格子角上的拟声字，右下角粗大标题。加在口播片段上）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '右下角的大标题', '选色日记'),
      T('kicker', '大标题旁边竖着的小字（2–3 个字）', '口红'),
      T('heads', '换标题（「秒 文字」用 | 分隔，讲到新段落时右下角大标题换成它）', ''),
      T('words', '拟声关键词（「秒 文字」用 | 分隔，压在格子角上，停 hold 秒；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      T('tag', '页眉左边的黑色小标签', 'Nº 24'),
      T('brand', '页眉中间的小字', '& the design'),
      T('head', '页眉右边两行小字（| 分行）', 'the manga / manhwa|poster series'),
      T('subLabel', '字幕栏上面的小标签', 'says'),
      T('layouts', '海报版式轮着用（逗号分隔：poster / mirror / tower / hero）', 'poster,tower,mirror,hero'),
      T('shots', '自己排版式（「秒 版式」用 | 分隔；写了就不自动换）', ''),
      sec(R('every', '自动换版式的间隔', 'anim', 1.5, 20, 0.1, 3.4)),
      sec(R('morph', '换版式时格子挪过去用时', 'anim', 0.2, 1.5, 0.01, 0.55)),
      sec(R('bw', '挪完之后黑白再停多久', 'anim', 0, 1.5, 0.01, 0.18)),
      sec(R('develop', '从上往下显影回原色用时', 'anim', 0.15, 1.5, 0.01, 0.45)),
      Sel('tone', '入场 / 转场时的画面', 'look', 'manga', [
        ['manga', '漫画网点（黑 / 网点 / 白 + 描线）'],
        ['mono', '黑白']
      ]),
      Sel('font', '大标题字体', 'look', 'heavy', [
        ['heavy', '中文粗黑'],
        ['anton', '窄高粗体'],
        ['bebas', '窄体'],
        ['unbounded', '宽扁粗体'],
        ['poppins', '圆粗体']
      ]),
      C('paper', '纸色', '#f6f5f1'),
      C('ink', '墨色（框、字）', '#141414'),
      R('line', '网点描线多少', 'look', 0, 1, 0.01, 0.5),
      R('grain', '纸面颗粒', 'look', 0, 1, 0.01, 0.35),
      R('subSize', '字幕字号（占短边）', 'look', 0.025, 0.07, 0.001, 0.04),
      B('subs', '字幕打进署名栏（收时间线上的字幕）', 'look', true),
      ...Array.from({ length: SLOTS }, (_, i) => I(slotKey(i), `素材 ${i + 1}（进主格，按素材起点）`)),
      sec(R('hold', '一张素材 / 一个拟声字最多停多久', 'anim', 0.8, 10, 0.01, 2.6))
    ]
  }
]

export const EB3T_IDS: ReadonlySet<string> = new Set(EB3T_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }

// ── 海报版式（竖屏写法：内容区 [0,1]² 里的框；每个版式 5 格 + 字幕栏 + 标题区，hero = 主格） ─────────

type Crop = 'full' | 'face' | 'eyes' | 'mouth'
type Cell = { x: number; y: number; w: number; h: number; crop: Crop }
type Poster = { cells: Cell[]; hero: number; sub: Box; title: Box; sfx: number }
const c = (x: number, y: number, w: number, h: number, crop: Crop): Cell => ({ x, y, w, h, crop })
const bx = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h })

const BASE: Record<string, Poster> = {
  // 参考图那一版：右上眼睛条、横贯的脸、左边署名栏 + 右边高格、左边嘴、左下高格 + 右下大标题
  poster: {
    cells: [c(0.5, 0, 0.5, 0.13, 'eyes'), c(0, 0.16, 0.8, 0.15, 'face'), c(0.5, 0.345, 0.5, 0.37, 'full'), c(0, 0.5, 0.46, 0.17, 'mouth'), c(0, 0.705, 0.37, 0.295, 'full')],
    hero: 2,
    sub: bx(0, 0.35, 0.44, 0.13),
    title: bx(0.41, 0.8, 0.59, 0.2),
    sfx: 4
  },
  // 一座「塔」：上面一大格，右边错开两条，左下一格，标题横在最下面
  tower: {
    cells: [c(0, 0, 0.64, 0.33, 'full'), c(0.68, 0.05, 0.32, 0.2, 'eyes'), c(0.22, 0.37, 0.78, 0.15, 'eyes'), c(0, 0.555, 0.45, 0.22, 'mouth'), c(0.49, 0.555, 0.51, 0.25, 'face')],
    hero: 0,
    sub: bx(0.68, 0.27, 0.32, 0.09),
    title: bx(0, 0.82, 1, 0.18),
    sfx: 4
  },
  // 一大格主画面撑上半张，下面三小格错落，字幕栏在左下
  hero: {
    cells: [c(0, 0, 1, 0.5, 'full'), c(0, 0.54, 0.3, 0.15, 'eyes'), c(0.34, 0.54, 0.3, 0.15, 'mouth'), c(0.68, 0.54, 0.32, 0.27, 'face'), c(0.34, 0.715, 0.3, 0.095, 'eyes')],
    hero: 0,
    sub: bx(0, 0.72, 0.31, 0.1),
    title: bx(0, 0.84, 1, 0.16),
    sfx: 3
  }
}
const mirror = (p: Poster): Poster => ({
  ...p,
  cells: p.cells.map((q) => ({ ...q, x: 1 - q.x - q.w })),
  sub: { ...p.sub, x: 1 - p.sub.x - p.sub.w },
  title: { ...p.title, x: 1 - p.title.x - p.title.w }
})
const POSTERS: Record<string, Poster> = { ...BASE, mirror: mirror(BASE.poster) }

type Shot = { t: number; name: string }

function scheduleOf(v: MotionValues, dur: number): Shot[] {
  const own: Shot[] = []
  for (const part of wstr(v, 'shots', '').split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+([a-z]+)$/i)
    if (m && POSTERS[m[2].toLowerCase()]) own.push({ t: parseFloat(m[1]), name: m[2].toLowerCase() })
  }
  if (own.length) return own.sort((a, b) => a.t - b.t)
  const list = wstr(v, 'layouts', 'poster,tower,mirror,hero').split(',').map((s) => s.trim().toLowerCase()).filter((s) => POSTERS[s])
  const names = list.length ? list : ['poster']
  const every = clamp(wnum(v, 'every', 3.4), 1, 60)
  const out: Shot[] = []
  for (let x = 0, i = 0; x < dur - 0.8 || i === 0; x += every, i += 1) out.push({ t: x, name: names[i % names.length] })
  return out
}

/** 「秒 文字」表 */
function timed(raw: string): Array<{ t: number; text: string }> {
  const out: Array<{ t: number; text: string }> = []
  for (const part of raw.split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+(.+)$/)
    if (m) out.push({ t: parseFloat(m[1]), text: m[2].trim() })
  }
  return out.sort((a, b) => a.t - b.t)
}

// ── 漫画网点 / 黑白（只在入场 / 转场时用） ─────────────────────────────

const hex = (s: string): [number, number, number] => {
  const n = parseInt(s.replace('#', '').slice(0, 6), 16) || 0
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

let lum: Float32Array | null = null
function toneInPlace(g: Ctx, w: number, h: number, mode: string, paper: string, ink: string, line: number): void {
  if (w < 3 || h < 3) return
  const img = g.getImageData(0, 0, w, h)
  const d = img.data
  if (!lum || lum.length < w * h) lum = new Float32Array(w * h)
  const L = lum
  for (let i = 0, p = 0; i < w * h; i += 1, p += 4) L[i] = (0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]) / 255
  const [pr, pg, pb] = hex(paper)
  const [ir, ig, ib] = hex(ink)
  const edgeT = 0.34 - line * 0.24
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x
      const p = i * 4
      const u = clamp01((L[i] - 0.5) * 1.45 + 0.54)
      let k: number
      if (mode === 'mono') k = clamp01(u + (hash(i * 0.37 + 1.7) - 0.5) * 0.08)
      else {
        const e = Math.abs(L[x < w - 2 ? i + 2 : i] - L[x > 1 ? i - 2 : i]) + Math.abs(L[y < h - 2 ? i + 2 * w : i] - L[y > 1 ? i - 2 * w : i])
        const gx = x % 3
        const gy = y % 3
        if (line > 0 && e > edgeT) k = 0
        else if (u < 0.2) k = 0
        else if (u < 0.42) k = gx !== 2 && gy !== 2 ? 0 : 1
        else if (u < 0.64) k = gx === 0 && gy === 0 ? 0 : 1
        else k = 1
      }
      d[p] = ir + (pr - ir) * k
      d[p + 1] = ig + (pg - ig) * k
      d[p + 2] = ib + (pb - ib) * k
      d[p + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
}

let grainCv: HTMLCanvasElement | null = null
function grainTile(): HTMLCanvasElement | null {
  if (grainCv || typeof document === 'undefined') return grainCv
  const N = 160
  const cv = document.createElement('canvas')
  cv.width = N
  cv.height = N
  const g = cv.getContext('2d')
  if (!g) return null
  const img = g.createImageData(N, N)
  for (let i = 0; i < N * N; i += 1) {
    const v = 255 - hash(i * 12.9 + 3.1) * 30
    img.data[i * 4] = v
    img.data[i * 4 + 1] = v
    img.data[i * 4 + 2] = v
    img.data[i * 4 + 3] = 255
  }
  g.putImageData(img, 0, 0)
  grainCv = cv
  return cv
}

// ── 小件 ──────────────────────────────────────────────────────────────

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k
const lerpBox = (a: Box, b: Box, k: number): Box => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k) })
const hasCjk = (s: string): boolean => /[\u3400-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(s)
const smallFont = (px: number, weight = 500): string => `${weight} ${Math.max(1, Math.round(px))}px "Helvetica Neue", "Segoe UI", Arial, "Microsoft YaHei", sans-serif`

let tileCv: HTMLCanvasElement | null = null
let toneCv: HTMLCanvasElement | null = null

// ── fx-eb3-mposter ─────────────────────────────────────────────────

function paintPoster(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const snap = tools.snapshot('eb3-mposter', work)
  if (!snap || typeof document === 'undefined') return
  const paper = wstr(v, 'paper', '#f6f5f1')
  const ink = wstr(v, 'ink', '#141414')
  const tone = wstr(v, 'tone', 'manga')
  const line = clamp01(wnum(v, 'line', 0.5))
  const morph = clamp(wnum(v, 'morph', 0.55), 0.1, 3)
  const bwHold = clamp(wnum(v, 'bw', 0.18), 0, 3)
  const devSec = clamp(wnum(v, 'develop', 0.45), 0.1, 3)
  const hold = clamp(wnum(v, 'hold', 2.6), 0.5, 20)
  const face = faceRect(item, box, null)
  const lw = Math.max(1.5, S * 0.0032)

  // ── 版面：外边距、页眉、内容区 ──
  const M = S * 0.055
  const headH = S * 0.045
  const area: Box = { x: M, y: M + headH + S * 0.02, w: W - M * 2, h: H - M * 2 - headH - S * 0.02 }
  const place = (q: Box): Box => {
    const r = land ? { x: q.y, y: q.x, w: q.h, h: q.w } : q
    return { x: area.x + r.x * area.w, y: area.y + r.y * area.h, w: r.w * area.w, h: r.h * area.h }
  }

  // ── 版式时间表 + 素材 ──
  const shots = scheduleOf(v, dur)
  let si = 0
  shots.forEach((s, i) => {
    if (s.t <= t + 1e-6) si = i
  })
  const cur = shots[si]
  const prev = si > 0 ? shots[si - 1] : null
  const pk = prev ? easeInOut((t - cur.t) / morph) : 1
  const P1 = POSTERS[cur.name] ?? POSTERS.poster
  const P0 = prev ? (POSTERS[prev.name] ?? POSTERS.poster) : P1
  const matAt = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const mats = matAt.map((x, k) => ({ x, k })).filter((m) => Number.isFinite(m.x) && wstr(v, slotKey(m.k), '').trim()).sort((a, b) => a.x - b.x)
  // 当前主格里的素材：起点之后 hold 秒（下一张更早就换下一张）
  let mat: { k: number; start: number; end: number } | null = null
  let matEdge = -99
  mats.forEach((m, i) => {
    const end = Math.min(m.x + hold, mats[i + 1]?.x ?? Infinity)
    if (m.x <= t) matEdge = Math.max(matEdge, t < end ? m.x : end)
    if (t >= m.x && t < end) mat = { k: m.k, start: m.x, end }
  })
  const matNow = mat as { k: number; start: number; end: number } | null
  const pict: Pict | null = matNow ? pictOf(tools.image(wstr(v, slotKey(matNow.k), '')) ?? null) : null

  /**
   * 一格什么时候「黑白」：最近一次这一格变了（片头出来 / 换版式挪位 / 主格进出素材）之后，
   * 挪完（换版式要 morph 秒）再停 bw 秒，然后 develop 秒从上往下显影回原色。返回 0..1 = 显影到哪（1 = 全彩）。
   */
  const developOf = (i: number, isHero: boolean): number => {
    const intro = i * 0.12
    let since = t - intro - 0.35
    let base = since
    if (prev) {
      const sw = t - cur.t - morph
      if (sw < base) base = sw
    }
    if (isHero && matEdge > -90) {
      const me = t - matEdge - 0.3
      if (me < base) base = me
    }
    since = base - bwHold
    return clamp01(since / devSec)
  }

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, W, H)

  // ── 页眉：黑色小标签 + 中间小字 + 右边两行小字 ──
  {
    const inK = easeOut(t / 0.5)
    ctx.save()
    ctx.globalAlpha = inK
    const y = M + headH / 2
    const fs = headH * 0.42
    const tag = wstr(v, 'tag', 'Nº 24')
    ctx.font = smallFont(fs * 0.9, 700)
    const tw = ctx.measureText(tag).width + fs * 1.2
    ctx.fillStyle = ink
    ctx.beginPath()
    ctx.roundRect(M, y - fs * 0.62, tw, fs * 1.24, fs * 0.62)
    ctx.fill()
    ctx.fillStyle = paper
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(tag, M + tw / 2, y)
    ctx.fillStyle = ink
    ctx.textAlign = 'left'
    ctx.font = smallFont(fs * 1.1, 400)
    ctx.fillText(wstr(v, 'brand', '& the design'), M + tw + fs * 1.4, y)
    const rows = wstr(v, 'head', 'the manga / manhwa|poster series').split('|').slice(0, 2)
    ctx.font = smallFont(fs * 0.8, 400)
    ctx.textAlign = 'right'
    rows.forEach((r, i) => ctx.fillText(r, W - M, y + (i - (rows.length - 1) / 2) * fs * 0.95))
    ctx.restore()
  }

  // ── 格子 ──
  tileCv ??= document.createElement('canvas')
  toneCv ??= document.createElement('canvas')
  const fcx = face.x + face.w / 2
  const drawCell = (g: Ctx, r: Box, ox: number, oy: number, crop: Crop, usePict: Pict | null): void => {
    if (usePict) {
      const s = Math.max(r.w / usePict.iw, r.h / usePict.ih)
      g.drawImage(usePict.img, ox + (r.w - usePict.iw * s) / 2, oy + (r.h - usePict.ih * s) / 2, usePict.iw * s, usePict.ih * s)
      return
    }
    const cover = Math.max(r.w / box.w, r.h / box.h)
    let s = cover
    let cy = face.y + face.h * 0.9
    if (crop === 'face') {
      s = Math.max(cover, (r.h * 0.55) / face.h, (r.w * 0.6) / face.w)
      cy = face.y + face.h * 0.5
    } else if (crop === 'eyes') {
      s = Math.max(cover, (r.w * 0.95) / face.w, (r.h * 1.7) / face.h)
      cy = face.y + face.h * 0.42
    } else if (crop === 'mouth') {
      s = Math.max(cover, (r.w * 0.9) / face.w, (r.h * 0.95) / face.h)
      cy = face.y + face.h * 0.9
    }
    const hw = r.w / s / 2
    const hh = r.h / s / 2
    const sx = clamp(fcx, box.x + hw, box.x + box.w - hw)
    const sy = clamp(cy, box.y + hh, box.y + box.h - hh)
    g.drawImage(snap, ox + r.w / 2 - sx * s, oy + r.h / 2 - sy * s, W * s, H * s)
  }
  // 新旧版式的格子按「挪得最少」配对（5 格穷举 120 种），换版式时格子不互相穿过去
  const pairOf = (() => {
    const n = P1.cells.length
    if (P0 === P1) return P1.cells.map((_, i) => i)
    const cost = (a: Cell, b: Cell): number => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.x + a.w - b.x - b.w) + Math.abs(a.y + a.h - b.y - b.h)
    let best: number[] = []
    let bestC = Infinity
    const used = new Array<boolean>(P0.cells.length).fill(false)
    const pick: number[] = []
    const walk = (i: number, acc: number): void => {
      if (acc >= bestC) return
      if (i === n) {
        bestC = acc
        best = [...pick]
        return
      }
      for (let j = 0; j < P0.cells.length; j += 1) {
        if (used[j]) continue
        used[j] = true
        pick.push(j)
        walk(i + 1, acc + cost(P1.cells[i], P0.cells[j]))
        pick.pop()
        used[j] = false
      }
    }
    walk(0, 0)
    return best
  })()
  const cellBoxes: Box[] = []
  for (let i = 0; i < P1.cells.length; i += 1) {
    const a = place(P0.cells[pairOf[i]] ?? P1.cells[i])
    const b = place(P1.cells[i])
    let r = lerpBox(a, b, pk)
    // 片头：一格格从上沿往下展开
    const ik = easeOut((t - i * 0.12) / 0.4)
    if (ik <= 0) {
      cellBoxes.push({ ...r, h: 0 })
      continue
    }
    r = { ...r, h: r.h * ik }
    cellBoxes.push(r)
    if (r.w < 3 || r.h < 3) continue
    const isHero = i === P1.hero
    const usePict = isHero && pict ? pict : null
    const old = P0.cells[pairOf[i]]
    const crop = pk < 0.5 && old ? old.crop : P1.cells[i].crop
    const dev = developOf(i, isHero)
    const tw = Math.ceil(r.w)
    const th = Math.ceil(r.h)
    // 原色先画到小画布上（网点要从同一张取）
    if (tileCv.width < tw) tileCv.width = tw
    if (tileCv.height < th) tileCv.height = th
    const tg = tileCv.getContext('2d', { willReadFrequently: true })
    if (!tg) continue
    tg.setTransform(1, 0, 0, 1, 0, 0)
    tg.fillStyle = '#222'
    tg.fillRect(0, 0, tw, th)
    // 片头展开时画面不跟着压扁：按完整高度取景，只露出上面那截
    drawCell(tg, { ...r, h: r.h / Math.max(0.01, ik) }, 0, 0, crop, usePict)
    ctx.drawImage(tileCv, 0, 0, tw, th, r.x, r.y, tw, th)
    if (dev < 1) {
      // 还没显影的那截（从上往下显影：显影线以下是网点，线上带一道软边）
      if (toneCv.width < tw) toneCv.width = tw
      if (toneCv.height < th) toneCv.height = th
      const ng = toneCv.getContext('2d', { willReadFrequently: true })
      if (ng) {
        ng.setTransform(1, 0, 0, 1, 0, 0)
        ng.clearRect(0, 0, toneCv.width, toneCv.height)
        ng.drawImage(tileCv, 0, 0, tw, th, 0, 0, tw, th)
        toneInPlace(ng, tw, th, tone, paper, ink, line)
        const edge = r.h * dev * 1.15 - r.h * 0.15
        const top = Math.max(0, Math.floor(edge))
        if (top < th) {
          ctx.drawImage(toneCv, 0, top, tw, th - top, r.x, r.y + top, tw, th - top)
          // 显影线：一道细白光
          if (dev > 0) {
            ctx.save()
            const gl = ctx.createLinearGradient(0, r.y + top - S * 0.02, 0, r.y + top + S * 0.004)
            gl.addColorStop(0, 'rgba(255,255,255,0)')
            gl.addColorStop(1, 'rgba(255,255,255,0.55)')
            ctx.fillStyle = gl
            ctx.fillRect(r.x, r.y + Math.max(0, top - S * 0.02), r.w, Math.min(top, S * 0.02) + S * 0.004)
            ctx.restore()
          }
        }
      }
    }
    ctx.lineWidth = lw
    ctx.strokeStyle = ink
    ctx.strokeRect(r.x + lw / 2, r.y + lw / 2, r.w - lw, r.h - lw)
  }

  // ── 字幕：留白里的署名栏（小标签 + 一行行打出来） ──
  const sub = boolParam(v, 'subs', true) ? wstr(v, '__sub', '').replace(/\*\*/g, '').trim() : ''
  const slot = lerpBox(place(P0.sub), place(P1.sub), pk)
  {
    const fs0 = clamp(wnum(v, 'subSize', 0.04), 0.02, 0.08) * S
    const label = wstr(v, 'subLabel', 'says')
    const lk = easeOut((t - 0.3) / 0.4)
    ctx.save()
    ctx.globalAlpha = lk
    ctx.font = smallFont(fs0 * 0.42, 700)
    ctx.fillStyle = ink
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillText(label, slot.x, slot.y)
    const lblW = ctx.measureText(label).width
    ctx.fillRect(slot.x + lblW + fs0 * 0.25, slot.y + fs0 * 0.21, Math.max(0, Math.min(slot.w * 0.35, slot.w - lblW - fs0 * 0.3)), Math.max(1, lw * 0.5))
    ctx.restore()
    // 选了别的字幕动画就照它画在署名栏小标签下面（小标签照常画）；这个风格只有墨色，强调色用漫画红
    const subZone: Box = { x: slot.x, y: slot.y + fs0 * 0.62, w: slot.w, h: Math.max(slot.h - fs0 * 0.62, fs0 * 3) }
    const fxDone = trySubFx(ctx, v, subZone, { fg: ink, hl: '#d6322a', family: 'sans', weight: 900, size: fs0 })
    if (sub && !fxDone) {
      const subT = Math.max(0, wnum(v, '__subT', 0))
      const subD = Math.max(0.2, wnum(v, '__subD', 2))
      const out = clamp01((subT - (subD - 0.12)) / 0.12)
      const chars = Array.from(sub)
      // 按栏宽折行（最多 3 行，放不下缩字）
      let fs = fs0
      let lines: string[] = []
      const font = (px: number): string => effectFont(hasCjk(sub) ? 'heavy' : 'poppins', px)
      const top = fs0 * 0.62
      for (let it = 0; it < 6; it += 1) {
        ctx.font = font(fs)
        lines = []
        let curL = ''
        for (const ch of chars) {
          if (ctx.measureText(curL + ch).width > slot.w && curL) {
            lines.push(curL)
            curL = ch.trim() ? ch : ''
          } else curL += ch
        }
        if (curL) lines.push(curL)
        if (lines.length <= 3 && top + lines.length * fs * 1.22 <= Math.max(slot.h, fs * 1.3 + top)) break
        fs *= 0.86
      }
      // 打字：每个字 0.035 秒
      let shown = Math.floor(subT / 0.035) + 1
      ctx.save()
      ctx.globalAlpha = 1 - out
      ctx.font = font(fs)
      ctx.fillStyle = ink
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      lines.forEach((l, i) => {
        if (shown <= 0) return
        const part = Array.from(l).slice(0, shown).join('')
        shown -= Array.from(l).length
        ctx.fillText(part, slot.x, slot.y + top + i * fs * 1.22)
      })
      ctx.restore()
    }
  }

  // ── 右下角大标题 + 竖着的小字 ──
  {
    const tz = lerpBox(place(P0.title), place(P1.title), pk)
    const heads = timed(wstr(v, 'heads', ''))
    let title = wstr(v, 'title', '选色日记')
    let headT = 0
    let prevTitle = ''
    for (const h of heads) {
      if (h.t > t) break
      prevTitle = title
      title = h.text
      headT = h.t
    }
    const kicker = Array.from(wstr(v, 'kicker', '口红')).slice(0, 3)
    const font = wstr(v, 'font', 'heavy')
    const kick = kicker.length ? tz.h * 0.2 : 0
    const fitTitle = (s: string): number => {
      let fs = tz.h * 0.92
      ctx.font = effectFont(font, fs)
      const w = ctx.measureText(s).width
      const room = tz.w - kick * 1.4
      if (w > room) fs *= room / w
      return fs
    }
    const flip = heads.length && headT > 0 ? easeInOut((t - headT) / 0.4) : 1
    const enter = easeOut((t - 0.5) / 0.5)
    ctx.save()
    ctx.beginPath()
    ctx.rect(tz.x - S * 0.02, tz.y - S * 0.02, tz.w + S * 0.04, tz.h + S * 0.04)
    ctx.clip()
    ctx.fillStyle = ink
    ctx.textAlign = 'right'
    ctx.textBaseline = 'alphabetic'
    const xr = tz.x + tz.w
    const yb = tz.y + tz.h - tz.h * 0.04
    const drawT = (s: string, dy: number, a: number): number => {
      const fs = fitTitle(s)
      ctx.font = effectFont(font, fs)
      ctx.globalAlpha = a
      ctx.fillText(s, xr, yb + dy)
      return ctx.measureText(s).width
    }
    let tw = 0
    if (flip < 1 && prevTitle) drawT(prevTitle, -flip * tz.h, 1 - flip)
    tw = drawT(title, (1 - flip) * tz.h + (1 - enter) * tz.h * 0.8, enter)
    // 竖着的小字：贴在大标题左边，底对齐
    if (kicker.length) {
      ctx.globalAlpha = enter
      ctx.font = effectFont('heavy', kick)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'bottom'
      const kx = xr - tw - kick * 0.75
      kicker.forEach((ch, i) => ctx.fillText(ch, kx, yb - (kicker.length - 1 - i) * kick * 1.02))
    }
    ctx.restore()
  }

  // ── 拟声关键词：压在格子角上的手写字（白字黑边，歪着，弹出来抖一下） ──
  for (const w of timed(wstr(v, 'words', ''))) {
    const age = t - w.t
    if (age < 0 || age > hold) continue
    const cb = cellBoxes[P1.sfx] ?? cellBoxes[0]
    if (!cb || cb.h < 3) continue
    const kIn = clamp(easeBack(clamp01(age / 0.28), 2), 0, 1.2)
    const kOut = clamp01((age - (hold - 0.25)) / 0.25)
    let fs = Math.min(S * 0.13, cb.w * 0.36)
    const fam = hasCjk(w.text) ? 'heavy' : 'marker'
    ctx.font = effectFont(fam, fs)
    const tw = ctx.measureText(w.text).width
    if (tw > W * 0.7) fs *= (W * 0.7) / tw
    const sideRight = cb.x + cb.w / 2 < W / 2
    const x = sideRight ? cb.x + cb.w * 0.85 : cb.x + cb.w * 0.15
    // 压在格子上半截的角上（下半截常挨着右下角的大标题）
    const y = cb.y + cb.h * 0.3
    const shake = age < 0.35 ? (hash(Math.floor(age * 40) + w.t) - 0.5) * S * 0.012 : 0
    ctx.save()
    ctx.globalAlpha = 1 - kOut
    ctx.translate(x + shake, y)
    ctx.rotate(-0.16 + (hash(w.t * 3.3) - 0.5) * 0.12)
    ctx.scale(Math.max(0.01, kIn), Math.max(0.01, kIn))
    ctx.font = effectFont(fam, fs)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.lineWidth = fs * 0.14
    ctx.strokeStyle = ink
    ctx.strokeText(w.text, 0, 0)
    ctx.fillStyle = '#ffffff'
    ctx.fillText(w.text, 0, 0)
    ctx.restore()
  }

  // ── 纸面颗粒（正片叠底，压住整张：格子里也有一点印刷感） ──
  const grain = clamp01(wnum(v, 'grain', 0.35))
  const gt = grain > 0 ? grainTile() : null
  if (gt) {
    ctx.save()
    ctx.globalCompositeOperation = 'multiply'
    ctx.globalAlpha = grain
    const pat = ctx.createPattern(gt, 'repeat')
    if (pat) {
      ctx.fillStyle = pat
      ctx.fillRect(0, 0, W, H)
    }
    ctx.restore()
  }
  ctx.restore()
}

export const EB3T_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-mposter': withCards(paintPoster, { paper: '#ffffff', edge: '#000000', fg: '#000000', accent: '#e60012', radius: 0 }, 'words')
}

/** 效果面板缩略图：白纸上错落的几格（两格原色、一格网点）+ 右下一块粗黑字 */
export function paintEb3tThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3T_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  ctx.fillStyle = '#f6f5f1'
  ctx.fillRect(0, 0, W, H)
  const m = S * 0.08
  const aw = W - m * 2
  const ah = H - m * 2
  const P = POSTERS.poster
  ctx.lineWidth = Math.max(1, S * 0.012)
  ctx.strokeStyle = '#141414'
  P.cells.forEach((q, i) => {
    const r = { x: m + q.x * aw, y: m + q.y * ah, w: q.w * aw, h: q.h * ah }
    ctx.fillStyle = i === 2 ? '#d8927d' : i === 4 ? '#7f9fc4' : '#9a9a9a'
    ctx.fillRect(r.x, r.y, r.w, r.h)
    if (i !== 2 && i !== 4) {
      ctx.fillStyle = '#141414'
      for (let y = r.y + 2; y < r.y + r.h; y += 4) for (let x = r.x + 2; x < r.x + r.w; x += 4) ctx.fillRect(x, y, 1.2, 1.2)
    }
    ctx.strokeRect(r.x, r.y, r.w, r.h)
  })
  ctx.fillStyle = '#141414'
  ctx.fillRect(m + P.title.x * aw + aw * 0.1, m + (P.title.y + 0.05) * ah, P.title.w * aw * 0.85, P.title.h * ah * 0.7)
  ctx.restore()
  return true
}
