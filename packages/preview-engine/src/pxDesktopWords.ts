/** 风格12「像素窗口台」的关键词 / 重点词 / 并列词排法（w01–w07 关键词、w08–w14 重点词、w15–w21 并列词） */
import { drawPxIconC } from './pixelIcons'
import { fitSize as fitK, measure, prog, pxPanel, pxText, shade, snap, sparkle, stepped, type Box } from './pixelKit'
/** 字放不下时可以缩到很小（不保底），不会冲出块 */
const fitSize = (g: CanvasRenderingContext2D, s: string, w: number, h: number, wt: number | string, fam: string): number => fitK(g, s, w, h, wt, fam, 0.05)
import { typed } from './pxStyleKit'
import { DBODY, DFONT, SEL, SEL_LINE, blocks, button, cursor, dpal, win, type DCtx } from './pxDesktopChrome'

export const DESK_WORDS: Array<[string, string]> = [
  ['w01', '关键词 · 桌面文件图标（新文件被框选）'],
  ['w02', '关键词 · 文件标签胶囊'],
  ['w03', '关键词 · 浏览器标签页'],
  ['w04', '关键词 · 搜索框下拉的历史记录'],
  ['w05', '关键词 · 桌面便签'],
  ['w06', '关键词 · 键盘按键'],
  ['w07', '关键词 · 程序坞图标 + 名字'],
  ['w08', '重点词 · 「提示」对话框 + 确定'],
  ['w09', '重点词 · 右下角弹出通知'],
  ['w10', '重点词 · 文件改名（字被选中高亮）'],
  ['w11', '重点词 · 「警告」框（是 / 否）'],
  ['w12', '重点词 · 开机画面 + 加载条'],
  ['w13', '重点词 · 命令行打字'],
  ['w14', '重点词 · 记事本大字 + 闪烁光标'],
  ['w15', '并列词 · 资源管理器文件列表'],
  ['w16', '并列词 · 一排文件夹图标'],
  ['w17', '并列词 · 右键菜单'],
  ['w18', '并列词 · 设置里的勾选项'],
  ['w19', '并列词 · 开始菜单'],
  ['w20', '并列词 · 下载队列（每行一条进度）'],
  ['w21', '并列词 · 侧栏目录树']
]
const ICONS = ['folder', 'clipboard', 'image', 'music', 'film', 'chart']

