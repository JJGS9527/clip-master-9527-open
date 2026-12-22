/**
 * 水果角色的几何体（程序生成的内置模型，不读文件）：六种水果的身体（橘子、苹果、草莓、西红柿、香蕉、火龙果）
 * 和果柄 / 叶子 / 萼片 / 草莓籽 / 火龙果的鳞片，
 * 以及共用的眼睛、高光、眉毛、几种嘴、舌头、腮红、手，还有特殊表情用的螺旋眼、爱心、星星、><、眼泪、Z、青筋、眼皮。
 *
 * 和模型文件一样按米建（渲染时网格自己 ×1000 换成毫米，见 lighting.ts 的 MODEL_UNIT_MM），尺寸、形状在 characterShape.ts：
 * 身体原点在脚底，别的部件原点在自己中心（果柄、叶子在根部），正面朝 +Z。
 * 整个程序只建一次（models.ts 第一次用到时建），成片的渲染器和 3D 视口共用。
 */
import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {
  CHARACTER_FRUITS,
  CHARACTER_MODEL_FILE,
  CHARACTER_PARTS as P,
  FRUIT_SPECS,
  MOUTH_D_HALF,
  bandEdges,
  fruitShape,
  type CharacterFruit,
  type FruitShape,
  type MouthBand
} from './characterShape'
import type { ModelAsset, ModelPart } from './models'
import { reactionPatch, surpriseRays, puffGeometry } from './reactionBall'
import { isReactionBall } from './characterShape'
import { ballBody, ballEye, ballNormal, glassesGeometry } from './glassesBall'

const M = 1 / 1000

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

/** 格点上的随机数（-1..1） */
function lattice(x: number, y: number, z: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return ((h >>> 0) / 4294967296) * 2 - 1
}

/** 三维值噪声（-1..1，平滑插值） */
function valueNoise(x: number, y: number, z: number): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const zi = Math.floor(z)
  const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10)
  const u = fade(x - xi)
  const v = fade(y - yi)
  const w = fade(z - zi)
  const mix = (a: number, b: number, t: number): number => a + (b - a) * t
  const c = (dx: number, dy: number, dz: number): number => lattice(xi + dx, yi + dy, zi + dz)
  return mix(
    mix(mix(c(0, 0, 0), c(1, 0, 0), u), mix(c(0, 1, 0), c(1, 1, 0), u), v),
    mix(mix(c(0, 0, 1), c(1, 0, 1), u), mix(c(0, 1, 1), c(1, 1, 1), u), v),
    w
  )
}

type Vec = [number, number, number]

/** 单位球上的方向 → 身体表面上的点和法线（毫米，原点在脚底） */
function onBody(shape: FruitShape, d: Vec): { p: Vec; n: Vec; t: number } {
  const t = Math.acos(Math.max(-1, Math.min(1, d[1])))
  const phi = Math.atan2(d[2], d[0])
  const s = shape.sample(t)
  const c = Math.cos(phi)
  const sn = Math.sin(phi)
  return { p: [s.rho * c, s.y, s.rho * sn], n: [s.nRho * c, s.nY, s.nRho * sn], t }
}

/** 草莓籽：黄金螺旋撒在身上，避开顶上（萼片盖着）、底尖、正脸（五官那一块） */
function strawberrySeeds(shape: FruitShape): Array<{ p: Vec; n: Vec }> {
  const out: Array<{ p: Vec; n: Vec }> = []
  const count = 260
  const golden = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < count; i += 1) {
    const y = 1 - (2 * (i + 0.5)) / count
    const r = Math.sqrt(1 - y * y)
    const a = golden * i
    const d: Vec = [r * Math.cos(a), y, r * Math.sin(a)]
    if (y > 0.62 || y < -0.9) continue
    const { p, n } = onBody(shape, d)
    const fy = p[1] - shape.C
    if (p[2] > 0 && Math.abs(p[0]) < 178 && fy > -128 && fy < 132) continue
    out.push({ p, n })
  }
  return out
}

/**
 * 身体的底：细分 48 次的单位二十面体球（去掉法线、UV，合并重复顶点）。六种水果都是同一个球，只建一次，各拷一份再变形。
 * 合并顶点是整个角色生成里最贵的一步（约占四成），原来每种水果各做一遍。
 */
let unitBodySphere: THREE.BufferGeometry | null = null
function bodySphere(): THREE.BufferGeometry {
  if (!unitBodySphere) {
    const raw = new THREE.IcosahedronGeometry(1, 48)
    raw.deleteAttribute('normal')
    raw.deleteAttribute('uv')
    unitBodySphere = mergeVertices(raw, 1e-6)
    raw.dispose()
  }
  return unitBodySphere.clone()
}

