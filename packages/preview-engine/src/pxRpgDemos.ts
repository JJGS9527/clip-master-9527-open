/** 风格13「像素冒险榜」的 MG 演示：25 类各画成 RPG 里的一样东西（g01–g25） */
import { drawPxIconC } from './pixelIcons'
import { clamp01, easeOut, fitSize as fitK, hash, lerp, prog, pxLine, pxPanel, pxText, shade, snap, sparkle, stepped, type Box } from './pixelKit'
/** 字放不下时可以缩到很小（不保底），不会冲出块 */
const fitSize = (g: CanvasRenderingContext2D, s: string, w: number, h: number, wt: number | string, fam: string): number => fitK(g, s, w, h, wt, fam, 0.05)
import type { PxScene } from './pixelScene'
import { EXTRA_KINDS, demoData, demoKind, drawPic, kvOf, numOf, typed } from './pxStyleKit'
import { RPG_DEMOS_X, RPG_TITLES_X, rpgDemoX } from './pxRpgDemosX'
import { GOLD, NAVY, RBODY, RUI, WHITE, chest, dimOf, rpal, rwin, segBar, type RCtx } from './pxRpgChrome'

export const RPG_DEMOS: Array<[string, string]> = [
  ['g01', '任务日志（目标逐条打勾）'],
  ['g02', '属性面板（格子能量条）'],
  ['g03', '等级成长曲线'],
  ['g04', '经验条分格涨满'],
  ['g05', '每日任务 + 金币奖励'],
  ['g06', '技能冷却圆环'],
  ['g07', '关卡地图（小旗一路推进）'],
  ['g08', '装备对比（▲ 属性提升）'],
  ['g09', '地下城一层层往下'],
  ['g10', '签到日历（盖金币）'],
  ['g11', '沙漏倒计时'],
  ['g12', '金币滚动计数'],
  ['g13', '英雄领奖台'],
  ['g14', '寻宝图（虚线走到 X）'],
  ['g15', 'NPC 对话'],
  ['g16', '关卡选择（星级）'],
  ['g17', '迷雾地图：拨开前后'],
  ['g18', '技能树（节点逐个点亮）'],
  ['g19', '航海路线'],
  ['g20', '怒气值仪表'],
  ['g21', '回合轮盘'],
  ['g22', '通关评级 S / A / B'],
  ['g23', '体力药水瓶'],
  ['g24', '背包整理（道具归位）'],
  ['g25', '战斗回放屏'],
  ...RPG_DEMOS_X
]
const TITLES: Record<string, [string, string]> = {
  steps: ['任务日志', 'clipboard'], bars: ['属性面板', 'chart'], growth: ['成长曲线', 'chart'], segbar: ['经验值', 'star'], check: ['每日任务', 'check'], ring: ['技能冷却', 'clock'],
  time: ['关卡地图', 'flag'], versus: ['装备对比', 'cube'], funnel: ['地下城', 'layers'], calendar: ['签到', 'calendar'], clock: ['限时挑战', 'clock'], counter: ['金币', 'coin'],
  podium: ['英雄榜', 'trophy'], search: ['寻宝图', 'search'], chat: ['NPC 对话', 'chat'], video: ['关卡选择', 'film'], slider: ['探索地图', 'pin'], tree: ['技能树', 'layers'],
  route: ['航海图', 'pin'], gauge: ['怒气值', 'target'], cycle: ['回合', 'gear'], rate: ['通关评级', 'trophy'], battery: ['体力', 'heart'], files: ['背包整理', 'cube'], player: ['战斗回放', 'play']
}
const NODE_ICONS = ['star', 'bulb', 'rocket', 'target', 'gear', 'heart']

