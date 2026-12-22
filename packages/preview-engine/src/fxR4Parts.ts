/**
 * 简约演示 风格4「霓光快剪」的零件：发光字、视频钩子（h01–h12）、多素材入场（m01–m14）。
 *
 * - 发光字：白字带一圈柔光，重点词是更大的黄字、光更亮；逐字从下往上弹出来，落位时轻轻果冻一下。
 * - 钩子：开场那句话拆成上下两块，上块从上面掉下来（抠了像就压在人身后），下块从下面弹上来；
 *   每种钩子换一种「底」——光带、霓虹框、聚光、斜切色块、光点胶囊、四角括号、光线流、光环、下划光棒、巨字幽灵、扫描网格、星光迸发。
 * - 多素材：1–4 张从上 / 从下弹进来，14 种排法（夹击、扇形、瀑布、发牌、竖条、气泡、拍立得…），停着的时候一直轻轻漂。
 */
import { effectFont } from './effectFonts'
import { backOut, c01, cubicInOut, cubicOut, hash, rgba, rrPath, type Box, type Pict } from './fxR3Kit'

type Ctx = CanvasRenderingContext2D

// ── 配色 ─────────────────────────────────────────────────────────────

export const R4_KEYS: Array<[string, string, string]> = [
  ['yellow', '亮黄（参考图）', '#ffe14d'],
  ['cyan', '冰青', '#5ef2ff'],
  ['pink', '霓虹粉', '#ff6fb5'],
  ['lime', '荧光绿', '#b7ff5a'],
  ['orange', '暖橙', '#ffb03a']
]
export const keyHex = (id: string): string => (R4_KEYS.find((k) => k[0] === id) ?? (R4_KEYS[0] as [string, string, string]))[2]

// ── 发光字 ───────────────────────────────────────────────────────────

/** 粗圆体（拉丁 Poppins Black，中文落到思源黑体 Heavy） */
export const gFont = (px: number): string => effectFont('poppins', px)

export type GLine = { text: string; size: number; key: boolean }
export type GAnim = { dy?: number; sx?: number; sy?: number; a?: number; glow?: number; dx?: number }
type Placed = { ch: string; x: number; w: number; line: GLine; y: number; gi: number }

/** 排几行发光字（每行居中），太宽就整体缩小；返回每个字的位置和整体框 */
export function layoutGlow(ctx: Ctx, lines: GLine[], cx: number, cy: number, maxW: number, gap = 0.08): { glyphs: Placed[]; box: Box; scale: number } {
  const meas = lines.map((l) => {
    ctx.font = gFont(l.size)
    const ws = Array.from(l.text).map((ch) => (/\s/.test(ch) ? l.size * 0.3 : ctx.measureText(ch).width))
    return { ws, w: ws.reduce((a, b) => a + b, 0) + Math.max(0, ws.length - 1) * l.size * 0.01 }
  })
  const widest = Math.max(1, ...meas.map((m) => m.w))
  const k = Math.min(1, maxW / widest)
  const hs = lines.map((l) => l.size * k)
  const total = hs.reduce((a, b) => a + b, 0) + Math.max(0, lines.length - 1) * gap * (hs[0] ?? 0)
  let y = cy - total / 2
  const glyphs: Placed[] = []
  let gi = 0
  let x0 = Infinity
  let x1 = -Infinity
  lines.forEach((l, li) => {
    const h = hs[li] as number
    const m = meas[li] as { ws: number[]; w: number }
    const w = m.w * k
    let x = cx - w / 2
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x + w)
    const sized: GLine = { ...l, size: l.size * k }
    Array.from(l.text).forEach((ch, j) => {
      const cw = (m.ws[j] ?? 0) * k
      glyphs.push({ ch, x: x + cw / 2, w: cw, line: sized, y: y + h / 2, gi: gi++ })
      x += cw + l.size * 0.01 * k
    })
    y += h * (1 + gap)
  })
  return { glyphs, box: { x: x0, y: cy - total / 2, w: x1 - x0, h: total }, scale: k }
}

/**
 * 画发光字：先画一层大光晕，再画清楚的字（带一点点暗影，压在亮背景上也看得清）。
 * key = 重点词的颜色；glow = 光的强弱（0..1.5）；anim(g, n) 给每个字的动作。
 */
