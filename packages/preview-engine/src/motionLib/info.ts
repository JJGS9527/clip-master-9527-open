/**
 * 元件 · 信息卡（inf-）：名词解释 / 关键数据 / 小贴士 / 注意事项 / 清单 / 参数表 / 地点 / 人物档案 / 价格 / 天气……
 * 口播时放在人物旁边补充信息的卡片：横屏默认靠左（side 可改），竖屏默认居中偏上；都可以用 ypos 改高度。
 * 每个是独立版式和质感；正文用 kit 的 para 自动折行，卡片高度按行数自适应。参数名避开外层通用控制。
 */
import type { MotionAssetDef } from '../motion'
import {
  E,
  HALO,
  P,
  arcText,
  card,
  clamp,
  countUp,
  dot,
  fillRR,
  fract,
  glass,
  glow,
  hash,
  icon,
  lerp,
  lin,
  lineCount,
  measure,
  mixColor,
  motion,
  numSuffix,
  onColor,
  paper,
  para,
  photo,
  pill,
  polyline,
  radial,
  rgba,
  ring,
  rr,
  setFont,
  shade,
  sheen,
  star,
  staticPattern,
  strokeRR,
  text,
  toNum,
  typed,
  wrap,
  zone,
  type Fam,
  type M
} from './kit'

const INK = '#14161C'

const ypos = (def = 0): ReturnType<typeof P.num> => P.num('ypos', '垂直位置（0 = 自动）', def, 0, 0.92, 0.01)
const side = (def = 'l'): ReturnType<typeof P.pick> =>
  P.pick('side', '位置', def, [
    ['l', '靠左'],
    ['c', '居中'],
    ['r', '靠右']
  ])

/** 卡片中心高度：默认横屏 0.5、竖屏 0.42 */
function IY(m: M, land = 0.5, port = 0.42): number {
  const v = m.n('ypos', 0)
  return m.h * (v > 0.05 ? clamp(v, 0.08, 0.92) : m.P ? port : land)
}

/** 卡片左边 x：竖屏一律居中；横屏按 side */
function IX(m: M, cw: number, def = 'l'): number {
  const z = zone(m)
  if (m.P) return z.cx - cw / 2
  const s = m.s('side', def)
  return s === 'c' ? z.cx - cw / 2 : s === 'r' ? z.R - cw : z.L
}

/** 卡片宽度：横屏占安全宽的 frac，竖屏 0.9，都不超过 cap 个 u */
const IW = (m: M, frac = 0.42, cap = 80): number => Math.min(zone(m).W * (m.P ? 0.9 : frac), m.u * cap)

