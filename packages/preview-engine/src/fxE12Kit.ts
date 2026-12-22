/**
 * 读书展示 风格1「绘本长卷」的共用画法：图片取边界、角色站位、伸缩弹跳、拟声气泡、米粒转场。
 * 没给图时画程序版的小人、米粒、草丛，效果单独拖到时间线上也能看出每个参数在管什么。
 */
import { effectFont } from './effectFonts'
import type { Ctx } from './fxWgKit'
import { clamp, E } from './motionLib/kit'

export const E12_INK = '#1E2A5A'
export const E12_PAPER = '#F5F0E4'
export const E12_GOLD = '#E8B23A'
export const E12_GREEN = '#8DBF5A'
export const E12_LEAF = '#4E8A3E'
export const E12_ORANGE = '#E0673C'
export const E12_SKY = '#BFD9E6'

export type Rect = { x: number; y: number; w: number; h: number }
export type Sprite = { img: CanvasImageSource; iw: number; ih: number; box: Rect }

const boxes = new WeakMap<object, Rect>()

function dims(img: CanvasImageSource): [number, number] {
  const o = img as unknown as Record<string, number>
  const w = o.naturalWidth || o.videoWidth || o.width || 0
  const h = o.naturalHeight || o.videoHeight || o.height || 0
  return [w, h]
}

/** 透明图里有画的那一块（源图像素）。读不到像素（跨域）时用整张图。 */
export function spriteOf(img: CanvasImageSource | null | undefined): Sprite | null {
  if (!img) return null
  const [iw, ih] = dims(img)
  if (!iw || !ih) return null
  let box = boxes.get(img as object)
  if (!box) {
    box = { x: 0, y: 0, w: iw, h: ih }
    try {
      const s = Math.min(1, 160 / Math.max(iw, ih))
      const cw = Math.max(1, Math.round(iw * s)), ch = Math.max(1, Math.round(ih * s))
      const cv = document.createElement('canvas')
      cv.width = cw
      cv.height = ch
      const g = cv.getContext('2d', { willReadFrequently: true })!
      g.drawImage(img, 0, 0, cw, ch)
      const data = g.getImageData(0, 0, cw, ch).data
      let x0 = cw, y0 = ch, x1 = -1, y1 = -1
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
        if (data[(y * cw + x) * 4 + 3] > 24) {
          if (x < x0) x0 = x
          if (x > x1) x1 = x
          if (y < y0) y0 = y
          if (y > y1) y1 = y
        }
      }
      if (x1 >= x0 && y1 >= y0) box = { x: x0 / s, y: y0 / s, w: (x1 - x0 + 1) / s, h: (y1 - y0 + 1) / s }
    } catch {
      // 像素读不到：按整张图摆
    }
    boxes.set(img as object, box)
  }
  return { img, iw, ih, box }
}

/** 伸缩弹跳入场：0→1 用时内先压扁再拉长再回正 */
export function popScale(t: number, squash: number): { s: number; sx: number; sy: number } {
  if (t >= 1) return { s: 1, sx: 1, sy: 1 }
  if (t <= 0) return { s: 0, sx: 1, sy: 1 }
  const s = E.outBack2(t)
  const wob = Math.sin(t * Math.PI * 2.2) * (1 - t) * squash * 1.6
  return { s, sx: 1 + wob, sy: 1 - wob }
}

export type Placed = { x: number; y: number; w: number; h: number }

/**
 * 按「脚底中点 + 高度」画一张透明图（角色、道具都这样摆）。返回画到的框（拟声气泡挂在它上面）。
 * sx / sy 以脚底为原点伸缩，rot 以脚底为原点转。
 */
export function drawSprite(c: Ctx, sp: Sprite, footX: number, footY: number, height: number, opts: { flip?: boolean; sx?: number; sy?: number; rot?: number; alpha?: number } = {}): Placed {
  const k = height / Math.max(1, sp.box.h)
  const w = sp.box.w * k
  c.save()
  c.globalAlpha *= clamp(opts.alpha ?? 1)
  c.translate(footX, footY)
  if (opts.rot) c.rotate(opts.rot)
  c.scale((opts.flip ? -1 : 1) * (opts.sx ?? 1), opts.sy ?? 1)
  c.drawImage(sp.img, sp.box.x, sp.box.y, sp.box.w, sp.box.h, -w / 2, -height, w, height)
  c.restore()
  const sx = opts.sx ?? 1, sy = opts.sy ?? 1
  return { x: footX - (w * sx) / 2, y: footY - height * sy, w: w * sx, h: height * sy }
}

