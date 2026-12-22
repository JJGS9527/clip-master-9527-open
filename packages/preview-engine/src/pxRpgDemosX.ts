/** 风格13「像素冒险榜」的专属零件 g26–g37（TED-Ed《好的引言的力量》字幕稿）：都画成 RPG 里的界面 */
import { drawPxIconC } from './pixelIcons'
import { easeOut, fitSize as fitK, lerp, prog, pxLine, pxPanel, pxText, shade, snap, sparkle, stepped, type Box } from './pixelKit'
import type { PxDemoData } from './pixelDemos'
import { handBones, orderOf, pairOf, splitAt, typed, vennOf } from './pxStyleKit'
import { GOLD, NAVY, RBODY, RUI, WHITE, chest, dimOf, rpal, segBar, type RCtx } from './pxRpgChrome'

export const RPG_DEMOS_X: Array<[string, string]> = [
  ['g26', '鱼钩钓起第一句（读者上钩）'],
  ['g27', '图书馆三本古书，翻开露出第一句'],
  ['g28', '三颗宝石合成（意象 + 情节 + 情感）'],
  ['g29', '地牢四层逐层解锁'],
  ['g30', '队伍换阵（出场顺序重排）'],
  ['g31', '城墙从地基往上砌'],
  ['g32', 'NPC 头顶冒出问号任务'],
  ['g33', '线索收集（同一个符号连成线）'],
  ['g34', '道具鉴定：A 的真正含义是 B'],
  ['g35', '装备强化 +1 +2 +3'],
  ['g36', '陷阱 ✗ / 宝藏 ✓ 两条路'],
  ['g37', '骨头碎片收集 27/27']
]
export const RPG_TITLES_X: Record<string, [string, string]> = {
  hook: ['钓鱼', 'target'], books: ['古书', 'book'], venn: ['宝石合成', 'star'], outline: ['地牢', 'layers'], reorder: ['换阵', 'user'], foundation: ['筑城', 'layers'],
  questions: ['新任务', 'chat'], pattern: ['线索', 'search'], symbol: ['鉴定', 'search'], revise: ['强化', 'star'], dodont: ['岔路', 'flag'], hand: ['碎片收集', 'cube']
}
const fitSize = (g: CanvasRenderingContext2D, s: string, w: number, h: number, wt: number | string, fam: string): number => fitK(g, s, w, h, wt, fam, 0.05)

