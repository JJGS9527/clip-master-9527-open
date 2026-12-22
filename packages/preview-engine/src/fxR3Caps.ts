/**
 * 风格3「双色海报」字幕动画库（c01–c50）：不是字幕轨上那种一行字，每句话都当一小块海报字来排、来动。
 *
 * 每个设计拿到一句话（引擎从时间线字幕收进来的 __sub）、它出现了几秒 / 一共几秒、放在哪块区域，
 * 自己决定拆几行、哪段做重点、用什么字效（贴纸字 / 空心字 / 错版套印 / 立体叠层 / 网点字）、怎么进场、读到哪亮到哪。
 * 退场统一很快（最后 0.14 秒缩一点淡掉），下一句紧跟着出来。
 * 所有设计都带纸色厚边或底块，压在画面上、纸上都看得清。
 */
import {
  ST,
  arrow,
  autoChunks,
  backOut,
  c01,
  chunksOf,
  cleanCap,
  cubicOut,
  dotPattern,
  heartPath,
  hotIndex,
  jit,
  pawPath,
  paintLaid,
  readOf,
  ribbon,
  rgba,
  rrPath,
  scribbleRing,
  speedLines,
  squiggle,
  stag,
  stickerCard,
  sun,
  ticks,
  typeset,
  wobRect,
  type Box,
  type Env3,
  type FontKey,
  type Laid,
  type LineIn,
  type TStyle
} from './fxR3Kit'
import { playLaid, readHop, readTint } from './fxR3Type'

export type CapIn = { text: string; t: number; d: number; zone: Box; idx: number }
export type CapDesign = { id: string; name: string; draw: (e: Env3, s: CapIn) => void }

const D: CapDesign[] = []
const add = (id: string, name: string, draw: (e: Env3, s: CapIn) => void): void => {
  D.push({ id, name, draw })
}

// ── 小工具 ───────────────────────────────────────────────────────────

const inset = (b: Box, m: number): Box => ({ x: b.x + m, y: b.y + m, w: Math.max(4, b.w - m * 2), h: Math.max(4, b.h - m * 2) })
/**
 * 海报字排法：超过 6 个字（横屏 9 个）拆成上下两行，重点那行（带数字的 / 最后一段）大、另一行小一号——
 * 一句话排成一小块字，而不是字幕条那样一长行。single = 只排一行（弧排、挂绳、打字光标这类要一整行的设计）。
 * 字号不超过短边的 0.13，也不超过区域高的 capMul（一行时）。
 */
function one(e: Env3, s: CapIn, font: FontKey, style: TStyle, o: { capMul?: number; text?: string; sx?: number; track?: number; zone?: Box; single?: boolean } = {}): Laid {
  const z = inset(o.zone ?? s.zone, e.S * 0.022)
  const text = o.text ?? cleanCap(s.text)
  const parts = !o.single && Array.from(text).length > (e.land ? 9 : 6) ? chunksOf(text, 2) : [text]
  const hot = hotIndex(parts)
  const lines: LineIn[] = parts.map((p, i) => ({ text: p, font, style, sx: o.sx, track: o.track, scale: parts.length > 1 && i !== hot ? 0.74 : 1 }))
  const cap = parts.length > 1 ? e.S * 0.17 : Math.min(z.h * (o.capMul ?? 0.62) * 1.25, e.S * 0.14)
  return typeset(e.ctx, z, lines, { cap, gap: 0.04 })
}
/** 几行（每行一个 LineIn） */
function many(e: Env3, s: CapIn, lines: LineIn[], o: { cap?: number; gap?: number; align?: 'left' | 'center' | 'right'; zone?: Box } = {}): Laid {
  const z = inset(o.zone ?? s.zone, e.S * 0.022)
  return typeset(e.ctx, z, lines, { cap: o.cap ?? e.S * 0.16, gap: o.gap ?? 0.1, align: o.align })
}
const rd = (s: CapIn): number => readOf(s.t, s.d)
/** 两段（太短就一段） */
const two = (text: string): string[] => (Array.from(cleanCap(text)).length >= 5 ? chunksOf(text, 2) : [cleanCap(text)])
const padBox = (b: Box, px: number, py: number): Box => ({ x: b.x - px, y: b.y - py, w: b.w + px * 2, h: b.h + py * 2 })

// ── 设计 ─────────────────────────────────────────────────────────────

add('c01', '贴纸弹字（圆粗体 + 纸色厚边 + 副色硬投影，逐字弹出）', (e, s) => {
  playLaid(e, one(e, s, 'round', ST.sticker(e.pal)), 'pop', s.t, 0.34)
})

add('c02', '空心压实心（上一行空心描边字、下一行实心粗字，参考图标题那样，从遮罩里升起）', (e, s) => {
  const [a, b] = two(s.text)
  const lines: LineIn[] = b
    ? [
      { text: a as string, font: 'round', style: { ...ST.hollow(e.pal), stroke: e.pal.paper, sw: 0.14 }, scale: 0.8 },
      { text: b, font: 'round', style: ST.sticker(e.pal) }
    ]
    : [{ text: a as string, font: 'round', style: ST.sticker(e.pal) }]
  playLaid(e, many(e, s, lines, { gap: 0.02 }), 'rise', s.t, 0.4)
})