const INFO_A: MotionAssetDef[] = [
  motion({
    id: 'inf-definition',
    name: '名词解释卡',
    cat: 'info',
    sec: 6,
    build: 2.2,
    note: '词典词条式的米白纸卡：左边一根强调色竖条，大号宋体词条一字字出现，旁边是斜体拼音和「名词」词性小标签，一根细线从左画到右，下面是释义正文逐行浮现，最后一行灰色斜体例句。知识口播解释概念、专业术语、网络热词、冷知识科普',
    params: [P.text('text', '词条', '复利'), P.text('pinyin', '拼音', 'fù lì'), P.text('pos', '词性', '名词'), P.text('body', '释义', '把每一期产生的利息加入本金，下一期连同利息一起再计息，俗称「利滚利」。时间越长，增长越像滚雪球。'), P.text('ex', '例句', '例：每年 10% 的复利，7 年左右翻一倍。'), P.accent('#C2410C'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const acc = m.col('accent', '#C2410C')
      const CW = IW(m, 0.42, 80)
      const fs = CW * 0.045
      const body = m.s('body')
      const ex = m.s('ex')
      const bodyO = { size: fs * 1.05, weight: 500, fam: 'serif' as const, maxW: CW - fs * 3.4 }
      const nb = lineCount(c, body, bodyO)
      const ne = ex ? lineCount(c, ex, { ...bodyO, size: fs * 0.9 }) : 0
      const CH = fs * 6.2 + nb * fs * 1.05 * 1.6 + (ne ? ne * fs * 0.9 * 1.5 + fs * 0.8 : 0) + fs * 1.4
      const x0 = IX(m, CW)
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.55, E.out4)
      if (ka <= 0) return
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate((1 - ka) * -u * 6, 0)
      paper(c, x0, y0, CW, CH, fs * 0.5, { tone: ['#FBF7EE', '#F1E9D8'], seed: 4 })
      fillRR(c, x0, y0, fs * 0.45, CH, [fs * 0.5, 0, 0, fs * 0.5], acc)
      const tx = x0 + fs * 1.7
      const term = m.s('text')
      const kt = m.k(0.3, 0.5, E.lin)
      const ts = fs * 2.3
      const tw = text(c, typed(term, kt), tx, y0 + fs * 2.4, { size: ts, weight: 900, fam: 'serif', color: INK, align: 'left', maxW: CW * 0.55 })
      const kp = m.k(0.7, 0.4, E.out3)
      const px = tx + Math.max(tw, measure(c, term, { size: ts, weight: 900, fam: 'serif' })) + fs * 0.8
      text(c, m.s('pinyin'), px, y0 + fs * 2.0, { size: fs * 1.15, weight: 500, fam: 'serif', italic: true, color: rgba(INK, 0.6), align: 'left', a: kp })
      if (m.s('pos')) pill(c, m.s('pos'), px, y0 + fs * 3.15, { size: fs * 0.78, bg: rgba(acc, 0.12), color: acc, weight: 800, padX: fs * 0.5, h: fs * 1.35, a: kp })
      const kl = m.k(0.8, 0.5, E.io2)
      fillRR(c, tx, y0 + fs * 4.4, (CW - fs * 3.4) * kl, Math.max(1, fs * 0.06), 0, rgba(INK, 0.3))
      const kb = m.k(1.0, 0.9, E.lin)
      const bh = para(c, body, tx, y0 + fs * 5.6, { ...bodyO, color: rgba(INK, 0.88), align: 'left', lh: 1.6, reveal: kb })
      if (ex) {
        const ke = m.k(1.7, 0.5, E.out3)
        para(c, ex, tx, y0 + fs * 5.6 + bh + fs * 0.5, { ...bodyO, size: fs * 0.9, italic: true, color: rgba(INK, 0.5), align: 'left', lh: 1.5, a: ke })
      }
      c.restore()
    }
  }),
  motion({
    id: 'inf-key-number',
    name: '关键数据卡',
    cat: 'info',
    sec: 5,
    build: 2.0,
    note: '深色玻璃数据卡：左上图标 + 指标名，一个超大渐变数字从 0 滚到目标值，旁边小号单位；数字下面一个绿色（或红色）「▲ 12.3% 同比」涨跌胶囊弹出，卡片底部一条迷你走势线从左画到右、终点亮一个发光点，最下方灰色小字标注数据来源。财经 / 商业口播、行业报告、成绩数据、实验结果',
    params: [
      P.text('label', '指标名', '年度营收增长'),
      P.text('value', '数值', '37.5'),
      P.text('unit', '单位', '%'),
      P.text('delta', '变化', '12.3% 同比'),
      P.pick('dir', '涨跌', 'up', [
        ['up', '上涨'],
        ['down', '下跌']
      ]),
      P.text('src', '来源', '数据来源：公司 2025 年报'),
      P.accent('#38BDF8'),
      side(),
      ypos()
    ],
    draw(m) {
      const { c, u, t } = m
      const acc = m.col('accent', '#38BDF8')
      const CW = IW(m, 0.36, 66)
      const CH = CW * 0.72
      const fs = CW * 0.05
      const x0 = IX(m, CW)
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      const up = m.s('dir', 'up') !== 'down'
      const dc = up ? '#22C55E' : '#EF4444'
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(0, (1 - ka) * u * 5)
      glass(c, x0, y0, CW, CH, fs * 0.9, { a: 0.86 })
      icon(c, 'chart-arrows-vertical', x0 + fs * 1.8, y0 + fs * 1.9, fs * 1.3, acc, { lw: 2 })
      text(c, m.s('label'), x0 + fs * 3.0, y0 + fs * 1.9, { size: fs * 0.95, weight: 700, fam: 'sans', color: rgba('#FFFFFF', 0.85), align: 'left', maxW: CW - fs * 4 })
      const kn = m.k(0.3, 1.3, E.out4)
      const vs = fs * 4.2
      const val = countUp(m.s('value'), kn)
      const vw = text(c, val, x0 + fs * 1.2, y0 + CH * 0.43, { size: vs, weight: 900, fam: 'num', color: lin(c, 0, y0 + CH * 0.43 - vs * 0.5, 0, y0 + CH * 0.43 + vs * 0.5, ['#FFFFFF', mixColor('#FFFFFF', acc, 0.55)]), align: 'left', maxW: CW * 0.7 })
      text(c, m.s('unit'), x0 + fs * 1.4 + vw, y0 + CH * 0.43 + vs * 0.18, { size: vs * 0.42, weight: 800, fam: 'num', color: acc, align: 'left' })
      const kd = m.k(1.2, 0.4, E.outBack)
      if (kd > 0 && m.s('delta')) {
        c.save()
        c.translate(x0 + fs * 1.2, y0 + CH * 0.65)
        c.scale(kd, kd)
        pill(c, `${up ? '▲' : '▼'} ${m.s('delta')}`, 0, 0, { size: fs * 0.98, bg: rgba(dc, 0.18), color: dc, weight: 800, padX: fs * 0.7, h: fs * 1.9, stroke: rgba(dc, 0.5) })
        c.restore()
      }
      // 迷你走势线
      const kl = m.k(0.6, 1.2, E.io2)
      const lx0 = x0 + CW * 0.55
      const lx1 = x0 + CW - fs * 1.2
      const ly = y0 + CH * 0.66
      const lh = CH * 0.16
      const pts: Array<[number, number]> = []
      for (let i = 0; i <= 12; i++) {
        const s = i / 12
        const trend = up ? s : 1 - s
        pts.push([lerp(lx0, lx1, s), ly + lh * 0.5 - (trend * 0.8 + Math.sin(i * 1.9) * 0.18) * lh])
      }
      if (kl > 0) {
        const tip = polyline(c, pts, kl, acc, Math.max(1.5, fs * 0.14), true)
        if (kl >= 1) {
          const pulse = 0.5 + 0.5 * Math.sin(t * 4)
          dot(c, tip[0], tip[1], fs * (0.5 + pulse * 0.4), rgba(acc, 0.25))
          dot(c, tip[0], tip[1], fs * 0.28, '#FFFFFF')
        }
      }
      fillRR(c, x0 + fs * 1.2, y0 + CH - fs * 2.2, CW - fs * 2.4, Math.max(1, u * 0.1), 0, rgba('#FFFFFF', 0.12))
      text(c, m.s('src'), x0 + fs * 1.2, y0 + CH - fs * 1.15, { size: fs * 0.76, weight: 500, fam: 'sans', color: rgba('#FFFFFF', 0.5), align: 'left', maxW: CW - fs * 2.4 })
      c.restore()
    }
  }),
  motion({
    id: 'inf-tip-bulb',
    name: '小贴士灯泡卡',
    cat: 'info',
    sec: 5,
    build: 1.8,
    note: '暖色暗玻璃卡，外圈一道强调色虚线框慢慢流动；左边圆底里的灯泡先暗着，「啪啪」闪两下后亮起，背后一团暖黄光晕一呼一吸，周围蹦出几颗小火花；右边「小贴士 TIP」标签和提示正文逐行出现。教程技巧、生活小妙招、学习方法、避坑提醒（轻量版）',
    params: [P.text('tag', '标签', '小贴士'), P.text('body', '内容', '先把手机调成灰度模式，刷短视频的欲望会明显下降，亲测一周有效。'), P.accent('#FFC53D'), side(), ypos()],
    draw(m) {
      const { c, u, T, t } = m
      const acc = m.col('accent', '#FFC53D')
      const CW = IW(m, 0.42, 80)
      const fs = CW * 0.045
      const body = m.s('body')
      const bO = { size: fs * 1.05, weight: 600, fam: 'sans' as const, maxW: CW - fs * 8.2 }
      const nb = lineCount(c, body, bO)
      const CH = Math.max(fs * 7.4, fs * 3.6 + nb * fs * 1.05 * 1.55 + fs * 1.4)
      const x0 = IX(m, CW)
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(0, (1 - ka) * u * 5)
      glass(c, x0, y0, CW, CH, fs * 1.1, { a: 0.86, tint: '#2A2210' })
      c.save()
      c.setLineDash([fs * 0.5, fs * 0.35])
      c.lineDashOffset = -t * fs * 1.2
      strokeRR(c, x0 + fs * 0.35, y0 + fs * 0.35, CW - fs * 0.7, CH - fs * 0.7, fs * 0.85, rgba(acc, 0.55), Math.max(1, fs * 0.08))
      c.restore()
      // 灯泡
      const bx = x0 + fs * 3.6
      const by = y0 + CH / 2
      const tOn = 0.55
      const flick = T < tOn ? 0 : T < tOn + 0.25 ? (Math.floor((T - tOn) * 16) % 2 ? 1 : 0.2) : 1
      const breath = 0.75 + 0.25 * Math.sin(t * 2.6)
      if (flick > 0.5) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        const g = c.createRadialGradient(bx, by, 0, bx, by, fs * 4.5)
        g.addColorStop(0, rgba(acc, 0.45 * breath))
        g.addColorStop(1, rgba(acc, 0))
        c.fillStyle = g
        c.fillRect(bx - fs * 4.5, by - fs * 4.5, fs * 9, fs * 9)
        c.restore()
      }
      dot(c, bx, by, fs * 2.2, flick > 0.5 ? rgba(acc, 0.22) : rgba('#FFFFFF', 0.08))
      icon(c, 'bulb', bx, by, fs * 2.7, flick > 0.5 ? acc : rgba('#FFFFFF', 0.45), { lw: 2.2 })
      if (T > tOn + 0.25) {
        for (let i = 0; i < 6; i++) {
          const a = -Math.PI / 2 + (i - 2.5) * 0.42
          const k = ((t * 0.7 + i * 0.17) % 1)
          const r0 = fs * (2.4 + k * 1.2)
          const r1 = r0 + fs * 0.5 * (1 - k)
          c.strokeStyle = rgba(acc, (1 - k) * 0.85)
          c.lineWidth = Math.max(1.5, fs * 0.14)
          c.lineCap = 'round'
          c.beginPath()
          c.moveTo(bx + Math.cos(a) * r0, by + Math.sin(a) * r0)
          c.lineTo(bx + Math.cos(a) * r1, by + Math.sin(a) * r1)
          c.stroke()
        }
      }
      // 标签 + 正文
      const tx = x0 + fs * 6.8
      const kt = m.k(0.35, 0.4, E.out3)
      const pw = pill(c, m.s('tag'), tx, y0 + fs * 2.0, { size: fs * 0.85, bg: acc, color: onColor(acc), weight: 900, padX: fs * 0.6, h: fs * 1.6, a: kt })
      text(c, 'TIP', tx + pw + fs * 0.5, y0 + fs * 2.0, { size: fs * 0.8, weight: 900, fam: 'en', ls: fs * 0.2, color: rgba(acc, 0.8), align: 'left', a: kt })
      para(c, body, tx, y0 + fs * 3.9, { ...bO, color: '#FFFFFF', align: 'left', lh: 1.55, reveal: m.k(0.6, 0.9, E.lin) })
      c.restore()
    }
  }),
  motion({
    id: 'inf-warning',
    name: '注意事项警示卡',
    cat: 'info',
    sec: 6,
    build: 2.2,
    note: '施工警示风：卡片顶部一条黄黑斜纹警示带在缓缓滚动，中间一个红色三角感叹号带着两圈脉冲光环，入场时整张卡「咣」地抖两下；下面是加粗标题「注意」和最多三条要点，每条前面一个红色感叹号圆点，依次滑入。避坑指南、安全提示、法律风险、操作禁忌、「千万别这样做」',
    params: [P.text('text', '标题', '这 3 件事千万别做'), P.text('list', '要点（| 分隔）', '空腹喝咖啡提神|熬夜后补觉超过 3 小时|运动完立刻洗冷水澡'), P.accent('#FACC15'), side(), ypos()],
    draw(m) {
      const { c, T, t } = m
      const acc = m.col('accent', '#FACC15')
      const CW = IW(m, 0.42, 80)
      const fs = CW * 0.045
      const items = m
        .s('list')
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 3)
      const band = fs * 1.6
      const rowH = fs * 2.5
      const CH = band + fs * 5.2 + items.length * rowH + fs * 0.8
      const x0 = IX(m, CW)
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.35, E.out3)
      if (ka <= 0) return
      const shake = T > 0.35 && T < 0.75 ? Math.sin(T * 70) * fs * 0.35 * (1 - (T - 0.35) / 0.4) : 0
      c.save()
      c.globalAlpha *= ka
      c.translate(shake, 0)
      card(c, x0, y0, CW, CH, fs * 0.6, '#16181D')
      // 警示带
      c.save()
      c.beginPath()
      c.rect(x0, y0, CW, band)
      c.clip()
      fillRR(c, x0, y0, CW, band + fs, [fs * 0.6, fs * 0.6, 0, 0], acc)
      c.fillStyle = INK
      const st = band
      const off = (t * fs * 2) % (st * 2)
      for (let sx = x0 - band * 2 + off; sx < x0 + CW + band; sx += st * 2) {
        c.beginPath()
        c.moveTo(sx, y0 + band)
        c.lineTo(sx + st, y0 + band)
        c.lineTo(sx + st + band, y0)
        c.lineTo(sx + band, y0)
        c.closePath()
        c.fill()
      }
      c.restore()
      // 三角 + 脉冲
      const ix = x0 + fs * 2.8
      const iy = y0 + band + fs * 2.6
      for (let i = 0; i < 2; i++) {
        const k = ((t * 0.9 + i * 0.5) % 1)
        c.strokeStyle = rgba('#EF4444', (1 - k) * 0.7)
        c.lineWidth = Math.max(1.5, fs * 0.12)
        c.beginPath()
        c.arc(ix, iy, fs * (1.3 + k * 1.3), 0, Math.PI * 2)
        c.stroke()
      }
      dot(c, ix, iy, fs * 1.35, rgba('#EF4444', 0.18))
      icon(c, 'alert-triangle', ix, iy, fs * 2.1, '#EF4444', { fill: true })
      text(c, '!', ix, iy + fs * 0.18, { size: fs * 1.1, weight: 900, fam: 'en', color: '#FFFFFF' })
      text(c, m.s('text'), x0 + fs * 5.2, iy, { size: fs * 1.4, weight: 900, fam: 'sans', color: '#FFFFFF', align: 'left', maxW: CW - fs * 6.2 })
      // 要点
      items.forEach((s, i) => {
        const ki = m.k(0.8 + i * 0.25, 0.45, E.out3)
        if (ki <= 0) return
        const ry = y0 + band + fs * 5.4 + i * rowH
        c.save()
        c.globalAlpha *= ki
        c.translate((1 - ki) * fs * 2, 0)
        fillRR(c, x0 + fs * 1.0, ry - rowH * 0.4, CW - fs * 2, rowH * 0.8, rowH * 0.2, rgba('#FFFFFF', 0.05))
        dot(c, x0 + fs * 2.0, ry, fs * 0.55, '#EF4444')
        text(c, '!', x0 + fs * 2.0, ry + fs * 0.04, { size: fs * 0.75, weight: 900, fam: 'en', color: '#FFFFFF' })
        text(c, s, x0 + fs * 3.2, ry, { size: fs * 1.05, weight: 700, fam: 'sans', color: rgba('#FFFFFF', 0.92), align: 'left', maxW: CW - fs * 4.4 })
        c.restore()
      })
      c.restore()
    }
  }),
  motion({
    id: 'inf-pros-cons',
    name: '优缺点对照卡',
    cat: 'info',
    sec: 6,
    build: 2.6,
    note: '一张白卡顶部写着评测对象，下面左右两栏：左栏绿色「优点」表头、每条前面一个绿色对勾圆；右栏红色「缺点」表头、每条前面一个红色叉圆；两栏的条目左右交替依次弹出，中间一根细分隔线从上往下画。产品测评、方案对比、利弊分析、「值不值得买」',
    params: [P.text('text', '标题', 'iPad 当电子书阅读器'), P.text('pros', '优点（| 分隔）', '屏幕大，看 PDF 舒服|笔记、批注很方便|一机多用'), P.text('cons', '缺点（| 分隔）', '长时间看伤眼|太重，躺着拿不住|容易分心刷视频'), P.accent('#22C55E'), P.color('bad', '缺点色', '#EF4444'), side('c'), ypos()],
    draw(m) {
      const { c, u } = m
      const good = m.col('accent', '#22C55E')
      const bad = m.col('bad', '#EF4444')
      const CW = IW(m, 0.56, 100)
      const fs = CW * 0.036
      const split = (s: string): string[] =>
        s
          .split('|')
          .map((v) => v.trim())
          .filter(Boolean)
          .slice(0, 5)
      const pros = split(m.s('pros'))
      const cons = split(m.s('cons'))
      const rows = Math.max(pros.length, cons.length, 1)
      const rowH = fs * 2.6
      const CH = fs * 7.4 + rows * rowH + fs * 0.6
      const x0 = IX(m, CW, 'c')
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(0, (1 - ka) * u * 5)
      card(c, x0, y0, CW, CH, fs * 0.9, '#FFFFFF')
      text(c, m.s('text'), x0 + CW / 2, y0 + fs * 1.9, { size: fs * 1.45, weight: 900, fam: 'sans', color: INK, maxW: CW - fs * 3 })
      const colW = (CW - fs * 3) / 2
      const hy = y0 + fs * 4.4
      for (const [i, lab, col, ic] of [
        [0, '优点', good, 'circle-check'],
        [1, '缺点', bad, 'circle-x']
      ] as Array<[number, string, string, string]>) {
        const cx0 = x0 + fs * 1.2 + i * (colW + fs * 0.6)
        const kh = m.k(0.3 + i * 0.1, 0.4, E.out3)
        fillRR(c, cx0, hy - fs * 1.1, colW * kh, fs * 2.2, fs * 0.5, rgba(col, 0.12))
        icon(c, ic, cx0 + fs * 1.2, hy, fs * 1.4, col, { fill: true, a: kh })
        text(c, lab, cx0 + fs * 2.3, hy, { size: fs * 1.1, weight: 900, fam: 'sans', color: shade(col, -0.15), align: 'left', a: kh })
      }
      const kd = m.k(0.5, 0.8, E.io2)
      fillRR(c, x0 + CW / 2 - 0.5, hy + fs * 1.5, 1, (rows * rowH + fs * 0.4) * kd, 0, rgba(INK, 0.12))
      for (let r = 0; r < rows; r++) {
        for (let i = 0; i < 2; i++) {
          const s = (i ? cons : pros)[r]
          if (!s) continue
          const col = i ? bad : good
          const ki = m.k(0.7 + (r * 2 + i) * 0.16, 0.4, E.outBack)
          if (ki <= 0) continue
          const cx0 = x0 + fs * 1.2 + i * (colW + fs * 0.6)
          const ry = hy + fs * 2.6 + r * rowH
          c.save()
          c.translate(cx0 + fs * 1.2, ry)
          c.scale(ki, ki)
          dot(c, 0, 0, fs * 0.6, col)
          if (i) {
            c.strokeStyle = '#FFFFFF'
            c.lineWidth = Math.max(1.5, fs * 0.16)
            c.lineCap = 'round'
            c.beginPath()
            c.moveTo(-fs * 0.22, -fs * 0.22)
            c.lineTo(fs * 0.22, fs * 0.22)
            c.moveTo(fs * 0.22, -fs * 0.22)
            c.lineTo(-fs * 0.22, fs * 0.22)
            c.stroke()
          } else icon(c, 'check', 0, 0, fs * 0.8, '#FFFFFF', { lw: 3.4 })
          c.restore()
          text(c, s, cx0 + fs * 2.3, ry, { size: fs * 1.0, weight: 600, fam: 'sans', color: rgba(INK, 0.85), align: 'left', maxW: colW - fs * 2.6, a: clamp(ki) })
        }
      }
      c.restore()
    }
  }),
  motion({
    id: 'inf-steps',
    name: '步骤进度卡',
    cat: 'info',
    sec: 7,
    build: 3.2,
    note: '竖向步骤清单：左边一串编号圆，圆与圆之间的竖线被强调色一段段灌满；当前步骤的编号圆亮起、外圈一道光环，完成的步骤变成对勾；每步右边是加粗步骤名和一行灰色说明，随进度依次浮现。教程流程、办事流程、操作指南、「三步搞定」类口播',
    params: [P.text('text', '标题', '三步做出完美溏心蛋'), P.text('list', '步骤（| 分隔，名称：说明）', '冷水下锅：鸡蛋提前回温，防止煮裂|沸腾计时 6 分 30 秒：中小火保持微沸|立刻冰水浸泡：3 分钟后剥壳更顺滑'), P.accent('#F97316'), side(), ypos()],
    draw(m) {
      const { c, u, T } = m
      const acc = m.col('accent', '#F97316')
      const CW = IW(m, 0.42, 80)
      const fs = CW * 0.045
      const items = m
        .s('list')
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 5)
      const n = Math.max(1, items.length)
      const rowH = fs * 3.6
      const CH = fs * 4.4 + n * rowH + fs * 0.6
      const x0 = IX(m, CW)
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate((1 - ka) * -u * 5, 0)
      glass(c, x0, y0, CW, CH, fs * 1, { a: 0.86 })
      text(c, m.s('text'), x0 + fs * 1.4, y0 + fs * 2.1, { size: fs * 1.3, weight: 900, fam: 'sans', color: '#FFFFFF', align: 'left', maxW: CW - fs * 2.8 })
      const cx = x0 + fs * 2.6
      const per = 0.7
      const t0 = 0.6
      const cur = clamp(Math.floor((T - t0) / per), -1, n)
      for (let i = 0; i < n; i++) {
        const ry = y0 + fs * 4.6 + i * rowH + fs * 0.6
        // 连接线
        if (i < n - 1) {
          fillRR(c, cx - fs * 0.09, ry + fs * 0.9, fs * 0.18, rowH - fs * 1.8, fs * 0.09, rgba('#FFFFFF', 0.14))
          const kl = clamp((T - t0 - i * per - per * 0.4) / (per * 0.6))
          if (kl > 0) fillRR(c, cx - fs * 0.09, ry + fs * 0.9, fs * 0.18, (rowH - fs * 1.8) * kl, fs * 0.09, acc)
        }
        const done = i < cur
        const now = i === cur
        const kv = clamp((T - t0 - i * per) / 0.3)
        if (now) {
          c.strokeStyle = rgba(acc, 0.35 + 0.25 * Math.sin(T * 6))
          c.lineWidth = fs * 0.25
          c.beginPath()
          c.arc(cx, ry, fs * 1.15, 0, Math.PI * 2)
          c.stroke()
        }
        dot(c, cx, ry, fs * 0.85, done || now ? acc : rgba('#FFFFFF', 0.14))
        if (done) icon(c, 'check', cx, ry, fs * 1.0, onColor(acc), { lw: 3.2 })
        else text(c, String(i + 1), cx, ry + fs * 0.04, { size: fs * 0.9, weight: 900, fam: 'num', color: now ? onColor(acc) : rgba('#FFFFFF', 0.7) })
        const s = items[i] ?? ''
        const ci = s.search(/[:：]/)
        const nm = ci > 0 ? s.slice(0, ci) : s
        const ds = ci > 0 ? s.slice(ci + 1) : ''
        const ta = 0.4 + 0.6 * clamp(kv)
        text(c, nm, cx + fs * 1.7, ry - (ds ? fs * 0.45 : 0), { size: fs * 1.05, weight: 800, fam: 'sans', color: '#FFFFFF', align: 'left', a: ta, maxW: CW - fs * 5.2 })
        if (ds) text(c, ds, cx + fs * 1.7, ry + fs * 0.95, { size: fs * 0.9, weight: 500, fam: 'sans', color: rgba('#FFFFFF', 0.66), align: 'left', a: ta, maxW: CW - fs * 5.2 })
      }
      c.restore()
    }
  }),
  motion({
    id: 'inf-checklist',
    name: '手写清单打勾',
    cat: 'info',
    sec: 6,
    build: 3.0,
    note: '一张横线笔记纸（左侧红色页边线、顶部撕页齿孔），手写体标题；每一项前面是手画的方框，随着节奏一个个被钢笔打上勾，同时这一项的文字被一道手绘线划掉、颜色变淡。出行前检查清单、购物清单、今日待办、备考清单、开箱核对',
    params: [P.text('text', '标题', '出发前检查清单'), P.text('list', '清单（| 分隔）', '身份证、护照|充电宝 + 数据线|常用药|换洗衣物 3 套|酒店订单截图'), P.num('done', '划掉几项', 4, 0, 8, 1, '项'), P.accent('#1D4ED8'), side(), ypos()],
    draw(m) {
      const { c, u, T } = m
      const ink = m.col('accent', '#1D4ED8')
      const CW = IW(m, 0.36, 68)
      const fs = CW * 0.05
      const items = m
        .s('list')
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 8)
      const n = Math.max(1, items.length)
      const rowH = fs * 2.3
      const CH = fs * 4.8 + n * rowH + fs * 1.2
      const x0 = IX(m, CW)
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(x0 + CW / 2, y0 + CH / 2)
      c.rotate(-0.015 + (1 - ka) * -0.06)
      c.translate(-(x0 + CW / 2), -(y0 + CH / 2))
      paper(c, x0, y0, CW, CH, fs * 0.25, { tone: ['#FFFFFF', '#F5F3EC'], seed: 8 })
      // 横线 + 页边线 + 齿孔
      for (let i = 0; i < n + 1; i++) fillRR(c, x0 + fs * 0.6, y0 + fs * 4.2 + i * rowH + rowH * 0.5, CW - fs * 1.2, Math.max(1, u * 0.08), 0, 'rgba(96,140,210,0.28)')
      fillRR(c, x0 + fs * 2.6, y0, Math.max(1, u * 0.12), CH, 0, 'rgba(220,60,60,0.45)')
      for (let i = 0; i < 14; i++) dot(c, x0 + (CW * (i + 0.5)) / 14, y0 + fs * 0.55, fs * 0.22, 'rgba(0,0,0,0.12)')
      text(c, m.s('text'), x0 + fs * 3.4, y0 + fs * 2.6, { size: fs * 1.45, weight: 700, fam: 'hand', color: INK, align: 'left', maxW: CW - fs * 4.4 })
      const nd = clamp(Math.round(m.n('done', 4)), 0, n)
      const per = 0.42
      const t0 = 0.8
      items.forEach((s, i) => {
        const ry = y0 + fs * 4.2 + i * rowH
        const bx = x0 + fs * 3.4
        const bs = fs * 1.1
        // 手画方框（略歪）
        c.strokeStyle = rgba(INK, 0.75)
        c.lineWidth = Math.max(1.2, fs * 0.09)
        c.lineJoin = 'round'
        c.beginPath()
        c.moveTo(bx, ry - bs / 2 + 1)
        c.lineTo(bx + bs, ry - bs / 2)
        c.lineTo(bx + bs + 1, ry + bs / 2)
        c.lineTo(bx - 1, ry + bs / 2 + 1)
        c.closePath()
        c.stroke()
        const kc = i < nd ? clamp((T - t0 - i * per) / 0.22) : 0
        const tx = bx + bs + fs * 0.8
        const tw = text(c, s, tx, ry, { size: fs * 1.1, weight: 700, fam: 'hand', color: kc >= 1 ? rgba(INK, 0.4) : INK, align: 'left', maxW: CW - fs * 6.6 })
        if (kc > 0) {
          polyline(c, [[bx + bs * 0.15, ry], [bx + bs * 0.45, ry + bs * 0.35], [bx + bs * 1.15, ry - bs * 0.75]], kc, ink, Math.max(2, fs * 0.16))
          const ks = clamp((T - t0 - i * per - 0.18) / 0.25)
          if (ks > 0) polyline(c, [[tx - fs * 0.2, ry + fs * 0.05], [tx + tw * 0.5, ry - fs * 0.08], [tx + tw + fs * 0.2, ry + fs * 0.02]], ks, rgba(ink, 0.85), Math.max(1.5, fs * 0.12), true)
        }
      })
      c.restore()
    }
  }),
  motion({
    id: 'inf-spec-sheet',
    name: '参数配置表',
    cat: 'info',
    sec: 6,
    build: 2.4,
    note: '数码评测式的参数表：深色卡顶部是产品名 + 「参数」小标，下面一行行「项目 ······ 数值」，左边灰字、右边白色粗体、中间点状引导线，一行接一行从右滑入；指定的重点行有强调色底条和左侧色块，数值也换成强调色。手机 / 电脑 / 相机测评、车型配置、产品发布会、规格对比',
    params: [P.text('text', '产品名', 'Phone 17 Pro'), P.text('list', '参数（| 分隔，项目：数值）', '处理器：A19 Pro|屏幕：6.3 英寸 120Hz|主摄：4800 万像素|电池：4685 mAh|重量：199 g'), P.num('hl', '重点行', 3, 0, 8, 1), P.accent('#A3E635'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const acc = m.col('accent', '#A3E635')
      const CW = IW(m, 0.38, 72)
      const fs = CW * 0.045
      const rows = m
        .s('list')
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 8)
      const n = Math.max(1, rows.length)
      const rowH = fs * 2.5
      const CH = fs * 4.6 + n * rowH + fs * 1
      const x0 = IX(m, CW)
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      const hl = Math.round(m.n('hl', 3)) - 1
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(0, (1 - ka) * u * 5)
      card(c, x0, y0, CW, CH, fs * 0.7, lin(c, 0, y0, 0, y0 + CH, ['#1C1F26', '#101216']))
      text(c, m.s('text'), x0 + fs * 1.3, y0 + fs * 2.1, { size: fs * 1.45, weight: 900, fam: 'en', color: '#FFFFFF', align: 'left', maxW: CW * 0.68 })
      pill(c, '参数', x0 + CW - fs * 1.3, y0 + fs * 2.1, { size: fs * 0.75, bg: acc, color: onColor(acc), weight: 900, padX: fs * 0.55, h: fs * 1.45, align: 'right' })
      fillRR(c, x0 + fs * 1.3, y0 + fs * 3.7, CW - fs * 2.6, Math.max(1, u * 0.12), 0, rgba('#FFFFFF', 0.15))
      rows.forEach((s, i) => {
        const ki = m.k(0.45 + i * 0.14, 0.45, E.out4)
        if (ki <= 0) return
        const ry = y0 + fs * 4.4 + i * rowH + rowH / 2
        const ci = s.search(/[:：]/)
        const k1 = ci > 0 ? s.slice(0, ci) : s
        const v1 = ci > 0 ? s.slice(ci + 1) : ''
        const isH = i === hl
        c.save()
        c.globalAlpha *= ki
        c.translate((1 - ki) * fs * 4, 0)
        if (isH) {
          fillRR(c, x0 + fs * 0.7, ry - rowH * 0.42, CW - fs * 1.4, rowH * 0.84, rowH * 0.2, rgba(acc, 0.14))
          fillRR(c, x0 + fs * 0.7, ry - rowH * 0.42, fs * 0.25, rowH * 0.84, fs * 0.12, acc)
        }
        const kw = text(c, k1, x0 + fs * 1.4, ry, { size: fs * 0.95, weight: 500, fam: 'sans', color: rgba('#FFFFFF', 0.6), align: 'left' })
        const vw = text(c, v1, x0 + CW - fs * 1.4, ry, { size: fs * 1.0, weight: 800, fam: 'sans', color: isH ? acc : '#FFFFFF', align: 'right', maxW: CW * 0.55 })
        const lx0 = x0 + fs * 1.4 + kw + fs * 0.5
        const lx1 = x0 + CW - fs * 1.4 - vw - fs * 0.5
        c.fillStyle = rgba('#FFFFFF', 0.22)
        for (let dx = lx0; dx < lx1; dx += fs * 0.45) c.fillRect(dx, ry + fs * 0.3, Math.max(1, fs * 0.1), Math.max(1, fs * 0.1))
        c.restore()
      })
      c.restore()
    }
  }),
  motion({
    id: 'inf-location-card',
    name: '地点信息卡',
    cat: 'info',
    sec: 6,
    build: 2.4,
    note: '探店 / 打卡地点卡：上半部分是一块浅色示意小地图（街区色块、一条弯弯的河、绿地），一条虚线路线从角落画向目的地，红色定位针从天上掉下来弹一下、底下一圈圈波纹；下半部分是店名、带图标的地址 / 营业时间 / 人均三行，以及五星评分。探店 vlog、旅行攻略、餐厅推荐、景点介绍',
    params: [P.text('text', '店名', '山野咖啡 · 西湖店'), P.text('addr', '地址', '西湖区北山街 32 号'), P.text('hours', '营业时间', '09:00 - 21:00'), P.text('price', '人均', '人均 ¥48'), P.text('score', '评分', '4.7'), P.accent('#EF4444'), side(), ypos()],
    draw(m) {
      const { c, u, T, t } = m
      const acc = m.col('accent', '#EF4444')
      const CW = IW(m, 0.34, 64)
      const fs = CW * 0.05
      const mh = CW * 0.46
      const CH = mh + fs * 11.6
      const x0 = IX(m, CW)
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(0, (1 - ka) * u * 5)
      card(c, x0, y0, CW, CH, fs * 0.9, '#FFFFFF')
      // 小地图
      c.save()
      c.beginPath()
      c.rect(x0, y0, CW, mh)
      c.clip()
      fillRR(c, x0, y0, CW, mh + fs, [fs * 0.9, fs * 0.9, 0, 0], '#EEF1F4')
      const g = CW / 8
      for (let i = 0; i < 9; i++)
        for (let j = 0; j < 5; j++) {
          const bx = x0 + i * g + ((j % 2) * g) / 3 - g * 0.3
          const by = y0 + j * g * 0.9 - g * 0.2
          const col = (i * 7 + j * 3) % 11 === 0 ? '#CDE8C8' : (i + j) % 3 === 0 ? '#E1E5EA' : '#E7EAEE'
          fillRR(c, bx + g * 0.12, by + g * 0.12, g * 0.76, g * 0.66, g * 0.08, col)
        }
      c.strokeStyle = '#B9D7F2'
      c.lineWidth = g * 0.35
      c.lineCap = 'round'
      c.beginPath()
      c.moveTo(x0 - g, y0 + mh * 0.8)
      c.bezierCurveTo(x0 + CW * 0.3, y0 + mh * 0.55, x0 + CW * 0.55, y0 + mh * 1.0, x0 + CW + g, y0 + mh * 0.65)
      c.stroke()
      const px = x0 + CW * 0.66
      const py = y0 + mh * 0.5
      const pts: Array<[number, number]> = []
      for (let i = 0; i <= 20; i++) {
        const s = i / 20
        pts.push([lerp(x0 + CW * 0.1, px, s), lerp(y0 + mh * 0.92, py, s) - Math.sin(s * Math.PI) * mh * 0.12])
      }
      const kr = m.k(0.4, 0.9, E.io2)
      if (kr > 0) {
        c.save()
        c.setLineDash([fs * 0.4, fs * 0.3])
        polyline(c, pts, kr, '#3B82F6', Math.max(2, fs * 0.2))
        c.restore()
        dot(c, pts[0][0], pts[0][1], fs * 0.4, '#3B82F6')
        dot(c, pts[0][0], pts[0][1], fs * 0.18, '#FFFFFF')
      }
      // 定位针
      const tD = 1.1
      if (T > tD - 0.35) {
        const kd = clamp((T - tD + 0.35) / 0.35)
        const bounce = T > tD ? Math.abs(Math.sin((T - tD) * 10)) * Math.exp(-(T - tD) * 5) * fs * 1.2 : 0
        const yy = lerp(y0 - fs * 3, py, E.in2(kd)) - bounce
        if (T > tD) {
          for (let i = 0; i < 2; i++) {
            const k = ((t - tD) * 0.8 + i * 0.5) % 1
            c.strokeStyle = rgba(acc, (1 - k) * 0.6)
            c.lineWidth = Math.max(1.5, fs * 0.12)
            c.beginPath()
            c.ellipse(px, py, fs * (0.6 + k * 2), fs * (0.25 + k * 0.8), 0, 0, Math.PI * 2)
            c.stroke()
          }
        }
        c.fillStyle = 'rgba(0,0,0,0.18)'
        c.beginPath()
        c.ellipse(px, py, fs * 0.6, fs * 0.22, 0, 0, Math.PI * 2)
        c.fill()
        icon(c, 'map-pin', px, yy - fs * 1.1, fs * 2.6, acc, { fill: true })
      }
      c.restore()
      // 信息
      const kt = m.k(0.5, 0.5, E.out3)
      const ix = x0 + fs * 1.3
      let iy = y0 + mh + fs * 1.7
      text(c, m.s('text'), ix, iy, { size: fs * 1.35, weight: 900, fam: 'sans', color: INK, align: 'left', a: kt, maxW: CW - fs * 2.6 })
      iy += fs * 1.9
      const sc = clamp(Number(m.s('score', '4.7')) || 0, 0, 5)
      for (let i = 0; i < 5; i++) icon(c, 'star', ix + fs * 0.5 + i * fs * 1.1, iy, fs * 1.0, i < Math.round(sc) ? '#F59E0B' : rgba(INK, 0.15), { fill: true, a: kt })
      text(c, sc.toFixed(1), ix + fs * 5.8, iy, { size: fs * 1.15, weight: 900, fam: 'num', color: '#F59E0B', align: 'left', a: kt })
      iy += fs * 1.0
      fillRR(c, ix, iy, CW - fs * 2.6, Math.max(1, u * 0.08), 0, rgba(INK, 0.1))
      const rowsI: Array<[string, string]> = [
        ['map-pin', m.s('addr')],
        ['clock', m.s('hours')],
        ['coin', m.s('price')]
      ]
      rowsI.forEach(([ic, s], i) => {
        const kk = m.k(0.8 + i * 0.15, 0.4, E.out3)
        const ry = iy + fs * 1.6 + i * fs * 2.1
        icon(c, ic, ix + fs * 0.6, ry, fs * 1.1, rgba(INK, 0.55), { lw: 2, a: kk })
        text(c, s, ix + fs * 1.7, ry, { size: fs * 0.95, weight: 600, fam: 'sans', color: rgba(INK, 0.8), align: 'left', a: kk, maxW: CW - fs * 4.4 })
      })
      c.restore()
    }
  }),
  motion({
    id: 'inf-person-profile',
    name: '人物档案卡',
    cat: 'info',
    sec: 6.5,
    build: 2.6,
    note: '博物馆说明牌式的深色人物档案：左上角「PROFILE · 人物档案 No.07」，左边一张带金色细框的人像（可换图，没图时是剪影），右边大号宋体姓名 + 英文名，一根金线展开，下面「生卒 / 身份 / 代表作」三栏字段依次出现，底部几枚标签。历史人物、名人故事、科学家介绍、人物传记类口播',
    params: [P.text('text', '姓名', '苏轼'), P.text('en', '英文 / 字号', 'Su Shi · 字子瞻'), P.text('f1', '生卒', '1037 — 1101'), P.text('f2', '身份', '文学家 · 书画家 · 美食家'), P.text('f3', '代表作', '《赤壁赋》《水调歌头》'), P.text('tags', '标签（| 分隔）', '唐宋八大家|东坡肉|乐天派'), P.image('photo', '人像'), P.accent('#D4AF6A'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const gold = m.col('accent', '#D4AF6A')
      const CW = IW(m, 0.5, 92)
      const CH = CW * 0.62
      const fs = CW * 0.034
      const x0 = IX(m, CW)
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.6, E.out4)
      if (ka <= 0) return
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(0, (1 - ka) * u * 5)
      card(c, x0, y0, CW, CH, fs * 0.5, lin(c, x0, y0, x0 + CW, y0 + CH, ['#1F242C', '#12151A']))
      strokeRR(c, x0 + fs * 0.6, y0 + fs * 0.6, CW - fs * 1.2, CH - fs * 1.2, fs * 0.3, rgba(gold, 0.35), 1)
      text(c, 'PROFILE · 人物档案', x0 + fs * 1.6, y0 + fs * 1.9, { size: fs * 0.8, weight: 700, fam: 'serif', ls: fs * 0.18, color: gold, align: 'left' })
      text(c, 'No.07', x0 + CW - fs * 1.6, y0 + fs * 1.9, { size: fs * 0.8, weight: 700, fam: 'mono', color: rgba(gold, 0.7), align: 'right' })
      // 人像
      const pw = CW * 0.3
      const ph = CH - fs * 5.2
      const px = x0 + fs * 1.6
      const py = y0 + fs * 3.4
      const kp = m.k(0.3, 0.6, E.out3)
      c.save()
      c.globalAlpha *= kp
      const src = m.s('photo')
      if (src) photo(c, src, px, py, pw, ph, 2, 7)
      else {
        // 没图：深色渐变底 + 人像剪影
        fillRR(c, px, py, pw, ph, 2, lin(c, 0, py, 0, py + ph, ['#3A4150', '#1E232C']))
        icon(c, 'user', px + pw / 2, py + ph * 0.55, pw * 0.75, rgba('#FFFFFF', 0.18), { fill: true })
      }
      strokeRR(c, px - fs * 0.3, py - fs * 0.3, pw + fs * 0.6, ph + fs * 0.6, 2, rgba(gold, 0.85), Math.max(1, fs * 0.08))
      c.restore()
      // 姓名
      const tx = px + pw + fs * 1.8
      const tw = x0 + CW - fs * 1.6 - tx
      const kn = m.k(0.5, 0.6, E.out3)
      text(c, m.s('text'), tx, py + fs * 1.5, { size: fs * 2.6, weight: 900, fam: 'serif', color: '#FFFFFF', align: 'left', a: kn, maxW: tw })
      text(c, m.s('en'), tx, py + fs * 3.4, { size: fs * 0.9, weight: 500, fam: 'serif', italic: true, color: rgba('#FFFFFF', 0.6), align: 'left', a: kn, maxW: tw })
      const kl = m.k(0.8, 0.6, E.io2)
      fillRR(c, tx, py + fs * 4.4, tw * kl, Math.max(1, fs * 0.07), 0, gold)
      const fields: Array<[string, string]> = [
        ['生卒', m.s('f1')],
        ['身份', m.s('f2')],
        ['代表作', m.s('f3')]
      ]
      fields.forEach(([k, v], i) => {
        const kf = m.k(1.0 + i * 0.18, 0.45, E.out3)
        const ry = py + fs * 5.9 + i * fs * 2.15
        text(c, k, tx, ry, { size: fs * 0.92, weight: 700, fam: 'sans', ls: fs * 0.12, color: rgba(gold, 0.9), align: 'left', a: kf })
        text(c, v, tx + fs * 3.9, ry, { size: fs * 1.12, weight: 600, fam: 'sans', color: '#FFFFFF', align: 'left', a: kf, maxW: tw - fs * 3.9 })
      })
      const tags = m
        .s('tags')
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 4)
      let cx = tx
      tags.forEach((s, i) => {
        const kk = m.k(1.6 + i * 0.12, 0.35, E.outBack)
        if (kk <= 0) return
        const w2 = measure(c, s, { size: fs * 0.88, weight: 700, fam: 'sans' }) + fs * 1.4
        if (cx + w2 > x0 + CW - fs * 1.6) return
        c.save()
        c.translate(cx + w2 / 2, py + ph - fs * 0.6)
        c.scale(kk, kk)
        pill(c, s, 0, 0, { size: fs * 0.88, bg: rgba(gold, 0.14), color: gold, weight: 700, padX: fs * 0.7, h: fs * 1.75, stroke: rgba(gold, 0.45), align: 'center' })
        c.restore()
        cx += w2 + fs * 0.5
      })
      c.restore()
    }
  })
  // A-NEXT
]

