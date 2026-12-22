/**
 * 风格3「双色海报」文字入场库（t01–t50）：关键词 / 标题这种「一块大字」怎么进场。
 *
 * 每个设计拿到主字（text）、一行小字（note，窄长大写，像参考图底下那行 BARKING UP EVERY TRAIL）、
 * 出现了几秒 / 一共停几秒、放在哪块区域；主字超过 5 个字自动拆两行（上空心下实心、上小下大…各设计自己定）。
 * 退场统一（最后 0.35 秒往上缩淡）。
 */
import {
  ST,
  arrow,
  backOut,
  burstPath,
  c01,
  chunksOf,
  cleanCap,
  cloudPath,
  cubicOut,
  dotPattern,
  elasticOut,
  halftoneBox,
  heartPath,
  pawPath,
  paintLaid,
  pennant,
  ribbon,
  rgba,
  rrPath,
  scribbleRing,
  shapePath,
  speedLines,
  squiggle,
  stickerCard,
  sun,
  ticks,
  typeset,
  wobCircle,
  wobRect,
  type Box,
  type Env3,
  type FontKey,
  type GFx,
  type Laid,
  type LineIn,
  type TStyle
} from './fxR3Kit'
import { playLaid } from './fxR3Type'

export type TextIn = { text: string; note: string; age: number; life: number; zone: Box; idx: number }
export type TextDesign = { id: string; name: string; draw: (e: Env3, s: TextIn) => void }

const D: TextDesign[] = []
const add = (id: string, name: string, draw: (e: Env3, s: TextIn) => void): void => {
  D.push({ id, name, draw })
}

// ── 小工具 ───────────────────────────────────────────────────────────

const ins = (b: Box, m: number): Box => ({ x: b.x + m, y: b.y + m, w: Math.max(4, b.w - m * 2), h: Math.max(4, b.h - m * 2) })
const pad = (b: Box, px: number, py = px): Box => ({ x: b.x - px, y: b.y - py, w: b.w + px * 2, h: b.h + py * 2 })
const ctr = (b: Box): [number, number] => [b.x + b.w / 2, b.y + b.h / 2]
const main = (s: TextIn): string => cleanCap(s.text.replace(/\*\*/g, ''))
/** 主字拆行：竖屏超过 5 个字拆两行，横屏超过 8 个字拆 */
const linesOf = (e: Env3, s: TextIn): string[] => {
  const t = main(s)
  return Array.from(t).length > (e.land ? 8 : 5) ? chunksOf(t, 2) : [t]
}
/** 区域里给小字留一条（下面），返回 [主字区, 小字区] */
function split(e: Env3, s: TextIn, z0: Box, top = false): [Box, Box | null] {
  const z = ins(z0, e.S * 0.02)
  if (!s.note.trim()) return [z, null]
  const nh = Math.min(z.h * 0.16, e.S * 0.06)
  return top ? [{ ...z, y: z.y + nh * 1.3, h: z.h - nh * 1.3 }, { ...z, h: nh }] : [{ ...z, h: z.h - nh * 1.3 }, { ...z, y: z.y + z.h - nh, h: nh }]
}
/** 小字：窄长大写，副色，字距拉开，按 anim 进场 */
function note(e: Env3, s: TextIn, b: Box | null, delay = 0.3, anim = 'rise', color?: string): void {
  if (!b) return
  const laid = typeset(e.ctx, b, [{ text: s.note.toUpperCase(), font: 'cond', style: { fill: color ?? e.pal.b, stroke: e.pal.paper, sw: 0.16 }, track: 0.08 }], { cap: b.h })
  playLaid(e, laid, anim, s.age - delay, 0.4)
}
/** 主字排版：lines 每行的字效 / 字号比例由 spec(i, n) 给 */
function head(e: Env3, z: Box, texts: string[], spec: (i: number, n: number) => Omit<LineIn, 'text'>, cap = 0.3, gap = 0.04): Laid {
  return typeset(e.ctx, z, texts.map((t, i) => ({ text: t, ...spec(i, texts.length) })), { cap: e.S * cap, gap })
}
const stk = (e: Env3, c?: string, sh?: string): TStyle => ST.sticker(e.pal, c ?? e.pal.a, sh ?? e.pal.b)
const holl = (e: Env3, c?: string): TStyle => ({ ...ST.hollow(e.pal, c ?? e.pal.a), stroke: e.pal.paper, sw: 0.12, lw: 0.07 })
/** 默认两行：上空心下实心（只有一行就实心） */
const duo = (e: Env3) => (i: number, n: number): Omit<LineIn, 'text'> => (n > 1 && i === 0 ? { font: 'round', style: holl(e), scale: 0.82 } : { font: 'round', style: stk(e) })
function around(e: Env3, b: Box, sc: number, rot: number, draw: () => void, dx = 0, dy = 0): void {
  if (sc <= 0.001) return
  const ctx = e.ctx
  const [cx, cy] = ctr(b)
  ctx.save()
  ctx.translate(cx + dx, cy + dy)
  ctx.rotate(rot)
  ctx.scale(sc, sc)
  ctx.translate(-cx, -cy)
  draw()
  ctx.restore()
}
/** 最常见的写法：拆行 → 排 → 按动画进场 → 小字 */
function std(e: Env3, s: TextIn, anim: string, inDur: number, spec = duo(e), o: { cap?: number; noteAnim?: string; noteTop?: boolean; extra?: (g: { gi: number }) => GFx } = {}): Laid {
  const [z, nz] = split(e, s, s.zone, o.noteTop)
  const laid = head(e, z, linesOf(e, s), spec, o.cap ?? 0.3)
  playLaid(e, laid, anim, s.age, inDur, o.extra)
  note(e, s, nz, inDur * 0.7, o.noteAnim ?? 'rise')
  return laid
}

