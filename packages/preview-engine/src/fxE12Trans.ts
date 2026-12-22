/**
 * 读书展示 风格1：页与页之间的转场（米粒铺满 / 纸色淡入淡出 / 纸页横扫）和四款共用的入出场参数。
 * 上一页「米粒盖满」的最后一帧和下一页「米粒揭开」的第一帧是同一张图，两页接上看不出切点。
 */
import { effectFont } from './effectFonts'
import type { Ctx } from './fxWgKit'
import { clamp, E, P } from './motionLib/kit'
import { numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { E12_INK, E12_PAPER, hash } from './fxE12Kit'

export type TransMode = 'cut' | 'fade' | 'grains' | 'wipe' | 'squash'
const MODES: Array<[string, string]> = [['cut', '直接切'], ['fade', '纸色淡入淡出'], ['grains', '米粒铺满'], ['wipe', '纸页横扫'], ['squash', '整页挤扁换页（伸缩）']]

/** 四款共用：入场、出场、米粒样式、纸色 */
export function transParams(inDefault: TransMode, outDefault: TransMode): MotionParamDef[] {
  const grains = [{ key: 'inMode', is: ['grains'] }, { key: 'outMode', is: ['grains'] }]
  return [
    P.color('paper', '纸色（底色、转场色）', E12_PAPER),
    P.pick('inMode', '入场方式', inDefault, MODES),
    { ...P.num('inDur', '入场用时', 0.7, 0.15, 2, 0.05, '秒', 'anim'), when: [{ key: 'inMode', not: ['cut'] }] },
    P.pick('outMode', '出场方式', outDefault, MODES),
    { ...P.num('outDur', '出场用时', 0.7, 0.15, 2, 0.05, '秒', 'anim'), when: [{ key: 'outMode', not: ['cut'] }] },
    { ...P.num('grainSize', '转场米粒大小（占短边）', 0.3, 0.1, 0.6, 0.01), whenAny: grains },
    { ...P.color('grainFill', '转场米粒颜色', '#FBF8F0'), whenAny: grains },
    { ...P.color('grainInk', '转场米粒描边色', E12_INK), whenAny: grains },
    { ...P.pick('grainDir', '米粒铺开方向', 'center', [['center', '从中间往外鼓'], ['ltr', '从左往右'], ['rtl', '从右往左'], ['random', '到处一起冒']]), whenAny: grains },
  ]
}

/** 米粒铺满：大米粒从起点往外依次鼓出来盖满；揭开时近的先缩走、往外飞（见 drawTransitions） */
function grainField(c: Ctx, w: number, h: number, cover: number, v: MotionValues, entering: boolean): void {
  const short = Math.min(w, h)
  const g = short * numParam(v, 'grainSize', 0.3)
  const fill = strParam(v, 'grainFill', '#FBF8F0'), ink = strParam(v, 'grainInk', E12_INK)
  const dir = strParam(v, 'grainDir', 'center')
  const paper = strParam(v, 'paper', E12_PAPER)
  const cell = g * 0.52
  const cols = Math.ceil(w / cell) + 2, rows = Math.ceil(h / cell) + 2
  const origin = dir === 'ltr' ? { x: 0, y: h * 0.6 } : dir === 'rtl' ? { x: w, y: h * 0.6 } : { x: w / 2, y: h * 0.62 }
  const far = Math.hypot(Math.max(origin.x, w - origin.x), Math.max(origin.y, h - origin.y))
  if (cover >= 0.86) {
    c.save()
    c.globalAlpha = clamp((cover - 0.86) / 0.14)
    c.fillStyle = paper
    c.fillRect(0, 0, w, h)
    c.restore()
  }
  type G = { x: number; y: number; s: number; rot: number; d: number }
  const list: G[] = []
  for (let j = -1; j < rows; j++) for (let i = -1; i < cols; i++) {
    const r = hash(i * 13.7 + j * 71.3)
    const x = (i + (j % 2 ? 0.5 : 0) + (r - 0.5) * 0.6) * cell
    const y = (j + (hash(r * 91) - 0.5) * 0.6) * cell
    const d = dir === 'random' ? r : clamp(Math.hypot(x - origin.x, y - origin.y) / far * 0.85 + r * 0.15)
    list.push({ x, y, s: 0.75 + hash(r * 33) * 0.5, rot: (hash(r * 57) - 0.5) * 2.4, d })
  }
  // 后出来的画在上面
  list.sort((a, b) => a.d - b.d)
  c.save()
  c.lineWidth = Math.max(1, g * 0.022)
  c.strokeStyle = ink
  c.fillStyle = fill
  for (const it of list) {
    // 盖上：近的先鼓出来，带一点过冲；揭开：近的先缩走、往外飞
    const local = clamp((cover * 1.55 - it.d * 0.55 * 1.0) / 1.0)
    let s: number, ox = 0, oy = 0, spin = 0
    if (!entering) {
      s = E.outBack2(clamp(local / 0.55))
      spin = (1 - clamp(local / 0.55)) * 0.6
    } else {
      const q = 1 - local
      s = 1 - E.inBack(clamp(q / 0.6))
      const ux = it.x - origin.x, uy = it.y - origin.y
      const len = Math.max(1, Math.hypot(ux, uy))
      ox = (ux / len) * g * 1.4 * E.in2(clamp(q / 0.6))
      oy = (uy / len) * g * 1.4 * E.in2(clamp(q / 0.6))
      spin = E.in2(clamp(q / 0.6)) * 0.8
    }
    if (s <= 0.01) continue
    const sz = g * it.s * s
    c.beginPath()
    c.ellipse(it.x + ox, it.y + oy, sz * 0.5, sz * 0.36, it.rot + spin, 0, Math.PI * 2)
    c.fill()
    c.stroke()
    // 米粒左上一道浅灰高光，像原画那样有点立体
    c.save()
    c.strokeStyle = '#D9D6CE'
    c.lineWidth = Math.max(1, sz * 0.04)
    c.beginPath()
    c.ellipse(it.x + ox, it.y + oy, sz * 0.36, sz * 0.24, it.rot + spin, Math.PI * 1.1, Math.PI * 1.5)
    c.stroke()
    c.restore()
  }
  c.restore()
}

let squashBuf: HTMLCanvasElement | null = null
/**
 * 整页挤扁换页：出场先往外鼓一下（预备），再横着挤成一条、同时竖着拉长，最后没了；
 * 入场从一条弹开、过冲回来再晃两下。盖满（cover = 1）时两边都只剩纸色，接得上。
 */
function squashPage(c: Ctx, w: number, h: number, cover: number, entering: boolean, paper: string): void {
  if (cover >= 1) {
    c.save()
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.fillStyle = paper
    c.fillRect(0, 0, w, h)
    c.restore()
    return
  }
  const src = c.canvas as HTMLCanvasElement
  if (!src || typeof document === 'undefined') return
  if (!squashBuf) squashBuf = document.createElement('canvas')
  if (squashBuf.width !== src.width || squashBuf.height !== src.height) {
    squashBuf.width = src.width
    squashBuf.height = src.height
  }
  const g = squashBuf.getContext('2d')!
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, squashBuf.width, squashBuf.height)
  g.drawImage(src, 0, 0)
  const u = 1 - cover
  let sx: number, sy: number, rot: number
  if (!entering) {
    sx = Math.max(0, 1 - E.inBack(cover))
    sy = 1 + Math.sin(cover * Math.PI) * 0.14
    rot = Math.sin(cover * Math.PI) * 0.03
  } else {
    sx = Math.max(0, E.outBack2(u))
    sy = 1 + Math.sin(u * Math.PI) * 0.12 * (1 - u) + Math.sin(u * Math.PI * 3) * 0.03 * (1 - u)
    rot = -Math.sin(u * Math.PI) * 0.025
  }
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.fillStyle = paper
  c.fillRect(0, 0, src.width, src.height)
  c.translate(src.width / 2, src.height * 0.55)
  c.rotate(rot)
  c.scale(sx, sy)
  c.drawImage(squashBuf, -src.width / 2, -src.height * 0.55)
  c.restore()
}