add('c03', '错版套印（副色版先错开一大截，两版对齐那一下字就落定）', (e, s) => {
  const k = cubicOut(c01(s.t / 0.42))
  const st: TStyle = { ...ST.misregOn(e.pal), sdx: 0.06 + (1 - k) * 0.5, sdy: 0.05 - (1 - k) * 0.25 }
  playLaid(e, one(e, s, 'round', st), 'ghost', s.t, 0.3)
})

add('c04', '窄长色条（窄长大写字压在副色长条上，色条从左边刷出来）', (e, s) => {
  const laid = one(e, s, 'cond', ST.paperOn(e.pal), { capMul: 0.5, track: 0.04 })
  const k = c01(s.t / 0.3)
  const b = padBox(laid.box, laid.size * 0.35, laid.size * 0.16)
  const ctx = e.ctx
  ctx.save()
  ctx.fillStyle = e.pal.a
  ctx.translate(e.S * 0.008, e.S * 0.01)
  wobRect(e, { ...b, w: b.w * cubicOut(k) }, e.S * 0.006, 0.0015, 5)
  ctx.fill()
  ctx.restore()
  ctx.fillStyle = e.pal.b
  wobRect(e, { ...b, w: b.w * cubicOut(k) }, e.S * 0.006, 0.0015, 6)
  ctx.fill()
  playLaid(e, laid, 'slideL', s.t - 0.08, 0.34)
})

add('c05', '读到变色（整句副色贴纸字，读到的字变主色、正在读的那个蹦一下）', (e, s) => {
  const laid = one(e, s, 'round', ST.sticker(e.pal, e.pal.b, e.pal.a))
  const r = rd(s)
  const hop = readHop(r, laid.n)
  playLaid(e, laid, 'pop', s.t, 0.3, (g, l) => ({ ...hop(g, l), fill: g.gi < r * laid.n + 0.5 ? e.pal.a : e.pal.b }))
})

add('c06', '一个个掉下来（字从上面掉进来弹两下，正在读的字跳起来）', (e, s) => {
  const laid = one(e, s, 'round', ST.sticker(e.pal))
  playLaid(e, laid, 'drop', s.t, 0.5, readHop(rd(s), laid.n))
})

add('c07', '斜贴胶带（一条浅色胶带斜着贴上，深色字跟着滑进来）', (e, s) => {
  const ctx = e.ctx
  const laid = one(e, s, 'round', ST.solid(e.pal.ink), { capMul: 0.5 })
  const k = c01(s.t / 0.28)
  const b = padBox(laid.box, laid.size * 0.5, laid.size * 0.22)
  ctx.save()
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  ctx.translate(cx, cy)
  ctx.rotate(-0.045)
  ctx.translate(-cx, -cy)
  // 胶带：两头锯齿
  const w = b.w * cubicOut(k)
  ctx.beginPath()
  const teeth = 6
  ctx.moveTo(b.x, b.y)
  ctx.lineTo(b.x + w, b.y)
  for (let i = 0; i <= teeth; i += 1) ctx.lineTo(b.x + w + (i % 2 ? b.h * 0.08 : 0), b.y + (b.h * i) / teeth)
  ctx.lineTo(b.x, b.y + b.h)
  for (let i = teeth; i >= 0; i -= 1) ctx.lineTo(b.x - (i % 2 ? b.h * 0.08 : 0), b.y + (b.h * i) / teeth)
  ctx.closePath()
  ctx.fillStyle = rgba(e.pal.soft, 0.96)
  ctx.fill()
  const pat = dotPattern(ctx, rgba(e.pal.a, 0.35), e.S * 0.009)
  if (pat) {
    ctx.fillStyle = pat
    ctx.fill()
  }
  playLaid(e, laid, 'slideL', s.t - 0.06, 0.34)
  ctx.restore()
})

add('c08', '对话气泡（纸色气泡带副色边和小尾巴，弹出来，字跟着蹦）', (e, s) => {
  const ctx = e.ctx
  const laid = one(e, s, 'round', ST.solid(e.pal.b), { capMul: 0.46 })
  const k = backOut(c01(s.t / 0.3), 2.2)
  const b = padBox(laid.box, laid.size * 0.6, laid.size * 0.32)
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(k, k)
  ctx.translate(-cx, -cy)
  const draw = (): void => {
    wobRect(e, b, b.h * 0.5, 0.0015, 8)
    ctx.moveTo(b.x + b.w * 0.2, b.y + b.h - 2)
    ctx.lineTo(b.x + b.w * 0.14, b.y + b.h + b.h * 0.45)
    ctx.lineTo(b.x + b.w * 0.3, b.y + b.h - 2)
  }
  ctx.fillStyle = e.pal.a
  ctx.save()
  ctx.translate(e.S * 0.008, e.S * 0.01)
  draw()
  ctx.fill()
  ctx.restore()
  draw()
  ctx.fillStyle = e.pal.paper
  ctx.fill()
  ctx.strokeStyle = e.pal.b
  ctx.lineWidth = e.S * 0.005
  ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.restore()
  playLaid(e, laid, 'hop', s.t - 0.1, 0.4)
})

