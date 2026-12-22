/** 风格13「像素冒险榜」的关键词 / 重点词 / 并列词排法（w01–w07 / w08–w14 / w15–w21） */
import { drawPxIconC } from './pixelIcons'
import { easeOut, fitSize as fitK, hash, measure, prog, pxPanel, pxText, shade, snap, sparkle, stepped, type Box } from './pixelKit'
/** 字放不下时可以缩到很小（不保底），不会冲出块 */
const fitSize = (g: CanvasRenderingContext2D, s: string, w: number, h: number, wt: number | string, fam: string): number => fitK(g, s, w, h, wt, fam, 0.05)
import { masked, typed } from './pxStyleKit'
import { GOLD, NAVY, RBODY, RUI, WHITE, chest, dimOf, rpal, rwin, segBar, tri, type RCtx } from './pxRpgChrome'

export const RPG_WORDS: Array<[string, string]> = [
  ['w01', '关键词 · 宝箱掉落道具'],
  ['w02', '关键词 · 宝石徽章'],
  ['w03', '关键词 · 技能卡（左上费用）'],
  ['w04', '关键词 · 快捷栏 1 2 3'],
  ['w05', '关键词 · 拾取记录一行行滚出'],
  ['w06', '关键词 · 路边木牌'],
  ['w07', '关键词 · 头顶飘字'],
  ['w08', '重点词 · LEVEL UP 升级'],
  ['w09', '重点词 · 成就解锁金色通知'],
  ['w10', '重点词 · BOSS 登场 + 血条'],
  ['w11', '重点词 · 任务完成横幅'],
  ['w12', '重点词 · 传说道具（金框 + 星级）'],
  ['w13', '重点词 · 宝箱光柱里升起'],
  ['w14', '重点词 · NPC 大字对话框'],
  ['w15', '并列词 · 背包格子'],
  ['w16', '并列词 · 指令菜单（▶ 光标）'],
  ['w17', '并列词 · 队伍卡（头像 + 血条）'],
  ['w18', '并列词 · 商店货架（标价）'],
  ['w19', '并列词 · 任务列表（! 标记）'],
  ['w20', '并列词 · 技能栏（冷却转圈）'],
  ['w21', '并列词 · 英雄榜名次']
]
const ICONS = ['star', 'bulb', 'target', 'rocket', 'pencil', 'film', 'chart', 'mic']
const GEMS = ['#E2574C', '#4FA3E0', '#6CB33F', '#F5B82E', '#B07ACC']