/** 在已经画好的这一页上叠入出场。t = 本页已过秒数，dur = 本页总长 */
export function drawTransitions(c: Ctx, w: number, h: number, t: number, dur: number, v: MotionValues): void {
  const inMode = strParam(v, 'inMode', 'cut') as TransMode
  const outMode = strParam(v, 'outMode', 'cut') as TransMode
  const inDur = Math.min(numParam(v, 'inDur', 0.7), dur * 0.45)
  const outDur = Math.min(numParam(v, 'outDur', 0.7), dur * 0.45)
  const paper = strParam(v, 'paper', E12_PAPER)
  const one = (mode: TransMode, cover: number, entering: boolean): void => {
    if (cover <= 0 || mode === 'cut') return
    if (mode === 'fade') {
      c.save()
      c.globalAlpha = clamp(cover)
      c.fillStyle = paper
      c.fillRect(0, 0, w, h)
      c.restore()
    } else if (mode === 'squash') {
      squashPage(c, w, h, cover, entering, paper)
    } else if (mode === 'grains') {
      grainField(c, w, h, cover, v, entering)
    } else if (mode === 'wipe') {
      // 纸页从右往左扫过（出场盖上、入场继续往左揭开），边上一条手绘藏青线
      const ink = strParam(v, 'grainInk', E12_INK)
      const edge = entering ? -w * 0.08 + w * 1.16 * cover : w * 1.08 - w * 1.16 * cover
      c.save()
      c.fillStyle = paper
      c.beginPath()
      if (entering) {
        // 入场：纸页继续往左走，露出的是右边
        c.moveTo(edge, 0)
        for (let y = 0; y <= h; y += h / 12) c.lineTo(edge + Math.sin(y / h * 9) * w * 0.012, y)
        c.lineTo(0, h)
        c.lineTo(0, 0)
      } else {
        c.moveTo(edge, 0)
        for (let y = 0; y <= h; y += h / 12) c.lineTo(edge + Math.sin(y / h * 9) * w * 0.012, y)
        c.lineTo(w, h)
        c.lineTo(w, 0)
      }
      c.closePath()
      c.fill()
      c.strokeStyle = ink
      c.lineWidth = Math.max(1, Math.min(w, h) * 0.006)
      c.stroke()
      c.restore()
    }
  }
  if (inMode !== 'cut' && t < inDur) one(inMode, 1 - E.io2(clamp(t / inDur)), true)
  if (outMode !== 'cut' && t > dur - outDur) one(outMode, E.io2(clamp((t - (dur - outDur)) / outDur)), false)
}

