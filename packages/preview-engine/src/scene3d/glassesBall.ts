/** 黑框眼镜球。单位 mm，眼镜原点在球心，正面朝 +Z。模型随角色缓存，表情只更新眼睛的纹理。 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { TextureSource } from './evaluate'

const MM = 0.001
const R = 300

/** 沿中心线扫出有倒角的扁方截面。环绕一圈用来做镜圈，开放的两端封口用来做镜腿。 */
function sweep(count: number, closed: boolean, section: (t: number, u: number, v: number) => THREE.Vector3): THREE.BufferGeometry {
  const positions: number[] = []
  const indices: number[] = []
  const sides = 24
  const rings = closed ? count : count + 1
  const round = (v: number): number => Math.sign(v) * Math.abs(v) ** 0.45
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < sides; j++) {
      const angle = (2 * Math.PI * j) / sides
      const p = section(i / count, round(Math.cos(angle)), round(Math.sin(angle)))
      positions.push(p.x * MM, p.y * MM, p.z * MM)
      if (i === count) continue
      const a = i * sides
      const b = ((i + 1) % rings) * sides
      const k = (j + 1) % sides
      indices.push(a + j, a + k, b + j, b + j, a + k, b + k)
    }
  }
  if (!closed) {
    const end = count * sides
    for (let j = 1; j < sides - 1; j++) indices.push(0, j + 1, j, end, end + j, end + j + 1)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

/** 镜圈上宽下收，外端顺着球面向后弯。镜腿先向外张，绕过球体最宽处再向下扣。 */
export function glassesGeometry(weight: number): THREE.BufferGeometry {
  const pieces: THREE.BufferGeometry[] = []
  const contour = new THREE.Path()
  contour.moveTo(23, 12)
  contour.bezierCurveTo(19, 55, 27, 68, 105, 68)
  contour.bezierCurveTo(197, 68, 211, 60, 208, 9)
  contour.bezierCurveTo(203, -59, 191, -69, 116, -69)
  contour.bezierCurveTo(49, -69, 30, -57, 23, 12)
  const frontZ = (x: number): number => 321 - 0.00124 * x * x
  for (const side of [-1, 1]) {
    pieces.push(sweep(152, true, (t, u, v) => {
      const p = contour.getPointAt(t)
      const d = contour.getTangentAt(t)
      const x = p.x - d.y * u * 7.2 * weight
      return new THREE.Vector3(side * x, p.y + d.x * u * 7.2 * weight, frontZ(x) + side * v * 6.5)
    }))
    const arm = new THREE.CatmullRomCurve3([
      [205, 37, 268], [220, 37, 254], [234, 36, 211], [262, 33, 158],
      [287, 28, 100], [299, 24, 54], [302, 18, 14], [301, 8, -20], [297, -13, -53]
    ].map(([x, y, z]) => new THREE.Vector3(side * x, y, z)))
    pieces.push(sweep(96, false, (t, u, v) => {
      const p = arm.getPointAt(t)
      const d = arm.getTangentAt(t)
      const cap = Math.sqrt(1 - Math.max(0, (t - 0.95) / 0.051) ** 2)
      const h = (14 - 5 * Math.min(1, t * 1.8) + 2 * t ** 6) * weight * cap
      const w = (5 + 1.7 * Math.max(0, 1 - t * 5)) * cap
      return p.add(new THREE.Vector3(-d.z * w * u, -h * v, d.x * w * u))
    }))
  }
  // 拱形鼻梁嵌进镜圈两侧，背面为眉心留空。
  const bridge = new THREE.Shape()
  bridge.moveTo(-26, 18)
  bridge.bezierCurveTo(-22, 31, -15, 31, 0, 31)
  bridge.bezierCurveTo(15, 31, 22, 31, 26, 18)
  bridge.lineTo(27, 47)
  bridge.quadraticCurveTo(0, 51, -27, 47)
  bridge.closePath()
  const join = new THREE.ExtrudeGeometry(bridge, { depth: 8, bevelThickness: 2.4, bevelSize: 2, bevelSegments: 4, curveSegments: 12 })
  join.translate(0, -38, -4).scale(1, weight, 1).translate(0, 38, 320).scale(MM, MM, MM)
  pieces.push(join)
  const geometry = mergeGeometries(pieces.map((g) => {
    const mesh = g.index ? g.toNonIndexed() : g
    mesh.deleteAttribute('uv')
    return mesh
  }))
  if (!geometry) throw new Error('眼镜球：镜圈、鼻梁和镜腿合并失败')
  return geometry
}

export function ballBody(): THREE.BufferGeometry {
  const mesh = new THREE.SphereGeometry(R * MM, 160, 96)
  const pos = mesh.getAttribute('position')
  const weights = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const bottom = Math.max(0, -pos.getY(i) / (R * MM))
    const shade = 1 - 0.43 * bottom ** 6
    weights.fill(shade, i * 3, i * 3 + 3)
  }
  mesh.setAttribute('color', new THREE.BufferAttribute(weights, 3))
  return mesh.translate(0, R * MM, 0)
}