export function paintGlow(ctx: Ctx, glyphs: Placed[], key: string, glow: number, anim?: (g: Placed, n: number) => GAnim | null): void {
  const n = glyphs.length
  const list = glyphs
    .map((g) => ({ g, f: anim ? anim(g, n) : {} }))
    .filter((x): x is { g: Placed; f: GAnim } => !!x.f && (x.f.a ?? 1) > 0.004 && !/\s/.test(x.g.ch))
  for (const pass of [-1, 0, 1] as const) {
    for (const { g, f } of list) {
      const size = g.line.size
      ctx.save()
      ctx.globalAlpha *= c01(f.a ?? 1)
      ctx.translate(g.x + (f.dx ?? 0), g.y + (f.dy ?? 0) + size * 0.5)
      ctx.scale(f.sx ?? 1, f.sy ?? 1)
      ctx.font = gFont(size)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'alphabetic'
      const base = size * 0.36
      const color = g.line.key ? key : '#ffffff'
      if (pass === -1) {
        // 字底下一团暗晕：压在亮背景（白墙 / 天空）上光也看得出来
        ctx.shadowColor = 'rgba(0,0,0,0.55)'
        ctx.shadowBlur = size * 0.5
        ctx.fillStyle = 'rgba(0,0,0,0.45)'
        ctx.fillText(g.ch, 0, -base)
      } else if (pass === 0) {
        const gl = glow * (f.glow ?? 1) * (g.line.key ? 1.25 : 0.75)
        ctx.shadowColor = g.line.key ? rgba(key, 0.95) : 'rgba(255,255,255,0.75)'
        ctx.shadowBlur = size * 0.42 * gl
        ctx.fillStyle = g.line.key ? rgba(key, 0.9) : 'rgba(255,255,255,0.85)'
        ctx.fillText(g.ch, 0, -base)
        if (g.line.key && gl > 0.4) {
          ctx.shadowBlur = size * 0.9 * gl
          ctx.globalAlpha *= 0.55
          ctx.fillText(g.ch, 0, -base)
        }
      } else {
        ctx.shadowColor = 'rgba(0,0,0,0.38)'
        ctx.shadowBlur = size * 0.06
        ctx.shadowOffsetY = size * 0.025
        ctx.fillStyle = color
        ctx.fillText(g.ch, 0, -base)
      }
      ctx.restore()
    }
  }
}

/** 逐字往上弹 + 果冻（u = 这个字的进度 0..1+） */
export function popJelly(u: number, size: number): GAnim {
  if (u <= 0) return { a: 0 }
  const e = backOut(c01(u), 2.4)
  const j = u < 1.6 ? Math.sin(c01(u / 1.6) * Math.PI * 3) * (1 - c01(u / 1.6)) * 0.32 : 0
  return { dy: (1 - e) * size * 0.75, sy: 1 + j, sx: 1 - j * 0.55, a: c01(u * 4), glow: 1 + Math.max(0, 1 - u) * 0.8 }
}

// ── 视频钩子（上块 + 下块） ───────────────────────────────────────────

/** 一块钩子：small 白色小字、big 黄色大字（任一可空） */
export type HookPart = { small: string; big: string }
export type HookIn = { part: 'top' | 'bot'; text: HookPart; k: number; o: number; zone: Box; t: number; key: string; glow: number; S: number }
export type HookDesign = { id: string; name: string; draw: (ctx: Ctx, h: HookIn) => void }

const HOOKS: HookDesign[] = []
const hook = (id: string, name: string, draw: (ctx: Ctx, h: HookIn, tb: Box, lay: () => void) => void): void => {
  HOOKS.push({
    id,
    name,
    draw: (ctx, h) => {
      // 进场：上块从上面掉下来、下块从下面弹上来；出场反着走
      const dir = h.part === 'top' ? -1 : 1
      const off = dir * ((1 - backOut(c01(h.k), 1.7)) * h.S * 0.9 + cubicInOut(h.o) * h.S * 0.9)
      const lines: GLine[] = []
      const bigSize = Math.min(h.zone.h * 0.62, h.S * 0.16)
      if (h.text.small) lines.push({ text: h.text.small, size: bigSize * 0.5, key: false })
      if (h.text.big) lines.push({ text: h.text.big, size: bigSize, key: true })
      if (!lines.length) return
      const cx = h.zone.x + h.zone.w / 2
      const cy = h.zone.y + h.zone.h / 2
      const lay = layoutGlow(ctx, lines, cx, cy, h.zone.w * 0.92, 0.04)
      const tb = lay.box
      ctx.save()
      ctx.translate(0, off)
      ctx.globalAlpha *= c01(h.k * 5) * (1 - c01(h.o * 1.5))
      draw(ctx, h, tb, () =>
        paintGlow(ctx, lay.glyphs, h.key, h.glow, (g, n) => popJelly((h.k * 1.4 - (g.gi / Math.max(1, n)) * 0.4) / 0.6, g.line.size))
      )
      ctx.restore()
    }
  })
}
const padB = (b: Box, px: number, py: number): Box => ({ x: b.x - px, y: b.y - py, w: b.w + px * 2, h: b.h + py * 2 })

