/**
 * 风格3「双色海报」MG 动画库（g01–g50）：画面上冒出来的小图形动画（太阳、三角旗、爪印、闪光短线、爱心、闪电、对勾…）。
 *
 * 每个设计拿到一块方形区域（box，通常在人头旁边）、出现了几秒 / 一共停几秒、可选的字（旗子 / 横幅 / 气泡 / 印章上写的）；
 * 进场有自己的动作，进场后一直在动（转、飘、晃、闪），线条每秒抖 8 次像手绘动画。退场统一（最后 0.25 秒缩没）。
 */
import {
  ST,
  arrow,
  backOut,
  bounceOut,
  boltPath,
  burstPath,
  c01,
  checkMark,
  cloudPath,
  cubicInOut,
  cubicOut,
  dotPattern,
  dropPath,
  elasticOut,
  hash,
  heartPath,
  jit,
  pawPath,
  paintLaid,
  pennant,
  rgba,
  ribbon,
  rrPath,
  scribbleRing,
  squiggle,
  starPath,
  stickerCard,
  strokePart,
  sun,
  ticks,
  typeset,
  wobCircle,
  type Box,
  type Env3
} from './fxR3Kit'

export type MgIn = { age: number; life: number; box: Box; text: string; idx: number }
export type MgDesign = { id: string; name: string; draw: (e: Env3, s: MgIn) => void }

const D: MgDesign[] = []
const add = (id: string, name: string, draw: (e: Env3, s: MgIn) => void): void => {
  D.push({ id, name, draw })
}

// ── 小工具 ───────────────────────────────────────────────────────────

type G = { cx: number; cy: number; r: number; lw: number }
/** 区域中心、半径、线宽 */
const geo = (b: Box): G => {
  const r = Math.min(b.w, b.h) / 2
  return { cx: b.x + b.w / 2, cy: b.y + b.h / 2, r, lw: Math.max(2.5, r * 0.07) }
}
const k = (s: MgIn, d = 0.45, delay = 0): number => c01((s.age - delay) / d)
function at(e: Env3, x: number, y: number, sc: number, rot: number, draw: () => void): void {
  if (sc <= 0.001) return
  const ctx = e.ctx
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.scale(sc, sc)
  draw()
  ctx.restore()
}
/** 线条样式 */
const pen = (e: Env3, color: string, lw: number): void => {
  const ctx = e.ctx
  ctx.strokeStyle = color
  ctx.lineWidth = lw
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
}
/** 带副色硬投影地填一个形状 */
function fillSh(e: Env3, path: (ox: number, oy: number) => void, color: string, sh: string, off: number): void {
  const ctx = e.ctx
  path(off, off * 1.15)
  ctx.fillStyle = sh
  ctx.fill()
  path(0, 0)
  ctx.fillStyle = color
  ctx.fill()
}
const word = (s: MgIn, def: string): string => (s.text.trim() || def).slice(0, 8)

// ── 设计 ─────────────────────────────────────────────────────────────

add('g01', '转动太阳（圆一下弹出来，射线一根根伸出，一直慢慢转）', (e, s) => {
  const g = geo(s.box)
  sun(e, g.cx, g.cy, g.r * 0.42, k(s, 0.6), e.pal.a, s.age * 0.7, 12, true)
})

add('g02', '三角旗（旗杆升起来，燕尾旗飘开写着字，一直飘）', (e, s) => {
  const g = geo(s.box)
  pennant(e, g.cx - g.r * 0.7, g.cy - g.r * 0.65, g.r * 1.5, g.r * 0.5, k(s, 0.6), e.pal.b, word(s, 'MOVE'), e.pal.paper, s.age * 3.4)
})

add('g03', '爪印走路（一串爪印一步一步走过去，再从头走）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const steps = 5
  const cyc = (s.age * 2.2) % (steps + 2)
  for (let i = 0; i < steps; i += 1) {
    const a = c01(cyc - i)
    if (a <= 0) continue
    const fade = cyc > steps ? 1 - c01(cyc - steps) : 1
    const x = g.cx - g.r * 0.85 + (g.r * 1.7 * i) / (steps - 1)
    const y = g.cy + (i % 2 ? -g.r * 0.18 : g.r * 0.18)
    ctx.globalAlpha = fade
    at(e, x, y, backOut(c01(a * 2), 2.2), Math.PI / 2 + (i % 2 ? -0.25 : 0.25), () => {
      ctx.fillStyle = i % 2 ? e.pal.b : e.pal.a
      pawPath(ctx, 0, 0, g.r * 0.38)
      ctx.fill()
    })
  }
  ctx.globalAlpha = 1
})

add('g04', '闪光短线（三道短线一下下闪，像参考图太阳旁边那几道）', (e, s) => {
  const g = geo(s.box)
  const p = (s.age * 1.6) % 1
  const kk = p < 0.5 ? cubicOut(p / 0.5) : 1 - cubicOut((p - 0.5) / 0.5) * 0.6
  ticks(e, g.cx - g.r * 0.4, g.cy + g.r * 0.4, g.r * 0.3, g.r * 0.5 * kk, 3, -Math.PI * 0.9, -Math.PI * 0.1, k(s, 0.4), e.pal.b, g.lw * 1.2)
})

add('g05', '速度线（几道长短不一的横线嗖嗖地划过去）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  pen(e, e.pal.b, g.lw)
  for (let i = 0; i < 5; i += 1) {
    const p = (s.age * 1.8 + hash(i) * 0.9) % 1
    const len = g.r * (0.5 + hash(i * 3) * 0.7)
    const x = g.cx + g.r - p * g.r * 2.6
    const y = g.cy - g.r * 0.7 + (g.r * 1.4 * i) / 4
    ctx.globalAlpha = Math.sin(p * Math.PI) * c01(s.age * 4)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + len, y)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
})

add('g06', '爆炸贴（锯齿爆炸贴转着弹出来，写着字，一直轻轻转）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const kk = k(s, 0.4)
  at(e, g.cx, g.cy, backOut(kk, 2.6), s.age * 0.3 + (1 - kk) * 1.2, () => {
    fillSh(e, (ox, oy) => burstPath(e, ox, oy, g.r * 0.85, 14, 0.8, 0, 1), e.pal.a, e.pal.b, g.r * 0.06)
    paintLaid(e, typeset(ctx, { x: -g.r * 0.6, y: -g.r * 0.32, w: g.r * 1.2, h: g.r * 0.64 }, [{ text: word(s, 'NEW'), font: 'cartoon', style: ST.paperOn(e.pal) }], { cap: g.r * 0.55 }))
  })
})

