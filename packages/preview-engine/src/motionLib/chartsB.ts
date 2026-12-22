/**
 * 数据图表 · 第二组：散点回归 / 气泡 / 热力 / 日历热力 / 漏斗 / 仪表盘 / 活动圆环 / 瀑布 /
 * K 线 / 箱线 / 直方分布 / 子弹图 / 矩形树图 / 桑基图。
 */
import type { MotionAssetDef } from '../motion'
import { mutedOf, pct } from './chartsA'
import { bar, chartFrame, chartParams, gridY, gutterFor, niceTicks, rowsDecimals, tickLabel, valueTag, xLabels, zeroTicks, type Frame, type Rect } from './chart'
import {
  E,
  P,
  TAU,
  clamp,
  dot,
  fillRR,
  fmtNum,
  icon,
  lerp,
  lin,
  line,
  measure,
  mixColor,
  motion,
  onColor,
  parseNums,
  parseRows,
  polyline,
  rgba,
  rng,
  shade,
  smoothPts,
  spring,
  strokeRR,
  text,
  type M,
  type Pt
} from './kit'

/** 横轴刻度标签 + 竖网格 */
function gridX(m: M, f: Frame, t: { lo: number; hi: number; ticks: number[]; step: number }, r: Rect, k: number): (v: number) => number {
  const { c, u } = m
  const map = (v: number): number => r.x + ((v - t.lo) / (t.hi - t.lo || 1)) * r.w
  t.ticks.forEach((v, i) => {
    const ki = clamp(k * (t.ticks.length + 2) - i)
    if (ki <= 0) return
    const x = map(v)
    c.globalAlpha = m.A * ki
    line(c, x, r.y, x, r.y + r.h, f.th.grid, Math.max(1, u * 0.1))
    text(c, tickLabel(v, t.step), x, r.y + r.h + f.fs * 1.1, { size: f.fs * 0.9, weight: 500, fam: 'num', color: f.th.faint, shadow: f.halo, blur: u * 0.5 })
  })
  c.globalAlpha = m.A
  return map
}

/** 轴标题（横轴在右下，纵轴在左上） */
function axisTitles(m: M, f: Frame, r: Rect, xt: string, yt: string, k: number): void {
  const { c, u } = m
  if (xt) text(c, xt, r.x + r.w, r.y + r.h + f.fs * 2.5, { size: f.fs * 0.86, weight: 600, color: f.th.sub, align: 'right', a: k, shadow: f.halo, blur: u * 0.5 })
  if (yt) text(c, yt, r.x, r.y - f.fs * 1.1, { size: f.fs * 0.86, weight: 600, color: f.th.sub, align: 'left', a: k, shadow: f.halo, blur: u * 0.5 })
}

/** 默认 K 线数据：程序生成（确定性），写成和用户格式一样的串 */
const CANDLE_DEFAULT = (() => {
  const R = rng(20240918)
  let p = 31.6
  const out: string[] = []
  for (let i = 0; i < 28; i++) {
    const o = p + (R() - 0.5) * 0.4
    const drift = i < 9 ? -0.18 : i < 19 ? 0.42 : -0.08
    const cl = Math.max(5, o + drift + (R() - 0.5) * 1.6)
    const hi = Math.max(o, cl) + R() * 0.9
    const lo = Math.min(o, cl) - R() * 0.9
    const vol = 60 + R() * 90 + Math.abs(cl - o) * 40
    out.push(`${i < 20 ? `9/${i + 3}` : `10/${i - 19}`}:${o.toFixed(2)}/${hi.toFixed(2)}/${lo.toFixed(2)}/${cl.toFixed(2)}/${vol.toFixed(0)}`)
    p = cl
  }
  return out.join('; ')
})()

/** 默认日历数据：26 周的每日次数（确定性） */
const CALENDAR_DEFAULT = (() => {
  const R = rng(77)
  const out: number[] = []
  for (let i = 0; i < 182; i++) {
    const wk = i % 7
    const trend = 0.35 + (i / 182) * 0.5
    const v = R() < 0.14 ? 0 : Math.round((R() * 6 + (wk >= 5 ? 3 : 0)) * trend * 1.6)
    out.push(v)
  }
  return out.join(',')
})()

function squarify(vals: number[], rect: Rect): Rect[] {
  const total = vals.reduce((a, b) => a + b, 0) || 1
  const areas = vals.map((v) => (v / total) * rect.w * rect.h)
  const out: Rect[] = []
  let r = { ...rect }
  let i = 0
  const worst = (row: number[], side: number): number => {
    const s = row.reduce((a, b) => a + b, 0)
    const mx = Math.max(...row)
    const mn = Math.min(...row)
    return Math.max((side * side * mx) / (s * s), (s * s) / (side * side * mn))
  }
  while (i < areas.length) {
    const side = Math.min(r.w, r.h)
    let row = [areas[i]]
    let j = i + 1
    while (j < areas.length && worst([...row, areas[j]], side) <= worst(row, side)) {
      row = [...row, areas[j]]
      j++
    }
    const s = row.reduce((a, b) => a + b, 0)
    if (r.w >= r.h) {
      const cw = s / r.h
      let cy = r.y
      for (const a of row) {
        const ch = a / cw
        out.push({ x: r.x, y: cy, w: cw, h: ch })
        cy += ch
      }
      r = { x: r.x + cw, y: r.y, w: r.w - cw, h: r.h }
    } else {
      const ch = s / r.w
      let cx = r.x
      for (const a of row) {
        const cw = a / ch
        out.push({ x: cx, y: r.y, w: cw, h: ch })
        cx += cw
      }
      r = { x: r.x, y: r.y + ch, w: r.w, h: r.h - ch }
    }
    i = j
  }
  return out
}

