/**
 * 白卡讲解卡片的排版骨架：一张卡 = 外框（白卡 / 深色卡 / 直接写在纸面上）+ 一列部件（Part），先量高度再从上往下画，部件依次淡入。
 * 这里放骨架和文字类部件（栏目字、标题、说明、大数字、来源、按钮、图标头）；清单 / 数据 / 证据类部件在 fxWcardRows / Data / Proof.ts。
 */
import type { WcardCardId } from '@kb/project-schema'
import { breakLines, clamp, clamp01, drawLine, easeOut, fillRR, fitText, lineWidth, prog, soft, type Box, type Fam, type Pict, type TextOpt } from './fxCleanKit'
import { easeOutBack } from './fxWgKit'
import { wcardKicker, type Ctx, type WcardItem, type WcardTheme } from './fxWcardKit'
import { wcardGlyphIcon } from './fxWcardMarks'

/**
 * 卡片外观调节（动效 / 视频效果的参数面板，默认值 = 原来的画面）：
 * radius 圆角倍数、shadow 投影倍数、title 标题与栏目字号倍数、text 正文字号倍数、font 标题字体、
 * enter 入场方式、pace 入场快慢倍数、stagger 条目错开倍数、count 数字滚动、tone 卡片底色。
 */
export type WcardLook = {
  radius?: number
  shadow?: number
  title?: number
  text?: number
  font?: Fam
  enter?: string
  pace?: number
  stagger?: number
  count?: boolean
  tone?: string
}
export type WcardCardOpts = {
  id: WcardCardId
  title: string
  kicker: string
  note: string
  source?: string
  items: WcardItem[]
  box: Box
  t: number
  S: number
  th: WcardTheme
  /** 卡片压在真人画面上：投影加重，纸面类卡片垫一块纸色底板 */
  onFootage?: boolean
  valign?: 'top' | 'center' | 'bottom'
  /** 截图标注卡的图片和高亮框（x,y,w,h，0–1） */
  image?: Pict | null
  target?: string
  look?: WcardLook
}
export type Chrome = 'white' | 'dark' | 'none'
/** 部件：h 高度；draw 在 (x, y) 起画、宽 w，t 是卡片出现后的秒数；at 出现时刻；self = 部件自己管入场 */
export type Part = { h: number; draw: (x: number, y: number, w: number, t: number) => void; at?: number; self?: boolean }
/**
 * 搭部件时用的环境：ink / mute 写在外框上的字；fill / fillInk 卡里小格子（清单行、对比格）的底色和字色；
 * tt / ts 标题 / 正文字号倍数，fam 标题字体，rad / sh 圆角 / 投影倍数，count 数字滚动
 */
export type K = {
  c: Ctx
  o: WcardCardOpts
  iw: number
  S: number
  th: WcardTheme
  ink: string
  mute: string
  fill: string
  fillInk: string
  fillMute: string
  tt: number
  ts: number
  fam: Fam
  rad: number
  sh: number
  count: boolean
}
export type CardSpec = { chrome: Chrome; build: (k: K) => Part[]; gap?: number }

/** 条目错开倍数（画一张卡的时候由 stack 设好；部件里所有「依次出现」的间隔都乘它） */
let GAP_K = 1
export const gapK = (): number => GAP_K
/** 第 i 条的出现时刻：条目自带 at（按原话逐条出现）就用它，否则依次错开 */
export const revealOf = (it: WcardItem | undefined, i: number, base = 0.35, gap = 0.42): number => it?.at ?? base + i * gap * GAP_K

/** 标题断行：优先断在离中间最近、两边都放得下的标点后面，不拆开 ** 强调词；找不到再按字数均分 */
export function titleLines(c: Ctx, raw: string, o: TextOpt, maxW: number, maxLines: number): string[] {
  const even = breakLines(c, raw, o, maxW, maxLines)
  if (even.length < 2) return even
  let best = -1
  for (let i = 1; i < raw.length - 1; i++) {
    if (!/[，,、：:；;？?！!。]/.test(raw[i] ?? '')) continue
    if ((raw.slice(0, i).match(/\*\*/g) ?? []).length % 2) continue
    if (lineWidth(c, raw.slice(0, i + 1), o) > maxW || lineWidth(c, raw.slice(i + 1), o) > maxW) continue
    if (best < 0 || Math.abs(i - raw.length / 2) < Math.abs(best - raw.length / 2)) best = i
  }
  return best < 0 ? even : [raw.slice(0, best + 1), raw.slice(best + 1)]
}

