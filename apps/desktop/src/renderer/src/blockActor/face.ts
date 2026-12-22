/**
 * 方块人的正脸：每帧重画一张 128×128 的贴图（皮肤 8×8 正脸放大 16 倍当底，眼睛 / 眉毛 / 嘴 / 腮红按参数画）。
 *
 * 内置形象的皮肤上本来就没画眼睛嘴巴，底图直接用；自定义皮肤上原有的眼睛嘴巴要抹掉再画 ——
 * 按「像素块」抹（每块用肤色加一点和周围一样的明暗噪点），不是一整块平涂，免得脸上多出一个色块。
 *
 * 嘴：闭着是一道弧线；张开是深色的圆润口型，大开时上沿露一点牙（跟着口型弧度的一条，不是方块）。
 * 不描边、不画舌头 —— 小尺寸下那些细节看着像贴了个图形。
 */

export type FaceParams = {
  /** 睁眼 0（闭）..1（正常）..1.3（瞪大） */
  eyeL: number
  eyeR: number
  /** 笑眼（^ ^）0..1 */
  eyeSmile: number
  /** 视线 -1..1（右 / 下为正） */
  gazeX: number
  gazeY: number
  /** 眉毛高低 -1..1、倾斜 -1（皱眉，内角往下）..1（难过，内角往上） */
  browY: number
  browTilt: number
  /** 张嘴 0..1、嘴宽 -1（嘟圆）..1（咧开）、嘴角 -1（下撇）..1（上扬） */
  mouthOpen: number
  mouthWide: number
  smile: number
  blush: number
}

export const NEUTRAL_FACE: FaceParams = {
  eyeL: 1,
  eyeR: 1,
  eyeSmile: 0,
  gazeX: 0,
  gazeY: 0,
  browY: 0,
  browTilt: 0,
  mouthOpen: 0,
  mouthWide: 0,
  smile: 0.15,
  blush: 0
}

export type FaceStyle = { skinTone: string; browColor: string; iris: string; wipe: boolean }

/** 自定义皮肤抹掉原五官用的像素块（缓存：同一张皮肤只算一次） */
const wipeCache = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>()
function wipedFace(skin: HTMLCanvasElement, tone: string): HTMLCanvasElement {
  const hit = wipeCache.get(skin)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = c.height = 8
  const g = c.getContext('2d') as CanvasRenderingContext2D
  g.drawImage(skin, 8, 8, 8, 8, 0, 0, 8, 8)
  const m = /(\d+),\s*(\d+),\s*(\d+)/.exec(tone)
  const base = m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [232, 180, 143]
  let seed = 7
  for (let y = 3; y < 8; y += 1)
    for (let x = 1; x < 7; x += 1) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff
      const k = 1 + ((seed / 0x7fffffff) - 0.5) * 0.06
      g.fillStyle = `rgb(${(base[0] * k) | 0},${(base[1] * k) | 0},${(base[2] * k) | 0})`
      g.fillRect(x, y, 1, 1)
    }
  wipeCache.set(skin, c)
  return c
}

