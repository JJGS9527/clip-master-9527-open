/**
 * 转场「人物聚焦」分类（tr-eb1-）：配套的七个转场，按《剪辑技巧整理》里的场景切换手法做：
 * - 遮挡转场：一块离镜头很近的暗色前景从画面前扫过，盖满的那一刻换镜头（拍摄时用手 / 物体挡镜头的效果）；
 * - 四格切换：上一段缩进四宫格的一格，另外三格弹出下一段，再从对角那格放大回全屏；
 * - 回忆白光：上一段变虚、提亮成一片柔白，下一段从白光里带着暖调浮出来（进回忆 / 出回忆）；
 * - 倒带：录像带倒放那种横向错位、扫描条、色差，最后定在下一段（时间回溯片头、「回到三天前」）；
 * - 圆角窗展开：下一段从画面中间的小圆角窗里放大铺满，上一段在后面压暗、轻轻退后（蒙版逐渐展开）；
 * - 蜡笔涂满：粗蜡笔来回涂满画面再擦开，露出下一段（手作感段落切换，笔触在 eb1Craft.ts）；
 * - 漏光转场：一团暖色漏光从左扫到右，过曝成暖白的那一下换镜头（vlog 换场景）。
 *
 * 和 transitions.ts 里的其它转场一样画在透明的 mix plate 上：a / b 是两侧整帧画面，
 * t 是缓动后的进度，progress 是线性进度，amp 是「强度」。返回 false = 不是这里的转场。
 */

import { inkStrokes, lightLeak, scribbleFill, wobblePts } from './eb1Craft'

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function easeOut3(t: number): number {
  return 1 - Math.pow(1 - clamp01(t), 3)
}

function easeInOut3(t: number): number {
  const p = clamp01(t)
  return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2
}

function backOut(t: number, s = 1.4): number {
  const u = clamp01(t) - 1
  return 1 + (s + 1) * u * u * u + s * u * u
}

/** 圆角矩形路径（新起一条路径；不用 ctx.roundRect，和引擎其它地方一样用 arcTo 画） */
function rrect(dest: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  dest.beginPath()
  dest.moveTo(x + rr, y)
  dest.arcTo(x + w, y, x + w, y + h, rr)
  dest.arcTo(x + w, y + h, x, y + h, rr)
  dest.arcTo(x, y + h, x, y, rr)
  dest.arcTo(x, y, x + w, y, rr)
  dest.closePath()
}

/** 按中心缩放 / 平移把一侧画面画上去 */
function draw(
  dest: CanvasRenderingContext2D,
  src: HTMLCanvasElement,
  width: number,
  height: number,
  o: { x?: number; y?: number; scale?: number; alpha?: number; filter?: string } = {}
): void {
  dest.save()
  dest.globalAlpha = clamp01(o.alpha ?? 1)
  dest.filter = o.filter ?? 'none'
  dest.translate(width / 2 + (o.x ?? 0), height / 2 + (o.y ?? 0))
  const s = o.scale ?? 1
  if (s !== 1) dest.scale(s, s)
  dest.drawImage(src, -width / 2, -height / 2)
  dest.restore()
}

/** 把整帧画面缩进一个矩形格子里（cover 裁切，圆角） */
function drawInto(
  dest: CanvasRenderingContext2D,
  src: HTMLCanvasElement,
  width: number,
  height: number,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  alpha = 1
): void {
  if (w <= 1 || h <= 1) return
  dest.save()
  dest.globalAlpha = clamp01(alpha)
  rrect(dest, x, y, w, h, r)
  dest.clip()
  const k = Math.max(w / width, h / height)
  dest.drawImage(src, x + (w - width * k) / 2, y + (h - height * k) / 2, width * k, height * k)
  dest.restore()
}

