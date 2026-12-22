/**
 * 「多层版式」第一种剪辑风格的元件车间 —— 素材区里放的内容（叠在 fx-eb3s1-page 上面，标题和人物窗之间那块）。
 *
 * - fx-eb3s1-cards    素材卡：缩略展示 / 单张 / 水平滑动 / 叠牌 / 扇形 / 封面流 / 宫格 / 拍立得 / 翻牌，讲到第几个切第几张
 * - fx-eb3s1-list     清单：打勾清单 / 步骤条 / 大编号 / 圆点，讲到第几条亮第几条
 * - fx-eb3s1-compare  对比：左右 VS / 前后滑杆 / 翻面，赢的一边打勾、输的变灰打叉
 * - fx-eb3s1-number   大数字：数字滚上去 / A → B 变化 / 百分比圆环 / 盖章
 * - fx-eb3s1-chart    图表：柱状 / 横条 / 折线，一根根长出来
 * - fx-eb3s1-timeline 时间轴：节点一个个亮，旁边一张小卡写这一步
 * - fx-eb3s1-quote    金句 / 重点：白卡 / 大引号 / 便利贴 / 对话泡 / 黑横幅
 * - fx-eb3s1-chat     问答：左边问、右边答，先冒「正在输入」再弹出气泡
 * - fx-eb3s1-device   设备框：手机 / 浏览器 / 笔记本 / 软件窗口里放截图，可滚动、鼠标点击、框出重点
 * - fx-eb3s1-chain    并列词：连线胶囊 / 箭头流程 / 中心辐射
 *
 * 位置都在「内容区」zoneY–zoneY+zoneH（竖屏默认 0.215–0.55，和 fx-eb3s1-page 的标题、人物窗配好的；横屏在左半边）。
 * 时间点 times = 讲到第几个内容的秒数（相对效果条，逗号分隔）；空 = 按素材在轨道上的起点，再没有就平均分。
 * 入场 inSec、退场 outSec（默认缩一点淡出 0.25 秒）：同一段分屏里前后两个元件首尾相接时就是丝滑切换。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */
import { boolParam, numParam as wnum, strParam as wstr, type MotionParamDef, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import { cueIndex, cueTimes, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, I, R, Sel, T, clamp, clamp01, frameOf, hash, lerp, sec, setFont, timeOf, type Box, type Ctx, type Pict } from './fxWgKit'
import {
  S1_ACCENTS,
  S1_CARDS,
  S1_PAPERS,
  TAU,
  accentOf,
  badge,
  cardFill,
  cardInk,
  check,
  cross,
  drawMarkupLine,
  drawTitleBlock,
  eBack,
  eIn,
  eInOut,
  eOut,
  eSpring,
  paperOf,
  pictInto,
  picts,
  sparkle,
  tape,
  text3d,
  type Accent
} from './fxEb3s1Kit'

// ── 共用 ──────────────────────────────────────────────────────────────

const Z_PAPER = (): MotionParamDef => Sel('paper', '纸面（和版式的一致，定字的颜色）', 'look', 'lavender', S1_PAPERS)
const Z_ACCENT = (): MotionParamDef => Sel('accent', '强调色（和版式的一致）', 'look', 'blue', S1_ACCENTS)
const Z_CARD = (def = 'dark'): MotionParamDef => Sel('card', '卡片样式', 'look', def, S1_CARDS)
const Z_TIMES = (): MotionParamDef =>
  T('times', '讲到第几个的秒数（逗号分隔，相对效果条；空 = 按素材在轨道上的起点，再没有就平均分）', '')
const Z_GEOM = (): MotionParamDef[] => [
  R('zoneY', '内容区上沿（占画面高）', 'transform', 0.05, 0.85, 0.005, 0.215),
  R('zoneH', '内容区高度（占画面高）', 'transform', 0.1, 0.85, 0.005, 0.335)
]
const Z_LIFE = (inDef = 0.45): MotionParamDef[] => [
  sec(R('inSec', '入场时长', 'anim', 0, 2, 0.01, inDef)),
  sec(R('outSec', '退场时长（缩一点淡出；0 = 硬切）', 'anim', 0, 1.5, 0.01, 0.25))
]
const IMGS = (n: number): MotionParamDef[] => ['img', 'img2', 'img3', 'img4', 'img5', 'img6'].slice(0, n).map((key, i) => I(key, `素材图 ${i + 1}（素材位）`))

/** 「a|b|c」拆成几条：只按 | 和换行拆（一条里可以有逗号、顿号） */
export const pipes = (raw: string): string[] => raw.split(/\s*[|\n]\s*/).map((x) => x.trim()).filter(Boolean)

/** 内容区（画布像素） */
export function zoneOf(v: MotionValues, W: number, H: number, land: boolean): Box {
  if (land) return { x: W * 0.05, y: H * 0.3, w: W * 0.5, h: H * 0.62 }
  const y = clamp(wnum(v, 'zoneY', 0.215), 0, 0.95) * H
  const h = clamp(wnum(v, 'zoneH', 0.335), 0.05, 0.95) * H
  return { x: W * 0.06, y, w: W * 0.88, h }
}

type Life = { t: number; dur: number; inSec: number; fade: number; outScale: number }

function lifeOf(item: { duration?: number }, v: MotionValues, t: number): Life {
  const dur = Math.max(0.3, item.duration ?? 4)
  const inSec = Math.max(0.12, clamp(wnum(v, 'inSec', 0.45), 0, 2))
  const outSec = clamp(wnum(v, 'outSec', 0.25), 0, 1.5)
  const q = outSec > 0.01 ? clamp01((dur - t) / outSec) : 1
  return { t, dur, inSec, fade: q, outScale: lerp(0.92, 1, eOut(q)) }
}

/** 退场：整块绕内容区中心缩一点淡出 */
function withLife(ctx: Ctx, z: Box, life: Life, fn: () => void): void {
  if (life.fade <= 0.001) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = life.fade
  if (life.outScale < 0.999) {
    const cx = z.x + z.w / 2
    const cy = z.y + z.h / 2
    ctx.translate(cx, cy)
    ctx.scale(life.outScale, life.outScale)
    ctx.translate(-cx, -cy)
  }
  fn()
  ctx.restore()
}

/** 绕 (cx,cy) 缩放后画 */
function scaled(ctx: Ctx, cx: number, cy: number, s: number, fn: () => void): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(s, s)
  ctx.translate(-cx, -cy)
  fn()
  ctx.restore()
}

/** 自动缩字号：text 放进 maxW */
function fitFont(ctx: Ctx, text: string, size: number, maxW: number, family = 'sans', weight = 900): number {
  setFont(ctx, size, { family, weight })
  const w = ctx.measureText(text).width
  return w > maxW ? Math.max(4, (size * maxW) / w) : size
}

function inkOf(v: MotionValues): { ink: string; sub: string; dark: boolean } {
  const p = paperOf(v)
  return { ink: p.ink, sub: p.sub, dark: p.dark }
}

/** 「标签:值」→ [标签, 值] */
function pairOf(raw: string): [string, string] {
  const i = raw.search(/[:：]/)
  return i < 0 ? [raw.trim(), ''] : [raw.slice(0, i).trim(), raw.slice(i + 1).trim()]
}

/** 进度：讲到第几个（带切换动画的小数 —— c-1 → c 用 sec 秒滑过去） */
function activeFloat(cues: number[], t: number, sec: number): number {
  const c = cueIndex(cues, t)
  if (c === 0) return 0
  const p = clamp01((t - cues[c]) / sec)
  return lerp(c - 1, c, eInOut(p))
}

// ── 素材卡 ────────────────────────────────────────────────────────────

type Card = { pict: Pict | null; label: string; i: number }

function cardSize(z: Box, pict: Pict | null, maxWFrac = 0.86, maxHFrac = 0.9): [number, number] {
  const ar = pict ? clamp(pict.iw / Math.max(1, pict.ih), 0.6, 2.2) : 1.35
  let w = z.w * maxWFrac
  let h = w / ar
  if (h > z.h * maxHFrac) {
    h = z.h * maxHFrac
    w = h * ar
  }
  return [w, h]
}

function drawCard(ctx: Ctx, card: Card, x: number, y: number, w: number, h: number, look: string, acc: Accent, S: number, opt: { badge?: boolean; caption?: boolean; ink?: string; shadow?: boolean } = {}): void {
  cardFill(ctx, x, y, w, h, look, acc, 0.08, opt.shadow !== false)
  const pad = look === 'sticky' ? 0.06 : 0.025
  pictInto(ctx, card.pict, x + w * pad, y + h * pad + (look === 'sticky' ? h * 0.04 : 0), w * (1 - pad * 2), h * (1 - pad * 2) - (look === 'sticky' ? h * 0.04 : 0), Math.min(w, h) * 0.07, card.label, look)
  if (opt.badge) badge(ctx, x + Math.min(w, h) * 0.13, y + Math.min(w, h) * 0.13, S * 0.03, String(card.i + 1), acc)
  if (opt.caption && card.pict && card.label) {
    // 图片底部一条半透明黑带写标题
    const bh = Math.min(h * 0.2, S * 0.07)
    ctx.save()
    ctx.clip(rrPath(x + w * pad, y + h * pad, w * (1 - pad * 2), h * (1 - pad * 2), Math.min(w, h) * 0.07))
    const g = ctx.createLinearGradient(0, y + h - bh * 1.6, 0, y + h)
    g.addColorStop(0, 'rgba(10,10,20,0)')
    g.addColorStop(1, 'rgba(10,10,20,0.72)')
    ctx.fillStyle = g
    ctx.fillRect(x, y + h - bh * 1.6, w, bh * 1.6)
    const fs = fitFont(ctx, card.label, bh * 0.56, w * 0.86, 'sans', 800)
    setFont(ctx, fs, { family: 'sans', weight: 800 })
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#ffffff'
    ctx.fillText(card.label, x + w / 2, y + h - bh * 0.62)
    ctx.restore()
  }
}

/** 标签条：深色圆角条，白色胶囊滑到讲到的那一格 */
function tabBar(ctx: Ctx, cx: number, maxW: number, S: number, labels: string[], y: number, h: number, active: number, enter: number): void {
  const n = labels.length
  if (!n) return
  const w = Math.min(maxW, S * 0.17 * n + S * 0.06)
  const x = cx - w / 2
  const k = eBack(enter, 1.1)
  ctx.save()
  ctx.globalAlpha *= clamp01(enter * 1.5)
  scaled(ctx, cx, y + h / 2, clamp(k, 0.5, 1.1), () => {
    ctx.save()
    ctx.shadowColor = 'rgba(28,28,48,0.25)'
    ctx.shadowBlur = h * 0.4
    ctx.shadowOffsetY = h * 0.12
    ctx.fillStyle = 'rgba(32,34,40,0.94)'
    ctx.fill(rrPath(x, y, w, h, h * 0.24))
    ctx.restore()
    const cell = w / n
    if (active >= 0) {
      ctx.fillStyle = '#ffffff'
      ctx.fill(rrPath(x + cell * clamp(active, 0, n - 1) + h * 0.1, y + h * 0.1, cell - h * 0.2, h * 0.8, h * 0.2))
    }
    setFont(ctx, h * 0.38, { family: 'sans', weight: 800 })
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    labels.forEach((label, i) => {
      ctx.fillStyle = active >= 0 && Math.abs(i - active) < 0.5 ? '#111318' : 'rgba(255,255,255,0.72)'
      ctx.fillText(label, x + cell * (i + 0.5), y + h * 0.53, cell * 0.9)
    })
  })
  ctx.restore()
}

const CARD_MODES: Array<[string, string]> = [
  ['overview', '缩略展示（几张编号缩略卡依次弹出，先报「有几个」）'],
  ['one', '单张（讲到下一个，这张缩走、下一张弹进来）'],
  ['slide', '水平滑动（讲到下一个，这张往左滑出、下一张从右滑进，带拖影）'],
  ['stack', '叠牌（一叠卡，讲到下一个最上面那张甩出去，露出下一张）'],
  ['fan', '扇形（几张卡像手里的牌一样展开，讲到哪张哪张抬起来变大）'],
  ['coverflow', '封面流（中间一张大的、两边露出上一张 / 下一张，讲到下一个整排滑过去）'],
  ['grid', '宫格（2 列格子一格格填进来，讲到的那格描强调色边，其他压暗）'],
  ['polaroid', '拍立得（一张张相纸歪着掉到纸上、越堆越多，下边手写标题）'],
  ['flip', '翻牌（讲到下一个，卡片原地翻个面换成下一张）']
]

