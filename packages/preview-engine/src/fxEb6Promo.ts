/**
 * 宣传展示 · 宣传片风格 3–19（通用：软件、App、实物产品、品牌、活动都能用；15–19 是作品展示类，一条片子介绍好几个作品 / 产品 / 剪辑风格）。
 *
 * 每种风格一条效果条盖住整条宣传片（加在一张垫底的纯色图上，整帧重画），素材放在上面的轨上、按时间收进素材位 img…img12。
 * 编排时间串 shots（「秒 类型 内容」| 分隔，按开始时间排序）：
 *   open     开场标题        「3 open ^rocket @1 一键成片/AI 剪辑助手」
 *   feature  一个卖点        图标 + 主标题 / 说明 + （可选）一张素材
 *   features 卖点组          「features @2 ~^bolt 极速/秒级预览 ~^wand 智能/自动剪」2–4 条
 *   media    一张素材大展示  文字 = 图注
 *   gallery  几张素材拼一屏  2–6 张
 *   stat     数据            「stat ^users $100万+ 创作者在用」数字会滚上去
 *   quote    用户口碑        「quote @3 *5 太好用了/— 小美，美妆博主」
 *   compare  前后 / 对比     「compare @4+5 剪辑前/剪辑后」
 *   price    价格            「price @1 $¥299 立即购买/原价 ¥499」
 *   cta      口号页          「cta ^sparkles 让剪辑更简单/一句小字」
 *   logo     品牌落版        「logo @6 剪辑高手9527/让剪辑更简单」（素材当 logo 图，可空）
 *   works    作品展示        「works @1+2+3+4 作品集/收尾小字 ~多层版式/双色海报 ~节奏快切/疯狂快闪」一镜轮流介绍 2–8 个作品
 *            （风格 15–19 各有招牌画法：作品墙 / 旋转画廊 / 胶片放映 / 风格目录 / 分屏联播；别的风格是一次一个放大）
 * 标记：@1+2 素材（第几个素材位）、^名字 Tabler 图标、*5 星级、$值 数字 / 价格；文字「主标题/副标题」。
 *
 * 十二种风格共用一套镜头渲染，各自的配色、字体、画框（满屏 / 卡片 / 笔记本 / 手机 / 圆形展台 / 印刷相纸 / HUD 角框 / 电影宽银幕）、
 * 转场（淡入 / 滑入 / 闪切 / 圆形开幕 / 擦除 / 翻页 / 故障切片 / 推进）、文字入场和招牌元件不一样。
 */
import { numParam as wnum, strParam as wstr } from './motionParams'
import type { Eb3EffectDef, Eb3Painter, Eb3Tools } from './fxEb3'
import { C as Col, I, R, T, frameOf, pictOf, timeOf } from './fxWgKit'
import { hasIcon, icon as tabler } from './motionLib/kit'
import {
  bar,
  circle,
  clamp,
  clamp01,
  coverPict,
  drawLine,
  easeInOut,
  easeOut,
  easeSoft,
  fillRR,
  fitText,
  hash,
  lerp,
  lineWidth,
  mix,
  mkCanvas,
  plainOf,
  prog,
  rgba,
  ring,
  rrPath,
  soft,
  withAlpha,
  type Box,
  type Env,
  type Fam,
  type Pict,
  type TextOpt
} from './fxCleanKit'

type Ctx = CanvasRenderingContext2D
const SLOTS = 12
const slotKey = (k: number): string => (k ? `img${k + 1}` : 'img')

// ── 镜头表 ───────────────────────────────────────────────────────────

const KINDS = ['open', 'feature', 'features', 'media', 'gallery', 'stat', 'quote', 'compare', 'price', 'cta', 'logo', 'works'] as const
type Kind = (typeof KINDS)[number]
type Item = { icon: string; text: string; note: string }
type Shot = { t: number; end: number; kind: Kind; mats: number[]; icon: string; stars: number; value: string; text: string; note: string; items: Item[]; idx: number }

const splitTN = (s: string): { text: string; note: string } => {
  const i = s.indexOf('/')
  return i < 0 ? { text: s.trim(), note: '' } : { text: s.slice(0, i).trim(), note: s.slice(i + 1).trim() }
}
function parseBody(body: string): { mats: number[]; icon: string; stars: number; value: string; rest: string } {
  let rest = body
  let mats: number[] = []
  let ic = ''
  let stars = 0
  let value = ''
  for (; ;) {
    const m = /^\s*(@[\d+]+|\^[a-z0-9-]+|\*[1-5]|\$\S+)\s*/i.exec(rest)
    if (!m) break
    const tok = m[1] as string
    if (tok[0] === '@') mats = tok.slice(1).split('+').map((x) => parseInt(x, 10)).filter((x) => x > 0)
    else if (tok[0] === '^') ic = tok.slice(1).toLowerCase()
    else if (tok[0] === '*') stars = parseInt(tok.slice(1), 10)
    else value = tok.slice(1)
    rest = rest.slice(m[0].length)
  }
  return { mats, icon: ic, stars, value, rest: rest.trim() }
}
function parseShots(raw: string, dur: number): Shot[] {
  const out: Shot[] = []
  for (const part of raw.split('|')) {
    const m = /^\s*(\d+(?:\.\d+)?)\s+([a-z]+)\s*(.*)$/i.exec(part)
    if (!m) continue
    const kind = (m[2] as string).toLowerCase() as Kind
    if (!KINDS.includes(kind)) continue
    const [head, ...items] = (m[3] as string).split(/\s*~\s*/)
    const h = parseBody(head ?? '')
    out.push({
      t: parseFloat(m[1] as string),
      end: dur,
      kind,
      mats: h.mats,
      icon: h.icon,
      stars: h.stars,
      value: h.value,
      ...splitTN(h.rest),
      items: items.filter((x) => x.trim()).map((x) => {
        const b = parseBody(x)
        return { icon: b.icon, ...splitTN(b.rest) }
      }),
      idx: 0
    })
  }
  out.sort((a, b) => a.t - b.t)
  out.forEach((s, i) => {
    s.end = out[i + 1]?.t ?? dur
    s.idx = i
  })
  return out
}

// ── 风格（Look） ─────────────────────────────────────────────────────

type FontSpec = { fam: Fam; weight: number; upper?: boolean; spacing?: number }
type Frame = 'bleed' | 'card' | 'laptop' | 'phone' | 'circle' | 'print' | 'hud' | 'cinema'
type Trans = 'fade' | 'slide' | 'flash' | 'iris' | 'wipe' | 'page' | 'glitch' | 'push'
type TextIn = 'rise' | 'pop' | 'type' | 'scale' | 'mask'
type IconStyle = 'badge' | 'line' | 'hex' | 'ring' | 'square' | 'plain'

type Look = {
  id: string
  style: number
  name: string
  desc: string
  dark: boolean
  bg: string
  bg2: string
  ink: string
  sub: string
  accent: string
  accent2: string
  panel: string
  head: FontSpec
  body: FontSpec
  num: FontSpec
  frame: Frame
  trans: Trans
  textIn: TextIn
  iconStyle: IconStyle
  inDur: number
  /** 背景（每个镜头里画，转场时跟着镜头一起换） */
  back: (g: G, s: Shot, age: number) => void
  /** 盖在最上面的招牌元件（宽银幕黑边、滚动条带、扫描线…），整条一直在 */
  over?: (g: G) => void
  /** works 作品展示镜头的招牌画法（风格 15–19）；没有就走通用的「轮流聚光」 */
  works?: (g: G, s: Shot, age: number, life: number) => void
}

/** 渲染时的上下文 */
type G = Env & { L: Look; pict: (n: number) => Pict | null; title: string; brand: string; T: number; shots: Shot[] }

// ── 小工具 ───────────────────────────────────────────────────────────

const M = (g: G): number => g.S * 0.06
const upper = (f: FontSpec, s: string): string => (f.upper ? s.toUpperCase() : s)
const opt = (f: FontSpec, size: number, color: string, accent?: string): TextOpt => ({ size, weight: f.weight, fam: f.fam, color, accent, spacing: f.spacing })

/** 一段字按宽度定字号（/ 换行），最大 maxSize */
function fitLines(g: G, f: FontSpec, raw: string, maxW: number, maxSize: number): { lines: string[]; size: number } {
  const lines = upper(f, raw).split('/').map((x) => x.trim()).filter(Boolean)
  if (!lines.length) return { lines: [], size: maxSize }
  const size = fitText(g.ctx, lines, opt(f, maxSize, '#000'), maxW)
  return { lines, size }
}

/** 文字入场：按风格的 textIn 画一行；k = 这一行的入场进度 0..1 */
function textLine(g: G, line: string, x: number, y: number, align: CanvasTextAlign, o: TextOpt, k: number, how: TextIn = g.L.textIn): void {
  const { ctx } = g
  if (k <= 0) return
  const kk = clamp01(k)
  if (how === 'pop') {
    drawLine(ctx, line, x, y, align, o, (i, n) => {
      const q = clamp01(kk * (1 + n * 0.08) - i * 0.08)
      return { a: Math.min(1, q * 2), s: lerp(0.4, 1, easeSoft(q)) }
    })
  } else if (how === 'type') {
    const n = Array.from(plainOf(line)).length
    drawLine(ctx, line, x, y, align, o, (i) => ({ a: kk * n - i >= 0.5 ? 1 : 0 }))
  } else if (how === 'scale') {
    ctx.save()
    const w = lineWidth(ctx, line, o)
    const cx = align === 'center' ? x : align === 'right' ? x - w / 2 : x + w / 2
    ctx.translate(cx, y)
    const s = lerp(1.25, 1, easeOut(kk))
    ctx.scale(s, s)
    ctx.translate(-cx, -y)
    ctx.globalAlpha *= Math.min(1, kk * 1.6)
    drawLine(ctx, line, x, y, align, o)
    ctx.restore()
  } else if (how === 'mask') {
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, y - o.size * 0.7, g.W, o.size * 1.4)
    ctx.clip()
    drawLine(ctx, line, x, y + (1 - easeOut(kk)) * o.size * 1.2, align, o)
    ctx.restore()
  } else {
    ctx.save()
    ctx.globalAlpha *= easeOut(kk)
    drawLine(ctx, line, x, y + (1 - easeOut(kk)) * o.size * 0.5, align, o)
    ctx.restore()
  }
}

/** 多行文字块：lines 竖着排，cy 是整块中心；每行错开 0.08 秒入场 */
function textBlock(g: G, lines: string[], x: number, cy: number, align: CanvasTextAlign, o: TextOpt, age: number, delay = 0, lh = 1.18): number {
  const h = lines.length * o.size * lh
  lines.forEach((l, i) => {
    const y = cy - h / 2 + (i + 0.5) * o.size * lh
    textLine(g, l, x, y, align, o, prog(age, delay + i * 0.08, 0.45))
  })
  return h
}

