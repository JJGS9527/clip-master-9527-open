/**
 * 三维动效 风格6「SaaS 网页动效」· 数据图表类（16 款）：
 * 指标卡组、渐变面积图、柱状图、环形图、巨大数字、增长曲线、转化漏斗、活跃热力图、评分仪表、进度条组、前后对比条、全球用户地图、排行榜、实时数据流、活动圆环、数据条幅。
 * 数字写成「10万+」「99.9%」「¥299」都行（前后缀原样保留，中间的数滚动）；举例 / 示意的数在 note 里写明。
 */
import { R, T } from './fxWgKit'
import {
  EZ,
  H,
  TAU,
  accentFill,
  al,
  avatar,
  bar,
  c01,
  circ,
  count,
  curvePts,
  fillR,
  glass,
  glow,
  gradX,
  gradY,
  ico,
  items,
  lerp,
  line,
  mix,
  numTx,
  numsOf,
  poly,
  pulseOn,
  smoothPts,
  sparkline,
  strokeR,
  tx,
  type Box,
  type Pt,
  type SaasDesign,
  type Sx
} from './fxEb7SaasKit'
import { panelBox } from './fxEb7SaasUiKit'

const NOTE = T('note', '角标小字（示意数据请写明，空 = 不要）', '示意数据')
function corner(sx: Sx, b: Box, a = 1): void {
  const s = sx.s('note')
  if (!s) return
  tx(sx.c, s, b.x + b.w - sx.u * 2.4, b.y + b.h - sx.u * 2, { size: sx.u * 1.25, weight: 500, color: sx.pal.mute, align: 'right', a })
}
function enter(sx: Sx, at = 0): number {
  const k = EZ.out(c01((sx.T - at) / 0.7))
  sx.c.globalAlpha *= k
  sx.c.translate(0, (1 - k) * sx.u * 4)
  return k
}
const pairs = (raw: string): Array<{ label: string; v: number; raw: string }> =>
  items(raw).map((s) => {
    const m = /^(.*?)[:：]\s*(.+)$/.exec(s)
    const label = m ? m[1] : ''
    const rv = m ? m[2] : s
    return { label, v: Number(rv.replace(/[^\d.\-]/g, '')) || 0, raw: rv }
  })