const paintCards: Eb3Painter = (work, ctx, _box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const z0 = zoneOf(v, W, H, land)
  const life = lifeOf(item, v, timeOf(item))
  const { t, dur, inSec } = life
  const acc = accentOf(v)
  const look = wstr(v, 'card', 'dark')
  const labels = pipes(wstr(v, 'items', '')).slice(0, 6)
  const ps = picts(v, tools.image)
  let last = -1
  ps.forEach((p, i) => {
    if (p) last = i
  })
  const mode = wstr(v, 'mode', 'slide')
  const accum = mode === 'overview' || mode === 'grid' || mode === 'polaroid'
  const n = clamp(Math.max(labels.length, last + 1, accum ? 2 : 1), 1, 6)
  const cards: Card[] = Array.from({ length: n }, (_, i) => ({ pict: ps[i] ?? null, label: labels[i] ?? '', i }))
  const cues = cueTimes(v, n, dur, mode === 'overview')
  const c = cueIndex(cues, t)
  const since = t - cues[c]
  const slideSec = clamp(wnum(v, 'slideSec', 0.45), 0.12, 1.5)
  const bounce = clamp01(wnum(v, 'bounce', 0.35))
  const caption = boolParam(v, 'caption', true)
  const { ink } = inkOf(v)
  withLife(ctx, z0, life, () => {
    let z = { ...z0 }
    const tabs = pipes(wstr(v, 'tabs', '')).slice(0, 7)
    if (tabs.length) {
      const barH = z.h * 0.14
      const active = accum ? -1 : activeFloat(cues, t, slideSec)
      tabBar(ctx, z.x + z.w / 2, z.w, S, tabs, z.y, barH, active, clamp01(t / inSec))
      z = { ...z, y: z.y + barH * 1.45, h: z.h - barH * 1.45 }
    }
    const CX = z.x + z.w / 2
    const CY = z.y + z.h / 2
    const pop = (card: Card, k: number, x: number, y: number, w: number, h: number, extra: { badge?: boolean } = {}): void => {
      if (k <= 0.001) return
      ctx.save()
      ctx.globalAlpha *= clamp01(k * 1.4)
      scaled(ctx, x + w / 2, y + h / 2 + (1 - clamp01(k)) * S * 0.04, clamp(k, 0.3, 1.12), () => drawCard(ctx, card, x, y, w, h, look, acc, S, { caption, ink, badge: extra.badge ?? (!card.pict && Boolean(card.label)) }))
      ctx.restore()
    }
    const place = (card: Card, wf = 0.86, hf = 0.9): [number, number, number, number] => {
      const [w, h] = cardSize(z, card.pict, wf, hf)
      return [CX - w / 2, CY - h / 2, w, h]
    }

    if (mode === 'overview') {
      const cols = n <= 3 ? n : 3
      const rows = Math.ceil(n / cols)
      const gapX = z.w * 0.035
      const gapY = z.h * 0.06
      const w = (z.w * 0.98 - gapX * (cols - 1)) / cols
      // 一排时卡片竖着一点（更饱满），两排时方的
      const h = Math.min((z.h * (rows === 1 ? 0.8 : 0.86) - gapY * (rows - 1)) / rows, w * (rows === 1 ? 1.3 : 1))
      const startY = z.y + (z.h - (rows * h + gapY * (rows - 1))) / 2
      for (let i = 0; i < n; i += 1) {
        const row = Math.floor(i / cols)
        const inRow = Math.min(cols, n - row * cols)
        const col = i - row * cols
        const k = eBack((t - cues[i]) / inSec, bounce)
        if (k <= 0.001) continue
        const rowW = inRow * w + (inRow - 1) * gapX
        const x = CX - rowW / 2 + col * (w + gapX)
        const y = startY + row * (h + gapY) + (1 - clamp01(k)) * S * 0.04
        ctx.save()
        ctx.globalAlpha *= clamp01(k * 1.4)
        scaled(ctx, x + w / 2, y + h / 2, clamp(k, 0.3, 1.12), () => {
          drawCard(ctx, cards[i], x, y, w, h, look, acc, S, { caption: false })
          text3d(ctx, String(i + 1), x + w / 2, y + h * 0.5, Math.min(w, h) * 0.6, acc, 'center', 'sans', 1.3)
          if (cards[i].label && cards[i].pict) {
            const fs = fitFont(ctx, cards[i].label, S * 0.044, w * 0.9, 'sans', 800)
            setFont(ctx, fs, { family: 'sans', weight: 800 })
            ctx.textAlign = 'center'
            ctx.textBaseline = 'top'
            ctx.fillStyle = ink
            ctx.fillText(cards[i].label, x + w / 2, y + h + S * 0.012)
          }
        })
        ctx.restore()
      }
      return
    }

    if (mode === 'one') {
      if (c > 0 && since < 0.22) {
        const q = 1 - since / 0.22
        const [x, y, w, h] = place(cards[c - 1])
        ctx.save()
        ctx.globalAlpha *= q
        scaled(ctx, x + w / 2, y + h / 2, 0.85 + 0.15 * q, () => drawCard(ctx, cards[c - 1], x, y, w, h, look, acc, S, { caption, ink, badge: !cards[c - 1].pict }))
        ctx.restore()
      }
      const [x, y, w, h] = place(cards[c])
      pop(cards[c], eBack(since / inSec, bounce), x, y, w, h)
      return
    }

    if (mode === 'slide') {
      if (c === 0 || since >= slideSec) {
        const [x, y, w, h] = place(cards[c])
        if (c === 0) pop(cards[0], eBack(since / inSec, bounce), x, y, w, h)
        else drawCard(ctx, cards[c], x, y, w, h, look, acc, S, { caption, ink, badge: !cards[c].pict && Boolean(cards[c].label) })
        return
      }
      const p = clamp01(since / slideSec)
      const e = eInOut(p)
      const span = z.w * 1.05
      const smear = S * 0.09 * Math.sin(Math.PI * p)
      const slideCard = (card: Card, off: number): void => {
        const [x, y, w, h] = place(card)
        const cx = x + off
        if (smear > 1)
          for (let g = 4; g >= 1; g -= 1) {
            ctx.save()
            ctx.globalAlpha *= 0.16 * (1 - g / 5)
            drawCard(ctx, card, cx + (smear * g) / 4, y, w, h, look, acc, S, { shadow: false, caption, ink })
            ctx.restore()
          }
        drawCard(ctx, card, cx, y, w, h, look, acc, S, { caption, ink, badge: !card.pict && Boolean(card.label) })
      }
      slideCard(cards[c - 1], -e * span)
      slideCard(cards[c], (1 - e) * span)
      return
    }

    if (mode === 'stack') {
      // 一叠：当前在最上，后面最多露两张（往右下错开、各歪一点）；讲到下一个时最上面那张往左上甩出去
      const flying = c > 0 && since < 0.5 ? c - 1 : -1
      const enter = eBack(t / inSec, bounce)
      for (let d = Math.min(2, n - 1 - c); d >= 0; d -= 1) {
        const i = c + d
        const card = cards[i]
        const [x, y, w, h] = place(card, 0.78, 0.82)
        // 上面那张刚甩走：下面这几张从原来的位置（往右下错开一档）挪上来
        const settle = flying >= 0 ? eOut(since / 0.35) : 1
        const dd = d + (1 - settle)
        const ox = dd * S * 0.03
        const oy = dd * S * 0.025
        const rot = (hash(i * 5.3) - 0.5) * 0.12 * (dd > 0 ? 1 : 0.4)
        ctx.save()
        ctx.globalAlpha *= clamp01(enter * 1.4) * (1 - dd * 0.12)
        ctx.translate(x + w / 2 + ox, y + h / 2 + oy)
        ctx.rotate(rot)
        ctx.scale(clamp(enter, 0.3, 1.1) * (1 - dd * 0.04), clamp(enter, 0.3, 1.1) * (1 - dd * 0.04))
        drawCard(ctx, card, -w / 2, -h / 2, w, h, look, acc, S, { caption, ink, badge: !card.pict && Boolean(card.label) })
        ctx.restore()
      }
      if (flying >= 0) {
        const card = cards[flying]
        const [x, y, w, h] = place(card, 0.78, 0.82)
        const p = eInOut(since / 0.5)
        ctx.save()
        ctx.globalAlpha *= 1 - p * p
        ctx.translate(x + w / 2 - p * z.w * 0.9, y + h / 2 - p * z.h * 0.5)
        ctx.rotate(-p * 0.6)
        drawCard(ctx, card, -w / 2, -h / 2, w, h, look, acc, S, { caption, ink })
        ctx.restore()
      }
      return
    }

    if (mode === 'fan') {
      // 扇形：所有卡沿一段弧展开，讲到的那张抬起、放大，其它压暗
      // 一排卡沿下垂的弧排开（越往两边越低、越歪），讲到的那张抬起来、放大、压在最上面
      const a = activeFloat(cues, t, slideSec)
      const step = n > 1 ? Math.min(z.w * 0.24, (z.w * 0.62) / (n - 1)) : 0
      const w0 = Math.min(z.w * 0.46, z.h * 0.78)
      const h0 = w0 * 0.74
      const order = cards.map((cd) => cd.i).sort((p, q) => Math.abs(q - a) - Math.abs(p - a))
      order.forEach((i) => {
        const card = cards[i]
        const at = cues[0] + i * 0.08
        const k = eBack((t - at) / inSec, bounce)
        if (k <= 0.001) return
        const off = i - (n - 1) / 2
        const near = clamp01(1 - Math.abs(i - a))
        const x = CX + off * step
        const y = CY + z.h * 0.04 + off * off * z.h * 0.035 - near * z.h * 0.1
        const s = (0.86 + near * 0.3) * clamp(k, 0.3, 1.1)
        ctx.save()
        ctx.globalAlpha *= clamp01(k * 1.4)
        ctx.translate(x, y)
        ctx.rotate(off * 0.11 * (1 - near * 0.7))
        ctx.scale(s, s)
        drawCard(ctx, card, -w0 / 2, -h0 / 2, w0, h0, look, acc, S, { caption, ink, badge: true })
        if (near < 0.99) {
          ctx.fillStyle = `rgba(20,20,40,${0.32 * (1 - near)})`
          ctx.fill(rrPath(-w0 / 2, -h0 / 2, w0, h0, Math.min(w0, h0) * 0.08))
        }
        ctx.restore()
      })
      return
    }

    if (mode === 'coverflow') {
      const a = activeFloat(cues, t, slideSec)
      const enter = eBack(t / inSec, bounce)
      const [w, h] = cardSize(z, null, 0.62, 0.86)
      const idx = cards.map((cd) => cd.i).sort((p, q) => Math.abs(q - a) - Math.abs(p - a))
      idx.forEach((i) => {
        const card = cards[i]
        const d = i - a
        if (Math.abs(d) > 1.8) return
        const x = CX + d * z.w * 0.43
        const s = lerp(1, 0.68, clamp01(Math.abs(d))) * clamp(enter, 0.3, 1.1)
        const sx = lerp(1, 0.78, clamp01(Math.abs(d)))
        const ww = card.pict ? Math.min(z.w * 0.7, h * clamp(card.pict.iw / card.pict.ih, 0.6, 1.8)) : w
        ctx.save()
        ctx.globalAlpha *= clamp01(enter * 1.4) * lerp(1, 0.75, clamp01(Math.abs(d)))
        ctx.translate(x, CY)
        ctx.scale(s * sx, s)
        ctx.transform(1, d * 0.06, 0, 1, 0, 0)
        drawCard(ctx, card, -ww / 2, -h / 2, ww, h, look, acc, S, { caption: caption && Math.abs(d) < 0.5, ink, badge: !card.pict && Boolean(card.label) })
        if (Math.abs(d) > 0.05) {
          ctx.fillStyle = `rgba(20,20,40,${0.4 * clamp01(Math.abs(d))})`
          ctx.fill(rrPath(-ww / 2, -h / 2, ww, h, Math.min(ww, h) * 0.08))
        }
        ctx.restore()
      })
      return
    }

    if (mode === 'grid') {
      const cols = n <= 2 ? n : 2
      const rows = Math.ceil(n / cols)
      const gap = z.w * 0.03
      const w = (z.w * 0.96 - gap * (cols - 1)) / cols
      const h = Math.min((z.h * 0.96 - gap * (rows - 1)) / rows, w * 0.78)
      const startY = z.y + (z.h - (rows * h + gap * (rows - 1))) / 2
      for (let i = 0; i < n; i += 1) {
        const k = eBack((t - cues[i]) / inSec, bounce)
        if (k <= 0.001) continue
        const row = Math.floor(i / cols)
        const inRow = Math.min(cols, n - row * cols)
        const col = i - row * cols
        const rowW = inRow * w + (inRow - 1) * gap
        const x = CX - rowW / 2 + col * (w + gap)
        const y = startY + row * (h + gap)
        const on = i === c
        ctx.save()
        ctx.globalAlpha *= clamp01(k * 1.4)
        scaled(ctx, x + w / 2, y + h / 2, clamp(k, 0.3, 1.12) * (on ? 1.03 : 1), () => {
          drawCard(ctx, cards[i], x, y, w, h, look, acc, S, { caption, ink, badge: true })
          if (!on) {
            ctx.fillStyle = 'rgba(20,20,40,0.38)'
            ctx.fill(rrPath(x, y, w, h, Math.min(w, h) * 0.08))
          } else {
            ctx.strokeStyle = acc.solid
            ctx.lineWidth = Math.max(4, S * 0.008)
            ctx.stroke(rrPath(x - S * 0.006, y - S * 0.006, w + S * 0.012, h + S * 0.012, Math.min(w, h) * 0.09))
          }
        })
        ctx.restore()
      }
      return
    }

    if (mode === 'polaroid') {
      // 拍立得：一张张掉下来（落地回弹），位置左右错开、角度随机，越堆越多
      for (let i = 0; i <= c && i < n; i += 1) {
        const k = eSpring((t - cues[i]) / 0.55, 6)
        if (t < cues[i]) continue
        const card = cards[i]
        const pw = Math.min(z.w * 0.46, z.h * 0.72)
        const ph = pw * 1.16
        const spreadX = n > 1 ? (i / (n - 1) - 0.5) * (z.w - pw) * 0.9 : 0
        const x = CX + spreadX + (hash(i * 9.1) - 0.5) * z.w * 0.06
        const y = CY + (hash(i * 4.7) - 0.5) * z.h * 0.12
        const rot = (hash(i * 2.9) - 0.5) * 0.3
        ctx.save()
        ctx.translate(x, y - (1 - clamp01(k)) * z.h * 0.6)
        ctx.rotate(rot + (1 - clamp01(k)) * 0.4)
        const s = lerp(1.25, 1, clamp01(k))
        ctx.scale(s, s)
        ctx.globalAlpha *= clamp01((t - cues[i]) / 0.1)
        ctx.shadowColor = 'rgba(30,28,60,0.3)'
        ctx.shadowBlur = S * 0.03
        ctx.shadowOffsetY = S * 0.012
        ctx.fillStyle = '#fdfdfb'
        ctx.fillRect(-pw / 2, -ph / 2, pw, ph)
        ctx.shadowColor = 'transparent'
        const b = pw * 0.06
        pictInto(ctx, card.pict, -pw / 2 + b, -ph / 2 + b, pw - b * 2, pw - b * 2, 0, card.pict ? '' : card.label, 'dark')
        if (card.label) {
          const fs = fitFont(ctx, card.label, pw * 0.1, pw * 0.86, 'marker', 400)
          setFont(ctx, fs, { family: 'marker', weight: 400 })
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillStyle = '#2b2b33'
          ctx.fillText(card.label, 0, ph / 2 - (ph - pw) / 2 + b * 0.2)
        }
        if (i === c) tape(ctx, 0, -ph / 2, pw * 0.36, pw * 0.09, 0.05)
        ctx.restore()
      }
      return
    }

    // flip：原地翻面
    const [x, y, w, h] = place(cards[c])
    if (c === 0 || since >= slideSec) {
      if (c === 0) pop(cards[0], eBack(since / inSec, bounce), x, y, w, h)
      else drawCard(ctx, cards[c], x, y, w, h, look, acc, S, { caption, ink, badge: !cards[c].pict && Boolean(cards[c].label) })
      return
    }
    const p = clamp01(since / slideSec)
    const showPrev = p < 0.5
    const card = showPrev ? cards[c - 1] : cards[c]
    const [px, py, pw, ph] = place(card)
    const sx = Math.abs(Math.cos(p * Math.PI))
    ctx.save()
    ctx.translate(px + pw / 2, py + ph / 2)
    ctx.scale(Math.max(0.02, sx), 1 + 0.06 * Math.sin(p * Math.PI))
    drawCard(ctx, card, -pw / 2, -ph / 2, pw, ph, look, acc, S, { caption, ink, badge: !card.pict && Boolean(card.label) })
    ctx.fillStyle = `rgba(20,20,40,${0.35 * (1 - sx)})`
    ctx.fill(rrPath(-pw / 2, -ph / 2, pw, ph, Math.min(pw, ph) * 0.08))
    ctx.restore()
  })
}

