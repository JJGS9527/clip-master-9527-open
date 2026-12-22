/**
 * 视频效果「多层版式」第七批：第十种剪辑风格「红版镂空」（fx-eb3-rcut）。
 *
 * 照两张毕业展海报提炼：一整张正红的纸，画面、字都是从这张红纸上挖出来的洞 ——
 * 中间一块不规则的八边形大洞，洞边一圈白色细描边；左上角一段斜着排的等宽小字也是挖出来的；几道手绘细线划过洞口。
 * 另一张是反过来的白纸红字（白版：洞边是红色描边，挖出来的字透出底下的红）。
 *
 * 整条片子就是这一张红版：主画面、素材、大字、清单、字幕、左上角信息字、抠像的人，全是红版上的洞。
 * 所有洞画在同一张蒙版上（并集），所以任何两个元素都不可能叠在一起：
 * 字幕永远在底下那条红带里，主画面 / 素材只在中间那块，信息字只在上面那条。
 * 一个效果条盖住整段口播，按镜头表（shots）换版式；版式之间洞的形状逐点变形过去（圆 → 八边形 → 圆角矩形），
 * 洞里的取景也跟着平移缩放，红版和白版之间整张纸翻色。
 *
 * - 版式：full 八边形大洞 / circle 圆洞 + 大字 / blob 八边形 + 大字 / person 人形洞（要抠像）/ word 字里是画面 /
 *   split 主画面 + 素材上下两个洞 / media 素材大洞 + 主画面小圆 / list 主画面 + 一条条刻出来的清单
 * - 字的刻法（大字 / 清单 / 字幕）：type 打字刻出 / rise 从刻线下升起 / stamp 盖章压下 / slide 整行滑进 / scatter 碎片聚合 /
 *   wipe 刀划开 / drop 逐字落下 / flip 逐字翻起；换版式时旧字逐字合上
 * - 字幕：引擎把时间线上的字幕收进来（参数 __sub，见 engine.ts cutSubtitles），刻在底下的红带里，字幕层不再单独画
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { easeBack, easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { rand } from './fxEb3c'
import { trySubFx } from './fxEb3Subs'
import { B, C, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, hash, isMatted, pictOf, sec, setFont, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

const TAU = Math.PI * 2
const RED = '#e60012'
const N = 96

const ANIMS = ['rise', 'type', 'stamp', 'slide', 'drop', 'flip', 'scatter', 'wipe'] as const
type Anim = (typeof ANIMS)[number]
const ANIM_OPTS: Array<[string, string]> = [
  ['auto', '轮着来'],
  ['rise', '从刻线下升起'],
  ['type', '打字刻出'],
  ['stamp', '盖章压下'],
  ['slide', '整行滑进'],
  ['drop', '逐字落下'],
  ['flip', '逐字翻起'],
  ['scatter', '碎片聚合'],
  ['wipe', '刀划开']
]

export const EB3G_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-rcut',
    name: '红版镂空（整片：主画面 / 素材 / 大字 / 清单 / 字幕都从一张红版上挖出来，按镜头表变形）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T(
        'shots',
        '镜头表（「秒 版式[!][@刻法] 文字」用 | 分隔；版式 full / circle / blob / person / word / split / media / list / num / duo / slit / arch / quote / chapter / end；! = 这一段翻成白版；文字里 / 换行，list 里 / 分条；num / slit / quote / chapter / end 的第一个 / 前面是大字、后面是另一处的字）',
        '0 full|1.6 circle@rise 你买的口红/九成都选错了'
      ),
      C('red', '红版颜色', RED),
      Sel('mode', '底版', 'look', 'red', [
        ['red', '红版（洞边白描边，挖出来的字是白的）'],
        ['white', '白版（洞边红描边，挖出来的字是红的）']
      ]),
      T('info', '左上角斜排的小字（| 分行，像海报的展览信息；空 = 不要）', ''),
      R('tilt', '小字斜排角度（度，负数 = 往右上斜）', 'look', -30, 30, 1, -16),
      Sel('font', '大字字体', 'look', 'douyin', [
        ['douyin', '抖音美好体（粗圆）'],
        ['sans', '思源黑体（粗）'],
        ['mono', '等宽（海报感）'],
        ['serif', '思源宋体'],
        ['anton', 'Anton（西文窄粗）']
      ]),
      B('subs', '字幕刻进红版（收时间线上的字幕，字幕层不再单独画）', 'look', true),
      Sel('subAnim', '字幕怎么刻出来', 'anim', 'auto', ANIM_OPTS),
      R('subSize', '字幕字号（占短边）', 'look', 0.03, 0.09, 0.001, 0.06),
      R('stroke', '洞边描边宽（占短边）', 'look', 0, 0.02, 0.0005, 0.006),
      B('scratch', '洞口几道手绘细线（默认关：会划过人脸）', 'look', false),
      ...Array.from({ length: 4 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（素材位：split / media 版式按出现顺序用）`)),
      sec(R('transSec', '换版式的变形时长', 'anim', 0.2, 1.5, 0.01, 0.6)),
      sec(R('inSec', '开场洞口张开用时', 'anim', 0.1, 2, 0.01, 0.6))
    ]
  }
]

export const EB3G_IDS: ReadonlySet<string> = new Set(EB3G_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }
type Pt = [number, number]
type RGB = [number, number, number]

// ── 颜色 ────────────────────────────────────────────────────────────

function rgbOf(hex: string, fb: RGB): RGB {
  const m = hex.trim().match(/^#?([0-9a-f]{6})$/i)
  if (!m) return fb
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const mixRgb = (a: RGB, b: RGB, t: number): string => {
  const c = (i: number): number => Math.round(a[i] + (b[i] - a[i]) * clamp01(t))
  return `rgb(${c(0)},${c(1)},${c(2)})`
}
const WHITE: RGB = [255, 255, 255]

// ── 镜头表 ───────────────────────────────────────────────────────────

const LAYOUTS = ['full', 'circle', 'blob', 'person', 'word', 'split', 'media', 'list', 'num', 'duo', 'slit', 'arch', 'quote', 'chapter', 'end'] as const
type Layout = (typeof LAYOUTS)[number]
type Shot = { t: number; layout: Layout; anim: Anim | ''; invert: boolean; text: string; media: number }

function parseShots(raw: string): Shot[] {
  const out: Shot[] = []
  let media = 0
  for (const part of raw.split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+(\S+)\s*(.*)$/)
    if (!m) continue
    const tok = m[2].toLowerCase()
    const name = tok.replace(/[!@].*$/, '') as Layout
    if (!LAYOUTS.includes(name)) continue
    const anim = (tok.match(/@([a-z]+)/)?.[1] ?? '') as Anim
    const usesMedia = name === 'split' || name === 'media' || name === 'duo'
    out.push({ t: parseFloat(m[1]), layout: name, anim: ANIMS.includes(anim) ? anim : '', invert: tok.includes('!'), text: m[3].trim(), media: usesMedia ? media++ : -1 })
  }
  out.sort((a, b) => a.t - b.t)
  return out.length ? out : [{ t: 0, layout: 'full', anim: '', invert: false, text: '', media: -1 }]
}

// ── 洞的形状：都按从中心往外的 N 条射线取点（形状之间逐点插值就是变形） ─────

/** 从 (cx, cy) 往外 N 条射线和凸多边形的交点（多边形顶点按顺序给） */
function rayPoly(cx: number, cy: number, verts: Pt[]): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i < N; i += 1) {
    const a = -Math.PI / 2 + (TAU * i) / N
    const dx = Math.cos(a)
    const dy = Math.sin(a)
    let best = Infinity
    for (let j = 0; j < verts.length; j += 1) {
      const [x1, y1] = verts[j]
      const [x2, y2] = verts[(j + 1) % verts.length]
      const ex = x2 - x1
      const ey = y2 - y1
      const den = dx * ey - dy * ex
      if (Math.abs(den) < 1e-9) continue
      const tt = ((x1 - cx) * ey - (y1 - cy) * ex) / den
      const u = ((x1 - cx) * dy - (y1 - cy) * dx) / den
      if (tt > 0 && u >= -1e-6 && u <= 1 + 1e-6 && tt < best) best = tt
    }
    if (!Number.isFinite(best)) best = 0
    out.push([cx + dx * best, cy + dy * best])
  }
  return out
}

