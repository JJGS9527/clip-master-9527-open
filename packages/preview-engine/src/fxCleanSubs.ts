/**
 * 干净零件库 · 字幕设计（s01–s32）。字都不描边、颜色不艳：压在画面上靠柔和投影 / 半透明底块，压在纸面上直接用墨色。
 * 每种 = 一种排法 + 一种出现方式；字幕文字来自引擎收进来的 __sub（**词** 是重点）。
 */
import {
  bar,
  breakLines,
  circle,
  clamp,
  clamp01,
  coverPict,
  drawLine,
  easeInOut,
  easeOut,
  fillRR,
  fitText,
  font,
  hotOf,
  lerp,
  lineWidth,
  mix,
  plainOf,
  prog,
  readProg,
  rgba,
  rrPath,
  soft,
  withHot,
  type Box,
  type Env,
  type Pict,
  type TextOpt
} from './fxCleanKit'

/**
 * raw：这一句（带 **）；t / d：这一句已经出现多久 / 一共多长；zone：字幕区；
 * over：底下是画面（video，浅色字 + 投影）还是纸面（paper，墨色字）；idx：第几句（序号类用）；
 * backdrop：字幕区底下那块画面（毛玻璃用，可空）
 */
export type SubIn = { raw: string; t: number; d: number; zone: Box; over: 'video' | 'paper'; idx: number; backdrop?: Pict | null; size?: number }
export type SubDesign = { id: string; name: string; draw: (e: Env, s: SubIn) => void }

const LITE = '#f7f5f0'

/** 这一句的进出：k 进场 0..1（0.32 秒），o 出场时的透明度（最后 0.18 秒淡掉） */
const life = (s: SubIn, inSec = 0.32): { k: number; o: number } => ({ k: easeOut(prog(s.t, 0, inSec)), o: 1 - prog(s.t, s.d - 0.18, 0.18) })

type Laid = { lines: string[]; size: number; lh: number; cy: number; o: TextOpt }

/** 排字：按字幕区宽度断成 1–2 行、定字号；cy 是整块的垂直中心 */
function lay(e: Env, s: SubIn, o: Partial<TextOpt> & { scale?: number; maxLines?: number; widthK?: number; cy?: number } = {}): Laid {
  const { ctx, S } = e
  const size0 = (s.size ?? S * 0.05) * (o.scale ?? 1)
  const opt: TextOpt = { size: size0, weight: o.weight ?? 600, fam: o.fam ?? 'sans', color: o.color ?? (s.over === 'video' ? LITE : e.pal.ink), accent: o.accent, spacing: o.spacing }
  const maxW = s.zone.w * (o.widthK ?? 0.92)
  const lines = breakLines(ctx, s.raw, opt, maxW, o.maxLines ?? 2)
  const size = fitText(ctx, lines, opt, maxW)
  const lh = size * 1.34
  return { lines, size, lh, cy: o.cy ?? s.zone.y + s.zone.h / 2, o: { ...opt, size } }
}
const lineY = (L: Laid, i: number): number => L.cy + (i - (L.lines.length - 1) / 2) * L.lh

/** 压在画面上的字加柔和投影，纸面上不加 */
function shade(e: Env, s: SubIn, fn: () => void, strength = 1): void {
  if (s.over === 'video') soft(e.ctx, e.S * 0.014, 0.42 * strength, e.S * 0.002, fn)
  else fn()
}
/** 浅色强调（压在画面上时把强调色提亮一点，不然看不清） */
const acc = (e: Env, s: SubIn, c = e.pal.accent): string => (s.over === 'video' ? mix(c, '#ffffff', 0.18) : c)

const D: SubDesign[] = []
const add = (id: string, name: string, draw: SubDesign['draw']): void => {
  D.push({ id, name, draw })
}

// s01 柔影白字：居中，柔和投影，往上浮 4 像素淡入
add('s01', '柔影居中（默认：浅色字 + 柔和投影，轻轻浮上来）', (e, s) => {
  const { k, o } = life(s)
  const L = lay(e, s, { accent: acc(e, s) })
  e.ctx.globalAlpha = k * o
  shade(e, s, () => L.lines.forEach((l, i) => drawLine(e.ctx, l, e.W / 2, lineY(L, i) + (1 - k) * e.S * 0.012, 'center', L.o)))
  e.ctx.globalAlpha = 1
})

