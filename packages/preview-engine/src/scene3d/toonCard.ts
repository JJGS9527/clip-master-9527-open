/**
 * 3D合成的「卡通卡片」节点（toonCard）：三渲二风格的 MG 小卡片 —— 平涂色块 + 一圈墨线 + 往下错开的硬投影，
 * 和卡通渲染（toon.ts）的描边同一个墨色，放在 3D 场景里、叠在画面上都不跳。
 *
 * 出的是一张刚好包住卡片的透明图：接「平面」放进 3D（钉在场景里某个位置的标签、气泡），
 * 或者接「图层」叠在渲染3D 上面（屏幕上的标题、章节、知识卡、警告、建议清单）。弹出、移动这些动画在平面 / 图层上打关键帧。
 *
 * 几种卡片（kind）：
 *   title 大标题（问题）· chapter 章节牌 · steps 章节进度条 · label 标签（带小尾巴）· fact 知识卡（大数字 + 一句话）·
 *   warn 警告牌（黄底斜纹）· tip 建议（打勾的一条）· tag 学科标签（化学 / 生物 / 医学…按学科配色）· badge 节目角标 · bubble 对白气泡
 */
import { effectFont } from '../effectFonts'
import { roundRectPath } from '../paintKit'

export type ToonCardKind = 'title' | 'chapter' | 'steps' | 'label' | 'fact' | 'warn' | 'tip' | 'tag' | 'badge' | 'bubble'

export const TOON_CARD_KINDS: ReadonlyArray<{ id: ToonCardKind; label: string }> = [
  { id: 'title', label: '大标题（问题，最后的问号用强调色）' },
  { id: 'chapter', label: '章节牌（圆圈序号 + 章节名）' },
  { id: 'steps', label: '章节进度条（文字用 / 分开，序号 = 现在第几章）' },
  { id: 'label', label: '标签（带小尾巴，钉在场景里）' },
  { id: 'fact', label: '知识卡（大数字 + 一句话）' },
  { id: 'warn', label: '警告牌（黄底斜纹）' },
  { id: 'tip', label: '建议（打勾的一条）' },
  { id: 'tag', label: '学科标签（化学 / 生物 / 医学…自动配色）' },
  { id: 'badge', label: '节目角标' },
  { id: 'bubble', label: '对白气泡' }
]

export const TOON_CARD_DEFAULTS = {
  kind: 'label',
  text: '硫化氢',
  sub: '',
  big: '',
  index: 1,
  accent: '#e8573a',
  paper: '#fff6df',
  ink: '#2a211c',
  size: 100,
  /** 0..100：知识卡的大数字从 0 数到这个比例（数字滚上去） */
  reveal: 100,
  /** 尾巴朝哪（标签、气泡） */
  tail: 'down'
} as const

export type ToonCardTail = 'none' | 'down' | 'left' | 'right'

export type ToonCardDesc = {
  kind: ToonCardKind
  text: string
  sub: string
  big: string
  index: number
  accent: string
  paper: string
  ink: string
  /** 倍数（1 = 按 1080 高的画面设计的大小） */
  size: number
  reveal: number
  tail: ToonCardTail
}

export function toonCardKindOf(raw: string): ToonCardKind {
  return TOON_CARD_KINDS.some((k) => k.id === raw) ? (raw as ToonCardKind) : 'label'
}

/** 学科 → 标签底色（没列到的用强调色） */
const SUBJECT_COLORS: Array<[RegExp, string]> = [
  [/化学|chem/i, '#f08a3a'],
  [/生物|biolog/i, '#5bb85c'],
  [/医|medic/i, '#e8573a'],
  [/疾病|病|disease/i, '#c4503f'],
  [/物理|physic/i, '#4f8fd8'],
  [/数学|math/i, '#2fb4a8'],
  [/心理|psych/i, '#9a6fd8'],
  [/地理|天文|geo|astro/i, '#3f7fb0'],
  [/安全|急救|safety/i, '#e0a020']
]

