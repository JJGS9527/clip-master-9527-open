/**
 * 风格套件的零件：MG 演示 16 种、素材进出 16 种、字幕样式 15 种、版式转场 15 种。
 * 都按主题（styleKitThemes）换形状、字体和配色；p = 进度（0..1）。
 */
import { mixColor, rgba } from './motionLib/kit'
import { c01, drawCover, drawWindow, easeBack, easeInOut, easeOut, font, hash, kitEase, roundPath, type Box, type Ctx, type KitImage } from './styleKitDraw'
import type { KitShape } from './styleKitLayouts'
import { fitText, lightColor, wrapText } from './styleKitText'
import type { KitTheme } from './styleKitThemes'
import { PORTRAIT_CAPTION_BOTTOM, PORTRAIT_CAPTION_TOP } from './subtitleLayout'

// ── MG 演示 ───────────────────────────────────────────────────────────

export const KIT_MG = [
  ['bars', '柱形对比'], ['line', '趋势折线'], ['donut', '环形占比'], ['ring', '进度环'], ['counter', '数字滚动'],
  ['steps', '步骤阶梯'], ['timeline', '时间轴'], ['vs', '左右对比'], ['checklist', '清单打勾'], ['funnel', '漏斗'],
  ['cycle', '循环图'], ['matrix', '四象限'], ['ranking', '排行条'], ['gauge', '仪表盘'], ['waffle', '华夫格占比'], ['flow', '流程节点']
] as const
export type KitMgKind = typeof KIT_MG[number][0]
export type KitMgData = { title?: string; items?: string[]; values?: number[]; value?: string; label?: string }
const DEF_ITEMS = ['选题', '拍摄', '剪辑', '发布', '复盘']
const DEF_VALUES = [42, 68, 55, 86, 74]

function panel(g: Ctx, b: Box, th: KitTheme, unit: number): Box {
  g.save()
  g.shadowColor = rgba('#000', 0.12 + th.shadow * 0.15); g.shadowBlur = unit * 0.02 * th.shadow; g.shadowOffsetY = unit * 0.006 * th.shadow
  roundPath(g, b, th.radius * unit, th.hand, 3)
  g.fillStyle = th.family === 'saas' && th.dark ? rgba(th.card, 0.86) : th.card
  g.fill()
  g.restore()
  if (th.stroke > 0) { g.strokeStyle = rgba(th.ink, 0.5); g.lineWidth = Math.max(1, th.stroke * unit); roundPath(g, b, th.radius * unit, th.hand, 3); g.stroke() }
  const pad = Math.min(b.w, b.h) * 0.08
  return { x: b.x + pad, y: b.y + pad, w: b.w - pad * 2, h: b.h - pad * 2 }
}
function label(g: Ctx, th: KitTheme, text: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'center', weight = 600): void {
  g.font = font(th, 'font', size, weight); g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(text, x, y)
}

