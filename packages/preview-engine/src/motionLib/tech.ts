/**
 * 题材动效 · 科技（te-）：数码测评、开箱、参数对比、AI 工具教程、发布会解读常用包装。
 * 每个都是独立设计（发布会舞台、翻牌价格、芯片走线、代码编辑器、终端、测速表、通知横幅……），
 * 视觉统一在深色玻璃 + 霓虹强调色上。参数名避开外层通用控制（见 kit RESERVED_PARAM_KEYS）。
 */
import type { MotionAssetDef } from '../motion'
import {
  E,
  HALO,
  P,
  TAU,
  clamp,
  dot,
  fillRR,
  fract,
  glass,
  glow,
  hash,
  lerp,
  lin,
  line,
  measure,
  motion,
  pill,
  radial,
  rgba,
  rr,
  setFont,
  shade,
  shadow,
  shakeAt,
  noShadow,
  strokeRR,
  text,
  zone,
  type C
} from './kit'

const INK = '#05070D'
const CYAN = '#00E5FF'
const GREEN = '#22C55E'
const RED = '#EF4444'

/** 按「;；|\n」切条目 */
const items = (s: string, n = 8): string[] =>
  s
    .split(/[;；|\n]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, n)

/** 「键:值」拆成两半（中英文冒号都行） */
const kv = (s: string): [string, string] => {
  const i = s.search(/[:：]/)
  return i < 0 ? [s, ''] : [s.slice(0, i).trim(), s.slice(i + 1).trim()]
}

/** 手机外形（圆角机身 + 屏幕 + 灵动岛），返回屏幕区域 */
function phone(c: C, x: number, y: number, w: number, h: number, o: { body?: string | CanvasGradient; screen?: string | CanvasGradient; edge?: string } = {}): [number, number, number, number] {
  const r = w * 0.16
  shadow(c, 'rgba(0,0,0,0.5)', w * 0.12, w * 0.04)
  fillRR(c, x, y, w, h, r, o.body ?? lin(c, x, y, x + w, y + h, ['#3B4150', '#1A1D25', '#2A2F3A']))
  noShadow(c)
  strokeRR(c, x + 1, y + 1, w - 2, h - 2, r, o.edge ?? 'rgba(255,255,255,0.18)', 1)
  const b = w * 0.04
  const sx = x + b
  const sy = y + b
  const sw = w - b * 2
  const sh = h - b * 2
  fillRR(c, sx, sy, sw, sh, r - b, o.screen ?? '#000000')
  fillRR(c, x + w / 2 - w * 0.13, sy + w * 0.035, w * 0.26, w * 0.075, w * 0.04, '#000000')
  return [sx, sy, sw, sh]
}

/** 分格翻牌的一个字：上下两半 + 中缝，k 0..1 翻到下一个字 */
function flapChar(c: C, x: number, y: number, cw: number, chh: number, from: string, to: string, k: number, size: number, col: string): void {
  const r = cw * 0.1
  const half = chh / 2
  const face = (s: string, top: boolean): void => {
    c.save()
    c.beginPath()
    c.rect(x, top ? y : y + half, cw, half)
    c.clip()
    fillRR(c, x, y, cw, chh, r, lin(c, 0, y, 0, y + chh, ['#20242C', '#14171C', '#1B1E25']))
    text(c, s, x + cw / 2, y + half + size * 0.04, { size, weight: 800, fam: 'num', color: col })
    c.restore()
  }
  // 静态：上半已经是新字（翻页后露出来），下半在翻页盖下来之前还是旧字
  face(k > 0 ? to : from, true)
  face(k >= 1 ? to : from, false)
  if (k > 0 && k < 1) {
    // 翻动的那一片：前半程是旧字的上半往下折，后半程是新字的下半落下
    const a = k < 0.5 ? 1 - k * 2 : (k - 0.5) * 2
    c.save()
    c.translate(0, y + half)
    c.scale(1, a)
    c.translate(0, -(y + half))
    c.beginPath()
    c.rect(x, k < 0.5 ? y : y + half, cw, half)
    c.clip()
    fillRR(c, x, y, cw, chh, r, lin(c, 0, y, 0, y + chh, k < 0.5 ? ['#2A2F38', '#1A1D23'] : ['#14171C', '#20242C']))
    text(c, k < 0.5 ? from : to, x + cw / 2, y + half + size * 0.04, { size, weight: 800, fam: 'num', color: col })
    c.restore()
    c.fillStyle = `rgba(0,0,0,${0.35 * (1 - a)})`
    c.fillRect(x, k < 0.5 ? y + half : y, cw, half)
  }
  c.fillStyle = 'rgba(0,0,0,0.75)'
  c.fillRect(x, y + half - 1, cw, 2)
  dot(c, x + cw * 0.04, y + half, cw * 0.035, '#3A3F48')
  dot(c, x + cw * 0.96, y + half, cw * 0.035, '#3A3F48')
}