function circlePts(cx: number, cy: number, r: number): Pt[] {
  return Array.from({ length: N }, (_, i) => {
    const a = -Math.PI / 2 + (TAU * i) / N
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as Pt
  })
}

/** 圆角矩形（超椭圆近似：n = 7 时四角是小圆角，边是直的） */
function rrectPts(b: Box, n = 7): Pt[] {
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  const a = b.w / 2
  const bb = b.h / 2
  return Array.from({ length: N }, (_, i) => {
    const t = -Math.PI / 2 + (TAU * i) / N
    const c = Math.cos(t)
    const s = Math.sin(t)
    const r = 1 / Math.pow(Math.pow(Math.abs(c) / a, n) + Math.pow(Math.abs(s) / bb, n), 1 / n)
    return [cx + c * r, cy + s * r] as Pt
  })
}

/** 海报里那块不规则八边形：八个顶点在椭圆上、角度和半径各抖一点（按 seed 定死），射线取点 */
function blobPts(b: Box, seed: number): Pt[] {
  const r = rand(seed)
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  const verts: Pt[] = []
  for (let k = 0; k < 8; k += 1) {
    const a = -Math.PI / 2 + Math.PI / 8 + (k * TAU) / 8 + (r() - 0.5) * 0.22
    const k1 = 0.94 + r() * 0.1
    // 八边形顶点放在椭圆外一点，边才贴得住框（顶点在 1/cos(π/8) 处，边中点正好在椭圆上）
    const ex = (b.w / 2) * k1 * 1.04
    const ey = (b.h / 2) * k1 * 1.04
    verts.push([cx + Math.cos(a) * ex, cy + Math.sin(a) * ey])
  }
  const pts = rayPoly(cx, cy, verts)
  // 夹回框里（抖出去的顶点别越界压到字幕带 / 信息带）
  return pts.map(([x, y]) => [clamp(x, b.x, b.x + b.w), clamp(y, b.y, b.y + b.h)] as Pt)
}

/** 拱门（上面半圆、下面平），射线取点 */
function archPts(b: Box): Pt[] {
  const r = b.w / 2
  const cx = b.x + r
  const top = b.y + r
  const verts: Pt[] = []
  for (let i = 0; i <= 24; i += 1) {
    const a = Math.PI + (Math.PI * i) / 24
    verts.push([cx + Math.cos(a) * r, top + Math.sin(a) * r])
  }
  verts.push([b.x + b.w, b.y + b.h], [b.x, b.y + b.h])
  return rayPoly(cx, b.y + b.h * 0.58, verts)
}

/** 「大字/说明」：第一个 / 前面是大字，后面是另一处的字（后面的 / 还是换行） */
function splitHead(raw: string): [string, string] {
  const i = raw.indexOf('/')
  return i < 0 ? [raw.trim(), ''] : [raw.slice(0, i).trim(), raw.slice(i + 1).trim()]
}

const centerOf = (p: Pt[]): Pt => {
  let x = 0
  let y = 0
  for (const q of p) {
    x += q[0]
    y += q[1]
  }
  return [x / p.length, y / p.length]
}
/** 缩成一点（洞从无到有 / 从有到无就是从中心张开 / 合上） */
const collapse = (p: Pt[], k: number): Pt[] => {
  const [cx, cy] = centerOf(p)
  return p.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k] as Pt)
}
const lerpPts = (a: Pt[], b: Pt[], t: number): Pt[] => a.map(([x, y], i) => [x + (b[i][0] - x) * t, y + (b[i][1] - y) * t] as Pt)
function bboxOf(p: Pt[]): Box {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const [x, y] of p) {
    x0 = Math.min(x0, x)
    y0 = Math.min(y0, y)
    x1 = Math.max(x1, x)
    y1 = Math.max(y1, y)
  }
  return { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) }
}
function polyPath(ctx: Ctx, p: Pt[]): void {
  ctx.beginPath()
  p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.closePath()
}

// ── 版面：三条带（信息带 / 中间 / 字幕带），每个版式在中间那块里摆洞 ───────────

type Bands = { info: Box; main: Box; sub: Box }
function bandsOf(W: number, H: number, land: boolean): Bands {
  if (land) return { info: { x: W * 0.05, y: H * 0.03, w: W * 0.9, h: H * 0.13 }, main: { x: W * 0.05, y: H * 0.18, w: W * 0.9, h: H * 0.6 }, sub: { x: W * 0.08, y: H * 0.81, w: W * 0.84, h: H * 0.13 } }
  return { info: { x: W * 0.06, y: H * 0.03, w: W * 0.88, h: H * 0.14 }, main: { x: W * 0.06, y: H * 0.19, w: W * 0.88, h: H * 0.57 }, sub: { x: W * 0.07, y: H * 0.795, w: W * 0.86, h: H * 0.115 } }
}

/** 字放在哪：box = 字的区域；where = info（放信息带，替掉信息字）/ box（自己的格）/ holes（字本身是看画面的洞） */
type TextSpot = { box: Box; where: 'info' | 'box' | 'holes'; list: boolean; text?: string; family?: string; size?: number; lines?: number; align?: 'left' | 'center' }
type Geo = {
  video: Pt[] | null
  /** 洞里画面怎么取：脸放在洞外接框的 fy 高处，脸高占洞高 frac；native = 原位不缩放（人形洞 / 字里是画面） */
  focus: { fy: number; frac: number; native: boolean }
  media: Pt[] | null
  person: boolean
  text: TextSpot | null
  /** 这个版式另外几处字（说明 / 署名 / 按钮…），每处自己的字号字体 */
  extra?: TextSpot[]
}

