/**
 * 视频效果「多层版式」：第三十五种剪辑风格「甜品造型窗」（fx-eb3-sweetwin）。
 *
 * 沿用风格 33 参考图的**配色**（橙红底、米白、墨绿 + 朱红两色线稿）和**线稿小元素的画法**，但不做包装盒：
 * 内容直接嵌在一个个萌物 / 甜品造型的窗里，元素本身就是框。
 * - 底：橙红底上一层淡淡的小花 / 小星 / 圆点墙纸，慢慢斜着漂。
 * - 标题嵌在一块「猫耳朵牌子」里（米白胶囊 + 两只猫耳 + 两边胡须）。
 * - 主画面嵌在「兔子窗」里（圆角窗 + 两只长耳朵从窗顶伸出来 + 窗下沿两只小爪子），按脸取景，不抠像。
 * - 讲到素材：一块「蛋糕窗」从下往上弹出来（顶上一圈朱红奶油滴 + 樱桃），素材嵌在蛋糕里；
 *   兔子窗缩成右上角一枚带耳朵的小圆窗；素材讲完蛋糕窗缩回去，兔子窗变回大窗。
 * - 字幕嵌在「黄油饼干」里（花边饼干 + 中间米白糖霜牌 + 饼干边上的小孔），字一个一个弹出来，**重点** 字朱红；
 *   饼干上沿中间探头一只小兔、右上角坐一只小猫。
 * - 重点词嵌在一朵「大花」的花心里，转着弹出来，停 hold 秒缩走。
 * - 空当里散着小花、樱桃、马卡龙、蛋糕等线稿小元素（竖屏底下一排甜点架），只在空当里，不压脸不压字。
 *
 * 元素线稿、配色、文字排版工具借用 fxEb3Snackbox.ts（风格 33）导出的那一套，改那边时注意这边。
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { trySubFx } from './fxEb3Subs'
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, pictOf, sec, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'
import { DECOS, THEMES, balance, cjk, drawDeco, fitLine, wrap, type Deco, type Pal, type Theme } from './fxEb3Snackbox'

export const EB3SW_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-sweetwin',
    name: '甜品造型窗（整片：橙红底 + 小花墙纸，墨绿 + 朱红两色线稿；标题嵌在猫耳牌、主画面嵌在兔子窗、素材嵌在弹出来的蛋糕窗、字幕嵌在黄油饼干、重点词嵌在大花花心；空当里散着小花 / 小动物 / 甜点。加在口播片段上）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '猫耳牌上的标题', '今天也要甜甜的'),
      T('words', '重点词大花（「秒 文字」用 | 分隔，停 hold 秒；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      T('kinds', '空当里用哪些小元素（逗号分隔，空 = 全部）：flower sprig bunny cat cake macaron cherry star', ''),
      Sel('theme', '配色', 'look', 'tomato', [
        ['tomato', '橙红底 + 墨绿朱红（默认）'],
        ['peach', '蜜桃底 + 可可棕玫红'],
        ['matcha', '抹茶底 + 墨绿朱红'],
        ['berry', '莓果底 + 深紫玫红']
      ]),
      R('decor', '小元素多少', 'look', 0, 1.5, 0.01, 1),
      R('faceY', '兔子窗里脸的高度位置（× 窗高）', 'transform', 0.2, 0.6, 0.01, 0.4),
      B('paper', '底上的小花墙纸', 'look', true),
      B('subs', '收时间线上的字幕（嵌在饼干里）', 'look', true),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（嵌进蛋糕窗，按素材起点弹出来）`)),
      sec(R('hold', '一张素材 / 一个重点词最多停多久', 'anim', 0.8, 12, 0.01, 3)),
      sec(R('inSec', '开场用时', 'anim', 0.2, 2, 0.01, 0.8))
    ]
  }
]

export const EB3SW_IDS: ReadonlySet<string> = new Set(EB3SW_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }

// ── 小工具 ──────────────────────────────────────────────────────────

const lerp = (a: number, b: number, u: number): number => a + (b - a) * u
const lerpBox = (a: Box, b: Box, u: number): Box => ({ x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), w: lerp(a.w, b.w, u), h: lerp(a.h, b.h, u) })

/** 回弹出场 0 → 1（带一点过冲） */
function backOut(u: number): number {
  if (u <= 0) return 0
  if (u >= 1) return 1
  const c = 1.7
  return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2
}

function rr(ctx: Ctx | Path2D, x: number, y: number, w: number, h: number, r: number): void {
  const k = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.moveTo(x + k, y)
  ctx.arcTo(x + w, y, x + w, y + h, k)
  ctx.arcTo(x + w, y + h, x, y + h, k)
  ctx.arcTo(x, y + h, x, y, k)
  ctx.arcTo(x, y, x + w, y, k)
  ctx.closePath()
}