hook('h01', '光带（文字后面一条两头渐隐的暗色光带，上下两道亮线从中间拉开）', (ctx, h, tb, lay) => {
  const b = padB(tb, tb.h * 0.6, tb.h * 0.22)
  const g = ctx.createLinearGradient(b.x - b.w * 0.2, 0, b.x + b.w * 1.2, 0)
  g.addColorStop(0, 'rgba(0,0,0,0)')
  g.addColorStop(0.5, 'rgba(0,0,0,0.5)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(b.x - b.w * 0.2, b.y, b.w * 1.4, b.h)
  const w = b.w * 1.2 * cubicOut(c01(h.k * 1.2))
  ctx.save()
  ctx.shadowColor = rgba(h.key, 0.9)
  ctx.shadowBlur = h.S * 0.02
  ctx.fillStyle = rgba(h.key, 0.9)
  const cx = b.x + b.w / 2
  ctx.fillRect(cx - w / 2, b.y, w, Math.max(2, h.S * 0.003))
  ctx.fillRect(cx - w / 2, b.y + b.h, w, Math.max(2, h.S * 0.003))
  ctx.restore()
  lay()
})

hook('h02', '霓虹框（主色霓虹圆角框沿着边一笔描出来，框里一层薄暗底）', (ctx, h, tb, lay) => {
  const b = padB(tb, tb.h * 0.32, tb.h * 0.2)
  rrPath(ctx, b, b.h * 0.22)
  ctx.fillStyle = 'rgba(8,8,14,0.35)'
  ctx.fill()
  const per = 2 * (b.w + b.h)
  ctx.save()
  ctx.strokeStyle = h.key
  ctx.lineWidth = Math.max(2, h.S * 0.006)
  ctx.shadowColor = rgba(h.key, 1)
  ctx.shadowBlur = h.S * 0.03
  ctx.setLineDash([per * cubicOut(c01(h.k * 1.1)), per])
  rrPath(ctx, b, b.h * 0.22)
  ctx.stroke()
  ctx.restore()
  lay()
})

hook('h03', '聚光（文字后面一团主色柔光，没有硬边，一直轻轻呼吸）', (ctx, h, tb, lay) => {
  const cx = tb.x + tb.w / 2
  const cy = tb.y + tb.h / 2
  const r = Math.max(tb.w, tb.h) * 0.75 * (1 + Math.sin(h.t * 2.2) * 0.04)
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(1, 0.48)
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r)
  g.addColorStop(0, rgba(h.key, 0.42))
  g.addColorStop(0.55, rgba(h.key, 0.14))
  g.addColorStop(1, rgba(h.key, 0))
  ctx.fillStyle = g
  ctx.fillRect(-r, -r, r * 2, r * 2)
  ctx.restore()
  lay()
})

hook('h04', '斜切色块（一块斜着的暗色平行四边形从侧面切进来，前沿一条主色亮边）', (ctx, h, tb, lay) => {
  const b = padB(tb, tb.h * 0.45, tb.h * 0.18)
  const sk = b.h * 0.35 * (h.part === 'top' ? 1 : -1)
  const k = cubicOut(c01(h.k * 1.3))
  const slide = (1 - k) * b.w * (h.part === 'top' ? -1 : 1)
  ctx.save()
  ctx.translate(slide, 0)
  ctx.beginPath()
  ctx.moveTo(b.x + sk, b.y)
  ctx.lineTo(b.x + b.w + sk, b.y)
  ctx.lineTo(b.x + b.w - sk, b.y + b.h)
  ctx.lineTo(b.x - sk, b.y + b.h)
  ctx.closePath()
  ctx.fillStyle = 'rgba(10,10,16,0.62)'
  ctx.fill()
  ctx.shadowColor = rgba(h.key, 1)
  ctx.shadowBlur = h.S * 0.02
  ctx.strokeStyle = h.key
  ctx.lineWidth = Math.max(3, h.S * 0.007)
  ctx.beginPath()
  ctx.moveTo(b.x + sk, b.y)
  ctx.lineTo(b.x - sk, b.y + b.h)
  ctx.stroke()
  ctx.restore()
  lay()
})