/** 遮挡转场：暗色前景从左往右扫过，正中间完全盖住时换成下一段 */
function occlude(dest: CanvasRenderingContext2D, a: HTMLCanvasElement, b: HTMLCanvasElement, width: number, height: number, t: number, amp: number): void {
  const pan = width * 0.05 * amp
  if (t < 0.5) draw(dest, a, width, height, { x: -t * 2 * pan, scale: 1 + t * 0.04 })
  else draw(dest, b, width, height, { x: (1 - t) * 2 * pan, scale: 1 + (1 - t) * 0.04 })
  // 前景：一块宽 1.36 个画宽的暗色块，两边羽化 0.16 个画宽；中心从画外 -0.7W 走到 1.7W，
  // 只在 t = 0.5 前后很短的一下完全盖满（真实的遮挡转场里全黑只有一两帧）
  const half = width * 0.68
  const feather = width * 0.16
  const cx = lerp(-0.7 * width, 1.7 * width, t)
  const x0 = cx - half
  const x1 = cx + half
  const g = dest.createLinearGradient(x0, 0, x1, 0)
  const f = feather / (x1 - x0)
  g.addColorStop(0, 'rgba(14,11,9,0)')
  g.addColorStop(f, 'rgba(14,11,9,0.97)')
  g.addColorStop(0.5, 'rgba(22,17,13,1)')
  g.addColorStop(1 - f, 'rgba(14,11,9,0.97)')
  g.addColorStop(1, 'rgba(14,11,9,0)')
  dest.save()
  dest.fillStyle = g
  dest.fillRect(x0, 0, x1 - x0, height)
  // 前景边缘一点暖色反光，像离镜头很近的手 / 衣服
  const rim = dest.createLinearGradient(x1 - feather, 0, x1, 0)
  rim.addColorStop(0, 'rgba(120,80,50,0)')
  rim.addColorStop(0.5, 'rgba(120,80,50,0.18)')
  rim.addColorStop(1, 'rgba(120,80,50,0)')
  dest.fillStyle = rim
  dest.fillRect(x1 - feather, 0, feather, height)
  dest.restore()
}

/** 四格切换：上一段缩进左上格，另外三格依次弹出下一段，最后右下格放大回全屏 */
function quad(dest: CanvasRenderingContext2D, a: HTMLCanvasElement, b: HTMLCanvasElement, width: number, height: number, progress: number): void {
  const gap = Math.min(width, height) * 0.014
  const cw = (width - gap * 3) / 2
  const ch = (height - gap * 3) / 2
  const cells: Array<[number, number]> = [
    [gap, gap],
    [gap * 2 + cw, gap],
    [gap, gap * 2 + ch],
    [gap * 2 + cw, gap * 2 + ch]
  ]
  const r = Math.min(cw, ch) * 0.06
  dest.fillStyle = '#F4F1EA'
  dest.fillRect(0, 0, width, height)
  if (progress < 0.55) {
    // 第一段：A 从全屏缩进左上格（0 → 0.3），B 的三格依次弹出（0.12 → 0.5）
    const k = easeInOut3(progress / 0.3)
    const [gx, gy] = cells[0]
    drawInto(dest, a, width, height, lerp(0, gx, k), lerp(0, gy, k), lerp(width, cw, k), lerp(height, ch, k), r * k)
    for (let i = 1; i < 4; i += 1) {
      const u = clamp01((progress - 0.12 - (i - 1) * 0.08) / 0.2)
      if (u <= 0) continue
      const s = Math.max(0.001, backOut(u, 1.6))
      const [x, y] = cells[i]
      drawInto(dest, b, width, height, x + (cw * (1 - s)) / 2, y + (ch * (1 - s)) / 2, cw * s, ch * s, r, clamp01(u * 2.5))
    }
  } else {
    // 第二段：右下格放大回全屏，其它格子停在原位被盖住
    const k = easeInOut3((progress - 0.55) / 0.45)
    drawInto(dest, a, width, height, cells[0][0], cells[0][1], cw, ch, r, 1 - k)
    drawInto(dest, b, width, height, cells[1][0], cells[1][1], cw, ch, r)
    drawInto(dest, b, width, height, cells[2][0], cells[2][1], cw, ch, r)
    const [x, y] = cells[3]
    drawInto(dest, b, width, height, lerp(x, 0, k), lerp(y, 0, k), lerp(cw, width, k), lerp(ch, height, k), r * (1 - k))
  }
}

