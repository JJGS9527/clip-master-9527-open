/** 风格14「像素资料夹」的关键词 / 重点词 / 并列词排法（w01–w07 / w08–w14 / w15–w21） */
import { drawPxIconC } from './pixelIcons'
import { alpha, dither, easeOut, fitBlock, fitSize as fitK, inset, measure, prog, pxPanel, pxText, shade, snap, stepped, type Box } from './pixelKit'
/** 字放不下时可以缩到很小（不保底），不会冲出块 */
const fitSize = (g: CanvasRenderingContext2D, s: string, w: number, h: number, wt: number | string, fam: string): number => fitK(g, s, w, h, wt, fam, 0.05)
import { typed } from './pxStyleKit'
import { BBODY, BTITLE, NOTES, RED, TAPES, arrowBlock, bpal, clip, stampInk, tick, type BCtx } from './pxBinderChrome'

export const BINDER_WORDS: Array<[string, string]> = [
  ['w01', '关键词 · 索引卡（顶上色条 + 打孔）'],
  ['w02', '关键词 · 圆形印章'],
  ['w03', '关键词 · 美纹胶带标签'],
  ['w04', '关键词 · 回形针夹着的小标签'],
  ['w05', '关键词 · 标签机打的凸字条'],
  ['w06', '关键词 · 从页顶伸出的书签条'],
  ['w07', '关键词 · 一排文件夹页签'],
  ['w08', '重点词 · 红色方章'],
  ['w09', '重点词 · 荧光笔划过'],
  ['w10', '重点词 · 便利贴 + 图钉'],
  ['w11', '重点词 · 红笔圈出 + 批注'],
  ['w12', '重点词 · 档案封条'],
  ['w13', '重点词 · 打字机一个个打出来'],
  ['w14', '重点词 · 回形针夹住的便签'],
  ['w15', '并列词 · 编号箭头条目 + 引导点线'],
  ['w16', '并列词 · 勾选表格'],
  ['w17', '并列词 · 卡片抽屉（错开的页签）'],
  ['w18', '并列词 · 竖排索引页签'],
  ['w19', '并列词 · 目录点线 + 页码'],
  ['w20', '并列词 · 一排便利贴'],
  ['w21', '并列词 · 一排牛皮纸文件袋']
]

