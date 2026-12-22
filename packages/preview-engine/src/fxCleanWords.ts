/**
 * 干净零件库 · 关键词呈现（k01–k32）。字不描边、颜色低饱和，横平竖直。
 * 关键词写法：「主词」或「主词/一行小字」（小字是说明 / 英文 / 出处，可空）；主词里 **字** 是强调。
 */
import {
  bar,
  circle,
  clamp,
  drawLine,
  easeInOut,
  easeOut,
  easeSoft,
  fillRR,
  font,
  lerp,
  lineWidth,
  mix,
  plainOf,
  prog,
  rgba,
  ring,
  soft,
  withAlpha,
  type Box,
  type Env,
  type TextOpt
} from './fxCleanKit'

/** text 主词，note 小字，age 出来多久，life 一共露多久，box 放哪，over 底下是画面还是纸面，idx 第几个关键词 */
export type KwIn = { text: string; note: string; age: number; life: number; box: Box; over: 'video' | 'paper'; idx: number }
export type KwDesign = { id: string; name: string; draw: (e: Env, k: KwIn) => void }

const LITE = '#f7f5f0'
const D: KwDesign[] = []
const add = (id: string, name: string, draw: KwDesign['draw']): void => {
  D.push({ id, name, draw })
}

const ink = (e: Env, k: KwIn): string => (k.over === 'video' ? LITE : e.pal.ink)
const sub = (e: Env, k: KwIn): string => (k.over === 'video' ? rgba(LITE, 0.82) : e.pal.soft)
const acc = (e: Env, k: KwIn, c = e.pal.accent): string => (k.over === 'video' ? mix(c, '#ffffff', 0.15) : c)
/** 压在画面上的字加柔和投影 */
function shade(e: Env, k: KwIn, fn: () => void, s = 1): void {
  if (k.over === 'video') soft(e.ctx, e.S * 0.018, 0.4 * s, e.S * 0.003, fn)
  else fn()
}

/** 主词字号：按框宽 / 框高放到最大（最多短边 13%） */
function sizeFor(e: Env, k: KwIn, o: Partial<TextOpt> = {}, wk = 0.9, hk = 0.5): number {
  const t = plainOf(k.text)
  const base = Math.min(e.S * 0.13, k.box.h * hk)
  const w = lineWidth(e.ctx, t, { size: base, weight: o.weight ?? 700, fam: o.fam ?? 'sans', color: '', spacing: o.spacing })
  return w > k.box.w * wk ? (base * k.box.w * wk) / w : base
}
const cx = (k: KwIn): number => k.box.x + k.box.w / 2
const cy = (k: KwIn): number => k.box.y + k.box.h / 2
/** 小字（说明）：主词下面，字距拉开一点 */
function note(e: Env, k: KwIn, y: number, size: number, a: number, align: CanvasTextAlign = 'center', x = cx(k)): void {
  if (!k.note) return
  e.ctx.globalAlpha *= a
  shade(e, k, () => drawLine(e.ctx, k.note, x, y, align, { size: Math.max(e.S * 0.022, size * 0.3), weight: 500, color: sub(e, k), spacing: 1.25 }), 0.6)
  e.ctx.globalAlpha /= Math.max(1e-3, a)
}

// k01 大字淡入
add('k01', '大字浮现（粗黑大字淡入上浮，下面一行小字）', (e, k) => {
  const s = sizeFor(e, k)
  const a = easeOut(prog(k.age, 0, 0.4))
  const y = cy(k) - (k.note ? s * 0.25 : 0)
  e.ctx.globalAlpha = a
  shade(e, k, () => drawLine(e.ctx, k.text, cx(k), y + (1 - a) * s * 0.25, 'center', { size: s, weight: 700, color: ink(e, k), accent: acc(e, k) }))
  note(e, k, y + s * 0.85, s, easeOut(prog(k.age, 0.2, 0.3)))
  e.ctx.globalAlpha = 1
})

// k02 大字 + 下面一道细条从左伸长
add('k02', '大字细条（大字下面一道强调色细条从左伸出）', (e, k) => {
  const s = sizeFor(e, k)
  const { ctx, S } = e
  const w = lineWidth(ctx, plainOf(k.text), { size: s, weight: 700, color: '' })
  const y = cy(k) - (k.note ? s * 0.3 : 0)
  ctx.globalAlpha = easeOut(prog(k.age, 0, 0.3))
  shade(e, k, () => drawLine(ctx, k.text, cx(k), y, 'center', { size: s, weight: 700, color: ink(e, k), accent: acc(e, k) }))
  ctx.globalAlpha = 1
  shade(e, k, () => bar(ctx, cx(k) - w / 2, y + s * 0.62, w * easeInOut(prog(k.age, 0.15, 0.45)), S * 0.008, acc(e, k)), 0.5)
  note(e, k, y + s * 1.05, s, easeOut(prog(k.age, 0.35, 0.3)))
})