/** 桌面应用窗口：圆角深色底 + 标题栏三色灯 + 居中标题，返回内容区起点 y */
function appWin(c: C, x: number, y: number, W: number, H: number, bar: number, title: string, o: { bg?: string; barBg?: string } = {}): number {
  const r = bar * 0.45
  shadow(c, 'rgba(0,0,0,0.55)', bar * 1.2, bar * 0.3)
  fillRR(c, x, y, W, H, r, o.bg ?? '#1E1F24')
  noShadow(c)
  c.save()
  rr(c, x, y, W, H, r)
  c.clip()
  c.fillStyle = o.barBg ?? '#2A2C33'
  c.fillRect(x, y, W, bar)
  c.restore()
  line(c, x, y + bar, x + W, y + bar, 'rgba(0,0,0,0.5)', 1)
  strokeRR(c, x + 0.5, y + 0.5, W - 1, H - 1, r, 'rgba(255,255,255,0.1)', 1)
    ;['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => dot(c, x + bar * (0.6 + i * 0.55), y + bar / 2, bar * 0.17, col))
  text(c, title, x + W / 2, y + bar / 2, { size: bar * 0.38, weight: 600, color: 'rgba(255,255,255,0.55)', maxW: W * 0.5 })
  return y + bar
}

/** 四角星（完成、闪光点缀） */
function star4(c: C, x: number, y: number, r: number, col: string): void {
  c.beginPath()
  c.moveTo(x, y - r)
  c.quadraticCurveTo(x, y, x + r, y)
  c.quadraticCurveTo(x, y, x, y + r)
  c.quadraticCurveTo(x, y, x - r, y)
  c.quadraticCurveTo(x, y, x, y - r)
  c.fillStyle = col
  c.fill()
}

/** 对勾一笔 */
function tick(c: C, x: number, y: number, s: number, col: string, lw: number): void {
  c.save()
  c.strokeStyle = col
  c.lineWidth = lw
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.beginPath()
  c.moveTo(x - s * 0.3, y)
  c.lineTo(x - s * 0.08, y + s * 0.24)
  c.lineTo(x + s * 0.34, y - s * 0.28)
  c.stroke()
  c.restore()
}

/** One Dark 配色的简易语法着色：返回 [片段, 颜色] */
const KW = new Set(['const', 'let', 'var', 'function', 'return', 'await', 'async', 'import', 'from', 'export', 'default', 'if', 'else', 'for', 'of', 'in', 'new', 'class', 'extends', 'true', 'false', 'null', 'def', 'self', 'while', 'try', 'catch', 'type', 'interface', 'print', 'with', 'as', 'None', 'True', 'False'])
function tokens(s: string): Array<[string, string]> {
  const out: Array<[string, string]> = []
  const re = /(\/\/.*$|#.*$)|('[^']*'?|"[^"]*"?|`[^`]*`?)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$]*)|(\s+)|(.)/g
  let mm: RegExpExecArray | null
  while ((mm = re.exec(s))) {
    const t = mm[0]
    let col = '#ABB2BF'
    if (mm[1]) col = '#5C6370'
    else if (mm[2]) col = '#98C379'
    else if (mm[3]) col = '#D19A66'
    else if (mm[4]) col = KW.has(t) ? '#C678DD' : s[re.lastIndex] === '(' ? '#61AFEF' : /^[A-Z]/.test(t) ? '#E5C07B' : '#E06C75'
    else if (mm[6]) col = /[=><+\-*!&]/.test(t) ? '#56B6C2' : '#ABB2BF'
    out.push([t, col])
  }
  return out
}

const TECH_A: MotionAssetDef[] = [
  motion({
    id: 'te-launch-title',
    name: '发布大题',
    cat: 'tech',
    sec: 6,
    build: 2.2,
    note: '发布会舞台大标题：画面压成深蓝黑，一道横向光束从左扫到右点亮舞台，标题用银白金属渐变一层层显出来（字下有镜面倒影渐隐到地面），上方小字发布会名带宽字距，一条细青色光线从中间向两边拉开，最后一道斜向反光掠过标题。新品发布、观点开场、年度总结用',
    params: [P.text('text', '标题', '重新定义轻薄旗舰'), P.text('sub', '眉题', 'AERO LAUNCH EVENT · 2026'), P.accent(CYAN)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', CYAN)
      const kd = m.k(0, 0.8, E.out2)
      if (kd <= 0) return
      c.fillStyle = rgba('#03050B', 0.72 * kd)
      c.fillRect(0, 0, w, h)
      const cy = m.P ? h * 0.42 : h * 0.47
      // 舞台光束
      const kb = m.k(0.2, 1.2, E.io3)
      const bx = lerp(-w * 0.3, w * 1.3, kb)
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.fillStyle = radial(c, w / 2, cy, 0, Math.max(w, h) * 0.6, [rgba(acc, 0.18 * kd), rgba(acc, 0.04 * kd), 'rgba(0,0,0,0)'])
      c.fillRect(0, 0, w, h)
      if (kb > 0 && kb < 1) {
        c.fillStyle = lin(c, bx - w * 0.25, 0, bx + w * 0.25, 0, ['rgba(255,255,255,0)', rgba('#BFEFFF', 0.22), 'rgba(255,255,255,0)'])
        c.fillRect(0, cy - h * 0.2, w, h * 0.4)
      }
      c.restore()
      const s = m.s('text')
      const ts0 = m.P ? u * 11 : u * 10
      const ts = Math.min(ts0, (ts0 * z.W) / Math.max(1, measure(c, s, { size: ts0, weight: 900, ls: ts0 * 0.04 })))
      const kt = m.k(0.6, 1.1, E.out3)
      const metal = lin(c, 0, cy - ts / 2, 0, cy + ts / 2, ['#FFFFFF', '#DDE4EE', '#8C96A6', '#E9EEF5'])
      // 倒影：翻转后字的下沿贴着原字下沿，用竖向渐变让它往下淡出（不用遮罩带，免得出现硬边）
      c.save()
      c.translate(0, cy * 2 + ts * 1.1)
      c.scale(1, -1)
      text(c, s, w / 2, cy, { size: ts, weight: 900, color: lin(c, 0, cy - ts * 0.5, 0, cy + ts * 0.5, ['rgba(220,230,245,0)', 'rgba(220,230,245,0.28)']), a: kt, ls: ts * 0.04 })
      c.restore()
      // 逐层显出：自下而上的遮罩
      c.save()
      c.beginPath()
      c.rect(0, cy + ts * 0.6 - ts * 1.3 * kt, w, ts * 1.3 * kt + 1)
      c.clip()
      text(c, s, w / 2, cy + (1 - kt) * ts * 0.15, { size: ts, weight: 900, color: metal, ls: ts * 0.04, shadow: rgba(acc, 0.35), blur: ts * 0.25 })
      c.restore()
      // 反光
      const ks = m.k(1.8, 0.9, E.io2)
      if (ks > 0 && ks < 1) {
        const tw = measure(c, s, { size: ts, weight: 900, ls: ts * 0.04 })
        const gx = w / 2 - tw / 2 + tw * (ks * 1.4 - 0.2)
        c.save()
        c.globalCompositeOperation = 'lighter'
        text(c, s, w / 2, cy, { size: ts, weight: 900, ls: ts * 0.04, color: lin(c, gx - ts, cy - ts, gx + ts * 0.4, cy + ts, ['rgba(255,255,255,0)', 'rgba(255,255,255,0.75)', 'rgba(255,255,255,0)']) })
        c.restore()
      }
      // 光线 + 眉题
      const kl = m.k(0.9, 0.9, E.out4)
      const lw = z.W * 0.5 * kl
      line(c, w / 2 - lw, cy - ts * 0.95, w / 2 + lw, cy - ts * 0.95, rgba(acc, 0.9), Math.max(1, u * 0.18))
      c.save()
      c.globalCompositeOperation = 'lighter'
      glow(c, w / 2, cy - ts * 0.95, u * 6 * kl, acc, 0.5)
      c.restore()
      const ss = ts * 0.2
      text(c, m.s('sub'), w / 2, cy - ts * 1.25, { size: ss, weight: 700, fam: 'en', color: rgba('#DDEBFF', 0.85), a: m.k(1.1, 0.7), ls: ss * 0.45, maxW: z.W })
    }
  }),

  motion({
    id: 'te-price-flip',
    name: '价格翻牌',
    cat: 'tech',
    sec: 6,
    build: 2.8,
    note: '机场翻牌式价格揭晓：深色金属翻牌器一格一格「哗啦啦」翻动（上下两半、中缝、翻页阴影都有），从 0 翻到最终价格，每一位停下的时间错开；上方一行小字写版本，原价被一道红线划掉，右上角弹出一枚霓虹「省 xx」标签。首发价、到手价、国补价揭晓用',
    params: [P.text('text', '标题', 'Pro Max 到手价'), P.text('price', '价格', '¥6,499'), P.text('was', '原价（可空）', '¥7,999'), P.text('sub', '版本', '12+512GB · 国补后'), P.accent('#39FF14')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#39FF14')
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const price = Array.from(m.s('price'))
      const n = Math.max(1, price.length)
      const cw0 = m.P ? u * 12 : u * 10
      const gap = cw0 * 0.1
      const cw = Math.min(cw0, (z.W * 0.92 - gap * (n - 1)) / n)
      const chh = cw * 1.45
      const tot = cw * n + gap * (n - 1)
      const x0 = w / 2 - tot / 2
      const y0 = (m.P ? h * 0.42 : h * 0.5) - chh / 2
      const pw = tot + cw * 0.8
      const ph = chh + cw * 2.4
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, w / 2 - pw / 2, y0 - cw * 1.4, pw, ph, cw * 0.25, { a: 0.85, tint: '#0B0E14', edge: rgba(acc, 0.35) })
      c.restore()
      const ts = cw * 0.34
      text(c, m.s('text'), w / 2 - pw / 2 + cw * 0.4, y0 - cw * 0.85, { size: ts, weight: 800, color: '#FFFFFF', align: 'left', a: kIn, maxW: pw * 0.6 })
      text(c, m.s('sub'), w / 2 - pw / 2 + cw * 0.4, y0 - cw * 0.4, { size: ts * 0.62, weight: 700, color: 'rgba(255,255,255,0.6)', align: 'left', a: kIn, maxW: pw * 0.6 })
      const digits = '0123456789'
      price.forEach((ch, i) => {
        const x = x0 + i * (cw + gap)
        const isD = digits.includes(ch)
        const stopT = 0.7 + i * 0.22 + (isD ? Number(ch) * 0.03 : 0)
        const flips = isD ? 8 + Number(ch) : 0
        let from = ch
        let to = ch
        let k = 1
        if (isD && m.T < stopT) {
          const per = 0.07
          const f = Math.max(0, flips - (stopT - m.T) / per)
          const idx = Math.floor(f)
          from = String((idx + 10 - (flips % 10) + Number(ch)) % 10)
          to = String((idx + 11 - (flips % 10) + Number(ch)) % 10)
          k = fract(f)
          if (m.T < 0.6) {
            from = '0'
            to = '0'
            k = 1
          }
        }
        const done = !isD || m.T >= stopT
        flapChar(c, x, y0, cw, chh, from, to, k, cw * 1.05, done && isD ? '#FFFFFF' : isD ? '#C9D2E0' : rgba(acc, 0.95))
        if (done && isD && m.T < stopT + 0.25) {
          c.save()
          c.globalCompositeOperation = 'lighter'
          glow(c, x + cw / 2, y0 + chh / 2, cw, acc, 0.35 * (1 - (m.T - stopT) / 0.25))
          c.restore()
        }
      })
      const lastT = 0.7 + (n - 1) * 0.22 + 0.3
      const was = m.s('was')
      if (was) {
        const kw = m.k(0.5, 0.5)
        const wy = y0 + chh + cw * 0.55
        const ws = ts * 0.75
        const ww = measure(c, `原价 ${was}`, { size: ws, weight: 700, fam: 'num' })
        const wx = w / 2 - pw / 2 + cw * 0.4
        text(c, `原价 ${was}`, wx, wy, { size: ws, weight: 700, fam: 'num', color: 'rgba(255,255,255,0.55)', align: 'left', a: kw })
        const kx = m.k(lastT, 0.4, E.out3)
        line(c, wx - ws * 0.2, wy, wx + (ww + ws * 0.4) * kx, wy, RED, Math.max(1.5, u * 0.3))
        // 省多少
        const pv = Number(m.s('price').replace(/[^\d.]/g, ''))
        const wv = Number(was.replace(/[^\d.]/g, ''))
        const kb = m.k(lastT + 0.2, 0.5, E.outBack)
        if (kb > 0 && wv > pv && pv > 0) {
          const bx = w / 2 + pw / 2 - cw * 0.3
          const by = y0 - cw * 1.4
          c.save()
          c.translate(bx, by)
          c.rotate(0.12)
          c.scale(kb, kb)
          shadow(c, rgba(acc, 0.8), cw * 0.4)
          const lab = `省 ¥${Math.round(wv - pv).toLocaleString('en-US')}`
          const lw = measure(c, lab, { size: ts * 0.8, weight: 900 }) + ts
          fillRR(c, -lw, -ts * 0.7, lw, ts * 1.4, ts * 0.7, acc)
          noShadow(c)
          text(c, lab, -lw / 2, 0, { size: ts * 0.8, weight: 900, color: INK })
          c.restore()
        }
      }
    }
  }),

  motion({
    id: 'te-spec-card',
    name: '参数标注',
    cat: 'tech',
    sec: 7,
    build: 3,
    note: '产品参数引线标注：一台手机线稿（发光描边）立在一侧，屏幕里一层流动的渐变；四个参数依次从机身上的对应位置（芯片、屏幕、摄像头、电池）拉出一根折线引线，引线末端展开一张小玻璃卡：上面小字参数名、下面大字参数值，引线起点有一颗脉冲亮点。新机参数、电脑配置、硬件讲解用',
    params: [P.text('title', '标题', '核心参数一屏看懂'), P.text('data', '参数（名:值；分号分隔）', '芯片:Snapdragon 8 Gen 4；屏幕:2K 120Hz OLED；影像:5000 万三摄；续航:5500mAh + 120W'), P.accent('#2D7BFF')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#2D7BFF')
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const rows = items(m.s('data'), 4).map(kv)
      const ph = m.P ? h * 0.42 : h * 0.66
      const pw = ph * 0.48
      const px = m.P ? w * 0.08 : w * 0.2
      const py = (m.P ? h * 0.47 : h * 0.54) - ph / 2 + (1 - kIn) * u * 5
      c.save()
      c.globalAlpha = m.A * kIn
      const [sx, sy, sw, sh] = phone(c, px, py, pw, ph, { body: lin(c, px, py, px + pw, py + ph, ['#1B2230', '#0C1018']), edge: rgba(acc, 0.8) })
      c.save()
      rr(c, sx, sy, sw, sh, pw * 0.12)
      c.clip()
      const g = fract(m.t * 0.08)
      c.fillStyle = lin(c, sx, sy + sh * (g - 0.5), sx + sw, sy + sh * (g + 0.5), [shade(acc, -0.55), shade(acc, -0.1), '#7B3FE4', shade(acc, -0.6)])
      c.fillRect(sx, sy, sw, sh)
      c.restore()
      c.restore()
      // 引线锚点（相对机身）：芯片 / 屏幕 / 摄像头 / 电池
      // 按参数名找机身上的位置，再按位置从上到下排卡片，引线就不会交叉
      const spots: Array<[RegExp, number, number]> = [
        [/影像|相机|摄|镜头|camera/i, 0.3, 0.09],
        [/屏|显示|screen/i, 0.62, 0.26],
        [/芯片|处理器|cpu|soc|性能/i, 0.5, 0.46],
        [/续航|电池|充电|battery/i, 0.5, 0.74]
      ]
      const used = new Set<number>()
      const anchorOf = rows.map(([lab]) => {
        let j = spots.findIndex((s, si) => !used.has(si) && s[0].test(lab))
        if (j < 0) j = spots.findIndex((_, si) => !used.has(si))
        used.add(j)
        return j
      })
      const order = rows.map((_, i) => i).sort((a, b) => spots[anchorOf[a]][2] - spots[anchorOf[b]][2])
      const slotOf = new Map(order.map((ri, slot) => [ri, slot]))
      const anchors: Array<[number, number]> = rows.map((_, i) => [spots[anchorOf[i]][1], spots[anchorOf[i]][2]])
      const cardW = m.P ? z.R - (px + pw) - u * 9 : z.W * 0.36
      const fs = m.P ? u * 2.6 : u * 2.1
      const cardH = fs * 3.4
      rows.forEach(([lab, val], i) => {
        const ki = m.k(0.6 + i * 0.4, 0.6, E.out3)
        if (ki <= 0) return
        const [ax, ay] = anchors[i % anchors.length]
        const x1 = px + pw * ax
        const y1 = py + ph * ay
        const cx = m.P ? px + pw + u * 7 : px + pw + u * 16
        const slot = slotOf.get(i) ?? i
        const cy = m.P ? py + ph * (0.04 + slot * 0.25) : py + ph * (0.06 + slot * 0.24)
        const elbow = cx - u * 4
        const pts: Array<[number, number]> = [
          [x1, y1],
          [elbow, cy + cardH / 2],
          [cx, cy + cardH / 2]
        ]
        const kl = clamp(ki * 1.6)
        const segA = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1])
        const segB = pts[2][0] - pts[1][0]
        const L = (segA + segB) * kl
        shadow(c, 'rgba(0,0,0,0.6)', u * 0.6)
        c.strokeStyle = rgba(acc, 0.95)
        c.lineWidth = Math.max(1.2, u * 0.2)
        c.beginPath()
        c.moveTo(x1, y1)
        if (L <= segA) c.lineTo(lerp(x1, pts[1][0], L / segA), lerp(y1, pts[1][1], L / segA))
        else {
          c.lineTo(pts[1][0], pts[1][1])
          c.lineTo(pts[1][0] + (L - segA), pts[1][1])
        }
        c.stroke()
        noShadow(c)
        const pulse = fract(m.t * 0.8 + i * 0.25)
        c.strokeStyle = rgba(acc, 1 - pulse)
        c.lineWidth = Math.max(1, u * 0.2)
        c.beginPath()
        c.arc(x1, y1, u * (0.8 + pulse * 2.5), 0, TAU)
        c.stroke()
        dot(c, x1, y1, u * 0.8, '#FFFFFF')
        const kc = clamp(ki * 1.6 - 0.6)
        if (kc > 0) {
          c.save()
          c.globalAlpha = m.A * kc
          glass(c, cx, cy, cardW * E.out3(kc), cardH, fs * 0.4, { a: 0.85, tint: '#0B111C', edge: rgba(acc, 0.5) })
          c.restore()
          text(c, lab, cx + fs * 0.7, cy + cardH * 0.3, { size: fs * 0.75, weight: 700, color: rgba(acc, 1), align: 'left', a: kc, maxW: cardW - fs * 1.2 })
          text(c, val, cx + fs * 0.7, cy + cardH * 0.66, { size: fs * 1.1, weight: 800, color: '#FFFFFF', align: 'left', a: kc, maxW: cardW - fs * 1.2 })
        }
      })
      const ts = m.P ? u * 4.4 : u * 3.4
      text(c, m.s('title'), m.P ? w / 2 : z.L, m.P ? h * 0.18 : h * 0.1, { size: ts, weight: 900, color: '#FFFFFF', align: m.P ? 'center' : 'left', a: kIn, shadow: HALO, blur: u * 1.5, maxW: z.W })
    }
  }),

  motion({
    id: 'te-compare-table',
    name: '双机对比',
    cat: 'tech',
    sec: 7,
    build: 3,
    note: '双机参数 VS 对比表：顶部两款机型名分居左右、中间一枚发光 VS 徽章；下面逐行展开参数（项目名居中、两边数值），一条扫描光带从上往下扫过，每行扫到时更优的一边亮起强调色并冒出一个小皇冠角标，最后底部统计「x : y」胜出数。选购对比、竞品分析、新旧款对比用',
    params: [P.text('a', '左机型', 'Aero X1'), P.text('b', '右机型', 'Nova Pro'), P.text('data', '对比行（项目:左/右）', '芯片:8 Gen4/A18 Pro；重量:189g/221g；续航:8.6h/7.9h；快充:120W/45W；价格:3999/5999'), P.text('lower', '数值越小越好的项目', '重量,价格'), P.accent(CYAN)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', CYAN)
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const lower = m.s('lower').split(/[,，、\s]+/).filter(Boolean)
      const rows = items(m.s('data'), 7).map((s) => {
        const [k, v] = kv(s)
        const [l, r] = v.split(/[/／|]/).map((x) => x.trim())
        return { k, l: l ?? '', r: r ?? '' }
      })
      const W = m.P ? z.W : Math.min(z.W * 0.7, u * 120)
      const rowH = m.P ? u * 8 : u * 6.4
      const headH = rowH * 1.8
      const H = headH + rowH * rows.length + rowH * 1.3
      const x0 = w / 2 - W / 2
      const y0 = (m.P ? h * 0.45 : h * 0.52) - H / 2
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, x0, y0, W, H, u * 2, { a: 0.9, tint: '#0A0F18' })
      c.restore()
      const fs = rowH * 0.36
      const lx = x0 + W * 0.22
      const rx = x0 + W * 0.78
      text(c, m.s('a'), lx, y0 + headH * 0.5, { size: fs * 1.35, weight: 900, color: '#FFFFFF', a: kIn, maxW: W * 0.34 })
      text(c, m.s('b'), rx, y0 + headH * 0.5, { size: fs * 1.35, weight: 900, color: '#FFFFFF', a: kIn, maxW: W * 0.34 })
      const kv2 = m.k(0.3, 0.5, E.outBack)
      const vr = headH * 0.32 * kv2
      c.save()
      c.globalCompositeOperation = 'lighter'
      glow(c, w / 2, y0 + headH * 0.5, vr * 2.4, acc, 0.5)
      c.restore()
      dot(c, w / 2, y0 + headH * 0.5, vr, lin(c, w / 2 - vr, 0, w / 2 + vr, 0, [acc, '#7B3FE4']))
      text(c, 'VS', w / 2, y0 + headH * 0.52, { size: vr * 0.9, weight: 900, fam: 'num', color: '#FFFFFF' })
      const scanT = 0.7
      const per = 0.35
      const scanY = y0 + headH + rowH * ((m.T - scanT) / per)
      let wl = 0
      let wr = 0
      rows.forEach((r, i) => {
        const y = y0 + headH + rowH * i
        const ki = m.k(0.4 + i * 0.06, 0.4)
        if (ki <= 0) return
        if (i % 2 === 0) fillRR(c, x0 + u, y, W - u * 2, rowH, u * 0.6, 'rgba(255,255,255,0.03)')
        // 只有「数字 + 单位」形式才比大小（「8 Gen4 / A18 Pro」这种型号不判胜负）
        const numOf = (s: string): number => {
          const mm = s.replace(/[,，\s]/g, '').match(/^[¥$￥]?(\d+(?:\.\d+)?)[a-zA-Z%万元毫安时小时分钟]*$/)
          return mm ? Number(mm[1]) : NaN
        }
        const nl = numOf(r.l)
        const nr = numOf(r.r)
        const low = lower.some((s) => r.k.includes(s))
        const win = Number.isFinite(nl) && Number.isFinite(nr) && nl !== nr ? ((low ? nl < nr : nl > nr) ? -1 : 1) : 0
        const rev = m.T > scanT + per * (i + 0.6)
        if (rev && win < 0) wl++
        if (rev && win > 0) wr++
        const cy = y + rowH / 2
        text(c, r.k, w / 2, cy, { size: fs * 0.85, weight: 700, color: 'rgba(255,255,255,0.55)', a: ki })
        const side = (s: string, x: number, on: boolean): void => {
          if (on) {
            fillRR(c, x - W * 0.15, y + rowH * 0.14, W * 0.3, rowH * 0.72, rowH * 0.2, rgba(acc, 0.16))
            // 小皇冠
            const qx = x + W * 0.125
            const qy = y + rowH * 0.3
            const qs = fs * 0.45
            c.beginPath()
            c.moveTo(qx - qs, qy + qs * 0.6)
            c.lineTo(qx - qs, qy - qs * 0.4)
            c.lineTo(qx - qs * 0.45, qy + qs * 0.05)
            c.lineTo(qx, qy - qs * 0.7)
            c.lineTo(qx + qs * 0.45, qy + qs * 0.05)
            c.lineTo(qx + qs, qy - qs * 0.4)
            c.lineTo(qx + qs, qy + qs * 0.6)
            c.closePath()
            c.fillStyle = '#FFD34D'
            c.fill()
          }
          text(c, s, x, cy, { size: fs * 1.05, weight: on ? 900 : 700, fam: 'num', color: on ? acc : '#FFFFFF', a: ki, maxW: W * 0.28 })
        }
        side(r.l, lx, rev && win < 0)
        side(r.r, rx, rev && win > 0)
      })
      if (m.T > scanT && scanY < y0 + headH + rowH * rows.length) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.fillStyle = lin(c, 0, scanY - rowH * 0.6, 0, scanY + rowH * 0.1, ['rgba(0,0,0,0)', rgba(acc, 0.22)])
        c.fillRect(x0 + u, scanY - rowH * 0.6, W - u * 2, rowH * 0.7)
        c.restore()
        line(c, x0 + u, scanY, x0 + W - u, scanY, rgba(acc, 0.9), Math.max(1, u * 0.18))
      }
      const ky = y0 + H - rowH * 0.65
      const kf = m.k(scanT + per * rows.length + 0.2, 0.5, E.outBack)
      if (kf > 0) {
        text(c, `${wl}`, lx, ky, { size: fs * 1.6 * kf, weight: 900, fam: 'num', color: wl >= wr ? acc : '#FFFFFF' })
        text(c, `${wr}`, rx, ky, { size: fs * 1.6 * kf, weight: 900, fam: 'num', color: wr >= wl ? acc : '#FFFFFF' })
        text(c, '胜出项', w / 2, ky, { size: fs * 0.85, weight: 700, color: 'rgba(255,255,255,0.6)', a: clamp(kf) })
      }
    }
  }),

  motion({
    id: 'te-benchmark-bars',
    name: '跑分对决',
    cat: 'tech',
    sec: 7,
    build: 3,
    note: '跑分排行条：每台机型一条横向能量条，条身是带斜纹流光的渐变，从左往右充能、分数同步滚动，充到头时条尾爆一下光；第一名的条是强调色并在左侧挂金色 No.1 牌，其余是冷灰蓝；顶上测试软件名 + 版本号，右下角注明测试条件。跑分对比、性能测评、显卡天梯用',
    params: [P.text('text', '标题', '安兔兔跑分对决'), P.text('sub', '软件版本', 'AnTuTu v11'), P.text('data', '机型:分数（分号分隔）', 'Aero X1:2140000；Nova Pro:1980000；旧旗舰:1620000；中端机:1180000'), P.text('note', '测试条件', '室温 25℃ · 满电 · 性能模式'), P.accent('#7C3AED')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#7C3AED')
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const rows = items(m.s('data'), 6)
        .map(kv)
        .map(([k, v]) => ({ k, v: parseFloat(v.replace(/[^\d.]/g, '')) || 0, raw: v }))
      const max = Math.max(1, ...rows.map((r) => r.v))
      const top = rows.reduce((b, r, i) => (r.v > rows[b].v ? i : b), 0)
      const W = m.P ? z.W : Math.min(z.W * 0.76, u * 130)
      const rowH = m.P ? u * 10 : u * 8
      const H = rowH * rows.length + rowH * 2.2
      const x0 = w / 2 - W / 2
      const y0 = (m.P ? h * 0.45 : h * 0.52) - H / 2
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, x0, y0, W, H, u * 2, { a: 0.9, tint: '#0B0A16' })
      c.restore()
      const fs = rowH * 0.3
      text(c, m.s('text'), x0 + W * 0.05, y0 + rowH * 0.8, { size: fs * 1.45, weight: 900, color: '#FFFFFF', align: 'left', a: kIn, maxW: W * 0.6 })
      text(c, m.s('sub'), x0 + W * 0.95, y0 + rowH * 0.8, { size: fs * 0.8, weight: 800, fam: 'mono', color: rgba(acc, 1), align: 'right', a: kIn })
      const bx = x0 + W * 0.05
      const bw = W * 0.9
      rows.forEach((r, i) => {
        const y = y0 + rowH * (1.65 + i)
        const ki = m.k(0.4 + i * 0.15, 1.3, E.out3)
        const lead = i === top
        text(c, r.k, bx + (lead ? fs * 2.6 : 0), y + rowH * 0.18, { size: fs * 0.95, weight: 800, color: lead ? '#FFFFFF' : 'rgba(255,255,255,0.75)', align: 'left', a: kIn, maxW: bw * 0.5 })
        if (lead) {
          fillRR(c, bx, y + rowH * 0.18 - fs * 0.62, fs * 2.2, fs * 1.24, fs * 0.25, lin(c, bx, 0, bx + fs * 2.2, 0, ['#FFE7A0', '#E0A93A']))
          text(c, 'No.1', bx + fs * 1.1, y + rowH * 0.18, { size: fs * 0.62, weight: 900, fam: 'num', color: '#3A2600' })
        }
        const by = y + rowH * 0.42
        const bh = rowH * 0.32
        fillRR(c, bx, by, bw, bh, bh / 2, 'rgba(255,255,255,0.06)')
        const len = bw * (r.v / max) * ki
        if (len > bh) {
          const base = lead ? acc : '#4B6A9B'
          c.save()
          rr(c, bx, by, len, bh, bh / 2)
          c.clip()
          c.fillStyle = lin(c, bx, 0, bx + len, 0, [shade(base, -0.35), base, shade(base, 0.35)])
          c.fillRect(bx, by, len, bh)
          // 斜纹流光
          c.beginPath()
          const st = bh * 1.2
          for (let sx = bx - st * 2 + fract(m.t * 0.9) * st * 2; sx < bx + len; sx += st * 2) {
            c.moveTo(sx, by + bh)
            c.lineTo(sx + bh, by)
            c.lineTo(sx + bh + st * 0.6, by)
            c.lineTo(sx + st * 0.6, by + bh)
            c.closePath()
          }
          c.fillStyle = 'rgba(255,255,255,0.12)'
          c.fill()
          c.restore()
          if (ki > 0.85 && ki < 1) {
            c.save()
            c.globalCompositeOperation = 'lighter'
            glow(c, bx + len, by + bh / 2, bh * 2.5, lead ? acc : '#8FB4FF', (ki - 0.85) / 0.15)
            c.restore()
          }
          if (ki >= 1) {
            c.save()
            c.globalCompositeOperation = 'lighter'
            glow(c, bx + len, by + bh / 2, bh * 1.6, lead ? acc : '#8FB4FF', 0.35)
            c.restore()
          }
        }
        const val = Math.round(r.v * ki)
        text(c, val >= 10000 ? `${(val / 10000).toFixed(1)}万` : String(val), bx + bw, y + rowH * 0.18, { size: fs * 1.05, weight: 900, fam: 'num', color: lead ? '#FFFFFF' : 'rgba(255,255,255,0.8)', align: 'right', a: kIn })
      })
      text(c, m.s('note'), x0 + W * 0.95, y0 + H - rowH * 0.4, { size: fs * 0.7, weight: 600, color: 'rgba(255,255,255,0.45)', align: 'right', a: kIn, maxW: W * 0.9 })
    }
  }),

  motion({
    id: 'te-battery-charge',
    name: '续航充电',
    cat: 'tech',
    sec: 7,
    build: 3,
    note: '快充实测动画：一块竖着的透明玻璃电池，里面是会晃动的发光液面（液面有波纹、往上冒小气泡），电量从低往满充、百分比大字滚动，电池旁一道闪电图标脉冲闪烁；右侧一张小卡写充电功率并画出功率曲线（先高后降的真实快充曲线），下方写续航实测时长。手机快充、电池续航、充电宝测评用',
    params: [P.text('text', '标题', '续航实测'), P.text('sub', '快充说明', '120W · 19 分钟充满'), P.text('data', '续航时长', '8小时42分钟'), P.num('from', '起始电量', 8, 0, 90, 1, '%'), P.accent('#39FF14')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#39FF14')
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const from = clamp(m.n('from', 8) / 100)
      const kc = m.k(0.6, 2.4, E.io2)
      const lv = lerp(from, 1, kc)
      const BH = m.P ? h * 0.36 : h * 0.6
      const BW = BH * 0.48
      const bx = m.P ? w * 0.12 : w * 0.24
      const by = (m.P ? h * 0.44 : h * 0.52) - BH / 2 + (1 - kIn) * u * 5
      const r = BW * 0.16
      const col = lv < 0.2 ? RED : lv < 0.5 ? '#FFC23D' : acc
      c.save()
      c.globalAlpha = m.A * kIn
      // 电池壳
      fillRR(c, bx + BW * 0.34, by - BW * 0.1, BW * 0.32, BW * 0.12, BW * 0.04, 'rgba(255,255,255,0.55)')
      shadow(c, rgba(col, 0.5), u * 3)
      fillRR(c, bx, by, BW, BH, r, 'rgba(10,14,20,0.75)')
      noShadow(c)
      // 液面
      const pad = BW * 0.06
      const ix = bx + pad
      const iy = by + pad
      const iw = BW - pad * 2
      const ih = BH - pad * 2
      const ly = iy + ih * (1 - lv)
      c.save()
      rr(c, ix, iy, iw, ih, r * 0.7)
      c.clip()
      c.beginPath()
      c.moveTo(ix, iy + ih)
      for (let i = 0; i <= 24; i++) {
        const fx = i / 24
        c.lineTo(ix + fx * iw, ly + Math.sin(fx * 7 + m.t * 3) * BW * 0.02 + Math.sin(fx * 13 - m.t * 2) * BW * 0.01)
      }
      c.lineTo(ix + iw, iy + ih)
      c.closePath()
      c.fillStyle = lin(c, 0, ly, 0, iy + ih, [shade(col, 0.35), col, shade(col, -0.45)])
      c.fill()
      // 气泡
      c.beginPath()
      for (let i = 0; i < 14; i++) {
        const ph = fract(m.t * (0.3 + hash(i, 2) * 0.4) + hash(i, 3))
        const bxx = ix + iw * (0.1 + hash(i, 4) * 0.8) + Math.sin(m.t * 2 + i) * BW * 0.02
        const byy = iy + ih - ph * (iy + ih - ly)
        const br = BW * (0.015 + hash(i, 5) * 0.025)
        c.moveTo(bxx + br, byy)
        c.arc(bxx, byy, br, 0, TAU)
      }
      c.fillStyle = 'rgba(255,255,255,0.35)'
      c.fill()
      c.restore()
      // 玻璃高光
      fillRR(c, bx + BW * 0.1, by + BH * 0.05, BW * 0.12, BH * 0.85, BW * 0.06, 'rgba(255,255,255,0.12)')
      strokeRR(c, bx, by, BW, BH, r, 'rgba(255,255,255,0.45)', Math.max(1.5, u * 0.3))
      c.restore()
      // 百分比
      const pct = Math.round(lv * 100)
      const big = m.P ? u * 14 : u * 12
      text(c, `${pct}`, bx + BW / 2, by + BH * 0.5, { size: big * 0.9, weight: 900, fam: 'num', color: '#FFFFFF', shadow: 'rgba(0,0,0,0.6)', blur: u * 1.5 })
      text(c, '%', bx + BW / 2, by + BH * 0.5 + big * 0.62, { size: big * 0.3, weight: 800, fam: 'num', color: 'rgba(255,255,255,0.8)' })
      // 闪电
      const zp = 0.6 + 0.4 * Math.abs(Math.sin(m.t * 4))
      const zx = bx + BW + u * 4
      const zy = by + BH * 0.12
      const zs = BW * 0.22
      c.beginPath()
      c.moveTo(zx + zs * 0.15, zy - zs)
      c.lineTo(zx - zs * 0.45, zy + zs * 0.1)
      c.lineTo(zx - zs * 0.02, zy + zs * 0.1)
      c.lineTo(zx - zs * 0.2, zy + zs)
      c.lineTo(zx + zs * 0.45, zy - zs * 0.15)
      c.lineTo(zx + zs * 0.02, zy - zs * 0.15)
      c.closePath()
      c.save()
      c.globalCompositeOperation = 'lighter'
      glow(c, zx, zy, zs * 2, col, 0.5 * zp * (kc < 1 ? 1 : 0.3))
      c.restore()
      c.fillStyle = kc < 1 ? col : rgba(col, 0.5)
      c.fill()
      // 功率曲线卡
      const cx = m.P ? z.L + BW + u * 18 : bx + BW + u * 14
      const cw = m.P ? z.R - cx : z.W * 0.4
      const ch = m.P ? BH * 0.5 : BH * 0.55
      const cy = by + BH * 0.08
      const ks = m.k(0.4, 0.6)
      c.save()
      c.globalAlpha = m.A * ks
      glass(c, cx, cy, cw, ch, u * 1.6, { a: 0.85, tint: '#0A1210' })
      c.restore()
      const fs = m.P ? u * 2.8 : u * 2.3
      const watt = parseFloat(m.s('sub').replace(/^[^\d]*/, '')) || 120
      const curve = (f: number): number => (f < 0.35 ? 0.96 - f * 0.1 : f < 0.8 ? 0.92 - (f - 0.35) * 1.2 : 0.38 - (f - 0.8) * 1.2)
      const gx = cx + cw * 0.08
      const gw = cw * 0.84
      const gy = cy + ch * 0.36
      const gh = ch * 0.5
      c.beginPath()
      c.moveTo(gx, gy + gh)
      const nNow = Math.floor(kc * 40)
      for (let i = 0; i <= nNow; i++) {
        const f = i / 40
        c.lineTo(gx + gw * f, gy + gh - gh * curve(f))
      }
      c.lineTo(gx + (gw * nNow) / 40, gy + gh)
      c.closePath()
      c.fillStyle = lin(c, 0, gy, 0, gy + gh, [rgba(col, 0.45), rgba(col, 0.02)])
      c.fill()
      const wNow = Math.round(watt * curve(kc) * (kc > 0 ? 1 : 0))
      text(c, `${wNow}W`, cx + cw * 0.08, cy + ch * 0.2, { size: fs * 1.6, weight: 900, fam: 'num', color: '#FFFFFF', align: 'left', a: ks })
      text(c, m.s('sub'), cx + cw * 0.92, cy + ch * 0.2, { size: fs * 0.72, weight: 700, color: rgba(col, 1), align: 'right', a: ks, maxW: cw * 0.5 })
      // 续航
      const kt = m.k(1.2, 0.6, E.out3)
      text(c, m.s('text'), cx, cy + ch + fs * 2, { size: fs * 0.9, weight: 700, color: 'rgba(255,255,255,0.7)', align: 'left', a: kt, shadow: HALO, blur: u })
      text(c, m.s('data'), cx, cy + ch + fs * 4.1, { size: fs * 1.6, weight: 900, color: '#FFFFFF', align: 'left', a: kt, shadow: HALO, blur: u, maxW: cw })
    }
  }),

  motion({
    id: 'te-chip-wire',
    name: '芯片发光',
    cat: 'tech',
    sec: 7,
    build: 2.6,
    note: '处理器芯片特写：深色 PCB 板上一颗方形芯片（金属顶盖带拉丝反光、四周一圈金色引脚），从芯片四边向外长出几十条直角走线（每条末端一个焊盘），走线上有光点像数据流一样往外跑；芯片顶盖刻着型号大字和工艺 / 算力小字，型号下面一条强调色细线；芯片周围一圈呼吸光晕。处理器讲解、AI 算力、芯片发布用',
    params: [P.text('text', '型号', 'A18 Pro'), P.text('sub', '规格', '3nm · 35 TOPS NPU'), P.accent(CYAN)],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', CYAN)
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const S = (m.P ? w * 0.46 : h * 0.4) * (0.9 + 0.1 * kIn)
      const cx = w / 2
      const cy = m.P ? h * 0.44 : h * 0.5
      const R = Math.max(w, h)
      // PCB 底
      c.save()
      c.globalAlpha = m.A * kIn * 0.88
      c.fillStyle = radial(c, cx, cy, 0, R * 0.7, ['#0C1A1F', '#071014', '#03080A'])
      c.fillRect(0, 0, w, h)
      c.restore()
      // 走线：每边 n 条，先直出再拐 45° 再直出
      const kw = m.k(0.4, 1.4, E.out2)
      const per = 9
      const traces: Array<Array<[number, number]>> = []
      for (let sd = 0; sd < 4; sd++) {
        for (let i = 0; i < per; i++) {
          const f = (i + 0.5) / per - 0.5
          const along = f * S * 0.86
          const out1 = S * (0.62 + hash(i, sd) * 0.18)
          const bend = (f >= 0 ? 1 : -1) * S * (0.12 + Math.abs(f) * 0.5)
          const out2 = out1 + S * (0.25 + hash(i, sd + 7) * 0.5)
          const rot = (sd * Math.PI) / 2
          const P0: [number, number] = [S * 0.56, along]
          const P1: [number, number] = [out1, along]
          const P2: [number, number] = [out1 + Math.abs(bend), along + bend]
          const P3: [number, number] = [out2 + Math.abs(bend), along + bend]
          traces.push([P0, P1, P2, P3].map(([x, y]) => [cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)] as [number, number]))
        }
      }
      const lw = Math.max(1, u * 0.22)
      c.save()
      c.globalAlpha = m.A * kIn
      c.strokeStyle = rgba(acc, 0.35)
      c.lineWidth = lw
      c.lineJoin = 'round'
      c.beginPath()
      const pads: Array<[number, number]> = []
      for (const t of traces) {
        let len = 0
        for (let i = 1; i < t.length; i++) len += Math.hypot(t[i][0] - t[i - 1][0], t[i][1] - t[i - 1][1])
        let left = len * kw
        c.moveTo(t[0][0], t[0][1])
        for (let i = 1; i < t.length && left > 0; i++) {
          const sl = Math.hypot(t[i][0] - t[i - 1][0], t[i][1] - t[i - 1][1])
          const f = Math.min(1, left / sl)
          c.lineTo(lerp(t[i - 1][0], t[i][0], f), lerp(t[i - 1][1], t[i][1], f))
          left -= sl
        }
        if (kw >= 1) pads.push(t[t.length - 1])
      }
      c.stroke()
      c.beginPath()
      for (const [x, y] of pads) {
        c.moveTo(x + u * 0.7, y)
        c.arc(x, y, u * 0.7, 0, TAU)
      }
      c.fillStyle = rgba(acc, 0.55)
      c.fill()
      // 数据光点
      if (kw > 0.6) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.beginPath()
        traces.forEach((t, ti) => {
          const ph = fract(m.t * (0.35 + hash(ti, 3) * 0.3) + hash(ti, 4))
          let len = 0
          const segs: number[] = []
          for (let i = 1; i < t.length; i++) {
            const sl = Math.hypot(t[i][0] - t[i - 1][0], t[i][1] - t[i - 1][1])
            segs.push(sl)
            len += sl
          }
          let d = ph * len
          for (let i = 0; i < segs.length; i++) {
            if (d <= segs[i]) {
              const f = d / segs[i]
              const x = lerp(t[i][0], t[i + 1][0], f)
              const y = lerp(t[i][1], t[i + 1][1], f)
              c.moveTo(x + u * 0.55, y)
              c.arc(x, y, u * 0.55, 0, TAU)
              break
            }
            d -= segs[i]
          }
        })
        c.fillStyle = rgba(acc, 0.95)
        c.fill()
        c.restore()
      }
      c.restore()
      // 光晕
      const br = 0.55 + 0.45 * Math.sin(m.t * 2)
      c.save()
      c.globalCompositeOperation = 'lighter'
      glow(c, cx, cy, S * 1.1, acc, 0.35 * br * kIn)
      c.restore()
      // 引脚
      c.beginPath()
      for (let sd = 0; sd < 4; sd++) {
        for (let i = 0; i < 14; i++) {
          const f = (i + 0.5) / 14 - 0.5
          const rot = (sd * Math.PI) / 2
          const x = S * 0.5
          const y = f * S * 0.86
          const px = cx + x * Math.cos(rot) - y * Math.sin(rot)
          const py = cy + x * Math.sin(rot) + y * Math.cos(rot)
          const pw = S * 0.035
          c.rect(px - pw, py - pw * 0.45, pw * 2, pw * 0.9)
        }
      }
      c.fillStyle = '#D9B45A'
      c.fill()
      // 芯片本体 + 顶盖
      shadow(c, 'rgba(0,0,0,0.7)', S * 0.08, S * 0.02)
      fillRR(c, cx - S / 2, cy - S / 2, S, S, S * 0.05, '#15181D')
      noShadow(c)
      const lid = S * 0.84
      fillRR(c, cx - lid / 2, cy - lid / 2, lid, lid, S * 0.04, lin(c, cx - lid / 2, cy - lid / 2, cx + lid / 2, cy + lid / 2, ['#5C6370', '#2B2F37', '#4A505B', '#23262C']))
      // 拉丝
      c.save()
      rr(c, cx - lid / 2, cy - lid / 2, lid, lid, S * 0.04)
      c.clip()
      c.beginPath()
      for (let i = 0; i < 60; i++) {
        const yy = cy - lid / 2 + (i / 60) * lid
        c.moveTo(cx - lid / 2, yy)
        c.lineTo(cx + lid / 2, yy + hash(i, 1) * 2)
      }
      c.strokeStyle = 'rgba(255,255,255,0.05)'
      c.lineWidth = 1
      c.stroke()
      const sh = fract(m.t * 0.25)
      c.fillStyle = lin(c, cx - lid + sh * lid * 2.4, 0, cx - lid * 0.6 + sh * lid * 2.4, lid, ['rgba(255,255,255,0)', 'rgba(255,255,255,0.18)', 'rgba(255,255,255,0)'])
      c.fillRect(cx - lid / 2, cy - lid / 2, lid, lid)
      c.restore()
      strokeRR(c, cx - lid / 2, cy - lid / 2, lid, lid, S * 0.04, 'rgba(255,255,255,0.22)', 1)
      dot(c, cx - lid * 0.4, cy + lid * 0.4, S * 0.02, 'rgba(255,255,255,0.5)')
      const kt = m.k(1.2, 0.7, E.out3)
      const ts = S * 0.17
      text(c, m.s('text'), cx, cy - S * 0.04, { size: ts, weight: 900, fam: 'en', color: '#F2F5FA', a: kt, maxW: lid * 0.86, shadow: 'rgba(0,0,0,0.5)', blur: u })
      line(c, cx - lid * 0.25 * kt, cy + S * 0.08, cx + lid * 0.25 * kt, cy + S * 0.08, acc, Math.max(1.5, u * 0.3))
      text(c, m.s('sub'), cx, cy + S * 0.19, { size: ts * 0.36, weight: 700, fam: 'mono', color: 'rgba(230,236,245,0.8)', a: kt, maxW: lid * 0.86 })
    }
  }),

  motion({
    id: 'te-product-views',
    name: '三视线框',
    cat: 'tech',
    sec: 7,
    build: 3,
    note: '产品三视图工程线稿：蓝图式网格底，正面 / 侧面 / 背面三张手机线稿依次「描」出来（外框、屏幕、灵动岛、按键、摄像头模组都是细线，描线时有一个亮点在走），每张下方标 FRONT / SIDE / BACK，正面加长宽尺寸线、侧面加厚度尺寸线（箭头 + 数字），底部一行外观卖点。外观设计讲解、新机工业设计、产品渲染前置用',
    params: [P.text('text', '标题', '外观三视图'), P.text('sub', '卖点', '钛金属中框 · 微曲屏 · 影像模组'), P.text('dims', '尺寸（高/宽/厚 mm）', '163.6/76.1/8.2'), P.accent('#818CF8')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#818CF8')
      const kIn = m.k(0, 0.5)
      if (kIn <= 0) return
      const [dh, dw, dt] = m
        .s('dims')
        .split(/[/／x×*]/)
        .map((s) => Number(s) || 0)
      const W = m.P ? z.W : Math.min(z.W, u * 150)
      const H = m.P ? h * 0.5 : h * 0.66
      const x0 = w / 2 - W / 2
      const y0 = (m.P ? h * 0.46 : h * 0.53) - H / 2
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, x0, y0, W, H, u * 1.6, { a: 0.9, tint: '#0A1030' })
      c.beginPath()
      const gs = u * 3
      for (let x = x0 + gs; x < x0 + W; x += gs) {
        c.moveTo(x, y0 + 2)
        c.lineTo(x, y0 + H - 2)
      }
      for (let y = y0 + gs; y < y0 + H; y += gs) {
        c.moveTo(x0 + 2, y)
        c.lineTo(x0 + W - 2, y)
      }
      c.strokeStyle = rgba(acc, 0.08)
      c.lineWidth = 1
      c.stroke()
      c.restore()
      const ph = H * 0.62
      const pw = ph * (dw && dh ? dw / dh : 0.47)
      const pt = Math.max(u * 1.2, ph * (dt && dh ? dt / dh : 0.05))
      const py = y0 + H * 0.14
      const cols = [x0 + W * 0.2, x0 + W * 0.5, x0 + W * 0.8]
      const lw = Math.max(1, u * 0.2)
      const col = rgba('#DCE3FF', 0.9)
      // 用「描边进度」画一个路径：先 setLineDash 截断
      const draw = (k: number, build: () => void, len: number): void => {
        if (k <= 0) return
        c.save()
        c.setLineDash([len * k, len * 2])
        c.strokeStyle = col
        c.lineWidth = lw
        build()
        c.stroke()
        c.restore()
      }
      const views = ['FRONT', 'SIDE', 'BACK']
      views.forEach((lab, i) => {
        const k = m.k(0.4 + i * 0.5, 0.9, E.io2)
        const vx = cols[i]
        const vw = i === 1 ? pt : pw
        const x = vx - vw / 2
        const r = i === 1 ? pt * 0.4 : pw * 0.15
        draw(k, () => rr(c, x, py, vw, ph, r), (vw + ph) * 2)
        if (i === 0) {
          draw(k, () => rr(c, x + pw * 0.04, py + pw * 0.04, pw * 0.92, ph - pw * 0.08, r * 0.8), (pw + ph) * 2)
          draw(k, () => rr(c, vx - pw * 0.12, py + pw * 0.08, pw * 0.24, pw * 0.07, pw * 0.035), pw * 0.7)
        } else if (i === 1) {
          draw(k, () => {
            c.beginPath()
            c.moveTo(x + vw, py + ph * 0.2)
            c.lineTo(x + vw + u * 0.6, py + ph * 0.2)
            c.lineTo(x + vw + u * 0.6, py + ph * 0.28)
            c.lineTo(x + vw, py + ph * 0.28)
            c.moveTo(x + vw, py + ph * 0.33)
            c.lineTo(x + vw + u * 0.6, py + ph * 0.33)
            c.lineTo(x + vw + u * 0.6, py + ph * 0.38)
            c.lineTo(x + vw, py + ph * 0.38)
          }, ph * 0.4)
        } else {
          draw(k, () => rr(c, x + pw * 0.08, py + pw * 0.08, pw * 0.46, pw * 0.46, pw * 0.1), pw * 2)
            ;[
              [0.2, 0.2],
              [0.42, 0.2],
              [0.2, 0.42]
            ].forEach(([fx, fy]) =>
              draw(
                k,
                () => {
                  c.beginPath()
                  c.arc(x + pw * fx, py + pw * fy, pw * 0.08, 0, TAU)
                },
                pw * 0.6
              )
            )
        }
        // 描线亮点
        if (k > 0 && k < 1) {
          const per2 = (vw + ph) * 2
          let d = per2 * k
          let px = x
          let py2 = py
          if (d < vw) px = x + d
          else if ((d -= vw) < ph) {
            px = x + vw
            py2 = py + d
          } else if ((d -= ph) < vw) {
            px = x + vw - d
            py2 = py + ph
          } else {
            d -= vw
            py2 = py + ph - d
          }
          c.save()
          c.globalCompositeOperation = 'lighter'
          glow(c, px, py2, u * 2.5, acc, 0.9)
          c.restore()
        }
        text(c, lab, vx, py + ph + u * 3.5, { size: u * 2, weight: 800, fam: 'mono', color: rgba(acc, 1), a: k, ls: u * 0.3 })
      })
      // 尺寸线
      const kd = m.k(2, 0.6, E.out3)
      if (kd > 0) {
        c.save()
        c.globalAlpha = m.A * kd
        const dimV = (x: number, ya: number, yb: number, s: string): void => {
          line(c, x, ya, x, yb, acc, Math.max(1, u * 0.15))
          for (const [yy, d] of [
            [ya, 1],
            [yb, -1]
          ]) {
            c.beginPath()
            c.moveTo(x, yy)
            c.lineTo(x - u * 0.6, yy + d * u * 1.2)
            c.lineTo(x + u * 0.6, yy + d * u * 1.2)
            c.closePath()
            c.fillStyle = acc
            c.fill()
          }
          c.save()
          c.translate(x - u * 1.6, (ya + yb) / 2)
          c.rotate(-Math.PI / 2)
          text(c, s, 0, 0, { size: u * 1.8, weight: 700, fam: 'num', color: '#FFFFFF' })
          c.restore()
        }
        const dimH = (y: number, xa: number, xb: number, s: string): void => {
          line(c, xa, y, xb, y, acc, Math.max(1, u * 0.15))
          for (const [xx, d] of [
            [xa, 1],
            [xb, -1]
          ]) {
            c.beginPath()
            c.moveTo(xx, y)
            c.lineTo(xx + d * u * 1.2, y - u * 0.6)
            c.lineTo(xx + d * u * 1.2, y + u * 0.6)
            c.closePath()
            c.fillStyle = acc
            c.fill()
          }
          text(c, s, (xa + xb) / 2, y - u * 1.6, { size: u * 1.8, weight: 700, fam: 'num', color: '#FFFFFF' })
        }
        dimV(cols[0] - pw / 2 - u * 2.5, py, py + ph, `${dh || 163.6}`)
        dimH(py - u * 2.5, cols[0] - pw / 2, cols[0] + pw / 2, `${dw || 76.1}`)
        dimH(py - u * 2.5, cols[1] - pt / 2 - u * 2, cols[1] + pt / 2 + u * 2, `${dt || 8.2}`)
        c.restore()
      }
      const ts = m.P ? u * 4.2 : u * 3.2
      text(c, m.s('text'), x0, y0 - ts * 0.9, { size: ts, weight: 900, color: '#FFFFFF', align: 'left', a: kIn, shadow: HALO, blur: u * 1.5 })
      text(c, m.s('sub'), w / 2, y0 + H - u * 3, { size: m.P ? u * 2.8 : u * 2.2, weight: 700, color: 'rgba(230,235,255,0.85)', a: m.k(2.2, 0.5), maxW: W * 0.9 })
    }
  }),

  motion({
    id: 'te-unbox-countdown',
    name: '开箱倒计',
    cat: 'tech',
    sec: 6,
    build: 4.2,
    exit: 0.3,
    note: '开箱悬念：一只哑光黑的产品包装盒（正面有压印 Logo 线、侧面有厚度）从下面升上来停在画面中间，盒子前方大号 3 — 2 — 1 一个个冲到眼前再散成光点，每数一下盒子震一下；数到 1 后盒盖往上掀开，盒里射出一束扇形强光、冒出一圈光尘，标题从光里浮现。开箱前悬念、新品揭晓、抽奖开奖用',
    params: [P.text('text', '标题', '年度旗舰 · 真机开箱'), P.text('sub', '小字', 'UNBOXING'), P.num('from', '从几数起', 3, 1, 5, 1), P.accent('#FF6B00')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF6B00')
      const kIn = m.k(0, 0.7, E.out3)
      if (kIn <= 0) return
      const from = Math.round(clamp(m.n('from', 3), 1, 5))
      const t0 = 0.8
      const openT = t0 + from * 0.7
      const B = m.P ? w * 0.56 : h * 0.5
      const bh = B * 0.5
      const cx = w / 2
      const by = (m.P ? h * 0.52 : h * 0.6) + (1 - kIn) * h * 0.5
      let sx = 0
      let sy = 0
      for (let i = 0; i < from; i++) {
        const [a, b] = shakeAt(m.T, t0 + i * 0.7, u * 1.2)
        sx += a
        sy += b
      }
      const x0 = cx - B / 2 + sx
      const y0 = by - bh / 2 + sy
      const dep = B * 0.12
      // 盒身（正面 + 顶面透视）
      shadow(c, 'rgba(0,0,0,0.6)', B * 0.1, B * 0.04)
      fillRR(c, x0, y0, B, bh, B * 0.02, lin(c, x0, y0, x0, y0 + bh, ['#22252B', '#101216']))
      noShadow(c)
      strokeRR(c, x0, y0, B, bh, B * 0.02, 'rgba(255,255,255,0.1)', 1)
      strokeRR(c, x0 + B * 0.38, y0 + bh * 0.36, B * 0.24, bh * 0.28, B * 0.02, 'rgba(255,255,255,0.14)', Math.max(1, u * 0.15))
      // 盒内光
      const ko = m.k(openT, 0.7, E.out3)
      if (ko > 0) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.beginPath()
        c.moveTo(x0 + B * 0.08, y0)
        c.lineTo(x0 + B * 0.92, y0)
        c.lineTo(x0 + B * 1.5, y0 - h)
        c.lineTo(x0 - B * 0.5, y0 - h)
        c.closePath()
        c.fillStyle = lin(c, 0, y0, 0, y0 - h * 0.7, [rgba('#FFE7C2', 0.55 * ko), rgba(acc, 0.15 * ko), 'rgba(0,0,0,0)'])
        c.fill()
        glow(c, cx, y0, B * 0.7, '#FFE7C2', 0.6 * ko)
        // 光尘
        c.beginPath()
        for (let i = 0; i < 40; i++) {
          const ph = fract((m.T - openT) * (0.2 + hash(i, 2) * 0.3) + hash(i, 3))
          const px = x0 + B * (0.1 + hash(i, 4) * 0.8) + (hash(i, 5) - 0.5) * B * ph
          const py = y0 - ph * h * 0.45
          const pr = u * (0.2 + hash(i, 6) * 0.4) * (1 - ph)
          c.moveTo(px + pr, py)
          c.arc(px, py, pr, 0, TAU)
        }
        c.fillStyle = rgba('#FFF3DC', 0.8 * ko)
        c.fill()
        c.restore()
      }
      // 盒盖：先顶起一点，再往右上甩出画外并淡掉（不挡后面浮现的标题）
      const lift = ko
      const kfly = m.k(openT + 0.05, 0.45, E.in3)
      if (kfly < 1) {
        c.save()
        c.translate(x0 + B / 2 + kfly * B * 1.1, y0 - dep * 0.2 - lift * bh * 0.35 - kfly * bh * 0.6)
        c.rotate(lift * 0.12 + kfly * 0.6)
        c.globalAlpha = m.A * (1 - kfly)
        fillRR(c, -B * 0.52, -dep, B * 1.04, dep * 1.2, B * 0.02, lin(c, 0, -dep, 0, dep * 0.2, ['#33373F', '#1A1D22']))
        strokeRR(c, -B * 0.52, -dep, B * 1.04, dep * 1.2, B * 0.02, 'rgba(255,255,255,0.14)', 1)
        c.restore()
      }
      // 倒数
      for (let i = 0; i < from; i++) {
        const ts = t0 + i * 0.7
        const k = (m.T - ts) / 0.7
        if (k < 0 || k > 1) continue
        const n = from - i
        const sc = lerp(2.2, 0.9, E.out3(clamp(k / 0.35)))
        const a = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3
        const s = B * 0.55 * sc
        const ny = y0 - bh * 0.15
        text(c, String(n), cx, ny, { size: s, weight: 900, fam: 'num', color: '#FFFFFF', a, stroke: acc, sw: s * 0.04, shadow: rgba(acc, 0.8), blur: s * 0.2 })
        if (k > 0.7) {
          c.save()
          c.globalCompositeOperation = 'lighter'
          c.beginPath()
          for (let j = 0; j < 24; j++) {
            const an = (j / 24) * TAU + i
            const rr2 = s * 0.3 + (k - 0.7) * s * 1.6
            c.moveTo(cx + Math.cos(an) * rr2 + u * 0.4, ny + Math.sin(an) * rr2)
            c.arc(cx + Math.cos(an) * rr2, ny + Math.sin(an) * rr2, u * 0.4, 0, TAU)
          }
          c.fillStyle = rgba(acc, 1 - (k - 0.7) / 0.3)
          c.fill()
          c.restore()
        }
      }
      const kt = m.k(openT + 0.45, 0.7, E.out3)
      if (kt > 0) {
        const ts = m.P ? u * 7 : u * 6
        const ty = y0 - bh * 0.9
        // 光束正中很亮，字下先压一片暗晕再写字，保证白字不被冲淡
        const tw = Math.min(z.W, measure(c, m.s('text'), { size: ts, weight: 900 }))
        c.save()
        c.translate(cx, ty - ts * 0.3)
        c.scale(1, (ts * 2.2) / (tw * 0.8))
        c.fillStyle = radial(c, 0, 0, 0, tw * 0.8, [rgba(INK, 0.6 * kt), rgba(INK, 0.35 * kt), 'rgba(0,0,0,0)'])
        c.beginPath()
        c.arc(0, 0, tw * 0.8, 0, TAU)
        c.fill()
        c.restore()
        text(c, m.s('sub'), cx, ty - ts * 0.95, { size: ts * 0.32, weight: 800, fam: 'en', color: acc, a: kt, ls: ts * 0.12, shadow: HALO, blur: u })
        text(c, m.s('text'), cx, ty + (1 - kt) * u * 4, { size: ts, weight: 900, color: '#FFFFFF', a: kt, maxW: z.W, stroke: rgba(INK, 0.6), sw: ts * 0.06, shadow: rgba(acc, 0.8), blur: ts * 0.35 })
      }
    }
  }),

  motion({
    id: 'te-pros-cons',
    name: '优缺双栏',
    cat: 'tech',
    sec: 7,
    build: 3,
    note: '测评优缺点总结：一块玻璃面板分成左右两栏，左栏绿色「优点」、右栏红色「缺点」，两栏标题下各有一条进度细线拉开；每条优点前一个绿色圆形对勾一笔画出、每条缺点前一个红色叉号两笔画出，条目从中线往外滑入、交替出现；底部一行一句话结论。数码测评总结、产品体验、选购建议用',
    params: [P.text('text', '优点（分号分隔）', '屏幕素质高；性能释放强；充电速度快'), P.text('data', '缺点（分号分隔）', '机身偏重；长焦一般；首发价偏高'), P.text('sub', '一句话结论', '适合重度游戏玩家，追求轻薄的慎选'), P.accent('#FFFFFF')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const pros = items(m.s('text'), 5)
      const cons = items(m.s('data'), 5)
      const n = Math.max(pros.length, cons.length, 1)
      const W = m.P ? z.W : Math.min(z.W * 0.8, u * 140)
      const rowH = m.P ? u * 8 : u * 6.5
      const H = rowH * (n + 2.6)
      const x0 = w / 2 - W / 2
      const y0 = (m.P ? h * 0.45 : h * 0.52) - H / 2
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, x0, y0, W, H, u * 2, { a: 0.9, tint: '#0B1017' })
      c.restore()
      line(c, w / 2, y0 + rowH * 0.5, w / 2, y0 + H - rowH * 1.2, 'rgba(255,255,255,0.1)', 1)
      const fs = rowH * 0.34
      const cols: Array<[string[], string, string, number]> = [
        [pros, '优点', GREEN, -1],
        [cons, '缺点', RED, 1]
      ]
      cols.forEach(([list, lab, col, sd]) => {
        const cx0 = sd < 0 ? x0 + W * 0.05 : w / 2 + W * 0.05
        const cw = W * 0.4
        const hy = y0 + rowH * 0.8
        dot(c, cx0 + fs * 0.5, hy, fs * 0.5, col)
        text(c, sd < 0 ? '+' : '−', cx0 + fs * 0.5, hy + fs * 0.03, { size: fs * 0.9, weight: 900, color: '#FFFFFF' })
        text(c, lab, cx0 + fs * 1.4, hy, { size: fs * 1.25, weight: 900, color: '#FFFFFF', align: 'left', a: kIn })
        const kl = m.k(0.3, 0.6, E.out3)
        fillRR(c, cx0, hy + rowH * 0.5, cw * kl, u * 0.4, u * 0.2, rgba(col, 0.8))
        list.forEach((s, i) => {
          const t0 = 0.6 + i * 0.45 + (sd > 0 ? 0.22 : 0)
          const ki = m.k(t0, 0.5, E.out3)
          if (ki <= 0) return
          const y = y0 + rowH * (1.9 + i)
          const ix = cx0 + fs * 0.5 - sd * (1 - ki) * u * 6
          c.save()
          c.globalAlpha = m.A * ki
          c.strokeStyle = rgba(col, 0.9)
          c.lineWidth = Math.max(1.5, fs * 0.12)
          c.beginPath()
          c.arc(ix, y, fs * 0.5, 0, TAU)
          c.stroke()
          c.restore()
          const km = m.k(t0 + 0.15, 0.35)
          c.save()
          c.strokeStyle = col
          c.lineWidth = Math.max(1.5, fs * 0.14)
          c.lineCap = 'round'
          if (sd < 0) {
            const pts: Array<[number, number]> = [
              [ix - fs * 0.24, y],
              [ix - fs * 0.06, y + fs * 0.18],
              [ix + fs * 0.26, y - fs * 0.18]
            ]
            const L1 = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1])
            const L2 = Math.hypot(pts[2][0] - pts[1][0], pts[2][1] - pts[1][1])
            const d = (L1 + L2) * km
            c.beginPath()
            c.moveTo(pts[0][0], pts[0][1])
            if (d <= L1) c.lineTo(lerp(pts[0][0], pts[1][0], d / L1), lerp(pts[0][1], pts[1][1], d / L1))
            else {
              c.lineTo(pts[1][0], pts[1][1])
              c.lineTo(lerp(pts[1][0], pts[2][0], (d - L1) / L2), lerp(pts[1][1], pts[2][1], (d - L1) / L2))
            }
            if (km > 0) c.stroke()
          } else {
            const a = clamp(km * 2)
            const b = clamp(km * 2 - 1)
            const q = fs * 0.2
            if (a > 0) line(c, ix - q, y - q, ix - q + 2 * q * a, y - q + 2 * q * a, col, Math.max(1.5, fs * 0.14))
            if (b > 0) line(c, ix + q, y - q, ix + q - 2 * q * b, y - q + 2 * q * b, col, Math.max(1.5, fs * 0.14))
          }
          c.restore()
          text(c, s, ix + fs * 1, y, { size: fs, weight: 700, color: '#FFFFFF', align: 'left', a: ki, maxW: cw - fs * 1.6 })
        })
      })
      const kc = m.k(0.8 + n * 0.45, 0.6)
      const sy = y0 + H - rowH * 0.7
      fillRR(c, x0 + W * 0.05, sy - rowH * 0.42, W * 0.9, rowH * 0.84, rowH * 0.25, rgba('#FFFFFF', 0.06 * kc))
      text(c, `结论：${m.s('sub')}`, w / 2, sy, { size: fs * 0.95, weight: 800, color: m.col('accent', '#FFFFFF'), a: kc, maxW: W * 0.85 })
    }
  })
]