/** 程序画的小稻农（没给角色图时用）：tone 0 草帽男孩 / 1 辫子女孩 / 2 小胖孩 */
export function drawKid(c: Ctx, footX: number, footY: number, height: number, phase: number, tone: number, opts: { flip?: boolean; sx?: number; sy?: number; rot?: number; alpha?: number; ink?: string } = {}): Placed {
  const ink = opts.ink ?? E12_INK
  const h = height
  const r = h * 0.23
  const lw = Math.max(1, h * 0.028)
  const swing = Math.sin(phase * Math.PI) * 0.5
  c.save()
  c.globalAlpha *= clamp(opts.alpha ?? 1)
  c.translate(footX, footY)
  if (opts.rot) c.rotate(opts.rot)
  c.scale((opts.flip ? -1 : 1) * (opts.sx ?? 1), opts.sy ?? 1)
  c.lineWidth = lw
  c.lineJoin = 'round'
  c.lineCap = 'round'
  c.strokeStyle = ink
  const leg = (dir: number): void => {
    c.beginPath()
    c.moveTo(dir * h * 0.06, -h * 0.26)
    c.lineTo(dir * h * 0.06 + Math.sin(swing * dir) * h * 0.16, -h * 0.02)
    c.stroke()
  }
  leg(1)
  leg(-1)
  const bodyW = h * (tone === 2 ? 0.44 : 0.36)
  c.fillStyle = tone === 1 ? E12_PAPER : ink
  c.beginPath()
  c.roundRect(-bodyW / 2, -h * 0.56, bodyW, h * 0.32, h * 0.08)
  c.fill()
  c.stroke()
  if (tone === 1) {
    c.fillStyle = E12_GOLD
    c.beginPath()
    c.roundRect(-bodyW * 0.32, -h * 0.46, bodyW * 0.64, h * 0.2, h * 0.04)
    c.fill()
    c.stroke()
  }
  c.beginPath()
  c.moveTo(-bodyW * 0.45, -h * 0.5)
  c.lineTo(-bodyW * 0.75 - Math.sin(swing) * h * 0.08, -h * 0.36)
  c.moveTo(bodyW * 0.45, -h * 0.5)
  c.lineTo(bodyW * 0.75 + Math.sin(swing) * h * 0.08, -h * 0.36)
  c.stroke()
  const hy = -h * 0.56 - r * 0.92
  c.fillStyle = '#FBF3E6'
  c.beginPath()
  c.arc(0, hy, r, 0, Math.PI * 2)
  c.fill()
  c.stroke()
  c.fillStyle = ink
  if (tone === 1) {
    c.beginPath()
    c.arc(0, hy - r * 0.2, r * 1.0, Math.PI * 1.05, Math.PI * 1.95)
    c.fill()
    c.beginPath()
    c.ellipse(-r * 1.05, hy + r * 0.2, r * 0.18, r * 0.42, 0.3, 0, Math.PI * 2)
    c.fill()
  } else if (tone === 2) {
    c.beginPath()
    c.arc(0, hy - r * 0.35, r * 0.82, Math.PI * 1.1, Math.PI * 1.9)
    c.fill()
  }
  c.beginPath()
  c.arc(r * 0.38, hy, r * 0.09, 0, Math.PI * 2)
  c.arc(-r * 0.08, hy, r * 0.09, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = E12_ORANGE
  c.globalAlpha *= 0.8
  c.beginPath()
  c.arc(r * 0.6, hy + r * 0.32, r * 0.13, 0, Math.PI * 2)
  c.fill()
  c.globalAlpha /= 0.8
  if (tone === 0) {
    c.fillStyle = E12_GOLD
    c.beginPath()
    c.ellipse(0, hy - r * 0.55, r * 1.45, r * 0.32, 0, 0, Math.PI * 2)
    c.fill()
    c.stroke()
    c.beginPath()
    c.arc(0, hy - r * 0.62, r * 0.72, Math.PI, 0)
    c.fill()
    c.stroke()
  }
  c.restore()
  const sx = opts.sx ?? 1, sy = opts.sy ?? 1
  const w = h * 0.7 * sx
  return { x: footX - w / 2, y: footY - h * sy, w, h: h * sy }
}

/** 程序画的米粒（没给道具图时用） */
export function drawGrain(c: Ctx, cx: number, cy: number, size: number, fill: string, ink = E12_INK, rot = -0.35): void {
  c.save()
  c.translate(cx, cy)
  c.rotate(rot)
  c.lineWidth = Math.max(1, size * 0.06)
  c.strokeStyle = ink
  c.fillStyle = fill
  c.beginPath()
  c.ellipse(0, 0, size * 0.34, size * 0.5, 0, 0, Math.PI * 2)
  c.fill()
  c.stroke()
  c.strokeStyle = '#ffffffcc'
  c.beginPath()
  c.arc(-size * 0.06, -size * 0.12, size * 0.2, Math.PI * 1.05, Math.PI * 1.45)
  c.stroke()
  c.restore()
}

/** 程序画的一排草丛（没给前景图时用），占 (x,y,w,h) 下半部分 */
export function drawGrass(c: Ctx, x: number, y: number, w: number, h: number, ink = E12_INK, seed = 1): void {
  c.save()
  c.lineWidth = Math.max(1, h * 0.03)
  c.strokeStyle = ink
  c.lineJoin = 'round'
  const n = Math.max(6, Math.round(w / Math.max(8, h * 0.7)))
  for (let i = 0; i < n; i++) {
    const r = hash(i * 7.13 + seed)
    const bx = x + (i + 0.5) * (w / n)
    const bh = h * (0.45 + r * 0.55)
    c.fillStyle = r > 0.5 ? E12_GREEN : E12_LEAF
    for (let b = -2; b <= 2; b++) {
      const lean = b * h * 0.09
      c.beginPath()
      c.moveTo(bx + b * h * 0.05 - h * 0.03, y + h)
      c.quadraticCurveTo(bx + lean * 0.4, y + h - bh * 0.6, bx + lean, y + h - bh * (1 - Math.abs(b) * 0.12))
      c.quadraticCurveTo(bx + lean * 0.4 + h * 0.04, y + h - bh * 0.5, bx + b * h * 0.05 + h * 0.03, y + h)
      c.closePath()
      c.fill()
      c.stroke()
    }
  }
  c.restore()
}

/** 冲击线：以 (cx,cy) 为圆心向外放射的短线，p 0→1 往外走并变短消失 */
export function drawBurstLines(c: Ctx, cx: number, cy: number, r: number, count: number, color: string, p: number, width: number): void {
  if (p <= 0 || p >= 1 || count <= 0) return
  c.save()
  c.strokeStyle = color
  c.lineWidth = Math.max(1, width)
  c.lineCap = 'round'
  const e = E.out3(p)
  for (let i = 0; i < count; i++) {
    const a = -Math.PI / 2 + (i - (count - 1) / 2) * (Math.PI * 1.4 / Math.max(1, count - 1)) + hash(i * 3.1) * 0.15
    const r0 = r * (1 + e * 0.35), r1 = r0 + r * 0.32 * (1 - e)
    c.beginPath()
    c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0)
    c.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1)
    c.stroke()
  }
  c.restore()
}

