/**
 * 白卡讲解的清单类部件：条目行（✓✗ / 编号 / 圆点 / 勾选框 / 奖牌 / 警告）、四宫格、关键词标签、三连短句。条目按 at 逐条出现。
 */
import { clamp, clamp01, drawLine, easeOut, fillRR, fitText, lineWidth, prog, soft } from './fxCleanKit'
import { easeOutBack } from './fxWgKit'
import { wcardIcon } from './fxWcardKit'
import { wcardGlyphIcon } from './fxWcardMarks'
import { revealOf, titleLines, type K, type Part } from './fxWcardStack'

export type RowIcon = 'mark' | 'num' | 'dot' | 'box' | 'medal' | 'warn'
const MEDALS = ['#e8a21c', '#a3abb5', '#c47a45']
/** 「名称=数值」拆开 */
export const splitKV = (raw: string): [string, string] => {
  const i = raw.indexOf('=')
  return i < 0 ? [raw.trim(), ''] : [raw.slice(0, i).trim(), raw.slice(i + 1).trim()]
}

export function pRows(k: K, icon: RowIcon, opt: { value?: boolean } = {}): Part {
  const { c, o, S, th } = k
  const n = Math.max(1, o.items.length)
  if (!o.items.length) return { h: 0, draw: () => { } }
  const gap = S * 0.02
  const rowH = clamp((o.box.h * 0.78) / (n + 0.6) - gap, S * 0.072, S * 0.118) * clamp(k.ts, 0.85, 1.4)
  return {
    h: n * rowH + (n - 1) * gap,
    self: true,
    draw: (x, y0, w, t) =>
      o.items.forEach((it, i) => {
        const r0 = revealOf(it, i)
        const kr = prog(t, r0, 0.32)
        if (kr <= 0.001) return
        const row = { x: x - (1 - easeOut(kr)) * S * 0.05, y: y0 + i * (rowH + gap), w, h: rowH }
        c.save()
        c.globalAlpha *= clamp01(kr * 1.6)
        soft(c, S * 0.022, (k.fill === th.card ? 0.1 : 0) * k.sh, S * 0.006, () => fillRR(c, row, rowH * 0.22 * k.rad, k.fill))
        const ix = row.x + rowH * 0.5,
          iy = row.y + rowH / 2,
          ir = rowH * 0.25,
          ik = prog(t, r0 + 0.1, 0.38)
        if (icon === 'mark') wcardIcon(c, it.mark || 'ok', ix, iy, ir, ik, th)
        else if (icon === 'num') wcardIcon(c, 'num', ix, iy, ir, ik, th, i + 1)
        else if (icon === 'medal') wcardIcon(c, 'num', ix, iy, ir, ik, th, i + 1, MEDALS[i] ?? th.accent)
        else if (icon === 'warn') wcardGlyphIcon(c, 'warn', ix, iy, ir * 0.95, ik, th)
        else if (icon === 'dot') {
          c.fillStyle = th.accent
          c.beginPath()
          c.arc(ix, iy, ir * 0.42 * easeOutBack(ik), 0, Math.PI * 2)
          c.fill()
        } else {
          const b = ir * 1.6
          fillRR(c, { x: ix - b / 2, y: iy - b / 2, w: b, h: b }, b * 0.22, k.fillMute + '55')
          fillRR(c, { x: ix - b / 2 + b * 0.1, y: iy - b / 2 + b * 0.1, w: b * 0.8, h: b * 0.8 }, b * 0.16, k.fill)
          const done = prog(t, r0 + 0.45, 0.3)
          if (done > 0) wcardIcon(c, 'ok', ix, iy, b * 0.55, done, th)
        }
        const [label, value] = opt.value ? splitKV(it.text) : [it.text, '']
        const vOpt = { size: rowH * 0.32 * k.ts, weight: 800, color: th.accent }
        const vw = value ? lineWidth(c, value, vOpt) + rowH * 0.3 : 0
        const tx = row.x + rowH * 0.92,
          tw = row.w - rowH * 1.22 - vw
        const s0 = rowH * 0.34 * k.ts
        const tOpt = { size: s0, weight: 750, color: k.fillInk, accent: it.mark === 'no' ? th.no : th.accent }
        const ls = titleLines(c, label, tOpt, tw, 2)
        const sz = fitText(c, ls, { ...tOpt, size: ls.length > 1 ? Math.min(s0, rowH * 0.27 * k.ts) : s0 }, tw)
        ls.forEach((l, j) => drawLine(c, l, tx, row.y + rowH / 2 + (j - (ls.length - 1) / 2) * sz * 1.22, 'left', { ...tOpt, size: sz }))
        if (value) drawLine(c, value, row.x + row.w - rowH * 0.3, row.y + rowH / 2, 'right', vOpt)
        c.restore()
      })
  }
}