add('g07', '爱心冒泡（几颗大小不一的心一颗颗往上飘）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  for (let i = 0; i < 5; i += 1) {
    const p = (s.age * 0.7 + i / 5) % 1
    if (s.age < i * 0.15) continue
    const x = g.cx + Math.sin(p * 6 + i * 2) * g.r * 0.35 + (hash(i) - 0.5) * g.r * 0.6
    const y = g.cy + g.r * 0.8 - p * g.r * 1.8
    const sz = g.r * (0.25 + hash(i * 3) * 0.25) * backOut(c01(p * 5), 2)
    ctx.globalAlpha = 1 - c01((p - 0.7) / 0.3)
    fillSh(e, (ox, oy) => heartPath(ctx, x + ox, y + oy, sz), i % 2 ? e.pal.b : e.pal.a, e.pal.ink, sz * 0.08)
  }
  ctx.globalAlpha = 1
})

add('g08', '闪电（一道闪电劈下来闪两下，旁边炸几道短线）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const kk = k(s, 0.25)
  const flick = s.age < 0.5 ? (Math.floor(s.age * 16) % 2 ? 1 : 0.4) : 1
  ctx.globalAlpha = flick
  at(e, g.cx, g.cy - (1 - cubicOut(kk)) * g.r, backOut(kk, 2), 0.1, () => {
    fillSh(e, (ox, oy) => boltPath(ctx, ox, oy, g.r * 1.5), e.pal.a, e.pal.b, g.r * 0.07)
  })
  ctx.globalAlpha = 1
  const p = (s.age * 1.2) % 1
  ticks(e, g.cx, g.cy, g.r * 0.85, g.r * 0.25, 5, -Math.PI * 0.9, Math.PI * 0.1, p < 0.6 ? p / 0.6 : 1, e.pal.b, g.lw)
})

add('g09', '音符（两个音符一跳一跳往上飘）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  for (let i = 0; i < 2; i += 1) {
    const p = (s.age * 0.6 + i * 0.5) % 1
    const x = g.cx + (i ? g.r * 0.3 : -g.r * 0.35) + Math.sin(p * 8) * g.r * 0.08
    const y = g.cy + g.r * 0.5 - p * g.r * 1.1 - Math.abs(Math.sin(s.age * 6 + i)) * g.r * 0.08
    const sz = g.r * 0.36
    ctx.globalAlpha = Math.sin(p * Math.PI) * c01(s.age * 3)
    ctx.fillStyle = i ? e.pal.b : e.pal.a
    ctx.beginPath()
    ctx.ellipse(x, y, sz * 0.32, sz * 0.24, -0.4, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillRect(x + sz * 0.22, y - sz * 1.1, sz * 0.1, sz * 1.1)
    ctx.beginPath()
    ctx.moveTo(x + sz * 0.32, y - sz * 1.1)
    ctx.quadraticCurveTo(x + sz * 0.8, y - sz * 0.9, x + sz * 0.6, y - sz * 0.45)
    ctx.lineTo(x + sz * 0.32, y - sz * 0.75)
    ctx.fill()
  }
  ctx.globalAlpha = 1
})

add('g10', '弯箭头（一道手绘弯箭头一笔画出来，指向 box 的左下）', (e, s) => {
  const g = geo(s.box)
  const wob = Math.sin(s.age * 4) * g.r * 0.04
  arrow(e, g.cx + g.r * 0.8, g.cy - g.r * 0.6, g.cx - g.r * 0.7 + wob, g.cy + g.r * 0.6 + wob, -0.35, k(s, 0.45), e.pal.a, g.lw * 1.3)
})

add('g11', '手绘圈（主色手绘圈画一圈，像在圈重点）', (e, s) => {
  const g = geo(s.box)
  scribbleRing(e, { x: g.cx - g.r * 0.9, y: g.cy - g.r * 0.6, w: g.r * 1.8, h: g.r * 1.2 }, k(s, 0.5), e.pal.a, g.lw * 1.2)
})

add('g12', '波浪线（一道波浪线从左画到右，之后一直轻轻波动）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  ctx.save()
  ctx.translate(Math.sin(s.age * 3) * g.r * 0.03, 0)
  squiggle(e, g.cx - g.r * 0.9, g.cy, g.r * 1.8, g.r * 0.14, k(s, 0.45), e.pal.b, g.lw * 1.3, 4)
  ctx.restore()
})

add('g13', '圆圈对勾（主色圆弹出来，纸色对勾一笔打上去）', (e, s) => {
  const g = geo(s.box)
  at(e, g.cx, g.cy, backOut(k(s, 0.35), 2.4), 0, () => {
    fillSh(e, (ox, oy) => wobCircle(e, ox, oy, g.r * 0.7, 0.01, 2), e.pal.a, e.pal.b, g.r * 0.06)
  })
  checkMark(e, g.cx, g.cy, g.r * 0.8, k(s, 0.35, 0.25), e.pal.paper, g.lw * 1.8)
})

add('g14', '打叉（副色圆里两笔叉画出来，抖一下）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const sh = s.age > 0.5 && s.age < 0.75 ? jit(e, 1) * g.r * 0.05 : 0
  at(e, g.cx + sh, g.cy, backOut(k(s, 0.35), 2.4), 0, () => {
    fillSh(e, (ox, oy) => wobCircle(e, ox, oy, g.r * 0.7, 0.01, 3), e.pal.b, e.pal.a, g.r * 0.06)
  })
  pen(e, e.pal.paper, g.lw * 1.8)
  const r = g.r * 0.32
  strokePart(ctx, [[g.cx + sh - r, g.cy - r], [g.cx + sh + r, g.cy + r]], k(s, 0.2, 0.3))
  strokePart(ctx, [[g.cx + sh + r, g.cy - r], [g.cx + sh - r, g.cy + r]], k(s, 0.2, 0.45))
})

