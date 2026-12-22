/**
 * 「多层版式」第十一种剪辑风格（黑白显影）元件车间 · 第二批：海报版式和更多场合。和第一批（fxEb3h.ts）同一套质感：
 * 一比特黑白（只有纯黑纯白、带复印颗粒）、3×3 粗黑缝格子、扫描光显影、黑底白色粗体；动作是硬的（两档定格、反白一帧），唯一柔的是扫描光。
 *
 * - fx-eb3s11-layout  海报版式：主画面从海报栏的窗口里缩出去，排成另一种海报，讲完放大回去 ——
 *                     grid 3×3 格子（中间一格是彩色的人，其余八格是她的黑白裁切、隔一会儿翻一格）/ side 左边黑色竖栏竖排大字 /
 *                     cinema 中间一条宽银幕、上面黑底大字、下面一排黑白小样 / duo 人在上、素材在下（素材先黑白，讲到再显影）
 * - fx-eb3s11-number  大数字：黑块从左切出来，数字一档档跳上去，落地反白一帧；旁边条形码 + 小字
 * - fx-eb3s11-list    索引清单：像目录页一行行切出来，讲到的那行反白、扫描光划过，讲完的划掉
 * - fx-eb3s11-compare 黑白对比：两张黑白格子卡并排，中间黑块 VS；讲到结论赢的那张扫描显影成彩色 + WIN，输的压暗打一道黑杠
 * - fx-eb3s11-quote   金句：画面压成黑白，几条黑色打码条一条条打出白字（方块光标）
 * - fx-eb3s11-tag     条码标签（叠加）：脸旁边一张白底条码贴纸，两档滑进来、落地反白一帧
 * - fx-eb3s11-ticker  跑马字带（叠加）：一条黑底白字横带，英文大写短词滚过去
 * - fx-eb3s11-ending  片尾：画面裂成 3×3，中间一格彩色的人、其余黑白裁切，上面黑底大字，下面一排黑块按钮，第一个被点成「已关注」
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */
import { boolParam, numParam as wnum, strParam as wstr, type MotionParamDef, type MotionValues } from './motionParams'
import { easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, hash, lerp, pictOf, sec, setFont, timeOf, type Box, type Ctx, type FxItem } from './fxWgKit'
import { contentOf, cuesOfTimes, curAt, lerpL, mainCover, morphOf, nearFace, type LRect } from './fxEb3Lay'
import { blackLabel, cellsOf, developIn, drawCell, frameWindow, gridDims, ink, mono, pictCanvas, setGrainTime, zoneOf } from './fxEb3h'

const IN = (def: number, label = '入场用时'): MotionParamDef => sec(R('inSec', label, 'anim', 0.1, 3, 0.01, def))
const OUT = (def: number, label = '结尾收走（0 = 直接消失）'): MotionParamDef => sec(R('outSec', label, 'anim', 0, 2, 0.01, def))
const GRAIN = (): MotionParamDef => R('grain', '黑白颗粒（复印毛刺）', 'look', 0, 1, 0.01, 0.45)
const LEVEL = (): MotionParamDef => R('level', '黑白分界（越大越白）', 'look', -0.5, 0.5, 0.01, 0)
const MONO = (def: boolean): MotionParamDef => B('mono', '这一段画面压成黑白', 'look', def)
const POS = (): MotionParamDef =>
  Sel('pos', '放哪', 'transform', 'auto', [
    ['auto', '自动（胸前，避开脸；横屏放人旁边）'],
    ['top', '上方'],
    ['middle', '中间'],
    ['bottom', '下方（字幕上面）']
  ])
const pipes = (raw: string): string[] => raw.split(/\s*[|\n]\s*/).map((x) => x.trim()).filter(Boolean)
const WHITE = '#ffffff'

export const S11_LAYOUTS: Array<[string, string]> = [
  ['grid', '3×3 格子：中间一格彩色的人，其余八格黑白裁切（默认）'],
  ['side', '左边黑色竖栏竖排大字，人在右边'],
  ['cinema', '中间一条宽银幕，上面黑底大字，下面一排黑白小样'],
  ['duo', '人在上、素材在下（素材先黑白，讲到再显影）']
]

// ── 元件表 ────────────────────────────────────────────────────────────

export const EB3S11_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3s11-layout',
    name: '黑白显影·海报版式（主画面从海报栏窗口缩出去排成 格子 / 竖栏 / 宽银幕 / 上下两格，讲完放大回去）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      Sel('layout', '版式', 'look', 'grid', S11_LAYOUTS),
      T('title', '大字（| 分行；英文全大写最像海报）', 'LOOK|BOOK'),
      T('sub', '小字一行（日期 / 期数 / 说明）', ''),
      T('items', '标签（| 分隔：第一个给人，第二个给素材）', ''),
      I('img', '素材（duo 用）'),
      { ...T('times', '素材显影成彩色的秒数（效果条里第几秒；空 = 三分之一处）', ''), when: [{ key: 'layout', is: ['duo'] }] },
      B('head', '海报栏有标题栏（和海报栏一致，用来对齐窗口）', 'look', true),
      // 「海报栏有信息栏」不摆：版式底边夹在画面 0.8 处，信息栏有没有都不改窗口（参数体检 12-01；画法照旧按默认 true 读）
      GRAIN(),
      LEVEL(),
      IN(0.7, '缩出去的用时'),
      OUT(0.6, '放大回去的用时（0 = 不回去）')
    ]
  },
  {
    id: 'fx-eb3s11-number',
    name: '黑白显影·大数字（黑块从左切出来，数字一档档跳上去，落地反白一帧；旁边条形码）',
    category: 'eb3',
    durationFrames: 90,
    params: [
      T('value', '数字（可带前后缀：93% / 1.5万 / ¥299）', '93%'),
      T('from', '从几开始跳', '0'),
      T('label', '数字下面的说明', '的人都选错了'),
      T('kicker', '左上角小字（英文：SURVEY / DATA）', 'DATA'),
      POS(),
      MONO(true),
      GRAIN(),
      sec(R('rollSec', '跳数用时', 'anim', 0.3, 3, 0.01, 0.9)),
      IN(0.4),
      OUT(0.3)
    ]
  },
  {
    id: 'fx-eb3s11-list',
    name: '黑白显影·索引清单（像目录页一行行切出来，讲到的那行反白、扫描光划过，讲完的划掉）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      T('items', '每一条（| 分隔，2–5 条）', '看肤色|看场合|看质地'),
      T('times', '讲到第几条的秒数（逗号分隔，效果条里第几秒；空 = 平均分）', ''),
      T('title', '表头小字（英文：INDEX / CHECK）', 'INDEX'),
      POS(),
      IN(0.5),
      OUT(0.35)
    ]
  },
  {
    id: 'fx-eb3s11-compare',
    name: '黑白显影·黑白对比（两张黑白格子卡并排，中间 VS；讲到结论赢的那张显影成彩色 + WIN，输的压暗打黑杠）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      T('left', '左边标签', '哑光'),
      T('right', '右边标签', '水光'),
      Sel('win', '谁赢', 'look', 'right', [
        ['right', '右边'],
        ['left', '左边'],
        ['none', '不分输赢（两张一起显影）']
      ]),
      T('times', '讲到结论的秒数（效果条里第几秒；空 = 中间）', ''),
      I('img', '左边素材'),
      I('img2', '右边素材'),
      POS(),
      GRAIN(),
      LEVEL(),
      IN(0.7),
      OUT(0.4)
    ]
  },
  {
    id: 'fx-eb3s11-quote',
    name: '黑白显影·金句（画面压成黑白，几条黑色打码条一条条打出白字，方块光标）',
    category: 'eb3',
    durationFrames: 120,
    params: [
      T('text', '金句（| 分行，每行 ≤ 10 字）', '适合你的|才是最好的'),
      T('by', '署名 / 出处（空 = 不要）', ''),
      POS(),
      MONO(true),
      GRAIN(),
      R('cps', '每秒打几个字', 'anim', 4, 30, 1, 12),
      IN(0.3),
      OUT(0.35)
    ]
  },
  {
    id: 'fx-eb3s11-tag',
    name: '黑白显影·条码标签（叠加：脸旁边一张白底条码贴纸，两档滑进来、落地反白一帧）',
    category: 'eb3',
    durationFrames: 72,
    params: [
      T('text', '大字（2–8 个字）', '显白'),
      T('sub', '上面黑条里的小字（英文）', 'NEW IN'),
      T('code', '条码下面的编号（空 = 自动）', ''),
      Sel('side', '贴在哪边', 'transform', 'auto', [
        ['auto', '自动（脸旁边空的那边）'],
        ['left', '左边'],
        ['right', '右边']
      ]),
      R('size', '大小', 'transform', 0.6, 1.6, 0.01, 1),
      IN(0.35),
      OUT(0.25)
    ]
  },
  {
    id: 'fx-eb3s11-ticker',
    name: '黑白显影·跑马字带（叠加：一条黑底白字横带，英文大写短词滚过去）',
    category: 'eb3',
    durationFrames: 96,
    params: [
      T('text', '字（* 分隔几个短词）', 'NEW SEASON * LIPSTICK GUIDE * 2026'),
      Sel('pos', '放哪', 'transform', 'bottom', [
        ['top', '上方（标题栏下面）'],
        ['middle', '中间'],
        ['bottom', '下方（字幕上面）']
      ]),
      B('invert', '白底黑字', 'look', false),
      R('speed', '滚动速度', 'anim', 0.2, 3, 0.01, 1),
      R('tilt', '歪多少', 'transform', -8, 8, 0.5, 0, '°'),
      IN(0.3),
      OUT(0.25)
    ]
  },
  {
    id: 'fx-eb3s11-ending',
    name: '黑白显影·片尾（画面裂成 3×3，中间一格彩色的人，上面黑底大字，下面一排黑块按钮，第一个被点成「已关注」）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      T('title', '黑底大字（| 分行，最后一行最大）', 'SEE YOU|NEXT WEEK'),
      T('text', '中间格子下沿的一行字', '下期见'),
      T('cta', '按钮（| 分隔，第一个被点）', '关注|点赞|收藏'),
      T('done', '第一个点完变成', '已关注'),
      GRAIN(),
      LEVEL(),
      IN(0.9, '裂成格子的用时')
    ]
  }
]