/** 身体：按轮廓转出来，表面加一点起伏（橘子的毛孔、草莓的籽坑），顶点色做斑驳 */
function bodyGeometry(fruit: CharacterFruit, seeds: Array<{ p: Vec; n: Vec }>): THREE.BufferGeometry {
  const shape = fruitShape(fruit)
  const geometry = bodySphere()
  const pos = geometry.getAttribute('position') as THREE.BufferAttribute
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i += 1) {
    const d: Vec = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const len = Math.hypot(d[0], d[1], d[2]) || 1
    d[0] /= len
    d[1] /= len
    d[2] /= len
    const { p, n } = onBody(shape, d)
    // 侧面、背面的棱（正脸那块还是圆的，五官贴得上）：西红柿顶上一圈棱瓣，香蕉一身五条棱
    const phi = Math.atan2(d[2], d[0])
    let ridge = 0
    if (fruit === 'tomato') ridge = 0.045 * Math.cos(6 * phi) * smoothstep(0.05, 0.8, d[1]) * (1 - 0.85 * smoothstep(0.45, 0.9, d[2]))
    else if (fruit === 'banana') ridge = 0.06 * Math.cos(5 * (phi - 0.94)) * (1 - smoothstep(0.25, 0.8, d[2])) * (1 - smoothstep(0.6, 0.95, Math.abs(d[1])))
    p[0] *= 1 + ridge
    p[2] *= 1 + ridge
    const [x, y, z] = p
    // 正脸那块起伏浅一些（五官贴得平）
    const face = 1 - 0.7 * smoothstep(0.55, 0.9, d[2])
    let bump = 0
    let r = 1
    let g = 1
    let b = 1
    if (fruit === 'tomato') {
      bump = 0.35 * valueNoise(x * 0.02, y * 0.02, z * 0.02) * face
      const mottle = 1 - 0.05 * (0.5 + 0.5 * valueNoise(x * 0.015 + 3, y * 0.015, z * 0.015))
      const cavity = 1 - 0.18 * smoothstep(0.85, 0.99, d[1])
      const under = 1 - 0.1 * smoothstep(-0.3, -1, d[1])
      r = mottle * cavity * under
      g = r
      b = r
    } else if (fruit === 'banana') {
      bump = 0.4 * valueNoise(x * 0.03, y * 0.03, z * 0.03) * face
      // 两头发青、底下一点黑尖、身上几块褐色的糖斑（脸上少）
      const ends = smoothstep(0.62, 0.95, d[1]) + 0.8 * smoothstep(0.7, 0.97, -d[1])
      const tip = smoothstep(0.93, 0.995, -d[1])
      const spot = smoothstep(0.62, 0.74, valueNoise(x * 0.05 + 11, y * 0.05, z * 0.05)) * (1 - 0.85 * smoothstep(0.45, 0.85, d[2]))
      r = (1 - 0.35 * ends) * (1 - 0.45 * spot) * (1 - 0.75 * tip)
      g = (1 - 0.04 * ends) * (1 - 0.6 * spot) * (1 - 0.75 * tip)
      b = (1 - 0.5 * ends) * (1 - 0.7 * spot) * (1 - 0.75 * tip)
    } else if (fruit === 'dragonfruit') {
      bump = 0.9 * valueNoise(x * 0.025, y * 0.025, z * 0.025) * face
      const mottle = 1 - 0.07 * (0.5 + 0.5 * valueNoise(x * 0.02 + 7, y * 0.02, z * 0.02))
      const under = 1 - 0.12 * smoothstep(-0.3, -1, d[1])
      r = mottle * under
      g = r
      b = r
    } else if (fruit === 'orange') {
      bump = (1.3 * valueNoise(x * 0.045, y * 0.045, z * 0.045) + 0.55 * valueNoise(x * 0.12 + 17, y * 0.12, z * 0.12)) * face
      const mottle = 1 - 0.06 * (0.5 + 0.5 * valueNoise(x * 0.02 + 5, y * 0.02, z * 0.02))
      const stem = smoothstep(0.82, 0.99, d[1]) * 0.7
      const under = 1 - 0.14 * smoothstep(-0.2, -1, d[1])
      r = mottle * (1 - 0.14 * stem) * under
      g = mottle * (1 - 0.03 * stem) * under
      b = mottle * (1 - 0.45 * stem) * under
    } else if (fruit === 'apple') {
      bump = 0.5 * valueNoise(x * 0.02, y * 0.02, z * 0.02) * face
      // 竖着的细纹（苹果皮上的条纹）+ 果柄窝里暗一点
      const streak = 0.5 + 0.5 * valueNoise(Math.atan2(z, x) * 9, y * 0.008, 3)
      const mottle = 1 - 0.07 * streak
      const cavity = 1 - 0.22 * smoothstep(0.85, 0.99, d[1])
      const under = 1 - 0.12 * smoothstep(-0.3, -1, d[1])
      r = mottle * cavity * under
      g = mottle * cavity * under * (1 + 0.6 * smoothstep(0.75, 0.97, d[1]))
      b = mottle * cavity * under
    } else {
      bump = 0.6 * valueNoise(x * 0.025, y * 0.025, z * 0.025) * face
      // 籽坑
      let pit = 0
      for (const seed of seeds) {
        const dx = x - seed.p[0]
        const dy = y - seed.p[1]
        const dz = z - seed.p[2]
        const dd = dx * dx + dy * dy + dz * dz
        if (dd < 400) pit = Math.max(pit, Math.exp(-dd / 60))
      }
      bump -= 3.2 * pit
      const mottle = 1 - 0.05 * (0.5 + 0.5 * valueNoise(x * 0.02 + 9, y * 0.02, z * 0.02))
      const tip = 1 - 0.16 * smoothstep(-0.4, -1, d[1])
      r = mottle * tip
      g = mottle * tip
      b = mottle * tip
    }
    const py = y + n[1] * bump
    // 弯的中轴：整个身体按高度横着错开
    pos.setXYZ(i, (x + n[0] * bump + shape.bendAt(py)) * M, py * M, (z + n[2] * bump) * M)
    colors[i * 3] = r
    colors[i * 3 + 1] = g
    colors[i * 3 + 2] = b
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}

/** 草莓籽：一颗颗小椭球，长的那头顺着身体往下，嵌在坑里 */
function seedsGeometry(seeds: Array<{ p: Vec; n: Vec }>): THREE.BufferGeometry {
  const base = new THREE.SphereGeometry(1, 10, 8)
  const parts: THREE.BufferGeometry[] = []
  const up = new THREE.Vector3()
  const normal = new THREE.Vector3()
  const tangent = new THREE.Vector3()
  const side = new THREE.Vector3()
  const m = new THREE.Matrix4()
  for (const seed of seeds) {
    normal.set(seed.n[0], seed.n[1], seed.n[2]).normalize()
    up.set(0, 1, 0)
    // 顺着轮廓往上的方向（法线和水平方向的叉积）
    side.crossVectors(up, normal)
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0)
    side.normalize()
    tangent.crossVectors(normal, side).normalize()
    m.makeBasis(side.clone().multiplyScalar(5.5 * M), tangent.clone().multiplyScalar(8.5 * M), normal.clone().multiplyScalar(3.2 * M))
    m.setPosition((seed.p[0] + normal.x * 0.6) * M, (seed.p[1] + normal.y * 0.6) * M, (seed.p[2] + normal.z * 0.6) * M)
    parts.push(base.clone().applyMatrix4(m))
  }
  base.dispose()
  const merged = mergeGeometries(parts, false)
  for (const part of parts) part.dispose()
  if (!merged) throw new Error('水果角色：草莓籽合并失败')
  return merged
}

type CalyxStyle = {
  count: number
  /** 叶子多长、多宽（毫米，顺着身体表面量） */
  length: number
  width: number
  /** 叶尖往外翘多少（毫米） */
  curl: number
}