add('g15', '感叹号（大感叹号弹出来，一直一抖一抖）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const wig = Math.sin(s.age * 14) * 0.08 * (0.4 + 0.6 * Math.max(0, Math.sin(s.age * 2)))
  at(e, g.cx, g.cy + g.r * 0.6, backOut(k(s, 0.35), 2.6), wig, () => {
    fillSh(e, (ox, oy) => {
      ctx.beginPath()
      ctx.moveTo(-g.r * 0.18 + ox, -g.r * 1.3 + oy)
      ctx.lineTo(g.r * 0.18 + ox, -g.r * 1.3 + oy)
      ctx.lineTo(g.r * 0.09 + ox, -g.r * 0.45 + oy)
      ctx.lineTo(-g.r * 0.09 + ox, -g.r * 0.45 + oy)
      ctx.closePath()
      ctx.moveTo(g.r * 0.13 + ox, -g.r * 0.15 + oy)
      ctx.arc(ox, -g.r * 0.15 + oy, g.r * 0.13, 0, Math.PI * 2)
    }, e.pal.a, e.pal.b, g.r * 0.06)
  })
})

add('g16', '问号（问号转着弹出来，一直左右摇）', (e, s) => {
  const g = geo(s.box)
  const kk = k(s, 0.45)
  at(e, g.cx, g.cy + g.r * 0.6, backOut(kk, 2), (1 - kk) * -1.5 + Math.sin(s.age * 3) * 0.15, () => {
    paintLaid(e, typeset(e.ctx, { x: -g.r, y: -g.r * 1.5, w: g.r * 2, h: g.r * 1.5 }, [{ text: '?', font: 'cartoon', style: ST.sticker(e.pal, e.pal.b, e.pal.a) }], { cap: g.r * 1.4 }))
  })
})

add('g17', '飘云（一朵纸色云飘进来，停着轻轻上下浮）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const kk = cubicOut(k(s, 0.7))
  at(e, g.cx - (1 - kk) * g.r * 2, g.cy + Math.sin(s.age * 1.6) * g.r * 0.06, 1, 0, () => {
    ctx.globalAlpha *= kk
    fillSh(e, (ox, oy) => cloudPath(ctx, ox, oy, g.r * 1.7, g.r * 0.9), e.pal.paper, e.pal.a, g.r * 0.06)
    ctx.strokeStyle = e.pal.b
    ctx.lineWidth = g.lw * 0.8
    cloudPath(ctx, 0, 0, g.r * 1.7, g.r * 0.9)
    ctx.stroke()
  })
})

add('g18', '汗滴（两滴副色汗珠甩出来往下掉，旁边几道短线）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const p = (s.age * 0.9) % 1
  for (let i = 0; i < 2; i += 1) {
    const q = c01(p * 1.3 - i * 0.2)
    const x = g.cx - g.r * 0.2 + i * g.r * 0.45
    const y = g.cy - g.r * 0.3 + q * q * g.r * 0.9
    ctx.globalAlpha = 1 - c01((q - 0.75) / 0.25)
    fillSh(e, (ox, oy) => dropPath(ctx, x + ox, y + oy, g.r * (0.45 - i * 0.12)), e.pal.b, e.pal.paper, g.r * 0.04)
  }
  ctx.globalAlpha = 1
  ticks(e, g.cx - g.r * 0.3, g.cy - g.r * 0.3, g.r * 0.35, g.r * 0.3, 3, -Math.PI * 0.95, -Math.PI * 0.55, k(s, 0.4), e.pal.b, g.lw)
})

add('g19', '晕圈（一圈螺旋线一直转，像头晕）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  pen(e, e.pal.b, g.lw)
  const pts: Array<[number, number]> = []
  for (let i = 0; i <= 60; i += 1) {
    const a = (i / 60) * Math.PI * 5 + s.age * 4
    const r = (i / 60) * g.r * 0.8
    pts.push([g.cx + Math.cos(a) * r, g.cy + Math.sin(a) * r * 0.6])
  }
  strokePart(ctx, pts, k(s, 0.5))
  for (let i = 0; i < 3; i += 1) {
    const a = s.age * 3 + (i / 3) * Math.PI * 2
    ctx.fillStyle = e.pal.a
    starPath(ctx, g.cx + Math.cos(a) * g.r * 0.9, g.cy + Math.sin(a) * g.r * 0.45, g.r * 0.16 * c01(s.age * 3), 5, 0.45)
    ctx.fill()
  }
})

add('g20', '彩纸屑（主色副色的小纸片从上面撒下来，转着飘）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  for (let i = 0; i < 16; i += 1) {
    const p = (s.age * 0.5 + hash(i)) % 1
    const x = g.cx + (hash(i * 3) - 0.5) * g.r * 2 + Math.sin(p * 8 + i) * g.r * 0.15
    const y = g.cy - g.r + p * g.r * 2.2
    const w = g.r * 0.12
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(p * 10 + i)
    ctx.scale(1, Math.cos(p * 12 + i))
    ctx.globalAlpha = Math.sin(p * Math.PI) * c01(s.age * 3)
    ctx.fillStyle = i % 3 === 0 ? e.pal.b : i % 3 === 1 ? e.pal.a : e.pal.soft
    ctx.fillRect(-w / 2, -w * 0.3, w, w * 0.6)
    ctx.restore()
  }
})

add('g21', '小横幅（燕尾横幅从中间展开写着字，一直轻轻起伏）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const b: Box = { x: g.cx - g.r * 0.85, y: g.cy - g.r * 0.25 + Math.sin(s.age * 2.4) * g.r * 0.04, w: g.r * 1.7, h: g.r * 0.5 }
  const kk = k(s, 0.4)
  ribbon(e, b, kk, e.pal.a, e.pal.b)
  if (kk > 0.5) paintLaid(e, typeset(ctx, { x: b.x + b.h * 0.2, y: b.y + b.h * 0.1, w: b.w - b.h * 0.4, h: b.h * 0.8 }, [{ text: word(s, 'WOW'), font: 'cond', style: ST.paperOn(e.pal), track: 0.05 }], { cap: b.h * 0.7 }), () => ({ a: c01((kk - 0.5) * 2) }))
})