// ── 清单 ──────────────────────────────────────────────────────────────

const paintList: Eb3Painter = (work, ctx, _box, item, v) => {
  const { W, H, S, land } = frameOf(work)
  const z = zoneOf(v, W, H, land)
  const life = lifeOf(item, v, timeOf(item))
  const { t, dur, inSec } = life
  const acc = accentOf(v)
  const { ink, sub, dark } = inkOf(v)
  const kind = wstr(v, 'kind', 'check')
  const items = pipes(wstr(v, 'items', '')).slice(0, 6)
  const n = items.length
  if (!n) return
  const cues = cueTimes(v, n, dur, false)
  const c = cueIndex(cues, t)
  const preview = boolParam(v, 'preview', true)
  const head = wstr(v, 'head', '').trim()
  withLife(ctx, z, life, () => {
    let top = z.y
    if (head) {
      const hs = Math.min(z.h * 0.12, S * 0.06)
      drawMarkupLine(ctx, head, z.x + z.w / 2, top + hs * 0.7, fitFont(ctx, head.replace(/\*\*/g, ''), hs, z.w * 0.92), {
        style: '3d',
        anim: 'drop',
        family: 'sans',
        ink,
        acc,
        t,
        row: 0,
        inSec
      })
      top += hs * 1.7
    }
    const rowH = Math.min((z.y + z.h - top) / n, S * 0.13)
    const startY = top + (z.y + z.h - top - rowH * n) / 2
    const card = wstr(v, 'card', 'light')
    // 步骤条：竖线连起每个圆点，讲到哪长到哪
    if (kind === 'steps' && n > 1) {
      const lx = z.x + rowH * 0.5
      const y0 = startY + rowH * 0.5
      const y1 = startY + rowH * (n - 0.5)
      ctx.save()
      ctx.lineCap = 'round'
      ctx.strokeStyle = dark ? 'rgba(255,255,255,0.25)' : 'rgba(30,30,60,0.15)'
      ctx.lineWidth = Math.max(4, rowH * 0.08)
      ctx.beginPath()
      ctx.moveTo(lx, y0)
      ctx.lineTo(lx, lerp(y0, y1, clamp01(t / inSec)))
      ctx.stroke()
      const prog = activeFloat(cues, t, 0.35)
      ctx.strokeStyle = acc.solid
      ctx.beginPath()
      ctx.moveTo(lx, y0)
      ctx.lineTo(lx, y0 + (rowH * prog))
      ctx.stroke()
      ctx.restore()
    }
    items.forEach((text, i) => {
      const at = cues[i]
      const seen = t >= at
      const shownK = seen ? eBack((t - at) / inSec, 1.2) : preview ? eOut(t / inSec) : 0
      if (shownK <= 0.001) return
      const y = startY + rowH * (i + 0.5)
      const on = i === c && seen
      const doneRow = seen && i < c
      ctx.save()
      ctx.globalAlpha *= clamp01(shownK * 1.3) * (seen ? 1 : 0.38)
      const slide = seen ? (1 - clamp01((t - at) / inSec)) * S * 0.05 : 0
      ctx.translate(-slide, 0)
      const x0 = z.x
      const fs = Math.min(rowH * 0.4, S * 0.058)
      if (kind === 'steps') {
        const lx = x0 + rowH * 0.5
        const r = rowH * 0.3
        scaled(ctx, lx, y, on ? 1.12 : 1, () => {
          if (seen) badge(ctx, lx, y, r, String(i + 1), acc)
          else {
            ctx.fillStyle = dark ? 'rgba(255,255,255,0.12)' : '#ffffff'
            ctx.strokeStyle = dark ? 'rgba(255,255,255,0.4)' : 'rgba(30,30,60,0.25)'
            ctx.lineWidth = Math.max(2, r * 0.12)
            ctx.beginPath()
            ctx.arc(lx, y, r, 0, TAU)
            ctx.fill()
            ctx.stroke()
            setFont(ctx, r * 1.1, { family: 'sans', weight: 900 })
            ctx.textAlign = 'center'
            ctx.textBaseline = 'middle'
            ctx.fillStyle = sub
            ctx.fillText(String(i + 1), lx, y + r * 0.05)
          }
        })
        const tx = lx + rowH * 0.62
        if (on) {
          ctx.fillStyle = dark ? 'rgba(255,255,255,0.12)' : acc.soft
          ctx.fill(rrPath(tx - rowH * 0.18, y - rowH * 0.36, z.x + z.w - tx + rowH * 0.18, rowH * 0.72, rowH * 0.2))
        }
        const f2 = fitFont(ctx, text, fs * (on ? 1.08 : 1), z.x + z.w - tx - rowH * 0.2)
        setFont(ctx, f2, { family: 'sans', weight: on ? 900 : 800 })
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = on ? (dark ? '#ffffff' : acc.lo) : ink
        ctx.fillText(text, tx, y + f2 * 0.03)
      } else {
        // 一行一张卡
        const rx = x0
        const rw = z.w
        const rh = rowH * 0.8
        cardFill(ctx, rx, y - rh / 2, rw, rh, card, acc, 0.22, true)
        if (on) {
          ctx.strokeStyle = acc.solid
          ctx.lineWidth = Math.max(3, S * 0.006)
          ctx.stroke(rrPath(rx, y - rh / 2, rw, rh, rh * 0.22))
        }
        const lx = rx + rh * 0.55
        const r = rh * 0.26
        if (kind === 'check') {
          ctx.strokeStyle = acc.solid
          ctx.lineWidth = Math.max(2, r * 0.16)
          ctx.strokeRect(lx - r, y - r, r * 2, r * 2)
          const p = seen ? (t - at - 0.3) / 0.3 : 0
          if (p > 0) {
            ctx.lineWidth = Math.max(3, r * 0.3)
            ctx.lineCap = 'round'
            ctx.lineJoin = 'round'
            check(ctx, lx + r * 0.1, y - r * 0.1, r * 1.2, p)
          }
        } else if (kind === 'numbers') {
          text3d(ctx, String(i + 1).padStart(2, '0'), lx + r * 0.5, y, rh * 0.62, acc, 'center', 'sans', 1)
        } else {
          ctx.fillStyle = acc.solid
          ctx.beginPath()
          ctx.arc(lx, y, r * 0.5, 0, TAU)
          ctx.fill()
        }
        const tx = lx + rh * (kind === 'numbers' ? 0.85 : 0.55)
        const f2 = fitFont(ctx, text, fs, rx + rw - tx - rh * 0.3)
        setFont(ctx, f2, { family: 'sans', weight: 800 })
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = cardInk(card)
        ctx.globalAlpha *= doneRow && boolParam(v, 'dimDone', false) ? 0.55 : 1
        ctx.fillText(text, tx, y + f2 * 0.03)
      }
      ctx.restore()
    })
  })
}

// ── 对比 ──────────────────────────────────────────────────────────────