export function rpgDemo(c: RCtx, b: Box, s: PxScene, ts: number): void {
  const { g, p, f } = c
  const P = rpal(f)
  const d = demoData(s)
  const kind = demoKind(s.demo)
  const items = d.items
  const [title, icon] = TITLES[kind] ?? RPG_TITLES_X[kind] ?? TITLES.steps!
  const inner = rwin(c, b, d.title || title, icon)
  if (EXTRA_KINDS.has(kind)) return rpgDemoX(c, inner, d, kind, ts)
  const fs = Math.max(p * 4, Math.min(inner.h * 0.2, inner.w * 0.06))
  const T = (t: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', maxW?: number): number => pxText(g, t, x, y, size, { family: RBODY(f), weight: 900, color, align, maxW })
  const dim = dimOf(f)
  const cx = inner.x + inner.w / 2,
    cy = inner.y + inner.h / 2
  const v = (dflt: number): number => numOf(d.value, dflt)
  const dots = (x0: number, y0: number, x1: number, y1: number, on: boolean, step = 0.08): void => {
    for (let q = 0; q < 1; q += step) {
      g.fillStyle = on ? GOLD(f) : dim
      g.fillRect(snap(lerp(x0, x1, q), p), snap(lerp(y0, y1, q), p), p * 2, p * 2)
    }
  }
  switch (kind) {
    case 'steps':
    case 'check':
    case 'files': {
      const n = Math.max(1, Math.min(5, items.length))
      if (kind === 'files') {
        const cw = inner.w / n
        const cur = Math.floor(Math.max(0, ts - 0.3) / 0.8) % n
        items.slice(0, n).forEach((t, i) => {
          const sb = { x: inner.x + i * cw + p, y: inner.y + inner.h * 0.45, w: cw - p * 2, h: inner.h * 0.5 }
          pxPanel(g, sb, p, { fill: shade(NAVY(f), 0.12), line: i === cur ? GOLD(f) : shade(NAVY(f), 0.4), notch: 1 })
          T(t, sb.x + sb.w / 2, sb.y + sb.h * 0.75, Math.min(fs, sb.h * 0.25), WHITE, 'center', sb.w)
        })
        const k = (Math.max(0, ts - 0.3) % 0.8) / 0.8
        drawPxIconC(g, NODE_ICONS[cur % 6]!, lerp(cx, inner.x + cw * (cur + 0.5), stepped(k, 6)), lerp(inner.y + inner.h * 0.15, inner.y + inner.h * 0.6, stepped(k, 6)), inner.h * 0.22, f.look.ip)
        return
      }
      const rh = inner.h / (n + (kind === 'steps' ? 0.8 : 0))
      const done = Math.min(n, Math.floor(Math.max(0, ts - 0.4) / 0.7))
      if (kind === 'steps') T(`进度 ${done}/${n}`, inner.x + inner.w, inner.y + rh * 0.3, fs * 0.8, GOLD(f), 'right')
      items.slice(0, n).forEach((t, i) => {
        const y = inner.y + rh * (i + (kind === 'steps' ? 1.2 : 0.5))
        const dd = snap(Math.min(rh * 0.7, p * 12), p)
        pxPanel(g, { x: inner.x, y: y - dd / 2, w: dd, h: dd }, p, { fill: i < done ? P.accent : NAVY(f), line: WHITE, notch: 0 })
        if (i < done) drawPxIconC(g, 'check', inner.x + dd / 2, y, dd, { ...f.look.ip, o: WHITE })
        if (i === done && Math.floor(ts * 3) % 2) pxText(g, '▶', inner.x - p * 2, y, dd * 0.6, { family: RUI(f), color: GOLD(f), align: 'right' })
        T(t, inner.x + dd + p * 3, y, Math.min(rh * 0.72, fs * 1.3), i < done ? dim : WHITE, 'left', inner.w - dd - p * 14)
        if (kind === 'check') {
          drawPxIconC(g, 'coin', inner.x + inner.w - fs * 2, y, fs, f.look.ip)
          T('+' + (i + 1) * 10, inner.x + inner.w, y, fs * 0.8, GOLD(f), 'right')
        }
      })
      return
    }
    case 'bars':
    case 'growth': {
      const rows = items.map(kvOf)
      const vals = rows.map((r, i) => (Number.isFinite(r[1]) ? r[1] : ((i + 1) / rows.length) * 100))
      const max = Math.max(1, ...vals)
      if (kind === 'growth') {
        const ch = { x: inner.x + p * 2, y: inner.y + fs * 0.5, w: inner.w - p * 4, h: inner.h - fs * 2 }
        const pts = vals.map((vv, i) => ({ x: ch.x + (ch.w * (i + 0.5)) / vals.length, y: ch.y + ch.h * (1 - vv / max) }))
        const k = prog(ts, 0.2, 1.2) * (pts.length - 1)
        for (let i = 0; i < pts.length - 1 && i <= k; i += 1) pxLine(g, pts[i]!.x, pts[i]!.y, lerp(pts[i]!.x, pts[i + 1]!.x, Math.min(1, k - i)), lerp(pts[i]!.y, pts[i + 1]!.y, Math.min(1, k - i)), p, GOLD(f))
        pts.forEach((pt, i) => {
          if (i > k + 0.01) return
          drawPxIconC(g, 'star', pt.x, pt.y, fs * 0.9, f.look.ip)
          T(`LV.${i + 1} ${rows[i]?.[0] ?? ''}`, pt.x, ch.y + ch.h + fs * 0.8, fs * 0.7, WHITE, 'center', ch.w / pts.length)
        })
        const tip = pts[Math.min(pts.length - 1, Math.floor(k))]!
        if (Math.floor(ts * 3) % 2) sparkle(g, tip.x + fs, tip.y - fs * 0.5, p, WHITE, 2)
        return
      }
      const rh = inner.h / Math.max(1, rows.length)
      const cols = ['#E2574C', '#4FA3E0', P.accent, GOLD(f), '#B07ACC']
      rows.forEach(([name], i) => {
        const y = inner.y + rh * (i + 0.5)
        T(name, inner.x, y, Math.min(rh * 0.5, fs), WHITE, 'left', inner.w * 0.26)
        const k = stepped(easeOut(prog(ts, 0.2 + i * 0.15, 0.7)), 10) * (vals[i]! / max)
        segBar(g, { x: inner.x + inner.w * 0.28, y: snap(y - rh * 0.18, p), w: inner.w * 0.58, h: snap(Math.max(p * 2, rh * 0.36), p) }, p, k + 0.015 * Math.sin(ts * 4 + i), cols[i % cols.length]!, shade(NAVY(f), 0.25))
        T(String(Math.round(k * max)), inner.x + inner.w, y, Math.min(rh * 0.5, fs), GOLD(f), 'right')
      })
      return
    }
    case 'segbar':
    case 'counter': {
      const target = v(kind === 'counter' ? 12800 : 72)
      const k = easeOut(prog(ts, 0.2, 1.4))
      if (kind === 'counter') {
        const coin = Math.min(inner.h * 0.5, inner.w * 0.25)
        drawPxIconC(g, 'coin', inner.x + coin * 0.7, cy - (Math.floor(ts * 3) % 2) * p, coin, f.look.ip)
        const num = Math.round(target * k).toLocaleString('en-US')
        T(num, inner.x + coin * 1.4, cy, fitSize(g, '0'.repeat(num.length), inner.w - coin * 1.6, inner.h * 0.45, 900, RBODY(f)), GOLD(f))
        T(d.a || '金币', inner.x + inner.w, inner.y + inner.h * 0.9, fs * 0.8, WHITE, 'right')
        for (let i = 0; i < 3; i += 1) {
          const q = (ts * 1.2 + i / 3) % 1
          drawPxIconC(g, 'coin', inner.x + coin * 0.7 + (i - 1) * coin * 0.4, cy - coin * 0.6 - q * inner.h * 0.3, coin * 0.3, f.look.ip)
        }
        return
      }
      T(d.a || '经验值', inner.x, inner.y + fs * 0.6, fs * 0.8, GOLD(f))
      T(String(Math.round(target * k)), cx, inner.y + inner.h * 0.45, Math.min(inner.h * 0.4, inner.w * 0.25), WHITE, 'center')
      segBar(g, { x: inner.x, y: snap(inner.y + inner.h * 0.75, p), w: inner.w, h: snap(Math.max(p * 3, inner.h * 0.12), p) }, p, clamp01((target / 100) * k), '#4FA3E0', shade(NAVY(f), 0.25))
      if (k >= 1 && Math.floor(ts * 3) % 2) T('+EXP', inner.x + inner.w, inner.y + inner.h * 0.92, fs * 0.8, P.accent, 'right')
      return
    }
    case 'ring':
    case 'gauge':
    case 'battery': {
      const target = clamp01(v(kind === 'battery' ? 75 : kind === 'gauge' ? 80 : 68) / 100)
      const k = easeOut(prog(ts, 0.2, 1.3)) * target
      if (kind === 'battery') {
        const bw = Math.min(inner.w * 0.3, inner.h * 0.6),
          bh = inner.h * 0.8
        const bx = inner.x + inner.w * 0.25 - bw / 2,
          by = inner.y + inner.h * 0.15
        pxPanel(g, { x: bx + bw * 0.3, y: by - p * 3, w: bw * 0.4, h: p * 5 }, p, { fill: '#8A5A2B', line: WHITE, notch: 0 })
        const bi = pxPanel(g, { x: bx, y: by, w: bw, h: bh }, p, { fill: shade(NAVY(f), 0.15), line: WHITE, notch: 3 })
        const lh = snap(bi.h * k, p)
        g.fillStyle = '#E2574C'
        g.fillRect(bi.x, bi.y + bi.h - lh, bi.w, lh)
        g.fillStyle = 'rgba(255,255,255,0.5)'
        const bub = (ts * 0.8) % 1
        g.fillRect(snap(bi.x + bi.w * 0.4, p), snap(bi.y + bi.h - lh * bub, p), p * 2, p * 2)
        T(Math.round(k * 100) + '%', inner.x + inner.w * 0.68, cy - fs * 0.4, fs * 1.6, WHITE, 'center')
        T(d.a || '体力', inner.x + inner.w * 0.68, cy + fs * 1.2, fs * 0.8, GOLD(f), 'center')
        return
      }
      const r = Math.min(inner.w * 0.28, inner.h * 0.4)
      const ox = inner.x + inner.w * 0.3
      const span = kind === 'gauge' ? Math.PI * 1.2 : Math.PI * 2
      const a0 = kind === 'gauge' ? Math.PI * 0.9 : -Math.PI / 2
      const segs = 28
      for (let i = 0; i < segs; i += 1) {
        const a = a0 + (span * i) / segs
        g.fillStyle = i / segs < k ? (kind === 'gauge' ? (i / segs > 0.7 ? '#E2574C' : GOLD(f)) : '#4FA3E0') : shade(NAVY(f), 0.3)
        g.fillRect(snap(ox + Math.cos(a) * r, p), snap(cy + Math.sin(a) * r, p), p * 3, p * 3)
      }
      if (kind === 'gauge') {
        const a = a0 + span * k + Math.sin(ts * 5) * 0.04
        pxLine(g, ox, cy, ox + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8, p, '#E2574C')
      } else drawPxIconC(g, 'star', ox, cy, r * 0.8, f.look.ip)
      T(Math.round(k * 100) + '%', inner.x + inner.w * 0.75, cy - fs * 0.4, fs * 1.5, WHITE, 'center')
      T(d.a || (kind === 'gauge' ? '怒气' : '冷却'), inner.x + inner.w * 0.75, cy + fs * 1.1, fs * 0.8, GOLD(f), 'center')
      return
    }
    case 'time':
    case 'route':
    case 'video': {
      const n = Math.max(2, Math.min(5, items.length))
      const cur = Math.min(n - 1, Math.floor(Math.max(0, ts - 0.3) / 0.9))
      if (kind === 'video') {
        const cw = inner.w / n
        items.slice(0, n).forEach((t, i) => {
          const tb = { x: inner.x + i * cw + p, y: inner.y + inner.h * 0.1, w: cw - p * 2, h: inner.h * 0.6 }
          const blink = i === cur && Math.floor(ts * 4) % 2 === 0
          const ti = pxPanel(g, tb, p, { fill: i <= cur ? shade(P.accent, -0.1) : shade(NAVY(f), 0.15), line: blink ? GOLD(f) : WHITE, notch: 1 })
          T(`${i + 1}`, ti.x + ti.w / 2, ti.y + ti.h * 0.4, ti.h * 0.4, WHITE, 'center')
          for (let s2 = 0; s2 < 3; s2 += 1) drawPxIconC(g, 'star', ti.x + ti.w / 2 + (s2 - 1) * ti.w * 0.28, ti.y + ti.h * 0.8, ti.w * 0.22, i < cur ? f.look.ip : { ...f.look.ip, y: dim, Y: dim })
          T(t, tb.x + tb.w / 2, inner.y + inner.h * 0.86, Math.min(fs, inner.h * 0.12), i === cur ? GOLD(f) : WHITE, 'center', tb.w)
        })
        return
      }
      if (kind === 'route') {
        g.fillStyle = '#2E6FA8'
        g.fillRect(inner.x, inner.y, inner.w, inner.h)
        g.fillStyle = '#3F84C2'
        for (let k = 0; k < 14; k += 1) g.fillRect(snap(inner.x + ((hash(k) * inner.w + ts * p * 4) % inner.w), p), snap(inner.y + hash(k * 3) * inner.h, p), p * 3, p)
      }
      const pts = Array.from({ length: n }, (_, i) => ({ x: inner.x + inner.w * ((i + 0.5) / n), y: inner.y + inner.h * (i % 2 ? 0.58 : 0.3) }))
      pts.forEach((pt, i) => {
        if (i < n - 1) dots(pt.x, pt.y, pts[i + 1]!.x, pts[i + 1]!.y, i < cur)
        const dd = snap(Math.min(inner.h * 0.2, (inner.w / n) * 0.35), p)
        if (kind === 'route') {
          g.fillStyle = '#E9D3A1'
          g.fillRect(snap(pt.x - dd * 0.7, p), snap(pt.y - dd * 0.35, p), snap(dd * 1.4, p), snap(dd * 0.7, p))
        } else pxPanel(g, { x: pt.x - dd / 2, y: pt.y - dd / 2, w: dd, h: dd }, p, { fill: i <= cur ? P.accent : NAVY(f), line: WHITE, notch: 1 })
        pxText(g, String(i + 1), pt.x, pt.y, dd * 0.5, { family: RUI(f), weight: 700, color: kind === 'route' ? '#5E3A17' : WHITE, align: 'center' })
        T(items[i] ?? '', pt.x, pt.y + dd * 1.1, Math.min(fs, dd * 0.6), i === cur ? GOLD(f) : WHITE, 'center', inner.w / n)
        if (i === cur) drawPxIconC(g, kind === 'route' ? 'flag' : 'flag', pt.x, pt.y - dd * 0.9 - (Math.floor(ts * 3) % 2) * p, dd * 0.8, f.look.ip)
      })
      return
    }
    case 'versus': {
      const half = (inner.w - p * 6) / 2
      for (const [i, name] of [[0, d.a || '旧装备'], [1, d.b || '新装备']] as const) {
        const x = inner.x + i * (half + p * 6)
        const cb = pxPanel(g, { x, y: inner.y, w: half, h: inner.h }, p, { fill: shade(NAVY(f), 0.1), line: i ? GOLD(f) : dim, notch: 1 })
        T(name, cb.x + cb.w / 2, cb.y + fs * 0.8, fs * 0.9, i ? GOLD(f) : dim, 'center', cb.w)
        drawPxIconC(g, i ? 'crown' : 'cube', cb.x + cb.w / 2, cb.y + cb.h * 0.38 - (i ? (Math.floor(ts * 2) % 2) * p : 0), Math.min(cb.h * 0.3, cb.w * 0.4), f.look.ip)
        const line = items[i] ?? items[0] ?? ''
        T(line, cb.x + cb.w / 2, cb.y + cb.h * 0.7, fitSize(g, line, cb.w * 0.9, cb.h * 0.16, 900, RBODY(f)), WHITE, 'center')
        if (i && ts > 0.8) T('▲ 提升', cb.x + cb.w / 2, cb.y + cb.h * 0.88 - (Math.floor(ts * 3) % 2 ? 0 : p), fs * 0.8, P.accent, 'center')
      }
      T('▶', cx, cy, fs * 1.2, GOLD(f), 'center')
      return
    }
    case 'funnel': {
      const n = Math.max(2, Math.min(5, items.length))
      const rh = inner.h / n
      items.slice(0, n).forEach((t, i) => {
        if (stepped(prog(ts, 0.2 + i * 0.3, 0.3), 3) <= 0) return
        const w = inner.w * (1 - (i / n) * 0.55)
        const fb = { x: cx - w / 2, y: inner.y + i * rh + p, w, h: rh - p * 2 }
        const fi = pxPanel(g, fb, p, { fill: shade('#5E3A17', 0.1 + (1 - i / n) * 0.2), line: '#C9A36A', notch: 0 })
        pxText(g, `B${i + 1}`, fi.x + p * 2, fi.y + fi.h / 2, Math.min(fi.h * 0.45, fs * 0.8), { family: RUI(f), color: GOLD(f) })
        T(t, cx, fi.y + fi.h / 2, Math.min(fi.h * 0.55, fs), WHITE, 'center', fi.w * 0.7)
      })
      const hero = Math.min(n - 1, Math.floor(ts / 0.8) % n)
      drawPxIconC(g, 'user', cx + inner.w * 0.42 - hero * inner.w * 0.05, inner.y + rh * (hero + 0.5), rh * 0.6, f.look.ip)
      return
    }
    case 'calendar': {
      const cols = 7,
        rows = 4
      const cw = inner.w / cols,
        ch = inner.h / rows
      const total = Math.round(v(21))
      const k = Math.floor(easeOut(prog(ts, 0.2, 1.4)) * Math.min(total, cols * rows))
      for (let i = 0; i < cols * rows; i += 1) {
        const x = inner.x + (i % cols) * cw,
          y = inner.y + Math.floor(i / cols) * ch
        pxPanel(g, { x: x + p, y: y + p, w: cw - p * 2, h: ch - p * 2 }, p, { fill: shade(NAVY(f), 0.12), line: shade(NAVY(f), 0.4), notch: 0 })
        if (i < k) drawPxIconC(g, 'coin', x + cw / 2, y + ch / 2 - (i === k - 1 && Math.floor(ts * 3) % 2 ? p : 0), Math.min(cw, ch) * 0.55, f.look.ip)
        else pxText(g, String(i + 1), x + cw / 2, y + ch / 2, Math.min(cw, ch) * 0.35, { family: RUI(f), color: dim, align: 'center' })
      }
      return
    }
    case 'clock': {
      const total = v(3) * 60
      const left = Math.max(0, total - ts * 7)
      const hw = Math.min(inner.w * 0.22, inner.h * 0.5)
      const hx = inner.x + inner.w * 0.22,
        hy = cy
      g.fillStyle = '#8A5A2B'
      g.fillRect(snap(hx - hw / 2, p), snap(hy - hw, p), snap(hw, p), p * 2)
      g.fillRect(snap(hx - hw / 2, p), snap(hy + hw - p * 2, p), snap(hw, p), p * 2)
      const k = (ts * 0.3) % 1
      for (let j = 0; j < hw - p * 2; j += p) {
        const ww = Math.abs(j - (hw - p * 2) / 2) * 1.6 + p * 2
        g.fillStyle = 'rgba(255,255,255,0.25)'
        g.fillRect(snap(hx - ww / 2, p), snap(hy - hw + p * 2 + j * 2, p), snap(ww, p), p * 2)
      }
      g.fillStyle = GOLD(f)
      const top = (1 - k) * hw * 0.8
      g.fillRect(snap(hx - top / 2, p), snap(hy - top * 0.6, p), snap(top, p), snap(top * 0.5, p))
      g.fillRect(snap(hx - (hw * 0.8 * k) / 2, p), snap(hy + hw - p * 2 - hw * 0.5 * k, p), snap(hw * 0.8 * k, p), snap(hw * 0.5 * k, p))
      if (Math.floor(ts * 6) % 2) g.fillRect(snap(hx - p / 2, p), snap(hy - p, p), p, snap(hw * 0.6, p))
      const mm = String(Math.floor(left / 60)).padStart(2, '0'),
        ss = String(Math.floor(left % 60)).padStart(2, '0')
      T(`${mm}:${ss}`, inner.x + inner.w * 0.68, cy - fs * 0.3, Math.min(inner.h * 0.35, inner.w * 0.14), WHITE, 'center')
      T(d.a || '限时', inner.x + inner.w * 0.68, cy + inner.h * 0.3, fs * 0.8, GOLD(f), 'center')
      return
    }
    case 'podium': {
      const ord = [1, 0, 2].filter((k) => k < items.length)
      const cw = inner.w / Math.max(1, ord.length)
      ord.forEach((k, j) => {
        const h = inner.h * (k === 0 ? 0.5 : k === 1 ? 0.38 : 0.28) * stepped(easeOut(prog(ts, 0.2 + j * 0.2, 0.6)), 6)
        const pb = { x: inner.x + j * cw + p * 2, y: inner.y + inner.h - h, w: cw - p * 4, h: Math.max(p, h) }
        pxPanel(g, pb, p, { fill: ['#F5B82E', '#C9CED6', '#D9A066'][k]!, line: WHITE, notch: 0 })
        pxText(g, String(k + 1), pb.x + pb.w / 2, pb.y + Math.min(pb.h * 0.45, fs * 1.4), fs * 1.2, { family: RUI(f), weight: 700, color: P.line, align: 'center' })
        drawPxIconC(g, 'user', pb.x + pb.w / 2, pb.y - fs * 1.2 - (k === 0 && Math.floor(ts * 3) % 2 ? p : 0), fs * 1.6, f.look.ip)
        T(items[k] ?? '', pb.x + pb.w / 2, pb.y - fs * 2.6, fs * 0.85, k === 0 ? GOLD(f) : WHITE, 'center', cw)
      })
      return
    }
    case 'search': {
      const mp = pxPanel(g, inner, p, { fill: '#E9D3A1', line: '#8A6A3A', notch: 2 })
      const pts = [{ x: 0.12, y: 0.75 }, { x: 0.35, y: 0.4 }, { x: 0.58, y: 0.7 }, { x: 0.85, y: 0.3 }].map((q) => ({ x: mp.x + mp.w * q.x, y: mp.y + mp.h * q.y }))
      const k = prog(ts, 0.2, 1.6) * (pts.length - 1)
      for (let i = 0; i < pts.length - 1; i += 1)
        for (let s2 = 0; s2 < 1; s2 += 0.07) {
          if (i + s2 > k) break
          g.fillStyle = '#8A3A2A'
          g.fillRect(snap(lerp(pts[i]!.x, pts[i + 1]!.x, s2), p), snap(lerp(pts[i]!.y, pts[i + 1]!.y, s2), p), p * 2, p * 2)
        }
      const end = pts[pts.length - 1]!
      g.fillStyle = Math.floor(ts * 3) % 2 ? '#C0392B' : '#E2574C'
      for (let i = -2; i <= 2; i += 1) {
        g.fillRect(snap(end.x + i * p, p), snap(end.y + i * p, p), p * 2, p * 2)
        g.fillRect(snap(end.x + i * p, p), snap(end.y - i * p, p), p * 2, p * 2)
      }
      items.slice(0, 3).forEach((t, i) => pxText(g, t, pts[i]!.x, pts[i]!.y - fs * 0.9, fs * 0.8, { family: RBODY(f), weight: 900, color: '#5E3A17', align: 'center', maxW: mp.w * 0.3 }))
      pxText(g, d.a || '宝藏', end.x, end.y + fs * 1.2, fs, { family: RBODY(f), weight: 900, color: '#C0392B', align: 'center' })
      return
    }
    case 'chat': {
      const n = Math.min(3, items.length)
      const rh = inner.h / Math.max(1, n)
      items.slice(0, n).forEach((t, i) => {
        if (ts < 0.2 + i * 0.8) return
        const y = inner.y + rh * (i + 0.5)
        const ic = Math.min(rh * 0.7, inner.w * 0.12)
        const npc = i % 2 === 0
        drawPxIconC(g, npc ? 'user' : 'star', npc ? inner.x + ic / 2 : inner.x + inner.w - ic / 2, y, ic, f.look.ip)
        T(npc ? '村长：' : '主播：', npc ? inner.x + ic * 1.2 : inner.x + inner.w - ic * 1.2, y - rh * 0.22, fs * 0.7, GOLD(f), npc ? 'left' : 'right')
        T(typed(t, prog(ts, 0.2 + i * 0.8, 0.5)), npc ? inner.x + ic * 1.2 : inner.x + inner.w - ic * 1.2, y + rh * 0.12, Math.min(rh * 0.34, fs), WHITE, npc ? 'left' : 'right', inner.w - ic * 1.5)
      })
      return
    }
    case 'slider': {
      const pic = { ...inner }
      drawPic(g, f, pic, s.pics?.[0] ?? 0, ts, () => {
        g.fillStyle = shade(P.floor, 0.1)
        g.fillRect(pic.x, pic.y, pic.w, pic.h)
      })
      const k = 0.35 + 0.3 * Math.sin(ts * 1.1)
      const cell = snap(Math.max(p * 4, c.S * 0.03), p)
      for (let y = pic.y; y < pic.y + pic.h; y += cell)
        for (let x = pic.x; x < pic.x + pic.w; x += cell) {
          if ((x - pic.x) / pic.w < k + hash(x * 3 + y) * 0.08) continue
          g.fillStyle = 'rgba(16,20,42,0.88)'
          g.fillRect(x, y, Math.min(cell, pic.x + pic.w - x), Math.min(cell, pic.y + pic.h - y))
        }
      T(d.a || '探索前', pic.x + pic.w - p * 3, pic.y + fs, fs, WHITE, 'right')
      T(d.b || '探索后', pic.x + p * 3, pic.y + fs, fs, GOLD(f))
      return
    }
    case 'tree':
    case 'cycle': {
      const n = Math.max(2, Math.min(6, items.length))
      const lit = Math.min(n, Math.floor(Math.max(0, ts - 0.2) / 0.5) + 1)
      const pts =
        kind === 'cycle'
          ? Array.from({ length: n }, (_, i) => ({ x: cx + Math.cos((i / n) * Math.PI * 2 - Math.PI / 2) * inner.w * 0.34, y: cy + Math.sin((i / n) * Math.PI * 2 - Math.PI / 2) * inner.h * 0.36 }))
          : Array.from({ length: n }, (_, i) => (i === 0 ? { x: cx, y: inner.y + inner.h * 0.18 } : { x: inner.x + inner.w * ((i - 0.5) / (n - 1)), y: inner.y + inner.h * (0.62 + (i % 2) * 0.16) }))
      pts.forEach((pt, i) => {
        const to = kind === 'cycle' ? pts[(i + 1) % n]! : i > 0 ? pts[0]! : null
        if (to) dots(pt.x, pt.y, to.x, to.y, i < lit)
      })
      const turn = kind === 'cycle' ? Math.floor(ts / 0.7) % n : -1
      pts.forEach((pt, i) => {
        const dd = snap(Math.min(inner.h * 0.22, inner.w * 0.14), p)
        const on = kind === 'cycle' ? i === turn : i < lit
        pxPanel(g, { x: pt.x - dd / 2, y: pt.y - dd / 2, w: dd, h: dd }, p, { fill: on ? GOLD(f) : shade(NAVY(f), 0.2), line: WHITE, notch: kind === 'cycle' ? 3 : 1 })
        drawPxIconC(g, NODE_ICONS[i % 6]!, pt.x, pt.y, dd * 0.7, on ? f.look.ip : { ...f.look.ip, a: dim, y: dim })
        T(items[i] ?? '', pt.x, pt.y + dd * 0.95, Math.min(fs * 0.85, dd * 0.5), on ? GOLD(f) : WHITE, 'center', inner.w * 0.3)
      })
      return
    }
    case 'rate': {
      const val = v(4.5)
      const grade = val >= 4.5 ? 'S' : val >= 3.5 ? 'A' : val >= 2.5 ? 'B' : 'C'
      const k = easeOut(prog(ts, 0.2, 1))
      const gs = Math.min(inner.h * 0.55, inner.w * 0.35)
      if (ts > 0.9 && (ts > 1.3 || Math.floor(ts * 10) % 2)) T(grade, cx, inner.y + inner.h * 0.4, gs, GOLD(f), 'center')
      for (let i = 0; i < 5; i += 1) drawPxIconC(g, 'star', cx + (i - 2) * inner.h * 0.2, inner.y + inner.h * 0.82, inner.h * 0.17, i < Math.round(val * k) ? f.look.ip : { ...f.look.ip, y: dim, Y: dim })
      if (ts > 1.3 && Math.floor(ts * 3) % 2) sparkle(g, cx + gs * 0.4, inner.y + inner.h * 0.15, p, WHITE, 2)
      return
    }
    case 'player': {
      const scr = { x: inner.x, y: inner.y, w: inner.w, h: inner.h - fs * 1.4 }
      drawPic(g, f, scr, s.pics?.[0] ?? 0, ts, () => {
        g.fillStyle = '#10142A'
        g.fillRect(scr.x, scr.y, scr.w, scr.h)
        chest(g, scr.x + scr.w / 2, scr.y + scr.h / 2, Math.min(scr.w, scr.h) * 0.3, 0.5 + 0.5 * Math.sin(ts * 2), GOLD(f), p)
      })
      if (Math.floor(ts * 2) % 2) {
        g.fillStyle = '#E2574C'
        g.fillRect(snap(scr.x + p * 3, p), snap(scr.y + p * 3, p), p * 3, p * 3)
        pxText(g, 'REPLAY', scr.x + p * 8, scr.y + p * 4.5, p * 4, { family: RUI(f), color: WHITE })
      }
      segBar(g, { x: inner.x, y: inner.y + inner.h - fs * 0.8, w: inner.w, h: p * 3 }, p, (ts * 0.12) % 1, GOLD(f), shade(NAVY(f), 0.25))
      return
    }
  }
  void chest
}