/** 按宽度折行：中文按字、英文按词，返回行数组（最多 max 行，末行超出加省略号） */
function wrap(c: C, s: string, maxW: number, size: number, max = 8, fam?: 'mono' | 'sans', weight = 600): string[] {
  const parts = s.match(/\s+|[\u2E80-\u9FFF\uFF00-\uFFEF\u3000-\u303F]|[^\s\u2E80-\u9FFF\uFF00-\uFFEF\u3000-\u303F]+/g) ?? []
  const out: string[] = []
  let cur = ''
  for (const p of parts) {
    const nx = cur + p
    if (cur && measure(c, nx, { size, fam, weight }) > maxW) {
      out.push(cur.trimEnd())
      cur = p.trimStart()
    } else cur = nx
  }
  if (cur.trim()) out.push(cur.trimEnd())
  if (out.length > max) {
    out.length = max
    out[max - 1] = out[max - 1].slice(0, -1) + '…'
  }
  return out
}

/** 三个圆拼成的云朵外轮廓（求圆与圆的上交点，拼成一条连续路径），只建路径不描画 */
function cloudPath(c: C, cx: number, cy: number, s: number): void {
  const b = cy + s * 0.25
  const L: [number, number, number] = [cx - s * 0.38, cy + s * 0.05, s * 0.2]
  const M: [number, number, number] = [cx - s * 0.05, cy - s * 0.08, s * 0.33]
  const R: [number, number, number] = [cx + s * 0.33, cy + s * 0.03, s * 0.22]
  const up = (p: [number, number, number], q: [number, number, number]): [number, number] => {
    const dx = q[0] - p[0]
    const dy = q[1] - p[1]
    const d = Math.hypot(dx, dy)
    const a = (p[2] * p[2] - q[2] * q[2] + d * d) / (2 * d)
    const hh = Math.sqrt(Math.max(0, p[2] * p[2] - a * a))
    const mx = p[0] + (a * dx) / d
    const my = p[1] + (a * dy) / d
    const p1: [number, number] = [mx + (hh * -dy) / d, my + (hh * dx) / d]
    const p2: [number, number] = [mx - (hh * -dy) / d, my - (hh * dx) / d]
    return p1[1] < p2[1] ? p1 : p2
  }
  const ang = (o: [number, number, number], pt: [number, number], min: number): number => {
    let a = Math.atan2(pt[1] - o[1], pt[0] - o[0])
    while (a < min) a += TAU
    return a
  }
  const lm = up(L, M)
  const mr = up(M, R)
  c.beginPath()
  c.moveTo(L[0], b)
  c.arc(L[0], L[1], L[2], Math.PI / 2, ang(L, lm, Math.PI / 2))
  const a1 = ang(M, lm, 0)
  c.arc(M[0], M[1], M[2], a1, ang(M, mr, a1))
  const a2 = ang(R, mr, 0)
  c.arc(R[0], R[1], R[2], a2, ang(R, [R[0], R[1] + R[2]], a2))
  c.closePath()
}

const EXT_COL: Record<string, string> = { ts: '#4F9BFF', tsx: '#4F9BFF', js: '#F7DF1E', py: '#FFD43B', go: '#00ADD8', rs: '#DEA584', java: '#F89820', vue: '#42B883' }

