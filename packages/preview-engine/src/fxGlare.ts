import {
  clamp,
  drawBloomLevels,
  extractHighlights,
  glowSizePx,
  tintMultipliers,
  type Highlights
} from './glowCore'
import { numParam, strParam, type MotionValues } from './motionParams'
import { previewLog } from './previewLog'

type FxItem = { id: string; params?: MotionValues; time?: number }
type Box = { x: number; y: number; w: number; h: number }
type Peak = { x: number; y: number; luma: number; r: number; g: number; b: number }

export const GLARE_IDS = [
  'fx-hl-bloom',
  'fx-hl-star',
  'fx-hl-cross',
  'fx-hl-heart',
  'fx-hl-ghost',
  'fx-hl-streak',
  'fx-hl-spark',
  'fx-hl-iris',
  'fx-hl-orb',
  'fx-hl-beam'
] as const

function valuesOf(item: FxItem): MotionValues {
  return item.params ?? {}
}

function max3(r: number, g: number, b: number): number {
  return Math.max(r, g, b) / 255
}

/**
 * 每个辉光效果对「什么算高光」的口径。
 *
 * 这是修掉「柔光素材上一点光都不出」的关键旋钮：
 * - 0 = 纯绝对亮度阈值，整片亮部一起绽放。太阳本体、灯箱、白墙、逆光发丝都算高光。
 *   辉光 / 光束 / 宽光这类「面」状光效要的就是这个。
 * - 越大 = 越只认「比周围明显更亮的点」。碎钻 / 光球 / 光圈星 / 爱心都是在**点**上盖图案，
 *   需要可分辨的峰值，否则一片过曝区里会盖出一堆重叠的图案。
 *
 * 原实现相当于所有效果都用 1.0 的**硬门**（`smoothstep(0.016,0.07,residual)` 直接相乘），
 * 于是大面积过曝区域内部 residual≈0、门恒为 0 —— 最该发光的地方反而没光。
 */
const GLARE_LOCALNESS: Record<string, number> = {
  'fx-hl-bloom': 0,
  'fx-hl-beam': 0.15,
  'fx-hl-streak': 0.2,
  'fx-hl-star': 0.25,
  'fx-hl-cross': 0.25,
  'fx-hl-spark': 0.55,
  'fx-hl-orb': 0.45,
  'fx-hl-iris': 0.45,
  'fx-hl-ghost': 0.45,
  'fx-hl-heart': 0.45
}

let mirrorPlate: HTMLCanvasElement | null = null
let smearWork: HTMLCanvasElement | null = null
let smearAcc: HTMLCanvasElement | null = null
let streakKernel: HTMLCanvasElement | null = null
let orbKernel: HTMLCanvasElement | null = null
let irisKernel: HTMLCanvasElement | null = null

function canvasOf(holder: HTMLCanvasElement | null, width: number, height: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const canvas = holder ?? document.createElement('canvas')
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = Math.max(2, Math.round(width))
    canvas.height = Math.max(2, Math.round(height))
  }
  return canvas
}

function boxRect(box: Box, maxW: number, maxH: number): { x: number; y: number; w: number; h: number } {
  const x = clamp(Math.round(box.x), 0, maxW)
  const y = clamp(Math.round(box.y), 0, maxH)
  const w = clamp(Math.round(box.w), 1, maxW - x)
  const h = clamp(Math.round(box.h), 1, maxH - y)
  return { x, y, w, h }
}

function getStreakKernel(): HTMLCanvasElement | null {
  if (streakKernel) return streakKernel
  const canvas = canvasOf(null, 384, 24)
  if (!canvas) return null
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const w = canvas.width
  const h = canvas.height
  const img = ctx.createImageData(w, h)
  const cx = (w - 1) / 2
  const cy = (h - 1) / 2
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const nx = Math.abs(x - cx) / cx
      const ny = Math.abs(y - cy) / Math.max(0.5, cy)
      const along = Math.exp(-nx * nx * 4.8)
      const across = Math.exp(-ny * ny * 7.5)
      const core = Math.exp(-nx * 10) * Math.exp(-ny * ny * 18)
      const a = clamp(along * across * 0.85 + core * 0.55, 0, 1)
      const fringe = (x - cx) / cx
      const i = (y * w + x) * 4
      img.data[i] = Math.round(255 * clamp(0.86 + fringe * 0.12, 0.7, 1))
      img.data[i + 1] = Math.round(255 * clamp(0.93 - Math.abs(fringe) * 0.06, 0.75, 1))
      img.data[i + 2] = Math.round(255 * clamp(0.98 - fringe * 0.16, 0.7, 1))
      img.data[i + 3] = Math.round(a * 255)
    }
  }
  ctx.putImageData(img, 0, 0)
  streakKernel = canvas
  return canvas
}

