/**
 * 数据图表 · 第三组：柱线双轴 / 帕累托 / 正负条形 / 哑铃 / 棒棒糖 / 斜率 / 人口金字塔 / 华夫饼 / 象形图 /
 * 环形柱 / 旭日 / 动态排名 / KPI 指标卡 / 韦恩 / 席位半圆 / 双数对比 / 数字翻滚计数器。
 */
import type { MotionAssetDef } from '../motion'
import { mutedOf, pct, rowsLayout, seriesOf, spread } from './chartsA'
import { gridX } from './chartsB'
import { bar, chartFrame, chartParams, gridY, gutterFor, marker, niceTicks, rowsDecimals, xLabels, zeroTicks, type Frame, type Rect, type Ticks } from './chart'
import {
  E,
  P,
  TAU,
  bell,
  circle,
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
  noShadow,
  onColor,
  para,
  parseRows,
  polyline,
  rgba,
  rr,
  seg,
  shade,
  spring,
  strokeRR,
  text,
  type M,
  type Pt
} from './kit'

/** 右侧坐标轴的刻度标签（不画网格线：网格用左轴那一套） */
function rightLabels(m: M, f: Frame, t: Ticks, r: Rect, k: number, fmt: (v: number) => string, color: string): (v: number) => number {
  const map = (v: number): number => r.y + r.h - ((v - t.lo) / (t.hi - t.lo || 1)) * r.h
  t.ticks.forEach((v, i) => {
    const ki = clamp(k * (t.ticks.length + 2) - i)
    if (ki > 0) text(m.c, fmt(v), r.x + r.w + m.u * 1.1, map(v), { size: f.fs * 0.92, weight: 600, fam: 'num', color, align: 'left', a: ki, shadow: f.halo, blur: m.u * 0.6 })
  })
  return map
}

/** 和左轴刻度条数相同的右轴刻度（两轴共用一组网格线） */
function alignedTicks(lo: number, hi: number, n: number): Ticks {
  const raw = Math.max(1e-9, (hi - lo) / Math.max(1, n - 1))
  const e = Math.floor(Math.log10(raw))
  for (let p = e; p <= e + 2; p++) {
    for (const f of [1, 2, 2.5, 5]) {
      const step = f * Math.pow(10, p)
      if (step < raw * 0.999) continue
      const a = Math.floor(lo / step + 1e-9) * step
      if (a + step * (n - 1) >= hi - 1e-9) return { lo: a, hi: a + step * (n - 1), step, ticks: Array.from({ length: n }, (_, i) => a + step * i) }
    }
  }
  return niceTicks(lo, hi, n)
}

/** 卡片底色（给压在图形上的数字描一圈底色，让它和线条分开） */
const bgOf = (f: Frame): string => (f.th.id === 'light' ? '#FBF9F4' : f.th.id === 'clear' ? 'rgba(0,0,0,0.55)' : '#141821')

/** 数字自己写了几位小数 */
const decOf = (v: number): number => Math.min(3, (String(v).split('.')[1] ?? '').length)

/** 一项的显示进度：时间轴走到 i/(n-1) 时这一项开始出现 */
const reach = (k: number, i: number, n: number): number => {
  const th = i / Math.max(1, n - 1)
  return k < th - 1e-6 ? 0 : clamp((k - th) * Math.max(1, n - 1) * 2.5 + 0.3)
}