add('c09', '燕尾横幅（主色横幅从中间展开，两头副色燕尾，纸色字浮现）', (e, s) => {
  const laid = one(e, s, 'round', ST.paperOn(e.pal), { capMul: 0.46 })
  const b = padBox(laid.box, laid.size * 0.45, laid.size * 0.2)
  ribbon(e, b, c01(s.t / 0.3), e.pal.a, e.pal.b)
  playLaid(e, laid, 'ghost', s.t - 0.12, 0.3)
})

add('c10', '立体叠字（主色字往右下叠出副色厚度，整行砸下来）', (e, s) => {
  playLaid(e, one(e, s, 'round', ST.block(e.pal)), 'dropLine', s.t, 0.45)
})

add('c11', '网点字（纸色字里压主色网点 + 副色描边，从底下长出来）', (e, s) => {
  playLaid(e, one(e, s, 'round', ST.dotted(e.pal)), 'grow', s.t, 0.38)
})

add('c12', '阶梯两行（上一行窄长小字、下一行粗字错开右移，斜着依次落下）', (e, s) => {
  const [a, b] = two(s.text)
  const lines: LineIn[] = b
    ? [
      { text: a as string, font: 'cond', style: ST.sticker(e.pal, e.pal.b, e.pal.a), scale: 0.62, align: 'left', track: 0.03 },
      { text: b, font: 'round', style: ST.sticker(e.pal), align: 'left', dx: 0.6 }
    ]
    : [{ text: a as string, font: 'round', style: ST.sticker(e.pal) }]
  const z = inset(s.zone, e.S * 0.022)
  const laid = typeset(e.ctx, { x: z.x + z.w * 0.06, y: z.y, w: z.w * 0.82, h: z.h }, lines, { cap: e.S * 0.15, gap: 0.04, align: 'left' })
  playLaid(e, laid, 'cascade', s.t, 0.42)
})

add('c13', '重点段放大（拆成几段，重点那段大一倍、主色，其他段副色小字）', (e, s) => {
  const ch = autoChunks(s.text)
  const hot = hotIndex(ch)
  const lines: LineIn[] = ch.map((c, i) => ({ text: c, font: 'round', style: i === hot ? ST.sticker(e.pal) : ST.sticker(e.pal, e.pal.b, e.pal.a), scale: i === hot ? 1 : 0.58 }))
  playLaid(e, many(e, s, lines, { gap: 0.02 }), 'pop', s.t, 0.4)
})

add('c14', '打字机光标（一个个打出来，句尾主色方块光标一闪一闪）', (e, s) => {
  const laid = one(e, s, 'round', ST.sticker(e.pal, e.pal.b, e.pal.a))
  const k = s.t / 0.55
  playLaid(e, laid, 'type', s.t, 0.55)
  const shown = Math.min(laid.n, Math.floor(c01(k) * laid.n * 1.05))
  const target = Math.max(0, shown - 1)
  const line = laid.lines.find((l) => l.glyphs.some((x) => x.gi === target)) ?? laid.lines[0]
  if (!line) return
  const g = line.glyphs.find((x) => x.gi === target)
  const x = g ? g.cx + g.w / 2 + line.size * 0.12 : line.x
  if (Math.floor(s.t * 3) % 2 === 0 || k < 1) {
    const ctx = e.ctx
    ctx.fillStyle = e.pal.a
    ctx.fillRect(x, line.y - line.size * 0.42, line.size * 0.16, line.size * 0.84)
  }
})

add('c15', '翻牌字块（每个字一块纸色小方牌，挨个翻过来）', (e, s) => {
  const laid = one(e, s, 'round', ST.solid(e.pal.b), { capMul: 0.5, track: 0.28 })
  const ctx = e.ctx
  const k = s.t / 0.5
  for (const l of laid.lines)
    for (const g of l.glyphs) {
      const ki = stag(k, g.gi, laid.n, 0.6)
      if (ki <= 0) continue
      const c = Math.abs(Math.cos((1 - cubicOut(ki)) * Math.PI))
      const sz = l.size * 1.22
      ctx.save()
      ctx.translate(g.cx, l.y)
      ctx.scale(Math.max(0.02, c), 1)
      ctx.fillStyle = e.pal.a
      rrPath(ctx, { x: -sz / 2 + l.size * 0.07, y: -sz / 2 + l.size * 0.09, w: sz, h: sz }, sz * 0.16)
      ctx.fill()
      ctx.fillStyle = e.pal.paper
      rrPath(ctx, { x: -sz / 2, y: -sz / 2, w: sz, h: sz }, sz * 0.16)
      ctx.fill()
      ctx.strokeStyle = e.pal.b
      ctx.lineWidth = Math.max(1.5, l.size * 0.05)
      ctx.stroke()
      ctx.restore()
    }
  playLaid(e, laid, 'flip', s.t, 0.5)
})

