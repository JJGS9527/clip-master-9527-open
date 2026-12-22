import { extractEdges, fadeEnvelope, glowSizePx, paintGlow, tintMultipliers } from './glowCore'
import { numParam, strParam, type MotionValues } from './motionParams'

export type ViralFx = {
  id: string
  params?: MotionValues
  progress?: number
  time?: number
  duration?: number
}

type Box = { x: number; y: number; w: number; h: number }

function valuesOf(item: ViralFx): MotionValues {
  return item.params ?? {}
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function destOx(box: Box): number {
  return -(box.x + box.w / 2)
}

/**
 * 在 over / dest 阶段画一张**和绘制框等大**的贴图时该用的矩形。
 *
 * 这个阶段的坐标原点已经被 `blitWithEffectsInner` 平移到绘制框中心（好让整层变换
 * 绕中心发生），所以直接用 `box.x / box.y` 会把贴图整体错位到画面外一截 ——
 * 标定光晕时就踩过：出图上多了一条矩形硬边，数值指标却照常有增益，
 * 只有看图才发现画错了地方。
 *
 * 全画布等大的贴图（`work` 本身）用 `destOx/destOy` 即可，那是另一种情况。
 */
function destRect(box: Box): Box {
  return { x: -box.w / 2, y: -box.h / 2, w: box.w, h: box.h }
}

function destOy(box: Box): number {
  return -(box.y + box.h / 2)
}

function parseHex(color: string): { r: number; g: number; b: number } {
  const raw = color.replace('#', '')
  const parts =
    raw.length === 3
      ? raw.split('').map((item) => parseInt(item + item, 16))
      : [raw.slice(0, 2), raw.slice(2, 4), raw.slice(4, 6)].map((item) => parseInt(item, 16))
  return { r: parts[0] || 0, g: parts[1] || 0, b: parts[2] || 0 }
}

function ghostPlate(work: HTMLCanvasElement, box: Box, color: string, strength = 0.7): HTMLCanvasElement {
  const plate = document.createElement('canvas')
  plate.width = work.width
  plate.height = work.height
  const p = plate.getContext('2d')
  if (!p) return work
  p.drawImage(work, 0, 0)
  const x = Math.max(0, Math.floor(box.x))
  const y = Math.max(0, Math.floor(box.y))
  const w = Math.max(1, Math.min(plate.width - x, Math.floor(box.w)))
  const h = Math.max(1, Math.min(plate.height - y, Math.floor(box.h)))
  const image = p.getImageData(x, y, w, h)
  const data = image.data
  const tint = parseHex(color)
  for (let i = 0; i < data.length; i += 4) {
    const luma = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
    const keep = clamp((228 - luma) / 55, 0, 1)
    if (keep <= 0.02) {
      data[i + 3] = 0
      continue
    }
    const mix = strength * keep
    data[i] = data[i] * (1 - mix) + tint.r * mix
    data[i + 1] = data[i + 1] * (1 - mix) + tint.g * mix
    data[i + 2] = data[i + 2] * (1 - mix) + tint.b * mix
    data[i + 3] = Math.round(data[i + 3] * keep)
  }
  p.putImageData(image, x, y)
  return plate
}

export function foldViralTransform(item: ViralFx): { x: number; y: number; scale: number; rotate: number } | null {
  const values = valuesOf(item)
  const time = item.time ?? 0
  const speed = numParam(values, 'speed', 1)
  const amount = numParam(values, 'amount', 0.12)
  if (item.id === 'fx-punchzoom') {
    const hit = Math.max(0, Math.sin(time * speed * Math.PI * 4)) ** 4
    return { x: 0, y: 0, scale: 1 + hit * Math.max(0.16, amount) * 1.8, rotate: (hit - 0.5) * 3 }
  }
  if (item.id === 'fx-beatzoom') {
    const beat = 0.5 + 0.5 * Math.sin(time * speed * Math.PI * 4)
    return { x: 0, y: 0, scale: 1 + beat * Math.max(0.08, amount), rotate: 0 }
  }
  if (item.id === 'fx-handheld') {
    const amp = Math.max(0.08, amount)
    return {
      x: Math.sin(time * speed * 17) * amp * 0.14,
      y: Math.cos(time * speed * 13) * amp * 0.1,
      scale: 1.08,
      rotate: Math.sin(time * speed * 9) * amp * 10
    }
  }
  if (item.id === 'fx-zoomshake') {
    const kick = Math.abs(Math.sin(time * speed * Math.PI * 5))
    const amp = Math.max(0.08, amount)
    return {
      x: Math.sin(time * speed * 29) * amp * kick * 0.1,
      y: Math.cos(time * speed * 23) * amp * kick * 0.08,
      scale: 1.05 + kick * amp,
      rotate: Math.sin(time * speed * 11) * amp * 6
    }
  }
  if (item.id === 'fx-dynazoom') {
    const t = clamp(item.progress ?? 0, 0, 1)
    return { x: 0, y: 0, scale: 1 + t * Math.max(0.1, amount) * 1.4, rotate: 0 }
  }
  if (item.id === 'fx-nudgezoom') {
    const t = clamp(item.progress ?? 0, 0, 1)
    return { x: 0, y: 0, scale: 1 + t * Math.max(0.04, amount), rotate: 0 }
  }
  if (item.id === 'fx-snapzoom') {
    const hit = Math.max(0, Math.sin(time * speed * Math.PI * 6)) ** 6
    return { x: 0, y: 0, scale: 1 + hit * Math.max(0.08, amount) * 1.5, rotate: 0 }
  }
  return null
}

export function distortViralWork(
  work: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  box: Box,
  effects: ViralFx[]
): void {
  const x = Math.max(0, Math.floor(box.x))
  const y = Math.max(0, Math.floor(box.y))
  const w = Math.max(2, Math.floor(box.w))
  const h = Math.max(2, Math.floor(box.h))
  for (const item of effects) {
    const values = valuesOf(item)
    const time = item.time ?? 0
    const progress = clamp(item.progress ?? 0, 0, 1)
    const amount = numParam(values, 'amount', 0.7)
    const speed = numParam(values, 'speed', 1)
    if (item.id === 'fx-pixelin') {
      if (progress >= 0.9) continue
      const cells = Math.max(6, Math.round(6 + 70 * progress))
      const tw = cells
      const th = Math.max(4, Math.round(cells * (h / w)))
      const tmp = document.createElement('canvas')
      tmp.width = tw
      tmp.height = th
      const tctx = tmp.getContext('2d')
      if (!tctx) continue
      tctx.imageSmoothingEnabled = false
      tctx.drawImage(work, x, y, w, h, 0, 0, tw, th)
      ctx.save()
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(tmp, 0, 0, tw, th, x, y, w, h)
      ctx.restore()
    } else if (item.id === 'fx-vhsjump' || item.id === 'fx-heatripple') {
      const image = ctx.getImageData(x, y, w, h)
      const src = new Uint8ClampedArray(image.data)
      const heat = item.id === 'fx-heatripple'
      const amp = heat ? 8 + amount * 14 : 18 + amount * 28
      const band = heat ? 1 : Math.max(8, Math.round(h * 0.08))
      const jump = !heat && Math.sin(time * speed * 9) > 0.35
      for (let row = 0; row < h; row += 1) {
        const wave = heat
          ? Math.sin((row / h) * Math.PI * 6 + time * speed * 8) * amp
          : jump && row % (band * 2) < band
            ? Math.sin(time * speed * 20 + row * 0.08) * amp
            : Math.sin(time * speed * 4 + row * 0.02) * amp * 0.15
        const shift = Math.round(wave)
        for (let col = 0; col < w; col += 1) {
          const sx = clamp(col + shift, 0, w - 1)
          const i = (row * w + col) * 4
          const j = (row * w + sx) * 4
          image.data[i] = src[j]
          image.data[i + 1] = src[j + 1]
          image.data[i + 2] = src[j + 2]
          image.data[i + 3] = src[j + 3]
        }
      }
      ctx.putImageData(image, x, y)
    }
  }
}

export function viralHidesMain(effects: Array<{ id: string }>): boolean {
  return effects.some((item) => item.id === 'fx-clone3')
}

/**
 * viral 类在主画面**之下**的绘制。当前为空。
 *
 * 霓虹描边与氛围光晕原来在这里（主画面 `drawImage` 之前），而满屏不透明素材会把
 * 它们 100% 覆盖 —— 真实帧上量到的亮度增益是 0（tmp-audit/glow.cjs）。
 * 两个都搬到了 {@link applyViralOver}。
 *
 * 留着空壳是为了不动 `blitWithEffectsInner` 那串固定阶段调用：以后真有「该垫在
 * 主画面下面」的 viral 效果（衬底、投影）时直接往回加，不用再改一遍管线。
 */
export function applyViralDest(
  _dest: CanvasRenderingContext2D,
  _work: HTMLCanvasElement,
  _box: Box,
  _effects: ViralFx[]
): void {
  // 有意为空，见上方注释
}

export function applyViralOver(
  dest: CanvasRenderingContext2D,
  work: HTMLCanvasElement,
  box: Box,
  effects: ViralFx[]
): void {
  const ox = destOx(box)
  const oy = destOy(box)
  const base = dest.globalAlpha
  const minSide = Math.min(box.w, box.h)
  /**
   * 发光类的「入场 / 展示 / 出场」包络。
   *
   * 这三个参数（`inSec` / `holdSec` / `outSec`）由 `motionTimeParams` 加在面板上，
   * 但原来氛围光晕和霓虹描边压根没读 —— 控件在，拖了没反应
   * （tmp-audit/fx-audit 的死控件检查逐条报了出来）。
   */
  const glowFade = (values: MotionValues, time: number, duration: number): number =>
    fadeEnvelope({
      time,
      duration,
      inSec: numParam(values, 'inSec', 0.55),
      // 0 = 跟随效果条（见 effects.ts 的 HOLD_LABEL）
      holdSec: numParam(values, 'holdSec', 0),
      outSec: numParam(values, 'outSec', 0.35)
    })
  for (const item of effects) {
    const values = valuesOf(item)
    const time = item.time ?? 0
    const amount = numParam(values, 'amount', 0.8)
    if (item.id === 'fx-softglow') {
      /**
       * 氛围光晕：整片亮部的柔和溢出。
       *
       * 原实现三处都不对：画在主画面下面（看不见）、没设混合模式（继承 source-over，
       * 就算露出来也只是一张模糊副本而不是光）、模糊半径写死 16px（预览与导出不一致）。
       */
      dest.save()
      dest.globalAlpha = base
      paintGlow(dest, work, box, destRect(box), {
        threshold: numParam(values, 'threshold', 0.5),
        localness: 0,
        slot: 'viral-softglow',
        sizePx: glowSizePx(numParam(values, 'size', 26), minSide),
        // amount 的面板量程是 0.2..1.5，这里按 1.0 为满档折一下
        amount: Math.min(1, amount * 0.7) * glowFade(values, time, item.duration ?? 0),
        blend: 'screen',
        levels: [
          [1, 1],
          [2.4, 0.6]
        ]
      })
      dest.restore()
      continue
    }
    if (item.id === 'fx-neonedge') {
      /**
       * 霓虹描边：轮廓发光。
       *
       * 原实现是「整幅画面染成青色 → 模糊 → 放大 1.03 倍 → 画在主画面下面」，
       * 既看不见，露出来也只是一圈整体外扩的色边，和「描边」没有关系。
       * 现在用高通拿真正的轮廓能量（{@link extractEdges}），再按霓虹的两级叠光。
       */
      const color = strParam(values, 'color', '') || '#22d3ee'
      const sizePx = glowSizePx(numParam(values, 'size', 14), minSide)
      const edges = extractEdges(work, box, {
        /**
         * 高通半径按短边取 0.4%，**不跟 size 走**。
         *
         * size 控制的是「光晕扩散多宽」，而高通半径决定「多细算一条边」。
         * 一开始把两者绑在一起（`sizePx * 0.5`），size 稍大就把整片区域当成边缘，
         * 出图是一团青色色块而不是描边。
         */
        blurPx: Math.max(0.9, minSide * 0.0045),
        /**
         * gain / cut 是拿真实帧标出来的（tmp-audit/glow.cjs --shot）：
         * - gain 7 / 无 cut → 99 分位增益 129/255，轮廓连同水面波纹糊成一片白；
         * - gain 4 / cut 0.08 → 高通差值本身只有几个色阶，全被 cut 切光，又回到看不见。
         * 现在是「低门限切噪 + 高增益提边」。
         */
        gain: 11,
        cut: 0.022,
        tint: tintMultipliers(color),
        slot: 'viral-neon'
      })
      if (!edges) continue
      const fade = glowFade(values, time, item.duration ?? 0)
      if (fade <= 0.001) continue
      const rect = destRect(box)
      dest.save()
      dest.globalCompositeOperation = 'screen'
      /**
       * 外光 + 内芯：霓虹管的标准两层。
       *
       * 外光半径刻意压到 0.8 倍而不是更大 —— 头发这类高频轮廓会产出**密集**的边缘能量，
       * 外光一散开就把整片区域连成一团青色（标定时试过 1.5 倍，出图是一块色斑而不是描边）。
       */
      for (const [radius, weight] of [[0.8, 0.55], [0.18, 0.85]] as const) {
        dest.filter = `blur(${Math.max(0.4, sizePx * radius).toFixed(2)}px)`
        dest.globalAlpha = Math.min(1, base * Math.min(1, amount) * weight * fade)
        dest.drawImage(edges, rect.x, rect.y, rect.w, rect.h)
      }
      dest.filter = 'none'
      dest.restore()
      continue
    }
    if (item.id === 'fx-clone3') {
      const scale = 0.36
      const spread = box.w * (0.3 + 0.04 * amount)
      for (const dx of [-spread, 0, spread]) {
        dest.save()
        dest.globalCompositeOperation = 'source-over'
        dest.globalAlpha = base
        dest.translate(dx, 0)
        dest.scale(scale, scale)
        dest.drawImage(work, ox, oy)
        dest.restore()
      }
    } else if (item.id === 'fx-afterimage') {
      const layers = Math.max(2, Math.round(2 + amount * 2))
      const gap = box.w * (0.045 + 0.03 * amount)
      const ghost = ghostPlate(work, box, '#ffffff', 0)
      dest.save()
      dest.globalCompositeOperation = 'source-over'
      for (let i = layers; i >= 1; i -= 1) {
        dest.globalAlpha = base * (0.42 / i) * Math.min(1.15, amount + 0.2)
        dest.drawImage(ghost, ox - gap * i, oy)
        dest.drawImage(ghost, ox + gap * i, oy)
      }
      dest.globalAlpha = base
      dest.drawImage(ghost, ox, oy)
      dest.restore()
    } else if (item.id === 'fx-ghosttrail') {
      const dir = Math.sin(time * 1.4) >= 0 ? -1 : 1
      const layers = Math.max(4, Math.round(4 + amount * 3))
      const gap = box.w * (0.035 + 0.028 * amount)
      const ghost = ghostPlate(work, box, '#ffffff', 0)
      for (let i = layers; i >= 1; i -= 1) {
        dest.save()
        dest.globalCompositeOperation = 'source-over'
        dest.globalAlpha = base * (0.4 * (1 - i / (layers + 1))) * Math.min(1.2, amount + 0.15)
        dest.translate(dir * gap * i, i * box.h * 0.004)
        dest.drawImage(ghost, ox, oy)
        dest.restore()
      }
      dest.save()
      dest.globalCompositeOperation = 'source-over'
      dest.globalAlpha = base
      dest.drawImage(ghost, ox, oy)
      dest.restore()
    } else if (item.id === 'fx-rgbpulse') {
      const shift = box.w * (0.035 + 0.03 * amount) * (0.75 + 0.25 * Math.sin(time * 8))
      dest.save()
      dest.globalCompositeOperation = 'source-over'
      dest.globalAlpha = base * 0.7
      dest.drawImage(ghostPlate(work, box, '#ff2a55', 0.75), ox - shift, oy)
      dest.drawImage(ghostPlate(work, box, '#22d3ee', 0.75), ox + shift, oy)
      dest.restore()
    }
  }
}

export function applyViralOverlay(
  dest: CanvasRenderingContext2D,
  _work: HTMLCanvasElement,
  box: Box,
  effects: ViralFx[]
): void {
  const x = box.x
  const y = box.y
  const w = Math.max(1, box.w)
  const h = Math.max(1, box.h)
  const cx = x + w / 2
  const cy = y + h / 2
  const reach = Math.hypot(w, h)
  for (const item of effects) {
    const values = valuesOf(item)
    const time = item.time ?? 0
    const progress = clamp(item.progress ?? 0, 0, 1)
    const amount = numParam(values, 'amount', 0.7)
    const speed = numParam(values, 'speed', 1)
    const color = strParam(values, 'color', '#ffffff')
    dest.save()
    dest.setTransform(1, 0, 0, 1, 0, 0)
    dest.beginPath()
    dest.rect(x, y, w, h)
    dest.clip()
    dest.globalCompositeOperation = 'source-over'
    if (item.id === 'fx-flashwhite' || item.id === 'fx-beatflash') {
      const wave = Math.max(0, Math.sin(time * speed * Math.PI * (item.id === 'fx-beatflash' ? 6 : 3)))
      const pulse = item.id === 'fx-beatflash' ? wave ** 3 : wave ** 2
      dest.fillStyle = `rgba(255,255,255,${pulse * (0.35 + 0.5 * amount)})`
      dest.fillRect(x, y, w, h)
    } else if (item.id === 'fx-strobe') {
      dest.fillStyle = `rgba(255,255,255,${Math.sin(time * speed * 16) > 0.2 ? 0.42 + 0.35 * amount : 0})`
      dest.fillRect(x, y, w, h)
    } else if (item.id === 'fx-filmjump') {
      dest.fillStyle = `rgba(0,0,0,${Math.sin(time * speed * 14) > 0.72 ? 0.75 : 0})`
      dest.fillRect(x, y, w, h)
    } else if (item.id === 'fx-speedlines' || item.id === 'fx-focuslines') {
      const count = item.id === 'fx-focuslines' ? 42 : 26
      const inner = item.id === 'fx-focuslines' ? 0.08 : 0.18
      dest.strokeStyle = `rgba(255,255,255,${0.22 + 0.35 * amount})`
      dest.lineWidth = item.id === 'fx-focuslines' ? 2.2 : 3
      dest.lineCap = 'round'
      for (let i = 0; i < count; i += 1) {
        const a = (i / count) * Math.PI * 2 + time * speed * 0.15
        const jitter = 0.85 + ((i * 17) % 10) * 0.02
        dest.globalAlpha = 0.35 + (i % 4) * 0.15
        dest.beginPath()
        dest.moveTo(cx + Math.cos(a) * Math.min(w, h) * inner, cy + Math.sin(a) * Math.min(w, h) * inner)
        dest.lineTo(cx + Math.cos(a) * reach * jitter, cy + Math.sin(a) * reach * jitter)
        dest.stroke()
      }
    } else if (item.id === 'fx-sparkle') {
      dest.fillStyle = color
      // 「密度」：颗数按它的默认值 0.8 = 28 颗等比换算（原来固定 28 颗、这个滑块哪儿都不读）
      const count = Math.max(1, Math.round((28 * amount) / 0.8))
      for (let i = 0; i < count; i += 1) {
        const px = x + ((i * 137 + time * 50 * speed * 40) % w)
        const py = y + ((i * 89 + Math.sin(time * 2 + i) * 20 + 40) % h)
        const s = 3 + (i % 6)
        dest.globalAlpha = 0.25 + 0.7 * Math.abs(Math.sin(time * 7 + i))
        dest.beginPath()
        dest.moveTo(px, py - s * 2.2)
        dest.lineTo(px + s * 0.45, py)
        dest.lineTo(px, py + s * 2.2)
        dest.lineTo(px - s * 0.45, py)
        dest.closePath()
        dest.fill()
        dest.fillRect(px - s * 1.6, py - 1, s * 3.2, 2)
      }
    } else if (item.id === 'fx-snowfall' || item.id === 'fx-raindrop') {
      const snow = item.id === 'fx-snowfall'
      dest.fillStyle = snow ? 'rgba(255,255,255,0.9)' : 'rgba(186, 214, 255, 0.8)'
      // 「密度」：颗数按各自的默认值（飘雪 0.8 / 下雨 0.85）= 70 颗等比换算（原来固定 70 颗、这个滑块不读）
      const count = Math.max(1, Math.round((70 * amount) / (snow ? 0.8 : 0.85)))
      for (let i = 0; i < count; i += 1) {
        const px = x + ((i * 73 + time * (snow ? 36 : 110) * speed) % w)
        const py = y + ((i * 41 + time * (snow ? 90 : 260) * speed) % h)
        dest.globalAlpha = 0.4 + (i % 5) * 0.12
        if (snow) {
          dest.beginPath()
          dest.arc(px, py, 2 + (i % 4), 0, Math.PI * 2)
          dest.fill()
        } else {
          dest.save()
          dest.translate(px, py)
          dest.rotate(0.18)
          dest.fillRect(0, 0, 1.6, 12 + (i % 8))
          dest.restore()
        }
      }
    } else if (item.id === 'fx-filmburn') {
      const g = dest.createLinearGradient(x, y, x, y + h)
      g.addColorStop(0, `rgba(255,120,30,${0.28 * amount})`)
      g.addColorStop(0.18, 'rgba(255,80,10,0.08)')
      g.addColorStop(0.82, 'rgba(0,0,0,0)')
      g.addColorStop(1, `rgba(255,60,10,${0.32 * amount})`)
      dest.fillStyle = g
      dest.fillRect(x, y, w, h)
      dest.fillStyle = `rgba(255,200,80,${0.08 * amount})`
      dest.beginPath()
      dest.arc(x + w * 0.15, y, w * 0.2, 0, Math.PI * 2)
      dest.fill()
    } else if (item.id === 'fx-comicdot') {
      dest.fillStyle = `rgba(0,0,0,${0.22 * amount})`
      for (let row = 0; row < h; row += 9) {
        for (let col = (Math.floor(row / 9) % 2) * 5; col < w; col += 9) {
          dest.beginPath()
          dest.arc(x + col, y + row, 1.7, 0, Math.PI * 2)
          dest.fill()
        }
      }
    } else if (item.id === 'fx-progress') {
      dest.fillStyle = 'rgba(0,0,0,0.45)'
      dest.fillRect(x, y + h - 10, w, 10)
      dest.fillStyle = color || '#fe2c55'
      dest.fillRect(x, y + h - 10, w * progress, 10)
    } else if (item.id === 'fx-lightsweep') {
      const sweep = x + ((time * speed * 0.28) % 1.6) * w - w * 0.3
      const g = dest.createLinearGradient(sweep, 0, sweep + w * 0.28, 0)
      g.addColorStop(0, 'rgba(255,255,255,0)')
      g.addColorStop(0.5, `rgba(255,255,255,${0.2 + 0.25 * amount})`)
      g.addColorStop(1, 'rgba(255,255,255,0)')
      dest.fillStyle = g
      dest.fillRect(x, y, w, h)
    } else if (item.id === 'fx-shockring') {
      const cycle = (time * speed * 0.55) % 1
      dest.strokeStyle = `rgba(255,255,255,${(1 - cycle) * (0.35 + 0.4 * amount)})`
      dest.lineWidth = 10 * (1 - cycle) + 3
      dest.beginPath()
      dest.arc(cx, cy, (0.08 + cycle * 0.7) * reach, 0, Math.PI * 2)
      dest.stroke()
    } else if (item.id === 'fx-glitchbar') {
      dest.globalCompositeOperation = 'screen'
      for (let i = 0; i < 8; i += 1) {
        const y0 = y + ((i * 67 + time * 120 * speed) % h)
        dest.globalAlpha = 0.35 + 0.25 * amount
        dest.fillStyle = i % 2 ? '#22d3ee' : '#fe2c55'
        dest.fillRect(x + (i % 3) * 8, y0, w, 7 + (i % 5))
      }
    } else if (item.id === 'fx-redflash') {
      const wave = Math.max(0, Math.sin(time * speed * Math.PI * 4)) ** 3
      dest.fillStyle = `rgba(254,44,85,${wave * (0.22 + 0.4 * amount)})`
      dest.fillRect(x, y, w, h)
    } else if (item.id === 'fx-goldflash') {
      const wave = Math.max(0, Math.sin(time * speed * Math.PI * 3)) ** 4
      dest.fillStyle = `rgba(232,184,109,${wave * (0.18 + 0.38 * amount)})`
      dest.fillRect(x, y, w, h)
    } else if (item.id === 'fx-sidefade') {
      const g = dest.createLinearGradient(x, 0, x + w, 0)
      g.addColorStop(0, `rgba(0,0,0,${0.55 * amount})`)
      g.addColorStop(0.28, 'rgba(0,0,0,0)')
      g.addColorStop(0.72, 'rgba(0,0,0,0)')
      g.addColorStop(1, `rgba(0,0,0,${0.55 * amount})`)
      dest.fillStyle = g
      dest.fillRect(x, y, w, h)
    } else if (item.id === 'fx-letterboxth') {
      const bar = h * Math.max(0.04, amount)
      dest.fillStyle = '#000'
      dest.fillRect(x, y, w, bar)
      dest.fillRect(x, y + h - bar, w, bar)
    } else if (item.id === 'fx-softpulse') {
      const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * speed * Math.PI * 2))
      const rg = dest.createRadialGradient(cx, cy, reach * 0.12, cx, cy, reach * 0.72)
      rg.addColorStop(0, 'rgba(0,0,0,0)')
      rg.addColorStop(1, `rgba(0,0,0,${0.35 * amount * pulse})`)
      dest.fillStyle = rg
      dest.fillRect(x, y, w, h)
    } else if (item.id === 'fx-scanbar') {
      const py = y + ((time * speed * 0.35) % 1.2) * h
      const g = dest.createLinearGradient(0, py - 18, 0, py + 18)
      g.addColorStop(0, 'rgba(34,211,238,0)')
      g.addColorStop(0.5, `rgba(34,211,238,${0.28 + 0.35 * amount})`)
      g.addColorStop(1, 'rgba(34,211,238,0)')
      dest.fillStyle = g
      dest.fillRect(x, y, w, h)
    } else if (item.id === 'fx-cornerburn') {
      const rg = dest.createRadialGradient(cx, cy, reach * 0.22, cx, cy, reach * 0.78)
      rg.addColorStop(0, 'rgba(0,0,0,0)')
      rg.addColorStop(1, `rgba(0,0,0,${0.62 * amount})`)
      dest.fillStyle = rg
      dest.fillRect(x, y, w, h)
    } else if (item.id === 'fx-impactflash') {
      const cycle = (time * speed * 0.7) % 1
      dest.fillStyle = `rgba(255,255,255,${(1 - cycle) * 0.18 * amount})`
      dest.fillRect(x, y, w, h)
      dest.strokeStyle = `rgba(255,255,255,${(1 - cycle) * (0.3 + 0.4 * amount)})`
      dest.lineWidth = 8 * (1 - cycle) + 2
      dest.beginPath()
      dest.arc(cx, cy, (0.1 + cycle * 0.62) * reach, 0, Math.PI * 2)
      dest.stroke()
    } else if (item.id === 'fx-rgbglitch') {
      const hit = Math.max(0, Math.sin(time * speed * Math.PI * 7))
      if (hit > 0.35) {
        dest.globalCompositeOperation = 'screen'
        dest.globalAlpha = 0.28 * amount
        dest.fillStyle = '#ff2a55'
        dest.fillRect(x + 6, y, w, h)
        dest.fillStyle = '#22d3ee'
        dest.fillRect(x - 6, y, w, h)
      }
    } else if (item.id === 'fx-splitwipe') {
      const gap = w * Math.max(0.02, amount) * (1 - progress)
      dest.fillStyle = '#000'
      dest.fillRect(x, y, w / 2 - gap / 2, h)
      dest.fillRect(x + w / 2 + gap / 2, y, w / 2, h)
    } else if (item.id === 'fx-colwipe') {
      const cols = Math.max(4, Math.round(amount * 8))
      const open = progress
      dest.fillStyle = '#000'
      for (let i = 0; i < cols; i += 1) {
        const cw = w / cols
        const left = x + i * cw
        const shrink = cw * open
        dest.fillRect(left, y, Math.max(0, cw - shrink) / 2, h)
        dest.fillRect(left + cw - Math.max(0, cw - shrink) / 2, y, Math.max(0, cw - shrink) / 2, h)
      }
    } else if (item.id === 'fx-papergrain') {
      dest.fillStyle = `rgba(244,239,228,${0.08 + 0.12 * amount})`
      dest.fillRect(x, y, w, h)
      dest.fillStyle = `rgba(0,0,0,${0.12 * amount})`
      for (let i = 0; i < 80; i += 1) {
        dest.fillRect(x + ((i * 97 + time * 20) % w), y + ((i * 53) % h), 1.4, 1.4)
      }
    } else if (item.id === 'fx-softiris') {
      const rg = dest.createRadialGradient(cx, cy, reach * (0.18 + 0.12 * (1 - amount)), cx, cy, reach * 0.7)
      rg.addColorStop(0, 'rgba(0,0,0,0)')
      rg.addColorStop(1, `rgba(0,0,0,${0.55 * amount})`)
      dest.fillStyle = rg
      dest.fillRect(x, y, w, h)
    } else if (item.id === 'fx-beatdim') {
      const wave = Math.max(0, Math.sin(time * speed * Math.PI * 4)) ** 2
      dest.fillStyle = `rgba(0,0,0,${wave * amount})`
      dest.fillRect(x, y, w, h)
    }
    dest.restore()
  }
}