/** 图标（四种底）：k 入场 0..1 */
function iconMark(g: G, name: string, x: number, y: number, r: number, k: number, color = g.L.accent): void {
  if (!name || !hasIcon(name) || k <= 0) return
  const { ctx } = g
  const s = easeSoft(clamp01(k))
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  const st = g.L.iconStyle
  if (st === 'badge') {
    soft(ctx, r * 0.5, 0.25, r * 0.12, () => circle(ctx, 0, 0, r, color))
    tabler(ctx, name, 0, 0, r * 1.05, g.L.dark && color === '#ffffff' ? '#000000' : '#ffffff', { lw: 2 })
  } else if (st === 'square') {
    soft(ctx, r * 0.5, 0.2, r * 0.12, () => fillRR(ctx, { x: -r, y: -r, w: r * 2, h: r * 2 }, r * 0.42, rgba(color, 0.14)))
    tabler(ctx, name, 0, 0, r * 1.1, color, { lw: 2 })
  } else if (st === 'hex') {
    ctx.beginPath()
    for (let i = 0; i < 6; i += 1) {
      const a = Math.PI / 6 + (i * Math.PI) / 3
      if (i) ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      else ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    ctx.closePath()
    ctx.fillStyle = rgba(color, 0.12)
    ctx.fill()
    ctx.strokeStyle = color
    ctx.lineWidth = Math.max(1.5, r * 0.06)
    ctx.stroke()
    tabler(ctx, name, 0, 0, r * 1.0, color, { lw: 1.6, k })
  } else if (st === 'ring') {
    ring(ctx, 0, 0, r, Math.max(2, r * 0.07), color)
    tabler(ctx, name, 0, 0, r * 1.0, color, { lw: 1.8 })
  } else tabler(ctx, name, 0, 0, r * 1.6, color, { lw: 1.6, k })
  ctx.restore()
}

/** 素材按比例完整放进框（logo 图用） */
function containPict(ctx: Ctx, p: Pict, b: Box): void {
  const s = Math.min(b.w / p.iw, b.h / p.ih)
  const w = p.iw * s
  const h = p.ih * s
  ctx.drawImage(p.img, b.x + (b.w - w) / 2, b.y + (b.h - h) / 2, w, h)
}
const arOf = (p: Pict | null, def = 16 / 9): number => (p ? clamp(p.iw / Math.max(1, p.ih), 0.5, 2.4) : def)
function fitIn(area: Box, ar: number): Box {
  let w = area.w
  let h = w / ar
  if (h > area.h) {
    h = area.h
    w = h * ar
  }
  return { x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 2, w, h }
}

/** 素材没解出来时的占位（这个素材位没收到素材） */
function placeholder(g: G, b: Box, r: number): void {
  fillRR(g.ctx, b, r, rgba(g.L.dark ? '#ffffff' : '#000000', 0.06))
  tabler(g.ctx, 'photo', b.x + b.w / 2, b.y + b.h / 2, Math.min(b.w, b.h) * 0.2, rgba(g.L.dark ? '#ffffff' : '#000000', 0.25))
}

/**
 * 按风格的画框画一张素材。box 是整个物件（笔记本 / 手机包括机身）；zoom 是停着时的慢推。
 * 返回屏幕区域（点按涟漪、标注线用）。
 */
function media(g: G, p: Pict | null, box: Box, age: number, life: number, frame: Frame = g.L.frame): Box {
  const { ctx, S } = g
  const z = 1 + 0.07 * clamp01(age / Math.max(1, life))
  const shade = (fn: () => void, a = 0.32): void => soft(ctx, S * 0.05, g.L.dark ? a * 1.6 : a, S * 0.015, fn)
  const draw = (b: Box, r: number): void => {
    if (p) coverPict(ctx, p, b, { r, zoom: z })
    else placeholder(g, b, r)
  }
  if (frame === 'bleed' || frame === 'cinema') {
    draw(box, 0)
    if (frame === 'cinema') {
      const v = ctx.createRadialGradient(box.x + box.w / 2, box.y + box.h / 2, Math.min(box.w, box.h) * 0.3, box.x + box.w / 2, box.y + box.h / 2, Math.hypot(box.w, box.h) * 0.62)
      v.addColorStop(0, 'rgba(0,0,0,0)')
      v.addColorStop(1, 'rgba(0,0,0,0.55)')
      ctx.fillStyle = v
      ctx.fillRect(box.x, box.y, box.w, box.h)
    }
    return box
  }
  if (frame === 'laptop') {
    const base = box.h * 0.08
    const scr = { x: box.x + box.w * 0.08, y: box.y, w: box.w * 0.84, h: box.h - base }
    shade(() => fillRR(ctx, scr, S * 0.018, '#1d1f24'))
    const inner = { x: scr.x + scr.w * 0.025, y: scr.y + scr.w * 0.025, w: scr.w * 0.95, h: scr.h - scr.w * 0.05 }
    draw(inner, S * 0.006)
    const by = box.y + box.h - base
    ctx.fillStyle = mix('#c9ccd3', g.L.bg, 0.15)
    rrPath(ctx, box.x, by, box.w, base * 0.7, base * 0.35)
    ctx.fill()
    fillRR(ctx, { x: box.x + box.w * 0.42, y: by, w: box.w * 0.16, h: base * 0.22 }, base * 0.1, '#9ea2aa')
    return inner
  }
  if (frame === 'phone') {
    const r = box.w * 0.14
    shade(() => fillRR(ctx, box, r, '#16171a'))
    const inner = { x: box.x + box.w * 0.045, y: box.y + box.w * 0.045, w: box.w * 0.91, h: box.h - box.w * 0.09 }
    draw(inner, r * 0.78)
    fillRR(ctx, { x: box.x + box.w * 0.36, y: inner.y + box.w * 0.03, w: box.w * 0.28, h: box.w * 0.075 }, box.w * 0.04, '#16171a')
    return inner
  }
  if (frame === 'circle') {
    const cx = box.x + box.w / 2
    const cy = box.y + box.h / 2
    const rr = Math.min(box.w, box.h) / 2
    // 展台：底下一圈地面阴影 + 身后一圈光
    const glow = ctx.createRadialGradient(cx, cy, rr * 0.6, cx, cy, rr * 1.5)
    glow.addColorStop(0, rgba(g.L.accent, 0.4))
    glow.addColorStop(1, rgba(g.L.accent, 0))
    ctx.fillStyle = glow
    ctx.fillRect(cx - rr * 1.5, cy - rr * 1.5, rr * 3, rr * 3)
    ctx.save()
    ctx.fillStyle = 'rgba(0,0,0,0.28)'
    ctx.filter = `blur(${(rr * 0.08).toFixed(1)}px)`
    ctx.beginPath()
    ctx.ellipse(cx, cy + rr * 1.06, rr * 0.8, rr * 0.12, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    const b = { x: cx - rr, y: cy - rr, w: rr * 2, h: rr * 2 }
    draw(b, rr)
    return b
  }
  if (frame === 'print') {
    const pad = Math.min(box.w, box.h) * 0.035
    shade(() => {
      ctx.fillStyle = '#fbf9f4'
      ctx.fillRect(box.x, box.y, box.w, box.h)
    }, 0.18)
    const inner = { x: box.x + pad, y: box.y + pad, w: box.w - pad * 2, h: box.h - pad * 2 }
    draw(inner, 0)
    return inner
  }
  if (frame === 'hud') {
    draw(box, 0)
    const L2 = Math.min(box.w, box.h) * 0.12
    const th = Math.max(2, S * 0.005)
    ctx.fillStyle = g.L.accent
    for (const [x, y, sx, sy] of [
      [box.x, box.y, 1, 1],
      [box.x + box.w, box.y, -1, 1],
      [box.x, box.y + box.h, 1, -1],
      [box.x + box.w, box.y + box.h, -1, -1]
    ] as Array<[number, number, number, number]>) {
      ctx.fillRect(sx > 0 ? x - th * 2 : x - L2 + th * 2, sy > 0 ? y - th * 2 : y, L2, th)
      ctx.fillRect(sx > 0 ? x - th * 2 : x, sy > 0 ? y - th * 2 : y - L2 + th * 2, th, L2)
    }
    // 一条扫描线从上往下走
    const sy = box.y + ((age * 0.35) % 1) * box.h
    const sg = ctx.createLinearGradient(0, sy - S * 0.04, 0, sy)
    sg.addColorStop(0, rgba(g.L.accent, 0))
    sg.addColorStop(1, rgba(g.L.accent, 0.35))
    ctx.fillStyle = sg
    ctx.fillRect(box.x, sy - S * 0.04, box.w, S * 0.04)
    drawLine(ctx, `REC ● ${String(Math.floor(age * 30) % 100).padStart(2, '0')}`, box.x + th * 4, box.y + S * 0.03, 'left', { size: S * 0.022, weight: 600, fam: 'mono', color: g.L.accent })
    return box
  }
  // card
  const r = S * 0.03
  shade(() => fillRR(ctx, box, r, g.L.panel))
  draw(box, r)
  return box
}

/** 圆角面板（卡片底） */
function panel(g: G, b: Box, a = 1): void {
  const { ctx, S } = g
  ctx.save()
  ctx.globalAlpha *= a
  if (g.L.frame === 'hud') {
    ctx.fillStyle = rgba(g.L.accent, 0.08)
    ctx.fillRect(b.x, b.y, b.w, b.h)
    ctx.strokeStyle = rgba(g.L.accent, 0.6)
    ctx.lineWidth = Math.max(1.5, S * 0.002)
    ctx.strokeRect(b.x, b.y, b.w, b.h)
  } else if (g.L.frame === 'print') {
    ctx.fillStyle = g.L.panel
    ctx.fillRect(b.x, b.y, b.w, b.h)
  } else soft(ctx, S * 0.04, g.L.dark ? 0.4 : 0.14, S * 0.01, () => fillRR(ctx, b, S * 0.028, g.L.panel))
  ctx.restore()
}

/** 数字滚上去：「$100万+」「93%」「¥299」 */
function countUp(value: string, k: number): string {
  const m = /^([^\d]*)([\d][\d,]*(?:\.\d+)?)(.*)$/.exec(value)
  if (!m) return value
  const raw = (m[2] as string).replace(/,/g, '')
  const target = parseFloat(raw)
  const dec = raw.includes('.') ? (raw.split('.')[1] ?? '').length : 0
  const v = target * easeOut(clamp01(k))
  let s = v.toFixed(dec)
  if ((m[2] as string).includes(',')) s = Number(s).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })
  return `${m[1]}${s}${m[3]}`
}

// ── 镜头渲染（所有风格共用，样子按 Look） ───────────────────────────

/** 竖屏 / 横屏下：上面（左边）放素材、下面（右边）放字 */
function splitAreas(g: G, ratio = 0.5): { mediaA: Box; textA: Box } {
  const m = M(g)
  if (g.land) {
    const w = (g.W - m * 3) * ratio
    return { mediaA: { x: m, y: m * 1.3, w, h: g.H - m * 2.6 }, textA: { x: m * 2 + w, y: m * 1.3, w: g.W - m * 3 - w, h: g.H - m * 2.6 } }
  }
  const h = (g.H - m * 3.4) * ratio
  return { mediaA: { x: m, y: m * 1.6, w: g.W - m * 2, h }, textA: { x: m, y: m * 2.2 + h, w: g.W - m * 2, h: g.H - m * 3.8 - h } }
}

/** 主标题 + 副标题：竖着排在 area 里（align 左 / 中），返回占了多高 */
function headNote(g: G, s: Shot, area: Box, age: number, align: CanvasTextAlign, maxHead = g.S * 0.11, delay = 0.1): void {
  const L = g.L
  const head = fitLines(g, L.head, s.text || '', area.w * 0.96, maxHead)
  const note = fitLines(g, L.body, s.note || '', area.w * 0.94, Math.max(g.S * 0.032, head.size * 0.36))
  const hh = head.lines.length * head.size * 1.15
  const nh = note.lines.length ? note.lines.length * note.size * 1.4 + head.size * 0.35 : 0
  const top = area.y + (area.h - hh - nh) / 2
  const x = align === 'center' ? area.x + area.w / 2 : area.x
  textBlock(g, head.lines, x, top + hh / 2, align, opt(L.head, head.size, L.ink, L.accent), age, delay, 1.15)
  if (note.lines.length) textBlock(g, note.lines, x, top + hh + nh / 2 + head.size * 0.17, align, opt(L.body, note.size, L.sub), age, delay + 0.18, 1.4)
}

function shotOpen(g: G, s: Shot, age: number, life: number): void {
  const L = g.L
  const p = s.mats.length ? g.pict(s.mats[0] as number) : null
  const text = s.text || g.title || g.brand
  if (p && (L.frame === 'bleed' || L.frame === 'cinema')) {
    media(g, p, { x: 0, y: 0, w: g.W, h: g.H }, age, life)
    g.ctx.fillStyle = 'rgba(0,0,0,0.45)'
    g.ctx.fillRect(0, 0, g.W, g.H)
  } else if (p) {
    const ar = L.frame === 'phone' ? 0.5 : L.frame === 'laptop' ? 1.5 : L.frame === 'circle' ? 1 : arOf(p)
    const b = g.land ? fitIn({ x: g.W * 0.52, y: g.H * 0.14, w: g.W * 0.42, h: g.H * 0.72 }, ar) : fitIn({ x: M(g), y: g.H * 0.5, w: g.W - M(g) * 2, h: g.H * (L.frame === 'phone' ? 0.44 : 0.36) }, ar)
    const k = easeOut(prog(age, 0.25, 0.6))
    withAlpha(g, k, (gg) => media(gg as G, p, { ...b, y: b.y + (1 - k) * g.S * 0.06 }, age, life))
  }
  const area = p && !(L.frame === 'bleed' || L.frame === 'cinema') ? (g.land ? { x: M(g), y: g.H * 0.2, w: g.W * 0.44, h: g.H * 0.6 } : { x: M(g), y: g.H * 0.16, w: g.W - M(g) * 2, h: g.H * 0.3 }) : { x: M(g), y: g.H * 0.3, w: g.W - M(g) * 2, h: g.H * 0.4 }
  const align: CanvasTextAlign = p && g.land && !(L.frame === 'bleed' || L.frame === 'cinema') ? 'left' : 'center'
  const head = fitLines(g, L.head, text, area.w, g.S * (L.id === 'hype' ? 0.2 : 0.14))
  const hh = head.lines.length * head.size * 1.12
  const cy = area.y + area.h / 2
  const x = align === 'center' ? area.x + area.w / 2 : area.x
  if (L.id === 'keynote') {
    const gl = g.ctx.createRadialGradient(g.W / 2, cy, 0, g.W / 2, cy, g.S * 0.7)
    gl.addColorStop(0, rgba(L.accent, 0.35 * easeOut(prog(age, 0, 1.2))))
    gl.addColorStop(1, rgba(L.accent, 0))
    g.ctx.fillStyle = gl
    g.ctx.fillRect(0, 0, g.W, g.H)
  }
  if (s.icon) iconMark(g, s.icon, align === 'center' ? x : x + g.S * 0.05, cy - hh / 2 - g.S * 0.11, g.S * 0.05, prog(age, 0, 0.5))
  textBlock(g, head.lines, x, cy, align, opt(L.head, head.size, L.ink, L.accent), age, 0.1, 1.12)
  if (s.note) {
    const nt = fitLines(g, L.body, s.note, area.w, g.S * 0.04)
    textBlock(g, nt.lines, x, cy + hh / 2 + nt.size * 1.2, align, opt(L.body, nt.size, L.sub), age, 0.45, 1.4)
  }
  if (L.id !== 'film') bar(g.ctx, align === 'center' ? x - g.S * 0.05 * easeOut(prog(age, 0.4, 0.5)) : x, cy - hh / 2 - g.S * 0.035, g.S * 0.1 * easeOut(prog(age, 0.4, 0.5)), Math.max(3, g.S * 0.006), L.accent)
}

function shotFeature(g: G, s: Shot, age: number, life: number): void {
  const L = g.L
  const p = s.mats.length ? g.pict(s.mats[0] as number) : null
  if (!p) {
    // 没素材：大图标 + 大字居中
    iconMark(g, s.icon || 'sparkles', g.W / 2, g.H * (g.land ? 0.3 : 0.36), g.S * 0.09, prog(age, 0, 0.5))
    headNote(g, s, { x: M(g), y: g.H * (g.land ? 0.44 : 0.45), w: g.W - M(g) * 2, h: g.H * (g.land ? 0.42 : 0.3) }, age, 'center', g.S * 0.12)
    return
  }
  if (L.id === 'studio') {
    // 展台：产品居中一个圆，旁边一个图标标注、一条引线指过去
    const r = Math.min(g.W, g.H) * (g.land ? 0.34 : 0.36)
    const cx = g.land ? g.W * 0.36 : g.W / 2
    const cy = g.land ? g.H * 0.5 : g.H * 0.36
    const k = easeOut(prog(age, 0, 0.6))
    media(g, p, { x: cx - r * k, y: cy - r * k, w: r * 2 * k, h: r * 2 * k }, age, life, 'circle')
    const ax = cx + r * 0.62
    const ay = cy - r * 0.55
    const bx = g.land ? g.W * 0.66 : g.W * 0.82
    const by = g.land ? g.H * 0.3 : cy + r * 1.35
    const kl = easeInOut(prog(age, 0.5, 0.5))
    g.ctx.strokeStyle = L.ink
    g.ctx.lineWidth = Math.max(2, g.S * 0.003)
    g.ctx.beginPath()
    g.ctx.moveTo(ax, ay)
    g.ctx.lineTo(lerp(ax, bx, kl), lerp(ay, by, kl))
    g.ctx.stroke()
    circle(g.ctx, ax, ay, g.S * 0.01, L.accent)
    if (kl > 0.98) iconMark(g, s.icon || 'sparkles', bx, by, g.S * 0.045, prog(age, 1.0, 0.4))
    const ta = g.land ? { x: g.W * 0.6, y: g.H * 0.38, w: g.W * 0.34, h: g.H * 0.4 } : { x: M(g), y: by + g.S * 0.06, w: g.W - M(g) * 2, h: g.H * 0.2 }
    headNote(g, s, ta, age, g.land ? 'left' : 'center', g.S * 0.09, 0.9)
    return
  }
  if (L.frame === 'bleed' || L.frame === 'cinema') {
    // 满屏风格：素材铺满，底下一层渐暗，图标 + 字压在下三分之一
    media(g, p, { x: 0, y: 0, w: g.W, h: g.H }, age, life)
    const gr = g.ctx.createLinearGradient(0, g.H * 0.45, 0, g.H)
    gr.addColorStop(0, 'rgba(0,0,0,0)')
    gr.addColorStop(1, 'rgba(0,0,0,0.78)')
    g.ctx.fillStyle = gr
    g.ctx.fillRect(0, g.H * 0.45, g.W, g.H * 0.55)
    const ta = { x: M(g), y: g.H * (g.land ? 0.58 : 0.64), w: g.W - M(g) * 2, h: g.H * (g.land ? 0.3 : 0.24) }
    if (s.icon) iconMark(g, s.icon, g.W / 2, ta.y - g.S * 0.03, g.S * 0.045, prog(age, 0.2, 0.4))
    headNote(g, s, ta, age, 'center', g.S * (L.id === 'hype' ? 0.15 : 0.09), 0.25)
    return
  }
  const { mediaA, textA } = splitAreas(g, L.frame === 'phone' ? 0.62 : 0.56)
  const ar = L.frame === 'phone' ? 0.5 : L.frame === 'laptop' ? 1.5 : arOf(p)
  const b = fitIn(mediaA, ar)
  const k = easeOut(prog(age, 0.05, 0.55))
  withAlpha(g, Math.min(1, k * 1.4), (gg) => media(gg as G, p, { ...b, y: b.y + (1 - k) * g.S * 0.05 }, age, life))
  const align: CanvasTextAlign = g.land ? 'left' : 'center'
  if (s.icon) {
    const ix = g.land ? textA.x + g.S * 0.05 : g.W / 2
    iconMark(g, s.icon, ix, textA.y + g.S * 0.05, g.S * 0.045, prog(age, 0.25, 0.4))
    headNote(g, s, { ...textA, y: textA.y + g.S * 0.11, h: textA.h - g.S * 0.11 }, age, align, g.S * 0.1, 0.3)
  } else headNote(g, s, textA, age, align, g.S * 0.1, 0.3)
}