const paintCompare: Eb3Painter = (work, ctx, _box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const z = zoneOf(v, W, H, land)
  const life = lifeOf(item, v, timeOf(item))
  const { t, dur, inSec } = life
  const acc = accentOf(v)
  const { ink } = inkOf(v)
  const kind = wstr(v, 'kind', 'vs')
  const [pl, pr] = picts(v, tools.image, 2)
  const tags = [wstr(v, 'leftTag', 'Before'), wstr(v, 'rightTag', 'After')]
  const texts = [wstr(v, 'leftText', ''), wstr(v, 'rightText', '')]
  const winner = wstr(v, 'winner', 'right')
  const cues = cueTimes(v, 2, dur, false)
  const look = wstr(v, 'card', 'light')
  withLife(ctx, z, life, () => {
    const tagPill = (text: string, x: number, y: number, on: boolean, align: 'left' | 'right' | 'center'): void => {
      if (!text.trim()) return
      const fs = S * 0.032
      setFont(ctx, fs, { family: 'sans', weight: 900 })
      const w = ctx.measureText(text).width + fs * 1.3
      const h = fs * 1.7
      const px = align === 'left' ? x : align === 'right' ? x - w : x - w / 2
      ctx.fillStyle = on ? acc.solid : '#30333d'
      ctx.fill(rrPath(px, y - h / 2, w, h, h / 2))
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(text, px + w / 2, y + fs * 0.04)
    }
    if (kind === 'slider') {
      // 前后滑杆：一张框里左边 Before、右边 After，分界线从右往左扫过去
      const k = eBack(t / inSec, 1.1)
      const [w, h] = cardSize(z, pl ?? pr, 0.94, 0.94)
      const x = z.x + (z.w - w) / 2
      const y = z.y + (z.h - h) / 2
      const sweep = eInOut((t - cues[1]) / 1.1)
      const split = x + w * lerp(0.96, 0.5, sweep)
      ctx.save()
      ctx.globalAlpha *= clamp01(k * 1.4)
      scaled(ctx, x + w / 2, y + h / 2, clamp(k, 0.3, 1.1), () => {
        cardFill(ctx, x - S * 0.008, y - S * 0.008, w + S * 0.016, h + S * 0.016, 'light', acc, 0.07)
        ctx.save()
        ctx.clip(rrPath(x, y, w, h, Math.min(w, h) * 0.06))
        pictInto(ctx, pl, x, y, w, h, 0, tags[0], 'dark')
        ctx.beginPath()
        ctx.rect(split, y, x + w - split, h)
        ctx.clip()
        pictInto(ctx, pr, x, y, w, h, 0, tags[1], 'light')
        ctx.restore()
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(split - S * 0.004, y, S * 0.008, h)
        ctx.beginPath()
        ctx.arc(split, y + h / 2, S * 0.035, 0, TAU)
        ctx.fill()
        ctx.fillStyle = acc.solid
        setFont(ctx, S * 0.035, { family: 'sans', weight: 900 })
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('‹ ›', split, y + h / 2 + S * 0.002)
        tagPill(tags[0], x + S * 0.02, y + S * 0.045, false, 'left')
        if (sweep > 0.05) tagPill(tags[1], x + w - S * 0.02, y + S * 0.045, true, 'right')
      })
      ctx.restore()
      return
    }
    // vs / swap：左右两张卡
    const gap = z.w * 0.08
    const w = (z.w - gap) / 2
    const textH = texts.some(Boolean) ? S * 0.07 : 0
    const h = Math.min(z.h * 0.86 - textH, w * 1.12)
    const y = z.y + (z.h - h - textH) / 2
    const xs = [z.x, z.x + w + gap]
    const ps = [pl, pr]
    for (let side = 0; side < 2; side += 1) {
      const at = kind === 'swap' && side === 1 ? cues[1] : side === 0 ? cues[0] : cues[1]
      const k = eBack((t - at) / inSec, 1.3)
      if (k <= 0.001) continue
      const x = xs[side]
      const isWin = (winner === 'right' && side === 1) || (winner === 'left' && side === 0)
      const isLose = winner !== 'none' && !isWin
      const judge = clamp01((t - cues[1] - 0.6) / 0.4)
      ctx.save()
      ctx.globalAlpha *= clamp01(k * 1.4)
      const tilt = (side === 0 ? -1 : 1) * 0.035
      ctx.translate(x + w / 2, y + h / 2)
      ctx.rotate(tilt * (1 - judge * (isWin ? 1 : 0)))
      const s = clamp(k, 0.3, 1.12) * (isWin ? 1 + 0.05 * judge : 1)
      ctx.scale(s, s)
      ctx.translate(-(x + w / 2), -(y + h / 2))
      if (isLose && judge > 0) ctx.filter = `grayscale(${judge}) brightness(${1 - 0.15 * judge})`
      cardFill(ctx, x, y, w, h, look, acc, 0.08)
      pictInto(ctx, ps[side], x + w * 0.04, y + w * 0.04, w * 0.92, h - w * 0.08, Math.min(w, h) * 0.06, tags[side], 'dark')
      ctx.filter = 'none'
      tagPill(tags[side], x + w / 2, y, isWin && judge > 0, 'center')
      if (judge > 0 && winner !== 'none') {
        const r = S * 0.045
        const bx = x + w - r * 0.6
        const by = y + r * 0.6
        ctx.fillStyle = isWin ? acc.solid : '#e5484d'
        ctx.beginPath()
        ctx.arc(bx, by, r, 0, TAU)
        ctx.fill()
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = r * 0.24
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        if (isWin) check(ctx, bx, by, r * 0.85, judge)
        else cross(ctx, bx, by, r * 0.42, judge)
      }
      if (texts[side]) {
        const fs = fitFont(ctx, texts[side], S * 0.04, w)
        setFont(ctx, fs, { family: 'sans', weight: 900 })
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = isWin && judge > 0 ? acc.lo : ink
        ctx.fillText(texts[side], x + w / 2, y + h + textH * 0.6)
      }
      ctx.restore()
    }
    // VS 章
    const vk = eBack((t - cues[1] - 0.1) / 0.35, 1.8)
    if (vk > 0.01 && kind === 'vs') {
      const cx = z.x + w + gap / 2
      const cy = y + h / 2
      const r = Math.min(gap * 0.95, S * 0.07)
      scaled(ctx, cx, cy, clamp(vk, 0.2, 1.25), () => {
        ctx.fillStyle = '#16161c'
        ctx.beginPath()
        ctx.arc(cx, cy, r, 0, TAU)
        ctx.fill()
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = r * 0.12
        ctx.stroke()
        text3d(ctx, 'VS', cx, cy + r * 0.04, r * 0.85, acc, 'center', 'sans', 0.6)
      })
    } else if (kind === 'swap' && t >= cues[1]) {
      // 中间一道手绘箭头
      const cx = z.x + w + gap / 2
      const cy = y + h / 2
      ctx.save()
      ctx.strokeStyle = acc.solid
      ctx.lineWidth = Math.max(4, S * 0.008)
      ctx.lineCap = 'round'
      const p = eOut((t - cues[1]) / 0.35)
      ctx.beginPath()
      ctx.moveTo(cx - gap * 0.35, cy)
      ctx.lineTo(cx - gap * 0.35 + gap * 0.7 * p, cy)
      ctx.stroke()
      if (p > 0.95) {
        ctx.beginPath()
        ctx.moveTo(cx + gap * 0.15, cy - gap * 0.2)
        ctx.lineTo(cx + gap * 0.35, cy)
        ctx.lineTo(cx + gap * 0.15, cy + gap * 0.2)
        ctx.stroke()
      }
      ctx.restore()
    }
  })
}

// ── 大数字 ────────────────────────────────────────────────────────────

/** "1.5万" / "90%" 里的数字部分 */
function numberParts(raw: string): { pre: string; num: number; post: string; decimals: number } | null {
  const m = raw.match(/^(.*?)(-?\d+(?:\.\d+)?)(.*)$/)
  if (!m) return null
  return { pre: m[1], num: parseFloat(m[2]), post: m[3], decimals: (m[2].split('.')[1] ?? '').length }
}

const paintNumber: Eb3Painter = (work, ctx, _box, item, v) => {
  const { W, H, S, land } = frameOf(work)
  const z = zoneOf(v, W, H, land)
  const life = lifeOf(item, v, timeOf(item))
  const { t, dur, inSec } = life
  const acc = accentOf(v)
  const { ink, sub } = inkOf(v)
  const kind = wstr(v, 'kind', 'count')
  const value = wstr(v, 'value', '9')
  const unit = wstr(v, 'unit', '倍')
  const label = wstr(v, 'label', '')
  const cues = cueTimes(v, 2, dur, false)
  withLife(ctx, z, life, () => {
    const cx = z.x + z.w / 2
    const big = Math.min(z.h * 0.58, S * 0.38)
    const labelDraw = (y: number): void => {
      if (!label.trim()) return
      ctx.save()
      ctx.globalAlpha *= clamp01((t - inSec * 0.8) / 0.3)
      const fs = fitFont(ctx, label.replace(/\*\*/g, ''), S * 0.06, z.w * 0.94)
      drawMarkupLine(ctx, label, cx, y, fs, { style: 'marker', anim: 'none', family: 'sans', ink, acc, t: t - inSec, row: 0, inSec: 0.3 })
      ctx.restore()
    }
    if (kind === 'ratio') {
      // A → B：左边旧的（灰、划掉），右边新的（3D 强调色），中间手绘箭头
      const from = wstr(v, 'from', '3 小时')
      const kA = eBack(t / inSec, 1.2)
      const kB = eBack((t - cues[1]) / inSec, 1.6)
      // 竖着排：上面旧的（灰、小、被划掉），中间往下的箭头，下面新的 3D 大字
      const cyA = z.y + z.h * 0.16
      const cyB = z.y + z.h * 0.6
      const fsA = fitFont(ctx, from, big * 0.36, z.w * 0.8)
      const fsB = fitFont(ctx, value + unit, big * 0.78, z.w * 0.9)
      const xA = cx
      const xB = cx
      const cy = cyA
      if (kA > 0.01)
        scaled(ctx, xA, cy, clamp(kA, 0.3, 1.1), () => {
          setFont(ctx, fsA, { family: 'sans', weight: 900 })
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillStyle = sub
          ctx.fillText(from, xA, cy)
          const strike = eOut((t - cues[1] - 0.25) / 0.3)
          if (strike > 0) {
            const w = ctx.measureText(from).width
            ctx.strokeStyle = '#e5484d'
            ctx.lineWidth = Math.max(4, fsA * 0.1)
            ctx.lineCap = 'round'
            ctx.beginPath()
            ctx.moveTo(xA - w / 2 - fsA * 0.1, cy + fsA * 0.1)
            ctx.lineTo(xA - w / 2 - fsA * 0.1 + (w + fsA * 0.2) * strike, cy - fsA * 0.1)
            ctx.stroke()
          }
        })
      const ap = eOut((t - cues[1] + 0.2) / 0.35)
      if (ap > 0) {
        ctx.save()
        ctx.strokeStyle = acc.solid
        ctx.lineWidth = Math.max(5, S * 0.01)
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        const ay0 = cyA + fsA * 0.75
        const ay1 = cyB - fsB * 0.62
        ctx.beginPath()
        ctx.moveTo(cx, ay0)
        ctx.lineTo(cx, lerp(ay0, ay1, ap))
        ctx.stroke()
        if (ap > 0.95) {
          ctx.beginPath()
          ctx.moveTo(cx - S * 0.03, ay1 - S * 0.03)
          ctx.lineTo(cx, ay1)
          ctx.lineTo(cx + S * 0.03, ay1 - S * 0.03)
          ctx.stroke()
        }
        ctx.restore()
      }
      if (kB > 0.01)
        scaled(ctx, xB, cyB, clamp(kB, 0.2, 1.2), () => {
          text3d(ctx, value + unit, xB, cyB, fsB, acc, 'center', 'sans', 1.3)
        })
      labelDraw(z.y + z.h * 0.93)
      return
    }
    if (kind === 'ring') {
      const parts = numberParts(value)
      const pct = clamp((parts?.num ?? 0) / 100, 0, 1)
      const r = Math.min(z.h * 0.36, z.w * 0.3)
      const cy = z.y + z.h * 0.42
      const p = eInOut((t - cues[0]) / clamp(wnum(v, 'countSec', 1.2), 0.2, 5))
      ctx.save()
      ctx.lineCap = 'round'
      ctx.lineWidth = r * 0.2
      ctx.strokeStyle = 'rgba(30,30,60,0.12)'
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, TAU)
      ctx.stroke()
      const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r)
      g.addColorStop(0, acc.hi)
      g.addColorStop(1, acc.lo)
      ctx.strokeStyle = g
      ctx.beginPath()
      ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + TAU * pct * p)
      ctx.stroke()
      ctx.restore()
      const shown = parts ? `${parts.pre}${(parts.num * p).toFixed(parts.decimals)}${parts.post}` : value
      text3d(ctx, shown, cx, cy, fitFont(ctx, shown, r * 0.62, r * 1.5), acc, 'center', 'sans', 1)
      labelDraw(cy + r * 1.42)
      return
    }
    // count / stamp：数字滚上去（或盖章砸下来）+ 单位
    const parts = numberParts(value)
    const countSec = clamp(wnum(v, 'countSec', 1), 0.1, 5)
    const fromN = parseFloat(wstr(v, 'from', '0')) || 0
    let shown = value
    let s = 1
    if (kind === 'stamp') {
      const k = clamp01(t / 0.3)
      s = lerp(2, 1, eIn(k)) * (k >= 1 ? 1 + 0.05 * Math.exp(-(t - 0.3) * 14) * Math.cos((t - 0.3) * 50) : 1)
    } else if (parts) {
      const p = eOut(t / countSec)
      shown = `${parts.pre}${lerp(fromN, parts.num, p).toFixed(parts.decimals)}${parts.post}`
      s = eBack(t / inSec, 1.4)
    }
    const cy = z.y + z.h * (label ? 0.4 : 0.5)
    setFont(ctx, big, { family: 'sans', weight: 900 })
    const nw = ctx.measureText(value).width
    const us = big * 0.36
    setFont(ctx, us, { family: 'sans', weight: 900 })
    const uw = unit ? ctx.measureText(unit).width + us * 0.2 : 0
    const scaleFit = Math.min(1, (z.w * 0.92) / (nw + uw))
    const total = (nw + uw) * scaleFit
    const nx = cx - total / 2 + (nw * scaleFit) / 2
    if (s > 0.01 && (kind !== 'stamp' || t > 0))
      scaled(ctx, cx, cy, clamp(s, 0.2, 2.2), () => {
        ctx.save()
        ctx.globalAlpha *= clamp01(t / 0.12)
        text3d(ctx, shown, nx, cy, big * scaleFit, acc, 'center', 'sans', 1.6)
        if (unit) {
          setFont(ctx, us * scaleFit, { family: 'sans', weight: 900 })
          ctx.textAlign = 'left'
          ctx.textBaseline = 'middle'
          ctx.fillStyle = ink
          ctx.fillText(unit, cx - total / 2 + nw * scaleFit + us * 0.2 * scaleFit, cy + big * scaleFit * 0.22)
        }
        ctx.restore()
      })
    // 盖章后的冲击线 / 数完的闪光
    const done = kind === 'stamp' ? t - 0.3 : t - countSec
    if (done > 0 && done < 0.5) {
      ctx.save()
      ctx.globalAlpha *= 1 - done / 0.5
      ctx.fillStyle = acc.solid
      sparkle(ctx, cx + total * 0.55, cy - big * 0.45, S * 0.035 * eBack(done / 0.25))
      sparkle(ctx, cx - total * 0.55, cy - big * 0.3, S * 0.022 * eBack(done / 0.3))
      ctx.restore()
    }
    labelDraw(cy + big * 0.72)
  })
}

