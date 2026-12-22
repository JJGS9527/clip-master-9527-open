/**
 * 发光 / 辉光的共用内核。
 *
 * ## 为什么要单独抽一层
 *
 * 发光类效果原来分散在四个模块里各写一遍，而且四份实现各自都错了一部分。
 * 用 tmp-audit/glow.cjs 拿真实帧量过一轮（落日逆光 talk / 稻田柔光 city / 中间态 scene，
 * 480 预览档与 1920 导出档各一遍），19 个发光效果里 **14 个在真实素材上完全没生效**
 * —— 强度拉满、阈值拉到最低都测不出亮度变化。剩下 5 个（星芒族）默认参数下的平均
 * 亮度增益是 0.4~1.1 / 255，也就是 0.2%~0.4%，肉眼基本看不出来。
 *
 * 四个独立的根因：
 *
 * 1. **阈值不是绝对亮度，而是「86 分位 → 99.7 分位之间插值」**。默认 0.86 时实际落在
 *    约 99.5 分位，只有最亮的 0.5% 像素能进门。滑块推到最低也只能退到约 93 分位 ——
 *    面板上写着「亮度阈值」，但用户无论怎么调都做不到「亮度大于一半就发光」。
 * 2. **局部对比门是硬门**：`smoothstep(0.016, 0.07, 亮度 − 局部均值)`。太阳本体、灯箱、
 *    白墙这类**大面积**过曝区域内部处处相等，residual≈0，门恒为 0 —— 最该发光的地方
 *    反而一点光都不出。口播实拍的柔光布光更是整幅都过不了门。
 * 3. **gate 被乘了两次**。Canvas 的 `getImageData/putImageData` 是非预乘的，原实现把
 *    gate 乘进 RGB 之后又写进 alpha，浏览器合成时再按 alpha 混一次 → 有效强度是 gate²。
 *    gate=0.3 时只剩 0.09。
 * 4. **一半的发光画在主画面下面**。`fx-glow`/`fx-bloom`/`fx-dream`/`fx-anamorphic`/
 *    `fx-godrays`/`fx-softglow`/`fx-neonedge` 都在 `dest.drawImage(work)` 之前绘制，
 *    而满屏不透明素材会把它们 100% 覆盖掉。
 *
 * 这个模块只解决 1~3（提取与叠加），第 4 条由调用方改绘制时机。
 *
 * ## 单位约定
 *
 * 所有「尺寸」参数一律经 {@link glowSizePx} 换算：面板量级（4..56，16 为中性）→
 * 当前画幅短边的比例像素。原来 `size` 直接进 `filter: blur(Npx)`，那是**目标画布的
 * 绝对像素** —— 480×270 预览上调好的光晕，到 1920×1080 导出时相对扩散只有 1/4。
 */

/** 面板的 size 量级里，哪个值算「中性」（换算系数为 1）。 */
const SIZE_NEUTRAL = 16

/** 中性 size 在短边上占的比例。16 / 270 ≈ 0.04，沿用原预览档的观感做基准。 */
const SIZE_RATIO = 0.04

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

/**
 * 把面板上的 size 换算成当前画幅下的像素。
 *
 * @param size    面板值（约 4..56，16 为中性）
 * @param minSide 当前绘制框的短边像素
 * @param ratio   中性 size 占短边的比例，默认 {@link SIZE_RATIO}
 */
export function glowSizePx(size: number, minSide: number, ratio = SIZE_RATIO): number {
  const k = Math.max(0.05, size / SIZE_NEUTRAL)
  return Math.max(1, k * Math.max(8, minSide) * ratio)
}

/**
 * 同 {@link glowSizePx}，但**保留符号**、也不设下限。
 *
 * 用于位移类参数（投影的水平 / 垂直偏移）：它们可以是负数，也可以正好是 0
 * （「不偏移」是合法值，不能被下限顶成 1px）。
 */
export function glowOffsetPx(value: number, minSide: number, ratio = SIZE_RATIO): number {
  if (!Number.isFinite(value) || value === 0) return 0
  const sign = value < 0 ? -1 : 1
  return sign * (Math.abs(value) / SIZE_NEUTRAL) * Math.max(8, minSide) * ratio
}

