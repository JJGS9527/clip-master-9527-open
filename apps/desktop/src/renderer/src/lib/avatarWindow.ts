/**
 * 头像小窗主播的版式和逐帧画法（纯 Canvas2D，渲染进程里逐帧画、交给编码）。
 *
 * - 小窗：圆形（圆形遮罩，外面三条声波线）/ 矩形（圆角，角色的身子底边贴着小窗底边，两侧声波线）；
 * - 呈现：overlay 叠在内容上（角落小窗）/ embed 嵌在内容里（小窗和内容各占一块：内容缩进一个圆角槽，
 *   小窗在旁边那一栏，互不遮挡）/ center 全屏中间（整屏底色 + 中间大窗）；
 * - 说话时（配音响度驱动）：小窗跟着抖、声波线一圈圈往外扩、变亮；嘴按逐字口型换帧，不说话时隔几秒眨一次眼。
 */
import type { AvatarHostDef } from './avatarHosts'

export type AvatarShape = 'circle' | 'rect'
export type AvatarLayout = 'overlay' | 'embed' | 'center'
export type AvatarCorner = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left'
export type AvatarSide = 'left' | 'right' | 'bottom' | 'top'

export const AVATAR_SHAPES: readonly AvatarShape[] = ['circle', 'rect']
export const AVATAR_LAYOUTS: readonly AvatarLayout[] = ['overlay', 'embed', 'center']
export const AVATAR_CORNERS: readonly AvatarCorner[] = ['bottom-right', 'bottom-left', 'top-right', 'top-left']
export const AVATAR_SIDES: readonly AvatarSide[] = ['left', 'right', 'bottom', 'top']

export type AvatarColors = { bg1: string; bg2: string; ring: string; wave: string; backdrop1: string; backdrop2: string }

export type AvatarLook = {
  colors: AvatarColors
  /** 声音符号（窗外斜上角三道放射短线）：auto 画在角色朝向那一侧 / left / right 指定一侧 / none 不画 */
  waves: 'auto' | 'left' | 'right' | 'none'
  /** 说话时角色在窗里抖动、声音符号抖动的幅度（0 = 不抖，1 = 默认，2 = 很大）。小窗本身不动 */
  shake: number
  /** 描边粗细（小窗短边的比例） */
  ringWidth: number
  /** 镜像：auto 侧脸的角色自动翻成看向内容那一边 / on 总是翻 / off 不翻 */
  mirror: 'auto' | 'on' | 'off'
}

/** 小窗的位置大小（画布像素）：circle 用 w = h = 直径 */
export type WindowBox = { shape: AvatarShape; cx: number; cy: number; w: number; h: number; radius: number }
/** 嵌入时内容让出来的那个槽（画布像素） */
export type SlotBox = { x: number; y: number; w: number; h: number; radius: number }

export type AvatarPlacement = {
  win: WindowBox
  /** 内容在小窗的哪一边（横向）：1 = 右边，-1 = 左边，0 = 没有偏向（全屏居中 / 竖屏上下分）。角色朝这边看 */
  inward: -1 | 0 | 1
  /** center：整屏不透明；其余透明（叠在内容上） */
  opaque: boolean
  /** embed：内容缩进的槽 + 给内容挂的「变换」参数（scale / x / y 都按 fx-transform 的口径：x、y 是画面宽 / 高的比例） */
  slot?: SlotBox
  transform?: { scale: number; x: number; y: number }
}

/**
 * 算版式。size = 小窗大小（短边的比例，不给按版式默认）。
 */
