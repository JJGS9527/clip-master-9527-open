/**
 * 风格3「双色海报」素材入场库（m01–m50）：图片 / 视频素材以什么形状、什么方式出现在海报上。
 *
 * 每个设计拿到素材画面（pict）、出现了几秒 / 一共停几秒、放在哪块区域；
 * 自己定卡片形状（圆角 / 圆 / 拱门 / 星形 / 爆炸贴 / 心形 / 云 / 邮票 / 票根 / 六边形 / 电视…）、边框和投影、进场动作。
 * 进场后素材在框里慢慢推近（不会静止）。多张素材由调用方把区域分成几格、每格错开一点调用。
 * 退场统一（最后 0.3 秒缩小淡掉）；有说明文字时卡片左下角挂一块小标签。
 */
import {
  ST,
  backOut,
  bounceOut,
  c01,
  coverInto,
  cubicIn,
  cubicInOut,
  cubicOut,
  elasticOut,
  expoOut,
  fitPict,
  hash,
  jit,
  matCard,
  paintLaid,
  quartOut,
  rgba,
  rrPath,
  shapePath,
  speedLines,
  spring,
  stickerCard,
  sun,
  typeset,
  wobRect,
  type Box,
  type Env3,
  type Pict,
  type Shape
} from './fxR3Kit'

export type MatIn = { pict: Pict | null; age: number; life: number; zone: Box; idx: number; label: string }
type Opt = Parameters<typeof matCard>[3]
export type MatDesign = { id: string; name: string; draw: (e: Env3, s: MatIn) => Box | void }

const D: MatDesign[] = []
const add = (id: string, name: string, draw: (e: Env3, s: MatIn) => Box | void): void => {
  D.push({ id, name, draw })
}

// ── 小工具 ───────────────────────────────────────────────────────────

const ctr = (b: Box): [number, number] => [b.x + b.w / 2, b.y + b.h / 2]
const sq = (z: Box, f = 0.9): Box => {
  const m = Math.min(z.w, z.h) * f
  return { x: z.x + (z.w - m) / 2, y: z.y + (z.h - m) / 2, w: m, h: m }
}
/** 框里慢慢推近（进场后一直在动） */
const push = (s: MatIn): number => 1.03 + 0.07 * c01(s.age / Math.max(1, s.life))
const box = (s: MatIn, f = 0.9, ar?: number): Box => fitPict(s.pict, s.zone, f, ar)
/** 变换着画（绕框中心缩放 / 旋转 / 位移 / 横纵拉伸） */
function tr(e: Env3, b: Box, o: { sc?: number; rot?: number; dx?: number; dy?: number; sx?: number; sy?: number; a?: number; px?: number; py?: number }, draw: () => void): void {
  const sc = o.sc ?? 1
  if (sc <= 0.001 || (o.sx ?? 1) <= 0.001 || (o.sy ?? 1) <= 0.001 || (o.a ?? 1) <= 0.003) return
  const ctx = e.ctx
  const px = o.px ?? b.x + b.w / 2
  const py = o.py ?? b.y + b.h / 2
  ctx.save()
  ctx.globalAlpha *= c01(o.a ?? 1)
  ctx.translate(px + (o.dx ?? 0), py + (o.dy ?? 0))
  ctx.rotate(o.rot ?? 0)
  ctx.scale(sc * (o.sx ?? 1), sc * (o.sy ?? 1))
  ctx.translate(-px, -py)
  draw()
  ctx.restore()
}
const card = (e: Env3, s: MatIn, b: Box, o: Opt = {}): void => matCard(e, s.pict, b, { z: push(s), ...o })
const k = (s: MatIn, d = 0.45, delay = 0): number => c01((s.age - delay) / d)
/** 只露出 clip 画的那块 */
function clipped(e: Env3, path: () => void, draw: () => void): void {
  const ctx = e.ctx
  ctx.save()
  path()
  ctx.clip()
  draw()
  ctx.restore()
}

// ── 设计 ─────────────────────────────────────────────────────────────

add('m01', '弹出贴纸卡（圆角卡带副色边 + 主色硬投影，从中间弹出来）', (e, s) => {
  const b = box(s)
  tr(e, b, { sc: backOut(k(s, 0.4), 1.8) }, () => card(e, s, b))
  return b
})

add('m02', '掉下弹跳（卡片从上面掉下来弹两下，落定时微微歪着）', (e, s) => {
  const b = box(s)
  const kk = k(s, 0.7)
  tr(e, b, { dy: -(1 - bounceOut(kk)) * e.H * 0.6, rot: -0.03 + (1 - kk) * 0.2 }, () => card(e, s, b))
  return b
})

add('m03', '侧滑急停（从右边冲进来弹簧急停，后面拖几道速度线）', (e, s) => {
  const b = box(s)
  const kk = k(s, 0.6)
  const dx = (1 - spring(kk)) * e.W * 0.9
  tr(e, b, { dx, sx: 1 + (1 - c01(kk * 1.6)) * 0.15 }, () => card(e, s, b))
  speedLines(e, { ...b, x: b.x + dx }, -1, c01(kk * 1.4) * 0.999, e.pal.b, 4)
  return b
})

add('m04', '翻牌（横着翻过来，翻到一半是副色背面）', (e, s) => {
  const b = box(s)
  const c = Math.cos((1 - cubicOut(k(s, 0.6))) * Math.PI)
  tr(e, b, { sx: Math.max(0.01, Math.abs(c)) }, () => {
    if (c < 0) stickerCard(e, b, { fill: e.pal.b, edge: e.pal.paper, shadow: e.pal.a, r: Math.min(b.w, b.h) * 0.08, sd: 0.016 })
    else card(e, s, b)
  })
  return b
})