/** Unity URP Bloom FragPrefilter 的 soft-knee：阈值附近平滑过渡，不产生硬边。 */
export function softKnee(brightness: number, threshold: number, knee = 0.5): number {
  const k = Math.max(1e-4, threshold * knee)
  let soft = clamp(brightness - threshold + k, 0, 2 * k)
  soft = (soft * soft) / (4 * k)
  return Math.max(brightness - threshold, soft) / Math.max(brightness, 1e-4)
}

// ---------------------------------------------------------------------------
// 画布池
// ---------------------------------------------------------------------------

const plates = new Map<string, HTMLCanvasElement>()

/**
 * 按用途 + 尺寸复用画布。
 *
 * 发光是逐帧逐效果调的，每次 `createElement('canvas')` 会让显存持续增长；
 * 而同时存在的尺寸只有「预览 / 导出 / 复合片段」这么几种，留 8 个够用。
 */
export function glowPlate(slot: string, width: number, height: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const w = Math.max(2, Math.round(width))
  const h = Math.max(2, Math.round(height))
  const key = `${slot}:${w}x${h}`
  const hit = plates.get(key)
  if (hit) return hit
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  if (plates.size > 24) {
    const oldest = plates.keys().next().value
    if (oldest) plates.delete(oldest)
  }
  plates.set(key, canvas)
  return canvas
}

// ---------------------------------------------------------------------------
// 颜色
// ---------------------------------------------------------------------------

/** #rgb / #rrggbb → [r,g,b]，解析不了时返回 null（而不是悄悄当黑色）。 */
export function hexRgb(hex: string): [number, number, number] | null {
  const text = hex.trim()
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(text)
  if (short) {
    return [
      parseInt(short[1] + short[1], 16),
      parseInt(short[2] + short[2], 16),
      parseInt(short[3] + short[3], 16)
    ]
  }
  const full = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(text)
  if (full) return [parseInt(full[1], 16), parseInt(full[2], 16), parseInt(full[3], 16)]
  return null
}

/**
 * 把颜色变成**保亮度**的通道乘数。
 *
 * 直接拿 `color/255` 当乘数会顺带压暗（`#ff4d7a` 的绿通道只有 0.3，整体亮度掉一半），
 * 于是「换个颜色」看起来像「关掉了效果」。按最大通道归一化之后，颜色只改色相，
 * 亮度仍由 `amount` 控制 —— 这才是发光染色该有的行为。
 */
export function tintMultipliers(color: string | undefined): [number, number, number] | null {
  if (!color) return null
  const rgb = hexRgb(color)
  if (!rgb) return null
  const peak = Math.max(rgb[0], rgb[1], rgb[2])
  if (peak <= 0) return null
  return [rgb[0] / peak, rgb[1] / peak, rgb[2] / peak]
}

// ---------------------------------------------------------------------------
// 高光提取
// ---------------------------------------------------------------------------

export type Box = { x: number; y: number; w: number; h: number }

export type Highlights = {
  plate: HTMLCanvasElement
  sw: number
  sh: number
  data: ImageData
  /** 过了门的像素占比。0 就是「这张画面上没有任何高光」，用来解释「为什么没光」。 */
  coverage: number
  /** 实际用的绝对亮度阈值，诊断用。 */
  threshold: number
}

export type ExtractOptions = {
  /**
   * 绝对亮度阈值 0..1。**这是真正的阈值** —— 0.5 就是「亮度超过一半的地方开始发光」。
   */
  threshold: number
  /**
   * 局部对比的权重 0..1。
   *
   * 0 = 纯绝对阈值，整片亮部一起绽放（bloom / 光晕 / 柔光该用这个）；
   * 1 = 完全依赖局部对比，只有比周围明显更亮的**点**才算高光（碎钻 / 光球该用这个）。
   *
   * 关键是它**不再是硬门**：权重为 w 时，平坦的过曝区仍然保留 `1 - w` 的强度。
   * 原实现相当于 w=1 的硬门，于是太阳本体、灯箱、白墙一点光都不出。
   */
  localness?: number
  /** 染色乘数（见 {@link tintMultipliers}）。不传则保留素材原色。 */
  tint?: [number, number, number] | null
  /** 采样板短边上限。默认 540，够定位高光又不至于让 JS 逐像素循环拖慢导出。 */
  maxSample?: number
  /** 复用画布的槽位名。同一帧里两个发光效果要用不同槽位，否则会互相覆盖。 */
  slot?: string
}

