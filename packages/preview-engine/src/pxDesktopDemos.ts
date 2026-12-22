/** 风格12「像素窗口台」的 MG 演示：25 类各是一个软件窗口（g01–g25） */
import { drawPxIconC } from './pixelIcons'
import { clamp01, easeOut, fitSize as fitK, hash, lerp, measure, prog, pxLine, pxPanel, pxText, shade, snap, sparkle, stepped, type Box } from './pixelKit'
/** 字放不下时可以缩到很小（不保底），不会冲出块 */
const fitSize = (g: CanvasRenderingContext2D, s: string, w: number, h: number, wt: number | string, fam: string): number => fitK(g, s, w, h, wt, fam, 0.05)
import type { PxScene } from './pixelScene'
import { EXTRA_KINDS, demoData, demoKind, drawPic, kvOf, numOf, typed } from './pxStyleKit'
import { DESK_DEMOS_X, DESK_TITLES_X, deskDemoX } from './pxDesktopDemosX'
import { DBODY, SEL, blocks, button, cursor, dpal, win, type DCtx } from './pxDesktopChrome'

export const DESK_DEMOS: Array<[string, string]> = [
  ['g01', '安装向导（步骤 1 2 3 + 下一步）'],
  ['g02', '表格软件 + 柱状图'],
  ['g03', '股票软件：折线一路往上'],
  ['g04', '复制进度对话框'],
  ['g05', '待办清单软件'],
  ['g06', '磁盘属性：占比圆环'],
  ['g07', '项目软件的时间轴'],
  ['g08', '新旧两个文档对照'],
  ['g09', '筛选器：一层层漏下来'],
  ['g10', '日历软件打卡'],
  ['g11', '闹钟软件倒计时'],
  ['g12', '下载计数器滚数字'],
  ['g13', '排行榜窗口'],
  ['g14', '浏览器搜索'],
  ['g15', '聊天软件'],
  ['g16', '剪辑软件时间线'],
  ['g17', '修图软件前后对照滑杆'],
  ['g18', '文件夹树'],
  ['g19', '地图软件路线'],
  ['g20', '系统监视器仪表'],
  ['g21', '同步循环'],
  ['g22', '应用商店评分'],
  ['g23', '电池状态'],
  ['g24', '把文件拖进文件夹'],
  ['g25', '播放器预览'],
  ...DESK_DEMOS_X
]
const TITLES: Record<string, [string, string]> = {
  steps: ['安装向导', 'gear'], bars: ['表格 - 数据.xls', 'chart'], growth: ['行情', 'chart'], segbar: ['正在复制…', 'folder'], check: ['待办清单', 'clipboard'], ring: ['属性', 'gear'],
  time: ['项目进度', 'calendar'], versus: ['文档对照', 'book'], funnel: ['筛选器', 'search'], calendar: ['日历', 'calendar'], clock: ['闹钟', 'clock'], counter: ['下载', 'folder'],
  podium: ['排行榜', 'trophy'], search: ['浏览器', 'search'], chat: ['聊天', 'chat'], video: ['剪辑软件', 'film'], slider: ['修图', 'image'], tree: ['文件夹树', 'folder'],
  route: ['地图', 'pin'], gauge: ['系统监视器', 'monitor'], cycle: ['同步', 'gear'], rate: ['应用商店', 'star'], battery: ['电源', 'gear'], files: ['整理文件', 'folder'], player: ['播放器', 'play']
}