add('c16', '圆点字珠（每个字落在一颗主色 / 副色交替的圆点里，弹出来）', (e, s) => {
  const laid = one(e, s, 'round', ST.paperOn(e.pal), { capMul: 0.46, track: 0.3 })
  const ctx = e.ctx
  const k = s.t / 0.4
  for (const l of laid.lines)
    for (const g of l.glyphs) {
      const ki = stag(k, g.gi, laid.n, 0.6)
      const sc = backOut(ki, 2.4)
      if (sc <= 0) continue
      const r = l.size * 0.68 * sc
      ctx.fillStyle = e.pal.ink
      ctx.beginPath()
      ctx.arc(g.cx + l.size * 0.06, l.y + l.size * 0.08, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = g.gi % 2 ? e.pal.b : e.pal.a
      ctx.beginPath()
      ctx.arc(g.cx, l.y, r, 0, Math.PI * 2)
      ctx.fill()
    }
  playLaid(e, laid, 'pop', s.t - 0.06, 0.4)
})

add('c17', '波浪起伏（字像波浪一样升起来、一直轻轻起伏，下面画一道波浪线）', (e, s) => {
  const laid = one(e, s, 'round', ST.sticker(e.pal))
  playLaid(e, laid, 'wave', s.t, 0.45)
  const b = laid.box
  squiggle(e, b.x + b.w * 0.1, b.y + b.h + laid.size * 0.3, b.w * 0.8, laid.size * 0.08, c01((s.t - 0.2) / 0.4), e.pal.b, Math.max(2, laid.size * 0.07), 5)
})

add('c18', '盖章（主色双线框 + 字从很大砸下来，落地一抖，框歪一点）', (e, s) => {
  const ctx = e.ctx
  const laid = one(e, s, 'heavy', ST.solid(e.pal.a), { capMul: 0.45 })
  const k = c01(s.t / 0.3)
  const sc = 1 + Math.pow(1 - k, 2) * 1.6
  const b = padBox(laid.box, laid.size * 0.38, laid.size * 0.24)
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  ctx.save()
  ctx.globalAlpha *= c01(k * 3)
  ctx.translate(cx, cy)
  ctx.rotate(-0.05)
  ctx.scale(sc, sc)
  ctx.translate(-cx, -cy)
  ctx.fillStyle = rgba(e.pal.paper, 0.92)
  rrPath(ctx, b, laid.size * 0.12)
  ctx.fill()
  ctx.strokeStyle = e.pal.a
  ctx.lineWidth = laid.size * 0.08
  ctx.stroke()
  ctx.lineWidth = laid.size * 0.03
  rrPath(ctx, padBox(b, -laid.size * 0.12, -laid.size * 0.12), laid.size * 0.08)
  ctx.stroke()
  paintLaid(e, laid)
  ctx.restore()
})

add('c19', '急刹滑入（整行从右边飞进来急停，左边拖几道速度线）', (e, s) => {
  const laid = one(e, s, 'round', ST.misregOn(e.pal))
  const k = c01(s.t / 0.32)
  playLaid(e, laid, 'dash', s.t, 0.32)
  speedLines(e, padBox(laid.box, 0, -laid.size * 0.1), -1, k * 0.999, e.pal.b, 3)
})

add('c20', '笑脸弧排（一句话排成往上翘的弧线，逐字弹出）', (e, s) => {
  const laid = one(e, s, 'round', ST.sticker(e.pal), { capMul: 0.52, single: true })
  const l = laid.lines[0]
  if (!l) return
  const cx = l.x + l.w / 2
  const half = Math.max(1, l.w / 2)
  const bend = l.size * 0.55
  playLaid(e, laid, 'pop', s.t, 0.38, (g) => {
    const u = (g.cx - cx) / half
    return { dy: u * u * -bend + bend * 0.5, rot: Math.atan(-2 * u * (bend / half)) }
  })
})

add('c21', '双色交替（主色副色一个字一个字交替，挨个蹦上来）', (e, s) => {
  const laid = one(e, s, 'round', ST.sticker(e.pal))
  playLaid(e, laid, 'hop', s.t, 0.42, (g) => ({ fill: g.gi % 2 ? e.pal.b : e.pal.a }))
})

add('c22', '马克笔底（字底下主色粗笔刷从左刷到右，深色字升上来）', (e, s) => {
  const ctx = e.ctx
  const laid = one(e, s, 'round', { fill: e.pal.ink, stroke: e.pal.paper, sw: 0.1 }, { capMul: 0.52 })
  const b = laid.box
  const k = cubicOut(c01(s.t / 0.32))
  ctx.save()
  ctx.strokeStyle = rgba(e.pal.a, 0.85)
  ctx.lineCap = 'round'
  ctx.lineWidth = laid.size * 0.62
  ctx.beginPath()
  const y = b.y + b.h * 0.62
  ctx.moveTo(b.x - laid.size * 0.2, y + jit(e, 1) * 2)
  ctx.lineTo(b.x - laid.size * 0.2 + (b.w + laid.size * 0.4) * k, y - laid.size * 0.05 + jit(e, 2) * 2)
  ctx.stroke()
  ctx.restore()
  playLaid(e, laid, 'rise', s.t - 0.1, 0.36)
})

add('c23', '圈出重点（重点那段被主色手绘圈圈住，其他字副色）', (e, s) => {
  const ch = two(s.text)
  const hot = hotIndex(ch)
  const lines: LineIn[] = ch.map((c, i) => ({ text: c, font: 'round', style: ST.sticker(e.pal, i === hot ? e.pal.a : e.pal.b, i === hot ? e.pal.b : e.pal.a), scale: i === hot ? 1 : 0.7 }))
  const laid = many(e, s, lines, { gap: 0.16 })
  playLaid(e, laid, 'pop', s.t, 0.36)
  const l = laid.lines[Math.min(hot, laid.lines.length - 1)]
  if (l) scribbleRing(e, padBox({ x: l.x, y: l.y - l.size / 2, w: l.w, h: l.size }, l.size * 0.3, l.size * 0.22), c01((s.t - 0.25) / 0.45), e.pal.a, Math.max(2, l.size * 0.06))
})

add('c24', '卡拉OK变色（副色字跟着读的进度一个个染成主色，下面一道进度线）', (e, s) => {
  const laid = one(e, s, 'round', ST.sticker(e.pal, e.pal.b, e.pal.a))
  const r = rd(s)
  playLaid(e, laid, 'rise', s.t, 0.3, readTint(r, laid.n, e.pal.a, e.pal.b))
  const b = laid.box
  const ctx = e.ctx
  ctx.fillStyle = e.pal.a
  ctx.fillRect(b.x, b.y + b.h + laid.size * 0.2, b.w * r, Math.max(2, laid.size * 0.07))
})

add('c25', '太阳升起（句首一颗主色小太阳转着升起来，字从遮罩里升起）', (e, s) => {
  const laid = one(e, s, 'round', ST.sticker(e.pal, e.pal.b, e.pal.a), { zone: { ...s.zone, x: s.zone.x + s.zone.h * 0.5, w: s.zone.w - s.zone.h * 0.5 } })
  const b = laid.box
  const r = laid.size * 0.36
  sun(e, b.x - r * 2.3, b.y + b.h / 2 - (1 - backOut(c01(s.t / 0.4))) * laid.size, r, c01(s.t / 0.5), e.pal.a, s.t * 0.8, 10)
  playLaid(e, laid, 'rise', s.t - 0.06, 0.36)
})

add('c26', '闪光短线（字转着放大进来，两头冒出一圈闪光短线）', (e, s) => {
  const laid = one(e, s, 'round', ST.sticker(e.pal), { capMul: 0.56 })
  playLaid(e, laid, 'spin', s.t, 0.38)
  const b = laid.box
  const k = c01((s.t - 0.25) / 0.35)
  const lw = Math.max(2, laid.size * 0.07)
  ticks(e, b.x - laid.size * 0.1, b.y + b.h / 2, laid.size * 0.35, laid.size * 0.3, 3, Math.PI * 0.8, Math.PI * 1.2, k, e.pal.b, lw)
  ticks(e, b.x + b.w + laid.size * 0.1, b.y + b.h / 2, laid.size * 0.35, laid.size * 0.3, 3, -Math.PI * 0.2, Math.PI * 0.2, k, e.pal.b, lw)
})

add('c27', '双色窄条（两行窄长字各压一条色条，一条从左一条从右推进来）', (e, s) => {
  const ctx = e.ctx
  const ch = two(s.text)
  const lines: LineIn[] = ch.map((c) => ({ text: c, font: 'cond', style: ST.paperOn(e.pal), track: 0.04 }))
  const laid = many(e, s, lines, { gap: 0.32 })
  laid.lines.forEach((l, i) => {
    const k = cubicOut(c01((s.t - i * 0.08) / 0.3))
    const b = padBox({ x: l.x, y: l.y - l.size / 2, w: l.w, h: l.size }, l.size * 0.3, l.size * 0.1)
    const dir = i % 2 ? 1 : -1
    ctx.save()
    ctx.translate(dir * (1 - k) * e.W * 0.6, 0)
    ctx.fillStyle = i % 2 ? e.pal.b : e.pal.a
    wobRect(e, b, l.size * 0.06, 0.0015, i * 9)
    ctx.fill()
    ctx.restore()
  })
  playLaid(e, laid, 'slideL', s.t - 0.06, 0.34)
})

add('c28', '票根（纸色票根带副色虚线边，斜着弹进来，字在里面）', (e, s) => {
  const ctx = e.ctx
  const laid = one(e, s, 'round', ST.solid(e.pal.b), { capMul: 0.44 })
  const b = padBox(laid.box, laid.size * 0.8, laid.size * 0.36)
  const k = c01(s.t / 0.36)
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  ctx.save()
  ctx.translate(cx, cy + (1 - backOut(k)) * laid.size * 1.5)
  ctx.rotate(-0.035 + (1 - cubicOut(k)) * 0.2)
  ctx.translate(-cx, -cy)
  ctx.globalAlpha *= c01(k * 4)
  const notch = b.h * 0.18
  const path = (): void => {
    ctx.beginPath()
    ctx.moveTo(b.x, b.y)
    ctx.lineTo(b.x + b.w, b.y)
    ctx.arc(b.x + b.w, cy, notch, -Math.PI / 2, Math.PI / 2, true)
    ctx.lineTo(b.x + b.w, b.y + b.h)
    ctx.lineTo(b.x, b.y + b.h)
    ctx.arc(b.x, cy, notch, Math.PI / 2, -Math.PI / 2, true)
    ctx.closePath()
  }
  ctx.save()
  ctx.translate(e.S * 0.008, e.S * 0.01)
  path()
  ctx.fillStyle = e.pal.a
  ctx.fill()
  ctx.restore()
  path()
  ctx.fillStyle = e.pal.paper
  ctx.fill()
  ctx.setLineDash([e.S * 0.012, e.S * 0.008])
  ctx.strokeStyle = e.pal.b
  ctx.lineWidth = e.S * 0.004
  rrPath(ctx, padBox(b, -notch * 0.5, -notch * 0.4), notch * 0.3)
  ctx.stroke()
  ctx.setLineDash([])
  paintLaid(e, laid)
  ctx.restore()
})

add('c29', '橡皮筋（整行像橡皮筋一样拉开再弹回，立体叠字）', (e, s) => {
  playLaid(e, one(e, s, 'round', ST.block(e.pal, e.pal.b, e.pal.a)), 'rubber', s.t, 0.5)
})

add('c30', '随手贴（字一个个掉下来歪歪扭扭落定，颜色交替）', (e, s) => {
  const laid = one(e, s, 'round', ST.sticker(e.pal), { capMul: 0.56, track: 0.06 })
  playLaid(e, laid, 'tossed', s.t, 0.48, (g) => ({ fill: g.gi % 3 === 1 ? e.pal.b : e.pal.a }))
})

add('c31', '上下拉链（单数字从上、双数字从下合拢）', (e, s) => {
  playLaid(e, one(e, s, 'round', ST.sticker(e.pal, e.pal.a, e.pal.b)), 'zipper', s.t, 0.4)
})

add('c32', '果冻字（副色贴纸字压扁拉长几下才站稳）', (e, s) => {
  playLaid(e, one(e, s, 'round', ST.sticker(e.pal, e.pal.b, e.pal.a)), 'jelly', s.t, 0.5)
})

add('c33', '多米诺（窄长字躺着一个个立起来）', (e, s) => {
  playLaid(e, one(e, s, 'cond', ST.sticker(e.pal), { track: 0.06, capMul: 0.66 }), 'domino', s.t, 0.5)
})

add('c34', '滚进来（字像轮子一样从左边滚到位）', (e, s) => {
  playLaid(e, one(e, s, 'round', ST.misregOn(e.pal)), 'roll', s.t, 0.45)
})

add('c35', '灯牌闪亮（空心描边字一个个闪两下亮起来，带副色错版影）', (e, s) => {
  const st: TStyle = { fill: e.pal.paper, line: e.pal.a, lw: 0.08, stroke: e.pal.paper, sw: 0.14, shadow: e.pal.b, sdx: 0.05, sdy: 0.05 }
  playLaid(e, one(e, s, 'round', st), 'blink', s.t, 0.5)
})

add('c36', '乱码定格（每个字先在句子里乱跳几下再定住）', (e, s) => {
  playLaid(e, one(e, s, 'round', ST.sticker(e.pal)), 'shuffle', s.t, 0.55)
})

add('c37', '爪印跟读（字下面一串小爪印跟着读的进度往前走）', (e, s) => {
  const laid = one(e, s, 'round', ST.sticker(e.pal, e.pal.b, e.pal.a), { capMul: 0.54 })
  playLaid(e, laid, 'pop', s.t, 0.32)
  const b = laid.box
  const r = rd(s)
  const steps = Math.max(3, Math.round(b.w / (laid.size * 0.7)))
  const ctx = e.ctx
  ctx.fillStyle = e.pal.a
  for (let i = 0; i < steps; i += 1) {
    if (i / steps > r) break
    const x = b.x + (b.w * (i + 0.5)) / steps
    const y = b.y + b.h + laid.size * (i % 2 ? 0.32 : 0.52)
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(Math.PI / 2 + (i % 2 ? -0.2 : 0.2))
    pawPath(ctx, 0, 0, laid.size * 0.32)
    ctx.fill()
    ctx.restore()
  }
})

add('c38', '箭头点题（上一行小字，一道手绘箭头弯过去指着下面的重点段）', (e, s) => {
  const ch = two(s.text)
  if (ch.length < 2) {
    playLaid(e, one(e, s, 'round', ST.sticker(e.pal)), 'pop', s.t, 0.34)
    return
  }
  const z = inset(s.zone, e.S * 0.022)
  const laid = typeset(
    e.ctx,
    { x: z.x + z.w * 0.14, y: z.y, w: z.w * 0.8, h: z.h },
    [
      { text: ch[0] as string, font: 'hand', style: ST.inkOn(e.pal), scale: 0.6, align: 'left' },
      { text: ch[1] as string, font: 'round', style: ST.sticker(e.pal), align: 'left', dx: 0.4 }
    ],
    { cap: e.S * 0.15, gap: 0.08, align: 'left' }
  )
  playLaid(e, laid, 'pop', s.t, 0.36)
  const l2 = laid.lines[1]
  if (l2) {
    const x1 = l2.x - l2.size * 0.15
    arrow(e, x1 - l2.size * 0.9, l2.y - l2.size * 0.9, x1, l2.y, 0.35, c01((s.t - 0.1) / 0.35), e.pal.b, Math.max(2, l2.size * 0.06))
  }
})

add('c39', '便签条（浅色便签歪着贴上来，顶上一截胶带，手写体字打出来）', (e, s) => {
  const ctx = e.ctx
  const laid = one(e, s, 'hand', ST.solid(e.pal.ink), { capMul: 0.48 })
  const b = padBox(laid.box, laid.size * 0.55, laid.size * 0.38)
  const k = c01(s.t / 0.3)
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(0.03)
  ctx.scale(backOut(k), backOut(k))
  ctx.translate(-cx, -cy)
  stickerCard(e, b, { fill: e.pal.soft, shadow: rgba(e.pal.ink, 0.25), r: e.S * 0.006, sd: 0.008, salt: 3 })
  ctx.fillStyle = rgba(e.pal.paper, 0.75)
  ctx.save()
  ctx.translate(cx, b.y)
  ctx.rotate(-0.08)
  ctx.fillRect(-b.h * 0.6, -b.h * 0.14, b.h * 1.2, b.h * 0.28)
  ctx.restore()
  ctx.restore()
  playLaid(e, laid, 'type', s.t - 0.15, 0.5)
})

add('c40', '空心对版（空心描边字先出来，副色实心版从旁边滑过来对齐）', (e, s) => {
  const z = s.zone
  const laid = one(e, s, 'round', { fill: e.pal.paper, stroke: e.pal.paper, sw: 0.16 }, { zone: z })
  const k = cubicOut(c01((s.t - 0.1) / 0.36))
  // 副色实心版（错开一点是套印感）
  paintLaid(e, { ...laid, lines: laid.lines.map((l) => ({ ...l, style: { fill: e.pal.b } })) }, () => ({ dx: (1 - k) * laid.size * 3 + laid.size * 0.06, dy: laid.size * 0.06, a: k }))
  playLaid(e, { ...laid, lines: laid.lines.map((l) => ({ ...l, style: { line: e.pal.a, lw: 0.08 } })) }, 'pop', s.t, 0.3)
})

add('c41', '分段胶囊（拆成几段，每段一个主色 / 副色胶囊，依次弹出来）', (e, s) => {
  const ctx = e.ctx
  const ch = autoChunks(s.text)
  const lines: LineIn[] = ch.map((c) => ({ text: c, font: 'round', style: ST.paperOn(e.pal) }))
  const laid = many(e, s, lines, { gap: 0.42, cap: e.S * 0.1 })
  laid.lines.forEach((l, i) => {
    const k = backOut(c01((s.t - i * 0.12) / 0.3), 2)
    if (k <= 0) return
    const b = padBox({ x: l.x, y: l.y - l.size / 2, w: l.w, h: l.size }, l.size * 0.45, l.size * 0.18)
    const cx = b.x + b.w / 2
    ctx.save()
    ctx.translate(cx, l.y)
    ctx.rotate((i % 2 ? 1 : -1) * 0.03)
    ctx.scale(k, k)
    ctx.translate(-cx, -l.y)
    stickerCard(e, b, { fill: i % 2 ? e.pal.b : e.pal.a, shadow: e.pal.ink, r: b.h / 2, sd: 0.006, salt: i * 4 })
    ctx.restore()
  })
  playLaid(e, laid, 'pop', s.t - 0.08, 0.4)
})

add('c42', '心跳小心心（字跳两下，句尾一颗主色心跟着跳）', (e, s) => {
  const laid = one(e, s, 'round', ST.sticker(e.pal, e.pal.b, e.pal.a), { zone: { ...s.zone, w: s.zone.w - s.zone.h * 0.5 } })
  playLaid(e, laid, 'beat', s.t, 0.45)
  const b = laid.box
  const ctx = e.ctx
  const k = c01((s.t - 0.2) / 0.3)
  const pulse = 1 + Math.max(0, Math.sin(s.t * 7)) * 0.15
  const hs = laid.size * 0.8 * backOut(k) * pulse
  if (hs <= 0) return
  ctx.fillStyle = e.pal.paper
  heartPath(ctx, b.x + b.w + laid.size * 0.75, b.y + b.h * 0.45, hs * 1.25)
  ctx.fill()
  ctx.fillStyle = e.pal.a
  heartPath(ctx, b.x + b.w + laid.size * 0.75, b.y + b.h * 0.45, hs)
  ctx.fill()
})

add('c43', '撞进来（整行从镜头前推回来，落定那一下周围炸开一圈短线）', (e, s) => {
  const laid = one(e, s, 'round', ST.misregOn(e.pal), { capMul: 0.56 })
  playLaid(e, laid, 'zoom', s.t, 0.3)
  const b = laid.box
  const k = c01((s.t - 0.22) / 0.3)
  if (k > 0 && k < 1) {
    const cx = b.x + b.w / 2
    const cy = b.y + b.h / 2
    ticks(e, cx, cy, Math.max(b.w, b.h) * 0.55, laid.size * 0.4 * (1 - k * 0.5), 10, 0, Math.PI * 2 * 0.9, k * 1.6, e.pal.b, Math.max(2, laid.size * 0.06))
  }
})

add('c44', '螺旋（每个字转着圈从外面旋进来）', (e, s) => {
  playLaid(e, one(e, s, 'round', ST.sticker(e.pal)), 'spiral', s.t, 0.5)
})

add('c45', '跳跳落地（每个字跳起来落地压扁一下，下面一道副色地平线）', (e, s) => {
  const laid = one(e, s, 'round', ST.sticker(e.pal), { capMul: 0.55 })
  playLaid(e, laid, 'squash', s.t, 0.5)
  const b = laid.box
  const ctx = e.ctx
  const k = cubicOut(c01(s.t / 0.3))
  ctx.strokeStyle = e.pal.b
  ctx.lineCap = 'round'
  ctx.lineWidth = Math.max(2, laid.size * 0.06)
  ctx.beginPath()
  const y = b.y + b.h + laid.size * 0.18
  const cx = b.x + b.w / 2
  ctx.moveTo(cx - (b.w / 2 + laid.size * 0.3) * k, y)
  ctx.lineTo(cx + (b.w / 2 + laid.size * 0.3) * k, y)
  ctx.stroke()
})

add('c46', '飘浮空心字（空心描边字飘上来，一直轻轻上下浮）', (e, s) => {
  const st: TStyle = { fill: e.pal.paper, line: e.pal.b, lw: 0.075, stroke: e.pal.paper, sw: 0.12, shadow: e.pal.a, sdx: 0.05, sdy: 0.07 }
  playLaid(e, one(e, s, 'round', st), 'float', s.t, 0.45)
})

add('c47', '上下翻滚（每个字上下翻一圈落位，翻的时候露出副色背面）', (e, s) => {
  playLaid(e, one(e, s, 'round', ST.sticker(e.pal)), 'tumble', s.t, 0.5)
})

add('c48', '拉伸窄字（窄长字横向拉得很宽，一下收回来，立体叠层）', (e, s) => {
  playLaid(e, one(e, s, 'cond', ST.block(e.pal), { track: 0.03, capMul: 0.66 }), 'stretch', s.t, 0.4)
})

add('c49', '中间炸开（字从中间炸开回到位置，旁边散一圈网点小圆）', (e, s) => {
  const laid = one(e, s, 'round', ST.sticker(e.pal, e.pal.b, e.pal.a))
  playLaid(e, laid, 'burst', s.t, 0.4)
  const b = laid.box
  const k = c01(s.t / 0.5)
  const ctx = e.ctx
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + 0.3
    const r = (b.w / 2 + laid.size * 0.4) * cubicOut(k)
    const rr = laid.size * 0.12 * (1 - k)
    if (rr <= 0.5) continue
    ctx.fillStyle = i % 2 ? e.pal.a : e.pal.b
    ctx.beginPath()
    ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.5, rr, 0, Math.PI * 2)
    ctx.fill()
  }
})