export const EB3S11_IDS: ReadonlySet<string> = new Set(EB3S11_EFFECT_ASSETS.map((d) => d.id))
/**
 * 海报版式先画 0（它排好的整幅画面再被海报栏 1 装进窗口，标题栏 / 信息栏一直在）→ 片尾整层重画 1 →
 * 大数字 / 清单 / 对比 / 金句 5 → 标签 / 字带 6（叠在上面）
 */
export const EB3S11_ORDER: Readonly<Record<string, number>> = {
  'fx-eb3s11-layout': 0,
  'fx-eb3s11-ending': 1,
  'fx-eb3s11-number': 5,
  'fx-eb3s11-list': 5,
  'fx-eb3s11-compare': 5,
  'fx-eb3s11-quote': 5,
  'fx-eb3s11-tag': 6,
  'fx-eb3s11-ticker': 6
}

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }

// ── 共用 ──────────────────────────────────────────────────────────────

/** 两档定格（硬：先到一半停一档，再到底） */
const step2 = (k: number): number => (k <= 0 ? 0 : k < 0.5 ? 0.5 : 1)

function lifeOf(v: MotionValues, item: FxItem, inDef: number, outDef: number): { t: number; dur: number; k: number; kOut: number } {
  const t = timeOf(item)
  const dur = Math.max(0.2, item.duration ?? 4)
  const inSec = clamp(wnum(v, 'inSec', inDef), 0.05, 4)
  const outSec = clamp(wnum(v, 'outSec', outDef), 0, 3)
  return { t, dur, k: clamp01(t / inSec), kOut: outSec > 0.01 ? clamp01((dur - t) / outSec) : 1 }
}

/** 这一段整幅画面压成黑白（k 0..1；直接换掉画布内容） */
function monoAll(work: HTMLCanvasElement, ctx: Ctx, tools: Tools, k: number, grain: number, name: string): void {
  if (k <= 0.01) return
  const { W, H } = frameOf(work)
  const snap = tools.snapshot(name, work)
  if (!snap) return
  const M = mono(snap, W, H, k, grain, 0, name)
  if (!M) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  ctx.drawImage(M, 0, 0)
  ctx.restore()
}

/** 内容块放哪（auto = 胸前；横屏人旁边） */
function placeOf(pos: string, W: number, H: number, _S: number, face: Box, land: boolean, h: number): Box {
  const w = land ? W * 0.44 : W * 0.88
  if (pos === 'top') return { x: (W - w) / 2, y: H * (land ? 0.24 : 0.19), w, h }
  if (pos === 'middle') return { x: (W - w) / 2, y: H * 0.5 - h / 2, w, h }
  if (pos === 'bottom') return { x: (W - w) / 2, y: H * 0.76 - h, w, h }
  const z = zoneOf(W, H, face, land, 0.88)
  // 区放不下时从区的下沿往上长（宁可压一点下巴，不把字缩没）
  const y = h > z.h ? z.y + z.h - h : z.y
  return { x: z.x + (z.w - Math.min(z.w, w)) / 2, y: Math.max(H * 0.17, y), w: Math.min(z.w, w), h }
}

/** 条形码（按 seed 定死粗细） */
function barcode(ctx: Ctx, x: number, y: number, w: number, h: number, seed: number, color: string): void {
  ctx.fillStyle = color
  let cx = x
  let i = 0
  while (cx < x + w) {
    const bw = Math.max(1, w * (0.012 + hash(seed + i * 1.7) * 0.03))
    if (i % 2 === 0) ctx.fillRect(cx, y, Math.min(bw, x + w - cx), h)
    cx += bw
    i += 1
  }
}

/** 字号：放进 maxW 宽 */
function fitFont(ctx: Ctx, text: string, size: number, maxW: number, family = 'sans', weight = 900): number {
  setFont(ctx, size, { family, weight })
  const w = ctx.measureText(text).width
  return w > maxW ? (size * maxW) / w : size
}

function numParts(raw: string): { pre: string; num: number; dec: number; post: string } | null {
  const m = /^([^\d-]*)(-?\d+(?:\.\d+)?)(.*)$/.exec(raw.trim())
  if (!m) return null
  return { pre: m[1], num: parseFloat(m[2]), dec: (m[2].split('.')[1] ?? '').length, post: m[3] }
}

/** 鼠标箭头 */
function cursorAt(ctx: Ctx, x: number, y: number, s: number, press: number): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s * (1 - press * 0.15), s * (1 - press * 0.15))
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(0, 1)
  ctx.lineTo(0.27, 0.76)
  ctx.lineTo(0.45, 1.12)
  ctx.lineTo(0.6, 1.05)
  ctx.lineTo(0.42, 0.7)
  ctx.lineTo(0.75, 0.7)
  ctx.closePath()
  ctx.fillStyle = WHITE
  ctx.fill()
  ctx.lineWidth = 0.07
  ctx.strokeStyle = ink
  ctx.stroke()
  ctx.restore()
}