add('m05', '宝丽来甩进（白边相纸转着甩进来，歪着落定）', (e, s) => {
  const b = box(s, 0.78)
  const kk = k(s, 0.55)
  tr(e, b, { sc: 1.35 - 0.35 * cubicOut(kk), rot: 0.06 - (1 - cubicOut(kk)) * 0.8, dx: (1 - cubicOut(kk)) * -e.W * 0.5, a: c01(kk * 4) }, () => card(e, s, b, { frame: 'paper', shadow: 'dots', shape: 'rect' }))
  return b
})

add('m06', '光圈打开（圆形取景从一个点张开，外面一圈副色粗环）', (e, s) => {
  const b = sq(s.zone, 0.86)
  const kk = backOut(k(s, 0.5), 1.4)
  tr(e, b, { sc: kk }, () => card(e, s, b, { shape: 'circle', lw: 0.01 }))
  return b
})

add('m07', '拱门窗（拱门形的窗从底下升起来）', (e, s) => {
  const b = box(s, 0.86, 0.78)
  const kk = k(s, 0.55)
  clipped(e, () => {
    e.ctx.beginPath()
    e.ctx.rect(b.x - e.S * 0.05, s.zone.y - e.H, b.w + e.S * 0.1, b.y + b.h + e.S * 0.04 - s.zone.y + e.H)
  }, () => tr(e, b, { dy: (1 - quartOut(kk)) * b.h * 1.1 }, () => card(e, s, b, { shape: 'arch' })))
  return b
})

add('m08', '星形（五角星形状转着放大进来）', (e, s) => {
  const b = sq(s.zone, 0.95)
  const kk = k(s, 0.55)
  tr(e, b, { sc: backOut(kk, 1.6), rot: (1 - cubicOut(kk)) * -2.4 }, () => card(e, s, b, { shape: 'star' }))
  return b
})

add('m09', '爆炸贴（锯齿爆炸贴形状一下拍出来，转一点）', (e, s) => {
  const b = sq(s.zone, 0.92)
  const kk = k(s, 0.35)
  tr(e, b, { sc: backOut(kk, 2.6), rot: (1 - kk) * 0.8 - 0.06 }, () => card(e, s, b, { shape: 'burst' }))
  return b
})

add('m10', '心形（心形卡片弹出来，之后跟心跳一样一下下跳）', (e, s) => {
  const b = sq(s.zone, 0.92)
  const beat = 1 + Math.max(0, Math.sin(s.age * 6)) * 0.03
  tr(e, b, { sc: backOut(k(s, 0.45), 2) * beat }, () => card(e, s, b, { shape: 'heart' }))
  return b
})

add('m11', '云朵（云朵形状从旁边飘进来，停下来轻轻浮）', (e, s) => {
  const b = box(s, 0.92, 1.5)
  const kk = k(s, 0.8)
  tr(e, b, { dx: -(1 - cubicOut(kk)) * e.W * 0.7, dy: Math.sin(s.age * 1.6) * e.S * 0.006, a: c01(kk * 2) }, () => card(e, s, b, { shape: 'cloud' }))
  return b
})

add('m12', '邮票盖下（齿边邮票从很大砸下来，落地一抖）', (e, s) => {
  const b = box(s, 0.82)
  const kk = k(s, 0.35)
  const sh = kk > 0.7 && kk < 1 ? jit(e, 3) * e.S * 0.006 : 0
  tr(e, b, { sc: 1 + Math.pow(1 - kk, 2) * 1.4, rot: -0.04, dx: sh, a: c01(kk * 3) }, () => card(e, s, b, { shape: 'stamp', frame: 'paper' }))
  return b
})

add('m13', '票根（票根形状从下面滑上来，斜着停住）', (e, s) => {
  const b = box(s, 0.88, 1.8)
  const kk = k(s, 0.55)
  tr(e, b, { dy: (1 - backOut(kk)) * e.H * 0.5, rot: 0.03 + (1 - kk) * 0.3 }, () => card(e, s, b, { shape: 'ticket' }))
  return b
})

add('m14', '六边形（六边形卡片上下翻过来）', (e, s) => {
  const b = sq(s.zone, 0.9)
  const c = Math.cos((1 - cubicOut(k(s, 0.55))) * Math.PI)
  tr(e, b, { sy: Math.max(0.01, Math.abs(c)) }, () => {
    if (c < 0) {
      shapePath(e, 'hex', b)
      e.ctx.fillStyle = e.pal.a
      e.ctx.fill()
    } else card(e, s, b, { shape: 'hex' })
  })
  return b
})