// k03 实色块反白：强调色底块从左擦出，块里白字
add('k03', '色块反白（一块低饱和色块擦出来，里面白字）', (e, k) => {
  const s = sizeFor(e, k, {}, 0.78, 0.42)
  const { ctx, S } = e
  const w = lineWidth(ctx, plainOf(k.text), { size: s, weight: 700, color: '' }) + s * 0.9
  const h = s * 1.45
  const x = cx(k) - w / 2
  const y = cy(k) - h / 2 - (k.note ? s * 0.25 : 0)
  const kk = easeInOut(prog(k.age, 0, 0.38))
  soft(ctx, S * 0.03, 0.16, S * 0.006, () => fillRR(ctx, { x, y, w: w * kk, h }, S * 0.008, e.pal.accent))
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w * kk, h)
  ctx.clip()
  drawLine(ctx, plainOf(k.text), cx(k), y + h / 2, 'center', { size: s, weight: 700, color: '#ffffff' })
  ctx.restore()
  note(e, k, y + h + s * 0.45, s, easeOut(prog(k.age, 0.3, 0.3)))
})

// k04 逐字弹出（轻回弹）
add('k04', '逐字弹出（一个字一个字轻轻弹到位）', (e, k) => {
  const s = sizeFor(e, k)
  const y = cy(k) - (k.note ? s * 0.25 : 0)
  shade(e, k, () =>
    drawLine(e.ctx, k.text, cx(k), y, 'center', { size: s, weight: 700, color: ink(e, k), accent: acc(e, k) }, (i) => {
      const kk = prog(k.age, i * 0.06, 0.34)
      return { a: easeOut(kk * 1.6), s: lerp(0.55, 1, easeSoft(kk)) }
    })
  )
  note(e, k, y + s * 0.85, s, easeOut(prog(k.age, 0.3, 0.3)))
})

// k05 字距收拢
add('k05', '字距收拢（字距从很宽收到紧凑）', (e, k) => {
  const kk = easeOut(prog(k.age, 0, 0.6))
  const sp = lerp(1.7, 1.06, kk)
  const s = sizeFor(e, k, { spacing: sp }, 0.92)
  const y = cy(k) - (k.note ? s * 0.25 : 0)
  e.ctx.globalAlpha = 0.25 + 0.75 * kk
  shade(e, k, () => drawLine(e.ctx, k.text, cx(k), y, 'center', { size: s, weight: 700, color: ink(e, k), accent: acc(e, k), spacing: sp }))
  e.ctx.globalAlpha = 1
  note(e, k, y + s * 0.85, s, kk)
})

// k06 遮罩上升：整行字从一条看不见的线下面升上来
add('k06', '线下升起（整行从一条线下面升上来）', (e, k) => {
  const s = sizeFor(e, k)
  const { ctx } = e
  const y = cy(k) - (k.note ? s * 0.25 : 0)
  const kk = easeOut(prog(k.age, 0, 0.45))
  ctx.save()
  ctx.beginPath()
  ctx.rect(k.box.x, y - s * 0.75, k.box.w, s * 1.5)
  ctx.clip()
  shade(e, k, () => drawLine(ctx, k.text, cx(k), y + (1 - kk) * s * 1.2, 'center', { size: s, weight: 700, color: ink(e, k), accent: acc(e, k) }))
  ctx.restore()
  note(e, k, y + s * 0.85, s, easeOut(prog(k.age, 0.3, 0.3)))
})

// k07 中缝展开：从中间一道缝往两边打开
add('k07', '中缝展开（从中间往两边打开）', (e, k) => {
  const s = sizeFor(e, k)
  const { ctx, S } = e
  const y = cy(k) - (k.note ? s * 0.25 : 0)
  const w = lineWidth(ctx, plainOf(k.text), { size: s, weight: 700, color: '' }) + s
  const kk = easeInOut(prog(k.age, 0.05, 0.42))
  shade(e, k, () => bar(ctx, cx(k) - S * 0.002, y - s * 0.6 * (1 - kk * 0.3), S * 0.004, s * 1.2 * (1 - kk), acc(e, k), false), 0.4)
  ctx.save()
  ctx.beginPath()
  ctx.rect(cx(k) - (w / 2) * kk, y - s, w * kk, s * 2)
  ctx.clip()
  shade(e, k, () => drawLine(ctx, k.text, cx(k), y, 'center', { size: s, weight: 700, color: ink(e, k), accent: acc(e, k) }))
  ctx.restore()
  note(e, k, y + s * 0.85, s, easeOut(prog(k.age, 0.35, 0.3)))
})

// k08 数字滚动：主词里的数字从 0 数到目标值（没有数字就同 k01）
add('k08', '数字滚动（主词里的数字从 0 数上去，单位不动）', (e, k) => {
  const t = plainOf(k.text)
  const m = /(\d+(?:\.\d+)?)/.exec(t)
  if (!m) return D[0]?.draw(e, k)
  const target = parseFloat(m[1] as string)
  const dec = (m[1] as string).includes('.') ? ((m[1] as string).split('.')[1] ?? '').length : 0
  const kk = easeOut(prog(k.age, 0, 0.9))
  const val = (target * kk).toFixed(dec)
  const shown = t.slice(0, m.index) + val + t.slice(m.index + (m[1] as string).length)
  const s = sizeFor(e, { ...k, text: t.replace(m[1] as string, (m[1] as string).replace(/\d/g, '8')) }, {}, 0.9)
  const y = cy(k) - (k.note ? s * 0.25 : 0)
  e.ctx.globalAlpha = easeOut(prog(k.age, 0, 0.2))
  shade(e, k, () => drawLine(e.ctx, shown, cx(k), y, 'center', { size: s, weight: 700, fam: 'sans', color: acc(e, k) }))
  e.ctx.globalAlpha = 1
  note(e, k, y + s * 0.85, s, easeOut(prog(k.age, 0.4, 0.3)))
})

