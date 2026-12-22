/**
 * 风格3「双色海报」并列词库（l01–l50）：讲到「第一 / 第二 / 第三」「A、B、C」时，几个词怎么排、怎么一个个出来。
 *
 * 每个设计拿到 2–6 个词（items）、可选的标题、出现了几秒 / 一共停几秒、放在哪块区域；
 * 词按先后错开出来（间隔按停留时长自动定），排法和每个词的底板、字效、进场各不相同。
 */
import {
  ST,
  arrow,
  backOut,
  bounceOut,
  burstPath,
  c01,
  checkMark,
  cloudPath,
  cubicOut,
  dotPattern,
  elasticOut,
  halftoneBox,
  pawPath,
  paintLaid,
  pennant,
  ribbon,
  rgba,
  rrPath,
  scribbleRing,
  shapePath,
  spring,
  squiggle,
  starPath,
  stickerCard,
  sun,
  typeset,
  wobCircle,
  wobRect,
  type Box,
  type Env3,
  type FontKey,
  type Laid,
  type TStyle
} from './fxR3Kit'
import { playLaid } from './fxR3Type'

export type ListIn = { items: string[]; title: string; age: number; life: number; zone: Box; idx: number }
export type ListDesign = { id: string; name: string; draw: (e: Env3, s: ListIn) => void }

const D: ListDesign[] = []
const add = (id: string, name: string, draw: (e: Env3, s: ListIn) => void): void => {
  D.push({ id, name, draw })
}

// ── 版面 ─────────────────────────────────────────────────────────────

const ins = (b: Box, m: number): Box => ({ x: b.x + m, y: b.y + m, w: Math.max(4, b.w - m * 2), h: Math.max(4, b.h - m * 2) })
const pad = (b: Box, px: number, py = px): Box => ({ x: b.x - px, y: b.y - py, w: b.w + px * 2, h: b.h + py * 2 })
const ctr = (b: Box): [number, number] => [b.x + b.w / 2, b.y + b.h / 2]

/** 竖着排 n 格 */
function col(z: Box, n: number, gap = 0.18): Box[] {
  const h = z.h / (n + (n - 1) * gap)
  return Array.from({ length: n }, (_, i) => ({ x: z.x, y: z.y + i * h * (1 + gap), w: z.w, h }))
}
/** 横着排 n 格 */
function row(z: Box, n: number, gap = 0.12): Box[] {
  const w = z.w / (n + (n - 1) * gap)
  return Array.from({ length: n }, (_, i) => ({ x: z.x + i * w * (1 + gap), y: z.y, w, h: z.h }))
}
/** 网格（2 个一行 / 3 个一行） */
function grid(z: Box, n: number, wide: boolean, gap = 0.12): Box[] {
  const cols = n <= 2 ? n : n === 4 ? 2 : wide ? Math.min(n, 4) : n <= 4 ? 2 : 3
  const rows = Math.ceil(n / cols)
  const w = z.w / (cols + (cols - 1) * gap)
  const h = z.h / (rows + (rows - 1) * gap)
  return Array.from({ length: n }, (_, i) => {
    const r = Math.floor(i / cols)
    const inRow = Math.min(cols, n - r * cols)
    const off = ((cols - inRow) * w * (1 + gap)) / 2
    return { x: z.x + off + (i % cols) * w * (1 + gap), y: z.y + r * h * (1 + gap), w, h }
  })
}
/** 横排装不下（竖屏 4 个以上）就换网格 */
const rowOrGrid = (e: Env3, z: Box, n: number): Box[] => (z.w / n < e.S * 0.2 ? grid(z, n, e.land) : row(z, n))

/** 上面留一行标题，返回剩下的区域 */
function withTitle(e: Env3, s: ListIn, z0: Box, font: FontKey = 'cond'): Box {
  const z = ins(z0, e.S * 0.015)
  if (!s.title.trim()) return z
  const th = Math.min(z.h * 0.2, e.S * 0.075)
  const laid = typeset(e.ctx, { x: z.x, y: z.y, w: z.w, h: th }, [{ text: s.title, font, style: ST.sticker(e.pal, e.pal.b, e.pal.a), track: font === 'cond' ? 0.05 : 0 }], { cap: th })
  playLaid(e, laid, 'rise', s.age, 0.35)
  const b = laid.box
  squiggle(e, b.x + b.w * 0.15, b.y + b.h + th * 0.18, b.w * 0.7, th * 0.06, c01((s.age - 0.15) / 0.4), e.pal.a, Math.max(2, th * 0.06), 4)
  return { x: z.x, y: z.y + th * 1.45, w: z.w, h: z.h - th * 1.45 }
}

/** 第 i 个词什么时候开始出（秒） */
const startOf = (s: ListIn, i: number): number => {
  const n = Math.max(1, s.items.length)
  const gap = Math.max(0.14, Math.min(0.55, (s.life - 1.2) / (n * 1.6)))
  return (s.title.trim() ? 0.22 : 0) + i * gap
}
const kOf = (s: ListIn, i: number, d = 0.36): number => (s.age - startOf(s, i)) / d

/** 一个词塞进框里（单行，居中），按动画进场 */
function word(e: Env3, text: string, b: Box, font: FontKey, style: TStyle, age: number, anim: string, inDur = 0.36, cap = 0.62, align: 'left' | 'center' | 'right' = 'center'): Laid {
  const laid = typeset(e.ctx, b, [{ text, font, style, track: font === 'cond' ? 0.04 : 0 }], { cap: b.h * cap, align })
  playLaid(e, laid, anim, age, inDur)
  return laid
}
const alt = (e: Env3, i: number): [string, string] => (i % 2 ? [e.pal.b, e.pal.a] : [e.pal.a, e.pal.b])
/** 绕中心缩放 / 旋转着画 */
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
const numStr = (i: number): string => String(i + 1).padStart(2, '0')
const CN = ['一', '二', '三', '四', '五', '六']

// ── 设计 ─────────────────────────────────────────────────────────────

add('l01', '编号贴纸（每行左边一颗主色圆号码，右边副色贴纸字，逐行弹出）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const boxes = col(z, s.items.length, 0.22)
  const ctx = e.ctx
  boxes.forEach((b, i) => {
    const k = kOf(s, i)
    if (k <= 0) return
    const r = b.h * 0.42
    around(e, { x: b.x, y: b.y, w: r * 2, h: b.h }, backOut(c01(k), 2.4), 0, () => {
      ctx.fillStyle = e.pal.b
      wobCircle(e, b.x + r + e.S * 0.005, b.y + b.h / 2 + e.S * 0.006, r, 0.01, i * 7)
      ctx.fill()
      ctx.fillStyle = e.pal.a
      wobCircle(e, b.x + r, b.y + b.h / 2, r, 0.01, i * 7 + 3)
      ctx.fill()
      paintLaid(e, typeset(ctx, { x: b.x, y: b.y + b.h / 2 - r * 0.7, w: r * 2, h: r * 1.4 }, [{ text: String(i + 1), font: 'cartoon', style: ST.paperOn(e.pal) }], { cap: r * 1.2 }))
    })
    word(e, s.items[i] as string, { x: b.x + r * 2.5, y: b.y, w: b.w - r * 2.5, h: b.h }, 'round', ST.sticker(e.pal, e.pal.b, e.pal.a), s.age - startOf(s, i) - 0.06, 'pop', 0.34, 0.66, 'left')
  })
})

add('l02', '横排胶囊（主色副色交替的胶囊一颗颗弹出来，纸色字）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const boxes = rowOrGrid(e, z, s.items.length)
  boxes.forEach((b0, i) => {
    const b = ins(b0, Math.min(b0.w, b0.h) * 0.08)
    const k = kOf(s, i, 0.32)
    if (k <= 0) return
    const hh = Math.min(b.h, b.w * 0.42)
    const cap: Box = { x: b.x, y: b.y + (b.h - hh) / 2, w: b.w, h: hh }
    around(e, cap, backOut(c01(k), 2.2), (i % 2 ? 1 : -1) * 0.04, () => {
      stickerCard(e, cap, { fill: alt(e, i)[0], shadow: e.pal.ink, r: hh / 2, sd: 0.007, salt: i * 5 })
      paintLaid(e, typeset(e.ctx, ins(cap, hh * 0.2), [{ text: s.items[i] as string, font: 'round', style: ST.paperOn(e.pal) }], { cap: hh * 0.55 }))
    })
  })
})

add('l03', '斜阶梯（词一级级往右下错开，颜色交替，从左边滑进来）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const n = s.items.length
  const boxes = col(z, n, 0.06)
  boxes.forEach((b, i) => {
    const off = n > 1 ? (b.w * 0.3 * i) / (n - 1) : 0
    const [c, sh] = alt(e, i)
    word(e, s.items[i] as string, { x: b.x + off, y: b.y, w: b.w * 0.7, h: b.h }, 'round', ST.sticker(e.pal, c, sh), s.age - startOf(s, i), 'slideL', 0.36, 0.8, 'left')
  })
})