function thumbBg(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.fillStyle = '#12141a'
  ctx.fillRect(0, 0, width, height)
}

function thumbFigure(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, alpha = 1): void {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(x, y - s * 0.42, s * 0.18, s * 0.2, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillRect(x - s * 0.2, y - s * 0.18, s * 0.4, s * 0.55)
  ctx.restore()
}

export function paintViralThumb(ctx: CanvasRenderingContext2D, id: string, width: number, height: number): boolean {
  const known = new Set([
    'fx-punchzoom',
    'fx-beatzoom',
    'fx-flashwhite',
    'fx-beatflash',
    'fx-speedlines',
    'fx-focuslines',
    'fx-afterimage',
    'fx-ghosttrail',
    'fx-sparkle',
    'fx-snowfall',
    'fx-raindrop',
    'fx-handheld',
    'fx-rgbpulse',
    'fx-filmburn',
    'fx-comicdot',
    'fx-progress',
    'fx-zoomshake',
    'fx-strobe',
    'fx-clone3',
    'fx-neonedge',
    'fx-lightsweep',
    'fx-shockring',
    'fx-glitchbar',
    'fx-filmjump',
    'fx-heatripple',
    'fx-pixelin',
    'fx-vhsjump',
    'fx-softglow',
    'fx-dynazoom',
    'fx-redflash',
    'fx-goldflash',
    'fx-sidefade',
    'fx-letterboxth',
    'fx-softpulse',
    'fx-scanbar',
    'fx-nudgezoom',
    'fx-snapzoom',
    'fx-cornerburn',
    'fx-impactflash',
    'fx-rgbglitch',
    'fx-splitwipe',
    'fx-colwipe',
    'fx-papergrain',
    'fx-softiris',
    'fx-beatdim'
  ])
  if (!known.has(id)) return false
  thumbBg(ctx, width, height)
  const cx = width / 2
  const cy = height / 2
  const s = Math.min(width, height)
  if (id === 'fx-afterimage') {
    thumbFigure(ctx, cx - s * 0.2, cy, s * 0.7, '#e2e8f0', 0.28)
    thumbFigure(ctx, cx + s * 0.2, cy, s * 0.7, '#e2e8f0', 0.28)
    thumbFigure(ctx, cx, cy, s * 0.7, '#e2e8f0', 1)
    return true
  }
  if (id === 'fx-ghosttrail') {
    thumbFigure(ctx, cx - s * 0.28, cy, s * 0.62, '#e2e8f0', 0.18)
    thumbFigure(ctx, cx - s * 0.14, cy, s * 0.66, '#e2e8f0', 0.4)
    thumbFigure(ctx, cx, cy, s * 0.7, '#e2e8f0', 1)
    return true
  }
  if (id === 'fx-clone3') {
    thumbFigure(ctx, cx - s * 0.26, cy, s * 0.58, '#cbd5e1', 0.85)
    thumbFigure(ctx, cx, cy, s * 0.58, '#e2e8f0', 1)
    thumbFigure(ctx, cx + s * 0.26, cy, s * 0.58, '#cbd5e1', 0.85)
    return true
  }
  if (id === 'fx-rgbpulse') {
    thumbFigure(ctx, cx - s * 0.1, cy, s * 0.7, '#ff2a55', 0.7)
    thumbFigure(ctx, cx + s * 0.1, cy, s * 0.7, '#22d3ee', 0.7)
    thumbFigure(ctx, cx, cy, s * 0.7, '#e2e8f0', 0.9)
    return true
  }
  if (id === 'fx-speedlines' || id === 'fx-focuslines') {
    ctx.strokeStyle = '#f8fafc'
    ctx.lineWidth = 1.6
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * Math.PI * 2
      ctx.beginPath()
      ctx.moveTo(cx + Math.cos(a) * s * 0.12, cy + Math.sin(a) * s * 0.12)
      ctx.lineTo(cx + Math.cos(a) * s * 0.42, cy + Math.sin(a) * s * 0.42)
      ctx.stroke()
    }
    return true
  }
  if (id === 'fx-sparkle') {
    ctx.fillStyle = '#fde68a'
    for (const [x, y, r] of [
      [0.3, 0.32, 5],
      [0.68, 0.28, 4],
      [0.52, 0.62, 6],
      [0.28, 0.7, 3]
    ]) {
      ctx.beginPath()
      ctx.moveTo(width * x, height * y - r)
      ctx.lineTo(width * x + r * 0.35, height * y)
      ctx.lineTo(width * x, height * y + r)
      ctx.lineTo(width * x - r * 0.35, height * y)
      ctx.fill()
    }
    return true
  }
  if (id === 'fx-snowfall' || id === 'fx-raindrop') {
    ctx.fillStyle = id === 'fx-snowfall' ? '#f8fafc' : '#7dd3fc'
    for (let i = 0; i < 12; i += 1) {
      const px = ((i * 17) % 10) * width * 0.08 + width * 0.12
      const py = ((i * 13) % 8) * height * 0.09 + height * 0.14
      if (id === 'fx-snowfall') {
        ctx.beginPath()
        ctx.arc(px, py, 2.2, 0, Math.PI * 2)
        ctx.fill()
      } else ctx.fillRect(px, py, 1.5, 8)
    }
    return true
  }
  if (id === 'fx-flashwhite' || id === 'fx-beatflash' || id === 'fx-strobe') {
    ctx.fillStyle = '#f8fafc'
    ctx.globalAlpha = 0.85
    ctx.fillRect(width * 0.12, height * 0.12, width * 0.76, height * 0.76)
    ctx.globalAlpha = 1
    return true
  }
  if (id === 'fx-filmjump') {
    ctx.fillStyle = '#020617'
    ctx.fillRect(width * 0.12, height * 0.12, width * 0.76, height * 0.76)
    return true
  }
  if (id === 'fx-progress') {
    ctx.fillStyle = '#334155'
    ctx.fillRect(width * 0.12, height * 0.72, width * 0.76, 7)
    ctx.fillStyle = '#fe2c55'
    ctx.fillRect(width * 0.12, height * 0.72, width * 0.42, 7)
    return true
  }
  if (id === 'fx-shockring') {
    ctx.strokeStyle = '#fdba74'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(cx, cy, s * 0.22, 0, Math.PI * 2)
    ctx.stroke()
    ctx.globalAlpha = 0.4
    ctx.beginPath()
    ctx.arc(cx, cy, s * 0.34, 0, Math.PI * 2)
    ctx.stroke()
    ctx.globalAlpha = 1
    return true
  }
  if (id === 'fx-glitchbar') {
    ctx.fillStyle = '#22d3ee'
    ctx.fillRect(width * 0.12, height * 0.28, width * 0.76, 6)
    ctx.fillStyle = '#fe2c55'
    ctx.fillRect(width * 0.18, height * 0.5, width * 0.64, 6)
    ctx.fillStyle = '#22d3ee'
    ctx.fillRect(width * 0.12, height * 0.68, width * 0.76, 5)
    return true
  }
  if (id === 'fx-lightsweep') {
    const g = ctx.createLinearGradient(width * 0.2, 0, width * 0.75, 0)
    g.addColorStop(0, '#1e293b')
    g.addColorStop(0.5, '#f8fafc')
    g.addColorStop(1, '#1e293b')
    ctx.fillStyle = g
    ctx.fillRect(width * 0.12, height * 0.12, width * 0.76, height * 0.76)
    return true
  }
  if (id === 'fx-filmburn') {
    ctx.fillStyle = '#7c2d12'
    ctx.fillRect(width * 0.12, height * 0.12, width * 0.76, height * 0.76)
    ctx.fillStyle = '#fb923c'
    ctx.fillRect(width * 0.12, height * 0.12, width * 0.76, 8)
    ctx.fillRect(width * 0.12, height * 0.76, width * 0.76, 8)
    return true
  }
  if (id === 'fx-comicdot') {
    ctx.fillStyle = '#94a3b8'
    for (let row = 0; row < 6; row += 1) {
      for (let col = 0; col < 6; col += 1) {
        ctx.beginPath()
        ctx.arc(width * 0.22 + col * width * 0.12, height * 0.22 + row * height * 0.12, 2.4, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    return true
  }
  if (id === 'fx-pixelin') {
    ctx.fillStyle = '#64748b'
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        ctx.fillRect(width * 0.18 + col * width * 0.16, height * 0.18 + row * height * 0.16, width * 0.14, height * 0.14)
      }
    }
    return true
  }
  if (id === 'fx-vhsjump' || id === 'fx-heatripple') {
    ctx.fillStyle = id === 'fx-vhsjump' ? '#67e8f9' : '#fb923c'
    ctx.fillRect(width * 0.14, height * 0.22, width * 0.72, 7)
    ctx.fillRect(width * 0.2, height * 0.46, width * 0.66, 7)
    ctx.fillRect(width * 0.14, height * 0.7, width * 0.72, 7)
    return true
  }
  if (id === 'fx-neonedge' || id === 'fx-softglow') {
    ctx.shadowColor = id === 'fx-neonedge' ? '#22d3ee' : '#f9a8d4'
    ctx.shadowBlur = 14
    ctx.fillStyle = '#e2e8f0'
    ctx.fillRect(width * 0.28, height * 0.22, width * 0.44, height * 0.56)
    ctx.shadowBlur = 0
    return true
  }
  if (id === 'fx-redflash' || id === 'fx-goldflash') {
    ctx.fillStyle = id === 'fx-redflash' ? 'rgba(254,44,85,0.75)' : 'rgba(232,184,109,0.75)'
    ctx.fillRect(width * 0.14, height * 0.14, width * 0.72, height * 0.72)
    return true
  }
  if (id === 'fx-sidefade' || id === 'fx-cornerburn' || id === 'fx-softpulse') {
    const g = ctx.createLinearGradient(0, 0, width, 0)
    g.addColorStop(0, '#020617')
    g.addColorStop(0.5, '#64748b')
    g.addColorStop(1, '#020617')
    ctx.fillStyle = g
    ctx.fillRect(width * 0.12, height * 0.12, width * 0.76, height * 0.76)
    return true
  }
  if (id === 'fx-letterboxth') {
    ctx.fillStyle = '#020617'
    ctx.fillRect(width * 0.12, height * 0.12, width * 0.76, height * 0.16)
    ctx.fillRect(width * 0.12, height * 0.72, width * 0.76, height * 0.16)
    ctx.fillStyle = '#64748b'
    ctx.fillRect(width * 0.12, height * 0.3, width * 0.76, height * 0.4)
    return true
  }
  if (id === 'fx-scanbar') {
    ctx.fillStyle = '#22d3ee'
    ctx.fillRect(width * 0.12, height * 0.46, width * 0.76, 8)
    return true
  }
  if (id === 'fx-rgbglitch') {
    ctx.fillStyle = '#ff2a55'
    ctx.fillRect(width * 0.16, height * 0.22, width * 0.3, height * 0.56)
    ctx.fillStyle = '#22d3ee'
    ctx.fillRect(width * 0.54, height * 0.22, width * 0.3, height * 0.56)
    return true
  }
  if (id === 'fx-splitwipe' || id === 'fx-colwipe') {
    ctx.fillStyle = '#020617'
    ctx.fillRect(width * 0.12, height * 0.12, width * 0.3, height * 0.76)
    ctx.fillRect(width * 0.58, height * 0.12, width * 0.3, height * 0.76)
    return true
  }
  if (id === 'fx-papergrain') {
    ctx.fillStyle = '#e7e0d4'
    ctx.fillRect(width * 0.14, height * 0.14, width * 0.72, height * 0.72)
    return true
  }
  if (id === 'fx-softiris' || id === 'fx-beatdim') {
    const g = ctx.createRadialGradient(cx, cy, s * 0.1, cx, cy, s * 0.42)
    g.addColorStop(0, '#64748b')
    g.addColorStop(1, '#020617')
    ctx.fillStyle = g
    ctx.fillRect(width * 0.12, height * 0.12, width * 0.76, height * 0.76)
    return true
  }
  if (id === 'fx-impactflash') {
    ctx.strokeStyle = '#f8fafc'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(cx, cy, s * 0.24, 0, Math.PI * 2)
    ctx.stroke()
    return true
  }
  if (id === 'fx-punchzoom' || id === 'fx-beatzoom' || id === 'fx-dynazoom' || id === 'fx-zoomshake' || id === 'fx-nudgezoom' || id === 'fx-snapzoom') {
    ctx.strokeStyle = '#fb7185'
    ctx.lineWidth = 2
    ctx.strokeRect(width * 0.28, height * 0.28, width * 0.44, height * 0.44)
    ctx.strokeStyle = '#fda4af'
    ctx.strokeRect(width * 0.18, height * 0.18, width * 0.64, height * 0.64)
    return true
  }
  if (id === 'fx-handheld') {
    ctx.save()
    ctx.translate(cx + 3, cy)
    ctx.rotate(0.18)
    ctx.fillStyle = '#fb923c'
    ctx.fillRect(-width * 0.22, -height * 0.22, width * 0.44, height * 0.44)
    ctx.restore()
    return true
  }
  ctx.fillStyle = '#64748b'
  ctx.fillRect(width * 0.18, height * 0.18, width * 0.64, height * 0.64)
  return true
}