// k09 中英双行：主词 + 下面一行拉开字距的小字（没写小字就放 KEY POINT）
add('k09', '双行标题（主词 + 一行拉开字距的小字，没写小字放 KEY POINT）', (e, k) => {
  const s = sizeFor(e, k, {}, 0.86, 0.42)
  const y = cy(k) - s * 0.3
  const kk = easeOut(prog(k.age, 0, 0.4))
  e.ctx.globalAlpha = kk
  shade(e, k, () => drawLine(e.ctx, k.text, cx(k), y, 'center', { size: s, weight: 700, color: ink(e, k), accent: acc(e, k) }))
  shade(e, k, () => drawLine(e.ctx, (k.note || 'KEY POINT').toUpperCase(), cx(k), y + s * 0.88, 'center', { size: Math.max(e.S * 0.022, s * 0.26), weight: 600, color: acc(e, k), spacing: lerp(2.4, 1.8, kk) }), 0.6)
  e.ctx.globalAlpha = 1
})

// k10 竖排：一列竖排大字，旁边一道细条
add('k10', '竖排大字（一列竖排宋体大字 + 旁边一道细条）', (e, k) => {
  const { ctx, S } = e
  const t = Array.from(plainOf(k.text)).slice(0, 8)
  const s = Math.min(S * 0.11, (k.box.h * 0.92) / Math.max(1, t.length) / 1.08, k.box.w * 0.5)
  const total = t.length * s * 1.08
  const x = cx(k)
  const y0 = cy(k) - total / 2 + s * 0.54
  shade(e, k, () => bar(ctx, x + s * 0.75, y0 - s * 0.5, S * 0.005, total * easeInOut(prog(k.age, 0, 0.5)), acc(e, k), false), 0.4)
  font(ctx, s, 700, 'serif')
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  shade(e, k, () =>
    t.forEach((ch, i) => {
      const kk = easeOut(prog(k.age, 0.08 + i * 0.06, 0.3))
      ctx.globalAlpha = kk
      ctx.fillStyle = ink(e, k)
      ctx.fillText(ch, x, y0 + i * s * 1.08 - (1 - kk) * s * 0.2)
    })
  )
  ctx.globalAlpha = 1
})

// k11 角标序号：上面一个小号 No.01，下面主词
add('k11', '角标序号（上面一个小号 No.01，下面主词）', (e, k) => {
  const s = sizeFor(e, k, {}, 0.9, 0.44)
  const y = cy(k) + s * 0.15
  const kk = easeOut(prog(k.age, 0, 0.36))
  e.ctx.globalAlpha = kk
  shade(e, k, () => drawLine(e.ctx, `No.${String(k.idx + 1).padStart(2, '0')}`, cx(k), y - s * 0.95, 'center', { size: Math.max(e.S * 0.024, s * 0.3), weight: 600, fam: 'mono', color: acc(e, k) }), 0.5)
  shade(e, k, () => drawLine(e.ctx, k.text, cx(k), y + (1 - kk) * s * 0.2, 'center', { size: s, weight: 700, color: ink(e, k), accent: acc(e, k) }))
  e.ctx.globalAlpha = 1
  note(e, k, y + s * 0.85, s, kk)
})

// k12 胶囊标签：浅色胶囊里放主词，左边一个强调色小圆点
add('k12', '胶囊标签（浅色胶囊 + 左边一个小圆点）', (e, k) => {
  const { ctx, S } = e
  const s = sizeFor(e, k, { weight: 600 }, 0.72, 0.34)
  const w = lineWidth(ctx, plainOf(k.text), { size: s, weight: 600, color: '' }) + s * 1.9
  const h = s * 1.6
  const kk = easeSoft(prog(k.age, 0, 0.42))
  ctx.save()
  ctx.translate(cx(k), cy(k))
  ctx.scale(lerp(0.85, 1, kk), lerp(0.85, 1, kk))
  ctx.globalAlpha = Math.min(1, prog(k.age, 0, 0.2) * 1.5)
  soft(ctx, S * 0.03, 0.15, S * 0.006, () => fillRR(ctx, { x: -w / 2, y: -h / 2, w, h }, h / 2, e.pal.light))
  circle(ctx, -w / 2 + s * 0.75, 0, s * 0.17, e.pal.accent)
  drawLine(ctx, k.text, s * 0.35, 0, 'center', { size: s, weight: 600, color: e.pal.ink, accent: e.pal.accent })
  ctx.restore()
  note(e, k, cy(k) + h * 0.95, s * 1.4, easeOut(prog(k.age, 0.3, 0.3)))
})