/** 一组黑白格子：除了 skip 那一格，每格是 M 的一种裁法；按顺序两档亮起，亮了之后隔一阵翻一格换裁法 */
function monoCells(ctx: Ctx, M: CanvasImageSource, W: number, H: number, cells: Box[], skip: number, k: number, t: number, seed: number): void {
  const order = cells.map((_, i) => ({ i, o: hash(i * 4.7 + seed) })).sort((a, b) => a.o - b.o)
  order.forEach(({ i }, rank) => {
    if (i === skip) return
    const kk = clamp01(k * order.length * 0.9 - rank * 0.75)
    if (kk <= 0) return
    const cell = cells[i]
    // 翻面：每格 1.8 秒一轮（错开），最后 0.24 秒横着翻过去换一种裁法
    const P = 1.8
    const ph = t + hash(i * 9.1 + seed) * P
    const round = Math.floor(ph / P)
    const f = clamp01((ph - round * P - (P - 0.24)) / 0.24)
    const useRound = f >= 0.5 ? round + 1 : round
    const squeeze = (kk < 0.5 ? 0.45 : 1) * Math.abs(Math.cos(f * Math.PI))
    drawCell(ctx, M, W, H, cell, true, i, seed + useRound * 13, squeeze)
  })
}

/** 黑底白字的一条（字号放进 w） */
function band(ctx: Ctx, text: string, x: number, y: number, w: number, h: number, kW: number, fg = WHITE, bg = ink, align: CanvasTextAlign = 'left'): void {
  if (kW <= 0) return
  ctx.fillStyle = bg
  ctx.fillRect(x, y, w * kW, h)
  if (!text) return
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w * kW, h)
  ctx.clip()
  const pad = h * 0.28
  const fs = fitFont(ctx, text, h * 0.62, w - pad * 2)
  setFont(ctx, fs, { family: 'sans', weight: 900 })
  ctx.fillStyle = fg
  ctx.textBaseline = 'middle'
  ctx.textAlign = align
  ctx.fillText(text, align === 'center' ? x + w / 2 : x + pad, y + h / 2 + fs * 0.04)
  ctx.restore()
}

// ── 海报版式 ──────────────────────────────────────────────────────────

type Plan = { main: LRect; cells: Box[]; mainCell: number; titleBox: Box | null; mat: Box | null; strip: Box[] }

function planOf(layout: string, win: Box, _W: number, H: number, S: number, land: boolean, hasTitle: boolean): Plan {
  const gap = S * 0.016
  const floor = Math.min(win.y + win.h, H * (land ? 0.8 : 0.8))
  const area: Box = { x: win.x, y: win.y, w: win.w, h: floor - win.y }
  const L = (b: Box): LRect => ({ ...b, r: 0, rot: 0 })
  if (layout === 'side') {
    const colW = area.w * (land ? 0.3 : 0.36)
    return { main: L({ x: area.x + colW + gap, y: area.y, w: area.w - colW - gap, h: area.h }), cells: [], mainCell: -1, titleBox: { x: area.x, y: area.y, w: colW, h: area.h }, mat: null, strip: [] }
  }
  if (layout === 'cinema') {
    const topH = area.h * (land ? 0.26 : 0.24)
    const mainH = area.h * (land ? 0.46 : 0.4)
    const main = { x: area.x, y: area.y + topH + gap, w: area.w, h: mainH }
    const sy = main.y + mainH + gap
    const strip = cellsOf({ x: area.x - gap, y: sy - gap, w: area.w + gap * 2, h: area.y + area.h - sy + gap }, 3, 1, gap)
    return { main: L(main), cells: [], mainCell: -1, titleBox: { x: area.x, y: area.y, w: area.w, h: topH }, mat: null, strip }
  }
  if (layout === 'duo') {
    const tH = hasTitle ? S * 0.09 : 0
    if (land) {
      const w = (area.w - gap) / 2
      return { main: L({ x: area.x, y: area.y + tH, w, h: area.h - tH }), cells: [], mainCell: -1, titleBox: hasTitle ? { x: area.x, y: area.y, w: area.w, h: tH - gap } : null, mat: { x: area.x + w + gap, y: area.y + tH, w, h: area.h - tH }, strip: [] }
    }
    const h = (area.h - tH - gap) / 2
    return { main: L({ x: area.x, y: area.y, w: area.w, h }), cells: [], mainCell: -1, titleBox: hasTitle ? { x: area.x, y: area.y + h + gap / 2, w: area.w, h: tH } : null, mat: { x: area.x, y: area.y + h + tH + gap, w: area.w, h }, strip: [] }
  }
  // grid：上面一条黑底大字（接着海报栏的标题栏），下面 3×3
  const tH = hasTitle ? S * 0.1 : 0
  const g: Box = { x: area.x - gap, y: area.y + tH - gap, w: area.w + gap * 2, h: area.h - tH + gap }
  const [cols, rows] = gridDims(3, land)
  const cells = cellsOf(g, cols, rows, gap)
  const mainCell = Math.floor(rows / 2) * cols + Math.floor(cols / 2)
  return { main: L(cells[mainCell]), cells, mainCell, titleBox: hasTitle ? { x: area.x, y: area.y, w: area.w, h: tH - gap } : null, mat: null, strip: [] }
}

