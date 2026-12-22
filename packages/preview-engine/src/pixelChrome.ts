/**
 * 像素卡片的外观：背景场景（书房 / 书桌 / 草地 / 田野 / 教室）、大卡外框（卡片 / 系统窗口 / 金蓝双线 / 资料夹 / 白卡粗边）、
 * 标题横幅、分区标题（压线页签 / 小窗标题栏 / 彩色图标页签 / 左侧箭头标签 / 无底页签），以及装饰小件。
 * 装饰只画在大卡外沿和四角（不进内容区），可整体关掉、调多少。
 */
import { drawPxIconC, type IconPal } from './pixelIcons'
import { checker, dither, hash, inset, pxPanel, pxText, shade, snap, sparkle, type Box, type Ctx } from './pixelKit'
import type { PxPalette, PxRole, PxTheme } from './pixelThemes'

export type ChromeCtx = { g: Ctx; W: number; H: number; p: number; pal: PxPalette; ip: IconPal; th: PxTheme; t: number; decor: number; labels: boolean; labelText: Record<PxRole, string> }

// ── 背景 ────────────────────────────────────────────────────────────────
export function drawScene(c: ChromeCtx, card: Box): void {
  const { g, W, H, p, pal, th } = c
  const S = Math.min(W, H)
  const cell = p * 6
  if (th.scene === 'study' || th.scene === 'desk' || th.scene === 'classroom') {
    checker(g, { x: 0, y: 0, w: W, h: H }, cell * (th.scene === 'desk' ? 2 : 1), pal.bg, pal.bg2)
    const fy = card.y + card.h - S * 0.02
    g.fillStyle = pal.floor
    g.fillRect(0, snap(fy, p), W, H - fy)
    g.fillStyle = shade(pal.floor, -0.15)
    for (let x = 0; x < W; x += p * 24) g.fillRect(snap(x, p), snap(fy, p), p, H - fy)
    g.fillRect(0, snap(fy, p), W, p)
  } else {
    // 天空分档（像素渐变）
    const bands = 8
    for (let i = 0; i < bands; i += 1) {
      g.fillStyle = shade(pal.bg, (i / bands) * 0.55)
      g.fillRect(0, snap((H * 0.75 * i) / bands, p), W, snap((H * 0.75) / bands, p) + p)
    }
    // 远山
    g.fillStyle = shade(pal.floor, 0.35)
    for (let x = 0; x < W; x += p * 2) {
      const h = (Math.sin(x / (S * 0.18)) * 0.5 + 0.5) * S * 0.08 + S * 0.04
      g.fillRect(x, snap(H * 0.74 - h, p), p * 2, h + p)
    }
    const gy = snap(H * 0.74, p)
    g.fillStyle = pal.floor
    g.fillRect(0, gy, W, H - gy)
    dither(g, { x: 0, y: gy, w: W, h: H - gy }, p, shade(pal.floor, -0.18), 0.05, 9)
    dither(g, { x: 0, y: gy, w: W, h: H - gy }, p, shade(pal.floor, 0.2), 0.03, 13)
    // 云：慢慢飘
    for (let i = 0; i < 4; i += 1) {
      const cx = ((hash(i * 3.1) * W + c.t * S * 0.012 * (1 + i * 0.3)) % (W + S * 0.3)) - S * 0.15
      cloud(c, cx, H * (0.03 + hash(i * 5.7) * 0.06), S * (0.05 + hash(i) * 0.03))
    }
  }
  if (c.decor > 0) decorScene(c, card)
}
function cloud(c: ChromeCtx, x: number, y: number, s: number): void {
  const { g, p } = c
  g.save()
  g.fillStyle = '#FFFFFF'
  const u = Math.max(p, snap(s / 6, p))
  g.fillRect(snap(x, p), snap(y + u * 2, p), u * 8, u * 2)
  g.fillRect(snap(x + u, p), snap(y + u, p), u * 3, u)
  g.fillRect(snap(x + u * 3, p), snap(y, p), u * 3, u * 2)
  g.fillStyle = 'rgba(160,190,210,0.6)'
  g.fillRect(snap(x, p), snap(y + u * 4, p), u * 8, p)
  g.restore()
}