add('g22', '小气泡（对话气泡弹出来写着字，一直微微缩放）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const br = 1 + Math.sin(s.age * 3) * 0.03
  at(e, g.cx, g.cy, backOut(k(s, 0.35), 2.2) * br, -0.05, () => {
    const b: Box = { x: -g.r * 0.85, y: -g.r * 0.5, w: g.r * 1.7, h: g.r * 0.9 }
    const path = (ox: number, oy: number): void => {
      rrPath(ctx, { ...b, x: b.x + ox, y: b.y + oy }, b.h * 0.45)
      ctx.moveTo(-g.r * 0.4 + ox, b.y + b.h - 1 + oy)
      ctx.lineTo(-g.r * 0.6 + ox, b.y + b.h * 1.45 + oy)
      ctx.lineTo(-g.r * 0.1 + ox, b.y + b.h - 1 + oy)
    }
    fillSh(e, path, e.pal.paper, e.pal.a, g.r * 0.06)
    path(0, 0)
    ctx.strokeStyle = e.pal.b
    ctx.lineWidth = g.lw * 0.7
    ctx.stroke()
    paintLaid(e, typeset(ctx, { x: b.x + b.h * 0.25, y: b.y + b.h * 0.15, w: b.w - b.h * 0.5, h: b.h * 0.7 }, [{ text: word(s, '哇'), font: 'round', style: ST.solid(e.pal.b) }], { cap: b.h * 0.6 }))
  })
})

add('g23', '星星眨眼（几颗星星一闪一闪地放大缩小）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const pos: Array<[number, number, number]> = [
    [-0.45, -0.3, 0.42],
    [0.4, -0.45, 0.28],
    [0.3, 0.38, 0.34],
    [-0.35, 0.5, 0.2]
  ]
  pos.forEach(([x, y, r], i) => {
    const tw = 0.55 + 0.45 * Math.abs(Math.sin(s.age * 3 + i * 1.7))
    const sc = backOut(k(s, 0.35, i * 0.1), 2.4) * tw
    at(e, g.cx + x * g.r, g.cy + y * g.r, sc, s.age * 0.5 + i, () => {
      ctx.fillStyle = i % 2 ? e.pal.b : e.pal.a
      starPath(ctx, 0, 0, g.r * r, 4, 0.36)
      ctx.fill()
    })
  })
})

add('g24', '冲击环（一圈圈副色圆环从中间扩散开）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  for (let i = 0; i < 3; i += 1) {
    const p = (s.age * 1.1 + i / 3) % 1
    if (s.age < i * 0.25) continue
    ctx.globalAlpha = 1 - p
    pen(e, i % 2 ? e.pal.a : e.pal.b, g.lw * (1.6 - p))
    wobCircle(e, g.cx, g.cy, g.r * (0.15 + 0.8 * cubicOut(p)), 0.02, i * 5)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
})

add('g25', '进度圆环（一圈主色圆环转着填满，中间写字 / 百分比）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const kk = cubicInOut(k(s, 1.2, 0.1))
  pen(e, rgba(e.pal.b, 0.25), g.lw * 1.6)
  ctx.beginPath()
  ctx.arc(g.cx, g.cy, g.r * 0.7, 0, Math.PI * 2)
  ctx.stroke()
  pen(e, e.pal.a, g.lw * 1.6)
  ctx.beginPath()
  ctx.arc(g.cx, g.cy, g.r * 0.7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * kk)
  ctx.stroke()
  const label = s.text.trim() || `${Math.round(kk * 100)}%`
  paintLaid(e, typeset(ctx, { x: g.cx - g.r * 0.5, y: g.cy - g.r * 0.3, w: g.r, h: g.r * 0.6 }, [{ text: label.slice(0, 5), font: 'cartoon', style: ST.solid(e.pal.b) }], { cap: g.r * 0.5 }))
})

add('g26', '进度条（一根圆头进度条从左到右填满，末端一颗星闪一下）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const b: Box = { x: g.cx - g.r * 0.9, y: g.cy - g.r * 0.14, w: g.r * 1.8, h: g.r * 0.28 }
  const kk = cubicInOut(k(s, 1, 0.2))
  stickerCard(e, b, { fill: e.pal.paper, edge: e.pal.b, shadow: e.pal.b, r: b.h / 2, lw: 0.005, sd: 0.005 })
  if (kk > 0) {
    ctx.fillStyle = e.pal.a
    rrPath(ctx, { x: b.x + b.h * 0.15, y: b.y + b.h * 0.15, w: Math.max(b.h * 0.7, (b.w - b.h * 0.3) * kk), h: b.h * 0.7 }, b.h * 0.35)
    ctx.fill()
  }
  if (kk >= 1) {
    const p = c01((s.age - 1.2) / 0.4)
    at(e, b.x + b.w, b.y, backOut(p, 2.6) * (1 - c01((p - 0.7) / 0.3) * 0.3), s.age, () => {
      ctx.fillStyle = e.pal.a
      starPath(ctx, 0, 0, g.r * 0.25, 5, 0.45)
      ctx.fill()
    })
  }
})

add('g27', '加载三点（三颗圆点轮流跳起来）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  for (let i = 0; i < 3; i += 1) {
    const hop = Math.max(0, Math.sin(s.age * 6 - i * 0.9))
    ctx.fillStyle = i === 1 ? e.pal.b : e.pal.a
    ctx.beginPath()
    ctx.arc(g.cx + (i - 1) * g.r * 0.6, g.cy - hop * g.r * 0.35, g.r * 0.2 * backOut(k(s, 0.3, i * 0.08), 2.4), 0, Math.PI * 2)
    ctx.fill()
  }
})

add('g28', '灯泡亮了（灯泡弹出来一下亮起，四周一圈短线放光）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const on = k(s, 0.2, 0.35)
  at(e, g.cx, g.cy, backOut(k(s, 0.35), 2), Math.sin(s.age * 2) * 0.05, () => {
    fillSh(e, (ox, oy) => {
      ctx.beginPath()
      ctx.arc(ox, -g.r * 0.15 + oy, g.r * 0.5, Math.PI * 0.8, Math.PI * 2.2)
      ctx.lineTo(g.r * 0.22 + ox, g.r * 0.45 + oy)
      ctx.lineTo(-g.r * 0.22 + ox, g.r * 0.45 + oy)
      ctx.closePath()
    }, on > 0.5 ? '#ffe28a' : e.pal.paper, e.pal.b, g.r * 0.05)
    ctx.strokeStyle = e.pal.b
    ctx.lineWidth = g.lw * 0.7
    ctx.stroke()
    ctx.fillStyle = e.pal.b
    ctx.fillRect(-g.r * 0.22, g.r * 0.5, g.r * 0.44, g.r * 0.2)
  })
  if (on > 0) ticks(e, g.cx, g.cy - g.r * 0.15, g.r * 0.62, g.r * 0.22 * (0.8 + 0.2 * Math.sin(s.age * 8)), 7, -Math.PI * 0.95, -Math.PI * 0.05, on, e.pal.a, g.lw)
})