/** 草莓：七片宽叶子披过肩膀；西红柿：六片细长的尖叶子趴在顶上，叶尖翘起来（五角星那样） */
const CALYX: Partial<Record<CharacterFruit, CalyxStyle>> = {
  strawberry: { count: 7, length: 212, width: 70, curl: 18 },
  tomato: { count: 6, length: 118, width: 30, curl: 30 }
}

/**
 * 顶上的萼片：一圈尖尖的绿叶子从顶上中心顺着身体表面披下来（摄像机平着看也看得见），
 * 中间拱起一点、两边微微兜起来、叶尖往外翘；正前方留一道空，不挡额头
 */
function calyxGeometry(shape: FruitShape, style: CalyxStyle): THREE.BufferGeometry {
  // 沿着轮廓从头顶中心量的弧长 → 极角（叶子按弧长贴着身体铺）
  const N = 600
  const arcs = new Float64Array(N + 1)
  const ts = new Float64Array(N + 1)
  let prev = shape.sample(0)
  for (let i = 1; i <= N; i += 1) {
    const t = (Math.PI * 0.75 * i) / N
    const s = shape.sample(t)
    ts[i] = t
    arcs[i] = (arcs[i - 1] as number) + Math.hypot(s.rho - prev.rho, s.y - prev.y)
    prev = s
  }
  const along = (d: number): number => {
    let a = 0
    let b = N
    if (d >= (arcs[N] as number)) return ts[N] as number
    while (b - a > 1) {
      const m = (a + b) >> 1
      if ((arcs[m] as number) <= d) a = m
      else b = m
    }
    const da = arcs[a] as number
    const db = arcs[b] as number
    const f = db - da > 1e-9 ? (d - da) / (db - da) : 0
    return (ts[a] as number) + ((ts[b] as number) - (ts[a] as number)) * f
  }
  const parts: THREE.BufferGeometry[] = []
  const count = style.count
  for (let k = 0; k < count; k += 1) {
    const L = style.length * (1 + 0.095 * Math.sin(k * 2.3))
    const W = style.width
    const s = new THREE.Shape()
    s.moveTo(0, -W * 0.18)
    s.bezierCurveTo(L * 0.3, -W * 0.62, L * 0.72, -W * 0.38, L, 0)
    s.bezierCurveTo(L * 0.72, W * 0.38, L * 0.3, W * 0.62, 0, W * 0.18)
    s.lineTo(0, -W * 0.18)
    let g: THREE.BufferGeometry = new THREE.ExtrudeGeometry(s, { depth: 3, bevelEnabled: true, bevelThickness: 1.2, bevelSize: 1.2, bevelSegments: 2, curveSegments: 16 })
    g.deleteAttribute('uv')
    g.deleteAttribute('normal')
    g = mergeVertices(g, 1e-4)
    const pos = g.getAttribute('position') as THREE.BufferAttribute
    // 正前方（+Z，φ = 90°）落在两片叶子中间
    const a = Math.PI / 2 + Math.PI / count + (Math.PI * 2 * k) / count
    for (let i = 0; i < pos.count; i += 1) {
      const r = Math.max(0, pos.getX(i))
      const lat = pos.getY(i)
      const h = pos.getZ(i)
      const s = shape.sample(along(r))
      const rho = Math.max(18, s.rho)
      const phi = a + lat / rho
      const f = Math.min(1, r / L)
      const lift = 2 + h + 6 * Math.sin(Math.PI * f) + 5 * (lat / (W / 2)) ** 2 + style.curl * f ** 3
      const c = Math.cos(phi)
      const sn = Math.sin(phi)
      pos.setXYZ(i, (s.rho + s.nRho * lift) * c * M, (s.y + s.nY * lift) * M, (s.rho + s.nRho * lift) * sn * M)
    }
    g.computeVertexNormals()
    parts.push(g)
  }
  const merged = mergeGeometries(parts, false)
  for (const part of parts) part.dispose()
  if (!merged) throw new Error('水果角色：萼片合并失败')
  return merged
}

/**
 * 火龙果的鳞片：一排排从身上长出来、朝上翘的叶片，下半截是粉的（base）、尖上是绿的（tips），分成两块各用各的颜色。
 * 正脸那一块（五官、手）不长；顶上一圈翘得更开，像个小冠子
 */