export const CHARTS_B: MotionAssetDef[] = [
  motion({
    id: 'ch-scatter',
    name: '散点回归图',
    cat: 'chart',
    sec: 6.5,
    build: 2.8,
    note: '两个变量的关系：散点逐个落下，最小二乘回归线画出来并标 R²，离线最远的点自动标名字。数据写 `名称:横轴值/纵轴值`',
    params: chartParams({
      title: '收入越高，花得越多？',
      sub: '各城市人均可支配收入 vs 人均消费支出',
      data: '上海:8.4/5.2, 北京:8.2/4.9, 深圳:7.4/4.8, 杭州:7.3/4.6, 广州:7.6/4.7, 南京:7.1/3.9, 苏州:7.0/4.2, 成都:5.3/3.4, 武汉:5.6/3.6, 西安:4.8/3.1, 长沙:6.2/4.4, 郑州:4.6/2.9, 沈阳:5.0/3.5, 昆明:4.9/3.4',
      dataLabel: '数据（名称:横轴/纵轴）',
      unit: '万元',
      source: '各地统计公报',
      accent: '#F59E0B',
      extra: [P.text('xt', '横轴标题', '人均可支配收入 →'), P.text('yt', '纵轴标题', '↑ 人均消费支出'), P.flag('fit', '画回归线', true)]
    }),
    draw(m) {
      const f = chartFrame(m)
      const rows = parseRows(m.s('data')).filter((r) => r.vs.length >= 2).slice(0, 40)
      if (rows.length < 2) return
      const { c, u } = m
      const xs = rows.map((r) => r.vs[0])
      const ys = rows.map((r) => r.vs[1])
      const tx = niceTicks(Math.min(...xs) - (Math.max(...xs) - Math.min(...xs)) * 0.08, Math.max(...xs) + (Math.max(...xs) - Math.min(...xs)) * 0.08, 5)
      const ty = niceTicks(Math.min(...ys) - (Math.max(...ys) - Math.min(...ys)) * 0.1, Math.max(...ys) + (Math.max(...ys) - Math.min(...ys)) * 0.1, 5)
      const gut = gutterFor(m, ty, f.fs)
      const r = { x: f.x + gut, y: f.y + f.fs * 1.6, w: f.w - gut - u, h: f.h - f.fs * 1.6 - f.fs * 3.6 }
      const kg = m.k(0.3, 0.9, E.out2)
      const Y = gridY(m, f, ty, r, { k: kg, dash: true })
      const X = gridX(m, f, tx, r, kg)
      axisTitles(m, f, r, m.s('xt'), m.s('yt'), m.k(0.6, 0.5))
      // 最小二乘
      const n = rows.length
      const mx = xs.reduce((a, b) => a + b, 0) / n
      const my = ys.reduce((a, b) => a + b, 0) / n
      let sxy = 0
      let sxx = 0
      let syy = 0
      for (let i = 0; i < n; i++) {
        sxy += (xs[i] - mx) * (ys[i] - my)
        sxx += (xs[i] - mx) ** 2
        syy += (ys[i] - my) ** 2
      }
      const b = sxx ? sxy / sxx : 0
      const a = my - b * mx
      const r2 = sxx && syy ? (sxy * sxy) / (sxx * syy) : 0
      const order = rows.map((_, i) => i).sort((p, q) => xs[p] - xs[q])
      const resid = rows.map((_, i) => Math.abs(ys[i] - (a + b * xs[i])))
      const far = resid.indexOf(Math.max(...resid))
      const top = ys.indexOf(Math.max(...ys))
      order.forEach((i, j) => {
        const k = m.k(0.6 + j * 0.06, 0.5, E.outBack)
        if (k <= 0) return
        const px = X(xs[i])
        const py = Y(ys[i]) - (1 - clamp(k)) * u * 4
        const hot = i === far || i === top
        dot(c, px, py, u * (hot ? 1.25 : 0.95) * k, rgba(hot ? f.acc : f.th.ink, hot ? 1 : 0.62))
        if (hot || n <= 16) {
          text(c, rows[i].label, px + u * 1.6, py - u * 0.2, { size: f.fs * (hot ? 0.92 : 0.78), weight: hot ? 800 : 500, color: hot ? f.acc : f.th.sub, align: 'left', a: m.k(1.4 + j * 0.03, 0.4), shadow: f.halo, blur: u * 0.5 })
        }
      })
      if (m.b('fit', true)) {
        const kf = m.k(1.5, 1.0, E.io3)
        const x0 = tx.lo
        const x1 = tx.hi
        const p0: Pt = [X(x0), Y(a + b * x0)]
        const p1: Pt = [X(x1), Y(a + b * x1)]
        c.save()
        c.beginPath()
        c.rect(r.x, r.y, r.w, r.h)
        c.clip()
        c.setLineDash([u * 1.1, u * 0.7])
        polyline(c, [p0, p1], kf, f.acc, u * 0.38)
        c.restore()
        const kr = m.k(2.3, 0.5)
        if (kr > 0) {
          const s = `R² = ${r2.toFixed(2)}`
          const tw = measure(c, s, { size: f.fs, weight: 800, fam: 'num' }) + u * 2.4
          m.alpha(kr)
          fillRR(c, r.x + u, r.y + u, tw, f.fs * 1.9, u * 0.6, rgba(f.acc, 0.16))
          strokeRR(c, r.x + u, r.y + u, tw, f.fs * 1.9, u * 0.6, rgba(f.acc, 0.6), Math.max(1, u * 0.12))
          text(c, s, r.x + u + tw / 2, r.y + u + f.fs * 0.95, { size: f.fs, weight: 800, fam: 'num', color: f.acc })
          m.alpha(1)
        }
      }
    }
  }),

  motion({
    id: 'ch-bubble',
    name: '气泡图',
    cat: 'chart',
    sec: 6.5,
    build: 2.8,
    note: '三个维度一张图：横轴、纵轴 + 气泡面积（按平方根换算半径，面积才准）。大气泡里直接写名字。数据写 `名称:横/纵/大小`',
    params: chartParams({
      title: '各品类：增速 × 利润率 × 规模',
      sub: '气泡面积 = 年销售额',
      data: '美妆:18/42/320, 家电:6/18/860, 食品:9/24/540, 服饰:12/36/610, 母婴:15/31/280, 数码:8/15/720, 宠物:26/38/150, 运动:21/33/240',
      dataLabel: '数据（名称:横轴/纵轴/大小）',
      unit: '亿元',
      source: '电商平台数据',
      accent: '#14B8A6',
      extra: [P.text('xt', '横轴标题', '年增速 % →'), P.text('yt', '纵轴标题', '↑ 毛利率 %')]
    }),
    draw(m) {
      const f = chartFrame(m)
      const rows = parseRows(m.s('data')).filter((r) => r.vs.length >= 3).slice(0, 16)
      if (!rows.length) return
      const { c, u } = m
      const xs = rows.map((r) => r.vs[0])
      const ys = rows.map((r) => r.vs[1])
      const ss = rows.map((r) => Math.max(0, r.vs[2]))
      const span = (a: number[]): number => Math.max(...a) - Math.min(...a) || 1
      const tx = niceTicks(Math.min(...xs) - span(xs) * 0.15, Math.max(...xs) + span(xs) * 0.15, 5)
      const ty = niceTicks(Math.min(...ys) - span(ys) * 0.18, Math.max(...ys) + span(ys) * 0.18, 5)
      const gut = gutterFor(m, ty, f.fs)
      const r = { x: f.x + gut, y: f.y + f.fs * 1.6, w: f.w - gut - u, h: f.h - f.fs * 1.6 - f.fs * 3.6 }
      const kg = m.k(0.3, 0.9, E.out2)
      const Y = gridY(m, f, ty, r, { k: kg, dash: true })
      const X = gridX(m, f, tx, r, kg)
      axisTitles(m, f, r, m.s('xt'), m.s('yt'), m.k(0.6, 0.5))
      const smax = Math.max(...ss, 1e-9)
      const Rmax = Math.min(r.w, r.h) * 0.17
      const order = rows.map((_, i) => i).sort((a, b) => ss[b] - ss[a])
      c.save()
      c.beginPath()
      c.rect(r.x, r.y, r.w, r.h)
      c.clip()
      order.forEach((i, j) => {
        const k = m.k(0.6 + j * 0.1, 0.8, E.outBack)
        if (k <= 0) return
        const rad = Math.sqrt(ss[i] / smax) * Rmax * k
        const col = f.pal[j % f.pal.length]
        const px = X(xs[i])
        const py = Y(ys[i])
        c.fillStyle = rgba(col, 0.55)
        c.beginPath()
        c.arc(px, py, Math.max(0, rad), 0, TAU)
        c.fill()
        c.strokeStyle = col
        c.lineWidth = Math.max(1, u * 0.22)
        c.stroke()
      })
      c.restore()
      order.forEach((i, j) => {
        const kl = m.k(1.3 + j * 0.08, 0.4)
        const rad = Math.sqrt(ss[i] / smax) * Rmax
        const inside = rad > measure(c, rows[i].label, { size: f.fs * 0.9, weight: 700 }) * 0.6
        text(c, rows[i].label, X(xs[i]) + (inside ? 0 : rad + u * 0.8), Y(ys[i]) - (inside ? f.fs * 0.35 : 0), { size: f.fs * 0.9, weight: 700, color: inside ? '#FFFFFF' : f.th.ink, align: inside ? 'center' : 'left', a: kl, shadow: inside ? 'rgba(0,0,0,0.45)' : f.halo, blur: u * 0.6 })
        if (inside) text(c, fmtNum(ss[i]), X(xs[i]), Y(ys[i]) + f.fs * 0.6, { size: f.fs * 0.78, weight: 700, fam: 'num', color: 'rgba(255,255,255,0.86)', a: kl, shadow: 'rgba(0,0,0,0.4)', blur: u * 0.5 })
      })
    }
  }),

  motion({
    id: 'ch-heatmap',
    name: '热力图',
    cat: 'chart',
    sec: 6.5,
    build: 2.6,
    note: '行 × 列的强度矩阵（星期 × 时段 / 地区 × 月份）：色块按对角线波浪依次亮起，最热一格描边标数，底下有色阶图例。每行写 `周一:3/5/8/...`，列名在「列标签」里',
    params: chartParams({
      title: '直播间在线人数热力',
      sub: '近 4 周 · 按星期与时段（千人）',
      data: '周一:2/3/6/9/8/12/18/14, 周二:2/3/5/8/9/11/17/13, 周三:2/4/6/9/10/12/19/15, 周四:3/4/6/10/9/13/21/16, 周五:3/5/7/11/12/16/26/22, 周六:5/8/11/14/15/19/31/27, 周日:5/9/12/15/14/18/29/20',
      unit: '千人',
      source: '直播后台',
      accent: '#EF4444',
      extra: [P.text('cols', '列标签（/ 分隔）', '8时/10时/12时/14时/16时/18时/20时/22时')]
    }),
    draw(m) {
      const f = chartFrame(m)
      const rows = parseRows(m.s('data')).slice(0, 12)
      if (!rows.length) return
      const { c, u } = m
      const cols = m.s('cols').split(/[/／,，;；|、]+/).map((s) => s.trim()).filter(Boolean)
      const nc = Math.max(1, Math.max(...rows.map((r) => r.vs.length)))
      const nr = rows.length
      const labW = Math.max(...rows.map((r) => measure(c, r.label, { size: f.fs, weight: 600 }))) + u * 1.6
      const legendH = f.fs * 2.6
      const gw = f.w - labW
      const gh = f.h - f.fs * 2 - legendH
      const cell = Math.min(gw / nc, gh / nr)
      const x0 = f.x + labW + (gw - cell * nc) / 2
      const y0 = f.y + f.fs * 1.8
      const all = rows.flatMap((r) => r.vs)
      const lo = Math.min(...all)
      const hi = Math.max(...all)
      const light = f.th.id === 'light'
      const base = light ? '#F1EEE7' : '#1D2230'
      const colorOf = (v: number): string => {
        const t = (v - lo) / (hi - lo || 1)
        return t < 0.5 ? mixColor(base, mixColor(f.acc, '#FFD166', 0.55), t * 2) : mixColor(mixColor(f.acc, '#FFD166', 0.55), f.acc, (t - 0.5) * 2)
      }
      let hot = [0, 0]
      rows.forEach((row, i) =>
        row.vs.forEach((v, j) => {
          if (v > rows[hot[0]].vs[hot[1]]) hot = [i, j]
        })
      )
      rows.forEach((row, i) => {
        text(c, row.label, x0 - u * 1.2, y0 + cell * (i + 0.5), { size: f.fs, weight: 600, color: f.th.sub, align: 'right', a: m.k(0.3 + i * 0.04, 0.4), shadow: f.halo, blur: u * 0.5 })
        for (let j = 0; j < nc; j++) {
          const v = row.vs[j] ?? 0
          const k = m.k(0.5 + (i + j) * 0.055, 0.45, E.out2)
          if (k <= 0) continue
          const s = cell * (0.9 + 0.1 * k)
          const gx = x0 + cell * j + (cell - s) / 2 + cell * 0.04
          const gy = y0 + cell * i + (cell - s) / 2 + cell * 0.04
          m.alpha(k)
          fillRR(c, gx, gy, s - cell * 0.08, s - cell * 0.08, cell * 0.12, colorOf(v))
          if (cell > f.fs * 1.9 && (i !== hot[0] || j !== hot[1])) text(c, fmtNum(v), gx + (s - cell * 0.08) / 2, gy + (s - cell * 0.08) / 2, { size: Math.min(f.fs * 0.82, cell * 0.36), weight: 600, fam: 'num', color: onColor(colorOf(v), 'rgba(20,22,28,0.7)', 'rgba(255,255,255,0.78)') })
        }
      })
      m.alpha(1)
      cols.slice(0, nc).forEach((label, j) => text(c, label, x0 + cell * (j + 0.5), y0 - f.fs * 0.8, { size: f.fs * 0.82, weight: 500, color: f.th.faint, maxW: cell * 1.05, a: m.k(0.4 + j * 0.03, 0.4), shadow: f.halo, blur: u * 0.5 }))
      const kh = m.k(1.9, 0.5, E.outBack)
      if (kh > 0) {
        const hx = x0 + cell * hot[1]
        const hy = y0 + cell * hot[0]
        strokeRR(c, hx - u * 0.1, hy - u * 0.1, cell + u * 0.2, cell + u * 0.2, cell * 0.16, f.th.ink, u * 0.35 * clamp(kh))
        valueTag(m, fmtNum(rows[hot[0]].vs[hot[1]]), hx + cell / 2, hy - u * 0.2, f.th.ink, kh, { fg: f.th.id === 'light' ? '#FFFFFF' : '#12151C' })
      }
      // 色阶
      const ly = y0 + cell * nr + legendH * 0.55
      const lw = Math.min(cell * nc * 0.5, u * 30)
      const lx = x0 + cell * nc - lw
      const kl = m.k(1.2, 0.5)
      m.alpha(kl)
      const g = c.createLinearGradient(lx, 0, lx + lw, 0)
      for (let s = 0; s <= 8; s++) g.addColorStop(s / 8, colorOf(lo + ((hi - lo) * s) / 8))
      fillRR(c, lx, ly - u * 0.6, lw, u * 1.2, u * 0.6, g)
      text(c, fmtNum(lo), lx - u * 1, ly, { size: f.fs * 0.8, weight: 600, fam: 'num', color: f.th.faint, align: 'right' })
      text(c, fmtNum(hi), lx + lw + u * 1, ly, { size: f.fs * 0.8, weight: 600, fam: 'num', color: f.th.faint, align: 'left' })
      m.alpha(1)
    }
  }),

  motion({
    id: 'ch-calendar',
    name: '日历热力图',
    cat: 'chart',
    sec: 6,
    build: 2.5,
    note: '半年每天一格（GitHub 贡献墙样式），按周从左到右点亮；右上角统计累计次数和最长连续天数。打卡 / 更新频率 / 训练记录用。数据是每天的数值，逗号分隔（留空用示例）',
    params: chartParams({
      title: '半年创作打卡记录',
      sub: '每天发布 / 剪辑的条数',
      data: CALENDAR_DEFAULT,
      dataLabel: '每日数值（逗号分隔，按时间顺序）',
      unit: '条',
      source: '个人创作日志',
      accent: '#22C55E',
      extra: [P.text('start', '起始月份（数字）', '4'), P.text('statLabel', '统计说明', '累计')]
    }),
    draw(m) {
      const f = chartFrame(m)
      let vals = parseNums(m.s('data'))
      if (vals.length < 7) vals = parseNums(CALENDAR_DEFAULT)
      vals = vals.slice(-371)
      const { c, u } = m
      const weeks = Math.ceil(vals.length / 7)
      const labW = f.fs * 1.8
      // 整块（月份行 + 7 行格子 + 三个统计数）在绘图区里垂直居中
      const statsH = f.fs * 4.6
      const cell = Math.min((f.w - labW) / weeks, (f.h - f.fs * 1.8 - statsH) / 7)
      const blockH = f.fs * 1.8 + cell * 7 + statsH
      const gx = f.x + labW + (f.w - labW - cell * weeks) / 2
      const gy = f.y + (f.h - blockH) / 2 + f.fs * 1.8
      const max = Math.max(...vals, 1)
      const light = f.th.id === 'light'
      const steps = [light ? '#EBE6DC' : '#232937', mixColor(f.acc, light ? '#EBE6DC' : '#232937', 0.7), mixColor(f.acc, light ? '#EBE6DC' : '#232937', 0.45), mixColor(f.acc, light ? '#EBE6DC' : '#232937', 0.2), f.acc]
      const level = (v: number): number => (v <= 0 ? 0 : Math.min(4, 1 + Math.floor((v / max) * 3.999)))
      for (let i = 0; i < vals.length; i++) {
        const wk = Math.floor(i / 7)
        const d = i % 7
        const k = m.k(0.5 + wk * 0.045 + d * 0.01, 0.35, E.out2)
        if (k <= 0) continue
        const s = (cell * 0.84) * (0.6 + 0.4 * k)
        const cx = gx + cell * wk + cell / 2
        const cy = gy + cell * d + cell / 2
        m.alpha(k)
        fillRR(c, cx - s / 2, cy - s / 2, s, s, s * 0.22, steps[level(vals[i])])
      }
      m.alpha(1)
      const kl = m.k(0.4, 0.5)
        ;['一', '三', '五'].forEach((d, i) => text(c, d, gx - u * 1.1, gy + cell * (i * 2 + 0.5), { size: f.fs * 0.78, weight: 500, color: f.th.faint, align: 'right', a: kl, shadow: f.halo, blur: u * 0.4 }))
      const startMonth = Math.max(1, Math.min(12, Math.round(Number(m.s('start', '4')) || 4)))
      for (let mo = 0; mo * 4.35 < weeks; mo++) {
        const wx = gx + cell * mo * 4.35
        text(c, `${((startMonth - 1 + mo) % 12) + 1}月`, wx, gy - f.fs * 0.9, { size: f.fs * 0.8, weight: 600, color: f.th.faint, align: 'left', a: kl, shadow: f.halo, blur: u * 0.4 })
      }
      // 统计
      const total = vals.reduce((a, b) => a + b, 0)
      let best = 0
      let run = 0
      for (const v of vals) {
        run = v > 0 ? run + 1 : 0
        best = Math.max(best, run)
      }
      const active = vals.filter((v) => v > 0).length
      const ks = m.k(1.6, 0.9, E.out3)
      // 色阶：少 □□□□■ 多（格子下方右对齐）
      const legendY = gy + cell * 7 + f.fs * 0.95
      const lx = gx + cell * weeks
      const kl2 = m.k(1.2, 0.4)
      m.alpha(kl2)
      text(c, '多', lx, legendY, { size: f.fs * 0.74, weight: 600, color: f.th.faint, align: 'right' })
      const ls = cell * 0.66
      steps.forEach((col, i) => fillRR(c, lx - f.fs * 1.3 - (5 - i) * ls * 1.25, legendY - ls / 2, ls, ls, ls * 0.22, col))
      text(c, '少', lx - f.fs * 1.3 - 5 * ls * 1.25 - u * 0.6, legendY, { size: f.fs * 0.74, weight: 600, color: f.th.faint, align: 'right' })
      m.alpha(1)
      // 三个统计数
      const stats: Array<[string, string, string]> = [
        [m.s('statLabel', '累计'), fmtNum(total * ks), f.th.ink],
        ['活跃天数', `${Math.round(active * ks)}`, f.th.ink],
        ['最长连续', `${Math.round(best * ks)} 天`, f.acc]
      ]
      const sw = (cell * weeks) / 3
      const sy = gy + cell * 7 + f.fs * 2.2 + f.fs * 1.2
      stats.forEach(([label, value, col], i) => {
        const ka = m.k(1.5 + i * 0.12, 0.45)
        const sx = gx + sw * i
        if (i) line(c, sx, sy - f.fs * 0.9, sx, sy + f.fs * 1.9, rgba(f.th.ink, 0.12 * ka), Math.max(1, u * 0.12))
        text(c, value, sx + (i ? u * 2 : 0), sy, { size: f.fs * 1.75, weight: 800, fam: 'num', color: col, align: 'left', maxW: sw - u * 2.5, a: ka, shadow: f.halo, blur: u * 0.5 })
        text(c, label, sx + (i ? u * 2 : 0), sy + f.fs * 1.55, { size: f.fs * 0.82, weight: 600, color: f.th.sub, align: 'left', a: ka, shadow: f.halo, blur: u * 0.5 })
      })
    }
  }),

  motion({
    id: 'ch-funnel',
    name: '转化漏斗',
    cat: 'chart',
    sec: 6.5,
    build: 2.8,
    note: '曝光 → 点击 → 加购 → 下单的逐层转化：每层宽度按人数，层间写转化率，最底下给整体转化率。电商 / 获客链路复盘用',
    params: chartParams({
      title: '直播间转化漏斗',
      sub: '单场 · 全链路去重人数',
      data: '曝光:186000, 进入直播间:42800, 商品点击:11600, 加入购物车:4920, 提交订单:2380, 完成支付:2010',
      unit: '人',
      source: '直播后台',
      accent: '#F97316',
      extra: [P.text('rateLabel', '转化率前缀', '转化')]
    }),
    draw(m) {
      const f = chartFrame(m)
      const rows = parseRows(m.s('data')).slice(0, 8)
      if (rows.length < 2) return
      const { c, u } = m
      const n = rows.length
      const max = Math.max(...rows.map((r) => r.v), 1e-9)
      const rateW = Math.min(f.w * 0.26, u * 16)
      const fw = f.w - rateW
      const gap = u * 0.7
      const lh = (f.h - f.fs * 2.6 - gap * (n - 1)) / n
      const cx = f.x + fw / 2
      const widthOf = (v: number): number => fw * (0.22 + 0.78 * Math.sqrt(v / max))
      rows.forEach((row, i) => {
        const k = m.k(0.5 + i * 0.16, 0.7, E.out4)
        if (k <= 0) return
        const y = f.y + i * (lh + gap)
        const w0 = widthOf(row.v) * k
        const w1 = (i < n - 1 ? widthOf(rows[i + 1].v) : widthOf(row.v) * 0.92) * k
        const col = mixColor(f.acc, f.th.id === 'light' ? '#FFFFFF' : '#1B1F2A', (i / Math.max(1, n - 1)) * 0.55)
        c.beginPath()
        c.moveTo(cx - w0 / 2, y)
        c.lineTo(cx + w0 / 2, y)
        c.lineTo(cx + w1 / 2, y + lh)
        c.lineTo(cx - w1 / 2, y + lh)
        c.closePath()
        c.fillStyle = lin(c, cx - w0 / 2, 0, cx + w0 / 2, 0, [shade(col, -0.12), col, shade(col, -0.12)])
        c.fill()
        const fg = onColor(col)
        text(c, row.label, cx, y + lh * 0.36, { size: Math.min(f.fs * 1.02, lh * 0.34), weight: 700, color: fg, maxW: Math.min(w0, w1) * 0.92, a: clamp(k * 2 - 1) })
        text(c, fmtNum(row.v * k, { wan: row.v >= 1e5, dec: 1 }), cx, y + lh * 0.7, { size: Math.min(f.fs * 1.12, lh * 0.36), weight: 800, fam: 'num', color: fg, maxW: Math.min(w0, w1) * 0.92, a: clamp(k * 2 - 1) })
        if (i > 0) {
          const kr = m.k(0.9 + i * 0.16, 0.45)
          const rate = (row.v / Math.max(1e-9, rows[i - 1].v)) * 100
          const rx = f.x + fw + u * 1.2
          const ry = y - gap / 2
          m.alpha(kr)
          line(c, cx + widthOf(rows[i - 1].v) * 0.5 * 0.96, ry, rx - u * 0.4, ry, rgba(f.th.ink, 0.25), Math.max(1, u * 0.12), [u * 0.4, u * 0.5])
          text(c, `${m.s('rateLabel', '转化')} ${pct(rate, 1)}`, rx, ry, { size: f.fs * 0.9, weight: 800, fam: 'num', color: rate < 30 ? f.acc : f.th.ink, align: 'left', maxW: rateW - u * 1.4, shadow: f.halo, blur: u * 0.5 })
          m.alpha(1)
        }
      })
      const ko = m.k(2.2, 0.5)
      const total = (rows[n - 1].v / Math.max(1e-9, rows[0].v)) * 100
      text(c, `整体转化率 ${pct(total, 2)}`, cx, f.y + f.h - f.fs * 0.9, { size: f.fs * 1.05, weight: 800, color: f.acc, a: ko, shadow: f.halo, blur: u * 0.5 })
    }
  }),

  motion({
    id: 'ch-gauge',
    name: '仪表盘',
    cat: 'chart',
    sec: 5.5,
    build: 2.4,
    note: '240° 表盘 + 红黄绿分区 + 刻度，指针带弹簧回摆指到读数，中间大数字滚动。目标达成率 / 健康评分 / 满意度用',
    params: chartParams({
      title: '季度目标达成率',
      sub: '截至 9 月 30 日',
      unit: '%',
      source: '经营看板',
      accent: '#22C55E',
      extra: [
        P.num('value', '读数', 87.6, 0, 1000, 0.1, undefined, 'text'),
        P.num('max', '满量程', 100, 1, 100000, 1),
        P.num('warn', '黄区起点（占量程比例）', 0.6, 0, 1, 0.01),
        P.num('good', '绿区起点（占量程比例）', 0.8, 0, 1, 0.01),
        P.text('label', '读数说明', '已完成')
      ]
    }),
    draw(m) {
      const f = chartFrame(m, { aspect: 'square' })
      const { c, u } = m
      const max = Math.max(1e-9, m.n('max', 100))
      const value = m.n('value', 87.6)
      const cx = f.x + f.w / 2
      const R = Math.min(f.w * 0.42, f.h * 0.56)
      const cy = f.y + R * 1.06
      const a0 = (150 * Math.PI) / 180
      const sweep = (240 * Math.PI) / 180
      const ang = (t: number): number => a0 + sweep * clamp(t, -0.02, 1.02)
      const kb = m.k(0.3, 0.8, E.out3)
      const bw = R * 0.13
      const warn = clamp(m.n('warn', 0.6))
      const good = clamp(m.n('good', 0.8))
      const bands: Array<[number, number, string]> = [
        [0, warn, '#EF4444'],
        [warn, good, '#F59E0B'],
        [good, 1, f.acc]
      ]
      bands.forEach(([s, e, col]) => {
        if (e <= s) return
        c.beginPath()
        c.arc(cx, cy, R - bw / 2, ang(s), ang(s + (e - s) * kb))
        c.strokeStyle = rgba(col, f.th.id === 'light' ? 0.9 : 0.85)
        c.lineWidth = bw
        c.stroke()
      })
      for (let i = 0; i <= 50; i++) {
        const t = i / 50
        if (t > kb) break
        const major = i % 5 === 0
        const a = ang(t)
        const r0 = R - bw - u * 0.8
        const r1 = r0 - (major ? u * 2.2 : u * 1.1)
        line(c, cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, major ? f.th.ink : f.th.faint, Math.max(1, u * (major ? 0.28 : 0.14)))
        if (major) text(c, fmtNum(max * t, { trim: true, dec: max < 10 ? 1 : 0 }), cx + Math.cos(a) * (r1 - u * 2.4), cy + Math.sin(a) * (r1 - u * 2.4), { size: f.fs * 0.78, weight: 600, fam: 'num', color: f.th.sub })
      }
      const kn = spring(Math.max(0, m.T - 0.7), 9, 0.28)
      const shown = value * kn
      const na = ang(shown / max)
      const nl = R - bw - u * 1.5
      c.save()
      c.translate(cx, cy)
      c.rotate(na)
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = u
      c.beginPath()
      c.moveTo(-u * 2.2, -u * 0.9)
      c.lineTo(nl, -u * 0.18)
      c.lineTo(nl, u * 0.18)
      c.lineTo(-u * 2.2, u * 0.9)
      c.closePath()
      c.fillStyle = f.th.ink
      c.fill()
      c.restore()
      dot(c, cx, cy, u * 2.2, f.th.ink)
      dot(c, cx, cy, u * 1.0, value / max >= good ? f.acc : value / max >= warn ? '#F59E0B' : '#EF4444')
      const unit = m.s('unit')
      text(c, `${fmtNum(shown, { dec: 1 })}${unit === '%' ? '%' : ''}`, cx, cy + R * 0.42, { size: R * 0.26, weight: 800, fam: 'num', color: f.th.ink, shadow: f.halo, blur: u })
      text(c, m.s('label', '已完成'), cx, cy + R * 0.66, { size: f.fs * 1.02, weight: 600, color: f.th.sub, a: m.k(0.9, 0.5), shadow: f.halo, blur: u * 0.6 })
    }
  }),

  motion({
    id: 'ch-rings',
    name: '活动圆环',
    cat: 'chart',
    sec: 5.5,
    build: 2.4,
    note: '同心圆环（健身环样式）：每个指标一圈，按百分比绕行，超过 100% 会继续绕第二圈并加深；旁边列出数值。目标 / 习惯 / 完成度用。数据写 `运动:82`（百分比）',
    params: chartParams({
      title: '本周三项目标完成度',
      sub: '目标：运动 5 小时 · 阅读 7 小时 · 早睡 7 天',
      data: '运动:82, 阅读:64, 早睡:112',
      dataLabel: '数据（名称:百分比）',
      unit: '%',
      source: '个人打卡',
      accent: '#FF3B6B',
      extra: [P.text('icons', '图标（/ 分隔，Tabler 名）', 'run/book/moon')]
    }),
    draw(m) {
      const f = chartFrame(m, { aspect: 'square' })
      const rows = parseRows(m.s('data')).slice(0, 4)
      if (!rows.length) return
      const { c, u } = m
      const icons = m.s('icons', 'run/book/moon').split(/[/／,，]/).map((s) => s.trim())
      const side = f.w > f.h * 1.15
      const R = side ? Math.min(f.h * 0.45, f.w * 0.27) : Math.min(f.w * 0.32, f.h * 0.3)
      const cx = side ? f.x + R + u * 2 : f.x + f.w / 2
      const cy = side ? f.y + f.h / 2 : f.y + R + u
      const th = (R * 0.62) / rows.length
      const colors = [f.acc, '#A3E635', '#22D3EE', '#FBBF24']
      rows.forEach((row, i) => {
        const rr0 = R - th * (i + 0.5) - i * u * 0.35
        const col = colors[i % colors.length]
        const k = m.k(0.5 + i * 0.2, 1.4, E.io3)
        const v = (row.v / 100) * k
        c.beginPath()
        c.arc(cx, cy, rr0, 0, TAU)
        c.strokeStyle = rgba(col, 0.18)
        c.lineWidth = th * 0.86
        c.stroke()
        if (v > 0) {
          c.lineCap = 'round'
          c.beginPath()
          c.arc(cx, cy, rr0, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, v))
          c.strokeStyle = col
          c.stroke()
          if (v > 1) {
            c.beginPath()
            c.arc(cx, cy, rr0, -Math.PI / 2, -Math.PI / 2 + TAU * (v - 1))
            c.strokeStyle = shade(col, -0.25)
            c.shadowColor = 'rgba(0,0,0,0.45)'
            c.shadowBlur = th * 0.25
            c.stroke()
            c.shadowBlur = 0
            c.shadowColor = 'rgba(0,0,0,0)'
          }
          c.lineCap = 'butt'
          const ea = -Math.PI / 2 + TAU * v
          icon(c, 'chevron-right', cx + Math.cos(ea) * rr0, cy + Math.sin(ea) * rr0, th * 0.6, '#111111', { lw: 3.2, rot: ea + Math.PI / 2 })
        }
        icon(c, icons[i] ?? 'circle', cx, cy - rr0, th * 0.55, '#111111', { lw: 2.4 })
      })
      const lx = side ? cx + R + u * 5 : f.x + u * 2
      const ly = side ? cy - ((rows.length - 1) * f.fs * 3.2) / 2 : cy + R + f.fs * 2
      rows.forEach((row, i) => {
        const kl = m.k(0.8 + i * 0.15, 0.45)
        const col = colors[i % colors.length]
        const y = side ? ly + i * f.fs * 3.2 : ly
        const x = side ? lx : f.x + (f.w / rows.length) * (i + 0.5)
        const al = side ? 'left' : 'center'
        text(c, row.label, x, y - f.fs * 0.7, { size: f.fs * 0.95, weight: 700, color: f.th.sub, align: al, a: kl, shadow: f.halo, blur: u * 0.5 })
        text(c, `${fmtNum(row.v * m.k(0.5 + i * 0.2, 1.4, E.io3))}%`, x, y + f.fs * 0.75, { size: f.fs * 1.6, weight: 800, fam: 'num', color: col, align: al, a: kl, shadow: f.halo, blur: u * 0.5 })
      })
    }
  }),

  motion({
    id: 'ch-waterfall',
    name: '瀑布图',
    cat: 'chart',
    sec: 6.5,
    build: 2.8,
    note: '从期初到期末，每一项增减各占一级台阶（增绿减红，合计柱用强调色），台阶之间虚线相连。利润桥 / 预算变动 / 用户增减拆解用。名字里带「期末 / 合计 / 小计」或以 = 结尾的条目画成合计柱',
    params: chartParams({
      title: '年度净利润变动拆解',
      sub: '2023 → 2024，按驱动因素',
      data: '2023 净利润:120, 营收增长:+46, 毛利率提升:+18, 原材料涨价:-27, 营销投入:-15, 汇率影响:-6, 2024 净利润=:0',
      unit: '亿元',
      source: '年报管理层讨论',
      accent: '#3B82F6',
      extra: [P.color('up', '增加的颜色', '#22C55E'), P.color('down', '减少的颜色', '#EF4444')]
    }),
    draw(m) {
      const f = chartFrame(m)
      const raw = parseRows(m.s('data')).slice(0, 12)
      if (!raw.length) return
      const { c, u } = m
      type Step = { label: string; v: number; total: boolean; from: number; to: number }
      const steps: Step[] = []
      let run = 0
      raw.forEach((row, i) => {
        const isTotal = i === 0 || /[=＝]$|期末|合计|总计|小计|期初/.test(row.label)
        const label = row.label.replace(/[=＝]$/, '')
        if (i === 0) {
          run = row.v
          steps.push({ label, v: row.v, total: true, from: 0, to: row.v })
        } else if (isTotal) steps.push({ label, v: run, total: true, from: 0, to: run })
        else {
          steps.push({ label, v: row.v, total: false, from: run, to: run + row.v })
          run += row.v
        }
      })
      const t = zeroTicks(steps.flatMap((s) => [s.from, s.to]), 5)
      const dec = rowsDecimals(raw)
      const gut = gutterFor(m, t, f.fs)
      const r = { x: f.x + gut, y: f.y + u * 3.4, w: f.w - gut, h: f.h - u * 3.4 - f.fs * 2.4 }
      const y = gridY(m, f, t, r, { k: m.k(0.3, 0.9, E.out2) })
      const n = steps.length
      const slot = r.w / n
      const bw = Math.min(slot * 0.62, u * 10)
      const up = m.col('up', '#22C55E')
      const down = m.col('down', '#EF4444')
      steps.forEach((s, i) => {
        const k = m.k(0.55 + i * 0.17, 0.6, E.out3)
        if (k <= 0) return
        const cx = r.x + slot * (i + 0.5)
        const a = s.from
        const b = lerp(s.from, s.to, k)
        const top = y(Math.max(a, b))
        const bot = y(Math.min(a, b))
        const col = s.total ? f.acc : s.v >= 0 ? up : down
        fillRR(c, cx - bw / 2, top, bw, Math.max(1, bot - top), u * 0.4, col)
        const label = s.total ? fmtNum(s.v, { dec }) : `${s.v >= 0 ? '+' : ''}${fmtNum(s.v, { dec })}`
        text(c, label, cx, top - u * 1.5, { size: f.fs * 0.95, weight: 800, fam: 'num', color: s.total ? f.th.ink : col, a: clamp(k * 2 - 1), shadow: f.halo, blur: u * 0.5 })
        if (i < n - 1) {
          const kc = m.k(0.55 + i * 0.17 + 0.45, 0.25)
          if (kc > 0) {
            const ly = y(s.to)
            line(c, cx + bw / 2, ly, cx + bw / 2 + (slot - bw) * kc, ly, rgba(f.th.ink, 0.45), Math.max(1, u * 0.12), [u * 0.4, u * 0.4])
          }
        }
      })
      xLabels(m, f, steps.map((s) => s.label), steps.map((_, i) => r.x + slot * (i + 0.5)), r.y + r.h + f.fs * 1.25, m.k(0.4, 0.8), slot)
    }
  }),

  motion({
    id: 'ch-candle',
    name: 'K 线图',
    cat: 'chart',
    sec: 6.5,
    build: 2.8,
    note: '日 K 蜡烛图 + MA5 均线 + 成交量柱，最新价贴在右侧价签上。可切「红涨绿跌 / 绿涨红跌」。数据写 `日期:开/高/低/收/量`（量可省）。只做行情展示，配合免责提示使用',
    params: chartParams({
      title: '示例个股 · 日 K',
      sub: '近 28 个交易日 · 前复权',
      data: CANDLE_DEFAULT,
      dataLabel: '数据（日期:开/高/低/收/成交量）',
      unit: '元',
      source: '行情数据（示例）',
      accent: '#F5C451',
      extra: [P.pick('updown', '涨跌配色', 'cn', [['cn', '红涨绿跌'], ['intl', '绿涨红跌']]), P.flag('ma', '显示 MA5', true)]
    }),
    draw(m) {
      const f = chartFrame(m, { aspect: 'wide' })
      const rows = parseRows(m.s('data')).filter((r) => r.vs.length >= 4).slice(-60)
      if (rows.length < 2) return
      const { c, u } = m
      const cn = m.s('updown', 'cn') !== 'intl'
      const upC = cn ? '#F0434F' : '#16C784'
      const dnC = cn ? '#16C784' : '#F0434F'
      const hasVol = rows.every((r) => r.vs.length >= 5)
      const highs = rows.map((r) => r.vs[1])
      const lows = rows.map((r) => r.vs[2])
      const t = niceTicks(Math.min(...lows), Math.max(...highs), 5)
      const gut = gutterFor(m, t, f.fs)
      const volH = hasVol ? f.h * 0.2 : 0
      const r = { x: f.x, y: f.y + u * 1.4, w: f.w - gut, h: f.h - u * 1.4 - f.fs * 2.2 - volH }
      const y = gridY(m, f, t, r, { k: m.k(0.3, 0.9, E.out2), side: 'right', dash: true })
      const n = rows.length
      const slot = r.w / n
      const bw = Math.max(1, slot * 0.64)
      const vmax = hasVol ? Math.max(...rows.map((rw) => rw.vs[4])) : 1
      const vy = r.y + r.h + f.fs * 2.2
      rows.forEach((row, i) => {
        const k = m.k(0.5 + i * (1.3 / n), 0.35, E.out3)
        if (k <= 0) return
        const [o, hi, lo, cl] = row.vs
        const col = cl >= o ? upC : dnC
        const cx = r.x + slot * (i + 0.5)
        const mid = (o + cl) / 2
        const yo = y(lerp(mid, o, k))
        const yc = y(lerp(mid, cl, k))
        line(c, cx, y(lerp(mid, hi, k)), cx, y(lerp(mid, lo, k)), col, Math.max(1, u * 0.16))
        const top = Math.min(yo, yc)
        const h = Math.max(1, Math.abs(yo - yc))
        if (cl >= o && cn) {
          c.fillStyle = f.th.id === 'light' ? '#FBF9F4' : '#141823'
          c.fillRect(cx - bw / 2, top, bw, h)
          c.strokeStyle = col
          c.lineWidth = Math.max(1, u * 0.16)
          c.strokeRect(cx - bw / 2, top, bw, h)
        } else {
          c.fillStyle = col
          c.fillRect(cx - bw / 2, top, bw, h)
        }
        if (hasVol) {
          const vh = (row.vs[4] / vmax) * volH * 0.86 * k
          c.fillStyle = rgba(col, 0.55)
          c.fillRect(cx - bw / 2, vy + volH - vh, bw, vh)
        }
      })
      if (m.b('ma', true) && n >= 5) {
        const pts: Pt[] = []
        for (let i = 4; i < n; i++) {
          const avg = rows.slice(i - 4, i + 1).reduce((a, rw) => a + rw.vs[3], 0) / 5
          pts.push([r.x + slot * (i + 0.5), y(avg)])
        }
        polyline(c, smoothPts(pts, 6), m.k(1.2, 1.4, E.io2), f.acc, u * 0.3)
        text(c, 'MA5', r.x + u * 0.5, r.y + u * 0.6, { size: f.fs * 0.8, weight: 800, fam: 'num', color: f.acc, align: 'left', a: m.k(1.2, 0.4) })
      }
      const kp = m.k(2.2, 0.45, E.outBack)
      if (kp > 0) {
        const last = rows[n - 1]
        const col = last.vs[3] >= last.vs[0] ? upC : dnC
        const ly = y(last.vs[3])
        m.alpha(clamp(kp))
        line(c, r.x, ly, r.x + r.w, ly, rgba(col, 0.6), Math.max(1, u * 0.12), [u * 0.5, u * 0.5])
        const s = last.vs[3].toFixed(2)
        const tw = measure(c, s, { size: f.fs * 0.9, weight: 800, fam: 'num' }) + u * 1.6
        fillRR(c, r.x + r.w + u * 0.3, ly - f.fs * 0.8, tw, f.fs * 1.6, u * 0.4, col)
        text(c, s, r.x + r.w + u * 0.3 + tw / 2, ly, { size: f.fs * 0.9, weight: 800, fam: 'num', color: '#FFFFFF' })
        m.alpha(1)
      }
      const step = Math.ceil(n / 5)
      rows.forEach((row, i) => {
        if (i % step) return
        text(c, row.label, r.x + slot * (i + 0.5), r.y + r.h + f.fs * 1.1, { size: f.fs * 0.82, weight: 500, fam: 'num', color: f.th.faint, a: m.k(0.5, 0.5), shadow: f.halo, blur: u * 0.4 })
      })
    }
  }),

  motion({
    id: 'ch-boxplot',
    name: '箱线图',
    cat: 'chart',
    sec: 6,
    build: 2.6,
    note: '看分布而不只看平均：每组最小 / 下四分位 / 中位数 / 上四分位 / 最大，箱体从中位数向两边展开，须线再伸出去。薪资 / 房价 / 成绩分布对比用。数据写 `一线:12/18/24/31/45`',
    params: chartParams({
      title: '不同城市级别的应届生月薪',
      sub: '本科 · 互联网与制造业合并样本',
      data: '一线:7.2/9.8/12.5/16.4/24.0, 新一线:6.0/7.9/9.6/12.1/17.5, 二线:5.1/6.5/7.8/9.4/13.2, 三线:4.2/5.3/6.2/7.4/10.1',
      dataLabel: '数据（组名:最小/下四分位/中位数/上四分位/最大）',
      unit: '千元',
      source: '招聘平台抽样',
      accent: '#A855F7'
    }),
    draw(m) {
      const f = chartFrame(m)
      const rows = parseRows(m.s('data')).filter((r) => r.vs.length >= 5).slice(0, 8)
      if (!rows.length) return
      const { c, u } = m
      const t = niceTicks(Math.min(...rows.map((r) => r.vs[0])) * 0.9, Math.max(...rows.map((r) => r.vs[4])) * 1.04, 5)
      const gut = gutterFor(m, t, f.fs)
      const r = { x: f.x + gut, y: f.y + u * 3, w: f.w - gut, h: f.h - u * 3 - f.fs * 2.4 }
      const y = gridY(m, f, t, r, { k: m.k(0.3, 0.9, E.out2) })
      const n = rows.length
      const slot = r.w / n
      const bw = Math.min(slot * 0.46, u * 9)
      const dec = rowsDecimals(rows)
      rows.forEach((row, i) => {
        const [mn, q1, md, q3, mx] = row.vs
        const cx = r.x + slot * (i + 0.5)
        const kb = m.k(0.6 + i * 0.16, 0.6, E.out3)
        const kw = m.k(0.95 + i * 0.16, 0.5, E.out3)
        if (kb <= 0) return
        const col = i === 0 ? f.acc : mixColor(f.acc, f.th.id === 'light' ? '#9CA3AF' : '#64748B', 0.35 + i * 0.12)
        const yq3 = y(lerp(md, q3, kb))
        const yq1 = y(lerp(md, q1, kb))
        if (kw > 0) {
          line(c, cx, yq3, cx, y(lerp(q3, mx, kw)), rgba(col, 0.9), Math.max(1, u * 0.2))
          line(c, cx, yq1, cx, y(lerp(q1, mn, kw)), rgba(col, 0.9), Math.max(1, u * 0.2))
          line(c, cx - bw * 0.3, y(lerp(q3, mx, kw)), cx + bw * 0.3, y(lerp(q3, mx, kw)), col, Math.max(1, u * 0.24))
          line(c, cx - bw * 0.3, y(lerp(q1, mn, kw)), cx + bw * 0.3, y(lerp(q1, mn, kw)), col, Math.max(1, u * 0.24))
        }
        fillRR(c, cx - bw / 2, yq3, bw, yq1 - yq3, u * 0.5, rgba(col, 0.32))
        strokeRR(c, cx - bw / 2, yq3, bw, yq1 - yq3, u * 0.5, col, Math.max(1, u * 0.22))
        line(c, cx - bw / 2, y(md), cx + bw / 2, y(md), f.th.ink, u * 0.42)
        const kl = m.k(1.4 + i * 0.12, 0.4)
        text(c, fmtNum(md, { dec }), cx + bw / 2 + u * 0.8, y(md), { size: f.fs * 0.86, weight: 800, fam: 'num', color: f.th.ink, align: 'left', a: kl, shadow: f.halo, blur: u * 0.5 })
      })
      xLabels(m, f, rows.map((rw) => rw.label), rows.map((_, i) => r.x + slot * (i + 0.5)), r.y + r.h + f.fs * 1.25, m.k(0.4, 0.8), slot)
    }
  }),

  motion({
    id: 'ch-histogram',
    name: '分布直方图',
    cat: 'chart',
    sec: 6,
    build: 2.8,
    note: '分组计数的直方图（柱子紧贴），再按均值和标准差叠一条正态曲线，标出均值线。考试成绩 / 年龄 / 价格带分布用。数据写 `60-70:15`（区间:人数）',
    params: chartParams({
      title: '期末数学成绩分布',
      sub: '高二年级 · 共 486 人',
      data: '30-40:6, 40-50:14, 50-60:38, 60-70:72, 70-80:118, 80-90:136, 90-100:102',
      dataLabel: '数据（区间:人数）',
      unit: '人',
      source: '教务系统',
      accent: '#0EA5E9',
      extra: [P.flag('curve', '叠加正态曲线', true)]
    }),
    draw(m) {
      const f = chartFrame(m)
      const rows = parseRows(m.s('data')).slice(0, 24)
      if (rows.length < 2) return
      const { c, u } = m
      const t = zeroTicks(rows.map((r) => r.v), 5)
      const gut = gutterFor(m, t, f.fs)
      const r = { x: f.x + gut, y: f.y + u * 3, w: f.w - gut, h: f.h - u * 3 - f.fs * 2.4 }
      const y = gridY(m, f, t, r, { k: m.k(0.3, 0.9, E.out2) })
      const n = rows.length
      const slot = r.w / n
      // 区间写法「30-40 / 30~40 / 30至40」取中点；注意「30-40」里的减号不是负号
      const centers = rows.map((row, i) => {
        const mm = row.label.match(/(-?\d+(?:\.\d+)?)\s*[-~～—–至到]\s*(-?\d+(?:\.\d+)?)/)
        if (mm) return (Number(mm[1]) + Number(mm[2])) / 2
        const one = row.label.match(/-?\d+(?:\.\d+)?/)
        return one ? Number(one[0]) : i
      })
      const total = rows.reduce((a, rw) => a + rw.v, 0) || 1
      const mean = rows.reduce((a, rw, i) => a + rw.v * centers[i], 0) / total
      const sd = Math.sqrt(rows.reduce((a, rw, i) => a + rw.v * (centers[i] - mean) ** 2, 0) / total) || 1
      const width = n > 1 ? Math.abs(centers[1] - centers[0]) || 1 : 1
      const xOf = (v: number): number => r.x + ((v - (centers[0] - width / 2)) / (width * n)) * r.w
      const muted = mutedOf(f)
      rows.forEach((row, i) => {
        const k = m.k(0.55 + i * 0.07, 0.8, E.out4)
        const top = y(row.v * k)
        const isMode = row.v === Math.max(...rows.map((rw) => rw.v))
        bar(m, r.x + slot * i + Math.max(1, u * 0.12), top, slot - Math.max(2, u * 0.24), y(0) - top, isMode ? f.acc : muted, u * 0.3)
        text(c, fmtNum(row.v * k), r.x + slot * (i + 0.5), top - u * 1.4, { size: f.fs * 0.82, weight: 700, fam: 'num', color: isMode ? f.th.ink : f.th.sub, a: clamp(k * 2 - 1), shadow: f.halo, blur: u * 0.4 })
      })
      if (m.b('curve', true)) {
        const pts: Pt[] = []
        for (let s = 0; s <= 60; s++) {
          const v = centers[0] - width / 2 + (width * n * s) / 60
          const pdf = Math.exp(-0.5 * ((v - mean) / sd) ** 2) / (sd * Math.sqrt(TAU))
          pts.push([xOf(v), y(pdf * total * width)])
        }
        c.save()
        c.beginPath()
        c.rect(r.x, r.y - u * 2, r.w, r.h + u * 2)
        c.clip()
        polyline(c, pts, m.k(1.4, 1.1, E.io3), f.th.ink, u * 0.36)
        c.restore()
      }
      const km = m.k(2.2, 0.5)
      if (km > 0) {
        const mx = xOf(mean)
        m.alpha(km)
        line(c, mx, r.y, mx, y(0), f.acc, Math.max(1, u * 0.22), [u * 0.7, u * 0.5])
        text(c, `均值 ${mean.toFixed(1)} · σ ${sd.toFixed(1)}`, mx + u * 1, r.y + u * 0.6, { size: f.fs * 0.86, weight: 800, color: f.acc, align: mx > r.x + r.w * 0.6 ? 'right' : 'left', shadow: f.halo, blur: u * 0.5 })
        m.alpha(1)
      }
      xLabels(m, f, rows.map((rw) => rw.label), rows.map((_, i) => r.x + slot * (i + 0.5)), r.y + r.h + f.fs * 1.25, m.k(0.4, 0.8), slot)
    }
  }),

  motion({
    id: 'ch-bullet',
    name: '子弹图',
    cat: 'chart',
    sec: 6,
    build: 2.6,
    note: 'KPI 实际 vs 目标：深浅三段背景是「差 / 中 / 好」区间，细条是实际值，竖线是目标，右侧写达成率（达标强调色）。经营周报 / 目标复盘用。数据写 `销售额:82/90`（实际/目标）',
    params: chartParams({
      title: '三季度核心指标达成',
      sub: '实际值 vs 季度目标',
      data: '销售额（亿）:8.6/9.0, 毛利率（%）:41.2/40.0, 新客数（万）:12.4/15.0, 复购率（%）:36.8/35.0, 客单价（元）:286/300',
      dataLabel: '数据（指标:实际/目标）',
      source: '经营周报',
      accent: '#2563EB'
    }),
    draw(m) {
      const f = chartFrame(m)
      const rows = parseRows(m.s('data')).filter((r) => r.vs.length >= 2).slice(0, 8)
      if (!rows.length) return
      const { c, u } = m
      const n = rows.length
      const dec = rowsDecimals(rows)
      // 每行两层：上面「指标名 …… 实际 / 目标」，下面整条子弹条 + 右侧达成率
      const rowH = Math.min(f.h / n, u * 12)
      const y0 = f.y + (f.h - rowH * n) / 2
      const pctW = measure(c, '100%', { size: f.fs * 1.15, weight: 800, fam: 'num' }) + u * 2
      const bx = f.x
      const bw = f.w - pctW
      const bh = Math.min(rowH * 0.3, u * 3.4)
      const light = f.th.id === 'light'
      const bands = light ? ['#D6D9DF', '#E3E6EB', '#EEF0F3'] : ['#2B3140', '#353C4D', '#40485B']
      rows.forEach((row, i) => {
        const [act, target] = row.vs
        const max = Math.max(act, target) * 1.22 || 1
        const top = y0 + rowH * i
        const ly = top + rowH * 0.3
        const cy = top + rowH * 0.68
        const kr = m.k(0.4 + i * 0.12, 0.5)
        const ka = m.k(0.7 + i * 0.12, 0.9, E.out4)
        if (kr <= 0) return
        m.alpha(kr)
        text(c, row.label, bx, ly, { size: f.fs, weight: 700, color: f.th.ink, align: 'left', maxW: bw * 0.58, shadow: f.halo, blur: u * 0.5 })
        text(c, `实际 ${fmtNum(act, { dec })}  ·  目标 ${fmtNum(target, { dec })}`, bx + bw, ly, { size: f.fs * 0.8, weight: 600, fam: 'num', color: f.th.sub, align: 'right', maxW: bw * 0.42, shadow: f.halo, blur: u * 0.5 })
        for (let j = 0; j < 3; j++) {
          const s = [1, 0.75, 0.5][j]
          fillRR(c, bx, cy - bh / 2, bw * s * E.out3(kr), bh, j === 0 ? u * 0.4 : [u * 0.4, 0, 0, u * 0.4], bands[2 - j])
        }
        const aw = (bw * act * ka) / max
        fillRR(c, bx, cy - bh * 0.18, aw, bh * 0.36, u * 0.2, act >= target ? f.acc : shade(f.acc, light ? 0.25 : -0.2))
        const tx = bx + (bw * target) / max
        line(c, tx, cy - bh * 0.48, tx, cy + bh * 0.48, f.th.ink, u * 0.42)
        const rate = (act / Math.max(1e-9, target)) * 100
        text(c, `${fmtNum(rate * ka, { dec: 0 })}%`, f.x + f.w, cy, { size: f.fs * 1.12, weight: 800, fam: 'num', color: rate >= 100 ? f.acc : '#F59E0B', align: 'right', a: clamp(ka * 1.5 - 0.5), shadow: f.halo, blur: u * 0.5 })
        m.alpha(1)
      })
    }
  }),

  motion({
    id: 'ch-treemap',
    name: '矩形树图',
    cat: 'chart',
    sec: 6,
    build: 2.6,
    note: '面积 = 数值的方块拼图（squarified 算法，块尽量接近正方形），从大到小依次弹出，块里写名称、数值和占比。市值 / 预算 / 品类份额这种「多项构成」用',
    params: chartParams({
      title: '手机市场份额',
      sub: '2024 上半年出货量',
      data: '品牌 A:23.4, 品牌 B:18.6, 品牌 C:15.2, 品牌 D:13.1, 品牌 E:9.8, 品牌 F:7.6, 品牌 G:5.2, 其他:7.1',
      unit: '%',
      source: '市场研究机构',
      accent: '#0EA5E9'
    }),
    draw(m) {
      const f = chartFrame(m)
      const rows = parseRows(m.s('data')).filter((r) => r.v > 0).sort((a, b) => b.v - a.v).slice(0, 14)
      if (!rows.length) return
      const { c, u } = m
      const total = rows.reduce((a, r) => a + r.v, 0)
      const rects = squarify(rows.map((r) => r.v), { x: f.x, y: f.y + u, w: f.w, h: f.h - u })
      const light = f.th.id === 'light'
      rows.forEach((row, i) => {
        const k = m.k(0.5 + i * 0.1, 0.6, E.outBack)
        if (k <= 0) return
        const rc = rects[i]
        const g = u * 0.35
        const w = Math.max(0, rc.w - g * 2) * clamp(k, 0, 1.06)
        const h = Math.max(0, rc.h - g * 2) * clamp(k, 0, 1.06)
        const x = rc.x + rc.w / 2 - w / 2
        const y = rc.y + rc.h / 2 - h / 2
        const col = i === 0 ? f.acc : mixColor(f.acc, light ? '#E8EBF0' : '#1E2433', 0.18 + Math.min(0.66, i * 0.09))
        fillRR(c, x, y, w, h, u * 0.6, lin(c, x, y, x + w, y + h, [shade(col, 0.08), shade(col, -0.08)]))
        const fg = onColor(col)
        const kt = m.k(1.0 + i * 0.08, 0.4)
        if (w > u * 7 && h > u * 5) {
          const big = Math.min(w, h) > u * 16
          text(c, row.label, x + u * 1.4, y + u * 2.2, { size: big ? f.fs * 1.1 : f.fs * 0.85, weight: 800, color: fg, align: 'left', maxW: w - u * 2.4, a: kt })
          text(c, pct((row.v / total) * 100, 1), x + u * 1.4, y + u * 2.2 + (big ? f.fs * 1.6 : f.fs * 1.2), { size: big ? f.fs * 1.5 : f.fs * 0.95, weight: 800, fam: 'num', color: fg, align: 'left', maxW: w - u * 2.4, a: kt })
        }
      })
    }
  }),

  motion({
    id: 'ch-sankey',
    name: '桑基图',
    cat: 'chart',
    sec: 6.5,
    build: 2.8,
    note: '流向与分流：节点按层排开，流带宽度 = 流量，从左往右流过去。用户路径 / 资金流向 / 能源去向用。数据写 `来源>去向:数值`，分号分隔',
    params: chartParams({
      title: '用户从哪来、到哪去',
      sub: '一周新访客路径（人）',
      data: '搜索>首页:4200; 搜索>商品页:2800; 推荐>首页:3600; 推荐>商品页:1900; 广告>商品页:2400; 首页>下单:2100; 首页>流失:5700; 商品页>下单:3900; 商品页>流失:3200',
      dataLabel: '数据（来源>去向:数值；分号分隔）',
      unit: '人',
      source: '站点分析',
      accent: '#8B5CF6'
    }),
    draw(m) {
      const f = chartFrame(m, { aspect: 'wide' })
      const { c, u } = m
      const links: Array<{ s: string; t: string; v: number }> = []
      for (const item of m.s('data').split(/[;；\n]+/)) {
        const mm = item.match(/^\s*(.+?)\s*[>＞→]\s*(.+?)\s*[:：]\s*([\d.,]+)/)
        if (mm) links.push({ s: mm[1], t: mm[2], v: Number(mm[3].replace(/,/g, '')) || 0 })
      }
      if (!links.length) return
      const names = [...new Set(links.flatMap((l) => [l.s, l.t]))]
      const depth = new Map<string, number>(names.map((nm) => [nm, 0]))
      for (let pass = 0; pass < names.length; pass++) for (const l of links) depth.set(l.t, Math.max(depth.get(l.t) ?? 0, (depth.get(l.s) ?? 0) + 1))
      const maxD = Math.max(...depth.values())
      const val = new Map<string, number>()
      for (const nm of names) {
        const out = links.filter((l) => l.s === nm).reduce((a, l) => a + l.v, 0)
        const inn = links.filter((l) => l.t === nm).reduce((a, l) => a + l.v, 0)
        val.set(nm, Math.max(out, inn))
      }
      const cols: string[][] = Array.from({ length: maxD + 1 }, () => [])
      names.forEach((nm) => cols[depth.get(nm) ?? 0].push(nm))
      const nodeW = u * 1.6
      const gap = u * 2.2
      const labRoom = u * 14
      const usable = f.w - labRoom
      const scale = Math.min(...cols.map((col) => (f.h - gap * (col.length - 1)) / Math.max(1e-9, col.reduce((a, nm) => a + (val.get(nm) ?? 0), 0))))
      const pos = new Map<string, { x: number; y: number; h: number; outY: number; inY: number }>()
      cols.forEach((col, d) => {
        const total = col.reduce((a, nm) => a + (val.get(nm) ?? 0) * scale, 0) + gap * (col.length - 1)
        let y = f.y + (f.h - total) / 2
        col.forEach((nm) => {
          const h = (val.get(nm) ?? 0) * scale
          pos.set(nm, { x: f.x + (usable - nodeW) * (d / Math.max(1, maxD)), y, h, outY: y, inY: y })
          y += h + gap
        })
      })
      const colorOf = (nm: string): string => {
        const i = cols[0].indexOf(nm)
        return i >= 0 ? f.pal[i % f.pal.length] : /流失|跳出|退出/.test(nm) ? '#94A3B8' : f.acc
      }
      const origin = new Map<string, string>()
      cols[0].forEach((nm) => origin.set(nm, colorOf(nm)))
      const k = m.k(0.6, 1.6, E.io3)
      c.save()
      c.beginPath()
      c.rect(f.x - u, f.y - u, (usable + u * 2) * k, f.h + u * 2)
      c.clip()
      for (const l of links) {
        const a = pos.get(l.s)
        const b = pos.get(l.t)
        if (!a || !b) continue
        const th = l.v * scale
        const x0 = a.x + nodeW
        const x1 = b.x
        const y0 = a.outY
        const y1 = b.inY
        a.outY += th
        b.inY += th
        const mx = (x0 + x1) / 2
        const col = origin.get(l.s) ?? (/流失|跳出/.test(l.t) ? '#94A3B8' : colorOf(l.s))
        c.beginPath()
        c.moveTo(x0, y0)
        c.bezierCurveTo(mx, y0, mx, y1, x1, y1)
        c.lineTo(x1, y1 + th)
        c.bezierCurveTo(mx, y1 + th, mx, y0 + th, x0, y0 + th)
        c.closePath()
        c.fillStyle = lin(c, x0, 0, x1, 0, [rgba(col, 0.5), rgba(/流失|跳出/.test(l.t) ? '#94A3B8' : col, 0.32)])
        c.fill()
        if (!origin.has(l.t)) origin.set(l.t, col)
      }
      c.restore()
      names.forEach((nm) => {
        const p = pos.get(nm)
        if (!p) return
        const d = depth.get(nm) ?? 0
        const kn = m.k(0.5 + d * 0.45, 0.4)
        if (kn <= 0) return
        m.alpha(kn)
        fillRR(c, p.x, p.y, nodeW, Math.max(1, p.h), u * 0.3, /流失|跳出/.test(nm) ? '#94A3B8' : d === 0 ? colorOf(nm) : f.th.ink)
        const right = d < maxD
        const lx = right ? p.x + nodeW + u * 1 : p.x + nodeW + u * 1.2
        text(c, nm, lx, p.y + p.h / 2 - (p.h > f.fs * 2.2 ? f.fs * 0.55 : 0), { size: f.fs * 0.92, weight: 700, color: f.th.ink, align: 'left', maxW: labRoom - u * 2, shadow: f.halo ?? (f.th.id === 'dark' ? 'rgba(0,0,0,0.6)' : undefined), blur: u * 0.6 })
        if (p.h > f.fs * 2.2) text(c, fmtNum(val.get(nm) ?? 0), lx, p.y + p.h / 2 + f.fs * 0.62, { size: f.fs * 0.82, weight: 600, fam: 'num', color: f.th.sub, align: 'left', shadow: f.halo ?? (f.th.id === 'dark' ? 'rgba(0,0,0,0.6)' : undefined), blur: u * 0.6 })
        m.alpha(1)
      })
    }
  })
]

export { gridX, squarify }