/** 花边饼干的外轮廓：四条边都是一串小半圆 */
function scallop(ctx: Ctx, b: Box, bump: number): void {
  const nx = Math.max(2, Math.round(b.w / (bump * 2)))
  const ny = Math.max(2, Math.round(b.h / (bump * 2)))
  const sx = b.w / nx
  const sy = b.h / ny
  ctx.moveTo(b.x, b.y)
  for (let i = 0; i < nx; i += 1) ctx.arc(b.x + sx * (i + 0.5), b.y, sx / 2, Math.PI, Math.PI * 2)
  for (let i = 0; i < ny; i += 1) ctx.arc(b.x + b.w, b.y + sy * (i + 0.5), sy / 2, Math.PI * 1.5, Math.PI * 2.5)
  for (let i = nx - 1; i >= 0; i -= 1) ctx.arc(b.x + sx * (i + 0.5), b.y + b.h, sx / 2, 0, Math.PI)
  for (let i = ny - 1; i >= 0; i -= 1) ctx.arc(b.x, b.y + sy * (i + 0.5), sy / 2, Math.PI * 0.5, Math.PI * 1.5)
  ctx.closePath()
}

/** 一只兔耳朵（底部藏在窗后面）：米白外耳 + 朱红内耳 */
function ear(ctx: Ctx, x: number, y: number, len: number, a: number, pal: Pal, lw: number): void {
  if (len < 3) return
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(a)
  ctx.beginPath()
  ctx.ellipse(0, -len * 0.5, len * 0.27, len * 0.62, 0, 0, Math.PI * 2)
  ctx.fillStyle = pal.sheet
  ctx.fill()
  ctx.lineWidth = lw
  ctx.strokeStyle = pal.ink
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(0, -len * 0.5, len * 0.11, len * 0.42, 0, 0, Math.PI * 2)
  ctx.fillStyle = pal.accent
  ctx.fill()
  ctx.restore()
}

/** 一只小爪子（压在窗下沿上）：米白半圆 + 两道指缝 */
function paw(ctx: Ctx, x: number, y: number, r: number, pal: Pal, lw: number): void {
  if (r < 2) return
  ctx.save()
  ctx.beginPath()
  ctx.ellipse(x, y, r, r * 0.75, 0, Math.PI, Math.PI * 2)
  ctx.closePath()
  ctx.fillStyle = pal.sheet
  ctx.fill()
  ctx.lineWidth = lw
  ctx.strokeStyle = pal.ink
  ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.beginPath()
  for (const d of [-0.33, 0.33]) {
    ctx.moveTo(x + r * d, y)
    ctx.lineTo(x + r * d, y - r * 0.38)
  }
  ctx.lineCap = 'round'
  ctx.lineWidth = lw * 0.8
  ctx.stroke()
  ctx.restore()
}

// ── 版面 ────────────────────────────────────────────────────────────

type Lay = {
  title: Box
  main: Box
  ear: number
  sub: Box
  key: { x: number; y: number; r: number }
  /** 空当里的小元素：种类、位置、大小（× ds）、是否上下晃 */
  spots: Array<[Deco, number, number, number]>
}

function layoutOf(W: number, H: number, S: number, land: boolean): Lay {
  if (!land) {
    const title: Box = { x: W * 0.14, y: H * 0.062, w: W * 0.72, h: H * 0.078 }
    const main: Box = { x: W * 0.09, y: H * 0.215, w: W * 0.82, h: H * 0.42 }
    const sub: Box = { x: W * 0.075, y: H * 0.722, w: W * 0.85, h: H * 0.145 }
    const r = S * 0.15
    return {
      title,
      main,
      ear: H * 0.06,
      sub,
      key: { x: main.x + r * 0.78, y: main.y + main.h - r * 0.5, r },
      spots: [
        // 底下一排甜点架
        ['cake', W * 0.16, H * 0.935, 1],
        ['macaron', W * 0.38, H * 0.93, 0.85],
        ['flower', W * 0.6, H * 0.935, 0.9],
        ['cherry', W * 0.83, H * 0.93, 0.95],
        // 顶上两角、标题两边、兔耳朵两边、左右边空当
        ['star', W * 0.06, H * 0.03, 0.42],
        ['flower', W * 0.94, H * 0.035, 0.5],
        ['sprig', W * 0.07, H * 0.1, 0.55],
        ['star', W * 0.94, H * 0.12, 0.4],
        ['flower', W * 0.13, H * 0.185, 0.42],
        ['macaron', W * 0.5, H * 0.185, 0.42],
        ['cherry', W * 0.88, H * 0.18, 0.45],
        ['star', W * 0.045, H * 0.4, 0.3],
        ['star', W * 0.955, H * 0.5, 0.3],
        ['flower', W * 0.95, H * 0.68, 0.32]
      ]
    }
  }
  const main: Box = { x: W * 0.05, y: H * 0.17, w: W * 0.5, h: H * 0.75 }
  const title: Box = { x: W * 0.6, y: H * 0.1, w: W * 0.35, h: H * 0.13 }
  const sub: Box = { x: W * 0.6, y: H * 0.625, w: W * 0.35, h: H * 0.275 }
  const r = S * 0.14
  return {
    title,
    main,
    ear: H * 0.085,
    sub,
    key: { x: W * 0.775, y: H * 0.42, r },
    spots: [
      ['flower', W * 0.025, H * 0.06, 0.5],
      ['star', W * 0.17, H * 0.05, 0.35],
      ['cherry', W * 0.3, H * 0.07, 0.5],
      ['star', W * 0.44, H * 0.05, 0.35],
      ['macaron', W * 0.575, H * 0.5, 0.42],
      ['sprig', W * 0.575, H * 0.3, 0.45],
      ['star', W * 0.975, H * 0.42, 0.32],
      ['flower', W * 0.975, H * 0.06, 0.45],
      ['cake', W * 0.975, H * 0.95, 0.4],
      ['star', W * 0.025, H * 0.95, 0.35]
    ]
  }
}