// ── 设计 ─────────────────────────────────────────────────────────────

add('t01', '海报标题（上空心下实心、逐字从遮罩升起，句尾一枚主色爪印盖上，底下窄长小字）', (e, s) => {
  const laid = std(e, s, 'rise', 0.55)
  const l = laid.lines[0]
  if (!l) return
  const k = c01((s.age - 0.5) / 0.3)
  const sz = l.size * 0.85
  const ctx = e.ctx
  const x = l.x + l.w + sz * 0.7
  around(e, { x: x - sz / 2, y: l.y - sz / 2, w: sz, h: sz }, backOut(k, 2.4), 0.25, () => {
    ctx.strokeStyle = e.pal.a
    ctx.lineWidth = sz * 0.07
    pawPath(ctx, x, l.y, sz)
    ctx.stroke()
  })
})

add('t02', '太阳弹字（左上角一颗太阳转着升起，主字逐字弹出）', (e, s) => {
  const laid = std(e, s, 'pop', 0.5)
  const b = laid.box
  const r = laid.size * 0.32
  sun(e, b.x - r * 0.2, b.y - r * 0.6, r, c01(s.age / 0.6), e.pal.a, s.age * 0.6, 12)
})

add('t03', '砸下来（立体叠字整块从镜头前砸到纸上，落地一抖，周围一圈冲击短线）', (e, s) => {
  const laid = std(e, s, 'stamp', 0.4, (i, n) => ({ font: 'round', style: ST.block(e.pal, i % 2 ? e.pal.b : e.pal.a, i % 2 ? e.pal.a : e.pal.b), scale: n > 1 && i === 0 ? 0.8 : 1 }))
  const b = laid.box
  const k = c01((s.age - 0.36) / 0.35)
  if (k > 0 && k < 1) ticks(e, b.x + b.w / 2, b.y + b.h / 2, Math.max(b.w, b.h) * 0.58, laid.size * 0.5, 12, 0, Math.PI * 2 * 0.92, k * 1.6, e.pal.b, Math.max(3, laid.size * 0.05))
})

add('t04', '一个个掉下来（字从上面掉下来弹几下）', (e, s) => {
  std(e, s, 'drop', 0.8)
})

add('t05', '燕尾旗挥出（旗杆升起来，主色燕尾旗飘开写着主字，小字在旗下）', (e, s) => {
  const [z, nz] = split(e, s, s.zone)
  const t = main(s)
  const fh = Math.min(z.h * 0.42, e.S * 0.16)
  const fw = Math.min(z.w * 0.8, fh * (1.1 + Array.from(t).length * 0.7))
  const x = z.x + (z.w - fw) / 2
  const y = z.y + (z.h - fh * 2.2) / 2 + fh * 0.2
  const k = c01(s.age / 0.6)
  pennant(e, x, y, fw, fh, k, e.pal.a, '', e.pal.paper, s.age * 3.2)
  if (k > 0.45) {
    const laid = typeset(e.ctx, { x: x + fw * 0.06, y: y + fh * 0.1, w: fw * 0.74, h: fh * 0.8 }, [{ text: t, font: 'round', style: ST.paperOn(e.pal) }], { cap: fh * 0.66 })
    const wv = (g: { cx: number }): GFx => ({ dy: Math.sin(s.age * 3.2 + ((g.cx - x) / fw) * 3.2) * fh * 0.12 * ((g.cx - x) / fw) })
    playLaid(e, laid, 'ghost', s.age - 0.4, 0.3, (g) => wv(g))
  }
  note(e, s, nz, 0.6)
})

add('t06', '错版合版（副色版从右下错开一大截，滑回来和主色版严丝合缝）', (e, s) => {
  const k = cubicOut(c01((s.age - 0.05) / 0.6))
  std(e, s, 'ghost', 0.35, (i, n) => ({ font: 'round', style: { ...ST.misregOn(e.pal), sdx: 0.06 + (1 - k) * 0.9, sdy: 0.05 + (1 - k) * 0.5 }, scale: n > 1 && i === 0 ? 0.82 : 1 }))
})

add('t07', '横幅展开（主色燕尾横幅从中间拉开，纸色主字浮出来，上面一行小字）', (e, s) => {
  const [z, nz] = split(e, s, s.zone, true)
  const laid = head(e, ins(z, z.w * 0.1), [main(s)], () => ({ font: 'round', style: ST.paperOn(e.pal) }), 0.2)
  const b = pad(laid.box, laid.size * 0.45, laid.size * 0.18)
  ribbon(e, b, c01(s.age / 0.4), e.pal.a, e.pal.b)
  playLaid(e, laid, 'pop', s.age - 0.25, 0.4)
  note(e, s, nz, 0.4, 'drop')
})

add('t08', '爆炸贴（背后一枚大锯齿爆炸贴转着弹出，主字从中间炸开）', (e, s) => {
  const [z, nz] = split(e, s, s.zone)
  const laid = head(e, ins(z, z.w * 0.14), linesOf(e, s), () => ({ font: 'round', style: stk(e, e.pal.paper, e.pal.b) }), 0.24)
  const b = laid.box
  const [cx, cy] = ctr(b)
  const r = Math.max(b.w, b.h) * 0.66
  const ctx = e.ctx
  around(e, b, backOut(c01(s.age / 0.4), 2.2), s.age * 0.25, () => {
    ctx.fillStyle = e.pal.b
    burstPath(e, cx + e.S * 0.01, cy + e.S * 0.012, r, 18, 0.82, 0, 2)
    ctx.fill()
    ctx.fillStyle = e.pal.a
    burstPath(e, cx, cy, r, 18, 0.82, 0, 3)
    ctx.fill()
  })
  playLaid(e, { ...laid, lines: laid.lines.map((l) => ({ ...l, style: { fill: e.pal.paper, stroke: e.pal.b, sw: 0.12 } })) }, 'burst', s.age - 0.15, 0.45)
  note(e, s, nz, 0.5)
})

