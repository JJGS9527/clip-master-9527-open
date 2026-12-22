/**
 * 风格8「橙色章节卡」的演示卡 / 演示动画（E01–E40），干净的矢量画法（实心色块、细线、圆角），和风格7 是另一套。
 * E01–E20 通用；E21–E30 按《一个人拍出电影感的三条规则》扩出（积木三要素、焦段、机位高度、多机位、窗光、三灯、场景布置、配乐定节奏、手机监看、长焦压缩）；
 * E31–E40 按《六个月一百万粉丝的三步》扩出（增长曲线、选题宽窄、形式实验、点子库、离群规则、试播视频、分享收藏、主帖对比、像艺术家一样偷、增长框架循环）。
 * 入场：元素按顺序滑入 / 遮罩露出 / 计数，不放大；长完以后一直有轻微的持续动作（流动点、扫光、轮换高亮）。
 */
import { clamp01, easeBack, easeInOut, easeOut, lerp, mix, ocBadge, ocCheck, ocCross, ocIcon, ocPanel, ocPill, ocText, OC_MONO, prog, rgba, rrPath, setFont, wrapText, type Box, type Ctx, type OcTheme } from './orangeCardKit'

export type OcDemoData = { title?: string; items?: string[]; note?: string; a?: string; b?: string; hi?: number; start?: number }
export type OcPict = { img: CanvasImageSource; iw: number; ih: number }
type C = { g: Ctx; b: Box; d: OcDemoData & { items: string[] }; t: number; th: OcTheme; u: number; f: string; pics: Array<OcPict | null> }
type Def = { id: string; name: string; sample: OcDemoData; draw: (c: C) => void }
const cx = (b: Box): number => b.x + b.w / 2
const cy = (b: Box): number => b.y + b.h / 2
const kv = (s: string): [string, string] => {
  const i = s.indexOf('=')
  return i < 0 ? [s, ''] : [s.slice(0, i), s.slice(i + 1)]
}
const num = (s: string): number => {
  const m = /-?\d+(?:\.\d+)?/.exec(String(s).replace(/,/g, ''))
  return m ? Number(m[0]) : 0
}
const kin = (t: number, a: number, d = 0.4): number => easeOut(prog(t, a, d))
const loop = (t: number, start: number, period: number): number => (t < start ? -1 : ((t - start) % period) / period)
const T = (c: C, s: string, x: number, y: number, size: number, o: Parameters<typeof ocText>[6] = {}): number => ocText(c.g, s, x, y, size, c.th, { family: c.f, ...o })
const fill = (c: C, b: Box, color: string, r = c.u * 10, a = 1): void => {
  c.g.save()
  c.g.globalAlpha *= a
  c.g.fillStyle = color
  rrPath(c.g, b, r)
  c.g.fill()
  c.g.restore()
}
const ln = (c: C, x0: number, y0: number, x1: number, y1: number, color: string, w = 2.4, k = 1, dash?: number[]): void => {
  if (k <= 0) return
  const g = c.g
  g.save()
  g.strokeStyle = color
  g.lineWidth = c.u * w
  g.lineCap = 'round'
  if (dash) g.setLineDash(dash.map((v) => v * c.u))
  g.beginPath()
  g.moveTo(x0, y0)
  g.lineTo(lerp(x0, x1, k), lerp(y0, y1, k))
  g.stroke()
  g.restore()
}
const arrow = (c: C, x0: number, y0: number, x1: number, y1: number, color: string, k = 1, w = 2.6): void => {
  if (k <= 0) return
  ln(c, x0, y0, x1, y1, color, w, k)
  if (k < 1) return
  const a = Math.atan2(y1 - y0, x1 - x0),
    L = c.u * 13
  const g = c.g
  g.save()
  g.fillStyle = color
  g.beginPath()
  g.moveTo(x1, y1)
  g.lineTo(x1 - Math.cos(a - 0.45) * L, y1 - Math.sin(a - 0.45) * L)
  g.lineTo(x1 - Math.cos(a + 0.45) * L, y1 - Math.sin(a + 0.45) * L)
  g.closePath()
  g.fill()
  g.restore()
}
/** 流动点：沿 (x0,y0)→(x1,y1) 一直往前走 */
const flow = (c: C, x0: number, y0: number, x1: number, y1: number, start: number, n = 3): void => {
  const p = loop(c.t, start, 1.6)
  if (p < 0) return
  for (let i = 0; i < n; i += 1) {
    const u = (p + i / n) % 1
    c.g.save()
    c.g.globalAlpha *= Math.sin(u * Math.PI)
    c.g.fillStyle = c.th.accent
    c.g.beginPath()
    c.g.arc(lerp(x0, x1, u), lerp(y0, y1, u), c.u * 5, 0, Math.PI * 2)
    c.g.fill()
    c.g.restore()
  }
}
/** 横条 */
const hbar = (c: C, x: number, y: number, w: number, h: number, v: number, k: number, color: string): void => {
  fill(c, { x, y, w, h }, c.th.panel, h / 2)
  fill(c, { x, y, w: Math.max(h, w * clamp01(v) * k), h }, color, h / 2)
}
/** 视频缩略小卡（封面占位：橙色块 + 两条灰线） */
const thumb = (c: C, b: Box, hot = false, label = ''): void => {
  fill(c, b, c.th.card, c.u * 10)
  const img = { x: b.x + b.w * 0.07, y: b.y + b.h * 0.08, w: b.w * 0.86, h: b.h * 0.58 }
  fill(c, img, hot ? c.th.accent : c.th.panel, c.u * 7)
  ocIcon(c.g, 'play', cx(img), cy(img), Math.min(img.w, img.h) * 0.6, hot ? '#FFFFFF' : c.th.mute)
  if (label) T(c, label, b.x + b.w * 0.07, b.y + b.h * 0.82, Math.min(b.h * 0.13, c.u * 24), { weight: 700, color: hot ? c.th.accent : c.th.ink2, maxW: b.w * 0.86 })
  else {
    fill(c, { x: img.x, y: b.y + b.h * 0.74, w: img.w * 0.8, h: b.h * 0.06 }, c.th.panel, c.u * 3)
    fill(c, { x: img.x, y: b.y + b.h * 0.85, w: img.w * 0.5, h: b.h * 0.06 }, c.th.panel, c.u * 3)
  }
}