// s02 深灰圆角底条：每行一块半透明深灰底，白字，底块从中间横向展开
add('s02', '深灰圆角底条（半透明深灰底 + 白字，底块横向展开）', (e, s) => {
  const { k, o } = life(s, 0.28)
  const L = lay(e, s, { color: LITE, accent: mix(e.pal.accent, '#ffffff', 0.5), weight: 500 })
  const { ctx, S } = e
  ctx.globalAlpha = o
  L.lines.forEach((l, i) => {
    const w = lineWidth(ctx, l, L.o) + L.size * 0.9
    const y = lineY(L, i)
    const ww = w * lerp(0.86, 1, k)
    fillRR(ctx, { x: e.W / 2 - ww / 2, y: y - L.size * 0.68, w: ww, h: L.size * 1.36 }, S * 0.012, rgba('#1c1c1c', 0.58 * k))
    ctx.globalAlpha = o * prog(s.t, 0.08, 0.2)
    drawLine(ctx, l, e.W / 2, y, 'center', L.o)
    ctx.globalAlpha = o
  })
  ctx.globalAlpha = 1
})

// s03 米白底条：浅色实底 + 墨色字，整条从下面滑上来
add('s03', '米白底条（浅色实底 + 墨色字，整条滑上来）', (e, s) => {
  const { k, o } = life(s)
  const L = lay(e, s, { color: e.pal.ink, accent: e.pal.accent, weight: 600 })
  const { ctx, S } = e
  const w = Math.max(...L.lines.map((l) => lineWidth(ctx, l, L.o))) + L.size * 1.2
  const h = L.lh * L.lines.length + L.size * 0.5
  const dy = (1 - k) * S * 0.03
  ctx.globalAlpha = o * k
  soft(ctx, S * 0.02, 0.12, S * 0.004, () => fillRR(ctx, { x: e.W / 2 - w / 2, y: L.cy - h / 2 + dy, w, h }, S * 0.01, rgba(e.pal.light, 0.94)))
  L.lines.forEach((l, i) => drawLine(ctx, l, e.W / 2, lineY(L, i) + dy, 'center', L.o))
  ctx.globalAlpha = 1
})

// s04 左侧竖条：左对齐，左边一道强调色竖条，字从左擦出
add('s04', '左侧竖条（左对齐 + 一道强调色竖条，字从左边擦出来）', (e, s) => {
  const { k, o } = life(s, 0.36)
  const L = lay(e, s, { accent: acc(e, s), widthK: 0.84 })
  const { ctx, S } = e
  const x0 = s.zone.x + s.zone.w * 0.06
  const h = L.lh * L.lines.length
  ctx.globalAlpha = o
  shade(e, s, () => bar(ctx, x0, L.cy - h / 2, S * 0.007, h * easeOut(prog(s.t, 0, 0.24)), acc(e, s), false), 0.6)
  ctx.save()
  ctx.beginPath()
  ctx.rect(x0, L.cy - h, S * 0.03 + (s.zone.w * 0.9) * k, h * 2)
  ctx.clip()
  shade(e, s, () => L.lines.forEach((l, i) => drawLine(ctx, l, x0 + S * 0.03, lineY(L, i), 'left', L.o)))
  ctx.restore()
  ctx.globalAlpha = 1
})

// s05 双色：前半句浅色、后半句强调色（按标点 / 字数一半断）
add('s05', '前后双色（前半句本色、后半句换强调色）', (e, s) => {
  const { k, o } = life(s)
  const p = plainOf(s.raw)
  const cut = (() => {
    const m = /[，,：:]/.exec(p)
    return m && m.index > 1 && m.index < p.length - 2 ? m.index + 1 : Math.ceil(p.length / 2)
  })()
  const raw = `${p.slice(0, cut)}**${p.slice(cut)}**`
  const L = lay(e, { ...s, raw }, { accent: acc(e, s, e.pal.accent2), weight: 600 })
  e.ctx.globalAlpha = k * o
  shade(e, s, () => L.lines.forEach((l, i) => drawLine(e.ctx, l, e.W / 2, lineY(L, i), 'center', L.o)))
  e.ctx.globalAlpha = 1
})

// s06 宋体 + 上方短横：宋体，句子上方一道短实心横条，横条先出、字后出
add('s06', '宋体短横（思源宋体，上方一道短横条先拉开）', (e, s) => {
  const { o } = life(s)
  const L = lay(e, s, { fam: 'serif', weight: 600, accent: acc(e, s) })
  const { ctx, S } = e
  const top = L.cy - (L.lh * L.lines.length) / 2 - S * 0.022
  const bw = S * 0.07 * easeOut(prog(s.t, 0, 0.25))
  ctx.globalAlpha = o
  shade(e, s, () => bar(ctx, e.W / 2 - bw / 2, top, bw, S * 0.005, acc(e, s)), 0.5)
  ctx.globalAlpha = o * easeOut(prog(s.t, 0.12, 0.28))
  shade(e, s, () => L.lines.forEach((l, i) => drawLine(ctx, l, e.W / 2, lineY(L, i), 'center', L.o)))
  ctx.globalAlpha = 1
})