export function rpgKeywords(c: RCtx, b: Box, words: string[], ts: number, look: string): void {
  const { g, p, f } = c
  const P = rpal(f)
  const n = Math.max(1, words.length)
  const cw = b.w / n
  const T = (s: string, x: number, y: number, fs: number, color: string, align: CanvasTextAlign = 'center', shadow?: string): number => pxText(g, s, x, y, fs, { family: RBODY(f), weight: 900, color, align, shadow, p })
  switch (look) {
    case 'w02':
      words.forEach((w, i) => {
        if (prog(ts, 0.1 + i * 0.22, 0.25) <= 0) return
        const s = Math.min(cw * 0.86, b.h * 0.8)
        const gb = { x: b.x + cw * (i + 0.5) - s / 2, y: b.y + (b.h - s * 0.7) / 2, w: s, h: s * 0.7 }
        const gi = pxPanel(g, gb, p, { fill: GEMS[i % GEMS.length]!, line: shade(P.line, -0.3), notch: 4, hi: WHITE, shadow: P.shadow })
        T(w, gi.x + gi.w / 2, gi.y + gi.h / 2, fitSize(g, w, gi.w * 0.8, gi.h * 0.5, 900, RBODY(f)), WHITE, 'center', shade(P.line, -0.3))
        if (Math.floor(ts * 3 + i) % 3 === 0) sparkle(g, gi.x + gi.w - p * 3, gi.y + p * 2, p, WHITE, 2)
      })
      return
    case 'w03': {
      const cw2 = Math.min(cw, b.h * 0.72)
      const x0 = b.x + (b.w - cw2 * n) / 2
      words.forEach((w, i) => {
        const k = stepped(prog(ts, 0.1 + i * 0.2, 0.3), 5)
        if (k <= 0) return
        const cb = { x: x0 + i * cw2 + p * 2, y: b.y + (1 - k) * b.h * 0.3, w: cw2 - p * 4, h: b.h }
        const ci = rwin(c, cb)
        pxPanel(g, { x: cb.x - p, y: cb.y - p, w: p * 8, h: p * 8 }, p, { fill: '#4FA3E0', line: WHITE, notch: 2 })
        pxText(g, String(i + 1), cb.x + p * 3, cb.y + p * 3, p * 5, { family: RUI(f), weight: 700, color: WHITE, align: 'center' })
        drawPxIconC(g, ICONS[i % 4]!, ci.x + ci.w / 2, ci.y + ci.h * 0.38 - (Math.floor(ts * 2 + i) % 2) * p, Math.min(ci.w, ci.h) * 0.45, f.look.ip)
        T(w, ci.x + ci.w / 2, ci.y + ci.h * 0.82, fitSize(g, w, ci.w * 0.95, ci.h * 0.22, 900, RBODY(f)), WHITE)
      })
      return
    }
    case 'w04': {
      const sz = Math.min(cw * 0.9, b.h * 0.9)
      const x0 = b.x + (b.w - sz * n - p * 2 * (n - 1)) / 2
      const hot = Math.floor(Math.max(0, ts - 0.3) / 0.9) % n
      words.forEach((w, i) => {
        if (prog(ts, 0.05 + i * 0.12, 0.15) <= 0) return
        const sb = { x: x0 + i * (sz + p * 2), y: b.y + (b.h - sz) / 2, w: sz, h: sz }
        const si = pxPanel(g, sb, p, { fill: shade(NAVY(f), 0.1), line: i === hot ? GOLD(f) : WHITE, lw: i === hot ? 2 : 1, notch: 1, shadow: P.shadow })
        pxText(g, String(i + 1), si.x + p * 2, si.y + p * 3, Math.max(p * 3, si.h * 0.16), { family: RUI(f), weight: 700, color: GOLD(f) })
        drawPxIconC(g, ICONS[i % ICONS.length]!, si.x + si.w / 2, si.y + si.h * 0.4, si.h * 0.38, f.look.ip)
        T(w, si.x + si.w / 2, si.y + si.h * 0.8, fitSize(g, w, si.w * 0.9, si.h * 0.24, 900, RBODY(f)), WHITE)
      })
      return
    }
    case 'w05': {
      const inner = rwin(c, b, '拾取记录', 'cube')
      const rh = Math.min(inner.h / n, c.S * 0.09)
      words.forEach((w, i) => {
        const t0 = 0.1 + i * 0.4
        if (ts < t0) return
        const y = inner.y + rh * (i + 0.5)
        const sx = snap(Math.max(0, 1 - (ts - t0) / 0.25) * inner.w * 0.3, p)
        drawPxIconC(g, ICONS[i % ICONS.length]!, inner.x + rh * 0.4 - sx, y, rh * 0.6, f.look.ip)
        const tw = pxText(g, '获得 ', inner.x + rh - sx, y, rh * 0.42, { family: RUI(f), color: dimOf(f) })
        T(w, inner.x + rh + tw - sx, y, Math.min(rh * 0.55, inner.w * 0.1), GOLD(f), 'left')
        pxText(g, '×1', inner.x + inner.w, y, rh * 0.42, { family: RUI(f), color: WHITE, align: 'right' })
      })
      return
    }
    case 'w06':
      words.forEach((w, i) => {
        const k = stepped(prog(ts, 0.1 + i * 0.25, 0.3), 4)
        if (k <= 0) return
        const cx = b.x + cw * (i + 0.5)
        const fs = fitSize(g, w, cw * 0.7, b.h * 0.3, 900, RBODY(f))
        const bw = Math.min(cw * 0.88, measure(g, w, fs, 900, RBODY(f)) + fs * 1.4)
        const sb = { x: cx - bw / 2, y: b.y + b.h * 0.12 + (1 - k) * b.h * 0.4, w: bw, h: b.h * 0.48 }
        g.fillStyle = '#6B4421'
        g.fillRect(snap(cx - p * 2, p), snap(sb.y + sb.h, p), p * 4, snap(b.y + b.h - sb.y - sb.h, p))
        const si = pxPanel(g, sb, p, { fill: '#B07A45', line: '#4E3014', notch: 1, shadow: P.shadow })
        g.fillStyle = '#9A6838'
        for (let y = si.y + p * 3; y < si.y + si.h; y += p * 4) g.fillRect(si.x, snap(y, p), si.w, p)
        T(w, si.x + si.w / 2, si.y + si.h / 2, fs, WHITE, 'center', '#4E3014')
      })
      return
    case 'w07':
      words.forEach((w, i) => {
        const t0 = 0.1 + i * 0.3
        if (ts < t0) return
        const life = ts - t0
        const up = snap(Math.min(1, life / 0.4) * b.h * 0.25, p)
        const cx = b.x + cw * (i + 0.5)
        const fs = fitSize(g, w, cw * 0.9, b.h * 0.42, 900, RBODY(f))
        const bob = Math.floor(ts * 2 + i) % 2 ? p : 0
        T(w, cx, b.y + b.h * 0.6 - up + bob, fs, [GOLD(f), '#8EE07A', '#8EC6EA'][i % 3]!, 'center', shade(P.line, -0.3))
        if (life < 0.5) sparkle(g, cx + fs, b.y + b.h * 0.4 - up, p, WHITE, 2)
      })
      return
  }
  // w01 宝箱：先落下，盖子打开，道具名牌升上来
  words.forEach((w, i) => {
    const t0 = 0.1 + i * 0.35
    const k = prog(ts, t0, 0.25)
    if (k <= 0) return
    const cx = b.x + cw * (i + 0.5)
    const s = Math.min(cw * 0.45, b.h * 0.38)
    const cy = b.y + b.h * 0.78 - (1 - stepped(k, 4)) * b.h * 0.4
    const open = stepped(prog(ts, t0 + 0.3, 0.25), 3)
    chest(g, cx, cy, s, open, GOLD(f), p)
    if (open <= 0) return
    const rise = stepped(easeOut(prog(ts, t0 + 0.4, 0.35)), 5)
    const fs = fitSize(g, w, cw * 0.82, b.h * 0.22, 900, RBODY(f))
    const tw = measure(g, w, fs, 900, RBODY(f)) + fs
    const tb = { x: cx - tw / 2, y: cy - s * 0.4 - fs * 2.6 * rise - fs * 0.5, w: tw, h: fs * 1.7 }
    const ti = pxPanel(g, tb, p, { fill: NAVY(f), line: GOLD(f), notch: 1, shadow: P.shadow })
    T(w, ti.x + ti.w / 2, ti.y + ti.h / 2, fs, WHITE)
    pxText(g, '获得', tb.x, tb.y - fs * 0.35, fs * 0.5, { family: RUI(f), color: GOLD(f), shadow: shade(P.line, -0.3), p })
    if (rise >= 1 && Math.floor(ts * 4 + i) % 4 === 0) sparkle(g, tb.x + tb.w, tb.y, p, GOLD(f), 2)
  })
}