hook('h05', '光点胶囊（暗色胶囊底，边上一圈小光点像跑马灯一样转）', (ctx, h, tb, lay) => {
  const b = padB(tb, tb.h * 0.42, tb.h * 0.16)
  rrPath(ctx, b, b.h / 2)
  ctx.fillStyle = 'rgba(8,8,14,0.5)'
  ctx.fill()
  const n = 36
  const per = 2 * (b.w - b.h) + Math.PI * b.h
  ctx.save()
  ctx.shadowColor = rgba(h.key, 1)
  ctx.shadowBlur = h.S * 0.012
  for (let i = 0; i < n; i += 1) {
    if (i / n > c01(h.k * 1.2)) break
    let d = ((i / n + h.t * 0.08) % 1) * per
    const r = b.h / 2
    const L = b.w - b.h
    let x: number
    let y: number
    if (d < L) {
      x = b.x + r + d
      y = b.y
    } else if ((d -= L) < Math.PI * r) {
      const a = -Math.PI / 2 + d / r
      x = b.x + b.w - r + Math.cos(a) * r
      y = b.y + r + Math.sin(a) * r
    } else if ((d -= Math.PI * r) < L) {
      x = b.x + b.w - r - d
      y = b.y + b.h
    } else {
      d -= L
      const a = Math.PI / 2 + d / r
      x = b.x + r + Math.cos(a) * r
      y = b.y + r + Math.sin(a) * r
    }
    ctx.fillStyle = i % 3 === Math.floor(h.t * 6) % 3 ? '#ffffff' : h.key
    ctx.beginPath()
    ctx.arc(x, y, Math.max(1.5, h.S * 0.004), 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
  lay()
})

hook('h06', '四角括号（四个发光的直角括号从文字中间往外张开，框住这句话）', (ctx, h, tb, lay) => {
  const e = backOut(c01(h.k * 1.2), 1.6)
  const b = padB(tb, tb.h * 0.3 * e + 2, tb.h * 0.2 * e + 2)
  const L = Math.min(b.w, b.h) * 0.28
  ctx.save()
  ctx.strokeStyle = h.key
  ctx.lineWidth = Math.max(3, h.S * 0.006)
  ctx.lineCap = 'round'
  ctx.shadowColor = rgba(h.key, 1)
  ctx.shadowBlur = h.S * 0.02
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1]
  ] as const) {
    const x = cx + (sx * b.w) / 2
    const y = cy + (sy * b.h) / 2
    ctx.beginPath()
    ctx.moveTo(x, y - sy * L)
    ctx.lineTo(x, y)
    ctx.lineTo(x - sx * L, y)
    ctx.stroke()
  }
  ctx.restore()
  lay()
})

hook('h07', '光线流（文字两边一束束细光线往外射，一直在流）', (ctx, h, tb, lay) => {
  const cy = tb.y + tb.h / 2
  ctx.save()
  ctx.lineCap = 'round'
  for (let i = 0; i < 10; i += 1) {
    const side = i % 2 ? 1 : -1
    const p = (h.t * 0.9 + hash(i) * 3) % 1
    const y = cy + (hash(i * 7) - 0.5) * tb.h * 0.9
    const x0 = side > 0 ? tb.x + tb.w + tb.h * 0.2 : tb.x - tb.h * 0.2
    const len = tb.h * (0.6 + hash(i * 3) * 0.9) * c01(h.k * 1.3)
    const xs = x0 + side * p * tb.h * 1.6
    const g = ctx.createLinearGradient(xs, 0, xs + side * len, 0)
    g.addColorStop(0, rgba(h.key, 0))
    g.addColorStop(0.5, rgba(h.key, 0.9 * Math.sin(p * Math.PI)))
    g.addColorStop(1, rgba(h.key, 0))
    ctx.strokeStyle = g
    ctx.lineWidth = Math.max(1.5, h.S * 0.004)
    ctx.beginPath()
    ctx.moveTo(xs, y)
    ctx.lineTo(xs + side * len, y)
    ctx.stroke()
  }
  ctx.restore()
  lay()
})

hook('h08', '细光环（文字后面两道很细的椭圆光环反向慢慢转，上块的光环正好绕在人头后面）', (ctx, h, tb, lay) => {
  const cx = tb.x + tb.w / 2
  const cy = tb.y + tb.h / 2
  const rx = tb.w * 0.62 * cubicOut(c01(h.k * 1.2))
  const ry = tb.h * 0.95
  ctx.save()
  ctx.strokeStyle = h.key
  ctx.shadowColor = rgba(h.key, 1)
  ctx.shadowBlur = h.S * 0.018
  ctx.lineCap = 'round'
  for (const [w, sp, a0] of [
    [0.006, 0.6, 0],
    [0.003, -0.9, 2]
  ] as const) {
    ctx.lineWidth = Math.max(1.5, h.S * w)
    const a = a0 + h.t * sp
    ctx.beginPath()
    ctx.ellipse(cx, cy, rx, ry, 0, a, a + Math.PI * 1.35)
    ctx.stroke()
  }
  ctx.restore()
  lay()
})

