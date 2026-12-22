/** 风格15「像素黑板课」的专属零件 g26–g37（TED-Ed《好的引言的力量》字幕稿）：都是粉笔一笔一笔画出来的板书 */
import { alpha, easeOut, fitSize as fitK, lerp, prog, snap, type Box } from './pixelKit'
import type { PxDemoData } from './pixelDemos'
import { handBones, orderOf, pairOf, splitAt, typed, vennOf } from './pxStyleKit'
import { BLUE, CHALKS, HBODY, PINK, WHITE, YELLOW, chalkArrow, chalkBox, chalkLine, chalkRing, chalkStar, chalkText, paperCard, type HCtx } from './pxChalkChrome'

export const CHALK_DEMOS_X: Array<[string, string]> = [
  ['g26', '粉笔写下第一句，画个钩子勾住'],
  ['g27', '三本书的书脊，翻开一本抄出第一句'],
  ['g28', '粉笔画三个圆的交集'],
  ['g29', '板书提纲 一、二、三、四'],
  ['g30', '箭头把顺序改过来'],
  ['g31', '粉笔画金字塔，论点在最底层'],
  ['g32', '黑板上冒出一串问号'],
  ['g33', '圈出几句里同一个词，连起来'],
  ['g34', '物件 → 象征 → 含义（粉笔等式）'],
  ['g35', '擦掉重写（越改越准）'],
  ['g36', '黑板分两栏：✗ 避免 / ✓ 可以'],
  ['g37', '粉笔画一只手，数 27 块骨头']
]
const fitSize = (g: CanvasRenderingContext2D, s: string, w: number, h: number, wt: number | string, fam: string): number => fitK(g, s, w, h, wt, fam, 0.05)