/**
 * 盒式局部均值（积分图，O(n)）。半径按采样板尺寸给，不能是固定像素 ——
 * 否则同一段素材在预览档和导出档上「局部」的物理含义不同。
 */
function localMean(values: Float32Array, width: number, height: number, radius: number): Float32Array {
  const stride = width + 1
  const sat = new Float64Array(stride * (height + 1))
  for (let y = 0; y < height; y += 1) {
    let row = 0
    for (let x = 0; x < width; x += 1) {
      row += values[y * width + x]
      sat[(y + 1) * stride + (x + 1)] = sat[y * stride + (x + 1)] + row
    }
  }
  const out = new Float32Array(width * height)
  for (let y = 0; y < height; y += 1) {
    const y0 = Math.max(0, y - radius)
    const y1 = Math.min(height, y + radius + 1)
    for (let x = 0; x < width; x += 1) {
      const x0 = Math.max(0, x - radius)
      const x1 = Math.min(width, x + radius + 1)
      const area = (x1 - x0) * (y1 - y0)
      const sum =
        sat[y1 * stride + x1] - sat[y1 * stride + x0] - sat[y0 * stride + x1] + sat[y0 * stride + x0]
      out[y * width + x] = sum / Math.max(1, area)
    }
  }
  return out
}

/**
 * 从一层画面里提取高光，产出一张「只有亮部、其余透明」的板。
 *
 * 返回的板是**非预乘**的：RGB 保留素材原色（可选染色），强度**只**写在 alpha 上。
 * 这一点很关键 —— 原实现把 gate 同时乘进 RGB 和 alpha，浏览器合成时再按 alpha 混
 * 一次，等于 gate² 衰减。现在 alpha 独自承载强度，后面用 `screen` / `lighter` 贴回
 * 去时的贡献就是 `原色 × gate × globalAlpha`，一次衰减。
 */
export function extractHighlights(
  work: HTMLCanvasElement,
  box: Box,
  options: ExtractOptions
): Highlights | null {
  const maxSample = options.maxSample ?? 540
  const long = Math.max(1, Math.max(box.w, box.h))
  const scale = Math.min(1, maxSample / long)
  const sw = Math.max(2, Math.round(box.w * scale))
  const sh = Math.max(2, Math.round(box.h * scale))
  const plate = glowPlate(options.slot ?? 'glow-sample', sw, sh)
  if (!plate) return null
  const ctx = plate.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.filter = 'none'
  ctx.clearRect(0, 0, sw, sh)
  ctx.drawImage(work, box.x, box.y, box.w, box.h, 0, 0, sw, sh)

  const data = ctx.getImageData(0, 0, sw, sh)
  const pix = data.data
  const count = sw * sh
  const threshold = clamp(options.threshold, 0.02, 0.99)
  const localness = clamp01(options.localness ?? 0)
  const tint = options.tint ?? null

  // 亮度用 max(r,g,b)：和 URP 的 Max3 一致，纯色高光（霓虹、单色灯）不会被 Rec.709
  // 的权重压低而漏掉。
  const bright = new Float32Array(count)
  for (let p = 0; p < count; p += 1) {
    const i = p * 4
    bright[p] = Math.max(pix[i], pix[i + 1], pix[i + 2]) / 255
  }

  // localness 为 0 时不需要局部均值，省掉一整趟积分图 —— bloom 类走的就是这条。
  const mean = localness > 0.001 ? localMean(bright, sw, sh, Math.max(2, Math.round(Math.min(sw, sh) * 0.03))) : null

  let passed = 0
  for (let p = 0; p < count; p += 1) {
    const i = p * 4
    const v = bright[p]
    let gate = softKnee(v, threshold)
    if (mean) {
      const local = smoothstep(0.008, 0.08, v - mean[p])
      gate *= 1 - localness + localness * local
    }
    // 源本身透明的地方不该凭空出光（抠像后的背景、遮罩外侧）
    gate *= pix[i + 3] / 255
    if (gate < 0.004) {
      pix[i] = 0
      pix[i + 1] = 0
      pix[i + 2] = 0
      pix[i + 3] = 0
      continue
    }
    passed += 1
    if (tint) {
      pix[i] = Math.round(clamp(pix[i] * tint[0], 0, 255))
      pix[i + 1] = Math.round(clamp(pix[i + 1] * tint[1], 0, 255))
      pix[i + 2] = Math.round(clamp(pix[i + 2] * tint[2], 0, 255))
    }
    // 强度只写 alpha，RGB 不动：避免 gate² 双重衰减
    pix[i + 3] = Math.round(255 * clamp01(gate))
  }
  ctx.putImageData(data, 0, 0)
  return { plate, sw, sh, data, coverage: passed / count, threshold }
}