add('t09', '打字机（一个字一个字打出来，后面跟一块闪烁的主色光标）', (e, s) => {
  const laid = std(e, s, 'type', 0.7, (i, n) => ({ font: 'round', style: stk(e, i % 2 ? e.pal.a : e.pal.b, i % 2 ? e.pal.b : e.pal.a), scale: n > 1 && i === 0 ? 0.8 : 1 }))
  const shown = Math.min(laid.n, Math.floor(c01(s.age / 0.7) * laid.n * 1.05))
  let gi = 0
  for (const l of laid.lines)
    for (const g of l.glyphs) {
      gi += 1
      if (gi === Math.max(1, shown) && (Math.floor(s.age * 3) % 2 === 0 || s.age < 0.7)) {
        e.ctx.fillStyle = e.pal.a
        e.ctx.fillRect(g.cx + g.w / 2 + l.size * 0.08, l.y - l.size * 0.42, l.size * 0.14, l.size * 0.84)
      }
    }
})

add('t10', '翻牌（每个字横向翻过来，翻的时候露出副色背面）', (e, s) => {
  std(e, s, 'flip', 0.7)
})

add('t11', '转着弹进（每个字转着放大进来）', (e, s) => {
  std(e, s, 'spin', 0.6)
})

add('t12', '果冻（圆滚滚的字压扁拉长几下才站稳）', (e, s) => {
  std(e, s, 'jelly', 0.7, (i, n) => ({ font: 'round', style: stk(e, i % 2 ? e.pal.b : e.pal.a, i % 2 ? e.pal.a : e.pal.b), scale: n > 1 && i === 0 ? 0.85 : 1 }))
})

add('t13', '急刹（整块从右边远处冲进来急停，后面拖三道速度线）', (e, s) => {
  const laid = std(e, s, 'dash', 0.45, (i, n) => ({ font: 'round', style: ST.misregOn(e.pal), scale: n > 1 && i === 0 ? 0.82 : 1 }))
  speedLines(e, laid.box, -1, c01(s.age / 0.45) * 0.999, e.pal.b, 4)
})

add('t14', '拉链合拢（单数字从上、双数字从下合到一起）', (e, s) => {
  std(e, s, 'zipper', 0.6)
})

add('t15', '长出来（字从底下一点点长高，脚下一道副色地平线）', (e, s) => {
  const laid = std(e, s, 'grow', 0.6)
  const b = laid.box
  const k = cubicOut(c01(s.age / 0.4))
  const ctx = e.ctx
  ctx.strokeStyle = e.pal.b
  ctx.lineCap = 'round'
  ctx.lineWidth = Math.max(3, laid.size * 0.05)
  ctx.beginPath()
  ctx.moveTo(b.x + b.w / 2 - (b.w / 2 + laid.size * 0.3) * k, b.y + b.h + laid.size * 0.12)
  ctx.lineTo(b.x + b.w / 2 + (b.w / 2 + laid.size * 0.3) * k, b.y + b.h + laid.size * 0.12)
  ctx.stroke()
})

add('t16', '窄体拉伸（窄长立体字横着拉得很宽，一下弹回）', (e, s) => {
  std(e, s, 'stretch', 0.5, () => ({ font: 'cond', style: ST.block(e.pal), track: 0.03 }), { cap: 0.36 })
})

add('t17', '橡皮筋（整行像橡皮筋拉开再弹回原位）', (e, s) => {
  std(e, s, 'rubber', 0.7)
})

add('t18', '滚进来（每个字像轮子一样从左边滚到位）', (e, s) => {
  std(e, s, 'roll', 0.6, (i, n) => ({ font: 'round', style: ST.misregOn(e.pal), scale: n > 1 && i === 0 ? 0.82 : 1 }))
})

add('t19', '吊牌摆进（主字写在一块挂着两根绳的牌子上，牌子摆几下停住）', (e, s) => {
  const [z, nz] = split(e, s, s.zone)
  const ctx = e.ctx
  const laid = head(e, ins(z, z.w * 0.12), linesOf(e, s), () => ({ font: 'round', style: ST.paperOn(e.pal) }), 0.2)
  const b = pad(laid.box, laid.size * 0.45, laid.size * 0.3)
  const px = b.x + b.w / 2
  const py = z.y
  const rot = (1 - elasticOut(c01(s.age / 0.9))) * 0.8 + Math.sin(s.age * 2.4) * 0.02
  ctx.save()
  ctx.translate(px, py)
  ctx.rotate(rot)
  ctx.translate(-px, -py)
  ctx.strokeStyle = e.pal.b
  ctx.lineWidth = Math.max(2, e.S * 0.004)
  ctx.beginPath()
  ctx.moveTo(px, py)
  ctx.lineTo(b.x + b.w * 0.2, b.y)
  ctx.moveTo(px, py)
  ctx.lineTo(b.x + b.w * 0.8, b.y)
  ctx.stroke()
  ctx.fillStyle = e.pal.a
  ctx.beginPath()
  ctx.arc(px, py, e.S * 0.008, 0, Math.PI * 2)
  ctx.fill()
  stickerCard(e, b, { fill: e.pal.b, shadow: e.pal.a, r: laid.size * 0.2, sd: 0.01 })
  paintLaid(e, laid)
  ctx.restore()
  note(e, s, nz, 0.6)
})

