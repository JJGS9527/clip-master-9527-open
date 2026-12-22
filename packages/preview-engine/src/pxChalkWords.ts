/** 风格15「像素黑板课」的关键词 / 重点词 / 并列词排法（w01–w07 / w08–w14 / w15–w21），都是粉笔写在黑板上 */
import { fitSize as fitK, measure, prog, pxText, snap, type Box } from './pixelKit'
/** 字放不下时可以缩到很小（不保底），不会冲出块 */
const fitSize = (g: CanvasRenderingContext2D, s: string, w: number, h: number, wt: number | string, fam: string): number => fitK(g, s, w, h, wt, fam, 0.05)
import { typed } from './pxStyleKit'
import { BLUE, CHALKS, HBODY, HTITLE, PINK, WHITE, YELLOW, chalkArrow, chalkBox, chalkLine, chalkRing, chalkStar, chalkText, paperCard, type HCtx } from './pxChalkChrome'

export const CHALK_WORDS: Array<[string, string]> = [
  ['w01', '关键词 · 粉笔圈住'],
  ['w02', '关键词 · 粉笔波浪线'],
  ['w03', '关键词 · 磁贴纸卡'],
  ['w04', '关键词 · 粉笔方框框住'],
  ['w05', '关键词 · 双下划线'],
  ['w06', '关键词 · 星号标记'],
  ['w07', '关键词 · 箭头一个个指过去'],
  ['w08', '重点词 · 黄粉笔大字 + 双圈 + 感叹号'],
  ['w09', '重点词 · 方框 + 「考点」角标'],
  ['w10', '重点词 · 两边粉笔箭头指着'],
  ['w11', '重点词 · 云朵框'],
  ['w12', '重点词 · 粉色粉笔 + 三道下划线'],
  ['w13', '重点词 · 大字 + 两边闪星'],
  ['w14', '重点词 · 板擦擦开露出来'],
  ['w15', '并列词 · 1. 2. 3. 一行行写'],
  ['w16', '并列词 · 逐条打勾'],
  ['w17', '并列词 · 一排磁贴卡'],
  ['w18', '并列词 · 圆点项目'],
  ['w19', '并列词 · 大括号归成一类'],
  ['w20', '并列词 · 罗马数字 Ⅰ Ⅱ Ⅲ'],
  ['w21', '并列词 · 粉笔两列表格']
]

export function chalkKeywords(c: HCtx, b: Box, words: string[], ts: number, look: string): void {
  const { g, p } = c
  const n = Math.max(1, words.length)
  const cw = b.w / n
  words.forEach((w, i) => {
    const t0 = 0.1 + i * 0.35
    if (ts < t0) return
    const cx = b.x + cw * (i + 0.5),
      cy = b.y + b.h / 2
    const fs = fitSize(g, w, cw * 0.7, b.h * 0.42, 900, HBODY(c.f))
    if (look === 'w03') {
      const tw = Math.min(cw * 0.92, measure(g, w, fs, 900, HBODY(c.f)) + fs * 1.2)
      const ci = paperCard(c, { x: cx - tw / 2, y: cy - fs * 0.95, w: tw, h: fs * 1.9 }, i)
      pxText(g, w, ci.x + ci.w / 2, ci.y + ci.h / 2, fs, { family: HBODY(c.f), weight: 900, color: '#2A2A2A', align: 'center' })
      return
    }
    const col = CHALKS[i % CHALKS.length]!
    const full = measure(g, w, fs, 900, HBODY(c.f))
    const tx = look === 'w06' || look === 'w07' ? cx + fs * 0.4 : cx
    chalkText(c, typed(w, prog(ts, t0, 0.3)), tx, cy, fs, col, 'center')
    const k = prog(ts, t0 + 0.3, 0.4)
    switch (look) {
      case 'w02': {
        g.fillStyle = PINK
        for (let x = 0; x < full * k; x += p) g.fillRect(snap(cx - full / 2 + x, p), snap(cy + fs * 0.75 + Math.sin(x / (p * 2.5) + ts * 2) * p * 1.5, p), p, p)
        return
      }
      case 'w04':
        return chalkBox(c, { x: cx - full / 2 - p * 3, y: cy - fs * 0.75, w: full + p * 6, h: fs * 1.5 }, YELLOW, k)
      case 'w05':
        chalkLine(c, cx - full / 2, cy + fs * 0.7, cx + full / 2, cy + fs * 0.7, YELLOW, k)
        chalkLine(c, cx - full / 2, cy + fs * 0.7 + p * 3, cx + full / 2, cy + fs * 0.7 + p * 3, YELLOW, prog(ts, t0 + 0.5, 0.3))
        return
      case 'w06':
        if (k > 0) chalkStar(c, cx - full / 2 - fs * 0.2, cy, fs * 0.4, YELLOW, Math.min(1, k + (Math.floor(ts * 2 + i) % 2) * 0))
        return
      case 'w07':
        chalkArrow(c, cx - full / 2 - fs * 1.4, cy + fs * 0.4, cx - full / 2 - p * 2, cy, PINK, k)
        return
    }
    chalkRing(c, cx, cy, full * 0.62 + p * 2, fs * 0.85, YELLOW, k, p * 0.6)
  })
}