add('c50', '挂绳字牌（一根副色绳子拉开，每个字像小牌子挂在上面一直晃）', (e, s) => {
  const ctx = e.ctx
  const laid = one(e, s, 'round', ST.sticker(e.pal), { capMul: 0.5, track: 0.12, single: true })
  const l = laid.lines[0]
  if (!l) return
  const k = cubicOut(c01(s.t / 0.3))
  const y0 = l.y - l.size * 0.85
  ctx.strokeStyle = e.pal.b
  ctx.lineWidth = Math.max(1.5, l.size * 0.04)
  ctx.beginPath()
  const x0 = l.x - l.size * 0.4
  const x1 = x0 + (l.w + l.size * 0.8) * k
  ctx.moveTo(x0, y0)
  ctx.quadraticCurveTo((x0 + x1) / 2, y0 + l.size * 0.25, x1, y0)
  ctx.stroke()
  playLaid(e, laid, 'dangle', s.t - 0.1, 0.4)
  // 每个字顶上一颗钉
  ctx.fillStyle = e.pal.a
  for (const g of l.glyphs) {
    if (g.cx > x1) break
    const u = (g.cx - x0) / Math.max(1, x1 - x0)
    ctx.beginPath()
    ctx.arc(g.cx, y0 + Math.sin(u * Math.PI) * l.size * 0.25 * 0.5, l.size * 0.07, 0, Math.PI * 2)
    ctx.fill()
  }
})

