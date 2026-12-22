/** 读书展示 风格1：科普图卡、三物变形、一行字过渡页的画法（参数表在 fxE12PageParams.ts） */
import { effectFont } from './effectFonts'
import type { Ctx } from './fxWgKit'
import { clamp, E } from './motionLib/kit'
import { boolParam, numParam, strParam, type MotionValues } from './motionParams'
import { drawBurstLines, drawGrain, drawKid, drawSprite, E12_GOLD, E12_INK, E12_LEAF, E12_ORANGE, E12_PAPER, hash, popScale, spriteOf, type Sprite } from './fxE12Kit'
import type { Look } from './fxE12Scroll'
import { drawTitle, drawTransitions } from './fxE12Trans'

type R = { n: (k: string, d: number) => number; s: (k: string, d: string) => string; b: (k: string, d: boolean) => boolean; sp: (k: string) => Sprite | null }
const reader = (v: MotionValues, look: Look): R => ({
  n: (k, d) => numParam(v, k, d),
  s: (k, d) => strParam(v, k, d),
  b: (k, d) => boolParam(v, k, d),
  sp: (k) => {
    const p = strParam(v, k, '').trim()
    return p ? spriteOf(look(p)) : null
  },
})

function paperPage(c: Ctx, W: number, H: number, r: R): void {
  c.fillStyle = r.s('paper', E12_PAPER)
  c.fillRect(0, 0, W, H)
  if (!r.b('dots', true)) return
  c.fillStyle = r.s('dotColor', '#E4DCC6')
  const g = Math.min(W, H) * 0.045
  for (let y = g / 2; y < H; y += g) for (let x = g / 2 + ((y / g) % 2 > 1 ? g / 2 : 0); x < W; x += g) {
    c.beginPath()
    c.arc(x, y, g * 0.07, 0, Math.PI * 2)
    c.fill()
  }
}

function heading(c: Ctx, W: number, H: number, r: R, t: number): void {
  const text = r.s('heading', '')
  if (!text) return
  const short = Math.min(W, H)
  const px = short * r.n('headSize', 0.07)
  const align = r.s('headAlign', 'left') as CanvasTextAlign
  let top = H * r.n('headY', 0.07)
  const x = W * r.n('headX', 0.07)
  const kicker = r.s('kicker', '')
  if (kicker) {
    drawTitle(c, kicker, x, top, px * 0.42, { font: r.s('headFont', 'serif'), color: r.s('kickerColor', E12_ORANGE), t, stagger: 0.02, enter: 'fade', align, lineGap: 1.1 })
    top += px * 0.62
  }
  drawTitle(c, text, x, top, px, { font: r.s('headFont', 'serif'), color: r.s('headColor', E12_INK), t: t - 0.1, stagger: 0.06, enter: r.s('headEnter', 'pop'), align, lineGap: 1.16 })
}

function presenter(c: Ctx, W: number, H: number, r: R, t: number, ink: string, squash: number): void {
  if (!r.b('presenter', true)) return
  const lt = t - r.n('whoAt', 0.2)
  if (lt < 0) return
  const h = H * r.n('whoH', 0.36)
  const p = popScale(clamp(lt / 0.5), squash)
  const nod = Math.sin(lt * 7) * r.n('whoBob', 0.02)
  let sx = p.s * p.sx * (1 - nod), sy = p.s * p.sy * (1 + nod)
  const x = W * r.n('whoX', 0.12)
  let y = H * r.n('whoY', 0.9)
  let rot = 0
  const flip = r.b('whoFlip', false)
  // 站着也不闲着：原地小跳 / 呼吸 / 左右摇
  const idle = r.s('whoIdle', 'hop')
  if (lt > 0.5) {
    const ph = lt * 3.4
    if (idle === 'hop') {
      const hop = Math.abs(Math.sin(ph))
      y -= hop * 0.06 * h
      const land = Math.pow(1 - hop, 6) * squash * 0.8
      sx *= 1 + land
      sy *= 1 - land
    } else if (idle === 'breath') { const q = Math.sin(ph) * 0.025; sy *= 1 + q; sx *= 1 - q * 0.6 }
    else if (idle === 'sway') rot = Math.sin(ph * 0.7) * 0.08
  }
  const sp = r.sp('who')
  if (sp) drawSprite(c, sp, x, y, h, { flip, sx, sy, rot })
  else drawKid(c, x, y, h, 0, 1, { flip, sx, sy, ink })
}