/** 量好、排好、画出一张卡；返回实际画出的框 */
export function stack(c: Ctx, o0: WcardCardOpts, spec: CardSpec): Box {
  const look = o0.look ?? {}
  const pace = clamp(look.pace ?? 1, 0.25, 4)
  // 入场快慢：卡片自己的时间按倍数走；按原话定好的条目时刻（at）跟着换算，仍在原话那一刻出现
  const o: WcardCardOpts = pace === 1 ? o0 : { ...o0, t: o0.t * pace, items: o0.items.map((it) => (it.at === undefined ? it : { ...it, at: it.at * pace })) }
  const { S, th, box, t } = o
  const chrome: Chrome = spec.chrome !== 'none' && (look.tone === 'white' || look.tone === 'dark') ? look.tone : spec.chrome
  const pad = chrome === 'none' ? 0 : S * 0.05
  const dark = chrome === 'dark'
  const rad = clamp(look.radius ?? 1, 0, 3)
  const sh = clamp(look.shadow ?? 1, 0, 3)
  const k: K = {
    c,
    o,
    iw: box.w - pad * 2,
    S,
    th,
    ink: dark ? '#ffffff' : chrome === 'white' ? th.ink : th.paperInk,
    mute: dark ? '#b9bcc3' : chrome === 'white' ? th.mute : th.paperMute,
    fill: dark ? '#2c2f36' : chrome === 'white' ? '#f3f1ec' : th.card,
    fillInk: dark ? '#ffffff' : th.ink,
    fillMute: dark ? '#b9bcc3' : th.mute,
    tt: clamp(look.title ?? 1, 0.5, 2),
    ts: clamp(look.text ?? 1, 0.5, 2),
    fam: look.font ?? 'sans',
    rad,
    sh,
    count: look.count !== false
  }
  const prevGap = GAP_K
  GAP_K = clamp(look.stagger ?? 1, 0.2, 4)
  try {
    const parts = spec.build(k).filter((p) => p.h > 0)
    const gap = spec.gap ?? S * 0.022
    const h = pad * 2 + parts.reduce((s, p) => s + p.h, 0) + gap * Math.max(0, parts.length - 1)
    const va = o.valign ?? 'top'
    const y0 = va === 'center' ? Math.max(box.y, box.y + (box.h - h) / 2) : va === 'bottom' ? box.y + box.h - h : box.y
    const card = { x: box.x, y: y0, w: box.w, h }
    const enter = look.enter ?? 'pop'
    const instant = enter === 'none'
    const a = instant ? 1 : prog(t, 0, enter === 'fade' ? 0.45 : 0.2)
    if (a <= 0.001) return card
    c.save()
    // 入场：pop 弹起 / rise 上浮 / slide 从左滑入 / fade 淡入 / none 直接出现
    const cx = card.x + card.w / 2
    const e = easeOut(prog(t, 0, 0.45))
    c.globalAlpha *= a
    if (enter === 'pop') {
      const s = 0.9 + 0.1 * easeOutBack(prog(t, 0, 0.5))
      c.translate(cx, card.y - (1 - e) * S * 0.03)
      c.scale(s, s)
      c.translate(-cx, -card.y)
    } else if (enter === 'rise') c.translate(0, (1 - e) * S * 0.08)
    else if (enter === 'slide') c.translate(-(1 - e) * S * 0.16, 0)
    if (chrome !== 'none') soft(c, S * 0.05, (o.onFootage ? 0.26 : 0.14) * sh, S * 0.012, () => fillRR(c, card, S * 0.04 * rad, dark ? '#1b1d22' : th.card))
    else if (o.onFootage) {
      const p = S * 0.035
      soft(c, S * 0.04, 0.22 * sh, S * 0.01, () => fillRR(c, { x: card.x - p, y: card.y - p, w: card.w + p * 2, h: card.h + p * 2 }, S * 0.04 * rad, th.paper))
    }
    let y = card.y + pad
    parts.forEach((p, i) => {
      const top = y
      y += p.h + gap
      const kk = p.self || instant ? 1 : prog(t, p.at ?? 0.05 + i * 0.09 * GAP_K, 0.28)
      if (kk <= 0.001) return
      c.save()
      c.globalAlpha *= kk
      c.translate(0, (1 - kk) * S * 0.015)
      p.draw(card.x + pad, top, k.iw, t)
      c.restore()
    })
    c.restore()
    return card
  } finally {
    GAP_K = prevGap
  }
}