export function drawKitMg(g: Ctx, kind: KitMgKind, b0: Box, th: KitTheme, p: number, unit: number, data: KitMgData = {}): void {
  const items = (data.items?.length ? data.items : DEF_ITEMS).slice(0, 6)
  const values = data.values?.length ? data.values : DEF_VALUES
  const k = kitEase(th, p)
  const ink = th.ink
  const soft = rgba(th.ink, 0.12)
  g.save()
  const titleH = data.title ? Math.min(b0.h * 0.16, unit * 0.06) : 0
  const b1 = panel(g, b0, th, unit)
  if (data.title) {
    const f = fitText(g, th, 'title', data.title, b1.w, titleH, 1, titleH * 0.75)
    g.font = font(th, 'title', f.size); g.fillStyle = ink; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(f.lines[0] ?? '', b1.x, b1.y + titleH / 2)
  }
  const b = { x: b1.x, y: b1.y + titleH * 1.15, w: b1.w, h: b1.h - titleH * 1.15 }
  const fs = Math.max(8, Math.min(b.h * 0.08, unit * 0.026))
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2
  const col = (i: number): string => (i % 2 ? th.accent2 : th.accent)
  switch (kind) {
    case 'bars': {
      const n = Math.min(items.length, 5), gw = b.w / n
      items.slice(0, n).forEach((it, i) => {
        const v = (values[i % values.length] as number) / 100
        const h = (b.h - fs * 2.6) * v * c01(k * 1.4 - i * 0.1)
        roundPath(g, { x: b.x + gw * (i + 0.2), y: b.y + b.h - fs * 1.8 - h, w: gw * 0.6, h }, Math.min(gw * 0.1, unit * 0.008))
        g.fillStyle = i === 3 ? th.accent : mixColor(th.accent, th.card, 0.45); g.fill()
        label(g, th, it, b.x + gw * (i + 0.5), b.y + b.h - fs * 0.8, fs, ink)
        label(g, th, String(Math.round(v * 100 * c01(k * 1.4 - i * 0.1))), b.x + gw * (i + 0.5), b.y + b.h - fs * 2.4 - h, fs * 0.9, th.ink2)
      })
      break
    }
    case 'line': {
      const n = Math.min(values.length, 6)
      const pt = (i: number): [number, number] => [b.x + (b.w * i) / (n - 1), b.y + b.h * 0.85 - (b.h * 0.7 * (values[i] as number)) / 100]
      g.strokeStyle = soft; g.lineWidth = 1
      for (let i = 0; i < 4; i += 1) { const y = b.y + b.h * (0.15 + i * 0.233); g.beginPath(); g.moveTo(b.x, y); g.lineTo(b.x + b.w, y); g.stroke() }
      const reach = k * (n - 1)
      g.strokeStyle = th.accent; g.lineWidth = Math.max(2, unit * 0.006); g.lineJoin = 'round'; g.lineCap = 'round'
      g.beginPath()
      for (let i = 0; i < n - 1 && i < reach; i += 1) {
        const [x0, y0] = pt(i), [x1, y1] = pt(i + 1), f = Math.min(1, reach - i)
        if (i === 0) g.moveTo(x0, y0)
        g.lineTo(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f)
      }
      g.stroke()
      for (let i = 0; i <= Math.min(n - 1, Math.floor(reach)); i += 1) { const [x, y] = pt(i); g.fillStyle = th.card; g.beginPath(); g.arc(x, y, unit * 0.008, 0, Math.PI * 2); g.fill(); g.strokeStyle = th.accent; g.stroke() }
      break
    }
    case 'donut':
    case 'ring': {
      const r = Math.min(b.w, b.h) * 0.4
      const ox = kind === 'donut' ? b.x + r * 1.1 : cx
      g.lineWidth = r * 0.32; g.strokeStyle = soft; g.beginPath(); g.arc(ox, cy, r, 0, Math.PI * 2); g.stroke()
      if (kind === 'donut') {
        let a0 = -Math.PI / 2
        values.slice(0, 4).forEach((v, i) => {
          const sum = values.slice(0, 4).reduce((s, x) => s + x, 0)
          const a1 = a0 + (Math.PI * 2 * v) / sum * k
          g.strokeStyle = [th.accent, th.accent2, mixColor(th.accent, th.card, 0.5), th.ink2][i] as string
          g.beginPath(); g.arc(ox, cy, r, a0, a1); g.stroke(); a0 = a1
          label(g, th, `${items[i] ?? ''} ${Math.round((v / sum) * 100)}%`, b.x + r * 2.5, b.y + b.h * (0.2 + i * 0.2), fs, ink, 'left')
          g.fillStyle = [th.accent, th.accent2, mixColor(th.accent, th.card, 0.5), th.ink2][i] as string
          g.fillRect(b.x + r * 2.3, b.y + b.h * (0.2 + i * 0.2) - fs * 0.35, fs * 0.7, fs * 0.7)
        })
      } else {
        const v = (values[3] as number) / 100
        g.strokeStyle = th.accent; g.lineCap = 'round'; g.beginPath(); g.arc(ox, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * v * k); g.stroke()
        g.font = font(th, 'num', r * 0.55, 900); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`${Math.round(v * 100 * k)}%`, ox, cy)
      }
      break
    }
    case 'counter': {
      // 编排给了数值就滚到这个数（保留前后的字），没给才用示例数
      const raw = data.value || '12,800+'
      const m = /^(\D*?)([\d,]+(?:\.\d+)?)(.*)$/.exec(raw)
      const target = m ? Number((m[2] as string).replace(/,/g, '')) : 0
      const dec = m ? ((m[2] as string).split('.')[1] ?? '').length : 0
      const shown = m ? `${m[1]}${(target * easeOut(p)).toFixed(dec).replace(/\B(?=(\d{3})+(?!\d))/g, (m[2] as string).includes(',') ? ',' : '')}${m[3]}` : raw
      const f = fitText(g, th, 'num', raw, b.w * 0.9, b.h * 0.55, 1, b.h * 0.5, 900)
      g.font = font(th, 'num', f.size, 900); g.fillStyle = th.accent; g.textAlign = 'center'; g.textBaseline = 'middle'
      g.fillText(shown, cx, b.y + b.h * 0.42)
      label(g, th, data.label ?? (data.value ? '' : '本月播放次数'), cx, b.y + b.h * 0.82, fs * 1.3, th.ink2)
      break
    }
    case 'steps': {
      const n = Math.min(items.length, 5)
      for (let i = 0; i < n; i += 1) {
        const a = c01(k * (n + 1) - i)
        const w = b.w / n, h = (b.h * 0.25) + (b.h * 0.6 * (i + 1)) / n
        const x = b.x + i * w, y = b.y + b.h - h * easeBack(a)
        roundPath(g, { x: x + w * 0.06, y, w: w * 0.88, h: h * easeBack(a) }, unit * 0.008)
        g.fillStyle = i === n - 1 ? th.accent : mixColor(th.accent, th.card, 0.6 - i * 0.1); g.fill()
        g.globalAlpha = a
        label(g, th, String(i + 1), x + w / 2, y + fs * 1.4, fs * 1.4, i === n - 1 ? th.card : ink, 'center', 900)
        label(g, th, items[i] ?? '', x + w / 2, y + fs * 3, fs, i === n - 1 ? th.card : ink)
        g.globalAlpha = 1
      }
      break
    }
    case 'timeline': {
      const n = Math.min(items.length, 5)
      const y = cy
      g.strokeStyle = soft; g.lineWidth = Math.max(2, unit * 0.004); g.beginPath(); g.moveTo(b.x, y); g.lineTo(b.x + b.w, y); g.stroke()
      g.strokeStyle = th.accent; g.beginPath(); g.moveTo(b.x, y); g.lineTo(b.x + b.w * k, y); g.stroke()
      for (let i = 0; i < n; i += 1) {
        const x = b.x + (b.w * (i + 0.5)) / n
        const on = k >= (i + 0.5) / n
        g.fillStyle = on ? th.accent : th.card; g.strokeStyle = on ? th.accent : soft
        g.beginPath(); g.arc(x, y, unit * 0.012, 0, Math.PI * 2); g.fill(); g.stroke()
        label(g, th, `${2020 + i}`, x, y + (i % 2 ? 1 : -1) * fs * 1.6, fs * 0.9, th.ink2, 'center', 700)
        label(g, th, items[i] ?? '', x, y + (i % 2 ? 1 : -1) * fs * 3, fs, ink)
      }
      break
    }
    case 'vs': {
      const w = b.w * 0.44
      for (const [i, side] of [[0, b.x], [1, b.x + b.w - w]] as Array<[number, number]>) {
        const a = c01(k * 2 - i * 0.4)
        g.save(); g.translate((i ? 1 : -1) * (1 - a) * w * 0.4, 0); g.globalAlpha = a
        roundPath(g, { x: side, y: b.y, w, h: b.h }, th.radius * unit)
        g.fillStyle = i ? mixColor(th.accent2, th.card, 0.5) : mixColor(th.accent, th.card, 0.75); g.fill()
        label(g, th, i ? 'AI 剪辑' : '传统剪辑', side + w / 2, b.y + b.h * 0.2, fs * 1.3, ink, 'center', 800)
        label(g, th, i ? '10 分钟' : '3 小时', side + w / 2, b.y + b.h * 0.5, fs * 2.2, i ? th.accent : th.ink2, 'center', 900)
        label(g, th, i ? '自动出片' : '手动对轨', side + w / 2, b.y + b.h * 0.78, fs, th.ink2)
        g.restore()
      }
      g.font = font(th, 'num', fs * 1.8, 900); g.fillStyle = th.accent; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('VS', cx, cy)
      break
    }
    case 'checklist': {
      const n = Math.min(items.length, 5), rh = b.h / n
      items.slice(0, n).forEach((it, i) => {
        const a = c01(k * (n + 1) - i)
        const y = b.y + rh * (i + 0.5)
        const s = rh * 0.42
        roundPath(g, { x: b.x, y: y - s / 2, w: s, h: s }, s * 0.25); g.fillStyle = a > 0.6 ? th.accent : th.card; g.fill(); g.strokeStyle = th.accent; g.lineWidth = Math.max(1.5, unit * 0.003); g.stroke()
        if (a > 0.6) { g.strokeStyle = th.card; g.lineWidth = Math.max(2, s * 0.14); g.beginPath(); g.moveTo(b.x + s * 0.22, y); g.lineTo(b.x + s * 0.44, y + s * 0.2); g.lineTo(b.x + s * 0.8, y - s * 0.24); g.stroke() }
        g.globalAlpha = 0.35 + 0.65 * a
        // 条目字号跟着行高走（原来跟着 fs，大卡片里字太小），再按卡片宽度收
        const f = fitText(g, th, 'font', it, b.w - s * 1.8, rh * 0.5, 1, Math.min(rh * 0.3, unit * 0.05), 700)
        label(g, th, f.lines[0] ?? it, b.x + s * 1.6, y, f.size, ink, 'left', 700)
        g.globalAlpha = 1
      })
      break
    }
    case 'funnel': {
      const n = Math.min(items.length, 4), rh = b.h / n
      for (let i = 0; i < n; i += 1) {
        const a = c01(k * (n + 1) - i)
        const w0 = b.w * (1 - i * 0.18), w1 = b.w * (1 - (i + 1) * 0.18)
        const y = b.y + i * rh
        g.globalAlpha = a
        g.beginPath(); g.moveTo(cx - w0 / 2, y); g.lineTo(cx + w0 / 2, y); g.lineTo(cx + w1 / 2, y + rh * 0.9); g.lineTo(cx - w1 / 2, y + rh * 0.9); g.closePath()
        g.fillStyle = mixColor(th.accent, th.card, i * 0.2); g.fill()
        label(g, th, `${items[i] ?? ''} ${100 - i * 22}%`, cx, y + rh * 0.45, Math.min(fs * 1.2, rh * 0.36), lightColor(mixColor(th.accent, th.card, i * 0.2)) ? th.ink : th.card, 'center', 800)
      }
      g.globalAlpha = 1
      break
    }
    case 'cycle': {
      const n = Math.min(items.length, 4), r = Math.min(b.w, b.h) * 0.36
      g.strokeStyle = th.accent; g.lineWidth = Math.max(2, unit * 0.004)
      g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); g.stroke()
      for (let i = 0; i < n; i += 1) {
        const a = -Math.PI / 2 + (Math.PI * 2 * i) / n
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r
        const on = k >= i / n
        roundPath(g, { x: x - r * 0.42, y: y - fs * 1.1, w: r * 0.84, h: fs * 2.2 }, fs * 1.1); g.fillStyle = on ? th.accent : th.card; g.fill(); g.strokeStyle = th.accent; g.stroke()
        label(g, th, items[i] ?? '', x, y, fs, on ? (lightColor(th.accent) ? th.ink : th.card) : ink, 'center', 800)
      }
      break
    }
    case 'matrix': {
      const w = b.w / 2, h = b.h / 2
      const names = ['高价值 · 低成本', '高价值 · 高成本', '低价值 · 低成本', '低价值 · 高成本']
      for (let i = 0; i < 4; i += 1) {
        const a = c01(k * 5 - i)
        const x = b.x + (i % 2) * w, y = b.y + Math.floor(i / 2) * h
        g.globalAlpha = a
        roundPath(g, { x: x + w * 0.03, y: y + h * 0.04, w: w * 0.94, h: h * 0.92 }, th.radius * unit * 0.6)
        g.fillStyle = i === 0 ? th.accent : mixColor(th.ink, th.card, 0.9 - i * 0.03); g.fill()
        label(g, th, names[i] as string, x + w / 2, y + h / 2, fs, i === 0 ? (lightColor(th.accent) ? th.ink : th.card) : ink, 'center', 800)
      }
      g.globalAlpha = 1
      break
    }
    case 'ranking': {
      const n = Math.min(items.length, 5), rh = b.h / n
      const sorted = items.slice(0, n).map((it, i) => ({ it, v: values[i % values.length] as number })).sort((x, y) => y.v - x.v)
      sorted.forEach(({ it, v }, i) => {
        const y = b.y + rh * i
        const w = (b.w * 0.62 * v) / 100 * c01(k * 1.5 - i * 0.12)
        label(g, th, `${i + 1}`, b.x + fs * 0.6, y + rh / 2, fs * 1.3, i === 0 ? th.accent : th.ink2, 'center', 900)
        label(g, th, it, b.x + fs * 1.8, y + rh / 2, fs, ink, 'left', 700)
        roundPath(g, { x: b.x + b.w * 0.33, y: y + rh * 0.25, w: Math.max(1, w), h: rh * 0.5 }, rh * 0.25); g.fillStyle = i === 0 ? th.accent : mixColor(th.accent, th.card, 0.5); g.fill()
      })
      break
    }
    case 'gauge': {
      const r = Math.min(b.w / 2, b.h * 0.8) * 0.9, oy = b.y + b.h * 0.85
      g.lineWidth = r * 0.18; g.lineCap = 'round'
      g.strokeStyle = soft; g.beginPath(); g.arc(cx, oy, r, Math.PI, 0); g.stroke()
      const v = (values[3] as number) / 100 * k
      g.strokeStyle = th.accent; g.beginPath(); g.arc(cx, oy, r, Math.PI, Math.PI + Math.PI * v); g.stroke()
      const a = Math.PI + Math.PI * v
      g.strokeStyle = ink; g.lineWidth = Math.max(2, unit * 0.005); g.beginPath(); g.moveTo(cx, oy); g.lineTo(cx + Math.cos(a) * r * 0.75, oy + Math.sin(a) * r * 0.75); g.stroke()
      g.fillStyle = ink; g.beginPath(); g.arc(cx, oy, unit * 0.012, 0, Math.PI * 2); g.fill()
      label(g, th, `${Math.round(v * 100)}`, cx, oy - r * 0.38, r * 0.3, ink, 'center', 900)
      break
    }
    case 'waffle': {
      const cols = 10, s = Math.min(b.w / cols, b.h / cols) * 0.86, gap = s * 0.16
      const ox = cx - (cols * (s + gap)) / 2, oy = cy - (cols * (s + gap)) / 2
      const fillN = Math.round((values[1] as number) * k)
      for (let i = 0; i < 100; i += 1) {
        const x = ox + (i % cols) * (s + gap), y = oy + Math.floor(i / cols) * (s + gap)
        roundPath(g, { x, y, w: s, h: s }, s * 0.25); g.fillStyle = i < fillN ? th.accent : soft; g.fill()
      }
      break
    }
    case 'flow': {
      const n = Math.min(items.length, 4), w = b.w / n
      for (let i = 0; i < n; i += 1) {
        const a = c01(k * (n + 0.5) - i)
        const x = b.x + i * w
        g.globalAlpha = a
        roundPath(g, { x: x + w * 0.08, y: cy - b.h * 0.22, w: w * 0.68, h: b.h * 0.44 }, th.radius * unit + unit * 0.01); g.fillStyle = i === n - 1 ? th.accent : th.paper; g.fill()
        g.strokeStyle = th.accent; g.lineWidth = Math.max(1.5, unit * 0.003); g.stroke()
        label(g, th, items[i] ?? '', x + w * 0.42, cy, fs * 1.1, i === n - 1 ? (lightColor(th.accent) ? th.ink : th.card) : ink, 'center', 800)
        if (i < n - 1) {
          const ax = x + w * 0.8, aw = w * 0.24 * c01(a * 2 - 1)
          g.fillStyle = th.accent; g.beginPath(); g.moveTo(ax, cy - fs * 0.4); g.lineTo(ax + aw, cy); g.lineTo(ax, cy + fs * 0.4); g.closePath(); g.fill()
        }
      }
      g.globalAlpha = 1
      break
    }
  }
  g.restore()
  void col
  void easeInOut
}

