import { numParam, strParam, type MotionValues } from './motionParams'

export type CinemaFx = {
  id: string
  params?: MotionValues
  progress?: number
  time?: number
  duration?: number
}

type Box = { x: number; y: number; w: number; h: number }
type Xf = { x: number; y: number; scale: number; rotate: number; sx: number; sy: number }

function valuesOf(item: CinemaFx): MotionValues {
  return item.params ?? {}
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function destOx(box: Box): number {
  return -(box.x + box.w / 2)
}

function destOy(box: Box): number {
  return -(box.y + box.h / 2)
}

function easeOut(t: number, power = 4): number {
  const p = clamp(t, 0, 1)
  return 1 - (1 - p) ** power
}

/**
 * 冲击类效果的三段式进度：入场冲到位（easeOut）→ 展示保持 → 出场缩回原样。
 * 返回 0~1：0 = 原样，1 = 冲到位；出场段会平滑回落到 0。
 * 参数用的是动效通用的「入场时长 / 展示时长 / 出场时长」，总时长超出片段时长时按比例压缩。
 */
function punchPhase(item: CinemaFx, power = 5): { k: number; entry: number } {
  const values = valuesOf(item)
  const duration = Math.max(0.0001, item.duration ?? 0)
  const time = Math.max(0, item.time ?? 0)
  const inSec = Math.max(0.02, numParam(values, 'inSec', 0.55))
  // 展示时长：0（默认）= 冲到位后一直保持到效果条末尾再缩回；大于 0 = 保持这么久就缩回原样
  const holdSec = Math.max(0, numParam(values, 'holdSec', 0))
  const outSec = Math.max(0, numParam(values, 'outSec', 0.35))
  const total = inSec + holdSec + outSec
  const fit = total > duration ? duration / total : 1
  const inEnd = Math.max(0.0001, inSec * fit)
  const outEnd = holdSec > 0 ? Math.min(duration, inEnd + holdSec * fit + outSec * fit) : duration
  const outStart = Math.max(inEnd, outEnd - outSec * fit)
  const entry = clamp(time / inEnd, 0, 1)
  if (time <= inEnd) return { k: easeOut(time / inEnd, power), entry }
  if (holdSec > 0 && time >= outEnd) return { k: 0, entry }
  if (outSec <= 0 || time <= outStart) return { k: 1, entry }
  const span = Math.max(0.0001, outEnd - outStart)
  const p = clamp((time - outStart) / span, 0, 1)
  // smoothstep 回落，收尾正好回到 1×
  return { k: 1 - (p * p * (3 - 2 * p)), entry }
}

function tintPlate(work: HTMLCanvasElement, color: string, strength = 0.7): HTMLCanvasElement {
  const plate = document.createElement('canvas')
  plate.width = work.width
  plate.height = work.height
  const p = plate.getContext('2d')
  if (!p) return work
  p.drawImage(work, 0, 0)
  p.globalCompositeOperation = 'source-atop'
  p.globalAlpha = strength
  p.fillStyle = color
  p.fillRect(0, 0, plate.width, plate.height)
  return plate
}

export function foldCinemaTransform(item: CinemaFx): Xf | null {
  const values = valuesOf(item)
  const time = item.time ?? 0
  const t = clamp(item.progress ?? 0, 0, 1)
  const speed = numParam(values, 'speed', 1)
  const amount = numParam(values, 'amount', 0.16)
  if (item.id === 'fx-crashzoom') {
    // 冲击变焦：入场冲进去 → 展示保持 → 出场缩回原样；倾斜只在入场甩一下
    const { k, entry } = punchPhase(item, 5)
    return {
      x: 0,
      y: 0,
      scale: 1 + k * Math.max(0.12, amount) * 1.7,
      rotate: Math.sin(Math.PI * entry) * -1.6,
      sx: 1,
      sy: 1
    }
  }
  if (item.id === 'fx-slowpush') {
    return { x: 0, y: 0, scale: 1 + t * Math.max(0.05, amount), rotate: 0, sx: 1, sy: 1 }
  }
  if (item.id === 'fx-crashout') {
    const k = easeOut(t, 4)
    const amp = Math.max(0.12, amount)
    return { x: 0, y: 0, scale: 1 + amp * (1 - k) * 1.5, rotate: 0, sx: 1, sy: 1 }
  }
  if (item.id === 'fx-breathezoom') {
    const wave = 0.5 + 0.5 * Math.sin(time * speed * Math.PI * 2)
    return { x: 0, y: 0, scale: 1 + wave * Math.max(0.04, amount), rotate: 0, sx: 1, sy: 1 }
  }
  if (item.id === 'fx-focuspunch') {
    // 焦点冲击：同样三段式，出场缩回
    const { k } = punchPhase(item, 6)
    return { x: 0, y: 0, scale: 1 + k * Math.max(0.1, amount) * 1.45, rotate: 0, sx: 1, sy: 1 }
  }
  if (item.id === 'fx-camshake') {
    const amp = Math.max(0.05, amount)
    return {
      x: Math.sin(time * speed * 43) * amp * 0.18,
      y: Math.cos(time * speed * 31) * amp * 0.14,
      scale: 1.07,
      rotate: Math.sin(time * speed * 19) * amp * 10,
      sx: 1,
      sy: 1
    }
  }
  if (item.id === 'fx-landshake') {
    const kick = Math.exp(-t * 6.5) * Math.cos(t * Math.PI * 7)
    const amp = Math.max(0.08, amount)
    return {
      x: Math.sin(time * 48) * Math.abs(kick) * amp * 0.1,
      y: kick * amp * 0.16,
      scale: 1 + Math.abs(kick) * amp * 0.4,
      rotate: kick * amp * 7,
      sx: 1,
      sy: 1
    }
  }
  if (item.id === 'fx-whippan') {
    const burst = Math.sin(clamp(t / 0.32, 0, 1) * Math.PI)
    const dir = strParam(values, 'dir', 'left') === 'right' ? 1 : -1
    return {
      x: (1 - easeOut(t, 3)) * dir * 0.12 + burst * dir * 0.52,
      y: 0,
      scale: 1.05,
      rotate: burst * dir * 5,
      sx: 1 + burst * 0.9,
      sy: 1
    }
  }
  if (item.id === 'fx-tiltsway') {
    const deg = Math.max(2, amount)
    return {
      x: Math.sin(time * speed * Math.PI * 2) * 0.012,
      y: 0,
      scale: 1.05,
      rotate: Math.sin(time * speed * Math.PI * 2) * deg,
      sx: 1,
      sy: 1
    }
  }
  if (item.id === 'fx-handmicro') {
    const amp = Math.max(0.03, amount)
    return {
      x: Math.sin(time * speed * 9.5) * amp * 0.045,
      y: Math.cos(time * speed * 7.2) * amp * 0.035,
      scale: 1.03,
      rotate: Math.sin(time * speed * 5.4) * amp * 3.5,
      sx: 1,
      sy: 1
    }
  }
  if (item.id === 'fx-hitzoom') {
    const beat = Math.max(0, Math.sin(time * speed * Math.PI * 4)) ** 8
    const step = Math.floor(time * speed * 2) % 2
    return { x: 0, y: 0, scale: 1 + step * amount * 0.22 + beat * amount * 1.1, rotate: 0, sx: 1, sy: 1 }
  }
  if (item.id === 'fx-timefreeze') {
    return { x: 0, y: 0, scale: 1.05, rotate: 0, sx: 1, sy: 1 }
  }
  if (item.id === 'fx-oldtv') {
    const jump = Math.sin(time * speed * 23) > 0.9 ? 0.035 : 0
    return {
      x: jump * (Math.sin(time * 73) > 0 ? 1 : -1),
      y: Math.sin(time * speed * 16) * 0.014,
      scale: 1.02,
      rotate: 0,
      sx: 1,
      sy: 1
    }
  }
  if (item.id === 'fx-glitchcut') {
    const on = Math.sin(time * speed * 19) > 0.5
    const amp = Math.max(0.08, amount)
    return {
      x: on ? Math.sin(time * 88) * amp * 0.14 : 0,
      y: on ? Math.cos(time * 67) * amp * 0.05 : 0,
      scale: 1 + (on ? 0.035 : 0),
      rotate: on ? Math.sin(time * 36) * 2.4 : 0,
      sx: 1 + (on ? 0.1 : 0),
      sy: 1
    }
  }
  return null
}

export function applyCinemaDest(
  dest: CanvasRenderingContext2D,
  work: HTMLCanvasElement,
  box: Box,
  effects: CinemaFx[]
): void {
  const ox = destOx(box)
  const oy = destOy(box)
  const base = dest.globalAlpha
  for (const item of effects) {
    const amount = numParam(valuesOf(item), 'amount', 0.5)
    // 径向模糊不在这里画了（见 applyCinemaOver）：画在主画面之下，满屏不透明的视频一盖就全没了
    if (item.id === 'fx-focuspunch') {
      const layers = 6
      dest.save()
      dest.globalCompositeOperation = 'lighter'
      for (let i = 1; i <= layers; i += 1) {
        const grow = 1 + i * (0.018 + amount * 0.03)
        dest.globalAlpha = base * (0.07 + amount * 0.04) * (1 - i / (layers + 1))
        dest.save()
        dest.scale(grow, grow)
        dest.drawImage(work, ox, oy)
        dest.restore()
      }
      dest.restore()
    } else if (item.id === 'fx-softmist') {
      dest.save()
      dest.filter = 'blur(18px)'
      dest.globalAlpha = base * (0.22 + 0.28 * amount)
      dest.scale(1.06, 1.06)
      dest.drawImage(work, ox, oy)
      dest.restore()
    }
  }
}

export function applyCinemaOver(
  dest: CanvasRenderingContext2D,
  work: HTMLCanvasElement,
  box: Box,
  effects: CinemaFx[]
): void {
  const ox = destOx(box)
  const oy = destOy(box)
  const base = dest.globalAlpha
  for (const item of effects) {
    const values = valuesOf(item)
    const time = item.time ?? 0
    const amount = numParam(values, 'amount', 0.7)
    const speed = numParam(values, 'speed', 1)
    if (item.id === 'fx-zoomradial') {
      /**
       * 径向模糊：从画面中心往外放大的几层叠在主画面**之上**，逐层递减混进去（第 i 层 1/(i+1) 是等权平均）。
       * 原来这几层用 lighter 画在主画面之前，满屏不透明的视频一盖就一点都看不见 ——
       * 普通口播画面上这个效果整个是空的，强度、入出场怎么调都没反应。
       */
      const layers = 8
      const mix = clamp(0.35 + amount * 0.45, 0, 1)
      for (let i = 1; i <= layers; i += 1) {
        const grow = 1 + i * (0.006 + amount * 0.012)
        dest.save()
        dest.globalAlpha = base * mix * (1 / (i + 1))
        dest.scale(grow, grow)
        dest.drawImage(work, ox, oy)
        dest.restore()
      }
    } else if (item.id === 'fx-speedtrail') {
      const dir = strParam(values, 'dir', 'left') === 'right' ? 1 : -1
      const layers = Math.max(3, Math.round(3 + amount * 3))
      const gap = box.w * (0.03 + 0.03 * amount)
      for (let i = layers; i >= 1; i -= 1) {
        dest.save()
        dest.globalAlpha = base * (0.38 * (1 - i / (layers + 1)))
        dest.translate(dir * gap * i, 0)
        dest.drawImage(work, ox, oy)
        dest.restore()
      }
    } else if (item.id === 'fx-chromapulse') {
      const hit = Math.max(0, Math.sin(time * speed * Math.PI * 5)) ** 3
      const shift = box.w * (0.02 + 0.04 * amount) * (0.35 + hit)
      dest.save()
      dest.globalAlpha = base * (0.35 + 0.4 * hit)
      dest.drawImage(tintPlate(work, '#ff2a55', 0.7), ox - shift, oy)
      dest.drawImage(tintPlate(work, '#22d3ee', 0.7), ox + shift, oy)
      dest.restore()
    } else if (item.id === 'fx-glitchcut') {
      const on = Math.sin(time * speed * 19) > 0.55
      if (!on) continue
      const shift = box.w * (0.03 + 0.04 * amount)
      dest.save()
      dest.globalAlpha = base * 0.55
      dest.drawImage(tintPlate(work, '#ff2a55', 0.65), ox - shift, oy)
      dest.drawImage(tintPlate(work, '#22d3ee', 0.65), ox + shift, oy)
      dest.restore()
    }
  }
}

export function applyCinemaOverlay(dest: CanvasRenderingContext2D, box: Box, effects: CinemaFx[]): void {
  const x = box.x
  const y = box.y
  const w = Math.max(1, box.w)
  const h = Math.max(1, box.h)
  const cx = x + w / 2
  const cy = y + h / 2
  for (const item of effects) {
    const values = valuesOf(item)
    const time = item.time ?? 0
    const t = clamp(item.progress ?? 0, 0, 1)
    const amount = numParam(values, 'amount', 0.7)
    const speed = numParam(values, 'speed', 1)
    dest.save()
    dest.setTransform(1, 0, 0, 1, 0, 0)
    dest.beginPath()
    dest.rect(x, y, w, h)
    dest.clip()
    if (item.id === 'fx-whitehit') {
      const flash = Math.max(0, 1 - t / 0.2) ** 1.4
      dest.fillStyle = `rgba(255,255,255,${flash * (0.35 + 0.55 * amount)})`
      dest.fillRect(x, y, w, h)
    } else if (item.id === 'fx-followspot') {
      const px = cx + Math.sin(time * speed * 0.7) * w * 0.12
      const py = cy + Math.cos(time * speed * 0.55) * h * 0.08
      const inner = Math.min(w, h) * (0.16 + 0.1 * (1 - amount))
      const g = dest.createRadialGradient(px, py, inner, px, py, Math.hypot(w, h) * 0.62)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(0.45, `rgba(0,0,0,${0.15 * amount})`)
      g.addColorStop(1, `rgba(0,0,0,${0.72 * amount})`)
      dest.fillStyle = g
      dest.fillRect(x, y, w, h)
    } else if (item.id === 'fx-warmleak') {
      const travel = ((time * speed * 0.18) % 1.4) - 0.2
      const gx = x + w * travel
      const leak = dest.createLinearGradient(gx, y, gx + w * 0.28, y + h)
      leak.addColorStop(0, 'rgba(255,120,40,0)')
      leak.addColorStop(0.45, `rgba(255,170,80,${0.28 + 0.35 * amount})`)
      leak.addColorStop(1, 'rgba(255,80,140,0)')
      dest.globalCompositeOperation = 'screen'
      dest.fillStyle = leak
      dest.fillRect(x, y, w, h)
      dest.beginPath()
      dest.fillStyle = `rgba(255,200,120,${0.12 + 0.18 * amount})`
      dest.ellipse(x + w * (0.15 + travel * 0.7), y + h * 0.18, w * 0.18, h * 0.12, -0.4, 0, Math.PI * 2)
      dest.fill()
    } else if (item.id === 'fx-edgeburn') {
      const pulse = 0.75 + 0.25 * Math.sin(time * speed * 3)
      const g = dest.createRadialGradient(cx, cy, Math.min(w, h) * 0.28, cx, cy, Math.hypot(w, h) * 0.62)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(0.55, 'rgba(80,20,0,0)')
      g.addColorStop(0.78, `rgba(220,90,20,${0.22 * amount * pulse})`)
      g.addColorStop(1, `rgba(40,8,0,${0.7 * amount})`)
      dest.fillStyle = g
      dest.fillRect(x, y, w, h)
    } else if (item.id === 'fx-oldtv') {
      dest.fillStyle = `rgba(20,40,30,${0.12 + 0.1 * amount})`
      dest.fillRect(x, y, w, h)
      dest.fillStyle = `rgba(255,255,255,${0.06 + 0.05 * amount})`
      for (let i = 0; i < h; i += 3) dest.fillRect(x, y + i, w, 1)
      const roll = ((time * speed * 80) % (h + 24)) - 12
      dest.fillStyle = `rgba(180,255,220,${0.1 + 0.08 * amount})`
      dest.fillRect(x, y + roll, w, 10)
    } else if (item.id === 'fx-softmist') {
      const g = dest.createLinearGradient(x, y, x, y + h)
      g.addColorStop(0, `rgba(230,236,245,${0.08 + 0.12 * amount})`)
      g.addColorStop(0.5, `rgba(210,220,235,${0.04 + 0.06 * amount})`)
      g.addColorStop(1, `rgba(180,196,214,${0.12 + 0.16 * amount})`)
      dest.fillStyle = g
      dest.fillRect(x, y, w, h)
    } else if (item.id === 'fx-rainsilk') {
      dest.strokeStyle = `rgba(190,220,255,${0.28 + 0.35 * amount})`
      dest.lineWidth = 1.2
      const count = Math.round(28 + amount * 36)
      for (let i = 0; i < count; i += 1) {
        const seed = (i * 97 + time * speed * 180) % (w + h)
        const px = x + ((seed * 3) % w)
        const py = y + ((seed * 5 + time * speed * 320) % (h + 40)) - 20
        dest.beginPath()
        dest.moveTo(px, py)
        dest.lineTo(px + 7, py + 22)
        dest.stroke()
      }
    } else if (item.id === 'fx-dustmotes') {
      const count = Math.round(18 + amount * 28)
      for (let i = 0; i < count; i += 1) {
        const px = x + ((Math.sin(i * 12.1 + time * speed * 0.35) * 0.5 + 0.5) * w)
        const py = y + ((Math.cos(i * 8.7 + time * speed * 0.22) * 0.5 + 0.5) * h)
        dest.fillStyle = `rgba(255,236,200,${0.18 + 0.35 * amount * (0.4 + 0.6 * ((i % 5) / 5))})`
        dest.beginPath()
        dest.arc(px, py, 1.1 + (i % 3) * 0.6, 0, Math.PI * 2)
        dest.fill()
      }
    } else if (item.id === 'fx-timefreeze') {
      dest.fillStyle = `rgba(20,28,40,${0.18 + 0.16 * amount})`
      dest.fillRect(x, y, w, h)
      dest.fillStyle = `rgba(248,250,252,${Math.max(0, 1 - t / 0.12) * 0.45})`
      dest.fillRect(x, y, w, h)
      dest.fillStyle = 'rgba(248,250,252,0.55)'
      dest.fillRect(x, y + h * 0.08, w, 3)
      dest.fillRect(x, y + h * 0.9, w, 3)
    } else if (item.id === 'fx-glitchcut') {
      const on = Math.sin(time * speed * 19) > 0.62
      if (on) {
        dest.fillStyle = `rgba(0,0,0,${0.18 + 0.2 * amount})`
        dest.fillRect(x, y, w, h)
        dest.fillStyle = '#22d3ee'
        dest.fillRect(x, y + ((time * 80) % h), w, 4)
        dest.fillStyle = '#fe2c55'
        dest.fillRect(x + w * 0.15, y + ((time * 130) % h), w * 0.7, 3)
      }
    }
    dest.restore()
  }
}

export function paintCinemaThumb(ctx: CanvasRenderingContext2D, id: string, width: number, height: number): boolean {
  const names = new Set([
    'fx-crashzoom',
    'fx-slowpush',
    'fx-crashout',
    'fx-breathezoom',
    'fx-focuspunch',
    'fx-camshake',
    'fx-landshake',
    'fx-whippan',
    'fx-tiltsway',
    'fx-handmicro',
    'fx-whitehit',
    'fx-chromapulse',
    'fx-glitchcut',
    'fx-speedtrail',
    'fx-timefreeze',
    'fx-hitzoom',
    'fx-zoomradial',
    'fx-followspot',
    'fx-warmleak',
    'fx-edgeburn',
    'fx-oldtv',
    'fx-softmist',
    'fx-rainsilk',
    'fx-dustmotes'
  ])
  if (!names.has(id)) return false
  ctx.fillStyle = '#12141a'
  ctx.fillRect(0, 0, width, height)
  const cx = width / 2
  const cy = height / 2
  const pad = Math.min(width, height) * 0.16
  if (id === 'fx-crashzoom' || id === 'fx-hitzoom' || id === 'fx-focuspunch' || id === 'fx-slowpush') {
    ctx.strokeStyle = '#fb7185'
    ctx.lineWidth = 2
    ctx.strokeRect(width * 0.3, height * 0.3, width * 0.4, height * 0.4)
    ctx.strokeStyle = '#fda4af'
    ctx.strokeRect(width * 0.18, height * 0.18, width * 0.64, height * 0.64)
    return true
  }
  if (id === 'fx-crashout') {
    ctx.strokeStyle = '#38bdf8'
    ctx.strokeRect(width * 0.22, height * 0.22, width * 0.56, height * 0.56)
    ctx.strokeStyle = '#7dd3fc'
    ctx.strokeRect(width * 0.34, height * 0.34, width * 0.32, height * 0.32)
    return true
  }
  if (id === 'fx-breathezoom') {
    ctx.fillStyle = 'rgba(251,113,133,0.35)'
    ctx.beginPath()
    ctx.arc(cx, cy, Math.min(width, height) * 0.28, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#fb7185'
    ctx.beginPath()
    ctx.arc(cx, cy, Math.min(width, height) * 0.16, 0, Math.PI * 2)
    ctx.fill()
    return true
  }
  if (id === 'fx-camshake' || id === 'fx-landshake' || id === 'fx-handmicro') {
    ctx.save()
    ctx.translate(cx + 4, cy)
    ctx.rotate(id === 'fx-handmicro' ? 0.08 : 0.2)
    ctx.fillStyle = id === 'fx-landshake' ? '#f97316' : '#fb923c'
    ctx.fillRect(-width * 0.2, -height * 0.16, width * 0.4, height * 0.32)
    ctx.restore()
    return true
  }
  if (id === 'fx-whippan') {
    ctx.fillStyle = '#38bdf8'
    ctx.fillRect(pad, height * 0.38, width - pad * 2, height * 0.1)
    ctx.fillRect(width * 0.2, height * 0.54, width * 0.62, 6)
    return true
  }
  if (id === 'fx-tiltsway') {
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(0.28)
    ctx.fillStyle = '#a78bfa'
    ctx.fillRect(-width * 0.22, -height * 0.16, width * 0.44, height * 0.32)
    ctx.restore()
    return true
  }
  if (id === 'fx-whitehit') {
    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    return true
  }
  if (id === 'fx-chromapulse') {
    ctx.fillStyle = '#ff2a55'
    ctx.fillRect(width * 0.18, height * 0.22, width * 0.28, height * 0.56)
    ctx.fillStyle = '#22d3ee'
    ctx.fillRect(width * 0.54, height * 0.22, width * 0.28, height * 0.56)
    return true
  }
  if (id === 'fx-glitchcut' || id === 'fx-oldtv') {
    ctx.fillStyle = '#22d3ee'
    ctx.fillRect(pad, height * 0.28, width - pad * 2, 6)
    ctx.fillStyle = '#fe2c55'
    ctx.fillRect(width * 0.2, height * 0.5, width * 0.6, 6)
    ctx.fillStyle = '#4ade80'
    ctx.fillRect(pad, height * 0.7, width - pad * 2, 5)
    return true
  }
  if (id === 'fx-speedtrail') {
    ctx.fillStyle = 'rgba(226,232,240,0.3)'
    ctx.fillRect(width * 0.16, height * 0.28, width * 0.28, height * 0.44)
    ctx.fillStyle = 'rgba(226,232,240,0.55)'
    ctx.fillRect(width * 0.3, height * 0.26, width * 0.28, height * 0.48)
    ctx.fillStyle = '#e2e8f0'
    ctx.fillRect(width * 0.46, height * 0.24, width * 0.3, height * 0.52)
    return true
  }
  if (id === 'fx-timefreeze') {
    ctx.fillStyle = '#334155'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(pad, height * 0.2, width - pad * 2, 3)
    ctx.fillRect(pad, height * 0.76, width - pad * 2, 3)
    return true
  }
  if (id === 'fx-zoomradial') {
    ctx.strokeStyle = '#38bdf8'
    ctx.lineWidth = 2
    for (let i = 0; i < 5; i += 1) ctx.strokeRect(width * (0.18 + i * 0.06), height * (0.18 + i * 0.06), width * (0.64 - i * 0.12), height * (0.64 - i * 0.12))
    return true
  }
  if (id === 'fx-followspot') {
    const g = ctx.createRadialGradient(cx, cy, 6, cx, cy, Math.min(width, height) * 0.42)
    g.addColorStop(0, '#94a3b8')
    g.addColorStop(1, '#020617')
    ctx.fillStyle = g
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    return true
  }
  if (id === 'fx-warmleak') {
    const g = ctx.createLinearGradient(width * 0.1, 0, width * 0.9, height)
    g.addColorStop(0, '#fb923c')
    g.addColorStop(1, '#fb7185')
    ctx.fillStyle = g
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    return true
  }
  if (id === 'fx-edgeburn') {
    ctx.fillStyle = '#7c2d12'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.fillStyle = '#fb923c'
    ctx.fillRect(pad, pad, width - pad * 2, 8)
    ctx.fillRect(pad, height - pad - 8, width - pad * 2, 8)
    return true
  }
  if (id === 'fx-softmist') {
    ctx.fillStyle = '#94a3b8'
    ctx.globalAlpha = 0.55
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.globalAlpha = 1
    return true
  }
  if (id === 'fx-rainsilk') {
    ctx.strokeStyle = '#7dd3fc'
    ctx.lineWidth = 1.4
    for (let i = 0; i < 8; i += 1) {
      ctx.beginPath()
      ctx.moveTo(width * (0.18 + i * 0.08), height * 0.18)
      ctx.lineTo(width * (0.26 + i * 0.08), height * 0.78)
      ctx.stroke()
    }
    return true
  }
  ctx.fillStyle = '#fde68a'
  for (const [px, py] of [
    [0.28, 0.32],
    [0.62, 0.28],
    [0.48, 0.58],
    [0.72, 0.68],
    [0.34, 0.72]
  ]) {
    ctx.beginPath()
    ctx.arc(width * px, height * py, 2.4, 0, Math.PI * 2)
    ctx.fill()
  }
  return true
}