export function placeAvatar(W: number, H: number, shape: AvatarShape, layout: AvatarLayout, opts: { corner?: AvatarCorner; side?: AvatarSide; size?: number } = {}): AvatarPlacement {
  const m = Math.min(W, H)
  const g = Math.round(m * 0.045)
  const rectAspect = 1.22
  const sizeOf = (dflt: number): number => (opts.size && opts.size > 0.05 ? Math.min(0.9, opts.size) : dflt) * m
  const boxFor = (cx: number, cy: number, span: number): WindowBox =>
    shape === 'circle'
      ? { shape, cx, cy, w: span, h: span, radius: span / 2 }
      : { shape, cx, cy, w: span / rectAspect, h: span, radius: Math.round(span * 0.09) }
  if (layout === 'center') {
    const span = sizeOf(shape === 'circle' ? 0.54 : 0.66)
    return { win: boxFor(W / 2, H / 2, span), inward: 0, opaque: true }
  }
  if (layout === 'overlay') {
    const span = sizeOf(shape === 'circle' ? 0.3 : 0.34)
    const box = boxFor(0, 0, span)
    const corner = opts.corner ?? 'bottom-right'
    const right = corner.endsWith('right')
    const bottom = corner.startsWith('bottom')
    // 贴着角落放；声波线只画朝画面里那一侧（另一侧会出画）
    box.cx = right ? W - g - box.w / 2 : g + box.w / 2
    box.cy = bottom ? H - g - box.h / 2 : g + box.h / 2
    return { win: box, inward: right ? -1 : 1, opaque: false }
  }
  // embed：横屏在左 / 右让出一栏，竖屏在下 / 上让出一条
  const landscape = W >= H
  const side: AvatarSide = opts.side && (landscape ? opts.side === 'left' || opts.side === 'right' : opts.side === 'top' || opts.side === 'bottom') ? opts.side : landscape ? 'left' : 'bottom'
  const radius = Math.round(m * 0.03)
  if (landscape) {
    const colW = Math.round(W * 0.3)
    const cw = W - colW - g * 3
    const s = cw / W
    const ch = H * s
    const slot: SlotBox = { x: side === 'left' ? g * 2 + colW : g, y: (H - ch) / 2, w: cw, h: ch, radius }
    const colX = side === 'left' ? g : W - g - colW
    // 斜上角的声音符号（伸出窗外约四成窗宽）要装在这一栏里，不能出画
    const span = Math.min(sizeOf(shape === 'circle' ? 0.46 : 0.56), shape === 'circle' ? colW * 0.66 : colW * 0.74 * rectAspect, H * 0.62)
    const win = boxFor(colX + colW / 2, H / 2 + span * 0.06, span)
    return { win, inward: side === 'left' ? 1 : -1, opaque: false, slot, transform: { scale: s, x: (slot.x + slot.w / 2 - W / 2) / W, y: 0 } }
  }
  const bandH = Math.round(H * 0.3)
  const ch = H - bandH - g * 3
  const s = ch / H
  const cw = W * s
  const slot: SlotBox = { x: (W - cw) / 2, y: side === 'bottom' ? g : g * 2 + bandH, w: cw, h: ch, radius }
  const bandY = side === 'bottom' ? H - g - bandH : g
  const span = Math.min(sizeOf(shape === 'circle' ? 0.42 : 0.5), bandH * 0.86, W * 0.6)
  const win = boxFor(W / 2, bandY + bandH / 2, span)
  return { win, inward: 0, opaque: false, slot, transform: { scale: s, x: 0, y: (slot.y + slot.h / 2 - H / 2) / H } }
}

// ── 表演：每帧用哪一格、响度（抖动 / 声波） ──

export type AvatarTimeline = {
  /** 每帧用第几格 */
  cell: Int16Array
  /** 每帧平滑后的响度 0..1 */
  level: Float32Array
}

/** 一个确定的伪随机（同一段配音每次渲出来都一样） */
function rand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453
  return x - Math.floor(x)
}