add('l04', '打勾清单（副色方框里主色对勾一笔画出来，后面深色字）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  col(z, s.items.length, 0.24).forEach((b, i) => {
    const k = kOf(s, i)
    if (k <= 0) return
    const q = b.h * 0.78
    const box: Box = { x: b.x, y: b.y + (b.h - q) / 2, w: q, h: q }
    around(e, box, backOut(c01(k * 1.4)), 0, () => {
      stickerCard(e, box, { fill: e.pal.paper, edge: e.pal.b, shadow: e.pal.b, r: q * 0.18, lw: 0.006, sd: 0.006, salt: i * 3 })
    })
    checkMark(e, box.x + q / 2, box.y + q / 2, q * 0.9, c01((k - 0.5) / 0.6), e.pal.a, Math.max(3, q * 0.16))
    word(e, s.items[i] as string, { x: b.x + q * 1.4, y: b.y, w: b.w - q * 1.4, h: b.h }, 'round', ST.inkOn(e.pal), s.age - startOf(s, i) - 0.1, 'slideL', 0.34, 0.7, 'left')
  })
})

add('l05', '彩旗串（一根绳上挂一面面燕尾旗，每面旗写一个词，飘着）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const n = s.items.length
  const ctx = e.ctx
  const per = Math.min(e.land ? 4 : 3, n)
  const rowsN = Math.ceil(n / per)
  const rh = z.h / rowsN
  for (let r = 0; r < rowsN; r += 1) {
    const y0 = z.y + rh * r + rh * 0.08
    const k = cubicOut(c01((s.age - startOf(s, r * per)) / 0.35))
    ctx.strokeStyle = e.pal.b
    ctx.lineWidth = Math.max(2, e.S * 0.004)
    ctx.beginPath()
    ctx.moveTo(z.x, y0)
    ctx.quadraticCurveTo(z.x + z.w / 2, y0 + rh * 0.12, z.x + z.w * k, y0)
    ctx.stroke()
    const cnt = Math.min(per, n - r * per)
    for (let j = 0; j < cnt; j += 1) {
      const i = r * per + j
      const fw = (z.w / per) * 0.86
      const x = z.x + (z.w * (j + 0.5)) / per - fw / 2
      const u = (j + 0.5) / per
      const y = y0 + Math.sin(u * Math.PI) * rh * 0.06
      const ki = c01((s.age - startOf(s, i)) / 0.4)
      // 横着的燕尾旗挂在绳下，旗面跟着飘
      pennant(e, x, y + rh * 0.04, fw, rh * 0.5, ki, alt(e, i)[0], '', e.pal.paper, s.age * 3 + i, false)
      if (ki > 0.5) word(e, s.items[i] as string, { x: x + fw * 0.06, y: y + rh * 0.07, w: fw * 0.72, h: rh * 0.44 }, 'round', ST.paperOn(e.pal), s.age - startOf(s, i) - 0.15, 'pop', 0.3, 0.7)
    }
  }
})

add('l06', '路牌（中间一根杆子，箭头路牌左右交替挂上去，一块块摆进来）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const n = s.items.length
  const ctx = e.ctx
  const cx = z.x + z.w / 2
  ctx.fillStyle = e.pal.b
  const pk = cubicOut(c01(s.age / 0.3))
  ctx.fillRect(cx - e.S * 0.008, z.y + z.h * (1 - pk), e.S * 0.016, z.h * pk)
  col(z, n, 0.18).forEach((b, i) => {
    const k = c01(kOf(s, i, 0.5))
    if (k <= 0) return
    const left = i % 2 === 1
    const w = b.w * 0.46
    const x0 = left ? cx - w : cx
    const board: Box = { x: x0, y: b.y, w, h: b.h }
    const rot = (1 - elasticOut(k)) * (left ? -0.6 : 0.6)
    ctx.save()
    ctx.translate(cx, b.y + b.h / 2)
    ctx.rotate(rot)
    ctx.translate(-cx, -(b.y + b.h / 2))
    const tip = b.h * 0.4
    const path = (dx: number, dy: number): void => {
      ctx.beginPath()
      if (left) {
        ctx.moveTo(x0 + w + dx, b.y + dy)
        ctx.lineTo(x0 + tip + dx, b.y + dy)
        ctx.lineTo(x0 + dx, b.y + b.h / 2 + dy)
        ctx.lineTo(x0 + tip + dx, b.y + b.h + dy)
        ctx.lineTo(x0 + w + dx, b.y + b.h + dy)
      } else {
        ctx.moveTo(x0 + dx, b.y + dy)
        ctx.lineTo(x0 + w - tip + dx, b.y + dy)
        ctx.lineTo(x0 + w + dx, b.y + b.h / 2 + dy)
        ctx.lineTo(x0 + w - tip + dx, b.y + b.h + dy)
        ctx.lineTo(x0 + dx, b.y + b.h + dy)
      }
      ctx.closePath()
    }
    path(e.S * 0.007, e.S * 0.008)
    ctx.fillStyle = e.pal.ink
    ctx.fill()
    path(0, 0)
    ctx.fillStyle = alt(e, i)[0]
    ctx.fill()
    paintLaid(e, typeset(ctx, ins({ x: x0 + (left ? tip : 0), y: board.y, w: w - tip, h: b.h }, b.h * 0.14), [{ text: s.items[i] as string, font: 'round', style: ST.paperOn(e.pal) }], { cap: b.h * 0.6 }))
    ctx.restore()
  })
})

add('l07', '票根一摞（纸色票根一张张从右边滑进来，微微歪着叠成一列）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const ctx = e.ctx
  col(z, s.items.length, 0.14).forEach((b0, i) => {
    const k = c01(kOf(s, i, 0.4))
    if (k <= 0) return
    const b = ins(b0, b0.h * 0.04)
    const dx = (1 - spring(k)) * e.W * 0.7
    around(e, b, 1, (i % 2 ? 0.025 : -0.02), () => {
      ctx.save()
      ctx.translate(e.S * 0.007, e.S * 0.009)
      shapePath(e, 'ticket', b)
      ctx.fillStyle = alt(e, i)[0]
      ctx.fill()
      ctx.restore()
      shapePath(e, 'ticket', b)
      ctx.fillStyle = e.pal.paper
      ctx.fill()
      ctx.strokeStyle = e.pal.b
      ctx.lineWidth = e.S * 0.004
      ctx.stroke()
      ctx.fillStyle = alt(e, i)[0]
      ctx.fillRect(b.x + b.w * 0.18, b.y + b.h * 0.18, e.S * 0.004, b.h * 0.64)
      paintLaid(e, typeset(ctx, { x: b.x + b.w * 0.07, y: b.y, w: b.w * 0.1, h: b.h }, [{ text: numStr(i), font: 'cond', style: ST.solid(e.pal.a) }], { cap: b.h * 0.5 }))
      paintLaid(e, typeset(ctx, ins({ x: b.x + b.w * 0.22, y: b.y, w: b.w * 0.74, h: b.h }, b.h * 0.15), [{ text: s.items[i] as string, font: 'round', style: ST.solid(e.pal.b) }], { cap: b.h * 0.55, align: 'left' }))
    }, dx)
  })
})

add('l08', '四宫格贴纸（每格一块主色 / 副色圆角贴纸卡，挨个弹出）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  grid(z, s.items.length, e.land, 0.1).forEach((b0, i) => {
    const b = ins(b0, Math.min(b0.w, b0.h) * 0.04)
    const k = c01(kOf(s, i, 0.34))
    around(e, b, backOut(k, 2), (hashSign(i) * 0.03), () => {
      stickerCard(e, b, { fill: alt(e, i)[0], shadow: e.pal.ink, r: Math.min(b.w, b.h) * 0.14, sd: 0.009, salt: i * 6 })
      paintLaid(e, typeset(e.ctx, ins(b, Math.min(b.w, b.h) * 0.15), [{ text: s.items[i] as string, font: 'round', style: ST.paperOn(e.pal) }], { cap: b.h * 0.45 }))
    })
  })
})
const hashSign = (i: number): number => (i % 2 ? 1 : -1) * (0.6 + (i % 3) * 0.2)

add('l09', '加号连式（A ＋ B ＋ C 排成一行，大号主色加号一个个蹦进来）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const n = s.items.length
  const parts = n * 2 - 1
  const lines = s.items.flatMap((t, i) => (i ? ['+', t] : [t]))
  const wide = z.w / parts > e.S * 0.12
  const boxes = wide ? row(z, parts, 0.02) : col(z, parts, 0.02)
  lines.forEach((t, j) => {
    const i = Math.floor((j + 1) / 2)
    const plus = j % 2 === 1
    const b = boxes[j] as Box
    word(e, t, b, plus ? 'cartoon' : 'round', plus ? ST.solid(e.pal.a) : ST.sticker(e.pal, e.pal.b, e.pal.a), s.age - startOf(s, i) + (plus ? 0.1 : 0), plus ? 'spin' : 'pop', 0.34, plus ? 0.9 : 0.6)
  })
})