add('t20', '灯泡招牌（主字空心描边，四周一圈小灯泡跑马灯一样闪）', (e, s) => {
  const [z, nz] = split(e, s, s.zone)
  const ctx = e.ctx
  const laid = head(e, ins(z, z.w * 0.1), linesOf(e, s), () => ({ font: 'round', style: { fill: e.pal.paper, line: e.pal.a, lw: 0.08, shadow: e.pal.b, sdx: 0.05, sdy: 0.05 } }), 0.22)
  const b = pad(laid.box, laid.size * 0.45, laid.size * 0.32)
  const k = c01(s.age / 0.3)
  around(e, b, backOut(k), 0, () => {
    stickerCard(e, b, { fill: e.pal.ink, shadow: e.pal.a, r: laid.size * 0.25, sd: 0.01 })
  })
  const per = 2 * (b.w + b.h)
  const nb = Math.max(12, Math.round(per / (laid.size * 0.35)))
  for (let i = 0; i < nb; i += 1) {
    if (i / nb > c01(s.age / 0.6)) break
    let d = (i / nb) * per
    let x = b.x
    let y = b.y
    if (d < b.w) x += d
    else if ((d -= b.w) < b.h) {
      x += b.w
      y += d
    } else if ((d -= b.h) < b.w) {
      x += b.w - d
      y += b.h
    } else {
      d -= b.w
      y += b.h - d
    }
    const on = (i + Math.floor(s.age * 6)) % 3 !== 0
    ctx.fillStyle = on ? '#ffe9a8' : rgba(e.pal.paper, 0.35)
    ctx.beginPath()
    ctx.arc(x, y, laid.size * 0.07, 0, Math.PI * 2)
    ctx.fill()
  }
  playLaid(e, laid, 'blink', s.age - 0.15, 0.6)
  note(e, s, nz, 0.6)
})

add('t21', '乱码定格（每个字在别的字之间乱跳几下，依次定住）', (e, s) => {
  std(e, s, 'shuffle', 0.7)
})

add('t22', '蹦蹦跳（每个字蹦起来落下，脚下影子跟着缩放）', (e, s) => {
  const laid = std(e, s, 'hop', 0.7)
  const ctx = e.ctx
  const k = s.age / 0.7
  for (const l of laid.lines)
    for (const g of l.glyphs) {
      const n = Math.max(1, laid.n)
      const d = 0.65 / Math.max(1, n - 1)
      const ki = c01((k - g.gi * d) / 0.35)
      if (ki <= 0) continue
      const up = Math.sin(ki * Math.PI)
      ctx.fillStyle = rgba(e.pal.b, 0.25 * (1 - up * 0.6))
      ctx.beginPath()
      ctx.ellipse(g.cx, l.y + l.size * 0.62, g.w * 0.42 * (1 - up * 0.4), l.size * 0.07, 0, 0, Math.PI * 2)
      ctx.fill()
    }
})

add('t23', '随手乱贴（字一个个歪着掉下来落定，主色副色交替）', (e, s) => {
  std(e, s, 'tossed', 0.75, (i, n) => ({ font: 'round', style: stk(e), scale: n > 1 && i === 0 ? 0.85 : 1, track: 0.05 }), { extra: (g) => ({ fill: g.gi % 2 ? e.pal.b : e.pal.a }) })
})

add('t24', '心跳（字跳两下，旁边冒出几颗小心心往上飘）', (e, s) => {
  const laid = std(e, s, 'beat', 0.6)
  const ctx = e.ctx
  const b = laid.box
  for (let i = 0; i < 4; i += 1) {
    const t0 = 0.3 + i * 0.18
    const k = c01((s.age - t0) / 1.4)
    if (k <= 0 || k >= 1) continue
    const x = b.x + b.w * (i % 2 ? 1.04 : -0.04) + Math.sin(k * 6 + i) * laid.size * 0.15
    const y = b.y + b.h * 0.6 - k * laid.size * 1.6
    ctx.globalAlpha = 1 - k
    ctx.fillStyle = i % 2 ? e.pal.a : e.pal.b
    heartPath(ctx, x, y, laid.size * 0.32 * backOut(c01(k * 4)))
    ctx.fill()
  }
  ctx.globalAlpha = 1
})

add('t25', '原地哆嗦（字原地抖着亮起来，两边几道抖动短线）', (e, s) => {
  const laid = std(e, s, 'shake', 0.55)
  const b = laid.box
  const k = c01(s.age / 0.8)
  const lw = Math.max(3, laid.size * 0.05)
  if (k < 1) {
    ticks(e, b.x - laid.size * 0.15, b.y + b.h / 2, laid.size * 0.2, laid.size * 0.3, 3, Math.PI * 0.85, Math.PI * 1.15, k * 2, e.pal.b, lw)
    ticks(e, b.x + b.w + laid.size * 0.15, b.y + b.h / 2, laid.size * 0.2, laid.size * 0.3, 3, -Math.PI * 0.15, Math.PI * 0.15, k * 2, e.pal.b, lw)
  }
})