export function rpgDemoX(c: RCtx, inner: Box, d: PxDemoData & { items: string[] }, kind: string, ts: number): void {
  const { g, p, f } = c
  const P = rpal(f)
  const items = d.items
  const fs = Math.max(p * 4, Math.min(inner.h * 0.2, inner.w * 0.06))
  const T = (t: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', maxW?: number): number => pxText(g, t, x, y, size, { family: RBODY(f), weight: 900, color, align, maxW })
  const fit = (s: string, w: number, h: number): number => fitSize(g, s, w, h, 900, RBODY(f))
  const slot = (b: Box, on: boolean): Box => pxPanel(g, b, p, { fill: shade(NAVY(f), 0.12), line: on ? GOLD(f) : shade(NAVY(f), 0.4), lw: on ? 2 : 1, notch: 1 })
  const dim = dimOf(f)
  const cx = inner.x + inner.w / 2,
    cy = inner.y + inner.h / 2
  switch (kind) {
    case 'hook': {
      // 鱼竿从上面垂线，钩住「第一句」往上提，下面冒出读者反应
      const lineX = inner.x + inner.w * 0.3
      const k = easeOut(prog(ts, 0.2, 0.8))
      const lift = stepped(prog(ts, 1, 0.5), 4)
      const hookY = lerp(inner.y, inner.y + inner.h * 0.55, k) - lift * inner.h * 0.2
      pxLine(g, lineX, inner.y, lineX, hookY, p, WHITE)
      g.fillStyle = GOLD(f)
      g.fillRect(snap(lineX - p, p), snap(hookY, p), p * 2, p * 4)
      g.fillRect(snap(lineX - p * 3, p), snap(hookY + p * 3, p), p * 2, p * 2)
      const sb = slot({ x: lineX - inner.w * 0.25, y: hookY + p * 5, w: inner.w * 0.5, h: inner.h * 0.26 }, lift >= 1)
      T(d.a || '第一句', sb.x + sb.w / 2, sb.y + sb.h / 2, fit(d.a || '第一句', sb.w * 0.85, sb.h * 0.5), GOLD(f), 'center')
      items.forEach((s, i) => {
        if (ts < 1.3 + i * 0.35) return
        const y = inner.y + inner.h * (0.15 + i * 0.28)
        T('！' + s, inner.x + inner.w * 0.6, y, fit('！' + s, inner.w * 0.4, inner.h * 0.18), i % 2 ? WHITE : GOLD(f))
      })
      if (lift >= 1 && Math.floor(ts * 3) % 2) sparkle(g, lineX + inner.w * 0.22, hookY, p, WHITE, 2)
      return
    }
    case 'books': {
      const n = Math.max(1, Math.min(3, items.length))
      const cur = Math.floor(Math.max(0, ts - 0.3) / 1.6) % n
      const bw = inner.w / n
      items.slice(0, n).forEach((s, i) => {
        const [name, first] = pairOf(s)
        const on = i === cur
        const bb = slot({ x: inner.x + i * bw + p, y: inner.y, w: bw - p * 2, h: inner.h }, on)
        drawPxIconC(g, 'book', bb.x + bb.w / 2, bb.y + bb.h * 0.22 - (on ? (Math.floor(ts * 2) % 2) * p : 0), Math.min(bb.w * 0.4, bb.h * 0.3), on ? f.look.ip : { ...f.look.ip, a: dim })
        T(name, bb.x + bb.w / 2, bb.y + bb.h * 0.48, fit(name, bb.w * 0.9, bb.h * 0.12), on ? GOLD(f) : WHITE, 'center')
        if (on) {
          const sh = typed(first, prog(ts - cur * 1.6, 0.4, 0.8))
          const per = Math.max(3, Math.floor(bb.w / (fs * 0.8)))
          for (let j = 0; j * per < sh.length && j < 3; j += 1) T(sh.slice(j * per, j * per + per), bb.x + p * 2, bb.y + bb.h * (0.64 + j * 0.13), fs * 0.72, WHITE)
        }
      })
      return
    }
    case 'venn': {
      const { r, c: cs } = vennOf(inner)
      const cols = ['#E2574C', '#4FA3E0', '#6CB33F']
      const merge = stepped(prog(ts, 1.4, 0.6), 6)
      cs.forEach((o, i) => {
        if (prog(ts, 0.15 + i * 0.35, 0.2) <= 0) return
        const x = lerp(o.x, cx, merge * 0.4),
          y = lerp(o.y, cy, merge * 0.4)
        const s = r * 0.9
        pxPanel(g, { x: x - s / 2, y: y - s * 0.35, w: s, h: s * 0.7 }, p, { fill: cols[i]!, line: shade(P.line, -0.3), notch: 4, hi: WHITE })
        T(items[i] ?? '', x, y, fit(items[i] ?? '', s * 0.8, s * 0.3), WHITE, 'center')
      })
      if (merge >= 1) {
        const lb = slot({ x: cx - r * 0.6, y: inner.y + inner.h - fs * 1.8, w: r * 1.2, h: fs * 1.6 }, true)
        T(d.a || '合成', lb.x + lb.w / 2, lb.y + lb.h / 2, fit(d.a || '合成', lb.w * 0.9, lb.h * 0.6), GOLD(f), 'center')
        sparkle(g, cx, cy - r * 0.6, p, WHITE, 2 + (Math.floor(ts * 4) % 2))
      }
      return
    }
    case 'outline':
    case 'foundation': {
      const n = Math.max(1, Math.min(5, items.length))
      const rh = inner.h / n
      const open = Math.min(n, Math.floor(Math.max(0, ts - 0.2) / 0.5) + 1)
      items.slice(0, n).forEach((s, i) => {
        const row = kind === 'foundation' ? n - 1 - i : i
        const w = kind === 'foundation' ? inner.w * (1 - i * 0.15) : inner.w
        const bb = { x: kind === 'foundation' ? cx - w / 2 : inner.x, y: inner.y + row * rh + p, w, h: rh - p * 2 }
        if (kind === 'foundation') {
          if (i >= open) return
          g.fillStyle = shade('#8A8A8A', -0.1 * i)
          g.fillRect(snap(bb.x, p), snap(bb.y, p), snap(bb.w, p), snap(bb.h, p))
          g.fillStyle = shade('#8A8A8A', 0.25)
          for (let x = bb.x; x < bb.x + bb.w; x += p * 6) g.fillRect(snap(x + (row % 2) * p * 3, p), snap(bb.y, p), p, snap(bb.h, p))
          T(s, bb.x + bb.w / 2, bb.y + bb.h / 2, fit(s, bb.w * 0.7, bb.h * 0.55), i === 0 ? GOLD(f) : WHITE, 'center')
          return
        }
        const on = i < open
        const sb = slot(bb, i === open - 1)
        drawPxIconC(g, on ? 'check' : 'pin', sb.x + sb.h * 0.5, sb.y + sb.h / 2, sb.h * 0.6, on ? f.look.ip : { ...f.look.ip, a: dim, o: dim })
        pxText(g, `B${i + 1}`, sb.x + sb.h * 1.1, sb.y + sb.h / 2, Math.min(sb.h * 0.45, fs * 0.8), { family: RUI(f), color: GOLD(f) })
        T(on ? s : '？？？', sb.x + sb.h * 2.4, sb.y + sb.h / 2, fit(s, sb.w * 0.6, sb.h * 0.5), on ? WHITE : dim)
      })
      if (kind === 'foundation' && d.a && open >= n) T(d.a, cx, inner.y + fs * 0.3, fs * 0.8, GOLD(f), 'center')
      return
    }
    case 'reorder': {
      const n = Math.max(2, Math.min(5, items.length))
      const ord = orderOf(d.value, n)
      const k = stepped(easeOut(prog(ts, 1.2, 0.8)), 8)
      const cw = inner.w / n
      T(k < 0.5 ? d.a || '原阵' : d.b || '新阵', cx, inner.y + fs * 0.5, fs * 0.85, GOLD(f), 'center')
      for (let i = 0; i < n; i += 1) {
        const to = ord.indexOf(i)
        const x = inner.x + lerp(i, to, k) * cw
        const jump = to !== i && k > 0 && k < 1 ? -Math.sin(k * Math.PI) * inner.h * 0.2 : 0
        const sb = slot({ x: x + p, y: inner.y + fs * 1.2 + jump, w: cw - p * 2, h: inner.h - fs * 1.2 }, to === n - 1 && k >= 1)
        drawPxIconC(g, ['user', 'star', 'heart', 'rocket', 'bulb'][i % 5]!, sb.x + sb.w / 2, sb.y + sb.h * 0.35, Math.min(sb.w * 0.5, sb.h * 0.35), f.look.ip)
        T(items[i] ?? '', sb.x + sb.w / 2, sb.y + sb.h * 0.75, fit(items[i] ?? '', sb.w * 0.9, sb.h * 0.2), WHITE, 'center')
        pxText(g, String((k >= 1 ? to : i) + 1), sb.x + p * 3, sb.y + p * 4, fs * 0.6, { family: RUI(f), color: GOLD(f) })
      }
      return
    }
    case 'questions': {
      const n = Math.min(3, items.length)
      const npcX = inner.x + inner.w * 0.15
      drawPxIconC(g, 'user', npcX, cy + inner.h * 0.15, Math.min(inner.h * 0.4, inner.w * 0.18), f.look.ip)
      T(d.a || 'NPC', npcX, inner.y + inner.h * 0.92, fs * 0.8, GOLD(f), 'center')
      const bang = Math.floor(ts * 3) % 2 ? -p : 0
      pxText(g, '?', npcX, inner.y + inner.h * 0.22 + bang, inner.h * 0.25, { family: RUI(f), weight: 700, color: GOLD(f), align: 'center' })
      const rh = inner.h / Math.max(1, n)
      items.slice(0, n).forEach((s, i) => {
        if (ts < 0.4 + i * 0.5) return
        const sb = slot({ x: inner.x + inner.w * 0.32, y: inner.y + i * rh + p, w: inner.w * 0.68, h: rh - p * 2 }, Math.floor(ts / 0.9) % n === i)
        pxText(g, `任务 ${i + 1}`, sb.x + p * 2, sb.y + sb.h * 0.28, Math.min(sb.h * 0.25, fs * 0.6), { family: RUI(f), color: GOLD(f) })
        T(typed(s, prog(ts, 0.4 + i * 0.5, 0.4)), sb.x + p * 2, sb.y + sb.h * 0.66, fit(s, sb.w * 0.92, sb.h * 0.36), WHITE)
      })
      return
    }
    case 'pattern': {
      const key = d.a || '手'
      const n = Math.max(1, Math.min(4, items.length))
      const got = Math.min(n, Math.floor(Math.max(0, ts - 0.4) / 0.45) + 1)
      const rh = inner.h / n
      const pts: Array<{ x: number; y: number }> = []
      items.slice(0, n).forEach((s, i) => {
        const sb = slot({ x: inner.x, y: inner.y + i * rh + p, w: inner.w * 0.78, h: rh - p * 2 }, i === got - 1)
        const on = i < got
        drawPxIconC(g, on ? 'star' : 'search', sb.x + sb.h * 0.5, sb.y + sb.h / 2, sb.h * 0.55, on ? f.look.ip : { ...f.look.ip, y: dim, a: dim })
        T(on ? s : '？？？', sb.x + sb.h, sb.y + sb.h / 2, fit(s, sb.w - sb.h * 1.2, sb.h * 0.5), on ? WHITE : dim)
        if (on) pts.push({ x: inner.x + inner.w * 0.9, y: sb.y + sb.h / 2 })
      })
      pts.forEach((pt, i) => {
        if (i) pxLine(g, pt.x, pts[i - 1]!.y, pt.x, pt.y, p, GOLD(f))
        pxPanel(g, { x: pt.x - p * 4, y: pt.y - p * 4, w: p * 8, h: p * 8 }, p, { fill: GOLD(f), line: WHITE, notch: 2 })
      })
      if (got >= n) T(`线索：${key}`, inner.x + inner.w * 0.9, inner.y + fs * 0.4, fs * 0.75, GOLD(f), 'center')
      return
    }
    case 'symbol': {
      const w = inner.w * 0.4
      const sb = slot({ x: inner.x, y: inner.y, w, h: inner.h }, false)
      drawPxIconC(g, 'cube', sb.x + sb.w / 2, sb.y + sb.h * 0.38, Math.min(sb.w, sb.h) * 0.4, f.look.ip)
      T(d.a || '道具', sb.x + sb.w / 2, sb.y + sb.h * 0.8, fit(d.a || '道具', sb.w * 0.8, sb.h * 0.2), WHITE, 'center')
      const k = prog(ts, 0.6, 0.8)
      const rb = slot({ x: inner.x + w + p * 4, y: inner.y, w: inner.w - w - p * 4, h: inner.h }, k >= 1)
      pxText(g, '鉴定中…', rb.x + p * 3, rb.y + fs * 0.7, fs * 0.7, { family: RUI(f), color: dim })
      segBar(g, { x: rb.x + p * 3, y: rb.y + rb.h * 0.3, w: rb.w - p * 6, h: p * 3 }, p, k, GOLD(f), shade(NAVY(f), 0.25))
      if (k >= 1) {
        pxText(g, (items[0] || '象征') + '：', rb.x + p * 3, rb.y + rb.h * 0.5, fs * 0.75, { family: RUI(f), color: GOLD(f) })
        T(d.b || '含义', rb.x + p * 3, rb.y + rb.h * 0.75, fit(d.b || '含义', rb.w * 0.9, rb.h * 0.22), WHITE)
        if (Math.floor(ts * 3) % 2) sparkle(g, rb.x + rb.w - p * 4, rb.y + p * 4, p, GOLD(f), 2)
      }
      return
    }
    case 'revise': {
      const n = Math.max(1, Math.min(4, items.length))
      const cur = Math.min(n - 1, Math.floor(Math.max(0, ts - 0.3) / 0.9))
      const sb = slot({ x: inner.x, y: inner.y, w: inner.w * 0.3, h: inner.h }, true)
      drawPxIconC(g, 'pencil', sb.x + sb.w / 2, sb.y + sb.h * 0.4, Math.min(sb.w, sb.h) * 0.45, f.look.ip)
      pxText(g, '+' + cur, sb.x + sb.w / 2, sb.y + sb.h * 0.82, Math.min(sb.h * 0.2, sb.w * 0.3), { family: RUI(f), weight: 700, color: GOLD(f), align: 'center' })
      const rh = inner.h / n
      items.slice(0, n).forEach((s, i) => {
        if (i > cur) return
        const y = inner.y + rh * (i + 0.5)
        const w = T(s, inner.x + inner.w * 0.34, y, fit(s, inner.w * 0.64, rh * 0.5), i < cur ? dim : GOLD(f))
        if (i < cur) {
          g.fillStyle = '#E2574C'
          g.fillRect(snap(inner.x + inner.w * 0.34, p), snap(y, p), snap(w, p), p * 2)
        }
      })
      if ((ts - 0.3) % 0.9 < 0.2 && ts > 1.1) sparkle(g, sb.x + sb.w - p * 3, sb.y + p * 3, p, WHITE, 2)
      return
    }
    case 'dodont': {
      const n = items.length
      const at = splitAt(d.value, n)
      const half = (inner.w - p * 4) / 2
      ;([[0, d.a || '陷阱', items.slice(0, at)], [1, d.b || '宝藏', items.slice(at)]] as Array<[number, string, string[]]>).forEach(([j, head, list]) => {
        const x = inner.x + j * (half + p * 4)
        pxText(g, head, x + half / 2, inner.y + fs * 0.6, fs * 0.9, { family: RUI(f), weight: 700, color: j ? GOLD(f) : '#E2574C', align: 'center' })
        const rh = (inner.h - fs * 1.4) / Math.max(1, list.length)
        list.forEach((s, i) => {
          const t0 = 0.3 + (j * list.length + i) * 0.3
          if (ts < t0) return
          const sb = slot({ x, y: inner.y + fs * 1.4 + i * rh, w: half, h: rh - p * 2 }, false)
          if (j) chest(g, sb.x + sb.h * 0.5, sb.y + sb.h / 2, sb.h * 0.6, ts > t0 + 0.3 ? 1 : 0, GOLD(f), p)
          else pxText(g, '✗', sb.x + sb.h * 0.5, sb.y + sb.h / 2, sb.h * 0.6, { family: RUI(f), weight: 700, color: '#E2574C', align: 'center' })
          T(s, sb.x + sb.h, sb.y + sb.h / 2, fit(s, sb.w - sb.h * 1.1, sb.h * 0.5), j ? WHITE : dim)
        })
      })
      return
    }
    case 'hand': {
      const area = { x: inner.x, y: inner.y, w: inner.w * 0.58, h: inner.h }
      const bones = handBones(area)
      const lit = Math.floor(easeOut(prog(ts, 0.2, 1.6)) * bones.length)
      bones.forEach((bb, i) => {
        const on = i < lit
        pxPanel(g, bb, Math.max(1, p * 0.5), { fill: on ? (i === lit - 1 ? GOLD(f) : '#F2EAD6') : shade(NAVY(f), 0.2), line: on ? GOLD(f) : shade(NAVY(f), 0.4), notch: 1 })
      })
      const total = Math.max(1, Math.round(Number(String(d.value ?? '27').replace(/\D/g, '')) || 27))
      const n = Math.min(total, Math.round((lit / bones.length) * total))
      pxText(g, `${n}/${total}`, inner.x + inner.w * 0.8, cy - fs * 0.5, Math.min(inner.h * 0.25, inner.w * 0.11), { family: RUI(f), weight: 700, color: GOLD(f), align: 'center' })
      T(d.a || '块骨头', inner.x + inner.w * 0.8, cy + fs * 0.8, fs * 0.8, WHITE, 'center')
      segBar(g, { x: inner.x + inner.w * 0.64, y: cy + fs * 1.8, w: inner.w * 0.32, h: p * 3 }, p, lit / bones.length, GOLD(f), shade(NAVY(f), 0.25))
      if (lit >= bones.length) items.slice(0, 2).forEach((s, i) => T(`解锁：${s}`, inner.x + inner.w * 0.64, inner.y + inner.h * (0.15 + i * 0.12), fs * 0.7, i ? WHITE : GOLD(f)))
      return
    }
  }
}