add('g29', '小火苗（一团主色火苗窜起来，一直跳动）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const kk = backOut(k(s, 0.4), 1.8)
  for (const [c, sc] of [
    [e.pal.a, 1],
    ['#ffd36b', 0.55]
  ] as const) {
    const fl = 1 + Math.sin(s.age * 12 + sc * 3) * 0.06
    at(e, g.cx, g.cy + g.r * 0.6, kk * sc, Math.sin(s.age * 5) * 0.06, () => {
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.bezierCurveTo(-g.r * 0.7, -g.r * 0.1, -g.r * 0.3, -g.r * 0.9 * fl, 0, -g.r * 1.4 * fl)
      ctx.bezierCurveTo(g.r * 0.15, -g.r * 0.9, g.r * 0.7, -g.r * 0.5, g.r * 0.45, -g.r * 0.1)
      ctx.quadraticCurveTo(g.r * 0.3, 0, 0, 0)
      ctx.fillStyle = c
      ctx.fill()
    })
  }
})

add('g30', '彩虹（三道彩虹弧一道道画出来）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const cols = [e.pal.a, '#ffd36b', e.pal.b]
  cols.forEach((c, i) => {
    const kk = cubicOut(k(s, 0.5, i * 0.12))
    pen(e, c, g.lw * 1.8)
    ctx.beginPath()
    ctx.arc(g.cx, g.cy + g.r * 0.5, g.r * (0.85 - i * 0.18), Math.PI, Math.PI + Math.PI * kk)
    ctx.stroke()
  })
})

add('g31', '放大镜（放大镜晃进来，一直左右扫）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const sw = Math.sin(s.age * 2.2) * g.r * 0.2
  at(e, g.cx + sw, g.cy, backOut(k(s, 0.4), 2), -0.5 + Math.sin(s.age * 2.2) * 0.1, () => {
    ctx.fillStyle = e.pal.b
    rrPath(ctx, { x: -g.r * 0.1, y: g.r * 0.35, w: g.r * 0.2, h: g.r * 0.6 }, g.r * 0.08)
    ctx.fill()
    ctx.fillStyle = rgba(e.pal.paper, 0.7)
    ctx.beginPath()
    ctx.arc(0, 0, g.r * 0.42, 0, Math.PI * 2)
    ctx.fill()
    pen(e, e.pal.b, g.lw * 1.4)
    ctx.stroke()
    pen(e, e.pal.paper, g.lw * 0.8)
    ctx.beginPath()
    ctx.arc(0, 0, g.r * 0.28, Math.PI * 1.1, Math.PI * 1.5)
    ctx.stroke()
  })
})

add('g32', '小时钟（钟面弹出来，指针一直转）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  at(e, g.cx, g.cy, backOut(k(s, 0.4), 2), 0, () => {
    fillSh(e, (ox, oy) => wobCircle(e, ox, oy, g.r * 0.72, 0.008, 4), e.pal.paper, e.pal.a, g.r * 0.06)
    pen(e, e.pal.b, g.lw)
    wobCircle(e, 0, 0, g.r * 0.72, 0.008, 4)
    ctx.stroke()
    for (let i = 0; i < 12; i += 3) {
      const a = (i / 12) * Math.PI * 2
      ctx.beginPath()
      ctx.moveTo(Math.cos(a) * g.r * 0.55, Math.sin(a) * g.r * 0.55)
      ctx.lineTo(Math.cos(a) * g.r * 0.64, Math.sin(a) * g.r * 0.64)
      ctx.stroke()
    }
    const a1 = s.age * 4 - Math.PI / 2
    const a2 = s.age * 0.5 - Math.PI / 2
    pen(e, e.pal.a, g.lw * 1.2)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(Math.cos(a1) * g.r * 0.5, Math.sin(a1) * g.r * 0.5)
    ctx.moveTo(0, 0)
    ctx.lineTo(Math.cos(a2) * g.r * 0.32, Math.sin(a2) * g.r * 0.32)
    ctx.stroke()
  })
})

add('g33', '定位针（定位针掉下来弹两下，底下影子跟着缩放）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const kk = k(s, 0.6)
  const dy = -(1 - bounceOut(kk)) * g.r * 1.5 + Math.sin(s.age * 2.5) * g.r * 0.04 * c01(kk)
  ctx.fillStyle = rgba(e.pal.b, 0.3)
  ctx.beginPath()
  ctx.ellipse(g.cx, g.cy + g.r * 0.72, g.r * 0.3 * (1 + dy / (g.r * 3)), g.r * 0.08, 0, 0, Math.PI * 2)
  ctx.fill()
  at(e, g.cx, g.cy + dy, 1, 0, () => {
    fillSh(e, (ox, oy) => {
      ctx.beginPath()
      ctx.arc(ox, -g.r * 0.2 + oy, g.r * 0.45, Math.PI * 0.85, Math.PI * 2.15)
      ctx.lineTo(ox, g.r * 0.7 + oy)
      ctx.closePath()
    }, e.pal.a, e.pal.b, g.r * 0.05)
    ctx.fillStyle = e.pal.paper
    ctx.beginPath()
    ctx.arc(0, -g.r * 0.2, g.r * 0.17, 0, Math.PI * 2)
    ctx.fill()
  })
})