/** 用一组字符画出的像素小物件（格子 = q 像素） */
function sprite(g: Ctx, rows: string[], x: number, y: number, q: number, pal: Record<string, string>): void {
  for (let j = 0; j < rows.length; j += 1) {
    const r = rows[j]!
    for (let i = 0; i < r.length; i += 1) {
      const col = pal[r[i]!]
      if (!col) continue
      g.fillStyle = col
      g.fillRect(Math.round(x + i * q), Math.round(y + j * q), Math.ceil(q), Math.ceil(q))
    }
  }
}
const PLANT = ['...gg.g.', '..gGgGg.', '.gGggGgg', '..gGgGg.', '...gGg..', '..oooooo', '..onnnno', '..onnnno', '...oooo.']
const LAMP = ['..oooo..', '.oaaaao.', 'oaaaaaao', 'oooooooo', '...yy...', '....o...', '....o...', '...o....', '..o.....', '.oooo...']
const CAT = ['.o....o.', 'oyo..oyo', 'oyyyyyyo', 'oywyywyo', 'oyyppyyo', '.oyyyyo.', 'oyyyyyyo', 'oooooooo']
const MUG = ['.oooooo..', '.owwwwwoo', '.owaawwo.o', '.owaawwoo', '.owwwwwo.', '..oooooo.']
const BOOKS = ['oooooooo', 'oaaaaaao', 'oooooooo', 'oyyyyyyo', 'oooooooo', 'oAAAAAAo', 'oooooooo']
const GLOBE = ['..oooo..', '.obgbbo.', 'obbggbbo', 'obgggbbo', 'obbgbbbo', '.obbbbo.', '..oooo..', '...oo...', '.oooooo.']
const FLOWER = ['.r.r.', 'rryrr', '.r.r.', '..g..', '.gg..', '..g..']
const ROCK = ['..oooo..', '.okkkko.', 'okkwkkko', 'okkkkkko', 'oooooooo']
const BUSH = ['..gGg...', '.gGgGgg.', 'gGgGgGgg', 'gggggggg']

