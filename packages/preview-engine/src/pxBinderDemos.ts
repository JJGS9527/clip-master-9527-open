/** 风格14「像素资料夹」的 MG 演示：25 类各是一张表单 / 图纸 / 档案（g01–g25） */
import { drawPxIconC } from './pixelIcons'
import { alpha, clamp01, dither, easeOut, fitSize as fitK, hash, lerp, prog, pxLine, pxPanel, pxText, shade, snap, stepped, type Box } from './pixelKit'
/** 字放不下时可以缩到很小（不保底），不会冲出块 */
const fitSize = (g: CanvasRenderingContext2D, s: string, w: number, h: number, wt: number | string, fam: string): number => fitK(g, s, w, h, wt, fam, 0.05)
import type { PxScene } from './pixelScene'
import { EXTRA_KINDS, demoData, demoKind, drawPic, kvOf, numOf, typed } from './pxStyleKit'
import { BINDER_DEMOS_X, binderDemoX } from './pxBinderDemosX'
const NAMES_X: Record<string, string> = { hook: '剪报', books: '借书卡', venn: '叠片', outline: '大纲表', reorder: '排序', foundation: '归档', questions: '问题便签', pattern: '摘抄', symbol: '标本卡', revise: '草稿', dodont: '评分表', hand: '解剖图' }
import { BBODY, BTITLE, NOTES, RED, bpal, clip, grid, stampInk, tape, tick, type BCtx } from './pxBinderChrome'

export const BINDER_DEMOS: Array<[string, string]> = [
  ['g01', '流程表（每格做完打勾）'],
  ['g02', '方格纸柱状图'],
  ['g03', '方格纸折线往上走'],
  ['g04', '进度表（一格格涂满）'],
  ['g05', '检查单 + 「已通过」章'],
  ['g06', '饼图贴纸'],
  ['g07', '尺子时间线 + 图钉'],
  ['g08', '新旧两份文件夹在一起'],
  ['g09', '手绘漏斗图'],
  ['g10', '撕页台历'],
  ['g11', '秒表计时'],
  ['g12', '合计栏（大数字 + 双下划线）'],
  ['g13', '排名表（奖牌贴纸）'],
  ['g14', '放大镜扫文件 + 标亮'],
  ['g15', '留言便签'],
  ['g16', '胶片底片条'],
  ['g17', '前后两张照片对比'],
  ['g18', '组织结构图'],
  ['g19', '地图 + 图钉 + 红线'],
  ['g20', '刻度表指针'],
  ['g21', '循环流程图'],
  ['g22', '成绩单（红圈 A+）'],
  ['g23', '温度计进度'],
  ['g24', '挂式文件夹'],
  ['g25', '幻灯片放映'],
  ...BINDER_DEMOS_X
]
const NAMES: Record<string, string> = {
  steps: '流程表', bars: '数据统计', growth: '增长记录', segbar: '进度表', check: '检查单', ring: '占比', time: '时间线', versus: '对照文件', funnel: '转化记录', calendar: '台历',
  clock: '计时', counter: '合计', podium: '排名表', search: '查阅', chat: '留言', video: '底片', slider: '前后对比', tree: '结构图', route: '路线图', gauge: '刻度表',
  cycle: '循环流程', rate: '成绩单', battery: '进度', files: '归档', player: '放映'
}