/** 程序画的一朵卷卷云（没给云图时用） */
export function drawCloud(c: Ctx, cx: number, cy: number, h: number, ink = E12_INK): void {
  c.save()
  c.fillStyle = '#FFFDF6'
  c.strokeStyle = ink
  c.lineWidth = Math.max(1, h * 0.07)
  const bumps: Array<[number, number, number]> = [[-0.7, 0.12, 0.34], [-0.3, -0.12, 0.46], [0.18, -0.2, 0.5], [0.62, 0.05, 0.36]]
  c.beginPath()
  for (const [x, y, r] of bumps) {
    c.moveTo(cx + x * h + r * h, cy + y * h)
    c.arc(cx + x * h, cy + y * h, r * h, 0, Math.PI * 2)
  }
  c.save()
  c.lineWidth *= 2
  c.stroke()
  c.restore()
  c.fill()
  c.beginPath()
  c.moveTo(cx - h, cy + h * 0.38)
  c.lineTo(cx + h * 0.95, cy + h * 0.38)
  c.stroke()
  c.restore()
}

/** 程序画的一株稻穗（没给稻穗图时用），以根部 (x,y) 为原点、高 h、绕根部转 rot */
export function drawStalk(c: Ctx, x: number, y: number, h: number, rot: number, ink = E12_INK): void {
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  c.lineCap = 'round'
  c.lineWidth = Math.max(1, h * 0.03)
  c.strokeStyle = E12_LEAF
  c.beginPath()
  c.moveTo(0, 0)
  c.quadraticCurveTo(h * 0.05, -h * 0.6, h * 0.22, -h * 0.9)
  c.moveTo(0, 0)
  c.quadraticCurveTo(-h * 0.2, -h * 0.3, -h * 0.32, -h * 0.5)
  c.stroke()
  for (let i = 0; i < 6; i++) drawGrain(c, h * (0.2 + i * 0.03), -h * (0.88 - i * 0.07), h * 0.12, E12_GOLD, ink, 0.4 + i * 0.15)
  c.restore()
}