const TECH_B: MotionAssetDef[] = [
  motion({
    id: 'te-code-editor',
    name: '代码编辑器',
    cat: 'tech',
    sec: 8,
    build: 4.6,
    note: '仿 VS Code 的代码编辑器窗口：标题栏三色灯、文件标签（带语言色标）、行号栏、One Dark 语法高亮，代码一个字一个字敲出来，光标所在行有底色高亮；敲到「.」后面会弹出自动补全列表（已输入的前缀标蓝），右侧小地图同步长出代码缩略，底部强调色状态栏显示分支、行列号和语言。编程教程、AI 工具演示、开发者口播用',
    params: [
      P.text('text', '文件名', 'agent.ts'),
      P.text('data', '代码（换行或 | 分行）', "import { createAgent } from '@ai/sdk'|// 三行代码接入大模型|const agent = createAgent({ model: 'opus-5' })|const res = await agent.run('总结这篇文章')|console.log(res.text)"),
      P.text('sub', '语言', 'TypeScript'),
      P.accent('#007ACC')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#007ACC')
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const lines = m.s('data').split(/\n|\|/).slice(0, 12)
      const n = Math.max(1, lines.length)
      const W = m.P ? z.W : Math.min(z.W * 0.76, u * 134)
      const bar = m.P ? u * 6 : u * 4.6
      const gut = bar * 1.3
      const mini = W * 0.07
      const maxLen = Math.max(1, ...lines.map((s) => measure(c, s, { size: 100, fam: 'mono' })))
      const fs = Math.min(m.P ? u * 3.3 : u * 2.6, ((W - gut - mini - bar * 0.8) / maxLen) * 100)
      const lh = fs * 1.7
      const tabH = bar * 0.95
      const stH = bar * 0.62
      const pad = lh * 0.5
      const H = bar + tabH + pad * 2 + lh * n + stH
      const x0 = w / 2 - W / 2
      const y0 = (m.P ? h * 0.45 : h * 0.5) - H / 2 + (1 - kIn) * u * 3
      const name = m.s('text')
      const ext = (name.split('.').pop() ?? '').toLowerCase()
      c.save()
      c.globalAlpha = m.A * kIn
      const cy0 = appWin(c, x0, y0, W, H, bar, `${name} — workspace`, { bg: '#1E1F26', barBg: '#25262E' })
      // 标签栏
      c.fillStyle = '#18191F'
      c.fillRect(x0, cy0, W, tabH)
      const tfs = bar * 0.36
      const tw = measure(c, name, { size: tfs, weight: 600 }) + bar * 1.7
      c.fillStyle = '#1E1F26'
      c.fillRect(x0, cy0, tw, tabH)
      line(c, x0, cy0 + 1, x0 + tw, cy0 + 1, acc, Math.max(1.5, u * 0.25))
      text(c, ext.slice(0, 2).toUpperCase() || '{}', x0 + bar * 0.5, cy0 + tabH / 2, { size: tfs * 0.8, weight: 900, fam: 'mono', color: EXT_COL[ext] ?? acc })
      text(c, name, x0 + bar * 0.88, cy0 + tabH / 2, { size: tfs, weight: 600, color: '#E6E6E6', align: 'left' })
      // 打字进度
      const offs: number[] = []
      let tot = 0
      lines.forEach((s) => {
        offs.push(tot)
        tot += s.length + 1
      })
      const t0 = 0.7
      const cps = Math.max(20, tot / 3.4)
      const nc = Math.floor(Math.max(0, m.T - t0) * cps)
      let cl = n - 1
      let cc = lines[n - 1].length
      for (let i = 0; i < n; i++) {
        if (nc <= offs[i] + lines[i].length) {
          cl = i
          cc = Math.max(0, nc - offs[i])
          break
        }
      }
      const typing = nc < tot
      const ay = cy0 + tabH + pad
      const ax = x0 + gut + bar * 0.4
      const mx = x0 + W - mini
      const maxCh = Math.max(1, ...lines.map((s) => s.length))
      const msc = (mini * 0.8) / maxCh
      const mlh = Math.min(fs * 0.5, (lh * n) / n)
      c.fillStyle = 'rgba(0,0,0,0.18)'
      c.fillRect(mx, cy0 + tabH, mini, lh * n + pad * 2)
      c.fillStyle = 'rgba(255,255,255,0.05)'
      c.fillRect(mx, ay - pad * 0.5, mini, mlh * (cl + 2))
      let caretX = ax
      for (let i = 0; i <= cl; i++) {
        const y = ay + lh * (i + 0.5)
        if (i === cl) {
          c.fillStyle = 'rgba(255,255,255,0.045)'
          c.fillRect(x0 + 1, y - lh / 2, W - mini - 2, lh)
        }
        text(c, String(i + 1), x0 + gut, y, { size: fs * 0.88, fam: 'mono', color: i === cl ? '#C8CCD4' : '#4B5263', align: 'right' })
        const vis = i < cl ? lines[i].length : cc
        let x = ax
        let idx = 0
        for (const [t, col] of tokens(lines[i])) {
          if (idx >= vis) break
          const s = t.slice(0, vis - idx)
          if (t.trim()) {
            c.fillStyle = rgba(col, 0.55)
            c.fillRect(mx + mini * 0.1 + idx * msc, ay + mlh * i, Math.max(1, s.length * msc), mlh * 0.55)
          }
          x += text(c, s, x, y, { size: fs, fam: 'mono', color: col, align: 'left' })
          idx += t.length
        }
        if (i === cl) caretX = x
      }
      // 光标
      if (typing || fract(m.t * 1.1) < 0.55) {
        c.fillStyle = '#E8E8E8'
        c.fillRect(caretX, ay + lh * (cl + 0.5) - fs * 0.65, Math.max(1.5, fs * 0.09), fs * 1.3)
      }
      // 自动补全：光标正在「.xxx」里时弹出
      const L = lines[cl]
      let s0 = cc
      while (s0 > 0 && /[\w$]/.test(L[s0 - 1])) s0--
      if (typing && s0 > 0 && L[s0 - 1] === '.') {
        let e0 = s0
        while (e0 < L.length && /[\w$]/.test(L[e0])) e0++
        if (cc < e0) {
          const word = L.slice(s0, e0)
          const opts = [word, ...['then', 'toString', 'valueOf'].filter((x) => x !== word)].slice(0, 3)
          const ofs = fs * 0.88
          const ow = Math.max(...opts.map((o) => measure(c, o, { size: ofs, fam: 'mono' }))) + fs * 6.5
          const px = caretX - measure(c, L.slice(s0, cc), { size: fs, fam: 'mono' }) - fs * 1.7
          const py = ay + lh * (cl + 1) + fs * 0.15
          const oh = lh * 0.9
          shadow(c, 'rgba(0,0,0,0.5)', fs, fs * 0.3)
          fillRR(c, px, py, ow, oh * 3 + fs * 0.4, fs * 0.3, '#252630')
          noShadow(c)
          strokeRR(c, px, py, ow, oh * 3 + fs * 0.4, fs * 0.3, 'rgba(255,255,255,0.12)', 1)
          opts.forEach((o, j) => {
            const oy = py + fs * 0.2 + oh * (j + 0.5)
            if (j === 0) fillRR(c, px + fs * 0.2, oy - oh * 0.46, ow - fs * 0.4, oh * 0.92, fs * 0.2, rgba(acc, 0.4))
            fillRR(c, px + fs * 0.6, oy - fs * 0.33, fs * 0.66, fs * 0.66, fs * 0.12, j === 0 ? '#B180D7' : '#3B9EFF')
            text(c, o, px + fs * 1.65, oy, { size: ofs, fam: 'mono', color: '#D4D4D4', align: 'left' })
            if (j === 0 && cc > s0) text(c, o.slice(0, cc - s0), px + fs * 1.65, oy, { size: ofs, weight: 800, fam: 'mono', color: '#4FC1FF', align: 'left' })
            if (j === 0) text(c, 'method', px + ow - fs * 0.5, oy, { size: ofs * 0.8, fam: 'mono', color: 'rgba(255,255,255,0.45)', align: 'right' })
          })
        }
      }
      // 状态栏
      const sy = y0 + H - stH
      c.save()
      rr(c, x0, y0, W, H, bar * 0.45)
      c.clip()
      c.fillStyle = acc
      c.fillRect(x0, sy, W, stH)
      c.restore()
      const ss = stH * 0.46
      const sm = sy + stH / 2
      const bx = x0 + bar * 0.5
      c.save()
      c.strokeStyle = '#FFFFFF'
      c.lineWidth = Math.max(1, ss * 0.12)
      c.beginPath()
      c.moveTo(bx, sm - ss * 0.45)
      c.lineTo(bx, sm + ss * 0.45)
      c.moveTo(bx + ss * 0.55, sm - ss * 0.3)
      c.quadraticCurveTo(bx + ss * 0.55, sm + ss * 0.1, bx, sm + ss * 0.2)
      c.stroke()
      c.restore()
      dot(c, bx, sm - ss * 0.45, ss * 0.15, '#FFFFFF')
      dot(c, bx, sm + ss * 0.45, ss * 0.15, '#FFFFFF')
      dot(c, bx + ss * 0.55, sm - ss * 0.35, ss * 0.15, '#FFFFFF')
      text(c, 'main', bx + ss * 1.1, sm, { size: ss, weight: 600, color: '#FFFFFF', align: 'left' })
      text(c, `Ln ${cl + 1}, Col ${cc + 1}    UTF-8    ${m.s('sub')}`, x0 + W - bar * 0.5, sm, { size: ss, weight: 600, color: '#FFFFFF', align: 'right', maxW: W * 0.6 })
      c.restore()
    }
  }),

  motion({
    id: 'te-terminal',
    name: '终端命令',
    cat: 'tech',
    sec: 8,
    build: 4.8,
    note: '命令行终端窗口：深色半透明终端，提示符带绿色箭头、目录名和 git 分支，命令一个字一个字敲完回车；输出逐行刷出来，每行先是一个转圈的加载环，跑完变成绿色对勾（「!」开头变黄色警告、「✗」开头变红色报错）；然后一条分格进度条充到 100%，最后一行强调色四角星 + 完成用时，并出现新的提示符和闪烁块光标。开发教程、部署演示、AI 工具安装用',
    params: [
      P.text('text', '命令', 'npm run build'),
      P.text('data', '输出（分号分隔，✓ ! ✗ 开头上色）', '✓ 类型检查通过；✓ 编译 128 个模块；✓ 生成静态页面 24/24；! 包体积提示：vendor.js 812 KB'),
      P.text('sub', '完成提示', 'Done in 3.2s'),
      P.text('dir', '目录', '~/aero-app'),
      P.accent('#22D3EE')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#22D3EE')
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const outs = items(m.s('data'), 7).map((s) => {
        const ch = s[0]
        const kind = ch === '✓' || ch === '√' ? 1 : ch === '!' || ch === '！' ? 2 : ch === '✗' || ch === '×' ? 3 : 0
        return { kind, s: kind ? s.slice(1).trim() : s }
      })
      const n = outs.length
      const W = m.P ? z.W : Math.min(z.W * 0.62, u * 110)
      const bar = m.P ? u * 5.4 : u * 4.2
      const fs = m.P ? u * 3.1 : u * 2.5
      const lh = fs * 1.75
      const pad = lh * 0.6
      const H = bar + pad * 2 + lh * (n + 4)
      const x0 = w / 2 - W / 2
      const y0 = (m.P ? h * 0.45 : h * 0.5) - H / 2 + (1 - kIn) * u * 3
      const dir = m.s('dir')
      c.save()
      c.globalAlpha = m.A * kIn
      const cy0 = appWin(c, x0, y0, W, H, bar, `zsh — ${dir}`, { bg: 'rgba(10,13,18,0.95)', barBg: '#1B1F27' })
      const lx = x0 + fs * 1.2
      const row = (i: number): number => cy0 + pad + lh * (i + 0.5)
      const mono = (s: string, x: number, y: number, col: string, wt = 600): number => text(c, s, x, y, { size: fs, weight: wt, fam: 'mono', color: col, align: 'left' })
      const prompt = (y: number, typed: string, caret: boolean): void => {
        c.save()
        c.strokeStyle = GREEN
        c.lineWidth = Math.max(1.5, fs * 0.16)
        c.lineCap = 'round'
        c.lineJoin = 'round'
        c.beginPath()
        c.moveTo(lx, y - fs * 0.3)
        c.lineTo(lx + fs * 0.38, y)
        c.lineTo(lx, y + fs * 0.3)
        c.stroke()
        c.restore()
        let x = lx + fs * 0.95
        x += mono(dir, x, y, acc, 800) + fs * 0.6
        x += mono('git:(', x, y, '#7AA2F7', 700)
        x += mono('main', x, y, '#F7768E', 700)
        x += mono(')', x, y, '#7AA2F7', 700) + fs * 0.6
        x += mono(typed, x, y, '#E6EDF3')
        if (caret) {
          c.fillStyle = rgba('#E6EDF3', 0.85)
          c.fillRect(x + fs * 0.08, y - fs * 0.62, fs * 0.58, fs * 1.24)
        }
      }
      const cmd = m.s('text')
      const t0 = 0.6
      const cps = 16
      const tEnter = t0 + cmd.length / cps + 0.35
      const typed = cmd.slice(0, Math.floor(Math.max(0, m.T - t0) * cps))
      prompt(row(0), typed, m.T < tEnter && (m.T < tEnter - 0.35 || fract(m.t * 1.2) < 0.55))
      // 逐行输出
      const tO = tEnter + 0.1
      const lw = Math.max(1.5, fs * 0.15)
      outs.forEach((o, i) => {
        const ts = tO + i * 0.36
        if (m.T < ts) return
        const done = m.T >= ts + 0.3
        const y = row(1 + i)
        const ix = lx + fs * 0.45
        if (!done) {
          c.save()
          c.strokeStyle = rgba(acc, 0.9)
          c.lineWidth = lw
          c.lineCap = 'round'
          c.beginPath()
          const a0 = m.T * 9
          c.arc(ix, y, fs * 0.34, a0, a0 + TAU * 0.7)
          c.stroke()
          c.restore()
        } else if (o.kind === 2) {
          c.beginPath()
          c.moveTo(ix, y - fs * 0.42)
          c.lineTo(ix + fs * 0.44, y + fs * 0.36)
          c.lineTo(ix - fs * 0.44, y + fs * 0.36)
          c.closePath()
          c.fillStyle = '#FBBF24'
          c.fill()
          text(c, '!', ix, y + fs * 0.08, { size: fs * 0.6, weight: 900, color: INK })
        } else if (o.kind === 3) {
          line(c, ix - fs * 0.26, y - fs * 0.26, ix + fs * 0.26, y + fs * 0.26, RED, lw)
          line(c, ix + fs * 0.26, y - fs * 0.26, ix - fs * 0.26, y + fs * 0.26, RED, lw)
        } else if (o.kind === 1) tick(c, ix, y, fs, GREEN, lw)
        else dot(c, ix, y, fs * 0.12, 'rgba(201,209,217,0.6)')
        const col = !done ? 'rgba(201,209,217,0.5)' : o.kind === 2 ? '#FBBF24' : o.kind === 3 ? '#FF7B72' : '#C9D1D9'
        text(c, o.s, lx + fs * 1.5, y, { size: fs, weight: 600, fam: 'mono', color: col, align: 'left', maxW: W - fs * 3.2 })
      })
      // 分格进度条
      const tP = tO + n * 0.36 + 0.1
      if (m.T >= tP) {
        const y = row(1 + n)
        const kp = m.k(tP, 1, E.io2)
        const bx = lx + mono('bundle', lx, y, 'rgba(201,209,217,0.7)') + fs * 0.8
        const bw = x0 + W - fs * 4.6 - bx
        const seg = 24
        const sw = bw / seg
        const on = Math.floor(seg * kp)
        c.beginPath()
        for (let j = on; j < seg; j++) c.rect(bx + j * sw, y - fs * 0.38, sw * 0.7, fs * 0.76)
        c.fillStyle = 'rgba(255,255,255,0.08)'
        c.fill()
        c.beginPath()
        for (let j = 0; j < on; j++) c.rect(bx + j * sw, y - fs * 0.38, sw * 0.7, fs * 0.76)
        c.fillStyle = kp >= 1 ? GREEN : acc
        c.fill()
        text(c, `${Math.round(kp * 100)}%`, x0 + W - fs * 1.2, y, { size: fs, weight: 800, fam: 'mono', color: kp >= 1 ? GREEN : '#E6EDF3', align: 'right' })
      }
      const tD = tP + 1.1
      if (m.T >= tD) {
        const kd = m.k(tD, 0.35, E.outBack)
        const y = row(2 + n)
        star4(c, lx + fs * 0.45, y, fs * 0.5 * kd, acc)
        text(c, m.s('sub'), lx + fs * 1.5, y, { size: fs, weight: 800, fam: 'mono', color: acc, align: 'left', a: clamp(kd) })
      }
      if (m.T >= tD + 0.35) prompt(row(3 + n), '', fract(m.t * 1.2) < 0.55)
      c.restore()
    }
  }),

  motion({
    id: 'te-ai-chat',
    name: 'AI 对话',
    cat: 'tech',
    sec: 9,
    build: 5.2,
    note: 'AI 助手对话界面：深色圆角面板，顶部助手头像（渐变圆 + 四角星）+ 名字 + 模型标签；用户的提问气泡从右下角弹出来，接着助手头像旁出现「正在思考」流光文字和三个跳动小点，思考完折叠成「已思考 x 秒」，回答一个字一个字流式吐出、末尾跟着一颗发光的光标点；说完出现复制/重试小图标，底部输入框的发送键从「停止」方块变回上箭头。AI 工具测评、提示词教学、AI 新闻用',
    params: [
      P.text('text', '提问', '帮我用三句话解释什么是大模型'),
      P.text('data', 'AI 回答', '大模型是用海量文本训练出来的神经网络。它通过预测下一个词来学会语言的规律。参数越多、数据越好，它就越能理解和生成复杂内容。'),
      P.text('sub', '助手名', 'Claude'),
      P.text('model', '模型标签', 'Opus 5'),
      P.accent('#D97757')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#D97757')
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const W = m.P ? z.W : Math.min(z.W * 0.6, u * 108)
      const fs = m.P ? u * 3.4 : u * 2.6
      const lh = fs * 1.62
      const pad = fs * 1.1
      const headH = fs * 3.2
      const uW = W * 0.74
      const uLines = wrap(c, m.s('text'), uW - pad * 2, fs, 3)
      const x0 = w / 2 - W / 2
      const atx = x0 + pad + fs * 2.2
      const aLines = wrap(c, m.s('data'), W - pad * 2 - fs * 2.6, fs, 8, undefined, 500)
      const uH = uLines.length * lh + pad * 1.1
      const inH = fs * 3.1
      const thinkH = lh * 1.2
      const H = headH + pad + uH + pad + thinkH + aLines.length * lh + lh * 1.3 + inH + pad
      const y0 = (m.P ? h * 0.45 : h * 0.5) - H / 2 + (1 - kIn) * u * 3
      const avatar = (x: number, y: number, r: number, pulse = 0): void => {
        if (pulse > 0) {
          c.save()
          c.globalCompositeOperation = 'lighter'
          glow(c, x, y, r * 2.4, acc, 0.35 * pulse)
          c.restore()
        }
        dot(c, x, y, r, lin(c, x - r, y - r, x + r, y + r, [shade(acc, 0.25), shade(acc, -0.3)]))
        star4(c, x, y, r * 0.58, '#FFFFFF')
      }
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, x0, y0, W, H, fs * 1.2, { a: 0.93, tint: '#141416' })
      // 头部
      const hx = x0 + pad + fs * 0.9
      const hy = y0 + headH / 2
      avatar(hx, hy, fs * 0.9)
      const nw = text(c, m.s('sub'), hx + fs * 1.4, hy, { size: fs * 1.05, weight: 800, color: '#FFFFFF', align: 'left' })
      const md = m.s('model')
      if (md) {
        const mx = hx + fs * 1.4 + nw + fs * 0.6
        const mw = measure(c, md, { size: fs * 0.7, weight: 700 }) + fs * 1.1
        fillRR(c, mx, hy - fs * 0.62, mw, fs * 1.24, fs * 0.62, rgba(acc, 0.18))
        strokeRR(c, mx, hy - fs * 0.62, mw, fs * 1.24, fs * 0.62, rgba(acc, 0.55), 1)
        text(c, md, mx + mw / 2, hy, { size: fs * 0.7, weight: 700, color: shade(acc, 0.35) })
      }
      line(c, x0 + pad * 0.5, y0 + headH, x0 + W - pad * 0.5, y0 + headH, 'rgba(255,255,255,0.08)', 1)
      // 用户气泡（从右下角弹出）
      const tU = 0.5
      const ku = m.k(tU, 0.5, E.outBack)
      const uy = y0 + headH + pad
      const bw = Math.min(uW, Math.max(...uLines.map((s) => measure(c, s, { size: fs, weight: 600 }))) + pad * 2)
      const bx = x0 + W - pad - bw
      if (ku > 0) {
        c.save()
        c.translate(bx + bw, uy + uH)
        c.scale(ku, ku)
        c.translate(-(bx + bw), -(uy + uH))
        fillRR(c, bx, uy, bw, uH, fs * 0.9, '#2C2D33')
        uLines.forEach((s, i) => text(c, s, bx + pad, uy + pad * 0.55 + lh * (i + 0.5), { size: fs, weight: 600, color: '#F2F2F2', align: 'left' }))
        c.restore()
      }
      // 思考
      const tT = tU + 0.6
      const tA = tT + 1.5
      const ty = uy + uH + pad + thinkH / 2
      const tx = x0 + pad + fs * 0.9
      const total = aLines.reduce((s, l) => s + l.length, 0)
      const cps = Math.max(14, total / 2.6)
      const shown = Math.floor(Math.max(0, m.T - tA) * cps)
      const streaming = m.T >= tA && shown < total
      if (m.T >= tT) {
        const thinking = m.T < tA
        avatar(tx, ty, fs * 0.78, thinking ? 0.6 + 0.4 * Math.sin(m.T * 6) : streaming ? 0.5 : 0)
        const lx = tx + fs * 1.3
        if (thinking) {
          const lab = '正在思考'
          const lw = text(c, lab, lx, ty, { size: fs * 0.9, weight: 600, color: 'rgba(255,255,255,0.45)', align: 'left' })
          const sx = lx - fs * 2 + fract((m.T - tT) * 0.9) * (lw + fs * 4)
          text(c, lab, lx, ty, { size: fs * 0.9, weight: 600, color: lin(c, sx - fs * 2, 0, sx + fs * 2, 0, ['rgba(255,255,255,0)', 'rgba(255,255,255,0.95)', 'rgba(255,255,255,0)']), align: 'left' })
          for (let j = 0; j < 3; j++) dot(c, lx + lw + fs * (0.6 + j * 0.55), ty - Math.max(0, Math.sin(m.T * 7 - j * 0.9)) * fs * 0.28, fs * 0.12, 'rgba(255,255,255,0.65)')
        } else {
          const lw = text(c, `已思考 ${(tA - tT).toFixed(1)} 秒`, lx, ty, { size: fs * 0.85, weight: 600, color: 'rgba(255,255,255,0.42)', align: 'left' })
          const cx2 = lx + lw + fs * 0.6
          line(c, cx2 - fs * 0.2, ty - fs * 0.12, cx2, ty + fs * 0.1, 'rgba(255,255,255,0.42)', Math.max(1, fs * 0.08))
          line(c, cx2, ty + fs * 0.1, cx2 + fs * 0.2, ty - fs * 0.12, 'rgba(255,255,255,0.42)', Math.max(1, fs * 0.08))
        }
      }
      // 流式回答
      const ay0 = ty + thinkH / 2 + lh * 0.5
      let left = shown
      let endX = atx
      let endY = ay0
      for (let i = 0; i < aLines.length && left > 0; i++) {
        const s = aLines[i].slice(0, left)
        left -= aLines[i].length
        endY = ay0 + lh * i
        endX = atx + text(c, s, atx, endY, { size: fs, weight: 500, color: '#ECECEC', align: 'left' })
      }
      if (streaming) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        glow(c, endX + fs * 0.5, endY, fs * 0.9, acc, 0.6)
        c.restore()
        dot(c, endX + fs * 0.5, endY, fs * 0.3, acc)
      }
      // 回答完的操作图标
      const kd = m.k(tA + total / cps + 0.2, 0.4)
      if (kd > 0) {
        const iy = ay0 + lh * (aLines.length - 0.5) + lh * 0.65
        const ic = rgba('#FFFFFF', 0.45 * kd)
        const s = fs * 0.36
        strokeRR(c, atx, iy - s, s * 1.5, s * 1.8, s * 0.25, ic, Math.max(1, fs * 0.07))
        strokeRR(c, atx + s * 0.5, iy - s * 0.6, s * 1.5, s * 1.8, s * 0.25, ic, Math.max(1, fs * 0.07))
        const rx = atx + fs * 1.8
        c.save()
        c.strokeStyle = ic
        c.lineWidth = Math.max(1, fs * 0.07)
        c.beginPath()
        c.arc(rx, iy, s * 0.9, -0.6, TAU * 0.78)
        c.stroke()
        c.restore()
        line(c, rx + s * 0.75, iy - s * 0.95, rx + s * 0.75, iy - s * 0.35, ic, Math.max(1, fs * 0.07))
      }
      // 输入框
      const iy = y0 + H - pad - inH
      fillRR(c, x0 + pad, iy, W - pad * 2, inH, inH * 0.35, 'rgba(255,255,255,0.06)')
      strokeRR(c, x0 + pad, iy, W - pad * 2, inH, inH * 0.35, 'rgba(255,255,255,0.1)', 1)
      text(c, `给 ${m.s('sub')} 发消息…`, x0 + pad * 1.8, iy + inH / 2, { size: fs * 0.9, weight: 500, color: 'rgba(255,255,255,0.35)', align: 'left', maxW: W * 0.6 })
      const sbx = x0 + W - pad - inH * 0.55
      const sby = iy + inH / 2
      const busy = m.T >= tU && (m.T < tA || streaming)
      dot(c, sbx, sby, inH * 0.32, busy ? 'rgba(255,255,255,0.9)' : acc)
      if (busy) fillRR(c, sbx - inH * 0.1, sby - inH * 0.1, inH * 0.2, inH * 0.2, inH * 0.03, INK)
      else {
        const a = inH * 0.15
        line(c, sbx, sby + a, sbx, sby - a, '#FFFFFF', Math.max(1.5, inH * 0.06))
        line(c, sbx - a * 0.75, sby - a * 0.2, sbx, sby - a, '#FFFFFF', Math.max(1.5, inH * 0.06))
        line(c, sbx + a * 0.75, sby - a * 0.2, sbx, sby - a, '#FFFFFF', Math.max(1.5, inH * 0.06))
      }
      c.restore()
    }
  }),

  motion({
    id: 'te-neural-net',
    name: '神经网络',
    cat: 'tech',
    sec: 8,
    build: 3,
    note: '神经网络前向传播示意：输入层、隐藏层、输出层的节点竖排成几列，层与层之间全连接细线（正权重青色、负权重品红，粗细深浅按权重），一波信号光点沿着连线逐层往前跑，经过的节点按激活强度亮起；最后输出层每个类别旁一条概率条充到对应百分比，最高的那一类发光高亮，信号循环往复。AI 原理科普、深度学习入门、模型讲解用',
    params: [P.text('text', '标题', '神经网络如何认出一只猫'), P.text('net', '各层节点数（逗号）', '4,6,6'), P.text('data', '输出:概率（分号分隔）', '猫:92；狗:6；狐狸:2'), P.accent(CYAN)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', CYAN)
      const neg = '#FF4FD8'
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const outs = items(m.s('data'), 5)
        .map(kv)
        .map(([k, v]) => ({ k, v: clamp((parseFloat(v) || 0) / 100) }))
      const hid = m
        .s('net')
        .split(/[,，\s]+/)
        .filter(Boolean)
        .map((x) => Math.round(clamp(Number(x) || 3, 1, 9)))
        .slice(0, 5)
      const layers = [...(hid.length ? hid : [4, 6]), Math.max(1, outs.length)]
      const NL = layers.length
      const maxN = Math.max(...layers)
      const W = m.P ? z.W : Math.min(z.W * 0.82, u * 150)
      const fs = m.P ? u * 3.1 : u * 2.4
      const Hn = m.P ? Math.min(h * 0.34, W * 0.75) : h * 0.46
      const x0 = w / 2 - W / 2
      const cy = m.P ? h * 0.47 : h * 0.54
      const netW = W * (m.P ? 0.62 : 0.66)
      const sp = Hn / maxN
      const nr = Math.min(sp * 0.3, fs * 0.95)
      const px = (l: number): number => x0 + fs * 2 + (netW - fs * 3) * (l / Math.max(1, NL - 1))
      const py = (l: number, i: number): number => cy + (i - (layers[l] - 1) / 2) * sp
      const PH = Hn + fs * 7.5
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, x0, cy - Hn / 2 - fs * 4.4, W, PH, u * 2, { a: 0.88, tint: '#070B14' })
      c.restore()
      text(c, m.s('text'), x0 + fs * 1.4, cy - Hn / 2 - fs * 2.4, { size: fs * 1.35, weight: 900, color: '#FFFFFF', align: 'left', a: kIn, maxW: W * 0.9 })
      // 连线
      const cyc = 0.5 * (NL - 1) + 1.4
      const ph = m.T > 0.9 ? (m.T - 0.9) % cyc : -1
      const wt = (l: number, i: number, j: number): number => hash(l * 97 + i * 13 + j, 11) * 2 - 1
      for (let l = 0; l < NL - 1; l++) {
        const ke = m.k(0.25 + l * 0.15, 0.5, E.out2)
        if (ke <= 0) continue
        for (const [sign, col] of [
          [1, acc],
          [-1, neg]
        ] as Array<[number, string]>) {
          for (const band of [0, 1]) {
            c.beginPath()
            for (let i = 0; i < layers[l]; i++)
              for (let j = 0; j < layers[l + 1]; j++) {
                const v = wt(l, i, j)
                if (Math.sign(v) !== sign || (Math.abs(v) > 0.55 ? 1 : 0) !== band) continue
                const ax = px(l)
                const ay = py(l, i)
                c.moveTo(ax, ay)
                c.lineTo(lerp(ax, px(l + 1), ke), lerp(ay, py(l + 1, j), ke))
              }
            c.strokeStyle = rgba(col, band ? 0.42 : 0.16)
            c.lineWidth = Math.max(1, u * (band ? 0.22 : 0.12))
            c.stroke()
          }
        }
        // 信号光点
        const p = ph < 0 ? -1 : (ph - l * 0.5) / 0.5
        if (p > 0 && p < 1) {
          for (const [sign, col] of [
            [1, '#E6FDFF'],
            [-1, '#FFD6F6']
          ] as Array<[number, string]>) {
            c.beginPath()
            for (let i = 0; i < layers[l]; i++)
              for (let j = 0; j < layers[l + 1]; j++) {
                const v = wt(l, i, j)
                if (Math.sign(v) !== sign || Math.abs(v) < 0.3) continue
                const qx = lerp(px(l), px(l + 1), E.io2(p))
                const qy = lerp(py(l, i), py(l + 1, j), E.io2(p))
                const r = nr * (0.12 + Math.abs(v) * 0.16)
                c.moveTo(qx + r, qy)
                c.arc(qx, qy, r, 0, TAU)
              }
            c.fillStyle = col
            c.fill()
          }
        }
      }
      // 节点
      const best = outs.reduce((b, o, i) => (o.v > outs[b].v ? i : b), 0)
      const tOut = 0.9 + (NL - 1) * 0.5
      for (let l = 0; l < NL; l++) {
        const kn = m.k(0.2 + l * 0.15, 0.45, E.outBack)
        if (kn <= 0) continue
        const lit = ph < 0 ? 0 : Math.max(0, 1 - Math.abs(ph - l * 0.5) / 0.4)
        for (let i = 0; i < layers[l]; i++) {
          const x = px(l)
          const y = py(l, i)
          const act = l === NL - 1 ? (outs[i]?.v ?? 0) : 0.25 + hash(l * 31 + i, 5) * 0.75
          const b = act * lit
          if (b > 0.05) {
            c.save()
            c.globalCompositeOperation = 'lighter'
            glow(c, x, y, nr * 3, acc, 0.5 * b)
            c.restore()
          }
          dot(c, x, y, nr * kn, '#0C1322')
          dot(c, x, y, nr * kn * 0.72, rgba(acc, 0.12 + 0.8 * b + (l === NL - 1 && i === best && m.T > tOut ? 0.5 : 0)))
          c.save()
          c.strokeStyle = rgba(acc, 0.55 + 0.45 * b)
          c.lineWidth = Math.max(1, u * 0.2)
          c.beginPath()
          c.arc(x, y, nr * kn, 0, TAU)
          c.stroke()
          c.restore()
        }
        const lab = l === 0 ? '输入层' : l === NL - 1 ? '输出层' : NL > 3 ? `隐藏层 ${l}` : '隐藏层'
        text(c, lab, px(l), cy + Hn / 2 + fs * 1.5, { size: fs * 0.78, weight: 700, color: 'rgba(255,255,255,0.5)', a: kn })
      }
      // 输出概率
      const ox = px(NL - 1) + nr + fs * 1.1
      const bwid = x0 + W - fs * 1.4 - ox
      outs.forEach((o, i) => {
        const y = py(NL - 1, i)
        const ko = m.k(tOut + i * 0.08, 0.8, E.out3)
        const top = i === best
        text(c, o.k, ox, y - fs * 0.55, { size: fs * 0.95, weight: top ? 900 : 700, color: top ? '#FFFFFF' : 'rgba(255,255,255,0.7)', align: 'left', a: kIn, maxW: bwid * 0.7 })
        text(c, `${Math.round(o.v * 100 * ko)}%`, ox + bwid, y - fs * 0.55, { size: fs * 0.95, weight: 900, fam: 'num', color: top ? acc : 'rgba(255,255,255,0.7)', align: 'right', a: kIn })
        fillRR(c, ox, y + fs * 0.25, bwid, fs * 0.42, fs * 0.21, 'rgba(255,255,255,0.08)')
        if (ko > 0) fillRR(c, ox, y + fs * 0.25, Math.max(fs * 0.42, bwid * o.v * ko), fs * 0.42, fs * 0.21, top ? acc : 'rgba(255,255,255,0.35)')
      })
    }
  }),

  motion({
    id: 'te-speed-test',
    name: '网速测速',
    cat: 'tech',
    sec: 8,
    build: 6.2,
    note: '网速测速仪表：一块 270° 弧形仪表，刻度是测速软件常用的非线性刻度（0·5·10·50·100·250·500·1000），先测延迟（ms 数字跳动），再测下载——指针带着真实的抖动冲上去、弧条用渐变填满、中间大数字实时跳，锁定后指针回零，换另一种颜色测上传；底部三栏结果（延迟 / 下载 / 上传，带上下箭头图标）依次落定。宽带/5G/Wi-Fi 测评、路由器评测、机场网络吐槽用',
    params: [
      P.num('down', '下载 Mbps', 942, 1, 1000, 1),
      P.num('up', '上传 Mbps', 186, 1, 1000, 1),
      P.num('ping', '延迟 ms', 8, 1, 999, 1),
      P.text('text', '节点', '上海电信 · 5G SA'),
      P.accent('#00E0B0')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#00E0B0')
      const upCol = '#A855F7'
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const down = clamp(m.n('down', 942), 0, 1000)
      const up = clamp(m.n('up', 186), 0, 1000)
      const ping = Math.round(m.n('ping', 8))
      const marks = [0, 5, 10, 50, 100, 250, 500, 1000]
      const frac = (v: number): number => {
        for (let i = 1; i < marks.length; i++) if (v <= marks[i]) return (i - 1 + (v - marks[i - 1]) / (marks[i] - marks[i - 1])) / (marks.length - 1)
        return 1
      }
      const R = m.P ? w * 0.33 : h * 0.26
      const cx = w / 2
      const cy = (m.P ? h * 0.4 : h * 0.44) + (1 - kIn) * u * 3
      const fs = R * 0.1
      // 阶段
      const tD = 1.3
      const tD1 = 3.5
      const tU = 3.95
      const tU1 = 5.9
      const run = (t0: number, t1: number, target: number, seed: number): number => {
        const p = clamp((m.T - t0) / (t1 - t0))
        const jit = (Math.sin(m.T * 17 + seed) * 0.6 + Math.sin(m.T * 29 + seed * 2) * 0.4) * 0.07 * (1 - p) * p * 4
        return Math.max(0, target * E.out3(clamp(p * 1.6)) * (1 + jit))
      }
      let v = 0
      let col = acc
      let phase = '延迟'
      if (m.T >= tD && m.T < tD1) {
        v = run(tD, tD1, down, 1)
        phase = '下载'
      } else if (m.T >= tD1 && m.T < tU) {
        v = down * (1 - E.io2((m.T - tD1) / (tU - tD1)))
        phase = '下载'
      } else if (m.T >= tU) {
        v = m.T < tU1 ? run(tU, tU1, up, 4) : up * (1 - m.k(tU1 + 0.2, 0.5, E.io2))
        col = upCol
        phase = '上传'
      }
      const a0 = Math.PI * 0.75
      const span = Math.PI * 1.5
      c.save()
      c.globalAlpha = m.A * kIn
      // 底盘
      c.fillStyle = radial(c, cx, cy, 0, R * 1.35, ['rgba(6,10,16,0.82)', 'rgba(6,10,16,0.6)', 'rgba(6,10,16,0)'])
      c.beginPath()
      c.arc(cx, cy, R * 1.35, 0, TAU)
      c.fill()
      c.lineCap = 'round'
      c.lineWidth = R * 0.11
      c.strokeStyle = 'rgba(255,255,255,0.08)'
      c.beginPath()
      c.arc(cx, cy, R, a0, a0 + span)
      c.stroke()
      const fv = frac(v)
      if (fv > 0.002) {
        c.strokeStyle = lin(c, cx - R, cy, cx + R, cy, [shade(col, -0.35), col, shade(col, 0.45)])
        c.beginPath()
        c.arc(cx, cy, R, a0, a0 + span * fv)
        c.stroke()
      }
      c.restore()
      // 刻度
      marks.forEach((mk, i) => {
        const an = a0 + span * (i / (marks.length - 1))
        const on = fv >= i / (marks.length - 1) - 0.001 && v > 0
        text(c, String(mk), cx + Math.cos(an) * R * 0.76, cy + Math.sin(an) * R * 0.76, { size: fs * 0.95, weight: 700, fam: 'num', color: on ? '#FFFFFF' : 'rgba(255,255,255,0.45)', a: kIn })
      })
      c.beginPath()
      for (let i = 0; i <= 56; i++) {
        const an = a0 + span * (i / 56)
        const r1 = R * (i % 8 === 0 ? 0.86 : 0.89)
        c.moveTo(cx + Math.cos(an) * r1, cy + Math.sin(an) * r1)
        c.lineTo(cx + Math.cos(an) * R * 0.92, cy + Math.sin(an) * R * 0.92)
      }
      c.strokeStyle = rgba('#FFFFFF', 0.3 * kIn)
      c.lineWidth = Math.max(1, R * 0.008)
      c.stroke()
      // 指针
      const na = a0 + span * fv
      const tipX = cx + Math.cos(na) * R * 0.84
      const tipY = cy + Math.sin(na) * R * 0.84
      const nx = Math.cos(na + Math.PI / 2) * R * 0.035
      const ny = Math.sin(na + Math.PI / 2) * R * 0.035
      c.beginPath()
      c.moveTo(cx + nx, cy + ny)
      c.lineTo(tipX, tipY)
      c.lineTo(cx - nx, cy - ny)
      c.closePath()
      c.fillStyle = lin(c, cx, cy, tipX, tipY, [rgba(col, 0), rgba(col, 0.9 * kIn), rgba('#FFFFFF', kIn)])
      c.fill()
      if (v > 0) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        glow(c, tipX, tipY, R * 0.12, col, 0.6)
        c.restore()
      }
      dot(c, cx, cy, R * 0.05, '#1A2230')
      dot(c, cx, cy, R * 0.025, col)
      // 中间读数
      const pingShow = m.T < tD ? Math.round(ping * (1.6 - 0.6 * m.k(0.5, 0.7, E.out3)) + (m.T < 1.2 ? (hash(Math.floor(m.T * 12), 3) - 0.5) * ping : 0)) : ping
      const big = phase === '延迟' ? String(Math.max(1, pingShow)) : v >= 100 ? v.toFixed(0) : v.toFixed(1)
      text(c, big, cx, cy + R * 0.42, { size: R * 0.3, weight: 900, fam: 'num', color: '#FFFFFF', a: kIn, shadow: HALO, blur: u })
      text(c, phase === '延迟' ? 'ms' : 'Mbps', cx, cy + R * 0.66, { size: fs * 1.1, weight: 700, fam: 'en', color: 'rgba(255,255,255,0.6)', a: kIn })
      const arrow = (x: number, y: number, s: number, dir: number, cl: string): void => {
        c.save()
        c.strokeStyle = cl
        c.lineWidth = Math.max(1.5, s * 0.14)
        c.lineCap = 'round'
        c.lineJoin = 'round'
        c.beginPath()
        c.arc(x, y, s, 0, TAU)
        c.moveTo(x, y - s * 0.5 * dir)
        c.lineTo(x, y + s * 0.5 * dir)
        c.moveTo(x - s * 0.38, y + s * 0.12 * dir)
        c.lineTo(x, y + s * 0.5 * dir)
        c.lineTo(x + s * 0.38, y + s * 0.12 * dir)
        c.stroke()
        c.restore()
      }
      const py = cy - R * 0.2
      if (phase !== '延迟') arrow(cx - fs * 2.6, py, fs * 0.7, phase === '下载' ? 1 : -1, col)
      text(c, phase === '延迟' ? '测试延迟…' : phase, cx + (phase === '延迟' ? 0 : fs * 0.4), py, { size: fs * 1.25, weight: 800, color: '#FFFFFF', a: kIn })
      text(c, m.s('text'), cx, cy - R * 1.22, { size: fs * 1.15, weight: 700, color: 'rgba(255,255,255,0.75)', a: kIn, shadow: HALO, blur: u, maxW: R * 2.4 })
      // 结果三栏
      const ry = cy + R * 1.08
      const cw = R * 0.82
      const res: Array<[string, string, string, number, number, string]> = [
        ['延迟', String(ping), 'ms', 0, tD, '#FFD166'],
        ['下载', down >= 100 ? down.toFixed(0) : down.toFixed(1), 'Mbps', 1, tD1, acc],
        ['上传', up >= 100 ? up.toFixed(0) : up.toFixed(1), 'Mbps', -1, tU1, upCol]
      ]
      res.forEach(([lab, val, unit, dir, t, cl], i) => {
        const x = cx + (i - 1) * cw * 1.08
        const kr = m.k(t, 0.45, E.outBack)
        c.save()
        c.globalAlpha = m.A * kIn
        glass(c, x - cw / 2, ry, cw, fs * 5, fs * 0.8, { a: 0.8, tint: '#0A0F16' })
        c.restore()
        if (dir) arrow(x - cw * 0.3, ry + fs * 1.3, fs * 0.42, dir, cl)
        else dot(c, x - cw * 0.3, ry + fs * 1.3, fs * 0.3, cl)
        text(c, lab, x - cw * 0.3 + fs * 0.8, ry + fs * 1.3, { size: fs * 0.95, weight: 700, color: 'rgba(255,255,255,0.65)', align: 'left', a: kIn })
        if (kr > 0) {
          const vw = text(c, val, x - cw * 0.36, ry + fs * 3.3, { size: fs * 1.9 * Math.min(1.08, kr), weight: 900, fam: 'num', color: '#FFFFFF', align: 'left', a: clamp(kr), maxW: cw * 0.5 })
          text(c, unit, x - cw * 0.36 + vw + fs * 0.3, ry + fs * 3.5, { size: fs * 0.8, weight: 700, fam: 'en', color: cl, align: 'left', a: clamp(kr) })
        } else text(c, '—', x - cw * 0.36, ry + fs * 3.3, { size: fs * 1.6, weight: 700, color: 'rgba(255,255,255,0.3)', align: 'left', a: kIn })
      })
    }
  }),

  motion({
    id: 'te-face-id',
    name: '面容识别',
    cat: 'tech',
    sec: 5,
    build: 3.2,
    note: '面容 ID 解锁：屏幕中间一块 iOS 风格的深色圆角磨砂卡，里面是标准的面容 ID 图标（四个圆角边框 + 两只眼 + 鼻子 + 微笑），外圈一圈 60 根短刻度环；扫描时一道光线上下扫过，脸部区域浮出一片有立体弧度的点阵投射，刻度环随进度一根根变绿；识别成功后脸部图标淡出、一个绿色对勾一笔画出，刻度环整圈闪一下，下方出现「已解锁」。手机评测、隐私安全、科技解锁转场用',
    params: [P.text('text', '成功文字', '已解锁'), P.text('sub', '小字', 'Face ID'), P.accent(GREEN)],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', GREEN)
      const kIn = m.k(0, 0.45, E.outBack)
      if (kIn <= 0) return
      const S = m.P ? w * 0.42 : h * 0.42
      const cx = w / 2
      const cy = m.P ? h * 0.42 : h * 0.47
      const tS = 0.5
      const tOK = 2.3
      const p = clamp((m.T - tS) / (tOK - tS))
      const ok = m.T >= tOK
      c.save()
      c.globalAlpha = m.A * clamp(kIn)
      c.translate(cx, cy)
      c.scale(0.9 + 0.1 * kIn, 0.9 + 0.1 * kIn)
      c.translate(-cx, -cy)
      const B = S * 1.22
      glass(c, cx - B / 2, cy - B / 2, B, B, B * 0.18, { a: 0.82, tint: '#1C1D22' })
      // 刻度环
      const N = 60
      const r1 = S * 0.46
      const r2 = S * 0.52
      const flash = ok ? Math.max(0, 1 - (m.T - tOK) / 0.6) : 0
      const lit = ok ? N : Math.floor(p * N)
      const ring = (from: number, to: number, col: string, lw: number): void => {
        c.beginPath()
        for (let i = from; i < to; i++) {
          const an = -Math.PI / 2 + (i / N) * TAU
          c.moveTo(cx + Math.cos(an) * r1, cy + Math.sin(an) * r1)
          c.lineTo(cx + Math.cos(an) * r2, cy + Math.sin(an) * r2)
        }
        c.strokeStyle = col
        c.lineWidth = lw
        c.lineCap = 'round'
        c.stroke()
      }
      const tw = Math.max(1.5, S * 0.018)
      ring(lit, N, 'rgba(255,255,255,0.22)', tw)
      ring(0, lit, acc, tw * (1 + flash * 0.6))
      if (flash > 0) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.strokeStyle = rgba(acc, 0.5 * flash)
        c.lineWidth = S * 0.08
        c.beginPath()
        c.arc(cx, cy, (r1 + r2) / 2, 0, TAU)
        c.stroke()
        c.restore()
      }
      // 面容 ID 图标
      const kf = ok ? 1 - m.k(tOK, 0.3, E.in3) : 1
      const G = S * 0.56 * (0.85 + 0.15 * kf)
      const gx = cx - G / 2
      const gy = cy - G / 2
      const glw = Math.max(1.5, S * 0.032)
      if (kf > 0) {
        c.save()
        c.globalAlpha *= kf
        c.strokeStyle = '#FFFFFF'
        c.lineWidth = glw
        c.lineCap = 'round'
        c.lineJoin = 'round'
        const br = G * 0.24
        c.beginPath()
        // 四个角
        c.moveTo(gx, gy + br)
        c.arcTo(gx, gy, gx + br, gy, br * 0.8)
        c.moveTo(gx + G - br, gy)
        c.arcTo(gx + G, gy, gx + G, gy + br, br * 0.8)
        c.moveTo(gx + G, gy + G - br)
        c.arcTo(gx + G, gy + G, gx + G - br, gy + G, br * 0.8)
        c.moveTo(gx + br, gy + G)
        c.arcTo(gx, gy + G, gx, gy + G - br, br * 0.8)
        // 眼、鼻、嘴
        c.moveTo(gx + G * 0.33, gy + G * 0.33)
        c.lineTo(gx + G * 0.33, gy + G * 0.42)
        c.moveTo(gx + G * 0.67, gy + G * 0.33)
        c.lineTo(gx + G * 0.67, gy + G * 0.42)
        c.moveTo(gx + G * 0.5, gy + G * 0.34)
        c.lineTo(gx + G * 0.5, gy + G * 0.56)
        c.lineTo(gx + G * 0.45, gy + G * 0.56)
        c.moveTo(gx + G * 0.33, gy + G * 0.68)
        c.quadraticCurveTo(gx + G * 0.5, gy + G * 0.8, gx + G * 0.67, gy + G * 0.68)
        c.stroke()
        c.restore()
      }
      // 扫描：点阵投射 + 扫描线
      if (m.T >= tS && !ok) {
        const sy = cy + Math.sin((m.T - tS) * 3.4 - Math.PI / 2) * G * 0.55
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.beginPath()
        const step = G / 13
        for (let iy = -7; iy <= 7; iy++)
          for (let ix = -6; ix <= 6; ix++) {
            const fx = ix / 6.5
            const fy = iy / 7.5
            if (fx * fx + fy * fy > 1) continue
            const dz = Math.sqrt(1 - fx * fx * 0.9 - fy * fy * 0.3)
            const x = cx + fx * G * 0.42 * (0.92 + 0.08 * dz)
            const y = cy + iy * step * 0.82
            const near = Math.max(0, 1 - Math.abs(y - sy) / (G * 0.35))
            const r = Math.max(0.6, S * 0.006 * (0.6 + dz) * (0.4 + near))
            if (near <= 0.05 && hash(ix + 20, iy + 40) > 0.5) continue
            c.moveTo(x + r, y)
            c.arc(x, y, r, 0, TAU)
          }
        c.fillStyle = rgba('#9BE8FF', 0.55)
        c.fill()
        c.fillStyle = lin(c, 0, sy - G * 0.12, 0, sy + G * 0.02, ['rgba(0,0,0,0)', rgba('#9BE8FF', 0.28)])
        c.fillRect(cx - G * 0.55, sy - G * 0.12, G * 1.1, G * 0.14)
        c.restore()
        line(c, cx - G * 0.55, sy, cx + G * 0.55, sy, rgba('#C9F3FF', 0.9), Math.max(1, S * 0.006))
      }
      // 对勾
      const kc = m.k(tOK + 0.15, 0.45, E.out3)
      if (kc > 0) {
        const s = G * 0.9
        const pts: Array<[number, number]> = [
          [cx - s * 0.3, cy + s * 0.02],
          [cx - s * 0.08, cy + s * 0.24],
          [cx + s * 0.32, cy - s * 0.24]
        ]
        const L1 = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1])
        const L2 = Math.hypot(pts[2][0] - pts[1][0], pts[2][1] - pts[1][1])
        const d = (L1 + L2) * kc
        c.save()
        c.strokeStyle = acc
        c.lineWidth = S * 0.05
        c.lineCap = 'round'
        c.lineJoin = 'round'
        c.beginPath()
        c.moveTo(pts[0][0], pts[0][1])
        if (d <= L1) c.lineTo(lerp(pts[0][0], pts[1][0], d / L1), lerp(pts[0][1], pts[1][1], d / L1))
        else {
          c.lineTo(pts[1][0], pts[1][1])
          c.lineTo(lerp(pts[1][0], pts[2][0], (d - L1) / L2), lerp(pts[1][1], pts[2][1], (d - L1) / L2))
        }
        c.stroke()
        c.restore()
      }
      c.restore()
      const kt = m.k(tOK + 0.35, 0.5, E.out3)
      const ty = cy + B / 2 + S * 0.16
      text(c, m.s('text'), cx, ty + (1 - kt) * u * 2, { size: S * 0.14, weight: 900, color: '#FFFFFF', a: kt, shadow: HALO, blur: u * 1.5 })
      if (ok) text(c, m.s('sub'), cx, ty + S * 0.15, { size: S * 0.065, weight: 700, color: acc, a: kt, ls: S * 0.005, shadow: HALO, blur: u })
      else if (m.T >= tS) text(c, '正在识别…', cx, ty, { size: S * 0.075, weight: 700, color: 'rgba(255,255,255,0.8)', a: clamp(kIn) * (0.6 + 0.4 * Math.sin(m.T * 6)), shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'te-notify-banner',
    name: '通知横幅',
    cat: 'tech',
    sec: 7,
    build: 3.6,
    note: '手机通知横幅堆叠：iOS 风格的磨砂圆角通知一条条从屏幕顶部弹簧式落下（App 彩色图标 + App 名 + 「现在」+ 粗体标题 + 正文），新的一条落下时旧的被往下挤、缩小变淡叠成一摞，最多露出三层；每条到位时图标轻轻一弹。消息轰炸、热点刷屏、群聊吐槽、App 功能介绍用',
    params: [P.text('data', '通知（App:标题:内容，分号分隔）', '日历:产品发布会:今天 10:00 · 线上直播；微信:项目群（8）:老板：发布会开始了没？；股票:科技板块 +5.2%:Aero 概念股集体涨停'), P.accent('#FFFFFF')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const list = items(m.s('data'), 5).map((s) => {
        const [app, rest] = kv(s)
        const [t, b] = kv(rest)
        return { app, t, b }
      })
      if (!list.length) return
      const W = m.P ? z.W : Math.min(z.W * 0.46, u * 86)
      const fs = m.P ? u * 3.2 : u * 2.3
      const bh = fs * 5
      const gap = fs * 0.55
      const top = m.P ? h * 0.1 : h * 0.07
      const x0 = w / 2 - W / 2
      const per = 0.95
      const pal = ['#FF453A', '#30D158', '#0A84FF', '#FF9F0A', '#BF5AF2', '#64D2FF']
      const arrived = (i: number): number => m.k(0.2 + i * per, 0.75, E.outBack)
      // 从旧到新画：最新那条在最上层
      for (let i = 0; i < list.length; i++) {
        const ka = arrived(i)
        if (ka <= 0) continue
        // 后面来了几条，自己就被往下挤几层
        let depth = 0
        for (let j = i + 1; j < list.length; j++) depth += clamp(m.k(0.2 + j * per, 0.6, E.out3))
        if (depth > 3) continue
        const sc = 1 - Math.min(depth, 3) * 0.05
        const yy = top + lerp(-bh * 1.6, 0, ka) + Math.min(depth, 2) * (bh * 0.2 + gap * 0.3) + Math.max(0, depth - 2) * fs * 0.3
        const a = clamp(ka * 1.5) * (depth > 2 ? clamp(3 - depth) : 1) * (1 - Math.min(depth, 2) * 0.2)
        const it = list[i]
        c.save()
        c.globalAlpha = m.A * a
        c.translate(w / 2, yy)
        c.scale(sc, sc)
        c.translate(-w / 2, -yy)
        shadow(c, 'rgba(0,0,0,0.35)', fs * 1.6, fs * 0.4)
        fillRR(c, x0, yy, W, bh, fs * 1.4, 'rgba(38,38,44,0.9)')
        noShadow(c)
        fillRR(c, x0, yy, W, bh, fs * 1.4, lin(c, 0, yy, 0, yy + bh, ['rgba(255,255,255,0.08)', 'rgba(255,255,255,0)']))
        strokeRR(c, x0 + 0.5, yy + 0.5, W - 1, bh - 1, fs * 1.4, 'rgba(255,255,255,0.12)', 1)
        if (depth < 0.5) {
          const col = pal[Math.floor(hash(it.app.length * 7 + it.app.charCodeAt(0), 3) * pal.length)]
          const isz = fs * 2.5
          const bump = 1 + Math.max(0, Math.sin(clamp((m.T - 0.2 - i * per - 0.55) / 0.3) * Math.PI)) * 0.12
          const ix = x0 + fs * 1 + isz / 2
          const iy = yy + bh / 2
          c.save()
          c.translate(ix, iy)
          c.scale(bump, bump)
          fillRR(c, -isz / 2, -isz / 2, isz, isz, isz * 0.24, lin(c, 0, -isz / 2, 0, isz / 2, [shade(col, 0.2), shade(col, -0.2)]))
          text(c, Array.from(it.app)[0] ?? '', 0, isz * 0.03, { size: isz * 0.5, weight: 900, color: '#FFFFFF' })
          c.restore()
          const tx = ix + isz / 2 + fs * 0.8
          const tw = x0 + W - fs * 1.1 - tx
          text(c, it.app.toUpperCase(), tx, yy + bh * 0.25, { size: fs * 0.78, weight: 600, color: 'rgba(255,255,255,0.55)', align: 'left', maxW: tw * 0.7 })
          text(c, '现在', x0 + W - fs * 1.1, yy + bh * 0.25, { size: fs * 0.78, weight: 600, color: 'rgba(255,255,255,0.45)', align: 'right' })
          text(c, it.t, tx, yy + bh * 0.5, { size: fs, weight: 800, color: m.col('accent', '#FFFFFF'), align: 'left', maxW: tw })
          text(c, it.b, tx, yy + bh * 0.75, { size: fs * 0.9, weight: 500, color: 'rgba(255,255,255,0.82)', align: 'left', maxW: tw })
        }
        c.restore()
      }
      // 叠起来之后右上角「x 条通知」
      const more = list.length - 1
      const km = m.k(0.2 + list.length * per, 0.5, E.out3)
      if (more > 0 && km > 0) {
        const lab = `还有 ${more} 条通知`
        const lw = measure(c, lab, { size: fs * 0.8, weight: 700 }) + fs * 1.6
        const ly = top + bh + fs * 2.2
        fillRR(c, w / 2 - lw / 2, ly - fs * 0.75, lw, fs * 1.5, fs * 0.75, rgba('#FFFFFF', 0.16 * km))
        text(c, lab, w / 2, ly, { size: fs * 0.8, weight: 700, color: '#FFFFFF', a: km, shadow: HALO, blur: u })
      }
    }
  }),

  motion({
    id: 'te-signal-tower',
    name: '基站信号',
    cat: 'tech',
    sec: 7,
    build: 3.2,
    note: '5G 基站信号：一座钢结构通信铁塔（两条斜腿 + 交叉桁架 + 顶部三块天线面板 + 闪烁的红色航标灯）从下往上搭起来，塔顶向两侧一圈圈发射扇形信号波；旁边一个大号信号格图标一格格充满，网络标识从「4G」故障闪烁一下升级成「5G」，下方标题和小字。5G/6G 科普、运营商对比、信号测评用',
    params: [P.text('text', '标题', '5G-A 全城覆盖'), P.text('sub', '小字', '下行峰值 10 Gbps · 时延 1 ms'), P.text('from', '升级前', '4G'), P.text('to', '升级后', '5G'), P.accent(CYAN)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', CYAN)
      const kIn = m.k(0, 0.4, E.out2)
      if (kIn <= 0) return
      const TH = m.P ? h * 0.3 : h * 0.5
      const tx = m.P ? w / 2 : w * 0.4
      const base = m.P ? h * 0.52 : h * 0.76
      const topY = base - TH
      const leg = TH * 0.2
      const kb = m.k(0.1, 1.2, E.io3)
      const hy = base - TH * kb
      const steel = 'rgba(210,225,240,0.85)'
      const lw = Math.max(1.2, u * 0.28)
      // 地面光
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.fillStyle = radial(c, tx, base, 0, TH * 0.6, [rgba(acc, 0.18 * kIn), 'rgba(0,0,0,0)'])
      c.fillRect(tx - TH * 0.6, base - TH * 0.3, TH * 1.2, TH * 0.4)
      c.restore()
      // 铁塔（按搭建高度裁切）
      c.save()
      c.beginPath()
      c.rect(0, hy, w, base - hy + lw * 2)
      c.clip()
      const xAt = (y: number, s: number): number => tx + s * lerp(leg, leg * 0.18, (base - y) / TH)
      c.strokeStyle = steel
      c.lineWidth = lw
      c.lineJoin = 'round'
      c.beginPath()
      c.moveTo(xAt(base, -1), base)
      c.lineTo(xAt(topY, -1), topY)
      c.moveTo(xAt(base, 1), base)
      c.lineTo(xAt(topY, 1), topY)
      const seg = 7
      for (let i = 0; i < seg; i++) {
        const y1 = base - (TH * i) / seg
        const y2 = base - (TH * (i + 1)) / seg
        c.moveTo(xAt(y1, -1), y1)
        c.lineTo(xAt(y2, 1), y2)
        c.moveTo(xAt(y1, 1), y1)
        c.lineTo(xAt(y2, -1), y2)
        c.moveTo(xAt(y2, -1), y2)
        c.lineTo(xAt(y2, 1), y2)
      }
      c.stroke()
      c.restore()
      // 天线面板 + 航标灯
      const ka = m.k(1.2, 0.4, E.outBack)
      if (ka > 0) {
        const pw = TH * 0.035
        const ph = TH * 0.13
          ;[-1, 0, 1].forEach((s) => {
            const px = tx + s * leg * 0.45
            fillRR(c, px - pw / 2, topY + TH * 0.03, pw, ph * ka, pw * 0.3, lin(c, px - pw, 0, px + pw, 0, ['#9AA7B8', '#E5ECF5', '#7D8899']))
          })
        line(c, tx, topY, tx, topY - TH * 0.08 * ka, steel, lw)
        const blink = fract(m.t * 0.8) < 0.5 ? 1 : 0.25
        c.save()
        c.globalCompositeOperation = 'lighter'
        glow(c, tx, topY - TH * 0.08, TH * 0.05, '#FF3B30', blink)
        c.restore()
        dot(c, tx, topY - TH * 0.08, TH * 0.012, '#FF6B60')
      }
      // 信号波
      if (m.T > 1.4) {
        const sx = tx
        const sy = topY + TH * 0.08
        for (let i = 0; i < 4; i++) {
          const p = fract((m.T - 1.4) * 0.55 + i / 4)
          const r = TH * (0.12 + p * 0.85)
          const a = (1 - p) * 0.8 * clamp((m.T - 1.4) * 2)
          c.save()
          c.strokeStyle = rgba(acc, a)
          c.lineWidth = Math.max(1.5, u * 0.45 * (1 - p * 0.5))
          c.lineCap = 'round'
          c.beginPath()
          c.arc(sx, sy, r, -Math.PI / 2 - 1.15, -Math.PI / 2 - 0.35)
          c.moveTo(sx + Math.cos(-Math.PI / 2 + 0.35) * r, sy + Math.sin(-Math.PI / 2 + 0.35) * r)
          c.arc(sx, sy, r, -Math.PI / 2 + 0.35, -Math.PI / 2 + 1.15)
          c.stroke()
          c.restore()
        }
      }
      // 信号格 + 制式
      const S = m.P ? w * 0.2 : h * 0.2
      const gx = m.P ? w / 2 - S * 0.95 : w * 0.6
      const gy = m.P ? base + S * 0.95 : h * 0.47
      const bars = 4
      const bw = S * 0.17
      for (let i = 0; i < bars; i++) {
        const bhh = S * (0.3 + i * 0.23)
        const x = gx + i * bw * 1.45
        const on = m.k(1.5 + i * 0.25, 0.25)
        fillRR(c, x, gy - bhh, bw, bhh, bw * 0.25, rgba('#FFFFFF', 0.15 * kIn))
        if (on > 0) {
          c.save()
          c.globalAlpha = m.A * on
          fillRR(c, x, gy - bhh, bw, bhh, bw * 0.25, lin(c, 0, gy - bhh, 0, gy, ['#FFFFFF', acc]))
          c.restore()
        }
      }
      const tUp = 2.6
      const glitch = m.T > tUp - 0.25 && m.T < tUp + 0.1
      const lab = m.T < tUp ? m.s('from') : m.s('to')
      const lx = gx + bars * bw * 1.45 + S * 0.15
      const ly = gy - S * 0.42
      const ls = S * 0.62
      if (glitch) {
        const j = (hash(Math.floor(m.T * 40), 1) - 0.5) * S * 0.08
        text(c, lab, lx + j, ly, { size: ls, weight: 900, fam: 'num', color: rgba('#FF2D55', 0.8), align: 'left' })
        text(c, lab, lx - j, ly, { size: ls, weight: 900, fam: 'num', color: rgba(acc, 0.8), align: 'left' })
      }
      const ku = m.k(tUp, 0.4, E.outBack)
      const upd = m.T >= tUp
      if (upd) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        glow(c, lx + ls * 0.6, ly, ls * 1.1, acc, 0.4 * ku)
        c.restore()
      }
      text(c, lab, lx, ly, { size: ls * (upd ? 0.85 + 0.15 * ku : 1), weight: 900, fam: 'num', color: upd ? '#FFFFFF' : 'rgba(255,255,255,0.65)', align: 'left', a: m.k(1.4, 0.4), shadow: upd ? rgba(acc, 0.9) : HALO, blur: ls * 0.25 })
      // 标题
      const kt = m.k(2.8, 0.6, E.out3)
      const ty = m.P ? gy + S * 0.75 : gy + S * 0.75
      const tX = m.P ? w / 2 : gx
      const al = m.P ? 'center' : 'left'
      const tsz = m.P ? u * 7 : u * 5.6
      text(c, m.s('text'), tX, ty + (1 - kt) * u * 2, { size: tsz, weight: 900, color: '#FFFFFF', align: al, a: kt, shadow: HALO, blur: u * 1.5, maxW: m.P ? z.W : w * 0.36 })
      text(c, m.s('sub'), tX, ty + tsz * 0.95, { size: tsz * 0.42, weight: 700, color: rgba(acc, 1), align: al, a: m.k(3.1, 0.5), shadow: HALO, blur: u, maxW: m.P ? z.W : w * 0.36 })
    }
  }),

  motion({
    id: 'te-cloud-sync',
    name: '云端同步',
    cat: 'tech',
    sec: 7,
    build: 4.6,
    note: '云端上传同步：一朵发光描边的云（三个圆拼出的连续轮廓）浮在画面中间，下方的文件卡片（带折角和格式色条：HEIC/MP4/PDF/XLSX…）一张张沿弧线飞进云里、边飞边缩小，云里一个进度环跟着走到 100%、旁边写「3/4」，云内有向上飘的光点；传完后云朵整体充满渐变、进度环变成对勾，下面写「已同步 · 总大小」。网盘/相册备份、数据迁移、云服务介绍用',
    params: [P.text('text', '标题', '已同步到云端'), P.text('data', '文件（分号分隔）', 'IMG_2041.HEIC；发布会.mp4；方案终版.pdf；销售数据.xlsx'), P.text('sub', '大小', '共 2.4 GB'), P.accent('#3B82F6')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#3B82F6')
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const files = items(m.s('data'), 6)
      const n = Math.max(1, files.length)
      const S = m.P ? w * 0.72 : h * 0.62
      const cx = w / 2
      const cy = (m.P ? h * 0.38 : h * 0.42) + (1 - kIn) * u * 3
      const t0 = 0.8
      const per = 0.55
      const fly = 0.85
      const tEnd = t0 + (n - 1) * per + fly
      const prog = clamp((m.T - t0) / (tEnd - t0))
      const done = m.T >= tEnd
      const kd = m.k(tEnd, 0.6, E.out3)
      // 云
      c.save()
      c.globalAlpha = m.A * kIn
      cloudPath(c, cx, cy, S)
      c.fillStyle = lin(c, 0, cy - S * 0.4, 0, cy + S * 0.25, [rgba(acc, 0.12 + 0.5 * kd), rgba(shade(acc, -0.4), 0.25 + 0.45 * kd)])
      c.fill()
      // 外发光用几层由粗到细的描边叠出来（shadowBlur 太慢）
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.lineJoin = 'round'
      for (const [k, a] of [
        [5, 0.06],
        [3, 0.12],
        [1.8, 0.22]
      ] as Array<[number, number]>) {
        c.strokeStyle = rgba(acc, a)
        c.lineWidth = Math.max(2, S * 0.012) * k
        c.stroke()
      }
      c.strokeStyle = rgba(shade(acc, 0.5), 0.95)
      c.lineWidth = Math.max(2, S * 0.012)
      c.stroke()
      c.restore()
      c.restore()
      // 云里上飘的光点
      if (!done || kd < 1) {
        c.save()
        c.beginPath()
        for (let i = 0; i < 18; i++) {
          const p = fract(m.T * (0.35 + hash(i, 1) * 0.3) + hash(i, 2))
          const x = cx + (hash(i, 3) - 0.5) * S * 0.55
          const y = cy + S * 0.18 - p * S * 0.4
          const r = S * 0.005 * (1 - p) + 0.5
          c.moveTo(x + r, y)
          c.arc(x, y, r, 0, TAU)
        }
        c.fillStyle = rgba('#FFFFFF', 0.6 * kIn * (1 - kd))
        c.fill()
        c.restore()
      }
      // 进度环 / 对勾
      const rr0 = S * 0.11
      const ry = cy + S * 0.02
      c.save()
      c.lineCap = 'round'
      c.lineWidth = S * 0.018
      c.strokeStyle = rgba('#FFFFFF', 0.15 * kIn)
      c.beginPath()
      c.arc(cx, ry, rr0, 0, TAU)
      c.stroke()
      if (prog > 0) {
        c.strokeStyle = '#FFFFFF'
        c.beginPath()
        c.arc(cx, ry, rr0, -Math.PI / 2, -Math.PI / 2 + TAU * prog)
        c.stroke()
      }
      c.restore()
      if (!done) {
        text(c, `${Math.round(prog * 100)}%`, cx, ry, { size: rr0 * 0.62, weight: 900, fam: 'num', color: '#FFFFFF', a: kIn })
        const cnt = files.filter((_, i) => m.T >= t0 + i * per + fly).length
        text(c, `${cnt}/${files.length}`, cx, ry + rr0 * 1.55, { size: rr0 * 0.4, weight: 800, fam: 'num', color: 'rgba(255,255,255,0.8)', a: kIn })
      } else tick(c, cx, ry, rr0 * 1.2, '#FFFFFF', S * 0.02)
      // 飞进来的文件卡
      const fw = S * 0.13
      const fh = fw * 1.25
      files.forEach((f, i) => {
        const ts = t0 + i * per
        const p = clamp((m.T - ts) / fly)
        const appear = m.k(0.3 + i * 0.08, 0.4, E.out3)
        if (p >= 1 || appear <= 0) return
        const slot = (i - (n - 1) / 2) * fw * 1.35
        const sx = cx + slot
        const sy = cy + S * 0.62
        const e = E.in3(p)
        const x = lerp(sx, cx, e)
        const y = lerp(sy, ry, e) - Math.sin(p * Math.PI) * S * 0.12
        const sc = lerp(1, 0.25, e)
        const ext = (f.split('.').pop() ?? '').toUpperCase().slice(0, 4)
        const col = ({ HEIC: '#F59E0B', JPG: '#F59E0B', PNG: '#F59E0B', MP4: '#EF4444', MOV: '#EF4444', PDF: '#DC2626', XLSX: '#16A34A', DOCX: '#2563EB', ZIP: '#8B5CF6' } as Record<string, string>)[ext] ?? acc
        c.save()
        c.globalAlpha = m.A * appear * (1 - clamp((p - 0.75) / 0.25))
        c.translate(x, y)
        c.scale(sc, sc)
        c.rotate((hash(i, 9) - 0.5) * 0.3 * (1 - p))
        const fx = -fw / 2
        const fy = -fh / 2
        const fold = fw * 0.28
        c.beginPath()
        c.moveTo(fx, fy + fw * 0.08)
        c.lineTo(fx, fy + fh)
        c.lineTo(fx + fw, fy + fh)
        c.lineTo(fx + fw, fy + fold)
        c.lineTo(fx + fw - fold, fy)
        c.lineTo(fx + fw * 0.08, fy)
        c.closePath()
        shadow(c, 'rgba(0,0,0,0.4)', fw * 0.2, fw * 0.06)
        c.fillStyle = '#F4F6FA'
        c.fill()
        noShadow(c)
        c.beginPath()
        c.moveTo(fx + fw - fold, fy)
        c.lineTo(fx + fw - fold, fy + fold)
        c.lineTo(fx + fw, fy + fold)
        c.closePath()
        c.fillStyle = '#C9D0DC'
        c.fill()
        fillRR(c, fx + fw * 0.12, fy + fh * 0.5, fw * 0.76, fh * 0.26, fw * 0.06, col)
        text(c, ext || 'FILE', 0, fy + fh * 0.63, { size: fw * 0.22, weight: 900, fam: 'num', color: '#FFFFFF', maxW: fw * 0.7 })
        c.restore()
        if (p === 0) text(c, f, sx, sy + fh * 0.75, { size: fw * 0.17, weight: 600, color: 'rgba(255,255,255,0.75)', a: appear, maxW: fw * 1.3, shadow: HALO, blur: u })
      })
      // 完成文字
      const kt = m.k(tEnd + 0.2, 0.6, E.out3)
      const ty = cy + S * 0.5
      text(c, m.s('text'), cx, ty + (1 - kt) * u * 2, { size: S * 0.075, weight: 900, color: '#FFFFFF', a: kt, shadow: HALO, blur: u * 1.5 })
      text(c, m.s('sub'), cx, ty + S * 0.085, { size: S * 0.045, weight: 700, fam: 'num', color: rgba(shade(acc, 0.5), 1), a: kt, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'te-server-rack',
    name: '机柜服务器',
    cat: 'tech',
    sec: 8,
    build: 3.4,
    note: '数据中心机柜：一座黑色 42U 机柜，服务器一台台从右侧滑进机位（1U/2U 混排，面板有散热格栅、硬盘位和把手），装好后一排排状态灯开始真实地随机闪烁（绿色读写、偶尔琥珀色），机柜内一道冷光从上往下扫；旁边一块监控面板显示 CPU / 内存占用条和一条实时滚动的网络流量折线。云计算、AI 算力、服务器评测、机房探访用',
    params: [P.text('text', '标题', 'AI 算力集群'), P.text('sub', '机柜编号', 'RACK A-07'), P.num('cpu', 'CPU %', 68, 0, 100, 1), P.num('mem', '内存 %', 74, 0, 100, 1), P.text('net', '流量', '3.2 Gbps'), P.accent('#22C55E')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#22C55E')
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const RH = m.P ? h * 0.44 : h * 0.74
      const RW = m.P ? Math.min(w * 0.52, RH * 0.62) : RH * 0.42
      const rx = (m.P ? w / 2 : w * 0.36) - RW / 2
      const ry = (m.P ? h * 0.08 : h * 0.13) + (1 - kIn) * u * 3
      c.save()
      c.globalAlpha = m.A * kIn
      shadow(c, 'rgba(0,0,0,0.6)', RW * 0.15, RW * 0.04)
      fillRR(c, rx, ry, RW, RH, RW * 0.03, lin(c, rx, 0, rx + RW, 0, ['#15181E', '#22262E', '#15181E']))
      noShadow(c)
      strokeRR(c, rx, ry, RW, RH, RW * 0.03, 'rgba(255,255,255,0.12)', 1)
      // 立柱 + U 位刻度
      const ix = rx + RW * 0.07
      const iw = RW * 0.86
      const iy = ry + RW * 0.08
      const ih = RH - RW * 0.16
      c.fillStyle = '#0A0C10'
      c.fillRect(ix, iy, iw, ih)
      c.restore()
      const U = 18
      const uh = ih / U
      const plan = [2, 1, 1, 2, 1, 2, 1, 1, 2, 1, 2, 1, 1]
      let slot = 0
      let idx = 0
      const sweep = fract((m.T - 1.6) * 0.3)
      for (const sz of plan) {
        if (slot + sz > U) break
        const sy = iy + slot * uh
        const shh = sz * uh - uh * 0.08
        const ki = m.k(0.3 + idx * 0.12, 0.5, E.out3)
        if (ki > 0) {
          const sx = ix + (1 - ki) * RW * 1.4
          c.save()
          c.globalAlpha = m.A * clamp(ki * 1.4)
          fillRR(c, sx, sy, iw, shh, uh * 0.08, lin(c, 0, sy, 0, sy + shh, ['#2E333C', '#1C2027']))
          strokeRR(c, sx, sy, iw, shh, uh * 0.08, 'rgba(255,255,255,0.08)', 1)
          // 散热格栅
          c.beginPath()
          for (let g = 0; g < 14; g++) {
            const gx = sx + iw * (0.28 + g * 0.032)
            c.moveTo(gx, sy + shh * 0.22)
            c.lineTo(gx, sy + shh * 0.78)
          }
          c.strokeStyle = 'rgba(0,0,0,0.6)'
          c.lineWidth = Math.max(1, iw * 0.008)
          c.stroke()
          // 硬盘位
          if (sz === 2)
            for (let d = 0; d < 4; d++) {
              const dx = sx + iw * (0.74 + d * 0.058)
              fillRR(c, dx, sy + shh * 0.14, iw * 0.048, shh * 0.72, iw * 0.006, '#111318')
            }
          // 把手
          fillRR(c, sx + iw * 0.02, sy + shh * 0.25, iw * 0.025, shh * 0.5, iw * 0.01, '#4A505C')
          fillRR(c, sx + iw * 0.955, sy + shh * 0.25, iw * 0.025, shh * 0.5, iw * 0.01, '#4A505C')
          c.restore()
          // 状态灯：上电后按时间片随机闪
          if (ki >= 1) {
            const live = m.T > 1.2 + idx * 0.05
            const lr = Math.max(1, uh * 0.09)
            const leds: Array<[number, string]> = []
            for (let l = 0; l < 4; l++) {
              const step = Math.floor(m.t * (6 + l * 3) + idx * 7)
              const on = live && hash(step + l * 31, idx + 3) > (l === 0 ? 0.05 : 0.45)
              const amber = l === 3 && hash(Math.floor(m.t * 1.3) + idx, 17) > 0.86
              if (on || l === 0) leds.push([sx + iw * (0.07 + l * 0.045), amber ? '#FFB020' : live ? acc : '#3A4048'])
            }
            for (const [lx, col] of leds) dot(c, lx, sy + shh / 2, lr, col)
            if (live) {
              c.save()
              c.globalCompositeOperation = 'lighter'
              c.beginPath()
              for (const [lx] of leds) {
                c.moveTo(lx + lr * 3, sy + shh / 2)
                c.arc(lx, sy + shh / 2, lr * 3, 0, TAU)
              }
              c.fillStyle = rgba(acc, 0.12)
              c.fill()
              c.restore()
            }
          }
        }
        slot += sz
        idx++
      }
      // 冷光扫过
      if (m.T > 1.6) {
        const yy = iy + ih * sweep
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.fillStyle = lin(c, 0, yy - ih * 0.1, 0, yy, ['rgba(0,0,0,0)', rgba('#9EE7FF', 0.16)])
        c.fillRect(ix, yy - ih * 0.1, iw, ih * 0.1)
        c.restore()
      }
      text(c, m.s('sub'), rx + RW / 2, ry + RW * 0.04, { size: RW * 0.045, weight: 800, fam: 'mono', color: 'rgba(255,255,255,0.6)', a: kIn, ls: RW * 0.01 })
      // 监控面板
      const PW = m.P ? w * 0.84 : w * 0.3
      const PH = m.P ? h * 0.22 : h * 0.5
      const px = m.P ? w / 2 - PW / 2 : rx + RW + w * 0.05
      const py = m.P ? ry + RH + h * 0.04 : ry + RH / 2 - PH / 2
      const kp = m.k(1.4, 0.6, E.out3)
      if (kp <= 0) return
      c.save()
      c.globalAlpha = m.A * kp
      glass(c, px, py, PW, PH, u * 1.6, { a: 0.88, tint: '#08100C', edge: rgba(acc, 0.3) })
      c.restore()
      const fs = m.P ? u * 3.2 : u * 2.6
      const pad = fs * 1.1
      text(c, m.s('text'), px + pad, py + pad + fs * 0.4, { size: fs * 1.35, weight: 900, color: '#FFFFFF', align: 'left', a: kp, maxW: PW * 0.6 })
      const pulse = 0.5 + 0.5 * Math.sin(m.t * 4)
      dot(c, px + PW - pad - fs * 2.6, py + pad + fs * 0.4, fs * 0.28, rgba(acc, 0.6 + 0.4 * pulse))
      text(c, '在线', px + PW - pad, py + pad + fs * 0.4, { size: fs * 0.85, weight: 700, color: acc, align: 'right', a: kp })
      const bars: Array<[string, number]> = [
        ['CPU', clamp(m.n('cpu', 68) / 100)],
        ['内存', clamp(m.n('mem', 74) / 100)]
      ]
      const bw = PW - pad * 2
      bars.forEach(([lab, v], i) => {
        const y = py + pad + fs * (2.6 + i * 2.3)
        const live = v + Math.sin(m.t * 2.3 + i * 2) * 0.03
        const kb = m.k(1.7 + i * 0.15, 0.8, E.out3)
        text(c, lab, px + pad, y, { size: fs * 0.85, weight: 700, color: 'rgba(255,255,255,0.65)', align: 'left', a: kp })
        text(c, `${Math.round(live * 100 * kb)}%`, px + PW - pad, y, { size: fs * 0.95, weight: 900, fam: 'num', color: '#FFFFFF', align: 'right', a: kp })
        fillRR(c, px + pad, y + fs * 0.6, bw, fs * 0.42, fs * 0.21, 'rgba(255,255,255,0.08)')
        if (kb > 0) fillRR(c, px + pad, y + fs * 0.6, Math.max(fs * 0.42, bw * live * kb), fs * 0.42, fs * 0.21, lin(c, px + pad, 0, px + pad + bw, 0, [shade(acc, -0.3), acc, '#FFB020']))
      })
      // 流量折线（向左滚动）
      const gy0 = py + pad + fs * 7.2
      const gh = py + PH - pad - gy0
      if (gh > fs) {
        text(c, `网络 ${m.s('net')}`, px + pad, gy0 - fs * 0.2, { size: fs * 0.85, weight: 700, color: 'rgba(255,255,255,0.65)', align: 'left', a: kp })
        const N = 40
        const pts: Array<[number, number]> = []
        for (let i = 0; i <= N; i++) {
          const k = i + Math.floor(m.t * 8)
          const v = 0.5 + 0.28 * Math.sin(k * 0.3) * (0.5 + hash(Math.floor(k / 6), 2) * 0.5) + 0.1 * (hash(k, 4) - 0.5)
          pts.push([px + pad + (bw * i) / N - (fract(m.t * 8) * bw) / N, gy0 + fs * 0.6 + gh * 0.85 * (1 - clamp(v))])
        }
        c.save()
        c.beginPath()
        c.rect(px + pad, gy0, bw, gh + fs)
        c.clip()
        c.beginPath()
        pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
        c.strokeStyle = acc
        c.lineWidth = Math.max(1.5, u * 0.25)
        c.stroke()
        c.lineTo(pts[N][0], gy0 + fs * 0.6 + gh * 0.85)
        c.lineTo(pts[0][0], gy0 + fs * 0.6 + gh * 0.85)
        c.closePath()
        c.fillStyle = lin(c, 0, gy0, 0, gy0 + gh, [rgba(acc, 0.3 * kp), rgba(acc, 0)])
        c.fill()
        c.restore()
      }
    }
  })
]

/** 五角星路径（不描画） */
function star5(c: C, x: number, y: number, r: number, inner = 0.45): void {
  c.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const rr2 = i % 2 ? r * inner : r
    if (i) c.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2)
    else c.moveTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2)
  }
  c.closePath()
}

