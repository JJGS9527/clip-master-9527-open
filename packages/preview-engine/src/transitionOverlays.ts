/** Procedural overlay / material transitions (CapCut / 抖音 / TikTok style). */

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function hash(id: string): number {
  let n = 2166136261
  for (let i = 0; i < id.length; i += 1) {
    n ^= id.charCodeAt(i)
    n = Math.imul(n, 16777619)
  }
  return n >>> 0
}

function rng(seed: number): () => number {
  let s = seed || 1
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

function mix(
  dest: CanvasRenderingContext2D,
  a: HTMLCanvasElement,
  b: HTMLCanvasElement,
  t: number
): void {
  dest.globalAlpha = 1
  dest.drawImage(a, 0, 0)
  dest.globalAlpha = clamp(t, 0, 1)
  dest.drawImage(b, 0, 0)
  dest.globalAlpha = 1
}

function reveal(
  dest: CanvasRenderingContext2D,
  a: HTMLCanvasElement,
  b: HTMLCanvasElement,
  clip: (ctx: CanvasRenderingContext2D) => void
): void {
  dest.drawImage(a, 0, 0)
  dest.save()
  clip(dest)
  dest.clip()
  dest.drawImage(b, 0, 0)
  dest.restore()
}

function blobs(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  count: number,
  t: number,
  seed: number,
  fill: string | ((i: number, rand: () => number) => string)
): void {
  const rand = rng(seed)
  dest.beginPath()
  for (let i = 0; i < count; i += 1) {
    const cx = rand() * width
    const cy = rand() * height
    const r = (0.08 + rand() * 0.42) * Math.hypot(width, height) * t
    dest.moveTo(cx + r, cy)
    dest.arc(cx, cy, r, 0, Math.PI * 2)
  }
  dest.fillStyle = typeof fill === 'string' ? fill : fill(0, rand)
  dest.fill()
}

export function paintMaterialTransition(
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
  const peak = Math.exp(-((t - 0.5) ** 2) / 0.03)
  const seed = hash(id)

  if (id === 'tr-ink-burst' || id === 'tr-ink-drop' || id === 'tr-ink-wipe') {
    reveal(dest, a, b, (ctx) => {
      ctx.beginPath()
      if (id === 'tr-ink-wipe') {
        ctx.rect(0, 0, width * t * 1.15, height)
        blobs(ctx, width, height, 8, t * 0.55, seed, '#000')
      } else {
        const cx = width * (id === 'tr-ink-drop' ? 0.5 : 0.42)
        const cy = height * (id === 'tr-ink-drop' ? 0.38 : 0.5)
        ctx.arc(cx, cy, Math.hypot(width, height) * 0.72 * t, 0, Math.PI * 2)
        blobs(ctx, width, height, id === 'tr-ink-burst' ? 14 : 7, t, seed, '#000')
      }
    })
    dest.save()
    dest.globalCompositeOperation = 'multiply'
    dest.fillStyle = `rgba(8,8,12,${0.35 * peak * amp})`
    dest.fillRect(0, 0, width, height)
    dest.restore()
    return true
  }

  if (id === 'tr-brush-left' || id === 'tr-brush-right' || id === 'tr-graffiti') {
    const dir = id === 'tr-brush-right' ? -1 : 1
    reveal(dest, a, b, (ctx) => {
      ctx.beginPath()
      const y0 = height * 0.08
      const y1 = height * 0.92
      const x = (id === 'tr-brush-right' ? width : 0) + dir * width * t * 1.2
      ctx.moveTo(id === 'tr-brush-right' ? width : 0, 0)
      ctx.lineTo(x + dir * width * 0.08, 0)
      ctx.bezierCurveTo(x + dir * 40, height * 0.3, x - dir * 50, height * 0.7, x, height)
      ctx.lineTo(id === 'tr-brush-right' ? width : 0, height)
      ctx.closePath()
      ctx.rect(0, y0, width, (y1 - y0) * (id === 'tr-graffiti' ? t : 1))
    })
    dest.save()
    dest.globalCompositeOperation = id === 'tr-graffiti' ? 'screen' : 'source-over'
    dest.strokeStyle = id === 'tr-graffiti' ? `rgba(255,80,200,${0.55 * amp})` : `rgba(20,20,24,${0.45 * peak})`
    dest.lineWidth = 18 * amp
    dest.beginPath()
    dest.moveTo(dir > 0 ? 0 : width, height * 0.2)
    dest.quadraticCurveTo(width * t, height * 0.5, dir > 0 ? width * t : width * (1 - t), height * 0.8)
    dest.stroke()
    dest.restore()
    return true
  }

  if (id === 'tr-watercolor' || id === 'tr-paint-splash') {
    mix(dest, a, b, t)
    dest.save()
    dest.globalCompositeOperation = 'screen'
    blobs(dest, width, height, 18, 0.35 + t * 0.8, seed, (_i, rand) => {
      const r = Math.round(140 + rand() * 115)
      const g = Math.round(40 + rand() * 80)
      const bl = Math.round(90 + rand() * 140)
      return `rgba(${r},${g},${bl},${0.22 * amp})`
    })
    dest.restore()
    return true
  }

  if (id === 'tr-leak-burst' || id === 'tr-leak-warm' || id === 'tr-leak-cool') {
    mix(dest, a, b, t)
    dest.save()
    dest.globalCompositeOperation = 'screen'
    const warm = id !== 'tr-leak-cool'
    const g = dest.createRadialGradient(
      width * (0.2 + t * 0.6),
      height * 0.25,
      10,
      width * 0.5,
      height * 0.4,
      Math.max(width, height) * 0.85
    )
    g.addColorStop(0, warm ? `rgba(255,230,170,${0.85 * peak * amp})` : `rgba(160,220,255,${0.8 * peak * amp})`)
    g.addColorStop(0.45, warm ? `rgba(255,120,60,${0.45 * peak})` : `rgba(80,140,255,${0.4 * peak})`)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    dest.fillStyle = g
    dest.fillRect(0, 0, width, height)
    dest.restore()
    return true
  }

  if (id === 'tr-flare-swipe' || id === 'tr-anamorphic' || id === 'tr-bokeh-flash' || id === 'tr-bloom') {
    mix(dest, a, b, t)
    dest.save()
    dest.globalCompositeOperation = 'screen'
    dest.fillStyle = `rgba(255,255,240,${0.55 * peak * amp})`
    dest.fillRect(0, 0, width, height)
    if (id === 'tr-anamorphic' || id === 'tr-flare-swipe') {
      dest.fillStyle = `rgba(255,210,160,${0.5 * amp})`
      dest.fillRect(0, height * (0.42 + Math.sin(t * 6) * 0.04), width, height * 0.045)
    }
    if (id === 'tr-bokeh-flash') {
      const rand = rng(seed)
      for (let i = 0; i < 16; i += 1) {
        dest.beginPath()
        dest.fillStyle = `rgba(255,${180 + Math.round(rand() * 70)},${140 + Math.round(rand() * 80)},${0.28 * peak})`
        dest.arc(rand() * width, rand() * height, 8 + rand() * 28 * amp, 0, Math.PI * 2)
        dest.fill()
      }
    }
    dest.restore()
    return true
  }

  if (id === 'tr-lens-dirt' || id === 'tr-scratch' || id === 'tr-film-grain') {
    mix(dest, a, b, t)
    dest.save()
    dest.globalCompositeOperation = id === 'tr-scratch' ? 'screen' : 'overlay'
    dest.fillStyle = `rgba(255,255,255,${0.18 * peak * amp})`
    dest.fillRect(0, 0, width, height)
    const rand = rng(seed + Math.floor(progress * 40))
    dest.strokeStyle = `rgba(255,255,255,${0.35 * amp})`
    dest.lineWidth = 1
    for (let i = 0; i < (id === 'tr-scratch' ? 18 : 8); i += 1) {
      dest.beginPath()
      dest.moveTo(rand() * width, 0)
      dest.lineTo(rand() * width, height)
      dest.stroke()
    }
    dest.restore()
    return true
  }

  if (id === 'tr-sparkle' || id === 'tr-glitter' || id === 'tr-star-rain') {
    mix(dest, a, b, t)
    dest.save()
    dest.globalCompositeOperation = 'screen'
    const rand = rng(seed)
    for (let i = 0; i < 42; i += 1) {
      const x = ((rand() + t * (id === 'tr-star-rain' ? 0.2 : 0)) % 1) * width
      const y = ((rand() + t * (id === 'tr-star-rain' ? 0.85 : 0.15)) % 1) * height
      dest.fillStyle = `rgba(255,${id === 'tr-glitter' ? 210 : 255},${id === 'tr-glitter' ? 140 : 255},${0.35 + peak * 0.5})`
      dest.fillRect(x, y, 2 + rand() * 3 * amp, 2 + rand() * 3 * amp)
    }
    dest.restore()
    return true
  }

  if (id === 'tr-confetti' || id === 'tr-ribbon' || id === 'tr-money') {
    mix(dest, a, b, t)
    const rand = rng(seed)
    dest.save()
    for (let i = 0; i < 36; i += 1) {
      const x = rand() * width
      const y = ((rand() + t * 1.1) % 1) * height
      dest.fillStyle =
        id === 'tr-money'
          ? `rgba(230,50,50,${0.85})`
          : `hsla(${Math.round(rand() * 360)},90%,60%,0.85)`
      dest.save()
      dest.translate(x, y)
      dest.rotate(rand() * t * 8)
      dest.fillRect(-6, -2, 12 + rand() * 8, 4)
      dest.restore()
    }
    dest.restore()
    return true
  }

  if (id === 'tr-heart-rain' || id === 'tr-like-flood') {
    mix(dest, a, b, t)
    const rand = rng(seed)
    dest.fillStyle = `rgba(255,60,110,${0.85})`
    dest.font = `700 ${Math.round(18 + 16 * amp)}px sans-serif`
    dest.textAlign = 'center'
    for (let i = 0; i < 28; i += 1) {
      const x = rand() * width
      const y = ((rand() + t * 1.2) % 1) * height
      dest.fillText(id === 'tr-like-flood' && i % 3 === 0 ? '👍' : '❤', x, y)
    }
    return true
  }

  if (id === 'tr-speed-lines' || id === 'tr-whoosh-lines' || id === 'tr-comic-burst') {
    mix(dest, a, b, t)
    dest.save()
    dest.strokeStyle = `rgba(255,255,255,${0.55 * peak * amp})`
    dest.lineWidth = id === 'tr-comic-burst' ? 4 : 2
    dest.translate(width / 2, height / 2)
    const rays = id === 'tr-comic-burst' ? 28 : 22
    for (let i = 0; i < rays; i += 1) {
      dest.rotate((Math.PI * 2) / rays)
      dest.beginPath()
      dest.moveTo(Math.min(width, height) * 0.08, 0)
      dest.lineTo(Math.hypot(width, height) * (0.2 + t * 0.7), 0)
      dest.stroke()
    }
    dest.restore()
    if (id === 'tr-comic-burst') {
      dest.strokeStyle = `rgba(0,0,0,${0.35 * peak})`
      dest.lineWidth = 10
      dest.strokeRect(10, 10, width - 20, height - 20)
    }
    return true
  }

  if (id === 'tr-smoke' || id === 'tr-ember' || id === 'tr-fire-wipe') {
    mix(dest, a, b, t)
    dest.save()
    dest.globalCompositeOperation = 'screen'
    blobs(
      dest,
      width,
      height,
      12,
      0.4 + t * 0.7,
      seed,
      id === 'tr-smoke' ? `rgba(200,200,210,${0.28 * amp})` : `rgba(255,120,40,${0.4 * amp})`
    )
    if (id === 'tr-fire-wipe') {
      const g = dest.createLinearGradient(0, height, 0, height * (1 - t))
      g.addColorStop(0, `rgba(255,80,0,${0.7 * amp})`)
      g.addColorStop(1, 'rgba(255,200,80,0)')
      dest.fillStyle = g
      dest.fillRect(0, 0, width, height)
    }
    dest.restore()
    return true
  }

  if (id === 'tr-lightning') {
    mix(dest, a, b, t)
    dest.save()
    dest.globalCompositeOperation = 'screen'
    dest.fillStyle = `rgba(220,230,255,${0.65 * peak * amp})`
    dest.fillRect(0, 0, width, height)
    dest.strokeStyle = '#e8f0ff'
    dest.lineWidth = 3
    dest.beginPath()
    dest.moveTo(width * 0.45, 0)
    dest.lineTo(width * (0.4 + t * 0.1), height * 0.4)
    dest.lineTo(width * 0.55, height * 0.42)
    dest.lineTo(width * 0.48, height)
    dest.stroke()
    dest.restore()
    return true
  }

  if (id === 'tr-neon-slash') {
    mix(dest, a, b, t)
    dest.save()
    dest.globalCompositeOperation = 'screen'
    dest.strokeStyle = `rgba(120,255,240,${0.9 * peak * amp})`
    dest.lineWidth = 10 * amp
    dest.beginPath()
    dest.moveTo(-20, height * 0.15)
    dest.lineTo(width * t * 1.2, height * 0.85)
    dest.stroke()
    dest.restore()
    return true
  }

  if (id === 'tr-tape-peel' || id === 'tr-page-tear' || id === 'tr-paper') {
    reveal(dest, a, b, (ctx) => {
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(width * t, 0)
      ctx.lineTo(width * t * 0.92, height)
      ctx.lineTo(0, height)
      ctx.closePath()
    })
    dest.save()
    dest.strokeStyle = `rgba(40,30,20,${0.55})`
    dest.lineWidth = 6
    dest.beginPath()
    dest.moveTo(width * t, 0)
    dest.lineTo(width * t * 0.92, height)
    dest.stroke()
    dest.restore()
    return true
  }

  if (id === 'tr-polaroid' || id === 'tr-stamp' || id === 'tr-sticker-slap') {
    dest.drawImage(a, 0, 0)
    const s = 0.55 + t * 0.45
    dest.save()
    dest.translate(width / 2, height / 2)
    dest.rotate((1 - t) * 0.25)
    dest.scale(s, s)
    dest.fillStyle = id === 'tr-stamp' ? 'rgba(180,20,30,0.2)' : '#f8f4ea'
    dest.fillRect(-width * 0.42, -height * 0.4, width * 0.84, height * 0.8)
    dest.drawImage(b, -width * 0.38, -height * 0.38, width * 0.76, height * 0.68)
    dest.restore()
    dest.globalAlpha = t
    dest.drawImage(b, 0, 0)
    dest.globalAlpha = 1
    return true
  }

  if (id === 'tr-film-count') {
    mix(dest, a, b, t)
    dest.fillStyle = `rgba(0,0,0,${0.45 * (1 - t)})`
    dest.fillRect(0, 0, width, height)
    dest.fillStyle = '#f8fafc'
    dest.font = `900 ${Math.round(height * 0.42)}px sans-serif`
    dest.textAlign = 'center'
    dest.textBaseline = 'middle'
    dest.fillText(String(Math.max(1, 3 - Math.floor(t * 3))), width / 2, height / 2)
    return true
  }

  if (id === 'tr-vhs-track' || id === 'tr-static' || id === 'tr-scanlines') {
    const src = t < 0.5 ? a : b
    dest.drawImage(src, 0, 0)
    dest.save()
    if (id === 'tr-static') {
      const rand = rng(seed + Math.floor(progress * 80))
      for (let i = 0; i < 80; i += 1) {
        dest.fillStyle = rand() > 0.5 ? '#fff' : '#000'
        dest.globalAlpha = 0.18 * amp
        dest.fillRect(rand() * width, rand() * height, 8, 2)
      }
    } else {
      dest.fillStyle = `rgba(255,255,255,${0.12 * amp})`
      for (let y = 0; y < height; y += 4) dest.fillRect(0, y, width, 1)
      if (id === 'tr-vhs-track') {
        const y = ((progress * 2) % 1) * height
        dest.drawImage(src, 0, y, width, 18, Math.sin(progress * 20) * 16 * amp, y, width, 18)
      }
    }
    dest.restore()
    dest.globalAlpha = t < 0.5 ? 0 : t
    dest.drawImage(b, 0, 0)
    dest.globalAlpha = 1
    return true
  }

  if (id === 'tr-shutter' || id === 'tr-camera' || id === 'tr-flash-bulb') {
    const closed = Math.sin(t * Math.PI)
    dest.drawImage(t < 0.5 ? a : b, 0, 0)
    dest.fillStyle = `rgba(0,0,0,${0.85 * closed})`
    dest.fillRect(0, 0, width, (height / 2) * closed)
    dest.fillRect(0, height - (height / 2) * closed, width, (height / 2) * closed)
    dest.fillStyle = `rgba(255,255,255,${0.75 * peak * amp})`
    dest.fillRect(0, 0, width, height)
    return true
  }

  if (id === 'tr-heart-iris' || id === 'tr-star-wipe' || id === 'tr-butterfly') {
    reveal(dest, a, b, (ctx) => {
      ctx.beginPath()
      const cx = width / 2
      const cy = height / 2
      const r = Math.hypot(width, height) * 0.55 * t
      if (id === 'tr-heart-iris') {
        ctx.moveTo(cx, cy + r * 0.35)
        ctx.bezierCurveTo(cx + r, cy - r * 0.2, cx + r * 0.5, cy - r, cx, cy - r * 0.35)
        ctx.bezierCurveTo(cx - r * 0.5, cy - r, cx - r, cy - r * 0.2, cx, cy + r * 0.35)
      } else if (id === 'tr-butterfly') {
        ctx.ellipse(cx - r * 0.35, cy, r * 0.55, r * 0.8, -0.4, 0, Math.PI * 2)
        ctx.ellipse(cx + r * 0.35, cy, r * 0.55, r * 0.8, 0.4, 0, Math.PI * 2)
      } else {
        for (let i = 0; i < 10; i += 1) {
          const ang = (i * Math.PI) / 5 - Math.PI / 2
          const rad = i % 2 === 0 ? r : r * 0.42
          const x = cx + Math.cos(ang) * rad
          const y = cy + Math.sin(ang) * rad
          if (i === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.closePath()
      }
    })
    return true
  }

  if (id === 'tr-pinwheel' || id === 'tr-kaleido' || id === 'tr-flyeye' || id === 'tr-polar') {
    dest.drawImage(a, 0, 0)
    dest.save()
    dest.translate(width / 2, height / 2)
    dest.rotate(t * (id === 'tr-polar' ? 1.2 : 0.8))
    dest.scale(id === 'tr-flyeye' ? 1 + t * 0.3 : 0.7 + t * 0.3, 0.7 + t * 0.3)
    dest.globalAlpha = t
    dest.drawImage(b, -width / 2, -height / 2)
    dest.restore()
    if (id === 'tr-kaleido' || id === 'tr-flyeye') {
      dest.save()
      dest.globalCompositeOperation = 'screen'
      dest.globalAlpha = 0.35 * amp
      dest.drawImage(t < 0.5 ? a : b, 12, 0)
      dest.restore()
    }
    return true
  }

  if (id === 'tr-doorway' || id === 'tr-book' || id === 'tr-curtain') {
    dest.drawImage(b, 0, 0)
    dest.save()
    dest.drawImage(a, 0, 0, width / 2, height, -t * width * 0.5, 0, width / 2, height)
    dest.drawImage(a, width / 2, 0, width / 2, height, width / 2 + t * width * 0.5, 0, width / 2, height)
    dest.restore()
    return true
  }

  if (id === 'tr-squeeze' || id === 'tr-hatch' || id === 'tr-grid-boom') {
    dest.drawImage(a, 0, 0)
    dest.save()
    dest.beginPath()
    if (id === 'tr-squeeze') {
      dest.rect(width * 0.5 * (1 - t), 0, width * t, height)
    } else if (id === 'tr-hatch') {
      for (let i = 0; i < 12; i += 1) dest.rect((i / 12) * width, 0, (width / 12) * t, height)
    } else {
      const n = 4
      const cellW = width / n
      const cellH = height / n
      for (let y = 0; y < n; y += 1) {
        for (let x = 0; x < n; x += 1) {
          dest.rect(x * cellW, y * cellH, cellW * t, cellH * t)
        }
      }
    }
    dest.clip()
    dest.drawImage(b, 0, 0)
    dest.restore()
    return true
  }

  if (id === 'tr-spotlight') {
    dest.drawImage(a, 0, 0)
    dest.save()
    dest.beginPath()
    dest.arc(width / 2, height / 2, Math.hypot(width, height) * 0.55 * t, 0, Math.PI * 2)
    dest.clip()
    dest.drawImage(b, 0, 0)
    dest.restore()
    dest.save()
    dest.globalCompositeOperation = 'multiply'
    dest.fillStyle = `rgba(0,0,0,${0.35 * (1 - t)})`
    dest.fillRect(0, 0, width, height)
    dest.restore()
    return true
  }

  if (id === 'tr-hex' || id === 'tr-shatter') {
    dest.drawImage(a, 0, 0)
    dest.save()
    dest.beginPath()
    const n = id === 'tr-hex' ? 9 : 16
    const rand = rng(seed)
    for (let i = 0; i < n; i += 1) {
      const cx = rand() * width
      const cy = rand() * height
      const r = (0.06 + rand() * 0.2) * Math.max(width, height) * t * 2
      dest.moveTo(cx + r, cy)
      dest.arc(cx, cy, r, 0, Math.PI * 2)
    }
    dest.clip()
    dest.drawImage(b, 0, 0)
    dest.restore()
    return true
  }

  if (id === 'tr-water-splash' || id === 'tr-ice-crack') {
    mix(dest, a, b, t)
    dest.save()
    dest.globalCompositeOperation = 'screen'
    dest.strokeStyle = id === 'tr-ice-crack' ? `rgba(180,220,255,${0.7 * peak})` : `rgba(160,210,255,${0.55 * peak})`
    dest.lineWidth = 2
    const rand = rng(seed)
    for (let i = 0; i < 14; i += 1) {
      dest.beginPath()
      dest.moveTo(width / 2, height / 2)
      dest.lineTo(rand() * width, rand() * height)
      dest.stroke()
    }
    dest.restore()
    return true
  }

  if (id === 'tr-prism' || id === 'tr-rainbow' || id === 'tr-glow-x') {
    mix(dest, a, b, t)
    dest.save()
    dest.globalCompositeOperation = 'screen'
    const g = dest.createLinearGradient(0, 0, width, height)
    g.addColorStop(0, `rgba(255,80,120,${0.35 * peak * amp})`)
    g.addColorStop(0.5, `rgba(80,255,200,${0.28 * peak})`)
    g.addColorStop(1, `rgba(120,140,255,${0.35 * peak})`)
    dest.fillStyle = g
    dest.fillRect(0, 0, width, height)
    dest.restore()
    return true
  }

  return false
}