// ── 图表 ──────────────────────────────────────────────────────────────

const paintChart: Eb3Painter = (work, ctx, _box, item, v) => {
  const { W, H, S, land } = frameOf(work)
  const z = zoneOf(v, W, H, land)
  const life = lifeOf(item, v, timeOf(item))
  const { t, dur, inSec } = life
  const acc = accentOf(v)
  const { ink, sub, dark } = inkOf(v)
  const kind = wstr(v, 'kind', 'bar')
  const rows = pipes(wstr(v, 'items', '')).slice(0, 6).map(pairOf)
  const n = rows.length
  if (!n) return
  const vals = rows.map(([, val]) => parseFloat(val) || 0)
  const max = Math.max(1e-6, wnum(v, 'max', 0) > 0 ? wnum(v, 'max', 0) : Math.max(...vals))
  const unit = wstr(v, 'unit', '')
  const hi = Math.round(wnum(v, 'highlight', 0))
  const cues = cueTimes(v, n, dur, true)
  const growSec = clamp(wnum(v, 'growSec', 0.6), 0.1, 3)
  withLife(ctx, z, life, () => {
    // 整张图表卡先弹进来，柱子再一根根长
    const pk = eBack(t / inSec, 1.1)
    if (pk <= 0.001) return
    ctx.globalAlpha *= clamp01(pk * 1.4)
    ctx.translate(z.x + z.w / 2, z.y + z.h / 2)
    ctx.scale(clamp(pk, 0.3, 1.06), clamp(pk, 0.3, 1.06))
    ctx.translate(-(z.x + z.w / 2), -(z.y + z.h / 2))
    const card = wstr(v, 'card', 'light')
    cardFill(ctx, z.x, z.y, z.w, z.h, card, acc, 0.06, true)
    const pad = z.w * 0.07
    const ix = z.x + pad
    const iy = z.y + pad * 0.9
    const iw = z.w - pad * 2
    const ih = z.h - pad * 1.8
    const cInk = card === 'dark' ? '#ffffff' : ink
    const cSub = card === 'dark' ? 'rgba(255,255,255,0.6)' : sub
    const barCol = (i: number, y0 = iy, y1 = iy + ih): string | CanvasGradient => {
      const on = hi > 0 ? i === hi - 1 : i === n - 1
      if (!on) return card === 'dark' ? 'rgba(255,255,255,0.28)' : dark ? '#7e8aa8' : '#c4c7d6'
      const g = ctx.createLinearGradient(0, y0, 0, y1)
      g.addColorStop(0, acc.hi)
      g.addColorStop(1, acc.lo)
      return g
    }
    const valText = (i: number, p: number): string => {
      const raw = rows[i][1]
      const parts = numberParts(raw)
      return parts ? `${parts.pre}${(parts.num * p).toFixed(parts.decimals)}${parts.post}${unit}` : raw
    }
    if (kind === 'hbar') {
      const rowH = ih / n
      const labW = iw * 0.28
      rows.forEach(([lab], i) => {
        const p = eOut((t - cues[i]) / growSec)
        const y = iy + rowH * (i + 0.5)
        const fs = fitFont(ctx, lab, Math.min(rowH * 0.36, S * 0.052), labW * 0.95, 'sans', 800)
        setFont(ctx, fs, { family: 'sans', weight: 800 })
        ctx.textAlign = 'right'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = cInk
        ctx.globalAlpha = clamp01((t - cues[i]) / 0.2 + 0.3)
        ctx.fillText(lab, ix + labW * 0.95, y)
        ctx.globalAlpha = 1
        const bw = (iw - labW - iw * 0.2) * (vals[i] / max) * p
        const bh = rowH * 0.52
        if (p <= 0.001) return
        ctx.fillStyle = barCol(i, y - bh / 2, y + bh / 2)
        ctx.fill(rrPath(ix + labW, y - bh / 2, Math.max(bh * 0.3, bw), bh, bh * 0.3))
        if (p > 0.02) {
          setFont(ctx, fs, { family: 'sans', weight: 900 })
          ctx.textAlign = 'left'
          ctx.fillStyle = cInk
          ctx.fillText(valText(i, p), ix + labW + bw + fs * 0.4, y)
        }
      })
      return
    }
    // 底部标签
    const labH = S * 0.06
    const plotH = ih - labH
    const colW = iw / n
    if (kind === 'line') {
      const pts = vals.map((val, i) => [ix + colW * (i + 0.5), iy + plotH * (1 - (val / max) * 0.88)] as [number, number])
      const prog = activeFloat(cues, t, growSec)
      ctx.save()
      ctx.strokeStyle = acc.solid
      ctx.lineWidth = Math.max(4, S * 0.008)
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.beginPath()
      ctx.moveTo(pts[0][0], pts[0][1])
      for (let i = 1; i < n; i += 1) {
        const q = clamp01(prog - (i - 1))
        if (q <= 0) break
        ctx.lineTo(lerp(pts[i - 1][0], pts[i][0], q), lerp(pts[i - 1][1], pts[i][1], q))
      }
      ctx.stroke()
      ctx.restore()
      pts.forEach(([x, y], i) => {
        const k = eBack((t - cues[i]) / 0.35, 1.6)
        if (k <= 0.01) return
        scaled(ctx, x, y, clamp(k, 0.2, 1.2), () => {
          ctx.fillStyle = '#ffffff'
          ctx.beginPath()
          ctx.arc(x, y, S * 0.016, 0, TAU)
          ctx.fill()
          ctx.strokeStyle = acc.solid
          ctx.lineWidth = S * 0.007
          ctx.stroke()
          setFont(ctx, S * 0.034, { family: 'sans', weight: 900 })
          ctx.textAlign = 'center'
          ctx.textBaseline = 'bottom'
          ctx.fillStyle = cInk
          ctx.fillText(valText(i, 1), x, y - S * 0.025)
        })
      })
    } else {
      rows.forEach((_, i) => {
        const p = eBack((t - cues[i]) / growSec, 0.6)
        const bh = plotH * 0.84 * (vals[i] / max) * clamp(p, 0, 1.05)
        const bw = colW * 0.56
        const x = ix + colW * (i + 0.5) - bw / 2
        const y = iy + plotH - bh
        if (p > 0.005) {
          ctx.fillStyle = barCol(i, y, y + bh)
          ctx.fill(rrPath(x, y, bw, Math.max(1, bh), Math.min(bw * 0.18, bh / 2)))
          setFont(ctx, fitFont(ctx, valText(i, clamp01(p)), S * 0.04, colW * 0.96), { family: 'sans', weight: 900 })
          ctx.textAlign = 'center'
          ctx.textBaseline = 'bottom'
          ctx.fillStyle = cInk
          ctx.fillText(valText(i, clamp01(p)), x + bw / 2, y - S * 0.008)
        }
      })
    }
    // 底线 + 标签
    ctx.strokeStyle = cSub
    ctx.lineWidth = Math.max(1.5, S * 0.002)
    ctx.beginPath()
    ctx.moveTo(ix, iy + plotH)
    ctx.lineTo(ix + iw, iy + plotH)
    ctx.stroke()
    rows.forEach(([lab], i) => {
      const fs = fitFont(ctx, lab, S * 0.034, colW * 0.95, 'sans', 800)
      setFont(ctx, fs, { family: 'sans', weight: 800 })
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = cInk
      ctx.fillText(lab, ix + colW * (i + 0.5), iy + plotH + labH * 0.55)
    })
  })
}

// ── 时间轴 ────────────────────────────────────────────────────────────

const paintTimeline: Eb3Painter = (work, ctx, _box, item, v) => {
  const { W, H, S, land } = frameOf(work)
  const z = zoneOf(v, W, H, land)
  const life = lifeOf(item, v, timeOf(item))
  const { t, dur, inSec } = life
  const acc = accentOf(v)
  const { ink, sub, dark } = inkOf(v)
  const rows = pipes(wstr(v, 'items', '')).slice(0, 6).map(pairOf)
  const n = rows.length
  if (!n) return
  const cues = cueTimes(v, n, dur, false)
  const c = cueIndex(cues, t)
  const prog = activeFloat(cues, t, 0.45)
  const horizontal = wstr(v, 'layout', 'vertical') === 'horizontal'
  const card = wstr(v, 'card', 'light')
  withLife(ctx, z, life, () => {
    ctx.save()
    ctx.lineCap = 'round'
    const nodes = rows.map((_, i) =>
      horizontal
        ? ([z.x + z.w * ((i + 0.5) / n), z.y + z.h * 0.32] as [number, number])
        : ([z.x + z.w * 0.2, z.y + z.h * ((i + 0.5) / n)] as [number, number])
    )
    // 底线（灰）+ 走到哪（强调色）
    const [x0, y0] = nodes[0]
    const [x1, y1] = nodes[n - 1]
    const reveal = eOut(t / inSec)
    ctx.strokeStyle = dark ? 'rgba(255,255,255,0.25)' : 'rgba(30,30,60,0.15)'
    ctx.lineWidth = Math.max(5, S * 0.009)
    ctx.beginPath()
    ctx.moveTo(x0, y0)
    ctx.lineTo(lerp(x0, x1, reveal), lerp(y0, y1, reveal))
    ctx.stroke()
    const f = n > 1 ? clamp01(prog / (n - 1)) : 1
    ctx.strokeStyle = acc.solid
    ctx.beginPath()
    ctx.moveTo(x0, y0)
    ctx.lineTo(lerp(x0, x1, f), lerp(y0, y1, f))
    ctx.stroke()
    ctx.restore()
    rows.forEach(([date, text], i) => {
      const [nx, ny] = nodes[i]
      const seen = t >= cues[i]
      const on = seen && i === c
      const k = seen ? eBack((t - cues[i]) / 0.4, 1.6) : 0
      // 节点
      const r = S * 0.022
      ctx.save()
      ctx.fillStyle = seen ? acc.solid : dark ? 'rgba(255,255,255,0.35)' : '#c9cbd8'
      ctx.beginPath()
      ctx.arc(nx, ny, r * (seen ? clamp(k, 0.5, 1.3) : 0.75), 0, TAU)
      ctx.fill()
      if (on) {
        ctx.strokeStyle = acc.solid
        ctx.globalAlpha *= 0.5 + 0.5 * Math.sin(t * 6)
        ctx.lineWidth = S * 0.004
        ctx.beginPath()
        ctx.arc(nx, ny, r * 1.9, 0, TAU)
        ctx.stroke()
      }
      ctx.restore()
      // 日期 + 卡片
      const alpha = seen ? clamp01(k * 1.3) : boolParam(v, 'preview', true) ? 0.35 * reveal : 0
      if (alpha <= 0.01) return
      ctx.save()
      ctx.globalAlpha *= alpha
      if (horizontal) {
        const cw = (z.w / n) * 0.92
        setFont(ctx, fitFont(ctx, date, S * 0.04, cw), { family: 'sans', weight: 900 })
        ctx.textAlign = 'center'
        ctx.textBaseline = 'bottom'
        ctx.fillStyle = on ? acc.lo : ink
        ctx.fillText(date, nx, ny - r * 1.6)
        if (text) {
          const ch = z.h * 0.42
          const cy = ny + r * 2 + ch / 2
          scaled(ctx, nx, cy, seen ? clamp(k, 0.4, 1.08) : 1, () => {
            cardFill(ctx, nx - cw / 2, cy - ch / 2, cw, ch, on ? 'outline' : card, acc, 0.12, true)
            const fs = Math.min(S * 0.034, ch * 0.22)
            ctx.fillStyle = cardInk(card)
            setFont(ctx, fs, { family: 'sans', weight: 800 })
            ctx.textAlign = 'center'
            ctx.textBaseline = 'middle'
            const words = Array.from(text)
            const per = Math.max(1, Math.floor((cw * 0.86) / fs))
            const lines: string[] = []
            for (let p = 0; p < words.length && lines.length < 3; p += per) lines.push(words.slice(p, p + per).join(''))
            lines.forEach((ln, li) => ctx.fillText(ln, nx, cy + (li - (lines.length - 1) / 2) * fs * 1.3))
          })
        }
      } else {
        const rowH = z.h / n
        const lx = nx + r * 2.2
        const dateW = z.w * 0.26
        setFont(ctx, fitFont(ctx, date, Math.min(rowH * 0.34, S * 0.045), dateW), { family: 'sans', weight: 900 })
        ctx.textAlign = 'right'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = on ? acc.lo : sub
        ctx.fillText(date, nx - r * 1.8, ny)
        if (text) {
          const cw = z.x + z.w - lx
          const ch = rowH * 0.74
          scaled(ctx, lx, ny, seen ? clamp(k, 0.4, 1.08) : 1, () => {
            cardFill(ctx, lx, ny - ch / 2, cw, ch, on ? 'outline' : card, acc, 0.2, true)
            const fs = fitFont(ctx, text, Math.min(ch * 0.36, S * 0.044), cw * 0.9, 'sans', on ? 900 : 800)
            setFont(ctx, fs, { family: 'sans', weight: on ? 900 : 800 })
            ctx.textAlign = 'left'
            ctx.textBaseline = 'middle'
            ctx.fillStyle = on && card !== 'dark' ? acc.lo : cardInk(card)
            ctx.fillText(text, lx + cw * 0.05, ny + fs * 0.04)
          })
        }
      }
      ctx.restore()
    })
  })
}

