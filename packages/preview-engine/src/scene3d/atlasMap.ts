import * as T from 'three'
import { ATLAS_LEVELS, circumference, mercator, type AtlasFrame, type AtlasTile } from './atlasData'
export type Sheet = AtlasTile & { paths2d?: Record<string, Path2D>; blocks?: T.Mesh | null }
export const rad = Math.PI / 180
export const ramp = (x: number, a: number, b: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
export type Label = [number, number, string, number, string?]

export function viewport(f: AtlasFrame) {
  const [u, v] = mercator(f.lon, f.lat),
    length = circumference(f.lat)
  const zoom = 1000 / f.span
  const angle = f.bearing * rad,
    pitch = f.tilt * rad
  function point(x: number, y: number, h = 0) {
    const a = x * Math.cos(angle) - y * Math.sin(angle),
      b = x * Math.sin(angle) + y * Math.cos(angle)
    const s = 5000 / (5000 + b * Math.sin(pitch) - h * Math.cos(pitch))
    return [a * s, (b * Math.cos(pitch) + h * Math.sin(pitch)) * s]
  }
  return { u, v, length, zoom, angle, pitch, point }
}

function tilePaths(tile: Sheet) {
  if (!tile.paths2d) {
    tile.paths2d = {}
    for (const [tag, lines] of Object.entries(tile.paths)) {
      const path = new Path2D()
      for (const line of lines) {
        path.moveTo(line[0], line[1])
        for (let j = 2; j < line.length; j += 2) path.lineTo(line[j], line[j + 1])
      }
      tile.paths2d[tag] = path
    }
  }
  return tile.paths2d
}

// 以原始楼宇轮廓挤出，层高仅作示意。合并同瓦片建筑，视口和导出共用。
export function buildings(tile: Sheet): T.Mesh | null {
  if (tile.blocks !== undefined) return tile.blocks
  const xyz: number[] = [],
    rgb: number[] = []
  const put = (pt: T.Vector2, h: number, c: number[]) => {
    xyz.push(pt.x, -pt.y, h)
    rgb.push(...c)
  }
  for (const line of tile.paths.house ?? []) {
    const ring: T.Vector2[] = []
    for (let i = 0; i < line.length - 2; i += 2) ring.push(new T.Vector2(line[i], line[i + 1]))
    if (ring.length < 3 || T.ShapeUtils.area(ring) < 16) continue
    const h = 3.5 + Math.abs((ring[0].x + ring[0].y) % 8) * 0.7
    const roof = h > 6 ? [0.81, 0.69, 0.57] : [0.88, 0.78, 0.67]
    for (const tri of T.ShapeUtils.triangulateShape(ring, [])) for (const i of tri) put(ring[i], h, roof)
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i],
        b = ring[(i + 1) % ring.length]
      const c = a.y < b.y ? [0.84, 0.72, 0.57] : [0.64, 0.53, 0.45]
      put(a, 0, c)
      put(b, 0, c)
      put(a, h, c)
      put(b, 0, c)
      put(b, h, c)
      put(a, h, c)
    }
  }
  if (!xyz.length) return (tile.blocks = null)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  return (tile.blocks = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })))
}