// ── 素材进出 ──────────────────────────────────────────────────────────

export const KIT_MAT_ENTER = [
  ['slideL', '从左滑入'], ['slideR', '从右滑入'], ['rise', '从下升起'], ['drop', '从上落下'], ['pop', '弹出放大'], ['iris', '圆形展开'],
  ['wipe', '斜向擦出'], ['blinds', '百叶展开'], ['flip', '翻牌'], ['fold', '对折展开'], ['zoom', '推近显影'], ['swing', '摆入落定'],
  ['stack', '叠卡洗出'], ['doors', '对开门'], ['blob', '软团扩散'], ['shutter', '横条快门']
] as const
export type KitMatEnter = typeof KIT_MAT_ENTER[number][0]

export function drawKitMat(g: Ctx, kind: KitMatEnter, b: Box, shape: KitShape | undefined, th: KitTheme, unit: number, img: KitImage | null, p: number, seed = 0, tilt = 0): void {
  const k = kitEase(th, p)
  const e = easeOut(p)
  const content = (zoom = 1) => (inner: Box) => drawCover(g, img, inner, zoom, 0.5)
  const win = (bb: Box, zoom = 1, t2 = tilt): void => drawWindow(g, bb, shape, th, unit, seed, content(zoom), t2)
  g.save()
  switch (kind) {
    case 'slideL': case 'slideR': {
      const dx = (1 - k) * (b.w + unit * 0.1) * (kind === 'slideL' ? -1 : 1)
      g.globalAlpha = c01(p * 2.5); win({ ...b, x: b.x + dx }); break
    }
    case 'rise': case 'drop': {
      const dy = (1 - k) * (b.h * 0.8 + unit * 0.05) * (kind === 'rise' ? 1 : -1)
      g.globalAlpha = c01(p * 2.5); win({ ...b, y: b.y + dy }); break
    }
    case 'pop': {
      const s = 0.35 + 0.65 * easeBack(p, 2.2)
      g.translate(b.x + b.w / 2, b.y + b.h / 2); g.scale(s, s); g.translate(-(b.x + b.w / 2), -(b.y + b.h / 2))
      g.globalAlpha = c01(p * 3); win(b); break
    }
    case 'iris': case 'blob': {
      g.beginPath()
      const R = Math.hypot(b.w, b.h) * 0.55 * e
      if (kind === 'iris') g.arc(b.x + b.w / 2, b.y + b.h / 2, Math.max(1, R), 0, Math.PI * 2)
      else for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.2) {
        const rr = Math.max(1, R * 1.25 * (1 + 0.12 * Math.sin(a * 3 + seed + p * 4)))
        const x = b.x + b.w * 0.15 + Math.cos(a) * rr, y = b.y + b.h * 0.85 + Math.sin(a) * rr
        if (a === 0) g.moveTo(x, y); else g.lineTo(x, y)
      }
      g.closePath(); g.clip(); win(b, 1 + (1 - e) * 0.15); break
    }
    case 'wipe': {
      const s = (b.w + b.h) * e
      g.beginPath(); g.moveTo(b.x - unit * 0.1, b.y - unit * 0.1); g.lineTo(b.x + s, b.y - unit * 0.1); g.lineTo(b.x + s - b.h - unit * 0.2, b.y + b.h + unit * 0.1); g.lineTo(b.x - unit * 0.1, b.y + b.h + unit * 0.1); g.closePath(); g.clip()
      win(b); break
    }
    case 'blinds': case 'shutter': {
      const n = 6
      g.beginPath()
      for (let i = 0; i < n; i += 1) {
        const a = c01(p * 1.6 - i * 0.1)
        if (kind === 'blinds') { const w = b.w / n; g.rect(b.x + i * w + (w * (1 - easeOut(a))) / 2, b.y - unit * 0.05, w * easeOut(a) + 1, b.h + unit * 0.1) }
        else { const h = b.h / n; g.rect(b.x - unit * 0.05, b.y + i * h, (b.w + unit * 0.1) * easeOut(a), h + 1) }
      }
      g.clip(); win(b); break
    }
    case 'flip': {
      const sx = Math.max(0.02, Math.abs(Math.cos((1 - k) * Math.PI / 2)))
      g.translate(b.x + b.w / 2, 0); g.scale(sx, 1); g.translate(-(b.x + b.w / 2), 0); win(b); break
    }
    case 'fold': {
      const sy = Math.max(0.02, e)
      g.translate(0, b.y); g.scale(1, sy); g.translate(0, -b.y)
      win(b)
      g.fillStyle = rgba('#000', 0.25 * (1 - e)); g.fillRect(b.x, b.y + b.h / 2, b.w, b.h / 2)
      break
    }
    case 'zoom': g.globalAlpha = c01(p * 1.4); win(b, 1 + (1 - e) * 0.6); break
    case 'swing': {
      const a = (1 - easeBack(p, 2.4)) * -0.5
      g.translate(b.x, b.y); g.rotate(a); g.translate(-b.x, -b.y); g.globalAlpha = c01(p * 3); win(b); break
    }
    case 'stack': {
      for (let i = 2; i >= 1; i -= 1) {
        const off = unit * 0.02 * i * (0.4 + 0.6 * e)
        g.save(); g.globalAlpha = 0.9; g.translate(off, -off * 0.6)
        drawWindow(g, b, shape, th, unit, seed + i, (inner) => { g.fillStyle = mixColor(th.card, th.accent, 0.15 * i); g.fillRect(inner.x, inner.y, inner.w, inner.h) }, tilt + i * 3 * e)
        g.restore()
      }
      g.translate((1 - k) * -b.w * 0.25, (1 - k) * b.h * 0.2); win(b, 1, tilt - (1 - k) * 8); break
    }
    case 'doors': {
      win(b)
      const half = (b.w / 2) * (1 - e)
      g.fillStyle = th.card
      g.fillRect(b.x - 1, b.y - 1, half + 1, b.h + 2)
      g.fillRect(b.x + b.w - half, b.y - 1, half + 1, b.h + 2)
      g.fillStyle = rgba(th.ink, 0.12); g.fillRect(b.x + half - unit * 0.004, b.y, unit * 0.004, b.h); g.fillRect(b.x + b.w - half, b.y, unit * 0.004, b.h)
      break
    }
  }
  g.restore()
}