/** 回忆白光：A 变虚提亮到一片柔白，B 带着暖调从白光里浮出来、慢慢回到正常色 */
function memory(dest: CanvasRenderingContext2D, a: HTMLCanvasElement, b: HTMLCanvasElement, width: number, height: number, t: number, amp: number): void {
  const blurMax = Math.min(width, height) * 0.025 * amp
  const glow = Math.exp(-((t - 0.5) ** 2) / 0.045)
  if (t < 0.5) {
    const u = t / 0.5
    draw(dest, a, width, height, { scale: 1 + u * 0.05, filter: `blur(${(u * blurMax).toFixed(1)}px) brightness(${(1 + u * 0.5).toFixed(2)})` })
  } else {
    const u = (1 - t) / 0.5
    draw(dest, b, width, height, {
      scale: 1 + u * 0.05,
      filter: `blur(${(u * blurMax).toFixed(1)}px) brightness(${(1 + u * 0.45).toFixed(2)}) saturate(${(1 - u * 0.4).toFixed(2)}) sepia(${(u * 0.35).toFixed(2)})`
    })
  }
  // 柔白：中间亮、四周稍暗一点（不是闪白那种硬白）
  dest.save()
  const rg = dest.createRadialGradient(width / 2, height * 0.45, 0, width / 2, height * 0.45, Math.hypot(width, height) * 0.6)
  rg.addColorStop(0, `rgba(255,252,244,${(glow * 0.96).toFixed(3)})`)
  rg.addColorStop(1, `rgba(250,238,220,${(glow * 0.82).toFixed(3)})`)
  dest.fillStyle = rg
  dest.fillRect(0, 0, width, height)
  dest.restore()
}

/** 倒带：横向错位 + 扫描条 + 色差，0.62 之前是倒着走的上一段，之后定在下一段并很快稳住 */
function rewind(dest: CanvasRenderingContext2D, a: HTMLCanvasElement, b: HTMLCanvasElement, width: number, height: number, progress: number, amp: number): void {
  const cut = 0.62
  const src = progress < cut ? a : b
  const k = progress < cut ? Math.min(1, progress / 0.25) : Math.max(0, 1 - (progress - cut) / 0.3)
  const step = Math.floor(progress * 60)
  const bands = 14
  const bh = height / bands
  // 分条横向错位（每条按自己的相位来回抽）
  for (let i = 0; i < bands; i += 1) {
    const ph = Math.sin(step * 0.9 + i * 1.7) * Math.cos(i * 0.6 + step * 0.35)
    const dx = ph * width * 0.035 * k * amp
    const y = i * bh
    dest.drawImage(src, 0, y, width, bh + 1, dx, y, width, bh + 1)
  }
  if (k > 0.02) {
    // 色差：红 / 青两层错开叠在上面
    dest.save()
    dest.globalCompositeOperation = 'screen'
    dest.globalAlpha = 0.28 * k
    dest.filter = 'sepia(1) saturate(6) hue-rotate(-50deg)'
    dest.drawImage(src, width * 0.008 * k * amp, 0)
    dest.filter = 'sepia(1) saturate(6) hue-rotate(140deg)'
    dest.drawImage(src, -width * 0.008 * k * amp, 0)
    dest.restore()
    // 扫描条：两道白色噪条从下往上走
    dest.save()
    for (let j = 0; j < 2; j += 1) {
      const y = (((1 - progress * 3.2 - j * 0.45) % 1) + 1) % 1
      const h = height * (0.025 + j * 0.015)
      const g = dest.createLinearGradient(0, y * height - h, 0, y * height + h)
      g.addColorStop(0, 'rgba(255,255,255,0)')
      g.addColorStop(0.5, `rgba(255,255,255,${(0.42 * k).toFixed(3)})`)
      g.addColorStop(1, 'rgba(255,255,255,0)')
      dest.fillStyle = g
      dest.fillRect(0, y * height - h, width, h * 2)
    }
    // 细横纹
    dest.fillStyle = `rgba(0,0,0,${(0.16 * k).toFixed(3)})`
    const line = Math.max(1, Math.round(height / 240))
    for (let y = 0; y < height; y += line * 3) dest.fillRect(0, y, width, line)
    dest.restore()
  }
  // 倒带符号（只在倒放那一段）
  if (progress < cut) {
    const s = Math.min(width, height) * 0.06
    const x = width * 0.07
    const y = height * 0.09
    dest.save()
    dest.globalAlpha = Math.sin(step * 0.8) > -0.3 ? 0.92 : 0.35
    dest.fillStyle = '#FFFFFF'
    dest.shadowColor = 'rgba(0,0,0,0.5)'
    dest.shadowBlur = s * 0.2
    for (let i = 0; i < 2; i += 1) {
      const ox = x + i * s * 0.62
      dest.beginPath()
      dest.moveTo(ox + s * 0.62, y)
      dest.lineTo(ox, y + s * 0.4)
      dest.lineTo(ox + s * 0.62, y + s * 0.8)
      dest.closePath()
      dest.fill()
    }
    dest.restore()
  }
}