// k13 四角定位：主词四周四个实心小直角（像取景框角）
add('k13', '四角取景（主词四周四个实心小直角，往里收拢）', (e, k) => {
  const { ctx, S } = e
  const s = sizeFor(e, k, {}, 0.78)
  const w = lineWidth(ctx, plainOf(k.text), { size: s, weight: 700, color: '' }) + s * 1.1
  const h = s * 1.7
  const kk = easeOut(prog(k.age, 0, 0.45))
  const ex = (1 - kk) * s * 0.6
  const L = s * 0.32
  const th = Math.max(2, S * 0.006)
  const c = acc(e, k)
  const x0 = cx(k) - w / 2 - ex
  const x1 = cx(k) + w / 2 + ex
  const y0 = cy(k) - h / 2 - ex
  const y1 = cy(k) + h / 2 + ex
  shade(e, k, () => {
    ctx.fillStyle = c
      ;[
        [x0, y0, 1, 1],
        [x1, y0, -1, 1],
        [x0, y1, 1, -1],
        [x1, y1, -1, -1]
      ].forEach(([x, y, sx, sy]) => {
        ctx.fillRect(x as number, (y as number) - ((sy as number) < 0 ? th : 0), (sx as number) * L, th)
        ctx.fillRect((x as number) - ((sx as number) < 0 ? th : 0), y as number, th, (sy as number) * L)
      })
  }, 0.4)
  ctx.globalAlpha = easeOut(prog(k.age, 0.15, 0.3))
  shade(e, k, () => drawLine(ctx, k.text, cx(k), cy(k), 'center', { size: s, weight: 700, color: ink(e, k), accent: acc(e, k) }))
  ctx.globalAlpha = 1
  note(e, k, y1 + s * 0.45, s, easeOut(prog(k.age, 0.35, 0.3)))
})

// k14 底色扫过：主词下半截扫过一块淡色块（像马克笔，但边是直的）
add('k14', '底色横扫（主词下半截扫过一块淡色块）', (e, k) => {
  const { ctx } = e
  const s = sizeFor(e, k)
  const w = lineWidth(ctx, plainOf(k.text), { size: s, weight: 700, color: '' })
  const y = cy(k) - (k.note ? s * 0.25 : 0)
  fillRR(ctx, { x: cx(k) - w / 2 - s * 0.1, y: y + s * 0.02, w: (w + s * 0.2) * easeInOut(prog(k.age, 0.1, 0.45)), h: s * 0.45 }, s * 0.06, rgba(e.pal.accent, k.over === 'video' ? 0.7 : 0.35))
  ctx.globalAlpha = easeOut(prog(k.age, 0, 0.3))
  shade(e, k, () => drawLine(ctx, k.text, cx(k), y, 'center', { size: s, weight: 700, color: ink(e, k), accent: ink(e, k) }), 0.7)
  ctx.globalAlpha = 1
  note(e, k, y + s * 0.85, s, easeOut(prog(k.age, 0.35, 0.3)))
})

// k15 水印大字：后面一层很淡的超大字，前面正常大小
add('k15', '水印衬底（身后一层很淡的超大同字，前面正常大小）', (e, k) => {
  const { ctx } = e
  const s = sizeFor(e, k, {}, 0.7, 0.36)
  const big = sizeFor(e, k, {}, 1.2, 1.2)
  const kk = easeOut(prog(k.age, 0, 0.6))
  ctx.globalAlpha = 0.13 * kk
  drawLine(ctx, plainOf(k.text), cx(k), cy(k), 'center', { size: big * lerp(1.08, 1, kk), weight: 900, color: k.over === 'video' ? '#ffffff' : e.pal.accent })
  ctx.globalAlpha = easeOut(prog(k.age, 0.15, 0.35))
  shade(e, k, () => drawLine(ctx, k.text, cx(k), cy(k), 'center', { size: s, weight: 700, color: ink(e, k), accent: acc(e, k) }))
  ctx.globalAlpha = 1
  note(e, k, cy(k) + s * 0.85, s, easeOut(prog(k.age, 0.35, 0.3)))
})

// k16 回声叠影：下面叠两层越来越淡的同字，往上收成一层
add('k16', '回声叠影（下面两层越来越淡的同字往上收拢）', (e, k) => {
  const s = sizeFor(e, k, {}, 0.9, 0.4)
  const kk = easeInOut(prog(k.age, 0, 0.6))
  const y = cy(k) - s * 0.3
  for (let i = 2; i >= 1; i -= 1) {
    e.ctx.globalAlpha = (0.32 / i) * (1 - kk * 0.6)
    drawLine(e.ctx, plainOf(k.text), cx(k), y + i * s * 0.62 * (1 - kk * 0.5), 'center', { size: s, weight: 700, color: acc(e, k) })
  }
  e.ctx.globalAlpha = easeOut(prog(k.age, 0, 0.25))
  shade(e, k, () => drawLine(e.ctx, k.text, cx(k), y, 'center', { size: s, weight: 700, color: ink(e, k), accent: acc(e, k) }))
  e.ctx.globalAlpha = 1
})

// k17 圆点标题：左对齐，前面一个实心圆
add('k17', '圆点标题（左对齐大字，前面一颗强调色实心圆）', (e, k) => {
  const { ctx } = e
  const s = sizeFor(e, k, {}, 0.78)
  const w = lineWidth(ctx, plainOf(k.text), { size: s, weight: 700, color: '' })
  const x0 = cx(k) - (w + s * 0.75) / 2
  const y = cy(k) - (k.note ? s * 0.25 : 0)
  const kk = easeOut(prog(k.age, 0, 0.36))
  shade(e, k, () => circle(ctx, x0 + s * 0.2, y, s * 0.2 * easeSoft(prog(k.age, 0, 0.3)), acc(e, k)), 0.5)
  ctx.globalAlpha = kk
  shade(e, k, () => drawLine(ctx, k.text, x0 + s * 0.75 + (1 - kk) * s * 0.3, y, 'left', { size: s, weight: 700, color: ink(e, k), accent: acc(e, k) }))
  ctx.globalAlpha = 1
  note(e, k, y + s * 0.85, s, kk, 'left', x0 + s * 0.75)
})