const paintLayout: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const snap = tools.snapshot('eb3s11-layout', work)
  if (!snap) return
  const layout = wstr(v, 'layout', 'grid')
  const inSec = clamp(wnum(v, 'inSec', 0.7), 0, 3)
  const outSec = clamp(wnum(v, 'outSec', 0.6), 0, 2)
  const grain = clamp01(wnum(v, 'grain', 0.45))
  const level = clamp(wnum(v, 'level', 0), -1, 1)
  const e = morphOf(t, dur, inSec, outSec)
  const cK = contentOf(t, dur, inSec, outSec)
  const face = faceRect(item, box, null)
  const lines = pipes(wstr(v, 'title', ''))
  const sub = wstr(v, 'sub', '').trim()
  const labels = pipes(wstr(v, 'items', ''))
  const win = frameWindow(W, H, S, land, boolParam(v, 'head', true), boolParam(v, 'foot', true))
  const plan = planOf(layout, win, W, H, S, land, lines.length > 0)
  const full: LRect = { x: 0, y: 0, w: W, h: H, r: 0, rot: 0 }
  // 缩出去 / 放大回去是硬的：三档定格 + 一点缓动（不软绵绵地滑）
  const eh = e >= 1 ? 1 : Math.round(easeInOut(e) * 6) / 6
  const mainR = lerpL(full, plan.main, eh)
  const M = mono(snap, W, H, 1, grain, level, 's11lay')
  const line = Math.max(3, S * 0.008)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  // 底：白纸（窗口外面会被海报栏盖住，只有窗口里看得见）
  ctx.clearRect(0, 0, W, H)
  ctx.fillStyle = layout === 'grid' ? ink : WHITE
  ctx.fillRect(0, 0, W, H)
  const k0 = cK(0)
  if (layout === 'grid' && M) monoCells(ctx, M, W, H, plan.cells, plan.mainCell, k0, t, 29)
  if (layout === 'cinema' && M)
    plan.strip.forEach((cell, i) => {
      const kk = step2(clamp01(k0 * 1.6 - i * 0.25))
      if (kk > 0) drawCell(ctx, M, W, H, cell, true, i + 3, 41, kk < 1 ? 0.45 : 1)
    })
  if (layout === 'side' && plan.titleBox) {
    const tb = plan.titleBox
    const kk = step2(k0)
    ctx.fillStyle = ink
    ctx.fillRect(tb.x, tb.y, tb.w, tb.h * kk)
  }
  // 素材（duo）：黑白格子拼起来，讲到 times 那一刻扫描显影成彩色
  if (plan.mat) {
    const mb = plan.mat
    const p = pictOf(tools.image(wstr(v, 'img', '')) ?? null)
    const src = pictCanvas(p, mb, W, H, 's11lay-mat')
    const at = parseFloat(wstr(v, 'times', '')) || dur * 0.34
    const kIn = cK(1)
    const dev = clamp01((t - at) / 0.6)
    // 讲到之前停在黑白格子；讲到了扫描显影；结尾跟着收回黑白格子
    const q = dev > 0 && kIn >= 1 ? 0.67 + 0.33 * dev : Math.min(0.66, kIn * 0.66)
    if (src && kIn > 0) developIn(ctx, src, W, H, S, q, 'grid', mb, land ? 2 : 3, 2, false, grain, level, 's11lay-dev')
    if (kIn > 0.5) blackLabel(ctx, labels[1] ?? '', mb.x + S * 0.02, mb.y + S * 0.02, S, mb.w * 0.6)
  }
  // 主画面：按人脸取景铺进框，粗黑框
  ctx.save()
  ctx.beginPath()
  ctx.rect(mainR.x, mainR.y, mainR.w, mainR.h)
  ctx.clip()
  mainCover(ctx, snap, W, H, box, face, mainR, 0.42)
  ctx.restore()
  if (eh > 0.02) {
    ctx.strokeStyle = layout === 'grid' ? WHITE : ink
    ctx.lineWidth = line
    ctx.strokeRect(mainR.x + line / 2, mainR.y + line / 2, mainR.w - line, mainR.h - line)
    if (eh >= 1 && labels[0]) blackLabel(ctx, labels[0], mainR.x + S * 0.02, mainR.y + S * 0.02, S, mainR.w * 0.7)
  }
  // 大字
  const kT = cK(1)
  if (plan.titleBox && lines.length && kT > 0) {
    const tb = plan.titleBox
    if (layout === 'side') {
      // 竖排：每行一列，一个字一行，白字
      const cols = lines.length
      const colW = tb.w / cols
      lines.forEach((ln, li) => {
        const chars = Array.from(ln)
        const fs = Math.min(colW * 0.82, ((tb.h - S * 0.12) / Math.max(1, chars.length)) * 0.92, S * 0.16)
        setFont(ctx, fs, { family: 'sans', weight: 900 })
        ctx.fillStyle = WHITE
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        const show = Math.ceil(chars.length * clamp01(kT * 1.3 - li * 0.2))
        chars.slice(0, show).forEach((ch, ci) => ctx.fillText(ch, tb.x + colW * (li + 0.5), tb.y + S * 0.05 + fs * 1.0 * (ci + 0.5)))
      })
      if (sub && kT >= 1) {
        const fs = fitFont(ctx, sub, S * 0.026, tb.h * 0.5, 'sans', 700)
        ctx.save()
        ctx.translate(tb.x + tb.w - fs * 0.9, tb.y + tb.h - S * 0.03)
        ctx.rotate(-Math.PI / 2)
        setFont(ctx, fs, { family: 'sans', weight: 700 })
        ctx.fillStyle = WHITE
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(sub, 0, 0)
        ctx.restore()
        barcode(ctx, tb.x + tb.w * 0.12, tb.y + tb.h - S * 0.11, tb.w * 0.5, S * 0.06, 7, WHITE)
      }
    } else if (layout === 'cinema') {
      ctx.fillStyle = ink
      ctx.fillRect(tb.x, tb.y, tb.w * step2(kT), tb.h)
      if (kT >= 0.5) {
        const pad = S * 0.035
        const sizes = lines.map((ln, i) => fitFont(ctx, ln, (tb.h - pad * 2) / (lines.length + (sub ? 0.4 : 0)) * (i === lines.length - 1 ? 0.92 : 0.7), tb.w - pad * 2))
        let y = tb.y + pad
        lines.forEach((ln, i) => {
          setFont(ctx, sizes[i], { family: 'sans', weight: 900 })
          ctx.fillStyle = WHITE
          ctx.textAlign = 'left'
          ctx.textBaseline = 'top'
          ctx.fillText(ln, tb.x + pad, y)
          y += sizes[i] * 1.04
        })
        if (sub) {
          const fs = fitFont(ctx, sub, S * 0.028, tb.w * 0.6, 'sans', 400)
          setFont(ctx, fs, { family: 'sans', weight: 400 })
          ctx.textAlign = 'right'
          ctx.textBaseline = 'bottom'
          ctx.fillText(sub, tb.x + tb.w - pad, tb.y + tb.h - pad * 0.6)
        }
      }
    } else {
      // grid / duo：一条黑底白字（grid 在格子上面，duo 横在两格中间）
      const text = lines.join(' ')
      band(ctx, text, tb.x, tb.y, tb.w, tb.h, step2(kT), WHITE, ink, layout === 'duo' ? 'center' : 'left')
      if (sub && kT >= 1 && layout === 'grid') {
        const fs = Math.min(S * 0.022, tb.h * 0.22)
        setFont(ctx, fs, { family: 'sans', weight: 700 })
        ctx.fillStyle = WHITE
        ctx.textAlign = 'right'
        ctx.textBaseline = 'bottom'
        ctx.fillText(sub, tb.x + tb.w - tb.h * 0.28, tb.y + tb.h - fs * 0.5)
      }
    }
  }
  ctx.restore()
}

// ── 大数字 ────────────────────────────────────────────────────────────

const paintNumber: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const { t, k, kOut } = lifeOf(v, item, 0.4, 0.3)
  if (kOut <= 0.001) return
  const grain = clamp01(wnum(v, 'grain', 0.45))
  if (boolParam(v, 'mono', true)) monoAll(work, ctx, tools, Math.min(step2(k), kOut), grain, 'eb3s11-number')
  const face = faceRect(item, box, null)
  const raw = wstr(v, 'value', '93%')
  const p = numParts(raw)
  const roll = clamp(wnum(v, 'rollSec', 0.9), 0.2, 4)
  // 一档档跳（1/12 秒一档），不是平滑滚
  const tq = Math.floor(Math.max(0, t - 0.15) * 12) / 12
  const re = easeOut(tq / roll)
  const fromN = parseFloat(wstr(v, 'from', '0')) || 0
  const text = p ? `${p.pre}${(fromN + (p.num - fromN) * re).toFixed(p.dec)}${p.post}` : raw
  const final = p ? `${p.pre}${p.num.toFixed(p.dec)}${p.post}` : raw
  const label = wstr(v, 'label', '').trim()
  const kicker = wstr(v, 'kicker', '').trim()
  const bh = S * (label ? 0.36 : 0.28)
  const zone = placeOf(wstr(v, 'pos', 'auto'), W, H, S, face, land, bh)
  const pad = S * 0.035
  // 落地那一刻反白两帧
  const landT = t - 0.15 - roll
  const inv = landT >= 0 && landT < 2 / 12
  const fg = inv ? ink : WHITE
  const bg = inv ? WHITE : ink
  const kw = step2(k)
  const hK = kOut >= 1 ? 1 : step2(kOut)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const y0 = zone.y + bh * (1 - hK)
  ctx.fillStyle = bg
  ctx.fillRect(zone.x, y0, zone.w * kw, bh * hK)
  if (inv) {
    ctx.strokeStyle = ink
    ctx.lineWidth = Math.max(3, S * 0.008)
    ctx.strokeRect(zone.x, y0, zone.w, bh * hK)
  }
  ctx.beginPath()
  ctx.rect(zone.x, y0, zone.w * kw, bh * hK)
  ctx.clip()
  const codeW = zone.w * 0.2
  const numW = zone.w - pad * 3 - codeW
  const numH = label ? bh * 0.6 : bh * 0.78
  // 字号按最终的数字定（跳的时候不忽大忽小）
  const fs = fitFont(ctx, final, numH, numW)
  setFont(ctx, fs, { family: 'sans', weight: 900 })
  ctx.fillStyle = fg
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(text, zone.x + pad, zone.y + pad * 0.6 + numH * 0.92)
  if (kicker) {
    setFont(ctx, S * 0.02, { family: 'mono', weight: 700 })
    ctx.textBaseline = 'top'
    ctx.fillText(kicker.toUpperCase(), zone.x + zone.w - pad - codeW, zone.y + pad * 0.6)
  }
  barcode(ctx, zone.x + zone.w - pad - codeW, zone.y + pad * 0.6 + S * 0.035, codeW, numH * 0.62, raw.length * 3 + 11, fg)
  if (label && landT > -roll * 0.3) {
    const lk = clamp01((landT + roll * 0.3) / 0.3)
    const ls = fitFont(ctx, label, bh * 0.16, zone.w - pad * 2, 'sans', 800)
    setFont(ctx, ls, { family: 'sans', weight: 800 })
    ctx.fillStyle = fg
    ctx.textBaseline = 'middle'
    const chars = Array.from(label)
    ctx.fillText(chars.slice(0, Math.ceil(chars.length * lk)).join(''), zone.x + pad, zone.y + bh - pad * 0.4 - ls * 0.7)
    // 说明上面一条细白线
    ctx.fillRect(zone.x + pad, zone.y + bh - pad * 0.4 - ls * 1.55, (zone.w - pad * 2) * lk, Math.max(2, S * 0.003))
  }
  ctx.restore()
}