add('l10', 'VS 对决（两个词左右各一，中间主色爆炸贴写 VS；多个词用斜杠隔开）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const n = s.items.length
  const ctx = e.ctx
  if (n === 2) {
    const [L, M, R] = row(z, 3, 0.02) as [Box, Box, Box]
    word(e, s.items[0] as string, L, 'round', ST.sticker(e.pal, e.pal.a, e.pal.b), s.age, 'slideL', 0.36, 0.5)
    word(e, s.items[1] as string, R, 'round', ST.sticker(e.pal, e.pal.b, e.pal.a), s.age - startOf(s, 1), 'slideR', 0.36, 0.5)
    const k = c01((s.age - startOf(s, 1) - 0.15) / 0.3)
    const [cx, cy] = ctr(M)
    const r = Math.min(M.w, M.h) * 0.46
    around(e, M, backOut(k, 2.6), s.age * 0.3, () => {
      ctx.fillStyle = e.pal.b
      burstPath(e, cx + e.S * 0.006, cy + e.S * 0.007, r, 12, 0.72, 0, 5)
      ctx.fill()
      ctx.fillStyle = e.pal.a
      burstPath(e, cx, cy, r, 12, 0.72, 0, 6)
      ctx.fill()
    })
    if (k > 0) paintLaid(e, typeset(ctx, ins(M, M.w * 0.3), [{ text: 'VS', font: 'cartoon', style: ST.paperOn(e.pal) }], { cap: r * 0.8 }))
    return
  }
  const boxes = rowOrGrid(e, z, n)
  boxes.forEach((b, i) => {
    word(e, s.items[i] as string, b, 'round', ST.sticker(e.pal, alt(e, i)[0], alt(e, i)[1]), s.age - startOf(s, i), 'pop', 0.34, 0.5)
    if (i < n - 1 && boxes.length && b.y === (boxes[i + 1] as Box).y) {
      ctx.strokeStyle = e.pal.a
      ctx.lineWidth = Math.max(3, e.S * 0.007)
      ctx.lineCap = 'round'
      const x = b.x + b.w * 1.06
      ctx.beginPath()
      ctx.moveTo(x + b.h * 0.12, b.y + b.h * 0.3)
      ctx.lineTo(x - b.h * 0.12, b.y + b.h * 0.7)
      ctx.stroke()
    }
  })
})

add('l11', '大号空心编号（左边空心描边的 01 02 03，右边副色粗字，逐行升起）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  col(z, s.items.length, 0.12).forEach((b, i) => {
    const age = s.age - startOf(s, i)
    word(e, numStr(i), { x: b.x, y: b.y, w: b.h * 1.5, h: b.h }, 'cartoon', { ...ST.hollow(e.pal), stroke: e.pal.paper, sw: 0.12 }, age, 'rise', 0.34, 1)
    word(e, s.items[i] as string, { x: b.x + b.h * 1.7, y: b.y, w: b.w - b.h * 1.7, h: b.h }, 'round', ST.sticker(e.pal, e.pal.b, e.pal.a), age - 0.08, 'rise', 0.34, 0.72, 'left')
  })
})

add('l12', '圆徽章（一排圆形徽章转着弹出来，外圈虚线，字在中间）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const ctx = e.ctx
  rowOrGrid(e, z, s.items.length).forEach((b, i) => {
    const k = c01(kOf(s, i, 0.42))
    const [cx, cy] = ctr(b)
    const r = Math.min(b.w, b.h) * 0.46
    around(e, b, backOut(k, 2), (1 - cubicOut(k)) * -2.5, () => {
      ctx.fillStyle = e.pal.ink
      ctx.beginPath()
      ctx.arc(cx + e.S * 0.006, cy + e.S * 0.007, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = alt(e, i)[0]
      wobCircle(e, cx, cy, r, 0.008, i * 9)
      ctx.fill()
      ctx.setLineDash([r * 0.12, r * 0.09])
      ctx.strokeStyle = e.pal.paper
      ctx.lineWidth = r * 0.04
      ctx.beginPath()
      ctx.arc(cx, cy, r * 0.84, 0, Math.PI * 2)
      ctx.stroke()
      ctx.setLineDash([])
      paintLaid(e, typeset(ctx, { x: cx - r * 0.66, y: cy - r * 0.4, w: r * 1.32, h: r * 0.8 }, [{ text: s.items[i] as string, font: 'round', style: ST.paperOn(e.pal) }], { cap: r * 0.5 }))
    })
  })
})

add('l13', '左右气泡（对话气泡左右交替冒出来，像聊天）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const ctx = e.ctx
  col(z, s.items.length, 0.16).forEach((b, i) => {
    const k = c01(kOf(s, i, 0.3))
    if (k <= 0) return
    const right = i % 2 === 1
    const laid = typeset(ctx, { x: b.x, y: b.y, w: b.w * 0.62, h: b.h * 0.7 }, [{ text: s.items[i] as string, font: 'round', style: ST.solid(right ? e.pal.paper : e.pal.b) }], { cap: b.h * 0.5 })
    const bw = laid.box.w + b.h * 0.7
    const bx = right ? b.x + b.w - bw : b.x
    const bub: Box = { x: bx, y: b.y, w: bw, h: b.h * 0.86 }
    const dx = bub.x + b.h * 0.35 - laid.box.x
    around(e, bub, backOut(k, 2.2), 0, () => {
      const path = (ox: number, oy: number): void => {
        rrPath(ctx, { ...bub, x: bub.x + ox, y: bub.y + oy }, bub.h * 0.45)
        const tx = right ? bub.x + bub.w - bub.h * 0.4 : bub.x + bub.h * 0.4
        ctx.moveTo(tx + ox - bub.h * 0.15, bub.y + bub.h - 1 + oy)
        ctx.lineTo(tx + ox + (right ? bub.h * 0.3 : -bub.h * 0.3), bub.y + bub.h * 1.25 + oy)
        ctx.lineTo(tx + ox + bub.h * 0.15, bub.y + bub.h - 1 + oy)
      }
      path(e.S * 0.006, e.S * 0.007)
      ctx.fillStyle = right ? e.pal.ink : e.pal.a
      ctx.fill()
      path(0, 0)
      ctx.fillStyle = right ? e.pal.b : e.pal.paper
      ctx.fill()
      ctx.strokeStyle = e.pal.b
      ctx.lineWidth = e.S * 0.004
      ctx.stroke()
      ctx.save()
      ctx.translate(dx, (bub.y + bub.h / 2) - (laid.box.y + laid.box.h / 2))
      paintLaid(e, laid)
      ctx.restore()
    })
  })
})

add('l14', '便签散贴（浅色便签歪歪地一张张拍上去，顶上一截胶带，手写体字）', (e, s) => {
  const z = withTitle(e, s, s.zone, 'hand')
  const ctx = e.ctx
  grid(z, s.items.length, e.land, 0.14).forEach((b0, i) => {
    const b = ins(b0, Math.min(b0.w, b0.h) * 0.05)
    const k = c01(kOf(s, i, 0.32))
    const sc = k < 1 ? 1 + Math.pow(1 - k, 2) * 0.8 : 1
    around(e, b, k > 0 ? sc : 0, hashSign(i) * 0.05, () => {
      ctx.globalAlpha *= c01(k * 3)
      stickerCard(e, b, { fill: i % 2 ? e.pal.soft : e.pal.paper, edge: rgba(e.pal.b, 0.5), shadow: rgba(e.pal.ink, 0.28), r: e.S * 0.004, sd: 0.008, lw: 0.002, salt: i })
      ctx.fillStyle = rgba(alt(e, i)[0], 0.55)
      ctx.save()
      ctx.translate(b.x + b.w / 2, b.y)
      ctx.rotate(-0.1)
      ctx.fillRect(-b.w * 0.18, -b.h * 0.07, b.w * 0.36, b.h * 0.14)
      ctx.restore()
      paintLaid(e, typeset(ctx, ins(b, Math.min(b.w, b.h) * 0.16), [{ text: s.items[i] as string, font: 'hand', style: ST.solid(e.pal.ink) }], { cap: b.h * 0.4 }))
    })
  })
})

add('l15', '吊价签（一排价签挂着细绳晃进来，签上写词）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const ctx = e.ctx
  rowOrGrid(e, z, s.items.length).forEach((b0, i) => {
    const k = c01(kOf(s, i, 0.6))
    if (k <= 0) return
    const b = ins(b0, Math.min(b0.w, b0.h) * 0.06)
    const top = b.y
    const tag: Box = { x: b.x + b.w * 0.08, y: b.y + b.h * 0.22, w: b.w * 0.84, h: b.h * 0.74 }
    const rot = (1 - elasticOut(k)) * 0.9 + Math.sin(s.age * 2.6 + i) * 0.03
    ctx.save()
    ctx.translate(b.x + b.w / 2, top)
    ctx.rotate(rot)
    ctx.translate(-(b.x + b.w / 2), -top)
    ctx.strokeStyle = e.pal.b
    ctx.lineWidth = Math.max(1.5, e.S * 0.003)
    ctx.beginPath()
    ctx.moveTo(b.x + b.w / 2, top)
    ctx.lineTo(b.x + b.w / 2, tag.y + tag.h * 0.12)
    ctx.stroke()
    const path = (ox: number, oy: number): void => {
      ctx.beginPath()
      const cx = tag.x + tag.w / 2 + ox
      ctx.moveTo(cx, tag.y + oy)
      ctx.lineTo(tag.x + tag.w + ox, tag.y + tag.h * 0.22 + oy)
      ctx.lineTo(tag.x + tag.w + ox, tag.y + tag.h + oy)
      ctx.lineTo(tag.x + ox, tag.y + tag.h + oy)
      ctx.lineTo(tag.x + ox, tag.y + tag.h * 0.22 + oy)
      ctx.closePath()
    }
    path(e.S * 0.006, e.S * 0.007)
    ctx.fillStyle = e.pal.ink
    ctx.fill()
    path(0, 0)
    ctx.fillStyle = alt(e, i)[0]
    ctx.fill()
    ctx.fillStyle = e.pal.paper
    ctx.beginPath()
    ctx.arc(tag.x + tag.w / 2, tag.y + tag.h * 0.14, tag.w * 0.05, 0, Math.PI * 2)
    ctx.fill()
    paintLaid(e, typeset(ctx, ins({ ...tag, y: tag.y + tag.h * 0.25, h: tag.h * 0.75 }, tag.w * 0.1), [{ text: s.items[i] as string, font: 'round', style: ST.paperOn(e.pal) }], { cap: tag.h * 0.4 }))
    ctx.restore()
  })
})