export const DATA_DESIGNS: SaasDesign[] = [
  {
    id: 'kpis',
    cn: '指标卡组',
    note: '三四张玻璃指标卡错开弹出，大数字滚到位、下面绿色涨幅徽标，卡片里一条迷你折线画出来',
    cat: 'data',
    sec: 5,
    still: 2.4,
    params: [T('items', '指标（/ 分开，每个「名称：数值：涨幅」）', '月活跃用户：128万：+24%/平均剪辑时长：6 分钟：-68%/导出视频：3,420万：+51%'), NOTE],
    sounds: [{ at: 0.2, sfx: 'pop', gain: -20 }, { at: 0.35, sfx: 'number-roll', gain: -16 }, { at: 0.5, sfx: 'pop', gain: -20 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const list = items(sx.s('items')).slice(0, 4).map((s) => s.split(/[:：]/))
      const n = list.length
      const P = sx.P
      const gap = u * 2.4
      const W0 = Math.min(sx.w * (P ? 0.86 : 0.86), u * 140)
      const cw = P ? W0 : (W0 - gap * (n - 1)) / n
      const ch = P ? Math.min(u * 15, (sx.h * 0.78 - gap * (n - 1)) / n) : Math.min(cw * 0.78, u * 22)
      const x0 = sx.w / 2 - (P ? cw : W0) / 2
      const y0 = P ? sx.h / 2 - (ch * n + gap * (n - 1)) / 2 : sx.h / 2 - ch / 2
      list.forEach(([name, val, delta], i) => {
        const x = P ? x0 : x0 + i * (cw + gap)
        const y = P ? y0 + i * (ch + gap) : y0
        const kk = EZ.out(c01((sx.T - 0.15 - i * 0.14) / 0.7))
        if (kk <= 0.01) return
        c.save()
        c.globalAlpha *= kk
        c.translate(0, (1 - kk) * u * 4)
        glass(sx, x, y, cw, ch, u * 1.8, { strong: true })
        const pad = u * 2.2
        tx(c, name ?? '', x + pad, y + pad + u * 0.6, { size: u * 1.6, weight: 550, color: pal.fg2, maxW: cw - pad * 2 })
        const nk = EZ.out(c01((sx.T - 0.35 - i * 0.14) / 1.2))
        numTx(c, count(val ?? '', nk), x + pad, y + ch * 0.5, { size: Math.min(u * 4.4, cw * 0.14), weight: 750, color: pal.fg, maxW: cw * 0.62 })
        const up = !(delta ?? '').startsWith('-')
        const dl = delta ?? ''
        if (dl) {
          const dk = EZ.back(c01((sx.T - 1.2 - i * 0.14) / 0.4))
          c.save()
          c.globalAlpha *= c01(dk)
          const col = i === 1 ? pal.ok : up ? pal.ok : pal.bad
          fillR(c, x + pad, y + ch * 0.74, u * 9.5, u * 3, u * 1.5, al(col, 0.16))
          ico(c, up ? 'trending-up' : 'trending-down', x + pad + u * 1.8, y + ch * 0.74 + u * 1.5, u * 1.8, col, { lw: 2 })
          tx(c, dl, x + pad + u * 3.4, y + ch * 0.74 + u * 1.55, { size: u * 1.5, weight: 700, font: 'num', color: col })
          c.restore()
        }
        const vals = Array.from({ length: 9 }, (_, j) => 3 + j * (up ? 0.5 : -0.3) + Math.sin(j * 1.7 + i) * 0.9)
        sparkline(sx, vals, x + cw * 0.58, y + ch * 0.36, cw * 0.34, ch * 0.3, EZ.out(c01((sx.T - 0.6 - i * 0.14) / 1.2)), [pal.a1, pal.a2, pal.a3, pal.ok][i % 4], { lw: u * 0.3 })
        c.restore()
      })
      corner(sx, { x: x0, y: y0, w: P ? cw : W0, h: (P ? ch * n + gap * (n - 1) : ch) + u * 4 })
    }
  },
  {
    id: 'area',
    cn: '渐变面积图',
    note: '大卡片里一条平滑曲线从左画到右、底下渐变面积跟着铺开，一个跟随曲线的悬浮提示框显示当前值，终点发光',
    cat: 'data',
    sec: 5.5,
    still: 3,
    params: [T('title', '标题', '每周创作者增长'), T('values', '数值（/ 分开）', '12/18/16/24/31/29/38/46/52/61/74/88'), T('labels', '横轴（/ 分开，可空）', '1月/3月/5月/7月/9月/11月'), T('unit', '提示框单位', '万人'), NOTE],
    sounds: [{ at: 0.3, sfx: 'whoosh-soft', gain: -18 }, { at: 2.4, sfx: 'ding', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const vals = numsOf(sx.s('values'))
      if (vals.length < 2) return
      const b = panelBox(sx, 1.7, 0.8, 0.78)
      c.save()
      enter(sx)
      glass(sx, b.x, b.y, b.w, b.h, u * 2, { strong: true })
      const pad = u * 3
      tx(c, sx.s('title'), b.x + pad, b.y + pad + u * 0.6, { size: u * 2.3, weight: 720, color: pal.fg })
      const cb: Box = { x: b.x + pad, y: b.y + pad + u * 6, w: b.w - pad * 2, h: b.h - pad * 2 - u * 10 }
      for (let i = 0; i <= 4; i++) line(c, cb.x, cb.y + (cb.h * i) / 4, cb.x + cb.w, cb.y + (cb.h * i) / 4, pal.line2, 1, [u * 0.5, u * 0.7])
      const k = EZ.io(c01((sx.T - 0.4) / 2))
      const mx = Math.max(...vals) * 1.1
      const pts: Pt[] = vals.map((v, i) => [cb.x + (cb.w * i) / (vals.length - 1), cb.y + cb.h - (v / mx) * cb.h])
      const sm = smoothPts(pts, 8)
      const n = Math.max(2, Math.round(sm.length * k))
      const part = sm.slice(0, n)
      c.beginPath()
      c.moveTo(part[0][0], cb.y + cb.h)
      part.forEach((p) => c.lineTo(p[0], p[1]))
      c.lineTo(part[part.length - 1][0], cb.y + cb.h)
      c.closePath()
      c.fillStyle = gradY(c, cb.y, cb.y + cb.h, [al(pal.a1, 0.42), al(pal.a1, 0)])
      c.fill()
      c.save()
      c.shadowColor = al(pal.a1, 0.8)
      c.shadowBlur = u * 1.6
      poly(c, part, gradX(c, cb.x, cb.x + cb.w, [pal.a2, pal.a1]), Math.max(2, u * 0.4))
      c.restore()
      const end = part[part.length - 1]
      glow(c, end[0], end[1], u * 3, pal.a1, 0.7)
      circ(c, end[0], end[1], u * 0.7, '#fff')
      line(c, end[0], end[1], end[0], cb.y + cb.h, al(pal.fg, 0.25), 1, [u * 0.4, u * 0.4])
      const vi = Math.min(vals.length - 1, Math.round(k * (vals.length - 1)))
      const tw = u * 12
      const tx0 = Math.min(cb.x + cb.w - tw, Math.max(cb.x, end[0] - tw / 2))
      const ty0 = Math.max(b.y + u, end[1] - u * 7.5)
      glass(sx, tx0, ty0, tw, u * 5, u * 1, { strong: true, fill: pal.dark ? 'rgba(30,33,48,0.96)' : '#fff' })
      numTx(c, `${Math.round(vals[vi] * (0.9 + 0.1 * k))}${sx.s('unit')}`, tx0 + tw / 2, ty0 + u * 2.5, { size: u * 1.9, weight: 750, color: pal.fg, align: 'center' })
      const labels = items(sx.s('labels'))
      labels.forEach((l, i) => tx(c, l, cb.x + (cb.w * i) / Math.max(1, labels.length - 1), cb.y + cb.h + u * 2.4, { size: u * 1.35, weight: 500, color: pal.mute, align: i === 0 ? 'left' : i === labels.length - 1 ? 'right' : 'center' }))
      corner(sx, b)
      c.restore()
    }
  },
  {
    id: 'bars',
    cn: '柱状图',
    note: '一排圆头柱子错开长起来（渐变色），数值在柱顶滚动，指定的那根更亮、上面弹出一个标签',
    cat: 'data',
    sec: 5,
    still: 2.6,
    params: [T('title', '标题', '各平台播放量'), T('items', '柱子（/ 分开，每根「名字：数值」）', '抖音：86/B站：64/小红书：52/视频号：41/YouTube：33'), R('hot', '强调第几根（0 = 不强调）', 'text', 0, 12, 1, 1), T('unit', '单位', '万'), NOTE],
    sounds: [{ at: 0.3, sfx: 'whoosh-up', gain: -18 }, { at: 1.6, sfx: 'pop', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const list = pairs(sx.s('items')).slice(0, 10)
      if (!list.length) return
      const b = panelBox(sx, 1.6, 0.76, 0.8)
      c.save()
      enter(sx)
      glass(sx, b.x, b.y, b.w, b.h, u * 2, { strong: true })
      const pad = u * 3
      tx(c, sx.s('title'), b.x + pad, b.y + pad + u * 0.6, { size: u * 2.3, weight: 720, color: pal.fg })
      const cb: Box = { x: b.x + pad, y: b.y + pad + u * 8, w: b.w - pad * 2, h: b.h - pad * 2 - u * 12 }
      const mx = Math.max(...list.map((d) => d.v)) * 1.08 || 1
      const gw = cb.w / list.length
      const hot = Math.round(sx.n('hot', 1)) - 1
      list.forEach((d, i) => {
        const kk = EZ.out(c01((sx.T - 0.3 - i * 0.09) / 1))
        const bh = (cb.h * d.v * kk) / mx
        const bw = Math.min(gw * 0.56, u * 9)
        const x = cb.x + gw * (i + 0.5) - bw / 2
        const y = cb.y + cb.h - bh
        const on = i === hot
        fillR(c, x, cb.y, bw, cb.h, bw * 0.3, pal.dark ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.03)')
        if (on) glow(c, x + bw / 2, y, bw * 1.6, pal.a1, 0.4 * kk)
        fillR(c, x, y, bw, Math.max(bw * 0.2, bh), bw * 0.3, gradY(c, y, cb.y + cb.h, on ? [mix(pal.a1, '#fff', 0.15), pal.a1] : [al(pal.a2, 0.75), al(pal.a2, 0.25)]))
        numTx(c, `${Math.round(d.v * kk)}`, x + bw / 2, y - u * 1.8, { size: u * 1.7, weight: 700, color: on ? pal.fg : pal.fg2, align: 'center', a: kk * (on ? 1 - c01((sx.T - 1.6) / 0.25) : 1) })
        tx(c, d.label, x + bw / 2, cb.y + cb.h + u * 2.4, { size: u * 1.5, weight: 550, color: pal.fg2, align: 'center', maxW: gw * 0.95 })
        if (on) {
          const tk = EZ.back(c01((sx.T - 1.6) / 0.45))
          if (tk > 0.01) {
            const lab = `第一 · ${d.raw}${sx.s('unit')}`
            const lw = u * 14
            c.save()
            c.translate(x + bw / 2, y - u * 2.6)
            c.scale(tk, tk)
            fillR(c, -lw / 2, -u * 1.7, lw, u * 3.4, u * 1.7, pal.a1)
            tx(c, lab, 0, 0, { size: u * 1.5, weight: 700, color: '#fff', align: 'center', maxW: lw - u })
            c.restore()
          }
        }
      })
      corner(sx, b)
      c.restore()
    }
  },
  {
    id: 'donut',
    cn: '环形图',
    note: '几段圆环依次顺时针画出来（每段一个颜色、段间留缝），中间大数字滚动，旁边图例逐条淡入',
    cat: 'data',
    sec: 5,
    still: 2.6,
    params: [T('title', '中间的小字', '使用场景'), T('items', '分段（/ 分开，每段「名字：占比」）', '口播：46/Vlog：24/带货：18/教程：12'), T('center', '中间的大字（空 = 第一段的占比）', ''), NOTE],
    sounds: [{ at: 0.3, sfx: 'whoosh-soft', gain: -18 }, { at: 0.5, sfx: 'number-roll', gain: -16 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const list = pairs(sx.s('items')).slice(0, 6)
      if (!list.length) return
      const total = list.reduce((a, d) => a + d.v, 0) || 1
      const cols = [pal.a1, pal.a2, pal.a3, pal.ok, pal.warn, mix(pal.a1, pal.a2, 0.5)]
      c.save()
      enter(sx)
      const P = sx.P
      const R0 = Math.min(sx.w * (P ? 0.32 : 0.2), sx.h * (P ? 0.2 : 0.3))
      const cx = P ? sx.w / 2 : sx.w * 0.38
      const cy = P ? sx.h * 0.36 : sx.h / 2
      glow(c, cx, cy, R0 * 1.6, pal.a1, 0.18)
      c.beginPath()
      c.arc(cx, cy, R0, 0, TAU)
      c.strokeStyle = pal.dark ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.05)'
      c.lineWidth = R0 * 0.26
      c.stroke()
      let a0 = -Math.PI / 2
      const gapA = 0.035
      list.forEach((d, i) => {
        const span = (d.v / total) * TAU
        const kk = EZ.out(c01((sx.T - 0.3 - i * 0.2) / 0.8))
        if (kk > 0) {
          c.beginPath()
          c.arc(cx, cy, R0, a0 + gapA / 2, a0 + gapA / 2 + Math.max(0, span - gapA) * kk)
          c.strokeStyle = cols[i % cols.length]
          c.lineWidth = R0 * 0.26
          c.lineCap = 'round'
          c.stroke()
        }
        a0 += span
      })
      const big = sx.s('center') || `${list[0].raw}%`
      numTx(c, count(big, EZ.out(c01((sx.T - 0.5) / 1.2))), cx, cy - R0 * 0.06, { size: R0 * 0.42, weight: 780, color: pal.fg, align: 'center' })
      tx(c, sx.s('title'), cx, cy + R0 * 0.3, { size: Math.max(u * 1.5, R0 * 0.12), weight: 550, color: pal.fg2, align: 'center' })
      const lx = P ? sx.w * 0.18 : sx.w * 0.6
      const ly = P ? cy + R0 * 1.55 : cy - (list.length - 1) * u * 2.6
      list.forEach((d, i) => {
        const kk = EZ.out(c01((sx.T - 0.6 - i * 0.15) / 0.5))
        const y = P ? ly + Math.floor(i / 2) * u * 5 : ly + i * u * 5.2
        const x = P ? lx + (i % 2) * sx.w * 0.36 : lx
        c.save()
        c.globalAlpha *= kk
        fillR(c, x, y - u * 0.9, u * 1.8, u * 1.8, u * 0.5, cols[i % cols.length])
        tx(c, d.label, x + u * 3, y, { size: u * 1.9, weight: 600, color: pal.fg })
        numTx(c, `${d.raw}%`, x + (P ? u * 14 : u * 18), y, { size: u * 1.9, weight: 700, color: pal.fg2 })
        c.restore()
      })
      corner(sx, { x: 0, y: 0, w: sx.w, h: sx.h - u * 2 })
      c.restore()
    }
  },
  {
    id: 'bignum',
    cn: '巨大数字',
    note: '一个占满画面的巨大数字从 0 滚上去（数字是主辅渐变、背后一团光），上面眉题、下面一行说明，滚到位时轻轻一顿',
    cat: 'data',
    sec: 4.5,
    still: 2.2,
    params: [T('value', '数字（可以带前后缀）', '1,000,000+'), T('kicker', '眉题', '全球创作者'), T('label', '说明', '每天用它剪出 300 万条视频'), NOTE],
    sounds: [{ at: 0.2, sfx: 'number-roll', gain: -14 }, { at: 1.5, sfx: 'title-hit', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const k = EZ.out(c01((sx.T - 0.2) / 1.4))
      const v = sx.s('value')
      const y = sx.h * 0.48
      const size = Math.min(u * 15, (sx.w * 0.88) / Math.max(3, Array.from(v).length * 0.62))
      const pop = 1 + 0.04 * Math.sin(Math.PI * c01((sx.T - 1.5) / 0.3))
      glow(c, sx.w / 2, y, size * 3, pal.a1, 0.25 * k)
      c.save()
      c.translate(sx.w / 2, y)
      c.scale(pop, pop)
      const s = count(v, k)
      numTx(c, s, 0, 0, { size, weight: 800, color: accentFill(sx, -size * 3, size * 3), align: 'center', maxW: sx.w * 0.9, a: c01(k * 3) })
      c.restore()
      tx(c, sx.s('kicker'), sx.w / 2, y - size * 0.78, { size: u * 2.1, weight: 650, color: pal.fg2, align: 'center', a: sx.k(0, 0.6), maxW: sx.w * 0.8 })
      tx(c, sx.s('label'), sx.w / 2, y + size * 0.72, { size: u * 2.2, weight: 500, color: pal.fg2, align: 'center', a: sx.k(1, 0.6), maxW: sx.w * 0.86 })
      corner(sx, { x: 0, y: 0, w: sx.w * 0.94, h: sx.h * 0.94 })
    }
  },
  {
    id: 'growth',
    cn: '增长曲线',
    note: '一条指数曲线从左下冲到右上（尾巴拖着光），终点一个火箭图标 + 大号「10×」徽章弹出，背后网格往左平移',
    cat: 'data',
    sec: 5,
    still: 2.6,
    params: [T('badge', '徽章', '10×'), T('label', '徽章下的字', '剪辑效率提升'), T('from', '起点标注', '过去'), T('to', '终点标注', '现在'), NOTE],
    sounds: [{ at: 0.3, sfx: 'riser', gain: -16 }, { at: 1.8, sfx: 'title-hit', gain: -16 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const b = panelBox(sx, 1.6, 0.8, 0.76)
      c.save()
      enter(sx)
      c.save()
      c.beginPath()
      c.rect(b.x, b.y, b.w, b.h)
      c.clip()
      const gap = u * 5
      for (let gx = b.x - ((t * u * 2) % gap); gx < b.x + b.w; gx += gap) line(c, gx, b.y, gx, b.y + b.h, pal.line2, 1)
      for (let gy = b.y; gy < b.y + b.h; gy += gap) line(c, b.x, gy, b.x + b.w, gy, pal.line2, 1)
      c.restore()
      const pts: Pt[] = []
      for (let i = 0; i <= 60; i++) {
        const f = i / 60
        pts.push([b.x + b.w * 0.05 + b.w * 0.8 * f, b.y + b.h * 0.92 - b.h * 0.8 * Math.pow(f, 3.2)])
      }
      const k = EZ.io(c01((sx.T - 0.3) / 1.5))
      const n = Math.max(2, Math.round(pts.length * k))
      const part = pts.slice(0, n)
      c.save()
      c.shadowColor = al(pal.a1, 0.9)
      c.shadowBlur = u * 2
      poly(c, part, gradX(c, b.x, b.x + b.w, [al(pal.a2, 0.4), pal.a2, pal.a1]), Math.max(2.5, u * 0.5))
      c.restore()
      const end = part[part.length - 1]
      glow(c, end[0], end[1], u * 5, pal.a1, 0.6)
      c.save()
      c.translate(end[0], end[1])
      c.rotate(-0.8 * k)
      ico(c, 'rocket', 0, 0, u * 4, '#fff', { lw: 2 })
      c.restore()
      tx(c, sx.s('from'), pts[0][0], pts[0][1] + u * 3, { size: u * 1.6, weight: 550, color: pal.mute })
      tx(c, sx.s('to'), b.x + b.w * 0.85, b.y + b.h * 0.92 + u * 3, { size: u * 1.6, weight: 550, color: pal.mute, align: 'right' })
      const bk = EZ.back(c01((sx.T - 1.8) / 0.5))
      if (bk > 0.01) {
        const bx = b.x + b.w * 0.3
        const by = b.y + b.h * 0.3
        c.save()
        c.translate(bx, by)
        c.scale(bk, bk)
        const bs = u * 9
        numTx(c, sx.s('badge'), 0, 0, { size: bs, weight: 850, color: accentFill(sx, -bs, bs), align: 'center' })
        tx(c, sx.s('label'), 0, bs * 0.75, { size: u * 2.1, weight: 600, color: pal.fg2, align: 'center' })
        c.restore()
      }
      corner(sx, b)
      c.restore()
    }
  },
  {
    id: 'funnel',
    cn: '转化漏斗',
    note: '一层层越来越窄的横条从上往下落进来，每层右边百分比滚动，层与层之间标出转化率，最底下那层发光',
    cat: 'data',
    sec: 5,
    still: 2.8,
    params: [T('items', '各层（/ 分开，每层「名字：数值」）', '访问官网：100%/开始试用：42%/完成第一条视频：28%/付费订阅：12%'), NOTE],
    sounds: [{ at: 0.2, sfx: 'whoosh-down', gain: -18 }, { at: 0.5, sfx: 'pop', gain: -20 }, { at: 0.8, sfx: 'pop', gain: -20 }, { at: 1.1, sfx: 'pop', gain: -20 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const list = pairs(sx.s('items')).slice(0, 6)
      if (!list.length) return
      c.save()
      enter(sx)
      const W0 = Math.min(sx.w * (sx.P ? 0.86 : 0.62), u * 96)
      const rh = Math.min(u * 8, (sx.h * 0.74) / list.length)
      const y0 = sx.h / 2 - (rh * list.length) / 2
      const mx = Math.max(...list.map((d) => d.v)) || 1
      list.forEach((d, i) => {
        const kk = EZ.out(c01((sx.T - 0.2 - i * 0.3) / 0.6))
        if (kk <= 0.01) return
        const w = Math.max(W0 * 0.2, (W0 * 0.88 * d.v) / mx)
        const x = sx.w / 2 - w / 2
        const y = y0 + i * rh + (1 - kk) * -u * 4
        const last = i === list.length - 1
        c.save()
        c.globalAlpha *= kk
        if (last) glow(c, sx.w / 2, y + rh / 2, w, pal.a1, 0.35)
        fillR(c, x, y + rh * 0.1, w, rh * 0.8, rh * 0.25, gradX(c, x, x + w, [al(mix(pal.a1, pal.a2, i / Math.max(1, list.length - 1)), last ? 1 : 0.85), al(mix(pal.a1, pal.a2, i / Math.max(1, list.length - 1)), last ? 0.85 : 0.55)]))
        tx(c, d.label, x + u * 2, y + rh / 2, { size: u * 1.8, weight: 650, color: '#fff', maxW: w - u * 10 })
        numTx(c, count(d.raw, EZ.out(c01((sx.T - 0.4 - i * 0.3) / 0.8))), x + w - u * 2, y + rh / 2, { size: u * 2, weight: 750, color: '#fff', align: 'right' })
        if (i > 0) {
          const rate = `${Math.round((d.v / Math.max(1e-6, list[i - 1].v)) * 100)}%`
          tx(c, `↓ ${rate}`, sx.w / 2 + W0 * 0.5 + u * 2, y + rh * 0.05, { size: u * 1.4, weight: 600, font: 'num', color: pal.mute })
        }
        c.restore()
      })
      corner(sx, { x: sx.w / 2 - W0 / 2, y: y0, w: W0, h: rh * list.length + u * 4 })
      c.restore()
    }
  },
  {
    id: 'heatmap',
    cn: '活跃热力图',
    note: '像 GitHub 贡献图那样一大片小方格，从左往右一列列亮起来（越活跃颜色越深），右下角图例「少 → 多」，上面一个总数滚动',
    cat: 'data',
    sec: 5,
    still: 2.6,
    params: [T('title', '标题', '过去一年的创作'), T('total', '总数', '2,847 条视频'), R('weeks', '列数（周）', 'look', 12, 53, 1, 40)],
    sounds: [{ at: 0.2, sfx: 'data', gain: -18 }, { at: 0.3, sfx: 'number-roll', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const weeks = Math.round(sx.n('weeks', 40))
      const cols = sx.P ? Math.min(weeks, 20) : weeks
      const b = panelBox(sx, sx.P ? 1.1 : 2.2, 0.86, 0.6)
      c.save()
      enter(sx)
      glass(sx, b.x, b.y, b.w, b.h, u * 2, { strong: true })
      const pad = u * 3
      tx(c, sx.s('title'), b.x + pad, b.y + pad + u * 0.6, { size: u * 2.1, weight: 700, color: pal.fg })
      numTx(c, count(sx.s('total'), EZ.out(c01((sx.T - 0.3) / 1.4))), b.x + b.w - pad, b.y + pad + u * 0.6, { size: u * 2.1, weight: 750, color: pal.a1, align: 'right' })
      const gw = b.w - pad * 2
      const gh = b.h - pad * 2 - u * 9
      const rows = 7
      const cell = Math.min(gw / cols, gh / rows)
      const g = cell * 0.18
      const x0 = b.x + pad + (gw - cell * cols) / 2
      const y0 = b.y + pad + u * 5
      for (let i = 0; i < cols; i++)
        for (let j = 0; j < rows; j++) {
          const lvl = Math.floor(Math.pow(H(i * 7 + j, 5), 1.6) * 5 * (0.5 + i / cols))
          const kk = EZ.out(c01((sx.T - 0.2 - i * 0.03) / 0.4))
          const col = lvl <= 0 ? (pal.dark ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.05)') : al(pal.a1, 0.2 + 0.2 * Math.min(4, lvl))
          fillR(c, x0 + i * cell + g / 2, y0 + j * cell + g / 2, (cell - g) * kk, (cell - g) * kk, cell * 0.2, col)
        }
      const ly = y0 + rows * cell + u * 2.6
      tx(c, '少', b.x + b.w - pad - u * 14, ly, { size: u * 1.3, weight: 500, color: pal.mute, align: 'right' })
      for (let i = 0; i < 5; i++) fillR(c, b.x + b.w - pad - u * 13 + i * u * 2.2, ly - u * 0.8, u * 1.6, u * 1.6, u * 0.3, i === 0 ? (pal.dark ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.05)') : al(pal.a1, 0.2 + 0.2 * i))
      tx(c, '多', b.x + b.w - pad, ly, { size: u * 1.3, weight: 500, color: pal.mute, align: 'right' })
      c.restore()
    }
  },
  {
    id: 'gauge',
    cn: '评分仪表',
    note: '半圆仪表，刻度一格格亮起，指针甩过去（稍冲过头再回来），中间大分数滚动，下面评级徽标「优秀」',
    cat: 'data',
    sec: 4.5,
    still: 2.4,
    params: [T('value', '分数（0–100）', '98'), T('label', '说明', '画面质量评分'), T('grade', '评级', '优秀'), NOTE],
    sounds: [{ at: 0.3, sfx: 'whoosh-up', gain: -18 }, { at: 0.4, sfx: 'number-roll', gain: -16 }, { at: 1.6, sfx: 'ding', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const v = Math.max(0, Math.min(100, Number(sx.s('value').replace(/[^\d.]/g, '')) || 0))
      const R0 = Math.min(sx.w * 0.3, sx.h * 0.36)
      const cx = sx.w / 2
      const cy = sx.h * 0.58
      c.save()
      enter(sx)
      glow(c, cx, cy, R0 * 1.4, pal.a1, 0.2)
      const n = 40
      const kk = EZ.out(c01((sx.T - 0.2) / 1.2))
      for (let i = 0; i <= n; i++) {
        const f = i / n
        const a = Math.PI + f * Math.PI
        const lit = f <= (v / 100) * kk
        const r1 = R0 * (i % 5 === 0 ? 0.84 : 0.88)
        line(c, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, cx + Math.cos(a) * R0, cy + Math.sin(a) * R0, lit ? mix(pal.a2, pal.a1, f) : pal.line, Math.max(1.5, u * (i % 5 === 0 ? 0.4 : 0.25)))
      }
      c.beginPath()
      c.arc(cx, cy, R0 * 0.74, Math.PI, Math.PI + Math.PI * (v / 100) * kk)
      c.strokeStyle = gradX(c, cx - R0, cx + R0, [pal.a2, pal.a1])
      c.lineWidth = Math.max(2, u * 0.6)
      c.lineCap = 'round'
      c.stroke()
      const sw = 1 + 0.06 * Math.sin(c01((sx.T - 1.1) / 0.5) * Math.PI) * (sx.T > 1.1 ? 1 : 0)
      const ang = Math.PI + Math.PI * Math.min(1, (v / 100) * Math.min(sw, 1.04) * kk)
      line(c, cx, cy, cx + Math.cos(ang) * R0 * 0.62, cy + Math.sin(ang) * R0 * 0.62, pal.fg, Math.max(2, u * 0.45))
      circ(c, cx, cy, u * 1.4, pal.fg)
      numTx(c, String(Math.round(v * kk)), cx, cy - R0 * 0.32, { size: R0 * 0.4, weight: 800, color: pal.fg, align: 'center' })
      tx(c, sx.s('label'), cx, cy + u * 4, { size: u * 2, weight: 550, color: pal.fg2, align: 'center' })
      const gk = EZ.back(c01((sx.T - 1.6) / 0.4))
      if (gk > 0.01) {
        c.save()
        c.translate(cx, cy + u * 8.4)
        c.scale(gk, gk)
        fillR(c, -u * 6, -u * 1.8, u * 12, u * 3.6, u * 1.8, al(pal.ok, 0.18))
        tx(c, sx.s('grade'), 0, 0, { size: u * 1.8, weight: 750, color: pal.ok, align: 'center' })
        c.restore()
      }
      corner(sx, { x: 0, y: 0, w: sx.w * 0.94, h: sx.h * 0.94 })
      c.restore()
    }
  },
  {
    id: 'progress',
    cn: '进度条组',
    note: '几条横向进度条依次填满（彩色渐变、头上带光），右边百分比跟着滚，填满的那条末尾打勾',
    cat: 'data',
    sec: 5,
    still: 2.6,
    params: [T('title', '标题', 'AI 正在处理'), T('items', '各条（/ 分开，每条「名字：百分比」）', '识别语音：100/挑选镜头：100/生成字幕：86/智能配乐：62')],
    sounds: [{ at: 0.3, sfx: 'data', gain: -18 }, { at: 1.4, sfx: 'correct', gain: -20 }, { at: 1.8, sfx: 'correct', gain: -20 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const list = pairs(sx.s('items')).slice(0, 6)
      const b = panelBox(sx, 1.5, 0.56, 0.74)
      c.save()
      enter(sx)
      glass(sx, b.x, b.y, b.w, b.h, u * 2, { strong: true })
      const pad = u * 3
      ico(c, 'sparkles', b.x + pad + u, b.y + pad + u * 0.6, u * 2.2, pal.a1, { lw: 2 })
      tx(c, sx.s('title'), b.x + pad + u * 3, b.y + pad + u * 0.6, { size: u * 2.2, weight: 720, color: pal.fg })
      const rh = (b.h - pad * 2 - u * 6) / Math.max(1, list.length)
      list.forEach((d, i) => {
        const y = b.y + pad + u * 6 + i * rh + rh * 0.4
        const kk = EZ.io(c01((sx.T - 0.35 - i * 0.3) / 1.1))
        const p = (d.v / 100) * kk
        tx(c, d.label, b.x + pad, y - u * 1.8, { size: u * 1.7, weight: 600, color: pal.fg })
        numTx(c, `${Math.round(d.v * kk)}%`, b.x + b.w - pad, y - u * 1.8, { size: u * 1.6, weight: 700, color: pal.fg2, align: 'right' })
        const bw = b.w - pad * 2
        bar(sx, b.x + pad, y, bw, u * 1.1, p, gradX(c, b.x, b.x + b.w, [pal.a2, pal.a1]))
        if (p > 0.02 && p < 0.999) glow(c, b.x + pad + bw * p, y + u * 0.55, u * 2.5, pal.a1, 0.7)
        if (d.v >= 100 && kk >= 1) {
          ico(c, 'circle-check', b.x + b.w - pad - u * 6.5, y - u * 1.8, u * 1.9, pal.ok, { lw: 2 })
        }
      })
      c.restore()
    }
  },
  {
    id: 'beforeafter',
    cn: '前后对比条',
    note: '两根横条：上面灰色「以前」慢慢长到很长、标着「3 小时」，下面主色「现在」一下就停在很短的位置「3 分钟」，最后中间弹出「快 60 倍」',
    cat: 'data',
    sec: 5,
    still: 3,
    params: [T('beforeLabel', '以前', '传统剪辑'), T('before', '以前的数', '3 小时'), T('afterLabel', '现在', '用 Acme'), T('after', '现在的数', '3 分钟'), R('ratio', '现在 / 以前的长度比（0–1）', 'look', 0.02, 1, 0.01, 0.08), T('verdict', '结论', '快 60 倍'), NOTE],
    sounds: [{ at: 0.3, sfx: 'clock', gain: -22 }, { at: 1.9, sfx: 'whoosh-soft', gain: -18 }, { at: 2.4, sfx: 'title-hit', gain: -16 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const W0 = Math.min(sx.w * (sx.P ? 0.86 : 0.7), u * 110)
      const x0 = sx.w / 2 - W0 / 2
      const y1 = sx.h * 0.36
      const y2 = sx.h * 0.58
      const bh = u * 5
      c.save()
      enter(sx)
      const k1 = EZ.io(c01((sx.T - 0.3) / 1.5))
      tx(c, sx.s('beforeLabel'), x0, y1 - bh * 0.95, { size: u * 1.9, weight: 600, color: pal.fg2 })
      fillR(c, x0, y1, W0, bh, bh / 2, pal.dark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)')
      fillR(c, x0, y1, Math.max(bh, W0 * k1), bh, bh / 2, pal.dark ? 'rgba(200,205,225,0.32)' : 'rgba(80,90,120,0.3)')
      numTx(c, sx.s('before'), x0 + Math.max(bh, W0 * k1) - u * 1.8, y1 + bh / 2, { size: u * 2, weight: 750, color: pal.fg, align: 'right', a: c01(k1 * 3) })
      const k2 = EZ.out(c01((sx.T - 1.9) / 0.35))
      const r = sx.n('ratio', 0.08)
      tx(c, sx.s('afterLabel'), x0, y2 - bh * 0.95, { size: u * 1.9, weight: 650, color: pal.fg, a: sx.k(1.8, 0.4) })
      fillR(c, x0, y2, W0, bh, bh / 2, pal.dark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)')
      if (k2 > 0) {
        glow(c, x0 + W0 * r * k2, y2 + bh / 2, u * 6, pal.a1, 0.5 * k2)
        fillR(c, x0, y2, Math.max(bh, W0 * r * k2), bh, bh / 2, gradX(c, x0, x0 + W0 * r + bh, [pal.a1, pal.a2]))
        numTx(c, sx.s('after'), x0 + Math.max(bh, W0 * r) + u * 2, y2 + bh / 2, { size: u * 2.2, weight: 800, color: pal.a1, a: k2 })
      }
      const vk = EZ.back(c01((sx.T - 2.4) / 0.5))
      if (vk > 0.01) {
        c.save()
        c.translate(sx.w / 2 + W0 * 0.18, sx.h * 0.78)
        c.scale(vk, vk)
        const vs = u * 4.4
        tx(c, sx.s('verdict'), 0, 0, { size: vs, weight: 850, color: accentFill(sx, -vs * 3, vs * 3), align: 'center' })
        c.restore()
      }
      corner(sx, { x: x0, y: 0, w: W0, h: sx.h * 0.92 })
      c.restore()
    }
  },
  {
    id: 'worldmap',
    cn: '全球用户地图',
    note: '用点阵画的世界地图，一个个城市点亮起来往外扩光圈，城市之间画出发光的弧线，角上一个国家 / 地区数滚动',
    cat: 'data',
    sec: 6,
    still: 3,
    params: [T('stat', '角上的数', '190+'), T('label', '数字下面的字', '个国家和地区在用'), R('cities', '亮几个城市', 'look', 3, 14, 1, 9)],
    sounds: [{ at: 0.3, sfx: 'data', gain: -18 }, { at: 0.9, sfx: 'pop', gain: -22 }, { at: 1.4, sfx: 'pop', gain: -22 }, { at: 1.9, sfx: 'whoosh-soft', gain: -20 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const b = panelBox(sx, 2, 0.9, 0.7)
      c.save()
      enter(sx)
      // 粗略的大陆轮廓（经纬度网格上判断是不是陆地）
      const land = (lx: number, ly: number): boolean => {
        const blobs: Array<[number, number, number, number]> = [
          [0.22, 0.32, 0.12, 0.16], [0.17, 0.25, 0.08, 0.08], [0.29, 0.66, 0.06, 0.16], [0.5, 0.3, 0.07, 0.1], [0.53, 0.56, 0.08, 0.17],
          [0.66, 0.3, 0.15, 0.13], [0.75, 0.45, 0.06, 0.08], [0.83, 0.72, 0.06, 0.06], [0.6, 0.45, 0.04, 0.06], [0.33, 0.2, 0.05, 0.05]
        ]
        return blobs.some(([cx, cy, rx, ry]) => ((lx - cx) / rx) ** 2 + ((ly - cy) / ry) ** 2 < 1 - H(Math.round(lx * 97) * 131 + Math.round(ly * 61), 3) * 0.25)
      }
      const gap = Math.max(u * 1.1, b.w / 110)
      const k0 = EZ.out(c01(sx.T / 1))
      for (let y = b.y; y < b.y + b.h; y += gap)
        for (let x = b.x; x < b.x + b.w; x += gap) {
          const lx = (x - b.x) / b.w
          const ly = (y - b.y) / b.h
          if (!land(lx, ly)) continue
          circ(c, x, y, gap * 0.22, al(pal.fg, 0.22 * c01(k0 * 1.4 - lx * 0.5)))
        }
      const pts: Array<[number, number]> = [[0.2, 0.33], [0.26, 0.38], [0.5, 0.28], [0.52, 0.32], [0.68, 0.32], [0.75, 0.44], [0.8, 0.36], [0.55, 0.6], [0.3, 0.68], [0.84, 0.72], [0.6, 0.45], [0.17, 0.26], [0.47, 0.35], [0.72, 0.28]]
      const n = Math.round(sx.n('cities', 9))
      const P = pts.slice(0, n).map(([lx, ly]) => [b.x + lx * b.w, b.y + ly * b.h] as Pt)
      P.forEach((p, i) => {
        const kk = EZ.back(c01((sx.T - 0.6 - i * 0.15) / 0.4))
        if (kk <= 0.01) return
        const wave = ((t * 0.7 + i * 0.37) % 1)
        c.beginPath()
        c.arc(p[0], p[1], u * (0.8 + wave * 3.5), 0, TAU)
        c.strokeStyle = al(i % 2 ? pal.a2 : pal.a1, 0.6 * (1 - wave))
        c.lineWidth = Math.max(1, u * 0.2)
        c.stroke()
        glow(c, p[0], p[1], u * 2.4, i % 2 ? pal.a2 : pal.a1, 0.6 * kk)
        circ(c, p[0], p[1], u * 0.5 * c01(kk), '#fff')
      })
      for (let i = 0; i < P.length - 1; i++) {
        const a = P[i]
        const bb = P[(i * 3 + 2) % P.length]
        const arc = curvePts(a, bb, -0.25, 30)
        const kk = EZ.io(c01((sx.T - 1.6 - i * 0.12) / 0.8))
        if (kk <= 0) continue
        const part = arc.slice(0, Math.max(2, Math.round(arc.length * kk)))
        poly(c, part, al(pal.a1, 0.45), Math.max(1, u * 0.16))
        pulseOn(c, arc, (t * 0.4 + i * 0.21) % 1, pal.a2, u * 0.35, 0.25)
      }
      const sk = EZ.out(c01((sx.T - 0.4) / 1.2))
      const sxp = sx.P ? sx.w / 2 : b.x + b.w * 0.05
      const syp = sx.P ? b.y + b.h + u * 6 : b.y + b.h * 0.86
      numTx(c, count(sx.s('stat'), sk), sxp, syp, { size: u * 5.4, weight: 800, color: accentFill(sx, sxp, sxp + u * 20), align: sx.P ? 'center' : 'left' })
      tx(c, sx.s('label'), sxp, syp + u * 4, { size: u * 1.9, weight: 550, color: pal.fg2, align: sx.P ? 'center' : 'left' })
      c.restore()
    }
  },
  {
    id: 'leaderboard',
    cn: '排行榜',
    note: '一张排行卡，几行（名次、头像、名字、数值条）滑进来，然后有一行从下面一路超车升到第一名（其他行让开），名次数字跟着变',
    cat: 'data',
    sec: 6,
    still: 3.4,
    params: [T('title', '标题', '本周增长最快的模板'), T('items', '行（/ 分开，每行「名字：数值」，最后一行会升到第一）', '城市夜景：820/美食探店：760/旅行 Vlog：690/开箱测评：610/AI 口播：980')],
    sounds: [{ at: 0.2, sfx: 'swipe', gain: -20 }, { at: 1.6, sfx: 'whoosh-up', gain: -16 }, { at: 2.4, sfx: 'achievement', gain: -16 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const list = pairs(sx.s('items')).slice(0, 6)
      if (!list.length) return
      const b = panelBox(sx, 1.25, 0.56, 0.84)
      c.save()
      enter(sx)
      glass(sx, b.x, b.y, b.w, b.h, u * 2, { strong: true })
      const pad = u * 2.6
      ico(c, 'trophy', b.x + pad + u, b.y + pad + u * 0.6, u * 2.2, pal.warn, { lw: 2 })
      tx(c, sx.s('title'), b.x + pad + u * 3.2, b.y + pad + u * 0.6, { size: u * 2.1, weight: 720, color: pal.fg, maxW: b.w - pad * 2 - u * 4 })
      const rh = (b.h - pad * 2 - u * 6) / list.length
      const f = EZ.io(c01((sx.T - 1.6) / 0.9))
      const last = list.length - 1
      const mx = Math.max(...list.map((d) => d.v)) || 1
      list.forEach((d, i) => {
        const rank = i === last ? lerp(last, 0, f) : i + f
        const y = b.y + pad + u * 6 + rank * rh
        const kk = EZ.out(c01((sx.T - 0.2 - i * 0.1) / 0.5))
        const isUp = i === last
        c.save()
        c.globalAlpha *= kk
        if (isUp && f > 0) {
          fillR(c, b.x + u, y + rh * 0.08, b.w - u * 2, rh * 0.84, u * 1.1, al(pal.a1, 0.16 * f))
          strokeR(c, b.x + u, y + rh * 0.08, b.w - u * 2, rh * 0.84, u * 1.1, al(pal.a1, 0.6 * f), Math.max(1, u * 0.12))
        }
        const shownRank = Math.round(rank) + 1
        tx(c, String(shownRank), b.x + pad + u * 0.8, y + rh / 2, { size: u * 2, weight: 800, font: 'num', color: shownRank === 1 ? pal.warn : pal.mute, align: 'center' })
        avatar(sx, b.x + pad + u * 4.4, y + rh / 2, u * 1.7, i + 2, d.label)
        tx(c, d.label, b.x + pad + u * 7.2, y + rh * 0.36, { size: u * 1.75, weight: 650, color: pal.fg, maxW: b.w * 0.45 })
        bar(sx, b.x + pad + u * 7.2, y + rh * 0.66, b.w * 0.5, u * 0.7, (d.v / mx) * EZ.out(c01((sx.T - 0.4 - i * 0.1) / 0.9)), isUp ? gradX(c, b.x, b.x + b.w, [pal.a1, pal.a2]) : al(pal.fg, 0.35))
        numTx(c, String(Math.round(d.v)), b.x + b.w - pad, y + rh / 2, { size: u * 1.8, weight: 750, color: isUp ? pal.a1 : pal.fg2, align: 'right' })
        if (isUp && f > 0.5) ico(c, 'arrow-up', b.x + b.w - pad - u * 6, y + rh / 2, u * 1.8, pal.ok, { lw: 2.4, a: c01((f - 0.5) * 2) })
        c.restore()
      })
      c.restore()
    }
  },
  {
    id: 'realtime',
    cn: '实时数据流',
    note: '一条实时折线一直往左滚动（右端是最新值的发光点），右上角红点「LIVE」一闪一闪，大数字一直在跳',
    cat: 'data',
    sec: 6,
    still: 2,
    params: [T('title', '标题', '正在渲染的视频'), T('value', '大数字（基准值）', '12,840'), T('unit', '单位', '条 / 分钟')],
    sounds: [{ at: 0.2, sfx: 'data', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const b = panelBox(sx, 1.7, 0.78, 0.74)
      c.save()
      enter(sx)
      glass(sx, b.x, b.y, b.w, b.h, u * 2, { strong: true })
      const pad = u * 3
      tx(c, sx.s('title'), b.x + pad, b.y + pad + u * 0.6, { size: u * 1.9, weight: 600, color: pal.fg2 })
      const base = Number(sx.s('value').replace(/[^\d.]/g, '')) || 1000
      const live = Math.round(base * (1 + 0.012 * Math.sin(t * 2.3) + 0.006 * Math.sin(t * 7.1)))
      numTx(c, live.toLocaleString('en-US'), b.x + pad, b.y + pad + u * 6, { size: u * 5, weight: 800, color: pal.fg })
      tx(c, sx.s('unit'), b.x + pad, b.y + pad + u * 10, { size: u * 1.6, weight: 500, color: pal.mute })
      const on = Math.floor(t * 1.6) % 2 === 0
      fillR(c, b.x + b.w - pad - u * 9, b.y + pad - u * 1, u * 9, u * 3.4, u * 1.7, al(pal.bad, 0.15))
      circ(c, b.x + b.w - pad - u * 7, b.y + pad + u * 0.7, u * 0.6, on ? pal.bad : al(pal.bad, 0.35))
      tx(c, 'LIVE', b.x + b.w - pad - u * 5.6, b.y + pad + u * 0.75, { size: u * 1.4, weight: 800, color: pal.bad })
      const cb: Box = { x: b.x + pad, y: b.y + b.h * 0.42, w: b.w - pad * 2, h: b.h * 0.48 }
      for (let i = 0; i <= 3; i++) line(c, cb.x, cb.y + (cb.h * i) / 3, cb.x + cb.w, cb.y + (cb.h * i) / 3, pal.line2, 1, [u * 0.5, u * 0.7])
      const n = 60
      const pts: Pt[] = []
      const sp = t * 6
      const kk = EZ.out(c01((sx.T - 0.2) / 1))
      for (let i = 0; i <= n; i++) {
        const j = i + Math.floor(sp)
        const v = 0.5 + 0.22 * Math.sin(j * 0.31) + 0.15 * Math.sin(j * 0.83 + 1) + 0.1 * (H(j, 4) - 0.5)
        pts.push([cb.x + cb.w * ((i - (sp % 1)) / n), cb.y + cb.h * (1 - v)])
      }
      c.save()
      c.beginPath()
      c.rect(cb.x, cb.y - u * 2, cb.w * kk, cb.h + u * 4)
      c.clip()
      c.beginPath()
      c.moveTo(pts[0][0], cb.y + cb.h)
      pts.forEach((p) => c.lineTo(p[0], p[1]))
      c.lineTo(pts[pts.length - 1][0], cb.y + cb.h)
      c.closePath()
      c.fillStyle = gradY(c, cb.y, cb.y + cb.h, [al(pal.a2, 0.3), al(pal.a2, 0)])
      c.fill()
      poly(c, pts, pal.a2, Math.max(2, u * 0.32))
      c.restore()
      const end = pts[pts.length - 2]
      glow(c, end[0], end[1], u * 3, pal.a2, 0.7)
      circ(c, end[0], end[1], u * 0.6, '#fff')
      c.restore()
    }
  },
  {
    id: 'rings',
    cn: '活动圆环',
    note: '三圈同心圆环（像手表的活动圆环）依次转到位、环头带光，旁边三行图例的数字滚上去',
    cat: 'data',
    sec: 5,
    still: 2.6,
    params: [T('items', '三个环（/ 分开，每个「名字：百分比」）', '素材利用率：86/自动化程度：72/团队协作：58')],
    sounds: [{ at: 0.3, sfx: 'whoosh-soft', gain: -18 }, { at: 0.5, sfx: 'number-roll', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const list = pairs(sx.s('items')).slice(0, 3)
      const cols = [pal.a1, pal.a2, pal.a3]
      c.save()
      enter(sx)
      const P = sx.P
      const R0 = Math.min(sx.w * (P ? 0.3 : 0.2), sx.h * (P ? 0.2 : 0.32))
      const cx = P ? sx.w / 2 : sx.w * 0.36
      const cy = P ? sx.h * 0.36 : sx.h / 2
      const lw = R0 * 0.18
      list.forEach((d, i) => {
        const r = R0 - i * lw * 1.22
        c.beginPath()
        c.arc(cx, cy, r, 0, TAU)
        c.strokeStyle = al(cols[i], 0.16)
        c.lineWidth = lw
        c.stroke()
        const kk = EZ.out(c01((sx.T - 0.3 - i * 0.18) / 1.3))
        const a1 = -Math.PI / 2 + TAU * (d.v / 100) * kk
        c.beginPath()
        c.arc(cx, cy, r, -Math.PI / 2, a1)
        c.strokeStyle = gradX(c, cx - r, cx + r, [mix(cols[i], '#fff', 0.2), cols[i]])
        c.lineCap = 'round'
        c.lineWidth = lw
        c.stroke()
        glow(c, cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, lw * 1.4, cols[i], 0.6 * kk)
      })
      const lx = P ? sx.w * 0.2 : sx.w * 0.62
      const ly = P ? cy + R0 + u * 6 : cy - u * 6
      list.forEach((d, i) => {
        const kk = EZ.out(c01((sx.T - 0.5 - i * 0.15) / 0.6))
        const y = ly + i * u * 6
        c.save()
        c.globalAlpha *= kk
        fillR(c, lx, y - u * 1, u * 2, u * 2, u * 1, cols[i])
        tx(c, d.label, lx + u * 3.2, y, { size: u * 1.9, weight: 600, color: pal.fg })
        numTx(c, `${Math.round(d.v * EZ.out(c01((sx.T - 0.5 - i * 0.15) / 1.2)))}%`, lx + (P ? sx.w * 0.6 : u * 26), y, { size: u * 2.3, weight: 800, color: cols[i], align: 'right' })
        c.restore()
      })
      c.restore()
    }
  },
  {
    id: 'statrow',
    cn: '数据条幅',
    note: '横着一排三四个大数字（中间细竖线隔开），一个个滚上去，每个下面一行小字（竖屏改成竖排）',
    cat: 'data',
    sec: 4.5,
    still: 2.2,
    params: [T('items', '数据（/ 分开，每个「数字：说明」）', '10万+：团队在用/99.9%：服务可用性/4.9★：应用商店评分/30+：支持的语言'), NOTE],
    sounds: [{ at: 0.2, sfx: 'number-roll', gain: -15 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const list = items(sx.s('items')).slice(0, 4).map((s) => {
        const i = s.search(/[:：]/)
        return i < 0 ? [s, ''] : [s.slice(0, i), s.slice(i + 1)]
      })
      const n = list.length
      if (!n) return
      c.save()
      enter(sx)
      const P = sx.P
      const W0 = sx.w * 0.88
      const cw = P ? W0 : W0 / n
      list.forEach(([v, label], i) => {
        const cx = P ? sx.w / 2 : sx.w / 2 - W0 / 2 + cw * (i + 0.5)
        const cy = P ? sx.h / 2 + (i - (n - 1) / 2) * u * 13 : sx.h / 2
        const kk = EZ.out(c01((sx.T - 0.2 - i * 0.14) / 1.2))
        const size = Math.min(u * 7.4, cw * 0.24)
        numTx(c, count(v, kk), cx, cy - u * 1.4, { size, weight: 800, color: i % 2 ? accentFill(sx, cx - size * 2, cx + size * 2) : pal.fg, align: 'center', a: c01(kk * 3), maxW: cw * 0.9 })
        tx(c, label, cx, cy + size * 0.62, { size: u * 1.9, weight: 500, color: pal.fg2, align: 'center', a: c01(kk * 2), maxW: cw * 0.9 })
        if (i > 0 && !P) line(c, cx - cw / 2, cy - size * 0.6, cx - cw / 2, cy - size * 0.6 + size * 1.5 * EZ.out(c01((sx.T - 0.3) / 0.8)), pal.line, 1)
      })
      corner(sx, { x: 0, y: 0, w: sx.w * 0.94, h: sx.h * 0.92 })
      c.restore()
    }
  }
]