export function chalkEmphasis(c: HCtx, b: Box, text: string, ts: number, look: string): void {
  const { g, p } = c
  if (!text) return
  const cx = b.x + b.w / 2,
    cy = b.y + b.h / 2
  const fs = fitSize(g, text, b.w * (look === 'w10' || look === 'w13' ? 0.6 : 0.78), b.h * 0.5, 900, HBODY(c.f))
  const full = measure(g, text, fs, 900, HBODY(c.f))
  const k = prog(ts, 0.55, 0.45)
  if (look === 'w14') {
    // 一块板擦从左往右擦过，擦过的地方露出字
    const ex = b.x + (b.w + p * 20) * Math.min(1, prog(ts, 0.1, 0.8)) - p * 10
    g.save()
    g.beginPath()
    g.rect(b.x, b.y, Math.max(0, ex - b.x), b.h)
    g.clip()
    chalkText(c, text, cx, cy, fs, YELLOW, 'center')
    g.restore()
    if (ex < b.x + b.w + p * 8) {
      const ew = snap(Math.min(b.w * 0.2, c.S * 0.08), p),
        eh = snap(ew * 0.4, p)
      g.fillStyle = '#5E3A17'
      g.fillRect(snap(ex - ew / 2, p), snap(cy - eh / 2, p), ew, snap(eh * 0.55, p))
      g.fillStyle = '#C9CED6'
      g.fillRect(snap(ex - ew / 2, p), snap(cy - eh / 2 + eh * 0.55, p), ew, snap(eh * 0.45, p))
    }
    return
  }
  chalkText(c, typed(text, prog(ts, 0.1, 0.45)), cx, cy, fs, look === 'w12' ? PINK : YELLOW, 'center')
  switch (look) {
    case 'w09': {
      const bx = { x: cx - full / 2 - fs * 0.4, y: cy - fs * 0.85, w: full + fs * 0.8, h: fs * 1.7 }
      chalkBox(c, bx, WHITE, k)
      if (k >= 1) {
        const tg = { x: bx.x + bx.w - fs * 1.6, y: bx.y - fs * 0.45, w: fs * 1.9, h: fs * 0.7 }
        g.fillStyle = PINK
        g.fillRect(snap(tg.x, p), snap(tg.y, p), snap(tg.w, p), snap(tg.h, p))
        pxText(g, '★考点', tg.x + tg.w / 2, tg.y + tg.h / 2, tg.h * 0.7, { family: HTITLE(c.f), weight: 900, color: '#3A2A22', align: 'center' })
      }
      return
    }
    case 'w10': {
      const L = Math.min((b.w - full) / 2 - p * 4, fs * 1.6)
      const nudge = Math.floor(ts * 3) % 2 ? p : 0
      chalkArrow(c, b.x + p * 2 - nudge, cy, b.x + p * 2 + L - nudge, cy, PINK, k)
      chalkArrow(c, b.x + b.w - p * 2 + nudge, cy, b.x + b.w - p * 2 - L + nudge, cy, PINK, k)
      return
    }
    case 'w11': {
      const rx = full / 2 + fs * 0.6,
        ry = fs * 0.95
      const n = 8
      for (let i = 0; i < n; i += 1) {
        if (i / n > k) break
        const a = (i / n) * Math.PI * 2
        chalkRing(c, cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, fs * 0.45, fs * 0.35, WHITE, 1)
      }
      return
    }
    case 'w12':
      for (let j = 0; j < 3; j += 1) chalkLine(c, cx - full / 2, cy + fs * 0.7 + j * p * 3, cx + full / 2 - j * fs * 0.3, cy + fs * 0.7 + j * p * 3, WHITE, prog(ts, 0.55 + j * 0.2, 0.25))
      return
    case 'w13': {
      const tw = Math.floor(ts * 3) % 2
      chalkStar(c, cx - full / 2 - fs * 0.8, cy - (tw ? p : 0), fs * 0.45, YELLOW, k)
      chalkStar(c, cx + full / 2 + fs * 0.8, cy - (tw ? 0 : p), fs * 0.45, YELLOW, k)
      return
    }
  }
  chalkRing(c, cx, cy, full * 0.6 + p * 3, fs * 0.9, WHITE, k, p * 0.5)
  chalkRing(c, cx, cy, full * 0.6 + p * 5, fs * 0.9 + p * 2, WHITE, prog(ts, 0.8, 0.4), p * 0.8)
  if (ts > 1.25) chalkText(c, '!!', cx + full * 0.6 + p * 6, cy - fs * 0.6 - (Math.floor(ts * 3) % 2) * p, fs * 0.7, PINK)
}