// ---------------------------------------------------------------------------
// 叠加
// ---------------------------------------------------------------------------

/** 多级模糊的默认档位：半径倍数 × 权重。三级的衰减比两级自然得多。 */
const BLOOM_LEVELS: ReadonlyArray<[number, number]> = [
  [0.55, 1],
  [1.4, 0.62],
  [3.1, 0.3]
]

export type BloomOptions = {
  /** 基准扩散半径（像素，已经过 {@link glowSizePx} 换算） */
  sizePx: number
  /** 总强度 0..~1.5 */
  amount: number
  /** 混合模式。发光用 screen（不易过曝）或 lighter（更硬更亮） */
  blend?: 'screen' | 'lighter'
  /** 覆盖默认档位 */
  levels?: ReadonlyArray<[number, number]>
}

/**
 * 把一张高光板按多级模糊叠到目标上。
 *
 * 调用方负责好 dest 的变换（发光要不要跟着片段旋转缩放是调用方的语义），
 * 这里只管混合模式 / 模糊 / 透明度，并在返回前复位 filter —— 不复位会污染
 * 后面所有绘制（tmp-audit/fx-audit 的 filterPollute 检查就是为了抓这个）。
 */
export function drawBloomLevels(
  dest: CanvasRenderingContext2D,
  plate: HTMLCanvasElement,
  rect: Box,
  options: BloomOptions
): void {
  const { sizePx, amount } = options
  if (!(amount > 0.001)) return
  const levels = options.levels ?? BLOOM_LEVELS
  dest.save()
  dest.globalCompositeOperation = options.blend ?? 'screen'
  for (const [radius, weight] of levels) {
    const px = Math.max(0.5, sizePx * radius)
    dest.filter = `blur(${px.toFixed(2)}px)`
    dest.globalAlpha = clamp01(amount * weight)
    dest.drawImage(plate, rect.x, rect.y, rect.w, rect.h)
  }
  dest.filter = 'none'
  dest.restore()
}

/**
 * 一步到位：提取高光 + 多级模糊叠加。绝大多数「整片亮部绽放」类效果都只需要这个。
 *
 * 返回提取结果，方便调用方拿 `coverage` 写诊断（「这一帧没有任何高光」是一条
 * 用户看得懂的解释，比画面毫无变化好得多）。
 */
export function paintGlow(
  dest: CanvasRenderingContext2D,
  work: HTMLCanvasElement,
  box: Box,
  rect: Box,
  options: ExtractOptions & BloomOptions
): Highlights | null {
  const hl = extractHighlights(work, box, options)
  if (!hl || hl.coverage <= 0) return hl
  drawBloomLevels(dest, hl.plate, rect, options)
  return hl
}

