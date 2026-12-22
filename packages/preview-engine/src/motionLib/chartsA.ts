/**
 * 数据图表 · 第一组：柱 / 条 / 分组 / 堆叠 / 百分比 / 折线 / 多折线 / 堆叠面积 / 饼 / 环 / 玫瑰 / 雷达。
 */
import type { MotionAssetDef } from '../motion'
import { bar, chartFrame, chartParams, gridY, gutterFor, marker, niceTicks, rowsDecimals, valueTag, xLabels, zeroTicks, type Frame } from './chart'
import {
  E,
  P,
  TAU,
  clamp,
  dot,
  fillRR,
  fmtNum,
  lin,
  line,
  measure,
  mixColor,
  motion,
  onColor,
  parseRows,
  partial,
  polyline,
  rgba,
  shade,
  smoothPts,
  text,
  type M,
  type Pt
} from './kit'

/** 非重点数据的颜色：强调色压暗 / 压灰，不透明（网格线不会透出来） */
const mutedOf = (f: Frame): string => mixColor(f.acc, f.th.id === 'light' ? '#CDD1D8' : '#2F3646', f.th.id === 'light' ? 0.66 : 0.6)

/** 竖向条目在区域里居中分布 */
function rowsLayout(f: Frame, n: number, maxRow: number): { y0: number; rowH: number } {
  const rowH = Math.min(f.h / Math.max(1, n), maxRow)
  return { y0: f.y + (f.h - rowH * n) / 2, rowH }
}

/** 一组数值标签按 y 排开，保证上下至少 gap */
function spread(ys: number[], gap: number, lo: number, hi: number): number[] {
  const idx = ys.map((y, i) => [y, i] as const).sort((a, b) => a[0] - b[0])
  const out = ys.slice()
  let prev = -Infinity
  for (const [y, i] of idx) {
    const v = Math.max(y, prev + gap)
    out[i] = v
    prev = v
  }
  // 整体超出下界时往上推
  const over = Math.max(...out) - hi
  if (over > 0) for (let i = 0; i < out.length; i++) out[i] -= over
  return out.map((y) => Math.max(lo, y))
}

/** 系列名：/ 、逗号、分号都能分隔 */
const seriesOf = (m: M, fallback: string): string[] => {
  const split = (s: string): string[] => s.split(/[/／,，;；|、]+/).map((x) => x.trim()).filter(Boolean)
  const list = split(m.s('series', fallback))
  return list.length ? list : split(fallback)
}

const pct = (v: number, dec = 1): string => `${fmtNum(v, { dec, trim: true })}%`