const subMemo = new Map<string, { text: string; at: number }>()

// ── fx-eb3-sweetwin ─────────────────────────────────────────────────

function paintSweet(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb3-sweetwin', work)
  if (!snap || typeof document === 'undefined') return
  const th: Theme = THEMES[wstr(v, 'theme', 'tomato')] ?? THEMES.tomato
  const pal: Pal = { ink: th.ink, accent: th.accent, sheet: th.sheet }
  const hold = clamp(wnum(v, 'hold', 3), 0.5, 30)
  const inSec = clamp(wnum(v, 'inSec', 0.8), 0.1, 4)
  const decorK = clamp(wnum(v, 'decor', 1), 0, 3)
  const kindsP = wstr(v, 'kinds', '')
    .split(/[,，\s]+/)
    .map((s) => s.trim())
    .filter((s): s is Deco => (DECOS as string[]).includes(s))
  const kinds = kindsP.length ? kindsP : DECOS
  const pick = (want: Deco, i: number): Deco => (kinds.includes(want) ? want : kinds[i % kinds.length])
  const lay = layoutOf(W, H, S, land)
  const lw = Math.max(1.4, S * 0.0038)
  /** 第 d 秒开始、用 len 秒回弹出来 */
  const pop = (d: number, len = 0.45): number => backOut(clamp01((t - d) / len))
  const stagger = inSec / 0.8

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = th.bg
  ctx.fillRect(0, 0, W, H)

  // ── 底：小花 / 小星 / 圆点墙纸，斜着慢慢漂 ──
  if (boolParam(v, 'paper', true)) {
    const step = S * 0.1
    const off = (t * S * 0.012) % step
    ctx.save()
    ctx.globalAlpha = 0.45 * clamp01(t / (inSec * 0.6) + 0.2)
    ctx.fillStyle = th.cut
    for (let row = -1; row * step < H + step; row += 1) {
      for (let col = -1; col * step < W + step; col += 1) {
        const x = col * step + (row % 2 ? step / 2 : 0) + off
        const y = row * step + off * 0.6
        const m = (((row * 7 + col * 3) % 3) + 3) % 3
        const s = S * 0.009
        ctx.beginPath()
        if (m === 0) ctx.arc(x, y, s * 0.7, 0, Math.PI * 2)
        else if (m === 1) {
          for (let i = 0; i < 5; i += 1) {
            const a = (i / 5) * Math.PI * 2 + t * 0.3
            ctx.moveTo(x + Math.cos(a) * s * 1.1 + s * 0.6, y + Math.sin(a) * s * 1.1)
            ctx.arc(x + Math.cos(a) * s * 1.1, y + Math.sin(a) * s * 1.1, s * 0.6, 0, Math.PI * 2)
          }
        } else {
          const r = s * 1.6
          ctx.moveTo(x, y - r)
          ctx.quadraticCurveTo(x, y, x + r, y)
          ctx.quadraticCurveTo(x, y, x, y + r)
          ctx.quadraticCurveTo(x, y, x - r, y)
          ctx.quadraticCurveTo(x, y, x, y - r)
        }
        ctx.fill()
      }
    }
    ctx.restore()
  }

  // ── 素材时间段：每张素材停到 hold 秒或下一张开始；首尾相接的连成一段 ──
  const matAt = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const pictAt = (k: number): Pict | null => (k < 0 ? null : pictOf(tools.image(wstr(v, k ? `img${k + 1}` : 'img', '')) ?? null))
  const mats = matAt.map((at, k) => ({ at, k })).filter((m) => Number.isFinite(m.at)).sort((a, b) => a.at - b.at)
  const spans = mats.map((m, i) => ({ a: m.at, b: Math.min(m.at + hold, mats[i + 1]?.at ?? Infinity), k: m.k }))
  const runs: Array<{ a: number; b: number }> = []
  for (const s of spans) {
    const last = runs[runs.length - 1]
    if (last && s.a - last.b < 0.05) last.b = Math.max(last.b, s.b)
    else runs.push({ a: s.a, b: s.b })
  }
  const run = runs.find((r) => t >= r.a - 1e-6 && t < r.b + 0.45)
  const span = spans.filter((s) => s.a <= t + 1e-6).pop()
  const pict = run && span ? pictAt(span.k) : null
  /** 兔子窗缩成小圆窗的进度 */
  const shrinkM = run && pict ? Math.min(easeInOut(clamp01((t - run.a) / 0.45)), easeInOut(clamp01((run.b - t) / 0.4))) : 0
  /** 蛋糕窗的大小：进来回弹，出去缩到零 */
  const cakeM = run && pict ? Math.min(backOut(clamp01((t - run.a - 0.08) / 0.5)), easeInOut(clamp01((run.b - t) / 0.35))) : 0
  // 弹信息卡时和出素材一样：兔子窗缩成右上角小圆窗，蛋糕窗弹出来（没素材就是空的米白蛋糕），卡片放进蛋糕窗下半块
  const cardK = clamp01(wnum(v, '__cardK', 0))
  const shrink = Math.max(shrinkM, easeInOut(cardK))
  const cakeK = Math.max(cakeM, cardK > 0 ? backOut(cardK) : 0)

  // ── 蛋糕窗（素材） ──
  const M0 = lay.main
  const faceY = clamp(wnum(v, 'faceY', 0.4), 0.1, 0.8)
  const face = faceRect(item, box, null)
  const drawMain = (g: Ctx, r: Box): void => {
    const s = Math.max(r.w / box.w, r.h / box.h, (r.h * 0.3) / Math.max(1, face.h))
    let dx = r.x + r.w / 2 - (face.x + face.w / 2) * s
    let dy = r.y + r.h * faceY - (face.y + face.h / 2) * s
    dx = clamp(dx, r.x + r.w - (box.x + box.w) * s, r.x - box.x * s)
    dy = clamp(dy, r.y + r.h - (box.y + box.h) * s, r.y - box.y * s)
    g.save()
    g.transform(s, 0, 0, s, dx, dy)
    g.drawImage(snap, 0, 0)
    g.restore()
  }
  const rim = S * 0.016
  const rad = S * 0.06
  if ((pict || cardK > 0) && cakeK > 0.01) {
    ctx.save()
    // 换下一张素材时果冻似的晃一下
    const j = span ? clamp01((t - span.a) / 0.4) : 1
    const jig = span && span.a > (run?.a ?? 0) + 0.01 ? Math.sin(j * Math.PI * 2) * (1 - j) * 0.06 : 0
    const ax = M0.x + M0.w / 2
    const ay = M0.y + M0.h
    ctx.translate(ax, ay)
    ctx.scale(cakeK * (1 + jig), cakeK * (1 - jig))
    ctx.translate(-ax, -ay)
    // 米白蛋糕胚边
    ctx.beginPath()
    rr(ctx, M0.x - rim, M0.y - rim, M0.w + rim * 2, M0.h + rim * 2, rad + rim)
    ctx.fillStyle = th.sheet
    ctx.fill()
    ctx.lineWidth = lw * 1.3
    ctx.strokeStyle = th.ink
    ctx.stroke()
    ctx.save()
    ctx.beginPath()
    rr(ctx, M0.x, M0.y, M0.w, M0.h, rad)
    ctx.clip()
    if (pict) {
      const s = Math.max(M0.w / pict.iw, M0.h / pict.ih)
      ctx.drawImage(pict.img, M0.x + (M0.w - pict.iw * s) / 2, M0.y + (M0.h - pict.ih * s) / 2, pict.iw * s, pict.ih * s)
    } else {
      // 只弹卡片没有素材：蛋糕里是一层浅一点的奶油底
      ctx.fillStyle = th.sheet
      ctx.fillRect(M0.x, M0.y, M0.w, M0.h)
      ctx.globalAlpha = 0.18
      ctx.fillStyle = th.cut
      ctx.fillRect(M0.x, M0.y, M0.w, M0.h)
      ctx.globalAlpha = 1
    }
    ctx.restore()
    ctx.beginPath()
    rr(ctx, M0.x, M0.y, M0.w, M0.h, rad)
    ctx.lineWidth = lw * 0.6
    ctx.stroke()
    // 顶上一圈朱红奶油：沿上沿往下滴，长短不一，轻轻起伏
    const fh = S * 0.03
    const n = land ? 9 : 7
    const dw = (M0.w + rim * 2) / n
    const x0 = M0.x - rim
    const y0 = M0.y - rim
    ctx.save()
    ctx.beginPath()
    rr(ctx, M0.x - rim, M0.y - rim, M0.w + rim * 2, M0.h + rim * 2, rad + rim)
    ctx.clip()
    ctx.beginPath()
    ctx.moveTo(x0, y0 - fh)
    ctx.lineTo(x0 + n * dw, y0 - fh)
    for (let i = n - 1; i >= 0; i -= 1) {
      const L = fh * (0.9 + 0.9 * Math.abs(Math.sin(i * 2.3 + 1))) + Math.sin(t * 2 + i) * fh * 0.08
      const xa = x0 + (i + 1) * dw
      const xm = x0 + (i + 0.5) * dw
      ctx.lineTo(xa, y0 + fh * 0.7)
      ctx.bezierCurveTo(xa, y0 + fh * 0.7 + L, xm + dw * 0.42, y0 + fh * 0.7 + L * 1.25, xm, y0 + fh * 0.7 + L * 1.2)
      ctx.bezierCurveTo(xm - dw * 0.42, y0 + fh * 0.7 + L * 1.25, x0 + i * dw, y0 + fh * 0.7 + L, x0 + i * dw, y0 + fh * 0.7)
    }
    ctx.closePath()
    ctx.fillStyle = th.accent
    ctx.fill()
    ctx.lineWidth = lw
    ctx.strokeStyle = th.ink
    ctx.stroke()
    // 奶油上的米白糖粒
    ctx.strokeStyle = th.sheet
    ctx.lineWidth = Math.max(1.2, S * 0.004)
    ctx.lineCap = 'round'
    ctx.beginPath()
    for (let i = 0; i < n * 2; i += 1) {
      const x = x0 + dw * (i * 0.5 + 0.25)
      const y = y0 + fh * (0.15 + 0.35 * ((i * 37) % 5) / 5)
      const a = i * 1.7
      ctx.moveTo(x - Math.cos(a) * S * 0.006, y - Math.sin(a) * S * 0.006)
      ctx.lineTo(x + Math.cos(a) * S * 0.006, y + Math.sin(a) * S * 0.006)
    }
    ctx.stroke()
    ctx.restore()
    // 顶上中间一颗樱桃
    drawDeco(ctx, 'cherry', ax - S * 0.02, y0 - S * 0.03, S * 0.055, t, 0.5, pal, lw)
    ctx.restore()
  }

  // 卡片放进蛋糕窗里避开右上角小圆窗的那块：圆窗下面一条 / 圆窗左边一条，按卡片比例挑放得更大的
  if (cardK > 0) {
    const sr = Math.min(M0.w, M0.h) * 0.2
    const gap = S * 0.03
    const pad = S * 0.012
    const below: Box = { x: M0.x + pad, y: M0.y + gap + sr * 2 + gap, w: M0.w - pad * 2, h: M0.h - gap * 2 - sr * 2 - pad }
    const left: Box = { x: M0.x + pad, y: M0.y + pad, w: M0.w - sr * 2 - gap * 2 - pad, h: M0.h - pad * 2 }
    const cb = wstr(v, '__cardBox', '').split(',').map(Number)
    const asp = cb.length === 4 && cb[2] > 0 && cb[3] > 0 ? cb[3] / cb[2] : 0.6
    const fit = (b: Box): number => {
      const w = Math.min(b.w, b.h / asp)
      return w * w * asp
    }
    const sl = fit(below) >= fit(left) ? below : left
    v.__cardSlot = `${sl.x},${sl.y},${sl.w},${sl.h}`
  }

  // ── 兔子窗（主画面）：平时是大窗，讲到素材 / 弹信息卡时缩成右上角带耳朵的小圆窗 ──
  {
    const k = pop(0.1 * stagger, inSec * 0.6)
    if (k > 0.01) {
      const sr = Math.min(M0.w, M0.h) * 0.2
      const small: Box = { x: M0.x + M0.w - sr * 2 - S * 0.03, y: M0.y + S * 0.03, w: sr * 2, h: sr * 2 }
      const b = lerpBox(M0, small, shrink)
      const r = lerp(rad, sr, shrink)
      const el = lerp(lay.ear, sr * 0.85, shrink)
      ctx.save()
      const ax = b.x + b.w / 2
      const ay = b.y + b.h
      ctx.translate(ax, ay)
      ctx.scale(k, k)
      ctx.translate(-ax, -ay)
      // 两只长耳朵，右边那只时不时抖一下
      const wig = Math.max(0, Math.sin(t * 2.4)) ** 6 * 0.25
      const ex = lerp(0.27, 0.22, shrink)
      ear(ctx, b.x + b.w * ex, b.y + rim * 0.5, el + rim, -0.16, pal, lw)
      ear(ctx, b.x + b.w * (1 - ex), b.y + rim * 0.5, el + rim, 0.16 + wig, pal, lw)
      ctx.beginPath()
      rr(ctx, b.x - rim, b.y - rim, b.w + rim * 2, b.h + rim * 2, r + rim)
      ctx.fillStyle = th.sheet
      ctx.fill()
      ctx.lineWidth = lw * 1.3
      ctx.strokeStyle = th.ink
      ctx.stroke()
      ctx.save()
      ctx.beginPath()
      rr(ctx, b.x, b.y, b.w, b.h, r)
      ctx.clip()
      drawMain(ctx, b)
      ctx.restore()
      ctx.beginPath()
      rr(ctx, b.x, b.y, b.w, b.h, r)
      ctx.lineWidth = lw * 0.6
      ctx.strokeStyle = th.ink
      ctx.stroke()
      // 腮红（只在小圆窗时）+ 下沿两只小爪子
      if (shrink > 0.5) {
        ctx.fillStyle = th.accent
        for (const d of [-1, 1]) {
          ctx.beginPath()
          ctx.ellipse(ax + d * b.w * 0.5, b.y + b.h * 0.62, rim * 0.9, rim * 0.55, 0, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      const pr = lerp(S * 0.032, sr * 0.2, shrink)
      paw(ctx, b.x + b.w * 0.38, b.y + b.h + rim * 0.6, pr, pal, lw)
      paw(ctx, b.x + b.w * 0.62, b.y + b.h + rim * 0.6, pr, pal, lw)
      ctx.restore()
    }
  }

  // ── 猫耳牌（标题） ──
  const T0 = lay.title
  {
    const k = pop(0.2 * stagger)
    if (k > 0.01) {
      ctx.save()
      const ax = T0.x + T0.w / 2
      const ay = T0.y + T0.h / 2
      ctx.translate(ax, ay)
      ctx.rotate((1 - k) * -0.12)
      ctx.scale(k, k)
      ctx.translate(-ax, -ay)
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      const eh = T0.h * 0.6
      for (const d of [-1, 1]) {
        const ex = ax + d * T0.w * 0.36
        const tilt = d * (0.08 + Math.sin(t * 1.7 + d) * 0.03)
        ctx.save()
        ctx.translate(ex, T0.y + T0.h * 0.25)
        ctx.rotate(tilt)
        ctx.beginPath()
        ctx.moveTo(-eh * 0.55, 0)
        ctx.lineTo(d * eh * 0.1, -eh)
        ctx.lineTo(eh * 0.55, 0)
        ctx.closePath()
        ctx.fillStyle = th.sheet
        ctx.fill()
        ctx.lineWidth = lw
        ctx.strokeStyle = th.ink
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(-eh * 0.25, -eh * 0.12)
        ctx.lineTo(d * eh * 0.06, -eh * 0.66)
        ctx.lineTo(eh * 0.25, -eh * 0.12)
        ctx.closePath()
        ctx.fillStyle = th.accent
        ctx.fill()
        ctx.restore()
      }
      // 两边胡须
      ctx.beginPath()
      for (const d of [-1, 1]) {
        const x = d < 0 ? T0.x - S * 0.008 : T0.x + T0.w + S * 0.008
        for (const dy of [-0.18, 0.05, 0.28]) {
          ctx.moveTo(x, ay + T0.h * dy * 0.6)
          ctx.lineTo(x + d * S * 0.045, ay + T0.h * dy)
        }
      }
      ctx.lineWidth = lw * 0.9
      ctx.strokeStyle = th.ink
      ctx.stroke()
      ctx.beginPath()
      rr(ctx, T0.x, T0.y, T0.w, T0.h, T0.h / 2)
      ctx.fillStyle = th.sheet
      ctx.fill()
      ctx.lineWidth = lw * 1.3
      ctx.stroke()
      ctx.beginPath()
      rr(ctx, T0.x + rim * 0.6, T0.y + rim * 0.6, T0.w - rim * 1.2, T0.h - rim * 1.2, T0.h / 2 - rim * 0.6)
      ctx.setLineDash([S * 0.01, S * 0.008])
      ctx.lineWidth = lw * 0.6
      ctx.strokeStyle = th.accent
      ctx.stroke()
      ctx.setLineDash([])
      const title = wstr(v, 'title', '今天也要甜甜的').trim()
      fitLine(ctx, title, { x: T0.x + T0.h * 0.55, y: T0.y + T0.h * 0.2, w: T0.w - T0.h * 1.1, h: T0.h * 0.6 }, 'heavy', th.ink, 0.04)
      ctx.restore()
    }
  }

  // ── 黄油饼干（字幕） ──
  const U0 = lay.sub
  let sub = boolParam(v, 'subs', true) ? wstr(v, '__sub', '').trim() : ''
  let subT = Math.max(0, wnum(v, '__subT', 0))
  const mk = `${item.clipId ?? '?'}|${item.id}`
  const memo = subMemo.get(mk)
  if (sub) {
    if (subMemo.size > 32) subMemo.clear()
    subMemo.set(mk, { text: sub, at: t })
  } else if (memo && t >= memo.at && t - memo.at < 3) {
    sub = memo.text
    subT = 10
  }
  const ds = S * 0.085 * Math.sqrt(decorK)
  const subK = pop(0.3 * stagger)
  if (subK > 0.01) {
    ctx.save()
    const ax = U0.x + U0.w / 2
    const ay = U0.y + U0.h / 2
    ctx.translate(ax, ay)
    ctx.scale(subK, subK)
    ctx.translate(-ax, -ay)
    // 上沿中间探头的小兔（画在饼干后面，只露出上半身）
    if (decorK > 0) drawDeco(ctx, pick('bunny', 1), U0.x + U0.w * 0.45, U0.y - ds * 0.5, ds * 0.8, t, 0.2, pal, lw)
    const bump = S * 0.022
    ctx.beginPath()
    scallop(ctx, U0, bump)
    ctx.fillStyle = th.cut
    ctx.fill()
    ctx.lineWidth = lw * 1.2
    ctx.strokeStyle = th.ink
    ctx.lineJoin = 'round'
    ctx.stroke()
    const ib: Box = { x: U0.x + bump * 1.6, y: U0.y + bump * 1.6, w: U0.w - bump * 3.2, h: U0.h - bump * 3.2 }
    // 饼干边上的小孔
    ctx.fillStyle = th.ink
    const holes = land ? 5 : 7
    for (let i = 0; i < holes; i += 1) {
      const x = ib.x + (ib.w * (i + 0.5)) / holes
      for (const y of [U0.y + bump * 0.55, U0.y + U0.h - bump * 0.55]) {
        ctx.beginPath()
        ctx.arc(x, y, S * 0.0035, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    // 中间米白糖霜牌
    ctx.beginPath()
    rr(ctx, ib.x, ib.y, ib.w, ib.h, S * 0.03)
    ctx.fillStyle = th.sheet
    ctx.fill()
    ctx.lineWidth = lw * 0.8
    ctx.stroke()
    // 选了别的字幕动画就照它画在糖霜牌里（饼干和装饰照常画）
    const subTb: Box = { x: ib.x + S * 0.025, y: ib.y + S * 0.012, w: ib.w - S * 0.05, h: ib.h - S * 0.024 }
    const fxDone = trySubFx(ctx, v, subTb, { fg: th.ink, hl: th.accent, family: 'sans', weight: 900, size: Math.min(S * 0.066, subTb.h * 0.5) })
    // 字：一个字一个字弹出来，**重点** 字朱红
    if (sub && !fxDone) {
      const src: Array<{ c: string; hi: boolean }> = []
      let hi = false
      for (const part of sub.split('**')) {
        for (const c of Array.from(part)) src.push({ c, hi })
        hi = !hi
      }
      const plain = src.map((s) => s.c).join('')
      const tb: Box = { x: ib.x + S * 0.025, y: ib.y + S * 0.012, w: ib.w - S * 0.05, h: ib.h - S * 0.024 }
      let fs = Math.min(S * 0.066, tb.h * 0.5)
      let lines: string[] = []
      for (let i = 0; i < 10; i += 1) {
        ctx.font = effectFont('heavy', fs)
        lines = balance(ctx, plain, wrap(ctx, plain, tb.w))
        const wide = lines.some((ln) => ctx.measureText(ln).width > tb.w)
        if (!wide && lines.length <= 3 && lines.length * fs * 1.22 <= tb.h) break
        fs *= 0.9
      }
      ctx.font = effectFont('heavy', fs)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      const total = Math.max(1, lines.reduce((a, ln) => a + Array.from(ln).length, 0))
      const dur = Math.max(0.25, Math.min(0.9, total * 0.05))
      const y0 = tb.y + tb.h / 2 - ((lines.length - 1) * fs * 1.22) / 2
      let p = 0
      let idx = 0
      lines.forEach((ln, li) => {
        const cs = Array.from(ln)
        let x = tb.x + (tb.w - ctx.measureText(ln).width) / 2
        const y = y0 + li * fs * 1.22
        for (const c of cs) {
          while (p < src.length && src[p].c !== c) p += 1
          const isHi = src[p]?.hi ?? false
          p += 1
          const cw = ctx.measureText(c).width
          const at = (idx / total) * dur
          const k2 = backOut(clamp01((subT + 0.12 - at) / 0.2))
          idx += 1
          if (k2 > 0.01) {
            ctx.save()
            ctx.translate(x + cw / 2, y)
            ctx.scale(k2, k2)
            ctx.fillStyle = isHi ? th.accent : th.ink
            ctx.fillText(c, -cw / 2, 0)
            ctx.restore()
          }
          x += cw
        }
      })
    }
    // 右上角坐着的小猫（坐在饼干上沿）
    if (decorK > 0) drawDeco(ctx, pick('cat', 4), U0.x + U0.w * 0.88, U0.y - ds * 0.8, ds * 0.85, t, 0.7, pal, lw)
    ctx.restore()
  }

  // ── 大花（重点词） ──
  const words: Array<{ t: number; text: string; end: number }> = []
  for (const part of wstr(v, 'words', '').split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+(.+)$/)
    if (m) words.push({ t: parseFloat(m[1]), text: m[2].trim(), end: 0 })
  }
  words.sort((a, b) => a.t - b.t)
  words.forEach((w2, i) => (w2.end = Math.min(w2.t + hold, words[i + 1]?.t ?? Infinity)))
  const wd = words.find((w2) => t >= w2.t && t < w2.end)
  const K0 = lay.key
  if (land && !wd && decorK > 0) {
    // 横屏右边那一格没有重点词时放两块甜点
    const idle = Math.min(pop(0.9), ...words.filter((w2) => w2.end <= t).map((w2) => pop(w2.end + 0.1)))
    const bob = Math.sin(t * 2.2) * K0.r * 0.05
    drawDeco(ctx, pick('cake', 5), K0.x - K0.r * 0.45, K0.y + bob, K0.r * 0.55 * idle, t, 0.4, pal, lw)
    drawDeco(ctx, pick('macaron', 6), K0.x + K0.r * 0.55, K0.y - K0.r * 0.15 - bob, K0.r * 0.45 * idle, t, 1.9, pal, lw)
  }
  if (wd) {
    const u = clamp01((t - wd.t) / 0.45)
    const outK = easeInOut(clamp01((wd.end - t) / 0.2))
    const k = backOut(u) * outK
    if (k > 0.02) {
      const R0 = K0.r
      ctx.save()
      ctx.translate(K0.x, K0.y)
      ctx.scale(k, k)
      ctx.save()
      ctx.rotate((1 - easeOut(u)) * -1.2 + t * 0.3)
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2
        ctx.beginPath()
        ctx.ellipse(Math.cos(a) * R0 * 0.62, Math.sin(a) * R0 * 0.62, R0 * 0.42, R0 * 0.34, a, 0, Math.PI * 2)
        ctx.fillStyle = th.accent
        ctx.fill()
        ctx.lineWidth = lw * 1.1
        ctx.strokeStyle = th.ink
        ctx.stroke()
      }
      ctx.restore()
      ctx.beginPath()
      ctx.arc(0, 0, R0 * 0.6, 0, Math.PI * 2)
      ctx.fillStyle = th.sheet
      ctx.fill()
      ctx.lineWidth = lw * 1.1
      ctx.strokeStyle = th.ink
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(0, 0, R0 * 0.52, 0, Math.PI * 2)
      ctx.setLineDash([S * 0.008, S * 0.007])
      ctx.lineWidth = lw * 0.6
      ctx.strokeStyle = th.accent
      ctx.stroke()
      ctx.setLineDash([])
      const cs = Array.from(wd.text)
      if (cjk(wd.text) && cs.length === 4) {
        const c = R0 * 0.36
          ;[[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([col, row], i) =>
            fitLine(ctx, cs[i], { x: (col - 1) * c * 1.02 + c * 0.03, y: (row - 1) * c * 1.02 + c * 0.03, w: c * 0.94, h: c * 0.94 }, 'heavy', th.ink)
          )
      } else fitLine(ctx, wd.text, { x: -R0 * 0.46, y: -R0 * 0.22, w: R0 * 0.92, h: R0 * 0.44 }, cjk(wd.text) ? 'heavy' : 'luckiest', th.ink)
      ctx.restore()
    }
  }

  // ── 空当里的小元素 ──
  if (decorK > 0) {
    lay.spots.forEach(([k0, x, y, s], i) => {
      const k = pick(k0, i + 2)
      const bob = Math.sin(t * 1.8 + i * 1.3) * S * 0.004
      drawDeco(ctx, k, x, y + bob, ds * s * pop((0.5 + i * 0.05) * stagger), t, i * 1.37, pal, lw * 0.9)
    })
  }
  ctx.restore()
}

export const EB3SW_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-sweetwin': withCards(paintSweet, { paper: '#fff0f5', edge: '#ff8fb1', fg: '#6b2a3a', accent: '#ff5c8a' }, 'words')
}

/** 效果面板缩略图：橙红底 + 兔子窗 + 饼干字幕条 */
export function paintEb3SwThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3SW_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const th = THEMES.tomato
  const pal: Pal = { ink: th.ink, accent: th.accent, sheet: th.sheet }
  const lw = Math.max(1, S * 0.015)
  ctx.save()
  ctx.fillStyle = th.bg
  ctx.fillRect(0, 0, W, H)
  const b: Box = { x: W * 0.22, y: H * 0.26, w: W * 0.56, h: H * 0.42 }
  ear(ctx, b.x + b.w * 0.3, b.y, H * 0.16, -0.15, pal, lw)
  ear(ctx, b.x + b.w * 0.7, b.y, H * 0.16, 0.15, pal, lw)
  ctx.beginPath()
  rr(ctx, b.x, b.y, b.w, b.h, S * 0.08)
  ctx.fillStyle = th.sheet
  ctx.fill()
  ctx.lineWidth = lw
  ctx.strokeStyle = th.ink
  ctx.stroke()
  ctx.beginPath()
  scallop(ctx, { x: W * 0.16, y: H * 0.74, w: W * 0.68, h: H * 0.14 }, S * 0.035)
  ctx.fillStyle = th.cut
  ctx.fill()
  ctx.stroke()
  ctx.restore()
  return true
}