// 纹理随瓦片走，缩放时按可见矩形绘制。瓦片边长为 4096 单位，索引落在同一网格上。
function grain(c: CanvasRenderingContext2D, water: boolean, opacity: number, size: number) {
  if (opacity <= 0.001) return
  const inv = c.getTransform().inverse()
  const a = inv.transformPoint(new DOMPoint(0, 0)),
    b = inv.transformPoint(new DOMPoint(c.canvas.width, c.canvas.height))
  const n = water ? 8 : 6
  const startY = Math.floor(Math.max(-12, a.y - 12) / n),
    endY = Math.ceil(Math.min(4108, b.y + 12) / n)
  const startX = Math.floor(Math.max(-12, a.x - 12) / n),
    endX = Math.ceil(Math.min(4108, b.x + 12) / n)
  // 屏幕上不足半像素的细节逐渐消隐，避免远景闪烁。
  const fine = ramp(size, 1.1, 4)
  c.save()
  c.globalAlpha = opacity
  for (let row = startY; row < endY; row++) {
    for (let col = startX; col < endX; col++) {
      const h = (Math.imul(row + 541, 73856093) ^ Math.imul(col - 163, 19349663)) >>> 0
      const x = col * n + (h % 67) * 0.086,
        y = row * n + (h % 41) * 0.14
      if (water) {
        const length = 1.4 + (h % 9) * 0.48
        c.fillStyle = h % 4 === 0 ? '#f5ffffc9' : h % 2 ? '#e8f7da65' : '#15535b39'
        c.beginPath()
        c.moveTo(x, y)
        c.quadraticCurveTo(x + 0.45 * length, y + 0.15, x + length, y - 0.32)
        c.quadraticCurveTo(x + 0.32 * length, y + 0.58, x, y)
        c.fill()
        if (h % 4 === 0) c.fillRect(x + length * 0.3, y + 0.61, length * 0.5, 0.115)
      } else {
        // 小片沙土、砂粒和散落的碎石。
        if (h % 5 === 0) {
          c.fillStyle = h % 3 === 0 ? '#fff8d631' : '#c48d4f17'
          c.beginPath()
          c.ellipse(x, y, 1.1 + (h % 4), 0.62 + (h % 3) * 0.37, ((h % 7) - 3) * 0.17, 0, Math.PI * 2)
          c.fill()
        }
        if (fine > 0) {
          c.globalAlpha = opacity * fine
          c.fillStyle = h % 3 === 0 ? '#fffce698' : '#96653156'
          c.fillRect(x, y, 0.18 + (h % 9) * 0.06, 0.14 + (h % 3) * 0.05)
          if (h % 3 === 0) c.fillRect(x + 0.84, y + 0.45, 0.19, 0.17)
          c.globalAlpha = opacity
        }
      }
    }
  }
  c.restore()
}

function paint(c: CanvasRenderingContext2D, tile: Sheet, f: AtlasFrame, step: number, px: number, urban: number) {
  const path = tilePaths(tile)
  function fill(key: string, color: string) {
    if (!path[key]) return
    c.fillStyle = color
    c.fill(path[key])
  }
  function stroke(key: string, color: string, width: number) {
    if (!path[key] || width <= 0) return
    c.strokeStyle = color
    c.lineWidth = width / step
    c.stroke(path[key])
  }
  c.lineJoin = 'round'
  c.lineCap = 'round'
  const detail = ramp(f.span, 600, 160)
  const texture = Math.min(1, (detail * f.texture) / 125)
  c.globalAlpha = urban
  fill('town', '#c5975e38')
  if (f.span > 1800) {
    c.globalAlpha = ramp(f.span, 1800, 6500) * 0.65
    c.setLineDash([4.5 / step, 3 / step])
    stroke('border', '#70564768', 0.75)
    c.setLineDash([])
  }
  c.globalAlpha = 1
  fill('green', f.green)
  fill('park', f.green)
  grain(c, false, texture, step)
  // 先画行政界和岸边，再整片填水，避免行政线穿河、河心出现多边形拼接线。
  if (detail > 0 && path.water) {
    c.globalAlpha = detail
    stroke('water', '#bc8c4f42', px * 5.5)
    stroke('water', '#efd29b', px * 3.2)
    stroke('water', '#fff2cc', px * 1.65)
    stroke('water', '#946739', px * 0.68)
    c.globalAlpha = 1
  }
  fill('water', f.water)
  stroke('river', f.water, Math.max(0.94, px * 2.1))
  if (texture > 0 && path.water) {
    c.save()
    c.clip(path.water)
    grain(c, true, texture, step)
    c.restore()
  }
  if (urban <= 0.001) return
  c.globalAlpha = urban
  fill('house', '#c4a37f')
  // 根据道路级别区分线宽，避免双幅道路在街区层级叠成粗色块。
  const roads: [string, number, number, string][] = [
    ['road', 3.1, 0.7, '#fffff7'],
    ['main', 5.3, 1.35, '#fffdf6'],
    ['highway', 6.6, 2.05, '#efb65a']
  ]
  for (const [id, meter, min, color] of roads) {
    const w = (Math.max(min, px * meter) * f.road) / 100
    if (w <= 0) continue
    stroke(id, id === 'highway' ? '#b07f3f99' : '#a5967b77', w + 0.85)
    stroke(id, color, w)
  }
  c.globalAlpha = 1
}