function hexRgb(hex: string): [number, number, number] {
  const raw = hex.replace('#', '')
  const n = parseInt(raw.length === 3 ? raw.split('').map((ch) => ch + ch).join('') : raw, 16)
  if (!Number.isFinite(n)) return [251, 113, 133]
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function rgba(rgb: [number, number, number], a: number): string {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${clamp(a, 0, 1)})`
}

/** Wolfram / Shadertoy Neon Love heart curve. */
function heartCurve(t: number): { x: number; y: number } {
  const s = Math.sin(t)
  return {
    x: 16 * s * s * s,
    y: -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))
  }
}

function pathHeartOutline(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale: number): void {
  ctx.beginPath()
  const steps = 96
  for (let i = 0; i <= steps; i += 1) {
    const p = heartCurve((i / steps) * Math.PI * 2)
    const x = cx + p.x * scale
    const y = cy + p.y * scale
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
}

function strokeHeartGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  color: [number, number, number],
  width: number,
  blur: number,
  alpha: number
): void {
  pathHeartOutline(ctx, cx, cy, scale)
  ctx.strokeStyle = rgba(color, alpha)
  ctx.lineWidth = width
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.shadowColor = rgba(color, Math.min(1, alpha * 1.4))
  ctx.shadowBlur = blur
  ctx.stroke()
  ctx.shadowBlur = 0
}

function drawFiberTrail(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  t0: number,
  length: number,
  color: [number, number, number],
  amount: number,
  minStroke = 0.8
): void {
  const steps = 40
  ctx.globalCompositeOperation = 'screen'
  for (let i = 0; i <= steps; i += 1) {
    const u = i / steps
    const p = heartCurve(t0 + u * length)
    const x = cx + p.x * scale
    const y = cy + p.y * scale
    const fade = u * u * (3 - 2 * u)
    // 光点半径同理按画幅走，写死 1.2px 会让预览的拖尾比成片粗一倍
    const r = Math.max(minStroke * 1.5, scale * (0.09 + 0.2 * fade))
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.4)
    g.addColorStop(0, `rgba(255,255,255,${0.95 * fade * amount})`)
    g.addColorStop(0.16, rgba(color, 0.72 * fade * amount))
    g.addColorStop(0.5, rgba(color, 0.22 * fade * amount))
    g.addColorStop(1, rgba(color, 0))
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, r * 3.4, 0, Math.PI * 2)
    ctx.fill()
  }
}

/**
 * @param minStroke 线宽下限（像素）。
 *
 * 这个下限必须**跟着画幅走**，不能写死。原来三层描边的下限是 2.4 / 1.4 / 0.8 裸像素，
 * 于是 480×270 预览上心形只有 20~35 像素大、线宽被下限顶到 2.4px（占心宽 12%，很粗），
 * 而 1920×1080 导出时心形 80~140 像素、线宽按比例算到 4.8px（只占 3.5%，细得多）。
 * 量下来预览与导出的 99 分位亮度增益差了 96%（tmp-audit/glow.cjs），是全部发光效果里
 * 唯一还不一致的一个。下限本来的用意只是「别细到亚像素看不见」，按短边取一个很小的
 * 比例就够。
 */
function drawFiberHeart(
  dest: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  time: number,
  amount: number,
  colorHex: string,
  minStroke = 0.8
): void {
  const scale = size / 16
  const pink = hexRgb(colorHex)
  const cyan: [number, number, number] = [90, 170, 255]
  const t = ((time * 0.72) % 1) * Math.PI * 2
  dest.save()
  dest.globalCompositeOperation = 'screen'
  dest.filter = 'none'
  strokeHeartGlow(dest, cx, cy, scale, pink, Math.max(minStroke * 3, scale * 0.55), scale * 1.8, amount * 0.22)
  strokeHeartGlow(dest, cx, cy, scale, pink, Math.max(minStroke * 1.75, scale * 0.28), scale * 0.7, amount * 0.45)
  strokeHeartGlow(dest, cx, cy, scale, [255, 255, 255], Math.max(minStroke, scale * 0.1), 0, amount * 0.55)
  dest.restore()
  dest.save()
  drawFiberTrail(dest, cx, cy, scale, t, 0.9, pink, amount, minStroke)
  drawFiberTrail(dest, cx, cy, scale, t + Math.PI * 1.08, 0.9, cyan, amount * 0.9, minStroke)
  dest.restore()
}

function getOrbKernel(): HTMLCanvasElement | null {
  if (orbKernel) return orbKernel
  const canvas = canvasOf(null, 96, 96)
  if (!canvas) return null
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const g = ctx.createRadialGradient(48, 48, 0, 48, 48, 46)
  g.addColorStop(0, 'rgba(255,255,255,0.95)')
  g.addColorStop(0.18, 'rgba(255,250,230,0.55)')
  g.addColorStop(0.55, 'rgba(255,220,160,0.16)')
  g.addColorStop(1, 'rgba(255,200,120,0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(48, 48, 46, 0, Math.PI * 2)
  ctx.fill()
  orbKernel = canvas
  return canvas
}

function getIrisKernel(): HTMLCanvasElement | null {
  if (irisKernel) return irisKernel
  const canvas = canvasOf(null, 96, 96)
  if (!canvas) return null
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.translate(48, 48)
  ctx.beginPath()
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2
    const px = Math.cos(a) * 30
    const py = Math.sin(a) * 30
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.filter = 'blur(1.8px)'
  ctx.strokeStyle = 'rgba(255,244,210,0.85)'
  ctx.lineWidth = 3.2
  ctx.stroke()
  ctx.fillStyle = 'rgba(255,244,210,0.08)'
  ctx.fill()
  ctx.filter = 'none'
  irisKernel = canvas
  return canvas
}

/**
 * 提取这一层画面里的高光，供辉光族使用。
 *
 * 已经收口到 {@link extractHighlights}，这里只负责把「效果 id → 局部对比口径」
 * 和「颜色参数 → 染色乘数」翻译过去。三件事和原实现不同：
 *
 * 1. `threshold` 现在是**绝对亮度**（0.5 就是亮度过半开始发光），不再是分位插值；
 * 2. 局部对比从硬门变成带下限的权重，平坦过曝区不会再被整片抹掉；
 * 3. 强度只写 alpha，不再重复乘进 RGB（原来是 gate² 衰减）。
 */
function sampleAndExtract(
  work: HTMLCanvasElement,
  box: Box,
  userThreshold: number,
  id: string,
  color: string | undefined
): Highlights | null {
  return extractHighlights(work, box, {
    threshold: userThreshold,
    localness: GLARE_LOCALNESS[id] ?? 0.25,
    // 颜色参数原来只有爱心读，其余九个效果的 color 是死的（改了画面毫无变化）。
    // 染色放进提取那一趟，顺手把所有分支都接上，不额外开画布。
    tint: tintMultipliers(color),
    slot: 'glare-sample'
  })
}

function collectBlobs(data: ImageData, minDist: number, maxCount: number): Peak[] {
  const { width, height, data: pix } = data
  const cand: Peak[] = []
  const rad = 3
  for (let y = rad; y < height - rad; y += 1) {
    for (let x = rad; x < width - rad; x += 1) {
      const i = (y * width + x) * 4
      if (pix[i + 3] < 28) continue
      const energy = max3(pix[i], pix[i + 1], pix[i + 2]) * (pix[i + 3] / 255)
      if (energy < 0.04) continue
      let peak = true
      for (let oy = -rad; oy <= rad && peak; oy += 1) {
        for (let ox = -rad; ox <= rad; ox += 1) {
          if (!ox && !oy) continue
          const j = ((y + oy) * width + (x + ox)) * 4
          const other = max3(pix[j], pix[j + 1], pix[j + 2]) * (pix[j + 3] / 255)
          if (other > energy + 0.004) {
            peak = false
            break
          }
        }
      }
      if (peak) cand.push({ x, y, luma: energy, r: pix[i], g: pix[i + 1], b: pix[i + 2] })
    }
  }
  cand.sort((a, b) => b.luma - a.luma)
  const picked: Peak[] = []
  const dist2 = minDist * minDist
  for (const p of cand) {
    if (picked.some((q) => (p.x - q.x) ** 2 + (p.y - q.y) ** 2 < dist2)) continue
    picked.push(p)
    if (picked.length >= maxCount) break
  }
  return picked
}

/**
 * 单方向光效的视觉量级补偿。
 *
 * 归一化之后每条芒线各自 1 份能量，于是星芒（3 条交汇）天然比宽光 / 光束（1 条）
 * 亮 3 倍。物理上没错，但面板上都叫「强度 0.7」，用户会觉得后两个坏了。
 * 用一个倍数把它们补到同一可见量级（默认参数下峰值增益都落在 15~20 / 255）。
 *
 * 补偿放在**累加阶段**而不是最后的 globalAlpha 上：globalAlpha 会被夹到 1，
 * 一旦乘进去，`amount` 超过 0.45 之后滑块就再没有反应了。
 */
const SMEAR_GAIN: Record<string, number> = {
  'fx-hl-star': 1,
  'fx-hl-cross': 1.35,
  'fx-hl-spark': 1.5,
  'fx-hl-streak': 2.2,
  'fx-hl-beam': 2.1
}

function smearHighlightPlate(
  plate: HTMLCanvasElement,
  angles: number[],
  step: number,
  iters: number,
  fade: number,
  gain = 1
): HTMLCanvasElement | null {
  const acc = canvasOf(smearAcc, plate.width, plate.height)
  const tmp = canvasOf(smearWork, plate.width, plate.height)
  if (!acc || !tmp) return null
  smearAcc = acc
  smearWork = tmp
  const accCtx = acc.getContext('2d')
  const tmpCtx = tmp.getContext('2d')
  if (!accCtx || !tmpCtx) return null
  /**
   * 能量归一化。
   *
   * 涂抹是 `lighter`（加色）累加：每个方向是「中心 1 份 + 两侧各 Σfade^i 份」，
   * 再把所有方向加起来。默认星芒是 3 个方向 × (1 + 2×2.48) ≈ 18 份 —— 中心处
   * 直接 18 倍过曝，大片区域被烧成纯白。真实素材上量到默认参数的平均亮度增益
   * 高达 39/255（tmp-audit/glow.cjs），那不是「星芒」，是把画面糊掉。
   *
   * 按**单个方向**的总份数归一：每条芒线自己的能量回到原始高光板的量级，
   * 芒数越多中心自然越亮（那是物理上对的，星芒交汇处本来就该最亮），
   * 但不会再出现 18 倍过曝。`amount` 于是成为「相对原高光的强度」这个可预期的语义。
   *
   * 试过连 `angles.length` 一起除掉，那样峰值增益只剩 9/255（约 4%），
   * 星芒细到看不出来 —— 归一化的目标是**可预期**，不是「越弱越安全」。
   */
  let tail = 0
  for (let i = 1; i <= iters; i += 1) tail += fade ** i
  const norm = Math.max(0, gain) / (1 + 2 * tail)
  accCtx.setTransform(1, 0, 0, 1, 0, 0)
  accCtx.globalAlpha = 1
  accCtx.globalCompositeOperation = 'source-over'
  accCtx.clearRect(0, 0, acc.width, acc.height)
  accCtx.globalCompositeOperation = 'lighter'
  for (const ang of angles) {
    tmpCtx.setTransform(1, 0, 0, 1, 0, 0)
    tmpCtx.globalCompositeOperation = 'source-over'
    tmpCtx.globalAlpha = 1
    tmpCtx.clearRect(0, 0, tmp.width, tmp.height)
    tmpCtx.globalCompositeOperation = 'lighter'
    tmpCtx.drawImage(plate, 0, 0)
    const dx = Math.cos(ang) * step
    const dy = Math.sin(ang) * step
    for (let i = 1; i <= iters; i += 1) {
      tmpCtx.globalAlpha = fade ** i
      tmpCtx.drawImage(plate, dx * i, dy * i)
      tmpCtx.drawImage(plate, -dx * i, -dy * i)
    }
    accCtx.globalAlpha = norm
    accCtx.drawImage(tmp, 0, 0)
  }
  accCtx.globalAlpha = 1
  accCtx.globalCompositeOperation = 'source-over'
  return acc
}

/**
 * 给程序生成的光斑贴图上色。
 *
 * 光球 / 光圈 / 镜头光斑用的是预生成的暖白渐变 kernel，颜色参数原来完全没接进去
 * （改颜色画面毫无变化，tmp-audit/glow.cjs 把这一类统一报成「color 参数无效」）。
 *
 * 用 `source-atop` 而不是 `multiply`：`multiply` 要靠 `fillRect` 铺满，而铺满会把
 * dest 的 alpha 顶成 1，kernel 的径向衰减就没了 —— 结果是一个硬边方块。
 * `source-atop` 保留 dest alpha、只替换颜色，再配一个偏小的 globalAlpha
 * 让白热核心留一点白。
 */
const TINTED_KERNELS = new Map<string, HTMLCanvasElement>()

function tintKernel(
  kernel: HTMLCanvasElement | null,
  color: string | undefined,
  slot: string
): HTMLCanvasElement | null {
  if (!kernel || !color) return kernel
  const key = `${slot}|${color}|${kernel.width}x${kernel.height}`
  const hit = TINTED_KERNELS.get(key)
  if (hit) return hit
  const plate = canvasOf(null, kernel.width, kernel.height)
  if (!plate) return kernel
  const ctx = plate.getContext('2d')
  if (!ctx) return kernel
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  ctx.clearRect(0, 0, plate.width, plate.height)
  ctx.drawImage(kernel, 0, 0)
  ctx.globalCompositeOperation = 'source-atop'
  ctx.globalAlpha = 0.8
  ctx.fillStyle = color
  ctx.fillRect(0, 0, plate.width, plate.height)
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  // 颜色是用户随手拖的，别让缓存无限长
  if (TINTED_KERNELS.size > 24) {
    const oldest = TINTED_KERNELS.keys().next().value
    if (oldest) TINTED_KERNELS.delete(oldest)
  }
  TINTED_KERNELS.set(key, plate)
  return plate
}

/**
 * 「这一帧一个够亮的像素都没有」。
 *
 * 这是辉光族唯一的合法「什么都不画」分支，但原来它是静默的 —— 用户看到的是
 * 「加了效果画面毫无变化」，而日志里什么都没有。按 id 只报一次，同时累计次数。
 */
function glareMiss(id: string, asked: number, used: number): void {
  previewLog.warnOnce(`glare-miss:${id}`, 'effects', `「${id}」这一层没有超过亮度阈值的像素，不出光`, {
    面板阈值: asked,
    实际阈值: Number(used.toFixed(3)),
    提示: '把「亮度阈值」调低，或换一段有高光/过曝的素材'
  })
}

function peakToDest(peak: Peak, sw: number, sh: number, box: Box): { x: number; y: number } {
  return {
    x: box.x + (peak.x / Math.max(1, sw - 1)) * box.w,
    y: box.y + (peak.y / Math.max(1, sh - 1)) * box.h
  }
}

function stamp(
  dest: CanvasRenderingContext2D,
  kernel: HTMLCanvasElement,
  x: number,
  y: number,
  w: number,
  h: number,
  alpha: number,
  rotate = 0
): void {
  dest.save()
  dest.globalCompositeOperation = 'screen'
  dest.globalAlpha = clamp(alpha, 0, 1)
  dest.translate(x, y)
  dest.rotate(rotate)
  dest.drawImage(kernel, -w / 2, -h / 2, w, h)
  dest.restore()
}

export function applyReflectMirror(
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: Box,
  effects: FxItem[]
): void {
  const item = effects.find((fx) => fx.id === 'fx-mirror')
  if (!item) return
  const rect = boxRect(box, work.width, work.height)
  const { x, y, w, h } = rect
  if (w < 4 || h < 4) return
  const mode = strParam(valuesOf(item), 'mode', 'left-right')
  const plate = canvasOf(mirrorPlate, w, h)
  if (!plate) return
  mirrorPlate = plate
  const plateCtx = plate.getContext('2d')
  if (!plateCtx) return
  plateCtx.setTransform(1, 0, 0, 1, 0, 0)
  plateCtx.clearRect(0, 0, w, h)
  plateCtx.drawImage(work, x, y, w, h, 0, 0, w, h)
  workCtx.setTransform(1, 0, 0, 1, 0, 0)
  workCtx.save()
  workCtx.beginPath()
  workCtx.rect(x, y, w, h)
  workCtx.clip()
  const midW = Math.floor(w / 2)
  const midH = Math.floor(h / 2)
  if (mode === 'right-left') {
    workCtx.drawImage(plate, midW, 0, w - midW, h, x + midW, y, w - midW, h)
    workCtx.save()
    workCtx.translate(x + midW, y)
    workCtx.scale(-1, 1)
    workCtx.drawImage(plate, midW, 0, midW, h, 0, 0, midW, h)
    workCtx.restore()
  } else if (mode === 'top-bottom') {
    workCtx.drawImage(plate, 0, 0, w, midH, x, y, w, midH)
    workCtx.save()
    workCtx.translate(x, y + h)
    workCtx.scale(1, -1)
    workCtx.drawImage(plate, 0, 0, w, midH, 0, 0, w, midH)
    workCtx.restore()
  } else if (mode === 'bottom-top') {
    workCtx.drawImage(plate, 0, midH, w, h - midH, x, y + midH, w, h - midH)
    workCtx.save()
    workCtx.translate(x, y + midH)
    workCtx.scale(1, -1)
    workCtx.drawImage(plate, 0, midH, w, midH, 0, 0, w, midH)
    workCtx.restore()
  } else if (mode === 'quad') {
    workCtx.drawImage(plate, 0, 0, midW, midH, x, y, midW, midH)
    workCtx.save()
    workCtx.translate(x + w, y)
    workCtx.scale(-1, 1)
    workCtx.drawImage(plate, 0, 0, midW, midH, 0, 0, midW, midH)
    workCtx.restore()
    workCtx.save()
    workCtx.translate(x, y + h)
    workCtx.scale(1, -1)
    workCtx.drawImage(plate, 0, 0, midW, midH, 0, 0, midW, midH)
    workCtx.restore()
    workCtx.save()
    workCtx.translate(x + w, y + h)
    workCtx.scale(-1, -1)
    workCtx.drawImage(plate, 0, 0, midW, midH, 0, 0, midW, midH)
    workCtx.restore()
  } else {
    workCtx.drawImage(plate, 0, 0, midW, h, x, y, midW, h)
    workCtx.save()
    workCtx.translate(x + w, y)
    workCtx.scale(-1, 1)
    workCtx.drawImage(plate, 0, 0, midW, h, 0, 0, midW, h)
    workCtx.restore()
  }
  workCtx.restore()
}

export function applyGlareOverlay(
  dest: CanvasRenderingContext2D,
  work: HTMLCanvasElement,
  box: Box,
  effects: FxItem[]
): void {
  const items = effects.filter((item) => (GLARE_IDS as readonly string[]).includes(item.id))
  if (!items.length) return
  dest.save()
  dest.setTransform(1, 0, 0, 1, 0, 0)
  /**
   * 必须显式复位 filter。
   *
   * 这个函数是在 `dest.restore()` **之后**被调的，拿到的是调用方的画布状态 ——
   * 如果上游留着 `blur(...)`（`fx-blur` 这一层、或者别的地方忘了复位），辉光就会
   * 连带被模糊掉，而且是静默的。tmp-audit/fx-audit 的 `filterPollute` 检查就是抓这个：
   * 九个 `fx-hl-*` 全部命中（差异比例最高 0.9999，等于整幅画面都不一样）。
   *
   * 泄漏其实一直都在，只是修好发光之前这些效果几乎不出像素，差异低于检查的
   * 0.5% 阈值所以没被报出来。同阶段的 `applyLetterbox` 一直是显式复位的，
   * 这里是漏了。
   */
  dest.filter = 'none'
  dest.beginPath()
  dest.rect(box.x, box.y, box.w, box.h)
  dest.clip()
  for (const item of items) {
    const values = valuesOf(item)
    const threshold = numParam(values, 'threshold', 0.72)
    const amount = numParam(values, 'amount', 0.7)
    const size = numParam(values, 'size', 16)
    const time = item.time ?? 0
    const color = strParam(values, 'color', '') || undefined
    const minSide = Math.min(box.w, box.h)
    /**
     * 扩散半径按画幅归一化。
     *
     * 原来 `size` 直接当像素进 `blur()`：480×270 预览上调好的光晕，到 1920×1080
     * 导出时相对扩散只剩 1/4 —— 这就是「预览好看、成片发光变细」的来源。
     */
    const sizePx = glowSizePx(size, minSide)
    /**
     * 图案类光效（爱心 / 光球 / 光圈 / 光斑）的贴图尺寸本来就是按短边算的，
     * 保持原系数，只把 size 的比例关系换成和上面一致的写法。
     */
    const sizeK = Math.max(0.05, size / 16)
    const extracted = sampleAndExtract(work, box, threshold, item.id, color)
    if (!extracted) continue
    const { plate, sw, sh, data, coverage } = extracted
    // 这一帧压根没有够亮的像素：不画是对的，但要能查到原因
    if (coverage <= 0) {
      glareMiss(item.id, threshold, extracted.threshold)
      continue
    }
    if (item.id === 'fx-hl-bloom') {
      drawBloomLevels(dest, plate, box, { sizePx, amount, blend: 'screen' })
      continue
    }
    if (item.id === 'fx-hl-heart') {
      const heartColor = color ?? '#ff4d7a'
      const peaks = collectBlobs(data, Math.max(14, Math.min(sw, sh) * 0.16), 6)
      // 线宽下限按短边取 0.35%：480 档约 0.95px、1080 档约 3.8px，相对粗细一致
      const heartMinStroke = Math.max(0.6, minSide * 0.0035)
      peaks.forEach((peak, index) => {
        const p = peakToDest(peak, sw, sh, box)
        const s = minSide * 0.075 * sizeK * (0.7 + peak.luma * 0.55)
        drawFiberHeart(
          dest,
          p.x,
          p.y,
          s,
          time + index * 0.22,
          amount * (0.75 + peak.luma * 0.55),
          heartColor,
          heartMinStroke
        )
      })
      continue
    }
    if (item.id === 'fx-hl-ghost') {
      const blobs = collectBlobs(data, Math.max(14, Math.min(sw, sh) * 0.2), 5)
      const orb = tintKernel(getOrbKernel(), color, 'ghost')
      if (!orb) continue
      const cx = box.x + box.w / 2
      const cy = box.y + box.h / 2
      const ghosts = Math.max(2, Math.round(numParam(values, 'ghosts', 4)))
      blobs.forEach((blob) => {
        const p = peakToDest(blob, sw, sh, box)
        for (let g = 1; g <= ghosts; g += 1) {
          const t = g / (ghosts + 0.35)
          const gx = cx + (cx - p.x) * t
          const gy = cy + (cy - p.y) * t
          const s = minSide * (0.035 + t * 0.06) * sizeK
          stamp(dest, orb, gx, gy, s * 3.2, s * 2.3, amount * (0.6 - t * 0.12) * (0.4 + blob.luma))
        }
      })
      continue
    }
    if (
      item.id === 'fx-hl-star' ||
      item.id === 'fx-hl-cross' ||
      item.id === 'fx-hl-streak' ||
      item.id === 'fx-hl-spark' ||
      item.id === 'fx-hl-beam'
    ) {
      const rays =
        item.id === 'fx-hl-streak' || item.id === 'fx-hl-beam'
          ? 1
          : item.id === 'fx-hl-cross'
            ? 2
            : item.id === 'fx-hl-spark'
              ? 2
              : Math.max(2, Math.round(numParam(values, 'rays', 6) / 2))
      const base =
        item.id === 'fx-hl-cross'
          ? Math.PI / 4
          : item.id === 'fx-hl-beam'
            ? -Math.PI / 2
            : item.id === 'fx-hl-streak'
              ? 0
              : (numParam(values, 'angle', 12) * Math.PI) / 180
      const angles = Array.from({ length: rays }, (_, i) => base + (i * Math.PI) / rays)
      /**
       * 涂抹步长按**采样板**尺寸算，不能按 size 的裸像素算。
       *
       * 涂抹是在采样板（短边最多 540）上做的，而板的尺寸随画幅变。原来 step 只看 `size/16`，
       * 于是 1080 档的板更大、同样的步长扫出来的芒相对更短 —— 预览与成片的星芒长度不一致。
       */
      const spanRef = Math.max(24, Math.min(sw, sh))
      const step = Math.max(1, sizeK * spanRef * (item.id === 'fx-hl-spark' ? 0.012 : 0.022))
      const iters = item.id === 'fx-hl-spark' ? 6 : item.id === 'fx-hl-streak' || item.id === 'fx-hl-beam' ? 14 : 10
      const smeared = smearHighlightPlate(
        plate,
        angles,
        step,
        iters,
        item.id === 'fx-hl-spark' ? 0.62 : 0.72,
        SMEAR_GAIN[item.id] ?? 1
      )
      if (smeared) {
        dest.save()
        dest.globalCompositeOperation = 'screen'
        dest.globalAlpha = clamp(amount, 0, 1)
        dest.drawImage(smeared, box.x, box.y, box.w, box.h)
        dest.restore()
      }
      continue
    }
    const blobs = collectBlobs(
      data,
      Math.max(12, Math.min(sw, sh) * (item.id === 'fx-hl-spark' ? 0.1 : 0.16)),
      item.id === 'fx-hl-orb' || item.id === 'fx-hl-iris' ? 8 : 6
    )
    const orb = tintKernel(getOrbKernel(), color, 'orb')
    const iris = tintKernel(getIrisKernel(), color, 'iris')
    for (let i = 0; i < blobs.length; i += 1) {
      const blob = blobs[i]
      const p = peakToDest(blob, sw, sh, box)
      const weight = clamp(blob.luma * 1.35, 0.3, 1)
      const pulse = 0.82 + 0.18 * Math.abs(Math.sin(time * 2.6 + i * 0.9))
      const a = amount * weight * pulse
      /**
       * 光斑要盖得比高光本身**大**。
       *
       * 高光处的像素通常已经接近 255，`screen` 在那里加不出任何东西 ——
       * 看得见的只有溢到周围暗部的那一圈。原来的贴图尺寸只比高光点略大，
       * 于是真实素材上量到的峰值增益不到 1/255（等于没生效）。
       */
      if (item.id === 'fx-hl-iris' && iris) {
        const s = minSide * 0.05 * sizeK * (0.8 + weight * 0.35)
        stamp(dest, iris, p.x, p.y, s * 3.4, s * 3.4, a)
        continue
      }
      if (item.id === 'fx-hl-orb' && orb) {
        const s = minSide * 0.07 * sizeK * (0.8 + weight * 0.4)
        stamp(dest, orb, p.x, p.y, s * 3.6, s * 3.6, a)
      }
    }
  }
  dest.restore()
}

export function paintGlareThumb(ctx: CanvasRenderingContext2D, id: string, width: number, height: number): boolean {
  if (id === 'fx-flipview') {
    ctx.fillStyle = '#15171c'
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = '#38bdf8'
    ctx.fillRect(width * 0.18, height * 0.22, width * 0.28, height * 0.56)
    ctx.fillStyle = '#7dd3fc'
    ctx.fillRect(width * 0.54, height * 0.22, width * 0.28, height * 0.56)
    return true
  }
  if (!(GLARE_IDS as readonly string[]).includes(id)) return false
  ctx.fillStyle = '#15171c'
  ctx.fillRect(0, 0, width, height)
  const cx = width * 0.46
  const cy = height * 0.42
  ctx.fillStyle = '#f8fafc'
  ctx.beginPath()
  ctx.arc(cx, cy, Math.min(width, height) * 0.06, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalCompositeOperation = 'screen'
  if (id === 'fx-hl-heart') {
    drawFiberHeart(ctx, cx, cy, Math.min(width, height) * 0.16, 0.18, 0.95, '#ff4d7a')
  } else if (id === 'fx-hl-bloom' || id === 'fx-hl-orb') {
    const orb = getOrbKernel()
    if (orb) ctx.drawImage(orb, cx - 22, cy - 22, 44, 44)
  } else if (id === 'fx-hl-ghost') {
    const orb = getOrbKernel()
    if (orb) {
      ctx.globalAlpha = 0.7
      ctx.drawImage(orb, width * 0.56, height * 0.5, 22, 16)
    }
  } else {
    const streak = getStreakKernel()
    if (streak) {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.drawImage(streak, -28, -3, 56, 6)
      ctx.rotate(Math.PI / 3)
      ctx.drawImage(streak, -22, -2.5, 44, 5)
      ctx.restore()
    }
  }
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  return true
}