export function binderKeywords(c: BCtx, b: Box, words: string[], ts: number, look: string): void {
  const { g, p, f } = c
  const P = bpal(f)
  const n = Math.max(1, words.length)
  const cw = b.w / n
  const T = (s: string, x: number, y: number, fs: number, color: string, font = BBODY(f)): number => pxText(g, s, x, y, fs, { family: font, weight: 900, color, align: 'center' })
  words.forEach((w, i) => {
    const k = stepped(prog(ts, 0.1 + i * 0.2, 0.3), 4)
    if (k <= 0) return
    const cx = b.x + cw * (i + 0.5)
    switch (look) {
      case 'w02': {
        const d = Math.min(cw * 0.86, b.h * 0.92)
        const ring = { x: cx - d / 2, y: b.y + b.h / 2 - d / 2, w: d, h: d }
        stampInk(g, ring, prog(ts, 0.1 + i * 0.2, 0.35), p, P.card, () => {
          pxPanel(g, ring, p, { line: RED, lw: 2, notch: Math.max(2, Math.round(d / p / 5)) })
          pxPanel(g, inset(ring, p * 3), p, { line: RED, lw: 1, notch: Math.max(2, Math.round(d / p / 6)) })
          T(w, cx, ring.y + d / 2, fitSize(g, w, d * 0.66, d * 0.34, 900, BTITLE(f)), RED, BTITLE(f))
        })
        dither(g, ring, p, P.card, 0.1, i * 7 + 3)
        return
      }
      case 'w03':
      case 'w05': {
        const label = look === 'w05'
        const fs = fitSize(g, w, cw * 0.78, b.h * 0.36, 900, BBODY(f))
        const tw = Math.min(cw * 0.95, measure(g, w, fs, 900, BBODY(f)) + fs * 1.4)
        const tb = { x: cx - tw / 2, y: b.y + b.h / 2 - fs * 0.95 + (i % 2 ? p * 2 : -p * 2), w: tw, h: fs * 1.9 }
        g.fillStyle = label ? shade(P.line, -0.1) : alpha(TAPES[i % TAPES.length]!, 0.92)
        g.fillRect(snap(tb.x, p), snap(tb.y, p), snap(tb.w * k, p), snap(tb.h, p))
        g.fillStyle = P.card
        for (let y = tb.y; y < tb.y + tb.h; y += p * 2) {
          g.fillRect(snap(tb.x, p), snap(y, p), p, p)
          g.fillRect(snap(tb.x + tb.w - p, p), snap(y + p, p), p, p)
        }
        if (k >= 1) {
          if (label) T(w, cx, tb.y + tb.h / 2 + p, fs, 'rgba(0,0,0,0.35)')
          T(w, cx, tb.y + tb.h / 2, fs, label ? '#FFFFFF' : P.ink)
        }
        return
      }
      case 'w04': {
        const fs = fitSize(g, w, cw * 0.7, b.h * 0.3, 900, BBODY(f))
        const cb = { x: cx - cw * 0.42, y: b.y + b.h * 0.22, w: cw * 0.84, h: b.h * 0.66 }
        const ci = pxPanel(g, cb, p, { fill: '#FFFFFF', line: shade(P.line, 0.3), notch: 0, shadow: P.shadow })
        T(w, ci.x + ci.w / 2, ci.y + ci.h * 0.58, fs, P.ink)
        clip(g, cb.x + cb.w * 0.2, cb.y - p * 4 - (Math.floor(ts * 2 + i) % 2 ? p : 0), snap(Math.min(cb.h * 0.5, c.S * 0.07), p), p)
        return
      }
      case 'w06': {
        const bw = Math.min(cw * 0.6, b.h * 0.4)
        const bh = b.h * (0.7 + (i % 2) * 0.15) * k
        const bb = { x: cx - bw / 2, y: b.y, w: bw, h: bh }
        g.fillStyle = [P.accent, P.accent2, '#4FA3E0', '#E98AA0'][i % 4]!
        g.fillRect(snap(bb.x, p), snap(bb.y, p), snap(bb.w, p), snap(bb.h, p))
        g.fillStyle = P.card
        for (let q = 0; q < bw / 2; q += p) g.fillRect(snap(bb.x + q, p), snap(bb.y + bb.h - bw / 2 + q, p), snap(bw - q * 2, p), p)
        const ch = [...w].slice(0, 5)
        const fs = Math.min(bw * 0.6, (bh - bw * 0.6) / Math.max(1, ch.length))
        ch.forEach((t, j) => T(t, cx, bb.y + fs * (j + 0.7), fs, '#FFFFFF'))
        return
      }
      case 'w07': {
        const th = Math.min(b.h * 0.42, c.S * 0.08)
        const tb = { x: b.x + i * cw + p, y: b.y + b.h - th * 1.6 - (i === n - 1 ? p * 3 : 0), w: cw - p * 2, h: th }
        pxPanel(g, tb, p, { fill: [P.accent2, '#8EC6EA', '#E98AA0', P.accentSoft][i % 4]!, line: P.line, notch: 1 })
        pxPanel(g, { x: b.x, y: b.y + b.h - th * 0.7, w: b.w, h: th * 0.7 }, p, { fill: shade(P.card, -0.12), line: P.line, notch: 0 })
        T(w, tb.x + tb.w / 2, tb.y + tb.h / 2, fitSize(g, w, tb.w * 0.85, tb.h * 0.6, 900, BBODY(f)), P.ink)
        return
      }
    }
    // w01 索引卡
    const cb = { x: cx - cw * 0.45, y: b.y + (1 - k) * p * 6, w: cw * 0.9, h: b.h - p * 2 }
    const ci = pxPanel(g, cb, p, { fill: '#FFFFFF', line: P.line, notch: 0, shadow: P.shadow })
    g.fillStyle = [P.accent, P.accent2, '#4FA3E0'][i % 3]!
    g.fillRect(ci.x, ci.y, ci.w, snap(Math.max(p * 2, ci.h * 0.14), p))
    g.fillStyle = shade(P.card, -0.2)
    g.fillRect(snap(ci.x + ci.w / 2 - p, p), snap(ci.y + ci.h * 0.24, p), p * 2, p * 2)
    T(w, ci.x + ci.w / 2, ci.y + ci.h * 0.62, fitSize(g, w, ci.w * 0.85, ci.h * 0.4, 900, BBODY(f)), P.ink)
  })
}