// ── 索引清单 ──────────────────────────────────────────────────────────

const paintList: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, H, S, land } = frameOf(work)
  const { t, dur, k, kOut } = lifeOf(v, item, 0.5, 0.35)
  if (kOut <= 0.001) return
  const items = pipes(wstr(v, 'items', '')).slice(0, 5)
  const n = items.length
  if (!n) return
  const title = wstr(v, 'title', '').trim()
  const face = faceRect(item, box, null)
  const cues = cuesOfTimes(wstr(v, 'times', ''), n, dur, 0.3)
  const cur = curAt(cues, t)
  const headH = title ? S * 0.064 : 0
  const z0 = zoneOf(W, H, face, land, 0.88)
  const rowH = clamp((z0.h - headH) / n, S * 0.105, S * 0.125)
  const total = headH + rowH * n
  const zone = placeOf(wstr(v, 'pos', 'auto'), W, H, S, face, land, total)
  const line = Math.max(2, S * 0.005)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  // 收走：整块一档档往上收
  const hK = kOut >= 1 ? 1 : step2(kOut)
  ctx.beginPath()
  ctx.rect(zone.x - line, zone.y, zone.w + line * 2, total * hK + line)
  ctx.clip()
  if (headH) {
    band(ctx, title.toUpperCase(), zone.x, zone.y, zone.w, headH, step2(k))
    if (k >= 1) {
      setFont(ctx, headH * 0.5, { family: 'mono', weight: 700 })
      ctx.fillStyle = WHITE
      ctx.textAlign = 'right'
      ctx.textBaseline = 'middle'
      ctx.fillText(`${String(Math.max(1, cur + 1)).padStart(2, '0')} / ${String(n).padStart(2, '0')}`, zone.x + zone.w - headH * 0.3, zone.y + headH / 2)
    }
  }
  items.forEach((text, i) => {
    // 讲到这一条才切出来（两档）
    const kw = step2(Math.min(k, clamp01((t - cues[i] + 0.1) / 0.2)))
    if (kw <= 0) return
    const y = zone.y + headH + rowH * i
    const hot = i === cur
    const done = i < cur
    const fg = hot ? WHITE : ink
    const bg = hot ? ink : WHITE
    ctx.fillStyle = bg
    ctx.fillRect(zone.x, y, zone.w * kw, rowH)
    ctx.fillStyle = ink
    ctx.fillRect(zone.x, y + rowH - line, zone.w * kw, line)
    ctx.fillRect(zone.x, y, line, rowH)
    ctx.fillRect(zone.x + zone.w * kw - line, y, line, rowH)
    if (kw < 1) return
    // 编号格
    const nw = rowH * 1.1
    ctx.fillStyle = hot ? WHITE : ink
    ctx.fillRect(zone.x + line * 2, y + line * 2, nw - line * 3, rowH - line * 4)
    setFont(ctx, rowH * 0.42, { family: 'mono', weight: 700 })
    ctx.fillStyle = hot ? ink : WHITE
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(i + 1).padStart(2, '0'), zone.x + line * 0.5 + nw / 2, y + rowH / 2)
    const fs = fitFont(ctx, text, rowH * 0.56, zone.w - nw - rowH * 0.6, 'sans', 900)
    setFont(ctx, fs, { family: 'sans', weight: 900 })
    ctx.fillStyle = fg
    ctx.globalAlpha = done ? 0.45 : 1
    ctx.textAlign = 'left'
    const tx = zone.x + nw + rowH * 0.3
    ctx.fillText(text, tx, y + rowH / 2 + fs * 0.04)
    if (done) {
      const sk = clamp01((t - cues[i + 1]) / 0.25)
      ctx.globalAlpha = 1
      ctx.fillStyle = ink
      ctx.fillRect(tx - fs * 0.1, y + rowH / 2 - line / 2, (ctx.measureText(text).width + fs * 0.2) * sk, line)
    }
    ctx.globalAlpha = 1
    // 讲到这一行：一道扫描光从左往右划过（0.35 秒）
    if (hot) {
      const u = clamp01((t - cues[i]) / 0.35)
      if (u > 0 && u < 1) {
        const x = zone.x + zone.w * u
        const g = ctx.createLinearGradient(x - S * 0.05, 0, x + S * 0.05, 0)
        g.addColorStop(0, 'rgba(255,255,255,0)')
        g.addColorStop(0.5, 'rgba(255,255,255,0.6)')
        g.addColorStop(1, 'rgba(255,255,255,0)')
        ctx.fillStyle = g
        ctx.fillRect(x - S * 0.05, y, S * 0.1, rowH)
        ctx.fillStyle = WHITE
        ctx.fillRect(x - 1, y, Math.max(2, S * 0.003), rowH)
      }
    }
  })
  ctx.restore()
}

// ── 黑白对比 ──────────────────────────────────────────────────────────