// k18 扫光：字到位后一道柔光从左到右扫过
add('k18', '一道扫光（字到位后一道柔光从左扫到右）', (e, k) => {
  const { ctx } = e
  const s = sizeFor(e, k)
  const y = cy(k) - (k.note ? s * 0.25 : 0)
  const w = lineWidth(ctx, plainOf(k.text), { size: s, weight: 700, color: '' })
  ctx.globalAlpha = easeOut(prog(k.age, 0, 0.3))
  shade(e, k, () => drawLine(ctx, k.text, cx(k), y, 'center', { size: s, weight: 700, color: ink(e, k), accent: acc(e, k) }))
  const sw = prog(k.age, 0.35, 0.7)
  if (sw > 0 && sw < 1) {
    const g = ctx.createLinearGradient(cx(k) - w / 2, 0, cx(k) + w / 2, 0)
    const p = sw
    g.addColorStop(clamp(p - 0.15, 0, 1), 'rgba(255,255,255,0)')
    g.addColorStop(clamp(p, 0, 1), k.over === 'video' ? 'rgba(255,255,255,0.95)' : rgba(e.pal.accent, 0.9))
    g.addColorStop(clamp(p + 0.15, 0, 1), 'rgba(255,255,255,0)')
    drawLine(ctx, plainOf(k.text), cx(k), y, 'center', { size: s, weight: 700, color: g as unknown as string })
  }
  ctx.globalAlpha = 1
  note(e, k, y + s * 0.85, s, easeOut(prog(k.age, 0.3, 0.3)))
})

// k19 打字机
add('k19', '打字机（一个字一个字打出来）', (e, k) => {
  const { ctx } = e
  const t = plainOf(k.text)
  const s = sizeFor(e, k, { fam: 'mono', weight: 600 })
  const n = Array.from(t).length
  const shown = Math.min(n, k.age / 0.09)
  const y = cy(k) - (k.note ? s * 0.25 : 0)
  shade(e, k, () => {
    // 不画光标：字后面跟一块闪烁的方块像没打完的输入框（用户反馈）
    drawLine(ctx, t, cx(k), y, 'center', { size: s, weight: 600, fam: 'mono', color: ink(e, k) }, (i) => ({ a: shown - i >= 0.5 ? 1 : 0 }))
  })
  note(e, k, y + s * 0.85, s, easeOut(prog(k.age, n * 0.09, 0.3)))
})

// k20 镂空块：一块实底，主词从块里挖空（透出底下的画面）
const knockMemo: { cv: HTMLCanvasElement | null } = { cv: null }
add('k20', '镂空色块（一块实底，字是挖空的，透出底下画面）', (e, k) => {
  const { ctx, S } = e
  const s = sizeFor(e, k, { weight: 900 }, 0.76, 0.44)
  const w = lineWidth(ctx, plainOf(k.text), { size: s, weight: 900, color: '' }) + s * 1.0
  const h = s * 1.5
  const kk = easeOut(prog(k.age, 0, 0.4))
  if (typeof document === 'undefined') return
  const cv = knockMemo.cv ?? document.createElement('canvas')
  knockMemo.cv = cv
  cv.width = Math.ceil(w)
  cv.height = Math.ceil(h)
  const c = cv.getContext('2d')
  if (!c) return
  c.clearRect(0, 0, cv.width, cv.height)
  fillRR(c, { x: 0, y: 0, w, h }, S * 0.008, k.over === 'video' ? rgba(e.pal.light, 0.94) : e.pal.ink)
  c.globalCompositeOperation = 'destination-out'
  drawLine(c, plainOf(k.text), w / 2, h / 2, 'center', { size: s, weight: 900, color: '#000' })
  c.globalCompositeOperation = 'source-over'
  ctx.save()
  ctx.globalAlpha = kk
  ctx.translate(cx(k), cy(k) - (k.note ? s * 0.25 : 0))
  ctx.scale(lerp(0.92, 1, kk), lerp(0.92, 1, kk))
  ctx.drawImage(cv, -w / 2, -h / 2)
  ctx.restore()
  note(e, k, cy(k) - (k.note ? s * 0.25 : 0) + h * 0.85, s, kk)
})

// k21 两侧细条：主词左右两道细条往外伸
add('k21', '两侧引线（主词左右两道细条往外伸）', (e, k) => {
  const { ctx, S } = e
  const s = sizeFor(e, k, {}, 0.6)
  const w = lineWidth(ctx, plainOf(k.text), { size: s, weight: 700, color: '' })
  const y = cy(k) - (k.note ? s * 0.25 : 0)
  const L = Math.min((k.box.w - w) / 2 - s * 0.4, s * 2.2) * easeInOut(prog(k.age, 0.1, 0.5))
  shade(e, k, () => {
    bar(ctx, cx(k) - w / 2 - s * 0.35 - L, y - S * 0.002, L, S * 0.004, acc(e, k), false)
    bar(ctx, cx(k) + w / 2 + s * 0.35, y - S * 0.002, L, S * 0.004, acc(e, k), false)
  }, 0.4)
  ctx.globalAlpha = easeOut(prog(k.age, 0, 0.35))
  shade(e, k, () => drawLine(ctx, k.text, cx(k), y, 'center', { size: s, weight: 700, color: ink(e, k), accent: acc(e, k) }))
  ctx.globalAlpha = 1
  note(e, k, y + s * 0.85, s, easeOut(prog(k.age, 0.35, 0.3)))
})