function shotFeatures(g: G, s: Shot, age: number, life: number): void {
  const L = g.L
  const items = s.items.length ? s.items.slice(0, 4) : [{ icon: s.icon || 'check', text: s.text, note: s.note }]
  const p = s.mats.length ? g.pict(s.mats[0] as number) : null
  const m = M(g)
  let area: Box = { x: m, y: g.H * 0.16, w: g.W - m * 2, h: g.H * 0.7 }
  if (s.text && s.items.length) {
    const head = fitLines(g, L.head, s.text, g.W - m * 2, g.S * 0.075)
    textBlock(g, head.lines, g.W / 2, g.H * (g.land ? 0.13 : 0.1), 'center', opt(L.head, head.size, L.ink, L.accent), age, 0, 1.12)
    area = { x: m, y: g.H * (g.land ? 0.26 : 0.18), w: g.W - m * 2, h: g.H * (g.land ? 0.64 : 0.72) }
  }
  if (p && L.frame === 'phone') {
    // 手机居中，卖点像浮着的小标签贴在两边
    const ph = area.h * 0.92
    const pb = { x: g.W / 2 - ph * 0.25, y: area.y + (area.h - ph) / 2, w: ph * 0.5, h: ph }
    media(g, p, pb, age, life)
    items.forEach((it, i) => {
      const left = i % 2 === 0
      const k = easeSoft(prog(age, 0.3 + i * 0.18, 0.45))
      const y = pb.y + pb.h * (0.2 + i * 0.2) + Math.sin(g.t * 1.6 + i) * g.S * 0.006
      const fs = g.S * 0.044
      const w = Math.max(lineWidth(g.ctx, it.text, opt(L.head, fs, '')), g.S * 0.1) + fs * 3
      const x = left ? Math.max(m * 0.5, pb.x - w * 0.7) : Math.min(g.W - m * 0.5 - w, pb.x + pb.w - w * 0.3)
      g.ctx.save()
      g.ctx.globalAlpha *= Math.min(1, k * 1.5)
      g.ctx.translate(x + w / 2, y)
      g.ctx.scale(lerp(0.6, 1, k), lerp(0.6, 1, k))
      soft(g.ctx, g.S * 0.03, 0.25, g.S * 0.008, () => fillRR(g.ctx, { x: -w / 2, y: -fs * 1.1, w, h: fs * 2.2 }, fs * 1.1, L.panel))
      if (it.icon) tabler(g.ctx, it.icon, -w / 2 + fs * 1.2, 0, fs * 1.2, L.accent, { lw: 2 })
      drawLine(g.ctx, it.text, -w / 2 + fs * 2.2, 0, 'left', opt(L.head, fs, L.ink))
      g.ctx.restore()
    })
    return
  }
  if (p) {
    const mh = g.land ? area.h : area.h * 0.42
    const mb = g.land ? fitIn({ x: area.x, y: area.y, w: area.w * 0.5, h: mh }, arOf(p)) : fitIn({ x: area.x, y: area.y, w: area.w, h: mh }, arOf(p))
    media(g, p, mb, age, life)
    area = g.land ? { x: area.x + area.w * 0.54, y: area.y, w: area.w * 0.46, h: area.h } : { x: area.x, y: area.y + mh + m * 0.5, w: area.w, h: area.h - mh - m * 0.5 }
  }
  const n = items.length
  const cols = g.land && !p ? n : 1
  const rows = Math.ceil(n / cols)
  const gap = g.S * 0.025
  const cw = (area.w - gap * (cols - 1)) / cols
  const ch = Math.min((area.h - gap * (rows - 1)) / rows, cols > 1 ? area.h : g.S * 0.22)
  const top = area.y + (area.h - (ch * rows + gap * (rows - 1))) / 2
  items.forEach((it, i) => {
    const c = i % cols
    const r = Math.floor(i / cols)
    const b = { x: area.x + c * (cw + gap), y: top + r * (ch + gap), w: cw, h: ch }
    const k = easeOut(prog(age, 0.15 + i * 0.14, 0.45))
    if (k <= 0) return
    g.ctx.save()
    g.ctx.globalAlpha *= k
    g.ctx.translate(0, (1 - k) * g.S * 0.04)
    panel(g, b)
    const vertical = cols > 1
    const ir = Math.min(b.h * (vertical ? 0.16 : 0.26), g.S * 0.05)
    const ix = vertical ? b.x + b.w / 2 : b.x + ir + b.h * 0.22
    const iy = vertical ? b.y + b.h * 0.3 : b.y + b.h / 2
    iconMark(g, it.icon || 'check', ix, iy, ir, 1)
    const ta = vertical ? { x: b.x + b.w * 0.08, y: b.y + b.h * 0.48, w: b.w * 0.84, h: b.h * 0.44 } : { x: ix + ir + b.h * 0.2, y: b.y, w: b.x + b.w - (ix + ir + b.h * 0.2) - b.h * 0.15, h: b.h }
    headNote(g, { ...s, text: it.text, note: it.note }, ta, 9, vertical ? 'center' : 'left', g.S * 0.06)
    g.ctx.restore()
  })
}

function shotMedia(g: G, s: Shot, age: number, life: number): void {
  const L = g.L
  const p = g.pict(s.mats[0] ?? 1)
  if (L.frame === 'bleed' || L.frame === 'cinema') {
    media(g, p, { x: 0, y: 0, w: g.W, h: g.H }, age, life)
    if (s.text) {
      const gr = g.ctx.createLinearGradient(0, g.H * 0.6, 0, g.H)
      gr.addColorStop(0, 'rgba(0,0,0,0)')
      gr.addColorStop(1, 'rgba(0,0,0,0.6)')
      g.ctx.fillStyle = gr
      g.ctx.fillRect(0, g.H * 0.6, g.W, g.H * 0.4)
      const hd = fitLines(g, L.head, s.text, g.W - M(g) * 2, g.S * (L.id === 'hype' ? 0.16 : 0.07))
      textBlock(g, hd.lines, g.W / 2, g.H * (L.id === 'film' ? 0.8 : 0.78), 'center', opt(L.head, hd.size, '#ffffff', L.accent), age, 0.2)
      if (s.note) {
        const nt = fitLines(g, L.body, s.note, g.W - M(g) * 2, g.S * 0.034)
        textBlock(g, nt.lines, g.W / 2, g.H * 0.78 + hd.size * 0.9 + nt.size, 'center', opt(L.body, nt.size, 'rgba(255,255,255,0.8)'), age, 0.4)
      }
    }
    return
  }
  const ar = L.frame === 'phone' ? 0.5 : L.frame === 'laptop' ? 1.5 : L.frame === 'circle' ? 1 : arOf(p)
  const cap = s.text ? g.S * 0.16 : 0
  const area = { x: M(g), y: M(g) * 1.6, w: g.W - M(g) * 2, h: g.H - M(g) * 3.2 - cap }
  const b = fitIn(area, ar)
  const k = easeOut(prog(age, 0, 0.6))
  const scr = media(g, p, { x: b.x + (b.w * (1 - lerp(0.92, 1, k))) / 2, y: b.y + (b.h * (1 - lerp(0.92, 1, k))) / 2, w: b.w * lerp(0.92, 1, k), h: b.h * lerp(0.92, 1, k) }, age, life)
  if (L.id === 'app') {
    // 点一下：屏幕中间一圈涟漪
    const q = (age * 0.8) % 1
    ring(g.ctx, scr.x + scr.w / 2, scr.y + scr.h * 0.55, g.S * (0.02 + q * 0.07), g.S * 0.006, rgba('#ffffff', 0.85 * (1 - q)))
    circle(g.ctx, scr.x + scr.w / 2, scr.y + scr.h * 0.55, g.S * 0.018, rgba('#ffffff', 0.7))
  }
  if (s.text) {
    const ta = { x: M(g), y: b.y + b.h + g.S * 0.02, w: g.W - M(g) * 2, h: cap }
    headNote(g, s, ta, age, 'center', g.S * 0.07, 0.25)
  }
}

function shotGallery(g: G, s: Shot, age: number, life: number): void {
  const L = g.L
  const ps = (s.mats.length ? s.mats : [1, 2, 3]).slice(0, 6)
  const n = ps.length
  const m = M(g)
  const cap = s.text ? g.S * 0.14 : 0
  const area = { x: m, y: m * 1.6 + cap, w: g.W - m * 2, h: g.H - m * 3.2 - cap }
  if (s.text) {
    const hd = fitLines(g, L.head, s.text, area.w, g.S * 0.075)
    textBlock(g, hd.lines, g.W / 2, m * 1.6 + cap / 2, 'center', opt(L.head, hd.size, L.ink, L.accent), age, 0)
  }
  const gap = L.frame === 'bleed' ? g.S * 0.008 : g.S * 0.025
  const boxes: Box[] = []
  const grid = (cols: number, rows: number, a: Box): void => {
    const w = (a.w - gap * (cols - 1)) / cols
    const h = (a.h - gap * (rows - 1)) / rows
    for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) boxes.push({ x: a.x + c * (w + gap), y: a.y + r * (h + gap), w, h })
  }
  if (n === 2) grid(g.land ? 2 : 1, g.land ? 1 : 2, area)
  else if (n === 3) {
    const big = g.land ? { ...area, w: area.w * 0.6 } : { ...area, h: area.h * 0.55 }
    boxes.push(big)
    grid(g.land ? 1 : 2, g.land ? 2 : 1, g.land ? { x: area.x + big.w + gap, y: area.y, w: area.w - big.w - gap, h: area.h } : { x: area.x, y: area.y + big.h + gap, w: area.w, h: area.h - big.h - gap })
  } else if (n === 4) grid(2, 2, area)
  else grid(g.land ? 3 : 2, g.land ? 2 : 3, area)
  boxes.slice(0, n).forEach((b, i) => {
    const k = easeOut(prog(age, i * 0.1, 0.5))
    if (k <= 0) return
    const p = g.pict(ps[i] as number)
    const bb = { x: b.x + (b.w * (1 - lerp(0.85, 1, k))) / 2, y: b.y + (b.h * (1 - lerp(0.85, 1, k))) / 2, w: b.w * lerp(0.85, 1, k), h: b.h * lerp(0.85, 1, k) }
    withAlpha(g, Math.min(1, k * 1.5), (gg) => media(gg as G, p, bb, age, life, L.frame === 'laptop' || L.frame === 'phone' || L.frame === 'circle' ? 'card' : L.frame))
    if (L.id === 'editorial') drawLine(g.ctx, String(i + 1).padStart(2, '0'), b.x, b.y + b.h + g.S * 0.025, 'left', { size: g.S * 0.022, weight: 600, fam: 'mono', color: L.sub })
  })
}

function shotStat(g: G, s: Shot, age: number): void {
  const L = g.L
  const val = countUp(s.value || s.text, prog(age, 0.1, 1.1))
  const cy = g.H * (g.land ? 0.46 : 0.44)
  const numSize = fitText(g.ctx, [upper(L.num, s.value || s.text)], opt(L.num, g.S * 0.26, ''), g.W - M(g) * 2)
  if (L.id === 'data') {
    // 数据风格：数字下面一排柱子长上来 + 一圈进度环
    const n = 7
    const bw = (g.W - M(g) * 2) / n
    for (let i = 0; i < n; i += 1) {
      const h = g.H * 0.18 * (0.3 + 0.7 * hash(i * 3.3 + s.idx)) * (i === n - 1 ? 1.25 : 1) * easeOut(prog(age, 0.1 + i * 0.06, 0.6))
      fillRR(g.ctx, { x: M(g) + i * bw + bw * 0.18, y: g.H * 0.86 - h, w: bw * 0.64, h }, bw * 0.08, i === n - 1 ? L.accent : rgba(L.ink, 0.12))
    }
  }
  if (s.icon) iconMark(g, s.icon, g.W / 2, cy - numSize * 0.95, g.S * 0.05, prog(age, 0, 0.4))
  textLine(g, val, g.W / 2, cy, 'center', opt(L.num, numSize, L.accent), prog(age, 0.05, 0.35), 'rise')
  const lb = fitLines(g, L.head, s.text && s.value ? s.text : s.note, g.W - M(g) * 2, g.S * 0.06)
  textBlock(g, lb.lines, g.W / 2, cy + numSize * 0.75 + lb.size * 0.6, 'center', opt(L.head, lb.size, L.ink), age, 0.35)
  if (s.value && s.note) {
    const nt = fitLines(g, L.body, s.note, g.W - M(g) * 2, g.S * 0.032)
    textBlock(g, nt.lines, g.W / 2, cy + numSize * 0.75 + lb.size * 1.3 + nt.size * 1.2, 'center', opt(L.body, nt.size, L.sub), age, 0.5)
  }
}

function shotQuote(g: G, s: Shot, age: number, life: number): void {
  const L = g.L
  const m = M(g)
  const b = g.land ? { x: g.W * 0.16, y: g.H * 0.18, w: g.W * 0.68, h: g.H * 0.64 } : { x: m, y: g.H * 0.26, w: g.W - m * 2, h: g.H * 0.46 }
  const k = easeOut(prog(age, 0, 0.5))
  g.ctx.save()
  g.ctx.translate(0, (1 - k) * g.S * 0.05)
  g.ctx.globalAlpha *= k
  panel(g, b)
  drawLine(g.ctx, '“', b.x + b.w * 0.1, b.y + g.S * 0.07, 'center', { size: g.S * 0.18, weight: 800, fam: 'serif', color: rgba(L.accent, 0.5) })
  const q = fitLines(g, L.head, s.text, b.w * 0.82, g.S * 0.07)
  textBlock(g, q.lines, b.x + b.w / 2, b.y + b.h * 0.44, 'center', opt(L.head, q.size, L.ink, L.accent), age, 0.2, 1.3)
  const stars = s.stars || 5
  const sr = g.S * 0.022
  for (let i = 0; i < 5; i += 1) {
    const kk = easeSoft(prog(age, 0.5 + i * 0.08, 0.3))
    tabler(g.ctx, 'star', b.x + b.w / 2 + (i - 2) * sr * 2.6, b.y + b.h * 0.15, sr * 2 * kk, i < stars ? '#ffb400' : rgba(L.ink, 0.2), { fill: true })
  }
  const p = s.mats.length ? g.pict(s.mats[0] as number) : null
  const ay = b.y + b.h * 0.82
  const ar = g.S * 0.04
  const nt = fitLines(g, L.body, s.note, b.w * 0.6, g.S * 0.032)
  const nw = nt.lines[0] ? lineWidth(g.ctx, nt.lines[0], opt(L.body, nt.size, '')) : 0
  const x0 = b.x + b.w / 2 - (nw + (p ? ar * 2.6 : 0)) / 2
  if (p) {
    g.ctx.save()
    g.ctx.beginPath()
    g.ctx.arc(x0 + ar, ay, ar, 0, Math.PI * 2)
    g.ctx.clip()
    coverPict(g.ctx, p, { x: x0, y: ay - ar, w: ar * 2, h: ar * 2 })
    g.ctx.restore()
  }
  if (nt.lines[0]) textLine(g, nt.lines[0], x0 + (p ? ar * 2.6 : 0), ay, 'left', opt(L.body, nt.size, L.sub), prog(age, 0.6, 0.4), 'rise')
  g.ctx.restore()
  void life
}

