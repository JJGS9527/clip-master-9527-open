/** 风格12「像素窗口台」的专属零件 g26–g37（TED-Ed《好的引言的力量》字幕稿）：都画成软件窗口里的界面 */
import { drawPxIconC } from './pixelIcons'
import { easeOut, fitSize as fitK, lerp, prog, pxLine, pxPanel, pxText, shade, snap, sparkle, stepped, type Box } from './pixelKit'
import type { PxDemoData } from './pixelDemos'
import { handBones, orderOf, pairOf, splitAt, typed, vennOf } from './pxStyleKit'
import { DBODY, SEL, SEL_LINE, button, cursor, dpal, type DCtx } from './pxDesktopChrome'

export const DESK_DEMOS_X: Array<[string, string]> = [
  ['g26', '文档阅读器：第一句被选中 + 批注'],
  ['g27', '书架软件：抽出一本、翻开第一句'],
  ['g28', '绘图软件画三个圆的交集'],
  ['g29', '文档大纲视图逐段填满'],
  ['g30', '文件列表拖动排序'],
  ['g31', '方块从下往上搭起来'],
  ['g32', '问答窗口冒出问题'],
  ['g33', '查找高亮（第 n / 共 n 处）'],
  ['g34', '公式编辑器：A 象征 B'],
  ['g35', '修订模式（删除线 + 版本号）'],
  ['g36', '两栏清单：避免 ✗ / 可以 ✓'],
  ['g37', '骨骼查看器：27 块骨头逐个亮起']
]
export const DESK_TITLES_X: Record<string, [string, string]> = {
  hook: ['阅读器 - 开头.txt', 'book'], books: ['书架', 'book'], venn: ['画图', 'pencil'], outline: ['大纲视图', 'list'], reorder: ['排序', 'folder'], foundation: ['搭建', 'layers'],
  questions: ['提问', 'chat'], pattern: ['查找', 'search'], symbol: ['公式', 'pencil'], revise: ['修订', 'clipboard'], dodont: ['清单', 'clipboard'], hand: ['骨骼查看器', 'search']
}
const fitSize = (g: CanvasRenderingContext2D, s: string, w: number, h: number, wt: number | string, fam: string): number => fitK(g, s, w, h, wt, fam, 0.05)