function bractGeometries(shape: FruitShape): { base: THREE.BufferGeometry; tips: THREE.BufferGeometry } {
  const rows = [
    { u: 0.9, n: 5, L: 120, W: 66, lift0: 0.45, lift1: 0.8, front: 0 },
    { u: 0.55, n: 6, L: 118, W: 74, lift0: 0.18, lift1: 0.7, front: 50 },
    { u: 0.12, n: 7, L: 112, W: 74, lift0: 0.15, lift1: 0.7, front: 52 },
    { u: -0.28, n: 7, L: 108, W: 70, lift0: 0.15, lift1: 0.65, front: 52 },
    { u: -0.64, n: 6, L: 96, W: 62, lift0: 0.12, lift1: 0.6, front: 38 }
  ]
  const CUT = 0.6
  const halfWidth = (f: number, W: number): number => (W / 2) * (f < 0.3 ? 0.75 + (0.25 * f) / 0.3 : Math.pow(Math.max(0, 1 - (f - 0.3) / 0.7), 1.1))
  /** 叶片轮廓的一段 [f0, f1]（按长度的比例），左边从下往上、右边从上往下 */
  const outline = (L: number, W: number, f0: number, f1: number): THREE.Shape => {
    const steps = 14
    const s = new THREE.Shape()
    for (let i = 0; i <= steps; i += 1) {
      const f = f0 + ((f1 - f0) * i) / steps
      const w = Math.max(0.6, halfWidth(f, W))
      if (i === 0) s.moveTo(f * L, -w)
      else s.lineTo(f * L, -w)
    }
    for (let i = steps; i >= 0; i -= 1) {
      const f = f0 + ((f1 - f0) * i) / steps
      s.lineTo(f * L, Math.max(0.6, halfWidth(f, W)))
    }
    return s
  }
  const base: THREE.BufferGeometry[] = []
  const tips: THREE.BufferGeometry[] = []
  rows.forEach((row, ri) => {
    const t = Math.acos(row.u)
    const s = shape.sample(t)
    for (let k = 0; k < row.n; k += 1) {
      const phi = (Math.PI * 2 * (k + (ri % 2) * 0.5)) / row.n + 0.2
      // 正前方（φ = 90°）左右 front 度以内不长
      let off = ((phi - Math.PI / 2) * 180) / Math.PI
      off = ((off % 360) + 540) % 360 - 180
      if (Math.abs(off) < row.front) continue
      const c = Math.cos(phi)
      const sn = Math.sin(phi)
      const P: Vec = [s.rho * c, s.y, s.rho * sn]
      const N: Vec = [s.nRho * c, s.nY, s.nRho * sn]
      // 顺着轮廓往上（极角变小的方向）、水平方向
      const T: Vec = [-s.nY * c, s.nRho, -s.nY * sn]
      const B: Vec = [-sn, 0, c]
      for (const [f0, f1, out] of [
        [0, CUT, base],
        [CUT - 0.02, 1, tips]
      ] as Array<[number, number, THREE.BufferGeometry[]]>) {
        let g: THREE.BufferGeometry = new THREE.ExtrudeGeometry(outline(row.L, row.W, f0, f1), { depth: 3, bevelEnabled: true, bevelThickness: 1, bevelSize: 1, bevelSegments: 1, curveSegments: 8 })
        g.deleteAttribute('uv')
        g.deleteAttribute('normal')
        g = mergeVertices(g, 1e-4)
        const pos = g.getAttribute('position') as THREE.BufferAttribute
        for (let i = 0; i < pos.count; i += 1) {
          const a = pos.getX(i)
          const w = pos.getY(i)
          const h = pos.getZ(i)
          const f = Math.max(0, a / row.L)
          const angle = row.lift0 + row.lift1 * f * f
          const along = a * Math.cos(angle)
          const up = a * Math.sin(angle) + h - 5 + 4 * (w / (row.W / 2)) ** 2
          for (let j = 0; j < 3; j += 1) {
            const v = (P[j] as number) + (T[j] as number) * along + (N[j] as number) * up + (B[j] as number) * w
            if (j === 0) pos.setX(i, v * M)
            else if (j === 1) pos.setY(i, v * M)
            else pos.setZ(i, v * M)
          }
        }
        g.computeVertexNormals()
        out.push(g)
      }
    }
  })
  const merge = (list: THREE.BufferGeometry[], label: string): THREE.BufferGeometry => {
    const merged = mergeGeometries(list, false)
    for (const part of list) part.dispose()
    if (!merged) throw new Error(`水果角色：火龙果${label}合并失败`)
    return merged
  }
  return { base: merge(base, '鳞片'), tips: merge(tips, '鳞片尖') }
}

/** 沿一串点（毫米）的圆管，两头圆头，前后压扁（贴在脸上的线条：眉毛、闭着的嘴、笑眯眯的眼、螺旋…） */
function tube(points: Array<[number, number]>, radius: number, segments = 40, closed = false): THREE.BufferGeometry {
  const pts = points.map(([x, y]) => new THREE.Vector3(x * M, y * M, 0))
  const curve = new THREE.CatmullRomCurve3(pts, closed)
  const r = radius * M
  const parts: THREE.BufferGeometry[] = [new THREE.TubeGeometry(curve, segments, r, 12, closed)]
  if (!closed) {
    for (const end of [pts[0], pts[pts.length - 1]]) {
      if (!end) continue
      parts.push(new THREE.SphereGeometry(r, 12, 8).translate(end.x, end.y, end.z))
    }
  }
  const merged = mergeGeometries(parts, false)
  for (const part of parts) part.dispose()
  if (!merged) throw new Error('水果角色：线条几何体合并失败')
  merged.scale(1, 1, P.tubeFlatten)
  return merged
}

function sampled(count: number, at: (t: number) => [number, number]): Array<[number, number]> {
  return Array.from({ length: count + 1 }, (_, i) => at(i / count))
}

/** 扁扁的一片（嘴、爱心、星星、Z）：形状按米，前后居中 */
function slab(shape: THREE.Shape, depth: number = P.mouthSlab.depth, bevel: number = P.mouthSlab.bevel): THREE.BufferGeometry {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: depth * M,
    bevelEnabled: true,
    bevelThickness: bevel * M,
    bevelSize: bevel * 0.9 * M,
    bevelSegments: 3,
    curveSegments: 40
  })
  geometry.translate(0, 0, (-depth / 2) * M)
  return geometry
}

/** 眯眼笑的粗月牙 ◠：外沿是半个椭圆，里沿往下收，正中最厚、两头变尖；做好后上下大致居中 */
function crescentShape(): THREE.Shape {
  const { radius: R, height: H, thick: T } = P.crescent
  const from = (12 * Math.PI) / 180
  const to = (168 * Math.PI) / 180
  const n = 32
  const s = new THREE.Shape()
  const offset = H / 2
  for (let i = 0; i <= n; i += 1) {
    const a = from + ((to - from) * i) / n
    const x = R * Math.cos(a) * M
    const y = (H * Math.sin(a) - offset) * M
    if (i === 0) s.moveTo(x, y)
    else s.lineTo(x, y)
  }
  for (let i = n; i >= 0; i -= 1) {
    const a = from + ((to - from) * i) / n
    const k = Math.sin(a)
    s.lineTo(R * 0.93 * Math.cos(a) * M, (H * k - T * Math.pow(k, 1.3) - offset) * M)
  }
  return s
}

/** 圆角方块（毫米：半宽、半高、圆角半径），居中 */
function roundedRect(halfWidth: number, halfHeight: number, corner: number): THREE.Shape {
  const w = halfWidth * M
  const h = halfHeight * M
  const c = Math.min(corner, halfWidth, halfHeight) * M
  const s = new THREE.Shape()
  s.moveTo(-w + c, -h)
  s.lineTo(w - c, -h)
  s.quadraticCurveTo(w, -h, w, -h + c)
  s.lineTo(w, h - c)
  s.quadraticCurveTo(w, h, w - c, h)
  s.lineTo(-w + c, h)
  s.quadraticCurveTo(-w, h, -w, h - c)
  s.lineTo(-w, -h + c)
  s.quadraticCurveTo(-w, -h, -w + c, -h)
  return s
}

