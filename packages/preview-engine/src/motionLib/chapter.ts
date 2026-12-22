/**
 * 元件 · 章节（chp-）：分段 / 章节 / 步骤 / 第 N 部分的标识——有整屏的章节卡，也有角落常驻的小章节标、进度条。
 * 编号统一用 num 参数（写阿拉伯数字，需要时自动换成中文 / 罗马数字），text 是章节名，text2 是副标题。
 * 每个是独立设计；文字有暗底 / 暗晕 / 描边投影，竖屏单独排版。参数名避开外层通用控制。
 */
import type { MotionAssetDef } from '../motion'
import {
  E,
  HALO,
  P,
  arcText,
  blink,
  clamp,
  clipRect,
  dot,
  fillRR,
  glass,
  hash,
  lerp,
  lin,
  measure,
  mixColor,
  motion,
  onColor,
  paper,
  para,
  photo,
  polyline,
  radial,
  rgba,
  shade,
  sheen,
  shineFill,
  spring,
  star,
  strokeRR,
  text,
  typed,
  zone,
  type C,
  type M
} from './kit'

const INK = '#12141A'

const ypos = (def = 0): ReturnType<typeof P.num> => P.num('ypos', '垂直位置（0 = 自动）', def, 0, 0.92, 0.01)

/** 章节卡的中心高度：默认横屏 0.47、竖屏 0.4 */
function CY(m: M, land = 0.47, port = 0.4): number {
  const v = m.n('ypos', 0)
  return m.h * (v > 0.05 ? clamp(v, 0.08, 0.92) : m.P ? port : land)
}

const CN = '零一二三四五六七八九'
/** 1..99 → 一 / 十二 / 二十；非数字原样返回 */
function cnNum(s: string): string {
  const n = Number(s)
  if (!Number.isInteger(n) || n < 0 || n > 99) return s
  if (n < 10) return CN[n]
  const t = Math.floor(n / 10)
  const o = n % 10
  return `${t > 1 ? CN[t] : ''}十${o ? CN[o] : ''}`
}

/** 1..39 → I / IV / XII …；非数字原样返回 */
function roman(s: string): string {
  const n = Number(s)
  if (!Number.isInteger(n) || n <= 0 || n > 39) return s
  const X = 'X'.repeat(Math.floor(n / 10))
  const r = n % 10
  const tbl = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX']
  return X + tbl[r]
}

const pad2 = (s: string): string => (/^\d$/.test(s) ? `0${s}` : s)

/** 画面中间一团柔和的暗晕，让章节字压在亮画面上也清楚 */
function shadeBehind(c: C, x: number, y: number, rw: number, rh: number, a: number): void {
  if (a <= 0) return
  c.save()
  c.translate(x, y)
  c.scale(1, rh / rw)
  c.fillStyle = radial(c, 0, 0, 0, rw, [rgba('#000000', 0.55 * a), rgba('#000000', 0.3 * a), rgba('#000000', 0)])
  c.fillRect(-rw, -rw, rw * 2, rw * 2)
  c.restore()
}