hook('h09', '下划光棒（大字下面一根发光的棒从左伸到右，末端一颗亮点；上块是上划线）', (ctx, h, tb, lay) => {
  const y = h.part === 'top' ? tb.y - tb.h * 0.08 : tb.y + tb.h + tb.h * 0.08
  const w = tb.w * 1.05 * cubicOut(c01(h.k * 1.2 - 0.1))
  const x = tb.x + tb.w / 2 - (tb.w * 1.05) / 2
  ctx.save()
  ctx.shadowColor = rgba(h.key, 1)
  ctx.shadowBlur = h.S * 0.025
  ctx.fillStyle = h.key
  rrPath(ctx, { x, y: y - h.S * 0.005, w: Math.max(1, w), h: h.S * 0.01 }, h.S * 0.005)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.arc(x + w, y, h.S * 0.01 * (1 + Math.sin(h.t * 8) * 0.2), 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  lay()
})

hook('h10', '巨字幽灵（大字后面一个放大两倍的空心描边幽灵字，淡淡地慢慢漂）', (ctx, h, tb, lay) => {
  const word = h.text.big || h.text.small
  if (word) {
    const size = tb.h * 1.15
    ctx.save()
    ctx.font = gFont(size)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.globalAlpha *= 0.32 * c01(h.k * 1.5)
    ctx.strokeStyle = h.key
    ctx.lineWidth = Math.max(1.5, size * 0.02)
    ctx.shadowColor = rgba(h.key, 0.8)
    ctx.shadowBlur = size * 0.08
    ctx.strokeText(word, tb.x + tb.w / 2 + Math.sin(h.t * 0.7) * size * 0.08, tb.y + tb.h / 2)
    ctx.restore()
  }
  lay()
})

hook('h11', '扫描网格（文字后面一块淡淡的网格面板，一道光从上往下扫，四角小刻度）', (ctx, h, tb, lay) => {
  const b = padB(tb, tb.h * 0.35, tb.h * 0.22)
  const k = cubicOut(c01(h.k * 1.2))
  ctx.save()
  rrPath(ctx, { ...b, y: b.y + (b.h * (1 - k)) / 2, h: b.h * k }, h.S * 0.01)
  ctx.clip()
  ctx.fillStyle = 'rgba(6,10,18,0.45)'
  ctx.fillRect(b.x, b.y, b.w, b.h)
  ctx.strokeStyle = rgba(h.key, 0.22)
  ctx.lineWidth = 1
  const cell = h.S * 0.03
  for (let x = b.x; x < b.x + b.w; x += cell) {
    ctx.beginPath()
    ctx.moveTo(x, b.y)
    ctx.lineTo(x, b.y + b.h)
    ctx.stroke()
  }
  for (let y = b.y; y < b.y + b.h; y += cell) {
    ctx.beginPath()
    ctx.moveTo(b.x, y)
    ctx.lineTo(b.x + b.w, y)
    ctx.stroke()
  }
  const sy = b.y + ((h.t * 0.7) % 1) * b.h
  const g = ctx.createLinearGradient(0, sy - b.h * 0.2, 0, sy)
  g.addColorStop(0, rgba(h.key, 0))
  g.addColorStop(1, rgba(h.key, 0.35))
  ctx.fillStyle = g
  ctx.fillRect(b.x, sy - b.h * 0.2, b.w, b.h * 0.2)
  ctx.restore()
  ctx.save()
  ctx.strokeStyle = h.key
  ctx.lineWidth = Math.max(2, h.S * 0.004)
  const L = h.S * 0.025
  for (const [x, y, sx, sy2] of [
    [b.x, b.y, 1, 1],
    [b.x + b.w, b.y, -1, 1],
    [b.x + b.w, b.y + b.h, -1, -1],
    [b.x, b.y + b.h, 1, -1]
  ] as const) {
    ctx.beginPath()
    ctx.moveTo(x + sx * L, y)
    ctx.lineTo(x, y)
    ctx.lineTo(x, y + sy2 * L)
    ctx.stroke()
  }
  ctx.restore()
  lay()
})

hook('h12', '星光迸发（字落定那一下四周迸出一圈四角星光，之后星星一闪一闪）', (ctx, h, tb, lay) => {
  const cx = tb.x + tb.w / 2
  const cy = tb.y + tb.h / 2
  const burst = c01((h.k - 0.5) * 1.6)
  ctx.save()
  for (let i = 0; i < 9; i += 1) {
    const a = (i / 9) * Math.PI * 2 + 0.4
    const rr = (0.55 + hash(i) * 0.25) * cubicOut(burst)
    const x = cx + Math.cos(a) * tb.w * rr * 0.75
    const y = cy + Math.sin(a) * tb.h * rr * 1.3
    const s = h.S * (0.012 + hash(i * 3) * 0.012) * (0.6 + 0.4 * Math.abs(Math.sin(h.t * 3 + i)))
    if (burst <= 0) continue
    ctx.fillStyle = i % 3 ? h.key : '#ffffff'
    ctx.shadowColor = rgba(h.key, 1)
    ctx.shadowBlur = s * 2
    ctx.beginPath()
    ctx.moveTo(x, y - s * 2)
    ctx.quadraticCurveTo(x, y, x + s * 2, y)
    ctx.quadraticCurveTo(x, y, x, y + s * 2)
    ctx.quadraticCurveTo(x, y, x - s * 2, y)
    ctx.quadraticCurveTo(x, y, x, y - s * 2)
    ctx.fill()
  }
  ctx.restore()
  lay()
})

export const HOOK_DESIGNS: readonly HookDesign[] = HOOKS
export const hookDesign = (id: string): HookDesign => HOOKS.find((d) => d.id === id) ?? (HOOKS[0] as HookDesign)

// ── 多素材入场（1–4 张，从上 / 从下弹进来） ─────────────────────────────

/**
 * MatsIn：picts 1–4 张；k 进场时间（秒，从这一组开始算）；o 退场进度 0..1；zone 素材区；t 整体秒数（漂动用）。
 * 每张卡：圆角 + 白细边 + 柔影，卡里素材慢慢推近。
 */
export type MatsIn = { picts: Array<Pict | null>; age: number; o: number; zone: Box; t: number; key: string; S: number }
export type MatsDesign = { id: string; name: string; draw: (ctx: Ctx, m: MatsIn) => void }
type Card = { b: Box; rot: number; from: 'top' | 'bot'; delay: number; shape?: 'round' | 'circle' }

function coverIn(ctx: Ctx, p: Pict, b: Box, z: number): void {
  const s = Math.max(b.w / Math.max(1, p.iw), b.h / Math.max(1, p.ih)) * z
  ctx.drawImage(p.img, b.x + (b.w - p.iw * s) / 2, b.y + (b.h - p.ih * s) / 2, p.iw * s, p.ih * s)
}

/** 一张卡：从 from 那边弹进来（弹簧），退场往反方向缩走 */
function drawCard(ctx: Ctx, m: MatsIn, p: Pict | null, c: Card, i: number): void {
  const u = (m.age - c.delay) / 0.55
  if (u <= 0) return
  const e = backOut(c01(u), 1.5)
  const dir = c.from === 'top' ? -1 : 1
  const dist = c.from === 'top' ? c.b.y + c.b.h + m.S * 0.1 : m.zone.y + m.zone.h * 3 - c.b.y
  const dy = (1 - e) * dist * dir + cubicInOut(m.o) * dist * dir * 0.6
  const float = Math.sin(m.t * 1.6 + i * 1.3) * m.S * 0.006
  const rot = c.rot * (1 + (1 - c01(u)) * 2) + Math.sin(m.t * 1.1 + i) * 0.008
  const sq = u < 1.4 ? Math.sin(c01(u / 1.4) * Math.PI * 2.5) * (1 - c01(u / 1.4)) * 0.08 : 0
  const cx = c.b.x + c.b.w / 2
  const cy = c.b.y + c.b.h / 2
  ctx.save()
  ctx.globalAlpha *= c01(u * 4) * (1 - c01(m.o * 1.4))
  ctx.translate(cx, cy + dy + float)
  ctx.rotate(rot)
  ctx.scale(1 - sq * 0.6, 1 + sq)
  ctx.translate(-cx, -cy)
  const r = c.shape === 'circle' ? Math.min(c.b.w, c.b.h) / 2 : Math.min(c.b.w, c.b.h) * 0.07
  const path = (): void => {
    if (c.shape === 'circle') {
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
    } else rrPath(ctx, c.b, r)
  }
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.5)'
  ctx.shadowBlur = m.S * 0.04
  ctx.shadowOffsetY = m.S * 0.012
  path()
  ctx.fillStyle = '#1a1b20'
  ctx.fill()
  ctx.restore()
  ctx.save()
  path()
  ctx.clip()
  if (p) coverIn(ctx, p, c.b, 1.04 + 0.05 * c01(m.age / 5))
  ctx.restore()
  ctx.save()
  path()
  ctx.strokeStyle = 'rgba(255,255,255,0.92)'
  ctx.lineWidth = Math.max(2, m.S * 0.005)
  ctx.stroke()
  // 落定时边上闪一圈主色光
  const flash = c01(1 - Math.abs(u - 1) * 3)
  if (flash > 0) {
    ctx.shadowColor = rgba(m.key, 1)
    ctx.shadowBlur = m.S * 0.03 * flash
    ctx.strokeStyle = rgba(m.key, flash)
    ctx.stroke()
  }
  ctx.restore()
  ctx.restore()
}

