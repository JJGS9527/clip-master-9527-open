/**
 * 手绘讲解台的专题演示动画第二批 X26–X45：AI 剪辑、时间线（剪口误、逐字稿剪辑、自动字幕、多轨、B-roll 匹配、卡点、关键帧、导出、工作流节点），
 * AI 工具（提示词、模型选择、智能体拆任务、MCP 连接器、开源 / 闭源天平、投资占比），学习方法（80/20、复利曲线、两个人的一天、按频率排序）。
 * 字段照旧：title / items / note / value；不填用示例内容。
 */
import type { Box } from './fxCleanKit'
import {
  arrow, back, cardFrame, chars, charsW, clamp, clamp01, cols, ease, ellShape, hatch, hdBox, hdLine, hdPara, icon, inkFill, inkStroke, inset, itemAt, lerp, marker, pill, polyShape,
  prog, rnd, rows, rrShape, scribbleRing, star, thumbArt, ticks, waveLine, type Ctx, type HdEnv
} from './fxHdKit'
import type { HdPainter } from './fxHdWords'
import { kv, num, rolling } from './fxHdCards'
const PI = Math.PI
const fsOf = (b: Box, e: HdEnv, k = 1): number => clamp(Math.min(b.w, b.h) * 0.085 * k, e.S * 0.028, e.S * 0.064)
const accOf = (e: HdEnv, i: number): string => e.th.acc[i % e.th.acc.length] as string
const list = (items: string[], def: string[]): string[] => (items.length ? items : def)
const grow = (c: Ctx, cx: number, cy: number, k: number, fn: () => void): void => {
  if (k <= 0.01) return
  c.save()
  c.translate(cx, cy)
  c.scale(k, k)
  c.translate(-cx, -cy)
  fn()
  c.restore()
}
/** 时间线底板：左边轨道名，右边轨道条；返回每条轨道的框 */
function tracks(c: Ctx, b: Box, e: HdEnv, names: string[], fs: number): Box[] {
  const lab = fs * 2.1
  return rows(b, names.length, fs * 0.35).map((r, i) => {
    const lb = { x: r.x, y: r.y, w: lab - fs * 0.35, h: r.h }
    const name = names[i] ?? ''
    hdBox(c, lb, e, { fill: name.startsWith('A') ? e.th.purple : name.startsWith('T') || name.startsWith('字') ? e.th.yellow : e.th.blue, r: fs * 0.25, shadow: 0.3, lw: e.lw * 0.8 })
    hdLine(c, name, lb.x + lb.w / 2, lb.y + lb.h / 2, Math.min(fs * 0.75, lb.h * 0.5), e, { align: 'center', maxW: lb.w * 0.9 })
    const tb = { x: r.x + lab, y: r.y, w: r.w - lab, h: r.h }
    hdBox(c, tb, e, { fill: '#ffffff', r: fs * 0.2, shadow: 0.3, lw: e.lw * 0.8 })
    return tb
  })
}
/** 波形（amp 0..1） */
function wave(c: Ctx, b: Box, e: HdEnv, color: string, mute?: (u: number) => boolean): void {
  const step = Math.max(2, e.S * 0.006)
  c.save()
  for (let x = b.x + step; x < b.x + b.w - step; x += step) {
    const u = (x - b.x) / b.w
    const a = (0.2 + 0.8 * Math.abs(Math.sin(u * 37) * Math.sin(u * 11 + 1))) * b.h * 0.42
    c.fillStyle = mute?.(u) ? '#d9d4ca' : color
    c.fillRect(x, b.y + b.h / 2 - a, Math.max(1, step * 0.5), a * 2)
  }
  c.restore()
}
/** 播放头 */
function playhead(c: Ctx, x: number, y0: number, y1: number, e: HdEnv, fs: number): void {
  c.save()
  c.fillStyle = e.th.red
  c.fillRect(x - e.lw * 0.4, y0, e.lw * 0.8, y1 - y0)
  c.beginPath()
  c.moveTo(x - fs * 0.35, y0 - fs * 0.4)
  c.lineTo(x + fs * 0.35, y0 - fs * 0.4)
  c.lineTo(x, y0)
  c.closePath()
  c.fill()
  c.restore()
}
/** X26 AI 剪辑对话：用户一句话 → AI 回一串正在做的动作，逐条打勾 */
const X26: HdPainter = (c, b, d, e) => {
  const inner = cardFrame(c, b, e, d.title || 'AI 剪辑助手', 'win')
  const fs = fsOf(b, e, 0.95)
  const ask = d.note || '帮我把这段口播剪干净，加字幕'
  const acts = list(d.items, ['转写口播', '剪掉口误和停顿', '加上字幕', '配好音效'])
  const top = { x: inner.x, y: inner.y, w: inner.w, h: fs * 2.2 }
  const w = Math.min(top.w * 0.86, charsW(c, chars(ask), fs, e.body) + fs * 1.6)
  const ub = { x: top.x + top.w - w, y: top.y, w, h: fs * 2 }
  grow(c, ub.x + ub.w, ub.y + ub.h, back(prog(e.t, 0.15, 0.3)), () => {
    hdBox(c, ub, e, { fill: '#dff2e5', r: ub.h * 0.4, shadow: 0.4, lw: e.lw * 0.8 })
    hdLine(c, ask, ub.x + ub.w / 2, ub.y + ub.h / 2, fs, e, { align: 'center', maxW: ub.w - fs, font: e.body })
  })
  const body = { x: inner.x, y: top.y + top.h + fs * 0.6, w: inner.w * 0.9, h: inner.h - top.h - fs * 0.6 }
  const k0 = prog(e.t, 0.6, 0.3)
  if (k0 <= 0) return
  c.save()
  c.globalAlpha *= k0
  hdBox(c, body, e, { fill: '#ffffff', r: fs * 0.5, shadow: 0.4, lw: e.lw * 0.8 })
  icon(c, 'bulb', body.x + fs * 0.9, body.y + fs * 0.9, fs * 0.5, e, e.th.yellow)
  hdLine(c, '好的，开始处理：', body.x + fs * 1.7, body.y + fs * 0.9, fs * 0.9, e, { font: e.body, maxW: body.w - fs * 2 })
  rows({ x: body.x + fs * 0.7, y: body.y + fs * 1.9, w: body.w - fs * 1.4, h: body.h - fs * 2.3 }, acts.length, fs * 0.2).forEach((r, i) => {
    const t0 = 0.9 + i * 0.45
    const done = e.t > t0 + 0.35
    const cy = r.y + r.h / 2
    if (e.t < t0) return
    if (done) icon(c, 'check', r.x + fs * 0.45, cy, fs * 0.42, e)
    else {
      c.save()
      c.strokeStyle = e.th.blue
      c.lineWidth = e.lw
      c.beginPath()
      c.arc(r.x + fs * 0.45, cy, fs * 0.35, e.time * 6, e.time * 6 + PI * 1.4)
      c.stroke()
      c.restore()
    }
    hdLine(c, acts[i] ?? '', r.x + fs * 1.2, cy, fs * 0.9, e, { maxW: r.w - fs * 1.3, font: e.body, color: done ? e.th.ink : e.th.muted })
  })
  c.restore()
}
/** X27 自动剪口误：波形上红色的口误 / 停顿段一段段被剪掉，后面的片段往前合拢 */
const X27: HdPainter = (c, b, d, e) => {
  const inner = cardFrame(c, b, e, d.title || '自动剪掉口误和停顿', 'plain')
  const fs = fsOf(b, e, 0.9)
  const cuts: Array<[number, number, string]> = [[0.18, 0.26, '嗯…'], [0.47, 0.56, '停顿'], [0.74, 0.8, '重说']]
  const k = ease(prog(e.t, 0.9, 1.2))
  const tb = { x: inner.x, y: inner.y + fs * 1.6, w: inner.w, h: Math.min(inner.h - fs * 3.6, fs * 4) }
  const removed = cuts.reduce((s, [a, z]) => s + (z - a), 0)
  const shrink = 1 - removed * k
  c.save()
  hdBox(c, tb, e, { fill: '#ffffff', r: fs * 0.3, shadow: 0.4, lw: e.lw * 0.8 })
  // 片段：口误段按 k 收窄，后面整体左移
  let x = tb.x + fs * 0.3
  const W = tb.w - fs * 0.6
  const segs: Array<[number, number, boolean]> = []
  let last = 0
  for (const [a, z] of cuts) {
    segs.push([last, a, false])
    segs.push([a, z, true])
    last = z
  }
  segs.push([last, 1, false])
  segs.forEach(([a, z, bad], i) => {
    const w = (z - a) * W * (bad ? 1 - k : 1)
    if (w < 1) return
    const sb = { x, y: tb.y + fs * 0.3, w, h: tb.h - fs * 0.6 }
    c.save()
    c.beginPath()
    c.rect(sb.x, sb.y, sb.w, sb.h)
    c.clip()
    c.fillStyle = bad ? 'rgba(224,83,61,0.18)' : 'rgba(184,167,230,0.25)'
    c.fillRect(sb.x, sb.y, sb.w, sb.h)
    wave(c, { x: sb.x - a * W, y: sb.y, w: W, h: sb.h }, e, bad ? e.th.red : '#6e6480')
    c.restore()
    if (bad && k < 0.6) hdLine(c, cuts[(i - 1) / 2]?.[2] ?? '', sb.x + sb.w / 2, tb.y - fs * 0.6, fs * 0.8, e, { align: 'center', color: e.th.red, alpha: 1 - k * 1.6 })
    if (bad && k > 0.05 && k < 0.95) icon(c, 'scissors', sb.x + sb.w / 2, tb.y + tb.h + fs * 0.7, fs * 0.5, e)
    x += w
  })
  c.restore()
  const before = num(d.value || '62')
  const after = Math.round(before * shrink)
  hdLine(c, `${before} 秒 → ${rolling(String(after), 1)} 秒`, inner.x + inner.w / 2, inner.y + inner.h - fs * 0.7, fs * 1.1, e, { align: 'center', alpha: prog(e.t, 1.8, 0.4), color: e.th.red })
}
/** X28 逐字稿剪辑：在文字里划掉一句，时间线上对应那段跟着消失 */
const X28: HdPainter = (c, b, d, e) => {
  const inner = cardFrame(c, b, e, d.title || '改文字 = 改视频', 'win')
  const fs = fsOf(b, e, 0.95)
  const lines = list(d.items, ['大家好，今天聊聊封面。', '嗯，那个，我想想啊。', '先说最重要的一条。'])
  const del = clamp(Math.round(num(d.value || '2')) - 1, 0, lines.length - 1)
  const top = { x: inner.x, y: inner.y, w: inner.w, h: inner.h * 0.58 }
  const k = prog(e.t, 0.8, 0.5)
  rows(top, lines.length, fs * 0.2).forEach((r, i) => {
    const y = r.y + r.h / 2
    const s = hdLine(c, lines[i] ?? '', r.x, y, fs, e, { maxW: r.w, font: e.body, color: i === del && k > 0 ? e.th.muted : e.th.ink })
    if (i === del && k > 0) {
      const w = Math.min(r.w, charsW(c, chars(lines[i] ?? ''), s, e.body))
      inkStroke(c, polyShape([{ x: r.x - fs * 0.1, y }, { x: r.x + (w + fs * 0.2) * k, y: y - fs * 0.06 }], false, e, e.seed + 2, 0.4), e, e.th.red, e.lw * 1.3)
    }
  })
  const tl = { x: inner.x, y: top.y + top.h + fs * 0.4, w: inner.w, h: inner.h - top.h - fs * 0.4 }
  const kk = ease(prog(e.t, 1.3, 0.7))
  const n = lines.length
  let x = tl.x
  for (let i = 0; i < n; i++) {
    const w = (tl.w / n) * (i === del ? 1 - kk : 1)
    if (w > 1) {
      const sb = { x: x + 2, y: tl.y, w: w - 4, h: tl.h }
      hdBox(c, sb, e, { fill: i === del ? '#f6cfc6' : accOf(e, i + 1), r: fs * 0.25, shadow: 0.3, lw: e.lw * 0.7 })
      if (w > fs * 2) hdLine(c, `片段 ${i + 1}`, sb.x + sb.w / 2, sb.y + sb.h / 2, Math.min(fs * 0.85, sb.h * 0.4), e, { align: 'center', maxW: sb.w * 0.9 })
    }
    x += w
  }
}
/** X29 自动字幕：一条条字幕块从上面落进字幕轨，同时画面下方上字 */
const X29: HdPainter = (c, b, d, e) => {
  const inner = cardFrame(c, b, e, d.title || '自动字幕', 'plain')
  const fs = fsOf(b, e, 0.9)
  const subs = list(d.items, ['大家好', '今天聊聊', '怎么剪口播', '才不累'])
  const [v1, t1] = tracks(c, { x: inner.x, y: inner.y + inner.h * 0.45, w: inner.w, h: inner.h * 0.55 }, e, ['V1', '字幕'], fs) as [Box, Box]
  thumbArt(c, inset(v1, fs * 0.2), e, 140, { r: 3, stroke: false, side: 'left' })
  const n = subs.length
  const cur = Math.min(n - 1, Math.floor(Math.max(0, e.t - 0.4) / 0.6))
  subs.forEach((s, i) => {
    const k = ease(prog(e.t, 0.4 + i * 0.6, 0.35))
    if (k <= 0) return
    const w = t1.w / n
    const sb = { x: t1.x + i * w + 2, y: lerp(inner.y, t1.y + 3, k), w: w - 4, h: t1.h - 6 }
    hdBox(c, sb, e, { fill: e.th.yellow, r: fs * 0.2, shadow: 0.3, lw: e.lw * 0.7 })
    hdLine(c, s, sb.x + sb.w / 2, sb.y + sb.h / 2, Math.min(fs * 0.8, sb.h * 0.45), e, { align: 'center', maxW: sb.w * 0.9 })
  })
  const pv = { x: inner.x + inner.w * 0.2, y: inner.y, w: inner.w * 0.6, h: inner.h * 0.4 }
  thumbArt(c, pv, e, 141, { r: 4, side: 'right' })
  if (e.t > 0.6) {
    const s = subs[cur] ?? ''
    c.save()
    c.font = `700 ${pv.h * 0.13}px ${e.font}`
    c.textAlign = 'center'
    c.lineWidth = pv.h * 0.03
    c.strokeStyle = '#1e1d1b'
    c.strokeText(s, pv.x + pv.w / 2, pv.y + pv.h * 0.86)
    c.fillStyle = '#ffffff'
    c.fillText(s, pv.x + pv.w / 2, pv.y + pv.h * 0.86)
    c.restore()
  }
}
/** X30 多轨时间线：V1 口播、V2 素材、A1 配音、A2 配乐，片段依次滑进来，播放头走 */
const X30: HdPainter = (c, b, d, e) => {
  const inner = cardFrame(c, b, e, d.title || '多轨时间线', 'win')
  const fs = fsOf(b, e, 0.85)
  const names = list(d.items, ['V2', 'V1', 'A1', 'A2'])
  const ts = tracks(c, inner, e, names, fs)
  ts.forEach((tb, i) => {
    const name = names[i] ?? ''
    const k = ease(prog(e.t, 0.2 + i * 0.25, 0.5))
    const audio = name.startsWith('A')
    const clipsN = audio ? 1 : name === 'V2' ? 3 : 2
    for (let j = 0; j < clipsN; j++) {
      const span = audio ? [0, i === ts.length - 1 ? 1 : 0.92] : name === 'V2' ? [0.12 + j * 0.3, 0.12 + j * 0.3 + 0.18] : [j * 0.5, j * 0.5 + 0.49]
      const x0 = tb.x + tb.w * (span[0] as number) + (1 - k) * tb.w
      const sb = { x: x0 + 2, y: tb.y + 3, w: tb.w * ((span[1] as number) - (span[0] as number)) - 4, h: tb.h - 6 }
      if (sb.x > tb.x + tb.w) continue
      c.save()
      c.beginPath()
      c.rect(tb.x, tb.y, tb.w, tb.h)
      c.clip()
      hdBox(c, sb, e, { fill: audio ? (i === ts.length - 1 ? '#d7ecdf' : '#e6dff6') : name === 'V2' ? e.th.yellow : e.th.blue, r: fs * 0.2, shadow: 0.2, lw: e.lw * 0.6 })
      if (audio) wave(c, inset(sb, 3), e, i === ts.length - 1 ? '#3c9a5f' : '#6e6480')
      else hdLine(c, name === 'V2' ? `素材${j + 1}` : '口播', sb.x + fs * 0.3, sb.y + sb.h / 2, Math.min(fs * 0.75, sb.h * 0.45), e, { maxW: sb.w - fs * 0.4 })
      c.restore()
    }
  })
  const first = ts[0] as Box
  const lastT = ts[ts.length - 1] as Box
  playhead(c, first.x + first.w * ((e.time * 0.08) % 1), first.y, lastT.y + lastT.h, e, fs)
}
/** X31 B-roll 自动匹配：一句话 → 搜素材 → 选中的那张落到 V2 */
const X31: HdPainter = (c, b, d, e) => {
  const inner = cardFrame(c, b, e, d.title || 'B-roll 自动配', 'plain')
  const fs = fsOf(b, e, 0.9)
  const say = d.note || '“去法国旅行两周”'
  hdBox(c, { x: inner.x, y: inner.y, w: inner.w, h: fs * 2 }, e, { fill: '#ffffff', r: fs, shadow: 0.3, lw: e.lw * 0.8 })
  icon(c, 'search', inner.x + fs, inner.y + fs, fs * 0.4, e)
  hdLine(c, say, inner.x + fs * 1.8, inner.y + fs, fs, e, { maxW: inner.w - fs * 2.2, font: e.body })
  const grid = { x: inner.x, y: inner.y + fs * 2.6, w: inner.w, h: inner.h * 0.5 - fs * 2.6 }
  const cs = cols(grid, 3, fs * 0.5)
  const pick = 1
  const k = ease(prog(e.t, 1.3, 0.6))
  cs.forEach((cb, i) => {
    const kk = back(prog(e.t, 0.4 + i * 0.15, 0.3))
    const tb = { x: cb.x, y: cb.y, w: cb.w, h: Math.min(cb.h, cb.w * 0.62) }
    if (i === pick && k > 0) return
    grow(c, tb.x + tb.w / 2, tb.y + tb.h / 2, kk, () => thumbArt(c, tb, e, 150 + i, { r: 4, person: i !== 1, side: 'left', gray: k > 0.5 }))
  })
  const [v2, v1] = tracks(c, { x: inner.x, y: inner.y + inner.h * 0.62, w: inner.w, h: inner.h * 0.38 }, e, ['V2', 'V1'], fs) as [Box, Box]
  hdBox(c, { x: v1.x + 3, y: v1.y + 3, w: v1.w - 6, h: v1.h - 6 }, e, { fill: e.th.blue, r: 3, shadow: 0, lw: e.lw * 0.6 })
  const src = cs[pick] as Box
  const dst = { x: v2.x + v2.w * 0.35, y: v2.y + 3, w: v2.w * 0.3, h: v2.h - 6 }
  const pb = { x: lerp(src.x, dst.x, k), y: lerp(src.y, dst.y, k), w: lerp(src.w, dst.w, k), h: lerp(Math.min(src.h, src.w * 0.62), dst.h, k) }
  thumbArt(c, pb, e, 151, { r: 4, person: false })
  if (k > 0.05 && k < 1) arrow(c, src.x + src.w / 2, src.y + src.h, dst.x + dst.w / 2, dst.y, e, { bend: 0.2, head: fs * 0.3, k: 1 })
  if (k >= 1) scribbleRing(c, inset(dst, -fs * 0.25), e, e.th.red, prog(e.t, 1.9, 0.4), e.lw * 0.8)
}
/** X32 节拍卡点：一排节拍点，剪点吸到节拍上 */
const X32: HdPainter = (c, b, d, e) => {
  const inner = cardFrame(c, b, e, d.title || '剪点对齐节拍', 'plain')
  const fs = fsOf(b, e, 0.9)
  const [v1, a1] = tracks(c, { x: inner.x, y: inner.y + fs * 0.8, w: inner.w, h: inner.h - fs * 0.8 }, e, ['V1', '音乐'], fs) as [Box, Box]
  const beats = 8
  const k = ease(prog(e.t, 0.8, 0.8))
  wave(c, inset(a1, 3), e, '#3c9a5f')
  for (let i = 1; i < beats; i++) {
    const bx = a1.x + (a1.w * i) / beats
    const pulse = Math.max(0, 1 - ((e.time * 2 - i * 0.25) % 2))
    c.save()
    c.fillStyle = e.th.red
    c.beginPath()
    c.arc(bx, a1.y - fs * 0.3, fs * (0.16 + pulse * 0.12), 0, PI * 2)
    c.fill()
    c.restore()
  }
  const raw = [0.17, 0.41, 0.58, 0.83]
  let x0 = v1.x
    ;[...raw, 1].forEach((cut, i) => {
      const snap = Math.round(cut * beats) / beats
      const cx = v1.x + v1.w * (i === raw.length ? 1 : lerp(cut, snap, k))
      hdBox(c, { x: x0 + 2, y: v1.y + 3, w: Math.max(2, cx - x0 - 4), h: v1.h - 6 }, e, { fill: accOf(e, i), r: 3, shadow: 0.2, lw: e.lw * 0.6 })
      x0 = cx
    })
  if (k >= 1) hdLine(c, '卡上了', inner.x + inner.w - fs * 0.2, inner.y + fs * 0.3, fs, e, { align: 'right', color: e.th.red })
}
/** X33 关键帧：曲线上几个菱形关键帧，一个点沿曲线走，旁边方块跟着放大 */
const X33: HdPainter = (c, b, d, e) => {
  const inner = cardFrame(c, b, e, d.title || '关键帧动画', 'win')
  const fs = fsOf(b, e, 0.9)
  const plot = { x: inner.x + fs * 0.5, y: inner.y + fs * 0.4, w: inner.w * 0.62, h: inner.h - fs * 1.2 }
  inkStroke(c, polyShape([{ x: plot.x, y: plot.y }, { x: plot.x, y: plot.y + plot.h }, { x: plot.x + plot.w, y: plot.y + plot.h }], false, e, e.seed, 0.3), e, e.th.ink, e.lw * 0.7)
  const f = (u: number): number => 1 - (0.5 - 0.5 * Math.cos(u * PI)) * 0.85
  const pts = Array.from({ length: 30 }, (_, i) => ({ x: plot.x + (plot.w * i) / 29, y: plot.y + plot.h * f(i / 29) }))
  inkStroke(c, polyShape(pts, false, e, e.seed + 1, 0.2), e, e.th.blue, e.lw * 1.2)
  for (const u of [0, 0.5, 1]) {
    const x = plot.x + plot.w * u
    const y = plot.y + plot.h * f(u)
    const dm = polyShape([{ x, y: y - fs * 0.4 }, { x: x + fs * 0.4, y }, { x, y: y + fs * 0.4 }, { x: x - fs * 0.4, y }], true, e, e.seed + u * 9, 0.2)
    inkFill(c, dm, e.th.yellow, e)
    inkStroke(c, dm, e, e.th.ink, e.lw * 0.7)
  }
  const u = (e.time * 0.4) % 1
  const px = plot.x + plot.w * u
  const py = plot.y + plot.h * f(u)
  const dot = ellShape(px, py, fs * 0.25, fs * 0.25, e, e.seed + 5)
  inkFill(c, dot, e.th.red, e)
  const side = { x: plot.x + plot.w + fs, y: inner.y, w: inner.x + inner.w - plot.x - plot.w - fs, h: inner.h }
  const s = Math.min(side.w, side.h) * (0.35 + 0.55 * (1 - f(u)))
  hdBox(c, { x: side.x + (side.w - s) / 2, y: side.y + (side.h - s) / 2, w: s, h: s }, e, { fill: e.th.green, r: s * 0.12 })
}
/** X34 导出进度：进度条一点点走满，下面格式小标签，最后打勾 */
const X34: HdPainter = (c, b, d, e) => {
  const inner = cardFrame(c, b, e, d.title || '导出成片', 'win')
  const fs = fsOf(b, e, 1)
  const chips = list(d.items, ['1080×1920', '30 fps', '硬件编码'])
  const k = clamp01(prog(e.t, 0.3, 2.2))
  const bar = { x: inner.x, y: inner.y + inner.h * 0.3, w: inner.w, h: fs * 1.6 }
  const sh = hdBox(c, bar, e, { fill: '#ffffff', r: bar.h / 2, shadow: 0.4 })
  c.save()
  c.clip(sh.p)
  c.fillStyle = e.th.green
  c.fillRect(bar.x, bar.y, bar.w * k, bar.h)
  hatch(c, { x: bar.x, y: bar.y, w: bar.w * k, h: bar.h }, 'rgba(0,0,0,0.15)', e)
  c.restore()
  inkStroke(c, sh, e)
  hdLine(c, k < 1 ? `${Math.round(k * 100)}%` : '完成', inner.x + inner.w / 2, bar.y - fs * 0.9, fs * 1.4, e, { align: 'center', color: k < 1 ? e.th.ink : e.th.green })
  if (k >= 1) grow(c, inner.x + inner.w - fs, bar.y - fs * 0.9, back(prog(e.t, 2.5, 0.3)), () => icon(c, 'check', inner.x + inner.w - fs, bar.y - fs * 0.9, fs * 0.8, e))
  let x = inner.x
  chips.forEach((t, i) => {
    const pb = pill(c, t, x, bar.y + bar.h + fs * 1.6, fs * 0.8, accOf(e, i), e, 'left', { maxW: inner.w / chips.length })
    x = pb.x + pb.w + fs * 0.5
  })
}
/** X35 剪辑工作流节点：转写 → 粗剪 → 字幕 → 包装 → 导出，亮灯一路传过去 */
const X35: HdPainter = (c, b, d, e) => {
  const steps = list(d.items, ['转写', '粗剪', '字幕', '包装', '导出'])
  const fs = fsOf(b, e, 0.95)
  const wide = b.w > b.h
  const area = d.title ? { x: b.x, y: b.y + fs * 1.8, w: b.w, h: b.h - fs * 1.8 } : b
  if (d.title) hdLine(c, d.title, b.x, b.y + fs * 0.7, fs * 1.2, e, { maxW: b.w })
  const n = steps.length
  const cells = wide ? cols(area, n, fs * 1.2) : rows(area, n, fs * 0.7)
  const on = Math.floor(Math.max(0, e.t - 0.3) / 0.45)
  cells.forEach((cb, i) => {
    const s = wide ? Math.min(cb.w, cb.h * 0.8) : Math.min(cb.h, cb.w)
    const cx = cb.x + cb.w / 2
    const cy = cb.y + cb.h / 2
    const lit = i <= on
    grow(c, cx, cy, back(prog(e.t, i * 0.12, 0.3)), () => {
      const nb = wide ? { x: cx - s / 2, y: cy - s / 2, w: s, h: s } : { x: cb.x, y: cb.y, w: cb.w, h: cb.h }
      hdBox(c, nb, e, { fill: lit ? accOf(e, i) : '#ffffff', r: Math.min(nb.w, nb.h) * 0.25 })
      hdLine(c, steps[i] ?? '', nb.x + nb.w / 2, nb.y + nb.h / 2, Math.min(fs * 1.1, nb.h * 0.36), e, { align: 'center', maxW: nb.w * 0.86 })
    })
    const nx = cells[i + 1]
    if (!nx) return
    if (wide) arrow(c, cx + s / 2 + fs * 0.1, cy, nx.x + nx.w / 2 - s / 2 - fs * 0.1, cy, e, { k: i < on ? 1 : 0.35, bend: 0, head: fs * 0.3 })
    else arrow(c, cx, cb.y + cb.h + fs * 0.05, cx, nx.y - fs * 0.05, e, { k: i < on ? 1 : 0.35, bend: 0, head: fs * 0.3 })
  })
}
/** X36 提示词：输入框里的提示词，几个关键部分（角色 / 任务 / 格式）被不同颜色框出来，再出一张结果卡 */
const X36: HdPainter = (c, b, d, e) => {
  const inner = cardFrame(c, b, e, d.title || '好提示词的结构', 'win')
  const fs = fsOf(b, e, 0.95)
  const parts = list(d.items, ['你是旅行规划师=角色', '帮我规划两周法国行程=任务', '按天列成表格=格式'])
  rows({ ...inner, h: inner.h * 0.72 }, parts.length, fs * 0.4).forEach((r, i) => {
    const { k: txt, v: tag } = kv(parts[i] ?? '')
    const kk = prog(e.t, itemAt(i, 0.3, 0.45), 0.4)
    const s = hdLine(c, txt, r.x, r.y + r.h / 2, fs, e, { maxW: r.w * 0.7, font: e.body })
    const w = Math.min(r.w * 0.7, charsW(c, chars(txt), s, e.body))
    if (kk > 0) {
      marker(c, { x: r.x - fs * 0.15, y: r.y + r.h / 2 - fs * 0.6, w: w + fs * 0.3, h: fs * 1.2 }, accOf(e, i), kk, 0.45)
      pill(c, tag || '要点', r.x + r.w, r.y + r.h / 2, fs * 0.75, accOf(e, i), e, 'right')
    }
  })
  const kk = prog(e.t, 1.8, 0.4)
  if (kk > 0) {
    const rb = { x: inner.x + inner.w * 0.1, y: inner.y + inner.h * 0.76, w: inner.w * 0.8, h: inner.h * 0.24 }
    c.save()
    c.globalAlpha *= kk
    hdBox(c, rb, e, { fill: '#dff2e5', r: fs * 0.4, shadow: 0.4, lw: e.lw * 0.8 })
    hdLine(c, d.note || '→ 一份按天排好的行程表', rb.x + rb.w / 2, rb.y + rb.h / 2, fs, e, { align: 'center', maxW: rb.w * 0.9 })
    c.restore()
  }
}
/** X37 模型选择：几张模型卡，开关一张张拨开，最后一张被圈出 */
const X37: HdPainter = (c, b, d, e) => {
  const models = list(d.items, ['通用聊天=问答、写作、规划', '搜索研究=新闻、资料', '笔记学习=读文档、做笔记', '专业工具=按你的工作挑'])
  const fs = fsOf(b, e, 0.9)
  const pick = clamp(Math.round(num(d.value || '1')) - 1, 0, models.length - 1)
  const area = d.title ? { x: b.x, y: b.y + fs * 1.8, w: b.w, h: b.h - fs * 1.8 } : b
  if (d.title) hdLine(c, d.title, b.x, b.y + fs * 0.7, fs * 1.2, e, { maxW: b.w })
  const two = area.w > area.h * 0.9
  const cc = two ? 2 : 1
  const rr = Math.ceil(models.length / cc)
  rows(area, rr, fs * 0.6).forEach((r, ri) => cols(r, cc, fs * 0.6).forEach((cb, j) => {
    const i = ri * cc + j
    if (!models[i]) return
    const { k: name, v: desc } = kv(models[i] ?? '')
    grow(c, cb.x + cb.w / 2, cb.y + cb.h / 2, back(prog(e.t, itemAt(i, 0.2, 0.3), 0.3)), () => {
      hdBox(c, cb, e, { fill: i === pick ? '#fff6d6' : '#ffffff', r: fs * 0.4 })
      icon(c, ['bulb', 'search', 'film', 'star'][i % 4] as string, cb.x + fs * 1.1, cb.y + cb.h / 2, Math.min(fs * 0.7, cb.h * 0.25), e, accOf(e, i))
      hdLine(c, name, cb.x + fs * 2.1, cb.y + cb.h * 0.36, fs, e, { maxW: cb.w - fs * 4.4 })
      hdLine(c, desc, cb.x + fs * 2.1, cb.y + cb.h * 0.7, fs * 0.72, e, { maxW: cb.w - fs * 4.4, color: e.th.muted, font: e.body })
      const on = e.t > itemAt(i, 0.6, 0.3)
      const sw = { x: cb.x + cb.w - fs * 2.2, y: cb.y + cb.h / 2 - fs * 0.45, w: fs * 1.7, h: fs * 0.9 }
      hdBox(c, sw, e, { fill: on ? e.th.green : '#d9d4ca', r: sw.h / 2, shadow: 0, lw: e.lw * 0.7 })
      const knob = ellShape(on ? sw.x + sw.w - sw.h / 2 : sw.x + sw.h / 2, sw.y + sw.h / 2, sw.h * 0.36, sw.h * 0.36, e, e.seed + i)
      inkFill(c, knob, '#ffffff', e)
      inkStroke(c, knob, e, e.th.ink, e.lw * 0.6)
    })
    if (i === pick) scribbleRing(c, inset(cb, -fs * 0.25), e, e.th.red, prog(e.t, 1.6, 0.5), e.lw)
  }))
}
/** X38 智能体拆任务：一个大目标 → 拆成几步，一步步执行打勾 */
const X38: HdPainter = (c, b, d, e) => {
  const goal = d.title || '帮我装修新办公室'
  const steps = list(d.items, ['看办公室照片', '提几种风格', '选定学院风', '找地毯台灯窗帘'])
  const fs = fsOf(b, e, 0.95)
  const gb = { x: b.x + b.w * 0.1, y: b.y, w: b.w * 0.8, h: fs * 2.4 }
  grow(c, gb.x + gb.w / 2, gb.y + gb.h / 2, back(prog(e.t, 0.1, 0.35)), () => {
    hdBox(c, gb, e, { fill: e.th.red, r: fs * 0.5 })
    icon(c, 'star', gb.x + fs * 1, gb.y + gb.h / 2, fs * 0.5, e, e.th.yellow)
    hdLine(c, goal, gb.x + gb.w / 2 + fs * 0.4, gb.y + gb.h / 2, fs * 1.05, e, { align: 'center', maxW: gb.w - fs * 2.6, color: '#ffffff' })
  })
  const area = { x: b.x, y: gb.y + gb.h + fs * 1.2, w: b.w, h: b.h - gb.h - fs * 1.2 }
  rows(area, steps.length, fs * 0.45).forEach((r, i) => {
    const t0 = 0.6 + i * 0.5
    const k = prog(e.t, t0, 0.3)
    if (k <= 0) return
    arrow(c, gb.x + gb.w * 0.2, gb.y + gb.h, r.x + fs * 0.6, r.y + r.h / 2, e, { k, bend: 0.3, head: fs * 0.25, lw: e.lw * 0.6 })
    const sb = { x: r.x + fs * 1.6, y: r.y, w: r.w - fs * 1.6, h: r.h }
    c.save()
    c.globalAlpha *= k
    hdBox(c, sb, e, { fill: '#ffffff', r: fs * 0.35, shadow: 0.4, lw: e.lw * 0.8 })
    hdLine(c, `${i + 1}. ${steps[i] ?? ''}`, sb.x + fs * 0.5, sb.y + sb.h / 2, fs, e, { maxW: sb.w - fs * 2.2, font: e.body })
    if (e.t > t0 + 0.4) icon(c, 'check', sb.x + sb.w - fs * 0.9, sb.y + sb.h / 2, Math.min(fs * 0.55, sb.h * 0.35), e)
    c.restore()
  })
}
/** X39 连接器（MCP）：中间是 AI，周围一圈应用，连线一条条接通、有点在流动 */
const X39: HdPainter = (c, b, d, e) => {
  const apps = list(d.items, ['日历', '邮箱', '表格', '笔记', '聊天', '代码库'])
  const fs = fsOf(b, e, 0.9)
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  const R = Math.min(b.w * 0.38, b.h * 0.38)
  apps.forEach((a, i) => {
    const ang = -PI / 2 + (i / apps.length) * PI * 2
    const px = cx + Math.cos(ang) * R
    const py = cy + Math.sin(ang) * R
    const k = prog(e.t, itemAt(i, 0.4, 0.25), 0.3)
    if (k > 0) {
      c.save()
      c.setLineDash([e.S * 0.008, e.S * 0.006])
      c.lineDashOffset = -e.time * e.S * 0.04
      c.strokeStyle = accOf(e, i) === e.th.yellow ? e.th.orange : accOf(e, i)
      c.lineWidth = e.lw
      c.beginPath()
      c.moveTo(cx, cy)
      c.lineTo(lerp(cx, px, k), lerp(cy, py, k))
      c.stroke()
      c.restore()
    }
    grow(c, px, py, back(prog(e.t, itemAt(i, 0.15, 0.25), 0.3)), () => pill(c, a, px, py, fs, accOf(e, i), e, 'center', { maxW: b.w * 0.3 }))
  })
  grow(c, cx, cy, back(prog(e.t, 0.05, 0.35)), () => {
    const sh = ellShape(cx, cy, fs * 2.2, fs * 2.2, e, e.seed + 1)
    inkFill(c, sh, e.th.ink, e)
    inkStroke(c, sh, e)
    hdLine(c, d.title || 'AI', cx, cy - fs * 0.25, fs * 1.3, e, { align: 'center', color: '#ffffff', maxW: fs * 3.6 })
    hdLine(c, d.note || 'MCP 连接器', cx, cy + fs * 0.9, fs * 0.6, e, { align: 'center', color: '#ffffff', maxW: fs * 3.8 })
  })
}
/** X40 开源 / 闭源天平：两边盘子放标签，横梁按权重倾斜 */
const X40: HdPainter = (c, b, d, e) => {
  const [lt, rt] = (d.note || '闭源/开源').split('/')
  const L = list(d.items.slice(0, 2), ['性能更强', '功能更多'])
  const Rr = list(d.items.slice(2), ['成本低', '更私密'])
  const fs = fsOf(b, e, 0.95)
  const cx = b.x + b.w / 2
  const top = b.y + b.h * 0.22
  const tilt = Math.sin(e.t * 1.5) * 0.06 * Math.max(0.2, 1 - e.t / 4) + (d.value === 'L' ? 0.08 : d.value === 'R' ? -0.08 : 0)
  const arm = b.w * 0.36
  inkStroke(c, polyShape([{ x: cx, y: top }, { x: cx, y: b.y + b.h - fs * 0.6 }], false, e, e.seed + 1, 0.2), e, e.th.ink, e.lw * 1.4)
  inkStroke(c, polyShape([{ x: cx - fs * 2, y: b.y + b.h - fs * 0.6 }, { x: cx + fs * 2, y: b.y + b.h - fs * 0.6 }], false, e, e.seed + 2, 0.2), e, e.th.ink, e.lw * 1.4)
  const ends = [-1, 1].map((s) => ({ x: cx + Math.cos(tilt) * arm * s, y: top + Math.sin(tilt) * arm * s }))
  inkStroke(c, polyShape([ends[0] as { x: number; y: number }, ends[1] as { x: number; y: number }], false, e, e.seed + 3, 0.2), e, e.th.ink, e.lw * 1.3)
    ;[[L, lt, e.th.blue], [Rr, rt, e.th.green]].forEach(([items, title, col], i) => {
      const p = ends[i] as { x: number; y: number }
      const pw = b.w * 0.36
      const pb = { x: p.x - pw / 2, y: p.y + fs * 1.6, w: pw, h: b.h * 0.42 }
      inkStroke(c, polyShape([{ x: p.x, y: p.y }, { x: pb.x + fs * 0.4, y: pb.y }], false, e, e.seed + 4 + i, 0.2), e, e.th.ink, e.lw * 0.6)
      inkStroke(c, polyShape([{ x: p.x, y: p.y }, { x: pb.x + pb.w - fs * 0.4, y: pb.y }], false, e, e.seed + 6 + i, 0.2), e, e.th.ink, e.lw * 0.6)
      hdBox(c, pb, e, { fill: col as string, r: fs * 0.4 })
      hdLine(c, (title as string) ?? '', pb.x + pb.w / 2, pb.y + fs * 0.9, fs * 1.1, e, { align: 'center', maxW: pb.w * 0.9 })
      rows({ x: pb.x + fs * 0.4, y: pb.y + fs * 1.9, w: pb.w - fs * 0.8, h: pb.h - fs * 2.3 }, Math.max(1, (items as string[]).length), fs * 0.2).forEach((r, j) =>
        hdLine(c, '· ' + ((items as string[])[j] ?? ''), r.x, r.y + r.h / 2, fs * 0.85, e, { maxW: r.w, font: e.body, alpha: prog(e.t, itemAt(j, 0.4 + i * 0.3), 0.3) }))
    })
}
/** X41 占比饼：一个手绘饼图，某一块被拉出来并标注 */
const X41: HdPainter = (c, b, d, e) => {
  const data = list(d.items, ['AI 相关=38', '其他行业=62']).map(kv)
  const total = data.reduce((s, r) => s + (Number.isFinite(r.n) ? r.n : 0), 0) || 1
  const fs = fsOf(b, e, 0.95)
  const wide = b.w > b.h * 1.1
  const r = Math.min(wide ? b.w * 0.3 : b.w * 0.36, b.h * (wide ? 0.42 : 0.3))
  const cx = wide ? b.x + r * 1.15 : b.x + b.w / 2
  const cy = wide ? b.y + b.h / 2 : b.y + r * 1.15
  const k = ease(prog(e.t, 0.2, 1))
  let a0 = -PI / 2
  data.forEach((row, i) => {
    const span = ((Number.isFinite(row.n) ? row.n : 0) / total) * PI * 2 * k
    const pull = i === 0 ? fs * 0.5 * ease(prog(e.t, 1.3, 0.4)) : 0
    const mid = a0 + span / 2
    const ox = Math.cos(mid) * pull
    const oy = Math.sin(mid) * pull
    const pts = [{ x: cx + ox, y: cy + oy }, ...Array.from({ length: 24 }, (_, j) => ({ x: cx + ox + Math.cos(a0 + (span * j) / 23) * r, y: cy + oy + Math.sin(a0 + (span * j) / 23) * r }))]
    const sh = polyShape(pts, true, e, e.seed + i, 0.25)
    inkFill(c, sh, i === 0 ? e.th.red : accOf(e, i + 1), e)
    inkStroke(c, sh, e)
    a0 += span
  })
  const lb = wide ? { x: cx + r * 1.4, y: b.y + b.h * 0.2, w: b.x + b.w - cx - r * 1.4, h: b.h * 0.6 } : { x: b.x, y: cy + r * 1.3, w: b.w, h: b.y + b.h - cy - r * 1.3 }
  rows(lb, data.length, fs * 0.3).forEach((rr, i) => {
    const row = data[i]
    if (!row) return
    const dot = ellShape(rr.x + fs * 0.4, rr.y + rr.h / 2, fs * 0.3, fs * 0.3, e, e.seed + i + 9)
    inkFill(c, dot, i === 0 ? e.th.red : accOf(e, i + 1), e)
    hdLine(c, `${row.k} ${rolling(row.v, k)}%`, rr.x + fs * 1.1, rr.y + rr.h / 2, fs, e, { maxW: rr.w - fs * 1.2 })
  })
  if (d.title) hdLine(c, d.title, b.x, b.y + fs * 0.6, fs * 0.9, e, { maxW: b.w * 0.5, color: e.th.muted })
}
/** X42 80/20：上面一条 20% 的投入，下面一条 80% 的结果，连线把两段对上 */
const X42: HdPainter = (c, b, d, e) => {
  const [p, q] = (d.value || '20/80').split('/').map((x) => clamp(num(x), 1, 99))
  const [lt, rt] = (d.note || '投入/结果').split('/')
  const fs = fsOf(b, e, 1)
  const area = d.title ? { x: b.x, y: b.y + fs * 1.8, w: b.w, h: b.h - fs * 1.8 } : b
  if (d.title) hdLine(c, d.title, b.x, b.y + fs * 0.7, fs * 1.2, e, { maxW: b.w })
  const lab = fs * 3.2
  const [r0, r1] = rows(area, 2, area.h * 0.3) as [Box, Box]
  const k = ease(prog(e.t, 0.3, 0.9))
    ;[[r0, lt, p ?? 20], [r1, rt, q ?? 80]].forEach(([r, name, hot], i) => {
      const rb = r as Box
      const h = Math.min(rb.h, fs * 2.2)
      const bar = { x: rb.x + lab, y: rb.y + (rb.h - h) / 2, w: rb.w - lab, h }
      hdLine(c, (name as string) ?? '', rb.x, bar.y + h / 2, fs, e, { maxW: lab - fs * 0.3 })
      const sh = hdBox(c, bar, e, { fill: '#ffffff', r: h * 0.2, shadow: 0.4 })
      const hw = (bar.w * (hot as number)) / 100
      c.save()
      c.clip(sh.p)
      c.fillStyle = e.th.red
      c.fillRect(bar.x, bar.y, hw * k, bar.h)
      hatch(c, { x: bar.x, y: bar.y, w: hw * k, h: bar.h }, 'rgba(0,0,0,0.18)', e)
      c.restore()
      inkStroke(c, sh, e)
      hdLine(c, `${Math.round((hot as number) * k)}%`, bar.x + Math.max(hw * k, fs * 1.6) - fs * 0.3, bar.y + h / 2, fs * 1.05, e, { align: 'right', color: '#ffffff' })
      void i
    })
  const kk = prog(e.t, 1.3, 0.5)
  if (kk > 0) {
    const b0 = { x: r0.x + lab, w: r0.w - lab }
    const y0 = r0.y + r0.h / 2 + Math.min(r0.h, fs * 2.2) / 2
    const y1 = r1.y + r1.h / 2 - Math.min(r1.h, fs * 2.2) / 2
    arrow(c, b0.x + (b0.w * (p ?? 20)) / 200, y0 + fs * 0.1, b0.x + (b0.w * (q ?? 80)) / 200, y1 - fs * 0.1, e, { k: kk, bend: -0.2, head: fs * 0.3 })
  }
}
/** X43 复利曲线：每天好 1% 的曲线一路翘上去，旁边一条平线对照 */
const X43: HdPainter = (c, b, d, e) => {
  const inner = cardFrame(c, b, e, d.title || '每天好一点点', 'plain')
  const fs = fsOf(b, e, 0.85)
  const rate = (num(d.value || '1') || 1) / 100
  const plot = { x: inner.x + fs * 0.4, y: inner.y + fs * 0.4, w: inner.w - fs * 4.8, h: inner.h - fs * 1.4 }
  inkStroke(c, polyShape([{ x: plot.x, y: plot.y }, { x: plot.x, y: plot.y + plot.h }, { x: plot.x + plot.w, y: plot.y + plot.h }], false, e, e.seed, 0.3), e, e.th.ink, e.lw * 0.7)
  const k = prog(e.t, 0.3, 1.6)
  const n = 40
  const top = (1 + rate) ** 365
  const cur = (i: number): { x: number; y: number } => {
    const day = (365 * i) / n
    return { x: plot.x + (plot.w * i) / n, y: plot.y + plot.h - (plot.h * 0.9 * ((1 + rate) ** day - 1)) / (top - 1) }
  }
  const m = Math.max(2, Math.ceil(n * k))
  inkStroke(c, polyShape(Array.from({ length: m }, (_, i) => cur(i)), false, e, e.seed + 2, 0.2), e, e.th.red, e.lw * 1.4)
  c.save()
  c.setLineDash([e.S * 0.01, e.S * 0.008])
  c.strokeStyle = e.th.muted
  c.lineWidth = e.lw * 0.8
  c.beginPath()
  c.moveTo(plot.x, plot.y + plot.h * 0.98)
  c.lineTo(plot.x + plot.w * k, plot.y + plot.h * 0.98)
  c.stroke()
  c.restore()
  const [a, z] = list(d.items, ['每天进步 1%', '原地不动'])
  if (k >= 1) {
    const end = cur(n)
    star(c, end.x, end.y, fs * 0.5, e.th.yellow, e, back(prog(e.t, 1.9, 0.3)))
    hdLine(c, a ?? '', end.x + fs * 0.6, end.y + fs * 0.8, fs * 0.85, e, { color: e.th.red, maxW: fs * 4 })
    hdLine(c, z ?? '', plot.x + plot.w + fs * 0.4, plot.y + plot.h - fs * 0.3, fs * 0.8, e, { color: e.th.muted, maxW: fs * 4 })
    hdLine(c, `×${Math.round(top)}`, end.x + fs * 0.6, end.y + fs * 2, fs * 1.1, e, { color: e.th.red, maxW: fs * 4 })
  }
}
/** X44 两个人的一天：两条时间轴，起床 / 上班 / 下班的时间点对着比 */
const X44: HdPainter = (c, b, d, e) => {
  const names = (d.note || '莉莉/萨米').split('/')
  const A = list(d.items.slice(0, 3), ['7:00 起床', '9:00 到岗', '17:00 下班'])
  const B = list(d.items.slice(3), ['8:45 惊醒', '9:30 迟到', '21:00 还在加班'])
  const fs = fsOf(b, e, 0.9)
  rows(b, 2, fs * 1.2).forEach((r, s) => {
    const items = s ? B : A
    const col = s ? e.th.purple : e.th.green
    const lab = fs * 3
    icon(c, 'user', r.x + fs * 0.9, r.y + r.h / 2 - fs * 0.4, fs * 0.7, e, col)
    hdLine(c, names[s] ?? '', r.x + fs * 0.9, r.y + r.h / 2 + fs * 0.9, fs * 0.9, e, { align: 'center', maxW: lab })
    const y = r.y + r.h / 2
    const x0 = r.x + lab
    const x1 = r.x + r.w - fs * 0.3
    const k = prog(e.t, 0.2 + s * 0.4, 0.8)
    inkStroke(c, polyShape([{ x: x0, y }, { x: lerp(x0, x1, k), y }], false, e, e.seed + s, 0.3), e, e.th.ink, e.lw)
    items.forEach((it, i) => {
      const px = x0 + ((x1 - x0) * (i + 0.5)) / items.length
      const kk = back(prog(e.t, 0.4 + s * 0.4 + i * 0.25, 0.3))
      grow(c, px, y, kk, () => {
        const dot = ellShape(px, y, fs * 0.3, fs * 0.3, e, e.seed + i)
        inkFill(c, dot, col, e)
        inkStroke(c, dot, e, e.th.ink, e.lw * 0.7)
      })
      hdLine(c, it, px, y + (i % 2 ? fs * 1.1 : -fs * 1.1), fs * 0.8, e, { align: 'center', maxW: (x1 - x0) / items.length, alpha: clamp01(kk), color: s && i === 2 ? e.th.red : e.th.ink })
    })
  })
}
/** X45 按频率排序：一张表格，行按出现次数重新排好，前几行高亮 */
const X45: HdPainter = (c, b, d, e) => {
  const inner = cardFrame(c, b, e, d.title || '面试题出现次数', 'win')
  const data = list(d.items, ['窗口函数=3', '基础查询=19', '数据库操作=2', '连接 JOIN=14', '过滤 WHERE=11']).map(kv)
  const fs = fsOf(b, e, 0.9)
  const sorted = [...data].sort((a, z) => z.n - a.n)
  const k = ease(prog(e.t, 0.9, 0.8))
  const top = Math.max(1, Math.round(num(d.value || '3')))
  const rs = rows(inner, data.length, fs * 0.25)
  data.forEach((row, i) => {
    const j = sorted.indexOf(row)
    const from = rs[i] as Box
    const to = rs[j] as Box
    const r = { x: from.x, y: lerp(from.y, to.y, k), w: from.w, h: from.h }
    const hot = k >= 1 && j < top
    hdBox(c, r, e, { fill: hot ? '#fff1c2' : '#ffffff', r: fs * 0.2, shadow: 0.2, lw: e.lw * 0.6 })
    hdLine(c, row.k, r.x + fs * 0.5, r.y + r.h / 2, fs * 0.9, e, { maxW: r.w * 0.6, font: e.body })
    const max = sorted[0]?.n || 1
    const bw = (r.w * 0.3 * row.n) / max
    c.save()
    c.fillStyle = hot ? e.th.red : e.th.blue
    c.fillRect(r.x + r.w * 0.62, r.y + r.h * 0.3, bw, r.h * 0.4)
    c.restore()
    hdLine(c, String(row.n), r.x + r.w - fs * 0.3, r.y + r.h / 2, fs * 0.9, e, { align: 'right' })
  })
}
export const HD_TOPIC_PAINTERS2: Record<string, HdPainter> = { X26, X27, X28, X29, X30, X31, X32, X33, X34, X35, X36, X37, X38, X39, X40, X41, X42, X43, X44, X45 }
void ticks
void waveLine
void rnd
void rrShape
void hdPara