/** 细橘皮纹法线，周期噪声在接缝处连续。用固定种子，预览、导出同一张。 */
export function ballNormal(): THREE.DataTexture {
  const n = 256
  const heights = new Float32Array(n * n)
  let seed = 217
  for (let i = 0; i < heights.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    heights[i] = seed / 4294967296
  }
  const at = (x: number, y: number): number => heights[(y & 255) * n + (x & 255)]
  const data = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = at(x + 1, y) - at(x - 1, y)
      const dy = at(x, y + 1) - at(x, y - 1)
      data.set([128 + 45 * dx, 128 + 45 * dy, 255, 255], (y * n + x) * 4)
    }
  }
  const texture = new THREE.DataTexture(data, n, n)
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

/** 两只眼各一块贴住球面的曲面。瞳孔随眼睑裁切，侧视时不会从球面上飘出来。 */
export function ballEye(x: number, y: number): THREE.BufferGeometry {
  const mesh = new THREE.PlaneGeometry(176, 132, 48, 32)
  const pos = mesh.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const px = x + pos.getX(i)
    const py = y + pos.getY(i)
    const pz = Math.sqrt((R + 1.1) ** 2 - px * px - py * py)
    pos.setXYZ(i, px * MM, (R + py) * MM, pz * MM)
  }
  mesh.computeVertexNormals()
  return mesh
}

type Eye = Extract<TextureSource, { kind: 'characterEye' }>

/** 只画眼白、眼线和瞳孔。镜框是单独的实体网格。 */
export function drawBallEye(canvas: HTMLCanvasElement, eye: Eye): void {
  if (canvas.width !== 528 || canvas.height !== 396) {
    canvas.width = 528
    canvas.height = 396
  }
  const c = canvas.getContext('2d')!
  c.resetTransform()
  c.clearRect(0, 0, canvas.width, canvas.height)
  c.setTransform(2.84, 0, 0, 3, 264, 198)
  const top = -46 * eye.open
  const h = 96 * eye.open
  const tilt = eye.slant * Math.min(17, h * 0.45)
  const ink = '#060304'
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.strokeStyle = ink
  c.lineWidth = 8
  if (eye.open < 0.08) {
    const bend = eye.curve * 25
    c.lineWidth = 9 + 5 * Math.abs(eye.curve)
    c.beginPath()
    c.moveTo(-65, bend * 0.55)
    c.bezierCurveTo(-38, -bend * 1.1, 38, -bend * 1.1, 65, bend * 0.55)
    c.stroke()
    return
  }
  const white = new Path2D()
  white.moveTo(-73, top - tilt)
  white.bezierCurveTo(-70, top + h * 0.77 - tilt, -53, top + h, 0, top + h)
  white.bezierCurveTo(53, top + h, 70, top + h * 0.77 + tilt, 73, top + tilt)
  white.closePath()
  c.fillStyle = '#fff2ee'
  c.fill(white)
  c.save()
  c.clip(white)
  c.fillStyle = ink
  const px = eye.x * 59
  // 斜眼皮两端的高度不同，小瞳孔也要露在眼线内侧。
  const lid = top + tilt * px / 73
  const py = Math.min(top + h - 4, Math.max(lid + 9 - 20 * eye.pupil, -21 - eye.y * 34))
  c.beginPath()
  c.ellipse(px, py, 18 * eye.pupil, 30 * eye.pupil, 0, 0, Math.PI * 2)
  c.fill()
  if (eye.shine > 0) {
    c.beginPath()
    c.ellipse(px - 4, Math.max(lid + 8, py + 5), 6 * eye.shine, 6 * eye.shine, 0, 0, Math.PI * 2)
    c.fillStyle = '#ffffff'
    c.fill()
  }
  c.restore()
  c.stroke(white)
  c.beginPath()
  c.moveTo(-78, top - tilt)
  c.lineTo(78, top + tilt)
  c.lineWidth = 9
  c.stroke()
}