/** 素材比例装进格子 */
function fit(p: Pict | null, z: Box, f = 0.94): Box {
  const ar = p ? p.iw / Math.max(1, p.ih) : 4 / 3
  let w = z.w * f
  let h = w / ar
  if (h > z.h * f) {
    h = z.h * f
    w = h * ar
  }
  return { x: z.x + (z.w - w) / 2, y: z.y + (z.h - h) / 2, w, h }
}
const cell = (z: Box, fx: number, fy: number, fw: number, fh: number): Box => ({ x: z.x + z.w * fx, y: z.y + z.h * fy, w: z.w * fw, h: z.h * fh })
const sq = (z: Box, cx: number, cy: number, r: number): Box => {
  const m = Math.min(z.w, z.h) * r
  return { x: z.x + z.w * cx - m / 2, y: z.y + z.h * cy - m / 2, w: m, h: m }
}

const MATS: MatsDesign[] = []
const mats = (id: string, name: string, layout: (m: MatsIn, n: number) => Card[]): void => {
  MATS.push({
    id,
    name,
    draw: (ctx, m) => {
      const ps = m.picts.slice(0, 4)
      const n = Math.max(1, ps.length)
      const cards = layout(m, n)
      // 后进来的压在上面
      cards.forEach((c, i) => drawCard(ctx, m, ps[i % n] ?? null, c, i))
    }
  })
}