const CHARTS_C1: MotionAssetDef[] = [
  motion({
    id: 'ch-combo',
    name: '柱线双轴图',
    cat: 'chart',
    sec: 6.5,
    build: 2.9,
    note: '柱子看规模、折线看增速：左轴是柱（金额），右轴是线（百分比），两轴刻度共用一组网格线。数据写 `2020:820/12.4`（柱/线）',
    params: chartParams({
      title: '营收规模与增速',
      sub: '年度营业收入 · 同比增速',
      data: '2019:612/8.2, 2020:655/7.0, 2021:798/21.8, 2022:842/5.5, 2023:956/13.5, 2024:1088/13.8',
      dataLabel: '数据（期次:柱/线）',
      unit: '亿元 · %',
      source: '公司年报',
      accent: '#3B82F6',
      extra: [P.text('series', '系列名（/ 分隔）', '营业收入/同比增速'), P.color('lineColor', '折线颜色', '#F59E0B')]
    }),
    draw(m) {
      const names = seriesOf(m, '营业收入/同比增速')
      const lc = m.col('lineColor', '#F59E0B')
      const f = chartFrame(m, { legend: [[names[0] ?? '柱', m.col('accent', '#3B82F6')], [names[1] ?? '线', lc]] })
      const rows = parseRows(m.s('data')).filter((r) => r.vs.length >= 2).slice(0, 14)
      if (!rows.length) return
      const { c, u } = m
      const tL = zeroTicks(rows.map((r) => r.vs[0]), 5, 1.12)
      const lv = rows.map((r) => r.vs[1])
      const tR = alignedTicks(Math.min(0, ...lv), Math.max(...lv) * 1.15 || 1, tL.ticks.length)
      const fmtR = (v: number): string => `${fmtNum(v, { dec: tR.step < 1 ? 1 : 0, trim: true })}%`
      const gutL = gutterFor(m, tL, f.fs)
      const gutR = gutterFor(m, tR, f.fs, fmtR)
      const r = { x: f.x + gutL, y: f.y + u * 2.6, w: f.w - gutL - gutR, h: f.h - u * 2.6 - f.fs * 2.4 }
      const kg = m.k(0.3, 0.9, E.out2)
      const yL = gridY(m, f, tL, r, { k: kg })
      const yR = rightLabels(m, f, tR, r, kg, fmtR, lc)
      const n = rows.length
      const slot = r.w / n
      const bw = Math.min(slot * 0.5, u * 9)
      const y0 = yL(0)
      const barC = mixColor(f.acc, f.th.id === 'light' ? '#FFFFFF' : '#0E1118', 0.1)
      rows.forEach((row, i) => {
        const k = m.k(0.55 + i * 0.08, 0.9, E.out4)
        const cx = r.x + slot * (i + 0.5)
        const top = yL(row.vs[0] * k)
        bar(m, cx - bw / 2, top, bw, y0 - top, barC, Math.min(u * 0.6, bw * 0.16))
        // 柱的数值写在柱子底部里面：顶上留给折线的数值
        if (y0 - top > f.fs * 2) text(c, fmtNum(row.vs[0] * k), cx, y0 - f.fs * 0.85, { size: f.fs * 0.78, weight: 700, fam: 'num', color: onColor(barC), maxW: bw * 1.1, a: clamp(k * 2 - 1) })
      })
      const pts: Pt[] = rows.map((row, i) => [r.x + slot * (i + 0.5), yR(row.vs[1])])
      const kl = m.k(1.35, 1.2, E.io3)
      c.shadowColor = rgba(lc, 0.5)
      c.shadowBlur = u
      polyline(c, pts, kl, lc, u * 0.5)
      noShadow(c)
      const bg = bgOf(f)
      pts.forEach((p, i) => {
        const kp = reach(kl, i, n)
        if (kp <= 0) return
        marker(m, p[0], p[1], u * 0.7, lc, bg, kp)
        text(c, `${fmtNum(rows[i].vs[1], { dec: 1, trim: true })}%`, p[0], p[1] - u * 2.4, { size: f.fs * 0.82, weight: 800, fam: 'num', color: lc, a: kp, stroke: bg, sw: u * 0.55 })
      })
      xLabels(m, f, rows.map((row) => row.label), rows.map((_, i) => r.x + slot * (i + 0.5)), r.y + r.h + f.fs * 1.25, m.k(0.4, 0.8), slot)
    }
  }),

  motion({
    id: 'ch-pareto',
    name: '帕累托图',
    cat: 'chart',
    sec: 6.5,
    build: 2.9,
    note: '二八法则：原因按次数从多到少排，折线是累计占比（右轴），关键线以内的「关键少数」用强调色并写出结论。投诉 / 退货 / 故障原因分析用',
    params: chartParams({
      title: '退货原因分析',
      sub: '近 90 天退货订单 · 按原因归类',
      data: '尺码不合适:412, 与描述不符:236, 质量问题:158, 物流太慢:74, 不喜欢颜色:52, 价格变动:31, 其他:22',
      unit: '单',
      source: '售后系统',
      accent: '#EF4444',
      extra: [P.num('cut', '关键线（累计占比 %）', 80, 50, 95, 1)]
    }),
    draw(m) {
      const f = chartFrame(m)
      const rows = parseRows(m.s('data')).filter((r) => r.v > 0).sort((a, b) => b.v - a.v).slice(0, 12)
      if (!rows.length) return
      const { c, u } = m
      const total = rows.reduce((a, r) => a + r.v, 0)
      const cut = clamp(m.n('cut', 80), 1, 99)
      const cum: number[] = []
      let run = 0
      for (const row of rows) {
        run += row.v
        cum.push((run / total) * 100)
      }
      // 左轴 0..合计、右轴 0..100%：两轴是同一把尺，网格线按 20% 一格对齐
      const pctT: Ticks = { lo: 0, hi: 100, step: 20, ticks: [0, 20, 40, 60, 80, 100] }
      const cntT: Ticks = { lo: 0, hi: total, step: total / 5, ticks: pctT.ticks.map((p) => (total * p) / 100) }
      const fmtL = (v: number): string => fmtNum(v, { wan: total >= 1e5, dec: total >= 1e5 ? 1 : 0 })
      const fmtR = (v: number): string => `${v}%`
      const gutL = gutterFor(m, cntT, f.fs, fmtL)
      const gutR = gutterFor(m, pctT, f.fs, fmtR)
      const r = { x: f.x + gutL, y: f.y + u * 3.2, w: f.w - gutL - gutR, h: f.h - u * 3.2 - f.fs * 2.4 }
      const kg = m.k(0.3, 0.9, E.out2)
      const y = gridY(m, f, cntT, r, { k: kg, fmt: fmtL })
      rightLabels(m, f, pctT, r, kg, fmtR, f.th.sub)
      const n = rows.length
      const slot = r.w / n
      const bw = slot * 0.72
      const keyN = Math.max(1, cum.findIndex((v) => v >= cut - 1e-9) + 1 || n)
      const muted = mutedOf(f)
      rows.forEach((row, i) => {
        const k = m.k(0.55 + i * 0.07, 0.8, E.out4)
        const cx = r.x + slot * (i + 0.5)
        const top = y(row.v * k)
        const col = i < keyN ? f.acc : muted
        bar(m, cx - bw / 2, top, bw, y(0) - top, col, u * 0.4)
        const inside = y(0) - top > f.fs * 2.2
        text(c, fmtNum(row.v * k), cx, inside ? top + f.fs * 0.9 : top - u * 1.4, {
          size: f.fs * 0.8,
          weight: 700,
          fam: 'num',
          color: inside ? onColor(col) : f.th.sub,
          maxW: bw,
          a: clamp(k * 2 - 1),
          shadow: inside ? undefined : f.halo,
          blur: u * 0.4
        })
      })
      const pts: Pt[] = rows.map((_, i) => [r.x + slot * (i + 0.5), y((cum[i] / 100) * total)])
      const kl = m.k(1.3, 1.2, E.io3)
      polyline(c, pts, kl, f.th.ink, u * 0.36)
      const bg = bgOf(f)
      pts.forEach((p, i) => {
        const kp = reach(kl, i, n)
        if (kp <= 0) return
        marker(m, p[0], p[1], u * 0.6, f.th.ink, bg, kp)
        if (i < keyN) text(c, pct(cum[i], 1), p[0] - u * 1.2, p[1] - u * 2, { size: f.fs * 0.78, weight: 700, fam: 'num', color: f.th.ink, align: 'right', a: kp, stroke: bg, sw: u * 0.5 })
      })
      const kc = m.k(2.0, 0.6)
      if (kc > 0) {
        const yc = y((cut / 100) * total)
        m.alpha(kc)
        line(c, r.x, yc, r.x + r.w * E.out3(kc), yc, f.acc, Math.max(1, u * 0.2), [u * 0.8, u * 0.6])
        m.alpha(1)
      }
      const ks = m.k(2.3, 0.5, E.outBack)
      if (ks > 0) {
        const s = `前 ${keyN} 项占 ${pct(cum[keyN - 1], 1)}`
        const tw = measure(c, s, { size: f.fs * 0.92, weight: 800 }) + u * 2.6
        const py = r.y + r.h * 0.42
        m.alpha(clamp(ks))
        fillRR(c, r.x + r.w - tw, py, tw, f.fs * 1.9, f.fs * 0.95, f.acc)
        text(c, s, r.x + r.w - tw / 2, py + f.fs * 0.95, { size: f.fs * 0.92, weight: 800, color: onColor(f.acc) })
        m.alpha(1)
      }
      xLabels(m, f, rows.map((row) => row.label), rows.map((_, i) => r.x + slot * (i + 0.5)), r.y + r.h + f.fs * 1.25, m.k(0.4, 0.8), slot)
    }
  }),

  motion({
    id: 'ch-diverging',
    name: '正负条形图',
    cat: 'chart',
    sec: 6,
    build: 2.6,
    note: '有涨有跌的一组数：零线居中，增长向右（强调色）、下降向左（红），自动按大小排序。各行业同比 / 人口净流入 / 盈亏对比用',
    params: chartParams({
      title: '各行业招聘需求同比',
      sub: '2024 年三季度 vs 2023 年三季度',
      data: '新能源:38.6, 人工智能:31.2, 医疗健康:12.4, 跨境电商:9.8, 制造业:3.1, 教育培训:-6.5, 传统零售:-12.3, 房地产:-21.7',
      unit: '%',
      source: '招聘平台数据',
      accent: '#22C55E',
      extra: [P.color('neg', '负值颜色', '#EF4444'), P.flag('sort', '从大到小排序', true)]
    }),
    draw(m) {
      const f = chartFrame(m)
      let rows = parseRows(m.s('data')).slice(0, 12)
      if (!rows.length) return
      if (m.b('sort', true)) rows = rows.slice().sort((a, b) => b.v - a.v)
      const { c, u } = m
      const neg = m.col('neg', '#EF4444')
      const dec = rowsDecimals(rows)
      const isPct = m.s('unit').trim() === '%'
      const fv = (v: number): string => `${v > 0 ? '+' : ''}${fmtNum(v, { dec })}${isPct ? '%' : ''}`
      const n = rows.length
      const { y0, rowH } = rowsLayout(f, n, u * 7.6)
      const ls = Math.min(f.fs * 1.02, rowH * 0.42)
      const labW = Math.min(f.w * 0.3, Math.max(...rows.map((r) => measure(c, r.label, { size: ls, weight: 700 }))) + u * 1.6)
      const valW = Math.max(...rows.map((r) => measure(c, fv(r.v), { size: ls * 0.95, weight: 800, fam: 'num' }))) + u * 1.4
      const px = f.x + labW
      const pw = f.w - labW
      const lo = Math.min(0, ...rows.map((r) => r.v))
      const hi = Math.max(0, ...rows.map((r) => r.v))
      const scale = (pw - valW * (lo < 0 ? 2 : 1)) / (hi - lo || 1)
      const x0 = px + (lo < 0 ? valW : 0) - lo * scale
      const bh = Math.max(u * 1.4, rowH * 0.52)
      const kz = m.k(0.3, 0.6)
      line(c, x0, y0 - u, x0, y0 - u + (rowH * n + u * 2) * E.out3(kz), f.th.axis, Math.max(1, u * 0.2))
      rows.forEach((row, i) => {
        const cy = y0 + rowH * (i + 0.5)
        const kr = m.k(0.4 + i * 0.09, 0.45)
        const kb = m.k(0.55 + i * 0.09, 0.85, E.out4)
        if (kr <= 0) return
        m.alpha(kr)
        if (i % 2 === 0) fillRR(c, f.x - u, cy - rowH / 2, f.w + u * 2, rowH, u * 0.5, rgba(f.th.ink, 0.03))
        text(c, row.label, f.x, cy, { size: ls, weight: 700, color: f.th.ink, align: 'left', maxW: labW - u * 1.2, shadow: f.halo, blur: u * 0.5 })
        const w = row.v * scale * kb
        const col = row.v >= 0 ? f.acc : neg
        fillRR(c, Math.min(x0, x0 + w), cy - bh / 2, Math.abs(w), bh, row.v >= 0 ? [0, u * 0.5, u * 0.5, 0] : [u * 0.5, 0, 0, u * 0.5], col)
        text(c, fv(row.v * kb), x0 + w + (row.v >= 0 ? u * 0.9 : -u * 0.9), cy + u * 0.05, { size: ls * 0.95, weight: 800, fam: 'num', color: col, align: row.v >= 0 ? 'left' : 'right', shadow: f.halo, blur: u * 0.5 })
        m.alpha(1)
      })
    }
  }),

  motion({
    id: 'ch-dumbbell',
    name: '哑铃对比图',
    cat: 'chart',
    sec: 6.5,
    build: 2.8,
    note: '同一指标两个时间点的对比：灰点是之前，彩点从灰点滑到现在的位置，右侧写变化幅度。数据写 `北京:47/51`（之前/之后）',
    params: chartParams({
      title: '五年间平均通勤时间变化',
      sub: '单程 · 2019 vs 2024',
      data: '北京:47/51, 上海:42/45, 广州:38/40, 深圳:36/39, 成都:35/34, 杭州:34/37, 武汉:36/35',
      dataLabel: '数据（名称:之前/之后）',
      unit: '分钟',
      source: '城市通勤监测报告',
      accent: '#F97316',
      extra: [P.text('series', '两个时间点（/ 分隔）', '2019/2024')]
    }),
    draw(m) {
      const names = seriesOf(m, '2019/2024')
      const acc = m.col('accent', '#F97316')
      const oldC = m.s('theme') === 'light' ? '#9AA1AD' : '#8A93A6'
      const f = chartFrame(m, { legend: [[names[0] ?? '之前', oldC], [names[1] ?? '之后', acc]] })
      const rows = parseRows(m.s('data')).filter((r) => r.vs.length >= 2).slice(0, 10)
      if (!rows.length) return
      const { c, u } = m
      const n = rows.length
      const dec = rowsDecimals(rows)
      const all = rows.flatMap((r) => r.vs.slice(0, 2))
      const span = Math.max(...all) - Math.min(...all) || 1
      const t = niceTicks(Math.min(...all) - span * 0.3, Math.max(...all) + span * 0.3, 5)
      const ls = f.fs
      const labW = Math.min(f.w * 0.24, Math.max(...rows.map((r) => measure(c, r.label, { size: ls, weight: 700 }))) + u * 1.4)
      const chgW = measure(c, '+00.0%', { size: ls * 0.92, weight: 800, fam: 'num' }) + u * 1.6
      const r = { x: f.x + labW, y: f.y + u, w: f.w - labW - chgW, h: f.h - u - f.fs * 2.2 }
      const X = gridX(m, f, t, r, m.k(0.3, 0.9, E.out2))
      const rowH = r.h / n
      rows.forEach((row, i) => {
        const [a, b] = row.vs
        const cy = r.y + rowH * (i + 0.5)
        const ka = m.k(0.5 + i * 0.1, 0.4, E.outBack)
        const kb = m.k(0.85 + i * 0.1, 0.8, E.io3)
        if (ka <= 0) return
        text(c, row.label, f.x, cy, { size: ls, weight: 700, color: f.th.ink, align: 'left', maxW: labW - u, a: clamp(ka), shadow: f.halo, blur: u * 0.5 })
        const xa = X(a)
        const xb = X(lerp(a, b, kb))
        if (kb > 0) {
          c.strokeStyle = lin(c, xa, 0, xb + 0.01, 0, [rgba(oldC, 0.7), rgba(acc, 0.95)])
          c.lineWidth = u * 0.9
          c.lineCap = 'round'
          c.beginPath()
          c.moveTo(xa, cy)
          c.lineTo(xb, cy)
          c.stroke()
          c.lineCap = 'butt'
        }
        dot(c, xa, cy, u * 1.15 * clamp(ka, 0, 1.2), oldC)
        if (kb > 0) {
          dot(c, xb, cy, u * 1.5, acc)
          dot(c, xb, cy, u * 0.55, '#FFFFFF')
        }
        const up = b >= a
        const kv = m.k(1.6 + i * 0.1, 0.4)
        text(c, fmtNum(a, { dec }), xa + (up ? -u * 2 : u * 2), cy, { size: ls * 0.82, weight: 600, fam: 'num', color: f.th.sub, align: up ? 'right' : 'left', a: kv, shadow: f.halo, blur: u * 0.4 })
        text(c, fmtNum(b, { dec }), X(b) + (up ? u * 2.4 : -u * 2.4), cy, { size: ls * 0.9, weight: 800, fam: 'num', color: acc, align: up ? 'left' : 'right', a: kv, shadow: f.halo, blur: u * 0.4 })
        const ch = ((b - a) / Math.abs(a || 1)) * 100
        text(c, `${ch >= 0 ? '+' : ''}${fmtNum(ch, { dec: 1 })}%`, f.x + f.w, cy, { size: ls * 0.92, weight: 800, fam: 'num', color: ch >= 0 ? acc : f.th.sub, align: 'right', a: kv, shadow: f.halo, blur: u * 0.4 })
      })
    }
  }),

  motion({
    id: 'ch-lollipop',
    name: '棒棒糖图',
    cat: 'chart',
    sec: 6,
    build: 2.6,
    note: '比柱状图更轻的对比：细杆长出来，顶上的圆点弹出并写着数值；最大值强调色。类目 8–12 个又想看着清爽时用',
    params: chartParams({
      title: '各城市地铁日均客流',
      sub: '工作日均值 · 2024 年 9 月',
      data: '上海:1080, 北京:1010, 广州:880, 深圳:760, 成都:620, 杭州:430, 武汉:410, 重庆:390, 西安:360, 南京:330',
      unit: '万人次',
      source: '各地轨道交通公开数据',
      accent: '#06B6D4'
    }),
    draw(m) {
      const f = chartFrame(m)
      const rows = parseRows(m.s('data')).slice(0, 14)
      if (!rows.length) return
      const { c, u } = m
      const t = zeroTicks(rows.map((r) => r.v), 5, 1.18)
      const gut = gutterFor(m, t, f.fs)
      const r = { x: f.x + gut, y: f.y + u * 2, w: f.w - gut, h: f.h - u * 2 - f.fs * 2.4 }
      const y = gridY(m, f, t, r, { k: m.k(0.3, 0.9, E.out2), dash: true })
      const n = rows.length
      const slot = r.w / n
      const max = Math.max(...rows.map((rw) => rw.v))
      const hr = Math.min(slot * 0.44, u * 3.8)
      const dec = rowsDecimals(rows)
      const muted = shade(mutedOf(f), f.th.id === 'light' ? -0.15 : 0.22)
      rows.forEach((row, i) => {
        const k = m.k(0.55 + i * 0.08, 0.7, E.out3)
        const kh = m.k(0.95 + i * 0.08, 0.5, E.outBack)
        const cx = r.x + slot * (i + 0.5)
        const top = y(row.v * k)
        const hot = row.v === max
        const col = hot ? f.acc : muted
        line(c, cx, y(0), cx, top, col, Math.max(1, u * 0.35))
        if (kh > 0) {
          const rad = hr * kh
          if (hot) dot(c, cx, top, rad * 1.35, rgba(f.acc, 0.22))
          dot(c, cx, top, rad, col)
          text(c, fmtNum(row.v, { dec, wan: row.v >= 1e5 }), cx, top + u * 0.05, { size: Math.min(f.fs * 0.82, hr * 0.62), weight: 800, fam: 'num', color: onColor(col), maxW: rad * 1.75, a: clamp(kh) })
        }
      })
      xLabels(m, f, rows.map((rw) => rw.label), rows.map((_, i) => r.x + slot * (i + 0.5)), r.y + r.h + f.fs * 1.25, m.k(0.4, 0.8), slot, rows.findIndex((rw) => rw.v === max))
    }
  }),

  motion({
    id: 'ch-slope',
    name: '斜率图',
    cat: 'chart',
    sec: 6.5,
    build: 2.9,
    note: '只看两个时间点谁升谁降：左右两列数值，中间连线一目了然；涨得最多的那条强调色加粗，下降的灰掉。份额此消彼长 / 排名变化用。数据写 `品牌:12/18`',
    params: chartParams({
      title: '五年间市场份额变化',
      sub: '国内智能手机出货份额',
      data: '品牌 A:18/22, 品牌 B:21/17, 品牌 C:14/16, 品牌 D:12/15, 品牌 E:20/12, 品牌 F:6/9',
      dataLabel: '数据（名称:之前/之后）',
      unit: '%',
      source: '市场研究机构',
      accent: '#10B981',
      extra: [P.text('series', '两个时间点（/ 分隔）', '2019/2024')]
    }),
    draw(m) {
      const f = chartFrame(m)
      const rows = parseRows(m.s('data')).filter((r) => r.vs.length >= 2).slice(0, 10)
      if (!rows.length) return
      const { c, u } = m
      const names = seriesOf(m, '2019/2024')
      const dec = rowsDecimals(rows)
      const isPct = m.s('unit').trim() === '%'
      const fv = (v: number): string => `${fmtNum(v, { dec })}${isPct ? '%' : ''}`
      const ls = f.fs
      const nameW = Math.max(...rows.map((r) => measure(c, r.label, { size: ls * 0.92, weight: 700 })))
      const valW = Math.max(...rows.flatMap((r) => r.vs.slice(0, 2)).map((v) => measure(c, fv(v), { size: ls, weight: 800, fam: 'num' })))
      const sideW = Math.min(f.w * 0.36, nameW + valW + u * 3.4)
      const xl = f.x + sideW
      const xr = f.x + f.w - sideW
      const top = f.y + f.fs * 2.8
      const bot = f.y + f.h - f.fs * 0.8
      const all = rows.flatMap((r) => r.vs.slice(0, 2))
      const lo = Math.min(...all)
      const hi = Math.max(...all)
      const Y = (v: number): number => bot - ((v - lo) / (hi - lo || 1)) * (bot - top)
      const kh = m.k(0.3, 0.5)
      text(c, names[0] ?? '之前', xl, f.y + f.fs * 0.9, { size: f.fs * 1.05, weight: 800, color: f.th.sub, a: kh, shadow: f.halo, blur: u * 0.5 })
      text(c, names[1] ?? '之后', xr, f.y + f.fs * 0.9, { size: f.fs * 1.05, weight: 800, color: f.th.ink, a: kh, shadow: f.halo, blur: u * 0.5 })
      line(c, xl, top - u * 1.5, xl, top - u * 1.5 + (bot - top + u * 3) * E.out3(kh), f.th.axis, Math.max(1, u * 0.18))
      line(c, xr, top - u * 1.5, xr, top - u * 1.5 + (bot - top + u * 3) * E.out3(kh), f.th.axis, Math.max(1, u * 0.18))
      const gains = rows.map((r) => r.vs[1] - r.vs[0])
      const best = gains.indexOf(Math.max(...gains))
      const ysL = spread(rows.map((r) => Y(r.vs[0])), ls * 1.5, top - ls, bot + ls)
      const ysR = spread(rows.map((r) => Y(r.vs[1])), ls * 1.5, top - ls, bot + ls)
      const order = rows.map((_, i) => i).sort((a, b) => (a === best ? 1 : b === best ? -1 : a - b))
      for (const i of order) {
        const row = rows[i]
        const hot = i === best
        const col = hot ? f.acc : gains[i] >= 0 ? rgba(f.acc, 0.5) : f.th.muted
        const kL = m.k(0.5 + i * 0.06, 0.4)
        const kLine = m.k(0.85 + i * 0.1, 0.9, E.io3)
        const kR = m.k(1.5 + i * 0.1, 0.4)
        const yA = Y(row.vs[0])
        const yB = Y(row.vs[1])
        polyline(c, [[xl, yA], [xr, yB]], kLine, col, hot ? u * 0.7 : u * 0.36)
        dot(c, xl, yA, u * (hot ? 1.1 : 0.8) * kL, col)
        if (kLine >= 1) dot(c, xr, yB, u * (hot ? 1.1 : 0.8), col)
        const tc = hot ? f.th.ink : f.th.sub
        const vl = fv(row.vs[0])
        const vr = fv(row.vs[1])
        text(c, vl, xl - u * 1.4, ysL[i], { size: ls, weight: 800, fam: 'num', color: tc, align: 'right', a: kL, shadow: f.halo, blur: u * 0.4 })
        const wl = measure(c, vl, { size: ls, weight: 800, fam: 'num' })
        text(c, row.label, xl - u * 2.4 - wl, ysL[i], { size: ls * 0.92, weight: 600, color: tc, align: 'right', maxW: sideW - wl - u * 3, a: kL, shadow: f.halo, blur: u * 0.4 })
        text(c, vr, xr + u * 1.4, ysR[i], { size: ls, weight: 800, fam: 'num', color: hot ? f.acc : tc, align: 'left', a: kR, shadow: f.halo, blur: u * 0.4 })
        const wr = measure(c, vr, { size: ls, weight: 800, fam: 'num' })
        text(c, row.label, xr + u * 2.4 + wr, ysR[i], { size: ls * 0.92, weight: 600, color: tc, align: 'left', maxW: sideW - wr - u * 3, a: kR, shadow: f.halo, blur: u * 0.4 })
      }
    }
  }),

  motion({
    id: 'ch-pyramid',
    name: '人口金字塔',
    cat: 'chart',
    sec: 6.5,
    build: 2.8,
    note: '左右对称的横条：左边一组、右边一组（男 / 女），中间一列是分组名，从下往上依次长出。年龄结构 / 用户画像用。数据从年轻到年长写 `18-24岁:9.6/12.4`',
    params: chartParams({
      title: '用户年龄与性别结构',
      sub: '注册用户占比',
      data: '18岁以下:3.2/3.8, 18-24岁:9.6/12.4, 25-30岁:11.8/14.2, 31-35岁:8.4/9.1, 36-40岁:5.2/5.8, 41-50岁:4.1/4.6, 50岁以上:2.6/3.2',
      dataLabel: '数据（分组:左/右，从年轻到年长）',
      unit: '%',
      source: '用户画像系统',
      accent: '#F472B6',
      extra: [P.text('series', '两组名称（左/右）', '男性/女性'), P.color('color2', '左侧颜色', '#60A5FA')]
    }),
    draw(m) {
      const names = seriesOf(m, '男性/女性')
      const left = m.col('color2', '#60A5FA')
      const acc = m.col('accent', '#F472B6')
      const f = chartFrame(m, { legend: [[names[0] ?? '左', left], [names[1] ?? '右', acc]] })
      const rows = parseRows(m.s('data')).filter((r) => r.vs.length >= 2).slice(0, 14)
      if (!rows.length) return
      const { c, u } = m
      const n = rows.length
      const dec = Math.max(1, rowsDecimals(rows))
      const ls = f.fs * 0.9
      const midW = Math.min(f.w * 0.26, Math.max(...rows.map((r) => measure(c, r.label, { size: ls, weight: 700 }))) + u * 2.6)
      const cx = f.x + f.w / 2
      const halfW = (f.w - midW) / 2
      const valW = measure(c, fmtNum(99.9, { dec }), { size: f.fs * 0.85, weight: 700, fam: 'num' }) + u * 1.2
      const scale = (halfW - valW) / Math.max(1e-9, ...rows.flatMap((r) => r.vs.slice(0, 2)))
      const rowH = Math.min(f.h / n, u * 7)
      const yTop = f.y + (f.h - rowH * n) / 2
      const bh = rowH * 0.74
      const sumL = rows.reduce((a, r) => a + r.vs[0], 0)
      const sumR = rows.reduce((a, r) => a + r.vs[1], 0)
      rows.forEach((row, i) => {
        const cy = yTop + rowH * (n - 1 - i + 0.5)
        const k = m.k(0.5 + i * 0.12, 0.7, E.out4)
        const kl = m.k(0.4 + i * 0.12, 0.4)
        text(c, row.label, cx, cy, { size: ls, weight: 700, color: f.th.ink, maxW: midW - u, a: kl, shadow: f.halo, blur: u * 0.4 })
        const wl = row.vs[0] * scale * k
        const wr = row.vs[1] * scale * k
        fillRR(c, cx - midW / 2 - wl, cy - bh / 2, wl, bh, [u * 0.5, 0, 0, u * 0.5], left)
        fillRR(c, cx + midW / 2, cy - bh / 2, wr, bh, [0, u * 0.5, u * 0.5, 0], acc)
        const kv = clamp(k * 2 - 1)
        text(c, fmtNum(row.vs[0], { dec }), cx - midW / 2 - wl - u * 0.8, cy, { size: f.fs * 0.82, weight: 700, fam: 'num', color: f.th.sub, align: 'right', a: kv, shadow: f.halo, blur: u * 0.4 })
        text(c, fmtNum(row.vs[1], { dec }), cx + midW / 2 + wr + u * 0.8, cy, { size: f.fs * 0.82, weight: 700, fam: 'num', color: f.th.sub, align: 'left', a: kv, shadow: f.halo, blur: u * 0.4 })
      })
      // 底部写两侧合计
      const ks = m.k(1.9, 0.5)
      const ty = yTop + rowH * n + f.fs * 0.9
      if (ty < f.y + f.h + f.fs) {
        text(c, `${names[0] ?? ''} 合计 ${fmtNum(sumL, { dec })}`, cx - midW / 2 - u, ty, { size: f.fs * 0.86, weight: 800, color: left, align: 'right', a: ks, shadow: f.halo, blur: u * 0.4 })
        text(c, `${names[1] ?? ''} 合计 ${fmtNum(sumR, { dec })}`, cx + midW / 2 + u, ty, { size: f.fs * 0.86, weight: 800, color: acc, align: 'left', a: ks, shadow: f.halo, blur: u * 0.4 })
      }
    }
  }),

  motion({
    id: 'ch-waffle',
    name: '华夫饼图',
    cat: 'chart',
    sec: 6,
    build: 2.8,
    note: '10×10 = 100 格，一格就是 1%，比饼图更容易数清楚。最多 4 类依次填满，旁边大字写第一类占比。数据写 `电商平台:46, 直播间:21 …`',
    params: chartParams({
      title: '年轻人在哪里买衣服',
      sub: '18–30 岁受访者 · 最主要的渠道',
      data: '电商平台:46, 线下门店:24, 直播间:21, 二手平台:9',
      unit: '%',
      source: '消费调研 · N = 2,000',
      accent: '#8B5CF6'
    }),
    draw(m) {
      const f = chartFrame(m, { aspect: 'square' })
      const rows = parseRows(m.s('data')).filter((r) => r.v > 0).slice(0, 4)
      if (!rows.length) return
      const { c, u } = m
      const total = rows.reduce((a, r) => a + r.v, 0)
      // 最大余数法：整数格子加起来正好 100
      const raw = rows.map((r) => (r.v / total) * 100)
      const cells = raw.map((v) => Math.floor(v))
      let left = 100 - cells.reduce((a, b) => a + b, 0)
      raw
        .map((v, i) => [v - Math.floor(v), i] as const)
        .sort((a, b) => b[0] - a[0])
        .forEach(([, i]) => {
          if (left > 0) {
            cells[i]++
            left--
          }
        })
      const colors = rows.map((_, i) => f.pal[i % f.pal.length])
      const owner: number[] = []
      cells.forEach((cnt, ci) => {
        for (let j = 0; j < cnt; j++) owner.push(ci)
      })
      const side = f.w > f.h * 1.15
      const gs = side ? Math.min(f.h, f.w * 0.56) : Math.min(f.w * 0.82, f.h * 0.64)
      const gx = side ? f.x : f.x + (f.w - gs) / 2
      const gy = side ? f.y + (f.h - gs) / 2 : f.y
      const cell = gs / 10
      const kt = m.k(0.3, 0.4)
      for (let i = 0; i < 100; i++) {
        const col = i % 10
        const row = 9 - Math.floor(i / 10)
        const x = gx + col * cell + cell / 2
        const y = gy + row * cell + cell / 2
        const s0 = cell * 0.84
        m.alpha(kt)
        fillRR(c, x - s0 / 2, y - s0 / 2, s0, s0, s0 * 0.2, f.th.track)
        const kf = m.k(0.6 + i * 0.014, 0.3, E.outBack)
        if (kf > 0 && owner[i] !== undefined) {
          const s = s0 * clamp(kf, 0, 1.15)
          m.alpha(1)
          fillRR(c, x - s / 2, y - s / 2, s, s, s * 0.2, colors[owner[i]])
        }
      }
      m.alpha(1)
      const kb = m.k(1.4, 0.6)
      const big = `${Math.round(cells[0] * m.k(0.6, 1.4, E.out3))}%`
      if (side) {
        const lx = gx + gs + u * 4
        text(c, big, lx, f.y + f.h * 0.2, { size: f.fs * 3.3, weight: 800, fam: 'num', color: colors[0], align: 'left', a: kb, shadow: f.halo, blur: u })
        text(c, rows[0].label, lx, f.y + f.h * 0.2 + f.fs * 2.4, { size: f.fs * 1.1, weight: 700, color: f.th.ink, align: 'left', maxW: f.x + f.w - lx, a: kb, shadow: f.halo, blur: u * 0.5 })
        rows.slice(1).forEach((row, j) => {
          const ky = f.y + f.h * 0.52 + j * f.fs * 2.1
          const ka = m.k(1.6 + j * 0.12, 0.4)
          fillRR(c, lx, ky - u * 0.8, u * 1.6, u * 1.6, u * 0.4, rgba(colors[j + 1], ka))
          text(c, row.label, lx + u * 2.6, ky, { size: f.fs * 0.95, weight: 600, color: f.th.sub, align: 'left', maxW: (f.x + f.w - lx) * 0.6, a: ka, shadow: f.halo, blur: u * 0.4 })
          text(c, `${cells[j + 1]}%`, f.x + f.w, ky, { size: f.fs * 1.02, weight: 800, fam: 'num', color: f.th.ink, align: 'right', a: ka, shadow: f.halo, blur: u * 0.4 })
        })
      } else {
        const by = gy + gs + f.fs * 2.2
        text(c, big, f.x, by + f.fs * 0.6, { size: f.fs * 2.8, weight: 800, fam: 'num', color: colors[0], align: 'left', a: kb, shadow: f.halo, blur: u })
        text(c, rows[0].label, f.x, by + f.fs * 2.7, { size: f.fs * 1.0, weight: 700, color: f.th.ink, align: 'left', maxW: f.w * 0.42, a: kb, shadow: f.halo, blur: u * 0.5 })
        const lx = f.x + f.w * 0.48
        rows.slice(1).forEach((row, j) => {
          const ky = by - f.fs * 0.2 + j * f.fs * 1.75
          const ka = m.k(1.6 + j * 0.12, 0.4)
          fillRR(c, lx, ky - u * 0.75, u * 1.5, u * 1.5, u * 0.4, rgba(colors[j + 1], ka))
          text(c, row.label, lx + u * 2.4, ky, { size: f.fs * 0.9, weight: 600, color: f.th.sub, align: 'left', maxW: f.w * 0.32, a: ka, shadow: f.halo, blur: u * 0.4 })
          text(c, `${cells[j + 1]}%`, f.x + f.w, ky, { size: f.fs * 0.98, weight: 800, fam: 'num', color: f.th.ink, align: 'right', a: ka, shadow: f.halo, blur: u * 0.4 })
        })
      }
    }
  }),

  motion({
    id: 'ch-pictogram',
    name: '象形图',
    cat: 'chart',
    sec: 6,
    build: 2.8,
    note: '「每 10 个人里就有 6 个……」：一排小人图标依次出现，按比例上色（小数部分只涂一部分），下面一句结论。讲比例 / 人群占比最直观',
    params: chartParams({
      title: '每 10 个大学生',
      sub: '使用 AI 工具辅助学习的比例',
      source: '高校学习方式调查',
      accent: '#F59E0B',
      extra: [
        P.num('value', '亮起几个', 6.4, 0, 100, 0.1, undefined, 'text'),
        P.num('total', '一共几个', 10, 2, 100, 1),
        P.text('icon', '图标（Tabler 名）', 'user'),
        P.text('statement', '结论', '就有 6.4 个在用 AI 辅助学习')
      ]
    }).filter((p) => p.key !== 'unit'),
    draw(m) {
      const f = chartFrame(m)
      const { c, u } = m
      const N = Math.round(clamp(m.n('total', 10), 1, 100))
      const value = clamp(m.n('value', 6.4), 0, N)
      const name = m.s('icon', 'user').trim() || 'user'
      // 竖屏卡片窄：10 个以内排成两行，图标能大一倍
      const per = N <= 10 ? (m.P && N > 5 ? Math.ceil(N / 2) : N) : 10
      const rowsN = Math.ceil(N / per)
      const textH = f.fs * 7.2
      const size = Math.min((f.w / per) * 0.8, ((f.h - textH) / rowsN) * 0.84)
      const gw = (f.w / per) * per
      const x0 = f.x + (f.w - gw) / 2
      const y0 = f.y + (f.h - textH - size * 1.12 * rowsN) / 2 + size * 0.56
      const muted = f.th.id === 'light' ? 'rgba(21,23,28,0.14)' : 'rgba(255,255,255,0.16)'
      const kf = m.k(1.2, 1.1, E.io2)
      const lit = value * kf
      for (let i = 0; i < N; i++) {
        const col = i % per
        const row = Math.floor(i / per)
        const x = x0 + (f.w / per) * (col + 0.5)
        const y = y0 + row * size * 1.12
        const ki = m.k(0.4 + i * (0.6 / N), 0.35, E.outBack)
        if (ki <= 0) continue
        const s = size * clamp(ki, 0, 1.15)
        icon(c, name, x, y, s, muted, { fill: true })
        const part = clamp(lit - i)
        if (part > 0) {
          c.save()
          c.beginPath()
          c.rect(x - s / 2, y - s / 2, s * part, s)
          c.clip()
          icon(c, name, x, y, s, f.acc, { fill: true })
          c.restore()
        }
      }
      const ty = y0 + size * 1.12 * (rowsN - 1) + size * 0.56 + f.fs * 2.2
      const kt = m.k(1.5, 0.5)
      const big = `${fmtNum(lit, { dec: decOf(value) })}`
      text(c, big, f.x + f.w / 2 - u, ty + f.fs * 0.4, { size: f.fs * 3.2, weight: 800, fam: 'num', color: f.acc, align: 'right', a: kt, shadow: f.halo, blur: u })
      text(c, `/ ${N}`, f.x + f.w / 2 + u, ty + f.fs * 0.8, { size: f.fs * 1.5, weight: 700, fam: 'num', color: f.th.sub, align: 'left', a: kt, shadow: f.halo, blur: u * 0.5 })
      para(c, m.s('statement'), f.x + f.w / 2, ty + f.fs * 3.2, { size: f.fs * 1.08, weight: 700, color: f.th.ink, maxW: f.w * 0.92, lines: 2, lh: 1.4, reveal: m.k(1.8, 0.6, E.lin), shadow: f.halo, blur: u * 0.5 })
    }
  }),

  motion({
    id: 'ch-radial',
    name: '环形柱状图',
    cat: 'chart',
    sec: 6,
    build: 2.6,
    note: '一圈柱子（一天 24 小时 / 一年 12 个月都行），柱长按数值、越高越亮，顺时针依次长出；圆心写峰值。看「一天里什么时候最活跃」用',
    params: chartParams({
      title: '一天中什么时候刷视频',
      sub: '各时段播放量占全天比例',
      data: '0时:4.2,1时:2.6,2时:1.5,3时:0.9,4时:0.6,5时:0.7,6时:1.4,7时:2.8,8时:3.6,9时:3.4,10时:3.5,11时:3.9,12时:5.6,13时:5.2,14时:3.9,15时:3.6,16时:3.8,17时:4.3,18时:5.1,19时:6.2,20时:7.4,21时:8.3,22时:8.1,23时:6.6',
      unit: '%',
      source: '平台播放日志',
      accent: '#F43F5E',
      extra: [P.text('peakLabel', '峰值说明', '最高峰')]
    }),
    draw(m) {
      const f = chartFrame(m, { aspect: 'square' })
      const rows = parseRows(m.s('data')).slice(0, 48)
      if (rows.length < 3) return
      const { c, u } = m
      const n = rows.length
      const max = Math.max(...rows.map((r) => r.v), 1e-9)
      const cx = f.x + f.w / 2
      const cy = f.y + f.h / 2
      const R = Math.min(f.w, f.h) * 0.42
      const R0 = R * 0.4
      const step = TAU / n
      const bw = Math.min(((TAU * R0) / n) * 0.74, u * 2.6)
      const base = f.th.id === 'light' ? '#C9CED6' : '#3A4152'
      const kg = m.k(0.3, 0.6)
      m.alpha(kg)
      for (const q of [0.5, 1]) {
        c.setLineDash([u * 0.4, u * 0.6])
        c.strokeStyle = f.th.grid
        c.lineWidth = Math.max(1, u * 0.1)
        circle(c, cx, cy, R0 + (R - R0) * q)
        c.stroke()
      }
      c.setLineDash([])
      m.alpha(1)
      const peak = rows.reduce((bi, r, i) => (r.v > rows[bi].v ? i : bi), 0)
      c.lineCap = 'round'
      rows.forEach((row, i) => {
        const k = m.k(0.5 + i * (1.1 / n), 0.6, E.out3)
        if (k <= 0) return
        const a = -Math.PI / 2 + i * step
        const len = (R - R0) * (row.v / max) * k
        const t = Math.pow(row.v / max, 1.4)
        c.strokeStyle = i === peak ? f.acc : mixColor(base, f.acc, t * 0.85)
        c.lineWidth = bw
        c.beginPath()
        c.moveTo(cx + Math.cos(a) * (R0 + bw / 2), cy + Math.sin(a) * (R0 + bw / 2))
        c.lineTo(cx + Math.cos(a) * (R0 + bw / 2 + Math.max(0.01, len)), cy + Math.sin(a) * (R0 + bw / 2 + Math.max(0.01, len)))
        c.stroke()
      })
      c.lineCap = 'butt'
      const every = n >= 20 ? Math.round(n / 8) : n >= 10 ? 2 : 1
      rows.forEach((row, i) => {
        if (i % every && i !== peak) return
        const a = -Math.PI / 2 + i * step
        const rr0 = R + u * 2.6
        text(c, row.label, cx + Math.cos(a) * rr0, cy + Math.sin(a) * rr0, { size: f.fs * 0.8, weight: i === peak ? 800 : 500, color: i === peak ? f.acc : f.th.faint, a: m.k(0.9 + i * 0.02, 0.4), shadow: f.halo, blur: u * 0.4 })
      })
      const kc = m.k(1.6, 0.6, E.outBack)
      text(c, m.s('peakLabel', '最高峰'), cx, cy - R0 * 0.42, { size: f.fs * 0.8, weight: 600, color: f.th.sub, a: clamp(kc), shadow: f.halo, blur: u * 0.4 })
      text(c, rows[peak].label, cx, cy, { size: R0 * 0.36, weight: 800, color: f.th.ink, maxW: R0 * 1.6, a: clamp(kc), shadow: f.halo, blur: u * 0.6 })
      const unit = m.s('unit').trim()
      text(c, `${fmtNum(rows[peak].v, { dec: rowsDecimals(rows) })}${unit === '%' ? '%' : ''}`, cx, cy + R0 * 0.42, { size: f.fs * 1.0, weight: 800, fam: 'num', color: f.acc, a: clamp(kc), shadow: f.halo, blur: u * 0.4 })
    }
  }),

  motion({
    id: 'ch-sunburst',
    name: '旭日图',
    cat: 'chart',
    sec: 6.5,
    build: 2.8,
    note: '两层构成：内圈是大类、外圈是大类下面的小项，内圈先转开、外圈再跟上，圆心写合计。支出结构 / 流量来源细分用。数据写 `大类/小项:数值`',
    params: chartParams({
      title: '月度开销去哪了',
      sub: '按大类与明细拆分',
      data: '居住/房租:3200, 居住/水电网:420, 餐饮/外卖:1350, 餐饮/买菜:780, 餐饮/聚餐:620, 出行/通勤:380, 出行/打车:260, 学习/课程:480, 学习/书籍:120, 娱乐/演出:340, 娱乐/会员:160',
      dataLabel: '数据（大类/小项:数值）',
      unit: '元',
      source: '个人记账',
      accent: '#6366F1',
      extra: [P.text('center', '圆心说明', '本月合计')]
    }),
    draw(m) {
      const f = chartFrame(m, { aspect: 'square' })
      const rows = parseRows(m.s('data')).filter((r) => r.v > 0).slice(0, 30)
      if (!rows.length) return
      const { c, u } = m
      const groups: Array<{ name: string; v: number; kids: Array<{ name: string; v: number }> }> = []
      for (const row of rows) {
        const [pa, ch] = row.label.split(/[/／>＞]/).map((s) => s.trim())
        let g = groups.find((it) => it.name === pa)
        if (!g) groups.push((g = { name: pa || '其他', v: 0, kids: [] }))
        g.v += row.v
        g.kids.push({ name: ch || pa, v: row.v })
      }
      const total = groups.reduce((a, g) => a + g.v, 0)
      const cx = f.x + f.w / 2
      const cy = f.y + f.h / 2
      const R = Math.min(f.w, f.h) * 0.45
      const r0 = R * 0.34
      const r1 = R * 0.64
      const r2 = R
      const k1 = m.k(0.5, 1.0, E.io3)
      const k2 = m.k(0.95, 1.0, E.io3)
      const sep = bgOf(f)
      let a = -Math.PI / 2
      groups.forEach((g, gi) => {
        const span = (g.v / total) * TAU
        const col = f.pal[gi % f.pal.length]
        const end1 = Math.min(a + span, -Math.PI / 2 + TAU * k1)
        if (end1 > a) {
          c.beginPath()
          c.arc(cx, cy, r1, a, end1)
          c.arc(cx, cy, r0, end1, a, true)
          c.closePath()
          c.fillStyle = col
          c.fill()
          c.strokeStyle = sep
          c.lineWidth = u * 0.3
          c.stroke()
        }
        let b = a
        g.kids.forEach((kid, ki) => {
          const ks = (kid.v / total) * TAU
          const end2 = Math.min(b + ks, -Math.PI / 2 + TAU * k2)
          if (end2 > b) {
            c.beginPath()
            c.arc(cx, cy, r2, b, end2)
            c.arc(cx, cy, r1 + u * 0.5, end2, b, true)
            c.closePath()
            c.fillStyle = mixColor(col, f.th.id === 'light' ? '#FFFFFF' : '#0E1118', 0.18 + (ki % 4) * 0.13)
            c.fill()
            c.strokeStyle = sep
            c.lineWidth = u * 0.25
            c.stroke()
          }
          const mid = b + ks / 2
          const rm = (r1 + r2) / 2
          const kl = m.k(1.7 + ki * 0.05, 0.4)
          if (ks * rm > measure(c, kid.name, { size: f.fs * 0.78, weight: 700 }) * 1.05 && kl > 0)
            text(c, kid.name, cx + Math.cos(mid) * rm, cy + Math.sin(mid) * rm, { size: f.fs * 0.78, weight: 700, color: '#FFFFFF', a: kl, shadow: 'rgba(0,0,0,0.45)', blur: u * 0.4 })
          b += ks
        })
        const mid = a + span / 2
        const rm = (r0 + r1) / 2
        const kl = m.k(1.2 + gi * 0.06, 0.4)
        if (span > 0.32 && kl > 0) {
          text(c, g.name, cx + Math.cos(mid) * rm, cy + Math.sin(mid) * rm - f.fs * 0.45, { size: f.fs * 0.86, weight: 800, color: onColor(col), a: kl })
          text(c, pct((g.v / total) * 100, 0), cx + Math.cos(mid) * rm, cy + Math.sin(mid) * rm + f.fs * 0.5, { size: f.fs * 0.8, weight: 700, fam: 'num', color: onColor(col), a: kl })
        }
        a += span
      })
      const kc = m.k(0.6, 1.4, E.out3)
      text(c, fmtNum(total * kc), cx, cy - f.fs * 0.3, { size: r0 * 0.42, weight: 800, fam: 'num', color: f.th.ink, maxW: r0 * 1.7, shadow: f.halo, blur: u })
      text(c, m.s('center', '合计'), cx, cy + r0 * 0.38, { size: f.fs * 0.8, weight: 600, color: f.th.sub, maxW: r0 * 1.6, a: m.k(0.8, 0.5), shadow: f.halo, blur: u * 0.5 })
    }
  }),

  motion({
    id: 'ch-bar-race',
    name: '动态排名条形图',
    cat: 'chart',
    sec: 9,
    build: 1.4,
    note: '经典「排名大赛」：时间往前走，条形跟着数值增长并实时换位，背景大字是当前期次，底部进度轴。数据写 `名称:各期数值用 / 分隔`，期次写在「期次」里；片段越长跑得越慢',
    params: chartParams({
      title: '城市 GDP 排名变化',
      sub: '前 8 名 · 2016–2024',
      data: '上海:2.82/3.27/3.87/4.47/5.39; 北京:2.57/3.03/3.61/4.16/4.98; 深圳:1.95/2.42/2.77/3.24/3.68; 广州:1.96/2.29/2.50/2.88/3.10; 重庆:1.77/2.04/2.50/2.91/3.22; 苏州:1.55/1.86/2.02/2.40/2.67; 成都:1.22/1.53/1.77/2.08/2.35; 杭州:1.13/1.35/1.61/1.88/2.19; 武汉:1.19/1.48/1.56/1.89/2.11; 南京:1.05/1.28/1.48/1.69/1.85',
      dataLabel: '数据（名称:第1期/第2期/…；分号分隔）',
      unit: '万亿元',
      source: '各市统计公报（约数）',
      accent: '#F59E0B',
      extra: [P.text('periods', '期次（/ 分隔）', '2016/2018/2020/2022/2024'), P.num('top', '显示前几名', 8, 3, 12, 1)]
    }),
    draw(m) {
      const f = chartFrame(m)
      const rows = parseRows(m.s('data')).filter((r) => r.vs.length >= 2).slice(0, 20)
      if (!rows.length) return
      const { c, u } = m
      const periods = m.s('periods').split(/[/／,，;；|、]+/).map((s) => s.trim()).filter(Boolean)
      const np = Math.max(...rows.map((r) => r.vs.length))
      const topN = Math.max(1, Math.min(rows.length, Math.round(m.n('top', 8))))
      const race = clamp((m.t - 1.0) / Math.max(0.6, m.D - 2.4))
      const valAt = (vs: number[], tau: number): number => {
        const pos = tau * (np - 1)
        const i = Math.min(np - 2, Math.floor(pos))
        const a = vs[Math.min(i, vs.length - 1)]
        const b = vs[Math.min(i + 1, vs.length - 1)]
        return lerp(a, b, E.io2(pos - i))
      }
      const rankOf = (tau: number): number[] => {
        const vals = rows.map((r) => valAt(r.vs, tau))
        const order = rows.map((_, i) => i).sort((p, q) => vals[q] - vals[p])
        const rank = rows.map(() => 0)
        order.forEach((ri, k) => (rank[ri] = k))
        return rank
      }
      // 换位要平滑：名次取最近一小段时间里的平均名次（纯时间函数，任意 seek 结果一致）
      const S = 6
      const pos = rows.map(() => 0)
      for (let s = 0; s < S; s++) rankOf(clamp(race - s * 0.012)).forEach((v, i) => (pos[i] += v / S))
      const vals = rows.map((r) => valAt(r.vs, race))
      const vmax = Math.max(...vals) || 1
      const dec = Math.max(1, rowsDecimals(rows))
      const plotH = f.h - f.fs * 3
      const labW = Math.min(f.w * 0.24, Math.max(...rows.map((r) => measure(c, r.label, { size: f.fs, weight: 700 }))) + u * 1.6)
      const valW = measure(c, fmtNum(vmax, { dec }), { size: f.fs, weight: 800, fam: 'num' }) + u * 2
      const bx = f.x + labW
      const bwMax = f.w - labW - valW
      const rowH = plotH / topN
      const bh = rowH * 0.72
      const pIdx = Math.min(np - 1, Math.round(race * (np - 1)))
      const ka = m.k(0.4, 0.6)
      const period = periods[pIdx] ?? String(pIdx + 1)
      text(c, period, f.x + f.w - u, f.y + plotH - u, { size: Math.min(plotH * 0.3, f.w * 0.2), weight: 800, fam: 'num', color: rgba(f.th.ink, 0.12), align: 'right', base: 'bottom', a: ka })
      const k0 = m.k(0.4, 0.8, E.out3)
      c.save()
      c.beginPath()
      c.rect(f.x - u * 2, f.y - u, f.w + u * 4, plotH + u)
      c.clip()
      rows.forEach((row, i) => {
        if (pos[i] > topN + 0.6) return
        const y = f.y + rowH * pos[i] + (rowH - bh) / 2
        const col = f.pal[i % f.pal.length]
        m.alpha(clamp(topN + 0.4 - pos[i]) * ka)
        const w = ((bwMax * vals[i]) / vmax) * k0
        fillRR(c, bx, y, w, bh, [0, u * 0.6, u * 0.6, 0], lin(c, bx, 0, bx + w, 0, [shade(col, -0.18), col]))
        text(c, row.label, bx - u * 1.1, y + bh / 2, { size: Math.min(f.fs, bh * 0.6), weight: 700, color: f.th.ink, align: 'right', maxW: labW - u * 1.4, shadow: f.halo, blur: u * 0.4 })
        text(c, fmtNum(vals[i] * k0, { dec }), bx + w + u * 1, y + bh / 2, { size: Math.min(f.fs, bh * 0.6), weight: 800, fam: 'num', color: f.th.ink, align: 'left', shadow: f.halo, blur: u * 0.4 })
      })
      c.restore()
      m.alpha(1)
      // 进度轴
      const ty = f.y + f.h - f.fs * 1.1
      const tx0 = bx
      const tx1 = f.x + f.w - u
      line(c, tx0, ty, tx1, ty, f.th.axis, Math.max(1, u * 0.2))
      for (let i = 0; i < np; i++) {
        const x = lerp(tx0, tx1, i / Math.max(1, np - 1))
        dot(c, x, ty, u * 0.45, i <= pIdx ? f.acc : f.th.axis)
        text(c, periods[i] ?? String(i + 1), x, ty + f.fs * 0.95, { size: f.fs * 0.72, weight: i === pIdx ? 800 : 500, fam: 'num', color: i === pIdx ? f.th.ink : f.th.faint, shadow: f.halo, blur: u * 0.3 })
      }
      line(c, tx0, ty, lerp(tx0, tx1, race), ty, f.acc, u * 0.4)
      dot(c, lerp(tx0, tx1, race), ty, u * 0.9, f.acc)
    }
  }),

  motion({
    id: 'ch-kpi',
    name: 'KPI 指标卡',
    cat: 'chart',
    sec: 6,
    build: 2.6,
    note: '经营看板四宫格：每格一个指标——大数字滚动、环比涨跌胶囊、底部迷你走势。数据写 `成交额:3.86/12.5/28/30/33…`（数值/变化%/走势点…），每格单位写在「每格单位」',
    params: chartParams({
      title: '本月经营概览',
      sub: '截至 9 月 30 日 · 环比上月',
      data: '成交额:3.86/12.5/28/30/29/33/35/38/41, 订单数:12.8/8.2/9.6/10.1/10.4/10.9/11.6/12.2/12.8, 客单价:302/3.9/280/284/290/288/295/298/302, 退款率:2.4/-0.6/3.4/3.2/3.1/2.9/2.8/2.6/2.4',
      dataLabel: '数据（指标:数值/变化%/走势点…）',
      source: '经营驾驶舱',
      accent: '#22C55E',
      extra: [P.text('units', '每格单位（/ 分隔）', '亿元/万单/元/%'), P.text('better', '「降了才好」的格（序号，逗号分隔）', '4'), P.color('down', '变差的颜色', '#EF4444')]
    }).filter((p) => p.key !== 'unit'),
    draw(m) {
      const f = chartFrame(m)
      const rows = parseRows(m.s('data')).slice(0, 6)
      if (!rows.length) return
      const { c, u } = m
      const units = m.s('units').split(/[/／|]/).map((s) => s.trim())
      const better = new Set(m.s('better').split(/[,，\s]+/).map(Number).filter((v) => v > 0))
      const downC = m.col('down', '#EF4444')
      const n = rows.length
      const cols = n <= 1 ? 1 : n <= 4 ? 2 : 3
      const rws = Math.ceil(n / cols)
      const gap = u * 1.6
      const tw = (f.w - gap * (cols - 1)) / cols
      const th = Math.min((f.h - gap * (rws - 1)) / rws, tw * 0.82)
      const top = f.y + (f.h - (th * rws + gap * (rws - 1))) / 2
      rows.forEach((row, i) => {
        const x0 = f.x + (i % cols) * (tw + gap)
        const y0 = top + Math.floor(i / cols) * (th + gap)
        const k = m.k(0.4 + i * 0.12, 0.55, E.out3)
        if (k <= 0) return
        m.alpha(k)
        c.save()
        c.translate(0, (1 - k) * u * 2.4)
        fillRR(c, x0, y0, tw, th, u * 1.2, rgba(f.th.ink, f.th.id === 'light' ? 0.045 : 0.06))
        strokeRR(c, x0 + 0.5, y0 + 0.5, tw - 1, th - 1, u * 1.2, rgba(f.th.ink, 0.09), 1)
        const pad = Math.min(u * 2, tw * 0.08)
        const chg = row.vs[1]
        const good = Number.isFinite(chg) ? (better.has(i + 1) ? chg <= 0 : chg >= 0) : true
        const col = good ? f.acc : downC
        text(c, row.label, x0 + pad, y0 + pad + f.fs * 0.5, { size: f.fs * 0.88, weight: 600, color: f.th.sub, align: 'left', maxW: tw * 0.5 })
        if (row.vs.length >= 2 && Number.isFinite(chg)) {
          const s = `${chg >= 0 ? '▲' : '▼'} ${fmtNum(Math.abs(chg), { dec: 1 })}%`
          const pw = measure(c, s, { size: f.fs * 0.78, weight: 800, fam: 'num' }) + u * 1.8
          fillRR(c, x0 + tw - pad - pw, y0 + pad + f.fs * 0.5 - f.fs * 0.7, pw, f.fs * 1.4, f.fs * 0.7, rgba(col, 0.16))
          text(c, s, x0 + tw - pad - pw / 2, y0 + pad + f.fs * 0.5, { size: f.fs * 0.78, weight: 800, fam: 'num', color: col })
        }
        const v = row.vs[0]
        const kn = m.k(0.6 + i * 0.12, 1.2, E.out3)
        const ns = Math.min(th * 0.3, tw * 0.2)
        const nw = text(c, fmtNum(v * kn, { dec: decOf(v) }), x0 + pad, y0 + th * 0.48, { size: ns, weight: 800, fam: 'num', color: f.th.ink, align: 'left', maxW: tw - pad * 2 - ns * 1.4 })
        text(c, units[i] ?? '', x0 + pad + nw + u * 0.8, y0 + th * 0.48 + ns * 0.2, { size: ns * 0.38, weight: 700, color: f.th.sub, align: 'left' })
        const sp = row.vs.slice(2)
        if (sp.length >= 2) {
          const sx = x0 + pad
          const sw = tw - pad * 2
          const sy = y0 + th * 0.66
          const sh = th * 0.24
          const lo = Math.min(...sp)
          const hi = Math.max(...sp)
          const pts: Pt[] = sp.map((v2, j) => [sx + (sw * j) / (sp.length - 1), sy + sh - ((v2 - lo) / (hi - lo || 1)) * sh])
          const ks = m.k(0.9 + i * 0.12, 1.0, E.io3)
          c.save()
          c.beginPath()
          c.rect(sx - 2, sy - u, sw * ks + 4, sh + u * 2)
          c.clip()
          c.beginPath()
          c.moveTo(pts[0][0], sy + sh)
          pts.forEach((p) => c.lineTo(p[0], p[1]))
          c.lineTo(pts[pts.length - 1][0], sy + sh)
          c.closePath()
          c.fillStyle = lin(c, 0, sy, 0, sy + sh, [rgba(col, 0.3), rgba(col, 0)])
          c.fill()
          c.restore()
          polyline(c, pts, ks, col, u * 0.35)
          if (ks >= 1) dot(c, pts[pts.length - 1][0], pts[pts.length - 1][1], u * 0.6, col)
        }
        c.restore()
        m.alpha(1)
      })
    }
  }),

  motion({
    id: 'ch-venn',
    name: '韦恩图',
    cat: 'chart',
    sec: 6,
    build: 2.6,
    note: '两个集合的交集：两个圆从两侧滑进来叠在一起，重叠部分亮起并写出交集数值。用户重合度 / 「既…又…」的人群 / 两种能力的交叉用',
    params: chartParams({
      title: '两个平台的用户重合度',
      sub: '月活用户 · 去重统计',
      source: '用户行为研究',
      accent: '#6366F1',
      extra: [
        P.text('setA', '左集合', '只用 A 平台'),
        P.text('valueA', '左独有', '41%'),
        P.text('setB', '右集合', '只用 B 平台'),
        P.text('valueB', '右独有', '27%'),
        P.text('both', '交集名称', '两个都用'),
        P.text('valueAB', '交集数值', '32%'),
        P.color('color2', '右侧颜色', '#22D3EE')
      ]
    }).filter((p) => p.key !== 'unit'),
    draw(m) {
      const f = chartFrame(m, { aspect: 'wide' })
      const { c, u } = m
      const colB = m.col('color2', '#22D3EE')
      const R = Math.min(f.h * 0.4, f.w * 0.27)
      const d = R * 1.12
      const cx = f.x + f.w / 2
      const cy = f.y + f.h * 0.56
      const ks = spring(Math.max(0, m.T - 0.35), 9, 0.6)
      const off = (1 - ks) * f.w * 0.3
      const ax = cx - d / 2 - off
      const bx = cx + d / 2 + off
      const ka = m.k(0.3, 0.4)
      m.alpha(ka)
      dot(c, ax, cy, R, rgba(f.acc, 0.34))
      dot(c, bx, cy, R, rgba(colB, 0.3))
      c.lineWidth = u * 0.3
      c.strokeStyle = f.acc
      circle(c, ax, cy, R)
      c.stroke()
      c.strokeStyle = colB
      circle(c, bx, cy, R)
      c.stroke()
      const ki = m.k(1.3, 0.5)
      if (ki > 0) {
        c.save()
        circle(c, ax, cy, R)
        c.clip()
        c.globalAlpha = m.A * ki
        dot(c, bx, cy, R, mixColor(f.acc, colB, 0.5))
        c.restore()
      }
      m.alpha(1)
      const kt = m.k(1.0, 0.45)
      text(c, m.s('setA'), ax - R * 0.3, cy - R - f.fs * 1.1, { size: f.fs * 1.0, weight: 800, color: f.acc, a: kt, maxW: R * 1.6, shadow: f.halo, blur: u * 0.5 })
      text(c, m.s('setB'), bx + R * 0.3, cy - R - f.fs * 1.1, { size: f.fs * 1.0, weight: 800, color: colB, a: kt, maxW: R * 1.6, shadow: f.halo, blur: u * 0.5 })
      const kv = m.k(1.2, 0.5, E.outBack)
      text(c, m.s('valueA'), ax - R * 0.44, cy, { size: R * 0.3, weight: 800, fam: 'num', color: f.th.ink, a: clamp(kv), maxW: R * 0.95, shadow: f.halo, blur: u * 0.6 })
      text(c, m.s('valueB'), bx + R * 0.44, cy, { size: R * 0.3, weight: 800, fam: 'num', color: f.th.ink, a: clamp(kv), maxW: R * 0.95, shadow: f.halo, blur: u * 0.6 })
      const kab = m.k(1.6, 0.5, E.outBack)
      text(c, m.s('valueAB'), cx, cy - R * 0.06, { size: R * 0.32, weight: 800, fam: 'num', color: '#FFFFFF', a: clamp(kab), maxW: R * 0.8, shadow: 'rgba(0,0,0,0.4)', blur: u * 0.6 })
      text(c, m.s('both'), cx, cy + R * 0.28, { size: f.fs * 0.82, weight: 700, color: '#FFFFFF', a: clamp(kab), maxW: R * 0.82, shadow: 'rgba(0,0,0,0.4)', blur: u * 0.5 })
    }
  }),

  motion({
    id: 'ch-parliament',
    name: '席位半圆图',
    cat: 'chart',
    sec: 6.5,
    build: 2.8,
    note: '半圆点阵：每个点是一票 / 一席 / 一个人，按占比从左到右依次涂色，中间写总数，竖线标过半。投票结果 / 评审打分 / 人群构成（总数 30–500）用。名字带「反对 / 中立」会自动用红 / 灰',
    params: chartParams({
      title: '新功能上线投票结果',
      sub: '全员投票',
      data: '赞成:156, 中立:42, 反对:70',
      unit: '票',
      source: '内部投票系统',
      accent: '#22C55E',
      extra: [P.text('centerLabel', '中间说明', '有效票'), P.flag('majority', '显示过半线', true)]
    }),
    draw(m) {
      const f = chartFrame(m, { aspect: 'wide' })
      const rows = parseRows(m.s('data')).filter((r) => r.v > 0).slice(0, 8)
      if (!rows.length) return
      const { c, u } = m
      const N = Math.max(1, Math.min(600, Math.round(rows.reduce((a, r) => a + r.v, 0))))
      const counts = rows.map((r) => Math.round(r.v))
      const colors = rows.map((r, i) =>
        /反对|否决|不满意|差评|不支持/.test(r.label) ? '#EF4444' : /中立|弃权|一般|未表态|观望/.test(r.label) ? (f.th.id === 'light' ? '#A3A9B4' : '#7C8596') : f.pal[i % f.pal.length]
      )
      const legendH = f.fs * 3
      const R = Math.min(f.w * 0.47, (f.h - legendH) * 0.96)
      const cx = f.x + f.w / 2
      const cy = f.y + R + u * 0.5
      const r0 = R * 0.42
      const q = (2 * N * ((R - r0) / (R + r0))) / Math.PI
      const nr = Math.max(2, Math.round((1 + Math.sqrt(1 + 4 * q)) / 2))
      const radii = Array.from({ length: nr }, (_, i) => r0 + ((R - r0) * i) / (nr - 1))
      const sumR = radii.reduce((a, b) => a + b, 0)
      const per = radii.map((rr0) => Math.max(1, Math.round((N * rr0) / sumR)))
      let diff = N - per.reduce((a, b) => a + b, 0)
      for (let i = nr - 1; diff !== 0; i = (i - 1 + nr) % nr) {
        if (diff < 0 && per[i] <= 1) continue
        per[i] += diff > 0 ? 1 : -1
        diff += diff > 0 ? -1 : 1
      }
      const seats: Array<{ x: number; y: number; a: number; r: number }> = []
      radii.forEach((rr0, i) => {
        for (let j = 0; j < per[i]; j++) {
          const a = per[i] === 1 ? Math.PI / 2 : Math.PI * (1 - j / (per[i] - 1))
          seats.push({ x: cx + Math.cos(a) * rr0, y: cy - Math.sin(a) * rr0, a, r: rr0 })
        }
      })
      seats.sort((p, q2) => q2.a - p.a || p.r - q2.r)
      const dr = ((R - r0) / Math.max(1, nr - 1)) * 0.4
      let party = 0
      let used = 0
      seats.forEach((s, i) => {
        while (party < counts.length - 1 && used >= counts[party]) {
          party++
          used = 0
        }
        used++
        const k = m.k(0.5 + (i / seats.length) * 1.3, 0.3, E.outBack)
        if (k <= 0) return
        dot(c, s.x, s.y, dr * clamp(k, 0, 1.2), colors[party])
      })
      if (m.b('majority', true)) {
        const km = m.k(1.9, 0.5)
        m.alpha(km)
        line(c, cx, cy - r0 * 0.9, cx, cy - R - u * 1.4, f.th.ink, Math.max(1, u * 0.2), [u * 0.6, u * 0.5])
        text(c, `过半 ${Math.floor(N / 2) + 1}`, cx + u * 1, cy - R - u * 1.2, { size: f.fs * 0.78, weight: 700, color: f.th.sub, align: 'left', shadow: f.halo, blur: u * 0.4 })
        m.alpha(1)
      }
      const kc = m.k(0.6, 1.5, E.out3)
      text(c, fmtNum(N * kc), cx, cy - r0 * 0.4, { size: r0 * 0.5, weight: 800, fam: 'num', color: f.th.ink, maxW: r0 * 1.7, shadow: f.halo, blur: u })
      text(c, m.s('centerLabel', '总数'), cx, cy - r0 * 0.02, { size: f.fs * 0.82, weight: 600, color: f.th.sub, a: m.k(0.8, 0.4), shadow: f.halo, blur: u * 0.4 })
      const ly = cy + f.fs * 1.7
      const items = rows.map((r, i) => `${r.label} ${counts[i]} · ${pct((counts[i] / N) * 100, 0)}`)
      const widths = items.map((s) => measure(c, s, { size: f.fs * 0.88, weight: 700 }) + u * 4.4)
      let lx = cx - widths.reduce((a, b) => a + b, 0) / 2
      items.forEach((s, i) => {
        const kl = m.k(1.7 + i * 0.12, 0.4)
        dot(c, lx + u * 0.8, ly, u * 0.8 * kl, colors[i])
        text(c, s, lx + u * 2.2, ly, { size: f.fs * 0.88, weight: 700, color: i === 0 ? f.th.ink : f.th.sub, align: 'left', a: kl, shadow: f.halo, blur: u * 0.4 })
        lx += widths[i]
      })
    }
  }),

  motion({
    id: 'ch-compare',
    name: '双数对比',
    cat: 'chart',
    sec: 5.5,
    build: 2.5,
    note: 'A vs B：两个大数字同时滚动，中间 VS，下面一根按比例切开的对比条，最后自动给出「是几倍 / 高出百分之几」（也可以自己写结论）。两款产品 / 两个方案 / 自己 vs 平均用',
    params: chartParams({
      title: '研发投入强度对比',
      sub: '2024 年 · 研发费用占营收比例',
      source: '年报 / 行业统计',
      accent: '#F97316',
      extra: [
        P.text('nameA', '左边名称', '公司 A'),
        P.num('valueA', '左边数值', 23.4, -1e9, 1e9, 0.1, undefined, 'text'),
        P.text('nameB', '右边名称', '行业平均'),
        P.num('valueB', '右边数值', 7.8, -1e9, 1e9, 0.1, undefined, 'text'),
        P.text('suffix', '数字后缀', '%'),
        P.text('statement', '结论（留空自动写）', ''),
        P.color('color2', '右边颜色', '#64748B')
      ]
    }).filter((p) => p.key !== 'unit'),
    draw(m) {
      const f = chartFrame(m, { aspect: 'wide' })
      const { c, u } = m
      const A = m.n('valueA', 23.4)
      const B = m.n('valueB', 7.8)
      const colB = m.col('color2', '#64748B')
      const suffix = m.s('suffix')
      const nameA = m.s('nameA', 'A')
      const nameB = m.s('nameB', 'B')
      const kn = m.k(0.5, 1.4, E.out3)
      const half = f.w / 2
      const numS = Math.min(f.h * 0.27, half * 0.27)
      const ny = f.y + f.h * 0.36
      const ka = m.k(0.3, 0.5)
      text(c, nameA, f.x + half * 0.5, ny - numS * 0.95, { size: f.fs * 1.05, weight: 700, color: f.th.sub, maxW: half * 0.9, a: ka, shadow: f.halo, blur: u * 0.4 })
      text(c, nameB, f.x + half * 1.5, ny - numS * 0.95, { size: f.fs * 1.05, weight: 700, color: f.th.sub, maxW: half * 0.9, a: ka, shadow: f.halo, blur: u * 0.4 })
      // 数字最宽到半边的 72%：中间要给 VS 徽章留出位置
      text(c, `${fmtNum(A * kn, { dec: decOf(A) })}${suffix}`, f.x + half * 0.46, ny, { size: numS, weight: 800, fam: 'num', color: f.acc, maxW: half * 0.72, shadow: f.halo, blur: u })
      text(c, `${fmtNum(B * kn, { dec: decOf(B) })}${suffix}`, f.x + half * 1.54, ny, { size: numS, weight: 800, fam: 'num', color: f.th.ink, maxW: half * 0.72, shadow: f.halo, blur: u })
      const kv = m.k(0.7, 0.5, E.outBack)
      dot(c, f.x + half, ny, u * 3.4 * clamp(kv, 0, 1.2), f.th.ink)
      text(c, 'VS', f.x + half, ny + u * 0.1, { size: u * 2.6, weight: 900, fam: 'impact', color: f.th.id === 'light' ? '#FBF9F4' : '#12151C', a: clamp(kv) })
      const by = f.y + f.h * 0.66
      const bh = Math.max(u * 1.6, f.h * 0.06)
      const share = Math.abs(A) + Math.abs(B) > 0 ? Math.abs(A) / (Math.abs(A) + Math.abs(B)) : 0.5
      const kb = m.k(1.1, 0.9, E.io3)
      fillRR(c, f.x, by, f.w, bh, bh / 2, f.th.track)
      const split = f.w * lerp(0.5, share, kb)
      fillRR(c, f.x, by, split - u * 0.3, bh, [bh / 2, 0, 0, bh / 2], f.acc)
      fillRR(c, f.x + split + u * 0.3, by, f.w - split - u * 0.3, bh, [0, bh / 2, bh / 2, 0], colB)
      text(c, pct(share * 100 * kb + 50 * (1 - kb), 0), f.x + u * 1.2, by + bh / 2, { size: Math.min(f.fs * 0.85, bh * 0.7), weight: 800, fam: 'num', color: onColor(f.acc), align: 'left', a: kb })
      text(c, pct((1 - share) * 100 * kb + 50 * (1 - kb), 0), f.x + f.w - u * 1.2, by + bh / 2, { size: Math.min(f.fs * 0.85, bh * 0.7), weight: 800, fam: 'num', color: onColor(colB), align: 'right', a: kb })
      let st = m.s('statement').trim()
      if (!st && B !== 0 && A / B > 0) {
        const ratio = A / B
        st = ratio >= 1.5 ? `${nameA}是${nameB}的 ${fmtNum(ratio, { dec: 1, trim: true })} 倍` : ratio <= 0.67 ? `${nameA}只有${nameB}的 ${fmtNum(ratio * 100, { dec: 0 })}%` : `${nameA}比${nameB}${ratio >= 1 ? '高' : '低'} ${fmtNum(Math.abs(ratio - 1) * 100, { dec: 1, trim: true })}%`
      }
      const ks = m.k(1.9, 0.5)
      if (st) text(c, st, f.x + f.w / 2, by + bh + f.fs * 2, { size: f.fs * 1.2, weight: 800, color: f.th.ink, maxW: f.w, a: ks, shadow: f.halo, blur: u * 0.5 })
    }
  }),

  motion({
    id: 'ch-odometer',
    name: '数字翻滚计数器',
    cat: 'chart',
    sec: 5,
    build: 2.8,
    note: '机械计数器：每一位数字像里程表一样滚动到位，个位转得最多、最后落定，落定时下方闪一道强调色，带千分位、前后缀。成交额 / 播放量 / 用户数「破纪录」时用',
    params: chartParams({
      title: '双十一全天成交额',
      sub: '截至 24:00 · 全平台',
      source: '平台实时大屏',
      accent: '#F5C451',
      extra: [
        P.num('value', '数值', 5403, 0, 1e12, 1, undefined, 'text'),
        P.num('dec', '小数位', 0, 0, 3, 1),
        P.text('prefix', '前缀', '¥'),
        P.text('suffix', '后缀', '亿')
      ]
    }).filter((p) => p.key !== 'unit'),
    draw(m) {
      const f = chartFrame(m, { aspect: 'wide' })
      const { c, u } = m
      const value = Math.max(0, m.n('value', 5403))
      const dec = Math.round(clamp(m.n('dec', 0), 0, 3))
      const chars = Array.from(fmtNum(value, { dec, sep: true }))
      const prefix = m.s('prefix')
      const suffix = m.s('suffix')
      const nd = chars.filter((ch) => /\d/.test(ch)).length
      const units = nd * 0.8 + (chars.length - nd) * 0.36 + (prefix ? 0.8 : 0) + (suffix ? 0.62 * Array.from(suffix).length + 0.3 : 0)
      const fs0 = Math.min(f.h * 0.5, (f.w * 0.96) / Math.max(1, units))
      const cw = fs0 * 0.72
      const ch = fs0 * 1.2
      const light = f.th.id === 'light'
      const wheel = light ? '#FFFFFF' : '#1B2030'
      const ink = light ? '#15171C' : '#F3F5F9'
      let x = f.x + (f.w - units * fs0) / 2
      const cy = f.y + f.h * 0.5
      if (prefix) {
        text(c, prefix, x + fs0 * 0.4, cy, { size: fs0 * 0.6, weight: 800, fam: 'num', color: f.acc, a: m.k(0.3, 0.5), shadow: f.halo, blur: u })
        x += fs0 * 0.8
      }
      let li = 0
      for (const chh of chars) {
        if (!/\d/.test(chh)) {
          text(c, chh, x + fs0 * 0.18, cy + fs0 * 0.3, { size: fs0 * 0.7, weight: 800, fam: 'num', color: f.th.sub, a: m.k(0.4, 0.5), shadow: f.halo, blur: u })
          x += fs0 * 0.36
          continue
        }
        const d = Number(chh)
        const spins = 1 + Math.min(3, li)
        const dur = 1.3 + li * 0.14
        const start = 0.45 + li * 0.04
        const kd = m.k(start, dur, E.out4)
        const p = (d + 10 * spins) * kd
        const wx = x + (fs0 * 0.8 - cw) / 2
        const wy = cy - ch / 2
        const k0 = m.k(0.15 + li * 0.04, 0.5, E.outBack)
        m.alpha(clamp(k0))
        c.save()
        c.translate(wx + cw / 2, cy)
        c.scale(1, clamp(k0, 0.2, 1.1))
        c.translate(-(wx + cw / 2), -cy)
        fillRR(c, wx, wy, cw, ch, cw * 0.14, lin(c, 0, wy, 0, wy + ch, [shade(wheel, light ? -0.08 : -0.3), shade(wheel, light ? 0 : 0.1), shade(wheel, light ? -0.08 : -0.3)]))
        c.save()
        rr(c, wx, wy, cw, ch, cw * 0.14)
        c.clip()
        const fl = Math.floor(p)
        for (let n2 = fl - 1; n2 <= fl + 2; n2++) {
          const dy = (n2 - p) * ch * 0.86
          if (Math.abs(dy) > ch) continue
          text(c, String(((n2 % 10) + 10) % 10), wx + cw / 2, cy + dy + fs0 * 0.04, { size: fs0, weight: 800, fam: 'num', color: ink })
        }
        c.fillStyle = lin(c, 0, wy, 0, wy + ch, [[0, light ? 'rgba(0,0,0,0.2)' : 'rgba(0,0,0,0.6)'], [0.3, 'rgba(0,0,0,0)'], [0.7, 'rgba(0,0,0,0)'], [1, light ? 'rgba(0,0,0,0.2)' : 'rgba(0,0,0,0.6)']])
        c.fillRect(wx, wy, cw, ch)
        c.restore()
        line(c, wx, cy, wx + cw, cy, light ? 'rgba(0,0,0,0.12)' : 'rgba(0,0,0,0.45)', Math.max(1, u * 0.15))
        c.restore()
        // 落定那一下：下方一道强调色闪光
        const land = start + dur * 0.82
        const flash = bell(seg(m.T, land, land + 0.5))
        if (flash > 0) {
          m.alpha(flash)
          fillRR(c, wx + cw * 0.1, wy + ch + u * 0.8, cw * 0.8, u * 0.6, u * 0.3, f.acc)
        }
        m.alpha(1)
        x += fs0 * 0.8
        li++
      }
      if (suffix) text(c, suffix, x + fs0 * 0.24, cy + fs0 * 0.16, { size: fs0 * 0.56, weight: 800, color: f.th.ink, align: 'left', a: m.k(0.5, 0.5), shadow: f.halo, blur: u })
    }
  })
]

export const CHARTS_C: MotionAssetDef[] = CHARTS_C1