/** 没给科普图时画一株程序稻穗 */
function drawPlant(c: Ctx, cx: number, bottom: number, h: number, ink: string): void {
  c.save()
  c.lineWidth = Math.max(1, h * 0.012)
  c.strokeStyle = ink
  c.lineCap = 'round'
  for (let i = -2; i <= 2; i++) {
    c.strokeStyle = E12_LEAF
    c.beginPath()
    c.moveTo(cx + i * h * 0.03, bottom)
    c.quadraticCurveTo(cx + i * h * 0.06, bottom - h * 0.5, cx + i * h * 0.16, bottom - h * (0.62 + (2 - Math.abs(i)) * 0.06))
    c.stroke()
  }
  c.strokeStyle = ink
  c.beginPath()
  c.moveTo(cx, bottom)
  c.quadraticCurveTo(cx + h * 0.05, bottom - h * 0.9, cx + h * 0.3, bottom - h * 0.72)
  c.stroke()
  for (let i = 0; i < 9; i++) {
    const u = i / 8
    drawGrain(c, cx + h * (0.06 + u * 0.24), bottom - h * (0.9 - u * 0.2) + Math.sin(u * 3) * h * 0.02, h * 0.075, E12_GOLD, ink, 0.6 + u)
  }
  c.strokeStyle = ink
  c.beginPath()
  c.moveTo(cx - h * 0.4, bottom)
  c.lineTo(cx + h * 0.4, bottom)
  c.stroke()
  c.restore()
}

type Label = { text: string; x?: number; y?: number; px?: number; py?: number }
/** 「文字@x,y」或「文字@x,y>px,py」（再从标注拉一条引线指到图上 px,py） */
const parseLabels = (raw: string): Label[] => raw.split(/[|｜\n]/).map((s) => s.trim()).filter(Boolean).map((part) => {
  const m = /^(.*?)@\s*(-?[\d.]+)\s*[,，]\s*(-?[\d.]+)\s*(?:>\s*(-?[\d.]+)\s*[,，]\s*(-?[\d.]+))?\s*$/.exec(part)
  if (!m) return { text: part }
  return { text: m[1].trim(), x: Number(m[2]), y: Number(m[3]), ...(m[4] !== undefined ? { px: Number(m[4]), py: Number(m[5]) } : {}) }
})

function leader(c: Ctx, x0: number, y0: number, x1: number, y1: number, px: number, color: string, p: number): void {
  const e = E.out3(clamp(p))
  if (e <= 0) return
  c.save()
  c.strokeStyle = color
  c.fillStyle = color
  c.lineWidth = Math.max(1, px * 0.08)
  c.setLineDash([px * 0.25, px * 0.2])
  c.beginPath()
  c.moveTo(x0, y0)
  c.lineTo(x0 + (x1 - x0) * e, y0 + (y1 - y0) * e)
  c.stroke()
  c.setLineDash([])
  if (e >= 1) {
    c.beginPath()
    c.arc(x1, y1, px * 0.2, 0, Math.PI * 2)
    c.fill()
  }
  c.restore()
}