/** 折行后最后一行的宽度和总行数（给打字光标定位） */
function lastLine(c: CanvasRenderingContext2D, s: string, o: { size: number; weight: number; fam: Fam; maxW: number }): { w: number; n: number } {
  if (!s) return { w: 0, n: 1 }
  setFont(c, o.size, o.weight, o.fam)
  const ls = wrap(c, s, o.maxW)
  return { w: c.measureText(ls[ls.length - 1] ?? '').width, n: Math.max(1, ls.length) }
}

/** 天气图形：sun / cloud / rain / snow，R 是整体半径 */
function wxGlyph(c: CanvasRenderingContext2D, kind: string, x: number, y: number, R: number, t: number): void {
  const cloud = (cx: number, cy: number, s: number, col: string): void => {
    c.fillStyle = col
    c.beginPath()
    c.arc(cx - s * 0.55, cy + s * 0.1, s * 0.42, 0, Math.PI * 2)
    c.arc(cx - s * 0.05, cy - s * 0.22, s * 0.58, 0, Math.PI * 2)
    c.arc(cx + s * 0.55, cy + s * 0.05, s * 0.46, 0, Math.PI * 2)
    c.fill()
    fillRR(c, cx - s * 0.97, cy + s * 0.05, s * 1.98, s * 0.47, s * 0.235, col)
  }
  if (kind === 'sun' || kind === 'cloud') {
    const sx = kind === 'sun' ? x : x - R * 0.32
    const sy = kind === 'sun' ? y : y - R * 0.3
    const sr = kind === 'sun' ? R * 0.42 : R * 0.34
    glow(c, sx, sy, sr * 2.6, '#FFC53D', 0.5)
    c.save()
    c.translate(sx, sy)
    c.rotate(t * 0.5)
    c.strokeStyle = '#FFC53D'
    c.lineWidth = Math.max(2, sr * 0.16)
    c.lineCap = 'round'
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      const r0 = sr * 1.3
      const r1 = sr * (1.6 + 0.12 * Math.sin(t * 3 + i))
      c.beginPath()
      c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0)
      c.lineTo(Math.cos(a) * r1, Math.sin(a) * r1)
      c.stroke()
    }
    c.restore()
    dot(c, sx, sy, sr, radial(c, sx - sr * 0.3, sy - sr * 0.3, 0, sr * 1.2, ['#FFE7A0', '#FFB020']))
    if (kind === 'cloud') cloud(x + R * 0.15 + Math.sin(t * 0.8) * R * 0.06, y + R * 0.2, R * 0.6, '#F3F6FA')
    return
  }
  // 雨 / 雪：云 + 落下的雨丝或雪点（按时间循环，确定性）
  for (let i = 0; i < 7; i++) {
    const k = fract(t * (kind === 'rain' ? 1.3 : 0.45) + hash(i, 3))
    const px = x - R * 0.6 + (i / 6) * R * 1.2 + (kind === 'snow' ? Math.sin(t * 2 + i) * R * 0.06 : -k * R * 0.12)
    const py = y + R * 0.25 + k * R * 0.8
    const a = Math.sin(k * Math.PI)
    if (kind === 'rain') {
      c.strokeStyle = rgba('#7CC4FF', a)
      c.lineWidth = Math.max(1.5, R * 0.06)
      c.lineCap = 'round'
      c.beginPath()
      c.moveTo(px, py)
      c.lineTo(px - R * 0.06, py + R * 0.2)
      c.stroke()
    } else dot(c, px, py, R * 0.07, rgba('#FFFFFF', a))
  }
  cloud(x, y - R * 0.1, R * 0.62, kind === 'rain' ? '#C9D3DE' : '#EEF2F7')
}

