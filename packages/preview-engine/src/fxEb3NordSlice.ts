/**
 * 视频效果「多层版式」：第三十九种剪辑风格「琥珀切条」（fx-eb3-nord-slice），霓虹海报九色系列的琥珀色。
 *
 * 黑底 + 一种琥珀色（参考图十一月那张：琥珀底上黑字块错位叠排）：
 * - 顶上一条琥珀色色块，里面窄粗黑字标题撑满；下面一行小号琥珀信息字，右边一个小标签。
 * - 主画面（不抠像，按脸取景）占画面上大半，被横向切成 8–12 条；条后面垫一块琥珀底，
 *   条与条之间只露一道琥珀细缝，每条左上角一个小编号。
 * - 每换一句字幕，所有条从上到下依次错开一下（单数条往左、双数条往右），再弹回对齐，像被推了一把，错开时露出琥珀底。
 * - 字幕：一条整屏宽的琥珀加粗条带横穿主画面下部（插在切条中间），黑字撑满；换句时左右两半从画外同时合拢。
 * - 讲到素材：切条一条一条交替向左右抽出画面，露出底下同样切条的素材；讲完再一条条插回来。
 *   两张素材首尾相接时切条不插回，底下的素材从上到下一条条换成下一张。
 * - 重点词：脸下方的那一条突然往下撑高成一大块整屏宽的琥珀色，黑色撑满大字，停 hold 秒收回。
 * - 最下面一行撑满的琥珀大字 + 上面两行小号信息字。
 * - 开场：切条从左右两边交替飞进来，标题色块从左擦出。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { strParam as wstr, numParam as wnum, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, C, I, R, T, clamp, clamp01, frameOf, sec, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'
import { trySubFx } from './fxEb3Subs'
import {
  NORD,
  activeAt,
  autoLines,
  backOut,
  drawCover,
  drawFace,
  faceIn,
  faceYOf,
  fillText,
  hold3,
  inSecOf,
  infoText,
  isCjk,
  matSpans,
  outCubic,
  subOf,
  tag,
  wordSpans,
  type NordTools
} from './fxEb3Nord'

export const EB3NSLICE_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-nord-slice',
    name: '琥珀切条（整片：黑底琥珀色海报；主画面横切成一条条，换句时错开一下再弹回；琥珀条带字幕从左右合拢；讲素材时切条交替抽走露出素材；重点词时脸下方一条撑高成大琥珀块。加在口播片段上）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '顶上色块里的标题', '本期好物清单'),
      T('foot', '最下面一行撑满的大字', 'NOVEMBER'),
      T('kicker', '右上角小标签', 'LIVE · 11.26'),
      T('words', '重点词（「秒 文字」用 | 分隔，停 hold 秒；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      C('color', '主色', NORD.amber),
      R('faceY', '主画面里脸的高度位置（× 框高）', 'transform', 0.2, 0.6, 0.01, 0.36),
      B('subs', '收时间线上的字幕（琥珀条带黑字横穿主画面下部）', 'look', true),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（切条抽走后露出，按素材起点）`)),
      R('strips', '主画面切成几条', 'look', 6, 14, 1, 10),
      R('shove', '换句时切条错开的幅度', 'anim', 0, 1, 0.01, 0.6),
      sec(R('hold', '一张素材 / 一个重点词停多久', 'anim', 0.8, 12, 0.01, 3)),
      sec(R('inSec', '开场用时', 'anim', 0.2, 2, 0.01, 0.8))
    ]
  }
]

export const EB3NSLICE_IDS: ReadonlySet<string> = new Set(EB3NSLICE_EFFECT_ASSETS.map((item) => item.id))

type Lay = { title: Box; info: Box; kickY: number; kickH: number; kickR: number; main: Box; band: Box; foot: Box; finfo: Box }

function layoutOf(W: number, H: number, land: boolean): Lay {
  if (!land) {
    const main: Box = { x: W * 0.04, y: H * 0.158, w: W * 0.92, h: H * 0.64 }
    return {
      title: { x: W * 0.04, y: H * 0.03, w: W * 0.92, h: H * 0.078 },
      info: { x: W * 0.04, y: H * 0.115, w: W * 0.56, h: H * 0.034 },
      kickY: H * 0.116,
      kickH: H * 0.026,
      kickR: W * 0.96,
      main,
      band: { x: 0, y: main.y + main.h * 0.8, w: W, h: H * 0.1 },
      finfo: { x: W * 0.04, y: H * 0.812, w: W * 0.92, h: H * 0.032 },
      foot: { x: W * 0.04, y: H * 0.852, w: W * 0.92, h: H * 0.115 }
    }
  }
  const main: Box = { x: W * 0.03, y: H * 0.215, w: W * 0.6, h: H * 0.735 }
  return {
    title: { x: W * 0.03, y: H * 0.045, w: W * 0.6, h: H * 0.13 },
    info: { x: W * 0.67, y: H * 0.6, w: W * 0.3, h: H * 0.07 },
    kickY: H * 0.06,
    kickH: H * 0.045,
    kickR: W * 0.97,
    main,
    band: { x: 0, y: main.y + main.h * 0.74, w: W, h: H * 0.15 },
    finfo: { x: W * 0.67, y: H * 0.17, w: W * 0.3, h: H * 0.05 },
    foot: { x: W * 0.67, y: H * 0.23, w: W * 0.3, h: H * 0.32 }
  }
}

/** 推一把：0 → 1 很快推出去，然后带一点过冲地弹回 0（u 是 0..1 的进度） */
function shoveCurve(u: number): number {
  if (u <= 0 || u >= 1) return 0
  if (u < 0.18) return outCubic(u / 0.18)
  const k = (u - 0.18) / 0.82
  return Math.cos(k * Math.PI * 1.5) * (1 - k) ** 2
}