// ── 字幕样式 ──────────────────────────────────────────────────────────

export const KIT_CAPTIONS = [
  ['ink', '纸面墨字'], ['white', '白字轻投影'], ['pill', '圆角底条'], ['card', '卡片底'], ['accent', '强调色底'],
  ['stroke', '描边字'], ['karaoke', '逐字跟读'], ['keyword', '重点词上色'], ['tag', '左侧小标签'], ['tape', '胶带底'],
  ['split', '双色两段'], ['mono', '等宽打字'], ['bigsmall', '首词放大'], ['bubble', '对白框'], ['stack', '上句淡出两行']
] as const
export type KitCaption = typeof KIT_CAPTIONS[number][0]
/** 字幕中心线：9:16 在离底部约 1/3，其余画幅在底部 */
export function kitCaptionY(aspect: number): number {
  return aspect < 0.67 ? (PORTRAIT_CAPTION_TOP + PORTRAIT_CAPTION_BOTTOM) / 2 : 0.905
}

export function drawKitCaption(g: Ctx, kind: KitCaption, W: number, H: number, text: string, th: KitTheme, opts: { prev?: string; key?: string; p?: number; overVideo?: boolean } = {}): void {
  const aspect = W / H
  const cy = kitCaptionY(aspect) * H
  const base = aspect < 0.67 ? W * 0.058 : H * 0.046
  const maxW = W * 0.84
  const p = opts.p ?? 1
  const inkOnPaper = th.dark ? th.ink : th.ink
  const fg = opts.overVideo || kind === 'white' || kind === 'stroke' ? '#FFFFFF' : inkOnPaper
  g.save()
  let size = base
  g.font = font(th, 'font', size, 700)
  while (g.measureText(text).width > maxW && size > 8) { size *= 0.94; g.font = font(th, 'font', size, 700) }
  const tw = g.measureText(text).width
  const x = W / 2
  const box = { x: x - tw / 2 - size * 0.6, y: cy - size * 0.85, w: tw + size * 1.2, h: size * 1.7 }
  g.textAlign = 'center'; g.textBaseline = 'middle'
  const plain = (color: string): void => { g.fillStyle = color; g.fillText(text, x, cy) }
  switch (kind) {
    case 'ink': plain(fg); break
    case 'white': g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = size * 0.25; g.shadowOffsetY = size * 0.06; plain('#FFFFFF'); break
    case 'pill': roundPath(g, box, box.h / 2); g.fillStyle = rgba(th.dark ? th.card : th.ink, 0.82); g.fill(); plain(th.dark ? th.ink : th.card); break
    case 'card': g.save(); g.shadowColor = rgba('#000', 0.2); g.shadowBlur = size * 0.3; roundPath(g, box, th.radius * Math.min(W, H) + size * 0.15, th.hand); g.fillStyle = th.card; g.fill(); g.restore(); plain(th.ink); break
    case 'accent': roundPath(g, box, size * 0.25, th.hand); g.fillStyle = th.accent; g.fill(); plain(lightColor(th.accent) ? th.paper === th.accent ? th.ink : (th.dark ? th.paper : th.ink) : '#FFFFFF'); break
    case 'stroke': g.lineWidth = size * 0.16; g.strokeStyle = th.dark ? th.paper : th.ink; g.lineJoin = 'round'; g.strokeText(text, x, cy); plain('#FFFFFF'); break
    case 'karaoke': {
      plain(rgba(fg, 0.4))
      g.save(); g.beginPath(); g.rect(x - tw / 2, cy - size, tw * (0.15 + 0.6 * p), size * 2); g.clip(); plain(th.accent); g.restore()
      break
    }
    case 'keyword': {
      const key = opts.key ?? [...text].slice(2, 5).join('')
      const i = text.indexOf(key)
      if (i < 0) { plain(fg); break }
      const a = text.slice(0, i), m = key, z = text.slice(i + key.length)
      const wa = g.measureText(a).width, wm = g.measureText(m).width
      let xx = x - tw / 2
      g.textAlign = 'left'
      g.fillStyle = fg; g.fillText(a, xx, cy); xx += wa
      g.fillStyle = th.accent; g.font = font(th, 'font', size, 900); g.fillText(m, xx, cy); xx += wm
      g.font = font(th, 'font', size, 700); g.fillStyle = fg; g.fillText(z, xx, cy)
      break
    }
    case 'tag': {
      const ts = size * 0.6, tag = '要点'
      g.font = font(th, 'font', ts, 800)
      const tgw = g.measureText(tag).width + ts * 1.1
      const left = x - (tw + tgw + size * 0.4) / 2
      roundPath(g, { x: left, y: cy - ts * 0.85, w: tgw, h: ts * 1.7 }, ts * 0.4); g.fillStyle = th.accent; g.fill()
      g.fillStyle = lightColor(th.accent) ? th.ink : '#FFFFFF'; g.textAlign = 'center'; g.fillText(tag, left + tgw / 2, cy)
      g.font = font(th, 'font', size, 700); g.textAlign = 'left'; g.fillStyle = fg; g.fillText(text, left + tgw + size * 0.4, cy)
      break
    }
    case 'tape': {
      g.save(); g.translate(x, cy); g.rotate(-0.02); g.translate(-x, -cy)
      g.fillStyle = rgba(th.accent2, 0.75); g.fillRect(box.x, box.y + box.h * 0.12, box.w, box.h * 0.76); g.restore(); plain(th.ink); break
    }
    case 'split': {
      const half = Math.ceil([...text].length / 2)
      const t1 = [...text].slice(0, half).join(''), t2 = [...text].slice(half).join('')
      const w1 = g.measureText(t1).width
      g.textAlign = 'left'; g.fillStyle = fg; g.fillText(t1, x - tw / 2, cy); g.fillStyle = th.accent; g.fillText(t2, x - tw / 2 + w1, cy)
      break
    }
    case 'mono': {
      g.font = font(th, 'num', size * 0.92, 600)
      const n = Math.ceil([...text].length * c01(p * 1.2))
      g.fillStyle = fg; g.fillText([...text].slice(0, n).join(''), x, cy)
      break
    }
    case 'bigsmall': {
      const first = [...text].slice(0, 2).join(''), rest = [...text].slice(2).join('')
      g.font = font(th, 'title', size * 1.45, 900); const w1 = g.measureText(first).width
      g.font = font(th, 'font', size * 0.9, 700); const w2 = g.measureText(rest).width
      const left = x - (w1 + w2 + size * 0.2) / 2
      g.textAlign = 'left'; g.font = font(th, 'title', size * 1.45, 900); g.fillStyle = th.accent; g.fillText(first, left, cy)
      g.font = font(th, 'font', size * 0.9, 700); g.fillStyle = fg; g.fillText(rest, left + w1 + size * 0.2, cy + size * 0.12)
      break
    }
    case 'bubble': {
      roundPath(g, box, box.h * 0.45); g.moveTo(box.x + box.w * 0.18, box.y + box.h - 1); g.lineTo(box.x + box.w * 0.12, box.y + box.h + size * 0.5); g.lineTo(box.x + box.w * 0.3, box.y + box.h - 1)
      g.fillStyle = th.card; g.fill(); g.strokeStyle = th.ink; g.lineWidth = Math.max(1.5, size * 0.06); g.stroke(); plain(th.ink)
      break
    }
    case 'stack': {
      const prev = opts.prev ?? '上一句在这里慢慢淡出'
      g.font = font(th, 'font', size * 0.72, 600); g.fillStyle = rgba(fg, 0.38); g.fillText(prev, x, cy - size * 1.15)
      g.font = font(th, 'font', size, 700); plain(fg)
      break
    }
  }
  g.restore()
  void wrapText
  void hash
}

