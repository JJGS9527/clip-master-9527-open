/**
 * 像素卡片的关键词 / 重点词 / 并列词排法 w01–w22：词怎么摆、装在什么像素容器里。
 * 每种排法都按块的大小排：先找能放下的行数和字号（让字尽量大），再居中，块里不留大片空白。
 * 入场一个一个跳出来；停稳后有小动作（发散短线跳动、勾和点沿线走、字带滚动）。
 */
import { drawPxIconC, type IconPal } from './pixelIcons'
import { burst, clamp01, easeOut, measure, prog, pxPanel, pxText, setFont, shade, snap, sparkle, stepped, type Box, type Ctx } from './pixelKit'
import type { PxPalette } from './pixelThemes'

export const PX_WORDS: Array<[string, string]> = [
  ['w01', '胶囊行'],
  ['w02', '方块标签网格'],
  ['w03', '图标胶囊'],
  ['w04', '箭头价签'],
  ['w05', '便签方块'],
  ['w06', '对话气泡'],
  ['w07', '#话题下划线'],
  ['w08', '编号胶囊'],
  ['w09', '阶梯错开'],
  ['w10', '金色横幅 + 发散短线'],
  ['w11', '皇冠大字'],
  ['w12', '星星闪框'],
  ['w13', '像素粗下划线'],
  ['w14', '卷轴横幅'],
  ['w15', '计分板字块'],
  ['w16', '滚动字带'],
  ['w17', '竖排堆叠'],
  ['w18', '打勾清单'],
  ['w19', '圆点连线'],
  ['w20', '括号归纳'],
  ['w21', '双线印章'],
  ['w22', '票券']
]
export const PX_WORD_IDS = PX_WORDS.map(([id]) => id)
export const PX_WORD_SAMPLES: Record<'K' | 'E' | 'L', string[]> = { K: ['选题', '运营'], E: ['内容策划'], L: ['选题思路', '脚本结构', '拍摄要点', '后期剪辑'] }

export type WordCtx = { g: Ctx; p: number; pal: PxPalette; ip: IconPal; font: string; t: number; notch: number; icon: string }

type Laid = { word: string; x: number; y: number; w: number; h: number; i: number }
/** 把词排成几行，返回每个词的格子和字号；padX / chipH 是按字号算的内边距和高度系数 */
function flow(c: WordCtx, words: string[], b: Box, o: { padX: number; hk: number; gapK?: number; extra?: number; maxFs?: number; rows?: number }): { laid: Laid[]; fs: number } {
  const { g } = c
  const n = words.length
  const base = 100
  const ww = words.map((w) => measure(g, w, base, 900, c.font) / base)
  let best = { fs: 0, rows: 1 }
  const tryRows = o.rows ? [o.rows] : Array.from({ length: n }, (_, i) => i + 1)
  for (const r of tryRows) {
    const per = Math.ceil(n / r)
    let need = 0
    for (let ri = 0; ri < r; ri += 1) {
      const part = ww.slice(ri * per, ri * per + per)
      if (!part.length) continue
      // 宽度 = 字宽 + 内边距 + 词间缝（都按字号成比例）
      const w = part.reduce((a, v) => a + v + o.padX * 2 + (o.extra ?? 0), 0) + (part.length - 1) * (o.gapK ?? 0.5)
      need = Math.max(need, w)
    }
    const fsW = b.w / Math.max(0.1, need)
    const fsH = b.h / (r * o.hk + (r - 1) * (o.gapK ?? 0.5))
    const fs = Math.min(fsW, fsH, o.maxFs ?? Infinity)
    if (fs > best.fs * 1.04) best = { fs, rows: r }
  }
  const fs = Math.max(8, best.fs)
  const per = Math.ceil(n / best.rows)
  const gap = (o.gapK ?? 0.5) * fs
  const h = o.hk * fs
  const total = best.rows * h + (best.rows - 1) * gap
  const laid: Laid[] = []
  for (let ri = 0; ri < best.rows; ri += 1) {
    const part = words.slice(ri * per, ri * per + per)
    const widths = part.map((w) => measure(g, w, fs, 900, c.font) + (o.padX * 2 + (o.extra ?? 0)) * fs)
    const rw = widths.reduce((a, v) => a + v, 0) + (part.length - 1) * gap
    let x = b.x + (b.w - rw) / 2
    const y = b.y + (b.h - total) / 2 + ri * (h + gap)
    part.forEach((w, k) => {
      laid.push({ word: w, x, y, w: widths[k]!, h, i: ri * per + k })
      x += widths[k]! + gap
    })
  }
  return { laid, fs }
}
/** 一个词跳出来的进度（一格一格往上弹） */
const popK = (c: WordCtx, i: number): number => stepped(easeOut(prog(c.t, 0.08 + i * 0.12, 0.32)), 5)
function pop(c: WordCtx, l: Laid, draw: (k: number) => void): void {
  const k = popK(c, l.i)
  if (k <= 0) return
  const { g, p } = c
  g.save()
  g.globalAlpha *= Math.min(1, k * 2)
  g.translate(0, snap((1 - k) * p * 6, p))
  draw(k)
  g.restore()
}
const word = (c: WordCtx, s: string, x: number, y: number, fs: number, color: string, align: CanvasTextAlign = 'center', maxW?: number): number =>
  pxText(c.g, s, x, y, fs, { family: c.font, weight: 900, color, align, maxW })