const paintCompare: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const { t, dur, k, kOut } = lifeOf(v, item, 0.7, 0.4)
  if (kOut <= 0.001) return
  const grain = clamp01(wnum(v, 'grain', 0.45))
  const level = clamp(wnum(v, 'level', 0), -1, 1)
  const face = faceRect(item, box, null)
  const win = wstr(v, 'win', 'right')
  const at = parseFloat(wstr(v, 'times', '')) || dur * 0.5
  const dev = clamp01((t - at) / 0.5)
  const z0 = zoneOf(W, H, face, land, 0.9)
  const cardH = clamp(z0.h - S * 0.07, S * 0.26, S * (land ? 0.5 : 0.42))
  const zone = placeOf(wstr(v, 'pos', 'auto'), W, H, S, face, land, cardH + S * 0.06)
  const gap = S * 0.05
  const cw = (zone.w - gap) / 2
  const sides = [
    { key: 'left', b: { x: zone.x, y: zone.y, w: cw, h: cardH }, img: 'img', lab: wstr(v, 'left', '') },
    { key: 'right', b: { x: zone.x + cw + gap, y: zone.y, w: cw, h: cardH }, img: 'img2', lab: wstr(v, 'right', '') }
  ]
  const line = Math.max(3, S * 0.008)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  sides.forEach((sd, i) => {
    const kin = clamp01(k * 1.3 - i * 0.3)
    if (kin <= 0) return
    const p = pictOf(tools.image(wstr(v, sd.img, '')) ?? null)
    const src = pictCanvas(p, sd.b, W, H, `s11cmp-${i}`)
    if (!src) return
    const winner = win === 'none' || win === sd.key
    // 进场：黑白格子拼起来（停在黑白）；结论：赢的扫描显影成彩色
    const qIn = Math.min(0.66, kin * 0.66)
    const q = winner && dev > 0 ? 0.67 + 0.33 * dev : qIn
    const qq = kOut < 1 ? Math.min(q, kOut * 0.66) : q
    ctx.fillStyle = ink
    ctx.fillRect(sd.b.x - line, sd.b.y - line, sd.b.w + line * 2, sd.b.h + line * 2)
    developIn(ctx, src, W, H, S, qq, 'grid', sd.b, 2, 3, false, grain, level, `s11cmp-dev${i}`)
    if (!winner && dev > 0) {
      // 输的：压暗 + 一道斜黑杠
      ctx.save()
      ctx.beginPath()
      ctx.rect(sd.b.x, sd.b.y, sd.b.w, sd.b.h)
      ctx.clip()
      ctx.fillStyle = `rgba(11,11,11,${0.45 * step2(dev)})`
      ctx.fillRect(sd.b.x, sd.b.y, sd.b.w, sd.b.h)
      if (dev >= 0.5) {
        ctx.translate(sd.b.x + sd.b.w / 2, sd.b.y + sd.b.h / 2)
        ctx.rotate(-0.5)
        ctx.fillStyle = ink
        ctx.fillRect(-sd.b.w, -S * 0.022, sd.b.w * 2, S * 0.044)
      }
      ctx.restore()
    }
    if (winner && win !== 'none' && dev >= 1) {
      ctx.strokeStyle = WHITE
      ctx.lineWidth = line
      ctx.strokeRect(sd.b.x + line / 2, sd.b.y + line / 2, sd.b.w - line, sd.b.h - line)
      // WIN：黑块，落下那一帧反白
      const inv = t - at - 0.5 < 2 / 12
      const fs = S * 0.042
      setFont(ctx, fs, { family: 'sans', weight: 900 })
      const ww = ctx.measureText('WIN').width + fs
      const wx = sd.b.x + sd.b.w - ww - line * 2
      const wy = sd.b.y + line * 2
      ctx.fillStyle = inv ? WHITE : ink
      ctx.fillRect(wx, wy, ww, fs * 1.5)
      ctx.fillStyle = inv ? ink : WHITE
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('WIN', wx + ww / 2, wy + fs * 0.78)
    }
    if (kin >= 1 && sd.lab) {
      const fs = fitFont(ctx, sd.lab, S * 0.036, cw * 0.9, 'sans', 900)
      const hot = winner && win !== 'none' && dev >= 1
      setFont(ctx, fs, { family: 'sans', weight: 900 })
      const lw = Math.min(cw, ctx.measureText(sd.lab).width + fs * 1.2)
      const ly = sd.b.y + sd.b.h + line * 2
      ctx.fillStyle = hot ? WHITE : ink
      ctx.fillRect(sd.b.x, ly, lw, fs * 1.55)
      if (hot) {
        ctx.strokeStyle = ink
        ctx.lineWidth = line * 0.7
        ctx.strokeRect(sd.b.x, ly, lw, fs * 1.55)
      }
      ctx.fillStyle = hot ? ink : WHITE
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(sd.lab, sd.b.x + fs * 0.6, ly + fs * 0.8)
    }
  })
  // 中间 VS 黑块
  const vk = step2(clamp01((k - 0.5) / 0.5))
  if (vk > 0) {
    const s = S * 0.085 * vk
    const cx = zone.x + zone.w / 2
    const cy = zone.y + cardH / 2
    ctx.fillStyle = ink
    ctx.fillRect(cx - s / 2, cy - s / 2, s, s)
    ctx.strokeStyle = WHITE
    ctx.lineWidth = Math.max(2, S * 0.004)
    ctx.strokeRect(cx - s / 2, cy - s / 2, s, s)
    setFont(ctx, s * 0.5, { family: 'sans', weight: 900 })
    ctx.fillStyle = WHITE
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('VS', cx, cy + s * 0.03)
  }
  ctx.restore()
}

// ── 金句 ──────────────────────────────────────────────────────────────

const paintQuote: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const { t, k, kOut } = lifeOf(v, item, 0.3, 0.35)
  if (kOut <= 0.001) return
  const grain = clamp01(wnum(v, 'grain', 0.45))
  if (boolParam(v, 'mono', true)) monoAll(work, ctx, tools, Math.min(step2(k), kOut), grain, 'eb3s11-quote')
  const lines = pipes(wstr(v, 'text', '')).slice(0, 4)
  if (!lines.length) return
  const by = wstr(v, 'by', '').trim()
  const face = faceRect(item, box, null)
  const cps = clamp(wnum(v, 'cps', 12), 2, 40)
  const maxW = (land ? W * 0.44 : W * 0.86) - S * 0.06
  let fs = S * (land ? 0.07 : 0.078)
  setFont(ctx, fs, { family: 'sans', weight: 900 })
  for (const l of lines) {
    const w = ctx.measureText(l).width
    if (w > maxW) fs = Math.min(fs, (fs * maxW) / w)
  }
  const barH = fs * 1.45
  const gap = fs * 0.22
  const qs = fs * 1.1
  const total = qs + (barH + gap) * lines.length + (by ? fs * 0.9 : 0)
  const zone = placeOf(wstr(v, 'pos', 'auto'), W, H, S, face, land, total)
  const hK = kOut >= 1 ? 1 : step2(kOut)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.beginPath()
  ctx.rect(0, zone.y, W, total * hK)
  ctx.clip()
  // 大引号：白方块里一个黑引号
  if (k > 0) {
    ctx.fillStyle = WHITE
    ctx.fillRect(zone.x, zone.y, qs, qs * step2(k))
    if (k >= 0.5) {
      setFont(ctx, qs * 1.3, { family: 'serif', weight: 900 })
      ctx.fillStyle = ink
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('“', zone.x + qs / 2, zone.y + qs * 0.62)
    }
  }
  // 每行一条黑色打码条，字一个个打出来（方块光标）
  let shown = Math.floor(Math.max(0, t - 0.2) * cps)
  lines.forEach((ln, i) => {
    const chars = Array.from(ln)
    const vis = clamp(shown, 0, chars.length)
    const started = shown > 0 || i === 0
    shown -= chars.length
    if (!started && vis <= 0) return
    setFont(ctx, fs, { family: 'sans', weight: 900 })
    const fullW = ctx.measureText(ln).width
    const part = chars.slice(0, vis).join('')
    const pw = ctx.measureText(part).width
    const x = zone.x + (i % 2 ? fs * 0.6 : 0)
    const y = zone.y + qs + gap + (barH + gap) * i
    const done = vis >= chars.length
    const bw = (done ? fullW : pw + fs * 0.7) + fs * 0.7
    ctx.fillStyle = ink
    ctx.fillRect(x, y, bw, barH)
    ctx.fillStyle = WHITE
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(part, x + fs * 0.35, y + barH / 2 + fs * 0.04)
    if (!done && Math.floor(t * 6) % 2 === 0) ctx.fillRect(x + fs * 0.4 + pw, y + barH * 0.18, fs * 0.5, barH * 0.64)
  })
  if (by && shown > 0) {
    const s2 = fs * 0.42
    setFont(ctx, s2, { family: 'sans', weight: 800 })
    const text = `— ${by}`
    const bw = ctx.measureText(text).width + s2 * 1.2
    const y = zone.y + qs + gap + (barH + gap) * lines.length
    ctx.fillStyle = WHITE
    ctx.fillRect(zone.x, y, bw, s2 * 1.7)
    ctx.fillStyle = ink
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, zone.x + s2 * 0.6, y + s2 * 0.88)
  }
  ctx.restore()
}