export function deskKeywords(c: DCtx, b: Box, words: string[], ts: number, look: string): void {
  const { g, p, f } = c
  const P = dpal(f)
  const n = Math.max(1, words.length)
  const T = (s: string, x: number, y: number, fs: number, color: string, align: CanvasTextAlign = 'center', shadow?: string): number =>
    pxText(g, s, x, y, fs, { family: DBODY(f), weight: 800, color, align, shadow, p })
  switch (look) {
    case 'w02':
    case 'w03': {
      const tabs = look === 'w03'
      const inner = tabs ? win(c, b, '浏览器', 'search') : b
      const tw = (inner.w - p * 2 * (n - 1)) / n
      const cur = tabs ? Math.min(n - 1, Math.floor(Math.max(0, ts - 0.2) / 0.9)) : n - 1
      words.forEach((w, i) => {
        if (stepped(prog(ts, 0.1 + i * 0.2, 0.25), 4) <= 0) return
        const tb = tabs ? { x: inner.x + i * (tw + p * 2), y: inner.y, w: tw, h: Math.min(inner.h * 0.35, p * 14) } : { x: inner.x + i * (tw + p * 2), y: inner.y + inner.h * 0.28, w: tw, h: inner.h * 0.44 }
        const ti = pxPanel(g, tb, p, { fill: i === cur ? '#FFFFFF' : shade(P.panel, -0.08), line: P.line, notch: tabs ? 1 : 3, shadow: P.shadow })
        if (!tabs) drawPxIconC(g, 'tag', ti.x + ti.h * 0.45, ti.y + ti.h / 2, ti.h * 0.5, f.look.ip)
        T(w, ti.x + ti.w / 2 + (tabs ? 0 : ti.h * 0.22), ti.y + ti.h / 2, fitSize(g, w, ti.w * (tabs ? 0.8 : 0.62), ti.h * 0.55, 800, DBODY(f)), P.ink)
        if (tabs && i === cur) {
          const body = { x: inner.x, y: tb.y + tb.h, w: inner.w, h: inner.y + inner.h - tb.y - tb.h }
          T(w, body.x + body.w / 2, body.y + body.h / 2, fitSize(g, w, body.w * 0.8, body.h * 0.6, 900, DBODY(f)), P.accentDark)
        }
      })
      return
    }
    case 'w04': {
      const bar = { x: b.x, y: b.y, w: b.w, h: Math.min(b.h * 0.3, p * 14) }
      pxPanel(g, bar, p, { fill: '#FFFFFF', line: P.line, notch: 2, shadow: P.shadow })
      drawPxIconC(g, 'search', bar.x + bar.h * 0.55, bar.y + bar.h / 2, bar.h * 0.65, f.look.ip)
      const q = words[0] ?? ''
      const w = T(typed(q, prog(ts, 0.1, 0.5)), bar.x + bar.h * 1.2, bar.y + bar.h / 2, bar.h * 0.5, P.ink, 'left')
      if (Math.floor(ts * 3) % 2 === 0) {
        g.fillStyle = P.ink
        g.fillRect(snap(bar.x + bar.h * 1.2 + w + p, p), bar.y + bar.h * 0.25, p, bar.h * 0.5)
      }
      const drop = { x: bar.x, y: bar.y + bar.h, w: bar.w, h: b.h - bar.h }
      const di = pxPanel(g, drop, p, { fill: '#FFFFFF', line: P.line, notch: 0, shadow: P.shadow })
      const rh = di.h / n
      const hot = Math.floor(Math.max(0, ts - 0.6) / 0.8) % n
      words.forEach((s, i) => {
        if (ts < 0.4 + i * 0.15) return
        const y = di.y + rh * (i + 0.5)
        if (i === hot) {
          g.fillStyle = SEL
          g.fillRect(di.x, di.y + rh * i, di.w, rh)
        }
        drawPxIconC(g, 'clock', di.x + rh * 0.5, y, rh * 0.55, f.look.ip)
        T(s, di.x + rh, y, Math.min(rh * 0.5, di.w * 0.1), P.ink, 'left')
      })
      return
    }
    case 'w05': {
      const cw = b.w / n
      const cols = ['#FFE97A', '#BFE8C8', '#FBC9D4', '#BFDDF5']
      words.forEach((w, i) => {
        if (stepped(prog(ts, 0.1 + i * 0.2, 0.25), 3) <= 0) return
        const nb = { x: b.x + i * cw + p * 2, y: b.y + p * 2 + (i % 2) * p * 3, w: cw - p * 4, h: b.h - p * 6 }
        const ni = pxPanel(g, nb, p, { fill: cols[i % 4]!, line: shade(cols[i % 4]!, -0.45), notch: 0, shadow: P.shadow })
        g.fillStyle = shade(cols[i % 4]!, -0.15)
        g.fillRect(ni.x, ni.y, ni.w, snap(Math.max(p * 2, ni.h * 0.12), p))
        T(w, ni.x + ni.w / 2, ni.y + ni.h * 0.58, fitSize(g, w, ni.w * 0.85, ni.h * 0.42, 900, DBODY(f)), P.ink)
      })
      return
    }
    case 'w06': {
      const cw = b.w / n
      words.forEach((w, i) => {
        if (ts < 0.1 + i * 0.2) return
        const press = Math.floor(Math.max(0, ts - 0.4) / 0.7) % n === i && (ts * 1.4) % 1 < 0.3
        const fs = fitSize(g, w, cw * 0.7, b.h * 0.35, 900, DBODY(f))
        const kb = { x: b.x + i * cw + p * 2, y: b.y + b.h * 0.15 + (press ? p * 2 : 0), w: cw - p * 4, h: b.h * 0.7 - (press ? p * 2 : 0) }
        const ki = pxPanel(g, kb, p, { fill: '#F2F2F2', line: P.line, notch: 2, shadow: press ? undefined : P.shadow, shadowK: 3 })
        g.fillStyle = '#D6D6D6'
        g.fillRect(ki.x, ki.y + ki.h - p * 3, ki.w, p * 3)
        T(w, ki.x + ki.w / 2, ki.y + ki.h * 0.45, fs, P.ink)
      })
      return
    }
    case 'w07': {
      const dock = { x: b.x, y: b.y + b.h * 0.18, w: b.w, h: b.h * 0.64 }
      const di = pxPanel(g, dock, p, { fill: shade(P.line, 0.25), line: P.line, notch: 3, alpha: 0.9 })
      const cw = di.w / n
      const hot = Math.floor(Math.max(0, ts - 0.3) / 0.9) % n
      words.forEach((w, i) => {
        if (stepped(prog(ts, 0.1 + i * 0.15, 0.2), 3) <= 0) return
        const bob = i === hot ? -Math.abs(Math.sin(ts * 6)) * p * 3 : 0
        const cx = di.x + cw * (i + 0.5)
        const ic = Math.min(cw * 0.45, di.h * 0.5)
        drawPxIconC(g, ICONS[i % ICONS.length]!, cx, di.y + di.h * 0.38 + snap(bob, p), ic, f.look.ip)
        T(w, cx, di.y + di.h * 0.82, fitSize(g, w, cw * 0.9, di.h * 0.22, 800, DBODY(f)), '#FFFFFF')
        if (i === hot) {
          g.fillStyle = '#FFFFFF'
          g.fillRect(snap(cx - p, p), snap(di.y + di.h - p * 2, p), p * 2, p)
        }
      })
      return
    }
  }
  // w01 桌面文件图标：一个个冒出来，最新那个被框选
  const cw = b.w / n
  const icon = Math.min(cw * 0.5, b.h * 0.5)
  words.forEach((w, i) => {
    if (prog(ts, 0.1 + i * 0.25, 0.2) <= 0) return
    const cx = b.x + cw * (i + 0.5),
      cy = b.y + b.h * 0.42
    if (i === n - 1 && Math.floor(ts * 2) % 4 !== 3) {
      const r = { x: snap(cx - cw * 0.45, p), y: snap(cy - icon * 0.62, p), w: snap(cw * 0.9, p), h: snap(icon * 1.75, p) }
      g.fillStyle = SEL
      g.fillRect(r.x, r.y, r.w, r.h)
      g.strokeStyle = SEL_LINE
      g.lineWidth = p
      g.strokeRect(r.x, r.y, r.w, r.h)
    }
    drawPxIconC(g, ICONS[i % 3]!, cx, cy, icon, f.look.ip)
    T(w, cx, cy + icon * 0.78, fitSize(g, w, cw * 0.9, icon * 0.4, 800, DBODY(f)), '#FFFFFF', 'center', P.line)
  })
}