export const CHARTS_A: MotionAssetDef[] = [
  motion({
    id: 'ch-bar',
    name: '柱状图',
    cat: 'chart',
    sec: 6,
    build: 2.6,
    note: '纵向柱状图：从 0 起的好看刻度、逐根生长、数值滚动；默认高亮最大值（聚光柱 + 数值气泡），可选均值虚线。月度 / 年度对比用',
    params: chartParams({
      title: '上半年月度销售额',
      sub: '含税口径 · 2024 年 1–6 月',
      data: '1月:128, 2月:156, 3月:142, 4月:189, 5月:214, 6月:268',
      unit: '万元',
      source: '公司经营数据',
      accent: '#4F8BFF',
      extra: [P.num('hi', '高亮第几根（0 = 最大值）', 0, 0, 12, 1), P.flag('avg', '显示均值线', true)]
    }),
    draw(m) {
      const f = chartFrame(m)
      const rows = parseRows(m.s('data')).slice(0, 14)
      if (!rows.length) return
      const { c, u } = m
      const vals = rows.map((r) => r.v)
      const t = zeroTicks(vals, 5)
      const dec = rowsDecimals(rows)
      const gut = gutterFor(m, t, f.fs)
      // 均值线的标注放在绘图区右边单独一列，不和柱子、刻度抢位置
      const avgOn = m.b('avg', true)
      const avg = vals.reduce((a, b) => a + b, 0) / rows.length
      const avgText = fmtNum(avg, { dec: Math.max(dec, 1), trim: true })
      const avgW = avgOn ? Math.max(measure(c, '均值', { size: f.fs * 0.8, weight: 700 }), measure(c, avgText, { size: f.fs * 0.92, weight: 800, fam: 'num' })) + u * 1.6 : 0
      const r = { x: f.x + gut, y: f.y + u * 3.4, w: f.w - gut - avgW, h: f.h - u * 3.4 - f.fs * 2.4 }
      const y = gridY(m, f, t, r, { k: m.k(0.3, 0.9, E.out2) })
      const n = rows.length
      const slot = r.w / n
      const bw = Math.min(slot * 0.58, u * 9)
      let hi = Math.round(m.n('hi', 0)) - 1
      if (hi < 0 || hi >= n) hi = vals.indexOf(Math.max(...vals))
      const y0 = y(0)
      const muted = mutedOf(f)
      const kHi = m.k(1.65, 0.5)
      // 聚光柱：高亮那根背后一道淡淡的光
      if (kHi > 0) {
        const cx = r.x + slot * (hi + 0.5)
        m.alpha(kHi)
        c.fillStyle = lin(c, 0, r.y, 0, y0, [rgba(f.acc, 0), rgba(f.acc, f.th.id === 'light' ? 0.1 : 0.16)])
        c.fillRect(cx - slot * 0.48, r.y, slot * 0.96, y0 - r.y)
        m.alpha(1)
      }
      rows.forEach((row, i) => {
        const k = m.k(0.55 + i * 0.08, 0.95, E.out4)
        const cx = r.x + slot * (i + 0.5)
        const top = y(row.v * k)
        bar(m, cx - bw / 2, Math.min(top, y0), bw, Math.abs(y0 - top), i === hi ? f.acc : muted, Math.min(u * 0.7, bw * 0.18))
        if (i === hi) valueTag(m, fmtNum(row.v, { dec }), cx, Math.min(top, y0) - u * 0.4, f.acc, kHi, { fg: onColor(f.acc) })
        if (i !== hi || kHi < 0.5)
          text(c, fmtNum(row.v * k, { dec }), cx, Math.min(top, y0) - u * 1.7, {
            size: f.fs * 0.92,
            weight: 700,
            fam: 'num',
            color: f.th.sub,
            a: clamp(k * 1.6 - 0.4) * (i === hi ? 1 - kHi * 2 : 1),
            shadow: f.halo,
            blur: u * 0.6
          })
      })
      xLabels(m, f, rows.map((row) => row.label), rows.map((_, i) => r.x + slot * (i + 0.5)), r.y + r.h + f.fs * 1.25, m.k(0.4, 0.8), slot, hi)
      if (avgOn) {
        const ka = m.k(1.9, 0.6)
        if (ka > 0) {
          const ya = y(avg)
          m.alpha(ka)
          line(c, r.x, ya, r.x + r.w * E.out3(ka), ya, f.th.ink, Math.max(1, u * 0.18), [u * 0.9, u * 0.7])
          const lx = r.x + r.w + u * 0.9
          text(c, '均值', lx, ya - f.fs * 0.56, { size: f.fs * 0.8, weight: 700, color: f.th.sub, align: 'left', shadow: f.halo, blur: u * 0.5 })
          text(c, avgText, lx, ya + f.fs * 0.52, { size: f.fs * 0.92, weight: 800, fam: 'num', color: f.th.ink, align: 'left', shadow: f.halo, blur: u * 0.5 })
          m.alpha(1)
        }
      }
    }
  }),

  motion({
    id: 'ch-rank',
    name: '条形排行',
    cat: 'chart',
    sec: 6,
    build: 2.6,
    note: '横向排行榜：自动从大到小排序、前三名奖牌色序号、逐行生长、数值滚动，第一名强调色。平台 / 城市 / 品牌排名用',
    params: chartParams({
      title: '短视频平台月活跃用户',
      sub: '2024 年第二季度 · 去重后',
      data: '抖音:7.6, 快手:4.1, 视频号:3.8, 小红书:2.6, B站:1.0, 微博:0.9',
      unit: '亿人',
      source: '第三方监测报告',
      accent: '#FF5A5F',
      extra: [P.flag('sort', '自动从大到小排序', true)]
    }),
    draw(m) {
      const f = chartFrame(m)
      let rows = parseRows(m.s('data')).slice(0, 9)
      if (!rows.length) return
      if (m.b('sort', true)) rows = rows.slice().sort((a, b) => b.v - a.v)
      const { c, u } = m
      const n = rows.length
      const max = Math.max(...rows.map((r) => r.v), 1e-9)
      const dec = rowsDecimals(rows)
      const { y0, rowH } = rowsLayout(f, n, u * 8.2)
      const ls = Math.min(f.fs * 1.12, rowH * 0.36)
      const labelW = Math.min(f.w * 0.3, Math.max(...rows.map((r) => measure(c, r.label, { size: ls, weight: 700 }))) + u * 1)
      const valW = measure(c, fmtNum(max, { dec }), { size: ls, weight: 800, fam: 'num' }) + u * 2
      const bx = f.x + u * 4.8 + labelW + u * 1.6
      const bwMax = f.x + f.w - valW - bx
      const bh = Math.max(u * 1.6, rowH * 0.38)
      const medal = ['#F5C451', '#C9D1DC', '#D9965B']
      const muted = mutedOf(f)
      rows.forEach((row, i) => {
        const cy = y0 + rowH * (i + 0.5)
        const kr = m.k(0.4 + i * 0.11, 0.5)
        const kb = m.k(0.55 + i * 0.11, 0.95, E.out4)
        if (kr <= 0) return
        m.alpha(kr)
        if (i < n - 1) line(c, f.x, cy + rowH / 2, f.x + f.w, cy + rowH / 2, f.th.grid, Math.max(1, u * 0.1))
        const rr0 = Math.min(u * 1.7, rowH * 0.24)
        dot(c, f.x + u * 2.1, cy, rr0, i < 3 ? medal[i] : f.th.track)
        text(c, String(i + 1), f.x + u * 2.1, cy + u * 0.08, { size: rr0 * 1.15, weight: 800, fam: 'num', color: i < 3 ? '#1B1D22' : f.th.sub })
        text(c, row.label, f.x + u * 4.8 + (1 - kr) * u * 2, cy, { size: ls, weight: 700, color: f.th.ink, align: 'left', maxW: labelW, shadow: f.halo, blur: u * 0.6 })
        fillRR(c, bx, cy - bh / 2, bwMax, bh, bh / 2, f.th.track)
        const bw = (bwMax * row.v * kb) / max
        bar(m, bx, cy - bh / 2, bw, bh, i === 0 ? f.acc : muted, bh / 2, { dir: 'right' })
        text(c, fmtNum(row.v * kb, { dec }), bx + bw + u * 1.2, cy + u * 0.1, {
          size: ls,
          weight: 800,
          fam: 'num',
          color: i === 0 ? f.acc : f.th.ink,
          align: 'left',
          shadow: f.halo,
          blur: u * 0.6
        })
      })
      m.alpha(1)
    }
  }),

  motion({
    id: 'ch-group-bar',
    name: '分组柱状图',
    cat: 'chart',
    sec: 6.5,
    build: 2.8,
    note: '两到三个系列并排对比（今年 vs 去年），图例在标题下；每组上方标同比增幅。数据写 `Q1:120/98`，系列名写在「系列名」里用 / 分隔',
    params: chartParams({
      title: '季度营收同比',
      sub: '2024 vs 2023 · 单季度',
      data: 'Q1:120/98, Q2:146/110, Q3:162/131, Q4:198/152',
      unit: '亿元',
      source: '年度财报',
      accent: '#3B82F6',
      extra: [P.text('series', '系列名（/ 分隔）', '2024 年/2023 年'), P.flag('yoy', '标注同比（第 1 系列比第 2 系列）', true)]
    }),
    draw(m) {
      const rows = parseRows(m.s('data')).slice(0, 10)
      const names = seriesOf(m, '2024 年/2023 年')
      const sCount = Math.max(1, Math.min(4, Math.max(...rows.map((r) => r.vs.length), 1)))
      const acc = m.col('accent', '#3B82F6')
      const light = m.s('theme') === 'light'
      const colors = Array.from({ length: sCount }, (_, j) => (j === 0 ? acc : mixColor(acc, light ? '#B8BEC9' : '#5A6478', 0.55 + j * 0.15)))
      const f = chartFrame(m, { legend: names.slice(0, sCount).map((name, j) => [name, colors[j]] as [string, string]) })
      if (!rows.length) return
      const { c, u } = m
      const t = zeroTicks(rows.flatMap((r) => r.vs), 5)
      const dec = rowsDecimals(rows)
      const gut = gutterFor(m, t, f.fs)
      const top = m.b('yoy', true) ? u * 5 : u * 2.6
      const r = { x: f.x + gut, y: f.y + top, w: f.w - gut, h: f.h - top - f.fs * 2.4 }
      const y = gridY(m, f, t, r, { k: m.k(0.3, 0.9, E.out2) })
      const n = rows.length
      const slot = r.w / n
      const gw = Math.min(slot * 0.74, u * 16)
      const bw = (gw / sCount) * 0.86
      const y0 = y(0)
      rows.forEach((row, i) => {
        const gx = r.x + slot * (i + 0.5) - gw / 2
        for (let j = 0; j < sCount; j++) {
          const v = row.vs[j] ?? 0
          const k = m.k(0.6 + i * 0.1 + j * 0.06, 0.9, E.out4)
          const x = gx + (gw / sCount) * j + (gw / sCount - bw) / 2
          const ty = y(v * k)
          bar(m, x, Math.min(ty, y0), bw, Math.abs(y0 - ty), colors[j], Math.min(u * 0.55, bw * 0.2))
          text(c, fmtNum(v * k, { dec }), x + bw / 2, Math.min(ty, y0) - u * 1.4, { size: f.fs * 0.78, weight: 700, fam: 'num', color: j === 0 ? f.th.ink : f.th.sub, a: clamp(k * 2 - 1), shadow: f.halo, blur: u * 0.5 })
        }
        if (m.b('yoy', true) && sCount >= 2 && row.vs[1]) {
          const ky = m.k(1.7 + i * 0.08, 0.45, E.outBack)
          const g = ((row.vs[0] - row.vs[1]) / Math.abs(row.vs[1])) * 100
          if (ky > 0) {
            const tx = gx + gw / 2
            const ty = r.y - u * 2.2
            const s = `${g >= 0 ? '+' : ''}${fmtNum(g, { dec: 1 })}%`
            const tw = measure(c, s, { size: f.fs * 0.86, weight: 800, fam: 'num' }) + u * 2
            m.alpha(clamp(ky))
            fillRR(c, tx - tw / 2, ty - u * 1.45, tw, u * 2.9, u * 1.45, rgba(f.acc, f.th.id === 'light' ? 0.12 : 0.2))
            text(c, s, tx, ty + u * 0.05, { size: f.fs * 0.86, weight: 800, fam: 'num', color: f.th.id === 'light' ? shade(f.acc, -0.25) : shade(f.acc, 0.35) })
            m.alpha(1)
          }
        }
      })
      xLabels(m, f, rows.map((row) => row.label), rows.map((_, i) => r.x + slot * (i + 0.5)), r.y + r.h + f.fs * 1.25, m.k(0.4, 0.8), slot)
    }
  }),

  motion({
    id: 'ch-stack-bar',
    name: '堆叠柱状图',
    cat: 'chart',
    sec: 6.5,
    build: 2.8,
    note: '每根柱子由几部分叠成（渠道构成 / 收入结构），自下而上依次长出，柱顶标合计。数据写 `2024:48/52/40`，系列名用 / 分隔',
    params: chartParams({
      title: '销售渠道结构变化',
      sub: '各渠道销售额，2020–2024',
      data: '2020:30/22/12, 2021:36/28/16, 2022:41/35/22, 2023:45/43/31, 2024:48/52/40',
      unit: '亿元',
      source: '企业年报整理',
      accent: '#6366F1',
      extra: [P.text('series', '系列名（/ 分隔）', '线下门店/电商平台/直播带货')]
    }),
    draw(m) {
      const rows = parseRows(m.s('data')).slice(0, 12)
      const names = seriesOf(m, '线下门店/电商平台/直播带货')
      const sCount = Math.max(1, Math.min(6, Math.max(1, ...rows.map((r) => r.vs.length))))
      const acc = m.col('accent', '#6366F1')
      const light = m.s('theme') === 'light'
      const colors = Array.from({ length: sCount }, (_, j) => mixColor(acc, light ? '#E3E6EC' : '#202636', (j / Math.max(1, sCount)) * 0.72))
      const f = chartFrame(m, { legend: names.slice(0, sCount).map((name, j) => [name, colors[j]] as [string, string]) })
      if (!rows.length) return
      const { c, u } = m
      const totals = rows.map((r) => r.vs.reduce((a, b) => a + b, 0))
      const t = zeroTicks(totals, 5)
      const dec = rowsDecimals(rows)
      const gut = gutterFor(m, t, f.fs)
      const r = { x: f.x + gut, y: f.y + u * 3.6, w: f.w - gut, h: f.h - u * 3.6 - f.fs * 2.4 }
      const y = gridY(m, f, t, r, { k: m.k(0.3, 0.9, E.out2) })
      const n = rows.length
      const slot = r.w / n
      const bw = Math.min(slot * 0.56, u * 10)
      const y0 = y(0)
      rows.forEach((row, i) => {
        const k = m.k(0.6 + i * 0.1, 1.1, E.io3)
        const cx = r.x + slot * (i + 0.5)
        const shown = totals[i] * k
        let acc0 = 0
        row.vs.slice(0, sCount).forEach((v, j) => {
          const a = Math.min(acc0, shown)
          const b = Math.min(acc0 + v, shown)
          acc0 += v
          if (b <= a) return
          const ya = y(a)
          const yb = y(b)
          const gap = j > 0 ? Math.max(1, u * 0.22) : 0
          const isTop = b >= acc0 - 1e-9 && j === Math.min(sCount, row.vs.length) - 1
          fillRR(c, cx - bw / 2, yb, bw, Math.max(0, ya - yb - gap), isTop ? [u * 0.6, u * 0.6, 0, 0] : 0, colors[j])
          if (ya - yb > f.fs * 1.4 && bw > u * 5)
            text(c, fmtNum(v, { dec }), cx, (ya + yb) / 2, { size: f.fs * 0.78, weight: 700, fam: 'num', color: onColor(colors[j], '#15171C', 'rgba(255,255,255,0.92)'), a: clamp((b - a) / Math.max(1e-9, v) * 2 - 1) })
        })
        const kt = m.k(1.5 + i * 0.1, 0.4)
        text(c, fmtNum(totals[i], { dec }), cx, y(shown) - u * 1.6, { size: f.fs, weight: 800, fam: 'num', color: f.th.ink, a: kt, shadow: f.halo, blur: u * 0.6 })
      })
      xLabels(m, f, rows.map((row) => row.label), rows.map((_, i) => r.x + slot * (i + 0.5)), y0 + f.fs * 1.25, m.k(0.4, 0.8), slot)
    }
  }),

  motion({
    id: 'ch-percent-bar',
    name: '百分比堆叠条',
    cat: 'chart',
    sec: 6,
    build: 2.6,
    note: '每行一根 100% 横条，看构成比例（满意度 / 年龄结构 / 用户分布）；块内直接写百分比，太窄的块不写。数据写 `一线城市:42/35/23`',
    params: chartParams({
      title: '不同城市的消费者满意度',
      sub: '抽样调查 · N = 3,200',
      data: '一线城市:42/35/23, 新一线:38/37/25, 二线城市:34/39/27, 三线及以下:29/38/33',
      unit: '%',
      source: '用户调研',
      accent: '#10B981',
      extra: [P.text('series', '系列名（/ 分隔）', '满意/一般/不满意')]
    }),
    draw(m) {
      const rows = parseRows(m.s('data')).slice(0, 7)
      const names = seriesOf(m, '满意/一般/不满意')
      const sCount = Math.max(1, Math.min(5, Math.max(1, ...rows.map((r) => r.vs.length))))
      const acc = m.col('accent', '#10B981')
      const light = m.s('theme') === 'light'
      const neg = light ? '#D64545' : '#F87171'
      const colors = Array.from({ length: sCount }, (_, j) =>
        j === 0 ? acc : j === sCount - 1 && sCount > 2 ? neg : mixColor(light ? '#9AA1AD' : '#5B6476', light ? '#C9CED6' : '#7B8496', j / Math.max(1, sCount - 1))
      )
      const f = chartFrame(m, { legend: names.slice(0, sCount).map((name, j) => [name, colors[j]] as [string, string]) })
      if (!rows.length) return
      const { c, u } = m
      const n = rows.length
      const { y0, rowH } = rowsLayout(f, n, u * 10)
      const bh = Math.min(u * 4.6, rowH * 0.42)
      rows.forEach((row, i) => {
        const vs = row.vs.slice(0, sCount)
        const total = vs.reduce((a, b) => a + b, 0) || 1
        const cy = y0 + rowH * (i + 0.5) + rowH * 0.12
        const kl = m.k(0.4 + i * 0.12, 0.5)
        const kb = m.k(0.6 + i * 0.12, 1.0, E.io3)
        text(c, row.label, f.x, cy - bh / 2 - f.fs * 0.85, { size: f.fs * 1.02, weight: 700, color: f.th.ink, align: 'left', a: kl, shadow: f.halo, blur: u * 0.6 })
        c.save()
        c.beginPath()
        c.rect(f.x, cy - bh, f.w * kb, bh * 2)
        c.clip()
        let x = f.x
        vs.forEach((v, j) => {
          const sw = (f.w * v) / total
          fillRR(c, x, cy - bh / 2, Math.max(0, sw - (j < vs.length - 1 ? u * 0.25 : 0)), bh, j === 0 ? [bh * 0.25, 0, 0, bh * 0.25] : j === vs.length - 1 ? [0, bh * 0.25, bh * 0.25, 0] : 0, colors[j])
          if (sw > u * 7) text(c, pct((v / total) * 100, 0), x + sw / 2, cy + u * 0.1, { size: Math.min(f.fs, bh * 0.5), weight: 800, fam: 'num', color: onColor(colors[j]) })
          x += sw
        })
        c.restore()
      })
    }
  }),

  motion({
    id: 'ch-line',
    name: '折线趋势图',
    cat: 'chart',
    sec: 6,
    build: 2.8,
    note: '单条趋势线：平滑曲线带发光笔头一路画过去，下方渐变面积，数据点逐个点亮，终点出数值气泡并引一条虚线到横轴。增长趋势 / 渗透率用',
    params: chartParams({
      title: '新能源汽车渗透率',
      sub: '新能源车销量占新车总销量比例',
      data: '2017:2.7, 2018:4.5, 2019:4.7, 2020:5.4, 2021:13.4, 2022:25.6, 2023:31.6, 2024:40.9',
      unit: '%',
      source: '行业协会统计',
      accent: '#22C55E',
      extra: [P.flag('smooth', '平滑曲线', true)]
    }),
    draw(m) {
      const f = chartFrame(m)
      const rows = parseRows(m.s('data')).slice(0, 24)
      if (rows.length < 2) return
      const { c, u } = m
      const vals = rows.map((r) => r.v)
      const lo = Math.min(...vals)
      const hi = Math.max(...vals)
      const t = niceTicks(lo >= 0 && lo < (hi - lo) * 0.6 ? 0 : lo - (hi - lo) * 0.1, hi + (hi - lo) * 0.08, 5)
      const dec = rowsDecimals(rows)
      const gut = gutterFor(m, t, f.fs)
      const r = { x: f.x + gut, y: f.y + u * 4, w: f.w - gut - u * 2, h: f.h - u * 4 - f.fs * 2.4 }
      const y = gridY(m, f, t, r, { k: m.k(0.3, 0.9, E.out2), dash: true })
      const n = rows.length
      const xs = rows.map((_, i) => r.x + (r.w * i) / (n - 1))
      const pts: Pt[] = rows.map((row, i) => [xs[i], y(row.v)])
      const curve = m.b('smooth', true) ? smoothPts(pts, 10) : pts
      const k = m.k(0.6, 1.7, E.io3)
      const head = partial(curve, k)
      const hx = head[head.length - 1][0]
      // 面积：裁到笔头位置
      c.save()
      c.beginPath()
      c.rect(r.x - 2, r.y - u * 10, hx - r.x + 2, r.h + u * 12)
      c.clip()
      c.beginPath()
      c.moveTo(curve[0][0], r.y + r.h)
      curve.forEach((p) => c.lineTo(p[0], p[1]))
      c.lineTo(curve[curve.length - 1][0], r.y + r.h)
      c.closePath()
      c.fillStyle = lin(c, 0, r.y, 0, r.y + r.h, [rgba(f.acc, f.th.id === 'light' ? 0.22 : 0.34), rgba(f.acc, 0)])
      c.fill()
      c.restore()
      c.shadowColor = rgba(f.acc, 0.55)
      c.shadowBlur = u * 1.6
      polyline(c, curve, k, f.acc, u * 0.62)
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      const ring = f.th.id === 'light' ? '#FBF9F4' : '#141821'
      pts.forEach((p) => {
        const kp = clamp((hx - p[0]) / (u * 3) + 0.001)
        if (p[0] <= hx + 0.5) marker(m, p[0], p[1], u * 0.7, f.acc, ring, E.outBack(kp))
      })
      if (k > 0 && k < 1) {
        const tip = head[head.length - 1]
        dot(c, tip[0], tip[1], u * 2.2, rgba(f.acc, 0.25))
        dot(c, tip[0], tip[1], u * 0.9, '#FFFFFF')
      }
      const kEnd = m.k(2.35, 0.5)
      if (kEnd > 0) {
        const last = pts[n - 1]
        m.alpha(kEnd)
        line(c, last[0], last[1], last[0], r.y + r.h, rgba(f.acc, 0.8), Math.max(1, u * 0.16), [u * 0.6, u * 0.6])
        m.alpha(1)
        valueTag(m, `${fmtNum(rows[n - 1].v, { dec })}${m.s('unit') === '%' ? '%' : ''}`, last[0], last[1] - u * 1.2, f.acc, kEnd, { fg: onColor(f.acc) })
      }
      const step = Math.ceil(n / Math.max(2, Math.floor(r.w / (u * 9))))
      xLabels(
        m,
        f,
        rows.map((row, i) => (i % step === 0 || i === n - 1 ? row.label : '')),
        xs,
        r.y + r.h + f.fs * 1.25,
        m.k(0.4, 0.8),
        (r.w / Math.max(1, n - 1)) * step,
        n - 1
      )
    }
  }),

  motion({
    id: 'ch-multi-line',
    name: '多折线对比',
    cat: 'chart',
    sec: 6.5,
    build: 2.9,
    note: '2–5 条线同框对比，线尾直接标系列名和最新值（自动避让，不用看图例）。指数走势 / 多地区对比用。数据写 `2020:92/108/96`',
    params: chartParams({
      title: '三大区域社零额指数',
      sub: '以 2019 年为 100',
      data: '2019:100/100/100, 2020:94/97/91, 2021:108/113/102, 2022:112/121/101, 2023:121/134/109, 2024:129/146/114',
      unit: '指数',
      source: '统计局公开数据',
      accent: '#F97316',
      extra: [P.text('series', '系列名（/ 分隔）', '华南/华东/华北')]
    }),
    draw(m) {
      const f = chartFrame(m)
      const rows = parseRows(m.s('data')).slice(0, 24)
      if (rows.length < 2) return
      const { c, u } = m
      const names = seriesOf(m, '华南/华东/华北')
      const sCount = Math.max(1, Math.min(5, Math.max(...rows.map((r) => r.vs.length))))
      const all = rows.flatMap((r) => r.vs.slice(0, sCount))
      const lo = Math.min(...all)
      const hi = Math.max(...all)
      const t = niceTicks(lo - (hi - lo) * 0.08, hi + (hi - lo) * 0.08, 5)
      const dec = rowsDecimals(rows)
      const gut = gutterFor(m, t, f.fs)
      const nameW = Math.max(...names.slice(0, sCount).map((s) => measure(c, s, { size: f.fs, weight: 700 })))
      const valW = Math.max(...rows[rows.length - 1].vs.slice(0, sCount).map((v) => measure(c, fmtNum(v, { dec }), { size: f.fs * 0.92, weight: 800, fam: 'num' })))
      const labW = Math.min(f.w * 0.36, nameW + valW + u * 5.4)
      const r = { x: f.x + gut, y: f.y + u * 2, w: f.w - gut - labW, h: f.h - u * 2 - f.fs * 2.4 }
      const y = gridY(m, f, t, r, { k: m.k(0.3, 0.9, E.out2), dash: true })
      const n = rows.length
      const xs = rows.map((_, i) => r.x + (r.w * i) / (n - 1))
      const colors = f.pal
      const ends: number[] = []
      for (let j = sCount - 1; j >= 0; j--) {
        const pts: Pt[] = rows.map((row, i) => [xs[i], y(row.vs[j] ?? row.v)])
        const k = m.k(0.6 + j * 0.18, 1.6, E.io3)
        polyline(c, smoothPts(pts, 8), k, colors[j], j === 0 ? u * 0.62 : u * 0.42)
        ends[j] = pts[n - 1][1]
      }
      const ys = spread(ends, f.fs * 1.5, r.y, r.y + r.h)
      for (let j = 0; j < sCount; j++) {
        const kl = m.k(2.1 + j * 0.12, 0.5)
        if (kl <= 0) continue
        const ex = xs[n - 1]
        m.alpha(kl)
        dot(c, ex, ends[j], u * 0.8, colors[j])
        line(c, ex + u * 1.2, ends[j], ex + u * 2.4, ys[j], rgba(colors[j], 0.7), Math.max(1, u * 0.14))
        const v = rows[n - 1].vs[j] ?? 0
        const nx = ex + u * 3
        const room = Math.max(u * 4, labW - u * 3 - valW - u * 1.4)
        text(c, names[j] ?? `系列${j + 1}`, nx, ys[j], { size: f.fs, weight: 700, color: colors[j], align: 'left', maxW: room, shadow: f.halo, blur: u * 0.6 })
        const nw = Math.min(room, measure(c, names[j] ?? '', { size: f.fs, weight: 700 }))
        text(c, fmtNum(v, { dec }), nx + nw + u * 1.4, ys[j], { size: f.fs * 0.92, weight: 800, fam: 'num', color: f.th.ink, align: 'left', shadow: f.halo, blur: u * 0.6 })
        m.alpha(1)
      }
      xLabels(m, f, rows.map((row) => row.label), xs, r.y + r.h + f.fs * 1.25, m.k(0.4, 0.8), r.w / Math.max(1, n - 1))
    }
  }),

  motion({
    id: 'ch-area-stack',
    name: '堆叠面积图',
    cat: 'chart',
    sec: 6.5,
    build: 2.8,
    note: '几个部分叠起来看总量和结构怎么随时间变（流量来源 / 收入构成）；从左往右展开，层与层之间描亮边。数据写 `1月:20/14/8`',
    params: chartParams({
      title: '店铺流量来源构成',
      sub: '日均访客，按渠道拆分',
      data: '1月:42/18/9, 2月:45/21/11, 3月:43/26/14, 4月:48/31/18, 5月:51/37/23, 6月:53/44/30, 7月:55/49/36',
      unit: '千人',
      source: '店铺后台',
      accent: '#0EA5E9',
      extra: [P.text('series', '系列名（/ 分隔）', '自然搜索/付费投放/私域社群')]
    }),
    draw(m) {
      const rows = parseRows(m.s('data')).slice(0, 24)
      const names = seriesOf(m, '自然搜索/付费投放/私域社群')
      const sCount = Math.max(1, Math.min(5, Math.max(1, ...rows.map((r) => r.vs.length))))
      const acc = m.col('accent', '#0EA5E9')
      const light = m.s('theme') === 'light'
      const colors = Array.from({ length: sCount }, (_, j) => mixColor(acc, light ? '#DDE2EA' : '#1C2333', (j / Math.max(1, sCount)) * 0.7))
      const f = chartFrame(m, { legend: names.slice(0, sCount).map((name, j) => [name, colors[j]] as [string, string]) })
      if (rows.length < 2) return
      const { c, u } = m
      const totals = rows.map((r) => r.vs.slice(0, sCount).reduce((a, b) => a + b, 0))
      const t = zeroTicks(totals, 5)
      const gut = gutterFor(m, t, f.fs)
      const r = { x: f.x + gut, y: f.y + u * 2.4, w: f.w - gut, h: f.h - u * 2.4 - f.fs * 2.4 }
      const y = gridY(m, f, t, r, { k: m.k(0.3, 0.9, E.out2) })
      const n = rows.length
      const xs = rows.map((_, i) => r.x + (r.w * i) / (n - 1))
      const k = m.k(0.6, 1.6, E.io3)
      c.save()
      c.beginPath()
      c.rect(r.x - 2, r.y - u, r.w * k + 4, r.h + u * 2)
      c.clip()
      const cum = rows.map(() => 0)
      for (let j = 0; j < sCount; j++) {
        const lower = cum.slice()
        rows.forEach((row, i) => (cum[i] += row.vs[j] ?? 0))
        const topPts = smoothPts(rows.map((_, i) => [xs[i], y(cum[i])] as Pt), 8)
        const botPts = smoothPts(rows.map((_, i) => [xs[i], y(lower[i])] as Pt), 8).reverse()
        c.beginPath()
        topPts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])))
        botPts.forEach((p) => c.lineTo(p[0], p[1]))
        c.closePath()
        c.fillStyle = lin(c, 0, r.y, 0, r.y + r.h, [rgba(colors[j], 0.95), rgba(colors[j], 0.78)])
        c.fill()
        polyline(c, topPts, 1, shade(colors[j], 0.35), Math.max(1, u * 0.22))
      }
      c.restore()
      // 最右边标每层的最新值
      const kv = m.k(2.3, 0.5)
      if (kv > 0) {
        let base = 0
        const last = rows[n - 1]
        for (let j = 0; j < sCount; j++) {
          const v = last.vs[j] ?? 0
          const mid = y(base + v / 2)
          base += v
          if (y(base - v) - y(base) > f.fs * 1.3)
            text(c, fmtNum(v), xs[n - 1] - u * 1.2, mid, { size: f.fs * 0.9, weight: 800, fam: 'num', color: onColor(colors[j]), align: 'right', a: kv })
        }
      }
      const step = Math.ceil(n / Math.max(2, Math.floor(r.w / (u * 8))))
      xLabels(m, f, rows.map((row, i) => (i % step === 0 || i === n - 1 ? row.label : '')), xs, r.y + r.h + f.fs * 1.25, m.k(0.4, 0.8), (r.w / Math.max(1, n - 1)) * step)
    }
  }),

  motion({
    id: 'ch-pie',
    name: '饼图',
    cat: 'chart',
    sec: 6,
    build: 2.6,
    note: '扇区顺时针扫开，最大块弹出强调，两侧引线标名称和占比（自动避让）。数据写数值或百分比都行，按合计算占比。构成不超过 6 项时用',
    params: chartParams({
      title: '月度家庭支出构成',
      sub: '一线城市三口之家，样本均值',
      data: '住房:32, 餐饮:24, 交通:12, 教育:14, 娱乐:8, 其他:10',
      unit: '%',
      source: '家庭消费调查',
      accent: '#F43F5E'
    }),
    draw(m) {
      const f = chartFrame(m, { aspect: 'square' })
      const rows = parseRows(m.s('data')).filter((r) => r.v > 0).slice(0, 8)
      if (!rows.length) return
      const { c, u } = m
      const total = rows.reduce((a, r) => a + r.v, 0)
      const cx = f.x + f.w / 2
      const cy = f.y + f.h / 2
      const R = Math.min(f.w * 0.27, f.h * 0.4)
      const big = rows.reduce((bi, r, i) => (r.v > rows[bi].v ? i : bi), 0)
      // 按大小排名配色：最大块强调色，其余用主题的分类色（相邻扇区一定分得开）
      const rank = rows.map((_, i) => i).sort((a, b) => rows[b].v - rows[a].v)
      const colors = rows.map(() => f.acc)
      rank.forEach((ri, order) => (colors[ri] = f.pal[order % f.pal.length]))
      const sweep = m.k(0.5, 1.3, E.io3) * TAU
      const pop = m.k(1.75, 0.6, E.outBack)
      const sep = f.th.id === 'light' ? '#FBF9F4' : f.th.id === 'dark' ? '#141823' : 'rgba(0,0,0,0.35)'
      let a0 = -Math.PI / 2
      const mids: Array<{ a: number; i: number }> = []
      rows.forEach((row, i) => {
        const span = (row.v / total) * TAU
        const end = Math.min(a0 + span, -Math.PI / 2 + sweep)
        const mid = a0 + span / 2
        mids.push({ a: mid, i })
        if (end > a0) {
          const off = i === big ? pop * u * 1.6 : 0
          const ox = Math.cos(mid) * off
          const oy = Math.sin(mid) * off
          c.beginPath()
          c.moveTo(cx + ox, cy + oy)
          c.arc(cx + ox, cy + oy, R * (i === big ? 1 + pop * 0.04 : 1), a0, end)
          c.closePath()
          c.fillStyle = colors[i]
          c.fill()
          c.strokeStyle = sep
          c.lineWidth = u * 0.35
          c.stroke()
        }
        a0 += span
      })
      // 引线标签：左右两侧分别排开
      const sides: Record<'L' | 'R', Array<{ y: number; i: number; a: number }>> = { L: [], R: [] }
      mids.forEach(({ a, i }) => sides[Math.cos(a) >= 0 ? 'R' : 'L'].push({ y: cy + Math.sin(a) * R * 1.22, i, a }))
        ; (['L', 'R'] as const).forEach((sd) => {
          const list = sides[sd]
          const ys = spread(list.map((it) => it.y), f.fs * 2.7, f.y + f.fs, f.y + f.h - f.fs)
          list.forEach((it, j) => {
            const kl = m.k(0.9 + (it.a + Math.PI / 2) / TAU * 1.2, 0.45)
            if (kl <= 0) return
            const dir = sd === 'R' ? 1 : -1
            const ax = cx + Math.cos(it.a) * R * 1.02
            const ay = cy + Math.sin(it.a) * R * 1.02
            const ex = cx + dir * (R * 1.18)
            const lx = cx + dir * (R * 1.18 + u * 3)
            m.alpha(kl)
            c.beginPath()
            c.moveTo(ax, ay)
            c.lineTo(ex, ys[j])
            c.lineTo(lx, ys[j])
            c.strokeStyle = rgba(f.th.ink, 0.45)
            c.lineWidth = Math.max(1, u * 0.14)
            c.stroke()
            dot(c, ax, ay, u * 0.4, f.th.ink)
            const row = rows[it.i]
            text(c, row.label, lx + dir * u * 0.8, ys[j] - f.fs * 0.62, { size: f.fs, weight: 600, color: f.th.sub, align: sd === 'R' ? 'left' : 'right', maxW: f.w / 2 - R * 1.2 - u * 4, shadow: f.halo, blur: u * 0.6 })
            text(c, pct((row.v / total) * 100, 1), lx + dir * u * 0.8, ys[j] + f.fs * 0.72, { size: f.fs * 1.18, weight: 800, fam: 'num', color: it.i === big ? f.acc : f.th.ink, align: sd === 'R' ? 'left' : 'right', shadow: f.halo, blur: u * 0.6 })
            m.alpha(1)
          })
        })
    }
  }),

  motion({
    id: 'ch-donut',
    name: '环形图',
    cat: 'chart',
    sec: 6,
    build: 2.6,
    note: '圆环分段依次长出，环心滚出合计；旁边图例列出每项数值和占比（竖屏在下、横屏在右）。份额 / 预算分配用',
    params: chartParams({
      title: '全年营销预算分配',
      sub: '合计按项目拆分',
      data: '信息流广告:420, 达人合作:310, 内容制作:180, 线下活动:90',
      unit: '万元',
      source: '市场部预算表',
      accent: '#8B5CF6',
      extra: [P.text('center', '环心说明', '全年预算')]
    }),
    draw(m) {
      const f = chartFrame(m, { aspect: 'square' })
      const rows = parseRows(m.s('data')).filter((r) => r.v > 0).slice(0, 7)
      if (!rows.length) return
      const { c, u } = m
      const total = rows.reduce((a, r) => a + r.v, 0)
      const side = f.w > f.h * 1.15
      const R = side ? Math.min(f.h * 0.42, f.w * 0.24) : Math.min(f.w * 0.3, f.h * 0.3)
      const cx = side ? f.x + R + u * 2 : f.x + f.w / 2
      const cy = side ? f.y + f.h / 2 : f.y + R + u * 1
      const th = R * 0.3
      // 按大小排名取分类色：最大项强调色，相邻段一定分得开
      const rank = rows.map((_, i) => i).sort((a, b) => rows[b].v - rows[a].v)
      const colors = rows.map(() => f.acc)
      rank.forEach((ri, order) => (colors[ri] = f.pal[order % f.pal.length]))
      const sorted = rows
      let a0 = -Math.PI / 2
      const gapA = 0.018
      sorted.forEach((row, i) => {
        const span = (row.v / total) * TAU
        const k = m.k(0.55 + i * 0.22, 0.75, E.io3)
        if (k > 0) {
          c.beginPath()
          c.arc(cx, cy, R - th / 2, a0 + gapA, a0 + gapA + Math.max(0, span - gapA * 2) * k)
          c.strokeStyle = colors[i]
          c.lineWidth = th
          c.stroke()
        }
        a0 += span
      })
      c.beginPath()
      c.arc(cx, cy, R - th / 2, 0, TAU)
      c.strokeStyle = f.th.track
      c.lineWidth = th * 0.18
      c.stroke()
      const kc = m.k(0.6, 1.6, E.out3)
      text(c, fmtNum(total * kc, { wan: total >= 1e5, dec: total >= 1e5 ? 1 : 0 }), cx, cy - u * 0.6, { size: R * 0.36, weight: 800, fam: 'num', color: f.th.ink, maxW: (R - th) * 1.8, shadow: f.halo, blur: u })
      text(c, m.s('center', '合计'), cx, cy + R * 0.26, { size: R * 0.13, weight: 600, color: f.th.sub, maxW: (R - th) * 1.7, a: m.k(0.8, 0.5), shadow: f.halo, blur: u })
      // 图例
      const lx = side ? cx + R + u * 5 : f.x + u * 1
      const ly = side ? f.y + (f.h - rows.length * f.fs * 2.6) / 2 + f.fs * 1.3 : cy + R + u * 4.5
      const cols = side ? 1 : 2
      const colW = side ? f.x + f.w - lx : f.w / 2
      rows.forEach((row, i) => {
        const kl = m.k(0.9 + i * 0.14, 0.45)
        if (kl <= 0) return
        const col = i % cols
        const rowI = Math.floor(i / cols)
        const x = lx + col * colW
        const y = ly + rowI * f.fs * (side ? 2.6 : 2.4)
        m.alpha(kl)
        fillRR(c, x, y - u * 0.75, u * 1.5, u * 1.5, u * 0.4, colors[i])
        text(c, row.label, x + u * 2.4, y, { size: f.fs, weight: 600, color: f.th.sub, align: 'left', maxW: colW * 0.5, shadow: f.halo, blur: u * 0.5 })
        text(c, pct((row.v / total) * 100, 1), x + colW - u * 2, y, { size: f.fs * 1.05, weight: 800, fam: 'num', color: i === rank[0] ? f.acc : f.th.ink, align: 'right', shadow: f.halo, blur: u * 0.5 })
        m.alpha(1)
      })
    }
  }),

  motion({
    id: 'ch-rose',
    name: '南丁格尔玫瑰图',
    cat: 'chart',
    sec: 6,
    build: 2.6,
    note: '花瓣等角、半径按数值（面积准确：按平方根映射），颜色越大越亮，逐瓣绽开。一周七天 / 十二个月 / 各品类这种「周期 + 大小」的数据用',
    params: chartParams({
      title: '一周订单分布',
      sub: '近 4 周日均订单量',
      data: '周一:420, 周二:465, 周三:512, 周四:488, 周五:640, 周六:812, 周日:756',
      unit: '单',
      source: '订单系统',
      accent: '#EC4899'
    }),
    draw(m) {
      const f = chartFrame(m, { aspect: 'square' })
      const rows = parseRows(m.s('data')).slice(0, 16)
      if (rows.length < 3) return
      const { c, u } = m
      const n = rows.length
      const max = Math.max(...rows.map((r) => r.v), 1e-9)
      const cx = f.x + f.w / 2
      const cy = f.y + f.h / 2
      const R = Math.min(f.w, f.h) * 0.36
      const R0 = R * 0.16
      const step = TAU / n
      const dec = rowsDecimals(rows)
      const light = f.th.id === 'light'
      for (let g = 1; g <= 3; g++) {
        c.beginPath()
        c.arc(cx, cy, R0 + ((R - R0) * g) / 3, 0, TAU)
        c.strokeStyle = f.th.grid
        c.lineWidth = Math.max(1, u * 0.1)
        c.setLineDash([u * 0.5, u * 0.6])
        c.globalAlpha = m.A * m.k(0.3, 0.6)
        c.stroke()
        c.setLineDash([])
      }
      c.globalAlpha = m.A
      rows.forEach((row, i) => {
        const k = m.k(0.55 + i * 0.1, 0.8, E.outBack)
        const rad = R0 + (R - R0) * Math.sqrt(row.v / max) * k
        const a0 = -Math.PI / 2 + i * step + 0.012
        const a1 = a0 + step - 0.024
        const col = mixColor(light ? shade(f.acc, 0.7) : shade(f.acc, -0.6), f.acc, Math.pow(row.v / max, 1.2))
        if (rad > R0) {
          c.beginPath()
          c.arc(cx, cy, rad, a0, a1)
          c.arc(cx, cy, R0, a1, a0, true)
          c.closePath()
          c.fillStyle = col
          c.fill()
        }
        const kl = m.k(1.2 + i * 0.08, 0.4)
        if (kl > 0) {
          const am = (a0 + a1) / 2
          const lr = R0 + (R - R0) * Math.sqrt(row.v / max) + u * 3
          const lx = cx + Math.cos(am) * lr
          const ly = cy + Math.sin(am) * lr
          const al = Math.abs(Math.cos(am)) < 0.3 ? 'center' : Math.cos(am) > 0 ? 'left' : 'right'
          text(c, row.label, lx, ly - f.fs * 0.55, { size: f.fs * 0.9, weight: 600, color: f.th.sub, align: al, a: kl, shadow: f.halo, blur: u * 0.5 })
          text(c, fmtNum(row.v, { dec }), lx, ly + f.fs * 0.55, { size: f.fs, weight: 800, fam: 'num', color: row.v === max ? f.acc : f.th.ink, align: al, a: kl, shadow: f.halo, blur: u * 0.5 })
        }
      })
      dot(c, cx, cy, R0 * 0.82, f.th.id === 'light' ? '#FBF9F4' : 'rgba(20,24,33,0.95)')
    }
  }),

  motion({
    id: 'ch-radar',
    name: '雷达图',
    cat: 'chart',
    sec: 6,
    build: 2.6,
    note: '多维能力对比（产品测评 / 选手能力 / 城市指标）：蛛网刻度 + 1–3 个系列多边形从中心张开。数据写 `续航:72/90`，满分在「满分」里设',
    params: chartParams({
      title: '两款旗舰机综合评分',
      sub: '六项实测，满分 100',
      data: '性能:94/86, 影像:88/92, 续航:76/90, 屏幕:90/84, 系统:82/78, 价格:70/85',
      unit: '分',
      source: '实验室测评',
      accent: '#06B6D4',
      extra: [P.text('series', '系列名（/ 分隔）', '机型 A/机型 B'), P.num('max', '满分', 100, 1, 1000, 1)]
    }),
    draw(m) {
      const names = seriesOf(m, '机型 A/机型 B')
      const rows = parseRows(m.s('data')).slice(0, 10)
      const sCount = Math.max(1, Math.min(3, Math.max(1, ...rows.map((r) => r.vs.length))))
      const acc = m.col('accent', '#06B6D4')
      const light = m.s('theme') === 'light'
      const colors = [acc, light ? '#E07B39' : '#FBBF24', light ? '#7C5CC4' : '#C4B5FD']
      const f = chartFrame(m, { aspect: 'square', legend: names.slice(0, sCount).map((s, j) => [s, colors[j]] as [string, string]) })
      if (rows.length < 3) return
      const { c, u } = m
      const n = rows.length
      const max = Math.max(1e-9, m.n('max', 100))
      const cx = f.x + f.w / 2
      const cy = f.y + f.h / 2 + u
      const R = Math.min(f.w * 0.34, f.h * 0.4)
      const ang = (i: number): number => -Math.PI / 2 + (i / n) * TAU
      const kg = m.k(0.3, 0.8)
      for (let g = 5; g >= 1; g--) {
        c.beginPath()
        for (let i = 0; i < n; i++) {
          const rr0 = (R * g) / 5
          const x = cx + Math.cos(ang(i)) * rr0
          const y = cy + Math.sin(ang(i)) * rr0
          if (i) c.lineTo(x, y)
          else c.moveTo(x, y)
        }
        c.closePath()
        c.fillStyle = g % 2 ? rgba(f.th.ink, light ? 0.025 : 0.03) : 'rgba(0,0,0,0)'
        c.globalAlpha = m.A * kg
        c.fill()
        c.strokeStyle = f.th.grid
        c.lineWidth = Math.max(1, u * 0.1)
        c.stroke()
      }
      for (let i = 0; i < n; i++) line(c, cx, cy, cx + Math.cos(ang(i)) * R, cy + Math.sin(ang(i)) * R, f.th.grid, Math.max(1, u * 0.1))
      c.globalAlpha = m.A
      for (let j = sCount - 1; j >= 0; j--) {
        const k = m.k(0.7 + j * 0.25, 0.9, E.outBack)
        if (k <= 0) continue
        const pts: Pt[] = rows.map((row, i) => {
          const v = clamp((row.vs[j] ?? 0) / max, 0, 1.2) * k
          return [cx + Math.cos(ang(i)) * R * v, cy + Math.sin(ang(i)) * R * v]
        })
        c.beginPath()
        pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])))
        c.closePath()
        c.fillStyle = rgba(colors[j], 0.2)
        c.fill()
        c.strokeStyle = colors[j]
        c.lineWidth = u * 0.4
        c.lineJoin = 'round'
        c.stroke()
        pts.forEach((p) => dot(c, p[0], p[1], u * 0.6, colors[j]))
      }
      rows.forEach((row, i) => {
        const kl = m.k(0.5 + i * 0.06, 0.4)
        const a = ang(i)
        const lx = cx + Math.cos(a) * (R + u * 3.2)
        const ly = cy + Math.sin(a) * (R + u * 3.2)
        const al = Math.abs(Math.cos(a)) < 0.25 ? 'center' : Math.cos(a) > 0 ? 'left' : 'right'
        text(c, row.label, lx, ly - (sCount > 1 ? f.fs * 0.5 : 0), { size: f.fs, weight: 700, color: f.th.ink, align: al, a: kl, shadow: f.halo, blur: u * 0.5 })
        if (sCount > 0) {
          const vals = row.vs.slice(0, sCount).map((v) => fmtNum(v)).join(' / ')
          text(c, vals, lx, ly + f.fs * 0.62, { size: f.fs * 0.82, weight: 700, fam: 'num', color: f.th.sub, align: al, a: m.k(1.6 + i * 0.05, 0.4), shadow: f.halo, blur: u * 0.5 })
        }
      })
    }
  })
]

// 供其它图表文件复用的小工具
export { mutedOf, rowsLayout, spread, seriesOf, pct }