/**
 * 「入场 / 展示 / 出场」三段式强度包络，返回 0..1。
 *
 * 动效通用的 `inSec` / `holdSec` / `outSec` 三个参数（`motionTimeParams` 给的）
 * 在面板上一直显示着，但发光类效果压根没读它们 —— tmp-audit/fx-audit 的死控件
 * 检查把「氛围光晕」「霓虹描边」的入场时长 / 展示时长逐条报了出来：控件在，拖了没反应。
 *
 * 三段总时长超过片段时长时按比例压缩，而不是让出场段被截断 ——
 * 截断的表现是「片段结束时光晕还亮着，画面硬切」。
 *
 * @param inSec 入场用时（秒），淡入
 * @param holdSec 展示用时（秒）
 * @param outSec 出场用时（秒），淡出。0 = 不淡出
 */
export function fadeEnvelope(opts: {
  time: number
  duration: number
  inSec: number
  holdSec: number
  outSec: number
}): number {
  const duration = Math.max(0.0001, opts.duration)
  const time = Math.max(0, opts.time)
  const inSec = Math.max(0, opts.inSec)
  const holdSec = Math.max(0, opts.holdSec)
  const outSec = Math.max(0, opts.outSec)
  const total = inSec + holdSec + outSec
  const fit = total > duration ? duration / total : 1
  const inEnd = inSec * fit
  const outLen = outSec * fit
  /**
   * 出场在哪儿走完：展示时长为 0（默认）= 片段末尾；大于 0 = 入场 + 展示 + 出场，之后整段不再显示。
   * 原来 holdSec 只在三段加起来超过片段时参与压缩，平时拖了没反应。
   */
  const outEnd = holdSec > 0 ? Math.min(duration, inEnd + holdSec * fit + outLen) : duration
  const outStart = Math.max(inEnd, outEnd - outLen)
  if (holdSec > 0 && time >= outEnd) return 0
  if (inEnd > 0 && time < inEnd) return smoothstep(0, 1, time / inEnd)
  if (outLen <= 0 || time <= outStart) return 1
  const span = Math.max(0.0001, outEnd - outStart)
  return 1 - smoothstep(0, 1, clamp01((time - outStart) / span))
}

/**
 * 径向涂抹：把高光板从一个中心点向外拉成光柱。
 *
 * 丁达尔（god rays）的正确做法。原实现是「把整帧模糊之后偏移一点再加色」——
 * 那既不是径向的、也和光源位置无关，本质上只是一张错位的模糊副本。
 *
 * @param cx,cy 光源中心（板内归一化坐标 0..1）
 * @param spread 最远一级放大到原图的多少倍
 * @param steps  级数，越多越连续也越慢
 */
export function radialSmear(
  plate: HTMLCanvasElement,
  cx: number,
  cy: number,
  spread: number,
  steps: number,
  gain = 1,
  slot = 'glow-radial'
): HTMLCanvasElement | null {
  const acc = glowPlate(slot, plate.width, plate.height)
  if (!acc) return null
  const ctx = acc.getContext('2d')
  if (!ctx) return null
  const w = plate.width
  const h = plate.height
  const ox = cx * w
  const oy = cy * h
  // 各级权重之和用来归一，避免级数一改亮度就整体变（和 smearHighlightPlate 同一个道理）
  let total = 0
  const weights: number[] = []
  for (let i = 0; i < steps; i += 1) {
    const t = i / Math.max(1, steps - 1)
    const weight = 1 - t * 0.82
    weights.push(weight)
    total += weight
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.filter = 'none'
  ctx.clearRect(0, 0, w, h)
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < steps; i += 1) {
    const t = i / Math.max(1, steps - 1)
    const scale = 1 + t * Math.max(0, spread)
    /**
     * `steps * 0.18` 这个系数是拿真实帧标出来的（tmp-audit/glow.cjs）。
     * 径向涂抹是 `lighter` 加色累加，级数一多就整体过曝：系数取 0.42 时丁达尔
     * 默认参数的 99 分位增益高到 73/255，画面直接烧白。0.18 落在 30 上下，
     * 和辉光 / 绽放同一个可见量级。
     */
    ctx.globalAlpha = clamp01((weights[i] / total) * Math.max(0, gain) * steps * 0.18)
    ctx.setTransform(scale, 0, 0, scale, ox - ox * scale, oy - oy * scale)
    ctx.drawImage(plate, 0, 0)
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  return acc
}

/** 板上最亮像素的归一化位置。丁达尔要知道「太阳在哪」。 */
export function brightestAt(data: ImageData): { x: number; y: number } {
  const { width, height, data: pix } = data
  let best = -1
  let bx = width / 2
  let by = height / 2
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const i = (y * width + x) * 4
      const energy = Math.max(pix[i], pix[i + 1], pix[i + 2]) * pix[i + 3]
      if (energy > best) {
        best = energy
        bx = x
        by = y
      }
    }
  }
  return { x: bx / Math.max(1, width - 1), y: by / Math.max(1, height - 1) }
}