add('m15', '老电视开机（一台副色电视机弹出来，屏幕从一道白线张开）', (e, s) => {
  const ctx = e.ctx
  const outer = box(s, 0.9, 1.3)
  const kk = k(s, 0.35)
  const on = cubicOut(k(s, 0.35, 0.3))
  tr(e, outer, { sc: backOut(kk, 2) }, () => {
    // 天线
    const [cx] = ctr(outer)
    ctx.strokeStyle = e.pal.b
    ctx.lineWidth = Math.max(2, e.S * 0.006)
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(cx, outer.y)
    ctx.lineTo(cx - outer.w * 0.18, outer.y - outer.h * 0.16)
    ctx.moveTo(cx, outer.y)
    ctx.lineTo(cx + outer.w * 0.14, outer.y - outer.h * 0.18)
    ctx.stroke()
    stickerCard(e, outer, { fill: e.pal.b, shadow: e.pal.a, r: outer.h * 0.12, sd: 0.016 })
    const scr: Box = { x: outer.x + outer.w * 0.07, y: outer.y + outer.h * 0.09, w: outer.w * 0.7, h: outer.h * 0.82 }
    ctx.fillStyle = e.pal.ink
    rrPath(ctx, scr, scr.h * 0.12)
    ctx.fill()
    const hh = scr.h * on
    if (hh > 1) {
      clipped(e, () => rrPath(ctx, { x: scr.x, y: scr.y + (scr.h - hh) / 2, w: scr.w, h: Math.max(2, hh) }, scr.h * 0.12), () => {
        if (s.pict) coverInto(ctx, s.pict, scr, push(s))
        if (on < 1) {
          ctx.fillStyle = rgba('#ffffff', 1 - on)
          ctx.fillRect(scr.x, scr.y, scr.w, scr.h)
        }
      })
    }
    ctx.fillStyle = e.pal.paper
    for (let i = 0; i < 2; i += 1) {
      ctx.beginPath()
      ctx.arc(outer.x + outer.w * 0.885, outer.y + outer.h * (0.28 + i * 0.22), outer.w * 0.035, 0, Math.PI * 2)
      ctx.fill()
    }
  })
  return { x: outer.x + outer.w * 0.07, y: outer.y + outer.h * 0.09, w: outer.w * 0.7, h: outer.h * 0.82 }
})

add('m16', '撕纸揭开（一层浅色纸从左往右撕掉，撕口是毛边）', (e, s) => {
  const ctx = e.ctx
  const b = box(s)
  card(e, s, b)
  const kk = cubicInOut(k(s, 0.6, 0.1))
  if (kk >= 1) return b
  const x0 = b.x - e.S * 0.02 + (b.w + e.S * 0.06) * kk
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(x0, b.y - e.S * 0.03)
  const n = 14
  for (let i = 0; i <= n; i += 1) ctx.lineTo(x0 + (hash(i * 3.3) - 0.5) * e.S * 0.03, b.y - e.S * 0.03 + ((b.h + e.S * 0.08) * i) / n)
  ctx.lineTo(b.x + b.w + e.S * 0.05, b.y + b.h + e.S * 0.05)
  ctx.lineTo(b.x + b.w + e.S * 0.05, b.y - e.S * 0.03)
  ctx.closePath()
  ctx.fillStyle = e.pal.soft
  ctx.fill()
  ctx.strokeStyle = '#fffaf0'
  ctx.lineWidth = e.S * 0.006
  ctx.stroke()
  ctx.restore()
  return b
})

add('m17', '网点显影（画面先是一颗颗小网点，网点长大连成一整张）', (e, s) => {
  const ctx = e.ctx
  const b = box(s)
  const kk = k(s, 0.7)
  if (kk >= 1) {
    card(e, s, b)
    return b
  }
  const cell = e.S * 0.03
  // 投影和边先出来
  tr(e, b, { a: c01(kk * 3) }, () => {
    ctx.fillStyle = e.pal.a
    rrPath(ctx, { x: b.x + e.S * 0.016, y: b.y + e.S * 0.018, w: b.w, h: b.h }, Math.min(b.w, b.h) * 0.08)
    ctx.fill()
  })
  clipped(e, () => {
    ctx.beginPath()
    const r = cell * 0.75 * cubicIn(kk) + cell * 0.08
    for (let y = b.y + cell / 2, row = 0; y < b.y + b.h + cell; y += cell * 0.87, row += 1)
      for (let x = b.x + (row % 2 ? cell / 2 : 0); x < b.x + b.w + cell; x += cell) {
        ctx.moveTo(x + r, y)
        ctx.arc(x, y, r, 0, Math.PI * 2)
      }
  }, () => card(e, s, b, { shadow: 'none' }))
  return b
})

add('m18', '套印对版（主色版、副色版各错开一边，往中间合，合上那一刻显出原色）', (e, s) => {
  const ctx = e.ctx
  const b = box(s)
  const kk = cubicOut(k(s, 0.6))
  const off = (1 - kk) * e.S * 0.12
  if (s.pict && kk < 1) {
    for (const [c, sgn] of [
      [e.pal.a, -1],
      [e.pal.b, 1]
    ] as const) {
      ctx.save()
      ctx.translate(sgn * off, -sgn * off * 0.4)
      ctx.globalAlpha *= 0.85
      clipped(e, () => rrPath(ctx, b, Math.min(b.w, b.h) * 0.08), () => {
        ctx.filter = 'grayscale(1) contrast(1.3)'
        coverInto(ctx, s.pict as Pict, b, push(s))
        ctx.filter = 'none'
        ctx.globalCompositeOperation = 'screen'
        ctx.fillStyle = c
        ctx.fillRect(b.x, b.y, b.w, b.h)
      })
      ctx.restore()
    }
  }
  tr(e, b, { a: c01((kk - 0.7) / 0.3) }, () => card(e, s, b))
  return b
})

add('m19', '百叶窗（横着的一条条百叶依次翻开露出画面）', (e, s) => {
  const ctx = e.ctx
  const b = box(s)
  const n = 7
  const kk = k(s, 0.7)
  tr(e, b, { a: c01(kk * 4) }, () => {
    ctx.fillStyle = e.pal.a
    rrPath(ctx, { x: b.x + e.S * 0.016, y: b.y + e.S * 0.018, w: b.w, h: b.h }, Math.min(b.w, b.h) * 0.08)
    ctx.fill()
  })
  clipped(e, () => {
    ctx.beginPath()
    for (let i = 0; i < n; i += 1) {
      const ki = c01((kk - (i / n) * 0.5) / 0.5)
      const h = (b.h / n) * cubicOut(ki)
      ctx.rect(b.x, b.y + (b.h * i) / n + (b.h / n - h) / 2, b.w, h + 0.5)
    }
  }, () => card(e, s, b, { shadow: 'none' }))
  return b
})