export function subjectColor(text: string, fallback: string): string {
  for (const [re, color] of SUBJECT_COLORS) if (re.test(text)) return color
  return fallback
}

type G = CanvasRenderingContext2D
type Plan = { w: number; h: number; paint: (g: G) => void }

let measureCtx: G | null = null
function measurer(): G | null {
  if (measureCtx) return measureCtx
  if (typeof document === 'undefined') return null
  measureCtx = document.createElement('canvas').getContext('2d')
  return measureCtx
}

const HEAD = 'kuaile'
const BODY = 'heavy'

/** 按宽度折行（中文按字断；英文单词尽量不拆） */
function wrap(g: G, text: string, font: string, maxW: number, maxLines = 3): string[] {
  g.font = font
  const out: string[] = []
  for (const para of text.split(/\n|\\n/)) {
    let line = ''
    const tokens = para.match(/[A-Za-z0-9.%+\-₀-₉⁰-⁹]+|\s+|./gu) ?? []
    for (const tok of tokens) {
      const next = line + tok
      if (line && g.measureText(next).width > maxW) {
        out.push(line.trimEnd())
        line = tok.trimStart()
      } else line = next
    }
    if (line.trim()) out.push(line.trim())
  }
  if (out.length > maxLines) {
    const keep = out.slice(0, maxLines)
    keep[maxLines - 1] = `${keep[maxLines - 1]}…`
    return keep
  }
  return out.length ? out : ['']
}

/** 墨线描边的字：先描一圈墨色粗线再填色 */
function inkText(g: G, text: string, x: number, y: number, font: string, fill: string, ink: string, stroke: number): void {
  g.font = font
  g.lineJoin = 'round'
  g.miterLimit = 2
  if (stroke > 0) {
    g.lineWidth = stroke
    g.strokeStyle = ink
    g.strokeText(text, x, y)
  }
  g.fillStyle = fill
  g.fillText(text, x, y)
}

/** 平涂的板子：先画往下错开的硬投影，再填色、描墨线 */
function slab(g: G, x: number, y: number, w: number, h: number, r: number, fill: string, ink: string, lw: number, drop: number): void {
  if (drop > 0) {
    g.save()
    g.globalAlpha = 0.32
    roundRectPath(g, x, y + drop, w, h, r)
    g.fillStyle = ink
    g.fill()
    g.restore()
  }
  roundRectPath(g, x, y, w, h, r)
  g.fillStyle = fill
  g.fill()
  g.lineWidth = lw
  g.strokeStyle = ink
  g.stroke()
}

function circle(g: G, cx: number, cy: number, r: number, fill: string, ink: string, lw: number, drop: number): void {
  if (drop > 0) {
    g.save()
    g.globalAlpha = 0.32
    g.beginPath()
    g.arc(cx, cy + drop, r, 0, Math.PI * 2)
    g.fillStyle = ink
    g.fill()
    g.restore()
  }
  g.beginPath()
  g.arc(cx, cy, r, 0, Math.PI * 2)
  g.fillStyle = fill
  g.fill()
  g.lineWidth = lw
  g.strokeStyle = ink
  g.stroke()
}

/** 大数字滚上去：把 big 里第一个数按比例数（1,000ppm → 0ppm … 1,000ppm），没有数字原样 */
function countUp(big: string, reveal: number): string {
  if (reveal >= 0.999) return big
  const m = /(\d[\d,]*(?:\.\d+)?)/.exec(big)
  if (!m) return big
  const raw = m[1] as string
  const value = Number(raw.replace(/,/g, ''))
  if (!Number.isFinite(value)) return big
  const dec = raw.includes('.') ? (raw.split('.')[1] as string).length : 0
  const cur = value * Math.max(0, reveal)
  let txt = cur.toFixed(dec)
  if (raw.includes(',')) txt = Number(txt).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })
  return big.slice(0, m.index) + txt + big.slice(m.index + raw.length)
}