add('t26', '中间炸开（字从中间往两边炸开归位，散出一圈彩色圆点）', (e, s) => {
  const laid = std(e, s, 'burst', 0.55)
  const b = laid.box
  const [cx, cy] = ctr(b)
  const k = c01(s.age / 0.8)
  const ctx = e.ctx
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2
    const r = (Math.max(b.w, b.h) * 0.4 + laid.size * 0.6) * cubicOut(k)
    const rr = laid.size * 0.12 * (1 - k)
    if (rr < 0.5) continue
    ctx.fillStyle = i % 3 === 0 ? e.pal.b : e.pal.a
    ctx.beginPath()
    ctx.arc(cx + Math.cos(a) * r * 1.2, cy + Math.sin(a) * r * 0.7, rr, 0, Math.PI * 2)
    ctx.fill()
  }
})

add('t27', '斜着落（字从左上往右下一个个落位）', (e, s) => {
  std(e, s, 'cascade', 0.6)
})

add('t28', '逐字盖章（每个字一个个从大砸下来，落点溅几滴墨）', (e, s) => {
  const laid = std(e, s, 'stampEach', 0.7, (i, n) => ({ font: 'heavy', style: stk(e), scale: n > 1 && i === 0 ? 0.85 : 1 }))
  const ctx = e.ctx
  const k = s.age / 0.7
  const n = Math.max(1, laid.n)
  for (const l of laid.lines)
    for (const g of l.glyphs) {
      const ki = c01((k - g.gi * (0.7 / Math.max(1, n - 1))) / 0.3)
      if (ki < 0.6 || ki >= 1) continue
      const u = (ki - 0.6) / 0.4
      ctx.fillStyle = rgba(e.pal.b, 1 - u)
      for (let j = 0; j < 4; j += 1) {
        const a = j * 1.6 + g.gi
        ctx.beginPath()
        ctx.arc(g.cx + Math.cos(a) * l.size * (0.5 + u * 0.4), l.y + Math.sin(a) * l.size * (0.5 + u * 0.4), l.size * 0.05, 0, Math.PI * 2)
        ctx.fill()
      }
    }
})

add('t29', '整行落地（整块字从上面掉下来，落地扬起两团小灰）', (e, s) => {
  const laid = std(e, s, 'dropLine', 0.6, (i, n) => ({ font: 'round', style: ST.block(e.pal), scale: n > 1 && i === 0 ? 0.82 : 1 }))
  const b = laid.box
  const k = c01((s.age - 0.22) / 0.5)
  if (k > 0 && k < 1) {
    const ctx = e.ctx
    ctx.fillStyle = rgba(e.pal.b, 0.4 * (1 - k))
    for (const side of [-1, 1])
      for (let j = 0; j < 3; j += 1) {
        const x = b.x + b.w / 2 + side * (b.w / 2 + laid.size * (0.1 + k * 0.5 + j * 0.2))
        ctx.beginPath()
        ctx.arc(x, b.y + b.h - laid.size * (0.1 + j * 0.08), laid.size * (0.12 + k * 0.1), 0, Math.PI * 2)
        ctx.fill()
      }
  }
})

add('t30', '落地压扁（每个字跳起来、落地压扁一下再弹回）', (e, s) => {
  std(e, s, 'squash', 0.7)
})

add('t31', '挂着晃（字一个个像挂着的小牌，一直轻轻晃）', (e, s) => {
  std(e, s, 'dangle', 0.6)
})

add('t32', '云上漂（背后一朵纸色云飘进来，字浮在云上轻轻上下漂）', (e, s) => {
  const [z, nz] = split(e, s, s.zone)
  const ctx = e.ctx
  const laid = head(e, ins(z, z.w * 0.14), linesOf(e, s), duo(e), 0.24)
  const b = laid.box
  const [cx, cy] = ctr(b)
  const k = cubicOut(c01(s.age / 0.5))
  ctx.save()
  ctx.translate((1 - k) * -e.W * 0.4, Math.sin(s.age * 1.6) * laid.size * 0.05)
  ctx.globalAlpha *= k
  ctx.fillStyle = e.pal.soft
  cloudPath(ctx, cx + e.S * 0.01, cy + e.S * 0.012, b.w * 1.35, b.h * 1.5)
  ctx.fill()
  ctx.fillStyle = e.pal.paper
  cloudPath(ctx, cx, cy, b.w * 1.35, b.h * 1.5)
  ctx.fill()
  ctx.strokeStyle = e.pal.b
  ctx.lineWidth = e.S * 0.005
  ctx.stroke()
  ctx.restore()
  playLaid(e, laid, 'float', s.age - 0.2, 0.5)
  note(e, s, nz, 0.5)
})

add('t33', '螺旋旋入（每个字转着圈从外面旋进来）', (e, s) => {
  std(e, s, 'spiral', 0.7)
})

add('t34', '压下来（瘦高的字被一下压成正常，弹两下）', (e, s) => {
  std(e, s, 'press', 0.6)
})

add('t35', '网点圆垫底（背后一大块主色网点圆慢慢长大，字从虚影收紧）', (e, s) => {
  const [z, nz] = split(e, s, s.zone)
  const laid = head(e, ins(z, z.w * 0.08), linesOf(e, s), duo(e), 0.28)
  const b = laid.box
  const [cx, cy] = ctr(b)
  const r = Math.max(b.w, b.h) * 0.6 * backOut(c01(s.age / 0.6), 1.4)
  if (r > 1) {
    const ctx = e.ctx
    ctx.save()
    wobCircle(e, cx + laid.size * 0.2, cy, r, 0.01, 7)
    ctx.clip()
    halftoneBox(e, { x: cx + laid.size * 0.2 - r, y: cy - r, w: r * 2, h: r * 2 }, rgba(e.pal.a, 0.5), e.S * 0.02, 'r')
    ctx.restore()
  }
  playLaid(e, laid, 'ghost', s.age - 0.1, 0.5)
  note(e, s, nz, 0.5)
})