add('g34', '喇叭喊话（喇叭弹出来，口子前面一道道声波弧往外扩）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  at(e, g.cx - g.r * 0.3, g.cy, backOut(k(s, 0.35), 2), -0.15 + Math.sin(s.age * 10) * 0.02, () => {
    fillSh(e, (ox, oy) => {
      ctx.beginPath()
      ctx.moveTo(-g.r * 0.5 + ox, -g.r * 0.18 + oy)
      ctx.lineTo(g.r * 0.25 + ox, -g.r * 0.5 + oy)
      ctx.lineTo(g.r * 0.25 + ox, g.r * 0.5 + oy)
      ctx.lineTo(-g.r * 0.5 + ox, g.r * 0.18 + oy)
      ctx.closePath()
    }, e.pal.a, e.pal.b, g.r * 0.05)
    ctx.fillStyle = e.pal.b
    ctx.fillRect(-g.r * 0.65, -g.r * 0.18, g.r * 0.18, g.r * 0.36)
  })
  for (let i = 0; i < 3; i += 1) {
    const p = (s.age * 1.5 + i / 3) % 1
    ctx.globalAlpha = (1 - p) * c01(s.age * 3)
    pen(e, e.pal.b, g.lw)
    ctx.beginPath()
    ctx.arc(g.cx, g.cy, g.r * (0.25 + p * 0.65), -0.6, 0.6)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
})

add('g35', '皇冠（皇冠从上面掉下来弹一下，尖上闪光）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const kk = k(s, 0.55)
  at(e, g.cx, g.cy - (1 - bounceOut(kk)) * g.r * 1.4, 1, -0.08 + Math.sin(s.age * 2) * 0.04, () => {
    fillSh(e, (ox, oy) => {
      ctx.beginPath()
      ctx.moveTo(-g.r * 0.7 + ox, g.r * 0.35 + oy)
      ctx.lineTo(-g.r * 0.75 + ox, -g.r * 0.35 + oy)
      ctx.lineTo(-g.r * 0.35 + ox, -g.r * 0.02 + oy)
      ctx.lineTo(ox, -g.r * 0.5 + oy)
      ctx.lineTo(g.r * 0.35 + ox, -g.r * 0.02 + oy)
      ctx.lineTo(g.r * 0.75 + ox, -g.r * 0.35 + oy)
      ctx.lineTo(g.r * 0.7 + ox, g.r * 0.35 + oy)
      ctx.closePath()
    }, '#ffcf5a', e.pal.b, g.r * 0.06)
    ctx.fillStyle = e.pal.a
    for (const x of [-0.4, 0, 0.4]) {
      ctx.beginPath()
      ctx.arc(x * g.r, g.r * 0.15, g.r * 0.08, 0, Math.PI * 2)
      ctx.fill()
    }
  })
  if (kk >= 1) ticks(e, g.cx, g.cy - g.r * 0.5, g.r * 0.2, g.r * 0.2, 3, -Math.PI * 0.8, -Math.PI * 0.2, ((s.age - 0.55) * 1.5) % 1, e.pal.a, g.lw)
})

add('g36', '小花（花瓣一片片张开，整朵慢慢转）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const n = 6
  at(e, g.cx, g.cy, 1, s.age * 0.6, () => {
    for (let i = 0; i < n; i += 1) {
      const kk = backOut(k(s, 0.35, i * 0.06), 2)
      if (kk <= 0) continue
      ctx.save()
      ctx.rotate((i / n) * Math.PI * 2)
      ctx.scale(kk, kk)
      ctx.fillStyle = i % 2 ? e.pal.a : rgba(e.pal.a, 0.75)
      ctx.beginPath()
      ctx.ellipse(0, -g.r * 0.45, g.r * 0.22, g.r * 0.38, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
    ctx.fillStyle = e.pal.b
    ctx.beginPath()
    ctx.arc(0, 0, g.r * 0.22 * backOut(k(s, 0.3), 2), 0, Math.PI * 2)
    ctx.fill()
  })
})

add('g37', '车轮（参考图那种自行车轮：辐条轮子滚进来一直转，后面几道速度线）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const kk = cubicOut(k(s, 0.6))
  const x = g.cx - (1 - kk) * g.r * 3
  at(e, x, g.cy, 1, s.age * 5, () => {
    pen(e, e.pal.b, g.lw * 1.8)
    wobCircle(e, 0, 0, g.r * 0.7, 0.01, 6)
    ctx.stroke()
    pen(e, e.pal.b, g.lw * 0.5)
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(Math.cos(a) * g.r * 0.66, Math.sin(a) * g.r * 0.66)
      ctx.stroke()
    }
    ctx.fillStyle = e.pal.a
    ctx.beginPath()
    ctx.arc(0, 0, g.r * 0.12, 0, Math.PI * 2)
    ctx.fill()
  })
  pen(e, e.pal.b, g.lw * 0.8)
  for (let i = 0; i < 3; i += 1) {
    const y = g.cy - g.r * 0.4 + i * g.r * 0.4
    const len = g.r * (0.3 + (i % 2) * 0.2) * (0.6 + 0.4 * Math.sin(s.age * 8 + i))
    ctx.beginPath()
    ctx.moveTo(x - g.r * 0.85, y)
    ctx.lineTo(x - g.r * 0.85 - len, y)
    ctx.stroke()
  }
})

add('g38', '小骨头（骨头转着弹出来，一直轻轻摇）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const kk = k(s, 0.45)
  at(e, g.cx, g.cy, backOut(kk, 2.2), -0.4 + (1 - kk) * 2 + Math.sin(s.age * 3) * 0.12, () => {
    fillSh(e, (ox, oy) => {
      ctx.beginPath()
      ctx.rect(-g.r * 0.5 + ox, -g.r * 0.12 + oy, g.r, g.r * 0.24)
      for (const [x, y] of [
        [-0.55, -0.15],
        [-0.55, 0.15],
        [0.55, -0.15],
        [0.55, 0.15]
      ] as const) {
        ctx.moveTo(x * g.r + g.r * 0.17 + ox, y * g.r + oy)
        ctx.arc(x * g.r + ox, y * g.r + oy, g.r * 0.17, 0, Math.PI * 2)
      }
    }, e.pal.paper, e.pal.a, g.r * 0.06)
    pen(e, e.pal.b, g.lw * 0.6)
    ctx.beginPath()
    ctx.rect(-g.r * 0.5, -g.r * 0.12, g.r, g.r * 0.24)
    ctx.stroke()
  })
})