add('l16', '空心实心交替（单数行空心描边字、双数行实心粗字，像海报标题一样叠着升起）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  col(z, s.items.length, 0.02).forEach((b, i) => {
    const st = i % 2 ? ST.sticker(e.pal, e.pal.b, e.pal.a) : { ...ST.hollow(e.pal), stroke: e.pal.paper, sw: 0.14 }
    word(e, s.items[i] as string, b, 'round', st, s.age - startOf(s, i), 'rise', 0.36, 0.95)
  })
})

add('l17', '大括号归组（左边标题，一个手绘大括号画出来，右边词一个个滑进来）', (e, s) => {
  const z = ins(s.zone, e.S * 0.015)
  const ctx = e.ctx
  const hasT = !!s.title.trim()
  const left: Box = { x: z.x, y: z.y, w: hasT ? z.w * 0.34 : 0, h: z.h }
  if (hasT) word(e, s.title, ins(left, z.w * 0.02), 'round', ST.sticker(e.pal), s.age, 'pop', 0.34, 0.35)
  const bx = z.x + left.w + z.w * 0.04
  const k = cubicOut(c01((s.age - 0.1) / 0.4))
  ctx.strokeStyle = e.pal.b
  ctx.lineWidth = Math.max(3, e.S * 0.007)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const h = z.h * k
  const cy = z.y + z.h / 2
  const w = z.w * 0.05
  ctx.beginPath()
  ctx.moveTo(bx + w, cy - h / 2)
  ctx.quadraticCurveTo(bx, cy - h / 2, bx, cy - h / 4)
  ctx.quadraticCurveTo(bx, cy, bx - w * 0.8, cy)
  ctx.quadraticCurveTo(bx, cy, bx, cy + h / 4)
  ctx.quadraticCurveTo(bx, cy + h / 2, bx + w, cy + h / 2)
  ctx.stroke()
  const right: Box = { x: bx + w * 1.6, y: z.y, w: z.x + z.w - bx - w * 1.6, h: z.h }
  col(right, s.items.length, 0.2).forEach((b, i) => {
    word(e, s.items[i] as string, b, 'round', ST.sticker(e.pal, alt(e, i)[0], alt(e, i)[1]), s.age - startOf(s, i) - 0.2, 'slideL', 0.34, 0.8, 'left')
  })
})

add('l18', '时间轴（一条副色线画过去，圆点一个个弹出来，词上下交替挂着）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const ctx = e.ctx
  const n = s.items.length
  const y = z.y + z.h / 2
  const k = cubicOut(c01(s.age / 0.5))
  ctx.strokeStyle = e.pal.b
  ctx.lineWidth = Math.max(3, e.S * 0.006)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(z.x, y)
  ctx.lineTo(z.x + z.w * k, y)
  ctx.stroke()
  for (let i = 0; i < n; i += 1) {
    const x = z.x + (z.w * (i + 0.5)) / n
    const ki = c01(kOf(s, i, 0.3))
    const r = Math.min(z.h * 0.07, (z.w / n) * 0.14) * backOut(ki, 2.4)
    if (r <= 0) continue
    ctx.fillStyle = e.pal.paper
    ctx.beginPath()
    ctx.arc(x, y, r * 1.3, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = alt(e, i)[0]
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
    const up = i % 2 === 0
    const bw = (z.w / n) * 1.4
    const b: Box = { x: x - bw / 2, y: up ? z.y : y + z.h * 0.12, w: bw, h: z.h * 0.36 }
    word(e, s.items[i] as string, b, 'round', ST.sticker(e.pal, alt(e, i)[0], alt(e, i)[1]), s.age - startOf(s, i) - 0.1, up ? 'drop' : 'rise', 0.4, 0.62)
  }
})

add('l19', '领奖台（几根柱子从底下升起来，词站在柱顶，第一高）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const ctx = e.ctx
  const n = s.items.length
  const order = n === 3 ? [1, 0, 2] : Array.from({ length: n }, (_, i) => i)
  const boxes = row(z, n, 0.1)
  order.forEach((idx, slot) => {
    const b = boxes[slot] as Box
    const hgt = z.h * (0.7 - (idx / Math.max(1, n)) * 0.45) * 0.62
    const k = c01(kOf(s, idx, 0.45))
    const hh = hgt * backOut(k, 1.6)
    const bar: Box = { x: b.x, y: b.y + b.h - hh, w: b.w, h: hh }
    if (hh > 1) {
      ctx.fillStyle = e.pal.ink
      ctx.fillRect(bar.x + e.S * 0.006, bar.y + e.S * 0.006, bar.w, bar.h)
      ctx.fillStyle = alt(e, idx)[0]
      ctx.fillRect(bar.x, bar.y, bar.w, bar.h)
      halftoneBox(e, { x: bar.x + bar.w * 0.6, y: bar.y, w: bar.w * 0.4, h: bar.h }, rgba(e.pal.ink, 0.25), e.S * 0.012, 'x')
      paintLaid(e, typeset(ctx, { x: bar.x, y: bar.y + hh * 0.08, w: bar.w, h: Math.min(hh * 0.5, bar.w * 0.6) }, [{ text: String(idx + 1), font: 'cartoon', style: ST.paperOn(e.pal) }], { cap: bar.w * 0.5 }))
    }
    word(e, s.items[idx] as string, { x: b.x - b.w * 0.1, y: bar.y - z.h * 0.3, w: b.w * 1.2, h: z.h * 0.26 }, 'round', ST.sticker(e.pal, e.pal.b, e.pal.a), s.age - startOf(s, idx) - 0.25, 'drop', 0.4, 0.62)
  })
})

add('l20', '太阳轮盘（中间一颗转着的太阳写标题，词绕着它一圈转进来）', (e, s) => {
  const z = ins(s.zone, e.S * 0.015)
  const ctx = e.ctx
  const [cx, cy] = ctr(z)
  const R = Math.min(z.w, z.h) * 0.36
  const n = s.items.length
  sun(e, cx, cy, R * 0.38, c01(s.age / 0.5), e.pal.a, s.age * 0.6, 14)
  if (s.title.trim()) paintLaid(e, typeset(ctx, { x: cx - R * 0.32, y: cy - R * 0.22, w: R * 0.64, h: R * 0.44 }, [{ text: s.title, font: 'round', style: ST.paperOn(e.pal) }], { cap: R * 0.26 }))
  for (let i = 0; i < n; i += 1) {
    const k = c01(kOf(s, i, 0.5))
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2 + (1 - cubicOut(k)) * -1.2
    const rr = R * (1.25 + 0.0 * k) * (0.4 + 0.6 * cubicOut(k))
    const x = cx + Math.cos(a) * rr * (z.w > z.h ? 1.6 : 1.15)
    const y = cy + Math.sin(a) * rr
    const bw = Math.min(z.w * 0.4, R * 1.3)
    word(e, s.items[i] as string, { x: x - bw / 2, y: y - R * 0.25, w: bw, h: R * 0.5 }, 'round', ST.sticker(e.pal, e.pal.b, e.pal.a), s.age - startOf(s, i), 'pop', 0.4, 0.8)
  }
})

add('l21', '扇形发牌（一张张卡片发出来摊成扇形，每张写一个词）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const ctx = e.ctx
  const n = s.items.length
  const cw = Math.min(z.w / (n * 0.72 + 0.4), z.h * 0.7)
  const ch = Math.min(z.h * 0.92, cw * 1.35)
  const cx = z.x + z.w / 2
  const pivotY = z.y + z.h + ch * 0.9
  for (let i = 0; i < n; i += 1) {
    const k = c01(kOf(s, i, 0.4))
    if (k <= 0) continue
    const spread = n > 1 ? (i / (n - 1) - 0.5) : 0
    const ang = spread * Math.min(1.0, 0.32 * n) * cubicOut(k)
    ctx.save()
    ctx.translate(cx, pivotY + (1 - cubicOut(k)) * ch)
    ctx.rotate(ang)
    const b: Box = { x: -cw / 2, y: -pivotY + z.y + z.h - ch, w: cw, h: ch }
    stickerCard(e, b, { fill: i % 2 ? e.pal.b : e.pal.paper, edge: e.pal.b, shadow: rgba(e.pal.ink, 0.35), r: cw * 0.1, sd: 0.007, salt: i * 4 })
    paintLaid(e, typeset(ctx, { x: b.x + cw * 0.08, y: b.y + ch * 0.1, w: cw * 0.84, h: ch * 0.4 }, [{ text: s.items[i] as string, font: 'round', style: ST.solid(i % 2 ? e.pal.paper : e.pal.a) }], { cap: cw * 0.3 }))
    paintLaid(e, typeset(ctx, { x: b.x + cw * 0.08, y: b.y + ch * 0.62, w: cw * 0.84, h: ch * 0.25 }, [{ text: numStr(i), font: 'cond', style: ST.solid(i % 2 ? e.pal.a : e.pal.b) }], { cap: ch * 0.2 }))
    ctx.restore()
  }
})