/** 多行标题（| 分行），逐字弹出；返回最后一行底部的 y */
export function drawTitle(c: Ctx, text: string, cx: number, top: number, px: number, opts: { font: string; color: string; t: number; stagger: number; enter: string; align: CanvasTextAlign; lineGap: number; plate?: string; plateInk?: string; wave?: number }): number {
  const lines = text.split(/[|｜\n]/).filter((s) => s.length)
  let y = top
  let k = 0
  c.save()
  c.font = effectFont(opts.font, px)
  c.textBaseline = 'alphabetic'
  if (opts.plate) {
    const widest = Math.max(...lines.map((s) => c.measureText(s).width), 1)
    const ph = lines.length * px * opts.lineGap + px * 0.5
    const x0 = opts.align === 'left' ? cx - px * 0.4 : opts.align === 'right' ? cx - widest - px * 0.4 : cx - widest / 2 - px * 0.4
    const a = clamp(opts.t / 0.3)
    c.globalAlpha = a
    c.fillStyle = opts.plate
    c.strokeStyle = opts.plateInk ?? opts.color
    c.lineWidth = Math.max(1, px * 0.05)
    c.beginPath()
    c.roundRect(x0, top - px * 0.2, widest + px * 0.8, ph, px * 0.3)
    c.fill()
    c.stroke()
    c.globalAlpha = 1
  }
  for (const line of lines) {
    const chars = [...line]
    const widths = chars.map((ch) => c.measureText(ch).width)
    const total = widths.reduce((a, b) => a + b, 0)
    let x = opts.align === 'left' ? cx : opts.align === 'right' ? cx - total : cx - total / 2
    y += px * opts.lineGap
    for (let i = 0; i < chars.length; i++) {
      const lt = (opts.t - k * opts.stagger) / 0.45
      k++
      const cw = widths[i]
      if (lt <= 0) { x += cw; continue }
      const p = clamp(lt)
      c.save()
      c.fillStyle = opts.color
      // 出完以后逐字轻轻起伏（一波一波传过去）
      if (opts.wave && lt > 1) c.translate(0, Math.sin((opts.t - k * 0.12) * 3.2) * opts.wave * px * clamp(lt - 1))
      if (opts.enter === 'fade') {
        c.globalAlpha = p
        c.fillText(chars[i], x, y)
      } else if (opts.enter === 'drop') {
        const dy = (1 - E.outBounce(p)) * -px * 1.4
        c.globalAlpha = clamp(p * 3)
        c.fillText(chars[i], x, y + dy)
      } else if (opts.enter === 'type') {
        if (lt > 0) c.fillText(chars[i], x, y)
      } else {
        const s = E.outBack2(p)
        const wob = Math.sin(p * Math.PI * 2) * (1 - p) * 0.25
        c.translate(x + cw / 2, y - px * 0.35)
        c.scale(s * (1 + wob), s * (1 - wob))
        c.fillText(chars[i], -cw / 2, px * 0.35)
      }
      c.restore()
      x += cw
    }
  }
  c.restore()
  return y
}