add('t36', '上下翻滚（每个字上下翻一圈落位）', (e, s) => {
  std(e, s, 'tumble', 0.7)
})

add('t37', '两行升起（上一行窄长副色小字、下一行超大主色贴纸字，从遮罩里依次升起）', (e, s) => {
  const [z, nz] = split(e, s, s.zone)
  const ls = linesOf(e, s)
  const laid = head(e, z, ls, (i, n) => (n > 1 && i === 0 ? { font: 'cond', style: stk(e, e.pal.b, e.pal.a), scale: 0.5, track: 0.06 } : { font: 'round', style: stk(e) }), 0.32, 0.02)
  playLaid(e, laid, 'rise', s.age, 0.6)
  note(e, s, nz, 0.5)
})

add('t38', '圆章弧字（一枚主色圆章转着盖下来，主字沿着上半圈排成弧）', (e, s) => {
  const z = ins(s.zone, e.S * 0.02)
  const ctx = e.ctx
  const [cx, cy] = ctr(z)
  const R = Math.min(z.w, z.h) * 0.45
  const k = c01(s.age / 0.5)
  const t = main(s)
  around(e, z, backOut(k, 1.8), (1 - cubicOut(k)) * -2, () => {
    ctx.fillStyle = e.pal.b
    wobCircle(e, cx + e.S * 0.008, cy + e.S * 0.01, R, 0.006, 1)
    ctx.fill()
    ctx.fillStyle = e.pal.a
    wobCircle(e, cx, cy, R, 0.006, 2)
    ctx.fill()
    ctx.strokeStyle = e.pal.paper
    ctx.lineWidth = R * 0.025
    ctx.beginPath()
    ctx.arc(cx, cy, R * 0.86, 0, Math.PI * 2)
    ctx.stroke()
    pawPath(ctx, cx, cy + R * 0.12, R * 0.62)
    ctx.fillStyle = e.pal.paper
    ctx.fill()
  })
  const chars = Array.from(t)
  const n = chars.length
  const size = Math.min(R * 0.3, ((R * 0.72 * Math.PI * 0.9) / Math.max(1, n)) * 0.95)
  const span = Math.min(Math.PI * 0.95, (n * size * 1.05) / (R * 0.72))
  chars.forEach((ch, i) => {
    const ki = c01((s.age - 0.3 - i * 0.05) / 0.3)
    if (ki <= 0) return
    const a = -Math.PI / 2 - span / 2 + (span * (i + 0.5)) / n
    ctx.save()
    ctx.translate(cx + Math.cos(a) * R * 0.66, cy + Math.sin(a) * R * 0.66)
    ctx.rotate(a + Math.PI / 2)
    ctx.scale(backOut(ki), backOut(ki))
    paintLaid(e, typeset(ctx, { x: -size, y: -size / 2, w: size * 2, h: size }, [{ text: ch, font: 'round', style: ST.paperOn(e.pal) }], { cap: size }))
    ctx.restore()
  })
  if (s.note.trim()) {
    const nb: Box = { x: cx - R * 0.6, y: cy + R * 0.48, w: R * 1.2, h: R * 0.18 }
    paintLaid(e, typeset(ctx, nb, [{ text: s.note.toUpperCase(), font: 'cond', style: ST.paperOn(e.pal), track: 0.08 }], { cap: nb.h }), () => ({ a: c01((s.age - 0.6) / 0.3) }))
  }
})

add('t39', '大贴纸（主字印在一张圆角大贴纸上，贴纸转着拍上来，网点投影）', (e, s) => {
  const [z, nz] = split(e, s, s.zone)
  const ctx = e.ctx
  const laid = head(e, ins(z, z.w * 0.12), linesOf(e, s), (i, n) => ({ font: 'round', style: ST.solid(n > 1 && i === 0 ? e.pal.b : e.pal.a), scale: n > 1 && i === 0 ? 0.8 : 1 }), 0.22)
  const b = pad(laid.box, laid.size * 0.5, laid.size * 0.35)
  const k = c01(s.age / 0.45)
  around(e, b, backOut(k, 1.8), -0.04 + (1 - cubicOut(k)) * 0.5, () => {
    ctx.save()
    ctx.translate(e.S * 0.014, e.S * 0.016)
    wobRect(e, b, laid.size * 0.3, 0.002, 4)
    ctx.fillStyle = dotPattern(ctx, e.pal.b, e.S * 0.011, 0.38) ?? e.pal.b
    ctx.fill()
    ctx.restore()
    stickerCard(e, b, { fill: e.pal.paper, edge: e.pal.b, r: laid.size * 0.3, lw: 0.006 })
    paintLaid(e, laid)
  })
  note(e, s, nz, 0.45)
})

add('t40', '色块推出（每行先刷出一条色块，字跟着从左边滑进来）', (e, s) => {
  const [z, nz] = split(e, s, s.zone)
  const ctx = e.ctx
  const laid = head(e, ins(z, z.w * 0.06), linesOf(e, s), () => ({ font: 'round', style: ST.paperOn(e.pal) }), 0.26, 0.3)
  laid.lines.forEach((l, i) => {
    const k = cubicOut(c01((s.age - i * 0.12) / 0.4))
    const b = pad({ x: l.x, y: l.y - l.size / 2, w: l.w, h: l.size }, l.size * 0.3, l.size * 0.1)
    ctx.fillStyle = e.pal.ink
    wobRect(e, { x: b.x + e.S * 0.008, y: b.y + e.S * 0.01, w: b.w * k, h: b.h }, l.size * 0.08, 0.0015, i * 5)
    ctx.fill()
    ctx.fillStyle = i % 2 ? e.pal.b : e.pal.a
    wobRect(e, { ...b, w: b.w * k }, l.size * 0.08, 0.0015, i * 5 + 1)
    ctx.fill()
  })
  playLaid(e, laid, 'slideL', s.age - 0.12, 0.45)
  note(e, s, nz, 0.5)
})