add('l22', '传送带（一条带滚轮的传送带，词一个个从右边运过来排好）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const ctx = e.ctx
  const beltH = Math.min(z.h * 0.12, e.S * 0.03)
  const by = z.y + z.h - beltH
  ctx.fillStyle = e.pal.b
  rrPath(ctx, { x: z.x, y: by, w: z.w, h: beltH }, beltH / 2)
  ctx.fill()
  const rollers = Math.round(z.w / (beltH * 2))
  ctx.fillStyle = e.pal.paper
  for (let i = 0; i < rollers; i += 1) {
    const x = z.x + beltH / 2 + (i * (z.w - beltH)) / Math.max(1, rollers - 1)
    ctx.beginPath()
    ctx.arc(x, by + beltH / 2, beltH * 0.25, 0, Math.PI * 2)
    ctx.fill()
  }
  const boxes = row({ x: z.x, y: z.y, w: z.w, h: z.h - beltH * 1.3 }, s.items.length, 0.08)
  boxes.forEach((b, i) => {
    const k = c01(kOf(s, i, 0.5))
    if (k <= 0) return
    const dx = (1 - cubicOut(k)) * (z.x + z.w - b.x)
    const box: Box = { x: b.x + dx, y: b.y + b.h * 0.3, w: b.w, h: b.h * 0.7 }
    stickerCard(e, box, { fill: alt(e, i)[0], shadow: e.pal.ink, r: e.S * 0.008, sd: 0.006, salt: i })
    paintLaid(e, typeset(ctx, ins(box, box.h * 0.15), [{ text: s.items[i] as string, font: 'round', style: ST.paperOn(e.pal) }], { cap: box.h * 0.5 }))
  })
})

add('l23', '星星项目符号（每行一颗主色星星转着出来，后面贴纸字）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const ctx = e.ctx
  col(z, s.items.length, 0.2).forEach((b, i) => {
    const k = c01(kOf(s, i, 0.4))
    const r = b.h * 0.45
    if (k > 0) {
      ctx.save()
      ctx.translate(b.x + r, b.y + b.h / 2)
      ctx.rotate((1 - cubicOut(k)) * 3 + Math.sin(s.age * 2 + i) * 0.1)
      ctx.scale(backOut(k), backOut(k))
      ctx.fillStyle = e.pal.b
      starPath(ctx, e.S * 0.004, e.S * 0.005, r, 5, 0.5)
      ctx.fill()
      ctx.fillStyle = e.pal.a
      starPath(ctx, 0, 0, r, 5, 0.5)
      ctx.fill()
      ctx.restore()
    }
    word(e, s.items[i] as string, { x: b.x + r * 2.4, y: b.y, w: b.w - r * 2.4, h: b.h }, 'round', ST.sticker(e.pal, e.pal.b, e.pal.a), s.age - startOf(s, i) - 0.1, 'pop', 0.34, 0.7, 'left')
  })
})

add('l24', '爆炸贴（每个词贴在一枚锯齿爆炸贴上，转着拍出来）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const ctx = e.ctx
  grid(z, s.items.length, e.land, 0.06).forEach((b, i) => {
    const k = c01(kOf(s, i, 0.34))
    const [cx, cy] = ctr(b)
    const r = Math.min(b.w, b.h) * 0.5
    around(e, b, backOut(k, 2.4), (1 - cubicOut(k)) * 1.5 + hashSign(i) * 0.08, () => {
      ctx.fillStyle = e.pal.ink
      burstPath(e, cx + e.S * 0.006, cy + e.S * 0.007, r, 14, 0.8, 0, i * 3)
      ctx.fill()
      ctx.fillStyle = alt(e, i)[0]
      burstPath(e, cx, cy, r, 14, 0.8, 0, i * 3 + 1)
      ctx.fill()
      paintLaid(e, typeset(ctx, { x: cx - r * 0.6, y: cy - r * 0.35, w: r * 1.2, h: r * 0.7 }, [{ text: s.items[i] as string, font: 'round', style: ST.paperOn(e.pal) }], { cap: r * 0.42 }))
    })
  })
})

add('l25', '键盘按键（一排立体按键，一个个按下去弹起来）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const ctx = e.ctx
  rowOrGrid(e, z, s.items.length).forEach((b0, i) => {
    const k = kOf(s, i, 0.3)
    if (k <= 0) return
    const q = Math.min(b0.w, b0.h) * 0.92
    const b: Box = { x: b0.x + (b0.w - q) / 2, y: b0.y + (b0.h - q * 0.8) / 2, w: q, h: q * 0.8 }
    const press = k < 1 ? Math.sin(c01(k) * Math.PI) : 0
    const depth = q * 0.1
    const dy = depth * press
    ctx.globalAlpha = c01(k * 4)
    ctx.fillStyle = e.pal.ink
    rrPath(ctx, { ...b, y: b.y + depth }, q * 0.14)
    ctx.fill()
    ctx.fillStyle = alt(e, i)[1]
    rrPath(ctx, { ...b, y: b.y + dy + depth * 0.3 }, q * 0.14)
    ctx.fill()
    ctx.fillStyle = alt(e, i)[0]
    rrPath(ctx, { ...b, y: b.y + dy, h: b.h - depth * 0.3 }, q * 0.14)
    ctx.fill()
    paintLaid(e, typeset(ctx, ins({ ...b, y: b.y + dy, h: b.h - depth * 0.3 }, q * 0.12), [{ text: s.items[i] as string, font: 'round', style: ST.paperOn(e.pal) }], { cap: q * 0.3 }))
    ctx.globalAlpha = 1
  })
})

add('l26', '邮票（齿边邮票一枚枚盖上来，带一个圆形邮戳）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const ctx = e.ctx
  rowOrGrid(e, z, s.items.length).forEach((b0, i) => {
    const k = c01(kOf(s, i, 0.3))
    if (k <= 0) return
    const b = ins(b0, Math.min(b0.w, b0.h) * 0.1)
    const sc = 1 + Math.pow(1 - k, 2) * 1.5
    around(e, b, sc, hashSign(i) * 0.05, () => {
      ctx.globalAlpha *= c01(k * 3)
      ctx.save()
      ctx.translate(e.S * 0.005, e.S * 0.006)
      shapePath(e, 'stamp', b)
      ctx.fillStyle = rgba(e.pal.ink, 0.35)
      ctx.fill()
      ctx.restore()
      shapePath(e, 'stamp', b)
      ctx.fillStyle = e.pal.paper
      ctx.fill()
      const inner = ins(b, Math.min(b.w, b.h) * 0.1)
      ctx.fillStyle = alt(e, i)[0]
      ctx.fillRect(inner.x, inner.y, inner.w, inner.h)
      paintLaid(e, typeset(ctx, ins(inner, inner.h * 0.18), [{ text: s.items[i] as string, font: 'round', style: ST.paperOn(e.pal) }], { cap: inner.h * 0.45 }))
      ctx.strokeStyle = rgba(e.pal.b, 0.8)
      ctx.lineWidth = Math.max(1.5, b.w * 0.015)
      ctx.beginPath()
      ctx.arc(inner.x + inner.w * 0.88, inner.y + inner.h * 0.15, inner.h * 0.22, 0, Math.PI * 2)
      ctx.stroke()
    })
  })
})

add('l27', '云朵（一朵朵云飘进来停住，词写在云上，轻轻浮着）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const ctx = e.ctx
  grid(z, s.items.length, e.land, 0.08).forEach((b, i) => {
    const k = c01(kOf(s, i, 0.5))
    if (k <= 0) return
    const [cx, cy] = ctr(b)
    const fy = Math.sin(s.age * 1.8 + i) * b.h * 0.04
    const dx = (1 - cubicOut(k)) * (i % 2 ? 1 : -1) * e.W * 0.4
    ctx.save()
    ctx.translate(dx, fy)
    ctx.globalAlpha *= c01(k * 2)
    ctx.fillStyle = alt(e, i)[1]
    cloudPath(ctx, cx + e.S * 0.006, cy + e.S * 0.008, b.w * 0.95, b.h * 0.8)
    ctx.fill()
    ctx.fillStyle = e.pal.paper
    cloudPath(ctx, cx, cy, b.w * 0.95, b.h * 0.8)
    ctx.fill()
    ctx.strokeStyle = e.pal.b
    ctx.lineWidth = e.S * 0.004
    ctx.stroke()
    paintLaid(e, typeset(ctx, { x: cx - b.w * 0.34, y: cy - b.h * 0.12, w: b.w * 0.68, h: b.h * 0.4 }, [{ text: s.items[i] as string, font: 'round', style: ST.solid(alt(e, i)[0]) }], { cap: b.h * 0.3 }))
    ctx.restore()
  })
})

add('l28', '一条条横幅（每个词一条燕尾横幅，从中间展开，主色副色交替）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  col(ins(z, z.w * 0.08), s.items.length, 0.4).forEach((b, i) => {
    const k = c01(kOf(s, i, 0.32))
    const [c, f] = alt(e, i)
    ribbon(e, b, k, c, f)
    if (k > 0.4) paintLaid(e, typeset(e.ctx, ins(b, b.h * 0.12), [{ text: s.items[i] as string, font: 'round', style: ST.paperOn(e.pal) }], { cap: b.h * 0.72 }), () => ({ a: c01((k - 0.4) / 0.4) }))
  })
})

add('l29', '一个个圈出来（词排一排，出来一个就被手绘圈圈一下）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  rowOrGrid(e, z, s.items.length).forEach((b, i) => {
    const age = s.age - startOf(s, i)
    const laid = word(e, s.items[i] as string, ins(b, Math.min(b.w, b.h) * 0.2), 'round', ST.sticker(e.pal, e.pal.b, e.pal.a), age, 'pop', 0.3, 0.6)
    scribbleRing(e, pad(laid.box, laid.size * 0.35, laid.size * 0.3), c01((age - 0.2) / 0.4), alt(e, i)[0], Math.max(2, laid.size * 0.07))
  })
})