function shotCompare(g: G, s: Shot, age: number, life: number): void {
  const L = g.L
  const m = M(g)
  const pa = g.pict(s.mats[0] ?? 1)
  const pb = g.pict(s.mats[1] ?? 2)
  const gap = g.S * 0.02
  const area = { x: m, y: m * 1.6, w: g.W - m * 2, h: g.H - m * 3.2 }
  const a = g.land ? { x: area.x, y: area.y, w: (area.w - gap) / 2, h: area.h } : { x: area.x, y: area.y, w: area.w, h: (area.h - gap) / 2 }
  const b = g.land ? { ...a, x: a.x + a.w + gap } : { ...a, y: a.y + a.h + gap }
  const fr: Frame = L.frame === 'phone' || L.frame === 'laptop' || L.frame === 'circle' ? 'card' : L.frame
  // 左（上）：去色 + 红叉；右（下）：原色 + 绿勾，从中间扫过去
  g.ctx.save()
  g.ctx.filter = 'grayscale(0.85) brightness(0.9)'
  media(g, pa, a, age, life, fr)
  g.ctx.restore()
  const k = easeInOut(prog(age, 0.35, 0.6))
  g.ctx.save()
  g.ctx.beginPath()
  if (g.land) g.ctx.rect(b.x, b.y, b.w * k, b.h)
  else g.ctx.rect(b.x, b.y, b.w, b.h * k)
  g.ctx.clip()
  media(g, pb, b, age, life, fr)
  g.ctx.restore()
  const tag = (box: Box, text: string, ic: string, col: string, kk: number): void => {
    if (kk <= 0) return
    const fs = g.S * 0.036
    const w = lineWidth(g.ctx, text, opt(L.head, fs, '')) + fs * 3.2
    const x = box.x + g.S * 0.03
    const y = box.y + g.S * 0.03
    g.ctx.save()
    g.ctx.globalAlpha *= kk
    fillRR(g.ctx, { x, y, w, h: fs * 2 }, fs, col)
    tabler(g.ctx, ic, x + fs * 1.1, y + fs, fs * 1.2, '#ffffff', { lw: 2.6 })
    drawLine(g.ctx, text, x + fs * 2.1, y + fs, 'left', opt(L.head, fs, '#ffffff'))
    g.ctx.restore()
  }
  tag(a, s.text || 'BEFORE', 'x', '#e03131', prog(age, 0.1, 0.3))
  tag(b, s.note || 'AFTER', 'check', '#2f9e44', prog(age, 0.8, 0.3))
}

function shotPrice(g: G, s: Shot, age: number, life: number): void {
  const L = g.L
  const p = s.mats.length ? g.pict(s.mats[0] as number) : null
  const m = M(g)
  if (p) {
    const b = g.land ? fitIn({ x: m, y: m * 1.5, w: g.W * 0.46, h: g.H - m * 3 }, L.frame === 'phone' ? 0.5 : arOf(p)) : fitIn({ x: m, y: m * 1.6, w: g.W - m * 2, h: g.H * 0.42 }, L.frame === 'phone' ? 0.5 : arOf(p))
    media(g, p, b, age, life, L.frame === 'circle' || L.frame === 'phone' ? L.frame : L.frame === 'bleed' ? 'card' : L.frame)
  }
  const area = p ? (g.land ? { x: g.W * 0.54, y: g.H * 0.15, w: g.W * 0.4, h: g.H * 0.7 } : { x: m, y: g.H * 0.52, w: g.W - m * 2, h: g.H * 0.42 }) : { x: m, y: g.H * 0.2, w: g.W - m * 2, h: g.H * 0.6 }
  const cx = area.x + area.w / 2
  const price = s.value || s.text
  const ps = fitText(g.ctx, [price], opt(L.num, g.S * 0.22, ''), area.w * 0.9)
  const cy = area.y + area.h * 0.38
  if (L.id === 'launch') {
    // 爆炸贴：价格后面一颗转着的星形贴纸
    const r = ps * 1.05
    g.ctx.save()
    g.ctx.translate(cx, cy)
    g.ctx.rotate(g.t * 0.4)
    g.ctx.fillStyle = L.accent
    g.ctx.beginPath()
    for (let i = 0; i < 32; i += 1) {
      const rr = i % 2 ? r * 0.86 : r
      const a = (i / 32) * Math.PI * 2
      if (i) g.ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
      else g.ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
    }
    g.ctx.closePath()
    g.ctx.fill()
    g.ctx.restore()
  }
  textLine(g, price, cx, cy, 'center', opt(L.num, ps, L.id === 'launch' ? '#ffffff' : L.accent), prog(age, 0, 0.4), 'scale')
  let below = cy + ps * (L.id === 'launch' ? 1.2 : 0.6)
  if (s.note) {
    const fs = g.S * 0.04
    const nw = lineWidth(g.ctx, s.note, opt(L.body, fs, ''))
    const ny = below + fs * 0.6
    textLine(g, s.note, cx, ny, 'center', opt(L.body, fs, L.sub), prog(age, 0.3, 0.4), 'rise')
    bar(g.ctx, cx - nw / 2, ny - fs * 0.05, nw * easeOut(prog(age, 0.6, 0.3)), Math.max(2, fs * 0.08), L.sub, false)
    below = ny + fs
  }
  // 按钮放在原价下面，不和它挤在一起
  button(g, s.value ? s.text : '', cx, Math.max(area.y + area.h * 0.82, below + g.S * 0.07), age, 0.5)
}