// ── 金句 / 重点 ───────────────────────────────────────────────────────

const paintQuote: Eb3Painter = (work, ctx, _box, item, v) => {
  const { W, H, S, land } = frameOf(work)
  const z = zoneOf(v, W, H, land)
  const life = lifeOf(item, v, timeOf(item))
  const { t, inSec } = life
  const acc = accentOf(v)
  const { ink } = inkOf(v)
  const kind = wstr(v, 'kind', 'card')
  const text = wstr(v, 'text', '').trim()
  if (!text) return
  const author = wstr(v, 'author', '').trim()
  const anim = wstr(v, 'anim', 'pop')
  withLife(ctx, z, life, () => {
    const cx = z.x + z.w / 2
    const cy = z.y + z.h / 2
    const k = kind === 'sticky' ? eSpring(t / (inSec * 1.3), 6) : eBack(t / inSec, 1.3)
    const titleAnim = anim === 'type' ? 'type' : anim === 'none' ? 'none' : 'pop'
    const body = (box: Box, inkC: string, size0: number): void => {
      drawTitleBlock(ctx, text, box.x + box.w / 2, box.y + box.h / 2 - (author ? size0 * 0.35 : 0), size0, box.w * 0.88, {
        style: wstr(v, 'titleStyle', kind === 'banner' ? 'marker' : '3d'),
        anim: titleAnim,
        family: wstr(v, 'font', 'sans'),
        ink: inkC,
        acc,
        t: t - inSec * 0.5,
        inSec: 0.35
      })
      if (author) {
        ctx.save()
        ctx.globalAlpha *= clamp01((t - inSec - 0.3) / 0.3)
        setFont(ctx, size0 * 0.42, { family: 'sans', weight: 700 })
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = inkC === '#ffffff' ? 'rgba(255,255,255,0.7)' : 'rgba(30,30,50,0.6)'
        ctx.fillText(`— ${author}`, box.x + box.w / 2, box.y + box.h * 0.82, box.w * 0.86)
        ctx.restore()
      }
    }
    const lines = text.split('|').length
    const size = Math.min(z.h / (lines * 1.7 + (author ? 1 : 0.4)), S * 0.125)
    if (kind === 'quote') {
      // 大引号 + 字（不垫卡）
      ctx.save()
      ctx.globalAlpha *= clamp01(k * 1.4)
      text3d(ctx, '“', z.x + z.w * 0.08, z.y + z.h * 0.12, S * 0.2, acc, 'center', 'serif', 1)
      ctx.restore()
      body({ x: z.x, y: z.y + z.h * 0.08, w: z.w, h: z.h * 0.86 }, ink, size)
      ctx.save()
      ctx.globalAlpha *= clamp01((t - inSec) / 0.3)
      text3d(ctx, '”', z.x + z.w * 0.92, z.y + z.h * 0.86, S * 0.2, acc, 'center', 'serif', 1)
      ctx.restore()
      return
    }
    if (kind === 'banner') {
      // 黑横幅斜着一条贯穿，白字
      const bh = Math.min(z.h * 0.5, size * lines * 1.6 + size)
      const p = eOut(t / inSec)
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(-0.05)
      ctx.beginPath()
      ctx.rect(-W, -bh / 2, (W + z.w / 2 + W * 0.2) * p * 2, bh)
      ctx.clip()
      ctx.fillStyle = '#16161c'
      ctx.fillRect(-W, -bh / 2, W * 2, bh)
      ctx.fillStyle = acc.solid
      ctx.fillRect(-W, -bh / 2, W * 2, bh * 0.06)
      ctx.fillRect(-W, bh / 2 - bh * 0.06, W * 2, bh * 0.06)
      ctx.restore()
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(-0.05)
      ctx.translate(-cx, -cy)
      body({ x: z.x, y: cy - bh / 2, w: z.w, h: bh }, '#ffffff', size)
      ctx.restore()
      return
    }
    if (k <= 0.001) return
    const look = kind === 'sticky' ? 'sticky' : wstr(v, 'card', 'light')
    const bw = kind === 'sticky' ? Math.min(z.w * 0.82, z.h * 1.2) : z.w
    const bh = kind === 'sticky' ? Math.min(z.h * 0.92, bw * 0.78) : Math.min(z.h, size * lines * 1.5 + size * (author ? 2.4 : 1.4))
    const bx = cx - bw / 2
    const by = cy - bh / 2
    ctx.save()
    ctx.globalAlpha *= clamp01(k * 1.4)
    ctx.translate(cx, cy)
    ctx.rotate(kind === 'sticky' ? -0.035 + (1 - clamp01(k)) * 0.3 : 0)
    const s = kind === 'sticky' ? lerp(1.3, 1, clamp01(k)) : clamp(k, 0.3, 1.1)
    ctx.scale(s, s)
    ctx.translate(-cx, -cy)
    if (kind === 'bubble') {
      // 对话泡：尾巴朝下（指向人物窗里的人）
      cardFill(ctx, bx, by, bw, bh * 0.86, look, acc, 0.16, true)
      ctx.fillStyle = look === 'dark' ? '#1b1e26' : '#fbfbfe'
      ctx.beginPath()
      ctx.moveTo(cx - bw * 0.06, by + bh * 0.86 - 1)
      ctx.lineTo(cx + bw * 0.02, by + bh)
      ctx.lineTo(cx + bw * 0.08, by + bh * 0.86 - 1)
      ctx.closePath()
      ctx.fill()
      body({ x: bx, y: by, w: bw, h: bh * 0.86 }, cardInk(look), size)
    } else {
      cardFill(ctx, bx, by, bw, bh, look, acc, kind === 'sticky' ? 0.02 : 0.1, true)
      if (kind === 'card') {
        ctx.fillStyle = acc.solid
        ctx.fillRect(bx, by + bh * 0.2, Math.max(4, S * 0.01), bh * 0.6)
      }
      body({ x: bx, y: by, w: bw, h: bh }, cardInk(look), size)
    }
    ctx.restore()
  })
}

// ── 问答 ──────────────────────────────────────────────────────────────

const paintChat: Eb3Painter = (work, ctx, _box, item, v) => {
  const { W, H, S, land } = frameOf(work)
  const z = zoneOf(v, W, H, land)
  const life = lifeOf(item, v, timeOf(item))
  const { t, dur } = life
  const acc = accentOf(v)
  const msgs = pipes(wstr(v, 'items', '')).slice(0, 6).map((raw) => {
    const m = raw.match(/^\s*([QAqa问答我你])\s*[:：]\s*(.+)$/)
    const who = m ? m[1].toUpperCase() : 'Q'
    return { right: who === 'A' || who === '答' || who === '我', text: m ? m[2] : raw }
  })
  const n = msgs.length
  if (!n) return
  const cues = cueTimes(v, n, dur, false)
  const typing = clamp(wnum(v, 'typing', 0.45), 0, 2)
  withLife(ctx, z, life, () => {
    ctx.save()
    ctx.beginPath()
    ctx.rect(z.x - S * 0.02, z.y, z.w + S * 0.04, z.h)
    ctx.clip()
    const fs = S * 0.05
    const maxBW = z.w * 0.78
    // 每条气泡的尺寸（折行）
    const shapes = msgs.map((m) => {
      setFont(ctx, fs, { family: 'sans', weight: 700 })
      const chars = Array.from(m.text)
      const lines: string[] = []
      let cur = ''
      for (const ch of chars) {
        // 标点不放到行首（「？」单独掉到下一行很难看）：宁可这一行稍微超一点
        if (ctx.measureText(cur + ch).width > maxBW - fs * 1.4 && cur && !/[，。、？！：；,.?!:;）)」』]/.test(ch)) {
          lines.push(cur)
          cur = ch
        } else cur += ch
      }
      if (cur) lines.push(cur)
      const w = Math.min(maxBW + fs, Math.max(...lines.map((l) => ctx.measureText(l).width)) + fs * 1.4)
      return { lines, w, h: lines.length * fs * 1.35 + fs * 0.9 }
    })
    // 从下往上排：最新的一条离内容区底部留一截（下面紧挨着字幕带），旧的往上推
    const gap = fs * 0.5
    let visible = 0
    for (let i = 0; i < n; i += 1) if (t >= cues[i] - typing) visible = i + 1
    let y = z.y + z.h - fs * 0.9
    for (let i = visible - 1; i >= 0; i -= 1) {
      const m = msgs[i]
      const sh = shapes[i]
      const isTyping = t < cues[i]
      const h = isTyping ? fs * 1.8 : sh.h
      const w = isTyping ? fs * 3.2 : sh.w
      // 气泡弹出的用时 = 「入场时长」（默认 0.3 秒，和原来写死的一样）（参数体检 12-01）
      const k = isTyping ? eOut((t - (cues[i] - typing)) / 0.2) : eBack((t - cues[i]) / life.inSec, 1.4)
      y -= h
      const x = m.right ? z.x + z.w - w : z.x + fs * 1.6
      ctx.save()
      ctx.globalAlpha *= clamp01(k * 1.5)
      scaled(ctx, m.right ? x + w : x, y + h, clamp(k, 0.3, 1.08), () => {
        // 头像点
        if (!m.right) {
          ctx.fillStyle = '#30333d'
          ctx.beginPath()
          ctx.arc(z.x + fs * 0.65, y + h - fs * 0.65, fs * 0.6, 0, TAU)
          ctx.fill()
          setFont(ctx, fs * 0.7, { family: 'sans', weight: 900 })
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillStyle = '#ffffff'
          ctx.fillText('?', z.x + fs * 0.65, y + h - fs * 0.62)
        }
        ctx.shadowColor = 'rgba(20,20,40,0.15)'
        ctx.shadowBlur = fs * 0.4
        ctx.shadowOffsetY = fs * 0.1
        if (m.right) {
          const g = ctx.createLinearGradient(x, y, x, y + h)
          g.addColorStop(0, acc.hi)
          g.addColorStop(1, acc.lo)
          ctx.fillStyle = g
        } else ctx.fillStyle = '#ffffff'
        ctx.fill(rrPath(x, y, w, h, fs * 0.7))
        ctx.shadowColor = 'transparent'
        if (isTyping) {
          for (let d = 0; d < 3; d += 1) {
            const up = Math.sin(t * 9 - d * 0.9) * fs * 0.12
            ctx.fillStyle = m.right ? 'rgba(255,255,255,0.9)' : '#9a9db0'
            ctx.beginPath()
            ctx.arc(x + w / 2 + (d - 1) * fs * 0.7, y + h / 2 + up, fs * 0.17, 0, TAU)
            ctx.fill()
          }
        } else {
          setFont(ctx, fs, { family: 'sans', weight: 700 })
          ctx.textAlign = 'left'
          ctx.textBaseline = 'middle'
          ctx.fillStyle = m.right ? '#ffffff' : '#16161c'
          sh.lines.forEach((ln, li) => ctx.fillText(ln, x + fs * 0.7, y + fs * 0.45 + fs * 1.35 * (li + 0.5)))
        }
      })
      ctx.restore()
      y -= gap
    }
    ctx.restore()
  })
}

// ── 设备框 ────────────────────────────────────────────────────────────

