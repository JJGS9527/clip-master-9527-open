import * as T from 'three'
import { mercator, unpackAtlas, type AtlasFrame, type AtlasItem } from './atlasData'
import { drawBase, rad, ramp, viewport, type Sheet, type Label } from './atlasMap'
import { drawInk } from './atlasInk'
import { miniature, person } from './atlasModels'

function surface(overlay = false) {
  const canvas = document.createElement('canvas')
  const texture = new T.CanvasTexture(canvas)
  texture.generateMipmaps = false
  texture.minFilter = T.LinearFilter
  const material = new T.MeshBasicMaterial({
    map: texture,
    transparent: overlay,
    premultipliedAlpha: overlay,
    depthTest: !overlay,
    depthWrite: !overlay,
    polygonOffset: !overlay,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 3,
    side: T.DoubleSide
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(1, 1), material)
  if (overlay) mesh.renderOrder = 99999
  return { canvas, texture, material, mesh }
}
function free(o: T.Object3D) {
  o.traverse((m) => {
    if (m instanceof T.Mesh) {
      m.geometry.dispose()
      m.material.map?.dispose()
      m.material.dispose()
    }
  })
  o.removeFromParent()
}

// 烘焙模型轮廓，俯视时也保留脚下的接触阴影。光源固定在地图西北侧。
function cast(mesh: T.Mesh, who: boolean, bearing: number, kind: string) {
  const p = mesh.geometry.getAttribute('position')
  const r = who ? 1.92 : Math.max(1, (mesh.geometry.boundingSphere?.radius ?? 1) * 2.35)
  const cv = document.createElement('canvas')
  cv.width = cv.height = 256
  const c = cv.getContext('2d')!
  const phi = bearing * rad
  const dx = 0.46 * Math.cos(phi) - 0.36 * Math.sin(phi)
  const dy = -0.46 * Math.sin(phi) - 0.36 * Math.cos(phi)
  c.translate(128, 128)
  c.scale(128 / r, -128 / r)
  c.fillStyle = '#56391c'
  // 一次填充，多个面的重叠投影不会反复变黑。
  c.beginPath()
  if (who) {
    c.moveTo(0.54, 0)
    c.arc(0, 0, 0.54, 0, Math.PI * 2)
    c.moveTo(0.47 + 0.67 * dx, 0.67 * dy)
    c.arc(0.67 * dx, 0.67 * dy, 0.47, 0, Math.PI * 2)
    c.moveTo(dx * 1.4 + 0.56, dy * 1.4)
    c.arc(dx * 1.4, dy * 1.4, 0.56, 0, Math.PI * 2)
  } else {
    for (let i = 0; i < p.count; i += 3) {
      const x = (j: number) => p.getX(i + j) + dx * p.getY(i + j)
      const y = (j: number) => -p.getZ(i + j) + dy * p.getY(i + j)
      const j = (x(1) - x(0)) * (y(2) - y(0)) > (x(2) - x(0)) * (y(1) - y(0)) ? 1 : 2
      c.moveTo(x(0), y(0))
      c.lineTo(x(j), y(j))
      c.lineTo(x(3 - j), y(3 - j))
      c.closePath()
    }
  }
  c.fill()
  const mask = document.createElement('canvas')
  mask.width = mask.height = 256
  const ink = mask.getContext('2d')!
  ink.filter = 'blur(' + (who ? 4 : 1.65) + 'px)'
  ink.globalAlpha = 0.6
  ink.drawImage(cv, 0, 0)
  ink.filter = 'none'
  ink.globalAlpha = 1
  ink.translate(128, 128)
  const contact = ink.createRadialGradient(0, 0, 0, 0, 0, 1)
  contact.addColorStop(0, '#331d11dc')
  contact.addColorStop(0.68, '#42271572')
  contact.addColorStop(1, '#41270f00')
  const b = mesh.geometry.boundingBox
  const sx = who ? 0.86 : Math.max(1, b ? (b.max.x - b.min.x) * 0.72 : r * 0.52)
  const sy = who ? 0.86 : Math.max(1, b ? (b.max.z - b.min.z) * 0.78 : r * 0.52)
  const compact = kind === 'palm' ? 0.35 : kind === 'grove' ? 0.8 : kind === 'boat' ? 0.78 : 0.9
  ink.scale((128 * sx * compact) / r, (128 * sy * compact) / r)
  ink.fillStyle = contact
  ink.fillRect(-1, -1, 2, 2)
  const shade = new T.Mesh(
    new T.PlaneGeometry(2 * r, 2 * r),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(mask),
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetUnits: -1,
      side: T.FrontSide
    })
  )
  shade.position.z = 0.012
  return shade
}
function actor(item: AtlasItem) {
  const root = new T.Group(),
    pivot = new T.Group()
  root.add(pivot)
  const full = miniature(item.kind, item.color, false)
  const ball = person(item.kind) ? miniature(item.kind, item.color, true) : null
  pivot.add(full)
  if (ball) pivot.add(ball)
  const sun = Math.round(item.bearing / 2) * 2
  const shade = cast(full, Boolean(ball), sun, item.kind)
  root.add(shade)
  return { root, pivot, full, ball, shade, kind: item.kind, color: item.color, skin: -1, sun }
}
type Actor = ReturnType<typeof actor>

