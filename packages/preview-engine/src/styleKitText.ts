/**
 * 风格套件的关键词 / 重点句排版：18 种。每种都能放关键词（短）和重点句（长，自动折行）。
 * 不画装饰性的下划线、光标竖线（用户 12-03 / 12-05 要求去掉）；强调用色块、框、圈、印章、气泡这类整块形状。
 * p = 入场进度（0..1，1 = 停稳），每种有自己的入场动作。
 */
import { mixColor, rgba } from './motionLib/kit'
import { c01, clamp, easeBack, easeOut, font, hash, inset, kitEase, roundPath, type Box, type Ctx } from './styleKitDraw'
import type { KitTheme } from './styleKitThemes'

export const KIT_TEXT_STYLES = [
  ['block', '实底色块'], ['outline', '圆角描框'], ['marker', '荧光笔涂抹'], ['tape', '胶带标签'], ['stamp', '印章'],
  ['sticky', '便签纸'], ['bubble', '对白气泡'], ['ticket', '票根'], ['vertical', '竖排条'], ['bignum', '大数字'],
  ['twotone', '双色错版'], ['chips', '标签串'], ['quote', '大引号'], ['tiles', '翻牌字块'], ['circle', '手绘圈注'],
  ['bounce', '逐字弹跳'], ['slab', '斜切色带'], ['badge', '徽章签']
] as const
export type KitTextStyle = typeof KIT_TEXT_STYLES[number][0]

/** 折行：中文按字，英文按词 */
export function wrapText(g: Ctx, text: string, maxW: number): string[] {
  const out: string[] = []
  for (const para of text.split(/\n|\|/)) {
    const tokens = para.match(/[\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]|[^\s\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]+|\s+/g) ?? []
    let line = ''
    for (const tk of tokens) {
      const next = line + tk
      if (line && g.measureText(next).width > maxW && !/^\s+$/.test(tk)) {
        out.push(line.trimEnd())
        line = tk.trimStart()
      } else line = next
    }
    if (line.trim()) out.push(line.trim())
  }
  return out.length ? out : ['']
}
/** 在框里找最大的字号：maxLines 行以内放得下 */
export function fitText(g: Ctx, th: KitTheme, role: 'title' | 'font' | 'num', text: string, w: number, h: number, maxLines: number, maxSize: number, weight?: number, lh = 1.2): { size: number; lines: string[] } {
  let size = Math.max(6, maxSize)
  for (let i = 0; i < 40; i += 1) {
    g.font = font(th, role, size, weight)
    const lines = wrapText(g, text, w)
    const widest = Math.max(...lines.map((l) => g.measureText(l).width))
    if (lines.length <= maxLines && lines.length * size * lh <= h && widest <= w + 0.5) return { size, lines }
    size *= 0.92
    if (size < 6) break
  }
  g.font = font(th, role, size, weight)
  return { size, lines: wrapText(g, text, w).slice(0, maxLines) }
}
function lines(g: Ctx, ls: string[], cx: number, cy: number, size: number, lh = 1.2, align: CanvasTextAlign = 'center', x0 = 0): void {
  g.textAlign = align
  g.textBaseline = 'middle'
  const top = cy - ((ls.length - 1) * size * lh) / 2
  ls.forEach((l, i) => g.fillText(l, align === 'left' ? x0 : cx, top + i * size * lh))
}
/** 文字是不是以数字为主（大数字排法用） */
function numberParts(text: string): { num: string; rest: string } | null {
  const m = /^(\D{0,6}?)([+-]?\d+(?:[.,]\d+)?\s*[%倍万亿千百x×]?)(.*)$/.exec(text.trim())
  return m ? { num: (m[2] ?? '').trim(), rest: `${(m[1] ?? '').trim()} ${(m[3] ?? '').trim()}`.trim() } : null
}

export function lightColor(hex: string): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  if (!m) return false
  const n = parseInt(m[1] as string, 16)
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.68
}

export type KitTextOpts = { unit: number; em?: boolean; seed?: number; vertical?: boolean; t?: number }