export const pGap = (h: number): Part => ({ h, draw: () => {}, self: true })

/** 栏目小字：mute 大写灰字 + 细线；red / accent 彩色小字；pill 强调色胶囊（pillRed 红色） */
export function pKicker(k: K, tone: 'mute' | 'red' | 'accent' | 'pill' | 'pillRed' = 'mute', text = k.o.kicker, align: 'left' | 'center' = 'left'): Part {
  const { c, S, th } = k
  if (!text.trim()) return pGap(0)
  const size = S * 0.031 * k.tt
  if (tone === 'pill' || tone === 'pillRed') {
    const h = S * 0.054 * k.tt,
      label = text.toUpperCase()
    const ps = S * 0.029 * k.tt
    const w = lineWidth(c, label, { size: ps, weight: 800, color: '#fff', spacing: 1.06 }) + S * 0.05 * k.tt
    return {
      h,
      draw: (x, y, iw) => {
        const left = align === 'center' ? x + (iw - w) / 2 : x
        fillRR(c, { x: left, y, w, h }, h / 2, tone === 'pillRed' ? th.no : th.accent)
        drawLine(c, label, left + w / 2, y + h / 2, 'center', { size: ps, weight: 800, color: '#fff', spacing: 1.06, fam: k.fam })
      }
    }
  }
  if (tone === 'mute') return { h: size * 1.6, draw: (x, y, iw, t) => void wcardKicker(c, text, x, y, iw, size, k.mute, prog(t, 0, 0.35), align, k.fam) }
  return {
    h: size * 1.4,
    draw: (x, y, iw) => drawLine(c, text, align === 'center' ? x + iw / 2 : x, y + size * 0.7, align, { size, weight: 800, color: tone === 'red' ? th.no : th.accent, spacing: 1.04, fam: k.fam })
  }
}

/** body = 正文类小字（跟正文字号走、不换标题字体） */
export type TitleOpt = { size?: number; lines?: number; color?: string; align?: 'left' | 'center'; weight?: number; strike?: boolean; mark?: boolean; fam?: TextOpt['fam']; text?: string; lh?: number; body?: boolean }
/** 标题：可居中、删除线（反常识里被推翻的旧观点）、底部高亮条（划重点） */
export function pTitle(k: K, opt: TitleOpt = {}): Part {
  const { c, S, th, iw } = k
  const text = opt.text ?? k.o.title
  if (!text.trim()) return pGap(0)
  const o: TextOpt = { size: S * (opt.size ?? 0.064) * (opt.body ? k.ts : k.tt), weight: opt.weight ?? 800, color: opt.color ?? k.ink, accent: th.accent, fam: opt.fam ?? (opt.body ? undefined : k.fam) }
  const lines = titleLines(c, text, o, iw, opt.lines ?? 3)
  const size = fitText(c, lines, o, iw)
  const lh = size * (opt.lh ?? 1.26)
  const align = opt.align ?? 'left'
  return {
    h: lines.length * lh,
    draw: (x, y, w, t) =>
      lines.forEach((l, i) => {
        const cy = y + lh * (i + 0.5)
        const lw = lineWidth(c, l, { ...o, size })
        const lx = align === 'center' ? x + (w - lw) / 2 : x
        if (opt.mark) fillRR(c, { x: lx - size * 0.08, y: cy, w: (lw + size * 0.16) * easeOut(prog(t, 0.35 + i * 0.15, 0.4)), h: size * 0.42 }, size * 0.08, th.accentSoft + '90')
        drawLine(c, l, align === 'center' ? x + w / 2 : x, cy, align, { ...o, size })
        if (opt.strike) fillRR(c, { x: lx, y: cy - size * 0.05, w: lw * easeOut(prog(t, 0.45 + i * 0.12, 0.35)), h: size * 0.1 }, size * 0.05, th.no)
      })
  }
}