export function rpgEmphasis(c: RCtx, b: Box, text: string, ts: number, look: string): void {
  const { g, p, f } = c
  const P = rpal(f)
  if (!text) return
  const T = (s: string, x: number, y: number, fs: number, color: string, align: CanvasTextAlign = 'center', shadow?: string): number => pxText(g, s, x, y, fs, { family: RBODY(f), weight: 900, color, align, shadow, p })
  const cx = b.x + b.w / 2,
    cy = b.y + b.h / 2
  switch (look) {
    case 'w09': {
      const inner = rwin(c, b)
      const ic = Math.min(inner.h * 0.8, inner.w * 0.25)
      drawPxIconC(g, 'trophy', inner.x + ic * 0.6, inner.y + inner.h / 2 - (Math.floor(ts * 2) % 2) * p, ic, f.look.ip)
      const ax = inner.x + ic * 1.3
      pxText(g, '★ 成就解锁', ax, inner.y + inner.h * 0.25, Math.min(inner.h * 0.2, inner.w * 0.06), { family: RUI(f), weight: 700, color: GOLD(f) })
      T(typed(text, prog(ts, 0.2, 0.5)), ax, inner.y + inner.h * 0.66, fitSize(g, text, inner.w - ic * 1.4, inner.h * 0.42, 900, RBODY(f)), WHITE, 'left')
      if (Math.floor(ts * 3) % 3 === 0) sparkle(g, inner.x + ic, inner.y + p * 2, p, GOLD(f), 2)
      return
    }
    case 'w10': {
      const inner = rwin(c, b)
      const tag = { x: inner.x, y: inner.y, w: Math.min(inner.w * 0.3, p * 26), h: Math.min(inner.h * 0.26, p * 10) }
      pxPanel(g, tag, p, { fill: '#C0392B', line: WHITE, notch: 1 })
      pxText(g, 'BOSS', tag.x + tag.w / 2, tag.y + tag.h / 2, tag.h * 0.6, { family: RUI(f), weight: 700, color: WHITE, align: 'center' })
      const sh = ts < 0.5 ? snap(Math.sin(ts * 60) * p, p) : 0
      T(text, inner.x + inner.w / 2 + sh, inner.y + inner.h * 0.52, fitSize(g, text, inner.w * 0.95, inner.h * 0.38, 900, RBODY(f)), WHITE, 'center', '#C0392B')
      segBar(g, { x: inner.x, y: inner.y + inner.h * 0.8, w: inner.w, h: snap(Math.max(p * 3, inner.h * 0.12), p) }, p, 1 - 0.35 * stepped(prog(ts, 0.8, 1.5), 6) + 0.02 * Math.sin(ts * 5), '#E2574C', shade(NAVY(f), 0.25))
      return
    }
    case 'w11': {
      const rb = { x: b.x, y: cy - b.h * 0.3, w: b.w, h: b.h * 0.6 }
      masked(g, 'splitH', rb, prog(ts, 0.1, 0.4), p, () => {
        const ri = pxPanel(g, rb, p, { fill: '#C0392B', line: shade('#C0392B', -0.4), notch: 1, shadow: P.shadow })
        g.fillStyle = shade('#C0392B', -0.25)
        for (let k = 0; k < rb.h / 2; k += p) {
          g.fillRect(snap(rb.x - k * 0.5 - p * 4, p), snap(cy - rb.h / 2 + k, p), p * 4, snap(rb.h - k * 2, p))
          g.fillRect(snap(rb.x + rb.w + k * 0.5, p), snap(cy - rb.h / 2 + k, p), p * 4, snap(rb.h - k * 2, p))
        }
        pxText(g, 'QUEST CLEAR', ri.x + ri.w / 2, ri.y + ri.h * 0.25, ri.h * 0.18, { family: RUI(f), weight: 700, color: GOLD(f), align: 'center' })
        T(text, ri.x + ri.w / 2, ri.y + ri.h * 0.64, fitSize(g, text, ri.w * 0.85, ri.h * 0.45, 900, RBODY(f)), WHITE)
      })
      if (ts > 0.6 && Math.floor(ts * 4) % 2) sparkle(g, rb.x + rb.w * hash(Math.floor(ts * 4)), rb.y, p, GOLD(f), 2)
      return
    }
    case 'w12': {
      const inner = rwin(c, b)
      const ic = Math.min(inner.h * 0.6, inner.w * 0.22)
      const glow = Math.floor(ts * 3) % 2 ? GOLD(f) : shade(GOLD(f), 0.4)
      pxPanel(g, { x: inner.x, y: inner.y + (inner.h - ic) / 2, w: ic, h: ic }, p, { fill: shade(NAVY(f), 0.15), line: glow, lw: 2, notch: 2 })
      drawPxIconC(g, 'crown', inner.x + ic / 2, inner.y + inner.h / 2, ic * 0.7, f.look.ip)
      pxText(g, '传说', inner.x + ic * 1.25, inner.y + inner.h * 0.22, Math.min(inner.h * 0.18, p * 6), { family: RUI(f), weight: 700, color: '#F0A93B' })
      T(text, inner.x + ic * 1.25, inner.y + inner.h * 0.55, fitSize(g, text, inner.w - ic * 1.4, inner.h * 0.36, 900, RBODY(f)), GOLD(f), 'left')
      for (let i = 0; i < 5; i += 1) if (ts > 0.3 + i * 0.12) drawPxIconC(g, 'star', inner.x + ic * 1.25 + i * inner.h * 0.18 + inner.h * 0.08, inner.y + inner.h * 0.84, inner.h * 0.15, f.look.ip)
      return
    }
    case 'w13': {
      const s = Math.min(b.w * 0.3, b.h * 0.4)
      const open = stepped(prog(ts, 0.2, 0.3), 3)
      chest(g, cx, b.y + b.h - s * 0.4, s, open, GOLD(f), p)
      if (open < 1) return
      g.fillStyle = 'rgba(255,230,120,0.35)'
      g.fillRect(snap(cx - s * 0.4, p), b.y, snap(s * 0.8, p), snap(b.h - s * 0.6, p))
      const fs = fitSize(g, text, b.w * 0.9, b.h * 0.32, 900, RBODY(f))
      const rise = stepped(easeOut(prog(ts, 0.5, 0.5)), 6)
      masked(g, 'wipeU', { x: b.x, y: b.y, w: b.w, h: b.h - s * 0.6 }, rise, p, () => T(text, cx, b.y + b.h * 0.35, fs, WHITE, 'center', shade(P.line, -0.3)))
      if (Math.floor(ts * 4) % 3 === 0) sparkle(g, cx + s * 0.5, b.y + b.h * 0.3, p, WHITE, 2)
      return
    }
    case 'w14': {
      const inner = rwin(c, b)
      const ic = Math.min(inner.h * 0.6, inner.w * 0.2)
      drawPxIconC(g, 'user', inner.x + ic / 2, inner.y + inner.h * 0.4, ic, f.look.ip)
      pxText(g, '村长', inner.x + ic / 2, inner.y + inner.h * 0.85, ic * 0.32, { family: RUI(f), color: GOLD(f), align: 'center' })
      const fs = fitSize(g, text, inner.w - ic * 1.4, inner.h * 0.45, 900, RBODY(f))
      T(typed(text, prog(ts, 0.1, 0.6)), inner.x + ic * 1.3, inner.y + inner.h / 2, fs, WHITE, 'left')
      if (ts > 0.8 && Math.floor(ts * 2.5) % 2 === 0) tri(g, inner.x + inner.w - p * 2, inner.y + inner.h - p * 2, p, GOLD(f))
      return
    }
  }
  // w08 LEVEL UP：金字 + 放射光 + 词（词用遮罩从中间展开，不做放大）
  g.fillStyle = shade(GOLD(f), 0.5)
  const rays = 12
  for (let i = 0; i < rays; i += 1) {
    const a = (i / rays) * Math.PI * 2 + ts * 0.4
    for (let d = Math.min(b.w, b.h) * 0.25; d < Math.max(b.w, b.h) * 0.6; d += p * 3) {
      const x = cx + Math.cos(a) * d,
        y = cy + Math.sin(a) * d * 0.6
      if (x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) g.fillRect(snap(x, p), snap(y, p), p * 2, p * 2)
    }
  }
  const tfs = Math.min(b.h * 0.22, b.w * 0.12)
  const jump = Math.floor(ts * 3) % 2 ? -p * 2 : 0
  pxText(g, 'LEVEL UP!', cx, b.y + b.h * 0.22 + jump, tfs, { family: RUI(f), weight: 700, color: GOLD(f), align: 'center', shadow: shade(P.line, -0.3), p })
  const fs = fitSize(g, text, b.w * 0.92, b.h * 0.42, 900, RBODY(f))
  masked(g, 'splitH', { x: b.x, y: b.y + b.h * 0.4, w: b.w, h: b.h * 0.5 }, prog(ts, 0.25, 0.35), p, () => T(text, cx, b.y + b.h * 0.64, fs, WHITE, 'center', P.line))
  for (let i = 0; i < 4; i += 1) if (Math.floor(ts * 4 + i * 1.7) % 3 === 0) sparkle(g, b.x + b.w * (0.1 + 0.27 * i), b.y + b.h * (0.15 + 0.6 * hash(i)), p, WHITE, 2)
}