/** 一个词放进一块的最大字号版：给重点词（大字）用 */
function single(c: WordCtx, s: string, b: Box, hk: number, wk: number): { fs: number; w: number } {
  const fsH = b.h / hk
  const tw = measure(c.g, s, 100, 900, c.font) / 100
  const fs = Math.min(fsH, b.w / (tw + wk))
  return { fs, w: tw * fs }
}

export function drawPxWords(c: WordCtx, look: string, words0: string[], b: Box): void {
  const words = words0.filter(Boolean).slice(0, 6)
  if (!words.length) return
  const { g, p, pal } = c
  const T = c.t
  const line = pal.panelLine
  switch (look) {
    case 'w02': {
      // 等宽方块网格
      const n = words.length
      const cols = n <= 2 ? n : n <= 4 ? 2 : 3
      const rows = Math.ceil(n / cols)
      const gap = p * 3
      const cw = (b.w - gap * (cols - 1)) / cols,
        ch = Math.min((b.h - gap * (rows - 1)) / rows, cw * 0.6)
      const y0 = b.y + (b.h - (rows * ch + (rows - 1) * gap)) / 2
      words.forEach((w, i) => {
        const r = { x: b.x + (i % cols) * (cw + gap), y: y0 + Math.floor(i / cols) * (ch + gap), w: cw, h: ch }
        pop(c, { word: w, ...r, i }, () => {
          const inner = pxPanel(g, r, p, { fill: i % 2 ? pal.accentDark : pal.accent, line, shadow: pal.shadow, notch: c.notch })
          word(c, w, inner.x + inner.w / 2, inner.y + inner.h / 2, Math.min(inner.h * 0.5, (inner.w * 0.86) / Math.max(1, w.length)), '#FFFFFF')
        })
      })
      return
    }
    case 'w03':
    case 'w08': {
      const { laid, fs } = flow(c, words, b, { padX: 0.55, hk: 1.9, extra: 1.25, maxFs: b.h * 0.42 })
      laid.forEach((l) =>
        pop(c, l, () => {
          const inner = pxPanel(g, l, p, { fill: look === 'w03' ? pal.accentSoft : pal.panel, line: look === 'w03' ? pal.accentDark : line, shadow: pal.shadow, notch: 2 })
          const s = inner.h * 0.62
          if (look === 'w03') drawPxIconC(g, c.icon, inner.x + fs * 0.55 + s / 2, inner.y + inner.h / 2, s, c.ip)
          else {
            const d = { x: inner.x + fs * 0.35, y: inner.y + (inner.h - s) / 2, w: s, h: s }
            pxPanel(g, d, p, { fill: pal.accent2, line, notch: 1 })
            word(c, String(l.i + 1), d.x + s / 2, d.y + s / 2, s * 0.6, pal.ink)
          }
          word(c, l.word, inner.x + fs * 0.55 + s + fs * 0.3, inner.y + inner.h / 2, fs, look === 'w03' ? pal.accentDark : pal.ink, 'left')
        })
      )
      return
    }
    case 'w04':
    case 'w22': {
      const { laid, fs } = flow(c, words, b, { padX: 0.6, hk: 1.9, extra: 0.6, maxFs: b.h * 0.42 })
      laid.forEach((l) =>
        pop(c, l, () => {
          const inner = pxPanel(g, l, p, { fill: look === 'w04' ? pal.accentSoft : pal.accent2, line: look === 'w04' ? pal.accentDark : line, shadow: pal.shadow, notch: 1 })
          if (look === 'w04') {
            // 左端小三角缺口 + 穿绳孔
            g.save()
            g.fillStyle = pal.card
            for (let k = 0; k < 3; k += 1) g.fillRect(inner.x - p, inner.y + inner.h / 2 - (3 - k) * p, (k + 1) * p, (3 - k) * 2 * p)
            g.fillStyle = line
            g.fillRect(snap(inner.x + fs * 0.35, p), snap(inner.y + inner.h / 2 - p, p), p * 2, p * 2)
            g.restore()
          } else {
            // 票券：上下各一排小孔 + 两侧半圆缺口
            g.save()
            g.fillStyle = pal.card
            for (const sx of [inner.x - p, inner.x + inner.w - p]) g.fillRect(sx, inner.y + inner.h / 2 - p * 2, p * 2, p * 4)
            g.fillStyle = shade(pal.accent2, -0.25)
            for (let x = inner.x + p * 3; x < inner.x + inner.w - p * 3; x += p * 3) g.fillRect(x, inner.y + p, p, p)
            g.restore()
          }
          word(c, l.word, inner.x + inner.w / 2 + fs * 0.2, inner.y + inner.h / 2, fs, look === 'w04' ? pal.accentDark : pal.ink)
        })
      )
      return
    }
    case 'w05': {
      const { laid, fs } = flow(c, words, b, { padX: 0.5, hk: 2.3, gapK: 0.6, maxFs: b.h * 0.38 })
      laid.forEach((l) =>
        pop(c, l, () => {
          const inner = pxPanel(g, l, p, { fill: l.i % 2 ? pal.accentSoft : shade(pal.accent2, 0.45), line, shadow: pal.shadow, notch: 0 })
          // 折角
          g.save()
          g.fillStyle = shade(pal.accent2, -0.15)
          for (let k = 0; k < 3; k += 1) g.fillRect(inner.x + inner.w - (k + 1) * p, inner.y + inner.h - (3 - k) * p, p, (3 - k) * p)
          g.restore()
          word(c, l.word, inner.x + inner.w / 2, inner.y + inner.h / 2, fs, pal.ink)
        })
      )
      return
    }
    case 'w06': {
      const { laid, fs } = flow(c, words, b, { padX: 0.6, hk: 2.3, gapK: 0.7, maxFs: b.h * 0.36 })
      laid.forEach((l) =>
        pop(c, l, () => {
          const body = { ...l, h: l.h * 0.78 }
          const inner = pxPanel(g, body, p, { fill: l.i % 2 ? pal.panel : pal.accentSoft, line, shadow: pal.shadow, notch: 2 })
          g.save()
          g.fillStyle = line
          const tx = snap(body.x + body.w * (l.i % 2 ? 0.72 : 0.22), p)
          for (let k = 0; k < 3; k += 1) g.fillRect(tx + (l.i % 2 ? -k : k) * p, snap(body.y + body.h, p) + k * p, p * 2, p)
          g.restore()
          word(c, l.word, inner.x + inner.w / 2, inner.y + inner.h / 2, fs, pal.ink)
        })
      )
      return
    }
    case 'w07': {
      const { laid, fs } = flow(c, words.map((w) => '#' + w), b, { padX: 0.25, hk: 1.8, gapK: 0.8, maxFs: b.h * 0.45 })
      laid.forEach((l) =>
        pop(c, l, (k) => {
          word(c, l.word, l.x + l.w / 2, l.y + l.h * 0.42, fs, l.i % 2 ? pal.accentDark : pal.ink)
          g.save()
          g.fillStyle = pal.accent2
          g.fillRect(snap(l.x, p), snap(l.y + l.h * 0.78, p), snap(l.w * k, p), p * 2)
          g.restore()
        })
      )
      return
    }
    case 'w09': {
      // 阶梯：每个词一行，往右下错开
      const n = words.length
      const rowH = b.h / n
      const fs = Math.min(rowH / 1.8, b.w / (Math.max(...words.map((w) => measure(g, w, 100, 900, c.font) / 100)) + 1.4 + n * 0.6))
      words.forEach((w, i) => {
        const tw = measure(g, w, fs, 900, c.font) + fs * 1.2
        const x = b.x + ((b.w - tw) * i) / Math.max(1, n - 1)
        const r = { x, y: b.y + i * rowH + (rowH - fs * 1.7) / 2, w: tw, h: fs * 1.7 }
        pop(c, { word: w, ...r, i }, () => {
          const inner = pxPanel(g, r, p, { fill: i === n - 1 ? pal.accent2 : pal.accentSoft, line, shadow: pal.shadow, notch: 1 })
          word(c, w, inner.x + inner.w / 2, inner.y + inner.h / 2, fs, pal.ink)
        })
      })
      return
    }
    case 'w10':
    case 'w11':
    case 'w12':
    case 'w13':
    case 'w14':
    case 'w21': {
      // 大字一类：一个词（多个词时取第一个做大字，其余排成一行小胶囊）
      const top = words.length > 1 ? { ...b, h: b.h * 0.66 } : b
      const s = words[0]!
      // 皇冠：块扁就放在字左边，块高就放在字上面
      const side = look === 'w11' && top.w > top.h * 2.6
      const crown = look === 'w11' ? (side ? Math.min(top.h * 0.8, top.w * 0.18) : top.h * 0.3) : 0
      const area = side ? { x: top.x + crown * 1.2, y: top.y, w: top.w - crown * 1.4, h: top.h } : { x: top.x + top.w * 0.1, y: top.y + crown, w: top.w * 0.8, h: top.h - crown }
      const { fs, w } = single(c, s, area, look === 'w13' ? 1.7 : 1.75, look === 'w14' ? 2.2 : 1.3)
      const bw = w + fs * (look === 'w14' ? 2 : 1.1),
        bh = fs * 1.55
      const r = { x: area.x + (area.w - bw) / 2, y: area.y + (area.h - bh) / 2, w: bw, h: bh }
      const k = popK(c, 0)
      if (k > 0) {
        g.save()
        g.globalAlpha *= Math.min(1, k * 2)
        g.translate(0, snap((1 - k) * p * 8, p))
        if (look === 'w10') {
          const inner = pxPanel(g, r, p, { fill: pal.accent2, line, shadow: pal.shadow, notch: 2, hi: shade(pal.accent2, 0.4), lw: 1 })
          pxPanel(g, inset2(inner, p), p, { line: shade(pal.accent2, -0.2), notch: 1, lw: 1 })
          burst(g, r, p, pal.accent2Dark, T)
          word(c, s, r.x + r.w / 2, r.y + r.h / 2, fs, pal.ink)
        } else if (look === 'w11') {
          if (side) drawPxIconC(g, 'crown', r.x - crown * 0.55, r.y + r.h / 2, crown * 0.9, c.ip)
          else drawPxIconC(g, 'crown', r.x + r.w / 2, r.y - crown * 0.45, crown * 0.9, c.ip)
          word(c, s, r.x + r.w / 2, r.y + r.h / 2, fs, pal.accentDark)
          g.fillStyle = pal.accent2
          g.fillRect(snap(r.x + fs * 0.3, p), snap(r.y + r.h - p * 3, p), snap(r.w - fs * 0.6, p), p * 2)
        } else if (look === 'w12') {
          pxPanel(g, r, p, { fill: pal.panel, line, shadow: pal.shadow, notch: 3 })
          const tw = 0.5 + 0.5 * Math.sin(T * 3)
          sparkle(g, r.x - p * 2, r.y + p * 2, p, pal.accent2, 1 + Math.round(tw * 2))
          sparkle(g, r.x + r.w + p * 2, r.y + r.h - p * 2, p, pal.accent2, 1 + Math.round((1 - tw) * 2))
          sparkle(g, r.x + r.w - p * 3, r.y - p * 3, p, pal.accent, 2)
          word(c, s, r.x + r.w / 2, r.y + r.h / 2, fs, pal.ink)
        } else if (look === 'w13') {
          word(c, s, r.x + r.w / 2, r.y + r.h * 0.42, fs, pal.ink)
          const lw = snap(r.w * stepped(clamp01(T / 0.8), 10), p)
          g.fillStyle = pal.accent
          g.fillRect(snap(r.x, p), snap(r.y + r.h * 0.8, p), lw, p * 3)
          g.fillStyle = pal.accent2
          const dot = ((T * 0.8) % 1) * r.w
          g.fillRect(snap(r.x + dot, p), snap(r.y + r.h * 0.8, p), p * 3, p * 3)
        } else if (look === 'w14') {
          const inner = pxPanel(g, r, p, { fill: shade(pal.accent2, 0.35), line, shadow: pal.shadow, notch: 0 })
          for (const side of [-1, 1]) {
            const ex = side < 0 ? r.x - fs * 0.5 : r.x + r.w
            pxPanel(g, { x: ex, y: r.y + r.h * 0.2, w: fs * 0.5, h: r.h * 0.95 }, p, { fill: pal.accent2Dark, line, notch: 0 })
          }
          word(c, s, inner.x + inner.w / 2, inner.y + inner.h / 2, fs, pal.ink)
        } else {
          // 印章：双线框，强调色
          pxPanel(g, r, p, { line: pal.accentDark, lw: 1, notch: 0, fill: pal.panel })
          pxPanel(g, inset2(r, p * 2), p, { line: pal.accentDark, lw: 1, notch: 0 })
          word(c, s, r.x + r.w / 2, r.y + r.h / 2, fs, pal.accentDark)
        }
        g.restore()
      }
      if (words.length > 1) drawPxWords({ ...c, t: T - 0.3 }, 'w01', words.slice(1), { x: b.x, y: b.y + b.h * 0.7, w: b.w, h: b.h * 0.3 })
      return
    }
    case 'w15': {
      // 计分板：每个字一个深色方块，翻牌出来
      const s = words.join(' ')
      const chars = [...s.replace(/\s+/g, ' ')]
      const n = chars.length
      const gap = p * 2
      const cell = Math.min((b.w - gap * (n - 1)) / n, b.h * 0.8)
      const x0 = b.x + (b.w - (n * cell + (n - 1) * gap)) / 2,
        y0 = b.y + (b.h - cell) / 2
      chars.forEach((ch, i) => {
        if (ch === ' ') return
        const k = stepped(prog(T, 0.06 + i * 0.07, 0.22), 4)
        if (k <= 0) return
        const r = { x: x0 + i * (cell + gap), y: y0 + (cell * (1 - k)) / 2, w: cell, h: Math.max(p, cell * k) }
        const inner = pxPanel(g, r, p, { fill: pal.capBg, line, shadow: pal.shadow, notch: 1 })
        g.fillStyle = shade(pal.capBg, 0.15)
        g.fillRect(inner.x, inner.y + inner.h / 2, inner.w, p)
        if (k >= 1) word(c, ch, r.x + r.w / 2, r.y + r.h / 2, cell * 0.62, i % 3 === 0 ? pal.accent2 : '#FFFFFF')
      })
      return
    }
    case 'w16': {
      // 滚动字带：一条深色长带，词往左走循环
      const bh = Math.min(b.h * 0.6, b.w * 0.2)
      const r = { x: b.x, y: b.y + (b.h - bh) / 2, w: b.w, h: bh }
      const inner = pxPanel(g, r, p, { fill: pal.capBg, line, shadow: pal.shadow, notch: 1 })
      const fs = inner.h * 0.5
      const sep = '  ★  '
      const text = words.join(sep) + sep
      const tw = measure(g, text, fs, 900, c.font)
      g.save()
      g.beginPath()
      g.rect(inner.x, inner.y, inner.w, inner.h)
      g.clip()
      const off = snap((T * fs * 2.2) % tw, p)
      for (let x = inner.x - off; x < inner.x + inner.w; x += tw) pxText(g, text, x, inner.y + inner.h / 2, fs, { family: c.font, weight: 900, color: '#FFFFFF' })
      g.restore()
      return
    }
    case 'w17': {
      // 竖排堆叠：一列方块
      const n = words.length
      const gap = p * 2
      const rh = (b.h - gap * (n - 1)) / n
      const fs = Math.min(rh * 0.55, b.w / (Math.max(...words.map((w) => measure(g, w, 100, 900, c.font) / 100)) + 1))
      const w = Math.min(b.w, Math.max(...words.map((x) => measure(g, x, fs, 900, c.font))) + fs * 1.2)
      words.forEach((s, i) => {
        const r = { x: b.x + (b.w - w) / 2, y: b.y + i * (rh + gap), w, h: rh }
        pop(c, { word: s, ...r, i }, () => {
          const inner = pxPanel(g, r, p, { fill: i % 2 ? pal.accentSoft : pal.panel, line, shadow: pal.shadow, notch: 1 })
          word(c, s, inner.x + inner.w / 2, inner.y + inner.h / 2, fs, pal.ink)
        })
      })
      return
    }
    case 'w18': {
      // 打勾清单：一行一个词，勾选框依次打上
      const n = words.length
      const rh = b.h / n
      const fs = Math.min(rh * 0.5, b.w / (Math.max(...words.map((w) => measure(g, w, 100, 900, c.font) / 100)) + 2.2))
      const tw = Math.max(...words.map((x) => measure(g, x, fs, 900, c.font))) + fs * 1.8
      const x0 = b.x + Math.max(0, (b.w - tw) / 2)
      words.forEach((s, i) => {
        const y = b.y + i * rh + rh / 2
        const k = prog(T, 0.1 + i * 0.25, 0.25)
        const box = { x: x0, y: y - fs * 0.6, w: fs * 1.2, h: fs * 1.2 }
        pxPanel(g, box, p, { fill: pal.panel, line, notch: 1 })
        if (k >= 1) drawPxIconC(g, 'check', box.x + box.w / 2, box.y + box.h / 2, box.w * 0.9, c.ip)
        word(c, s, x0 + fs * 1.7, y, fs, k >= 1 ? pal.ink : pal.mute, 'left')
      })
      return
    }
    case 'w19': {
      // 圆点连线：词排一行，中间点线相连，亮点沿线走
      const { laid, fs } = flow(c, words, b, { padX: 0.45, hk: 1.8, gapK: 1.6, maxFs: b.h * 0.4, rows: words.length > 4 ? 2 : 1 })
      laid.forEach((l, i) => {
        const nx = laid[i + 1]
        if (nx && Math.abs(nx.y - l.y) < 1) {
          const y = l.y + l.h / 2
          for (let x = l.x + l.w + p * 2; x < nx.x - p * 2; x += p * 3) {
            g.fillStyle = pal.mute
            g.fillRect(snap(x, p), snap(y, p), p, p)
          }
          const run = ((T * 0.8 + i * 0.3) % 1) * (nx.x - l.x - l.w)
          g.fillStyle = pal.accent2
          g.fillRect(snap(l.x + l.w + run, p), snap(y - p, p), p * 2, p * 2)
        }
        pop(c, l, () => {
          const inner = pxPanel(g, l, p, { fill: i % 2 ? pal.accentSoft : pal.panel, line, shadow: pal.shadow, notch: 2 })
          word(c, l.word, inner.x + inner.w / 2, inner.y + inner.h / 2, fs, pal.ink)
        })
      })
      return
    }
    case 'w20': {
      // 括号归纳：左边一条大括号，右边逐行；块很扁时右边排成一行一行的词
      if (b.w > b.h * 2.4) {
        const bx = b.x + b.w * 0.05
        g.save()
        g.fillStyle = pal.accent
        g.fillRect(snap(bx, p), snap(b.y + p * 2, p), p * 2, snap((b.h - p * 4) * stepped(clamp01(T / 0.5), 8), p))
        g.fillRect(snap(bx, p), snap(b.y + p * 2, p), p * 4, p * 2)
        g.fillRect(snap(bx, p), snap(b.y + b.h - p * 4, p), p * 4, p * 2)
        g.fillRect(snap(bx - p * 2, p), snap(b.y + b.h / 2 - p, p), p * 2, p * 2)
        g.restore()
        const { laid, fs } = flow(c, words, { x: bx + p * 8, y: b.y, w: b.w - (bx - b.x) - p * 10, h: b.h }, { padX: 0.3, hk: 1.5, gapK: 0.9, maxFs: b.h * 0.42 })
        laid.forEach((l) => pop(c, l, () => word(c, l.word, l.x + l.w / 2, l.y + l.h / 2, fs, l.i === 0 ? pal.accentDark : pal.ink)))
        return
      }
      const n = words.length
      const rh = b.h / n
      const fs = Math.min(rh * 0.55, (b.w * 0.8) / Math.max(1, Math.max(...words.map((w) => measure(g, w, 100, 900, c.font) / 100))))
      const bx = b.x + b.w * 0.08
      g.save()
      g.fillStyle = pal.accent
      const k = stepped(clamp01(T / 0.5), 8)
      g.fillRect(snap(bx, p), snap(b.y + p * 2, p), p * 2, snap((b.h - p * 4) * k, p))
      g.fillRect(snap(bx, p), snap(b.y + p * 2, p), p * 4, p * 2)
      g.fillRect(snap(bx, p), snap(b.y + b.h - p * 4, p), p * 4, p * 2)
      g.fillRect(snap(bx - p * 2, p), snap(b.y + b.h / 2 - p, p), p * 2, p * 2)
      g.restore()
      words.forEach((s, i) => {
        const l = { word: s, x: bx + p * 8, y: b.y + i * rh, w: b.w * 0.8, h: rh, i }
        pop(c, l, () => word(c, s, l.x, l.y + rh / 2, fs, i === 0 ? pal.accentDark : pal.ink, 'left', b.w - (l.x - b.x)))
      })
      return
    }
  }
  // w01（默认）：参考图关键词——浅强调底 + 深强调描边的圆角胶囊
  const { laid, fs } = flow(c, words, b, { padX: 0.6, hk: 1.9, maxFs: b.h * 0.42 })
  laid.forEach((l) =>
    pop(c, l, () => {
      const inner = pxPanel(g, l, p, { fill: pal.accentSoft, line: pal.accentDark, shadow: pal.shadow, notch: 2, hi: shade(pal.accentSoft, 0.5) })
      word(c, l.word, inner.x + inner.w / 2, inner.y + inner.h / 2, fs, pal.accentDark)
    })
  )
}
const inset2 = (b: Box, d: number): Box => ({ x: b.x + d, y: b.y + d, w: b.w - d * 2, h: b.h - d * 2 })
export { setFont }