// k22 引语：宋体主词，前后一对淡色大引号，小字是出处（前面加破折号）
add('k22', '引语（宋体 + 一对淡色大引号，小字写出处）', (e, k) => {
  const { ctx } = e
  const s = sizeFor(e, k, { fam: 'serif' }, 0.74, 0.4)
  const w = lineWidth(ctx, plainOf(k.text), { size: s, weight: 700, fam: 'serif', color: '' })
  const y = cy(k) - (k.note ? s * 0.3 : 0)
  const kk = easeOut(prog(k.age, 0, 0.45))
  ctx.globalAlpha = kk * 0.5
  font(ctx, s * 1.9, 700, 'serif')
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = acc(e, k)
  ctx.fillText('“', cx(k) - w / 2 - s * 0.45, y - s * 0.15)
  ctx.fillText('”', cx(k) + w / 2 + s * 0.45, y + s * 0.35)
  ctx.globalAlpha = kk
  shade(e, k, () => drawLine(ctx, k.text, cx(k), y, 'center', { size: s, weight: 700, fam: 'serif', color: ink(e, k), accent: acc(e, k) }))
  ctx.globalAlpha = 1
  if (k.note) note(e, { ...k, note: `— ${k.note}` }, y + s * 0.95, s, easeOut(prog(k.age, 0.35, 0.3)))
})

// k23 符号前缀：前面一颗实心圆，里面 ? / ! / #（按主词结尾的标点挑）
add('k23', '符号圆标（前面一颗实心圆，里面 ? ! # 按句意自动挑）', (e, k) => {
  const { ctx } = e
  const t = plainOf(k.text)
  const sym = /[?？]$/.test(t) ? '?' : /[!！]$/.test(t) ? '!' : '#'
  const s = sizeFor(e, k, {}, 0.74)
  const w = lineWidth(ctx, t, { size: s, weight: 700, color: '' })
  const r = s * 0.48
  const x0 = cx(k) - (w + r * 2 + s * 0.3) / 2
  const y = cy(k) - (k.note ? s * 0.25 : 0)
  const kk = easeSoft(prog(k.age, 0, 0.4))
  ctx.save()
  ctx.translate(x0 + r, y)
  ctx.scale(kk, kk)
  shade(e, k, () => circle(ctx, 0, 0, r, e.pal.accent), 0.5)
  drawLine(ctx, sym, 0, s * 0.02, 'center', { size: s * 0.66, weight: 800, color: '#ffffff' })
  ctx.restore()
  ctx.globalAlpha = easeOut(prog(k.age, 0.1, 0.3))
  shade(e, k, () => drawLine(ctx, t, x0 + r * 2 + s * 0.3, y, 'left', { size: s, weight: 700, color: ink(e, k) }))
  ctx.globalAlpha = 1
  note(e, k, y + s * 0.85, s, easeOut(prog(k.age, 0.35, 0.3)))
})

// k24 勾选：一颗实心圆里一个对勾（填充多边形），后面主词
add('k24', '对勾要点（实心圆里一个对勾 + 主词，像清单打勾）', (e, k) => {
  const { ctx } = e
  const t = plainOf(k.text)
  const s = sizeFor(e, k, {}, 0.74)
  const w = lineWidth(ctx, t, { size: s, weight: 700, color: '' })
  const r = s * 0.46
  const x0 = cx(k) - (w + r * 2 + s * 0.3) / 2
  const y = cy(k) - (k.note ? s * 0.25 : 0)
  const kk = easeSoft(prog(k.age, 0, 0.36))
  ctx.save()
  ctx.translate(x0 + r, y)
  ctx.scale(kk, kk)
  shade(e, k, () => circle(ctx, 0, 0, r, e.pal.accent2), 0.5)
  const ck = easeOut(prog(k.age, 0.2, 0.3))
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  const p = [
    [-0.42, 0.02],
    [-0.14, 0.3],
    [0.44, -0.3],
    [0.32, -0.42],
    [-0.14, 0.06],
    [-0.3, -0.1]
  ]
  p.forEach(([a, b], i) => {
    const X = (a as number) * r * ck
    const Y = (b as number) * r * ck
    if (i) ctx.lineTo(X, Y)
    else ctx.moveTo(X, Y)
  })
  ctx.closePath()
  ctx.fill()
  ctx.restore()
  ctx.globalAlpha = easeOut(prog(k.age, 0.12, 0.3))
  shade(e, k, () => drawLine(ctx, t, x0 + r * 2 + s * 0.3, y, 'left', { size: s, weight: 700, color: ink(e, k) }))
  ctx.globalAlpha = 1
  note(e, k, y + s * 0.85, s, easeOut(prog(k.age, 0.35, 0.3)))
})

// k25 逐字落下：每个字从上面轻轻落到位
add('k25', '逐字落下（每个字从上面轻轻落到位）', (e, k) => {
  const s = sizeFor(e, k)
  const y = cy(k) - (k.note ? s * 0.25 : 0)
  shade(e, k, () =>
    drawLine(e.ctx, k.text, cx(k), y, 'center', { size: s, weight: 700, color: ink(e, k), accent: acc(e, k) }, (i) => {
      const kk = prog(k.age, i * 0.05, 0.38)
      return { a: easeOut(kk * 1.5), dy: -(1 - easeSoft(kk)) * s * 0.7 }
    })
  )
  note(e, k, y + s * 0.85, s, easeOut(prog(k.age, 0.35, 0.3)))
})