// s07 英文角标：上面一行字距拉开的小号英文（NOTE / POINT / TIP 轮换），下面中文
add('s07', '英文角标（上面一行拉开字距的小英文，下面中文）', (e, s) => {
  const { k, o } = life(s)
  const L = lay(e, s, { accent: acc(e, s), cy: s.zone.y + s.zone.h * 0.58 })
  const { ctx } = e
  const tags = ['NOTE', 'POINT', 'TIP', 'KEY', 'IDEA']
  const tag = tags[s.idx % tags.length] as string
  const top = L.cy - (L.lh * L.lines.length) / 2 - L.size * 0.55
  ctx.globalAlpha = o * k
  shade(e, s, () => drawLine(ctx, `— ${tag}`, e.W / 2, top, 'center', { size: L.size * 0.42, weight: 600, fam: 'sans', color: acc(e, s), spacing: lerp(2.2, 1.7, k) }), 0.5)
  shade(e, s, () => L.lines.forEach((l, i) => drawLine(ctx, l, e.W / 2, lineY(L, i), 'center', L.o)))
  ctx.globalAlpha = 1
})

// s08 读到哪深到哪：整句先浅着，按阅读进度一个字一个字变实
add('s08', '读到哪实到哪（整句先半透明，读到的字变实）', (e, s) => {
  const { k, o } = life(s, 0.2)
  const L = lay(e, s, { accent: acc(e, s) })
  const r = readProg(s.t, s.d)
  const n = plainOf(s.raw).length
  let seen = 0
  e.ctx.globalAlpha = k * o
  shade(e, s, () =>
    L.lines.forEach((l, i) => {
      const base = seen
      drawLine(e.ctx, l, e.W / 2, lineY(L, i), 'center', L.o, (j) => ({ a: 0.38 + 0.62 * clamp01(r * n - (base + j)) }))
      seen += plainOf(l).length
    })
  )
  e.ctx.globalAlpha = 1
})

// s09 打字机：一个字一个字打出来（不画句尾光标：闪烁的方块像没打完的输入框，用户反馈）
add('s09', '打字机（逐字打出）', (e, s) => {
  const { o } = life(s)
  const L = lay(e, s, { fam: 'sans', weight: 500, accent: acc(e, s) })
  const { ctx } = e
  const n = plainOf(s.raw).length
  const shown = Math.min(n, (s.t / Math.max(0.3, Math.min(s.d * 0.6, n * 0.06))) * n)
  let seen = 0
  ctx.globalAlpha = o
  shade(e, s, () =>
    L.lines.forEach((l, i) => {
      const base = seen
      drawLine(ctx, l, e.W / 2, lineY(L, i), 'center', L.o, (j) => ({ a: shown - (base + j) >= 0.5 ? 1 : 0 }))
      seen += plainOf(l).length
    })
  )
  ctx.globalAlpha = 1
})

// s10 按词淡入：两字一组依次淡入、往上收一点
add('s10', '按词淡入（两个字一组依次浮现）', (e, s) => {
  const { o } = life(s)
  const L = lay(e, s, { accent: acc(e, s) })
  let seen = 0
  e.ctx.globalAlpha = o
  shade(e, s, () =>
    L.lines.forEach((l, i) => {
      const base = seen
      drawLine(e.ctx, l, e.W / 2, lineY(L, i), 'center', L.o, (j) => {
        const g = Math.floor((base + j) / 2)
        const kk = easeOut(prog(s.t, g * 0.07, 0.22))
        return { a: kk, dy: (1 - kk) * L.size * 0.25 }
      })
      seen += plainOf(l).length
    })
  )
  e.ctx.globalAlpha = 1
})

// s11 逐字升起：每个字从下面升上来（错开 0.025 秒）
add('s11', '逐字升起（每个字依次从下面升上来）', (e, s) => {
  const { o } = life(s)
  const L = lay(e, s, { accent: acc(e, s) })
  let seen = 0
  e.ctx.globalAlpha = o
  shade(e, s, () =>
    L.lines.forEach((l, i) => {
      const base = seen
      e.ctx.save()
      e.ctx.beginPath()
      e.ctx.rect(0, lineY(L, i) - L.lh * 0.62, e.W, L.lh * 1.24)
      e.ctx.clip()
      drawLine(e.ctx, l, e.W / 2, lineY(L, i), 'center', L.o, (j) => {
        const kk = easeOut(prog(s.t, (base + j) * 0.025, 0.3))
        return { a: kk, dy: (1 - kk) * L.lh * 0.7 }
      })
      e.ctx.restore()
      seen += plainOf(l).length
    })
  )
  e.ctx.globalAlpha = 1
})

// s12 模糊聚焦：整句从虚到实
add('s12', '虚实聚焦（整句从模糊到清晰）', (e, s) => {
  const { o } = life(s)
  const k = easeOut(prog(s.t, 0, 0.4))
  const L = lay(e, s, { accent: acc(e, s) })
  e.ctx.save()
  e.ctx.globalAlpha = o * (0.2 + 0.8 * k)
  if (k < 0.99) e.ctx.filter = `blur(${((1 - k) * e.S * 0.008).toFixed(1)}px)`
  shade(e, s, () => L.lines.forEach((l, i) => drawLine(e.ctx, l, e.W / 2, lineY(L, i), 'center', L.o)))
  e.ctx.restore()
})