export function binderEmphasis(c: BCtx, b: Box, text: string, ts: number, look: string): void {
  const { g, p, f } = c
  const P = bpal(f)
  if (!text) return
  const cx = b.x + b.w / 2,
    cy = b.y + b.h / 2
  const T = (s: string, x: number, y: number, fs: number, color: string, align: CanvasTextAlign = 'center', font = BBODY(f)): number => pxText(g, s, x, y, fs, { family: font, weight: 900, color, align })
  switch (look) {
    case 'w09': {
      const fs = fitSize(g, text, b.w * 0.92, b.h * 0.55, 900, BBODY(f))
      const tw = measure(g, text, fs, 900, BBODY(f))
      const x0 = b.x + (b.w - tw) / 2
      g.fillStyle = alpha(P.accent2, 0.6)
      g.fillRect(snap(x0 - p * 2, p), snap(cy - fs * 0.2, p), snap((tw + p * 4) * stepped(easeOut(prog(ts, 0.3, 0.6)), 10), p), snap(fs * 0.7, p))
      T(typed(text, prog(ts, 0, 0.3)), x0, cy, fs, P.ink, 'left')
      return
    }
    case 'w10':
    case 'w14': {
      const clipped = look === 'w14'
      const s = Math.min(b.w * 0.95, b.h * 1.25)
      const nb = { x: b.x + (b.w - s) / 2, y: b.y + b.h * 0.04, w: s, h: b.h * 0.92 }
      const col = clipped ? '#FFFFFF' : '#FFE97A'
      const ni = pxPanel(g, nb, p, { fill: col, line: shade(col, -0.4), notch: 0, shadow: P.shadow, shadowK: 2 })
      if (clipped) {
        g.fillStyle = alpha(RED, 0.25)
        for (let y = ni.y + p * 6; y < ni.y + ni.h; y += p * 6) g.fillRect(ni.x, snap(y, p), ni.w, Math.max(1, p * 0.5))
        clip(g, nb.x + nb.w * 0.15, nb.y - p * 5, snap(Math.min(nb.h * 0.4, c.S * 0.08), p), p)
      } else {
        const fold = snap(Math.min(ni.w, ni.h) * 0.16, p)
        g.fillStyle = P.card
        for (let k = 0; k < fold; k += p) g.fillRect(snap(ni.x + ni.w - fold + k, p), snap(ni.y + ni.h - k - p, p), fold - k, p)
        g.fillStyle = RED
        g.fillRect(snap(ni.x + ni.w / 2 - p * 2, p), snap(nb.y - p * 2, p), p * 4, p * 4)
      }
      const fit = fitBlock(g, text, inset(ni, p * 4), ni.h * 0.38, 900, BBODY(f), 2)
      fit.lines.forEach((ln, i) => T(ln, ni.x + ni.w / 2, ni.y + ni.h / 2 + (i - (fit.lines.length - 1) / 2) * fit.size * 1.2, fit.size, P.ink))
      return
    }
    case 'w11': {
      const fs = fitSize(g, text, b.w * 0.7, b.h * 0.45, 900, BBODY(f))
      const tw = T(text, cx, cy, fs, P.ink)
      const k = prog(ts, 0.3, 0.6)
      const rx = tw * 0.6 + p * 4,
        ry = fs * 0.95
      const nseg = Math.max(16, Math.round((Math.PI * (rx + ry)) / p))
      g.fillStyle = RED
      for (let i = 0; i < nseg * k; i += 1) {
        const a = (i / nseg) * Math.PI * 2.1 - Math.PI / 2
        g.fillRect(snap(cx + Math.cos(a) * rx, p), snap(cy + Math.sin(a) * ry, p), p * 1.5, p * 1.5)
      }
      if (ts > 0.9) T('注意！', cx + rx + p * 2, cy - ry, fs * 0.42, RED, 'left', BTITLE(f))
      return
    }
    case 'w12': {
      const sb = { x: b.x, y: cy - b.h * 0.25, w: b.w, h: b.h * 0.5 }
      const k = stepped(easeOut(prog(ts, 0.1, 0.4)), 8)
      g.fillStyle = '#F2E6C9'
      g.fillRect(snap(sb.x, p), snap(sb.y, p), snap(sb.w * k, p), snap(sb.h, p))
      g.fillStyle = RED
      g.fillRect(snap(sb.x, p), snap(sb.y, p), snap(sb.w * k, p), p * 2)
      g.fillRect(snap(sb.x, p), snap(sb.y + sb.h - p * 2, p), snap(sb.w * k, p), p * 2)
      if (k < 1) return
      T(text, cx, cy, fitSize(g, text, sb.w * 0.7, sb.h * 0.6, 900, BTITLE(f)), RED, 'center', BTITLE(f))
      const seal = Math.min(sb.h * 0.9, b.w * 0.18)
      pxPanel(g, { x: sb.x + sb.w - seal * 1.1, y: cy - seal / 2, w: seal, h: seal }, p, { fill: RED, line: shade(RED, -0.4), notch: 3 })
      T('重点', sb.x + sb.w - seal * 0.6, cy, seal * 0.32, '#FFFFFF', 'center', BTITLE(f))
      return
    }
    case 'w13': {
      const pb = { x: b.x, y: cy - b.h * 0.32, w: b.w, h: b.h * 0.64 }
      const pi = pxPanel(g, pb, p, { fill: '#FFFFFF', line: shade(P.line, 0.3), notch: 0, shadow: P.shadow })
      const fs = fitSize(g, text, pi.w * 0.85, pi.h * 0.55, 900, BBODY(f))
      const k = prog(ts, 0.1, [...text].length * 0.12)
      const w = T(typed(text, k), pi.x + p * 4, pi.y + pi.h / 2, fs, P.ink, 'left')
      if (k < 1 || Math.floor(ts * 2.5) % 2 === 0) {
        g.fillStyle = P.ink
        g.fillRect(snap(pi.x + p * 5 + w, p), snap(pi.y + pi.h / 2 + fs * 0.5, p), snap(fs * 0.6, p), p)
      }
      return
    }
  }
  // w08 红色方章：带「重点」小字，墨从淡到浓渗出来
  const fs = fitSize(g, text, b.w * 0.8, b.h * 0.5, 900, BTITLE(f))
  const tw = measure(g, text, fs, 900, BTITLE(f))
  const sb = { x: b.x + (b.w - tw) / 2 - fs * 0.5, y: cy - fs * 0.85, w: tw + fs, h: fs * 1.7 }
  stampInk(g, inset(sb, -p * 2), prog(ts, 0.1, 0.4), p, P.card, () => {
    pxPanel(g, sb, p, { line: RED, lw: 2, notch: 0 })
    T(text, sb.x + sb.w / 2, sb.y + sb.h / 2, fs, RED, 'center', BTITLE(f))
    const tag = { x: sb.x + sb.w - fs * 1.4, y: sb.y - fs * 0.35, w: fs * 1.6, h: fs * 0.6 }
    g.fillStyle = RED
    g.fillRect(snap(tag.x, p), snap(tag.y, p), snap(tag.w, p), snap(tag.h, p))
    T('重点', tag.x + tag.w / 2, tag.y + tag.h / 2, tag.h * 0.7, '#FFFFFF', 'center', BTITLE(f))
  })
  dither(g, inset(sb, -p * 2), p, P.card, 0.08, 11)
}