/** 圆角窗展开：B 从画面中上部的小圆角窗放大铺满，A 在后面压暗、轻轻退后 */
function windowOpen(dest: CanvasRenderingContext2D, a: HTMLCanvasElement, b: HTMLCanvasElement, width: number, height: number, t: number, amp: number): void {
  const k = easeOut3(clamp01(t * 1.08))
  draw(dest, a, width, height, { scale: 1 - k * 0.06 * amp })
  dest.save()
  dest.fillStyle = `rgba(0,0,0,${(k * 0.42).toFixed(3)})`
  dest.fillRect(0, 0, width, height)
  dest.restore()
  const S = Math.min(width, height)
  const w0 = S * 0.22
  const h0 = S * 0.22
  const w = lerp(w0, width, k)
  const h = lerp(h0, height, k)
  const cx = width / 2
  const cy = lerp(height * 0.42, height / 2, k)
  const r = lerp(S * 0.06, 0, Math.pow(k, 3))
  const x = cx - w / 2
  const y = cy - h / 2
  if (k < 0.995) {
    dest.save()
    dest.shadowColor = 'rgba(0,0,0,0.45)'
    dest.shadowBlur = S * 0.04
    dest.shadowOffsetY = S * 0.012
    dest.fillStyle = '#000'
    rrect(dest, x, y, w, h, r)
    dest.fill()
    dest.restore()
  }
  dest.save()
  rrect(dest, x, y, w, h, r)
  dest.clip()
  // 窗里的画面比窗大一点、跟着窗一起放大（cover 铺满窗，再额外放大 12% 收回）
  const cover = Math.max(w / width, h / height) * lerp(1.12, 1, k)
  dest.drawImage(b, cx - (width * cover) / 2, cy - (height * cover) / 2, width * cover, height * cover)
  dest.restore()
  if (k < 0.98) {
    dest.save()
    dest.strokeStyle = `rgba(255,255,255,${(0.85 * (1 - k)).toFixed(3)})`
    dest.lineWidth = Math.max(1.5, S * 0.006)
    rrect(dest, x, y, w, h, r)
    dest.stroke()
    dest.restore()
  }
}

/**
 * 蜡笔涂满：一支粗蜡笔从左上开始来回涂（奶油桃色，带蜡笔纹），涂满画面那一下换成下一段，
 * 再从同一头开始把蜡笔「擦掉」露出下一段。手作感的段落切换（vlog、手帐感片子）。
 */