// ── 条码标签（叠加） ──────────────────────────────────────────────────

const paintTag: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, S } = frameOf(work)
  const { t, k, kOut } = lifeOf(v, item, 0.35, 0.25)
  if (kOut <= 0.001 || k <= 0) return
  const text = wstr(v, 'text', '').trim()
  if (!text) return
  const sub = wstr(v, 'sub', '').trim().toUpperCase()
  const code = wstr(v, 'code', '').trim() || String(Math.floor(hash(text.length * 2.9 + 3) * 9e8) + 1e8)
  const face = faceRect(item, box, null)
  const sideRaw = wstr(v, 'side', 'auto')
  const side = sideRaw === 'left' ? -1 : sideRaw === 'right' ? 1 : face.x + face.w / 2 < W / 2 ? 1 : -1
  const size = clamp(wnum(v, 'size', 1), 0.4, 2)
  const fs0 = S * 0.085 * size
  const fs = fitFont(ctx, text, fs0, S * 0.42 * size)
  setFont(ctx, fs, { family: 'sans', weight: 900 })
  const tw = Math.max(ctx.measureText(text).width + fs * 0.8, S * 0.2 * size)
  const subH = sub ? fs * 0.5 : 0
  const codeH = fs * 0.62
  const th = subH + fs * 1.3 + codeH + fs * 0.45
  const [ax, ay] = nearFace(face, W, side)
  const x0 = clamp(side > 0 ? ax : ax - tw, S * 0.03, W - tw - S * 0.03)
  const y0 = ay - th * 0.6
  // 两档滑进来（从外面一半处停一档），收走两档往外
  const kk = Math.min(step2(k), kOut >= 1 ? 1 : step2(kOut))
  const dx = (1 - kk) * side * S * 0.25
  const inv = k >= 1 && t - clamp(wnum(v, 'inSec', 0.35), 0.05, 4) < 2 / 12
  const fg = inv ? WHITE : ink
  const bg = inv ? ink : WHITE
  const line = Math.max(2, S * 0.005)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.translate(x0 + tw / 2 + dx, y0 + th / 2)
  ctx.rotate(-0.035 * side)
  ctx.translate(-tw / 2, -th / 2)
  ctx.fillStyle = 'rgba(0,0,0,0.25)'
  ctx.fillRect(line * 2, line * 2, tw, th)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, tw, th)
  ctx.strokeStyle = ink
  ctx.lineWidth = line
  ctx.strokeRect(line / 2, line / 2, tw - line, th - line)
  if (sub) {
    ctx.fillStyle = fg
    ctx.fillRect(0, 0, tw, subH)
    setFont(ctx, subH * 0.62, { family: 'mono', weight: 700 })
    ctx.fillStyle = bg
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(sub, fs * 0.3, subH / 2)
  }
  setFont(ctx, fs, { family: 'sans', weight: 900 })
  ctx.fillStyle = fg
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, fs * 0.4, subH + fs * 0.7)
  barcode(ctx, fs * 0.4, subH + fs * 1.3, tw - fs * 0.8, codeH * 0.62, code.length + 5, fg)
  setFont(ctx, codeH * 0.3, { family: 'mono', weight: 700 })
  ctx.textBaseline = 'top'
  ctx.fillText(code.split('').join(' '), fs * 0.4, subH + fs * 1.3 + codeH * 0.66)
  ctx.restore()
}

// ── 跑马字带（叠加） ──────────────────────────────────────────────────

const paintTicker: Eb3Painter = (work, ctx, _box, item, v) => {
  const { W, H, S, land } = frameOf(work)
  const { t, k, kOut } = lifeOf(v, item, 0.3, 0.25)
  if (kOut <= 0.001 || k <= 0) return
  const words = wstr(v, 'text', '').split('*').map((s) => s.trim()).filter(Boolean)
  if (!words.length) return
  const inv = boolParam(v, 'invert', false)
  const fg = inv ? ink : WHITE
  const bg = inv ? WHITE : ink
  const bh = S * 0.068
  const pos = wstr(v, 'pos', 'bottom')
  const y = pos === 'top' ? H * (land ? 0.22 : 0.17) : pos === 'middle' ? H * 0.5 - bh / 2 : H * 0.76 - bh
  const tilt = (clamp(wnum(v, 'tilt', 0), -15, 15) * Math.PI) / 180
  const speed = clamp(wnum(v, 'speed', 1), 0.05, 5)
  const kw = step2(k)
  const hK = kOut >= 1 ? 1 : step2(kOut)
  const line = Math.max(2, S * 0.004)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.translate(W / 2, y + bh / 2)
  ctx.rotate(tilt)
  const L = W * 1.3
  const h = bh * hK
  ctx.fillStyle = bg
  ctx.fillRect(-L / 2, -h / 2, L * kw, h)
  ctx.fillStyle = fg
  ctx.fillRect(-L / 2, -h / 2 + line, L * kw, line * 0.6)
  ctx.fillRect(-L / 2, h / 2 - line * 1.6, L * kw, line * 0.6)
  ctx.beginPath()
  ctx.rect(-L / 2, -h / 2, L * kw, h)
  ctx.clip()
  const fs = bh * 0.5
  setFont(ctx, fs, { family: 'sans', weight: 900 })
  const unit = words.map((w) => w.toUpperCase()).join('   ■   ') + '   ■   '
  const uw = Math.max(1, ctx.measureText(unit).width)
  const off = (t * speed * S * 0.18) % uw
  ctx.fillStyle = fg
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  for (let x = -L / 2 - off; x < L / 2; x += uw) ctx.fillText(unit, x, fs * 0.04)
  ctx.restore()
}

// ── 片尾 ──────────────────────────────────────────────────────────────