add('l30', '波浪下划线（左对齐一列词，每个词下面画一道主色波浪线）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  col(z, s.items.length, 0.3).forEach((b, i) => {
    const age = s.age - startOf(s, i)
    const laid = word(e, s.items[i] as string, { x: b.x + b.w * 0.06, y: b.y, w: b.w * 0.88, h: b.h }, 'round', ST.sticker(e.pal, e.pal.b, e.pal.a), age, 'rise', 0.34, 0.85, 'left')
    const lb = laid.box
    squiggle(e, lb.x, lb.y + lb.h + laid.size * 0.18, lb.w, laid.size * 0.07, c01((age - 0.15) / 0.4), e.pal.a, Math.max(2, laid.size * 0.07), Math.max(2, Math.round(lb.w / (laid.size * 1.2))))
  })
})

add('l31', '箭头流程（A → B → C，一个出来箭头画过去，下一个再出来）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const n = s.items.length
  const horizontal = z.w / n > e.S * 0.18
  const boxes = horizontal ? row(z, n, 0.4) : col(z, n, 0.45)
  boxes.forEach((b, i) => {
    const k = c01(kOf(s, i, 0.32))
    around(e, b, backOut(k, 2), 0, () => {
      stickerCard(e, ins(b, Math.min(b.w, b.h) * 0.04), { fill: alt(e, i)[0], shadow: e.pal.ink, r: Math.min(b.w, b.h) * 0.2, sd: 0.006, salt: i })
      paintLaid(e, typeset(e.ctx, ins(b, Math.min(b.w, b.h) * 0.16), [{ text: s.items[i] as string, font: 'round', style: ST.paperOn(e.pal) }], { cap: b.h * 0.5 }))
    })
    const nb = boxes[i + 1]
    if (nb) {
      const ak = c01((s.age - startOf(s, i) - 0.2) / Math.max(0.2, startOf(s, i + 1) - startOf(s, i)))
      const lw = Math.max(3, e.S * 0.006)
      if (horizontal) arrow(e, b.x + b.w + lw * 2, b.y + b.h / 2, nb.x - lw * 3, nb.y + nb.h / 2, -0.25, ak, e.pal.b, lw)
      else arrow(e, b.x + b.w * 0.5, b.y + b.h + lw, nb.x + nb.w * 0.5, nb.y - lw * 2, 0.4, ak, e.pal.b, lw)
    }
  })
})

add('l32', '竖条并排（每个词竖着写在一根色条里，色条从上面掉下来）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const ctx = e.ctx
  row(z, s.items.length, 0.18).forEach((b, i) => {
    const k = c01(kOf(s, i, 0.45))
    if (k <= 0) return
    const dy = -(1 - bounceOut(k)) * z.h
    const chars = Array.from(s.items[i] as string)
    const bh = Math.min(b.h, b.w * (chars.length * 0.95 + 0.6))
    const bar: Box = { x: b.x, y: b.y + (b.h - bh) / 2 + dy, w: b.w, h: bh }
    stickerCard(e, bar, { fill: alt(e, i)[0], shadow: e.pal.ink, r: b.w * 0.2, sd: 0.006, salt: i * 2 })
    const lines = chars.map((c) => ({ text: c, font: 'round' as FontKey, style: ST.paperOn(e.pal) }))
    paintLaid(e, typeset(ctx, ins(bar, b.w * 0.16), lines, { cap: b.w * 0.66, gap: -0.05 }))
  })
})

add('l33', '翻面方块（每个词一块方牌，左边小方块写序号，翻过来）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const ctx = e.ctx
  col(z, s.items.length, 0.16).forEach((b, i) => {
    const k = c01(kOf(s, i, 0.42))
    if (k <= 0) return
    const c = Math.cos((1 - cubicOut(k)) * Math.PI)
    ctx.save()
    ctx.translate(b.x + b.w / 2, b.y + b.h / 2)
    ctx.scale(1, Math.max(0.02, Math.abs(c)))
    ctx.translate(-(b.x + b.w / 2), -(b.y + b.h / 2))
    const back = c < 0
    stickerCard(e, b, { fill: back ? e.pal.b : e.pal.paper, edge: e.pal.b, shadow: e.pal.a, r: b.h * 0.2, sd: 0.006, salt: i })
    if (!back) {
      const q: Box = { x: b.x + b.h * 0.12, y: b.y + b.h * 0.12, w: b.h * 0.76, h: b.h * 0.76 }
      ctx.fillStyle = alt(e, i)[0]
      rrPath(ctx, q, q.h * 0.2)
      ctx.fill()
      paintLaid(e, typeset(ctx, q, [{ text: String(i + 1), font: 'cartoon', style: ST.paperOn(e.pal) }], { cap: q.h * 0.7 }))
      paintLaid(e, typeset(ctx, ins({ x: b.x + b.h * 1.05, y: b.y, w: b.w - b.h * 1.15, h: b.h }, b.h * 0.15), [{ text: s.items[i] as string, font: 'round', style: ST.solid(e.pal.b) }], { cap: b.h * 0.55, align: 'left' }))
    }
    ctx.restore()
  })
})

add('l34', '错版对齐（每个词的副色版先错开一大截，滑过来和主色版对齐）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  col(z, s.items.length, 0.12).forEach((b, i) => {
    const k = cubicOut(c01(kOf(s, i, 0.4)))
    const st: TStyle = { ...ST.misregOn(e.pal, alt(e, i)[0], alt(e, i)[1]), sdx: 0.06 + (1 - k) * 0.7, sdy: 0.05 }
    word(e, s.items[i] as string, b, 'round', st, s.age - startOf(s, i), 'ghost', 0.3, 0.85)
  })
})

add('l35', '立体块字（每个词是带厚度的立体字，一行行砸下来）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  col(z, s.items.length, 0.1).forEach((b, i) => {
    word(e, s.items[i] as string, b, 'round', ST.block(e.pal, alt(e, i)[0], alt(e, i)[1]), s.age - startOf(s, i), 'dropLine', 0.42, 0.85)
  })
})

add('l36', '网点卡（每张卡铺满主色网点，副色边，词从底下长出来）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const ctx = e.ctx
  rowOrGrid(e, z, s.items.length).forEach((b0, i) => {
    const k = c01(kOf(s, i, 0.35))
    if (k <= 0) return
    const b = ins(b0, Math.min(b0.w, b0.h) * 0.06)
    const hh = b.h * backOut(k, 1.6)
    const card: Box = { x: b.x, y: b.y + b.h - hh, w: b.w, h: hh }
    stickerCard(e, card, { fill: e.pal.paper, edge: e.pal.b, shadow: e.pal.b, r: e.S * 0.012, sd: 0.006, salt: i })
    ctx.save()
    rrPath(ctx, card, e.S * 0.012)
    ctx.clip()
    const pat = dotPattern(ctx, rgba(alt(e, i)[0], 0.55), e.S * 0.012, 0.38)
    if (pat) {
      ctx.fillStyle = pat
      ctx.fillRect(card.x, card.y, card.w, card.h)
    }
    ctx.restore()
    word(e, s.items[i] as string, ins(b, Math.min(b.w, b.h) * 0.12), 'round', ST.sticker(e.pal, e.pal.b, e.pal.a), s.age - startOf(s, i) - 0.12, 'grow', 0.34, 0.5)
  })
})

add('l37', '扑克一叠（卡片从下面一张张滑上来，往右上错开叠着）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const n = s.items.length
  const cw = z.w * 0.62
  const chh = Math.min(z.h / (1 + (n - 1) * 0.42), cw * 0.45)
  for (let i = 0; i < n; i += 1) {
    const k = c01(kOf(s, i, 0.4))
    if (k <= 0) continue
    const x = z.x + ((z.w - cw) * i) / Math.max(1, n - 1)
    const y = z.y + z.h - chh - i * chh * 0.42
    const dy = (1 - cubicOut(k)) * e.H * 0.4
    const b: Box = { x, y: y + dy, w: cw, h: chh }
    stickerCard(e, b, { fill: i % 2 ? e.pal.b : e.pal.a, edge: e.pal.paper, shadow: e.pal.ink, r: chh * 0.18, lw: 0.004, sd: 0.007, salt: i })
    paintLaid(e, typeset(e.ctx, ins(b, chh * 0.18), [{ text: `${numStr(i)}  ${s.items[i]}`, font: 'round', style: ST.paperOn(e.pal) }], { cap: chh * 0.48, align: 'left' }))
  }
})

add('l38', '标签云（大小不一的词歪歪斜斜挤在一起，一个个弹出来）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const n = s.items.length
  const boxes = grid(z, n, e.land, 0)
  boxes.forEach((b0, i) => {
    const scl = 0.7 + ((i * 37) % 10) / 30
    const b: Box = { x: b0.x + b0.w * (1 - scl) * 0.5 + jitStatic(i) * b0.w * 0.08, y: b0.y + b0.h * (1 - scl) * 0.5, w: b0.w * scl, h: b0.h * scl }
    const age = s.age - startOf(s, i)
    const fonts: FontKey[] = ['round', 'cartoon', 'cond', 'round']
    const f = fonts[i % fonts.length] as FontKey
    const st = i % 3 === 0 ? ST.sticker(e.pal) : i % 3 === 1 ? ST.sticker(e.pal, e.pal.b, e.pal.a) : { ...ST.hollow(e.pal, e.pal.b), stroke: e.pal.paper, sw: 0.14 }
    const laid = typeset(e.ctx, b, [{ text: s.items[i] as string, font: f, style: st, rot: hashSign(i) * 0.08 }], { cap: b.h * 0.7 })
    playLaid(e, laid, 'pop', age, 0.34)
  })
})
const jitStatic = (i: number): number => ((i * 53) % 7) / 7 - 0.5