function scribble(dest: CanvasRenderingContext2D, a: HTMLCanvasElement, b: HTMLCanvasElement, width: number, height: number, progress: number, amp: number): void {
  const S = Math.min(width, height)
  const lw = S * 0.3
  const pts = wobblePts(scribbleFill(width, height, lw, 3), lw * 0.06 * amp, 2)
  const cover = progress < 0.5
  draw(dest, cover ? a : b, width, height, { scale: cover ? 1 + progress * 0.03 : 1 + (1 - progress) * 0.03 })
  // 匀速涂、匀速擦（缓动会让中间那几行一闪而过，看不出是在涂）
  const u = cover ? clamp01(progress / 0.48) : 1
  const from = cover ? 0 : clamp01((progress - 0.52) / 0.48)
  if (u <= from) return
  dest.save()
  // 实心底（保证涂满那一刻完全盖住），再叠一层浅色蜡笔纹
  inkStrokes(dest, [pts], u, '#F2CDB5', lw, { from })
  inkStrokes(dest, [pts], u, '#F8DFCC', lw * 0.42, { crayon: true, from, seed: 1 })
  dest.restore()
}

/** 漏光转场：一团暖色漏光从左扫到右，正中间过曝成一片暖白的那一下换镜头 */
function leak(dest: CanvasRenderingContext2D, a: HTMLCanvasElement, b: HTMLCanvasElement, width: number, height: number, progress: number, amp: number): void {
  const S = Math.min(width, height)
  const glow = Math.exp(-((progress - 0.5) ** 2) / 0.018)
  const near = Math.exp(-((progress - 0.5) ** 2) / 0.08)
  const blur = (near * S * 0.012 * amp).toFixed(1)
  if (progress < 0.5) draw(dest, a, width, height, { scale: 1 + near * 0.04, filter: `blur(${blur}px) brightness(${(1 + near * 0.35).toFixed(2)})` })
  else draw(dest, b, width, height, { scale: 1 + near * 0.04, filter: `blur(${blur}px) brightness(${(1 + near * 0.35).toFixed(2)}) sepia(${(near * 0.25).toFixed(2)})` })
  lightLeak(dest, width, height, progress * 3, Math.min(1, (0.55 + near * 0.6) * amp), 'warm', { sweep: progress, seed: 4 })
  if (near > 0.2) lightLeak(dest, width, height, progress * 2 + 1, near * 0.7 * amp, 'rose', { sweep: 1 - progress, seed: 9 })
  dest.save()
  // 过曝是暖橘色的（回忆白光是柔白），一眼能分开
  dest.fillStyle = `rgba(255,214,168,${(glow * 0.9).toFixed(3)})`
  dest.fillRect(0, 0, width, height)
  dest.restore()
}

export const EB1_TRANSITION_IDS = new Set(['tr-eb1-occlude', 'tr-eb1-quad', 'tr-eb1-memory', 'tr-eb1-rewind', 'tr-eb1-window', 'tr-eb1-scribble', 'tr-eb1-leak'])

export function paintEb1Transition(
  dest: CanvasRenderingContext2D,
  a: HTMLCanvasElement,
  b: HTMLCanvasElement,
  width: number,
  height: number,
  id: string,
  t: number,
  progress: number,
  amp: number
): boolean {
  if (!EB1_TRANSITION_IDS.has(id)) return false
  if (id === 'tr-eb1-occlude') occlude(dest, a, b, width, height, t, amp)
  else if (id === 'tr-eb1-quad') quad(dest, a, b, width, height, progress)
  else if (id === 'tr-eb1-memory') memory(dest, a, b, width, height, t, amp)
  else if (id === 'tr-eb1-rewind') rewind(dest, a, b, width, height, progress, amp)
  else if (id === 'tr-eb1-scribble') scribble(dest, a, b, width, height, progress, amp)
  else if (id === 'tr-eb1-leak') leak(dest, a, b, width, height, progress, amp)
  else windowOpen(dest, a, b, width, height, t, amp)
  return true
}
