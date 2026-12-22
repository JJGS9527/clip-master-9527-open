/** 风格14「像素资料夹」的专属零件 g26–g37（TED-Ed《好的引言的力量》字幕稿）：都画成档案夹里的纸、卡、胶带、红笔 */
import { alpha, easeOut, fitSize as fitK, lerp, prog, pxLine, pxPanel, pxText, shade, snap, stepped, type Box } from './pixelKit'
import type { PxDemoData } from './pixelDemos'
import { handBones, orderOf, pairOf, splitAt, typed, vennOf } from './pxStyleKit'
import { BBODY, BTITLE, NOTES, RED, TAPES, arrowBlock, bpal, clip, grid, stampInk, tape, tick, type BCtx } from './pxBinderChrome'

export const BINDER_DEMOS_X: Array<[string, string]> = [
  ['g26', '剪报：第一句被红笔圈住 + 批注'],
  ['g27', '三张借书卡，抽出一张露出第一句'],
  ['g28', '三张透明片叠出交集'],
  ['g29', '大纲表：四栏逐栏填写'],
  ['g30', '卡片重新排序（胶带编号）'],
  ['g31', '文件一份份往上叠（最底下是论点）'],
  ['g32', '问题便签贴满一页'],
  ['g33', '摘抄卡上用荧光笔标出同一个词'],
  ['g34', '标本卡：物件 → 象征 → 含义'],
  ['g35', '草稿修改（红笔删改 + 第几稿）'],
  ['g36', '评分表：扣分项 / 加分项'],
  ['g37', '解剖图：27 块骨头逐个编号']
]
const fitSize = (g: CanvasRenderingContext2D, s: string, w: number, h: number, wt: number | string, fam: string): number => fitK(g, s, w, h, wt, fam, 0.05)

