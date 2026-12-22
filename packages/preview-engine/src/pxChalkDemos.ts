/** 风格15「像素黑板课」的 MG 演示：25 类都是粉笔一笔一笔画出来的板书（g01–g25） */
import { alpha, easeOut, hash, lerp, measure, prog, snap, stepped, type Box } from './pixelKit'
import type { PxScene } from './pixelScene'
import { EXTRA_KINDS, demoData, demoKind, drawPic, kvOf, numOf, typed } from './pxStyleKit'
import { CHALK_DEMOS_X, chalkDemoX } from './pxChalkDemosX'
import { BLUE, CHALKS, HBODY, PINK, WHITE, YELLOW, chalkArrow, chalkBox, chalkLine, chalkRing, chalkStar, chalkText, magnet, type HCtx } from './pxChalkChrome'

export const CHALK_DEMOS: Array<[string, string]> = [
  ['g01', '圆圈编号 + 箭头连起来'],
  ['g02', '坐标轴 + 斜线柱'],
  ['g03', '折线一笔画上去'],
  ['g04', '十格进度一格格涂满'],
  ['g05', '对错题（✓ / ✗）'],
  ['g06', '粉笔画饼图'],
  ['g07', '时间轴（刻度 + 标注）'],
  ['g08', 'T 字对照表'],
  ['g09', '粉笔漏斗'],
  ['g10', '一周课表打卡'],
  ['g11', '画个钟面'],
  ['g12', '大数字 + 双下划线'],
  ['g13', '粉笔领奖台'],
  ['g14', '放大镜画圈'],
  ['g15', '画出来的对话框'],
  ['g16', '画个播放器'],
  ['g17', '磁铁吸着前后两张图'],
  ['g18', '思维导图（中心 + 分支）'],
  ['g19', '藏宝路线（虚线 + X）'],
  ['g20', '半圆刻度表'],
  ['g21', '循环箭头圈'],
  ['g22', '画星星打分'],
  ['g23', '画个电池'],
  ['g24', '叠起来的方框'],
  ['g25', '磁铁吸着一张截图'],
  ...CHALK_DEMOS_X
]

