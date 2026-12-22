/**
 * 风格7「手绘卡片」的演示卡 / 演示动画（D01–D38）：画在主卡的内容区里，自带分段入场（t = 这张卡出现了几秒）。
 * D01–D24 是通用的（清单、图表、流程、对比……），D25–D38 是按《为什么没人做原创视频了》这篇口播扩出来的
 * （离群值散点、播放→收入→梦想、千篇一律网格、推荐循环、局部最大值……），以后的口播也能用。
 * 所有字都从 data 来（title / items / values / note / a / b），没填就用示例。
 */
import { check, clamp01, cross, doodle, drawCard, easeBack, easeInOut, easeOut, fitSize, HAND, handArrow, lerp, marker, mix, MONO, noise, pencil, pill, plain, prog, rgba, richLine, rnd, rrPath, SANS, scribbleCircle, setFont, typed, underline, wrapText, type Box, type Ctx, type SkTheme, type Pt } from './sketchCardKit'

export type SkDemoData = { title?: string; items?: string[]; note?: string; a?: string; b?: string; hi?: number; start?: number }
export type SkPict = { img: CanvasImageSource; iw: number; ih: number }
export type DemoCtx = { g: Ctx; b: Box; d: Required<Pick<SkDemoData, 'items'>> & SkDemoData; t: number; th: SkTheme; u: number; family: string; seed: number; pics: Array<SkPict | null> }
type Def = { id: string; name: string; sample: SkDemoData; draw: (c: DemoCtx) => void }