const paintEnding: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb3s11-ending', work)
  if (!snap) return
  const inSec = clamp(wnum(v, 'inSec', 0.9), 0.2, 3)
  const grain = clamp01(wnum(v, 'grain', 0.45))
  const level = clamp(wnum(v, 'level', 0), -1, 1)
  const face = faceRect(item, box, null)
  const title = pipes(wstr(v, 'title', 'SEE YOU|NEXT WEEK'))
  const text = wstr(v, 'text', '').trim()
  const cta = pipes(wstr(v, 'cta', '关注|点赞|收藏')).slice(0, 4)
  const doneText = wstr(v, 'done', '已关注').trim()
  const e = clamp01(t / inSec)
  const eh = e >= 1 ? 1 : Math.round(easeInOut(e) * 6) / 6
  const pad = S * 0.035
  const headH = H * (land ? 0.2 : 0.17)
  const gap = S * 0.016
  const btnH = cta.length ? S * 0.1 : 0
  const footY = H * (land ? 0.88 : 0.9)
  const gridB: Box = { x: gap, y: headH + gap, w: W - gap * 2, h: footY - headH - gap * 2 - (btnH ? btnH + gap * 4 : 0) }
  const [cols, rows] = gridDims(3, land)
  const cells = cellsOf(gridB, cols, rows, gap)
  const mid = Math.floor(rows / 2) * cols + Math.floor(cols / 2)
  const M = mono(snap, W, H, 1, grain, level, 's11end')
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  ctx.fillStyle = ink
  ctx.fillRect(0, 0, W, H)
  // 底下白纸（信息栏那一截）
  ctx.fillStyle = WHITE
  ctx.fillRect(0, gridB.y + gridB.h + gap, W, H - (gridB.y + gridB.h + gap))
  if (M) monoCells(ctx, M, W, H, cells, mid, clamp01((t - inSec * 0.5) / 0.6), t, 53)
  // 中间一格：彩色的人（整幅缩进来）
  const mr = lerpL({ x: 0, y: 0, w: W, h: H, r: 0, rot: 0 }, { ...cells[mid], r: 0, rot: 0 }, eh)
  ctx.save()
  ctx.beginPath()
  ctx.rect(mr.x, mr.y, mr.w, mr.h)
  ctx.clip()
  mainCover(ctx, snap, W, H, box, face, mr, 0.45)
  ctx.restore()
  const line = Math.max(3, S * 0.008)
  if (eh > 0.02) {
    ctx.strokeStyle = WHITE
    ctx.lineWidth = line
    ctx.strokeRect(mr.x + line / 2, mr.y + line / 2, mr.w - line, mr.h - line)
  }
  if (e >= 1 && text) {
    const c = cells[mid]
    const fs = fitFont(ctx, text, S * 0.036, c.w * 0.86, 'sans', 900)
    setFont(ctx, fs, { family: 'sans', weight: 900 })
    const tw = ctx.measureText(text).width + fs * 1.2
    ctx.fillStyle = ink
    ctx.fillRect(c.x + (c.w - tw) / 2, c.y + c.h - fs * 1.9, tw, fs * 1.55)
    ctx.fillStyle = WHITE
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, c.x + c.w / 2, c.y + c.h - fs * 1.12)
  }
  // 标题：黑底上白色粗体，一行行砸下来（两档）
  const tk = clamp01((t - inSec * 0.3) / 0.5)
  if (tk > 0 && title.length) {
    const sizes = title.map((l, i) => fitFont(ctx, l, (headH - pad * 1.5) / (title.length + 0.3) * (i === title.length - 1 ? 1.18 : 0.8), W - pad * 2))
    let y = (headH - sizes.reduce((a, s) => a + s * 1.05, 0)) / 2
    title.forEach((l, i) => {
      const kk = clamp01(tk * title.length - i)
      if (kk > 0) {
        const s = sizes[i] * (kk < 0.5 ? 1.15 : 1)
        setFont(ctx, s, { family: 'sans', weight: 900 })
        ctx.fillStyle = WHITE
        ctx.textAlign = 'center'
        ctx.textBaseline = 'top'
        ctx.fillText(l, W / 2, y)
      }
      y += sizes[i] * 1.05
    })
  }
  // 最下面一条：条形码 + 小字（像海报的票根）
  if (e >= 1) {
    ctx.fillStyle = ink
    ctx.fillRect(0, footY, W, Math.max(2, S * 0.004))
    barcode(ctx, pad, footY + S * 0.025, W * 0.3, H - footY - S * 0.05, 19, ink)
    setFont(ctx, S * 0.022, { family: 'mono', weight: 700 })
    ctx.fillStyle = ink
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.fillText('THANK YOU FOR WATCHING', W - pad, footY + (H - footY) * 0.38)
    ctx.fillText("I'M NOT A ROBOT ■", W - pad, footY + (H - footY) * 0.66)
  }
  // 按钮：黑块白字一排；鼠标点第一个，反白成「已关注」
  if (cta.length) {
    const bk = clamp01((t - inSec - 0.1) / 0.5)
    const by = gridB.y + gridB.h + gap * 3.5
    const bw = Math.min(S * 0.28, (W - pad * 2 - gap * 2 * (cta.length - 1)) / cta.length)
    const totalW = bw * cta.length + gap * 2 * (cta.length - 1)
    const bx0 = (W - totalW) / 2
    const clickAt = inSec + 1.4
    const pressed = t >= clickAt
    cta.forEach((c, i) => {
      const kk = step2(clamp01(bk * (cta.length + 1) - i))
      if (kk <= 0) return
      const x = bx0 + i * (bw + gap * 2)
      const on = i === 0 && pressed
      ctx.fillStyle = on ? WHITE : ink
      ctx.fillRect(x, by, bw * kk, btnH)
      ctx.strokeStyle = ink
      ctx.lineWidth = line
      ctx.strokeRect(x + line / 2, by + line / 2, bw * kk - line, btnH - line)
      if (kk < 1) return
      const label = on ? doneText || c : c
      const fs = fitFont(ctx, label, btnH * 0.46, bw * 0.84, 'sans', 900)
      setFont(ctx, fs, { family: 'sans', weight: 900 })
      ctx.fillStyle = on ? ink : WHITE
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(label, x + bw / 2, by + btnH / 2 + fs * 0.04)
    })
    // 鼠标从右下角走到第一个按钮，按下
    const mk = clamp01((t - (inSec + 0.5)) / 0.8)
    if (mk > 0 && t < clickAt + 0.9) {
      const tx = bx0 + bw * 0.6
      const ty = by + btnH * 0.6
      const sx = W * 0.82
      const sy = H * 0.93
      const ee = easeInOut(mk)
      const press = t >= clickAt && t < clickAt + 0.15 ? 1 : 0
      cursorAt(ctx, lerp(sx, tx, ee), lerp(sy, ty, ee), S * 0.05, press)
    }
  }
  ctx.restore()
}

// ── 注册 ──────────────────────────────────────────────────────────────

const withGrain =
  (paint: Eb3Painter): Eb3Painter =>
    (work, ctx, box, item, v, tools) => {
      setGrainTime(timeOf(item))
      paint(work, ctx, box, item, v, tools)
    }

export const EB3S11_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3s11-layout': withGrain(paintLayout),
  'fx-eb3s11-number': withGrain(paintNumber),
  'fx-eb3s11-list': withGrain(paintList),
  'fx-eb3s11-compare': withGrain(paintCompare),
  'fx-eb3s11-quote': withGrain(paintQuote),
  'fx-eb3s11-tag': withGrain(paintTag),
  'fx-eb3s11-ticker': withGrain(paintTicker),
  'fx-eb3s11-ending': withGrain(paintEnding)
}

const THUMB: Record<string, string> = {
  'fx-eb3s11-layout': 'GRID',
  'fx-eb3s11-number': '93%',
  'fx-eb3s11-list': 'INDEX',
  'fx-eb3s11-compare': 'VS',
  'fx-eb3s11-quote': '“ ”',
  'fx-eb3s11-tag': 'TAG',
  'fx-eb3s11-ticker': 'NEWS',
  'fx-eb3s11-ending': 'SEE YOU'
}

/** 效果面板缩略图：3×3 黑白格子 + 一条黑底白字 */
export function paintEb3s11Thumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3S11_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  ctx.fillStyle = WHITE
  ctx.fillRect(0, 0, W, H)
  const cells = cellsOf({ x: 0, y: H * 0.22, w: W, h: H * 0.78 }, 3, 3, S * 0.03)
  cells.forEach((c, i) => {
    ctx.fillStyle = i === 4 ? '#c9b9a8' : ink
    ctx.fillRect(c.x, c.y, c.w, c.h)
    if (i === 4) return
    ctx.fillStyle = WHITE
    for (let j = 0; j < 3; j += 1) ctx.fillRect(c.x + hash(i * 3 + j) * c.w * 0.6, c.y + hash(i * 5 + j) * c.h * 0.6, c.w * 0.3, c.h * 0.25)
  })
  ctx.fillStyle = ink
  ctx.fillRect(0, 0, W, H * 0.2)
  setFont(ctx, H * 0.1, { family: 'sans', weight: 900 })
  ctx.fillStyle = WHITE
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(THUMB[id] ?? 'MONO', W / 2, H * 0.1)
  ctx.restore()
  return true
}