/** 一圈点（毫米）围成的形状 */
function polygon(points: Array<[number, number]>): THREE.Shape {
  const s = new THREE.Shape()
  points.forEach(([x, y], i) => (i ? s.lineTo(x * M, y * M) : s.moveTo(x * M, y * M)))
  s.closePath()
  return s
}

/**
 * 带子形状的嘴（嘿嘿的咧嘴笑、怒瞪的龇牙）：深色的轮廓、里面往里收 line 毫米的一排牙、牙缝线（一道横缝 + 几道竖缝）。
 * 牙两头的 x 也收一点，上下沿按同一个 u 取，收完两头还留一点点高（cap > line）
 */
function bandGeometries(band: MouthBand): { outline: THREE.BufferGeometry; teeth: THREE.BufferGeometry; lines: THREE.BufferGeometry } {
  const n = 28
  const outer: Array<[number, number]> = []
  for (let i = 0; i <= n; i += 1) {
    const u = -1 + (2 * i) / n
    outer.push([u * band.half, bandEdges(band, u)[0]])
  }
  outer.push([band.half + 0.7 * band.cap, band.corner])
  for (let i = n; i >= 0; i -= 1) {
    const u = -1 + (2 * i) / n
    outer.push([u * band.half, bandEdges(band, u)[1]])
  }
  outer.push([-band.half - 0.7 * band.cap, band.corner])
  const d = band.line
  const w = band.half - 1.2 * d
  const inner = (u: number): [number, number] => {
    const [top, bottom] = bandEdges(band, u)
    return [top - d, bottom + d]
  }
  const teeth: Array<[number, number]> = []
  for (let i = 0; i <= n; i += 1) {
    const u = -1 + (2 * i) / n
    teeth.push([u * w, inner(u)[0]])
  }
  for (let i = n; i >= 0; i -= 1) {
    const u = -1 + (2 * i) / n
    teeth.push([u * w, inner(u)[1]])
  }
  const strokes: THREE.BufferGeometry[] = [
    tube(sampled(24, (t) => {
      const u = -0.9 + 1.8 * t
      const [top, bottom] = inner(u)
      return [u * w, (top + bottom) / 2]
    }), band.gap, 48)
  ]
  for (const u of [-0.64, -0.32, 0, 0.32, 0.64]) {
    const [top, bottom] = inner(u)
    strokes.push(tube([[u * w, bottom + 0.6], [u * w, top - 0.6]], band.gap, 4))
  }
  const lines = mergeGeometries(strokes, false)
  for (const g of strokes) g.dispose()
  if (!lines) throw new Error('水果角色：牙缝线合并失败')
  return { outline: slab(polygon(outer)), teeth: slab(polygon(teeth), 1.2, 1), lines }
}

/** 吓呆 / 慌张张大的嘴：上沿窄、微微拱起，往下变宽，底下圆 */
function gaspShape(): THREE.Shape {
  const h = P.mouthGasp.half * M
  const T = P.mouthGasp.top * M
  const B = P.mouthGasp.bottom * M
  const s = new THREE.Shape()
  s.moveTo(-0.55 * h, T)
  s.quadraticCurveTo(0, T + 2 * M, 0.55 * h, T)
  s.bezierCurveTo(0.85 * h, T, h, 0.2 * T, h, -0.3 * B)
  s.bezierCurveTo(h, -0.95 * B, 0.55 * h, -B, 0, -B)
  s.bezierCurveTo(-0.55 * h, -B, -h, -0.95 * B, -h, -0.3 * B)
  s.bezierCurveTo(-h, 0.2 * T, -0.85 * h, T, -0.55 * h, T)
  return s
}

function ellipsoid(a: number, b: number, c: number, widthSegments = 32, heightSegments = 20): THREE.BufferGeometry {
  return new THREE.SphereGeometry(1, widthSegments, heightSegments).scale(a * M, b * M, c * M)
}

function leafGeometry(): THREE.BufferGeometry {
  const L = P.leaf.length * M
  const W = P.leaf.width * M
  const shape = new THREE.Shape()
  shape.moveTo(0, 0)
  shape.bezierCurveTo(L * 0.25, W * 0.9, L * 0.7, W * 0.7, L, 0)
  shape.bezierCurveTo(L * 0.7, -W * 0.7, L * 0.25, -W * 0.9, 0, 0)
  let geometry: THREE.BufferGeometry = new THREE.ExtrudeGeometry(shape, {
    depth: 2 * M,
    bevelEnabled: true,
    bevelThickness: 1 * M,
    bevelSize: 1 * M,
    bevelSegments: 2,
    curveSegments: 24
  })
  geometry.translate(0, 0, -1 * M)
  // 平躺：形状的 Y → 场景的 -Z，厚度朝上；再往上翘一点（越往叶尖翘得越多）
  geometry.rotateX(-Math.PI / 2)
  geometry.deleteAttribute('uv')
  geometry.deleteAttribute('normal')
  geometry = mergeVertices(geometry, 1e-7)
  const pos = geometry.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i)
    pos.setY(i, pos.getY(i) + 0.9 * x * x)
  }
  geometry.computeVertexNormals()
  return geometry
}

/** 苹果的果柄：从窝底往上、稍微弯一点的一根棍 */
function appleStemGeometry(): THREE.BufferGeometry {
  const pts = [
    [0, 0, 0],
    [1, 28, 0],
    [6, 56, 0],
    [15, 78, 0]
  ].map(([x, y, z]) => new THREE.Vector3((x as number) * M, (y as number) * M, (z as number) * M))
  const curve = new THREE.CatmullRomCurve3(pts)
  const parts = [new THREE.TubeGeometry(curve, 24, 7 * M, 10, false), new THREE.SphereGeometry(7 * M, 10, 8).translate(15 * M, 78 * M, 0)]
  const merged = mergeGeometries(parts, false)
  for (const part of parts) part.dispose()
  if (!merged) throw new Error('水果角色：果柄合并失败')
  return merged
}

/** 爱心：两个圆鼓包 + 往下的尖，居中 */
function heartShape(): THREE.Shape {
  const w = P.heart * M
  const s = new THREE.Shape()
  s.moveTo(0, -w * 0.95)
  s.bezierCurveTo(w * 0.55, -w * 0.45, w * 1.1, -w * 0.05, w, w * 0.42)
  s.bezierCurveTo(w * 0.92, w * 0.92, w * 0.25, w * 1.02, 0, w * 0.55)
  s.bezierCurveTo(-w * 0.25, w * 1.02, -w * 0.92, w * 0.92, -w, w * 0.42)
  s.bezierCurveTo(-w * 1.1, -w * 0.05, -w * 0.55, -w * 0.45, 0, -w * 0.95)
  return s
}