/** 说明小字（默认 note） */
export const pNote = (k: K, opt: TitleOpt = {}): Part =>
  pTitle(k, { size: 0.03, weight: 600, lines: 2, color: k.mute, lh: 1.42, body: true, ...opt, text: opt.text ?? k.o.note })

/** 来源小字（data / proof 卡底部） */
export const pSource = (k: K): Part => (k.o.source?.trim() ? pTitle(k, { size: 0.022, weight: 500, lines: 1, color: k.mute, body: true, text: '来源：' + k.o.source }) : pGap(0))

/** 数字从 0 数上去（保留前后缀和小数位） */
export function countUp(raw: string, k: number): string {
  const m = /^(\D*?)(\d+(?:[.,]\d+)?)(.*)$/.exec(raw)
  if (!m || k >= 1) return raw
  const digits = m[2] ?? ''
  const dec = (digits.split(/[.,]/)[1] ?? '').length
  return (m[1] ?? '') + (Number(digits.replace(',', '.')) * clamp01(k)).toFixed(dec) + (m[3] ?? '')
}

/** 大数字（强调色、从 0 数上去） */
export function pBig(k: K, text: string, opt: { size?: number; color?: string; align?: 'left' | 'center'; count?: boolean } = {}): Part {
  const { c, S, iw } = k
  if (!text.trim()) return pGap(0)
  let size = S * (opt.size ?? 0.2) * k.tt
  const w = lineWidth(c, text, { size, weight: 900, color: '#000', fam: k.fam })
  if (w > iw) size *= iw / w
  const align = opt.align ?? 'left'
  return {
    h: size * 1.08,
    draw: (x, y, ww, t) =>
      drawLine(c, opt.count === false || !k.count ? text : countUp(text, easeOut(prog(t, 0.15, 1.3))), align === 'center' ? x + ww / 2 : x, y + size * 0.54, align, { size, weight: 900, color: opt.color ?? k.th.accent, fam: k.fam })
  }
}

/** 强调色按钮（行动卡），轻轻跳动 */
export function pButton(k: K, text: string, opt: { icon?: string; align?: 'left' | 'center'; color?: string } = {}): Part {
  const { c, S, th, iw } = k
  if (!text.trim()) return pGap(0)
  const h = S * 0.09 * k.ts,
    bs = S * 0.036 * k.ts
  const label = text + (opt.icon ?? '  →')
  const bw = Math.min(iw, lineWidth(c, label, { size: bs, weight: 800, color: '#fff' }) + bs * 2.2)
  return {
    h,
    at: 0.45,
    draw: (x, y, w, t) => {
      const pulse = t > 1.2 ? 1 + 0.025 * Math.sin((t - 1.2) * 4.2) : 1
      const bx = opt.align === 'center' ? x + (w - bw) / 2 : x,
        mid = y + h / 2
      c.translate(bx + bw / 2, mid)
      c.scale(pulse, pulse)
      c.translate(-bx - bw / 2, -mid)
      fillRR(c, { x: bx, y, w: bw, h }, h / 2, opt.color ?? th.accent)
      drawLine(c, label, bx + bw / 2, mid, 'center', { size: bs, weight: 800, color: '#fff' })
    }
  }
}

/** 图标头（灯泡 / 问号 / 礼物…，见 fxWcardMarks.ts） */
export const pIcon = (k: K, glyph: string, r = 0.05, align: 'left' | 'center' = 'left'): Part => ({
  h: k.S * r * 2,
  draw: (x, y, w, t) => wcardGlyphIcon(k.c, glyph, align === 'center' ? x + w / 2 : x + k.S * r, y + k.S * r, k.S * r, prog(t, 0.05, 0.4), k.th)
})