function decorScene(c: ChromeCtx, card: Box): void {
  const { g, W, H, p, pal, th } = c
  const S = Math.min(W, H)
  const q = Math.max(p, snap((S * 0.009) * c.decor, p))
  const sp: Record<string, string> = { o: pal.line, g: '#6DB34A', G: '#3E7F2C', n: '#B9773F', a: pal.accent, A: pal.accentDark, y: pal.accent2, w: '#FFFFFF', p: '#F2A9B0', b: '#7FB9E6', k: '#C9CCD2', r: '#E56A7C' }
  const left = card.x,
    right = card.x + card.w,
    top = card.y,
    bottom = card.y + card.h
  const port = H > W
  if (th.scene === 'study') {
    // 左上书架露一角、垂吊绿萝、右上台灯和书堆上的猫、左下盆栽
    const shelf = { x: left - q * 3, y: top - q * 14, w: q * 18, h: q * 13 }
    g.fillStyle = '#8B5A2B'
    g.fillRect(shelf.x, shelf.y, shelf.w, shelf.h)
    const cols = [pal.accent, pal.accent2, pal.accentDark, '#E0E6C8', pal.accent]
    for (let i = 0; i < 6; i += 1) {
      g.fillStyle = cols[i % cols.length]!
      g.fillRect(shelf.x + q + i * q * 2.6, shelf.y + q * 2 + (i % 2) * q, q * 2, q * 9 - (i % 2) * q)
    }
    for (let i = 0; i < 9; i += 1) sprite(g, ['.gg', 'gGg', '.g.'], left - q * 2 + Math.sin(i * 0.9) * q * 1.5, top - q * 2 + i * q * 2.6, q * 0.9, sp)
    sprite(g, LAMP, right - q * 22, top - q * 11, q, sp)
    sprite(g, BOOKS, right - q * 11, top - q * 7, q, sp)
    sprite(g, CAT, right - q * 10, top - q * 15, q, sp)
    if (Math.floor(c.t * 1.5) % 4 === 0) pxText(g, 'z', right - q * 2, top - q * 15, q * 3, { color: pal.line, family: '"Fusion Pixel 12px Proportional SC"' })
    sprite(g, PLANT, left - q * 4, bottom - q * 10, q * 1.4, sp)
  } else if (th.scene === 'desk') {
    // 左侧窗外城市、右上显示器、左下咖啡杯、右下数位板
    if (!port) {
      const win = { x: 0, y: top + q * 8, w: left - q, h: q * 20 }
      if (win.w > q * 4) {
        g.fillStyle = '#BFE0F2'
        g.fillRect(win.x, win.y, win.w, win.h)
        g.fillStyle = '#9DB6CC'
        for (let i = 0; i < 4; i += 1) g.fillRect(win.x + i * q * 3, win.y + win.h - q * (4 + (i % 3) * 3), q * 2.4, q * (4 + (i % 3) * 3))
        g.fillStyle = pal.line
        g.fillRect(win.x, win.y, win.w, q)
        g.fillRect(win.x, win.y + win.h - q, win.w, q)
      }
    }
    const m = { x: right - q * 20, y: top - q * 12, w: q * 18, h: q * 11 }
    pxPanel(g, m, p, { fill: '#2E3A4F', line: pal.line, notch: 0 })
    g.fillStyle = '#5FA0D8'
    g.fillRect(m.x + q, m.y + q, m.w - q * 2, m.h - q * 3)
    drawPxIconC(g, 'play', m.x + m.w / 2, m.y + m.h * 0.42, q * 5, c.ip)
    sprite(g, MUG, left - q * 2, bottom - q * 6, q * 1.3, sp)
    sprite(g, ['oooooooooo', 'okkkkkkkko', 'okkkkkkkko', 'oooooooooo'], right - q * 12, bottom - q * 2, q * 1.3, sp)
    sprite(g, ['yyyy', 'yooy', 'yyyy'], right + q * 0.5, top + q * 14, q * 1.2, sp)
    sprite(g, PLANT, left - q * 5, top - q * 10, q * 1.2, sp)
  } else if (th.scene === 'meadow') {
    // 两侧草丛和石头、横幅边的小星星
    sprite(g, BUSH, left - q * 4, bottom - q * 3, q * 1.6, sp)
    sprite(g, BUSH, right - q * 9, bottom - q * 3, q * 1.6, sp)
    sprite(g, ROCK, right - q * 18, bottom - q * 2.5, q * 1.2, sp)
    sprite(g, ROCK, left + q * 12, bottom - q * 2, q, sp)
    const tw = 1 + (Math.floor(c.t * 3) % 2)
    sparkle(g, W * 0.15, top - q * 6, p, pal.accent2, tw)
    sparkle(g, W * 0.85, top - q * 7, p, pal.accent2, 3 - tw)
  } else if (th.scene === 'field') {
    for (let i = 0; i < 7; i += 1) sprite(g, FLOWER, (W * (i + 0.5)) / 7 + Math.sin(i) * q * 4, bottom - q * 3 + (i % 2) * q, q * 0.9, sp)
    sprite(g, ['..gg..', '.gGGg.', 'gGgGGg', '.gGGg.', '..gg..'], left - q * 4, bottom - q * 7, q * 1.6, sp)
    sprite(g, ['..gg..', '.gGGg.', 'gGgGGg', '.gGGg.', '..gg..'], right - q * 5, bottom - q * 7, q * 1.6, sp)
  } else {
    // 教室：左侧窗户、右侧黑板露一边、右下地球仪、左下书堆和绿植
    if (!port) {
      g.fillStyle = '#BFE2F3'
      g.fillRect(0, top + q * 4, Math.max(0, left - q), q * 18)
      g.fillStyle = '#6DB34A'
      g.fillRect(0, top + q * 16, Math.max(0, left - q), q * 6)
      g.fillStyle = '#2F4F3A'
      g.fillRect(right + q, top + q * 6, W - right, q * 22)
      g.fillStyle = 'rgba(255,255,255,0.6)'
      g.fillRect(right + q * 2, top + q * 10, Math.max(0, W - right - q * 3), p)
    }
    sprite(g, GLOBE, right - q * 9, bottom - q * 9, q * 1.2, sp)
    sprite(g, BOOKS, left - q * 3, bottom - q * 7, q * 1.2, sp)
    sprite(g, PLANT, left - q * 4, top - q * 8, q * 1.1, sp)
  }
}