function geoOf(shot: Shot, land: boolean, bands: Bands, S: number): Geo {
  const M = bands.main
  const gap = S * 0.035
  const infoSpot = (): TextSpot | null => (shot.text ? { box: bands.info, where: 'info', list: false } : null)
  const seed = 7 + Math.round(shot.t * 10)
  switch (shot.layout) {
    case 'circle': {
      if (land) {
        const r = Math.min(M.h * 0.47, M.w * 0.24)
        const cx = M.x + r + gap * 0.5
        return { video: circlePts(cx, M.y + M.h / 2, r), focus: { fy: 0.45, frac: 0.48, native: false }, media: null, person: false, text: shot.text ? { box: { x: cx + r + gap, y: M.y, w: M.x + M.w - (cx + r + gap), h: M.h }, where: 'box', list: false } : null }
      }
      const r = Math.min(M.w * 0.38, M.h * 0.33)
      const cy = M.y + r
      return { video: circlePts(M.x + M.w / 2, cy, r), focus: { fy: 0.45, frac: 0.48, native: false }, media: null, person: false, text: shot.text ? { box: { x: M.x, y: cy + r + gap, w: M.w, h: M.y + M.h - (cy + r + gap) }, where: 'box', list: false } : null }
    }
    case 'blob': {
      const b: Box = land ? { x: M.x, y: M.y, w: M.w * 0.58, h: M.h } : { x: M.x, y: M.y, w: M.w, h: M.h * 0.6 }
      const t: Box = land ? { x: M.x + M.w * 0.58 + gap, y: M.y, w: M.w * 0.42 - gap, h: M.h } : { x: M.x, y: M.y + M.h * 0.6 + gap, w: M.w, h: M.h * 0.4 - gap }
      return { video: blobPts(b, seed), focus: { fy: 0.42, frac: 0.42, native: false }, media: null, person: false, text: shot.text ? { box: t, where: 'box', list: false } : null }
    }
    case 'person':
      return { video: null, focus: { fy: 0.4, frac: 0.3, native: true }, media: null, person: true, text: infoSpot() }
    case 'word':
      return { video: null, focus: { fy: 0.4, frac: 0.3, native: true }, media: null, person: false, text: { box: M, where: 'holes', list: false } }
    case 'split': {
      const a: Box = land ? { x: M.x, y: M.y, w: (M.w - gap) / 2, h: M.h } : { x: M.x, y: M.y, w: M.w, h: (M.h - gap) * 0.5 }
      const b: Box = land ? { x: M.x + (M.w + gap) / 2, y: M.y, w: (M.w - gap) / 2, h: M.h } : { x: M.x, y: M.y + (M.h + gap) * 0.5, w: M.w, h: (M.h - gap) * 0.5 }
      return { video: rrectPts(a), focus: { fy: 0.45, frac: 0.5, native: false }, media: rrectPts(b), person: false, text: infoSpot() }
    }
    case 'media': {
      if (land) {
        const mb: Box = { x: M.x, y: M.y, w: M.w * 0.64, h: M.h }
        const r = Math.min(M.h * 0.3, M.w * 0.16)
        const cx = M.x + M.w - r
        const cy = M.y + M.h - r
        return { video: circlePts(cx, cy, r), focus: { fy: 0.45, frac: 0.55, native: false }, media: rrectPts(mb), person: false, text: shot.text ? { box: { x: M.x + M.w * 0.64 + gap, y: M.y, w: M.w * 0.36 - gap, h: M.h - r * 2 - gap }, where: 'box', list: false } : null }
      }
      const mb: Box = { x: M.x, y: M.y, w: M.w, h: M.h * 0.68 }
      const r = Math.min(M.h * 0.15, M.w * 0.22)
      const cx = M.x + M.w - r
      const cy = M.y + M.h - r
      return { video: circlePts(cx, cy, r), focus: { fy: 0.45, frac: 0.55, native: false }, media: rrectPts(mb), person: false, text: shot.text ? { box: { x: M.x, y: M.y + M.h * 0.68 + gap, w: M.w - r * 2 - gap, h: M.h * 0.32 - gap }, where: 'box', list: false } : null }
    }
    case 'list': {
      const v: Box = land ? { x: M.x, y: M.y, w: M.w * 0.4, h: M.h } : { x: M.x + M.w * 0.5 + gap * 0.5, y: M.y, w: M.w * 0.5 - gap * 0.5, h: M.h }
      const t: Box = land ? { x: M.x + M.w * 0.4 + gap, y: M.y, w: M.w * 0.6 - gap, h: M.h } : { x: M.x, y: M.y, w: M.w * 0.5 - gap * 0.5, h: M.h }
      return { video: rrectPts(v, 6), focus: { fy: 0.4, frac: 0.36, native: false }, media: null, person: false, text: shot.text ? { box: t, where: 'box', list: true } : null }
    }
    case 'num': {
      // 大数字本身是看画面的洞（Anton 窄粗），下面一行说明刻在红版上
      const [head, rest] = splitHead(shot.text)
      const nb: Box = land ? { x: M.x, y: M.y, w: M.w * 0.62, h: M.h } : { x: M.x, y: M.y, w: M.w, h: M.h * 0.62 }
      const lb: Box = land ? { x: M.x + M.w * 0.62 + gap, y: M.y + M.h * 0.2, w: M.w * 0.38 - gap, h: M.h * 0.6 } : { x: M.x, y: M.y + M.h * 0.62 + gap, w: M.w, h: M.h * 0.38 - gap }
      return {
        video: null,
        focus: { fy: 0.4, frac: 0.3, native: true },
        media: null,
        person: false,
        text: head ? { box: nb, where: 'holes', list: false, text: head, family: 'anton', size: S * (land ? 0.42 : 0.5), lines: 1 } : null,
        extra: rest ? [{ box: lb, where: 'box', list: false, text: rest, size: S * 0.08, lines: 2 }] : []
      }
    }
    case 'duo': {
      // 两个圆洞：主画面 + 素材（对比 / 人和东西）
      if (land) {
        const r = Math.min(M.h * 0.44, M.w * 0.22)
        return { video: circlePts(M.x + M.w * 0.28, M.y + M.h / 2, r), focus: { fy: 0.45, frac: 0.5, native: false }, media: circlePts(M.x + M.w * 0.72, M.y + M.h / 2, r), person: false, text: infoSpot() }
      }
      const r = Math.min(M.w * 0.3, M.h * 0.22)
      return { video: circlePts(M.x + M.w * 0.32, M.y + M.h * 0.3, r), focus: { fy: 0.45, frac: 0.5, native: false }, media: circlePts(M.x + M.w * 0.68, M.y + M.h * 0.66, r), person: false, text: infoSpot() }
    }
    case 'slit': {
      // 一条横缝：只露出眼睛到下巴那一段（像从信封缝里看人），上面刻大字、下面刻一行
      const [head, rest] = splitHead(shot.text)
      const sb: Box = { x: M.x, y: M.y + M.h * (land ? 0.34 : 0.36), w: M.w, h: M.h * (land ? 0.32 : 0.26) }
      const ab: Box = { x: M.x, y: M.y, w: M.w, h: sb.y - M.y - gap }
      const bb: Box = { x: M.x, y: sb.y + sb.h + gap, w: M.w, h: M.y + M.h - (sb.y + sb.h + gap) }
      return {
        video: rrectPts(sb, 9),
        focus: { fy: 0.5, frac: 0.78, native: false },
        media: null,
        person: false,
        text: head ? { box: ab, where: 'box', list: false, text: head } : null,
        extra: rest ? [{ box: bb, where: 'box', list: false, text: rest, size: S * 0.07, lines: 2 }] : []
      }
    }
    case 'arch': {
      // 拱门洞（上面半圆、下面平的），下面刻字
      const ab: Box = land ? { x: M.x + M.w * 0.04, y: M.y, w: M.w * 0.4, h: M.h } : { x: M.x + M.w * 0.1, y: M.y, w: M.w * 0.8, h: M.h * 0.76 }
      const tb: Box = land ? { x: M.x + M.w * 0.48, y: M.y, w: M.w * 0.52, h: M.h } : { x: M.x, y: M.y + M.h * 0.76 + gap, w: M.w, h: M.h * 0.24 - gap }
      return { video: archPts(ab), focus: { fy: 0.42, frac: 0.36, native: false }, media: null, person: false, text: shot.text ? { box: tb, where: 'box', list: false } : null }
    }
    case 'quote': {
      // 金句：左上一个巨大的引号洞，几行字刻在红版上，右下一个小圆洞是人
      const [head, rest] = splitHead(shot.text)
      const r = land ? Math.min(M.h * 0.3, M.w * 0.15) : Math.min(M.w * 0.2, M.h * 0.15)
      const cx = M.x + M.w - r
      const cy = M.y + M.h - r
      const qb: Box = { x: M.x, y: M.y, w: M.w * 0.3, h: M.h * 0.22 }
      const tb: Box = land ? { x: M.x + M.w * 0.06, y: M.y + M.h * 0.18, w: M.w * 0.66, h: M.h * 0.6 } : { x: M.x, y: M.y + M.h * 0.17, w: M.w, h: M.h * 0.5 }
      const bb: Box = { x: M.x, y: cy - S * 0.05, w: cx - r - gap - M.x, h: S * 0.1 }
      const extra: TextSpot[] = [{ box: qb, where: 'holes', list: false, text: '“', family: 'anton', size: S * 0.42, lines: 1, align: 'left' }]
      if (rest) extra.push({ box: bb, where: 'box', list: false, text: `—— ${rest}`, size: S * 0.05, lines: 1, align: 'left' })
      return { video: circlePts(cx, cy, r), focus: { fy: 0.45, frac: 0.55, native: false }, media: null, person: false, text: head ? { box: tb, where: 'box', list: false, text: head, size: S * 0.1, lines: 3, align: 'left' } : null, extra }
    }
    case 'chapter': {
      // 章节页：巨大的编号刻在红版上（洞里是底色），下面章节名，人缩成右下一个小圆洞
      const [head, rest] = splitHead(shot.text)
      const r = land ? Math.min(M.h * 0.32, M.w * 0.16) : Math.min(M.w * 0.22, M.h * 0.17)
      const cx = M.x + M.w - r
      const cy = M.y + M.h - r
      const nb: Box = land ? { x: M.x, y: M.y, w: M.w * 0.62, h: M.h * 0.7 } : { x: M.x, y: M.y, w: M.w, h: M.h * 0.56 }
      const tb: Box = land ? { x: M.x, y: M.y + M.h * 0.72, w: M.w * 0.62, h: M.h * 0.28 } : { x: M.x, y: M.y + M.h * 0.58, w: cx - r - gap - M.x, h: M.h * 0.42 }
      return {
        video: circlePts(cx, cy, r),
        focus: { fy: 0.45, frac: 0.55, native: false },
        media: null,
        person: false,
        text: head ? { box: nb, where: 'box', list: false, text: head, family: 'anton', size: S * (land ? 0.5 : 0.62), lines: 1, align: 'left' } : null,
        extra: rest ? [{ box: tb, where: 'box', list: false, text: rest, size: S * 0.09, lines: 3, align: 'left' }] : []
      }
    }
    case 'end': {
      // 片尾：人在上面一个圆洞，下面刻标题，再下面刻一排「关注 点赞 收藏」
      const [head, rest] = splitHead(shot.text)
      if (land) {
        const r = Math.min(M.h * 0.46, M.w * 0.22)
        const cx = M.x + r + gap
        const tb: Box = { x: cx + r + gap * 2, y: M.y + M.h * 0.15, w: M.x + M.w - (cx + r + gap * 2), h: M.h * 0.45 }
        const bb: Box = { x: tb.x, y: tb.y + tb.h + gap, w: tb.w, h: M.h * 0.2 }
        return { video: circlePts(cx, M.y + M.h / 2, r), focus: { fy: 0.45, frac: 0.5, native: false }, media: null, person: false, text: head ? { box: tb, where: 'box', list: false, text: head } : null, extra: [{ box: bb, where: 'box', list: false, text: rest || '关注　点赞　收藏', size: S * 0.06, lines: 1 }] }
      }
      const r = Math.min(M.w * 0.36, M.h * 0.29)
      const cy = M.y + r
      const tb: Box = { x: M.x, y: cy + r + gap, w: M.w, h: M.h * 0.22 }
      const bb: Box = { x: M.x, y: tb.y + tb.h + gap * 0.5, w: M.w, h: M.y + M.h - (tb.y + tb.h + gap * 0.5) }
      return { video: circlePts(M.x + M.w / 2, cy, r), focus: { fy: 0.45, frac: 0.5, native: false }, media: null, person: false, text: head ? { box: tb, where: 'box', list: false, text: head } : null, extra: [{ box: bb, where: 'box', list: false, text: rest || '关注　点赞　收藏', size: S * 0.065, lines: 1 }] }
    }
    default:
      return { video: blobPts(M, seed), focus: { fy: 0.42, frac: 0.34, native: false }, media: null, person: false, text: infoSpot() }
  }
}