/** 四宫格（最多 6 格，两列）：编号圆 + 一句话 */
export function pGrid(k: K): Part {
  const { c, o, S, th, iw } = k
  const items = o.items.slice(0, 6)
  const rows = Math.ceil(items.length / 2),
    gap = S * 0.024
  const cw = (iw - gap) / 2,
    ch = clamp((o.box.h * 0.75) / Math.max(1, rows) - gap, S * 0.12, S * 0.2)
  return {
    h: rows * ch + (rows - 1) * gap,
    self: true,
    draw: (x, y, _w, t) =>
      items.forEach((it, i) => {
        const r0 = revealOf(it, i, 0.35, 0.3)
        const kk = prog(t, r0, 0.35)
        if (kk <= 0.001) return
        const s = 0.85 + 0.15 * easeOutBack(kk)
        const b = { x: x + (i % 2) * (cw + gap), y: y + Math.floor(i / 2) * (ch + gap), w: cw, h: ch }
        c.save()
        c.globalAlpha *= clamp01(kk * 1.6)
        c.translate(b.x + cw / 2, b.y + ch / 2)
        c.scale(s, s)
        c.translate(-b.x - cw / 2, -b.y - ch / 2)
        soft(c, S * 0.025, (k.fill === th.card ? 0.1 : 0) * k.sh, S * 0.006, () => fillRR(c, b, S * 0.03 * k.rad, k.fill))
        wcardIcon(c, 'num', b.x + S * 0.05, b.y + S * 0.05, S * 0.026, 1, th, i + 1)
        const tOpt = { size: S * 0.04 * k.ts, weight: 800, color: k.fillInk, accent: th.accent }
        const ls = titleLines(c, it.text, tOpt, cw - S * 0.06, 2)
        const sz = fitText(c, ls, tOpt, cw - S * 0.06)
        ls.forEach((l, j) => drawLine(c, l, b.x + S * 0.03, b.y + ch - S * 0.03 - sz * 1.25 * (ls.length - 1 - j) - sz * 0.6, 'left', { ...tOpt, size: sz }))
        c.restore()
      })
  }
}

/** 关键词标签：一个个弹出来、自动换行；第一个用强调色 */
export function pTags(k: K): Part {
  const { c, o, S, th, iw } = k
  const size = S * 0.036 * k.ts,
    h = size * 2.1,
    gap = S * 0.018
  const placed: Array<{ x: number; y: number; w: number; text: string }> = []
  let cx = 0,
    cy = 0
  for (const it of o.items) {
    const w = Math.min(iw, lineWidth(c, it.text, { size, weight: 800, color: '#000' }) + size * 1.6)
    if (cx > 0 && cx + w > iw) {
      cx = 0
      cy += h + gap
    }
    placed.push({ x: cx, y: cy, w, text: it.text })
    cx += w + gap
  }
  return {
    h: placed.length ? cy + h : 0,
    self: true,
    draw: (x, y, _w, t) =>
      placed.forEach((p, i) => {
        const kk = prog(t, revealOf(o.items[i], i, 0.3, 0.22), 0.3)
        if (kk <= 0.001) return
        const s = 0.7 + 0.3 * easeOutBack(kk)
        c.save()
        c.globalAlpha *= clamp01(kk * 2)
        c.translate(x + p.x + p.w / 2, y + p.y + h / 2)
        c.scale(s, s)
        c.translate(-(x + p.x + p.w / 2), -(y + p.y + h / 2))
        const hot = i === 0
        soft(c, S * 0.02, 0.1 * k.sh, S * 0.005, () => fillRR(c, { x: x + p.x, y: y + p.y, w: p.w, h }, h / 2, hot ? th.accent : k.fill))
        drawLine(c, p.text, x + p.x + p.w / 2, y + p.y + h / 2, 'center', { size, weight: 800, color: hot ? '#fff' : k.fillInk })
        c.restore()
      })
  }
}

/** 三连短句：每句一行大字，依次砸出来，最后一句用强调色 */
export function pTriple(k: K): Part {
  const { c, o, S, th, iw } = k
  const items = o.items.slice(0, 4)
  const tOpt = { size: S * 0.085 * k.ts, weight: 900, color: k.ink, fam: k.fam }
  const size = fitText(c, items.map((it) => it.text), tOpt, iw)
  const lh = size * 1.3
  return {
    h: items.length * lh,
    self: true,
    draw: (x, y, _w, t) =>
      items.forEach((it, i) => {
        const kk = prog(t, revealOf(it, i, 0.3, 0.45), 0.3)
        if (kk <= 0.001) return
        const s = 1.25 - 0.25 * easeOut(kk)
        const cy = y + lh * (i + 0.5)
        c.save()
        c.globalAlpha *= clamp01(kk * 2)
        c.translate(x, cy)
        c.scale(s, s)
        c.translate(-x, -cy)
        drawLine(c, it.text, x, cy, 'left', { ...tOpt, size, color: i === items.length - 1 ? th.accent : k.ink })
        c.restore()
      })
  }
}
