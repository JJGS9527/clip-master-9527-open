/**
 * 手绘讲解台的专题演示动画 X01–X25：为「缩略图怎么做」这期开发（电视首页、遥控器、遮半测试、点击路径、设备占比、新旧推荐栏、视线、A/B、
 * 好奇泡泡、三分线、五类来源、异常值、机制拆解、二维变三维、移除杂乱、主角突出、文字多版本、速查表、点赞关注、十二周、价格吊牌、播放列表、平台外灵感），
 * 别的题材也能用（字段换成自己的字）。
 */
import type { Box } from './fxCleanKit'
import {
  arrow, back, cardFrame, chars, charsW, clamp, clamp01, cols, ease, ellShape, hatch, hdBox, hdLine, hdPara, icon, inkFill, inkStroke, inset, itemAt, lerp, marker, pill, polyShape,
  prog, rnd, rows, rrShape, scribbleRing, star, tape, thumbArt, ticks, waveLine, type Ctx, type HdEnv
} from './fxHdKit'
import type { HdPainter } from './fxHdWords'
import { kv, num, rolling } from './fxHdCards'
const PI = Math.PI
const fsOf = (b: Box, e: HdEnv, k = 1): number => clamp(Math.min(b.w, b.h) * 0.085 * k, e.S * 0.028, e.S * 0.064)
const accOf = (e: HdEnv, i: number): string => e.th.acc[i % e.th.acc.length] as string
const grow = (c: Ctx, cx: number, cy: number, k: number, fn: () => void): void => {
  if (k <= 0.01) return
  c.save()
  c.translate(cx, cy)
  c.scale(k, k)
  c.translate(-cx, -cy)
  fn()
  c.restore()
}
/** 电视机外壳 → 屏幕框 */
function tvShell(c: Ctx, b: Box, e: HdEnv): Box {
  const leg = b.h * 0.07
  const tv = { x: b.x, y: b.y, w: b.w, h: b.h - leg }
  for (const k of [0.2, 0.8]) inkStroke(c, polyShape([{ x: b.x + b.w * k, y: tv.y + tv.h }, { x: b.x + b.w * (k + (k < 0.5 ? -0.03 : 0.03)), y: b.y + b.h }], false, e, e.seed + k * 7), e, e.th.ink, e.lw * 1.3)
  hdBox(c, tv, e, { fill: e.th.ink, r: e.S * 0.02 })
  return inset(tv, Math.min(tv.w, tv.h) * 0.045)
}
const X01: HdPainter = (c, b, d, e) => {
  const fs = fsOf(b, e)
  const lab = d.title ? fs * 2 : 0
  const scr = tvShell(c, { x: b.x, y: b.y, w: b.w, h: b.h - lab }, e)
  c.save()
  c.fillStyle = '#20232b'
  c.fillRect(scr.x, scr.y, scr.w, scr.h)
  const gw = scr.w / 3.2
  const gh = gw * 0.56
  for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) {
    const tb = { x: scr.x + gw * 0.1 + k * gw * 1.05, y: scr.y + scr.h * 0.12 + r * gh * 1.35, w: gw * 0.95, h: gh }
    if (tb.y > scr.y + scr.h) continue
    c.save()
    c.beginPath()
    c.rect(scr.x, scr.y, scr.w, scr.h)
    c.clip()
    thumbArt(c, tb, e, r * 3 + k + 2, { text: k === 1 && r === 0 ? '**一半**/看不到' : '', r: 4, stroke: false })
    c.restore()
  }
  // 下半被盖住：推荐格只露出上半部分
  const k = ease(prog(e.t, 0.5, 0.8))
  const cut = scr.y + scr.h * lerp(1, 0.52, k)
  const g = c.createLinearGradient(0, cut - scr.h * 0.08, 0, cut)
  g.addColorStop(0, 'rgba(32,35,43,0)')
  g.addColorStop(1, 'rgba(32,35,43,1)')
  c.fillStyle = g
  c.fillRect(scr.x, cut - scr.h * 0.08, scr.w, scr.h * 0.08)
  c.fillStyle = '#20232b'
  c.fillRect(scr.x, cut, scr.w, scr.y + scr.h - cut)
  c.restore()
  if (k > 0.9) {
    c.save()
    c.setLineDash([e.S * 0.01, e.S * 0.008])
    c.strokeStyle = e.th.red
    c.lineWidth = e.lw
    c.beginPath()
    c.moveTo(scr.x, cut)
    c.lineTo(scr.x + scr.w, cut)
    c.stroke()
    c.restore()
    hdLine(c, '▼ 按下键才看得到', scr.x + scr.w / 2, cut + (scr.y + scr.h - cut) / 2, fs, e, { align: 'center', color: '#ffffff', maxW: scr.w * 0.9 })
  }
  if (d.title) pill(c, d.title, b.x + b.w / 2, b.y + b.h - fs * 0.9, fs, e.th.yellow, e, 'center', { maxW: b.w })
}
const X02: HdPainter = (c, b, d, e) => {
  const fs = fsOf(b, e)
  const h = Math.min(b.h, b.w * 1.6)
  const w = h * 0.38
  const rb = { x: b.x + (d.title ? b.w * 0.08 : (b.w - w) / 2), y: b.y + (b.h - h) / 2, w, h }
  hdBox(c, rb, e, { fill: '#3a3d45', r: w * 0.4 })
  const cx = rb.x + w / 2
  const cy = rb.y + h * 0.36
  const r = w * 0.36
  const ring = ellShape(cx, cy, r, r, e, e.seed + 1)
  inkFill(c, ring, '#5a5e68', e)
  inkStroke(c, ring, e)
  const press = Math.max(0, Math.sin(((e.t % 1.4) / 1.4) * PI * 2))
  for (const [dx, dy, g] of [[0, -1, '▲'], [0, 1, '▼'], [-1, 0, '◀'], [1, 0, '▶']] as const) {
    const on = g === '▼'
    hdLine(c, g, cx + dx * r * 0.62, cy + dy * r * 0.62, r * (on && press > 0.3 ? 0.5 : 0.36), e, { align: 'center', color: on ? (press > 0.3 ? e.th.yellow : '#ffffff') : '#cfd2d8', font: '"Noto Sans SC",sans-serif' })
  }
  if (press > 0.3) ticks(c, cx, cy + r * 0.62, r * 0.5, PI / 2, e)
  const ok = ellShape(cx, cy, r * 0.3, r * 0.3, e, e.seed + 4)
  inkFill(c, ok, '#7c818c', e)
  for (let i = 0; i < 6; i++) {
    const bb = ellShape(rb.x + w * (0.3 + (i % 2) * 0.4), rb.y + h * (0.66 + Math.floor(i / 2) * 0.1), w * 0.1, w * 0.07, e, e.seed + i + 9)
    inkFill(c, bb, '#5a5e68', e)
  }
  if (d.title) hdPara(c, d.title, { x: rb.x + w + fs, y: b.y, w: b.x + b.w - rb.x - w - fs, h: b.h }, fs * 1.2, e, { valign: 'middle', maxLines: 4 })
}
const X03: HdPainter = (c, b, d, e) => {
  const fs = fsOf(b, e)
  const q = d.title || '还想按下键吗？'
  const tb = { x: b.x + b.w * 0.05, y: b.y, w: b.w * 0.9, h: Math.min(b.h - fs * 2.6, b.w * 0.9 * 0.56) }
  thumbArt(c, tb, e, 33, { text: d.note || '50%/**测试**', side: 'left' })
  const k = ease(prog(e.t, 0.5, 0.7))
  const cover = { x: tb.x - fs * 0.3, y: tb.y + tb.h - (tb.h / 2 + fs * 0.3) * k, w: tb.w + fs * 0.6, h: (tb.h / 2 + fs * 0.3) * k }
  if (k > 0.01) {
    hdBox(c, cover, e, { fill: '#efe6d2', r: 3, shadow: 0.6 })
    hatch(c, inset(cover, e.lw), 'rgba(120,100,70,0.18)', e, e.S * 0.02)
    tape(c, cover.x + fs, cover.y + fs * 0.2, e.S * 0.1, e.S * 0.03, -0.5, e.th.yellow)
    tape(c, cover.x + cover.w - fs, cover.y + fs * 0.2, e.S * 0.1, e.S * 0.03, 0.5, e.th.yellow)
  }
  if (k >= 1) hdLine(c, '遮住下半部分', cover.x + cover.w / 2, cover.y + cover.h / 2, fs * 1.05, e, { align: 'center', color: e.th.muted, maxW: cover.w * 0.8 })
  const kk = back(prog(e.t, 1.4, 0.35))
  grow(c, b.x + b.w / 2, b.y + b.h - fs * 1.1, kk, () => pill(c, q.replace(/([？?])$/, '**$1**'), b.x + b.w / 2, b.y + b.h - fs * 1.1, fs * 1.1, e.th.yellow, e, 'center', { maxW: b.w }))
}
const X04: HdPainter = (c, b, d, e) => {
  const steps = d.items.length ? d.items : ['数据分析', '受众群体', '设备类型']
  const inner = cardFrame(c, b, e, d.title || '去哪看电视端数据', 'win')
  const fs = fsOf(b, e)
  const wide = inner.w > inner.h * 1.2
  const cells = wide ? cols({ ...inner, h: Math.min(inner.h, fs * 3) }, steps.length, fs * 1.6) : rows(inner, steps.length, fs * 1.1)
  const per = 0.8
  cells.forEach((cb, i) => {
    const h = Math.min(cb.h, fs * 2.4)
    const bb = { x: cb.x, y: cb.y + (cb.h - h) / 2, w: cb.w, h }
    const on = e.t > 0.4 + i * per + 0.45
    hdBox(c, bb, e, { fill: on ? e.th.yellow : '#ffffff', r: fs * 0.4, shadow: on ? 0.8 : 0.4 })
    hdLine(c, steps[i] ?? '', bb.x + bb.w / 2, bb.y + bb.h / 2, fs, e, { align: 'center', maxW: bb.w * 0.9 })
    const nx = cells[i + 1]
    if (nx) {
      if (wide) arrow(c, bb.x + bb.w + fs * 0.2, bb.y + h / 2, nx.x - fs * 0.2, bb.y + h / 2, e, { k: on ? 1 : 0, bend: 0, head: fs * 0.3 })
      else arrow(c, bb.x + bb.w / 2, bb.y + bb.h + fs * 0.15, bb.x + bb.w / 2, nx.y + (nx.h - h) / 2 - fs * 0.15, e, { k: on ? 1 : 0, bend: 0, head: fs * 0.3 })
    }
  })
  // 光标依次点过去
  const i = clamp(Math.floor((e.t - 0.4) / per), 0, steps.length - 1)
  const u = clamp01((e.t - 0.4 - i * per) / (per * 0.55))
  const tgt = cells[i] as Box
  const prev = cells[Math.max(0, i - 1)] as Box
  const px = lerp(i ? prev.x + prev.w * 0.7 : inner.x + inner.w * 0.9, tgt.x + tgt.w * 0.7, ease(u))
  const py = lerp(i ? prev.y + prev.h * 0.75 : inner.y + inner.h, tgt.y + tgt.h * 0.75, ease(u))
  const click = u >= 1 && e.t - 0.4 - i * per < per * 0.75
  if (click) scribbleRing(c, { x: px - fs * 0.7, y: py - fs * 0.7, w: fs * 1.4, h: fs * 1.4 }, e, e.th.red, 1, e.lw * 0.7)
  icon(c, 'cursor', px + fs * 0.3, py + fs * 0.45, fs * (click ? 0.62 : 0.7), e)
}
const X05: HdPainter = (c, b, d, e) => {
  const data = (d.items.length ? d.items : ['电视=12%', '手机=61%', '电脑=21%', '平板=6%']).map(kv)
  const inner = cardFrame(c, b, e, d.title || '设备类型', 'win')
  const fs = fsOf(b, e)
  const lw = fs * 3.4
  const track = { x: inner.x + lw, w: inner.w - lw - fs * 3 }
  const line = num(d.value || '10')
  const ico = ['tv', 'phone', 'laptop', 'phone']
  rows({ ...inner, h: inner.h - fs * 1.2 }, data.length, fs * 0.4).forEach((r, i) => {
    const row = data[i]
    const v = Number.isFinite(row?.n) ? (row?.n as number) : 0
    const cy = r.y + r.h / 2
    const bh = Math.min(r.h * 0.62, fs * 1.4)
    icon(c, ico[i % 4] as string, r.x + fs * 0.6, cy, fs * 0.55, e, accOf(e, i))
    hdLine(c, row?.k ?? '', r.x + fs * 1.5, cy, fs * 0.9, e, { maxW: lw - fs * 1.6, font: e.body })
    const k = ease(prog(e.t, itemAt(i, 0.3, 0.25), 0.6))
    const bb = { x: track.x, y: cy - bh / 2, w: Math.max(3, (track.w * v * k) / 100), h: bh }
    const sh = hdBox(c, bb, e, { fill: i === 0 ? e.th.red : accOf(e, i + 1), r: bh * 0.2, shadow: 0.4 })
    c.save()
    c.clip(sh.p)
    hatch(c, bb, 'rgba(0,0,0,0.2)', e)
    c.restore()
    hdLine(c, rolling(row?.v ?? '', k), bb.x + bb.w + fs * 0.3, cy, fs, e, { maxW: fs * 3 })
  })
  if (Number.isFinite(line)) {
    const lx = track.x + (track.w * line) / 100
    const k = prog(e.t, 1.5, 0.4)
    c.save()
    c.globalAlpha *= k
    c.setLineDash([e.S * 0.008, e.S * 0.006])
    c.strokeStyle = e.th.red
    c.lineWidth = e.lw * 0.8
    c.beginPath()
    c.moveTo(lx, inner.y)
    c.lineTo(lx, inner.y + inner.h - fs * 1.2)
    c.stroke()
    c.restore()
    hdLine(c, `${line}% 线`, lx, inner.y + inner.h - fs * 0.5, fs * 0.8, e, { align: 'center', color: e.th.red, alpha: k })
  }
}
const X06: HdPainter = (c, b, d, e) => {
  const names = d.items.length ? d.items : ['电视', '手机', '电脑']
  const fs = fsOf(b, e, 1.05)
  const order = [1, 0, 2]
  const hs = [0.62, 0.45, 0.3]
  const base = b.y + b.h - fs * 0.2
  cols({ x: b.x, y: b.y, w: b.w, h: b.h }, 3, fs * 0.3).forEach((cb, slot) => {
    const rank = order[slot] as number
    const k = ease(prog(e.t, 0.2 + (2 - rank) * 0.3, 0.5))
    const h = (cb.h * 0.55) * (hs[rank] as number) / 0.62 * k
    const bb = { x: cb.x, y: base - h, w: cb.w, h: Math.max(2, h) }
    hdBox(c, bb, e, { fill: rank === 0 ? e.th.yellow : rank === 1 ? e.th.blue : e.th.soft, r: 3 })
    hdLine(c, String(rank + 1), bb.x + bb.w / 2, bb.y + Math.min(bb.h / 2, fs * 1.4), fs * 1.6, e, { align: 'center', alpha: k })
    const kk = back(prog(e.t, 0.6 + (2 - rank) * 0.3, 0.35))
    const ir = Math.min(cb.w * 0.24, cb.h * 0.095, fs * 1.6)
    grow(c, bb.x + bb.w / 2, bb.y - ir * 1.3, kk, () => {
      icon(c, rank === 0 ? 'tv' : rank === 1 ? 'phone' : 'laptop', bb.x + bb.w / 2, bb.y - ir * 1.3, ir, e, accOf(e, rank))
      hdLine(c, names[rank] ?? '', bb.x + bb.w / 2, bb.y - ir * 2.8, fs * 0.9, e, { align: 'center', maxW: cb.w })
    })
    if (rank === 0) grow(c, bb.x + bb.w / 2, bb.y - ir * 3.9, back(prog(e.t, 1.5, 0.35)), () => icon(c, 'crown', bb.x + bb.w / 2, bb.y - ir * 3.9, ir * 0.6, e))
  })
  if (d.title) hdLine(c, d.title, b.x, b.y + fs * 0.7, fs, e, { maxW: b.w * 0.6 })
}
/** 推荐栏的一条（缩略图 + 标题条），titleK = 标题字号倍数 */
function feedRow(c: Ctx, b: Box, e: HdEnv, seed: number, thumbFrac: number, titleK: number, text: string): void {
  const tw = b.w * thumbFrac
  const th = Math.min(b.h, tw * 0.56)
  thumbArt(c, { x: b.x, y: b.y, w: tw, h: th }, e, seed, { text, r: 3, stroke: false })
  const tx = b.x + tw + b.w * 0.04
  const lh = Math.max(2, th * 0.16 * titleK)
  c.save()
  c.fillStyle = e.th.ink
  for (let i = 0; i < 2; i++) c.fillRect(tx, b.y + th * 0.12 + i * lh * 1.7, (b.x + b.w - tx) * (i ? 0.6 : 0.95), lh)
  c.fillStyle = e.th.muted
  c.fillRect(tx, b.y + th * 0.12 + lh * 3.6, (b.x + b.w - tx) * 0.4, Math.max(2, lh * 0.5))
  c.restore()
}
const X07: HdPainter = (c, b, d, e) => {
  const [lt, rt] = (d.note || '旧版/新版').split('/')
  const fs = fsOf(b, e)
  const k = ease(prog(e.t, 0.8, 1.4))
  cols(b, 2, fs * 1.2).forEach((cb, s) => {
    const inner = cardFrame(c, cb, e, (s ? rt : lt) ?? '', 'win', s ? '#ffffff' : e.th.soft)
    const n = s ? 2 : 4
    rows(inner, n, fs * 0.4).forEach((r, i) => {
      const thumb = s ? lerp(0.42, 0.62, k) : 0.42
      const title = s ? lerp(1, 0.45, k) : 1
      feedRow(c, r, e, 40 + i + s * 7, thumb, title, s && i === 0 ? '大图/**更大**' : '')
    })
  })
  if (k > 0.05) {
    const right = cols(b, 2, fs * 1.2)[1] as Box
    pill(c, '标题变小', right.x + right.w - fs * 0.2, right.y + right.h - fs * 0.9, fs * 0.85, e.th.red, e, 'right', { color: '#ffffff' })
  }
}
const X08: HdPainter = (c, b, d, e) => {
  const fs = fsOf(b, e)
  const wide = b.w > b.h * 1.2
  const eye = wide ? { x: b.x + fs * 2, y: b.y + b.h / 2 } : { x: b.x + b.w / 2, y: b.y + fs * 1.6 }
  icon(c, 'eye', eye.x, eye.y, fs * 1.3, e)
  const area = wide ? { x: b.x + fs * 4.6, y: b.y, w: b.w - fs * 4.6, h: b.h } : { x: b.x, y: b.y + fs * 3.4, w: b.w, h: b.h - fs * 3.4 }
  const tb = { x: area.x + area.w * 0.05, y: area.y + area.h * 0.04, w: area.w * 0.9, h: Math.min(area.h * 0.68, area.w * 0.9 * 0.56) }
  thumbArt(c, tb, e, 51, { text: d.title || '先看/**这里**' })
  const ty = tb.y + tb.h + fs * 0.9
  c.save()
  c.fillStyle = e.th.muted
  c.globalAlpha *= 0.6
  c.fillRect(tb.x, ty - fs * 0.25, tb.w * 0.7, fs * 0.5)
  c.fillRect(tb.x, ty + fs * 0.55, tb.w * 0.45, fs * 0.4)
  c.restore()
  hdLine(c, d.note || '标题：没人看', tb.x + tb.w * 0.72 + fs * 0.4, ty, fs * 0.8, e, { maxW: tb.w * 0.3, color: e.th.muted, font: e.body })
  const k = prog(e.t, 0.3, 0.8)
  const end = { x: tb.x + tb.w * 0.45, y: tb.y + tb.h * 0.45 }
  c.save()
  c.setLineDash([e.S * 0.01, e.S * 0.008])
  c.lineDashOffset = -e.time * e.S * 0.05
  c.strokeStyle = e.th.red
  c.lineWidth = e.lw
  c.beginPath()
  c.moveTo(eye.x + (wide ? fs * 1.4 : 0), eye.y + (wide ? 0 : fs * 1))
  c.lineTo(lerp(eye.x, end.x, k), lerp(eye.y, end.y, k))
  c.stroke()
  c.restore()
  if (k >= 1) {
    c.save()
    const g = c.createRadialGradient(end.x, end.y, 0, end.x, end.y, tb.h * 0.5)
    g.addColorStop(0, 'rgba(255,80,40,0.45)')
    g.addColorStop(1, 'rgba(255,80,40,0)')
    c.fillStyle = g
    c.fillRect(tb.x, tb.y, tb.w, tb.h)
    c.restore()
  }
}
const X09: HdPainter = (c, b, d, e) => {
  const fs = fsOf(b, e)
  const q = d.title || '不看标题，哪张更吸睛？'
  hdLine(c, q.replace(/([？?])$/, '**$1**'), b.x + b.w / 2, b.y + fs * 0.8, fs * 1.2, e, { align: 'center', maxW: b.w })
  const area = { x: b.x, y: b.y + fs * 2, w: b.w, h: b.h - fs * 2 }
  const wide = area.w > area.h * 1.1
  const pick = (d.value || 'B').toUpperCase() === 'A' ? 0 : 1
    ; (wide ? cols(area, 2, fs * 1.2) : rows(area, 2, fs * 0.9)).forEach((cb, i) => {
      const th = fitBox(cb, 16 / 9)
      const k = back(prog(e.t, itemAt(i, 0.3, 0.35), 0.35))
      grow(c, th.x + th.w / 2, th.y + th.h / 2, k, () => {
        thumbArt(c, th, e, 60 + i * 9, { text: i ? (d.items[1] || '5 条/**规则**') : (d.items[0] || ''), gray: false, side: i ? 'right' : 'left', mood: i ? 'shock' : 'plain' })
        pill(c, String.fromCharCode(65 + i), th.x - fs * 0.2, th.y + fs * 0.2, fs * 0.9, e.th.yellow, e, 'left')
      })
      if (i === pick) {
        const kk = prog(e.t, 1.3, 0.5)
        scribbleRing(c, inset(th, -fs * 0.4), e, e.th.red, kk, e.lw * 1.2)
        if (kk >= 1) grow(c, th.x + th.w - fs * 0.4, th.y + th.h - fs * 0.4, back(prog(e.t, 1.8, 0.3)), () => icon(c, 'check', th.x + th.w - fs * 0.4, th.y + th.h - fs * 0.4, fs * 1.1, e))
      }
    })
}
/** 框里放一个固定宽高比的最大框（居中） */
function fitBox(b: Box, ar: number): Box {
  let w = b.w
  let h = w / ar
  if (h > b.h) {
    h = b.h
    w = h * ar
  }
  return { x: b.x + (b.w - w) / 2, y: b.y + (b.h - h) / 2, w, h }
}
const X10: HdPainter = (c, b, d, e) => {
  const qs = d.items.length ? d.items : ['五条规则是什么？', '最后穿成什么样？']
  const fs = fsOf(b, e)
  const wide = b.w > b.h * 1.2
  const tb = wide ? fitBox({ x: b.x, y: b.y + b.h * 0.1, w: b.w * 0.5, h: b.h * 0.8 }, 16 / 9) : fitBox({ x: b.x + b.w * 0.1, y: b.y + b.h * 0.42, w: b.w * 0.8, h: b.h * 0.58 }, 16 / 9)
  thumbArt(c, tb, e, 71, { text: d.title || '5 条/**永不过时**', side: 'right', mood: 'smile' })
  const area = wide ? { x: b.x + b.w * 0.54, y: b.y, w: b.w * 0.46, h: b.h } : { x: b.x, y: b.y, w: b.w, h: b.h * 0.38 }
  rows(area, qs.length, fs * 0.5).forEach((r, i) => {
    const k = back(prog(e.t, itemAt(i, 0.5, 0.5), 0.35))
    const w = Math.min(r.w, charsW(c, chars(qs[i] ?? ''), fs, e.font) + fs * 1.8)
    const h = Math.min(r.h, fs * 2.2)
    const bb = { x: r.x + (i % 2 ? r.w - w : 0), y: r.y + (r.h - h) / 2, w, h }
    grow(c, bb.x + bb.w / 2, bb.y + bb.h, k, () => {
      hdBox(c, bb, e, { fill: '#ffffff', r: h / 2, shadow: 0.5 })
      icon(c, 'question', bb.x + h * 0.5, bb.y + h / 2, h * 0.3, e, e.th.yellow)
      hdLine(c, qs[i] ?? '', bb.x + h * 0.95, bb.y + h / 2, fs, e, { maxW: bb.w - h * 1.1 })
    })
  })
}
const X11: HdPainter = (c, b, d, e) => {
  const [a, z] = d.items.length >= 2 ? d.items : ['问题', '情绪']
  const fs = fsOf(b, e, 1.1)
  const r = Math.min(b.w * 0.27, b.h * 0.4)
  const cx = b.x + b.w / 2
  const cy = b.y + b.h * 0.46
  const k = ease(prog(e.t, 0.2, 0.9))
    ;[[-1, e.th.blue, a, 'question'], [1, e.th.red, z, 'heart']].forEach(([s, col, t, ic], i) => {
      const x = cx + (s as number) * lerp(r * 1.3, r * 0.6, k)
      c.save()
      c.globalAlpha *= 0.5
      inkFill(c, ellShape(x, cy, r, r, e, e.seed + i), col as string, e)
      c.restore()
      inkStroke(c, ellShape(x, cy, r, r, e, e.seed + i), e)
      icon(c, ic as string, x + (s as number) * r * 0.4, cy - r * 0.25, r * 0.18, e, col as string)
      hdLine(c, (t as string) ?? '', x + (s as number) * r * 0.4, cy + r * 0.2, fs, e, { align: 'center', maxW: r * 0.9 })
    })
  const kk = back(prog(e.t, 1.2, 0.4))
  star(c, cx, cy, r * 0.22, e.th.yellow, e, kk)
  if (kk > 0.5) pill(c, d.title || '最好两者兼有', cx, b.y + b.h - fs * 0.9, fs * 0.9, e.th.yellow, e, 'center', { maxW: b.w })
}
const X12: HdPainter = (c, b, d, e) => {
  const fs = fsOf(b, e)
  const tb = fitBox({ x: b.x, y: b.y, w: b.w, h: b.h - (d.title ? fs * 2.2 : 0) }, 16 / 9)
  thumbArt(c, tb, e, 81, { side: 'right' })
  c.save()
  c.setLineDash([e.S * 0.008, e.S * 0.007])
  c.strokeStyle = 'rgba(255,255,255,0.85)'
  c.lineWidth = Math.max(1, e.lw * 0.5)
  c.beginPath()
  for (const k of [1 / 3, 2 / 3]) {
    c.moveTo(tb.x, tb.y + tb.h * k), c.lineTo(tb.x + tb.w, tb.y + tb.h * k)
    c.moveTo(tb.x + tb.w * k, tb.y), c.lineTo(tb.x + tb.w * k, tb.y + tb.h)
  }
  c.stroke()
  c.restore()
  const k = ease(prog(e.t, 0.6, 0.8))
  const y = lerp(tb.y + tb.h * 0.82, tb.y + tb.h * 0.2, k)
  const txt = d.note || '文字放这儿'
  c.save()
  c.font = `900 ${tb.h * 0.13}px "Douyin Sans","KB Douyin","Noto Sans SC",sans-serif`
  c.textBaseline = 'middle'
  c.lineWidth = tb.h * 0.025
  c.strokeStyle = '#1e1d1b'
  c.strokeText(txt, tb.x + tb.w * 0.06, y)
  c.fillStyle = '#ffe14d'
  c.fillText(txt, tb.x + tb.w * 0.06, y)
  c.restore()
  if (k >= 1) {
    marker(c, { x: tb.x, y: tb.y, w: tb.w, h: tb.h / 3 }, e.th.green, prog(e.t, 1.4, 0.4), 0.25)
    hdLine(c, '上 1/3', tb.x + tb.w - fs * 0.4, tb.y + tb.h / 6, fs, e, { align: 'right', color: '#ffffff' })
  }
  if (d.title) hdLine(c, d.title, b.x + b.w / 2, b.y + b.h - fs * 0.9, fs, e, { align: 'center', maxW: b.w })
}
const X13: HdPainter = (c, b, d, e) => {
  const src = d.items.length ? d.items : ['内部异常值', '外部异常值', '模型频道', '收藏', '平台外']
  const fs = fsOf(b, e, 0.9)
  const n = src.length
  const wide = b.w > b.h * 1.1
  const per = wide ? n : Math.min(3, n)
  const nr = Math.ceil(n / per)
  rows(b, nr, fs * 0.8).forEach((r, ri) => cols(r, per, fs * 0.6).forEach((cb, j) => {
    const i = ri * per + j
    if (!src[i]) return
    const k = back(prog(e.t, itemAt(i, 0.2, 0.3), 0.35))
    const s = Math.min(cb.w, cb.h * 0.9)
    const fb = { x: cb.x + (cb.w - s) / 2, y: cb.y + (cb.h - s * 0.85) / 2, w: s, h: s * 0.72 }
    grow(c, fb.x + fb.w / 2, fb.y + fb.h, k, () => {
      const pts = [{ x: fb.x, y: fb.y }, { x: fb.x + fb.w * 0.38, y: fb.y }, { x: fb.x + fb.w * 0.46, y: fb.y + fb.h * 0.14 }, { x: fb.x + fb.w, y: fb.y + fb.h * 0.14 }, { x: fb.x + fb.w, y: fb.y + fb.h }, { x: fb.x, y: fb.y + fb.h }]
      const sh = polyShape(pts, true, e, e.seed + i, 0.4)
      c.save()
      c.translate(e.sh * 0.5, e.sh * 0.5)
      inkFill(c, sh, e.th.ink, e)
      c.restore()
      inkFill(c, sh, accOf(e, i), e)
      inkStroke(c, sh, e)
      hdLine(c, String(i + 1), fb.x + fb.w / 2, fb.y + fb.h * 0.55, fb.h * 0.42, e, { align: 'center' })
      hdLine(c, src[i] ?? '', fb.x + fb.w / 2, fb.y + fb.h + fs * 0.8, fs, e, { align: 'center', maxW: cb.w })
    })
  }))
}
const X14: HdPainter = (c, b, d, e) => {
  const inner = cardFrame(c, b, e, d.title || '远超平均的视频', 'plain')
  const fs = fsOf(b, e, 0.8)
  const plot = { x: inner.x + fs * 0.4, y: inner.y, w: inner.w - fs * 0.8, h: inner.h - fs * 0.6 }
  inkStroke(c, polyShape([{ x: plot.x, y: plot.y }, { x: plot.x, y: plot.y + plot.h }, { x: plot.x + plot.w, y: plot.y + plot.h }], false, e, e.seed, 0.3), e, e.th.ink, e.lw * 0.8)
  const avg = plot.y + plot.h * 0.62
  const n = 22
  const outl = [6, 15]
  for (let i = 0; i < n; i++) {
    const k = prog(e.t, 0.2 + i * 0.03, 0.2)
    if (k <= 0) continue
    const big = outl.includes(i)
    const x = plot.x + (plot.w * (i + 0.5)) / n
    const y = big ? plot.y + plot.h * (0.1 + rnd(i) * 0.08) : avg + (rnd(i * 3) - 0.5) * plot.h * 0.28
    const r = fs * (big ? 0.32 : 0.2) * k
    const sh = ellShape(x, y, r, r, e, e.seed + i)
    inkFill(c, sh, big ? e.th.red : e.th.blue, e)
    inkStroke(c, sh, e, e.th.ink, e.lw * 0.5)
    if (big && e.t > 1.3) scribbleRing(c, { x: x - fs * 0.9, y: y - fs * 0.9, w: fs * 1.8, h: fs * 1.8 }, e, e.th.red, prog(e.t, 1.3, 0.4), e.lw * 0.8)
  }
  const k = prog(e.t, 0.9, 0.4)
  c.save()
  c.setLineDash([e.S * 0.01, e.S * 0.007])
  c.strokeStyle = e.th.ink
  c.lineWidth = e.lw * 0.6
  c.beginPath()
  c.moveTo(plot.x, avg)
  c.lineTo(plot.x + plot.w * k, avg)
  c.stroke()
  c.restore()
  hdLine(c, d.note || '频道平均', plot.x + plot.w, avg + fs * 0.8, fs * 0.85, e, { align: 'right', alpha: k, font: e.body })
}
const X15: HdPainter = (c, b, d, e) => {
  const st = d.items.length ? d.items : ['参考', '疑问 / 情绪', '背后的机制', '用到我的视频']
  const fs = fsOf(b, e, 0.9)
  const wide = b.w > b.h * 1.2
  const cells = wide ? cols(b, st.length, fs * 1.8) : rows(b, st.length, fs * 1.2)
  const ic = ['film', 'question', 'bulb', 'star']
  cells.forEach((cb, i) => {
    const k = back(prog(e.t, itemAt(i, 0.2, 0.4), 0.35))
    const s = wide ? Math.min(cb.w, cb.h) : cb.h
    const bb = wide ? { x: cb.x, y: cb.y + (cb.h - s) / 2, w: cb.w, h: s } : cb
    grow(c, bb.x + bb.w / 2, bb.y + bb.h / 2, k, () => {
      hdBox(c, bb, e, { fill: i === st.length - 1 ? e.th.yellow : '#ffffff', r: fs * 0.5 })
      const ir = Math.min(bb.h * 0.2, fs * 1.1)
      icon(c, ic[i % 4] as string, wide ? bb.x + bb.w / 2 : bb.x + ir * 1.8, wide ? bb.y + bb.h * 0.36 : bb.y + bb.h / 2, ir, e, accOf(e, i))
      const tb = wide ? { x: bb.x + fs * 0.3, y: bb.y + bb.h * 0.58, w: bb.w - fs * 0.6, h: bb.h * 0.36 } : { x: bb.x + ir * 3.4, y: bb.y, w: bb.w - ir * 3.8, h: bb.h }
      hdPara(c, st[i] ?? '', tb, fs, e, { align: wide ? 'center' : 'left', valign: 'middle', maxLines: 2 })
    })
    const nx = cells[i + 1]
    if (!nx) return
    const k2 = prog(e.t, itemAt(i, 0.45, 0.4), 0.3)
    if (wide) arrow(c, cb.x + cb.w + fs * 0.2, cb.y + cb.h / 2, nx.x - fs * 0.2, cb.y + cb.h / 2, e, { k: k2, bend: 0.2, head: fs * 0.3 })
    else arrow(c, cb.x + cb.w / 2, cb.y + cb.h + fs * 0.1, cb.x + cb.w / 2, nx.y - fs * 0.1, e, { k: k2, bend: 0, head: fs * 0.3 })
  })
}
const X16: HdPainter = (c, b, d, e) => {
  const fs = fsOf(b, e)
  const s = Math.min(b.w * 0.42, b.h * 0.62)
  const cx = b.x + b.w / 2
  const cy = b.y + b.h * 0.46
  const k = ease(prog(e.t, 0.6, 1))
  const dep = s * 0.34 * k
  const fr = { x: cx - s / 2 - dep * 0.3, y: cy - s / 2 + dep * 0.3, w: s, h: s }
  if (k > 0.02) {
    const top = polyShape([{ x: fr.x, y: fr.y }, { x: fr.x + dep, y: fr.y - dep }, { x: fr.x + s + dep, y: fr.y - dep }, { x: fr.x + s, y: fr.y }], true, e, e.seed + 1, 0.3)
    const side = polyShape([{ x: fr.x + s, y: fr.y }, { x: fr.x + s + dep, y: fr.y - dep }, { x: fr.x + s + dep, y: fr.y + s - dep }, { x: fr.x + s, y: fr.y + s }], true, e, e.seed + 2, 0.3)
    inkFill(c, top, '#fff3c4', e)
    inkStroke(c, top, e)
    inkFill(c, side, '#d9a93a', e)
    inkStroke(c, side, e)
  }
  thumbArt(c, fr, e, 91, { text: d.note || '3D', r: 2, side: 'left' })
  hdLine(c, k < 0.5 ? '二维' : '三维', cx, b.y + b.h - fs * 0.9, fs * 1.1, e, { align: 'center', color: k < 0.5 ? e.th.ink : e.th.red })
  if (d.title) hdLine(c, d.title, b.x, b.y + fs * 0.7, fs, e, { maxW: b.w * 0.5 })
}
const X17: HdPainter = (c, b, d, e, x) => {
  const fs = fsOf(b, e)
  const tb = fitBox({ x: b.x, y: b.y, w: b.w, h: b.h - fs * 2 }, 16 / 9)
  const pic = x.pics[0]
  const sh = rrShape(tb, fs * 0.4, e, e.seed + 1)
  if (pic) {
    c.save()
    c.clip(sh.p)
    const iw = pic.iw
    const ih = pic.ih
    const s = Math.max(tb.w / iw, tb.h / ih)
    c.drawImage(pic.img, tb.x + (tb.w - iw * s) / 2, tb.y + (tb.h - ih * s) / 2, iw * s, ih * s)
    c.restore()
    inkStroke(c, sh, e)
  } else thumbArt(c, tb, e, 101, { bg: '#5fb3e6', side: 'right', text: d.title || '' })
  // 杂线（栏杆）被橡皮从左往右擦掉
  const k = ease(prog(e.t, 0.6, 1.2))
  const ex = tb.x + tb.w * k
  c.save()
  c.clip(sh.p)
  c.beginPath()
  c.rect(ex, tb.y, tb.x + tb.w - ex, tb.h)
  c.clip()
  c.strokeStyle = 'rgba(245,245,245,0.9)'
  c.lineWidth = e.S * 0.007
  for (let i = 0; i < 12; i++) {
    const xx = tb.x + (tb.w * (i + 0.5)) / 12
    c.beginPath()
    c.moveTo(xx, tb.y + tb.h * 0.35)
    c.lineTo(xx, tb.y + tb.h)
    c.stroke()
  }
  c.beginPath()
  c.moveTo(tb.x, tb.y + tb.h * 0.38)
  c.lineTo(tb.x + tb.w, tb.y + tb.h * 0.38)
  c.stroke()
  c.restore()
  if (k > 0 && k < 1) icon(c, 'eraser', ex, tb.y + tb.h * 0.6, fs * 1.2, e, e.th.purple)
  pill(c, k < 1 ? '杂乱' : '干净了', b.x + b.w / 2, b.y + b.h - fs * 0.85, fs * 0.9, k < 1 ? e.th.soft : e.th.green, e, 'center')
}
const X18: HdPainter = (c, b, d, e) => {
  const fs = fsOf(b, e)
  const area = { x: b.x, y: b.y, w: b.w, h: b.h - fs * 0.4 }
  const n = 7
  const hero = 3
  const k = ease(prog(e.t, 0.7, 0.6))
  const cs = cols(area, n, fs * 0.15)
  cs.forEach((cb, i) => {
    const s = Math.min(cb.w * 0.9, cb.h * 0.4)
    const cx = cb.x + cb.w / 2
    const base = area.y + area.h - fs * 0.2 - (i % 2) * s * 0.25
    const on = i === hero
    const col = on ? (k > 0.5 ? e.th.red : '#a9a39a') : '#a9a39a'
    const head = ellShape(cx, base - s * 1.35, s * 0.32, s * 0.32, e, e.seed + i)
    const body = polyShape([{ x: cx - s * 0.42, y: base }, { x: cx - s * 0.3, y: base - s * 0.95 }, { x: cx + s * 0.3, y: base - s * 0.95 }, { x: cx + s * 0.42, y: base }], true, e, e.seed + i + 9, 0.3)
    c.save()
    if (on) {
      c.translate(cx, base)
      c.scale(1 + k * 0.18, 1 + k * 0.18)
      c.translate(-cx, -base)
    }
    inkFill(c, body, col, e)
    inkStroke(c, body, e, e.th.ink, e.lw * 0.7)
    inkFill(c, head, on && k > 0.5 ? '#f2c9a5' : '#c9c3ba', e)
    inkStroke(c, head, e, e.th.ink, e.lw * 0.7)
    c.restore()
    if (on && k >= 1) {
      const ty = base - s * 2.2
      arrow(c, cx + s * 1.2, ty - fs * 1.2, cx + s * 0.4, base - s * 1.6, e, { k: prog(e.t, 1.3, 0.3), bend: 0.2, head: fs * 0.3 })
      pill(c, d.title || '主角', cx + s * 1.1, ty - fs * 1.6, fs * 0.9, e.th.yellow, e, 'left', { maxW: area.x + area.w - cx - s })
    }
  })
}
const X19: HdPainter = (c, b, d, e) => {
  const vs = d.items.length ? d.items : ['你做错了', '别再这样做', '90% 的人不知道']
  const fs = fsOf(b, e)
  const wide = b.w > b.h * 1.25
  const tb = wide ? fitBox({ x: b.x, y: b.y, w: b.w * 0.62, h: b.h }, 16 / 9) : fitBox({ x: b.x, y: b.y, w: b.w, h: b.h * 0.62 }, 16 / 9)
  thumbArt(c, tb, e, 111, { side: 'right', mood: 'shock' })
  const per = 1.2
  const i = Math.floor(Math.max(0, e.t - 0.3) / per) % vs.length
  const u = ((Math.max(0, e.t - 0.3)) % per) / per
  const flip = u < 0.15 ? u / 0.15 : 1
  c.save()
  c.translate(tb.x + tb.w * 0.28, tb.y + tb.h * 0.5)
  c.scale(1, flip)
  const txt = vs[i] ?? ''
  const size = Math.min(tb.h * 0.16, (tb.w * 0.5) / Math.max(3, txt.length) * 1.4)
  c.font = `900 ${size}px "Douyin Sans","KB Douyin","Noto Sans SC",sans-serif`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineWidth = size * 0.18
  c.strokeStyle = '#1e1d1b'
  c.strokeText(txt, 0, 0)
  c.fillStyle = '#ffe14d'
  c.fillText(txt, 0, 0)
  c.restore()
  const side = wide ? { x: tb.x + tb.w + fs, y: b.y, w: b.x + b.w - tb.x - tb.w - fs, h: b.h } : { x: b.x, y: tb.y + tb.h + fs * 0.6, w: b.w, h: b.y + b.h - tb.y - tb.h - fs * 0.6 }
  const rs = rows(side, vs.length + 1, fs * 0.3)
  vs.forEach((v, j) => pill(c, String.fromCharCode(65 + j) + '  ' + v, (rs[j] as Box).x, (rs[j] as Box).y + (rs[j] as Box).h / 2, fs * 0.85, j === i ? e.th.yellow : '#ffffff', e, 'left', { maxW: side.w }))
  const last = rs[vs.length] as Box
  icon(c, 'clock', last.x + fs * 0.6, last.y + last.h / 2, fs * 0.55, e)
  hdLine(c, d.note || '多花 5 分钟', last.x + fs * 1.5, last.y + last.h / 2, fs * 0.9, e, { maxW: last.w - fs * 1.6, color: e.th.red })
}
const X20: HdPainter = (c, b, d, e) => {
  const tips = d.items.length ? d.items : ['适配电视端', '唤起问题和情绪', '多用参考', '减少杂乱', '主角一目了然', '多想几版文字']
  const inner = cardFrame(c, b, e, d.title || '缩略图速查表', 'win', '#fffdf2')
  const fs = fsOf(b, e)
  const twoCol = inner.w > inner.h * 1.3 && tips.length > 3
  const half = twoCol ? Math.ceil(tips.length / 2) : tips.length
  const colsB = twoCol ? cols(inner, 2, fs) : [inner]
  tips.forEach((t, i) => {
    const cb = colsB[i < half ? 0 : 1] as Box
    const r = rows(cb, half, fs * 0.3)[i < half ? i : i - half] as Box
    const s = Math.min(r.h * 0.7, fs * 1.3)
    const k = prog(e.t, itemAt(i, 0.3, 0.3), 0.25)
    hdBox(c, { x: r.x, y: r.y + (r.h - s) / 2, w: s, h: s }, e, { fill: '#ffffff', r: s * 0.2, shadow: 0.3, lw: e.lw * 0.7 })
    if (k > 0) inkStroke(c, polyShape([{ x: r.x + s * 0.15, y: r.y + r.h / 2 }, { x: r.x + s * 0.42, y: r.y + (r.h + s) / 2 - s * 0.18 }, { x: r.x + s * 1.05, y: r.y + (r.h - s) / 2 - s * 0.1 }].slice(0, k < 0.5 ? 2 : 3), false, e, e.seed + i, 0.2), e, e.th.red, e.lw * 1.3)
    hdLine(c, t, r.x + s * 1.5, r.y + r.h / 2, fs, e, { maxW: r.w - s * 1.6, font: e.body })
  })
  const kk = prog(e.t, itemAt(tips.length, 0.4, 0.3), 0.25)
  if (kk > 0) {
    const sx = inner.x + inner.w - fs * 2.6
    const sy = inner.y + inner.h - fs * 2.2
    c.save()
    c.translate(sx, sy)
    c.rotate(-0.25)
    c.scale(1 + (1 - kk) * 0.8, 1 + (1 - kk) * 0.8)
    c.globalAlpha *= kk * 0.9
    inkStroke(c, ellShape(0, 0, fs * 2.2, fs * 1.3, e, e.seed + 3), e, e.th.red, e.lw * 1.2)
    hdLine(c, d.tag || '速查', 0, 0, fs * 1.1, e, { align: 'center', color: e.th.red })
    c.restore()
  }
}
const X21: HdPainter = (c, b, d, e) => {
  const fs = fsOf(b, e, 1.2)
  const labels = d.items.length >= 2 ? d.items : ['点赞', '关注']
  const cs = cols(b, 2, fs)
  cs.forEach((cb, i) => {
    const h = Math.min(cb.h * 0.6, fs * 3)
    const bb = { x: cb.x, y: cb.y + (cb.h - h) / 2, w: cb.w, h }
    const on = e.t > 0.9 + i * 0.9
    const k = on ? back(prog(e.t, 0.9 + i * 0.9, 0.3)) : 1
    c.save()
    c.translate(bb.x + bb.w / 2, bb.y + bb.h / 2)
    c.scale(on ? 0.92 + 0.08 * k : 1, on ? 0.92 + 0.08 * k : 1)
    c.translate(-(bb.x + bb.w / 2), -(bb.y + bb.h / 2))
    hdBox(c, bb, e, { fill: on ? (i ? e.th.red : e.th.yellow) : '#ffffff', r: h / 2 })
    icon(c, i ? 'bell' : 'thumb', bb.x + h * 0.6, bb.y + h / 2, h * 0.28, e, on ? '#ffffff' : e.th.soft)
    hdLine(c, labels[i] ?? '', bb.x + h * 1.1, bb.y + h / 2, fs, e, { maxW: bb.w - h * 1.3, color: on && i ? '#ffffff' : e.th.ink })
    c.restore()
    if (on && e.t < 1.5 + i * 0.9) ticks(c, bb.x + bb.w * 0.5, bb.y + bb.h / 2, h * 0.75, -PI / 2, e, 5)
  })
  const i = e.t < 0.9 ? 0 : e.t < 1.8 ? 1 : 2
  const t0 = i === 0 ? 0 : i === 1 ? 0.9 : 1.8
  const from = cs[Math.max(0, i - 1)] as Box
  const to = cs[Math.min(1, i)] as Box
  const u = ease(clamp01((e.t - t0) / 0.7))
  const px = lerp(i ? from.x + from.w * 0.5 : b.x + b.w * 0.5, to.x + to.w * 0.55, i > 1 ? 1 : u)
  const py = lerp(b.y + b.h * 0.95, to.y + to.h * 0.55, i > 1 ? 1 : u)
  icon(c, 'cursor', px + fs * 0.3, py + fs * 0.4, fs * 0.6, e)
}
const X22: HdPainter = (c, b, d, e) => {
  const weeks = clamp(Math.round(num(d.value || '12')), 1, 24)
  const inner = cardFrame(c, b, e, d.title || '12 周加速计划', 'win')
  const fs = fsOf(b, e, 0.8)
  const cc = inner.w > inner.h * 1.4 ? 6 : 4
  const rr = Math.ceil(weeks / cc)
  const k = prog(e.t, 0.3, 1.8)
  const done = Math.floor(weeks * k)
  rows(inner, rr, fs * 0.4).forEach((r, ri) => cols(r, cc, fs * 0.4).forEach((cb, j) => {
    const i = ri * cc + j
    if (i >= weeks) return
    const on = i < done
    hdBox(c, cb, e, { fill: on ? accOf(e, i) : '#ffffff', r: fs * 0.3, shadow: on ? 0.5 : 0.2, lw: e.lw * 0.7 })
    hdLine(c, `第${i + 1}周`, cb.x + cb.w / 2, cb.y + cb.h * 0.35, Math.min(fs, cb.h * 0.28), e, { align: 'center', maxW: cb.w * 0.9, font: e.body })
    if (on) icon(c, 'check', cb.x + cb.w / 2, cb.y + cb.h * 0.7, Math.min(cb.w, cb.h) * 0.16, e)
  }))
}
const X23: HdPainter = (c, b, d, e) => {
  const price = d.value || '1 美元'
  const fs = fsOf(b, e, 1.2)
  const s = Math.min(b.w * 0.7, b.h * 0.75)
  const top = b.y + b.h * 0.08
  const cx = b.x + b.w / 2
  const sw = Math.sin(e.t * 2.2) * 0.12 * Math.max(0.15, 1 - e.t / 3)
  const nail = ellShape(cx, top, fs * 0.3, fs * 0.3, e, e.seed + 1)
  inkFill(c, nail, e.th.red, e)
  inkStroke(c, nail, e)
  c.save()
  c.translate(cx, top)
  c.rotate(sw)
  c.translate(-cx, -top)
  const tag = { x: cx - s * 0.5, y: top + s * 0.28, w: s, h: s * 0.62 }
  inkStroke(c, polyShape([{ x: cx, y: top }, { x: tag.x + s * 0.2, y: tag.y + 2 }], false, e, e.seed + 2, 0.2), e, e.th.ink, e.lw * 0.7)
  inkStroke(c, polyShape([{ x: cx, y: top }, { x: tag.x + s * 0.8, y: tag.y + 2 }], false, e, e.seed + 3, 0.2), e, e.th.ink, e.lw * 0.7)
  hdBox(c, tag, e, { fill: e.th.yellow, r: s * 0.06 })
  hdLine(c, price, cx, tag.y + tag.h * 0.42, Math.min(fs * 1.8, tag.w / Math.max(2, price.length) * 1.3), e, { align: 'center', color: e.th.red, maxW: tag.w * 0.9 })
  hdLine(c, d.title || '一个月', cx, tag.y + tag.h * 0.78, fs * 0.8, e, { align: 'center', maxW: tag.w * 0.9 })
  c.restore()
}
const X24: HdPainter = (c, b, d, e) => {
  const inner = cardFrame(c, b, e, d.title || '私密 · 缩略图灵感', 'win')
  const fs = fsOf(b, e, 0.8)
  const n = 4
  const k = e.t
  rows(inner, n, fs * 0.4).forEach((r, i) => {
    const a = ease(prog(k, 0.3 + i * 0.5, 0.45))
    if (a <= 0) return
    const th = Math.min(r.h, r.w * 0.3 * 0.56)
    const tb = { x: r.x + (1 - a) * r.w * 0.6, y: r.y + (r.h - th) / 2, w: th / 0.56, h: th }
    c.save()
    c.globalAlpha *= a
    hdLine(c, String(i + 1), r.x + fs * 0.3, r.y + r.h / 2, fs, e, { align: 'center', color: e.th.muted })
    thumbArt(c, { ...tb, x: tb.x + fs * 1.1 }, e, 120 + i * 3, { text: ['3D', '反差', '对比', '悬念'][i], r: 3, stroke: false })
    c.fillStyle = e.th.ink
    c.fillRect(tb.x + fs * 1.1 + tb.w + fs * 0.5, r.y + r.h * 0.35, (r.w - tb.w - fs * 2) * 0.7, Math.max(2, fs * 0.3))
    c.fillStyle = e.th.muted
    c.fillRect(tb.x + fs * 1.1 + tb.w + fs * 0.5, r.y + r.h * 0.6, (r.w - tb.w - fs * 2) * 0.4, Math.max(2, fs * 0.22))
    c.restore()
  })
  icon(c, 'lock', inner.x + inner.w - fs * 0.6, inner.y - fs * 1.15, fs * 0.42, e, e.th.yellow)
}
const X25: HdPainter = (c, b, d, e) => {
  const kinds = d.items.length ? d.items : ['广告牌', '电影海报', '专辑封面', '广告']
  const fs = fsOf(b, e, 0.85)
  const cc = b.w > b.h * 1.2 ? 4 : 2
  rows(b, Math.ceil(kinds.length / cc), fs).forEach((r, ri) => cols(r, cc, fs * 0.8).forEach((cb, j) => {
    const i = ri * cc + j
    if (!kinds[i]) return
    const k = back(prog(e.t, itemAt(i, 0.2, 0.3), 0.35))
    const ar = [1.9, 0.68, 1, 1.3][i % 4] as number
    const pb = fitBox({ x: cb.x, y: cb.y, w: cb.w, h: cb.h - fs * 1.6 }, ar)
    grow(c, pb.x + pb.w / 2, pb.y + pb.h / 2, k, () => {
      thumbArt(c, pb, e, 130 + i * 7, { text: ['看这里', '大片', '', '新品'][i % 4], person: i % 4 !== 2, r: 3 })
      if (i % 4 === 2) {
        const r0 = Math.min(pb.w, pb.h) * 0.3
        inkStroke(c, ellShape(pb.x + pb.w / 2, pb.y + pb.h / 2, r0, r0, e, e.seed + i), e, '#ffffff', e.lw)
      }
      tape(c, pb.x + pb.w / 2, pb.y + e.S * 0.003, Math.min(pb.w * 0.5, e.S * 0.1), e.S * 0.028, (rnd(i) - 0.5) * 0.3, accOf(e, i))
      hdLine(c, kinds[i] ?? '', cb.x + cb.w / 2, cb.y + cb.h - fs * 0.7, fs, e, { align: 'center', maxW: cb.w })
    })
  }))
}
export const HD_TOPIC_PAINTERS: Record<string, HdPainter> = { X01, X02, X03, X04, X05, X06, X07, X08, X09, X10, X11, X12, X13, X14, X15, X16, X17, X18, X19, X20, X21, X22, X23, X24, X25 }
void waveLine
void hatch