/** 洞里画面的变换（work 坐标 → 画布：p' = p * s + d） */
type Frame2 = { s: number; dx: number; dy: number }
function framingOf(geo: Geo, face: Box, W: number, H: number): Frame2 {
  if (geo.focus.native || !geo.video) return { s: 1, dx: 0, dy: 0 }
  const hb = bboxOf(geo.video)
  const cover = Math.max(hb.w / W, hb.h / H)
  const s = clamp((hb.h * geo.focus.frac) / Math.max(1, face.h), cover, Math.max(cover, 1) * 2.6)
  const fcx = face.x + face.w / 2
  const fcy = face.y + face.h / 2
  const dx = clamp(hb.x + hb.w / 2 - fcx * s, hb.x + hb.w - W * s, hb.x)
  const dy = clamp(hb.y + hb.h * geo.focus.fy - fcy * s, hb.y + hb.h - H * s, hb.y)
  return { s, dx, dy }
}

// ── 刻字：一段字按刻法变成蒙版上的洞 ─────────────────────────────────

type CutText = { lines: string[]; box: Box; family: string; size: number; align: 'left' | 'center'; lineH: number }

/** 字号：放得进 box（最多 maxLines 行；自己没换行的长句按宽度断开） */
function fitCut(ctx: Ctx, raw: string, box: Box, family: string, size0: number, maxLines: number, align: 'left' | 'center', lineK = 1.22): CutText {
  const given = raw.split('/').map((s) => s.trim()).filter(Boolean)
  let size = size0
  let lines = given
  for (let iter = 0; iter < 12; iter += 1) {
    setFont(ctx, size, { family, weight: 900 })
    lines = []
    for (const g of given) {
      if (ctx.measureText(g).width <= box.w || given.length >= maxLines) {
        lines.push(g)
        continue
      }
      // 太长：按字宽断成两半（中文按字、英文按空格）
      const chars = Array.from(g)
      let cut = Math.ceil(chars.length / 2)
      const sp = g.lastIndexOf(' ', Math.floor(g.length / 2) + 4)
      if (sp > 0 && /[a-z]/i.test(g)) cut = Array.from(g.slice(0, sp)).length
      lines.push(chars.slice(0, cut).join('').trim(), chars.slice(cut).join('').trim())
    }
    lines = lines.filter(Boolean).slice(0, Math.max(maxLines, given.length))
    const wide = Math.max(...lines.map((l) => ctx.measureText(l).width), 1)
    const tall = lines.length * size * lineK
    if (wide <= box.w && tall <= box.h) break
    size *= Math.min(box.w / wide, box.h / tall, 0.95)
  }
  return { lines, box, family, size, align, lineH: size * lineK }
}