export function mapLayers(span: number) {
  let z = 9,
    blend = 0
  for (const level of ATLAS_LEVELS.slice(1)) {
    if (span > level.max) break
    z = level.z
    blend = ramp(span, level.max, level.max * 0.8)
  }
  return { z, blend }
}

/** 只在相邻两级之间混合。先在单独的画布画完整的新一级，避免道路逐条叠出黑边。 */
export function drawBase(
  f: AtlasFrame,
  tiles: Sheet[],
  canvas: HTMLCanvasElement,
  layer: HTMLCanvasElement,
  width: number,
  height: number,
  world: T.Group
): { names: Label[]; missing: boolean } {
  const { u, v, length, zoom, point } = viewport(f)
  const { z, blend } = mapLayers(f.span)
  const urban = f.cleanNear && f.items.some((m) => m.kind !== 'pin') ? ramp(f.span, 275, 580) : 1
  const idx = ATLAS_LEVELS.findIndex((s) => s.z === z)
  const names: Label[] = []
  let missing = false
  const c = canvas.getContext('2d')!
  for (const t of tiles) if (t.blocks) t.blocks.visible = false
  for (const level of blend > 0 && blend < 1 ? [ATLAS_LEVELS[idx - 1].z, z] : [blend === 0 && idx > 0 ? ATLAS_LEVELS[idx - 1].z : z]) {
    const overlay = level === z && blend > 0 && blend < 1
    const ctx = overlay ? layer.getContext('2d')! : c
    ctx.fillStyle = f.land
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    const n = 2 ** level
    let hit = false
    for (const tile of tiles) {
      if (tile.z !== level) continue
      const x = (tile.x / n - u) * length * zoom,
        y = (tile.y / n - v) * length * zoom
      const size = (length * zoom) / n,
        step = size / 4096
      if (x > width / 2 || x + size < -width / 2 || y > height / 2 || y + size < -height / 2) continue
      if (x <= 0 && x + size >= 0 && y <= 0 && y + size >= 0) hit = true
      ctx.save()
      ctx.scale(canvas.width / width, canvas.height / height)
      ctx.translate(width / 2 + x, height / 2 + y)
      ctx.beginPath()
      ctx.rect(-0.35, -0.35, size + 0.7, size + 0.7)
      ctx.clip()
      ctx.scale(step, step)
      paint(ctx, tile, f, step, zoom, urban)
      ctx.restore()
      if (level === (blend >= 0.5 ? z : ATLAS_LEVELS[Math.max(0, idx - 1)].z)) {
        for (const [a, b, text, rank] of tile.names) {
          const [sx, sy] = point(x + a * step, -y - b * step)
          if (Math.abs(sx) < 490 && Math.abs(sy) < (500 * f.height) / f.width) names.push([sx, sy, text, rank])
        }
      }
      if (level === 14 && f.span < 1350 && f.building > 0 && urban > 0.001) {
        const b = buildings(tile)
        if (b) {
          if (!b.parent) world.add(b)
          b.visible = true
          const mat = b.material as T.MeshBasicMaterial
          mat.transparent = urban < 1
          mat.opacity = urban
          mat.depthWrite = urban >= 1
          b.position.set(x, -y, 0.02)
          b.scale.set(step, step, (zoom * ramp(f.span, 1350, 550) * f.building * urban) / 100)
        }
      }
    }
    missing ||= !hit
    if (overlay) {
      c.globalAlpha = blend
      c.drawImage(layer, 0, 0)
      c.globalAlpha = 1
    }
  }
  return { names, missing }
}