export function deskDemo(c: DCtx, b: Box, s: PxScene, ts: number): void {
  const { g, p, f } = c
  const P = dpal(f)
  const d = demoData(s)
  const kind = demoKind(s.demo)
  const items = d.items
  const [title, icon] = TITLES[kind] ?? DESK_TITLES_X[kind] ?? TITLES.steps!
  const inner = win(c, b, d.title || title, icon)
  if (EXTRA_KINDS.has(kind)) return deskDemoX(c, inner, d, kind, ts)
  const fs = Math.max(p * 3, Math.min(inner.h * 0.13, inner.w * 0.065))
  const T = (t: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', maxW?: number, w = 800): number => pxText(g, t, x, y, size, { family: DBODY(f), weight: w, color, align, maxW })
  const v = (dflt: number): number => numOf(d.value, dflt)
  const cx = inner.x + inner.w / 2,
    cy = inner.y + inner.h / 2
  const bigFs = (txt: string, w: number, h: number): number => fitSize(g, txt, w, h, 900, DBODY(f))
  switch (kind) {
    case 'steps':
    case 'cycle': {
      const n = Math.max(2, Math.min(5, items.length))
      const cur = kind === 'cycle' ? Math.floor(Math.max(0, ts - 0.3) / 1.1) % n : Math.min(n - 1, Math.floor(Math.max(0, ts - 0.3) / 1.3))
      const side = { x: inner.x, y: inner.y, w: inner.w * 0.36, h: inner.h }
      g.fillStyle = shade(P.accentSoft, -0.02)
      g.fillRect(side.x, side.y, side.w, side.h)
      const rh = side.h / n
      items.slice(0, n).forEach((t, i) => {
        const y = side.y + rh * (i + 0.5)
        const dd = Math.min(rh * 0.5, side.w * 0.18)
        const done = kind === 'cycle' ? i !== cur : i < cur
        pxPanel(g, { x: side.x + p * 2, y: y - dd / 2, w: dd, h: dd }, p, { fill: i === cur ? P.accent2 : done ? P.accent : '#FFFFFF', line: P.line, notch: kind === 'cycle' ? 3 : 1 })
        if (done && kind !== 'cycle') drawPxIconC(g, 'check', side.x + p * 2 + dd / 2, y, dd * 0.9, { ...f.look.ip, a: '#FFFFFF' })
        T(t, side.x + p * 4 + dd, y, Math.min(rh * 0.36, fs), i === cur ? P.ink : P.mute, 'left', side.w - dd - p * 6, i === cur ? 900 : 600)
      })
      const main = { x: side.x + side.w + p * 3, y: inner.y, w: inner.w - side.w - p * 3, h: inner.h }
      T(kind === 'cycle' ? `第 ${Math.floor(Math.max(0, ts - 0.3) / (1.1 * n)) + 1} 轮 · ${cur + 1}/${n}` : `第 ${cur + 1} 步`, main.x, main.y + fs, fs * 0.9, P.mute)
      const big = items[cur] ?? ''
      T(big, main.x, main.y + main.h * 0.38, bigFs(big, main.w * 0.95, main.h * 0.22), P.ink, 'left', undefined, 900)
      const local = (Math.max(0, ts - 0.3) % 1.3) / 1.3
      if (kind === 'cycle') {
        const r = Math.min(main.w, main.h) * 0.16
        const ox = main.x + main.w * 0.75,
          oy = main.y + main.h * 0.7
        for (let k = 0; k < 12; k += 1) {
          const a = (k / 12) * Math.PI * 2 + ts * 2
          g.fillStyle = k < 3 ? P.accent : shade(P.panel, -0.2)
          g.fillRect(snap(ox + Math.cos(a) * r, p), snap(oy + Math.sin(a) * r, p), p * 2, p * 2)
        }
        return
      }
      blocks(c, { x: main.x, y: main.y + main.h * 0.6, w: main.w * 0.95, h: Math.max(p * 3, main.h * 0.08) }, (cur + (cur >= n - 1 ? 1 : local)) / n)
      const btn = { x: main.x + main.w * 0.55, y: main.y + main.h * 0.78, w: main.w * 0.4, h: Math.min(main.h * 0.17, p * 10) }
      button(c, btn, cur >= n - 1 ? '完成' : '下一步 >', (ts - 0.3) % 1.3 > 1.15)
      cursor(g, btn.x + btn.w * 0.7, btn.y + btn.h * 0.6, p)
      return
    }
    case 'bars':
    case 'podium': {
      const rows = items.map(kvOf)
      const max = Math.max(1, ...rows.map((r) => (Number.isFinite(r[1]) ? r[1] : 0)))
      const n = Math.max(1, rows.length)
      if (kind === 'podium') {
        const ord = [1, 0, 2].filter((k) => k < n)
        const cw = inner.w / ord.length
        ord.forEach((k, j) => {
          const name = rows[k]?.[0] ?? ''
          const h = inner.h * (k === 0 ? 0.55 : k === 1 ? 0.42 : 0.32) * stepped(easeOut(prog(ts, 0.2 + j * 0.2, 0.6)), 6)
          const pb = { x: inner.x + j * cw + p * 2, y: inner.y + inner.h - h, w: cw - p * 4, h: Math.max(p, h) }
          pxPanel(g, pb, p, { fill: [P.accent2, '#C9CED6', '#D9A066'][k]!, line: P.line, notch: 0 })
          T(String(k + 1), pb.x + pb.w / 2, pb.y + Math.min(pb.h * 0.4, fs * 1.4), fs * 1.2, P.ink, 'center', undefined, 900)
          T(name, pb.x + pb.w / 2, pb.y - fs * 0.8, fs, P.ink, 'center', cw, 900)
          if (k === 0) drawPxIconC(g, 'crown', pb.x + pb.w / 2, pb.y - fs * 2.2 - (Math.floor(ts * 3) % 2) * p, fs * 1.4, f.look.ip)
        })
        return
      }
      const tw = inner.w * 0.38
      const rh = Math.min(inner.h / n, p * 12)
      const hot = Math.floor(ts / 0.8) % n
      rows.forEach(([name, val], i) => {
        const y = inner.y + i * rh
        if (i === hot) {
          g.fillStyle = SEL
          g.fillRect(inner.x, y, tw, rh)
        }
        g.strokeStyle = shade(P.panel, -0.2)
        g.lineWidth = 1
        g.strokeRect(inner.x, y, tw * 0.6, rh)
        g.strokeRect(inner.x + tw * 0.6, y, tw * 0.4, rh)
        T(name, inner.x + p * 2, y + rh / 2, rh * 0.5, P.ink, 'left', tw * 0.55, 600)
        if (Number.isFinite(val)) T(String(val), inner.x + tw - p * 2, y + rh / 2, rh * 0.5, P.accentDark, 'right')
      })
      const ch = { x: inner.x + tw + p * 4, y: inner.y, w: inner.w - tw - p * 4, h: inner.h - fs * 1.4 }
      rows.forEach(([name, val], i) => {
        const vv = Number.isFinite(val) ? val : ((i + 1) / n) * max
        const k = stepped(easeOut(prog(ts, 0.2 + i * 0.15, 0.6)), 8)
        const bw = (ch.w / n) * 0.6
        const h = snap(ch.h * (vv / max) * k, p)
        pxPanel(g, { x: ch.x + (ch.w / n) * (i + 0.2), y: ch.y + ch.h - h, w: bw, h: Math.max(p, h) }, p, { fill: i === hot ? P.accent2 : P.accent, line: P.line, notch: 0 })
        T(name, ch.x + (ch.w / n) * (i + 0.5), ch.y + ch.h + fs * 0.7, fs * 0.8, P.mute, 'center', ch.w / n)
      })
      return
    }
    case 'growth': {
      const rows = items.map(kvOf)
      const vals = rows.map((r, i) => (Number.isFinite(r[1]) ? r[1] : (i + 1) * 20))
      const max = Math.max(1, ...vals)
      const ch = { x: inner.x + p * 2, y: inner.y + fs, w: inner.w - p * 4, h: inner.h - fs * 2.4 }
      g.fillStyle = shade(P.panel, -0.12)
      for (let k = 1; k < 4; k += 1) g.fillRect(ch.x, snap(ch.y + (ch.h * k) / 4, p), ch.w, Math.max(1, p * 0.5))
      const pts = vals.map((vv, i) => ({ x: ch.x + (ch.w * (i + 0.5)) / vals.length, y: ch.y + ch.h * (1 - vv / max) }))
      const k = prog(ts, 0.2, 1.2) * (pts.length - 1)
      for (let i = 0; i < pts.length - 1; i += 1) {
        if (i > k) break
        const e = Math.min(1, k - i)
        pxLine(g, pts[i]!.x, pts[i]!.y, lerp(pts[i]!.x, pts[i + 1]!.x, e), lerp(pts[i]!.y, pts[i + 1]!.y, e), p, '#2F8F4E')
      }
      pts.forEach((pt, i) => {
        if (i > k + 0.01) return
        g.fillStyle = '#2F8F4E'
        g.fillRect(snap(pt.x - p, p), snap(pt.y - p, p), p * 3, p * 3)
        T(rows[i]?.[0] ?? '', pt.x, ch.y + ch.h + fs * 0.8, fs * 0.8, P.mute, 'center', ch.w / pts.length)
      })
      const last = pts[pts.length - 1]!
      if (k >= pts.length - 1) {
        const bob = Math.floor(ts * 3) % 2 ? -p : 0
        T('▲ ' + (vals[vals.length - 1] ?? ''), last.x, last.y - fs + bob, fs, '#2F8F4E', 'center', undefined, 900)
      }
      return
    }
    case 'segbar':
    case 'counter': {
      const target = v(kind === 'counter' ? 12800 : 72)
      const k = easeOut(prog(ts, 0.2, 1.4))
      const fy = inner.y + inner.h * 0.3
      drawPxIconC(g, 'folder', inner.x + inner.w * 0.15, fy, inner.h * 0.35, f.look.ip)
      drawPxIconC(g, kind === 'counter' ? 'monitor' : 'folder', inner.x + inner.w * 0.85, fy, inner.h * 0.35, f.look.ip)
      const fly = (ts * 0.9) % 1
      drawPxIconC(g, 'clipboard', lerp(inner.x + inner.w * 0.22, inner.x + inner.w * 0.78, stepped(fly, 8)), fy - Math.sin(fly * Math.PI) * inner.h * 0.15, inner.h * 0.2, f.look.ip)
      if (kind === 'counter') {
        const num = Math.round(target * k).toLocaleString('en-US')
        T(num, cx, inner.y + inner.h * 0.68, bigFs(num, inner.w * 0.7, inner.h * 0.26), P.ink, 'center', undefined, 900)
        T(d.a || '次', cx, inner.y + inner.h * 0.9, fs * 0.9, P.mute, 'center')
        return
      }
      blocks(c, { x: inner.x + p * 2, y: inner.y + inner.h * 0.62, w: inner.w - p * 4, h: Math.max(p * 4, inner.h * 0.12) }, clamp01(target / 100) * k)
      T(`${Math.round(target * k)}%  ${d.a ?? ''}`, cx, inner.y + inner.h * 0.88, fs * 1.1, P.ink, 'center', inner.w, 900)
      return
    }
    case 'check':
    case 'files': {
      const n = Math.max(1, Math.min(6, items.length))
      if (kind === 'files') {
        const cw = inner.w / n
        const cur = Math.floor(Math.max(0, ts - 0.3) / 0.9) % n
        items.slice(0, n).forEach((t, i) => {
          const fx = inner.x + cw * (i + 0.5)
          drawPxIconC(g, 'folder', fx, inner.y + inner.h * 0.72, Math.min(cw * 0.6, inner.h * 0.35), f.look.ip)
          T(t, fx, inner.y + inner.h * 0.94, Math.min(fs, cw * 0.2), P.ink, 'center', cw)
        })
        const k = ((Math.max(0, ts - 0.3)) % 0.9) / 0.9
        const tx = lerp(cx, inner.x + cw * (cur + 0.5), stepped(k, 6)),
          ty = lerp(inner.y + inner.h * 0.18, inner.y + inner.h * 0.62, stepped(k, 6))
        drawPxIconC(g, ['image', 'film', 'music'][cur % 3]!, tx, ty, inner.h * 0.2, f.look.ip)
        cursor(g, tx + p * 2, ty + p * 2, p)
        return
      }
      const rh = inner.h / n
      items.slice(0, n).forEach((t, i) => {
        const done = ts > 0.4 + i * 0.6
        const y = inner.y + rh * (i + 0.5)
        const dd = Math.min(rh * 0.55, p * 9)
        pxPanel(g, { x: inner.x + p * 2, y: y - dd / 2, w: dd, h: dd }, p, { fill: '#FFFFFF', line: P.line, notch: 0 })
        if (done) drawPxIconC(g, 'check', inner.x + p * 2 + dd / 2, y, dd, f.look.ip)
        const tw = T(t, inner.x + p * 5 + dd, y, Math.min(rh * 0.45, fs * 1.3), done ? P.mute : P.ink, 'left', inner.w - dd - p * 8)
        if (done) {
          g.fillStyle = P.mute
          g.fillRect(inner.x + p * 5 + dd, snap(y, p), tw, p)
        }
      })
      return
    }
    case 'ring':
    case 'gauge':
    case 'battery': {
      const target = clamp01(v(kind === 'battery' ? 75 : kind === 'gauge' ? 80 : 68) / 100)
      const k = easeOut(prog(ts, 0.2, 1.3)) * target
      const r = Math.min(inner.w * 0.3, inner.h * 0.38)
      const ox = inner.x + inner.w * 0.32,
        oy = cy
      if (kind === 'battery') {
        const bb = { x: inner.x + inner.w * 0.1, y: cy - inner.h * 0.22, w: inner.w * 0.55, h: inner.h * 0.44 }
        pxPanel(g, bb, p, { fill: '#FFFFFF', line: P.line, notch: 1 })
        g.fillStyle = P.line
        g.fillRect(snap(bb.x + bb.w, p), snap(cy - bb.h * 0.18, p), p * 3, snap(bb.h * 0.36, p))
        const cells = 5
        for (let i = 0; i < cells; i += 1) {
          if (i >= Math.round(k * cells) && !(i === Math.round(k * cells) && Math.floor(ts * 2) % 2)) continue
          g.fillStyle = k < 0.25 ? '#E2574C' : P.accent
          g.fillRect(snap(bb.x + p * 2 + ((bb.w - p * 4) * i) / cells, p), bb.y + p * 2, snap((bb.w - p * 4) / cells - p, p), bb.h - p * 4)
        }
        T(Math.round(k * 100) + '%', inner.x + inner.w * 0.83, cy - fs * 0.3, fs * 1.6, P.ink, 'center', undefined, 900)
        T(d.a || '电量', inner.x + inner.w * 0.83, cy + fs * 1.2, fs * 0.8, P.mute, 'center')
        return
      }
      const span = kind === 'gauge' ? Math.PI * 1.2 : Math.PI * 2
      const a0 = kind === 'gauge' ? Math.PI * 0.9 : -Math.PI / 2
      const segs = 36
      for (let i = 0; i < segs; i += 1) {
        const a = a0 + (span * i) / segs
        g.fillStyle = i / segs < k / (kind === 'gauge' ? 1 : 1) ? P.accent : shade(P.panel, -0.15)
        g.fillRect(snap(ox + Math.cos(a) * r, p), snap(oy + Math.sin(a) * r, p), p * 3, p * 3)
      }
      if (kind === 'gauge') {
        const a = a0 + span * k + Math.sin(ts * 4) * 0.03
        pxLine(g, ox, oy, ox + Math.cos(a) * r * 0.8, oy + Math.sin(a) * r * 0.8, p, '#E2574C')
      }
      T(Math.round(k * 100) + '%', ox, oy, r * 0.45, P.ink, 'center', undefined, 900)
      const legend = { x: inner.x + inner.w * 0.66, y: inner.y + inner.h * 0.3 }
      ;[[d.a || (kind === 'gauge' ? 'CPU' : '已用'), P.accent], ['剩余', shade(P.panel, -0.15)]].forEach(([n, col], i) => {
        g.fillStyle = col!
        g.fillRect(snap(legend.x, p), snap(legend.y + i * fs * 1.6 - fs * 0.4, p), snap(fs * 0.8, p), snap(fs * 0.8, p))
        T(n!, legend.x + fs * 1.2, legend.y + i * fs * 1.6, fs * 0.9, P.ink)
      })
      return
    }
    case 'time':
    case 'route': {
      const n = Math.max(2, Math.min(6, items.length))
      const cur = Math.min(n - 1, Math.floor(Math.max(0, ts - 0.3) / 0.8))
      if (kind === 'route') {
        g.fillStyle = '#DDEBD2'
        g.fillRect(inner.x, inner.y, inner.w, inner.h)
        g.fillStyle = '#BFD8EE'
        g.fillRect(inner.x, snap(inner.y + inner.h * 0.7, p), inner.w, snap(inner.h * 0.12, p))
        const pts = Array.from({ length: n }, (_, i) => ({ x: inner.x + inner.w * ((i + 0.5) / n), y: inner.y + inner.h * (0.3 + 0.3 * hash(i * 5 + 1)) }))
        for (let i = 0; i < n - 1; i += 1)
          for (let q = 0; q < 1; q += 0.08) {
            g.fillStyle = i < cur ? '#3C6ED2' : '#8A8A8A'
            g.fillRect(snap(lerp(pts[i]!.x, pts[i + 1]!.x, q), p), snap(lerp(pts[i]!.y, pts[i + 1]!.y, q), p), p * 2, p * 2)
          }
        pts.forEach((pt, i) => {
          drawPxIconC(g, 'pin', pt.x, pt.y - fs * 0.6 - (i === cur ? (Math.floor(ts * 3) % 2) * p : 0), fs * 1.4, f.look.ip)
          T(items[i] ?? '', pt.x, pt.y + fs * 0.9, fs * 0.85, P.ink, 'center', inner.w / n, 900)
        })
        return
      }
      const y = cy
      g.fillStyle = shade(P.panel, -0.2)
      g.fillRect(inner.x, snap(y, p), inner.w, p * 2)
      items.slice(0, n).forEach((t, i) => {
        const x = inner.x + inner.w * ((i + 0.5) / n)
        const on = i <= cur
        pxPanel(g, { x: x - p * 3, y: y - p * 2, w: p * 6, h: p * 6 }, p, { fill: on ? P.accent : '#FFFFFF', line: P.line, notch: 1 })
        const bar = { x: x - inner.w / n * 0.42, y: i % 2 ? y + p * 6 : y - p * 4 - fs * 1.6, w: (inner.w / n) * 0.84, h: fs * 1.4 }
        if (on) pxPanel(g, bar, p, { fill: i === cur ? P.accent2 : P.accentSoft, line: P.line, notch: 0 })
        if (on) T(t, bar.x + bar.w / 2, bar.y + bar.h / 2, Math.min(fs * 0.85, bar.h * 0.6), P.ink, 'center', bar.w - p * 2)
      })
      return
    }
    case 'versus':
    case 'slider': {
      if (kind === 'slider') {
        const pic = { x: inner.x, y: inner.y, w: inner.w, h: inner.h }
        drawPic(g, f, pic, s.pics?.[0] ?? 0, 0, () => {
          g.fillStyle = P.accentSoft
          g.fillRect(pic.x, pic.y, pic.w, pic.h)
        })
        const k = 0.5 + 0.35 * Math.sin(ts * 1.2)
        const sx = snap(pic.x + pic.w * k, p)
        g.save()
        g.fillStyle = 'rgba(0,0,0,0.45)'
        g.fillRect(pic.x, pic.y, sx - pic.x, pic.h)
        g.restore()
        g.fillStyle = '#FFFFFF'
        g.fillRect(sx - p, pic.y, p * 2, pic.h)
        pxPanel(g, { x: sx - p * 4, y: cy - p * 4, w: p * 8, h: p * 8 }, p, { fill: '#FFFFFF', line: P.line, notch: 2 })
        T(d.a || '改之前', pic.x + p * 3, pic.y + fs, fs, '#FFFFFF', 'left', undefined, 900)
        T(d.b || '改之后', pic.x + pic.w - p * 3, pic.y + fs, fs, '#FFFFFF', 'right', undefined, 900)
        return
      }
      const half = (inner.w - p * 3) / 2
      for (const [i, name] of [[0, d.a || '以前'], [1, d.b || '现在']] as const) {
        const x = inner.x + i * (half + p * 3)
        pxPanel(g, { x, y: inner.y, w: half, h: inner.h }, p, { fill: i ? '#EAF7E6' : '#FBEAEA', line: P.line, notch: 0 })
        T(name + '.txt', x + p * 3, inner.y + fs, fs * 0.9, P.mute)
        const line = items[i] ?? items[0] ?? ''
        const big = bigFs(line, half * 0.85, inner.h * 0.25)
        const k = prog(ts, 0.3 + i * 0.5, 0.6)
        T(typed(line, k), x + p * 3, inner.y + inner.h * 0.55, big, i ? '#2F8F4E' : '#C0392B', 'left', undefined, 900)
        if (!i && k >= 1) {
          g.fillStyle = '#C0392B'
          g.fillRect(x + p * 3, snap(inner.y + inner.h * 0.55, p), measure(g, line, big, 900, DBODY(f)), p * 2)
        }
        if (i && k >= 1 && Math.floor(ts * 2) % 2) sparkle(g, x + half - p * 4, inner.y + p * 4, p, P.accent2, 2)
      }
      return
    }
    case 'funnel': {
      const n = Math.max(2, Math.min(5, items.length))
      const rh = inner.h / n
      items.slice(0, n).forEach((t, i) => {
        const k = stepped(prog(ts, 0.2 + i * 0.3, 0.3), 4)
        if (k <= 0) return
        const w = inner.w * (1 - (i / n) * 0.65)
        const bb = { x: cx - w / 2, y: inner.y + i * rh + p, w, h: rh - p * 2 }
        pxPanel(g, bb, p, { fill: [P.accentSoft, shade(P.accent, 0.4), P.accent, P.accentDark, P.line][i % 5]!, line: P.line, notch: 0 })
        T(t, cx, bb.y + bb.h / 2, Math.min(bb.h * 0.5, fs * 1.1), i >= 2 ? '#FFFFFF' : P.ink, 'center', bb.w - p * 2, 900)
      })
      const dy = inner.y + ((ts * 0.5) % 1) * inner.h
      g.fillStyle = P.accent2
      g.fillRect(snap(cx - p, p), snap(dy, p), p * 2, p * 2)
      return
    }
    case 'calendar': {
      const cols = 7,
        rows = 5
      const cw = inner.w / cols,
        ch = (inner.h - fs * 1.4) / rows
      T(d.a || '本月', inner.x + p * 2, inner.y + fs * 0.6, fs * 0.9, P.ink, 'left', undefined, 900)
      const total = Math.round(v(18))
      const k = Math.floor(easeOut(prog(ts, 0.2, 1.4)) * Math.min(total, cols * rows))
      for (let i = 0; i < cols * rows; i += 1) {
        const x = inner.x + (i % cols) * cw,
          y = inner.y + fs * 1.4 + Math.floor(i / cols) * ch
        g.strokeStyle = shade(P.panel, -0.2)
        g.lineWidth = 1
        g.strokeRect(x, y, cw, ch)
        T(String(i + 1), x + p, y + ch * 0.3, ch * 0.3, P.mute, 'left', undefined, 500)
        if (i < k) {
          g.fillStyle = i === k - 1 && Math.floor(ts * 2) % 2 ? P.accent2 : P.accentSoft
          g.fillRect(x + p, y + ch * 0.5, cw - p * 2, ch * 0.42)
        }
      }
      return
    }
    case 'clock': {
      const total = v(3) * 60
      const left = Math.max(0, total - ts * 7)
      const mm = String(Math.floor(left / 60)).padStart(2, '0'),
        ss = String(Math.floor(left % 60)).padStart(2, '0')
      const scr = { x: inner.x + inner.w * 0.08, y: inner.y + inner.h * 0.12, w: inner.w * 0.84, h: inner.h * 0.55 }
      pxPanel(g, scr, p, { fill: '#101418', line: P.line, notch: 1 })
      const blink = Math.floor(ts * 2) % 2 ? ':' : ' '
      T(mm + blink + ss, scr.x + scr.w / 2, scr.y + scr.h / 2, bigFs('00:00', scr.w * 0.8, scr.h * 0.7), '#8BD17C', 'center', undefined, 900)
      T(d.a || '倒计时', cx, inner.y + inner.h * 0.82, fs, P.ink, 'center')
      return
    }
    case 'search': {
      const q = d.a || items[0] || ''
      const bar = { x: inner.x, y: inner.y, w: inner.w, h: Math.min(inner.h * 0.2, p * 12) }
      pxPanel(g, bar, p, { fill: '#FFFFFF', line: P.line, notch: 2 })
      drawPxIconC(g, 'search', bar.x + bar.h * 0.55, bar.y + bar.h / 2, bar.h * 0.7, f.look.ip)
      const w = T(typed(q, prog(ts, 0.2, 1)), bar.x + bar.h * 1.2, bar.y + bar.h / 2, bar.h * 0.5, P.ink)
      if (Math.floor(ts * 3) % 2 === 0) {
        g.fillStyle = P.ink
        g.fillRect(snap(bar.x + bar.h * 1.2 + w + p, p), bar.y + bar.h * 0.25, p, bar.h * 0.5)
      }
      const hot = Math.floor(Math.max(0, ts - 1.4) / 0.8) % Math.max(1, Math.min(4, items.length))
      items.slice(0, 4).forEach((t, i) => {
        if (ts < 1.3 + i * 0.2) return
        const y = bar.y + bar.h + p * 3 + i * (inner.h - bar.h) * 0.24
        if (i === hot) {
          g.fillStyle = SEL
          g.fillRect(inner.x, y, inner.w, fs * 1.8)
        }
        T(t, inner.x + p * 2, y + fs * 0.7, fs, '#2C5BC2', 'left', inner.w * 0.9)
        g.fillStyle = shade(P.panel, -0.15)
        g.fillRect(inner.x + p * 2, y + fs * 1.5, inner.w * 0.7, p)
      })
      return
    }
    case 'chat': {
      const n = Math.min(4, items.length)
      const rh = inner.h / Math.max(1, n)
      items.slice(0, n).forEach((t, i) => {
        if (ts < 0.2 + i * 0.7) return
        const right = i % 2 === 1
        const size = Math.min(rh * 0.36, fs * 1.2)
        const tw = Math.min(inner.w * 0.7, measure(g, t, size, 800, DBODY(f)) + size * 1.2)
        const bx = { x: right ? inner.x + inner.w - tw - p * 2 : inner.x + p * 2, y: inner.y + i * rh + rh * 0.12, w: tw, h: rh * 0.7 }
        const bi = pxPanel(g, bx, p, { fill: right ? '#95EC69' : '#FFFFFF', line: P.line, notch: 2 })
        T(t, bi.x + bi.w / 2, bi.y + bi.h / 2, size, P.ink, 'center', bi.w * 0.92)
      })
      if (n && ts > 0.2 + n * 0.7)
        for (let k = 0; k < 3; k += 1) if (Math.floor(ts * 3) % 3 >= k) {
          g.fillStyle = P.mute
          g.fillRect(snap(inner.x + p * 4 + k * p * 3, p), snap(inner.y + inner.h - p * 3, p), p * 2, p * 2)
        }
      return
    }
    case 'tree': {
      const root = d.a || '内容策划'
      const rh = inner.h / (items.length + 1.4)
      drawPxIconC(g, 'folder', inner.x + rh * 0.5, inner.y + rh * 0.6, rh * 0.7, f.look.ip)
      T(root, inner.x + rh * 1.1, inner.y + rh * 0.6, rh * 0.45, P.ink, 'left', inner.w, 900)
      const hot = Math.floor(Math.max(0, ts - 1) / 0.8) % Math.max(1, items.length)
      items.forEach((t, i) => {
        if (ts < 0.3 + i * 0.3) return
        const y = inner.y + rh * (i + 1.6)
        if (i === hot && ts > 1) {
          g.fillStyle = SEL
          g.fillRect(inner.x + rh, y - rh * 0.4, inner.w - rh, rh * 0.8)
        }
        g.fillStyle = P.mute
        g.fillRect(inner.x + rh * 0.5, inner.y + rh, p, y - inner.y - rh)
        g.fillRect(inner.x + rh * 0.5, y, rh * 0.6, p)
        drawPxIconC(g, 'clipboard', inner.x + rh * 1.4, y, rh * 0.6, f.look.ip)
        T(t, inner.x + rh * 1.9, y, rh * 0.42, P.ink, 'left', inner.w - rh * 2)
      })
      return
    }
    case 'video': {
      const tracks = items.length ? items.slice(0, 3) : ['口播', '素材', '字幕']
      const th = (inner.h - p * 6) / (tracks.length + 0.8)
      const lw = inner.w * 0.18
      tracks.forEach((t, i) => {
        const y = inner.y + th * 0.8 + i * (th + p * 2)
        T(t, inner.x + lw * 0.5, y + th / 2, Math.min(th * 0.45, fs), P.ink, 'center', lw)
        let x = inner.x + lw,
          j = 0
        while (x < inner.x + inner.w - p) {
          const w = (inner.w - lw) * (0.2 + hash(i * 9 + j) * 0.3)
          if (prog(ts, 0.1 + j * 0.15 + i * 0.1, 0.2) > 0) pxPanel(g, { x, y, w: Math.min(w, inner.x + inner.w - x) - p, h: th }, p, { fill: [P.accent, P.accent2, '#8EC6EA'][i % 3]!, line: P.line, notch: 0 })
          x += w
          j += 1
        }
      })
      const ph = inner.x + lw + ((ts * 0.15) % 1) * (inner.w - lw)
      g.fillStyle = '#E2574C'
      g.fillRect(snap(ph, p), inner.y, p, inner.h)
      return
    }
    case 'rate': {
      const val = v(4.5)
      const k = easeOut(prog(ts, 0.2, 1.2))
      drawPxIconC(g, 'star', inner.x + inner.h * 0.3, inner.y + inner.h * 0.3, inner.h * 0.4, f.look.ip)
      T(d.a || '推荐指数', inner.x + inner.h * 0.65, inner.y + inner.h * 0.22, fs, P.ink, 'left', inner.w * 0.6, 900)
      T((val * k).toFixed(1), inner.x + inner.h * 0.65, inner.y + inner.h * 0.42, fs * 1.4, P.accentDark, 'left', undefined, 900)
      for (let i = 0; i < 5; i += 1) {
        const on = i < Math.round(val * k)
        drawPxIconC(g, 'star', inner.x + inner.w * (0.14 + i * 0.18), inner.y + inner.h * 0.75, Math.min(inner.w * 0.14, inner.h * 0.3), on ? f.look.ip : { ...f.look.ip, y: '#DDD', Y: '#BBB' })
      }
      if (k >= 1 && Math.floor(ts * 2) % 2) sparkle(g, inner.x + inner.w * 0.86, inner.y + inner.h * 0.6, p, P.accent2, 2)
      return
    }
    case 'player': {
      const scr = { x: inner.x, y: inner.y, w: inner.w, h: inner.h - fs * 1.8 }
      drawPic(g, f, scr, s.pics?.[0] ?? 0, ts, () => {
        g.fillStyle = '#222'
        g.fillRect(scr.x, scr.y, scr.w, scr.h)
        drawPxIconC(g, 'play', scr.x + scr.w / 2, scr.y + scr.h / 2, Math.min(scr.w, scr.h) * 0.35, f.look.ip)
      })
      const k = (ts * 0.12) % 1
      blocks(c, { x: inner.x + fs * 1.6, y: inner.y + inner.h - fs * 1.2, w: inner.w - fs * 1.8, h: Math.max(p * 3, fs * 0.6) }, k)
      drawPxIconC(g, 'play', inner.x + fs * 0.7, inner.y + inner.h - fs * 0.9, fs * 1.1, f.look.ip)
      T(d.a || '', scr.x + p * 3, scr.y + fs, fs, '#FFFFFF', 'left', undefined, 900)
      return
    }
  }
}