// s13 遮罩擦出：一道竖直的边从左往右把字露出来
add('s13', '横向擦出（从左往右露出来）', (e, s) => {
  const { o } = life(s)
  const k = easeInOut(prog(s.t, 0, 0.42))
  const L = lay(e, s, { accent: acc(e, s) })
  const w = Math.max(...L.lines.map((l) => lineWidth(e.ctx, l, L.o)))
  e.ctx.save()
  e.ctx.globalAlpha = o
  e.ctx.beginPath()
  e.ctx.rect(e.W / 2 - w / 2 - L.size, 0, (w + L.size * 2) * k, e.H)
  e.ctx.clip()
  shade(e, s, () => L.lines.forEach((l, i) => drawLine(e.ctx, l, e.W / 2, lineY(L, i), 'center', L.o)))
  e.ctx.restore()
})

// s14 上小下大：拆两行，上面小一号的次要色，下面大一号（重点在后半句时最好看）
add('s14', '上小下大（拆两行：上一行小而淡，下一行大）', (e, s) => {
  const { k, o } = life(s)
  const p = plainOf(s.raw)
  if (p.length < 6) return D[0]?.draw(e, s)
  const cut = Math.floor(p.length * 0.42)
  const { ctx, S } = e
  const big = Math.min((s.size ?? S * 0.05) * 1.22, (s.zone.w * 0.9) / Math.max(1, p.length - cut) / 1.02)
  const small = big * 0.58
  const col = s.over === 'video' ? LITE : e.pal.ink
  const cy = s.zone.y + s.zone.h / 2
  ctx.globalAlpha = o
  shade(e, s, () => {
    ctx.globalAlpha = o * k
    drawLine(ctx, p.slice(0, cut), e.W / 2, cy - big * 0.62, 'center', { size: small, weight: 500, color: s.over === 'video' ? rgba(LITE, 0.85) : e.pal.soft })
    ctx.globalAlpha = o * easeOut(prog(s.t, 0.1, 0.3))
    drawLine(ctx, p.slice(cut), e.W / 2, cy + small * 0.55 + (1 - easeOut(prog(s.t, 0.1, 0.3))) * S * 0.015, 'center', { size: big, weight: 700, color: col })
  })
  ctx.globalAlpha = 1
})

// s15 每行一块底：左对齐的行，每行一块浅色实底，一行一行滑进来
add('s15', '逐行色块（左对齐，每行一块浅底，一行行滑进来）', (e, s) => {
  const { o } = life(s)
  const L = lay(e, s, { color: e.pal.ink, accent: e.pal.accent, widthK: 0.82, weight: 600 })
  const { ctx, S } = e
  const x0 = s.zone.x + s.zone.w * 0.07
  ctx.globalAlpha = o
  L.lines.forEach((l, i) => {
    const kk = easeOut(prog(s.t, i * 0.09, 0.32))
    const w = lineWidth(ctx, l, L.o) + L.size * 0.8
    const y = lineY(L, i)
    ctx.save()
    ctx.beginPath()
    ctx.rect(x0, y - L.lh, w * kk + 1, L.lh * 2)
    ctx.clip()
    fillRR(ctx, { x: x0, y: y - L.size * 0.64, w, h: L.size * 1.28 }, S * 0.004, rgba(e.pal.light, 0.95))
    drawLine(ctx, l, x0 + L.size * 0.4, y, 'left', L.o)
    ctx.restore()
  })
  ctx.globalAlpha = 1
})

// s16 荧光笔：重点词（没标就自动挑）读到时底下扫过一块低饱和色块
add('s16', '马克笔底色（读到重点词时底下扫过一块淡色块）', (e, s) => {
  const { k, o } = life(s)
  const raw = withHot(s.raw)
  const L = lay(e, { ...s, raw }, { color: s.over === 'video' ? LITE : e.pal.ink, accent: s.over === 'video' ? LITE : e.pal.ink })
  const { ctx } = e
  const hot = hotOf(raw)
  const p = plainOf(raw)
  const at = hot ? p.indexOf(hot) / Math.max(1, p.length) : 1
  const sweep = easeInOut(prog(readProg(s.t, s.d), at * 0.8, 0.18))
  ctx.globalAlpha = k * o
  L.lines.forEach((l, i) => {
    if (!l.includes('**')) return
    const y = lineY(L, i)
    const total = lineWidth(ctx, l, L.o)
    const pre = l.slice(0, l.indexOf('**'))
    const word = /\*\*(.+?)\*\*/.exec(l)?.[1] ?? ''
    const x = e.W / 2 - total / 2 + lineWidth(ctx, pre, L.o)
    const ww = lineWidth(ctx, word, L.o)
    fillRR(ctx, { x: x - L.size * 0.08, y: y - L.size * 0.08, w: (ww + L.size * 0.16) * sweep, h: L.size * 0.62 }, L.size * 0.08, rgba(e.pal.accent, s.over === 'video' ? 0.62 : 0.32))
  })
  shade(e, s, () => L.lines.forEach((l, i) => drawLine(ctx, l, e.W / 2, lineY(L, i), 'center', L.o)), 0.8)
  ctx.globalAlpha = 1
})