function starShape(): THREE.Shape {
  const s = new THREE.Shape()
  const { outer, inner } = P.star
  for (let i = 0; i < 10; i += 1) {
    const a = Math.PI / 2 + (Math.PI * i) / 5
    const r = (i % 2 ? inner : outer) * M
    if (i === 0) s.moveTo(r * Math.cos(a), r * Math.sin(a))
    else s.lineTo(r * Math.cos(a), r * Math.sin(a))
  }
  s.closePath()
  return s
}

function zeeShape(): THREE.Shape {
  const h = P.zee * M
  const w = h * 0.85
  const t = h * 0.32
  const s = new THREE.Shape()
  s.moveTo(-w, h)
  s.lineTo(w, h)
  s.lineTo(w, h - t)
  s.lineTo(-w + t * 1.4, -h + t)
  s.lineTo(w, -h + t)
  s.lineTo(w, -h)
  s.lineTo(-w, -h)
  s.lineTo(-w, -h + t)
  s.lineTo(w - t * 1.4, h - t)
  s.lineTo(-w, h - t)
  s.closePath()
  return s
}

/** 眼泪 / 汗珠：上尖下圆的一滴，前后压扁 */
function tearGeometry(): THREE.BufferGeometry {
  const { radius: r, length: L } = P.tear
  const points: THREE.Vector2[] = []
  for (let i = 0; i <= 24; i += 1) {
    const v = i / 24
    // v = 0 底（圆）→ 1 尖
    const y = -r + (L + r) * v
    const rr = v < 0.4 ? r * Math.sin(Math.acos(1 - v / 0.4)) : r * Math.pow(1 - (v - 0.4) / 0.6, 1.4) * (1 - 0.15 * (v - 0.4))
    points.push(new THREE.Vector2(Math.max(0, rr) * M, y * M))
  }
  const geometry = new THREE.LatheGeometry(points, 20)
  geometry.scale(1, 1, 0.6)
  geometry.translate(0, ((r - L) / 2) * M, 0)
  return geometry
}

/** 生气的青筋（💢）：四个弯角，尖都朝中间 */
function veinGeometry(): THREE.BufferGeometry {
  const { size, tube: r } = P.vein
  const parts: THREE.BufferGeometry[] = []
  for (let k = 0; k < 4; k += 1) {
    const a = (Math.PI / 2) * k
    const c = Math.cos(a)
    const s = Math.sin(a)
    const rot = (x: number, y: number): [number, number] => [x * c - y * s, x * s + y * c]
    const pts = sampled(10, (u) => {
      // 从 (5, size) 弯到 (size, 5)，拐角靠近中心
      const x = 5 + (size - 5) * u * u
      const y = 5 + (size - 5) * (1 - u) * (1 - u)
      return rot(x, y)
    })
    parts.push(tube(pts, r, 16))
  }
  const merged = mergeGeometries(parts, false)
  for (const part of parts) part.dispose()
  if (!merged) throw new Error('水果角色：青筋合并失败')
  return merged
}

/**
 * 眼皮：上半个单位球（y ≥ 0，切口用一片圆封上），按眼睛的大小缩放后绕横轴转：
 * 转 -90° 整个躲在眼睛后面，0° 盖住上半，90° 整个盖住
 */
function lidGeometry(): THREE.BufferGeometry {
  const dome = new THREE.SphereGeometry(M, 36, 14, 0, Math.PI * 2, 0, Math.PI / 2)
  const cap = new THREE.CircleGeometry(M, 36).rotateX(Math.PI / 2)
  dome.deleteAttribute('uv')
  cap.deleteAttribute('uv')
  const merged = mergeGeometries([dome, cap], false)
  dome.dispose()
  cap.dispose()
  if (!merged) throw new Error('水果角色：眼皮合并失败')
  return merged
}