// k26 推近定格：整个词从大缩到位
add('k26', '推近定格（整个词从大一圈缩到位）', (e, k) => {
  const { ctx } = e
  const s = sizeFor(e, k)
  const kk = easeOut(prog(k.age, 0, 0.42))
  const y = cy(k) - (k.note ? s * 0.25 : 0)
  ctx.save()
  ctx.globalAlpha = kk
  ctx.translate(cx(k), y)
  ctx.scale(lerp(1.35, 1, kk), lerp(1.35, 1, kk))
  shade(e, k, () => drawLine(ctx, k.text, 0, 0, 'center', { size: s, weight: 700, color: ink(e, k), accent: acc(e, k) }))
  ctx.restore()
  note(e, k, y + s * 0.85, s, easeOut(prog(k.age, 0.3, 0.3)))
})

// k27 虚实聚焦
add('k27', '虚实聚焦（从模糊到清晰）', (e, k) => {
  const { ctx, S } = e
  const s = sizeFor(e, k)
  const kk = easeOut(prog(k.age, 0, 0.5))
  const y = cy(k) - (k.note ? s * 0.25 : 0)
  ctx.save()
  ctx.globalAlpha = 0.15 + 0.85 * kk
  if (kk < 0.99) ctx.filter = `blur(${((1 - kk) * S * 0.014).toFixed(1)}px)`
  shade(e, k, () => drawLine(ctx, k.text, cx(k), y, 'center', { size: s, weight: 700, color: ink(e, k), accent: acc(e, k) }))
  ctx.restore()
  note(e, k, y + s * 0.85, s, kk)
})

// k28 错位双色：一层强调色的同字错开一点，慢慢对齐到主字后面
add('k28', '错位双色（强调色的同字错开，再对齐到主字身后）', (e, k) => {
  const s = sizeFor(e, k, {}, 0.88)
  const kk = easeInOut(prog(k.age, 0, 0.55))
  const y = cy(k) - (k.note ? s * 0.25 : 0)
  const off = lerp(s * 0.14, s * 0.05, kk)
  e.ctx.globalAlpha = easeOut(prog(k.age, 0, 0.25))
  drawLine(e.ctx, plainOf(k.text), cx(k) + off, y + off, 'center', { size: s, weight: 800, color: k.over === 'video' ? rgba(e.pal.accent, 0.9) : rgba(e.pal.accent, 0.55) })
  shade(e, k, () => drawLine(e.ctx, plainOf(k.text), cx(k), y, 'center', { size: s, weight: 800, color: ink(e, k) }), 0.6)
  e.ctx.globalAlpha = 1
  note(e, k, y + s * 0.88, s, kk)
})

// k29 横幅条：一整条浅色横幅从左边推进来，主词在条里
add('k29', '横幅条（一整条浅色横幅从左推进来）', (e, k) => {
  const { ctx, S, W } = e
  const s = sizeFor(e, k, {}, 0.8, 0.36)
  const h = s * 1.6
  const y = cy(k) - h / 2
  const kk = easeInOut(prog(k.age, 0, 0.45))
  soft(ctx, S * 0.03, 0.12, S * 0.005, () => {
    ctx.fillStyle = rgba(e.pal.light, 0.96)
    ctx.fillRect(0, y, W * kk, h)
  })
  bar(ctx, 0, y, W * kk, Math.max(2, S * 0.005), e.pal.accent, false)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, y, W * kk, h)
  ctx.clip()
  drawLine(ctx, k.text, cx(k), y + h / 2, 'center', { size: s, weight: 700, color: e.pal.ink, accent: e.pal.accent })
  ctx.restore()
  note(e, k, y + h + s * 0.4, s, easeOut(prog(k.age, 0.35, 0.3)))
})

// k30 角落卡片：框左上一张小白卡（主词 + 小字），从左边滑进来
add('k30', '角落小卡（框左上一张浅色小卡：主词 + 小字）', (e, k) => {
  const { ctx, S } = e
  const s = Math.min(sizeFor(e, k, {}, 0.6, 0.3), S * 0.075)
  const w = Math.max(lineWidth(ctx, plainOf(k.text), { size: s, weight: 700, color: '' }), k.note ? lineWidth(ctx, k.note, { size: s * 0.42, weight: 500, color: '' }) : 0) + s * 1.2
  const h = s * (k.note ? 2.2 : 1.6)
  const kk = easeOut(prog(k.age, 0, 0.4))
  const x = k.box.x + (1 - kk) * -s * 0.8
  const y = k.box.y
  ctx.globalAlpha = kk
  soft(ctx, S * 0.03, 0.15, S * 0.006, () => fillRR(ctx, { x, y, w, h }, S * 0.012, e.pal.light))
  bar(ctx, x, y + S * 0.016, S * 0.007, h - S * 0.032, e.pal.accent, false)
  drawLine(ctx, k.text, x + s * 0.6, y + (k.note ? s * 0.75 : h / 2), 'left', { size: s, weight: 700, color: e.pal.ink, accent: e.pal.accent })
  if (k.note) drawLine(ctx, k.note, x + s * 0.6, y + s * 1.55, 'left', { size: s * 0.42, weight: 500, color: e.pal.soft })
  ctx.globalAlpha = 1
})