/**
 * 把一段字刻进 ctx（蒙版：画白 = 挖洞）。t = 这段字出现了几秒，inDur = 刻完用时，closeK 0..1 = 合上（换版式时旧字逐字合上）。
 * 每个字单独画，刻法决定它这一刻的位置 / 缩放 / 透明。
 */
function cutText(ctx: Ctx, ct: CutText, anim: Anim, t: number, inDur: number, closeK: number, seed: number, listStep = 0): void {
  if (!ct.lines.length) return
  setFont(ctx, ct.size, { family: ct.family, weight: 900 })
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  const total = ct.lines.length * ct.lineH
  const y0 = ct.box.y + (ct.box.h - total) / 2
  const chars: Array<{ ch: string; x: number; base: number; w: number; line: number }> = []
  ct.lines.forEach((line, li) => {
    const ws = Array.from(line).map((ch) => ctx.measureText(ch).width)
    const lw = ws.reduce((a, b) => a + b, 0)
    let x = ct.align === 'center' ? ct.box.x + (ct.box.w - lw) / 2 : ct.box.x
    const base = y0 + li * ct.lineH + ct.lineH * 0.5 + ct.size * 0.36
    Array.from(line).forEach((ch, ci) => {
      chars.push({ ch, x, base, w: ws[ci], line: li })
      x += ws[ci]
    })
  })
  const n = chars.length
  const stagger = Math.min(0.06, (inDur * 0.6) / Math.max(1, n))
  ctx.fillStyle = '#ffffff'
  // 清单：一条条刻出来（第 li 条从 li × listStep 秒开始）
  const startOf = (c: { line: number }, i: number): number => (listStep > 0 ? c.line * listStep + (i - chars.findIndex((q) => q.line === c.line)) * stagger : anim === 'slide' || anim === 'wipe' ? c.line * 0.12 : i * stagger)
  let lastShown = -1
  chars.forEach((c, i) => {
    if (c.ch === ' ') return
    const own = Math.max(0.12, inDur - stagger * n)
    const p = clamp01((t - startOf(c, i)) / own)
    const close = clamp01(closeK * 1.6 - ((n - 1 - i) / Math.max(1, n)) * 0.6)
    if (p <= 0 || close >= 1) return
    lastShown = i
    const e = easeOut(p)
    const cx = c.x + c.w / 2
    const cy = c.base - ct.size * 0.36
    ctx.save()
    let a = 1
    let dx = 0
    let dy = 0
    let sx = 1
    let sy = 1
    let rot = 0
    switch (anim) {
      case 'rise':
        dy = (1 - e) * ct.size * 1.05
        break
      case 'type':
        a = p > 0 ? 1 : 0
        break
      case 'stamp': {
        const k = 1 + (1 - easeOut(clamp01(p * 1.4))) * 0.9
        sx = k
        sy = k
        a = clamp01(p * 3)
        break
      }
      case 'slide':
        dx = -(1 - e) * ct.box.w * 0.35
        break
      case 'drop':
        dy = -(1 - easeBack(p, 1.6)) * ct.size * 1.2
        a = clamp01(p * 4)
        break
      case 'flip':
        sy = clamp(easeBack(p, 1.8), 0, 1.2)
        break
      case 'scatter': {
        const ang = hash(seed + i * 3.7) * TAU
        dx = Math.cos(ang) * (1 - e) * ct.size * 2.2
        dy = Math.sin(ang) * (1 - e) * ct.size * 2.2
        rot = (hash(seed + i * 9.1) - 0.5) * 2 * (1 - e)
        a = clamp01(p * 2)
        break
      }
      case 'wipe':
        break
    }
    // 合上：字竖着压扁、往刻线里收
    if (close > 0) sy *= 1 - easeInOut(close)
    // rise / slide / wipe：裁在这一行的刻线框里（字从刻线下 / 框外出来）
    if (anim === 'rise' || anim === 'slide' || anim === 'wipe') {
      const ly = c.base - ct.size * 0.92
      ctx.beginPath()
      if (anim === 'wipe') {
        const lineChars = chars.filter((q) => q.line === c.line)
        const lx0 = lineChars[0]?.x ?? c.x
        const lx1 = (lineChars[lineChars.length - 1]?.x ?? c.x) + (lineChars[lineChars.length - 1]?.w ?? c.w)
        const pw = easeInOut(clamp01((t - c.line * 0.12) / Math.max(0.15, inDur * 0.8)))
        ctx.rect(lx0 - ct.size * 0.1, ly, (lx1 - lx0 + ct.size * 0.2) * pw, ct.size * 1.25)
      } else ctx.rect(ct.box.x - ct.size, ly, ct.box.w + ct.size * 2, ct.size * 1.25)
      ctx.clip()
    }
    ctx.globalAlpha *= a
    ctx.translate(cx + dx, cy + dy)
    ctx.rotate(rot)
    ctx.scale(sx, sy)
    ctx.fillText(c.ch, -c.w / 2, ct.size * 0.36)
    ctx.restore()
  })
  // 打字：最后一个字后面一块闪烁的刻刀光标
  if (anim === 'type' && lastShown >= 0 && lastShown < n - 1 && closeK <= 0) {
    const c = chars[lastShown]
    if (Math.floor(t * 4) % 2 === 0) ctx.fillRect(c.x + c.w + ct.size * 0.06, c.base - ct.size * 0.8, ct.size * 0.12, ct.size * 0.95)
  }
}