export function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

export type BubbleShape = 'round' | 'burst' | 'cloud'

/** 拟声气泡：中心 (cx,cy)，尾巴指向 (tx,ty)；scale 用来做弹出 */
export function drawBubble(c: Ctx, text: string, cx: number, cy: number, tx: number, ty: number, px: number, opts: { fill: string; ink: string; font: string; shape: BubbleShape; scale: number; line: number }): void {
  if (!text || opts.scale <= 0) return
  c.save()
  c.font = effectFont(opts.font, px)
  const tw = c.measureText(text).width
  const bw = tw + px * 1.1, bh = px * 1.6
  c.translate(cx, cy)
  c.scale(opts.scale, opts.scale)
  c.lineWidth = Math.max(1, opts.line)
  c.strokeStyle = opts.ink
  c.fillStyle = opts.fill
  c.lineJoin = 'round'
  const ax = (tx - cx) / Math.max(0.001, opts.scale), ay = (ty - cy) / Math.max(0.001, opts.scale)
  c.beginPath()
  if (opts.shape === 'burst') {
    const spikes = 14
    for (let i = 0; i <= spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2
      const rr = i % 2 ? 0.78 : 1.08
      const px2 = Math.cos(a) * (bw / 2) * rr * 1.1, py2 = Math.sin(a) * (bh / 2) * rr * 1.25
      if (i === 0) c.moveTo(px2, py2)
      else c.lineTo(px2, py2)
    }
    c.closePath()
  } else if (opts.shape === 'cloud') {
    const bumps = Math.max(6, Math.round(bw / (bh * 0.45)))
    for (let i = 0; i < bumps; i++) {
      const a = (i / bumps) * Math.PI * 2
      c.moveTo(Math.cos(a) * bw * 0.48 + bh * 0.32, Math.sin(a) * bh * 0.42)
      c.arc(Math.cos(a) * bw * 0.48, Math.sin(a) * bh * 0.42, bh * 0.32, 0, Math.PI * 2)
    }
    c.rect(-bw * 0.48, -bh * 0.42, bw * 0.96, bh * 0.84)
  } else {
    c.roundRect(-bw / 2, -bh / 2, bw, bh, bh / 2)
  }
  c.fill()
  if (opts.shape !== 'cloud') c.stroke()
  else {
    c.save()
    c.globalCompositeOperation = 'destination-over'
    c.lineWidth = opts.line * 2
    c.stroke()
    c.restore()
  }
  const len = Math.hypot(ax, ay)
  if (len > bh * 0.6) {
    const ux = ax / len, uy = ay / len
    const bx = ux * bh * 0.45, by = uy * bh * 0.45
    c.beginPath()
    c.moveTo(bx - uy * bh * 0.16, by + ux * bh * 0.16)
    c.lineTo(bx + ux * bh * 0.5, by + uy * bh * 0.5)
    c.lineTo(bx + uy * bh * 0.16, by - ux * bh * 0.16)
    c.fill()
    c.stroke()
  }
  c.fillStyle = opts.ink
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(text, 0, px * 0.05)
  c.restore()
}