export function deskDemoX(c: DCtx, inner: Box, d: PxDemoData & { items: string[] }, kind: string, ts: number): void {
  const { g, p, f } = c
  const P = dpal(f)
  const items = d.items
  const fs = Math.max(p * 3, Math.min(inner.h * 0.13, inner.w * 0.065))
  const T = (t: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', maxW?: number, w = 800): number => pxText(g, t, x, y, size, { family: DBODY(f), weight: w, color, align, maxW })
  const fit = (s: string, w: number, h: number): number => fitSize(g, s, w, h, 800, DBODY(f))
  const row = (b: Box, on: boolean): Box => pxPanel(g, b, p, { fill: on ? '#DCE8FB' : '#FFFFFF', line: on ? SEL_LINE : shade(P.panel, -0.25), notch: 0 })
  const cx = inner.x + inner.w / 2,
    cy = inner.y + inner.h / 2
  switch (kind) {
    case 'hook': {
      const page = { x: inner.x, y: inner.y, w: inner.w * 0.6, h: inner.h }
      const rows = 6
      const rh = page.h / (rows + 0.5)
      for (let i = 0; i < rows; i += 1) {
        const y = page.y + rh * (i + 0.7)
        const w = page.w * (i === rows - 1 ? 0.5 : 0.92)
        if (i === 0) {
          const k = stepped(easeOut(prog(ts, 0.2, 0.7)), 8)
          g.fillStyle = SEL
          g.fillRect(snap(page.x, p), snap(y - rh * 0.35, p), snap(w * k, p), snap(rh * 0.7, p))
          if (k < 1) cursor(g, page.x + w * k, y, p)
          T(d.a || '第一句', page.x + p, y, Math.min(rh * 0.5, fs), P.ink, 'left', w, 900)
        } else {
          g.fillStyle = shade(P.mute, 0.4)
          g.fillRect(snap(page.x, p), snap(y, p), snap(w, p), p * 2)
        }
      }
      const rx = inner.x + inner.w * 0.64,
        rw = inner.w * 0.36
      const rrh = inner.h / Math.max(1, items.length)
      items.forEach((s, i) => {
        if (prog(ts, 0.8 + i * 0.35, 0.2) <= 0) return
        const bb = pxPanel(g, { x: rx, y: inner.y + i * rrh + p, w: rw, h: rrh - p * 2 }, p, { fill: '#FFF6C9', line: '#D9B44A', notch: 0 })
        T(s, bb.x + p * 2, bb.y + bb.h / 2, fit(s, bb.w * 0.9, bb.h * 0.5), P.ink)
        pxLine(g, page.x + page.w * 0.5, page.y + rh * 0.7, bb.x, bb.y + bb.h / 2, p, '#D9B44A')
      })
      return
    }
    case 'books': {
      const n = Math.max(1, Math.min(4, items.length))
      const cur = Math.floor(Math.max(0, ts - 0.3) / 1.6) % n
      const listW = inner.w * 0.36
      items.slice(0, n).forEach((s, i) => {
        const [name] = pairOf(s)
        const rb = row({ x: inner.x, y: inner.y + i * (inner.h / n) + p, w: listW, h: inner.h / n - p * 2 }, i === cur)
        drawPxIconC(g, 'book', rb.x + rb.h * 0.5, rb.y + rb.h / 2, rb.h * 0.6, f.look.ip)
        T(name, rb.x + rb.h, rb.y + rb.h / 2, fit(name, rb.w - rb.h * 1.2, rb.h * 0.5), P.ink)
      })
      const [name, first] = pairOf(items[cur] ?? '')
      const ob = pxPanel(g, { x: inner.x + listW + p * 3, y: inner.y, w: inner.w - listW - p * 3, h: inner.h }, p, { fill: '#FBF7EC', line: shade(P.panel, -0.3), notch: 0 })
      T('《' + name + '》 第 1 页', ob.x + p * 2, ob.y + fs * 0.8, fs * 0.8, P.mute)
      const shown = typed(first || name, prog(ts - cur * 1.6, 0.4, 0.8))
      const per = Math.max(4, Math.floor(ob.w / (fs * 1.05)))
      for (let i = 0; i * per < shown.length && i < 4; i += 1) T(shown.slice(i * per, i * per + per), ob.x + p * 2, ob.y + fs * (2.2 + i * 1.4), fs, P.ink)
      return
    }
    case 'venn': {
      const { r, c: cs } = vennOf(inner)
      const cols = ['#E2574C', '#4FA3E0', P.accent]
      cs.forEach((o, i) => {
        const k = prog(ts, 0.15 + i * 0.35, 0.4)
        const n = Math.round((Math.PI * 2 * r) / p)
        g.fillStyle = cols[i]!
        for (let s = 0; s < n * k; s += 1) {
          const a = (s / n) * Math.PI * 2 - Math.PI / 2
          g.fillRect(snap(o.x + Math.cos(a) * r, p), snap(o.y + Math.sin(a) * r, p), p * 2, p * 2)
        }
        if (k < 1 && k > 0) cursor(g, o.x + Math.cos(k * Math.PI * 2 - Math.PI / 2) * r, o.y + Math.sin(k * Math.PI * 2 - Math.PI / 2) * r, p)
        if (k >= 1) T(items[i] ?? '', o.x + (o.x - cx) * 0.6, o.y + (o.y - cy - r * 0.12) * 0.6, Math.min(fs * 1.2, r * 0.4), cols[i]!, 'center', r * 1.1, 900)
      })
      if (ts > 1.4) {
        const lb = { x: cx - r * 0.5, y: cy + r * 0.12 - fs * 0.8, w: r, h: fs * 1.6 }
        const li = pxPanel(g, lb, p, { fill: Math.floor(ts * 2) % 2 ? P.accent2 : shade(P.accent2, 0.3), line: P.line, notch: 1 })
        T(d.a || '交集', li.x + li.w / 2, li.y + li.h / 2, fit(d.a || '交集', li.w * 0.9, li.h * 0.6), P.ink, 'center', undefined, 900)
      }
      return
    }
    case 'outline':
    case 'foundation': {
      const n = Math.max(1, Math.min(5, items.length))
      const rh = inner.h / n
      const hot = Math.floor(Math.max(0, ts - n * 0.4) / 0.9) % n
      if (kind === 'outline') {
        const nav = { x: inner.x, y: inner.y, w: inner.w * 0.34, h: inner.h }
        g.fillStyle = shade(P.panel, -0.05)
        g.fillRect(nav.x, nav.y, nav.w, nav.h)
        items.slice(0, n).forEach((s, i) => {
          if (prog(ts, 0.15 + i * 0.35, 0.2) <= 0) return
          const rb = row({ x: nav.x + p, y: nav.y + i * rh + p, w: nav.w - p * 2, h: rh - p * 2 }, i === hot)
          T(`${i + 1}. ${s}`, rb.x + p * 2, rb.y + rb.h / 2, fit(`${i + 1}. ${s}`, rb.w * 0.9, rb.h * 0.5), P.ink)
          const lw = (inner.w - nav.w - p * 6) * Math.min(1, Math.max(0, (ts - 0.3 - i * 0.35) / 0.6))
          for (let j = 0; j < 2; j += 1) {
            g.fillStyle = i === hot ? P.accent : shade(P.mute, 0.35)
            g.fillRect(snap(nav.x + nav.w + p * 4, p), snap(inner.y + i * rh + rh * (0.35 + j * 0.3), p), snap(lw * (1 - j * 0.35), p), p * 2)
          }
        })
        return
      }
      items.slice(0, n).forEach((s, i) => {
        const k = stepped(prog(ts, 0.15 + i * 0.4, 0.35), 5)
        if (k <= 0) return
        const w = inner.w * (0.9 - i * 0.15)
        const y = inner.y + (n - 1 - i) * rh + snap((1 - k) * -rh * (n - i), p)
        const bb = pxPanel(g, { x: cx - w / 2, y: Math.max(inner.y, y) + p, w, h: rh - p * 2 }, p, { fill: [P.accent, '#4FA3E0', P.accent2, '#E2574C'][i % 4]!, line: P.line, notch: 0, hi: '#FFFFFF' })
        T(s, bb.x + bb.w / 2, bb.y + bb.h / 2, fit(s, bb.w * 0.8, bb.h * 0.55), '#FFFFFF', 'center', undefined, 900)
      })
      return
    }
    case 'reorder': {
      const n = Math.max(2, Math.min(5, items.length))
      const ord = orderOf(d.value, n)
      const k = stepped(easeOut(prog(ts, 1.2, 0.8)), 8)
      const head = snap(Math.min(inner.h * 0.16, p * 8), p)
      g.fillStyle = shade(P.panel, -0.05)
      g.fillRect(inner.x, inner.y, inner.w, head)
      T(k < 0.5 ? `按「${d.a || '原来'}」排` : `按「${d.b || '新顺序'}」排 ▼`, inner.x + p * 2, inner.y + head / 2, head * 0.6, P.mute)
      const rh = (inner.h - head - p) / n
      for (let i = 0; i < n; i += 1) {
        const to = ord.indexOf(i)
        const y = inner.y + head + p + lerp(i, to, k) * rh
        const moving = to !== i && k > 0 && k < 1
        const rb = row({ x: inner.x + (moving ? p * 6 : 0), y, w: inner.w - (moving ? p * 6 : 0), h: rh - p }, moving)
        drawPxIconC(g, 'clipboard', rb.x + rb.h * 0.5, rb.y + rb.h / 2, rb.h * 0.6, f.look.ip)
        T(items[i] ?? '', rb.x + rb.h, rb.y + rb.h / 2, fit(items[i] ?? '', rb.w * 0.6, rb.h * 0.5), P.ink)
        if (moving) cursor(g, rb.x + rb.w * 0.3, rb.y + rb.h / 2, p)
      }
      return
    }
    case 'questions': {
      const head = { x: inner.x, y: inner.y, w: inner.w, h: Math.min(inner.h * 0.2, p * 12) }
      pxPanel(g, head, p, { fill: P.accentSoft, line: P.line, notch: 1 })
      drawPxIconC(g, 'user', head.x + head.h * 0.55, head.y + head.h / 2, head.h * 0.7, f.look.ip)
      T('问 ' + (d.a || '作者'), head.x + head.h * 1.2, head.y + head.h / 2, head.h * 0.5, P.ink, 'left', head.w * 0.8, 900)
      const n = Math.min(4, items.length)
      const rh = (inner.h - head.h - p * 2) / Math.max(1, n)
      items.slice(0, n).forEach((s, i) => {
        if (ts < 0.3 + i * 0.5) return
        const rb = row({ x: inner.x, y: head.y + head.h + p * 2 + i * rh, w: inner.w, h: rh - p }, Math.floor(ts / 0.9) % n === i)
        pxPanel(g, { x: rb.x + p, y: rb.y + rb.h * 0.15, w: rb.h * 0.7, h: rb.h * 0.7 }, p, { fill: P.accent2, line: P.line, notch: 2 })
        T('?', rb.x + p + rb.h * 0.35, rb.y + rb.h / 2, rb.h * 0.5, P.ink, 'center', undefined, 900)
        T(typed(s, prog(ts, 0.3 + i * 0.5, 0.4)), rb.x + rb.h * 1.1, rb.y + rb.h / 2, fit(s, rb.w - rb.h * 1.3, rb.h * 0.5), P.ink)
      })
      return
    }
    case 'pattern': {
      const key = d.a || '手'
      const n = Math.max(1, Math.min(5, items.length))
      const bar = { x: inner.x, y: inner.y, w: inner.w, h: Math.min(inner.h * 0.18, p * 10) }
      pxPanel(g, bar, p, { fill: '#FFFFFF', line: P.line, notch: 1 })
      drawPxIconC(g, 'search', bar.x + bar.h * 0.55, bar.y + bar.h / 2, bar.h * 0.6, f.look.ip)
      T(key, bar.x + bar.h * 1.1, bar.y + bar.h / 2, bar.h * 0.55, P.ink, 'left', undefined, 900)
      const hit = Math.min(n, Math.floor(Math.max(0, ts - 0.5) / 0.45) + 1)
      T(`第 ${Math.min(hit, n)} 处 / 共 ${n} 处`, bar.x + bar.w - p * 2, bar.y + bar.h / 2, bar.h * 0.45, P.mute, 'right')
      const rh = (inner.h - bar.h - p * 2) / n
      items.slice(0, n).forEach((s, i) => {
        const y = bar.y + bar.h + p * 2 + rh * (i + 0.5)
        const size = fit(s, inner.w * 0.95, rh * 0.55)
        const at = s.indexOf(key)
        const pre = at >= 0 ? s.slice(0, at) : s
        const w0 = pxText(g, pre, inner.x + p, y, size, { family: DBODY(f), weight: 800, color: P.ink })
        if (at < 0) return
        const kw = pxText(g, key, 0, -9999, size, { family: DBODY(f), weight: 900 })
        if (i < hit) {
          g.fillStyle = i === hit - 1 ? '#F2B632' : '#FFE88A'
          g.fillRect(snap(inner.x + p + w0, p), snap(y - size * 0.6, p), snap(kw, p), snap(size * 1.2, p))
        }
        pxText(g, key, inner.x + p + w0, y, size, { family: DBODY(f), weight: 900, color: P.ink })
        pxText(g, s.slice(at + key.length), inner.x + p + w0 + kw, y, size, { family: DBODY(f), weight: 800, color: P.ink })
      })
      return
    }
    case 'symbol': {
      const w = (inner.w - p * 12) / 3
      const box = (x: number, s: string, on: boolean): void => {
        const bb = pxPanel(g, { x, y: cy - inner.h * 0.25, w, h: inner.h * 0.5 }, p, { fill: on ? '#DCE8FB' : '#FFFFFF', line: P.line, notch: 1, shadow: P.shadow })
        T(s, bb.x + bb.w / 2, bb.y + bb.h / 2, fit(s, bb.w * 0.85, bb.h * 0.4), P.ink, 'center', undefined, 900)
      }
      if (ts > 0.15) box(inner.x, d.a || '手', false)
      if (ts > 0.5) {
        T(items[0] || '象征', cx, cy - fs * 0.9, fs, P.accentDark, 'center', w, 900)
        T('=', cx, cy + fs * 0.4, fs * 1.6, P.ink, 'center', undefined, 900)
      }
      if (ts > 0.9) box(inner.x + inner.w - w, d.b || '含义', Math.floor(ts * 2) % 2 === 0)
      if (ts > 0.9 && ts < 1.6) cursor(g, inner.x + inner.w - w * 0.4, cy + inner.h * 0.15, p)
      return
    }
    case 'revise': {
      const n = Math.max(1, Math.min(4, items.length))
      const cur = Math.min(n - 1, Math.floor(Math.max(0, ts - 0.3) / 0.9))
      T(`修订 v${cur + 1}`, inner.x + inner.w, inner.y + fs * 0.6, fs * 0.8, P.accentDark, 'right', undefined, 900)
      const rh = (inner.h - fs * 1.6) / n
      items.slice(0, n).forEach((s, i) => {
        if (i > cur) return
        const y = inner.y + fs * 1.6 + rh * (i + 0.5)
        const size = fit(s, inner.w * 0.9, rh * 0.5)
        const w = T(s, inner.x + p * 2, y, size, i < cur ? '#C0392B' : '#2F8F4E', 'left', undefined, 900)
        if (i < cur) {
          g.fillStyle = '#C0392B'
          g.fillRect(snap(inner.x + p * 2, p), snap(y, p), snap(w, p), p * 2)
        } else if (Math.floor(ts * 2.5) % 2) {
          g.fillStyle = P.ink
          g.fillRect(snap(inner.x + p * 3 + w, p), snap(y - size * 0.5, p), p, snap(size, p))
        }
      })
      return
    }
    case 'dodont': {
      const n = items.length
      const at = splitAt(d.value, n)
      const half = (inner.w - p * 3) / 2
      ;([[0, d.a || '避免', items.slice(0, at)], [1, d.b || '可以', items.slice(at)]] as Array<[number, string, string[]]>).forEach(([j, head, list]) => {
        const x = inner.x + j * (half + p * 3)
        const col = j ? '#2F8F4E' : '#C0392B'
        T(head, x + p * 2, inner.y + fs * 0.7, fs, col, 'left', undefined, 900)
        const rh = (inner.h - fs * 1.6) / Math.max(1, list.length)
        list.forEach((s, i) => {
          const t0 = 0.3 + (j * list.length + i) * 0.3
          if (ts < t0) return
          const rb = row({ x, y: inner.y + fs * 1.6 + i * rh, w: half, h: rh - p }, false)
          const dd = snap(Math.min(rb.h * 0.6, p * 9), p)
          pxPanel(g, { x: rb.x + p * 2, y: rb.y + (rb.h - dd) / 2, w: dd, h: dd }, p, { fill: ts > t0 + 0.25 ? col : '#FFFFFF', line: P.line, notch: 0 })
          if (ts > t0 + 0.25) T(j ? '✓' : '✗', rb.x + p * 2 + dd / 2, rb.y + rb.h / 2, dd * 0.8, '#FFFFFF', 'center', undefined, 900)
          T(s, rb.x + dd + p * 4, rb.y + rb.h / 2, fit(s, rb.w - dd - p * 6, rb.h * 0.5), j ? P.ink : P.mute)
        })
      })
      return
    }
    case 'hand': {
      const area = { x: inner.x, y: inner.y, w: inner.w * 0.58, h: inner.h }
      g.fillStyle = '#101418'
      g.fillRect(area.x, area.y, area.w, area.h)
      const bones = handBones({ x: area.x + p * 2, y: area.y + p * 2, w: area.w - p * 4, h: area.h - p * 4 })
      const lit = Math.floor(easeOut(prog(ts, 0.2, 1.6)) * bones.length)
      const scan = Math.floor(ts * 8) % bones.length
      bones.forEach((bb, i) => pxPanel(g, bb, Math.max(1, p * 0.5), { fill: i < lit ? (i === scan ? '#8EE0FF' : '#DDEEF5') : '#2A3440', line: i < lit ? '#8EC6EA' : '#3A4652', notch: 1 }))
      const total = Math.max(1, Math.round(Number(String(d.value ?? '27').replace(/\D/g, '')) || 27))
      const n = Math.min(total, Math.round((lit / bones.length) * total))
      T(String(n), inner.x + inner.w * 0.8, cy - fs * 0.6, Math.min(inner.h * 0.3, inner.w * 0.15), P.ink, 'center', undefined, 900)
      T(d.a || '块骨头', inner.x + inner.w * 0.8, cy + fs * 0.9, fs * 0.9, P.mute, 'center')
      if (lit >= bones.length) {
        items.slice(0, 2).forEach((s, i) => button(c, { x: inner.x + inner.w * 0.62 + i * inner.w * 0.19, y: inner.y + inner.h * 0.8, w: inner.w * 0.17, h: Math.min(inner.h * 0.16, p * 10) }, s, Math.floor(ts) % 2 === i))
        sparkle(g, inner.x + inner.w * 0.9, cy - fs * 1.4, p, P.accent2, 1 + (Math.floor(ts * 4) % 2))
      }
      return
    }
  }
}