export function deskEmphasis(c: DCtx, b: Box, text: string, ts: number, look: string): void {
  const { g, p, f } = c
  const P = dpal(f)
  if (!text) return
  const T = (s: string, x: number, y: number, fs: number, color: string, align: CanvasTextAlign = 'left', w = 900, font = DBODY(f)): number => pxText(g, s, x, y, fs, { family: font, weight: w, color, align })
  switch (look) {
    case 'w09': {
      const tb = { x: b.x, y: b.y + b.h * 0.12, w: b.w, h: b.h * 0.76 }
      const ti = pxPanel(g, tb, p, { fill: P.line, line: P.accent2, notch: 2, shadow: P.shadow })
      const ring = Math.floor(ts * 4) % 4 < 2 ? 1 : -1
      drawPxIconC(g, 'bell', ti.x + ti.h * 0.45 + (ts < 1.5 ? ring * p : 0), ti.y + ti.h / 2, ti.h * 0.5, f.look.ip)
      T('新通知 · 刚刚', ti.x + ti.h * 0.9, ti.y + ti.h * 0.26, ti.h * 0.16, P.accent2, 'left', 700, DFONT(f))
      T(typed(text, prog(ts, 0.2, 0.5)), ti.x + ti.h * 0.9, ti.y + ti.h * 0.64, fitSize(g, text, ti.w - ti.h * 1.2, ti.h * 0.42, 900, DBODY(f)), '#FFFFFF')
      return
    }
    case 'w10': {
      drawPxIconC(g, 'clipboard', b.x + b.w / 2, b.y + b.h * 0.33, Math.min(b.h * 0.42, b.w * 0.3), f.look.ip)
      const fs = fitSize(g, text, b.w * 0.9, b.h * 0.25, 900, DBODY(f))
      const tw = measure(g, text, fs, 900, DBODY(f))
      const sel = Math.floor(ts * 1.5) % 3 !== 2
      const r = { x: b.x + (b.w - tw) / 2 - p * 2, y: b.y + b.h * 0.74 - fs * 0.7, w: tw + p * 4, h: fs * 1.4 }
      g.fillStyle = sel ? '#3C6ED2' : '#FFFFFF'
      g.fillRect(snap(r.x, p), snap(r.y, p), snap(r.w, p), snap(r.h, p))
      g.strokeStyle = P.line
      g.lineWidth = p
      g.strokeRect(snap(r.x, p), snap(r.y, p), snap(r.w, p), snap(r.h, p))
      T(typed(text, prog(ts, 0.2, 0.7)), b.x + b.w / 2, b.y + b.h * 0.74, fs, sel ? '#FFFFFF' : P.ink, 'center')
      return
    }
    case 'w11': {
      const inner = win(c, b, '警告', 'bell')
      const ic = Math.min(inner.h * 0.5, inner.w * 0.2)
      const tri = { x: inner.x + p * 2, y: inner.y + inner.h * 0.38 - ic / 2, w: ic, h: ic }
      g.fillStyle = Math.floor(ts * 3) % 2 ? '#F2B632' : '#E8A21E'
      for (let k = 0; k < ic; k += p) g.fillRect(snap(tri.x + ic / 2 - k / 2, p), snap(tri.y + k, p), snap(Math.max(p, k), p), p)
      T('!', tri.x + ic / 2, tri.y + ic * 0.6, ic * 0.6, P.line, 'center')
      T(text, inner.x + ic * 1.5, inner.y + inner.h * 0.38, fitSize(g, text, inner.w - ic * 1.7, inner.h * 0.36, 900, DBODY(f)), P.ink)
      const bw = Math.min(inner.w * 0.26, p * 24),
        bh = Math.min(inner.h * 0.22, p * 10)
      const pick = ts > 1.2 && ts < 1.5
      button(c, { x: inner.x + inner.w - bw * 2 - p * 4, y: inner.y + inner.h - bh - p, w: bw, h: bh }, '是', pick)
      button(c, { x: inner.x + inner.w - bw - p * 2, y: inner.y + inner.h - bh - p, w: bw, h: bh }, '否')
      return
    }
    case 'w12': {
      const scr = pxPanel(g, b, p, { fill: shade(P.line, -0.2), line: P.line, notch: 1, shadow: P.shadow })
      drawPxIconC(g, 'monitor', scr.x + scr.w / 2, scr.y + scr.h * 0.25, Math.min(scr.h * 0.28, scr.w * 0.2), f.look.ip)
      T(text, scr.x + scr.w / 2, scr.y + scr.h * 0.56, fitSize(g, text, scr.w * 0.85, scr.h * 0.24, 900, DBODY(f)), '#FFFFFF', 'center')
      const k = prog(ts, 0.3, 1.4)
      blocks(c, { x: scr.x + scr.w * 0.2, y: scr.y + scr.h * 0.78, w: scr.w * 0.6, h: Math.max(p * 4, scr.h * 0.08) }, k < 1 ? k : 1)
      if (k >= 1 && Math.floor(ts * 2) % 2) T('准备就绪', scr.x + scr.w / 2, scr.y + scr.h * 0.92, Math.max(p * 3, scr.h * 0.06), P.accent2, 'center', 700, DFONT(f))
      return
    }
    case 'w13': {
      const inner = win(c, b, '命令提示符', 'monitor', true, '#101418')
      const fs = fitSize(g, text, inner.w * 0.7, inner.h * 0.3, 900, DBODY(f))
      T('C:\\> 重点', inner.x + p * 2, inner.y + fs * 0.6, fs * 0.45, '#8BD17C', 'left', 700, DFONT(f))
      const w = T(typed(text, prog(ts, 0.3, 0.8)), inner.x + p * 2, inner.y + inner.h * 0.6, fs, '#8BD17C')
      if (Math.floor(ts * 3) % 2 === 0) {
        g.fillStyle = '#8BD17C'
        g.fillRect(snap(inner.x + p * 3 + w, p), snap(inner.y + inner.h * 0.6 - fs * 0.45, p), p * 3, snap(fs * 0.9, p))
      }
      return
    }
    case 'w14': {
      const inner = win(c, b, '记事本 - 重点.txt', 'clipboard')
      g.fillStyle = shade(P.panel, -0.08)
      for (let y = inner.y + p * 6; y < inner.y + inner.h; y += p * 6) g.fillRect(inner.x, snap(y, p), inner.w, Math.max(1, p * 0.5))
      const fs = fitSize(g, text, inner.w * 0.9, inner.h * 0.5, 900, DBODY(f))
      const w = T(typed(text, prog(ts, 0.2, 0.7)), inner.x + p * 3, inner.y + inner.h / 2, fs, P.ink)
      if (Math.floor(ts * 2.5) % 2 === 0) {
        g.fillStyle = P.ink
        g.fillRect(snap(inner.x + p * 4 + w, p), snap(inner.y + inner.h / 2 - fs * 0.5, p), p, snap(fs, p))
      }
      return
    }
  }
  // w08 提示对话框：图标 + 大字 + [确定]，光标过来点一下
  const inner = win(c, b, '提示', 'bell')
  const ic = Math.min(inner.h * 0.45, inner.w * 0.2)
  drawPxIconC(g, 'star', inner.x + ic * 0.7, inner.y + inner.h * 0.38, ic, f.look.ip)
  const area = { x: inner.x + ic * 1.4, y: inner.y, w: inner.w - ic * 1.5, h: inner.h * 0.72 }
  T(text, area.x, area.y + area.h * 0.52, fitSize(g, text, area.w * 0.95, area.h * 0.5, 900, DBODY(f)), P.ink)
  const bw = Math.min(inner.w * 0.3, p * 30),
    bh = Math.min(inner.h * 0.22, p * 10)
  const btn = { x: inner.x + inner.w - bw - p * 2, y: inner.y + inner.h - bh - p, w: bw, h: bh }
  button(c, btn, '确定', ts > 1.4 && ts < 1.7)
  if (ts > 0.8 && ts < 2.2) cursor(g, btn.x + bw * 0.6, btn.y + bh * 0.5, p)
  if (ts > 1.6 && ts < 2) sparkle(g, btn.x + bw, btn.y, p, P.accent2, 2)
}