// ── 大卡外框 ────────────────────────────────────────────────────────────
/** 画大卡，返回外框额外占的上边距（窗口标题栏、资料夹的夹子） */
export function drawCard(c: ChromeCtx, card: Box): void {
  const { g, p, pal, th } = c
  if (th.frame === 'binder') {
    // 后面两层纸
    pxPanel(g, { x: card.x + p * 5, y: card.y - p * 2, w: card.w - p * 4, h: card.h }, p, { fill: shade(pal.card, -0.12), line: pal.line, notch: 2 })
    pxPanel(g, { x: card.x + p * 2, y: card.y - p * 1, w: card.w - p * 2, h: card.h }, p, { fill: shade(pal.card, -0.06), line: pal.line, notch: 2 })
  }
  const lw = th.frame === 'board' ? 2 : 1
  const inner = pxPanel(g, card, p, { fill: pal.card, line: pal.line, lw, notch: th.frame === 'window' ? 1 : 3, shadow: pal.shadow, shadowK: 2 })
  if (th.frame === 'banner') {
    // 金黄内框
    pxPanel(g, inset(inner, p), p, { line: pal.accent2, lw: 1, notch: 2 })
    pxPanel(g, inset(inner, p * 3), p, { line: pal.line, lw: 1, notch: 2 })
  }
  if (th.frame === 'window') {
    const bar = { x: inner.x, y: inner.y, w: inner.w, h: winBarH(c) }
    g.fillStyle = pal.tab
    g.fillRect(bar.x, bar.y, bar.w, bar.h)
    g.fillStyle = pal.line
    g.fillRect(bar.x, bar.y + bar.h, bar.w, p)
    const d = snap(bar.h * 0.5, p)
    ;['#E2574C', '#F2B632', '#5FB34A'].forEach((col, i) => {
      pxPanel(g, { x: bar.x + p * 3 + i * (d + p * 2), y: bar.y + (bar.h - d) / 2, w: d, h: d }, p, { fill: col, line: pal.line, notch: 1 })
    })
    ;['_', '□', '×'].forEach((s, i) => {
      const bx = { x: bar.x + bar.w - p * 3 - (3 - i) * (d + p * 3), y: bar.y + (bar.h - d) / 2, w: d + p, h: d }
      pxPanel(g, bx, p, { fill: pal.card, line: pal.line, notch: 0 })
      pxText(g, s, bx.x + bx.w / 2, bx.y + bx.h / 2, d * 0.8, { color: pal.line, align: 'center', family: '"Fusion Pixel 12px Proportional SC"' })
    })
  }
  if (th.frame === 'binder') {
    // 顶部金属夹 + 右上书签
    const cw = Math.min(card.w * 0.14, p * 40)
    const clip = { x: card.x + card.w * 0.12, y: card.y - p * 6, w: cw, h: p * 10 }
    pxPanel(g, clip, p, { fill: pal.accent2, line: pal.line, notch: 2, shadow: pal.shadow, hi: shade(pal.accent2, 0.4) })
    pxPanel(g, { x: clip.x + cw * 0.3, y: clip.y - p * 4, w: cw * 0.4, h: p * 6 }, p, { line: pal.line, lw: 1, notch: 1 })
    for (const [i, col] of [pal.accent, pal.accent2].entries()) {
      const bx = card.x + card.w - p * (16 - i * 7)
      g.fillStyle = pal.line
      g.fillRect(bx - p, card.y - p * 4, p * 7, p * 14)
      g.fillStyle = col
      g.fillRect(bx, card.y - p * 3, p * 5, p * 12)
      g.fillStyle = pal.card
      g.fillRect(bx + p * 2, card.y + p * 8, p, p)
      g.fillRect(bx + p, card.y + p * 9, p * 3, p)
    }
  }
}
export const winBarH = (c: { p: number; H: number; W: number }): number => snap(Math.max(c.p * 6, Math.min(c.W, c.H) * 0.032), c.p)

