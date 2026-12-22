/**
 * 风格11「像素策划卡」的专属 MG 零件 g26–g37（按 TED-Ed《好的引言的力量》字幕稿做的，写作 / 文学分析 / 讲方法类口播都能用）：
 * 开头钩子、名著开头翻牌、三圆交集、文章结构、顺序重排、地基、冒问题、找模式、象征等式、修改稿、避免 vs 可以、27 块骨头的手。
 * 都画成像素卡片里的小格子：入场时内容分步长出来，停稳后一直有小动作（高亮走动、光点、闪烁）。
 */
import { drawPxIconC } from './pixelIcons'
import { easeOut, fitSize, lerp, prog, pxLine, pxPanel, pxText, shade, snap, sparkle, stepped, type Box } from './pixelKit'
import type { DemoCtx, PxDemoData } from './pixelDemos'
import { handBones, orderOf, pairOf, splitAt, typed, vennOf } from './pxStyleKit'

const KIND: Record<string, string> = { g26: 'hook', g27: 'books', g28: 'venn', g29: 'outline', g30: 'reorder', g31: 'foundation', g32: 'questions', g33: 'pattern', g34: 'symbol', g35: 'revise', g36: 'dodont', g37: 'hand' }
export const isPxDemoX = (id: string): boolean => id in KIND