function label(c: Ctx, text: string, x: number, y: number, px: number, r: R, p: number): void {
  const style = r.s('labelStyle', 'pill')
  c.save()
  c.font = effectFont(r.s('labelFont', 'kuaile'), px)
  const tw = c.measureText(text).width
  const s = E.outBack2(clamp(p))
  c.translate(x, y)
  c.scale(s, s)
  c.lineWidth = Math.max(1, px * 0.08)
  c.strokeStyle = r.s('labelColor', E12_INK)
  if (style === 'pill') {
    c.fillStyle = r.s('labelFill', '#FFFDF6')
    c.beginPath()
    c.roundRect(-tw / 2 - px * 0.5, -px * 0.75, tw + px, px * 1.5, px * 0.75)
    c.fill()
    c.stroke()
  } else if (style === 'tag') {
    c.fillStyle = r.s('labelFill', '#FFFDF6')
    c.beginPath()
    c.arc(0, px * 1.3, px * 0.2, 0, Math.PI * 2)
    c.moveTo(0, px * 1.1)
    c.lineTo(0, px * 0.75)
    c.stroke()
    c.beginPath()
    c.roundRect(-tw / 2 - px * 0.4, -px * 0.75, tw + px * 0.8, px * 1.5, px * 0.2)
    c.fill()
    c.stroke()
  }
  c.fillStyle = r.s('labelColor', E12_INK)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(text, 0, px * 0.05)
  c.restore()
}

export function paintCard(c: Ctx, W: number, H: number, v: MotionValues, t: number, dur: number, look: Look): void {
  const r = reader(v, look)
  const short = Math.min(W, H)
  const ink = r.s('ink', E12_INK)
  const squash = r.n('squash', 0.14)
  paperPage(c, W, H, r)
  const push = 1 + r.n('push', 0.05) * E.io2(clamp(dur > 0 ? t / dur : 0))
  c.save()
  c.translate(W * r.n('imgX', 0.55), H * r.n('imgY', 0.52))
  c.scale(push, push)
  c.translate(-W * r.n('imgX', 0.55), -H * r.n('imgY', 0.52))
  heading(c, W, H, r, t)
  const sp = r.sp('img')
  const aspect = sp ? sp.box.w / Math.max(1, sp.box.h) : 0.9
  let bw = W * r.n('imgW', 0.6), bh = bw / aspect
  const maxH = H * r.n('imgMaxH', 0.66)
  if (bh > maxH) { bh = maxH; bw = bh * aspect }
  const cx = W * r.n('imgX', 0.55), cy = H * r.n('imgY', 0.52)
  const lt = t - r.n('imgAt', 0.15)
  const box = { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh }
  if (lt > 0) {
    const p = clamp(lt / r.n('imgDur', 0.6))
    const mode = r.s('imgEnter', 'pop')
    let sx = 1, sy = 1, dx = 0, alpha = 1
    if (mode === 'pop') { const q = popScale(p, squash); sx = q.s * q.sx; sy = q.s * q.sy }
    else if (mode === 'grow') { sy = E.outBack(p); sx = 0.7 + 0.3 * E.out3(p) }
    else if (mode === 'slide') { dx = (1 - E.out3(p)) * W * 0.6; alpha = clamp(p * 2) }
    else alpha = E.out2(p)
    const br = p >= 1 ? Math.sin((lt - 0.6) * 2) * r.n('breath', 0.01) : 0
    sx *= 1 + br
    sy *= 1 - br
    if (sp) drawSprite(c, sp, cx + dx, box.y + bh, bh, { sx, sy, alpha })
    else {
      c.save()
      c.globalAlpha *= alpha
      c.translate(cx + dx, box.y + bh)
      c.scale(sx, sy)
      drawPlant(c, 0, 0, bh, ink)
      c.restore()
    }
  }
  const labels = parseLabels(r.s('labels', '种子|发芽|秧苗|分蘖|抽穗|成熟'))
  const lpx = short * r.n('labelSize', 0.036)
  labels.forEach((item, i) => {
    const lt2 = t - r.n('labelStart', 0.9) - i * r.n('labelGap', 0.45)
    if (lt2 <= 0) return
    const x = item.x !== undefined ? box.x + box.w * item.x : box.x + box.w * ((i + 0.5) / labels.length)
    const y = item.y !== undefined ? box.y + box.h * item.y : box.y + box.h * (1 + r.n('labelRow', 0.06)) + lpx
    if (item.px !== undefined && item.py !== undefined) leader(c, x, y, box.x + box.w * item.px, box.y + box.h * item.py, lpx, r.s('labelColor', E12_INK), (lt2 - 0.15) / 0.35)
    const bob = Math.sin(t * 2.6 + i * 1.3) * r.n('labelBob', 0.1) * lpx * clamp(lt2 - 0.35)
    label(c, item.text, x, y + bob, lpx, r, lt2 / 0.35)
  })
  const badge = r.s('badge', '')
  const bt = t - r.n('badgeAt', 1.6)
  if (badge && bt > 0) {
    const px = short * r.n('badgeSize', 0.12)
    const q = popScale(clamp(bt / 0.5), squash * 1.5)
    c.save()
    c.translate(W * r.n('badgeX', 0.84), H * r.n('badgeY', 0.3))
    c.rotate(((r.n('badgeTilt', -6) + Math.sin(bt * 2.4) * r.n('badgeWiggle', 3) * clamp(bt - 0.5)) * Math.PI) / 180)
    c.scale(q.s * q.sx, q.s * q.sy)
    c.font = effectFont(r.s('badgeFont', 'serif'), px)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.lineWidth = px * 0.16
    c.strokeStyle = r.s('paper', E12_PAPER)
    c.lineJoin = 'round'
    c.strokeText(badge, 0, 0)
    c.fillStyle = r.s('badgeColor', E12_ORANGE)
    c.fillText(badge, 0, 0)
    const note = r.s('badgeNote', '')
    if (note) {
      c.font = effectFont(r.s('badgeFont', 'serif'), px * 0.3)
      c.fillStyle = r.s('labelColor', E12_INK)
      c.fillText(note, 0, px * 0.78)
    }
    c.restore()
  }
  c.restore()
  presenter(c, W, H, r, t, ink, squash)
  drawTransitions(c, W, H, t, dur, v)
}