// ── 标题横幅 ────────────────────────────────────────────────────────────
export function drawBanner(c: ChromeCtx, b: Box, title: string, sub: string, k: number): void {
  const { g, p, pal, th } = c
  if (k <= 0 || !title) return
  g.save()
  g.globalAlpha *= Math.min(1, k * 2)
  g.translate(0, snap((1 - k) * -p * 6, p))
  const dark = th.frame === 'banner' || th.frame === 'board'
  if (th.frame === 'window') {
    // 窗口里：左边场记板图标 + 大标题 + 下面一枚副标题胶囊
    const fs = b.h * 0.55
    drawPxIconC(g, 'clapper', b.x + b.h * 0.5, b.y + b.h * 0.5, b.h * 0.85, c.ip)
    const tw = pxText(g, title, b.x + b.h * 1.1, b.y + b.h * 0.5, fs, { family: th.titleFont, weight: 900, color: pal.ink, maxW: b.w - b.h * 1.3 - (sub ? b.h * 3 : 0) })
    if (sub) {
      // 标题右边一枚副标题胶囊（参考图 2）
      const sw = Math.min(b.w - b.h * 1.4 - tw, b.h * 4.5)
      if (sw > b.h) {
        const sb = { x: b.x + b.h * 1.3 + tw, y: b.y + b.h * 0.22, w: sw, h: b.h * 0.56 }
        const si = pxPanel(g, sb, p, { fill: pal.tab, line: pal.line, notch: 2 })
        pxText(g, sub, si.x + si.w / 2, si.y + si.h / 2, si.h * 0.6, { family: th.bodyFont, weight: 700, color: '#FFFFFF', align: 'center', maxW: si.w * 0.9 })
      }
    }
  } else {
    const inner = pxPanel(g, b, p, { fill: dark ? pal.capBg : pal.card, line: dark ? pal.accent2 : pal.line, lw: dark ? 2 : 1, notch: 2, shadow: pal.shadow, shadowK: 2 })
    if (th.frame === 'banner')
      for (const side of [-1, 1]) {
        // 月桂叶
        for (let i = 0; i < 4; i += 1) {
          const x = side < 0 ? b.x - p * 3 - i * p * 3 : b.x + b.w + p * 1 + i * p * 3
          const y = b.y + b.h * 0.5 - i * p * 2
          g.fillStyle = i % 2 ? '#3E7F2C' : '#6DB34A'
          g.fillRect(snap(x, p), snap(y, p), p * 2, p * 3)
        }
      }
    const icon = th.frame === 'board' ? 'book' : th.frame === 'binder' ? 'clapper' : 'clapper'
    const isz = inner.h * 0.8
    const tw = Math.min(inner.w - isz * 1.6, 9999)
    const fs = inner.h * (sub ? 0.46 : 0.58)
    setTitle()
    function setTitle(): void {
      drawPxIconC(g, icon, inner.x + isz * 0.75, inner.y + inner.h / 2, isz, c.ip)
      pxText(g, title, inner.x + isz * 1.5 + (tw - isz * 0.4) / 2, inner.y + inner.h * (sub ? 0.38 : 0.5), fs, { family: th.titleFont, weight: 900, color: dark ? '#FFFFFF' : pal.ink, align: 'center', maxW: tw - isz * 0.4 })
      if (sub) pxText(g, sub, inner.x + isz * 1.5 + (tw - isz * 0.4) / 2, inner.y + inner.h * 0.76, fs * 0.5, { family: th.bodyFont, weight: 700, color: dark ? pal.accent2 : pal.mute, align: 'center', maxW: tw - isz * 0.4 })
    }
    if (th.frame === 'board') {
      drawPxIconC(g, 'pencil', b.x + b.w + p * 6, b.y + p * 2, b.h * 0.7, c.ip)
    }
    sparkle(g, b.x + b.w - p * 2, b.y - p * 2, p, pal.accent2, 1 + (Math.floor(c.t * 2) % 2))
  }
  g.restore()
}