export function drawFace(ctx: CanvasRenderingContext2D, skin: HTMLCanvasElement, style: FaceStyle, p: FaceParams): void {
  ctx.imageSmoothingEnabled = false
  ctx.clearRect(0, 0, 128, 128)
  if (style.wipe) ctx.drawImage(wipedFace(skin, style.skinTone), 0, 0, 8, 8, 0, 0, 128, 128)
  else ctx.drawImage(skin, 8, 8, 8, 8, 0, 0, 128, 128)
  ctx.imageSmoothingEnabled = true

  // 腮红
  if (p.blush > 0.02) {
    ctx.save()
    ctx.globalAlpha = Math.min(1, p.blush) * 0.5
    ctx.fillStyle = '#ff7a8f'
    for (const cx of [26, 102]) {
      ctx.beginPath()
      ctx.ellipse(cx, 93, 12, 5.5, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }

  // 眼睛
  const eye = (cx: number, open: number, side: -1 | 1): void => {
    const cy = 74
    const w = 30
    const fullH = 18
    if (p.eyeSmile > 0.6) {
      ctx.save()
      ctx.strokeStyle = '#2a1a1a'
      ctx.lineWidth = 4
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(cx - w / 2 + 3, cy + 4)
      ctx.quadraticCurveTo(cx, cy - 8, cx + w / 2 - 3, cy + 4)
      ctx.stroke()
      ctx.restore()
      return
    }
    const squint = 1 - p.eyeSmile * 0.45
    const h = Math.max(0, fullH * Math.min(1.3, open) * squint)
    if (h < 2.5) {
      ctx.fillStyle = '#2a1a1a'
      ctx.fillRect(cx - w / 2, cy - 1, w, 3)
      return
    }
    ctx.save()
    ctx.beginPath()
    ctx.rect(cx - w / 2, cy - h / 2, w, h)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.clip()
    const ix = cx + p.gazeX * 6 + side * 1
    const iy = cy + p.gazeY * 4
    ctx.fillStyle = style.iris
    ctx.fillRect(ix - 8, iy - 9, 16, 18)
    ctx.fillStyle = '#141018'
    ctx.fillRect(ix - 4, iy - 5, 8, 10)
    ctx.fillStyle = 'rgba(255,255,255,0.95)'
    ctx.fillRect(ix - 6, iy - 7, 4, 4)
    ctx.restore()
    ctx.fillStyle = '#2a1a1a'
    ctx.fillRect(cx - w / 2 - 1, cy - h / 2 - 2, w + 2, 3)
  }
  eye(40, p.eyeR, -1)
  eye(88, p.eyeL, 1)

  // 眉毛
  const brow = (cx: number, inner: 1 | -1): void => {
    const y = 55 - p.browY * 7
    const tilt = p.browTilt * 5
    ctx.save()
    ctx.strokeStyle = style.browColor
    ctx.lineWidth = 5
    ctx.lineCap = 'round'
    ctx.beginPath()
    const xi = cx + inner * 12
    const xo = cx - inner * 13
    ctx.moveTo(xo, y + 1)
    ctx.quadraticCurveTo(cx, y - 3, xi, y - tilt)
    ctx.stroke()
    ctx.restore()
  }
  brow(40, 1)
  brow(88, -1)

  // 嘴
  const open = Math.max(0, Math.min(1, p.mouthOpen))
  const wide = Math.max(-1, Math.min(1, p.mouthWide))
  const cx = 64
  const cy = 100
  const halfW = 13 + wide * 5 + Math.max(0, p.smile) * 2 - open * 1.5
  const lift = p.smile * 4.5
  const h = open * 17 * (1 - Math.max(0, wide) * 0.2) * (1 + Math.max(0, -wide) * 0.2)
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const dark = '#45181c'
  if (h < 2.2) {
    ctx.strokeStyle = dark
    ctx.lineWidth = 3.2
    ctx.beginPath()
    ctx.moveTo(cx - halfW, cy - lift)
    ctx.quadraticCurveTo(cx, cy + lift * 0.9, cx + halfW, cy - lift)
    ctx.stroke()
  } else {
    // 上唇线（随嘴角弧度）、下唇线（往下鼓）
    const topY = cy - h * 0.3
    const botY = cy + h * 0.7
    const path = new Path2D()
    path.moveTo(cx - halfW, cy - lift)
    path.quadraticCurveTo(cx, topY + lift * 0.5, cx + halfW, cy - lift)
    path.quadraticCurveTo(cx + halfW * 0.6, botY + lift * 0.6, cx, botY + lift * 0.6)
    path.quadraticCurveTo(cx - halfW * 0.6, botY + lift * 0.6, cx - halfW, cy - lift)
    path.closePath()
    ctx.fillStyle = dark
    ctx.fill(path)
    if (open > 0.32) {
      // 上牙：沿上唇往下一条，跟着嘴的形状裁
      ctx.save()
      ctx.clip(path)
      ctx.strokeStyle = '#f6f1ea'
      ctx.lineWidth = Math.min(5, h * 0.3)
      ctx.beginPath()
      ctx.moveTo(cx - halfW, cy - lift + 1)
      ctx.quadraticCurveTo(cx, topY + lift * 0.5 + 1, cx + halfW, cy - lift + 1)
      ctx.stroke()
      ctx.restore()
    }
  }
  ctx.restore()
}