add('m20', '竖条拉链（一根根竖条一上一下交错滑进来拼成画面）', (e, s) => {
  const ctx = e.ctx
  const b = box(s)
  const n = 6
  const kk = k(s, 0.7)
  for (let i = 0; i < n; i += 1) {
    const ki = c01((kk - (i / n) * 0.4) / 0.6)
    const dy = (i % 2 ? 1 : -1) * (1 - backOut(ki, 1.4)) * e.H * 0.6
    const sb: Box = { x: b.x + (b.w * i) / n, y: b.y, w: b.w / n + 0.6, h: b.h }
    ctx.save()
    ctx.translate(0, dy)
    clipped(e, () => {
      ctx.beginPath()
      ctx.rect(sb.x, sb.y - e.S * 0.05, sb.w, sb.h + e.S * 0.1)
    }, () => card(e, s, b))
    ctx.restore()
  }
  return b
})

add('m21', '胶带贴住（卡片啪地拍上来，两个角各贴一截半透明胶带）', (e, s) => {
  const ctx = e.ctx
  const b = box(s, 0.86)
  const kk = k(s, 0.3)
  tr(e, b, { sc: kk < 1 ? 1 + Math.pow(1 - kk, 2) * 0.5 : 1, rot: 0.025, a: c01(kk * 3) }, () => {
    card(e, s, b, { frame: 'paper', shadow: 'solid', shape: 'rect' })
    const tk = c01((s.age - 0.25) / 0.2)
    for (const [x, y, r] of [
      [b.x, b.y, -0.7],
      [b.x + b.w, b.y, 0.7]
    ] as const) {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(r)
      ctx.globalAlpha *= 0.8 * tk
      ctx.fillStyle = e.pal.soft
      ctx.fillRect(-b.w * 0.12, -b.h * 0.04, b.w * 0.24, b.h * 0.08)
      ctx.restore()
    }
  })
  return b
})