const INFO_B: MotionAssetDef[] = [
  motion({
    id: 'inf-price-tag',
    name: '吊牌价格卡',
    cat: 'info',
    sec: 5.5,
    build: 2.4,
    note: '一张米色硬纸吊牌从上方垂下来，挂绳 + 金属扣眼，落下后像真的吊牌一样左右晃几下慢慢停住、之后轻轻摆；牌面上商品名、灰色「原价 ¥299」被一道红线划掉，大号现价从原价一路往下滚到折后价，右上角一枚锯齿爆炸贴「-40%」弹出并慢慢转。好物推荐、带货口播、折扣信息、价格对比',
    params: [P.text('text', '商品名', '降噪蓝牙耳机'), P.text('was', '原价', '¥299'), P.text('now', '现价', '¥179'), P.text('off', '爆炸贴', '-40%'), P.text('sub', '小字', '限时 3 天 · 包邮'), P.accent('#E11D48'), side(), ypos()],
    draw(m) {
      const { c, u, T, t } = m
      const acc = m.col('accent', '#E11D48')
      const z = zone(m)
      const TW = Math.min(m.P ? z.W * 0.58 : z.W * 0.27, u * 54)
      const TH = TW * 1.22
      const fs = TW * 0.07
      const x0 = IX(m, TW)
      const cx = x0 + TW / 2
      const y0 = IY(m, 0.52, 0.42) - TH / 2
      const pivY = y0 - TW * 0.32
      const ka = m.k(0, 0.6, E.out3)
      if (ka <= 0) return
      const sw = T > 0.4 ? 0.22 * Math.exp(-(T - 0.4) * 2.2) * Math.cos((T - 0.4) * 6) : 0.22
      const rot = sw + Math.sin(t * 1.3) * 0.018
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(cx, pivY - (1 - ka) * u * 12)
      c.rotate(rot)
      c.translate(-cx, -pivY)
      const cut = TW * 0.2
      const hy = y0 + cut * 0.75
      // 挂绳
      c.strokeStyle = '#8A6A44'
      c.lineWidth = Math.max(1.5, fs * 0.12)
      c.beginPath()
      c.moveTo(cx - fs * 0.15, pivY)
      c.quadraticCurveTo(cx - fs * 0.9, (pivY + hy) / 2, cx, hy)
      c.moveTo(cx + fs * 0.15, pivY)
      c.quadraticCurveTo(cx + fs * 0.9, (pivY + hy) / 2, cx, hy)
      c.stroke()
      // 吊牌外形
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = fs * 1.4
      c.shadowOffsetY = fs * 0.4
      c.beginPath()
      c.moveTo(x0 + cut, y0)
      c.lineTo(x0 + TW - cut, y0)
      c.lineTo(x0 + TW, y0 + cut)
      c.lineTo(x0 + TW, y0 + TH - fs * 0.5)
      c.quadraticCurveTo(x0 + TW, y0 + TH, x0 + TW - fs * 0.5, y0 + TH)
      c.lineTo(x0 + fs * 0.5, y0 + TH)
      c.quadraticCurveTo(x0, y0 + TH, x0, y0 + TH - fs * 0.5)
      c.lineTo(x0, y0 + cut)
      c.closePath()
      c.fillStyle = lin(c, x0, y0, x0 + TW, y0 + TH, ['#FBF3E4', '#EBDCC0'])
      c.fill()
      c.restore()
      strokeRR(c, x0 + fs * 0.5, y0 + cut + fs * 0.6, TW - fs, TH - cut - fs * 1.1, fs * 0.3, rgba('#8A6A44', 0.3), 1)
      // 扣眼
      dot(c, cx, hy, fs * 0.75, '#C9A86A')
      dot(c, cx, hy, fs * 0.5, '#2A2018')
      // 文案
      const kt = m.k(0.5, 0.5, E.out3)
      text(c, m.s('text'), cx, y0 + TH * 0.33, { size: fs * 1.25, weight: 900, fam: 'sans', color: INK, a: kt, maxW: TW - fs * 2 })
      const was = m.s('was')
      const ww = text(c, `原价 ${was}`, cx, y0 + TH * 0.46, { size: fs * 0.95, weight: 600, fam: 'sans', color: rgba(INK, 0.5), a: kt })
      const kx = m.k(0.9, 0.35, E.io2)
      if (kx > 0) fillRR(c, cx - ww / 2 - fs * 0.2, y0 + TH * 0.46, (ww + fs * 0.4) * kx, Math.max(2, fs * 0.13), 0, acc)
      const ns = numSuffix(m.s('now'))
      const wv = toNum(was, 0)
      const nv = toNum(m.s('now'), 0)
      const kn = m.k(1.0, 1.0, E.out3)
      const cur = `${ns.prefix}${lerp(wv || nv, nv, kn).toFixed(ns.dec)}${ns.suffix}`
      text(c, cur, cx, y0 + TH * 0.66, { size: fs * 3.4, weight: 900, fam: 'num', color: acc, a: kt, maxW: TW - fs * 1.6 })
      const kb = m.k(1.6, 0.4, E.out3)
      fillRR(c, x0 + fs * 1.5, y0 + TH * 0.79, TW - fs * 3, 1, 0, rgba(INK, 0.18))
      text(c, m.s('sub'), cx, y0 + TH * 0.87, { size: fs * 0.9, weight: 700, fam: 'sans', color: rgba(INK, 0.7), a: kb, maxW: TW - fs * 2 })
      // 爆炸贴
      const ks = m.k(1.3, 0.5, E.outBack)
      if (ks > 0 && m.s('off')) {
        const bx = x0 + TW - fs * 0.6
        const by = y0 + TH * 0.16
        const R = fs * 2.5
        c.save()
        c.translate(bx, by)
        c.scale(ks, ks)
        c.save()
        c.rotate(t * 0.4)
        star(c, 0, 0, R, R * 0.8, 16)
        c.fillStyle = acc
        c.fill()
        c.restore()
        c.rotate(-0.2)
        text(c, m.s('off'), 0, fs * 0.05, { size: fs * 1.15, weight: 900, fam: 'num', color: '#FFFFFF', maxW: R * 1.5 })
        c.restore()
      }
      c.restore()
    }
  }),
  motion({
    id: 'inf-weather',
    name: '天气预报卡',
    cat: 'info',
    sec: 6,
    build: 2.6,
    note: '天气 App 式的毛玻璃卡：左边一个会动的天气图形（晴天太阳光芒慢慢转、多云的云朵飘、下雨的雨丝落下、下雪的雪点飘落），右边城市名、超大温度数字滚动出来和天气描述、最高 / 最低温；底部一排未来几天预报，每天一个小图标 + 温度依次弹出。旅行 vlog、出行提醒、穿搭建议、户外活动口播',
    params: [
      P.text('text', '城市', '杭州 · 西湖区'),
      P.text('temp', '温度', '26'),
      P.pick('wx', '天气', 'cloud', [
        ['sun', '晴'],
        ['cloud', '多云'],
        ['rain', '雨'],
        ['snow', '雪']
      ]),
      P.text('desc', '描述', '多云转晴 · 体感 28°'),
      P.text('hl', '高低温', '最高 29° / 最低 19°'),
      P.text('days', '预报（| 分隔，日:天气:温度）', '周日:晴:29|周一:多云:25|周二:雨:21|周三:晴:27'),
      P.accent('#60A5FA'),
      side(),
      ypos()
    ],
    draw(m) {
      const { c, u, t } = m
      const acc = m.col('accent', '#60A5FA')
      const CW = IW(m, 0.38, 72)
      const fs = CW * 0.045
      const days = m
        .s('days')
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 5)
      const CH = fs * (days.length ? 17.8 : 10.4)
      const x0 = IX(m, CW)
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(0, (1 - ka) * u * 5)
      glass(c, x0, y0, CW, CH, fs * 1.2, { a: 0.8, tint: mixColor('#0B1220', acc, 0.22) })
      const wx = m.s('wx', 'cloud')
      const kg = m.k(0.2, 0.6, E.outBack)
      if (kg > 0) {
        c.save()
        c.translate(x0 + fs * 5, y0 + fs * 5.2)
        c.scale(kg, kg)
        wxGlyph(c, wx, 0, 0, fs * 3.6, t)
        c.restore()
      }
      const tx = x0 + fs * 10
      const kt = m.k(0.35, 0.5, E.out3)
      icon(c, 'map-pin', tx + fs * 0.45, y0 + fs * 2.1, fs * 0.95, acc, { fill: true, a: kt })
      text(c, m.s('text'), tx + fs * 1.2, y0 + fs * 2.1, { size: fs * 1.0, weight: 700, fam: 'sans', color: rgba('#FFFFFF', 0.85), align: 'left', a: kt, maxW: CW - fs * 12 })
      const kn = m.k(0.4, 1.1, E.out4)
      const ts = fs * 4.6
      const tw = text(c, countUp(m.s('temp'), kn), tx, y0 + fs * 5.0, { size: ts, weight: 300, fam: 'num', color: '#FFFFFF', align: 'left', a: kt })
      text(c, '°', tx + tw + fs * 0.1, y0 + fs * 3.9, { size: ts * 0.55, weight: 300, fam: 'num', color: '#FFFFFF', align: 'left', a: kt })
      const kd = m.k(0.8, 0.5, E.out3)
      text(c, m.s('desc'), tx, y0 + fs * 7.6, { size: fs * 1.0, weight: 700, fam: 'sans', color: '#FFFFFF', align: 'left', a: kd, maxW: CW - fs * 11 })
      text(c, m.s('hl'), tx, y0 + fs * 9.0, { size: fs * 0.85, weight: 500, fam: 'sans', color: rgba('#FFFFFF', 0.6), align: 'left', a: kd, maxW: CW - fs * 11 })
      if (days.length) {
        fillRR(c, x0 + fs * 1.2, y0 + fs * 10.6, CW - fs * 2.4, 1, 0, rgba('#FFFFFF', 0.15))
        const cw = (CW - fs * 2.4) / days.length
        days.forEach((d, i) => {
          const [dn = '', w = '', tp = ''] = d.split(/[:：]/).map((s) => s.trim())
          const ki = m.k(1.1 + i * 0.12, 0.4, E.outBack)
          if (ki <= 0) return
          const dx = x0 + fs * 1.2 + cw * (i + 0.5)
          const ic = /雪/.test(w) ? 'snowflake' : /雨/.test(w) ? 'cloud-rain' : /云|阴/.test(w) ? 'cloud' : 'sun'
          c.save()
          c.translate(dx, y0 + fs * 14.4)
          c.scale(ki, ki)
          text(c, dn, 0, -fs * 2.0, { size: fs * 0.95, weight: 700, fam: 'sans', color: rgba('#FFFFFF', 0.7) })
          icon(c, ic, 0, 0, fs * 2.0, ic === 'sun' ? '#FFC53D' : ic === 'cloud-rain' ? '#7CC4FF' : '#E5ECF4', { lw: 2 })
          text(c, tp ? `${tp}°` : '', 0, fs * 2.1, { size: fs * 1.12, weight: 800, fam: 'num', color: '#FFFFFF' })
          c.restore()
        })
      }
      c.restore()
    }
  }),
  motion({
    id: 'inf-quote-source',
    name: '引用出处卡',
    cat: 'info',
    sec: 6.5,
    build: 2.6,
    note: '杂志引文版式的白卡：顶边一条强调色细线，左上一枚超大的强调色衬线引号先弹出来，引文用宋体大字逐行浮现，接着右下「—— 作者」署名滑入，最后一行灰色小字标出处（书名 / 页码 / 年份），旁边一个小书本图标；卡片右下角折了一个纸角。引用名言、书摘、论文 / 报告原话、名人采访金句',
    params: [P.text('body', '引文', '我们高估了一年内能做到的事，却低估了十年能做到的事。'), P.text('who', '作者', '比尔 · 盖茨'), P.text('src', '出处', '《未来之路》· 1995'), P.accent('#0EA5E9'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const acc = m.col('accent', '#0EA5E9')
      const CW = IW(m, 0.42, 80)
      const fs = CW * 0.045
      const body = m.s('body')
      const bO = { size: fs * 1.45, weight: 700, fam: 'serif' as const, maxW: CW - fs * 5.2 }
      const nb = lineCount(c, body, bO)
      const CH = fs * 4.2 + nb * bO.size * 1.55 + fs * 5.4
      const x0 = IX(m, CW)
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(0, (1 - ka) * u * 5)
      const fold = fs * 2.2
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.3)'
      c.shadowBlur = fs * 1.6
      c.shadowOffsetY = fs * 0.4
      c.beginPath()
      c.moveTo(x0 + fs * 0.5, y0)
      c.lineTo(x0 + CW - fs * 0.5, y0)
      c.quadraticCurveTo(x0 + CW, y0, x0 + CW, y0 + fs * 0.5)
      c.lineTo(x0 + CW, y0 + CH - fold)
      c.lineTo(x0 + CW - fold, y0 + CH)
      c.lineTo(x0 + fs * 0.5, y0 + CH)
      c.quadraticCurveTo(x0, y0 + CH, x0, y0 + CH - fs * 0.5)
      c.lineTo(x0, y0 + fs * 0.5)
      c.quadraticCurveTo(x0, y0, x0 + fs * 0.5, y0)
      c.closePath()
      c.fillStyle = '#FFFFFF'
      c.fill()
      c.restore()
      // 折角
      c.beginPath()
      c.moveTo(x0 + CW, y0 + CH - fold)
      c.lineTo(x0 + CW - fold, y0 + CH - fold)
      c.lineTo(x0 + CW - fold, y0 + CH)
      c.closePath()
      c.fillStyle = lin(c, x0 + CW - fold, y0 + CH - fold, x0 + CW, y0 + CH, ['#E4E7EC', '#C9CED6'])
      c.fill()
      const kl = m.k(0.2, 0.6, E.io2)
      fillRR(c, x0 + fs * 0.5, y0, (CW - fs) * kl, fs * 0.22, 0, acc)
      // 大引号
      const kq = m.k(0.25, 0.5, E.outBack)
      if (kq > 0) {
        c.save()
        c.translate(x0 + fs * 2.6, y0 + fs * 3.4)
        c.scale(kq, kq)
        text(c, '“', 0, 0, { size: fs * 6.5, weight: 900, fam: 'serif', color: acc })
        c.restore()
      }
      const tx = x0 + fs * 2.6
      const by = y0 + fs * 4.6
      const bh = para(c, body, tx, by, { ...bO, color: INK, align: 'left', lh: 1.55, reveal: m.k(0.55, 1.0, E.lin) })
      const kw = m.k(1.5, 0.5, E.out3)
      const wy = by + bh + fs * 0.9
      c.save()
      c.globalAlpha *= kw
      c.translate((1 - kw) * fs * 2, 0)
      const rx = x0 + CW - fs * 2.2
      const nw = text(c, m.s('who'), rx, wy, { size: fs * 1.1, weight: 800, fam: 'sans', color: INK, align: 'right' })
      fillRR(c, rx - nw - fs * 2.6, wy, fs * 2, Math.max(1.5, fs * 0.1), 0, acc)
      c.restore()
      const ks = m.k(1.8, 0.5, E.out3)
      const sw = measure(c, m.s('src'), { size: fs * 0.82, weight: 500, fam: 'serif', italic: true })
      icon(c, 'book', rx - sw - fs * 0.8, wy + fs * 1.8, fs * 0.95, rgba(INK, 0.45), { lw: 2, a: ks })
      text(c, m.s('src'), rx, wy + fs * 1.8, { size: fs * 0.82, weight: 500, fam: 'serif', italic: true, color: rgba(INK, 0.55), align: 'right', a: ks })
      c.restore()
    }
  }),
  motion({
    id: 'inf-compare-bar',
    name: '数据对比条',
    cat: 'info',
    sec: 6,
    build: 2.6,
    note: '两条横向数据条正面 PK：深色卡顶部是对比主题，下面 A、B 两行，左边名称，数据条从左往右长到对应比例、末端数字一路滚上去；数值大的那条用强调色渐变 + 一道扫光，并弹出「胜出」小皇冠，另一条是低调灰；底部自动算出「相差 2.3 倍」的结论胶囊。价格对比、性能跑分、两个方案 / 品牌 / 城市对比、前后差距',
    params: [P.text('text', '主题', '同样 1 小时的学习效率'), P.text('a', 'A 名称', '刷题 + 复盘'), P.text('av', 'A 数值', '86'), P.text('b', 'B 名称', '只看网课'), P.text('bv', 'B 数值', '37'), P.text('unit', '单位', '分'), P.accent('#8B5CF6'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const acc = m.col('accent', '#8B5CF6')
      const CW = IW(m, 0.42, 80)
      const fs = CW * 0.045
      const CH = fs * 15.4
      const x0 = IX(m, CW)
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      const av = toNum(m.s('av'), 0)
      const bv = toNum(m.s('bv'), 0)
      const mx = Math.max(av, bv, 1e-6)
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(0, (1 - ka) * u * 5)
      card(c, x0, y0, CW, CH, fs * 1, lin(c, 0, y0, 0, y0 + CH, ['#1B1D27', '#111218']))
      text(c, m.s('text'), x0 + fs * 1.4, y0 + fs * 2.1, { size: fs * 1.3, weight: 900, fam: 'sans', color: '#FFFFFF', align: 'left', maxW: CW - fs * 2.8 })
      const bx = x0 + fs * 1.4
      const bwMax = CW - fs * 2.8
      const rows: Array<[string, string, number]> = [
        [m.s('a'), m.s('av'), av],
        [m.s('b'), m.s('bv'), bv]
      ]
      rows.forEach(([nm, raw, v], i) => {
        const ry = y0 + fs * 4.6 + i * fs * 4.2
        const win = v >= mx && v > 0 && av !== bv
        const kb = m.k(0.5 + i * 0.2, 1.1, E.out4)
        text(c, nm, bx, ry, { size: fs * 1.12, weight: 700, fam: 'sans', color: rgba('#FFFFFF', win ? 0.95 : 0.65), align: 'left', maxW: bwMax * 0.7 })
        const bh = fs * 1.7
        const by = ry + fs * 1.0
        fillRR(c, bx, by, bwMax, bh, bh / 2, rgba('#FFFFFF', 0.06))
        const w = Math.max(bh, bwMax * (v / mx) * 0.82 * kb)
        if (kb > 0) {
          fillRR(c, bx, by, w, bh, bh / 2, win ? lin(c, bx, 0, bx + w, 0, [shade(acc, -0.25), acc, mixColor(acc, '#FFFFFF', 0.25)]) : rgba('#FFFFFF', 0.22))
          if (win) sheen(c, bx, by, w, bh, m.k(1.8, 0.8, E.io2), bh / 2)
        }
        const vs = `${countUp(raw, kb)}${m.s('unit')}`
        text(c, vs, bx + w + fs * 0.6, by + bh / 2, { size: fs * 1.35, weight: 900, fam: 'num', color: win ? '#FFFFFF' : rgba('#FFFFFF', 0.7), align: 'left' })
        if (win) {
          const kc = m.k(1.7, 0.4, E.outBack)
          if (kc > 0) {
            const nw = measure(c, nm, { size: fs * 1.12, weight: 700, fam: 'sans' })
            c.save()
            c.translate(bx + Math.min(nw, bwMax * 0.7) + fs * 0.6, ry)
            c.scale(kc, kc)
            pill(c, '胜出', 0, 0, { size: fs * 0.72, bg: acc, color: onColor(acc), weight: 900, padX: fs * 0.5, h: fs * 1.35 })
            c.restore()
            icon(c, 'crown', bx + w - bh * 0.5, by - fs * 0.35, fs * 1.1, '#FFC53D', { fill: true, a: kc })
          }
        }
      })
      const kr = m.k(2.0, 0.5, E.out3)
      const lo = Math.min(av, bv)
      if (kr > 0 && lo > 0 && av !== bv) {
        const ratio = mx / lo
        const msg = ratio >= 1.95 ? `相差 ${ratio.toFixed(1)} 倍` : `高出 ${(((mx - lo) / lo) * 100).toFixed(0)}%`
        fillRR(c, x0 + fs * 1.4, y0 + CH - fs * 3.0, CW - fs * 2.8, 1, 0, rgba('#FFFFFF', 0.12))
        pill(c, msg, x0 + CW / 2, y0 + CH - fs * 1.5, { size: fs * 0.95, bg: rgba(acc, 0.18), color: mixColor(acc, '#FFFFFF', 0.45), weight: 900, padX: fs * 0.9, h: fs * 1.8, stroke: rgba(acc, 0.5), align: 'center', a: kr })
      }
      c.restore()
    }
  }),
  motion({
    id: 'inf-faq',
    name: '问答 Q&A 卡',
    cat: 'info',
    sec: 6.5,
    build: 2.8,
    note: '上下双色的问答卡：上半块是强调色底，白色圆章「Q」弹出、问题加粗白字；接着下半块白底像抽屉一样向下展开，「A」圆章亮起，答案像打字一样一个字一个字敲出来，末尾带一个闪烁的光标，打完后光标消失。常见问题解答、粉丝提问、面试题、「很多人问我……」类口播',
    params: [P.text('q', '问题', '每天只睡 6 小时，周末补觉有用吗？'), P.text('a', '回答', '能缓解一部分疲劳，但补不回注意力和代谢的损失。更有效的是每天固定起床时间，午睡控制在 20 分钟内。'), P.accent('#6366F1'), side(), ypos()],
    draw(m) {
      const { c, u, t } = m
      const acc = m.col('accent', '#6366F1')
      const CW = IW(m, 0.42, 80)
      const fs = CW * 0.045
      const q = m.s('q')
      const a = m.s('a')
      const qO = { size: fs * 1.3, weight: 900, fam: 'sans' as const, maxW: CW - fs * 6.4 }
      const aO = { size: fs * 1.08, weight: 600, fam: 'sans' as const, maxW: CW - fs * 6.4 }
      const qh = Math.max(fs * 4.6, lineCount(c, q, qO) * qO.size * 1.45 + fs * 2.6)
      const ah = Math.max(fs * 4.6, lineCount(c, a, aO) * aO.size * 1.6 + fs * 2.8)
      const x0 = IX(m, CW)
      const y0 = IY(m) - (qh + ah) / 2
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(0, (1 - ka) * u * 5)
      const kx = m.k(0.7, 0.55, E.out3)
      const H = qh + ah * kx
      fillRR(c, x0, y0, CW, H, fs * 1.1, '#FFFFFF')
      fillRR(c, x0, y0, CW, qh, kx > 0.05 ? [fs * 1.1, fs * 1.1, 0, 0] : fs * 1.1, lin(c, x0, y0, x0 + CW, y0 + qh, [acc, shade(acc, -0.22)]))
      const bx = x0 + fs * 2.6
      const kq = m.k(0.2, 0.45, E.outBack)
      if (kq > 0) {
        c.save()
        c.translate(bx, y0 + fs * 2.3)
        c.scale(kq, kq)
        dot(c, 0, 0, fs * 1.25, '#FFFFFF')
        text(c, 'Q', 0, fs * 0.05, { size: fs * 1.4, weight: 900, fam: 'en', color: acc })
        c.restore()
      }
      para(c, q, x0 + fs * 4.6, y0 + fs * 2.3, { ...qO, color: '#FFFFFF', align: 'left', lh: 1.45, a: m.k(0.35, 0.4, E.out3) })
      if (kx > 0) {
        c.save()
        c.beginPath()
        c.rect(x0, y0 + qh, CW, ah * kx)
        c.clip()
        const ay = y0 + qh + fs * 2.3
        const kA = m.k(1.1, 0.4, E.outBack)
        if (kA > 0) {
          c.save()
          c.translate(bx, ay)
          c.scale(kA, kA)
          dot(c, 0, 0, fs * 1.25, rgba(acc, 0.14))
          text(c, 'A', 0, fs * 0.05, { size: fs * 1.4, weight: 900, fam: 'en', color: acc })
          c.restore()
        }
        const n = Array.from(a).length
        const kt = m.k(1.3, Math.max(0.8, n * 0.035), E.lin)
        const shown = typed(a, kt)
        if (shown) para(c, shown, x0 + fs * 4.6, ay, { ...aO, color: INK, align: 'left', lh: 1.6 })
        if (kt < 1 && kA > 0.5 && fract(t * 2) < 0.55) {
          // 光标跟在最后一行末尾
          const ln = lastLine(c, shown, aO)
          const lastY = ay + (ln.n - 1) * aO.size * 1.6
          fillRR(c, x0 + fs * 4.6 + ln.w + fs * 0.15, lastY - aO.size * 0.55, Math.max(2, fs * 0.12), aO.size * 1.1, 0, acc)
        }
        c.restore()
      }
      c.restore()
    }
  }),
  motion({
    id: 'inf-recipe',
    name: '菜谱用料卡',
    cat: 'info',
    sec: 7,
    build: 3.0,
    note: '暖色奶油纸的菜谱卡：楷体菜名配一枚强调色圆印「家常」，下面三枚信息胶囊（时长 / 份量 / 难度星级）依次弹出；用料分两栏排开，每样食材前一颗彩色小圆点、右边对齐用量，一行行浮现；底部一条浅色横幅写着「小窍门」。美食教程、家常菜口播、烘焙配方、饮品调配',
    params: [P.text('text', '菜名', '番茄炒蛋'), P.text('tag', '圆印', '家常'), P.text('time', '时长', '15 分钟'), P.text('serve', '份量', '2 人份'), P.num('level', '难度', 1, 1, 5, 1, '星'), P.text('list', '用料（| 分隔，名称：用量）', '番茄：2 个|鸡蛋：3 个|白糖：1 小勺|盐：适量|葱花：少许|食用油：2 勺'), P.text('tip', '小窍门', '番茄先划十字烫一下，去皮后更容易出汁。'), P.accent('#DC2626'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const acc = m.col('accent', '#DC2626')
      const CW = IW(m, 0.42, 80)
      const fs = CW * 0.045
      const items = m
        .s('list')
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10)
      const rowsN = Math.ceil(items.length / 2)
      const rowH = fs * 2.2
      const tip = m.s('tip')
      const CH = fs * 9.4 + rowsN * rowH + (tip ? fs * 3.6 : fs * 0.8)
      const x0 = IX(m, CW)
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(0, (1 - ka) * u * 5)
      paper(c, x0, y0, CW, CH, fs * 0.9, { tone: ['#FFF8EC', '#F6E9D2'], seed: 11 })
      const kt = m.k(0.25, 0.5, E.out3)
      const nw = text(c, m.s('text'), x0 + fs * 1.5, y0 + fs * 2.3, { size: fs * 2.0, weight: 900, fam: 'kai', color: INK, align: 'left', a: kt, maxW: CW - fs * 7 })
      const ks = m.k(0.55, 0.45, E.outBack)
      if (ks > 0 && m.s('tag')) {
        c.save()
        c.translate(x0 + fs * 1.5 + nw + fs * 1.9, y0 + fs * 2.2)
        c.rotate(-0.18)
        c.scale(ks, ks)
        c.strokeStyle = acc
        c.lineWidth = Math.max(1.5, fs * 0.12)
        c.beginPath()
        c.arc(0, 0, fs * 1.45, 0, Math.PI * 2)
        c.stroke()
        text(c, m.s('tag'), 0, fs * 0.04, { size: fs * 0.95, weight: 900, fam: 'kai', color: acc, maxW: fs * 2.4 })
        c.restore()
      }
      // 信息胶囊
      const lv = clamp(Math.round(m.n('level', 1)), 1, 5)
      const chips: Array<[string, string]> = [
        ['clock', m.s('time')],
        ['users', m.s('serve')],
        ['flame', `难度 ${'★'.repeat(lv)}`]
      ]
      let cx = x0 + fs * 1.5
      chips.forEach(([ic, s], i) => {
        if (!s) return
        const kc = m.k(0.6 + i * 0.12, 0.4, E.outBack)
        const w = measure(c, s, { size: fs * 0.82, weight: 700, fam: 'sans' }) + fs * 3
        if (kc > 0) {
          c.save()
          c.translate(cx + w / 2, y0 + fs * 5.0)
          c.scale(kc, kc)
          fillRR(c, -w / 2, -fs * 0.85, w, fs * 1.7, fs * 0.85, rgba(acc, 0.1))
          icon(c, ic, -w / 2 + fs * 1.05, 0, fs * 1.0, acc, { lw: 2 })
          text(c, s, -w / 2 + fs * 1.9, 0, { size: fs * 0.82, weight: 700, fam: 'sans', color: shade(acc, -0.3), align: 'left' })
          c.restore()
        }
        cx += w + fs * 0.5
      })
      // 用料
      const ly = y0 + fs * 7.2
      text(c, '用料', x0 + fs * 1.5, ly, { size: fs * 0.9, weight: 900, fam: 'sans', ls: fs * 0.2, color: rgba(INK, 0.55), align: 'left', a: kt })
      fillRR(c, x0 + fs * 4.4, ly, (CW - fs * 5.9) * m.k(0.7, 0.6, E.io2), 1, 0, rgba(INK, 0.18))
      const colW = (CW - fs * 3.0 - fs * 1.4) / 2
      const COLS = ['#EF4444', '#F59E0B', '#22C55E', '#3B82F6', '#A855F7', '#EC4899']
      items.forEach((s, i) => {
        const col = i % 2
        const row = Math.floor(i / 2)
        const ki = m.k(0.9 + i * 0.1, 0.4, E.out3)
        if (ki <= 0) return
        const ci = s.search(/[:：]/)
        const nm = ci > 0 ? s.slice(0, ci) : s
        const qt = ci > 0 ? s.slice(ci + 1).trim() : ''
        const rx = x0 + fs * 1.5 + col * (colW + fs * 1.4)
        const ry = ly + fs * 2.0 + row * rowH
        c.save()
        c.globalAlpha *= ki
        c.translate(0, (1 - ki) * fs * 0.8)
        dot(c, rx + fs * 0.35, ry, fs * 0.35, COLS[i % COLS.length])
        text(c, nm, rx + fs * 1.1, ry, { size: fs * 1.0, weight: 700, fam: 'sans', color: INK, align: 'left', maxW: colW * 0.55 })
        text(c, qt, rx + colW, ry, { size: fs * 0.92, weight: 600, fam: 'sans', color: rgba(INK, 0.6), align: 'right', maxW: colW * 0.42 })
        fillRR(c, rx, ry + rowH * 0.45, colW, 1, 0, rgba(INK, 0.07))
        c.restore()
      })
      if (tip) {
        const kp = m.k(1.6, 0.5, E.out3)
        const ty = y0 + CH - fs * 2.2
        fillRR(c, x0 + fs * 1.0, ty - fs * 1.15, (CW - fs * 2) * kp, fs * 2.3, fs * 0.6, rgba(acc, 0.1))
        c.save()
        c.globalAlpha *= kp
        icon(c, 'bulb', x0 + fs * 2.1, ty, fs * 1.1, acc, { lw: 2 })
        text(c, tip, x0 + fs * 3.2, ty, { size: fs * 0.88, weight: 600, fam: 'sans', color: rgba(INK, 0.8), align: 'left', maxW: CW - fs * 4.4 })
        c.restore()
      }
      c.restore()
    }
  }),
  motion({
    id: 'inf-schedule',
    name: '日程时间表',
    cat: 'info',
    sec: 7,
    build: 3.0,
    note: '日历 App 的「日视图」：顶部大号日期数字 + 星期，左边一列整点刻度和横向细线，每个日程是一块带左侧色条的彩色圆角块，按时间从上往下依次「长」出来，块里写时间段和事项；最后一根红色「现在」线带着圆点从顶部扫到当前时刻停住并轻轻闪。一天的安排、vlog 日常、学习计划、活动流程、会议议程',
    params: [P.text('day', '日期数字', '03'), P.text('text', '星期 / 标题', '周六 · 今日安排'), P.text('list', '日程（| 分隔，开始-结束：事项）', '09:00-10:30：晨会 · 定本周选题|11:00-12:00：客户电话|14:00-16:30：剪辑新视频|17:00-18:00：健身'), P.text('now', '现在时刻', '15:10'), P.accent('#3B82F6'), side(), ypos()],
    draw(m) {
      const { c, u, t } = m
      const acc = m.col('accent', '#3B82F6')
      const CW = IW(m, 0.4, 74)
      const fs = CW * 0.05
      const hm = (s: string): number => {
        const mm = s.match(/(\d{1,2})[:：](\d{2})/)
        return mm ? Number(mm[1]) + Number(mm[2]) / 60 : NaN
      }
      const evs = m
        .s('list')
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 6)
        .map((s) => {
          const mm = s.match(/^(\d{1,2}[:：]\d{2})\s*[-~—]\s*(\d{1,2}[:：]\d{2})\s*[:：]?\s*(.*)$/)
          return mm ? { a: hm(mm[1]), b: hm(mm[2]), ta: mm[1], tb: mm[2], s: mm[3] } : null
        })
        .filter((v): v is { a: number; b: number; ta: string; tb: string; s: string } => !!v && v.b > v.a)
      const h0 = evs.length ? Math.floor(Math.min(...evs.map((e) => e.a))) : 9
      const h1 = Math.min(h0 + 11, evs.length ? Math.ceil(Math.max(...evs.map((e) => e.b))) : 18)
      const hours = Math.max(1, h1 - h0)
      const hh = fs * (hours > 7 ? 2.0 : 2.5)
      const top = fs * 5.4
      const CH = top + hours * hh + fs * 1.4
      const x0 = IX(m, CW)
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(0, (1 - ka) * u * 5)
      card(c, x0, y0, CW, CH, fs * 1, '#FFFFFF')
      const kt = m.k(0.2, 0.5, E.out3)
      const dw = text(c, m.s('day'), x0 + fs * 1.4, y0 + fs * 2.6, { size: fs * 3.0, weight: 900, fam: 'num', color: acc, align: 'left', a: kt })
      text(c, m.s('text'), x0 + fs * 2.0 + dw, y0 + fs * 2.7, { size: fs * 1.1, weight: 800, fam: 'sans', color: INK, align: 'left', a: kt, maxW: CW - dw - fs * 3.4 })
      fillRR(c, x0, y0 + fs * 4.6, CW, 1, 0, rgba(INK, 0.1))
      const gx = x0 + fs * 4.8
      const gy = y0 + top
      for (let i = 0; i <= hours; i++) {
        const yy = gy + i * hh
        fillRR(c, gx, yy, CW - fs * 5.8, 1, 0, rgba(INK, 0.08))
        if (i < hours || hours <= 7) text(c, `${String(h0 + i).padStart(2, '0')}:00`, gx - fs * 0.5, yy, { size: fs * 0.86, weight: 600, fam: 'num', color: rgba(INK, 0.5), align: 'right' })
      }
      const PAL = [acc, '#F97316', '#10B981', '#A855F7', '#EC4899', '#0EA5E9']
      evs.forEach((e, i) => {
        const ke = m.k(0.6 + i * 0.25, 0.5, E.out3)
        if (ke <= 0) return
        const col = PAL[i % PAL.length]
        const ey = gy + (e.a - h0) * hh + 1
        const eh = Math.max(fs * 1.6, (e.b - e.a) * hh - 2) * ke
        const ew = CW - fs * 6.0
        fillRR(c, gx + fs * 0.2, ey, ew, eh, fs * 0.4, rgba(col, 0.14))
        fillRR(c, gx + fs * 0.2, ey, fs * 0.28, eh, [fs * 0.4, 0, 0, fs * 0.4], col)
        c.save()
        c.beginPath()
        c.rect(gx, ey, ew + fs, eh)
        c.clip()
        const tall = eh > fs * 2.6
        text(c, e.s, gx + fs * 0.9, ey + (tall ? fs * 0.95 : eh / 2), { size: fs * 1.02, weight: 800, fam: 'sans', color: shade(col, -0.35), align: 'left', maxW: ew - fs * (tall ? 1.4 : 7.2) })
        text(c, `${e.ta} - ${e.tb}`, tall ? gx + fs * 0.9 : gx + ew - fs * 0.5, tall ? ey + fs * 2.2 : ey + eh / 2, { size: fs * 0.8, weight: 600, fam: 'num', color: rgba(shade(col, -0.35), 0.75), align: tall ? 'left' : 'right' })
        c.restore()
      })
      const nv = hm(m.s('now'))
      if (Number.isFinite(nv) && nv >= h0 && nv <= h1) {
        const kn = m.k(0.9 + evs.length * 0.25, 0.9, E.io3)
        if (kn > 0) {
          const ny = gy + (nv - h0) * hh * kn
          const pulse = kn >= 1 ? 0.5 + 0.5 * Math.sin(t * 5) : 1
          fillRR(c, gx - fs * 0.2, ny - fs * 0.07, CW - fs * 5.6, fs * 0.14, 0, '#EF4444')
          dot(c, gx - fs * 0.2, ny, fs * (0.38 + pulse * 0.12), '#EF4444')
        }
      }
      c.restore()
    }
  }),
  motion({
    id: 'inf-stats-grid',
    name: '数据四宫格',
    cat: 'info',
    sec: 6,
    build: 2.6,
    note: '四块毛玻璃数据格组成一张总览：标题下 2×2 排列，每格左上一枚彩色圆底图标、中间超大数字从 0 滚到目标值、下面一行指标名和小号涨幅；四格按 Z 字顺序依次放大弹出，数字到位时格子边缘亮一下。账号复盘、月度数据、年终总结、项目成果、实验对比',
    params: [P.text('text', '标题', '本月账号数据'), P.text('list', '数据（| 分隔，数值：名称：涨幅）', '12.8万：新增粉丝：+32%|68%：完播率：+9%|340万：总播放：+51%|2.1万：评论互动：+18%'), P.accent('#22D3EE'), side(), ypos()],
    draw(m) {
      const { c } = m
      const acc = m.col('accent', '#22D3EE')
      const CW = IW(m, 0.4, 76)
      const fs = CW * 0.045
      const items = m
        .s('list')
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 4)
      const gap = fs * 0.7
      const tw = (CW - gap) / 2
      const th = tw * 0.66
      const head = m.s('text') ? fs * 3.2 : 0
      const rows = Math.ceil(items.length / 2)
      const CH = head + rows * th + (rows - 1) * gap
      const x0 = IX(m, CW)
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.4, E.out3)
      if (ka <= 0) return
      const PAL = [acc, '#A78BFA', '#F472B6', '#FBBF24']
      const ICS = ['users', 'player-play', 'eye', 'message-circle']
      c.save()
      c.globalAlpha *= ka
      if (head) {
        fillRR(c, x0, y0 + fs * 0.6, fs * 0.3, fs * 1.6, fs * 0.15, acc)
        text(c, m.s('text'), x0 + fs * 0.9, y0 + fs * 1.4, { size: fs * 1.4, weight: 900, fam: 'sans', color: '#FFFFFF', align: 'left', shadow: HALO, blur: fs * 0.8, maxW: CW - fs })
      }
      items.forEach((s, i) => {
        const [v = '', nm = '', dl = ''] = s.split(/[:：]/).map((p) => p.trim())
        const col = PAL[i % PAL.length]
        const ki = m.k(0.25 + i * 0.16, 0.5, E.outBack)
        if (ki <= 0) return
        const tx = x0 + (i % 2) * (tw + gap)
        const ty = y0 + head + Math.floor(i / 2) * (th + gap)
        c.save()
        c.translate(tx + tw / 2, ty + th / 2)
        c.scale(ki, ki)
        c.translate(-tw / 2, -th / 2)
        glass(c, 0, 0, tw, th, fs * 0.9, { a: 0.84 })
        const kn = m.k(0.5 + i * 0.16, 1.1, E.out4)
        const flash = kn >= 1 ? clamp(1 - (m.T - (1.6 + i * 0.16)) / 0.5) : 0
        if (flash > 0) strokeRR(c, 0, 0, tw, th, fs * 0.9, rgba(col, 0.8 * flash), Math.max(1.5, fs * 0.14))
        dot(c, fs * 1.6, fs * 1.6, fs * 0.95, rgba(col, 0.2))
        icon(c, ICS[i % ICS.length], fs * 1.6, fs * 1.6, fs * 1.1, col, { lw: 2.2 })
        if (dl) {
          const up = !dl.startsWith('-')
          text(c, `${up ? '▲' : '▼'} ${dl.replace(/^[+-]/, '')}`, tw - fs * 0.9, fs * 1.6, { size: fs * 0.78, weight: 800, fam: 'num', color: up ? '#4ADE80' : '#F87171', align: 'right' })
        }
        text(c, countUp(v, kn), fs * 1.0, th * 0.56, { size: fs * 2.5, weight: 900, fam: 'num', color: '#FFFFFF', align: 'left', maxW: tw - fs * 1.8 })
        text(c, nm, fs * 1.0, th - fs * 1.15, { size: fs * 0.88, weight: 600, fam: 'sans', color: rgba('#FFFFFF', 0.62), align: 'left', maxW: tw - fs * 1.8 })
        c.restore()
      })
      c.restore()
    }
  }),
  motion({
    id: 'inf-rank-list',
    name: '排行榜 TOP 榜单',
    cat: 'info',
    sec: 7,
    build: 3.0,
    note: '榜单揭晓式：深色卡顶部奖杯图标 + 榜单名，条目从最后一名开始倒序一行行从右侧滑入，最后才揭晓第一名；每行左边一个斜体大号名次数字（前三名是金银铜渐变），中间名称和小字说明，右边数值和「▲2 / ▼1 / —」名次变化；第一名整行铺金色渐变底、扫过一道光。城市 / 产品 / 院校排名、年度榜单、盘点类口播「TOP 5」',
    params: [P.text('text', '榜单名', '2025 最宜居城市 TOP 5'), P.text('list', '条目（| 分隔，名称：数值：变化）', '杭州：98.2：+2|成都：95.6：0|深圳：91.3：+1|苏州：89.0：-2|南京：86.4：-1'), P.text('unit', '数值后缀', '分'), P.accent('#F5C451'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const gold = m.col('accent', '#F5C451')
      const CW = IW(m, 0.4, 76)
      const fs = CW * 0.045
      const items = m
        .s('list')
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 7)
      const n = Math.max(1, items.length)
      const rowH = fs * 3.0
      const CH = fs * 4.6 + n * (rowH + fs * 0.4) + fs * 0.6
      const x0 = IX(m, CW)
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(0, (1 - ka) * u * 5)
      card(c, x0, y0, CW, CH, fs * 1, lin(c, 0, y0, 0, y0 + CH, ['#1D1A14', '#101012']))
      icon(c, 'trophy', x0 + fs * 2.0, y0 + fs * 2.3, fs * 1.6, gold, { fill: true })
      text(c, m.s('text'), x0 + fs * 3.4, y0 + fs * 2.3, { size: fs * 1.3, weight: 900, fam: 'sans', color: '#FFFFFF', align: 'left', maxW: CW - fs * 4.6 })
      const MED = [
        [mixColor(gold, '#FFFFFF', 0.45), gold, shade(gold, -0.35)],
        ['#F1F5F9', '#B8C2CF', '#7A8594'],
        ['#F3C49B', '#C98446', '#8A5426']
      ]
      items.forEach((s, i) => {
        const order = n - 1 - i
        const ki = m.k(0.5 + order * 0.3, 0.5, E.out4)
        if (ki <= 0) return
        const [nm = '', v = '', d = ''] = s.split(/[:：]/).map((p) => p.trim())
        const ry = y0 + fs * 4.6 + i * (rowH + fs * 0.4)
        const rx = x0 + fs * 1.0
        const rw = CW - fs * 2.0
        c.save()
        c.globalAlpha *= clamp(ki * 1.5)
        c.translate((1 - ki) * fs * 6, 0)
        if (i === 0) {
          fillRR(c, rx, ry, rw, rowH, fs * 0.6, lin(c, rx, 0, rx + rw, 0, [rgba(gold, 0.42), rgba(gold, 0.08)]))
          strokeRR(c, rx, ry, rw, rowH, fs * 0.6, rgba(gold, 0.6), 1)
          sheen(c, rx, ry, rw, rowH, m.k(0.9 + n * 0.3, 0.9, E.io2), fs * 0.6)
        } else fillRR(c, rx, ry, rw, rowH, fs * 0.6, rgba('#FFFFFF', 0.04))
        const cy = ry + rowH / 2
        const nf = i < 3 ? lin(c, 0, cy - fs * 1.1, 0, cy + fs * 1.1, MED[i]) : rgba('#FFFFFF', 0.45)
        text(c, String(i + 1), rx + fs * 1.6, cy + fs * 0.08, { size: fs * (i === 0 ? 2.3 : 1.9), weight: 900, fam: 'num', italic: true, color: nf })
        text(c, nm, rx + fs * 3.4, cy, { size: fs * (i === 0 ? 1.25 : 1.1), weight: 800, fam: 'sans', color: '#FFFFFF', align: 'left', maxW: rw * 0.46 })
        const dn = Number(d.replace(/[^\d.-]/g, '')) || 0
        const dc = dn > 0 ? '#4ADE80' : dn < 0 ? '#F87171' : rgba('#FFFFFF', 0.4)
        const dt = dn > 0 ? `▲${Math.abs(dn)}` : dn < 0 ? `▼${Math.abs(dn)}` : '—'
        text(c, dt, rx + rw - fs * 0.8, cy, { size: fs * 0.82, weight: 800, fam: 'num', color: dc, align: 'right' })
        text(c, `${v}${m.s('unit')}`, rx + rw - fs * 3.4, cy, { size: fs * 1.15, weight: 900, fam: 'num', color: i === 0 ? gold : rgba('#FFFFFF', 0.9), align: 'right' })
        c.restore()
      })
      c.restore()
    }
  }),
  motion({
    id: 'inf-fact-check',
    name: '真假辨析盖章',
    cat: 'info',
    sec: 6,
    build: 2.6,
    note: '辟谣卡：白卡上方灰色「网传」标签，下面是带引号的传言原文；一道强调色扫描光从左到右扫过整段文字（像在核查），扫完后一枚大红「谣言」（或绿色「属实」、橙色「部分属实」）双圈印章从大到小「咣」地盖下来，整张卡震一下，印章带一点斑驳；底部浮现一行「真相：……」解释。辟谣、冷知识纠错、健康谣言、法律误区、「你以为的常识其实是错的」',
    params: [
      P.text('tag', '标签', '网传'),
      P.text('body', '传言', '隔夜菜会产生大量亚硝酸盐，吃了容易致癌。'),
      P.pick('verdict', '结论', 'false', [
        ['false', '谣言'],
        ['true', '属实'],
        ['half', '部分属实']
      ]),
      P.text('truth', '真相', '真相：冷藏保存的隔夜菜亚硝酸盐远低于安全限值，及时冷藏、彻底加热即可。'),
      P.accent('#0EA5E9'),
      side(),
      ypos()
    ],
    draw(m) {
      const { c, u, T } = m
      const acc = m.col('accent', '#0EA5E9')
      const CW = IW(m, 0.42, 80)
      const fs = CW * 0.045
      const vd = m.s('verdict', 'false')
      const [vt, vc] = vd === 'true' ? ['属实', '#16A34A'] : vd === 'half' ? ['部分属实', '#EA580C'] : ['谣言', '#DC2626']
      const body = m.s('body')
      const truth = m.s('truth')
      const bO = { size: fs * 1.35, weight: 800, fam: 'sans' as const, maxW: CW - fs * 10.2 }
      const tO = { size: fs * 0.95, weight: 600, fam: 'sans' as const, maxW: CW - fs * 3.2 }
      const nb = lineCount(c, body, bO)
      const nt = truth ? lineCount(c, truth, tO) : 0
      const bh = Math.max(nb * bO.size * 1.5, fs * 6.4)
      const CH = fs * 4.0 + bh + fs * 1.4 + (nt ? nt * tO.size * 1.55 + fs * 2.0 : 0) + fs * 0.6
      const x0 = IX(m, CW)
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      const tS = 1.55
      const hit = T > tS ? Math.exp(-(T - tS) * 9) * Math.sin((T - tS) * 60) * fs * 0.4 : 0
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(hit, (1 - ka) * u * 5 + hit * 0.4)
      card(c, x0, y0, CW, CH, fs * 0.9, '#FFFFFF')
      pill(c, m.s('tag'), x0 + fs * 1.6, y0 + fs * 1.9, { size: fs * 0.95, bg: rgba(INK, 0.08), color: rgba(INK, 0.65), weight: 800, padX: fs * 0.7, h: fs * 1.75 })
      const by = y0 + fs * 4.0
      para(c, body, x0 + fs * 1.6, by, { ...bO, color: INK, align: 'left', lh: 1.5, a: m.k(0.25, 0.4, E.out3) })
      // 扫描光
      const kc = m.k(0.6, 0.85, E.io2)
      if (kc > 0 && kc < 1) {
        const sx = x0 + CW * kc
        c.fillStyle = lin(c, sx - fs * 4, 0, sx, 0, [rgba(acc, 0), rgba(acc, 0.22)])
        c.fillRect(sx - fs * 4, by - bO.size, fs * 4, bh + fs * 0.4)
        fillRR(c, sx - fs * 0.08, by - bO.size, fs * 0.16, bh + fs * 0.4, 0, acc)
      }
      // 真相
      if (truth) {
        const kt = m.k(2.0, 0.5, E.out3)
        const ty = by + bh + fs * 1.0
        fillRR(c, x0 + fs * 1.0, ty, CW - fs * 2, nt * tO.size * 1.55 + fs * 1.4, fs * 0.5, rgba(vc, 0.07 * kt))
        para(c, truth, x0 + fs * 1.6, ty + fs * 0.7 + tO.size * 0.6, { ...tO, color: rgba(INK, 0.82), align: 'left', lh: 1.55, a: kt })
      }
      c.restore()
      // 印章（在卡片之上，盖下时从大到小）
      if (T > tS - 0.18) {
        const kS = clamp((T - tS + 0.18) / 0.18)
        const sc = lerp(2.4, 1, E.in2(kS))
        const R = fs * 3.4
        const sx = x0 + CW - fs * 4.6
        const sy = y0 + fs * 4.0 + bh / 2 - bO.size * 0.5
        c.save()
        c.globalAlpha *= clamp(kS * 1.4) * 0.92
        c.translate(sx, sy)
        c.rotate(-0.26)
        c.scale(sc, sc)
        c.strokeStyle = vc
        c.lineWidth = fs * 0.32
        c.beginPath()
        c.arc(0, 0, R, 0, Math.PI * 2)
        c.stroke()
        c.lineWidth = fs * 0.12
        c.beginPath()
        c.arc(0, 0, R * 0.82, 0, Math.PI * 2)
        c.stroke()
        fillRR(c, -R * 1.08, -fs * 1.25, R * 2.16, fs * 2.5, fs * 0.2, vc)
        text(c, vt, 0, fs * 0.06, { size: fs * (vt.length > 2 ? 1.3 : 1.8), weight: 900, fam: 'kai', color: '#FFFFFF', ls: fs * 0.2, maxW: R * 2 })
        arcText(c, 'FACT CHECK', 0, 0, R * 0.6, -Math.PI * 0.8, -Math.PI * 0.2, { size: fs * 0.62, weight: 900, fam: 'en', color: vc })
        text(c, '★ ★ ★', 0, R * 0.58, { size: fs * 0.6, weight: 900, fam: 'en', color: vc })
        // 斑驳：几颗白点
        for (let i = 0; i < 9; i++) dot(c, Math.cos(hash(i, 5) * 6.283) * R * 0.95 * hash(i, 9), Math.sin(hash(i, 5) * 6.283) * R * 0.95 * hash(i, 9), fs * (0.08 + hash(i, 2) * 0.16), 'rgba(255,255,255,0.75)')
        c.restore()
      }
    }
  })
  // B-NEXT
]