export function paintMorph(c: Ctx, W: number, H: number, v: MotionValues, t: number, dur: number, look: Look): void {
  const r = reader(v, look)
  const short = Math.min(W, H)
  const ink = r.s('ink', E12_INK)
  paperPage(c, W, H, r)
  heading(c, W, H, r, t)
  const count = Math.round(clamp(r.n('count', 3), 2, 3))
  const size = H * r.n('size', 0.34)
  const cy = H * r.n('y', 0.5)
  const first = r.n('first', 0.3), step = r.n('step', 1.6)
  const squash = r.n('squash', 0.2), spin = (r.n('spin', 12) * Math.PI) / 180
  const layout = r.s('layout', 'row')
  const column = layout === 'column'
  const row = layout === 'row' || column
  const spread = (column ? H : W) * r.n('spread', 0.72)
  const fills = ['#E8B23A', '#C9A26B', '#FBF8F0']
  const lineAt = (i: number): number => (column ? H : W) / 2 - spread / 2 + (spread * i) / Math.max(1, count - 1)
  const xs = Array.from({ length: count }, (_, i) => (column ? W * 0.42 : layout === 'row' ? lineAt(i) : W / 2))
  const ys = Array.from({ length: count }, (_, i) => (column ? lineAt(i) : cy))
  const lpx = short * r.n('labelSize', 0.05)
  const npx = short * r.n('noteSize', 0.032)
  const arrowColor = r.s('arrow', E12_ORANGE)
  for (let i = 0; i < count; i++) {
    const at = first + i * step
    const lt = t - at
    if (lt < 0) continue
    // 同一个位置变身：下一样出来时这一样压扁消失
    if (!row && i < count - 1 && t > at + step + 0.25) continue
    let exitS = 1
    if (!row && i < count - 1 && t > at + step - 0.05) exitS = 1 - E.in2(clamp((t - (at + step - 0.05)) / 0.3))
    const q = popScale(clamp(lt / 0.55), squash)
    const rot = (1 - clamp(lt / 0.55)) * spin * (i % 2 ? -1 : 1) + Math.sin(t * 2.6 + i * 1.7) * ((r.n('idle', 4) * Math.PI) / 180) * clamp(lt - 0.55)
    if (exitS >= 1) drawBurstLines(c, xs[i], ys[i] - size * 0.1, size * 0.55, Math.round(r.n('pops', 5)), arrowColor, (lt - 0.15) / 0.5, short * 0.006)
    const bottom = ys[i] + size / 2
    const sp = r.sp('i' + (i + 1))
    const sx = q.s * q.sx * (exitS < 1 ? 1 + (1 - exitS) * squash * 2 : 1) * exitS
    const sy = q.s * q.sy * exitS
    if (sp) drawSprite(c, sp, xs[i], bottom, size, { sx, sy, rot })
    else {
      c.save()
      c.translate(xs[i], bottom)
      c.rotate(rot)
      c.scale(sx, sy)
      drawGrain(c, 0, -size / 2, size, fills[i], ink, -0.5)
      c.restore()
    }
    const name = r.s('l' + (i + 1), ['稻谷', '糙米', '白米'][i])
    if (name && exitS > 0.5) {
      const np = popScale(clamp((lt - 0.25) / 0.4), squash)
      if (np.s > 0) {
        c.save()
        c.font = effectFont(r.s('labelFont', 'serif'), lpx)
        c.fillStyle = r.s('labelColor', E12_INK)
        const nx = column ? xs[i] + size * 0.62 : xs[i], ny = column ? ys[i] : bottom + lpx * 1.1
        c.translate(nx, ny)
        c.scale(np.s * np.sx, np.s * np.sy)
        c.textAlign = column ? 'left' : 'center'
        c.textBaseline = 'middle'
        c.fillText(name, 0, 0)
        c.restore()
      }
    }
    const note = i > 0 ? r.s('n' + i, ['', '剥掉外壳', '碾掉米糠'][i]) : ''
    if (i > 0 && (note || (row && r.b('arrows', true)))) {
      const p = clamp((lt + 0.2) / 0.4)
      // 箭头从上一样指到这一样：横排在两样之间，竖排在两样之间往下，原地变身画在左上方
      const a0 = column ? { x: xs[i], y: ys[i - 1] + size * 0.56 } : row ? { x: xs[i - 1] + size * 0.42, y: cy } : { x: W / 2 - size * 0.9, y: cy - size * 0.62 }
      const a1 = column ? { x: xs[i], y: ys[i] - size * 0.56 } : row ? { x: xs[i] - size * 0.42, y: cy } : { x: W / 2 - size * 0.62, y: cy - size * 0.62 }
      c.save()
      c.globalAlpha = p
      c.strokeStyle = arrowColor
      c.fillStyle = arrowColor
      c.lineWidth = Math.max(1, short * 0.008)
      c.lineCap = 'round'
      if (row && r.b('arrows', true)) {
        const e = E.out3(p)
        const ex = a0.x + (a1.x - a0.x) * e, ey = a0.y + (a1.y - a0.y) * e
        const len = Math.max(1, Math.hypot(a1.x - a0.x, a1.y - a0.y))
        const ux = (a1.x - a0.x) / len, uy = (a1.y - a0.y) / len
        c.beginPath()
        c.moveTo(a0.x, a0.y)
        c.quadraticCurveTo((a0.x + ex) / 2 + uy * size * 0.12, (a0.y + ey) / 2 - ux * size * 0.12, ex, ey)
        c.stroke()
        const hs = short * 0.024
        c.beginPath()
        c.moveTo(ex, ey)
        c.lineTo(ex - ux * hs - uy * hs * 0.75, ey - uy * hs + ux * hs * 0.75)
        c.lineTo(ex - ux * hs + uy * hs * 0.75, ey - uy * hs - ux * hs * 0.75)
        c.closePath()
        c.fill()
      }
      if (note && (row || t < at + step + 0.25 || i === count - 1)) {
        c.font = effectFont(r.s('labelFont', 'serif'), npx)
        if (column) {
          c.textAlign = 'left'
          c.textBaseline = 'middle'
          c.fillText(note, a0.x + size * 0.3, (a0.y + a1.y) / 2)
        } else {
          c.textAlign = 'center'
          c.textBaseline = 'bottom'
          c.fillText(note, row ? (a0.x + a1.x) / 2 : W / 2, row ? cy - size * 0.14 : cy - size * 0.66)
        }
      }
      c.restore()
    }
  }
  drawTransitions(c, W, H, t, dur, v)
}