export function deskList(c: DCtx, b: Box, items: string[], ts: number, look: string): void {
  const { g, p, f } = c
  const P = dpal(f)
  const n = Math.max(1, items.length)
  const T = (s: string, x: number, y: number, fs: number, color: string, align: CanvasTextAlign = 'left', maxW?: number, w = 800): number => pxText(g, s, x, y, fs, { family: DBODY(f), weight: w, color, align, maxW, shadow: color === '#FFFFFF' ? P.line : undefined, p })
  const rowsIn = (inner: Box, draw: (s: string, i: number, y: number, rh: number) => void, t0 = 0.1, dt = 0.12): void => {
    const rh = Math.min(inner.h / n, c.S * 0.1)
    items.forEach((s, i) => {
      if (ts < t0 + i * dt) return
      draw(s, i, inner.y + rh * (i + 0.5), rh)
    })
  }
  switch (look) {
    case 'w16': {
      const cw = b.w / n
      const hot = Math.floor(Math.max(0, ts - 0.5) / 0.9) % n
      items.forEach((s, i) => {
        if (stepped(prog(ts, 0.1 + i * 0.15, 0.25), 4) <= 0) return
        const cx = b.x + cw * (i + 0.5)
        const ic = Math.min(cw * 0.55, b.h * 0.5)
        if (i === hot) {
          g.fillStyle = SEL
          g.fillRect(snap(cx - cw * 0.45, p), snap(b.y + b.h * 0.4 - ic * 0.6, p), snap(cw * 0.9, p), snap(ic * 1.7, p))
        }
        drawPxIconC(g, 'folder', cx, b.y + b.h * 0.4, ic, f.look.ip)
        T(s, cx, b.y + b.h * 0.4 + ic * 0.78, fitSize(g, s, cw * 0.9, ic * 0.35, 800, DBODY(f)), '#FFFFFF', 'center')
      })
      return
    }
    case 'w17':
    case 'w19': {
      const start = look === 'w19'
      const rh = Math.min(b.h / (n + (start ? 1 : 0)), p * 16)
      const mw = Math.min(b.w, start ? b.w * 0.75 : b.w * 0.8)
      const mh = rh * (n + (start ? 1 : 0)) + p * 2
      const mb = { x: b.x + (start ? 0 : (b.w - mw) / 2), y: b.y + (b.h - mh) / 2, w: mw, h: mh }
      const mi = pxPanel(g, mb, p, { fill: '#FFFFFF', line: P.line, notch: 0, shadow: P.shadow, shadowK: 2 })
      let y0 = mi.y
      if (start) {
        g.fillStyle = P.tab
        g.fillRect(mi.x, mi.y, mi.w, rh)
        T('开始 · 并列词', mi.x + p * 3, mi.y + rh / 2, rh * 0.5, '#FFFFFF', 'left', mi.w, 700)
        y0 += rh
      }
      const hot = Math.floor(Math.max(0, ts) * 1.2) % n
      items.forEach((s, i) => {
        if (ts < 0.05 + i * 0.08) return
        const y = y0 + i * rh
        if (i === hot) {
          g.fillStyle = start ? SEL : P.tab
          g.fillRect(mi.x, y, mi.w, rh)
        }
        if (start) drawPxIconC(g, ICONS[i % ICONS.length]!, mi.x + rh * 0.55, y + rh / 2, rh * 0.6, f.look.ip)
        pxText(g, s, mi.x + (start ? rh * 1.1 : p * 4), y + rh / 2, rh * 0.5, { family: DBODY(f), weight: 700, color: i === hot && !start ? '#FFFFFF' : P.ink, maxW: mi.w - p * 8 - (start ? rh : 0) })
        if (!start) T('▶', mi.x + mi.w - p * 3, y + rh / 2, rh * 0.35, i === hot ? '#FFFFFF' : P.mute, 'right')
      })
      return
    }
    case 'w18': {
      const inner = win(c, b, '设置', 'gear')
      rowsIn(inner, (s, i, y, rh) => {
        const dd = snap(Math.min(rh * 0.6, p * 9), p)
        pxPanel(g, { x: inner.x + p, y: y - dd / 2, w: dd, h: dd }, p, { fill: '#FFFFFF', line: P.line, notch: 0 })
        if (ts > 0.5 + i * 0.4) drawPxIconC(g, 'check', inner.x + p + dd / 2, y, dd, f.look.ip)
        T(s, inner.x + dd + p * 4, y, Math.min(rh * 0.5, inner.w * 0.08), P.ink, 'left', inner.w * 0.6)
        // 右边的开关
        const sw = { x: inner.x + inner.w - dd * 2.2, y: y - dd / 2, w: dd * 2, h: dd }
        const on = ts > 0.5 + i * 0.4
        pxPanel(g, sw, p, { fill: on ? P.accent : shade(P.panel, -0.2), line: P.line, notch: 2 })
        g.fillStyle = '#FFFFFF'
        g.fillRect(snap(on ? sw.x + sw.w - dd + p : sw.x + p, p), sw.y + p, snap(dd - p * 2, p), snap(dd - p * 2, p))
      })
      return
    }
    case 'w20': {
      const inner = win(c, b, '下载', 'folder')
      rowsIn(inner, (s, i, y, rh) => {
        const fs = Math.min(rh * 0.42, inner.w * 0.07)
        drawPxIconC(g, ICONS[i % ICONS.length]!, inner.x + rh * 0.4, y, rh * 0.6, f.look.ip)
        T(s, inner.x + rh * 0.9, y - rh * 0.15, fs, P.ink, 'left', inner.w * 0.45)
        const k = Math.min(1, Math.max(0, (ts - 0.3 - i * 0.35) / 1.2))
        blocks(c, { x: inner.x + rh * 0.9, y: y + rh * 0.12, w: inner.w * 0.62, h: Math.max(p * 3, rh * 0.2) }, k)
        T(k >= 1 ? '完成' : Math.round(k * 100) + '%', inner.x + inner.w - p, y, fs * 0.85, k >= 1 ? P.accentDark : P.mute, 'right')
      })
      return
    }
    case 'w21': {
      const inner = win(c, b, '目录', 'folder')
      const hot = Math.floor(Math.max(0, ts - 0.4) / 0.9) % n
      rowsIn(inner, (s, i, y, rh) => {
        const ind = (i % 3) * rh * 0.6
        if (i === hot) {
          g.fillStyle = SEL
          g.fillRect(inner.x, y - rh / 2, inner.w, rh)
        }
        g.fillStyle = P.mute
        if (i > 0) g.fillRect(snap(inner.x + rh * 0.3, p), snap(y - rh / 2, p), p, snap(rh / 2, p))
        g.fillRect(snap(inner.x + rh * 0.3, p), snap(y, p), snap(ind + rh * 0.3, p), p)
        drawPxIconC(g, i === hot ? 'folder' : 'clipboard', inner.x + rh * 0.9 + ind, y, rh * 0.6, f.look.ip)
        T(s, inner.x + rh * 1.4 + ind, y, Math.min(rh * 0.5, inner.w * 0.08), P.ink, 'left', inner.w - rh * 1.6 - ind)
      })
      return
    }
  }
  // w15 资源管理器
  const inner = win(c, b, '资源管理器 · 并列词', 'folder')
  const head = snap(Math.min(inner.h * 0.16, p * 8), p)
  g.fillStyle = shade(P.panel, -0.05)
  g.fillRect(inner.x, inner.y, inner.w, head)
  pxText(g, '名称', inner.x + p * 3, inner.y + head / 2, head * 0.6, { family: DFONT(f), color: P.mute })
  pxText(g, '类型', inner.x + inner.w * 0.7, inner.y + head / 2, head * 0.6, { family: DFONT(f), color: P.mute })
  const rh = (inner.h - head - p) / n
  const sel = Math.floor(Math.max(0, ts - 0.4) / 0.9) % n
  items.forEach((s, i) => {
    if (prog(ts, 0.1 + i * 0.12, 0.15) <= 0) return
    const y = inner.y + head + p + i * rh
    if (i === sel) {
      g.fillStyle = SEL
      g.fillRect(inner.x, y, inner.w, rh)
    }
    const ic = Math.min(rh * 0.7, p * 10)
    drawPxIconC(g, 'folder', inner.x + p * 2 + ic / 2, y + rh / 2, ic, f.look.ip)
    T(s, inner.x + p * 4 + ic, y + rh / 2, Math.min(rh * 0.55, inner.w * 0.08), P.ink, 'left', inner.w * 0.6 - ic)
    T('文件夹', inner.x + inner.w * 0.7, y + rh / 2, Math.min(rh * 0.42, inner.w * 0.05), P.mute, 'left', undefined, 500)
  })
}