/** 画面中心 1000 场景单位对应 span 米。把局部地面绕中心倾斜，标注同步投影。 */
export class AtlasScene {
  root = new T.Group()
  private ground = surface()
  private ink = surface(true)
  private layer = document.createElement('canvas')
  private world = new T.Group()
  private actors = new Map<string, Actor>()
  private tiles: Sheet[] = []
  private source = ''
  private dirty = ''
  private labels: Label[] = []
  private missing = true

  constructor(mesh: T.Mesh) {
    // 沿用视口的拾取网格。地面和其它网格共用相同的旋转中心。
    mesh.geometry = this.ground.mesh.geometry
    mesh.material = this.ground.material
    mesh.visible = true
    this.ground.mesh = mesh as typeof this.ground.mesh
    this.root.add(this.world, this.ink.mesh)
  }
  dispose() {
    free(this.root)
    this.ground.mesh.geometry.dispose()
    this.ground.material.dispose()
    this.ground.texture.dispose()
    this.ink.texture.dispose()
    this.tiles = []
    this.actors.clear()
  }
  update(f: AtlasFrame) {
    const { u, v, zoom, length, pitch, angle, point } = viewport(f)
    const ratio = f.height / f.width
    const c = Math.abs(Math.cos(angle)),
      s = Math.abs(Math.sin(angle))
    const margin = 1.04 / (1 - (ratio * Math.tan(pitch)) / 10)
    const w = 1000 * margin * (c + (s * ratio) / Math.cos(pitch)),
      h = 1000 * margin * (s + (c * ratio) / Math.cos(pitch))
    const base = this.ground,
      hud = this.ink
    this.world.rotation.set(-pitch, 0, angle, 'XYZ')
    base.mesh.rotation.copy(this.world.rotation)
    base.mesh.scale.set(w, h, 1)
    hud.mesh.scale.set(1000, 1000 * ratio, 1)
    const pixels = Math.min(2400, Math.max(1280, f.width))
    const height = Math.round(pixels * ratio)
    if (hud.canvas.width !== pixels || hud.canvas.height !== height) {
      hud.texture.dispose()
      hud.canvas.width = pixels
      hud.canvas.height = height
    }
    if (this.source !== f.source) {
      for (const t of this.tiles) if (t.blocks) free(t.blocks)
      this.tiles = f.source ? unpackAtlas(f.source).tiles : []
      this.source = f.source
      this.dirty = ''
    }
    const revision = [
      pixels,
      height,
      f.span,
      f.tilt,
      f.bearing,
      f.lon,
      f.lat,
      f.road,
      f.building,
      f.cleanNear && f.items.some((m) => m.kind !== 'pin'),
      f.texture,
      f.water,
      f.green,
      f.land
    ].join('/')
    if (revision !== this.dirty) {
      // 对分辨率分档，避免转动期间每帧重新申请纹理。
      const px = Math.min(2560, Math.ceil((w * pixels) / 256000) * 256)
      const py = Math.min(3072, Math.ceil((h * pixels) / 256000) * 256)
      if (base.canvas.width !== px || base.canvas.height !== py) {
        // WebGL2 的纹理分配是不可变的，尺寸改变后重新分配存储。
        base.texture.dispose()
        this.layer.width = base.canvas.width = px
        this.layer.height = base.canvas.height = py
      }
      const result = drawBase(f, this.tiles, base.canvas, this.layer, w, h, this.world)
      this.labels = result.names
      this.missing = result.missing
      base.texture.needsUpdate = true
      this.dirty = revision
    }
    const names = this.labels.slice()
    const occupied: [number, number, number][] = []
    const live = new Set<string>()
    for (const m of f.items) {
      const [i, j] = mercator(m.lon, m.lat)
      const x = (i - u) * length * zoom,
        y = (v - j) * length * zoom
      if (Math.abs(x) > w * 0.6 || Math.abs(y) > h * 0.6) continue
      const appear =
        (m.minWidth <= 100 ? 1 : ramp(f.span, m.minWidth * 0.85, m.minWidth)) *
        (m.maxWidth >= 100000 ? 1 : ramp(f.span, m.maxWidth * 1.22, m.maxWidth))
      if (appear <= 0.001) continue
      let a = this.actors.get(m.id)
      if (!a || a.kind !== m.kind || a.color !== m.color) {
        if (a) free(a.root)
        a = actor(m)
        this.world.add(a.root)
        this.actors.set(m.id, a)
      }
      live.add(m.id)
      const who = person(m.kind),
        pin = m.kind === 'pin'
      const local = ramp(f.span, 820, 245)
      // 远景保持可读的球形标志，进入沙盘后按地面比例缩放，避免数百米阶段人物彼此穿插。
      const unit = pin ? 11 : who ? 17 * (1 - local) + zoom * 2.64 * local : zoom
      const scale = Math.max(0.001, ((unit * m.size) / 100) * appear)
      const modelTilt = who ? (Math.PI / 2 - pitch) * 0.85 : 0
      const sun = Math.round(m.bearing / 2) * 2
      if (a.sun !== sun) {
        free(a.shade)
        a.shade = cast(a.full, who, sun, m.kind)
        a.root.add(a.shade)
        a.sun = sun
      }
      a.shade.material.opacity = ((pin ? 0.15 : m.kind === 'boat' ? 0.25 : 0.45) * f.shadow) / 100
      a.shade.visible = f.shadow > 0
      const lift = (m.lift * zoom) / scale
      const phi = m.bearing * rad
      a.shade.position.x = lift * (0.46 * Math.cos(phi) - 0.36 * Math.sin(phi))
      a.shade.position.y = -lift * (0.46 * Math.sin(phi) + 0.36 * Math.cos(phi))
      if (!pin) {
        const [sx, sy] = point(x, y, m.lift * zoom + (who ? 0.85 : 0) * scale)
        const radius = who ? 0.82 * scale : Math.min(60, (a.full.geometry.boundingSphere?.radius ?? 1) * scale)
        if (radius > 3) occupied.push([sx, sy, radius])
      }
      a.root.position.set(x, y, 0)
      a.root.rotation.z = m.bearing * rad
      a.root.scale.setScalar(scale)
      a.pivot.rotation.set(Math.PI / 2, 0, 0)
      a.pivot.position.z = (m.lift * zoom) / scale
      if (a.ball) {
        a.ball.rotation.x = -modelTilt * (1 - 0.34 * local)
        a.ball.position.y = 0.51 + 0.9 * local
        a.full.scale.setScalar(Math.max(0.001, local))
        a.full.visible = local > 0.001
        a.shade.scale.setScalar(0.7 + 0.3 * local)
        if (a.skin !== local) {
          const col = new T.Color(m.color)
          if (T.ColorManagement.enabled) col.convertLinearToSRGB()
          col.lerp(new T.Color(1, 0.94, 0.82), 0.24)
          col.lerp(new T.Color(1, 0.76, 0.47), local)
          const rgb = a.ball.geometry.getAttribute('color'),
            p = a.ball.geometry.getAttribute('position')
          for (let v = 0; v < a.ball.userData.skinVertices; v++) {
            const k = 0.88 + 0.32 * (-p.getX(v) + p.getY(v) * 0.68 + p.getZ(v) * 0.62)
            rgb.setXYZ(v, col.r * k, col.g * k, col.b * k)
          }
          rgb.needsUpdate = true
          a.skin = local
        }
      }
      if (m.kind === 'boat') a.pivot.rotation.x += 0.025 * Math.sin(f.t * 2)
      if (m.text && appear > 0.55) {
        const [sx, sy] = point(x, y, m.lift * zoom + (who ? (1.15 + 1.26 * local) * scale : pin ? 0 : scale * 2))
        names.push([sx, sy, m.text, -1, m.color])
      }
    }
    for (const [id, a] of this.actors)
      if (!live.has(id)) {
        free(a.root)
        this.actors.delete(id)
      }
    drawInk(f, hud.canvas, names, this.missing, occupied)
    hud.texture.needsUpdate = true
  }
}