// ── 分区标题 ────────────────────────────────────────────────────────────
/** 画一块的外框和分区标题，返回内容区（主画面 / 字幕 / 词块…都画在里面） */
export function drawPanel(c: ChromeCtx, r: PxRole, b: Box, k = 1): Box {
  const { g, p, pal, th } = c
  const S = Math.min(c.W, c.H)
  const label = c.labelText[r] || ''
  const show = c.labels && Boolean(label)
  const lh = snap(Math.max(p * 7, Math.min(S * 0.042, b.h * (r === 'C' ? 0.42 : 0.26))), p)
  const fs = lh * 0.55
  const tabFill = th.header === 'badge' ? pal.tab : pal.tab
  void k
  if (r === 'C') {
    // 字幕块：分区标题放在左边一枚小标签里，字幕胶囊占剩下整条（字幕字大，换版式也不动）
    const inner = pxPanel(g, b, p, { fill: pal.panel, line: pal.panelLine, notch: th.notch, shadow: pal.shadow, dashed: th.dashed })
    if (!show) return inset(inner, p * 2)
    const th2 = snap(Math.min(inner.h * 0.62, S * 0.045), p)
    const tw2 = Math.min(inner.w * 0.22, th2 * 3.6)
    const tb = { x: inner.x + p * 3, y: inner.y + (inner.h - th2) / 2, w: tw2, h: th2 }
    const ti = pxPanel(g, tb, p, { fill: th.header === 'titlebar' ? pal.tab : pal.tab, line: pal.panelLine, notch: 1 })
    const light = th.header === 'titlebar'
    drawPxIconC(g, th.icons.C, ti.x + ti.h * 0.55, ti.y + ti.h / 2, ti.h * 0.72, light ? { ...c.ip, o: '#FFFFFF' } : c.ip)
    pxText(g, label, ti.x + ti.h * 1.1, ti.y + ti.h / 2, ti.h * 0.55, { family: th.titleFont, weight: 900, color: light ? '#FFFFFF' : pal.ink, maxW: ti.w - ti.h * 1.2 })
    return { x: tb.x + tb.w + p * 4, y: inner.y + p, w: inner.x + inner.w - (tb.x + tb.w + p * 4) - p * 2, h: inner.h - p * 2 }
  }
  if (th.header === 'titlebar') {
    const inner = pxPanel(g, b, p, { fill: pal.panel, line: pal.panelLine, notch: 1, shadow: pal.shadow })
    if (!show) return inset(inner, p * 2)
    const bar = { x: inner.x, y: inner.y, w: inner.w, h: lh * 0.85 }
    g.fillStyle = pal.tab
    g.fillRect(bar.x, bar.y, bar.w, bar.h)
    g.fillStyle = pal.panelLine
    g.fillRect(bar.x, bar.y + bar.h, bar.w, p)
    drawPxIconC(g, th.icons[r], bar.x + bar.h * 0.6, bar.y + bar.h / 2, bar.h * 0.75, { ...c.ip, o: '#FFFFFF' })
    pxText(g, label, bar.x + bar.h * 1.2, bar.y + bar.h / 2, fs, { family: th.titleFont, weight: 700, color: '#FFFFFF', maxW: bar.w - bar.h * 3 })
    for (let i = 0; i < 3; i += 1) g.fillRect(snap(bar.x + bar.w - p * (3 + i * 3), p), snap(bar.y + bar.h / 2 - p / 2, p), p * 2, p * 2)
    return { x: inner.x + p * 2, y: bar.y + bar.h + p * 3, w: inner.w - p * 4, h: inner.h - bar.h - p * 5 }
  }
  if (th.header === 'ribbon' && r !== 'H' && b.w > b.h * 1.6 && show) {
    // 左侧箭头标签，内容排在右边（参考图 4）
    const inner = pxPanel(g, b, p, { fill: pal.panel, line: pal.panelLine, notch: 1, shadow: pal.shadow })
    const rw = Math.min(b.w * 0.3, lh * 4.6)
    const rb = { x: inner.x + p * 2, y: inner.y + (inner.h - lh * 1.2) / 2, w: rw, h: lh * 1.2 }
    const ri = pxPanel(g, rb, p, { fill: pal.tab, line: pal.panelLine, notch: 1 })
    g.fillStyle = pal.panelLine
    for (let i = 0; i < 3; i += 1) g.fillRect(snap(rb.x + rb.w + i * p - p, p), snap(rb.y + rb.h / 2 - (3 - i) * p, p), p, (3 - i) * 2 * p)
    g.fillStyle = pal.tab
    for (let i = 0; i < 2; i += 1) g.fillRect(snap(rb.x + rb.w + i * p - p * 2, p), snap(rb.y + rb.h / 2 - (2 - i) * p, p), p, (2 - i) * 2 * p)
    drawPxIconC(g, th.icons[r], ri.x + ri.h * 0.55, ri.y + ri.h / 2, ri.h * 0.75, c.ip)
    pxText(g, label, ri.x + ri.h * 1.1, ri.y + ri.h / 2, fs * 1.1, { family: th.titleFont, weight: 900, color: pal.ink, maxW: ri.w - ri.h * 1.2 })
    return { x: rb.x + rb.w + p * 5, y: inner.y + p * 2, w: inner.x + inner.w - (rb.x + rb.w + p * 5) - p * 2, h: inner.h - p * 4 }
  }
  const dashed = th.dashed && r !== 'H'
  const inner = pxPanel(g, b, p, { fill: pal.panel, line: pal.panelLine, notch: th.notch, shadow: dashed ? undefined : pal.shadow, dashed })
  if (!show) return inset(inner, p * 2)
  if (th.header === 'bare') {
    const ib = lh * 0.8
    drawPxIconC(g, th.icons[r], inner.x + p * 2 + ib / 2, inner.y + p * 2 + ib / 2, ib, c.ip)
    pxText(g, label, inner.x + p * 3 + ib, inner.y + p * 2 + ib / 2, fs * 1.1, { family: th.titleFont, weight: 900, color: pal.ink, maxW: inner.w - ib - p * 6 })
    return { x: inner.x + p * 2, y: inner.y + p * 4 + ib, w: inner.w - p * 4, h: inner.h - p * 6 - ib }
  }
  // tab / badge / ribbon（竖块）：页签压在块的上边线上
  const tw = Math.min(b.w * 0.86, measureLabel(c, label, fs) + lh * (th.header === 'badge' ? 1.9 : 1.6))
  const tb = { x: b.x + p * 3, y: b.y - lh * 0.36, w: tw, h: lh }
  const ti = pxPanel(g, tb, p, { fill: tabFill, line: pal.panelLine, notch: 2, shadow: pal.shadow })
  const iconSize = th.header === 'badge' ? lh * 1.05 : ti.h * 0.78
  drawPxIconC(g, th.icons[r], ti.x + ti.h * 0.55, ti.y + ti.h / 2 - (th.header === 'badge' ? p : 0), iconSize, c.ip)
  const lx = th.header === 'badge' ? ti.x + ti.h * 0.55 + iconSize * 0.72 : ti.x + ti.h * 1.15
  pxText(g, label, lx, ti.y + ti.h / 2, fs * 1.05, { family: th.titleFont, weight: 900, color: pal.ink, maxW: ti.x + ti.w - lx - p })
  const top = tb.y + tb.h + p * 2
  return { x: inner.x + p * 2, y: top, w: inner.w - p * 4, h: inner.y + inner.h - top - p * 2 }
}
function measureLabel(c: ChromeCtx, s: string, fs: number): number {
  c.g.font = `900 ${fs * 1.05}px ${c.th.titleFont}`
  return c.g.measureText(s).width
}