const RAIN = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン0123456789ABCDEF'

/** 数字雨字形图集：每种字 × 3 种颜色预先画好，逐帧只 drawImage（几百次 fillText + 字体回退太慢） */
const rainAtlas = new Map<string, CanvasImageSource>()
const RAIN_COLS = 12
function rainSheet(cell: number, acc: string): CanvasImageSource | null {
  if (typeof document === 'undefined') return null
  const key = `${Math.round(cell)}|${acc}`
  const hit = rainAtlas.get(key)
  if (hit) return hit
  // 方形网格排布（RAIN_COLS 列），避免一条超宽纹理
  const n = RAIN.length
  const rowsPer = Math.ceil(n / RAIN_COLS)
  const W = Math.ceil(cell * RAIN_COLS)
  const H = Math.ceil(cell * rowsPer * 3)
  // 优先用 OffscreenCanvas 转成不可变的 ImageBitmap（画到主画布时不用每次做快照）
  const off = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : null
  let cv: HTMLCanvasElement | null = null
  if (!off) {
    cv = document.createElement('canvas')
    cv.width = W
    cv.height = H
  }
  const g = (off ? off.getContext('2d') : cv?.getContext('2d')) as CanvasRenderingContext2D | null
  if (!g) return null
  setFont(g, cell * 0.82, 700, 'mono')
  g.textAlign = 'center'
  g.textBaseline = 'middle'
    ;['#E8FFF0', shade(acc, 0.35), acc].forEach((col, r) => {
      g.fillStyle = col
      for (let i = 0; i < n; i++) g.fillText(RAIN[i], cell * ((i % RAIN_COLS) + 0.5), cell * (r * rowsPer + Math.floor(i / RAIN_COLS) + 0.5))
    })
  if (rainAtlas.size > 6) {
    const first = rainAtlas.keys().next().value
    if (first) rainAtlas.delete(first)
  }
  const img: CanvasImageSource | null = off ? off.transferToImageBitmap() : cv
  if (!img) return null
  rainAtlas.set(key, img)
  return img
}