export function binderDemo(c: BCtx, b: Box, s: PxScene, ts: number): void {
  const { g, p, f } = c
  const P = bpal(f)
  const d = demoData(s)
  const kind = demoKind(s.demo)
  const items = d.items
  const sheet = pxPanel(g, b, p, { fill: '#FFFFFF', line: P.line, notch: 0, shadow: P.shadow })
  const head = snap(Math.max(p * 7, Math.min(sheet.h * 0.15, c.S * 0.05)), p)
  g.fillStyle = P.tab
  g.fillRect(sheet.x, sheet.y, sheet.w, head)
  pxText(g, d.title || NAMES[kind] || NAMES_X[kind] || '表单', sheet.x + p * 3, sheet.y + head / 2, head * 0.6, { family: BTITLE(f), weight: 900, color: P.ink, maxW: sheet.w * 0.6 })
  pxText(g, `No.${String((s.demo ?? 'g01').replace(/\D/g, '')).padStart(3, '0')}`, sheet.x + sheet.w - p * 3, sheet.y + head / 2, head * 0.5, { family: BTITLE(f), color: P.mute, align: 'right' })
  const inner = { x: sheet.x + p * 3, y: sheet.y + head + p * 3, w: sheet.w - p * 6, h: sheet.h - head - p * 6 }
  if (EXTRA_KINDS.has(kind)) return binderDemoX(c, inner, d, kind, ts)
  const fs = Math.max(p * 4, Math.min(inner.h * 0.15, inner.w * 0.065))
  const T = (t: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', maxW?: number, w = 800): number => pxText(g, t, x, y, size, { family: BBODY(f), weight: w, color, align, maxW })
  const cx = inner.x + inner.w / 2,
    cy = inner.y + inner.h / 2
  const v = (dflt: number): number => numOf(d.value, dflt)
  const rows = items.map(kvOf)
  const vals = rows.map((r, i) => (Number.isFinite(r[1]) ? r[1] : ((i + 1) / rows.length) * 100))
  const max = Math.max(1, ...vals)
  const passStamp = (k: number, label = '已通过'): void => {
    if (k <= 0) return
    const sw = Math.min(inner.w * 0.45, inner.h * 0.9)
    const sb = { x: cx - sw / 2, y: cy - sw * 0.25, w: sw, h: sw * 0.5 }
    stampInk(g, sb, k, p, '#FFFFFF', () => {
      pxPanel(g, sb, p, { line: RED, lw: 2, notch: 1 })
      pxText(g, label, sb.x + sb.w / 2, sb.y + sb.h / 2, sb.h * 0.5, { family: BTITLE(f), weight: 900, color: RED, align: 'center' })
    })
    dither(g, sb, p, '#FFFFFF', 0.1, 5)
  }
  switch (kind) {
    case 'steps':
    case 'cycle': {
      const n = Math.max(2, Math.min(5, items.length))
      const done = kind === 'cycle' ? Math.floor(Math.max(0, ts - 0.3) / 0.8) % (n + 1) : Math.min(n, Math.floor(Math.max(0, ts - 0.3) / 0.8))
      const bw = (inner.w - p * 6 * (n - 1)) / n
      const bh = Math.min(inner.h * (kind === 'cycle' ? 0.55 : 0.8), bw * 0.9)
      const y = inner.y + (inner.h - bh) / 2 - (kind === 'cycle' ? inner.h * 0.12 : 0)
      items.slice(0, n).forEach((t, i) => {
        const x = inner.x + i * (bw + p * 6)
        const bi = pxPanel(g, { x, y, w: bw, h: bh }, p, { fill: i < done ? P.accentSoft : '#FFFFFF', line: P.line, notch: 0 })
        T(String(i + 1), bi.x + p * 2, bi.y + fs * 0.6, fs * 0.8, P.mute)
        T(t, bi.x + bi.w / 2, bi.y + bi.h * 0.55, fitSize(g, t, bi.w * 0.85, bi.h * 0.3, 900, BBODY(f)), P.ink, 'center', undefined, 900)
        if (i < done) tick(g, bi.x + bi.w - fs * 1.5, bi.y + p * 2, fs, p)
        if (i < n - 1) T('→', x + bw + p * 3, y + bh / 2, fs, P.ink, 'center')
      })
      if (kind === 'cycle') {
        const ly = y + bh + p * 4
        g.fillStyle = P.ink
        g.fillRect(inner.x + bw / 2, snap(ly + fs * 0.6, p), inner.w - bw, p)
        g.fillRect(inner.x + bw / 2, snap(y + bh, p), p, snap(fs * 0.6 + p * 4, p))
        g.fillRect(inner.x + inner.w - bw / 2, snap(y + bh, p), p, snap(fs * 0.6 + p * 4, p))
        const dot = lerp(inner.x + inner.w - bw / 2, inner.x + bw / 2, (ts * 0.4) % 1)
        g.fillStyle = RED
        g.fillRect(snap(dot, p), snap(ly + fs * 0.6 - p, p), p * 3, p * 3)
        T('↺ 再来一轮', cx, ly + fs * 1.6, fs * 0.8, P.mute, 'center')
      }
      return
    }
    case 'bars':
    case 'growth':
    case 'funnel': {
      grid(c, inner)
      const n = Math.max(1, rows.length)
      const ch = { x: inner.x, y: inner.y + fs * 0.4, w: inner.w, h: inner.h - fs * 1.9 }
      if (kind === 'funnel') {
        const rh = inner.h / n
        rows.forEach(([name], i) => {
          if (ts < 0.2 + i * 0.3) return
          const w = inner.w * (1 - (i / n) * 0.6)
          const fb = { x: cx - w / 2, y: inner.y + i * rh + p, w, h: rh - p * 2 }
          g.strokeStyle = P.ink
          g.lineWidth = p
          g.strokeRect(snap(fb.x, p), snap(fb.y, p), snap(fb.w, p), snap(fb.h, p))
          g.fillStyle = alpha([P.accent, P.accent2, '#4FA3E0', '#E98AA0'][i % 4]!, 0.5)
          for (let y = fb.y; y < fb.y + fb.h; y += p * 2) g.fillRect(snap(fb.x, p), snap(y, p), snap(fb.w, p), p)
          T(name, cx, fb.y + fb.h / 2, Math.min(fb.h * 0.5, fs), P.ink, 'center', fb.w, 900)
        })
        return
      }
      const pts = vals.map((vv, i) => ({ x: ch.x + (ch.w * (i + 0.5)) / n, y: ch.y + ch.h * (1 - vv / max) }))
      if (kind === 'growth') {
        const k = prog(ts, 0.2, 1.2) * (n - 1)
        for (let i = 0; i < n - 1 && i <= k; i += 1) pxLine(g, pts[i]!.x, pts[i]!.y, lerp(pts[i]!.x, pts[i + 1]!.x, Math.min(1, k - i)), lerp(pts[i]!.y, pts[i + 1]!.y, Math.min(1, k - i)), p, RED)
        pts.forEach((pt, i) => {
          if (i > k + 0.01) return
          g.fillStyle = RED
          g.fillRect(snap(pt.x - p, p), snap(pt.y - p, p), p * 3, p * 3)
          T(rows[i]?.[0] ?? '', pt.x, ch.y + ch.h + fs * 0.9, fs * 0.8, P.ink, 'center', ch.w / n)
          if (Number.isFinite(rows[i]?.[1])) T(String(rows[i]![1]), pt.x, pt.y - fs * 0.7, fs * 0.75, RED, 'center')
        })
        return
      }
      const hot = Math.floor(ts / 0.9) % n
      rows.forEach(([name, val], i) => {
        const k = stepped(easeOut(prog(ts, 0.2 + i * 0.15, 0.6)), 8)
        const bw = (ch.w / n) * 0.55
        const h = snap(ch.h * (vals[i]! / max) * k, p)
        const bx = { x: ch.x + (ch.w / n) * (i + 0.22), y: ch.y + ch.h - h, w: bw, h: Math.max(p, h) }
        g.fillStyle = [P.accent, P.accent2, '#4FA3E0', '#E98AA0'][i % 4]!
        for (let y = bx.y; y < bx.y + bx.h; y += p * 2) g.fillRect(snap(bx.x, p), snap(y, p), snap(bx.w, p), p)
        g.strokeStyle = i === hot ? RED : P.ink
        g.lineWidth = p
        g.strokeRect(snap(bx.x, p), snap(bx.y, p), snap(bx.w, p), snap(bx.h, p))
        T(name, ch.x + (ch.w / n) * (i + 0.5), ch.y + ch.h + fs * 0.9, fs * 0.8, P.ink, 'center', ch.w / n)
        if (Number.isFinite(val) && k >= 1) T(String(val), bx.x + bx.w / 2, bx.y - fs * 0.6, fs * 0.8, RED, 'center')
      })
      return
    }
    case 'segbar':
    case 'battery':
    case 'gauge': {
      const target = clamp01(v(kind === 'battery' ? 75 : kind === 'gauge' ? 80 : 72) / 100)
      const k = easeOut(prog(ts, 0.2, 1.3)) * target
      T(d.a || (kind === 'battery' ? '进度' : '完成度'), inner.x + p * 2, inner.y + fs * 0.7, fs, P.mute)
      if (kind === 'segbar') {
        const cells = 10
        const cw = inner.w / cells
        for (let i = 0; i < cells; i += 1) {
          const cb = { x: inner.x + i * cw + p, y: cy - inner.h * 0.15, w: cw - p * 2, h: inner.h * 0.3 }
          g.strokeStyle = P.ink
          g.lineWidth = p
          g.strokeRect(snap(cb.x, p), snap(cb.y, p), snap(cb.w, p), snap(cb.h, p))
          if (i < Math.round(k * cells)) {
            g.fillStyle = alpha(P.accent, 0.75)
            for (let y = cb.y; y < cb.y + cb.h; y += p * 2) g.fillRect(snap(cb.x, p), snap(y, p), snap(cb.w, p), p)
          }
        }
        T(Math.round(k * 100) + '%', cx, inner.y + inner.h * 0.85, fs * 1.3, RED, 'center', undefined, 900)
        return
      }
      if (kind === 'battery') {
        const tw = Math.max(p * 4, inner.w * 0.08),
          th = inner.h * 0.75
        const tx = inner.x + inner.w * 0.3,
          ty = inner.y + inner.h * 0.15
        pxPanel(g, { x: tx - tw / 2, y: ty, w: tw, h: th }, p, { fill: '#FFFFFF', line: P.ink, notch: 2 })
        const lh = snap((th - p * 4) * k, p)
        g.fillStyle = RED
        g.fillRect(snap(tx - tw / 2 + p * 2, p), snap(ty + th - p * 2 - lh, p), snap(tw - p * 4, p), lh)
        for (let i = 0; i <= 10; i += 1) {
          g.fillStyle = P.ink
          g.fillRect(snap(tx + tw / 2 + p, p), snap(ty + th - (th * i) / 10, p), i % 5 === 0 ? p * 4 : p * 2, p)
        }
        T(Math.round(k * 100) + '%', inner.x + inner.w * 0.68, cy, fs * 1.8, RED, 'center', undefined, 900)
        return
      }
      const r = Math.min(inner.w * 0.35, inner.h * 0.6)
      const ox = cx,
        oy = inner.y + inner.h * 0.85
      for (let i = 0; i <= 20; i += 1) {
        const a = Math.PI + (Math.PI * i) / 20
        const L = i % 5 === 0 ? p * 4 : p * 2
        pxLine(g, ox + Math.cos(a) * r, oy + Math.sin(a) * r, ox + Math.cos(a) * (r - L), oy + Math.sin(a) * (r - L), p, P.ink)
      }
      const a = Math.PI + Math.PI * k + Math.sin(ts * 4) * 0.02
      pxLine(g, ox, oy, ox + Math.cos(a) * r * 0.85, oy + Math.sin(a) * r * 0.85, p, RED)
      T(Math.round(k * 100) + '', ox, oy - r * 0.35, fs * 1.4, RED, 'center', undefined, 900)
      return
    }
    case 'check':
    case 'podium':
    case 'rate': {
      const n = Math.max(1, Math.min(5, items.length))
      const rh = inner.h / n
      if (kind === 'rate') {
        const val = v(4.6)
        const grade = val >= 4.5 ? 'A+' : val >= 4 ? 'A' : val >= 3 ? 'B' : 'C'
        items.slice(0, 4).forEach((t, i) => {
          const y = inner.y + inner.h * (0.15 + i * 0.22)
          T(t, inner.x + p * 2, y, Math.min(fs, inner.h * 0.14), P.ink, 'left', inner.w * 0.5)
          g.fillStyle = shade(P.card, -0.25)
          g.fillRect(inner.x, snap(y + fs * 0.7, p), inner.w * 0.55, Math.max(1, p * 0.5))
          if (ts > 0.3 + i * 0.2) tick(g, inner.x + inner.w * 0.5, y - fs * 0.3, fs * 0.7, p)
        })
        const d2 = Math.min(inner.h * 0.8, inner.w * 0.38)
        const cb = { x: inner.x + inner.w * 0.78 - d2 / 2, y: cy - d2 / 2, w: d2, h: d2 }
        stampInk(g, cb, prog(ts, 0.9, 0.4), p, '#FFFFFF', () => {
          pxPanel(g, cb, p, { line: RED, lw: 2, notch: Math.max(2, Math.round(d2 / p / 5)) })
          T(grade, cb.x + d2 / 2, cb.y + d2 / 2, d2 * 0.45, RED, 'center', undefined, 900)
        })
        return
      }
      items.slice(0, n).forEach((t, i) => {
        const y = inner.y + rh * (i + 0.5)
        if (kind === 'podium') {
          if (ts < 0.2 + i * 0.25) return
          const medal = ['#F2B632', '#C9CED6', '#D9A066'][i]
          const md = snap(Math.min(rh * 0.7, p * 10), p)
          pxPanel(g, { x: inner.x, y: y - md / 2, w: md, h: md }, p, { fill: medal ?? '#FFFFFF', line: P.ink, notch: 3 })
          T(String(i + 1), inner.x + md / 2, y, md * 0.55, P.ink, 'center', undefined, 900)
          T(t, inner.x + md + p * 4, y, Math.min(rh * 0.5, fs), P.ink, 'left', inner.w * 0.6, i === 0 ? 900 : 700)
          if (i === 0 && Math.floor(ts * 2) % 2) T('★', inner.x + inner.w - p * 2, y, rh * 0.5, RED, 'right')
        } else {
          T(t, inner.x + p * 2, y, Math.min(rh * 0.45, fs), P.ink, 'left', inner.w * 0.62)
          const bx = { x: inner.x + inner.w * 0.75, y: y - rh * 0.3, w: rh * 0.6, h: rh * 0.6 }
          pxPanel(g, bx, p, { fill: '#FFFFFF', line: P.line, notch: 0 })
          if (ts > 0.5 + i * 0.45) tick(g, bx.x + p, bx.y + bx.h * 0.2, bx.h * 0.8, p)
        }
        g.fillStyle = shade(P.card, -0.25)
        g.fillRect(inner.x, snap(y + rh * 0.48, p), inner.w, Math.max(1, p * 0.5))
      })
      if (kind === 'check') passStamp(prog(ts, 0.5 + n * 0.45, 0.4))
      return
    }
    case 'ring': {
      const k = easeOut(prog(ts, 0.2, 1.2)) * clamp01(v(68) / 100)
      const r = Math.min(inner.w * 0.25, inner.h * 0.42)
      const ox = inner.x + inner.w * 0.3
      for (let y = -r; y <= r; y += p)
        for (let x = -r; x <= r; x += p) {
          if (x * x + y * y > r * r) continue
          let a = Math.atan2(x, -y) / (Math.PI * 2)
          if (a < 0) a += 1
          g.fillStyle = a < k ? RED : shade(P.card, -0.12)
          g.fillRect(snap(ox + x, p), snap(cy + y, p), p, p)
        }
      tape(g, ox, cy - r, r * 0.8, p, alpha('#F2D48A', 0.85))
      T(Math.round(k * 100) + '%', inner.x + inner.w * 0.72, cy - fs * 0.4, fs * 1.6, RED, 'center', undefined, 900)
      T(d.a || '占比', inner.x + inner.w * 0.72, cy + fs * 1.1, fs * 0.9, P.ink, 'center')
      return
    }
    case 'time':
    case 'route': {
      const n = Math.max(2, Math.min(6, items.length))
      if (kind === 'route') {
        g.fillStyle = '#EEF3E2'
        g.fillRect(inner.x, inner.y, inner.w, inner.h)
        g.fillStyle = '#CFE0EE'
        g.fillRect(inner.x, snap(inner.y + inner.h * 0.6, p), inner.w, snap(inner.h * 0.15, p))
        const pts = Array.from({ length: n }, (_, i) => ({ x: inner.x + inner.w * ((i + 0.5) / n), y: inner.y + inner.h * (0.25 + 0.45 * hash(i * 5 + 2)) }))
        const k = prog(ts, 0.3, 1.2) * (n - 1)
        for (let i = 0; i < n - 1 && i <= k; i += 1) pxLine(g, pts[i]!.x, pts[i]!.y, lerp(pts[i]!.x, pts[i + 1]!.x, Math.min(1, k - i)), lerp(pts[i]!.y, pts[i + 1]!.y, Math.min(1, k - i)), p, RED)
        pts.forEach((pt, i) => {
          g.fillStyle = RED
          g.fillRect(snap(pt.x - p * 2, p), snap(pt.y - p * 6, p), p * 4, p * 4)
          g.fillStyle = P.ink
          g.fillRect(snap(pt.x, p), snap(pt.y - p * 2, p), p, p * 2)
          T(items[i] ?? '', pt.x, pt.y + fs * 0.8, Math.min(fs, (inner.w / n) * 0.2), P.ink, 'center', inner.w / n, 900)
        })
        return
      }
      const ry = inner.y + inner.h * 0.55
      const rb = { x: inner.x, y: ry, w: inner.w, h: snap(Math.max(p * 6, inner.h * 0.16), p) }
      pxPanel(g, rb, p, { fill: '#F2D48A', line: P.line, notch: 0 })
      for (let x = 0; x <= rb.w; x += p * 3) {
        g.fillStyle = P.ink
        g.fillRect(snap(rb.x + x, p), rb.y, p, (x / (p * 3)) % 5 === 0 ? rb.h * 0.6 : rb.h * 0.3)
      }
      const hot = Math.floor(Math.max(0, ts - 0.2 - n * 0.35) / 0.8) % n
      items.slice(0, n).forEach((t, i) => {
        if (ts < 0.2 + i * 0.35) return
        const x = rb.x + rb.w * ((i + 0.5) / n)
        const lift = i === hot ? p * 2 : 0
        g.fillStyle = RED
        g.fillRect(snap(x - p, p), snap(ry - inner.h * 0.18 - lift, p), p * 2, snap(inner.h * 0.18 + lift, p))
        g.fillRect(snap(x - p * 2, p), snap(ry - inner.h * 0.2 - lift, p), p * 4, p * 3)
        T(t, x, ry - inner.h * 0.3 - lift, Math.min(fs, (inner.w / n) * 0.2), P.ink, 'center', inner.w / n)
      })
      return
    }
    case 'versus':
    case 'slider': {
      const half = (inner.w - p * 4) / 2
      for (const [i, name] of [[0, d.a || (kind === 'slider' ? '改之前' : '旧版')], [1, d.b || (kind === 'slider' ? '改之后' : '新版')]] as const) {
        const x = inner.x + i * (half + p * 4)
        if (kind === 'slider') {
          const pb = { x, y: inner.y + p * 3, w: half, h: inner.h - fs * 1.6 - p * 3 }
          const pi = pxPanel(g, pb, p, { fill: '#FFFFFF', line: shade(P.line, 0.3), notch: 0, shadow: P.shadow })
          const ph = { x: pi.x + p * 2, y: pi.y + p * 2, w: pi.w - p * 4, h: pi.h - p * 4 }
          g.save()
          if (!i) g.filter = 'grayscale(1) brightness(0.85)'
          drawPic(g, f, ph, s.pics?.[0] ?? 0, ts, () => {
            g.fillStyle = i ? P.accentSoft : '#DDD'
            g.fillRect(ph.x, ph.y, ph.w, ph.h)
          })
          g.restore()
          tape(g, pb.x + pb.w / 2, pb.y, pb.w * 0.3, p, alpha('#F2D48A', 0.85))
          T(name, pb.x + pb.w / 2, inner.y + inner.h - fs * 0.6, fs, i ? '#2F8F4E' : RED, 'center', undefined, 900)
          continue
        }
        const pi = pxPanel(g, { x, y: inner.y + p * 3, w: half, h: inner.h - p * 3 }, p, { fill: i ? '#F2FAEE' : '#FCF1EF', line: P.line, notch: 0 })
        T(name, pi.x + p * 2, pi.y + fs * 0.7, fs * 0.85, P.mute)
        const line = items[i] ?? items[0] ?? ''
        const k = prog(ts, 0.3 + i * 0.6, 0.5)
        const big = fitSize(g, line, pi.w * 0.88, pi.h * 0.3, 900, BBODY(f))
        const w = T(typed(line, k), pi.x + p * 2, pi.y + pi.h * 0.58, big, i ? '#2F8F4E' : RED, 'left', undefined, 900)
        if (!i && k >= 1) {
          g.fillStyle = RED
          g.fillRect(pi.x + p * 2, snap(pi.y + pi.h * 0.58, p), w, p)
        }
      }
      if (kind === 'slider') T('→', cx, cy, fs * 1.4, RED, 'center', undefined, 900)
      else clip(g, cx - p * 2, inner.y - p * 2, snap(inner.h * 0.3, p), p)
      return
    }
    case 'calendar':
    case 'clock':
    case 'counter': {
      if (kind === 'calendar') {
        const total = Math.round(v(21))
        const k = Math.max(1, Math.round(easeOut(prog(ts, 0.2, 1.4)) * total))
        const cb = { x: cx - inner.h * 0.45, y: inner.y, w: inner.h * 0.9, h: inner.h }
        pxPanel(g, cb, p, { fill: '#FFFFFF', line: P.ink, notch: 0, shadow: P.shadow })
        g.fillStyle = RED
        g.fillRect(cb.x, cb.y, cb.w, snap(cb.h * 0.22, p))
        T(d.a || '连续更新', cb.x + cb.w / 2, cb.y + cb.h * 0.11, cb.h * 0.11, '#FFFFFF', 'center', cb.w, 900)
        T(String(k), cb.x + cb.w / 2, cb.y + cb.h * 0.58, cb.h * 0.42, P.ink, 'center', undefined, 900)
        T('天', cb.x + cb.w / 2, cb.y + cb.h * 0.88, cb.h * 0.1, P.mute, 'center')
        const peel = ((ts * 2) % 1) * (k < total ? 1 : 0)
        if (peel > 0) {
          g.fillStyle = shade('#FFFFFF', -0.08)
          g.fillRect(snap(cb.x, p), snap(cb.y + cb.h * 0.22, p), snap(cb.w * (1 - peel), p), snap(cb.h * 0.06, p))
        }
        return
      }
      if (kind === 'clock') {
        const total = v(3) * 60
        const left = Math.max(0, total - ts * 7)
        const r = Math.min(inner.w * 0.22, inner.h * 0.42)
        const ox = inner.x + inner.w * 0.3
        for (let i = 0; i < 40; i += 1) {
          const a = (i / 40) * Math.PI * 2
          g.fillStyle = P.ink
          g.fillRect(snap(ox + Math.cos(a) * r, p), snap(cy + Math.sin(a) * r, p), p, p)
        }
        g.fillRect(snap(ox - p * 2, p), snap(cy - r - p * 4, p), p * 4, p * 3)
        const a = -Math.PI / 2 + ((ts * 0.6) % 1) * Math.PI * 2
        pxLine(g, ox, cy, ox + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8, p, RED)
        const mm = String(Math.floor(left / 60)).padStart(2, '0'),
          ss = String(Math.floor(left % 60)).padStart(2, '0')
        T(`${mm}:${ss}`, inner.x + inner.w * 0.72, cy - fs * 0.3, fs * 1.6, P.ink, 'center', undefined, 900)
        T(d.a || '计时', inner.x + inner.w * 0.72, cy + fs * 1.2, fs * 0.9, P.mute, 'center')
        return
      }
      grid(c, inner)
      const target = v(12800)
      const k = easeOut(prog(ts, 0.2, 1.3))
      T(d.a || '合计', inner.x + p * 2, inner.y + fs, fs, P.mute)
      const num = Math.round(target * k).toLocaleString('en-US')
      const big = Math.min(inner.h * 0.45, fitSize(g, num, inner.w * 0.8, inner.h * 0.45, 900, BBODY(f)))
      const w = T(num, cx, inner.y + inner.h * 0.55, big, P.ink, 'center', undefined, 900)
      if (k >= 1) {
        g.fillStyle = RED
        g.fillRect(snap(cx - w / 2, p), snap(inner.y + inner.h * 0.55 + big * 0.6, p), w, p)
        g.fillRect(snap(cx - w / 2, p), snap(inner.y + inner.h * 0.55 + big * 0.6 + p * 2, p), w, p)
      }
      return
    }
    case 'search': {
      const n = Math.max(1, Math.min(5, items.length))
      const rh = inner.h / n
      const hot = Math.floor(Math.max(0, ts - 0.3) / 0.8) % n
      items.slice(0, n).forEach((t, i) => {
        const y = inner.y + rh * (i + 0.5)
        if (i === hot) {
          g.fillStyle = alpha(P.accent2, 0.6)
          g.fillRect(inner.x, snap(y - rh * 0.3, p), inner.w * 0.75, snap(rh * 0.6, p))
        }
        T(t, inner.x + p * 2, y, Math.min(rh * 0.45, fs), P.ink, 'left', inner.w * 0.7)
      })
      const my = inner.y + rh * (hot + 0.5)
      const mr = Math.min(rh * 0.8, inner.w * 0.12)
      const mx = lerp(inner.x + inner.w * 0.6, inner.x + inner.w * 0.85, 0.5 + 0.5 * Math.sin(ts * 2))
      g.strokeStyle = P.ink
      g.lineWidth = p * 1.5
      g.strokeRect(snap(mx - mr / 2, p), snap(my - mr / 2, p), snap(mr, p), snap(mr, p))
      g.fillStyle = '#7A5230'
      for (let k = 0; k < 4; k += 1) g.fillRect(snap(mx + mr / 2 + k * p, p), snap(my + mr / 2 + k * p, p), p * 2, p * 2)
      return
    }
    case 'chat': {
      const n = Math.max(1, Math.min(4, items.length))
      const rh = inner.h / n
      items.slice(0, n).forEach((t, i) => {
        if (ts < 0.2 + i * 0.5) return
        const nb = { x: inner.x + (i % 2 ? inner.w * 0.2 : 0), y: inner.y + i * rh + p, w: inner.w * 0.8, h: rh - p * 2 }
        const ni = pxPanel(g, nb, p, { fill: NOTES[i % NOTES.length]!, line: shade(P.line, 0.3), notch: 0 })
        T(t, ni.x + p * 3, ni.y + ni.h / 2, Math.min(ni.h * 0.45, fs), P.ink, 'left', ni.w - p * 6)
      })
      return
    }
    case 'tree': {
      const root = d.a || items[0] || '总负责'
      const kids = items.slice(d.a ? 0 : 1, (d.a ? 0 : 1) + 4)
      const bw = Math.min(inner.w * 0.3, inner.w / Math.max(1, kids.length) - p * 3)
      const bh = Math.min(inner.h * 0.3, p * 16)
      const rb = { x: cx - bw / 2, y: inner.y, w: bw, h: bh }
      pxPanel(g, rb, p, { fill: P.accentSoft, line: P.line, notch: 0 })
      T(root, rb.x + bw / 2, rb.y + bh / 2, Math.min(bh * 0.5, fs), P.ink, 'center', bw - p * 2, 900)
      const ky = inner.y + inner.h - bh
      g.fillStyle = P.ink
      g.fillRect(snap(cx, p), rb.y + bh, p, snap((ky - rb.y - bh) / 2, p))
      const hot = Math.floor(Math.max(0, ts - 1.4) / 0.8) % Math.max(1, kids.length)
      kids.forEach((t, i) => {
        if (ts < 0.3 + i * 0.3) return
        const kx = inner.x + inner.w * ((i + 0.5) / kids.length)
        const my = rb.y + bh + (ky - rb.y - bh) / 2
        g.fillStyle = P.ink
        g.fillRect(snap(Math.min(kx, cx), p), snap(my, p), snap(Math.abs(kx - cx) + p, p), p)
        g.fillRect(snap(kx, p), snap(my, p), p, snap(ky - my, p))
        pxPanel(g, { x: kx - bw / 2, y: ky, w: bw, h: bh }, p, { fill: i === hot && ts > 1.4 ? P.accentSoft : '#FFFFFF', line: P.line, notch: 0 })
        T(t, kx, ky + bh / 2, Math.min(bh * 0.5, fs), P.ink, 'center', bw - p * 2)
      })
      return
    }
    case 'video':
    case 'player': {
      const strip = { x: inner.x, y: inner.y + inner.h * 0.1, w: inner.w, h: inner.h * 0.8 }
      g.fillStyle = '#3A2A1E'
      g.fillRect(strip.x, strip.y, strip.w, strip.h)
      for (let x = strip.x + p; x < strip.x + strip.w; x += p * 4) {
        g.fillStyle = '#E9D3A1'
        g.fillRect(snap(x, p), strip.y + p, p * 2, p * 2)
        g.fillRect(snap(x, p), strip.y + strip.h - p * 3, p * 2, p * 2)
      }
      if (kind === 'player') {
        const fb = { x: strip.x + p * 3, y: strip.y + p * 5, w: strip.w - p * 6, h: strip.h - p * 10 }
        drawPic(g, f, fb, s.pics?.[0] ?? 0, ts, () => {
          g.fillStyle = '#8A5A3A'
          g.fillRect(fb.x, fb.y, fb.w, fb.h)
        })
        drawPxIconC(g, 'play', fb.x + fb.w / 2, fb.y + fb.h / 2, Math.min(fb.w, fb.h) * 0.25, f.look.ip)
        if (d.a) T(d.a, fb.x + p * 3, fb.y + fs, fs, '#FFFFFF', 'left', undefined, 900)
        return
      }
      const n = Math.max(3, Math.min(5, items.length))
      const fw = strip.w / n
      items.slice(0, n).forEach((t, i) => {
        const fb = { x: strip.x + i * fw + p * 2, y: strip.y + p * 5, w: fw - p * 4, h: strip.h - p * 10 }
        g.fillStyle = i === Math.floor(ts / 0.8) % n ? '#F2B66A' : '#8A5A3A'
        g.fillRect(snap(fb.x, p), snap(fb.y, p), snap(fb.w, p), snap(fb.h, p))
        T(t, fb.x + fb.w / 2, fb.y + fb.h / 2, Math.min(fb.h * 0.3, fs), '#FFF4DD', 'center', fb.w - p * 2)
      })
      return
    }
    case 'files': {
      const n = Math.max(1, Math.min(5, items.length))
      const cw = inner.w / n
      const hot = Math.floor(Math.max(0, ts - 0.4) / 0.9) % n
      items.slice(0, n).forEach((t, i) => {
        const k = stepped(prog(ts, 0.1 + i * 0.2, 0.3), 3)
        const tb = { x: inner.x + i * cw + p, y: inner.y + inner.h * 0.1 - k * p * 4 - (i === hot ? p * 2 : 0), w: cw * 0.7, h: inner.h * 0.18 }
        pxPanel(g, tb, p, { fill: [P.accent2, '#8EC6EA', '#E98AA0', P.accentSoft][i % 4]!, line: P.line, notch: 1 })
        T(t, tb.x + tb.w / 2, tb.y + tb.h / 2, Math.min(tb.h * 0.5, fs), P.ink, 'center', tb.w - p * 2)
        pxPanel(g, { x: inner.x + i * cw + p, y: inner.y + inner.h * 0.26, w: cw - p * 2, h: inner.h * 0.72 }, p, { fill: shade(P.card, -0.05), line: P.line, notch: 0 })
        for (let q = 0; q < 3; q += 1) {
          g.fillStyle = '#FFFFFF'
          g.fillRect(snap(inner.x + i * cw + p * 4 + q * p, p), snap(inner.y + inner.h * (0.32 + q * 0.06), p), snap(cw - p * 8, p), p * 2)
        }
      })
      return
    }
  }
}