/** 按钮上的字：亮底用黑字、暗底用白字 */
function onColor(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return '#ffffff'
  const v = parseInt(m[1] as string, 16)
  const lum = (0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255
  return lum > 0.62 ? '#000000' : '#ffffff'
}

/** 行动按钮（一直轻轻呼吸） */
function button(g: G, text: string, cx: number, cy: number, age: number, delay: number): void {
  if (!text) return
  const L = g.L
  const fs = g.S * 0.045
  const w = lineWidth(g.ctx, upper(L.head, text), opt(L.head, fs, '')) + fs * 3.4
  const h = fs * 2.3
  const k = easeSoft(prog(age, delay, 0.45))
  if (k <= 0) return
  const br = 1 + Math.sin(g.t * 4) * 0.03
  g.ctx.save()
  g.ctx.translate(cx, cy)
  g.ctx.scale(k * br, k * br)
  soft(g.ctx, g.S * 0.03, 0.3, g.S * 0.01, () => fillRR(g.ctx, { x: -w / 2, y: -h / 2, w, h }, L.frame === 'hud' || L.frame === 'print' ? fs * 0.2 : h / 2, L.accent))
  drawLine(g.ctx, upper(L.head, text), -fs * 0.6, 0, 'center', opt(L.head, fs, onColor(L.accent)))
  tabler(g.ctx, 'arrow-right', w / 2 - fs * 1.3, 0, fs * 1.1, onColor(L.accent), { lw: 2.4 })
  g.ctx.restore()
}

function shotCta(g: G, s: Shot, age: number): void {
  const L = g.L
  const m = M(g)
  const cy = g.H * 0.42
  if (s.icon) iconMark(g, s.icon, g.W / 2, cy - g.S * 0.2, g.S * 0.055, prog(age, 0, 0.4))
  const hd = fitLines(g, L.head, s.text || '现在就试试', g.W - m * 2, g.S * 0.13)
  textBlock(g, hd.lines, g.W / 2, cy, 'center', opt(L.head, hd.size, L.ink, L.accent), age, 0.1, 1.12)
  const bottom = cy + (hd.lines.length * hd.size * 1.12) / 2
  // 口号页默认不放按钮（宣传片不导流）；items 里写了字才出一个按钮，小字跟在按钮下面，没按钮就紧贴口号
  const hasBtn = Boolean(s.items[0]?.text)
  if (hasBtn) button(g, s.items[0]?.text ?? '', g.W / 2, bottom + g.S * 0.1, age, 0.45)
  if (s.note) {
    const nt = fitLines(g, L.body, s.note, g.W - m * 2, g.S * 0.04)
    textBlock(g, nt.lines, g.W / 2, bottom + (hasBtn ? g.S * 0.21 : g.S * 0.06), 'center', opt(L.body, nt.size, L.sub), age, 0.5)
  }
}

function shotLogo(g: G, s: Shot, age: number): void {
  const L = g.L
  const m = M(g)
  const p = s.mats.length ? g.pict(s.mats[0] as number) : null
  const k = easeOut(prog(age, 0, 0.7))
  let cy = g.H * 0.46
  if (p) {
    const r = g.S * 0.17
    const b = { x: g.W / 2 - r, y: cy - r * 1.4, w: r * 2, h: r * 2 }
    g.ctx.save()
    g.ctx.globalAlpha *= k
    g.ctx.translate(g.W / 2, b.y + r)
    g.ctx.scale(lerp(0.8, 1, k), lerp(0.8, 1, k))
    g.ctx.translate(-g.W / 2, -(b.y + r))
    containPict(g.ctx, p, b)
    g.ctx.restore()
    cy = b.y + b.h + g.S * 0.1
  }
  const hd = fitLines(g, L.head, s.text || g.brand || g.title, g.W - m * 2, g.S * 0.12)
  textBlock(g, hd.lines, g.W / 2, cy, 'center', opt(L.head, hd.size, L.ink, L.accent), age, 0.15, 1.1)
  const hh = (hd.lines.length * hd.size * 1.1) / 2
  bar(g.ctx, g.W / 2 - g.S * 0.04 * easeOut(prog(age, 0.5, 0.5)), cy + hh + g.S * 0.03, g.S * 0.08 * easeOut(prog(age, 0.5, 0.5)), Math.max(3, g.S * 0.005), L.accent)
  if (s.note) {
    const nt = fitLines(g, L.body, s.note, g.W - m * 2, g.S * 0.038)
    textBlock(g, nt.lines, g.W / 2, cy + hh + g.S * 0.1, 'center', opt(L.body, nt.size, L.sub), age, 0.6)
  }
}

// ── 作品展示 works（风格 15–19 的招牌镜头：一镜里轮流介绍好几个作品 / 产品 / 剪辑风格） ──
// 「works @1+2+3+4 ~名字/说明 ~名字/说明…」：第 k 张素材配第 k 条名字；开头一小段总览、中间每个作品一段、结尾收回总览。

type Work = { p: Pict | null; name: string; note: string; no: number }
function worksOf(g: G, s: Shot): Work[] {
  const mats = s.mats.length ? s.mats : [1, 2, 3, 4]
  const n = clamp(Math.max(mats.length, s.items.length), 1, 8)
  return Array.from({ length: n }, (_, i) => {
    const it = s.items[i]
    return { p: g.pict(mats[i % mats.length] as number), name: it?.text ?? '', note: it?.note ?? '', no: i + 1 }
  })
}
/** 作品镜头的时间轴：i = -1 开头总览（f 0..1）、0..n-1 第几个作品（u 这一段过了几秒）、n 结尾收回（f 0..1） */
function worksClock(age: number, life: number, n: number, lead: number, tail: number): { i: number; f: number; u: number; per: number } {
  const ld = Math.min(lead, life * 0.22)
  const tl = Math.min(tail, life * 0.18)
  const per = Math.max(0.3, (life - ld - tl) / Math.max(1, n))
  if (age < ld) return { i: -1, f: age / Math.max(0.01, ld), u: age, per }
  const k = (age - ld) / per
  if (k >= n) return { i: n, f: clamp01((age - ld - per * n) / Math.max(0.01, tl)), u: age - ld - per * n, per }
  const i = Math.floor(k)
  return { i, f: k - i, u: (k - i) * per, per }
}
const nn = (k: number): string => String(Math.max(0, Math.round(k))).padStart(2, '0')

/** 作品说明：编号「03 / 06」+ 名字 + 一行说明（u = 这一段过了几秒，字按它入场） */
function workCaption(g: G, w: Work, n: number, area: Box, u: number, align: CanvasTextAlign, light = false, showNo = true): void {
  const L = g.L
  const x = align === 'center' ? area.x + area.w / 2 : area.x
  const ink = light ? '#ffffff' : L.ink
  const sub = light ? 'rgba(255,255,255,0.8)' : L.sub
  const isz = g.S * 0.026
  const name = fitLines(g, L.head, w.name || `作品 ${nn(w.no)}`, area.w, Math.min(g.S * 0.075, area.h * 0.36))
  const note = w.note ? fitLines(g, L.body, w.note, area.w, g.S * 0.034) : { lines: [] as string[], size: 0 }
  const hName = name.lines.length * name.size * 1.12
  const hNote = note.lines.length * note.size * 1.35
  const top0 = showNo ? isz * 1.9 : 0
  const total = top0 + hName + (hNote ? hNote + note.size * 0.5 : 0)
  let y = area.y + Math.max(0, (area.h - total) / 2)
  if (showNo) textLine(g, `${nn(w.no)} / ${nn(n)}`, x, y + isz / 2, align, { size: isz, weight: 700, fam: 'mono', color: L.accent }, prog(u, 0, 0.35), 'rise')
  y += top0
  textBlock(g, name.lines, x, y + hName / 2, align, opt(L.head, name.size, ink, L.accent), u, 0.08, 1.12)
  y += hName + note.size * 0.5
  if (hNote) textBlock(g, note.lines, x, y + hNote / 2, align, opt(L.body, note.size, sub), u, 0.22, 1.35)
}
/** 一段作品说明的透明度：换下一个之前先淡掉 */
const capAlpha = (u: number, per: number, delay = 0): number => easeOut(prog(u, delay, 0.3)) * (1 - easeInOut(prog(u, per - 0.28, 0.25)))

/** 通用：一次一个作品放大（按风格的画框），下面编号 + 名字 + 说明（风格 3–14 用 works 时） */
function worksSpot(g: G, s: Shot, age: number, life: number): void {
  const L = g.L
  const ws = worksOf(g, s)
  const n = ws.length
  const c = worksClock(age, life, n, 0, 0)
  const i = clamp(c.i, 0, n - 1)
  const w = ws[i] as Work
  const m = M(g)
  const k = easeOut(prog(c.u, 0, 0.45))
  if (L.frame === 'bleed' || L.frame === 'cinema') {
    withAlpha(g, i === 0 ? 1 : Math.min(1, k * 1.5), (gg) => media(gg as G, w.p, { x: 0, y: 0, w: g.W, h: g.H }, c.u, c.per))
    const gr = g.ctx.createLinearGradient(0, g.H * 0.5, 0, g.H)
    gr.addColorStop(0, 'rgba(0,0,0,0)')
    gr.addColorStop(1, 'rgba(0,0,0,0.75)')
    g.ctx.fillStyle = gr
    g.ctx.fillRect(0, g.H * 0.5, g.W, g.H * 0.5)
    withAlpha(g, capAlpha(c.u, i === n - 1 ? c.per + 1 : c.per, 0.1), () => workCaption(g, w, n, { x: m, y: g.H * 0.7, w: g.W - m * 2, h: g.H * 0.22 }, c.u - 0.1, 'center', true))
    return
  }
  const fr: Frame = L.frame === 'phone' || L.frame === 'laptop' || L.frame === 'circle' ? 'card' : L.frame
  const cap = g.H * (g.land ? 0.26 : 0.22)
  const area = { x: m, y: m * 1.5, w: g.W - m * 2, h: g.H - m * 2.6 - cap }
  const b = fitIn(area, arOf(w.p))
  const sc = lerp(0.9, 1, k)
  const bb = { x: b.x + (b.w * (1 - sc)) / 2, y: b.y + (b.h * (1 - sc)) / 2 + (1 - k) * g.S * 0.03, w: b.w * sc, h: b.h * sc }
  withAlpha(g, Math.min(1, k * 1.5), (gg) => media(gg as G, w.p, bb, c.u, c.per, fr))
  withAlpha(g, capAlpha(c.u, i === n - 1 ? c.per + 1 : c.per, 0.1), () => workCaption(g, w, n, { x: m, y: b.y + b.h + g.S * 0.02, w: g.W - m * 2, h: cap }, c.u - 0.1, 'center'))
}

/** 结尾收回总览时：压一层暗 / 亮，中间大标题 + 一行小字（s.text / s.note） */
function worksEnd(g: G, s: Shot, k: number, u: number): void {
  if (!s.text || k <= 0.01) return
  g.ctx.save()
  g.ctx.globalAlpha *= k
  g.ctx.fillStyle = rgba(g.L.bg, g.L.dark ? 0.62 : 0.72)
  g.ctx.fillRect(0, 0, g.W, g.H)
  g.ctx.restore()
  const m = M(g)
  headNote(g, s, { x: m, y: g.H * 0.3, w: g.W - m * 2, h: g.H * 0.4 }, u, 'center', g.S * 0.12, 0)
}

/** 风格 15 作品墙：满屏网格，镜头飞进一格放大，旁边说明；再飞下一格；最后拉回整面墙 */
function worksWall(g: G, s: Shot, age: number, life: number): void {
  const { ctx, W, H, S } = g
  const ws = worksOf(g, s)
  const n = ws.length
  const c = worksClock(age, life, n, 0.9, 1.1)
  const cols = g.land ? 4 : 3
  const rows = g.land ? 3 : 4
  const m = S * 0.03
  const gap = S * 0.016
  const tw = (W - m * 2 - gap * (cols - 1)) / cols
  const th = (H - m * 2 - gap * (rows - 1)) / rows
  const tiles = Array.from({ length: cols * rows }, (_, j) => ({ x: m + (j % cols) * (tw + gap), y: m + Math.floor(j / cols) * (th + gap), w: tw, h: th, wk: (j + Math.floor(j / cols)) % n }))
  // 每个作品选离屏幕中心最近的那一格当主角
  const hero = ws.map((_, i) => {
    let best = tiles[0] as (typeof tiles)[number]
    let bd = Infinity
    for (const t of tiles) {
      if (t.wk !== i) continue
      const d = Math.hypot(t.x + t.w / 2 - W / 2, t.y + t.h / 2 - H / 2)
      if (d < bd) {
        bd = d
        best = t
      }
    }
    return best
  })
  const z1 = Math.min((W * (g.land ? 0.5 : 0.84)) / tw, (H * (g.land ? 0.64 : 0.52)) / th)
  const fx = g.land ? 0.34 : 0.5
  const fy = g.land ? 0.47 : 0.4
  type Cam = { cx: number; cy: number; z: number }
  const over: Cam = { cx: W / 2, cy: H / 2, z: 1 }
  const camOf = (i: number): Cam => {
    const t = hero[i] as Box
    return { cx: t.x + t.w / 2 + (W / 2 - W * fx) / z1, cy: t.y + t.h / 2 + (H / 2 - H * fy) / z1, z: z1 }
  }
  const mix2 = (a: Cam, b: Cam, u: number, dip: number): Cam => ({
    cx: lerp(a.cx, b.cx, u),
    cy: lerp(a.cy, b.cy, u),
    z: Math.exp(lerp(Math.log(a.z), Math.log(b.z), u)) * (1 - dip * Math.sin(Math.PI * u))
  })
  const mv = Math.min(0.8, c.per * 0.4)
  let cam = over
  let focus = 0
  let fi = -1
  if (c.i < 0) cam = { ...over, z: 1 + 0.02 * c.f }
  else if (c.i < n) {
    const u = easeInOut(clamp01(c.u / mv))
    cam = mix2(c.i === 0 ? over : camOf(c.i - 1), camOf(c.i), u, c.i === 0 ? 0 : 0.3)
    cam = { ...cam, z: cam.z * (1 + 0.035 * clamp01((c.u - mv) / Math.max(0.3, c.per - mv))) }
    focus = c.i === 0 ? u : 1 - 0.6 * Math.sin(Math.PI * u)
    fi = c.i
  } else {
    const u = easeInOut(clamp01(c.f * 1.5))
    cam = mix2(camOf(n - 1), over, u, 0)
    focus = 1 - u
    fi = n - 1
  }
  const tileAt = (t: (typeof tiles)[number], j: number, shadow: boolean): void => {
    const k = easeOut(prog(age, 0.05 + hash(j * 1.7) * 0.5, 0.4))
    if (k <= 0) return
    const sc = lerp(0.82, 1, k)
    const b = { x: t.x + (t.w * (1 - sc)) / 2, y: t.y + (t.h * (1 - sc)) / 2, w: t.w * sc, h: t.h * sc }
    const p = (ws[t.wk] as Work).p
    ctx.save()
    ctx.globalAlpha *= Math.min(1, k * 1.5)
    if (shadow) soft(ctx, S * 0.03 / cam.z, 0.5, S * 0.006 / cam.z, () => fillRR(ctx, b, S * 0.012, '#000000'))
    if (p) coverPict(ctx, p, b, { r: S * 0.012, zoom: 1.04 })
    else placeholder(g, b, S * 0.012)
    ctx.restore()
  }
  const inCam = (fn: () => void): void => {
    ctx.save()
    ctx.translate(W / 2, H / 2)
    ctx.scale(cam.z, cam.z)
    ctx.translate(-cam.cx, -cam.cy)
    fn()
    ctx.restore()
  }
  inCam(() => tiles.forEach((t, j) => tileAt(t, j, false)))
  if (fi >= 0 && focus > 0.01) {
    ctx.save()
    ctx.fillStyle = `rgba(0,0,0,${(0.66 * focus).toFixed(3)})`
    ctx.fillRect(0, 0, W, H)
    ctx.restore()
    const ht = hero[fi] as (typeof tiles)[number]
    inCam(() => tileAt(ht, tiles.indexOf(ht), true))
  }
  // 说明：竖屏在放大那格下面、横屏在右边
  if (c.i >= 0 && c.i < n) {
    const w = ws[c.i] as Work
    const area = g.land ? { x: W * fx + (tw * z1) / 2 + S * 0.06, y: H * 0.22, w: W - (W * fx + (tw * z1) / 2 + S * 0.06) - M(g), h: H * 0.5 } : { x: M(g), y: H * fy + (th * z1) / 2 + S * 0.04, w: W - M(g) * 2, h: H * 0.2 }
    // 说明区垫一层底色（压暗的格子还在后面，字直接压上去太花）
    ctx.save()
    ctx.globalAlpha *= clamp01(focus * 1.4)
    if (g.land) {
      const x0 = area.x - S * 0.04
      const gr = ctx.createLinearGradient(x0, 0, x0 + S * 0.06, 0)
      gr.addColorStop(0, rgba(g.L.bg, 0))
      gr.addColorStop(1, rgba(g.L.bg, 0.9))
      ctx.fillStyle = gr
      ctx.fillRect(x0, 0, S * 0.06, H)
      ctx.fillStyle = rgba(g.L.bg, 0.9)
      ctx.fillRect(x0 + S * 0.06, 0, W, H)
    } else {
      const y0 = area.y - S * 0.02
      const gr = ctx.createLinearGradient(0, y0, 0, y0 + S * 0.05)
      gr.addColorStop(0, rgba(g.L.bg, 0))
      gr.addColorStop(1, rgba(g.L.bg, 0.9))
      ctx.fillStyle = gr
      ctx.fillRect(0, y0, W, S * 0.05)
      ctx.fillStyle = rgba(g.L.bg, 0.9)
      ctx.fillRect(0, y0 + S * 0.05, W, H)
    }
    ctx.restore()
    withAlpha(g, capAlpha(c.u, c.i === n - 1 ? c.per + 1 : c.per, mv * 0.7), () => workCaption(g, w, n, area, c.u - mv * 0.7, g.land ? 'left' : 'center'))
  }
  if (c.i >= n) worksEnd(g, s, easeOut(prog(c.u, 0.25, 0.4)), c.u - 0.25)
}

/** 风格 16 旋转画廊：卡片围成一圈转，正前方那张最大、带倒影 */
function worksCarousel(g: G, s: Shot, age: number, life: number): void {
  const { ctx, W, H, S } = g
  const L = g.L
  const ws = worksOf(g, s)
  const n = ws.length
  const c = worksClock(age, life, n, 0.8, 1.0)
  const mv = Math.min(0.8, c.per * 0.45)
  let pos = 0
  if (c.i < 0) pos = lerp(-1.4, 0, easeOut(c.f))
  else if (c.i < n) pos = c.i === 0 ? 0 : lerp(c.i - 1, c.i, easeInOut(clamp01(c.u / mv)))
  else pos = n - 1 + 0.5 * easeInOut(c.f)
  const slots = Math.max(n, 5)
  const step = (Math.PI * 2) / slots
  const cy = H * (g.land ? 0.42 : 0.37)
  const ch = g.land ? H * 0.46 : H * 0.34
  const R0 = g.land ? W * 0.32 : W * 0.42
  const appear = c.i < 0 ? easeOut(c.f) : 1
  // 地面：前面那张底下一团柔影
  ctx.save()
  ctx.fillStyle = rgba('#000000', 0.12 * appear)
  ctx.filter = `blur(${(S * 0.03).toFixed(1)}px)`
  ctx.beginPath()
  ctx.ellipse(W / 2, cy + ch * 0.62, R0 * 0.9, ch * 0.08, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  const cards = ws.map((w, j) => {
    let a = (j - pos) * step
    a = ((((a + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI
    const depth = (Math.cos(a) + 1) / 2
    const sc = 0.4 + 0.6 * Math.pow(depth, 1.6)
    // 竖屏卡片接近方形（宽视频裁一点），横屏按素材比例
    const ar = g.land ? clamp(arOf(w.p), 0.6, 1.6) : clamp(arOf(w.p), 0.62, 1.05)
    let bw = ch * ar
    let bh = ch
    const maxW = W * (g.land ? 0.44 : 0.82)
    if (bw > maxW) {
      bw = maxW
      bh = bw / ar
    }
    const x = W / 2 + Math.sin(a) * R0
    const y = cy - (1 - depth) * H * 0.04
    // 转到侧面的卡片横向再压扁一点，看得出是围成一圈
    const sx = sc * (0.55 + 0.45 * depth)
    return { w, depth, b: { x: x - (bw * sx) / 2, y: y - (bh * sc) / 2, w: bw * sx, h: bh * sc } }
  })
    ;[...cards].sort((p, q) => p.depth - q.depth).forEach(({ w, depth, b }) => {
      ctx.save()
      ctx.globalAlpha *= appear * (0.3 + 0.7 * depth)
      soft(ctx, S * 0.04, 0.22 * depth, S * 0.012, () => fillRR(ctx, b, S * 0.022, L.panel))
      if (w.p) coverPict(ctx, w.p, b, { r: S * 0.022, zoom: 1.03 })
      else placeholder(g, b, S * 0.022)
      if (depth < 0.98) fillRR(ctx, b, S * 0.022, rgba(L.bg2, (1 - depth) * 0.55))
      // 倒影（只给靠前的几张）
      if (depth > 0.6 && w.p) {
        const rh = b.h * 0.32
        ctx.save()
        ctx.beginPath()
        ctx.rect(b.x, b.y + b.h + S * 0.008, b.w, rh)
        ctx.clip()
        ctx.globalAlpha *= 0.22 * (depth - 0.6) * 2.5
        ctx.translate(0, (b.y + b.h) * 2 + S * 0.016)
        ctx.scale(1, -1)
        coverPict(ctx, w.p, b, { r: S * 0.022, zoom: 1.03 })
        ctx.restore()
        const gr = ctx.createLinearGradient(0, b.y + b.h, 0, b.y + b.h + rh)
        gr.addColorStop(0, rgba(L.bg2, 0.35))
        gr.addColorStop(1, rgba(L.bg2, 1))
        ctx.fillStyle = gr
        ctx.fillRect(b.x - 1, b.y + b.h + S * 0.008, b.w + 2, rh)
      }
      ctx.restore()
    })
  // 说明 + 进度点
  const front = cards.reduce((p, q) => (q.depth > p.depth ? q : p), cards[0] as (typeof cards)[number])
  const capY = front.b.y + front.b.h * 1.3 + S * 0.03
  if (c.i >= 0 && c.i < n) {
    const w = ws[c.i] as Work
    withAlpha(g, capAlpha(c.u, c.i === n - 1 ? c.per + 1 : c.per, mv * 0.6), () => workCaption(g, w, n, { x: M(g), y: capY, w: W - M(g) * 2, h: H - capY - S * 0.09 }, c.u - mv * 0.6, 'center'))
  }
  const dr = S * 0.008
  const cur = clamp(c.i, 0, n - 1)
  for (let j = 0; j < n; j += 1) {
    const x = W / 2 + (j - (n - 1) / 2) * dr * 4
    const on = j === cur && c.i >= 0
    fillRR(ctx, { x: x - (on ? dr * 2.2 : dr), y: H - S * 0.06 - dr, w: on ? dr * 4.4 : dr * 2, h: dr * 2 }, dr, on ? L.accent : rgba(L.ink, 0.18 * appear))
  }
  if (c.i >= n) worksEnd(g, s, easeOut(prog(c.u, 0.2, 0.4)), c.u - 0.2)
}

/** 风格 17 胶片放映：一条带齿孔的胶片横着走，停在正中那格亮起来，别的格泛黄压暗 */
function worksReel(g: G, s: Shot, age: number, life: number): void {
  const { ctx, W, H, S } = g
  const L = g.L
  const ws = worksOf(g, s)
  const n = ws.length
  const c = worksClock(age, life, n, 0.9, 0.9)
  const mv = Math.min(0.8, c.per * 0.42)
  const sh = g.land ? H * 0.56 : H * 0.36
  const cy = g.land ? H * 0.44 : H * 0.42
  const fh = sh * 0.72
  const fw = Math.min(W * (g.land ? 0.5 : 0.76), fh * 1.42)
  const pitch = fw + sh * 0.1
  let pos = 0
  if (c.i < 0) pos = lerp(-2.6, 0, easeOut(c.f))
  else if (c.i < n) pos = c.i === 0 ? 0 : lerp(c.i - 1, c.i, easeInOut(clamp01(c.u / mv)))
  else pos = n - 1 + 2.4 * easeInOut(c.f)
  // 片基 + 齿孔
  const top = cy - sh / 2
  ctx.fillStyle = '#0a0705'
  ctx.fillRect(0, top, W, sh)
  const hs = sh * 0.105
  const hw = sh * 0.05
  const hh = sh * 0.07
  const off = (((pos * pitch) % hs) + hs) % hs
  for (let x = -off; x < W + hs; x += hs) {
    fillRR(ctx, { x, y: top + sh * 0.035, w: hw, h: hh }, hw * 0.25, L.bg2)
    fillRR(ctx, { x, y: top + sh - sh * 0.035 - hh, w: hw, h: hh }, hw * 0.25, L.bg2)
  }
  const lo = Math.floor(pos) - 3
  for (let j = lo; j <= Math.ceil(pos) + 3; j += 1) {
    const x = W / 2 + (j - pos) * pitch - fw / 2
    if (x > W || x + fw < 0) continue
    const wk = ws[((j % n) + n) % n] as Work
    const focus = clamp01(1 - Math.abs(j - pos))
    const sc = 1 + 0.05 * focus
    const b = { x: x + (fw * (1 - sc)) / 2, y: cy - (fh * sc) / 2, w: fw * sc, h: fh * sc }
    ctx.save()
    ctx.filter = focus > 0.98 ? 'none' : `sepia(${(0.7 * (1 - focus)).toFixed(2)}) brightness(${(0.5 + 0.5 * focus).toFixed(2)})`
    if (wk.p) coverPict(ctx, wk.p, b, { zoom: 1.04 + 0.03 * focus })
    else placeholder(g, b, 0)
    ctx.restore()
    if (focus > 0.5) {
      ctx.save()
      ctx.globalAlpha *= (focus - 0.5) * 2
      ctx.strokeStyle = rgba(L.accent, 0.85)
      ctx.lineWidth = Math.max(2, S * 0.003)
      ctx.strokeRect(b.x, b.y, b.w, b.h)
      ctx.restore()
    }
  }
  // 上面大号编号、下面名字和说明
  if (c.i >= 0 && c.i < n) {
    const w = ws[c.i] as Work
    const a = capAlpha(c.u, c.i === n - 1 ? c.per + 1 : c.per, mv * 0.6)
    const u = c.u - mv * 0.6
    withAlpha(g, a, () => {
      const ns = g.S * (g.land ? 0.09 : 0.1)
      textLine(g, `No.${nn(w.no)}`, W / 2, top - ns * 0.9, 'center', opt(L.num, ns, L.accent), prog(u, 0, 0.4), 'rise')
      const area = { x: M(g), y: top + sh + S * 0.03, w: W - M(g) * 2, h: g.land ? H - (top + sh) - S * 0.06 : H * 0.22 }
      workCaption(g, w, n, area, u, 'center', false, false)
    })
  } else if (c.i < 0 && s.text) {
    const area = { x: M(g), y: top + sh + S * 0.03, w: W - M(g) * 2, h: g.land ? H - (top + sh) - S * 0.06 : H * 0.22 }
    headNote(g, s, area, age, 'center', g.S * 0.08, 0.1)
  }
  if (c.i >= n) worksEnd(g, s, easeOut(prog(c.u, 0.25, 0.4)), c.u - 0.25)
}

/** 风格 18 风格目录：编号清单 + 强调色条一格格往下走，大卡片换成那一项的画面 */
function worksMenu(g: G, s: Shot, age: number, life: number): void {
  const { ctx, W, H, S } = g
  const L = g.L
  const ws = worksOf(g, s)
  const n = ws.length
  const c = worksClock(age, life, n, 0.6, 0.5)
  const m = M(g)
  const listA = g.land ? { x: m, y: H * 0.22, w: W * 0.34, h: H * 0.68 } : { x: m, y: H * 0.56, w: W - m * 2, h: H * 0.39 }
  const mediaA = g.land ? { x: W * 0.42, y: H * 0.12, w: W * 0.58 - m, h: H * 0.78 } : { x: m, y: H * 0.11, w: W - m * 2, h: H * 0.41 }
  // 表头：左边标题、右边数量，下面一道细线
  const hy = g.land ? H * 0.12 : H * 0.065
  const hk = easeOut(prog(age, 0, 0.4))
  ctx.save()
  ctx.globalAlpha *= hk
  drawLine(ctx, s.text || 'INDEX', listA.x, hy, 'left', { size: S * 0.036, weight: 800, fam: L.head.fam, color: L.ink })
  drawLine(ctx, s.note || `${nn(n)} ITEMS`, g.land ? listA.x + listA.w : W - m, hy, 'right', { size: S * 0.024, weight: 600, fam: 'mono', color: L.sub })
  ctx.fillStyle = rgba(L.ink, 0.7)
  ctx.fillRect(listA.x, hy + S * 0.035, (g.land ? listA.w : W - m * 2) * easeOut(prog(age, 0.1, 0.5)), Math.max(1, S * 0.002))
  ctx.restore()
  const ai = clamp(c.i, 0, n - 1)
  const mvK = c.i <= 0 || c.i >= n ? 1 : easeInOut(clamp01(c.u / 0.4))
  const prevI = c.i <= 0 ? 0 : c.i >= n ? n - 1 : c.i - 1
  const rh = Math.min(listA.h / n, S * 0.14)
  const yb = listA.y + lerp(prevI, ai, mvK) * rh
  const on = c.i >= 0 ? 1 : easeOut(prog(age, 0.3, 0.3))
  // 当前那一行：浅底 + 左边强调色条
  ctx.save()
  ctx.globalAlpha *= on
  fillRR(ctx, { x: listA.x - S * 0.01, y: yb + rh * 0.1, w: listA.w + S * 0.02, h: rh * 0.8 }, S * 0.012, rgba(L.accent, 0.1))
  bar(ctx, listA.x - S * 0.01, yb + rh * 0.1, S * 0.008, rh * 0.8, L.accent, false)
  ctx.restore()
  ws.forEach((w, j) => {
    const k = easeOut(prog(age, 0.08 + j * 0.06, 0.4))
    if (k <= 0) return
    const y = listA.y + j * rh + rh / 2
    const act = j === ai && c.i >= 0
    const ns = rh * 0.26
    const tx = listA.x + S * 0.03
    ctx.save()
    ctx.globalAlpha *= k
    ctx.translate((1 - k) * S * 0.03, 0)
    drawLine(ctx, nn(w.no), tx, y, 'left', { size: ns, weight: 700, fam: 'mono', color: act ? L.accent : rgba(L.ink, 0.35) })
    const nameW = listA.w - S * 0.03 - ns * 3.2
    const label = w.name || `作品 ${nn(w.no)}`
    const fs = fitText(ctx, [label], opt(L.head, rh * (act ? 0.4 : 0.34), ''), nameW)
    drawLine(ctx, label, tx + ns * 3.2, y, 'left', opt(L.head, fs, act ? L.ink : rgba(L.ink, 0.42)))
    ctx.restore()
  })
  // 大卡片：新的一项从下往上擦出来，底部压名字和说明
  const drawCard = (w: Work, u: number): void => {
    media(g, w.p, mediaA, u, c.per, 'card')
    const gh = mediaA.h * 0.42
    ctx.save()
    rrPath(ctx, mediaA.x, mediaA.y, mediaA.w, mediaA.h, S * 0.03)
    ctx.clip()
    const gr = ctx.createLinearGradient(0, mediaA.y + mediaA.h - gh, 0, mediaA.y + mediaA.h)
    gr.addColorStop(0, 'rgba(0,0,0,0)')
    gr.addColorStop(1, 'rgba(0,0,0,0.62)')
    ctx.fillStyle = gr
    ctx.fillRect(mediaA.x, mediaA.y + mediaA.h - gh, mediaA.w, gh)
    ctx.restore()
    const chip = `No.${nn(w.no)}`
    const cs = S * 0.024
    const cw = lineWidth(ctx, chip, { size: cs, weight: 700, fam: 'mono', color: '' }) + cs * 1.6
    fillRR(ctx, { x: mediaA.x + S * 0.03, y: mediaA.y + S * 0.03, w: cw, h: cs * 1.9 }, cs * 0.5, L.accent)
    drawLine(ctx, chip, mediaA.x + S * 0.03 + cw / 2, mediaA.y + S * 0.03 + cs * 0.95, 'center', { size: cs, weight: 700, fam: 'mono', color: onColor(L.accent) })
    const ta = { x: mediaA.x + S * 0.04, y: mediaA.y + mediaA.h - gh * 0.78, w: mediaA.w - S * 0.08, h: gh * 0.7 }
    const name = fitLines(g, L.head, w.name || `作品 ${nn(w.no)}`, ta.w, S * 0.06)
    const hy2 = ta.y + ta.h * (w.note ? 0.36 : 0.55)
    textBlock(g, name.lines.slice(0, 1), ta.x, hy2, 'left', opt(L.head, name.size, '#ffffff'), u, 0.15)
    if (w.note) {
      const nt = fitLines(g, L.body, w.note, ta.w, S * 0.03)
      textBlock(g, nt.lines.slice(0, 1), ta.x, hy2 + name.size * 0.6 + nt.size * 0.9, 'left', opt(L.body, nt.size, 'rgba(255,255,255,0.82)'), u, 0.3)
    }
  }
  const cur = ws[ai] as Work
  if (c.i <= 0 || c.i >= n) {
    const k = c.i < 0 ? easeOut(prog(age, 0.15, 0.45)) : 1
    withAlpha(g, k, () => drawCard(cur, c.i < 0 ? 0 : c.u + (c.i >= n ? c.per : 0)))
  } else {
    drawCard(ws[c.i - 1] as Work, c.per + c.u)
    const k = easeInOut(clamp01(c.u / 0.45))
    ctx.save()
    ctx.beginPath()
    ctx.rect(mediaA.x - S * 0.06, mediaA.y + mediaA.h * (1 - k) - S * 0.02, mediaA.w + S * 0.12, mediaA.h * k + S * 0.1)
    ctx.clip()
    drawCard(cur, c.u)
    ctx.restore()
  }
}

/** 风格 19 分屏联播：画面一格格分出来同时在播，轮到哪个它就放大成主屏，别的压暗，收回再换 */
function worksSplit(g: G, s: Shot, age: number, life: number): void {
  const { ctx, W, H, S } = g
  const L = g.L
  const ws = worksOf(g, s)
  const n = ws.length
  const c = worksClock(age, life, n, 1.2, 1.0)
  const [cols, rows] = n <= 1 ? [1, 1] : n === 2 ? (g.land ? [2, 1] : [1, 2]) : n <= 4 ? [2, 2] : n <= 6 ? (g.land ? [3, 2] : [2, 3]) : g.land ? [4, 2] : [2, 4]
  const m = S * 0.02
  const gap = S * 0.012
  const pw = (W - m * 2 - gap * (cols - 1)) / cols
  const ph = (H - m * 2 - gap * (rows - 1)) / rows
  const panes = ws.map((_, j) => ({ x: m + (j % cols) * (pw + gap), y: m + Math.floor(j / cols) * (ph + gap), w: pw, h: ph }))
  const big = g.land ? { x: m, y: m, w: W * 0.66, h: H - m * 2 } : { x: m, y: m, w: W - m * 2, h: H * 0.66 }
  let fk = 0
  const fi = c.i >= 0 && c.i < n ? c.i : -1
  if (fi >= 0) fk = easeInOut(clamp01(c.u / 0.45)) * (1 - easeInOut(clamp01((c.u - (c.per - 0.4)) / 0.4)))
  const r = S * 0.014
  const paneAt = (j: number, b: Box, lit: number): void => {
    const k = easeInOut(prog(age, 0.1 + j * 0.12, 0.45))
    if (k <= 0) return
    // 从格子中线往两边展开
    const vb = j % 2 ? { x: b.x, y: b.y + (b.h * (1 - k)) / 2, w: b.w, h: b.h * k } : { x: b.x + (b.w * (1 - k)) / 2, y: b.y, w: b.w * k, h: b.h }
    const w = ws[j] as Work
    if (w.p) coverPict(ctx, w.p, vb, { r, zoom: 1.04 })
    else placeholder(g, vb, r)
    if (lit < 0.999) fillRR(ctx, vb, r, `rgba(0,0,0,${((1 - lit) * 0.62).toFixed(3)})`)
    ctx.save()
    ctx.strokeStyle = rgba(L.accent, 0.35 + 0.5 * lit)
    ctx.lineWidth = Math.max(1.5, S * 0.0025)
    rrPath(ctx, vb.x, vb.y, vb.w, vb.h, r)
    ctx.stroke()
    ctx.restore()
    // 角上编号签
    const cs = S * 0.022
    const tag = w.name ? `${nn(w.no)}  ${w.name}` : nn(w.no)
    const tw = Math.min(vb.w - cs, lineWidth(ctx, tag, { size: cs, weight: 700, fam: 'sans', color: '' }) + cs * 1.4)
    if (k > 0.9 && vb.w > cs * 4) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(vb.x, vb.y, vb.w, vb.h)
      ctx.clip()
      fillRR(ctx, { x: vb.x + cs * 0.6, y: vb.y + cs * 0.6, w: tw, h: cs * 1.8 }, cs * 0.9, rgba('#000000', 0.55))
      drawLine(ctx, tag, vb.x + cs * 1.3, vb.y + cs * 1.5, 'left', { size: cs, weight: 700, fam: 'sans', color: '#ffffff' })
      ctx.restore()
    }
  }
  const dimAll = fi >= 0 ? fk : 0
  panes.forEach((b, j) => {
    if (j === fi) return
    paneAt(j, b, 1 - dimAll)
  })
  if (fi >= 0) {
    // 说明区垫一层底，主屏放大盖上来
    ctx.save()
    ctx.fillStyle = rgba(L.bg, 0.86 * fk)
    if (g.land) ctx.fillRect(big.x + big.w, 0, W - big.x - big.w, H)
    else ctx.fillRect(0, big.y + big.h, W, H - big.y - big.h)
    ctx.restore()
    const b = { x: lerp((panes[fi] as Box).x, big.x, fk), y: lerp((panes[fi] as Box).y, big.y, fk), w: lerp((panes[fi] as Box).w, big.w, fk), h: lerp((panes[fi] as Box).h, big.h, fk) }
    soft(ctx, S * 0.05, 0.5 * fk, S * 0.012, () => fillRR(ctx, b, r, '#000000'))
    paneAt(fi, b, 1)
    const area = g.land ? { x: big.x + big.w + S * 0.05, y: H * 0.2, w: W - (big.x + big.w + S * 0.05) - M(g) * 0.8, h: H * 0.6 } : { x: M(g), y: big.y + big.h + S * 0.03, w: W - M(g) * 2, h: H - (big.y + big.h) - S * 0.07 }
    // 主屏收回时说明先淡掉（不和亮起来的格子叠在一起）
    withAlpha(g, clamp01((fk - 0.55) / 0.45), () => workCaption(g, ws[fi] as Work, n, area, c.u - 0.3, g.land ? 'left' : 'center'))
  }
  if (c.i >= n) worksEnd(g, s, easeOut(prog(c.u, 0.2, 0.4)), c.u - 0.2)
}

const SHOT_DRAW: Record<Kind, (g: G, s: Shot, age: number, life: number) => void> = {
  works: (g, s, a, l) => (g.L.works ?? worksSpot)(g, s, a, l),
  open: shotOpen,
  feature: shotFeature,
  features: shotFeatures,
  media: shotMedia,
  gallery: shotGallery,
  stat: (g, s, a) => shotStat(g, s, a),
  quote: shotQuote,
  compare: shotCompare,
  price: shotPrice,
  cta: (g, s, a) => shotCta(g, s, a),
  logo: (g, s, a) => shotLogo(g, s, a)
}

/** 一个镜头：先铺背景，再画内容 */
function drawShot(g: G, s: Shot, age: number): void {
  g.L.back(g, s, age)
  // 卡点快剪的整屏强调色镜头：字换成黑的（黄底白字看不清）
  const gg: G = g.L.id === 'hype' && s.idx % 3 === 2 && !s.mats.length ? { ...g, L: { ...g.L, ink: '#0a0a0a', sub: '#222222', accent: '#0a0a0a' } } : g
  SHOT_DRAW[s.kind](gg, s, age, Math.max(0.5, s.end - s.t))
}

/** 新镜头怎么盖上来（k 0..1）：在旧镜头上面按转场画新镜头 */
function transIn(g: G, k: number, s: Shot, age: number): void {
  const { ctx, W, H } = g
  const tr = g.L.trans
  const e = easeInOut(k)
  ctx.save()
  if (tr === 'fade') withAlpha(g, e, (gg) => drawShot(gg as G, s, age))
  else if (tr === 'slide' || tr === 'page') {
    const x = (1 - e) * W * (tr === 'page' ? 1 : 0.35)
    if (tr === 'page') soft(ctx, g.S * 0.06, 0.4, 0, () => ctx.fillRect(x, 0, W, H))
    ctx.translate(x, 0)
    if (tr === 'slide') withAlpha(g, Math.min(1, e * 1.5), (gg) => drawShot(gg as G, s, age))
    else {
      ctx.beginPath()
      ctx.rect(0, 0, W, H)
      ctx.clip()
      drawShot(g, s, age)
    }
  } else if (tr === 'push') {
    ctx.translate(0, (1 - e) * H * 0.12)
    withAlpha(g, e, (gg) => drawShot(gg as G, s, age))
  } else if (tr === 'iris') {
    ctx.beginPath()
    ctx.arc(W / 2, H / 2, Math.hypot(W, H) * 0.55 * e, 0, Math.PI * 2)
    ctx.clip()
    drawShot(g, s, age)
  } else if (tr === 'wipe') {
    ctx.beginPath()
    ctx.rect(0, 0, W * e, H)
    ctx.clip()
    drawShot(g, s, age)
  } else if (tr === 'glitch') {
    // 切片错开几下再对齐
    drawShot(g, s, age)
    if (k < 1 && typeof document !== 'undefined') {
      const n = 7
      for (let i = 0; i < n; i += 1) {
        const y = hash(i * 7.7 + Math.floor(k * 10)) * H
        const h = H * (0.02 + hash(i * 3.1) * 0.05)
        const dx = (hash(i * 1.3 + k) - 0.5) * W * 0.12 * (1 - k)
        ctx.drawImage(ctx.canvas, 0, y, W, h, dx, y, W, h)
      }
      ctx.fillStyle = rgba(g.L.accent, 0.25 * (1 - k))
      ctx.fillRect(0, 0, W, H)
    }
  } else drawShot(g, s, age)
  ctx.restore()
}

// ── 十二种风格 ───────────────────────────────────────────────────────

const fillAll = (g: G, c: string): void => {
  g.ctx.fillStyle = c
  g.ctx.fillRect(0, 0, g.W, g.H)
}
function vgrad(g: G, a: string, b: string): void {
  const gr = g.ctx.createLinearGradient(0, 0, 0, g.H)
  gr.addColorStop(0, a)
  gr.addColorStop(1, b)
  g.ctx.fillStyle = gr
  g.ctx.fillRect(0, 0, g.W, g.H)
}
function blob(g: G, x: number, y: number, r: number, c: string, a: number): void {
  const gr = g.ctx.createRadialGradient(x, y, 0, x, y, r)
  gr.addColorStop(0, rgba(c, a))
  gr.addColorStop(1, rgba(c, 0))
  g.ctx.fillStyle = gr
  g.ctx.fillRect(x - r, y - r, r * 2, r * 2)
}
let grainCv: HTMLCanvasElement | null = null
function grain(g: G, a: number): void {
  if (!grainCv) {
    grainCv = mkCanvas(200, 200)
    const c = grainCv?.getContext('2d')
    if (c && grainCv) {
      const img = c.createImageData(200, 200)
      for (let i = 0; i < img.data.length; i += 4) {
        const v = hash(i * 0.731) * 255
        img.data[i] = v
        img.data[i + 1] = v
        img.data[i + 2] = v
        img.data[i + 3] = 255
      }
      c.putImageData(img, 0, 0)
    }
  }
  if (!grainCv) return
  const p = g.ctx.createPattern(grainCv, 'repeat')
  if (!p) return
  g.ctx.save()
  g.ctx.globalAlpha = a
  g.ctx.globalCompositeOperation = 'overlay'
  g.ctx.translate((Math.floor(g.t * 24) * 37) % 200, (Math.floor(g.t * 24) * 53) % 200)
  g.ctx.fillStyle = p
  g.ctx.fillRect(-200, -200, g.W + 400, g.H + 400)
  g.ctx.restore()
}

const SANS = (w = 800, upperCase = false): FontSpec => ({ fam: 'sans', weight: w, upper: upperCase })

export const LOOKS: Look[] = [
  {
    id: 'keynote', style: 3, name: '发布会', desc: '黑底发布会：大字一行行升起、背后一团辉光，产品在发光的卡片里慢慢推近，卖点是一排图标',
    dark: true, bg: '#000000', bg2: '#0b0d12', ink: '#f5f5f7', sub: '#a1a1a6', accent: '#2997ff', accent2: '#bf5af2', panel: '#1c1c1e',
    head: SANS(800), body: SANS(500), num: { fam: 'heavy', weight: 900 }, frame: 'card', trans: 'fade', textIn: 'mask', iconStyle: 'ring', inDur: 0.6,
    back: (g) => {
      fillAll(g, '#000000')
      blob(g, g.W / 2, g.H * 1.05, g.S * 0.9, g.L.accent, 0.18)
    }
  },
  {
    id: 'saas', style: 4, name: '卖点卡片', desc: '白底产品官网风：笔记本屏幕里放画面，卖点是一张张带彩色图标徽章的白卡，从下面依次滑上来',
    dark: false, bg: '#f7f8fc', bg2: '#eef0fb', ink: '#14162b', sub: '#5f6480', accent: '#5b5bf6', accent2: '#22c1a5', panel: '#ffffff',
    head: SANS(800), body: SANS(500), num: { fam: 'poppins', weight: 900 }, frame: 'laptop', trans: 'slide', textIn: 'rise', iconStyle: 'badge', inDur: 0.5,
    back: (g) => {
      fillAll(g, g.L.bg)
      const d = g.S * 0.05
      g.ctx.fillStyle = rgba(g.L.ink, 0.07)
      for (let y = d / 2; y < g.H; y += d) for (let x = d / 2; x < g.W; x += d) g.ctx.fillRect(x, y, 2, 2)
      blob(g, g.W * 0.9, g.H * 0.08, g.S * 0.6, g.L.accent, 0.16)
      blob(g, g.W * 0.05, g.H * 0.9, g.S * 0.6, g.L.accent2, 0.14)
    }
  },
  {
    id: 'hype', style: 5, name: '卡点快剪', desc: '黑黄卡点混剪：每一刀闪白 + 冲击放大，素材满屏，中间插超大号窄粗体字，边上一排节拍条一直在跳',
    dark: true, bg: '#0a0a0a', bg2: '#ffd60a', ink: '#ffffff', sub: '#d9d9d9', accent: '#ffd60a', accent2: '#ff3b30', panel: '#1a1a1a',
    head: { fam: 'anton', weight: 400, upper: true }, body: SANS(700, true), num: { fam: 'anton', weight: 400 }, frame: 'bleed', trans: 'flash', textIn: 'scale', iconStyle: 'plain', inDur: 0.01,
    back: (g, s) => fillAll(g, s.idx % 3 === 2 && !s.mats.length ? g.L.accent : g.L.bg),
    over: (g) => {
      // 节拍条：左右两边几道竖条按 8 拍跳
      const beat = (g.t * 2.2) % 1
      for (let i = 0; i < 5; i += 1) {
        const h = g.H * 0.05 * (0.4 + Math.abs(Math.sin(g.t * 9 + i * 1.7))) * (1 - beat * 0.5)
        g.ctx.fillStyle = rgba(g.L.accent, 0.9)
        g.ctx.fillRect(g.S * 0.02, g.H * 0.5 + (i - 2) * g.H * 0.06 - h / 2, g.S * 0.008, h)
        g.ctx.fillRect(g.W - g.S * 0.028, g.H * 0.5 + (i - 2) * g.H * 0.06 - h / 2, g.S * 0.008, h)
      }
    }
  },
  {
    id: 'studio', style: 6, name: '产品展台', desc: '渐变影棚展台：产品装进发光的圆形展台、底下有地面阴影，卖点用引线 + 图标指在产品旁边',
    dark: false, bg: '#f2ede6', bg2: '#d9cfc2', ink: '#2a2420', sub: '#7a6f66', accent: '#d9822b', accent2: '#4a7c74', panel: '#ffffff',
    head: { fam: 'serif', weight: 700 }, body: SANS(500), num: { fam: 'serif', weight: 900 }, frame: 'circle', trans: 'iris', textIn: 'rise', iconStyle: 'ring', inDur: 0.7,
    back: (g) => {
      vgrad(g, g.L.bg, g.L.bg2)
      blob(g, g.W / 2, g.H * 0.36, g.S * 0.8, '#ffffff', 0.55)
      g.ctx.fillStyle = rgba('#000000', 0.06)
      g.ctx.fillRect(0, g.H * 0.78, g.W, g.H * 0.22)
    }
  },
  {
    id: 'data', style: 7, name: '数据说话', desc: '深蓝数据看板：大数字从 0 滚上去，下面一排柱子长起来，细网格背景，卖点是带线框图标的卡片',
    dark: true, bg: '#0b1426', bg2: '#13213d', ink: '#eaf2ff', sub: '#8ca3c7', accent: '#38d9a9', accent2: '#4dabf7', panel: '#14233f',
    head: SANS(700), body: SANS(400), num: { fam: 'bebas', weight: 400 }, frame: 'card', trans: 'push', textIn: 'rise', iconStyle: 'square', inDur: 0.5,
    back: (g) => {
      vgrad(g, g.L.bg, g.L.bg2)
      const d = g.S * 0.08
      g.ctx.fillStyle = rgba('#ffffff', 0.045)
      for (let x = 0; x < g.W; x += d) g.ctx.fillRect(x, 0, 1, g.H)
      for (let y = 0; y < g.H; y += d) g.ctx.fillRect(0, y, g.W, 1)
    }
  },
  {
    id: 'versus', style: 8, name: '痛点对比', desc: '痛点 → 方案：左（上）去色的「以前」打红叉，右（下）彩色的「现在」打绿勾，擦过去换；卖点红绿图标对着讲',
    dark: false, bg: '#ffffff', bg2: '#f1f3f5', ink: '#1a1b1e', sub: '#5c5f66', accent: '#2f9e44', accent2: '#e03131', panel: '#f8f9fa',
    head: SANS(900), body: SANS(500), num: { fam: 'heavy', weight: 900 }, frame: 'card', trans: 'wipe', textIn: 'pop', iconStyle: 'badge', inDur: 0.45,
    back: (g) => {
      fillAll(g, g.L.bg)
      g.ctx.fillStyle = g.L.bg2
      if (g.land) g.ctx.fillRect(0, 0, g.W / 2, g.H)
      else g.ctx.fillRect(0, 0, g.W, g.H / 2)
    }
  },
  {
    id: 'editorial', style: 9, name: '杂志画册', desc: '奶油纸杂志版：衬线大标题、带白边的相片按网格排、角上页码和细线，翻页一样一页页换',
    dark: false, bg: '#f4efe6', bg2: '#ebe3d6', ink: '#1f1b16', sub: '#6e6457', accent: '#b5542c', accent2: '#2f4a3a', panel: '#fbf8f2',
    head: { fam: 'serif', weight: 800 }, body: { fam: 'serif', weight: 500 }, num: { fam: 'cormorant', weight: 600 }, frame: 'print', trans: 'page', textIn: 'rise', iconStyle: 'line', inDur: 0.6,
    back: (g, s) => {
      fillAll(g, g.L.bg)
      grain(g, 0.06)
      const m = M(g) * 0.6
      g.ctx.fillStyle = rgba(g.L.ink, 0.5)
      g.ctx.fillRect(m, m * 1.4, g.W - m * 2, 1)
      g.ctx.fillRect(m, g.H - m * 1.4, g.W - m * 2, 1)
      drawLine(g.ctx, 'VOL. 01', m, m * 0.85, 'left', { size: g.S * 0.02, weight: 600, fam: 'mono', color: g.L.sub })
      drawLine(g.ctx, `P. ${String(s.idx + 1).padStart(2, '0')}`, g.W - m, g.H - m * 0.85, 'right', { size: g.S * 0.02, weight: 600, fam: 'mono', color: g.L.sub })
    }
  },
  {
    id: 'hud', style: 10, name: '科技 HUD', desc: '暗色科技界面：网格 + 扫描线，素材装在荧光角框里，等宽字、六边形图标，换镜头时画面切片错位一下',
    dark: true, bg: '#05080d', bg2: '#0a1520', ink: '#e6fbff', sub: '#7fb3c2', accent: '#00e5ff', accent2: '#7cff6b', panel: '#08131c',
    head: { fam: 'sans', weight: 800, upper: true, spacing: 1.06 }, body: { fam: 'mono', weight: 500 }, num: { fam: 'mono', weight: 700 }, frame: 'hud', trans: 'glitch', textIn: 'type', iconStyle: 'hex', inDur: 0.35,
    back: (g) => {
      vgrad(g, g.L.bg, g.L.bg2)
      const d = g.S * 0.06
      g.ctx.fillStyle = rgba(g.L.accent, 0.06)
      const off = (g.t * d * 0.3) % d
      for (let x = -off; x < g.W; x += d) g.ctx.fillRect(x, 0, 1, g.H)
      for (let y = off; y < g.H; y += d) g.ctx.fillRect(0, y, g.W, 1)
    },
    over: (g) => {
      g.ctx.fillStyle = 'rgba(0,0,0,0.12)'
      for (let y = 0; y < g.H; y += 4) g.ctx.fillRect(0, y, g.W, 1)
      drawLine(g.ctx, `SYS ${(g.t).toFixed(2)}s`, g.S * 0.04, g.S * 0.04, 'left', { size: g.S * 0.02, weight: 600, fam: 'mono', color: g.L.accent })
    }
  },
  {
    id: 'review', style: 11, name: '用户口碑', desc: '柔和口碑墙：大号引言卡 + 五颗星 + 头像署名，素材圆角卡片，整体奶油粉底、温和地滑进来',
    dark: false, bg: '#fff6f1', bg2: '#ffe9df', ink: '#2b2321', sub: '#8a7a74', accent: '#ff7a59', accent2: '#ffb400', panel: '#ffffff',
    head: SANS(700), body: SANS(500), num: { fam: 'poppins', weight: 900 }, frame: 'card', trans: 'slide', textIn: 'rise', iconStyle: 'badge', inDur: 0.55,
    back: (g) => {
      vgrad(g, g.L.bg, g.L.bg2)
      blob(g, g.W * 0.2, g.H * 0.2, g.S * 0.5, g.L.accent, 0.12)
      blob(g, g.W * 0.85, g.H * 0.75, g.S * 0.5, g.L.accent2, 0.12)
    }
  },
  {
    id: 'launch', style: 12, name: '限时开售', desc: '红黑开售海报：价格背后一颗转着的爆炸贴，按钮一直在跳，底下一条「限时 · 限量」滚动条带，闪切',
    dark: true, bg: '#120607', bg2: '#2a0b0d', ink: '#ffffff', sub: '#ffb3b3', accent: '#ff2d3d', accent2: '#ffd43b', panel: '#24090b',
    head: { fam: 'heavy', weight: 900 }, body: SANS(600), num: { fam: 'anton', weight: 400 }, frame: 'card', trans: 'flash', textIn: 'pop', iconStyle: 'badge', inDur: 0.01,
    back: (g) => {
      vgrad(g, g.L.bg, g.L.bg2)
      g.ctx.save()
      g.ctx.translate(g.W / 2, g.H * 0.4)
      g.ctx.rotate(g.t * 0.05)
      for (let i = 0; i < 16; i += 1) {
        g.ctx.rotate((Math.PI * 2) / 16)
        g.ctx.fillStyle = rgba(g.L.accent, i % 2 ? 0.05 : 0.1)
        g.ctx.beginPath()
        g.ctx.moveTo(0, 0)
        g.ctx.lineTo(g.S * 2, -g.S * 0.2)
        g.ctx.lineTo(g.S * 2, g.S * 0.2)
        g.ctx.fill()
      }
      g.ctx.restore()
    },
    over: (g) => {
      const h = g.S * 0.06
      const y = g.H - h
      g.ctx.fillStyle = g.L.accent2
      g.ctx.fillRect(0, y, g.W, h)
      const text = `限时 · LIMITED · ${g.brand || g.title || '限量开售'} · `
      const fs = h * 0.5
      const w = lineWidth(g.ctx, text, { size: fs, weight: 900, fam: 'heavy', color: '' })
      const off = (g.t * g.S * 0.15) % Math.max(1, w)
      for (let x = -off; x < g.W; x += w) drawLine(g.ctx, text, x, y + h / 2, 'left', { size: fs, weight: 900, fam: 'heavy', color: '#000000' })
    }
  },
  {
    id: 'app', style: 13, name: 'App 演示', desc: '渐变手机演示：手机居中放录屏，点一下冒涟漪，卖点是浮在手机两边的小标签，背景色雾一直在流',
    dark: false, bg: '#eef2ff', bg2: '#fdf2ff', ink: '#1b1640', sub: '#6a6390', accent: '#7048e8', accent2: '#f06595', panel: '#ffffff',
    head: SANS(800), body: SANS(500), num: { fam: 'poppins', weight: 900 }, frame: 'phone', trans: 'push', textIn: 'pop', iconStyle: 'square', inDur: 0.5,
    back: (g) => {
      vgrad(g, g.L.bg, g.L.bg2)
      const t = g.t * 0.3
      blob(g, g.W * (0.3 + Math.sin(t) * 0.15), g.H * (0.25 + Math.cos(t * 0.8) * 0.1), g.S * 0.7, g.L.accent, 0.22)
      blob(g, g.W * (0.75 + Math.cos(t) * 0.12), g.H * (0.75 + Math.sin(t * 1.1) * 0.1), g.S * 0.7, g.L.accent2, 0.2)
    }
  },
  {
    id: 'film', style: 14, name: '品牌短片', desc: '电影感品牌片：上下宽银幕黑边、满屏画面慢慢推、暗角和胶片颗粒，居中一行细衬线字幕慢慢淡入，最后 logo 落版',
    dark: true, bg: '#0c0c0c', bg2: '#141414', ink: '#f2ede4', sub: '#bdb5a6', accent: '#c8a46b', accent2: '#8aa39b', panel: '#1a1a1a',
    head: { fam: 'cormorant', weight: 600, spacing: 1.08 }, body: { fam: 'serif', weight: 400 }, num: { fam: 'cormorant', weight: 600 }, frame: 'cinema', trans: 'fade', textIn: 'rise', iconStyle: 'line', inDur: 0.9,
    back: (g) => fillAll(g, g.L.bg),
    over: (g) => {
      grain(g, 0.08)
      // 竖屏只留细细的上下黑边（内容区不被切）
      const bh = g.land ? Math.max(0, (g.H - g.W / 2.39) / 2) : g.H * 0.045
      g.ctx.fillStyle = '#000000'
      g.ctx.fillRect(0, 0, g.W, bh)
      g.ctx.fillRect(0, g.H - bh, g.W, bh)
    }
  },
  // ── 15–19：作品展示类（一条片子介绍好几个作品 / 产品 / 剪辑风格，招牌镜头是 works） ──
  {
    id: 'wall', style: 15, name: '作品墙', desc: '深灰作品墙：满屏网格每格一个作品在播，镜头飞进其中一格放大、旁边编号 + 名字 + 说明，再飞到下一格，最后拉回整面墙',
    dark: true, bg: '#111215', bg2: '#1a1c21', ink: '#f4f4f5', sub: '#a1a1aa', accent: '#ffb547', accent2: '#5eead4', panel: '#1f2127',
    head: SANS(800), body: SANS(500), num: { fam: 'bebas', weight: 400 }, frame: 'card', trans: 'fade', textIn: 'rise', iconStyle: 'ring', inDur: 0.5,
    works: worksWall,
    back: (g) => {
      fillAll(g, g.L.bg)
      blob(g, g.W * 0.5, -g.H * 0.05, g.S * 0.9, g.L.accent, 0.08)
    }
  },
  {
    id: 'carousel', style: 16, name: '旋转画廊', desc: '浅色展厅：作品卡片围成一圈转，转到正前方那张最大、带倒影，下面编号 + 名字 + 说明，底下一排进度点',
    dark: false, bg: '#eef1f6', bg2: '#dde3ee', ink: '#1d2433', sub: '#5d6679', accent: '#3b6cff', accent2: '#ff7ab6', panel: '#ffffff',
    head: SANS(800), body: SANS(500), num: { fam: 'poppins', weight: 900 }, frame: 'card', trans: 'slide', textIn: 'rise', iconStyle: 'badge', inDur: 0.5,
    works: worksCarousel,
    back: (g) => {
      vgrad(g, g.L.bg, g.L.bg2)
      blob(g, g.W * 0.5, g.H * 0.36, g.S * 0.8, '#ffffff', 0.6)
      g.ctx.fillStyle = rgba(g.L.ink, 0.06)
      g.ctx.fillRect(0, g.H * (g.land ? 0.7 : 0.62), g.W, 1)
    }
  },
  {
    id: 'projector', style: 17, name: '胶片放映', desc: '暗房放映：一条带齿孔的胶片横着走，停到正中的那格亮起来（别的格泛黄压暗），上面大号 No. 编号、下面衬线名字，放映机光一闪一闪 + 颗粒',
    dark: true, bg: '#15110d', bg2: '#241b12', ink: '#f3e9d8', sub: '#bfae95', accent: '#e8a33d', accent2: '#9c6b3c', panel: '#221a12',
    head: { fam: 'serif', weight: 700 }, body: { fam: 'serif', weight: 400 }, num: { fam: 'cormorant', weight: 600 }, frame: 'print', trans: 'wipe', textIn: 'rise', iconStyle: 'line', inDur: 0.5,
    works: worksReel,
    back: (g) => {
      fillAll(g, g.L.bg)
      // 放映机打过来的一束暖光
      const gr = g.ctx.createRadialGradient(g.W / 2, -g.H * 0.15, 0, g.W / 2, -g.H * 0.15, g.H * 0.9)
      gr.addColorStop(0, 'rgba(255,214,150,0.16)')
      gr.addColorStop(1, 'rgba(255,214,150,0)')
      g.ctx.fillStyle = gr
      g.ctx.fillRect(0, 0, g.W, g.H)
    },
    over: (g) => {
      grain(g, 0.08)
      const fl = hash(Math.floor(g.t * 14) * 1.37)
      g.ctx.fillStyle = `rgba(255,236,200,${(0.03 * fl).toFixed(3)})`
      g.ctx.fillRect(0, 0, g.W, g.H)
      const v = g.ctx.createRadialGradient(g.W / 2, g.H / 2, g.S * 0.35, g.W / 2, g.H / 2, Math.hypot(g.W, g.H) * 0.6)
      v.addColorStop(0, 'rgba(0,0,0,0)')
      v.addColorStop(1, 'rgba(0,0,0,0.45)')
      g.ctx.fillStyle = v
      g.ctx.fillRect(0, 0, g.W, g.H)
    }
  },
  {
    id: 'menu', style: 18, name: '风格目录', desc: '纸面目录：一边是编号清单（01 02 03…），强调色条一格格往下走，另一边大卡片换成那一项的画面、底部压名字和说明，像翻一本作品目录',
    dark: false, bg: '#f6f4ef', bg2: '#ece8df', ink: '#191919', sub: '#6b675f', accent: '#ff5a36', accent2: '#1f6feb', panel: '#ffffff',
    head: SANS(800), body: SANS(500), num: { fam: 'mono', weight: 700 }, frame: 'card', trans: 'slide', textIn: 'rise', iconStyle: 'square', inDur: 0.45,
    works: worksMenu,
    back: (g) => {
      fillAll(g, g.L.bg)
      g.ctx.fillStyle = rgba(g.L.ink, 0.045)
      for (let i = 1; i < 12; i += 1) g.ctx.fillRect((g.W * i) / 12, 0, 1, g.H)
    }
  },
  {
    id: 'split', style: 19, name: '分屏联播', desc: '深色多屏墙：画面一格格分出来、几个作品同时在播；轮到哪个，它就从格子里放大成主屏、别的压暗，旁边编号 + 名字 + 说明，收回再换下一个',
    dark: true, bg: '#0d0f1a', bg2: '#151933', ink: '#eef0ff', sub: '#9aa1c7', accent: '#7c5cff', accent2: '#20d3c2', panel: '#171a2e',
    head: SANS(800), body: SANS(500), num: { fam: 'poppins', weight: 900 }, frame: 'card', trans: 'push', textIn: 'pop', iconStyle: 'hex', inDur: 0.45,
    works: worksSplit,
    back: (g) => {
      vgrad(g, g.L.bg, g.L.bg2)
      blob(g, g.W * 0.15, g.H * 0.85, g.S * 0.7, g.L.accent, 0.14)
      blob(g, g.W * 0.9, g.H * 0.1, g.S * 0.6, g.L.accent2, 0.1)
    }
  }
]
const LOOK_BY_ID = new Map(LOOKS.map((l) => [`fx-eb6-${l.id}`, l]))

// ── 效果定义 ─────────────────────────────────────────────────────────

const SHOTS_DOC =
  '镜头表（「秒 类型 内容」| 分隔，按开始时间排序）：open 开场 / feature 卖点 / features 卖点组（~ 分条）/ media 素材 / gallery 多素材 / stat 数据 / quote 口碑 / compare 对比 / price 价格 / cta 口号页 / logo 落版 / works 作品展示（@1+2+3 几个作品，~名字/说明 一条一个）；@1+2 素材位、^图标名、*5 星、$数值，文字「主标题/副标题」'

export const EB6PROMO_EFFECT_ASSETS: Eb3EffectDef[] = LOOKS.map((L) => ({
  id: `fx-eb6-${L.id}`,
  name: `宣传展示·${L.name}（整条宣传片：${L.desc}）`,
  category: 'eb3' as const,
  durationFrames: 300,
  params: [
    T('shots', SHOTS_DOC, '0 open 你的产品/一句话说清楚它'),
    T('title', '片名（开场没写字时用）', ''),
    // 品牌名只画在 logo 落版那一镜上（限时开售的滚动条带一直用它，那一款不收）
    L.id === 'launch' ? T('brand', '品牌名（落版 / 条带用）', '') : { ...T('brand', '品牌名（落版用，镜头表里有 logo 镜才显示）', ''), when: [{ key: 'shots', has: 'logo' }] },
    Col('accent', '强调色', L.accent),
    // 转场快慢管的是镜头之间的转场：镜头表只有一镜（没有「|」）时没有转场
    // 炸场（hype）/ 限时开售（launch）两款的转场是固定节奏，不吃这个倍数（参数体检 12-01：多镜头表下改了也不变）
    ...(L.id === 'hype' || L.id === 'launch' ? [] : [{ ...R('pace', '转场快慢（倍数）', 'anim', 0.5, 2, 0.05, 1), when: [{ key: 'shots', has: '|' }] }]),
    ...Array.from({ length: SLOTS }, (_, i) => I(slotKey(i), `素材 ${i + 1}（镜头表里的 @${i + 1}）`))
  ]
}))
export const EB6PROMO_IDS: ReadonlySet<string> = new Set(EB6PROMO_EFFECT_ASSETS.map((d) => d.id))

/** 素材画面缓存：素材片段播完 / 这一帧没解出来时用上一张 */
const lastFrame = new Map<string, HTMLCanvasElement>()
function pictAt(tools: Eb3Tools, path: string): Pict | null {
  if (!path) return null
  const live = pictOf(tools.image(path) ?? null)
  if (live) {
    const s = Math.min(1, 1280 / Math.max(live.iw, live.ih))
    let cv = lastFrame.get(path)
    if (!cv) {
      cv = mkCanvas(live.iw * s, live.ih * s) ?? undefined
      if (cv) {
        if (lastFrame.size > 40) lastFrame.clear()
        lastFrame.set(path, cv)
      }
    }
    if (cv) {
      cv.width = Math.max(2, Math.round(live.iw * s))
      cv.height = Math.max(2, Math.round(live.ih * s))
      cv.getContext('2d')?.drawImage(live.img, 0, 0, cv.width, cv.height)
    }
    return live
  }
  const hit = lastFrame.get(path)
  return hit ? { img: hit, iw: hit.width, ih: hit.height } : null
}

function painterFor(L0: Look): Eb3Painter {
  return (work, ctx, _box, item, v, tools) => {
    const { W, H, S, land } = frameOf(work)
    const t = timeOf(item)
    const dur = Math.max(0.5, item.duration ?? 5)
    const accent = wstr(v, 'accent', L0.accent) || L0.accent
    const pace = clamp(wnum(v, 'pace', 1), 0.3, 3)
    const L: Look = { ...L0, accent, inDur: L0.inDur / pace }
    const shots = parseShots(wstr(v, 'shots', ''), dur)
    const g: G = {
      ctx,
      W,
      H,
      S,
      land,
      t,
      dur,
      pal: { id: L.id, name: L.name, bg: L.bg, bg2: L.bg2, ink: L.ink, soft: L.sub, accent: L.accent, accent2: L.accent2, light: L.panel, dark: L.dark },
      energy: 1,
      L,
      T: t,
      shots,
      title: wstr(v, 'title', ''),
      brand: wstr(v, 'brand', ''),
      pict: (n) => pictAt(tools, wstr(v, slotKey(clamp(Math.round(n), 1, SLOTS) - 1), ''))
    }
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.filter = 'none'
    ctx.clearRect(0, 0, W, H)
    const i = shots.length ? Math.max(0, shots.findIndex((s, k) => t >= s.t && (k === shots.length - 1 || t < (shots[k + 1] as Shot).t))) : -1
    if (i < 0) {
      L.back(g, { t: 0, end: dur, kind: 'open', mats: [], icon: '', stars: 0, value: '', text: g.title, note: '', items: [], idx: 0 }, t)
    } else {
      const cur = shots[i] as Shot
      const age = t - cur.t
      const k = prog(age, 0, L.inDur)
      if (k < 1 && i > 0) {
        const prev = shots[i - 1] as Shot
        drawShot(g, prev, t - prev.t)
        transIn(g, k, cur, age)
      } else drawShot(g, cur, age)
      // 闪切：每一刀闪一下白 + 冲击放大（卡点快剪 / 限时开售）
      if (L.trans === 'flash' && i > 0 && age < 0.18) {
        const a = 1 - age / 0.18
        const z = 1 + 0.06 * a
        ctx.save()
        ctx.globalAlpha = 0.9
        ctx.drawImage(ctx.canvas, (W - W * z) / 2, (H - H * z) / 2, W * z, H * z)
        ctx.restore()
        ctx.fillStyle = `rgba(255,255,255,${(0.75 * a).toFixed(3)})`
        ctx.fillRect(0, 0, W, H)
      }
    }
    L.over?.(g)
    // 片尾不再强制淡到黑：最后一镜（logo 落版 / 口号页）停在画面上，要淡出由时间线上的转场来做
    ctx.restore()
  }
}

export const EB6PROMO_PAINTERS: Record<string, Eb3Painter> = Object.fromEntries(LOOKS.map((L) => [`fx-eb6-${L.id}`, painterFor(L)]))

/** 效果面板缩略图：每种风格的底色 + 招牌形状 + 名字 */
export function paintEb6PromoThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  const L = LOOK_BY_ID.get(id)
  if (!L) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const g = { ctx, W, H, S, land: W > H, t: 1, dur: 5, pal: { id: L.id, name: L.name, bg: L.bg, bg2: L.bg2, ink: L.ink, soft: L.sub, accent: L.accent, accent2: L.accent2, light: L.panel, dark: L.dark }, energy: 1, L, T: 1, shots: [], title: '', brand: '', pict: () => null } as G
  ctx.save()
  L.back(g, { t: 0, end: 5, kind: 'open', mats: [], icon: '', stars: 0, value: '', text: '', note: '', items: [], idx: 0 }, 2)
  const icons: Record<string, string> = { keynote: 'device-laptop', saas: 'layout-dashboard', hype: 'bolt', studio: 'package', data: 'chart-bar', versus: 'arrows-exchange', editorial: 'book', hud: 'cpu', review: 'star', launch: 'discount', app: 'device-mobile', film: 'movie', wall: 'layout-grid', carousel: 'slideshow', projector: 'video', menu: 'list-numbers', split: 'columns' }
  tabler(ctx, icons[L.id] ?? 'sparkles', W / 2, H * 0.42, S * 0.36, L.accent, { lw: 1.8, fill: L.id === 'review' })
  drawLine(ctx, L.name, W / 2, H * 0.82, 'center', { size: S * 0.15, weight: 800, fam: 'sans', color: L.ink })
  L.over?.(g)
  ctx.restore()
  return true
}