const TECH_C: MotionAssetDef[] = [
  motion({
    id: 'te-matrix-rain',
    name: '数字雨',
    cat: 'tech',
    sec: 7,
    build: 3,
    note: '黑客帝国式数字雨：画面压暗成墨绿黑，一列列片假名 + 十六进制字符从上往下落（每列速度、拖尾长度不同，字符会随机变换，最前面的字是白亮色），雨落到中间时自动让出一条带子，标题从乱码中逐字「解码」出来定格成发光的绿色等宽字，下面一行小字像终端一样打出来。黑客/网络安全、AI 觉醒、代码主题开场用',
    params: [P.text('text', '标题', 'ACCESS GRANTED'), P.text('sub', '小字', '> 系统已接管 · 欢迎回来'), P.accent('#00FF66')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#00FF66')
      const kIn = m.k(0, 0.7, E.out2)
      if (kIn <= 0) return
      c.fillStyle = rgba('#010805', 0.8 * kIn)
      c.fillRect(0, 0, w, h)
      const cw = m.P ? u * 4.2 : u * 3.6
      const cols = Math.ceil(w / cw)
      const rows = Math.ceil(h / cw) + 1
      const cy = m.P ? h * 0.44 : h * 0.48
      const s = m.s('text')
      const chars = Array.from(s)
      const ts0 = m.P ? u * 9 : u * 8
      const ts = Math.min(ts0, (z.W / Math.max(1, measure(c, s, { size: ts0, weight: 900, fam: 'mono' }))) * ts0)
      const band = ts * 1.5
      const kb = m.k(1, 0.8, E.io2)
      // 图集按整数像素格建，避免每帧尺寸微变导致重建
      const cell = Math.max(8, Math.round(cw))
      const sheet = rainSheet(cell, acc)
      setFont(c, cw * 0.82, 700, 'mono')
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      const prevA = c.globalAlpha
      for (let i = 0; i < cols; i++) {
        if (hash(i, 1) < 0.15) continue
        const sp = 7 + hash(i, 2) * 12
        const L = 8 + Math.floor(hash(i, 3) * 14)
        const head = fract(m.T * sp / (rows + L) + hash(i, 4)) * (rows + L)
        const hr = Math.floor(head)
        const x = i * cw + cw / 2
        for (let r = Math.max(0, hr - L); r <= Math.min(rows - 1, hr); r++) {
          const y = r * cw
          const age = (hr - r) / L
          let a = (1 - age) * kIn
          const d = Math.abs(y - cy)
          if (d < band) a *= lerp(1, clamp((d - band * 0.35) / (band * 0.65)), kb)
          if (a < 0.06) continue
          const gi = Math.floor(hash(i * 131 + r, Math.floor(m.T * (3 + hash(i, 5) * 6)) + r) * RAIN.length)
          const row = r === hr ? 0 : age < 0.25 ? 1 : 2
          c.globalAlpha = prevA * a
          if (sheet) c.drawImage(sheet, (gi % RAIN_COLS) * cell, (row * Math.ceil(RAIN.length / RAIN_COLS) + Math.floor(gi / RAIN_COLS)) * cell, cell, cell, x - cw / 2, y - cw / 2, cw, cw)
          else {
            c.fillStyle = row === 0 ? '#E8FFF0' : row === 1 ? shade(acc, 0.35) : acc
            c.fillText(RAIN[gi], x, y)
          }
        }
      }
      c.globalAlpha = prevA
      // 标题解码
      const tw = measure(c, s, { size: ts, weight: 900, fam: 'mono' })
      const kt = m.k(1.2, 0.3)
      if (kt > 0) {
        c.save()
        c.translate(w / 2, cy)
        c.scale(1, band / (tw * 0.7))
        c.fillStyle = radial(c, 0, 0, 0, tw * 0.7, [rgba('#010805', 0.85 * kt), rgba('#010805', 0.5 * kt), 'rgba(1,8,5,0)'])
        c.beginPath()
        c.arc(0, 0, tw * 0.7, 0, TAU)
        c.fill()
        c.restore()
        let x = w / 2 - tw / 2
        chars.forEach((ch, i) => {
          const tLock = 1.3 + i * 0.09 + hash(i, 8) * 0.25
          const locked = m.T >= tLock
          const g = locked || ch === ' ' ? ch : RAIN[Math.floor(hash(i, Math.floor(m.T * 18)) * RAIN.length)]
          const cwid = measure(c, ch, { size: ts, weight: 900, fam: 'mono' })
          const flash = locked ? Math.max(0, 1 - (m.T - tLock) / 0.3) : 0
          text(c, g, x + cwid / 2, cy, { size: ts, weight: 900, fam: 'mono', color: locked ? (flash > 0 ? '#E8FFF0' : acc) : rgba(acc, 0.55), a: kt, shadow: rgba(acc, 0.8), blur: ts * (0.25 + flash * 0.4) })
          x += cwid
        })
      }
      // 终端小字
      const tSub = 1.5 + chars.length * 0.09 + 0.4
      const sub = m.s('sub')
      const n = Math.floor(Math.max(0, m.T - tSub) * 18)
      if (n > 0) {
        const ss = Math.max(ts * 0.3, m.P ? u * 3 : u * 2.4)
        const shown = sub.slice(0, n)
        const sw = measure(c, sub, { size: ss, weight: 700, fam: 'mono' })
        const sx = w / 2 - sw / 2
        const ww = text(c, shown, sx, cy + ts * 0.95, { size: ss, weight: 700, fam: 'mono', color: rgba(acc, 0.9), align: 'left', shadow: HALO, blur: u })
        if (n < sub.length || fract(m.t * 1.2) < 0.55) {
          c.fillStyle = acc
          c.fillRect(sx + ww + ss * 0.1, cy + ts * 0.95 - ss * 0.55, ss * 0.55, ss * 1.1)
        }
      }
    }
  }),

  motion({
    id: 'te-radar-scan',
    name: '雷达扫描',
    cat: 'tech',
    sec: 8,
    build: 2.4,
    note: '雷达 PPI 扫描屏：圆形示波屏上有距离圈、十字准线和一圈 0–360° 方位刻度，一道扇形扫描波束带着荧光余辉绕圈转，扫过目标时回波亮点亮起后慢慢衰减；每个目标旁有编号和方位/距离读数，第一个目标被锁定——四角方框收紧、旁边弹出一张信息卡写目标名、方位、距离和「LOCKED」。安全监控、无人机/航天科普、科幻 HUD、寻找主题用',
    params: [P.text('text', '标题', 'SCANNING · 半径 50 km'), P.text('data', '目标（名称:方位°:距离0-1）', 'UAV-07:48:0.62；SAT-12:152:0.86；未知信号:262:0.42'), P.accent('#39FF88')],
    draw(m) {
      const { c, w, h } = m
      const acc = m.col('accent', '#39FF88')
      const kIn = m.k(0, 0.7, E.out3)
      if (kIn <= 0) return
      const tg = items(m.s('data'), 6).map((s) => {
        const [nm, rest] = kv(s)
        const [b, d] = kv(rest)
        return { nm, b: ((parseFloat(b) || 0) * Math.PI) / 180, d: clamp(parseFloat(d) || 0.5, 0.05, 0.98) }
      })
      const R = (m.P ? w * 0.4 : h * 0.37) * (0.9 + 0.1 * kIn)
      const cx = m.P ? w / 2 : w * 0.42
      const cy = m.P ? h * 0.4 : h * 0.5
      const fs = R * 0.055
      const rate = 1.3
      const sa = m.T * rate - Math.PI / 2
      c.save()
      c.globalAlpha = m.A * kIn
      // 屏
      c.fillStyle = radial(c, cx, cy, 0, R * 1.08, ['rgba(4,24,12,0.9)', 'rgba(2,14,8,0.88)', 'rgba(2,10,6,0)'])
      c.beginPath()
      c.arc(cx, cy, R * 1.08, 0, TAU)
      c.fill()
      c.strokeStyle = rgba(acc, 0.22)
      c.lineWidth = Math.max(1, R * 0.004)
      c.beginPath()
      for (let i = 1; i <= 4; i++) {
        c.moveTo(cx + (R * i) / 4, cy)
        c.arc(cx, cy, (R * i) / 4, 0, TAU)
      }
      c.moveTo(cx - R, cy)
      c.lineTo(cx + R, cy)
      c.moveTo(cx, cy - R)
      c.lineTo(cx, cy + R)
      c.stroke()
      // 方位刻度
      c.beginPath()
      for (let d = 0; d < 360; d += 5) {
        const an = (d * Math.PI) / 180 - Math.PI / 2
        const r1 = R * (d % 30 === 0 ? 0.95 : d % 10 === 0 ? 0.97 : 0.985)
        c.moveTo(cx + Math.cos(an) * r1, cy + Math.sin(an) * r1)
        c.lineTo(cx + Math.cos(an) * R, cy + Math.sin(an) * R)
      }
      c.strokeStyle = rgba(acc, 0.6)
      c.stroke()
      c.restore()
      for (let d = 0; d < 360; d += 30) {
        const an = (d * Math.PI) / 180 - Math.PI / 2
        text(c, String(d).padStart(3, '0'), cx + Math.cos(an) * R * 1.05, cy + Math.sin(an) * R * 1.05, { size: fs * 0.85, weight: 700, fam: 'mono', color: rgba(acc, 0.75), a: kIn })
      }
      // 扫描波束 + 余辉
      if (m.T > 0.4) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        const N = 28
        const span = 1.1
        for (let i = 0; i < N; i++) {
          const a1 = sa - (span * i) / N
          const a0 = sa - (span * (i + 1)) / N
          c.beginPath()
          c.moveTo(cx, cy)
          c.arc(cx, cy, R, a0, a1)
          c.closePath()
          c.fillStyle = rgba(acc, 0.22 * Math.pow(1 - i / N, 2) * kIn)
          c.fill()
        }
        c.restore()
        line(c, cx, cy, cx + Math.cos(sa) * R, cy + Math.sin(sa) * R, rgba('#D8FFE6', 0.95 * kIn), Math.max(1.5, R * 0.006))
      }
      // 目标回波
      const lock = tg[0]
      tg.forEach((t, i) => {
        const an = t.b - Math.PI / 2
        const x = cx + Math.cos(an) * R * t.d
        const y = cy + Math.sin(an) * R * t.d
        let dt = (((sa - an) % TAU) + TAU) % TAU / rate
        if (m.T * rate < ((an + Math.PI / 2 + TAU) % TAU)) dt = 99
        const e = Math.exp(-dt * 0.9)
        const seen = dt < 99
        if (e > 0.02) {
          c.save()
          c.globalCompositeOperation = 'lighter'
          glow(c, x, y, R * 0.06, acc, 0.8 * e)
          c.restore()
          dot(c, x, y, R * 0.012 * (1 + e), rgba('#E8FFF0', 0.4 + 0.6 * e))
        }
        if (seen) {
          const la = Math.max(0.45, e)
          text(c, t.nm, x + R * 0.04, y - fs * 0.7, { size: fs, weight: 800, fam: 'mono', color: rgba(acc, la), align: 'left' })
          text(c, `${String(Math.round((t.b * 180) / Math.PI)).padStart(3, '0')}° · ${(t.d * 50).toFixed(1)}km`, x + R * 0.04, y + fs * 0.5, { size: fs * 0.78, weight: 600, fam: 'mono', color: rgba(acc, la * 0.8), align: 'left' })
        }
        // 锁定框
        if (i === 0 && seen) {
          const first = ((an + Math.PI / 2 + TAU) % TAU) / rate
          const kl = clamp((m.T - first) / 0.5)
          const bs = R * lerp(0.2, 0.07, E.out3(kl))
          const q = bs * 0.4
          c.save()
          c.strokeStyle = '#FF3B3B'
          c.lineWidth = Math.max(1.5, R * 0.007)
          c.beginPath()
          for (const [sx, sy] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1]
          ]) {
            c.moveTo(x + sx * bs, y + sy * (bs - q))
            c.lineTo(x + sx * bs, y + sy * bs)
            c.lineTo(x + sx * (bs - q), y + sy * bs)
          }
          c.stroke()
          c.restore()
        }
      })
      // 信息卡
      const t0 = lock ? ((lock.b + TAU) % TAU) / rate + 0.5 : 99
      const kc = m.k(t0, 0.5, E.out3)
      if (lock && kc > 0) {
        const CW = m.P ? w * 0.8 : w * 0.24
        const CH = fs * 9.5
        const px = m.P ? w / 2 - CW / 2 : cx + R * 1.25
        const py = m.P ? cy + R * 1.18 : cy - CH / 2
        c.save()
        c.globalAlpha = m.A * kc
        glass(c, px, py, CW, CH, fs, { a: 0.85, tint: '#03140A', edge: rgba(acc, 0.4) })
        c.restore()
        const lx = px + fs * 1.2
        const blink = fract(m.t * 1.5) < 0.6 ? 1 : 0.35
        text(c, 'LOCKED', px + CW - fs * 1.2, py + fs * 1.6, { size: fs * 0.95, weight: 900, fam: 'mono', color: rgba('#FF3B3B', blink), align: 'right', a: kc })
        text(c, m.s('text'), lx, py + fs * 1.6, { size: fs * 0.85, weight: 700, fam: 'mono', color: rgba(acc, 0.7), align: 'left', a: kc, maxW: CW * 0.6 })
        text(c, lock.nm, lx, py + fs * 3.9, { size: fs * 2, weight: 900, color: '#FFFFFF', align: 'left', a: kc, maxW: CW - fs * 2.4 })
        const rowsI: Array<[string, string]> = [
          ['方位', `${String(Math.round((lock.b * 180) / Math.PI)).padStart(3, '0')}°`],
          ['距离', `${(lock.d * 50).toFixed(1)} km`]
        ]
        rowsI.forEach(([k, v], i) => {
          const y = py + fs * (6.2 + i * 1.7)
          text(c, k, lx, y, { size: fs * 0.9, weight: 700, color: rgba(acc, 0.7), align: 'left', a: kc })
          text(c, v, px + CW - fs * 1.2, y, { size: fs * 1.05, weight: 800, fam: 'mono', color: '#E8FFF0', align: 'right', a: kc })
        })
      }
    }
  }),

  motion({
    id: 'te-github-stars',
    name: '开源星标',
    cat: 'tech',
    sec: 7,
    build: 3.4,
    note: 'GitHub 仓库卡片：深色仓库卡（书本图标 + owner / repo 粗体 + 简介 + 语言色点 + Fork 数），右上角「Star」按钮里的数字像里程表一样逐位滚动上涨，按钮里的星星被点亮时爆出一圈金色小星；卡片下半部是一条 Star 增长曲线（先平后陡的真实开源项目走势），曲线边画边在末端挂一个发光点和当前数，背景有几颗小星往上飘。开源项目推荐、程序员口播、AI 工具介绍用',
    params: [P.text('text', '仓库', 'aero-labs / open-agent'), P.text('sub', '简介', '一个开箱即用的多智能体框架，支持 MCP 与本地模型'), P.num('stars', 'Star 数（k）', 48.2, 0.1, 999, 0.1), P.text('lang', '语言', 'TypeScript'), P.text('forks', 'Fork 数', '3.1k'), P.accent('#E3B341')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#E3B341')
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const W = m.P ? z.W : Math.min(z.W * 0.58, u * 104)
      const fs = m.P ? u * 3.2 : u * 2.5
      const pad = fs * 1.3
      const chartH = fs * 8.5
      const H = pad * 2 + fs * 7.2 + chartH
      const x0 = w / 2 - W / 2
      const y0 = (m.P ? h * 0.45 : h * 0.5) - H / 2 + (1 - kIn) * u * 3
      const target = Math.max(0.1, m.n('stars', 48.2))
      const p = m.k(0.8, 2.2, E.io3)
      c.save()
      c.globalAlpha = m.A * kIn
      shadow(c, 'rgba(0,0,0,0.5)', fs * 1.5, fs * 0.4)
      fillRR(c, x0, y0, W, H, fs * 0.8, '#0D1117')
      noShadow(c)
      strokeRR(c, x0 + 0.5, y0 + 0.5, W - 1, H - 1, fs * 0.8, '#30363D', 1)
      c.restore()
      // 头部：书本图标 + 名称
      const hy = y0 + pad + fs * 0.5
      const ix = x0 + pad
      c.save()
      c.strokeStyle = '#8B949E'
      c.lineWidth = Math.max(1.2, fs * 0.1)
      c.lineJoin = 'round'
      strokeRR(c, ix, hy - fs * 0.55, fs * 0.85, fs * 1.1, fs * 0.12, '#8B949E', Math.max(1.2, fs * 0.1))
      c.beginPath()
      c.moveTo(ix + fs * 0.25, hy - fs * 0.55)
      c.lineTo(ix + fs * 0.25, hy + fs * 0.55)
      c.stroke()
      c.restore()
      const [own, repo] = (() => {
        const s = m.s('text')
        const i = s.indexOf('/')
        return i < 0 ? ['', s.trim()] : [s.slice(0, i).trim(), s.slice(i + 1).trim()]
      })()
      let nx = ix + fs * 1.4
      const nmW = W * 0.56
      if (own) nx += text(c, `${own} / `, nx, hy, { size: fs * 1.1, weight: 500, color: '#4493F8', align: 'left', a: kIn, maxW: nmW * 0.45 })
      text(c, repo, nx, hy, { size: fs * 1.1, weight: 800, color: '#4493F8', align: 'left', a: kIn, maxW: x0 + pad + nmW - nx })
      pill(c, 'Public', x0 + pad + nmW + fs * 0.3, hy, { size: fs * 0.6, bg: 'rgba(0,0,0,0)', color: '#8B949E', stroke: '#30363D', align: 'left', a: kIn })
      text(c, m.s('sub'), ix, hy + fs * 2, { size: fs * 0.85, weight: 500, color: '#9198A1', align: 'left', a: kIn, maxW: W - pad * 2 })
      const my = hy + fs * 3.7
      dot(c, ix + fs * 0.35, my, fs * 0.35, EXT_COL.ts)
      const lw = text(c, m.s('lang'), ix + fs * 1, my, { size: fs * 0.8, weight: 500, color: '#9198A1', align: 'left', a: kIn })
      // Fork 图标（三点两线）
      const fx = ix + fs * 1.9 + lw
      c.save()
      c.strokeStyle = '#9198A1'
      c.lineWidth = Math.max(1, fs * 0.08)
      c.beginPath()
      c.arc(fx, my - fs * 0.35, fs * 0.13, 0, TAU)
      c.moveTo(fx + fs * 0.6 + fs * 0.13, my - fs * 0.35)
      c.arc(fx + fs * 0.6, my - fs * 0.35, fs * 0.13, 0, TAU)
      c.moveTo(fx + fs * 0.3 + fs * 0.13, my + fs * 0.38)
      c.arc(fx + fs * 0.3, my + fs * 0.38, fs * 0.13, 0, TAU)
      c.moveTo(fx, my - fs * 0.22)
      c.quadraticCurveTo(fx, my, fx + fs * 0.3, my + fs * 0.25)
      c.moveTo(fx + fs * 0.6, my - fs * 0.22)
      c.quadraticCurveTo(fx + fs * 0.6, my, fx + fs * 0.3, my + fs * 0.25)
      c.stroke()
      c.restore()
      text(c, m.s('forks'), fx + fs * 1.05, my, { size: fs * 0.8, weight: 500, color: '#9198A1', align: 'left', a: kIn })
      // Star 按钮 + 里程表数字
      const v10 = target * 10 * p
      const whole = Math.floor(v10)
      const f = fract(v10)
      const str = (Math.floor(target * 10) / 10).toFixed(1)
      const ndig = str.replace('.', '').length
      const ds = fs * 2.6
      const dw = measure(c, '0', { size: ds, weight: 900, fam: 'num' })
      const bw = fs * 4.3
      const bh = fs * 1.8
      const bx = x0 + W - pad - bw
      const by = hy - bh / 2
      const lit = p >= 1
      fillRR(c, bx, by, bw, bh, fs * 0.35, lit ? rgba(acc, 0.12) : '#21262D')
      strokeRR(c, bx, by, bw, bh, fs * 0.35, lit ? rgba(acc, 0.6) : '#3D444D', 1)
      const sx = bx + fs * 0.9
      star5(c, sx, hy, fs * 0.45)
      if (lit) {
        c.fillStyle = acc
        c.fill()
      } else {
        c.strokeStyle = '#9198A1'
        c.lineWidth = Math.max(1, fs * 0.08)
        c.stroke()
      }
      text(c, 'Star', sx + fs * 0.7, hy, { size: fs * 0.8, weight: 700, color: '#E6EDF3', align: 'left', a: kIn })
      // 大号里程表：放在曲线左上角的空白里，逐位滚动（低位滚完一圈才带动高位）
      const ox = x0 + pad + fs * 0.1
      const oy = y0 + H - pad - chartH + fs * 2.1
      const lh2 = ds * 1.05
      c.save()
      c.beginPath()
      c.rect(ox - fs * 0.2, oy - ds * 0.62, dw * (ndig + 2) + ds, ds * 1.24)
      c.clip()
      let cx2 = ox
      const dcol = lit ? '#FFFFFF' : '#E6EDF3'
      for (let j = ndig - 1; j >= 0; j--) {
        const pw = Math.pow(10, j)
        const d = Math.floor(whole / pw) % 10
        const carry = j === 0 || whole % pw === pw - 1
        const r = carry ? (p >= 1 ? 0 : f) : 0
        // 前导零不画（个位一定画）
        if (j <= 1 || Math.floor(whole / pw) > 0) {
          text(c, String(d), cx2 + dw / 2, oy - r * lh2, { size: ds, weight: 900, fam: 'num', color: dcol })
          if (r > 0) text(c, String((d + 1) % 10), cx2 + dw / 2, oy + (1 - r) * lh2, { size: ds, weight: 900, fam: 'num', color: dcol })
          cx2 += dw
        }
        if (j === 1) {
          text(c, '.', cx2 + dw * 0.2, oy, { size: ds, weight: 900, fam: 'num', color: dcol })
          cx2 += dw * 0.42
        }
      }
      const kw = text(c, 'k', cx2 + fs * 0.05, oy, { size: ds * 0.8, weight: 900, fam: 'num', color: dcol, align: 'left' })
      c.restore()
      star5(c, cx2 + kw + fs * 0.9, oy, ds * 0.32)
      c.fillStyle = acc
      c.fill()
      // 点亮爆星
      const kb = m.k(3, 0.7, E.out3)
      if (kb > 0 && kb < 1) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        glow(c, sx, hy, fs * 2.2 * kb, acc, 0.6 * (1 - kb))
        c.restore()
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU + 0.3
          star5(c, sx + Math.cos(a) * fs * 2 * kb, hy + Math.sin(a) * fs * 2 * kb, fs * 0.22 * (1 - kb * 0.6))
          c.fillStyle = rgba(acc, 1 - kb)
          c.fill()
        }
      }
      // Star 增长曲线
      const gx = x0 + pad
      const gy = y0 + H - pad - chartH
      const gw = W - pad * 2
      const gh = chartH - fs * 1.4
      line(c, gx, gy + gh, gx + gw, gy + gh, '#30363D', 1)
      c.beginPath()
      for (let i = 1; i <= 3; i++) {
        c.moveTo(gx, gy + (gh * i) / 4 - gh / 4)
        c.lineTo(gx + gw, gy + (gh * i) / 4 - gh / 4)
      }
      c.strokeStyle = 'rgba(48,54,61,0.6)'
      c.lineWidth = 1
      c.stroke()
      const yrs = ['2023', '2024', '2025', '2026']
      yrs.forEach((y, i) => text(c, y, gx + (gw * i) / (yrs.length - 1), gy + gh + fs * 0.75, { size: fs * 0.65, weight: 600, fam: 'num', color: '#6E7681', align: i === 0 ? 'left' : i === yrs.length - 1 ? 'right' : 'center', a: kIn }))
      const N = 60
      const pts: Array<[number, number]> = []
      const upto = Math.max(1, Math.round(N * p))
      for (let i = 0; i <= upto; i++) {
        const t = i / N
        const v = Math.pow(t, 2.4) * 0.92 + t * 0.08 + (hash(i, 7) - 0.5) * 0.012 * t
        pts.push([gx + gw * t, gy + gh * (1 - clamp(v))])
      }
      if (p > 0) {
        c.save()
        c.beginPath()
        pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
        c.lineTo(pts[pts.length - 1][0], gy + gh)
        c.lineTo(gx, gy + gh)
        c.closePath()
        c.fillStyle = lin(c, 0, gy, 0, gy + gh, [rgba(acc, 0.28), rgba(acc, 0)])
        c.fill()
        c.beginPath()
        pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
        c.strokeStyle = acc
        c.lineWidth = Math.max(1.5, fs * 0.13)
        c.lineJoin = 'round'
        c.stroke()
        c.restore()
        const [ex, ey] = pts[pts.length - 1]
        c.save()
        c.globalCompositeOperation = 'lighter'
        glow(c, ex, ey, fs * 1.2, acc, 0.6)
        c.restore()
        dot(c, ex, ey, fs * 0.22, '#FFFFFF')
      }
      text(c, 'Star History', gx, gy - fs * 0.3, { size: fs * 0.75, weight: 700, color: '#9198A1', align: 'left', a: kIn })
      // 飘星
      c.beginPath()
      for (let i = 0; i < 10; i++) {
        const q = fract(m.T * (0.12 + hash(i, 1) * 0.1) + hash(i, 2))
        const x = x0 + W * (hash(i, 3) * 1.2 - 0.1)
        const y = y0 + H * (1.1 - q * 1.4)
        star5(c, x, y, fs * (0.15 + hash(i, 4) * 0.2))
        c.fillStyle = rgba(acc, 0.5 * Math.sin(q * Math.PI) * kIn)
        c.fill()
      }
    }
  }),

  motion({
    id: 'te-release-notes',
    name: '版本更新',
    cat: 'tech',
    sec: 8,
    build: 3.6,
    note: '版本更新日志：大号版本号像老虎机一样从旧版本滚到新版本（渐变发光字），旁边 Release 名和日期；下方每条更新前挂一枚彩色标签——「新增」绿、「优化」蓝、「修复」橙，条目逐条滑入，左侧一条 git 提交线把每条串起来，中途分出一条功能分支再合并回来。App 更新解读、软件版本发布、产品迭代汇报用',
    params: [P.text('text', '新版本', 'v2.0'), P.text('from', '旧版本', 'v1.9'), P.text('sub', 'Release 名', 'Aurora · 2026.10'), P.text('data', '更新（新/优/修 开头，分号分隔）', '新：AI 一键成片；新：多机位自动对齐；优：导出速度提升 3 倍；优：时间线滚动更顺滑；修：长视频音画不同步'), P.accent('#8B5CF6')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#8B5CF6')
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const TAG: Record<string, [string, string]> = { 新: ['新增', '#22C55E'], 优: ['优化', '#3B82F6'], 修: ['修复', '#F97316'] }
      const rows = items(m.s('data'), 7).map((s) => {
        const [k, v] = kv(s)
        const key = Array.from(k)[0] ?? ''
        const t = v && TAG[key] ? TAG[key] : ['更新', acc]
        return { tag: t[0], col: t[1], s: v || s }
      })
      const W = m.P ? z.W : Math.min(z.W * 0.52, u * 96)
      const fs = m.P ? u * 3.3 : u * 2.5
      const rowH = fs * 2.3
      const headH = fs * 6.5
      const pad = fs * 1.3
      const H = pad * 2 + headH + rowH * rows.length
      const x0 = w / 2 - W / 2
      const y0 = (m.P ? h * 0.45 : h * 0.5) - H / 2 + (1 - kIn) * u * 3
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, x0, y0, W, H, fs, { a: 0.9, tint: '#0E0B18', edge: rgba(acc, 0.3) })
      c.restore()
      // 版本号老虎机
      const vs = fs * 3.4
      const vy = y0 + pad + vs * 0.55
      const vx = x0 + pad
      const ka = m.k(0.5, 1, E.io3)
      const oldV = m.s('from')
      const newV = m.s('text')
      const vw = Math.max(measure(c, oldV, { size: vs, weight: 900, fam: 'num' }), measure(c, newV, { size: vs, weight: 900, fam: 'num' }))
      c.save()
      c.beginPath()
      c.rect(vx - fs * 0.2, vy - vs * 0.62, vw + fs * 0.6, vs * 1.24)
      c.clip()
      const grad = lin(c, vx, 0, vx + vw, 0, ['#FFFFFF', shade(acc, 0.45), acc])
      text(c, oldV, vx, vy - ka * vs * 1.2, { size: vs, weight: 900, fam: 'num', color: 'rgba(255,255,255,0.5)', align: 'left' })
      text(c, newV, vx, vy + (1 - ka) * vs * 1.2, { size: vs, weight: 900, fam: 'num', color: grad, align: 'left', shadow: rgba(acc, 0.6), blur: vs * 0.2 })
      c.restore()
      const kn = m.k(1.3, 0.5, E.out3)
      const rx = vx + vw + fs * 1.2
      text(c, 'RELEASE', rx, vy - fs * 0.75, { size: fs * 0.62, weight: 800, fam: 'en', color: rgba(acc, 1), align: 'left', a: kn, ls: fs * 0.2 })
      text(c, m.s('sub'), rx, vy + fs * 0.5, { size: fs * 1.05, weight: 800, color: '#FFFFFF', align: 'left', a: kn, maxW: x0 + W - pad - rx })
      line(c, x0 + pad, y0 + pad + headH - fs * 1.1, x0 + W - pad, y0 + pad + headH - fs * 1.1, 'rgba(255,255,255,0.08)', 1)
      // 提交线
      const gx = x0 + pad + fs * 0.4
      const ry0 = y0 + pad + headH
      const rowY = (i: number): number => ry0 + rowH * (i + 0.5) - fs * 0.6
      const kl = m.k(1.4, 0.4 + rows.length * 0.3)
      if (rows.length > 1) {
        const yTop = rowY(0)
        const yBot = lerp(yTop, rowY(rows.length - 1), kl)
        line(c, gx, yTop, gx, yBot, rgba(acc, 0.7), Math.max(1.5, fs * 0.14))
        if (rows.length >= 4) {
          // 功能分支：从第 1 条分出，第 3 条合回
          const b0 = rowY(0)
          const b1 = rowY(2)
          const bxx = gx + fs * 0.9
          const kb2 = clamp((yBot - b0) / (b1 - b0))
          if (kb2 > 0) {
            c.save()
            c.strokeStyle = rgba('#22C55E', 0.7)
            c.lineWidth = Math.max(1.5, fs * 0.12)
            c.beginPath()
            c.rect(gx - fs, b0 - fs, fs * 3, (b1 - b0) * kb2 + fs * 2)
            c.clip()
            c.beginPath()
            c.moveTo(gx, b0)
            c.bezierCurveTo(gx, b0 + rowH * 0.4, bxx, b0 + rowH * 0.3, bxx, b0 + rowH * 0.8)
            c.lineTo(bxx, b1 - rowH * 0.8)
            c.bezierCurveTo(bxx, b1 - rowH * 0.3, gx, b1 - rowH * 0.4, gx, b1)
            c.stroke()
            c.restore()
          }
        }
      }
      rows.forEach((r, i) => {
        const t0 = 1.5 + i * 0.3
        const ki = m.k(t0, 0.5, E.out3)
        if (ki <= 0) return
        const y = rowY(i)
        dot(c, gx, y, fs * 0.32 * Math.min(1, ki * 1.5), '#0E0B18')
        c.save()
        c.strokeStyle = r.col
        c.lineWidth = Math.max(1.5, fs * 0.12)
        c.beginPath()
        c.arc(gx, y, fs * 0.32 * Math.min(1, ki * 1.5), 0, TAU)
        c.stroke()
        c.restore()
        const tx = gx + fs * 1.6 + (1 - ki) * fs * 3
        c.save()
        c.globalAlpha = m.A * ki
        const tw = measure(c, r.tag, { size: fs * 0.72, weight: 800 }) + fs * 1.1
        fillRR(c, tx, y - fs * 0.62, tw, fs * 1.24, fs * 0.3, rgba(r.col, 0.18))
        strokeRR(c, tx, y - fs * 0.62, tw, fs * 1.24, fs * 0.3, rgba(r.col, 0.6), 1)
        c.restore()
        text(c, r.tag, tx + tw / 2, y, { size: fs * 0.72, weight: 800, color: shade(r.col, 0.3), a: ki })
        text(c, r.s, tx + tw + fs * 0.7, y, { size: fs, weight: 600, color: '#FFFFFF', align: 'left', a: ki, maxW: x0 + W - pad - (tx + tw + fs * 0.7) })
      })
    }
  }),

  motion({
    id: 'te-thermal-cam',
    name: '热成像温控',
    cat: 'tech',
    sec: 8,
    build: 3.4,
    note: '红外热成像测温：一块热像仪取景框（四角框、IR 标识、发射率读数），框里是一台手机背面的热成像画面——铁红伪彩色，芯片位置的热点从紫红慢慢烧成橙黄再到发白，摄像头和电池区也逐渐变暖；十字准星锁在最热点上，旁边实时跳动「MAX 46.8℃」；右侧一条 25–55℃ 色标尺，指针跟着最高温往上走；底部写测试条件。手机发热测评、散热对比、游戏帧率温控用',
    params: [P.text('text', '标题', '原神满帧 30 分钟'), P.num('max', '最高温 ℃', 46.8, 30, 90, 0.1), P.text('sub', '测试条件', '室温 25℃ · 亮度 50% · 关闭散热背夹'), P.accent('#FF6A00')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#FF6A00')
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const maxT = m.n('max', 46.8)
      const kh = m.k(0.6, 2.6, E.io2)
      const FH = m.P ? h * 0.52 : h * 0.66
      const FW = m.P ? w * 0.8 : FH * 0.95
      const fx = w / 2 - FW / 2
      const fy = (m.P ? h * 0.42 : h * 0.47) - FH / 2
      const fs = m.P ? u * 3 : u * 2.3
      c.save()
      c.globalAlpha = m.A * kIn
      // 取景框底：冷色背景
      fillRR(c, fx, fy, FW, FH, fs * 0.6, lin(c, 0, fy, 0, fy + FH, ['#120A3A', '#0A0526']))
      // 手机外形里画热量
      const PW = Math.min(FW * 0.46, FH * 0.42)
      const PH = PW * 2.05
      const px = fx + FW * 0.44 - PW / 2
      const py = fy + FH / 2 - PH / 2
      c.save()
      rr(c, px, py, PW, PH, PW * 0.14)
      c.clip()
      c.fillStyle = lin(c, 0, py, 0, py + PH, ['#3A0F6B', '#2A0B5C', '#33106A'])
      c.fillRect(px, py, PW, PH)
      const spots: Array<[number, number, number, number]> = [
        [0.5, 0.3, 0.7, 1],
        [0.3, 0.12, 0.3, 0.55],
        [0.52, 0.62, 0.62, 0.42],
        [0.75, 0.22, 0.28, 0.5]
      ]
      const pal: Array<[number, string]> = [
        [0.15, '#8A1B8F'],
        [0.4, '#D2264E'],
        [0.65, '#FF7A1A'],
        [0.85, '#FFD23A'],
        [1, '#FFF8D8']
      ]
      for (const [lim, col] of pal) {
        for (const [sx, sy, sr, si] of spots) {
          const heat = si * kh
          if (heat < lim * 0.9) continue
          const r = PW * sr * (0.6 + 0.6 * (heat - lim * 0.9)) * (1 - lim * 0.45)
          const x = px + PW * sx + Math.sin(m.t * 0.7 + sx * 9) * PW * 0.01
          const y = py + PH * sy
          c.fillStyle = radial(c, x, y, 0, r, [rgba(col, 0.85), rgba(col, 0.4), rgba(col, 0)])
          c.fillRect(x - r, y - r, r * 2, r * 2)
        }
      }
      c.restore()
      // 摄像头模组轮廓（热像里的冷边）
      strokeRR(c, px, py, PW, PH, PW * 0.14, 'rgba(255,255,255,0.18)', Math.max(1, u * 0.15))
      strokeRR(c, px + PW * 0.08, py + PW * 0.08, PW * 0.42, PW * 0.42, PW * 0.1, 'rgba(255,255,255,0.12)', Math.max(1, u * 0.12))
      // 噪点扫描线
      c.beginPath()
      for (let y = fy; y < fy + FH; y += Math.max(2, u * 0.4)) c.rect(fx, y, FW, 1)
      c.fillStyle = 'rgba(0,0,0,0.12)'
      c.fill()
      c.restore()
      // 四角框 + HUD
      const q = FW * 0.08
      c.save()
      c.strokeStyle = rgba('#FFFFFF', 0.85 * kIn)
      c.lineWidth = Math.max(1.5, u * 0.3)
      c.beginPath()
      for (const [sx, sy] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1]
      ]) {
        const x = fx + sx * FW
        const y = fy + sy * FH
        const dx = sx ? -1 : 1
        const dy = sy ? -1 : 1
        c.moveTo(x + dx * q, y)
        c.lineTo(x, y)
        c.lineTo(x, y + dy * q)
      }
      c.stroke()
      c.restore()
      text(c, 'IR', fx + fs * 1.2, fy + fs * 1.4, { size: fs * 1.1, weight: 900, fam: 'num', color: '#FFFFFF', align: 'left', a: kIn })
      dot(c, fx + fs * 3, fy + fs * 1.4, fs * 0.3, fract(m.t) < 0.5 ? '#FF3B30' : 'rgba(255,59,48,0.3)')
      text(c, 'ε 0.95  ·  9 Hz', fx + FW - fs * 1.2, fy + fs * 1.4, { size: fs * 0.8, weight: 700, fam: 'mono', color: 'rgba(255,255,255,0.75)', align: 'right', a: kIn })
      // 色标尺
      const bx = fx + FW - fs * 2.4
      const by0 = fy + FH * 0.2
      const bh = FH * 0.6
      fillRR(c, bx, by0, fs * 0.8, bh, fs * 0.2, lin(c, 0, by0 + bh, 0, by0, ['#2A0B5C', '#8A1B8F', '#D2264E', '#FF7A1A', '#FFD23A', '#FFF8D8']))
      const tMin = 25
      const tMax = 55
      for (let i = 0; i <= 3; i++) {
        const tv = tMin + ((tMax - tMin) * i) / 3
        text(c, `${tv}`, bx - fs * 0.4, by0 + bh * (1 - i / 3), { size: fs * 0.7, weight: 700, fam: 'num', color: 'rgba(255,255,255,0.7)', align: 'right', a: kIn })
      }
      const cur = lerp(31, maxT, kh) + (kh > 0.05 ? Math.sin(m.t * 5) * 0.15 : 0)
      const ky = by0 + bh * (1 - clamp((cur - tMin) / (tMax - tMin)))
      c.beginPath()
      c.moveTo(bx + fs * 0.95, ky)
      c.lineTo(bx + fs * 1.5, ky - fs * 0.35)
      c.lineTo(bx + fs * 1.5, ky + fs * 0.35)
      c.closePath()
      c.fillStyle = '#FFFFFF'
      c.fill()
      // 准星锁最热点
      const hx = px + PW * 0.5
      const hy = py + PH * 0.3
      const cr = PW * 0.09
      const kc = m.k(0.9, 0.4, E.outBack)
      if (kc > 0) {
        c.save()
        c.strokeStyle = '#FFFFFF'
        c.lineWidth = Math.max(1.5, u * 0.25)
        c.beginPath()
        c.arc(hx, hy, cr * kc, 0, TAU)
        c.moveTo(hx - cr * 1.8, hy)
        c.lineTo(hx - cr * 0.5, hy)
        c.moveTo(hx + cr * 0.5, hy)
        c.lineTo(hx + cr * 1.8, hy)
        c.moveTo(hx, hy - cr * 1.8)
        c.lineTo(hx, hy - cr * 0.5)
        c.moveTo(hx, hy + cr * 0.5)
        c.lineTo(hx, hy + cr * 1.8)
        c.stroke()
        c.restore()
        const lab = `MAX ${cur.toFixed(1)}℃`
        const lw = measure(c, lab, { size: fs * 1.1, weight: 900, fam: 'num' }) + fs * 1.2
        const lx = hx + cr * 2.1
        fillRR(c, lx, hy - fs * 0.85, lw, fs * 1.7, fs * 0.3, rgba(cur > 45 ? '#E5242B' : acc, 0.92 * kc))
        text(c, lab, lx + lw / 2, hy, { size: fs * 1.1, weight: 900, fam: 'num', color: '#FFFFFF', a: kc })
      }
      // 标题 + 条件
      const kt = m.k(0.4, 0.6, E.out3)
      const ty = fy + FH + fs * 2.2
      text(c, m.s('text'), w / 2, ty, { size: fs * 1.6, weight: 900, color: '#FFFFFF', a: kt, shadow: HALO, blur: u * 1.5, maxW: m.P ? w * 0.9 : FW * 1.6 })
      text(c, m.s('sub'), w / 2, ty + fs * 1.7, { size: fs * 0.85, weight: 600, color: 'rgba(255,255,255,0.75)', a: kt, shadow: HALO, blur: u, maxW: m.P ? w * 0.9 : FW * 1.6 })
    }
  }),

  motion({
    id: 'te-qr-scan',
    name: '扫码识别',
    cat: 'tech',
    sec: 6,
    build: 3,
    note: '扫码识别：一张白色二维码卡片（标准 21×21 模块，三个定位角 + 时序线 + 数据点）出现在画面中，取景四角框从大往小收紧对准，一道绿色扫描线带着光晕上下扫；识别成功后二维码轻闪一下、中心落下一个黄色定位圆点并向外扩一圈波纹，下方弹出结果卡（链接图标 + 标题 + 网址 + 「打开」按钮）。引导扫码关注、领福利、加群、下载 App 用',
    params: [P.text('text', '结果标题', '领取新人专属福利'), P.text('sub', '链接', 'aero.app/gift/2026'), P.accent('#07C160')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#07C160')
      const kIn = m.k(0, 0.5, E.outBack)
      if (kIn <= 0) return
      const Q = m.P ? w * 0.5 : h * 0.42
      const cx = w / 2
      const cy = m.P ? h * 0.4 : h * 0.44
      const tOK = 2
      const ok = m.T >= tOK
      const N = 21
      const pad = Q * 0.08
      const ms = (Q - pad * 2) / N
      const qx = cx - Q / 2
      const qy = cy - Q / 2
      c.save()
      c.globalAlpha = m.A * clamp(kIn)
      c.translate(cx, cy)
      c.scale(kIn, kIn)
      c.translate(-cx, -cy)
      shadow(c, 'rgba(0,0,0,0.45)', Q * 0.08, Q * 0.02)
      fillRR(c, qx, qy, Q, Q, Q * 0.06, '#FFFFFF')
      noShadow(c)
      const finder = (i: number, j: number): number => {
        for (const [fi, fj] of [
          [0, 0],
          [N - 7, 0],
          [0, N - 7]
        ]) {
          const a = i - fi
          const b = j - fj
          if (a >= -1 && a <= 7 && b >= -1 && b <= 7) {
            if (a < 0 || a > 6 || b < 0 || b > 6) return 0
            const ring = Math.min(a, b, 6 - a, 6 - b)
            return ring === 1 ? 0 : 1
          }
        }
        return -1
      }
      c.beginPath()
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const f = finder(i, j)
          let on = false
          if (f >= 0) on = f === 1
          else if (i === 6 || j === 6) on = (i + j) % 2 === 0
          else on = hash(i * 37 + j, 19) > 0.52
          // 中心留空给定位点
          if (Math.abs(i - 10) <= 1 && Math.abs(j - 10) <= 1) on = false
          if (on) c.rect(qx + pad + i * ms, qy + pad + j * ms, ms + 0.4, ms + 0.4)
        }
      c.fillStyle = '#111111'
      c.fill()
      c.restore()
      // 取景框收紧
      const kf = m.k(0.4, 0.8, E.out3)
      const F = lerp(Q * 1.7, Q * 1.16, kf)
      const ql = F * 0.14
      c.save()
      c.strokeStyle = rgba(acc, clamp(kf * 2))
      c.lineWidth = Math.max(2, u * 0.55)
      c.lineCap = 'round'
      c.beginPath()
      for (const [sx, sy] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1]
      ]) {
        const x = cx + (sx * F) / 2
        const y = cy + (sy * F) / 2
        c.moveTo(x - sx * ql, y)
        c.lineTo(x, y)
        c.lineTo(x, y - sy * ql)
      }
      c.stroke()
      c.restore()
      // 扫描线
      if (m.T > 0.8 && !ok) {
        const p = 0.5 - 0.5 * Math.cos((m.T - 0.8) * 3.2)
        const sy = qy + Q * 0.04 + Q * 0.92 * p
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.fillStyle = lin(c, 0, sy - Q * 0.16, 0, sy, ['rgba(0,0,0,0)', rgba(acc, 0.35)])
        c.fillRect(qx - Q * 0.03, sy - Q * 0.16, Q * 1.06, Q * 0.16)
        c.restore()
        c.fillStyle = lin(c, qx - Q * 0.05, 0, qx + Q * 1.05, 0, [rgba(acc, 0), acc, rgba(acc, 0)])
        c.fillRect(qx - Q * 0.05, sy - 1, Q * 1.1, Math.max(2, u * 0.35))
      }
      // 识别成功：闪 + 中心黄点 + 波纹
      if (ok) {
        const kf2 = Math.max(0, 1 - (m.T - tOK) / 0.35)
        if (kf2 > 0) {
          fillRR(c, qx, qy, Q, Q, Q * 0.06, rgba(acc, 0.25 * kf2))
        }
        const kd = m.k(tOK, 0.4, E.outBack)
        const dr = Q * 0.075 * kd
        const kr = m.k(tOK + 0.1, 1, E.out2)
        if (kr < 1) {
          c.save()
          c.strokeStyle = rgba('#FFC300', 1 - kr)
          c.lineWidth = Math.max(1.5, Q * 0.012)
          c.beginPath()
          c.arc(cx, cy, dr + Q * 0.25 * kr, 0, TAU)
          c.stroke()
          c.restore()
        }
        shadow(c, 'rgba(0,0,0,0.35)', Q * 0.03, Q * 0.01)
        dot(c, cx, cy, dr, '#FFC300')
        noShadow(c)
        dot(c, cx, cy, dr * 0.45, '#FFFFFF')
      }
      // 结果卡
      const kc = m.k(tOK + 0.35, 0.55, E.outBack)
      if (kc > 0) {
        const CW = m.P ? w * 0.86 : Math.max(Q * 1.7, h * 0.7)
        const CH = Q * 0.34
        const x = cx - CW / 2
        const y = cy + Q * 0.72 + (1 - kc) * u * 4
        const fs = CH * 0.22
        c.save()
        c.globalAlpha = m.A * clamp(kc)
        glass(c, x, y, CW, CH, CH * 0.22, { a: 0.92, tint: '#15171C' })
        const ic = CH * 0.62
        fillRR(c, x + CH * 0.2, y + CH / 2 - ic / 2, ic, ic, ic * 0.24, acc)
        // 链接图标（两个错开的圆角环）
        c.strokeStyle = '#FFFFFF'
        c.lineWidth = Math.max(1.5, ic * 0.08)
        const lx = x + CH * 0.2 + ic / 2
        const ly = y + CH / 2
        c.save()
        c.translate(lx, ly)
        c.rotate(-Math.PI / 4)
        strokeRR(c, -ic * 0.3, -ic * 0.11, ic * 0.34, ic * 0.22, ic * 0.11, '#FFFFFF', Math.max(1.5, ic * 0.08))
        strokeRR(c, ic * -0.04, -ic * 0.11, ic * 0.34, ic * 0.22, ic * 0.11, '#FFFFFF', Math.max(1.5, ic * 0.08))
        c.restore()
        c.restore()
        const tx = x + CH * 0.2 + ic + CH * 0.22
        const bw = fs * 4
        text(c, m.s('text'), tx, y + CH * 0.36, { size: fs * 1.05, weight: 800, color: '#FFFFFF', align: 'left', a: clamp(kc), maxW: x + CW - bw - CH * 0.4 - tx })
        text(c, m.s('sub'), tx, y + CH * 0.68, { size: fs * 0.8, weight: 600, fam: 'mono', color: 'rgba(255,255,255,0.55)', align: 'left', a: clamp(kc), maxW: x + CW - bw - CH * 0.4 - tx })
        fillRR(c, x + CW - CH * 0.22 - bw, y + CH / 2 - fs * 0.85, bw, fs * 1.7, fs * 0.85, rgba(acc, clamp(kc)))
        text(c, '打开', x + CW - CH * 0.22 - bw / 2, y + CH / 2, { size: fs * 0.85, weight: 800, color: '#FFFFFF', a: clamp(kc) })
      }
    }
  }),

  motion({
    id: 'te-keycaps',
    name: '机械键帽',
    cat: 'tech',
    sec: 6,
    build: 3,
    note: '机械键盘键帽打字：一排立体的 Cherry 高度键帽（顶面微凹的渐变、四周有斜面和侧壁厚度、底下 RGB 灯光从缝里透出），每个键帽印一个字母/汉字，按顺序被「按下」——键帽下沉、侧壁变短、底灯亮成强调色并向外扩一圈光，按完回弹；全部按完后整排 RGB 从左到右流过一遍彩虹，下方写小字。键盘测评、打字/效率主题、程序员口播、标题强调用',
    params: [P.text('text', '键帽文字', 'HELLO'), P.text('sub', '小字', '客制化机械键盘 · 线性轴 45g'), P.accent('#7C5CFF')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#7C5CFF')
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const keys = Array.from(m.s('text')).filter((ch) => ch.trim()).slice(0, 10)
      const n = Math.max(1, keys.length)
      const K0 = m.P ? u * 15 : u * 16
      const gap = K0 * 0.14
      const K = Math.min(K0, (z.W * 0.95 - gap * (n - 1)) / n)
      const side = K * 0.2
      const tot = K * n + gap * (n - 1)
      const x0 = w / 2 - tot / 2
      const cy = (m.P ? h * 0.44 : h * 0.48) + (1 - kIn) * u * 4
      const tRgb = 0.6 + n * 0.28 + 0.4
      // 底座板
      c.save()
      c.globalAlpha = m.A * kIn
      shadow(c, 'rgba(0,0,0,0.55)', K * 0.5, K * 0.15)
      fillRR(c, x0 - gap * 1.6, cy - K * 0.62, tot + gap * 3.2, K * 1.48 + side, K * 0.16, lin(c, 0, cy - K * 0.6, 0, cy + K, ['#2B2E36', '#16181D']))
      noShadow(c)
      strokeRR(c, x0 - gap * 1.6, cy - K * 0.62, tot + gap * 3.2, K * 1.48 + side, K * 0.16, 'rgba(255,255,255,0.1)', 1)
      c.restore()
      keys.forEach((ch, i) => {
        const tp = 0.6 + i * 0.28
        const dp = m.T < tp ? 0 : m.T < tp + 0.08 ? (m.T - tp) / 0.08 : Math.max(0, 1 - (m.T - tp - 0.08) / 0.22)
        const lit = m.T >= tp ? Math.max(0.35, 1 - (m.T - tp) / 0.8) : 0
        const rgbK = m.T >= tRgb ? Math.max(0, 1 - Math.abs((m.T - tRgb) * 3 - i * 0.35) / 1.2) : 0
        const hue = (i / n) * 300
        const rgb = `hsl(${hue},95%,62%)`
        const x = x0 + i * (K + gap)
        const sh = side * (1 - dp * 0.75)
        const top = cy - K / 2 + side - sh
        // 缝里的底灯
        const glowA = lit * 0.8 + rgbK
        if (glowA > 0.02) {
          c.save()
          c.globalCompositeOperation = 'lighter'
          glow(c, x + K / 2, cy + K * 0.45, K * (0.9 + dp * 0.4), rgbK > lit ? rgb : acc, Math.min(1, glowA) * 0.7)
          c.restore()
        }
        // 侧壁
        fillRR(c, x, top + sh * 0.2, K, K + sh * 0.8, K * 0.14, lin(c, 0, top, 0, top + K + sh, ['#C9CCD3', '#8E929B']))
        // 顶面（往里收一圈做斜面）
        const ins = K * 0.1
        fillRR(c, x + ins * 0.4, top, K - ins * 0.8, K - ins * 0.6, K * 0.12, lin(c, x, top, x + K, top + K, ['#F4F5F8', '#D9DCE2']))
        fillRR(c, x + ins, top + ins * 0.5, K - ins * 2, K - ins * 1.8, K * 0.1, radial(c, x + K / 2, top + K * 0.38, 0, K * 0.6, ['#E6E8ED', '#FAFBFC']))
        text(c, ch, x + K / 2, top + K * 0.42, { size: K * 0.42, weight: 800, fam: /[\u4e00-\u9fff]/.test(ch) ? 'sans' : 'num', color: m.T >= tp ? shade(acc, -0.25) : '#3A3D45' })
      })
      const kt = m.k(tRgb, 0.6, E.out3)
      text(c, m.s('sub'), w / 2, cy + K * 0.85 + side + u * 3, { size: m.P ? u * 3.4 : u * 2.8, weight: 700, color: '#FFFFFF', a: kt, shadow: HALO, blur: u * 1.5, maxW: z.W })
    }
  }),

  motion({
    id: 'te-app-launch',
    name: 'App 启动',
    cat: 'tech',
    sec: 7,
    build: 3.6,
    note: '手机桌面打开 App：一台手机屏幕上 4×5 的彩色 App 图标按波浪顺序弹出（每个图标是不同的几何图形 + 渐变底），稍停后手指点按其中一个——图标先被按小一点，然后从图标位置以 iOS 的方式放大展开铺满整块屏幕，展开后变成该 App 的启动页：品牌色背景 + 居中图标 + App 名 + 一句口号。App 推荐、软件教程开场、工具清单介绍用',
    params: [P.text('text', 'App 名', '轻剪 Pro'), P.text('sub', '口号', '轻而易剪 · 一键成片'), P.accent('#FF2D55')],
    draw(m) {
      const { c, w, h } = m
      const acc = m.col('accent', '#FF2D55')
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const PH = m.P ? h * 0.62 : h * 0.8
      const PW = PH * 0.49
      const px = w / 2 - PW / 2
      const py = (m.P ? h * 0.43 : h * 0.5) - PH / 2 + (1 - kIn) * h * 0.1
      c.save()
      c.globalAlpha = m.A * kIn
      const [sx, sy, sw, sh] = phone(c, px, py, PW, PH, { screen: lin(c, px, py, px + PW, py + PH, ['#1B2A6B', '#4B1F6F', '#0E3B5C']) })
      c.restore()
      const cols = 4
      const rows = 5
      const isz = sw * 0.17
      const gx = (sw - isz * cols) / (cols + 1)
      const gy = sw * 0.09
      const oy = sy + sh * 0.1
      const pal = [
        ['#34C759', '#0A8F3C'],
        ['#0A84FF', '#0047B3'],
        ['#FF9F0A', '#E05300'],
        ['#BF5AF2', '#6B21A8'],
        ['#FF375F', '#B0123A'],
        ['#64D2FF', '#0A7EA8'],
        ['#FFD60A', '#C79A00'],
        ['#30D158', '#0E7A3C']
      ]
      const pick = { i: 1, j: 2 }
      const tTap = 1.9
      const tOpen = 2.25
      const ko = m.k(tOpen, 0.6, E.io3)
      const pos = (i: number, j: number): [number, number] => [sx + gx + i * (isz + gx), oy + j * (isz + gy + isz * 0.3)]
      c.save()
      rr(c, sx, sy, sw, sh, PW * 0.12)
      c.clip()
      // 状态栏
      text(c, '9:41', sx + sw * 0.14, sy + sw * 0.075, { size: sw * 0.045, weight: 800, fam: 'num', color: '#FFFFFF', a: kIn })
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) {
          const ki = m.k(0.3 + (i + j) * 0.07, 0.45, E.outBack)
          if (ki <= 0) continue
          const [x, y] = pos(i, j)
          const isPick = i === pick.i && j === pick.j
          const press = isPick ? 1 - 0.12 * Math.sin(clamp((m.T - tTap) / 0.3) * Math.PI) : 1
          const s = ki * press * (1 - ko * (isPick ? 0 : 0.15))
          const [c1, c2] = isPick ? [shade(acc, 0.2), shade(acc, -0.25)] : pal[(i * 3 + j * 5) % pal.length]
          c.save()
          c.globalAlpha = m.A * (1 - ko * (isPick ? 1 : 0.6))
          c.translate(x + isz / 2, y + isz / 2)
          c.scale(s, s)
          fillRR(c, -isz / 2, -isz / 2, isz, isz, isz * 0.24, lin(c, 0, -isz / 2, 0, isz / 2, [c1, c2]))
          // 图标里的几何图形
          const g = (i + j * cols) % 5
          c.fillStyle = 'rgba(255,255,255,0.92)'
          c.strokeStyle = 'rgba(255,255,255,0.92)'
          c.lineWidth = isz * 0.08
          c.beginPath()
          if (g === 0) c.arc(0, 0, isz * 0.22, 0, TAU)
          else if (g === 1) c.rect(-isz * 0.2, -isz * 0.2, isz * 0.4, isz * 0.4)
          else if (g === 2) {
            c.moveTo(0, -isz * 0.24)
            c.lineTo(isz * 0.24, isz * 0.18)
            c.lineTo(-isz * 0.24, isz * 0.18)
            c.closePath()
          } else if (g === 3) {
            c.arc(0, 0, isz * 0.22, 0, TAU)
            c.moveTo(isz * 0.1, 0)
            c.arc(0, 0, isz * 0.1, 0, TAU)
          } else {
            c.rect(-isz * 0.22, -isz * 0.05, isz * 0.44, isz * 0.1)
            c.rect(-isz * 0.05, -isz * 0.22, isz * 0.1, isz * 0.44)
          }
          if (g === 3) c.fill('evenodd')
          else c.fill()
          if (isPick) {
            c.beginPath()
            c.moveTo(-isz * 0.1, -isz * 0.16)
            c.lineTo(isz * 0.18, 0)
            c.lineTo(-isz * 0.1, isz * 0.16)
            c.closePath()
            c.fillStyle = shade(acc, -0.1)
            c.fill()
          }
          c.restore()
          if (ko < 0.3) text(c, isPick ? m.s('text') : '', x + isz / 2, y + isz * 1.18, { size: isz * 0.2, weight: 600, color: '#FFFFFF', a: ki * (1 - ko * 3), maxW: isz * 1.3 })
        }
      // 手指点按的涟漪
      const [tx, ty] = pos(pick.i, pick.j)
      const kr = m.k(tTap, 0.5, E.out2)
      if (kr > 0 && kr < 1) {
        c.save()
        c.strokeStyle = rgba('#FFFFFF', 0.8 * (1 - kr))
        c.lineWidth = Math.max(1.5, isz * 0.05)
        c.beginPath()
        c.arc(tx + isz / 2, ty + isz / 2, isz * (0.3 + kr * 0.6), 0, TAU)
        c.stroke()
        c.restore()
        dot(c, tx + isz / 2, ty + isz / 2, isz * 0.22, rgba('#FFFFFF', 0.35 * (1 - kr)))
      }
      // 展开成启动页
      if (ko > 0) {
        const ax = lerp(tx, sx, ko)
        const ay = lerp(ty, sy, ko)
        const aw = lerp(isz, sw, ko)
        const ah = lerp(isz, sh, ko)
        fillRR(c, ax, ay, aw, ah, lerp(isz * 0.24, PW * 0.12, ko), lin(c, ax, ay, ax, ay + ah, [shade(acc, 0.1), shade(acc, -0.45)]))
        const kl = m.k(tOpen + 0.45, 0.5, E.outBack)
        if (kl > 0) {
          const L = sw * 0.26 * kl
          const lx = sx + sw / 2
          const ly = sy + sh * 0.4
          fillRR(c, lx - L / 2, ly - L / 2, L, L, L * 0.24, 'rgba(255,255,255,0.95)')
          c.beginPath()
          c.moveTo(lx - L * 0.12, ly - L * 0.2)
          c.lineTo(lx + L * 0.22, ly)
          c.lineTo(lx - L * 0.12, ly + L * 0.2)
          c.closePath()
          c.fillStyle = acc
          c.fill()
          const kt = m.k(tOpen + 0.7, 0.5, E.out3)
          text(c, m.s('text'), lx, ly + sw * 0.28, { size: sw * 0.085, weight: 900, color: '#FFFFFF', a: kt, maxW: sw * 0.85 })
          text(c, m.s('sub'), lx, ly + sw * 0.4, { size: sw * 0.045, weight: 600, color: 'rgba(255,255,255,0.85)', a: kt, maxW: sw * 0.85 })
        }
      }
      c.restore()
    }
  }),

  motion({
    id: 'te-hologram',
    name: '全息投影',
    cat: 'tech',
    sec: 8,
    build: 2.8,
    note: '科幻全息投影台：底部一块椭圆投影基座（同心光环 + 刻度在转），从基座向上射出一道锥形青色光柱，光柱里浮着一颗缓慢自转的线框地球/球体（经纬线有前后遮挡的明暗），表面有扫描横纹和偶尔的故障抖动；两侧各伸出一条引线挂着数据标签，最上方标题像全息字幕一样带扫描线浮现。科技发布、未来感开场、AI/元宇宙/航天主题用',
    params: [P.text('text', '标题', 'GLOBAL NETWORK'), P.text('data', '标签（分号分隔，最多 4 条）', '节点 1,280 个；覆盖 96 国；延迟 < 20ms；在线率 99.99%'), P.accent(CYAN)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', CYAN)
      const kIn = m.k(0, 0.8, E.out3)
      if (kIn <= 0) return
      const S = m.P ? w * 0.32 : h * 0.25
      const cx = w / 2
      const by = m.P ? h * 0.62 : h * 0.84
      const cy = by - S * 1.35
      const kb = m.k(0.5, 0.8, E.out3)
      const glitch = hash(Math.floor(m.T * 6), 3) > 0.9 ? (hash(Math.floor(m.T * 30), 4) - 0.5) * S * 0.06 : 0
      c.save()
      c.globalCompositeOperation = 'lighter'
      // 光柱
      if (kb > 0) {
        c.beginPath()
        c.moveTo(cx - S * 0.55, by)
        c.lineTo(cx + S * 0.55, by)
        c.lineTo(cx + S * 1.15, cy - S * 0.9)
        c.lineTo(cx - S * 1.15, cy - S * 0.9)
        c.closePath()
        c.fillStyle = lin(c, 0, by, 0, cy - S * 0.9, [rgba(acc, 0.28 * kb), rgba(acc, 0.08 * kb), rgba(acc, 0)])
        c.fill()
      }
      // 基座光环
      c.save()
      c.translate(cx, by)
      c.scale(1, 0.28)
      for (let i = 0; i < 4; i++) {
        c.strokeStyle = rgba(acc, (0.7 - i * 0.14) * kIn)
        c.lineWidth = Math.max(1.5, u * (0.5 - i * 0.08)) / 0.28
        c.beginPath()
        c.arc(0, 0, S * (0.55 + i * 0.16), 0, TAU)
        c.stroke()
      }
      c.beginPath()
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * TAU + m.t * 0.4
        c.moveTo(Math.cos(a) * S * 1.08, Math.sin(a) * S * 1.08)
        c.lineTo(Math.cos(a) * S * (i % 4 ? 1.13 : 1.18), Math.sin(a) * S * (i % 4 ? 1.13 : 1.18))
      }
      c.strokeStyle = rgba(acc, 0.6 * kIn)
      c.lineWidth = Math.max(1, u * 0.2) / 0.28
      c.stroke()
      c.restore()
      glow(c, cx, by, S * 0.6, acc, 0.5 * kIn)
      // 线框球
      const ks = m.k(0.9, 0.9, E.outBack)
      if (ks > 0) {
        const R = S * 0.78 * ks
        const rot = m.t * 0.5
        const tilt = 0.35
        const X = cx + glitch
        const proj = (lat: number, lon: number): [number, number, number] => {
          const x = Math.cos(lat) * Math.sin(lon + rot)
          const y0 = Math.sin(lat)
          const z0 = Math.cos(lat) * Math.cos(lon + rot)
          const y = y0 * Math.cos(tilt) - z0 * Math.sin(tilt)
          const zz = y0 * Math.sin(tilt) + z0 * Math.cos(tilt)
          return [X + x * R, cy - y * R, zz]
        }
        for (const front of [false, true]) {
          c.beginPath()
          for (let k = -2; k <= 2; k++) {
            const lat = (k * Math.PI) / 6
            for (let s = 0; s <= 48; s++) {
              const [x, y, zz] = proj(lat, (s / 48) * TAU)
              const [px2, py2, pz] = proj(lat, ((s - 1) / 48) * TAU)
              if (s && pz >= 0 === front && zz >= 0 === front) {
                c.moveTo(px2, py2)
                c.lineTo(x, y)
              }
            }
          }
          for (let k = 0; k < 12; k++) {
            const lon = (k / 12) * TAU
            for (let s = 1; s <= 24; s++) {
              const [x, y, zz] = proj(-Math.PI / 2 + (s / 24) * Math.PI, lon)
              const [px2, py2, pz] = proj(-Math.PI / 2 + ((s - 1) / 24) * Math.PI, lon)
              if (pz >= 0 === front && zz >= 0 === front) {
                c.moveTo(px2, py2)
                c.lineTo(x, y)
              }
            }
          }
          c.strokeStyle = rgba(acc, front ? 0.75 : 0.18)
          c.lineWidth = Math.max(1, u * (front ? 0.22 : 0.15))
          c.stroke()
        }
        // 前半球上的城市光点
        c.beginPath()
        for (let i = 0; i < 26; i++) {
          const [x, y, zz] = proj((hash(i, 1) - 0.5) * 2.2, hash(i, 2) * TAU)
          if (zz < 0.1) continue
          const r = Math.max(0.8, u * 0.35 * zz)
          c.moveTo(x + r, y)
          c.arc(x, y, r, 0, TAU)
        }
        c.fillStyle = rgba('#E8FFFF', 0.9)
        c.fill()
        c.fillStyle = radial(c, X, cy, R * 0.2, R * 1.1, [rgba(acc, 0.12), rgba(acc, 0.04), rgba(acc, 0)])
        c.fillRect(X - R * 1.1, cy - R * 1.1, R * 2.2, R * 2.2)
        // 扫描横纹
        const sl = cy - R + fract(m.t * 0.4) * R * 2
        c.fillStyle = lin(c, 0, sl - R * 0.12, 0, sl, ['rgba(0,0,0,0)', rgba(acc, 0.25)])
        c.fillRect(X - R, sl - R * 0.12, R * 2, R * 0.12)
      }
      c.restore()
      // 横向扫描线覆盖（全息质感）
      c.beginPath()
      for (let y = cy - S * 1.1; y < by; y += Math.max(3, u * 0.6)) c.rect(cx - S * 1.2, y, S * 2.4, 1)
      c.fillStyle = 'rgba(0,0,0,0.18)'
      c.fill()
      // 标签
      const tags = items(m.s('data'), 4)
      const fs = m.P ? u * 2.9 : u * 2.3
      tags.forEach((t, i) => {
        const kt = m.k(1.6 + i * 0.25, 0.5, E.out3)
        if (kt <= 0) return
        const left = i % 2 === 0
        const sd = left ? -1 : 1
        const ay = cy + (Math.floor(i / 2) - 0.5) * S * 0.8
        const ax = cx + sd * S * 0.62
        const ex = cx + sd * (m.P ? S * 0.95 : S * 1.4)
        const ey = ay - S * 0.18
        c.save()
        c.strokeStyle = rgba(acc, 0.8)
        c.lineWidth = Math.max(1, u * 0.2)
        c.beginPath()
        c.moveTo(ax, ay)
        const p1x = lerp(ax, ex, Math.min(1, kt * 2))
        const p1y = lerp(ay, ey, Math.min(1, kt * 2))
        c.lineTo(p1x, p1y)
        c.stroke()
        c.restore()
        dot(c, ax, ay, u * 0.5, acc)
        const kk = clamp(kt * 2 - 1)
        if (kk > 0) {
          const tw = Math.min(z.W * 0.42, measure(c, t, { size: fs, weight: 700 }) + fs * 1.4)
          // 标签框必须留在安全区内
          const bx = clamp(left ? ex - tw : ex, z.L, z.R - tw)
          line(c, ex, ey, left ? lerp(ex, bx, kk) : lerp(ex, bx + tw, kk), ey, rgba(acc, 0.8), Math.max(1, u * 0.2))
          c.save()
          c.globalAlpha = m.A * kk
          fillRR(c, bx, ey - fs * 1.9, tw, fs * 1.7, fs * 0.2, rgba('#031820', 0.75))
          strokeRR(c, bx, ey - fs * 1.9, tw, fs * 1.7, fs * 0.2, rgba(acc, 0.5), 1)
          c.restore()
          text(c, t, bx + tw / 2, ey - fs * 1.05, { size: fs, weight: 700, color: '#E8FFFF', a: kk, maxW: tw - fs * 0.8 })
        }
      })
      // 标题
      const kT = m.k(2.2, 0.8, E.out3)
      if (kT > 0) {
        const ts0 = m.P ? u * 7 : u * 6.5
        const s = m.s('text')
        const ts = Math.min(ts0, (z.W / Math.max(1, measure(c, s, { size: ts0, weight: 900, fam: 'en', ls: ts0 * 0.15 }))) * ts0)
        const ty = Math.max(h * 0.09 + ts * 0.5, cy - S * 1.25)
        c.save()
        c.beginPath()
        c.rect(0, ty - ts, w, ts * 2 * kT)
        c.clip()
        text(c, s, w / 2 + glitch * 0.5, ty, { size: ts, weight: 900, fam: 'en', color: '#E8FFFF', ls: ts * 0.15, shadow: rgba(acc, 0.9), blur: ts * 0.35 })
        c.restore()
        c.beginPath()
        for (let y = ty - ts * 0.6; y < ty + ts * 0.6; y += Math.max(2, ts * 0.12)) c.rect(0, y, w, Math.max(1, ts * 0.03))
        c.fillStyle = rgba('#000000', 0.25 * kT)
        c.fill()
      }
    }
  }),

  motion({
    id: 'te-boot-sequence',
    name: '开机自检',
    cat: 'tech',
    sec: 7,
    build: 4.2,
    note: '电脑开机自检：画面压成纯黑，左上角像 BIOS 一样一行行刷出硬件自检信息（CPU 型号、内存计数一路涨到满、存储、GPU，每行末尾 [ OK ] 绿色），内存数字快速计数；自检刷完后屏幕「咔」地一下清空（亮线闪一下），中间出现品牌 Logo 字和下方一个转圈加载点阵（经典 8 点环形 Loading），最后 Logo 下方写一句话。装机/硬件测评开场、电脑故事、复古科技转场用',
    params: [P.text('text', 'Logo 文字', 'AERO OS'), P.text('sub', '一句话', '性能，从开机那一秒开始'), P.text('data', '自检行（分号分隔）', 'CPU: Aero X9 16-Core @ 5.8GHz；Memory Test: 65536 MB；NVMe SSD 4TB  PCIe 5.0；GPU: RTX 6090 32GB；USB Devices: 6 found'), P.accent('#3DDC84')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#3DDC84')
      const kIn = m.k(0, 0.3, E.out2)
      if (kIn <= 0) return
      c.fillStyle = rgba('#000000', 0.88 * kIn)
      c.fillRect(0, 0, w, h)
      const lines = items(m.s('data'), 8)
      const fs = m.P ? u * 2.7 : u * 2.1
      const lh = fs * 1.7
      const lx = z.L + fs
      const ly = m.P ? h * 0.12 : h * 0.1
      const per = 0.38
      const t0 = 0.3
      const tClr = t0 + lines.length * per + 0.5
      if (m.T < tClr) {
        text(c, 'AERO BIOS v3.21  (C) 2026 Aero Labs', lx, ly, { size: fs, weight: 700, fam: 'mono', color: '#BFC5CF', align: 'left' })
        lines.forEach((s, i) => {
          const ts = t0 + i * per
          if (m.T < ts) return
          const y = ly + lh * (i + 1.6)
          let str = s
          // 「数字 + MB」的行做内存计数
          const mm = s.match(/(\d+)\s*MB/)
          if (mm) {
            const v = Math.min(Number(mm[1]), Math.floor((Number(mm[1]) * (m.T - ts)) / (per * 0.8)))
            str = s.replace(mm[1], String(v))
          }
          const done = m.T >= ts + per * 0.8
          const tw = text(c, str, lx, y, { size: fs, weight: 600, fam: 'mono', color: '#E6E6E6', align: 'left', maxW: z.W * 0.78 })
          if (done) {
            const ox = Math.min(lx + tw + fs * 1.2, z.R - fs * 4.5)
            text(c, '[', ox, y, { size: fs, weight: 700, fam: 'mono', color: '#BFC5CF', align: 'left' })
            text(c, 'OK', ox + fs * 1.3, y, { size: fs, weight: 900, fam: 'mono', color: acc, align: 'left' })
            text(c, ']', ox + fs * 3.1, y, { size: fs, weight: 700, fam: 'mono', color: '#BFC5CF', align: 'left' })
          } else if (fract(m.t * 3) < 0.5) {
            c.fillStyle = '#E6E6E6'
            c.fillRect(lx + tw + fs * 0.3, y + fs * 0.35, fs * 0.6, fs * 0.15)
          }
        })
        text(c, 'Press DEL to enter SETUP', lx, ly + lh * (lines.length + 2.8), { size: fs * 0.9, weight: 600, fam: 'mono', color: 'rgba(191,197,207,0.6)', align: 'left', a: m.k(t0 + 0.3, 0.3) })
      }
      // 清屏闪线
      const kf = (m.T - tClr) / 0.25
      if (kf > 0 && kf < 1) {
        const lw = h * 0.02 * (1 - kf)
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.fillStyle = rgba('#FFFFFF', 0.9 * (1 - kf))
        c.fillRect(w * 0.5 * kf, h / 2 - lw / 2, w * (1 - kf), Math.max(1, lw))
        c.restore()
      }
      const kL = m.k(tClr + 0.3, 0.8, E.out3)
      if (kL > 0) {
        const s = m.s('text')
        const ts0 = m.P ? u * 11 : u * 10
        const ts = Math.min(ts0, (z.W * 0.8 * ts0) / Math.max(1, measure(c, s, { size: ts0, weight: 900, fam: 'en', ls: ts0 * 0.12 })))
        const cy = m.P ? h * 0.42 : h * 0.44
        text(c, s, w / 2, cy, { size: ts, weight: 900, fam: 'en', color: lin(c, 0, cy - ts / 2, 0, cy + ts / 2, ['#FFFFFF', '#C7CDD8']), a: kL, ls: ts * 0.12 * (1.6 - kL * 0.6), shadow: rgba(acc, 0.35), blur: ts * 0.3 })
        // 8 点环形加载
        const ly2 = cy + ts * 1.25
        const lr = ts * 0.34
        const step = Math.floor(m.T * 10)
        c.save()
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU - Math.PI / 2
          const age = ((step - i) % 8 + 8) % 8
          dot(c, w / 2 + Math.cos(a) * lr, ly2 + Math.sin(a) * lr, ts * 0.075 * (1 - age * 0.06), rgba('#FFFFFF', kL * (1 - age / 9)))
        }
        c.restore()
        const kS = m.k(tClr + 1.4, 0.6, E.out3)
        text(c, m.s('sub'), w / 2, ly2 + lr + ts * 0.6, { size: ts * 0.24, weight: 700, color: 'rgba(255,255,255,0.8)', a: kS, maxW: z.W, ls: ts * 0.02 })
      }
    }
  })
  // C-NEXT
]

export const TECH: MotionAssetDef[] = [...TECH_A, ...TECH_B, ...TECH_C]