add('t41', '网点字长大（纸色字里压满主色网点，副色描边，整块弹性放大）', (e, s) => {
  std(e, s, 'elastic', 0.8, (i, n) => ({ font: 'round', style: ST.dotted(e.pal), scale: n > 1 && i === 0 ? 0.82 : 1 }))
})

add('t42', '箭头点名（一道手绘大箭头从左下甩过来指着字，字弹出）', (e, s) => {
  const [z, nz] = split(e, s, s.zone)
  const laid = head(e, { x: z.x + z.w * 0.18, y: z.y, w: z.w * 0.78, h: z.h }, linesOf(e, s), duo(e), 0.26)
  const b = laid.box
  const lw = Math.max(4, laid.size * 0.07)
  arrow(e, z.x + z.w * 0.02, b.y + b.h * 1.05, b.x - lw * 2, b.y + b.h * 0.45, -0.35, c01(s.age / 0.4), e.pal.b, lw)
  playLaid(e, laid, 'pop', s.age - 0.3, 0.45)
  note(e, s, nz, 0.6)
})

add('t43', '圈起来（字出来后被主色手绘圈狠狠圈一圈）', (e, s) => {
  const laid = std(e, s, 'pop', 0.45, (i, n) => ({ font: 'round', style: stk(e, e.pal.b, e.pal.a), scale: n > 1 && i === 0 ? 0.82 : 1 }))
  scribbleRing(e, pad(laid.box, laid.size * 0.45, laid.size * 0.35), c01((s.age - 0.35) / 0.5), e.pal.a, Math.max(4, laid.size * 0.08))
})

add('t44', '波浪升起（字像波浪一样涌上来，底下一道波浪线画过去）', (e, s) => {
  const laid = std(e, s, 'wave', 0.6)
  const b = laid.box
  squiggle(e, b.x, b.y + b.h + laid.size * 0.22, b.w, laid.size * 0.09, c01((s.age - 0.3) / 0.5), e.pal.b, Math.max(3, laid.size * 0.06), Math.max(3, Math.round(b.w / laid.size)))
})

add('t45', '大气泡（一个纸色大对话气泡弹出来，主字在里面蹦）', (e, s) => {
  const [z, nz] = split(e, s, s.zone)
  const ctx = e.ctx
  const laid = head(e, ins(z, z.w * 0.14), linesOf(e, s), (i, n) => ({ font: 'round', style: ST.solid(n > 1 && i === 0 ? e.pal.b : e.pal.a), scale: n > 1 && i === 0 ? 0.8 : 1 }), 0.22)
  const b = pad(laid.box, laid.size * 0.55, laid.size * 0.4)
  const k = c01(s.age / 0.35)
  around(e, b, backOut(k, 2.2), 0, () => {
    const path = (ox: number, oy: number): void => {
      wobRect(e, { ...b, x: b.x + ox, y: b.y + oy }, b.h * 0.4, 0.0015, 9)
      ctx.moveTo(b.x + b.w * 0.24 + ox, b.y + b.h - 2 + oy)
      ctx.lineTo(b.x + b.w * 0.14 + ox, b.y + b.h * 1.35 + oy)
      ctx.lineTo(b.x + b.w * 0.38 + ox, b.y + b.h - 2 + oy)
    }
    path(e.S * 0.01, e.S * 0.012)
    ctx.fillStyle = e.pal.a
    ctx.fill()
    path(0, 0)
    ctx.fillStyle = e.pal.paper
    ctx.fill()
    ctx.strokeStyle = e.pal.b
    ctx.lineWidth = e.S * 0.006
    ctx.lineJoin = 'round'
    ctx.stroke()
  })
  playLaid(e, laid, 'hop', s.age - 0.2, 0.55)
  note(e, s, nz, 0.5)
})

add('t46', '大票根（主字印在一张票根上，票根从下面翻上来，左边撕口虚线）', (e, s) => {
  const [z, nz] = split(e, s, s.zone)
  const ctx = e.ctx
  const laid = head(e, ins(z, z.w * 0.16), linesOf(e, s), () => ({ font: 'round', style: ST.solid(e.pal.b) }), 0.2)
  const b = pad(laid.box, laid.size * 0.8, laid.size * 0.4)
  const k = c01(s.age / 0.5)
  const c = Math.max(0.02, cubicOut(k))
  ctx.save()
  ctx.translate(0, b.y + b.h)
  ctx.scale(1, c)
  ctx.translate(0, -(b.y + b.h))
  ctx.save()
  ctx.translate(e.S * 0.01, e.S * 0.012)
  shapePath(e, 'ticket', b)
  ctx.fillStyle = e.pal.a
  ctx.fill()
  ctx.restore()
  shapePath(e, 'ticket', b)
  ctx.fillStyle = e.pal.paper
  ctx.fill()
  ctx.strokeStyle = e.pal.b
  ctx.lineWidth = e.S * 0.005
  ctx.stroke()
  ctx.setLineDash([e.S * 0.012, e.S * 0.009])
  ctx.beginPath()
  ctx.moveTo(b.x + laid.size * 0.45, b.y + b.h * 0.12)
  ctx.lineTo(b.x + laid.size * 0.45, b.y + b.h * 0.88)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.restore()
  if (k > 0.5) playLaid(e, laid, 'pop', s.age - 0.3, 0.4)
  note(e, s, nz, 0.6)
})