function paintSlice(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: NordTools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb3-nord-slice', work)
  if (!snap || typeof document === 'undefined') return
  const col = wstr(v, 'color', NORD.amber) || NORD.amber
  const ink = NORD.black
  const hold = hold3(v)
  const inSec = inSecOf(v)
  const faceY = faceYOf(v)
  const N = Math.round(clamp(wnum(v, 'strips', 10), 4, 20))
  const shove = clamp(wnum(v, 'shove', 0.6), 0, 2)
  const L = layoutOf(W, H, land)
  const M = L.main
  const sh = M.h / N
  const gap = Math.max(1, S * 0.006)
  const lw = Math.max(1.5, S * 0.003)
  const intro = (d: number, len = inSec): number => outCubic(clamp01((t - d) / len))
  const dirOf = (i: number): number => (i % 2 ? 1 : -1)

  // ── 字幕：换句时切条错开一下 ──
  const sub = subOf(v, item, t)
  const shoveAt = (i: number): number => {
    if (!sub.plain || sub.at > 1.5 || shove <= 0) return 0
    return dirOf(i) * W * 0.07 * shove * shoveCurve((sub.at - i * 0.022) / 0.55)
  }

  // ── 素材：切条交替抽走 / 插回 ──
  const mats = matSpans(v, tools, hold)
  let mi = -1
  mats.forEach((m, i) => {
    if (m.a <= t) mi = i
  })
  const cur = mi >= 0 ? mats[mi] : null
  const prev = mi > 0 ? mats[mi - 1] : null
  const linked = !!(cur && prev && prev.b >= cur.a - 0.05)
  const stag = 0.04
  const pullDur = 0.36
  const pullAt = (i: number): number => {
    if (!cur) return 0
    const d = i * stag
    const kin = linked ? 1 : outCubic((t - cur.a - d) / pullDur)
    const kout = t < cur.b ? 0 : outCubic((t - cur.b - d) / pullDur)
    return kin * (1 - kout)
  }
  // 首尾相接时：底下的素材从上到下一条条换成下一张
  const pictAt = (i: number): Pict | null => (linked && prev && t - (cur?.a ?? 0) < i * stag + 0.12 ? prev.pict : (cur?.pict ?? null))

  // ── 重点词：脸下方那一条往下撑高 ──
  const words = wordSpans(v, hold)
  const word = activeAt(words, t) ?? [...words].reverse().find((w) => t >= w.b && t < w.b + 0.4)
  // 脸的实际下沿（drawFace 铺满后脸会比 faceK 估的大）往下留一点，再取下一条
  const fb = faceIn(item, box, M, faceY)
  const wj = clamp(Math.ceil((fb.y + fb.h * 1.08 - M.y) / sh), 1, N - 1)
  // 脸下面到字幕条带之间够高就放下面；不够就放到脸上面（从第一条往下撑，到额头为止）
  const belowTop = M.y + wj * sh
  const belowH = Math.min(H * 0.16, L.band.y - belowTop - gap * 2)
  const aboveTop = M.y + sh
  const aboveH = Math.min(H * 0.16, fb.y - gap * 2 - aboveTop)
  const useAbove = belowH < H * 0.09 && aboveH > belowH
  const wTop = useAbove ? aboveTop : belowTop
  const wFull = Math.max(sh * 1.2, useAbove ? aboveH : belowH)
  let wk = 0
  if (word) {
    const kin = backOut(clamp01((t - word.a) / 0.38), 1.4)
    const kout = t < word.b ? 0 : outCubic((t - word.b) / 0.3)
    wk = kin * (1 - kout)
  }

  // ── 信息卡：切条里的画面（主画面和素材一起）往上缩小，脸下面到字幕条带之间空出一块琥珀底放卡片 ──
  // 横屏：主画面扁，下巴到字幕条带只剩一条缝，卡片会被压成细条；改成以左上角为中心多缩一点，右边空出一整列放卡片
  const CARD_Z = land ? 0.45 : 0.3
  const cardK = outCubic(clamp01(wnum(v, '__cardK', 0)))
  const zoom = 1 - CARD_Z * cardK
  const zx = land ? M.x : M.x + M.w / 2
  // 在切条里画画面时套上：竖屏以主画面顶边中点、横屏以左上角为中心缩放（zoom = 1 时什么都不变）
  const zoomed = (fn: () => void): void => {
    if (zoom >= 0.999) {
      fn()
      return
    }
    ctx.save()
    ctx.translate(zx, M.y)
    ctx.scale(zoom, zoom)
    ctx.translate(-zx, -M.y)
    fn()
    ctx.restore()
  }
  if (cardK > 0 && land) {
    const sx = M.x + M.w * (1 - CARD_Z) + gap * 3
    const sy = M.y + gap * 3
    v.__cardSlot = `${sx},${sy},${M.x + M.w - gap * 3 - sx},${Math.max(0, L.band.y - gap * 3 - sy)}`
  } else if (cardK > 0) {
    // 按缩到底以后的下巴算，卡片位置不跟着缩放动画跑
    const chin = M.y + (fb.y + fb.h * 1.1 - M.y) * (1 - CARD_Z)
    const sy = chin + gap * 2
    v.__cardSlot = `${M.x},${sy},${M.w},${Math.max(0, L.band.y - gap * 2 - sy)}`
  }

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = ink
  ctx.fillRect(0, 0, W, H)

  // ── 琥珀底（切条后面） ──
  {
    const k = intro(0, inSec * 0.5)
    ctx.fillStyle = col
    ctx.globalAlpha = k
    ctx.fillRect(M.x, M.y, M.w, M.h)
    ctx.globalAlpha = 1
  }

  // ── 素材切条（在主画面切条下面，抽走时露出来） ──
  const pulls = Array.from({ length: N }, (_, i) => pullAt(i))
  if (pulls.some((p) => p > 0.001)) {
    for (let i = 0; i < N; i += 1) {
      if (pulls[i] <= 0.001) continue
      const y = M.y + i * sh
      ctx.save()
      ctx.beginPath()
      ctx.rect(M.x, y, M.w, sh - gap)
      ctx.clip()
      const p = pictAt(i)
      // 素材画面还拿不到（片段刚开始那一两帧）时先垫主画面，不露空框
      zoomed(() => {
        if (p) drawCover(ctx, p, M)
        else drawFace(ctx, snap, item, box, M, faceY)
      })
      ctx.restore()
    }
  }

  // ── 主画面切条 ──
  for (let i = 0; i < N; i += 1) {
    const ki = intro(0.04 + i * 0.035, inSec * 0.6)
    if (ki <= 0.001) continue
    const dx = shoveAt(i) + dirOf(i) * pulls[i] * W * 1.1 + dirOf(i + 1) * (1 - ki) * W * 1.05
    if (Math.abs(dx) > W * 1.2) continue
    const y = M.y + i * sh
    const r: Box = { x: M.x + dx, y: M.y, w: M.w, h: M.h }
    ctx.save()
    ctx.beginPath()
    ctx.rect(r.x, y, r.w, sh - gap)
    ctx.clip()
    zoomed(() => drawFace(ctx, snap, item, box, r, faceY))
    ctx.restore()
    const th = sh * 0.24
    if (th >= 8) tag(ctx, r.x + lw * 2, y + lw * 2, th, String(i + 1).padStart(2, '0'), col, ink)
  }

  // ── 重点词：一大块琥珀 ──
  if (word && wk > 0.001) {
    const hh = (sh - gap) + (wFull - (sh - gap)) * wk
    const blk: Box = { x: 0, y: wTop, w: W, h: Math.max(1, hh) }
    ctx.save()
    ctx.fillStyle = col
    ctx.fillRect(blk.x, blk.y, blk.w, blk.h)
    ctx.beginPath()
    ctx.rect(blk.x, blk.y, blk.w, blk.h)
    ctx.clip()
    const pad = S * 0.035
    const lines = autoLines(word.text, 6, 2)
    const area: Box = { x: pad, y: wTop + wFull * 0.14, w: W - pad * 2, h: wFull * 0.74 }
    const lh = area.h / lines.length
    lines.forEach((ln, i) => fillText(ctx, ln, { x: area.x, y: area.y + i * lh + lh * 0.04, w: area.w, h: lh * 0.92 }, ink, { maxStretch: 1.8, minSqueeze: 0.4 }))
    tag(ctx, pad, wTop + wFull * 0.025, wFull * 0.09, `KEY · ${String(words.indexOf(word) + 1).padStart(2, '0')}`, ink, col)
    ctx.restore()
  }

  // ── 字幕条带：左右两半从画外合拢 ──
  // 选了字幕动画：照它画在条带那一块（每行一块琥珀底），原来的合拢条带不画
  const fxDone = trySubFx(ctx, v, { x: L.band.x + S * 0.04, y: L.band.y, w: L.band.w - S * 0.08, h: L.band.h }, { fg: ink, hl: '#ffffff', pill: col, family: isCjk(sub.plain) ? 'heavy' : 'anton', size: L.band.h * 0.3 })
  if (!fxDone && sub.plain) {
    const U = L.band
    const k = intro(0.3, 0.4) * outCubic(sub.at / 0.32)
    const off = (1 - k) * W * 0.55
    const lines = autoLines(sub.plain, 9, 2)
    const pad = U.h * 0.12
    const lh = (U.h - pad * 2) / lines.length
    for (const side of [-1, 1]) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(side < 0 ? U.x - off : U.x + U.w / 2 + off, U.y, U.w / 2, U.h)
      ctx.clip()
      ctx.translate(side * off, 0)
      ctx.fillStyle = col
      ctx.fillRect(U.x, U.y, U.w, U.h)
      lines.forEach((ln, i) => fillText(ctx, ln, { x: U.x + S * 0.04, y: U.y + pad + i * lh + lh * 0.04, w: U.w - S * 0.08, h: lh * 0.92 }, ink, { maxStretch: 1.5, minSqueeze: 0.42 }))
      ctx.restore()
    }
    // 合拢那一瞬间中缝一道黑线
    if (k < 1 && k > 0.6) {
      ctx.fillStyle = ink
      ctx.fillRect(W / 2 - lw, U.y, lw * 2, U.h)
    }
  }

  // ── 顶上标题色块 + 信息字 + 底下大字 ──
  {
    const k = intro(0.05, inSec * 0.6)
    const Tt = L.title
    ctx.fillStyle = col
    ctx.fillRect(Tt.x, Tt.y, Tt.w * k, Tt.h)
    if (k > 0.3) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(Tt.x, Tt.y, Tt.w * k, Tt.h)
      ctx.clip()
      fillText(ctx, wstr(v, 'title', '本期好物清单').trim(), { x: Tt.x + S * 0.025, y: Tt.y + Tt.h * 0.12, w: Tt.w - S * 0.05, h: Tt.h * 0.76 }, ink, { maxStretch: 1.5 })
      ctx.restore()
    }
    const f = intro(0.25, inSec * 0.6)
    if (f > 0.01) {
      ctx.save()
      ctx.globalAlpha = f
      infoText(ctx, L.info, col, 39, 2, `${String(N).padStart(2, '0')} SLICES · ${String(mats.length).padStart(2, '0')} CLIPS · NORD SERIES`)
      const kick = wstr(v, 'kicker', '').trim()
      if (kick) {
        ctx.font = effectFont('anton', L.kickH * 0.8)
        const kw = ctx.measureText(kick).width + L.kickH * 0.5
        tag(ctx, L.kickR - kw, L.kickY, L.kickH, kick, col, ink)
      }
      infoText(ctx, L.finfo, col, 93, 2)
      fillText(ctx, wstr(v, 'foot', 'NOVEMBER').trim(), L.foot, col, { maxStretch: 1.7 })
      ctx.restore()
    }
  }
  ctx.restore()
}