/**
 * 边缘提取：原图与其模糊版的差（高通）。
 *
 * 霓虹描边原来的做法是「整幅画面染色后模糊、画在主画面下面」——满屏不透明素材上
 * 100% 被覆盖，什么都看不到；就算露出来也只是一圈整体外扩的色边，不是描边。
 * 用高通拿到真正的**轮廓能量**，再叠光，才是「霓虹描边」。
 *
 * 用 `difference` 混合而不是逐像素循环：板最多 540 短边，但逐像素仍是 JS 双层循环，
 * 而 `difference` 走的是浏览器的合成器。
 */
export function extractEdges(
  work: HTMLCanvasElement,
  box: Box,
  options: {
    /** 高通半径。要小 —— 它决定「多细算边缘」，和光晕扩散是两件事 */
    blurPx: number
    gain?: number
    /** 低于这个强度的边缘丢掉。把水面波纹、草地这类细碎纹理挡在外面 */
    cut?: number
    tint?: [number, number, number] | null
    maxSample?: number
    slot?: string
  }
): HTMLCanvasElement | null {
  const maxSample = options.maxSample ?? 540
  const long = Math.max(1, Math.max(box.w, box.h))
  const scale = Math.min(1, maxSample / long)
  const sw = Math.max(2, Math.round(box.w * scale))
  const sh = Math.max(2, Math.round(box.h * scale))
  const slot = options.slot ?? 'glow-edge'
  const plate = glowPlate(slot, sw, sh)
  if (!plate) return null
  const ctx = plate.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.filter = 'none'
  ctx.clearRect(0, 0, sw, sh)
  ctx.drawImage(work, box.x, box.y, box.w, box.h, 0, 0, sw, sh)
  ctx.globalCompositeOperation = 'difference'
  ctx.filter = `blur(${Math.max(0.6, options.blurPx * scale).toFixed(2)}px)`
  ctx.drawImage(plate, 0, 0)
  ctx.filter = 'none'
  ctx.globalCompositeOperation = 'source-over'

  // 差值很小（轮廓能量通常只有几十级），要放大并把强度搬到 alpha 上才叠得出来
  const gain = Math.max(1, options.gain ?? 6)
  const cut = clamp01(options.cut ?? 0.06)
  const tint = options.tint ?? null
  const data = ctx.getImageData(0, 0, sw, sh)
  const pix = data.data
  for (let i = 0; i < pix.length; i += 4) {
    const raw = Math.max(pix[i], pix[i + 1], pix[i + 2]) / 255
    // 先切掉细碎纹理再放大，否则 gain 会把水面波纹一起抬成一片亮斑
    const edge = raw <= cut ? 0 : clamp01((raw - cut) * gain)
    if (edge < 0.01) {
      pix[i] = 0
      pix[i + 1] = 0
      pix[i + 2] = 0
      pix[i + 3] = 0
      continue
    }
    if (tint) {
      pix[i] = Math.round(255 * tint[0])
      pix[i + 1] = Math.round(255 * tint[1])
      pix[i + 2] = Math.round(255 * tint[2])
    } else {
      pix[i] = 255
      pix[i + 1] = 255
      pix[i + 2] = 255
    }
    pix[i + 3] = Math.round(255 * edge)
  }
  ctx.putImageData(data, 0, 0)
  return plate
}
