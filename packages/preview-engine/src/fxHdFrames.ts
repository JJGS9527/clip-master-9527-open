/**
 * 手绘讲解台的主画面外观：大框 w01–w12（预览窗、三色窗口、浏览器、手机、电视、显示器、笔记本、拍立得、胶片、素描本、胶带相片、取景器）
 * 和小窗 o01–o12 + hang / cloud / player（圆形手绘圈、圆角方、拍立得、手机、小电视、气泡、邮票、便签、六边形、迷你窗口、视频通话、放大镜、挂牌、云朵、播放器）。
 * 外观都画在给定的框里面（天线、支架、手柄、气泡尾巴都不出框），真人画面画进 screen，主画面始终正放、完整（只有整体轻微摇晃）。
 */
import type { Box } from './fxCleanKit'
import { dots3, ellShape, hdBox, hdLine, icon, inkFill, inkStroke, inset, polyShape, rrShape, scribbleRing, tape, ticks, type Ctx, type HdEnv } from './fxHdKit'
export type HostDraw = (screen: Box, clip: Path2D) => void
export type FrameInfo = { label: string; caption: string; rec: boolean; tc: boolean; tape: boolean; ring: string; name: string }
const PI = Math.PI
const rrClip = (b: Box, r: number): Path2D => {
  const p = new Path2D()
  const rr = Math.max(0, Math.min(r, b.w / 2, b.h / 2))
  p.moveTo(b.x + rr, b.y)
  p.arcTo(b.x + b.w, b.y, b.x + b.w, b.y + b.h, rr)
  p.arcTo(b.x + b.w, b.y + b.h, b.x, b.y + b.h, rr)
  p.arcTo(b.x, b.y + b.h, b.x, b.y, rr)
  p.arcTo(b.x, b.y, b.x + b.w, b.y, rr)
  p.closePath()
  return p
}
const two = (n: number): string => String(Math.floor(n)).padStart(2, '0')
const timecode = (t: number): string => `00:${two(t / 60)}:${two(t % 60)}:${two((t % 1) * 30)}`
/** 屏幕：先画真人，再画一圈细描边 */
function screen(c: Ctx, s: Box, r: number, e: HdEnv, draw: HostDraw, lw = e.lw * 0.8): void {
  const clip = rrClip(s, r)
  c.save()
  c.fillStyle = '#3c3b39'
  c.fill(clip)
  c.restore()
  draw(s, clip)
  inkStroke(c, rrShape(s, r, e, e.seed + 41), e, e.th.ink, lw)
}
function rec(c: Ctx, s: Box, e: HdEnv, size: number): void {
  const h = size * 1.5
  const b = { x: s.x + size * 0.7, y: s.y + size * 0.7, w: size * 4.1, h }
  hdBox(c, b, e, { fill: e.th.red, r: h / 2, shadow: 0.35, seed: e.seed + 3 })
  c.save()
  c.fillStyle = '#ffffff'
  c.globalAlpha *= 0.55 + 0.45 * Math.abs(Math.sin(e.time * 2.2))
  c.beginPath()
  c.arc(b.x + h * 0.55, b.y + h / 2, size * 0.32, 0, PI * 2)
  c.fill()
  c.restore()
  hdLine(c, 'REC', b.x + h * 0.98, b.y + h / 2, size * 0.9, e, { color: '#ffffff', font: '"Bebas Neue","KB Bebas","Arial Black",sans-serif' })
}
function brackets(c: Ctx, s: Box, e: HdEnv, color = '#ffffff'): void {
  const d = Math.min(s.w, s.h) * 0.06
  const m = Math.min(s.w, s.h) * 0.05
  const corners: Array<[number, number, number, number]> = [[s.x + m, s.y + m, 1, 1], [s.x + s.w - m, s.y + m, -1, 1], [s.x + m, s.y + s.h - m, 1, -1], [s.x + s.w - m, s.y + s.h - m, -1, -1]]
  for (const [x, y, sx, sy] of corners) {
    inkStroke(c, polyShape([{ x, y: y + sy * d }, { x, y }, { x: x + sx * d, y }], false, e, e.seed + x, 0.2), e, color, e.lw * 0.75)
  }
}
/** 主画面大框（w01–w12） */
export function drawFrame(c: Ctx, look: string, b: Box, e: HdEnv, draw: HostDraw, o: FrameInfo): void {
  const S = e.S
  const pad = Math.max(S * 0.012, Math.min(b.w, b.h) * 0.022)
  const hb = Math.min(b.h * 0.11, S * 0.058)
  const sr = S * 0.012
  const bar = (title: string, withDots: boolean): Box => {
    hdBox(c, b, e, { fill: e.th.card })
    let x = b.x + pad
    if (withDots) x = dots3(c, x, b.y + hb / 2, hb * 0.16, e) + hb * 0.25
    else {
      const ic = hb * 0.26
      icon(c, 'play', x + ic, b.y + hb / 2, ic, e)
      x += ic * 2.6
    }
    if (title) hdLine(c, title, x, b.y + hb / 2, hb * 0.42, e, { font: e.body, maxW: b.w * 0.45 })
    return { x: b.x + pad, y: b.y + hb, w: b.w - pad * 2, h: b.h - hb - pad }
  }
  switch (look) {
    case 'w01': {
      const s = bar(o.label || '预览', false)
      if (o.tc) {
        const th = hb * 0.62
        const tw = th * 5.6
        const tb = { x: b.x + b.w - pad - tw, y: b.y + (hb - th) / 2, w: tw, h: th }
        hdBox(c, tb, e, { fill: e.th.ink, r: th / 2, shadow: 0, seed: e.seed + 8 })
        hdLine(c, timecode(e.time), tb.x + tw / 2, tb.y + th / 2, th * 0.58, e, { color: '#ffffff', align: 'center', font: '"JetBrains Mono","KB JetBrains Mono",Consolas,monospace' })
      }
      screen(c, s, sr, e, draw)
      if (o.rec) rec(c, s, e, Math.min(s.w, s.h) * 0.045)
      brackets(c, s, e)
      if (o.tape) tape(c, b.x + b.w - S * 0.02, b.y + S * 0.012, S * 0.13, S * 0.036, 0.62, e.th.yellow)
      break
    }
    case 'w02':
    case 'w03': {
      const s = bar(look === 'w02' ? o.label : '', true)
      if (look === 'w03') {
        const ab = { x: b.x + b.w * 0.25, y: b.y + hb * 0.2, w: b.w * 0.6, h: hb * 0.6 }
        hdBox(c, ab, e, { fill: e.th.soft, r: ab.h / 2, shadow: 0, lw: e.lw * 0.7 })
        icon(c, 'search', ab.x + ab.h * 0.6, ab.y + ab.h / 2, ab.h * 0.28, e)
        hdLine(c, o.label || '我的视频', ab.x + ab.h * 1.2, ab.y + ab.h / 2, ab.h * 0.5, e, { color: e.th.muted, font: e.body, maxW: ab.w - ab.h * 1.5 })
      }
      screen(c, s, sr, e, draw)
      if (o.rec) rec(c, s, e, Math.min(s.w, s.h) * 0.045)
      if (o.tape) tape(c, b.x + S * 0.03, b.y + S * 0.01, S * 0.11, S * 0.032, -0.5, e.th.blue)
      break
    }
    case 'w04': {
      const r = Math.min(b.w, b.h) * 0.12
      hdBox(c, b, e, { fill: e.th.ink, r })
      const s = inset(b, Math.min(b.w, b.h) * 0.045)
      screen(c, s, r * 0.7, e, draw)
      const nb = { x: b.x + b.w / 2 - b.w * 0.14, y: s.y + s.h * 0.02, w: b.w * 0.28, h: Math.min(b.w, b.h) * 0.045 }
      hdBox(c, nb, e, { fill: e.th.ink, r: nb.h / 2, shadow: 0 })
      if (o.rec) rec(c, { ...s, y: s.y + nb.h * 1.5 }, e, Math.min(s.w, s.h) * 0.05)
      break
    }
    case 'w05': {
      const ant = b.h * 0.12
      const leg = b.h * 0.06
      const tv = { x: b.x, y: b.y + ant, w: b.w, h: b.h - ant - leg }
      inkStroke(c, polyShape([{ x: b.x + b.w * 0.36, y: b.y }, { x: b.x + b.w / 2, y: tv.y }, { x: b.x + b.w * 0.64, y: b.y + ant * 0.15 }], false, e, e.seed + 5), e)
      for (const k of [0.18, 0.82]) inkStroke(c, polyShape([{ x: b.x + b.w * k, y: tv.y + tv.h }, { x: b.x + b.w * (k + (k < 0.5 ? -0.04 : 0.04)), y: b.y + b.h }], false, e, e.seed + k * 9), e, e.th.ink, e.lw * 1.3)
      hdBox(c, tv, e, { fill: '#8a6b4c', r: S * 0.03 })
      const s = { x: tv.x + tv.w * 0.05, y: tv.y + tv.h * 0.07, w: tv.w * 0.78, h: tv.h * 0.86 }
      screen(c, s, S * 0.025, e, draw)
      for (const k of [0.3, 0.55]) {
        const kn = ellShape(tv.x + tv.w * 0.915, tv.y + tv.h * k, tv.w * 0.03, tv.w * 0.03, e, e.seed + k * 7)
        inkFill(c, kn, e.th.yellow, e)
        inkStroke(c, kn, e)
      }
      break
    }
    case 'w06':
    case 'w07': {
      const base = look === 'w06' ? b.h * 0.16 : b.h * 0.12
      const scr = { x: b.x + (look === 'w07' ? b.w * 0.07 : 0), y: b.y, w: b.w * (look === 'w07' ? 0.86 : 1), h: b.h - base }
      if (look === 'w06') {
        const neck = { x: b.x + b.w * 0.44, y: scr.y + scr.h - 2, w: b.w * 0.12, h: base * 0.7 }
        hdBox(c, neck, e, { fill: e.th.soft, r: 2, shadow: 0 })
        hdBox(c, { x: b.x + b.w * 0.3, y: b.y + b.h - base * 0.32, w: b.w * 0.4, h: base * 0.28 }, e, { fill: e.th.soft, r: base * 0.12 })
      } else {
        const p = polyShape([{ x: b.x, y: b.y + b.h - base * 0.35 }, { x: b.x + b.w * 0.07, y: scr.y + scr.h }, { x: b.x + b.w * 0.93, y: scr.y + scr.h }, { x: b.x + b.w, y: b.y + b.h - base * 0.35 }, { x: b.x + b.w, y: b.y + b.h }, { x: b.x, y: b.y + b.h }], true, e, e.seed + 2)
        inkFill(c, p, e.th.soft, e)
        inkStroke(c, p, e)
      }
      hdBox(c, scr, e, { fill: e.th.ink, r: S * 0.018 })
      const s = inset(scr, Math.min(scr.w, scr.h) * 0.04)
      screen(c, s, S * 0.008, e, draw)
      if (o.rec) rec(c, s, e, Math.min(s.w, s.h) * 0.045)
      break
    }
    case 'w08': {
      hdBox(c, b, e, { fill: '#fffefa', r: S * 0.006 })
      const m = Math.min(b.w, b.h) * 0.06
      const foot = Math.min(b.h * 0.2, b.w * 0.24)
      const s = { x: b.x + m, y: b.y + m, w: b.w - m * 2, h: b.h - m - foot }
      screen(c, s, 2, e, draw)
      if (o.caption) hdLine(c, o.caption, b.x + b.w / 2, s.y + s.h + foot / 2, foot * 0.34, e, { align: 'center', maxW: s.w, font: e.body })
      if (o.tape) tape(c, b.x + b.w / 2, b.y + S * 0.004, S * 0.14, S * 0.036, -0.04, e.th.yellow)
      break
    }
    case 'w09': {
      hdBox(c, b, e, { fill: e.th.ink, r: S * 0.008 })
      const strip = Math.min(b.h * 0.1, S * 0.05)
      const s = { x: b.x + strip * 0.4, y: b.y + strip, w: b.w - strip * 0.8, h: b.h - strip * 2 }
      const hw = strip * 0.5
      c.save()
      c.fillStyle = e.th.paper
      for (let x = b.x + hw; x < b.x + b.w - hw; x += hw * 2.2) {
        c.fillRect(x, b.y + strip * 0.3, hw, strip * 0.42)
        c.fillRect(x, b.y + b.h - strip * 0.72, hw, strip * 0.42)
      }
      c.restore()
      screen(c, s, 2, e, draw, e.lw * 0.5)
      break
    }
    case 'w10': {
      const ring = Math.min(b.h * 0.07, S * 0.04)
      const pg = { x: b.x, y: b.y + ring, w: b.w, h: b.h - ring }
      hdBox(c, pg, e, { fill: '#fffefa' })
      const s = inset({ ...pg, y: pg.y + ring * 0.6, h: pg.h - ring * 0.6 }, Math.min(b.w, b.h) * 0.04)
      screen(c, s, S * 0.008, e, draw)
      for (let x = b.x + ring * 1.2; x < b.x + b.w - ring; x += ring * 1.6) {
        const sh = ellShape(x, pg.y, ring * 0.34, ring * 0.72, e, e.seed + x)
        inkStroke(c, sh, e, e.th.ink, e.lw * 0.9)
      }
      break
    }
    case 'w11': {
      hdBox(c, b, e, { fill: '#fffefa', r: S * 0.012 })
      const s = inset(b, Math.min(b.w, b.h) * 0.035)
      screen(c, s, S * 0.008, e, draw)
      if (o.tape) {
        tape(c, b.x + S * 0.02, b.y + S * 0.018, S * 0.12, S * 0.034, -0.72, e.th.yellow)
        tape(c, b.x + b.w - S * 0.02, b.y + b.h - S * 0.018, S * 0.12, S * 0.034, -0.72, e.th.blue)
      }
      break
    }
    case 'w12': {
      const s = b
      screen(c, s, S * 0.02, e, draw, e.lw)
      brackets(c, s, e)
      if (o.rec) rec(c, s, e, Math.min(s.w, s.h) * 0.04)
      // 电量
      const bw = Math.min(s.w, s.h) * 0.08
      const bb = { x: s.x + s.w - bw * 1.6, y: s.y + bw * 0.55, w: bw, h: bw * 0.48 }
      inkStroke(c, rrShape(bb, 2, e, e.seed + 1), e, '#ffffff', e.lw * 0.6)
      c.save()
      c.fillStyle = '#ffffff'
      c.fillRect(bb.x + 3, bb.y + 3, (bb.w - 6) * 0.7, bb.h - 6)
      c.restore()
      break
    }
    default: {
      hdBox(c, b, e, { fill: e.th.card })
      screen(c, inset(b, pad), sr, e, draw)
    }
  }
}
/** 小窗（o01–o12、hang、cloud、player） */
export function drawPip(c: Ctx, look: string, b: Box, e: HdEnv, draw: HostDraw, o: FrameInfo): void {
  const S = e.S
  const m = Math.min(b.w, b.h)
  switch (look) {
    case 'o01':
    case 'o12': {
      const lens = look === 'o12'
      const d = m * (lens ? 0.74 : 0.82)
      const cx = lens ? b.x + d / 2 + m * 0.04 : b.x + b.w / 2
      const cy = lens ? b.y + d / 2 + m * 0.04 : b.y + b.h / 2
      if (lens) {
        const a = { x: cx + (d / 2) * 0.72, y: cy + (d / 2) * 0.72 }
        const z = { x: Math.min(b.x + b.w, cx + d * 0.95), y: Math.min(b.y + b.h, cy + d * 0.95) }
        inkStroke(c, polyShape([a, z], false, e, e.seed + 4, 0.2), e, e.th.ink, m * 0.11)
        inkStroke(c, polyShape([a, z], false, e, e.seed + 4, 0.2), e, '#9a6a3f', m * 0.075)
      }
      const shp = ellShape(cx, cy, d / 2, d / 2, e, e.seed + 6)
      c.save()
      c.translate(e.sh * 0.6, e.sh * 0.6)
      inkFill(c, shp, e.th.ink, e)
      c.restore()
      const clip = new Path2D()
      clip.arc(cx, cy, d / 2, 0, PI * 2)
      c.save()
      c.fillStyle = '#3c3b39'
      c.fill(clip)
      c.restore()
      draw({ x: cx - d / 2, y: cy - d / 2, w: d, h: d }, clip)
      inkStroke(c, shp, e, e.th.ink, e.lw * 1.1)
      if (!lens) {
        const rr = d / 2 + e.lw * 2.2
        scribbleRing(c, { x: cx - rr, y: cy - rr, w: rr * 2, h: rr * 2 }, e, o.ring || e.th.orange, 1, e.lw * 2)
        ticks(c, cx, cy, d / 2 + e.lw * 4.5, -PI / 4, e)
      } else inkStroke(c, ellShape(cx, cy, d / 2 + e.lw * 1.6, d / 2 + e.lw * 1.6, e, e.seed + 9), e, e.th.ink, e.lw * 1.4)
      break
    }
    case 'o02':
    case 'o08':
    case 'hang': {
      let card = b
      if (look === 'hang') {
        const top = b.h * 0.2
        card = { x: b.x, y: b.y + top, w: b.w, h: b.h - top }
        const nail = { x: b.x + b.w / 2, y: b.y + top * 0.12 }
        inkStroke(c, polyShape([{ x: card.x + card.w * 0.18, y: card.y + 2 }, nail, { x: card.x + card.w * 0.82, y: card.y + 2 }], false, e, e.seed + 3, 0.2), e, e.th.ink, e.lw * 0.8)
        const n = ellShape(nail.x, nail.y, m * 0.035, m * 0.035, e, e.seed + 2)
        inkFill(c, n, e.th.red, e)
        inkStroke(c, n, e)
      }
      hdBox(c, card, e, { fill: look === 'o08' ? e.th.yellow : '#ffffff', r: look === 'o08' ? S * 0.006 : S * 0.024 })
      const s = inset(card, Math.min(card.w, card.h) * (look === 'o08' ? 0.08 : 0.05))
      screen(c, s, look === 'o08' ? 2 : S * 0.016, e, draw)
      if (look === 'o08') tape(c, card.x + card.w / 2, card.y + S * 0.004, card.w * 0.42, S * 0.03, 0.05, e.th.blue)
      break
    }
    case 'o03':
      drawFrame(c, 'w08', b, e, draw, { ...o, tape: false })
      break
    case 'o04':
      drawFrame(c, 'w04', b, e, draw, { ...o, rec: false })
      break
    case 'o05':
      drawFrame(c, 'w05', b, e, draw, o)
      break
    case 'o10':
      drawFrame(c, 'w02', b, e, draw, { ...o, rec: false, tape: false })
      break
    case 'o06': {
      const tail = b.h * 0.16
      const body = { x: b.x, y: b.y, w: b.w, h: b.h - tail }
      const r = S * 0.03
      const pts = [
        { x: body.x + body.w * 0.18, y: body.y + body.h - 1 },
        { x: body.x + body.w * 0.1, y: b.y + b.h },
        { x: body.x + body.w * 0.36, y: body.y + body.h - 1 }
      ]
      const tl = polyShape(pts, true, e, e.seed + 5, 0.3)
      c.save()
      c.translate(e.sh * 0.6, e.sh * 0.6)
      inkFill(c, tl, e.th.ink, e)
      c.restore()
      hdBox(c, body, e, { fill: '#ffffff', r, shadow: 0.6 })
      inkFill(c, tl, '#ffffff', e)
      inkStroke(c, tl, e)
      screen(c, inset(body, m * 0.05), r * 0.6, e, draw)
      break
    }
    case 'o07': {
      hdBox(c, b, e, { fill: '#ffffff', r: 1, shadow: 0.6 })
      const hole = m * 0.035
      c.save()
      c.fillStyle = e.th.paper
      for (let x = b.x; x <= b.x + b.w; x += hole * 2.6) {
        c.beginPath(); c.arc(x, b.y, hole, 0, PI * 2); c.arc(x, b.y + b.h, hole, 0, PI * 2); c.fill()
      }
      for (let y = b.y; y <= b.y + b.h; y += hole * 2.6) {
        c.beginPath(); c.arc(b.x, y, hole, 0, PI * 2); c.arc(b.x + b.w, y, hole, 0, PI * 2); c.fill()
      }
      c.restore()
      screen(c, inset(b, m * 0.1), 1, e, draw)
      break
    }
    case 'o09':
    case 'cloud': {
      const cx = b.x + b.w / 2
      const cy = b.y + b.h / 2
      const rx = (look === 'o09' ? m : b.w) / 2 * 0.92
      const ry = (look === 'o09' ? m : b.h) / 2 * 0.9
      const n = look === 'o09' ? 6 : 90
      const pts = Array.from({ length: n }, (_, i) => {
        const a = (i / n) * PI * 2 + (look === 'o09' ? PI / 6 : 0)
        const k = look === 'cloud' ? 0.86 + 0.14 * Math.abs(Math.sin(a * 3.5)) : 1
        return { x: cx + Math.cos(a) * rx * k, y: cy + Math.sin(a) * ry * k }
      })
      const shp = polyShape(pts, true, e, e.seed + 8, 0.4)
      c.save()
      c.translate(e.sh * 0.6, e.sh * 0.6)
      inkFill(c, shp, e.th.ink, e)
      c.restore()
      c.save()
      c.fillStyle = '#3c3b39'
      c.fill(shp.p)
      c.restore()
      draw({ x: cx - rx, y: cy - ry, w: rx * 2, h: ry * 2 }, shp.p)
      inkStroke(c, shp, e, e.th.ink, e.lw * 1.1)
      break
    }
    case 'o11': {
      const r = S * 0.026
      hdBox(c, b, e, { fill: '#3c3b39', r, shadow: 0.8 })
      screen(c, inset(b, e.lw * 0.6), r, e, draw)
      const fs = m * 0.085
      const nb = { x: b.x + m * 0.06, y: b.y + b.h - m * 0.06 - fs * 1.6, w: Math.min(b.w * 0.6, fs * (o.name.length + 2) * 1.0), h: fs * 1.6 }
      hdBox(c, nb, e, { fill: 'rgba(255,255,255,0.92)', r: nb.h / 2, shadow: 0, lw: e.lw * 0.6 })
      hdLine(c, o.name || '主讲', nb.x + nb.w / 2, nb.y + nb.h / 2, fs, e, { align: 'center', maxW: nb.w * 0.86, font: e.body })
      const mr = fs * 0.9
      const mic = ellShape(b.x + b.w - m * 0.06 - mr, nb.y + nb.h / 2, mr, mr, e, e.seed + 12)
      inkFill(c, mic, e.th.green, e)
      inkStroke(c, mic, e, e.th.ink, e.lw * 0.6)
      c.save()
      c.fillStyle = e.th.ink
      c.fillRect(b.x + b.w - m * 0.06 - mr - mr * 0.18, nb.y + nb.h / 2 - mr * 0.5, mr * 0.36, mr * 0.75)
      c.restore()
      break
    }
    case 'player': {
      const ctl = Math.min(b.h * 0.2, S * 0.06)
      hdBox(c, b, e, { fill: '#ffffff', r: S * 0.02 })
      const s = { x: b.x + m * 0.04, y: b.y + m * 0.04, w: b.w - m * 0.08, h: b.h - ctl - m * 0.06 }
      screen(c, s, S * 0.012, e, draw)
      const y = s.y + s.h + ctl / 2 + m * 0.01
      icon(c, 'play', s.x + ctl * 0.4, y, ctl * 0.3, e)
      const x0 = s.x + ctl
      const x1 = s.x + s.w - ctl * 0.2
      const k = (e.time % 12) / 12
      c.save()
      c.fillStyle = e.th.soft
      c.fillRect(x0, y - ctl * 0.08, x1 - x0, ctl * 0.16)
      c.fillStyle = e.th.red
      c.fillRect(x0, y - ctl * 0.08, (x1 - x0) * k, ctl * 0.16)
      c.restore()
      const kn = ellShape(x0 + (x1 - x0) * k, y, ctl * 0.17, ctl * 0.17, e, e.seed + 2)
      inkFill(c, kn, '#ffffff', e)
      inkStroke(c, kn, e, e.th.ink, e.lw * 0.6)
      break
    }
    default:
      drawPip(c, 'o02', b, e, draw, o)
  }
}