function planCard(g: G, d: ToonCardDesc): Plan {
  const s = Math.max(0.2, Math.min(4, d.size))
  const lw = Math.max(2, 5 * s)
  const drop = 7 * s
  const M = Math.ceil(lw + drop + 4 * s)
  const ink = d.ink
  const textOf = (v: string, fb: string): string => (v.trim() ? v : fb)
  g.textBaseline = 'middle'
  g.textAlign = 'left'

  switch (d.kind) {
    case 'title': {
      const f = effectFont(HEAD, 92 * s)
      const fs = effectFont(BODY, 40 * s)
      // 一行放不下：先在逗号处断开（「如果你不小心掉进了粪坑，/ 会怎样？」），还放不下再按字折
      let title = textOf(d.text, '如果你不小心……会怎样？')
      g.font = f
      if (!/\n|\\n/.test(title) && g.measureText(title).width > 1300 * s) title = title.replace(/([，,：:])\s*/, '$1\n')
      const lines = wrap(g, title, f, 1300 * s, 3)
      g.font = f
      const tw = Math.max(...lines.map((l) => g.measureText(l).width))
      const lh = 112 * s
      const padX = 70 * s
      const sub = d.sub.trim()
      g.font = fs
      const subW = sub ? g.measureText(sub).width + 60 * s : 0
      const ribbonH = sub ? 64 * s : 0
      const w = Math.max(tw, subW) + padX * 2
      const h = lines.length * lh + 70 * s + ribbonH * 0.5
      const top = ribbonH * 0.5
      return {
        w: w + M * 2,
        h: h + top + M * 2,
        paint: (c) => {
          const x = M
          const y = M + top
          slab(c, x, y, w, h, 34 * s, d.paper, ink, lw, drop)
          lines.forEach((line, i) => {
            const cy = y + 35 * s + ribbonH * 0.5 + lh * (i + 0.5)
            c.font = f
            const lwid = c.measureText(line).width
            let cx = x + (w - lwid) / 2
            // 问号、感叹号用强调色
            const tail = /[？?！!]+$/.exec(line)?.[0] ?? ''
            const head = tail ? line.slice(0, -tail.length) : line
            inkText(c, head, cx, cy, f, ink, d.paper, 0)
            if (tail) {
              cx += c.measureText(head).width
              inkText(c, tail, cx, cy, f, d.accent, ink, lw * 1.1)
            }
          })
          if (sub) {
            const rw = subW
            const rx = x + (w - rw) / 2
            const ry = M + 0
            slab(c, rx, ry, rw, ribbonH, ribbonH / 2, d.accent, ink, lw, drop * 0.6)
            c.font = fs
            inkText(c, sub, rx + 30 * s, ry + ribbonH / 2 + 2 * s, fs, '#ffffff', ink, lw * 0.9)
          }
        }
      }
    }
    case 'chapter': {
      const f = effectFont(HEAD, 66 * s)
      const fs = effectFont(BODY, 30 * s)
      const fn = effectFont(HEAD, 64 * s)
      g.font = f
      const text = textOf(d.text, '会发生什么')
      const tw = g.measureText(text).width
      const sub = d.sub.trim()
      g.font = fs
      const sw = sub ? g.measureText(sub).width : 0
      const R = 54 * s
      const h = 108 * s
      const w = R * 2 + 30 * s + Math.max(tw, sw) + 60 * s
      return {
        w: w + M * 2,
        h: h + M * 2,
        paint: (c) => {
          const x = M
          const y = M
          slab(c, x + R, y + 6 * s, w - R, h - 12 * s, (h - 12 * s) / 2, d.paper, ink, lw, drop)
          circle(c, x + R, y + h / 2, R, d.accent, ink, lw, drop)
          const num = String(Math.max(0, Math.round(d.index)))
          c.font = fn
          const nw = c.measureText(num).width
          inkText(c, num, x + R - nw / 2, y + h / 2 + 3 * s, fn, '#ffffff', ink, lw)
          const tx = x + R * 2 + 30 * s
          if (sub) {
            inkText(c, sub, tx, y + h * 0.3, fs, d.accent, ink, 0)
            inkText(c, text, tx, y + h * 0.64, f, ink, ink, 0)
          } else inkText(c, text, tx, y + h / 2 + 3 * s, f, ink, ink, 0)
        }
      }
    }
    case 'steps': {
      const f = effectFont(HEAD, 34 * s)
      const items = textOf(d.text, '会发生什么/过程/结果/建议').split(/[\/|｜、]/).map((x) => x.trim()).filter(Boolean)
      g.font = f
      const pad = 26 * s
      const gap = 14 * s
      const h = 62 * s
      const widths = items.map((it) => g.measureText(it).width + pad * 2)
      const w = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, items.length - 1)
      return {
        w: w + M * 2,
        h: h + M * 2,
        paint: (c) => {
          let x = M
          const cur = Math.round(d.index)
          items.forEach((it, i) => {
            const n = i + 1
            const on = n === cur
            const done = n < cur
            c.save()
            if (!on && !done) c.globalAlpha = 0.72
            slab(c, x, M, widths[i] as number, h, h / 2, on ? d.accent : d.paper, ink, lw * 0.8, on ? drop * 0.6 : 0)
            inkText(c, it, x + pad, M + h / 2 + 2 * s, f, on ? '#ffffff' : ink, ink, on ? lw * 0.8 : 0)
            c.restore()
            x += (widths[i] as number) + gap
          })
        }
      }
    }
    case 'fact': {
      const fb = effectFont(HEAD, 118 * s)
      const ft = effectFont(BODY, 44 * s)
      const fs = effectFont(BODY, 30 * s)
      const big = countUp(textOf(d.big, '1000'), d.reveal)
      const full = textOf(d.big, '1000')
      g.font = fb
      const bw = g.measureText(full).width
      const lines = wrap(g, textOf(d.text, '浓度高了几秒就会晕'), ft, Math.max(420 * s, bw), 3)
      g.font = ft
      const tw = Math.max(...lines.map((l) => g.measureText(l).width))
      const sub = d.sub.trim()
      const padX = 54 * s
      const w = Math.max(bw, tw, 360 * s) + padX * 2
      const subH = sub ? 54 * s : 0
      const h = subH + 140 * s + lines.length * 58 * s + 44 * s
      return {
        w: w + M * 2,
        h: h + M * 2,
        paint: (c) => {
          const x = M
          const y = M
          slab(c, x, y, w, h, 30 * s, d.paper, ink, lw, drop)
          let cy = y + 30 * s
          if (sub) {
            const tagColor = subjectColor(sub, d.accent)
            c.font = fs
            const sw = c.measureText(sub).width + 40 * s
            slab(c, x + padX, cy, sw, 46 * s, 23 * s, tagColor, ink, lw * 0.7, 0)
            inkText(c, sub, x + padX + 20 * s, cy + 24 * s, fs, '#ffffff', ink, lw * 0.7)
            cy += subH
          }
          c.font = fb
          inkText(c, big, x + padX, cy + 70 * s, fb, d.accent, ink, lw * 1.3)
          cy += 140 * s
          lines.forEach((line, i) => inkText(c, line, x + padX, cy + 29 * s + i * 58 * s, ft, ink, ink, 0))
        }
      }
    }
    case 'warn': {
      const ft = effectFont(BODY, 54 * s)
      const lines = wrap(g, textOf(d.text, '千万别下去救人！'), ft, 900 * s, 2)
      g.font = ft
      const tw = Math.max(...lines.map((l) => g.measureText(l).width))
      const icon = 96 * s
      const stripe = 30 * s
      const padX = 40 * s
      const w = padX * 2 + icon + 30 * s + tw
      const h = stripe + 40 * s + Math.max(icon, lines.length * 66 * s)
      return {
        w: w + M * 2,
        h: h + M * 2,
        paint: (c) => {
          const x = M
          const y = M
          slab(c, x, y, w, h, 22 * s, '#ffd23f', ink, lw, drop)
          // 顶上一条黑黄斜纹
          c.save()
          roundRectPath(c, x, y, w, h, 22 * s)
          c.clip()
          c.fillStyle = ink
          c.fillRect(x, y, w, stripe)
          c.fillStyle = '#ffd23f'
          for (let k = -2; k * stripe * 1.2 < w + stripe * 2; k += 1) {
            const sx = x + k * stripe * 1.2
            c.beginPath()
            c.moveTo(sx, y + stripe)
            c.lineTo(sx + stripe * 0.6, y + stripe)
            c.lineTo(sx + stripe * 1.2, y)
            c.lineTo(sx + stripe * 0.6, y)
            c.closePath()
            c.fill()
          }
          c.restore()
          c.beginPath()
          c.moveTo(x, y + stripe)
          c.lineTo(x + w, y + stripe)
          c.lineWidth = lw * 0.8
          c.strokeStyle = ink
          c.stroke()
          // 三角警告
          const ix = x + padX
          const iy = y + stripe + 20 * s + (h - stripe - 40 * s - icon) / 2
          c.beginPath()
          c.moveTo(ix + icon / 2, iy)
          c.lineTo(ix + icon, iy + icon * 0.9)
          c.lineTo(ix, iy + icon * 0.9)
          c.closePath()
          c.fillStyle = d.accent
          c.fill()
          c.lineWidth = lw
          c.lineJoin = 'round'
          c.strokeStyle = ink
          c.stroke()
          const fx = effectFont(HEAD, icon * 0.62)
          c.font = fx
          const ew = c.measureText('!').width
          inkText(c, '!', ix + icon / 2 - ew / 2, iy + icon * 0.58, fx, '#ffffff', ink, lw * 0.8)
          const tx = ix + icon + 30 * s
          const ty = y + stripe + 20 * s + (h - stripe - 40 * s) / 2 - ((lines.length - 1) * 66 * s) / 2
          lines.forEach((line, i) => inkText(c, line, tx, ty + i * 66 * s + 2 * s, ft, ink, ink, 0))
        }
      }
    }
    case 'tip': {
      const ft = effectFont(BODY, 48 * s)
      const lines = wrap(g, textOf(d.text, '先打 120，别自己下去'), ft, 900 * s, 2)
      g.font = ft
      const tw = Math.max(...lines.map((l) => g.measureText(l).width))
      const R = 40 * s
      const h = Math.max(R * 2 + 16 * s, lines.length * 60 * s + 36 * s)
      const w = R * 2 + 24 * s + tw + 60 * s
      return {
        w: w + M * 2,
        h: h + M * 2,
        paint: (c) => {
          const x = M
          const y = M
          slab(c, x + R, y, w - R, h, Math.min(h / 2, 40 * s), d.paper, ink, lw, drop)
          circle(c, x + R, y + h / 2, R, '#5bb85c', ink, lw, drop)
          // 白色的勾
          c.beginPath()
          c.moveTo(x + R - R * 0.45, y + h / 2 + R * 0.02)
          c.lineTo(x + R - R * 0.1, y + h / 2 + R * 0.36)
          c.lineTo(x + R + R * 0.48, y + h / 2 - R * 0.34)
          c.lineCap = 'round'
          c.lineJoin = 'round'
          c.lineWidth = lw * 2.4
          c.strokeStyle = ink
          c.stroke()
          c.lineWidth = lw * 1.2
          c.strokeStyle = '#ffffff'
          c.stroke()
          const tx = x + R * 2 + 24 * s
          const ty = y + h / 2 - ((lines.length - 1) * 60 * s) / 2
          lines.forEach((line, i) => inkText(c, line, tx, ty + i * 60 * s + 2 * s, ft, ink, ink, 0))
        }
      }
    }
    case 'tag': {
      const f = effectFont(HEAD, 44 * s)
      const fs = effectFont(BODY, 32 * s)
      const text = textOf(d.text, '化学')
      const sub = d.sub.trim()
      g.font = f
      const tw = g.measureText(text).width
      g.font = fs
      const sw = sub ? g.measureText(sub).width + 26 * s : 0
      const h = 72 * s
      const pad = 30 * s
      const w = tw + pad * 2 + sw
      const color = subjectColor(text, d.accent)
      return {
        w: w + M * 2,
        h: h + M * 2,
        paint: (c) => {
          const x = M
          const y = M
          slab(c, x, y, w, h, h / 2, color, ink, lw, drop * 0.7)
          inkText(c, text, x + pad, y + h / 2 + 3 * s, f, '#ffffff', ink, lw)
          if (sub) {
            const sx = x + pad + tw + 14 * s
            c.beginPath()
            c.arc(sx, y + h / 2, 4 * s, 0, Math.PI * 2)
            c.fillStyle = '#ffffff'
            c.fill()
            inkText(c, sub, sx + 12 * s, y + h / 2 + 2 * s, fs, '#ffffff', ink, lw * 0.8)
          }
        }
      }
    }
    case 'badge': {
      const f = effectFont(HEAD, 50 * s)
      const text = textOf(d.text, '十万个不小心')
      g.font = f
      const tw = g.measureText(text).width
      const h = 84 * s
      const w = tw + 64 * s
      // 歪一点（像贴上去的）
      const ang = (-3.5 * Math.PI) / 180
      const extra = Math.ceil(Math.abs(Math.sin(ang)) * w * 0.5 + 6 * s)
      return {
        w: w + M * 2,
        h: h + M * 2 + extra * 2,
        paint: (c) => {
          c.save()
          c.translate(M + w / 2, M + extra + h / 2)
          c.rotate(ang)
          slab(c, -w / 2, -h / 2, w, h, 20 * s, d.paper, ink, lw, drop * 0.8)
          inkText(c, text, -tw / 2, 3 * s, f, ink, ink, 0)
          c.restore()
        }
      }
    }
    case 'bubble': {
      const ft = effectFont(HEAD, 60 * s)
      const lines = wrap(g, textOf(d.text, '救命啊！'), ft, 640 * s, 3)
      g.font = ft
      const tw = Math.max(...lines.map((l) => g.measureText(l).width))
      const padX = 46 * s
      const padY = 30 * s
      const lh = 72 * s
      const w = tw + padX * 2
      const h = lines.length * lh + padY * 2
      const tailH = d.tail === 'none' ? 0 : 46 * s
      return {
        w: w + M * 2 + (d.tail === 'left' || d.tail === 'right' ? tailH : 0),
        h: h + M * 2 + (d.tail === 'down' ? tailH : 0),
        paint: (c) => {
          const x = M + (d.tail === 'left' ? tailH : 0)
          const y = M
          bubblePath(c, x, y, w, h, Math.min(h / 2, 44 * s), d.tail, tailH, s)
          c.save()
          c.globalAlpha = 0.32
          c.translate(0, drop)
          c.fillStyle = ink
          c.fill()
          c.restore()
          bubblePath(c, x, y, w, h, Math.min(h / 2, 44 * s), d.tail, tailH, s)
          c.fillStyle = '#ffffff'
          c.fill()
          c.lineWidth = lw
          c.lineJoin = 'round'
          c.strokeStyle = ink
          c.stroke()
          lines.forEach((line, i) => {
            c.font = ft
            const lwid = c.measureText(line).width
            const tail = /[？?！!]+$/.exec(line)?.[0] ?? ''
            const head = tail ? line.slice(0, -tail.length) : line
            const cx = x + (w - lwid) / 2
            const cy = y + padY + lh * (i + 0.5) + 2 * s
            inkText(c, head, cx, cy, ft, ink, ink, 0)
            if (tail) inkText(c, tail, cx + c.measureText(head).width, cy, ft, d.accent, ink, lw * 0.9)
          })
        }
      }
    }
    default: {
      // label：圆角标签 + 下面一个小尾巴（指着场景里的东西）；sub 是第二行（化学式、说明）
      const f = effectFont(BODY, 54 * s)
      const fs = effectFont(HEAD, 38 * s)
      const text = textOf(d.text, '硫化氢')
      const sub = d.sub.trim()
      g.font = f
      const tw = g.measureText(text).width
      g.font = fs
      const sw = sub ? g.measureText(sub).width : 0
      const padX = 36 * s
      const w = Math.max(tw, sw) + padX * 2
      const h = (sub ? 128 : 84) * s
      const tailH = d.tail === 'none' ? 0 : 30 * s
      return {
        w: w + M * 2 + (d.tail === 'left' || d.tail === 'right' ? tailH : 0),
        h: h + M * 2 + (d.tail === 'down' ? tailH : 0),
        paint: (c) => {
          const x = M + (d.tail === 'left' ? tailH : 0)
          const y = M
          bubblePath(c, x, y, w, h, 24 * s, d.tail, tailH, s)
          c.save()
          c.globalAlpha = 0.32
          c.translate(0, drop)
          c.fillStyle = ink
          c.fill()
          c.restore()
          bubblePath(c, x, y, w, h, 24 * s, d.tail, tailH, s)
          c.fillStyle = d.paper
          c.fill()
          c.lineWidth = lw
          c.lineJoin = 'round'
          c.strokeStyle = ink
          c.stroke()
          c.font = f
          inkText(c, text, x + (w - tw) / 2, y + (sub ? 46 : 44) * s, f, ink, ink, 0)
          if (sub) inkText(c, sub, x + (w - sw) / 2, y + 98 * s, fs, d.accent, ink, lw * 0.7)
        }
      }
    }
  }
}