const paintDevice: Eb3Painter = (work, ctx, _box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const z = zoneOf(v, W, H, land)
  const life = lifeOf(item, v, timeOf(item))
  const { t, dur, inSec } = life
  const acc = accentOf(v)
  const kind = wstr(v, 'kind', 'browser')
  const [pict] = picts(v, tools.image, 1)
  const title = wstr(v, 'title', '')
  const k = eBack(t / inSec, 1.2)
  if (k <= 0.001) return
  withLife(ctx, z, life, () => {
    // 外框尺寸
    let fw: number
    let fh: number
    if (kind === 'phone') {
      fh = z.h * 0.98
      fw = Math.min(z.w * 0.5, fh * 0.5)
    } else if (kind === 'laptop') {
      fw = Math.min(z.w, z.h * 1.7)
      fh = fw / 1.7
    } else {
      fw = Math.min(z.w, z.h * 1.5)
      fh = Math.min(z.h * 0.96, fw / 1.32)
    }
    const fx = z.x + (z.w - fw) / 2
    const fy = z.y + (z.h - fh) / 2
    // 屏幕区
    let sx = fx
    let sy = fy
    let sw = fw
    let sh = fh
    ctx.save()
    ctx.globalAlpha *= clamp01(k * 1.4)
    scaled(ctx, fx + fw / 2, fy + fh / 2 + (1 - clamp01(k)) * S * 0.03, clamp(k, 0.3, 1.1), () => {
      ctx.save()
      ctx.shadowColor = 'rgba(20,20,40,0.3)'
      ctx.shadowBlur = S * 0.04
      ctx.shadowOffsetY = S * 0.014
      if (kind === 'phone') {
        ctx.fillStyle = '#16171c'
        ctx.fill(rrPath(fx, fy, fw, fh, fw * 0.15))
        sx = fx + fw * 0.045
        sy = fy + fw * 0.06
        sw = fw * 0.91
        sh = fh - fw * 0.12
      } else if (kind === 'laptop') {
        ctx.fillStyle = '#2a2c33'
        ctx.fill(rrPath(fx + fw * 0.08, fy, fw * 0.84, fh * 0.9, fw * 0.02))
        ctx.fillStyle = '#c9ccd6'
        ctx.fill(rrPath(fx, fy + fh * 0.9, fw, fh * 0.07, fh * 0.03))
        sx = fx + fw * 0.1
        sy = fy + fw * 0.02
        sw = fw * 0.8
        sh = fh * 0.9 - fw * 0.04
      } else {
        ctx.fillStyle = '#ffffff'
        ctx.fill(rrPath(fx, fy, fw, fh, S * 0.02))
        const barH = S * 0.055
        sy = fy + barH
        sh = fh - barH
      }
      ctx.restore()
      if (kind === 'browser' || kind === 'app') {
        const barH = S * 0.055
        ctx.fillStyle = kind === 'app' ? '#2b2e38' : '#eceef4'
        ctx.fill(rrPath(fx, fy, fw, barH + S * 0.02, S * 0.02))
          ;['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => {
            ctx.fillStyle = col
            ctx.beginPath()
            ctx.arc(fx + S * 0.03 + i * S * 0.028, fy + barH / 2, S * 0.009, 0, TAU)
            ctx.fill()
          })
        if (title) {
          if (kind === 'browser') {
            ctx.fillStyle = '#ffffff'
            ctx.fill(rrPath(fx + S * 0.12, fy + barH * 0.2, fw - S * 0.15, barH * 0.6, barH * 0.3))
          }
          setFont(ctx, barH * 0.36, { family: 'sans', weight: 700 })
          ctx.textAlign = kind === 'browser' ? 'left' : 'center'
          ctx.textBaseline = 'middle'
          ctx.fillStyle = kind === 'app' ? '#ffffff' : '#5a5e6e'
          ctx.fillText(title, kind === 'browser' ? fx + S * 0.14 : fx + fw / 2, fy + barH / 2 + barH * 0.02, fw - S * 0.2)
        }
      }
      // 截图（宽铺满屏幕，长图按 scroll 往下滚）
      ctx.save()
      ctx.clip(rrPath(sx, sy, sw, sh, kind === 'phone' ? fw * 0.1 : 0))
      if (pict) {
        const s = sw / pict.iw
        const dh = pict.ih * s
        const scroll = clamp01(wnum(v, 'scroll', 0))
        const over = Math.max(0, dh - sh)
        const sp = scroll > 0 ? eInOut((t - inSec) / Math.max(0.5, dur - inSec - 0.6)) * scroll : 0
        if (dh >= sh) ctx.drawImage(pict.img, sx, sy - over * sp, sw, dh)
        else {
          const s2 = Math.max(sw / pict.iw, sh / pict.ih)
          ctx.drawImage(pict.img, sx + (sw - pict.iw * s2) / 2, sy + (sh - pict.ih * s2) / 2, pict.iw * s2, pict.ih * s2)
        }
      } else {
        const g = ctx.createLinearGradient(sx, sy, sx, sy + sh)
        g.addColorStop(0, '#f3f4f8')
        g.addColorStop(1, '#e3e5ee')
        ctx.fillStyle = g
        ctx.fillRect(sx, sy, sw, sh)
        // 示意的界面块
        ctx.fillStyle = '#d4d7e2'
        for (let i = 0; i < 4; i += 1) ctx.fill(rrPath(sx + sw * 0.08, sy + sh * (0.12 + i * 0.2), sw * (0.84 - (i % 2) * 0.3), sh * 0.1, sh * 0.03))
      }
      ctx.restore()
      // 框出重点（focus = "x,y,w,h@秒"，屏幕坐标 0..1）
      const fm = wstr(v, 'focus', '').match(/^\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:@\s*([\d.]+))?/)
      if (fm) {
        const at = fm[5] ? parseFloat(fm[5]) : inSec + 0.4
        const p = eOut((t - at) / 0.4)
        if (p > 0) {
          const rx = sx + parseFloat(fm[1]) * sw
          const ry = sy + parseFloat(fm[2]) * sh
          const rw = parseFloat(fm[3]) * sw
          const rh = parseFloat(fm[4]) * sh
          ctx.save()
          // 外面压暗
          ctx.beginPath()
          ctx.rect(sx, sy, sw, sh)
          ctx.rect(rx, ry, rw, rh)
          ctx.fillStyle = `rgba(10,10,25,${0.35 * p})`
          ctx.fill('evenodd')
          ctx.strokeStyle = acc.solid
          ctx.lineWidth = Math.max(4, S * 0.007)
          const g = S * 0.01 * (1 - p)
          ctx.stroke(rrPath(rx - g, ry - g, rw + g * 2, rh + g * 2, S * 0.01))
          ctx.restore()
        }
      }
      // 鼠标点击（clicks = "x,y@秒|x,y@秒"，屏幕坐标 0..1）
      const clicks = wstr(v, 'clicks', '')
        .split('|')
        .map((s) => s.match(/^\s*([\d.]+)\s*,\s*([\d.]+)\s*@\s*([\d.]+)/))
        .filter((m): m is RegExpMatchArray => Boolean(m))
        .map((m) => ({ x: sx + parseFloat(m[1]) * sw, y: sy + parseFloat(m[2]) * sh, at: parseFloat(m[3]) }))
      if (clicks.length && t > inSec * 0.6) {
        let px = sx + sw * 0.85
        let py = sy + sh * 0.9
        for (let i = 0; i < clicks.length; i += 1) {
          const c = clicks[i]
          const prevX = i ? clicks[i - 1].x : sx + sw * 0.85
          const prevY = i ? clicks[i - 1].y : sy + sh * 0.9
          const startMove = Math.max(i ? clicks[i - 1].at + 0.15 : inSec * 0.6, c.at - 0.6)
          if (t >= startMove) {
            const m = eInOut((t - startMove) / Math.max(0.1, c.at - startMove))
            px = lerp(prevX, c.x, m)
            py = lerp(prevY, c.y, m)
          }
          if (t >= c.at) {
            const u = (t - c.at) / 0.45
            if (u < 1) {
              ctx.save()
              ctx.strokeStyle = acc.solid
              ctx.globalAlpha *= 1 - u
              ctx.lineWidth = S * 0.005
              ctx.beginPath()
              ctx.arc(c.x, c.y, S * (0.012 + u * 0.05), 0, TAU)
              ctx.stroke()
              ctx.restore()
            }
          }
        }
        // 箭头
        const s = S * 0.05
        ctx.save()
        ctx.translate(px, py)
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.lineTo(0, s)
        ctx.lineTo(s * 0.27, s * 0.76)
        ctx.lineTo(s * 0.46, s * 1.12)
        ctx.lineTo(s * 0.6, s * 1.05)
        ctx.lineTo(s * 0.42, s * 0.7)
        ctx.lineTo(s * 0.74, s * 0.7)
        ctx.closePath()
        ctx.fillStyle = '#ffffff'
        ctx.shadowColor = 'rgba(0,0,0,0.3)'
        ctx.shadowBlur = s * 0.2
        ctx.fill()
        ctx.shadowColor = 'transparent'
        ctx.strokeStyle = '#111111'
        ctx.lineWidth = Math.max(2, s * 0.07)
        ctx.lineJoin = 'round'
        ctx.stroke()
        ctx.restore()
      }
    })
    ctx.restore()
  })
}

// ── 并列词 ────────────────────────────────────────────────────────────

const paintChain: Eb3Painter = (work, ctx, _box, item, v) => {
  const { W, H, S, land } = frameOf(work)
  const z = zoneOf(v, W, H, land)
  const life = lifeOf(item, v, timeOf(item))
  const { t, dur, inSec } = life
  const acc = accentOf(v)
  const kind = wstr(v, 'kind', 'chain')
  const words = pipes(wstr(v, 'items', '')).slice(0, 6)
  const n = words.length
  if (!n) return
  const cues = cueTimes(v, n, dur, false)
  const c = cueIndex(cues, t)
  const look = wstr(v, 'card', 'light')
  withLife(ctx, z, life, () => {
    const cx = z.x + z.w / 2
    const cy = z.y + z.h / 2
    let pos: Array<[number, number]>
    let center: [number, number] | null = null
    if (kind === 'hub') {
      center = [cx, cy]
      const rx = z.w * 0.36
      const ry = z.h * 0.38
      pos = words.map((_, i) => {
        const a = -Math.PI / 2 + (i / n) * TAU
        return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] as [number, number]
      })
    } else {
      const rows = n > 3 ? 2 : 1
      const perRow = Math.ceil(n / rows)
      pos = words.map((_, i) => {
        const r = Math.floor(i / perRow)
        const inRow = Math.min(perRow, n - r * perRow)
        const col0 = i - r * perRow
        const col = r % 2 === 1 ? inRow - 1 - col0 : col0
        const cw = z.w / inRow
        return [z.x + cw * (col + 0.5), z.y + z.h * (rows === 1 ? 0.5 : r === 0 ? 0.3 : 0.72)] as [number, number]
      })
    }
    const size = Math.min(z.h / (kind === 'hub' ? 6.5 : n > 3 ? 4.6 : 3), S * 0.07)
    // 连线 / 箭头（先画，压在胶囊下）
    ctx.save()
    ctx.strokeStyle = acc.solid
    ctx.lineWidth = Math.max(3, S * 0.006)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (let i = 0; i < n; i += 1) {
      const from = kind === 'hub' ? center : i > 0 ? pos[i - 1] : null
      if (!from) continue
      const p = clamp01((t - (cues[i] - 0.3)) / 0.3)
      if (p <= 0) continue
      const [x0, y0] = from
      const [x1, y1] = pos[i]
      const ex = lerp(x0, x1, eOut(p))
      const ey = lerp(y0, y1, eOut(p))
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.lineTo(ex, ey)
      ctx.stroke()
      if (kind === 'flow' && p > 0.95) {
        // 箭头尖停在下一个胶囊外面
        const ang = Math.atan2(y1 - y0, x1 - x0)
        const back = size * 1.6
        const hx = x1 - Math.cos(ang) * back
        const hy = y1 - Math.sin(ang) * back
        ctx.beginPath()
        ctx.moveTo(hx - Math.cos(ang - 0.5) * size * 0.5, hy - Math.sin(ang - 0.5) * size * 0.5)
        ctx.lineTo(hx, hy)
        ctx.lineTo(hx - Math.cos(ang + 0.5) * size * 0.5, hy - Math.sin(ang + 0.5) * size * 0.5)
        ctx.stroke()
      }
    }
    ctx.restore()
    if (center) {
      const ct = wstr(v, 'center', '').trim()
      const k = eBack(t / inSec, 1.4)
      if (ct && k > 0.01)
        scaled(ctx, center[0], center[1], clamp(k, 0.3, 1.1), () => {
          const r = Math.min(z.h * 0.2, S * 0.12)
          ctx.fillStyle = acc.ext
          ctx.beginPath()
          ctx.arc(center![0] + r * 0.06, center![1] + r * 0.1, r, 0, TAU)
          ctx.fill()
          const g = ctx.createLinearGradient(0, center![1] - r, 0, center![1] + r)
          g.addColorStop(0, acc.hi)
          g.addColorStop(1, acc.lo)
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.arc(center![0], center![1], r, 0, TAU)
          ctx.fill()
          const fs = fitFont(ctx, ct, r * 0.5, r * 1.6)
          setFont(ctx, fs, { family: 'sans', weight: 900 })
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillStyle = '#ffffff'
          ctx.fillText(ct, center![0], center![1] + fs * 0.04)
        })
    }
    words.forEach((word, i) => {
      const k = eBack((t - cues[i]) / inSec, 1.4)
      if (k <= 0.001) return
      const [x, y] = pos[i]
      const on = i === c
      const maxW = kind === 'hub' ? z.w * 0.4 : z.w / Math.min(n, n > 3 ? Math.ceil(n / 2) : n) - S * 0.02
      const fs = fitFont(ctx, word, size, maxW - size * 1.2)
      setFont(ctx, fs, { family: 'sans', weight: 900 })
      const pw = ctx.measureText(word).width + fs * 1.3
      const ph = fs * 1.75
      ctx.save()
      ctx.globalAlpha *= clamp01(k * 1.4)
      scaled(ctx, x, y, clamp(k, 0.3, 1.12) * (on ? 1.07 : 1), () => {
        cardFill(ctx, x - pw / 2, y - ph / 2, pw, ph, on ? 'outline' : look, acc, 0.48, true)
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = on ? acc.lo : cardInk(look)
        setFont(ctx, fs, { family: 'sans', weight: 900 })
        ctx.fillText(word, x, y + fs * 0.04)
      })
      ctx.restore()
    })
  })
}