export function paintLine(c: Ctx, W: number, H: number, v: MotionValues, t: number, dur: number, look: Look): void {
  const r = reader(v, look)
  const short = Math.min(W, H)
  const ink = r.s('ink', E12_INK)
  paperPage(c, W, H, r)
  const text = r.s('text', '春天，从一粒种子开始。')
  const px = short * r.n('size', 0.06)
  const align = r.s('align', 'center') as CanvasTextAlign
  const x = W * r.n('textX', 0.5), top = H * r.n('textY', 0.46)
  const lt = t - r.n('at', 0.35)
  const cps = Math.max(1, r.n('cps', 9))
  if (r.b('deco', true)) {
    const dt = t - r.n('decoAt', 0.1)
    if (dt > 0) {
      const h = H * r.n('decoH', 0.14)
      const q = popScale(clamp(dt / 0.5), 0.2)
      const hop = Math.abs(Math.sin(dt * 3.2)) * r.n('decoBob', 0.08) * h
      const land = Math.pow(1 - Math.abs(Math.sin(dt * 3.2)), 8) * 0.12 * (r.n('decoBob', 0.08) > 0 ? 1 : 0)
      const dx = W * r.n('decoX', 0.5), dy = H * r.n('decoY', 0.4) - hop
      const sp = r.sp('decoImg')
      if (sp) drawSprite(c, sp, dx, dy, h, { sx: q.s * q.sx * (1 + land), sy: q.s * q.sy * (1 - land) })
      else {
        c.save()
        c.translate(dx, dy)
        c.scale(q.s * q.sx * (1 + land), q.s * q.sy * (1 - land))
        drawGrain(c, 0, -h / 2, h, '#FBF8F0', ink)
        c.restore()
      }
    }
  }
  if (lt > 0) {
    const bottom = drawTitle(c, text, x, top, px, { font: r.s('font', 'serif'), color: r.s('color', E12_INK), t: lt, stagger: 1 / cps, enter: r.s('enter', 'type'), align, lineGap: 1.2 })
    if (r.b('underline', true)) {
      const chars = [...text.replace(/[|｜\n]/g, '')].length
      const p = clamp((lt - chars / cps) / 0.5)
      if (p > 0) {
        c.save()
        c.font = effectFont(r.s('font', 'serif'), px)
        const lines = text.split(/[|｜\n]/)
        const widest = Math.max(...lines.map((s) => c.measureText(s).width))
        const x0 = align === 'left' ? x : align === 'right' ? x - widest : x - widest / 2
        c.strokeStyle = r.s('lineColor', E12_ORANGE)
        c.lineWidth = Math.max(1, px * 0.09)
        c.lineCap = 'round'
        c.beginPath()
        const y = bottom + px * 0.32
        const end = x0 + widest * E.out3(p)
        c.moveTo(x0, y)
        for (let xx = x0; xx <= end; xx += px * 0.4) c.lineTo(xx, y + Math.sin(xx * 0.05 + hash(3)) * px * 0.05)
        c.stroke()
        c.restore()
      }
    }
  }
  drawTransitions(c, W, H, t, dur, v)
}