// ── 小工具 ─────────────────────────────────────────────────────────
const cx = (b: Box): number => b.x + b.w / 2
const cy = (b: Box): number => b.y + b.h / 2
/** 「名称=数值」拆开 */
const kv = (s: string): [string, string] => {
  const i = s.indexOf('=')
  return i < 0 ? [s, ''] : [s.slice(0, i), s.slice(i + 1)]
}
const num = (s: string): number => {
  const m = /-?\d+(?:\.\d+)?/.exec(s.replace(/,/g, ''))
  return m ? Number(m[0]) : 0
}
function text(c: DemoCtx, s: string, x: number, y: number, size: number, o: { color?: string; weight?: number; align?: CanvasTextAlign; family?: string; maxW?: number; alpha?: number; base?: CanvasTextBaseline } = {}): number {
  if (!s) return 0
  const g = c.g
  const fam = o.family ?? c.family
  const fs = o.maxW ? fitSize(g, s, o.maxW, size, o.weight ?? 700, fam, 0.45) : size
  setFont(g, fs, o.weight ?? 700, fam)
  g.textBaseline = o.base ?? 'middle'
  return richLine(g, s, x, y, o.color ?? c.th.ink, c.th.accent, o.align ?? 'left', o.alpha ?? 1)
}
const lw = (c: DemoCtx, k = 1): number => c.u * 2.6 * k
/** 长完以后的循环：t 秒起每 period 秒走一遍 0→1（之前是 -1，表示还没开始） */
const loop = (t: number, start: number, period: number): number => (t < start ? -1 : ((t - start) % period) / period)
/** 0..1 的呼吸 */
const breathe = (t: number, speed = 2.2): number => 0.5 + 0.5 * Math.sin(t * speed)
/** 简笔小图标 */
export function skIcon(g: Ctx, kind: string, x: number, y: number, s: number, th: SkTheme, u: number, k = 1): void {
  if (k <= 0) return
  const L = u * 2.4
  const ink = th.ink
  g.save()
  g.globalAlpha *= clamp01(k * 2)
  const circle = (r: number, fill?: string): Pt[] => Array.from({ length: 33 }, (_, i) => [x + Math.cos((i / 32) * Math.PI * 2) * r, y + Math.sin((i / 32) * Math.PI * 2) * r] as Pt).map((p, i) => (fill ? p : [p[0] + noise(i * 0.3, 3) * u, p[1]] as Pt))
  if (kind === 'play') {
    g.fillStyle = th.accent
    g.beginPath()
    g.moveTo(x - s * 0.22, y - s * 0.3)
    g.lineTo(x + s * 0.32, y)
    g.lineTo(x - s * 0.22, y + s * 0.3)
    g.closePath()
    g.fill()
    pencil(g, circle(s * 0.5), ink, L, k)
  } else if (kind === 'eye') {
    const pts: Pt[] = []
    for (let i = 0; i <= 20; i += 1) pts.push([x - s * 0.5 + (s * i) / 20, y - Math.sin((i / 20) * Math.PI) * s * 0.3])
    for (let i = 20; i >= 0; i -= 1) pts.push([x - s * 0.5 + (s * i) / 20, y + Math.sin((i / 20) * Math.PI) * s * 0.3])
    pencil(g, pts, ink, L, k)
    g.fillStyle = th.accent
    g.beginPath()
    g.arc(x, y, s * 0.13, 0, Math.PI * 2)
    g.fill()
  } else if (kind === 'coin') {
    g.fillStyle = mix(th.accent, '#FFFFFF', 0.7)
    g.beginPath()
    g.arc(x, y, s * 0.45, 0, Math.PI * 2)
    g.fill()
    pencil(g, circle(s * 0.45), ink, L, k)
    setFont(g, s * 0.5, 900, SANS)
    g.fillStyle = ink
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('¥', x, y + s * 0.03)
  } else if (kind === 'user') {
    pencil(g, circle(s * 0.18).map(([a, b]) => [a, b - s * 0.18] as Pt), ink, L, k)
    const pts: Pt[] = []
    for (let i = 0; i <= 20; i += 1) pts.push([x - s * 0.34 + (s * 0.68 * i) / 20, y + s * 0.42 - Math.sin((i / 20) * Math.PI) * s * 0.4])
    pencil(g, pts, ink, L, k)
  } else if (kind === 'heart' || kind === 'star' || kind === 'spark') {
    doodle(g, kind, x, y, s, kind === 'heart' ? th.no : th.accent, L, k)
  } else if (kind === 'thumb') {
    const b = { x: x - s * 0.55, y: y - s * 0.34, w: s * 1.1, h: s * 0.68 }
    g.fillStyle = mix(th.soft, '#FFFFFF', 0.2)
    rrPath(g, b, s * 0.06)
    g.fill()
    g.fillStyle = th.accent
    g.beginPath()
    g.arc(b.x + b.w * 0.27, b.y + b.h * 0.5, b.h * 0.24, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = ink
    g.fillRect(b.x + b.w * 0.52, b.y + b.h * 0.28, b.w * 0.38, b.h * 0.12)
    g.fillRect(b.x + b.w * 0.52, b.y + b.h * 0.52, b.w * 0.28, b.h * 0.12)
    g.strokeStyle = ink
    g.lineWidth = L * 0.8
    rrPath(g, b, s * 0.06)
    g.stroke()
  } else if (kind === 'bulb') {
    pencil(g, circle(s * 0.3).map(([a, b]) => [a, b - s * 0.08] as Pt), ink, L, k)
    pencil(g, [[x - s * 0.12, y + s * 0.26], [x + s * 0.12, y + s * 0.26]], ink, L, k)
    pencil(g, [[x - s * 0.1, y + s * 0.36], [x + s * 0.1, y + s * 0.36]], ink, L, k)
    doodle(g, 'spark', x + s * 0.1, y - s * 0.3, s * 0.7, th.accent, L, k)
  } else if (kind === 'clock') {
    pencil(g, circle(s * 0.42), ink, L, k)
    pencil(g, [[x, y], [x, y - s * 0.26]], ink, L, k)
    pencil(g, [[x, y], [x + s * 0.18, y + s * 0.08]], th.accent, L, k)
  } else if (kind === 'mountain') {
    pencil(g, [[x - s * 0.5, y + s * 0.3], [x - s * 0.15, y - s * 0.3], [x + s * 0.05, y], [x + s * 0.22, y - s * 0.15], [x + s * 0.5, y + s * 0.3]], ink, L, k)
  } else {
    pencil(g, circle(s * 0.4), ink, L, k)
  }
  g.restore()
}

/** 横向条（排行 / 进度 / 柱状通用） */
function hbar(c: DemoCtx, x: number, y: number, w: number, h: number, v: number, k: number, color: string, label = '', value = ''): void {
  const g = c.g
  g.save()
  g.fillStyle = mix(c.th.paper, '#FFFFFF', 0.4)
  rrPath(g, { x, y, w, h }, h / 2)
  g.fill()
  g.fillStyle = color
  rrPath(g, { x, y, w: Math.max(h, w * clamp01(v) * easeOut(k)), h }, h / 2)
  g.fill()
  g.restore()
  if (label) text(c, label, x, y - h * 0.9, h * 1.05, { weight: 700, maxW: w * 0.7 })
  if (value) text(c, value, x + w, y - h * 0.9, h * 1.05, { weight: 600, family: MONO, align: 'right', color: c.th.ink2 })
}

// ── 卡片 ───────────────────────────────────────────────────────────
const D: Def[] = [
  {
    id: 'd01', name: '要点清单（DONE · NOW 进度）', sample: { title: '离群值 · 要点', items: ['什么是离群值', '为什么有效', '千篇一律', '怎么用才对'], hi: 3 },
    draw: (c) => {
      const { b, d } = c
      const n = Math.max(1, Math.min(6, d.items.length))
      const hi = d.hi ?? n - 1
      const rh = b.h / n
      d.items.slice(0, n).forEach((it, i) => {
        const k = prog(c.t, 0.15 + i * 0.16, 0.35)
        const y = b.y + i * rh
        const now = i === hi
        if (now) {
          c.g.save()
          c.g.globalAlpha *= k
          c.g.fillStyle = c.th.soft
          rrPath(c.g, { x: b.x - c.u * 8, y: y + rh * 0.06, w: b.w + c.u * 16, h: rh * 0.88 }, c.u * 12)
          c.g.fill()
          c.g.fillStyle = c.th.accent
          c.g.globalAlpha *= 0.45 + 0.55 * breathe(c.t, 3)
          c.g.beginPath()
          c.g.arc(b.x + b.w - c.u * 10, y + rh * 0.5, c.u * 6, 0, Math.PI * 2)
          c.g.fill()
          c.g.restore()
        }
        const fs = Math.min(rh * 0.3, c.u * 40)
        text(c, (now ? 'NOW' : i < hi ? 'DONE' : 'NEXT') + ' · ' + String(i + 1 + (d.start ?? 0)).padStart(2, '0'), b.x + c.u * 4, y + rh * 0.3, fs * 0.62, { family: MONO, weight: 600, color: now ? c.th.accent : c.th.ink2, alpha: k })
        if (i < hi) check(c.g, b.x + c.u * 4, y + rh * 0.52, fs * 0.8, c.th.ok, lw(c), k)
        text(c, it, b.x + c.u * 4 + (i < hi ? fs * 1.1 : 0), y + rh * 0.68, fs, { weight: now ? 900 : 700, alpha: k, maxW: b.w - fs * 1.3, color: i > hi ? c.th.ink2 : c.th.ink })
      })
    }
  },
  {
    id: 'd02', name: '目录进度条（章节页签）', sample: { title: '本期目录', items: ['开场', '离群值', '为什么有效', '千篇一律', '局部最大值', '怎么做'], hi: 2 },
    draw: (c) => {
      const { b, d } = c
      const n = Math.max(2, Math.min(8, d.items.length))
      const hi = d.hi ?? 0
      const tabW = b.w / n
      const y = cy(b)
      const h = Math.min(b.h * 0.5, c.u * 60)
      c.g.save()
      c.g.fillStyle = mix(c.th.paper, '#FFFFFF', 0.5)
      rrPath(c.g, { x: b.x, y: y - h / 2, w: b.w, h }, h * 0.3)
      c.g.fill()
      const k = easeInOut(prog(c.t, 0.2, 0.6))
      const at = lerp(0, hi, k)
      c.g.fillStyle = c.th.soft
      rrPath(c.g, { x: b.x + at * tabW, y: y - h / 2, w: tabW, h }, h * 0.3)
      c.g.fill()
      c.g.restore()
      d.items.slice(0, n).forEach((it, i) => {
        text(c, it, b.x + (i + 0.5) * tabW, y, h * 0.42, { align: 'center', weight: i === hi ? 900 : 500, color: i === hi ? c.th.accent : i < hi ? c.th.ink : c.th.mute, maxW: tabW * 0.9, alpha: prog(c.t, i * 0.06, 0.3) })
        if (i === hi) underline(c.g, b.x + (i + 0.2) * tabW, b.x + (i + 0.8) * tabW, y + h * 0.42, c.th.accent, lw(c), prog(c.t, 0.7, 0.3), c.seed)
      })
    }
  },
  {
    id: 'd03', name: '柱状图（逐根长出来）', sample: { title: '每条视频的播放量', items: ['1月=1.0', '2月=1.2', '3月=0.9', '4月=10', '5月=1.1'], hi: 3, note: '单位：万' },
    draw: (c) => {
      const { b, d } = c
      const n = Math.max(1, Math.min(8, d.items.length))
      const vals = d.items.map((s) => num(kv(s)[1]))
      const max = Math.max(1e-6, ...vals)
      const base = b.y + b.h * 0.84
      const top = b.y + b.h * 0.1
      const bw = (b.w / n) * 0.56
      pencil(c.g, [[b.x, base], [b.x + b.w * prog(c.t, 0, 0.3), base]], c.th.ink, lw(c), 1)
      d.items.slice(0, n).forEach((s, i) => {
        const [name, v] = kv(s)
        const k = easeBack(prog(c.t, 0.2 + i * 0.12, 0.5), 1.2)
        const x = b.x + (i + 0.5) * (b.w / n) - bw / 2
        const h = ((base - top) * num(v)) / max
        const hl = i === d.hi
        c.g.save()
        c.g.fillStyle = hl ? c.th.accent : mix(c.th.accent, '#FFFFFF', 0.62)
        const hb = 1
        rrPath(c.g, { x, y: base - h * k * hb, w: bw, h: h * k * hb }, c.u * 8)
        c.g.fill()
        c.g.restore()
        text(c, name, x + bw / 2, base + b.h * 0.08, Math.min(b.h * 0.07, c.u * 30), { align: 'center', color: c.th.ink2, weight: 500, maxW: b.w / n })
        text(c, v, x + bw / 2, base - h * k - b.h * 0.05, Math.min(b.h * 0.07, c.u * 30), { align: 'center', family: MONO, weight: 600, alpha: prog(c.t, 0.5 + i * 0.12, 0.3), color: hl ? c.th.accent : c.th.ink2 })
        if (hl) {
          const lp = loop(c.t, 1.1, 3.2)
          scribbleCircle(c.g, x + bw / 2, base - h - b.h * 0.05, bw * 0.9, b.h * 0.07, c.th.accent, lw(c), lp < 0 ? 0 : c.t < 4.3 ? prog(c.t, 1.1, 0.5) : clamp01(lp / 0.18), c.seed + Math.floor(lp >= 0 ? (c.t - 1.1) / 3.2 : 0))
        }
      })
      if (d.note) text(c, d.note, b.x + b.w, b.y + b.h * 0.02, Math.min(b.h * 0.06, c.u * 26), { align: 'right', color: c.th.mute, family: HAND, weight: 400 })
    }
  },
  {
    id: 'd04', name: '折线图（线一笔画出）', sample: { title: '平均播放量', items: ['1.0', '1.1', '1.3', '1.6', '2.2', '3.0'], note: '用了离群值之后' },
    draw: (c) => {
      const { b, d } = c
      const vals = d.items.map(num)
      const max = Math.max(1e-6, ...vals),
        min = Math.min(0, ...vals)
      const pts: Pt[] = vals.map((v, i) => [b.x + (b.w * i) / Math.max(1, vals.length - 1), b.y + b.h * 0.88 - ((v - min) / (max - min || 1)) * b.h * 0.72])
      for (let i = 0; i < 4; i += 1) pencil(c.g, [[b.x, b.y + b.h * (0.16 + i * 0.24)], [b.x + b.w, b.y + b.h * (0.16 + i * 0.24)]], c.th.mute, c.u * 1, 0.5 + 0.5 * prog(c.t, 0, 0.3), 0.35)
      const k = easeInOut(prog(c.t, 0.2, 1))
      const dense: Pt[] = []
      for (let i = 0; i < pts.length - 1; i += 1) for (let j = 0; j < 12; j += 1) dense.push([lerp(pts[i]![0], pts[i + 1]![0], j / 12), lerp(pts[i]![1], pts[i + 1]![1], j / 12)])
      dense.push(pts[pts.length - 1]!)
      pencil(c.g, dense, c.th.accent, lw(c, 1.6), k)
      pts.forEach((p, i) => {
        if (i / Math.max(1, pts.length - 1) > k + 0.01) return
        c.g.fillStyle = c.th.card
        c.g.beginPath()
        c.g.arc(p[0], p[1], c.u * 8, 0, Math.PI * 2)
        c.g.fill()
        c.g.strokeStyle = c.th.accent
        c.g.lineWidth = lw(c)
        c.g.stroke()
      })
      const run = loop(c.t, 1.3, 3)
      if (run >= 0 && dense.length > 1) {
        const q = dense[Math.min(dense.length - 1, Math.floor(easeInOut(run) * (dense.length - 1)))]!
        c.g.save()
        c.g.fillStyle = c.th.accent
        c.g.globalAlpha *= 0.35
        c.g.beginPath()
        c.g.arc(q[0], q[1], c.u * 20, 0, Math.PI * 2)
        c.g.fill()
        c.g.globalAlpha /= 0.35
        c.g.beginPath()
        c.g.arc(q[0], q[1], c.u * 9, 0, Math.PI * 2)
        c.g.fill()
        c.g.restore()
      }
      const last = pts[pts.length - 1]!
      if (d.note) text(c, d.note, last[0] - c.u * 10, last[1] - c.u * 40, Math.min(b.h * 0.08, c.u * 34), { align: 'right', family: HAND, weight: 400, color: c.th.accent, alpha: prog(c.t, 1.2, 0.3) })
    }
  },
  {
    id: 'd05', name: '环形占比', sample: { title: '流量从哪来', items: ['推荐=72', '搜索=18', '关注=10'] },
    draw: (c) => {
      const { b, d } = c
      const r = Math.min(b.h * 0.42, b.w * 0.26)
      const ox = b.x + r + b.w * 0.04,
        oy = cy(b)
      const vals = d.items.map((s) => num(kv(s)[1]))
      const sum = vals.reduce((a, v) => a + v, 0) || 1
      let a0 = -Math.PI / 2
      const k = easeInOut(prog(c.t, 0.15, 0.9))
      vals.forEach((v, i) => {
        const a1 = a0 + (v / sum) * Math.PI * 2 * k
        c.g.strokeStyle = i === 0 ? c.th.accent : mix(c.th.accent, '#FFFFFF', 0.35 + i * 0.22)
        c.g.lineWidth = r * 0.34
        c.g.beginPath()
        c.g.arc(ox, oy, r * 0.8, a0, a1)
        c.g.stroke()
        a0 = a0 + (v / sum) * Math.PI * 2 * k
        const [name, val] = kv(d.items[i]!)
        const ly = b.y + b.h * (0.25 + i * 0.22)
        const lx = ox + r + b.w * 0.08
        c.g.fillStyle = i === 0 ? c.th.accent : mix(c.th.accent, '#FFFFFF', 0.35 + i * 0.22)
        c.g.fillRect(lx, ly - c.u * 9, c.u * 18, c.u * 18)
        text(c, name, lx + c.u * 30, ly, Math.min(b.h * 0.09, c.u * 36), { maxW: b.w * 0.28, alpha: prog(c.t, 0.3 + i * 0.15, 0.3) })
        text(c, val + '%', b.x + b.w, ly, Math.min(b.h * 0.09, c.u * 36), { align: 'right', family: MONO, weight: 600, color: c.th.ink2, alpha: prog(c.t, 0.3 + i * 0.15, 0.3) })
      })
      text(c, kv(d.items[0] ?? '')[1] + '%', ox, oy, r * 0.42, { align: 'center', family: MONO, weight: 600, color: c.th.ink })
    }
  },
  {
    id: 'd06', name: '大数字滚动', sample: { title: '离群值的门槛', items: ['10'], a: '×', note: '远超这个账号的平均播放' },
    draw: (c) => {
      const { b, d } = c
      const target = num(d.items[0] ?? '0')
      const k = easeOut(prog(c.t, 0.1, 1.1))
      const dec = (d.items[0] ?? '').includes('.') ? 1 : 0
      const s = (target * k).toFixed(dec) + (d.a ?? '')
      const fs = fitSize(c.g, s, b.w * 0.9, b.h * 0.56, 600, MONO)
      text(c, s, cx(b), b.y + b.h * 0.42, fs, { align: 'center', family: MONO, weight: 600, color: c.th.accent })
      const ul = loop(c.t, 0.9, 4)
      underline(c.g, cx(b) - b.w * 0.3, cx(b) + b.w * 0.3, b.y + b.h * 0.72, c.th.ink, lw(c), c.t < 4.9 ? prog(c.t, 0.9, 0.4) : clamp01(ul / 0.12), c.seed)
      text(c, d.note ?? '', cx(b), b.y + b.h * 0.86, Math.min(b.h * 0.1, c.u * 40), { align: 'center', maxW: b.w * 0.95, weight: 700, alpha: prog(c.t, 1, 0.3) })
    }
  },
  {
    id: 'd07', name: '左右对比（✗ 误区 · ✓ 做法）', sample: { title: '同样用离群值', a: '只抄格式', b: '先有观点再包装', items: ['标题眼熟', '封面套模板', '没人记得你', '内容真诚', '包装借力', '有辨识度'] },
    draw: (c) => {
      const { b, d } = c
      const gap = b.w * 0.05
      const w = (b.w - gap) / 2
      const L = { x: b.x, y: b.y, w, h: b.h },
        R = { x: b.x + w + gap, y: b.y, w, h: b.h }
        ;[L, R].forEach((bx, s) => {
          const k = prog(c.t, 0.1 + s * 0.35, 0.4)
          c.g.save()
          c.g.globalAlpha *= k
          drawCard(c.g, bx, c.th, { r: c.u * 16, shadow: 0.4, sketch: 0.9, lineW: c.u * 1.8, seed: c.seed + s, fill: s ? c.th.soft : mix(c.th.paper, '#FFFFFF', 0.55) })
          c.g.restore()
          const fs = Math.min(bx.h * 0.11, c.u * 44)
          if (s) check(c.g, bx.x + fs * 0.6, bx.y + fs * 0.55, fs * 0.9, c.th.ok, lw(c), k)
          else cross(c.g, bx.x + fs * 0.65, bx.y + fs * 0.6, fs * 0.75, c.th.no, lw(c), k)
          text(c, (s ? d.b : d.a) ?? '', bx.x + fs * 1.9, bx.y + fs * 1.05, fs, { weight: 900, maxW: bx.w - fs * 2.3, alpha: k, color: s ? c.th.accent : c.th.ink })
          const its = d.items.slice(s * 3, s * 3 + 3)
          its.forEach((it, i) => text(c, '· ' + it, bx.x + fs * 0.7, bx.y + bx.h * (0.45 + i * 0.18), fs * 0.8, { weight: 500, color: c.th.ink2, maxW: bx.w - fs * 1.2, alpha: prog(c.t, 0.4 + s * 0.35 + i * 0.12, 0.3) }))
        })
      text(c, 'VS', cx(b), cy(b), Math.min(gap * 0.9, c.u * 40), { align: 'center', weight: 900, color: c.th.ink2 })
    }
  },
  {
    id: 'd08', name: '步骤流程（编号 + 箭头）', sample: { title: '拆解一条离群视频', items: ['主题', '标题结构', '封面格式', '切入角度'] },
    draw: (c) => {
      const { b, d } = c
      const n = Math.max(2, Math.min(5, d.items.length))
      const vertical = b.h > b.w * 0.9
      d.items.slice(0, n).forEach((it, i) => {
        const k = easeBack(prog(c.t, 0.15 + i * 0.2, 0.4), 1.4)
        const cell = vertical ? { x: b.x, y: b.y + (b.h * i) / n, w: b.w, h: b.h / n } : { x: b.x + (b.w * i) / n, y: b.y, w: b.w / n, h: b.h }
        const r = Math.min(cell.w, cell.h) * (vertical ? 0.3 : 0.2)
        const ox = vertical ? cell.x + r * 1.1 : cx(cell),
          oy = vertical ? cy(cell) : cell.y + cell.h * 0.36
        c.g.save()
        c.g.globalAlpha *= clamp01(k * 2)
        c.g.fillStyle = i === n - 1 ? c.th.accent : c.th.soft
        c.g.beginPath()
        c.g.arc(ox, oy, r, 0, Math.PI * 2)
        c.g.fill()
        c.g.restore()
        scribbleCircle(c.g, ox, oy, r, r, c.th.line, lw(c, 0.8), k, c.seed + i)
        const walk = c.t > 0.3 + n * 0.2 + 0.5 ? Math.floor((c.t - (0.8 + n * 0.2)) / 1.1) % n : -1
        if (walk === i) scribbleCircle(c.g, ox, oy, r * 1.28, r * 1.28, c.th.accent, lw(c, 1.1), clamp01(((c.t - (0.8 + n * 0.2)) % 1.1) / 0.35), c.seed + i + 40)
        text(c, String(i + 1), ox, oy, r * 0.9, { align: 'center', family: MONO, weight: 600, color: i === n - 1 ? c.th.card : c.th.accent, alpha: k })
        if (vertical) text(c, it, ox + r * 1.5, oy, Math.min(cell.h * 0.32, c.u * 44), { weight: 800, maxW: cell.w - r * 3, alpha: k })
        else text(c, it, ox, cell.y + cell.h * 0.78, Math.min(cell.h * 0.13, c.u * 40), { align: 'center', weight: 800, maxW: cell.w * 0.9, alpha: k })
        if (i < n - 1) {
          const ak = prog(c.t, 0.35 + i * 0.2, 0.3)
          if (vertical) handArrow(c.g, ox, oy + r * 1.1, ox, oy + b.h / n - r * 1.1, c.th.ink2, lw(c, 0.8), ak, 0.1, c.seed + i)
          else handArrow(c.g, ox + r * 1.2, oy, ox + b.w / n - r * 1.2, oy, c.th.ink2, lw(c, 0.8), ak, 0.15, c.seed + i)
        }
      })
    }
  },
  {
    id: 'd09', name: '时间轴', sample: { title: '抖音策略的三个阶段', items: ['早期=小技巧', '竞争期=操作手册', '如今=离群值理论'] },
    draw: (c) => {
      const { b, d } = c
      const n = Math.max(2, Math.min(6, d.items.length))
      const y = b.y + b.h * 0.42
      pencil(c.g, [[b.x, y], [b.x + b.w * easeInOut(prog(c.t, 0, 0.8)), y]], c.th.ink, lw(c), 1)
      const tr = loop(c.t, 1.2 + n * 0.22, 2.6)
      if (tr >= 0) {
        c.g.save()
        c.g.fillStyle = c.th.accent
        c.g.beginPath()
        c.g.arc(b.x + b.w * easeInOut(tr), y, c.u * 6, 0, Math.PI * 2)
        c.g.fill()
        c.g.restore()
      }
      d.items.slice(0, n).forEach((s, i) => {
        const [when, what] = kv(s)
        const x = b.x + (b.w * (i + 0.5)) / n
        const k = prog(c.t, 0.25 + i * 0.22, 0.3)
        c.g.save()
        c.g.globalAlpha *= k
        c.g.fillStyle = i === n - 1 ? c.th.accent : c.th.card
        c.g.strokeStyle = c.th.accent
        c.g.lineWidth = lw(c)
        c.g.beginPath()
        c.g.arc(x, y, c.u * 12, 0, Math.PI * 2)
        c.g.fill()
        c.g.stroke()
        c.g.restore()
        text(c, when, x, y - b.h * 0.18, Math.min(b.h * 0.1, c.u * 34), { align: 'center', family: MONO, weight: 600, color: c.th.accent, alpha: k, maxW: b.w / n })
        text(c, what, x, y + b.h * 0.22, Math.min(b.h * 0.11, c.u * 38), { align: 'center', weight: 800, alpha: k, maxW: (b.w / n) * 0.94 })
      })
    }
  },
  {
    id: 'd10', name: '漏斗', sample: { title: '一条视频的流量漏斗', items: ['曝光=100%', '点击=12%', '看完=4%', '关注=0.5%'] },
    draw: (c) => {
      const { b, d } = c
      const n = Math.max(2, Math.min(5, d.items.length))
      const h = b.h / n
      d.items.slice(0, n).forEach((s, i) => {
        const [name, v] = kv(s)
        const k = easeOut(prog(c.t, 0.1 + i * 0.18, 0.4))
        const w0 = b.w * 0.62 * (1 - (i / n) * 0.7),
          w1 = b.w * 0.62 * (1 - ((i + 1) / n) * 0.7)
        const x = b.x + b.w * 0.32
        const y = b.y + i * h
        c.g.save()
        c.g.globalAlpha *= k
        c.g.fillStyle = mix(c.th.accent, '#FFFFFF', 0.15 + i * 0.18)
        c.g.beginPath()
        c.g.moveTo(x + (b.w * 0.62 - w0) / 2, y + 2)
        c.g.lineTo(x + (b.w * 0.62 + w0) / 2, y + 2)
        c.g.lineTo(x + (b.w * 0.62 + w1) / 2, y + h - 2)
        c.g.lineTo(x + (b.w * 0.62 - w1) / 2, y + h - 2)
        c.g.closePath()
        c.g.fill()
        c.g.restore()
        text(c, name, b.x, y + h / 2, Math.min(h * 0.34, c.u * 40), { weight: 800, maxW: b.w * 0.28, alpha: k })
        text(c, v, x + b.w * 0.31, y + h / 2, Math.min(h * 0.32, c.u * 36), { align: 'center', family: MONO, weight: 600, color: i < 2 ? c.th.card : c.th.ink, alpha: k })
      })
    }
  },
  {
    id: 'd11', name: '排行榜', sample: { title: '最常被复制的元素', items: ['标题结构=92', '封面格式=85', '切入角度=61', '主题=44'] },
    draw: (c) => {
      const { b, d } = c
      const n = Math.max(1, Math.min(6, d.items.length))
      const rh = b.h / n
      const vals = d.items.map((s) => num(kv(s)[1]))
      const max = Math.max(1e-6, ...vals)
      d.items.slice(0, n).forEach((s, i) => {
        const [name, v] = kv(s)
        const y = b.y + i * rh
        const k = prog(c.t, 0.15 + i * 0.15, 0.6)
        text(c, String(i + 1), b.x + rh * 0.3, y + rh * 0.55, rh * 0.5, { align: 'center', family: MONO, weight: 600, color: i === 0 ? c.th.accent : c.th.mute })
        hbar(c, b.x + rh * 0.8, y + rh * 0.66, b.w - rh * 0.8, Math.min(rh * 0.2, c.u * 22), num(v) / max, k, i === 0 ? c.th.accent : mix(c.th.accent, '#FFFFFF', 0.55), name, v)
      })
    }
  },
  {
    id: 'd12', name: '金句卡（引号 + 手写署名）', sample: { title: '', items: ['试图把风险降到最低，**本身就有风险**。'], note: '— 本期观点' },
    draw: (c) => {
      const { b, d } = c
      const q = d.items[0] ?? ''
      const fs0 = Math.min(b.h * 0.2, c.u * 70)
      setFont(c.g, fs0, 900, c.family)
      const lines = wrapText(c.g, q, b.w * 0.86, 3)
      const fs = fs0
      text(c, '“', b.x, b.y + fs * 0.9, fs * 2.2, { family: SANS, weight: 900, color: c.th.accent })
      let open = false
      lines.forEach((ln, i) => {
        const y = b.y + b.h * 0.3 + i * fs * 1.35
        const k = prog(c.t, 0.2 + i * 0.3, 0.5)
        // 行里的 ** 段落沿用原文（wrapText 去掉了 ** ，这里按原文找重点词）
        const keys = q.split('**').filter((_, j) => j % 2 === 1)
        setFont(c.g, fs, 900, c.family)
        for (const key of keys) {
          const at = ln.indexOf(key)
          if (at < 0) continue
          const x0 = b.x + b.w * 0.07 + c.g.measureText(ln.slice(0, at)).width
          marker(c.g, x0, y - fs * 0.1, c.g.measureText(key).width, fs * 0.6, c.th.accent, prog(c.t, 0.6 + i * 0.3, 0.5), c.seed, 0.35)
        }
        text(c, typed(ln, k), b.x + b.w * 0.07, y, fs, { weight: 900 })
        void open
      })
      text(c, d.note ?? '', b.x + b.w * 0.93, b.y + b.h * 0.9, fs * 0.6, { align: 'right', family: HAND, weight: 400, color: c.th.ink2, alpha: prog(c.t, 1.2, 0.4) })
      open = false
    }
  },
  {
    id: 'd13', name: '名词解释（词条卡）', sample: { title: '', a: '离群值', b: 'Outlier', note: '播放表现远远超过这个账号平均水平的那条视频。' },
    draw: (c) => {
      const { b, d } = c
      const fs = Math.min(b.h * 0.24, c.u * 92)
      text(c, d.a ?? '', b.x, b.y + fs * 0.75, fs, { weight: 900, maxW: b.w * 0.7 })
      setFont(c.g, fs, 900, c.family)
      const w = Math.min(b.w * 0.7, c.g.measureText(d.a ?? '').width)
      marker(c.g, b.x - fs * 0.05, b.y + fs * 0.75, w + fs * 0.1, fs * 0.38, c.th.accent, prog(c.t, 0.3, 0.5), c.seed, 0.3)
      text(c, d.b ?? '', b.x + w + fs * 0.3, b.y + fs * 0.85, fs * 0.42, { family: HAND, weight: 400, color: c.th.ink2 })
      pencil(c.g, [[b.x, b.y + fs * 1.5], [b.x + b.w * prog(c.t, 0.2, 0.5), b.y + fs * 1.5]], c.th.mute, c.u * 1.6, 1)
      c.g.save()
      setFont(c.g, fs * 0.5, 500, c.family)
      const lines = wrapText(c.g, d.note ?? '', b.w, 4)
      c.g.restore()
      lines.forEach((ln, i) => text(c, typed(ln, prog(c.t, 0.5 + i * 0.35, 0.5)), b.x, b.y + fs * 2.2 + i * fs * 0.78, fs * 0.5, { weight: 500, color: c.th.ink2 }))
    }
  },
  {
    id: 'd14', name: '优缺点两栏', sample: { title: '离群值理论', items: ['✓ 降低每次上传的风险', '✓ 平均播放更稳', '✗ 内容越来越像', '✗ 养不出自己的直觉'] },
    draw: (c) => {
      const { b, d } = c
      const pros = d.items.filter((s) => !s.startsWith('✗')).map((s) => s.replace(/^✓\s*/, ''))
      const cons = d.items.filter((s) => s.startsWith('✗')).map((s) => s.replace(/^✗\s*/, ''))
        ;[pros, cons].forEach((list, s) => {
          const x = b.x + (b.w / 2) * s + (s ? b.w * 0.03 : 0)
          const w = b.w / 2 - b.w * 0.03
          const fs = Math.min(b.h * 0.1, c.u * 40)
          text(c, s ? '风险' : '好处', x, b.y + fs * 0.7, fs * 1.1, { weight: 900, color: s ? c.th.no : c.th.ok })
          list.slice(0, 4).forEach((it, i) => {
            const y = b.y + b.h * (0.32 + i * 0.18)
            const k = prog(c.t, 0.2 + s * 0.4 + i * 0.14, 0.3)
            if (s) cross(c.g, x, y - fs * 0.35, fs * 0.65, c.th.no, lw(c), k)
            else check(c.g, x, y - fs * 0.4, fs * 0.8, c.th.ok, lw(c), k)
            text(c, it, x + fs * 1.1, y, fs, { weight: 700, maxW: w - fs * 1.2, alpha: k })
          })
        })
      pencil(c.g, [[cx(b), b.y + b.h * 0.05], [cx(b), b.y + b.h * 0.05 + b.h * 0.9 * prog(c.t, 0.1, 0.5)]], c.th.mute, c.u * 1.6, 1)
    }
  },
  {
    id: 'd15', name: '循环图（箭头绕一圈）', sample: { title: '越优化越像', items: ['找爆款', '拆结构', '套到自己领域', '大家都一样'] },
    draw: (c) => {
      const { b, d } = c
      const n = Math.max(3, Math.min(6, d.items.length))
      const ox = cx(b),
        oy = cy(b)
      const rx = b.w * 0.34,
        ry = b.h * 0.36
      const spin = c.t * 0.08
      for (let i = 0; i < n; i += 1) {
        const a0 = -Math.PI / 2 + (i / n) * Math.PI * 2 + spin,
          a1 = a0 + (Math.PI * 2) / n
        const k = prog(c.t, 0.2 + i * 0.2, 0.4)
        const pts: Pt[] = []
        for (let j = 0; j <= 16; j += 1) {
          const a = lerp(a0 + 0.35, a1 - 0.35, j / 16)
          pts.push([ox + Math.cos(a) * rx, oy + Math.sin(a) * ry])
        }
        const e = pts[pts.length - 1]!,
          s0 = pts[0]!
        handArrow(c.g, s0[0], s0[1], e[0], e[1], c.th.accent, lw(c), k, 0.18, c.seed + i)
        const ax = ox + Math.cos(a0) * rx,
          ay = oy + Math.sin(a0) * ry
        const fs = Math.min(b.h * 0.09, c.u * 38)
        c.g.save()
        c.g.globalAlpha *= clamp01(k * 2)
        setFont(c.g, fs, 800, c.family)
        const tw = c.g.measureText(d.items[i] ?? '').width
        drawCard(c.g, { x: ax - tw / 2 - fs * 0.5, y: ay - fs * 0.85, w: tw + fs, h: fs * 1.7 }, c.th, { r: fs * 0.5, shadow: 0.6, sketch: 1, lineW: c.u * 1.6, seed: c.seed + i })
        c.g.restore()
        text(c, d.items[i] ?? '', ax, ay, fs, { align: 'center', weight: 800, alpha: clamp01(k * 2) })
      }
    }
  },
  {
    id: 'd16', name: '维恩图（交集）', sample: { title: '好视频在哪', a: '你真心想说的', b: '观众想看的', note: '甜区' },
    draw: (c) => {
      const { b, d } = c
      const r = Math.min(b.h * 0.42, b.w * 0.26)
      const k = easeOut(prog(c.t, 0.1, 0.8))
      const off = r * 0.62 * k + r * 0.4
        ;[-1, 1].forEach((s, i) => {
          c.g.save()
          c.g.globalAlpha *= 0.4
          c.g.fillStyle = i ? c.th.accent : mix(c.th.accent, '#FFFFFF', 0.5)
          c.g.beginPath()
          c.g.arc(cx(b) + s * off * 0.5, cy(b), r, 0, Math.PI * 2)
          c.g.fill()
          c.g.restore()
          scribbleCircle(c.g, cx(b) + s * off * 0.5, cy(b), r, r, c.th.line, lw(c, 0.8), prog(c.t, 0.1 + i * 0.2, 0.6), c.seed + i)
          text(c, (i ? d.b : d.a) ?? '', cx(b) + s * (off * 0.5 + r * 0.42), cy(b), Math.min(r * 0.2, c.u * 36), { align: 'center', weight: 800, maxW: r * 0.9 })
        })
      text(c, d.note ?? '', cx(b), cy(b), Math.min(r * 0.24, c.u * 40), { align: 'center', weight: 900, family: HAND, color: c.th.ink, alpha: prog(c.t, 0.9, 0.3) })
    }
  },
  {
    id: 'd17', name: '四象限', sample: { title: '点子怎么选', a: '被验证过', b: '你真心想做', items: ['安全但空洞', '最好的方向', '别碰', '实验区'] },
    draw: (c) => {
      const { b, d } = c
      const k = prog(c.t, 0.1, 0.5)
      handArrow(c.g, b.x + b.w * 0.08, cy(b), b.x + b.w * 0.08 + b.w * 0.88, cy(b), c.th.ink, lw(c), k, 0)
      handArrow(c.g, cx(b), b.y + b.h * 0.96, cx(b), b.y + b.h * 0.04, c.th.ink, lw(c), k, 0)
      text(c, d.a ?? '', cx(b) + c.u * 10, b.y + b.h * 0.05, Math.min(b.h * 0.06, c.u * 28), { family: HAND, weight: 400, color: c.th.ink2 })
      text(c, d.b ?? '', b.x + b.w * 0.96, cy(b) - c.u * 18, Math.min(b.h * 0.06, c.u * 28), { family: HAND, weight: 400, color: c.th.ink2, align: 'right' })
      const q: Array<[number, number]> = [[0.29, 0.28], [0.72, 0.28], [0.29, 0.73], [0.72, 0.73]]
      q.forEach(([fx, fy], i) => {
        const kk = easeBack(prog(c.t, 0.4 + i * 0.15, 0.4), 1.4)
        const fs = Math.min(b.h * 0.08, c.u * 34)
        c.g.save()
        c.g.globalAlpha *= clamp01(kk * 2)
        setFont(c.g, fs, 800, c.family)
        const tw = c.g.measureText(d.items[i] ?? '').width
        const bb = { x: b.x + b.w * fx - tw / 2 - fs * 0.5, y: b.y + b.h * fy - fs, w: tw + fs, h: fs * 2 }
        if (i === 1) {
          c.g.fillStyle = c.th.soft
          rrPath(c.g, bb, fs * 0.5)
          c.g.fill()
        }
        c.g.restore()
        text(c, d.items[i] ?? '', b.x + b.w * fx, b.y + b.h * fy, fs, { align: 'center', weight: 800, color: i === 1 ? c.th.accent : c.th.ink, alpha: clamp01(kk * 2) })
      })
      doodle(c.g, 'star', b.x + b.w * 0.88, b.y + b.h * 0.16, c.u * 34, c.th.accent, lw(c, 0.8), prog(c.t, 1.1, 0.4))
    }
  },
  {
    id: 'd18', name: '素材图卡（图 + 页码 + 条目）', sample: { title: '纸片立体书', a: 'Case Study', b: '03 / 03', items: ['儿童绘本', '剧情短片', '纸片立体 翻开像一本书'] },
    draw: (c) => {
      const { b, d } = c
      const head = Math.min(b.h * 0.1, c.u * 44)
      text(c, d.a ?? '', b.x + head * 0.4, b.y + head * 0.7, head * 0.62, { weight: 900, color: c.th.accent, family: SANS, maxW: b.w * 0.6 })
      text(c, d.b ?? '', b.x + b.w - head * 0.4, b.y + head * 0.7, head * 0.62, { weight: 600, family: MONO, color: c.th.accent, align: 'right' })
      const n = Math.min(3, d.items.length)
      const imgH = b.h - head * 1.6 - n * head * 1.25
      const ib = { x: b.x + head * 0.4, y: b.y + head * 1.4, w: b.w - head * 0.8, h: Math.max(head, imgH) }
      const pic = c.pics[0]
      const k = easeOut(prog(c.t, 0.15, 0.5))
      c.g.save()
      rrPath(c.g, ib, c.u * 14)
      c.g.clip()
      if (pic) {
        const s = Math.max(ib.w / pic.iw, ib.h / pic.ih) * (1.06 - 0.04 * clamp01(c.t / 6))
        const w = pic.iw * s,
          h = pic.ih * s
        c.g.globalAlpha *= k
        c.g.drawImage(pic.img, ib.x + (ib.w - w) / 2, ib.y + (ib.h - h) / 2, w, h)
      } else {
        c.g.fillStyle = c.th.soft
        c.g.fillRect(ib.x, ib.y, ib.w, ib.h)
        skIcon(c.g, 'mountain', cx(ib), cy(ib), Math.min(ib.w, ib.h) * 0.4, c.th, c.u)
      }
      c.g.restore()
      d.items.slice(0, n).forEach((it, i) => text(c, it, b.x + head * 0.4, ib.y + ib.h + head * (0.9 + i * 1.25), head * 0.78, { weight: 500, color: c.th.ink2, maxW: b.w - head, alpha: prog(c.t, 0.4 + i * 0.15, 0.3) }))
    }
  },
  {
    id: 'd19', name: '搜索框（打字 + 联想词）', sample: { title: '大家都在搜', a: '怎么做出爆款', items: ['爆款标题公式', '封面怎么做', '涨粉技巧', '离群值是什么'] },
    draw: (c) => {
      const { b, d } = c
      const h = Math.min(b.h * 0.2, c.u * 80)
      const bar = { x: b.x, y: b.y + b.h * 0.05, w: b.w, h }
      drawCard(c.g, bar, c.th, { r: h / 2, shadow: 0.6, sketch: 1, lineW: c.u * 2, seed: c.seed })
      scribbleCircle(c.g, bar.x + h * 0.5, bar.y + h * 0.46, h * 0.18, h * 0.18, c.th.ink2, lw(c, 0.8), 1, c.seed)
      pencil(c.g, [[bar.x + h * 0.62, bar.y + h * 0.6], [bar.x + h * 0.74, bar.y + h * 0.74]], c.th.ink2, lw(c, 0.8))
      const q = typed(d.a ?? '', prog(c.t, 0.2, 0.9))
      const tw = text(c, q, bar.x + h * 0.95, bar.y + h / 2, h * 0.42, { weight: 700 })
      if (Math.floor(c.t * 2.4) % 2 === 0) c.g.fillRect(bar.x + h * 0.95 + tw + c.u * 3, bar.y + h * 0.28, c.u * 3, h * 0.44)
      d.items.slice(0, 5).forEach((it, i) => {
        const y = bar.y + h * 1.45 + i * h * 0.78
        if (y > b.y + b.h - h * 0.3) return
        const k = prog(c.t, 1.1 + i * 0.12, 0.3)
        text(c, it, bar.x + h * 0.95, y, h * 0.36, { weight: 500, color: c.th.ink2, alpha: k, maxW: b.w - h * 1.2 })
        if (i === d.hi) marker(c.g, bar.x + h * 0.9, y - h * 0.08, b.w * 0.5, h * 0.3, c.th.accent, k, c.seed + i, 0.3)
      })
    }
  },
  {
    id: 'd20', name: '评论气泡（一条条冒出来）', sample: { title: '评论区', items: ['又是这个结构…=小林', '感觉每条都看过=阿梦', '这期不一样！=Jo'] },
    draw: (c) => {
      const { b, d } = c
      const n = Math.max(1, Math.min(4, d.items.length))
      const rh = b.h / n
      d.items.slice(0, n).forEach((s, i) => {
        const [msg, who] = kv(s)
        const k = easeBack(prog(c.t, 0.2 + i * 0.35, 0.4), 1.5)
        const right = i % 2 === 1
        const fs = Math.min(rh * 0.28, c.u * 38)
        c.g.save()
        setFont(c.g, fs, 700, c.family)
        const tw = Math.min(b.w * 0.7, c.g.measureText(msg).width)
        c.g.restore()
        const bw = tw + fs * 1.4,
          bh = fs * 2
        const x = right ? b.x + b.w - bw - rh * 0.55 : b.x + rh * 0.55
        const y = b.y + i * rh + (rh - bh) / 2
        c.g.save()
        c.g.globalAlpha *= clamp01(k * 2)
        c.g.translate((right ? 1 : -1) * (1 - k) * c.u * 40, 0)
        drawCard(c.g, { x, y, w: bw, h: bh }, c.th, { r: bh * 0.45, shadow: 0.5, sketch: 1, lineW: c.u * 1.6, seed: c.seed + i, fill: right ? c.th.soft : undefined })
        text(c, msg, x + fs * 0.7, y + bh / 2, fs, { weight: 700, maxW: tw })
        c.g.fillStyle = mix(c.th.accent, '#FFFFFF', 0.3 + i * 0.2)
        c.g.beginPath()
        c.g.arc(right ? x + bw + rh * 0.3 : x - rh * 0.3, y + bh / 2, rh * 0.2, 0, Math.PI * 2)
        c.g.fill()
        c.g.restore()
        text(c, who, right ? x + bw + rh * 0.3 : x - rh * 0.3, y + bh / 2 + rh * 0.34, fs * 0.6, { align: 'center', color: c.th.mute, weight: 500, alpha: clamp01(k) })
      })
    }
  },
  {
    id: 'd21', name: '公式（A ＋ B ＝ C）', sample: { title: '更好的用法', items: ['真诚的点子', '离群值包装', '你的爆款'] },
    draw: (c) => {
      const { b, d } = c
      const n = Math.max(2, Math.min(4, d.items.length))
      const w = b.w / (n * 1.25)
      d.items.slice(0, n).forEach((it, i) => {
        const x = b.x + i * w * 1.25 + (i ? w * 0.25 * 0 : 0)
        const box = { x, y: cy(b) - b.h * 0.26, w, h: b.h * 0.52 }
        const k = easeBack(prog(c.t, 0.15 + i * 0.25, 0.4), 1.4)
        c.g.save()
        c.g.globalAlpha *= clamp01(k * 2)
        drawCard(c.g, box, c.th, { r: c.u * 16, shadow: 0.7, sketch: 1, lineW: c.u * 1.8, seed: c.seed + i, fill: i === n - 1 ? c.th.soft : undefined })
        c.g.restore()
        c.g.save()
        setFont(c.g, Math.min(box.h * 0.2, c.u * 42), 900, c.family)
        const lines = wrapText(c.g, it, box.w * 0.84, 3)
        c.g.restore()
        lines.forEach((ln, j) => text(c, ln, cx(box), cy(box) + (j - (lines.length - 1) / 2) * Math.min(box.h * 0.26, c.u * 54), Math.min(box.h * 0.2, c.u * 42), { align: 'center', weight: 900, color: i === n - 1 ? c.th.accent : c.th.ink, alpha: clamp01(k * 2) }))
        if (i < n - 1) text(c, i === n - 2 ? '＝' : '＋', x + w * 1.125, cy(b), Math.min(w * 0.22, c.u * 60), { align: 'center', weight: 900, color: c.th.ink2, alpha: prog(c.t, 0.3 + i * 0.25, 0.3) })
      })
    }
  },
  {
    id: 'd22', name: '冰山（水面上 · 水面下）', sample: { title: '观众看到的只是一角', a: '播放量', items: ['直觉', '判断力', '辨识度', '自己的声音'] },
    draw: (c) => {
      const { b, d } = c
      const wy = b.y + b.h * 0.36
      const k = easeOut(prog(c.t, 0.1, 0.7))
      c.g.save()
      c.g.fillStyle = rgba(c.th.accent, 0.14)
      c.g.fillRect(b.x, wy, b.w, (b.y + b.h - wy) * k)
      c.g.restore()
      const wave: Pt[] = []
      for (let i = 0; i <= 40; i += 1) wave.push([b.x + (b.w * i) / 40, wy + Math.sin(i * 0.8 + c.t * 2) * c.u * 4])
      pencil(c.g, wave, c.th.accent, lw(c), k)
      const ox = cx(b)
      const top: Pt[] = [[ox - b.w * 0.12, wy], [ox - b.w * 0.03, b.y + b.h * 0.06], [ox + b.w * 0.05, b.y + b.h * 0.16], [ox + b.w * 0.13, wy]]
      const bot: Pt[] = [[ox - b.w * 0.12, wy], [ox - b.w * 0.3, b.y + b.h * 0.66], [ox - b.w * 0.08, b.y + b.h * 0.96], [ox + b.w * 0.26, b.y + b.h * 0.8], [ox + b.w * 0.13, wy]]
      c.g.save()
      c.g.fillStyle = c.th.card
      c.g.beginPath()
      top.forEach((p, i) => (i ? c.g.lineTo(p[0], p[1]) : c.g.moveTo(p[0], p[1])))
      c.g.fill()
      c.g.globalAlpha *= 0.7
      c.g.beginPath()
      bot.forEach((p, i) => (i ? c.g.lineTo(p[0], p[1]) : c.g.moveTo(p[0], p[1])))
      c.g.fill()
      c.g.restore()
      pencil(c.g, top, c.th.line, lw(c, 0.8), prog(c.t, 0.2, 0.4))
      pencil(c.g, bot, c.th.line, lw(c, 0.8), prog(c.t, 0.4, 0.6))
      text(c, d.a ?? '', ox, b.y + b.h * 0.25, Math.min(b.h * 0.07, c.u * 32), { align: 'center', weight: 900 })
      d.items.slice(0, 4).forEach((it, i) => text(c, it, ox + (i % 2 ? b.w * 0.06 : -b.w * 0.06), b.y + b.h * (0.5 + i * 0.11), Math.min(b.h * 0.065, c.u * 30), { align: 'center', weight: 700, color: c.th.ink2, alpha: prog(c.t, 0.8 + i * 0.15, 0.3) }))
    }
  },
  {
    id: 'd23', name: '天平（两边谁更重）', sample: { title: '大多数人的选择', a: '创作自由', b: '稳定播放', hi: 1 },
    draw: (c) => {
      const { b, d } = c
      const ox = cx(b),
        top = b.y + b.h * 0.22
      const tilt = easeInOut(prog(c.t, 0.5, 0.9)) * 0.16 * ((d.hi ?? 1) ? 1 : -1)
      const L = b.w * 0.34
      pencil(c.g, [[ox, top], [ox, b.y + b.h * 0.9]], c.th.ink, lw(c), prog(c.t, 0, 0.3))
      pencil(c.g, [[ox - b.w * 0.12, b.y + b.h * 0.9], [ox + b.w * 0.12, b.y + b.h * 0.9]], c.th.ink, lw(c), prog(c.t, 0, 0.3))
      const ex = Math.cos(tilt) * L,
        ey = Math.sin(tilt) * L
      pencil(c.g, [[ox - ex, top - ey], [ox + ex, top + ey]], c.th.ink, lw(c, 1.2), prog(c.t, 0.1, 0.3))
        ;[-1, 1].forEach((s, i) => {
          const px = ox + s * ex,
            py = top + s * ey
          pencil(c.g, [[px, py], [px - b.w * 0.08, py + b.h * 0.3]], c.th.ink2, lw(c, 0.7))
          pencil(c.g, [[px, py], [px + b.w * 0.08, py + b.h * 0.3]], c.th.ink2, lw(c, 0.7))
          const pan = { x: px - b.w * 0.13, y: py + b.h * 0.3, w: b.w * 0.26, h: b.h * 0.2 }
          drawCard(c.g, pan, c.th, { r: c.u * 12, shadow: 0.6, sketch: 1, lineW: c.u * 1.6, seed: c.seed + i, fill: i === (d.hi ?? 1) ? c.th.soft : undefined })
          text(c, (i ? d.b : d.a) ?? '', cx(pan), cy(pan), Math.min(pan.h * 0.34, c.u * 38), { align: 'center', weight: 900, maxW: pan.w * 0.9, color: i === (d.hi ?? 1) ? c.th.accent : c.th.ink })
        })
    }
  },
  {
    id: 'd24', name: '仪表盘（指针转到位）', sample: { title: '实验频率', items: ['17'], a: '%', note: '每 6 条里留 1 条做实验' },
    draw: (c) => {
      const { b, d } = c
      const r = Math.min(b.w * 0.42, b.h * 0.7)
      const ox = cx(b),
        oy = b.y + b.h * 0.78
      const v = clamp01(num(d.items[0] ?? '0') / 100)
      c.g.save()
      c.g.lineCap = 'round'
      c.g.lineWidth = r * 0.14
      c.g.strokeStyle = mix(c.th.paper, '#FFFFFF', 0.3)
      c.g.beginPath()
      c.g.arc(ox, oy, r * 0.8, Math.PI, Math.PI * 2)
      c.g.stroke()
      const k = easeOut(prog(c.t, 0.2, 1))
      c.g.strokeStyle = c.th.accent
      c.g.beginPath()
      c.g.arc(ox, oy, r * 0.8, Math.PI, Math.PI + Math.PI * v * k)
      c.g.stroke()
      c.g.restore()
      const a = Math.PI + Math.PI * v * k + (c.t > 1.3 ? Math.sin(c.t * 5.5) * 0.025 : 0)
      pencil(c.g, [[ox, oy], [ox + Math.cos(a) * r * 0.6, oy + Math.sin(a) * r * 0.6]], c.th.ink, lw(c, 1.4))
      text(c, Math.round(num(d.items[0] ?? '0') * k) + (d.a ?? ''), ox, oy - r * 0.28, r * 0.24, { align: 'center', family: MONO, weight: 600 })
      text(c, d.note ?? '', ox, oy + r * 0.16, Math.min(b.h * 0.08, c.u * 32), { align: 'center', weight: 700, color: c.th.ink2, maxW: b.w * 0.95, alpha: prog(c.t, 1, 0.3) })
    }
  },
  // ── 按这期口播扩出来的 ──
  {
    id: 'd25', name: '离群值散点（一个点远远高出平均线）', sample: { title: '这条就是离群值', items: ['1', '1.2', '0.9', '1.1', '10', '1', '1.3', '0.8'], hi: 4, note: '平均 1 万', a: '10 万' },
    draw: (c) => {
      const { b, d } = c
      const vals = d.items.map(num)
      const max = Math.max(1e-6, ...vals)
      const base = b.y + b.h * 0.9
      const hi = d.hi ?? vals.indexOf(max)
      const avg = vals.filter((_, i) => i !== hi).reduce((a, v) => a + v, 0) / Math.max(1, vals.length - 1)
      const ay = base - (avg / max) * b.h * 0.8
      pencil(c.g, [[b.x, base], [b.x + b.w, base]], c.th.ink, lw(c), prog(c.t, 0, 0.3))
      c.g.save()
      c.g.setLineDash([c.u * 10, c.u * 8])
      c.g.strokeStyle = c.th.ink2
      c.g.lineWidth = c.u * 2
      c.g.beginPath()
      c.g.moveTo(b.x, ay)
      c.g.lineTo(b.x + b.w * prog(c.t, 0.6, 0.5), ay)
      c.g.stroke()
      c.g.restore()
      text(c, d.note ?? '', b.x + b.w, ay - c.u * 22, Math.min(b.h * 0.07, c.u * 30), { align: 'right', family: HAND, weight: 400, color: c.th.ink2, alpha: prog(c.t, 0.9, 0.3) })
      vals.forEach((v, i) => {
        const x = b.x + (b.w * (i + 0.5)) / vals.length
        const y = base - (v / max) * b.h * 0.8
        const k = easeBack(prog(c.t, 0.2 + i * 0.08, 0.4), 2)
        const isHi = i === hi
        const yy = isHi ? lerp(ay, y, easeBack(prog(c.t, 1.2, 0.6), 1.4)) : y
        c.g.save()
        c.g.fillStyle = isHi ? c.th.accent : c.th.ink2
        c.g.beginPath()
        c.g.globalAlpha *= clamp01(k)
        c.g.arc(x, yy, c.u * (isHi ? 16 : 10), 0, Math.PI * 2)
        c.g.fill()
        c.g.restore()
        if (isHi) {
          scribbleCircle(c.g, x, yy, c.u * 34, c.u * 34, c.th.accent, lw(c), prog(c.t, 1.6, 0.5), c.seed)
          const rp = loop(c.t, 2.1, 1.6)
          if (rp >= 0) {
            c.g.save()
            c.g.strokeStyle = c.th.accent
            c.g.globalAlpha *= 1 - rp
            c.g.lineWidth = lw(c, 0.8)
            c.g.beginPath()
            c.g.arc(x, yy, c.u * (20 + 40 * rp), 0, Math.PI * 2)
            c.g.stroke()
            c.g.restore()
          }
          text(c, d.a ?? '', x + c.u * 46, yy, Math.min(b.h * 0.1, c.u * 42), { family: MONO, weight: 600, color: c.th.accent, alpha: prog(c.t, 1.7, 0.3) })
        }
      })
    }
  },
  {
    id: 'd26', name: '链式因果（播放量 → 收入 → 梦想）', sample: { title: '为什么人人都在追播放', items: ['播放量=play', '收入=coin', '全职创作=star'] },
    draw: (c) => {
      const { b, d } = c
      const n = Math.max(2, Math.min(4, d.items.length))
      d.items.slice(0, n).forEach((s, i) => {
        const [name, icon] = kv(s)
        const x = b.x + (b.w * (i + 0.5)) / n
        const k = easeBack(prog(c.t, 0.15 + i * 0.35, 0.45), 1.6)
        const r = Math.min(b.w / n, b.h) * 0.26
        c.g.save()
        c.g.globalAlpha *= clamp01(k * 2)
        c.g.fillStyle = i === n - 1 ? c.th.soft : mix(c.th.paper, '#FFFFFF', 0.4)
        c.g.beginPath()
        c.g.arc(x, b.y + b.h * 0.4, r, 0, Math.PI * 2)
        c.g.fill()
        c.g.restore()
        skIcon(c.g, icon || 'play', x, b.y + b.h * 0.4, r * 1.1, c.th, c.u, k)
        text(c, name, x, b.y + b.h * 0.82, Math.min(b.h * 0.12, c.u * 42), { align: 'center', weight: 900, alpha: clamp01(k), maxW: b.w / n })
        if (i < n - 1) {
          const nx = b.x + (b.w * (i + 1.5)) / n
          handArrow(c.g, x + r * 1.15, b.y + b.h * 0.4, nx - r * 1.15, b.y + b.h * 0.4, c.th.accent, lw(c, 1.2), prog(c.t, 0.4 + i * 0.35, 0.3), -0.2, c.seed + i)
          const fl = loop(c.t, 0.8 + n * 0.35, 1.4)
          if (fl >= 0) {
            const x0 = x + r * 1.15, x1 = nx - r * 1.15, yy = b.y + b.h * 0.4
            const u2 = (fl + i * 0.33) % 1
            const px = lerp(x0, x1, u2), py = yy + Math.sin(u2 * Math.PI) * (x1 - x0) * 0.2 * -1 * 0.5
            c.g.save()
            c.g.fillStyle = c.th.accent
            c.g.beginPath()
            c.g.arc(px, py, c.u * 6, 0, Math.PI * 2)
            c.g.fill()
            c.g.restore()
          }
          text(c, '越多', (x + nx) / 2, b.y + b.h * 0.2, Math.min(b.h * 0.07, c.u * 28), { align: 'center', family: HAND, weight: 400, color: c.th.ink2, alpha: prog(c.t, 0.6 + i * 0.35, 0.3) })
        }
      })
    }
  },
  {
    id: 'd27', name: '千篇一律（一墙一模一样的封面）', sample: { title: '最后得到的就是……这个', items: ['7 个毁掉账号的错误', '没人说的头号杀手', '我会这样涨十万粉'], hi: 4 },
    draw: (c) => {
      const { b, d } = c
      const cols = b.w > b.h * 1.2 ? 4 : 3,
        rows = 3
      const cw = b.w / cols,
        ch = b.h / rows
      for (let r = 0; r < rows; r += 1)
        for (let q = 0; q < cols; q += 1) {
          const i = r * cols + q
          const k = easeBack(prog(c.t, 0.1 + i * 0.07, 0.35), 1.5)
          const cell = { x: b.x + q * cw + cw * 0.06, y: b.y + r * ch + ch * 0.06, w: cw * 0.88, h: ch * 0.88 }
          c.g.save()
          c.g.globalAlpha *= clamp01(k * 2)
          c.g.translate(0, (1 - k) * cell.h * 0.4)
          drawCard(c.g, cell, c.th, { r: c.u * 10, shadow: 0.4, sketch: 0.6, lineW: c.u * 1.4, seed: c.seed + i })
          const th = { x: cell.x + cell.w * 0.06, y: cell.y + cell.h * 0.08, w: cell.w * 0.88, h: cell.h * 0.56 }
          c.g.fillStyle = i === d.hi ? c.th.soft : mix(c.th.paper, '#FFFFFF', 0.2)
          rrPath(c.g, th, c.u * 6)
          c.g.fill()
          c.g.fillStyle = i === d.hi ? c.th.accent : c.th.ink2
          c.g.beginPath()
          c.g.arc(th.x + th.w * 0.28, th.y + th.h * 0.55, th.h * 0.28, 0, Math.PI * 2)
          c.g.fill()
          c.g.fillRect(th.x + th.w * 0.55, th.y + th.h * 0.3, th.w * 0.36, th.h * 0.14)
          c.g.fillRect(th.x + th.w * 0.55, th.y + th.h * 0.56, th.w * 0.26, th.h * 0.14)
          text(c, d.items[i % Math.max(1, d.items.length)] ?? '', th.x, cell.y + cell.h * 0.82, Math.min(cell.h * 0.11, c.u * 24), { weight: 700, maxW: th.w, color: c.th.ink2 })
          c.g.restore()
        }
      const k = prog(c.t, 1.3, 0.5)
      if (k > 0) {
        const label = d.note || '都一样？'
        const fs = Math.min(b.h * 0.18, c.u * 84)
        setFont(c.g, fs, 400, HAND)
        const tw = c.g.measureText(label).width
        c.g.save()
        c.g.globalAlpha *= k
        c.g.translate(cx(b), cy(b))
        c.g.rotate(-0.06)
        drawCard(c.g, { x: -tw / 2 - fs * 0.5, y: -fs * 0.85, w: tw + fs, h: fs * 1.7 }, c.th, { r: fs * 0.4, shadow: 1.2, sketch: 1, lineW: c.u * 2.2, seed: c.seed })
        c.g.restore()
        c.g.save()
        c.g.translate(cx(b), cy(b))
        c.g.rotate(-0.06)
        text(c, label, 0, 0, fs, { align: 'center', weight: 400, family: HAND, color: c.th.no, alpha: k })
        c.g.restore()
      }
    }
  },
  {
    id: 'd28', name: '同质化漩涡（推荐 → 模仿 → 更像）', sample: { title: '同一个离群值池', a: '离群值池', items: ['策略师 A', '创作者 B', '工作室 C', 'AI 脚本', '你'] },
    draw: (c) => {
      const { b, d } = c
      const ox = cx(b),
        oy = cy(b)
      const R = Math.min(b.w, b.h) * 0.16
      const k = easeOut(prog(c.t, 0.1, 0.5))
      c.g.save()
      c.g.fillStyle = c.th.soft
      c.g.beginPath()
      c.g.globalAlpha *= k
      c.g.ellipse(ox, oy, R * 1.5, R, 0, 0, Math.PI * 2)
      c.g.fill()
      c.g.restore()
      scribbleCircle(c.g, ox, oy, R * 1.5, R, c.th.accent, lw(c), k, c.seed)
      text(c, d.a ?? '', ox, oy, R * 0.42, { align: 'center', weight: 900, color: c.th.accent })
      const n = Math.max(2, Math.min(6, d.items.length))
      d.items.slice(0, n).forEach((it, i) => {
        const a = -Math.PI / 2 + (i / n) * Math.PI * 2 + 0.4
        const rx = b.w * 0.4,
          ry = b.h * 0.4
        const x = ox + Math.cos(a) * rx,
          y = oy + Math.sin(a) * ry
        const kk = prog(c.t, 0.4 + i * 0.15, 0.4)
        skIcon(c.g, 'user', x, y - c.u * 14, Math.min(b.h * 0.14, c.u * 54), c.th, c.u, kk)
        text(c, it, x, y + Math.min(b.h * 0.1, c.u * 40), Math.min(b.h * 0.065, c.u * 28), { align: 'center', weight: 700, alpha: kk, color: i === n - 1 ? c.th.accent : c.th.ink })
        handArrow(c.g, x - Math.cos(a) * c.u * 40, y - Math.sin(a) * c.u * 40, ox + Math.cos(a) * R * 1.6, oy + Math.sin(a) * R * 1.1, c.th.ink2, lw(c, 0.7), prog(c.t, 0.6 + i * 0.15, 0.4), 0.1, c.seed + i)
      })
    }
  },
  {
    id: 'd29', name: '正态分布（长尾里的爆款）', sample: { title: '大多数视频都在中间', a: '离群值', note: '普通表现' },
    draw: (c) => {
      const { b, d } = c
      const base = b.y + b.h * 0.86
      const pts: Pt[] = []
      for (let i = 0; i <= 60; i += 1) {
        const u = i / 60
        const z = (u - 0.38) / 0.13
        pts.push([b.x + u * b.w, base - Math.exp(-z * z / 2) * b.h * 0.7 - (u > 0.7 ? 0.012 * b.h : 0)])
      }
      const k = easeInOut(prog(c.t, 0.1, 0.9))
      c.g.save()
      c.g.fillStyle = rgba(c.th.accent, 0.16)
      c.g.beginPath()
      c.g.moveTo(b.x, base)
      pts.slice(0, Math.round(pts.length * k)).forEach((p) => c.g.lineTo(p[0], p[1]))
      c.g.lineTo(b.x + b.w * k, base)
      c.g.closePath()
      c.g.fill()
      c.g.restore()
      pencil(c.g, pts, c.th.ink, lw(c), k)
      pencil(c.g, [[b.x, base], [b.x + b.w, base]], c.th.ink, lw(c), 1)
      text(c, d.note ?? '', b.x + b.w * 0.38, base - b.h * 0.36, Math.min(b.h * 0.08, c.u * 32), { align: 'center', weight: 800, alpha: prog(c.t, 0.8, 0.3) })
      const ox = b.x + b.w * 0.9,
        oy = base - b.h * 0.14
      const kk = easeBack(prog(c.t, 1.1, 0.4), 2)
      c.g.save()
      c.g.fillStyle = c.th.accent
      c.g.beginPath()
      c.g.globalAlpha *= c.t > 1.6 ? 0.6 + 0.4 * breathe(c.t, 3.2) : 1
      c.g.globalAlpha *= clamp01(kk)
      c.g.arc(ox, oy, c.u * 14, 0, Math.PI * 2)
      c.g.fill()
      c.g.restore()
      scribbleCircle(c.g, ox, oy, c.u * 34, c.u * 34, c.th.accent, lw(c), prog(c.t, 1.3, 0.4), c.seed)
      handArrow(c.g, ox - b.w * 0.08, oy - b.h * 0.34, ox - c.u * 20, oy - c.u * 34, c.th.accent, lw(c), prog(c.t, 1.5, 0.4), -0.3, c.seed)
      text(c, d.a ?? '', ox - b.w * 0.08, oy - b.h * 0.4, Math.min(b.h * 0.09, c.u * 38), { align: 'center', weight: 900, family: HAND, color: c.th.accent, alpha: prog(c.t, 1.6, 0.3) })
    }
  },
  {
    id: 'd30', name: '短视频信息流（手机里往上刷）', sample: { title: '刷到的全是同一种', items: ['3 年踩坑总结', '别再犯这 7 个错', '我靠这招涨粉十万', '没人告诉你的真相'] },
    draw: (c) => {
      const { b, d } = c
      const ph = Math.min(b.h, b.w * 1.1)
      const pw = ph * 0.5
      const phone = { x: cx(b) - pw / 2, y: b.y + (b.h - ph) / 2, w: pw, h: ph }
      drawCard(c.g, phone, c.th, { r: pw * 0.14, shadow: 1, sketch: 1, lineW: c.u * 2.2, seed: c.seed, fill: c.th.line })
      const scr = { x: phone.x + pw * 0.05, y: phone.y + pw * 0.05, w: pw * 0.9, h: ph - pw * 0.1 }
      c.g.save()
      rrPath(c.g, scr, pw * 0.1)
      c.g.clip()
      c.g.fillStyle = '#26262C'
      c.g.fillRect(scr.x, scr.y, scr.w, scr.h)
      const n = Math.max(1, d.items.length)
      const scroll = (c.t * 0.45) % n
      for (let i = -1; i <= 1; i += 1) {
        const idx = ((Math.floor(scroll) + i) % n + n) % n
        const y = scr.y + (i - (scroll - Math.floor(scroll)) * easeInOut((scroll % 1) * 1.6)) * scr.h
        c.g.fillStyle = mix(c.th.accent, '#1B1B20', 0.45 + (idx % 3) * 0.12)
        c.g.fillRect(scr.x, y, scr.w, scr.h)
        c.g.fillStyle = 'rgba(255,255,255,0.85)'
        c.g.beginPath()
        c.g.arc(scr.x + scr.w * 0.5, y + scr.h * 0.36, scr.w * 0.18, 0, Math.PI * 2)
        c.g.fill()
        text(c, d.items[idx] ?? '', scr.x + scr.w * 0.08, y + scr.h * 0.78, Math.min(scr.w * 0.08, c.u * 30), { color: '#FFFFFF', weight: 800, maxW: scr.w * 0.84 })
        for (let j = 0; j < 3; j += 1) skIcon(c.g, j ? 'star' : 'heart', scr.x + scr.w * 0.88, y + scr.h * (0.45 + j * 0.1), scr.w * 0.1, c.th, c.u * 0.7, 1)
      }
      c.g.restore()
      handArrow(c.g, phone.x + pw + b.w * 0.04, phone.y + ph * 0.7, phone.x + pw + b.w * 0.04, phone.y + ph * 0.3, c.th.ink2, lw(c), prog(c.t, 0.3, 0.4), 0.2, c.seed)
      text(c, '一直刷', phone.x + pw + b.w * 0.07, phone.y + ph * 0.5, Math.min(b.h * 0.07, c.u * 30), { family: HAND, weight: 400, color: c.th.ink2 })
    }
  },
  {
    id: 'd31', name: '封面公式（表情 + 大字 + 箭头）', sample: { title: '爆款封面的套路', items: ['夸张表情', '三个大字', '红色箭头'] },
    draw: (c) => {
      const { b, d } = c
      const cw = Math.min(b.w * 0.62, b.h * 1.5)
      const cover = { x: b.x, y: cy(b) - (cw * 0.5625) / 2, w: cw, h: cw * 0.5625 }
      const k = easeOut(prog(c.t, 0.1, 0.4))
      c.g.save()
      c.g.globalAlpha *= k
      drawCard(c.g, cover, c.th, { r: c.u * 12, shadow: 0.8, sketch: 1, lineW: c.u * 2, seed: c.seed, fill: c.th.soft })
      c.g.restore()
      const face = { x: cover.x + cover.w * 0.25, y: cover.y + cover.h * 0.55 }
      const pk = prog(c.t, 0.3, 0.3)
      if (pk > 0) {
        scribbleCircle(c.g, face.x, face.y, cover.h * 0.26, cover.h * 0.3, c.th.ink, lw(c), pk, c.seed)
        c.g.fillStyle = c.th.ink
        c.g.beginPath()
        c.g.ellipse(face.x, face.y + cover.h * 0.1, cover.h * 0.07, cover.h * 0.09 * pk, 0, 0, Math.PI * 2)
        c.g.fill()
        c.g.fillRect(face.x - cover.h * 0.12, face.y - cover.h * 0.08, cover.h * 0.05, cover.h * 0.05)
        c.g.fillRect(face.x + cover.h * 0.07, face.y - cover.h * 0.08, cover.h * 0.05, cover.h * 0.05)
      }
      const tk = easeBack(prog(c.t, 0.7, 0.4), 1.8)
      text(c, '别再做了', cover.x + cover.w * 0.72, cover.y + cover.h * 0.36, cover.h * 0.18, { align: 'center', weight: 900, family: SANS, alpha: clamp01(tk) })
      handArrow(c.g, cover.x + cover.w * 0.62, cover.y + cover.h * 0.86, cover.x + cover.w * 0.48, cover.y + cover.h * 0.62, c.th.no, lw(c, 1.8), prog(c.t, 1, 0.3), 0.2, c.seed)
      d.items.slice(0, 3).forEach((it, i) => {
        const y = b.y + b.h * (0.28 + i * 0.22)
        const x = cover.x + cover.w + b.w * 0.05
        const kk = prog(c.t, 0.3 + i * 0.4, 0.3)
        text(c, String(i + 1), x, y, Math.min(b.h * 0.12, c.u * 44), { family: MONO, weight: 600, color: c.th.accent, alpha: kk })
        text(c, it, x + c.u * 40, y, Math.min(b.h * 0.1, c.u * 38), { weight: 800, maxW: b.x + b.w - x - c.u * 40, alpha: kk })
      })
    }
  },
  {
    id: 'd32', name: '局部最大值（小球停在矮山顶）', sample: { title: '你以为到顶了', a: '局部最大值', b: '更高的山', note: '先得下坡' },
    draw: (c) => {
      const { b, d } = c
      const base = b.y + b.h * 0.94
      const f = (u: number): number => Math.exp(-(((u - 0.27) / 0.12) ** 2)) * 0.42 + Math.exp(-(((u - 0.74) / 0.13) ** 2)) * 0.84
      const pts: Pt[] = []
      for (let i = 0; i <= 80; i += 1) pts.push([b.x + (b.w * i) / 80, base - f(i / 80) * b.h * 0.82])
      const k = easeInOut(prog(c.t, 0.1, 0.9))
      c.g.save()
      c.g.fillStyle = rgba(c.th.accent, 0.12)
      c.g.beginPath()
      c.g.moveTo(b.x, base)
      pts.forEach((p) => c.g.lineTo(p[0], p[1]))
      c.g.lineTo(b.x + b.w, base)
      c.g.closePath()
      c.g.globalAlpha *= k
      c.g.fill()
      c.g.restore()
      pencil(c.g, pts, c.th.ink, lw(c), k)
      // 小球从左边爬到矮山顶停住
      const bu = lerp(0.04, 0.27, easeInOut(prog(c.t, 0.8, 1.2))) + (c.t > 2.2 ? Math.sin((c.t - 2.2) * 2.4) * 0.035 : 0)
      const bx = b.x + b.w * bu,
        by = base - f(bu) * b.h * 0.82 - c.u * 14
      c.g.save()
      c.g.fillStyle = c.th.accent
      c.g.beginPath()
      c.g.arc(bx, by, c.u * 14 * clamp01(prog(c.t, 0.7, 0.2)), 0, Math.PI * 2)
      c.g.fill()
      c.g.restore()
      const lk = prog(c.t, 2, 0.4)
      text(c, d.a ?? '', b.x + b.w * 0.27, base - b.h * 0.52, Math.min(b.h * 0.08, c.u * 34), { align: 'center', weight: 900, alpha: lk })
      doodle(c.g, 'star', b.x + b.w * 0.74, base - b.h * 0.9, c.u * 40, c.th.accent, lw(c), prog(c.t, 2.2, 0.4))
      text(c, d.b ?? '', b.x + b.w * 0.74, base - b.h * 0.95 + c.u * 46, Math.min(b.h * 0.08, c.u * 34), { align: 'center', weight: 900, color: c.th.accent, alpha: prog(c.t, 2.3, 0.3) })
      handArrow(c.g, b.x + b.w * 0.33, base - b.h * 0.3, b.x + b.w * 0.5, base - b.h * 0.08, c.th.ink2, lw(c, 0.8), prog(c.t, 2.6, 0.4), -0.2, c.seed)
      text(c, d.note ?? '', b.x + b.w * 0.46, base - b.h * 0.28, Math.min(b.h * 0.07, c.u * 30), { family: HAND, weight: 400, color: c.th.ink2, alpha: prog(c.t, 2.8, 0.3) })
    }
  },
  {
    id: 'd33', name: '新鲜度曲线（第一个吃到大部分注意力）', sample: { title: '原版 vs 跟风版', items: ['原版=100', '第 2 个=38', '第 10 个=12', '第 100 个=3'] },
    draw: (c) => {
      const { b, d } = c
      const n = Math.max(2, Math.min(6, d.items.length))
      const vals = d.items.map((s) => num(kv(s)[1]))
      const max = Math.max(1e-6, ...vals)
      const rh = b.h / n
      d.items.slice(0, n).forEach((s, i) => {
        const [name, v] = kv(s)
        const k = prog(c.t, 0.15 + i * 0.18, 0.7)
        hbar(c, b.x + b.w * 0.26, b.y + i * rh + rh * 0.42, b.w * 0.6, Math.min(rh * 0.32, c.u * 34), num(v) / max, k, i === 0 ? c.th.accent : mix(c.th.accent, '#FFFFFF', 0.5 + i * 0.1))
        text(c, name, b.x, b.y + i * rh + rh * 0.58, Math.min(rh * 0.3, c.u * 36), { weight: i === 0 ? 900 : 700, maxW: b.w * 0.24 })
        text(c, v, b.x + b.w, b.y + i * rh + rh * 0.58, Math.min(rh * 0.28, c.u * 34), { align: 'right', family: MONO, weight: 600, color: c.th.ink2, alpha: k })
      })
      if (prog(c.t, 1.2, 0.3) > 0) doodle(c.g, 'spark', b.x + b.w * 0.88, b.y + rh * 0.2, c.u * 50, c.th.accent, lw(c), prog(c.t, 1.2, 0.3))
    }
  },
  {
    id: 'd34', name: '数据面板（三块指标）', sample: { title: '一条视频的成绩单', items: ['播放=12.6 万', '完播率=38%', '点赞率=5.2%'] },
    draw: (c) => {
      const { b, d } = c
      const n = Math.max(1, Math.min(4, d.items.length))
      const vertical = b.h > b.w * 0.8
      d.items.slice(0, n).forEach((s, i) => {
        const [name, v] = kv(s)
        const cell = vertical ? { x: b.x, y: b.y + (b.h * i) / n + c.u * 6, w: b.w, h: b.h / n - c.u * 12 } : { x: b.x + (b.w * i) / n + c.u * 6, y: b.y, w: b.w / n - c.u * 12, h: b.h }
        const k = easeBack(prog(c.t, 0.15 + i * 0.18, 0.4), 1.4)
        c.g.save()
        c.g.globalAlpha *= clamp01(k * 2)
        drawCard(c.g, cell, c.th, { r: c.u * 14, shadow: 0.4, sketch: 0.8, lineW: c.u * 1.6, seed: c.seed + i, fill: i === 0 ? c.th.soft : mix(c.th.paper, '#FFFFFF', 0.55) })
        c.g.restore()
        const fs = Math.min(cell.h * 0.2, cell.w * 0.16, c.u * 40)
        text(c, name, cell.x + fs * 0.6, cell.y + cell.h * 0.28, fs * 0.7, { weight: 700, color: c.th.ink2, alpha: clamp01(k) })
        const nv = num(v)
        const shown = v.replace(/-?\d+(?:\.\d+)?/, (nv * easeOut(prog(c.t, 0.3 + i * 0.18, 0.9))).toFixed(v.includes('.') ? 1 : 0))
        text(c, shown, cell.x + fs * 0.6, cell.y + cell.h * 0.64, fs * 1.4, { family: MONO, weight: 600, color: i === 0 ? c.th.accent : c.th.ink, maxW: cell.w - fs * 1.2, alpha: clamp01(k) })
      })
    }
  },
  {
    id: 'd35', name: '实验配比（5 条验证 + 1 条实验）', sample: { title: '实验频率自己定', items: ['5'], a: '已验证', b: '实验' },
    draw: (c) => {
      const { b, d } = c
      const n = Math.max(1, Math.min(9, Math.round(num(d.items[0] ?? '5'))))
      const total = n + 1
      const w = b.w / total
      for (let i = 0; i < total; i += 1) {
        const exp = i === total - 1
        const k = easeBack(prog(c.t, 0.1 + i * 0.12, 0.4), 1.6)
        const cell = { x: b.x + i * w + w * 0.08, y: b.y + b.h * 0.22, w: w * 0.84, h: b.h * 0.42 }
        c.g.save()
        c.g.globalAlpha *= clamp01(k * 2)
        c.g.translate(cx(cell), cell.y + cell.h)
        c.g.scale(1, k)
        c.g.translate(-cx(cell), -(cell.y + cell.h))
        drawCard(c.g, cell, c.th, { r: c.u * 12, shadow: 0.5, sketch: 1, lineW: c.u * 1.6, seed: c.seed + i, fill: exp ? c.th.accent : mix(c.th.paper, '#FFFFFF', 0.4), dash: exp })
        c.g.restore()
        if (exp) skIcon(c.g, 'bulb', cx(cell), cy(cell), Math.min(cell.w, cell.h) * 0.6, { ...c.th, ink: c.th.card, accent: c.th.card }, c.u, k)
        else check(c.g, cx(cell) - cell.w * 0.18, cy(cell) - cell.w * 0.15, cell.w * 0.36, c.th.ok, lw(c), prog(c.t, 0.4 + i * 0.12, 0.3))
      }
      text(c, n + ' 条' + (d.a ?? ''), b.x + (b.w * n) / total / 2, b.y + b.h * 0.82, Math.min(b.h * 0.1, c.u * 38), { align: 'center', weight: 800, color: c.th.ink2 })
      text(c, '1 条' + (d.b ?? ''), b.x + b.w - w / 2, b.y + b.h * 0.82, Math.min(b.h * 0.1, c.u * 38), { align: 'center', weight: 900, color: c.th.accent, alpha: prog(c.t, 0.9, 0.3) })
      underline(c.g, b.x + w * 0.2, b.x + w * n - w * 0.2, b.y + b.h * 0.72, c.th.mute, lw(c, 0.8), prog(c.t, 0.6, 0.4), c.seed)
    }
  },
  {
    id: 'd36', name: '容器（被验证的格式里硬塞内容）', sample: { title: '先有容器，后找内容', a: '被验证的格式', items: ['勉强相关', '凑数', '空洞'] },
    draw: (c) => {
      const { b, d } = c
      const jar = { x: cx(b) - b.w * 0.24, y: b.y + b.h * 0.2, w: b.w * 0.48, h: b.h * 0.74 }
      const k = prog(c.t, 0.1, 0.6)
      c.g.save()
      c.g.setLineDash([c.u * 10, c.u * 7])
      drawCard(c.g, jar, c.th, { r: c.u * 26, shadow: 0, sketch: 1, lineW: c.u * 2.6, seed: c.seed, fillA: 0.6 * k, fill: mix(c.th.paper, '#FFFFFF', 0.6), draw: k, dash: true })
      c.g.restore()
      text(c, d.a ?? '', cx(jar), jar.y - c.u * 26, Math.min(b.h * 0.08, c.u * 34), { align: 'center', weight: 900, alpha: k })
      d.items.slice(0, 4).forEach((it, i) => {
        const kk = easeOut(prog(c.t, 0.6 + i * 0.35, 0.5))
        const tx = cx(jar) + (i - 1) * jar.w * 0.22
        const y0 = b.y - c.u * 20,
          y1 = jar.y + jar.h * (0.75 - i * 0.2)
        const y = lerp(y0, y1, kk)
        c.g.save()
        c.g.translate(tx, y)
        c.g.rotate((noise(i, c.seed) * 12 * Math.PI) / 180)
        const fs = Math.min(b.h * 0.07, c.u * 32)
        setFont(c.g, fs, 700, c.family)
        const tw = c.g.measureText(it).width
        c.g.globalAlpha *= clamp01(kk * 3)
        drawCard(c.g, { x: -tw / 2 - fs * 0.5, y: -fs * 0.8, w: tw + fs, h: fs * 1.6 }, c.th, { r: fs * 0.3, shadow: 0.6, sketch: 1, lineW: c.u * 1.4, seed: c.seed + i, fill: c.th.soft })
        c.g.fillStyle = c.th.ink2
        c.g.textAlign = 'center'
        c.g.textBaseline = 'middle'
        c.g.fillText(it, 0, 0)
        c.g.restore()
      })
    }
  },
  {
    id: 'd37', name: 'A/B 测试（两版封面比一比）', sample: { title: '两套包装一起测', a: '你自己的包装', b: '离群值包装', items: ['4.1%', '6.8%'], hi: 1 },
    draw: (c) => {
      const { b, d } = c
      const gap = b.w * 0.08
      const w = (b.w - gap) / 2
        ;[0, 1].forEach((i) => {
          const card = { x: b.x + i * (w + gap), y: b.y + b.h * 0.05, w, h: b.h * 0.62 }
          const k = easeBack(prog(c.t, 0.1 + i * 0.25, 0.4), 1.4)
          const win = i === (d.hi ?? 1)
          c.g.save()
          c.g.globalAlpha *= clamp01(k * 2)
          drawCard(c.g, card, c.th, { r: c.u * 14, shadow: 0.7, sketch: 1, lineW: c.u * 1.8, seed: c.seed + i, fill: win ? c.th.soft : undefined })
          c.g.restore()
          skIcon(c.g, 'thumb', cx(card), card.y + card.h * 0.42, Math.min(card.w, card.h) * 0.62, c.th, c.u, k)
          text(c, i ? 'B' : 'A', card.x + c.u * 18, card.y + c.u * 26, Math.min(card.h * 0.12, c.u * 40), { family: MONO, weight: 600, color: c.th.accent })
          text(c, (i ? d.b : d.a) ?? '', cx(card), card.y + card.h * 0.86, Math.min(card.h * 0.1, c.u * 34), { align: 'center', weight: 800, maxW: card.w * 0.9 })
          const v = d.items[i] ?? ''
          text(c, '点击率 ' + v, cx(card), b.y + b.h * 0.84, Math.min(b.h * 0.09, c.u * 36), { align: 'center', family: MONO, weight: 600, color: win ? c.th.accent : c.th.ink2, alpha: prog(c.t, 0.8 + i * 0.2, 0.3) })
          if (win) {
            const cl = loop(c.t, 1.3, 3)
          check(c.g, card.x + card.w - c.u * 60, card.y - c.u * 10, c.u * 56, c.th.ok, lw(c, 1.4), c.t < 4.3 ? prog(c.t, 1.3, 0.4) : clamp01(cl / 0.15))
            scribbleCircle(c.g, cx(card), b.y + b.h * 0.84, w * 0.36, b.h * 0.08, c.th.accent, lw(c), prog(c.t, 1.4, 0.4), c.seed)
          }
        })
    }
  },
  {
    id: 'd38', name: '职业阶梯（一层层冒出新职业）', sample: { title: '竞争催生的新职业', items: ['视频剪辑师', '封面设计师', '制片人', '抖音策略师'] },
    draw: (c) => {
      const { b, d } = c
      const n = Math.max(2, Math.min(5, d.items.length))
      const sh = b.h / n
      d.items.slice(0, n).forEach((it, i) => {
        const lvl = n - 1 - i
        const w = b.w * (0.5 + (0.5 * (i + 1)) / n)
        const k = easeOut(prog(c.t, 0.15 + i * 0.2, 0.4))
        const box = { x: b.x, y: b.y + lvl * sh + sh * 0.1, w: w * k, h: sh * 0.8 }
        c.g.save()
        c.g.fillStyle = i === n - 1 ? c.th.accent : mix(c.th.accent, '#FFFFFF', 0.75 - i * 0.12)
        rrPath(c.g, box, c.u * 10)
        c.g.fill()
        c.g.restore()
        skIcon(c.g, 'user', box.x + sh * 0.45, cy(box), sh * 0.55, i === n - 1 ? { ...c.th, ink: c.th.card } : c.th, c.u, k)
        text(c, it, box.x + sh * 0.95, cy(box), Math.min(sh * 0.34, c.u * 42), { weight: 900, color: i === n - 1 ? c.th.card : c.th.ink, alpha: k, maxW: Math.max(10, box.w - sh * 1.1) })
      })
      if (prog(c.t, 1, 0.3) > 0) doodle(c.g, 'spark', b.x + b.w * 0.97, b.y + sh * 0.2, c.u * 46, c.th.accent, lw(c), prog(c.t, 1, 0.3))
    }
  }
]

export const SK_DEMOS: Array<[string, string]> = D.map((d) => [d.id, d.name])
export const SK_DEMO_BY_ID = new Map(D.map((d) => [d.id, d]))
export const skDemoSample = (id: string): SkDemoData => (SK_DEMO_BY_ID.get(id) ?? D[0]!).sample
export function drawSkDemo(g: Ctx, id: string, b: Box, data: SkDemoData, t: number, th: SkTheme, u: number, o: { family: string; seed?: number; pics?: Array<SkPict | null> }): void {
  const def = SK_DEMO_BY_ID.get(id) ?? D[0]!
  const s = def.sample
  const d = { ...s, ...Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length))), items: data.items?.length ? data.items : s.items ?? [] }
  g.save()
  def.draw({ g, b, d, t, th, u, family: o.family, seed: o.seed ?? 7, pics: o.pics ?? [] })
  g.restore()
}
export { plain, pill, rnd }