export function planAvatar(def: AvatarHostDef, mouthOpen: Float32Array, rawLevel: Float32Array, fps: number, mouthGain = 1): AvatarTimeline {
  const n = mouthOpen.length
  const cell = new Int16Array(n)
  const level = new Float32Array(n)
  const pick = (list: number[], f: number): number => list[Math.floor(f / 3) % list.length] ?? list[0] ?? 0
  let lv = 0
  for (let f = 0; f < n; f += 1) {
    const raw = rawLevel[f] ?? 0
    // 起得快、落得慢：声波线不会一闪一闪
    lv = raw > lv ? lv + (raw - lv) * 0.6 : lv + (raw - lv) * 0.18
    level[f] = lv
    const open = (mouthOpen[f] ?? 0) * mouthGain
    cell[f] = open < 12 ? pick(def.mouth.closed, f) : open < 34 ? pick(def.mouth.slight, f) : open < 62 ? pick(def.mouth.small, f) : pick(def.mouth.big, f)
  }
  // 眨眼：闭着嘴的时候，每 2.6–4.6 秒一次（说着话就往后推到下一次闭嘴）
  const closed = new Set(def.mouth.closed)
  let next = Math.round(fps * (1 + rand(1) * 1.2))
  let k = 2
  for (let f = 0; f < n; f += 1) {
    if (f < next) continue
    const seq = def.blink
    const quiet = seq.every((_, i) => f + i < n && closed.has(cell[f + i] as number))
    if (!quiet) continue
    seq.forEach((c, i) => {
      cell[f + i] = c
    })
    next = f + seq.length + Math.round(fps * (2.6 + rand(k) * 2))
    k += 1
    f += seq.length - 1
  }
  return { cell, level }
}

// ── 画 ──

function shapePath(ctx: CanvasRenderingContext2D, b: WindowBox): void {
  ctx.beginPath()
  if (b.shape === 'circle') ctx.arc(b.cx, b.cy, b.w / 2, 0, Math.PI * 2)
  else ctx.roundRect(b.cx - b.w / 2, b.cy - b.h / 2, b.w, b.h, b.radius)
}

/** 整屏的底（center 版式）：上下渐变 + 中间一团柔光 + 点阵 */
export function paintBackdrop(ctx: CanvasRenderingContext2D, W: number, H: number, colors: AvatarColors): void {
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, colors.backdrop1)
  g.addColorStop(1, colors.backdrop2)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  const r = Math.max(W, H) * 0.55
  const glow = ctx.createRadialGradient(W / 2, H * 0.46, 0, W / 2, H * 0.46, r)
  glow.addColorStop(0, 'rgba(255,255,255,0.7)')
  glow.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)
  const step = Math.round(Math.min(W, H) / 22)
  ctx.fillStyle = 'rgba(40,70,140,0.07)'
  for (let y = step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) ctx.fillRect(x - 1.5, y - 1.5, 3, 3)
}

/** 嵌入版式的底：整屏底色，内容那块挖空（圆角），挖口外面一圈白边和阴影 */
export function paintEmbedFrame(ctx: CanvasRenderingContext2D, W: number, H: number, colors: AvatarColors, slot: SlotBox): void {
  paintBackdrop(ctx, W, H, colors)
  ctx.save()
  ctx.shadowColor = 'rgba(20,40,90,0.28)'
  ctx.shadowBlur = Math.round(Math.min(W, H) * 0.03)
  ctx.shadowOffsetY = Math.round(Math.min(W, H) * 0.008)
  ctx.fillStyle = '#ffffff'
  const pad = Math.max(3, Math.round(Math.min(W, H) * 0.006))
  ctx.beginPath()
  ctx.roundRect(slot.x - pad, slot.y - pad, slot.w + pad * 2, slot.h + pad * 2, slot.radius + pad)
  ctx.fill()
  ctx.restore()
  ctx.save()
  ctx.globalCompositeOperation = 'destination-out'
  // 挖空用不透明的颜色（destination-out 按填充色的透明度挖：沿用上面点阵的半透明色只挖掉 7%）
  ctx.fillStyle = '#000000'
  ctx.globalAlpha = 1
  ctx.beginPath()
  ctx.roundRect(slot.x, slot.y, slot.w, slot.h, slot.radius)
  ctx.fill()
  ctx.restore()
}

export type AvatarFrameInput = {
  def: AvatarHostDef
  atlas: HTMLImageElement
  place: AvatarPlacement
  look: AvatarLook
  /** 这一帧用第几格 */
  cell: number
  level: number
  t: number
}