const CHAPTER_A: MotionAssetDef[] = [
  motion({
    id: 'chp-big-number',
    name: '巨型编号章节',
    cat: 'chapter',
    sec: 4,
    build: 1.5,
    note: '一个巨大的空心描边编号（01 / 02…）缩放着落定，接着强调色从下往上把数字灌满；章节名用粗白字压在数字下半部分、从遮罩里升起，上方一行小字「CHAPTER」，两侧细线展开。知识口播分段、教程「第几部分」、榜单、系列视频',
    params: [P.text('num', '编号', '1'), P.text('text', '章节名', '为什么你总是存不下钱'), P.text('label', '小标', 'CHAPTER'), P.accent('#FACC15'), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FACC15')
      const y = CY(m)
      const num = pad2(m.s('num', '1'))
      const title = m.s('text')
      const label = m.s('label')
      const ns = m.P ? u * 40 : u * 34
      const ts = m.P ? u * 7.4 : u * 6.4
      const ka = m.k(0, 0.6, E.out3)
      if (ka <= 0) return
      shadeBehind(c, z.cx, y, Math.max(z.W * 0.42, ns), ns * 0.8, ka)
      const nw = measure(c, num, { size: ns, weight: 900, fam: 'num' })
      const s = lerp(1.25, 1, ka)
      const ny = y - ns * 0.12
      c.save()
      c.translate(z.cx, ny)
      c.scale(s, s)
      text(c, num, 0, 0, { size: ns, weight: 900, fam: 'num', color: 'rgba(0,0,0,0)', stroke: rgba(acc, ka), sw: Math.max(2, ns * 0.012) })
      // 灌满：按高度裁切画实心
      const kf = m.k(0.5, 0.9, E.io3)
      if (kf > 0) {
        const top = ns * 0.42 - ns * 0.9 * kf
        clipRect(c, -nw, top, nw * 2, ns)
        text(c, num, 0, 0, { size: ns, weight: 900, fam: 'num', color: lin(c, 0, -ns * 0.4, 0, ns * 0.4, [mixColor(acc, '#FFFFFF', 0.3), acc, shade(acc, -0.25)]) })
        c.restore()
      }
      c.restore()
      // 小标 + 细线
      const kl = m.k(0.3, 0.7, E.out3)
      const ly = ny - ns * 0.5 - ts * 0.45
      if (label && kl > 0) {
        const lw = measure(c, label, { size: ts * 0.36, weight: 800, fam: 'en', ls: ts * 0.14 })
        text(c, label, z.cx, ly, { size: ts * 0.36, weight: 800, fam: 'en', ls: ts * 0.14, color: '#FFFFFF', a: kl, shadow: HALO, blur: u })
        const len = ts * 2.2 * kl
        const t = Math.max(1, u * 0.15)
        fillRR(c, z.cx - lw / 2 - ts * 0.4 - len, ly - t / 2, len, t, 0, rgba('#FFFFFF', 0.7))
        fillRR(c, z.cx + lw / 2 + ts * 0.4, ly - t / 2, len, t, 0, rgba('#FFFFFF', 0.7))
      }
      // 章节名
      const kt = m.k(0.8, 0.6, E.out4)
      if (title && kt > 0) {
        const ty = ny + ns * 0.3
        clipRect(c, z.L, ty - ts * 0.8, z.W, ts * 1.6)
        text(c, title, z.cx, ty + (1 - kt) * ts * 1.4, { size: ts, weight: 900, color: '#FFFFFF', maxW: z.W, stroke: 'rgba(0,0,0,0.55)', sw: ts * 0.12, shadow: 'rgba(0,0,0,0.5)', blur: u * 1.4 })
        c.restore()
      }
    }
  }),

  motion({
    id: 'chp-book-chapter',
    name: '书页章节卡',
    cat: 'chapter',
    sec: 4.5,
    build: 1.6,
    note: '像翻开一本书的新章节：一张米白书页卡片从左边沿翻开展平，页面上方「第 一 章」宽字距楷体，菱形花饰和细线分隔，正中是衬线大字章节名，下方一句斜体引言；页角垂下一条会轻轻摆动的红色书签丝带。读书分享、故事讲述、历史 / 人物传记、有声书、文学类口播',
    params: [P.text('num', '章节号', '1'), P.text('text', '章节名', '少年与海'), P.text('text2', '引言', '“所有的出发，都始于一次不安。”'), P.color('paperc', '纸色', '#F7F1E3'), P.accent('#B91C1C'), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const pc = m.col('paperc', '#F7F1E3')
      const acc = m.col('accent', '#B91C1C')
      const y = CY(m)
      const title = m.s('text')
      const quote = m.s('text2')
      const head = `第 ${cnNum(m.s('num', '1'))} 章`
      const ts = m.P ? u * 9 : u * 7.5
      const tw = measure(c, title, { size: ts, weight: 700, fam: 'serif' })
      const qw = measure(c, quote, { size: ts * 0.34, weight: 400, fam: 'serif', italic: true })
      const cw = Math.min(z.W, Math.max(tw, qw, ts * 4) + ts * 2.2)
      const ch = ts * 3.9
      const x0 = z.cx - cw / 2
      const y0 = y - ch / 2
      const kf = m.k(0, 0.7, E.out3)
      if (kf <= 0) return
      c.save()
      c.translate(x0, 0)
      c.scale(Math.max(0.001, kf), 1)
      c.translate(-x0, 0)
      paper(c, x0, y0, cw, ch, u * 0.6, { tone: [mixColor(pc, '#FFFFFF', 0.3), shade(pc, -0.05)], seed: 3 })
      // 书脊一侧的阴影，翻开时更深
      c.fillStyle = lin(c, x0, 0, x0 + cw * 0.12, 0, [rgba('#000000', 0.18 + 0.3 * (1 - kf)), rgba('#000000', 0)])
      c.fillRect(x0, y0, cw * 0.12, ch)
      c.restore()
      const kc = m.k(0.5, 0.6, E.out3)
      if (kc > 0) {
        c.save()
        c.globalAlpha *= kc
        const hy = y0 + ts * 0.75
        text(c, head, z.cx, hy, { size: ts * 0.42, weight: 700, fam: 'kai', ls: ts * 0.12, color: rgba(INK, 0.75) })
        // 菱形花饰 + 细线
        const dy = hy + ts * 0.45
        const dl = ts * 1.4
        const t = Math.max(1, u * 0.12)
        fillRR(c, z.cx - ts * 0.25 - dl, dy - t / 2, dl, t, 0, rgba(INK, 0.45))
        fillRR(c, z.cx + ts * 0.25, dy - t / 2, dl, t, 0, rgba(INK, 0.45))
        c.beginPath()
        c.moveTo(z.cx, dy - ts * 0.11)
        c.lineTo(z.cx + ts * 0.08, dy)
        c.lineTo(z.cx, dy + ts * 0.11)
        c.lineTo(z.cx - ts * 0.08, dy)
        c.closePath()
        c.fillStyle = acc
        c.fill()
        text(c, title, z.cx, y0 + ch * 0.55 + (1 - kc) * u, { size: ts, weight: 700, fam: 'serif', color: INK, maxW: cw - ts })
        if (quote) text(c, quote, z.cx, y0 + ch - ts * 0.6, { size: ts * 0.34, weight: 400, fam: 'serif', italic: true, color: rgba(INK, 0.72), maxW: cw - ts })
        c.restore()
      }
      // 书签丝带
      const kr = m.k(0.8, 0.6, E.outBack)
      if (kr > 0) {
        const rx = x0 + cw - ts * 0.9
        const rw = ts * 0.32
        const rl = ts * 1.1 * clamp(kr, 0, 1.1)
        const sw = Math.sin(m.t * 1.8) * 0.06
        c.save()
        c.translate(rx, y0 + ch)
        c.rotate(sw)
        c.beginPath()
        c.moveTo(-rw / 2, -ts * 0.1)
        c.lineTo(rw / 2, -ts * 0.1)
        c.lineTo(rw / 2, rl)
        c.lineTo(0, rl - rw * 0.45)
        c.lineTo(-rw / 2, rl)
        c.closePath()
        c.fillStyle = lin(c, -rw / 2, 0, rw / 2, 0, [shade(acc, -0.2), shade(acc, 0.15), shade(acc, -0.25)])
        c.shadowColor = 'rgba(0,0,0,0.3)'
        c.shadowBlur = u
        c.fill()
        c.restore()
      }
    }
  }),
  motion({
    id: 'chp-progress-track',
    name: '章节进度轨道',
    cat: 'chapter',
    sec: 4,
    build: 1.4,
    note: '画面顶部一条分段进度轨：每段是一个章节（名字用 ; 分隔），已经讲完的段是实色，当前这一段从左往右填满、名字变亮放大并带一个小三角指示，后面的段是半透明。长视频分段导航、课程目录、「我们讲到哪了」、教程步骤',
    params: [P.text('num', '当前第几段', '2'), P.text('text3', '各段名称（; 分隔）', '问题;原因;方法;总结'), P.accent('#38BDF8'), P.pick('pos', '位置', 'top', [['top', '顶部'], ['bottom', '底部']])],
    draw(m) {
      const { c, u, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#38BDF8')
      const names = m
        .s('text3')
        .split(/[;；\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 8)
      const n = Math.max(1, names.length)
      const cur = clamp(Math.round(Number(m.s('num', '1')) || 1), 1, n) - 1
      const top = m.s('pos', 'top') !== 'bottom'
      const ty = top ? (m.P ? h * 0.13 : h * 0.08) : m.P ? h * 0.66 : h * 0.9
      const W = m.P ? z.W : z.W * 0.8
      const x0 = z.cx - W / 2
      const gap = u * 0.8
      const sw = (W - gap * (n - 1)) / n
      const bh = Math.max(4, u * 0.9)
      const fs = m.P ? u * 3.8 : u * 3
      const ka = m.k(0, 0.5, E.out3)
      if (ka <= 0) return
      // 整条底：一层半透明暗底，保证在亮画面上也看得见
      fillRR(c, x0 - u * 1.4, ty - fs * 1.9, W + u * 2.8, fs * 3.2, u, rgba('#000000', 0.38 * ka))
      names.forEach((nm, i) => {
        const k = m.k(i * 0.06, 0.45, E.out3)
        if (k <= 0) return
        const sx = x0 + i * (sw + gap)
        fillRR(c, sx, ty - bh / 2, sw * k, bh, bh / 2, rgba('#FFFFFF', 0.25))
        let fill = 0
        if (i < cur) fill = k
        else if (i === cur) fill = m.k(0.5, 0.8, E.io2)
        if (fill > 0) fillRR(c, sx, ty - bh / 2, sw * fill, bh, bh / 2, i === cur ? lin(c, sx, 0, sx + sw, 0, [mixColor(acc, '#FFFFFF', 0.3), acc]) : rgba(acc, 0.75))
        const on = i === cur
        const kp = on ? m.k(0.7, 0.4, E.outBack) : 0
        const sz = fs * (on ? lerp(1, 1.18, clamp(kp)) : 1)
        text(c, nm, sx + sw / 2, ty - fs * 0.95, { size: sz, weight: on ? 900 : 600, color: on ? '#FFFFFF' : i < cur ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.45)', a: k, maxW: sw * 0.96, shadow: HALO, blur: u * 0.8 })
        if (on && kp > 0) {
          const ax = sx + sw * Math.min(1, fill)
          c.beginPath()
          c.moveTo(ax, ty + bh * 0.9)
          c.lineTo(ax - fs * 0.32, ty + bh * 0.9 + fs * 0.42)
          c.lineTo(ax + fs * 0.32, ty + bh * 0.9 + fs * 0.42)
          c.closePath()
          c.fillStyle = rgba(acc, clamp(kp))
          c.fill()
        }
        // 段号
        text(c, String(i + 1), sx + fs * 0.1, ty + fs * 0.85, { size: fs * 0.62, weight: 800, fam: 'num', color: on ? acc : 'rgba(255,255,255,0.5)', align: 'left', a: k })
      })
    }
  }),

  motion({
    id: 'chp-film-slate',
    name: '场记板章节',
    cat: 'chapter',
    sec: 4,
    build: 1.3,
    note: '电影场记板：板子从下方弹上来，顶上黑白斜纹的拍板张开再「啪」地合上（合上瞬间整块闪一下、轻微震动），板面上粉笔字写着 SCENE 场次、TAKE 条数和本段标题。vlog 分段、幕后花絮、拍摄教程、「下一场」、短剧分集',
    params: [P.text('num', '场次', '3'), P.text('take', '条数', '1'), P.text('text', '本段标题', '第一次见家长'), P.text('prod', '片名', 'MY LIFE VLOG'), P.accent('#FFFFFF'), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const ink = m.col('accent', '#FFFFFF')
      const y = CY(m)
      const bw = Math.min(z.W * (m.P ? 0.88 : 0.5), m.P ? u * 80 : u * 76)
      const bh = bw * 0.56
      const sh = bw * 0.13
      const ku = m.k(0, 0.5, E.outBack)
      if (ku <= 0) return
      const clapT = 0.75
      const shake = m.T > clapT && m.T < clapT + 0.25 ? Math.sin(m.T * 120) * u * 0.4 * (1 - (m.T - clapT) / 0.25) : 0
      const x0 = z.cx - bw / 2 + shake
      const y0 = y - bh / 2 + sh / 2 + (1 - ku) * u * 20
      c.save()
      c.globalAlpha *= clamp(ku * 2)
      // 板身
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      fillRR(c, x0, y0, bw, bh, u * 0.8, lin(c, 0, y0, 0, y0 + bh, ['#2A2D33', '#16181C']))
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      // 格线
      const lw = Math.max(1.5, u * 0.22)
      const chalk = rgba(ink, 0.85)
      const r1 = y0 + bh * 0.36
      const r2 = y0 + bh * 0.68
      fillRR(c, x0 + bw * 0.04, r1, bw * 0.92, lw, 0, chalk)
      fillRR(c, x0 + bw * 0.04, r2, bw * 0.92, lw, 0, chalk)
      fillRR(c, x0 + bw * 0.5, r2, lw, bh * 0.28, 0, chalk)
      const fs = bw * 0.04
      const kc = m.k(0.4, 0.5)
      text(c, 'PROD.', x0 + bw * 0.06, y0 + bh * 0.08, { size: fs * 0.8, weight: 700, fam: 'en', color: rgba(ink, 0.6), align: 'left', a: kc })
      text(c, m.s('prod'), x0 + bw / 2, y0 + bh * 0.21, { size: fs * 1.5, weight: 800, fam: 'hand', color: ink, a: kc, maxW: bw * 0.8 })
      text(c, m.s('text'), x0 + bw / 2, y0 + bh * 0.52, { size: fs * 2.2, weight: 800, fam: 'hand', color: ink, a: kc, maxW: bw * 0.88 })
      text(c, 'SCENE', x0 + bw * 0.06, r2 + bh * 0.07, { size: fs * 0.8, weight: 700, fam: 'en', color: rgba(ink, 0.6), align: 'left', a: kc })
      text(c, 'TAKE', x0 + bw * 0.56, r2 + bh * 0.07, { size: fs * 0.8, weight: 700, fam: 'en', color: rgba(ink, 0.6), align: 'left', a: kc })
      text(c, pad2(m.s('num', '1')), x0 + bw * 0.27, r2 + bh * 0.18, { size: fs * 2.3, weight: 800, fam: 'hand', color: ink, a: kc })
      text(c, m.s('take', '1'), x0 + bw * 0.77, r2 + bh * 0.18, { size: fs * 2.3, weight: 800, fam: 'hand', color: ink, a: kc })
      // 拍板：先张开再合上
      const open = m.T < 0.35 ? m.k(0.1, 0.25, E.out3) : 1 - m.k(clapT - 0.18, 0.18, E.in3)
      const ang = -0.42 * clamp(open)
      const stripes = (yy: number, rot: number): void => {
        c.save()
        c.translate(x0, yy)
        c.rotate(rot)
        fillRR(c, 0, -sh, bw, sh, [u * 0.6, u * 0.6, 0, 0], '#F4F4F5')
        c.save()
        c.beginPath()
        c.rect(0, -sh, bw, sh)
        c.clip()
        c.fillStyle = '#18181B'
        const step = bw / 7
        for (let i = -1; i < 8; i++) {
          c.beginPath()
          c.moveTo(i * step, 0)
          c.lineTo(i * step + step * 0.5, 0)
          c.lineTo(i * step + step * 0.5 + sh * 0.6, -sh)
          c.lineTo(i * step + sh * 0.6, -sh)
          c.closePath()
          c.fill()
        }
        c.restore()
        c.restore()
      }
      stripes(y0, 0)
      stripes(y0 - sh, ang)
      c.restore()
      // 合上瞬间的闪光
      const kfl = m.k(clapT, 0.3, E.out2)
      if (kfl > 0 && kfl < 1) fillRR(c, x0, y0 - sh * 2, bw, bh + sh * 2, u * 0.8, rgba('#FFFFFF', 0.45 * (1 - kfl)))
    }
  }),
  motion({
    id: 'chp-roman-gold',
    name: '罗马数字鎏金章节',
    cat: 'chapter',
    sec: 4.5,
    build: 1.8,
    note: '古典优雅的章节页：中间是金色渐变的衬线罗马数字（Ⅰ Ⅱ Ⅲ…，填阿拉伯数字自动换算），一道高光缓缓扫过；数字两侧细金线向外延伸，上方宽字距小字「PART」，下方衬线章节名和一行小字副标题，整体从轻微放大中淡入。婚礼、品牌片、纪录片分幕、高端产品发布、艺术 / 文化类',
    params: [P.text('num', '编号', '2'), P.text('label', '上方小字', 'PART'), P.text('text', '章节名', '相遇'), P.text('text2', '副标题', 'WHERE IT ALL BEGAN'), P.accent('#E9C46A'), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const gold = m.col('accent', '#E9C46A')
      const y = CY(m)
      const rn = roman(m.s('num', '1'))
      const ns = m.P ? u * 24 : u * 20
      const ts = ns * 0.32
      const ka = m.k(0, 1, E.out3)
      if (ka <= 0) return
      shadeBehind(c, z.cx, y, Math.max(z.W * 0.38, ns * 1.6), ns * 1.1, ka)
      const nw = measure(c, rn, { size: ns, weight: 500, fam: 'serif' })
      const ny = y - ns * 0.15
      const s = lerp(1.08, 1, ka)
      c.save()
      c.translate(z.cx, ny)
      c.scale(s, s)
      text(c, rn, 0, 0, { size: ns, weight: 500, fam: 'serif', color: shineFill(c, -nw / 2, nw / 2, gold, '#FFF7DA', m.k(1, 1.6, E.io2), 0.16), a: ka, shadow: 'rgba(0,0,0,0.5)', blur: u * 1.5 })
      c.restore()
      const kl = m.k(0.4, 1, E.io3)
      const lw = Math.max(1, u * 0.14)
      const len = (z.W * (m.P ? 0.2 : 0.16)) * kl
      const g = lin(c, z.cx - nw / 2 - len - ns * 0.25, 0, z.cx + nw / 2 + len + ns * 0.25, 0, [rgba(gold, 0), gold, gold, rgba(gold, 0)])
      fillRR(c, z.cx - nw / 2 - ns * 0.2 - len, ny - lw / 2, len, lw, 0, g)
      fillRR(c, z.cx + nw / 2 + ns * 0.2, ny - lw / 2, len, lw, 0, g)
      const label = m.s('label')
      const kb = m.k(0.6, 0.8, E.out3)
      if (label) text(c, label, z.cx, ny - ns * 0.62, { size: ts * 0.5, weight: 600, fam: 'en', ls: ts * 0.35, color: rgba(gold, 0.9), a: kb, shadow: HALO, blur: u })
      const title = m.s('text')
      const kt = m.k(0.8, 0.8, E.out3)
      if (title) text(c, title, z.cx, ny + ns * 0.62 + (1 - kt) * u, { size: ts, weight: 600, fam: 'serif', ls: ts * 0.2, color: '#FBF6EA', a: kt, maxW: z.W, shadow: HALO, blur: u * 1.2 })
      const sub = m.s('text2')
      const ks = m.k(1.1, 0.8, E.out3)
      if (sub) text(c, sub, z.cx, ny + ns * 0.62 + ts * 1.0, { size: ts * 0.38, weight: 500, fam: 'en', ls: ts * 0.18, color: rgba('#FBF6EA', 0.75), a: ks, maxW: z.W, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'chp-split-panels',
    name: '上下合板转场章节',
    cat: 'chapter',
    sec: 3,
    build: 0.9,
    exit: 0.5,
    exitMode: 'self',
    note: '整屏章节转场：上下两块深色面板从画面上下边沿冲进来、在中间合拢（接缝处一根强调色细线从中间向两边亮开），编号在上板靠近接缝处、章节名在下板，停留后两块面板再向上下打开把画面还回来。适合长视频的大段落切换、「第二部分」、节目分幕',
    params: [P.text('num', '编号', '2'), P.text('text', '章节名', '真正的问题出在哪'), P.text('label', '编号前缀', 'PART'), P.accent('#F43F5E'), P.color('panel', '面板颜色', '#0E1015')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#F43F5E')
      const pc = m.col('panel', '#0E1015')
      const kin = m.k(0, 0.55, E.out4)
      if (kin <= 0) return
      const kout = E.in3(m.X)
      const k = kin * (1 - kout)
      const mid = h / 2
      const top = mid * k
      // 上板 / 下板
      fillRR(c, 0, 0, w, top, 0, lin(c, 0, 0, 0, top, [shade(pc, -0.2), pc]))
      fillRR(c, 0, h - mid * k, w, mid * k, 0, lin(c, 0, h - mid * k, 0, h, [pc, shade(pc, -0.25)]))
      const kc = m.k(0.45, 0.5, E.out3) * (1 - clamp(m.X * 3))
      if (kc <= 0) return
      const ll = (w / 2) * m.k(0.4, 0.6, E.io3)
      const lw = Math.max(2, u * 0.35)
      fillRR(c, w / 2 - ll, mid - lw / 2, ll * 2, lw, 0, lin(c, w / 2 - ll, 0, w / 2 + ll, 0, [rgba(acc, 0), acc, rgba(acc, 0)]))
      const ns = m.P ? u * 9 : u * 8
      const ts = m.P ? u * 6.8 : u * 6
      const label = m.s('label')
      const num = pad2(m.s('num', '1'))
      clipRect(c, 0, 0, w, top - lw)
      const tag = label ? `${label} ${num}` : num
      text(c, tag, z.cx, mid - ns * 0.75 + (1 - kc) * ns, { size: ns, weight: 900, fam: 'en', ls: ns * 0.06, color: '#FFFFFF', a: kc })
      c.restore()
      clipRect(c, 0, mid + lw, w, h)
      text(c, m.s('text'), z.cx, mid + ts * 0.95 - (1 - kc) * ts, { size: ts, weight: 800, color: mixColor(acc, '#FFFFFF', 0.82), a: kc, maxW: z.W })
      c.restore()
    }
  }),
  motion({
    id: 'chp-ink-numeral',
    name: '水墨大写数字章节',
    cat: 'chapter',
    sec: 4.5,
    build: 1.8,
    note: '国风章节页：一团水墨从中间晕开，墨团上浮现一个巨大的楷体大写数字（壹 贰 叁…，先虚后实），右侧竖排章节名一个字一个字从上往下显出，最后落一枚朱红小印「第X章」。国学、历史、诗词、传统文化、中式美食 / 茶道、古风剧情分章',
    params: [P.text('num', '编号', '3'), P.text('text', '章节名（竖排）', '山水有相逢'), P.accent('#C8102E'), P.color('inkc', '墨色', '#101114'), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const seal = m.col('accent', '#C8102E')
      const ink = m.col('inkc', '#101114')
      const y = CY(m)
      const BIG = '零壹贰叁肆伍陆柒捌玖拾'
      const nRaw = Number(m.s('num', '1'))
      const big = Number.isInteger(nRaw) && nRaw >= 0 && nRaw <= 10 ? BIG[nRaw] : cnNum(m.s('num', '1'))
      const ns = m.P ? u * 34 : u * 30
      const kb = m.k(0, 1.1, E.out3)
      if (kb <= 0) return
      // 墨团：几层错位的椭圆叠出来的不规则墨晕
      const bx = z.cx - ns * 0.15
      c.save()
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + 0.4
        const r = ns * (0.42 + ((i * 0.37) % 1) * 0.22) * kb
        const ox = Math.cos(a) * ns * 0.16 * kb
        const oy = Math.sin(a) * ns * 0.1 * kb
        c.fillStyle = radial(c, bx + ox, y + oy, 0, r, [rgba(ink, 0.5), rgba(ink, 0.32), rgba(ink, 0)])
        c.fillRect(bx + ox - r, y + oy - r, r * 2, r * 2)
      }
      c.restore()
      // 大字：先虚影再落实
      const kn = m.k(0.35, 0.9, E.out3)
      if (kn > 0) {
        if (kn < 1) text(c, big, bx, y, { size: ns * lerp(1.12, 1, kn), weight: 700, fam: 'kai', color: rgba('#F5EFE3', 0.25 * (1 - kn)), shadow: rgba('#F5EFE3', 0.5), blur: ns * 0.12 * (1 - kn) })
        text(c, big, bx, y, { size: ns, weight: 700, fam: 'kai', color: '#F5EFE3', a: kn, shadow: 'rgba(0,0,0,0.5)', blur: u * 1.5 })
      }
      // 竖排章节名
      const list = Array.from(m.s('text'))
      const vs = ns * 0.2
      const vx = bx + ns * 0.72
      const vy0 = y - (list.length * vs * 1.18) / 2 + vs * 0.5
      list.forEach((ch, i) => {
        const k = m.k(0.8 + i * 0.1, 0.45, E.out3)
        if (k <= 0) return
        text(c, ch, vx, vy0 + i * vs * 1.18 + (1 - k) * vs * 0.3, { size: vs, weight: 600, fam: 'kai', color: '#F5EFE3', a: k, shadow: 'rgba(0,0,0,0.6)', blur: u })
      })
      // 朱印
      const ks = m.k(0.9 + list.length * 0.1 + 0.2, 0.3, E.in2)
      if (ks > 0) {
        const ss = vs * 1.25 * lerp(1.6, 1, ks)
        const sx = vx - ss / 2
        const sy = vy0 + list.length * vs * 1.18 + vs * 0.2
        c.save()
        c.globalAlpha *= ks
        fillRR(c, sx, sy, ss, ss, ss * 0.1, seal)
        const t2 = `第${cnNum(m.s('num', '1'))}章`
        const chs = Array.from(t2)
        // 印文两列竖排
        const half = Math.ceil(chs.length / 2)
        const cs = ss * 0.36
        chs.forEach((ch, i) => {
          const col = i < half ? 1 : 0
          const row = i < half ? i : i - half
          const rows = col ? half : chs.length - half
          text(c, ch, sx + ss * (col ? 0.7 : 0.3), sy + ss / 2 + (row - (rows - 1) / 2) * cs * 1.05, { size: cs, weight: 700, fam: 'kai', color: '#FBE9D0' })
        })
        c.restore()
      }
    }
  }),

  motion({
    id: 'chp-metro-line',
    name: '地铁线路章节',
    cat: 'chapter',
    sec: 4.5,
    build: 1.8,
    note: '把视频章节画成一条地铁线：彩色线路从左到右画出，每个章节是一个站点（名字用 ; 分隔），一节小列车从上一站开到当前站，当前站的站点放大并亮起、站名加粗，上方显示「第 N 站 · 站名」；已经过的站点是实心，没到的是空心。旅行 vlog、系列教程、学习路线、成长 / 创业历程',
    params: [P.text('num', '当前第几站', '3'), P.text('text3', '站点（; 分隔）', '出发;入门;进阶;实战;精通'), P.accent('#16A34A'), P.text('label', '标题前缀', '第'), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#16A34A')
      const names = m
        .s('text3')
        .split(/[;；\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 7)
      const n = Math.max(2, names.length)
      const cur = clamp(Math.round(Number(m.s('num', '1')) || 1), 1, names.length || 1) - 1
      const y = CY(m, 0.5, 0.45)
      const W = z.W * (m.P ? 0.9 : 0.72)
      const x0 = z.cx - W / 2
      const step = W / (n - 1)
      const fs = m.P ? u * 3.8 : u * 3.2
      const R = fs * 0.55
      const lw = fs * 0.42
      const ka = m.k(0, 0.4, E.out3)
      if (ka <= 0) return
      fillRR(c, x0 - fs * 1.8, y - fs * 4.4, W + fs * 3.6, fs * 7.6, fs * 0.8, rgba('#0B0D12', 0.62 * ka))
      const kl = m.k(0.1, 0.9, E.io2)
      fillRR(c, x0, y - lw / 2, W * kl, lw, lw / 2, acc)
      // 列车位置：从上一站开到当前站
      const kt = m.k(0.9, 0.8, E.io3)
      const tx = x0 + step * (Math.max(0, cur - 1) + (cur > 0 ? kt : 0))
      names.forEach((nm, i) => {
        const sx = x0 + i * step
        if (W * kl < sx - x0 - 0.5) return
        const passed = i < cur || (i === cur && kt >= 1)
        const on = i === cur
        const kp = on ? m.k(1.6, 0.4, E.outBack) : 0
        const r = R * (on ? lerp(1, 1.45, clamp(kp, 0, 1.2)) : 1)
        dot(c, sx, y, r, '#FFFFFF')
        if (passed || on) dot(c, sx, y, r * 0.55, on ? acc : shade(acc, -0.15))
        else {
          c.beginPath()
          c.arc(sx, y, r * 0.78, 0, Math.PI * 2)
          c.strokeStyle = acc
          c.lineWidth = Math.max(1.5, r * 0.28)
          c.stroke()
        }
        const above = i % 2 === 0
        text(c, nm, sx, y + (above ? -1 : 1) * fs * 1.5, { size: fs * (on ? 1.15 : 0.95), weight: on ? 900 : 600, color: on ? '#FFFFFF' : passed ? 'rgba(255,255,255,0.8)' : 'rgba(255,255,255,0.5)', maxW: step * 0.95 })
      })
      // 列车
      if (kl > 0.3) {
        const cw = fs * 1.7
        const chh = fs * 0.9
        c.save()
        c.shadowColor = 'rgba(0,0,0,0.4)'
        c.shadowBlur = u
        fillRR(c, tx - cw / 2, y - chh / 2, cw, chh, chh / 2, '#FFFFFF')
        c.restore()
        fillRR(c, tx - cw * 0.32, y - chh * 0.22, cw * 0.22, chh * 0.44, chh * 0.1, acc)
        fillRR(c, tx + cw * 0.06, y - chh * 0.22, cw * 0.22, chh * 0.44, chh * 0.1, acc)
      }
      // 标题
      const kh = m.k(1.6, 0.5, E.out3)
      if (names.length && kh > 0) {
        const head = `${m.s('label', '第')} ${cur + 1} 站 · ${names[cur]}`
        text(c, head, z.cx, y - fs * 3.3 + (1 - kh) * u, { size: fs * 1.25, weight: 900, color: '#FFFFFF', a: kh, maxW: W })
      }
    }
  }),
  motion({
    id: 'chp-editorial-block',
    name: '杂志色块分章',
    cat: 'chapter',
    sec: 4.5,
    build: 1.5,
    note: '杂志内页的分章版式：左边一块强调色实心色块从下往上长出来，里面黑色粗体大编号从色块底部升起，色块上方一行小字「PART」；右边是粗体章节名和一段导语（导语有细竖线引导），中间一根细线从色块延伸出去。横屏左右排、竖屏上下排。商业分析、深度长视频、品牌故事、知识专栏',
    params: [P.text('num', '编号', '2'), P.text('label', '小字', 'PART'), P.text('text', '章节名', '增长的真相'), P.text('text2', '导语', '我们拆了 30 家公司的财报，发现真正拉开差距的，不是流量，而是复购。'), P.accent('#FF5A1F'), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF5A1F')
      const y = CY(m)
      const num = pad2(m.s('num', '1'))
      const title = m.s('text')
      const deck = m.s('text2')
      const label = m.s('label')
      const bs = m.P ? u * 30 : u * 26
      const bw = bs * 0.9
      const bh = bs * 1.05
      const ts = m.P ? u * 7.6 : u * 6.4
      const ds = ts * 0.4
      const tw = m.P ? z.W : Math.min(z.W - bw - ts * 1.2, ts * 9)
      const totalW = m.P ? z.W : bw + ts + tw
      const x0 = m.P ? z.cx - bw / 2 : z.cx - totalW / 2
      const y0 = m.P ? y - bh * 0.85 : y - bh / 2
      const kb = m.k(0, 0.55, E.out4)
      if (kb <= 0) return
      shadeBehind(c, m.P ? z.cx : x0 + totalW / 2, m.P ? y : y, m.P ? z.W * 0.6 : totalW * 0.62, m.P ? bh * 1.4 : bh * 0.9, kb)
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = u * 2
      fillRR(c, x0, y0 + bh * (1 - kb), bw, bh * kb, 0, acc)
      c.restore()
      if (label) text(c, label, x0, y0 - ds * 1.1, { size: ds, weight: 800, fam: 'en', ls: ds * 0.4, color: '#FFFFFF', align: 'left', a: kb, shadow: HALO, blur: u })
      const kn = m.k(0.35, 0.6, E.out4)
      if (kn > 0) {
        clipRect(c, x0, y0, bw, bh)
        // 按色块宽度反推字号（不走 maxW 的省略号截断）
        const nwid = measure(c, num, { size: bs * 0.8, weight: 900, fam: 'num' })
        const nsz = bs * 0.8 * Math.min(1, (bw * 0.86) / Math.max(1, nwid))
        text(c, num, x0 + bw / 2, y0 + bh * 0.56 + (1 - kn) * bh * 0.8, { size: nsz, weight: 900, fam: 'num', color: onColor(acc) })
        c.restore()
      }
      // 细线
      const kl = m.k(0.55, 0.6, E.io3)
      const lw = Math.max(1, u * 0.16)
      const tx = m.P ? z.L : x0 + bw + ts
      const ty = m.P ? y0 + bh + ts * 1.1 : y0 + ts * 0.7
      if (!m.P) fillRR(c, x0 + bw, y0 + bh * 0.82, (ts + tw) * kl, lw, 0, rgba('#FFFFFF', 0.6))
      else fillRR(c, z.cx - (z.W / 2) * kl, y0 + bh + ts * 0.3, z.W * kl, lw, 0, rgba('#FFFFFF', 0.6))
      const kt = m.k(0.7, 0.5, E.out3)
      if (title && kt > 0) text(c, title, m.P ? z.cx : tx, ty + (1 - kt) * u * 1.5, { size: ts, weight: 900, color: '#FFFFFF', align: m.P ? 'center' : 'left', a: kt, maxW: tw, shadow: HALO, blur: u * 1.2 })
      const kd = m.k(0.9, 0.6, E.out3)
      if (deck && kd > 0) {
        const dy = ty + ts * 0.95
        const dx = m.P ? z.L + ds * 0.9 : tx + ds * 0.9
        const dw = (m.P ? z.W : tw) - ds * 0.9
        const used = para(c, deck, dx, dy, { size: ds, weight: 500, color: 'rgba(255,255,255,0.86)', align: 'left', maxW: dw, lh: 1.55, a: kd, shadow: HALO, blur: u })
        fillRR(c, dx - ds * 0.9, dy - ds * 0.55, Math.max(2, u * 0.3), Math.max(ds, used) * kd, 0, acc)
      }
    }
  }),

  motion({
    id: 'chp-ring-counter',
    name: '圆环计数章节',
    cat: 'chapter',
    sec: 4,
    build: 1.6,
    note: '中间一个深色圆盘：外圈一道强调色进度环画到「当前章 / 总章数」的位置，圆盘里的编号从 0 滚到当前章号，最外面一圈「CHAPTER · CHAPTER ·」环形小字慢慢旋转；圆盘下方是章节名。课程章节、系列第 N 集、挑战第 N 天、读书第 N 本',
    params: [P.text('num', '当前章', '4'), P.text('total', '总章数', '6'), P.text('text', '章节名', '如何建立长期习惯'), P.text('ring', '环形文字', 'CHAPTER · CHAPTER · CHAPTER · '), P.accent('#22D3EE'), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#22D3EE')
      const y = CY(m, 0.44, 0.38)
      const cur = Number(m.s('num', '1')) || 1
      const tot = Math.max(cur, Number(m.s('total', '1')) || cur)
      const R = m.P ? u * 17 : u * 15
      const ka = m.k(0, 0.5, E.outBack)
      if (ka <= 0) return
      c.save()
      c.translate(z.cx, y)
      c.scale(clamp(ka, 0, 1.15), clamp(ka, 0, 1.15))
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = u * 3
      dot(c, 0, 0, R, radial(c, 0, -R * 0.3, 0, R * 1.2, ['#1F2430', '#0B0D12']))
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      // 轨道 + 进度
      const lw = R * 0.07
      c.beginPath()
      c.arc(0, 0, R * 0.86, 0, Math.PI * 2)
      c.strokeStyle = rgba('#FFFFFF', 0.12)
      c.lineWidth = lw
      c.stroke()
      const kp = m.k(0.3, 1, E.io3) * (cur / tot)
      c.beginPath()
      c.arc(0, 0, R * 0.86, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * kp)
      c.strokeStyle = acc
      c.lineCap = 'round'
      c.lineWidth = lw
      c.shadowColor = rgba(acc, 0.7)
      c.shadowBlur = u
      c.stroke()
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      // 刻度：每章一格
      for (let i = 0; i < tot; i++) {
        const a = -Math.PI / 2 + (i / tot) * Math.PI * 2
        dot(c, Math.cos(a) * R * 0.72, Math.sin(a) * R * 0.72, R * 0.025, i < cur ? acc : rgba('#FFFFFF', 0.3))
      }
      const kn = m.k(0.3, 1, E.out3)
      text(c, pad2(String(Math.round(cur * kn))), 0, -R * 0.05, { size: R * 0.78, weight: 800, fam: 'num', color: '#FFFFFF' })
      text(c, `/ ${pad2(String(tot))}`, 0, R * 0.44, { size: R * 0.17, weight: 700, fam: 'num', color: rgba('#FFFFFF', 0.6) })
      c.restore()
      // 环形字
      const ring = m.s('ring')
      const kr = m.k(0.5, 0.6)
      if (ring && kr > 0) {
        c.save()
        c.globalAlpha *= kr
        const rot = m.t * 0.3
        arcText(c, ring, z.cx, y, R * 1.16, rot, rot + Math.PI * 2 - 0.05, { size: R * 0.11, weight: 700, fam: 'en', color: '#FFFFFF', shadow: HALO, blur: u * 0.6 })
        c.restore()
      }
      const kt = m.k(0.9, 0.5, E.out3)
      const title = m.s('text')
      const ts = m.P ? u * 6.6 : u * 5.4
      if (title && kt > 0) text(c, title, z.cx, y + R * 1.45 + ts * 0.3 + (1 - kt) * u, { size: ts, weight: 900, color: '#FFFFFF', a: kt, maxW: z.W, stroke: 'rgba(0,0,0,0.5)', sw: ts * 0.12, shadow: 'rgba(0,0,0,0.5)', blur: u })
    }
  })
]

/** 翻页牌的一张（上半 / 下半各一块，中缝一条暗线）；flip 0..1 时上半张向下翻倒，露出下一张 */
function flapCard(c: C, x: number, y: number, w: number, h: number, from: string, to: string, flip: number, fs: number): void {
  const r = w * 0.08
  const half = h / 2
  const face = (s: string, top: boolean, sy = 1): void => {
    c.save()
    c.beginPath()
    if (top) c.rect(x, y, w, half)
    else c.rect(x, y + half, w, half)
    c.clip()
    c.translate(0, y + half)
    c.scale(1, sy)
    c.translate(0, -(y + half))
    fillRR(c, x, y, w, h, r, lin(c, 0, y, 0, y + h, ['#2B2F38', '#1A1D23', '#15171C', '#22252C']))
    text(c, s, x + w / 2, y + half + fs * 0.04, { size: fs, weight: 800, fam: 'num', color: '#F4F4F5' })
    c.restore()
  }
  // 底层：上半是新数字，下半是旧数字（翻到一半后被新数字的下半覆盖）
  face(to, true)
  face(from, false)
  if (flip < 0.5) face(from, true, Math.cos(flip * Math.PI))
  else face(to, false, -Math.cos(flip * Math.PI))
  // 中缝
  fillRR(c, x, y + half - Math.max(1, h * 0.012), w, Math.max(2, h * 0.024), 0, 'rgba(0,0,0,0.65)')
}

const CHAPTER_B: MotionAssetDef[] = [
  motion({
    id: 'chp-flip-clock',
    name: '翻页牌章节',
    cat: 'chapter',
    sec: 4,
    build: 1.7,
    note: '老式机场 / 车站翻页牌：两张深灰翻页卡上是上一章的编号，上半张「啪嗒」向下翻倒，露出新的编号（逐位依次翻，翻动时带一点回弹），卡片下方一条章节名标签。复古风、旅行、「下一站」、倒计时、阶段切换',
    params: [P.text('num', '编号', '3'), P.text('text', '章节名', '换个角度看问题'), P.accent('#F59E0B'), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F59E0B')
      const y = CY(m)
      const to = pad2(m.s('num', '1'))
      const n = Number(to)
      const from = Number.isFinite(n) ? pad2(String(Math.max(0, n - 1))) : to
      const ch = m.P ? u * 26 : u * 22
      const cw = ch * 0.72
      const gap = cw * 0.1
      const digits = Array.from(to)
      const fd = Array.from(from.padStart(digits.length, '0'))
      const total = digits.length * cw + (digits.length - 1) * gap
      const x0 = z.cx - total / 2
      const y0 = y - ch * 0.62
      const ka = m.k(0, 0.4, E.out3)
      if (ka <= 0) return
      c.save()
      c.globalAlpha *= ka
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.5)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      fillRR(c, x0 - gap, y0 - gap, total + gap * 2, ch + gap * 2, cw * 0.12, '#0C0D10')
      c.restore()
      digits.forEach((d, i) => {
        const t0 = 0.45 + i * 0.18
        const raw = clamp((m.T - t0) / 0.32)
        const flip = d === fd[i] ? 1 : raw
        flapCard(c, x0 + i * (cw + gap), y0, cw, ch, fd[i], d, flip, ch * 0.78)
        // 落定时的回弹：下半张轻微晃一下
        const bounce = m.T > t0 + 0.32 && m.T < t0 + 0.5 ? Math.sin((m.T - t0 - 0.32) * 35) * (1 - (m.T - t0 - 0.32) / 0.18) : 0
        if (bounce) fillRR(c, x0 + i * (cw + gap), y0 + ch / 2, cw, Math.abs(bounce) * ch * 0.04, 0, 'rgba(255,255,255,0.12)')
      })
      // 两侧转轴
      for (const sx of [x0 - gap * 0.5, x0 + total + gap * 0.5]) fillRR(c, sx - gap * 0.25, y0 + ch / 2 - ch * 0.08, gap * 0.5, ch * 0.16, gap * 0.2, '#3A3F48')
      c.restore()
      const kt = m.k(0.6 + digits.length * 0.18 + 0.2, 0.5, E.out3)
      const title = m.s('text')
      if (title && kt > 0) {
        const ts = m.P ? u * 5.6 : u * 4.6
        const tw = Math.min(z.W, measure(c, title, { size: ts, weight: 800 }) + ts * 1.6)
        const ty = y0 + ch + gap + ts * 1.3
        fillRR(c, z.cx - (tw / 2) * kt, ty - ts * 0.85, tw * kt, ts * 1.7, ts * 0.2, acc)
        clipRect(c, z.cx - (tw / 2) * kt, ty - ts, tw * kt, ts * 2)
        text(c, title, z.cx, ty + ts * 0.04, { size: ts, weight: 800, color: onColor(acc), maxW: z.W - ts * 1.6 })
        c.restore()
      }
    }
  }),

  motion({
    id: 'chp-toc-list',
    name: '目录高亮章节',
    cat: 'chapter',
    sec: 5,
    build: 1.9,
    note: '一页目录：标题「目录 CONTENTS」，下面每一行是「编号 + 章节名 + 点线 + 页码」，一行一行敲出来；当前章节那一行被一条强调色高亮条刷过、字变成深色加粗，其他行变暗。长视频开场目录、课程大纲、「今天讲这几件事」、播客章节',
    params: [P.text('num', '当前第几章', '2'), P.text('text3', '目录（; 分隔，可写 名称|页码）', '先说结论|01;为什么会这样|03;三个解决办法|07;常见误区|12;总结|15'), P.text('text', '标题', '目录 CONTENTS'), P.accent('#FDE047'), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FDE047')
      const items = m
        .s('text3')
        .split(/[;；\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 7)
        .map((s, i) => {
          const [nm, pg] = s.split('|')
          return { nm: (nm ?? '').trim(), pg: (pg ?? String(i + 1)).trim() }
        })
      const n = items.length
      if (!n) return
      const cur = clamp(Math.round(Number(m.s('num', '1')) || 1), 1, n) - 1
      const fs = m.P ? u * 4.4 : u * 3.6
      const lh = fs * 1.9
      const W = m.P ? z.W * 0.92 : Math.min(z.W * 0.56, fs * 22)
      const H = fs * 2.6 + n * lh + fs * 0.8
      const x0 = z.cx - W / 2
      const y0 = CY(m) - H / 2
      const ka = m.k(0, 0.5, E.out3)
      if (ka <= 0) return
      glass(c, x0 - fs, y0 - fs * 0.6, W + fs * 2, H + fs * 1.2, fs * 0.6, { a: 0.78 * ka })
      text(c, m.s('text'), x0, y0 + fs * 0.9, { size: fs * 1.25, weight: 900, color: '#FFFFFF', align: 'left', a: ka, ls: fs * 0.05 })
      fillRR(c, x0, y0 + fs * 2, W * m.k(0.2, 0.6, E.io3), Math.max(1, u * 0.15), 0, rgba('#FFFFFF', 0.5))
      const kh = m.k(0.5 + n * 0.16 + 0.1, 0.45, E.io3)
      items.forEach((it, i) => {
        const ly = y0 + fs * 2.6 + i * lh + lh / 2
        const k = m.k(0.35 + i * 0.16, 0.4, E.out3)
        if (k <= 0) return
        const on = i === cur
        if (on && kh > 0) fillRR(c, x0 - fs * 0.4, ly - lh * 0.4, (W + fs * 0.8) * kh, lh * 0.8, fs * 0.2, acc)
        const dim = kh > 0 && !on ? lerp(1, 0.5, kh) : 1
        const col = on && kh > 0.5 ? INK : rgba('#FFFFFF', 0.92 * dim)
        const numS = String(i + 1).padStart(2, '0')
        text(c, numS, x0, ly, { size: fs * 0.9, weight: 800, fam: 'num', color: on && kh > 0.5 ? INK : rgba(acc, dim), align: 'left', a: k })
        const nx = x0 + fs * 2
        const nmW = text(c, typed(it.nm, clamp(k * 1.3)), nx, ly, { size: fs, weight: on ? 900 : 600, color: col, align: 'left', a: k, maxW: W * 0.62 })
        const pw = measure(c, it.pg, { size: fs * 0.85, weight: 700, fam: 'num' })
        text(c, it.pg, x0 + W, ly, { size: fs * 0.85, weight: 700, fam: 'num', color: col, align: 'right', a: k })
        // 点线
        const d0 = nx + nmW + fs * 0.5
        const d1 = x0 + W - pw - fs * 0.5
        if (d1 > d0 && k >= 1) {
          c.fillStyle = on && kh > 0.5 ? rgba(INK, 0.6) : rgba('#FFFFFF', 0.35 * dim)
          for (let dx = d0; dx < d1; dx += fs * 0.35) c.fillRect(dx, ly + fs * 0.25, Math.max(1, fs * 0.08), Math.max(1, fs * 0.08))
        }
      })
    }
  }),
  motion({
    id: 'chp-terminal-load',
    name: '终端加载章节',
    cat: 'chapter',
    sec: 4.5,
    build: 2.2,
    note: '黑客终端风：先敲出一行命令「$ run chapter_03」，下面一根方块进度条 [■■■■□□] 跑到 100%，随后一个巨大的「CHAPTER 03」被横向切成几条错位抖动、带红蓝分色地「撞」出来再对齐，最后一行绿色等宽字打出章节名。编程教程、科技测评、AI、网络安全、极客 vlog',
    params: [P.text('num', '编号', '3'), P.text('text', '章节名', '部署到生产环境'), P.text('cmd', '命令', 'run chapter'), P.accent('#4ADE80'), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#4ADE80')
      const y = CY(m)
      const num = pad2(m.s('num', '1'))
      const fs = m.P ? u * 3.8 : u * 3.1
      const W = m.P ? z.W - fs * 2 : Math.min(z.W * 0.66, u * 84)
      // 大字按实际宽度收缩，保证「CHAPTER 03」整行放得下
      const big0 = m.P ? u * 13 : u * 12
      const lw0 = measure(c, `CHAPTER ${num}`, { size: big0, weight: 900, fam: 'en' })
      const big = Math.min(big0, (big0 * W * 0.96) / Math.max(1, lw0))
      const H = fs * 2.2 + fs * 1.8 + big * 1.25 + fs * 2.2
      const x0 = z.cx - W / 2
      const y0 = y - H / 2
      const ka = m.k(0, 0.35, E.out3)
      if (ka <= 0) return
      fillRR(c, x0 - fs, y0 - fs, W + fs * 2, H + fs * 2, fs * 0.5, rgba('#05070A', 0.8 * ka))
      fillRR(c, x0 - fs, y0 - fs, W + fs * 2, H + fs * 2, fs * 0.5, rgba(acc, 0.04 * ka))
      const mono = { weight: 600, fam: 'mono' as const, align: 'left' as const }
      const cmd = `$ ${m.s('cmd', 'run chapter')}_${num}`
      const kc = m.k(0.2, 0.6, E.lin)
      const ly1 = y0 + fs * 0.6
      const cw = text(c, typed(cmd, kc), x0, ly1, { ...mono, size: fs, color: rgba(acc, 0.95) })
      if (kc < 1 && blink(m.t, 0.6)) fillRR(c, x0 + cw + fs * 0.1, ly1 - fs * 0.5, fs * 0.55, fs, 0, acc)
      // 进度条
      const kp = m.k(0.85, 0.7, E.io2)
      if (m.T > 0.8) {
        const cells = 20
        const ly2 = ly1 + fs * 1.8
        const bar = Array.from({ length: cells }, (_, i) => (i < Math.round(kp * cells) ? '■' : '□')).join('')
        text(c, `[${bar}] ${Math.round(kp * 100)}%`, x0, ly2, { ...mono, size: fs * 0.82, color: rgba(acc, 0.75), maxW: W })
      }
      // 大字：切条错位
      const kb = m.k(1.55, 0.5, E.out3)
      if (kb > 0) {
        const label = `CHAPTER ${num}`
        const by = ly1 + fs * 1.8 + fs * 1.2 + big * 0.62
        const slices = 6
        const sh = (big * 1.2) / slices
        const settle = 1 - kb
        for (let i = 0; i < slices; i++) {
          const sy = by - big * 0.6 + i * sh
          const off = Math.sin(i * 2.7 + m.T * 31) * big * 0.5 * settle + (Math.sin(m.t * 1.7 + i) > 0.97 ? big * 0.08 : 0)
          c.save()
          c.beginPath()
          c.rect(x0 - fs, sy, W + fs * 2, sh + 0.5)
          c.clip()
          if (settle > 0.05) {
            text(c, label, x0 + off - big * 0.04, by, { size: big, weight: 900, fam: 'en', color: 'rgba(255,40,90,0.7)', align: 'left', maxW: W })
            text(c, label, x0 + off + big * 0.04, by, { size: big, weight: 900, fam: 'en', color: 'rgba(40,220,255,0.7)', align: 'left', maxW: W })
          }
          text(c, label, x0 + off, by, { size: big, weight: 900, fam: 'en', color: '#FFFFFF', align: 'left', maxW: W, a: clamp(kb * 2) })
          c.restore()
        }
        const kt = m.k(1.95, 0.7, E.lin)
        const title = m.s('text')
        if (title && kt > 0) text(c, `> ${typed(title, kt)}`, x0, by + big * 0.62 + fs * 1.2, { ...mono, size: fs * 1.15, weight: 700, color: acc, maxW: W })
      }
    }
  }),

  motion({
    id: 'chp-cassette',
    name: '磁带 A/B 面章节',
    cat: 'chapter',
    sec: 4.5,
    build: 1.4,
    note: '一盘复古卡带从下方滑进来停在画面中间：两个磁带轮一直在转（带辐条和一圈褐色磁带），中间是透明窗，上方贴着手写标签纸「SIDE A · TRACK 02」和本段标题，侧边一个机械计数器在走。音乐分享、怀旧 / 回忆、播客分段、恋爱故事、「A 面 / B 面」双段结构',
    params: [P.text('num', '曲目号', '2'), P.text('side', '面', 'A'), P.text('text', '标题', '那年夏天的歌'), P.color('body', '卡带颜色', '#E8D9C0'), P.accent('#E4572E'), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const body = m.col('body', '#E8D9C0')
      const acc = m.col('accent', '#E4572E')
      const y = CY(m)
      const bw = Math.min(z.W * (m.P ? 0.9 : 0.5), u * 80)
      const bh = bw * 0.62
      const ku = m.k(0, 0.6, E.out4)
      if (ku <= 0) return
      const x0 = z.cx - bw / 2
      const y0 = y - bh / 2 + (1 - ku) * u * 30
      const r = bw * 0.04
      c.save()
      c.globalAlpha *= clamp(ku * 2)
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      fillRR(c, x0, y0, bw, bh, r, lin(c, 0, y0, 0, y0 + bh, [mixColor(body, '#FFFFFF', 0.25), body, shade(body, -0.12)]))
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      // 螺丝
      for (const [sx, sy] of [
        [0.04, 0.07],
        [0.96, 0.07],
        [0.04, 0.93],
        [0.96, 0.93],
        [0.5, 0.93]
      ])
        dot(c, x0 + bw * sx, y0 + bh * sy, bw * 0.012, shade(body, -0.35))
      // 标签纸
      const lx = x0 + bw * 0.07
      const ly = y0 + bh * 0.08
      const lw = bw * 0.86
      const lh = bh * 0.62
      fillRR(c, lx, ly, lw, lh, r * 0.6, '#FBF7EE')
      fillRR(c, lx, ly + lh * 0.2, lw, lh * 0.06, 0, acc)
      fillRR(c, lx, ly + lh * 0.3, lw, lh * 0.03, 0, rgba(acc, 0.55))
      const fs = bw * 0.05
      text(c, `SIDE ${m.s('side', 'A')}`, lx + fs * 0.5, ly + lh * 0.1, { size: fs * 0.9, weight: 900, fam: 'en', color: INK, align: 'left' })
      text(c, `TRACK ${pad2(m.s('num', '1'))}`, lx + lw - fs * 0.5, ly + lh * 0.1, { size: fs * 0.9, weight: 900, fam: 'en', color: INK, align: 'right' })
      // 窗口 + 磁带轮
      const wy = ly + lh * 0.75
      const wh = lh * 0.28
      const wx = x0 + bw * 0.25
      const ww = bw * 0.5
      fillRR(c, wx, wy - wh / 2, ww, wh, wh / 2, '#2A2522')
      const rr0 = wh * 0.42
      for (const [i, cx] of [
        [0, wx + wh * 0.6],
        [1, wx + ww - wh * 0.6]
      ]) {
        const tape = rr0 * (i ? 0.95 : 1.35)
        dot(c, cx, wy, Math.min(tape, wh * 0.48), '#5B3A24')
        dot(c, cx, wy, rr0 * 0.62, '#F4F1EA')
        c.save()
        c.translate(cx, wy)
        c.rotate(m.t * (i ? 3.4 : 2.6))
        c.fillStyle = '#3A3330'
        for (let s = 0; s < 6; s++) {
          c.rotate(Math.PI / 3)
          c.fillRect(-rr0 * 0.06, rr0 * 0.22, rr0 * 0.12, rr0 * 0.34)
        }
        c.restore()
        dot(c, cx, wy, rr0 * 0.18, '#3A3330')
      }
      // 标题（手写）
      const kt = m.k(0.5, 0.6, E.out3)
      text(c, m.s('text'), lx + lw / 2, ly + lh * 0.46, { size: fs * 1.4, weight: 700, fam: 'hand', color: '#1E3A8A', a: kt, maxW: lw * 0.9 })
      // 底部梯形 + 计数器
      c.beginPath()
      c.moveTo(x0 + bw * 0.2, y0 + bh)
      c.lineTo(x0 + bw * 0.26, y0 + bh * 0.8)
      c.lineTo(x0 + bw * 0.74, y0 + bh * 0.8)
      c.lineTo(x0 + bw * 0.8, y0 + bh)
      c.closePath()
      c.fillStyle = shade(body, -0.1)
      c.fill()
      const cnt = String(Math.floor(m.t * 7) % 1000).padStart(3, '0')
      text(c, cnt, x0 + bw * 0.5, y0 + bh * 0.9, { size: fs * 0.75, weight: 800, fam: 'mono', color: rgba(INK, 0.6) })
      c.restore()
    }
  }),
  motion({
    id: 'chp-case-file',
    name: '案件卷宗章节',
    cat: 'chapter',
    sec: 4.5,
    build: 1.7,
    note: '牛皮纸档案袋从侧面滑入，左上角是写着「No.03」的档案标签页，袋面上贴着打字机字体的案件名标签、别着一枚回形针；最后一枚红色橡皮章「啪」地盖上去（从大到小、带旋转和斑驳的印泥质感）。法律普法、真实案件、悬疑推理、调查报道、历史谜案',
    params: [P.text('num', '卷号', '3'), P.text('text', '案件名', '消失的第七份遗嘱'), P.text('stamp', '印章文字', '第三案'), P.color('folder', '档案袋颜色', '#C9A66B'), P.accent('#C81E1E'), ypos()],
    draw(m) {
      const { c, u, w } = m
      const z = zone(m)
      const fc = m.col('folder', '#C9A66B')
      const acc = m.col('accent', '#C81E1E')
      const y = CY(m)
      const fw = Math.min(z.W * (m.P ? 0.9 : 0.5), u * 82)
      const fh = fw * 0.62
      const ks = m.k(0, 0.6, E.out4)
      if (ks <= 0) return
      const x0 = z.cx - fw / 2 + (1 - ks) * -w * 0.5
      const y0 = y - fh / 2 + fh * 0.06
      const tabW = fw * 0.3
      const tabH = fh * 0.12
      c.save()
      c.translate(x0 + fw / 2, y0 + fh / 2)
      c.rotate(-0.02 + (1 - ks) * -0.08)
      c.translate(-(x0 + fw / 2), -(y0 + fh / 2))
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      // 标签页 + 袋身
      fillRR(c, x0 + fw * 0.04, y0 - tabH, tabW, tabH + fw * 0.02, [fw * 0.02, fw * 0.02, 0, 0], shade(fc, -0.06))
      fillRR(c, x0, y0, fw, fh, fw * 0.015, lin(c, 0, y0, 0, y0 + fh, [mixColor(fc, '#FFFFFF', 0.12), fc, shade(fc, -0.1)]))
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      const fs = fw * 0.05
      text(c, `No.${pad2(m.s('num', '1'))}`, x0 + fw * 0.04 + tabW / 2, y0 - tabH * 0.45, { size: fs * 0.9, weight: 800, fam: 'mono', color: rgba(INK, 0.8) })
      // 纸纤维
      c.fillStyle = rgba(shade(fc, -0.35), 0.18)
      for (let i = 0; i < 40; i++) c.fillRect(x0 + ((i * 0.618) % 1) * fw, y0 + ((i * 0.381 + 0.2) % 1) * fh, fw * (0.01 + ((i * 0.29) % 1) * 0.03), Math.max(1, u * 0.1))
      // 封口绳扣
      dot(c, x0 + fw * 0.88, y0 + fh * 0.16, fw * 0.035, shade(fc, -0.3))
      dot(c, x0 + fw * 0.88, y0 + fh * 0.16, fw * 0.018, shade(fc, -0.5))
      // 案件名标签
      const lw = fw * 0.72
      const lh = fh * 0.3
      const lx = x0 + fw * 0.08
      const ly = y0 + fh * 0.3
      fillRR(c, lx, ly, lw, lh, fw * 0.008, '#FBF8F0')
      fillRR(c, lx, ly + lh * 0.82, lw, Math.max(1, u * 0.12), 0, rgba(INK, 0.25))
      text(c, 'CASE FILE', lx + fs * 0.4, ly + lh * 0.2, { size: fs * 0.65, weight: 700, fam: 'mono', ls: fs * 0.1, color: rgba(INK, 0.55), align: 'left' })
      const kt = m.k(0.45, 0.8, E.lin)
      text(c, typed(m.s('text'), kt), lx + fs * 0.4, ly + lh * 0.52, { size: fs * 1.35, weight: 800, fam: 'mono', color: INK, align: 'left', maxW: lw - fs * 0.8 })
      // 回形针
      c.save()
      c.translate(x0 + fw * 0.7, y0 - fh * 0.02)
      c.rotate(0.12)
      c.strokeStyle = '#9CA3AF'
      c.lineWidth = Math.max(2, fw * 0.008)
      c.lineCap = 'round'
      const pw = fw * 0.05
      const ph = fh * 0.3
      c.beginPath()
      c.moveTo(pw * 0.3, ph * 0.7)
      c.lineTo(pw * 0.3, pw * 0.2)
      c.arc(0, pw * 0.2, pw * 0.3, 0, Math.PI, true)
      c.lineTo(-pw * 0.3, ph * 0.85)
      c.arc(0, ph * 0.85, pw * 0.3, Math.PI, 0, true)
      c.lineTo(pw * 0.3, ph * 0.3)
      c.stroke()
      c.restore()
      c.restore()
      // 印章
      const kp = m.k(1.3, 0.28, E.in2)
      const st = m.s('stamp')
      if (st && kp > 0) {
        const ss = lerp(2.2, 1, kp)
        const sx = x0 + fw * 0.72
        const sy = y0 + fh * 0.74
        const sw = Math.max(measure(c, st, { size: fs * 1.3, weight: 900, fam: 'kai' }) + fs * 1.2, fs * 4)
        const sh = fs * 2.1
        c.save()
        c.translate(sx, sy)
        c.rotate(-0.16)
        c.scale(ss, ss)
        c.globalAlpha *= clamp(kp * 1.4) * 0.9
        strokeRR(c, -sw / 2, -sh / 2, sw, sh, fs * 0.25, acc, Math.max(2, fs * 0.16))
        text(c, st, 0, fs * 0.05, { size: fs * 1.3, weight: 900, fam: 'kai', color: acc })
        // 斑驳：几道纸色细条把印泥「咬」掉一点
        c.fillStyle = rgba(fc, 0.55)
        for (let i = 0; i < 9; i++) c.fillRect(-sw / 2 + ((i * 0.53) % 1) * sw, -sh / 2 + ((i * 0.71 + 0.1) % 1) * sh, sw * 0.08, Math.max(1, fs * 0.07))
        c.restore()
      }
    }
  }),

  motion({
    id: 'chp-game-stage',
    name: '游戏关卡章节',
    cat: 'chapter',
    sec: 4,
    build: 1.8,
    note: '街机游戏的关卡开场：「STAGE 2」粗体大字带厚描边和投影从上方砸下来，下面三颗星星依次弹出（点亮的颗数可调），一条经验值进度条充满，最后闪烁「READY?」再变成「GO!」；关卡名在大字下方。游戏实况、挑战类视频、学习打卡、健身闯关、综艺环节',
    params: [P.text('num', '关卡', '2'), P.text('label', '前缀', 'STAGE'), P.text('text', '关卡名', '地狱难度：早起 30 天'), P.num('stars', '点亮星星', 2, 0, 3, 1), P.accent('#FACC15'), P.color('second', '描边色', '#7C3AED'), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FACC15')
      const c2 = m.col('second', '#7C3AED')
      const y = CY(m, 0.44, 0.38)
      const big = m.P ? u * 15 : u * 13
      const label = `${m.s('label', 'STAGE')} ${m.s('num', '1')}`
      const kd = m.k(0, 0.45, E.outBack)
      if (kd <= 0) return
      shadeBehind(c, z.cx, y + big * 0.4, z.W * 0.45, big * 1.6, clamp(kd))
      const by = y - big * 0.2 - (1 - clamp(kd)) * u * 20
      const o = { size: big, weight: 900, fam: 'impact' as const, maxW: z.W }
      text(c, label, z.cx, by + big * 0.08, { ...o, color: shade(c2, -0.45), stroke: shade(c2, -0.45), sw: big * 0.22 })
      text(c, label, z.cx, by, { ...o, color: lin(c, 0, by - big * 0.45, 0, by + big * 0.45, ['#FFFFFF', acc, shade(acc, -0.2)]), stroke: c2, sw: big * 0.16 })
      const title = m.s('text')
      const kt = m.k(0.35, 0.4, E.out3)
      const ts = big * 0.32
      if (title) text(c, title, z.cx, by + big * 0.82, { size: ts, weight: 900, color: '#FFFFFF', a: kt, maxW: z.W, stroke: 'rgba(0,0,0,0.7)', sw: ts * 0.18 })
      // 星星
      const lit = clamp(Math.round(m.n('stars', 2)), 0, 3)
      const sy = by + big * 1.45
      for (let i = 0; i < 3; i++) {
        const k = m.k(0.55 + i * 0.15, 0.35, E.outBack)
        if (k <= 0) continue
        const sx = z.cx + (i - 1) * big * 0.62
        const r = big * (i === 1 ? 0.3 : 0.24) * clamp(k, 0, 1.2)
        c.save()
        c.shadowColor = 'rgba(0,0,0,0.45)'
        c.shadowBlur = u
        star(c, sx, sy - (i === 1 ? big * 0.08 : 0), r, r * 0.48, 5)
        c.fillStyle = i < lit ? acc : 'rgba(255,255,255,0.18)'
        c.fill()
        c.restore()
        star(c, sx, sy - (i === 1 ? big * 0.08 : 0), r, r * 0.48, 5)
        c.strokeStyle = i < lit ? '#FFFFFF' : 'rgba(255,255,255,0.5)'
        c.lineWidth = Math.max(2, r * 0.12)
        c.stroke()
      }
      // 经验条
      const kx = m.k(0.95, 0.6, E.io2)
      const bw = Math.min(z.W * 0.6, big * 3.2)
      const bh = big * 0.12
      const bx = z.cx - bw / 2
      const ry = sy + big * 0.5
      if (m.T > 0.9) {
        fillRR(c, bx, ry, bw, bh, bh / 2, 'rgba(0,0,0,0.55)')
        fillRR(c, bx, ry, bw * kx, bh, bh / 2, lin(c, bx, 0, bx + bw, 0, [c2, acc]))
        strokeRR(c, bx, ry, bw, bh, bh / 2, '#FFFFFF', Math.max(1.5, bh * 0.15))
      }
      // READY? → GO!
      if (m.T > 1.55) {
        const go = m.T > 2.3
        const show = go || blink(m.t, 0.4)
        if (show) {
          const kg = go ? m.k(2.3, 0.3, E.outBack) : 1
          text(c, go ? 'GO!' : 'READY?', z.cx, ry + big * 0.6, { size: big * 0.34 * (go ? clamp(kg, 0, 1.3) : 1), weight: 900, fam: 'impact', color: go ? acc : '#FFFFFF', stroke: shade(c2, -0.3), sw: big * 0.06 })
        }
      }
    }
  }),
  motion({
    id: 'chp-zhanghui',
    name: '章回体回目',
    cat: 'chapter',
    sec: 5,
    build: 2.2,
    note: '古典小说的章回体回目：一笔浓墨从左向右「刷」出一条带飞白毛边的笔触，笔触上是白色楷体「第二回」，下面两句对仗的回目（上句、下句）先后浮现，末尾落一枚小红印。讲历史故事、四大名著解读、评书 / 说书风、国风剧情、古装短剧分集',
    params: [P.text('num', '回数', '2'), P.text('text', '上句', '宴桃园豪杰三结义'), P.text('text2', '下句', '斩黄巾英雄首立功'), P.color('inkc', '墨色', '#0E0E10'), P.accent('#C8102E'), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const ink = m.col('inkc', '#0E0E10')
      const seal = m.col('accent', '#C8102E')
      const y = CY(m)
      const head = `第${cnNum(m.s('num', '1'))}回`
      const hs = m.P ? u * 11 : u * 9.5
      const ls = hs * 0.48
      const l1 = m.s('text')
      const l2 = m.s('text2')
      const lw = Math.max(measure(c, l1, { size: ls, weight: 600, fam: 'kai', ls: ls * 0.15 }), measure(c, l2, { size: ls, weight: 600, fam: 'kai', ls: ls * 0.15 }))
      const bw = Math.min(z.W, Math.max(measure(c, head, { size: hs, weight: 700, fam: 'kai' }) + hs * 2.4, lw * 0.9))
      const bh = hs * 1.35
      const x0 = z.cx - bw / 2
      const by = y - hs * 0.55
      const kb = m.k(0, 0.75, E.io2)
      if (kb <= 0) return
      shadeBehind(c, z.cx, y + ls, Math.max(bw, lw) * 0.7, hs * 2.2, kb)
      // 笔触：主体 + 上下毛边（错位的细长条），按进度从左往右露出
      c.save()
      c.beginPath()
      c.rect(x0 - hs, by - bh, (bw + hs * 2) * kb, bh * 2)
      c.clip()
      c.fillStyle = rgba(ink, 0.92)
      c.beginPath()
      const N = 24
      for (let i = 0; i <= N; i++) {
        const q = i / N
        const xx = x0 + q * bw
        const thick = bh * (0.5 - 0.12 * Math.abs(q - 0.4) - (q > 0.9 ? (q - 0.9) * 3 : 0))
        const yy = by - thick + Math.sin(q * 7.3) * bh * 0.03
        if (i === 0) c.moveTo(xx, yy)
        else c.lineTo(xx, yy)
      }
      for (let i = N; i >= 0; i--) {
        const q = i / N
        const xx = x0 + q * bw
        const thick = bh * (0.46 - 0.1 * Math.abs(q - 0.5) - (q > 0.9 ? (q - 0.9) * 3 : 0))
        c.lineTo(xx, by + thick + Math.sin(q * 5.1 + 1) * bh * 0.03)
      }
      c.closePath()
      c.fill()
      // 飞白：笔触尾段的细丝
      for (let i = 0; i < 9; i++) {
        const ty = by + (i / 8 - 0.5) * bh * 0.8
        const tl = bw * (0.18 + ((i * 0.37) % 1) * 0.16)
        c.fillStyle = rgba(ink, 0.55)
        c.fillRect(x0 + bw * 0.86 - tl * 0.2, ty, tl, Math.max(1, bh * 0.025))
        c.fillStyle = rgba('#FFFFFF', 0.06)
        c.fillRect(x0 + bw * 0.25 + ((i * 0.61) % 1) * bw * 0.5, ty, bw * 0.1, Math.max(1, bh * 0.02))
      }
      c.restore()
      const kh = m.k(0.5, 0.6, E.out3)
      text(c, head, z.cx, by + hs * 0.04, { size: hs, weight: 700, fam: 'kai', ls: hs * 0.1, color: '#FFFFFF', a: kh })
      const k1 = m.k(0.95, 0.6, E.out3)
      const k2 = m.k(1.35, 0.6, E.out3)
      const o = { size: ls, weight: 600, fam: 'kai' as const, ls: ls * 0.15, color: '#F5EFE3', shadow: 'rgba(0,0,0,0.6)', blur: u * 1.2, maxW: z.W }
      const ly1 = by + bh * 0.5 + ls * 1.1
      if (l1) text(c, l1, z.cx, ly1 + (1 - k1) * u, { ...o, a: k1 })
      if (l2) text(c, l2, z.cx, ly1 + ls * 1.45 + (1 - k2) * u, { ...o, a: k2 })
      const ks = m.k(1.8, 0.3, E.in2)
      if (ks > 0) {
        const ss = ls * 0.9 * lerp(1.6, 1, ks)
        const sx = z.cx + lw / 2 + ls * 0.5
        fillRR(c, sx, ly1 + ls * 1.45 - ss / 2, ss, ss, ss * 0.12, rgba(seal, ks))
        text(c, '回', sx + ss / 2, ly1 + ls * 1.45, { size: ss * 0.62, weight: 700, fam: 'kai', color: '#FBE9D0', a: ks })
      }
    }
  }),

  motion({
    id: 'chp-polaroid-step',
    name: '拍立得步骤卡',
    cat: 'chapter',
    sec: 4.5,
    build: 1.5,
    note: '一张拍立得照片晃悠着落到画面上（可以换成自己的图，没图时是柔和的占位渐变），顶上贴一条和纸胶带，白边下方手写「Step 2 · 打底」，右上角一个圆形编号小贴纸弹出来。美妆 / 美食 / 手工教程的步骤分段、旅行打卡、vlog 小章节',
    params: [P.text('num', '步骤号', '2'), P.text('label', '前缀', 'Step'), P.text('text', '步骤名', '打底'), P.image('photo', '照片'), P.accent('#F472B6'), P.color('tape', '胶带色', '#A7F3D0'), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F472B6')
      const tc = m.col('tape', '#A7F3D0')
      const y = CY(m)
      const pw = m.P ? u * 58 : u * 42
      const ph = pw * 1.18
      const kd = m.k(0, 0.6, E.out3)
      if (kd <= 0) return
      const tt = Math.max(0, m.T - 0.6)
      const rot = -0.06 + (1 - kd) * -0.3 + Math.exp(-tt * 5) * Math.sin(tt * 12) * 0.05 * (m.T > 0.6 ? 1 : 0)
      c.save()
      c.translate(z.cx, y - (1 - kd) * u * 14)
      c.rotate(rot)
      c.globalAlpha *= clamp(kd * 2)
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      fillRR(c, -pw / 2, -ph / 2, pw, ph, u * 0.4, '#FBFAF7')
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      const inset = pw * 0.06
      const iw = pw - inset * 2
      const ih = iw
      photo(c, m.s('photo'), -pw / 2 + inset, -ph / 2 + inset, iw, ih, 0, 200)
      // 照片上一层轻微的暗角
      c.fillStyle = radial(c, 0, -ph / 2 + inset + ih / 2, ih * 0.3, ih * 0.75, [rgba('#000000', 0), rgba('#000000', 0.22)])
      c.fillRect(-pw / 2 + inset, -ph / 2 + inset, iw, ih)
      const cap = `${m.s('label', 'Step')} ${m.s('num', '1')} · ${m.s('text')}`
      const kc = m.k(0.6, 0.6, E.out3)
      text(c, cap, 0, ph / 2 - (ph - inset - ih) / 2 + pw * 0.005, { size: pw * 0.085, weight: 700, fam: 'hand', color: '#2B2B2B', a: kc, maxW: iw })
      // 胶带
      c.save()
      c.translate(0, -ph / 2)
      c.rotate(0.04)
      fillRR(c, -pw * 0.2, -pw * 0.05, pw * 0.4, pw * 0.1, 0, rgba(tc, 0.8))
      c.fillStyle = rgba('#FFFFFF', 0.2)
      for (let i = 0; i < 5; i++) c.fillRect(-pw * 0.2 + pw * 0.08 * i + pw * 0.02, -pw * 0.05, pw * 0.02, pw * 0.1)
      c.restore()
      c.restore()
      // 编号贴纸
      const kn = m.k(0.85, 0.4, E.outBack)
      if (kn > 0) {
        const r = pw * 0.13
        const nx = z.cx + pw * 0.46
        const ny = y - ph * 0.46
        c.save()
        c.translate(nx, ny)
        c.rotate(0.2)
        c.scale(kn, kn)
        c.shadowColor = 'rgba(0,0,0,0.35)'
        c.shadowBlur = u
        dot(c, 0, 0, r * 1.12, '#FFFFFF')
        c.shadowColor = 'rgba(0,0,0,0)'
        c.shadowBlur = 0
        dot(c, 0, 0, r, acc)
        text(c, pad2(m.s('num', '1')), 0, r * 0.05, { size: r * 1.05, weight: 900, fam: 'num', color: onColor(acc) })
        c.restore()
      }
    }
  }),
  motion({
    id: 'chp-year-roll',
    name: '年份滚轮章节',
    cat: 'chapter',
    sec: 4.5,
    build: 2,
    note: '历史分段用的年份滚轮：巨大的年份数字像里程表一样从起始年一路滚到目标年（个位一直转、高位到点才进一格），下面一把时间刻度尺同步向左滑动，中间红色指针对准当前年份，最后章节名浮现。历史、人物生平、品牌发展史、「回到 1978」、年代剧',
    params: [P.text('num', '目标年份', '1978'), P.text('from', '起始年份', '1949'), P.text('text', '章节名', '改革开放'), P.accent('#EF4444'), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#EF4444')
      const y = CY(m)
      const toY = Math.round(Number(m.s('num', '2000')) || 2000)
      const fromY = Math.round(Number(m.s('from', String(toY - 30))) || toY - 30)
      const kv = m.k(0.2, 1.5, E.io3)
      const v = lerp(fromY, toY, kv)
      const ns = m.P ? u * 24 : u * 22
      const digits = String(Math.max(Math.abs(toY), Math.abs(fromY))).length
      const cw = measure(c, '0', { size: ns, weight: 800, fam: 'num' })
      const total = cw * digits
      const ka = m.k(0, 0.4, E.out3)
      if (ka <= 0) return
      shadeBehind(c, z.cx, y, Math.max(total * 0.9, z.W * 0.36), ns * 1.2, ka)
      const ny = y - ns * 0.2
      clipRect(c, z.cx - total, ny - ns * 0.58, total * 2, ns * 1.16)
      for (let p = 0; p < digits; p++) {
        const base = Math.pow(10, p)
        // 里程表：个位连续转；高位只在低位从 9 走到 0 的那一格里转
        let pos = Math.floor(v / base) % 10
        if (p === 0) pos = v % 10
        else {
          const lower = v % base
          const edge = lower - (base - 1)
          if (edge > 0) pos += edge
        }
        const dx = z.cx + total / 2 - (p + 0.5) * cw
        const f = Math.floor(pos)
        const fr = pos - f
        for (let s = 0; s <= 1; s++) {
          const dig = (((f + s) % 10) + 10) % 10
          const off = (s - fr) * ns * 1.05
          text(c, String(dig), dx, ny + off, { size: ns, weight: 800, fam: 'num', color: '#FFFFFF', a: ka * clamp(1 - Math.abs(off) / (ns * 1.05)), shadow: 'rgba(0,0,0,0.45)', blur: u })
        }
      }
      c.restore()
      // 刻度尺
      const W = m.P ? z.W : z.W * 0.6
      const ry = ny + ns * 0.78
      const sp = (m.P ? u * 2.2 : u * 1.6)
      const kr = m.k(0.1, 0.5, E.out3)
      c.save()
      c.beginPath()
      c.rect(z.cx - W / 2, ry - ns * 0.1, W, ns * 0.5)
      c.clip()
      c.globalAlpha *= kr
      const first = Math.floor(v - W / 2 / sp) - 1
      const last = Math.ceil(v + W / 2 / sp) + 1
      for (let yr = first; yr <= last; yr++) {
        const tx = z.cx + (yr - v) * sp
        const major = yr % 10 === 0
        const mid = yr % 5 === 0
        const th = major ? ns * 0.16 : mid ? ns * 0.1 : ns * 0.06
        const edgeA = 1 - Math.min(1, Math.abs(tx - z.cx) / (W / 2)) ** 2
        fillRR(c, tx - Math.max(1, u * 0.08), ry, Math.max(1.5, u * 0.16), th, 0, rgba('#FFFFFF', (major ? 0.9 : 0.5) * edgeA))
        if (major) text(c, String(yr), tx, ry + ns * 0.3, { size: ns * 0.12, weight: 700, fam: 'num', color: rgba('#FFFFFF', 0.8 * edgeA) })
      }
      c.restore()
      // 指针
      c.beginPath()
      c.moveTo(z.cx, ry + ns * 0.2)
      c.lineTo(z.cx - ns * 0.06, ry - ns * 0.04)
      c.lineTo(z.cx + ns * 0.06, ry - ns * 0.04)
      c.closePath()
      c.fillStyle = rgba(acc, kr)
      c.fill()
      fillRR(c, z.cx - Math.max(1, u * 0.12), ry - ns * 0.04, Math.max(2, u * 0.24), ns * 0.3, 0, rgba(acc, kr))
      const kt = m.k(1.6, 0.5, E.out3)
      const title = m.s('text')
      const ts = m.P ? u * 6.4 : u * 5.4
      if (title && kt > 0) text(c, title, z.cx, ry + ns * 0.42 + ts * 0.9 + (1 - kt) * u, { size: ts, weight: 900, color: '#FFFFFF', a: kt, maxW: z.W, stroke: 'rgba(0,0,0,0.5)', sw: ts * 0.1, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'chp-scoreboard',
    name: '记分牌节次章节',
    cat: 'chapter',
    sec: 4.5,
    build: 1.6,
    note: '体育馆电子记分牌：黑色面板上用七段数码管显示「第 N 节」（不亮的段是暗红色底纹），旁边比赛时钟从设定时间开始倒数、冒号闪烁，面板下方一条章节名字条；面板从上方降下来，数码管逐段点亮。体育解说、比赛复盘、对抗 / PK 类综艺、辩论回合、上下半场结构',
    params: [P.text('num', '节次', '2'), P.text('label', '节次标签', 'PERIOD'), P.text('clock', '时钟起点（分:秒）', '12:00'), P.text('text', '章节名', '下半场：逆转开始'), P.accent('#FF3B30'), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const led = m.col('accent', '#FF3B30')
      const y = CY(m, 0.42, 0.36)
      const pw = Math.min(z.W * (m.P ? 0.92 : 0.55), u * 86)
      const ph = pw * 0.42
      const kd = m.k(0, 0.55, E.out4)
      if (kd <= 0) return
      const x0 = z.cx - pw / 2
      const y0 = y - ph / 2 - (1 - kd) * u * 20
      c.save()
      c.globalAlpha *= clamp(kd * 2)
      c.shadowColor = 'rgba(0,0,0,0.5)'
      c.shadowBlur = u * 3
      fillRR(c, x0, y0, pw, ph, pw * 0.03, lin(c, 0, y0, 0, y0 + ph, ['#1B1D22', '#0A0B0D']))
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      strokeRR(c, x0 + pw * 0.012, y0 + pw * 0.012, pw * 0.976, ph - pw * 0.024, pw * 0.024, '#3F434C', Math.max(1.5, u * 0.25))
      const fs = pw * 0.04
      text(c, m.s('label', 'PERIOD'), x0 + pw * 0.2, y0 + ph * 0.16, { size: fs, weight: 800, fam: 'en', ls: fs * 0.2, color: '#E5E7EB' })
      text(c, 'TIME', x0 + pw * 0.64, y0 + ph * 0.16, { size: fs, weight: 800, fam: 'en', ls: fs * 0.2, color: '#E5E7EB' })
      const kl = m.k(0.35, 0.6, E.lin)
      const dh = ph * 0.56
      const dw = dh * 0.52
      seg7(c, String(Number(m.s('num', '1')) % 10), x0 + pw * 0.2 - dw / 2, y0 + ph * 0.3, dw, dh, led, kl)
      // 时钟倒数
      const mm = m.s('clock', '12:00').match(/(\d+):(\d+)/)
      const start = mm ? Number(mm[1]) * 60 + Number(mm[2]) : 720
      const left = Math.max(0, start - Math.floor(Math.max(0, m.t - 1)))
      const s4 = `${String(Math.floor(left / 60) % 100).padStart(2, '0')}${String(left % 60).padStart(2, '0')}`
      const cx0 = x0 + pw * 0.38
      const dw2 = dw * 0.82
      const dh2 = dh * 0.82
      const gap = dw2 * 0.28
      for (let i = 0; i < 4; i++) {
        const xx = cx0 + i * (dw2 + gap) + (i >= 2 ? gap * 1.4 : 0)
        seg7(c, s4[i], xx, y0 + ph * 0.3 + (dh - dh2) / 2, dw2, dh2, i < 2 ? '#FBBF24' : '#FBBF24', kl)
      }
      const colX = cx0 + 2 * (dw2 + gap) + gap * 0.15
      const on = kl >= 1 && blink(m.t, 1)
      for (const q of [0.33, 0.67]) dot(c, colX, y0 + ph * 0.3 + (dh - dh2) / 2 + dh2 * q, dw2 * 0.09, on ? '#FBBF24' : rgba('#FBBF24', 0.15))
      c.restore()
      const kt = m.k(0.9, 0.5, E.out4)
      const title = m.s('text')
      if (title && kt > 0) {
        const ts = m.P ? u * 5.4 : u * 4.4
        const ty = y0 + ph + ts * 1.15
        const tw = Math.min(pw, measure(c, title, { size: ts, weight: 900 }) + ts * 1.6)
        fillRR(c, z.cx - (tw / 2) * kt, ty - ts * 0.85, tw * kt, ts * 1.7, ts * 0.15, '#F5F5F4')
        fillRR(c, z.cx - (tw / 2) * kt, ty - ts * 0.85, ts * 0.25, ts * 1.7, 0, led)
        clipRect(c, z.cx - (tw / 2) * kt, ty - ts, tw * kt, ts * 2)
        text(c, title, z.cx, ty + ts * 0.04, { size: ts, weight: 900, color: INK, maxW: pw - ts * 1.6 })
        c.restore()
      }
    }
  })
  // B-NEXT
]

/** 七段数码管：a b c d e f g 七段；不亮的段画成很暗的底纹，k 控制点亮进度（逐段） */
const SEG: Record<string, string> = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg' }
function seg7(c: C, ch: string, x: number, y: number, w: number, h: number, col: string, k = 1): void {
  const t = w * 0.18
  const on = SEG[ch] ?? ''
  const hs = (x0: number, y0: number, len: number): Array<[number, number]> => [
    [x0, y0],
    [x0 + t / 2, y0 - t / 2],
    [x0 + len - t / 2, y0 - t / 2],
    [x0 + len, y0],
    [x0 + len - t / 2, y0 + t / 2],
    [x0 + t / 2, y0 + t / 2]
  ]
  const vs = (x0: number, y0: number, len: number): Array<[number, number]> => [
    [x0, y0],
    [x0 + t / 2, y0 + t / 2],
    [x0 + t / 2, y0 + len - t / 2],
    [x0, y0 + len],
    [x0 - t / 2, y0 + len - t / 2],
    [x0 - t / 2, y0 + t / 2]
  ]
  const g = t * 0.12
  const segs: Record<string, Array<[number, number]>> = {
    a: hs(x + g + t / 2, y + t / 2, w - t - g * 2),
    g: hs(x + g + t / 2, y + h / 2, w - t - g * 2),
    d: hs(x + g + t / 2, y + h - t / 2, w - t - g * 2),
    f: vs(x + t / 2, y + t / 2 + g, h / 2 - t / 2 - g * 2),
    b: vs(x + w - t / 2, y + t / 2 + g, h / 2 - t / 2 - g * 2),
    e: vs(x + t / 2, y + h / 2 + g, h / 2 - t / 2 - g * 2),
    c: vs(x + w - t / 2, y + h / 2 + g, h / 2 - t / 2 - g * 2)
  }
  const order = 'abcdefg'
  for (let i = 0; i < 7; i++) {
    const s = order[i]
    const lit = on.includes(s) && k * 7 > i
    const pts = segs[s]
    c.beginPath()
    pts.forEach((p, j) => (j ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])))
    c.closePath()
    c.fillStyle = lit ? col : rgba(col, 0.1)
    c.fill()
  }
}

/** 登机牌的两块：主票（右侧两个凹口）/ 票根（左侧两个凹口） */
function ticketMain(c: C, x: number, y: number, xs: number, h: number, r: number, nr: number): void {
  c.beginPath()
  c.moveTo(x + r, y)
  c.lineTo(xs - nr, y)
  c.arc(xs, y, nr, Math.PI, Math.PI / 2, true)
  c.lineTo(xs, y + h - nr)
  c.arc(xs, y + h, nr, -Math.PI / 2, -Math.PI, true)
  c.lineTo(x + r, y + h)
  c.arcTo(x, y + h, x, y + h - r, r)
  c.lineTo(x, y + r)
  c.arcTo(x, y, x + r, y, r)
  c.closePath()
}
function ticketStub(c: C, xs: number, y: number, xe: number, h: number, r: number, nr: number): void {
  c.beginPath()
  c.moveTo(xs, y + nr)
  c.arc(xs, y, nr, Math.PI / 2, 0, true)
  c.lineTo(xe - r, y)
  c.arcTo(xe, y, xe, y + r, r)
  c.lineTo(xe, y + h - r)
  c.arcTo(xe, y + h, xe - r, y + h, r)
  c.lineTo(xs + nr, y + h)
  c.arc(xs, y + h, nr, 0, -Math.PI / 2, true)
  c.closePath()
}

/** 小飞机剪影（机头朝 +x） */
const PLANE: Array<[number, number]> = [
  [0.5, 0],
  [0.42, 0.06],
  [0.1, 0.08],
  [-0.08, 0.46],
  [-0.2, 0.46],
  [-0.1, 0.08],
  [-0.36, 0.08],
  [-0.46, 0.22],
  [-0.54, 0.22],
  [-0.5, 0]
]
function plane(c: C, x: number, y: number, s: number, ang: number, col: string): void {
  c.save()
  c.translate(x, y)
  c.rotate(ang)
  c.beginPath()
  PLANE.forEach(([px, py], i) => (i ? c.lineTo(px * s, py * s) : c.moveTo(px * s, py * s)))
  for (let i = PLANE.length - 1; i >= 0; i--) c.lineTo(PLANE[i][0] * s, -PLANE[i][1] * s)
  c.closePath()
  c.fillStyle = col
  c.fill()
  c.restore()
}

/** 5×7 点阵数字（电梯屏）+ 上行箭头 */
const DOT: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100']
}
const EN_NUM = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'ELEVEN', 'TWELVE', 'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN', 'NINETEEN', 'TWENTY']
const DOT_UP = ['00100', '01110', '10101', '00100', '00100', '00100', '00100']

const CHAPTER_C: MotionAssetDef[] = [
  motion({
    id: 'chp-corner-tag',
    name: '角落常驻章节标',
    cat: 'chapter',
    sec: 8,
    build: 1.1,
    note: '整段常驻在角落的小章节标：强调色方块弹出写着「03 / 05」，旁边的暗玻璃条从方块里抽出来、章节名滑入；下面一排分段进度格——已讲完的段是白色，当前段随着片段播放慢慢灌满强调色，没讲到的段是暗格。长视频分段、教程步骤、直播回放章节、知识口播全程导航',
    params: [
      P.text('num', '当前章', '3'),
      P.text('total', '总章数', '5'),
      P.text('text', '章节名', '原因分析'),
      P.pick('pos', '位置', 'tl', [
        ['tl', '左上'],
        ['tr', '右上'],
        ['bl', '左下']
      ]),
      P.accent('#FF5A36')
    ],
    draw(m) {
      const { c, u, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF5A36')
      const tot = clamp(Math.round(Number(m.s('total', '5')) || 5), 1, 12)
      const n = clamp(Math.round(Number(m.s('num', '1')) || 1), 1, tot)
      const pos = m.s('pos', 'tl')
      const right = pos === 'tr'
      const fs = m.P ? u * 3.8 : u * 3.3
      const bh = fs * 3.3
      const title = m.s('text')
      const tw = Math.max(measure(c, title, { size: fs * 1.25, weight: 800, fam: 'sans' }), tot * fs * 1.3)
      const pw = tw + fs * 2.2
      const W = bh + pw
      const x0 = right ? z.R - W : z.L
      const y0 = pos === 'bl' ? (m.P ? h * 0.62 : h * 0.86) - bh : m.P ? h * 0.13 : h * 0.07
      const sx = right ? x0 + pw : x0
      const px = right ? x0 : x0 + bh
      const ka = m.k(0, 0.3, E.out3)
      if (ka <= 0) return
      // 玻璃条：从方块一侧抽出
      const ke = m.k(0.22, 0.55, E.out4)
      if (ke > 0) {
        const ew = pw * ke
        clipRect(c, right ? px + pw - ew : px, y0 - fs, ew, bh + fs * 2)
        glass(c, right ? px : px - bh * 0.3, y0, pw + bh * 0.3, bh, fs * 0.5, { a: 0.8 })
        const kt = m.k(0.45, 0.5, E.out3)
        const tx = px + fs * 1.1 + (1 - kt) * fs * 1.5 * (right ? -1 : 1)
        text(c, title, tx, y0 + bh * 0.38, { size: fs * 1.25, weight: 800, fam: 'sans', color: '#FFFFFF', align: 'left', a: kt, maxW: tw })
        // 分段进度格
        const gap = fs * 0.28
        const sw = (tw - gap * (tot - 1)) / tot
        const gy = y0 + bh * 0.72
        const gh = fs * 0.34
        for (let i = 0; i < tot; i++) {
          const kk = m.k(0.5 + i * 0.05, 0.3, E.out3)
          if (kk <= 0) continue
          const gx = px + fs * 1.1 + i * (sw + gap)
          const gw = sw * kk
          if (i < n - 1) fillRR(c, gx, gy, gw, gh, gh / 2, rgba('#FFFFFF', 0.85))
          else {
            fillRR(c, gx, gy, gw, gh, gh / 2, rgba('#FFFFFF', 0.2))
            if (i === n - 1) fillRR(c, gx, gy, Math.max(gh, gw * clamp(0.08 + m.p * 0.92)), gh, gh / 2, acc)
          }
        }
        c.restore()
      }
      // 编号方块（弹簧弹出 + 每 4 秒一道高光）
      const sq = spring(m.T, 14, 0.45)
      c.save()
      c.translate(sx + bh / 2, y0 + bh / 2)
      c.scale(sq, sq)
      c.globalAlpha *= ka
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = fs * 0.8
      c.shadowOffsetY = fs * 0.2
      fillRR(c, -bh / 2, -bh / 2, bh, bh, fs * 0.5, lin(c, 0, -bh / 2, 0, bh / 2, [mixColor(acc, '#FFFFFF', 0.18), shade(acc, -0.14)]))
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      const oc = onColor(acc)
      text(c, pad2(String(n)), 0, -bh * 0.07, { size: bh * 0.46, weight: 900, fam: 'num', color: oc })
      text(c, `/ ${pad2(String(tot))}`, 0, bh * 0.29, { size: bh * 0.15, weight: 800, fam: 'num', color: rgba(oc, 0.75) })
      sheen(c, -bh / 2, -bh / 2, bh, bh, ((m.t + 1) % 4) / 1.1, fs * 0.5)
      c.restore()
    }
  }),
  motion({
    id: 'chp-boarding-pass',
    name: '登机牌章节',
    cat: 'chapter',
    sec: 5,
    build: 2.4,
    note: '一张登机牌从下方滑入：顶部强调色票头「BOARDING PASS」，主票上从「CH02」到「CH03」一条虚线航线，小飞机沿弧线飞过去、身后留下实线；下方是登机口 / 座位 / 时间栏位和本章名；右侧票根带条形码，最后沿虚线齿孔「撕」开一点。旅行 vlog、出发 / 下一站、人生阶段、系列节目「下一程」',
    params: [
      P.text('num', '本章', '3'),
      P.text('text', '本章名', '抵达京都'),
      P.text('from', '上一章名', '出发准备'),
      P.text('seat', '座位', '3A'),
      P.text('time', '时间', '08:30'),
      P.accent('#2563EB'),
      ypos()
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#2563EB')
      const y = CY(m)
      const n = Number(m.s('num', '1'))
      const cur = pad2(m.s('num', '1'))
      const prev = Number.isInteger(n) && n > 1 ? `CH${pad2(String(n - 1))}` : 'START'
      const TW = Math.min(z.W * (m.P ? 0.94 : 0.56), u * 92)
      const TH = TW * (m.P ? 0.46 : 0.4)
      const kin = m.k(0, 0.7, E.out4)
      if (kin <= 0) return
      const x = z.cx - TW / 2
      const y0 = y - TH / 2 + (1 - kin) * u * 34
      const xs = x + TW * 0.74
      const xe = x + TW
      const r = TW * 0.025
      const nr = TW * 0.022
      const mw = xs - x
      c.save()
      c.globalAlpha *= clamp(kin * 2)
      c.translate(z.cx, y0 + TH / 2)
      c.rotate((1 - kin) * 0.06)
      c.translate(-z.cx, -(y0 + TH / 2))
      // 主票
      c.shadowColor = 'rgba(0,0,0,0.42)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      ticketMain(c, x, y0, xs, TH, r, nr)
      c.fillStyle = '#FBFBF8'
      c.fill()
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      c.save()
      ticketMain(c, x, y0, xs, TH, r, nr)
      c.clip()
      c.fillStyle = lin(c, x, 0, xs, 0, [acc, shade(acc, -0.18)])
      c.fillRect(x, y0, mw, TH * 0.2)
      c.restore()
      const fs = TH * 0.06
      text(c, 'BOARDING PASS', x + mw * 0.06, y0 + TH * 0.1, { size: fs * 1.1, weight: 900, fam: 'en', ls: fs * 0.2, color: '#FFFFFF', align: 'left' })
      text(c, `登机牌 · 第 ${cur} 章`, xs - mw * 0.06, y0 + TH * 0.1, { size: fs, weight: 700, fam: 'sans', color: rgba('#FFFFFF', 0.85), align: 'right' })
      // 航线 + 飞机
      const cy = y0 + TH * 0.42
      const cs = TH * 0.17
      const lw0 = text(c, prev, x + mw * 0.06, cy, { size: cs, weight: 900, fam: 'num', color: INK, align: 'left' })
      const curLabel = `CH${cur}`
      const lw1 = measure(c, curLabel, { size: cs, weight: 900, fam: 'num' })
      const kc = m.k(1.45, 0.45, E.out3)
      text(c, curLabel, xs - mw * 0.06, cy, { size: cs, weight: 900, fam: 'num', color: mixColor('#BFC2C8', acc, kc), align: 'right' })
      const ax = x + mw * 0.06 + lw0 + mw * 0.04
      const bx = xs - mw * 0.06 - lw1 - mw * 0.04
      const hy = TH * 0.12
      const pts: Array<[number, number]> = []
      for (let i = 0; i <= 24; i++) {
        const t = i / 24
        pts.push([lerp(ax, bx, t), cy - Math.sin(t * Math.PI) * hy])
      }
      c.save()
      c.setLineDash([fs * 0.35, fs * 0.35])
      c.strokeStyle = rgba(INK, 0.28)
      c.lineWidth = Math.max(1, fs * 0.12)
      c.beginPath()
      pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)))
      c.stroke()
      c.restore()
      const kp = m.k(0.55, 1.0, E.io2)
      if (kp > 0) polyline(c, pts, kp, acc, Math.max(1.5, fs * 0.16))
      const pxp = lerp(ax, bx, kp)
      const pyp = cy - Math.sin(kp * Math.PI) * hy
      const ang = Math.atan2(-Math.cos(kp * Math.PI) * Math.PI * hy, bx - ax)
      plane(c, pxp, pyp, fs * 2.2, ang, acc)
      // 两站名
      text(c, m.s('from'), x + mw * 0.06, y0 + TH * 0.58, { size: fs * 1.05, weight: 600, fam: 'sans', color: rgba(INK, 0.5), align: 'left', maxW: mw * 0.4 })
      const kt = m.k(1.5, 0.5, E.out3)
      text(c, m.s('text'), xs - mw * 0.06, y0 + TH * 0.6, { size: fs * 1.6, weight: 900, fam: 'sans', color: INK, align: 'right', a: kt, maxW: mw * 0.52 })
      // 栏位
      fillRR(c, x + mw * 0.06, y0 + TH * 0.7, mw * 0.88, Math.max(1, fs * 0.08), 0, rgba(INK, 0.12))
      const fields: Array<[string, string]> = [
        ['GATE', cur],
        ['SEAT', m.s('seat', '3A')],
        ['BOARDING', m.s('time', '08:30')]
      ]
      fields.forEach(([k, v], i) => {
        const fx = x + mw * (0.06 + i * 0.3)
        text(c, k, fx, y0 + TH * 0.78, { size: fs * 0.82, weight: 700, fam: 'en', ls: fs * 0.12, color: rgba(INK, 0.45), align: 'left' })
        text(c, v, fx, y0 + TH * 0.89, { size: fs * 1.2, weight: 800, fam: 'num', color: INK, align: 'left' })
      })
      // 票根：最后撕开一点
      const kr = m.k(2.0, 0.5, E.outBack)
      c.save()
      c.translate(xs + kr * TW * 0.012, y0 + TH)
      c.rotate(kr * 0.035)
      c.translate(-xs, -(y0 + TH))
      c.shadowColor = 'rgba(0,0,0,0.42)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      ticketStub(c, xs, y0, xe, TH, r, nr)
      c.fillStyle = '#F3F1EA'
      c.fill()
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      c.save()
      ticketStub(c, xs, y0, xe, TH, r, nr)
      c.clip()
      c.fillStyle = shade(acc, -0.18)
      c.fillRect(xs, y0, xe - xs, TH * 0.2)
      c.restore()
      c.save()
      c.setLineDash([fs * 0.25, fs * 0.3])
      c.strokeStyle = rgba(INK, 0.3)
      c.lineWidth = Math.max(1, fs * 0.1)
      c.beginPath()
      c.moveTo(xs + fs * 0.1, y0 + nr * 1.2)
      c.lineTo(xs + fs * 0.1, y0 + TH - nr * 1.2)
      c.stroke()
      c.restore()
      const stw = xe - xs
      text(c, 'STUB', xs + stw / 2, y0 + TH * 0.1, { size: fs * 0.9, weight: 900, fam: 'en', ls: fs * 0.2, color: '#FFFFFF' })
      text(c, `CH${cur}`, xs + stw / 2, y0 + TH * 0.34, { size: TH * 0.12, weight: 900, fam: 'num', color: acc })
      // 条形码
      const bx0 = xs + stw * 0.14
      const bw = stw * 0.72
      let cx = bx0
      c.fillStyle = INK
      for (let i = 0; cx < bx0 + bw; i++) {
        const wv = (0.5 + hash(i, 7) * 2) * stw * 0.012
        if (i % 2 === 0) c.fillRect(cx, y0 + TH * 0.5, wv, TH * 0.32)
        cx += wv + stw * 0.008
      }
      text(c, `0${cur}-${m.s('seat', '3A')}`, xs + stw / 2, y0 + TH * 0.9, { size: fs * 0.8, weight: 700, fam: 'mono', color: rgba(INK, 0.6) })
      c.restore()
      c.restore()
    }
  }),
  motion({
    id: 'chp-calendar-tear',
    name: '撕日历章节',
    cat: 'chapter',
    sec: 4.5,
    build: 2.0,
    note: '一本台历（顶部黑色装订条 + 两个铁环、底下一沓纸边）弹进画面，先显示前一天那页，随后这一页带着锯齿撕口被「撕」下来、打着转往下掉，露出新的一页：强调色页头「DAY」、超大日期数字、底下写着今天的主题。挑战第 N 天、vlog 日记、打卡计划、倒计时、学习日更',
    params: [P.text('num', '第几天', '3'), P.text('label', '页头', 'DAY'), P.text('text', '主题', '第一次独自旅行'), P.accent('#E11D48'), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#E11D48')
      const y = CY(m)
      const n = Number(m.s('num', '1'))
      const cur = m.s('num', '1')
      const prev = Number.isInteger(n) && n > 1 ? String(n - 1) : ''
      const CW = Math.min(z.W * (m.P ? 0.62 : 0.3), u * 46)
      const CH = CW * 1.12
      const sp = spring(m.T, 12, 0.5)
      if (sp <= 0) return
      const x0 = z.cx - CW / 2
      const y0 = y - CH / 2
      const r = CW * 0.04
      c.save()
      c.translate(z.cx, y0)
      c.scale(sp, sp)
      c.translate(-z.cx, -y0)
      c.globalAlpha *= clamp(m.T * 4)
      // 纸边（一沓）
      for (let i = 3; i >= 1; i--) fillRR(c, x0 + i * CW * 0.008, y0 + CH * 0.1 + i * CW * 0.012, CW - i * CW * 0.016, CH * 0.9, r, i % 2 ? '#DAD6CE' : '#ECE9E2')
      const page = (label: string, num: string, title: string, zig: boolean): void => {
        const top = y0 + CH * 0.06
        const ph = CH * 0.94
        c.beginPath()
        if (zig) {
          const teeth = 22
          c.moveTo(x0, top)
          for (let i = 1; i <= teeth; i++) c.lineTo(x0 + (CW * i) / teeth, top + (i % 2 ? CW * 0.012 : 0))
        } else {
          c.moveTo(x0, top)
          c.lineTo(x0 + CW, top)
        }
        c.lineTo(x0 + CW, top + ph - r)
        c.arcTo(x0 + CW, top + ph, x0 + CW - r, top + ph, r)
        c.lineTo(x0 + r, top + ph)
        c.arcTo(x0, top + ph, x0, top + ph - r, r)
        c.closePath()
        c.save()
        c.shadowColor = 'rgba(0,0,0,0.35)'
        c.shadowBlur = u * 2
        c.shadowOffsetY = u * 0.6
        c.fillStyle = lin(c, 0, top, 0, top + ph, ['#FFFFFF', '#F4F2EE'])
        c.fill()
        c.shadowColor = 'rgba(0,0,0,0)'
        c.shadowBlur = 0
        c.shadowOffsetY = 0
        c.clip()
        c.fillStyle = lin(c, 0, top, 0, top + ph * 0.24, [acc, shade(acc, -0.15)])
        c.fillRect(x0, top, CW, ph * 0.24)
        c.restore()
        text(c, label, z.cx, top + ph * 0.13, { size: CW * 0.1, weight: 900, fam: 'en', ls: CW * 0.03, color: onColor(acc) })
        if (num) text(c, num, z.cx, top + ph * 0.55, { size: CW * 0.46, weight: 900, fam: 'num', color: INK, maxW: CW * 0.86 })
        if (title) text(c, title, z.cx, top + ph * 0.86, { size: CW * 0.085, weight: 800, fam: 'sans', color: rgba(INK, 0.85), maxW: CW * 0.86 })
      }
      const kt = m.k(0.55, 1.0, E.in2)
      page(m.s('label', 'DAY'), cur, m.k(1.0, 0.5, E.out3) > 0 ? typed(m.s('text'), m.k(1.0, 0.7, E.lin)) : '', true)
      // 前一页：先微微翘起，再撕下打转落下
      if (prev && kt < 1) {
        const wob = m.T < 0.55 ? Math.sin(m.T * 18) * 0.012 * clamp((m.T - 0.3) * 4) : 0
        c.save()
        c.globalAlpha *= 1 - clamp((kt - 0.6) / 0.4)
        c.translate(x0, y0 + CH * 0.06)
        c.translate(kt * CW * 0.25, kt * kt * CH * 1.1)
        c.rotate(wob + kt * 0.65)
        c.translate(-x0, -(y0 + CH * 0.06))
        page(m.s('label', 'DAY'), prev, '', true)
        c.restore()
      }
      // 装订条 + 铁环
      fillRR(c, x0 - CW * 0.02, y0, CW * 1.04, CH * 0.09, [r, r, r * 0.4, r * 0.4], lin(c, 0, y0, 0, y0 + CH * 0.09, ['#3B3F48', '#16181D']))
      for (const fx of [0.3, 0.7]) {
        const rx = x0 + CW * fx
        c.strokeStyle = lin(c, rx - CW * 0.03, 0, rx + CW * 0.03, 0, ['#8A8F98', '#E5E7EB', '#6B7280'])
        c.lineWidth = Math.max(2, CW * 0.018)
        c.beginPath()
        c.ellipse(rx, y0 + CH * 0.02, CW * 0.025, CH * 0.06, 0, Math.PI * 0.85, Math.PI * 2.15)
        c.stroke()
      }
      c.restore()
    }
  }),
  motion({
    id: 'chp-neon-number',
    name: '霓虹灯牌章节',
    cat: 'chapter',
    sec: 4.5,
    build: 1.8,
    note: '深色金属边灯牌上，「PART 3」的霓虹灯管通电：先闪几下（不规则的接触不良），再稳稳亮起，灯管有白热芯 + 两圈外晕，灯牌底板被映出一片色光；章节名是另一种颜色的手写霓虹，晚半拍点亮，之后偶尔轻轻闪一下。夜生活 vlog、探店、音乐节、综艺、酒吧 / 夜市、复古潮流',
    params: [P.text('num', '编号', '3'), P.text('label', '前缀', 'PART'), P.text('text', '章节名', '深夜食堂'), P.color('tube', '数字灯管色', '#FF3EA5'), P.accent('#34E7F8'), ypos()],
    draw(m) {
      const { c, u, T, t } = m
      const z = zone(m)
      const tube = m.col('tube', '#FF3EA5')
      const acc = m.col('accent', '#34E7F8')
      const y = CY(m)
      const head = `${m.s('label', 'PART')} ${m.s('num', '1')}`
      const title = m.s('text')
      const hs0 = m.P ? u * 15 : u * 12
      const hw0 = measure(c, head, { size: hs0, weight: 800, fam: 'en' })
      const PW = Math.min(z.W * (m.P ? 0.92 : 0.56), u * 96)
      const hs = Math.min(hs0, (hs0 * PW * 0.8) / Math.max(1, hw0))
      const ts = hs * 0.52
      const PH = hs * 1.25 + ts * 1.6 + hs * 0.5
      const ka = m.k(0, 0.4, E.out3)
      if (ka <= 0) return
      const x0 = z.cx - PW / 2
      const y0 = y - PH / 2
      // 通电闪烁：前段按确定性噪声开关，之后常亮，偶尔一下
      const flick = (t0: number, seed: number): number => {
        if (T < t0) return 0
        const d = T - t0
        if (d < 0.7) return hash(Math.floor(d * 22), seed) > 0.45 + d * 0.3 ? 0.15 : 1
        const blip = hash(Math.floor(t * 9), seed + 3) > 0.985 ? 0.4 : 1
        return blip
      }
      const fa = flick(0.35, 1)
      const fb = flick(0.9, 5)
      // 底板
      c.save()
      c.globalAlpha *= ka
      c.shadowColor = 'rgba(0,0,0,0.5)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      fillRR(c, x0, y0, PW, PH, u * 1.6, lin(c, 0, y0, 0, y0 + PH, ['#1A1622', '#0B0A10']))
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      strokeRR(c, x0, y0, PW, PH, u * 1.6, lin(c, x0, y0, x0 + PW, y0 + PH, ['#5B5866', '#24222B', '#4A4754']), Math.max(2, u * 0.45))
      for (const [sx, sy] of [
        [0.035, 0.08],
        [0.965, 0.08],
        [0.035, 0.92],
        [0.965, 0.92]
      ])
        dot(c, x0 + PW * sx, y0 + PH * sy, u * 0.45, '#6B6876')
      // 色光映在底板上
      clipRect(c, x0, y0, PW, PH)
      c.globalCompositeOperation = 'lighter'
      const hy = y0 + hs * 0.25 + hs * 0.62
      const ty = hy + hs * 0.62 + ts * 0.95
      c.save()
      c.translate(z.cx, hy)
      c.scale(1, 0.5)
      c.fillStyle = radial(c, 0, 0, 0, PW * 0.5, [rgba(tube, 0.32 * fa), rgba(tube, 0)])
      c.fillRect(-PW, -PW, PW * 2, PW * 2)
      c.restore()
      c.save()
      c.translate(z.cx, ty)
      c.scale(1, 0.4)
      c.fillStyle = radial(c, 0, 0, 0, PW * 0.4, [rgba(acc, 0.24 * fb), rgba(acc, 0)])
      c.fillRect(-PW, -PW, PW * 2, PW * 2)
      c.restore()
      c.restore()
      // 灯管：熄灭时也能看到暗色玻璃管
      const neon = (s: string, x: number, yy: number, o: { size: number; weight: number; fam: 'en' | 'script' | 'hand' }, col: string, on: number): void => {
        const sw = o.size * 0.07
        text(c, s, x, yy, { ...o, color: 'rgba(0,0,0,0)', stroke: rgba(mixColor(col, '#3A3542', 0.7), 0.9), sw })
        if (on <= 0.01) return
        c.save()
        c.globalCompositeOperation = 'lighter'
        text(c, s, x, yy, { ...o, color: 'rgba(0,0,0,0)', stroke: rgba(col, 0.1 * on), sw: sw * 6 })
        text(c, s, x, yy, { ...o, color: 'rgba(0,0,0,0)', stroke: rgba(col, 0.22 * on), sw: sw * 3 })
        text(c, s, x, yy, { ...o, color: 'rgba(0,0,0,0)', stroke: rgba(col, 0.95 * on), sw })
        text(c, s, x, yy, { ...o, color: 'rgba(0,0,0,0)', stroke: rgba(mixColor(col, '#FFFFFF', 0.75), on), sw: sw * 0.4 })
        c.restore()
      }
      neon(head, z.cx, hy, { size: hs, weight: 800, fam: 'en' }, tube, fa)
      if (title) neon(title, z.cx, ty, { size: Math.min(ts, (ts * PW * 0.86) / Math.max(1, measure(c, title, { size: ts, weight: 700, fam: 'hand' }))), weight: 700, fam: 'hand' }, acc, fb)
      c.restore()
    }
  }),
  motion({
    id: 'chp-marquee-band',
    name: '交叉跑马字带章节',
    cat: 'chapter',
    sec: 4,
    build: 1.3,
    note: '两条斜着交叉的字带从画面两边冲进来：前面一条是强调色实底，「CHAPTER 03 /」黑色粗体字一直向左滚；后面一条反向倾斜的暗色带，空心描边字向右滚；字带下方压一行带暗晕的大白字章节名。街头潮流、运动 / 健身、综艺转场、品牌发布、年轻向口播',
    params: [P.text('num', '编号', '3'), P.text('label', '前缀', 'CHAPTER'), P.text('text', '章节名', '开始真正的挑战'), P.accent('#D7FF3A'), ypos()],
    draw(m) {
      const { c, u, w, t } = m
      const z = zone(m)
      const acc = m.col('accent', '#D7FF3A')
      const y = CY(m)
      const unit = `${m.s('label', 'CHAPTER')} ${pad2(m.s('num', '1'))}  /  `
      const bh = m.P ? u * 10 : u * 9.5
      const fs = bh * 0.56
      const L = w * 1.5
      const band = (ang: number, from: number, k: number, fill: string, ink: string, outline: boolean, dir: number, seed: number): void => {
        if (k <= 0) return
        c.save()
        c.translate(z.cx, y)
        c.rotate(ang)
        const len = L * k
        const bx = from < 0 ? -L / 2 : L / 2 - len
        c.shadowColor = 'rgba(0,0,0,0.45)'
        c.shadowBlur = u * 2
        c.shadowOffsetY = u * 0.6
        c.fillStyle = fill
        c.fillRect(bx, -bh / 2, len, bh)
        c.shadowColor = 'rgba(0,0,0,0)'
        c.shadowBlur = 0
        c.shadowOffsetY = 0
        c.beginPath()
        c.rect(bx, -bh / 2, len, bh)
        c.clip()
        // 上下两条细边线
        c.fillStyle = rgba(ink, 0.5)
        c.fillRect(bx, -bh / 2 + bh * 0.07, len, Math.max(1, u * 0.15))
        c.fillRect(bx, bh / 2 - bh * 0.07, len, Math.max(1, u * 0.15))
        const uw = measure(c, unit, { size: fs, weight: 900, fam: 'impact' })
        const off = (((t * u * 9 * dir + seed * uw) % uw) + uw) % uw
        for (let x = -L / 2 - uw + off; x < L / 2; x += uw) {
          if (outline) text(c, unit, x, 0, { size: fs, weight: 900, fam: 'impact', color: 'rgba(0,0,0,0)', stroke: ink, sw: Math.max(1.2, fs * 0.045), align: 'left' })
          else text(c, unit, x, 0, { size: fs, weight: 900, fam: 'impact', color: ink, align: 'left' })
        }
        c.restore()
      }
      const k1 = m.k(0, 0.55, E.out4)
      const k2 = m.k(0.12, 0.55, E.out4)
      band(0.07, 1, k1, '#15161B', rgba('#FFFFFF', 0.85), true, 1, 0.37)
      band(-0.09, -1, k2, acc, onColor(acc), false, -1, 0)
      // 章节名
      const kt = m.k(0.55, 0.6, E.out3)
      const title = m.s('text')
      if (title && kt > 0) {
        const ts = m.P ? u * 7.4 : u * 6.2
        const ty = y + bh * 1.55 + (1 - kt) * u * 3
        shadeBehind(c, z.cx, ty, z.W * 0.4, ts * 1.3, kt)
        text(c, title, z.cx, ty, { size: ts, weight: 900, fam: 'sans', color: '#FFFFFF', a: kt, maxW: z.W * 0.92, shadow: HALO, blur: ts * 0.3 })
      }
    }
  }),
  motion({
    id: 'chp-blueprint',
    name: '工程蓝图章节',
    cat: 'chapter',
    sec: 5,
    build: 2.2,
    note: '一张工程蓝图展开：深蓝底上细 / 粗两级网格，左边是建筑图里的「剖面索引」圆圈（上半写章节号、下半写图纸号、带指向三角），白色绘图笔像绘图仪一样从左往右把章节名「画」出来，上方一根带箭头和数值的尺寸标注线，右下角是标准图签栏（SECTION / SHEET / SCALE）。知识讲解、方法论拆解、工程 / 建筑 / 设计类、产品原理、搭建教程',
    params: [P.text('num', '编号', '3'), P.text('total', '总数', '5'), P.text('text', '章节名', '底层逻辑'), P.text('text2', '副标题', 'SECTION · 拆解核心结构'), P.color('paper', '底色', '#0F3B73'), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const bg = m.col('paper', '#0F3B73')
      const y = CY(m)
      const num = pad2(m.s('num', '1'))
      const tot = pad2(m.s('total', '5'))
      const PW = Math.min(z.W * (m.P ? 0.94 : 0.6), u * 98)
      const PH = PW * (m.P ? 0.62 : 0.46)
      const ko = m.k(0, 0.5, E.out4)
      if (ko <= 0) return
      const x0 = z.cx - PW / 2
      const y0 = y - PH / 2
      const ink = '#EAF4FF'
      const lw = Math.max(1, PW * 0.0028)
      c.save()
      c.translate(0, y)
      c.scale(1, Math.max(0.01, ko))
      c.translate(0, -y)
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      fillRR(c, x0, y0, PW, PH, u * 0.6, radial(c, x0 + PW * 0.4, y0 + PH * 0.4, 0, PW * 0.8, [mixColor(bg, '#FFFFFF', 0.1), bg, shade(bg, -0.25)]))
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      // 网格
      const kg = m.k(0.2, 0.5, E.out3)
      const g = PW / 40
      c.fillStyle = rgba(ink, 0.07 * kg)
      for (let i = 1; i < 40; i++) c.fillRect(x0 + i * g, y0, Math.max(1, lw * 0.5), PH)
      for (let j = 1; j * g < PH; j++) c.fillRect(x0, y0 + j * g, PW, Math.max(1, lw * 0.5))
      c.fillStyle = rgba(ink, 0.13 * kg)
      for (let i = 5; i < 40; i += 5) c.fillRect(x0 + i * g, y0, lw, PH)
      for (let j = 5; j * g < PH; j += 5) c.fillRect(x0, y0 + j * g, PW, lw)
      strokeRR(c, x0 + PW * 0.02, y0 + PW * 0.02, PW - PW * 0.04, PH - PW * 0.04, 0, rgba(ink, 0.5 * kg), lw * 1.4)
      c.restore()
      if (ko < 1) return
      // 剖面索引圆
      const R = PH * 0.19
      const ccx = x0 + PW * 0.15
      const ccy = y0 + PH * 0.42
      const kc = m.k(0.5, 0.6, E.io2)
      c.strokeStyle = ink
      c.lineWidth = lw * 2
      c.beginPath()
      c.arc(ccx, ccy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * kc)
      c.stroke()
      if (kc > 0.5) {
        const ka = clamp((kc - 0.5) * 2)
        polyline(c, [[ccx - R, ccy], [ccx + R, ccy]], ka, ink, lw * 1.6)
        c.save()
        c.globalAlpha *= ka
        c.beginPath()
        c.moveTo(ccx + R * 0.72, ccy - R * 0.7)
        c.lineTo(ccx + R * 1.45, ccy)
        c.lineTo(ccx + R * 0.72, ccy + R * 0.7)
        c.closePath()
        c.fillStyle = rgba(ink, 0.9)
        c.fill()
        dot(c, ccx, ccy, R * 0.98, bg)
        c.strokeStyle = ink
        c.lineWidth = lw * 2
        c.beginPath()
        c.arc(ccx, ccy, R, 0, Math.PI * 2)
        c.stroke()
        c.fillStyle = ink
        c.fillRect(ccx - R, ccy - lw * 0.8, R * 2, lw * 1.6)
        text(c, num, ccx, ccy - R * 0.45, { size: R * 0.66, weight: 800, fam: 'cond', color: ink })
        text(c, `A-${tot}`, ccx, ccy + R * 0.45, { size: R * 0.4, weight: 700, fam: 'mono', color: rgba(ink, 0.8) })
        c.restore()
      }
      // 章节名：绘图笔从左往右画出来
      const title = m.s('text')
      const tx = x0 + PW * 0.355
      const tmax = PW * 0.58
      const ts0 = PH * 0.24
      const tw0 = measure(c, title, { size: ts0, weight: 800, fam: 'sans' })
      const ts = Math.min(ts0, (ts0 * tmax) / Math.max(1, tw0))
      const tw = measure(c, title, { size: ts, weight: 800, fam: 'sans' })
      const ty = y0 + PH * 0.42
      const kt = m.k(0.8, 0.9, E.io2)
      if (kt > 0) {
        clipRect(c, tx - ts * 0.1, ty - ts, (tw + ts * 0.2) * kt, ts * 2)
        text(c, title, tx, ty, { size: ts, weight: 800, fam: 'sans', color: 'rgba(0,0,0,0)', stroke: ink, sw: Math.max(1.2, ts * 0.035), align: 'left' })
        text(c, title, tx, ty, { size: ts, weight: 800, fam: 'sans', color: rgba(ink, clamp((kt - 0.6) * 2.5) * 0.95), align: 'left' })
        c.restore()
        if (kt < 1) {
          const pxp = tx + tw * kt
          dot(c, pxp, ty + Math.sin(m.t * 30) * ts * 0.3, lw * 3, '#FFFFFF')
          c.fillStyle = rgba(ink, 0.25)
          c.fillRect(pxp, y0 + PW * 0.02, lw, PH - PW * 0.04)
        }
      }
      // 尺寸标注线
      const kd = m.k(1.5, 0.5, E.out3)
      if (kd > 0) {
        const dy = ty - ts * 0.95
        const a0 = tx
        const a1 = tx + tw
        const ah = ts * 0.12
        c.save()
        c.globalAlpha *= kd
        c.fillStyle = rgba(ink, 0.8)
        c.fillRect(a0, dy - ah * 1.6, lw, ah * 3.2)
        c.fillRect(a1 - lw, dy - ah * 1.6, lw, ah * 3.2)
        c.restore()
        const mid = (a0 + a1) / 2
        polyline(c, [[mid, dy], [a0 + ah, dy]], kd, rgba(ink, 0.8), lw)
        polyline(c, [[mid, dy], [a1 - ah, dy]], kd, rgba(ink, 0.8), lw)
        if (kd > 0.9) {
          for (const [px, sgn] of [
            [a0, 1],
            [a1, -1]
          ]) {
            c.beginPath()
            c.moveTo(px, dy)
            c.lineTo(px + ah * 2 * sgn, dy - ah * 0.7)
            c.lineTo(px + ah * 2 * sgn, dy + ah * 0.7)
            c.closePath()
            c.fillStyle = rgba(ink, 0.9)
            c.fill()
          }
          const lab = `${Math.round(tw / u) * 10}`
          const lw2 = measure(c, lab, { size: ts * 0.24, weight: 700, fam: 'mono' })
          fillRR(c, mid - lw2 / 2 - ts * 0.1, dy - ts * 0.15, lw2 + ts * 0.2, ts * 0.3, 0, bg)
          text(c, lab, mid, dy, { size: ts * 0.24, weight: 700, fam: 'mono', color: ink })
        }
      }
      // 副标题
      const ks = m.k(1.6, 0.6, E.lin)
      if (ks > 0) text(c, typed(m.s('text2'), ks), tx, ty + ts * 0.85, { size: Math.max(u * 1.6, ts * 0.26), weight: 600, fam: 'mono', color: rgba(ink, 0.8), align: 'left', maxW: tmax })
      // 图签栏
      const kb = m.k(1.9, 0.5, E.out3)
      if (kb > 0) {
        const bw = PW * 0.4
        const bh = PH * 0.25
        const bx = x0 + PW * 0.98 - PW * 0.02 - bw
        const by = y0 + PH - PW * 0.02 - bh
        c.save()
        c.globalAlpha *= kb
        fillRR(c, bx, by, bw, bh, 0, rgba(shade(bg, -0.2), 0.6))
        strokeRR(c, bx, by, bw, bh, 0, rgba(ink, 0.7), lw * 1.3)
        c.fillStyle = rgba(ink, 0.5)
        c.fillRect(bx, by + bh / 2, bw, lw)
        c.fillRect(bx + bw * 0.5, by, lw, bh)
        const cs = bh * 0.2
        const cell = (k: string, v: string, cx: number, cy: number): void => {
          text(c, k, cx + bw * 0.03, cy + bh * 0.13, { size: cs * 0.7, weight: 700, fam: 'mono', color: rgba(ink, 0.55), align: 'left' })
          text(c, v, cx + bw * 0.03, cy + bh * 0.33, { size: cs * 1.05, weight: 800, fam: 'mono', color: ink, align: 'left', maxW: bw * 0.44 })
        }
        cell('SECTION', num, bx, by)
        cell('SHEET', `${num} / ${tot}`, bx + bw * 0.5, by)
        cell('SCALE', '1 : 1', bx, by + bh / 2)
        cell('REV', 'A', bx + bw * 0.5, by + bh / 2)
        c.restore()
      }
    }
  }),
  motion({
    id: 'chp-elevator',
    name: '电梯楼层章节',
    cat: 'chapter',
    sec: 5,
    build: 2.6,
    note: '一块拉丝不锈钢电梯面板：上面黑色点阵屏里琥珀色的上行箭头一直往上滚，楼层数字 1、2、3… 一层层跳到本章；下面一排楼层按钮，目标层被「按下」后亮起琥珀色光圈，到站时「叮」一声光环扩散、屏幕闪两下；底部铭牌写着「3F · 章节名」。职场晋升、阶段升级、闯关、分层讲解、写字楼 / 打工人 vlog',
    params: [P.text('num', '目标层', '3'), P.text('total', '按钮数', '6'), P.text('text', '章节名', '升职加薪'), P.accent('#FFB020'), ypos()],
    draw(m) {
      const { c, u, T, t } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFB020')
      const y = CY(m)
      const tot = clamp(Math.round(Number(m.s('total', '6')) || 6), 2, 9)
      const N = clamp(Math.round(Number(m.s('num', '3')) || 3), 1, tot)
      const PW = Math.min(z.W * (m.P ? 0.66 : 0.32), u * 50)
      const PH = PW * 1.28
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      const x0 = z.cx - PW / 2
      const y0 = y - PH / 2 + (1 - ka) * u * 20
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      // 拉丝钢板
      c.shadowColor = 'rgba(0,0,0,0.5)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      fillRR(c, x0, y0, PW, PH, PW * 0.04, lin(c, x0, 0, x0 + PW, 0, ['#9CA3AF', '#E5E7EB', '#B7BCC4', '#D9DCE1', '#8F959E']))
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      clipRect(c, x0, y0, PW, PH)
      for (let i = 0; i < 70; i++) {
        c.fillStyle = rgba(hash(i, 2) > 0.5 ? '#FFFFFF' : '#4B5563', 0.08 + hash(i, 3) * 0.08)
        c.fillRect(x0 + hash(i, 1) * PW, y0, Math.max(1, u * 0.08), PH)
      }
      c.restore()
      strokeRR(c, x0, y0, PW, PH, PW * 0.04, rgba('#374151', 0.6), Math.max(1, u * 0.2))
      // 点阵屏
      const dx = x0 + PW * 0.1
      const dy = y0 + PW * 0.1
      const dw = PW * 0.8
      const dh = PW * 0.38
      fillRR(c, dx, dy, dw, dh, PW * 0.03, lin(c, 0, dy, 0, dy + dh, ['#0B0B0E', '#17171C']))
      strokeRR(c, dx, dy, dw, dh, PW * 0.03, rgba('#000000', 0.6), Math.max(1, u * 0.25))
      const kf = m.k(0.6, Math.min(0.32 * N, 1.7), E.io2)
      const floor = 1 + Math.floor(kf * (N - 1) + 0.0001)
      const arrived = kf >= 1
      const tArr = 0.6 + Math.min(0.32 * N, 1.7)
      const flash = arrived && T - tArr < 0.5 ? (Math.floor((T - tArr) * 8) % 2 ? 0.35 : 1) : 1
      const cell = dh / 9
      const mx = (rows: string[], ox: number, oy: number, shift: number, on: number): void => {
        for (let r = 0; r < 7; r++) {
          const sr = r + shift
          const row = sr >= 0 && sr < rows.length ? rows[sr] : '00000'
          for (let q = 0; q < 5; q++) {
            const lit = row[q] === '1'
            dot(c, ox + q * cell + cell / 2, oy + r * cell + cell / 2, cell * 0.36, lit ? rgba(acc, on) : rgba(acc, 0.1))
          }
        }
      }
      const oy = dy + cell
      // 上行箭头：未到站时一直往上滚
      const sh = arrived ? 0 : (Math.floor(t * 9) % 10) - 2
      mx(DOT_UP, dx + cell * 1, oy, sh, 1)
      // 楼层号右对齐；个位数时十位不亮（电梯屏不显示前导 0）
      const fs = pad2(String(floor))
      if (floor >= 10) mx(DOT[fs[0]], dx + dw - cell * 12, oy, 0, flash)
      else mx([], dx + dw - cell * 12, oy, 0, 0)
      mx(DOT[fs[1]], dx + dw - cell * 6, oy, 0, flash)
      if (arrived) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        fillRR(c, dx, dy, dw, dh, PW * 0.03, rgba(acc, 0.06 * flash))
        c.restore()
      }
      // 按钮
      const cols = 3
      const rowsN = Math.ceil(tot / cols)
      const br = PW * 0.085
      const by0 = dy + dh + PW * 0.12
      const gapY = br * 2.6
      const kp = m.k(0.3, 0.2, E.out3)
      for (let i = 0; i < tot; i++) {
        const fl = i + 1
        const col = i % cols
        const row = rowsN - 1 - Math.floor(i / cols)
        const bx = x0 + PW * (0.22 + col * 0.28)
        const by = by0 + row * gapY + br
        const lit = fl === N && kp > 0
        const press = fl === N ? 1 - Math.sin(clamp((T - 0.3) / 0.2) * Math.PI) * 0.08 : 1
        dot(c, bx, by, br * 1.18 * press, lin(c, 0, by - br, 0, by + br, ['#6B7280', '#F3F4F6']))
        dot(c, bx, by, br * press, lin(c, 0, by - br, 0, by + br, ['#E5E7EB', '#9CA3AF']))
        if (lit) {
          c.save()
          c.globalCompositeOperation = 'lighter'
          c.strokeStyle = rgba(acc, 0.35)
          c.lineWidth = br * 0.35
          c.beginPath()
          c.arc(bx, by, br * 1.05, 0, Math.PI * 2)
          c.stroke()
          c.restore()
          c.strokeStyle = acc
          c.lineWidth = br * 0.12
          c.beginPath()
          c.arc(bx, by, br * 1.05, 0, Math.PI * 2)
          c.stroke()
          if (arrived) {
            const kr = clamp((T - tArr) / 0.8)
            if (kr < 1) {
              c.strokeStyle = rgba(acc, (1 - kr) * 0.8)
              c.lineWidth = br * 0.1
              c.beginPath()
              c.arc(bx, by, br * (1.1 + kr * 1.6), 0, Math.PI * 2)
              c.stroke()
            }
          }
        }
        text(c, String(fl), bx, by, { size: br * 0.9, weight: 800, fam: 'num', color: lit ? shade(acc, -0.25) : '#4B5563' })
      }
      // 铭牌
      const py = by0 + rowsN * gapY + PW * 0.04
      const ph = Math.max(PW * 0.16, y0 + PH - PW * 0.07 - py)
      fillRR(c, x0 + PW * 0.08, py, PW * 0.84, ph, PW * 0.02, lin(c, 0, py, 0, py + ph, ['#1F2329', '#0E1013']))
      const kt = m.k(tArr - 0.1, 0.5, E.out3)
      text(c, `${N}F · ${m.s('text')}`, z.cx, py + ph / 2, { size: Math.min(ph * 0.42, PW * 0.085), weight: 800, fam: 'sans', color: '#FFFFFF', a: 0.35 + kt * 0.65, maxW: PW * 0.76 })
      c.restore()
    }
  }),
  motion({
    id: 'chp-chalkboard',
    name: '黑板粉笔章节',
    cat: 'chapter',
    sec: 5,
    build: 2.6,
    note: '一块带木框和粉笔槽的墨绿黑板，板面留着没擦干净的旧粉笔痕；一支粉笔从左往右把「第 3 课」写出来（字迹有粉笔颗粒感、笔尖会掉粉末），接着黄粉笔在数字外画一个没完全闭合的圈，下面一道波浪下划线，再写一行章节名。网课 / 讲课、知识科普、学习方法、学校 / 老师 vlog、考试复习',
    params: [P.text('num', '第几课', '3'), P.text('head', '格式', '第 {n} 课'), P.text('text', '章节名', '函数的单调性'), P.color('board', '黑板色', '#22382E'), P.accent('#FDE68A'), ypos()],
    draw(m) {
      const { c, u, T } = m
      const z = zone(m)
      const bd = m.col('board', '#22382E')
      const acc = m.col('accent', '#FDE68A')
      const y = CY(m)
      const BW = Math.min(z.W * (m.P ? 0.94 : 0.58), u * 98)
      const BH = BW * (m.P ? 0.66 : 0.5)
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      const x0 = z.cx - BW / 2
      const y0 = y - BH / 2
      const fr = BW * 0.035
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(0, (1 - ka) * u * 16)
      // 木框
      c.shadowColor = 'rgba(0,0,0,0.5)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      fillRR(c, x0 - fr, y0 - fr, BW + fr * 2, BH + fr * 2, fr * 0.5, lin(c, 0, y0 - fr, 0, y0 + BH + fr, ['#9A6B3F', '#6E4523', '#8A5A30']))
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      fillRR(c, x0, y0, BW, BH, 2, radial(c, x0 + BW * 0.45, y0 + BH * 0.4, 0, BW * 0.75, [mixColor(bd, '#FFFFFF', 0.06), bd, shade(bd, -0.3)]))
      // 旧粉笔痕（擦过的雾）
      clipRect(c, x0, y0, BW, BH)
      for (let i = 0; i < 9; i++) {
        c.strokeStyle = rgba('#FFFFFF', 0.035 + hash(i, 4) * 0.03)
        c.lineWidth = BH * (0.08 + hash(i, 5) * 0.1)
        c.lineCap = 'round'
        c.beginPath()
        const sx = x0 + hash(i, 6) * BW
        const sy = y0 + hash(i, 7) * BH
        c.moveTo(sx, sy)
        c.quadraticCurveTo(sx + BW * 0.12, sy - BH * 0.1, sx + BW * (0.15 + hash(i, 8) * 0.2), sy + BH * 0.05)
        c.stroke()
      }
      c.restore()
      // 粉笔槽 + 一截粉笔 + 板擦
      const ty0 = y0 + BH + fr * 0.2
      fillRR(c, x0 + BW * 0.05, ty0, BW * 0.9, fr * 0.9, fr * 0.3, '#5A3A1E')
      fillRR(c, x0 + BW * 0.62, ty0 - fr * 0.25, BW * 0.06, fr * 0.45, fr * 0.2, '#F5F5F4')
      fillRR(c, x0 + BW * 0.74, ty0 - fr * 0.6, BW * 0.12, fr * 0.8, fr * 0.15, '#2B2F36')
      fillRR(c, x0 + BW * 0.74, ty0 - fr * 0.6, BW * 0.12, fr * 0.32, [fr * 0.15, fr * 0.15, 0, 0], '#C9A06A')
      // 粉笔字：写出来 + 颗粒
      const chalk = (s: string, x: number, yy: number, size: number, col: string, k: number, seed: number): number => {
        const o = { size, weight: 700, fam: 'kai' as const, align: 'left' as const }
        const sw = measure(c, s, o)
        if (k <= 0) return sw
        clipRect(c, x - size * 0.1, yy - size, (sw + size * 0.2) * k, size * 2)
        text(c, s, x, yy, { ...o, color: rgba(col, 0.92) })
        c.fillStyle = rgba(bd, 0.55)
        const nsp = Math.min(240, Math.round(sw / u) * 6)
        for (let i = 0; i < nsp; i++) {
          const s0 = u * (0.12 + hash(i, seed + 1) * 0.22)
          c.fillRect(x + hash(i, seed) * sw, yy - size * 0.5 + hash(i, seed + 2) * size, s0, s0)
        }
        c.restore()
        if (k < 1) {
          // 粉笔头 + 掉粉
          const px = x + sw * k
          const py = yy + Math.sin(T * 26) * size * 0.25
          c.save()
          c.translate(px, py)
          c.rotate(-0.7)
          fillRR(c, 0, -size * 0.07, size * 0.7, size * 0.14, size * 0.05, '#F5F5F4')
          c.restore()
          for (let i = 0; i < 6; i++) {
            const f = ((T * 2.2 + i / 6) % 1)
            dot(c, px - hash(i, seed + 9) * size * 0.3, py + f * size * 0.9, u * 0.18, rgba('#FFFFFF', (1 - f) * 0.6))
          }
        }
        return sw
      }
      const head = m.s('head', '第 {n} 课').replace('{n}', m.s('num', '1'))
      const hs0 = BH * 0.3
      const hw0 = measure(c, head, { size: hs0, weight: 700, fam: 'kai' })
      const hs = Math.min(hs0, (hs0 * BW * 0.7) / Math.max(1, hw0))
      const hy = y0 + BH * 0.36
      const k1 = m.k(0.45, 0.9, E.io2)
      const hw = measure(c, head, { size: hs, weight: 700, fam: 'kai' })
      const hx = z.cx - hw / 2
      chalk(head, hx, hy, hs, '#FFFFFF', k1, 11)
      // 黄粉笔圈住编号（没完全闭合的圈）+ 波浪线
      const kc = m.k(1.4, 0.55, E.io2)
      if (kc > 0) {
        const numStr = m.s('num', '1')
        const pre = head.indexOf(numStr)
        const before = pre > 0 ? measure(c, head.slice(0, pre), { size: hs, weight: 700, fam: 'kai' }) : 0
        const nw = Math.max(hs * 0.6, measure(c, numStr, { size: hs, weight: 700, fam: 'kai' }))
        const ncx = hx + before + nw / 2
        const pts: Array<[number, number]> = []
        for (let i = 0; i <= 40; i++) {
          const a = -Math.PI * 0.75 + (i / 40) * Math.PI * 2.15
          const rr = 1 + Math.sin(i * 0.9) * 0.03
          pts.push([ncx + Math.cos(a) * (nw * 0.85 + hs * 0.2) * rr, hy + Math.sin(a) * hs * 0.62 * rr])
        }
        polyline(c, pts, kc, rgba(acc, 0.9), Math.max(2, hs * 0.05), true)
      }
      const kw = m.k(1.8, 0.45, E.out3)
      if (kw > 0) {
        const wy = hy + hs * 0.72
        const pts: Array<[number, number]> = []
        for (let i = 0; i <= 30; i++) pts.push([hx + (hw * i) / 30, wy + Math.sin(i * 1.3) * hs * 0.05])
        polyline(c, pts, kw, rgba(acc, 0.85), Math.max(1.5, hs * 0.035), true)
      }
      // 章节名
      const title = m.s('text')
      if (title) {
        const ts0 = BH * 0.13
        const tw0 = measure(c, title, { size: ts0, weight: 700, fam: 'kai' })
        const ts = Math.min(ts0, (ts0 * BW * 0.8) / Math.max(1, tw0))
        const tw = measure(c, title, { size: ts, weight: 700, fam: 'kai' })
        chalk(title, z.cx - tw / 2, y0 + BH * 0.78, ts, '#FFFFFF', m.k(2.1, 0.8, E.lin), 31)
      }
      c.restore()
    }
  }),
  motion({
    id: 'chp-ribbon-bookmark',
    name: '书签丝带章节',
    cat: 'chapter',
    sec: 6,
    build: 1.4,
    note: '一条缎面书签丝带从画面上边沿垂下来（燕尾剪口、两侧金线缝边、缎面高光），落下时像钟摆一样轻轻晃几下停稳；丝带上竖排写着「CH.」+ 大号章节号，菱形分隔下面是竖排的章节名。可放左上 / 右上常驻，不挡人脸。读书分享、文艺 vlog、知识连载、小说 / 故事章节、课程目录',
    params: [
      P.text('num', '编号', '3'),
      P.text('text', '章节名', '雨夜来信'),
      P.pick('side', '位置', 'r', [
        ['l', '左上'],
        ['r', '右上']
      ]),
      P.color('ribbon', '丝带色', '#9F1239'),
      P.accent('#E8C77A')
    ],
    draw(m) {
      const { c, u, h, T } = m
      const z = zone(m)
      const rib = m.col('ribbon', '#9F1239')
      const gold = m.col('accent', '#E8C77A')
      const rw = m.P ? u * 13 : u * 12.5
      const right = m.s('side', 'r') !== 'l'
      const cx = right ? z.R - rw * 0.9 : z.L + rw * 0.9
      const chars = Array.from(m.s('text')).slice(0, 7)
      const y1 = m.P ? h * 0.13 : h * 0.05
      const ls = rw * 0.17
      const ns = rw * 0.56
      const cs = rw * 0.4
      const step = cs * 1.18
      const notch = rw * 0.42
      const RH = y1 + ls * 1.6 + ns * 1.05 + rw * 0.35 + chars.length * step + rw * 0.25 + notch
      const kd = m.k(0, 0.75, E.out3)
      if (kd <= 0) return
      const len = RH * kd
      // 钟摆：落下后晃几下衰减
      const sw = T > 0.5 ? Math.sin((T - 0.5) * 7) * 0.05 * Math.exp(-(T - 0.5) * 2.2) : 0
      c.save()
      c.translate(cx, 0)
      c.rotate(sw)
      c.save()
      c.beginPath()
      c.rect(-rw, -u, rw * 2, len + u)
      c.clip()
      const path = (): void => {
        c.beginPath()
        c.moveTo(-rw / 2, -u)
        c.lineTo(rw / 2, -u)
        c.lineTo(rw / 2, RH)
        c.lineTo(0, RH - notch)
        c.lineTo(-rw / 2, RH)
        c.closePath()
      }
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = u * 2.4
      c.shadowOffsetX = u * 0.4
      c.shadowOffsetY = u * 0.6
      path()
      c.fillStyle = lin(c, -rw / 2, 0, rw / 2, 0, [shade(rib, -0.3), shade(rib, 0.05), mixColor(rib, '#FFFFFF', 0.28), rib, shade(rib, -0.35)])
      c.fill()
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetX = 0
      c.shadowOffsetY = 0
      // 金线缝边
      c.save()
      c.setLineDash([rw * 0.07, rw * 0.06])
      c.strokeStyle = rgba(gold, 0.85)
      c.lineWidth = Math.max(1, rw * 0.022)
      const ix = rw / 2 - rw * 0.1
      c.beginPath()
      c.moveTo(-ix, 0)
      c.lineTo(-ix, RH - notch * 0.42)
      c.lineTo(0, RH - notch - rw * 0.12)
      c.lineTo(ix, RH - notch * 0.42)
      c.lineTo(ix, 0)
      c.stroke()
      c.restore()
      // 缎面流光
      sheen(c, -rw / 2, 0, rw, RH, ((T * 0.35) % 1.6) - 0.3, 0, 'rgba(255,255,255,0.12)', 0.4)
      // 文字
      const kt = m.k(0.55, 0.6, E.out3)
      let yy = y1 + ls * 0.8
      text(c, 'CH.', 0, yy, { size: ls, weight: 700, fam: 'serif', ls: ls * 0.2, color: gold, a: kt })
      yy += ls * 0.8 + ns * 0.55
      text(c, pad2(m.s('num', '1')), 0, yy, { size: ns, weight: 700, fam: 'serif', color: '#FFFFFF', a: kt, maxW: rw * 0.78, shadow: 'rgba(0,0,0,0.35)', blur: ns * 0.1 })
      yy += ns * 0.5 + rw * 0.2
      c.save()
      c.globalAlpha *= kt
      c.translate(0, yy)
      c.rotate(Math.PI / 4)
      c.fillStyle = gold
      c.fillRect(-rw * 0.05, -rw * 0.05, rw * 0.1, rw * 0.1)
      c.restore()
      yy += rw * 0.15 + step * 0.5
      chars.forEach((ch, i) => {
        const ki = m.k(0.75 + i * 0.07, 0.4, E.out3)
        text(c, ch, 0, yy + i * step + (1 - ki) * cs * 0.3, { size: cs, weight: 700, fam: 'serif', color: '#FFF7EA', a: ki })
      })
      c.restore()
      c.restore()
    }
  }),
  motion({
    id: 'chp-cinema-letterbox',
    name: '电影宽银幕章节',
    cat: 'chapter',
    sec: 5,
    build: 2.0,
    exit: 0.6,
    exitMode: 'self',
    note: '电影感分幕：上下黑边缓缓压进来把画面裁成 2.39:1 宽银幕，左下角先出现字距极宽、慢慢收拢的「CHAPTER THREE」，一根细线向右延伸，接着衬线大字章节名从模糊的透明度里浮出来，再一行斜体副标题；结束时黑边退回去。电影感 vlog、纪录片、人物故事、品牌短片、旅行大片',
    params: [P.text('num', '编号', '3'), P.text('text', '章节名', '归途'), P.text('text2', '副标题', 'the road back home'), P.accent('#E8C77A')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#E8C77A')
      const kin = m.k(0, 0.9, E.io3)
      if (kin <= 0) return
      const kout = E.in3(m.X)
      const kb = kin * (1 - kout)
      const bar = m.P ? h * 0.12 : Math.max(h * 0.08, (h - w / 2.39) / 2)
      const bh = bar * kb
      c.fillStyle = '#050505'
      c.fillRect(0, 0, w, bh)
      c.fillRect(0, h - bh, w, bh)
      const ka = (1 - clamp(m.X * 2.5)) * 1
      if (ka <= 0) return
      const n = Number(m.s('num', '1'))
      const word = Number.isInteger(n) && n >= 1 && n <= 20 ? EN_NUM[n - 1] : m.s('num', '1')
      const x = z.L + (m.P ? 0 : w * 0.02)
      const base = m.P ? h * 0.62 : h - bar - h * 0.1
      const ls0 = m.P ? u * 2.9 : u * 2.5
      const k1 = m.k(0.7, 1.4, E.out3)
      const ts = m.P ? u * 11 : u * 9.5
      const title = m.s('text')
      // 底部暗晕保证字可读
      c.save()
      c.globalAlpha *= ka * clamp(k1 * 2)
      c.fillStyle = lin(c, 0, base - ts * 2.2, 0, base + ts * 1.6, [rgba('#000000', 0), rgba('#000000', 0.45), rgba('#000000', 0)])
      c.fillRect(0, base - ts * 2.2, w, ts * 3.8)
      c.restore()
      text(c, `CHAPTER ${word}`, x, base - ts * 1.35, { size: ls0, weight: 600, fam: 'en', ls: lerp(ls0 * 1.6, ls0 * 0.55, k1), color: rgba('#FFFFFF', 0.85), align: 'left', a: ka * clamp(k1 * 3) })
      const kl = m.k(1.0, 0.9, E.io3)
      if (kl > 0) {
        c.fillStyle = rgba(acc, 0.9 * ka)
        c.fillRect(x, base - ts * 0.95, z.W * 0.32 * kl, Math.max(1, u * 0.18))
      }
      const kt = m.k(1.2, 1.0, E.out3)
      if (title && kt > 0) text(c, title, x, base - ts * 0.2 + (1 - kt) * u * 1.5, { size: ts, weight: 600, fam: 'serif', ls: ts * 0.06, color: '#FFFFFF', align: 'left', a: ka * kt, maxW: z.W * 0.9, shadow: 'rgba(0,0,0,0.4)', blur: ts * 0.2 })
      const ks = m.k(1.6, 0.9, E.out3)
      const sub = m.s('text2')
      if (sub && ks > 0) text(c, sub, x, base + ts * 0.62, { size: ts * 0.3, weight: 400, fam: 'serif', italic: true, ls: ts * 0.02, color: rgba(acc, 0.95), align: 'left', a: ka * ks, maxW: z.W * 0.9 })
    }
  })
  // C-NEXT
]

export const CHAPTER: MotionAssetDef[] = [...CHAPTER_A, ...CHAPTER_B, ...CHAPTER_C]