mats('m01', '上下夹击（第一张从上面掉下来，第二张从下面弹上来，一张一半；一张时从上面掉）', (m, n) => {
  const z = m.zone
  if (n === 1) return [{ b: fit(m.picts[0] ?? null, z), rot: -0.02, from: 'top', delay: 0 }]
  const out: Card[] = []
  for (let i = 0; i < n; i += 1) out.push({ b: fit(m.picts[i] ?? null, cell(z, 0, i / n, 1, 1 / n), 0.92), rot: i % 2 ? 0.015 : -0.015, from: i % 2 ? 'bot' : 'top', delay: i * 0.12 })
  return out
})

mats('m02', '扇形弹出（几张卡从下面一起弹上来，弹到位时摊成扇形）', (m, n) => {
  const z = m.zone
  const w = Math.min(z.w * 0.56, z.h * 0.8)
  const h = w * 1.2
  return Array.from({ length: n }, (_, i) => {
    const u = n > 1 ? i / (n - 1) - 0.5 : 0
    return { b: { x: z.x + z.w / 2 - w / 2 + u * z.w * 0.42, y: z.y + (z.h - h) / 2 + Math.abs(u) * h * 0.12, w, h }, rot: u * 0.42, from: 'bot', delay: i * 0.06 }
  })
})

mats('m03', '瀑布叠落（卡一张接一张从上面落下来，往右下错开叠成一摞）', (m, n) => {
  const z = m.zone
  const w = z.w * (n > 1 ? 0.7 : 0.9)
  const h = Math.min(z.h * (n > 1 ? 0.72 : 0.9), w * 0.75)
  return Array.from({ length: n }, (_, i) => ({
    b: { x: z.x + ((z.w - w) * i) / Math.max(1, n - 1), y: z.y + ((z.h - h) * i) / Math.max(1, n - 1), w, h },
    rot: (i % 2 ? 1 : -1) * 0.03,
    from: 'top',
    delay: i * 0.18
  }))
})

mats('m04', '三联升起（并排的几张竖卡从下面依次升起，左边先到）', (m, n) => {
  const z = m.zone
  const gap = z.w * 0.03
  const w = (z.w - gap * (n - 1)) / n
  return Array.from({ length: n }, (_, i) => ({ b: { x: z.x + i * (w + gap), y: z.y, w, h: z.h }, rot: 0, from: 'bot', delay: i * 0.12 }))
})

mats('m05', '田字交替（2×2 格子，一三格从上掉、二四格从下弹）', (m, n) => {
  const z = m.zone
  const cols = n <= 1 ? 1 : 2
  const rows = n <= 2 ? 1 : 2
  const gap = Math.min(z.w, z.h) * 0.03
  const w = (z.w - gap * (cols - 1)) / cols
  const h = (z.h - gap * (rows - 1)) / rows
  return Array.from({ length: n }, (_, i) => ({ b: { x: z.x + (i % cols) * (w + gap), y: z.y + Math.floor(i / cols) * (h + gap), w, h }, rot: 0, from: i % 2 ? 'bot' : 'top', delay: i * 0.1 }))
})

mats('m06', '发牌叠卡（卡从下面一张张飞上来叠在中间，每张转一个小角度）', (m, n) => {
  const z = m.zone
  return Array.from({ length: n }, (_, i) => ({ b: fit(m.picts[i] ?? null, z, 0.82), rot: [-0.06, 0.05, -0.02, 0.07][i] ?? 0, from: 'bot', delay: i * 0.22 }))
})

mats('m07', '竖条错落（几根竖长条一上一下交错弹进来，像百叶）', (m, n) => {
  const z = m.zone
  const k = Math.max(3, n)
  const gap = z.w * 0.02
  const w = (z.w - gap * (k - 1)) / k
  return Array.from({ length: k }, (_, i) => ({ b: { x: z.x + i * (w + gap), y: z.y + (i % 2 ? z.h * 0.06 : 0), w, h: z.h * 0.94 }, rot: 0, from: i % 2 ? 'bot' : 'top', delay: i * 0.07 }))
})

mats('m08', '一大几小（主图从上面砸下来占大半，其他小图从下面角上弹出来）', (m, n) => {
  const z = m.zone
  const main: Card = { b: fit(m.picts[0] ?? null, cell(z, 0, 0, n > 1 ? 0.78 : 1, n > 1 ? 0.84 : 1), 0.96), rot: -0.012, from: 'top', delay: 0 }
  const rest: Card[] = []
  for (let i = 1; i < n; i += 1) rest.push({ b: sq(z, 0.82, 0.25 + (i - 1) * 0.32, 0.36), rot: 0.05 * (i % 2 ? 1 : -1), from: 'bot', delay: 0.2 + i * 0.1 })
  return [main, ...rest]
})