export const EB3NSLICE_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-nord-slice': withCards(paintSlice, { paper: '#1a1a1a', fg: '#ffffff', accent: '#ffb000', radius: 0 }, 'words')
}

/** 效果面板缩略图：黑底 + 琥珀标题块 + 错开的切条 + 底下琥珀大字条 */
export function paintEb3NordSliceThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3NSLICE_IDS.has(id)) return false
  const W = width
  const H = height
  const col = NORD.amber
  ctx.save()
  ctx.fillStyle = NORD.black
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = col
  ctx.fillRect(W * 0.08, H * 0.08, W * 0.84, H * 0.12)
  const n = 7
  const y0 = H * 0.26
  const sh = (H * 0.52) / n
  for (let i = 0; i < n; i += 1) {
    const dx = (i % 2 ? 1 : -1) * W * 0.05 * Math.sin(i * 1.3 + 0.6)
    ctx.fillStyle = i % 3 === 1 ? col : '#5a4a2a'
    ctx.fillRect(W * 0.08 + dx, y0 + i * sh, W * 0.84, sh * 0.82)
  }
  ctx.fillStyle = col
  ctx.fillRect(0, H * 0.62, W, H * 0.1)
  ctx.fillRect(W * 0.08, H * 0.82, W * 0.84, H * 0.1)
  ctx.restore()
  return true
}