add('l39', '左右交错（词一左一右对齐，底条从各自那边推出来）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const ctx = e.ctx
  col(z, s.items.length, 0.14).forEach((b, i) => {
    const right = i % 2 === 1
    const k = cubicOut(c01(kOf(s, i, 0.32)))
    const laid = typeset(ctx, { x: b.x + b.w * 0.05, y: b.y, w: b.w * 0.8, h: b.h }, [{ text: s.items[i] as string, font: 'round', style: ST.paperOn(e.pal), align: right ? 'right' : 'left' }], { cap: b.h * 0.66, align: right ? 'right' : 'left' })
    const plate = pad(laid.box, laid.size * 0.4, laid.size * 0.18)
    const full = right ? { ...plate, w: b.x + b.w - plate.x } : { ...plate, x: b.x, w: plate.x + plate.w - b.x }
    const w = full.w * k
    ctx.fillStyle = alt(e, i)[0]
    wobRect(e, right ? { ...full, x: full.x + full.w - w, w } : { ...full, w }, laid.size * 0.2, 0.0015, i)
    ctx.fill()
    paintLaid(e, laid, () => ({ a: c01((k - 0.5) * 2) }))
  })
})

add('l40', '一二三印章（每行左边一枚主色圆章写一 / 二 / 三，盖下去，后面词）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const ctx = e.ctx
  col(z, s.items.length, 0.2).forEach((b, i) => {
    const k = c01(kOf(s, i, 0.28))
    const r = b.h * 0.48
    const sb: Box = { x: b.x, y: b.y + b.h / 2 - r, w: r * 2, h: r * 2 }
    if (k > 0)
      around(e, sb, 1 + Math.pow(1 - k, 2) * 1.6, -0.12, () => {
        ctx.globalAlpha *= c01(k * 3)
        ctx.strokeStyle = e.pal.a
        ctx.lineWidth = r * 0.12
        wobCircle(e, b.x + r, b.y + b.h / 2, r * 0.9, 0.012, i * 5)
        ctx.stroke()
        paintLaid(e, typeset(ctx, ins(sb, r * 0.4), [{ text: CN[i] ?? String(i + 1), font: 'serif', style: ST.solid(e.pal.a) }], { cap: r * 1.1 }))
      })
    word(e, s.items[i] as string, { x: b.x + r * 2.4, y: b.y, w: b.w - r * 2.4, h: b.h }, 'round', ST.sticker(e.pal, e.pal.b, e.pal.a), s.age - startOf(s, i) - 0.12, 'slideL', 0.32, 0.68, 'left')
  })
})

add('l41', '排行条（每个词后面一根色条按排名从长到短伸出来）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const ctx = e.ctx
  const n = s.items.length
  col(z, n, 0.25).forEach((b, i) => {
    const k = c01(kOf(s, i, 0.5))
    const labelW = b.w * 0.34
    word(e, s.items[i] as string, { x: b.x, y: b.y, w: labelW, h: b.h }, 'round', ST.sticker(e.pal, e.pal.b, e.pal.a), s.age - startOf(s, i), 'slideL', 0.3, 0.7, 'right')
    const full = (b.w - labelW - b.h * 0.3) * (1 - (i / Math.max(1, n)) * 0.55)
    const w = full * backOut(k, 1.2)
    if (w <= 1) return
    const bar: Box = { x: b.x + labelW + b.h * 0.3, y: b.y + b.h * 0.18, w, h: b.h * 0.64 }
    ctx.fillStyle = e.pal.ink
    rrPath(ctx, { ...bar, x: bar.x + e.S * 0.005, y: bar.y + e.S * 0.005 }, bar.h * 0.3)
    ctx.fill()
    ctx.fillStyle = alt(e, i)[0]
    rrPath(ctx, bar, bar.h * 0.3)
    ctx.fill()
    halftoneBox(e, { x: bar.x + bar.w * 0.65, y: bar.y, w: bar.w * 0.35, h: bar.h }, rgba(e.pal.paper, 0.35), e.S * 0.01, 'x')
  })
})

add('l42', '爪印小路（一条虚线小路弯弯绕过去，爪印一路走，词按顺序落在路边）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const ctx = e.ctx
  const n = s.items.length
  const pts: Array<[number, number]> = []
  for (let i = 0; i <= 40; i += 1) {
    const u = i / 40
    pts.push([z.x + z.w * (0.08 + 0.84 * u), z.y + z.h * (0.55 + Math.sin(u * Math.PI * Math.max(2, n - 0.5)) * 0.25)])
  }
  const k = c01(s.age / Math.max(0.6, startOf(s, n - 1) + 0.4))
  const shown = Math.floor(k * 40)
  ctx.fillStyle = e.pal.a
  for (let i = 1; i < shown; i += 3) {
    const p = pts[i] as [number, number]
    const q = pts[i + 1] ?? p
    ctx.save()
    ctx.translate(p[0], p[1] + (i % 2 ? -1 : 1) * e.S * 0.008)
    ctx.rotate(Math.atan2(q[1] - p[1], q[0] - p[0]) + Math.PI / 2)
    pawPath(ctx, 0, 0, e.S * 0.022)
    ctx.fill()
    ctx.restore()
  }
  for (let i = 0; i < n; i += 1) {
    const p = pts[Math.round(((i + 0.5) / n) * 40)] as [number, number]
    const up = i % 2 === 0
    const bw = (z.w / n) * 1.5
    word(e, s.items[i] as string, { x: p[0] - bw / 2, y: up ? p[1] - z.h * 0.42 : p[1] + z.h * 0.06, w: bw, h: z.h * 0.32 }, 'round', ST.sticker(e.pal, e.pal.b, e.pal.a), s.age - startOf(s, i) - 0.1, 'pop', 0.32, 0.62)
  }
})

add('l43', '开窗格（一扇扇窗户两边推开，窗里露出词）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const ctx = e.ctx
  grid(z, s.items.length, e.land, 0.1).forEach((b0, i) => {
    const b = ins(b0, Math.min(b0.w, b0.h) * 0.04)
    const k = c01(kOf(s, i, 0.4))
    if (k <= 0) return
    stickerCard(e, b, { fill: e.pal.paper, edge: e.pal.b, shadow: e.pal.b, r: e.S * 0.006, sd: 0.006, salt: i })
    paintLaid(e, typeset(ctx, ins(b, Math.min(b.w, b.h) * 0.15), [{ text: s.items[i] as string, font: 'round', style: ST.solid(alt(e, i)[0]) }], { cap: b.h * 0.45 }))
    const open = cubicOut(c01((k - 0.15) / 0.85))
    ctx.fillStyle = alt(e, i)[0]
    const hw = (b.w / 2) * (1 - open)
    ctx.fillRect(b.x, b.y, hw, b.h)
    ctx.fillRect(b.x + b.w - hw, b.y, hw, b.h)
  })
})

add('l44', '胶带条（每个词贴在一截斜着的胶带上，一左一右歪）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const ctx = e.ctx
  col(z, s.items.length, 0.24).forEach((b, i) => {
    const k = cubicOut(c01(kOf(s, i, 0.3)))
    if (k <= 0) return
    const laid = typeset(ctx, ins(b, b.h * 0.1), [{ text: s.items[i] as string, font: 'round', style: ST.solid(e.pal.ink) }], { cap: b.h * 0.6 })
    const t = pad(laid.box, laid.size * 0.55, laid.size * 0.2)
    around(e, t, 1, hashSign(i) * 0.04, () => {
      const w = t.w * k
      ctx.beginPath()
      ctx.moveTo(t.x, t.y)
      ctx.lineTo(t.x + w, t.y)
      for (let j = 0; j <= 6; j += 1) ctx.lineTo(t.x + w + (j % 2 ? t.h * 0.07 : 0), t.y + (t.h * j) / 6)
      ctx.lineTo(t.x, t.y + t.h)
      for (let j = 6; j >= 0; j -= 1) ctx.lineTo(t.x - (j % 2 ? t.h * 0.07 : 0), t.y + (t.h * j) / 6)
      ctx.closePath()
      ctx.fillStyle = rgba(i % 2 ? e.pal.soft : mixSoft(e), 0.95)
      ctx.fill()
      paintLaid(e, laid, (g) => ({ a: g.cx < t.x + w ? 1 : 0 }))
    })
  })
})
const mixSoft = (e: Env3): string => e.pal.paper