export function chalkList(c: HCtx, b: Box, items: string[], ts: number, look: string): void {
  const { g, p } = c
  const n = Math.max(1, items.length)
  if (look === 'w17') {
    const cw = b.w / n
    items.forEach((s, i) => {
      if (ts < 0.1 + i * 0.2) return
      const ci = paperCard(c, { x: b.x + i * cw + p * 2, y: b.y + p * 4, w: cw - p * 4, h: b.h - p * 6 }, i)
      pxText(g, String(i + 1), ci.x + p * 2, ci.y + p * 4, Math.min(ci.h * 0.2, p * 6), { family: HTITLE(c.f), weight: 900, color: '#B04A3A' })
      pxText(g, s, ci.x + ci.w / 2, ci.y + ci.h * 0.58, fitSize(g, s, ci.w * 0.85, ci.h * 0.36, 900, HBODY(c.f)), { family: HBODY(c.f), weight: 900, color: '#2A2A2A', align: 'center' })
    })
    return
  }
  if (look === 'w21') {
    const cols = 2
    const rows = Math.ceil(n / cols)
    const cw = b.w / cols,
      rh = b.h / rows
    chalkLine(c, b.x + cw, b.y, b.x + cw, b.y + b.h, WHITE, prog(ts, 0.05, 0.3))
    for (let r = 1; r < rows; r += 1) chalkLine(c, b.x, b.y + r * rh, b.x + b.w, b.y + r * rh, WHITE, prog(ts, 0.1 + r * 0.1, 0.3))
    items.forEach((s, i) => {
      if (ts < 0.3 + i * 0.25) return
      const x = b.x + (i % cols) * cw + cw / 2,
        y = b.y + Math.floor(i / cols) * rh + rh / 2
      chalkText(c, typed(s, prog(ts, 0.3 + i * 0.25, 0.3)), x, y, fitSize(g, s, cw * 0.8, rh * 0.5, 900, HBODY(c.f)), i % 2 ? BLUE : WHITE, 'center')
    })
    return
  }
  const two = n >= 3 && b.w > b.h * 2.6 && look !== 'w19'
  const per = two ? Math.ceil(n / 2) : n
  const colW = two ? b.w / 2 : look === 'w19' ? b.w * 0.6 : b.w
  const rh = Math.min(b.h / per, c.S * 0.11)
  const y0 = b.y + (b.h - rh * per) / 2
  const ROMAN = ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ']
  items.forEach((s, i) => {
    const t0 = 0.1 + i * 0.35
    if (ts < t0) return
    const y = y0 + rh * ((i % per) + 0.5)
    const fs = Math.min(rh * 0.66, colW * 0.1)
    const bx = b.x + Math.floor(i / per) * colW
    if (look === 'w16') {
      chalkText(c, '□', bx, y, fs, WHITE)
      if (ts > t0 + 0.4) chalkText(c, '✓', bx + fs * 0.1, y - p, fs, YELLOW)
    } else if (look === 'w18') {
      g.fillStyle = CHALKS[i % CHALKS.length]!
      g.fillRect(snap(bx + fs * 0.3, p), snap(y - p * 1.5, p), p * 3, p * 3)
    } else if (look === 'w20') chalkText(c, ROMAN[i] ?? String(i + 1), bx, y, fs, PINK)
    else chalkText(c, `${i + 1}.`, bx, y, fs, YELLOW)
    chalkText(c, typed(s, prog(ts, t0, 0.3)), bx + fs * 1.5, y, fs, WHITE, 'left', colW - fs * 1.8)
  })
  if (look === 'w19') {
    // 右边一个大括号把这几条归成一类，括号右边写总结（用第一条的头两个字 + 类）
    const x = b.x + b.w * 0.62
    const y1 = y0,
      y2 = y0 + rh * per
    const k = prog(ts, 0.2 + n * 0.35, 0.5)
    chalkLine(c, x, y1, x + p * 3, y1 + p * 3, YELLOW, k * 4)
    chalkLine(c, x + p * 3, y1 + p * 3, x + p * 3, (y1 + y2) / 2 - p * 3, YELLOW, k * 4 - 1)
    chalkLine(c, x + p * 3, (y1 + y2) / 2 - p * 3, x + p * 6, (y1 + y2) / 2, YELLOW, k * 4 - 1)
    chalkLine(c, x + p * 6, (y1 + y2) / 2, x + p * 3, (y1 + y2) / 2 + p * 3, YELLOW, k * 4 - 2)
    chalkLine(c, x + p * 3, (y1 + y2) / 2 + p * 3, x + p * 3, y2 - p * 3, YELLOW, k * 4 - 2)
    chalkLine(c, x + p * 3, y2 - p * 3, x, y2, YELLOW, k * 4 - 3)
    if (k >= 1) chalkText(c, `共 ${n} 项`, x + p * 10, (y1 + y2) / 2, Math.min(rh * 0.6, b.w * 0.08), YELLOW, 'left', b.w * 0.3)
  }
}
