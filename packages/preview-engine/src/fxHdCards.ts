/**
 * 手绘讲解台的演示卡片 D01–D26：文档高亮、时间线、横条对比、刻度条、清单、流程、对错、大数字、环形、折线、聊天、搜索、信息流、
 * 前后对比、场记板角色、计时、文件夹、星级、柱状图、维恩图、漏斗、日历、小贴士、金句、二选一、素材卡。
 * 字段：title 标题、items 条目（数据写「名称=数值」）、note 注释 / 补充、value 数值、tag 小标签、mood 角色表情。不填就用示例内容。
 */
import type { Box } from './fxCleanKit'
import { coverPict } from './fxCleanKit'
import {
  arrow, back, cardFrame, chars, charsW, clamp, clamp01, cols, ease, ellShape, hatch, hdBox, hdLine, hdPara, icon, inkFill, inkStroke, inset, itemAt, lerp, marker, mascot, pill, polyShape,
  prog, rnd, rows, rrShape, scribbleRing, star, tape, thumbArt, waveLine, type HdEnv
} from './fxHdKit'
import type { HdItem, HdPainter } from './fxHdWords'
const PI = Math.PI
const fsOf = (b: Box, e: HdEnv, k = 1): number => clamp(Math.min(b.w, b.h) * 0.085 * k, e.S * 0.028, e.S * 0.064)
const list = (d: HdItem, def: string[]): string[] => (d.items.length ? d.items : def)
export function kv(s: string): { k: string; v: string; n: number } {
  const m = /^(.*?)[=＝:：](.*)$/.exec(s)
  const k = m ? (m[1] ?? '').trim() : s
  const v = m ? (m[2] ?? '').trim() : ''
  return { k, v, n: num(v) }
}
export function num(s: string): number {
  const m = /-?\d+(?:\.\d+)?/.exec(String(s ?? '').replace(/,/g, ''))
  return m ? Number(m[0]) : NaN
}
const accOf = (e: HdEnv, i: number): string => e.th.acc[i % e.th.acc.length] as string
/** 数字滚到目标值（保留原来的前后缀和小数位） */
export function rolling(raw: string, k: number): string {
  const m = /(-?\d+(?:\.\d+)?)/.exec(raw)
  if (!m) return raw
  const n = Number(m[1])
  const dec = (m[1]?.split('.')[1] ?? '').length
  return raw.replace(m[1] as string, (n * ease(k)).toFixed(dec))
}
const D01: HdPainter = (c, b, d, e) => {
  const inner = cardFrame(c, b, e, d.tag || '剪辑方案.md', 'win')
  const fs = fsOf(b, e, 1.05)
  const head = d.title || '1. 设计原则（每个动作都按这几条定）'
  hdLine(c, head, inner.x, inner.y + fs * 0.7, fs * 1.15, e, { maxW: inner.w })
  const lines = list(d, ['一句话至少一个画面动作，挂在这句的关键词上', '并列的词就并排排出', '转折就硬切亮一下'])
  const body = { x: inner.x, y: inner.y + fs * 1.9, w: inner.w, h: inner.h - fs * 1.9 }
  const rs = rows({ ...body, h: body.h - fs * 2.2 }, Math.max(3, lines.length), fs * 0.25)
  lines.forEach((l, i) => {
    const r = rs[i] as Box
    const y = r.y + Math.min(r.h, fs * 1.6) / 2
    hdLine(c, (i + 1) + ' ' + l, r.x, y, fs, e, { maxW: r.w, alpha: prog(e.t, itemAt(i), 0.3), font: e.body })
    if (i === 0) {
      const w = Math.min(r.w, charsW(c, chars('1 ' + l), fs, e.body))
      inkStroke(c, rrShape({ x: r.x - fs * 0.25, y: y - fs * 0.75, w: w + fs * 0.5, h: fs * 1.5 }, fs * 0.2, e, e.seed + 4), e, e.th.red, e.lw)
    }
  })
  const note = d.note || 'AI 自己定的规矩'
  const nx = inner.x + inner.w
  const ny = body.y + body.h - fs * 0.9
  const k = prog(e.t, 0.9, 0.35)
  if (k > 0) {
    arrow(c, inner.x + inner.w * 0.42, body.y + fs * 0.9, nx - inner.w * 0.32, ny - fs * 0.3, e, { k, bend: -0.2, head: fs * 0.3 })
    c.save()
    c.translate(nx, ny)
    c.rotate(-0.04)
    c.translate(-nx, -ny)
    pill(c, note, nx, ny, fs * 0.95, e.th.orange, e, 'right', { maxW: inner.w * 0.6 })
    c.restore()
  }
}
const D02: HdPainter = (c, b, d, e, x) => {
  const cuts = list(d, ['硬切？', '叠化？', '字卡？'])
  const tagH = cuts.length && !d.note ? fsOf(b, e) * 2.4 : 0
  const card = { x: b.x, y: b.y, w: b.w, h: b.h - tagH }
  const inner = cardFrame(c, card, e, '', 'none')
  const fs = fsOf(card, e, 0.8)
  const lab = fs * 2.2
  const ruler = { x: inner.x + lab, y: inner.y, w: inner.w - lab, h: fs * 1.4 }
  // 刻度
  const secs = 6
  for (let i = 0; i < secs; i++) {
    const tx = ruler.x + (ruler.w * i) / (secs - 0.5)
    hdLine(c, `0:0${i}`, tx, ruler.y + fs * 0.45, fs * 0.62, e, { align: 'center', font: e.body })
    for (let j = 0; j < 5; j++) {
      const sx = tx + (ruler.w / (secs - 0.5)) * (j / 5)
      if (sx > ruler.x + ruler.w) break
      c.save()
      c.fillStyle = e.th.ink
      c.fillRect(sx, ruler.y + fs * (j ? 1.05 : 0.9), Math.max(1, e.lw * 0.35), fs * (j ? 0.3 : 0.45))
      c.restore()
    }
  }
  const tr = rows({ x: inner.x, y: ruler.y + ruler.h + fs * 0.3, w: inner.w, h: inner.y + inner.h - ruler.y - ruler.h - fs * 0.3 }, 2, fs * 0.4)
  const [v1, a1] = tr as [Box, Box]
    ;[['V1', e.th.blue, v1], ['A1', e.th.purple, a1]].forEach(([name, col, r], i) => {
      const rb = r as Box
      const lb = { x: rb.x, y: rb.y, w: lab - fs * 0.4, h: rb.h }
      hdBox(c, lb, e, { fill: col as string, r: fs * 0.3, shadow: 0.4 })
      hdLine(c, name as string, lb.x + lb.w / 2, lb.y + lb.h / 2, fs * 0.8, e, { align: 'center' })
      const tb = { x: rb.x + lab, y: rb.y, w: rb.w - lab, h: rb.h }
      hdBox(c, tb, e, { fill: i ? '#ece6f7' : '#ffffff', r: fs * 0.25, shadow: 0.4 })
      c.save()
      c.beginPath()
      c.rect(tb.x, tb.y, tb.w, tb.h)
      c.clip()
      if (i === 0) {
        const fw = tb.h * 1.25
        for (let k = 0; k * fw < tb.w; k++) {
          const fb = { x: tb.x + k * fw + 2, y: tb.y + 3, w: fw - 4, h: tb.h - 6 }
          const pic = x.pics[0]
          if (pic) coverPict(c, pic, fb, { r: 2 })
          else thumbArt(c, fb, e, 7, { bg: '#8c7d6d', r: 2, stroke: false, side: 'left' })
        }
        c.fillStyle = e.th.green
        c.fillRect(tb.x, tb.y + tb.h - fs * 0.22, tb.w, fs * 0.22)
      } else {
        c.fillStyle = '#6e6480'
        const n = Math.floor(tb.w / (e.S * 0.006))
        for (let k = 0; k < n; k++) {
          const amp = (0.25 + 0.75 * Math.abs(Math.sin(k * 0.37) * Math.sin(k * 0.11 + 1))) * tb.h * 0.4
          c.fillRect(tb.x + k * e.S * 0.006, tb.y + tb.h / 2 - amp, Math.max(1, e.S * 0.0025), amp * 2)
        }
      }
      c.restore()
    })
  // 剪点（问号 + 红虚线）和播放头
  const top = ruler.y + ruler.h
  const bot = a1.y + a1.h
  const tx0 = v1.x + lab
  const tw = v1.w - lab
  cuts.forEach((cut, i) => {
    const cx = tx0 + tw * ((i + 0.7) / (cuts.length + 0.4))
    const k = back(prog(e.t, itemAt(i, 0.5, 0.3), 0.3))
    c.save()
    c.strokeStyle = e.th.red
    c.lineWidth = e.lw * 0.6
    c.setLineDash([e.S * 0.008, e.S * 0.006])
    c.beginPath()
    c.moveTo(cx, top)
    c.lineTo(cx, tagH ? b.y + b.h - fs * 1.3 : bot)
    c.globalAlpha *= clamp01(k)
    c.stroke()
    c.restore()
    if (k > 0.01) {
      c.save()
      c.translate(cx, v1.y + v1.h / 2)
      c.scale(k, k)
      icon(c, 'question', 0, 0, v1.h * 0.3, e, '#ffffff')
      c.restore()
    }
    if (tagH) pill(c, cut.replace(/([？?])$/, '**$1**'), cx, b.y + b.h - fs * 1.1, fs * 0.95, accOf(e, i), e, 'center', { maxW: tw / cuts.length })
  })
  const ph = tx0 + tw * clamp01(((e.time * 0.12) % 1))
  c.save()
  c.fillStyle = e.th.red
  c.fillRect(ph - e.lw * 0.4, top - fs * 0.2, e.lw * 0.8, bot - top + fs * 0.2)
  c.beginPath()
  c.moveTo(ph - fs * 0.35, top - fs * 0.55)
  c.lineTo(ph + fs * 0.35, top - fs * 0.55)
  c.lineTo(ph + fs * 0.35, top - fs * 0.15)
  c.lineTo(ph, top + fs * 0.15)
  c.lineTo(ph - fs * 0.35, top - fs * 0.15)
  c.closePath()
  c.fill()
  c.restore()
}
const D03: HdPainter = (c, b, d, e) => {
  const inner = cardFrame(c, b, e, d.title || '每分钟几刀', 'plain')
  const data = list(d, ['不带规则=30-40', '参照作者=18-28']).map(kv)
  const vals = data.map((r) => {
    const m = /(-?\d+(?:\.\d+)?)\s*[-~–]\s*(-?\d+(?:\.\d+)?)/.exec(r.v)
    return m ? [Number(m[1]), Number(m[2])] : [0, Number.isFinite(r.n) ? r.n : 0]
  })
  const max = num(d.value) || Math.max(1, ...vals.map((v) => v[1] ?? 0)) * 1.15
  const fs = fsOf(b, e, 0.95)
  const lw = Math.min(inner.w * 0.32, Math.max(...data.map((r) => charsW(c, chars(r.k), fs, e.body))) + fs * 0.5)
  const vw = fs * 3.6
  const axisH = fs * 1.6
  const track = { x: inner.x + lw, w: inner.w - lw - vw }
  rows({ ...inner, h: inner.h - axisH }, data.length, fs * 0.5).forEach((r, i) => {
    const row = data[i]
    const [lo = 0, hi = 0] = vals[i] ?? []
    const cy = r.y + r.h / 2
    const bh = Math.min(r.h * 0.6, fs * 1.4)
    hdLine(c, row?.k ?? '', r.x, cy, fs, e, { maxW: lw - fs * 0.4, font: e.body })
    c.save()
    c.fillStyle = e.th.soft
    c.fillRect(track.x, cy - bh * 0.18, track.w, bh * 0.36)
    c.restore()
    const k = ease(prog(e.t, itemAt(i, 0.35, 0.35), 0.7))
    const x0 = track.x + (track.w * lo) / max
    const x1 = lerp(x0 + 2, track.x + (track.w * hi) / max, k)
    const bb = { x: lo > 0 ? x0 : track.x, y: cy - bh / 2, w: Math.max(4, x1 - (lo > 0 ? x0 : track.x)), h: bh }
    const col = i === 0 ? e.th.red : e.th.green
    const sh = hdBox(c, bb, e, { fill: col, r: bh * 0.22, shadow: 0.5 })
    c.save()
    c.clip(sh.p)
    hatch(c, bb, 'rgba(0,0,0,0.22)', e)
    c.restore()
    hdLine(c, row?.v ?? '', x1 + fs * 0.4, cy, fs * 1.3, e, { color: col === e.th.green ? e.th.ink : col, alpha: k, maxW: vw })
  })
  // 坐标轴
  const ay = inner.y + inner.h - axisH * 0.55
  inkStroke(c, polyShape([{ x: track.x, y: ay }, { x: track.x + track.w, y: ay }], false, e, e.seed + 3, 0.2), e, e.th.ink, e.lw * 0.6)
  for (let i = 0; i <= 4; i++) {
    const v = Math.round((max * i) / 4.6 / 5) * 5
    const tx = track.x + (track.w * v) / max
    c.save()
    c.fillStyle = e.th.ink
    c.fillRect(tx - 1, ay - fs * 0.2, 2, fs * 0.4)
    c.restore()
    hdLine(c, String(v), tx, ay + fs * 0.6, fs * 0.6, e, { align: 'center', font: e.body })
  }
}
const D04: HdPainter = (c, b, d, e) => {
  const inner = cardFrame(c, b, e, '', 'none')
  const fs = fsOf(b, e, 0.9)
  const label = d.title || '1 分钟'
  const val = d.value || '30 刀'
  const n = clamp(Math.round(num(val) || 30), 2, 80)
  const bar = { x: inner.x, y: inner.y + inner.h * 0.38, w: inner.w, h: inner.h * 0.5 }
  hdLine(c, label, inner.x, inner.y + fs * 0.5, fs * 0.8, e)
  const k = prog(e.t, 0.3, 1.2)
  const sh = hdBox(c, bar, e, { fill: '#ffffff', r: bar.h * 0.2, shadow: 0.5 })
  c.save()
  c.clip(sh.p)
  const seg = bar.w / n
  for (let i = 0; i < n * k; i++) {
    c.fillStyle = accOf(e, i)
    c.globalAlpha = 0.75
    c.fillRect(bar.x + i * seg, bar.y, seg, bar.h)
    c.globalAlpha = 1
    c.fillStyle = e.th.red
    c.fillRect(bar.x + i * seg + seg - Math.max(1, e.lw * 0.35), bar.y, Math.max(1.5, e.lw * 0.5), bar.h)
  }
  c.restore()
  inkStroke(c, sh, e)
  const ex = bar.x + bar.w * clamp01(k)
  hdLine(c, rolling(val, k), Math.min(ex, bar.x + bar.w - fs * 1.5), bar.y - fs * 0.6, fs, e, { align: 'center', color: e.th.red })
}
const D05: HdPainter = (c, b, d, e) => {
  const inner = cardFrame(c, b, e, d.title || '发布前检查', 'win')
  const items = list(d, ['上半部分够吸引人', '主角一眼能看到', '文字写了三版'])
  const fs = fsOf(b, e, 1)
  rows(inner, items.length, fs * 0.4).forEach((r, i) => {
    const s = Math.min(r.h * 0.7, fs * 1.4)
    const bx = { x: r.x, y: r.y + (r.h - s) / 2, w: s, h: s }
    const k = prog(e.t, itemAt(i, 0.3, 0.35), 0.3)
    hdBox(c, bx, e, { fill: '#ffffff', r: s * 0.18, shadow: 0.3, lw: e.lw * 0.8 })
    if (k > 0) {
      const p = [{ x: bx.x + s * 0.18, y: bx.y + s * 0.5 }, { x: bx.x + s * 0.42, y: bx.y + s * 0.78 }, { x: bx.x + s * 0.92, y: bx.y + s * 0.05 }]
      inkStroke(c, polyShape(p.slice(0, k < 0.5 ? 2 : 3), false, e, e.seed + i, 0.2), e, e.th.green, e.lw * 1.4)
    }
    hdLine(c, items[i] ?? '', r.x + s * 1.5, r.y + r.h / 2, fs, e, { maxW: r.w - s * 1.6, alpha: clamp01(0.35 + k), font: e.body })
  })
}
const D06: HdPainter = (c, b, d, e) => {
  const steps = list(d, ['找参考', '问疑问', '找机制', '用起来'])
  const wide = b.w > b.h * 1.1
  const fs = fsOf(b, e, 0.95)
  const rest = d.title ? { x: b.x, y: b.y + fs * 1.8, w: b.w, h: b.h - fs * 1.8 } : b
  if (d.title) hdLine(c, d.title, b.x, b.y + fs * 0.7, fs * 1.2, e, { maxW: b.w })
  const gap = fs * 1.8
  const cells = wide ? cols(rest, steps.length, gap) : rows(rest, steps.length, gap * 0.7)
  cells.forEach((cb, i) => {
    const k = back(prog(e.t, itemAt(i, 0.25, 0.35), 0.35))
    const cx = cb.x + cb.w / 2
    const cy = cb.y + cb.h / 2
    const bh = wide ? Math.min(cb.h, cb.w * 1.1) : cb.h
    const bb = { x: cb.x, y: cy - bh / 2, w: cb.w, h: bh }
    if (k > 0.01) {
      c.save()
      c.translate(cx, cy)
      c.scale(k, k)
      c.translate(-cx, -cy)
      hdBox(c, bb, e, { fill: '#ffffff', r: fs * 0.4 })
      const nr = Math.min(fs * 0.75, bb.h * 0.2)
      const nb = ellShape(bb.x + nr * 1.5, bb.y + nr * 1.5, nr, nr, e, e.seed + i)
      inkFill(c, nb, accOf(e, i), e)
      inkStroke(c, nb, e, e.th.ink, e.lw * 0.7)
      hdLine(c, String(i + 1), bb.x + nr * 1.5, bb.y + nr * 1.55, nr * 1.2, e, { align: 'center' })
      const tb = wide ? { x: bb.x + fs * 0.4, y: bb.y + nr * 3, w: bb.w - fs * 0.8, h: bb.h - nr * 3.4 } : { x: bb.x + nr * 3.2, y: bb.y, w: bb.w - nr * 3.6, h: bb.h }
      hdPara(c, steps[i] ?? '', tb, fs, e, { align: 'center', valign: 'middle', maxLines: 3 })
      c.restore()
    }
    const nx = cells[i + 1]
    if (nx) {
      const k2 = prog(e.t, itemAt(i, 0.45, 0.35), 0.3)
      if (wide) arrow(c, bb.x + bb.w + fs * 0.2, cy, nx.x - fs * 0.2, cy, e, { k: k2, bend: 0.2, head: fs * 0.3 })
      else arrow(c, cx, bb.y + bb.h + fs * 0.1, cx, nx.y - fs * 0.1, e, { k: k2, bend: 0, head: fs * 0.3 })
    }
  })
}
const D07: HdPainter = (c, b, d, e) => {
  const all = list(d, ['✗ 先想放什么', '✗ 只求相关', '✓ 先想疑问', '✓ 先想情绪'])
  const bad = all.filter((s) => /^[✗x×]/i.test(s)).map((s) => s.replace(/^[✗x×]\s*/i, ''))
  const good = all.filter((s) => /^[✓√]/.test(s)).map((s) => s.replace(/^[✓√]\s*/, ''))
  const half = Math.ceil(all.length / 2)
  const L = bad.length || good.length ? bad : all.slice(0, half)
  const R = bad.length || good.length ? good : all.slice(half)
  const [lt, rt] = (d.note || '别这样/这样做').split('/')
  const fs = fsOf(b, e, 0.95)
  cols(b, 2, fs * 0.8).forEach((cb, s) => {
    const k = prog(e.t, 0.1 + s * 0.35, 0.35)
    if (k <= 0) return
    c.save()
    c.globalAlpha *= k
    hdBox(c, cb, e, { fill: s ? '#eef8f1' : '#fbeeea', r: fs * 0.5 })
    icon(c, s ? 'check' : 'cross', cb.x + fs * 1.3, cb.y + fs * 1.3, fs * 0.7, e)
    hdLine(c, (s ? rt : lt) ?? '', cb.x + fs * 2.4, cb.y + fs * 1.3, fs * 1.05, e, { maxW: cb.w - fs * 2.8 })
    const items = s ? R : L
    rows({ x: cb.x + fs * 0.7, y: cb.y + fs * 2.6, w: cb.w - fs * 1.4, h: cb.h - fs * 3.1 }, Math.max(2, items.length), fs * 0.3).forEach((r, i) => {
      if (!items[i]) return
      hdPara(c, '· ' + items[i], r, fs * 0.9, e, { maxLines: 2, valign: 'middle', alpha: prog(e.t, itemAt(i, 0.45 + s * 0.35), 0.3), font: e.body })
    })
    c.restore()
  })
}
const D08: HdPainter = (c, b, d, e) => {
  const inner = cardFrame(c, b, e, '', 'none')
  const val = d.value || d.items[0] || '90%'
  const fs = Math.min(inner.h * 0.42, inner.w / Math.max(2.5, val.length * 0.62))
  const k = prog(e.t, 0.2, 1)
  const t = d.title || '的反馈都一模一样'
  const cy = inner.y + inner.h * (t ? 0.42 : 0.5)
  hdLine(c, rolling(val, k), inner.x + inner.w / 2, cy, fs, e, { align: 'center', color: e.th.red })
  const w = Math.min(inner.w * 0.8, charsW(c, chars(val), fs, e.font))
  waveLine(c, inner.x + (inner.w - w) / 2, inner.x + (inner.w + w) / 2, cy + fs * 0.6, e, e.th.ink, prog(e.t, 0.8, 0.5), e.S * 0.005)
  if (t) hdLine(c, t, inner.x + inner.w / 2, cy + fs * 0.6 + fsOf(b, e) * 1.6, fsOf(b, e, 1.1), e, { align: 'center', maxW: inner.w, alpha: prog(e.t, 0.9, 0.3) })
  if (d.note) hdLine(c, d.note, inner.x + inner.w / 2, inner.y + fsOf(b, e) * 0.6, fsOf(b, e, 0.8), e, { align: 'center', maxW: inner.w, color: e.th.muted, font: e.body })
}
const D09: HdPainter = (c, b, d, e) => {
  const inner = cardFrame(c, b, e, d.title || '电视端观看占比', 'plain')
  const v = num(d.value || d.items[0] || '10%')
  const pct = Number.isFinite(v) ? clamp(v, 0, 100) : 10
  const k = ease(prog(e.t, 0.3, 1))
  const r = Math.min(inner.w, inner.h) * 0.4
  const wide = inner.w > inner.h * 1.3
  const cx = wide ? inner.x + r * 1.1 : inner.x + inner.w / 2
  const cy = inner.y + inner.h / 2
  const lw = r * 0.34
  c.save()
  c.lineWidth = lw
  c.strokeStyle = e.th.soft
  c.beginPath()
  c.arc(cx, cy, r - lw / 2, 0, PI * 2)
  c.stroke()
  c.strokeStyle = e.th.red
  c.lineCap = 'butt'
  c.beginPath()
  c.arc(cx, cy, r - lw / 2, -PI / 2, -PI / 2 + PI * 2 * (pct / 100) * k)
  c.stroke()
  c.restore()
  inkStroke(c, ellShape(cx, cy, r, r, e, e.seed + 1), e)
  inkStroke(c, ellShape(cx, cy, r - lw, r - lw, e, e.seed + 2), e, e.th.ink, e.lw * 0.7)
  hdLine(c, `${Math.round(pct * k)}%`, cx, cy, r * 0.42, e, { align: 'center' })
  if (wide && d.note) hdPara(c, d.note, { x: cx + r * 1.3, y: inner.y, w: inner.x + inner.w - cx - r * 1.3, h: inner.h }, fsOf(b, e), e, { valign: 'middle', font: e.body })
}
const D10: HdPainter = (c, b, d, e) => {
  const inner = cardFrame(c, b, e, d.title || '电视端观看量', 'plain')
  const ys = d.items.length ? d.items.map((s) => num(kv(s).v || s)).filter(Number.isFinite) : [12, 18, 15, 30, 42, 70]
  const max = Math.max(...ys) * 1.1
  const fs = fsOf(b, e, 0.8)
  const plot = { x: inner.x + fs * 0.4, y: inner.y + fs, w: inner.w - fs * 1.4, h: inner.h - fs * 1.8 }
  inkStroke(c, polyShape([{ x: plot.x, y: plot.y }, { x: plot.x, y: plot.y + plot.h }, { x: plot.x + plot.w, y: plot.y + plot.h }], false, e, e.seed + 1, 0.3), e, e.th.ink, e.lw * 0.8)
  const pts = ys.map((v, i) => ({ x: plot.x + (plot.w * (i + 0.5)) / ys.length, y: plot.y + plot.h - (plot.h * v) / max }))
  const k = prog(e.t, 0.3, 1.4)
  const n = Math.max(2, Math.ceil(pts.length * k))
  const vis = pts.slice(0, n)
  if (vis.length > 1) inkStroke(c, polyShape(vis, false, e, e.seed + 2, 0.3), e, e.th.red, e.lw * 1.4)
  vis.forEach((p, i) => {
    const sh = ellShape(p.x, p.y, fs * 0.25, fs * 0.25, e, e.seed + i)
    inkFill(c, sh, '#ffffff', e)
    inkStroke(c, sh, e, e.th.ink, e.lw * 0.6)
  })
  const last = pts[pts.length - 1]
  if (last && k >= 1) star(c, last.x, last.y - fs * 1.1, fs * 0.6, e.th.yellow, e, back(prog(e.t, 1.7, 0.3)))
  if (d.note) hdLine(c, d.note, plot.x + plot.w * 0.04, plot.y + fs * 0.4, fs * 0.85, e, { color: e.th.red, maxW: plot.w * 0.6 })
}
const D11: HdPainter = (c, b, d, e) => {
  const inner = cardFrame(c, b, e, d.title || '私信', 'win')
  const msgs = list(d, ['TA: 能帮我看看缩略图吗？', '我: 灵感参考呢？', 'TA: 呃……没有', '我: 先找 10 到 15 个参考'])
  const fs = fsOf(b, e, 0.95)
  rows(inner, msgs.length, fs * 0.45).forEach((r, i) => {
    const raw = msgs[i] ?? ''
    const me = /^我[:：]/.test(raw)
    const text = raw.replace(/^[^:：]{1,6}[:：]\s*/, '')
    const k = back(prog(e.t, itemAt(i, 0.3, 0.45), 0.3))
    if (k <= 0.01) return
    const ar = Math.min(r.h * 0.42, fs * 0.9)
    const ax = me ? r.x + r.w - ar : r.x + ar
    const av = ellShape(ax, r.y + r.h / 2, ar, ar, e, e.seed + i)
    inkFill(c, av, me ? e.th.yellow : e.th.blue, e)
    inkStroke(c, av, e, e.th.ink, e.lw * 0.7)
    const w = Math.min(r.w - ar * 3, charsW(c, chars(text), fs, e.body) + fs * 1.4)
    const h = Math.min(r.h, fs * 2)
    const bb = { x: me ? ax - ar * 1.5 - w : ax + ar * 1.5, y: r.y + (r.h - h) / 2, w, h }
    c.save()
    c.translate(me ? bb.x + bb.w : bb.x, bb.y + bb.h / 2)
    c.scale(k, k)
    c.translate(-(me ? bb.x + bb.w : bb.x), -(bb.y + bb.h / 2))
    hdBox(c, bb, e, { fill: me ? '#dff2e5' : '#ffffff', r: h * 0.4, shadow: 0.4, lw: e.lw * 0.8 })
    hdLine(c, text, bb.x + bb.w / 2, bb.y + bb.h / 2, fs, e, { align: 'center', maxW: bb.w - fs, font: e.body })
    c.restore()
  })
}
const D12: HdPainter = (c, b, d, e) => {
  const q = d.title || '缩略图灵感'
  const sug = list(d, ['缩略图灵感 电影海报', '缩略图灵感 专辑封面', '缩略图灵感 广告牌'])
  const fs = fsOf(b, e, 1.05)
  const bar = { x: b.x, y: b.y, w: b.w, h: Math.min(b.h * 0.26, fs * 2.6) }
  hdBox(c, bar, e, { fill: '#ffffff', r: bar.h / 2 })
  icon(c, 'search', bar.x + bar.h * 0.55, bar.y + bar.h / 2, bar.h * 0.24, e)
  const k = clamp01(prog(e.t, 0.2, 1.1))
  const shown = Array.from(plainTxt(q)).slice(0, Math.ceil(plainTxt(q).length * k)).join('')
  hdLine(c, shown, bar.x + bar.h * 1.05, bar.y + bar.h / 2, fs, e, { maxW: bar.w - bar.h * 1.5 })
  if (k < 1 || Math.floor(e.time * 2) % 2 === 0) {
    const cw = charsW(c, chars(shown), fs, e.font)
    c.save()
    c.fillStyle = e.th.ink
    c.fillRect(bar.x + bar.h * 1.05 + cw + fs * 0.1, bar.y + bar.h * 0.28, Math.max(2, e.lw * 0.5), bar.h * 0.44)
    c.restore()
  }
  if (k < 1) return
  const drop = { x: b.x + bar.h * 0.3, y: bar.y + bar.h + fs * 0.4, w: b.w - bar.h * 0.6, h: b.h - bar.h - fs * 0.4 }
  const kk = prog(e.t, 1.4, 0.3)
  if (kk <= 0) return
  c.save()
  c.translate(0, -(1 - kk) * fs)
  c.globalAlpha *= kk
  hdBox(c, drop, e, { fill: '#ffffff', r: fs * 0.4, shadow: 0.5 })
  rows(inset(drop, fs * 0.5), sug.length, fs * 0.2).forEach((r, i) => {
    icon(c, 'search', r.x + fs * 0.5, r.y + r.h / 2, fs * 0.32, e, '#ffffff')
    hdLine(c, sug[i] ?? '', r.x + fs * 1.3, r.y + r.h / 2, fs * 0.85, e, { maxW: r.w - fs * 1.4, color: i ? e.th.ink : e.th.red, font: e.body })
  })
  c.restore()
}
const plainTxt = (s: string): string => s.replace(/\*\*/g, '')
const D13: HdPainter = (c, b, d, e) => {
  const titles = list(d, ['三年做品牌的经验', '一招让封面更吸睛', '我审了一千张封面', '新手最常犯的错'])
  const s = Math.min(b.w * 0.62, b.h * 0.56)
  const ph = { x: b.x + (b.w - s) / 2, y: b.y, w: s, h: b.h }
  hdBox(c, ph, e, { fill: e.th.ink, r: s * 0.1 })
  const scr = inset(ph, s * 0.045)
  const clip = rrShape(scr, s * 0.07, e, e.seed + 3)
  c.save()
  c.fillStyle = '#ffffff'
  c.fill(clip.p)
  c.clip(clip.p)
  const ch = scr.w * 0.78
  const scroll = (e.t * ch * 0.35) % (ch * titles.length)
  for (let k = 0; k < titles.length + 2; k++) {
    const i = k % titles.length
    const y = scr.y + scr.w * 0.06 + k * ch - scroll
    if (y > scr.y + scr.h || y + ch < scr.y) continue
    const tb = { x: scr.x + scr.w * 0.06, y, w: scr.w * 0.88, h: ch * 0.6 }
    thumbArt(c, tb, e, i * 5 + 1, { text: ['三年/经验', '吸睛/**一招**', '一千张', '别犯错'][i % 4], r: s * 0.03 })
    hdLine(c, titles[i] ?? '', tb.x, y + ch * 0.72, scr.w * 0.065, e, { maxW: tb.w, font: e.body })
    c.fillStyle = e.th.soft
    c.fillRect(tb.x, y + ch * 0.82, tb.w * 0.5, scr.w * 0.03)
  }
  c.restore()
  if (d.title) pill(c, d.title, b.x + b.w / 2, b.y + b.h - fsOf(b, e) * 1.2, fsOf(b, e), e.th.yellow, e, 'center', { maxW: b.w })
}
const D14: HdPainter = (c, b, d, e, x) => {
  const [l, r] = (d.note || '改前/改后').split('/')
  const fs = fsOf(b, e)
  const pic = { x: b.x, y: b.y, w: b.w, h: b.h - fs * 2 }
  const sh = hdBox(c, pic, e, { fill: '#ffffff', r: fs * 0.4 })
  const split = pic.x + pic.w * (0.5 + 0.32 * Math.sin(e.t * 0.9))
  const side = (left: boolean): void => {
    c.save()
    c.clip(sh.p)
    c.beginPath()
    if (left) c.rect(pic.x, pic.y, split - pic.x, pic.h)
    else c.rect(split, pic.y, pic.x + pic.w - split, pic.h)
    c.clip()
    const img = x.pics[left ? 0 : 1] ?? x.pics[0]
    if (img) coverPict(c, img, pic, {})
    else thumbArt(c, pic, e, 3, { text: left ? '' : d.title || '**主角**/突出', gray: left, stroke: false, side: 'left' })
    if (left && !img) {
      c.strokeStyle = 'rgba(40,40,40,0.55)'
      c.lineWidth = e.S * 0.005
      for (let k = 0; k < 9; k++) {
        c.beginPath()
        c.moveTo(pic.x + pic.w * (k / 8), pic.y)
        c.lineTo(pic.x + pic.w * (k / 8) + pic.w * 0.08, pic.y + pic.h)
        c.stroke()
      }
    }
    c.restore()
  }
  side(true)
  side(false)
  inkStroke(c, sh, e)
  inkStroke(c, polyShape([{ x: split, y: pic.y - fs * 0.2 }, { x: split, y: pic.y + pic.h + fs * 0.2 }], false, e, e.seed + 1, 0.2), e, '#ffffff', e.lw * 1.6)
  const kn = ellShape(split, pic.y + pic.h / 2, fs * 0.7, fs * 0.7, e, e.seed + 2)
  inkFill(c, kn, '#ffffff', e)
  inkStroke(c, kn, e)
  hdLine(c, '⇆', split, pic.y + pic.h / 2, fs * 0.9, e, { align: 'center' })
  pill(c, l ?? '', pic.x + fs * 0.4, b.y + b.h - fs * 0.8, fs * 0.85, e.th.soft, e, 'left')
  pill(c, r ?? '', pic.x + pic.w - fs * 0.4, b.y + b.h - fs * 0.8, fs * 0.85, e.th.green, e, 'right')
}
const D15: HdPainter = (c, b, d, e) => {
  const say = d.title
  const fs = fsOf(b, e, 1.05)
  const wide = b.w > b.h * 1.25
  const mb = say ? (wide ? { x: b.x, y: b.y, w: b.w * 0.4, h: b.h } : { x: b.x, y: b.y + b.h * 0.34, w: b.w, h: b.h * 0.66 }) : b
  mascot(c, mb, e, d.mood || 'confused')
  if (!say) return
  const bb = wide ? { x: b.x + b.w * 0.44, y: b.y + b.h * 0.18, w: b.w * 0.56, h: b.h * 0.5 } : { x: b.x + b.w * 0.12, y: b.y, w: b.w * 0.76, h: b.h * 0.26 }
  const k = back(prog(e.t, 0.35, 0.35))
  if (k <= 0.01) return
  c.save()
  c.translate(bb.x + bb.w / 2, bb.y + bb.h / 2)
  c.scale(k, k)
  c.translate(-(bb.x + bb.w / 2), -(bb.y + bb.h / 2))
  const tail = wide
    ? polyShape([{ x: bb.x + 1, y: bb.y + bb.h * 0.55 }, { x: bb.x - fs * 0.9, y: bb.y + bb.h * 0.8 }, { x: bb.x + 1, y: bb.y + bb.h * 0.8 }], true, e, e.seed + 2, 0.3)
    : polyShape([{ x: bb.x + bb.w * 0.42, y: bb.y + bb.h - 1 }, { x: bb.x + bb.w * 0.5, y: bb.y + bb.h + fs * 0.9 }, { x: bb.x + bb.w * 0.58, y: bb.y + bb.h - 1 }], true, e, e.seed + 2, 0.3)
  hdBox(c, bb, e, { fill: '#ffffff', r: fs * 0.6, shadow: 0.5 })
  inkFill(c, tail, '#ffffff', e)
  inkStroke(c, tail, e)
  hdPara(c, say, inset(bb, fs * 0.5), fs, e, { align: 'center', valign: 'middle', maxLines: 3 })
  c.restore()
}
const D16: HdPainter = (c, b, d, e) => {
  const inner = cardFrame(c, b, e, d.title || '多花', 'plain')
  const val = d.value || '5 分钟'
  const r = Math.min(inner.w * 0.4, inner.h) * 0.46
  const wide = inner.w > inner.h * 1.2
  const cx = wide ? inner.x + r * 1.2 : inner.x + inner.w / 2
  const cy = wide ? inner.y + inner.h / 2 : inner.y + r * 1.1
  for (const k of [-1, 1]) {
    const bell = ellShape(cx + k * r * 0.62, cy - r * 0.86, r * 0.28, r * 0.2, e, e.seed + k)
    inkFill(c, bell, e.th.red, e)
    inkStroke(c, bell, e)
  }
  const face = ellShape(cx, cy, r, r, e, e.seed + 4)
  inkFill(c, face, '#ffffff', e)
  inkStroke(c, face, e, e.th.ink, e.lw * 1.2)
  const a = e.t * 2.4 - PI / 2
  inkStroke(c, polyShape([{ x: cx, y: cy }, { x: cx + Math.cos(a) * r * 0.72, y: cy + Math.sin(a) * r * 0.72 }], false, e, e.seed + 5, 0.2), e, e.th.red, e.lw * 1.1)
  inkStroke(c, polyShape([{ x: cx, y: cy }, { x: cx + Math.cos(a / 12) * r * 0.45, y: cy + Math.sin(a / 12) * r * 0.45 }], false, e, e.seed + 6, 0.2), e, e.th.ink, e.lw * 1.3)
  const fs = fsOf(b, e, 1.6)
  const k = prog(e.t, 0.3, 1)
  if (wide) hdLine(c, rolling(val, k), cx + r * 1.4, cy, fs, e, { maxW: inner.x + inner.w - cx - r * 1.4, color: e.th.red })
  else hdLine(c, rolling(val, k), inner.x + inner.w / 2, cy + r * 1.55, fs, e, { align: 'center', maxW: inner.w, color: e.th.red })
}
const D17: HdPainter = (c, b, d, e) => {
  const tabs = list(d, ['内部异常值', '外部异常值', '模型频道', '收藏', '平台外'])
  const fs = fsOf(b, e, 0.85)
  const n = tabs.length
  const step = (b.h - fs * 2.2) / Math.max(1, n)
  tabs.forEach((t, i) => {
    const k = ease(prog(e.t, itemAt(i, 0.2, 0.3), 0.4))
    const y = b.y + i * step
    const w = b.w * 0.86
    const xx = b.x + (b.w - w) * (i % 2 ? 0.1 : 0) + k * b.w * 0.1 * (i % 2 ? -1 : 1) * 0
    const fb = { x: xx + b.w * 0.04, y: y + fs * 0.1 - k * fs * 0.4, w, h: step + fs * 2.2 - fs * 0.2 }
    const tabW = Math.min(w * 0.5, charsW(c, chars(t), fs, e.font) + fs * 1.6)
    const tb = { x: fb.x + fs * 0.4 + (i % 3) * (w - tabW - fs) * 0.42, y: fb.y, w: tabW, h: fs * 1.6 }
    hdBox(c, tb, e, { fill: accOf(e, i), r: fs * 0.3, shadow: 0 })
    hdLine(c, t, tb.x + tb.w / 2, tb.y + tb.h / 2, fs, e, { align: 'center', maxW: tb.w * 0.9 })
    hdBox(c, { x: fb.x, y: fb.y + fs * 1.5, w: fb.w, h: fb.h - fs * 1.5 }, e, { fill: accOf(e, i), r: fs * 0.3, shadow: 0.5 })
  })
}
const D18: HdPainter = (c, b, d, e) => {
  const inner = cardFrame(c, b, e, d.title || '同类最佳', 'plain')
  const v = clamp(num(d.value || '4.5'), 0, 5)
  const fs = fsOf(b, e)
  const hasNote = Boolean(d.note)
  const area = { ...inner, h: inner.h - (hasNote ? fs * 1.8 : 0) }
  const r = Math.min(area.w / 11.5, area.h * 0.4)
  for (let i = 0; i < 5; i++) {
    const cx = area.x + area.w / 2 + (i - 2) * r * 2.3
    const cy = area.y + area.h / 2
    const k = back(prog(e.t, itemAt(i, 0.3, 0.2), 0.3))
    const on = i + 1 <= v + 0.01 ? 1 : i < v ? 0.5 : 0
    star(c, cx, cy, r, on ? e.th.yellow : '#ffffff', e, Math.max(0.4, k))
    if (on === 0.5 && k > 0.5) {
      c.save()
      c.beginPath()
      c.rect(cx, cy - r, r, r * 2)
      c.clip()
      star(c, cx, cy, r, '#ffffff', e, k)
      c.restore()
    }
  }
  if (hasNote) hdLine(c, d.note, inner.x + inner.w / 2, inner.y + inner.h - fs * 0.7, fs, e, { align: 'center', maxW: inner.w, font: e.body, alpha: prog(e.t, 1.4, 0.3) })
}
const D19: HdPainter = (c, b, d, e) => {
  const inner = cardFrame(c, b, e, d.title || '设备类型', 'plain')
  const data = list(d, ['电视=45', '手机=38', '电脑=12', '平板=5']).map(kv)
  const max = Math.max(1, ...data.map((r) => (Number.isFinite(r.n) ? r.n : 0))) * 1.15
  const fs = fsOf(b, e, 0.85)
  const plot = { x: inner.x, y: inner.y + fs * 0.6, w: inner.w, h: inner.h - fs * 2.2 }
  cols(plot, data.length, fs * 1.1).forEach((cb, i) => {
    const row = data[i]
    const v = Number.isFinite(row?.n) ? (row?.n as number) : 0
    const k = ease(prog(e.t, itemAt(i, 0.3, 0.3), 0.7))
    const h = (cb.h * v * k) / max
    const bb = { x: cb.x, y: cb.y + cb.h - h, w: cb.w, h: Math.max(2, h) }
    const sh = hdBox(c, bb, e, { fill: i === 0 ? e.th.red : accOf(e, i), r: fs * 0.2, shadow: 0.5 })
    c.save()
    c.clip(sh.p)
    hatch(c, bb, 'rgba(0,0,0,0.2)', e)
    c.restore()
    hdLine(c, rolling(row?.v ?? '', k), cb.x + cb.w / 2, bb.y - fs * 0.7, fs, e, { align: 'center', maxW: cb.w * 1.2 })
    hdLine(c, row?.k ?? '', cb.x + cb.w / 2, plot.y + plot.h + fs * 0.9, fs * 0.9, e, { align: 'center', maxW: cb.w * 1.3, font: e.body })
  })
  inkStroke(c, polyShape([{ x: plot.x - fs * 0.3, y: plot.y + plot.h }, { x: plot.x + plot.w + fs * 0.3, y: plot.y + plot.h }], false, e, e.seed + 9, 0.2), e)
}
const D20: HdPainter = (c, b, d, e) => {
  const [a, z] = list(d, ['问题', '情绪'])
  const mid = d.title || '最强'
  const fs = fsOf(b, e, 1.1)
  const r = Math.min(b.w * 0.3, b.h * 0.45)
  const k = ease(prog(e.t, 0.2, 0.9))
  const off = lerp(r * 1.25, r * 0.62, k)
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
    ;[[-1, e.th.blue, a], [1, e.th.red, z]].forEach(([s, col, t], i) => {
      const x = cx + (s as number) * off
      c.save()
      c.globalAlpha *= 0.55
      inkFill(c, ellShape(x, cy, r, r, e, e.seed + i), col as string, e)
      c.restore()
      inkStroke(c, ellShape(x, cy, r, r, e, e.seed + i), e)
      hdLine(c, (t as string) ?? '', x + (s as number) * r * 0.38, cy, fs, e, { align: 'center', maxW: r * 0.9 })
    })
  if (k >= 1) {
    const kk = back(prog(e.t, 1.15, 0.35))
    star(c, cx, cy - fs * 0.9, fs * 0.7, e.th.yellow, e, kk)
    hdLine(c, mid, cx, cy + fs * 0.6, fs * 0.8, e, { align: 'center', maxW: r * 0.7, alpha: kk })
  }
}
const D21: HdPainter = (c, b, d, e) => {
  const steps = list(d, ['看到', '注意', '好奇', '点开'])
  const n = steps.length
  const fs = fsOf(b, e, 0.9)
  rows(b, n, fs * 0.3).forEach((r, i) => {
    const w0 = r.w * (1 - (i / n) * 0.62)
    const w1 = r.w * (1 - ((i + 1) / n) * 0.62)
    const x0 = r.x + (r.w - w0) / 2
    const x1 = r.x + (r.w - w1) / 2
    const k = prog(e.t, itemAt(i, 0.25, 0.3), 0.3)
    if (k <= 0) return
    c.save()
    c.globalAlpha *= k
    const sh = polyShape([{ x: x0, y: r.y }, { x: x0 + w0, y: r.y }, { x: x1 + w1, y: r.y + r.h }, { x: x1, y: r.y + r.h }], true, e, e.seed + i, 0.3)
    inkFill(c, sh, accOf(e, i), e)
    inkStroke(c, sh, e)
    hdLine(c, steps[i] ?? '', r.x + r.w / 2, r.y + r.h / 2, fs, e, { align: 'center', maxW: w1 * 0.9 })
    c.restore()
  })
}
const D22: HdPainter = (c, b, d, e) => {
  const day = clamp(Math.round(num(d.value || '12')), 1, 31)
  const s = Math.min(b.w, b.h)
  const pg = { x: b.x + (b.w - s * 0.9) / 2, y: b.y + (b.h - s * 0.9) / 2, w: s * 0.9, h: s * 0.9 }
  const head = pg.h * 0.22
  hdBox(c, pg, e, { fill: '#ffffff', r: s * 0.04 })
  const hb = { x: pg.x, y: pg.y, w: pg.w, h: head }
  const hs = rrShape(hb, s * 0.04, e, e.seed + 2)
  c.save()
  c.clip(hs.p)
  c.fillStyle = e.th.red
  c.fillRect(hb.x, hb.y, hb.w, hb.h)
  c.restore()
  inkStroke(c, polyShape([{ x: pg.x, y: pg.y + head }, { x: pg.x + pg.w, y: pg.y + head }], false, e, e.seed + 3, 0.2), e)
  hdLine(c, d.title || '第 12 周', pg.x + pg.w / 2, pg.y + head / 2, head * 0.48, e, { align: 'center', color: '#ffffff', maxW: pg.w * 0.9 })
  const grid = inset({ x: pg.x, y: pg.y + head, w: pg.w, h: pg.h - head }, s * 0.04)
  const cw = grid.w / 7
  const rh = grid.h / 5
  for (let i = 0; i < 31; i++) {
    const cx = grid.x + cw * ((i % 7) + 0.5)
    const cy = grid.y + rh * (Math.floor(i / 7) + 0.5)
    hdLine(c, String(i + 1), cx, cy, rh * 0.42, e, { align: 'center', font: e.body, color: i + 1 === day ? e.th.red : e.th.ink })
    if (i + 1 === day) scribbleRing(c, { x: cx - cw * 0.48, y: cy - rh * 0.46, w: cw * 0.96, h: rh * 0.92 }, e, e.th.red, prog(e.t, 0.5, 0.6), e.lw)
  }
}
const D23: HdPainter = (c, b, d, e) => {
  const fs = fsOf(b, e, 1.05)
  hdBox(c, b, e, { fill: '#fff6d6' })
  const r = Math.min(b.h * 0.22, fs * 1.6)
  const k = back(prog(e.t, 0.1, 0.4))
  c.save()
  c.translate(b.x + r * 1.6, b.y + r * 1.6)
  c.scale(k, k)
  icon(c, 'bulb', 0, 0, r, e, e.th.yellow)
  c.restore()
  ticks(c, b.x + r * 1.6, b.y + r * 1.4, r * 1.35, -PI / 2, e)
  pill(c, d.tag || '小贴士', b.x + r * 3.2, b.y + r * 1.5, fs * 0.85, e.th.orange, e, 'left')
  hdPara(c, d.title || '最重要的内容移到上半部分', { x: b.x + fs, y: b.y + r * 3.1, w: b.w - fs * 2, h: b.h - r * 3.1 - fs * 0.6 }, fs * 1.1, e, { valign: 'middle', maxLines: 3 })
}
const D24: HdPainter = (c, b, d, e) => {
  const inner = cardFrame(c, b, e, '', 'none')
  const fs = fsOf(b, e, 1.2)
  hdLine(c, '“', inner.x + fs * 0.2, inner.y + fs * 0.9, fs * 3, e, { color: e.th.red })
  const note = d.note ? fs * 1.6 : 0
  hdPara(c, d.title || '问题和情绪，**每次都**比相关性更重要', { x: inner.x + fs * 1.2, y: inner.y + fs * 0.8, w: inner.w - fs * 2.2, h: inner.h - fs * 1.2 - note }, fs * 1.15, e, { valign: 'middle', maxLines: 4 })
  if (d.note) hdLine(c, '—— ' + d.note, inner.x + inner.w, inner.y + inner.h - fs * 0.5, fs * 0.75, e, { align: 'right', color: e.th.muted, maxW: inner.w, font: e.body })
}
const D25: HdPainter = (c, b, d, e, x) => {
  const opts = list(d, ['服装配饰图', '五条规则？'])
  const pick = (d.value || 'B').toUpperCase() === 'A' ? 0 : 1
  const fs = fsOf(b, e)
  const top = d.title ? fs * 1.9 : 0
  if (d.title) hdLine(c, d.title, b.x + b.w / 2, b.y + fs * 0.8, fs * 1.2, e, { align: 'center', maxW: b.w })
  const area = { x: b.x, y: b.y + top, w: b.w, h: b.h - top }
  const wide = area.w > area.h * 0.9
    ; (wide ? cols(area, 2, fs) : rows(area, 2, fs)).forEach((cb, i) => {
      const k = back(prog(e.t, itemAt(i, 0.2, 0.3), 0.3))
      if (k <= 0.01) return
      c.save()
      c.translate(cb.x + cb.w / 2, cb.y + cb.h / 2)
      c.scale(k, k)
      c.translate(-(cb.x + cb.w / 2), -(cb.y + cb.h / 2))
      hdBox(c, cb, e, { fill: '#ffffff', r: fs * 0.4 })
      const pb = { x: cb.x + fs * 0.5, y: cb.y + fs * 0.5, w: cb.w - fs, h: cb.h - fs * 2.4 }
      const img = x.pics[i]
      if (img) coverPict(c, img, pb, { r: fs * 0.3 })
      else thumbArt(c, pb, e, 11 + i * 4, { text: i ? '5 条/**规则**' : '', gray: i === 0, side: i ? 'right' : 'left' })
      pill(c, String.fromCharCode(65 + i), cb.x + fs * 0.3, cb.y + fs * 0.3, fs * 0.9, e.th.yellow, e, 'left')
      hdLine(c, opts[i] ?? '', cb.x + cb.w / 2, cb.y + cb.h - fs * 1, fs * 0.95, e, { align: 'center', maxW: cb.w - fs, font: e.body })
      c.restore()
      if (i === pick) {
        const kk = back(prog(e.t, 1.1, 0.35))
        if (kk > 0.01) {
          c.save()
          c.translate(cb.x + cb.w - fs * 0.6, cb.y + fs * 0.6)
          c.scale(kk, kk)
          icon(c, 'check', 0, 0, fs * 1.1, e)
          c.restore()
          scribbleRing(c, inset(cb, -fs * 0.25), e, e.th.red, prog(e.t, 1.1, 0.5), e.lw)
        }
      }
    })
}
const D26: HdPainter = (c, b, d, e, x) => {
  const fs = fsOf(b, e)
  const lab = d.title ? fs * 2 : 0
  const pb = { x: b.x, y: b.y, w: b.w, h: b.h - lab }
  hdBox(c, pb, e, { fill: '#ffffff', r: fs * 0.25 })
  const ib = inset(pb, fs * 0.4)
  const img = x.pics[0]
  const drift = 1.02 + 0.05 * clamp01(e.t / 8)
  if (img) coverPict(c, img, ib, { r: fs * 0.15, zoom: drift })
  else thumbArt(c, ib, e, 21, { text: '', r: fs * 0.15 })
  tape(c, pb.x + pb.w * 0.5, pb.y + e.S * 0.004, Math.min(pb.w * 0.4, e.S * 0.14), e.S * 0.034, -0.05, e.th.yellow)
  if (d.title) pill(c, d.title, b.x + b.w / 2, b.y + b.h - fs * 0.85, fs * 0.9, e.th.blue, e, 'center', { maxW: b.w })
}
import { ticks } from './fxHdKit'
export const HD_CARD_PAINTERS: Record<string, HdPainter> = { D01, D02, D03, D04, D05, D06, D07, D08, D09, D10, D11, D12, D13, D14, D15, D16, D17, D18, D19, D20, D21, D22, D23, D24, D25, D26 }
void marker
void rnd
void inkFill