add('l45', '圆环绕转（词等距排在一个圆环上，整圈慢慢转）', (e, s) => {
  const z = ins(s.zone, e.S * 0.015)
  const ctx = e.ctx
  const [cx, cy] = ctr(z)
  const rx = z.w * 0.36
  const ry = z.h * 0.36
  const n = s.items.length
  const k = cubicOut(c01(s.age / 0.5))
  ctx.strokeStyle = rgba(e.pal.b, 0.7)
  ctx.setLineDash([e.S * 0.01, e.S * 0.012])
  ctx.lineWidth = Math.max(2, e.S * 0.004)
  ctx.beginPath()
  ctx.ellipse(cx, cy, rx * k, ry * k, 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])
  if (s.title.trim()) word(e, s.title, { x: cx - rx * 0.6, y: cy - ry * 0.3, w: rx * 1.2, h: ry * 0.6 }, 'round', ST.sticker(e.pal), s.age, 'pop', 0.34, 0.8)
  for (let i = 0; i < n; i += 1) {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2 + s.age * 0.35
    const x = cx + Math.cos(a) * rx
    const y = cy + Math.sin(a) * ry
    const bw = Math.min(z.w * 0.36, rx * 1.1)
    word(e, s.items[i] as string, { x: x - bw / 2, y: y - ry * 0.25, w: bw, h: ry * 0.5 }, 'round', ST.sticker(e.pal, alt(e, i)[0], alt(e, i)[1]), s.age - startOf(s, i), 'pop', 0.34, 0.8)
  }
})

add('l46', '吊牌晃（顶上一根绳，每个词一块小木牌挂着晃，挨个荡进来）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const ctx = e.ctx
  const n = s.items.length
  const y0 = z.y + z.h * 0.05
  ctx.strokeStyle = e.pal.b
  ctx.lineWidth = Math.max(2, e.S * 0.004)
  ctx.beginPath()
  ctx.moveTo(z.x, y0)
  ctx.lineTo(z.x + z.w * cubicOut(c01(s.age / 0.3)), y0)
  ctx.stroke()
  row(z, n, 0.1).forEach((b, i) => {
    const k = c01(kOf(s, i, 0.7))
    if (k <= 0) return
    const px = b.x + b.w / 2
    const rot = (1 - elasticOut(k)) * 1.2 + Math.sin(s.age * 2.8 + i * 1.3) * 0.05
    ctx.save()
    ctx.translate(px, y0)
    ctx.rotate(rot)
    const bh = Math.min(b.h * 0.7, b.w * 0.75)
    const board: Box = { x: -b.w / 2, y: b.h * 0.2, w: b.w, h: bh }
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(-b.w * 0.3, board.y)
    ctx.moveTo(0, 0)
    ctx.lineTo(b.w * 0.3, board.y)
    ctx.stroke()
    stickerCard(e, board, { fill: alt(e, i)[0], shadow: e.pal.ink, r: bh * 0.15, sd: 0.006, salt: i })
    paintLaid(e, typeset(ctx, ins(board, bh * 0.15), [{ text: s.items[i] as string, font: 'round', style: ST.paperOn(e.pal) }], { cap: bh * 0.5 }))
    ctx.restore()
  })
})

add('l47', '窄体竖线分隔（一行窄长大字，词之间主色竖线，一个个拉伸弹回）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const ctx = e.ctx
  const boxes = rowOrGrid(e, z, s.items.length)
  boxes.forEach((b, i) => {
    word(e, s.items[i] as string, b, 'cond', ST.sticker(e.pal, alt(e, i)[1], alt(e, i)[0]), s.age - startOf(s, i), 'stretch', 0.34, 0.75)
    const nb = boxes[i + 1]
    if (nb && Math.abs(nb.y - b.y) < 1) {
      const k = cubicOut(c01((s.age - startOf(s, i)) / 0.3))
      const x = (b.x + b.w + nb.x) / 2
      ctx.fillStyle = e.pal.a
      ctx.fillRect(x - e.S * 0.004, b.y + b.h * (0.5 - 0.3 * k), e.S * 0.008, b.h * 0.6 * k)
    }
  })
})

add('l48', '中心飞散（所有词先挤在中间，一个个飞到自己的格子里）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const [cx, cy] = ctr(z)
  grid(z, s.items.length, e.land, 0.1).forEach((b, i) => {
    const k = c01(kOf(s, i, 0.45))
    if (k <= 0) return
    const [bx, by] = ctr(b)
    const sp = spring(k)
    around(e, b, 0.4 + 0.6 * Math.min(1.1, sp), (1 - sp) * 0.6, () => {
      stickerCard(e, ins(b, Math.min(b.w, b.h) * 0.06), { fill: alt(e, i)[0], shadow: e.pal.ink, r: Math.min(b.w, b.h) * 0.16, sd: 0.007, salt: i })
      paintLaid(e, typeset(e.ctx, ins(b, Math.min(b.w, b.h) * 0.18), [{ text: s.items[i] as string, font: 'round', style: ST.paperOn(e.pal) }], { cap: b.h * 0.45 }))
    }, (cx - bx) * (1 - sp), (cy - by) * (1 - sp))
  })
})

add('l49', '翻页记分牌（每个词一块上下两半的翻页牌，啪嗒翻下来）', (e, s) => {
  const z = withTitle(e, s, s.zone)
  const ctx = e.ctx
  col(z, s.items.length, 0.16).forEach((b, i) => {
    const k = c01(kOf(s, i, 0.35))
    if (k <= 0) return
    const laid = typeset(ctx, ins(b, b.h * 0.14), [{ text: s.items[i] as string, font: 'cond', style: ST.paperOn(e.pal), track: 0.05 }], { cap: b.h * 0.7 })
    const plate = pad(laid.box, laid.size * 0.4, laid.size * 0.12)
    const mid = plate.y + plate.h / 2
    ctx.fillStyle = e.pal.ink
    rrPath(ctx, { ...plate, x: plate.x + e.S * 0.005, y: plate.y + e.S * 0.006 }, plate.h * 0.12)
    ctx.fill()
    ctx.fillStyle = alt(e, i)[1]
    rrPath(ctx, plate, plate.h * 0.12)
    ctx.fill()
    // 下半先在
    ctx.save()
    ctx.beginPath()
    ctx.rect(plate.x - 4, mid, plate.w + 8, plate.h)
    ctx.clip()
    paintLaid(e, laid)
    ctx.restore()
    // 上半翻下来
    const flip = bounceOut(k)
    ctx.save()
    ctx.translate(0, mid)
    ctx.scale(1, Math.max(0.02, flip))
    ctx.translate(0, -mid)
    ctx.beginPath()
    ctx.rect(plate.x - 4, plate.y - 4, plate.w + 8, plate.h / 2 + 4)
    ctx.clip()
    ctx.fillStyle = alt(e, i)[0]
    rrPath(ctx, plate, plate.h * 0.12)
    ctx.fill()
    paintLaid(e, laid)
    ctx.restore()
    ctx.fillStyle = e.pal.ink
    ctx.fillRect(plate.x, mid - 1, plate.w, 2)
  })
})

add('l50', '太阳光芒（中间一颗太阳，光芒一根根伸出去，每根末端冒出一个词）', (e, s) => {
  const z = ins(s.zone, e.S * 0.015)
  const ctx = e.ctx
  const [cx, cy] = ctr(z)
  const n = s.items.length
  const R = Math.min(z.w, z.h) * 0.16
  sun(e, cx, cy, R, c01(s.age / 0.4), e.pal.a, s.age * 0.4, 0, true)
  if (s.title.trim()) paintLaid(e, typeset(ctx, { x: cx - R * 0.8, y: cy - R * 0.5, w: R * 1.6, h: R }, [{ text: s.title, font: 'round', style: ST.paperOn(e.pal) }], { cap: R * 0.6 }))
  for (let i = 0; i < n; i += 1) {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2
    const k = c01(kOf(s, i, 0.4))
    const r0 = R * 1.3
    const rx = z.w * 0.32
    const ry = z.h * 0.34
    const ex = cx + Math.cos(a) * rx
    const ey = cy + Math.sin(a) * ry
    ctx.strokeStyle = e.pal.b
    ctx.lineWidth = Math.max(3, e.S * 0.007)
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0)
    const kk = cubicOut(k)
    ctx.lineTo(cx + Math.cos(a) * r0 + (ex - cx - Math.cos(a) * r0) * kk * 0.6, cy + Math.sin(a) * r0 + (ey - cy - Math.sin(a) * r0) * kk * 0.6)
    ctx.stroke()
    const bw = Math.min(z.w * 0.36, rx * 0.9)
    word(e, s.items[i] as string, { x: ex - bw / 2, y: ey - ry * 0.2, w: bw, h: ry * 0.4 }, 'round', ST.sticker(e.pal, alt(e, i)[1], alt(e, i)[0]), s.age - startOf(s, i) - 0.15, 'pop', 0.3, 0.8)
  }
})

// ── 导出 ─────────────────────────────────────────────────────────────

export const LIST_DESIGNS: readonly ListDesign[] = D
const BY = new Map(D.map((d) => [d.id, d]))
export const listDesign = (id: string): ListDesign | undefined => BY.get(id)

/** 画一组并列词：退场统一（最后 0.3 秒往上缩淡） */
export function drawList(e: Env3, id: string, s: ListIn): void {
  const d = BY.get(id) ?? (D[0] as ListDesign)
  if (!s.items.length) return
  const o = c01((s.age - (s.life - 0.3)) / 0.3)
  if (o >= 1) return
  const ctx = e.ctx
  ctx.save()
  if (o > 0) {
    const cx = s.zone.x + s.zone.w / 2
    const cy = s.zone.y + s.zone.h / 2
    ctx.globalAlpha *= 1 - cubicOut(o)
    ctx.translate(cx, cy - o * e.S * 0.03)
    ctx.scale(1 - 0.1 * o, 1 - 0.1 * o)
    ctx.translate(-cx, -cy)
  }
  d.draw(e, s)
  ctx.restore()
}