// s17 进度短条：字下面一道细条，跟着读的进度伸长
add('s17', '进度细条（字下面一道细条跟着读的进度伸长）', (e, s) => {
  const { k, o } = life(s)
  const L = lay(e, s, { accent: acc(e, s) })
  const { ctx, S } = e
  const w = Math.max(...L.lines.map((l) => lineWidth(ctx, l, L.o)))
  const y = L.cy + (L.lh * L.lines.length) / 2 + S * 0.006
  ctx.globalAlpha = o * k
  shade(e, s, () => L.lines.forEach((l, i) => drawLine(ctx, l, e.W / 2, lineY(L, i), 'center', L.o)))
  shade(e, s, () => {
    bar(ctx, e.W / 2 - w / 2, y, w, S * 0.004, s.over === 'video' ? rgba(LITE, 0.3) : rgba(e.pal.ink, 0.12))
    bar(ctx, e.W / 2 - w / 2, y, w * readProg(s.t, s.d), S * 0.004, acc(e, s))
  }, 0.4)
  ctx.globalAlpha = 1
})

// s18 引号：左上一个大号实心引号（宋体），字用宋体
add('s18', '引号宋体（左上一个淡色大引号，正文宋体）', (e, s) => {
  const { k, o } = life(s)
  const L = lay(e, s, { fam: 'serif', weight: 600, accent: acc(e, s), widthK: 0.82 })
  const { ctx } = e
  const w = Math.max(...L.lines.map((l) => lineWidth(ctx, l, L.o)))
  const top = L.cy - (L.lh * L.lines.length) / 2
  ctx.globalAlpha = o * k
  font(ctx, L.size * 2.2, 700, 'serif')
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = s.over === 'video' ? rgba(LITE, 0.55) : rgba(e.pal.accent, 0.5)
  ctx.fillText('“', e.W / 2 - w / 2 - L.size * 0.35, top + L.size * 0.35)
  shade(e, s, () => L.lines.forEach((l, i) => drawLine(ctx, l, e.W / 2, lineY(L, i) + (1 - k) * L.size * 0.2, 'center', L.o)))
  ctx.globalAlpha = 1
})