const INFO_C: MotionAssetDef[] = [
  motion({
    id: 'inf-book',
    name: '书籍推荐卡',
    cat: 'info',
    sec: 7,
    build: 2.8,
    note: '读书博主式的书籍卡：左边一本立体的书（书脊暗边、右侧书页白边、封面是强调色渐变 + 烫金书名，可换封面图）从侧面翻转着转正，落定后封面扫过一道光；右边「BOOK · 本期推荐」小标、宋体书名、作者、五星评分，三枚信息胶囊（页数 / 年份 / 分类），最后一句斜体「一句话推荐」带左侧竖线浮现。读书分享、书单推荐、知识类口播引用书籍',
    params: [P.text('text', '书名', '置身事内'), P.text('author', '作者', '兰小欢 著'), P.text('score', '评分', '9.1'), P.text('meta', '信息（| 分隔）', '328 页|2021|经济'), P.text('line', '一句话推荐', '读懂中国经济最好的入门书，没有之一。'), P.image('cover', '封面图'), P.accent('#B91C1C'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const acc = m.col('accent', '#B91C1C')
      const CW = IW(m, 0.46, 88)
      const fs = CW * 0.038
      const CH = Math.max(CW * 0.5, fs * 16.4)
      const x0 = IX(m, CW)
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(0, (1 - ka) * u * 5)
      glass(c, x0, y0, CW, CH, fs * 1.1, { a: 0.86 })
      // 立体书
      const bh = CH - fs * 3.2
      const bw = bh * 0.68
      const bx = x0 + fs * 1.8
      const by = y0 + fs * 1.6
      const kb = m.k(0.15, 0.8, E.out3)
      if (kb > 0) {
        c.save()
        c.translate(bx, by + bh / 2)
        c.transform(lerp(0.15, 1, kb), lerp(-0.35, 0, kb), 0, 1, 0, 0)
        c.translate(0, -bh / 2)
        c.fillStyle = 'rgba(0,0,0,0.35)'
        c.fillRect(fs * 0.4, fs * 0.5, bw, bh)
        fillRR(c, bw - fs * 0.2, fs * 0.25, fs * 0.6, bh - fs * 0.5, [0, fs * 0.2, fs * 0.2, 0], '#F3EFE6')
        for (let i = 1; i < 4; i++) fillRR(c, bw + fs * 0.1 * i, fs * 0.25, 1, bh - fs * 0.5, 0, 'rgba(0,0,0,0.12)')
        const src = m.s('cover')
        if (src) photo(c, src, 0, 0, bw, bh, 2, 3)
        else {
          fillRR(c, 0, 0, bw, bh, [2, fs * 0.25, fs * 0.25, 2], lin(c, 0, 0, bw, bh, [mixColor(acc, '#FFFFFF', 0.15), shade(acc, -0.35)]))
          strokeRR(c, bw * 0.12, bh * 0.08, bw * 0.76, bh * 0.84, 1, rgba('#F5D48A', 0.6), Math.max(1, fs * 0.06))
          const title = m.s('text')
          const tl = Array.from(title).slice(0, 8)
          const cs = Math.min(bw * 0.3, (bh * 0.56) / Math.max(1, tl.length))
          tl.forEach((ch, i) => text(c, ch, bw / 2, bh * 0.2 + cs * (i + 0.5), { size: cs * 0.92, weight: 900, fam: 'serif', color: '#F5D48A' }))
          text(c, m.s('author'), bw / 2, bh * 0.86, { size: Math.min(fs * 0.7, bw * 0.1), weight: 600, fam: 'serif', color: rgba('#F5D48A', 0.8), maxW: bw * 0.7 })
        }
        // 书脊
        c.fillStyle = lin(c, 0, 0, bw * 0.1, 0, ['rgba(0,0,0,0.45)', 'rgba(255,255,255,0.12)', 'rgba(0,0,0,0)'])
        c.fillRect(0, 0, bw * 0.1, bh)
        sheen(c, 0, 0, bw, bh, m.k(1.0, 0.9, E.io2), 2)
        c.restore()
      }
      // 信息
      const tx = bx + bw + fs * 2.2
      const tw = x0 + CW - fs * 1.4 - tx
      const k1 = m.k(0.5, 0.5, E.out3)
      text(c, 'BOOK · 本期推荐', tx, by + fs * 0.8, { size: fs * 0.8, weight: 800, fam: 'sans', ls: fs * 0.15, color: mixColor(acc, '#FFFFFF', 0.45), align: 'left', a: k1 })
      text(c, m.s('text'), tx, by + fs * 3.0, { size: fs * 2.1, weight: 900, fam: 'serif', color: '#FFFFFF', align: 'left', a: k1, maxW: tw })
      text(c, m.s('author'), tx, by + fs * 4.9, { size: fs * 0.95, weight: 500, fam: 'sans', color: rgba('#FFFFFF', 0.65), align: 'left', a: k1, maxW: tw })
      const k2 = m.k(0.8, 0.5, E.out3)
      const sc = clamp(Number(m.s('score')) || 0, 0, 10)
      for (let i = 0; i < 5; i++) {
        const fill = clamp(sc / 2 - i)
        const sx = tx + fs * 0.6 + i * fs * 1.35
        icon(c, 'star', sx, by + fs * 6.8, fs * 1.15, rgba('#FFFFFF', 0.18), { fill: true, a: k2 })
        if (fill > 0) {
          c.save()
          c.beginPath()
          c.rect(sx - fs * 0.6, by + fs * 6.0, fs * 1.2 * fill * k2, fs * 1.6)
          c.clip()
          icon(c, 'star', sx, by + fs * 6.8, fs * 1.15, '#FBBF24', { fill: true })
          c.restore()
        }
      }
      text(c, sc.toFixed(1), tx + fs * 7.0, by + fs * 6.8, { size: fs * 1.25, weight: 900, fam: 'num', color: '#FBBF24', align: 'left', a: k2 })
      let px = tx
      m.s('meta')
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 4)
        .forEach((s, i) => {
          const kk = m.k(1.0 + i * 0.12, 0.35, E.outBack)
          const w = measure(c, s, { size: fs * 0.8, weight: 700, fam: 'sans' }) + fs * 1.4
          if (px + w > tx + tw) return
          if (kk > 0) {
            c.save()
            c.translate(px + w / 2, by + fs * 8.8)
            c.scale(kk, kk)
            pill(c, s, 0, 0, { size: fs * 0.8, bg: rgba('#FFFFFF', 0.1), color: rgba('#FFFFFF', 0.85), weight: 700, padX: fs * 0.7, h: fs * 1.6, align: 'center' })
            c.restore()
          }
          px += w + fs * 0.5
        })
      const ln = m.s('line')
      if (ln) {
        const k3 = m.k(1.5, 0.6, E.out3)
        const ly = by + fs * 10.9
        fillRR(c, tx, ly - fs * 0.6, fs * 0.2, fs * 2.6 * k3, fs * 0.1, acc)
        para(c, ln, tx + fs * 0.8, ly + fs * 0.1, { size: fs * 0.92, weight: 500, fam: 'serif', italic: true, maxW: tw - fs * 0.8, lines: 2, lh: 1.5, color: rgba('#FFFFFF', 0.82), align: 'left', a: k3 })
      }
      c.restore()
    }
  }),
  motion({
    id: 'inf-formula',
    name: '公式拆解卡',
    cat: 'info',
    sec: 7,
    build: 3.0,
    note: '方格纸上的公式讲解：顶部「公式」小标和公式名，中间一行大号斜体衬线公式按符号一个个浮现；随后从公式里的每个变量下方拉出一根手绘弯线，连到下面一排彩色注释标签（变量 = 含义），依次画出；关键变量下面还有马克笔高亮。理科知识、经济学公式、商业模型（如 利润 = 收入 - 成本）、学习方法拆解',
    params: [P.text('name', '公式名', '质能方程'), P.text('text', '公式（空格分隔符号）', 'E = m c²'), P.text('notes', '注释（| 分隔，符号：含义）', 'E：能量|m：质量|c：光速'), P.accent('#2563EB'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const acc = m.col('accent', '#2563EB')
      const CW = IW(m, 0.42, 80)
      const fs = CW * 0.045
      const CH = fs * 15
      const x0 = IX(m, CW)
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(0, (1 - ka) * u * 5)
      card(c, x0, y0, CW, CH, fs * 0.8, '#FBFCFE')
      // 方格
      c.save()
      c.beginPath()
      c.rect(x0, y0, CW, CH)
      c.clip()
      const g = fs * 1.2
      c.fillStyle = 'rgba(37,99,235,0.08)'
      for (let gx = x0 + g; gx < x0 + CW; gx += g) c.fillRect(gx, y0, 1, CH)
      for (let gy = y0 + g; gy < y0 + CH; gy += g) c.fillRect(x0, gy, CW, 1)
      c.restore()
      pill(c, '公式', x0 + fs * 1.4, y0 + fs * 1.8, { size: fs * 0.82, bg: acc, color: '#FFFFFF', weight: 900, padX: fs * 0.6, h: fs * 1.55 })
      text(c, m.s('name'), x0 + fs * 5.0, y0 + fs * 1.8, { size: fs * 1.1, weight: 800, fam: 'sans', color: INK, align: 'left', maxW: CW - fs * 6.4 })
      // 公式符号
      const toks = m.s('text').split(/\s+/).filter(Boolean).slice(0, 12)
      const fsz0 = fs * 3.4
      const gap = fs * 0.7
      const tO = (sz: number) => ({ size: sz, weight: 600, fam: 'serif' as const, italic: true })
      let tot = toks.reduce((a, s) => a + measure(c, s, tO(fsz0)), 0) + gap * Math.max(0, toks.length - 1)
      const fz = tot > CW - fs * 3 ? (fsz0 * (CW - fs * 3)) / tot : fsz0
      tot = toks.reduce((a, s) => a + measure(c, s, tO(fz)), 0) + gap * Math.max(0, toks.length - 1)
      const fy = y0 + fs * 6.0
      let cx = x0 + (CW - tot) / 2
      const pos: Array<{ s: string; x: number; w: number }> = []
      toks.forEach((s, i) => {
        const w = measure(c, s, tO(fz))
        const kt = m.k(0.35 + i * 0.12, 0.4, E.out3)
        text(c, s, cx + w / 2, fy + (1 - kt) * fs, { ...tO(fz), color: /^[=+\-×÷/·]$/.test(s) ? rgba(INK, 0.5) : INK, a: kt })
        pos.push({ s, x: cx + w / 2, w })
        cx += w + gap
      })
      const notes = m
        .s('notes')
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 4)
      const PAL = [acc, '#DC2626', '#059669', '#D97706']
      const nw = (CW - fs * 2.4) / Math.max(1, notes.length)
      const t0 = 0.35 + toks.length * 0.12 + 0.2
      notes.forEach((s, i) => {
        const ci = s.search(/[:：]/)
        const key = (ci > 0 ? s.slice(0, ci) : s).trim()
        const val = ci > 0 ? s.slice(ci + 1).trim() : ''
        const tk = pos.find((p) => p.s === key) ?? pos.find((p) => p.s.startsWith(key)) ?? pos.find((p) => p.s.includes(key))
        const col = PAL[i % PAL.length]
        const lx = x0 + fs * 1.2 + nw * (i + 0.5)
        const ly = y0 + CH - fs * 2.6
        const kl = m.k(t0 + i * 0.3, 0.55, E.io2)
        if (tk && kl > 0) {
          fillRR(c, tk.x - tk.w / 2 - fs * 0.15, fy + fz * 0.3, (tk.w + fs * 0.3) * clamp(kl * 2), fz * 0.16, fz * 0.08, rgba(col, 0.35))
          const sx = tk.x
          const sy = fy + fz * 0.55
          const pts: Array<[number, number]> = []
          for (let j = 0; j <= 18; j++) {
            const q = j / 18
            const mx = (sx + lx) / 2 + (i % 2 ? 1 : -1) * fs * 0.8
            const my = (sy + ly) / 2
            const a1 = 1 - q
            pts.push([a1 * a1 * sx + 2 * a1 * q * mx + q * q * lx, a1 * a1 * sy + 2 * a1 * q * my + q * q * (ly - fs * 1.1)])
          }
          polyline(c, pts, kl, col, Math.max(1.5, fs * 0.12), true)
        }
        const kn = m.k(t0 + i * 0.3 + 0.4, 0.4, E.outBack)
        if (kn > 0) {
          c.save()
          c.translate(lx, ly)
          c.scale(kn, kn)
          const lab = val ? `${key} ＝ ${val}` : key
          pill(c, lab, 0, 0, { size: fs * 0.95, bg: rgba(col, 0.12), color: shade(col, -0.2), weight: 800, padX: fs * 0.7, h: fs * 1.9, stroke: rgba(col, 0.55), align: 'center' })
          c.restore()
        }
      })
      c.restore()
    }
  }),
  motion({
    id: 'inf-receipt',
    name: '小票账单',
    cat: 'info',
    sec: 7,
    build: 2.8,
    note: '热敏小票打印：顶部一条深色打印机出纸口（绿灯闪），一张白色小票从出纸口里「滋滋」地往下吐出来，边吐边轻轻晃；票面是等宽字体：标题、日期、虚线分隔、一行行「名称 ×数量 …… ¥金额」，再一条虚线后是加粗的合计（自动求和），底部条形码和「谢谢惠顾」，下沿是锯齿撕口。花销复盘、一个月花了多少钱、旅行账单、装修预算、成本拆解',
    params: [P.text('text', '标题', '本月咖啡开销'), P.text('date', '日期', '2025-09 · 共 22 杯'), P.text('list', '明细（| 分隔，名称：金额）', '美式 ×12：¥216|拿铁 ×7：¥189|手冲 ×3：¥114|会员卡：¥30'), P.text('totalLabel', '合计标签', '合计 TOTAL'), P.text('foot', '页脚', '* 少喝一杯，多存一笔 *'), P.accent('#16A34A'), side(), ypos()],
    draw(m) {
      const { c, u, t, T } = m
      const acc = m.col('accent', '#16A34A')
      const z = zone(m)
      const RW = Math.min(m.P ? z.W * 0.64 : z.W * 0.3, u * 56)
      const fs = RW * 0.062
      const items = m
        .s('list')
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 8)
      const rowH = fs * 1.75
      const RH = fs * 7.6 + items.length * rowH + fs * 9.4
      const sw = RW + fs * 2.4
      const x0 = IX(m, sw)
      const rx = x0 + fs * 1.2
      const slotY = IY(m, 0.5, 0.42) - (RH + fs * 1.2) / 2
      const ka = m.k(0, 0.35, E.out3)
      if (ka <= 0) return
      c.save()
      c.globalAlpha *= ka
      // 出纸口
      fillRR(c, x0, slotY - fs * 1.2, sw, fs * 2.0, fs * 0.6, lin(c, 0, slotY - fs * 1.2, 0, slotY + fs * 0.8, ['#3A3F4A', '#1A1D23']))
      fillRR(c, x0 + fs * 0.8, slotY + fs * 0.1, sw - fs * 1.6, fs * 0.35, fs * 0.17, '#08090B')
      dot(c, x0 + sw - fs * 1.2, slotY - fs * 0.35, fs * 0.28, fract(t * 1.5) < 0.5 || T > 2.2 ? '#4ADE80' : '#14532D')
      const kp = m.k(0.3, 1.8, E.out2)
      const vis = RH * kp
      if (vis > 1) {
        c.save()
        c.beginPath()
        c.rect(x0 - fs * 3, slotY + fs * 0.3, sw + fs * 6, RH + fs * 3)
        c.clip()
        const sway = Math.sin(t * 1.6) * 0.012 * (kp < 1 ? 1 : 0.5)
        c.translate(rx + RW / 2, slotY + fs * 0.3)
        c.rotate(sway)
        c.translate(-(rx + RW / 2), -(slotY + fs * 0.3))
        const top = slotY + fs * 0.3 + vis - RH
        // 纸面 + 锯齿下沿
        const tz = fs * 0.55
        c.beginPath()
        c.moveTo(rx, top)
        c.lineTo(rx + RW, top)
        c.lineTo(rx + RW, top + RH - tz)
        const nz = Math.max(6, Math.round(RW / (tz * 1.6)))
        for (let i = 0; i < nz; i++) {
          const xa = rx + RW - (RW * (i + 0.5)) / nz
          const xb = rx + RW - (RW * (i + 1)) / nz
          c.lineTo(xa, top + RH)
          c.lineTo(xb, top + RH - tz)
        }
        c.closePath()
        c.fillStyle = lin(c, rx, 0, rx + RW, 0, ['#F4F4F0', '#FFFFFF', '#F2F2EE'])
        c.fill()
        const mx = rx + RW / 2
        const dash = (yy: number): void => {
          c.fillStyle = rgba(INK, 0.35)
          for (let dx = rx + fs * 0.8; dx < rx + RW - fs * 0.8; dx += fs * 0.6) c.fillRect(dx, yy, fs * 0.32, Math.max(1, fs * 0.08))
        }
        let y = top + fs * 2.0
        text(c, m.s('text'), mx, y, { size: fs * 1.3, weight: 900, fam: 'mono', color: INK, maxW: RW - fs * 1.6 })
        y += fs * 1.8
        text(c, m.s('date'), mx, y, { size: fs * 0.78, weight: 500, fam: 'mono', color: rgba(INK, 0.6), maxW: RW - fs * 1.6 })
        y += fs * 1.4
        dash(y)
        y += fs * 1.6
        let sum = 0
        let pre = '¥'
        items.forEach((s) => {
          const ci = s.lastIndexOf('：') >= 0 ? s.lastIndexOf('：') : s.lastIndexOf(':')
          const nm = ci > 0 ? s.slice(0, ci) : s
          const v = ci > 0 ? s.slice(ci + 1).trim() : ''
          sum += toNum(v, 0)
          const ns = numSuffix(v)
          if (ns.prefix) pre = ns.prefix
          text(c, nm, rx + fs * 0.9, y, { size: fs * 0.92, weight: 600, fam: 'mono', color: INK, align: 'left', maxW: RW * 0.6 })
          text(c, v, rx + RW - fs * 0.9, y, { size: fs * 0.92, weight: 700, fam: 'mono', color: INK, align: 'right' })
          y += rowH
        })
        y -= fs * 0.3
        dash(y)
        y += fs * 2.0
        text(c, m.s('totalLabel'), rx + fs * 0.9, y, { size: fs * 1.0, weight: 900, fam: 'mono', color: INK, align: 'left' })
        const kt = m.k(0.7, 1.4, E.out3)
        text(c, `${pre}${(sum * kt).toFixed(sum % 1 ? 2 : 0)}`, rx + RW - fs * 0.9, y, { size: fs * 1.6, weight: 900, fam: 'num', color: acc, align: 'right' })
        y += fs * 1.8
        dash(y)
        y += fs * 1.0
        // 条形码
        c.fillStyle = INK
        const bw0 = RW * 0.62
        let bx = mx - bw0 / 2
        for (let i = 0; bx < mx + bw0 / 2; i++) {
          const w = fs * (0.08 + hash(i, 7) * 0.22)
          if (i % 2 === 0) c.fillRect(bx, y, w, fs * 1.9)
          bx += w + fs * 0.08
        }
        y += fs * 3.0
        text(c, m.s('foot'), mx, y, { size: fs * 0.78, weight: 600, fam: 'mono', color: rgba(INK, 0.6), maxW: RW - fs * 1.6 })
        c.restore()
      }
      c.restore()
    }
  }),
  motion({
    id: 'inf-goal-ring',
    name: '目标进度环',
    cat: 'info',
    sec: 6,
    build: 2.6,
    note: '健身环式的目标进度卡：左边一个粗大的渐变进度环从 0 转到当前完成度，环上有 25% / 50% / 75% 三个里程碑刻度，进度扫过时依次点亮，环头一颗发光圆点；环心是滚动的百分比；右边目标名、「当前 / 目标」数字、一根细进度条和「还差 ×× 」提示，达成 100% 时变成「已达成」并冒出小礼花。年度目标、涨粉进度、存钱计划、减肥打卡、项目完成度',
    params: [P.text('text', '目标名', '年度存钱计划'), P.text('cur', '当前', '7.2'), P.text('goal', '目标', '10'), P.text('unit', '单位', '万元'), P.accent('#F43F5E'), side(), ypos()],
    draw(m) {
      const { c, u, T } = m
      const acc = m.col('accent', '#F43F5E')
      const CW = IW(m, 0.4, 76)
      const fs = CW * 0.045
      const CH = fs * 11.2
      const x0 = IX(m, CW)
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      const cur = toNum(m.s('cur'), 0)
      const goal = toNum(m.s('goal'), 1) || 1
      const pct = clamp(cur / goal)
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(0, (1 - ka) * u * 5)
      glass(c, x0, y0, CW, CH, fs * 1.2, { a: 0.86 })
      const R = CH * 0.33
      const rcx = x0 + fs * 1.6 + R + fs * 0.6
      const rcy = y0 + CH / 2
      const lw = R * 0.26
      const kr = m.k(0.3, 1.6, E.io3)
      const p = pct * kr
      ring(c, rcx, rcy, R, 0, lw, acc, rgba(acc, 0.16))
      if (p > 0.002) {
        const g = c.createConicGradient ? c.createConicGradient(-Math.PI / 2, rcx, rcy) : null
        if (g) {
          g.addColorStop(0, shade(acc, -0.25))
          g.addColorStop(Math.max(0.01, p), mixColor(acc, '#FFFFFF', 0.25))
          g.addColorStop(Math.min(1, p + 0.001), shade(acc, -0.25))
        }
        ring(c, rcx, rcy, R, p, lw, g ?? acc)
        const a = -Math.PI / 2 + p * Math.PI * 2
        const hx = rcx + Math.cos(a) * R
        const hy = rcy + Math.sin(a) * R
        glow(c, hx, hy, lw * 1.3, mixColor(acc, '#FFFFFF', 0.4), 0.6)
        dot(c, hx, hy, lw * 0.36, '#FFFFFF')
      }
      for (const q of [0.25, 0.5, 0.75]) {
        const a = -Math.PI / 2 + q * Math.PI * 2
        const on = p >= q
        const mx = rcx + Math.cos(a) * (R + lw * 0.95)
        const my = rcy + Math.sin(a) * (R + lw * 0.95)
        dot(c, mx, my, fs * (on ? 0.32 : 0.22), on ? '#FFFFFF' : rgba('#FFFFFF', 0.3))
      }
      text(c, `${Math.round(p * 100)}`, rcx - fs * 0.35, rcy + fs * 0.1, { size: R * 0.62, weight: 900, fam: 'num', color: '#FFFFFF' })
      text(c, '%', rcx + R * 0.42, rcy + R * 0.12, { size: R * 0.24, weight: 800, fam: 'num', color: rgba('#FFFFFF', 0.7) })
      const tx = rcx + R + lw + fs * 1.6
      const tw = x0 + CW - fs * 1.4 - tx
      const kt = m.k(0.5, 0.5, E.out3)
      text(c, m.s('text'), tx, y0 + fs * 2.4, { size: fs * 1.25, weight: 900, fam: 'sans', color: '#FFFFFF', align: 'left', a: kt, maxW: tw })
      const unit = m.s('unit')
      const cw = text(c, countUp(m.s('cur'), kr), tx, y0 + fs * 5.0, { size: fs * 2.6, weight: 900, fam: 'num', color: mixColor(acc, '#FFFFFF', 0.3), align: 'left', a: kt })
      text(c, `/ ${m.s('goal')} ${unit}`, tx + cw + fs * 0.5, y0 + fs * 5.4, { size: fs * 1.1, weight: 700, fam: 'sans', color: rgba('#FFFFFF', 0.6), align: 'left', a: kt, maxW: tw - cw - fs * 0.5 })
      fillRR(c, tx, y0 + fs * 7.2, tw, fs * 0.5, fs * 0.25, rgba('#FFFFFF', 0.12))
      fillRR(c, tx, y0 + fs * 7.2, Math.max(fs * 0.5, tw * p), fs * 0.5, fs * 0.25, acc)
      const done = pct >= 1 && kr >= 1
      const left = Math.max(0, goal - cur)
      const kl = m.k(1.9, 0.4, E.out3)
      const dec = Math.max(numSuffix(m.s('cur')).dec, numSuffix(m.s('goal')).dec)
      pill(c, done ? '已达成' : `还差 ${left.toFixed(dec)} ${unit}`, tx, y0 + fs * 9.2, { size: fs * 0.88, bg: done ? '#22C55E' : rgba(acc, 0.18), color: done ? '#FFFFFF' : mixColor(acc, '#FFFFFF', 0.45), weight: 800, padX: fs * 0.7, h: fs * 1.7, a: kl })
      if (done) {
        for (let i = 0; i < 12; i++) {
          const k = clamp((T - 1.9 - hash(i, 4) * 0.3) / 0.9)
          if (k <= 0 || k >= 1) continue
          const a = hash(i, 1) * Math.PI * 2
          const d = R * (1.1 + k * 0.9)
          dot(c, rcx + Math.cos(a) * d, rcy + Math.sin(a) * d + k * k * fs * 2, fs * 0.25, rgba(['#FBBF24', '#34D399', '#60A5FA', acc][i % 4], 1 - k))
        }
      }
      c.restore()
    }
  }),
  motion({
    id: 'inf-nutrition',
    name: '营养成分表',
    cat: 'info',
    sec: 7,
    build: 2.8,
    note: '包装背面那种标准「营养成分表」：白底黑粗框，粗体表头，「项目 / 每 100 g / NRV%」三列，粗细分隔线；每一行从上往下依次出现，NRV% 后面有一根小横条按百分比填满；被点名的那一项（比如糖）整行变红、左边一个红色标记并弹出「偏高」小标签。配料表解读、零食 / 饮料测评、减脂饮食科普、「这瓶到底有多少糖」',
    params: [P.text('text', '产品名', '某网红果味酸奶'), P.text('per', '计量', '每 100 g'), P.text('list', '成分（| 分隔，项目：含量：NRV%）', '能量：412 kJ：5%|蛋白质：3.1 g：5%|脂肪：3.6 g：6%|碳水化合物：16.8 g：6%|— 糖：14.2 g：—|钠：58 mg：3%'), P.text('hl', '点名项', '糖'), P.text('hlTag', '点名标签', '偏高'), P.accent('#DC2626'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const red = m.col('accent', '#DC2626')
      const CW = IW(m, 0.36, 68)
      const fs = CW * 0.05
      const rows = m
        .s('list')
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 9)
      const rowH = fs * 2.0
      const CH = fs * 7.4 + rows.length * rowH + fs * 1.0
      const x0 = IX(m, CW)
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      const hl = m.s('hl').trim()
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(0, (1 - ka) * u * 5)
      card(c, x0, y0, CW, CH, fs * 0.3, '#FFFFFF')
      const bw = Math.max(2, fs * 0.22)
      strokeRR(c, x0 + fs * 0.5, y0 + fs * 0.5, CW - fs, CH - fs, 2, INK, bw)
      const L = x0 + fs * 1.2
      const R = x0 + CW - fs * 1.2
      text(c, '营养成分表', L, y0 + fs * 2.0, { size: fs * 1.5, weight: 900, fam: 'sans', color: INK, align: 'left' })
      text(c, m.s('text'), R, y0 + fs * 2.05, { size: fs * 0.8, weight: 600, fam: 'sans', color: rgba(INK, 0.55), align: 'right', maxW: CW * 0.42 })
      fillRR(c, L, y0 + fs * 3.4, R - L, bw * 1.4, 0, INK)
      const c2 = x0 + CW * 0.62
      const hy = y0 + fs * 4.6
      text(c, '项目', L, hy, { size: fs * 0.85, weight: 800, fam: 'sans', color: INK, align: 'left' })
      text(c, m.s('per'), c2, hy, { size: fs * 0.85, weight: 800, fam: 'sans', color: INK, align: 'right' })
      text(c, 'NRV%', R, hy, { size: fs * 0.85, weight: 800, fam: 'sans', color: INK, align: 'right' })
      fillRR(c, L, y0 + fs * 5.6, R - L, bw * 0.7, 0, INK)
      rows.forEach((s, i) => {
        const [nm = '', v = '', pc = ''] = s.split(/[:：]/).map((p) => p.trim())
        const ki = m.k(0.45 + i * 0.16, 0.4, E.out3)
        if (ki <= 0) return
        const ry = y0 + fs * 6.6 + i * rowH + rowH / 2
        const isH = !!hl && nm.replace(/[—\-\s]/g, '').includes(hl)
        const kh = isH ? m.k(0.6 + rows.length * 0.16, 0.45, E.out3) : 0
        const sub = /^[—-]/.test(nm)
        c.save()
        c.globalAlpha *= ki
        if (kh > 0) fillRR(c, L - fs * 0.4, ry - rowH * 0.46, (R - L + fs * 0.8) * kh, rowH * 0.92, fs * 0.2, rgba(red, 0.12))
        const col = kh > 0.5 ? red : INK
        text(c, nm, L + (sub ? fs * 0.8 : 0), ry, { size: fs * 0.95, weight: i === 0 ? 900 : 600, fam: 'sans', color: col, align: 'left', maxW: c2 - L - fs * 5 })
        text(c, v, c2, ry, { size: fs * 0.95, weight: i === 0 || kh > 0.5 ? 900 : 600, fam: 'num', color: col, align: 'right' })
        const pv = toNum(pc, Number.NaN)
        const pw = text(c, pc, R, ry, { size: fs * 0.9, weight: 700, fam: 'num', color: col, align: 'right' })
        if (Number.isFinite(pv)) {
          const bx = c2 + fs * 1.0
          const bwid = R - pw - fs * 0.6 - bx
          if (bwid > fs) {
            fillRR(c, bx, ry - fs * 0.18, bwid, fs * 0.36, fs * 0.18, rgba(INK, 0.08))
            fillRR(c, bx, ry - fs * 0.18, Math.max(fs * 0.36, bwid * clamp(pv / 30) * ki), fs * 0.36, fs * 0.18, kh > 0.5 ? red : rgba(INK, 0.55))
          }
        }
        if (i < rows.length - 1) fillRR(c, L, ry + rowH / 2, R - L, 1, 0, rgba(INK, 0.25))
        c.restore()
        if (kh > 0) {
          dot(c, L - fs * 0.05, ry, fs * 0.22 * kh, red)
          const kt = m.k(0.8 + rows.length * 0.16, 0.4, E.outBack)
          if (kt > 0 && m.s('hlTag')) {
            const nw = measure(c, nm, { size: fs * 0.95, weight: 600, fam: 'sans' })
            c.save()
            c.translate(L + (sub ? fs * 0.8 : 0) + nw + fs * 0.6, ry)
            c.scale(kt, kt)
            c.rotate(-0.06)
            pill(c, m.s('hlTag'), 0, 0, { size: fs * 0.72, bg: red, color: '#FFFFFF', weight: 900, padX: fs * 0.45, h: fs * 1.3 })
            c.restore()
          }
        }
      })
      fillRR(c, L, y0 + CH - fs * 1.3, R - L, bw * 1.4, 0, INK)
      c.restore()
    }
  }),
  motion({
    id: 'inf-before-after',
    name: '前后对比数据',
    cat: 'info',
    sec: 6,
    build: 2.6,
    note: '「之前 → 之后」成果对比：左边灰色 BEFORE 卡片里是原始数值（低调、略小），中间一根强调色箭头从左往右画出来，箭头上方弹出变化量胶囊（「-9 kg · 12.5%」）；右边 AFTER 卡片更大更亮，数值从之前的数一路滚到现在的数，到位后卡片边缘亮一圈。顶部是对比指标名，卡片下方是两个时间点。减肥成果、成绩提升、收入变化、改造前后、优化前后的性能',
    params: [
      P.text('text', '指标', '体重变化'),
      P.text('a', '之前', '72'),
      P.text('b', '之后', '63'),
      P.text('unit', '单位', 'kg'),
      P.text('la', '之前时间', '2025.03'),
      P.text('lb', '之后时间', '2025.09'),
      P.pick('good', '哪个方向算好', 'down', [
        ['down', '变小更好'],
        ['up', '变大更好']
      ]),
      P.accent('#10B981'),
      side('c'),
      ypos()
    ],
    draw(m) {
      const { c, u, T } = m
      const acc = m.col('accent', '#10B981')
      const CW = IW(m, 0.5, 92)
      const fs = CW * 0.036
      const CH = fs * 17.6
      const x0 = IX(m, CW, 'c')
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      const av = toNum(m.s('a'), 0)
      const bv = toNum(m.s('b'), 0)
      const diff = bv - av
      const goodDir = m.s('good', 'down') === 'up' ? 1 : -1
      const ok = Math.sign(diff) === goodDir || diff === 0
      const dc = ok ? acc : '#EF4444'
      const unit = m.s('unit')
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(0, (1 - ka) * u * 5)
      text(c, m.s('text'), x0 + CW / 2, y0 + fs * 1.2, { size: fs * 1.5, weight: 900, fam: 'sans', color: '#FFFFFF', shadow: HALO, blur: fs, maxW: CW })
      const cy = y0 + fs * 8.0
      const aw = CW * 0.34
      const ah = fs * 9.0
      const ax = x0
      const bw = CW * 0.4
      const bh = fs * 10.4
      const bx = x0 + CW - bw
      // BEFORE
      const kA = m.k(0.2, 0.5, E.out3)
      c.save()
      c.globalAlpha *= kA
      glass(c, ax, cy - ah / 2, aw, ah, fs * 1, { a: 0.8 })
      text(c, 'BEFORE', ax + aw / 2, cy - ah / 2 + fs * 1.6, { size: fs * 0.85, weight: 900, fam: 'en', ls: fs * 0.25, color: rgba('#FFFFFF', 0.5) })
      const awv = text(c, m.s('a'), ax + aw / 2, cy + fs * 0.4, { size: fs * 3.6, weight: 800, fam: 'num', color: rgba('#FFFFFF', 0.72), maxW: aw - fs * 2 })
      text(c, unit, ax + aw / 2 + awv / 2 + fs * 0.3, cy + fs * 1.2, { size: fs * 1.0, weight: 700, fam: 'num', color: rgba('#FFFFFF', 0.5), align: 'left' })
      text(c, m.s('la'), ax + aw / 2, cy + ah / 2 - fs * 1.4, { size: fs * 0.85, weight: 600, fam: 'num', color: rgba('#FFFFFF', 0.5) })
      c.restore()
      // 箭头
      const kr = m.k(0.6, 0.6, E.io2)
      const x1 = ax + aw + fs * 1.0
      const x2 = bx - fs * 1.0
      if (kr > 0) {
        const tip = polyline(c, [[x1, cy], [lerp(x1, x2, 0.5), cy - fs * 0.6], [x2, cy]], kr, dc, Math.max(2, fs * 0.28), true)
        if (kr >= 1) {
          c.fillStyle = dc
          c.beginPath()
          c.moveTo(tip[0] + fs * 0.4, tip[1])
          c.lineTo(tip[0] - fs * 0.9, tip[1] - fs * 0.75)
          c.lineTo(tip[0] - fs * 0.9, tip[1] + fs * 0.75)
          c.closePath()
          c.fill()
        }
      }
      const kd = m.k(1.0, 0.45, E.outBack)
      if (kd > 0 && av) {
        const ns = numSuffix(m.s('b'))
        const msg = `${diff > 0 ? '+' : diff < 0 ? '-' : ''}${Math.abs(diff).toFixed(ns.dec)}${unit ? ` ${unit}` : ''} · ${Math.abs((diff / av) * 100).toFixed(1)}%`
        c.save()
        c.translate(x0 + CW / 2, cy + fs * 5.2 + fs * 1.9)
        c.scale(kd, kd)
        pill(c, msg, 0, 0, { size: fs * 1.15, bg: dc, color: onColor(dc), weight: 900, padX: fs * 0.9, h: fs * 2.2, align: 'center' })
        c.restore()
      }
      // AFTER
      const kB = m.k(0.9, 0.55, E.outBack)
      if (kB > 0) {
        c.save()
        c.translate(bx + bw / 2, cy)
        c.scale(kB, kB)
        c.translate(-(bx + bw / 2), -cy)
        glass(c, bx, cy - bh / 2, bw, bh, fs * 1.1, { a: 0.88, tint: mixColor('#0B0F14', dc, 0.2) })
        const kn = m.k(1.1, 1.0, E.out3)
        const flash = clamp(1 - (T - 2.1) / 0.6)
        if (T > 2.1 && flash > 0) strokeRR(c, bx, cy - bh / 2, bw, bh, fs * 1.1, rgba(dc, 0.9 * flash), Math.max(2, fs * 0.2))
        else strokeRR(c, bx, cy - bh / 2, bw, bh, fs * 1.1, rgba(dc, 0.4), 1)
        text(c, 'AFTER', bx + bw / 2, cy - bh / 2 + fs * 1.7, { size: fs * 0.9, weight: 900, fam: 'en', ls: fs * 0.25, color: dc })
        const ns = numSuffix(m.s('b'))
        const vv = `${ns.prefix}${lerp(av, bv, kn).toFixed(ns.dec)}${ns.suffix}`
        const bwv = text(c, vv, bx + bw / 2, cy + fs * 0.4, { size: fs * 4.6, weight: 900, fam: 'num', color: '#FFFFFF', maxW: bw - fs * 2.4 })
        text(c, unit, bx + bw / 2 + bwv / 2 + fs * 0.3, cy + fs * 1.5, { size: fs * 1.2, weight: 800, fam: 'num', color: dc, align: 'left' })
        text(c, m.s('lb'), bx + bw / 2, cy + bh / 2 - fs * 1.5, { size: fs * 0.9, weight: 700, fam: 'num', color: rgba('#FFFFFF', 0.7) })
        c.restore()
      }
      c.restore()
    }
  }),
  motion({
    id: 'inf-contact',
    name: '名片翻面',
    cat: 'info',
    sec: 7,
    build: 2.6,
    note: '一张真实比例的名片：先是深色正面（强调色斜纹、圆形字母徽标、大号姓名和职位、公司名），停一下后像被手翻过来一样水平翻转，背面是白底的联系方式，电话 / 微信 / 邮箱 / 地址四行，每行一个强调色圆底图标依次亮起。合作联系、商务口播结尾、律师 / 顾问 / 设计师自我介绍、「有需要可以找我」',
    params: [P.text('text', '姓名', '林知远'), P.text('role', '职位', '执业律师 · 合伙人'), P.text('org', '公司', '远见律师事务所'), P.text('phone', '电话', '138 0000 0000'), P.text('wx', '微信', 'lawyer_lin'), P.text('mail', '邮箱', 'lin@example.com'), P.text('addr', '地址', '上海市浦东新区世纪大道 100 号'), P.flag('flip', '自动翻到背面', true), P.accent('#C8A15A'), side(), ypos()],
    draw(m) {
      const { c, u, T } = m
      const acc = m.col('accent', '#C8A15A')
      const CW = IW(m, 0.38, 70)
      const CH = CW / 1.72
      const fs = CW * 0.045
      const x0 = IX(m, CW)
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.55, E.out4)
      if (ka <= 0) return
      const flip = m.b('flip', true)
      const tF = 1.6
      const kf = flip ? clamp((T - tF) / 0.6) : 1
      const ang = E.io3(kf) * Math.PI
      const sx = Math.cos(ang)
      const back = sx < 0
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(x0 + CW / 2, y0 + CH / 2 + (1 - ka) * u * 6)
      c.rotate((1 - ka) * -0.12)
      c.scale(Math.max(0.02, Math.abs(sx)), 1 + Math.sin(ang) * 0.04)
      c.translate(-CW / 2, -CH / 2)
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = fs * 1.6
      c.shadowOffsetY = fs * 0.5
      fillRR(c, 0, 0, CW, CH, fs * 0.5, back ? '#FFFFFF' : '#16181D')
      c.restore()
      if (!back) {
        // 正面
        c.save()
        c.beginPath()
        c.rect(0, 0, CW, CH)
        c.clip()
        c.fillStyle = rgba(acc, 0.1)
        for (let i = -6; i < 20; i++) {
          c.beginPath()
          c.moveTo(CW * 0.55 + i * fs * 1.2, 0)
          c.lineTo(CW * 0.55 + i * fs * 1.2 + fs * 0.45, 0)
          c.lineTo(CW * 0.55 + i * fs * 1.2 + fs * 0.45 - CH * 0.6, CH)
          c.lineTo(CW * 0.55 + i * fs * 1.2 - CH * 0.6, CH)
          c.closePath()
          c.fill()
        }
        c.restore()
        fillRR(c, 0, CH - fs * 0.4, CW, fs * 0.4, [0, 0, fs * 0.5, fs * 0.5], acc)
        const lx = fs * 3.4
        const ly = CH * 0.4
        c.strokeStyle = acc
        c.lineWidth = Math.max(1.5, fs * 0.14)
        c.beginPath()
        c.arc(lx, ly, fs * 1.8, 0, Math.PI * 2)
        c.stroke()
        text(c, Array.from(m.s('text'))[0] ?? '', lx, ly + fs * 0.08, { size: fs * 1.8, weight: 900, fam: 'serif', color: acc })
        text(c, m.s('text'), fs * 6.4, CH * 0.34, { size: fs * 2.0, weight: 900, fam: 'serif', color: '#FFFFFF', align: 'left', ls: fs * 0.2, maxW: CW - fs * 7.4 })
        text(c, m.s('role'), fs * 6.4, CH * 0.34 + fs * 2.2, { size: fs * 0.95, weight: 600, fam: 'sans', color: acc, align: 'left', maxW: CW - fs * 7.4 })
        text(c, m.s('org'), fs * 1.6, CH - fs * 2.0, { size: fs * 0.85, weight: 700, fam: 'sans', ls: fs * 0.12, color: rgba('#FFFFFF', 0.6), align: 'left', maxW: CW - fs * 3.2 })
        sheen(c, 0, 0, CW, CH, m.k(0.6, 0.9, E.io2), fs * 0.5)
      } else {
        // 背面
        fillRR(c, 0, 0, fs * 0.4, CH, [fs * 0.5, 0, 0, fs * 0.5], acc)
        text(c, m.s('text'), fs * 1.6, fs * 1.9, { size: fs * 1.15, weight: 900, fam: 'serif', color: INK, align: 'left' })
        text(c, m.s('org'), CW - fs * 1.4, fs * 1.95, { size: fs * 0.75, weight: 600, fam: 'sans', color: rgba(INK, 0.5), align: 'right', maxW: CW * 0.5 })
        fillRR(c, fs * 1.6, fs * 3.2, CW - fs * 3, 1, 0, rgba(INK, 0.12))
        const rows: Array<[string, string]> = [
          ['phone', m.s('phone')],
          ['message-circle', m.s('wx')],
          ['mail', m.s('mail')],
          ['map-pin', m.s('addr')]
        ].filter((r) => !!r[1]) as Array<[string, string]>
        const rh = (CH - fs * 4.2) / Math.max(1, rows.length)
        rows.forEach(([ic, s], i) => {
          const kr = flip ? clamp((T - tF - 0.45 - i * 0.14) / 0.35) : m.k(0.4 + i * 0.14, 0.35, E.out3)
          const ry = fs * 3.7 + rh * (i + 0.5)
          dot(c, fs * 2.5, ry, fs * 0.85 * (0.6 + 0.4 * kr), rgba(acc, 0.18 + 0.1 * kr))
          icon(c, ic, fs * 2.5, ry, fs * 0.95, shade(acc, -0.25), { lw: 2.2, a: 0.4 + 0.6 * kr })
          text(c, s, fs * 4.0, ry, { size: fs * 1.0, weight: 700, fam: ic === 'map-pin' ? 'sans' : 'num', color: rgba(INK, 0.5 + 0.4 * kr), align: 'left', maxW: CW - fs * 5.4 })
        })
      }
      c.restore()
    }
  }),
  motion({
    id: 'inf-did-you-know',
    name: '你知道吗 冷知识',
    cat: 'info',
    sec: 6,
    build: 2.4,
    note: '波普漫画风冷知识卡：亮黄色卡片、粗黑描边加硬投影，右下角渐变网点；左上一枚红色锯齿爆炸框「你知道吗？」带着弹跳砸进来，旁边一个大问号一直轻轻摇晃；正文是加粗黑字，关键数字单独用超大冲击字体 + 红色描边弹出在卡片里。冷知识科普、趣味知识、奇闻轶事、综艺感知识口播',
    params: [P.text('tag', '爆炸框', '你知道吗？'), P.text('num', '关键数字', '1/3'), P.text('numLabel', '数字说明', '的人生在睡觉'), P.text('body', '正文', '按每天睡 8 小时算，一个人活到 75 岁，大约要睡掉整整 25 年。'), P.accent('#FFD60A'), side(), ypos()],
    draw(m) {
      const { c, t } = m
      const yel = m.col('accent', '#FFD60A')
      const CW = IW(m, 0.4, 76)
      const fs = CW * 0.045
      const body = m.s('body')
      const bO = { size: fs * 1.12, weight: 800, fam: 'sans' as const, maxW: CW - fs * 3.2 }
      const nb = lineCount(c, body, bO)
      const hasNum = !!m.s('num')
      const CH = fs * 4.6 + (hasNum ? fs * 5.0 : 0) + nb * bO.size * 1.5 + fs * 1.6
      const x0 = IX(m, CW)
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.4, E.outBack)
      if (ka <= 0) return
      const lw = Math.max(2.5, fs * 0.22)
      c.save()
      c.translate(x0 + CW / 2, y0 + CH / 2)
      c.rotate(-0.025)
      c.scale(ka, ka)
      c.translate(-CW / 2, -CH / 2)
      fillRR(c, fs * 0.6, fs * 0.6, CW, CH, fs * 0.4, '#111111')
      fillRR(c, 0, 0, CW, CH, fs * 0.4, yel)
      const pat = staticPattern(c, 'inf-dyk-dots', `${Math.round(CW)}x${Math.round(CH)}`, CW, CH, (g) => {
        const st = Math.max(4, fs * 0.7)
        g.fillStyle = 'rgba(200,60,0,0.28)'
        for (let yy = 0; yy < CH; yy += st)
          for (let xx = (Math.round(yy / st) % 2) * st * 0.5; xx < CW; xx += st) {
            const d = clamp((xx / CW + yy / CH - 0.9) / 1.1)
            if (d <= 0) continue
            g.beginPath()
            g.arc(xx, yy, st * 0.42 * d, 0, Math.PI * 2)
            g.fill()
          }
      })
      if (pat) {
        c.save()
        rr(c, 0, 0, CW, CH, fs * 0.4)
        c.clip()
        c.fillStyle = pat
        c.fillRect(0, 0, CW, CH)
        c.restore()
      }
      strokeRR(c, 0, 0, CW, CH, fs * 0.4, '#111111', lw)
      // 爆炸框
      const kb = m.k(0.25, 0.45, E.outBack)
      if (kb > 0) {
        c.save()
        c.translate(fs * 4.6, fs * 0.6)
        c.rotate(-0.08)
        c.scale(kb, kb)
        const bw = fs * 5.2
        const bh = fs * 2.3
        c.beginPath()
        const N = 18
        for (let i = 0; i < N * 2; i++) {
          const a = (i / (N * 2)) * Math.PI * 2
          const r = i % 2 ? 0.78 : 1.08 + hash(i, 2) * 0.14
          const px = Math.cos(a) * bw * r
          const py = Math.sin(a) * bh * r
          if (i) c.lineTo(px, py)
          else c.moveTo(px, py)
        }
        c.closePath()
        c.fillStyle = '#EF233C'
        c.fill()
        c.strokeStyle = '#111111'
        c.lineWidth = lw
        c.lineJoin = 'round'
        c.stroke()
        text(c, m.s('tag'), 0, fs * 0.05, { size: fs * 1.35, weight: 900, fam: 'sans', color: '#FFFFFF', stroke: '#111111', sw: lw * 0.9, maxW: bw * 1.5 })
        c.restore()
      }
      // 大问号
      const kq = m.k(0.5, 0.5, E.outBack)
      if (kq > 0) {
        c.save()
        c.translate(CW - fs * 2.4, fs * 2.2)
        c.rotate(Math.sin(t * 2.4) * 0.16 + 0.15)
        c.scale(kq, kq)
        text(c, '?', fs * 0.25, fs * 0.25, { size: fs * 4.2, weight: 900, fam: 'sans', color: '#111111' })
        text(c, '?', 0, 0, { size: fs * 4.2, weight: 900, fam: 'sans', color: '#FFFFFF', stroke: '#111111', sw: fs * 0.3 })
        c.restore()
      }
      let yy = fs * 4.6
      if (hasNum) {
        const kn = m.k(0.7, 0.45, E.outBack)
        if (kn > 0) {
          c.save()
          c.translate(fs * 1.6, yy + fs * 2.2)
          c.scale(kn, kn)
          const nw = text(c, m.s('num'), 0, 0, { size: fs * 4.4, weight: 900, fam: 'impact', color: '#EF233C', stroke: '#111111', sw: lw * 1.2, align: 'left' })
          text(c, m.s('numLabel'), nw + fs * 0.8, fs * 0.6, { size: fs * 1.25, weight: 900, fam: 'sans', color: '#111111', align: 'left', maxW: CW - nw - fs * 4 })
          c.restore()
        }
        yy += fs * 5.0
      }
      para(c, body, fs * 1.6, yy + bO.size * 0.5, { ...bO, color: '#111111', align: 'left', lh: 1.5, reveal: m.k(1.0, 0.9, E.lin) })
      c.restore()
    }
  }),
  motion({
    id: 'inf-on-this-day',
    name: '历史上的今天',
    cat: 'info',
    sec: 7,
    build: 3.0,
    note: '「历史上的今天」时间回溯卡：深青色卡片顶部写日期，中间一组里程表式的年份数字从今年开始一位一位地往回滚（个位转得最快、千位最慢），滚到目标年份时依次「咔」地定住；下面一根年代时间轴，小圆标随着年份一起从右往左滑到对应位置；最后浮现事件标题和一句说明。历史科普、纪念日、「XX 年的今天发生了什么」',
    params: [P.text('date', '日期', '10 月 3 日'), P.text('from', '起始年份', '2025'), P.text('text', '目标年份', '1990'), P.text('title', '事件', '两德正式统一'), P.text('body', '说明', '分裂 41 年的东西德在这一天重新合并为一个国家，柏林墙倒塌不到一年。'), P.accent('#5EEAD4'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const acc = m.col('accent', '#5EEAD4')
      const CW = IW(m, 0.4, 76)
      const fs = CW * 0.045
      const body = m.s('body')
      const bO = { size: fs * 0.98, weight: 500, fam: 'sans' as const, maxW: CW - fs * 3 }
      const nb = body ? lineCount(c, body, bO) : 0
      const CH = fs * 17.2 + nb * bO.size * 1.55
      const x0 = IX(m, CW)
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      const fromS = m.s('from').replace(/\D/g, '').slice(0, 4).padStart(4, '0')
      const toS = m.s('text').replace(/\D/g, '').slice(0, 4).padStart(4, '0')
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(0, (1 - ka) * u * 5)
      card(c, x0, y0, CW, CH, fs * 1, lin(c, x0, y0, x0 + CW, y0 + CH, ['#0F2E2E', '#0A1A1E']))
      icon(c, 'history', x0 + fs * 1.9, y0 + fs * 2.0, fs * 1.3, acc, { lw: 2 })
      text(c, `历史上的今天 · ${m.s('date')}`, x0 + fs * 3.2, y0 + fs * 2.0, { size: fs * 1.0, weight: 800, fam: 'sans', ls: fs * 0.1, color: rgba('#FFFFFF', 0.85), align: 'left', maxW: CW - fs * 4.6 })
      // 里程表
      const dW = fs * 3.4
      const dH = fs * 5.0
      const gap = fs * 0.35
      const tot = dW * 4 + gap * 3
      const ox = x0 + (CW - tot) / 2
      const oy = y0 + fs * 3.8
      for (let i = 0; i < 4; i++) {
        const a = Number(fromS[i])
        const b = Number(toS[i])
        const turns = [0, 1, 2, 4][i]
        const steps = turns * 10 + ((a - b + 10) % 10)
        const kd = m.k(0.4, 1.2 + i * 0.35, E.io3)
        const off = steps * kd
        const base = Math.floor(off)
        const fr = off - base
        const dx = ox + i * (dW + gap)
        fillRR(c, dx, oy, dW, dH, fs * 0.5, lin(c, 0, oy, 0, oy + dH, ['#061012', '#13292B', '#061012']))
        c.save()
        c.beginPath()
        c.rect(dx, oy, dW, dH)
        c.clip()
        for (let j = 0; j < 2; j++) {
          const dg = (((a - base - j) % 10) + 10) % 10
          text(c, String(dg), dx + dW / 2, oy + dH / 2 + (j - fr) * dH, { size: dH * 0.72, weight: 800, fam: 'num', color: kd >= 1 ? acc : '#F5F1E6' })
        }
        c.fillStyle = lin(c, 0, oy, 0, oy + dH, ['rgba(0,0,0,0.65)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.65)'])
        c.fillRect(dx, oy, dW, dH)
        c.restore()
        fillRR(c, dx, oy + dH / 2 - 0.5, dW, 1, 0, 'rgba(0,0,0,0.5)')
        strokeRR(c, dx, oy, dW, dH, fs * 0.5, rgba(kd >= 1 ? acc : '#FFFFFF', kd >= 1 ? 0.6 : 0.14), 1)
      }
      // 年代轴
      const fy = Number(fromS)
      const ty = Number(toS)
      const lo = Math.min(fy, ty)
      const hi = Math.max(fy, ty)
      const span = Math.max(1, hi - lo)
      const L0 = Math.floor((lo - span * 0.15) / 10) * 10
      const H0 = Math.ceil((hi + span * 0.05) / 10) * 10
      const ax = x0 + fs * 1.6
      const aw = CW - fs * 3.2
      const ay = oy + dH + fs * 2.0
      fillRR(c, ax, ay - fs * 0.08, aw, fs * 0.16, fs * 0.08, rgba('#FFFFFF', 0.18))
      const nT = 5
      for (let i = 0; i <= nT; i++) {
        const yv = Math.round(lerp(L0, H0, i / nT))
        const tx = ax + (aw * i) / nT
        fillRR(c, tx - 0.5, ay - fs * 0.35, 1, fs * 0.7, 0, rgba('#FFFFFF', 0.3))
        text(c, String(yv), tx, ay + fs * 1.1, { size: fs * 0.82, weight: 600, fam: 'num', color: rgba('#FFFFFF', 0.45) })
      }
      const km = m.k(0.4, 2.0, E.io3)
      const yNow = lerp(fy, ty, km)
      const mxp = ax + aw * clamp((yNow - L0) / Math.max(1, H0 - L0))
      fillRR(c, Math.min(mxp, ax + aw * clamp((fy - L0) / (H0 - L0))), ay - fs * 0.08, Math.abs(ax + aw * clamp((fy - L0) / (H0 - L0)) - mxp), fs * 0.16, 0, acc)
      glow(c, mxp, ay, fs * 1.2, acc, 0.5)
      dot(c, mxp, ay, fs * 0.38, '#FFFFFF')
      // 事件
      const ke = m.k(1.8 + 0.35 * 3, 0.5, E.out3)
      const ey = ay + fs * 3.0
      text(c, m.s('title'), x0 + fs * 1.6, ey, { size: fs * 1.45, weight: 900, fam: 'sans', color: '#FFFFFF', align: 'left', a: ke, maxW: CW - fs * 3.2 })
      if (body) para(c, body, x0 + fs * 1.6, ey + fs * 2.0, { ...bO, color: rgba('#FFFFFF', 0.7), align: 'left', lh: 1.55, a: m.k(2.9, 0.5, E.out3) })
      c.restore()
    }
  }),
  motion({
    id: 'inf-acronym',
    name: '缩写拆解',
    cat: 'info',
    sec: 7,
    build: 3.0,
    note: '缩写词逐字母拆开讲：一排大号字母方块依次翻落出现，然后每个字母方块下面垂下一根细线，展开成完整的英文单词（首字母用强调色）+ 中文意思；最后底部一条强调色横条写出完整释义，字母方块同时轻轻跳一下。专业术语解释（GDP、AI、ESG、KPI、CPU）、行业黑话科普、英语学习',
    params: [P.text('text', '缩写', 'GDP'), P.text('words', '拆解（| 分隔，单词：中文）', 'Gross：总的|Domestic：国内的|Product：产值'), P.text('full', '完整释义', '国内生产总值'), P.accent('#F59E0B'), side(), ypos()],
    draw(m) {
      const { c, u, T } = m
      const acc = m.col('accent', '#F59E0B')
      const CW = IW(m, 0.46, 86)
      const fs = CW * 0.04
      const letters = Array.from(m.s('text').replace(/\s+/g, '')).slice(0, 6)
      const n = Math.max(1, letters.length)
      const words = m
        .s('words')
        .split('|')
        .map((s) => s.trim())
      const full = m.s('full')
      const colW = (CW - fs * 2.4) / n
      const box = Math.min(colW * 0.62, fs * 5.2)
      const CH = fs * 2.2 + box + fs * 7.6 + (full ? fs * 3.6 : 0)
      const x0 = IX(m, CW)
      const y0 = IY(m) - CH / 2
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(0, (1 - ka) * u * 5)
      glass(c, x0, y0, CW, CH, fs * 1.2, { a: 0.86 })
      const by = y0 + fs * 1.6
      const tFull = 0.6 + n * 0.15 + 0.6 + n * 0.3
      letters.forEach((ch, i) => {
        const cx = x0 + fs * 1.2 + colW * (i + 0.5)
        const kl = m.k(0.3 + i * 0.15, 0.5, E.outBack)
        if (kl <= 0) return
        const hop = T > tFull ? Math.max(0, Math.sin((T - tFull - i * 0.07) * 9)) * Math.exp(-(T - tFull) * 4) * fs * 0.8 : 0
        c.save()
        c.translate(cx, by + box / 2 - hop)
        c.scale(1, kl)
        fillRR(c, -box / 2, -box / 2, box, box, fs * 0.6, lin(c, 0, -box / 2, 0, box / 2, [mixColor(acc, '#FFFFFF', 0.2), shade(acc, -0.2)]))
        text(c, ch.toUpperCase(), 0, box * 0.04, { size: box * 0.66, weight: 900, fam: 'en', color: onColor(acc) })
        c.restore()
        const w = words[i] ?? ''
        const ci = w.search(/[:：]/)
        const en = ci > 0 ? w.slice(0, ci).trim() : w
        const zh = ci > 0 ? w.slice(ci + 1).trim() : ''
        const kd = m.k(0.6 + n * 0.15 + i * 0.3, 0.5, E.out3)
        if (kd > 0 && en) {
          const ly0 = by + box + fs * 0.3
          fillRR(c, cx - 0.75, ly0, 1.5, fs * 1.4 * kd, 0, rgba(acc, 0.8))
          dot(c, cx, ly0 + fs * 1.4 * kd, fs * 0.2, acc)
          const wy = ly0 + fs * 3.0
          const head = Array.from(en)[0] ?? ''
          const rest = en.slice(head.length)
          const eO = { size: fs * 1.25, weight: 800, fam: 'en' as const }
          let es = eO.size
          const ew = measure(c, en, eO)
          if (ew > colW - fs * 0.6) es = (eO.size * (colW - fs * 0.6)) / ew
          const hw = measure(c, head, { ...eO, size: es })
          const tw = measure(c, en, { ...eO, size: es })
          c.save()
          c.globalAlpha *= kd
          c.translate(0, (1 - kd) * -fs)
          text(c, head, cx - tw / 2, wy, { ...eO, size: es, color: acc, align: 'left' })
          text(c, rest, cx - tw / 2 + hw, wy, { ...eO, size: es, color: '#FFFFFF', align: 'left' })
          if (zh) text(c, zh, cx, wy + fs * 1.9, { size: fs * 0.98, weight: 600, fam: 'sans', color: rgba('#FFFFFF', 0.7), maxW: colW - fs * 0.4 })
          c.restore()
        }
      })
      if (full) {
        const kf = m.k(tFull, 0.5, E.out3)
        const fy = y0 + CH - fs * 2.4
        if (kf > 0) {
          fillRR(c, x0 + fs * 1.2, fy - fs * 1.3, (CW - fs * 2.4) * kf, fs * 2.6, fs * 0.6, rgba(acc, 0.18))
          fillRR(c, x0 + fs * 1.2, fy - fs * 1.3, fs * 0.3, fs * 2.6, fs * 0.15, acc)
        }
        text(c, `= ${full}`, x0 + CW / 2, fy, { size: fs * 1.35, weight: 900, fam: 'sans', color: '#FFFFFF', a: kf, maxW: CW - fs * 4 })
      }
      c.restore()
    }
  })
  // C-NEXT
]

export const INFO: MotionAssetDef[] = [...INFO_A, ...INFO_B, ...INFO_C]