export function buildCharacterAsset(): ModelAsset {
  const parts = new Map<string, ModelPart>()
  const add = (id: string, name: string, geometry: THREE.BufferGeometry): void => {
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    parts.set(id, { id, name, geometry, material: null })
  }
  /**
   * 用到才建的部件：几何体在第一次读 part.geometry 时才生成。
   * 六种水果的身体（每个两万多顶点、逐点算起伏和斑驳）原来第一次放角色时一起建，主线程卡将近一秒；
   * 现在场景里用到哪种水果才建哪种，换水果时只多建那一种。
   */
  const lazy = (id: string, name: string, build: () => THREE.BufferGeometry): void => {
    let geometry: THREE.BufferGeometry | null = null
    parts.set(id, {
      id,
      name,
      material: null,
      get geometry(): THREE.BufferGeometry {
        if (!geometry) {
          geometry = build()
          geometry.computeBoundingBox()
          geometry.computeBoundingSphere()
        }
        return geometry
      }
    })
  }
  const once = <T>(make: () => T): (() => T) => {
    let value: { v: T } | null = null
    return () => (value ??= { v: make() }).v
  }
  // 共用的球面五官和头侧符号
  for (const side of [-1, 0, 1]) lazy('reaction/patch' + side, side ? '表情眼' : '嘴型', () => reactionPatch(side))
  lazy('reaction/rays', '惊叹线', surpriseRays)
  lazy('reaction/puff', '怒气云', () => puffGeometry(false))
  lazy('reaction/puffInk', '怒气云描边', () => puffGeometry(true))
  // 每种水果的身体和头顶的东西
  for (const fruit of CHARACTER_FRUITS) {
    if (isReactionBall(fruit)) continue
    const shape = once(() => fruitShape(fruit))
    if (fruit === 'glassesBall') {
      const { eyeX, eyeY } = FRUIT_SPECS[fruit].face
      lazy('glassesBall/body', '眼镜球', ballBody)
      lazy('glassesBall/brow', '弧眉', () => tube(sampled(24, (t) => {
        const u = 2 * t - 1
        return [42 * u, 5 - 10 * u * u]
      }), 8))
      for (const side of [-1, 1]) lazy(`glassesBall/eye${side}`, '眼睛', () => ballEye(side * eyeX, eyeY))
      lazy('glassesBall/thin', '细框眼镜', () => glassesGeometry(0.68))
      lazy('glassesBall/regular', '黑框眼镜', () => glassesGeometry(1))
      lazy('glassesBall/bold', '粗框眼镜', () => glassesGeometry(1.35))
      continue
    }
    // 草莓籽：身体上的籽坑和籽本身用同一批位置
    const seeds = once(() => (fruit === 'strawberry' ? strawberrySeeds(shape()) : []))
    lazy(`${fruit}/body`, `${fruit} 身体`, () => bodyGeometry(fruit, seeds()))
    const calyx = CALYX[fruit]
    if (calyx) lazy(`${fruit}/calyx`, `${fruit} 萼片`, () => calyxGeometry(shape(), calyx))
    if (fruit === 'strawberry') {
      lazy('strawberry/seeds', '草莓籽', () => seedsGeometry(seeds()))
      add('strawberry/stem', '草莓果柄', new THREE.CylinderGeometry(6 * M, 9 * M, 46 * M, 12, 1).translate(0, 23 * M, 0))
    } else if (fruit === 'tomato') {
      add('tomato/stem', '西红柿果柄', new THREE.CylinderGeometry(6 * M, 9 * M, 40 * M, 12, 1).translate(0, 20 * M, 0))
    } else if (fruit === 'banana') {
      // 香蕉的果柄：从细脖子上接出去的一截，顶上切平
      add('banana/stem', '香蕉果柄', new THREE.CylinderGeometry(17 * M, 25 * M, 64 * M, 14, 1).translate(0, 32 * M, 0))
    } else if (fruit === 'dragonfruit') {
      const bracts = once(() => bractGeometries(shape()))
      lazy('dragonfruit/bracts', '火龙果鳞片', () => bracts().base)
      lazy('dragonfruit/tips', '火龙果鳞片尖', () => bracts().tips)
    }
  }
  add('apple/stem', '苹果果柄', appleStemGeometry())
  add('stem', '果蒂', new THREE.CylinderGeometry(P.stem.top * M, P.stem.bottom * M, P.stem.height * M, 16, 1).translate(0, (P.stem.height / 2) * M, 0))
  add('leaf', '叶子', leafGeometry())
  // 五官
  add('eye', '眼睛', ellipsoid(P.eye[0], P.eye[1], P.eye[2], 40, 28))
  add('glint', '高光', new THREE.SphereGeometry(P.glint * M, 20, 14).scale(1, 1, P.glintDepth))
  {
    const { radius, drop, tube: r, from, to } = P.eyeArc
    add(
      'eyeArc',
      '笑眯眯的眼',
      tube(
        sampled(24, (t) => {
          const a = ((to + (from - to) * t) * Math.PI) / 180
          return [radius * Math.cos(a), radius * Math.sin(a) - drop * radius]
        }),
        r
      )
    )
  }
  {
    const { half, arch, tube: r } = P.brow
    add('brow', '眉毛', tube(sampled(16, (t) => {
      const x = -half + 2 * half * t
      return [x, arch * (1 - (x / half) ** 2) - arch / 2]
    }), r))
  }
  P.mouthLine.sag.forEach((sag, level) => {
    const { half, tube: r } = P.mouthLine
    add(`mouthLine${level}`, `闭着的嘴 ${level}`, tube(sampled(16, (t) => {
      const x = -half + 2 * half * t
      return [x, sag * ((x / half) ** 2 - 0.5)]
    }), r))
  })
  {
    const { half, amp, tube: r } = P.mouthWave
    add('mouthWave', '波浪嘴', tube(sampled(40, (t) => [-half + 2 * half * t, amp * Math.sin(Math.PI * 3 * t)]), r, 60))
  }
  {
    const shape = new THREE.Shape()
    shape.absellipse(0, 0, P.mouthO[0] * M, P.mouthO[1] * M, 0, Math.PI * 2, false, 0)
    add('mouthO', '张开的嘴（O）', slab(shape))
  }
  {
    // 笑着张开的嘴：上沿平（中间微微往下）、下沿是半个椭圆，做好后上下居中
    const half = P.mouthD.half * M
    const depth = P.mouthD.depth * M
    const top = 4 * M
    const shape = new THREE.Shape()
    shape.moveTo(-half, top)
    shape.quadraticCurveTo(0, top - 3 * M, half, top)
    shape.absellipse(0, top, half, depth, 0, Math.PI, true, 0)
    const geometry = slab(shape)
    geometry.translate(0, MOUTH_D_HALF * M - top, 0)
    add('mouthD', '笑着张开的嘴（D）', geometry)
  }
  add('tongue', '舌头', ellipsoid(P.tongue[0], P.tongue[1], P.tongue[2], 24, 16))
  add('cheek', '腮红', ellipsoid(P.cheek[0], P.cheek[1], P.cheek[2], 28, 16))
  add('hand', '手', new THREE.SphereGeometry(P.hand * M, 48, 32))
  // 特殊表情
  {
    const { from, to, turns, tube: r } = P.spiral
    add('spiral', '螺旋眼', tube(sampled(90, (t) => {
      const a = Math.PI * 2 * turns * t
      const rr = from + (to - from) * t
      return [rr * Math.cos(a), rr * Math.sin(a)]
    }), r, 160))
  }
  {
    const { w, h, tube: r } = P.chevron
    add('chevron', '><', tube([[-w, h], [w * 0.55, h * 0.25], [w, 0], [w * 0.55, -h * 0.25], [-w, -h]], r, 30))
  }
  add('heart', '爱心', slab(heartShape(), 6, 3))
  add('star', '星星', slab(starShape(), 6, 2.5))
  add('zee', 'Z', slab(zeeShape(), 5, 1.6))
  add('tear', '眼泪', tearGeometry())
  add('vein', '青筋', veinGeometry())
  add('lid', '眼皮', lidGeometry())
  // 眼皮边上的线：眼皮切口那一圈（和眼皮一起转）
  add('lidRing', '眼皮的边', new THREE.TorusGeometry(M, P.lid.ring * M, 8, 72).rotateX(Math.PI / 2))
  add('ball', '小球（线条、气）', new THREE.SphereGeometry(M, 20, 14))
  // 震惊 / 惊恐：眼白 + 一圈黑边（黑边贴着眼白最宽的那一圈）
  {
    const [a, b, c] = P.eyeWhite
    add('eyeWhite', '眼白', ellipsoid(a, b, c, 40, 28))
    const r = P.eyeRim
    // 闭合的管子：最后一个点和第一个重合，去掉
    const ring = sampled(72, (t) => [(a + r * 0.4) * Math.cos(Math.PI * 2 * t), (b + r * 0.4) * Math.sin(Math.PI * 2 * t)] as [number, number]).slice(0, -1)
    add('eyeRim', '眼白的黑边', tube(ring, r, 96, true))
  }
  // 咬着牙的嘴：深色圆角方块 + 白牙
  add('mouthBox', '咬牙的嘴', slab(roundedRect(P.mouthBox.half, P.mouthBox.height, P.mouthBox.corner)))
  add('teeth', '牙', slab(roundedRect(P.teeth.half, P.teeth.height, P.teeth.corner), 1.2, 1))
  // ── Q 版表情 ──
  {
    const [a, b] = P.eyeWhite
    const r = P.eyeRimBold
    const ring = sampled(72, (t) => [(a + r * 0.4) * Math.cos(Math.PI * 2 * t), (b + r * 0.4) * Math.sin(Math.PI * 2 * t)] as [number, number]).slice(0, -1)
    add('eyeRimBold', '眼白的粗黑边', tube(ring, r, 96, true))
  }
  {
    const { half: h, tube: r } = P.cross
    const strokes = [tube([[-h, -h], [h, h]], r, 6), tube([[-h, h], [h, -h]], r, 6)]
    const merged = mergeGeometries(strokes, false)
    for (const g of strokes) g.dispose()
    if (!merged) throw new Error('水果角色：× 眼合并失败')
    add('cross', '× 眼', merged)
  }
  add('crescent', '眯眼笑的月牙', slab(crescentShape(), 4, 1.6))
  {
    // ω：中间和两头一样高，两个弯往下兜
    const { half, amp, tube: r } = P.mouthCat
    add('mouthCat', '猫猫嘴 ω', tube(sampled(48, (t) => {
      const x = -1 + 2 * t
      return [half * x, amp * ((2 * Math.abs(x) - 1) ** 2 - 1) + amp / 2]
    }), r, 80))
  }
  {
    // 小虎牙：上边平（贴着嘴的上沿，y = 0），尖朝下
    const { half: w, height: h } = P.fang
    const s = new THREE.Shape()
    s.moveTo(-w * M, 0)
    s.lineTo(w * M, 0)
    s.quadraticCurveTo(w * 0.35 * M, -h * 0.55 * M, 0, -h * M)
    s.quadraticCurveTo(-w * 0.35 * M, -h * 0.55 * M, -w * M, 0)
    add('fang', '小虎牙', slab(s, 1.4, 0.8))
  }
  add('barEye', '竖条眼', slab(roundedRect(P.barEye.half, P.barEye.height, P.barEye.corner), 4, 1.5))
  {
    // 睫毛线：沿着眼睛（P.eye 那个椭圆）的上边，从 25° 到 155°
    const [a, b] = P.eye
    add('lash', '睫毛线', tube(sampled(30, (t) => {
      const ang = ((25 + 130 * t) * Math.PI) / 180
      return [(a + 1) * Math.cos(ang), (b + 1) * Math.sin(ang)]
    }), P.lash.tube, 48))
  }
  // ── 第一批参考图那几种 ──
  {
    // 惬意：眯成一道往下兜的线 ︶
    const { half, sag, tube: r } = P.eyeSlit
    add('eyeSlit', '眯成一道线的眼', tube(sampled(20, (t) => {
      const x = -half + 2 * half * t
      return [x, sag * (x / half) ** 2 - sag / 2]
    }), r, 40))
  }
  for (const [id, name] of [['grin', '咧嘴笑'], ['snarl', '龇牙'], ['grimace', '尬笑']] as const) {
    const g = bandGeometries(P[id])
    add(id, `${name}的嘴`, g.outline)
    add(`${id}Teeth`, `${name}的牙`, g.teeth)
    add(`${id}Lines`, `${name}的牙缝`, g.lines)
  }
  add('mouthGasp', '吓得张大的嘴', slab(gaspShape()))
  // ── 第三批（表情合集参考图） ──
  {
    // 飞吻：「3」字嘴，两个包往 +X 鼓（另一边用的时候绕 Y 转半圈）
    const { w, h, tube: r } = P.mouthKiss
    const raw: Array<[number, number]> = [[-3, 13], [5, 12], [8, 7.5], [4, 2], [-1, 0], [4, -2], [8, -7.5], [5, -12], [-3, -13]]
    const pts = raw.map(([x, y]): [number, number] => [(x * w) / 8, (y * h) / 13])
    add('mouthKiss', '飞吻的嘴（3）', tube(pts, r, 48))
  }
  {
    // 问号：上面一个弯（从左边绕过头顶转下来到中间）、一小截竖、底下一个点；做好后上下居中
    const { radius: R, tube: r, dot } = P.question
    const hook = sampled(28, (t) => {
      const a = ((165 - 255 * t) * Math.PI) / 180
      return [R * Math.cos(a), 24 + R * Math.sin(a)]
    })
    hook.push([0, 3])
    const curve = tube(hook, r, 60)
    const ball = new THREE.SphereGeometry(dot * M, 16, 12).translate(0, -10 * M, 0).scale(1, 1, P.tubeFlatten)
    const merged = mergeGeometries([curve, ball], false)
    curve.dispose()
    ball.dispose()
    if (!merged) throw new Error('水果角色：问号合并失败')
    merged.translate(0, -12 * M, 0)
    add('question', '问号', merged)
  }
  const reach = (300 + P.hand * 2 + 30) * M
  const normal = once(ballNormal)
  return {
    path: CHARACTER_MODEL_FILE,
    // 和 glTF 一样按米、贴图不翻转
    format: 'gltf',
    parts,
    partOrder: [...parts.keys()],
    nodes: [],
    get textures() { return [normal()] },
    bounds: { min: [-reach, 0, -0.3], max: [reach, 0.6, 0.38] },
    animations: 0,
    materialOf: () => null,
    cameraPose: () => null
  }
}