// ── 离屏画布 ────────────────────────────────────────────────────────

const pool = new Map<string, HTMLCanvasElement>()
function layer(name: string, W: number, H: number): { c: HTMLCanvasElement; g: Ctx } | null {
  if (typeof document === 'undefined') return null
  let c = pool.get(name)
  if (!c) {
    c = document.createElement('canvas')
    pool.set(name, c)
  }
  if (c.width !== W || c.height !== H) {
    c.width = W
    c.height = H
  }
  const g = c.getContext('2d')
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalCompositeOperation = 'source-over'
  g.globalAlpha = 1
  g.clearRect(0, 0, W, H)
  return { c, g }
}

/** 抠像层下面那段原画（引擎 attachOriginalPlates 交给参数 __orig），画成和本层快照一样的坐标 */
function originalPlate(tools: Tools, v: MotionValues, box: Box, W: number, H: number): HTMLCanvasElement | null {
  const token = wstr(v, '__orig', '')
  if (!token) return null
  const pict = pictOf(tools.image(token) ?? null)
  if (!pict) return null
  const l = layer('orig', W, H)
  if (!l) return null
  l.g.drawImage(pict.img, box.x, box.y, box.w, box.h)
  return l.c
}

function coverInto(g: Ctx, p: Pict, b: Box): void {
  const s = Math.max(b.w / p.iw, b.h / p.ih)
  g.drawImage(p.img, b.x + (b.w - p.iw * s) / 2, b.y + (b.h - p.ih * s) / 2, p.iw * s, p.ih * s)
}

/** 手绘细线：从洞口右上往外斜着划出去，带几个小折（海报里那根针一样的线），progress 0..1 画出来 */
function scratch(ctx: Ctx, from: Pt, to: Pt, S: number, k: number, seed: number, color: string): void {
  if (k <= 0) return
  const r = rand(seed)
  const pts: Pt[] = []
  const n = 9
  for (let i = 0; i <= n; i += 1) {
    const u = i / n
    const jx = i && i < n ? (r() - 0.5) * S * 0.03 : 0
    const jy = i && i < n ? (r() - 0.5) * S * 0.015 : 0
    pts.push([from[0] + (to[0] - from[0]) * u + jx, from[1] + (to[1] - from[1]) * u + jy])
  }
  const upto = k * n
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = Math.max(1, S * 0.0024)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i <= Math.ceil(upto); i += 1) {
    const f = Math.min(1, upto - (i - 1))
    const [ax, ay] = pts[i - 1]
    const [bx, by] = pts[i]
    ctx.lineTo(ax + (bx - ax) * f, ay + (by - ay) * f)
  }
  ctx.stroke()
  ctx.restore()
}

// ── fx-eb3-rcut ─────────────────────────────────────────────────────

const FAMILY: Record<string, string> = { douyin: 'douyin', sans: 'sans', mono: 'mono', serif: 'serif', anton: 'anton' }