/** 先按最响的一拍给三笔留足空间。方向只取决于窗口和内容槽，不随每帧的音量翻转。 */
export function avatarBurst(
  width: number, height: number, place: AvatarPlacement, side: 1 | -1, level: number, t: number, shake: number
): { width: number; rays: { x: number; y: number; endX: number; endY: number }[] } {
  const { win, slot } = place
  const span = Math.min(win.w, win.h)
  const left = slot && slot.x + slot.w <= win.cx ? slot.x + slot.w : 0
  const right = slot && slot.x >= win.cx ? slot.x : width
  const top = slot && slot.y + slot.h <= win.cy ? slot.y + slot.h : 0
  const bottom = slot && slot.y >= win.cy ? slot.y : height
  const space = (sign: number) => sign > 0 ? right - win.cx : win.cx - left
  const sx = space(side) < win.w / 2 + span * 0.15 && space(-side) > space(side) ? -side : side
  const sy = win.cy - top < win.h / 2 + span * 0.36 && bottom - win.cy > win.cy - top ? 1 : -1
  const base = win.radius
  const ox = win.cx + sx * (win.w / 2 - base)
  const oy = win.cy + sy * (win.h / 2 - base)
  const lineWidth = Math.max(2, span * 0.052)
  const margin = lineWidth / 2 + Math.max(1, span * 0.015)
  const roomX = (sx > 0 ? right - ox : ox - left) - margin
  const roomY = (sy > 0 ? bottom - oy : oy - top) - margin
  // 宽银幕的大窗常常只有左右有空间。竖版、方版及嵌入则同时考虑两个轴。
  const reach = base + span * 0.37
  const rad = Math.PI / 180
  const ceiling = Math.asin(Math.min(1, Math.max(0, roomY / reach))) / rad
  const floor = Math.acos(Math.min(1, Math.max(0, roomX / reach))) / rad
  const mid = Math.atan2(roomY, roomX) / rad
  const center = ceiling - floor >= 36
    ? Math.max(floor + 18, Math.min(40, ceiling - 18))
    : Math.max(19, Math.min(71, mid))
  const spread = Math.min(22, Math.max(11, Math.min(center - 4, 86 - center)))
  const jit = shake * level
  const rays = [0.17, 0.145, 0.12].map((lens, i) => {
    const beat = (0.5 + 0.5 * Math.sin(t * 11 - i * 0.9)) ** 2
    const out = level * (0.45 + 0.55 * beat)
    const angle = (center + spread * (1 - i) + jit * 2 * Math.sin(t * 33 + i * 2.3)) * rad
    const dx = Math.cos(angle), dy = Math.sin(angle)
    const reachPx = Math.min(roomX / dx, roomY / dy)
    const scale = Math.max(0, Math.min(1, (reachPx - base) / (span * (0.145 + lens * 1.35))))
    const start = base + span * scale * (0.07 * (1 + 0.9 * out) + jit * 0.006 * Math.sin(t * 41 + i))
    const end = start + span * lens * (1 + 0.35 * out) * scale
    return { x: ox + sx * dx * start, y: oy + sy * dy * start, endX: ox + sx * dx * end, endY: oy + sy * dy * end }
  })
  return { width: lineWidth, rays }
}

function paintBurst(ctx: CanvasRenderingContext2D, place: AvatarPlacement, sx: 1 | -1, color: string, level: number, t: number, shake: number): void {
  const burst = avatarBurst(ctx.canvas.width, ctx.canvas.height, place, sx, level, t, shake)
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineCap = 'round'
  ctx.lineWidth = burst.width
  ctx.globalAlpha = 0.78 + 0.22 * Math.min(1, level * 1.5)
  for (const ray of burst.rays) {
    ctx.beginPath()
    ctx.moveTo(ray.x, ray.y)
    ctx.lineTo(ray.endX, ray.endY)
    ctx.stroke()
  }
  ctx.restore()
}

/**
 * 画一帧小窗（画在调用方给的画布上：overlay / embed 是透明画布，center 先铺过底）。
 */