// ── 元件表 ────────────────────────────────────────────────────────────

export const EB3S1_ZONE_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3s1-cards',
    name: '风格1·素材卡（缩略展示 / 单张 / 滑动 / 叠牌 / 扇形 / 封面流 / 宫格 / 拍立得 / 翻牌，讲到第几个切第几张）',
    category: 'eb3',
    durationFrames: 180,
    params: [
      Sel('mode', '怎么展示 / 怎么换', 'look', 'slide', CARD_MODES),
      T('items', '每张卡的标题（| 分隔，1–6 个；有图时写在图下边，没图时写在卡上）', '粗剪|字幕|抠像'),
      T('tabs', '卡片上方的标签条（| 分隔，讲到第几个亮第几个；空 = 不要）', ''),
      ...IMGS(6),
      Z_TIMES(),
      sec(R('slideSec', '换到下一张的时长', 'anim', 0.12, 1.5, 0.01, 0.45)),
      R('bounce', '弹出的回弹幅度', 'anim', 0, 1, 0.01, 0.35),
      B('caption', '有图时把标题写在图片底部', 'look', true),
      Z_CARD('dark'),
      // 纸面定的是缩略展示里编号卡的字色（参数体检 12-01）
      { ...Z_PAPER(), when: [{ key: 'mode', is: ['overview'] }] },
      Z_ACCENT(),
      ...Z_GEOM(),
      ...Z_LIFE(0.45)
    ]
  },
  {
    id: 'fx-eb3s1-list',
    name: '风格1·清单（打勾清单 / 步骤条 / 大编号 / 圆点，讲到第几条亮第几条）',
    category: 'eb3',
    durationFrames: 180,
    params: [
      Sel('kind', '清单样式', 'look', 'check', [
        ['check', '打勾清单（讲到这条时框里画一个勾）'],
        ['steps', '步骤条（左边一串编号圆点用竖线连起来，讲到哪线长到哪）'],
        ['numbers', '大编号（01 02 03 3D 编号 + 一行字）'],
        ['bullets', '圆点（强调色圆点 + 一行字）']
      ]),
      T('head', '清单上面的标题（**词** 强调；空 = 不要）', ''),
      T('items', '每一条（| 分隔，1–6 条）', '光要打在脸上|镜头放在眼睛的高度|说慢一点'),
      Z_TIMES(),
      B('preview', '没讲到的条先淡淡地露出来', 'look', true),
      B('dimDone', '讲过的条变淡', 'look', false),
      Z_CARD('light'),
      Z_PAPER(),
      Z_ACCENT(),
      ...Z_GEOM(),
      ...Z_LIFE(0.4)
    ]
  },
  {
    id: 'fx-eb3s1-compare',
    name: '风格1·对比（左右 VS / 前后滑杆 / 先左后右，赢的一边打勾放大、输的变灰打叉）',
    category: 'eb3',
    durationFrames: 180,
    params: [
      Sel('kind', '怎么比', 'look', 'vs', [
        ['vs', '左右两张卡，中间一个 VS 章'],
        ['slider', '前后滑杆（一张框里分界线扫过去，左边前、右边后）'],
        ['swap', '先出左边，讲到第二个出右边，中间一道箭头']
      ]),
      I('img', '左边 / 之前的素材（素材位）'),
      I('img2', '右边 / 之后的素材（素材位）'),
      T('leftTag', '左边标签', 'Before'),
      T('rightTag', '右边标签', 'After'),
      T('leftText', '左边下面一行字（空 = 不要）', ''),
      T('rightText', '右边下面一行字（空 = 不要）', ''),
      Sel('winner', '哪边赢', 'look', 'right', [
        ['right', '右边（打勾、放大、标签变强调色）'],
        ['left', '左边'],
        ['none', '不分输赢']
      ]),
      T('times', '左边、右边出现的秒数（逗号分隔，例：0, 1.5）', ''),
      Z_CARD('light'),
      Z_PAPER(),
      Z_ACCENT(),
      ...Z_GEOM(),
      ...Z_LIFE(0.45)
    ]
  },
  {
    id: 'fx-eb3s1-number',
    name: '风格1·大数字（数字滚上去 / A → B 变化 / 百分比圆环 / 盖章，下面一行说明）',
    category: 'eb3',
    durationFrames: 120,
    params: [
      Sel('kind', '怎么出', 'look', 'count', [
        ['count', '数字从 from 滚到 value（默认）'],
        ['ratio', 'A → B（左边旧的变灰划掉，右边新的 3D 大字）'],
        ['ring', '百分比圆环（value 写 90% 这种）'],
        ['stamp', '盖章（大字从大到小砸下来）']
      ]),
      T('value', '数字（count / stamp / ring 的主数字；ratio 的新值）', '9'),
      T('unit', '单位（跟在数字后面的小字）', '倍'),
      T('from', 'count 的起始数字 / ratio 的旧值（例：3 小时）', '1'),
      T('label', '下面一行说明（**词** 荧光笔）', '效率提高**九倍**'),
      sec(R('countSec', '数字滚多久', 'anim', 0.1, 5, 0.05, 1)),
      { ...T('times', 'ratio 时右边新值出现的秒数（第二个数，例：0, 1.2）', ''), when: [{ key: 'kind', is: ['ratio', 'ring'] }] },
      Z_PAPER(),
      Z_ACCENT(),
      ...Z_GEOM(),
      ...Z_LIFE(0.4)
    ]
  },
  {
    id: 'fx-eb3s1-chart',
    name: '风格1·图表（柱状 / 横条 / 折线，一根根长出来，重点那根强调色）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      Sel('kind', '图表', 'look', 'bar', [
        ['bar', '柱状图'],
        ['hbar', '横条图'],
        ['line', '折线图']
      ]),
      T('items', '数据（标签:数值，| 分隔，1–6 组）', '以前:180|现在:20'),
      T('unit', '数值后面的单位', '分钟'),
      R('max', '最大值（0 = 按数据最大的）', 'look', 0, 10000, 1, 0),
      R('highlight', '强调第几根（0 = 最后一根）', 'look', 0, 6, 1, 0),
      sec(R('growSec', '每根长出来的时长', 'anim', 0.1, 3, 0.05, 0.6)),
      Z_TIMES(),
      Z_CARD('light'),
      Z_PAPER(),
      Z_ACCENT(),
      ...Z_GEOM(),
      ...Z_LIFE(0.4)
    ]
  },
  {
    id: 'fx-eb3s1-timeline',
    name: '风格1·时间轴（日期节点一个个亮起来，旁边一张小卡写这一步）',
    category: 'eb3',
    durationFrames: 180,
    params: [
      T('items', '节点（日期:这一步，| 分隔，1–6 个）', '10.20:第一版 粗剪和字幕|10.28:加上抠像和包装|11.05:AI 对话剪辑|11月中:62 种风格上线'),
      Sel('layout', '方向', 'look', 'vertical', [
        ['vertical', '竖着（默认）'],
        ['horizontal', '横着']
      ]),
      B('preview', '没讲到的节点先淡淡地露出来', 'look', true),
      Z_TIMES(),
      Z_CARD('light'),
      Z_PAPER(),
      Z_ACCENT(),
      ...Z_GEOM(),
      ...Z_LIFE(0.4)
    ]
  },
  {
    id: 'fx-eb3s1-quote',
    name: '风格1·金句 / 重点（白卡 / 大引号 / 便利贴 / 对话泡 / 黑横幅，一句话写大）',
    category: 'eb3',
    durationFrames: 120,
    params: [
      Sel('kind', '样式', 'look', 'card', [
        ['card', '白卡（左边一道强调色竖条）'],
        ['quote', '大引号（不垫卡，前后两个 3D 引号）'],
        ['sticky', '便利贴（歪着啪一下贴上来，顶上胶带）'],
        ['bubble', '对话泡（尾巴朝下指着人）'],
        ['banner', '黑横幅（斜着一条从左擦过来，白字 + 荧光笔）']
      ]),
      T('text', '那句话（| 分行，**词** 强调）', '真正值钱的|是你的**想法**'),
      T('author', '署名 / 出处（空 = 不要）', ''),
      Sel('titleStyle', '强调词写法', 'look', '3d', [
        ['3d', '3D 立体字'],
        ['marker', '荧光笔'],
        ['underline', '手绘下划线'],
        ['box', '色块'],
        ['sticker', '贴纸']
      ]),
      Sel('anim', '字怎么出', 'anim', 'pop', [
        ['pop', '逐词弹出'],
        ['type', '打字'],
        ['none', '直接出现']
      ]),
      Sel('font', '字体', 'look', 'sans', [
        ['sans', '粗黑体'],
        ['douyin', '抖音美好体'],
        ['kuaile', '站酷快乐体'],
        ['marker', '手写漫黑']
      ]),
      Z_CARD('light'),
      { ...Z_PAPER(), when: [{ key: 'kind', is: ['quote'] }] },
      Z_ACCENT(),
      ...Z_GEOM(),
      ...Z_LIFE(0.4)
    ]
  },
  {
    id: 'fx-eb3s1-chat',
    name: '风格1·问答（左边问、右边答，先冒「正在输入」再弹出气泡，新的把旧的往上推）',
    category: 'eb3',
    durationFrames: 180,
    params: [
      T('items', '对话（Q: 问 / A: 答，| 分隔，1–6 条）', 'Q:这么多功能，电脑带得动吗？|A:带得动，重活都在本机跑'),
      Z_TIMES(),
      sec(R('typing', '每条前面「正在输入」多久', 'anim', 0, 2, 0.05, 0.45)),
      Z_ACCENT(),
      ...Z_GEOM(),
      ...Z_LIFE(0.3)
    ]
  },
  {
    id: 'fx-eb3s1-device',
    name: '风格1·设备框（手机 / 浏览器 / 笔记本 / 软件窗口里放截图，可滚动、鼠标点击、框出重点）',
    category: 'eb3',
    durationFrames: 180,
    params: [
      Sel('kind', '设备', 'look', 'browser', [
        ['browser', '浏览器（地址栏写 title）'],
        ['app', '软件窗口（深色标题栏写 title）'],
        ['phone', '手机'],
        ['laptop', '笔记本电脑']
      ]),
      I('img', '截图 / 录屏（素材位）'),
      T('title', '地址栏 / 标题栏的字', '剪辑高手9527'),
      R('scroll', '长截图往下滚多少（0 = 不滚，1 = 滚到底）', 'anim', 0, 1, 0.01, 0),
      T('clicks', '鼠标点哪（x,y@秒，屏幕里 0–1 的坐标，| 分隔；空 = 不要鼠标）', ''),
      T('focus', '框出重点（x,y,w,h@秒，屏幕里 0–1；外面压暗；空 = 不要）', ''),
      Z_ACCENT(),
      ...Z_GEOM(),
      ...Z_LIFE(0.45)
    ]
  },
  {
    id: 'fx-eb3s1-chain',
    name: '风格1·并列词（连线胶囊 / 箭头流程 / 中心辐射，讲到第几个出第几个）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      Sel('kind', '样式', 'look', 'chain', [
        ['chain', '连线胶囊（几个词依次出现、线连起来）'],
        ['flow', '箭头流程（第一步 → 第二步 → 第三步）'],
        ['hub', '中心辐射（中间一个大圆写 center，词绕一圈）']
      ]),
      T('items', '词（| 分隔，1–6 个）', '导入|选风格|导出'),
      { ...T('center', '中心辐射时中间的词', ''), when: [{ key: 'kind', is: ['hub'] }] },
      Z_TIMES(),
      Z_CARD('light'),
      // 纸面不摆：并列词的字都在卡片 / 胶囊里，不跟纸面变色（参数体检 12-01）
      Z_ACCENT(),
      ...Z_GEOM(),
      ...Z_LIFE(0.4)
    ]
  }
]

export const EB3S1_ZONE_IDS: ReadonlySet<string> = new Set(EB3S1_ZONE_ASSETS.map((d) => d.id))

export const EB3S1_ZONE_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3s1-cards': paintCards,
  'fx-eb3s1-list': paintList,
  'fx-eb3s1-compare': paintCompare,
  'fx-eb3s1-number': paintNumber,
  'fx-eb3s1-chart': paintChart,
  'fx-eb3s1-timeline': paintTimeline,
  'fx-eb3s1-quote': paintQuote,
  'fx-eb3s1-chat': paintChat,
  'fx-eb3s1-device': paintDevice,
  'fx-eb3s1-chain': paintChain
}