export function binderList(c: BCtx, b: Box, items: string[], ts: number, look: string): void {
  const { g, p, f } = c
  const P = bpal(f)
  const n = Math.max(1, items.length)
  const cols = [P.accent, P.accent2, '#4FA3E0', '#E98AA0', shade(P.accent, 0.3)]
  const T = (s: string, x: number, y: number, fs: number, color: string, align: CanvasTextAlign = 'left', maxW?: number, font = BBODY(f)): number => pxText(g, s, x, y, fs, { family: font, weight: 800, color, align, maxW })
  const cur = Math.floor(Math.max(0, ts - 0.3) / 1.1) % n
  if (look === 'w17') {
    const tabW = b.w / n
    const tabH = snap(Math.min(b.h * 0.22, p * 12), p)
    items.forEach((s, i) => {
      const off = (i - cur + n) % n
      const depth = n - 1 - off
      const cb = { x: b.x + depth * p, y: b.y + tabH + depth * p * 2, w: b.w - (n - 1) * p, h: b.h - tabH - (n - 1) * p * 2 }
      const tb = { x: b.x + i * tabW + depth * p, y: cb.y - tabH + p, w: tabW - p * 2, h: tabH }
      pxPanel(g, tb, p, { fill: off === 0 ? '#FFFFFF' : shade(P.card, -0.06), line: P.line, notch: 1 })
      T(s, tb.x + tb.w / 2, tb.y + tb.h / 2, tb.h * 0.55, P.ink, 'center', tb.w - p * 2)
      if (off === 0) {
        const ci = pxPanel(g, cb, p, { fill: '#FFFFFF', line: P.line, notch: 0, shadow: P.shadow })
        T(String(i + 1).padStart(2, '0'), ci.x + p * 3, ci.y + ci.h * 0.25, ci.h * 0.2, P.accent, 'left', undefined, BTITLE(f))
        T(s, ci.x + ci.w / 2, ci.y + ci.h * 0.6, fitSize(g, s, ci.w * 0.85, ci.h * 0.4, 900, BBODY(f)), P.ink, 'center')
      }
    })
    return
  }
  if (look === 'w20' || look === 'w21') {
    const cw = b.w / n
    items.forEach((s, i) => {
      if (stepped(prog(ts, 0.1 + i * 0.15, 0.25), 3) <= 0) return
      const env = look === 'w21'
      const cb = { x: b.x + i * cw + p * 2, y: b.y + p * 3 + (env ? 0 : (i % 2) * p * 3), w: cw - p * 4, h: b.h - p * 6 }
      const col = env ? '#D9B47A' : NOTES[i % NOTES.length]!
      const ci = pxPanel(g, cb, p, { fill: col, line: shade(col, -0.45), notch: 0, shadow: P.shadow })
      if (env) {
        g.fillStyle = shade(col, -0.15)
        for (let q = 0; q < ci.w / 2; q += p) g.fillRect(snap(ci.x + q, p), snap(ci.y + q * 0.5, p), snap(ci.w - q * 2, p), p)
        const sd = snap(Math.min(ci.w, ci.h) * 0.14, p)
        g.fillStyle = RED
        g.fillRect(snap(ci.x + ci.w / 2 - sd / 2, p), snap(ci.y + ci.w * 0.25 - sd / 2, p), sd, sd)
      }
      T(s, ci.x + ci.w / 2, ci.y + ci.h * (env ? 0.7 : 0.55), fitSize(g, s, ci.w * 0.85, ci.h * 0.3, 900, BBODY(f)), P.ink, 'center')
      if (i === cur && Math.floor(ts * 2) % 2) T('★', ci.x + ci.w - p * 3, ci.y + p * 4, p * 5, RED, 'right')
    })
    return
  }
  if (look === 'w18') {
    const th = Math.min(b.h / n, c.S * 0.1)
    items.forEach((s, i) => {
      if (ts < 0.1 + i * 0.12) return
      const out = i === cur ? p * 4 : 0
      const tb = { x: b.x + b.w * 0.5 - out, y: b.y + i * th + p, w: b.w * 0.5 + out, h: th - p * 2 }
      pxPanel(g, tb, p, { fill: cols[i % cols.length]!, line: P.line, notch: 1 })
      T(s, tb.x + p * 8, tb.y + tb.h / 2, Math.min(tb.h * 0.55, b.w * 0.08), P.line, 'left', tb.w - p * 10)
    })
    // 左边是当前这一项的整页（页签插在它右边）
    pxPanel(g, { x: b.x, y: b.y, w: b.w * 0.5 - p * 4, h: b.h }, p, { fill: '#FFFFFF', line: P.line, notch: 0, shadow: P.shadow })
    const s0 = items[cur] ?? ''
    T(String(cur + 1).padStart(2, '0'), b.x + p * 3, b.y + p * 6, Math.min(b.h * 0.14, p * 7), cols[cur % cols.length]!, 'left', undefined, BTITLE(f))
    T(s0, b.x + b.w * 0.25 - p * 2, b.y + b.h / 2, fitSize(g, s0, b.w * 0.4, b.h * 0.3, 900, BBODY(f)), P.ink, 'center')
    return
  }
  const rh = Math.min(b.h / n, c.S * 0.12)
  const y0 = b.y + (b.h - rh * n) / 2
  items.forEach((s, i) => {
    if (prog(ts, 0.1 + i * 0.15, 0.2) <= 0) return
    const y = y0 + rh * (i + 0.5)
    const fs = Math.min(rh * 0.5, b.w * 0.09)
    if (look === 'w16') {
      const dd = snap(Math.min(rh * 0.6, p * 9), p)
      pxPanel(g, { x: b.x, y: y - dd / 2, w: dd, h: dd }, p, { fill: '#FFFFFF', line: P.line, notch: 0 })
      if (ts > 0.5 + i * 0.4) tick(g, b.x + p, y - dd * 0.25, dd * 0.9, p)
      T(s, b.x + dd + p * 3, y, fs, P.ink, 'left', b.w - dd - p * 4)
      g.fillStyle = shade(P.card, -0.25)
      g.fillRect(b.x + dd + p * 3, snap(y + rh * 0.4, p), b.w - dd - p * 3, Math.max(1, p * 0.5))
      return
    }
    if (look === 'w19') {
      const tw = T(`${i + 1}. ${s}`, b.x + p * 2, y, fs, i === cur ? P.ink : shade(P.ink, 0.25), 'left', b.w * 0.62)
      g.fillStyle = P.mute
      for (let x = b.x + p * 4 + tw; x < b.x + b.w - fs * 1.6; x += p * 3) g.fillRect(snap(x, p), snap(y + fs * 0.3, p), p, p)
      T(String((i + 1) * 4 - 1), b.x + b.w - p, y, fs * 0.9, P.mute, 'right')
      if (i === cur) {
        g.strokeStyle = RED
        g.lineWidth = p
        g.strokeRect(snap(b.x, p), snap(y - rh * 0.42, p), snap(tw + p * 4, p), snap(rh * 0.84, p))
      }
      return
    }
    // w15 编号箭头 + 点线
    const tw = snap(Math.min(b.w * 0.18, fs * 2.6), p)
    const th = snap(rh * 0.7, p)
    arrowBlock(g, b.x + (i === cur ? p * 2 : 0), y - th / 2, tw, th, p, cols[i % cols.length]!, P.line)
    T(String(i + 1).padStart(2, '0'), b.x + tw / 2 + (i === cur ? p * 2 : 0), y, th * 0.55, P.line, 'center', undefined, BTITLE(f))
    const w = T(s, b.x + tw + th * 0.5 + p * 4, y, fs, P.ink, 'left', b.w * 0.6)
    g.fillStyle = P.mute
    for (let x = b.x + tw + th * 0.5 + p * 7 + w; x < b.x + b.w - p; x += p * 3) g.fillRect(snap(x, p), snap(y + fs * 0.3, p), p, p)
  })
  void drawPxIconC
}