export function chalkDemo(c: HCtx, b0: Box, s: PxScene, ts: number): void {
  const { g, p } = c
  const d = demoData(s)
  const kind = demoKind(s.demo)
  const items = d.items
  let b = b0
  if (d.title) {
    const tfs = Math.min(b.h * 0.12, c.S * 0.04)
    chalkText(c, d.title, b.x, b.y + tfs * 0.6, tfs, YELLOW, 'left', b.w)
    b = { x: b.x, y: b.y + tfs * 1.4, w: b.w, h: b.h - tfs * 1.4 }
  }
  if (EXTRA_KINDS.has(kind)) return chalkDemoX(c, b, d, kind, ts)
  const fs = Math.max(p * 4, Math.min(b.h * 0.14, b.w * 0.07))
  const K = (t0: number, dur: number): number => prog(ts, t0, dur)
  const cx = b.x + b.w / 2,
    cy = b.y + b.h / 2
  const v = (dflt: number): number => numOf(d.value, dflt)
  const rows = items.map(kvOf)
  const vals = rows.map((r, i) => (Number.isFinite(r[1]) ? r[1] : ((i + 1) / rows.length) * 100))
  const max = Math.max(1, ...vals)
  /** 停稳后隔几秒重画一次的圈 */
  const redraw = (t0: number): number => {
    const loop = Math.max(0, ts - t0)
    return loop < 0.5 ? loop / 0.5 : (loop % 3) < 0.4 ? (loop % 3) / 0.4 : 1
  }
  switch (kind) {
    case 'steps':
    case 'cycle': {
      const n = Math.max(2, Math.min(5, items.length))
      const R = Math.min((b.w / n) * 0.28, b.h * 0.22)
      const pts = Array.from({ length: n }, (_, i) =>
        kind === 'cycle' ? { x: cx + Math.cos((i / n) * Math.PI * 2 - Math.PI / 2) * b.w * 0.32, y: b.y + b.h * 0.48 + Math.sin((i / n) * Math.PI * 2 - Math.PI / 2) * b.h * 0.32 } : { x: b.x + b.w * ((i + 0.5) / n), y: b.y + b.h * 0.42 }
      )
      const hot = Math.floor(Math.max(0, ts - 0.2 - n * 0.6) / 0.8) % n
      pts.forEach((pt, i) => {
        const t0 = 0.2 + i * 0.6
        chalkRing(c, pt.x, pt.y, R, R, i === hot && ts > 0.2 + n * 0.6 ? YELLOW : WHITE, K(t0, 0.3))
        if (ts > t0 + 0.3) chalkText(c, String(i + 1), pt.x, pt.y, R, YELLOW, 'center')
        if (ts > t0 + 0.3) chalkText(c, items[i] ?? '', pt.x, pt.y + R + fs * (kind === 'cycle' ? 0.7 : 1), Math.min(fs, (b.w / n) * 0.22), WHITE, 'center', b.w / n)
        const nx = kind === 'cycle' ? pts[(i + 1) % n]! : pts[i + 1]
        if (nx) {
          const a = Math.atan2(nx.y - pt.y, nx.x - pt.x)
          chalkArrow(c, pt.x + Math.cos(a) * (R + p * 2), pt.y + Math.sin(a) * (R + p * 2), nx.x - Math.cos(a) * (R + p * 3), nx.y - Math.sin(a) * (R + p * 3), PINK, K(t0 + 0.35, 0.25))
        }
      })
      return
    }
    case 'bars':
    case 'growth':
    case 'podium': {
      const ax = { x: b.x + fs, y: b.y + p * 2, w: b.w - fs * 1.5, h: b.h - fs * 1.8 }
      const n = Math.max(1, rows.length)
      if (kind === 'podium') {
        const ord = [1, 0, 2].filter((k) => k < n)
        const cw = b.w / ord.length
        ord.forEach((k, j) => {
          const h = b.h * (k === 0 ? 0.5 : k === 1 ? 0.38 : 0.28)
          const bx = { x: b.x + j * cw + p * 3, y: b.y + b.h - h, w: cw - p * 6, h }
          chalkBox(c, bx, WHITE, K(0.2 + j * 0.3, 0.4))
          if (ts > 0.6 + j * 0.3) {
            chalkText(c, String(k + 1), bx.x + bx.w / 2, bx.y + Math.min(h * 0.4, fs * 1.2), fs * 1.2, YELLOW, 'center')
            chalkText(c, rows[k]?.[0] ?? '', bx.x + bx.w / 2, bx.y - fs * 0.8, fs, k === 0 ? YELLOW : WHITE, 'center', cw)
          }
          if (k === 0 && ts > 1.2) chalkStar(c, bx.x + bx.w / 2, bx.y - fs * 2.2, fs * 0.5, YELLOW, redraw(1.2))
        })
        return
      }
      chalkArrow(c, ax.x, ax.y + ax.h, ax.x, ax.y, WHITE, K(0.1, 0.25))
      chalkArrow(c, ax.x, ax.y + ax.h, ax.x + ax.w, ax.y + ax.h, WHITE, K(0.1, 0.25))
      if (kind === 'growth') {
        const pts = vals.map((vv, i) => ({ x: ax.x + (ax.w * (i + 0.5)) / n, y: ax.y + ax.h * (1 - (vv / max) * 0.9) }))
        const k = K(0.4, 1.2) * (n - 1)
        for (let i = 0; i < n - 1 && i <= k; i += 1) chalkLine(c, pts[i]!.x, pts[i]!.y, pts[i + 1]!.x, pts[i + 1]!.y, YELLOW, Math.min(1, k - i))
        pts.forEach((pt, i) => {
          if (i > k + 0.01) return
          chalkRing(c, pt.x, pt.y, p * 2, p * 2, PINK)
          chalkText(c, rows[i]?.[0] ?? '', pt.x, ax.y + ax.h + fs * 0.8, fs * 0.8, WHITE, 'center', ax.w / n)
        })
        if (k >= n - 1) chalkArrow(c, pts[n - 1]!.x, pts[n - 1]!.y, pts[n - 1]!.x + fs, pts[n - 1]!.y - fs, PINK, redraw(1.6))
        return
      }
      rows.forEach(([name, val], i) => {
        const k = stepped(easeOut(K(0.4 + i * 0.25, 0.5)), 8)
        const bw = (ax.w / n) * 0.5
        const x = ax.x + (ax.w / n) * (i + 0.25)
        const h = ax.h * 0.9 * (vals[i]! / max) * k
        const col = CHALKS[(i + 1) % 4]!
        chalkBox(c, { x, y: ax.y + ax.h - h, w: bw, h }, col)
        for (let q = 0; q < h; q += p * 3) chalkLine(c, x, ax.y + ax.h - q, x + Math.min(bw, q * 0.6 + p), ax.y + ax.h - q - Math.min(bw, q * 0.6 + p) * 0.8, alpha(col, 0.6))
        if (ts > 0.3 + i * 0.25) chalkText(c, name, x + bw / 2, ax.y + ax.h + fs * 0.8, fs * 0.8, WHITE, 'center', ax.w / n)
        if (k >= 1 && Number.isFinite(val)) chalkText(c, String(val), x + bw / 2, ax.y + ax.h - h - fs * 0.6, fs * 0.8, col, 'center')
      })
      return
    }
    case 'segbar':
    case 'battery':
    case 'gauge': {
      const target = Math.min(1, v(kind === 'battery' ? 75 : kind === 'gauge' ? 80 : 72) / 100)
      const k = easeOut(K(0.4, 1.2)) * target
      if (kind === 'segbar') {
        const cells = 10
        const cw = b.w / cells
        for (let i = 0; i < cells; i += 1) {
          const cb = { x: b.x + i * cw + p, y: cy - b.h * 0.15, w: cw - p * 2, h: b.h * 0.3 }
          chalkBox(c, cb, WHITE, K(0.05 + i * 0.03, 0.2))
          if (i < Math.round(k * cells)) for (let q = p; q < cb.w; q += p * 2) chalkLine(c, cb.x + q, cb.y + cb.h, cb.x + q, cb.y, YELLOW)
        }
        chalkText(c, `${Math.round(k * 100)}%  ${d.a ?? ''}`, cx, b.y + b.h * 0.85, fs * 1.2, YELLOW, 'center')
        return
      }
      if (kind === 'battery') {
        const bb = { x: b.x + b.w * 0.1, y: cy - b.h * 0.22, w: b.w * 0.5, h: b.h * 0.44 }
        chalkBox(c, bb, WHITE, K(0.1, 0.4))
        chalkBox(c, { x: bb.x + bb.w, y: cy - bb.h * 0.18, w: p * 3, h: bb.h * 0.36 }, WHITE, K(0.4, 0.1))
        const cells = 5
        for (let i = 0; i < Math.round(k * cells); i += 1) {
          const x0 = bb.x + p * 3 + ((bb.w - p * 6) * i) / cells
          for (let q = 0; q < (bb.w - p * 6) / cells - p * 2; q += p * 2) chalkLine(c, x0 + q, bb.y + p * 3, x0 + q, bb.y + bb.h - p * 3, i === Math.round(k * cells) - 1 && Math.floor(ts * 2) % 2 ? WHITE : YELLOW)
        }
        chalkText(c, Math.round(k * 100) + '%', b.x + b.w * 0.8, cy - fs * 0.3, fs * 1.5, YELLOW, 'center')
        chalkText(c, d.a || '电量', b.x + b.w * 0.8, cy + fs * 1.1, fs * 0.8, WHITE, 'center')
        return
      }
      const r = Math.min(b.w * 0.35, b.h * 0.6)
      const ox = cx,
        oy = b.y + b.h * 0.85
      for (let i = 0; i < 40 * K(0.1, 0.4); i += 1) {
        const a = Math.PI + (Math.PI * i) / 40
        g.fillStyle = WHITE
        g.fillRect(snap(ox + Math.cos(a) * r, p), snap(oy + Math.sin(a) * r, p), p, p)
      }
      const a = Math.PI + Math.PI * k + Math.sin(ts * 4) * 0.03
      chalkLine(c, ox, oy, ox + Math.cos(a) * r * 0.85, oy + Math.sin(a) * r * 0.85, PINK)
      chalkText(c, String(Math.round(k * 100)), ox, oy - r * 0.35, fs * 1.3, YELLOW, 'center')
      return
    }
    case 'check':
    case 'files': {
      const n = Math.max(1, Math.min(5, items.length))
      const rh = b.h / n
      items.slice(0, n).forEach((t, i) => {
        const t0 = 0.2 + i * 0.45
        if (ts < t0) return
        const y = b.y + rh * (i + 0.5)
        const sz = Math.min(rh * 0.5, fs * 1.2)
        if (kind === 'files') {
          chalkBox(c, { x: b.x + i * p * 4, y: y - rh * 0.4, w: b.w * 0.75, h: rh * 0.8 }, CHALKS[i % 4]!, K(t0, 0.3))
          chalkText(c, t, b.x + i * p * 4 + p * 3, y, sz, WHITE, 'left', b.w * 0.7)
          return
        }
        const ok = i % 4 !== 2
        chalkText(c, t, b.x, y, sz, WHITE, 'left', b.w * 0.75)
        if (ts > t0 + 0.3) chalkText(c, ok ? '✓' : '✗', b.x + b.w - sz, y, sz * 1.2, ok ? YELLOW : PINK, 'center')
      })
      return
    }
    case 'ring': {
      const k = easeOut(K(0.3, 1.2)) * Math.min(1, v(68) / 100)
      const r = Math.min(b.w * 0.25, b.h * 0.42)
      const ox = b.x + b.w * 0.3
      chalkRing(c, ox, cy, r, r, WHITE, K(0.1, 0.4))
      for (let a = 0; a < k; a += 0.02) {
        const ang = a * Math.PI * 2 - Math.PI / 2
        chalkLine(c, ox, cy, ox + Math.cos(ang) * r * 0.95, cy + Math.sin(ang) * r * 0.95, alpha(YELLOW, 0.7))
      }
      chalkLine(c, ox, cy, ox, cy - r, WHITE)
      chalkText(c, Math.round(k * 100) + '%', b.x + b.w * 0.72, cy - fs * 0.4, fs * 1.5, YELLOW, 'center')
      chalkText(c, d.a || '占比', b.x + b.w * 0.72, cy + fs * 1.1, fs * 0.9, WHITE, 'center')
      return
    }
    case 'time':
    case 'route': {
      const n = Math.max(2, Math.min(6, items.length))
      if (kind === 'route') {
        const pts = Array.from({ length: n }, (_, i) => ({ x: b.x + b.w * ((i + 0.5) / n), y: b.y + b.h * (0.25 + 0.45 * hash(i * 5 + 2)) }))
        const k = K(0.2, 1.4) * (n - 1)
        for (let i = 0; i < n - 1 && i <= k; i += 1) {
          const e = Math.min(1, k - i)
          for (let q = 0; q < e; q += 0.1) chalkLine(c, lerp(pts[i]!.x, pts[i + 1]!.x, q), lerp(pts[i]!.y, pts[i + 1]!.y, q), lerp(pts[i]!.x, pts[i + 1]!.x, q + 0.05), lerp(pts[i]!.y, pts[i + 1]!.y, q + 0.05), WHITE)
        }
        pts.forEach((pt, i) => {
          if (i > k + 0.01) return
          chalkText(c, items[i] ?? '', pt.x, pt.y - fs * 0.9, Math.min(fs, (b.w / n) * 0.2), i === n - 1 ? YELLOW : WHITE, 'center', b.w / n)
        })
        if (k >= n - 1) {
          const e = pts[n - 1]!
          const q = p * 4
          chalkLine(c, e.x - q, e.y - q, e.x + q, e.y + q, PINK, redraw(1.6))
          chalkLine(c, e.x - q, e.y + q, e.x + q, e.y - q, PINK, redraw(1.6))
        }
        return
      }
      const y = cy
      chalkArrow(c, b.x, y, b.x + b.w, y, WHITE, K(0.1, 0.5))
      items.slice(0, n).forEach((t, i) => {
        const t0 = 0.5 + i * 0.3
        if (ts < t0) return
        const x = b.x + b.w * ((i + 0.5) / n)
        chalkLine(c, x, y - p * 3, x, y + p * 3, YELLOW)
        chalkText(c, t, x, i % 2 ? y + fs * 1.2 : y - fs * 1.1, Math.min(fs, (b.w / n) * 0.22), i % 2 ? BLUE : WHITE, 'center', b.w / n)
      })
      return
    }
    case 'versus': {
      const mx = cx
      chalkLine(c, b.x, b.y + fs * 1.5, b.x + b.w, b.y + fs * 1.5, WHITE, K(0.1, 0.3))
      chalkLine(c, mx, b.y + p, mx, b.y + b.h, WHITE, K(0.3, 0.3))
      chalkText(c, d.a || '以前', b.x + b.w * 0.25, b.y + fs * 0.7, fs, PINK, 'center')
      chalkText(c, d.b || '现在', b.x + b.w * 0.75, b.y + fs * 0.7, fs, YELLOW, 'center')
      const half = Math.ceil(items.length / 2)
      const L = items.length > 2 ? items.slice(0, half) : [items[0] ?? '']
      const R = items.length > 2 ? items.slice(half) : [items[1] ?? '']
        ;[L, R].forEach((col, j) => {
          const rh = (b.h - fs * 2) / Math.max(1, col.length)
          col.forEach((t, i) => {
            const t0 = 0.6 + j * 0.5 + i * 0.3
            if (ts < t0) return
            chalkText(c, typed(t, prog(ts, t0, 0.3)), b.x + b.w * (j ? 0.75 : 0.25), b.y + fs * 2 + rh * (i + 0.5), Math.min(fs * 1.2, rh * 0.5), WHITE, 'center', b.w * 0.45)
          })
        })
      return
    }
    case 'funnel': {
      const n = Math.max(2, Math.min(5, items.length))
      const rh = b.h / n
      items.slice(0, n).forEach((t, i) => {
        const t0 = 0.2 + i * 0.3
        const w0 = b.w * (1 - (i / n) * 0.6),
          w1 = b.w * (1 - ((i + 1) / n) * 0.6)
        const y = b.y + i * rh
        chalkLine(c, cx - w0 / 2, y, cx + w0 / 2, y, WHITE, K(t0, 0.2))
        chalkLine(c, cx - w0 / 2, y, cx - w1 / 2, y + rh, WHITE, K(t0, 0.2))
        chalkLine(c, cx + w0 / 2, y, cx + w1 / 2, y + rh, WHITE, K(t0, 0.2))
        if (ts > t0 + 0.2) chalkText(c, t, cx, y + rh / 2, Math.min(rh * 0.5, fs), CHALKS[i % 4]!, 'center', w1)
      })
      const dy = b.y + ((ts * 0.5) % 1) * b.h
      g.fillStyle = YELLOW
      g.fillRect(snap(cx - p, p), snap(dy, p), p * 2, p * 2)
      return
    }
    case 'calendar': {
      const days = ['一', '二', '三', '四', '五', '六', '日']
      const cw = b.w / 7
      const total = Math.round(v(21))
      const k = Math.floor(easeOut(K(0.3, 1.4)) * Math.min(total, 21))
      days.forEach((dd, i) => chalkText(c, dd, b.x + cw * (i + 0.5), b.y + fs * 0.6, fs * 0.8, BLUE, 'center'))
      chalkLine(c, b.x, b.y + fs * 1.3, b.x + b.w, b.y + fs * 1.3, WHITE, K(0.1, 0.3))
      const rh = (b.h - fs * 1.5) / 3
      for (let i = 0; i < 21; i += 1) {
        const x = b.x + cw * ((i % 7) + 0.5),
          y = b.y + fs * 1.5 + rh * (Math.floor(i / 7) + 0.5)
        if (i < k) chalkText(c, '✓', x, y, Math.min(rh, cw) * 0.6, i === k - 1 && Math.floor(ts * 2) % 2 ? PINK : YELLOW, 'center')
        else chalkText(c, '·', x, y, Math.min(rh, cw) * 0.5, alpha(WHITE, 0.5), 'center')
      }
      return
    }
    case 'clock': {
      const r = Math.min(b.w * 0.22, b.h * 0.42)
      const ox = b.x + b.w * 0.3
      chalkRing(c, ox, cy, r, r, WHITE, K(0.1, 0.5))
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * Math.PI * 2
        chalkLine(c, ox + Math.cos(a) * r * 0.85, cy + Math.sin(a) * r * 0.85, ox + Math.cos(a) * r, cy + Math.sin(a) * r, WHITE, K(0.5, 0.2))
      }
      const a = -Math.PI / 2 + ((ts * 0.3) % 1) * Math.PI * 2
      chalkLine(c, ox, cy, ox + Math.cos(a) * r * 0.75, cy + Math.sin(a) * r * 0.75, PINK, K(0.7, 0.2))
      chalkLine(c, ox, cy, ox, cy - r * 0.5, YELLOW, K(0.7, 0.2))
      chalkText(c, `${v(3)}`, b.x + b.w * 0.72, cy - fs * 0.4, fs * 1.8, YELLOW, 'center')
      chalkText(c, d.a || '分钟', b.x + b.w * 0.72, cy + fs * 1.1, fs, WHITE, 'center')
      return
    }
    case 'counter': {
      const target = v(12800)
      const k = easeOut(K(0.2, 1.2))
      const num = Math.round(target * k).toLocaleString('en-US')
      const big = Math.min(b.h * 0.5, (b.w * 0.8) / Math.max(1, num.length * 0.6))
      const w = chalkText(c, num, cx, b.y + b.h * 0.45, big, YELLOW, 'center')
      chalkLine(c, cx - w / 2, b.y + b.h * 0.45 + big * 0.62, cx + w / 2, b.y + b.h * 0.45 + big * 0.62, WHITE, K(1.3, 0.3))
      chalkLine(c, cx - w / 2, b.y + b.h * 0.45 + big * 0.62 + p * 3, cx + w / 2, b.y + b.h * 0.45 + big * 0.62 + p * 3, WHITE, K(1.5, 0.3))
      if (d.a) chalkText(c, d.a, cx, b.y + b.h * 0.88, fs, WHITE, 'center', b.w)
      return
    }
    case 'chat': {
      const n = Math.min(3, items.length)
      const rh = b.h / Math.max(1, n)
      items.slice(0, n).forEach((t, i) => {
        const t0 = 0.2 + i * 0.7
        if (ts < t0) return
        const right = i % 2 === 1
        const sz = Math.min(rh * 0.34, fs)
        const tw = Math.min(b.w * 0.75, measure(g, t, sz, 900, HBODY(c.f)) + sz * 1.4)
        const bx = { x: right ? b.x + b.w - tw : b.x, y: b.y + i * rh + rh * 0.12, w: tw, h: rh * 0.62 }
        chalkBox(c, bx, right ? YELLOW : WHITE, K(t0, 0.3))
        chalkLine(c, bx.x + (right ? bx.w - sz : sz), bx.y + bx.h, bx.x + (right ? bx.w - sz * 0.5 : sz * 0.5), bx.y + bx.h + p * 4, right ? YELLOW : WHITE, K(t0 + 0.3, 0.1))
        if (ts > t0 + 0.3) chalkText(c, t, bx.x + bx.w / 2, bx.y + bx.h / 2, sz, WHITE, 'center', bx.w * 0.9)
      })
      return
    }
    case 'search': {
      const q = d.a || items[0] || ''
      const R = Math.min(b.h * 0.3, b.w * 0.18)
      const mx = b.x + b.w * 0.35
      chalkRing(c, mx, cy, R, R, WHITE, K(0.1, 0.5))
      chalkLine(c, mx + R * 0.7, cy + R * 0.7, mx + R * 1.5, cy + R * 1.5, WHITE, K(0.6, 0.2))
      chalkText(c, typed(q, K(0.7, 0.4)), mx, cy, Math.min(fs * 1.2, R * 0.55), YELLOW, 'center', R * 1.8)
      const hot = Math.floor(Math.max(0, ts - 2) / 0.8) % Math.max(1, Math.min(3, items.length - 1))
      items.slice(1, 4).forEach((t, i) => {
        if (ts < 1.2 + i * 0.25) return
        chalkText(c, (i === hot && ts > 2 ? '→ ' : '· ') + t, b.x + b.w * 0.62, b.y + b.h * (0.2 + i * 0.25), fs * 0.9, i === hot && ts > 2 ? YELLOW : WHITE, 'left', b.w * 0.38)
      })
      return
    }
    case 'tree': {
      const root = d.a || '核心'
      const kids = items.slice(0, 5)
      const rw = Math.min(b.w * 0.2, measure(g, root, fs * 1.1, 900, HBODY(c.f)) * 0.6 + p * 4)
      chalkRing(c, cx, cy, rw, fs, YELLOW, redraw(0.1))
      chalkText(c, root, cx, cy, fs * 1.1, YELLOW, 'center', rw * 1.8)
      kids.forEach((t, i) => {
        const a = (i / kids.length) * Math.PI * 2 - Math.PI / 2 + 0.3
        const ex = cx + Math.cos(a) * b.w * 0.36,
          ey = cy + Math.sin(a) * b.h * 0.36
        const t0 = 0.5 + i * 0.3
        chalkLine(c, cx + Math.cos(a) * rw, cy + Math.sin(a) * fs, ex - Math.cos(a) * fs, ey - Math.sin(a) * fs * 0.5, WHITE, K(t0, 0.2))
        if (ts > t0 + 0.2) chalkText(c, t, ex, ey, Math.min(fs * 0.9, b.w * 0.07), CHALKS[i % 3 === 0 ? 0 : i % 3 === 1 ? 3 : 2]!, 'center', b.w * 0.28)
      })
      return
    }
    case 'video':
    case 'slider':
    case 'player': {
      if (kind === 'video') {
        const sb = { x: b.x + b.w * 0.1, y: b.y + b.h * 0.08, w: b.w * 0.8, h: b.h * 0.7 }
        chalkBox(c, sb, WHITE, K(0.1, 0.5))
        const k = K(0.6, 0.3)
        const s2 = Math.min(sb.w, sb.h) * 0.22
        const px = sb.x + sb.w / 2,
          py = sb.y + sb.h / 2
        chalkLine(c, px - s2 * 0.5, py - s2, px - s2 * 0.5, py + s2, YELLOW, k)
        chalkLine(c, px - s2 * 0.5, py - s2, px + s2, py, YELLOW, k)
        chalkLine(c, px - s2 * 0.5, py + s2, px + s2, py, YELLOW, k)
        const ly = sb.y + sb.h + p * 4
        chalkLine(c, sb.x, ly, sb.x + sb.w, ly, alpha(WHITE, 0.6), K(0.9, 0.3))
        chalkLine(c, sb.x, ly, sb.x + sb.w * ((ts * 0.15) % 1), ly, PINK, K(0.9, 0.3))
        if (items[0]) chalkText(c, items.join(' · '), px, ly + fs, fs * 0.9, WHITE, 'center', sb.w)
        return
      }
      const two = kind === 'slider'
      const n = two ? 2 : 1
      const cw = (b.w - p * 6 * (n - 1)) / n
      for (let i = 0; i < n; i += 1) {
        if (ts < 0.1 + i * 0.3) continue
        const pb = { x: b.x + i * (cw + p * 6), y: b.y + p * 4, w: cw, h: b.h - fs * 1.6 - p * 4 }
        g.fillStyle = '#FFFFFF'
        g.fillRect(snap(pb.x, p), snap(pb.y, p), snap(pb.w, p), snap(pb.h, p))
        const ph = { x: pb.x + p * 2, y: pb.y + p * 2, w: pb.w - p * 4, h: pb.h - p * 4 }
        g.save()
        if (two && !i) g.filter = 'grayscale(1) brightness(0.85)'
        drawPic(c.g, c.f, ph, s.pics?.[0] ?? 0, ts, () => {
          g.fillStyle = '#556'
          g.fillRect(ph.x, ph.y, ph.w, ph.h)
        })
        g.restore()
        magnet(c, pb.x + pb.w / 2, pb.y, ['#E2574C', '#4FA3E0'][i]!)
        if (two) chalkText(c, i ? d.b || '改之后' : d.a || '改之前', pb.x + pb.w / 2, b.y + b.h - fs * 0.6, fs, i ? YELLOW : PINK, 'center')
        else {
          if (d.a) chalkText(c, d.a, pb.x + pb.w / 2, b.y + b.h - fs * 0.6, fs, YELLOW, 'center', pb.w)
          chalkRing(c, ph.x + ph.w * 0.7, ph.y + ph.h * 0.4, ph.w * 0.15, ph.h * 0.18, PINK, redraw(0.6), p * 0.5)
        }
      }
      if (two && ts > 0.7) chalkArrow(c, b.x + cw - p * 2, cy, b.x + cw + p * 8, cy, YELLOW, K(0.7, 0.2))
      return
    }
    case 'rate': {
      const val = v(4)
      for (let i = 0; i < 5; i += 1) chalkStar(c, b.x + b.w * ((i + 0.5) / 5), b.y + b.h * 0.42, Math.min(b.w / 12, b.h * 0.22), i < Math.round(val) ? YELLOW : alpha(WHITE, 0.5), K(0.2 + i * 0.25, 0.25))
      chalkText(c, `${val} 分  ${d.a ?? ''}`, cx, b.y + b.h * 0.82, fs * 1.1, WHITE, 'center', b.w)
      return
    }
  }
}