export function rpgList(c: RCtx, b: Box, items: string[], ts: number, look: string): void {
  const { g, p, f } = c
  const P = rpal(f)
  const n = Math.max(1, items.length)
  const T = (s: string, x: number, y: number, fs: number, color: string, align: CanvasTextAlign = 'left', maxW?: number): number => pxText(g, s, x, y, fs, { family: RBODY(f), weight: 900, color, align, maxW })
  const rowsWin = (title: string, icon: string, draw: (s: string, i: number, y: number, rh: number, inner: Box) => void): void => {
    const inner = rwin(c, b, title, icon)
    const rh = Math.min(inner.h / n, c.S * 0.1)
    items.forEach((s, i) => {
      if (ts < 0.1 + i * 0.1) return
      draw(s, i, inner.y + rh * (i + 0.5), rh, inner)
    })
  }
  const sel = Math.floor(Math.max(0, ts - 0.3) / 0.8) % n
  switch (look) {
    case 'w16':
      return rowsWin('指令', 'flag', (s, i, y, rh, inner) => {
        if (i === sel && Math.floor(ts * 4) % 2 === 0) {
          g.fillStyle = WHITE
          for (let r = 0; r < 3; r += 1) g.fillRect(snap(inner.x + r * p, p), snap(y - (3 - r) * p, p), p, (3 - r) * 2 * p)
        }
        T(s, inner.x + p * 6, y, Math.min(rh * 0.55, inner.w * 0.12), i === sel ? GOLD(f) : WHITE, 'left', inner.w - p * 8)
      })
    case 'w17': {
      const cw = b.w / n
      items.forEach((s, i) => {
        const k = stepped(prog(ts, 0.1 + i * 0.15, 0.25), 4)
        if (k <= 0) return
        const ci = rwin(c, { x: b.x + i * cw + p, y: b.y + (1 - k) * p * 12, w: cw - p * 2, h: b.h })
        const av = Math.min(ci.w * 0.6, ci.h * 0.45)
        pxPanel(g, { x: ci.x + (ci.w - av) / 2, y: ci.y, w: av, h: av }, p, { fill: P.accentSoft, line: GOLD(f), notch: 1 })
        drawPxIconC(g, ICONS[i % ICONS.length]!, ci.x + ci.w / 2, ci.y + av / 2 - (i === sel ? p : 0), av * 0.7, f.look.ip)
        T(s, ci.x + ci.w / 2, ci.y + av + ci.h * 0.14, fitSize(g, s, ci.w, ci.h * 0.2, 900, RBODY(f)), WHITE, 'center')
        segBar(g, { x: ci.x, y: ci.y + ci.h - p * 3, w: ci.w, h: p * 2 }, p, 0.55 + 0.4 * hash(i * 5) + 0.03 * Math.sin(ts * 3 + i), P.accent, shade(NAVY(f), 0.25))
      })
      return
    }
    case 'w18':
      return rowsWin('商店', 'coin', (s, i, y, rh, inner) => {
        drawPxIconC(g, ICONS[i % ICONS.length]!, inner.x + rh * 0.4, y, rh * 0.6, f.look.ip)
        if (i === sel) pxPanel(g, { x: inner.x - p, y: y - rh / 2, w: inner.w + p * 2, h: rh }, p, { line: GOLD(f), notch: 0 })
        T(s, inner.x + rh * 0.9, y, Math.min(rh * 0.5, inner.w * 0.1), WHITE, 'left', inner.w * 0.55)
        drawPxIconC(g, 'coin', inner.x + inner.w - rh * 1.4, y, rh * 0.45, f.look.ip)
        T(String((i + 1) * 50), inner.x + inner.w, y, rh * 0.42, GOLD(f), 'right')
      })
    case 'w19':
      return rowsWin('任务', 'clipboard', (s, i, y, rh, inner) => {
        const bang = i === sel && Math.floor(ts * 3) % 2 === 0
        pxText(g, '!', inner.x + rh * 0.3, y - (bang ? p : 0), rh * 0.7, { family: RUI(f), weight: 700, color: i <= sel ? GOLD(f) : dimOf(f), align: 'center' })
        T(s, inner.x + rh * 0.8, y, Math.min(rh * 0.5, inner.w * 0.1), i < sel ? dimOf(f) : WHITE, 'left', inner.w * 0.65)
        pxText(g, i < sel ? '完成' : i === sel ? '进行中' : '未接', inner.x + inner.w, y, rh * 0.36, { family: RUI(f), color: i < sel ? P.accent : i === sel ? GOLD(f) : dimOf(f), align: 'right' })
      })
    case 'w20': {
      const sz = Math.min(b.w / n - p * 2, b.h * 0.7)
      const x0 = b.x + (b.w - (sz + p * 2) * n) / 2
      items.forEach((s, i) => {
        if (ts < 0.1 + i * 0.12) return
        const sb = { x: x0 + i * (sz + p * 2), y: b.y + p * 2, w: sz, h: sz }
        const si = pxPanel(g, sb, p, { fill: shade(NAVY(f), 0.1), line: GOLD(f), notch: 2, shadow: P.shadow })
        drawPxIconC(g, ICONS[i % ICONS.length]!, si.x + si.w / 2, si.y + si.h / 2, si.h * 0.6, f.look.ip)
        const cd = ((ts * 0.5 + i * 0.3) % 1.4) / 1.4
        if (cd < 1) {
          g.fillStyle = 'rgba(0,0,0,0.45)'
          g.fillRect(si.x, si.y, si.w, snap(si.h * (1 - cd), p))
        }
        T(s, sb.x + sb.w / 2, sb.y + sb.h + (b.h - sz) * 0.4, fitSize(g, s, sz * 1.05, (b.h - sz) * 0.55, 900, RBODY(f)), WHITE, 'center')
      })
      return
    }
    case 'w21':
      return rowsWin('英雄榜', 'trophy', (s, i, y, rh, inner) => {
        const medal = ['#F5B82E', '#C9CED6', '#D9A066'][i]
        pxPanel(g, { x: inner.x, y: y - rh * 0.35, w: rh * 0.7, h: rh * 0.7 }, p, { fill: medal ?? shade(NAVY(f), 0.2), line: WHITE, notch: 2 })
        pxText(g, String(i + 1), inner.x + rh * 0.35, y, rh * 0.42, { family: RUI(f), weight: 700, color: medal ? P.line : WHITE, align: 'center' })
        T(s, inner.x + rh, y, Math.min(rh * 0.5, inner.w * 0.1), i === 0 ? GOLD(f) : WHITE, 'left', inner.w * 0.55)
        segBar(g, { x: inner.x + inner.w * 0.62, y: snap(y - p, p), w: inner.w * 0.38, h: p * 2 }, p, 1 - i * 0.16, GOLD(f), shade(NAVY(f), 0.25))
      })
  }
  // w15 背包：格子 + 道具图标 + 名字，光标轮流选中
  const inner = rwin(c, b, '背包', 'cube')
  const cols = n <= 3 || inner.w > inner.h * 3 ? n : n === 4 ? 2 : 3
  const rows = Math.ceil(n / cols)
  const cw = inner.w / cols,
    ch = inner.h / rows
  items.forEach((s, i) => {
    if (prog(ts, 0.1 + i * 0.12, 0.15) <= 0) return
    const cb = { x: inner.x + (i % cols) * cw + p, y: inner.y + Math.floor(i / cols) * ch + p, w: cw - p * 2, h: ch - p * 2 }
    pxPanel(g, cb, p, { fill: shade(NAVY(f), 0.12), line: i === sel ? GOLD(f) : shade(NAVY(f), 0.4), lw: i === sel ? 2 : 1, notch: 1 })
    const ic = Math.min(cb.h * 0.5, cb.w * 0.35)
    if (cb.w > cb.h * 1.8) {
      drawPxIconC(g, ICONS[i % ICONS.length]!, cb.x + ic * 0.8, cb.y + cb.h / 2, ic, f.look.ip)
      T(s, cb.x + ic * 1.5, cb.y + cb.h / 2, fitSize(g, s, cb.w - ic * 1.8, cb.h * 0.42, 900, RBODY(f)), WHITE)
    } else {
      drawPxIconC(g, ICONS[i % ICONS.length]!, cb.x + cb.w / 2, cb.y + cb.h * 0.38, ic, f.look.ip)
      T(s, cb.x + cb.w / 2, cb.y + cb.h * 0.78, fitSize(g, s, cb.w * 0.9, cb.h * 0.24, 900, RBODY(f)), WHITE, 'center')
    }
    pxText(g, '×' + (i + 1), cb.x + cb.w - p * 2, cb.y + p * 4, Math.max(p * 3, cb.h * 0.14), { family: RUI(f), color: GOLD(f), align: 'right' })
  })
}