export function drawPxDemoX(c: DemoCtx, id: string, b: Box, d: PxDemoData & { items: string[] }): void {
  const { g, p, pal } = c
  const T = c.t
  const items = d.items
  const line = pal.panelLine
  const fs = Math.max(p * 4, Math.min(b.h * 0.13, b.w * 0.075))
  const notch = c.th.notch
  const tx = (s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'center', maxW?: number, w = 800): number => pxText(g, s, x, y, size, { family: c.font, weight: w, color, align, maxW })
  const fit = (s: string, w: number, h: number): number => fitSize(g, s, w, h, 800, c.font, 0.05)
  const cell = (bb: Box, on: boolean, fill?: string): Box => pxPanel(g, bb, p, { fill: fill ?? (on ? shade(pal.accentSoft, 0.2) : pal.panel), line, notch, shadow: pal.shadow, dashed: c.th.dashed })
  const cx = b.x + b.w / 2,
    cy = b.y + b.h / 2
  switch (KIND[id]) {
    case 'hook': {
      // 左边一页书：第一句被一格格选中；右边几条读者反应逐条冒出
      const page = cell({ x: b.x, y: b.y, w: b.w * 0.52, h: b.h }, false, '#FFFFFF')
      const rows = 6
      const rh = page.h / (rows + 1)
      for (let i = 0; i < rows; i += 1) {
        const y = page.y + rh * (i + 0.8)
        const w = page.w * (i === rows - 1 ? 0.55 : 0.88)
        if (i === 0) {
          const k = stepped(easeOut(prog(T, 0.2, 0.7)), 8)
          g.fillStyle = shade(pal.accent2, 0.35)
          g.fillRect(snap(page.x + p * 2, p), snap(y - rh * 0.32, p), snap(w * k, p), snap(rh * 0.64, p))
        }
        g.fillStyle = i === 0 ? pal.ink : shade(pal.mute, 0.35)
        g.fillRect(snap(page.x + p * 2, p), snap(y, p), snap(w, p), p * 2)
      }
      tx(d.a || '开头', page.x + page.w / 2, page.y + page.h - rh * 0.5, Math.min(rh * 0.7, fs), pal.accentDark, 'center', page.w * 0.9, 900)
      const rx = b.x + b.w * 0.56,
        rw = b.w * 0.44
      const rrh = b.h / Math.max(1, items.length)
      items.forEach((s, i) => {
        if (prog(T, 0.7 + i * 0.35, 0.25) <= 0) return
        const bb = cell({ x: rx, y: b.y + i * rrh + p, w: rw, h: rrh - p * 2 }, Math.floor(T / 1.1) % items.length === i)
        tx(s, bb.x + bb.w / 2, bb.y + bb.h / 2, fit(s, bb.w * 0.9, bb.h * 0.5), pal.ink)
        pxLine(g, page.x + page.w, page.y + rh * 0.8, bb.x, bb.y + bb.h / 2, p, shade(pal.accent2, 0.1))
      })
      return
    }
    case 'books': {
      // 几本书立着，轮流抽出一本、翻开露出第一句
      const n = Math.max(1, Math.min(4, items.length))
      const cur = Math.floor(Math.max(0, T - 0.3) / 1.6) % n
      const spineW = Math.min(b.w * 0.12, p * 16)
      const cols = [pal.accent, pal.accent2Dark, shade(pal.accent, -0.3), pal.accentDark]
      items.slice(0, n).forEach((s, i) => {
        const [name] = pairOf(s)
        const up = i === cur ? p * 4 : 0
        const sb = { x: b.x + i * (spineW + p), y: b.y + p * 4 - up, w: spineW, h: b.h - p * 4 }
        pxPanel(g, sb, p, { fill: cols[i % cols.length]!, line, notch: 1 })
        const ch = [...name].slice(0, 7)
        const cs = Math.min(spineW * 0.6, (sb.h * 0.9) / Math.max(1, ch.length))
        ch.forEach((t, j) => tx(t, sb.x + sb.w / 2, sb.y + cs * (j + 0.8), cs, '#FFFFFF'))
      })
      const [name, first] = pairOf(items[cur] ?? '')
      const ob = cell({ x: b.x + n * (spineW + p) + p * 3, y: b.y, w: b.w - n * (spineW + p) - p * 3, h: b.h }, true, '#FFFFFF')
      tx('《' + name + '》', ob.x + ob.w / 2, ob.y + fs, fs, pal.accentDark, 'center', ob.w * 0.9, 900)
      const k = prog(T - cur * 1.6, 0.4, 0.8)
      const shown = typed(first || name, k)
      const lines = [shown.slice(0, 12), shown.slice(12, 24), shown.slice(24)].filter(Boolean)
      lines.forEach((ln, i) => tx(ln, ob.x + p * 3, ob.y + fs * 2.4 + i * fs * 1.4, Math.min(fs, fit('一'.repeat(12), ob.w * 0.9, fs)), pal.ink, 'left'))
      return
    }
    case 'venn': {
      const { r, c: cs } = vennOf(b)
      const cols = [pal.accent, pal.accent2, '#4FA3E0']
      cs.forEach((o, i) => {
        const k = prog(T, 0.15 + i * 0.3, 0.4)
        const n = Math.round(Math.PI * 2 * r / (p * 2))
        g.fillStyle = cols[i]!
        for (let s = 0; s < n * k; s += 1) {
          const a = (s / n) * Math.PI * 2 - Math.PI / 2
          g.fillRect(snap(o.x + Math.cos(a) * r, p), snap(o.y + Math.sin(a) * r, p), p * 2, p * 2)
        }
        const lx = o.x + (o.x - cx) * 0.55,
          ly = o.y + (o.y - (cy + r * 0.12)) * 0.55
        if (k >= 1) tx(items[i] ?? '', lx, ly, Math.min(fs * 1.1, r * 0.38), pal.ink, 'center', r * 1.1, 900)
      })
      if (T > 1.2) {
        const pulse = Math.floor(T * 2) % 2 ? p : 0
        const lb = { x: cx - r * 0.55, y: cy + r * 0.12 - fs * 0.8 - pulse / 2, w: r * 1.1, h: fs * 1.6 + pulse }
        const li = pxPanel(g, lb, p, { fill: pal.accent2, line, notch: 2 })
        tx(d.a || '交集', li.x + li.w / 2, li.y + li.h / 2, fit(d.a || '交集', li.w * 0.9, li.h * 0.6), pal.ink, 'center', undefined, 900)
      }
      return
    }
    case 'outline':
    case 'foundation': {
      const n = Math.max(1, Math.min(5, items.length))
      const rh = b.h / n
      const hot = Math.floor(Math.max(0, T - n * 0.4) / 0.9) % n
      items.slice(0, n).forEach((s, i) => {
        const k = stepped(prog(T, 0.15 + i * 0.35, 0.3), 4)
        if (k <= 0) return
        // 地基：从下往上盖，越往上越窄；文章结构：从上往下逐段长出，右边是正文线
        const row = id === 'g31' ? n - 1 - i : i
        const w = id === 'g31' ? b.w * (1 - i * 0.14) : b.w
        const bb = { x: id === 'g31' ? cx - w / 2 : b.x, y: b.y + row * rh + p, w, h: rh - p * 2 }
        const drop = id === 'g31' ? snap((1 - k) * -rh, p) : 0
        const ci = cell({ ...bb, y: bb.y + drop }, i === hot)
        if (id === 'g29') {
          tx(String(i + 1), ci.x + p * 3, ci.y + ci.h / 2, Math.min(ci.h * 0.5, fs), pal.accentDark, 'left', undefined, 900)
          tx(s, ci.x + ci.h * 0.9, ci.y + ci.h / 2, fit(s, ci.w * 0.32, ci.h * 0.55), pal.ink, 'left')
          const lw = (ci.w * 0.5) * Math.min(1, (T - 0.3 - i * 0.35) / 0.6)
          for (let j = 0; j < 2; j += 1) {
            g.fillStyle = shade(pal.mute, 0.3)
            g.fillRect(snap(ci.x + ci.w * 0.45, p), snap(ci.y + ci.h * (0.35 + j * 0.3), p), snap(Math.max(0, lw * (1 - j * 0.3)), p), p * 2)
          }
        } else tx(s, ci.x + ci.w / 2, ci.y + ci.h / 2, fit(s, ci.w * 0.8, ci.h * 0.55), i === 0 ? pal.accentDark : pal.ink, 'center', undefined, 900)
      })
      if (id === 'g31' && d.a && T > n * 0.35 + 0.4) tx(d.a, cx, b.y + fs * 0.2, fs * 0.8, pal.mute)
      return
    }
    case 'reorder': {
      const n = Math.max(2, Math.min(5, items.length))
      const ord = orderOf(d.value, n)
      const k = stepped(easeOut(prog(T, 1.2, 0.8)), 8)
      const rh = (b.h - fs * 1.6) / n
      tx(k < 0.5 ? d.a || '原来' : d.b || '改成', cx, b.y + fs * 0.6, fs * 0.9, pal.accentDark, 'center', undefined, 900)
      for (let i = 0; i < n; i += 1) {
        const to = ord.indexOf(i)
        const y = b.y + fs * 1.6 + lerp(i, to, k) * rh
        const moving = to !== i && k > 0 && k < 1
        const ci = cell({ x: b.x + (moving ? b.w * 0.06 : 0), y: y + p, w: b.w * 0.94, h: rh - p * 2 }, to === n - 1 && k >= 1)
        tx(String((k >= 1 ? to : i) + 1), ci.x + p * 3, ci.y + ci.h / 2, Math.min(ci.h * 0.5, fs), pal.mute, 'left')
        tx(items[i] ?? '', ci.x + ci.w / 2, ci.y + ci.h / 2, fit(items[i] ?? '', ci.w * 0.7, ci.h * 0.55), pal.ink, 'center', undefined, 900)
      }
      return
    }
    case 'questions': {
      const center = cell({ x: cx - b.w * 0.15, y: cy - b.h * 0.15, w: b.w * 0.3, h: b.h * 0.3 }, true)
      tx(d.a || '主题', center.x + center.w / 2, center.y + center.h / 2, fit(d.a || '主题', center.w * 0.85, center.h * 0.5), pal.accentDark, 'center', undefined, 900)
      const spots = [{ x: 0.02, y: 0.02 }, { x: 0.56, y: 0.02 }, { x: 0.02, y: 0.72 }, { x: 0.56, y: 0.72 }]
      items.slice(0, 4).forEach((s, i) => {
        if (prog(T, 0.3 + i * 0.4, 0.2) <= 0) return
        const sp = spots[i]!
        const bob = Math.floor(T * 2 + i) % 2 ? -p : 0
        const bb = cell({ x: b.x + sp.x * b.w, y: b.y + sp.y * b.h + bob, w: b.w * 0.42, h: b.h * 0.26 }, false, '#FFFFFF')
        tx('?', bb.x + p * 4, bb.y + bb.h / 2, bb.h * 0.6, pal.accent2Dark, 'center', undefined, 900)
        tx(s, bb.x + bb.w / 2 + p * 3, bb.y + bb.h / 2, fit(s, bb.w * 0.78, bb.h * 0.45), pal.ink)
      })
      return
    }
    case 'pattern': {
      const key = d.a || '手'
      const n = Math.max(1, Math.min(5, items.length))
      const rh = b.h / n
      const lit = Math.min(n, Math.floor(Math.max(0, T - 0.4) / 0.4) + 1)
      const marks: Array<{ x: number; y: number }> = []
      items.slice(0, n).forEach((s, i) => {
        if (prog(T, 0.1 + i * 0.15, 0.2) <= 0) return
        const ci = cell({ x: b.x, y: b.y + i * rh + p, w: b.w * 0.84, h: rh - p * 2 }, false, '#FFFFFF')
        const size = fit(s, ci.w * 0.9, ci.h * 0.55)
        const x0 = ci.x + p * 3
        const at = s.indexOf(key)
        const before = at >= 0 ? s.slice(0, at) : s
        const w0 = pxText(g, before, x0, ci.y + ci.h / 2, size, { family: c.font, weight: 800, color: pal.ink })
        if (at < 0) return
        const kw = pxText(g, key, 0, -9999, size, { family: c.font, weight: 900 })
        if (i < lit) {
          g.fillStyle = pal.accent2
          g.fillRect(snap(x0 + w0 - p, p), snap(ci.y + ci.h / 2 - size * 0.6, p), snap(kw + p * 2, p), snap(size * 1.2, p))
          marks.push({ x: x0 + w0 + kw / 2, y: ci.y + ci.h / 2 })
        }
        pxText(g, key, x0 + w0, ci.y + ci.h / 2, size, { family: c.font, weight: 900, color: pal.ink })
        pxText(g, s.slice(at + key.length), x0 + w0 + kw, ci.y + ci.h / 2, size, { family: c.font, weight: 800, color: pal.ink })
      })
      for (let i = 0; i < marks.length - 1; i += 1) pxLine(g, b.x + b.w * 0.92, marks[i]!.y, b.x + b.w * 0.92, marks[i + 1]!.y, p, pal.accent2Dark)
      if (marks.length) {
        drawPxIconC(g, 'search', b.x + b.w * 0.92, marks[marks.length - 1]!.y, Math.min(rh * 0.7, b.w * 0.12), c.ip)
        tx(`${marks.length}/${n}`, b.x + b.w * 0.92, b.y + fs * 0.4, fs * 0.7, pal.mute)
      }
      return
    }
    case 'symbol': {
      const a = d.a || '手',
        bb = d.b || '含义'
      const w = (b.w - p * 8) / 3
      const ka = prog(T, 0.15, 0.3),
        kb = prog(T, 0.9, 0.3)
      if (ka > 0) {
        const ci = cell({ x: b.x, y: cy - b.h * 0.28, w, h: b.h * 0.56 }, false)
        tx(a, ci.x + ci.w / 2, ci.y + ci.h / 2, fit(a, ci.w * 0.8, ci.h * 0.5), pal.ink, 'center', undefined, 900)
      }
      if (T > 0.5) {
        const run = (T * 1.2) % 1
        pxLine(g, b.x + w + p * 2, cy, b.x + w * 2 + p * 6, cy, p, line)
        g.fillStyle = pal.accent2
        g.fillRect(snap(b.x + w + p * 2 + run * (w + p * 4), p), snap(cy - p * 2, p), p * 3, p * 3)
        tx(items[0] || '象征', b.x + w * 1.5 + p * 4, cy - fs * 0.9, fs * 0.85, pal.accentDark, 'center', w, 900)
      }
      if (kb > 0) {
        const ci = cell({ x: b.x + w * 2 + p * 8, y: cy - b.h * 0.34, w, h: b.h * 0.68 }, true)
        tx(bb, ci.x + ci.w / 2, ci.y + ci.h / 2, fit(bb, ci.w * 0.85, ci.h * 0.35), pal.accentDark, 'center', undefined, 900)
        if (Math.floor(T * 2) % 2) sparkle(g, ci.x + ci.w - p * 3, ci.y + p * 3, p, pal.accent2, 2)
      }
      return
    }
    case 'revise': {
      const n = Math.max(1, Math.min(4, items.length))
      const cur = Math.min(n - 1, Math.floor(Math.max(0, T - 0.3) / 0.9))
      const rh = (b.h - fs * 1.8) / n
      const ver = cell({ x: b.x + b.w - fs * 3.4, y: b.y, w: fs * 3.4, h: fs * 1.5 }, true)
      tx('v' + (cur + 1), ver.x + ver.w / 2, ver.y + ver.h / 2, ver.h * 0.6, pal.accentDark, 'center', undefined, 900)
      items.slice(0, n).forEach((s, i) => {
        if (i > cur) return
        const y = b.y + fs * 1.8 + i * rh + rh / 2
        const size = fit(s, b.w * 0.9, rh * 0.55)
        const w = tx(s, b.x + p * 2, y, size, i < cur ? pal.mute : pal.ink, 'left', undefined, i < cur ? 600 : 900)
        if (i < cur) {
          g.fillStyle = '#C8372D'
          g.fillRect(snap(b.x + p * 2, p), snap(y, p), snap(w, p), p * 2)
        } else if (Math.floor(T * 2.5) % 2) {
          g.fillStyle = pal.ink
          g.fillRect(snap(b.x + p * 3 + w, p), snap(y - size * 0.5, p), p, snap(size, p))
        }
      })
      return
    }
    case 'dodont': {
      const n = items.length
      const at = splitAt(d.value, n)
      const half = (b.w - p * 4) / 2
      ;[[0, d.a || '避免', items.slice(0, at), '#C8372D'], [1, d.b || '可以', items.slice(at), pal.accentDark]].forEach(([j, head, list, col]) => {
        const x = b.x + (j as number) * (half + p * 4)
        const hb = pxPanel(g, { x, y: b.y, w: half, h: fs * 1.6 }, p, { fill: col as string, line, notch })
        tx(head as string, hb.x + hb.w / 2, hb.y + hb.h / 2, fs * 0.9, '#FFFFFF', 'center', undefined, 900)
        const ls = list as string[]
        const rh = (b.h - fs * 1.8) / Math.max(1, ls.length)
        ls.forEach((s, i) => {
          const t0 = 0.3 + ((j as number) * ls.length + i) * 0.3
          if (T < t0) return
          const ci = cell({ x, y: b.y + fs * 1.8 + i * rh + p, w: half, h: rh - p * 2 }, false, '#FFFFFF')
          tx(s, ci.x + ci.w / 2 - fs * 0.4, ci.y + ci.h / 2, fit(s, ci.w * 0.7, ci.h * 0.5), pal.ink)
          if (T > t0 + 0.25) tx(j ? '✓' : '✗', ci.x + ci.w - fs * 0.8, ci.y + ci.h / 2, Math.min(ci.h * 0.6, fs * 1.2), col as string, 'center', undefined, 900)
          if (!j && T > t0 + 0.25) {
            g.fillStyle = '#C8372D'
            g.fillRect(snap(ci.x + p * 3, p), snap(ci.y + ci.h / 2, p), snap(ci.w * 0.7, p), p)
          }
        })
      })
      return
    }
    case 'hand': {
      const area = { x: b.x, y: b.y, w: b.w * 0.6, h: b.h }
      const bones = handBones(area)
      const total = Math.max(1, Math.round(Number(String(d.value ?? '27').replace(/\D/g, '')) || 27))
      const lit = Math.floor(easeOut(prog(T, 0.2, 1.6)) * bones.length)
      bones.forEach((bb, i) => {
        const on = i < lit
        const glow = on && i === (Math.floor(T * 8) % bones.length)
        pxPanel(g, bb, Math.max(1, p * 0.5), { fill: glow ? pal.accent2 : on ? '#FFFDF4' : shade(pal.panel, -0.12), line: on ? line : shade(pal.mute, 0.3), notch: 1 })
      })
      const n = Math.min(total, Math.round((lit / bones.length) * total))
      tx(String(n), b.x + b.w * 0.8, cy - fs * 0.6, Math.min(b.h * 0.3, b.w * 0.16), pal.accentDark, 'center', undefined, 900)
      tx(d.a || '块骨头', b.x + b.w * 0.8, cy + fs * 0.9, fs * 0.9, pal.ink)
      items.slice(0, 2).forEach((s, i) => {
        if (lit < bones.length) return
        const ci = cell({ x: b.x + b.w * 0.64 + i * b.w * 0.18, y: b.y + b.h * 0.78, w: b.w * 0.16, h: b.h * 0.18 }, i === Math.floor(T) % 2)
        tx(s, ci.x + ci.w / 2, ci.y + ci.h / 2, fit(s, ci.w * 0.85, ci.h * 0.55), pal.ink)
      })
      return
    }
  }
}