add('t47', '便签手写（一张歪贴的便签拍上来，手写体主字一笔笔写出来）', (e, s) => {
  const [z, nz] = split(e, s, s.zone)
  const ctx = e.ctx
  const laid = head(e, ins(z, z.w * 0.16), linesOf(e, s), () => ({ font: 'hand', style: ST.solid(e.pal.ink) }), 0.2)
  const b = pad(laid.box, laid.size * 0.6, laid.size * 0.5)
  const k = c01(s.age / 0.3)
  around(e, b, k < 1 ? 1 + Math.pow(1 - k, 2) * 0.6 : 1, 0.035, () => {
    ctx.globalAlpha *= c01(k * 3)
    stickerCard(e, b, { fill: e.pal.soft, shadow: rgba(e.pal.ink, 0.25), r: e.S * 0.006, sd: 0.01 })
    ctx.fillStyle = rgba(e.pal.paper, 0.8)
    ctx.save()
    ctx.translate(b.x + b.w / 2, b.y)
    ctx.rotate(-0.06)
    ctx.fillRect(-b.w * 0.15, -b.h * 0.08, b.w * 0.3, b.h * 0.16)
    ctx.restore()
    playLaid(e, laid, 'type', s.age - 0.2, 0.7)
  })
  note(e, s, nz, 0.7)
})

add('t48', '竖排掉落（主字竖着一个字一行排，从上往下一个个掉进来）', (e, s) => {
  const [z, nz] = split(e, s, s.zone)
  const chars = Array.from(main(s)).slice(0, 8)
  const laid = typeset(e.ctx, z, chars.map((c, i) => ({ text: c, font: 'round' as FontKey, style: stk(e, i % 2 ? e.pal.b : e.pal.a, i % 2 ? e.pal.a : e.pal.b) })), { cap: e.S * 0.18, gap: -0.04 })
  playLaid(e, laid, 'drop', s.age, 0.8)
  note(e, s, nz, 0.7)
})

add('t49', '上下错开合（每个字的上半截从左、下半截从右滑过来拼成一个字）', (e, s) => {
  const [z, nz] = split(e, s, s.zone)
  const laid = head(e, z, linesOf(e, s), duo(e), 0.3)
  const n = Math.max(1, laid.n)
  const off = (g: { gi: number }, sgn: number, l: { size: number }): number => {
    const ki = c01((s.age / 0.6 - (g.gi * 0.5) / Math.max(1, n - 1)) / 0.5)
    return sgn * (1 - cubicOut(ki)) * l.size * 3
  }
  paintLaid(e, laid, (g, l) => ({ dx: off(g, -1, l), clipBot: 0.02, a: c01(s.age * 4) }))
  paintLaid(e, laid, (g, l) => ({ dx: off(g, 1, l), clipTop: 0, a: c01(s.age * 4) }))
  note(e, s, nz, 0.6)
})

add('t50', '滚筒刷出（一根副色滚筒从左往右滚过去，滚过的地方露出主字）', (e, s) => {
  const [z, nz] = split(e, s, s.zone)
  const ctx = e.ctx
  const laid = head(e, z, linesOf(e, s), duo(e), 0.3)
  const b = pad(laid.box, laid.size * 0.2, laid.size * 0.2)
  const k = cubicOut(c01(s.age / 0.6))
  const x = b.x + b.w * k
  ctx.save()
  ctx.beginPath()
  ctx.rect(b.x - laid.size, b.y - laid.size, x - b.x + laid.size, b.h + laid.size * 2)
  ctx.clip()
  paintLaid(e, laid)
  ctx.restore()
  if (k < 1) {
    ctx.fillStyle = e.pal.b
    rrPath(ctx, { x: x - laid.size * 0.12, y: b.y - laid.size * 0.1, w: laid.size * 0.24, h: b.h + laid.size * 0.2 }, laid.size * 0.12)
    ctx.fill()
    ctx.strokeStyle = e.pal.b
    ctx.lineWidth = Math.max(3, laid.size * 0.05)
    ctx.beginPath()
    ctx.moveTo(x, b.y + b.h + laid.size * 0.1)
    ctx.lineTo(x + laid.size * 0.4, b.y + b.h + laid.size * 0.6)
    ctx.lineTo(x + laid.size * 0.4, b.y + b.h + laid.size * 1.2)
    ctx.stroke()
  }
  note(e, s, nz, 0.6)
})

// ── 导出 ─────────────────────────────────────────────────────────────

export const TEXT_DESIGNS: readonly TextDesign[] = D
const BY = new Map(D.map((d) => [d.id, d]))
export const textDesign = (id: string): TextDesign | undefined => BY.get(id)

/** 画一块大字：退场统一（最后 0.35 秒往上缩淡） */
export function drawText(e: Env3, id: string, s: TextIn): void {
  const d = BY.get(id) ?? (D[0] as TextDesign)
  if (!s.text.trim()) return
  const o = c01((s.age - (s.life - 0.35)) / 0.35)
  if (o >= 1) return
  const ctx = e.ctx
  ctx.save()
  if (o > 0) {
    const cx = s.zone.x + s.zone.w / 2
    const cy = s.zone.y + s.zone.h / 2
    ctx.globalAlpha *= 1 - cubicOut(o)
    ctx.translate(cx, cy - o * e.S * 0.04)
    ctx.scale(1 - 0.12 * o, 1 - 0.12 * o)
    ctx.translate(-cx, -cy)
  }
  d.draw(e, s)
  ctx.restore()
}