export function drawKitText(g: Ctx, style: KitTextStyle, b0: Box, text: string, th: KitTheme, p: number, o: KitTextOpts): void {
  const unit = o.unit
  const k = kitEase(th, p)
  const em = Boolean(o.em)
  const seed = o.seed ?? 0
  const maxLines = em ? 4 : 2
  const big = Math.min(b0.h * (em ? 0.32 : 0.6), unit * (em ? 0.062 : 0.11))
  const ink = th.ink
  // 色块上的字：深色主题用底色（深），浅色主题用卡片色（浅）；强调色本身很浅时改墨色
  const onAccent = lightColor(th.accent) ? (th.dark ? th.paper : th.ink) : th.dark ? th.ink : th.card
  const r = th.radius * unit
  g.save()
  g.globalAlpha *= c01(p * 3)
  const fill = (color: string): void => { g.fillStyle = color; g.fill() }
  // 竖排只放在窄条里；横向的格子里选了竖排就改成实底色块
  if (style === 'vertical' && !o.vertical && b0.w > b0.h * 1.2) { g.restore(); drawKitText(g, 'block', b0, text, th, p, o); return }
  const vertical = o.vertical || style === 'vertical'
  if (vertical) {
    // 竖排：每个字一行，窄条底色
    const chars = [...text.replace(/\s+/g, '')].slice(0, 14)
    const size = Math.min(b0.w * 0.62, (b0.h * 0.9) / Math.max(1, chars.length) / 1.12)
    const bw = size * 1.5
    const bx = b0.x + (b0.w - bw) / 2
    const bh = Math.min(b0.h, chars.length * size * 1.12 + size * 0.8)
    const grow = style === 'vertical' ? k : 1
    roundPath(g, { x: bx, y: b0.y, w: bw, h: bh * grow }, Math.min(r, bw / 2), th.hand, seed)
    fill(style === 'vertical' || style === 'block' ? th.accent : rgba(th.card, 0.92))
    g.fillStyle = style === 'vertical' || style === 'block' ? onAccent : ink
    g.font = font(th, 'title', size)
    g.textAlign = 'center'; g.textBaseline = 'middle'
    chars.forEach((ch, i) => { if ((i + 0.5) / chars.length <= grow + 0.001) g.fillText(ch, bx + bw / 2, b0.y + size * 0.4 + (i + 0.5) * size * 1.12) })
    g.restore()
    return
  }
  const pad = Math.min(b0.h, b0.w) * 0.12
  const fitIn = (w: number, h: number, role: 'title' | 'font' = 'title', weight?: number): { size: number; lines: string[] } =>
    fitText(g, th, em && role === 'title' ? 'title' : role, text, w, h, maxLines, big, em ? Math.min(th.weight, 800) : weight)
  // 按字数收一张紧凑的牌子（不撑满整个格子）
  const card = (wk = 1): { b: Box; f: { size: number; lines: string[] } } => {
    const f = fitIn(b0.w - pad * 2, b0.h - pad * 2)
    g.font = font(th, 'title', f.size, em ? Math.min(th.weight, 800) : undefined)
    const tw = Math.max(...f.lines.map((l) => g.measureText(l).width))
    const w = Math.min(b0.w, (tw + pad * 2) * wk)
    const h = Math.min(b0.h, f.lines.length * f.size * 1.2 + pad * 1.6)
    return { b: { x: b0.x + (b0.w - w) / 2, y: b0.y + (b0.h - h) / 2, w, h }, f }
  }
  switch (style) {
    case 'block':
    case 'outline':
    case 'badge': {
      const { b, f } = card(style === 'badge' ? 1.12 : 1)
      const s = 0.85 + 0.15 * k
      g.translate(b.x + b.w / 2, b.y + b.h / 2); g.scale(s, s); g.translate(-(b.x + b.w / 2), -(b.y + b.h / 2))
      roundPath(g, b, style === 'badge' ? b.h / 2 : r, th.hand, seed)
      if (style === 'outline') {
        fill(rgba(th.card, 0.9))
        g.strokeStyle = th.accent; g.lineWidth = Math.max(2, unit * 0.0045); roundPath(g, b, r, th.hand, seed); g.stroke()
        g.fillStyle = ink
      } else {
        fill(style === 'badge' ? th.accent2 : th.accent)
        g.fillStyle = style === 'badge' ? th.ink : onAccent
      }
      g.font = font(th, 'title', f.size)
      if (style === 'badge') {
        const d = b.h * 0.28
        g.save(); g.fillStyle = th.card; g.beginPath(); g.arc(b.x + b.h * 0.42, b.y + b.h / 2, d, 0, Math.PI * 2); g.fill(); g.restore()
        g.font = font(th, 'title', f.size * 0.92)
        lines(g, f.lines, b.x + b.w / 2 + b.h * 0.22, b.y + b.h / 2, f.size * 0.92)
      } else lines(g, f.lines, b.x + b.w / 2, b.y + b.h / 2, f.size)
      break
    }
    case 'marker': {
      const f = fitIn(b0.w - pad, b0.h - pad)
      g.font = font(th, 'title', f.size)
      const top = b0.y + b0.h / 2 - ((f.lines.length - 1) * f.size * 1.25) / 2
      f.lines.forEach((l, i) => {
        const w = g.measureText(l).width
        const x = b0.x + (b0.w - w) / 2
        const y = top + i * f.size * 1.25
        const grow = c01(k * 1.3 - i * 0.2)
        g.save(); g.fillStyle = rgba(th.accent2, 0.55)
        roundPath(g, { x: x - f.size * 0.15, y: y - f.size * 0.05, w: (w + f.size * 0.3) * grow, h: f.size * 0.55 }, f.size * 0.12, th.hand + 0.3, seed + i)
        g.fill(); g.restore()
        g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(l, b0.x + b0.w / 2, y)
      })
      break
    }
    case 'tape':
    case 'sticky': {
      const { b, f } = card(1.08)
      const rot = (style === 'tape' ? -2.5 : 2) * (1 - 0.6 * k) + (hash(seed) - 0.5) * 2
      g.translate(b.x + b.w / 2, b.y + b.h / 2); g.rotate((rot * Math.PI) / 180)
      g.translate(0, (1 - k) * -b.h * 0.4)
      g.translate(-(b.x + b.w / 2), -(b.y + b.h / 2))
      g.save(); g.shadowColor = rgba('#000', 0.18); g.shadowBlur = unit * 0.012; g.shadowOffsetY = unit * 0.005
      roundPath(g, b, style === 'sticky' ? unit * 0.004 : unit * 0.003, th.hand, seed)
      fill(style === 'sticky' ? mixColor(th.accent2, '#FFFFFF', 0.35) : th.card)
      g.restore()
      if (style === 'tape') {
        g.fillStyle = rgba(th.accent, 0.55)
        g.fillRect(b.x - unit * 0.012, b.y + b.h * 0.18, unit * 0.04, b.h * 0.64)
        g.fillRect(b.x + b.w - unit * 0.028, b.y + b.h * 0.18, unit * 0.04, b.h * 0.64)
      } else {
        const c = Math.min(b.w, b.h) * 0.22
        g.fillStyle = rgba('#000', 0.1); g.beginPath(); g.moveTo(b.x + b.w - c, b.y + b.h); g.lineTo(b.x + b.w, b.y + b.h - c); g.lineTo(b.x + b.w - c, b.y + b.h - c); g.closePath(); g.fill()
      }
      g.fillStyle = ink; g.font = font(th, 'title', f.size); lines(g, f.lines, b.x + b.w / 2, b.y + b.h / 2, f.size)
      break
    }
    case 'stamp': {
      const f = fitIn(b0.w * 0.62, b0.h * 0.5)
      const d = Math.min(b0.w, b0.h) * 0.92
      const cx = b0.x + b0.w / 2, cy = b0.y + b0.h / 2
      const s = 1.5 - 0.5 * easeOut(p)
      g.translate(cx, cy); g.rotate(-0.14); g.scale(s, s)
      g.strokeStyle = th.accent; g.lineWidth = Math.max(2, unit * 0.006)
      roundPath(g, { x: -Math.max(d, f.size * 4) / 2 * 1.15, y: -d / 2 * 0.62, w: Math.max(d, f.size * 4) * 1.15, h: d * 0.62 }, d * 0.12, 0.6, seed); g.stroke()
      g.lineWidth = Math.max(1, unit * 0.002)
      roundPath(g, { x: -Math.max(d, f.size * 4) / 2 * 1.05, y: -d / 2 * 0.5, w: Math.max(d, f.size * 4) * 1.05, h: d * 0.5 }, d * 0.1, 0.6, seed + 1); g.stroke()
      g.fillStyle = th.accent; g.font = font(th, 'title', f.size); lines(g, f.lines, 0, 0, f.size)
      break
    }
    case 'bubble': {
      const { b, f } = card(1.1)
      const s = 0.6 + 0.4 * easeBack(p, 2.2)
      const tx = b.x + b.w * 0.2, ty = b.y + b.h
      g.translate(tx, ty); g.scale(s, s); g.translate(-tx, -ty)
      roundPath(g, b, Math.min(b.h / 2, unit * 0.04), th.hand, seed)
      g.moveTo(b.x + b.w * 0.16, b.y + b.h - 1); g.lineTo(b.x + b.w * 0.1, b.y + b.h + unit * 0.035); g.lineTo(b.x + b.w * 0.3, b.y + b.h - 1)
      fill(th.card)
      g.strokeStyle = th.ink; g.lineWidth = Math.max(1.5, unit * 0.0035); g.stroke()
      g.fillStyle = ink; g.font = font(th, 'title', f.size); lines(g, f.lines, b.x + b.w / 2, b.y + b.h / 2, f.size)
      break
    }
    case 'ticket': {
      const { b, f } = card(1.25)
      g.translate((1 - k) * b0.w * 0.3, 0)
      const n = b.h * 0.16
      g.beginPath()
      g.moveTo(b.x, b.y); g.lineTo(b.x + b.w, b.y); g.lineTo(b.x + b.w, b.y + b.h / 2 - n)
      g.arc(b.x + b.w, b.y + b.h / 2, n, -Math.PI / 2, Math.PI / 2, true)
      g.lineTo(b.x + b.w, b.y + b.h); g.lineTo(b.x, b.y + b.h); g.lineTo(b.x, b.y + b.h / 2 + n)
      g.arc(b.x, b.y + b.h / 2, n, Math.PI / 2, -Math.PI / 2, true); g.closePath()
      fill(th.accent)
      g.fillStyle = rgba(th.dark ? th.paper : th.card, 0.6)
      for (let y = b.y + b.h * 0.12; y < b.y + b.h * 0.9; y += b.h * 0.13) { g.beginPath(); g.arc(b.x + b.w * 0.2, y, unit * 0.0025, 0, Math.PI * 2); g.fill() }
      g.fillStyle = onAccent; g.font = font(th, 'title', f.size * 0.92); lines(g, f.lines, b.x + b.w * 0.6, b.y + b.h / 2, f.size * 0.92)
      break
    }
    case 'bignum': {
      const parts = numberParts(text)
      if (!parts || !parts.num) { drawKitText(g, 'block', b0, text, th, p, o); break }
      const shown = (() => {
        const m = /^([+-]?)(\d+(?:\.\d+)?)(.*)$/.exec(parts.num)
        if (!m) return parts.num
        const v = Number(m[2]) * easeOut(p)
        const dec = (m[2] ?? '').includes('.') ? ((m[2] ?? '').split('.')[1] ?? '').length : 0
        return `${m[1]}${v.toFixed(dec)}${m[3]}`
      })()
      const ns = fitText(g, th, 'num', parts.num, b0.w * 0.95, b0.h * (parts.rest ? 0.66 : 0.9), 1, b0.h * 0.75, 900).size
      g.fillStyle = th.accent; g.font = font(th, 'num', ns, 900); g.textAlign = 'center'; g.textBaseline = 'alphabetic'
      g.fillText(shown, b0.x + b0.w / 2, b0.y + b0.h * (parts.rest ? 0.66 : 0.82))
      if (parts.rest) {
        const ls = fitText(g, th, 'font', parts.rest, b0.w * 0.9, b0.h * 0.26, 1, ns * 0.32, 700)
        g.fillStyle = th.ink; g.font = font(th, 'font', ls.size, 700); g.textBaseline = 'middle'
        g.fillText(ls.lines[0] ?? '', b0.x + b0.w / 2, b0.y + b0.h * 0.84)
      }
      break
    }
    case 'twotone': {
      const f = fitIn(b0.w - pad, b0.h - pad, 'title', 900)
      g.font = font(th, 'title', f.size, 900)
      const off = unit * 0.006 * (2 - k)
      g.fillStyle = rgba(th.accent2, 0.85); lines(g, f.lines, b0.x + b0.w / 2 + off, b0.y + b0.h / 2 + off, f.size)
      g.globalCompositeOperation = th.dark ? 'source-over' : 'multiply'
      g.fillStyle = th.accent; lines(g, f.lines, b0.x + b0.w / 2 - off * 0.4, b0.y + b0.h / 2 - off * 0.4, f.size)
      break
    }
    case 'chips': {
      const parts = text.split(/[\s|，,、/]+/).filter(Boolean)
      const words = parts.length > 1 ? parts.slice(0, 4) : [...text].reduce<string[]>((a, ch, i) => { if (i % 2 === 0) a.push(ch); else a[a.length - 1] += ch; return a }, []).slice(0, 4)
      const size = Math.min(b0.h * 0.34, unit * 0.09)
      g.font = font(th, 'title', size)
      const ws = words.map((w) => g.measureText(w).width + size * 1.1)
      const rowsW = ws.reduce((s, w) => s + w + size * 0.3, 0)
      const scale = Math.min(1, b0.w / rowsW)
      let x = b0.x + (b0.w - rowsW * scale) / 2
      words.forEach((w, i) => {
        const a = c01(k * words.length - i)
        const bw = ws[i] as number * scale
        const bh = size * 1.6 * scale
        const y = b0.y + (b0.h - bh) / 2 + (1 - a) * bh * 0.6
        g.globalAlpha = a
        roundPath(g, { x, y, w: bw, h: bh }, bh / 2, th.hand, seed + i)
        fill(i % 2 ? th.accent2 : th.accent)
        g.fillStyle = i % 2 ? th.ink : onAccent; g.font = font(th, 'title', size * scale); g.textAlign = 'center'; g.textBaseline = 'middle'
        g.fillText(w, x + bw / 2, y + bh / 2)
        x += bw + size * 0.3 * scale
      })
      break
    }
    case 'quote': {
      const f = fitIn(b0.w * 0.78, b0.h * 0.8, 'title')
      const qs = Math.min(b0.h * 0.6, f.size * 2.6)
      g.fillStyle = rgba(th.accent, 0.9); g.font = font(th, 'title', qs, 900); g.textBaseline = 'top'; g.textAlign = 'left'
      g.fillText('“', b0.x, b0.y - qs * 0.15)
      g.textAlign = 'right'; g.textBaseline = 'bottom'; g.fillText('”', b0.x + b0.w, b0.y + b0.h + qs * 0.45)
      g.fillStyle = ink; g.font = font(th, 'title', f.size)
      const shown = f.lines.map((l, i) => [...l].slice(0, Math.ceil(c01(k * f.lines.length - i) * [...l].length)).join(''))
      lines(g, shown, b0.x + b0.w / 2, b0.y + b0.h / 2, f.size)
      break
    }
    case 'tiles': {
      const chars = [...text.replace(/\s+/g, '')].slice(0, 10)
      const n = chars.length || 1
      const size = Math.min((b0.w * 0.92) / n / 1.12, b0.h * 0.7)
      const gap = size * 0.12
      const total = n * size + (n - 1) * gap
      chars.forEach((ch, i) => {
        const a = c01(k * (n + 2) / 1.0 - i)
        const x = b0.x + (b0.w - total) / 2 + i * (size + gap)
        const y = b0.y + (b0.h - size) / 2
        const sy = Math.abs(Math.cos((1 - a) * Math.PI / 2))
        g.save(); g.translate(x + size / 2, y + size / 2); g.scale(1, Math.max(0.02, a < 1 ? sy * a : 1)); g.translate(-(x + size / 2), -(y + size / 2))
        roundPath(g, { x, y, w: size, h: size }, size * 0.16, th.hand, seed + i)
        fill(i % 3 === 1 ? th.accent : th.dark ? th.card : th.ink)
        g.fillStyle = i % 3 === 1 ? onAccent : th.dark ? th.ink : th.card
        g.font = font(th, 'title', size * 0.66); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, x + size / 2, y + size * 0.53)
        g.restore()
      })
      break
    }
    case 'circle': {
      const f = fitIn(b0.w * 0.74, b0.h * 0.6)
      g.font = font(th, 'title', f.size)
      g.fillStyle = ink; lines(g, f.lines, b0.x + b0.w / 2, b0.y + b0.h / 2, f.size)
      const tw = Math.max(...f.lines.map((l) => g.measureText(l).width))
      const rx = Math.min(b0.w / 2, tw * 0.62 + f.size * 0.6), ry = Math.min(b0.h / 2, f.lines.length * f.size * 0.75 + f.size * 0.4)
      g.strokeStyle = th.accent; g.lineWidth = Math.max(2, unit * 0.005); g.lineCap = 'round'
      g.beginPath()
      const end = Math.PI * 2 * 1.08 * easeOut(p)
      for (let a = 0; a <= end; a += 0.08) {
        const wob = 1 + Math.sin(a * 3 + seed) * 0.025
        const x = b0.x + b0.w / 2 + Math.cos(a - 2.2) * rx * wob, y = b0.y + b0.h / 2 + Math.sin(a - 2.2) * ry * wob * (1 + a * 0.01)
        if (a === 0) g.moveTo(x, y); else g.lineTo(x, y)
      }
      g.stroke()
      break
    }
    case 'bounce': {
      const f = fitIn(b0.w - pad, b0.h - pad, 'title', 900)
      g.font = font(th, 'title', f.size, 900)
      const top = b0.y + b0.h / 2 - ((f.lines.length - 1) * f.size * 1.25) / 2
      let idx = 0
      const total = f.lines.reduce((s, l) => s + [...l].length, 0)
      f.lines.forEach((l, li) => {
        const cs = [...l]
        const w = g.measureText(l).width
        let x = b0.x + (b0.w - w) / 2
        cs.forEach((ch) => {
          const cw = g.measureText(ch).width
          const a = c01(p * (total + 4) * 0.7 - idx * 0.7)
          const dy = (1 - easeBack(a, 2.6)) * f.size * 0.9
          g.globalAlpha = c01(a * 2)
          g.fillStyle = idx % 4 === 1 ? th.accent : ink
          g.textAlign = 'left'; g.textBaseline = 'middle'
          g.fillText(ch, x, top + li * f.size * 1.25 + dy + Math.sin(idx * 1.7) * f.size * 0.05)
          x += cw; idx += 1
        })
      })
      break
    }
    case 'slab': {
      const { b, f } = card(1.15)
      const sk = b.h * 0.35
      g.translate((1 - k) * -b0.w * 0.4, 0)
      g.beginPath(); g.moveTo(b.x + sk, b.y); g.lineTo(b.x + b.w, b.y); g.lineTo(b.x + b.w - sk, b.y + b.h); g.lineTo(b.x, b.y + b.h); g.closePath()
      fill(th.accent)
      g.fillStyle = rgba(th.accent2, 0.9); g.beginPath(); g.moveTo(b.x + b.w - sk * 0.4, b.y); g.lineTo(b.x + b.w + sk * 0.3, b.y); g.lineTo(b.x + b.w - sk * 0.4, b.y + b.h); g.lineTo(b.x + b.w - sk * 1.1, b.y + b.h); g.closePath(); g.fill()
      g.fillStyle = onAccent; g.font = font(th, 'title', f.size); g.save(); g.transform(1, 0, -0.12, 1, (b.y + b.h / 2) * 0.12, 0)
      lines(g, f.lines, b.x + b.w / 2, b.y + b.h / 2, f.size); g.restore()
      break
    }
    default:
      drawKitText(g, 'block', b0, text, th, p, o)
  }
  g.restore()
  void clamp
  void inset
}