export function paintAvatarFrame(ctx: CanvasRenderingContext2D, input: AvatarFrameInput, part?: 'wave'|'window'|'actor'|'rim'): void {
  const { def, atlas, place, look, cell, level, t } = input
  // 小窗本身不动
  const win = place.win
  const span = Math.min(win.w, win.h)
  // 角色朝向：侧脸的角色翻成看向内容那一边（全屏居中 / 竖屏上下分没有偏向，按原样）
  const want = place.inward > 0 ? 'right' : place.inward < 0 ? 'left' : null
  const flip = look.mirror === 'on' || (look.mirror === 'auto' && def.facing !== 'front' && want !== null && def.facing !== want)
  const faceDir: 1 | -1 = (def.facing === 'left') !== flip ? -1 : 1
  // 声音符号：在角色朝向那一侧的斜上角；小窗贴着画面顶边时改到斜下角
  if ((!part||part==='wave') && look.waves !== 'none') {
    // 正脸的角色没有朝向：放在内容那一侧（角落小窗另一侧贴着画面边，会出画）；全屏居中放右边
    const sx: 1 | -1 = look.waves === 'left' ? -1 : look.waves === 'right' ? 1 : def.facing === 'front' ? (want === 'left' ? -1 : 1) : faceDir
    paintBurst(ctx, place, sx, look.colors.wave, level, t, look.shake)
  }
  if(part==='wave')return
  // 阴影 + 窗口底色
  ctx.save()
  ctx.shadowColor = 'rgba(15,30,70,0.32)'
  ctx.shadowBlur = span * 0.08
  ctx.shadowOffsetY = span * 0.025
  shapePath(ctx, win)
  const g = ctx.createLinearGradient(0, win.cy - win.h / 2, 0, win.cy + win.h / 2)
  g.addColorStop(0, look.colors.bg1)
  g.addColorStop(1, look.colors.bg2)
  ctx.fillStyle = g
  if(!part||part==='window')ctx.fill()
  ctx.restore()
  if(part==='window')return
  // 角色（裁在窗口形状里）
  ctx.save()
  shapePath(ctx, win)
  ctx.clip()
  const headCx = (def.head[0] + def.head[2]) / 2
  let k: number
  let bottom: number
  if (win.shape === 'circle') {
    // 圆窗：头肩像，身子的切口落在圆的最下面（被圆遮住）
    k = (win.h * 0.94) / def.cellH
    bottom = win.cy + win.h / 2 + win.h * 0.02
  } else {
    // 矩形窗：身子的底边贴着窗口底边
    k = (win.h * 0.9) / def.cellH
    bottom = win.cy + win.h / 2
  }
  const dw = def.cellW * k
  const dh = def.cellH * k
  /**
   * 说话时角色在窗里抖：左右小幅晃、以身子底边中点为轴轻轻转、跟着字往下一顿一顿。
   * 只往下顿、转的时候整体再往下压一点：身子底边永远不离开窗口底边（矩形窗底边对齐不能露缝）。
   */
  const jit = look.shake * level
  // 幅度：晃 0.6% 窗宽、转 0.7°、顿 0.8% 窗高（上一版是 1.4% / 1.6° / 1.8%，用户嫌大）
  const jx = (Math.sin(t * 31) + Math.sin(t * 47 + 1.3)) * 0.5 * span * 0.006 * jit
  const rot = (Math.sin(t * 23) * 0.7 * jit * Math.PI) / 180
  const bob = span * 0.008 * jit * Math.pow(0.5 + 0.5 * Math.sin(t * 15), 2)
  const sink = (dw / 2) * Math.abs(Math.sin(rot)) + bob
  ctx.translate(win.cx + jx, bottom + sink)
  ctx.rotate(rot)
  if (flip) ctx.scale(-1, 1)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  if(!part||part==='actor')ctx.drawImage(atlas, cell * def.cellW, 0, def.cellW, def.cellH, -headCx * k, -dh, dw, dh)
  ctx.restore()
  if(part==='actor')return
  // 描边
  ctx.save()
  shapePath(ctx, win)
  ctx.lineWidth = Math.max(2, span * look.ringWidth)
  ctx.strokeStyle = look.colors.ring
  ctx.stroke()
  ctx.restore()
}