add('g39', '笑脸（圆笑脸弹出来，一会儿眨一下眼）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  at(e, g.cx, g.cy, backOut(k(s, 0.4), 2.2), Math.sin(s.age * 2) * 0.08, () => {
    fillSh(e, (ox, oy) => wobCircle(e, ox, oy, g.r * 0.72, 0.01, 8), '#ffd36b', e.pal.b, g.r * 0.06)
    pen(e, e.pal.b, g.lw)
    wobCircle(e, 0, 0, g.r * 0.72, 0.01, 8)
    ctx.stroke()
    const blink = (s.age % 2.4) > 2.25 ? 0.1 : 1
    ctx.fillStyle = e.pal.b
    for (const x of [-0.25, 0.25]) {
      ctx.beginPath()
      ctx.ellipse(x * g.r, -g.r * 0.15, g.r * 0.07, g.r * 0.11 * blink, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    pen(e, e.pal.b, g.lw * 1.1)
    ctx.beginPath()
    ctx.arc(0, g.r * 0.05, g.r * 0.35, 0.25, Math.PI - 0.25)
    ctx.stroke()
    ctx.fillStyle = rgba(e.pal.a, 0.6)
    for (const x of [-0.45, 0.45]) {
      ctx.beginPath()
      ctx.ellipse(x * g.r, g.r * 0.12, g.r * 0.1, g.r * 0.06, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  })
})

add('g40', '取景框角（四个角的括号从外面收拢到位，一直轻轻呼吸）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const kk = backOut(k(s, 0.4), 1.6)
  const br = 1 + Math.sin(s.age * 3) * 0.04
  const r = g.r * (1.6 - 0.75 * kk) * br
  const L = g.r * 0.35
  pen(e, e.pal.a, g.lw * 1.3)
  ctx.globalAlpha = c01(s.age * 4)
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1]
  ] as const) {
    const x = g.cx + sx * r * 0.9
    const y = g.cy + sy * r * 0.7
    ctx.beginPath()
    ctx.moveTo(x, y - sy * L)
    ctx.lineTo(x, y)
    ctx.lineTo(x - sx * L, y)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
})

add('g41', '胶带条（一截半透明胶带斜着贴上来，带锯齿边）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const kk = cubicOut(k(s, 0.3))
  at(e, g.cx, g.cy, 1, -0.35, () => {
    const w = g.r * 1.8 * kk
    const h = g.r * 0.45
    ctx.beginPath()
    ctx.moveTo(-g.r * 0.9, -h / 2)
    ctx.lineTo(-g.r * 0.9 + w, -h / 2)
    for (let i = 0; i <= 6; i += 1) ctx.lineTo(-g.r * 0.9 + w + (i % 2 ? h * 0.1 : 0), -h / 2 + (h * i) / 6)
    ctx.lineTo(-g.r * 0.9, h / 2)
    ctx.closePath()
    ctx.fillStyle = rgba(e.pal.a, 0.55)
    ctx.fill()
    const p = dotPattern(ctx, rgba(e.pal.paper, 0.5), g.r * 0.08)
    if (p) {
      ctx.fillStyle = p
      ctx.fill()
    }
  })
})

add('g42', '吊牌（一块小价签挂着荡进来，写着字）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const rot = (1 - elasticOut(k(s, 0.9))) * 1 + Math.sin(s.age * 2.4) * 0.06
  at(e, g.cx, g.cy - g.r * 0.8, 1, rot, () => {
    pen(e, e.pal.b, g.lw * 0.6)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(0, g.r * 0.4)
    ctx.stroke()
    fillSh(e, (ox, oy) => {
      ctx.beginPath()
      ctx.moveTo(ox, g.r * 0.35 + oy)
      ctx.lineTo(g.r * 0.45 + ox, g.r * 0.6 + oy)
      ctx.lineTo(g.r * 0.45 + ox, g.r * 1.55 + oy)
      ctx.lineTo(-g.r * 0.45 + ox, g.r * 1.55 + oy)
      ctx.lineTo(-g.r * 0.45 + ox, g.r * 0.6 + oy)
      ctx.closePath()
    }, e.pal.a, e.pal.b, g.r * 0.05)
    ctx.fillStyle = e.pal.paper
    ctx.beginPath()
    ctx.arc(0, g.r * 0.6, g.r * 0.06, 0, Math.PI * 2)
    ctx.fill()
    paintLaid(e, typeset(ctx, { x: -g.r * 0.38, y: g.r * 0.75, w: g.r * 0.76, h: g.r * 0.7 }, [{ text: word(s, 'SALE'), font: 'cond', style: ST.paperOn(e.pal) }], { cap: g.r * 0.4 }))
  })
})

add('g43', '齿轮（两个齿轮咬着一直转）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const gear = (x: number, y: number, r: number, teeth: number, rot: number, c: string): void => {
    at(e, x, y, backOut(k(s, 0.4), 1.8), rot, () => {
      ctx.beginPath()
      for (let i = 0; i < teeth * 2; i += 1) {
        const a0 = (i / (teeth * 2)) * Math.PI * 2
        const a1 = ((i + 1) / (teeth * 2)) * Math.PI * 2
        const rr = i % 2 ? r * 0.8 : r
        ctx.lineTo(Math.cos(a0) * rr, Math.sin(a0) * rr)
        ctx.lineTo(Math.cos(a1) * rr, Math.sin(a1) * rr)
      }
      ctx.closePath()
      ctx.moveTo(r * 0.3, 0)
      ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2, true)
      ctx.fillStyle = c
      ctx.fill('evenodd')
    })
  }
  gear(g.cx - g.r * 0.3, g.cy - g.r * 0.15, g.r * 0.55, 10, s.age * 1.5, e.pal.b)
  gear(g.cx + g.r * 0.5, g.cy + g.r * 0.45, g.r * 0.35, 7, -s.age * 1.5 * (10 / 7) + 0.2, e.pal.a)
})

add('g44', '锯齿线（一道锯齿折线快速画过去，像电流）', (e, s) => {
  const g = geo(s.box)
  const pts: Array<[number, number]> = []
  for (let i = 0; i <= 8; i += 1) pts.push([g.cx - g.r * 0.9 + (g.r * 1.8 * i) / 8, g.cy + (i % 2 ? -1 : 1) * g.r * 0.25 + jit(e, i) * g.r * 0.04])
  pen(e, e.pal.a, g.lw * 1.4)
  const p = (s.age * 0.8) % 1
  strokePart(e.ctx, pts, s.age < 0.5 ? s.age / 0.5 : p < 0.85 ? 1 : 1 - (p - 0.85) / 0.15)
})