function paintRcut(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot('eb3-rcut', work)
  if (!snap) return
  const orig = matted ? originalPlate(tools, v, box, W, H) : null
  const face = faceRect(item, box, matted ? snap : null)
  // 没抠像时人形洞没有形状可挖：那一段按 full 八边形大洞画
  const shots = parseShots(wstr(v, 'shots', '')).map((s): Shot => (s.layout === 'person' && !matted ? { ...s, layout: 'full' } : s))
  const bands = bandsOf(W, H, land)
  const trans = clamp(wnum(v, 'transSec', 0.6), 0.1, 2)
  const inSec = clamp(wnum(v, 'inSec', 0.6), 0.05, 3)
  let c = 0
  for (let i = 1; i < shots.length; i += 1) if (t >= shots[i].t) c = i
  const cur = shots[c]
  const prev = c > 0 ? shots[c - 1] : null
  const since = t - cur.t
  const m = prev ? easeInOut(since / trans) : 1
  const gCur = geoOf(cur, land, bands, S)
  const gPrev = prev ? geoOf(prev, land, bands, S) : null
  // 开场：洞从中心张开（弹一下）
  const open = c === 0 ? clamp(easeBack(clamp01(t / inSec), 1.4), 0, 1.06) : 1
  const holeOf = (a: Pt[] | null, b: Pt[] | null): Pt[] | null => {
    if (!a && !b) return null
    const to = b ?? collapse(a as Pt[], 0)
    const from = a ?? collapse(b as Pt[], 0)
    // 要消失的洞在变形的前一半就合上（素材片段这时多半已经结束，洞里只剩底色）；新开的洞后一半张开
    const k = !b ? clamp01(m * 2) : !a ? clamp01(m * 2 - 1) : m
    if (!b && k >= 1) return null
    const p = gPrev ? lerpPts(from, to, easeInOut(k)) : to
    return open < 1 ? collapse(p, open) : p
  }
  const video = holeOf(gPrev?.video ?? null, gCur.video)
  const pick = (s: Shot | null): Pict | null => (s && s.media >= 0 ? pictOf(tools.image(wstr(v, s.media ? `img${s.media + 1}` : 'img', '')) ?? null) : null)
  const pc = pick(cur)
  const pp = pick(prev)
  // 要合上的素材洞里已经没画面了（素材片段先结束了）：直接合上，不留一个空框
  const media = !gCur.media && !pp ? null : holeOf(gPrev?.media ?? null, gCur.media)
  // 人形洞没法逐点变形：离开时人形一直挖着、等新洞长大盖住它，最后 0.3 才淡掉；进来时前 0.3 就挖满（半透明的红只闪一下）
  const personW = (gCur.person ? clamp01(m / 0.3) : 0) + (gPrev?.person ? clamp01((1 - m) / 0.3) : 0)
  const fPrev = gPrev ? framingOf(gPrev, face, W, H) : null
  const fCur = framingOf(gCur, face, W, H)
  const fr: Frame2 = fPrev ? { s: fPrev.s + (fCur.s - fPrev.s) * m, dx: fPrev.dx + (fCur.dx - fPrev.dx) * m, dy: fPrev.dy + (fCur.dy - fPrev.dy) * m } : fCur
  // 颜色：红版 / 白版，这一段带 ! 就翻过来；换版式时整张纸渐变翻色
  const red = rgbOf(wstr(v, 'red', RED), [230, 0, 18])
  const baseWhite = wstr(v, 'mode', 'red') === 'white'
  const whiteAt = (s: Shot | null): number => (s ? (s.invert !== baseWhite ? 1 : 0) : 0)
  const wk = prev ? whiteAt(prev) + (whiteAt(cur) - whiteAt(prev)) * m : whiteAt(cur)
  const sheetC = mixRgb(red, WHITE, wk)
  const baseC = mixRgb(WHITE, red, wk)
  const family = FAMILY[wstr(v, 'font', 'douyin')] ?? 'douyin'
  const shapes = layer('shapes', W, H)
  const texts = layer('texts', W, H)
  const vid = layer('vid', W, H)
  if (!shapes || !texts || !vid) return

  // ① 形状洞（主画面 / 素材 / 人形）：shapes；字洞：texts（字不描边，描边只描形状洞）
  shapes.g.fillStyle = '#ffffff'
  if (video) {
    polyPath(shapes.g, video)
    shapes.g.fill()
  }
  if (media) {
    polyPath(shapes.g, media)
    shapes.g.fill()
  }
  if (personW > 0.001 && matted) {
    // 人形洞：抠像的人（按这一刻的取景摆），腰以下被字幕带上面的红边切掉
    shapes.g.save()
    shapes.g.beginPath()
    shapes.g.rect(0, 0, W, bands.sub.y - S * 0.03)
    shapes.g.clip()
    shapes.g.globalAlpha = clamp01(personW) * open
    shapes.g.setTransform(fr.s, 0, 0, fr.s, fr.dx, fr.dy)
    shapes.g.drawImage(snap, 0, 0)
    shapes.g.restore()
  }

  // ② 字洞：信息字、这一段的大字 / 清单（上一段的字在换版式的前半程合上）、字幕
  const info = wstr(v, 'info', '').split('|').map((s) => s.trim()).filter(Boolean)
  const infoBusy = (g: Geo | null): number => (g?.text?.where === 'info' ? 1 : 0)
  const infoHide = prev ? infoBusy(gPrev) + (infoBusy(gCur) - infoBusy(gPrev)) * m : infoBusy(gCur)
  if (info.length && infoHide < 1) {
    const tilt = (clamp(wnum(v, 'tilt', -16), -40, 40) * Math.PI) / 180
    const g = texts.g
    let fs = S * 0.026
    setFont(g, fs, { family: 'mono', weight: 700 })
    let wide = Math.max(...info.map((l) => g.measureText(l).width), 1)
    const fitW = bands.info.w / Math.max(0.3, Math.cos(tilt))
    if (wide > fitW) {
      fs *= fitW / wide
      setFont(g, fs, { family: 'mono', weight: 700 })
      wide = Math.max(...info.map((l) => g.measureText(l).width), 1)
    }
    const lh = fs * 1.3
    const rise = Math.abs(Math.sin(tilt)) * wide
    const blockH = rise + info.length * lh * Math.cos(tilt)
    if (blockH > bands.info.h) fs *= bands.info.h / blockH
    setFont(g, fs, { family: 'mono', weight: 700 })
    const lh2 = fs * 1.3
    const x0 = bands.info.x
    const y0 = bands.info.y + (tilt < 0 ? Math.abs(Math.sin(tilt)) * Math.max(...info.map((l) => g.measureText(l).width), 1) : 0) + lh2 * 0.8
    g.save()
    g.globalAlpha = 1 - infoHide
    g.translate(x0, y0)
    g.rotate(tilt)
    // 开头逐字刻出来（打字）
    const ct: CutText = { lines: info, box: { x: 0, y: -lh2 * 0.8, w: wide, h: info.length * lh2 }, family: 'mono', size: fs, align: 'left', lineH: lh2 }
    cutText(g, ct, 'type', t - 0.2, 1.2, 0, 3)
    g.restore()
  }
  const autoAnim = (i: number): Anim => ANIMS[i % ANIMS.length]
  const shotText = (s: Shot, g: Geo, tt: number, close: number, idx: number): void => {
    if (tt <= 0) return
    const spots = [g.text, ...(g.extra ?? [])].filter((x): x is TextSpot => Boolean(x))
    spots.forEach((spot, si) => {
      const raw = spot.text ?? s.text
      if (!raw) return
      const target = spot.where === 'holes' ? vid.g : texts.g
      const anim = s.anim || autoAnim(idx + si)
      const t2 = tt - si * 0.25
      if (spot.list) {
        const items = raw.split('/').map((x) => x.trim()).filter(Boolean)
        const ct = fitCut(target, items.map((x, i) => `${i + 1}  ${x}`).join('/'), spot.box, spot.family ?? family, S * 0.075, items.length, 'left', 1.6)
        // 一条条刻出来：这一段时长的 70% 里排开（讲第几条刻第几条）
        const span = (s === cur ? nextT : cur.t) - s.t
        const step = clamp((span * 0.7) / Math.max(1, items.length), 0.2, 2.5)
        cutText(target, ct, anim, t2, 0.45, close, idx * 31, step)
        return
      }
      const big = spot.size ?? (spot.where === 'info' ? S * 0.085 : spot.where === 'holes' ? S * 0.32 : S * 0.11)
      const lines = spot.lines ?? (spot.where === 'holes' ? 3 : 2)
      const align = spot.align ?? (spot.where === 'info' ? 'left' : 'center')
      const ct = fitCut(target, raw, spot.box, spot.family ?? family, big, lines, align, spot.where === 'holes' ? 1.05 : 1.2)
      cutText(target, ct, anim, t2, 0.6, close, idx * 31 + si * 7)
    })
  }  // 这一段到哪结束：下一段的起点；最后一段到效果条结尾
  const nextT = c + 1 < shots.length ? shots[c + 1].t : Math.max(cur.t + 1, item.duration ?? cur.t + 3)
  // 字里是画面（word）：先把字刻进 vid 当画面的蒙版
  if (gPrev && prev) shotText(prev, gPrev, t - prev.t - (c - 1 === 0 ? 0 : trans * 0.5), clamp01(since / (trans * 0.55)), c - 1)
  shotText(cur, gCur, since - (prev ? trans * 0.5 : Math.min(0.3, inSec * 0.5)), 0, c)
  // 字幕：刻在字幕带里（引擎收进来的 __sub）
  // 选了别的字幕动画：照样画进 texts（它只当挖洞的蒙版用，所以不要底板 / 描边，颜色只看不透明度）
  const subSz = clamp(wnum(v, 'subSize', 0.06), 0.02, 0.1) * S
  const fxDone = trySubFx(texts.g, v, bands.sub, { fg: '#ffffff', hl: '#ffffff', family: 'douyin', size: subSz })
  const sub = !fxDone && boolParam(v, 'subs', true) ? wstr(v, '__sub', '').trim() : ''
  if (sub) {
    const st = Math.max(0, wnum(v, '__subT', 0))
    const sd = Math.max(0.2, wnum(v, '__subD', 2))
    const raw = wstr(v, 'subAnim', 'auto')
    const anim: Anim = (ANIMS as readonly string[]).includes(raw) ? (raw as Anim) : ANIMS[Math.floor(hash(sub.length * 7.7 + sub.charCodeAt(0)) * ANIMS.length) % ANIMS.length]
    const ct = fitCut(texts.g, sub.replace(/\*\*/g, ''), bands.sub, 'douyin', clamp(wnum(v, 'subSize', 0.06), 0.02, 0.1) * S, 2, 'center', 1.25)
    cutText(texts.g, ct, anim, st, Math.min(0.45, sd * 0.4), clamp01((st - (sd - 0.12)) / 0.12), sub.length)
  }

  // ③ 洞里的画面：主画面（按取景摆；抠像时原画垫在人后面）→ 只留在主画面洞 / 人形洞 / 字里是画面的那些字里
  const vMask = layer('vmask', W, H)
  if (!vMask) return
  vMask.g.fillStyle = '#ffffff'
  if (video) {
    polyPath(vMask.g, video)
    vMask.g.fill()
  }
  if (personW > 0.001 && matted) vMask.g.drawImage(shapes.c, 0, 0)
  // word 的字刻在了 vid 上：挪进 vMask 当洞，并且也是总蒙版的一部分
  vMask.g.drawImage(vid.c, 0, 0)
  shapes.g.drawImage(vid.c, 0, 0)
  vid.g.clearRect(0, 0, W, H)
  vid.g.save()
  vid.g.setTransform(fr.s, 0, 0, fr.s, fr.dx, fr.dy)
  if (orig && personW < 0.999) {
    vid.g.globalAlpha = 1 - personW
    vid.g.drawImage(orig, 0, 0)
    vid.g.globalAlpha = 1
  }
  vid.g.drawImage(snap, 0, 0)
  vid.g.restore()
  vid.g.globalCompositeOperation = 'destination-in'
  vid.g.drawImage(vMask.c, 0, 0)
  vid.g.globalCompositeOperation = 'source-over'

  // ④ 合成：底色 → 洞里的画面 / 素材 → 红版（挖掉所有洞）→ 形状洞的描边 → 手绘细线
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = baseC
  ctx.fillRect(0, 0, W, H)
  ctx.drawImage(vid.c, 0, 0)
  if (media) {
    const mb = bboxOf(media)
    ctx.save()
    polyPath(ctx, media)
    ctx.clip()
    ctx.fillStyle = mixRgb(red, WHITE, 0.82)
    ctx.fillRect(mb.x, mb.y, mb.w, mb.h)
    if (pp && pp !== pc && m < 1) coverInto(ctx, pp, mb)
    if (pc) {
      ctx.globalAlpha = pp && pp !== pc ? m : 1
      coverInto(ctx, pc, mb)
    }
    ctx.restore()
  }
  const sheet = layer('sheet', W, H)
  if (!sheet) {
    ctx.restore()
    return
  }
  sheet.g.fillStyle = sheetC
  sheet.g.fillRect(0, 0, W, H)
  sheet.g.globalCompositeOperation = 'destination-out'
  sheet.g.drawImage(shapes.c, 0, 0)
  sheet.g.drawImage(texts.c, 0, 0)
  sheet.g.globalCompositeOperation = 'source-over'
  ctx.drawImage(sheet.c, 0, 0)
  // 描边：形状洞往外扩一圈（绕一圈画 12 次），减掉洞本身，染成和红版相反的颜色
  const sw = clamp(wnum(v, 'stroke', 0.006), 0, 0.03) * S
  if (sw >= 0.5) {
    const ring = layer('ring', W, H)
    if (ring) {
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * TAU
        ring.g.drawImage(shapes.c, Math.cos(a) * sw, Math.sin(a) * sw)
      }
      ring.g.globalCompositeOperation = 'destination-out'
      ring.g.drawImage(shapes.c, 0, 0)
      ring.g.globalCompositeOperation = 'source-in'
      ring.g.fillStyle = mixRgb(WHITE, red, wk)
      ring.g.fillRect(0, 0, W, H)
      ring.g.globalCompositeOperation = 'source-over'
      ctx.drawImage(ring.c, 0, 0)
    }
  }
  if (boolParam(v, 'scratch', false) && video && personW < 0.5) {
    const hb = bboxOf(video)
    const k = clamp01((since - (prev ? trans : 0.2)) / 0.9)
    const from: Pt = [hb.x + hb.w * 0.62, hb.y + hb.h * 0.28]
    const to: Pt = [Math.min(W * 0.93, hb.x + hb.w * 0.95), Math.max(bands.info.y + bands.info.h * 0.2, hb.y - S * 0.12)]
    scratch(ctx, from, to, S, k, 11 + c, sheetC)
    scratch(ctx, [hb.x + hb.w * 0.55, hb.y + hb.h * 0.62], [hb.x + hb.w * 0.7, hb.y + hb.h * 0.2], S, clamp01(k * 1.3 - 0.3), 17 + c, sheetC)
  }
  ctx.restore()
}

export const EB3G_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-rcut': paintRcut
}

/** 效果面板缩略图：红纸上一块白色八边形洞 + 左上角一段斜排小字 + 底下一行挖出来的字 */
export function paintEb3gThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3G_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  ctx.fillStyle = RED
  ctx.fillRect(0, 0, W, H)
  const hole = blobPts({ x: W * 0.08, y: H * 0.3, w: W * 0.84, h: H * 0.42 }, 7)
  polyPath(ctx, hole)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.save()
  ctx.translate(W * 0.08, H * 0.2)
  ctx.rotate(-0.28)
  setFont(ctx, S * 0.07, { family: 'mono', weight: 700 })
  ctx.fillText('truehood', 0, 0)
  ctx.fillText('2026.11.2-11.7', 0, S * 0.09)
  ctx.restore()
  setFont(ctx, S * 0.11, { family: 'douyin', weight: 900 })
  ctx.textAlign = 'center'
  ctx.fillText('红版镂空', W / 2, H * 0.88)
  ctx.restore()
  return true
}