// s19 时间码：左边一个等宽小时间码（这句在片子里的秒数），右边正文，左对齐
add('s19', '时间码（等宽小字时间码 + 左对齐正文）', (e, s) => {
  const { k, o } = life(s)
  const L = lay(e, s, { accent: acc(e, s), widthK: 0.74, weight: 500 })
  const { ctx } = e
  const sec = Math.max(0, e.t - s.t)
  const code = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`
  const x0 = s.zone.x + s.zone.w * 0.06
  ctx.globalAlpha = o * k
  shade(e, s, () => {
    drawLine(ctx, code, x0, lineY(L, 0), 'left', { size: L.size * 0.5, weight: 500, fam: 'mono', color: acc(e, s) })
    L.lines.forEach((l, i) => drawLine(ctx, l, x0 + L.size * 2.1, lineY(L, i), 'left', L.o))
  })
  ctx.globalAlpha = 1
})

// s20 词胶囊：按三四个字一段，每段一个浅色圆角胶囊，依次冒出来
add('s20', '分段胶囊（三四个字一段，各在一个浅色胶囊里依次出现）', (e, s) => {
  const { o } = life(s)
  const { ctx, S } = e
  const p = plainOf(s.raw)
  const n = clamp(Math.ceil(p.length / 4), 1, 4)
  const per = Math.ceil(p.length / n)
  const segs = Array.from({ length: n }, (_, i) => p.slice(i * per, (i + 1) * per)).filter(Boolean)
  let size = (s.size ?? S * 0.05) * 0.86
  const pad = size * 0.5
  const widths = (): number[] => segs.map((g) => lineWidth(ctx, g, { size, weight: 600, color: '' }) + pad * 2)
  let ws = widths()
  const gap = S * 0.012
  const total = (): number => ws.reduce((a, b) => a + b, 0) + gap * (ws.length - 1)
  if (total() > s.zone.w * 0.94) {
    size *= (s.zone.w * 0.94) / total()
    ws = widths()
  }
  let x = e.W / 2 - total() / 2
  const cy = s.zone.y + s.zone.h / 2
  ctx.globalAlpha = o
  segs.forEach((g, i) => {
    const kk = easeOut(prog(s.t, i * 0.12, 0.28))
    const w = ws[i] ?? 0
    ctx.save()
    ctx.translate(x + w / 2, cy)
    ctx.scale(lerp(0.9, 1, kk), lerp(0.9, 1, kk))
    ctx.globalAlpha = o * kk
    soft(ctx, S * 0.012, 0.12, S * 0.003, () => fillRR(ctx, { x: -w / 2, y: -size * 0.78, w, h: size * 1.56 }, size * 0.78, i === n - 1 ? rgba(e.pal.accent, 0.95) : rgba(e.pal.light, 0.95)))
    drawLine(ctx, g, 0, 0, 'center', { size, weight: 600, color: i === n - 1 ? '#ffffff' : e.pal.ink })
    ctx.restore()
    x += w + gap
  })
  ctx.globalAlpha = 1
})

// s21 毛玻璃：字底下一块模糊过的画面 + 一层白雾
add('s21', '毛玻璃底（底下那块画面磨砂 + 一层白雾，深色字）', (e, s) => {
  const { k, o } = life(s)
  const L = lay(e, s, { color: e.pal.ink, accent: e.pal.accent, weight: 600 })
  const { ctx, S } = e
  const w = Math.max(...L.lines.map((l) => lineWidth(ctx, l, L.o))) + L.size * 1.4
  const h = L.lh * L.lines.length + L.size * 0.6
  const b = { x: e.W / 2 - w / 2, y: L.cy - h / 2, w, h }
  ctx.globalAlpha = o * k
  soft(ctx, S * 0.03, 0.14, S * 0.006, () => fillRR(ctx, b, S * 0.018, rgba('#ffffff', 0.3)))
  if (s.backdrop) {
    ctx.save()
    rrPath(ctx, b.x, b.y, b.w, b.h, S * 0.018)
    ctx.clip()
    coverPict(ctx, s.backdrop, { x: 0, y: 0, w: e.W, h: e.H })
    ctx.restore()
  }
  fillRR(ctx, b, S * 0.018, rgba('#ffffff', 0.62))
  L.lines.forEach((l, i) => drawLine(ctx, l, e.W / 2, lineY(L, i), 'center', L.o))
  ctx.globalAlpha = 1
})

// s22 竖排：画面右侧一列竖排宋体（字多就排两列），从上往下逐字出现
add('s22', '竖排右侧（右边一列竖排宋体，从上往下出现）', (e, s) => {
  const { o } = life(s)
  const { ctx, S, W, H } = e
  const p = plainOf(s.raw)
  const size = Math.min((s.size ?? S * 0.05) * 0.9, (H * 0.5) / Math.max(1, Math.min(p.length, 12)))
  const per = Math.min(12, Math.max(1, Math.ceil(p.length / (p.length > 12 ? 2 : 1))))
  const x0 = W - S * 0.08
  const y0 = H * (e.land ? 0.18 : 0.24)
  ctx.globalAlpha = o
  shade(e, s, () => {
    font(ctx, size, 600, 'serif')
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    Array.from(p).forEach((ch, i) => {
      const c = Math.floor(i / per)
      const r = i % per
      const kk = easeOut(prog(s.t, i * 0.03, 0.22))
      ctx.globalAlpha = o * kk
      ctx.fillStyle = s.over === 'video' ? LITE : e.pal.ink
      ctx.fillText(ch, x0 - c * size * 1.35, y0 + r * size * 1.12 + (1 - kk) * size * 0.3)
    })
  })
  ctx.globalAlpha = 1
})

// s23 底部条带：整宽一条半透明深色带，字从右滑到中间停住
add('s23', '整宽条带（底部整宽一条暗带，字从右边滑到中间）', (e, s) => {
  const { k, o } = life(s, 0.4)
  const L = lay(e, s, { color: LITE, accent: mix(e.pal.accent, '#ffffff', 0.5), weight: 500, maxLines: 1, widthK: 0.9 })
  const { ctx } = e
  const h = L.size * 1.9
  ctx.globalAlpha = o
  ctx.fillStyle = rgba('#141414', 0.5 * easeOut(prog(s.t, 0, 0.2)))
  ctx.fillRect(0, L.cy - h / 2, e.W, h)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, L.cy - h / 2, e.W, h)
  ctx.clip()
  drawLine(ctx, L.lines[0] ?? '', e.W / 2 + (1 - k) * e.W * 0.35, L.cy, 'center', { ...L.o, alpha: k })
  ctx.restore()
  ctx.globalAlpha = 1
})

// s24 新闻双层：左上一块强调色小标签（第几点），右边一条浅色长条放字
add('s24', '标签 + 长条（左边强调色小标签写第几句，右边浅色长条放字）', (e, s) => {
  const { k, o } = life(s)
  const L = lay(e, s, { color: e.pal.ink, accent: e.pal.accent, widthK: 0.72, maxLines: 1, weight: 600 })
  const { ctx, S } = e
  const tagW = L.size * 2.4
  const w = lineWidth(ctx, L.lines[0] ?? '', L.o) + L.size * 1.0
  const total = tagW + w
  const x0 = e.W / 2 - total / 2
  const h = L.size * 1.5
  const y = L.cy - h / 2
  ctx.globalAlpha = o
  ctx.save()
  ctx.beginPath()
  ctx.rect(x0, y - h, total * easeOut(k) + 1, h * 3)
  ctx.clip()
  soft(ctx, S * 0.016, 0.14, S * 0.004, () => {
    fillRR(ctx, { x: x0, y, w: tagW + S * 0.02, h }, S * 0.006, e.pal.accent)
    fillRR(ctx, { x: x0 + tagW, y, w, h }, S * 0.006, rgba(e.pal.light, 0.96))
  })
  drawLine(ctx, String(s.idx + 1).padStart(2, '0'), x0 + tagW / 2, L.cy, 'center', { size: L.size * 0.8, weight: 700, fam: 'mono', color: '#ffffff' })
  drawLine(ctx, L.lines[0] ?? '', x0 + tagW + L.size * 0.5, L.cy, 'left', L.o)
  ctx.restore()
  ctx.globalAlpha = 1
})

// s25 中屏大字：短句放在画面中下部，大一号，粗一点，轻轻放大到位
add('s25', '中屏大字（大一号放在画面中下部，轻轻放大到位）', (e, s) => {
  const { k, o } = life(s)
  const L = lay(e, s, { scale: 1.35, weight: 700, accent: acc(e, s), cy: e.H * (e.land ? 0.68 : 0.64) })
  const { ctx } = e
  ctx.save()
  ctx.globalAlpha = o * k
  ctx.translate(e.W / 2, L.cy)
  ctx.scale(lerp(0.95, 1, k), lerp(0.95, 1, k))
  ctx.translate(-e.W / 2, -L.cy)
  shade(e, s, () => L.lines.forEach((l, i) => drawLine(ctx, l, e.W / 2, lineY(L, i), 'center', L.o)), 1.2)
  ctx.restore()
})

// s26 圆点起句：左对齐，句首一个强调色小圆点
add('s26', '圆点起句（左对齐，句首一个强调色小圆点）', (e, s) => {
  const { k, o } = life(s)
  const L = lay(e, s, { accent: acc(e, s), widthK: 0.82 })
  const { ctx } = e
  const x0 = s.zone.x + s.zone.w * 0.08
  ctx.globalAlpha = o
  shade(e, s, () => circle(ctx, x0, lineY(L, 0), L.size * 0.16 * easeOut(prog(s.t, 0, 0.2)), acc(e, s)), 0.5)
  ctx.globalAlpha = o * k
  shade(e, s, () => L.lines.forEach((l, i) => drawLine(ctx, l, x0 + L.size * 0.55 + (1 - k) * L.size * 0.4, lineY(L, i), 'left', L.o)))
  ctx.globalAlpha = 1
})

// s27 序号：左边一个大号等宽序号（01 02 …），右边正文
add('s27', '大序号（左边一个淡色等宽序号 01 02…，右边正文）', (e, s) => {
  const { k, o } = life(s)
  const L = lay(e, s, { accent: acc(e, s), widthK: 0.7 })
  const { ctx } = e
  const no = String(s.idx + 1).padStart(2, '0')
  const nw = lineWidth(ctx, no, { size: L.size * 1.5, weight: 600, fam: 'mono', color: '' })
  const tw = Math.max(...L.lines.map((l) => lineWidth(ctx, l, L.o)))
  const x0 = e.W / 2 - (nw + L.size * 0.5 + tw) / 2
  ctx.globalAlpha = o * k
  shade(e, s, () => {
    drawLine(ctx, no, x0, L.cy, 'left', { size: L.size * 1.5, weight: 600, fam: 'mono', color: s.over === 'video' ? rgba(LITE, 0.6) : rgba(e.pal.accent, 0.75) })
    L.lines.forEach((l, i) => drawLine(ctx, l, x0 + nw + L.size * 0.5, lineY(L, i), 'left', L.o))
  })
  ctx.globalAlpha = 1
})

// s28 字距收拢：进场时字距从宽收到正常
add('s28', '字距收拢（进场时字距从宽收到正常）', (e, s) => {
  const { o } = life(s)
  const k = easeOut(prog(s.t, 0, 0.5))
  const L = lay(e, s, { accent: acc(e, s), spacing: lerp(1.35, 1, k), widthK: 0.9 })
  e.ctx.globalAlpha = o * (0.3 + 0.7 * k)
  shade(e, s, () => L.lines.forEach((l, i) => drawLine(e.ctx, l, e.W / 2, lineY(L, i), 'center', L.o)))
  e.ctx.globalAlpha = 1
})

// s29 柔缩放：整句从 0.92 放大到 1
add('s29', '柔和放大（整句从略小放大到位）', (e, s) => {
  const { o } = life(s)
  const k = easeOut(prog(s.t, 0, 0.36))
  const L = lay(e, s, { accent: acc(e, s) })
  const { ctx } = e
  ctx.save()
  ctx.globalAlpha = o * k
  ctx.translate(e.W / 2, L.cy)
  ctx.scale(lerp(0.9, 1, k), lerp(0.9, 1, k))
  ctx.translate(-e.W / 2, -L.cy)
  shade(e, s, () => L.lines.forEach((l, i) => drawLine(ctx, l, e.W / 2, lineY(L, i), 'center', L.o)))
  ctx.restore()
})

// s30 渐变字：字的填色从上到下两种低饱和色渐变
add('s30', '渐变字色（上下两种淡色渐变填色）', (e, s) => {
  const { k, o } = life(s)
  const L = lay(e, s, { weight: 700 })
  const { ctx } = e
  const top = L.cy - (L.lh * L.lines.length) / 2
  const g = ctx.createLinearGradient(0, top, 0, top + L.lh * L.lines.length)
  const a = s.over === 'video' ? '#ffffff' : e.pal.ink
  g.addColorStop(0, a)
  g.addColorStop(1, s.over === 'video' ? mix(e.pal.accent, '#ffffff', 0.55) : e.pal.accent)
  ctx.globalAlpha = o * k
  shade(e, s, () => L.lines.forEach((l, i) => drawLine(ctx, l, e.W / 2, lineY(L, i) + (1 - k) * L.size * 0.2, 'center', { ...L.o, color: g as unknown as string })))
  ctx.globalAlpha = 1
})

// s31 楷体浅底：霞鹜文楷，浅色圆角底，温柔一点
add('s31', '楷体浅底（霞鹜文楷 + 浅色圆角底，温和）', (e, s) => {
  const { k, o } = life(s)
  const L = lay(e, s, { fam: 'kai', weight: 500, color: e.pal.ink, accent: e.pal.accent })
  const { ctx, S } = e
  const w = Math.max(...L.lines.map((l) => lineWidth(ctx, l, L.o))) + L.size * 1.1
  const h = L.lh * L.lines.length + L.size * 0.4
  ctx.globalAlpha = o * k
  soft(ctx, S * 0.02, 0.1, S * 0.004, () => fillRR(ctx, { x: e.W / 2 - w / 2, y: L.cy - h / 2, w, h }, h * 0.3, rgba(e.pal.light, 0.9)))
  L.lines.forEach((l, i) => drawLine(ctx, l, e.W / 2, lineY(L, i), 'center', L.o))
  ctx.globalAlpha = 1
})

// s32 上下细条：字的上下各一道实心细条，从中间往两边拉开
add('s32', '上下细条（字的上下各一道细条从中间拉开）', (e, s) => {
  const { o } = life(s)
  const L = lay(e, s, { accent: acc(e, s), weight: 500 })
  const { ctx, S } = e
  const w = Math.max(...L.lines.map((l) => lineWidth(ctx, l, L.o))) + L.size * 1.2
  const h = L.lh * L.lines.length + L.size * 0.5
  const kk = easeOut(prog(s.t, 0, 0.32))
  const c = s.over === 'video' ? rgba(LITE, 0.75) : rgba(e.pal.ink, 0.55)
  ctx.globalAlpha = o
  shade(e, s, () => {
    bar(ctx, e.W / 2 - (w * kk) / 2, L.cy - h / 2, w * kk, S * 0.003, c, false)
    bar(ctx, e.W / 2 - (w * kk) / 2, L.cy + h / 2, w * kk, S * 0.003, c, false)
  }, 0.4)
  ctx.globalAlpha = o * easeOut(prog(s.t, 0.12, 0.25))
  shade(e, s, () => L.lines.forEach((l, i) => drawLine(ctx, l, e.W / 2, lineY(L, i), 'center', L.o)))
  ctx.globalAlpha = 1
})

export const SUB_DESIGNS: readonly SubDesign[] = D
const BY_ID = new Map(D.map((d) => [d.id, d]))
export const subDesign = (id: string): SubDesign => BY_ID.get(id) ?? (D[0] as SubDesign)

/** 一直在动（energy）：停着的字幕也轻轻呼吸（律动图文用），在 draw 外面包一层 */
export function drawSub(e: Env, id: string, s: SubIn): void {
  if (!s.raw.trim()) return
  const { ctx } = e
  ctx.save()
  if (e.energy > 0.01) {
    const amp = e.energy * e.S * 0.003
    ctx.translate(0, Math.sin(e.t * 2.1) * amp)
  }
  subDesign(id).draw(e, s)
  ctx.restore()
}