add('g45', '漩涡（几道弧线绕着中心一直旋转）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  for (let i = 0; i < 3; i += 1) {
    const a = s.age * 2.5 + (i / 3) * Math.PI * 2
    pen(e, i % 2 ? e.pal.a : e.pal.b, g.lw * 1.2)
    ctx.beginPath()
    ctx.arc(g.cx, g.cy, g.r * (0.3 + i * 0.2) * cubicOut(k(s, 0.4, i * 0.08)), a, a + Math.PI * 1.1)
    ctx.stroke()
  }
})

add('g46', '网点圆（一颗主色网点圆从小长大，一直慢慢呼吸）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const r = g.r * 0.8 * backOut(k(s, 0.5), 1.5) * (1 + Math.sin(s.age * 2) * 0.04)
  if (r <= 1) return
  ctx.save()
  wobCircle(e, g.cx, g.cy, r, 0.01, 3)
  ctx.clip()
  const p = dotPattern(ctx, e.pal.a, g.r * 0.12, 0.36)
  ctx.fillStyle = p ?? e.pal.a
  ctx.fillRect(g.cx - r, g.cy - r, r * 2, r * 2)
  ctx.restore()
})

add('g47', '弹跳球（一颗球一直蹦，落地压扁，影子跟着缩放）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const p = (s.age * 1.6) % 1
  const h = 4 * p * (1 - p)
  const y = g.cy + g.r * 0.55 - h * g.r * 1.1
  const sq = p < 0.08 || p > 0.92 ? 0.25 : 0
  ctx.fillStyle = rgba(e.pal.b, 0.3)
  ctx.beginPath()
  ctx.ellipse(g.cx, g.cy + g.r * 0.8, g.r * 0.3 * (1 - h * 0.5), g.r * 0.07, 0, 0, Math.PI * 2)
  ctx.fill()
  at(e, g.cx, y, backOut(k(s, 0.3), 2), 0, () => {
    ctx.scale(1 + sq, 1 - sq)
    fillSh(e, (ox, oy) => wobCircle(e, ox, oy, g.r * 0.25, 0.01, 5), e.pal.a, e.pal.b, g.r * 0.04)
  })
})

add('g48', '纸飞机（纸飞机沿着一条虚线弧飞过去，循环）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const p = (s.age * 0.5) % 1
  const px = (u: number): [number, number] => [g.cx - g.r + u * g.r * 2, g.cy + g.r * 0.4 - Math.sin(u * Math.PI) * g.r * 0.8]
  ctx.setLineDash([g.r * 0.08, g.r * 0.08])
  pen(e, rgba(e.pal.b, 0.6), g.lw * 0.6)
  ctx.beginPath()
  for (let i = 0; i <= 20; i += 1) {
    const u = (i / 20) * p
    const [x, y] = px(u)
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
  ctx.setLineDash([])
  const [x, y] = px(p)
  const [x2, y2] = px(Math.min(1, p + 0.01))
  at(e, x, y, c01(s.age * 3), Math.atan2(y2 - y, x2 - x), () => {
    ctx.beginPath()
    ctx.moveTo(g.r * 0.3, 0)
    ctx.lineTo(-g.r * 0.25, -g.r * 0.18)
    ctx.lineTo(-g.r * 0.12, 0)
    ctx.lineTo(-g.r * 0.25, g.r * 0.18)
    ctx.closePath()
    ctx.fillStyle = e.pal.paper
    ctx.fill()
    pen(e, e.pal.b, g.lw * 0.6)
    ctx.stroke()
  })
})

add('g49', '泡泡（几颗泡泡往上冒，冒到顶啪地破成短线）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  for (let i = 0; i < 4; i += 1) {
    const p = (s.age * 0.6 + i / 4) % 1
    const x = g.cx + (hash(i) - 0.5) * g.r * 1.2 + Math.sin(p * 7 + i) * g.r * 0.1
    const y = g.cy + g.r * 0.8 - p * g.r * 1.6
    const r = g.r * (0.12 + hash(i * 3) * 0.12)
    if (p < 0.85) {
      pen(e, e.pal.b, g.lw * 0.6)
      ctx.globalAlpha = c01(s.age * 3)
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.3, Math.PI, Math.PI * 1.5)
      ctx.stroke()
    } else ticks(e, x, y, r * 0.6, r * 0.6, 6, 0, Math.PI * 2 * 0.84, (p - 0.85) / 0.15, e.pal.a, g.lw * 0.6)
  }
  ctx.globalAlpha = 1
})

add('g50', '圆印章（一枚主色圆章从上面砸下来盖上，写着字）', (e, s) => {
  const g = geo(s.box)
  const ctx = e.ctx
  const kk = k(s, 0.3)
  at(e, g.cx, g.cy, 1 + Math.pow(1 - kk, 2) * 1.6, -0.2, () => {
    ctx.globalAlpha *= c01(kk * 3)
    pen(e, e.pal.a, g.lw * 1.3)
    wobCircle(e, 0, 0, g.r * 0.75, 0.012, 9)
    ctx.stroke()
    pen(e, e.pal.a, g.lw * 0.5)
    wobCircle(e, 0, 0, g.r * 0.6, 0.012, 10)
    ctx.stroke()
    paintLaid(e, typeset(ctx, { x: -g.r * 0.5, y: -g.r * 0.3, w: g.r, h: g.r * 0.6 }, [{ text: word(s, 'OK'), font: 'cartoon', style: ST.solid(e.pal.a) }], { cap: g.r * 0.5 }))
  })
})

// ── 导出 ─────────────────────────────────────────────────────────────

export const MG_DESIGNS: readonly MgDesign[] = D
const BY = new Map(D.map((d) => [d.id, d]))
export const mgDesign = (id: string): MgDesign | undefined => BY.get(id)

/** 画一个 MG：退场统一（最后 0.25 秒缩没） */
export function drawMg(e: Env3, id: string, s: MgIn): void {
  const d = BY.get(id) ?? (D[0] as MgDesign)
  const o = c01((s.age - (s.life - 0.25)) / 0.25)
  if (o >= 1 || s.age < 0) return
  const ctx = e.ctx
  ctx.save()
  if (o > 0) {
    const cx = s.box.x + s.box.w / 2
    const cy = s.box.y + s.box.h / 2
    ctx.translate(cx, cy)
    ctx.scale(1 - cubicOut(o), 1 - cubicOut(o))
    ctx.translate(-cx, -cy)
  }
  d.draw(e, s)
  ctx.restore()
}