// ── 版式转场 ──────────────────────────────────────────────────────────

export const KIT_TRANSITIONS = [
  ['fade', '叠化'], ['pushL', '左推'], ['pushU', '上推'], ['wipe', '横向擦除'], ['iris', '圆形展开'],
  ['blinds', '百叶'], ['zoom', '推近穿越'], ['cover', '新版盖入'], ['doors', '对开'], ['diag', '斜切'],
  ['checker', '棋盘格'], ['page', '翻页'], ['swing', '摆转'], ['dots', '网点溶解'], ['shutter', '横条快门']
] as const
export type KitTransition = typeof KIT_TRANSITIONS[number][0]

/** A → B 的第 p 帧：A、B 是两张已画好的整版画布 */
export function drawKitTransition(g: Ctx, kind: KitTransition, W: number, H: number, A: CanvasImageSource, B: CanvasImageSource, p: number, th: KitTheme): void {
  const e = easeInOut(p)
  const unit = Math.min(W, H)
  const clipB = (path: () => void): void => { g.drawImage(A, 0, 0, W, H); g.save(); g.beginPath(); path(); g.clip(); g.drawImage(B, 0, 0, W, H); g.restore() }
  g.save()
  switch (kind) {
    case 'fade': g.drawImage(A, 0, 0, W, H); g.globalAlpha = e; g.drawImage(B, 0, 0, W, H); break
    case 'pushL': g.drawImage(A, -W * e, 0, W, H); g.drawImage(B, W * (1 - e), 0, W, H); break
    case 'pushU': g.drawImage(A, 0, -H * e, W, H); g.drawImage(B, 0, H * (1 - e), W, H); break
    case 'wipe': clipB(() => g.rect(0, 0, W * e, H)); g.fillStyle = th.accent; g.fillRect(W * e - unit * 0.01, 0, unit * 0.02, H); break
    case 'iris': clipB(() => g.arc(W / 2, H / 2, Math.hypot(W, H) * 0.55 * e, 0, Math.PI * 2)); break
    case 'blinds': clipB(() => { for (let i = 0; i < 8; i += 1) g.rect((W / 8) * i, 0, (W / 8) * c01(p * 1.7 - i * 0.08), H) }); break
    case 'zoom': {
      const s = 1 + e * 0.6
      g.globalAlpha = 1 - e; g.translate(W / 2, H / 2); g.scale(s, s); g.translate(-W / 2, -H / 2); g.drawImage(A, 0, 0, W, H)
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = e
      const s2 = 0.8 + 0.2 * e
      g.translate(W / 2, H / 2); g.scale(s2, s2); g.translate(-W / 2, -H / 2); g.drawImage(B, 0, 0, W, H)
      break
    }
    case 'cover': {
      g.drawImage(A, 0, 0, W, H)
      g.fillStyle = rgba('#000', 0.3 * e); g.fillRect(0, 0, W, H)
      g.save(); g.shadowColor = rgba('#000', 0.35); g.shadowBlur = unit * 0.05
      g.drawImage(B, W * (1 - easeOut(p)), 0, W, H); g.restore()
      break
    }
    case 'doors': g.drawImage(B, 0, 0, W, H); g.save(); g.beginPath(); g.rect(0, 0, W / 2, H); g.clip(); g.drawImage(A, -W / 2 * e, 0, W, H); g.restore(); g.save(); g.beginPath(); g.rect(W / 2, 0, W / 2, H); g.clip(); g.drawImage(A, W / 2 * e, 0, W, H); g.restore(); break
    case 'diag': clipB(() => { const s = (W + H) * e; g.moveTo(0, 0); g.lineTo(s, 0); g.lineTo(s - H, H); g.lineTo(0, H); g.closePath() }); break
    case 'checker': clipB(() => { const n = 8, cw = W / n, ch = H / Math.round(n / (W / H)); for (let y = 0, j = 0; y < H; y += ch, j += 1) for (let x = 0, i = 0; x < W; x += cw, i += 1) { const a = c01(p * 2 - ((i + j) % 4) * 0.15 - hash(i * 31 + j) * 0.3); g.rect(x + (cw * (1 - a)) / 2, y + (ch * (1 - a)) / 2, cw * a, ch * a) } }); break
    case 'page': {
      g.drawImage(B, 0, 0, W, H)
      const w = W * (1 - e)
      g.save(); g.beginPath(); g.rect(0, 0, w, H); g.clip(); g.drawImage(A, 0, 0, W, H); g.restore()
      const grd = g.createLinearGradient(w - unit * 0.06, 0, w + unit * 0.04, 0)
      grd.addColorStop(0, rgba('#000', 0)); grd.addColorStop(0.6, rgba('#000', 0.25)); grd.addColorStop(1, rgba('#000', 0))
      g.fillStyle = grd; g.fillRect(w - unit * 0.06, 0, unit * 0.1, H)
      break
    }
    case 'swing': {
      g.drawImage(B, 0, 0, W, H)
      g.translate(0, H); g.rotate(-e * 0.9); g.translate(0, -H); g.globalAlpha = 1 - e * 0.6; g.drawImage(A, 0, 0, W, H)
      break
    }
    case 'dots': clipB(() => { const s = unit * 0.05; for (let y = 0; y < H + s; y += s) for (let x = 0; x < W + s; x += s) { const r = s * 0.75 * c01(p * 1.8 - (x / W) * 0.8); if (r > 0.3) { g.moveTo(x + r, y); g.arc(x, y, r, 0, Math.PI * 2) } } }); break
    case 'shutter': clipB(() => { for (let i = 0; i < 6; i += 1) g.rect(0, (H / 6) * i, W * c01(p * 1.6 - i * 0.1), H / 6 + 1) }); break
  }
  g.restore()
}