const D: Def[] = [
  // ── 通用 E01–E20 ──
  {
    id: 'e01', name: '要点清单（DONE · NOW，参考图同款）', sample: { items: ['定方向', '建点子库', '发试播视频', '看数据'], hi: 2 },
    draw: (c) => {
      const n = Math.max(1, Math.min(6, c.d.items.length)),
        hi = c.d.hi ?? n - 1,
        rh = c.b.h / n
      c.d.items.slice(0, n).forEach((it, i) => {
        const y = c.b.y + i * rh,
          k = kin(c.t, 0.1 + i * 0.12),
          now = i === hi
        c.g.save()
        c.g.translate(-(1 - k) * c.u * 30, 0)
        c.g.globalAlpha *= k
        if (now) fill(c, { x: c.b.x - c.u * 10, y: y + rh * 0.06, w: c.b.w + c.u * 20, h: rh * 0.88 }, c.th.soft, c.u * 12)
        const fs = Math.min(rh * 0.3, c.u * 40)
        T(c, (now ? 'NOW' : i < hi ? 'DONE' : 'NEXT') + ' · ' + String(i + 1 + (c.d.start ?? 0)).padStart(2, '0'), c.b.x, y + rh * 0.3, fs * 0.6, { family: OC_MONO, weight: 600, color: now ? c.th.accent : c.th.ink2 })
        if (i < hi) ocCheck(c.g, c.b.x, y + rh * 0.55, fs * 0.72, c.th.ok, kin(c.t, 0.3 + i * 0.12))
        T(c, it, c.b.x + (i < hi ? fs * 1.05 : 0), y + rh * 0.68, fs, { weight: now ? 900 : 700, color: i > hi ? c.th.mute : c.th.ink, maxW: c.b.w - fs * 1.2 })
        c.g.restore()
      })
    }
  },
  {
    id: 'e02', name: '章节进度环（分段环 + 中间百分比）', sample: { items: ['定方向', '点子库', '试播', '看数据'], hi: 2 },
    draw: (c) => {
      const n = Math.max(2, Math.min(8, c.d.items.length)),
        hi = c.d.hi ?? 0
      const r = Math.min(c.b.h * 0.42, c.b.w * 0.24),
        ox = c.b.x + r + c.u * 10,
        oy = cy(c.b)
      const k = kin(c.t, 0.1, 0.9)
      for (let i = 0; i < n; i += 1) {
        const a0 = -Math.PI / 2 + (i / n) * Math.PI * 2 + 0.04,
          a1 = -Math.PI / 2 + ((i + 1) / n) * Math.PI * 2 - 0.04
        c.g.save()
        c.g.lineWidth = r * 0.22
        c.g.lineCap = 'butt'
        c.g.strokeStyle = i < hi ? c.th.accent : i === hi ? mix(c.th.accent, '#FFFFFF', 0.35) : c.th.panel
        c.g.beginPath()
        c.g.arc(ox, oy, r * 0.82, a0, lerp(a0, a1, clamp01(k * n - i)))
        c.g.stroke()
        c.g.restore()
      }
      T(c, Math.round(((hi + 0.5) / n) * 100 * k) + '%', ox, oy, r * 0.34, { family: OC_MONO, weight: 600, align: 'center' })
      c.d.items.slice(0, n).forEach((it, i) => {
        const y = c.b.y + (c.b.h * (i + 0.5)) / n
        T(c, String(i + 1).padStart(2, '0'), ox + r + c.u * 40, y, c.u * 26, { family: OC_MONO, weight: 600, color: i === hi ? c.th.accent : c.th.mute, alpha: kin(c.t, 0.3 + i * 0.1) })
        T(c, it, ox + r + c.u * 86, y, Math.min(c.u * 34, (c.b.h / n) * 0.4), { weight: i === hi ? 900 : 600, color: i <= hi ? c.th.ink : c.th.mute, alpha: kin(c.t, 0.3 + i * 0.1), maxW: c.b.x + c.b.w - (ox + r + c.u * 86) })
      })
    }
  },
  {
    id: 'e03', name: '横向条形图（数值逐条滚出来）', sample: { items: ['分享率=8.6', '收藏率=6.1', '点赞率=3.2', '播放=1.0'], hi: 0 },
    draw: (c) => {
      const n = Math.max(1, Math.min(6, c.d.items.length)),
        rh = c.b.h / n
      const vals = c.d.items.map((s) => num(kv(s)[1])),
        max = Math.max(1e-6, ...vals)
      c.d.items.slice(0, n).forEach((s, i) => {
        const [name, v] = kv(s)
        const y = c.b.y + i * rh,
          k = kin(c.t, 0.15 + i * 0.12, 0.7)
        T(c, name, c.b.x, y + rh * 0.35, Math.min(rh * 0.3, c.u * 32), { weight: 700, maxW: c.b.w * 0.5 })
        T(c, (num(v) * k).toFixed(v.includes('.') ? 1 : 0), c.b.x + c.b.w, y + rh * 0.35, Math.min(rh * 0.3, c.u * 32), { family: OC_MONO, weight: 600, align: 'right', color: i === c.d.hi ? c.th.accent : c.th.ink2 })
        hbar(c, c.b.x, y + rh * 0.6, c.b.w, Math.min(rh * 0.22, c.u * 22), num(v) / max, k, i === c.d.hi ? c.th.accent : mix(c.th.accent, '#FFFFFF', 0.55))
      })
    }
  },
  {
    id: 'e04', name: '面积折线（线从左往右画出，末端有亮点）', sample: { items: ['0', '0.8', '3', '9', '28', '100'], note: '万粉丝', a: '6 个月' },
    draw: (c) => {
      const vals = c.d.items.map(num),
        max = Math.max(1e-6, ...vals)
      const b = { x: c.b.x, y: c.b.y + c.b.h * 0.06, w: c.b.w, h: c.b.h * 0.8 }
      const pts = vals.map((v, i) => [b.x + (b.w * i) / Math.max(1, vals.length - 1), b.y + b.h - (v / max) * b.h] as [number, number])
      for (let i = 0; i <= 3; i += 1) ln(c, b.x, b.y + (b.h * i) / 3, b.x + b.w, b.y + (b.h * i) / 3, c.th.panel, 1.6)
      const k = easeInOut(prog(c.t, 0.2, 1.1))
      const g = c.g
      g.save()
      g.beginPath()
      g.rect(b.x - 4, b.y - 20, b.w * k + 8, b.h + 40)
      g.clip()
      g.fillStyle = rgba(c.th.accent, 0.16)
      g.beginPath()
      g.moveTo(b.x, b.y + b.h)
      pts.forEach((p) => g.lineTo(p[0], p[1]))
      g.lineTo(b.x + b.w, b.y + b.h)
      g.closePath()
      g.fill()
      g.strokeStyle = c.th.accent
      g.lineWidth = c.u * 4
      g.lineJoin = 'round'
      g.beginPath()
      pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])))
      g.stroke()
      g.restore()
      const last = pts[pts.length - 1]!
      if (k >= 1) {
        const pulse = 0.5 + 0.5 * Math.sin(c.t * 4)
        fill(c, { x: last[0] - c.u * 16, y: last[1] - c.u * 16, w: c.u * 32, h: c.u * 32 }, rgba(c.th.accent, 0.18 + 0.2 * pulse), c.u * 16)
        fill(c, { x: last[0] - c.u * 7, y: last[1] - c.u * 7, w: c.u * 14, h: c.u * 14 }, c.th.accent, c.u * 7)
        T(c, vals[vals.length - 1] + (c.d.note ?? ''), last[0] - c.u * 20, last[1] - c.u * 30, c.u * 30, { family: OC_MONO, weight: 600, align: 'right', color: c.th.accent })
      }
      T(c, c.d.a ?? '', b.x + b.w, b.y + b.h + c.u * 26, c.u * 24, { align: 'right', color: c.th.mute, weight: 600 })
    }
  },
  {
    id: 'e05', name: '大数字计数（带单位和环比箭头）', sample: { items: ['100'], a: '万', note: '6 个月从零到', b: '+3×' },
    draw: (c) => {
      const target = num(c.d.items[0] ?? '0'),
        k = kin(c.t, 0.1, 1.2)
      const s = String(Math.round(target * k))
      const fs = Math.min(c.b.h * 0.5, c.b.w * 0.3)
      T(c, c.d.note ?? '', c.b.x, c.b.y + c.b.h * 0.14, Math.min(c.u * 34, c.b.h * 0.1), { weight: 700, color: c.th.ink2 })
      const w = T(c, s, c.b.x, c.b.y + c.b.h * 0.52, fs, { family: OC_MONO, weight: 600, color: c.th.accent })
      T(c, c.d.a ?? '', c.b.x + w + c.u * 10, c.b.y + c.b.h * 0.6, fs * 0.4, { weight: 900 })
      if (c.d.b) {
        const p = ocPill(c.g, '▲ ' + c.d.b, c.b.x, c.b.y + c.b.h * 0.86, Math.min(c.u * 28, c.b.h * 0.08), c.th, { alpha: kin(c.t, 1.1) })
        void p
      }
    }
  },
  {
    id: 'e06', name: '以前 / 现在两栏（灰 → 橙）', sample: { a: '以前', b: '现在', items: ['硬做复杂口播', '低流量卡几个月', '换成创意 AI 视频', '账号直接起飞'] },
    draw: (c) => {
      const gap = c.b.w * 0.05,
        w = (c.b.w - gap) / 2
      ;[0, 1].forEach((s) => {
        const bx = { x: c.b.x + s * (w + gap), y: c.b.y, w, h: c.b.h }
        const k = kin(c.t, 0.1 + s * 0.4)
        c.g.save()
        c.g.globalAlpha *= k
        c.g.translate(0, (1 - k) * c.u * 30)
        fill(c, bx, s ? c.th.soft : c.th.panel, c.u * 16)
        const fs = Math.min(bx.h * 0.12, c.u * 40)
        T(c, (s ? c.d.b : c.d.a) ?? '', bx.x + fs * 0.7, bx.y + fs * 1.1, fs, { weight: 900, color: s ? c.th.accent : c.th.mute })
        const half = Math.ceil(c.d.items.length / 2)
        ;(s ? c.d.items.slice(half, half + 3) : c.d.items.slice(0, Math.min(half, 3))).forEach((it, i) => {
          const y = bx.y + bx.h * (0.46 + i * 0.2)
          if (s) ocCheck(c.g, bx.x + fs * 0.7, y - fs * 0.38, fs * 0.7, c.th.ok, kin(c.t, 0.6 + i * 0.15))
          else ocCross(c.g, bx.x + fs * 0.75, y - fs * 0.3, fs * 0.58, c.th.no, kin(c.t, 0.3 + i * 0.15))
          T(c, it, bx.x + fs * 1.8, y, fs * 0.76, { weight: 700, color: s ? c.th.ink : c.th.ink2, maxW: bx.w - fs * 2.3 })
        })
        c.g.restore()
      })
      arrow(c, c.b.x + w + gap * 0.1, cy(c.b), c.b.x + w + gap * 0.9, cy(c.b), c.th.accent, kin(c.t, 0.4))
    }
  },
  {
    id: 'e07', name: '三步流程卡（横排编号卡 + 连接线，当前步亮）', sample: { items: ['定方向', '建点子库', '发试播视频'], hi: 2 },
    draw: (c) => {
      const n = Math.max(2, Math.min(5, c.d.items.length))
      const gap = c.b.w * 0.04,
        w = (c.b.w - gap * (n - 1)) / n
      const walk = c.t > 1.4 ? Math.floor((c.t - 1.4) / 1.2) % n : c.d.hi ?? n - 1
      c.d.items.slice(0, n).forEach((it, i) => {
        const b = { x: c.b.x + i * (w + gap), y: c.b.y + c.b.h * 0.12, w, h: c.b.h * 0.76 }
        const k = kin(c.t, 0.1 + i * 0.16)
        const on = i === walk
        c.g.save()
        c.g.globalAlpha *= k
        c.g.translate(0, (1 - k) * c.u * 30)
        fill(c, b, on ? c.th.accent : c.th.panel, c.u * 16)
        T(c, 'STEP ' + (i + 1), b.x + w * 0.1, b.y + b.h * 0.18, Math.min(c.u * 24, w * 0.12), { family: OC_MONO, weight: 600, color: on ? '#FFFFFF' : c.th.accent })
        T(c, String(i + 1).padStart(2, '0'), b.x + w * 0.1, b.y + b.h * 0.48, Math.min(b.h * 0.3, w * 0.3), { family: OC_MONO, weight: 600, color: on ? '#FFFFFF' : c.th.ink })
        T(c, it, b.x + w * 0.1, b.y + b.h * 0.8, Math.min(c.u * 34, w * 0.14), { weight: 900, color: on ? '#FFFFFF' : c.th.ink, maxW: w * 0.84 })
        c.g.restore()
        if (i < n - 1) flow(c, b.x + w, cy(b), b.x + w + gap, cy(b), 0.8 + n * 0.16, 1)
      })
    }
  },
  {
    id: 'e08', name: '竖向时间轴（节点逐个点亮）', sample: { items: ['第 1 月=定方向', '第 2 月=换形式', '第 4 月=第一条爆款', '第 6 月=100 万粉'] },
    draw: (c) => {
      const n = Math.max(2, Math.min(6, c.d.items.length)),
        rh = c.b.h / n,
        x = c.b.x + c.u * 14
      ln(c, x, c.b.y + rh * 0.5, x, c.b.y + c.b.h - rh * 0.5, c.th.panel, 4)
      const k = kin(c.t, 0.1, 1)
      ln(c, x, c.b.y + rh * 0.5, x, c.b.y + c.b.h - rh * 0.5, c.th.accent, 4, k)
      c.d.items.slice(0, n).forEach((s, i) => {
        const [when, what] = kv(s)
        const y = c.b.y + rh * (i + 0.5),
          on = k >= i / Math.max(1, n - 1) - 0.01
        fill(c, { x: x - c.u * 11, y: y - c.u * 11, w: c.u * 22, h: c.u * 22 }, on ? c.th.accent : c.th.card, c.u * 11)
        if (!on) ln(c, x - c.u * 8, y, x + c.u * 8, y, c.th.mute, 2)
        T(c, when, x + c.u * 34, y - rh * 0.16, Math.min(rh * 0.24, c.u * 26), { family: OC_MONO, weight: 600, color: on ? c.th.accent : c.th.mute })
        T(c, what, x + c.u * 34, y + rh * 0.16, Math.min(rh * 0.3, c.u * 36), { weight: 800, color: on ? c.th.ink : c.th.mute, maxW: c.b.w - c.u * 40 })
      })
    }
  },
  {
    id: 'e09', name: '漏斗（层层收窄，每层数字滚出）', sample: { items: ['刷到=100%', '停留=40%', '分享=8%', '关注=2%'] },
    draw: (c) => {
      const n = Math.max(2, Math.min(5, c.d.items.length)),
        h = c.b.h / n
      c.d.items.slice(0, n).forEach((s, i) => {
        const [name, v] = kv(s)
        const k = kin(c.t, 0.1 + i * 0.15)
        const w0 = c.b.w * 0.66 * (1 - (i / n) * 0.66),
          w1 = c.b.w * 0.66 * (1 - ((i + 1) / n) * 0.66)
        const ox = c.b.x + c.b.w * 0.34 + (c.b.w * 0.66) / 2,
          y = c.b.y + i * h
        c.g.save()
        c.g.globalAlpha *= k
        c.g.fillStyle = mix(c.th.accent, '#FFFFFF', i * 0.18)
        c.g.beginPath()
        c.g.moveTo(ox - w0 / 2, y + 2)
        c.g.lineTo(ox + w0 / 2, y + 2)
        c.g.lineTo(ox + w1 / 2, y + h - 2)
        c.g.lineTo(ox - w1 / 2, y + h - 2)
        c.g.closePath()
        c.g.fill()
        c.g.restore()
        T(c, name, c.b.x, y + h / 2, Math.min(h * 0.32, c.u * 34), { weight: 800, alpha: k, maxW: c.b.w * 0.3 })
        T(c, v, ox, y + h / 2, Math.min(h * 0.3, c.u * 32), { family: OC_MONO, weight: 600, align: 'center', color: '#FFFFFF', alpha: k })
      })
    }
  },
  {
    id: 'e10', name: '100% 占比条（几段依次铺满）', sample: { items: ['非粉丝=72', '粉丝=18', '搜索=10'] },
    draw: (c) => {
      const vals = c.d.items.map((s) => num(kv(s)[1])),
        sum = vals.reduce((a, v) => a + v, 0) || 1
      const bar = { x: c.b.x, y: c.b.y + c.b.h * 0.3, w: c.b.w, h: Math.min(c.b.h * 0.22, c.u * 70) }
      let x = bar.x
      vals.forEach((v, i) => {
        const w = (bar.w * v) / sum,
          k = kin(c.t, 0.15 + i * 0.25, 0.5)
        c.g.save()
        c.g.beginPath()
        rrPath(c.g, bar, bar.h * 0.3)
        c.g.clip()
        c.g.fillStyle = mix(c.th.accent, '#FFFFFF', i * 0.3)
        c.g.fillRect(x, bar.y, w * k, bar.h)
        c.g.restore()
        const [name] = kv(c.d.items[i] ?? '')
        T(c, v + '%', x + c.u * 12, cy(bar), bar.h * 0.36, { family: OC_MONO, weight: 600, color: i < 2 ? '#FFFFFF' : c.th.ink, alpha: k })
        fill(c, { x: x, y: bar.y + bar.h + c.u * 26, w: c.u * 14, h: c.u * 14 }, mix(c.th.accent, '#FFFFFF', i * 0.3), c.u * 3, k)
        T(c, name, x + c.u * 22, bar.y + bar.h + c.u * 33, Math.min(c.u * 28, c.b.h * 0.08), { weight: 700, alpha: k, maxW: Math.max(c.u * 60, w - c.u * 26) })
        x += w
      })
    }
  },
  {
    id: 'e11', name: '2×2 矩阵（点落进象限）', sample: { a: '你擅长', b: '有人看', items: ['别碰', '可以试', '先练', '你的赛道'], hi: 3 },
    draw: (c) => {
      const w = c.b.w / 2,
        h = c.b.h / 2
      ;[0, 1, 2, 3].forEach((i) => {
        const b = { x: c.b.x + (i % 2) * w + c.u * 4, y: c.b.y + Math.floor(i / 2) * h + c.u * 4, w: w - c.u * 8, h: h - c.u * 8 }
        const on = i === c.d.hi,
          k = kin(c.t, 0.1 + i * 0.12)
        fill(c, b, on ? c.th.accent : c.th.panel, c.u * 14, k)
        T(c, c.d.items[i] ?? '', cx(b), cy(b), Math.min(b.h * 0.22, c.u * 38), { align: 'center', weight: 900, color: on ? '#FFFFFF' : c.th.ink2, alpha: k, maxW: b.w * 0.85 })
      })
      T(c, '→ ' + (c.d.a ?? ''), c.b.x + c.b.w, c.b.y + c.b.h + c.u * 22, c.u * 24, { align: 'right', color: c.th.mute, weight: 700 })
      T(c, '↑ ' + (c.d.b ?? ''), c.b.x, c.b.y - c.u * 16, c.u * 24, { color: c.th.mute, weight: 700 })
    }
  },
  {
    id: 'e12', name: '名词卡（词 + 英文 + 释义 + 标签）', sample: { a: '试播视频', b: '先测后推', note: '只推给非粉丝、不进主页作品列表的视频，用来在新观众身上测试内容。', items: ['非粉丝', '沙盒', '测试'] },
    draw: (c) => {
      const fs = Math.min(c.b.h * 0.2, c.b.w * 0.11)
      const w = T(c, c.d.a ?? '', c.b.x, c.b.y + fs * 0.7, fs, { weight: 900, alpha: kin(c.t, 0.1) })
      T(c, c.d.b ?? '', c.b.x + w + fs * 0.3, c.b.y + fs * 0.82, fs * 0.38, { color: c.th.accent, weight: 700, alpha: kin(c.t, 0.3) })
      fill(c, { x: c.b.x, y: c.b.y + fs * 1.45, w: c.b.w * kin(c.t, 0.3, 0.6), h: c.u * 3 }, c.th.accent, 2)
      setFont(c.g, fs * 0.42, 500, c.f)
      const rows = wrapText(c.g, c.d.note ?? '', c.b.w, 3)
      rows.forEach((r, i) => T(c, r, c.b.x, c.b.y + fs * 2.1 + i * fs * 0.66, fs * 0.42, { weight: 500, color: c.th.ink2, alpha: kin(c.t, 0.5 + i * 0.2) }))
      let x = c.b.x
      c.d.items.slice(0, 4).forEach((it, i) => {
        const p = ocPill(c.g, it, x, c.b.y + c.b.h - fs * 0.35, fs * 0.3, c.th, { alpha: kin(c.t, 1 + i * 0.12) })
        x += p.w + c.u * 10
      })
    }
  },
  {
    id: 'e13', name: '金句卡（橙色竖条 + 大字逐行出现）', sample: { items: ['涨到 100 万粉丝靠的不是运气，', '而是一套能反复运行的**框架**。'], note: '— 本期结论' },
    draw: (c) => {
      fill(c, { x: c.b.x, y: c.b.y, w: c.u * 10, h: c.b.h * kin(c.t, 0.05, 0.6) }, c.th.accent, c.u * 5)
      const fs = Math.min(c.b.h / (c.d.items.length * 1.6 + 1), c.b.w * 0.08)
      c.d.items.slice(0, 4).forEach((r, i) => {
        const k = kin(c.t, 0.25 + i * 0.25)
        T(c, r, c.b.x + c.u * 34, c.b.y + fs * (0.9 + i * 1.5) + (1 - k) * fs * 0.6, fs, { weight: 900, alpha: k, maxW: c.b.w - c.u * 40 })
      })
      T(c, c.d.note ?? '', c.b.x + c.b.w, c.b.y + c.b.h - fs * 0.3, fs * 0.45, { align: 'right', color: c.th.mute, weight: 600, alpha: kin(c.t, 1.1) })
    }
  },
  {
    id: 'e14', name: '排行榜（奖牌 + 进度条）', sample: { items: ['城堡奔跑=1200', '梗第一视角=4000', '蜘蛛格温=600', '我和我的狗=200'] },
    draw: (c) => {
      const rows = c.d.items.map((s) => kv(s)).sort((a, b) => num(b[1]) - num(a[1]))
      const n = Math.max(1, Math.min(5, rows.length)),
        rh = c.b.h / n,
        max = Math.max(1e-6, num(rows[0]?.[1] ?? '1'))
      rows.slice(0, n).forEach(([name, v], i) => {
        const y = c.b.y + i * rh,
          k = kin(c.t, 0.1 + i * 0.12, 0.7)
        ocBadge(c.g, String(i + 1), c.b.x + rh * 0.3, y + rh / 2, Math.min(rh * 0.26, c.u * 22), c.th, { fill: i === 0 ? c.th.accent : i === 1 ? mix(c.th.accent, '#FFFFFF', 0.4) : c.th.mute, alpha: k })
        T(c, name, c.b.x + rh * 0.75, y + rh * 0.34, Math.min(rh * 0.28, c.u * 30), { weight: 800, alpha: k, maxW: c.b.w * 0.55 })
        T(c, v + ' 万', c.b.x + c.b.w, y + rh * 0.34, Math.min(rh * 0.26, c.u * 28), { family: OC_MONO, weight: 600, align: 'right', color: i === 0 ? c.th.accent : c.th.ink2, alpha: k })
        hbar(c, c.b.x + rh * 0.75, y + rh * 0.62, c.b.w - rh * 0.75, Math.min(rh * 0.16, c.u * 14), num(v) / max, k, i === 0 ? c.th.accent : mix(c.th.accent, '#FFFFFF', 0.55))
      })
    }
  },
  {
    id: 'e15', name: '环形分段图（段落依次画满）', sample: { items: ['构图=34', '灯光=38', '运动=28'], hi: 1 },
    draw: (c) => {
      const vals = c.d.items.map((s) => num(kv(s)[1])),
        sum = vals.reduce((a, v) => a + v, 0) || 1
      const r = Math.min(c.b.h * 0.44, c.b.w * 0.26),
        ox = c.b.x + r + c.u * 6,
        oy = cy(c.b)
      let a0 = -Math.PI / 2
      const k = kin(c.t, 0.1, 1)
      vals.forEach((v, i) => {
        const a1 = a0 + (v / sum) * Math.PI * 2
        c.g.save()
        c.g.lineWidth = r * 0.34
        c.g.strokeStyle = i === c.d.hi ? c.th.accent : mix(c.th.accent, '#FFFFFF', 0.45 + i * 0.12)
        c.g.beginPath()
        c.g.arc(ox, oy, r * 0.8, a0, lerp(a0, a1, clamp01(k * vals.length - i)))
        c.g.stroke()
        c.g.restore()
        const [name] = kv(c.d.items[i]!)
        const y = c.b.y + c.b.h * (0.25 + i * 0.25)
        T(c, name, ox + r + c.u * 40, y, Math.min(c.u * 34, c.b.h * 0.1), { weight: i === c.d.hi ? 900 : 700, alpha: kin(c.t, 0.4 + i * 0.15) })
        T(c, v + '%', c.b.x + c.b.w, y, Math.min(c.u * 34, c.b.h * 0.1), { family: OC_MONO, weight: 600, align: 'right', color: i === c.d.hi ? c.th.accent : c.th.ink2, alpha: kin(c.t, 0.4 + i * 0.15) })
        a0 = a1
      })
    }
  },
  {
    id: 'e16', name: '检查表（多项 × 两列打勾打叉）', sample: { a: '原样照搬', b: '像艺术家一样偷', items: ['借用开头钩子', '借用风格', '借用场景设定', '注明出处'] },
    draw: (c) => {
      const n = Math.max(1, Math.min(6, c.d.items.length)),
        rh = c.b.h / (n + 1),
        c1 = c.b.x + c.b.w * 0.62,
        c2 = c.b.x + c.b.w * 0.86
      T(c, c.d.a ?? '', c1, c.b.y + rh * 0.5, Math.min(c.u * 26, rh * 0.36), { align: 'center', weight: 800, color: c.th.mute, maxW: c.b.w * 0.22 })
      T(c, c.d.b ?? '', c2, c.b.y + rh * 0.5, Math.min(c.u * 26, rh * 0.36), { align: 'center', weight: 800, color: c.th.accent, maxW: c.b.w * 0.26 })
      c.d.items.slice(0, n).forEach((it, i) => {
        const y = c.b.y + rh * (i + 1.5),
          k = kin(c.t, 0.2 + i * 0.15)
        if (i % 2 === 0) fill(c, { x: c.b.x, y: y - rh / 2, w: c.b.w, h: rh }, c.th.panel, c.u * 8, k)
        T(c, it, c.b.x + c.u * 16, y, Math.min(rh * 0.4, c.u * 32), { weight: 700, alpha: k, maxW: c.b.w * 0.46 })
        const s = Math.min(rh * 0.42, c.u * 30)
        ocCross(c.g, c1 - s / 2, y - s / 2, s, c.th.no, kin(c.t, 0.4 + i * 0.15))
        ocCheck(c.g, c2 - s / 2, y - s / 2, s, c.th.ok, kin(c.t, 0.5 + i * 0.15))
      })
    }
  },
  {
    id: 'e17', name: '公式卡（A ＋ B ＝ C，结果卡是橙色）', sample: { items: ['爆款形式', '你的赛道', '90% 的爆款机会'] },
    draw: (c) => {
      const n = Math.max(2, Math.min(4, c.d.items.length)),
        gap = c.b.w * 0.07,
        w = (c.b.w - gap * (n - 1)) / n
      c.d.items.slice(0, n).forEach((it, i) => {
        const b = { x: c.b.x + i * (w + gap), y: c.b.y + c.b.h * 0.2, w, h: c.b.h * 0.6 }
        const k = kin(c.t, 0.1 + i * 0.25),
          last = i === n - 1
        c.g.save()
        c.g.globalAlpha *= k
        c.g.translate(0, (1 - k) * c.u * 30)
        fill(c, b, last ? c.th.accent : c.th.panel, c.u * 16)
        setFont(c.g, Math.min(b.h * 0.2, c.u * 40), 900, c.f)
        const rows = wrapText(c.g, it, b.w * 0.84, 3)
        rows.forEach((r, j) => T(c, r, cx(b), cy(b) + (j - (rows.length - 1) / 2) * Math.min(b.h * 0.26, c.u * 52), Math.min(b.h * 0.2, c.u * 40), { align: 'center', weight: 900, color: last ? '#FFFFFF' : c.th.ink }))
        c.g.restore()
        if (i < n - 1) T(c, i === n - 2 ? '＝' : '＋', b.x + w + gap / 2, cy(b), Math.min(gap * 0.7, c.u * 54), { align: 'center', weight: 900, color: c.th.accent, alpha: kin(c.t, 0.3 + i * 0.25) })
      })
    }
  },
  {
    id: 'e18', name: '素材图卡（参考图同款：标题 + 页码 + 图 + 条目）', sample: { a: 'Case Study', b: '01 / 03', items: ['旅行城堡潮流', '改成 AI 迪士尼城堡', '1200 万播放'] },
    draw: (c) => {
      const head = Math.min(c.b.h * 0.1, c.u * 40)
      ocPanel(c.g, c.b, c.th, c.u * 16)
      const pad = head * 0.5
      T(c, c.d.a ?? '', c.b.x + pad, c.b.y + head * 0.8, head * 0.62, { weight: 900, color: c.th.accent, maxW: c.b.w * 0.6 })
      T(c, c.d.b ?? '', c.b.x + c.b.w - pad, c.b.y + head * 0.8, head * 0.62, { family: OC_MONO, weight: 600, color: c.th.accent, align: 'right' })
      const n = Math.min(3, c.d.items.length)
      const ib = { x: c.b.x + pad, y: c.b.y + head * 1.6, w: c.b.w - pad * 2, h: Math.max(head, c.b.h - head * 2.2 - n * head * 1.15) }
      const k = kin(c.t, 0.15, 0.6)
      c.g.save()
      rrPath(c.g, ib, c.u * 12)
      c.g.clip()
      const pic = c.pics[0]
      if (pic) {
        const s = Math.max(ib.w / pic.iw, ib.h / pic.ih)
        c.g.globalAlpha *= k
        // 素材慢慢横移（不放大）
        const w = pic.iw * s,
          h = pic.ih * s
        const drift = (w - ib.w) * 0.5 * (0.5 + 0.5 * Math.sin(c.t * 0.3))
        c.g.drawImage(pic.img, ib.x - drift, ib.y + (ib.h - h) / 2, w, h)
      } else {
        fill(c, ib, c.th.soft, 0)
        ocIcon(c.g, 'film', cx(ib), cy(ib), Math.min(ib.w, ib.h) * 0.4, c.th.accent)
      }
      c.g.restore()
      c.d.items.slice(0, n).forEach((it, i) => T(c, it, c.b.x + pad, ib.y + ib.h + head * (0.8 + i * 1.15), head * 0.72, { weight: 600, color: c.th.ink2, alpha: kin(c.t, 0.5 + i * 0.15), maxW: c.b.w - pad * 2 }))
    }
  },
  {
    id: 'e19', name: '卡片轮播（三张卡一直往左换）', sample: { items: ['旅行潮流 → AI 城堡', '电影 → 我和我的狗', '热门梗 → 第一视角'] },
    draw: (c) => {
      const n = Math.max(1, c.d.items.length)
      const w = c.b.w * 0.56,
        h = c.b.h * 0.84
      const p = c.t < 1 ? 0 : (c.t - 1) / 2.2
      const idx = Math.floor(p),
        frac = easeInOut(clamp01((p - idx) * 2.2))
      for (let j = -1; j <= 2; j += 1) {
        const i = (((idx + j) % n) + n) % n
        const x = c.b.x + c.b.w * 0.22 + (j - frac) * (w + c.b.w * 0.05)
        const b = { x, y: c.b.y + (c.b.h - h) / 2, w, h }
        const center = Math.abs(j - frac) < 0.5
        c.g.save()
        c.g.beginPath()
        c.g.rect(c.b.x, c.b.y - 10, c.b.w, c.b.h + 20)
        c.g.clip()
        c.g.globalAlpha *= kin(c.t, 0.1) * (center ? 1 : 0.5)
        fill(c, b, center ? c.th.card : c.th.panel, c.u * 16)
        thumb(c, { x: b.x + b.w * 0.06, y: b.y + b.h * 0.06, w: b.w * 0.88, h: b.h * 0.62 }, center)
        T(c, c.d.items[i] ?? '', b.x + b.w * 0.08, b.y + b.h * 0.84, Math.min(b.h * 0.1, c.u * 32), { weight: 900, maxW: b.w * 0.84 })
        c.g.restore()
      }
      for (let i = 0; i < n; i += 1) fill(c, { x: cx(c.b) - n * c.u * 10 + i * c.u * 20, y: c.b.y + c.b.h - c.u * 4, w: c.u * (i === idx % n ? 16 : 8), h: c.u * 8 }, i === idx % n ? c.th.accent : c.th.mute, c.u * 4)
    }
  },
  {
    id: 'e20', name: '目标进度条（到 100 万的里程碑）', sample: { items: ['1 万', '10 万', '50 万', '100 万'], hi: 3, note: '6 个月' },
    draw: (c) => {
      const n = Math.max(2, c.d.items.length)
      const bar = { x: c.b.x, y: cy(c.b) - c.u * 14, w: c.b.w, h: c.u * 28 }
      fill(c, bar, c.th.panel, bar.h / 2)
      const k = kin(c.t, 0.2, 1.8)
      fill(c, { ...bar, w: Math.max(bar.h, bar.w * k) }, c.th.accent, bar.h / 2)
      const sweep = loop(c.t, 2, 2)
      if (sweep >= 0) {
        c.g.save()
        rrPath(c.g, { ...bar, w: bar.w * k }, bar.h / 2)
        c.g.clip()
        c.g.fillStyle = 'rgba(255,255,255,0.35)'
        c.g.fillRect(bar.x + bar.w * k * sweep - c.u * 30, bar.y, c.u * 30, bar.h)
        c.g.restore()
      }
      c.d.items.forEach((it, i) => {
        const x = bar.x + (bar.w * (i + 1)) / n
        const on = k >= (i + 1) / n - 0.01
        fill(c, { x: x - c.u * 3, y: bar.y - c.u * 14, w: c.u * 6, h: bar.h + c.u * 28 }, on ? c.th.deep : c.th.mute, c.u * 3)
        T(c, it, x, bar.y - c.u * 40, Math.min(c.u * 30, c.b.h * 0.12), { align: 'right', family: OC_MONO, weight: 600, color: on ? c.th.accent : c.th.mute })
      })
      T(c, c.d.note ?? '', c.b.x, bar.y + bar.h + c.u * 40, Math.min(c.u * 28, c.b.h * 0.1), { weight: 700, color: c.th.ink2 })
    }
  },
  // ── 一个人拍出电影感 E21–E30 ──
  {
    id: 'e21', name: '三要素积木（底板 · 小人 · 积木 · 转一圈）', sample: { items: ['构图=底板', '灯光=亮色积木', '运动=转一圈'] },
    draw: (c) => {
      const base = { x: c.b.x + c.b.w * 0.08, y: c.b.y + c.b.h * 0.72, w: c.b.w * 0.5, h: c.b.h * 0.12 }
      const k0 = kin(c.t, 0.1)
      fill(c, { ...base, y: base.y + (1 - k0) * c.u * 40 }, c.th.ink2, c.u * 6, k0)
      for (let i = 0; i < 6; i += 1) fill(c, { x: base.x + c.u * 10 + i * (base.w / 6), y: base.y - c.u * 8 + (1 - k0) * c.u * 40, w: base.w / 10, h: c.u * 10 }, c.th.ink2, c.u * 3, k0)
      const bricks: Array<[number, number, number, string]> = [[0.04, 0.5, 0.14, c.th.accent], [0.36, 0.5, 0.12, mix(c.th.accent, '#FFFFFF', 0.4)], [0.06, 0.3, 0.1, c.th.deep], [0.38, 0.3, 0.1, c.th.accent]]
      bricks.forEach(([fx, fy, fw, col], i) => {
        const k = kin(c.t, 0.6 + i * 0.15)
        fill(c, { x: base.x + base.w * fx, y: c.b.y + c.b.h * fy - (1 - k) * c.u * 60, w: base.w * fw * 2, h: c.b.h * 0.18 }, col, c.u * 6, k)
      })
      const k1 = kin(c.t, 0.35)
      const mx = base.x + base.w * 0.5
      fill(c, { x: mx - c.u * 18, y: c.b.y + c.b.h * 0.34 - (1 - k1) * c.u * 60, w: c.u * 36, h: c.b.h * 0.36 }, '#FFD9B8', c.u * 8, k1)
      fill(c, { x: mx - c.u * 22, y: c.b.y + c.b.h * 0.2 - (1 - k1) * c.u * 60, w: c.u * 44, h: c.u * 44 }, '#F6C79C', c.u * 22, k1)
      // 「转一圈」：底板下的弧形箭头一直转
      const rot = c.t * 1.4
      c.g.save()
      c.g.strokeStyle = c.th.accent
      c.g.lineWidth = c.u * 3
      c.g.globalAlpha *= kin(c.t, 1.2)
      c.g.beginPath()
      c.g.ellipse(base.x + base.w / 2, base.y + base.h * 1.6, base.w * 0.55, c.u * 16, 0, rot, rot + Math.PI * 1.4)
      c.g.stroke()
      c.g.restore()
      c.d.items.slice(0, 3).forEach((s, i) => {
        const [a, b] = kv(s)
        const y = c.b.y + c.b.h * (0.2 + i * 0.28),
          x = c.b.x + c.b.w * 0.66
        const k = kin(c.t, 0.8 + i * 0.2)
        ocBadge(c.g, String(i + 1), x, y, Math.min(c.u * 18, c.b.h * 0.06), c.th, { alpha: k })
        T(c, a, x + c.u * 30, y - c.u * 12, Math.min(c.u * 36, c.b.h * 0.1), { weight: 900, alpha: k, maxW: c.b.w * 0.3 })
        T(c, b, x + c.u * 30, y + c.u * 20, Math.min(c.u * 26, c.b.h * 0.08), { weight: 600, color: c.th.ink2, alpha: k, maxW: c.b.w * 0.3 })
      })
    }
  },
  {
    id: 'e22', name: '焦段对比（24mm 视角宽 vs 85mm 视角窄，俯视）', sample: { a: '24mm', b: '85mm', items: ['拍下整个房间的氛围', '压缩空间、背景虚化'] },
    draw: (c) => {
      ;[0, 1].forEach((s) => {
        const b = { x: c.b.x + (s * c.b.w) / 2, y: c.b.y, w: c.b.w / 2 - c.u * 10, h: c.b.h }
        const k = kin(c.t, 0.15 + s * 0.4, 0.7)
        const cam = { x: cx(b), y: b.y + b.h * 0.8 }
        const half = s ? 0.18 : 0.62
        const L = b.h * 0.62
        c.g.save()
        c.g.fillStyle = rgba(c.th.accent, s ? 0.32 : 0.18)
        c.g.beginPath()
        c.g.moveTo(cam.x, cam.y)
        c.g.lineTo(cam.x + Math.sin(-half) * L * k, cam.y - Math.cos(half) * L * k)
        c.g.lineTo(cam.x + Math.sin(half) * L * k, cam.y - Math.cos(half) * L * k)
        c.g.closePath()
        c.g.fill()
        c.g.restore()
        ocIcon(c.g, 'camera', cam.x, cam.y + c.u * 6, Math.min(b.w * 0.18, c.u * 64), c.th.ink)
        T(c, (s ? c.d.b : c.d.a) ?? '', b.x, b.y + c.u * 26, Math.min(c.u * 44, b.h * 0.12), { family: OC_MONO, weight: 600, color: c.th.accent })
        T(c, c.d.items[s] ?? '', b.x, b.y + b.h * 0.97, Math.min(c.u * 26, b.h * 0.08), { weight: 700, color: c.th.ink2, maxW: b.w, alpha: k })
        // 景物：小人
        const py = cam.y - L * 0.72
        ocIcon(c.g, 'user', cam.x, py, c.u * 46, c.th.ink2, k)
      })
      ln(c, cx(c.b), c.b.y + c.u * 10, cx(c.b), c.b.y + c.b.h - c.u * 10, c.th.panel, 2)
    }
  },
  {
    id: 'e23', name: '机位高度（平视 = 视频通话，胸口高度仰拍 = 电影感）', sample: { a: '眼睛高度平拍', b: '胸口高度、稍微上仰', items: ['像无聊的视频通话', '房间更大、更有电影感'] },
    draw: (c) => {
      ;[0, 1].forEach((s) => {
        const b = { x: c.b.x + (s * c.b.w) / 2 + c.u * 6, y: c.b.y, w: c.b.w / 2 - c.u * 12, h: c.b.h }
        fill(c, b, s ? c.th.soft : c.th.panel, c.u * 14, kin(c.t, 0.1 + s * 0.35))
        const floor = b.y + b.h * 0.78
        ln(c, b.x + b.w * 0.08, floor, b.x + b.w * 0.92, floor, c.th.mute, 2)
        const px = b.x + b.w * 0.72
        ocIcon(c.g, 'user', px, floor - b.h * 0.26, Math.min(b.h * 0.42, b.w * 0.3), c.th.ink2)
        const camY = s ? floor - b.h * 0.3 : floor - b.h * 0.48
        const camX = b.x + b.w * 0.22
        const k = kin(c.t, 0.3 + s * 0.35)
        ln(c, camX, floor, camX, camY + c.u * 10, c.th.ink, 2.6, k)
        ocIcon(c.g, 'camera', camX, camY, Math.min(b.w * 0.2, c.u * 50), s ? c.th.accent : c.th.ink, k)
        const tilt = s ? -0.28 : 0
        const L = b.w * 0.4
        c.g.save()
        c.g.globalAlpha *= k * 0.35
        c.g.fillStyle = s ? c.th.accent : c.th.mute
        c.g.beginPath()
        c.g.moveTo(camX + c.u * 20, camY)
        c.g.lineTo(camX + Math.cos(tilt - 0.32) * L, camY + Math.sin(tilt - 0.32) * L)
        c.g.lineTo(camX + Math.cos(tilt + 0.32) * L, camY + Math.sin(tilt + 0.32) * L)
        c.g.closePath()
        c.g.fill()
        c.g.restore()
        T(c, (s ? c.d.b : c.d.a) ?? '', b.x + c.u * 16, b.y + c.u * 30, Math.min(c.u * 28, b.h * 0.09), { weight: 900, color: s ? c.th.accent : c.th.ink2, maxW: b.w - c.u * 30 })
        T(c, c.d.items[s] ?? '', b.x + c.u * 16, b.y + b.h * 0.9, Math.min(c.u * 24, b.h * 0.08), { weight: 600, color: c.th.ink2, maxW: b.w - c.u * 30, alpha: k })
        if (s) ocCheck(c.g, b.x + b.w - c.u * 46, b.y + c.u * 16, c.u * 30, c.th.ok, kin(c.t, 1))
        else ocCross(c.g, b.x + b.w - c.u * 42, b.y + c.u * 18, c.u * 24, c.th.no, kin(c.t, 0.7))
      })
    }
  },
  {
    id: 'e24', name: '多机位平面图（主机位 · 侧面 · 桌面特写 · 俯拍）', sample: { items: ['主机位 24mm', '侧面 85mm', '桌面特写', '正上方俯拍'] },
    draw: (c) => {
      const room = { x: c.b.x + c.b.w * 0.04, y: c.b.y + c.b.h * 0.04, w: c.b.w * 0.56, h: c.b.h * 0.92 }
      fill(c, room, c.th.panel, c.u * 14, kin(c.t, 0.05))
      const desk = { x: room.x + room.w * 0.3, y: room.y + room.h * 0.36, w: room.w * 0.4, h: room.h * 0.22 }
      fill(c, desk, mix(c.th.mute, '#FFFFFF', 0.4), c.u * 6, kin(c.t, 0.1))
      const me = { x: cx(desk), y: desk.y - room.h * 0.08 }
      fill(c, { x: me.x - c.u * 16, y: me.y - c.u * 16, w: c.u * 32, h: c.u * 32 }, c.th.ink2, c.u * 16, kin(c.t, 0.15))
      const cams: Array<[number, number, number]> = [[cx(room), room.y + room.h * 0.92, -Math.PI / 2], [room.x + room.w * 0.05, me.y, 0], [desk.x + desk.w * 0.8, desk.y + desk.h * 0.5, Math.PI * 1.1], [me.x + c.u * 40, me.y - c.u * 4, Math.PI]]
      const walk = c.t > 1.8 ? Math.floor((c.t - 1.8) / 1.1) % 4 : -1
      cams.forEach(([x, y, a], i) => {
        const k = kin(c.t, 0.4 + i * 0.25)
        const on = i === walk
        c.g.save()
        c.g.globalAlpha *= k * (on ? 0.4 : 0.18)
        c.g.fillStyle = c.th.accent
        c.g.beginPath()
        c.g.moveTo(x, y)
        const L = room.h * (i === 2 ? 0.2 : 0.42),
          half = i === 0 ? 0.6 : i === 1 ? 0.22 : 0.4
        c.g.arc(x, y, L, a - half, a + half)
        c.g.closePath()
        c.g.fill()
        c.g.restore()
        ocBadge(c.g, String(i + 1), x, y, c.u * 16, c.th, { alpha: k, fill: on ? c.th.accent : c.th.ink })
        const ty = c.b.y + c.b.h * (0.14 + i * 0.24)
        const tx = c.b.x + c.b.w * 0.66
        ocBadge(c.g, String(i + 1), tx, ty, c.u * 16, c.th, { alpha: k, fill: on ? c.th.accent : c.th.ink })
        T(c, c.d.items[i] ?? '', tx + c.u * 28, ty, Math.min(c.u * 30, c.b.h * 0.09), { weight: on ? 900 : 700, color: on ? c.th.accent : c.th.ink, alpha: k, maxW: c.b.x + c.b.w - tx - c.u * 30 })
      })
    }
  },
  {
    id: 'e25', name: '窗光方向（正对窗：脸平 / 侧对窗：有阴影）', sample: { a: '正对窗户', b: '侧对窗户', items: ['脸很平、很无聊', '另一侧自然阴影'] },
    draw: (c) => {
      ;[0, 1].forEach((s) => {
        const b = { x: c.b.x + (s * c.b.w) / 2 + c.u * 6, y: c.b.y, w: c.b.w / 2 - c.u * 12, h: c.b.h }
        const k = kin(c.t, 0.1 + s * 0.4, 0.6)
        const face = { x: b.x + b.w * 0.62, y: b.y + b.h * 0.48 },
          r = Math.min(b.w * 0.22, b.h * 0.24)
        const win = s ? { x: b.x + b.w * 0.06, y: face.y - r } : { x: face.x - r * 0.6, y: b.y + b.h * 0.06 }
        ocIcon(c.g, 'window', win.x + c.u * 30, win.y + c.u * 30, c.u * 60, c.th.accent, k)
        c.g.save()
        c.g.beginPath()
        c.g.arc(face.x, face.y, r, 0, Math.PI * 2)
        c.g.fillStyle = '#F4D0AE'
        c.g.globalAlpha *= k
        c.g.fill()
        if (s) {
          const gr = c.g.createLinearGradient(face.x - r, 0, face.x + r, 0)
          gr.addColorStop(0, 'rgba(0,0,0,0)')
          gr.addColorStop(0.55, 'rgba(0,0,0,0.05)')
          gr.addColorStop(1, 'rgba(40,20,10,0.5)')
          c.g.fillStyle = gr
          c.g.fill()
        }
        c.g.restore()
        // 光线：从窗口流向脸
        const fx = s ? win.x + c.u * 70 : face.x,
          fy = s ? face.y : win.y + c.u * 70
        flow(c, fx, fy, s ? face.x - r : face.x, s ? face.y : face.y - r, 0.6 + s * 0.4, 3)
        T(c, (s ? c.d.b : c.d.a) ?? '', b.x, b.y + b.h * 0.86, Math.min(c.u * 30, b.h * 0.09), { weight: 900, color: s ? c.th.accent : c.th.ink2, maxW: b.w })
        T(c, c.d.items[s] ?? '', b.x, b.y + b.h * 0.96, Math.min(c.u * 24, b.h * 0.07), { weight: 600, color: c.th.ink2, maxW: b.w, alpha: k })
      })
    }
  },
  {
    id: 'e26', name: '三灯布光图（主灯 + 补光 + 藏在背景的小彩灯）', sample: { items: ['主灯：侧面柔光箱', '补光：提亮阴影', '小彩灯：藏在植物后面'] },
    draw: (c) => {
      const st = { x: c.b.x, y: c.b.y, w: c.b.w * 0.56, h: c.b.h }
      c.g.save()
      c.g.beginPath()
      c.g.rect(st.x, st.y, st.w, st.h)
      c.g.clip()
      const me = { x: cx(st), y: st.y + st.h * 0.52 }
      fill(c, { x: me.x - c.u * 22, y: me.y - c.u * 22, w: c.u * 44, h: c.u * 44 }, c.th.ink2, c.u * 22, kin(c.t, 0.05))
      ocIcon(c.g, 'camera', me.x, st.y + st.h * 0.92, c.u * 50, c.th.ink, kin(c.t, 0.1))
      const lights: Array<[number, number, string, number]> = [[st.x + st.w * 0.12, st.y + st.h * 0.36, c.th.accent, 1], [st.x + st.w * 0.88, st.y + st.h * 0.58, mix(c.th.accent, '#FFFFFF', 0.5), 0.5], [st.x + st.w * 0.72, st.y + st.h * 0.1, '#7C5CFF', 0.35]]
      lights.forEach(([x, y, col, power], i) => {
        const k = kin(c.t, 0.3 + i * 0.35)
        const glow = 0.6 + 0.4 * Math.sin(c.t * 2.4 + i)
        c.g.save()
        c.g.globalAlpha *= k * 0.22 * power * (i === 2 ? glow : 1)
        c.g.fillStyle = col
        c.g.beginPath()
        c.g.arc(x, y, st.h * 0.22 * power + c.u * 16, 0, Math.PI * 2)
        c.g.fill()
        c.g.restore()
        fill(c, { x: x - c.u * 18, y: y - c.u * 18, w: c.u * 36, h: c.u * 36 }, col, c.u * 8, k)
        if (i < 2) ln(c, x, y, me.x, me.y, col, 2, k, [6, 6])
        if (i === 2) ocIcon(c.g, 'plant', x - c.u * 40, y + c.u * 30, c.u * 50, c.th.ok, k)
      })
      c.g.restore()
      lights.forEach(([, , col], i) => {
        const k = kin(c.t, 0.3 + i * 0.35)
        const ty = c.b.y + c.b.h * (0.2 + i * 0.28)
        fill(c, { x: c.b.x + c.b.w * 0.62, y: ty - c.u * 10, w: c.u * 20, h: c.u * 20 }, col, c.u * 5, k)
        T(c, c.d.items[i] ?? '', c.b.x + c.b.w * 0.62 + c.u * 32, ty, Math.min(c.u * 28, c.b.h * 0.08), { weight: 800, alpha: k, maxW: c.b.w * 0.36 })
      })
    }
  },
  {
    id: 'e27', name: '场景布置（空画面 → 放台灯、植物、书）', sample: { items: ['台灯=lamp', '植物=plant', '一叠书=books'] },
    draw: (c) => {
      const fr = { x: c.b.x, y: c.b.y, w: c.b.w * 0.6, h: c.b.h }
      fill(c, fr, c.th.panel, c.u * 14)
      const desk = fr.y + fr.h * 0.74
      ln(c, fr.x + fr.w * 0.06, desk, fr.x + fr.w * 0.94, desk, c.th.ink2, 3)
      ocIcon(c.g, 'user', cx(fr), desk - fr.h * 0.22, fr.h * 0.4, c.th.ink2)
      const spots = [0.16, 0.84, 0.66]
      c.d.items.slice(0, 3).forEach((s, i) => {
        const [name, icon] = kv(s)
        const k = kin(c.t, 0.6 + i * 0.5)
        ocIcon(c.g, icon || 'lamp', fr.x + fr.w * spots[i]!, desk - fr.h * 0.12 - (1 - k) * c.u * 40, fr.h * 0.24, i === 1 ? c.th.ok : c.th.accent, k)
        const ty = c.b.y + c.b.h * (0.24 + i * 0.24),
          tx = c.b.x + c.b.w * 0.66
        ocCheck(c.g, tx, ty - c.u * 12, c.u * 24, c.th.ok, kin(c.t, 0.8 + i * 0.5))
        T(c, name, tx + c.u * 36, ty, Math.min(c.u * 32, c.b.h * 0.1), { weight: 800, alpha: k, maxW: c.b.w * 0.3 })
      })
      T(c, c.d.note ?? '画面不再空', c.b.x + c.b.w * 0.66, c.b.y + c.b.h * 0.9, Math.min(c.u * 26, c.b.h * 0.08), { weight: 700, color: c.th.accent, alpha: kin(c.t, 2.2) })
    }
  },
  {
    id: 'e28', name: '配乐定节奏（波形上的鼓点对上镜头切换）', sample: { a: '先选音乐', b: '再写脚本', items: ['节奏', '能量', '氛围'] },
    draw: (c) => {
      const wave = { x: c.b.x, y: c.b.y + c.b.h * 0.12, w: c.b.w, h: c.b.h * 0.4 }
      const n = 64
      const k = kin(c.t, 0.1, 1)
      const head = c.t > 1.1 ? ((c.t - 1.1) * 0.25) % 1 : -1
      for (let i = 0; i < n; i += 1) {
        const u = i / n
        if (u > k) break
        const amp = (0.25 + 0.75 * Math.abs(Math.sin(i * 0.7) * Math.cos(i * 0.23))) * (i % 8 === 0 ? 1 : 0.7)
        const h = wave.h * amp
        const passed = head >= 0 && u < head
        fill(c, { x: wave.x + u * wave.w, y: cy(wave) - h / 2, w: (wave.w / n) * 0.6, h }, i % 8 === 0 ? c.th.accent : passed ? mix(c.th.accent, '#FFFFFF', 0.4) : c.th.mute, c.u * 2)
      }
      if (head >= 0) ln(c, wave.x + head * wave.w, wave.y - c.u * 8, wave.x + head * wave.w, wave.y + wave.h + c.u * 8, c.th.ink, 2.4)
      const shots = { x: c.b.x, y: c.b.y + c.b.h * 0.62, w: c.b.w, h: c.b.h * 0.2 }
      for (let i = 0; i < 8; i += 1) {
        const kk = kin(c.t, 0.6 + i * 0.08)
        fill(c, { x: shots.x + (shots.w * i) / 8 + c.u * 3, y: shots.y, w: shots.w / 8 - c.u * 6, h: shots.h }, head >= 0 && i === Math.floor(head * 8) ? c.th.accent : c.th.panel, c.u * 6, kk)
        ocIcon(c.g, 'film', shots.x + (shots.w * (i + 0.5)) / 8, cy(shots), Math.min(shots.h * 0.6, c.u * 40), head >= 0 && i === Math.floor(head * 8) ? '#FFFFFF' : c.th.mute, kk)
      }
      T(c, (c.d.a ?? '') + ' → ' + (c.d.b ?? ''), c.b.x, c.b.y + c.b.h * 0.96, Math.min(c.u * 28, c.b.h * 0.08), { weight: 900, color: c.th.accent })
      T(c, c.d.items.join(' · '), c.b.x + c.b.w, c.b.y + c.b.h * 0.96, Math.min(c.u * 24, c.b.h * 0.07), { weight: 700, color: c.th.ink2, align: 'right' })
    }
  },
  {
    id: 'e29', name: '手机当监看（相机连手机：对焦、曝光原位看）', sample: { items: ['锁定手动对焦', '原位看曝光', '不用来回跑'] },
    draw: (c) => {
      const camC = { x: c.b.x + c.b.w * 0.14, y: c.b.y + c.b.h * 0.42 }
      const ph = { x: c.b.x + c.b.w * 0.38, y: c.b.y + c.b.h * 0.08, w: c.b.w * 0.2, h: c.b.h * 0.84 }
      ocIcon(c.g, 'camera', camC.x, camC.y, Math.min(c.b.w * 0.2, c.b.h * 0.4), c.th.ink, kin(c.t, 0.05))
      flow(c, camC.x + c.b.w * 0.09, camC.y, ph.x - c.u * 8, camC.y, 0.5, 3)
      ln(c, camC.x + c.b.w * 0.09, camC.y, ph.x - c.u * 8, camC.y, c.th.panel, 2, 1, [5, 6])
      const k = kin(c.t, 0.2)
      fill(c, ph, c.th.ink, c.u * 18, k)
      const scr = { x: ph.x + c.u * 8, y: ph.y + c.u * 8, w: ph.w - c.u * 16, h: ph.h - c.u * 16 }
      fill(c, scr, mix(c.th.accent, '#FFFFFF', 0.75), c.u * 12, k)
      ocIcon(c.g, 'user', cx(scr), cy(scr), scr.w * 0.6, c.th.ink2, k)
      // 对焦框一直轻轻闪
      const blink = 0.5 + 0.5 * Math.sin(c.t * 4)
      c.g.save()
      c.g.strokeStyle = c.th.accent
      c.g.globalAlpha *= kin(c.t, 0.8) * (0.5 + 0.5 * blink)
      c.g.lineWidth = c.u * 3
      rrPath(c.g, { x: cx(scr) - scr.w * 0.28, y: cy(scr) - scr.w * 0.4, w: scr.w * 0.56, h: scr.w * 0.5 }, c.u * 4)
      c.g.stroke()
      c.g.restore()
      c.d.items.slice(0, 3).forEach((it, i) => {
        const y = c.b.y + c.b.h * (0.24 + i * 0.26),
          x = c.b.x + c.b.w * 0.64
        const kk = kin(c.t, 0.7 + i * 0.2)
        ocCheck(c.g, x, y - c.u * 12, c.u * 24, c.th.ok, kk)
        T(c, it, x + c.u * 36, y, Math.min(c.u * 30, c.b.h * 0.09), { weight: 800, alpha: kk, maxW: c.b.w * 0.34 })
      })
    }
  },
  {
    id: 'e30', name: '长焦压缩空间（背景被拉近、虚化）', sample: { a: '广角', b: '长焦 85mm', items: ['背景离得远、清楚', '背景被拉近、虚成一片'] },
    draw: (c) => {
      ;[0, 1].forEach((s) => {
        const b = { x: c.b.x, y: c.b.y + (s * c.b.h) / 2, w: c.b.w, h: c.b.h / 2 - c.u * 8 }
        const k = kin(c.t, 0.1 + s * 0.4, 0.8)
        fill(c, b, s ? c.th.soft : c.th.panel, c.u * 12, k)
        const camX = b.x + b.w * 0.06,
          meX = b.x + b.w * 0.3
        const bgX = lerp(b.x + b.w * 0.86, s ? b.x + b.w * 0.66 : b.x + b.w * 0.86, k)
        ocIcon(c.g, 'camera', camX + c.u * 20, cy(b), Math.min(b.h * 0.5, c.u * 54), c.th.ink)
        ocIcon(c.g, 'user', meX, cy(b), b.h * 0.6, c.th.ink2)
        c.g.save()
        if (s) c.g.filter = `blur(${(c.u * 6 * k).toFixed(1)}px)`
        for (let i = 0; i < 3; i += 1) ocIcon(c.g, i === 1 ? 'plant' : 'lamp', bgX + i * b.w * 0.05, cy(b), b.h * (s ? 0.56 : 0.36), c.th.accent)
        c.g.filter = 'none'
        c.g.restore()
        T(c, (s ? c.d.b : c.d.a) ?? '', b.x + b.w * 0.38, b.y + b.h * 0.3, Math.min(c.u * 28, b.h * 0.18), { weight: 900, color: s ? c.th.accent : c.th.ink2, maxW: b.w * 0.24 })
        T(c, c.d.items[s] ?? '', b.x + b.w * 0.38, b.y + b.h * 0.7, Math.min(c.u * 24, b.h * 0.15), { weight: 600, color: c.th.ink2, alpha: k, maxW: b.w * 0.24 })
      })
    }
  },
  // ── 六个月一百万粉丝 E31–E40 ──
  {
    id: 'e31', name: '增长曲线（6 个月 0 → 100 万，曲线后段陡升）', sample: { items: ['0', '0.6', '2', '7', '25', '100'], a: '万粉丝', note: '第 1 月|第 6 月' },
    draw: (c) => {
      const vals = c.d.items.map(num),
        max = Math.max(1e-6, ...vals)
      const b = { x: c.b.x + c.u * 10, y: c.b.y + c.b.h * 0.12, w: c.b.w - c.u * 20, h: c.b.h * 0.74 }
      const k = easeInOut(prog(c.t, 0.2, 1.4))
      const pt = (u: number): [number, number] => {
        const f = u * (vals.length - 1),
          i = Math.min(vals.length - 2, Math.floor(f)),
          e = f - i
        const v = lerp(vals[i]!, vals[i + 1]!, (1 - Math.cos(e * Math.PI)) / 2)
        return [b.x + u * b.w, b.y + b.h - (v / max) * b.h]
      }
      ln(c, b.x, b.y + b.h, b.x + b.w, b.y + b.h, c.th.mute, 2)
      c.g.save()
      c.g.strokeStyle = c.th.accent
      c.g.lineWidth = c.u * 5
      c.g.lineJoin = 'round'
      c.g.beginPath()
      for (let i = 0; i <= 80; i += 1) {
        const u = (i / 80) * k
        const [x, y] = pt(u)
        i ? c.g.lineTo(x, y) : c.g.moveTo(x, y)
      }
      c.g.stroke()
      c.g.restore()
      const [ex, ey] = pt(k)
      fill(c, { x: ex - c.u * 9, y: ey - c.u * 9, w: c.u * 18, h: c.u * 18 }, c.th.accent, c.u * 9)
      if (k > 0.12) T(c, Math.round(lerp(0, max, Math.pow(k, 3))) + ' ' + (c.d.a ?? ''), ex - c.u * 16, ey - c.u * 30, Math.min(c.u * 34, c.b.h * 0.1), { family: OC_MONO, weight: 600, color: c.th.accent, align: 'right' })
      const [l0, l1] = (c.d.note ?? '|').split('|')
      T(c, l0 ?? '', b.x, b.y + b.h + c.u * 26, c.u * 22, { color: c.th.mute, weight: 600 })
      T(c, l1 ?? '', b.x + b.w, b.y + b.h + c.u * 26, c.u * 22, { color: c.th.mute, weight: 600, align: 'right' })
    }
  },
  {
    id: 'e32', name: '选题太宽 vs 聚焦一个（散乱图标 → 收进一个圈）', sample: { a: '什么都做', b: '只做最擅长的', items: ['观众看不懂', '算法推不动', '你学不精'] },
    draw: (c) => {
      const L = { x: c.b.x, y: c.b.y, w: c.b.w * 0.48, h: c.b.h }
      const R = { x: c.b.x + c.b.w * 0.52, y: c.b.y, w: c.b.w * 0.48, h: c.b.h }
      fill(c, L, c.th.panel, c.u * 14, kin(c.t, 0.05))
      fill(c, R, c.th.soft, c.u * 14, kin(c.t, 0.4))
      const icons = ['camera', 'coffee', 'chart', 'music', 'pen', 'plant']
      icons.forEach((ic, i) => {
        const a = i * 1.7 + c.t * 0.4
        const x = cx(L) + Math.cos(a) * L.w * 0.28,
          y = L.y + L.h * 0.42 + Math.sin(a * 1.3) * L.h * 0.2
        ocIcon(c.g, ic, x, y, Math.min(L.w * 0.14, c.u * 46), c.th.mute, kin(c.t, 0.1 + i * 0.06))
        const k2 = kin(c.t, 0.8, 0.8)
        ocIcon(c.g, ic, lerp(cx(R) + Math.cos(i) * R.w * 0.3, cx(R) + Math.cos((i / 6) * Math.PI * 2) * R.w * 0.16, k2), lerp(R.y + R.h * 0.42 + Math.sin(i) * R.h * 0.2, R.y + R.h * 0.42 + Math.sin((i / 6) * Math.PI * 2) * R.w * 0.16, k2), Math.min(R.w * 0.1, c.u * 34), i === 0 ? c.th.accent : c.th.ink2, kin(c.t, 0.5))
      })
      c.g.save()
      c.g.strokeStyle = c.th.accent
      c.g.lineWidth = c.u * 4
      c.g.globalAlpha *= kin(c.t, 1.4)
      c.g.beginPath()
      c.g.arc(cx(R), R.y + R.h * 0.42, R.w * 0.26, 0, Math.PI * 2)
      c.g.stroke()
      c.g.restore()
      T(c, c.d.a ?? '', L.x + c.u * 18, L.y + c.u * 30, Math.min(c.u * 30, L.h * 0.1), { weight: 900, color: c.th.ink2 })
      T(c, c.d.b ?? '', R.x + c.u * 18, R.y + c.u * 30, Math.min(c.u * 30, R.h * 0.1), { weight: 900, color: c.th.accent })
      c.d.items.slice(0, 3).forEach((it, i) => {
        const y = L.y + L.h * (0.74 + i * 0.09)
        ocCross(c.g, L.x + c.u * 18, y - c.u * 8, c.u * 16, c.th.no, kin(c.t, 0.6 + i * 0.15))
        T(c, it, L.x + c.u * 44, y, Math.min(c.u * 22, L.h * 0.07), { weight: 700, color: c.th.ink2, alpha: kin(c.t, 0.6 + i * 0.15), maxW: L.w - c.u * 60 })
      })
    }
  },
  {
    id: 'e33', name: '形式实验格（每种形式一个测试结果，爆的那格亮）', sample: { items: ['口播=低', '测评=低', 'vlog=中', '创意 AI=爆', '教程=中', '剧情=低'], hi: 3 },
    draw: (c) => {
      const n = Math.max(1, Math.min(9, c.d.items.length)),
        cols = c.b.w > c.b.h * 1.2 ? 3 : 2,
        rows = Math.ceil(n / cols)
      const w = c.b.w / cols,
        h = c.b.h / rows
      c.d.items.slice(0, n).forEach((s, i) => {
        const [name, res] = kv(s)
        const b = { x: c.b.x + (i % cols) * w + c.u * 5, y: c.b.y + Math.floor(i / cols) * h + c.u * 5, w: w - c.u * 10, h: h - c.u * 10 }
        const k = kin(c.t, 0.1 + i * 0.1),
          hot = i === c.d.hi
        const reveal = c.t > 0.9 + i * 0.12
        fill(c, b, hot && reveal ? c.th.accent : c.th.panel, c.u * 12, k)
        T(c, name, b.x + c.u * 16, b.y + b.h * 0.36, Math.min(b.h * 0.24, c.u * 32), { weight: 900, color: hot && reveal ? '#FFFFFF' : c.th.ink, alpha: k, maxW: b.w - c.u * 30 })
        T(c, reveal ? (hot ? '▲ ' : '') + res : '测试中…', b.x + c.u * 16, b.y + b.h * 0.72, Math.min(b.h * 0.2, c.u * 26), { weight: 700, color: hot && reveal ? '#FFFFFF' : c.th.ink2, alpha: k })
      })
    }
  },
  {
    id: 'e34', name: '点子库文件夹（刷到的爆款一条条飞进收藏夹）', sample: { a: '我的点子库', items: ['抖音', '图片网站', '其他视频平台'] },
    draw: (c) => {
      const fo = { x: c.b.x + c.b.w * 0.56, y: c.b.y + c.b.h * 0.2, w: c.b.w * 0.4, h: c.b.h * 0.62 }
      fill(c, { x: fo.x, y: fo.y - fo.h * 0.1, w: fo.w * 0.4, h: fo.h * 0.2 }, c.th.deep, c.u * 10, kin(c.t, 0.05))
      fill(c, fo, c.th.accent, c.u * 14, kin(c.t, 0.05))
      T(c, c.d.a ?? '', fo.x + c.u * 20, fo.y + fo.h * 0.78, Math.min(c.u * 30, fo.h * 0.12), { weight: 900, color: '#FFFFFF', maxW: fo.w - c.u * 40 })
      const p = loop(c.t, 0.6, 1.4)
      c.d.items.slice(0, 3).forEach((it, i) => {
        const y = c.b.y + c.b.h * (0.16 + i * 0.3)
        const src = { x: c.b.x, y, w: c.b.w * 0.36, h: c.b.h * 0.22 }
        fill(c, src, c.th.panel, c.u * 10, kin(c.t, 0.1 + i * 0.1))
        T(c, it, src.x + c.u * 14, cy(src), Math.min(c.u * 26, src.h * 0.34), { weight: 800, maxW: src.w - c.u * 20, alpha: kin(c.t, 0.1 + i * 0.1) })
        if (p >= 0) {
          const u = (p + i / 3) % 1
          const x = lerp(src.x + src.w, fo.x + fo.w * 0.3, easeInOut(u)),
            yy = lerp(cy(src), fo.y + fo.h * 0.3, easeInOut(u)) - Math.sin(u * Math.PI) * c.u * 30
          c.g.save()
          c.g.globalAlpha *= Math.sin(u * Math.PI)
          thumb(c, { x: x - c.u * 30, y: yy - c.u * 20, w: c.u * 60, h: c.u * 42 }, true)
          c.g.restore()
        }
      })
      ocIcon(c.g, 'bookmark', fo.x + fo.w * 0.5, fo.y + fo.h * 0.38, fo.h * 0.36, '#FFFFFF', kin(c.t, 0.2))
    }
  },
  {
    id: 'e35', name: '离群规则（低于 50 万的划掉，只留爆款）', sample: { items: ['3', '12', '80', '6', '240', '9', '1200', '30'], a: '50 万', note: '只收藏这些' },
    draw: (c) => {
      const vals = c.d.items.map(num),
        th = num(c.d.a ?? '50')
      const n = vals.length,
        w = c.b.w / n
      const max = Math.max(...vals, th) * 1.05
      const base = c.b.y + c.b.h * 0.84,
        H = c.b.h * 0.72
      const ly = base - (Math.log10(th + 1) / Math.log10(max + 1)) * H
      vals.forEach((v, i) => {
        const h = (Math.log10(v + 1) / Math.log10(max + 1)) * H
        const k = kin(c.t, 0.1 + i * 0.08, 0.6)
        const pass = v >= th
        const judged = c.t > 1.4
        fill(c, { x: c.b.x + i * w + w * 0.18, y: base - h * k, w: w * 0.64, h: h * k }, judged ? (pass ? c.th.accent : c.th.panel) : mix(c.th.accent, '#FFFFFF', 0.5), c.u * 6)
        T(c, v + '万', c.b.x + i * w + w / 2, base + c.u * 22, Math.min(c.u * 22, w * 0.3), { family: OC_MONO, weight: 600, align: 'center', color: judged && pass ? c.th.accent : c.th.mute })
        if (judged && !pass) ocCross(c.g, c.b.x + i * w + w * 0.35, base - h - c.u * 30, w * 0.3, c.th.no, prog(c.t, 1.4 + i * 0.05, 0.3))
      })
      ln(c, c.b.x, ly, c.b.x + c.b.w, ly, c.th.ink, 2.4, kin(c.t, 0.9), [8, 6])
      T(c, '≥ ' + (c.d.a ?? ''), c.b.x, ly - c.u * 18, Math.min(c.u * 26, c.b.h * 0.08), { family: OC_MONO, weight: 600, color: c.th.ink, alpha: kin(c.t, 1) })
      T(c, c.d.note ?? '', c.b.x + c.b.w, ly - c.u * 18, Math.min(c.u * 24, c.b.h * 0.07), { weight: 800, color: c.th.accent, align: 'right', alpha: kin(c.t, 1.6) })
    }
  },
  {
    id: 'e36', name: '试播视频流程（主帖起量 → 做 2–3 个变体 → 推给新观众）', sample: { items: ['主帖 24 小时起量', '变体：推近 / 镜像 / 改字', '只推给非粉丝'] },
    draw: (c) => {
      const main = { x: c.b.x, y: c.b.y + c.b.h * 0.28, w: c.b.w * 0.22, h: c.b.h * 0.44 }
      thumb(c, main, true)
      T(c, c.d.items[0] ?? '', main.x, main.y + main.h + c.u * 30, Math.min(c.u * 24, c.b.h * 0.07), { weight: 800, maxW: main.w * 1.4 })
      const vars = [0, 1, 2].map((i) => ({ x: c.b.x + c.b.w * 0.36, y: c.b.y + c.b.h * (0.06 + i * 0.32), w: c.b.w * 0.18, h: c.b.h * 0.26 }))
      vars.forEach((v, i) => {
        const k = kin(c.t, 0.4 + i * 0.2)
        c.g.save()
        c.g.globalAlpha *= k
        c.g.translate(-(1 - k) * c.u * 40, 0)
        thumb(c, v, false, ['推近', '镜像', '改字'][i])
        c.g.restore()
        arrow(c, main.x + main.w + c.u * 6, cy(main), v.x - c.u * 8, cy(v), c.th.mute, kin(c.t, 0.3 + i * 0.2), 2)
      })
      T(c, c.d.items[1] ?? '', c.b.x + c.b.w * 0.36, c.b.y + c.b.h + c.u * 4, Math.min(c.u * 22, c.b.h * 0.06), { weight: 700, color: c.th.ink2, maxW: c.b.w * 0.3 })
      const aud = { x: c.b.x + c.b.w * 0.66, y: c.b.y + c.b.h * 0.12, w: c.b.w * 0.34, h: c.b.h * 0.76 }
      fill(c, aud, c.th.soft, c.u * 14, kin(c.t, 1))
      for (let i = 0; i < 12; i += 1) ocIcon(c.g, 'user', aud.x + aud.w * (0.18 + (i % 4) * 0.21), aud.y + aud.h * (0.22 + Math.floor(i / 4) * 0.24), Math.min(aud.w * 0.16, c.u * 40), c.th.accent, kin(c.t, 1.1 + i * 0.04))
      T(c, c.d.items[2] ?? '', aud.x + c.u * 16, aud.y + aud.h * 0.92, Math.min(c.u * 24, aud.h * 0.08), { weight: 900, color: c.th.accent, maxW: aud.w - c.u * 30 })
      vars.forEach((v, i) => flow(c, v.x + v.w + c.u * 4, cy(v), aud.x - c.u * 6, aud.y + aud.h * (0.3 + i * 0.2), 1.4 + i * 0.1, 2))
    }
  },
  {
    id: 'e37', name: '算法看什么（分享 · 收藏 > 点赞 · 播放）', sample: { items: ['分享=share=95', '收藏=bookmark=80', '点赞=heart=30', '播放=eye=20'] },
    draw: (c) => {
      const rows = c.d.items.map((s) => s.split('='))
      const n = Math.max(1, Math.min(5, rows.length)),
        rh = c.b.h / n
      rows.slice(0, n).forEach(([name, icon, v], i) => {
        const y = c.b.y + i * rh,
          k = kin(c.t, 0.1 + i * 0.14, 0.7)
        const strong = i < 2
        ocIcon(c.g, icon ?? 'eye', c.b.x + rh * 0.32, y + rh / 2, Math.min(rh * 0.5, c.u * 48), strong ? c.th.accent : c.th.mute, k)
        T(c, name ?? '', c.b.x + rh * 0.8, y + rh * 0.34, Math.min(rh * 0.3, c.u * 32), { weight: 900, color: strong ? c.th.ink : c.th.mute, alpha: k })
        hbar(c, c.b.x + rh * 0.8, y + rh * 0.6, c.b.w - rh * 0.8, Math.min(rh * 0.16, c.u * 16), num(v ?? '0') / 100, k, strong ? c.th.accent : c.th.mute)
        if (i === 1) ln(c, c.b.x, y + rh * 1.02, c.b.x + c.b.w, y + rh * 1.02, c.th.accent, 2, kin(c.t, 1), [6, 6])
      })
    }
  },
  {
    id: 'e38', name: '主帖 vs 试播版播放对比（一夜 1000 万 → 2000 万）', sample: { a: '主帖', b: '试播版', items: ['1000', '2000'], note: '万播放 · 一夜之间' },
    draw: (c) => {
      const v = c.d.items.map(num),
        max = Math.max(1e-6, ...v)
      const base = c.b.y + c.b.h * 0.82,
        H = c.b.h * 0.6
      ;[0, 1].forEach((i) => {
        const w = c.b.w * 0.26,
          x = c.b.x + c.b.w * (0.12 + i * 0.44)
        const k = kin(c.t, 0.2 + i * 0.5, 1)
        const h = (v[i]! / max) * H * k
        fill(c, { x, y: base - h, w, h }, i ? c.th.accent : mix(c.th.accent, '#FFFFFF', 0.5), c.u * 10)
        T(c, String(Math.round(v[i]! * k)), x + w / 2, base - h - c.u * 30, Math.min(c.u * 44, c.b.h * 0.12), { family: OC_MONO, weight: 600, align: 'center', color: i ? c.th.accent : c.th.ink2 })
        T(c, (i ? c.d.b : c.d.a) ?? '', x + w / 2, base + c.u * 30, Math.min(c.u * 30, c.b.h * 0.09), { weight: 900, align: 'center' })
      })
      ocPill(c.g, '× 2', c.b.x + c.b.w * 0.5, c.b.y + c.b.h * 0.3, Math.min(c.u * 30, c.b.h * 0.08), c.th, { align: 'center', alpha: kin(c.t, 1.4) })
      T(c, c.d.note ?? '', c.b.x + c.b.w, c.b.y + c.b.h * 0.98, Math.min(c.u * 22, c.b.h * 0.06), { weight: 700, color: c.th.mute, align: 'right' })
    }
  },
  {
    id: 'e39', name: '像艺术家一样「偷」（拿钩子 / 风格 / 设定，注明出处）', sample: { items: ['开头钩子', '视觉风格', '场景设定'], a: '整条照搬', b: '@ 注明出处' },
    draw: (c) => {
      const src = { x: c.b.x, y: c.b.y + c.b.h * 0.12, w: c.b.w * 0.3, h: c.b.h * 0.76 }
      thumb(c, src, true)
      const parts = c.d.items.slice(0, 3)
      parts.forEach((it, i) => {
        const y = c.b.y + c.b.h * (0.14 + i * 0.24)
        const chip = { x: c.b.x + c.b.w * 0.42, y, w: c.b.w * 0.3, h: c.b.h * 0.18 }
        const k = kin(c.t, 0.4 + i * 0.25)
        c.g.save()
        c.g.translate(-(1 - k) * c.b.w * 0.12, 0)
        c.g.globalAlpha *= k
        fill(c, chip, c.th.soft, c.u * 10)
        ocCheck(c.g, chip.x + c.u * 14, cy(chip) - c.u * 10, c.u * 20, c.th.ok, kin(c.t, 0.6 + i * 0.25))
        T(c, it, chip.x + c.u * 44, cy(chip), Math.min(c.u * 28, chip.h * 0.4), { weight: 800, maxW: chip.w - c.u * 50 })
        c.g.restore()
        flow(c, src.x + src.w + c.u * 4, cy(src), chip.x - c.u * 4, cy(chip), 0.8 + i * 0.2, 1)
      })
      const no = { x: c.b.x + c.b.w * 0.42, y: c.b.y + c.b.h * 0.86, w: c.b.w * 0.3, h: c.b.h * 0.13 }
      fill(c, no, c.th.panel, c.u * 10, kin(c.t, 1.2))
      ocCross(c.g, no.x + c.u * 14, cy(no) - c.u * 8, c.u * 16, c.th.no, kin(c.t, 1.3))
      T(c, c.d.a ?? '', no.x + c.u * 40, cy(no), Math.min(c.u * 24, no.h * 0.4), { weight: 700, color: c.th.mute, alpha: kin(c.t, 1.2) })
      const tag = ocPill(c.g, c.d.b ?? '', c.b.x + c.b.w * 0.78, cy(c.b), Math.min(c.u * 28, c.b.h * 0.08), c.th, { bg: c.th.accent, fg: '#FFFFFF', alpha: kin(c.t, 1.5) })
      void tag
    }
  },
  {
    id: 'e40', name: '增长框架循环（实验 → 收藏 → 放大 → 深挖，一直转）', sample: { items: ['广泛实验', '收藏离群值', '试播放大', '深挖赢的形式'] },
    draw: (c) => {
      const n = Math.max(3, Math.min(6, c.d.items.length))
      const ox = cx(c.b),
        oy = cy(c.b),
        rx = c.b.w * 0.34,
        ry = c.b.h * 0.34
      c.g.save()
      c.g.strokeStyle = c.th.panel
      c.g.lineWidth = c.u * 8
      c.g.beginPath()
      c.g.ellipse(ox, oy, rx, ry, 0, 0, Math.PI * 2)
      c.g.stroke()
      c.g.restore()
      // 一个橙色光点绕着环一直走
      const p = loop(c.t, 0.8, 4)
      const act = p >= 0 ? Math.floor(p * n) : -1
      if (p >= 0) {
        const a = -Math.PI / 2 + p * Math.PI * 2
        c.g.save()
        c.g.strokeStyle = c.th.accent
        c.g.lineWidth = c.u * 8
        c.g.lineCap = 'round'
        c.g.beginPath()
        c.g.ellipse(ox, oy, rx, ry, 0, a - 0.6, a)
        c.g.stroke()
        c.g.restore()
      }
      c.d.items.slice(0, n).forEach((it, i) => {
        const a = -Math.PI / 2 + (i / n) * Math.PI * 2
        const x = ox + Math.cos(a) * rx,
          y = oy + Math.sin(a) * ry
        const k = kin(c.t, 0.1 + i * 0.15)
        const on = i === act
        setFont(c.g, Math.min(c.u * 30, c.b.h * 0.08), 900, c.f)
        const tw = c.g.measureText(it).width
        const b = { x: x - tw / 2 - c.u * 18, y: y - c.u * 26, w: tw + c.u * 36, h: c.u * 52 }
        c.g.save()
        c.g.globalAlpha *= k
        c.g.shadowColor = 'rgba(20,20,40,0.1)'
        c.g.shadowBlur = c.u * 12
        fill(c, b, on ? c.th.accent : c.th.card, c.u * 14)
        c.g.restore()
        T(c, it, x, y, Math.min(c.u * 30, c.b.h * 0.08), { align: 'center', weight: 900, color: on ? '#FFFFFF' : c.th.ink, alpha: k })
      })
      T(c, '每发一条都在涨', ox, oy, Math.min(c.u * 30, c.b.h * 0.09), { align: 'center', weight: 800, color: c.th.accent, alpha: kin(c.t, 0.8) })
    }
  }
]
export const OC_DEMOS: Array<[string, string]> = D.map((d) => [d.id, d.name])
export const OC_DEMO_BY_ID = new Map(D.map((d) => [d.id, d]))
export const ocDemoSample = (id: string): OcDemoData => (OC_DEMO_BY_ID.get(id) ?? D[0]!).sample
export function drawOcDemo(g: Ctx, id: string, b: Box, data: OcDemoData, t: number, th: OcTheme, u: number, o: { family: string; pics?: Array<OcPict | null> }): void {
  const def = OC_DEMO_BY_ID.get(id) ?? D[0]!
  const s = def.sample
  const clean = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)))
  const d = { ...s, ...clean, items: data.items?.length ? data.items : s.items ?? [] }
  g.save()
  def.draw({ g, b, d, t, th, u, f: o.family, pics: o.pics ?? [] })
  g.restore()
}
export { easeBack }