add('m22', '图钉摆动（卡片挂在顶上一颗主色图钉上，荡几下停住）', (e, s) => {
  const ctx = e.ctx
  const b = box(s, 0.84)
  const rot = (1 - elasticOut(k(s, 1.0))) * 0.7 + Math.sin(s.age * 1.8) * 0.01
  const px = b.x + b.w / 2
  const py = b.y - e.S * 0.01
  tr(e, b, { rot, px, py, a: c01(s.age * 5) }, () => card(e, s, b, { frame: 'paper', shape: 'rect' }))
  ctx.fillStyle = e.pal.ink
  ctx.beginPath()
  ctx.arc(px + e.S * 0.004, py + e.S * 0.005, e.S * 0.016, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = e.pal.a
  ctx.beginPath()
  ctx.arc(px, py, e.S * 0.016, 0, Math.PI * 2)
  ctx.fill()
  return b
})

add('m23', '卷轴展开（顶上一根副色卷轴往下滚，画面跟着展开）', (e, s) => {
  const ctx = e.ctx
  const b = box(s)
  const kk = cubicOut(k(s, 0.6))
  const h = b.h * kk
  clipped(e, () => {
    ctx.beginPath()
    ctx.rect(b.x - e.S * 0.05, b.y - e.S * 0.02, b.w + e.S * 0.1, h + e.S * 0.05)
  }, () => card(e, s, b))
  if (kk < 1) {
    const rh = e.S * 0.03
    ctx.fillStyle = e.pal.b
    rrPath(ctx, { x: b.x - rh * 0.4, y: b.y + h - rh / 2, w: b.w + rh * 0.8, h: rh }, rh / 2)
    ctx.fill()
  }
  return b
})

add('m24', '笔刷刷出（一笔主色粗笔刷从左刷到右，刷过的地方露出画面）', (e, s) => {
  const ctx = e.ctx
  const b = box(s)
  const kk = cubicInOut(k(s, 0.6))
  const x = b.x - e.S * 0.05 + (b.w + e.S * 0.1) * kk
  clipped(e, () => {
    ctx.beginPath()
    ctx.moveTo(b.x - e.S * 0.06, b.y - e.S * 0.05)
    const n = 12
    for (let i = 0; i <= n; i += 1) ctx.lineTo(x + (hash(i * 7.7) - 0.3) * e.S * 0.05, b.y - e.S * 0.05 + ((b.h + e.S * 0.1) * i) / n)
    ctx.lineTo(b.x - e.S * 0.06, b.y + b.h + e.S * 0.05)
    ctx.closePath()
  }, () => card(e, s, b))
  if (kk > 0 && kk < 1) {
    ctx.fillStyle = e.pal.a
    for (let i = 0; i < 9; i += 1) {
      const y = b.y + (b.h * i) / 8
      ctx.beginPath()
      ctx.ellipse(x + (hash(i * 7.7) - 0.3) * e.S * 0.05, y, e.S * 0.03, b.h / 16, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  return b
})

add('m25', '一点长大（从区域角上一个小圆点沿弧线飞过来长成整张）', (e, s) => {
  const b = box(s)
  const kk = k(s, 0.6)
  const e2 = backOut(kk, 1.3)
  const [cx, cy] = ctr(b)
  const sx = s.zone.x + s.zone.w * 0.9
  const sy = s.zone.y + s.zone.h * 0.95
  const u = cubicOut(kk)
  tr(e, b, { sc: Math.max(0.04, e2), dx: (sx - cx) * (1 - u), dy: (sy - cy) * (1 - u) - Math.sin(u * Math.PI) * e.S * 0.1 }, () => card(e, s, b))
  return b
})

add('m26', '果冻弹（卡片弹出来压扁拉长几下才站稳）', (e, s) => {
  const b = box(s)
  const kk = k(s, 0.7)
  const w = Math.sin(kk * Math.PI * 3) * (1 - kk) * 0.25
  tr(e, b, { sc: c01(kk * 3), sx: 1 + w, sy: 1 - w * 0.8 }, () => card(e, s, b, { shape: 'round' }))
  return b
})

add('m27', '三卡散开（主色、副色两张底卡先扇开，素材卡最后落在上面）', (e, s) => {
  const ctx = e.ctx
  const b = box(s, 0.8)
  const kk = k(s, 0.5)
  for (const [c, r, d] of [
    [e.pal.b, -0.1, 0],
    [e.pal.a, 0.08, 0.05]
  ] as const) {
    const ki = cubicOut(c01((kk - d) / 0.6))
    tr(e, b, { rot: r * ki, sc: 0.9 + 0.1 * ki, a: c01(ki * 3) }, () => {
      ctx.fillStyle = c
      wobRect(e, b, Math.min(b.w, b.h) * 0.06, 0.002, r * 100)
      ctx.fill()
    })
  }
  tr(e, b, { dy: (1 - backOut(c01((kk - 0.3) / 0.7))) * e.S * 0.2, a: c01((kk - 0.3) * 5) }, () => card(e, s, b, { shadow: 'none' }))
  return b
})

add('m28', '胶片条（一条带齿孔的胶片横着滑进来，画面在胶片格里）', (e, s) => {
  const ctx = e.ctx
  const b = box(s, 0.78)
  const kk = k(s, 0.6)
  const pad = b.h * 0.14
  const strip: Box = { x: b.x - b.w * 0.25, y: b.y - pad, w: b.w * 1.5, h: b.h + pad * 2 }
  const dx = (1 - spring(kk)) * -e.W
  ctx.save()
  ctx.translate(dx, 0)
  ctx.fillStyle = e.pal.ink
  ctx.fillRect(strip.x, strip.y, strip.w, strip.h)
  ctx.fillStyle = e.pal.paper
  const hole = pad * 0.45
  for (let x = strip.x + hole; x < strip.x + strip.w - hole; x += hole * 2.2) {
    ctx.fillRect(x, strip.y + pad * 0.28, hole, hole)
    ctx.fillRect(x, strip.y + strip.h - pad * 0.28 - hole, hole, hole)
  }
  card(e, s, b, { shadow: 'none', frame: 'none', shape: 'rect' })
  ctx.restore()
  return b
})

add('m29', '手机屏（一部副色手机从下面升上来，画面在屏幕里）', (e, s) => {
  const ctx = e.ctx
  const z = s.zone
  const h = z.h * 0.96
  const w = Math.min(z.w * 0.9, h * 0.52)
  const ph: Box = { x: z.x + (z.w - w) / 2, y: z.y + (z.h - h) / 2, w, h }
  const kk = k(s, 0.55)
  const scr: Box = { x: ph.x + w * 0.06, y: ph.y + w * 0.06, w: w * 0.88, h: h - w * 0.12 }
  tr(e, ph, { dy: (1 - backOut(kk, 1.2)) * e.H * 0.7 }, () => {
    stickerCard(e, ph, { fill: e.pal.b, shadow: e.pal.a, r: w * 0.16, sd: 0.016 })
    clipped(e, () => rrPath(ctx, scr, w * 0.11), () => {
      if (s.pict) coverInto(ctx, s.pict, scr, push(s))
    })
    ctx.fillStyle = e.pal.b
    rrPath(ctx, { x: ph.x + w * 0.36, y: scr.y + w * 0.03, w: w * 0.28, h: w * 0.07 }, w * 0.035)
    ctx.fill()
  })
  return scr
})

add('m30', '信封抽出（底下一个主色信封，卡片从信封里抽上来）', (e, s) => {
  const ctx = e.ctx
  const z = s.zone
  const b = fitPict(s.pict, { x: z.x, y: z.y, w: z.w, h: z.h * 0.8 }, 0.86)
  const kk = k(s, 0.7)
  const env: Box = { x: b.x - b.w * 0.08, y: z.y + z.h * 0.62, w: b.w * 1.16, h: z.h * 0.38 }
  const envK = cubicOut(k(s, 0.3))
  const ey = env.y + (1 - envK) * e.H * 0.4
  const dy = (1 - backOut(c01((kk - 0.25) / 0.75), 1.3)) * (env.y - b.y + b.h * 0.2)
  clipped(e, () => {
    ctx.beginPath()
    ctx.rect(z.x - e.W, z.y - e.H, z.w + e.W * 2, ey + env.h * 0.4 - z.y + e.H)
  }, () => tr(e, b, { dy }, () => card(e, s, b, { frame: 'paper', shape: 'rect' })))
  ctx.save()
  ctx.translate(0, ey - env.y)
  ctx.fillStyle = e.pal.ink
  ctx.fillRect(env.x + e.S * 0.008, env.y + e.S * 0.01, env.w, env.h)
  ctx.fillStyle = e.pal.a
  ctx.fillRect(env.x, env.y, env.w, env.h)
  ctx.strokeStyle = e.pal.paper
  ctx.lineWidth = e.S * 0.004
  ctx.beginPath()
  ctx.moveTo(env.x, env.y)
  ctx.lineTo(env.x + env.w / 2, env.y + env.h * 0.6)
  ctx.lineTo(env.x + env.w, env.y)
  ctx.stroke()
  ctx.restore()
  return b
})

add('m31', '圆团团（不规则的圆团形状像果冻一样弹出来）', (e, s) => {
  const b = box(s, 0.92, 1.1)
  const kk = k(s, 0.7)
  const w = Math.sin(kk * Math.PI * 3) * (1 - kk) * 0.3
  tr(e, b, { sc: c01(kk * 3), sx: 1 + w, sy: 1 - w }, () => card(e, s, b, { shape: 'blob' }))
  return b
})

add('m32', '四块拼合（画面切成四块，从四个角飞进来拼好）', (e, s) => {
  const ctx = e.ctx
  const b = box(s)
  const kk = k(s, 0.6)
  for (let i = 0; i < 4; i += 1) {
    const qx = i % 2
    const qy = Math.floor(i / 2)
    const ki = backOut(c01((kk - i * 0.08) / 0.7), 1.4)
    const dx = (qx ? 1 : -1) * (1 - ki) * e.W * 0.5
    const dy = (qy ? 1 : -1) * (1 - ki) * e.H * 0.3
    ctx.save()
    ctx.translate(dx, dy)
    clipped(e, () => {
      ctx.beginPath()
      ctx.rect(b.x + (qx * b.w) / 2 - (qx ? 0 : e.S * 0.05), b.y + (qy * b.h) / 2 - (qy ? 0 : e.S * 0.05), b.w / 2 + e.S * 0.05 + 0.5, b.h / 2 + e.S * 0.05 + 0.5)
    }, () => card(e, s, b))
    ctx.restore()
  }
  return b
})

add('m33', '碎片聚合（画面碎成九块散在四周，一块块转回来拼成整张）', (e, s) => {
  const ctx = e.ctx
  const b = box(s)
  const kk = k(s, 0.8)
  if (kk >= 1) {
    card(e, s, b)
    return b
  }
  for (let i = 0; i < 9; i += 1) {
    const qx = i % 3
    const qy = Math.floor(i / 3)
    const ki = cubicOut(c01((kk - hash(i) * 0.4) / 0.6))
    const cx = b.x + (b.w * (qx + 0.5)) / 3
    const cy = b.y + (b.h * (qy + 0.5)) / 3
    ctx.save()
    ctx.globalAlpha *= c01(ki * 3)
    ctx.translate(cx + (hash(i * 3) - 0.5) * e.W * (1 - ki), cy + (hash(i * 5) - 0.5) * e.H * 0.6 * (1 - ki))
    ctx.rotate((hash(i * 7) - 0.5) * 2 * (1 - ki))
    ctx.translate(-cx, -cy)
    clipped(e, () => {
      ctx.beginPath()
      ctx.rect(b.x + (b.w * qx) / 3, b.y + (b.h * qy) / 3, b.w / 3 + 0.6, b.h / 3 + 0.6)
    }, () => card(e, s, b, { shadow: 'none', frame: 'none', shape: 'rect' }))
    ctx.restore()
  }
  return b
})

add('m34', '推开窗（两扇主色木窗从中间往两边推开，露出画面）', (e, s) => {
  const ctx = e.ctx
  const b = box(s)
  card(e, s, b, { shape: 'rect' })
  const kk = cubicOut(k(s, 0.6, 0.1))
  if (kk >= 1) return b
  for (const side of [0, 1]) {
    const w = (b.w / 2) * (1 - kk)
    const x = side ? b.x + b.w - w : b.x
    ctx.fillStyle = side ? e.pal.b : e.pal.a
    ctx.fillRect(x, b.y, w, b.h)
    ctx.strokeStyle = e.pal.paper
    ctx.lineWidth = e.S * 0.004
    ctx.strokeRect(x + w * 0.12, b.y + b.h * 0.08, w * 0.76, b.h * 0.84)
  }
  return b
})

add('m35', '滚进来（卡片转着圈从左边滚到位）', (e, s) => {
  const b = box(s)
  const kk = cubicOut(k(s, 0.6))
  tr(e, b, { dx: -(1 - kk) * e.W, rot: -(1 - kk) * Math.PI * 2 }, () => card(e, s, b))
  return b
})

add('m36', '钟面扫开（像时钟指针一样扫一圈，扫过的地方露出画面）', (e, s) => {
  const ctx = e.ctx
  const b = box(s)
  const kk = cubicInOut(k(s, 0.7))
  if (kk >= 1) {
    card(e, s, b)
    return b
  }
  const [cx, cy] = ctr(b)
  const R = Math.hypot(b.w, b.h)
  clipped(e, () => {
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * kk)
    ctx.closePath()
  }, () => card(e, s, b))
  ctx.strokeStyle = e.pal.b
  ctx.lineWidth = Math.max(3, e.S * 0.007)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(cx, cy)
  const a = -Math.PI / 2 + Math.PI * 2 * kk
  ctx.lineTo(cx + Math.cos(a) * Math.min(b.w, b.h) * 0.45, cy + Math.sin(a) * Math.min(b.w, b.h) * 0.45)
  ctx.stroke()
  return b
})

add('m37', '斜切揭开（一道斜线从左上扫到右下，后面露出画面）', (e, s) => {
  const ctx = e.ctx
  const b = box(s)
  const kk = cubicInOut(k(s, 0.55))
  const t = (b.w + b.h) * 1.1 * kk
  clipped(e, () => {
    ctx.beginPath()
    ctx.moveTo(b.x - e.S * 0.05, b.y - e.S * 0.05)
    ctx.lineTo(b.x - e.S * 0.05 + t, b.y - e.S * 0.05)
    ctx.lineTo(b.x - e.S * 0.05, b.y - e.S * 0.05 + t)
    ctx.closePath()
  }, () => card(e, s, b))
  return b
})

add('m38', '冲到眼前（卡片从很大一下推回到位，同时白闪一下）', (e, s) => {
  const ctx = e.ctx
  const b = box(s)
  const kk = k(s, 0.35)
  tr(e, b, { sc: 1 + (1 - expoOut(kk)) * 1.6, a: c01(kk * 3) }, () => card(e, s, b))
  const f = 1 - c01(s.age / 0.25)
  if (f > 0) {
    ctx.fillStyle = rgba('#ffffff', f * 0.7)
    ctx.fillRect(0, 0, e.W, e.H)
  }
  return b
})

add('m39', '光芒弹出（背后一圈主色光芒转起来，卡片弹在中间）', (e, s) => {
  const ctx = e.ctx
  const b = box(s, 0.78)
  const [cx, cy] = ctr(b)
  const kk = k(s, 0.5)
  const R = Math.max(b.w, b.h) * 0.75 * cubicOut(kk)
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(s.age * 0.4)
  ctx.fillStyle = rgba(e.pal.a, 0.85)
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, R, a, a + Math.PI / 12)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
  tr(e, b, { sc: backOut(c01((kk - 0.15) / 0.85), 2) }, () => card(e, s, b, { shadowColor: e.pal.b }))
  return b
})

add('m40', '太阳框（圆形画面外面一圈太阳短射线，射线一根根伸出来，慢慢转）', (e, s) => {
  const b = sq(s.zone, 0.72)
  const [cx, cy] = ctr(b)
  sun(e, cx, cy, b.w * 0.5 * 0.77, k(s, 0.7), e.pal.a, s.age * 0.3, 16)
  tr(e, b, { sc: backOut(k(s, 0.45), 1.8) }, () => card(e, s, b, { shape: 'circle', shadowColor: e.pal.b }))
  return b
})

add('m41', '闪白硬切（直接出现，白闪一下 + 画面抖两下）', (e, s) => {
  const ctx = e.ctx
  const b = box(s)
  const f = 1 - c01(s.age / 0.18)
  const sh = s.age < 0.25 ? jit(e, 1) * e.S * 0.012 : 0
  tr(e, b, { dx: sh, dy: -sh * 0.5 }, () => card(e, s, b))
  if (f > 0) {
    ctx.fillStyle = rgba('#ffffff', f)
    ctx.fillRect(0, 0, e.W, e.H)
  }
  return b
})

add('m42', '抖进来（卡片出现时连抖几下、慢慢稳住，最后歪着停）', (e, s) => {
  const b = box(s)
  const kk = k(s, 0.6)
  const amp = (1 - kk) * e.S * 0.02
  tr(e, b, { dx: jit(e, 2) * amp, dy: jit(e, 3) * amp, rot: -0.035 + jit(e, 4) * 0.05 * (1 - kk), sc: 0.9 + 0.1 * cubicOut(kk), a: c01(kk * 6) }, () => card(e, s, b))
  return b
})

add('m43', '蹦床（从上面掉下来，落地压扁再弹起来）', (e, s) => {
  const b = box(s)
  const kk = k(s, 0.8)
  const fall = c01(kk / 0.5)
  const dy = -(1 - fall * fall) * e.H * 0.6
  const sq2 = kk > 0.5 ? Math.sin(((kk - 0.5) / 0.5) * Math.PI) * 0.18 * (1 - (kk - 0.5)) : 0
  tr(e, b, { dy: dy + sq2 * b.h * 0.5, sx: 1 + sq2, sy: 1 - sq2, py: b.y + b.h }, () => card(e, s, b))
  return b
})

add('m44', '上下翻（卡片绕横轴翻过来，翻到一半露出主色背面）', (e, s) => {
  const b = box(s)
  const c = Math.cos((1 - cubicOut(k(s, 0.6))) * Math.PI)
  tr(e, b, { sy: Math.max(0.01, Math.abs(c)) }, () => {
    if (c < 0) stickerCard(e, b, { fill: e.pal.a, edge: e.pal.paper, shadow: e.pal.b, r: Math.min(b.w, b.h) * 0.08, sd: 0.016 })
    else card(e, s, b)
  })
  return b
})

add('m45', '漩涡（卡片从远处转着圈旋进来）', (e, s) => {
  const b = box(s)
  const kk = cubicOut(k(s, 0.7))
  const a = (1 - kk) * Math.PI * 3
  tr(e, b, { sc: Math.max(0.05, kk), rot: (1 - kk) * Math.PI * 2, dx: Math.cos(a) * (1 - kk) * e.S * 0.4, dy: Math.sin(a) * (1 - kk) * e.S * 0.4 }, () => card(e, s, b))
  return b
})

add('m46', '双色印刷转原色（先出来一张主色副色的双色印刷版，一道光从左扫过去变回原色）', (e, s) => {
  const ctx = e.ctx
  const b = box(s)
  tr(e, b, { sc: backOut(k(s, 0.4), 1.6) }, () => {
    card(e, s, b)
    const sweep = cubicInOut(k(s, 0.7, 0.5))
    if (sweep >= 1 || !s.pict) return
    clipped(e, () => {
      rrPath(ctx, b, Math.min(b.w, b.h) * 0.08)
      ctx.rect(b.x - 1, b.y - 1, b.w * sweep + 1, b.h + 2)
    }, () => {
      ctx.save()
      ctx.beginPath()
      ctx.rect(b.x + b.w * sweep, b.y, b.w * (1 - sweep) + 1, b.h)
      ctx.clip()
      ctx.filter = 'grayscale(1) contrast(1.35)'
      coverInto(ctx, s.pict as Pict, b, push(s))
      ctx.filter = 'none'
      ctx.globalCompositeOperation = 'multiply'
      ctx.fillStyle = e.pal.a
      ctx.fillRect(b.x, b.y, b.w, b.h)
      ctx.globalCompositeOperation = 'screen'
      ctx.fillStyle = rgba(e.pal.b, 0.5)
      ctx.fillRect(b.x, b.y, b.w, b.h)
      ctx.restore()
    })
  })
  return b
})

add('m47', '网点投影卡（卡片弹出来，后面拖一块主色网点投影）', (e, s) => {
  const b = box(s)
  tr(e, b, { sc: backOut(k(s, 0.45), 2) }, () => card(e, s, b, { shadow: 'dots', sd: 0.026 }))
  return b
})

add('m48', '椭圆镜框（白边椭圆镜框挂着摆进来）', (e, s) => {
  const b = box(s, 0.86, 0.8)
  const rot = (1 - elasticOut(k(s, 0.9))) * 0.6
  tr(e, b, { rot, px: b.x + b.w / 2, py: b.y - e.S * 0.02, a: c01(s.age * 6) }, () => card(e, s, b, { shape: 'oval', frame: 'paper', shadowColor: e.pal.b }))
  return b
})

add('m49', '描边画框（副色边框一笔沿着四边画出来，画面再淡进来）', (e, s) => {
  const ctx = e.ctx
  const b = box(s)
  const kk = k(s, 0.6)
  const per = 2 * (b.w + b.h)
  tr(e, b, { a: c01((kk - 0.6) / 0.4) }, () => card(e, s, b, { frame: 'none', shape: 'rect' }))
  ctx.strokeStyle = e.pal.b
  ctx.lineWidth = e.S * 0.008
  ctx.lineCap = 'round'
  ctx.setLineDash([per * cubicOut(kk), per])
  ctx.beginPath()
  ctx.rect(b.x, b.y, b.w, b.h)
  ctx.stroke()
  ctx.setLineDash([])
  return b
})

add('m50', '折页打开（先露出左半张，右半张像书页一样翻开）', (e, s) => {
  const ctx = e.ctx
  const b = box(s)
  const kk = cubicOut(k(s, 0.6))
  const half: Box = { x: b.x, y: b.y, w: b.w / 2, h: b.h }
  const right: Box = { x: b.x + b.w / 2, y: b.y, w: b.w / 2, h: b.h }
  tr(e, b, { a: c01(s.age * 6) }, () => {
    clipped(e, () => {
      ctx.beginPath()
      ctx.rect(half.x - e.S * 0.05, half.y - e.S * 0.05, half.w + e.S * 0.05 + 0.5, half.h + e.S * 0.1)
    }, () => card(e, s, b))
    const c = Math.cos((1 - kk) * Math.PI)
    ctx.save()
    ctx.translate(right.x, 0)
    ctx.scale(Math.max(0.01, Math.abs(c)) * (c < 0 ? -1 : 1), 1)
    ctx.translate(-right.x, 0)
    if (c < 0) {
      ctx.fillStyle = e.pal.soft
      ctx.fillRect(right.x, right.y, right.w, right.h)
    } else
      clipped(e, () => {
        ctx.beginPath()
        ctx.rect(right.x, right.y - e.S * 0.05, right.w + e.S * 0.05, right.h + e.S * 0.1)
      }, () => card(e, s, b))
    ctx.restore()
  })
  return b
})

// ── 导出 ─────────────────────────────────────────────────────────────

export const MAT_DESIGNS: readonly MatDesign[] = D
const BY = new Map(D.map((d) => [d.id, d]))
export const matDesign3 = (id: string): MatDesign | undefined => BY.get(id)

/** 卡片左下角的小标签（纸色底 + 副色窄长字） */
function labelTag(e: Env3, b: Box, label: string, k: number): void {
  if (!label.trim() || k <= 0) return
  const ctx = e.ctx
  const h = Math.min(e.S * 0.05, Math.max(e.S * 0.03, b.h * 0.1))
  const laid = typeset(ctx, { x: b.x, y: 0, w: b.w * 0.9, h }, [{ text: label.toUpperCase(), font: 'cond', style: ST.paperOn(e.pal), track: 0.06 }], { cap: h * 0.72, align: 'left' })
  const w = laid.box.w + h * 0.8
  const tb: Box = { x: b.x - h * 0.2, y: b.y + b.h - h * 0.6, w: w * cubicOut(k), h }
  ctx.save()
  ctx.translate(0, 0)
  stickerCard(e, tb, { fill: e.pal.b, shadow: e.pal.a, r: h * 0.2, sd: 0.005 })
  ctx.beginPath()
  ctx.rect(tb.x, tb.y, tb.w, tb.h)
  ctx.clip()
  ctx.translate(tb.x + h * 0.4 - laid.box.x, tb.y + h / 2)
  paintLaid(e, laid)
  ctx.restore()
}

/** 画一张素材：退场统一（最后 0.3 秒缩小淡掉）；返回卡片最终的框（给标签 / 调用方用） */
export function drawMat(e: Env3, id: string, s: MatIn): void {
  const d = BY.get(id) ?? (D[0] as MatDesign)
  const o = c01((s.age - (s.life - 0.3)) / 0.3)
  if (o >= 1 || s.age < 0) return
  const ctx = e.ctx
  ctx.save()
  if (o > 0) {
    const cx = s.zone.x + s.zone.w / 2
    const cy = s.zone.y + s.zone.h / 2
    ctx.globalAlpha *= 1 - cubicOut(o)
    ctx.translate(cx, cy)
    ctx.scale(1 - 0.15 * o, 1 - 0.15 * o)
    ctx.translate(-cx, -cy)
  }
  const b = d.draw(e, s)
  if (b) labelTag(e, b, s.label, c01((s.age - 0.5) / 0.3))
  ctx.restore()
}

export type { Shape }