export function binderDemoX(c: BCtx, inner: Box, d: PxDemoData & { items: string[] }, kind: string, ts: number): void {
  const { g, p, f } = c
  const P = bpal(f)
  const items = d.items
  const fs = Math.max(p * 4, Math.min(inner.h * 0.15, inner.w * 0.065))
  const T = (t: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', maxW?: number, w = 800): number => pxText(g, t, x, y, size, { family: BBODY(f), weight: w, color, align, maxW })
  const fit = (s: string, w: number, h: number): number => fitSize(g, s, w, h, 800, BBODY(f))
  const card = (b: Box, i: number, fill = '#FFFFFF'): Box => pxPanel(g, b, p, { fill, line: shade(P.line, 0.3), notch: 0, shadow: P.shadow }) && (i >= 0 ? (tape(g, b.x + b.w / 2, b.y, Math.min(b.w * 0.3, p * 16), p, alpha(TAPES[i % TAPES.length]!, 0.85)), b) : b)
  const cx = inner.x + inner.w / 2,
    cy = inner.y + inner.h / 2
  switch (kind) {
    case 'hook': {
      const page = card({ x: inner.x, y: inner.y, w: inner.w * 0.58, h: inner.h }, 0, '#FBF7EC')
      const rows = 6
      const rh = page.h / (rows + 0.6)
      for (let i = 0; i < rows; i += 1) {
        const y = page.y + rh * (i + 0.9)
        const w = page.w * (i === rows - 1 ? 0.5 : 0.85)
        if (i === 0) T(d.a || '第一句', page.x + p * 4, y, Math.min(rh * 0.55, fs), P.ink, 'left', w, 900)
        else {
          g.fillStyle = shade(P.mute, 0.4)
          g.fillRect(snap(page.x + p * 4, p), snap(y, p), snap(w, p), p)
        }
      }
      const k = prog(ts, 0.3, 0.6)
      const rx = page.w * 0.45,
        ry = rh * 0.55
      const n = Math.round((Math.PI * (rx + ry)) / p)
      g.fillStyle = RED
      for (let i = 0; i < n * k; i += 1) {
        const a = (i / n) * Math.PI * 2.1
        g.fillRect(snap(page.x + p * 4 + rx * 0.95 + Math.cos(a) * rx, p), snap(page.y + rh * 0.9 + Math.sin(a) * ry, p), p * 1.5, p * 1.5)
      }
      items.forEach((s, i) => {
        if (ts < 0.9 + i * 0.35) return
        const nb = pxPanel(g, { x: inner.x + inner.w * 0.62, y: inner.y + i * (inner.h / items.length) + p, w: inner.w * 0.38, h: inner.h / items.length - p * 2 }, p, { fill: NOTES[i % NOTES.length]!, line: shade(P.line, 0.3), notch: 0 })
        T(s, nb.x + p * 2, nb.y + nb.h / 2, fit(s, nb.w * 0.9, nb.h * 0.5), RED)
      })
      return
    }
    case 'books': {
      const n = Math.max(1, Math.min(3, items.length))
      const cur = Math.floor(Math.max(0, ts - 0.3) / 1.6) % n
      items.slice(0, n).forEach((s, i) => {
        const [name, first] = pairOf(s)
        const out = i === cur ? stepped(prog(ts - cur * 1.6, 0.2, 0.3), 3) : 0
        const cb = { x: inner.x + i * p * 4, y: inner.y + i * (inner.h * 0.12) - out * inner.h * 0.05, w: inner.w - i * p * 8, h: inner.h * 0.5 }
        if (i !== cur) {
          pxPanel(g, { ...cb, h: inner.h * 0.16 }, p, { fill: '#F2E6C9', line: shade(P.line, 0.3), notch: 0 })
          T(name, cb.x + p * 3, cb.y + inner.h * 0.08, fit(name, cb.w * 0.6, inner.h * 0.1), P.ink)
          return
        }
        const ci = pxPanel(g, { x: inner.x, y: inner.y + inner.h * 0.38, w: inner.w, h: inner.h * 0.62 }, p, { fill: '#FFFBF0', line: P.line, notch: 0, shadow: P.shadow })
        g.fillStyle = RED
        g.fillRect(ci.x, snap(ci.y + fs * 1.5, p), ci.w, p)
        T('借书卡 · ' + name, ci.x + p * 3, ci.y + fs * 0.8, fit('借书卡 · ' + name, ci.w * 0.9, fs), P.ink, 'left', undefined, 900)
        const sh = typed(first, prog(ts - cur * 1.6, 0.4, 0.8))
        const per = Math.max(4, Math.floor(ci.w / (fs * 0.95)))
        for (let j = 0; j * per < sh.length && j < 3; j += 1) T(sh.slice(j * per, j * per + per), ci.x + p * 3, ci.y + fs * (2.3 + j * 1.3), fs * 0.9, P.ink)
      })
      return
    }
    case 'venn': {
      const { r, c: cs } = vennOf(inner)
      const cols = ['#E2574C', '#4FA3E0', '#F2B632']
      cs.forEach((o, i) => {
        if (prog(ts, 0.15 + i * 0.35, 0.3) <= 0) return
        const slide = (1 - stepped(prog(ts, 0.15 + i * 0.35, 0.3), 4)) * inner.w * 0.2 * (i === 1 ? 1 : -1)
        g.fillStyle = alpha(cols[i]!, 0.32)
        for (let y = -r; y <= r; y += p) {
          const hw = Math.sqrt(Math.max(0, r * r - y * y))
          g.fillRect(snap(o.x - hw + slide, p), snap(o.y + y, p), snap(hw * 2, p), p)
        }
        T(items[i] ?? '', o.x + (o.x - cx) * 0.55 + slide, o.y + (o.y - cy - r * 0.12) * 0.55, Math.min(fs * 1.1, r * 0.38), P.ink, 'center', r * 1.1, 900)
      })
      if (ts > 1.3) {
        const sb = { x: cx - r * 0.55, y: cy + r * 0.12 - fs * 0.85, w: r * 1.1, h: fs * 1.7 }
        stampInk(g, sb, prog(ts, 1.3, 0.4), p, '#FFFFFF', () => {
          pxPanel(g, sb, p, { line: RED, lw: 2, notch: 0 })
          T(d.a || '交集', sb.x + sb.w / 2, sb.y + sb.h / 2, fit(d.a || '交集', sb.w * 0.85, sb.h * 0.55), RED, 'center', undefined, 900)
        })
      }
      return
    }
    case 'outline':
    case 'foundation': {
      const n = Math.max(1, Math.min(5, items.length))
      const rh = inner.h / n
      const cols = [P.accent, P.accent2, '#4FA3E0', '#E98AA0', shade(P.accent, 0.3)]
      if (kind === 'outline') {
        items.slice(0, n).forEach((s, i) => {
          if (prog(ts, 0.15 + i * 0.35, 0.2) <= 0) return
          const y = inner.y + rh * (i + 0.5)
          const tw = Math.min(inner.w * 0.3, fs * 5)
          arrowBlock(g, inner.x, y - rh * 0.3, tw, rh * 0.6, p, cols[i % cols.length]!, P.line)
          T(s, inner.x + p * 3, y, fit(s, tw - p * 4, rh * 0.4), P.line, 'left', undefined, 900)
          const lw = (inner.w - tw - rh * 0.6) * Math.min(1, Math.max(0, (ts - 0.3 - i * 0.35) / 0.6))
          g.fillStyle = shade(P.mute, 0.3)
          for (let j = 0; j < 2; j += 1) g.fillRect(snap(inner.x + tw + rh * 0.5, p), snap(y - rh * 0.12 + j * rh * 0.24, p), snap(lw * (1 - j * 0.3), p), p)
          if (lw > 0 && ts > 0.6 + i * 0.35) tick(g, inner.x + inner.w - fs, y - fs * 0.4, fs * 0.8, p)
        })
        return
      }
      items.slice(0, n).forEach((s, i) => {
        const k = stepped(prog(ts, 0.15 + i * 0.4, 0.3), 4)
        if (k <= 0) return
        const w = inner.w * (0.92 - i * 0.08)
        const y = inner.y + inner.h - (i + 1) * rh * 0.82 - (1 - k) * p * 10
        const ci = card({ x: cx - w / 2 + (i % 2 ? p * 2 : -p * 2), y, w, h: rh * 0.82 + p * 4 }, i)
        T(s, ci.x + p * 4, ci.y + ci.h * 0.55, fit(s, ci.w * 0.6, ci.h * 0.45), i === 0 ? RED : P.ink, 'left', undefined, 900)
        if (i === 0) T('地基', ci.x + ci.w - p * 3, ci.y + ci.h * 0.55, fs * 0.7, RED, 'right')
      })
      if (d.a && ts > n * 0.4 + 0.3) T(d.a, cx, inner.y + fs * 0.3, fs * 0.8, P.mute, 'center')
      return
    }
    case 'reorder': {
      const n = Math.max(2, Math.min(5, items.length))
      const ord = orderOf(d.value, n)
      const k = stepped(easeOut(prog(ts, 1.2, 0.8)), 8)
      const cw = inner.w / n
      T(k < 0.5 ? d.a || '原来' : d.b || '改成', inner.x, inner.y + fs * 0.5, fs * 0.85, RED, 'left', undefined, 900)
      for (let i = 0; i < n; i += 1) {
        const to = ord.indexOf(i)
        const x = inner.x + lerp(i, to, k) * cw
        const lift = to !== i && k > 0 && k < 1 ? -p * 6 : 0
        const ci = card({ x: x + p * 2, y: inner.y + fs * 1.4 + lift, w: cw - p * 4, h: inner.h - fs * 1.6 }, i)
        pxText(g, String((k >= 1 ? to : i) + 1), ci.x + p * 3, ci.y + p * 8, fs * 0.9, { family: BTITLE(f), weight: 900, color: RED })
        T(items[i] ?? '', ci.x + ci.w / 2, ci.y + ci.h * 0.6, fit(items[i] ?? '', ci.w * 0.85, ci.h * 0.25), P.ink, 'center', undefined, 900)
      }
      return
    }
    case 'questions': {
      const center = card({ x: cx - inner.w * 0.16, y: cy - inner.h * 0.16, w: inner.w * 0.32, h: inner.h * 0.32 }, 0, '#FBF7EC')
      T(d.a || '主题', center.x + center.w / 2, center.y + center.h / 2, fit(d.a || '主题', center.w * 0.85, center.h * 0.5), P.ink, 'center', undefined, 900)
      const spots = [{ x: 0, y: 0 }, { x: 0.58, y: 0 }, { x: 0, y: 0.7 }, { x: 0.58, y: 0.7 }]
      items.slice(0, 4).forEach((s, i) => {
        if (ts < 0.3 + i * 0.4) return
        const sp = spots[i]!
        const nb = pxPanel(g, { x: inner.x + sp.x * inner.w, y: inner.y + sp.y * inner.h, w: inner.w * 0.42, h: inner.h * 0.3 }, p, { fill: NOTES[i % NOTES.length]!, line: shade(P.line, 0.3), notch: 0, shadow: P.shadow })
        g.fillStyle = RED
        g.fillRect(snap(nb.x + nb.w / 2 - p * 2, p), snap(nb.y - p * 2, p), p * 4, p * 4)
        T('？ ' + s, nb.x + p * 2, nb.y + nb.h / 2, fit('？ ' + s, nb.w * 0.92, nb.h * 0.45), P.ink)
      })
      return
    }
    case 'pattern': {
      const key = d.a || '手'
      const n = Math.max(1, Math.min(4, items.length))
      const rh = inner.h / n
      const lit = Math.min(n, Math.floor(Math.max(0, ts - 0.4) / 0.45) + 1)
      items.slice(0, n).forEach((s, i) => {
        const ci = card({ x: inner.x + (i % 2) * p * 3, y: inner.y + i * rh + p * 2, w: inner.w * 0.9, h: rh - p * 3 }, -1)
        const size = fit(s, ci.w * 0.9, ci.h * 0.5)
        const at = s.indexOf(key)
        const pre = at >= 0 ? s.slice(0, at) : s
        const x0 = ci.x + p * 3,
          y = ci.y + ci.h / 2
        const w0 = pxText(g, pre, x0, y, size, { family: BBODY(f), weight: 800, color: P.ink })
        if (at < 0) return
        const kw = pxText(g, key, 0, -9999, size, { family: BBODY(f), weight: 900 })
        if (i < lit) {
          g.fillStyle = alpha(P.accent2, 0.65)
          g.fillRect(snap(x0 + w0 - p, p), snap(y - size * 0.2, p), snap((kw + p * 2) * Math.min(1, (ts - 0.4 - i * 0.45) / 0.3), p), snap(size * 0.7, p))
        }
        pxText(g, key, x0 + w0, y, size, { family: BBODY(f), weight: 900, color: P.ink })
        pxText(g, s.slice(at + key.length), x0 + w0 + kw, y, size, { family: BBODY(f), weight: 800, color: P.ink })
      })
      if (lit >= n) T(`共同点：${key}`, inner.x + inner.w, inner.y + inner.h - fs * 0.4, fs * 0.8, RED, 'right', undefined, 900)
      return
    }
    case 'symbol': {
      const w = (inner.w - p * 12) / 3
      if (ts > 0.15) {
        const ci = card({ x: inner.x, y: cy - inner.h * 0.3, w, h: inner.h * 0.6 }, 0)
        T(d.a || '物件', ci.x + ci.w / 2, ci.y + ci.h * 0.45, fit(d.a || '物件', ci.w * 0.8, ci.h * 0.4), P.ink, 'center', undefined, 900)
        T('标本 No.1', ci.x + ci.w / 2, ci.y + ci.h * 0.85, fs * 0.6, P.mute, 'center')
      }
      if (ts > 0.5) {
        const run = (ts * 1.1) % 1
        pxLine(g, inner.x + w + p * 2, cy, inner.x + w * 2 + p * 10, cy, p, RED)
        g.fillStyle = RED
        g.fillRect(snap(inner.x + w + p * 2 + run * (w + p * 8), p), snap(cy - p * 2, p), p * 3, p * 3)
        T(items[0] || '象征', cx, cy - fs * 0.9, fs * 0.9, RED, 'center', w, 900)
      }
      if (ts > 0.9) {
        const ci = card({ x: inner.x + inner.w - w, y: cy - inner.h * 0.36, w, h: inner.h * 0.72 }, 1, '#FFF6C9')
        T(d.b || '含义', ci.x + ci.w / 2, ci.y + ci.h / 2, fit(d.b || '含义', ci.w * 0.85, ci.h * 0.3), P.ink, 'center', undefined, 900)
      }
      return
    }
    case 'revise': {
      grid(c, inner)
      const n = Math.max(1, Math.min(4, items.length))
      const cur = Math.min(n - 1, Math.floor(Math.max(0, ts - 0.3) / 0.9))
      const stamp = { x: inner.x + inner.w - fs * 4, y: inner.y, w: fs * 4, h: fs * 1.6 }
      pxPanel(g, stamp, p, { line: RED, lw: 2, notch: 0 })
      T(`第 ${cur + 1} 稿`, stamp.x + stamp.w / 2, stamp.y + stamp.h / 2, fs * 0.7, RED, 'center', undefined, 900)
      const rh = (inner.h - fs * 1.8) / n
      items.slice(0, n).forEach((s, i) => {
        if (i > cur) return
        const y = inner.y + fs * 1.8 + rh * (i + 0.5)
        const w = T(s, inner.x + p * 2, y, fit(s, inner.w * 0.85, rh * 0.5), i < cur ? P.mute : P.ink, 'left', undefined, i < cur ? 600 : 900)
        if (i < cur) {
          g.fillStyle = RED
          g.fillRect(snap(inner.x + p * 2, p), snap(y, p), snap(w, p), p)
          T('改', inner.x + p * 4 + w, y - rh * 0.25, fs * 0.6, RED)
        }
      })
      return
    }
    case 'dodont': {
      const n = items.length
      const at = splitAt(d.value, n)
      const half = (inner.w - p * 4) / 2
      ;([[0, d.a || '扣分', items.slice(0, at)], [1, d.b || '加分', items.slice(at)]] as Array<[number, string, string[]]>).forEach(([j, head, list]) => {
        const x = inner.x + j * (half + p * 4)
        g.fillStyle = j ? alpha(P.accent, 0.2) : alpha(RED, 0.15)
        g.fillRect(x, inner.y, half, fs * 1.5)
        T(head, x + half / 2, inner.y + fs * 0.75, fs * 0.9, j ? P.accentDark : RED, 'center', undefined, 900)
        const rh = (inner.h - fs * 1.6) / Math.max(1, list.length)
        list.forEach((s, i) => {
          const t0 = 0.3 + (j * list.length + i) * 0.3
          if (ts < t0) return
          const y = inner.y + fs * 1.6 + rh * (i + 0.5)
          T(s, x + p * 2, y, fit(s, half * 0.7, rh * 0.5), P.ink)
          if (ts > t0 + 0.25) {
            if (j) tick(g, x + half - fs * 1.4, y - fs * 0.4, fs * 0.8, p)
            else T('−5', x + half - p * 2, y, fs * 0.8, RED, 'right', undefined, 900)
          }
          g.fillStyle = shade(P.card, -0.25)
          g.fillRect(x, snap(y + rh * 0.45, p), half, Math.max(1, p * 0.5))
        })
      })
      return
    }
    case 'hand': {
      const area = { x: inner.x, y: inner.y, w: inner.w * 0.6, h: inner.h }
      grid(c, area)
      const bones = handBones(area)
      const lit = Math.floor(easeOut(prog(ts, 0.2, 1.6)) * bones.length)
      bones.forEach((bb, i) => {
        const on = i < lit
        pxPanel(g, bb, Math.max(1, p * 0.5), { fill: on ? '#FFFDF4' : 'rgba(0,0,0,0)', line: on ? P.ink : shade(P.mute, 0.5), notch: 1 })
        if (on && i === lit - 1 && lit < bones.length) T(String(i + 1), bb.x + bb.w + p, bb.y, fs * 0.55, RED)
      })
      const total = Math.max(1, Math.round(Number(String(d.value ?? '27').replace(/\D/g, '')) || 27))
      const n = Math.min(total, Math.round((lit / bones.length) * total))
      const lb = card({ x: inner.x + inner.w * 0.64, y: cy - inner.h * 0.28, w: inner.w * 0.34, h: inner.h * 0.5 }, 2)
      T(String(n), lb.x + lb.w / 2, lb.y + lb.h * 0.42, Math.min(lb.h * 0.45, lb.w * 0.4), RED, 'center', undefined, 900)
      T(d.a || '块骨头', lb.x + lb.w / 2, lb.y + lb.h * 0.8, fs * 0.8, P.ink, 'center')
      if (lit >= bones.length) items.slice(0, 2).forEach((s, i) => T('→ ' + s, inner.x + inner.w * 0.64 + i * inner.w * 0.17, inner.y + inner.h * 0.9, fs * 0.8, P.ink))
      clip(g, lb.x + lb.w * 0.2, lb.y - p * 5, snap(Math.min(lb.h * 0.35, c.S * 0.07), p), p)
      return
    }
  }
}