// k31 进度环：一圈实心环跑到位，中间主词（适合百分比 / 短词）
add('k31', '进度环（一圈环跑到位，中间放数字或短词）', (e, k) => {
  const { ctx, S } = e
  const t = plainOf(k.text)
  const R = Math.min(k.box.h * 0.42, k.box.w * 0.3, S * 0.16)
  const m = /(\d+(?:\.\d+)?)\s*%/.exec(t)
  const target = m ? clamp(parseFloat(m[1] as string) / 100, 0.02, 1) : 0.78
  const kk = easeInOut(prog(k.age, 0.05, 0.9))
  const x = cx(k) - (k.note ? R * 0.9 : 0)
  ring(ctx, x, cy(k), R, R * 0.13, k.over === 'video' ? rgba('#ffffff', 0.25) : rgba(e.pal.ink, 0.1))
  ring(ctx, x, cy(k), R, R * 0.13, acc(e, k), -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * target * kk)
  const fs = Math.min((R * 1.25) / Math.max(1, Array.from(t).length) * 1.6, R * 0.6)
  ctx.globalAlpha = easeOut(prog(k.age, 0.2, 0.3))
  shade(e, k, () => drawLine(ctx, t, x, cy(k), 'center', { size: fs, weight: 700, color: ink(e, k) }))
  ctx.globalAlpha = 1
  if (k.note) {
    // 说明字放在环右边，字号按剩下的宽度缩，不出框
    const x0 = x + R * 1.3
    const room = k.box.x + k.box.w - x0
    const fs2 = Math.min(R * 0.42, (room / Math.max(1, Array.from(k.note).length)) * 0.95)
    ctx.globalAlpha = easeOut(prog(k.age, 0.5, 0.3))
    shade(e, k, () => drawLine(ctx, k.note, x0, cy(k), 'left', { size: fs2, weight: 500, color: sub(e, k) }), 0.6)
    ctx.globalAlpha = 1
  }
})

// k32 首字放大：第一个字超大强调色，后面的字小一号排在右边
add('k32', '首字放大（第一个字超大换强调色，其余小一号排右边）', (e, k) => {
  const { ctx } = e
  const t = Array.from(plainOf(k.text))
  if (t.length < 2) return D[0]?.draw(e, k)
  const big = Math.min(k.box.h * 0.82, e.S * 0.2)
  const rest = t.slice(1).join('')
  let sm = big * 0.36
  const rw = lineWidth(ctx, rest, { size: sm, weight: 700, color: '' })
  const maxR = k.box.w * 0.9 - big * 1.1
  if (rw > maxR) sm *= maxR / rw
  const total = big * 1.05 + Math.max(lineWidth(ctx, rest, { size: sm, weight: 700, color: '' }), k.note ? lineWidth(ctx, k.note, { size: sm * 0.6, weight: 500, color: '' }) : 0)
  const x0 = cx(k) - total / 2
  const kk = easeSoft(prog(k.age, 0, 0.42))
  ctx.save()
  ctx.translate(x0 + big * 0.5, cy(k))
  ctx.scale(kk, kk)
  shade(e, k, () => drawLine(ctx, t[0] as string, 0, 0, 'center', { size: big, weight: 800, fam: 'serif', color: acc(e, k) }))
  ctx.restore()
  ctx.globalAlpha = easeOut(prog(k.age, 0.18, 0.3))
  shade(e, k, () => drawLine(ctx, rest, x0 + big * 1.05, cy(k) - (k.note ? sm * 0.45 : 0), 'left', { size: sm, weight: 700, color: ink(e, k) }))
  if (k.note) shade(e, k, () => drawLine(ctx, k.note, x0 + big * 1.05, cy(k) + sm * 0.75, 'left', { size: sm * 0.6, weight: 500, color: sub(e, k) }), 0.6)
  ctx.globalAlpha = 1
})

export const KW_DESIGNS: readonly KwDesign[] = D
const BY_ID = new Map(D.map((d) => [d.id, d]))
export const kwDesign = (id: string): KwDesign => BY_ID.get(id) ?? (D[0] as KwDesign)

/**
 * 画一个关键词：进场按设计，出场统一（最后 0.3 秒淡掉 + 轻轻上收）；
 * energy > 0 时停着也在动（上下漂、轻微呼吸缩放）。
 */
export function drawKw(e: Env, id: string, k: KwIn): void {
  const { ctx } = e
  const out = prog(k.age, k.life - 0.3, 0.3)
  if (out >= 1) return
  ctx.save()
  ctx.globalAlpha = 1
  const cxx = k.box.x + k.box.w / 2
  const cyy = k.box.y + k.box.h / 2
  const breathe = e.energy > 0.01 ? 1 + Math.sin(k.age * 1.8) * 0.012 * e.energy : 1
  const floatY = e.energy > 0.01 ? Math.sin(k.age * 1.3 + 0.7) * e.S * 0.004 * e.energy : 0
  ctx.translate(cxx, cyy + floatY - easeOut(out) * e.S * 0.02)
  ctx.scale(breathe, breathe)
  ctx.translate(-cxx, -cyy)
  // 设计里会直接设 globalAlpha：出场的整体透明度画在一层离屏上再合（withAlpha）
  withAlpha(e, 1 - easeOut(out), (ee) => kwDesign(id).draw(ee, k))
  ctx.restore()
}