/** 圆角框 + 尾巴（一条连着的路径，描边不断） */
function bubblePath(g: G, x: number, y: number, w: number, h: number, r: number, tail: ToonCardTail, th: number, s: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  const tw = 26 * s
  g.beginPath()
  g.moveTo(x + rr, y)
  g.arcTo(x + w, y, x + w, y + h, rr)
  if (tail === 'right' && th > 0) {
    g.lineTo(x + w, y + h * 0.55 - tw / 2)
    g.lineTo(x + w + th, y + h * 0.7)
    g.lineTo(x + w, y + h * 0.55 + tw / 2)
  }
  g.arcTo(x + w, y + h, x, y + h, rr)
  if (tail === 'down' && th > 0) {
    const cx = x + w * 0.42
    g.lineTo(cx + tw, y + h)
    g.lineTo(cx - tw * 0.2, y + h + th)
    g.lineTo(cx - tw * 0.6, y + h)
  }
  g.arcTo(x, y + h, x, y, rr)
  if (tail === 'left' && th > 0) {
    g.lineTo(x, y + h * 0.55 + tw / 2)
    g.lineTo(x - th, y + h * 0.7)
    g.lineTo(x, y + h * 0.55 - tw / 2)
  }
  g.arcTo(x, y, x + w, y, rr)
  g.closePath()
}

/** 卡片多大（像素，含描边和投影的余量）；画不了（没有画布）返回 null */
export function toonCardSize(d: ToonCardDesc): { width: number; height: number } | null {
  const g = measurer()
  if (!g) return null
  g.save()
  const plan = planCard(g, d)
  g.restore()
  return { width: Math.ceil(plan.w), height: Math.ceil(plan.h) }
}

/** 用给定的画布量卡片多大（二维版直接画在主画布上，不经过 document 建测量画布） */
export function toonCardSizeWith(g: G, d: ToonCardDesc): { width: number; height: number } {
  g.save()
  const plan = planCard(g, d)
  g.restore()
  return { width: Math.ceil(plan.w), height: Math.ceil(plan.h) }
}

/** 画进 g（画布要先按 toonCardSize 的尺寸开好、清空） */
export function drawToonCard(g: G, d: ToonCardDesc): void {
  g.save()
  const plan = planCard(g, d)
  plan.paint(g)
  g.restore()
}