mats('m09', '胶片升起（一条竖着的胶片带从下面升上来，素材一格格排在上面）', (m, n) => {
  const z = m.zone
  const w = Math.min(z.w * 0.62, z.h * 0.9)
  const h = (z.h - z.h * 0.03 * (n - 1)) / n
  return Array.from({ length: n }, (_, i) => ({ b: { x: z.x + (z.w - w) / 2, y: z.y + i * (h + z.h * 0.03), w, h }, rot: 0, from: 'bot', delay: i * 0.05 }))
})

mats('m10', '气泡冒出（圆形素材像气泡一样从下面一颗颗冒上来，大小不一）', (m, n) => {
  const z = m.zone
  const spots: Array<[number, number, number]> = n === 1 ? [[0.5, 0.5, 0.95]] : n === 2 ? [[0.32, 0.45, 0.62], [0.7, 0.58, 0.55]] : n === 3 ? [[0.28, 0.4, 0.55], [0.72, 0.36, 0.5], [0.5, 0.72, 0.45]] : [[0.27, 0.3, 0.48], [0.73, 0.3, 0.48], [0.27, 0.72, 0.48], [0.73, 0.72, 0.48]]
  return spots.slice(0, n).map(([x, y, r], i) => ({ b: sq(z, x, y, r), rot: 0, from: 'bot', delay: i * 0.12, shape: 'circle' }))
})

mats('m11', '斜切双屏（素材斜着并排，左边那张从上掉、右边那张从下弹，中间一道斜缝）', (m, n) => {
  const z = m.zone
  if (n === 1) return [{ b: fit(m.picts[0] ?? null, z), rot: 0.04, from: 'bot', delay: 0 }]
  const w = z.w / n
  return Array.from({ length: n }, (_, i) => ({ b: { x: z.x + i * w + w * 0.04, y: z.y + (i % 2 ? z.h * 0.08 : 0), w: w * 0.92, h: z.h * 0.92 }, rot: 0.06, from: i % 2 ? 'bot' : 'top', delay: i * 0.1 }))
})

mats('m12', '拍立得散落（白边相片从下面抛上来，歪歪地散落着停住）', (m, n) => {
  const z = m.zone
  const w = Math.min(z.w * (n > 1 ? 0.52 : 0.8), z.h * (n > 1 ? 0.7 : 0.9))
  const spots: Array<[number, number, number]> = [
    [0.3, 0.38, -0.12],
    [0.7, 0.42, 0.1],
    [0.42, 0.66, 0.06],
    [0.66, 0.7, -0.08]
  ]
  return Array.from({ length: n }, (_, i) => {
    const [x, y, r] = n === 1 ? [0.5, 0.5, -0.05] : (spots[i] as [number, number, number])
    return { b: { x: z.x + z.w * x - w / 2, y: z.y + z.h * y - w * 0.55, w, h: w * 1.1 }, rot: r, from: 'bot', delay: i * 0.15 }
  })
})

mats('m13', '上下对开（区域上一排从上掉、下一排从下弹，中间对齐成一条线）', (m, n) => {
  const z = m.zone
  const top = Math.ceil(n / 2)
  const bot = n - top
  const out: Card[] = []
  const row = (cnt: number, y: number, h: number, from: 'top' | 'bot', start: number): void => {
    const gap = z.w * 0.03
    const w = (z.w - gap * (cnt - 1)) / cnt
    for (let i = 0; i < cnt; i += 1) out.push({ b: { x: z.x + i * (w + gap), y, w, h }, rot: 0, from, delay: (start + i) * 0.08 })
  }
  if (!bot) row(top, z.y, z.h, 'top', 0)
  else {
    row(top, z.y, z.h * 0.485, 'top', 0)
    row(bot, z.y + z.h * 0.515, z.h * 0.485, 'bot', top)
  }
  return out
})

mats('m14', '弹跳排队（卡片从下面一张张跳上来，排成一行，落位时都颠一下）', (m, n) => {
  const z = m.zone
  const gap = z.w * 0.025
  const w = Math.min((z.w - gap * (n - 1)) / n, z.h * 0.9)
  const total = w * n + gap * (n - 1)
  return Array.from({ length: n }, (_, i) => ({ b: { x: z.x + (z.w - total) / 2 + i * (w + gap), y: z.y + (z.h - w * 1.15) / 2, w, h: w * 1.15 }, rot: (i % 2 ? 1 : -1) * 0.025, from: 'bot', delay: i * 0.16 }))
})

export const MATS_DESIGNS: readonly MatsDesign[] = MATS
export const matsDesign = (id: string): MatsDesign => MATS.find((d) => d.id === id) ?? (MATS[0] as MatsDesign)