export function chalkDemoX(c: HCtx, b: Box, d: PxDemoData & { items: string[] }, kind: string, ts: number): void {
  const { g, p } = c
  const items = d.items
  const fs = Math.max(p * 4, Math.min(b.h * 0.14, b.w * 0.07))
  const K = (t0: number, dur: number): number => prog(ts, t0, dur)
  const fit = (s: string, w: number, h: number): number => fitSize(g, s, w, h, 900, HBODY(c.f))
  const cx = b.x + b.w / 2,
    cy = b.y + b.h / 2
  switch (kind) {
    case 'hook': {
      const first = d.a || '第一句'
      const size = fit(first, b.w * 0.55, b.h * 0.22)
      const w = chalkText(c, typed(first, K(0.1, 0.5)), b.x, b.y + b.h * 0.2, size, YELLOW)
      // 钩子：竖线 + 下弯
      const hx = b.x + Math.min(w, b.w * 0.55) + p * 6
      chalkLine(c, hx, b.y, hx, b.y + b.h * 0.25, WHITE, K(0.6, 0.2))
      chalkRing(c, hx - p * 4, b.y + b.h * 0.25, p * 4, p * 4, WHITE, K(0.8, 0.2) * 0.5)
      items.forEach((s, i) => {
        if (ts < 1 + i * 0.35) return
        chalkArrow(c, b.x + p * 4, b.y + b.h * (0.42 + i * 0.2), b.x + p * 14, b.y + b.h * (0.42 + i * 0.2), PINK)
        chalkText(c, s, b.x + p * 18, b.y + b.h * (0.42 + i * 0.2), Math.min(fs, b.h * 0.12), WHITE, 'left', b.w * 0.8)
      })
      return
    }
    case 'books': {
      const n = Math.max(1, Math.min(3, items.length))
      const cur = Math.floor(Math.max(0, ts - 0.3) / 1.6) % n
      const sw = Math.min(b.w * 0.1, p * 14)
      items.slice(0, n).forEach((s, i) => {
        const [name] = pairOf(s)
        const bb = { x: b.x + i * (sw + p * 2), y: b.y + p * 2 - (i === cur ? p * 3 : 0), w: sw, h: b.h * 0.9 }
        chalkBox(c, bb, CHALKS[i % 4]!, K(0.1 + i * 0.2, 0.3))
        const ch = [...name].slice(0, 6)
        const s2 = Math.min(sw * 0.6, (bb.h * 0.9) / Math.max(1, ch.length))
        if (ts > 0.4 + i * 0.2) ch.forEach((t, j) => chalkText(c, t, bb.x + bb.w / 2, bb.y + s2 * (j + 0.8), s2, CHALKS[i % 4]!, 'center'))
      })
      const [name, first] = pairOf(items[cur] ?? '')
      const x0 = b.x + n * (sw + p * 2) + p * 6
      const ww = b.w - (x0 - b.x)
      chalkText(c, '《' + name + '》', x0, b.y + fs * 0.7, fit('《' + name + '》', ww, fs), YELLOW, 'left')
      const sh = typed(first, prog(ts - cur * 1.6, 0.4, 0.8))
      const per = Math.max(4, Math.floor(ww / (fs * 0.95)))
      for (let j = 0; j * per < sh.length && j < 4; j += 1) chalkText(c, sh.slice(j * per, j * per + per), x0, b.y + fs * (2.1 + j * 1.3), fs * 0.9, WHITE)
      return
    }
    case 'venn': {
      const { r, c: cs } = vennOf(b)
      const cols = [PINK, BLUE, YELLOW]
      cs.forEach((o, i) => {
        chalkRing(c, o.x, o.y, r, r, cols[i]!, K(0.15 + i * 0.35, 0.4), p * 0.5)
        if (ts > 0.55 + i * 0.35) chalkText(c, items[i] ?? '', o.x + (o.x - cx) * 0.55, o.y + (o.y - cy - r * 0.12) * 0.55, Math.min(fs * 1.1, r * 0.38), cols[i]!, 'center', r * 1.1)
      })
      if (ts > 1.4) {
        chalkText(c, d.a || '交集', cx, cy + r * 0.12, fit(d.a || '交集', r * 1.1, fs * 1.2), WHITE, 'center')
        chalkStar(c, cx + r * 0.75, cy - r * 0.8, fs * 0.4, YELLOW, (ts - 1.4) % 3 < 0.4 ? ((ts - 1.4) % 3) / 0.4 : 1)
      }
      return
    }
    case 'outline':
    case 'foundation': {
      const n = Math.max(1, Math.min(5, items.length))
      const NUM = ['一、', '二、', '三、', '四、', '五、']
      if (kind === 'outline') {
        const rh = b.h / n
        items.slice(0, n).forEach((s, i) => {
          const t0 = 0.15 + i * 0.4
          if (ts < t0) return
          const y = b.y + rh * (i + 0.5)
          const w = chalkText(c, NUM[i] + typed(s, prog(ts, t0, 0.3)), b.x, y, fit(NUM[i] + s, b.w * 0.45, rh * 0.55), i === 0 ? YELLOW : WHITE)
          chalkLine(c, b.x + w + p * 4, y, b.x + b.w * 0.95, y, alpha(WHITE, 0.45), K(t0 + 0.3, 0.4))
        })
        return
      }
      // 金字塔：从底往上一层层画，最底层是论点
      const top = { x: cx, y: b.y + p * 2 }
      const bl = { x: b.x + b.w * 0.05, y: b.y + b.h - p * 2 },
        br = { x: b.x + b.w * 0.95, y: b.y + b.h - p * 2 }
      chalkLine(c, bl.x, bl.y, br.x, br.y, WHITE, K(0.1, 0.25))
      chalkLine(c, bl.x, bl.y, top.x, top.y, WHITE, K(0.3, 0.3))
      chalkLine(c, br.x, br.y, top.x, top.y, WHITE, K(0.3, 0.3))
      items.slice(0, n).forEach((s, i) => {
        const t0 = 0.6 + i * 0.35
        if (ts < t0) return
        const yy = lerp(bl.y, top.y, (i + 1) / (n + 0.4))
        const half = (b.w * 0.45) * (1 - (i + 1) / (n + 0.4))
        if (i < n - 1) chalkLine(c, cx - half, yy, cx + half, yy, alpha(WHITE, 0.7), K(t0, 0.2))
        const ty = lerp(bl.y, top.y, (i + 0.5) / (n + 0.4))
        chalkText(c, s, cx, ty, fit(s, half * 1.6 + b.w * 0.1, (b.h / (n + 0.4)) * 0.5), i === 0 ? YELLOW : WHITE, 'center')
      })
      if (d.a && ts > n * 0.35 + 0.8) chalkText(c, d.a, b.x + b.w, b.y + fs * 0.5, fs * 0.8, BLUE, 'right')
      return
    }
    case 'reorder': {
      const n = Math.max(2, Math.min(5, items.length))
      const ord = orderOf(d.value, n)
      const rh = (b.h - fs * 1.4) / n
      const colW = b.w * 0.38
      chalkText(c, d.a || '原来', b.x + colW / 2, b.y + fs * 0.5, fs * 0.85, BLUE, 'center')
      chalkText(c, d.b || '改成', b.x + b.w - colW / 2, b.y + fs * 0.5, fs * 0.85, YELLOW, 'center')
      for (let i = 0; i < n; i += 1) {
        const y = b.y + fs * 1.4 + rh * (i + 0.5)
        if (ts > 0.2 + i * 0.2) chalkText(c, `${i + 1}. ${items[i] ?? ''}`, b.x, y, fit(`${i + 1}. ${items[i] ?? ''}`, colW, rh * 0.5), WHITE)
        const to = ord.indexOf(i)
        const ty = b.y + fs * 1.4 + rh * (to + 0.5)
        const t0 = 1 + i * 0.25
        chalkArrow(c, b.x + colW + p * 2, y, b.x + b.w - colW - p * 4, ty, to !== i ? PINK : alpha(WHITE, 0.6), K(t0, 0.25))
        if (ts > t0 + 0.25) chalkText(c, `${to + 1}. ${items[i] ?? ''}`, b.x + b.w - colW, ty, fit(`${to + 1}. ${items[i] ?? ''}`, colW, rh * 0.5), to === n - 1 ? YELLOW : WHITE)
      }
      return
    }
    case 'questions': {
      chalkRing(c, cx, cy, b.w * 0.14, b.h * 0.14, YELLOW, K(0.1, 0.4))
      chalkText(c, d.a || '主题', cx, cy, fit(d.a || '主题', b.w * 0.24, b.h * 0.18), YELLOW, 'center')
      const spots = [{ x: 0.02, y: 0.12 }, { x: 0.6, y: 0.12 }, { x: 0.02, y: 0.85 }, { x: 0.6, y: 0.85 }]
      items.slice(0, 4).forEach((s, i) => {
        const t0 = 0.4 + i * 0.45
        if (ts < t0) return
        const sp = spots[i]!
        const bob = Math.floor(ts * 2 + i) % 2 ? p : 0
        const x = b.x + sp.x * b.w,
          y = b.y + sp.y * b.h
        chalkText(c, '?', x, y - bob, fs * 1.4, PINK)
        chalkText(c, typed(s, prog(ts, t0, 0.35)), x + fs * 0.9, y, fit(s, b.w * 0.36, fs), WHITE)
        chalkLine(c, x + fs * 2, y + (sp.y < 0.5 ? fs * 0.6 : -fs * 0.6), lerp(x + fs * 2, cx, 0.5), lerp(y, cy, 0.5), alpha(WHITE, 0.4), K(t0 + 0.3, 0.2))
      })
      return
    }
    case 'pattern': {
      const key = d.a || '手'
      const n = Math.max(1, Math.min(5, items.length))
      const rh = b.h / n
      const lit = Math.min(n, Math.floor(Math.max(0, ts - 0.5) / 0.45) + 1)
      const rings: Array<{ x: number; y: number }> = []
      items.slice(0, n).forEach((s, i) => {
        if (ts < 0.1 + i * 0.15) return
        const y = b.y + rh * (i + 0.5)
        const size = fit(s, b.w * 0.82, rh * 0.5)
        const at = s.indexOf(key)
        const pre = at >= 0 ? s.slice(0, at) : s
        const w0 = chalkText(c, pre, b.x, y, size, WHITE)
        if (at < 0) return
        const kw = chalkText(c, key, b.x + w0, y, size, i < lit ? YELLOW : WHITE)
        chalkText(c, s.slice(at + key.length), b.x + w0 + kw, y, size, WHITE)
        if (i < lit) {
          chalkRing(c, b.x + w0 + kw / 2, y, kw * 0.7 + p * 2, size * 0.75, PINK, Math.min(1, (ts - 0.5 - i * 0.45) / 0.3))
          rings.push({ x: b.x + w0 + kw / 2, y })
        }
      })
      for (let i = 0; i < rings.length - 1; i += 1) chalkLine(c, rings[i]!.x, rings[i]!.y + fs * 0.6, rings[i + 1]!.x, rings[i + 1]!.y - fs * 0.6, PINK)
      return
    }
    case 'symbol': {
      const y = cy
      const a = d.a || '物件',
        bb = d.b || '含义'
      const sa = fit(a, b.w * 0.25, b.h * 0.3)
      if (ts > 0.1) chalkText(c, a, b.x + b.w * 0.13, y, sa, YELLOW, 'center')
      chalkRing(c, b.x + b.w * 0.13, y, b.w * 0.13, b.h * 0.25, YELLOW, K(0.3, 0.4), p * 0.5)
      chalkArrow(c, b.x + b.w * 0.28, y, b.x + b.w * 0.42, y, WHITE, K(0.7, 0.25))
      if (ts > 0.9) chalkText(c, items[0] || '象征', b.x + b.w * 0.35, y - fs * 0.9, fs * 0.8, BLUE, 'center')
      if (ts > 1) {
        const w = chalkText(c, typed(bb, prog(ts, 1, 0.5)), b.x + b.w * 0.45, y, fit(bb, b.w * 0.54, b.h * 0.3), WHITE)
        chalkLine(c, b.x + b.w * 0.45, y + fs * 0.8, b.x + b.w * 0.45 + w, y + fs * 0.8, PINK, K(1.6, 0.3))
        chalkLine(c, b.x + b.w * 0.45, y + fs * 0.8 + p * 3, b.x + b.w * 0.45 + w, y + fs * 0.8 + p * 3, PINK, K(1.8, 0.3))
      }
      return
    }
    case 'revise': {
      const n = Math.max(1, Math.min(4, items.length))
      const cur = Math.min(n - 1, Math.floor(Math.max(0, ts - 0.3) / 1))
      const rh = b.h / n
      items.slice(0, n).forEach((s, i) => {
        if (i > cur) return
        const y = b.y + rh * (i + 0.5)
        const size = fit(s, b.w * 0.85, rh * 0.5)
        if (i < cur) {
          // 擦过的旧稿：只剩一层粉笔灰
          g.save()
          g.globalAlpha *= 0.35
          const w = chalkText(c, s, b.x, y, size, WHITE)
          g.restore()
          chalkLine(c, b.x, y, b.x + w, y, PINK)
        } else chalkText(c, typed(s, prog(ts - cur, 0.3, 0.5)), b.x, y, size, YELLOW)
      })
      chalkText(c, `第 ${cur + 1} 稿`, b.x + b.w, b.y + fs * 0.5, fs * 0.8, BLUE, 'right')
      return
    }
    case 'dodont': {
      const n = items.length
      const at = splitAt(d.value, n)
      const mx = cx
      chalkLine(c, mx, b.y, mx, b.y + b.h, WHITE, K(0.1, 0.3))
      ;([[0, d.a || '避免', items.slice(0, at)], [1, d.b || '可以', items.slice(at)]] as Array<[number, string, string[]]>).forEach(([j, head, list]) => {
        const x = j ? mx + p * 4 : b.x
        chalkText(c, head, x + (b.w / 2 - p * 4) / 2, b.y + fs * 0.6, fs, j ? YELLOW : PINK, 'center')
        const rh = (b.h - fs * 1.6) / Math.max(1, list.length)
        list.forEach((s, i) => {
          const t0 = 0.4 + (j * list.length + i) * 0.3
          if (ts < t0) return
          const y = b.y + fs * 1.6 + rh * (i + 0.5)
          chalkText(c, j ? '✓' : '✗', x, y, Math.min(rh * 0.6, fs * 1.1), j ? YELLOW : PINK)
          chalkText(c, s, x + fs * 1.2, y, fit(s, b.w / 2 - fs * 1.6, rh * 0.5), WHITE)
        })
      })
      return
    }
    case 'hand': {
      const area = { x: b.x, y: b.y, w: b.w * 0.6, h: b.h }
      const bones = handBones(area)
      const lit = Math.floor(easeOut(K(0.2, 1.8)) * bones.length)
      bones.forEach((bb, i) => {
        if (i >= lit) return
        chalkBox(c, { x: snap(bb.x, p), y: snap(bb.y, p), w: Math.max(p * 2, snap(bb.w, p)), h: Math.max(p * 2, snap(bb.h, p)) }, i === lit - 1 ? YELLOW : WHITE, i === lit - 1 ? Math.min(1, ((ts - 0.2) * bones.length) % 1 + 0.4) : 1)
      })
      const total = Math.max(1, Math.round(Number(String(d.value ?? '27').replace(/\D/g, '')) || 27))
      const n = Math.min(total, Math.round((lit / bones.length) * total))
      chalkText(c, String(n), b.x + b.w * 0.8, cy - fs * 0.6, Math.min(b.h * 0.3, b.w * 0.15), YELLOW, 'center')
      chalkText(c, d.a || '块骨头', b.x + b.w * 0.8, cy + fs * 0.9, fs * 0.9, WHITE, 'center')
      if (lit >= bones.length) items.slice(0, 2).forEach((s, i) => chalkText(c, (i ? '· ' : '· ') + s, b.x + b.w * 0.66, b.y + b.h * (0.8 + i * 0.12), fs * 0.8, i ? PINK : BLUE))
      void paperCard
      return
    }
  }
}