// ── 导出 ─────────────────────────────────────────────────────────────

export const CAP_DESIGNS: readonly CapDesign[] = D
const BY = new Map(D.map((d) => [d.id, d]))
export const capDesign = (id: string): CapDesign | undefined => BY.get(id)

/** 画一句字幕：退场统一（最后 0.14 秒缩小淡掉） */
export function drawCap(e: Env3, id: string, s: CapIn): void {
  const d = BY.get(id) ?? (D[0] as CapDesign)
  if (!s.text.trim()) return
  const o = c01((s.t - (s.d - 0.14)) / 0.14)
  if (o >= 1) return
  const ctx = e.ctx
  ctx.save()
  if (o > 0) {
    const cx = s.zone.x + s.zone.w / 2
    const cy = s.zone.y + s.zone.h / 2
    ctx.globalAlpha *= 1 - o
    ctx.translate(cx, cy)
    ctx.scale(1 - 0.12 * o, 1 - 0.12 * o)
    ctx.translate(-cx, -cy)
  }
  d.draw(e, s)
  ctx.restore()
}

/** 「轮换」模式用的一组（每句换一种；挑的是读起来最舒服、动感各不相同的） */
export const CAP_MIX: readonly string[] = ['c01', 'c05', 'c02', 'c21', 'c13', 'c10', 'c24', 'c06', 'c41', 'c19', 'c20', 'c03']
